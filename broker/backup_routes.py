"""
backup_routes.py: the nightly copies' routes, the run that takes them, and putting a document back (December 22, 2026).
What a copy holds and how long it is kept: backup_store.py. The page: Planning's Settings, Backups (calm/mods/bak).

    GET  /backups                  -> {ok, on, volume, night, next, keep, failed, copies, now}
                                      night {id, due, kept}: the last night that should have its copy; failed: that
                                      night's tries so far, or null; copies: backup_store.entries(); now: each
                                      document's version as it stands, so the page can say what has changed since
    POST /backups                  -> {ok, id, same}          a copy now. same: nothing has changed since the newest
                                                              one, so that is it and none was taken
    GET  /backups/{id}             -> {ok, id, kind, at, by, about, missing, docs, since}
                                      docs [{name, version, updatedAt, bytes, same}], same: as it stands today;
                                      since: documents there are now and weren't then
    GET  /backups/{id}/doc/{name}  -> {ok, name, version, updatedAt, doc}
    GET  /backups/{id}/file        -> the copy itself, a zip
    POST /backups/{id}/restore     {docs: [{name, etag}], by} -> {ok, docs: {name: {version, etag, updatedAt}}, before}
                                      Puts those documents back as they were. etag: each one's as the page showed what
                                      would change; one saved since refuses them all (412). A copy of everything as it
                                      stands is kept first (before: its id), or nothing is put back.

Every route takes the broker token, as every document does. Once the Hub signs people in through this broker
(HUB_SESSION_SECRET and USERS_BIN), it also takes that sign-in, as X-Hub-Session, and answers only the CTO and the CEO
(read from the users bin, so a changed role counts at once). Until then the page alone keeps others out, as it does
for changing the plan. Other answers carry {ok: false, reason, message}:
    401 ended        no Hub sign-in with the request, or one that has ended     403 role     neither the CTO nor the CEO
    404 missing      no such copy, or no such document in it                    409 broken   a copy that can't be read
    412 changed      {docs}: saved since the page read them; nothing put back   400 bad      a request the page never sends
    502 save         {done, failed, left, before}: JSONBin refused one part way
    503 off | unavailable | no-copy    no folder to keep copies in; the users bin or JSONBin can't be read; the copy to
                                       keep first couldn't be taken. Nothing was changed.

The nightly run is a thread that looks at the clock every minute. A night without its copy gets one: at 09:00 UTC, or
as soon as the broker is up again after it was down or being deployed. It waits for half a minute without a save (at
most ten minutes), so a change saved in several documents isn't copied half way through. A try that fails is tried
again after 10, 20, 40 and then every 60 minutes, and /backups and /health say so meanwhile.
"""
import errno
import functools
import logging
import re
import threading
import time
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Response
from fastapi.responses import JSONResponse

import activity_routes
import auth_routes
import auth_store
import backup_store as store
import broker_patch as bp
import hub_routes
import hub_store as hs
from broker_patch import _CorsSafeRoute, require_token

_log = logging.getLogger("uvicorn.error")
backup_router = APIRouter(route_class=_CorsSafeRoute, dependencies=[Depends(require_token)])

EVERY = 60               # seconds between two looks at the clock
FIRST = 180              # after a start: a deploy's old broker can still be saving, and what is read here stays in memory
QUIET = 30               # seconds without a save before a night's copy is taken
QUIET_MAX = 600          # and how long that waits
ROLES = ("cto", "ceo")
# Taken before any document's own lock, here and in restore: always in that order, so the two can't wait for each other
_TAKING = threading.RLock()
_SEEN = {}               # night -> when it was first found without its copy
_STATE = {"thread": None}
BEFORE = []              # what else looks at the clock, before the copy: the portal's samples, so they are in it (portal_routes.py, December 23)
AFTER = []               # and once it has: the night's scores (score_routes.py, December 23)


class _No(Exception):
    def __init__(self, status, reason, message=None, **extra):
        super().__init__(reason)
        self.status = status
        self.body = dict({"ok": False, "reason": reason}, **({"message": message} if message else {}), **extra)


def _answers(fn):
    """The store's exceptions and _No as answers the page can word."""
    @functools.wraps(fn)
    def run(*a, **kw):
        try:
            if not store.enabled():
                raise _No(503, "off", "Backups are off: this broker has no volume to keep them on.")
            return fn(*a, **kw)
        except _No as no:
            return JSONResponse(status_code=no.status, content=no.body)
        except store.Missing:
            return JSONResponse(status_code=404, content={"ok": False, "reason": "missing", "message": "That backup isn’t there any more."})
        except store.Broken as e:
            _log.warning("broker: a backup can't be read: %s", e)
            return JSONResponse(status_code=409, content={"ok": False, "reason": "broken", "message": "That backup can’t be read."})
    return run


def _person(session, said=""):
    """Who is asking: the signed-in CTO or CEO, checked against the users bin, once the Hub signs people in here;
    until then the email the page gives, unchecked."""
    if not hub_routes.configured():
        said = said.strip().lower() if isinstance(said, str) else ""
        return said if re.fullmatch(r"[^\s@]{1,64}@[^\s@]{1,190}", said) else ""
    claims = hs.read((session or "").strip(), hub_routes._env("HUB_SESSION_SECRET"), auth_store.now_ms())
    if claims is None:
        raise _No(401, "ended", "Sign in to the Hub again, then reload this page.")
    try:
        users = auth_routes.USERS.get(auth_store.now_ms())
    except Exception as e:  # noqa: BLE001 — JSONBin away, a bad bin: not checkable now
        _log.warning("broker: backups can't check who is asking: %s", type(e).__name__)
        raise _No(503, "unavailable", "The broker can’t check your sign-in right now. Try again in a minute.")
    u = hs.session_user(users, claims)
    if u is None:
        raise _No(401, "ended", "Sign in to the Hub again, then reload this page.")
    if str(u.get("orgRole") or "").strip().lower() not in ROLES:
        raise _No(403, "role", "Only the CTO and the CEO can use the backups.")
    return auth_store.norm_email(u.get("email"))


def _why(e):
    """A failure in a few words, with no address, id or key in them."""
    if isinstance(e, HTTPException):
        d = e.detail if isinstance(e.detail, dict) else {}
        return str(d.get("cause") or d.get("reason") or f"HTTP {e.status_code}")
    if isinstance(e, OSError):
        return {errno.ENOSPC: "the volume is full", errno.EACCES: "the volume can’t be written",
                errno.EROFS: "the volume can’t be written"}.get(e.errno, "the volume can’t be written or read")
    return str(e) if isinstance(e, (store.Broken, ValueError)) else type(e).__name__


# ---- taking a copy ---------------------------------------------------------------------------------------------------
def _names():
    return [n for n in bp._DOC_IDS if bp.BIN_FOR.get(n)]


def _all():
    """Every document as it stands, the roster, and the documents nobody has saved yet. JSONBin is asked only for what
    this broker hasn't read since it started, and a failure there stops the copy (bp's 502): a document that couldn't
    be read must never look like one that isn't there. Then all are taken from memory in one go."""
    names = _names()
    for n in names:
        bp._load_raw(n)
    docs, missing = {}, []
    for n in names:
        w = bp._CACHE.get(n)
        if w is None:
            missing.append(n)
        else:
            docs[n] = dict(bp._version_payload(n, w), doc=w["doc"])
    try:
        roster = bp.get_roster()
    except Exception:  # noqa: BLE001 — names and roles are kept for reading only; a copy without them is whole
        roster = None
    return docs, roster, missing


def _versions():
    """{name: version} of every document as it stands; one that can't be read now is left out."""
    out = {}
    for n in _names():
        try:
            w = bp._load_raw(n)
        except HTTPException:
            continue
        if w is not None:
            out[n] = w["version"]
    return out


def take(kind, now=None, by="", about=None):
    with _TAKING:
        docs, roster, missing = _all()
        return store.write(kind, docs, time.time() if now is None else now, roster=roster, missing=missing, by=by, about=about)


def _saving(now):
    return any(now - (w.get("updatedAt") or 0) < QUIET for w in list(bp._CACHE.values()))


def tick(now=None):
    """One look at the clock. 'off' | 'kept' | 'waiting' (for the next try) | 'busy' (someone is saving) | 'taken' | 'failed'"""
    now = time.time() if now is None else now
    if not store.enabled():
        return "off"
    night, _ = store.night_of(now)
    if night in store.ids():
        return "kept"
    s = store.status()
    if s.get("night") == night and now < (s.get("again") or 0):
        return "waiting"
    if _saving(now) and now - _SEEN.setdefault(night, now) < QUIET_MAX:
        return "busy"
    try:
        take("night", now)
    except Exception as e:  # noqa: BLE001 — whatever went wrong, it is said and tried again
        s = store.failed(night, _why(e), now)
        _log.warning("broker: the copy of %s wasn't taken (try %s): %s", night, s["tries"], s["why"])
        return "failed"
    store.cleared()
    _SEEN.clear()
    gone = store.prune(now)
    _log.info("broker: the copy of %s is kept%s", night, f"; {len(gone)} old one(s) let go" if gone else "")
    return "taken"


def _run(stop):
    wait = FIRST
    while not stop.wait(wait):
        wait = EVERY
        for look in BEFORE + [tick] + AFTER:
            try:
                look()
            except Exception:  # noqa: BLE001 — the clock never stops
                _log.exception("broker: the nightly run's clock")


def start():
    """Start the nightly run, once per process (broker.py, as the app starts)."""
    t = _STATE["thread"]
    if t is None or not t.is_alive():
        stop = threading.Event()
        t = threading.Thread(target=_run, args=(stop,), name="backups", daemon=True)
        _STATE.update(thread=t, stop=stop)
        t.start()
    return t


def stop():
    """End it (as the app stops, and in the tests)."""
    t, ev = _STATE["thread"], _STATE.get("stop")
    if t is not None:
        ev.set()
        t.join(5)
    _STATE["thread"] = None


def _failed(now):
    """The last night's tries, while it has no copy; else None."""
    night, _ = store.night_of(now)
    s = store.status()
    return {k: s.get(k) for k in ("tries", "why", "at", "again")} if s.get("night") == night and night not in store.ids() else None


def health():
    """For /health: whether copies are kept, where they'd outlive a redeploy, and the last night's."""
    if not store.enabled():
        return {"on": False}
    nights = [i for i in store.ids() if store.kind_of(i) == "night"]
    return {"on": True, "volume": store.on_volume(), "last": nights[0] if nights else None, "failed": _failed(time.time()) is not None}


# ---- the routes ------------------------------------------------------------------------------------------------------
@backup_router.get("/backups")
@_answers
def list_backups(x_hub_session: str = Header(default="")):
    _person(x_hub_session)
    now = time.time()
    night, due = store.night_of(now)
    return {"ok": True, "on": True, "volume": store.on_volume(), "night": {"id": night, "due": due, "kept": night in store.ids()},
            "next": store.next_night(now), "keep": {"days": store.KEEP_DAYS, "months": store.KEEP_MONTHS},
            "failed": _failed(now), "copies": store.entries(), "now": _versions()}


@backup_router.post("/backups")
@_answers
def back_up_now(body: Any = Body(default=None), x_hub_session: str = Header(default="")):
    who = _person(x_hub_session, (body or {}).get("by") if isinstance(body, dict) else "")
    with _TAKING:
        try:
            docs = _all()[0]
        except HTTPException as e:
            raise _No(503, "unavailable", "No backup was taken: " + _why(e) + ". Try again in a minute.")
        newest = next((e for e in store.entries() if not e.get("broken")), None)
        if newest and newest["docs"] == {n: d["version"] for n, d in docs.items()}:
            return {"ok": True, "id": newest["id"], "same": True}
        try:
            return {"ok": True, "id": take("asked", by=who), "same": False}
        except Exception as e:  # noqa: BLE001
            _log.warning("broker: a copy asked for wasn't taken: %s", _why(e))
            raise _No(503, "no-copy", "No backup was taken: " + _why(e) + ".")


@backup_router.get("/backups/{copy_id}")
@_answers
def one_backup(copy_id: str, x_hub_session: str = Header(default="")):
    _person(x_hub_session)
    m = store.manifest(copy_id)
    now, docs = _versions(), []
    for n, d in m["docs"].items():
        same = n in now and (now[n] == d.get("version") or store.digest(bp._CACHE[n]["doc"]) == d.get("sum"))
        docs.append({"name": n, "version": d.get("version"), "updatedAt": d.get("updatedAt"), "bytes": d.get("bytes"), "same": same})
    return {"ok": True, "id": m["id"], "kind": m["kind"], "at": m.get("at"), "by": m.get("by") or "", "about": m.get("about"),
            "missing": m.get("missing") or [], "docs": docs, "since": [n for n in now if n not in m["docs"]]}


@backup_router.get("/backups/{copy_id}/doc/{name}")
@_answers
def one_document(copy_id: str, name: str, x_hub_session: str = Header(default="")):
    _person(x_hub_session)
    b = store.document(copy_id, name)
    return {"ok": True, "name": name, "version": b.get("version"), "updatedAt": b.get("updatedAt"), "doc": b["doc"]}


@backup_router.get("/backups/{copy_id}/file")
@_answers
def download(copy_id: str, x_hub_session: str = Header(default="")):
    _person(x_hub_session)
    return Response(content=store.content(copy_id), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="rd-backup-{copy_id}.zip"'})


def _turn(name):
    """The order documents are put back in: the plan, the divisions', the orders, as the pages save them."""
    return ({"portfolio": 0, "orders": 2, "gantt-view": 3}.get(name, 1), name)


@backup_router.post("/backups/{copy_id}/restore")
@_answers
def restore(copy_id: str, body: Any = Body(...), x_hub_session: str = Header(default="")):
    body = body if isinstance(body, dict) else {}
    who = _person(x_hub_session, body.get("by"))
    asked = body.get("docs")
    if not isinstance(asked, list) or not asked or not all(isinstance(d, dict) and isinstance(d.get("name"), str)
                                                           and isinstance(d.get("etag"), str) for d in asked):
        raise _No(400, "bad", "docs: a list of {name, etag}")
    etags = {d["name"]: d["etag"] for d in asked}
    names = sorted(etags, key=_turn)
    saved = {n: store.document(copy_id, n)["doc"] for n in names}          # all of them read before anything changes
    if any(not bp.BIN_FOR.get(n) for n in names):
        raise _No(404, "missing", "The broker no longer keeps one of those documents.")
    with _TAKING:
        locks = [bp._lock_for(n) for n in sorted(names)]
        for lock in locks:
            lock.acquire()
        try:
            return _put_back(copy_id, names, etags, saved, who)
        finally:
            for lock in reversed(locks):
                lock.release()


def _put_back(copy_id, names, etags, saved, who):
    try:
        stood = {n: bp._load_raw(n, for_write=True) or {} for n in names}
        was = {n: w.get("version", 0) for n, w in stood.items()}
    except HTTPException as e:
        raise _No(503, "unavailable", "Nothing was put back: " + _why(e) + ". Try again in a minute.")
    moved = [n for n in names if etags[n].strip().strip('"') not in (bp._etag_for(was[n], n), str(was[n]))]   # as PUT /state reads If-Match
    if moved:
        raise _No(412, "changed", "Someone saved it while you were looking.", docs=moved)
    try:
        before = take("before", by=who, about={"copy": copy_id, "docs": names})
    except Exception as e:  # noqa: BLE001
        _log.warning("broker: nothing put back, the copy to keep first wasn't taken: %s", _why(e))
        raise _No(503, "no-copy", "Nothing was put back: a backup of today couldn’t be kept first (" + _why(e) + ").")
    done = {}
    for i, n in enumerate(names):
        wrapped = {"version": was[n] + 1, "updatedAt": time.time(), "doc": saved[n]}
        try:
            bp._save_raw(n, wrapped)
        except HTTPException as e:
            _log.warning("broker: put back %s of %s, then %s: %s", len(done), len(names), n, _why(e))
            raise _No(502, "save", _why(e), done=list(done), failed=n, left=names[i + 1:], before=before)
        done[n] = bp._version_payload(n, wrapped)
        activity_routes.restored(n, stood[n].get("doc"), saved[n], who, was[n] + 1, copy_id)
        bp.after_save(n, stood[n].get("doc"), saved[n])
    _log.info("broker: put back %s from the copy %s; as it stood is kept in %s", ", ".join(names), copy_id, before)
    return {"ok": True, "docs": done, "before": before}

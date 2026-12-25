"""
portal_routes.py: objectives that follow the Analysis Portal (December 23, 2026; N-6 of the suite audit, K-1 to K-8 all A:
claude/portal-kpis.md in the project docs). When the portal stores a sample, or someone claims, corrects or removes one,
its server says so here. The pages' own engine (score_engine.py, rdcore.js portal.run) then works out which samples count
toward each objective that follows the portal and what its KPIs and stage-gates read of them; what changed is written as
ordinary readings, and a gate whose targets are all met passes. The rule itself is an objective's (doc.portal in its
division's document), set in Execution, and the pages work it out with the same engine, so the two agree.

    POST /portal/samples  {names, why, by}   -> {ok, follow, says, changed}
        names    the samples it is about, as the portal names them (at most 50)
        why      stored | claimed | corrected | removed, for the history; by: who did it, their email
        follow   how many objectives follow the portal; none: says is empty, and the portal shows nothing
        says     {name: [{state, objective: {id, statement}, lead, tail, say, ask}]}: what each sample counts toward, or why it
                 doesn't (rdcore.js portalSays)
        changed  the objectives whose readings or gates changed

It answers only to SIGNIN_TOKEN, the secret this broker and the portal's server share (auth_routes.py): no page can call
it. Other answers carry {ok: false, reason, message}: 400 bad, 503 off | unavailable | failed.

It also runs by itself: a moment after a page saves something the samples depend on (a rule, a KPI that follows it, an
objective's quarter), since the page may have read an older list; after a start; and every night at 09:00 UTC, 2 in the
morning in Boise, before the night's copy, for anything missed. One that fails is tried again after 10, 20, 40 and then
every 60 minutes. A run that finds nothing to change writes nothing.

A document is written only as it was read: if someone saved it meanwhile, the run starts over from what they saved. What
it writes is one more version of the document, which open pages pick up like anyone's, and is kept in the history as the
portal's (activity_routes.by_portal).
"""
import datetime
import functools
import logging
import re
import threading
import time
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import JSONResponse

import activity_routes
import activity_rules as rules
import auth_routes
import backup_store
import broker_patch as bp
import score_engine as engine
from broker_patch import _CorsSafeRoute

_log = logging.getLogger("uvicorn.error")
portal_router = APIRouter(route_class=_CorsSafeRoute, dependencies=[Depends(auth_routes.require_signin_token)])
NAME = re.compile(r"^(?:portfolio|orders|(?:EXEC|BIZ|SPEC)-.+)\Z")       # the documents a score rests on
WHY = ("stored", "claimed", "corrected", "removed")
NAMES_MAX, NAME_MAX = 50, 200
LIST_AGE = 600           # seconds: a run nobody at the portal asked for can do with a list this old
SOON = 1.5               # seconds after a page's save, so a burst of them is one run
TRIES = 4                # times a run starts over when someone saves what it is about to write
DAY0 = datetime.date(2020, 1, 1)
_ONE = threading.Lock()  # one run at a time: two could each undo what the other has just written
_STATE = {"timer": None, "last": None, "follow": None, "tries": 0, "why": None, "again": 0}
_SOON_LOCK = threading.Lock()


class _No(Exception):
    def __init__(self, status, reason, message):
        super().__init__(reason)
        self.status, self.body = status, {"ok": False, "reason": reason, "message": message}


def _answers(fn):
    @functools.wraps(fn)
    def run_it(*a, **kw):
        try:
            return fn(*a, **kw)
        except _No as no:
            return JSONResponse(status_code=no.status, content=no.body)
    return run_it


# ---- what a run reads ------------------------------------------------------------------------------------------------
def following(doc):
    """The objectives a division's document has following the portal: {id: its rule}, those that have ended left out."""
    p = doc.get("portal") if isinstance(doc, dict) else None
    if not isinstance(p, dict):
        return {}
    ended = rules.ended_in(doc)
    return {k: r for k, r in p.items() if isinstance(r, dict) and r.get("on") and k not in ended}


def _documents():
    """({name: document}, {name: version}) as they stand. Raises HTTPException when one can't be read."""
    docs, versions = {}, {}
    for n in bp._DOC_IDS:
        if not NAME.match(n) or not bp.BIN_FOR.get(n):
            continue
        w = bp._load_raw(n)
        if isinstance(w, dict) and isinstance(w.get("doc"), dict):
            docs[n], versions[n] = w["doc"], w.get("version", 0)
    return docs, versions


def _days(docs, ids):
    """The first and last day any of these objectives takes samples from: their quarters, or the days they were planned for."""
    out = []
    for o in rules.rows(docs.get("portfolio") or {}, "objectives"):
        if o.get("id") in ids:
            q = rules.quarter_range(str(o.get("quarter") or "").strip())
            a, b = q or (rules.num(o.get("plannedStart")), rules.num(o.get("plannedEnd")))
            if a is not None and b is not None:
                out.append((a, b))
    return (min(a for a, _ in out), max(b for _, b in out)) if out else None


def _day_of(e):
    """The day a sample of the list was tested, or without one analyzed (UTC: the engine has the company's own)."""
    for k in ("run_date", "timestamp"):
        try:
            return (datetime.date.fromisoformat(str(e.get(k) or "")[:10]) - DAY0).days
        except ValueError:
            continue
    return None


KEEP = ("sample_name", "run_date", "timestamp", "job_id", "by", "claims", "stand", "area", "build", "Data")


def trimmed(index, span, names):
    """The part of the portal's list a run needs: every entry of a sample tested in these days or asked about, without what
    only the portal reads. The engine is handed years of samples otherwise. A day more on either side: the engine has the
    company's days, and these are UTC's."""
    runs = [e for e in index["runs"] if isinstance(e, dict)] if isinstance(index.get("runs"), list) else None
    keep = set(names)
    for e in runs or []:
        d = _day_of(e)
        if span and d is not None and span[0] - 1 <= d <= span[1] + 1:
            keep.add(rules.flat(e.get("sample_name")))
    keep.discard("")
    return {"schema": index.get("schema"), "runs": None if runs is None else [{k: e[k] for k in KEEP if k in e} for e in runs if rules.flat(e.get("sample_name")) in keep]}


def _from_portal(u):
    return isinstance(u.get("src"), dict) and bool(u["src"].get("follow"))


# ---- what a run writes -----------------------------------------------------------------------------------------------
def put(doc, ch):
    """A document with one objective's changes in it (rdcore.js portalPut): a new one, sharing the records it leaves alone."""
    sets, passes = {x["id"]: x for x in ch["set"]}, {x["id"]: x for x in ch["pass"]}
    drop, new = set(ch["drop"]), {u["id"]: u for u in ch["put"]}
    out = dict(doc)

    def kpi(k):
        x = sets.get(k.get("id")) if isinstance(k, dict) else None
        if not x:
            return k
        k = dict(k)
        for f in ("targetType", "statistic", "readCount"):
            if x.get(f) is None:
                k.pop(f, None)
            else:
                k[f] = x[f]
        return k

    def gate(g):
        x = passes.get(g.get("id")) if isinstance(g, dict) else None
        if not x:
            return g
        g = {f: v for f, v in g.items() if f != "openSince"}
        return dict(g, actualDate=x["day"], completionMethod="auto", **({"passedBy": x["by"]} if x["by"] else {}))

    ups = []
    for u in doc.get("kpiUpdates") or []:
        if not isinstance(u, dict) or u.get("id") in drop:
            continue
        ups.append(new.pop(u.get("id"), u))
    out["kpiUpdates"] = ups + [u for u in ch["put"] if u["id"] in new]
    if sets:
        out["kpis"] = [kpi(k) for k in doc.get("kpis") or []]
    if passes:
        out["stageGates"] = [gate(g) for g in doc.get("stageGates") or []]
    return out


def _write(name, version, changes, by, note):
    """One division's document. False when someone saved it since it was read."""
    with bp._lock_for(name):
        w = bp._load_raw(name, for_write=True)
        if not isinstance(w, dict) or w.get("version", 0) != version:
            return False
        doc = w["doc"]
        for ch in changes:
            doc = put(doc, ch)
        bp._save_raw(name, {"version": version + 1, "updatedAt": time.time(), "doc": doc})
        activity_routes.by_portal(name, w["doc"], doc, by, version + 1, note)
    return True


def run(names=(), why="", by="", fresh=False):
    """Apply every rule once, and say what the samples named count toward. Raises HTTPException (a document or the list
    can't be read or saved) and engine.Failed."""
    changed = []
    with _ONE:
        for _ in range(TRIES):
            docs, versions = _documents()
            ids = {i for n, d in docs.items() if n.startswith("EXEC-") for i in following(d)}
            _STATE["follow"] = len(ids)
            if not ids:
                return {"follow": 0, "says": {}, "changed": changed}
            index = bp.analysis_list(0 if fresh else LIST_AGE)
            fresh = False
            if index.get("runs") == [] and any(_from_portal(u) for n in docs if n.startswith("EXEC-") for u in rules.rows(docs[n], "kpiUpdates")):
                raise engine.Failed("the portal’s list is empty, so nothing was taken out")
            index = trimmed(index, _days(docs, ids), names)
            out = engine.portal({"docs": docs, "index": index, "now": int(time.time() * 1000), "names": list(names)})
            moved = False
            for name, changes in out["docs"].items():
                note = {"samples": sorted({u["src"]["sample"] for c in changes for u in c["put"]} | {n for n in names})[:20], "why": why}
                if _write(name, versions[name], changes, by, note):
                    changed += [c["objId"] for c in changes if c["objId"] not in changed]
                else:
                    moved = True
            if not moved:
                if changed:
                    _log.info("broker: the portal's samples changed %s objective(s)", len(changed))
                return {"follow": out["follow"], "says": out["says"], "changed": changed}
    raise HTTPException(status_code=503, detail="the documents kept changing while the portal's samples were put in")


def _reason(e):
    if isinstance(e, engine.Failed):
        return str(e)[:200]
    if isinstance(e, HTTPException):
        d = e.detail
        return str(d.get("message") or d.get("reason") if isinstance(d, dict) else d)[:200]
    return type(e).__name__


def _by_itself(why, now=None):
    """A run nobody waits for: what goes wrong is said in /health and tried again."""
    now = time.time() if now is None else now
    try:
        out = run(why=why)
    except Exception as e:  # noqa: BLE001 — whatever went wrong, it is said and tried again
        _STATE["tries"] += 1
        wait = backup_store.RETRY_MIN[min(_STATE["tries"], len(backup_store.RETRY_MIN)) - 1]
        _STATE.update(why=_reason(e), again=now + 60 * wait)
        _log.warning("broker: the portal's samples weren't put in (try %s): %s", _STATE["tries"], _STATE["why"])
        return None
    _STATE.update(last=now, tries=0, why=None, again=0)
    return out


# ---- by itself ---------------------------------------------------------------------------------------------------------
def off():
    """'' when the rules can be applied here; else why not."""
    if not bp.ANALYSIS_INDEX_BIN:
        return "this broker doesn’t read the portal’s list (ANALYSIS_INDEX_BIN)"
    return engine.ready()


def tick(now=None):
    """One look at the clock: 'off' | 'waiting' (for the next try, or the next night) | 'ran' | 'failed'"""
    now = time.time() if now is None else now
    if off():
        return "off"
    if _STATE["why"]:
        if now < _STATE["again"]:
            return "waiting"
    elif _STATE["last"] is not None and _STATE["last"] >= backup_store.night_of(now)[1]:
        return "waiting"
    return "ran" if _by_itself("night", now) is not None else "failed"


def _rests_on(name, doc):
    """What of a document the samples' readings rest on, to compare it before and after a save."""
    if name == "portfolio":
        return [(o.get("id"), o.get("quarter"), o.get("plannedStart"), o.get("plannedEnd")) for o in rules.rows(doc, "objectives")]
    p = following(doc)
    if not p:
        return None
    kpis = [k for k in rules.rows(doc, "kpis") if k.get("objectiveId") in p]
    ids = {k.get("id") for k in kpis if k.get("follow")}
    return [p, kpis, [g for g in rules.rows(doc, "stageGates") if g.get("objectiveId") in p],
            [u for u in rules.rows(doc, "kpiUpdates") if u.get("kpiId") in ids and _from_portal(u)]]


def saved(name, old, new):
    """After a page's save (broker_patch.SAVED): when what the samples depend on changed, a run in a moment."""
    if not (name == "portfolio" or name.startswith("EXEC-")) or off():
        return False
    if name == "portfolio" and not any(following(bp._CACHE.get(n, {}).get("doc")) for n in bp._DOC_IDS if n.startswith("EXEC-")):
        return False
    after = _rests_on(name, new if isinstance(new, dict) else {})
    if after is None or after == _rests_on(name, old if isinstance(old, dict) else {}):
        return False
    with _SOON_LOCK:
        if _STATE["timer"] is None:
            t = threading.Timer(SOON, _soon)
            t.daemon, _STATE["timer"] = True, t
            t.start()
    return True


def _soon():
    with _SOON_LOCK:
        _STATE["timer"] = None           # before it reads anything: a save from here on sets the next one going
    _by_itself("saved")


bp.SAVED.append(saved)


def health():
    """For /health: whether it runs here, how many objectives follow the portal, when it last ran by itself, and what went wrong."""
    why = off()
    if why:
        return {"on": False, "why": why}
    at = _STATE["last"]
    return {"on": True, "tells": auth_routes.configured(), "follow": _STATE["follow"], "failed": _STATE["why"],
            "last": datetime.datetime.fromtimestamp(at, datetime.timezone.utc).isoformat(timespec="seconds") if at else None}


# ---- the route ---------------------------------------------------------------------------------------------------------
@portal_router.post("/portal/samples")
@_answers
def samples(body: Any = Body(default=None)):
    body = body if isinstance(body, dict) else {}
    names, why = body.get("names"), body.get("why")
    if not isinstance(names, list) or len(names) > NAMES_MAX or not all(isinstance(n, str) and 0 < len(n) <= NAME_MAX for n in names) or why not in WHY:
        raise _No(400, "bad", f"names: at most {NAMES_MAX} sample names; why: {', '.join(WHY)}")
    if off():
        raise _No(503, "off", "Samples can’t be put into the objectives here: " + off() + ".")
    try:
        out = run([n for i, n in enumerate(names) if n not in names[:i]], why, body.get("by") if isinstance(body.get("by"), str) else "", fresh=True)
    except (HTTPException, engine.Failed) as e:
        _STATE.update(why=_reason(e), again=0)           # the clock tries again within a minute
        _log.warning("broker: the portal's samples weren't put in: %s", _STATE["why"])
        raise _No(503, "failed" if isinstance(e, engine.Failed) else "unavailable", "The R&D suite couldn’t take these samples in just now. It tries again by itself.")
    _STATE.update(last=time.time(), tries=0, why=None, again=0)
    return dict({"ok": True}, **out)

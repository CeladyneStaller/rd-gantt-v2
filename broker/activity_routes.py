"""
activity_routes.py: every save carries the person's Hub sign-in, the broker checks that they may make each change, and
what changed is kept (December 22, 2026; N-4, W-1 to W-6). Who may change what: activity_rules.py. What is kept and
where: activity_store.py. The pages: calm/kit/who.js (signing in, a refused change), calm/mods/act (the history, the
rules), and NET.who in calm/kit/net.js.

A save (PUT /state/{doc}, broker_patch.py) brings X-Hub-Session, and in its body `app` (which page), `day` (the page's
own today), `sign` (this page can ask for a PIN) and `back` (it only puts back what the history shows). The rules start on trial: everything is saved, and what they would
have stopped is noted. The CTO or the CEO turns them on in Planning's Settings. Then a save that breaks one changes
nothing, and is answered:
    401 {reason: "signin"}            no sign-in, or one that has ended: the page asks for the PIN and saves again
    426 (broker_patch's own answer)   the same, for a page from before this one, which can't ask
    403 {reason: "rule", refused: [{rule, obj, paths, who}], you: {orgRole, leadDivisions}}      the page undoes those and
                                      saves the rest; you: what the Hub has this person as now
    503 {reason: "unchecked"}         the users or the plan can't be read now: the page keeps the change and tries again
A save the rules can't make sense of (a damaged document) goes in, and is noted as unchecked in the full list: nobody is
held up by a fault of the checking itself.
What it was answered before (428, 412, 502…) comes first and is unchanged. A save that goes in is answered with `rules`
("trial" | "on") and `signed` beside its version.

    GET  /who                         -> {ok, rules, signed, ended, email, history, signin}     asked by a page as it loads
                                         (signin: false: nobody can sign in here yet, so the page asks nobody to)
    GET  /activity/last?refs=a,b      -> {ok, last: {ref: [at, email]}}                 of those this person may see
    GET  /activity/of?ref=…&item=&before=   -> {ok, saves: [{id, at, by, app, doc, kind, note, parts: [{ref, a, b}]}], more, began}
    GET  /activity?since=&by=&where=&would=1&before=   -> {ok, saves: [{…, parts: [{ref, a, b}], would}], more, people}
    GET  /activity/rules              -> {ok, on, at, by, began, checked, stopped, unchecked}
    POST /activity/rules {on}         -> the same

Who sees what (W-4 B): one objective's history goes to its owners, its division's lead, the CTO and the CEO; an order's,
to those of the objectives that take and deliver it; a record of the plan's, to its division's lead and the two of them.
The full list and the rules are for the CTO and the CEO. Every route takes the broker token, and all but /who a sign-in
that stands. Other answers carry {ok: false, reason, message}: 401 ended, 403 role, 503 off | unavailable.

Keeping the history never stops a save: when the file can't be written the save stands, and /health says so.
"""
import functools
import logging
import re
import time
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query
from fastapi.responses import JSONResponse

import activity_rules as rules
import activity_store as store
import auth_routes
import auth_store
import broker_patch as bp
import hub_routes
import hub_store as hs
from broker_patch import _CorsSafeRoute, require_token

_log = logging.getLogger("uvicorn.error")
activity_router = APIRouter(route_class=_CorsSafeRoute, dependencies=[Depends(require_token)])
APPS = ("exec", "sales", "plan", "spec", "mine", "orders")
# the broker is the users bin's one writer, and what it writes is in this cache at once: so a save can do with an older
# read, and with one from earlier in the day while JSONBin can't be read
USERS_AGE_MS, USERS_STALE_MS = 5 * 60 * 1000, 24 * 3600 * 1000
_BROKEN = {"why": None}          # the last history write that failed, for /health


class _No(Exception):
    def __init__(self, status, reason, message=None, **extra):
        super().__init__(reason)
        self.status = status
        self.body = dict({"ok": False, "reason": reason}, **({"message": message} if message else {}), **extra)


def _answers(fn):
    @functools.wraps(fn)
    def run(*a, **kw):
        try:
            return fn(*a, **kw)
        except _No as no:
            return JSONResponse(status_code=no.status, content=no.body)
    return run


def _now_ms():
    return int(time.time() * 1000)


def _today():
    """Days since 2020-01-01, UTC."""
    return int(time.time() // 86400) - 18262


def _day(v):
    """The page's own today when it can be: within a day of UTC's, whatever its time zone. Else UTC's."""
    t = _today()
    return v if isinstance(v, int) and not isinstance(v, bool) and abs(v - t) <= 1 else t


# ---- who -----------------------------------------------------------------------------------------------------------------
def users():
    return auth_routes.USERS.get(auth_store.now_ms(), USERS_AGE_MS, USERS_STALE_MS)


def roster():
    """The same list for the pages' names and roles, at once (GET /roster): never what decides who may do something."""
    return auth_routes.USERS.near(auth_store.now_ms(), USERS_AGE_MS, USERS_STALE_MS)


def person(session):
    """(the record of who this sign-in is, or None; whether there was one that has ended). Raises when the users can't
    be read."""
    s = (session or "").strip()
    if not hub_routes.configured() or not s:
        return None, bool(s)
    claims = hs.read(s, hub_routes._env("HUB_SESSION_SECRET"), auth_store.now_ms())
    u = hs.session_user(users(), claims) if claims else None
    return u, u is None


def claimed(session):
    """The email a sign-in was signed for, when it can't be looked up: for the record only."""
    claims = hs.read((session or "").strip(), hub_routes._env("HUB_SESSION_SECRET"), auth_store.now_ms()) if hub_routes.configured() else None
    return rules.low((claims or {}).get("e"))


def _signed_in(session):
    try:
        u, _ = person(session)
    except Exception as e:  # noqa: BLE001 — JSONBin away, a bad bin: not checkable now
        _log.warning("broker: activity can't check who is asking: %s", type(e).__name__)
        raise _No(503, "unavailable", "The broker can’t check your sign-in right now. Try again in a minute.")
    if u is None:
        raise _No(401, "ended", "Sign in to the Hub again.")
    return u


def _top(session):
    u = _signed_in(session)
    if not rules.is_top(u):
        raise _No(403, "role", "Only the CTO and the CEO see this.")
    return u


def _need_store():
    if not store.enabled():
        raise _No(503, "off", "The broker keeps no history: it has no volume to keep it on.")


def mode():
    """'on' | 'trial'. With nowhere to keep that they were turned on, or no sign-in to know anyone by, the rules stay on
    trial: nobody could save, or turn them off."""
    try:
        return "on" if store.enabled() and hub_routes.configured() and store.rules()["on"] else "trial"
    except Exception as e:  # noqa: BLE001 — a file that can't be read: nobody is stopped by it
        _say_broken(e)
        return "trial"


def _say_broken(e):
    _BROKEN["why"] = type(e).__name__
    _log.warning("broker: the history can't be kept or read: %s", type(e).__name__)


def _doc(name):
    """A document as it stands, from memory: start() has read those a check needs. "analysis": the portal's list as last read
    here, for whose a sample is; None before anyone has asked for it."""
    if name == "analysis":
        return bp._analysis_cache["payload"]
    w = bp._CACHE.get(name)
    return w.get("doc") if isinstance(w, dict) else None


# ---- a save: before, and after -------------------------------------------------------------------------------------------
def _needs(name):
    """The other documents a check of this one reads: read before its lock is taken, so two saves can't wait for each
    other's."""
    if name == "portfolio":
        return [n for n in bp._DOC_IDS if n.startswith(("EXEC-", "BIZ-")) and bp.BIN_FOR.get(n)]
    return ["portfolio"] if name == "orders" or name.startswith(("EXEC-", "BIZ-")) else []


class Save:
    """One PUT /state: made before its document is locked, checked while it is, and told how it went."""

    def __init__(self, name, body, session):
        self.name, self.app = name, body.app if body.app in APPS else ("ops" if body.client == "ops" else "")
        self.day, self.can_sign, self.back = _day(body.day), bool(body.sign), bool(body.back)
        self.on, self.who, self.unchecked, self.stopped, self.changes, self.old, self.new = mode() == "on", None, False, [], [], None, None
        self.by = ""
        try:
            self.who, _ = person(session)
            self.by = rules.low((self.who or {}).get("email"))
            for n in _needs(name):
                bp._load_raw(n)
            self.users = users() if hub_routes.configured() else []
        except Exception as e:  # noqa: BLE001 — JSONBin away: who they are, or what the rule reads, isn't known now
            self.unchecked, self.users, self.by = True, [], self.by or claimed(session)
            _log.warning("broker: a save of %s couldn't be checked: %s", name, type(e).__name__)
        if not self.on:
            return
        if self.unchecked:
            raise HTTPException(status_code=503, detail={"reason": "unchecked", "message": "The broker can’t check this change right now. It stays on the page, which tries again."})
        if self.who is None:
            if not self.can_sign:
                raise HTTPException(status_code=426, detail=dict(bp._CLIENT_OUT_OF_DATE))
            raise HTTPException(status_code=401, detail={"reason": "signin", "message": "Sign in to the Hub to save."})

    def check(self, old, new):
        """With the document locked and its version right. Raises when the rules are on and one is broken: nothing is
        saved then, and the refusal is kept."""
        self.old, self.new = rules.sided(old if isinstance(old, dict) else {}, new if isinstance(new, dict) else {})
        try:
            self.changes = [c for c in rules.diff(self.old, self.new) if not rules.noise(c)]
            # ops/backup_docs.py puts a whole document back as the CTO, approvals and all
            if self.changes and not self.unchecked and not (self.app == "ops" and rules.is_top(self.who)):
                self.stopped = rules.check(self.name, self.old, self.new, self.who, _doc, self.day, self.users)
        except Exception:  # noqa: BLE001 — a document no rule foresaw: it goes in, and the full list says it wasn't checked
            _log.exception("broker: checking a save of %s", self.name)
            self.stopped, self.unchecked = [], True
        if self.on and self.stopped:
            hit = {repr(list(p)) for s in self.stopped for p in s["paths"]}
            self._keep(0, "refused", [c for c in self.changes if any(repr(list(c["path"][:n + 1])) in hit for n in range(len(c["path"])))])
            raise HTTPException(status_code=403, detail={"reason": "rule", "refused": self.stopped,
                                                         "you": {"orgRole": rules.role(self.who) or "ic", "leadDivisions": list(self.who.get("leadDivisions") or [])}})

    def done(self, version):
        if self.changes:
            self._keep(version, "script" if self.app == "ops" else "save", self.changes)

    def _keep(self, version, kind, changes):
        if not store.enabled():
            return
        note = dict({"back": 1} if self.back else {}, **({"unchecked": 1} if self.unchecked else {}))
        try:
            store.add(_now_ms(), self.by, self.app, self.name, version, kind,
                      store.parts(self.name, self.old, self.new, changes), note=note or None,
                      would=[{k: s[k] for k in ("rule", "obj", "who")} for s in self.stopped] or None)
            _BROKEN["why"] = None
        except Exception as e:  # noqa: BLE001 — the save stands whatever happens to its record
            _say_broken(e)

    def says(self):
        return {"rules": "on" if self.on else "trial", "signed": self.who is not None}


bp.GUARD = Save
bp.ROSTER = roster


def restored(name, old, new, who, version, copy_id):
    """A document put back from a backup (backup_routes.py): kept as a save of whoever put it back."""
    if not store.enabled():
        return
    try:
        a, b = old if isinstance(old, dict) else {}, new if isinstance(new, dict) else {}
        store.add(_now_ms(), who, "plan", name, version, "restore", store.parts(name, a, b, rules.diff(a, b)), note={"copy": copy_id})
    except Exception as e:  # noqa: BLE001
        _say_broken(e)


def by_portal(name, old, new, who, version, note):
    """What the Analysis Portal's samples changed by themselves (portal_routes.py): kept as a save of its own kind."""
    if not store.enabled():
        return
    try:
        store.add(_now_ms(), rules.low(who), "portal", name, version, "portal", store.parts(name, old, new, rules.diff(old, new)), note=note)
    except Exception as e:  # noqa: BLE001
        _say_broken(e)


def person_changed(by, act, about, **more):
    """A change in the Hub's Users (hub_routes.py): added, roles, disabled, enabled, removed, pin."""
    if not store.enabled():
        return
    try:
        store.add(_now_ms(), rules.low(by), "hub", "", 0, "people", note=dict({"act": act, "about": rules.low(about)}, **more))
    except Exception as e:  # noqa: BLE001
        _say_broken(e)


def health():
    """For /health: whether the history is kept, whether the rules are on, and what went wrong last."""
    if not store.enabled():
        return {"on": False, "rules": "trial"}
    return {"on": _BROKEN["why"] is None, "rules": mode(), "failed": _BROKEN["why"]}


# ---- who may see what (W-4 B) --------------------------------------------------------------------------------------------
def may_see(u, ref, plan, orders):
    if rules.is_top(u):
        return True
    if not ref:
        return False
    o = rules.find(plan, "objectives", ref)
    if o:
        return rules.owner_or_lead(u, o, plan)
    x = ((orders or {}).get("orders") or {}).get(ref) if isinstance((orders or {}).get("orders"), dict) else None
    if isinstance(x, dict):
        return any(rules.owner_or_lead(u, rules.find(plan, "objectives", x.get(k)), plan) for k in ("salesObjectiveId", "deliveringObjectiveId") if x.get(k))
    for k in ("initiatives", "milestones", "products", "models", "divisions"):
        r = rules.find(plan, k, ref)
        if r:
            p = rules.find(plan, "products", r.get("productId")) if k == "models" else None
            return rules.leads(u, ref if k == "divisions" else r.get("divisionId") or (p or {}).get("divisionId"), plan)
    return False


def _read(name):
    try:
        w = bp._load_raw(name)
    except HTTPException as e:
        raise _No(503, "unavailable", "The broker can’t read the plan right now. Try again in a minute.") from e
    return w.get("doc") if isinstance(w, dict) else {}


# ---- the routes ----------------------------------------------------------------------------------------------------------
@activity_router.get("/who")
@_answers
def who(x_hub_session: str = Header(default="")):
    try:
        u, ended = person(x_hub_session)
    except Exception as e:  # noqa: BLE001 — not known now: the page carries on as it was, and a save is checked again
        _log.warning("broker: /who can't read the users: %s", type(e).__name__)
        raise _No(503, "unavailable", "The broker can’t check your sign-in right now.")
    return {"ok": True, "rules": mode(), "signed": u is not None, "ended": ended, "email": rules.low((u or {}).get("email")), "history": store.enabled(),
            "signin": hub_routes.configured()}


REFS = re.compile(r"^[^\s,]{1,120}$")


@activity_router.get("/activity/last")
@_answers
def last(refs: str = Query(default=""), x_hub_session: str = Header(default="")):
    u = _signed_in(x_hub_session)
    _need_store()
    plan, asked = _read("portfolio"), [r for r in refs.split(",") if REFS.match(r)][:500]
    orders = _read("orders") if any(rules.find(plan, "objectives", r) is None for r in asked) else {}
    return {"ok": True, "last": store.last([r for r in asked if may_see(u, r, plan, orders)])}


@activity_router.get("/activity/of")
@_answers
def of(ref: str = Query(default=""), item: str = Query(default=""), before: int = Query(default=0), limit: int = Query(default=30), x_hub_session: str = Header(default="")):
    u = _signed_in(x_hub_session)
    _need_store()
    plan = _read("portfolio")
    if not may_see(u, ref, plan, _read("orders") if rules.find(plan, "objectives", ref) is None else {}):
        raise _No(403, "role", "Only its owners, its division’s lead, the CTO and the CEO see its history.")
    saves, more = store.of(ref, before or None, limit, item)
    for s in saves:
        s.pop("would", None)          # what a rule would have stopped is the CTO's and the CEO's to see
    return {"ok": True, "saves": saves, "more": more, "began": store.began()}


@activity_router.get("/activity")
@_answers
def every(since: int = Query(default=0), by: Any = Query(default=None), where: str = Query(default=""), would: int = Query(default=0),
          before: int = Query(default=0), limit: int = Query(default=40), x_hub_session: str = Header(default="")):
    _top(x_hub_session)
    _need_store()
    saves, more = store.every(since, before or None, rules.low(by) if isinstance(by, str) else None, where, bool(would), limit)
    return {"ok": True, "saves": saves, "more": more, "people": store.people(), "began": store.began()}


def _rules():
    r = store.rules()
    began = store.began()
    checked, stopped, unchecked = store.counts(r["at"] or 0)
    return {"ok": True, "on": r["on"], "at": r["at"], "by": r["by"], "began": began, "checked": checked, "stopped": stopped, "unchecked": unchecked,
            "signin": hub_routes.configured()}


@activity_router.get("/activity/rules")
@_answers
def get_rules(x_hub_session: str = Header(default="")):
    _top(x_hub_session)
    _need_store()
    return _rules()


@activity_router.post("/activity/rules")
@_answers
def turn(body: Any = Body(...), x_hub_session: str = Header(default="")):
    u = _top(x_hub_session)
    _need_store()
    on = body.get("on") if isinstance(body, dict) else None
    if not isinstance(on, bool):
        raise _No(400, "bad", "on: true or false")
    if on != store.rules()["on"]:
        try:
            store.set_rules(on, rules.low(u.get("email")), _now_ms())
        except Exception as e:  # noqa: BLE001
            _say_broken(e)
            raise _No(503, "unavailable", "The broker couldn’t keep that. Nothing changed; try again.")
        _log.info("broker: the rules are %s", "on" if on else "on trial again")
    return _rules()

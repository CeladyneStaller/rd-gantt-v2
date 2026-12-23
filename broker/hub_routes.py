"""
hub_routes.py: the Celadyne Hub's sign-in, its users and its shared settings, kept here so the Hub page holds no
JSONBin key and never sees a PIN hash (December 3, 2026). The rules: hub_store.py. PINs and the wrong-PIN counts:
auth_store.py, the same counts as the portal's sign-in (auth_routes.py), so wrong tries at either add up.

    GET  /hub/status                                        -> {ok, accounts}                 (no sign-in)
    POST /hub/signin       {email, pin, remember}           -> {ok, token, issuedAt, expiresAt, user}
    GET  /hub/me                                            -> {ok, user, expiresAt}
    POST /hub/me/prefs     {boardPrefs?, configuredTiles?, groupingConfig?, leadershipViewFilter?, sectionDefaults?}
    POST /hub/me/pin       {current, next}                  -> {ok, token, issuedAt, expiresAt}: this device stays in
    GET  /hub/settings                                      -> {ok, settings}
    POST /hub/settings     {trackers?, activeQuarter?}      admins
    GET  /hub/users                                         admins: {ok, users}
    POST /hub/users/add    {email, pin, role, orgRole, leadDivisions, leadUnits}   admins: {ok, user, demoted}
    POST /hub/users/edit   {email, role, orgRole, leadDivisions, leadUnits}        admins: {ok, user, demoted}
    POST /hub/users/disable    {email, disabled}                                   admins: {ok, user}
    POST /hub/users/remove     {email}                                             admins: {ok}
    POST /hub/users/reset-pin  {email, pin}                                        admins: {ok} (+ a token, your own)

Every route but status and signin takes the sign-in as `Authorization: Bearer <token>`. Other answers:
    400 {reason: "bad", message}            a request the page never sends
    401 {reason: "wrong", left, lockMinutes} a wrong PIN (sign-in, or the current PIN when changing it)
    401 {reason: "ended"}                   no token, a bad or expired one, or the person gone, disabled or signed out
                                            since: the page goes to Sign in
    403 {reason: "admin", message}          not an admin
    404 {reason: "missing", message}        nobody with that email
    409 {reason: "exists" | "last-admin" | "self", message}
    429 {reason: "locked", scope: "email" | "addr", until}
    502 {reason: "save", message}           JSONBin refused the write: nothing changed
    503 {reason: "unavailable"}             the users or settings bin can't be read: nothing counted, nothing changed
    503 {reason: "not-configured"}          HUB_SESSION_SECRET (32 characters or more) or USERS_BIN unset
All carry ok: false. The broker is the users bin's one writer: each change reads the bin fresh, changes it and writes
it back inside one lock, so two saves can't lose either; the Hub settings bin (HUB_CONFIG_BIN) the same way.
"""
import datetime
import functools
import os
import threading
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Body, Header, Request
from fastapi.responses import JSONResponse

import auth_routes
import auth_store as store
import broker_patch as bp
import hub_store as hs
from broker_patch import _CorsSafeRoute

hub_router = APIRouter(route_class=_CorsSafeRoute)
_USERS_WRITE = threading.Lock()
_SETTINGS_WRITE = threading.Lock()


def _env(name):
    return (os.environ.get(name) or "").strip()


def configured():
    """Whether the Hub can sign people in here (for /health)."""
    return hs.secret_ok(_env("HUB_SESSION_SECRET")) and bool(_env("USERS_BIN"))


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


def _need_configured():
    if not configured():
        raise _No(503, "not-configured")


def _text(v, most):
    return v if isinstance(v, str) and 0 < len(v) <= most else None


def _body(body):
    if not isinstance(body, dict):
        raise _No(400, "bad", "not an object")
    return body


def _email(body):
    e = _text(body.get("email"), store.MAX_EMAIL)
    if not e or not store.norm_email(e):
        raise _No(400, "bad", "email: a string")
    return store.norm_email(e)


def _addr(request):
    """The browser's network address, for the limit by address: X-Real-IP (Railway's proxy sets it), else the first
    X-Forwarded-For, else the connection's. One longer than an address can be counts as none."""
    h = request.headers
    a = (h.get("x-real-ip") or "").strip() or (h.get("x-forwarded-for") or "").split(",")[0].strip() or \
        (request.client.host if request.client else "")
    return a if len(a) <= store.MAX_ADDR else ""


def _users():
    try:
        return auth_routes.USERS.get(store.now_ms())
    except Exception as e:  # noqa: BLE001 — JSONBin away or refusing, a bad bin: not checkable now
        print(f"[hub] users bin unavailable: {type(e).__name__}", flush=True)
        raise _No(503, "unavailable")


def _claims(authorization):
    _need_configured()
    parts = (authorization or "").split(" ", 1)
    token = parts[1].strip() if len(parts) == 2 and parts[0] == "Bearer" else ""
    claims = hs.read(token, _env("HUB_SESSION_SECRET"), store.now_ms())
    if claims is None:
        raise _No(401, "ended")
    return claims


def _signed_in(authorization):
    claims = _claims(authorization)
    u = hs.session_user(_users(), claims)
    if u is None:
        raise _No(401, "ended")
    return claims, u


def _admin(authorization, message):
    claims, u = _signed_in(authorization)
    if u.get("role") != "admin":
        raise _No(403, "admin", message)
    return claims, u


def _record_of(raw):
    return raw.get("record") if isinstance(raw, dict) and isinstance(raw.get("record"), dict) else raw


def _write_users(change):
    """Read the users bin fresh, let change(users) alter its list in place (raising _No to stop with nothing
    written), write the bin back, and put the result in the read cache. One write at a time."""
    bin_id = _env("USERS_BIN")
    with _USERS_WRITE:
        try:
            record = _record_of(bp._jsonbin_get(bin_id))
        except Exception as e:  # noqa: BLE001
            print(f"[hub] users bin unavailable for a change: {bp._jsonbin_cause(e)}", flush=True)
            raise _No(503, "unavailable")
        users = record.get("users") if isinstance(record, dict) else None
        if not isinstance(users, list):
            print("[hub] the users bin holds no list of users: nothing changed", flush=True)
            raise _No(503, "unavailable")
        result = change(users)
        try:
            bp._jsonbin_put(bin_id, record)
        except Exception as e:  # noqa: BLE001
            print(f"[hub] users bin refused a change: {bp._jsonbin_cause(e)}", flush=True)
            raise _No(502, "save", "The change wasn’t saved. Try again.")
        auth_routes.USERS.put(users, store.now_ms())
        return result


def _check_pin(request, email, pin):
    """The record when this PIN is right, else the answer for a wrong or refused try (counted as the portal counts)."""
    addr = _addr(request)
    refused = auth_routes.LOCKS.refused(email, addr, store.now_ms())
    if refused:
        raise _No(429, "locked", scope=refused[0], until=refused[1])
    u = store.check_pin(_users(), email, pin)
    if u is None:
        r = auth_routes.LOCKS.wrong(email, addr, store.now_ms())
        if "locked" in r:
            print(f"[hub] {'an email' if r['locked'] == 'email' else 'a network address'} locked after wrong PINs", flush=True)
            raise _No(429, "locked", scope=r["locked"], until=r["until"])
        raise _No(401, "wrong", left=r["left"], lockMinutes=r["lockMs"] // 60000)
    auth_routes.LOCKS.right(email)
    return u


def _new_pin(body, key):
    pin = body.get(key)
    problem = hs.pin_problem(pin)
    if problem:
        raise _No(400, "bad", hs.PIN_WORDS[problem])
    return pin


def _token_for(email, issued, expires):
    return hs.sign(email, issued, expires, _env("HUB_SESSION_SECRET"))


def _touch_login(email, at):
    def change(users):
        u = store.find_user(users, email)
        if u is not None:
            u["lastLogin"] = at
    try:
        _write_users(change)
    except Exception as e:  # noqa: BLE001 — the sign-in stands; only "signed in N ago" in the admin list waits
        print(f"[hub] lastLogin not saved: {type(e).__name__}", flush=True)


# ---- signing in ------------------------------------------------------------------------------------------------------
@hub_router.get("/hub/status")
@_answers
def status():
    _need_configured()
    return {"ok": True, "accounts": hs.accounts(_users())}


@hub_router.post("/hub/signin")
@_answers
def signin(request: Request, background: BackgroundTasks, body: Any = Body(...)):
    _need_configured()
    body = _body(body)
    email = _email(body)
    pin = _text(body.get("pin"), store.MAX_PIN)
    if pin is None:
        raise _No(400, "bad", "pin: a string")
    u = _check_pin(request, email, pin)
    now = store.now_ms()
    expires = now + hs.lifetime_ms(body.get("remember") is not False)
    who = store.norm_email(u.get("email"))
    background.add_task(_touch_login, who, now)
    return {"ok": True, "token": _token_for(who, now, expires), "issuedAt": now, "expiresAt": expires,
            "user": hs.project(u)}


@hub_router.get("/hub/me")
@_answers
def me(authorization: str = Header(default="")):
    claims, u = _signed_in(authorization)
    return {"ok": True, "user": hs.project(u), "expiresAt": claims["x"]}


@hub_router.post("/hub/me/prefs")
@_answers
def save_prefs(body: Any = Body(...), authorization: str = Header(default="")):
    claims, _ = _signed_in(authorization)
    change, problem = hs.prefs_change(body)
    if problem:
        raise _No(400, "bad", problem)

    def apply(users):
        mine = hs.session_user(users, claims)
        if mine is None:
            raise _No(401, "ended")
        mine.update(change)
    _write_users(apply)
    return {"ok": True}


@hub_router.post("/hub/me/pin")
@_answers
def change_pin(request: Request, body: Any = Body(...), authorization: str = Header(default="")):
    claims, u = _signed_in(authorization)
    body = _body(body)
    current = _text(body.get("current"), store.MAX_PIN)
    if current is None:
        raise _No(400, "bad", "current: a string")
    new = _new_pin(body, "next")
    email = store.norm_email(u.get("email"))
    _check_pin(request, email, current)
    fields = store.new_pin(new)
    now = store.now_ms()

    def apply(users):
        mine = hs.session_user(users, claims)
        if mine is None:
            raise _No(401, "ended")
        mine.update(fields)
        mine["sessionsFrom"] = now
    _write_users(apply)
    return {"ok": True, "token": _token_for(email, now, claims["x"]), "issuedAt": now, "expiresAt": claims["x"]}


# ---- the Hub's shared settings ------------------------------------------------------------------------------------
def _read_settings():
    bin_id = _env("HUB_CONFIG_BIN")
    if not bin_id:
        raise RuntimeError("HUB_CONFIG_BIN is not configured")
    record = _record_of(bp._jsonbin_get(bin_id))
    return record if isinstance(record, dict) else {}


SETTINGS = store.Users(_read_settings)     # the same short cache as the users list's


@hub_router.get("/hub/settings")
@_answers
def get_settings(authorization: str = Header(default="")):
    _signed_in(authorization)
    try:
        stored = SETTINGS.get(store.now_ms())
    except Exception as e:  # noqa: BLE001
        print(f"[hub] settings bin unavailable: {type(e).__name__}", flush=True)
        raise _No(503, "unavailable")
    return {"ok": True, "settings": hs.served_settings(stored, _env("BROKER_TOKEN"))}


@hub_router.post("/hub/settings")
@_answers
def save_settings(body: Any = Body(...), authorization: str = Header(default="")):
    _, me_ = _admin(authorization, "Only admins can change Hub settings.")
    change, problem = hs.settings_change(body)
    if problem:
        raise _No(400, "bad", problem)
    bin_id = _env("HUB_CONFIG_BIN")
    if not bin_id:
        raise _No(503, "unavailable")
    with _SETTINGS_WRITE:
        try:
            raw = bp._jsonbin_get(bin_id)
        except Exception as e:  # noqa: BLE001
            print(f"[hub] settings bin unavailable for a change: {bp._jsonbin_cause(e)}", flush=True)
            raise _No(503, "unavailable")
        stored = _record_of(raw)
        at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        merged = hs.merged_settings(stored, change, store.norm_email(me_.get("email")), at)
        try:
            bp._jsonbin_put(bin_id, merged)
        except Exception as e:  # noqa: BLE001
            print(f"[hub] settings bin refused a change: {bp._jsonbin_cause(e)}", flush=True)
            raise _No(502, "save", "The change wasn’t saved. Try again.")
        SETTINGS.put(merged, store.now_ms())
    return {"ok": True, "settings": hs.served_settings(merged, _env("BROKER_TOKEN"))}


# ---- people (admins) ------------------------------------------------------------------------------------------------
USERS_ONLY = "Only admins can change users."


def _roles(body):
    roles, problem = hs.roles_change(body)
    if problem:
        raise _No(400, "bad", problem)
    return roles


def _target(users, email):
    u = store.find_user(users, email)
    if u is None:
        raise _No(404, "missing", "User no longer exists.")
    return u


def _role_of(u):
    """What decides who may do what: the Hub's role, the role in the company, the divisions led."""
    return {"role": u.get("role") or "user", "orgRole": u.get("orgRole") or "ic", "leads": sorted(str(d) for d in (u.get("leadDivisions") or []))}


def _told(by, act, email, **more):
    """Kept with the documents' history (December 22, 2026): who changed what someone may do. activity_routes.py asks this
    module who is signed in, so it is imported here only when there is something to tell."""
    import activity_routes
    activity_routes.person_changed((by or {}).get("email"), act, email, **more)


def _keep_an_admin(users):
    if not hs.has_admin(users):
        raise _No(409, "last-admin", hs.LAST_ADMIN)


@hub_router.get("/hub/users")
@_answers
def list_users(authorization: str = Header(default="")):
    _admin(authorization, USERS_ONLY)
    return {"ok": True, "users": [hs.project(u) for u in _users() if isinstance(u, dict) and store.norm_email(u.get("email"))]}


@hub_router.post("/hub/users/add")
@_answers
def add_user(body: Any = Body(...), authorization: str = Header(default="")):
    _, me_ = _admin(authorization, USERS_ONLY)
    body = _body(body)
    email = _email(body)
    pin = _new_pin(body, "pin")
    roles = _roles(body)
    fields = store.new_pin(pin)
    now = store.now_ms()

    def apply(users):
        if store.find_user(users, email) is not None:
            raise _No(409, "exists", "A user with that email already exists.")
        demoted = hs.demote_others(users, email, roles["orgRole"])
        u = hs.new_user(email, fields, roles, now)
        users.append(u)
        return hs.project(u), demoted
    user, demoted = _write_users(apply)
    _told(me_, "added", email, to=_role_of(user), demoted=demoted)
    return {"ok": True, "user": user, "demoted": demoted}


@hub_router.post("/hub/users/edit")
@_answers
def edit_user(body: Any = Body(...), authorization: str = Header(default="")):
    _, me_ = _admin(authorization, USERS_ONLY)
    body = _body(body)
    email = _email(body)
    roles = _roles(body)
    was = {}

    def apply(users):
        t = _target(users, email)
        was.update(_role_of(t))
        hs.set_roles(t, roles)
        demoted = hs.demote_others(users, email, roles["orgRole"])
        _keep_an_admin(users)
        return hs.project(t), demoted
    user, demoted = _write_users(apply)
    if was != _role_of(user):
        _told(me_, "roles", email, **{"from": was, "to": _role_of(user), "demoted": demoted})
    return {"ok": True, "user": user, "demoted": demoted}


@hub_router.post("/hub/users/disable")
@_answers
def disable_user(body: Any = Body(...), authorization: str = Header(default="")):
    _, me_ = _admin(authorization, USERS_ONLY)
    body = _body(body)
    email = _email(body)
    disabled = body.get("disabled")
    if not isinstance(disabled, bool):
        raise _No(400, "bad", "disabled: true or false")
    now = store.now_ms()

    def apply(users):
        t = _target(users, email)
        t["disabled"] = disabled
        if disabled:
            t["sessionsFrom"] = now
        _keep_an_admin(users)
        return hs.project(t)
    user = _write_users(apply)
    _told(me_, "disabled" if disabled else "enabled", email)
    return {"ok": True, "user": user}


@hub_router.post("/hub/users/remove")
@_answers
def remove_user(body: Any = Body(...), authorization: str = Header(default="")):
    _, me_ = _admin(authorization, USERS_ONLY)
    email = _email(_body(body))
    if email == store.norm_email(me_.get("email")):
        raise _No(409, "self", "You can’t remove yourself.")

    def apply(users):                 # you stay, and you're an admin: the Hub keeps one without a check here
        if not hs.remove(users, email):
            raise _No(404, "missing", "User no longer exists.")
    _write_users(apply)
    _told(me_, "removed", email)
    return {"ok": True}


@hub_router.post("/hub/users/reset-pin")
@_answers
def reset_pin(body: Any = Body(...), authorization: str = Header(default="")):
    claims, me_ = _admin(authorization, USERS_ONLY)
    body = _body(body)
    email = _email(body)
    fields = store.new_pin(_new_pin(body, "pin"))
    now = store.now_ms()

    def apply(users):
        t = _target(users, email)
        t.update(fields)
        t["sessionsFrom"] = now
    _write_users(apply)
    _told(me_, "pin", email)
    out = {"ok": True}
    if email == store.norm_email(me_.get("email")):       # your own: this device stays in
        out.update(token=_token_for(email, now, claims["x"]), issuedAt=now, expiresAt=claims["x"])
    return out

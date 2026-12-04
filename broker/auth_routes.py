"""
auth_routes.py: the Analysis Portal's own sign-in, checked here (December 3, 2026). Checking a PIN the Hub's way
and counting the wrong ones: auth_store.py.

    POST /auth/pin    {email, pin, addr}  -> 200 {ok: true, email, name, orgRole}
                                          -> 401 {ok: false, reason: "wrong", left, lockMinutes}
                                          -> 429 {ok: false, reason: "locked", scope: "email" | "addr", until}
    POST /auth/check  {email, i}          -> 200 {ok: true, active, name, orgRole}

Both answer only to SIGNIN_TOKEN (Authorization: Bearer <SIGNIN_TOKEN>), a secret this broker and the portal's
server share and no page holds; the broker token every page carries can't call them. 401 for any other token,
503 when SIGNIN_TOKEN is unset (closed). When the users bin can't be read: 503 {ok: false, reason:
"unavailable"}, and a try that couldn't be checked isn't counted. `addr` is the browser's network address as the
portal's server saw it, for the limit by address; `until` is when a lock ends, in ms since 1970. `active` is
false for an email that isn't in the bin or is disabled, or whose PIN was changed or reset after the portal's sign-in
began (`i`, ms since 1970; a sign-in that doesn't say counts as older than any change): the portal ends that sign-in.
The Hub's own sign-in (hub_routes.py) shares these wrong-PIN counts, LOCKS, and the users cache, USERS.
"""
import hmac
import os
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, HTTPException
from fastapi.responses import JSONResponse

import auth_store as store
import broker_patch as bp
import hub_store
from broker_patch import _CorsSafeRoute

auth_router = APIRouter(route_class=_CorsSafeRoute)


def configured():
    """Whether sign-in can work here: the shared token and the users bin both set (for /health)."""
    return bool((os.environ.get("SIGNIN_TOKEN") or "").strip() and (os.environ.get("USERS_BIN") or "").strip())


def require_signin_token(authorization: str = Header(default="")) -> None:
    token = (os.environ.get("SIGNIN_TOKEN") or "").strip()
    if not token:
        raise HTTPException(status_code=503, detail="sign-in not configured")
    parts = (authorization or "").split(" ", 1)
    supplied = parts[1] if len(parts) == 2 and parts[0] == "Bearer" else ""
    if not hmac.compare_digest(supplied.encode("utf-8"), token.encode("utf-8")):
        raise HTTPException(status_code=401, detail="unauthorized")


def _read_users():
    """The users bin's records. Raises when it can't be read, or holds no list of users: then no try is counted,
    where an empty list would count every try as wrong."""
    bin_id = (os.environ.get("USERS_BIN") or "").strip()
    if not bin_id:
        raise RuntimeError("USERS_BIN is not configured")
    raw = bp._jsonbin_get(bin_id)
    rec = (raw.get("record") or raw) if isinstance(raw, dict) else None
    users = rec.get("users") if isinstance(rec, dict) else None
    if not isinstance(users, list):
        raise RuntimeError("the users bin holds no list of users" if raw is not None else "users bin not found")
    return users


LOCKS = store.Locks()
USERS = store.Users(_read_users)


def _text(v, most):
    return v if isinstance(v, str) and 0 < len(v) <= most else None


def _email(body):
    email = _text(body.get("email"), store.MAX_EMAIL) if isinstance(body, dict) else None
    if not email or not store.norm_email(email):
        raise HTTPException(status_code=400, detail="email: a string")
    return store.norm_email(email)


def _person(u):
    name = u.get("name")
    role = u.get("orgRole")
    return {"email": store.norm_email(u.get("email")), "name": name.strip() if isinstance(name, str) and name.strip() else None,
            "orgRole": role if isinstance(role, str) and role else None}


def _users_or_none(now):
    try:
        return USERS.get(now)
    except Exception as e:  # noqa: BLE001 — JSONBin away or refusing, a bad bin: not checkable now
        print(f"[auth] users bin unavailable: {type(e).__name__}", flush=True)
        return None


UNAVAILABLE = {"ok": False, "reason": "unavailable"}


def _locked(scope, until):
    return JSONResponse(status_code=429, content={"ok": False, "reason": "locked", "scope": scope, "until": until})


@auth_router.post("/auth/pin", dependencies=[Depends(require_signin_token)])
def post_pin(body: Any = Body(...)):
    email = _email(body)
    pin = _text(body.get("pin"), store.MAX_PIN)
    if pin is None:
        raise HTTPException(status_code=400, detail="pin: a string")
    addr = _text(body.get("addr"), store.MAX_ADDR) or ""
    refused = LOCKS.refused(email, addr, store.now_ms())
    if refused:
        return _locked(*refused)
    users = _users_or_none(store.now_ms())
    if users is None:
        return JSONResponse(status_code=503, content=dict(UNAVAILABLE))
    u = store.check_pin(users, email, pin)
    if u is None:
        r = LOCKS.wrong(email, addr, store.now_ms())
        if "locked" in r:
            print(f"[auth] {'an email' if r['locked'] == 'email' else 'a network address'} locked after wrong PINs", flush=True)
            return _locked(r["locked"], r["until"])
        return JSONResponse(status_code=401, content={"ok": False, "reason": "wrong", "left": r["left"],
                                                      "lockMinutes": r["lockMs"] // 60000})
    LOCKS.right(email)
    return dict({"ok": True}, **_person(u))


@auth_router.post("/auth/check", dependencies=[Depends(require_signin_token)])
def post_check(body: Any = Body(...)):
    email = _email(body)
    issued = body.get("i") if isinstance(body.get("i"), int) else 0
    users = _users_or_none(store.now_ms())
    if users is None:
        return JSONResponse(status_code=503, content=dict(UNAVAILABLE))
    u = store.find_user(users, email)
    if u is None:
        return {"ok": True, "active": False, "email": email, "name": None, "orgRole": None}
    return dict({"ok": True, "active": hub_store.active_since(u, issued)}, **_person(u))

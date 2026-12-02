"""
usage_routes.py: the routes for app usage (November 30, 2026). The store and what it keeps: usage_store.py.

    POST  /usage            the shared broker token (every page sends it): add a page's counts. 204.
                            Or USAGE_POST_TOKEN (December 1): the Analysis Portal's server passing on its page's
                            counts; it adds the portal's counts only (403 for another app's) and opens nothing else.
                            USAGE_DB unset: 204 and nothing kept, so the pages may ship before the volume.
                            Since December 1 a page also sends `slots`, the same counts by the quarter hour.
    GET   /usage/days?from=YYYY-MM-DD&to=YYYY-MM-DD      -> {cols, rows}    at most 400 days
    GET   /usage/slots?from=<q>&to=<q>                   -> {cols, rows}    quarter hours since 1970 (UTC), at most 14 days
    GET   /usage/settings   -> {keepDays, includeMe, resolution, firstDay, bytes}
    PATCH /usage/settings   {keepDays?: 183 | 396 | 0, includeMe?: bool, resolution?: '15m' | '30m' | '1h' | 'day' | 'month'}
    POST  /usage/forget     {email}  -> {email, deleted}: every count for that person goes
The last five answer only to USAGE_KEY (Authorization: Bearer <USAGE_KEY>), never to the broker token every
page holds: 401 for any other key, 503 when USAGE_KEY is unset (reads stay closed), 503 when USAGE_DB is unset.
POST, not DELETE, for forget: the broker's CORS allows GET, PUT, POST, PATCH and OPTIONS only.
"""
import datetime
import hmac
import os
import re
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query, Response

import usage_store as store
from broker_patch import _CorsSafeRoute

usage_router = APIRouter(route_class=_CorsSafeRoute)


def require_usage_key(authorization: str = Header(default="")) -> None:
    key = (os.environ.get("USAGE_KEY") or "").strip()
    if not key:
        raise HTTPException(status_code=503, detail="usage key not configured")
    parts = (authorization or "").split(" ", 1)
    supplied = parts[1] if len(parts) == 2 and parts[0] == "Bearer" else ""
    if not hmac.compare_digest(supplied.encode("utf-8"), key.encode("utf-8")):
        raise HTTPException(status_code=401, detail="unauthorized")


def usage_poster(authorization: str = Header(default="")) -> str:
    """Who may add counts: 'page' with the shared broker token, 'portal' with USAGE_POST_TOKEN (the Analysis
    Portal's server). The broker token is tried first, so the two set to the same value still serve the pages.
    401 for anything else; 500, as require_token, when there is no broker token and no portal token matched."""
    parts = (authorization or "").split(" ", 1)
    supplied = (parts[1] if len(parts) == 2 and parts[0] == "Bearer" else "").encode("utf-8")
    page = (os.environ.get("BROKER_TOKEN") or "").strip().encode("utf-8")
    portal = (os.environ.get("USAGE_POST_TOKEN") or "").strip().encode("utf-8")
    if page and hmac.compare_digest(supplied, page):
        return "page"
    if portal and hmac.compare_digest(supplied, portal):
        return "portal"
    if not page:
        raise HTTPException(status_code=500, detail="broker token not configured")
    raise HTTPException(status_code=401, detail="unauthorized")


def _kept():
    if not store.enabled():
        raise HTTPException(status_code=503, detail="usage is not kept on this broker: set USAGE_DB")


@usage_router.post("/usage", status_code=204)
def post_usage(body: Any = Body(...), poster: str = Depends(usage_poster)):
    if not store.enabled():
        return Response(status_code=204)
    try:
        email, app, src, dev, rows = store.clean_batch(body)
        slots = store.clean_slots(body)
    except store.TooMany as e:
        raise HTTPException(status_code=413, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if poster == "portal" and app != "portal":
        raise HTTPException(status_code=403, detail="this token adds the Analysis Portal's counts only")
    store.record(email, app, src, dev, rows, slots=slots)
    return Response(status_code=204)


@usage_router.get("/usage/days", dependencies=[Depends(require_usage_key)])
def get_days(start: str = Query(..., alias="from"), end: str = Query(..., alias="to")):
    _kept()
    a, b = store.parse_day(start), store.parse_day(end)
    if a is None or b is None or b < a:
        raise HTTPException(status_code=400, detail="from and to: days as YYYY-MM-DD, from first")
    if (b - a) > datetime.timedelta(days=store.MAX_RANGE_DAYS):
        raise HTTPException(status_code=400, detail=f"at most {store.MAX_RANGE_DAYS} days at a time")
    return store.days(a.isoformat(), b.isoformat())


@usage_router.get("/usage/slots", dependencies=[Depends(require_usage_key)])
def get_slots(start: str = Query(..., alias="from"), end: str = Query(..., alias="to")):
    _kept()
    a, b = (int(x) if re.fullmatch(r"[0-9]{1,12}", x) else None for x in (start, end))
    if a is None or b is None or b < a:
        raise HTTPException(status_code=400, detail="from and to: quarter hours since 1970 (UTC), from first")
    if b - a >= store.MAX_RANGE_Q:
        raise HTTPException(status_code=400, detail=f"at most {store.MAX_RANGE_Q} quarter hours (14 days) at a time")
    return store.quarters(a, b)


@usage_router.get("/usage/settings", dependencies=[Depends(require_usage_key)])
def get_settings():
    _kept()
    return store.get_settings()


@usage_router.patch("/usage/settings", dependencies=[Depends(require_usage_key)])
def patch_settings(body: Any = Body(...)):
    _kept()
    try:
        return store.set_settings(body)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@usage_router.post("/usage/forget", dependencies=[Depends(require_usage_key)])
def forget(body: Any = Body(...)):
    _kept()
    email = body.get("email") if isinstance(body, dict) else None
    try:
        n = store.forget(email)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"email": email.strip().lower(), "deleted": n}

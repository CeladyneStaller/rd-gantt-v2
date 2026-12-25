"""
score_routes.py: every score as each night ended, and the lines the pages draw from them (December 23, 2026; N-3 of the
suite audit, T-1 to T-6 all A: claude/scores-over-time.md in the project docs). What is kept: score_store.py. How a night
is worked out: score_engine.py. The pages: calm/mods/trend.

    GET  /scores          -> {ok, on: true, nights, hand, taken, s, missed}   score_store.record(): the last five quarters
                                          missed: the last night that should be there and isn't, an hour after it was due
                             {ok, on: false, why}      no night can be kept here and none has been: the pages draw no lines
    POST /scores/nights   {day, copy, taken, docs: {name: document}, by} -> {ok, day, kept, n}
                                          a night from a copy made by hand (ops/score_backups.py), taken then (ms). kept:
                                          false when that night is there already, and stays as it is

Reading takes the broker token, as the documents do: whoever sees today's scores sees the lines (T-6 A). They name no one.
Adding a night is for the CTO and the CEO, as putting a backup back is (backup_routes._person). Other answers carry
{ok: false, reason, message}: 400 bad | early (the night hasn't ended), 401 ended, 403 role, 422 failed (the engine
couldn't work it out), 503 off | unavailable.

The run looks at the clock after the nightly copy has (backup_routes.AFTER), and scores each night's copy that has no
scores yet, oldest first: last night's, and after a deploy every older one still kept. So a night is late when its copy
is, never lost while the copy lasts. One that fails is tried again after 10, 20, 40 and then every 60 minutes. A copy is
taken at 09:00 UTC, 2 in the morning in Boise, so it holds the day that has just ended: copy 2026-12-24 is the night of
December 23.
"""
import datetime
import functools
import logging
import re
import sqlite3
import time
from typing import Any

from fastapi import APIRouter, Body, Depends, Header
from fastapi.responses import JSONResponse

import backup_routes
import backup_store
import score_engine as engine
import score_store as store
from backup_routes import _No
from broker_patch import _CorsSafeRoute, require_token

_log = logging.getLogger("uvicorn.error")
score_router = APIRouter(route_class=_CorsSafeRoute, dependencies=[Depends(require_token)])
DAY0 = datetime.date(2020, 1, 1)
NAME = re.compile(r"^(?:portfolio|orders|(?:EXEC|BIZ|SPEC)-.+)\Z")       # the documents a score rests on
LATE = 3600              # seconds after a night was due before it counts as missed
_FAILED = {}             # night -> {tries, why, at, again}


def _answers(fn):
    @functools.wraps(fn)
    def run(*a, **kw):
        try:
            return fn(*a, **kw)
        except _No as no:
            return JSONResponse(status_code=no.status, content=no.body)
        except (sqlite3.Error, OSError) as e:
            _log.warning("broker: the nights' scores can't be read or written: %s", type(e).__name__)
            return JSONResponse(status_code=503, content={"ok": False, "reason": "unavailable", "message": "The nights’ scores can’t be read right now."})
    return run


def off():
    """'' when nights are being scored here; else why not."""
    if not store.enabled():
        return "this broker has no volume to keep them on"
    return engine.ready() or ("" if backup_store.enabled() else "backups are off")


def day_of(copy_id):
    """The day a night's copy holds: the one before its date."""
    return (datetime.date.fromisoformat(copy_id[:10]) - DAY0).days - 1


def iso(day):
    return (DAY0 + datetime.timedelta(days=day)).isoformat()


def last_due(now):
    """(the last night that has ended, when its copy was due)"""
    copy_id, due = backup_store.night_of(now)
    return day_of(copy_id), due


def scores_of(docs, day):
    """A copy's scores as `day` ended. A plan with nothing scored yet has none, and that is a night too."""
    docs = {n: d for n, d in docs.items() if NAME.match(n)}
    if not isinstance(docs.get("portfolio"), dict):
        raise engine.Failed("it holds no plan")
    return engine.scores(docs, day)


# ---- the run ---------------------------------------------------------------------------------------------------------
def tick(now=None):
    """One look: score each night's copy that has no scores yet. 'off', or how many nights were kept."""
    now = time.time() if now is None else now
    if off():
        return "off"
    there, kept = store.days(), 0
    for copy_id in sorted(i for i in backup_store.ids() if backup_store.kind_of(i) == "night"):
        day = day_of(copy_id)
        if day in there or now < _FAILED.get(day, {}).get("again", 0):
            continue
        try:
            m = backup_store.manifest(copy_id)
            out = scores_of({n: backup_store.document(copy_id, n)["doc"] for n in m["docs"] if NAME.match(n)}, day)
            store.put(day, out, "night", copy_id, int((m.get("at") or now) * 1000), int(now * 1000))
        except Exception as e:  # noqa: BLE001 — whatever went wrong, it is said and tried again
            tries = _FAILED.get(day, {}).get("tries", 0) + 1
            why = str(e)[:200] if isinstance(e, (engine.Failed, backup_store.Broken)) else backup_routes._why(e)
            wait = backup_store.RETRY_MIN[min(tries, len(backup_store.RETRY_MIN)) - 1]
            _FAILED[day] = {"tries": tries, "why": why, "at": now, "again": now + 60 * wait}
            _log.warning("broker: the night of %s wasn't scored (try %s): %s", iso(day), tries, why)
            continue
        _FAILED.pop(day, None)
        kept += 1
        _log.info("broker: the night of %s is scored", iso(day))
    return kept


def missed(now):
    """The last night that should have scores by now and hasn't; else None."""
    day, due = last_due(now)
    return day if now - due > LATE and day not in store.days() else None


def health():
    """For /health: whether nights are scored here, how many there are, the last one, and whether one is missing."""
    try:
        there = store.days()
        why = off()
        if why:
            return {"on": False, "why": why, "nights": len(there)}
        return {"on": True, "nights": len(there), "last": iso(max(there)) if there else None, "failed": missed(time.time()) is not None}
    except (sqlite3.Error, OSError):
        return {"on": False, "why": "the volume can’t be read"}


# ---- the routes ------------------------------------------------------------------------------------------------------
@score_router.get("/scores")
@_answers
def read_scores():
    now, why = time.time(), off()
    if why and not store.days():
        return {"ok": True, "on": False, "why": why}
    # an answer of its own: FastAPI's encoder would walk every number first
    return JSONResponse(dict({"ok": True, "on": True, "missed": None if why else missed(now)}, **store.record(last_due(now)[0] - store.NIGHTS + 1)))


@score_router.post("/scores/nights")
@_answers
def add_night(body: Any = Body(default=None), x_hub_session: str = Header(default="")):
    body = body if isinstance(body, dict) else {}
    who = backup_routes._person(x_hub_session, body.get("by"))
    why = off()
    if why:
        raise _No(503, "off", "Nights aren’t scored here: " + why + ".")
    day, docs = body.get("day"), body.get("docs")
    if not isinstance(day, int) or isinstance(day, bool) or day < 0 or not isinstance(docs, dict) or not isinstance(docs.get("portfolio"), dict):
        raise _No(400, "bad", "day: a day number; docs: the documents by name, the plan (portfolio) among them")
    now = time.time()
    if day > last_due(now)[0]:
        raise _No(400, "early", "That night hasn’t ended yet.")
    if day in store.days():
        return {"ok": True, "day": day, "kept": False, "n": len(store.night(day))}
    taken = body.get("taken")
    taken = taken / 1000 if isinstance(taken, (int, float)) and not isinstance(taken, bool) and 0 < taken <= now * 1000 else store.ends(day) / 1000
    try:
        out = scores_of(docs, day)
        if not out:
            raise engine.Failed("nothing in it has a score")
    except engine.Failed as e:
        raise _No(422, "failed", "That copy couldn’t be scored: " + str(e) + ".")
    kept = store.put(day, out, "hand", str(body.get("copy") or "")[:80], int(taken * 1000), int(now * 1000))
    _FAILED.pop(day, None)
    _log.info("broker: the night of %s is scored from a copy made by hand, sent by %s", iso(day), who or "someone")
    return {"ok": True, "day": day, "kept": kept, "n": len(out)}

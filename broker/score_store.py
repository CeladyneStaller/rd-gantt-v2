"""
score_store.py: every night's scores, kept for good (December 23, 2026; N-3 of the suite audit, claude/scores-over-time.md
in the project docs). The nights and the routes: score_routes.py. How a night is worked out: score_engine.py.

One SQLite file on the volume Railway attached to this service (scores.db there; SCORES_DB overrides it, and beside the
usage counts when only USAGE_DB is set). With none of them nothing is kept, and the pages show scores as they did before.

    nights   one row a night: day (days since 2020-01-01, the day that had just ended), src ('night': from the broker's
             own copy, 'hand': from a copy made by hand), copy (the backup's id), taken (ms, when that copy was taken),
             at (ms, when it was worked out) and z (its scores, {key: number} as rdcore.js nightScores gives them,
             compressed)

A night is written once. A target or a rule changed later never changes what was kept, so a line goes on showing what
people saw. The real plan's 265 numbers of November 9 take under 2 KB: less than a megabyte a year.

Nothing here reads a document or the clock.
"""
import json
import os
import sqlite3
import threading
import zlib

from backup_store import NIGHT_HOUR

NIGHTS = 460             # what the pages are sent: five quarters. Older nights stay in the file
_LAST = {}               # the last record sent, for as long as no night is added
_LOCK = threading.Lock()
DAY0_MS, HOUR_MS = 1577836800000, 3600000        # 2020-01-01


def _env(name):
    return (os.environ.get(name) or "").strip()


def path():
    if _env("SCORES_DB"):
        return _env("SCORES_DB")
    if _env("RAILWAY_VOLUME_MOUNT_PATH"):
        return os.path.join(_env("RAILWAY_VOLUME_MOUNT_PATH"), "scores.db")
    beside = os.path.dirname(_env("USAGE_DB"))
    return os.path.join(beside, "scores.db") if beside else ""


def enabled():
    return bool(path())


class _Open:
    def __enter__(self):
        self.con = sqlite3.connect(path(), timeout=10)
        self.con.execute("CREATE TABLE IF NOT EXISTS nights (day INTEGER PRIMARY KEY, src TEXT NOT NULL, copy TEXT NOT NULL, "
                         "taken INTEGER NOT NULL, at INTEGER NOT NULL, z BLOB NOT NULL)")
        return self.con

    def __exit__(self, kind, *_):
        try:
            if kind is None:
                self.con.commit()
            else:
                self.con.rollback()
        finally:
            self.con.close()


def ends(day):
    """When a night's copy is taken (ms): the hour of the nightly run, the morning after."""
    return DAY0_MS + ((day + 1) * 24 + NIGHT_HOUR) * HOUR_MS


def put(day, scores, src, copy, taken, at):
    """Keep a night. False when it is there already: what was kept stands."""
    z = zlib.compress(json.dumps(scores, sort_keys=True, separators=(",", ":")).encode("utf-8"), 9)
    with _Open() as con:
        return con.execute("INSERT OR IGNORE INTO nights (day, src, copy, taken, at, z) VALUES (?, ?, ?, ?, ?, ?)",
                           (day, src, copy, taken, at, z)).rowcount == 1


def days():
    """{day: src} of every night there is."""
    if not enabled() or not os.path.exists(path()):
        return {}
    with _Open() as con:
        return dict(con.execute("SELECT day, src FROM nights ORDER BY day"))


def night(day):
    """One night's scores; None when there are none."""
    with _Open() as con:
        r = con.execute("SELECT z FROM nights WHERE day = ?", (day,)).fetchone()
    return json.loads(zlib.decompress(r[0])) if r else None


def record(first):
    """The nights from `first` on, as the pages draw them:
        nights  [[from, to], …]                 the nights there are, runs of them; a night between two runs has none
        hand    [day, …]                        those that come from a copy made by hand
        taken   {day: ms}                       when the copy was taken, where that is an hour or more from the night's end
        s       {key: [[day, number|null], …]}  a number holds until the next one; null: no score from then on
    """
    with _LOCK:
        with _Open() as con:
            mark = (path(), first) + tuple(con.execute("SELECT COUNT(*), MAX(at), SUM(day) FROM nights WHERE day >= ?", (first,)).fetchone())
            if _LAST.get("mark") == mark:
                return _LAST["record"]
            rows = con.execute("SELECT day, src, taken, z FROM nights WHERE day >= ? ORDER BY day", (first,)).fetchall()
        runs, hand, off, s, was = [], [], {}, {}, {}
        for day, src, taken, z in rows:
            if runs and runs[-1][1] == day - 1:
                runs[-1][1] = day
            else:
                runs.append([day, day])
            if src == "hand":
                hand.append(day)
            if abs(taken - ends(day)) >= HOUR_MS:
                off[str(day)] = taken
            now = json.loads(zlib.decompress(z))
            for k, v in now.items():
                if was.get(k) != v:
                    s.setdefault(k, []).append([day, v])
            for k in was:
                if k not in now:
                    s[k].append([day, None])
            was = now
        _LAST.update(mark=mark, record={"nights": runs, "hand": hand, "taken": off, "s": s})
        return _LAST["record"]

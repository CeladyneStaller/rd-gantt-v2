"""
usage_store.py: how the six apps are used, kept for the CTO's Usage page (November 30, 2026).

Counted in the pages (calm/kit/usage.js) and sent as POST /usage; read with GET /usage/days by the Usage
page, which only USAGE_KEY opens (usage_routes.py). Nothing here is a document: it is not in JSONBin (the
public Hub page carries a JSONBin key) but in one SQLite file, USAGE_DB, on a Railway volume.

One row per local day, person, app, kind, key, tab, where and device, holding a count n:
    kind  open     the page loaded its documents                 key ''
          tab      a tab or sidebar page was chosen                key the tab ('gates', 'ship')
          sheet    a sheet opened                                  key its kind ('gates.revise')
          save     a document saved                                key its kind ('exec', 'orders', 'portfolio', 'spec')
          refused  a save was refused                              key 'conflict' | 'offline' | 'outdated' | 'rule' | 'signin'
          active   a minute with a click, key, scroll or touch     key ''
    email the Hub sign-in, lower case; '' when the page couldn't see one (a Confluence embed)
    src   'direct' | 'embed'        dev 'desktop' | 'phone'
No content is ever stored: tabs and sheets are names from the code, and anything else is refused.

And since December 1, one row per quarter hour as well (the table usage_q), for the Usage page's finer
resolutions (15 minutes, 30 minutes, an hour): the same counts, keyed by q, the quarter hours since 1970-01-01 00:00
UTC, in place of the day. The pages send them as `slots` beside `counts`, so a broker from before keeps the day
counts and leaves the rest. They are kept, pruned and forgotten with the day counts.

Unset USAGE_DB and the broker keeps nothing: POST /usage answers 204 and the reads say why (503).
Writers at once need no lock of their own: each write is one SQLite transaction, and a writer waits its turn
(timeout 10 s). Rows older than the kept span (settings.keepDays: 396 days, about 13 months, by default; 183; 0 = for good)
are deleted day by day, on the first write of each day.
"""
import datetime
import json
import os
import re
import sqlite3

KINDS = ("open", "tab", "sheet", "save", "refused", "active")
APPS = ("exec", "sales", "plan", "spec", "mine", "orders", "portal")   # portal: the Analysis Portal, from the Hub's address (December 1)
SRCS = ("direct", "embed")
DEVS = ("desktop", "phone")
MAX_COUNTS = 200            # counts in one request
MAX_N = 1440                # one count's n: a day's minutes
MAX_RANGE_DAYS = 400        # GET /usage/days
Q_SECONDS = 900             # a quarter hour
Q_PER_DAY = 96
MAX_RANGE_Q = 14 * Q_PER_DAY   # GET /usage/slots: two weeks of quarter hours
RESOLUTIONS = ("15m", "30m", "1h", "day", "month")   # the Usage page's time resolution (December 1)
DEFAULT_RESOLUTION = "day"
KEEP_CHOICES = (183, 396, 0)
DEFAULT_KEEP_DAYS = 396
KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,63}$")
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
EMAIL_RE = re.compile(r"^[^\s@]{1,64}@[^\s@]{1,190}$")
COLS = ("day", "email", "app", "kind", "key", "tab", "src", "dev", "n")
Q_COLS = ("q", "email", "app", "kind", "key", "tab", "src", "dev", "n")

_PRUNED = {"day": None}


class TooMany(ValueError):
    """More counts in one request than MAX_COUNTS (413)."""


def db_path():
    return (os.environ.get("USAGE_DB") or "").strip()


def enabled():
    return bool(db_path())


def _connect():
    con = sqlite3.connect(db_path(), timeout=10)
    con.execute(
        "CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, email TEXT NOT NULL, app TEXT NOT NULL, "
        "kind TEXT NOT NULL, key TEXT NOT NULL, tab TEXT NOT NULL, src TEXT NOT NULL, dev TEXT NOT NULL, "
        "n INTEGER NOT NULL, PRIMARY KEY (day, email, app, kind, key, tab, src, dev)) WITHOUT ROWID")
    con.execute(
        "CREATE TABLE IF NOT EXISTS usage_q (q INTEGER NOT NULL, email TEXT NOT NULL, app TEXT NOT NULL, "
        "kind TEXT NOT NULL, key TEXT NOT NULL, tab TEXT NOT NULL, src TEXT NOT NULL, dev TEXT NOT NULL, "
        "n INTEGER NOT NULL, PRIMARY KEY (q, email, app, kind, key, tab, src, dev)) WITHOUT ROWID")
    con.execute("CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    return con


def _today():
    return datetime.datetime.now(datetime.timezone.utc).date()


def parse_day(s):
    """A real calendar day 'YYYY-MM-DD', or None."""
    if not isinstance(s, str) or not DAY_RE.match(s):
        return None
    try:
        return datetime.date.fromisoformat(s)
    except ValueError:
        return None


def clean_batch(body, today=None):
    """A request's counts, checked. Returns (email, app, src, dev, [(day, kind, key, tab, n), ...]).
    The person, app, where and device must be right or the request is refused (ValueError -> 400); a count
    that isn't (an unknown kind, a name that isn't a code name, a day more than a day or two from today)
    is left out, so a newer page talking to an older broker loses only what this one doesn't know."""
    if not isinstance(body, dict):
        raise ValueError("expected an object")
    app = body.get("app")
    if app not in APPS:
        raise ValueError("unknown app")
    email = body.get("email") or ""
    if not isinstance(email, str):
        raise ValueError("bad email")
    email = email.strip().lower()
    if email and not EMAIL_RE.match(email):
        raise ValueError("bad email")
    src = body.get("src") or "direct"
    dev = body.get("dev") or "desktop"
    if src not in SRCS or dev not in DEVS:
        raise ValueError("bad src or dev")
    counts = body.get("counts")
    if not isinstance(counts, list):
        raise ValueError("counts must be a list")
    if len(counts) > MAX_COUNTS:
        raise TooMany(f"at most {MAX_COUNTS} counts a request")
    t = today or _today()
    lo, hi = t - datetime.timedelta(days=2), t + datetime.timedelta(days=1)
    rows = {}
    for c in counts:
        if not isinstance(c, list) or len(c) != 5:
            continue
        day, kind, key, tab, n = c
        d = parse_day(day)
        if d is None or d < lo or d > hi or not _count_ok(kind, key, tab, n):
            continue
        k = (day, kind, key, tab)
        rows[k] = min(MAX_N, rows.get(k, 0) + n)
    return email, app, src, dev, [k + (n,) for k, n in rows.items()]


def _count_ok(kind, key, tab, n):
    """One count's kind, code names and number, as kept: a known kind, names from the code, n from 1 to MAX_N."""
    if kind not in KINDS or not isinstance(key, str) or not isinstance(tab, str):
        return False
    if (key and not KEY_RE.match(key)) or (tab and not KEY_RE.match(tab)):
        return False
    if kind in ("open", "active") and key:
        return False
    if kind == "refused" and key not in ("conflict", "offline", "outdated", "rule", "signin"):      # the last two since December 22: who may change what
        return False
    return not isinstance(n, bool) and isinstance(n, int) and 1 <= n <= MAX_N


def now_q(now=None):
    """The quarter hour now: quarter hours since 1970-01-01 00:00 UTC."""
    t = now or datetime.datetime.now(datetime.timezone.utc)
    return int(t.timestamp()) // Q_SECONDS


def clean_slots(body, now=None):
    """A request's quarter-hour counts (December 1), checked as its day counts are: [(q, kind, key, tab, n), ...].
    `slots` is [[q, kind, key, tab, n], ...] beside `counts`; none sent (a page from before) is none kept. A slot
    that isn't right, or more than two days back or a day ahead, is left out; more than MAX_COUNTS is TooMany."""
    slots = body.get("slots") if isinstance(body, dict) else None
    if not isinstance(slots, list):
        return []
    if len(slots) > MAX_COUNTS:
        raise TooMany(f"at most {MAX_COUNTS} slots a request")
    q0 = now_q(now)
    rows = {}
    for c in slots:
        if not isinstance(c, list) or len(c) != 5:
            continue
        q, kind, key, tab, n = c
        if not isinstance(q, int) or q < q0 - 2 * Q_PER_DAY or q > q0 + Q_PER_DAY:   # true and false are 1 and 0: long past
            continue
        if not _count_ok(kind, key, tab, n):
            continue
        k = (q, kind, key, tab)
        rows[k] = min(MAX_N, rows.get(k, 0) + n)
    return [k + (n,) for k, n in rows.items()]


def _settings(con):
    got = dict(con.execute("SELECT k, v FROM settings").fetchall())
    out = {"keepDays": DEFAULT_KEEP_DAYS, "includeMe": False, "resolution": DEFAULT_RESOLUTION}
    for k in out:
        if k in got:
            try:
                out[k] = json.loads(got[k])
            except ValueError:
                pass
    if out["keepDays"] not in KEEP_CHOICES:
        out["keepDays"] = DEFAULT_KEEP_DAYS
    out["includeMe"] = bool(out["includeMe"])
    if out["resolution"] not in RESOLUTIONS:
        out["resolution"] = DEFAULT_RESOLUTION
    return out


def _prune(con, today, force=False):
    """Delete rows older than the kept span, at most once a day (or now, when the span changed)."""
    day = today.isoformat()
    if _PRUNED["day"] == day and not force:
        return 0
    keep = _settings(con)["keepDays"]
    _PRUNED["day"] = day
    if not keep:
        return 0
    cut = today - datetime.timedelta(days=keep)
    n = con.execute("DELETE FROM usage WHERE day < ?", (cut.isoformat(),)).rowcount
    return n + con.execute("DELETE FROM usage_q WHERE q < ?", ((cut - datetime.date(1970, 1, 1)).days * Q_PER_DAY,)).rowcount


def record(email, app, src, dev, rows, today=None, slots=()):
    """Add the counts to the store: the day counts, and the same by the quarter hour (clean_slots). Returns how
    many rows were added to."""
    if not rows and not slots:
        return 0
    con = _connect()
    try:
        with con:
            con.executemany(
                "INSERT INTO usage (day, email, app, kind, key, tab, src, dev, n) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (day, email, app, kind, key, tab, src, dev) DO UPDATE SET n = n + excluded.n",
                [(d, email, app, kind, key, tab, src, dev, n) for (d, kind, key, tab, n) in rows])
            con.executemany(
                "INSERT INTO usage_q (q, email, app, kind, key, tab, src, dev, n) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (q, email, app, kind, key, tab, src, dev) DO UPDATE SET n = n + excluded.n",
                [(q, email, app, kind, key, tab, src, dev, n) for (q, kind, key, tab, n) in slots])
            _prune(con, today or _today())
    finally:
        con.close()
    return len(rows) + len(slots)


def days(start, end):
    """Every row from start to end, both included, as {cols, rows} (rows are lists, in cols' order)."""
    con = _connect()
    try:
        got = con.execute(
            "SELECT day, email, app, kind, key, tab, src, dev, n FROM usage WHERE day >= ? AND day <= ? "
            "ORDER BY day, email, app, kind, key, tab, src, dev", (start, end)).fetchall()
    finally:
        con.close()
    return {"cols": list(COLS), "rows": [list(r) for r in got]}


def quarters(start, end):
    """Every quarter-hour row from q start to q end, both included, as {cols, rows}."""
    con = _connect()
    try:
        got = con.execute(
            "SELECT q, email, app, kind, key, tab, src, dev, n FROM usage_q WHERE q >= ? AND q <= ? "
            "ORDER BY q, email, app, kind, key, tab, src, dev", (start, end)).fetchall()
    finally:
        con.close()
    return {"cols": list(Q_COLS), "rows": [list(r) for r in got]}


def stats(con=None):
    """The store's first day and size, for the Usage page's Settings and for /health."""
    own = con is None
    con = con or _connect()
    try:
        first = con.execute("SELECT MIN(day) FROM usage").fetchone()[0]
    finally:
        if own:
            con.close()
    try:
        size = sum(os.path.getsize(p) for p in (db_path(), db_path() + "-wal") if os.path.exists(p))
    except OSError:
        size = None
    return {"firstDay": first, "bytes": size}


def get_settings():
    con = _connect()
    try:
        out = _settings(con)
        out.update(stats(con))
    finally:
        con.close()
    return out


def set_settings(patch, today=None):
    """Change keepDays (183 | 396 | 0), includeMe (true | false) and/or resolution (RESOLUTIONS). ValueError on
    anything else."""
    if not isinstance(patch, dict) or not patch:
        raise ValueError("expected keepDays, includeMe and/or resolution")
    clean = {}
    for k, v in patch.items():
        if k == "keepDays":
            if isinstance(v, bool) or v not in KEEP_CHOICES:
                raise ValueError("keepDays: 183, 396 or 0")
            clean[k] = v
        elif k == "includeMe":
            if not isinstance(v, bool):
                raise ValueError("includeMe: true or false")
            clean[k] = v
        elif k == "resolution":
            if v not in RESOLUTIONS:
                raise ValueError("resolution: " + ", ".join(RESOLUTIONS))
            clean[k] = v
        else:
            raise ValueError(f"unknown setting {k}")
    con = _connect()
    try:
        with con:
            for k, v in clean.items():
                con.execute("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v",
                            (k, json.dumps(v)))
            if "keepDays" in clean:
                _prune(con, today or _today(), force=True)
        out = _settings(con)
        out.update(stats(con))
    finally:
        con.close()
    return out


def forget(email):
    """Delete every count for one person. Returns how many rows went."""
    if not isinstance(email, str) or not EMAIL_RE.match(email.strip().lower()):
        raise ValueError("bad email")
    con = _connect()
    try:
        with con:
            n = con.execute("DELETE FROM usage WHERE email = ?", (email.strip().lower(),)).rowcount
            n += con.execute("DELETE FROM usage_q WHERE email = ?", (email.strip().lower(),)).rowcount
    finally:
        con.close()
    return n


def health():
    """For /health: whether usage is kept and readable, whether the Analysis Portal's server can add its counts
    (USAGE_POST_TOKEN set), and since when. Never the counts."""
    out = {"kept": enabled(), "readable": bool((os.environ.get("USAGE_KEY") or "").strip()),
           "portal": bool((os.environ.get("USAGE_POST_TOKEN") or "").strip())}
    if out["kept"]:
        try:
            out.update(stats())
        except sqlite3.Error:
            out["error"] = "the usage store can't be opened"
    return out

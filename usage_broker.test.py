"""
App usage on the broker Railway runs (November 30, 2026): broker/broker.py's `app` (CORS and all), which mounts
broker/usage_routes.py over broker/usage_store.py. Driven over HTTP in-process (FastAPI TestClient) against a
real SQLite file in a temporary folder; nothing else is faked.

What it holds: POST /usage takes the shared broker token and keeps only code names and counts, by the day and by
the quarter hour (December 1); the Analysis
Portal's server adds the portal's counts with USAGE_POST_TOKEN, which opens nothing else (December 1); the reads, the
settings and forgetting a person answer only to USAGE_KEY; with no USAGE_DB nothing is kept and the reads say
so; the kept span prunes; /health says whether usage is kept without showing any of it.
"""
import datetime
import importlib
import logging
import os
import shutil
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(ROOT, "Broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "usage_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/usage_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)

TMP = tempfile.mkdtemp(prefix="usage-broker-")
DB = os.path.join(TMP, "usage.db")
TOKEN = "test-token-not-a-secret"
KEY = "test-usage-key-not-a-secret"
POST = "test-usage-post-token-not-a-secret"
os.environ["ALLOWED_ORIGINS"] = "https://celadynestaller.github.io,https://celadyne.atlassian.net"
os.environ["BROKER_TOKEN"] = TOKEN
os.environ.pop("USAGE_DB", None)
os.environ.pop("USAGE_KEY", None)
os.environ.pop("USAGE_POST_TOKEN", None)
sys.path.insert(0, BROKER_DIR)
for m in ("broker", "broker_patch", "broker_core", "usage_routes", "usage_store"):
    sys.modules.pop(m, None)
broker = importlib.import_module("broker")
store = importlib.import_module("usage_store")
from fastapi.testclient import TestClient  # noqa: E402

out, fails = [], 0


def ok(c, msg):
    global fails
    out.append(("ok   " if c else "FAIL ") + msg)
    if not c:
        fails += 1


def eq(got, want, msg):
    ok(got == want, msg + ("" if got == want else f"  (got {got!r}, want {want!r})"))


T = TestClient(broker.app, raise_server_exceptions=False)
AUTH = {"Authorization": "Bearer " + TOKEN}
UKEY = {"Authorization": "Bearer " + KEY}
PKEY = {"Authorization": "Bearer " + POST}
TODAY = datetime.datetime.now(datetime.timezone.utc).date()
D0 = TODAY.isoformat()
D1 = (TODAY - datetime.timedelta(days=1)).isoformat()


def batch(counts, **kw):
    b = {"client": "calm-1", "email": "toru@celadyne.com", "app": "exec", "src": "direct", "dev": "desktop", "counts": counts}
    b.update(kw)
    return b


def days(frm=None, to=None, headers=UKEY):
    return T.get(f"/usage/days?from={frm or D1}&to={to or D0}", headers=headers)


Q0 = int(time.time()) // 900   # the quarter hour now, worked out here
QD = lambda d: (d - datetime.date(1970, 1, 1)).days * 96     # a day's first quarter hour


def quarters(frm=None, to=None, headers=UKEY):
    return T.get(f"/usage/slots?from={Q0 - 96 if frm is None else frm}&to={Q0 + 1 if to is None else to}", headers=headers)


try:
    # ---- nothing kept: no USAGE_DB --------------------------------------------------------------------
    r = T.post("/usage", json=batch([[D0, "open", "", "", 1]]), headers=AUTH)
    eq(r.status_code, 204, "no USAGE_DB: POST /usage answers 204")
    eq(T.post("/usage", json=batch([], app="hub"), headers=AUTH).status_code, 204, "no USAGE_DB: nothing is checked either (204)")
    ok(not os.path.exists(DB), "no USAGE_DB: no file is made")
    os.environ["USAGE_KEY"] = KEY
    eq(days().status_code, 503, "no USAGE_DB: the reads answer 503")
    eq(quarters().status_code, 503, "no USAGE_DB: the quarter hours too")
    ok("USAGE_DB" in days().json().get("detail", ""), "no USAGE_DB: the 503 says what to set")
    h = T.get("/health").json().get("usage")
    eq(h, {"kept": False, "readable": True, "portal": False}, "/health: not kept, readable, no portal token")

    # ---- kept --------------------------------------------------------------------------------------------
    os.environ["USAGE_DB"] = DB
    eq(T.post("/usage", json=batch([[D0, "open", "", "", 1]])).status_code, 401, "POST /usage without the broker token: 401")
    eq(T.post("/usage", json=batch([[D0, "open", "", "", 1]]), headers=UKEY).status_code, 401, "POST /usage with the usage key instead: 401")
    r = T.post("/usage", json=batch([[D0, "open", "", "gates", 1], [D0, "tab", "gates", "gates", 2], [D0, "sheet", "gates.revise", "gates", 1],
                                     [D0, "save", "exec", "gates", 3], [D0, "refused", "conflict", "gates", 1], [D0, "refused", "rule", "gates", 2], [D0, "refused", "signin", "gates", 1], [D0, "active", "", "gates", 7]]),
               headers=AUTH)
    eq(r.status_code, 204, "a page's counts: 204")
    ok(os.path.exists(DB), "the store's file is made on the first write")
    r = days()
    eq(r.status_code, 200, "GET /usage/days with the usage key: 200")
    j = r.json()
    eq(j["cols"], ["day", "email", "app", "kind", "key", "tab", "src", "dev", "n"], "the columns")
    eq(len(j["rows"]), 8, "eight rows kept")
    got = {(x[3], x[4]): x[8] for x in j["rows"]}
    eq(got, {("open", ""): 1, ("tab", "gates"): 2, ("sheet", "gates.revise"): 1, ("save", "exec"): 3, ("refused", "conflict"): 1, ("refused", "rule"): 2, ("refused", "signin"): 1, ("active", ""): 7},
       "each kind with its count")
    ok(all(x[0] == D0 and x[1] == "toru@celadyne.com" and x[2] == "exec" and x[5] == "gates" and x[6] == "direct" and x[7] == "desktop"
           for x in j["rows"]), "day, person, app, tab, where and device on every row")

    T.post("/usage", json=batch([[D0, "active", "", "gates", 5], [D0, "active", "", "gates", 2]]), headers=AUTH)
    got = {(x[3], x[4]): x[8] for x in days().json()["rows"]}
    eq(got[("active", "")], 14, "the same count again adds up, within a request and across requests")
    T.post("/usage", json=batch([[D0, "active", "", "gates", 1]], src="embed", dev="phone"), headers=AUTH)
    rows = [x for x in days().json()["rows"] if x[3] == "active"]
    eq(len(rows), 2, "embedded on a phone is its own row")
    T.post("/usage", json=batch([[D1, "open", "", "", 1]], email="TORU@Celadyne.com"), headers=AUTH)
    ok(any(x[0] == D1 and x[1] == "toru@celadyne.com" for x in days().json()["rows"]), "yesterday is kept, and the person is in lower case")
    T.post("/usage", json=batch([[D0, "open", "", "", 1]], email=""), headers=AUTH)
    ok(any(x[1] == "" for x in days().json()["rows"]), "a page with no sign-in is kept as ''")
    eq(T.post("/usage", json=batch([[D0, "tab", "trends", "trends", 1], [D0, "sheet", "portal.run", "analysis", 2]], client="portal-1", app="portal"), headers=AUTH).status_code, 204,
       "the Analysis Portal's counts are taken (December 1)")
    eq(sorted(x[3] + ":" + x[4] for x in days().json()["rows"] if x[2] == "portal"), ["sheet:portal.run", "tab:trends"], "and kept as the portal's")

    # ---- the Analysis Portal's server: USAGE_POST_TOKEN adds the portal's counts and nothing else (December 1) ---
    pb = lambda counts, **kw: batch(counts, **dict({"client": "portal-1", "app": "portal", "email": "maya@celadyne.com"}, **kw))
    eq(T.post("/usage", json=pb([[D0, "open", "", "analysis", 1]]), headers=PKEY).status_code, 401, "the portal's token before it is set: 401")
    os.environ["USAGE_POST_TOKEN"] = POST
    eq(T.post("/usage", json=pb([[D0, "open", "", "analysis", 1], [D0, "sheet", "portal.download", "analysis", 3]]), headers=PKEY).status_code, 204,
       "the portal's server adds the portal's counts with its token: 204")
    eq(sorted(x[3] + ":" + x[4] + ":" + str(x[8]) for x in days().json()["rows"] if x[1] == "maya@celadyne.com" and x[2] == "portal"),
       ["open::1", "sheet:portal.download:3"], "kept as the portal's, for the person it names")
    eq(T.post("/usage", json=pb([[D0, "active", "", "analysis", 2]], email=""), headers=PKEY).status_code, 204, "and with no name (an embed)")
    before_p = len(days().json()["rows"])
    r = T.post("/usage", json=pb([[D0, "open", "", "gates", 1]], app="exec", client="calm-1"), headers=PKEY)
    eq((r.status_code, len(days().json()["rows"])), (403, before_p), "another app's counts with the portal's token: 403, nothing kept")
    eq(T.post("/usage", json=pb([], app="hub"), headers=PKEY).status_code, 400, "an unknown app with it: 400, as for the pages")
    eq(T.post("/usage", json=pb([[D0, "open", "", "analysis", 1]]), headers={"Authorization": "Bearer " + POST + "x"}).status_code, 401,
       "a token that is nearly it: 401")
    eq([T.post("/usage", json=pb([[D0, "open", "", "analysis", 1]]), headers={"Authorization": a}).status_code for a in (POST, "Basic " + POST)], [401, 401],
       "it, but not as Bearer: 401")
    shut = [("GET", "/usage/days?from=" + D1 + "&to=" + D0), ("GET", "/usage/settings"), ("PATCH", "/usage/settings"), ("POST", "/usage/forget"),
            ("GET", "/state/portfolio"), ("GET", "/roster")]
    got = [T.request(m, p, json={"includeMe": True} if m == "PATCH" else {"email": "x@y.z"} if p == "/usage/forget" else None, headers=PKEY).status_code for m, p in shut]
    eq([c in (401, 403) for c in got], [True] * len(shut), "it opens nothing else: the reads, settings, forget, documents, the roster")
    os.environ["USAGE_POST_TOKEN"] = " " + POST + "\n"
    eq(T.post("/usage", json=pb([[D0, "open", "", "analysis", 1]]), headers=PKEY).status_code, 204, "set with a space or a line end around it: still it")
    os.environ["USAGE_POST_TOKEN"] = TOKEN
    eq(T.post("/usage", json=batch([[D0, "open", "", "gates", 1]]), headers=AUTH).status_code, 204, "set to the broker token's value by mistake: the pages still count")
    os.environ["BROKER_TOKEN"] = ""
    os.environ["USAGE_POST_TOKEN"] = POST
    eq(T.post("/usage", json=pb([[D0, "open", "", "analysis", 1]]), headers=PKEY).status_code, 204, "no broker token set: the portal's still adds its counts")
    eq([T.post("/usage", json=batch([[D0, "open", "", "gates", 1]]), headers=h).status_code for h in (AUTH, {})], [500, 500],
       "and anything else is a 500, as without the broker token before, a request with no token too")
    os.environ["BROKER_TOKEN"] = TOKEN

    # ---- refused requests ------------------------------------------------------------------------------
    for body, what in ((batch([], app="hub"), "an unknown app"), (batch([], email="not an email"), "a bad email"),
                       (batch([], src="iframe"), "an unknown where"), (batch([], dev="tablet"), "an unknown device"),
                       (dict(batch([]), counts="many"), "counts that aren't a list"), ([1, 2], "a list for a body"),
                       (batch([], email=7), "an email that isn't text")):
        eq(T.post("/usage", json=body, headers=AUTH).status_code, 400, "400 for " + what)
    eq(T.post("/usage", json=batch([[D0, "active", "", "", 1]] * 201), headers=AUTH).status_code, 413, "413 for more than 200 counts")
    eq(T.post("/usage", json=batch([[D0, "active", "", "", 1]] * 200), headers=AUTH).status_code, 204, "200 counts are fine")

    # ---- counts left out: only code names and counts are kept ---------------------------------------------
    before = len(days(frm=(TODAY - datetime.timedelta(days=30)).isoformat(), to=(TODAY + datetime.timedelta(days=5)).isoformat()).json()["rows"])
    three = (TODAY - datetime.timedelta(days=3)).isoformat()
    ahead = (TODAY + datetime.timedelta(days=2)).isoformat()
    bad = [[D0, "keystroke", "", "", 1], [D0, "tab", "Stage gates", "", 1], [D0, "tab", "PO-1051 Sawtooth", "", 1],
           [D0, "sheet", "", "Gates", 1], [D0, "open", "x", "", 1], [D0, "active", "typed text", "", 1],
           [D0, "refused", "teapot", "", 1], [D0, "save", "exec", "", 0], [D0, "save", "exec", "", -2], [D0, "save", "exec", "", True],
           [D0, "save", "exec", "", 1.5], [D0, "save", "exec", "", 1441], [three, "open", "", "", 1], [ahead, "open", "", "", 1],
           ["2026-02-30", "open", "", "", 1], ["yesterday", "open", "", "", 1], [D0, "tab", None, "", 1], [D0, "tab", "gates", 3, 1],
           [D0, "tab", "gates"], "a string", [D0, "tab", "x" * 65, "", 1]]
    r = T.post("/usage", json=batch(bad), headers=AUTH)
    eq(r.status_code, 204, "a request of counts that can't be kept still answers 204")
    after = len(days(frm=(TODAY - datetime.timedelta(days=30)).isoformat(), to=(TODAY + datetime.timedelta(days=5)).isoformat()).json()["rows"])
    eq(after, before, "none of them is kept: unknown kinds, names with spaces or capitals, keys on opens, unknown reasons, "
                      "bad counts, days out of range or not real, malformed counts")
    e, a, s, d, rows = store.clean_batch(batch([[D0, "save", "exec", "", 1440], [D0, "save", "exec", "", 5]]))
    eq(rows, [(D0, "save", "exec", "", 1440)], "a count adds up to at most a day's minutes")

    # ---- by the quarter hour (December 1): `slots` beside `counts`, kept in their own table -----------------------
    eq(quarters().json()["rows"], [], "the counts sent without slots (pages from before) keep no quarter hours")
    r = T.post("/usage", json=batch([[D0, "open", "", "gates", 1], [D0, "active", "", "gates", 9]], email="ines@celadyne.com",
                                    slots=[[Q0 - 1, "active", "", "gates", 4], [Q0, "active", "", "gates", 5], [Q0, "open", "", "gates", 1]]), headers=AUTH)
    eq(r.status_code, 204, "a page's counts with their quarter hours: 204")
    j = quarters().json()
    eq(j["cols"], ["q", "email", "app", "kind", "key", "tab", "src", "dev", "n"], "the quarter hours' columns")
    eq(sorted((x[0] - Q0, x[3], x[8]) for x in j["rows"]), [(-1, "active", 4), (0, "active", 5), (0, "open", 1)], "each quarter hour with its count")
    ok(all(x[1:3] == ["ines@celadyne.com", "exec"] and x[5:8] == ["gates", "direct", "desktop"] for x in j["rows"]), "the person, app, tab, where and device on each")
    eq(sorted((x[3], x[8]) for x in days().json()["rows"] if x[1] == "ines@celadyne.com"), [("active", 9), ("open", 1)], "and the day counts as before")
    T.post("/usage", json=batch([], email="ines@celadyne.com", slots=[[Q0, "active", "", "gates", 2], [Q0, "active", "", "gates", 1]]), headers=AUTH)
    eq([x[8] for x in quarters().json()["rows"] if x[0] == Q0 and x[3] == "active"], [8], "the same quarter hour again adds up, within a request and across requests")
    T.post("/usage", json=batch([], email="ines@celadyne.com", src="embed", dev="phone", slots=[[Q0, "active", "", "gates", 1]]), headers=AUTH)
    eq(len([x for x in quarters().json()["rows"] if x[0] == Q0 and x[3] == "active"]), 2, "embedded on a phone is its own quarter-hour row")
    before_q = len(quarters(Q0 - 400, Q0 + 200).json()["rows"])
    bad_q = [[Q0 - 193, "open", "", "", 1], [Q0 + 97, "open", "", "", 1], [True, "open", "", "", 1], [float(Q0), "open", "", "", 1], [str(Q0), "open", "", "", 1],
             [Q0, "keystroke", "", "", 1], [Q0, "tab", "Stage gates", "", 1], [Q0, "open", "x", "", 1], [Q0, "refused", "teapot", "", 1],
             [Q0, "save", "exec", "", 0], [Q0, "save", "exec", "", 1441], [Q0, "save", "exec", "", True], [Q0, "tab", "gates"], "a string", [Q0, "tab", None, "", 1]]
    eq(T.post("/usage", json=batch([[D0, "open", "", "", 1]], email="ines@celadyne.com", slots=bad_q), headers=AUTH).status_code, 204,
       "quarter hours that can't be kept still answer 204")
    eq(len(quarters(Q0 - 400, Q0 + 200).json()["rows"]), before_q, "none of them is kept: more than two days back or a day ahead, not a whole number, and what a day count can't be")
    ok(Q0 - 192 in [x[0] for x in [list(t) for t in store.clean_slots({"slots": [[Q0 - 192, "open", "", "", 1], [Q0 + 96, "open", "", "", 1]]})]], "two days back is kept")
    eq(store.clean_slots({"slots": [[Q0, "save", "exec", "", 1440], [Q0, "save", "exec", "", 5]]}), [(Q0, "save", "exec", "", 1440)], "a quarter hour adds up to at most MAX_N")
    eq([store.clean_slots(b) for b in ({"slots": "many"}, {"slots": None}, {"slots": 5}, {}, [1])], [[], [], [], [], []], "slots that aren't a list: none, and the day counts still go")
    eq(T.post("/usage", json=batch([[D0, "open", "", "", 1]], email="ines@celadyne.com", slots=[[Q0, "active", "", "", 1]] * 201), headers=AUTH).status_code, 413,
       "413 for more than 200 quarter hours")
    eq(T.post("/usage", json=batch([], email="ines@celadyne.com", slots=[[Q0, "active", "", "", 1]] * 200), headers=AUTH).status_code, 204, "200 are fine")
    eq(T.post("/usage", json=pb([], slots=[[Q0, "sheet", "portal.run", "analysis", 1]]), headers=PKEY).status_code, 204, "the portal's server adds its quarter hours too")
    ok(any(x[2] == "portal" and x[4] == "portal.run" for x in quarters().json()["rows"]), "kept as the portal's")
    eq(T.post("/usage", json=pb([], app="exec", client="calm-1", slots=[[Q0, "open", "", "", 1]]), headers=PKEY).status_code, 403, "and only the portal's")
    eq(quarters(headers={}).status_code, 401, "GET /usage/slots with no key: 401")
    eq(quarters(headers=AUTH).status_code, 401, "GET /usage/slots with the broker token: 401")
    eq(quarters(headers=PKEY).status_code, 401, "GET /usage/slots with the portal's token: 401")
    eq([quarters(a, b).status_code for a, b in (("x", Q0), (Q0, "1e5"), (-5, Q0), (Q0, Q0 - 1), ("²", Q0), ("1" * 13, "1" * 13))], [400] * 6,
       "400 for a quarter hour that isn't a whole number, or to before from")
    eq([quarters(Q0 - 1344, Q0).status_code, quarters(Q0 - 1343, Q0).status_code], [400, 200], "at most 14 days of quarter hours")
    eq(len(quarters(Q0, Q0).json()["rows"]) < len(quarters().json()["rows"]), True, "the range is applied")
    eq(sorted(set(x[0] for x in quarters(Q0 - 1, Q0 - 1).json()["rows"])), [Q0 - 1], "both ends included")

    # ---- the reads take only the usage key ----------------------------------------------------------------
    eq(days(headers={}).status_code, 401, "GET /usage/days with no key: 401")
    eq(days(headers=AUTH).status_code, 401, "GET /usage/days with the broker token: 401")
    eq(days(headers={"Authorization": KEY}).status_code, 401, "GET /usage/days with the key but not as Bearer: 401")
    eq(T.get("/usage/settings", headers=AUTH).status_code, 401, "GET /usage/settings with the broker token: 401")
    eq(T.post("/usage/forget", json={"email": "toru@celadyne.com"}, headers=AUTH).status_code, 401, "forget with the broker token: 401")
    eq(T.patch("/usage/settings", json={"includeMe": True}, headers=AUTH).status_code, 401, "settings change with the broker token: 401")
    eq(days(frm="2026-13-01").status_code, 400, "a day that isn't real: 400")
    eq(days(frm=D0, to=D1).status_code, 400, "to before from: 400")
    eq(days(frm=(TODAY - datetime.timedelta(days=401)).isoformat()).status_code, 400, "more than 400 days: 400")
    eq(days(frm=(TODAY - datetime.timedelta(days=400)).isoformat()).status_code, 200, "400 days: 200")
    eq(len(days(frm=D0, to=D0).json()["rows"]) < len(days().json()["rows"]), True, "the range is applied")
    os.environ["USAGE_KEY"] = ""
    eq(days().status_code, 503, "USAGE_KEY unset: the reads stay closed (503)")
    eq(quarters().status_code, 503, "USAGE_KEY unset: the quarter hours too")
    eq(T.get("/health").json()["usage"]["readable"], False, "/health: not readable without USAGE_KEY")
    os.environ["USAGE_KEY"] = KEY

    # ---- settings and the kept span ------------------------------------------------------------------------
    s = T.get("/usage/settings", headers=UKEY).json()
    eq((s["keepDays"], s["includeMe"]), (396, False), "settings: 13 months kept, you left out, by default")
    eq(s["resolution"], "day", "settings: the page's resolution is a day by default (December 1)")
    eq([T.patch("/usage/settings", json={"resolution": v}, headers=UKEY).json()["resolution"] for v in ("15m", "30m", "1h", "month", "day")],
       ["15m", "30m", "1h", "month", "day"], "settings: each resolution kept")
    T.patch("/usage/settings", json={"resolution": "15m"}, headers=UKEY)
    eq(T.get("/usage/settings", headers=UKEY).json()["resolution"], "15m", "settings: read back")
    eq([T.patch("/usage/settings", json={"resolution": v}, headers=UKEY).status_code for v in ("5m", 15, "", None, "Day")], [400] * 5,
       "settings: 400 for a resolution not offered")
    T.patch("/usage/settings", json={"resolution": "day"}, headers=UKEY)
    con = store._connect()
    with con:
        con.execute("INSERT INTO settings (k, v) VALUES ('resolution', '\"5m\"') ON CONFLICT (k) DO UPDATE SET v = excluded.v")
    con.close()
    eq(T.get("/usage/settings", headers=UKEY).json()["resolution"], "day", "settings: a resolution stored that isn't offered reads as a day")
    T.patch("/usage/settings", json={"resolution": "day"}, headers=UKEY)
    eq(s["firstDay"], D1, "settings: the first day kept")
    ok(isinstance(s["bytes"], int) and s["bytes"] > 0, "settings: the store's size")
    old = (TODAY - datetime.timedelta(days=200)).isoformat()
    older = (TODAY - datetime.timedelta(days=400)).isoformat()
    Qold, Qolder, Qedge = QD(TODAY - datetime.timedelta(days=200)), QD(TODAY - datetime.timedelta(days=400)), QD(TODAY - datetime.timedelta(days=396))
    store.record("erin@celadyne.com", "exec", "direct", "desktop", [(old, "open", "", "", 1), (older, "open", "", "", 1)], today=TODAY - datetime.timedelta(days=400),
                 slots=[(Qold, "open", "", "", 1), (Qolder, "open", "", "", 1), (Qedge, "open", "", "", 1), (Qedge - 1, "open", "", "", 1)])
    span = lambda: [x[0] for x in days(frm=(TODAY - datetime.timedelta(days=400)).isoformat()).json()["rows"] if x[1] == "erin@celadyne.com"]
    qspan = lambda: sorted(x[0] for x in store.quarters(0, Q0 + 96)["rows"] if x[1] == "erin@celadyne.com")
    eq(sorted(span()), sorted([old, older]), "rows written on their own day are there")
    eq(qspan(), sorted([Qolder, Qedge - 1, Qedge, Qold]), "and their quarter hours")
    store._PRUNED["day"] = None
    store.record("erin@celadyne.com", "exec", "direct", "desktop", [(D0, "open", "", "", 1)])
    eq(sorted(span()), sorted([old, D0]), "the first write of a day deletes what is older than 13 months")
    eq(qspan(), [Qedge, Qold], "the quarter hours too, from the same day on")
    r = T.patch("/usage/settings", json={"keepDays": 183}, headers=UKEY)
    eq(r.status_code, 200, "keep 6 months: 200")
    eq(r.json()["keepDays"], 183, "keep 6 months: kept")
    eq(span(), [D0], "changing to 6 months deletes what is older at once")
    eq(qspan(), [], "its quarter hours too")
    eq(T.patch("/usage/settings", json={"keepDays": 0, "includeMe": True}, headers=UKEY).json()["includeMe"], True, "include me by default: kept")
    store.record("erin@celadyne.com", "exec", "direct", "desktop", [(older, "open", "", "", 1)], today=TODAY - datetime.timedelta(days=400), slots=[(Qolder, "open", "", "", 1)])
    store._PRUNED["day"] = None
    store.record("erin@celadyne.com", "exec", "direct", "desktop", [(D0, "open", "", "", 1)])
    eq(sorted(span()), sorted([older, D0]), "kept for good: nothing is deleted")
    eq(qspan(), [Qolder], "nor a quarter hour")
    for body, what in (({"keepDays": 30}, "a span not offered"), ({"keepDays": True}, "a span that's true"), ({"keepDays": False}, "a span that's false"), ({"includeMe": "yes"}, "include me as text"),
                       ({"colour": "blue"}, "an unknown setting"), ({}, "nothing"), ([1], "a list")):
        eq(T.patch("/usage/settings", json=body, headers=UKEY).status_code, 400, "settings: 400 for " + what)
    T.patch("/usage/settings", json={"keepDays": 396, "includeMe": False}, headers=UKEY)

    # ---- forgetting a person ------------------------------------------------------------------------------
    T.post("/usage", json=batch([[D0, "open", "", "", 1]], email="lena@celadyne.com"), headers=AUTH)
    T.post("/usage", json=batch([[D0, "active", "", "", 3]], email="lena@celadyne.com", app="mine", slots=[[Q0, "active", "", "", 3]]), headers=AUTH)
    r = T.post("/usage/forget", json={"email": "Lena@celadyne.com"}, headers=UKEY)
    eq(r.status_code, 200, "forget a person: 200")
    eq(r.json(), {"email": "lena@celadyne.com", "deleted": 3}, "forget a person: how many rows went, her quarter hours with them")
    rows = days().json()["rows"]
    ok(not any(x[1] == "lena@celadyne.com" for x in rows), "her rows are gone")
    ok(not any(x[1] == "lena@celadyne.com" for x in quarters().json()["rows"]), "and her quarter hours")
    ok(any(x[1] == "toru@celadyne.com" for x in rows), "everyone else's stay")
    ok(any(x[1] == "ines@celadyne.com" for x in quarters().json()["rows"]), "their quarter hours too")
    for body, what in (({"email": "nobody"}, "a bad email"), ({}, "no email"), ([], "a list")):
        eq(T.post("/usage/forget", json=body, headers=UKEY).status_code, 400, "forget: 400 for " + what)

    # ---- /health says whether usage is kept, never what ------------------------------------------------------
    h = T.get("/health").json()["usage"]
    eq((h["kept"], h["readable"], h["portal"]), (True, True, True), "/health: kept, readable, and the portal's token set")
    ok(h.get("firstDay") and isinstance(h.get("bytes"), int), "/health: since when, and the store's size")
    ok(not any(k in h for k in ("rows", "cols", "email")), "/health: no counts and no people")

    # ---- the browser can make these calls (CORS) --------------------------------------------------------------
    pre = {"Origin": "https://celadynestaller.github.io", "Access-Control-Request-Headers": "authorization,content-type"}
    for method, path in (("POST", "/usage"), ("GET", "/usage/days?from=" + D1 + "&to=" + D0), ("GET", "/usage/slots?from=1&to=2"), ("PATCH", "/usage/settings"), ("POST", "/usage/forget")):
        r = T.options(path, headers=dict(pre, **{"Access-Control-Request-Method": method}))
        eq(r.status_code, 200, f"CORS preflight for {method} {path.split('?')[0]}: 200")
    r = T.post("/usage", json=batch([[D0, "open", "", "", 1]]), headers=dict(AUTH, Origin="https://celadynestaller.github.io"))
    eq(r.headers.get("access-control-allow-origin"), "https://celadynestaller.github.io", "POST /usage answers the page's origin")

    # ---- an unexpected error is a readable 500, inside CORS ---------------------------------------------------------
    real = store.record
    store.record = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("disk"))
    logging.getLogger("uvicorn.error").disabled = True       # the route logs the failure in full; not wanted here
    try:
        r = T.post("/usage", json=batch([[D0, "open", "", "", 1]]), headers=dict(AUTH, Origin="https://celadynestaller.github.io"))
    finally:
        store.record = real
        logging.getLogger("uvicorn.error").disabled = False
    eq(r.status_code, 500, "a failure in the store: 500")
    eq(r.headers.get("access-control-allow-origin"), "https://celadynestaller.github.io", "the 500 carries CORS, so the page can read it")

    # ---- writers at once ----------------------------------------------------------------------------------------------
    def writer():
        for _ in range(25):
            T.post("/usage", json=batch([[D0, "active", "", "kanban", 1]], email="maya@celadyne.com", slots=[[Q0, "active", "", "kanban", 1]]), headers=AUTH)
    th = [threading.Thread(target=writer) for _ in range(8)]
    [t.start() for t in th]
    [t.join() for t in th]
    n = sum(x[8] for x in days().json()["rows"] if x[1] == "maya@celadyne.com" and x[5] == "kanban")
    eq(n, 200, "eight pages writing at once: every count kept")
    eq(sum(x[8] for x in quarters().json()["rows"] if x[1] == "maya@celadyne.com" and x[5] == "kanban"), 200, "and every quarter hour")
finally:
    shutil.rmtree(TMP, ignore_errors=True)

print("\n".join(out))
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} usage-broker assertions green")
sys.exit(1 if fails else 0)

"""
Every score as each night ended, on the broker (December 23, 2026; N-3): broker/score_engine.py (rdcore.js in a process of
its own), broker/score_store.py (a night kept once, and the record the pages draw), broker/score_routes.py (the run after
the nightly copy, GET /scores, a night from a copy made by hand) and ops/score_backups.py. The documents are the Calm
sample's; what each night should hold is worked out by Node with the same engine file. Everything over HTTP in-process
(FastAPI TestClient); only JSONBin is faked. Needs Node, and the quickjs-ng package (broker/requirements.txt).

    python scores_broker.test.py
"""
import copy
import datetime
import importlib
import json
import logging
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "score_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/score_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)
OPS_DIR = os.path.join(os.path.dirname(BROKER_DIR), "ops")
CALM_DIR = os.path.join(os.path.dirname(BROKER_DIR), "calm")

TOKEN = "test-broker-token-not-a-secret"
SECRET = "test-hub-session-secret-not-a-real-one-0123456789"
SITE = "https://celadynestaller.github.io"
DOCS = {"portfolio": "PORTFOLIO", "orders": "ORDERS", "gantt-view": "GANTT_VIEW", "EXEC-DIV-FC": "EXEC_DIV_FC", "EXEC-DIV-EL": "EXEC_DIV_EL",
        "BIZ-DIV-BD": "BIZ_DIV_BD", "SPEC-DIV-FC": "SPEC_DIV_FC", "SPEC-DIV-EL": "SPEC_DIV_EL"}
os.environ.update({"ALLOWED_ORIGINS": SITE, "BROKER_TOKEN": TOKEN, "USERS_BIN": "users-bin", "UNIFIED_DIVISIONS": "DIV-FC,DIV-EL", "BIZ_DIVISIONS": "DIV-BD"})
for d in DOCS.values():
    os.environ[d + "_BIN"] = "bin-" + d
for k in ("HUB_SESSION_SECRET", "BACKUP_DIR", "USAGE_DB", "USAGE_KEY", "RAILWAY_VOLUME_MOUNT_PATH", "SIGNIN_TOKEN", "ACTIVITY_DB", "SCORES_DB"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in [m for m in sys.modules if m.startswith(("broker", "usage_", "auth_", "hub_", "backup_", "activity_", "score_"))]:
    sys.modules.pop(m)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
hs = importlib.import_module("hub_store")
auth = importlib.import_module("auth_routes")
bs = importlib.import_module("backup_store")
br = importlib.import_module("backup_routes")
E = importlib.import_module("score_engine")
S = importlib.import_module("score_store")
R = importlib.import_module("score_routes")
sys.path.insert(0, OPS_DIR)
ops = importlib.import_module("score_backups")
from fastapi.testclient import TestClient  # noqa: E402

out, fails, SAID = [], 0, []


class Hear(logging.Handler):
    def emit(self, record):
        SAID.append(self.format(record))


LOG = logging.getLogger("uvicorn.error")
LOG.addHandler(Hear())
LOG.setLevel(logging.INFO)
LOG.propagate = False


def ok(c, msg):
    global fails
    out.append(("ok   " if c else "FAIL ") + msg)
    if not c:
        fails += 1


def eq(got, want, msg):
    ok(got == want, msg + ("" if got == want else f"  (got {str(got)[:300]}, want {str(want)[:300]})"))


def failed(fn, part, msg):
    try:
        got = fn()
    except E.Failed as e:
        return ok(part in str(e), msg + ("" if part in str(e) else f"  (said {e})"))
    ok(False, msg + f"  (answered {str(got)[:80]})")


def utc(text):
    return datetime.datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=datetime.timezone.utc).timestamp()


def day(text):
    return (datetime.date.fromisoformat(text) - datetime.date(2020, 1, 1)).days


MIN, HOUR, DAY = 60, 3600, 86400
TMP = tempfile.mkdtemp(prefix="scores-")

# ================================================================ the sample, and what Node makes of it
NODE = """
const fs = require('fs'), RD = require(process.argv[1] + '/rdcore.js');
if (process.argv[2]) { const S = new Function(fs.readFileSync(process.argv[2], 'utf8') + '; return calmSample();')();
  process.stdout.write(JSON.stringify(Object.assign({ portfolio: S.portfolio, orders: S.orders || { orders: {} } }, S.docs, S.spec))); }
else { const a = JSON.parse(fs.readFileSync(0, 'utf8')); process.stdout.write(JSON.stringify(RD.nightScores(a.docs, a.day))); }
"""


def node(asked=None):
    args = ["node", "-e", NODE, BROKER_DIR] + ([] if asked else [os.path.join(CALM_DIR, "data", "sample.js")])
    r = subprocess.run(args, input=json.dumps(asked) if asked else None, capture_output=True, text=True, timeout=60)
    if r.returncode:
        print("FAIL Node couldn't run the engine: " + r.stderr[-400:])
        sys.exit(1)
    return json.loads(r.stdout)


SAMPLE = node()
D13, D12 = day("2026-10-13"), day("2026-10-12")
want = node({"docs": SAMPLE, "day": D13})
eq({"c:", "c:@2026Q4", "d:DIV-FC", "u:UNIT-TECHNI", "o:OBJ-EL-2026Q4-01", "k:KR-EL-2026Q4-01-1"} - set(want), set(), "the sample has scores of every kind")
ok(len(want) > 40, f"{len(want)} of them")

# ================================================================ the engine, in a process of its own
eq(E.ready(), "", "quickjs-ng is installed and rdcore.js is beside the broker")
eq(E.scores(SAMPLE, D13), want, "the same numbers as Node, all of them")
eq(E.scores(SAMPLE, D12) == node({"docs": SAMPLE, "day": D12}), True, "for another day too")
run, seen = E.subprocess.run, {}


def watch(args, **kw):
    seen.update(args=args, env=kw["env"])
    return run(args, **kw)


os.environ["JSONBIN_MASTER_KEY"] = "never-to-be-passed-on"
E.subprocess.run = watch
E.scores(SAMPLE, D13)
E.subprocess.run = run
eq(set(seen["env"]) - set(E.PASSED_ON), set(), "its process gets none of the broker's settings: no key, no token")
ok("never-to-be-passed-on" not in json.dumps([seen["args"], seen["env"]]) and seen["args"][1] == "-I", "nor on its command line, and Python starts it on its own (-I)")
os.environ.pop("JSONBIN_MASTER_KEY")

ENGINE, SECONDS, MEMORY = E.ENGINE, E.SECONDS, E.MEMORY


def engine(js):
    p = os.path.join(tempfile.mkdtemp(dir=TMP), "rdcore.js")
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(js)
    E.ENGINE = p


engine("this.RDCore = { nightScores: function () { throw new Error('no plan'); } };")
failed(lambda: E.scores(SAMPLE, D13), "the engine stopped: Error: no plan", "an engine that stops says why")
engine("this.RDCore = {};")
failed(lambda: E.scores(SAMPLE, D13), "the engine stopped", "an engine from before, with no nightScores")
engine("this.RDCore = { nightScores: function () { for (;;) {} } };")
E.SECONDS = 1
t0 = time.time()
failed(lambda: E.scores(SAMPLE, D13), "", "one that never ends is cut off")
ok(time.time() - t0 < 10, "in its time")
E.SECONDS = SECONDS
engine("this.RDCore = { nightScores: function () { var a = []; for (;;) a.push(new Array(1e6).fill(1)); } };")
failed(lambda: E.scores(SAMPLE, D13), "", "and one that takes all the memory there is")
engine("this.RDCore = { nightScores: function () { return 1; }, a: '\\u2026' };")
eq(E.scores(SAMPLE, D13), 1, "the engine's file is read as UTF-8 whatever the service's language")
E.ENGINE = ENGINE
exe, E.sys.executable = E.sys.executable, "/bin/false"
failed(lambda: E.scores(SAMPLE, D13), "it stopped by itself (1)", "a process that dies")
E.sys.executable = "/nowhere/python"
failed(lambda: E.scores(SAMPLE, D13), "couldn’t be started", "or can't be started")
E.sys.executable = exe
find, E.importlib.util.find_spec = E.importlib.util.find_spec, lambda name: None
eq(E.ready(), "the quickjs-ng package isn’t installed", "without the package: it says so")
failed(lambda: E.scores(SAMPLE, D13), "isn’t installed", "and scores nothing")
E.importlib.util.find_spec = find
E.ENGINE = os.path.join(TMP, "none.js")
eq(E.ready(), "rdcore.js isn’t beside the broker", "nor without the engine's file")
E.ENGINE = ENGINE
odd = copy.deepcopy(SAMPLE)
odd["portfolio"]["objectives"][0]["statement"] = "caf\u00e9 \ud83d \u2028 \U0001f600"
eq(E.scores(odd, D13), want, "words no other tool would like (half an emoji, a line separator) go through")

# ================================================================ what is kept
eq((S.path(), S.enabled(), S.days()), ("", False, {}), "no volume: nothing is kept")
os.environ["USAGE_DB"] = "usage.db"
eq(S.enabled(), False, "a usage file with no folder of its own: still nothing")
os.environ["USAGE_DB"] = "/data/usage.db"
eq(S.path(), "/data/scores.db", "beside the usage counts")
os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = "/vol"
eq(S.path(), "/vol/scores.db", "on the volume Railway attached, first")
os.environ["SCORES_DB"] = os.path.join(TMP, "a.db")
eq(S.path(), os.path.join(TMP, "a.db"), "SCORES_DB before both")
for k in ("USAGE_DB", "RAILWAY_VOLUME_MOUNT_PATH"):
    os.environ.pop(k)
eq(S.days(), {}, "no file yet: no nights")
ok(not os.path.exists(S.path()), "and asking makes none")


def keep(d, scores, src="night", taken=None):
    return S.put(d, scores, src, "x", S.ends(d) if taken is None else taken, 1000 + d)


eq(S.ends(day("2026-10-12")) / 1000, utc("2026-10-13 09:00"), "a night's copy is taken at 9:00 UTC the morning after")
eq((keep(100, {"c:": 10, "o:a": 5.5}), keep(101, {"c:": 10, "o:a": 6}), keep(102, {"c:": 10})), (True, True, True), "three nights")
eq((keep(101, {"c:": 99}), S.night(101)), (False, {"c:": 10, "o:a": 6}), "a night is kept once: a second one changes nothing")
eq(S.night(103), None, "a night there isn't")
eq(S.record(0), {"nights": [[100, 102]], "hand": [], "taken": {}, "s": {"c:": [[100, 10]], "o:a": [[100, 5.5], [101, 6], [102, None]]}},
   "each number with the nights it changed; one that has no score any more says so")
keep(105, {"c:": 12, "o:b": 1}, "hand", S.ends(105) - 9 * HOUR * 1000)
keep(104, {"c:": 12}, "night", S.ends(104) + 59 * MIN * 1000)
eq(S.record(0), {"nights": [[100, 102], [104, 105]], "hand": [105], "taken": {"105": S.ends(105) - 9 * HOUR * 1000},
                 "s": {"c:": [[100, 10], [104, 12]], "o:a": [[100, 5.5], [101, 6], [102, None]], "o:b": [[105, 1]]}},
   "a missing night splits the run; one from a hand-made copy is said to be, and one taken an hour or more off its time says when")
keep(103, {"c:": 11})
eq((S.record(0)["nights"], S.record(0)["s"]["c:"]), ([[100, 105]], [[100, 10], [103, 11], [104, 12]]), "a night filled in later goes in its place")
eq((S.record(102)["nights"], S.record(102)["s"]), ([[102, 105]], {"c:": [[102, 10], [103, 11], [104, 12]], "o:b": [[105, 1]]}), "from a later night on: what stood then comes first")
eq(S.record(0)["nights"], [[100, 105]], "and the whole of it again after")
eq(S.record(0) is S.record(0), True, "the same answer again isn't worked out again")
with sqlite3.connect(S.path()) as con:
    size = con.execute("SELECT LENGTH(z) FROM nights WHERE day = 100").fetchone()[0]
ok(size < 60, "compressed")
S.put(200, want, "night", "x", S.ends(200), 1)
with sqlite3.connect(S.path()) as con:
    size = con.execute("SELECT LENGTH(z) FROM nights WHERE day = 200").fetchone()[0]
ok(size < 2500, f"the sample's {len(want)} numbers in {size} bytes")

# ================================================================ the broker, with JSONBin faked
BINS, FAIL = {}, set()


def fake_get(bin_id):
    if bin_id in FAIL:
        raise bp.JSONBinError("JSONBin timed out")
    return {"record": json.loads(json.dumps(BINS[bin_id]))} if bin_id in BINS else None


def fake_put(bin_id, payload, **_):
    BINS[bin_id] = json.loads(json.dumps(payload))


bp._jsonbin_get, bp._jsonbin_put = fake_get, fake_put
PEOPLE = [{"email": "corey@c.com", "orgRole": "cto", "role": "admin"}, {"email": "dana@c.com", "orgRole": "ceo", "role": "user"},
          {"email": "toru@c.com", "orgRole": "lead", "role": "admin"}, {"email": "gone@c.com", "orgRole": "cto", "disabled": True}]
H = {"Authorization": "Bearer " + TOKEN}
c = TestClient(broker.app)


def world(docs=None):
    """The documents as saved, a cold broker, and no copies and no nights yet."""
    BINS.clear()
    FAIL.clear()
    for n, d in (docs or SAMPLE).items():
        if n in DOCS:
            BINS["bin-" + DOCS[n]] = {"version": 1, "updatedAt": 100.0, "doc": d}
    BINS["users-bin"] = {"users": PEOPLE}
    bp._CACHE.clear()
    auth.USERS._users = None
    d = tempfile.mkdtemp(dir=TMP)
    os.environ["BACKUP_DIR"], os.environ["SCORES_DB"] = os.path.join(d, "backups"), os.path.join(d, "scores.db")
    for x in (bs._READ, bs._HELD, br._SEEN, R._FAILED):
        x.clear()
    del SAID[:]


def put(name, doc):
    BINS["bin-" + DOCS[name]]["doc"] = doc
    bp._CACHE.clear()


def get(h=None):
    return c.get("/scores", headers=H if h is None else h)


T = utc("2026-10-14 09:00")
world()
eq(R.tick(T), 0, "no copy yet: no night")
eq((br.tick(T), R.tick(T), R.tick(T)), ("taken", 1, 0), "the night's copy is taken, then scored, once")
eq((S.days(), S.night(D13)), ({D13: "night"}, want), "as the day that had just ended in Boise: the copy of October 14 is the night of October 13")
two = copy.deepcopy(SAMPLE)
two["EXEC-DIV-EL"]["keyResults"][1]["progress"] = 100
put("EXEC-DIV-EL", two["EXEC-DIV-EL"])
br.tick(T + DAY)
eq((R.tick(T + DAY), S.night(D13 + 1) == node({"docs": two, "day": D13 + 1}), S.night(D13)), (1, True, want), "the next night has the next day's numbers, and the first keeps its own")
rec = S.record(0)
eq((rec["nights"], len(rec["s"]["k:KR-EL-2026Q4-01-2"]), rec["s"]["k:KR-EL-2026Q4-01-1"]), ([[D13, D13 + 1]], 2, [[D13, want["k:KR-EL-2026Q4-01-1"]]]), "what changed has two numbers, what didn't has one")

world()
for n in range(5, 0, -1):
    br.tick(T - n * DAY)
bs.write("asked", {"portfolio": {"version": 1, "doc": {}}}, T - DAY + HOUR)
eq((R.tick(T), sorted(S.days())), (5, [D13 - 5 + n for n in range(5)]), "a broker that starts scoring fills in every night it has a copy of; one asked for in the day isn't a night")
br.tick(T)
with open(os.path.join(os.environ["BACKUP_DIR"], "2026-10-14.zip"), "wb") as fh:
    fh.write(b"half a copy")
bs._READ.clear()
br.tick(T + DAY)
eq((R.tick(T + DAY), D13 in S.days(), D13 + 1 in S.days()), (1, False, True), "a copy that can't be read leaves its own night out, and no other")
eq((R._FAILED[D13]["tries"], [R.tick(T + DAY + x) and R._FAILED[D13]["tries"] or R._FAILED[D13]["tries"] for x in (599, 600, 1799, 1800)]), (1, [1, 2, 2, 3]), "it is tried again after 10 minutes, then 20")
ok(any("the night of 2026-10-13 wasn't scored (try 1): " in x for x in SAID) and any("the night of 2026-10-14 is scored" in x for x in SAID), "the log says each night, by its date")

world()
br.tick(T)
engine("this.RDCore = { nightScores: function () { throw new TypeError('bad KPI'); } };")
eq((R.tick(T), R._FAILED[D13]["why"], S.days()), (0, "the engine stopped: TypeError: bad KPI", {}), "a night the engine can't work out isn't kept")
E.ENGINE = ENGINE
eq((R.tick(T + 60), R.tick(T + 600), S.days(), R._FAILED), (0, 1, {D13: "night"}, {}), "with the engine put right, the same night is scored from its copy")
world({k: v for k, v in SAMPLE.items() if k != "portfolio"})
br.tick(T)
eq((R.tick(T), R._FAILED[D13]["why"], S.days()), (0, "it holds no plan", {}), "a broker with no plan yet: no night")
world({"portfolio": {"divisions": [{"id": "DIV-FC"}], "objectives": [{"id": "o1", "divisionId": "DIV-FC", "quarter": "2026Q4"}]}})
br.tick(T)
eq((R.tick(T), S.night(D13)), (1, {}), "a plan with nothing scored yet is a night, with no scores")

# ================================================================ what the pages are told
world()
eq([get({}).status_code, get({"Authorization": "Bearer no"}).status_code], [401, 401], "the lines need the broker token, as the documents do")
eq({k: v for k, v in get().json().items() if k != "missed"}, {"ok": True, "on": True, "nights": [], "hand": [], "taken": {}, "s": {}}, "no nights yet")
now = time.time()
br.tick(now)
eq(R.tick(now), 1, "last night's")
def stamps():
    with S._Open() as con:
        return con.execute("SELECT taken, at FROM nights ORDER BY day DESC").fetchone()
world()
br.tick(now)
eq((R.tick(now + 7200), [x // 1000 for x in stamps()]), (1, [int(now), int(now + 7200)]), "a night scored two hours after its copy says when each was done")
world()
br.tick(now)
R.tick()
ok(abs(stamps()[1] / 1000 - time.time()) < 60, "asked with no time, as the run asks, it goes by the clock")
world()
br.tick(now)
R.tick(now)
a = get().json()
n1 = R.last_due(now)[0]
eq((a["on"], a["nights"], a["missed"], a["s"]["c:"][0][0]), (True, [[n1, n1]], None, n1), "with one, the record")
eq(set(a) - {"ok", "on", "nights", "hand", "taken", "s", "missed"}, set(), "and nothing else: no name, no time anyone did anything")
S.put(n1 - S.NIGHTS, want, "night", "x", S.ends(n1 - S.NIGHTS), 1)
S.put(n1 - S.NIGHTS + 1, want, "night", "x", S.ends(n1 - S.NIGHTS + 1), 1)
eq(get().json()["nights"], [[n1 - S.NIGHTS + 1, n1 - S.NIGHTS + 1], [n1, n1]], "five quarters of them: an older one stays in the file")
o = c.options("/scores", headers={"Origin": SITE, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"})
g = c.get("/scores", headers=dict(H, Origin=SITE, **{"Accept-Encoding": "gzip"}))
eq((o.status_code, g.headers.get("access-control-allow-origin"), g.headers.get("content-encoding")), (200, SITE, "gzip"), "the pages' site may ask, and it comes compressed")
h = c.get("/health").json()["scores"]
eq(h, {"on": True, "nights": 3, "last": R.iso(n1), "failed": False}, "/health: on, how many nights, the last one")

world()
due = R.last_due(now)
eq((R.missed(due[1] + 3600), R.missed(due[1] + 3601)), (None, due[0]), "an hour after it was due, a night with no scores counts as missed")
eq(R.missed(due[1] - 1), due[0] - 1, "before this one was due, the one before it does")
os.environ.pop("SCORES_DB")
eq((get().json(), c.get("/health").json()["scores"]), ({"ok": True, "on": False, "why": "this broker has no volume to keep them on"}, {"on": False, "why": "this broker has no volume to keep them on", "nights": 0}), "no volume: off, and why")
eq(R.tick(T), "off", "and the run does nothing")
world()
br.tick(now)
E.importlib.util.find_spec = lambda name: None if name == "quickjs" else find(name)
eq((get().json()["on"], R.tick(now), c.get("/health").json()["scores"]["why"]), (False, "off", "the quickjs-ng package isn’t installed"), "without the package the broker runs, with scoring off")
keep(n1 - 3, {"c:": 50})
eq((get().json()["on"], get().json()["missed"]), (True, None), "the nights there are go on being shown")
E.importlib.util.find_spec = find
kept_dir = os.environ.pop("BACKUP_DIR")
eq((R.off(), R.tick(now)), ("backups are off", "off"), "with no nightly copies there is nothing to score")
os.environ["BACKUP_DIR"] = kept_dir
world()
os.environ["SCORES_DB"] = os.path.join(TMP, "no", "such", "folder.db")
open(os.path.join(TMP, "blocked"), "w").close()
S_days, S.days = S.days, lambda: (_ for _ in ()).throw(sqlite3.OperationalError("disk I/O error: /vol/scores.db"))
r = get()
eq((r.status_code, r.json()["ok"], r.json()["reason"], "/vol" in r.text, c.get("/health").json()["scores"]), (503, False, "unavailable", False, {"on": False, "why": "the volume can’t be read"}), "a file that can't be read: 503, and /health still answers")
S.days = S_days

# ================================================================ a night from a copy made by hand
world()
now = time.time()
last = R.last_due(now)[0]
send = {"day": last - 40, "copy": "backup-20261109-164311", "docs": SAMPLE, "taken": S.ends(last - 40) - 17 * HOUR * 1000, "by": "corey@c.com"}


def post(b, h=None):
    r = c.post("/scores/nights", headers=dict(H, **(h or {})), json=b)
    return r.status_code, r.json()


eq(c.post("/scores/nights", json=send).status_code, 401, "adding one needs the broker token")
eq(post(send), (200, {"ok": True, "day": last - 40, "kept": True, "n": len(S.night(last - 40))}), "and until the Hub signs people in here, no more than the backups ask")
eq((S.night(last - 40), get().json()["hand"], get().json()["taken"]), (node({"docs": SAMPLE, "day": last - 40}), [last - 40], {str(last - 40): send["taken"]}), "scored as that day ended, and said to come from a hand-made copy, and when")
with S._Open() as con:
    row = con.execute("SELECT src, copy, taken, at FROM nights WHERE day = ?", (last - 40,)).fetchone()
eq((row[0], row[1], row[2], abs(row[3] / 1000 - time.time()) < 60), ("hand", send["copy"], send["taken"], True), "the file says from which copy, when it was taken and when it was scored")
eq(post(dict(send, docs=two))[1]["kept"], False, "a night that is there stays as it is")
eq(S.night(last - 40), node({"docs": SAMPLE, "day": last - 40}), "whatever is sent")
os.environ["HUB_SESSION_SECRET"] = SECRET
ms = int(now * 1000)


def signed(email, secret=SECRET, until=None):
    return {"X-Hub-Session": hs.sign(email, ms, until or ms + 3600000, secret)}


other = dict(send, day=last - 41)
eq([(post(other, x)[0], post(other, x)[1]["reason"]) for x in ({}, {"X-Hub-Session": "x"}, signed("corey@c.com", "another-secret-0123456789-0123456789"), signed("gone@c.com"), signed("nobody@c.com"))],
   [(401, "ended")] * 5, "with the Hub signing in: a sign-in that stands, whatever the body says")
eq((post(other, signed("toru@c.com"))[0], post(other, signed("toru@c.com"))[1]["reason"]), (403, "role"), "of the CTO or the CEO, not a lead")
ok(last - 41 not in S.days(), "none of those kept anything")
eq((post(other, signed("corey@c.com"))[1]["kept"], post(dict(send, day=last - 42), signed("dana@c.com"))[1]["kept"]), (True, True), "the CTO, and the CEO")
me = signed("corey@c.com")
eq([post(dict(send, day=last + x), me)[1].get("reason") for x in (1, 2, 4000)], ["early"] * 3, "never a night that hasn't ended")
eq(post(dict(send, day=last), me)[1]["kept"], True, "the last one that has")
eq([post(b, me)[1].get("reason") for b in ({}, [], dict(send, day="2026-11-09"), dict(send, day=True), dict(send, day=-1), dict(send, docs=[]), dict(send, docs={}), dict(send, docs={"portfolio": "x"}))], ["bad"] * 8, "and nothing that isn't a day and documents")
eq(post(dict(send, day=last - 50, docs={"portfolio": {}}), me), (422, {"ok": False, "reason": "failed", "message": "That copy couldn’t be scored: nothing in it has a score."}), "a copy with no scores in it")
eq(post(dict(send, day=last - 51, docs=dict(SAMPLE, **{"../x": {"a": 1}, "roster": {"users": []}, "gantt-view": {}})), me)[1]["n"], len(S.night(last - 51)), "documents a score doesn't rest on are left out")
eq([(post(dict(send, day=last - 60 - i, taken=t), me)[1]["kept"], get().json()["taken"].get(str(last - 60 - i))) for i, t in enumerate((None, "x", True, -5, ms + 10 ** 9))], [(True, None)] * 5, "a time that can't be is taken for the night's own end")
find, E.importlib.util.find_spec = E.importlib.util.find_spec, lambda name: None if name == "quickjs" else find(name)
eq(post(dict(send, day=last - 70), me)[1].get("message"), "Nights aren’t scored here: the quickjs-ng package isn’t installed.", "with scoring off it says so")
E.importlib.util.find_spec = find
eq(any("sent by corey@c.com" in x for x in SAID), True, "the log says who sent one; the record never does")

# ================================================================ ops/score_backups.py
os.environ["TZ"] = "America/Boise"
time.tzset()
at = lambda text: datetime.datetime.strptime(text, "%Y-%m-%d %H:%M").astimezone()  # noqa: E731
eq([str(ops.night_for(at(t))) for t in ("2026-10-15 09:29", "2026-11-09 16:43", "2026-11-09 11:59", "2026-11-09 12:00", "2026-11-09 00:10")],
   ["2026-10-14", "2026-11-09", "2026-11-08", "2026-11-09", "2026-11-08"], "a folder stands for the night nearest the time it was made")


def folder(name, docs, created=None):
    d = os.path.join(TMP, name)
    os.makedirs(d)
    files = {}
    for n, doc in docs.items():
        files[n] = {"file": n + ".json"}
        with open(os.path.join(d, n + ".json"), "w", encoding="utf-8") as fh:
            json.dump({"version": 3, "doc": doc}, fh)
    if created:
        with open(os.path.join(d, "manifest.json"), "w", encoding="utf-8") as fh:
            json.dump({"createdAt": created, "docs": files}, fh)
    return d


class Wire:
    """ops/backup_docs.py's Broker, over the test client."""
    url, sent = "https://broker.example.test", 0

    def request(self, method, path, body=None, headers=None):
        r = c.request(method, path, json=body, headers=dict(H, **(headers or {})))
        Wire.sent += method == "POST"
        return r.status_code, r.json()


world()
f1 = folder("backup-20261015-092941", dict(SAMPLE, **{"gantt-view": {"a": 1}}), "2026-10-15T15:29:45Z")
f2 = folder("backup-20261109-164311", two)
says = []
eq((ops.run(Wire(), [f1, f2], False, log=says.append), Wire.sent, len(S.days())), (0, 0, 0), "without --yes it sends nothing")
ok("so it would be the night of October 14, 2026 (7 documents)" in says[0] and "the night of November 9, 2026" in says[1] and "--yes" in says[2], "and says which nights they would be, from the manifest or the folder's name")
del says[:]
eq((ops.run(Wire(), [f1, f2], True, log=says.append), sorted(S.days().items())), (2, [(day("2026-10-14"), "hand"), (day("2026-11-09"), "hand")]), "with it, both nights are kept")
eq((S.night(day("2026-10-14")), S.record(0)["taken"][str(day("2026-10-14"))] // 1000), (node({"docs": SAMPLE, "day": day("2026-10-14")}), utc("2026-10-15 15:29") + 45), "scored for that night, with the moment the folder was made")
ok("sending as corey@c.com" in says[0] and "is kept" in says[1], "signed in as the CTO, with the broker's own secret")
del says[:]
eq((ops.run(Wire(), [f1], True, log=says.append), "was there already, and stays as it is" in says[1]), (0, True), "again: nothing changes")
eq(ops.run(Wire(), [f2], True, datetime.date(2026, 11, 2), log=says.append), 1, "--day names the night")


def told(fn):
    try:
        return "no error: " + str(fn())
    except ops.BrokerError as e:
        return str(e)


n0 = Wire.sent
ok("is not a folder" in told(lambda: ops.run(Wire(), [f1, os.path.join(TMP, "nowhere")], True, log=says.append)), "a folder that isn't there")
ok("holds no plan" in told(lambda: ops.run(Wire(), [folder("empty", {"orders": {}}, "2026-10-15T15:29:45Z")], True, log=says.append)), "one without a plan")
ok("Give --day" in told(lambda: ops.run(Wire(), [folder("copy", SAMPLE)], True, log=says.append)), "one that doesn't say when")
bad = folder("backup-20261110-080000", SAMPLE)
with open(os.path.join(bad, "orders.json"), "w") as fh:
    fh.write("{")
ok("not a saved broker document" in told(lambda: ops.run(Wire(), [f1, bad], True, log=says.append)), "one with a damaged file")
eq(Wire.sent, n0, "and in none of those is anything sent, not even the good folder's")
os.environ.pop("HUB_SESSION_SECRET")
ok("railway run" in told(lambda: ops.run(Wire(), [f1], True, log=says.append)), "without the broker's secret it can't sign in, and says how to run it")
os.environ["HUB_SESSION_SECRET"] = SECRET


class Old(Wire):
    def request(self, method, path, body=None, headers=None):
        return (404, {"detail": "Not Found"}) if path.startswith("/scores") else Wire.request(self, method, path, body, headers)


ok("deploy it first" in told(lambda: ops.run(Old(), [f1], True, log=says.append)), "a broker from before")
E.importlib.util.find_spec = lambda name: None if name == "quickjs" else find(name)
ok("quickjs-ng" in told(lambda: ops.run(Wire(), [f2], True, datetime.date(2026, 11, 3), log=says.append)), "and one that can't score says why")
E.importlib.util.find_spec = find
os.environ.pop("HUB_SESSION_SECRET")

# ================================================================ the clock
eq(br.AFTER, [R.tick], "the app scores nights after the nightly copy has looked at the clock")
looks, tick, first, every = [], br.tick, br.FIRST, br.EVERY
br.FIRST = br.EVERY = 0.01
br.tick = lambda: looks.append("copy") or 1 / 0
br.AFTER[:] = [lambda: looks.append("scores") or 1 / 0]
th = br.start()
t0 = time.time()
while len(looks) < 6 and time.time() - t0 < 5:
    time.sleep(0.01)
br.stop()
eq(looks[:6], ["copy", "scores"] * 3, "the copy first, then the scores; a look of either that fails holds up neither")
br.tick, br.FIRST, br.EVERY, br.AFTER[:] = tick, first, every, [R.tick]
ok(not [x for x in SAID if TOKEN in x or SECRET in x or "bin-" in x or TMP in x], "never a key, a bin's id or a path in the log")

shutil.rmtree(TMP, ignore_errors=True)
print("\n".join(out))
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} score assertions green")
sys.exit(1 if fails else 0)

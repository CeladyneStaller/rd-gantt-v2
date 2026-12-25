"""
Objectives that follow the Analysis Portal, on the broker (December 23, 2026; N-6): broker/portal_routes.py (what the portal
says, the rules applied by themselves, what is written) and broker/score_engine.py's portal (rdcore.js portal.run in a
process of its own). The documents are the Calm sample's, with the made-up cells of calm/test/portal_cells.js; what each run
should write is worked out by Node with the same engine file. Everything over HTTP in-process (FastAPI TestClient); only
JSONBin is faked. Needs Node, and the quickjs-ng package (broker/requirements.txt).

    python portal_broker.test.py
"""
import base64
import copy
import datetime
import gzip
import importlib
import json
import logging
import os
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "portal_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/portal_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)
CALM_DIR = os.path.join(os.path.dirname(BROKER_DIR), "calm")

TOKEN, SIGNIN = "test-broker-token-not-a-secret", "test-signin-token-not-a-secret"
SECRET = "test-hub-session-secret-not-a-real-one-0123456789"
SITE = "https://celadynestaller.github.io"
DOCS = {"portfolio": "PORTFOLIO", "orders": "ORDERS", "gantt-view": "GANTT_VIEW", "EXEC-DIV-FC": "EXEC_DIV_FC", "EXEC-DIV-EL": "EXEC_DIV_EL",
        "BIZ-DIV-BD": "BIZ_DIV_BD", "SPEC-DIV-FC": "SPEC_DIV_FC", "SPEC-DIV-EL": "SPEC_DIV_EL"}
os.environ.update({"ALLOWED_ORIGINS": SITE, "BROKER_TOKEN": TOKEN, "SIGNIN_TOKEN": SIGNIN, "USERS_BIN": "users-bin", "ANALYSIS_INDEX_BIN": "bin-list",
                   "UNIFIED_DIVISIONS": "DIV-FC,DIV-EL", "BIZ_DIVISIONS": "DIV-BD"})
for d in DOCS.values():
    os.environ[d + "_BIN"] = "bin-" + d
for k in ("HUB_SESSION_SECRET", "BACKUP_DIR", "USAGE_DB", "USAGE_KEY", "RAILWAY_VOLUME_MOUNT_PATH", "ACTIVITY_DB", "SCORES_DB"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in [m for m in sys.modules if m.startswith(("broker", "usage_", "auth_", "hub_", "backup_", "activity_", "score_", "portal_"))]:
    sys.modules.pop(m)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
hs = importlib.import_module("hub_store")
auth = importlib.import_module("auth_routes")
bs = importlib.import_module("backup_store")
br = importlib.import_module("backup_routes")
E = importlib.import_module("score_engine")
S = importlib.import_module("activity_store")
P = importlib.import_module("portal_routes")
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
    ok(got == want, msg + ("" if got == want else f"  (got {str(got)[:400]}, want {str(want)[:400]})"))


def J(x):
    return json.loads(json.dumps(x))


def utc(text):
    return datetime.datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=datetime.timezone.utc).timestamp()


MIN, HOUR, DAY = 60, 3600, 86400
TMP = tempfile.mkdtemp(prefix="portal-")
FC, OBJ, OTHER = "EXEC-DIV-FC", "OBJ-FC-2026Q4-03", "OBJ-FC-2026Q4-01"
CTO, MAYA, ERIN = "corey@c.com", "maya@celadyne.com", "erin@celadyne.com"

# ================================================================ the sample with the cells, and what Node makes of it
NODE = """
const fs = require('fs'), RD = require(process.argv[1] + '/rdcore.js'), X = require(process.argv[2] + '/test/portal_cells.js');
const say = (x) => process.stdout.write(JSON.stringify(x));
if (process.argv[3] === 'sample') { const S = new Function(fs.readFileSync(process.argv[2] + '/data/sample.js', 'utf8') + '; return calmSample();')(), D = { portfolio: S.portfolio, docs: S.docs, analysis: null };
  X.carry(D); say({ docs: Object.assign({ portfolio: S.portfolio, orders: S.orders || { orders: {} } }, S.docs, S.spec), index: Object.assign({ schema: 2 }, D.analysis) }); }
else { const a = JSON.parse(fs.readFileSync(0, 'utf8')), P = RD.portal;
  if (process.argv[3] === 'put') say(a.changes.reduce((d, c) => P.put(d, c), a.doc));
  else { const r = P.run(a); Object.keys(r.docs).forEach((k) => { r.docs[k] = a.docs[k]; }); say(r); } }     // the run has put the changes in the documents it was given
"""


def node(what, asked=None):
    r = subprocess.run(["node", "-e", NODE, BROKER_DIR, CALM_DIR, what], input=json.dumps(asked) if asked is not None else None, capture_output=True, text=True, timeout=60)
    if r.returncode:
        print("FAIL Node couldn't run the engine: " + r.stderr[-600:])
        sys.exit(1)
    return json.loads(r.stdout)


made = node("sample")
SAMPLE, LIST = made["docs"], made["index"]


def now_ms():
    return int(time.time() * 1000)


def after(docs, index, names=()):
    """The documents a run changes, as they should be then, and what is said: {day, follow, docs: {name: document}, says}"""
    return node("run", {"docs": docs, "index": index, "now": now_ms(), "names": list(names)})


want = after(SAMPLE, LIST)
eq((list(want["docs"]), want["follow"]), ([FC], 1), "the sample's cells change one document")
eq((sum(1 for u in want["docs"][FC]["kpiUpdates"] if (u.get("src") or {}).get("follow")), [g["passedBy"] for g in want["docs"][FC]["stageGates"] if g.get("passedBy")]), (22, [["261008_LR-SSC-09"]]),
   "22 readings (each KPI's best, and what each stage-gate asks for: 5 + 1 + 6 + 10), and the gate shown once is passed by the first cell to reach it")

# ================================================================ the engine in its own process, and putting changes in
asked = {"docs": SAMPLE, "index": LIST, "now": now_ms(), "names": ["261012_LR-SSC-13"]}
got = E.portal(asked)
eq((got["day"], got["follow"], got["says"]), (lambda r: (r["day"], r["follow"], r["says"]))(after(SAMPLE, LIST, ["261012_LR-SSC-13"])), "the same answer as Node's")
ch = got["docs"][FC]
eq(P.put(SAMPLE[FC], ch[0]), want["docs"][FC], "the broker puts the changes in as the pages' own code does")
eq(P.put(P.put(SAMPLE[FC], ch[0]), ch[0]), want["docs"][FC], "twice is the same as once")
held = J(SAMPLE[FC])
P.put(SAMPLE[FC], ch[0])
eq(SAMPLE[FC], held, "and the document it was given is left as it was")
MESS = {"objId": OBJ, "was": 1, "now": 2, "set": [{"id": "k1", "targetType": "statistical", "statistic": "max", "readCount": 3}, {"id": "k2", "targetType": "demonstration", "statistic": None, "readCount": None}],
        "drop": ["u1"], "put": [{"id": "u2", "kpiId": "k1", "value": 5}, {"id": "u9", "kpiId": "k2", "value": 6}], "pass": [{"id": "g1", "day": 9, "by": ["a", "b"]}, {"id": "g2", "day": 9, "by": []}]}
ODD = {"kpis": [{"id": "k1", "targetType": "demonstration"}, {"id": "k2", "targetType": "statistical", "statistic": "cv", "readCount": 4}, {"id": "k3"}],
       "kpiUpdates": [{"id": "u0", "value": 1}, {"id": "u1"}, {"id": "u2", "value": 2}, {"id": "u3", "value": 3}], "stageGates": [{"id": "g1", "actualDate": None, "openSince": 7}, {"id": "g2"}, {"id": "g3", "actualDate": 4, "openSince": 7}], "keyResults": []}
eq(P.put(ODD, MESS), node("put", {"doc": ODD, "changes": [MESS]}), "readings out, over and in, types to and from a statistic, gates passed: the same in both")
eq([g.get("openSince") for g in P.put(ODD, MESS)["stageGates"]], [None, None, 7], "one that passes is no longer held open")
bare = {"objId": "x", "set": [], "drop": [], "put": [{"id": "u1", "value": 2}], "pass": []}
eq((P.put({}, bare), P.put({"kpiUpdates": None}, bare)), ({"kpiUpdates": [{"id": "u1", "value": 2}]},) * 2, "a document with no readings yet gets its first")

# ---- the part of the list a run needs
o3 = next(o for o in SAMPLE["portfolio"]["objectives"] if o["id"] == OBJ)
eq(P._days(SAMPLE, {OBJ}), P.rules.quarter_range(o3["quarter"]), "an objective's days are its quarter's")
eq(P._days({"portfolio": {"objectives": [{"id": "a", "quarter": "2026Q4 "}, {"id": "b", "plannedStart": 10, "plannedEnd": 20}, {"id": "c"}, {"id": "d", "plannedStart": 1, "plannedEnd": 2}]}}, {"a", "b", "c"}), (10, P.rules.quarter_range("2026Q4")[1]),
   "several: from the first day to the last; one with no quarter has its planned days, one with neither has none")
eq(P._days(SAMPLE, set()), None, "none")
eq(P._days({"portfolio": {"objectives": [{"id": "a", "plannedStart": 5}, {"id": "b", "plannedEnd": 9}]}}, {"a", "b"}), None, "nor has one planned from a day to none, or to a day from none")
e = lambda n, run, ts, **x: dict({"sample_name": n, "run_date": run, "timestamp": ts, "bin_id": "secret-bin", "Data": [1]}, **x)       # noqa: E731
few = {"schema": 2, "people": {"a": "b"}, "runs": [e("a", "2026-09-29", "2026-10-02T00:00:00Z"), e("b", "2026-09-30", "2026-09-30T00:00:00Z"), e("c", None, "2027-01-01T03:00:00Z"), e("d", "2027-01-02", "2027-01-02T00:00:00Z"),
                                                    e("f", None, "2026-08-01T00:00:00Z", job_id="old"), e("f", None, "2026-11-01T00:00:00Z"), e("g", "bad", None), "x", e(["h"], "2026-11-01", None)]}
span = P._days(SAMPLE, {OBJ})
cut = P.trimmed(few, span, ["d"])
eq([x["sample_name"] for x in cut["runs"]], ["b", "c", "d", "f", "f"], "samples tested in those days and one around them, each with all its entries, and those asked about")
ok("secret-bin" not in json.dumps(cut) and "people" not in cut, "without the bins they are kept in, or anyone's name")
eq((P.trimmed(few, None, [])["runs"], P.trimmed({"schema": 2}, span, [])), ([], {"schema": 2, "runs": None}), "no days, no samples; no list stays none")

# ================================================================ the broker, with JSONBin faked
BINS, FAIL, PUTS, READS = {}, {"get": set(), "put": set()}, [], []


def fake_get(bin_id):
    READS.append(bin_id)
    if bin_id in FAIL["get"]:
        raise bp.JSONBinError("JSONBin timed out")
    return {"record": J(BINS[bin_id])} if bin_id in BINS else None


def fake_put(bin_id, payload):
    if bin_id in FAIL["put"]:
        raise bp.JSONBinError("JSONBin HTTP 500")
    PUTS.append(bin_id)
    BINS[bin_id] = J(payload)


bp._jsonbin_get, bp._jsonbin_put = fake_get, fake_put
PEOPLE = [{"email": CTO, "orgRole": "cto"}, {"email": MAYA, "orgRole": "ic"}, {"email": ERIN, "orgRole": "ic"}]
H, HS = {"Authorization": "Bearer " + TOKEN}, {"Authorization": "Bearer " + SIGNIN}
c = TestClient(broker.app)
SOON, P.SOON = P.SOON, 0.05


def world(docs=None, index=None):
    """The documents as saved, the portal's list, a cold broker, and an empty history."""
    settle()
    BINS.clear()
    FAIL["get"].clear()
    FAIL["put"].clear()
    for n, d in (docs or SAMPLE).items():
        if n in DOCS:
            BINS["bin-" + DOCS[n]] = {"version": 7, "updatedAt": 100.0, "doc": J(d)}
    BINS["users-bin"] = {"users": PEOPLE}
    BINS["bin-list"] = J(LIST if index is None else index)
    bp._CACHE.clear()
    bp._analysis_cache.update(at=0.0, payload=None)
    auth.USERS._users = None
    d = tempfile.mkdtemp(dir=TMP)
    os.environ["ACTIVITY_DB"], os.environ["BACKUP_DIR"] = os.path.join(d, "activity.db"), os.path.join(d, "backups")
    P._STATE.update(timer=None, last=None, follow=None, tries=0, why=None, again=0)
    for x in (bs._READ, bs._HELD, br._SEEN):
        x.clear()
    del PUTS[:], READS[:], SAID[:]


def settle():
    """Until a run set going by a save has ended."""
    t = P._STATE["timer"]
    end = time.time() + 20
    while time.time() < end and (P._STATE["timer"] is not None or P._ONE.locked()):
        time.sleep(0.01)
    if t is not None:
        t.join(20)


def tell(names=("261012_LR-SSC-13",), why="stored", by=MAYA, h=None, **more):
    return c.post("/portal/samples", json=dict({"names": list(names), "why": why, "by": by}, **more), headers=HS if h is None else h)


def fc():
    return BINS["bin-EXEC_DIV_FC"]


def put(name, fn, **more):
    w = bp._load_raw(name)
    doc = J(w["doc"])
    fn(doc)
    return c.put("/state/" + name, json=dict({"doc": doc, "client": "calm-2", "app": "exec"}, **more), headers=dict(H, **{"If-Match": str(w["version"])}))


def rec(l, i):
    return next(x for x in l if x["id"] == i)


world()
r = tell()
eq((r.status_code, fc()["version"], fc()["doc"] == want["docs"][FC], PUTS), (200, 8, True, ["bin-EXEC_DIV_FC"]), "the portal stores a sample: its objective's document is written once, as Node says")
b = r.json()
eq((b["ok"], b["follow"], b["changed"], b["says"]), (True, 1, [OBJ], after(SAMPLE, LIST, ["261012_LR-SSC-13"])["says"]), "and what to say under it comes back")
eq((b["says"]["261012_LR-SSC-13"][0]["state"], b["says"]["261012_LR-SSC-13"][0]["objective"]["id"]), ("in", OBJ), "it counts toward the objective")
eq(c.get("/state/" + FC + "/version", headers=H).json()["version"], 8, "open pages see a newer version")
n = len(PUTS)
eq((tell().json()["changed"], len(PUTS), tell(["261012_LR-SSC-12"]).json()["says"]["261012_LR-SSC-12"][0]["state"], len(PUTS)), ([], n, "other", n), "the same sample again writes nothing; someone else's says whose it would count toward")

# ---- who may ask, and for what
eq([tell(h=x).status_code for x in ({}, H, {"Authorization": "Bearer no"})], [401, 401, 401], "only the portal's server: not a page, whose token is another")
os.environ.pop("SIGNIN_TOKEN")
eq(tell().status_code, 503, "nor anyone with none set")
os.environ["SIGNIN_TOKEN"] = SIGNIN
bad = [tell(names=x) for x in ([""], [1], ["x" * 201], ["a"] * 51)] + [tell(why="?"), c.post("/portal/samples", headers=HS), c.post("/portal/samples", json=[1], headers=HS)]
eq({(x.status_code, x.json()["reason"]) for x in bad}, {(400, "bad")}, "names that aren't, too many of them, no reason: refused")
eq([tell(names=x).status_code for x in (["x" * 200], [str(i) for i in range(50)])], [200, 200], "the longest name, and as many as it takes, are not")
eq((tell(names=[], why="corrected").json()["says"], tell(names=["a", "a", "261012_LR-SSC-13"]).json()["says"].keys()), ({}, {"a": 1, "261012_LR-SSC-13": 1}.keys()), "no names is a change with nothing to say; a name twice is said once")
eq(tell(names=["nobody-knows"]).json()["says"]["nobody-knows"], [], "a sample the list doesn't have: nothing to say")

# ---- the list is read again, whatever a page has read in the last minute
world()
eq(len(c.get("/analysis", headers=H).json()["runs"]), len(LIST["runs"]), "a page has read the list")
new = J(LIST)
new["runs"].append(dict(J(next(x for x in LIST["runs"] if x["sample_name"] == "261012_LR-SSC-13")), sample_name="261013_LR-SSC-14", run_date="2026-10-13", timestamp="2026-10-13T20:00:00Z", bin_id="cell-new", job_id="job-new"))
BINS["bin-list"] = new
eq((READS.count("bin-list"), tell(["261013_LR-SSC-14"]).json()["says"]["261013_LR-SSC-14"][0]["state"], READS.count("bin-list")), (1, "in", 2), "a sample stored just now counts at once")
eq((len(c.get("/analysis", headers=H).json()["runs"]), READS.count("bin-list")), (len(new["runs"]), 2), "and the pages have it with no further read")
eq(fc()["doc"], after(SAMPLE, new)["docs"][FC], "its values are in")
world(index=dict(LIST, runs=[{"job_id": "", "bin_id": "", "sample_name": "[packed]", "timestamp": "", "Data": [], "packed": {"encoding": "gzip+base64", "data": base64.b64encode(gzip.compress(json.dumps(LIST["runs"][:-3]).encode())).decode()}}] + LIST["runs"][-3:]))
eq((tell().status_code, fc()["doc"] == want["docs"][FC]), (200, True), "a list the portal has packed is read whole")

# ---- the history says so
S_ = S.of(OBJ)[0]
eq([(x["kind"], x["app"], x["by"], x["version"], x["note"]["why"], "261012_LR-SSC-13" in x["note"]["samples"]) for x in S_], [("portal", "portal", MAYA, 8, "stored", True)], "the change is in the objective's history: the portal's, by whoever analyzed the sample")
part = S_[0]["parts"][0]
eq((part["a"]["kpiUpdates"], len(part["b"]["kpiUpdates"]), rec(part["b"]["stageGates"], "SG-FC-2026Q4-03-1")["passedBy"]), ([], 22, ["261008_LR-SSC-09"]), "with what it read, and the gate it passed")
eq(S.last([OBJ])[OBJ][1], MAYA, "who changed it last")
eq(S.counts(), (0, 0, 0), "and it isn't one of the saves the rules check")

# ================================================================ someone saves while a run is under way
world()
real, times = E.portal, []


def meanwhile(fn, most=1):
    def ask(given):
        times.append(1)
        if len(times) <= most:
            fn()
        return real(given)
    del times[:]
    E.portal = ask


def renamed():
    w = J(fc())
    w["version"] += 1
    rec(w["doc"]["keyResults"], "KR-FC-2026Q4-03-11")["statement"] = "Said better"
    bp._save_raw(FC, w)


meanwhile(renamed)
b = tell().json()
theirs = J(SAMPLE)
rec(theirs[FC]["keyResults"], "KR-FC-2026Q4-03-11")["statement"] = "Said better"
eq((b["changed"], fc()["version"], fc()["doc"], len(times)), ([OBJ], 9, after(theirs, LIST)["docs"][FC], 2), "it starts over from what they saved: both changes are in")
meanwhile(renamed, 99)
eq((tell(["261008_LR-SSC-08"], "corrected").status_code, len(times)), (200, 1), "with nothing to write, their save is no matter")
world()
meanwhile(renamed, 99)
r = tell()
eq((r.status_code, r.json()["reason"], len(times), P.health()["failed"]), (503, "unavailable", P.TRIES, "the documents kept changing while the portal's samples were put in"), "and gives up after a few tries, which /health says")
E.portal = real
eq((P.tick(), fc()["doc"]["kpiUpdates"] == want["docs"][FC]["kpiUpdates"], P.health()["failed"]), ("ran", True, None), "the clock puts them in a minute later")

# ================================================================ what goes wrong changes nothing
world()
FAIL["get"].add("bin-list")
r = tell()
eq((r.status_code, r.json()["reason"], r.json()["ok"], PUTS), (503, "unavailable", False, []), "the portal's list can't be read")
ok("tries again" in r.json()["message"] and "JSONBin" not in r.text and "bin-" not in r.text, "said without a bin or a cause in it")
FAIL["get"].clear()
world()
FAIL["put"].add("bin-EXEC_DIV_FC")
eq((tell().status_code, fc()["version"], S.of(OBJ)[0]), (503, 7, []), "nor can the document be saved: no change, and none in the history")
FAIL["put"].clear()
done = J(want["docs"][FC])
for what, ix in (("one from a portal newer than this broker", dict(LIST, schema=9)), ("one with no samples in it at all", dict(LIST, runs=[])), ("one that isn't a list", {"schema": 2})):
    world(dict(SAMPLE, **{FC: done}), ix)
    r = tell()
    eq((r.status_code, PUTS, bool(P._STATE["why"])), (503, [], True), f"{what}: no sample is taken out for it")
world(dict(SAMPLE, **{FC: done}), dict(LIST, runs=[x for x in LIST["runs"] if x["sample_name"] != "261008_LR-SSC-09"]))
eq((tell(["261008_LR-SSC-09"], "removed").json()["changed"], [u["value"] for u in fc()["doc"]["kpiUpdates"] if u["id"] == "UPD-PORT-KPI-FC-2026Q4-03-1-1-261012_LR-SSC-13"], any("LR-SSC-09" in u["id"] for u in fc()["doc"]["kpiUpdates"])), ([OBJ], [0.389], False),
   "one sample the portal no longer has is: the next best takes its place")
eq(rec(fc()["doc"]["stageGates"], "SG-FC-2026Q4-03-1")["actualDate"], rec(done["stageGates"], "SG-FC-2026Q4-03-1")["actualDate"], "a gate it had passed stays passed")
bin_, bp.ANALYSIS_INDEX_BIN = bp.ANALYSIS_INDEX_BIN, ""
eq((tell().status_code, tell().json()["reason"], P.tick(), P.health()), (503, "off", "off", {"on": False, "why": "this broker doesn’t read the portal’s list (ANALYSIS_INDEX_BIN)"}), "a broker with no list to read says so")
bp.ANALYSIS_INDEX_BIN = bin_

# ---- nothing follows, or no longer
world(dict(SAMPLE, **{FC: dict(SAMPLE[FC], portal={})}))
eq((tell().json(), READS.count("bin-list"), PUTS), ({"ok": True, "follow": 0, "says": {}, "changed": []}, 0, []), "no objective follows the portal: nothing to say, and the list isn't even read")
ended = J(SAMPLE)
ended[FC].setdefault("objectiveState", []).append({"objectiveId": OBJ, "status": "achieved", "endedDay": 2480})
world(ended)
eq((tell().json()["follow"], PUTS, READS.count("bin-list")), (0, [], 0), "one that has ended takes no more samples")
world(dict(SAMPLE, **{FC: dict(SAMPLE[FC], portal={OBJ: dict(SAMPLE[FC]["portal"][OBJ], on=False), "OBJ-X": None})}))
eq((tell().json()["follow"], PUTS, READS.count("bin-list")), (0, [], 0), "nor one that was stopped, whose rule is kept")
world()
BINS["bin-GANTT_VIEW"] = {"version": 1, "updatedAt": 1.0, "doc": {}}
eq((sorted(P._documents()[0]), "bin-GANTT_VIEW" in READS), (sorted(n for n in DOCS if n != "gantt-view" and n in SAMPLE), False), "it reads the documents a score rests on, and no other")

# ================================================================ by itself, after a page's save
def change(fn):
    """A page's change, and the run it set going: the versions written, and whether one was set going."""
    v = fc()["version"]
    x = put(FC, fn) if fn.__code__.co_varnames[:1] == ("d",) else put("portfolio", fn)
    went = P._STATE["timer"] is not None
    settle()
    return x.status_code, went, fc()["version"] - v


world(dict(SAMPLE, **{FC: dict(SAMPLE[FC], portal={})}))
rule_ = SAMPLE[FC]["portal"][OBJ]
eq(change(lambda d: d["portal"].update({OBJ: J(rule_)})), (200, True, 2), "an objective starts to follow the portal: its samples are in a moment later")
listed = READS.count("bin-list")
eq((fc()["doc"], S.of(OBJ)[0][0]["by"], S.of(OBJ)[0][0]["kind"]), (want["docs"][FC], "", "portal"), "as they'd be from the portal, by nobody in particular")
eq(change(lambda d: rec(d["keyResults"], "KR-FC-2026Q4-03-11").update(statement="Said better")), (200, False, 1), "a change the samples don't rest on sets nothing going")
eq(change(lambda d: d["portal"][OBJ]["left"].update({"261008_LR-SSC-09": {"why": "leak", "by": MAYA, "at": 2480}})), (200, True, 2), "one left out")
eq((listed, READS.count("bin-list")), (1, 1), "with the list it had: nothing new was stored, so it isn't read again for ten minutes")
mode = J(fc()["doc"])
mode["portal"][OBJ]["mode"] = "stat"
eq(change(lambda d: d["portal"][OBJ].update(mode="stat")), (200, True, 2), "the toggle")
eq(fc()["doc"], after(dict(SAMPLE, **{FC: mode}), LIST)["docs"][FC], "every KPI its own statistic")
eq(change(lambda d: d["kpiUpdates"].append({"id": "u-hand", "kpiId": "KPI-FC-2026Q4-03-1-1", "value": 9, "timestamp": 1})), (200, False, 1), "a reading typed by hand waits, and changes nothing")
same = J(fc()["doc"])
eq(change(lambda d: d["kpiUpdates"].remove(next(u for u in d["kpiUpdates"] if (u.get("src") or {}).get("follow")))), (200, True, 2), "a reading of the portal's taken out by a page comes back")
eq(sorted(u["id"] for u in fc()["doc"]["kpiUpdates"]), sorted(u["id"] for u in same["kpiUpdates"]), "all of them")
eq(change(lambda p: rec(p["objectives"], OBJ).update(quarter="2027Q1")), (200, True, 1), "its quarter moves: none of October's samples count any more")
eq([u["id"] for u in fc()["doc"]["kpiUpdates"] if (u.get("src") or {}).get("follow")], [], "so they are out")
eq(change(lambda p: rec(p["objectives"], OBJ).update(statement="Better")), (200, False, 0), "its statement doesn't matter to them")
world(dict(SAMPLE, **{FC: dict(done, portal={})}))
eq(change(lambda p: rec(p["objectives"], OBJ).update(quarter="2027Q1")), (200, False, 0), "nor does any quarter while nothing follows")
world(dict(SAMPLE, **{FC: done}))
meanwhile(lambda: put(FC, lambda d: d["portal"][OBJ].update(mode="one")))
eq(put(FC, lambda d: d["portal"][OBJ].update(mode="stat")).status_code, 200, "a save while the run of the one before is under way")
settle()
settle()
E.portal = real
one = J(done)
one["portal"][OBJ]["mode"] = "one"
eq(fc()["doc"], after(dict(SAMPLE, **{FC: one}), LIST)["docs"][FC], "is in too: the last one stands")

world()
old, new = SAMPLE[FC], dict(SAMPLE[FC], portal={OBJ: dict(rule_, mode="one")})
eq([P.saved(n, a, b) for n, a, b in (("orders", old, new), ("SPEC-DIV-FC", old, new), (FC, old, old), (FC, {}, dict(old, portal={})), ("portfolio", {}, {"objectives": [{"id": "x", "quarter": "2026Q4"}]}))], [False] * 5,
   "set going by nothing else: another document, one as it was, one with nothing following, a plan while no document read here follows")
eq(P._STATE["timer"], None, "none was")
bin_, bp.ANALYSIS_INDEX_BIN = bp.ANALYSIS_INDEX_BIN, ""
eq((P.saved(FC, old, new), P._STATE["timer"]), (False, None), "nor on a broker that can't")
bp.ANALYSIS_INDEX_BIN = bin_
eq((P.saved(FC, old, new), P.saved(FC, old, new), P._STATE["timer"] is not None), (True, True, True), "two saves in a row are one run")
settle()
heard = []
E.portal = lambda given: (heard.append(given["now"]), real(given))[1]
tell()
E.portal = real
ok(heard and abs(heard[0] - time.time() * 1000) < 60_000, "the engine is told what time it is, in ms")

# ================================================================ by itself, on the clock
world()
T = utc("2026-12-01 09:00")
eq((P.tick(T - 1), fc()["version"], P.tick(T - 1 + MIN)), ("ran", 8, "ran"), "a broker that starts puts in what it missed, and so does the next night")
eq((P.tick(T + 2 * MIN), P.tick(T + DAY - 1), P.tick(T + DAY), fc()["version"]), ("waiting", "waiting", "ran", 8), "once a night, at 9:00 UTC; with nothing new, nothing is written")
FAIL["get"].add("bin-list")
bp._analysis_cache.update(at=0.0, payload=None)
eq([P.tick(T + 2 * DAY + x * MIN) for x in (0, 9, 10, 29, 30, 69, 70, 129, 130)], ["failed", "waiting", "failed", "waiting", "failed", "waiting", "failed", "waiting", "failed"], "one that fails is tried again after 10, 20, 40 minutes, then every hour")
eq((P.health()["failed"], any("(try 5)" in x for x in SAID)), ("analysis index unavailable (JSONBin timed out)", True), "/health says why, and the log each try")
FAIL["get"].clear()
eq((P.tick(T + 2 * DAY + 190 * MIN), P.health()["failed"], P.tick(T + 2 * DAY + 191 * MIN)), ("ran", None, "waiting"), "until it works")
P._STATE.update(tries=4, why="something", again=0)
eq((tell().status_code, P._STATE["tries"], P._STATE["why"]), (200, 0, None), "one the portal asked for that works starts the count again")
eq((P.tick in br.BEFORE, br.AFTER[:1] == [broker.score_routes.tick]), (True, True), "before the night's copy, whose scores come after it")
order = []
keep = (br.BEFORE[:], br.tick, br.AFTER[:], br.FIRST, br.EVERY)
br.BEFORE[:], br.AFTER[:], br.tick, br.FIRST, br.EVERY = [lambda: order.append("samples")], [lambda: order.append("scores")], lambda: order.append("copy"), 0.01, 0.01
br.start()
time.sleep(0.2)
br.stop()
br.BEFORE[:], br.tick, br.AFTER[:], br.FIRST, br.EVERY = keep
eq(order[:3], ["samples", "copy", "scores"], "the clock looks in that order")

# ---- a document put back from a copy
world()
br.take("asked")
copy_id = bs.ids()[0] if bs.ids() else None
eq(tell().status_code, 200, "a copy from before the samples were in")
os.environ["HUB_SESSION_SECRET"] = SECRET
tok = hs.sign(CTO, now_ms(), now_ms() + 3_600_000, SECRET)
copies = c.get("/backups", headers=dict(H, **{"X-Hub-Session": tok})).json()["copies"]
r = c.post(f"/backups/{copies[0]['id']}/restore", json={"by": CTO, "docs": [{"name": FC, "etag": str(fc()["version"])}]}, headers=dict(H, **{"X-Hub-Session": tok}))
settle()
eq((r.status_code, fc()["version"], fc()["doc"]), (200, 10, want["docs"][FC]), "is put back, then has its samples again")
os.environ.pop("HUB_SESSION_SECRET")

# ================================================================ /health
world()
eq(c.get("/health").json()["portal"], {"on": True, "tells": True, "follow": None, "failed": None, "last": None}, "/health, before the first run")
tell()
h = c.get("/health").json()["portal"]
eq((h["on"], h["follow"], h["failed"], h["last"][:4]), (True, 1, None, str(datetime.datetime.now(datetime.timezone.utc).year)), "and after it")
ok(not any(t in " ".join(SAID) for t in (TOKEN, SIGNIN, "bin-", "LR-SSC")), "the log names no token, no bin and no sample")
P.SOON = SOON
eq(P.SOON < 5, True, "a run set going by a save starts within seconds")

print("\n".join(out))
print(f"\nFAIL - {fails} of {len(out)} portal assertions failed" if fails else f"\nPASS - {len(out)} portal assertions green")
sys.exit(1 if fails else 0)

"""
Who changed what, and who may, on the broker (December 22, 2026; N-4): broker/activity_rules.py (which change each person
may make), broker/activity_store.py (what is kept of a save) and broker/activity_routes.py (the check in PUT /state, the
history's routes, the trial and turning the rules on). The rules first, on small documents; then everything over HTTP
in-process (FastAPI TestClient). Only JSONBin is faked: broker_patch._jsonbin_get and _jsonbin_put answer from bins kept
here. The rules against the pages' own code, on made-up plans: calm/test/rules.js; the words: calm/test/act.js.

    python activity_broker.test.py
"""
import copy
import importlib
import json
import logging
import os
import re
import sqlite3
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "activity_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/activity_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)
OPS_DIR = os.path.join(os.path.dirname(BROKER_DIR), "ops")

TOKEN = "test-broker-token-not-a-secret"
SECRET = "test-hub-session-secret-not-a-real-one-0123456789"
SITE = "https://celadynestaller.github.io"
os.environ["ALLOWED_ORIGINS"] = SITE
os.environ["BROKER_TOKEN"] = TOKEN
os.environ["USERS_BIN"] = "users-bin"
os.environ["UNIFIED_DIVISIONS"] = "DIV-FC"
os.environ["BIZ_DIVISIONS"] = "DIV-BD"
for d in ("PORTFOLIO", "GANTT_VIEW", "ORDERS", "EXEC_DIV_FC", "SPEC_DIV_FC", "BIZ_DIV_BD"):
    os.environ[d + "_BIN"] = "bin-" + d
for k in ("HUB_SESSION_SECRET", "BACKUP_DIR", "USAGE_DB", "USAGE_KEY", "RAILWAY_VOLUME_MOUNT_PATH", "SIGNIN_TOKEN", "ACTIVITY_DB", "RD_ALLOWED_CLIENTS"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in [m for m in sys.modules if m.startswith(("broker", "usage_", "auth_", "hub_", "backup_", "activity_"))]:
    sys.modules.pop(m)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
hs = importlib.import_module("hub_store")
auth = importlib.import_module("auth_routes")
R = importlib.import_module("activity_rules")
S = importlib.import_module("activity_store")
A = importlib.import_module("activity_routes")
sys.path.insert(0, OPS_DIR)
ops = importlib.import_module("backup_docs")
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
    ok(got == want, msg + ("" if got == want else f"  (got {got!r}, want {want!r})"))


def J(x):
    return copy.deepcopy(x)


DAY = R.EPOCH.toordinal()
T = int(time.time() // 86400) - 18262                    # today, as the documents count days
CTO, CEO, LEAD, OWN, ENG, SAM = "corey@c.com", "dana@c.com", "toru@c.com", "maya@c.com", "priya@c.com", "sam@c.com"
PEOPLE = [{"email": "Corey@C.com", "orgRole": "cto", "role": "admin"}, {"email": CEO, "orgRole": "CEO", "role": "user"},
          {"email": LEAD, "orgRole": "lead", "leadDivisions": ["DIV-FC"]}, {"email": OWN, "orgRole": "ic"}, {"email": ENG, "orgRole": "ic"},
          {"email": SAM, "orgRole": "lead", "leadDivisions": ["DIV-BD"]}, {"email": "gone@c.com", "orgRole": "cto", "disabled": True},
          {"email": "moved@c.com", "orgRole": "ic", "sessionsFrom": 9_000_000_000_000}]


def person(e):
    return next((u for u in PEOPLE if u["email"].lower() == e), None)


def quarter(day):
    d = R.EPOCH.fromordinal(DAY + day)
    return f"{d.year}Q{(d.month - 1) // 3 + 1}"


def plan():
    return {"planLock": {"on": True, "days": 1, "since": T - 400}, "planLockLog": [{"id": "L1", "objectiveId": "O1", "act": "locked", "day": T - 1, "by": CTO}, {"id": "L2", "objectiveId": "O2", "act": "unlocked", "day": T, "by": CTO}],
            "divisions": [{"id": "DIV-FC", "name": "Fuel Cell", "unitId": "U1", "kind": "rd"}, {"id": "DIV-BD", "name": "Business", "kind": "biz"}],
            "initiatives": [{"id": "I1", "divisionId": "DIV-FC", "name": "Scale-up"}],
            "objectives": [{"id": "O1", "divisionId": "DIV-FC", "initiativeId": "I1", "statement": "Run roll-to-roll", "owner": OWN, "quarter": quarter(T), "plannedStart": T - 40, "plannedEnd": T + 40},
                           {"id": "O2", "divisionId": "DIV-FC", "statement": "Lift current density", "owner": ["Erin@c.com"], "quarter": quarter(T), "plannedStart": T - 40, "plannedEnd": T + 40, "orders": {"delivers": True}},
                           {"id": "B1", "divisionId": "DIV-BD", "statement": "Sign three pilots", "owner": "nora@c.com", "quarter": quarter(T), "orders": {"takes": True}}],
            "milestones": [{"id": "M1", "divisionId": "DIV-FC", "initiativeId": "I1", "name": "Audit", "plannedDate": T + 60}],
            "products": [{"id": "P1", "divisionId": "DIV-FC", "name": "HP"}], "models": [{"id": "MD1", "productId": "P1", "name": "HP6"}],
            "kpis": [{"id": "PK1", "hostType": "product", "hostId": "P1", "name": "Yield", "target": 90}], "kpiUpdates": [], "composition": []}


def division():
    def krs(o):
        return [{"id": f"KR-{o}-1", "objectiveId": o, "statement": "Hold 1.5 µm", "trackingType": "kpi"}, {"id": f"KR-{o}-2", "objectiveId": o, "statement": "Prove it", "trackingType": "percentage", "progress": 40}]

    def kpis(o):
        return [{"id": f"K-{o}-1", "objectiveId": o, "hostType": "keyResult", "hostId": f"KR-{o}-1", "name": "Thickness", "target": 1.5, "direction": "<=", "unit": "µm"},
                {"id": f"K-{o}-2", "objectiveId": o, "hostType": "keyResult", "hostId": f"KR-{o}-1", "name": "Late", "pull": {"each": "gate"}},
                {"id": f"K-{o}-3", "objectiveId": o, "hostType": "keyResult", "hostId": f"KR-{o}-1", "name": "Orders on time", "pull": {"each": "order"}}]
    d = {"keyResults": krs("O1") + krs("O2"), "kpis": kpis("O1") + kpis("O2"), "kpiUpdates": [{"id": "U1", "kpiId": "K-O1-1", "value": 1.7, "timestamp": 5}],
         "stageGateSets": [{"id": f"S-{o}", "objectiveId": o, "name": "Main", "order": 0} for o in ("O1", "O2")],
         "stageGates": [{"id": f"G-{o}-1", "objectiveId": o, "setId": f"S-{o}", "name": "Trial", "plannedDate": T + 9, "baselineDate": T + 9, "status": "active", "actualDate": None} for o in ("O1", "O2")],
         "stageGateEdges": [], "objectiveState": [], "planVersions": [], "tasks": [], "issues": [], "etbTrees": {"O1": {"trees": [], "activeTid": "t1"}},
         "boards": [{"id": "BR1", "objectiveId": "O1", "name": "Work", "columns": [{"id": "c1", "name": "To do"}, {"id": "c2", "name": "Done"}], "tiles": [{"id": "T1", "name": "Cut foil", "col": "c1"}]}]}
    return d


def orders():
    def step(i, done, **more):
        return dict({"id": i, "name": i, "team": "tech", "done": done, "approver": None}, **more)
    return {"orders": {"o1": {"id": "o1", "ref": "PO-1", "no": 1, "customer": "Ridgeline", "salesObjectiveId": "B1", "deliveringObjectiveId": "O2", "agreement": {"answer": "agree", "approval": {"state": "waiting"}},
                              "steps": [step("agree", "answer", approver={"kind": "lead"}), step("build", "manual", doneOn=None)], "history": []}},
            "processes": {"built": {"id": "built", "name": "Built to order", "steps": [step("agree", "answer")]}}, "tracking": {}, "numbering": {}}


DOCS = {"portfolio": plan, "EXEC-DIV-FC": division, "orders": orders, "BIZ-DIV-BD": lambda: {"keyResults": [], "kpis": [], "objectiveState": []}, "SPEC-DIV-FC": lambda: {"modelSpec": {"MD1": {"notes": ""}}, "kpis": [], "keyResults": []}}


def rec(l, i, k="id"):
    return next(x for x in l if x[k] == i)


def broke(name, fn, who, world=None):
    """The rules one change to a document breaks, for one person."""
    w = {n: f() for n, f in DOCS.items()}
    if world:
        world(w)
    old = w[name]
    new = J(old)
    fn(new)
    got = R.check(name, old, new, person(who) if who else None, lambda n: w.get(n), T, PEOPLE)
    return sorted((g["rule"], g["obj"]) for g in got)


ALL = (CTO, CEO, LEAD, OWN, ENG, SAM)


def rule(msg, name, fn, want, may, world=None):
    """`may` get by; everyone else breaks `want`."""
    for e in ALL:
        eq(broke(name, fn, e, world), [] if e in may else [want], f"{msg}: {e.split('@')[0]} {'may' if e in may else 'may not'}")


# ================================================================ the rules, one by one
EL = "EXEC-DIV-FC"
TOP, OWNERS = (CTO, CEO), (CTO, CEO, LEAD, OWN)
eq(broke(EL, lambda d: rec(d["keyResults"], "KR-O1-2").update(progress=50), None), [("signin", "")], "no sign-in: any change")
eq(broke(EL, lambda d: None, None), [], "but nothing changed is no change")
eq(broke(EL, lambda d: d.update(risks=[], tasks=None), None), [], "nor is a list a page fills in where there was none")
rule("the plan: an objective reworded", "portfolio", lambda d: rec(d["objectives"], "O1").update(statement="Run it"), ("plan", "O1"), TOP)
rule("a milestone moved", "portfolio", lambda d: d["milestones"][0].update(plannedDate=T + 5), ("plan", ""), TOP)
rule("an objective added", "portfolio", lambda d: d["objectives"].append({"id": "O9", "statement": "New", "divisionId": "DIV-FC"}), ("plan", "O9"), TOP)
rule("a goal made tentative", "portfolio", lambda d: d.update(commitState=[{"kind": "objective", "itemId": "O2", "status": "tentative"}]), ("plan", ""), TOP)
rule("a plan locked by hand", "portfolio", lambda d: d["planLockLog"].append({"id": "L9", "objectiveId": "O2", "act": "locked", "day": T}), ("plan", ""), TOP)
rule("a product KPI's reading (Product spec)", "portfolio", lambda d: d["kpiUpdates"].append({"id": "PU1", "kpiId": "PK1", "value": 88}), None, ALL)
rule("what a model is made of (Product spec)", "portfolio", lambda d: d["composition"].append({"id": "C1", "parent": "MD1", "child": "X"}), None, ALL)
rule("a locked plan's end moved (a revision)", "portfolio", lambda d: rec(d["objectives"], "O1").update(plannedEnd=T + 60), ("lock", "O1"), OWNERS)
rule("an open plan's end moved (a revision)", "portfolio", lambda d: rec(d["objectives"], "O2").update(plannedEnd=T + 60), None, ALL)
rule("an objective put under another", "portfolio", lambda d: rec(d["objectives"], "O1").update(parent={"objectiveId": "B1", "krId": "x"}), ("parent", "O1"), TOP)
rule("the same, once Settings allows its owners", "portfolio", lambda d: rec(d["objectives"], "O1").update(parent={"objectiveId": "B1", "krId": "x"}), ("parent", "O1"), OWNERS, lambda w: w["portfolio"].update(okrLinks={"owners": True}))


def under(w):
    rec(w["portfolio"]["objectives"], "O1")["parent"] = {"objectiveId": "GONE", "krId": "x"}


rule("a link to an objective that is gone, dropped by the page", "portfolio", lambda d: rec(d["objectives"], "O1").pop("parent"), None, ALL, under)
rule("a check-in on a locked plan", EL, lambda d: rec(d["keyResults"], "KR-O1-2").update(progress=80), None, ALL)
rule("a reading on a locked plan", EL, lambda d: d["kpiUpdates"].append({"id": "U2", "kpiId": "K-O1-1", "value": 1.4}), None, ALL)
rule("a gate passed on a locked plan", EL, lambda d: rec(d["stageGates"], "G-O1-1").update(actualDate=T, status="done", completionMethod="auto"), None, ALL)
rule("the Kanban, a task and the RAID log on a locked plan", EL, lambda d: (d["boards"][0]["tiles"][0].update(col="c2"), d["tasks"].append({"id": "TK", "objectiveId": "O1"}), d["issues"].append({"iid": "i1", "objectiveId": "O1", "title": "x"})), None, ALL)
rule("a locked plan's target", EL, lambda d: rec(d["kpis"], "K-O1-1").update(target=1.2), ("lock", "O1"), OWNERS)
rule("a locked plan's key result deleted", EL, lambda d: d.update(keyResults=[r for r in d["keyResults"] if r["id"] != "KR-O1-2"]), ("lock", "O1"), OWNERS)
rule("a locked plan's gate moved", EL, lambda d: rec(d["stageGates"], "G-O1-1").update(plannedDate=T + 30), ("lock", "O1"), OWNERS)
rule("a gate added to a locked plan", EL, lambda d: d["stageGates"].append({"id": "G9", "objectiveId": "O1", "setId": "S-O1", "name": "More"}), ("lock", "O1"), OWNERS)
rule("a gate an order added to it", EL, lambda d: d["stageGates"].append({"id": "G9", "objectiveId": "O1", "setId": "S-O1", "name": "More", "orderId": "o1"}), None, ALL)
rule("the version its lock writes by itself", EL, lambda d: d["planVersions"].append({"id": "PV1", "objectiveId": "O1", "v": 1, "kind": "lock"}), None, ALL)
rule("a revision's version", EL, lambda d: d["planVersions"].append({"id": "PV1", "objectiveId": "O1", "v": 2, "kind": "okr"}), ("lock", "O1"), OWNERS)
rule("an open plan's target", EL, lambda d: rec(d["kpis"], "K-O2-1").update(target=1.2), None, ALL)
rule("a gate no workstream holds, put in the first by the page", EL, lambda d: rec(d["stageGates"], "G-O1-1").update(setId="S-O1"), None, ALL, lambda w: rec(w[EL]["stageGates"], "G-O1-1").pop("setId"))
rule("ending an objective", EL, lambda d: d["objectiveState"].append({"objectiveId": "O1", "status": "achieved", "endedDay": T}), ("end", "O1"), OWNERS)


def ended(w):
    w[EL]["objectiveState"] = [{"objectiveId": "O1", "status": "achieved", "endedDay": T - 3}]


rule("reopening it", EL, lambda d: d.update(objectiveState=[]), ("end", "O1"), OWNERS, ended)
rule("continuing one into the next quarter", EL, lambda d: d["objectiveState"].append({"objectiveId": "O1", "status": "continued", "to": "O9", "endedDay": T}), ("plan", "O1"), TOP)
rule("a change on an ended one", EL, lambda d: rec(d["keyResults"], "KR-O1-2").update(progress=90), ("ended", "O1"), OWNERS, ended)   # whoever may reopen it may have, offline
rule("which logic tree is open on it", EL, lambda d: d["etbTrees"]["O1"].update(activeTid="t2"), None, ALL, ended)
rule("a KPI that reads other work", EL, lambda d: rec(d["kpis"], "K-O2-2").update(name="Days late"), ("pull", "O2"), (CTO, CEO, LEAD))
rule("what one reads now, kept by the page", EL, lambda d: rec(d["kpis"], "K-O2-2").update(final={"v": 3}), None, ALL)
eq(broke(EL, lambda d: rec(d["kpis"], "K-O2-3").update(name="On time"), OWN), [("pull", "O2")], "one that reads orders: not just anyone")
PEOPLE.append({"email": "Erin@C.com", "orgRole": "ic"})          # however her address is written in the Hub
eq(broke(EL, lambda d: rec(d["kpis"], "K-O2-3").update(name="On time"), "erin@c.com"), [], "but its objective's owner, when the objective delivers orders")
eq(broke(EL, lambda d: rec(d["kpis"], "K-O2-2").update(name="Days late"), "erin@c.com"), [("pull", "O2")], "who may not change one that reads other work")
PEOPLE.pop()


# ---- what follows the Analysis Portal (December 23): O1's plan is locked, O2's is open and Erin's
def follows(w):
    for o in ("O1", "O2"):
        w[EL].setdefault("portal", {})[o] = {"on": True, "mode": "best", "people": [OWN], "build": [{"f": "membrane", "v": ["HP6"]}], "left": {}, "pin": ""}
        rec(w[EL]["kpis"], f"K-{o}-1")["follow"] = {"a": "polcurve", "key": "OCV", "cond": {"T_C": 80}, "way": "", "n": 3, "of": "new"}
    w["analysis"] = {"schema": 2, "runs": [{"sample_name": "s1", "by": ["Priya@C.com"]}, {"sample_name": "s2", "by": [OWN], "claims": [{"e": SAM, "at": "x"}]}, {"sample_name": "s1", "by": []}]}


def follow(o, **x):
    return lambda d: rec(d["kpis"], f"K-{o}-1")["follow"].update(x)


def rl(o, **x):
    return lambda d: d["portal"][o].update(x)


LEADS = (CTO, CEO, LEAD)
rule("an objective's first rule, in a document with none", EL, lambda d: d.update(portal={"O2": {"on": True}}), ("portal", "O2"), LEADS)
rule("the same, on a locked plan", EL, lambda d: d.update(portal={"O1": {"on": True}}), ("lock", "O1"), OWNERS)
rule("a list of rules a page fills in where there was none", EL, lambda d: d.update(portal={}), None, ALL)
for what, fn in (("the toggle", {"mode": "stat"}), ("whose samples count", {"people": []}), ("the cell build asked for", {"build": []}), ("stopped", {"on": False})):
    rule("what follows the portal, " + what, EL, rl("O2", **fn), ("portal", "O2"), LEADS, follows)
    rule("the same on a locked plan", EL, rl("O1", **fn), ("lock", "O1"), OWNERS, follows)
for what, x in (("its value", {"key": "HFR"}), ("its conditions", {"cond": {"T_C": 90}}), ("a statistic of its own", {"way": "stat"}), ("over every sample", {"of": "all"})):
    rule("how a KPI reads the portal, " + what, EL, follow("O2", **x), ("portal", "O2"), LEADS, follows)
    rule("the same on a locked plan", EL, follow("O1", **x), ("lock", "O1"), OWNERS, follows)
for o, may in (("O1", OWNERS), ("O2", LEADS)):
    rule(f"samples picked by hand, {'a locked' if o == 'O1' else 'an open'} plan", EL, follow(o, of="pick", picks=["s1"], pickedBy=OWN, pickedAt=T), ("portal", o), may, follows)
    rule("one pinned", EL, rl(o, pin="s1"), ("portal", o), may, follows)
    rule("one left out: whoever analyzed it too", EL, lambda d: d["portal"][o]["left"].update(s1={"why": "leak", "by": ENG, "at": T}), ("portal", o), may + (ENG,), follows)
    rule("or claimed it", EL, lambda d: d["portal"][o]["left"].update(s2={"why": "leak"}), ("portal", o), tuple(dict.fromkeys(may + (SAM, OWN))), follows)
    rule("counted again", EL, lambda d: d["portal"][o]["left"].pop("s1"), ("portal", o), may + (ENG,), lambda w: (follows(w), w[EL]["portal"][o]["left"].update(s1={"why": "leak"})))
    rule("two at once, one of them someone else's", EL, lambda d: d["portal"][o]["left"].update(s1={"why": "a"}, s2={"why": "b"}), ("portal", o), may, follows)
    rule("the first one, where a rule had no list of them", EL, lambda d: d["portal"][o].update(left={"s1": {"why": "a"}}), ("portal", o), may + (ENG,), lambda w: (follows(w), w[EL]["portal"][o].pop("left")))
    rule("what the portal's samples read, put in or taken out by a page", EL, lambda d: d["kpiUpdates"].append({"id": "UPD-PORT-x", "kpiId": f"K-{o}-1", "value": 1.2, "src": {"follow": 1}}), None, ALL, follows)
    rule("the type its reading gives a KPI", EL, lambda d: rec(d["kpis"], f"K-{o}-1").update(targetType="statistical", statistic="max", readCount=3), None, ALL, follows)
    # O1's plan is locked, so only its owner and leads add a KPI there at all; O2's is anyone's who may edit, but for one that follows
    rule("a KPI typed by hand, added beside one that follows", EL, lambda d: d["kpis"].append({"id": "K-new", "objectiveId": o, "hostType": "keyResult", "hostId": f"KR-{o}-1", "name": "Typed"}), ("lock", o), may if o == "O1" else ALL, follows)
    rule("one that follows, added", EL, lambda d: d["kpis"].append({"id": "K-new", "objectiveId": o, "hostType": "keyResult", "hostId": f"KR-{o}-1", "name": "Read", "follow": {"a": "eis", "key": "HFR"}}),
         ("lock" if o == "O1" else "portal", o), may, follows)
eq(broke(EL, lambda d: (rec(d["keyResults"], "KR-O1-1").update(statement="Reworded"), d["kpiUpdates"].append({"id": "u-new", "kpiId": "K-O1-1", "value": 3, "timestamp": 1})), ENG, follows), [("lock", "O1")],
   "a locked plan reworded in the same save as a reading posted: the plan is told of, and the reading is anyone's")
# how a KPI reads the portal, and what an objective takes from it, as a version keeps them (rdcore.js planReads, planPortal): the same plan or not
reads = lambda **f: R._reads({"follow": f})   # noqa: E731
eq([reads(a="x"), reads(a="x", n=None), reads(a="x", n="3"), reads(a="x", n=0), reads(a="x", n=-2), reads(a="x", of="new", stat="average", step="best", cond=None)], [reads(a="x", n=3)] * 6, "with nothing said, a statistic is the average of the newest 3 at the best step")
eq([reads(a="x", n=x) == reads(a="x") for x in (2, 4, "5", 1)], [False] * 4, "another number of samples is another plan")
eq((reads(), R._reads({}), R._reads({"follow": None}), R._reads({"follow": []})), (None,) * 4, "one that follows nothing has none")
eq((reads(a="x", of="all") == reads(a="x"), reads(a="x", of="pick", picks=["s1"]) == reads(a="x")), (False, True), "every sample is another way to read them; which ones were picked by hand isn't")
asks = lambda b, on=True: R._portal_of({"portal": {"O1": {"on": on, "mode": "best", "people": [" Toru@C.com"], "build": b}}}, "O1")   # noqa: E731
eq([asks(b)["build"] for b in ([{"f": "loading", "lo": 0.1, "hi": None}], [{"f": "loading", "lo": None, "hi": 0.3}], [{"f": "membrane", "v": ["HP6"]}])], [[{"f": "loading", "lo": 0.1, "hi": None}], [{"f": "loading", "lo": None, "hi": 0.3}], [{"f": "membrane", "v": ["HP6"]}]],
   "a condition on the cell build with one bound, or a value picked, asks something")
eq([asks(b)["build"] for b in ([{"f": "loading", "lo": None, "hi": None}], [{"f": "membrane", "v": []}], ["x", None], None)], [[]] * 4, "one still empty asks nothing")
eq((asks([], False), R._portal_of({}, "O1"), R._portal_of({"portal": {"O1": {"on": True, "mode": "?"}}}, "O1")), (None, None, {"mode": "best", "people": [], "build": []}), "stopped or never set, nothing; a toggle it doesn't know is the best of each")
eq(broke(EL, lambda d: d["portal"]["O2"]["left"].update(s9={"why": "?"}), ENG, follows), [("portal", "O2")], "one left out that the list doesn't have: nobody's")
eq(broke(EL, lambda d: d["portal"]["O2"]["left"].update(s9={"why": "?"}), ENG, lambda w: (follows(w), w.pop("analysis"))), [], "with no list read here: the pages have said who may")
rule("a stage-gate whose targets read their own samples", EL, lambda d: rec(d["stageGates"], "G-O2-1").update(ownSamples=True), ("portal", "O2"), LEADS)
rule("the same on a locked plan", EL, lambda d: rec(d["stageGates"], "G-O1-1").update(ownSamples=True), ("lock", "O1"), OWNERS)
rule("a KPI that follows it from the start", EL, lambda d: d["kpis"].append({"id": "K9", "objectiveId": "O2", "hostType": "keyResult", "hostId": "KR-O2-1", "follow": {"a": "eis", "key": "HFR"}}), ("portal", "O2"), LEADS, follows)
rule("a gate the samples passed", EL, lambda d: rec(d["stageGates"], "G-O1-1").update(actualDate=T, completionMethod="auto", passedBy=["s1"]), None, ALL, follows)
eq(R.may_be("portal", "O2", EL, lambda n: {"portfolio": plan()}.get(n), PEOPLE, {}, {}), [CTO, CEO, LEAD], "a refusal names who can")
eq([broke(EL, fn, ENG, follows) for fn in (follow("O1", stat="average"), follow("O1", n="3"), follow("O1", step="best"), lambda d: d["portal"]["O1"].update(people=[OWN.upper()]))], [[("portal", "O1")]] * 4, "the same thing said another way is no change of plan, but it is still the rule's")

rule("how its orders are tracked", "orders", lambda d: d["tracking"].update(O1={"start": "po"}), ("track", "O1"), OWNERS)
rule("an order added, and a step done", "orders", lambda d: (d["orders"].update(o2={"id": "o2", "ref": "PO-2", "steps": []}), rec(d["orders"]["o1"]["steps"], "build").update(doneOn=T)), None, ALL)
rule("an order deleted", "orders", lambda d: d["orders"].pop("o1"), ("order", "o1"), TOP)
rule("an order renumbered", "orders", lambda d: d["orders"]["o1"].update(ref="PO-9"), ("order", "o1"), TOP)
rule("an order given its first number", "orders", lambda d: d["orders"]["o1"].update(ref="PO-9"), None, ALL, lambda w: w["orders"]["orders"]["o1"].pop("ref"))
rule("numbering by customer begun, with no order to renumber", "orders", lambda d: d.update(numbering={"customers": {"acme": {"name": "Acme", "seq": 1000}}, "perCustomer": {"at": 1}}), ("order", ""), TOP)
rule("older orders' units named", "orders", lambda d: d["numbering"].update(snOlder={"at": 1}), ("order", ""), TOP, lambda w: w["orders"].update(numbering={"customers": {}}))
rule("a customer's count and code, as its orders are added", "orders", lambda d: d.update(numbering={"customers": {"acme": {"name": "Acme", "code": "AC", "sn": 4}}, "types": {"ccm": "C"}}), None, ALL)
rule("a finished order corrected", "orders", lambda d: d.update(corrections={"c1": {"why": "typo"}}), ("order", ""), TOP)
rule("an order process", "orders", lambda d: d["processes"]["built"]["steps"][0].update(name="Answer"), ("process", ""), (CTO, CEO, SAM))
rule("a process step's field a page fills in", "orders", lambda d: d["processes"]["built"]["steps"][0].update(due={"n": 2}), None, ALL)
rule("an order approved: its delivering division's lead", "orders", lambda d: d["orders"]["o1"]["agreement"]["approval"].update(state="approved", by=LEAD), ("approve", "o1"), (LEAD,))
rule("a step done on an order approved before", "orders", lambda d: rec(d["orders"]["o1"]["steps"], "build").update(doneOn=T), None, ALL, lambda w: w["orders"]["orders"]["o1"]["agreement"]["approval"].update(state="approved", by=LEAD))
rule("the answer sent back", "orders", lambda d: d["orders"]["o1"].update(sentBack={"note": "Too soon"}), ("approve", "o1"), (LEAD,))
rule("a product's specification", "SPEC-DIV-FC", lambda d: d["modelSpec"]["MD1"].update(notes="x"), None, ALL)
rule("the old Gantt view", "gantt-view", lambda d: d.update(x=1), ("plan", ""), TOP, lambda w: w.update({"gantt-view": {}}))
got = R.check(EL, division(), dict(division(), objectiveState=[{"objectiveId": "O1", "status": "achieved"}]), person(ENG), lambda n: {"portfolio": plan()}.get(n), T, PEOPLE)
eq((got[0]["who"], got[0]["paths"]), ([CTO, CEO, LEAD, OWN], [["objectiveState", {"k": "objectiveId", "v": "O1"}]]), "a refusal says who can, and what it was about")
eq(broke("orders", lambda d: d["orders"]["o1"]["agreement"]["approval"].update(state="approved"), LEAD, lambda w: rec(w["orders"]["orders"]["o1"]["steps"], "agree").update(approver={"kind": "person", "email": "Maya@c.com"})), [("approve", "o1")], "a named approver alone, by name")
two = R.check(EL, division(), (lambda d: (rec(d["kpis"], "K-O1-1").update(target=9), rec(d["keyResults"], "KR-O2-1").update(statement="Mine"), d)[2])(division()), person(ENG), lambda n: {"portfolio": plan()}.get(n), T, PEOPLE)
eq([[p[1]["v"] for p in g["paths"]] for g in two], [["K-O1-1"]], "of two changes in a save, only the one that breaks a rule is named")

# ================================================================ the broker: bins, people, a sign-in
BINS, FAIL, PUTS = {}, {"get": set(), "put": set()}, []


READS = []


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
H = {"Authorization": "Bearer " + TOKEN}
c = TestClient(broker.app)
TMP = tempfile.mkdtemp(prefix="activity-")
BIN = {"portfolio": "bin-PORTFOLIO", EL: "bin-EXEC_DIV_FC", "orders": "bin-ORDERS", "BIZ-DIV-BD": "bin-BIZ_DIV_BD", "SPEC-DIV-FC": "bin-SPEC_DIV_FC"}


def world(kept=True, signin=True):
    """The documents as saved, a cold broker, and an empty history (kept: with somewhere to keep it)."""
    BINS.clear()
    FAIL["get"].clear()
    FAIL["put"].clear()
    del PUTS[:]
    for n, b in BIN.items():
        BINS[b] = {"version": 1, "updatedAt": 1.0, "doc": DOCS[n]()}
    BINS["users-bin"] = {"users": J(PEOPLE)}
    bp._CACHE.clear()
    auth.USERS._users = None
    A._BROKEN["why"] = None
    os.environ.pop("ACTIVITY_DB", None)
    if kept:
        os.environ["ACTIVITY_DB"] = tempfile.mktemp(dir=TMP, suffix=".db")
    os.environ.pop("HUB_SESSION_SECRET", None)
    if signin:
        os.environ["HUB_SESSION_SECRET"] = SECRET


def token(email, ago=0, lasts=3_600_000):
    now = int(time.time() * 1000)
    return hs.sign(email, now - ago, now - ago + lasts, SECRET)


def put(name, fn, who=None, sign=1, tok=None, day=T, **more):
    """A page's save: what is stored, changed by fn, as this person."""
    w = bp._load_raw(name)
    doc = J(w["doc"])
    fn(doc)
    body = dict({"doc": doc, "client": "calm-2", "app": "exec", "day": day}, **more)
    if sign:
        body["sign"] = 1
    h = dict(H, **{"If-Match": str(w["version"])})
    if who or tok is not None:
        h["X-Hub-Session"] = token(who) if tok is None else tok
    return c.put("/state/" + name, json=body, headers=h)


def ask(path, who=None, **kw):
    return c.get(path, headers=dict(H, **({"X-Hub-Session": token(who)} if who else {})), **kw)


def turn(on, who=CTO):
    return c.post("/activity/rules", json={"on": on}, headers=dict(H, **{"X-Hub-Session": token(who)}))


def prog(v):
    return lambda d: rec(d["keyResults"], "KR-O1-2").update(progress=v)


def prog2(v):
    return lambda d: rec(d["keyResults"], "KR-O2-2").update(progress=v)


END = lambda d: d["objectiveState"].append({"objectiveId": "O1", "status": "achieved", "endedDay": T})      # noqa: E731

# ================================================================ on trial: everything saves, and is written down
world()
r = put(EL, prog(50), OWN)
eq((r.status_code, r.json()["rules"], r.json()["signed"], r.json()["version"]), (200, "trial", True, 2), "a save as someone: in, and said to be on trial and signed")
r = put(EL, END, ENG)
eq((r.status_code, len(BINS[BIN[EL]]["doc"]["objectiveState"])), (200, 1), "on trial a change that breaks a rule is saved all the same")
r = put(EL, lambda d: d.update(objectiveState=[]), None, sign=0)
eq((r.status_code, r.json()["signed"]), (200, False), "and so is a page's from before, which sends no sign-in")
r = put(EL, prog(60), None, tok="v1.nonsense.x")
eq((r.status_code, r.json()["signed"]), (200, False), "a sign-in that isn't one counts as none")
r = put(EL, prog(61), "gone@c.com")
eq(r.json()["signed"], False, "nor does a disabled person's")
r = put(EL, prog(62), "moved@c.com")
eq(r.json()["signed"], False, "nor one from before their PIN was reset")
r = put(EL, prog(63), None, tok=token(OWN, ago=7_200_000))
eq(r.json()["signed"], False, "nor one that has ended")
saves, more = S.every()
eq([(s["who"] if "who" in s else s["by"], s["app"], s["doc"], s["version"], s["kind"]) for s in saves][-2:], [(ENG, "exec", EL, 3, "save"), (OWN, "exec", EL, 2, "save")], "each is kept: who, which app, which document and its version")
eq([[w["rule"] for w in s["would"] or []] for s in saves][::-1], [[], ["end"], ["signin"], ["signin"], ["signin"], ["signin"], ["signin"]], "with the rule it would have broken")
eq(saves[-2]["would"][0]["who"], [CTO, CEO, LEAD, OWN], "and who could have made it")
p = saves[-1]["parts"]
eq((len(p), p[0]["ref"], [k["progress"] for k in p[0]["a"]["keyResults"] if "progress" in k], [k["progress"] for k in p[0]["b"]["keyResults"] if "progress" in k]), (1, "O1", [40], [50]), "and what it changed, before and after")
eq([k["id"] for k in p[0]["a"]["keyResults"]], ["KR-O1-1", "KR-O1-2"], "with the objective's other key results, by which it is told as KR2")
ok("KR-O2-1" not in json.dumps(p) and "stageGates" not in json.dumps(p), "and nothing else of the document")
n = len(S.every()[0])
r = put(EL, lambda d: None, OWN)
eq((r.status_code, len(S.every()[0])), (200, n), "a save that changes nothing leaves no trace")
r = put(EL, lambda d: d.update(risks=[]), OWN)
eq(len(S.every()[0]), n, "nor one that fills in an empty list")
r = put(EL, prog(64), OWN, back=1)
eq(S.of("O1")[0][0]["note"], {"back": 1}, "a change put back from the history is kept as one")
r = put(EL, prog(65), OWN, app="nonsense")
eq(S.of("O1")[0][0]["app"], "", "an app nobody knows isn't written down")
r = c.put("/state/" + EL, json={"doc": {}, "client": "calm-2"}, headers=dict(H, **{"If-Match": "e0"}))
eq((r.status_code, len(S.every()[0])), (412, n + 2), "a save someone else beat is refused as before, and leaves no trace")

# ================================================================ who sees what (W-4 B)
world()
put(EL, prog(50), OWN)
put("portfolio", lambda d: d["milestones"][0].update(plannedDate=T + 5), CTO, app="plan")
put("orders", lambda d: rec(d["orders"]["o1"]["steps"], "build").update(doneOn=T), ENG)
put("orders", lambda d: d["processes"]["built"].update(name="Made to order"), SAM)
put("SPEC-DIV-FC", lambda d: d["modelSpec"]["MD1"].update(notes="Rev B"), ENG, app="spec")


def sees(path, people):
    got = {e: ask(path, e).status_code for e in ALL}
    want = {e: 200 if e in people else 403 for e in ALL}
    eq(got, want, "GET " + path + " is for " + ", ".join(e.split("@")[0] for e in ALL if e in people))


sees("/activity/of?ref=O1", (CTO, CEO, LEAD, OWN))
sees("/activity/of?ref=o1", (CTO, CEO, LEAD, SAM))
sees("/activity/of?ref=M1", (CTO, CEO, LEAD))
sees("/activity/of?ref=MD1", (CTO, CEO, LEAD))
sees("/activity/of?ref=", (CTO, CEO))
sees("/activity/of?ref=NOPE", (CTO, CEO))
sees("/activity", (CTO, CEO))
sees("/activity/rules", (CTO, CEO))
eq(ask("/activity/of?ref=O1").json(), {"ok": False, "reason": "ended", "message": "Sign in to the Hub again."}, "nobody signed in: 401, which a page can word")
eq(ask("/activity/of?ref=O1").status_code, 401, "…")
eq(c.get("/activity/of?ref=O1", headers={"X-Hub-Session": token(CTO)}).status_code, 401, "and the broker's own token is asked for first")
j = ask("/activity/of?ref=O2", LEAD).json()
eq(([(s["doc"], s["by"]) for s in j["saves"]], j["more"]), ([("orders", ENG)], False), "an order's change is in the history of the objective that delivers it")
eq([(s["doc"], s["by"]) for s in ask("/activity/of?ref=B1", SAM).json()["saves"]], [("orders", ENG)], "and of the one that takes it")
eq(len(ask("/activity/of?ref=o1", CTO).json()["saves"]), 1, "once in the order's own")
ok("would" not in j["saves"][0], "what a rule would have stopped isn't told there")
j = ask("/activity", CTO).json()
eq([(s["doc"], [p["ref"] for p in s["parts"]]) for s in j["saves"]], [("SPEC-DIV-FC", ["MD1"]), ("orders", [""]), ("orders", ["o1"]), ("portfolio", ["M1"]), (EL, ["O1"])], "the full list has each change once")
eq(j["people"], sorted([OWN, CTO, ENG, SAM]), "and everyone in it")
eq([s["doc"] for s in ask("/activity?by=" + ENG, CTO).json()["saves"]], ["SPEC-DIV-FC", "orders"], "by person")
eq([s["doc"] for s in ask("/activity?where=DIV-FC", CTO).json()["saves"]], ["SPEC-DIV-FC", EL], "by division, its documents together")
eq([s["doc"] for s in ask("/activity?where=orders", CTO).json()["saves"]], ["orders", "orders"], "or by document")
eq(ask("/activity?since=" + str(int(time.time() * 1000) + 5000), CTO).json()["saves"], [], "since a moment")
eq(ask("/activity/last?refs=O1,O2,o1,M1,NOPE", CTO).json()["last"].keys(), {"O1", "O2", "o1", "M1"}, "who changed each last")
eq(ask("/activity/last?refs=O1,O2,o1,M1", OWN).json()["last"].keys(), {"O1"}, "of those this person sees the history of")
eq(ask("/activity/last?refs=O1", OWN).json()["last"]["O1"][1], OWN, "by email")
put(EL, prog(51), None, sign=0)
eq(ask("/activity/last?refs=O1", OWN).json()["last"]["O1"][1], OWN, "a save with no name doesn't take the line")
eq(len(ask("/activity/of?ref=O1", OWN).json()["saves"]), 2, "but is in the list")
eq(ask("/activity?by=", CTO).json()["saves"][0]["by"], "", "which finds those too")
for i in range(12):
    put(EL, prog(i), OWN)
j = ask("/activity/of?ref=O1&limit=5", OWN).json()
k = ask(f"/activity/of?ref=O1&limit=5&before={j['saves'][-1]['id']}", OWN).json()
eq((len(j["saves"]), j["more"], len(k["saves"]), j["saves"][-1]["id"] > k["saves"][0]["id"]), (5, True, 5, True), "a page at a time, newest first")
put(EL, lambda d: (rec(d["kpis"], "K-O1-1").update(target=1.4), d["kpiUpdates"].append({"id": "U7", "kpiId": "K-O1-1", "value": 1.41})), OWN)
put(EL, lambda d: rec(d["stageGates"], "G-O1-1").update(name="First trial"), OWN)
eq([len(ask("/activity/of?ref=O1&item=" + i, OWN).json()["saves"]) for i in ("KR-O1-1", "G-O1-1", "KR-O1-2", "NOPE")], [1, 1, 14, 0], "of one item: a key result with its targets and readings, a stage-gate")
S.ANSWER_MAX, was = 900, S.ANSWER_MAX
j = ask("/activity/of?ref=O1", OWN).json()
ok(1 <= len(j["saves"]) < 5 and j["more"], "an answer holds only so much text: the rest is the next page")
S.ANSWER_MAX = was

# ================================================================ the rules on
world()
eq(ask("/activity/rules", CTO).json(), {"ok": True, "on": False, "at": None, "by": "", "began": None, "checked": 0, "stopped": 0, "unchecked": 0, "signin": True}, "on trial since the start, nothing kept yet")
put(EL, END, ENG)
put(EL, lambda d: d.update(objectiveState=[]), CTO)
j = ask("/activity/rules", CEO).json()
eq((j["on"], j["checked"], j["stopped"], j["began"] is not None), (False, 2, 1, True), "it counts what was checked, and what would have been stopped")
eq([[w["rule"] for w in s["would"]] for s in ask("/activity?would=1", CTO).json()["saves"]], [["end"]], "which can be listed")
eq([turn(True, e).status_code for e in (LEAD, OWN, ENG)], [403, 403, 403], "only the CTO and the CEO turn them on")
eq(c.post("/activity/rules", json={"on": "yes"}, headers=dict(H, **{"X-Hub-Session": token(CTO)})).status_code, 400, "with a yes or a no")
j = turn(True).json()
eq((j["on"], j["by"], j["checked"], j["stopped"]), (True, CTO, 0, 0), "on: by whom, and counting from here")
eq(ask("/who", ENG).json(), {"ok": True, "rules": "on", "signed": True, "ended": False, "email": ENG, "history": True, "signin": True}, "a page asks how things are")
eq((ask("/who").json()["signed"], ask("/who").json()["ended"]), (False, False), "with nobody signed in")
v = bp._load_raw(EL)["version"]
r = put(EL, lambda d: (END(d), prog(77)(d)), ENG)
d = r.json()["detail"]
eq((r.status_code, d["reason"], [(x["rule"], x["obj"], x["who"]) for x in d["refused"]], d["you"]), (403, "rule", [("end", "O1", [CTO, CEO, LEAD, OWN])], {"orgRole": "ic", "leadDivisions": []}), "a change that breaks a rule: refused, saying which, who can, and what this person is now")
eq((bp._load_raw(EL)["version"], rec(BINS[BIN[EL]]["doc"]["keyResults"], "KR-O1-2")["progress"]), (v, 40), "and nothing of that save went in")
eq(put(EL, prog(77), ENG).status_code, 200, "the rest, on its own, does")
r = put(EL, prog(78), None)
eq((r.status_code, r.json()["detail"]["reason"]), (401, "signin"), "no sign-in: asked for one")
r = put(EL, prog(78), None, sign=0)
eq((r.status_code, r.json()["detail"]["code"] if "code" in r.json()["detail"] else "reload" in json.dumps(r.json()).lower()), (426, True), "a page from before, which can't ask: told to reload")
r = put(EL, prog(78), "gone@c.com")
eq(r.status_code, 401, "a disabled person's page saves nothing more")
eq(put(EL, END, OWN).status_code, 200, "whoever may, may")
kinds = [(s["kind"], s["by"]) for s in S.every(would=True)[0]]
eq(kinds, [("refused", ENG), ("save", ENG)], "a refusal is kept too")
eq([s["kind"] for s in ask("/activity/of?ref=O1", CTO).json()["saves"]].count("refused"), 0, "but isn't in the history: it changed nothing")
ref = S.every(would=True)[0][0]
eq([sorted(p["b"]) for p in ref["parts"]], [["objectiveState"]], "and holds only what was refused")
eq((ask("/activity/rules", CTO).json()["checked"], ask("/activity/rules", CTO).json()["stopped"]), (3, 1), "counted since they were turned on")
# the users bin away: an earlier read of it does, for a day; one that never was read doesn't
FAIL["get"].add("users-bin")
auth.USERS._at -= 6 * 60 * 1000
n = len(READS)
eq([put(EL, prog2(x), ENG).status_code for x in (70, 71, 72)], [200] * 3, "the users can't be read again now: the copy from before does")
eq(len(READS) - n, 1, "and the bin isn't asked again for a minute")
auth.USERS._at -= 25 * 3600 * 1000
eq(put(EL, prog2(73), ENG).status_code, 503, "not one older than a day")
auth.USERS._users = None
r = put(EL, prog2(79), ENG)
eq((r.status_code, r.json()["detail"]["reason"]), (503, "unchecked"), "when it can't be known who someone is, the page is told to try again")
eq(ask("/who", ENG).status_code, 503, "and so is one that asks")
FAIL["get"].clear()
bp._CACHE.pop("portfolio")
FAIL["get"].add("bin-PORTFOLIO")
r = put(EL, prog2(79), ENG)
eq((r.status_code, r.json()["detail"]["reason"]), (503, "unchecked"), "the same when the plan can't be read")
FAIL["get"].clear()
eq(put(EL, prog2(79), ENG).status_code, 200, "and it goes in once it can")
j = turn(False, CEO).json()
eq((j["on"], j["by"]), (False, CEO), "back on trial, by either of them")
eq(put(EL, lambda d: d.update(objectiveState=[]), ENG).status_code, 200, "and everything saves again")
eq([s["note"] for s in ask("/activity?where=people", CTO).json()["saves"]], [{"on": False}, {"on": True}], "both are in the full list")
turn(True)
turn(True)
eq(len(ask("/activity?where=people", CTO).json()["saves"]), 3, "turning on what is on already changes nothing")
r = put(EL, prog2(80), ENG, day=T + 40)
eq(r.status_code, 200, "a page whose clock is far off is judged by the broker's day")
eq(put(EL, lambda d: rec(d["kpis"], "K-O1-1").update(target=1.1), ENG, day=T - 400).status_code, 403, "so one set back to before the lock doesn't get past it")
world()
turn(True)
eq(put("portfolio", lambda d: rec(d["objectives"], "O2").update(plannedEnd=T + 90), ENG, app="exec").status_code, 200, "Execution's revision of an open plan writes its end in the plan")
r = put("portfolio", lambda d: (rec(d["objectives"], "O2").update(statement="Mine"), d["kpiUpdates"].append({"id": "PU", "kpiId": "PK1", "value": 1})), ENG, app="spec")
eq([(x["rule"], x["obj"]) for x in r.json()["detail"]["refused"]], [("plan", "O2")], "but not what it says")
eq(put("gantt-view", lambda d: None, CTO).status_code if "gantt-view" in BINS else 200, 200, "")
out.pop()

# ================================================================ nowhere to keep it, and a history that can't be written
world(kept=False)
eq((S.enabled(), ask("/who", CTO).json()["history"], ask("/who", CTO).json()["rules"]), (False, False, "trial"), "no volume: no history, and the rules stay on trial")
eq((put(EL, END, ENG).status_code, ask("/activity/rules", CTO).status_code, ask("/activity/rules", CTO).json()["reason"]), (200, 503, "off"), "saves go in; the history says it is off")
eq(turn(True).status_code, 503, "and they can't be turned on")
eq(c.get("/health").json()["activity"], {"on": False, "rules": "trial"}, "/health says so")
os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = "/vol"
eq(S.path(), "/vol/activity.db", "on the volume Railway attached")
os.environ.pop("RAILWAY_VOLUME_MOUNT_PATH")
os.environ["USAGE_DB"] = "/data/usage.db"
eq(S.path(), "/data/activity.db", "or beside the usage counts")
os.environ["USAGE_DB"] = "usage.db"
eq(S.enabled(), False, "not in the container's own folder")
os.environ.pop("USAGE_DB")
world(signin=False)
eq((put(EL, prog(1), OWN).json()["signed"], ask("/who", OWN).json()["signed"]), (False, False), "with no HUB_SESSION_SECRET nobody can be known")
eq(turn(True).status_code, 401, "so nobody can turn the rules on, and lock everyone out")
eq(ask("/who", OWN).json()["signin"], False, "and a page is told not to ask for a sign-in")
S.set_rules(True, CTO, 1)
eq((A.mode(), put(EL, prog(2), OWN).status_code), ("trial", 200), "rules that were on go back to the trial when the secret is gone: nobody could save, or turn them off")
world()
os.environ["ACTIVITY_DB"] = "/proc/nowhere/activity.db"
del SAID[:]
eq(put(EL, prog(2), OWN).status_code, 200, "a history that can't be written stops no save")
h = c.get("/health").json()["activity"]
eq((h["on"], h["failed"]), (False, "OperationalError"), "/health says what went wrong")
ok(any("history can't be kept" in s for s in SAID) and not any("KR-O1" in s or "Prove it" in s for s in SAID), "the log too, with nothing of the document in it")
world()
with open(os.environ["ACTIVITY_DB"], "wb") as f:
    f.write(b"not a database" * 200)
eq((put(EL, prog(3), OWN).status_code, A.mode()), (200, "trial"), "nor does a file that is none")
world()
turn(True)
good = R.check
R.check = lambda *a, **k: 1 / 0
del SAID[:]
eq((put(EL, prog(4), OWN).status_code, bp._load_raw(EL)["version"]), (200, 2), "a document the rules can't make sense of, with the rules on: it goes in, nobody is held up")
eq((S.every()[0][0]["note"], S.every(would=True)[0]), ({"unchecked": 1}, []), "noted as unchecked, not as stopped")
eq([ask("/activity/rules", CTO).json()[k] for k in ("checked", "stopped", "unchecked")], [0, 0, 1], "and counted apart")
ok(any("checking a save" in s for s in SAID), "the log says so")
turn(False)
eq((put(EL, prog(5), OWN, back=1).status_code, S.every()[0][0]["note"]), (200, {"back": 1, "unchecked": 1}), "the same on trial")
R.check = good
# on trial with nobody's record to be had: saved, in the name the sign-in was signed for
auth.USERS._users = None
FAIL["get"].add("users-bin")
eq((put(EL, prog(6), OWN).status_code, S.every()[0][0]["by"], S.every()[0][0]["note"], S.every()[0][0]["would"]), (200, OWN, {"unchecked": 1}, None), "on trial, the users unreadable: saved in the name its sign-in was signed for")
eq((put(EL, prog(7), tok="made.up.token").status_code, S.every()[0][0]["by"]), (200, ""), "a sign-in the broker didn't sign names nobody")
FAIL["get"].clear()
# what no page writes but a damaged document may hold: an id that is a list, a record that is none
world()
turn(True)
eq(put(EL, lambda d: (d["keyResults"].append({"id": [1], "objectiveId": {"a": 1}}), d["kpis"].append(None), d.pop("boards", None), d.update(stageGates=3.5)), CTO).status_code, 200, "a damaged document is checked all the same")
eq(put(EL, lambda d: (d["keyResults"].append({"id": "KR-X", "objectiveId": ["O1"]}), d.update(stageGates=[], boards=[{"id": {}}])), CTO).status_code, 200, "and kept")
eq((ask("/activity/rules", CTO).json()["unchecked"], c.get("/health").json()["activity"]["failed"], len(S.every()[0])), (0, None, 3), "with nothing unchecked, and nothing the history couldn't take")

# ================================================================ a restore, a script, and the Hub's own changes
world()
import backup_routes as br  # noqa: E402
import backup_store as bs  # noqa: E402
os.environ["BACKUP_DIR"] = tempfile.mkdtemp(dir=TMP)
bs._READ.clear()
put(EL, prog(41), OWN)
j = c.post("/backups", json={}, headers=dict(H, **{"X-Hub-Session": token(CTO)})).json()
cid = (j.get("copy") or j).get("id") or bs.ids()[0]
put(EL, prog(90), ENG)
w = bp._load_raw(EL)
r = c.post(f"/backups/{cid}/restore", json={"docs": [{"name": EL, "etag": bp._etag_for(w["version"], EL)}], "by": CTO}, headers=dict(H, **{"X-Hub-Session": token(CTO)}))
s = S.of("O1")[0][0]
eq((r.status_code, s["kind"], s["by"], s["note"], [k["progress"] for k in s["parts"][0]["b"]["keyResults"] if "progress" in k]), (200, "restore", CTO, {"copy": cid}, [41]), "a document put back from a backup is in the history, as that")
os.environ.pop("BACKUP_DIR")


class Wire(ops.Broker):
    """The script's own HTTP, against this broker."""

    def __init__(self):
        super().__init__("http://broker.test", TOKEN)

    def request(self, method, path, body=None, headers=None):
        r = c.request(method, path, json=body, headers=dict(H, **(headers or {})))
        return r.status_code, r.json()


world()
turn(True)
folder = tempfile.mkdtemp(dir=TMP)
saved = J(BINS[BIN["orders"]])
saved["doc"]["orders"]["o1"]["agreement"]["approval"]["state"] = "approved"
json.dump(saved, open(os.path.join(folder, "orders.json"), "w"))
said = []
ops.restore(Wire(), folder, True, log=said.append)
s = S.every(where="orders")[0][0]
eq((s["kind"], s["app"], s["by"]), ("script", "ops", CTO), "the restore script saves as the CTO, with the broker's own secret")
ok(any("saving as Corey@C.com" in x for x in said), "and says so")
os.environ.pop("HUB_SESSION_SECRET")
os.environ["HUB_SESSION_SECRET"] = SECRET
key = os.environ.pop("HUB_SESSION_SECRET")
saved["doc"]["orders"]["o1"]["customer"] = "Teton"
json.dump(saved, open(os.path.join(folder, "orders.json"), "w"))
real, A.hub_routes._env = A.hub_routes._env, lambda k: SECRET if k == "HUB_SESSION_SECRET" else real(k)
try:
    ops.restore(Wire(), folder, True, log=lambda *a: None)
    ok(False, "without the secret it is refused")
except ops.BrokerError as e:
    ok("railway run" in str(e), "without the secret it is refused, and says how to run it")
A.hub_routes._env = real
os.environ["HUB_SESSION_SECRET"] = key

world()


def hub(path, body, who=CTO):
    h = {"Authorization": "Bearer " + token(who), "Origin": SITE}
    return c.post(path, json=body, headers=h)


r = hub("/hub/users/edit", {"email": ENG, "role": "user", "orgRole": "lead", "leadDivisions": ["DIV-FC"], "leadUnits": []})
eq(r.status_code, 200, "the Hub gives someone a role")
s = S.every(where="people")[0]
eq([(x["by"], x["app"], x["kind"], x["note"]["act"], x["note"]["about"], x["note"]["to"]["orgRole"], x["note"]["to"]["leads"]) for x in s], [(CTO, "hub", "people", "roles", ENG, "lead", ["DIV-FC"])], "which is in the full list")
turn(True)
eq(put(EL, END, ENG).status_code, 200, "and counts at once: a lead now, who may end it")
hub("/hub/users/disable", {"email": ENG, "disabled": True})
eq((put(EL, prog(5), ENG).status_code, S.every(where="people")[0][0]["note"]["act"]), (401, "disabled"), "disabled, their open page saves nothing more")
hub("/hub/users/disable", {"email": ENG, "disabled": False})
eq(S.every(where="people")[0][0]["note"]["act"], "enabled", "and enabled again")
ok("pinHash" not in json.dumps(S.every(where="people")[0]) and "salt" not in json.dumps(S.every(where="people")[0]), "nothing of a PIN is ever kept")

# ================================================================ what is kept of a document
a, b = division(), division()
b["keyResults"] = [x for x in b["keyResults"] if x["id"] != "KR-O1-1"]
b["kpis"] = [x for x in b["kpis"] if x["hostId"] != "KR-O1-1"]
b["kpiUpdates"] = []
ps = S.parts(EL, a, b, [x for x in R.diff(a, b) if not R.noise(x)])
eq((list(ps), sorted(x["id"] for x in ps[("O1", 0)]["a"]["kpis"]), [x["id"] for x in ps[("O1", 0)]["a"]["kpiUpdates"]]), ([("O1", 0)], ["K-O1-1", "K-O1-2", "K-O1-3"], ["U1"]), "a deleted key result is kept whole, with its KPIs and readings, so it can come back")
# what follows the Analysis Portal (December 23): a KPI is told by how it reads it, a statistic by every sample it reads
def sampled(names, stat=True, value=lambda n: n / 10):
    d = division()
    rec(d["kpis"], "K-O1-1").update(follow={"a": "eis", "key": "HFR", "cond": {"T_C": 80}, "n": 3}, **({"targetType": "statistical", "statistic": "average"} if stat else {}))
    d["kpiUpdates"] += [{"id": f"UPD-PORT-K-O1-1-s{n}", "kpiId": "K-O1-1", "value": value(n), "timestamp": n, "src": {"follow": 1, "sample": f"s{n}", "job_id": "j"}} for n in names]
    return d


def part(a, b):
    return S.parts(EL, a, b, [x for x in R.diff(a, b) if not R.noise(x)])[("O1", 0)]


ids = lambda p: [[u["id"][-2:] for u in p[s]["kpiUpdates"] if u["id"].startswith("UPD-PORT-")] for s in ("a", "b")]   # noqa: E731
ps = part(sampled([1, 2, 3]), sampled([2, 3, 4]))
eq(ids(ps), [["s1", "s2", "s3"], ["s4", "s2", "s3"]], "one sample in and one out: with the two that stayed, on both sides")
eq([u for u in ps["b"]["kpiUpdates"] if u["id"].endswith("s2")], [{"id": "UPD-PORT-K-O1-1-s2", "kpiId": "K-O1-1", "value": 0.2}], "...by name and value alone")
eq([k.get("follow", {}).get("cond") for s in ("a", "b") for k in ps[s]["kpis"] if k["id"] == "K-O1-1"], [{"T_C": 80}] * 2, "and the KPI with how it reads the portal, test conditions too")
ps = part(sampled([1], False), sampled([1], False, lambda n: 7))
eq((ids(ps), [u["value"] for s in ("a", "b") for u in ps[s]["kpiUpdates"] if u["id"].startswith("UPD-PORT-")]), ([["s1"], ["s1"]], [0.1, 7]), "one analyzed again: that reading, before and after")
ps = part(sampled([]), sampled([1, 2]))
eq(ids(ps), [[], ["s1", "s2"]], "the first samples: none before")
ps = part(sampled(range(10, 10 + 400)), sampled(range(11, 11 + 400)))
eq((ps["some"], ids(ps)), (["K-O1-1"], [["10"], ["10"]]), "far too many to keep: the ones that came and went, and it says so")
ps = part(sampled(range(10, 311)), sampled(range(11, 311)))
eq((ps.get("some"), len(ids(ps)[0]), len(ids(ps)[1])), (None, 301, 300), "as many as it keeps: every one that stayed, on both sides")


def two(names):
    d = sampled(names)
    rec(d["kpis"], "K-O1-2").update(follow={"a": "eis", "key": "Rs"})
    d["kpiUpdates"] += [{"id": f"UPD-PORT-K-O1-2-s{n}", "kpiId": "K-O1-2", "value": n, "timestamp": n, "src": {"follow": 1, "sample": f"s{n}"}} for n in names]
    return d


ps = part(two(range(10, 211)), two(range(11, 211)))
eq((ps["some"], [sum(1 for u in ps[s]["kpiUpdates"] if u["kpiId"] == "K-O1-1") for s in ("a", "b")], [sum(1 for u in ps[s]["kpiUpdates"] if u["kpiId"] == "K-O1-2") for s in ("a", "b")]), (["K-O1-2"], [201, 200], [1, 0]),
   "what the first KPI takes of that isn't there for the next")


def three(big, few):
    d = sampled(big)
    rec(d["kpis"], "K-O1-3").update(follow={"a": "eis", "key": "Rs"})
    d["kpiUpdates"] += [{"id": f"UPD-PORT-K-O1-3-s{n}", "kpiId": "K-O1-3", "value": n, "timestamp": n, "src": {"follow": 1, "sample": f"s{n}"}} for n in few]
    return d


ps = part(three(range(10, 410), [1, 2, 3]), three(range(11, 410), [2, 3]))
eq((ps["some"], [[u["id"][-2:] for u in ps[s]["kpiUpdates"] if u["kpiId"] == "K-O1-3"] for s in ("a", "b")]), (["K-O1-1"], [["s1", "s2", "s3"], ["s2", "s3"]]), "and one with too many leaves the next one's all in")
a, b = sampled([1, 2]), sampled([1, 2])
rec(b["keyResults"], "KR-O1-1")["statement"] = "Reworded"
ok("UPD-PORT" not in json.dumps(part(a, b)), "a change to something else keeps none of them")
a, b = sampled([1, 2]), sampled([1, 2])
rec(b["kpis"], "K-O1-1")["follow"]["n"] = 5
eq([k["follow"]["n"] for s in ("a", "b") for k in part(a, b)[s]["kpis"]], [3, 5], "another number of samples: before and after")
a = division()
b = division()
b["planVersions"].append({"id": "PV", "objectiveId": "O1", "v": 2, "snapshot": {"gates": ["…"] * 50}})
ps = S.parts(EL, a, b, R.diff(a, b))
ok("snapshot" not in json.dumps(list(ps.values())), "a plan version without its copy of the plan, which its document keeps")
b = division()
b["boards"][0]["tiles"][0]["col"] = "c2"
ps = S.parts(EL, a, b, R.diff(a, b))[("O1", 0)]
eq(([x["name"] for x in ps["b"]["boards"][0]["columns"]], ps["items"]), (["To do", "Done"], ["T1"]), "a tile with its board's columns, to say where it went")
b = division()
b["issues"] = [{"iid": f"i{n}", "objectiveId": "O1", "title": "x" * 5000} for n in range(200)]
eq(S.parts(EL, a, b, R.diff(a, b))[("O1", 0)], {"many": 200, "items": [f"i{n}" for n in range(200)]}, "a change too large to keep is kept as how many there were")
big = division()
for n in range(300):
    big["keyResults"].append({"id": f"KR-X{n}", "objectiveId": f"X{n}", "statement": "s" * 200, "trackingType": "percentage", "progress": n % 100})
nb = J(big)
rec(nb["keyResults"], "KR-X7")["progress"] = 99
t0 = time.perf_counter()
ch = [x for x in R.diff(big, nb) if not R.noise(x)]
ps = S.parts(EL, big, nb, ch)
S.add(1, OWN, "exec", EL, 1, "save", ps)
ok(time.perf_counter() - t0 < 0.5 and len(json.dumps(ps[("X7", 0)])) < 1200, f"on a document of {len(json.dumps(big)) // 1000} KB it takes {round((time.perf_counter() - t0) * 1000)} ms and keeps {len(json.dumps(ps[('X7', 0)]))} characters")
con = sqlite3.connect(os.environ["ACTIVITY_DB"])
ok(con.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "the file is sound")
con.close()

# ================================================================ the pages' requests are let through
r = c.options("/activity/of", headers={"Origin": SITE, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization,x-hub-session"})
eq((r.status_code, "x-hub-session" in r.headers["access-control-allow-headers"].lower()), (200, True), "the browser may send the sign-in")
r = c.get("/activity/of?ref=O1", headers=dict(H, Origin=SITE))
eq((r.status_code, r.headers.get("access-control-allow-origin")), (401, SITE), "and read a refusal")
ok(not any(re.search(r"KR-O1|Prove it|Hold 1.5", s) for s in SAID), "no document's content was ever logged")

print("\n".join(x for x in out if x.startswith("FAIL")) or "")
print(f"FAIL - {fails} of {len(out)} history assertions failed" if fails else f"PASS - {len(out)} history assertions green")
sys.exit(1 if fails else 0)

"""
Nightly backups on the broker (December 22, 2026): broker/backup_store.py (the copies on the volume: written whole or
not at all, listed, read back, let go) under broker/backup_routes.py (the nightly run, /backups/*, putting documents
back) and what broker.py mounts. Engine first, in a temporary folder; then every route over HTTP in-process (FastAPI
TestClient). Only JSONBin is faked: broker_patch._jsonbin_get and _jsonbin_put answer from bins kept here.

    python backup_broker.test.py
"""
import datetime
import errno
import importlib
import io
import json
import logging
import os
import shutil
import sys
import tempfile
import threading
import time
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "backup_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/backup_routes.py (the deployed broker) under " + ROOT)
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
for k in ("HUB_SESSION_SECRET", "BACKUP_DIR", "USAGE_DB", "USAGE_KEY", "RAILWAY_VOLUME_MOUNT_PATH", "SIGNIN_TOKEN"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in ("broker", "broker_patch", "broker_core", "usage_routes", "usage_store", "auth_routes", "auth_store",
          "hub_routes", "hub_store", "backup_routes", "backup_store"):
    sys.modules.pop(m, None)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
hs = importlib.import_module("hub_store")
auth = importlib.import_module("auth_routes")
auth_store = importlib.import_module("auth_store")
st = importlib.import_module("backup_store")
br = importlib.import_module("backup_routes")
sys.path.insert(0, OPS_DIR)
ops = importlib.import_module("backup_docs")
from fastapi.testclient import TestClient  # noqa: E402

out, fails = [], 0
SAID = []                    # what the broker writes to its log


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


def raises(kind, fn, msg):
    try:
        got = fn()
    except kind:
        return ok(True, msg)
    except Exception as e:  # noqa: BLE001
        return ok(False, msg + f"  (raised {type(e).__name__}: {e})")
    ok(False, msg + f"  (answered {got!r})")


def utc(text):
    return datetime.datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=datetime.timezone.utc).timestamp()


HOUR, DAY = 3600, 86400
TMP = tempfile.mkdtemp(prefix="backups-")


def fresh():
    """An empty folder for the copies."""
    d = tempfile.mkdtemp(dir=TMP)
    os.environ["BACKUP_DIR"] = os.path.join(d, "kept")
    st._READ.clear()
    st._HELD.clear()
    br._SEEN.clear()
    return os.environ["BACKUP_DIR"]


def body(doc, v=1):
    return {"version": v, "etag": f"e{v}", "updatedAt": 5.0, "doc": doc}


# ================================================================ where they are kept
eq((st.folder(), st.enabled(), st.on_volume(), st.ids(), st.entries()), ("", False, False, [], []), "no folder set: backups are off, and nothing is listed")
os.environ["USAGE_DB"] = "usage.db"
eq(st.enabled(), False, "a usage file with no folder of its own (it would be in the container): still off")
os.environ["USAGE_DB"] = "/data/usage.db"
eq(st.folder(), "/data/backups", "beside the usage counts, on their volume")
os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = "/vol"
eq(st.folder(), "/vol/backups", "on the volume Railway attached, first")
eq(st.on_volume(), True, "…which outlives a redeploy")
os.environ["BACKUP_DIR"] = " /elsewhere/copies "
eq((st.folder(), st.on_volume()), ("/elsewhere/copies", False), "BACKUP_DIR before both; a folder in the container itself is said not to be on a volume")
os.environ["BACKUP_DIR"] = "/volume2/copies"
eq(st.on_volume(), False, "a folder whose name starts like the volume's isn't on it")
mounts, st.os.path.ismount = st.os.path.ismount, lambda p: p == "/volume2"
eq(st.on_volume(), True, "a folder under a mount of its own is")
st.os.path.ismount = lambda p: p == "/"
eq(st.on_volume(), False, "the container's own root doesn't count as one")
st.os.path.ismount = mounts
for k in ("USAGE_DB", "RAILWAY_VOLUME_MOUNT_PATH"):
    os.environ.pop(k)

# ================================================================ which night
eq(st.night_of(utc("2026-12-23 09:00")), ("2026-12-23", utc("2026-12-23 09:00")), "due at 9:00 UTC (2 AM in Boise), to the minute")
eq(st.night_of(utc("2026-12-23 08:59"))[0], "2026-12-22", "a minute before, the last one due is the night before's")
eq(st.night_of(utc("2027-01-01 03:00"))[0], "2026-12-31", "over a year's end")
eq(st.next_night(utc("2026-12-23 10:00")), utc("2026-12-24 09:00"), "the next one, a day after")

# ================================================================ written whole, or not at all
D = fresh()
now = utc("2026-12-23 09:00")
docs = {"portfolio": body({"objectives": [{"id": "O1", "n": 2.5}], "é": "µm", "half": "\ud83d"}, 7), "EXEC-DIV-FC": body({"keyResults": []}, 3)}
i1 = st.write("night", docs, now, roster={"users": [{"email": "a@c.com"}]}, missing=["orders"], by="", about=None)
eq((i1, os.listdir(D)), ("2026-12-23", ["2026-12-23.zip"]), "a night's copy is one file, named by its date; nothing else is left beside it")
eq(st.document(i1, "portfolio"), docs["portfolio"], "a document comes back as it was, half an emoji included")
m = st.manifest(i1)
eq((m["kind"], m["at"], m["createdAt"], m["missing"], m["roster"]), ("night", now, "2026-12-23T09:00:00Z", ["orders"], {"file": "roster.json", "users": 1}), "its list says when, what there was none of, and the roster")
eq(sorted((n, d["file"], d["version"], d["etag"], d["updatedAt"]) for n, d in m["docs"].items()),
   [("EXEC-DIV-FC", "EXEC-DIV-FC.json", 3, "e3", 5.0), ("portfolio", "portfolio.json", 7, "e7", 5.0)], "and each document's version and file")
eq(st.digest({"a": 1, "b": [1, 2]}) == st.digest({"b": [1, 2], "a": 1}), True, "a fingerprint doesn't depend on the order of the fields")
ok(st.digest({"a": [1, 2]}) != st.digest({"a": [2, 1]}), "but on the order of a list, and on every value")
raises(ValueError, lambda: st.write("night", {}, now), "a copy of nothing isn't written")
eq(len(os.listdir(D)), 1, "and leaves nothing")
compare = st._compare


def half(path, files):
    with open(path, "r+b") as fh:
        fh.truncate(60)
    compare(path, files)


st._compare = half
raises(st.Broken, lambda: st.write("asked", docs, now + HOUR), "a file that reads back short is refused")
st._compare = compare
eq(os.listdir(D), ["2026-12-23.zip"], "and no half copy is left, under any name")


def other(path, files):
    compare(path, dict(files, **{"portfolio.json": b"{}"}))


st._compare = other
raises(st.Broken, lambda: st.write("asked", docs, now + HOUR), "so is one that reads back as something else")
st._compare = compare
replace, st.os.replace = st.os.replace, lambda a, b: (_ for _ in ()).throw(OSError(errno.ENOSPC, "full"))
raises(OSError, lambda: st.write("asked", docs, now + HOUR), "a volume that is full: the failure is passed on")
st.os.replace = replace
eq(os.listdir(D), ["2026-12-23.zip"], "with nothing left behind")
i2 = st.write("asked", {"portfolio": body({}, 8)}, utc("2026-12-23 17:15"), by="corey@celadyne.com")
i3 = st.write("asked", {"portfolio": body({}, 8)}, utc("2026-12-23 17:15"))
i4 = st.write("before", {"a/b": body(1), "a_b": body(2), "manifest": body(3), "..": body(4)}, utc("2026-12-23 18:00"), about={"copy": i1, "docs": ["a/b"]})
eq((i2, i3, i4), ("2026-12-23-171500-asked", "2026-12-23-171501-asked", "2026-12-23-180000-before"), "the others by their second, the next free one")
eq(sorted(d["file"] for d in st.manifest(i4)["docs"].values()), ["a_b.json", "a_b~2.json", "doc.json", "manifest~2.json"], "a document's file is never a path, a clash or the list's own name")
eq([st.document(i4, n)["doc"] for n in ("a/b", "a_b", "manifest", "..")], [1, 2, 3, 4], "and each comes back under its own name")

# ================================================================ read back
es = st.entries()
eq([e["id"] for e in es], [i4, i3, i2, i1], "listed newest first")
eq((es[0]["about"], es[2]["by"], es[3]["docs"], es[3]["missing"]), ({"copy": i1, "docs": ["a/b"]}, "corey@celadyne.com", {"portfolio": 7, "EXEC-DIV-FC": 3}, ["orders"]),
   "with who asked, what was about to be put back, and each document's version")
ok("doc" not in json.dumps(es[3]["docs"]) and "objectives" not in json.dumps(es), "never a document's content")
late = st.write("night", docs, utc("2026-12-24 21:00"))
eq([e["id"] for e in st.entries()][0], late, "a night's copy taken late is listed by when it was taken")
st.write("asked", docs, utc("2026-12-24 15:00"))
eq([e["id"] for e in st.entries()][:2], [late, "2026-12-24-150000-asked"], "after one taken before it that day")
for bad in ("../2026-12-23", "2026-12-23.zip", "2026-12-23-171500-else", "2026-12-23-1715-asked", "", "2026-12-23\n", None, "status"):
    raises(st.Missing, lambda bad=bad: st.manifest(bad), f"not a copy's id: {bad!r}")
shutil.copy(os.path.join(D, "2026-12-23.zip"), os.path.join(D, "2026-12-23\n.zip"))
raises(st.Missing, lambda: st.manifest("2026-12-23\n"), "nor when a file has that very name")
ok("2026-12-23\n" not in st.ids(), "which isn't listed either")
os.unlink(os.path.join(D, "2026-12-23\n.zip"))
raises(st.Missing, lambda: st.manifest("2026-01-01"), "a night with no copy")
raises(st.Missing, lambda: st.document(i1, "orders"), "a document the copy doesn't have")
raises(st.Missing, lambda: st.content("2026-01-01"), "a download of no copy")
eq(zipfile.ZipFile(io.BytesIO(st.content(i1))).namelist(), ["portfolio.json", "EXEC-DIV-FC.json", "roster.json", "manifest.json"], "a download is the copy's own file")
with open(os.path.join(D, "2026-12-20.zip"), "wb") as fh:
    fh.write(b"not a zip")
open(os.path.join(D, "notes.txt"), "w").close()
open(os.path.join(D, "2026-12-19.zip.part"), "w").close()
eq([e for e in st.entries() if e.get("broken")], [{"id": "2026-12-20", "kind": "night", "at": utc("2026-12-20 09:00"), "broken": True}], "a copy that can't be read is listed as such; other files aren't")
raises(st.Broken, lambda: st.document("2026-12-20", "portfolio"), "and reading it says so")
with zipfile.ZipFile(os.path.join(D, "2026-12-18.zip"), "w") as z:
    z.writestr("manifest.json", json.dumps({"docs": {"portfolio": {"file": "portfolio.json", "version": 1, "sum": st.digest({"a": 1})}, "orders": {"file": "gone.json"}}}))
    z.writestr("portfolio.json", json.dumps(body({"a": 2})))
raises(st.Broken, lambda: st.document("2026-12-18", "portfolio"), "a document that isn't what was kept is never handed over")
raises(st.Broken, lambda: st.document("2026-12-18", "orders"), "nor one whose file is gone")
with zipfile.ZipFile(os.path.join(D, "2026-12-17.zip"), "w") as z:
    z.writestr("manifest.json", "[]")
eq([e["id"] for e in st.entries() if e.get("broken")], ["2026-12-20", "2026-12-17"], "a copy whose list isn't one can't be read either")
reads = []
member = st._member
st._member = lambda p, n: (reads.append(n), member(p, n))[1]
st.entries()
st.entries()
eq([r for r in reads if r != "manifest.json"] + [len(reads) <= 4], [True], "the list reads no document, and each whole copy's list once")
st._member = member

# ================================================================ how long
D = fresh()


def day(n):
    return (datetime.date(2026, 12, 22) + datetime.timedelta(days=n)).isoformat()


kept = []
for n in range(500):                      # a night after another, as the run lets them go
    kept.append(day(n))
    gone = st.doomed(kept, utc(day(n) + " 09:00"))
    kept = [k for k in kept if k not in gone]
last = day(499)
eq([k for k in kept if (datetime.date.fromisoformat(last) - datetime.date.fromisoformat(k)).days < 30], [day(n) for n in range(470, 500)], "after 500 nights: every one of the last 30")
eq([k for k in kept if (datetime.date.fromisoformat(last) - datetime.date.fromisoformat(k)).days >= 30],
   ["2027-05-01", "2027-06-01", "2027-07-01", "2027-08-01", "2027-09-01", "2027-10-01", "2027-11-01", "2027-12-01", "2028-01-01", "2028-02-01", "2028-03-01", "2028-04-01"],
   "and each month's first for a year before (today is " + last + ")")
eq(st.doomed(["2026-12-22", "2026-12-23"], utc("2027-01-30 09:00")), ["2026-12-23"], "a first month that began part way: its first copy stands for it")
eq(st.doomed(["2026-12-31", "2026-12-31-120000-asked", "2026-12-31-130000-before", "2027-01-02-130000-before"], utc("2027-01-30 09:00")),
   ["2026-12-31-120000-asked", "2026-12-31-130000-before"], "one asked for or kept before a restore goes after 30 days, and never stands for its month")
eq(st.doomed(["2026-12-22-120000-asked", "2026-12-23", "2026-12-24"], utc("2027-02-01 09:00")), ["2026-12-22-120000-asked", "2026-12-24"], "though it is older than the month's first night")
eq(st.doomed(["2027-01-01"], utc("2027-01-30 23:00")), [], "29 nights old: kept")
eq((st.doomed(["2026-12-01", "2026-12-02"], utc("2027-12-31 09:00")), st.doomed(["2026-12-01"], utc("2028-01-01 09:00"))), (["2026-12-02"], ["2026-12-01"]), "a month's copy is kept through the same month a year on")
for i in ("2026-11-02", "2026-11-03", "2026-12-20"):
    st.write("night", docs, utc(i + " 09:00"))
open(os.path.join(D, ".writing-abc"), "w").close()
eq(st.prune(utc("2026-12-22 09:00")), ["2026-11-03"], "letting go removes what is past its time")
eq(sorted(os.listdir(D)), ["2026-11-02.zip", "2026-12-20.zip"], "and what a crash left half written")
st.write("night", docs, utc("2026-12-21 09:00"))
unlink, st.os.unlink = st.os.unlink, lambda p: (_ for _ in ()).throw(OSError("busy"))
eq(st.prune(utc("2027-03-22 09:00")), [], "a file that can't be removed now stops nothing")
st.os.unlink = unlink
eq(st.prune(utc("2027-03-23 09:00")), ["2026-12-21"], "and goes the next night")

# ================================================================ a night that failed
fresh()
eq(st.status(), {}, "nothing to say at first")
t = utc("2026-12-23 09:00")
again = []
for k in range(6):
    s = st.failed("2026-12-23", "JSONBin timed out", t)
    again.append((s["tries"], round((s["again"] - t) / 60)))
eq(again, [(1, 10), (2, 20), (3, 40), (4, 60), (5, 60), (6, 60)], "tried again after 10, 20, 40 and then every 60 minutes")
eq(st.status(), {"night": "2026-12-23", "tries": 6, "why": "JSONBin timed out", "at": t, "again": t + HOUR}, "and kept on the volume, so a restart knows")
eq(st.failed("2026-12-24", "x" * 500, t + DAY)["tries"], 1, "a new night starts over")
eq(len(st.status()["why"]), 200, "its reason cut to a line")
st.cleared()
eq((st.status(), os.listdir(st.folder())), ({}, []), "a night that has its copy has nothing to say")
os.environ["BACKUP_DIR"] = "/proc/nowhere"
s = st.failed("2026-12-24", "the volume can’t be written", t)
eq((s["tries"], st.status()["why"], st.failed("2026-12-24", "again", t)["tries"]), (1, "the volume can’t be written", 2), "on a volume that can't be written it is still counted and said")
st.cleared()
eq(st.status(), {}, "until it can be")

# ================================================================ the broker: bins, a clock, people
BINS, FAIL, PUTS = {}, {"get": set(), "put": set()}, []


def fake_get(bin_id):
    if bin_id in FAIL["get"] or "*" in FAIL["get"]:
        raise bp.JSONBinError("JSONBin timed out")
    return {"record": json.loads(json.dumps(BINS[bin_id]))} if bin_id in BINS else None


def fake_put(bin_id, payload):
    if bin_id in FAIL["put"]:
        raise bp.JSONBinError("JSONBin HTTP 500")
    PUTS.append(bin_id)
    BINS[bin_id] = json.loads(json.dumps(payload))


bp._jsonbin_get, bp._jsonbin_put = fake_get, fake_put
auth_routes_env = os.environ["USERS_BIN"]
PEOPLE = [{"email": "corey@c.com", "orgRole": "cto", "role": "admin"}, {"email": "Dana@C.com", "orgRole": "CEO", "role": "user"},
          {"email": "toru@c.com", "orgRole": "lead", "role": "admin"}, {"email": "maya@c.com", "orgRole": "ic", "role": "user"},
          {"email": "gone@c.com", "orgRole": "cto", "disabled": True}, {"email": "moved@c.com", "orgRole": "ceo", "sessionsFrom": 9_000}]
H = {"Authorization": "Bearer " + TOKEN}
c = TestClient(broker.app)


def world(**more):
    """The documents as saved, a cold broker, and an empty folder."""
    BINS.clear()
    FAIL["get"].clear()
    FAIL["put"].clear()
    del PUTS[:]
    for n, v, doc in (("PORTFOLIO", 7, {"objectives": ["a"]}), ("EXEC_DIV_FC", 3, {"keyResults": ["k"]}), ("SPEC_DIV_FC", 1, {}),
                      ("BIZ_DIV_BD", 2, {"b": 1}), ("ORDERS", 5, {"orders": {"o": 1}})):
        BINS["bin-" + n] = {"version": v, "updatedAt": 100.0, "doc": doc}
    BINS["users-bin"] = {"users": PEOPLE}
    BINS.update(more)
    bp._CACHE.clear()
    auth.USERS._users = None
    return fresh()


def ask(m, p, h=None, j=None):
    return c.request(m, p, headers=H if h is None else h, json=j if j is not None else ({} if m == "POST" else None))


def save(name, doc, who="calm-2"):
    e = c.get(f"/state/{name}/version", headers=H).json()["etag"]
    return c.put(f"/state/{name}", headers=dict(H, **{"If-Match": e}), json={"doc": doc, "client": who})


def etag(name):
    return c.get(f"/state/{name}/version", headers=H).json()["etag"]


def why_of(e):
    return br._why(e)


# ================================================================ the nightly run
os.environ.pop("BACKUP_DIR")
eq(br.tick(), "off", "no folder: the run does nothing")
D = world()
T = utc("2026-12-23 09:00")
eq(br.tick(T - 60), "taken", "the first look takes the last night's copy at once, whatever the hour")
eq(st.ids(), ["2026-12-22"], "under the night it is for")
eq((br.tick(T - 1), br.tick(T), br.tick(T + 60), br.tick(T + 23 * HOUR)), ("kept", "taken", "kept", "kept"), "then once a night, at 9:00 UTC")
eq(st.manifest("2026-12-23")["docs"].keys() - {"portfolio", "orders", "EXEC-DIV-FC", "SPEC-DIV-FC", "BIZ-DIV-BD"}, set(), "every document, whatever its division's kind")
eq((len(st.manifest("2026-12-23")["docs"]), st.manifest("2026-12-23")["missing"]), (5, ["gantt-view"]), "and the one nobody has saved is named, not left out quietly")
eq(st.document("2026-12-23", "EXEC-DIV-FC"), {"version": 3, "etag": bp._etag_for(3, "EXEC-DIV-FC"), "updatedAt": 100.0, "doc": {"keyResults": ["k"]}}, "each as GET /state answers it")
with zipfile.ZipFile(os.path.join(D, "2026-12-23.zip")) as z:
    ro = json.loads(z.read("roster.json"))
ok(len(ro["users"]) == 6 and "pinHash" not in json.dumps(ro), "with the roster, which holds no PIN")
D = world(**{"users-bin": {"users": [{"email": "a@c.com", "pinHash": "h", "salt": "s"}]}})
br.tick(T)
ok("pinHash" not in zipfile.ZipFile(os.path.join(D, "2026-12-23.zip")).read("roster.json").decode() and b"salt" not in st.content("2026-12-23"), "not even when the users bin does")
D = world()
FAIL["get"].add("users-bin")
eq((br.tick(T), st.manifest("2026-12-23")["roster"]), ("taken", None), "the users bin away: the documents are kept without the roster")

D = world()
save("portfolio", {"objectives": ["a", "b"]})
bp._CACHE["portfolio"]["updatedAt"] = T - 10
eq(br.tick(T), "busy", "someone saved 10 seconds ago: it waits, so a change saved in several documents is whole")
eq((br.tick(T + 19), br.tick(T + 20), st.ids()), ("busy", "taken", ["2026-12-23"]), "until half a minute has gone by without a save")
D = world()
save("portfolio", {"x": 1})
got = []
for s in range(0, 640, 60):
    bp._CACHE["portfolio"]["updatedAt"] = T + s - 5
    got.append(br.tick(T + s))
eq(got, ["busy"] * 10 + ["taken"], "at most ten minutes, though someone keeps saving")
D = world()
bp._load_raw("portfolio")
bp._CACHE["portfolio"]["updatedAt"] = None
eq(br.tick(T), "taken", "a document with no save time holds nothing up")

D = world()
br.tick(T - DAY)
FAIL["get"].add("bin-ORDERS")
bp._CACHE.clear()
eq(br.tick(T), "failed", "JSONBin doesn't give one document: no copy that night")
eq(st.ids(), ["2026-12-22"], "never one without it, and what there is stays")
eq({k: st.status()[k] for k in ("night", "tries", "why")}, {"night": "2026-12-23", "tries": 1, "why": "JSONBin timed out"}, "it is counted, with why")
eq((br.tick(T + 60), br.tick(T + 599)), ("waiting", "waiting"), "it isn't tried again at every look")
eq((br.tick(T + 600), br.tick(T + 601), br.tick(T + 1799), br.tick(T + 1800)), ("failed", "waiting", "waiting", "failed"), "but after 10 minutes, then 20 more")
h = c.get("/health").json()["backups"]
eq((h["on"], h["last"], h["volume"]), (True, "2026-12-22", False), "/health says the last night there is, and that this folder is no volume")
FAIL["get"].clear()
eq((br.tick(T + 1800 + 2400), st.ids(), st.status()), ("taken", ["2026-12-23", "2026-12-22"], {}), "JSONBin back: the next try takes it, and there is nothing to say")
D = world()
br.tick(time.time() - DAY)
st.failed(st.night_of(time.time() - DAY)[0], "x", time.time() - DAY)
eq((ask("GET", "/backups").json()["failed"], c.get("/health").json()["backups"]["failed"]), (None, False), "an earlier night's trouble isn't the last one's")
br.tick(time.time())
st.failed(st.night_of(time.time())[0], "x", time.time())
eq((ask("GET", "/backups").json()["failed"], br.tick()), (None, "kept"), "nor is a night's that has its copy after all")
FAIL["get"].add("bin-ORDERS")
D = world()
FAIL["get"].add("bin-ORDERS")
br.tick()
eq((ask("GET", "/backups").json()["failed"]["tries"], ask("GET", "/backups").json()["failed"]["why"], c.get("/health").json()["backups"]["failed"], ask("GET", "/backups").json()["night"]["kept"]),
   (1, "JSONBin timed out", True, False), "a night without its copy: the list and /health both say so")
D = world()
for n in range(1, 41):
    st.write("night", {"portfolio": body({})}, T - n * DAY)
FAIL["get"].add("*")
eq((br.tick(T), len(st.ids())), ("failed", 40), "nights that fail let nothing go")
FAIL["get"].clear()
eq((br.tick(T + HOUR), len(st.ids())), ("taken", 31), "the next copy taken does (30 nights, and November's first)")
write, st.write = st.write, lambda *a, **k: (_ for _ in ()).throw(OSError(errno.ENOSPC, "No space left on device: /data/backups/x"))
br.tick(T + DAY)
eq(st.status()["why"], "the volume is full", "a full volume is said in words, with no path")
st.write = write
eq([why_of(OSError(errno.EACCES, "x")), why_of(OSError(errno.EIO, "x")), why_of(KeyError("secret")), why_of(st.Broken("it broke")), why_of(bp.HTTPException(status_code=500, detail="d"))],
   ["the volume can’t be written", "the volume can’t be written or read", "KeyError", "it broke", "HTTP 500"], "so is every other failure")

# the thread itself
tick, runs = br.tick, []


def boom():
    runs.append(1)
    if len(runs) == 1:
        raise RuntimeError("once")


first, every = br.FIRST, br.EVERY
br.tick, br.FIRST, br.EVERY = boom, 0.05, 0.02
th = br.start()
eq(br.start() is th, True, "one run per process, however often it is started")
t0 = time.time()
while len(runs) < 4 and time.time() - t0 < 5:
    time.sleep(0.01)
ok(len(runs) >= 4 and th.is_alive() and th.daemon, "a look that fails doesn't end it, and it never holds the process open")
br.stop()
n = len(runs)
time.sleep(0.1)
eq((th.is_alive(), len(runs)), (False, n), "it stops when the app does")
del runs[:]
with TestClient(broker.app) as live:
    t0 = time.time()
    while not runs and time.time() - t0 < 5:
        time.sleep(0.01)
    eq((bool(runs), live.get("/health").status_code), (True, 200), "the app starts it, and serves meanwhile")
eq(br._STATE["thread"], None, "and ends it")
br.tick, br.FIRST, br.EVERY = tick, first, every
ok(first >= 120 and every <= 60, "it waits before its first look: a deploy's old broker may still be saving, and what is read stays in memory")

# ================================================================ the routes: who
D = world()
R = [("GET", "/backups"), ("POST", "/backups"), ("GET", "/backups/2026-12-22"), ("GET", "/backups/2026-12-22/doc/portfolio"), ("GET", "/backups/2026-12-22/file"), ("POST", "/backups/2026-12-22/restore")]


eq([ask(m, p, {}).status_code for m, p in R], [401] * 6, "every route needs the broker token")
eq([ask(m, p, {"Authorization": "Bearer no"}).status_code for m, p in R], [401] * 6, "the right one")
kept_dir = os.environ.pop("BACKUP_DIR")
eq([(ask(m, p).status_code, ask(m, p).json()["reason"]) for m, p in R], [(503, "off")] * 6, "no folder: every route says backups are off")
eq(c.get("/health").json()["backups"], {"on": False}, "and so does /health")
os.environ["BACKUP_DIR"] = kept_dir
br.tick(utc("2026-12-22 09:00"))
o = c.options("/backups", headers={"Origin": SITE, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization,x-hub-session"})
ok(o.status_code == 200 and "x-hub-session" in o.headers.get("access-control-allow-headers", "").lower(), "a page on the site may send the Hub sign-in")
os.environ["HUB_SESSION_SECRET"] = SECRET
NOW = auth_store.now_ms()


def sess(email, i=None, x=None, secret=SECRET):
    return dict(H, **{"X-Hub-Session": hs.sign(email, NOW - 1000 if i is None else i, NOW + 10 ** 7 if x is None else x, secret)})


eq([(ask(m, p).status_code, ask(m, p).json()["reason"]) for m, p in R], [(401, "ended")] * 6, "once the Hub signs people in here, the token alone isn't enough")
for who, h in (("another secret's", sess("corey@c.com", secret="z" * 40)), ("one past its end", sess("corey@c.com", x=NOW - 1)), ("nobody's", sess("who@c.com")),
               ("someone disabled", sess("gone@c.com")), ("one from before a PIN change", sess("moved@c.com", i=8_999)), ("junk", dict(H, **{"X-Hub-Session": "hub1.x.y"}))):
    eq((ask("GET", "/backups", h).status_code, ask("GET", "/backups", h).json()["reason"]), (401, "ended"), "not a sign-in: " + who)
for who in ("toru@c.com", "maya@c.com"):
    eq([(ask(m, p, sess(who)).status_code, ask(m, p, sess(who)).json()["reason"]) for m, p in R], [(403, "role")] * 6, f"a lead or an engineer, an admin of the Hub or not: refused everywhere ({who})")
eq([ask("GET", "/backups", sess(w)).status_code for w in ("corey@c.com", "dana@c.com")], [200, 200], "the CTO and the CEO are let in, as the users bin has their role")
eq(ask("GET", "/backups", sess("moved@c.com", i=9_000)).status_code, 200, "with a sign-in from after the change")
save("portfolio", {"objectives": ["a", "b"]})
a = ask("POST", "/backups", sess("DANA@c.com"), {"by": "maya@c.com"}).json()
eq(st.manifest(a["id"])["by"], "dana@c.com", "who asked comes from the sign-in, not from what the page says")
auth.USERS._users = None
FAIL["get"].add("users-bin")
eq((ask("GET", "/backups", sess("corey@c.com")).status_code, ask("GET", "/backups", sess("corey@c.com")).json()["reason"]), (503, "unavailable"), "the users bin away: not checkable, so not let in")
FAIL["get"].clear()
os.environ.pop("HUB_SESSION_SECRET")
save("portfolio", {"objectives": ["a", "b", "c"]})
eq(st.manifest(ask("POST", "/backups", None, {"by": " Corey@C.com "}).json()["id"])["by"], "corey@c.com", "before the Hub signs people in here, the page's word is taken")
save("portfolio", {"objectives": ["c"]})
eq(st.manifest(ask("POST", "/backups", None, {"by": "<b>x</b>"}).json()["id"])["by"], "", "if it is an email")
save("portfolio", {"objectives": ["d"]})
eq(st.manifest(ask("POST", "/backups", None, {"by": 5}).json()["id"])["by"], "", "and nothing else")

# ================================================================ the routes: the list, one copy, a download
D = world()
T = time.time()
br.tick(T)
night = st.night_of(T)[0]
L = ask("GET", "/backups").json()
eq((L["ok"], L["on"], L["volume"], L["night"], L["next"], L["keep"], L["failed"]),
   (True, True, False, {"id": night, "due": st.night_of(T)[1], "kept": True}, st.next_night(T), {"days": 30, "months": 12}, None), "the list says how backups stand")
eq((L["copies"][0]["docs"], L["now"]), ({"portfolio": 7, "orders": 5, "EXEC-DIV-FC": 3, "SPEC-DIV-FC": 1, "BIZ-DIV-BD": 2},) * 2, "each copy's versions, and today's")
save("EXEC-DIV-FC", {"keyResults": ["k", "new"]})
save("gantt-view", {"g": 1})
L = ask("GET", "/backups").json()
eq((L["now"]["EXEC-DIV-FC"], L["now"]["gantt-view"]), (4, 1), "today's as they are saved")
one = ask("GET", "/backups/" + night).json()
eq({d["name"]: d["same"] for d in one["docs"]}, {"portfolio": True, "orders": True, "EXEC-DIV-FC": False, "SPEC-DIV-FC": True, "BIZ-DIV-BD": True}, "one copy: which documents have changed since")
eq((one["since"], one["missing"], one["kind"]), (["gantt-view"], ["gantt-view"], "night"), "and which weren't there yet")
save("EXEC-DIV-FC", {"keyResults": ["k"]})
eq({d["name"]: d["same"] for d in ask("GET", "/backups/" + night).json()["docs"]}["EXEC-DIV-FC"], True, "one saved back as it was hasn't, whatever its version")
eq(ask("GET", f"/backups/{night}/doc/EXEC-DIV-FC").json(), {"ok": True, "name": "EXEC-DIV-FC", "version": 3, "updatedAt": 100.0, "doc": {"keyResults": ["k"]}}, "a document as it was")
eq([(r.status_code, r.json()["reason"]) for r in (ask("GET", "/backups/2020-01-01"), ask("GET", f"/backups/{night}/doc/nope"), ask("GET", "/backups/2020-01-01/file"), ask("GET", "/backups/status.json"))], [(404, "missing")] * 4, "no such copy, no such document, nor any other file of the folder")
eq([ask("GET", p).status_code for p in ("/backups/..%2F..%2Fetc%2Fpasswd", "/backups/%2e%2e/file")], [404, 404], "nor anything outside it")
f = ask("GET", f"/backups/{night}/file")
eq((f.headers["content-type"], f.headers["content-disposition"], f.content == st.content(night)), ("application/zip", f'attachment; filename="rd-backup-{night}.zip"', True), "a download is the copy itself, named")
with open(os.path.join(D, "2026-01-05.zip"), "wb") as fh:
    fh.write(b"x")
eq([ask("GET", p).status_code for p in ("/backups/2026-01-05", "/backups/2026-01-05/doc/portfolio")], [409, 409], "a copy that can't be read says so")
FAIL["get"].add("bin-ORDERS")
bp._CACHE.clear()
eq(ask("GET", "/backups").json()["now"].get("orders"), None, "a document JSONBin doesn't give now is left out of today's, and the list still opens")
eq({d["name"]: d["same"] for d in ask("GET", "/backups/" + night).json()["docs"]}["orders"], False, "and isn't said to be the same")
FAIL["get"].clear()

# a downloaded copy works with the manual script
sub = os.path.join(TMP, "unzipped")
with zipfile.ZipFile(io.BytesIO(f.content)) as z:
    z.extractall(sub)


class Wire:
    """ops/backup_docs.py's Broker, over the test client."""
    url = "https://broker.example.test"

    def request(self, method, path, body=None, headers=None):
        r = c.request(method, path, json=body, headers=dict(H, **(headers or {})))
        return r.status_code, r.json()


save("orders", {"orders": {}})
ops.restore(Wire(), sub, True, log=lambda *a: None)
eq(c.get("/state/orders", headers=H).json()["doc"], {"orders": {"o": 1}}, "ops/backup_docs.py puts an unzipped download back")

# ================================================================ back up now
D = world()
a = ask("POST", "/backups").json()
eq((a["ok"], a["same"], st.kind_of(a["id"])), (True, False, "asked"), "a copy asked for")
eq(ask("POST", "/backups").json(), {"ok": True, "id": a["id"], "same": True}, "nothing has changed since: that one is it, and none is taken")
eq(len(st.ids()), 1, "so asking again and again fills nothing")
save("orders", {"orders": {"o": 2}})
b = ask("POST", "/backups").json()
eq((b["same"], st.document(b["id"], "orders")["doc"]), (False, {"orders": {"o": 2}}), "after a save, a new one")
with open(os.path.join(D, "2099-01-05.zip"), "wb") as fh:
    fh.write(b"x")
eq(ask("POST", "/backups").json(), {"ok": True, "id": b["id"], "same": True}, "one that can't be read isn't taken for the newest")
os.unlink(os.path.join(D, "2099-01-05.zip"))
save("orders", {"orders": {"o": 3}})
FAIL["get"].add("bin-ORDERS")
bp._CACHE.clear()
r = ask("POST", "/backups")
eq((r.status_code, r.json()["reason"], r.json()["message"], len(st.ids())), (503, "unavailable", "No backup was taken: JSONBin timed out. Try again in a minute.", 2), "JSONBin away: none taken, and why")
FAIL["get"].clear()
st.write = lambda *a, **k: (_ for _ in ()).throw(OSError(errno.ENOSPC, "x"))
r = ask("POST", "/backups")
st.write = write
eq((r.status_code, r.json()["reason"], r.json()["message"]), (503, "no-copy", "No backup was taken: the volume is full."), "a full volume: the same")

# ================================================================ putting documents back
D = world()
br.tick(time.time())
night = st.ids()[0]
save("portfolio", {"objectives": []})
save("EXEC-DIV-FC", {"keyResults": []})
save("orders", {"orders": {}})
was = c.get("/state/portfolio", headers=H).json()
del PUTS[:]


def back(names, etags=None, copy=None, by="corey@celadyne.com", h=None):
    return ask("POST", f"/backups/{copy or night}/restore", h, {"docs": [{"name": n, "etag": (etags or {}).get(n) or etag(n)} for n in names], "by": by})


r = back(["portfolio"])
eq((r.status_code, r.json()["docs"]["portfolio"]["version"]), (200, was["version"] + 1), "one document put back is its next version")
v = c.get("/state/portfolio", headers=H).json()
eq((v["doc"], v["etag"], PUTS), ({"objectives": ["a"]}, r.json()["docs"]["portfolio"]["etag"], ["bin-PORTFOLIO"]), "as it was, for everyone, in JSONBin too; no other document is written")
eq([c.get(f"/state/{n}", headers=H).json()["doc"] for n in ("EXEC-DIV-FC", "orders")], [{"keyResults": []}, {"orders": {}}], "the others stay as they are")
bf = r.json()["before"]
eq((st.kind_of(bf), st.document(bf, "portfolio")["doc"], st.document(bf, "orders")["doc"], len(st.manifest(bf)["docs"])), ("before", {"objectives": []}, {"orders": {}}, 5), "a copy of everything as it stood is kept first")
eq((st.manifest(bf)["by"], st.manifest(bf)["about"]), ("corey@celadyne.com", {"copy": night, "docs": ["portfolio"]}), "saying who put what back, from which copy")
r2 = back(["portfolio"], copy=bf)
eq(c.get("/state/portfolio", headers=H).json()["doc"], {"objectives": []}, "so putting back can itself be put back")
stale = c.put("/state/portfolio", headers=dict(H, **{"If-Match": v["etag"]}), json={"doc": {"objectives": ["mine"]}, "client": "calm-2"})
eq(stale.status_code, 412, "a page that hasn't seen it is refused, and merges, as after anyone's save")

del PUTS[:]
r = back(["orders", "EXEC-DIV-FC", "portfolio"])
eq((r.status_code, PUTS), (200, ["bin-PORTFOLIO", "bin-EXEC_DIV_FC", "bin-ORDERS"]), "three together, the plan first and the orders last, as the pages save them")
eq([c.get(f"/state/{n}", headers=H).json()["doc"] for n in ("portfolio", "EXEC-DIV-FC", "orders")], [{"objectives": ["a"]}, {"keyResults": ["k"]}, {"orders": {"o": 1}}], "all as they were that night")
n0 = len(st.ids())
save("portfolio", {"objectives": ["x"]})
save("orders", {"orders": {"x": 1}})
old = {"portfolio": etag("portfolio"), "orders": etag("orders")}
save("orders", {"orders": {"x": 2}})
del PUTS[:]
r = back(["portfolio", "orders"], old)
eq((r.status_code, r.json()["reason"], r.json()["docs"], PUTS, len(st.ids())), (412, "changed", ["orders"], [], n0), "one saved since the page looked: none is put back, and it says which")
eq(back(["portfolio"], {"portfolio": str(c.get("/state/portfolio", headers=H).json()["version"])}).status_code, 200, "a bare version number does as well as an etag")
save("portfolio", {"objectives": ["y"]})
del PUTS[:]
st.write = lambda *a, **k: (_ for _ in ()).throw(OSError(errno.ENOSPC, "x"))
r = back(["portfolio"])
st.write = write
eq((r.status_code, r.json()["reason"], PUTS, c.get("/state/portfolio", headers=H).json()["doc"]), (503, "no-copy", [], {"objectives": ["y"]}), "today's copy can't be kept: nothing is put back")
FAIL["put"].add("bin-EXEC_DIV_FC")
save("orders", {"orders": {"z": 1}})
r = back(["portfolio", "EXEC-DIV-FC", "orders"])
j = r.json()
eq((r.status_code, j["reason"], j["done"], j["failed"], j["left"], j["message"], st.kind_of(j["before"])), (502, "save", ["portfolio"], "EXEC-DIV-FC", ["orders"], "JSONBin HTTP 500", "before"), "JSONBin refuses one part way: what went in, what didn't and the copy kept first are said")
eq([c.get(f"/state/{n}", headers=H).json()["doc"] for n in ("portfolio", "orders")], [{"objectives": ["a"]}, {"orders": {"z": 1}}], "and that is so")
FAIL["put"].clear()
eq((back(["EXEC-DIV-FC", "orders"]).status_code, c.get("/state/orders", headers=H).json()["doc"]), (200, {"orders": {"o": 1}}), "the rest goes in on a second try")
FAIL["get"].add("bin-ORDERS")
e0 = etag("orders")
bp._CACHE.pop("orders")
del PUTS[:]
eq((back(["portfolio", "orders"], {"orders": e0, "portfolio": etag("portfolio")}).json()["reason"], PUTS), ("unavailable", []), "one that can't be read now: nothing is put back")
FAIL["get"].clear()

eq([(r.status_code, r.json()["reason"]) for r in (back(["nope"], {"nope": "x"}), back(["gantt-view"], {"gantt-view": "x"}), back(["portfolio"], copy="2020-01-01"))], [(404, "missing")] * 3, "nothing to put back: no such document, one the copy lacks, no such copy")
for bad in ({}, {"docs": []}, {"docs": ["portfolio"]}, {"docs": [{"name": "portfolio"}]}, {"docs": [{"etag": "x"}]}, {"docs": "portfolio"}, [1]):
    eq(ask("POST", f"/backups/{night}/restore", None, bad).status_code, 400, f"not a request the page sends: {json.dumps(bad)}")
with zipfile.ZipFile(os.path.join(D, "2026-01-06.zip"), "w") as z:
    z.writestr("manifest.json", json.dumps({"docs": {"portfolio": {"file": "portfolio.json", "version": 1, "sum": "no"}}}))
    z.writestr("portfolio.json", json.dumps(body({"wrong": 1})))
eq((back(["portfolio"], copy="2026-01-06").status_code, c.get("/state/portfolio", headers=H).json()["doc"]), (409, {"objectives": ["a"]}), "a document that isn't as it was kept is never put back")

# a document that is gone comes back
D = world()
br.tick(time.time())
night = st.ids()[0]
del BINS["bin-ORDERS"]
bp._CACHE.clear()
eq((etag("orders"), back(["orders"], {"orders": "0"}).status_code), (bp._etag_for(0, "orders"), 200), "one whose bin was emptied is put back as a first version")
eq((c.get("/state/orders", headers=H).json()["version"], BINS["bin-ORDERS"]["doc"]), (1, {"orders": {"o": 1}}), "there again")
bp.BIN_FOR["ORPHAN"] = None
st.write("night", {"ORPHAN": body({})}, utc("2026-02-02 09:00"))
eq(back(["ORPHAN"], {"ORPHAN": "0"}, copy="2026-02-02").status_code, 404, "one this broker has no bin for can't be")
del bp.BIN_FOR["ORPHAN"]

# while it is going on
D = world()
br.tick(time.time())
night = st.ids()[0]
save("portfolio", {"objectives": ["later"]})
gate, seen = threading.Event(), threading.Event()


def slow(bin_id, payload):
    if bin_id == "bin-PORTFOLIO" and not gate.is_set():
        seen.set()
        gate.wait(5)
    fake_put(bin_id, payload)


e = {"portfolio": etag("portfolio")}
bp._jsonbin_put = slow
res = {}
ta = threading.Thread(target=lambda: res.update(a=back(["portfolio"], e).status_code))
ta.start()
seen.wait(5)
tb = threading.Thread(target=lambda: res.update(b=c.put("/state/portfolio", headers=dict(H, **{"If-Match": e["portfolio"]}), json={"doc": {"objectives": ["theirs"]}, "client": "calm-2"}).status_code))
tb.start()
eq((c.get("/state/portfolio", headers=H).json()["doc"], c.get("/state/orders", headers=H).status_code), ({"objectives": ["later"]}, 200), "while a document is being put back everyone still reads, and it is as it was until it is in")
gate.set()
ta.join(10)
tb.join(10)
bp._jsonbin_put = fake_put
eq((res, c.get("/state/portfolio", headers=H).json()["doc"]), ({"a": 200, "b": 412}, {"objectives": ["a"]}), "a save that arrives meanwhile waits its turn, and is refused as out of date")

# the run, a restore and a save at once, on a cold broker: none waits for another for good
D = world()
br.tick(time.time() - DAY)
night = st.ids()[0]
e = {n: bp._etag_for(v, n) for n, v in (("orders", 5), ("portfolio", 7), ("EXEC-DIV-FC", 3))}
bp._CACHE.clear()


def lag(bin_id):
    time.sleep(0.02)
    return fake_get(bin_id)


bp._jsonbin_get = lag
done = []
jobs = [lambda: br.tick(time.time()), lambda: back(["orders", "portfolio"], e), lambda: back(["EXEC-DIV-FC", "orders"], e), lambda: ask("POST", "/backups"),
        lambda: save("orders", {"orders": {"q": 1}}), lambda: ask("GET", "/backups")]
ts = [threading.Thread(target=lambda j=j: (j(), done.append(1)), daemon=True) for j in jobs]
[t.start() for t in ts]
[t.join(20) for t in ts]
bp._jsonbin_get = fake_get
eq(len(done), len(jobs), "six at once on a cold broker all finish")
ok(all(not x.get("broken") for x in st.entries()) and not [n for n in os.listdir(D) if n.startswith(".writing-")], "and every copy they left is whole")

ok(any("the copy of 2026-12-23 is kept; 10 old one(s) let go" in x for x in SAID) and any("wasn't taken (try 2): JSONBin timed out" in x for x in SAID)
   and any("put back portfolio, EXEC-DIV-FC, orders from the copy" in x for x in SAID), "the log says each night's copy, each failure and everything put back")
ok(not [x for x in SAID if "bin-" in x or TOKEN in x or SECRET in x or "No space left" in x], "never a bin's id, a key or a path")

shutil.rmtree(TMP, ignore_errors=True)
print("\n".join(out))
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} backup assertions green")
sys.exit(1 if fails else 0)

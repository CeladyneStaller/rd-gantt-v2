"""
The Analysis Portal's own sign-in, as the broker checks it (December 3, 2026): broker/auth_store.py (a Hub PIN
hashed the Hub's way, and the wrong ones counted) under broker/auth_routes.py (POST /auth/pin, POST /auth/check),
mounted on broker/broker.py's `app` and driven over HTTP in-process (FastAPI TestClient). The users bin is the
only thing faked: broker_patch._jsonbin_get answers from a bin built here.

The hashes it checks against were made by the Hub's own deriveHash, line for line in Node's WebCrypto (the
vectors below; and again live when Node is here), so a PIN set in the Hub is a PIN the broker takes.

    python signin_broker.test.py
"""
import base64
import hashlib
import importlib
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "auth_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/auth_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)

TOKEN = "test-token-not-a-secret"          # the broker token every page holds
SIGNIN = "test-signin-token-not-a-secret"  # the portal's server's
os.environ["ALLOWED_ORIGINS"] = "https://celadynestaller.github.io"
os.environ["BROKER_TOKEN"] = TOKEN
os.environ.pop("SIGNIN_TOKEN", None)
os.environ["USERS_BIN"] = "users-bin-for-tests"
for k in ("USAGE_DB", "USAGE_KEY", "USAGE_POST_TOKEN"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in ("broker", "broker_patch", "broker_core", "usage_routes", "usage_store", "auth_routes", "auth_store"):
    sys.modules.pop(m, None)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
routes = importlib.import_module("auth_routes")
store = importlib.import_module("auth_store")
from fastapi.testclient import TestClient  # noqa: E402

out, fails = [], 0


def ok(c, msg):
    global fails
    out.append(("ok   " if c else "FAIL ") + msg)
    if not c:
        fails += 1


def eq(got, want, msg):
    ok(got == want, msg + ("" if got == want else f"  (got {got!r}, want {want!r})"))


# ---- the Hub's hash ------------------------------------------------------------------------------------------
# [pin, salt (base64), iterations, the Hub's deriveHash] -- made by the Hub's function in Node's WebCrypto
HUB = [["1234", "AAECAwQFBgcICQoLDA0ODw==", 1000, "IkDqKiJ1SjxGEDVu+OTXrPJa8qw9LRGGbel6i3gSxSw="],
       ["000000", "Y2VsYWR5bmUtc2FsdCEh", 1, "piCT2sb4GuKpgvFolJhjIbB9UzANpXPmIOzKsvTPCrE="],
       ["pîn✓", "AAECAwQFBgc=", 5000, "5oGZYrgRmbIArlIRjK8oAg+5ce+InLTc5YBdZqMWaIU="],
       ["987654", "3q2+7wABAgMEBQYHCAkKCw==", 200000, "k9DuVTeCDJi2IAt0MENjM6T9LvaHgBoAEKpGajz174g="]]
NODE_REF = r"""
const { webcrypto: crypto } = require('crypto');
const b64ToBytes = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const bytesToB64 = (u) => Buffer.from(u).toString('base64');
async function deriveHash(pin, saltB64, iterations) {
  const salt = b64ToBytes(saltB64);
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, baseKey, 256);
  return bytesToB64(new Uint8Array(bits));
}
let buf = '';
process.stdin.on('data', (d) => { buf += d; });
process.stdin.on('end', async () => {
  const out = [];
  for (const [pin, salt, its] of JSON.parse(buf)) out.push([pin, salt, its, await deriveHash(pin, salt, its)]);
  process.stdout.write(JSON.stringify(out));
});
"""


def b64s(b):
    return base64.b64encode(b).decode("ascii")


for pin, salt, its, want in HUB:
    eq(b64s(store.derive(pin, base64.b64decode(salt), its)), want, f"the Hub's hash of {pin!r} ({its} rounds)")
node = shutil.which("node")
if node:
    cases = [["%06d" % (i * 7919 % 1000000), b64s(hashlib.sha256(b"salt%d" % i).digest()[: 8 + i]), 1 + i * 37] for i in range(8)]
    cases.append(["  spaced PIN  ", b64s(b"\xff" * 16), 3])
    p = subprocess.run([node, "-e", NODE_REF], input=json.dumps(cases), capture_output=True, text=True, timeout=120)
    ref = json.loads(p.stdout or "[]")
    eq([b64s(store.derive(a, base64.b64decode(s), n)) for a, s, n in cases], [r[3] for r in ref],
       "nine more PINs, salts and round counts: the Hub's function (in Node, now) and the broker agree")
else:
    out.append("note node not found: the live check against the Hub's function in Node was skipped")

# ---- reading what the users bin holds ------------------------------------------------------------------------
raw16 = bytes(range(16))
eq([store.b64(x) for x in (b64s(raw16), b64s(raw16).rstrip("="), base64.urlsafe_b64encode(raw16).decode(), " " + b64s(raw16) + "\n")],
   [raw16] * 4, "base64 read in either alphabet, padded or not, spaces around")
eq([store.b64(x) for x in ("", "   ", "@@@@", None, 1234, b"AAAA", ["AAAA"])], [None] * 7, "anything else is not base64")
eq([store.iterations_of(x) for x in (200000, 200000.0, 1, store.MAX_ITERATIONS)], [200000, 200000, 1, store.MAX_ITERATIONS],
   "round counts: whole numbers from 1 up")
eq([store.iterations_of(x) for x in (0, -5, 1.5, True, "200000", None, store.MAX_ITERATIONS + 1)], [None] * 7,
   "not round counts: zero, negative, fractions, true, text, nothing, more than the most")
eq([store.lock_ms(n) // 60000 for n in range(1, 11)], [15, 30, 60, 120, 240, 480, 960, 1440, 1440, 1440],
   "locks in a row: 15 minutes, doubling, at most a day")


def person(email, pin, its=1000, salt=None, **kw):
    salt = salt if salt is not None else hashlib.sha256(email.encode()).digest()[:16]
    u = {"email": email, "name": kw.pop("name", email.split("@")[0].title()), "orgRole": kw.pop("orgRole", "ic"),
         "role": "user", "leadOf": [], "leadUnits": [], "leadDivisions": [], "disabled": False,
         "pinHash": b64s(store.derive(pin, salt, its)), "salt": b64s(salt), "iterations": its}
    u.update(kw)
    return u


TORU = person("toru@celadyne.com", "4821", orgRole="lead", name="Toru Sato")
MAYA = person("Maya@Celadyne.com", "1111", name="Maya Ortiz")
GONE = person("former@celadyne.com", "2222", disabled=True)
NOPIN = dict(person("new@celadyne.com", "0000"), pinHash=None, salt=None)
URLSAFE = dict(person("url@celadyne.com", "7777"))
URLSAFE["pinHash"] = URLSAFE["pinHash"].replace("+", "-").replace("/", "_").rstrip("=")
TWICE = [person("dup@celadyne.com", "1000"), person("dup@celadyne.com", "2000")]
NAMELESS = person("anon@celadyne.com", "3333", name="   ", orgRole="")
USERS = [TORU, MAYA, GONE, NOPIN, URLSAFE, NAMELESS] + TWICE

eq(store.check_pin(USERS, "toru@celadyne.com", "4821"), TORU, "the right PIN: the person's record")
eq(store.check_pin(USERS, "  TORU@celadyne.COM ", "4821"), TORU, "the email as typed, case and spaces aside")
eq(store.check_pin(USERS, "maya@celadyne.com", "1111"), MAYA, "a record whose email has capitals")
eq(store.check_pin(USERS, "url@celadyne.com", "7777"), URLSAFE, "a hash kept in the URL alphabet without padding")
eq([store.check_pin(USERS, "toru@celadyne.com", p) for p in ("4822", "", " 4821", "4821 ", "48210")], [None] * 5,
   "a wrong PIN, an empty one, or the right one with anything added: no")
eq(store.check_pin(USERS, "former@celadyne.com", "2222"), None, "disabled, with the right PIN: no")
eq(store.check_pin(USERS, "new@celadyne.com", "0000"), None, "no PIN set: no")
eq(store.check_pin(USERS, "nobody@celadyne.com", "4821"), None, "an email not in the bin: no")
eq([store.check_pin(USERS, "dup@celadyne.com", p) is not None for p in ("1000", "2000")], [True, False],
   "two records with one email: the first, as the Hub finds it")
eq([store.check_pin(USERS, "toru@celadyne.com", "4821") is None for _ in range(1)] + [
    store.check_pin([dict(TORU, iterations=x)], "toru@celadyne.com", "4821") for x in (None, 0, "1000", store.MAX_ITERATIONS + 1)],
   [False, None, None, None, None], "a record whose round count is missing, zero, text or too many: no")
eq(store.check_pin([dict(TORU, salt="not base64!")], "toru@celadyne.com", "4821"), None, "a salt that isn't base64: no")
eq(store.check_pin([dict(TORU, pinHash=TORU["pinHash"][:-8])], "toru@celadyne.com", "4821"), None, "a cut-short hash: no")
eq(store.check_pin(None, "toru@celadyne.com", "4821"), None, "no records at all: no")
eq(store.find_user([None, "x", {"email": 5}, TORU], "toru@celadyne.com"), TORU, "records that aren't people are passed over")

# the same work, whoever is asked about: an unknown email costs a hash as long as a real one
SLOW = [person("slow@celadyne.com", "1357", its=60000)]
eq(store.stand_in_iterations(SLOW), 60000, "the stand-in hash costs what the bin's records cost")
eq(store.stand_in_iterations([{"email": "x"}, "y"]), store.DEFAULT_ITERATIONS, "with no record to copy, the usual cost")


def took(email, pin):
    t = time.perf_counter()
    store.check_pin(SLOW, email, pin)
    return time.perf_counter() - t


wrong = min(took("slow@celadyne.com", "0000") for _ in range(3))
unknown = min(took("nobody@celadyne.com", "0000") for _ in range(3))
ok(unknown > 0.6 * wrong, f"an unknown email takes about as long as a wrong PIN ({unknown * 1000:.0f} ms, {wrong * 1000:.0f} ms)")

# ---- the counts --------------------------------------------------------------------------------------------
M = 60000
L = store.Locks()
t0 = 1_800_000_000_000
seen = [L.wrong("a@x.com", "1.1.1.1", t0 + i) for i in range(4)]
eq(seen, [{"left": n, "lockMs": 15 * M} for n in (4, 3, 2, 1)], "four wrong PINs: 4, 3, 2, then 1 more try before a 15-minute lock")
eq(L.refused("a@x.com", "1.1.1.1", t0 + 5), None, "not refused before the fifth")
eq(L.wrong("a@x.com", "1.1.1.1", t0 + 10), {"locked": "email", "until": t0 + 10 + 15 * M}, "the fifth: locked for 15 minutes")
eq(L.refused("a@x.com", "9.9.9.9", t0 + 11), ("email", t0 + 10 + 15 * M), "while locked: refused, from any address")
eq(L.refused("A@X.COM".lower(), "1.1.1.1", t0 + 15 * M + 9), ("email", t0 + 10 + 15 * M), "until the lock's end")
eq(L.refused("a@x.com", "1.1.1.1", t0 + 15 * M + 10), None, "then open again")
eq(L.refused("b@x.com", "1.1.1.1", t0 + 12), None, "another email from the same address: not refused")
seen = [L.wrong("a@x.com", "1.1.1.1", t0 + 16 * M + i) for i in range(5)]
eq(seen[0], {"left": 4, "lockMs": 30 * M}, "after a lock, five more tries, and the next lock is twice as long")
eq(seen[-1], {"locked": "email", "until": t0 + 16 * M + 4 + 30 * M}, "the second lock: 30 minutes")
L.right("a@x.com")
eq(L.wrong("a@x.com", "1.1.1.1", t0 + 50 * M), {"left": 4, "lockMs": 15 * M}, "a right PIN clears the count and the locks")
L2 = store.Locks()
for i in range(5):
    L2.wrong("c@x.com", "", t0 + i)
eq(L2.wrong("c@x.com", "", t0 + 15 * M + 10), {"left": 4, "lockMs": 30 * M}, "the locks are remembered between tries")
eq(L2.wrong("c@x.com", "", t0 + 15 * M + 10 + 24 * 60 * M), {"left": 4, "lockMs": 15 * M}, "a day with no wrong PIN clears them")
L3 = store.Locks()
for i in range(7):
    for k in range(5):
        r = L3.wrong("d@x.com", "", t0 + i * 2 * 24 * 60 * M // 3 + k)
eq(r, {"locked": "email", "until": t0 + 6 * 2 * 24 * 60 * M // 3 + 4 + 960 * M}, "the seventh lock in a row: 16 hours")
r = [L3.wrong("d@x.com", "", t0 + 6 * 2 * 24 * 60 * M // 3 + 961 * M + k) for k in range(5)][-1]
eq(r["until"] - (t0 + 6 * 2 * 24 * 60 * M // 3 + 961 * M + 4), 1440 * M, "the eighth and after: a day")

# by network address: 20 wrong tries in an hour, whatever the emails
L4 = store.Locks()
seen = [L4.wrong("p%d@x.com" % i, "2.2.2.2", t0 + i * M) for i in range(20)]
eq(seen[18], {"left": 4, "lockMs": 15 * M}, "nineteen wrong tries from one address, each a new email: nothing locked")
eq(seen[19], {"locked": "addr", "until": t0 + 60 * M}, "the twentieth in the hour: the address is locked until the first is an hour old")
eq(L4.refused("someone@x.com", "2.2.2.2", t0 + 59 * M), ("addr", t0 + 60 * M), "any email from that address: refused")
eq(L4.refused("someone@x.com", "3.3.3.3", t0 + 59 * M), None, "from another address: not refused")
eq(L4.refused("someone@x.com", "2.2.2.2", t0 + 60 * M), None, "an hour after the first: open (19 in the last hour)")
eq(L4.wrong("q@x.com", "2.2.2.2", t0 + 60 * M), {"locked": "addr", "until": t0 + 61 * M}, "and 20 again with one more")
L5 = store.Locks()
eq([L5.wrong("r%d@x.com" % i, "", t0 + i)["left"] for i in range(30)], [4] * 30, "no address passed on: no limit by address")
eq(L5.refused("r0@x.com", "", t0 + 40), None, "and nothing refused for it")
L6 = store.Locks()
L6.wrong("s@x.com", "4.4.4.4", t0)
L6.refused("x@x.com", "", t0 + 2 * 24 * 60 * M)
eq((L6.emails, L6.addrs), ({}, {}), "a day on, what no longer counts is forgotten")
L6.wrong("s@x.com", "4.4.4.4", t0 + 2 * 24 * 60 * M + 1)
L6.refused("x@x.com", "", t0 + 2 * 24 * 60 * M + 2)
eq((len(L6.emails), len(L6.addrs)), (1, 1), "but not what still counts")
L7 = store.Locks()
for i in range(3):
    L7.wrong("e@x.com", "", t0 + i)
L7.refused("other@x.com", "", t0 + 2 * 60 * M)
eq(L7.wrong("e@x.com", "", t0 + 2 * 60 * M + 1), {"left": 1, "lockMs": 15 * M}, "two quiet hours on: the count still stands")

# the users bin, read through a short cache
reads = []
U = store.Users(lambda: reads.append(1) or [TORU])
U.get(t0)
U.get(t0 + store.USERS_TTL_MS - 1)
eq(len(reads), 1, "two sign-ins within 30 seconds: one read of the users bin")
U.get(t0 + store.USERS_TTL_MS)
eq(len(reads), 2, "30 seconds on: read again, so a PIN changed in the Hub counts")
fail_once = {"n": 0}


def flaky():
    fail_once["n"] += 1
    if fail_once["n"] == 1:
        raise RuntimeError("away")
    return [MAYA]


U2 = store.Users(flaky)
try:
    U2.get(t0)
    ok(False, "a failed read raises")
except RuntimeError:
    ok(True, "a failed read raises")
eq(U2.get(t0 + 1), [MAYA], "and isn't kept: the next try reads again")

# ---- the routes --------------------------------------------------------------------------------------------
BIN = {"record": {"users": USERS}}
STATE = {"mode": "ok", "reads": 0}


def fake_get(bin_id):
    STATE["reads"] += 1
    if bin_id != "users-bin-for-tests":
        raise AssertionError("read another bin: " + bin_id)
    if STATE["mode"] == "fail":
        raise bp.JSONBinError("JSONBin 500")
    if STATE["mode"] == "404":
        return None
    if STATE["mode"] == "bad":
        return {"record": {"people": []}}
    return json.loads(json.dumps(BIN))


bp._jsonbin_get = fake_get
T = TestClient(broker.app, raise_server_exceptions=False)
SIGN = {"Authorization": "Bearer " + SIGNIN}
PAGE = {"Authorization": "Bearer " + TOKEN}


def fresh():
    routes.LOCKS = store.Locks()
    routes.USERS = store.Users(routes._read_users)


def pin(email, p, addr="10.0.0.1", headers=SIGN):
    return T.post("/auth/pin", json={"email": email, "pin": p, "addr": addr}, headers=headers)


def check(email, headers=SIGN):
    return T.post("/auth/check", json={"email": email}, headers=headers)


r = pin("toru@celadyne.com", "4821")
eq((r.status_code, r.json().get("detail")), (503, "sign-in not configured"), "no SIGNIN_TOKEN: /auth/pin answers 503")
eq(check("toru@celadyne.com").status_code, 503, "and /auth/check")
eq(T.get("/health").json().get("signin"), False, "/health: sign-in not set up")
os.environ["SIGNIN_TOKEN"] = SIGNIN
eq(T.get("/health").json().get("signin"), True, "/health: set up, with the token and the users bin")
os.environ["USERS_BIN"] = ""
eq(T.get("/health").json().get("signin"), False, "/health: not without the users bin")
os.environ["USERS_BIN"] = "users-bin-for-tests"
ok("pinHash" not in json.dumps(T.get("/health").json()), "/health shows nothing of the bin")
eq([pin("toru@celadyne.com", "4821", headers=h).status_code for h in (PAGE, {}, {"Authorization": "Bearer nope"},
                                                                      {"Authorization": SIGNIN})], [401] * 4,
   "the page token, none, a wrong one, or the right one without Bearer: 401")
eq(check("toru@celadyne.com", headers=PAGE).status_code, 401, "/auth/check: the page token can't call it either")
fresh()
STATE["reads"] = 0
r = pin("toru@celadyne.com", "4821")
eq((r.status_code, r.json()), (200, {"ok": True, "email": "toru@celadyne.com", "name": "Toru Sato", "orgRole": "lead"}),
   "the right PIN: 200, the person's email, name and role")
body = r.text
ok(not any(k in body for k in ("pinHash", "salt", "iterations", TORU["pinHash"], TORU["salt"])), "and nothing of the PIN's record")
eq(pin("MAYA@celadyne.com", "1111").json()["email"], "maya@celadyne.com", "the email answered in lower case")
eq(pin("url@celadyne.com", "7777").json(), {"ok": True, "email": "url@celadyne.com", "name": "Url", "orgRole": "ic"},
   "a hash in the URL alphabet: taken")
eq(pin("anon@celadyne.com", "3333").json(), {"ok": True, "email": "anon@celadyne.com", "name": None, "orgRole": None},
   "no name or role in the bin: none answered (the portal shows the email)")
eq(STATE["reads"], 1, "four sign-ins at once: the users bin read once")
r = pin("toru@celadyne.com", "1234")
eq((r.status_code, r.json()), (401, {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15}),
   "a wrong PIN: 401, 4 tries left before a 15-minute lock")
eq(pin("nobody@celadyne.com", "1234").json(), {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15},
   "an email not in the bin: the same answer")
eq(pin("former@celadyne.com", "2222").json(), {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15},
   "disabled, with the right PIN: the same answer")
eq(pin("new@celadyne.com", "0000").json(), {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15},
   "no PIN set: the same answer")
seen = [pin("toru@celadyne.com", "1234") for _ in range(4)]
eq([x.json().get("left") for x in seen[:3]], [3, 2, 1], "then 3, 2, 1 left")
r = seen[3]
until = r.json().get("until", 0)
eq((r.status_code, r.json().get("reason"), r.json().get("scope")), (429, "locked", "email"), "the fifth wrong PIN: 429, the email locked")
ok(abs(until - (time.time() * 1000 + 15 * 60000)) < 5000, "until 15 minutes from now")
r = pin("toru@celadyne.com", "4821", addr="10.9.9.9")
eq((r.status_code, r.json()), (429, {"ok": False, "reason": "locked", "scope": "email", "until": until}),
   "while locked, the right PIN, from another address: refused, unchecked")
STATE["reads"] = 0
eq(pin("maya@celadyne.com", "1111").status_code, 200, "another person, meanwhile: signs in")
fresh()
seen = [pin(e, "1234", addr="10.3.%d.1" % i).json() for i, e in enumerate(("toru@celadyne.com", "TORU@celadyne.com", " Toru@Celadyne.com ", "toru@CELADYNE.com", "toru@celadyne.com "))]
eq([x.get("left") or x.get("scope") for x in seen], [4, 3, 2, 1, "email"], "one email however it is typed, from five addresses: one count, locked at five")
fresh()
for _ in range(4):
    pin("maya@celadyne.com", "0000")
eq(pin("maya@celadyne.com", "1111").status_code, 200, "four wrong PINs, then the right one: signed in")
eq(pin("maya@celadyne.com", "0000").json().get("left"), 4, "and the count starts again")
fresh()
for i in range(19):
    pin("guess%d@celadyne.com" % i, "0000", addr="10.6.6.6")
r = pin("guess19@celadyne.com", "0000", addr="10.6.6.6")
eq((r.status_code, r.json().get("scope")), (429, "addr"), "twenty wrong tries in an hour from one address: 429, the address locked")
eq(pin("toru@celadyne.com", "4821", addr="10.6.6.6").json().get("scope"), "addr", "then even the right PIN from there: refused")
eq(pin("toru@celadyne.com", "4821", addr="10.7.7.7").status_code, 200, "from another address: signs in")
fresh()
STATE["mode"] = "fail"
r = pin("toru@celadyne.com", "1234")
eq((r.status_code, r.json()), (503, {"ok": False, "reason": "unavailable"}), "the users bin unreadable: 503, unavailable")
STATE["mode"] = "404"
eq(pin("toru@celadyne.com", "1234").status_code, 503, "the users bin missing: 503")
STATE["mode"] = "bad"
eq(pin("toru@celadyne.com", "1234").status_code, 503, "a bin with no list of users: 503, not every try wrong")
STATE["mode"] = "ok"
eq(pin("toru@celadyne.com", "1234").json().get("left"), 4, "tries that couldn't be checked weren't counted")
eq(check("toru@celadyne.com").json(), {"ok": True, "active": True, "email": "toru@celadyne.com", "name": "Toru Sato", "orgRole": "lead"},
   "/auth/check: on the roster, active, with name and role")
eq(check(" MAYA@celadyne.com").json()["active"], True, "/auth/check: the email as given")
eq(check("former@celadyne.com").json()["active"], False, "/auth/check: disabled, not active")
eq(check("nobody@celadyne.com").json(), {"ok": True, "active": False, "email": "nobody@celadyne.com", "name": None, "orgRole": None},
   "/auth/check: not in the bin, not active")
ok("pinHash" not in check("toru@celadyne.com").text, "/auth/check: nothing of the PIN's record")
fresh()
STATE["mode"] = "fail"
eq((check("toru@celadyne.com").status_code, check("toru@celadyne.com").json()), (503, {"ok": False, "reason": "unavailable"}),
   "/auth/check: the users bin unreadable: 503, unavailable")
STATE["mode"] = "ok"
bad = [T.post("/auth/pin", json=b, headers=SIGN).status_code for b in (
    {"pin": "4821"}, {"email": "toru@celadyne.com"}, {"email": "", "pin": "4821"}, {"email": "   ", "pin": "4821"},
    {"email": 5, "pin": "4821"}, {"email": "toru@celadyne.com", "pin": 4821}, {"email": "toru@celadyne.com", "pin": ""},
    {"email": "toru@celadyne.com", "pin": "1" * 129}, {"email": "t" * 321, "pin": "4821"}, ["toru@celadyne.com", "4821"], "toru")]
eq(bad, [400] * 11, "no email, no PIN, empty, not text, too long, not an object: 400")
eq(T.post("/auth/check", json={}, headers=SIGN).status_code, 400, "/auth/check without an email: 400")
eq(pin("toru@celadyne.com", "1234").json().get("left"), 4, "and none of those counted")
r = pin("toru@celadyne.com", "4821", addr="x" * 65)
eq(r.status_code, 200, "an address that is too long is taken as none")
r = T.get("/auth/pin", headers=SIGN)
eq(r.status_code, 405, "GET /auth/pin: not allowed (405)")

print("\n".join(out))
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} sign-in broker assertions green")
sys.exit(1 if fails else 0)

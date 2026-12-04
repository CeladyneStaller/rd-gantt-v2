"""
The Hub's sign-in, its users and its shared settings, as the broker keeps them (December 3, 2026):
broker/hub_store.py (the rules, no I/O) under broker/hub_routes.py (/hub/*), with broker/auth_store.py's PINs and
wrong-PIN counts shared with the portal's sign-in (broker/auth_routes.py, whose /auth/check now ends a portal sign-in
older than a PIN change), and ops/hub_first_admin.py. Engine first, then every route over HTTP in-process (FastAPI
TestClient). Only JSONBin is faked: broker_patch._jsonbin_get and _jsonbin_put answer from bins kept here.

    python hub_broker.test.py
"""
import base64
import copy
import hashlib
import importlib
import json
import os
import shutil
import subprocess
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("RD_SRC") or HERE
BROKER_DIR = next((d for d in (os.path.join(ROOT, "broker"), os.path.join(HERE, "broker"))
                   if os.path.exists(os.path.join(d, "hub_routes.py"))), None)
if not BROKER_DIR:
    print("FAIL could not find broker/hub_routes.py (the deployed broker) under " + ROOT)
    sys.exit(1)
OPS_DIR = os.path.join(os.path.dirname(BROKER_DIR), "ops")

TOKEN = "test-broker-token-not-a-secret"
SIGNIN = "test-signin-token-not-a-secret"
SECRET = "test-hub-session-secret-not-a-real-one-0123456789"
os.environ["ALLOWED_ORIGINS"] = "https://celadynestaller.github.io"
os.environ["BROKER_TOKEN"] = TOKEN
os.environ["SIGNIN_TOKEN"] = SIGNIN
os.environ["USERS_BIN"] = "users-bin"
os.environ["HUB_CONFIG_BIN"] = "settings-bin"
os.environ.pop("HUB_SESSION_SECRET", None)
for k in ("USAGE_DB", "USAGE_KEY", "USAGE_POST_TOKEN"):
    os.environ.pop(k, None)
sys.path.insert(0, BROKER_DIR)
for m in ("broker", "broker_patch", "broker_core", "usage_routes", "usage_store", "auth_routes", "auth_store",
          "hub_routes", "hub_store", "hub_first_admin"):
    sys.modules.pop(m, None)
broker = importlib.import_module("broker")
bp = importlib.import_module("broker_patch")
store = importlib.import_module("auth_store")
hs = importlib.import_module("hub_store")
auth = importlib.import_module("auth_routes")
hub = importlib.import_module("hub_routes")
sys.path.insert(0, OPS_DIR)
setup = importlib.import_module("hub_first_admin")
from fastapi.testclient import TestClient  # noqa: E402

out, fails = [], 0


def ok(c, msg):
    global fails
    out.append(("ok   " if c else "FAIL ") + msg)
    if not c:
        fails += 1


def eq(got, want, msg):
    ok(got == want, msg + ("" if got == want else f"  (got {got!r}, want {want!r})"))


def b64s(b):
    return base64.b64encode(b).decode("ascii")


T0 = 1_800_000_000_000
DAY = 24 * 60 * 60 * 1000

# ---- tokens ----------------------------------------------------------------------------------------------------------
tok = hs.sign("toru@celadyne.com", T0, T0 + DAY, SECRET)
eq(tok.split(".")[0], "hub1", "a token starts hub1.")
eq(len(tok.split(".")), 3, "and has three parts")
eq(hs.read(tok, SECRET, T0 + 5), {"e": "toru@celadyne.com", "i": T0, "x": T0 + DAY}, "read back: email, issued, expires")
eq(hs.read(tok, SECRET, T0 + DAY - 1), {"e": "toru@celadyne.com", "i": T0, "x": T0 + DAY}, "good until the last ms")
eq(hs.read(tok, SECRET, T0 + DAY), None, "and not at its end")
eq(hs.read(tok, SECRET + "x", T0), None, "another secret: no")
eq(hs.read(tok, "  " + SECRET + "  ", T0) is not None, True, "the secret's spaces aside, as it is read from the setting")
head, body, mac = tok.split(".")
forged = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
forged["e"] = "admin@celadyne.com"
fbody = base64.urlsafe_b64encode(json.dumps(forged).encode()).rstrip(b"=").decode()
eq(hs.read(".".join((head, fbody, mac)), SECRET, T0), None, "another email under the old signature: no")
eq(hs.read(".".join(("hub2", body, mac)), SECRET, T0), None, "another prefix: no")
eq(hs.read(".".join((head, body, mac[:-2])), SECRET, T0), None, "a cut signature: no")
eq([hs.read(x, SECRET, T0) for x in (None, "", 5, "hub1", "hub1..", tok + ".x", "a" * 3000, tok.replace(".", "!"))],
   [None] * 8, "nothing, empty, not text, too few or many parts, too long: no")
long_tok = hs.sign("x" * 1600 + "@celadyne.com", T0, T0 + DAY, SECRET)
eq((len(long_tok) > hs.TOKEN_MAX, hs.read(long_tok, SECRET, T0)), (True, None), "even one this secret signed, if over 2,048 characters")
for claims, what in (({"e": "", "i": T0, "x": T0 + 5}, "an empty email"), ({"e": "a@b", "i": True, "x": T0 + 5}, "true for a time"),
                     ({"e": "a@b", "i": "1", "x": T0 + 5}, "a time as text"), ({"i": T0, "x": T0 + 5}, "no email"),
                     ({"e": "a@b", "i": T0, "x": 1.5e15}, "a fraction"), ([1, 2], "not an object")):
    b2 = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=").decode()
    eq(hs.read("hub1." + b2 + "." + hs._b64u(hs._mac("hub1." + b2, SECRET)), SECRET, T0), None, "signed but " + what + ": no")
b3 = hs._b64u(b"\xff\xfe not json")
eq(hs.read("hub1." + b3 + "." + hs._b64u(hs._mac("hub1." + b3, SECRET)), SECRET, T0), None, "signed but not JSON: no")
eq([hs.secret_ok(s) for s in (SECRET, "x" * 32, " " * 40, "x" * 31, None, 32)], [True, True, False, False, False, False],
   "a secret signs with 32 characters or more")
eq([hs.lifetime_ms(True), hs.lifetime_ms(False)], [30 * DAY, DAY], "remembered: 30 days; not: a day")

# ---- whose sign-in still stands ------------------------------------------------------------------------------------
RIKA = {"email": "Rika@celadyne.com", "role": "user"}
eq(hs.session_user([RIKA], {"e": "rika@celadyne.com", "i": T0}), RIKA, "a sign-in stands for a person in the bin")
eq(hs.session_user([dict(RIKA, disabled=True)], {"e": "rika@celadyne.com", "i": T0}), None, "not once they're disabled")
eq(hs.session_user([], {"e": "rika@celadyne.com", "i": T0}), None, "nor once they're gone")
eq([hs.session_user([dict(RIKA, sessionsFrom=T0 + d)], {"e": "rika@celadyne.com", "i": T0}) is not None for d in (-1, 0, 1)],
   [True, True, False], "a PIN change or reset after it began ends it; at or before, it stands")
eq(hs.session_user([dict(RIKA, sessionsFrom="soon")], {"e": "rika@celadyne.com", "i": T0}) is not None, True,
   "a sessionsFrom that isn't a time is passed over")
eq([hs.active_since(dict(RIKA, sessionsFrom=T0), i) for i in (T0 - 1, T0, 0)], [False, True, False],
   "the portal's check: older than the change, ended; a sign-in that doesn't say, ended")
eq([hs.active_since(RIKA, 0), hs.active_since(dict(RIKA, disabled=True), T0)], [True, False],
   "no change ever: stands; disabled: ended")
FULL = {"email": "a@b.c", "role": "admin", "pinHash": "h", "salt": "s", "iterations": 9, "sessionsFrom": 1,
        "configuredTiles": [1], "boardPrefs": {}, "lastLogin": 5, "custom": "kept"}
eq(hs.project(FULL), {"email": "a@b.c", "role": "admin", "configuredTiles": [1], "boardPrefs": {}, "lastLogin": 5,
                      "custom": "kept"}, "the page's copy: no hash, salt, rounds or sessionsFrom; everything else as kept")
ok(FULL["pinHash"] == "h", "and the record itself is untouched")

# ---- PINs ------------------------------------------------------------------------------------------------------------
eq([hs.pin_problem(p) for p in ("123456", "1" * 12, "12345", "1" * 13, "", None, 123456, "abcdef")],
   [None, None, "short", "long", "missing", "missing", "missing", None], "a PIN is 6 to 12 characters, as the Hub's boxes")
np = store.new_pin("246810", iterations=1000, salt=bytes(range(16)))
eq(np, {"pinHash": b64s(store.derive("246810", bytes(range(16)), 1000)), "salt": b64s(bytes(range(16))), "iterations": 1000},
   "a new PIN: standard base64 hash and salt, and its rounds")
np2 = store.new_pin("246810")
eq((len(base64.b64decode(np2["salt"])), np2["iterations"], np2["salt"].endswith("=")), (16, 200000, True),
   "by default: 16 random salt bytes and 200,000 rounds, padded, as the Hub made them")
ok(store.new_pin("246810")["salt"] != np2["salt"], "each new PIN gets its own salt")
eq(store.check_pin([dict({"email": "n@c.com"}, **np2)], "n@c.com", "246810") is not None, True,
   "a PIN the broker sets is a PIN it takes")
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
  const rec = JSON.parse(buf);
  process.stdout.write(JSON.stringify(await deriveHash(rec.pin, rec.salt, rec.iterations) === rec.pinHash));
});
"""
node = shutil.which("node")
if node:
    p = subprocess.run([node, "-e", NODE_REF], input=json.dumps(dict(np2, pin="246810")), capture_output=True, text=True, timeout=120)
    eq(p.stdout.strip(), "true", "and the Hub's own deriveHash (in Node, now) takes it: a PIN reset here works in the old Hub")
else:
    out.append("note node not found: the live check against the Hub's function in Node was skipped")

# ---- settings a person saves ---------------------------------------------------------------------------------------
eq(hs.prefs_change({"boardPrefs": {"b1": {"hidden": ["w"]}}, "configuredTiles": [{"objectiveId": "7"}]}),
   ({"boardPrefs": {"b1": {"hidden": ["w"]}}, "configuredTiles": [{"objectiveId": "7"}]}, None), "two settings at once")
eq([hs.prefs_change({k: v})[1] is None for k, v in (("groupingConfig", {"projects": []}), ("leadershipViewFilter", ["kpi"]),
                                                    ("sectionDefaults", {"projects": "collapsed"}))], [True] * 3,
   "each of the five, in its own shape")
eq([hs.prefs_change(b)[1] for b in ({"role": "admin"}, {"pinHash": "x"}, {"configuredTiles": {}}, {"boardPrefs": []},
                                    {}, None, [1], {"sectionDefaults": {"x": "y" * 70000}})],
   ["role: not a setting of yours", "pinHash: not a setting of yours", "configuredTiles: a list", "boardPrefs: an object",
    "nothing to save", "nothing to save", "nothing to save", "sectionDefaults: too large"],
   "not a setting (a role, a hash), the wrong shape, nothing, or too large: refused, with why")

# ---- roles, the one CTO and CEO, the last admin --------------------------------------------------------------------
GOOD = {"role": "user", "orgRole": "lead", "leadDivisions": ["DIV-FC"], "leadUnits": []}
eq(hs.roles_change(GOOD), (GOOD, None), "roles as the Hub's boxes send them")
eq([hs.roles_change(dict(GOOD, **c))[1] for c in ({"role": "owner"}, {"orgRole": "vp"}, {"leadDivisions": "DIV-FC"},
                                                 {"leadUnits": [""]}, {"leadDivisions": ["x" * 121]},
                                                 {"leadUnits": ["u"] * 201}, {"role": None})],
   ["role: admin or user", "orgRole: ic, lead, cto or ceo", "leadDivisions: a list of ids", "leadUnits: a list of ids",
    "leadDivisions: a list of ids", "leadUnits: a list of ids", "role: admin or user"], "anything else refused, with why")
eq(hs.roles_change(["x"])[1], "not an object", "not an object")
crew = [{"email": "a@c.com", "orgRole": "cto", "leadDivisions": ["d"], "leadUnits": ["u"]},
        {"email": "b@c.com", "orgRole": "ceo", "leadDivisions": ["e"], "leadUnits": ["v"]},
        {"email": "c@c.com", "orgRole": "lead", "leadDivisions": ["f"], "leadUnits": []}]
eq(hs.demote_others(crew, "c@c.com", "cto"), ["a@c.com"], "a new CTO: the old one moves back")
eq(crew[0], {"email": "a@c.com", "orgRole": "ic", "leadDivisions": [], "leadUnits": []}, "to individual contributor, both scopes cleared")
eq((crew[1]["orgRole"], crew[2]["orgRole"]), ("ceo", "lead"), "the CEO and the lead untouched")
eq(hs.demote_others(crew, "B@c.com", "ceo"), [], "the CEO made CEO again: nobody moves")
eq(hs.demote_others(crew, "c@c.com", "lead"), [], "a lead: nobody moves")
eq([hs.has_admin(x) for x in ([{"email": "a", "role": "admin"}], [{"email": "a", "role": "admin", "disabled": True}],
                              [{"email": "a", "role": "user"}], [{"email": "", "role": "admin"}], [], ["admin"])],
   [True, False, False, False, False, False], "someone can still manage the Hub: an admin who isn't disabled")
eq([hs.accounts(x) for x in ([{"email": "a@c"}], [], [{"email": " "}], [None, 5])], [True, False, False, False],
   "any account at all")
nu = hs.new_user(" New@Celadyne.com ", {"pinHash": "h", "salt": "s", "iterations": 9}, GOOD, T0)
eq(list(nu), ["email", "role", "orgRole", "leadDivisions", "leadUnits", "pinHash", "salt", "iterations", "configuredTiles",
              "groupingConfig", "leadershipViewFilter", "createdAt", "lastLogin", "disabled"],
   "a new record has the Hub's createUserRecord fields, in its order")
eq((nu["email"], nu["groupingConfig"], nu["leadershipViewFilter"], nu["createdAt"], nu["lastLogin"], nu["disabled"]),
   ("new@celadyne.com", {"projects": [], "leadership": []}, ["objective"], T0, None, False), "and its defaults")
dup = [{"email": "x@c.com"}, {"email": "X@c.com "}, {"email": "y@c.com"}, "junk"]
eq((hs.remove(dup, "x@c.com"), dup), (2, [{"email": "y@c.com"}, "junk"]), "removing takes every record with that email")
eq(hs.remove(dup, "z@c.com"), 0, "nobody with that email: nothing taken")

# ---- the Hub's shared settings --------------------------------------------------------------------------------------
TR = [{"id": "fc", "name": "Fuel cells", "divisionId": "DIV-FC"}]
eq(hs.settings_change({"trackers": TR, "activeQuarter": "2026Q4"}), ({"trackers": TR, "activeQuarter": "2026Q4"}, None),
   "division links and the pinned quarter")
eq(hs.settings_change({"activeQuarter": ""}), ({"activeQuarter": ""}, None), "'' follows the calendar")
eq([hs.settings_change(b)[1] for b in ({"activeQuarter": "2026Q5"}, {"activeQuarter": "Q3"}, {"trackers": {}},
                                       {"trackers": ["x"]}, {"brokerToken": "t"}, {"brokerUrl": "u"}, {}, None,
                                       {"trackers": [{"n": "x" * 300000}]})],
   ["activeQuarter: like 2026Q3, or empty", "activeQuarter: like 2026Q3, or empty", "trackers: a list of objects",
    "trackers: a list of objects", "brokerToken: not a setting the Hub's screens change",
    "brokerUrl: not a setting the Hub's screens change", "nothing to save", "nothing to save", "too large"],
   "anything else, the broker token and address included: refused")
STORED = {"version": 3, "brokerUrl": "https://b", "brokerToken": "old-token", "trackers": [], "executionAppUrl": "e"}
m = hs.merged_settings(STORED, {"trackers": TR}, "corey@celadyne.com", "2026-12-03T00:00:00.000Z")
eq(m, {"version": 3, "brokerUrl": "https://b", "trackers": TR, "executionAppUrl": "e", "updatedAt": "2026-12-03T00:00:00.000Z",
       "updatedBy": "corey@celadyne.com"}, "a save merges, drops the bin's copy of the token, and says who and when")
eq(hs.merged_settings(None, {"activeQuarter": ""}, "a", "t")["version"], 1, "a first save starts at version 1")
eq(hs.served_settings(STORED, "new-token")["brokerToken"], "new-token", "served with the broker's own token")
eq(hs.served_settings(STORED, "")["brokerToken"] if "brokerToken" in hs.served_settings(STORED, "") else None, None,
   "a broker with no token set hands out none, not the bin's old one")
eq(hs.served_settings(None, "t"), {"brokerToken": "t"}, "nothing stored yet: just the token")
ok(STORED["brokerToken"] == "old-token", "the stored settings themselves untouched")

# ---- the users cache takes what the broker wrote ---------------------------------------------------------------------
reads = []
cache = store.Users(lambda: reads.append(1) or ["read"])
cache.get(T0)
cache.put(["written"], T0 + store.USERS_TTL_MS - 5)
eq((cache.get(T0 + store.USERS_TTL_MS + 1), len(reads)), (["written"], 1),
   "after a write the cache serves it, without reading again, for 30 seconds from the write")
eq(cache.get(T0 + 2 * store.USERS_TTL_MS - 5), ["read"], "and reads again 30 seconds on")


# ---- the routes -------------------------------------------------------------------------------------------------------
def person(email, pin, role="user", its=1000, **kw):
    salt = hashlib.sha256(email.encode()).digest()[:16]
    u = {"email": email, "role": role, "orgRole": kw.pop("orgRole", "ic"), "leadDivisions": [], "leadUnits": [],
         "pinHash": b64s(store.derive(pin, salt, its)), "salt": b64s(salt), "iterations": its,
         "configuredTiles": [{"objectiveId": "1", "viewType": "objective", "name": ""}], "boardPrefs": {},
         "groupingConfig": {"projects": [], "leadership": []}, "leadershipViewFilter": ["objective"], "createdAt": T0,
         "lastLogin": None, "disabled": False, "assignedObjectives": ["legacy"]}
    u.update(kw)
    return u


def people():
    return [person("corey@celadyne.com", "135792", role="admin", orgRole="cto", name="Corey"),
            person("alex@celadyne.com", "246810", orgRole="lead", leadDivisions=["DIV-FC"]),
            person("sam@celadyne.com", "111111"),
            person("jordan@celadyne.com", "222222", disabled=True)]


BINS = {}
FAKE = {"get": "ok", "put": "ok", "puts": 0, "gets": 0, "slow": 0}


def fake_get(bin_id):
    FAKE["gets"] += 1
    if FAKE["get"] == "fail":
        raise bp.JSONBinError("JSONBin 500")
    if bin_id not in BINS:
        return None
    return {"record": copy.deepcopy(BINS[bin_id]), "metadata": {"id": "hidden"}}


def fake_put(bin_id, payload):
    if FAKE["slow"]:
        time.sleep(FAKE["slow"])
    if FAKE["put"] == "fail" or bin_id not in BINS:
        raise bp.JSONBinError("JSONBin 500")
    FAKE["puts"] += 1
    BINS[bin_id] = copy.deepcopy(payload)


bp._jsonbin_get = fake_get
bp._jsonbin_put = fake_put
CLOCK = [T0]
store.now_ms = lambda: CLOCK[0]
T = TestClient(broker.app, raise_server_exceptions=False)
SEEN = []


def reset(users=None, settings=None):
    BINS.clear()
    BINS["users-bin"] = {"schemaVersion": 1, "users": people() if users is None else users}
    BINS["settings-bin"] = settings if settings is not None else {"version": 2, "trackers": TR, "brokerToken": "old-token",
                                                                  "brokerUrl": "https://broker.example", "activeQuarter": ""}
    FAKE.update(get="ok", put="ok", puts=0, gets=0, slow=0)
    auth.LOCKS = store.Locks()
    auth.USERS = store.Users(auth._read_users)
    hub.SETTINGS = store.Users(hub._read_settings)
    CLOCK[0] += 10 * DAY


def call(method, path, body=None, token=None, headers=None):
    h = dict(headers or {})
    if token:
        h["Authorization"] = "Bearer " + token
    r = T.request(method, path, json=body, headers=h) if body is not None else T.request(method, path, headers=h)
    SEEN.append(r.text)
    return r


def signin(email, pin, remember=True, addr=None):
    return call("POST", "/hub/signin", {"email": email, "pin": pin, "remember": remember},
                headers={"X-Real-IP": addr} if addr else None)


def user(email):
    return store.find_user(BINS["users-bin"]["users"], email)


reset()
eq((signin("corey@celadyne.com", "135792").status_code, signin("corey@celadyne.com", "135792").json()),
   (503, {"ok": False, "reason": "not-configured"}), "no HUB_SESSION_SECRET: the Hub's sign-in is closed (503)")
eq(call("GET", "/hub/status").status_code, 503, "and so is the status")
os.environ["HUB_SESSION_SECRET"] = "too-short"
eq(signin("corey@celadyne.com", "135792").status_code, 503, "a secret under 32 characters: still closed")
eq(T.get("/health").json().get("hub"), {"signin": False, "settings": True}, "/health: the Hub's sign-in not set up")
os.environ["HUB_SESSION_SECRET"] = SECRET
eq(T.get("/health").json().get("hub"), {"signin": True, "settings": True}, "/health: set up")
os.environ["USERS_BIN"] = ""
eq(signin("corey@celadyne.com", "135792").json(), {"ok": False, "reason": "not-configured"}, "without USERS_BIN: closed")
eq(T.get("/health").json().get("hub"), {"signin": False, "settings": True}, "/health says so")
os.environ["USERS_BIN"] = "users-bin"
eq(FAKE["gets"], 0, "nothing was read while closed")

# status
eq(call("GET", "/hub/status").json(), {"ok": True, "accounts": True}, "status: there are accounts (no sign-in needed)")
reset(users=[])
eq(call("GET", "/hub/status").json(), {"ok": True, "accounts": False}, "an empty users bin: none")
reset()
FAKE["get"] = "fail"
eq((call("GET", "/hub/status").status_code, call("GET", "/hub/status").json()), (503, {"ok": False, "reason": "unavailable"}),
   "the users bin unreadable: 503, unavailable")
reset()

# signing in
r = signin(" Corey@Celadyne.com ", "135792")
eq(r.status_code, 200, "the right PIN: signed in")
j = r.json()
eq((j["ok"], j["issuedAt"], j["expiresAt"]), (True, CLOCK[0], CLOCK[0] + 30 * DAY), "for 30 days from now")
eq(hs.read(j["token"], SECRET, CLOCK[0]), {"e": "corey@celadyne.com", "i": CLOCK[0], "x": CLOCK[0] + 30 * DAY},
   "the token names the email as the bin keeps it, and the same times")
eq(sorted(j["user"]), sorted(k for k in people()[0] if k not in ("pinHash", "salt", "iterations")),
   "the record comes back without hash, salt or rounds")
eq(j["user"]["assignedObjectives"], ["legacy"], "fields the broker doesn't know travel untouched")
eq(user("corey@celadyne.com")["lastLogin"], CLOCK[0], "and lastLogin is saved, after the answer")
COREY = j["token"]
eq(signin("sam@celadyne.com", "111111", remember=False).json()["expiresAt"], CLOCK[0] + DAY, "not remembered: a day")
eq(call("POST", "/hub/signin", {"email": "sam@celadyne.com", "pin": "111111"}).json()["expiresAt"], CLOCK[0] + 30 * DAY,
   "remember left out: 30 days")
r = signin("sam@celadyne.com", "111112")
eq((r.status_code, r.json()), (401, {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15}),
   "a wrong PIN: 401, 4 more tries, then 15 minutes")
eq([signin("sam@celadyne.com", "000000").json().get("left") for _ in range(3)], [3, 2, 1], "counting down")
r = signin("sam@celadyne.com", "000000")
eq((r.status_code, r.json()["reason"], r.json()["scope"], r.json()["until"]), (429, "locked", "email", CLOCK[0] + 15 * 60000),
   "the fifth: locked for 15 minutes")
eq(signin("sam@celadyne.com", "111111").status_code, 429, "while locked, even the right PIN waits")
r = T.post("/auth/pin", json={"email": "sam@celadyne.com", "pin": "111111", "addr": "10.9.9.9"},
           headers={"Authorization": "Bearer " + SIGNIN})
eq(r.status_code, 429, "and the portal's sign-in is locked too: one count for both")
CLOCK[0] += 15 * 60000
eq(signin("sam@celadyne.com", "111111").status_code, 200, "15 minutes on: in")
eq([signin("sam@celadyne.com", "000000").json().get("left") for _ in range(4)], [4, 3, 2, 1], "wrong again: a fresh count")
eq(signin("sam@celadyne.com", "111111").status_code, 200, "the right PIN")
eq(signin("sam@celadyne.com", "000000").json().get("left"), 4, "clears it: the next wrong one starts from 4, no lock")
for email in ("nobody@celadyne.com", "jordan@celadyne.com"):
    r = signin(email, "222222")
    eq((r.status_code, r.json().get("left")), (401, 4), f"{email.split('@')[0]}: not in the bin or disabled, answered as a wrong PIN")
reset()
eq([signin(f"p{i}@celadyne.com", "000000", addr="10.1.1.1").status_code for i in range(19)], [401] * 19,
   "wrong tries from one network, under twenty")
r = signin("p19@celadyne.com", "000000", addr="10.1.1.1")
eq((r.status_code, r.json().get("scope")), (429, "addr"), "the twentieth: that network waits")
eq(signin("corey@celadyne.com", "135792", addr="10.1.1.1").status_code, 429, "everyone on it")
eq(signin("corey@celadyne.com", "135792", addr="10.2.2.2").status_code, 200, "another network: in")
r = call("POST", "/hub/signin", {"email": "q@celadyne.com", "pin": "000000"}, headers={"X-Forwarded-For": "10.1.1.1, 172.16.0.1"})
eq(r.status_code, 429, "the address from X-Forwarded-For when there's no X-Real-IP")
reset()
LONG = "1" * 65
eq([signin(f"l{i}@celadyne.com", "000000", addr=LONG).status_code for i in range(21)], [401] * 21,
   "an address longer than any address counts as none: no limit kept for it")
reset()
bad = [call("POST", "/hub/signin", b).status_code for b in (
    {"pin": "135792"}, {"email": "corey@celadyne.com"}, {"email": "", "pin": "1"}, {"email": " ", "pin": "135792"},
    {"email": 5, "pin": "135792"}, {"email": "corey@celadyne.com", "pin": 135792}, {"email": "corey@celadyne.com", "pin": ""},
    {"email": "corey@celadyne.com", "pin": "1" * 129}, {"email": "c" * 321, "pin": "1"}, ["corey@celadyne.com"], "x")]
eq(bad, [400] * 11, "no email or PIN, empty, not text, too long, not an object: 400")
eq(signin("corey@celadyne.com", "000000").json().get("left"), 4, "and none of those counted")
FAKE["get"] = "fail"
auth.USERS = store.Users(auth._read_users)
eq((signin("sam@celadyne.com", "111112").status_code, signin("sam@celadyne.com", "111112").json()),
   (503, {"ok": False, "reason": "unavailable"}), "the users bin unreadable: 503")
FAKE["get"] = "ok"
eq(signin("sam@celadyne.com", "111112").json().get("left"), 4, "and those tries weren't counted")
reset()
FAKE["put"] = "fail"
r = signin("corey@celadyne.com", "135792")
eq(r.status_code, 200, "lastLogin can't be saved: still signed in")
eq(user("corey@celadyne.com")["lastLogin"], None, "(and nothing was written)")

# who am I
reset()
COREY = signin("corey@celadyne.com", "135792").json()["token"]
SAM = signin("sam@celadyne.com", "111111").json()["token"]
r = call("GET", "/hub/me", token=COREY)
eq((r.status_code, r.json()["user"]["email"], r.json()["user"]["role"], r.json()["expiresAt"]),
   (200, "corey@celadyne.com", "admin", CLOCK[0] + 30 * DAY), "/hub/me: the record and when the sign-in ends")
eq([call("GET", "/hub/me", headers=h).json() for h in ({}, {"Authorization": "Bearer nope"}, {"Authorization": COREY},
                                                      {"Authorization": "Bearer " + TOKEN})],
   [{"ok": False, "reason": "ended"}] * 4, "no token, a bad one, no Bearer, the broker token: 401, ended")
eq(call("GET", "/hub/me", token=hs.sign("corey@celadyne.com", CLOCK[0], CLOCK[0] + DAY, "another-secret-of-32-characters-xx")).status_code,
   401, "a token another secret signed: 401")
eq(call("GET", "/hub/me", token=hs.sign("corey@celadyne.com", CLOCK[0] - 2 * DAY, CLOCK[0] - 1, SECRET)).status_code, 401,
   "an expired one: 401")
FAKE["get"] = "fail"
auth.USERS = store.Users(auth._read_users)
eq((call("GET", "/hub/me", token=COREY).status_code, call("GET", "/hub/me", token=COREY).json()["reason"]), (503, "unavailable"),
   "the users bin unreadable: 503, so the page keeps its sign-in")
FAKE["get"] = "ok"

# my settings
r = call("POST", "/hub/me/prefs", {"configuredTiles": [{"objectiveId": "9", "viewType": "kpi", "name": "N"}],
                                    "sectionDefaults": {"projects": "collapsed"}}, token=SAM)
eq((r.status_code, r.json()), (200, {"ok": True}), "saving two of my settings")
eq((user("sam@celadyne.com")["configuredTiles"], user("sam@celadyne.com")["sectionDefaults"]),
   ([{"objectiveId": "9", "viewType": "kpi", "name": "N"}], {"projects": "collapsed"}), "both saved on my record")
eq((user("sam@celadyne.com")["assignedObjectives"], user("sam@celadyne.com")["pinHash"] == people()[2]["pinHash"]), (["legacy"], True),
   "everything else on it kept, the PIN included")
eq(user("alex@celadyne.com"), people()[1], "nobody else's record touched")
eq(call("GET", "/hub/me", token=SAM).json()["user"]["sectionDefaults"], {"projects": "collapsed"}, "and /hub/me has it at once")
eq([call("POST", "/hub/me/prefs", b, token=SAM).json().get("message") for b in (
    {"role": "admin"}, {"disabled": False}, {"email": "x@y"}, {"pinHash": "x"}, {"configuredTiles": "x"}, {})],
   ["role: not a setting of yours", "disabled: not a setting of yours", "email: not a setting of yours",
    "pinHash: not a setting of yours", "configuredTiles: a list", "nothing to save"],
   "making myself admin, enabling myself, changing my email or PIN this way: refused (400)")
eq(user("sam@celadyne.com")["role"], "user", "still a user")
puts = FAKE["puts"]
FAKE["put"] = "fail"
r = call("POST", "/hub/me/prefs", {"boardPrefs": {"b": {"hidden": ["x"]}}}, token=SAM)
eq((r.status_code, r.json()), (502, {"ok": False, "reason": "save", "message": "The change wasn’t saved. Try again."}),
   "JSONBin refuses the write: 502")
eq((user("sam@celadyne.com")["boardPrefs"], call("GET", "/hub/me", token=SAM).json()["user"]["boardPrefs"]), ({}, {}),
   "and nothing changed, in the bin or the cache")
FAKE["put"] = "ok"
FAKE["get"] = "fail"
eq(call("POST", "/hub/me/prefs", {"boardPrefs": {}}, token=SAM).json(), {"ok": False, "reason": "unavailable"},
   "the bin can't be read for the change: 503")
FAKE["get"] = "ok"
eq(FAKE["puts"], puts, "no write went out for either")
eq(call("POST", "/hub/me/prefs", {"boardPrefs": {}}).status_code, 401, "without a sign-in: 401")
puts = FAKE["puts"]
user("sam@celadyne.com")["disabled"] = True          # disabled in the bin by someone else; this broker's cache doesn't know
eq(call("POST", "/hub/me/prefs", {"boardPrefs": {"z": {"hidden": ["q"]}}}, token=SAM).json(), {"ok": False, "reason": "ended"},
   "disabled since the cache last read: the save checks the bin's own record and refuses (401)")
eq((FAKE["puts"], user("sam@celadyne.com").get("boardPrefs")), (puts, {}), "nothing written")
user("sam@celadyne.com")["disabled"] = False

# two saves at once, from two people: neither is lost
FAKE["slow"] = 0.05
ALEX = signin("alex@celadyne.com", "246810").json()["token"]
results = []
ts = [threading.Thread(target=lambda t=t, b=b: results.append(call("POST", "/hub/me/prefs", b, token=t).status_code))
      for t, b in ((SAM, {"leadershipViewFilter": ["kpi"]}), (ALEX, {"groupingConfig": {"projects": ["division"], "leadership": []}}))]
[t.start() for t in ts]
[t.join() for t in ts]
FAKE["slow"] = 0
eq(sorted(results), [200, 200], "two saves at once")
eq((user("sam@celadyne.com")["leadershipViewFilter"], user("alex@celadyne.com")["groupingConfig"]["projects"]),
   (["kpi"], ["division"]), "both landed: the broker made them one after the other")

# changing my PIN
reset()
SAM = signin("sam@celadyne.com", "111111").json()["token"]
CLOCK[0] += 1000
SAM2 = signin("sam@celadyne.com", "111111").json()["token"]
r = call("POST", "/hub/me/pin", {"current": "111110", "next": "135791"}, token=SAM)
eq((r.status_code, r.json()), (401, {"ok": False, "reason": "wrong", "left": 4, "lockMinutes": 15}),
   "the current PIN wrong: 401 wrong (not ended), counted")
eq(call("POST", "/hub/me/pin", {"current": "111111", "next": "12345"}, token=SAM).json(),
   {"ok": False, "reason": "bad", "message": "PIN must be at least 6 digits."}, "a new PIN too short: 400, the Hub's words")
eq(call("POST", "/hub/me/pin", {"current": "111111", "next": "1" * 13}, token=SAM).json()["message"],
   "PIN can be at most 12 digits.", "too long")
eq(call("POST", "/hub/me/pin", {"next": "135791"}, token=SAM).status_code, 400, "no current PIN: 400")
CLOCK[0] += 1000
r = call("POST", "/hub/me/pin", {"current": "111111", "next": "135791"}, token=SAM)
eq((r.status_code, r.json()["issuedAt"], r.json()["expiresAt"]), (200, CLOCK[0], hs.read(SAM, SECRET, CLOCK[0])["x"]),
   "changed: a new sign-in for this device, ending when the old one would have")
SAM3 = r.json()["token"]
eq(hs.read(SAM3, SECRET, CLOCK[0])["x"], hs.read(SAM, SECRET, CLOCK[0])["x"], "the new token itself ends then too")
eq(user("sam@celadyne.com")["sessionsFrom"], CLOCK[0], "sessionsFrom moves to now")
eq(user("sam@celadyne.com")["iterations"], 200000, "the new PIN hashed with the Hub's 200,000 rounds")
eq([call("GET", "/hub/me", token=t).status_code for t in (SAM, SAM2, SAM3)], [401, 401, 200],
   "the other devices' sign-ins end; this device's new one stands")
eq([signin("sam@celadyne.com", p).status_code for p in ("111111", "135791")], [401, 200], "the old PIN is wrong now, the new one right")
eq(T.post("/auth/check", json={"email": "sam@celadyne.com", "i": CLOCK[0] - 1}, headers={"Authorization": "Bearer " + SIGNIN}).json()["active"],
   False, "the portal's sign-in from before the change: ended at its next check")
eq(T.post("/auth/check", json={"email": "sam@celadyne.com", "i": CLOCK[0]}, headers={"Authorization": "Bearer " + SIGNIN}).json()["active"],
   True, "one from the moment of the change on: stands")
eq([T.post("/auth/check", json=dict({"email": "sam@celadyne.com"}, **b), headers={"Authorization": "Bearer " + SIGNIN}).json()["active"]
    for b in ({}, {"i": True}, {"i": "1"})], [False, False, False], "a portal sign-in that doesn't say when it began: ended")
eq(T.post("/auth/check", json={"email": "alex@celadyne.com"}, headers={"Authorization": "Bearer " + SIGNIN}).json()["active"],
   True, "someone whose PIN never changed: stands, as before")
reset()
SAM = signin("sam@celadyne.com", "111111").json()["token"]
for _ in range(4):
    call("POST", "/hub/me/pin", {"current": "000000", "next": "135791"}, token=SAM)
r = call("POST", "/hub/me/pin", {"current": "000000", "next": "135791"}, token=SAM)
eq((r.status_code, r.json()["reason"]), (429, "locked"), "five wrong current PINs: locked, as at sign-in")
eq(signin("sam@celadyne.com", "111111").status_code, 429, "and signing in waits too")

# admins
reset()
COREY = signin("corey@celadyne.com", "135792").json()["token"]
SAM = signin("sam@celadyne.com", "111111").json()["token"]
admin_calls = [("GET", "/hub/users", None), ("POST", "/hub/users/add", {"email": "n@c.com", "pin": "123456", "role": "admin",
                                                                      "orgRole": "ic", "leadDivisions": [], "leadUnits": []}),
               ("POST", "/hub/users/edit", {"email": "sam@celadyne.com", "role": "admin", "orgRole": "ic", "leadDivisions": [], "leadUnits": []}),
               ("POST", "/hub/users/disable", {"email": "corey@celadyne.com", "disabled": True}),
               ("POST", "/hub/users/remove", {"email": "corey@celadyne.com"}),
               ("POST", "/hub/users/reset-pin", {"email": "corey@celadyne.com", "pin": "999999"})]
eq([call(m, p, b, token=SAM).json() for m, p, b in admin_calls],
   [{"ok": False, "reason": "admin", "message": "Only admins can change users."}] * 6, "not an admin: every admin route 403")
eq([call(m, p, b).status_code for m, p, b in admin_calls], [401] * 6, "not signed in: 401")
eq(call("POST", "/hub/settings", {"activeQuarter": ""}, token=SAM).json()["message"], "Only admins can change Hub settings.",
   "Hub settings too")
eq(user("corey@celadyne.com")["disabled"], False, "and nothing changed")
r = call("GET", "/hub/users", token=COREY)
eq([u["email"] for u in r.json()["users"]], ["corey@celadyne.com", "alex@celadyne.com", "sam@celadyne.com", "jordan@celadyne.com"],
   "an admin gets the list")
ok(not any(k in u for u in r.json()["users"] for k in ("pinHash", "salt", "iterations", "sessionsFrom")),
   "with no hash, salt, rounds or sessionsFrom")
body = {"email": " Priya@Celadyne.com ", "pin": "314159", "role": "user", "orgRole": "cto", "leadDivisions": [], "leadUnits": ["U-RD"]}
r = call("POST", "/hub/users/add", body, token=COREY)
eq((r.status_code, r.json()["user"]["email"], r.json()["demoted"]), (200, "priya@celadyne.com", ["corey@celadyne.com"]),
   "adding a CTO: added, and the old CTO moved back")
eq((user("corey@celadyne.com")["orgRole"], user("corey@celadyne.com")["role"]), ("ic", "admin"), "an individual contributor, still an admin")
ok("pinHash" not in r.json()["user"], "the answer carries no hash")
eq(signin("priya@celadyne.com", "314159").status_code, 200, "the new person signs in with the PIN they were given")
eq(call("POST", "/hub/users/add", dict(body, email="PRIYA@celadyne.com"), token=COREY).json(),
   {"ok": False, "reason": "exists", "message": "A user with that email already exists."}, "the same email again: 409")
eq([call("POST", "/hub/users/add", dict(body, **c), token=COREY).status_code for c in (
    {"pin": "12345"}, {"pin": None}, {"role": "root"}, {"email": ""}, {"leadUnits": "U"})], [400] * 5,
   "a short PIN, no PIN, a made-up role, no email, a scope that isn't a list: 400")
r = call("POST", "/hub/users/edit", {"email": "sam@celadyne.com", "role": "admin", "orgRole": "lead",
                                    "leadDivisions": ["DIV-EL"], "leadUnits": []}, token=COREY)
eq((r.status_code, r.json()["user"]["role"], r.json()["user"]["leadDivisions"]), (200, "admin", ["DIV-EL"]), "editing roles")
eq(call("GET", "/hub/me", token=SAM).json()["user"]["role"], "admin", "and Sam's own /hub/me says admin at once")
eq(call("POST", "/hub/users/edit", {"email": "nobody@celadyne.com", "role": "user", "orgRole": "ic", "leadDivisions": [],
                                    "leadUnits": []}, token=COREY).json()["reason"], "missing", "nobody with that email: 404")
call("POST", "/hub/users/edit", {"email": "sam@celadyne.com", "role": "user", "orgRole": "ic", "leadDivisions": [], "leadUnits": []},
     token=COREY)
r = call("POST", "/hub/users/edit", {"email": "corey@celadyne.com", "role": "user", "orgRole": "ic", "leadDivisions": [],
                                    "leadUnits": []}, token=COREY)
eq((r.status_code, r.json()), (409, {"ok": False, "reason": "last-admin", "message": hs.LAST_ADMIN}),
   "unticking Admin on the only admin: 409")
eq(user("corey@celadyne.com")["role"], "admin", "still an admin")
r = call("POST", "/hub/users/disable", {"email": "corey@celadyne.com", "disabled": True}, token=COREY)
eq(r.json().get("reason"), "last-admin", "disabling the only admin: 409")
eq(call("POST", "/hub/users/remove", {"email": "corey@celadyne.com"}, token=COREY).json(),
   {"ok": False, "reason": "self", "message": "You can’t remove yourself."}, "removing yourself: 409")
SAM = signin("sam@celadyne.com", "111111").json()["token"]
CLOCK[0] += 1000
r = call("POST", "/hub/users/disable", {"email": "sam@celadyne.com", "disabled": True}, token=COREY)
eq((r.status_code, r.json()["user"]["disabled"]), (200, True), "disabling Sam")
eq(call("GET", "/hub/me", token=SAM).json(), {"ok": False, "reason": "ended"}, "Sam's sign-in ends")
eq(T.post("/auth/check", json={"email": "sam@celadyne.com", "i": CLOCK[0] + 5}, headers={"Authorization": "Bearer " + SIGNIN}).json()["active"],
   False, "and the portal's")
eq(signin("sam@celadyne.com", "111111").status_code, 401, "and Sam can't sign in")
call("POST", "/hub/users/disable", {"email": "sam@celadyne.com", "disabled": False}, token=COREY)
eq((call("GET", "/hub/me", token=SAM).status_code, signin("sam@celadyne.com", "111111").status_code), (401, 200),
   "enabled again: the old sign-in stays ended, a new one works with the same PIN")
eq(call("POST", "/hub/users/disable", {"email": "sam@celadyne.com", "disabled": "yes"}, token=COREY).status_code, 400,
   "disabled must be true or false")
SAM = signin("sam@celadyne.com", "111111").json()["token"]
CLOCK[0] += 1000
r = call("POST", "/hub/users/reset-pin", {"email": "sam@celadyne.com", "pin": "271828"}, token=COREY)
eq((r.status_code, r.json()), (200, {"ok": True}), "resetting Sam's PIN")
eq((call("GET", "/hub/me", token=SAM).status_code, signin("sam@celadyne.com", "111111").status_code,
    signin("sam@celadyne.com", "271828").status_code), (401, 401, 200), "Sam is signed out; the old PIN fails, the new one works")
eq(call("POST", "/hub/users/reset-pin", {"email": "sam@celadyne.com", "pin": "1"}, token=COREY).status_code, 400, "too short: 400")
r = call("POST", "/hub/users/reset-pin", {"email": "corey@celadyne.com", "pin": "161803"}, token=COREY)
eq((r.status_code, sorted(r.json())), (200, ["expiresAt", "issuedAt", "ok", "token"]), "resetting your own: you get a new sign-in")
COREY_NEW = r.json()["token"]
eq([call("GET", "/hub/me", token=t).status_code for t in (COREY, COREY_NEW)], [401, 200], "the old one ends, the new one stands")
COREY = COREY_NEW
dupes = people() + [person("sam@celadyne.com", "333333")]
reset(users=dupes)
COREY = signin("corey@celadyne.com", "135792").json()["token"]
r = call("POST", "/hub/users/remove", {"email": "SAM@celadyne.com"}, token=COREY)
eq((r.status_code, [u["email"] for u in BINS["users-bin"]["users"]]), (200, ["corey@celadyne.com", "alex@celadyne.com", "jordan@celadyne.com"]),
   "removing takes every record with that email")
eq(call("POST", "/hub/users/remove", {"email": "sam@celadyne.com"}, token=COREY).json()["reason"], "missing", "again: 404")
reset(users=people() + [person("dana@celadyne.com", "444444", role="admin")])
DANA = signin("dana@celadyne.com", "444444").json()["token"]
eq(call("POST", "/hub/users/remove", {"email": "corey@celadyne.com"}, token=DANA).status_code, 200,
   "with another admin, one admin may remove the other")
eq(call("POST", "/hub/users/disable", {"email": "dana@celadyne.com", "disabled": True}, token=DANA).json()["reason"],
   "last-admin", "but not leave the Hub with none")
eq(BINS["users-bin"]["schemaVersion"], 1, "the rest of the users bin kept through every write")

# the Hub's shared settings
reset()
SAM = signin("sam@celadyne.com", "111111").json()["token"]
COREY = signin("corey@celadyne.com", "135792").json()["token"]
r = call("GET", "/hub/settings", token=SAM)
eq((r.status_code, r.json()["settings"]["brokerToken"], r.json()["settings"]["trackers"]), (200, TOKEN, TR),
   "anyone signed in gets the settings, with the broker's own token in place of the bin's old copy")
eq(call("GET", "/hub/settings").status_code, 401, "not signed in: 401")
r = call("POST", "/hub/settings", {"activeQuarter": "2026Q4"}, token=COREY)
eq((r.status_code, r.json()["settings"]["activeQuarter"], r.json()["settings"]["brokerToken"]), (200, "2026Q4", TOKEN),
   "an admin pins the quarter")
stored = BINS["settings-bin"]
eq((stored["activeQuarter"], stored["trackers"], stored["brokerUrl"], stored["version"], stored["updatedBy"], "brokerToken" in stored),
   ("2026Q4", TR, "https://broker.example", 2, "corey@celadyne.com", False),
   "saved merged, the rest kept, who saved it noted, and the bin's copy of the token gone")
ok(stored["updatedAt"].endswith("Z") and stored["updatedAt"].startswith("20"), "with when, in UTC")
eq(call("GET", "/hub/settings", token=SAM).json()["settings"]["activeQuarter"], "2026Q4", "everyone sees it at once")
eq([call("POST", "/hub/settings", b, token=COREY).status_code for b in ({"activeQuarter": "Q4"}, {"brokerToken": "mine"}, {})],
   [400, 400, 400], "a bad quarter, the token, nothing: 400")
FAKE["put"] = "fail"
eq(call("POST", "/hub/settings", {"activeQuarter": ""}, token=COREY).status_code, 502, "JSONBin refuses: 502")
eq(BINS["settings-bin"]["activeQuarter"], "2026Q4", "nothing changed")
FAKE["put"] = "ok"
os.environ["HUB_CONFIG_BIN"] = ""
hub.SETTINGS = store.Users(hub._read_settings)
eq([call("GET", "/hub/settings", token=SAM).status_code, call("POST", "/hub/settings", {"activeQuarter": ""}, token=COREY).status_code],
   [503, 503], "no HUB_CONFIG_BIN: 503, and the page keeps the settings it last saw")
os.environ["HUB_CONFIG_BIN"] = "settings-bin"
reset(settings={})
COREY = signin("corey@celadyne.com", "135792").json()["token"]
eq(call("GET", "/hub/settings", token=COREY).json()["settings"], {"brokerToken": TOKEN}, "an empty settings bin: just the token")

# the browser can ask, and nothing private ever left
r = T.options("/hub/signin", headers={"Origin": "https://celadynestaller.github.io", "Access-Control-Request-Method": "POST",
                                      "Access-Control-Request-Headers": "content-type,authorization"})
eq((r.status_code, r.headers.get("access-control-allow-origin")), (200, "https://celadynestaller.github.io"),
   "the Hub's page may call these routes")
leaks = [t for t in SEEN if any(w in t for w in ('"pinHash"', '"salt"', '"iterations"', '"sessionsFrom"', "old-token"))]
eq(leaks, [], f"none of {len(SEEN)} answers carried a hash, a salt, rounds, sessionsFrom or the bin's old token")

# ---- the first admin -------------------------------------------------------------------------------------------------
rec, why = setup.first_admin({"schemaVersion": 1, "users": []}, " Corey@Celadyne.com ", "135792", T0)
eq((why, [u["email"] for u in rec["users"]], rec["users"][0]["role"], rec["schemaVersion"]),
   (None, ["corey@celadyne.com"], "admin", 1), "an empty bin: one admin")
eq(store.check_pin(rec["users"], "corey@celadyne.com", "135792") is not None, True, "who signs in with that PIN")
eq(setup.first_admin(None, "a@c.com", "135792", T0)[0]["users"][0]["email"], "a@c.com", "a bin with nothing in it yet")
eq(setup.first_admin({}, "a@c.com", "135792", T0)[0]["schemaVersion"], 1, "or no list yet")
eq([setup.first_admin(r_, e, p, T0)[1] for r_, e, p in (
    ({"users": [{"email": "x@c.com"}]}, "a@c.com", "135792"), ({"users": {}}, "a@c.com", "135792"), ([1], "a@c.com", "135792"),
    ({}, "not-an-email", "135792"), ({}, "a b@c.com", "135792"), ({}, "a@c.com", "1357"))],
   [setup.ALREADY, "The users bin holds something other than a list of users. Nothing was saved.",
    "The users bin holds something other than a users record. Nothing was saved.",
    "That isn’t an email address. Nothing was saved.", "That isn’t an email address. Nothing was saved.",
    "PIN must be at least 6 digits. Nothing was saved."], "anyone already there, a strange bin, a bad email or PIN: refused")


def run(env, record, answers, secrets, argv=()):
    said, puts_, asked = [], [], []

    def get(b, k):
        if isinstance(record, Exception):
            raise record
        return copy.deepcopy(record)
    code = setup.main(list(argv), ask=lambda q: asked.append(q) or answers.pop(0), ask_secret=lambda q: asked.append(q) or secrets.pop(0),
                      get=get, put=lambda b, k, r: puts_.append((b, k, r)), env=env, say=said.append, now=lambda: T0)
    return code, said, puts_, asked


ENV = {"JSONBIN_MASTER_KEY": "key-for-the-test", "USERS_BIN": "bin-for-the-test"}
code, said, puts_, asked = run(ENV, {"users": []}, ["  Corey@Celadyne.com"], ["135792", "135792"])
eq((code, said, len(puts_)), (0, ["Saved corey@celadyne.com as an admin. Sign in at the Hub."], 1), "the script: saved, and says so")
eq((puts_[0][0], puts_[0][1], puts_[0][2]["users"][0]["email"]), ("bin-for-the-test", "key-for-the-test", "corey@celadyne.com"),
   "to the broker's users bin, with its key")
eq(asked, ["Email for the first admin: ", "PIN, 6 to 12 digits: ", "The same PIN again: "], "asking the mockup's questions")
eq(run({}, {"users": []}, [], [])[:2], (2, ["Set JSONBIN_MASTER_KEY and USERS_BIN: `railway run` gives this script the broker’s."]),
   "without the broker's settings: stops")
code, said, puts_, asked = run(ENV, {"users": [{"email": "x@c.com"}]}, [], [])
eq((code, said, puts_, asked), (1, [setup.ALREADY], [], []), "someone already in the bin: stops before asking anything")
eq(run(ENV, None, [], [])[:3], (1, ["JSONBin has no bin with the id in USERS_BIN. Nothing was saved."], []), "no such bin: stops")
eq(run(ENV, RuntimeError("JSONBin answered 401"), [], [])[1], ["Couldn’t read the users bin: JSONBin answered 401. Nothing was saved."],
   "JSONBin refusing: says so, saves nothing")
eq(run(ENV, {"users": []}, ["a@c.com"], ["135792", "135793"])[:3], (1, ["The PINs don’t match. Nothing was saved."], []),
   "PINs that don't match: nothing saved")
eq(run(ENV, {"users": []}, [], ["135792", "135792"], argv=("--email", "flag@c.com"))[1],
   ["Saved flag@c.com as an admin. Sign in at the Hub."], "--email skips the question")
said_all = json.dumps([run(ENV, {"users": []}, ["a@c.com"], ["135792", "135792"])[1], run(ENV, None, [], [])[1]])
ok("key-for-the-test" not in said_all and "bin-for-the-test" not in said_all, "it never prints the key or the bin's id")

print("\n".join(out))
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} Hub broker assertions green")
sys.exit(1 if fails else 0)

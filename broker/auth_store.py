"""
auth_store.py: checking a Hub PIN for the Analysis Portal's own sign-in and the Hub's (both December 3, 2026), and
counting the wrong ones, one count for both. The routes: auth_routes.py and hub_routes.py.

The PIN is hashed exactly as the Hub hashes it (its deriveHash): PBKDF2-HMAC-SHA256 over the PIN's UTF-8 bytes,
with the person's salt (base64) and iteration count from the users bin, 32 bytes, compared with their pinHash
(base64) in constant time. Base64 is read in either alphabet, with or without padding, and compared as bytes.
A new PIN (new_pin) is hashed the way the Hub's createUserRecord did: 16 random salt bytes, DEFAULT_ITERATIONS
rounds, both as standard base64. Nothing here writes to the users bin, and no hash or salt leaves the broker.

Wrong PINs:
- 5 wrong PINs for one email lock it for 15 minutes; each lock after that is twice as long, up to a day
  (15 m, 30 m, 1 h, 2 h, 4 h, 8 h, 16 h, then 24 h). A right PIN clears the count and the locks; so does a day
  with no wrong PIN. While an email is locked its tries are refused unchecked and uncounted.
- 20 wrong tries in an hour from one network address (the portal's server passes on the browser's) refuse that
  address until the oldest of them is an hour old.
- An email that isn't in the bin, is disabled or has no PIN is answered and counted exactly as a wrong PIN, after
  a hash of the same cost, so neither the answer nor how long it takes says which emails exist.
Kept in this process's memory: a redeploy forgets them.
"""
import base64
import hashlib
import hmac
import os
import threading
import time

MAX_FAILS = 5
FIRST_LOCK_MS = 15 * 60 * 1000
MAX_LOCK_MS = 24 * 60 * 60 * 1000
FORGET_MS = 24 * 60 * 60 * 1000
ADDR_MAX = 20
ADDR_WINDOW_MS = 60 * 60 * 1000
# A record asking for more rounds than this is not checked (a damaged bin must not tie the broker up)
MAX_ITERATIONS = 2_000_000
# The cost of the stand-in hash when the bin has no usable record to copy it from
DEFAULT_ITERATIONS = 200_000
MAX_EMAIL = 320
MAX_PIN = 128
MAX_ADDR = 64
USERS_TTL_MS = 30 * 1000


def now_ms():
    return int(time.time() * 1000)


def b64(s):
    """Base64 text -> bytes, in either alphabet, padding optional; None for anything else."""
    if not isinstance(s, str):
        return None
    t = s.strip().replace("-", "+").replace("_", "/")
    if not t:
        return None
    t += "=" * (-len(t) % 4)
    try:
        return base64.b64decode(t, validate=True)
    except ValueError:  # binascii.Error is a ValueError
        return None


def iterations_of(v):
    """A record's iteration count as an int from 1 to MAX_ITERATIONS, or None."""
    if isinstance(v, bool):
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if isinstance(v, int) and 1 <= v <= MAX_ITERATIONS:
        return v
    return None


def derive(pin, salt, iterations):
    """The Hub's deriveHash, as bytes: PBKDF2-HMAC-SHA256(the PIN as UTF-8, salt, iterations), 32 bytes."""
    return hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, iterations, 32)


def new_pin(pin, iterations=DEFAULT_ITERATIONS, salt=None):
    """The fields a record keeps for a new PIN, as the Hub's createUserRecord made them: {pinHash, salt, iterations}."""
    salt = os.urandom(16) if salt is None else salt
    return {"pinHash": base64.b64encode(derive(pin, salt, iterations)).decode("ascii"),
            "salt": base64.b64encode(salt).decode("ascii"), "iterations": iterations}


def norm_email(e):
    return e.strip().lower() if isinstance(e, str) else ""


def find_user(users, email):
    """The first record with this email, case and spaces aside, as the Hub finds it; None if none."""
    want = norm_email(email)
    for u in users or ():
        if isinstance(u, dict) and norm_email(u.get("email")) == want:
            return u
    return None


def stand_in_iterations(users):
    """The rounds to spend on an email with no usable record: the first usable count in the bin."""
    for u in users or ():
        its = iterations_of(u.get("iterations")) if isinstance(u, dict) else None
        if its:
            return its
    return DEFAULT_ITERATIONS


def check_pin(users, email, pin):
    """The person's record when the PIN is right and they may sign in, else None. Always one hash: an email that
    isn't in the bin, is disabled or has no usable PIN is hashed against a stand-in of the same cost."""
    u = find_user(users, email)
    salt = b64(u.get("salt")) if u else None
    want = b64(u.get("pinHash")) if u else None
    its = iterations_of(u.get("iterations")) if u else None
    if u is None or u.get("disabled") or salt is None or want is None or its is None:
        derive(pin, b"\0" * 16, stand_in_iterations(users))
        return None
    return u if hmac.compare_digest(derive(pin, salt, its), want) else None


def lock_ms(n):
    """How long an email's n-th lock in a row lasts (n from 1): 15 minutes, doubling, at most a day."""
    return min(FIRST_LOCK_MS * (2 ** (n - 1)), MAX_LOCK_MS)


class Locks:
    """The wrong-PIN counts, by email and by network address; times in ms. Safe across threads."""

    def __init__(self):
        self._lock = threading.Lock()
        self.emails = {}   # email -> {"fails", "locks", "until", "last"}
        self.addrs = {}    # address -> times of its wrong tries in the last hour, oldest first

    def refused(self, email, addr, now):
        """("addr" | "email", until) when this try is refused before it is checked, else None."""
        with self._lock:
            self._sweep(now)
            t = self._recent(addr, now)
            if len(t) >= ADDR_MAX:
                return ("addr", t[0] + ADDR_WINDOW_MS)
            e = self.emails.get(email)
            if e and e["until"] > now:
                return ("email", e["until"])
            return None

    def wrong(self, email, addr, now):
        """Count a wrong PIN: {"locked": "email" | "addr", "until"} when it locks something, else
        {"left": tries before a lock, "lockMs": how long that lock would last}."""
        with self._lock:
            t = self._recent(addr, now)
            if addr:
                t.append(now)
                self.addrs[addr] = t
            e = self.emails.get(email)
            if e is None or now - e["last"] >= FORGET_MS:
                e = {"fails": 0, "locks": 0, "until": 0, "last": now}
                self.emails[email] = e
            e["fails"] += 1
            e["last"] = now
            if e["fails"] >= MAX_FAILS:
                e["locks"] += 1
                e["fails"] = 0
                e["until"] = now + lock_ms(e["locks"])
                return {"locked": "email", "until": e["until"]}
            if len(t) >= ADDR_MAX:
                return {"locked": "addr", "until": t[0] + ADDR_WINDOW_MS}
            return {"left": MAX_FAILS - e["fails"], "lockMs": lock_ms(e["locks"] + 1)}

    def right(self, email):
        """A right PIN: that email's count and locks are cleared (its address's wrong tries still count)."""
        with self._lock:
            self.emails.pop(email, None)

    def _recent(self, addr, now):
        t = [x for x in self.addrs.get(addr, ()) if now - x < ADDR_WINDOW_MS]
        if t:
            self.addrs[addr] = t
        else:
            self.addrs.pop(addr, None)
        return t

    def _sweep(self, now):
        """Forget what no longer counts, so a stream of made-up emails doesn't pile up."""
        # a lock never outlasts a day from its last wrong PIN (MAX_LOCK_MS is FORGET_MS), so this forgets no lock still on
        for k in [k for k, e in self.emails.items() if now - e["last"] >= FORGET_MS]:
            del self.emails[k]
        for k in [k for k, t in self.addrs.items() if not t or now - t[-1] >= ADDR_WINDOW_MS]:
            del self.addrs[k]


class Users:
    """The users bin's records, read through a short cache: at most one read every USERS_TTL_MS, so a PIN changed
    in the Hub counts here within that time. A failed read raises and is not cached."""

    def __init__(self, read):
        self._read = read
        self._lock = threading.Lock()
        self._at = 0
        self._users = None
        self._puts = 0            # changes written here so far: a read that began before one is older than it
        self._behind = None       # the thread reading the bin while near() has answered with what is kept

    def _take(self, users, puts, now):
        """Keep what was read, unless a change was written while it was: then what was written stands."""
        with self._lock:
            if self._puts != puts and self._users is not None:
                return self._users
            self._users, self._at = users, now
            return users

    def get(self, now, age=None, stale=0):
        """For a save's check (activity_routes.py), which can do with an older read. age: how old one may be before the bin
        is read again; stale: how old one may be when it can't be, asked again a minute later."""
        with self._lock:
            if self._users is not None and now - self._at < (USERS_TTL_MS if age is None else age):
                return self._users
            puts = self._puts
        try:
            users = self._read()
        except Exception:
            with self._lock:
                if self._users is None or age is None or now - self._at >= stale:
                    raise
                self._at = max(self._at, now - age + 60000)
                return self._users
        return self._take(users, puts, now)

    def near(self, now, age, stale):
        """For names and roles on a page (GET /roster, December 27, 2026), which nobody should wait for: what is kept, at
        once. Older than `age`, the bin is read again behind it, for the next one who asks; older than `stale`, or with
        nothing kept, it is read first. What the broker writes itself is kept as it is written (put), so this is only
        ever behind a change made in the bin by hand."""
        with self._lock:
            users, old = self._users, now - self._at
            if users is not None and old < age:
                return users
            if users is not None and old < stale:
                if self._behind is None or not self._behind.is_alive():
                    self._behind = threading.Thread(target=self._again, args=(self._puts, now), name="users", daemon=True)
                    self._behind.start()
                return users
        return self.get(now)

    def _again(self, puts, now):
        try:
            self._take(self._read(), puts, now)
        except Exception as e:  # noqa: BLE001 — what is kept stands, and the next one who asks starts another
            print(f"[auth] users bin unavailable: {type(e).__name__}", flush=True)

    def put(self, users, now):
        """What the broker just wrote, so the next read here sees it (hub_routes.py)."""
        with self._lock:
            self._users, self._at = users, now
            self._puts += 1

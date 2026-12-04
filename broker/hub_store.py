"""
hub_store.py: the Celadyne Hub's sign-in, its users and its shared settings, as the broker keeps them (December 3,
2026), so the Hub page holds no JSONBin key and never sees a PIN hash. The routes: hub_routes.py. Checking a PIN the
Hub's way and counting the wrong ones: auth_store.py, one count for the Hub and the portal.

Nothing here does I/O: each function takes the users bin's list (or the Hub settings) and the time, and returns what
to answer or changes the list it is given, so all of it is tested without a network.

A Hub sign-in is a token the broker signs with HUB_SESSION_SECRET (HMAC-SHA256):
    hub1.<base64url of {"e": email, "i": issued at, "x": expires at}>.<base64url of the HMAC>
It names no role: every request reads the person's record (through the 30-second users cache), so a role change, a
disable or a removal counts within that time. A record's `sessionsFrom` (ms since 1970) ends every sign-in that began
before it, the portal's too (auth_routes.py, /auth/check): set when the PIN is changed or reset and when the person is
disabled. The page gets a record without its credentials (CREDENTIALS) or sessionsFrom.
"""
import base64
import hashlib
import hmac
import json
import re

from auth_store import find_user, norm_email

TOKEN_PREFIX = "hub1"
TOKEN_MAX = 2048
SECRET_MIN = 32
DAY_MS = 24 * 60 * 60 * 1000
REMEMBER_DAYS = 30            # "Remember this device for 30 days"
SHORT_DAYS = 1                # "Unticked, you stay signed in for a day."
PIN_MIN = 6
PIN_MAX = 12
PIN_WORDS = {"missing": "Enter a PIN.", "short": "PIN must be at least 6 digits.",
             "long": "PIN can be at most 12 digits."}
CREDENTIALS = ("pinHash", "salt", "iterations")
HIDDEN = CREDENTIALS + ("sessionsFrom",)
# The person's own settings the Hub saves (its saveBoardHidden, saveConfiguredTiles, setSectionGrouping,
# saveLeadershipViewFilter, saveSectionDefault), each the shape the Hub keeps
PREF_SHAPES = {"boardPrefs": dict, "configuredTiles": list, "groupingConfig": dict,
               "leadershipViewFilter": list, "sectionDefaults": dict}
PREF_MAX_BYTES = 64 * 1024
ROLES = ("admin", "user")
ORG_ROLES = ("ic", "lead", "cto", "ceo")
IDS_MAX = 200
ID_MAX = 120
QUARTER = re.compile(r"^\d{4}Q[1-4]$")           # the Hub's QUARTER_RE
TRACKERS_MAX = 200
SETTINGS_MAX_BYTES = 256 * 1024
LAST_ADMIN = "The Hub needs at least one admin. Make someone else an admin first."


def _int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


def _unb64u(s):
    try:
        return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
    except (ValueError, TypeError):   # binascii.Error is a ValueError
        return None


def secret_ok(secret):
    """A secret long enough to sign with: anything shorter leaves the Hub's routes closed."""
    return isinstance(secret, str) and len(secret.strip()) >= SECRET_MIN


def _mac(signed, secret):
    return hmac.new(secret.strip().encode("utf-8"), signed.encode("ascii"), hashlib.sha256).digest()


def sign(email, issued, expires, secret):
    body = _b64u(json.dumps({"e": email, "i": issued, "x": expires}, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    signed = TOKEN_PREFIX + "." + body
    return signed + "." + _b64u(_mac(signed, secret))


def read(token, secret, now):
    """The token's {"e", "i", "x"} when this secret signed it and it hasn't expired; None for anything else."""
    if not isinstance(token, str) or not token or len(token) > TOKEN_MAX:
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    got = _unb64u(parts[2])          # the MAC covers the prefix too: another prefix fails it
    if got is None or not hmac.compare_digest(got, _mac(parts[0] + "." + parts[1], secret)):
        return None
    raw = _unb64u(parts[1])
    try:
        p = json.loads(raw.decode("utf-8")) if raw else None
    except ValueError:                # bad JSON or bad UTF-8
        return None
    if not isinstance(p, dict):
        return None
    e, i, x = p.get("e"), p.get("i"), p.get("x")
    if not (isinstance(e, str) and e and _int(i) and _int(x)) or now >= x:
        return None
    return {"e": e, "i": i, "x": x}


def lifetime_ms(remember):
    return (REMEMBER_DAYS if remember else SHORT_DAYS) * DAY_MS


def session_user(users, claims):
    """The signed-in person's record for a token's claims, or None: not in the bin, disabled, or signed out since
    (a PIN changed or reset, or disabled, after this sign-in began)."""
    u = find_user(users, claims["e"])
    if u is None or u.get("disabled"):
        return None
    since = u.get("sessionsFrom")
    if _int(since) and claims["i"] < since:
        return None
    return u


def active_since(u, issued):
    """Whether a sign-in that began at `issued` still stands for this record (the portal's daily check)."""
    since = u.get("sessionsFrom")
    return not u.get("disabled") and not (_int(since) and issued < since)


def project(u):
    """A record as the page may see it: everything but its credentials and sessionsFrom."""
    return {k: v for k, v in u.items() if k not in HIDDEN}


def pin_problem(pin):
    """None for a PIN the Hub accepts (6 to 12 characters), else "missing" | "short" | "long"."""
    if not isinstance(pin, str) or not pin:
        return "missing"
    if len(pin) < PIN_MIN:
        return "short"
    if len(pin) > PIN_MAX:
        return "long"
    return None


def _size(v):
    return len(json.dumps(v, separators=(",", ":")))


def prefs_change(body):
    """(the settings to save, None) or (None, why not): only PREF_SHAPES, each the shape the Hub keeps, each at most
    PREF_MAX_BYTES as JSON."""
    if not isinstance(body, dict) or not body:
        return None, "nothing to save"
    out = {}
    for k, v in body.items():
        shape = PREF_SHAPES.get(k)
        if shape is None:
            return None, f"{k}: not a setting of yours"
        if not isinstance(v, shape):
            return None, f"{k}: {'a list' if shape is list else 'an object'}"
        if _size(v) > PREF_MAX_BYTES:
            return None, f"{k}: too large"
        out[k] = v
    return out, None


def _ids(v):
    if not isinstance(v, list) or len(v) > IDS_MAX:
        return None
    if not all(isinstance(x, str) and 0 < len(x) <= ID_MAX for x in v):
        return None
    return list(v)


def roles_change(body):
    """(the roles to set, None) or (None, why not): {role, orgRole, leadDivisions, leadUnits} as the Hub's add and
    edit boxes send them (it works out a lead's divisions, a CTO's units and the CEO's scope itself)."""
    if not isinstance(body, dict):
        return None, "not an object"
    role, org = body.get("role"), body.get("orgRole")
    if role not in ROLES:
        return None, "role: admin or user"
    if org not in ORG_ROLES:
        return None, "orgRole: ic, lead, cto or ceo"
    divs, units = _ids(body.get("leadDivisions")), _ids(body.get("leadUnits"))
    if divs is None:
        return None, "leadDivisions: a list of ids"
    if units is None:
        return None, "leadUnits: a list of ids"
    return {"role": role, "orgRole": org, "leadDivisions": divs, "leadUnits": units}, None


def set_roles(u, roles):
    for k in ("role", "orgRole", "leadDivisions", "leadUnits"):
        u[k] = roles[k]


def demote_others(users, email, org):
    """Making `email` the CTO or the CEO moves anyone else in that role back to an individual contributor, with
    both scopes cleared, as the Hub's enforceSingleCTO and enforceSingleCEO did. Returns their emails."""
    if org not in ("cto", "ceo"):
        return []
    me = norm_email(email)
    moved = []
    for u in users:
        if isinstance(u, dict) and u.get("orgRole") == org and norm_email(u.get("email")) != me:
            u["orgRole"], u["leadDivisions"], u["leadUnits"] = "ic", [], []
            moved.append(u.get("email"))
    return moved


def has_admin(users):
    """Whether someone can still manage the Hub: an admin who isn't disabled."""
    return any(isinstance(u, dict) and u.get("role") == "admin" and not u.get("disabled") and norm_email(u.get("email"))
               for u in users)


def accounts(users):
    return any(isinstance(u, dict) and norm_email(u.get("email")) for u in users)


def new_user(email, pin_fields, roles, now):
    """A record shaped as the Hub's createUserRecord made one."""
    u = {"email": norm_email(email), "role": roles["role"], "orgRole": roles["orgRole"],
         "leadDivisions": list(roles["leadDivisions"]), "leadUnits": list(roles["leadUnits"])}
    u.update(pin_fields)
    u.update({"configuredTiles": [], "groupingConfig": {"projects": [], "leadership": []},
              "leadershipViewFilter": ["objective"], "createdAt": now, "lastLogin": None, "disabled": False})
    return u


def remove(users, email):
    """Take every record with this email out of the list (the Hub's filter did); how many went."""
    want = norm_email(email)
    keep = [u for u in users if not (isinstance(u, dict) and norm_email(u.get("email")) == want)]
    gone = len(users) - len(keep)
    users[:] = keep
    return gone


def settings_change(body):
    """(the Hub settings to save, None) or (None, why not): the two the admin screens change, trackers (the
    division links) and activeQuarter ('' to follow the calendar)."""
    if not isinstance(body, dict) or not body:
        return None, "nothing to save"
    out = {}
    for k, v in body.items():
        if k == "trackers":
            if not isinstance(v, list) or len(v) > TRACKERS_MAX or not all(isinstance(t, dict) for t in v):
                return None, "trackers: a list of objects"
        elif k == "activeQuarter":
            if not isinstance(v, str) or (v and not QUARTER.match(v)):
                return None, "activeQuarter: like 2026Q3, or empty"
        else:
            return None, f"{k}: not a setting the Hub's screens change"
        out[k] = v
    if _size(out) > SETTINGS_MAX_BYTES:
        return None, "too large"
    return out, None


def merged_settings(stored, change, email, at_iso):
    """The settings to write: the stored ones with this change, as the Hub's admin saves merged them, and no copy of
    the broker token (the broker hands out its own: served_settings)."""
    out = dict(stored) if isinstance(stored, dict) else {}
    out.pop("brokerToken", None)
    out.update(change)
    out["version"] = out.get("version") or 1
    out["updatedAt"] = at_iso
    out["updatedBy"] = email
    return out


def served_settings(stored, broker_token):
    """The settings as the page gets them: the stored ones, with the broker's own current token in place of any copy
    the bin still holds, so changing BROKER_TOKEN on the broker reaches every signed-in Hub."""
    out = dict(stored) if isinstance(stored, dict) else {}
    out.pop("brokerToken", None)
    if broker_token:
        out["brokerToken"] = broker_token
    return out

#!/usr/bin/env python3
"""
hub_first_admin.py: make the Hub's first admin while its users bin is empty (December 3, 2026).

The Hub no longer lets whoever opens an empty Hub create an admin. Run this instead, with the broker's own settings,
so its key never goes in a file or your shell history. Link the broker's Railway service once (`railway link`), then:

    railway run python ops/hub_first_admin.py
    railway run python ops/hub_first_admin.py --email name@celadyne.com

It needs JSONBIN_MASTER_KEY and USERS_BIN, the broker's. It asks for the email (unless given) and the PIN twice
without showing it, hashes the PIN as the Hub does (broker/auth_store.py: PBKDF2-SHA256, 200,000 rounds, a random
salt), and writes one admin to the users bin. If anyone is already in the bin it stops and changes nothing. It never
prints the key or the bin's id. Standard library only.
"""
import argparse
import getpass
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "broker"))
import auth_store  # noqa: E402
import hub_store   # noqa: E402

JSONBIN = "https://api.jsonbin.io/v3/b"
ALREADY = "The users bin already has accounts. Use Settings › Users in the Hub."
ADMIN = {"role": "admin", "orgRole": "ic", "leadDivisions": [], "leadUnits": []}


def first_admin(record, email, pin, now):
    """(the users bin to write, None) or (None, why not). Pure: no I/O."""
    if record is not None and not isinstance(record, dict):
        return None, "The users bin holds something other than a users record. Nothing was saved."
    users = (record or {}).get("users")
    if users is None:
        users = []
    if not isinstance(users, list):
        return None, "The users bin holds something other than a list of users. Nothing was saved."
    if hub_store.accounts(users):
        return None, ALREADY
    e = auth_store.norm_email(email)
    if not e or len(e) > auth_store.MAX_EMAIL or "@" not in e or any(c.isspace() for c in e):
        return None, "That isn’t an email address. Nothing was saved."
    problem = hub_store.pin_problem(pin)
    if problem:
        return None, hub_store.PIN_WORDS[problem] + " Nothing was saved."
    out = dict(record or {})
    out["users"] = [hub_store.new_user(e, auth_store.new_pin(pin), ADMIN, now)]
    out.setdefault("schemaVersion", 1)
    return out, None


def _cause(e):
    if isinstance(e, urllib.error.HTTPError):
        return f"JSONBin answered {e.code}"
    return f"JSONBin couldn’t be reached ({type(getattr(e, 'reason', e)).__name__})"


def jsonbin_get(bin_id, key):
    """The bin's record, or None when JSONBin has no such bin."""
    req = urllib.request.Request(f"{JSONBIN}/{bin_id}/latest", headers={"X-Master-Key": key, "X-Bin-Meta": "false"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise RuntimeError(_cause(e)) from None
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise RuntimeError(_cause(e)) from None


def jsonbin_put(bin_id, key, record):
    req = urllib.request.Request(f"{JSONBIN}/{bin_id}", data=json.dumps(record).encode("utf-8"), method="PUT",
                                 headers={"Content-Type": "application/json", "X-Master-Key": key})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            r.read()
    except (urllib.error.URLError, OSError) as e:
        raise RuntimeError(_cause(e)) from None


def main(argv=None, ask=input, ask_secret=getpass.getpass, get=jsonbin_get, put=jsonbin_put, env=os.environ,
         say=print, now=lambda: int(time.time() * 1000)):
    ap = argparse.ArgumentParser(description="Make the Hub's first admin while its users bin is empty.")
    ap.add_argument("--email", help="the first admin's email (asked for if left out)")
    args = ap.parse_args(argv)
    key, bin_id = (env.get("JSONBIN_MASTER_KEY") or "").strip(), (env.get("USERS_BIN") or "").strip()
    if not key or not bin_id:
        say("Set JSONBIN_MASTER_KEY and USERS_BIN: `railway run` gives this script the broker’s.")
        return 2
    try:
        record = get(bin_id, key)
    except RuntimeError as e:
        say(f"Couldn’t read the users bin: {e}. Nothing was saved.")
        return 1
    if record is None:
        say("JSONBin has no bin with the id in USERS_BIN. Nothing was saved.")
        return 1
    if isinstance(record, dict) and isinstance(record.get("users"), list) and hub_store.accounts(record["users"]):
        say(ALREADY)
        return 1
    email = args.email or ask("Email for the first admin: ")
    pin = ask_secret("PIN, 6 to 12 digits: ")
    if pin != ask_secret("The same PIN again: "):
        say("The PINs don’t match. Nothing was saved.")
        return 1
    out, why = first_admin(record, email, pin, now())
    if why:
        say(why)
        return 1
    try:
        put(bin_id, key, out)
    except RuntimeError as e:
        say(f"Couldn’t save to the users bin: {e}. Nothing was saved.")
        return 1
    say(f"Saved {out['users'][0]['email']} as an admin. Sign in at the Hub.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

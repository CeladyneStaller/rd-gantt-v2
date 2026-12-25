#!/usr/bin/env python3
"""
score_backups.py — give the broker the nights only your own backup folders know (December 23, 2026; scores over time,
T-5 A: claude/scores-over-time.md in the project docs).

The broker scores every night it has a copy of by itself. A folder made with ops/backup_docs.py before those copies began
holds a day the broker has nothing for. For each folder given, this says which night it stands for; with --yes it sends
the folder's documents to the broker, which works that night's scores out and keeps them (POST /scores/nights). The
documents themselves are not kept there and nothing else changes. A night the broker already has stays as it is.

Which night: the one nearest the time the folder was made, in this computer's time zone. Made before noon, it is the
night before; from noon on, that day's own. --day says otherwise, for one folder.

    railway run python ops/score_backups.py backup-20261015-092941 backup-20261109-164311          # say what it would do
    railway run python ops/score_backups.py backup-20261015-092941 backup-20261109-164311 --yes    # do it

`railway run` hands it BROKER_TOKEN, and HUB_SESSION_SECRET to sign in as the CTO, as for a restore. Standard library
only. BROKER_URL is read as in backup_docs.py.
"""
import argparse
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import backup_docs as bd  # noqa: E402
from backup_docs import BrokerError  # noqa: E402

DAY0 = datetime.date(2020, 1, 1)
COUNTS = re.compile(r"^(?:portfolio|orders|(?:EXEC|BIZ|SPEC)-.+)$")        # what a score rests on


def made(src_dir):
    """When a folder was made, in this computer's time: its manifest says; else its name does; else None."""
    try:
        with open(os.path.join(src_dir, bd.MANIFEST), encoding="utf-8") as fh:
            at = datetime.datetime.strptime(json.load(fh)["createdAt"], "%Y-%m-%dT%H:%M:%SZ")
        return at.replace(tzinfo=datetime.timezone.utc).astimezone()
    except (OSError, ValueError, KeyError, TypeError):
        pass
    m = re.search(r"(\d{8}-\d{6})", os.path.basename(os.path.normpath(src_dir)))
    try:
        return datetime.datetime.strptime(m.group(1), "%Y%m%d-%H%M%S").astimezone() if m else None
    except ValueError:
        return None


def night_for(at):
    return at.date() - datetime.timedelta(days=1) if at.hour < 12 else at.date()


def read(src_dir):
    """{document name: document} of a folder, the ones a score rests on."""
    if not os.path.isdir(src_dir):
        raise BrokerError(f"{src_dir} is not a folder")
    docs = {}
    for doc_id, fname in bd._saved_entries(src_dir):
        if not COUNTS.match(doc_id):
            continue
        path = os.path.join(src_dir, fname)
        try:
            with open(path, encoding="utf-8") as fh:
                docs[doc_id] = json.load(fh)["doc"]
        except (OSError, ValueError, KeyError, TypeError) as e:
            raise BrokerError(f"{path}: not a saved broker document ({type(e).__name__}). Nothing was sent.") from None
    if not isinstance(docs.get("portfolio"), dict):
        raise BrokerError(f"{src_dir} holds no plan (portfolio), so it can't be scored. Nothing was sent.")
    return docs


def words(day):
    return day.strftime("%B ") + str(day.day) + day.strftime(", %Y")


def run(broker, folders, yes, day=None, log=print):
    todo = []
    for f in folders:                                  # every folder read before the first is sent
        docs, at = read(f), made(f)
        night = day or (night_for(at) if at else None)
        if night is None:
            raise BrokerError(f"{f}: neither its manifest nor its name says when it was made. Give --day YYYY-MM-DD.")
        todo.append((f, at, night, docs))
    signed = {}
    if yes:
        signed, who = bd.sign_in(broker)
        if not who:
            raise BrokerError("the broker takes this from the CTO or the CEO only. Run it with `railway run`, which hands it "
                              "HUB_SESSION_SECRET. Nothing was sent.")
        log(f"sending as {who}")
    kept = 0
    for f, at, night, docs in todo:
        when = f"made {words(at)} at {at.strftime('%H:%M')}" if at else "no time given"
        if not yes:
            log(f"{os.path.basename(os.path.normpath(f))}: {when}, so it would be the night of {words(night)} ({len(docs)} documents)")
            continue
        body = {"day": (night - DAY0).days, "copy": os.path.basename(os.path.normpath(f)), "docs": docs}
        if at:
            body["taken"] = int(at.timestamp() * 1000)
        status, res = broker.request("POST", "/scores/nights", body, headers=signed)
        if status in (404, 405):
            raise BrokerError("the broker doesn't score nights yet: deploy it first. Nothing was sent.")
        if status != 200 or not isinstance(res, dict):
            said = res.get("message") if isinstance(res, dict) else None
            raise BrokerError(f"{f}: {said or bd.explain('POST', '/scores/nights', status, res)}")
        kept += 1 if res.get("kept") else 0
        log(f"{os.path.basename(os.path.normpath(f))}: {when}. The night of {words(night)} "
            + (f"is kept, {res.get('n')} scores" if res.get("kept") else "was there already, and stays as it is"))
    if not yes:
        log("nothing was sent. Run it again with --yes to do it.")
    return kept


def main(argv=None):
    ap = argparse.ArgumentParser(description="Score the nights that only your own backup folders hold.")
    ap.add_argument("folders", nargs="+", metavar="DIR", help="a folder made with ops/backup_docs.py")
    ap.add_argument("--day", help="the night it stands for, YYYY-MM-DD (with one folder)")
    ap.add_argument("--yes", action="store_true", help="really send them (without it, only say what it would do)")
    args = ap.parse_args(argv)
    if args.day and len(args.folders) > 1:
        ap.error("--day is for one folder")
    try:
        day = datetime.date.fromisoformat(args.day) if args.day else None
    except ValueError:
        ap.error("--day is a date like 2026-10-14")
    token = (os.environ.get("BROKER_TOKEN") or "").strip()
    if args.yes and not token:
        print("set BROKER_TOKEN (the broker's bearer token), or run this with `railway run`", file=sys.stderr)
        return 2
    url = (os.environ.get("BROKER_URL") or bd.DEFAULT_BROKER).strip().rstrip("/")
    if "://" not in url:
        url = "https://" + url
    try:
        run(bd.Broker(url, token), args.folders, args.yes, day)
    except BrokerError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

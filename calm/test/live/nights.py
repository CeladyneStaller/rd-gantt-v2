#!/usr/bin/env python3
"""
nights.py: nights for the local broker, made the way the real one makes them (December 23; scores over time). For each
day given, the documents as they stood are written as that night's copy (backup_store.write, 9:00 UTC the morning after)
and scored from it (score_routes.tick), in the volume folder a broker started with RAILWAY_VOLUME_MOUNT_PATH reads.

    python3 nights.py VOLUME [--broker-dir DIR] < {"nights": [{"day": 2476, "docs": {"portfolio": {…}, …}}, …], "keep": false}

keep: false takes the copies away once they are scored, so the page's Backups shows none. Prints how many were kept.
e2e.js and perf.js call it; the documents come from ../nights.js (the sample as it stood on a day).
"""
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
volume = os.path.abspath(sys.argv[1])
broker = sys.argv[sys.argv.index("--broker-dir") + 1] if "--broker-dir" in sys.argv else os.environ.get("BROKER_DIR") or os.path.join(HERE, "..", "..", "..", "broker")
for k in ("BACKUP_DIR", "SCORES_DB", "USAGE_DB"):
    os.environ.pop(k, None)
os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = volume
os.environ.setdefault("BROKER_TOKEN", "test-token")
sys.path.insert(0, os.path.abspath(broker))
import backup_store  # noqa: E402
import score_routes  # noqa: E402
import score_store  # noqa: E402

asked = json.load(sys.stdin)
last = 0
for n in asked["nights"]:
    at = score_store.ends(n["day"]) / 1000
    last = max(last, at)
    backup_store.write("night", {k: {"version": 1, "etag": "1", "updatedAt": at - 60, "doc": d} for k, d in n["docs"].items()}, at)
kept = score_routes.tick(last)
if not asked.get("keep"):
    shutil.rmtree(backup_store.folder(), ignore_errors=True)
print(json.dumps({"kept": kept, "nights": len(score_store.days()), "failed": {str(k): v["why"] for k, v in score_routes._FAILED.items()}}))

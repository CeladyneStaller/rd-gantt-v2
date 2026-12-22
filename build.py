#!/usr/bin/env python3
"""
build.py — build the six apps and the Usage page, and refresh the broker's engine copy
===================================================================

The apps are the Calm workspace (source in calm/). This builds them from calm/ against this repo's own
rdcore.js and writes the single-file pages beside this script (RD_OUT overrides):

    planning_app.html  execution_app.html  sales_app.html  product_designer.html  my_projects.html  orders_app.html
    usage_app.html     (the CTO's Usage page, November 30: linked from nowhere, opened with the usage key)
    version.json       (each page's version, December 21: an open page reads it to know a newer one is out)

    python build.py            # build the six apps and the Usage page, and the practice copies of the six in practice/
    python build.py --check    # run the Node core harness and every Calm suite first, then build
    python build.py --help-reviewed [folders]   # stamp the help words as reviewed (calm/help/reviewed.json)
    python build.py --release  # stamp the pages as announced by the newest note in calm/RELEASES.md

The old shell templates (*_app.template.html) are retired; calm/ is the source of truth for the pages.
"""

import datetime
import filecmp
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# OUT was hardcoded to the sandbox path, which on a Windows checkout resolves to C:\mnt\user-data\outputs.
# Same convention sweep.py already uses: sandbox writes there, a real checkout writes beside the script.
SANDBOX = os.path.isdir("/mnt/user-data/outputs") and os.path.isdir("/home/claude")
OUT = os.environ.get("RD_OUT") or ("/mnt/user-data/outputs" if SANDBOX else HERE)
CORE = os.path.join(HERE, "rdcore.js")
CALM = os.path.join(HERE, "calm")
PAGES = ("planning_app.html", "execution_app.html", "sales_app.html", "product_designer.html", "my_projects.html", "orders_app.html", "usage_app.html")
# each live page's version, beside the pages: publish it with them (calm/kit/version.js, December 21)
VERSION_FILE = "version.json"
# the practice copies (help's patch 2): the six apps under the same names, in practice/ beside them (no Usage page)
PRACTICE_PAGES = tuple(p for p in PAGES if p != "usage_app.html")

# The broker deploys from its own root, so the engine it serves to the R&D Hub is a SECOND copy of rdcore.js
# living in the broker's directory. A copy you have to remember to make is a copy that drifts — and when it
# drifts nothing breaks loudly: the Hub and the apps simply band the same score differently. Editing the engine
# and refreshing the broker's copy are two thoughts; this makes them one action.
# No-op when there is no broker directory here, so this is harmless for any other checkout.
BROKER_DIRS = ("Broker", "broker")


def sync_broker_copy():
    """Copy rdcore.js into the broker's deploy root, if it lives in this tree. Returns (path, changed) or None.
    Byte-for-byte: the broker hashes the file after Python's universal-newline read, so a verbatim copy
    produces the identical etag regardless of the checkout's line endings."""
    for d in BROKER_DIRS:
        bdir = os.path.join(HERE, d)
        if not os.path.isdir(bdir):
            continue
        dst = os.path.join(bdir, "rdcore.js")
        if os.path.exists(dst) and filecmp.cmp(CORE, dst, shallow=False):
            return dst, False
        shutil.copy2(CORE, dst)
        return dst, True
    return None


def run_check() -> None:
    print("→ running core harness (node core.test.js)")
    r = subprocess.run(["node", os.path.join(HERE, "core.test.js")], capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    if r.returncode != 0:
        sys.stderr.write(r.stderr)
        sys.exit("core harness FAILED — aborting build")
    print("→ building the Calm sample boards and running every Calm suite")
    r = subprocess.run([sys.executable, os.path.join(CALM, "build.py")], cwd=CALM, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stdout.write(r.stdout + r.stderr)
        sys.exit("Calm sample build FAILED — aborting build")
    # the suites run Python too (the board parser, the live builds): hand them this interpreter, so a machine
    # without `python3` (Windows) works
    env = dict(os.environ, RD_PYTHON=sys.executable)
    r = subprocess.run(["node", os.path.join(CALM, "test", "run_all.js")], cwd=CALM, capture_output=True, text=True, env=env)
    tail = (r.stdout or "").strip().splitlines()[-1:] or ["(no output)"]
    print("  " + tail[0])
    if r.returncode != 0:
        sys.stdout.write(r.stdout)
        sys.exit("Calm suites FAILED — aborting build")


# ---- help stamps (December 8, claude/help-rollout-plan.md; CONTRACT.md §10). calm/test/help.js computes the same
# fingerprints in Node and refuses a folder whose code changed since its words were reviewed, and pages whose
# sources changed since the newest release note was stamped.
HELP_DIR = os.path.join(CALM, "help")
REVIEWED = os.path.join(HELP_DIR, "reviewed.json")
RELEASED = os.path.join(HELP_DIR, "released.json")


def _fp(files):
    """files: [(rel, abs)] -> a short sha256 over each name and its text (line endings as LF)"""
    h = hashlib.sha256()
    for rel, ab in sorted(files):
        with open(ab, "rb") as f:
            data = f.read().replace(b"\r\n", b"\n")
        h.update(rel.encode("utf-8") + b"\n" + data + b"\n")
    return h.hexdigest()[:16]


def _walk(base, rel_root):
    out = []
    for d, dirs, files in os.walk(base):
        dirs[:] = sorted(x for x in dirs if not x.startswith("."))
        for f in sorted(files):
            if f.startswith("."):
                continue
            ab = os.path.join(d, f)
            out.append((os.path.relpath(ab, rel_root).replace(os.sep, "/"), ab))
    return out


def help_folders():
    """every shell and module folder with words: calm/apps/<app> and calm/mods/<m> holding a help.js"""
    out = []
    for top in ("apps", "mods"):
        for name in sorted(os.listdir(os.path.join(CALM, top))):
            if os.path.exists(os.path.join(CALM, top, name, "help.js")):
                out.append(top + "/" + name)
    return out


def folder_prints(folder):
    """(code, words): the folder's code without its words and docs, and its words"""
    files = _walk(os.path.join(CALM, folder), CALM)
    code = [x for x in files if not x[0].endswith("/help.js") and not x[0].endswith(".md")]
    words = [x for x in files if x[0].endswith("/help.js")]
    return _fp(code), _fp(words)


def page_sources():
    """everything that goes into a page but the words, the notes, docs and tests: rdcore.js, calm/kit, calm/apps, calm/mods"""
    files = [("rdcore.js", CORE)]
    for top in ("kit", "apps", "mods"):
        for rel, ab in _walk(os.path.join(CALM, top), CALM):
            if rel.endswith(".md") or re.match(r"^(apps|mods)/[^/]+/help\.js$", rel):
                continue
            files.append(("calm/" + rel, ab))
    return _fp(files)


def _load(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(obj, indent=2, sort_keys=True) + "\n")


def help_reviewed(names):
    """stamp the words as reviewed: every folder whose words changed with its code, and every folder named
    (one whose code changed while nothing a person sees did)"""
    stamps = _load(REVIEWED)
    folders = help_folders()
    named = set()
    for n in names:
        hit = [f for f in folders if f == n or f.split("/")[1] == n]
        if not hit:
            sys.exit(f"--help-reviewed: no folder with words is called {n!r} (folders: {', '.join(f.split('/')[1] for f in folders)})")
        named.update(hit)
    today = datetime.date.today().isoformat()
    done, left = [], []
    for f in folders:
        code, words = folder_prints(f)
        was = stamps.get(f)
        if was and was.get("code") == code and was.get("words") == words:
            continue
        if f in named or not was or was.get("code") == code or was.get("words") != words:
            stamps[f] = {"code": code, "words": words, "day": today}
            done.append(f)
        else:
            left.append(f)
    for f in list(stamps):
        if f not in folders:
            del stamps[f]
    _save(REVIEWED, stamps)
    print("help words reviewed: " + (", ".join(done) if done else "nothing new"))
    if left:
        print("still to review (code changed, words didn't): " + ", ".join(left))
        print("  update their help.js, or if nothing a person sees changed: python build.py --help-reviewed " + " ".join(x.split("/")[1] for x in left))


def help_release():
    """stamp the pages as announced: refused while the newest note is the one already stamped"""
    sys.path.insert(0, CALM)
    import importlib.util
    spec = importlib.util.spec_from_file_location("calm_build", os.path.join(CALM, "build.py"))
    cb = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cb)
    with open(os.path.join(CALM, "RELEASES.md"), encoding="utf-8") as f:
        notes = cb.read_notes(f.read())
    if not notes:
        sys.exit("--release: calm/RELEASES.md has no notes")
    top = notes[0]
    was = _load(RELEASED)
    src = page_sources()
    if was.get("sources") == src:
        print(f"--release: the pages haven't changed since {was.get('note')}; nothing to stamp")
        return
    if was.get("note") == top["id"]:
        sys.exit(f"--release: the pages changed since the last release note ({top['date']}, {top['title']}). Add a note at the top of "
                 "calm/RELEASES.md, or a quiet one for a fix, then run python build.py --release again.")
    _save(RELEASED, {"sources": src, "note": top["id"], "day": datetime.date.today().isoformat()})
    print(f"released: {top['date']} {top['title']}")


def main():
    if "--help-reviewed" in sys.argv:
        i = sys.argv.index("--help-reviewed")
        help_reviewed([a for a in sys.argv[i + 1:] if not a.startswith("--")])
        return
    if "--release" in sys.argv:
        help_release()
        return
    if "--check" in sys.argv:
        run_check()
    if not os.path.isdir(CALM):
        sys.exit(f"missing {CALM}: the apps are built from calm/")
    os.makedirs(OUT, exist_ok=True)
    r = subprocess.run([sys.executable, os.path.join(CALM, "standalone.py"), "--live", "--out=" + OUT], cwd=CALM)
    if r.returncode != 0:
        sys.exit("Calm live build FAILED")
    missing = [p for p in PAGES + (VERSION_FILE,) if not os.path.exists(os.path.join(OUT, p))]
    if missing:
        sys.exit("build did not produce: " + ", ".join(missing))
    # the practice copies (help's patch 2, board W3): the six apps on the sample data, beside the live pages
    r = subprocess.run([sys.executable, os.path.join(CALM, "standalone.py"), "--practice", "--out=" + os.path.join(OUT, "practice")], cwd=CALM)
    if r.returncode != 0:
        sys.exit("Calm practice build FAILED")
    missing = [p for p in PRACTICE_PAGES if not os.path.exists(os.path.join(OUT, "practice", p))]
    if missing:
        sys.exit("build did not produce practice/" + ", practice/".join(missing))

    synced = sync_broker_copy()
    if synced:
        dst, changed = synced
        rel = os.path.relpath(dst, HERE)
        print(f"\u2713 {'updated' if changed else 'already current'}: {rel}  (the engine the Hub loads)")
        if changed:
            print(f"  commit {rel} and redeploy the broker, or the Hub keeps the old engine")

    print("\nbuild complete:")
    for name in PAGES:
        kb = round(os.path.getsize(os.path.join(OUT, name)) / 1024, 1)
        print(f"   {OUT}/{name}  ({kb} KB)")
    print(f"   {OUT}/{VERSION_FILE}  (each page's version: publish it with the pages)")
    for name in PRACTICE_PAGES:
        kb = round(os.path.getsize(os.path.join(OUT, "practice", name)) / 1024, 1)
        print(f"   {OUT}/practice/{name}  ({kb} KB)")


if __name__ == "__main__":
    main()

"""
score_engine.py: what the broker has the pages' own engine work out (December 23, 2026): one night's scores (N-3 of the
suite audit, T-1 A), and what the Analysis Portal's samples change (N-6). rdcore.js, the file build.py copies beside this
one and the pages carry, is run by QuickJS (the quickjs-ng package), so a number is the number the pages show.

    scores(docs, day) -> {key: number}      rdcore.js nightScores(docs, day), which says what the keys are
    portal(asked)     -> {day, follow, docs, says}      rdcore.js portal.run(asked), which says what they are
    ready()           -> "" when the engine can run here, else why it can't

Each run is a process of its own, which takes the documents, answers and ends. So what it used is given back, a fault in
it can't stop the broker, and it is handed the documents and nothing else: no key, token or address is in its
environment.
"""
import importlib.util
import json
import os
import subprocess
import sys

ENGINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rdcore.js")
SECONDS = 60                      # a night takes well under one
MEMORY = 512 * 1024 * 1024        # and about 30 MB
PASSED_ON = ("PATH", "LD_LIBRARY_PATH", "LANG", "LC_ALL", "SYSTEMROOT")     # what a Python needs to start, and no more


ASKS = {"scores": "RDCore.nightScores(a.docs, a.day)", "portal": "RDCore.portal.run(a)"}


class Failed(Exception):
    """What couldn't be worked out, in a few words with nothing of the documents in them."""


def _package():
    """The folder quickjs is in, '' without it: handed to the process, which has no settings to find it by."""
    spec = importlib.util.find_spec("quickjs")
    return os.path.dirname(os.path.dirname(spec.origin)) if spec and spec.origin else ""


def ready():
    if not _package():
        return "the quickjs-ng package isn’t installed"
    return "" if os.path.isfile(ENGINE) else "rdcore.js isn’t beside the broker"


def scores(docs, day):
    return _ask("scores", {"docs": docs, "day": day})


def portal(asked):
    return _ask("portal", asked)


def _ask(what, given):
    why = ready()
    if why:
        raise Failed(why)
    env = {k: os.environ[k] for k in PASSED_ON if k in os.environ}
    try:
        r = subprocess.run([sys.executable, "-I", os.path.abspath(__file__), _package(), ENGINE, what], env=env, timeout=SECONDS,
                           input=json.dumps(given).encode("ascii"), capture_output=True)
    except subprocess.TimeoutExpired as e:
        raise Failed(f"it took more than {SECONDS} seconds") from e
    except OSError as e:
        raise Failed(f"it couldn’t be started ({type(e).__name__})") from e
    if r.returncode:
        said = r.stderr.decode("utf-8", "replace").strip().splitlines()
        raise Failed(said[-1][:160] if said else f"it stopped by itself ({r.returncode})")
    try:
        out = json.loads(r.stdout)
    except ValueError as e:
        raise Failed("it gave no answer") from e
    return out


def _process():
    """The process: the package's folder, the engine's file and what is asked (ASKS) as arguments, what it is given in, the
    answer out."""
    sys.path.append(sys.argv[1])
    import quickjs
    with open(sys.argv[2], encoding="utf-8") as fh:
        engine = fh.read()
    asked = sys.stdin.buffer.read().decode("ascii")
    js = quickjs.Context()
    js.set_memory_limit(MEMORY)
    js.set_time_limit(SECONDS)
    try:
        js.eval(engine)
        answer = js.eval("(function (t) { var a = JSON.parse(t); return JSON.stringify(" + ASKS[sys.argv[3]] + "); })")(asked)
    except quickjs.JSException as e:
        sys.exit("the engine stopped: " + (str(e).strip().splitlines() or ["no reason given"])[0][:120])
    sys.stdout.write(answer)


if __name__ == "__main__":
    _process()

"""The other half of rules_rec.js: each change a suite recorded, through broker/activity_rules.py as the person who made it.

    rules_rec.py check DIR FILE SUITE BOARD     as a suite ends: what would be stopped, into DIR/found.jsonl
    rules_rec.py report DIR                     as run_all.js --rules ends: says what was, exit code 1 when anything was
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "broker"))


def check(folder, file, suite, board):
    import activity_rules as rules
    kept, found, n = {}, [], [0, 0, 0]           # changes, saves, those nobody was signed in for
    with open(file, encoding="utf-8", errors="surrogatepass") as f:
        for line in f:
            row = json.loads(line)
            if "s" in row:
                kept[row["s"]] = row["j"]
                continue
            c = row["c"]
            n[0] += 1
            users = kept.get(c["users"]) or []
            who = next((u for u in users if c["by"] and str(u.get("email") or "").lower() == c["by"].lower()), None)
            if who is None:
                n[2] += 1
                continue
            for name in c["ch"]:
                old, new = (kept.get(x) or {} for x in c["docs"][name])
                n[1] += 1
                hits = []
                for side in (0, 1):             # the other documents as they were before it, and after: saves go in one by one
                    try:
                        hits += rules.check(name, old, new, who, lambda k: kept.get((c["docs"].get(k) or [None, None])[side]), c["day"], users)
                    except Exception as e:  # noqa: BLE001 — a document the rules can't read is a finding too
                        hits.append({"rule": "error " + type(e).__name__ + ": " + str(e), "obj": "", "paths": []})
                for h in {(h["rule"], h["obj"]): h for h in hits}.values():
                    found.append({"suite": suite, "board": board, "at": c["at"], "by": c["by"], "role": who.get("orgRole") or "ic", "doc": name, "rule": h["rule"], "obj": h["obj"],
                                  "what": ["".join("[%s]" % s["v"] if isinstance(s, dict) else ".%s" % s for s in p).lstrip(".") for p in h["paths"][:3]]})
    with open(os.path.join(folder, "found.jsonl"), "a", encoding="utf-8") as f:
        f.write("".join(json.dumps(x) + "\n" for x in found) + json.dumps({"n": n}) + "\n")


def report(folder):
    path, n, seen, bad = os.path.join(folder, "found.jsonl"), [0, 0, 0], set(), 0
    for line in open(path, encoding="utf-8") if os.path.exists(path) else []:
        x = json.loads(line)
        if "n" in x:
            n = [a + b for a, b in zip(n, x["n"])]
            continue
        k = (x["suite"], x.get("at"), x.get("by"), x.get("rule"))
        if k in seen:
            continue
        seen.add(k)
        bad += 1
        print("STOPPED " + (x["suite"] + " on " + x["board"] + ": " + x["error"] if "error" in x else "%(at)s on %(board)s: %(by)s (%(role)s) in %(doc)s, rule %(rule)s %(obj)s" % x + " " + ", ".join(x["what"])))
    print("the broker's rules: %d changes made by clicking, %d saves of them checked, %d made with nobody signed in; %d would be stopped" % (n[0], n[1], n[2], bad))
    return 1 if bad or not n[1] else 0


if __name__ == "__main__":
    sys.exit(check(*sys.argv[2:]) if sys.argv[1] == "check" else report(sys.argv[2]))

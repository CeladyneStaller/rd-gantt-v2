"""
orders_ops.test.py — the customer orders document (November 9) in the ops scripts: ops/backup_docs.py backs it
up and restores it like every other document, and ops/create_bins.py makes its bin (ONLY=orders). The broker
side (ORDERS_BIN, 404 until made, the first save, 412, 426) is in broker/test_auth_gate.py.

No network: the backup talks to a fake broker object; create_bins.py's doc list is read without running it.

    python orders_ops.test.py
"""
import importlib.util
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = next((d for d in (os.environ.get("RD_OUT"), HERE) if d and os.path.isdir(os.path.join(d, "ops"))), None)
out, fails = [], 0


def ok(cond, msg):
    global fails
    out.append(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        fails += 1


if BASE is None:
    print("FAIL: no ops/ folder beside this harness (or in RD_OUT)")
    sys.exit(1)

spec = importlib.util.spec_from_file_location("backup_docs", os.path.join(BASE, "ops", "backup_docs.py"))
bd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bd)

ORDERS = {"v": 1, "seq": 1043, "processes": {"built-to-order": {"id": "built-to-order", "name": "Built to order", "steps": []}},
          "orders": {"o-1": {"id": "o-1", "no": 1043, "customer": "Ridgeline Power"}}}


class FakeBroker:
    url = "https://broker.example.test"

    def __init__(self, docs):
        self.docs = docs            # doc id -> {version, etag, updatedAt, doc}
        self.calls = []

    def request(self, method, path, body=None, headers=None):
        self.calls.append((method, path, body, dict(headers or {})))
        if path == "/roster":
            return 200, {"users": [{"email": "sam@x.com"}]}
        doc_id = path[len("/state/"):]
        version = doc_id.endswith("/version")
        doc_id = doc_id[:-len("/version")] if version else doc_id
        doc_id = bd.urllib.parse.unquote(doc_id)
        have = self.docs.get(doc_id)
        if method == "GET":
            if have is None:
                return (200, {"version": 0, "etag": "e0", "updatedAt": None}) if version else (404, {"detail": "document not found"})
            return 200, ({k: have[k] for k in ("version", "etag", "updatedAt")} if version else have)
        if method == "PUT":
            n = (have or {}).get("version", 0) + 1
            self.docs[doc_id] = {"version": n, "etag": "e%d" % n, "updatedAt": 1.0, "doc": body["doc"]}
            return 200, {"version": n, "etag": "e%d" % n}
        return 405, {"detail": "no"}


def wrapped(doc, v=3):
    return {"version": v, "etag": "e%d" % v, "updatedAt": 1.0, "doc": doc}


tmp = tempfile.mkdtemp(prefix="orders-ops-")
try:
    quiet = lambda *a, **k: None   # noqa: E731
    # ---- a backup holds the orders document --------------------------------------------------------------
    fb = FakeBroker({"portfolio": wrapped({"divisions": [{"id": "DIV-EL", "kind": "rd"}, {"id": "DIV-BD", "kind": "biz"}]}),
                     "gantt-view": wrapped({}, 0), "orders": wrapped(ORDERS, 7),
                     "EXEC-DIV-EL": wrapped({}), "SPEC-DIV-EL": wrapped({}), "BIZ-DIV-BD": wrapped({})})
    d1 = os.path.join(tmp, "b1")
    man = bd.backup(fb, d1, log=quiet)
    ok("orders" in man["docs"] and man["docs"]["orders"]["version"] == 7, "the manifest lists orders with its version")
    with open(os.path.join(d1, man["docs"]["orders"]["file"]), encoding="utf-8") as fh:
        saved = json.load(fh)
    ok(saved["doc"]["orders"]["o-1"]["no"] == 1043 and saved["etag"] == "e7", "orders.json holds the broker's whole answer")
    ok(("GET", "/state/orders") in [(m, p) for m, p, _, _ in fb.calls], "it is read the way the apps read it: GET /state/orders")
    ok(man["missing"] == [], "nothing missing")
    # ---- before ORDERS_BIN: the backup still completes, listing orders as missing --------------------------
    fb2 = FakeBroker({"portfolio": wrapped({"divisions": []}), "gantt-view": wrapped({}, 0)})
    d2 = os.path.join(tmp, "b2")
    man2 = bd.backup(fb2, d2, log=quiet)
    ok(man2["missing"] == ["orders"] and "orders" not in man2["docs"], "no orders document yet (404): listed as missing, the backup completes")
    ok(not os.path.exists(os.path.join(d2, "orders.json")), "...and no orders.json is written")
    # ---- restore puts it back with If-Match and client ops -------------------------------------------------
    fb3 = FakeBroker({"orders": wrapped({"v": 1, "seq": 1050, "processes": {}, "orders": {}}, 12)})
    lines = []
    done = bd.restore(fb3, d1, yes=False, log=lines.append)
    ok(done == [] and not [c for c in fb3.calls if c[0] == "PUT"], "a dry run writes nothing")
    ok(any(l.strip().startswith("would PUT orders: broker has v12, backup has v7") for l in lines), "the dry run says what it would do to orders")
    done = bd.restore(fb3, d1, yes=True, log=quiet)
    put = [c for c in fb3.calls if c[0] == "PUT" and c[1] == "/state/orders"]
    ok("orders" in done and len(put) == 1, "--yes restores orders")
    ok(put and put[0][3].get("If-Match") == "e12" and put[0][2]["client"] == "ops", "...with If-Match at the broker's current version, as client ops")
    ok(fb3.docs["orders"]["doc"]["orders"]["o-1"]["customer"] == "Ridgeline Power", "...and the saved orders are back")
    # ---- create_bins.py makes the bin (ONLY=orders) -------------------------------------------------------
    src = open(os.path.join(BASE, "ops", "create_bins.py"), encoding="utf-8").read()
    head = src[src.index("DIVISIONS = "):src.index("# doc id -> env var name")]
    ns = {"os": os}
    exec(head, ns)  # noqa: S102 — our own file: the doc list only, no network
    ok("orders" in ns["DOC_IDS"], "create_bins.py makes an orders bin on a fresh setup")
    env_name = src[src.index("def env_name"):src.index("# JSONBin is fronted")]
    exec(env_name, ns)  # noqa: S102
    ok(ns["env_name"]("orders") == "ORDERS_BIN", "...printed as ORDERS_BIN, the variable the broker reads")
    ok("ONLY=orders" in src, "its usage names ONLY=orders for a deployment that already has the other bins")
    root_copy = os.path.join(BASE, "create_bins.py")
    if os.path.exists(root_copy):
        ok(open(root_copy, encoding="utf-8").read() == src, "the repo-root copy of create_bins.py matches ops/")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

for line in out:
    if line.startswith("FAIL"):
        print(line)
print(f"\n{fails}/{len(out)} FAILED" if fails else f"\nPASS - {len(out)} orders ops assertions green")
sys.exit(1 if fails else 0)

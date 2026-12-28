"""
Broker GET /analysis — the read-through route serving the analysis portal's index bin.

Why read-through and not the authoritative _CACHE: that cache is correct only because the
broker is the sole writer of /state/ documents. The portal writes the index bin from outside,
so caching it authoritatively would pin stale metrics. (/roster answers from a list it keeps and reads
the users bin again behind it after five minutes: auth_store.Users.near.)

Driven by calling the real route function with a stubbed _jsonbin_get, so the TTL, the stale
fallback and the envelope unwrapping are all exercised without network.
"""
import importlib.util
import os
import sys

out, fails = [], 0


def ok(c, msg):
    global fails
    out.append(("ok   " if c else "FAIL ") + msg)
    if not c:
        fails += 1


# locate broker_patch.py wherever this harness is run from
CANDIDATES = [
    os.path.join(os.environ.get("RD_SRC", "/home/claude"), "broker_patch.py"),
    "/home/claude/broker_patch.py",
    os.path.join(os.environ.get("RD_OUT", "/mnt/user-data/outputs"), "broker_patch.py"),
]
path = next((p for p in CANDIDATES if os.path.exists(p)), None)
if not path:
    print("FAIL could not locate broker_patch.py")
    sys.exit(1)

spec = importlib.util.spec_from_file_location("broker_patch_under_test", path)
bp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bp)

from fastapi import HTTPException, Response

INDEX = {"schema": 2, "runs": [
    {"job_id": "j-1041", "sample_name": "MEA-17", "script": "Polarization Curve",
     "timestamp": "2026-07-19T14:02:00Z", "bin_id": "68a3f1c1",
     "Data": [{"Analysis": "polcurve", "step": "", "Conditions": {"T_C": 80},
               "key_values": {"OCV": 0.953}}]}
]}


def reset(bin_id="idx-bin"):
    bp.ANALYSIS_INDEX_BIN = bin_id
    bp._analysis_cache = {"at": 0.0, "payload": None}


calls = {"n": 0, "last_bin": None}


def stub(result, count=calls):
    def _get(bin_id):
        count["n"] += 1
        count["last_bin"] = bin_id
        return result
    bp._jsonbin_get = _get


def call():
    r = Response()
    return bp.get_analysis(r), r


# ---- not configured -------------------------------------------------------
reset(None)
try:
    call()
    ok(False, "an unconfigured ANALYSIS_INDEX_BIN raises")
except HTTPException as e:
    ok(e.status_code == 503, "an unconfigured ANALYSIS_INDEX_BIN returns 503, not a crash")

# ---- happy path -----------------------------------------------------------
reset()
calls["n"] = 0
stub({"record": INDEX, "metadata": {"private": True}})
body, resp = call()
ok(body == INDEX, "the index is returned unwrapped from JSONBin's {record, metadata} envelope")
ok(calls["last_bin"] == "idx-bin", "it reads the bin named by ANALYSIS_INDEX_BIN")
ok(resp.headers.get("X-Analysis-Age") == "0", "a fresh read reports age 0")
ok("X-Master-Key" not in {k.lower(): k for k in resp.headers}, "no credential material is echoed to the client")
ok("runs" in body and body["schema"] == 2, "the body is the schema-2 index the engine expects")

# ---- a bare record (no envelope) still works ------------------------------
reset()
stub(INDEX)
body, _ = call()
ok(body == INDEX, "a bin returning the record directly (no envelope) is handled")

# ---- TTL: a second call inside the window does not re-fetch ---------------
reset()
calls["n"] = 0
stub({"record": INDEX})
call()
first = calls["n"]
body2, resp2 = call()
ok(calls["n"] == first, "a second read inside the TTL is served from cache (no second network call)")
ok(body2 == INDEX, "...and returns the same index")
ok(resp2.headers.get("X-Analysis-Age") is not None, "the cached response reports its age")

# ---- TTL expiry re-fetches ------------------------------------------------
reset()
stub({"record": INDEX})
call()
n_after_first = calls["n"]
bp._analysis_cache["at"] -= (bp._ANALYSIS_TTL_S + 1)      # age the cache past its TTL
call()
ok(calls["n"] == n_after_first + 1, "once the TTL expires the index is re-fetched (never pinned stale)")

# ---- portal unreachable, but we have a cached copy ------------------------
reset()
stub({"record": INDEX})
call()
stub(None)
bp._analysis_cache["at"] -= (bp._ANALYSIS_TTL_S + 1)
try:
    body3, resp3 = call()
except HTTPException:
    body3, resp3 = None, Response()          # no fallback -> clean failure below, not a crash
ok(body3 == INDEX, "if the portal is briefly unreachable the last good index is still served")
ok(resp3.headers.get("X-Analysis-Stale") == "1", "...and it is flagged stale so the client can say so")

# ---- portal unreachable with nothing cached -------------------------------
reset()
stub(None)
try:
    call()
    ok(False, "an unreachable portal with no cache raises")
except HTTPException as e:
    ok(e.status_code == 502, "an unreachable portal with no cached copy returns 502")

# ---- a JSONBin ERROR (5xx, timeout) is "unreachable" too — never an empty index, never cached ----
def stub_raise(exc):
    def _get(bin_id):
        calls["n"] += 1
        raise exc
    bp._jsonbin_get = _get


reset()
stub_raise(bp.JSONBinError("JSONBin timed out"))
try:
    call()
    ok(False, "a JSONBin timeout with nothing cached raises")
except HTTPException as e:
    ok(e.status_code == 502, "a JSONBin timeout with no cached copy returns 502, not a crash")
ok(bp._analysis_cache["payload"] is None, "...and the failure caches nothing")

reset()
stub({"record": INDEX})
call()
stub_raise(bp.JSONBinError("JSONBin HTTP 500"))
bp._analysis_cache["at"] -= (bp._ANALYSIS_TTL_S + 1)
try:
    body4, resp4 = call()
except HTTPException:
    body4, resp4 = None, Response()
ok(body4 == INDEX and resp4.headers.get("X-Analysis-Stale") == "1",
   "a JSONBin 500 once the TTL has passed serves the last good index, flagged stale")

# ---- the portal's packed list (December 23): unpacked, so the pages find its samples ----------------
# As the portal writes it (scripts/helpers/jsonbin.py, _index_body): every entry in one, gzip then base64.
import base64
import gzip
import json


def pack(runs, **over):
    raw = json.dumps(runs, separators=(",", ":")).encode("utf-8")
    e = {"job_id": "", "bin_id": "", "script": "", "Data": [], "timestamp": max(str(r.get("timestamp") or "") for r in runs),
         "sample_name": "[%d samples, do not remove: only a newer version of this portal can list them]" % len(runs),
         "packed": {"encoding": "gzip+base64", "data": base64.b64encode(gzip.compress(raw, 9)).decode("ascii")}}
    e.update(over)
    return e


def entry(name, bin_id, at, **kv):
    return {"job_id": "job-" + bin_id, "sample_name": name, "script": "Full Analysis", "timestamp": at, "bin_id": bin_id, "run_date": "2026-12-01",
            "Data": [{"Analysis": "polcurve", "step": "b14", "Conditions": {"T_C": 80}, "key_values": kv or {"OCV": 0.95}}]}


A, B, C = entry("261201_A", "bA", "2026-12-02T10:00:00Z"), entry("261202_B", "bB", "2026-12-03T10:00:00Z"), entry("261203_C", "bC", "2026-12-04T10:00:00Z")
PEOPLE = {"maya@celadyne.com": "Maya Okafor"}
reset()
stub({"record": {"schema": 2, "people": PEOPLE, "runs": [pack([A, B, C])]}, "metadata": {}})
packed_body, _ = call()
ok(packed_body["runs"] == [A, B, C], "a packed list comes back with every sample in it, in order")
ok(packed_body["schema"] == 2 and packed_body["people"] == PEOPLE, "...and what stands beside its entries (its schema, its people)")
ok(not any("packed" in e or "do not remove" in e["sample_name"] for e in packed_body["runs"]), "...without the entry that held them")
stub(None)
again, _ = call()
ok(again["runs"] == [A, B, C], "the cached copy is the unpacked one")

# an older portal adds its run beside the packed ones: of two entries for one sample's bin, the later stands
D = entry("261204_D", "bD", "2026-12-05T10:00:00Z")
late_b, old_a = entry("261202_B", "bB", "2026-12-06T10:00:00Z", OCV=0.97), entry("261201_A", "bA", "2026-12-01T10:00:00Z", OCV=0.5)
reset()
stub({"record": {"schema": 2, "runs": [pack([A, B, C]), D, late_b, old_a]}})
ok(call()[0]["runs"] == [A, C, D, late_b], "entries beside the packed ones count too, the later of two for one sample")

# a list that can't be unpacked is "unreachable", never an empty one
for label, bad in (("a cut-off", pack([A], packed={"encoding": "gzip+base64", "data": pack([A, B, C])["packed"]["data"][:-40]})),
                   ("an unknown encoding", pack([A], packed={"encoding": "zstd", "data": "AAAA"})),
                   ("a packed list that isn't one", pack([A], packed={"encoding": "gzip+base64", "data": base64.b64encode(gzip.compress(b'{"a": 1}')).decode("ascii")}))):
    reset()
    stub({"record": {"schema": 2, "runs": [bad]}})
    try:
        got = call()
    except HTTPException as e:
        got = e
    ok(isinstance(got, HTTPException) and got.status_code == 502 and bp._analysis_cache["payload"] is None, f"{label} packed list is a 502, not an empty list, and isn't cached")
reset()
stub({"record": {"schema": 2, "runs": [pack([A, B, C])]}})
call()
stub({"record": {"schema": 2, "runs": [pack([A], packed={"encoding": "zstd", "data": "AAAA"})]}})
bp._analysis_cache["at"] -= (bp._ANALYSIS_TTL_S + 1)
body5, resp5 = call()
ok(body5["runs"] == [A, B, C] and resp5.headers.get("X-Analysis-Stale") == "1", "...and with an earlier copy, that one is served, flagged stale")
was, bp._ANALYSIS_MAX_BYTES = bp._ANALYSIS_MAX_BYTES, 200
reset()
stub({"record": {"schema": 2, "runs": [pack([A, B, C])]}})
try:
    call()
    ok(False, "a packed list that unpacks past the limit is refused")
except HTTPException as e:
    ok(e.status_code == 502, "a packed list that unpacks past the limit is refused")
bp._ANALYSIS_MAX_BYTES = was

# ---- the route is registered on the router --------------------------------
paths = {getattr(r, "path", None) for r in bp.state_router.routes}
ok("/analysis" in paths, "GET /analysis is registered on the state router")
ok("/roster" in paths, "...alongside /roster, its structural twin")
route = next(r for r in bp.state_router.routes if getattr(r, "path", None) == "/analysis")
ok(any(getattr(d, "dependency", None) is bp.require_token for d in route.dependencies),
   "GET /analysis requires the broker token (test_auth_gate.py drives that over HTTP)")

for line in out:
    if line.startswith("FAIL"):
        print(line)
print(("\n%d/%d FAILED" % (fails, len(out))) if fails
      else "\nPASS - %d broker /analysis assertions green" % len(out))
sys.exit(1 if fails else 0)

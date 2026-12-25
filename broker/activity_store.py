"""
activity_store.py: who changed what (December 22, 2026; N-4). Each save of a document is kept with who made it, when and
in which app, and with what it changed: the records it touched, before and after. The routes and the save itself:
activity_routes.py. Who may change what: activity_rules.py. The pages put a change into words (calm/mods/act).

One SQLite file, on the volume Railway attached to this service (activity.db there; ACTIVITY_DB overrides it, and beside
the usage counts when only USAGE_DB is set). With none of them nothing is kept: the pages then show no history, and the
rules stay on trial. Kept for good (W-6 A): what 25 real days changed is about 25 KB here, compressed.

    saves   one row per save: id, at (ms), who (email, '' when no sign-in stood), app, doc, version, kind, note, would
              kind   save | restore (from a backup) | script (ops/) | refused (the rules were on: nothing was saved)
                     | portal (what the Analysis Portal's samples changed by themselves, portal_routes.py)
                     | people (a role, an account: the Hub's Users) | rules (the trial ended, or began again)
              note   JSON: the backup restored, the person a change in the Hub is about, {back: 1} for a change put back,
                     {samples, why} for the portal's
              would  JSON, what a rule stopped or, on trial, would have: [{rule, obj, who}]; null when nothing
    parts   what a save changed, by what it is about: (ref, save) -> {a, b}, two small documents that hold the touched
              records as they were and as they became. ref: an objective, an order, a model, or a record of the plan;
              '' for the rest. An objective's owners are sent its part of a save, never the others' (W-4 B). An order is
              kept under the objectives that take and deliver it too (also 1), whose histories list it. items: the key
              results, stage-gates, tiles… it touched, a line each, for the history of one of them
    meta    rules {on, at, by}, began (ms)

A part's two documents have the shape of the document itself, holding only the records that changed (each with its own
plain fields, and the changed ones below it) and what their names need: the KPI a reading is of, the workstream of a
gate, the columns of a tile's board, the other key results of the objective, so KR2 is told as KR2. What was deleted is
there whole, so it can be brought back.
"""
import json
import os
import sqlite3
import zlib

from activity_rules import flat, get, key_of, noise, obj_of, rows

PART_MAX = 600_000          # one part's JSON: past it, only how much changed is kept
LIST_MAX = 60               # saves in one answer
SAMPLE = "UPD-PORT-"         # a sample's reading (rdcore.js RD.portal)
SAMPLES_MAX = 300           # and how many of those a save's part says, on either side, beside the ones it changed
ANSWER_MAX = 2_000_000      # and as much text as that: the rest comes with the next page
SKIP = {"history", "audit_log", "log", "pastAgreements"}          # logs a page writes along with a change: it says the same
SKIP_TOP = {"deleted", "corrections", "seq", "seeded", "raidSeq", "v", "schema"}     # and what a document counts or logs as a whole
WHOLE_OUT = {"planVersions": ("snapshot",), "planLockLog": ("doc",)}   # copies of a whole plan, which their document keeps


def _env(name):
    return (os.environ.get(name) or "").strip()


def path():
    if _env("ACTIVITY_DB"):
        return _env("ACTIVITY_DB")
    if _env("RAILWAY_VOLUME_MOUNT_PATH"):
        return os.path.join(_env("RAILWAY_VOLUME_MOUNT_PATH"), "activity.db")
    beside = os.path.dirname(_env("USAGE_DB"))
    return os.path.join(beside, "activity.db") if beside else ""


def enabled():
    return bool(path())


def _connect():
    con = sqlite3.connect(path(), timeout=10)
    con.execute("CREATE TABLE IF NOT EXISTS saves (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, "
                "app TEXT NOT NULL, doc TEXT NOT NULL, version INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT, would TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS parts (save INTEGER NOT NULL, ref TEXT NOT NULL, also INTEGER NOT NULL, items TEXT NOT NULL, z BLOB NOT NULL, "
                "PRIMARY KEY (ref, save, also)) WITHOUT ROWID")
    con.execute("CREATE INDEX IF NOT EXISTS parts_save ON parts (save)")
    con.execute("CREATE INDEX IF NOT EXISTS saves_would ON saves (id) WHERE would IS NOT NULL")
    con.execute("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    return con


class _Open:
    def __enter__(self):
        self.con = _connect()
        return self.con

    def __exit__(self, kind, *_):
        try:
            if kind is None:
                self.con.commit()
            else:
                self.con.rollback()
        finally:
            self.con.close()


# ---- what a save changed, as small documents ---------------------------------------------------------------------------
def ref_of(name, old, new, p):
    """What a change is about: the objective, the order, the model or the plan's own record; '' when it is none."""
    top = p[0]
    if name == "orders":
        return p[1] if top in ("orders", "tracking") and len(p) > 1 and isinstance(p[1], str) else ""
    if name == "portfolio":
        r = (get(old, p[:2]) or get(new, p[:2])) if len(p) > 1 else None
        if not isinstance(r, dict):
            return ""
        return str({"composition": r.get("parent"), "commitState": r.get("itemId"), "planLockLog": r.get("objectiveId"),
                    "kpiUpdates": (next((k for k in rows(old, "kpis") + rows(new, "kpis") if k.get("id") == r.get("kpiId")), {})).get("hostId"),
                    "kpis": r.get("hostId"), "objectiveEdges": r.get("toObj"), "milestoneEdges": r.get("toMs")}.get(top, r.get("id")) or "")
    if top == "objectiveState":
        return p[1]["v"] if len(p) > 1 and isinstance(p[1], dict) else ""
    if top == "modelSpec":
        return p[1] if len(p) > 1 and isinstance(p[1], str) else ""
    return obj_of(old, p, new)


def item_of(old, new, p):
    """The item a change is about, as the pages name it (calm/kit/safe.js itemOf): a KPI, a target or a reading is its key
    result's or stage-gate's, a predecessor its later gate's, a tile's column the tile's."""
    r = get(old, p[:2]) or get(new, p[:2]) if len(p) > 1 else None
    if not isinstance(r, dict) or not isinstance(p[1], dict):
        return ""
    if p[0] == "kpis":
        return str(r.get("hostId") or r.get("id") or "")
    if p[0] == "kpiUpdates":
        k = next((k for k in rows(old, "kpis") + rows(new, "kpis") if k.get("id") == r.get("kpiId")), {})
        return str(k.get("hostId") or k.get("id") or "")
    if p[0] == "stageGateEdges":
        return str(r.get("toGate") or "")
    if p[0] == "boards" and len(p) > 3 and isinstance(p[3], dict):
        return p[3]["v"]
    return p[1]["v"]


def _plain(v):
    return v is None or isinstance(v, (str, int, float, bool)) or (isinstance(v, list) and len(v) <= 12 and all(isinstance(x, (str, int, float)) for x in v))


def _slim(a, b):
    """The plain fields of a record on each side, without those empty on both."""
    ks = [k for k in list(a or {}) + [k for k in (b or {}) if k not in (a or {})]]
    keep = [k for k in ks if not noise({"op": "set", "from": (a or {}).get(k), "to": (b or {}).get(k)}) and _plain((a or {}).get(k)) and _plain((b or {}).get(k))]
    return ({k: a[k] for k in keep if k in a} if a is not None else None, {k: b[k] for k in keep if k in b} if b is not None else None)


class _Part:
    """One part of a save: `a` and `b` grown by the paths of its changes."""

    def __init__(self, old, new):
        self.old, self.new, self.a, self.b, self.n, self.items = old, new, {}, {}, 0, []

    def take(self, p):
        self.n += 1
        i = item_of(self.old, self.new, p)
        if i and i not in self.items:
            self.items.append(i)
        self._walk(self.old, self.new, self.a, self.b, p)

    def _walk(self, o, n, a, b, p):
        s, last = p[0], len(p) == 1
        if isinstance(s, dict):
            ro, rn = (next((x for x in side if key_of(x, s["k"]) == s["v"]), None) if isinstance(side, list) else None for side in (o, n))
            ra, rb = (next((x for x in side if key_of(x, s["k"]) == s["v"]), None) if isinstance(side, list) else None for side in (a, b))
            if last or ro is None or rn is None:          # added, deleted, or changed as one
                for r, was, to in ((ro, ra, a), (rn, rb, b)):
                    if r is not None and isinstance(to, list):
                        if was is not None:
                            to.remove(was)
                        to.append(r)
                return
            if ra is None and rb is None:
                ra, rb = _slim(ro, rn)
                a.append(ra)
                b.append(rb)
            self._walk(ro, rn, ra, rb, p[1:])
            return
        inside = [side.get(s) if isinstance(side, dict) and s in side else None for side in (o, n)]
        by_place = not last and isinstance(p[1], dict) and p[1]["k"] == "#"
        if last or by_place or not all(isinstance(x, (dict, list)) for x in inside) or type(inside[0]) is not type(inside[1]):
            for side, to in ((o, a), (n, b)):
                if isinstance(side, dict) and s in side:
                    to[s] = side[s]
            return
        if s not in a or s not in b:
            a[s], b[s] = ([], []) if isinstance(inside[0], list) else _slim(*inside)
        self._walk(inside[0], inside[1], a[s], b[s], p[1:])

    def with_(self, top, k, v, side_b=True):
        """A record the words need, the same on both sides, when it is on neither yet."""
        if v is None or any(x.get(k) == v for side in (self.a, self.b) for x in rows(side, top)):
            return
        was, now = (next((x for x in rows(d, top) if x.get(k) == v), None) for d in (self.old, self.new))
        r = now or was
        if r is not None:
            stub = _slim(r, r)[0]
            for side in (self.a, self.b):
                if isinstance(side.setdefault(top, []), list):
                    side[top].append(stub)

    def done(self):
        a, b = self.a, self.b
        both = lambda k: rows(a, k) + rows(b, k)   # noqa: E731
        for u in both("kpiUpdates"):
            self.with_("kpis", "id", u.get("kpiId"))
        for e in both("stageGateEdges"):
            self.with_("stageGates", "id", e.get("fromGate"))
            self.with_("stageGates", "id", e.get("toGate"))
        for g in both("stageGates"):
            self.with_("stageGateSets", "id", g.get("setId"))
        for k in both("kpis"):
            self.with_({"stageGate": "stageGates", "component": "stageGates"}.get(flat(k.get("hostType")), "keyResults"), "id", k.get("hostId"))
        # a key result is told by its place among its objective's, so the others come along
        for oid in {flat(r.get("objectiveId")) for r in both("keyResults")}:
            for side, doc in ((a, self.old), (b, self.new)):
                have = {flat(r.get("id")): r for r in rows(side, "keyResults")}
                full = [r for r in rows(doc, "keyResults") if r.get("objectiveId") == oid]
                rest = [r for r in rows(side, "keyResults") if r.get("objectiveId") != oid]
                side["keyResults"] = rest + [have.get(flat(r.get("id"))) or {k: r[k] for k in ("id", "objectiveId", "trackingType") if k in r} for r in full]
        # a tile is told by its columns and swimlanes
        for x in both("boards"):
            for side, doc in ((a, self.old), (b, self.new)):
                r, full = next((y for y in rows(side, "boards") if y.get("id") == x.get("id")), None), next((y for y in rows(doc, "boards") if y.get("id") == x.get("id")), None)
                for k in ("columns", "swimlanes"):
                    if r is not None and full is not None and k not in r and isinstance(full.get(k), list):
                        r[k] = [{q: y[q] for q in ("id", "name") if q in y} for y in full[k] if isinstance(y, dict)]
        some = self._samples(a, b)
        for side in (a, b):
            for top, fields in WHOLE_OUT.items():
                if isinstance(side.get(top), list):
                    side[top] = [{k: v for k, v in x.items() if k not in fields} if isinstance(x, dict) else x for x in side[top]]
        return dict({"a": a, "b": b}, **({"some": some} if some else {}))

    def _samples(self, a, b):
        """A KPI that follows the Analysis Portal is told by what it reads there, and a statistic by every sample it reads, not only the
        ones that came or went. Those of more than SAMPLES_MAX stay out: its id is in what this returns, and the page says no value."""
        for side, doc in ((a, self.old), (b, self.new)):
            full = {flat(k.get("id")): k for k in rows(doc, "kpis")} if rows(side, "kpis") else {}
            for k in rows(side, "kpis"):
                f = (full.get(flat(k.get("id"))) or {}).get("follow")
                if isinstance(f, dict):
                    k["follow"] = f
        ids, some, room = [], [], SAMPLES_MAX
        for u in rows(a, "kpiUpdates") + rows(b, "kpiUpdates"):
            if str(flat(u.get("id"))).startswith(SAMPLE) and flat(u.get("kpiId")) not in ids:
                ids.append(flat(u.get("kpiId")))
        told = {flat(u.get("id")) for u in rows(a, "kpiUpdates") + rows(b, "kpiUpdates")}
        for kid in ids:
            rest = [{f: u[f] for f in ("id", "kpiId", "value") if f in u} for u in rows(self.new, "kpiUpdates")
                    if u.get("kpiId") == kid and str(flat(u.get("id"))).startswith(SAMPLE) and flat(u.get("id")) not in told]      # the same before and after
            if len(rest) > room:
                some.append(kid)
                continue
            room -= len(rest)
            for side in (a, b):
                if isinstance(side.setdefault("kpiUpdates", []), list):
                    side["kpiUpdates"].extend(rest)
        return some


def _takers(name, old, new, p):
    """An order's change is in the history of the objectives that take and deliver it too."""
    if name != "orders" or p[0] != "orders" or len(p) < 2:
        return []
    return list(dict.fromkeys(str(r[k]) for r in (get(old, p[:2]), get(new, p[:2])) if isinstance(r, dict) for k in ("salesObjectiveId", "deliveringObjectiveId") if r.get(k)))


def parts(name, old, new, changes):
    """{(ref, also): {a, b, items}} for a save's changes. A part too large to keep says only how many there were."""
    by = {}
    for c in changes:
        if noise(c) or c["path"][0] in SKIP_TOP or any(isinstance(s, str) and s in SKIP for s in c["path"]):
            continue
        for k in [(str(flat(ref_of(name, old, new, c["path"]))), 0)] + [(r, 1) for r in _takers(name, old, new, c["path"])]:
            by.setdefault(k, _Part(old, new)).take(c["path"])
    out = {}
    for k, p in by.items():
        d = p.done()
        out[k] = dict(d if len(json.dumps(d, ensure_ascii=False)) <= PART_MAX else {"many": p.n}, items=p.items)
    return out


# ---- keeping and reading -------------------------------------------------------------------------------------------------
def _z(d):
    return zlib.compress(json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), 6)


def add(at, who, app, doc, version, kind, by_ref=None, note=None, would=None):
    with _Open() as con:
        cur = con.execute("INSERT INTO saves (at, who, app, doc, version, kind, note, would) VALUES (?,?,?,?,?,?,?,?)",
                          (int(at), who or "", app or "", doc or "", int(version or 0), kind,
                           None if note is None else json.dumps(note, ensure_ascii=False), json.dumps(would, ensure_ascii=False) if would else None))
        con.executemany("INSERT INTO parts (save, ref, also, items, z) VALUES (?,?,?,?,?)",
                        [(cur.lastrowid, r, also, "\n" + "\n".join(d["items"]) + "\n", _z({k: v for k, v in d.items() if k != "items"}))
                         for (r, also), d in (by_ref or {}).items()])
        con.execute("INSERT OR IGNORE INTO meta (k, v) VALUES ('began', ?)", (str(int(at)),))
        return cur.lastrowid


COLS = "s.id, s.at, s.who, s.app, s.doc, s.version, s.kind, s.note, s.would"


def _row(r):
    return {"id": r[0], "at": r[1], "by": r[2], "app": r[3], "doc": r[4], "version": r[5], "kind": r[6],
            "note": json.loads(r[7]) if r[7] else None, "would": json.loads(r[8]) if r[8] else None}


def _filled(con, got, limit, ref=None):
    """The saves of these rows, each with its parts: no more text than one answer takes."""
    out, size = [], 0
    for r in got[:limit]:
        some = [(k, zlib.decompress(z)) for k, z in (
            con.execute("SELECT ref, z FROM parts WHERE save = ? AND also = 0 ORDER BY ref", (r[0],)) if ref is None
            else con.execute("SELECT ref, z FROM parts WHERE ref = ? AND save = ? ORDER BY also", (ref, r[0])))]
        size += sum(len(t) for _, t in some)
        if out and size > ANSWER_MAX:
            return out, True
        out.append(dict(_row(r), parts=[dict(json.loads(t), ref=k) for k, t in some]))
    return out, len(got) > limit


def of(ref, before=None, limit=30, item=""):
    """What was saved about one thing (or one item of it), newest first: ([{…, parts: [{ref, a, b}]}], more). Never a
    refused save: it changed nothing."""
    limit = max(1, min(LIST_MAX, limit))
    with _Open() as con:
        got = con.execute(f"SELECT DISTINCT {COLS} FROM parts p JOIN saves s ON s.id = p.save WHERE p.ref = ? AND p.save < ? AND s.kind <> 'refused' "
                          "AND (? = '' OR instr(p.items, char(10) || ? || char(10)) > 0) ORDER BY p.save DESC LIMIT ?",
                          (ref, before or 1 << 62, item, item, limit + 1)).fetchall()
        return _filled(con, got, limit, ref)


def every(since=0, before=None, by=None, where="", would=False, limit=40):
    """The full list, newest first: ([{…, parts: [{ref, a, b}]}], more). where: a document's name, 'people', or a
    division's id (its three documents)."""
    limit = max(1, min(LIST_MAX, limit))
    q, v = ["s.at >= ?", "s.id < ?"], [int(since or 0), before or 1 << 62]
    q.append("s.would IS NOT NULL" if would else "s.kind <> 'refused'")
    if by is not None:
        q.append("s.who = ?")
        v.append(by)
    if where == "people":
        q.append("s.kind IN ('people', 'rules')")
    elif where in ("portfolio", "orders"):
        q.append("s.doc = ?")
        v.append(where)
    elif where:
        q.append("s.doc IN (?, ?, ?)")
        v += [p + where for p in ("EXEC-", "BIZ-", "SPEC-")]
    with _Open() as con:
        got = con.execute(f"SELECT {COLS} FROM saves s WHERE {' AND '.join(q)} ORDER BY s.id DESC LIMIT ?", v + [limit + 1]).fetchall()
        return _filled(con, got, limit)


def last(refs):
    """{ref: [at, email]}: who changed each last, of those anyone has. A save nobody was signed in for doesn't name one."""
    refs, out = [r for r in dict.fromkeys(refs) if r], {}
    with _Open() as con:
        for i in range(0, len(refs), 400):
            some = refs[i:i + 400]
            for ref, at, who in con.execute(
                    "SELECT t.ref, s.at, s.who FROM (SELECT p.ref AS ref, MAX(p.save) AS save FROM parts p JOIN saves x ON x.id = p.save "
                    f"WHERE p.ref IN ({','.join('?' * len(some))}) AND x.who <> '' AND x.kind <> 'refused' GROUP BY p.ref) t JOIN saves s ON s.id = t.save", some):
                out[ref] = [at, who]
    return out


def people(since=0):
    with _Open() as con:
        return [r[0] for r in con.execute("SELECT DISTINCT who FROM saves WHERE at >= ? ORDER BY who", (int(since or 0),))]


def began():
    """The first save kept (ms), or None."""
    with _Open() as con:
        r = con.execute("SELECT v FROM meta WHERE k = 'began'").fetchone()
    return int(r[0]) if r else None


def rules():
    """{on, at, by}: whether the rules are on, or on trial, since when and by whom. at None: a trial since the start."""
    with _Open() as con:
        r = con.execute("SELECT v FROM meta WHERE k = 'rules'").fetchone()
    return json.loads(r[0]) if r else {"on": False, "at": None, "by": ""}


def set_rules(on, by, at):
    v = {"on": bool(on), "at": int(at), "by": by or ""}
    with _Open() as con:
        con.execute("INSERT OR REPLACE INTO meta (k, v) VALUES ('rules', ?)", (json.dumps(v),))
        con.execute("INSERT INTO saves (at, who, app, doc, version, kind, note) VALUES (?,?,?,?,?,?,?)",
                    (int(at), by or "", "plan", "", 0, "rules", json.dumps({"on": bool(on)})))
    return v


def counts(since=0):
    """Since a moment: how many saves were checked, in how many a rule stopped something, or would have, and how many
    more went in unchecked."""
    with _Open() as con:
        a, b, c = con.execute("SELECT COUNT(*), COUNT(would), COUNT(CASE WHEN note LIKE '%\"unchecked\"%' THEN 1 END) FROM saves WHERE at >= ? AND kind IN ('save', 'script', 'refused')", (int(since or 0),)).fetchone()
    return a - c, b, c

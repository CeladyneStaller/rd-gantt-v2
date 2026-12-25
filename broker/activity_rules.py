"""
activity_rules.py: who may change what (December 22, 2026; N-4, W-2 A). The rules the pages follow, checked by the
broker on every save. Nothing here does I/O: check() takes a document as it is stored and as a page wants to save it, and
says which of the changes this person may not make. The routes and the save itself: activity_routes.py, broker_patch.py.

    check(name, old, new, who, look, day) -> [{rule, obj, paths, who}]
        name    the document: portfolio, orders, EXEC-<div>, BIZ-<div>, SPEC-<div>, gantt-view
        who     the person's record from the users bin, or None when the save carries no sign-in that stands
        look    look(name) -> another document as it is stored, or None (the plan, a division's, the orders; "analysis", the
                portal's list)
        day     the page's own today: days since 2020-01-01, as every document counts them
        rule    one of RULES; obj the objective (or order) it is about; paths the changes it stops, as the pages write a
                path (calm/kit/merge.js); who the emails of the people who may make it now

The rules (the page Planning > Settings > Who may change what lists them, calm/mods/act):
    signin    any change: someone signed in to the Hub
    plan      the plan: divisions, products, models, initiatives, objectives and milestones, tentative goals, plan locks
              and their settings, continuing an objective into the next quarter                    the CTO and the CEO
    lock      a locked plan's key results, stage-gates and planned dates          its owners, its division's lead, both
    end       ending or reopening an objective                                                                the same
    parent    putting an objective under another                    both; its owners and lead when the plan allows it
    pull      a KPI that reads other work      its division's lead, both; one that reads orders: its owners too
    track     how an objective's orders are tracked                               its owners, its division's lead, both
    portal    what an objective takes from the Analysis Portal, and how its KPIs and stage-gates read it      the same;
              leaving a sample out: whoever analyzed or claimed it too
    approve   approving an order, or sending its answer back                          the approver its process names
    process   the order processes                                                             leads of Sales, both
    order     deleting or renumbering an order, correcting a finished one                         the CTO and the CEO
    ended     anything on an objective that has ended                                       nobody, until it's reopened
Everything else is open to anyone signed in.

What a page does by itself is never refused, whoever has it open: a list or a field it fills in when a document lacks
one, a version that records a lock's day or what orders changed in a locked plan, a gate that passes with its targets.
Where the pages and this file could disagree, this file is the more lenient one: the pages say no first.
test: activity_broker.test.py, which runs the same documents through the pages' own code too.
"""
import datetime
import math
import re

EPOCH = datetime.date(2020, 1, 1)
RULES = ("signin", "plan", "lock", "end", "parent", "pull", "track", "portal", "approve", "process", "order", "ended")
TOP = ("cto", "ceo")


# ---- values, and what changed (calm/kit/merge.js: same, keyFor, diff) -------------------------------------------------
KEYS = ("id", "aid", "iid", "did", "rid", "kid", "mid", "eid", "cid", "xid", "krid", "tid", "tree_id", "key_read_id",
        "@edge", "gateId", "kpiId", "milestoneId", "objectiveId")


def _text(v):
    """A value as JavaScript's String() writes it."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e21:
        return str(int(v))
    return str(v)


def key_of(x, k):
    """What names a record in its list by the key k, or None; '@edge' is a dependency's two ends."""
    if not isinstance(x, dict):
        return None
    if k == "@edge":
        for a, b in (("fromGate", "toGate"), ("fromObj", "toObj"), ("fromMs", "toMs")):
            if x.get(a) and x.get(b):
                return f"{_text(x[a])}>{_text(x[b])}"
        return None
    v = x.get(k)
    return None if v is None or v == "" or isinstance(v, (dict, list)) else _text(v)


def key_for(*lists):
    """The key every record of these lists carries, each once in its own list; None when none does."""
    for k in KEYS:
        for a in lists:
            seen = set()
            for x in a:
                v = key_of(x, k)
                if v is None or v in seen:
                    break
                seen.add(v)
            else:
                continue
            break
        else:
            return k
    return None


def _in_place(a, b):
    """Records with no name, as many as before and in their places."""
    if len(a) != len(b) or not a or not all(isinstance(x, dict) for x in a) or not all(isinstance(x, dict) for x in b):
        return False
    return all(y == a[i] or y not in a for i, y in enumerate(b))


def diff(a, b, path=(), out=None):
    """What changed from a to b: [{path, op: 'set' | 'add' | 'del' | 'order', from, to}]. A path is a list of steps: a
    field's name, or {k, v} for the record whose k is v in a list (k '#': by its place)."""
    out = [] if out is None else out
    if a == b:
        return out
    if isinstance(a, dict) and isinstance(b, dict):
        for k in list(a) + [k for k in b if k not in a]:
            p = path + (k,)
            if k not in b:
                out.append({"path": p, "op": "del", "from": a[k], "to": None})
            elif k not in a:
                out.append({"path": p, "op": "add", "from": None, "to": b[k]})
            else:
                diff(a[k], b[k], p, out)
        return out
    if isinstance(a, list) and isinstance(b, list):
        k = key_for(a, b) if a or b else None
        if k:
            A, B = {key_of(x, k): x for x in a}, {key_of(x, k): x for x in b}
            for v, x in A.items():
                p = path + ({"k": k, "v": v},)
                if v not in B:
                    out.append({"path": p, "op": "del", "from": x, "to": None, "at": a.index(x)})
                else:
                    diff(x, B[v], p, out)
            for v, x in B.items():
                if v not in A:
                    out.append({"path": path + ({"k": k, "v": v},), "op": "add", "from": None, "to": x})
            if [v for v in A if v in B] != [v for v in B if v in A]:
                out.append({"path": path, "op": "order", "from": None, "to": None})
            return out
        if _in_place(a, b):
            for i, x in enumerate(a):
                diff(x, b[i], path + ({"k": "#", "v": str(i)},), out)
            return out
    out.append({"path": path, "op": "set", "from": a, "to": b})
    return out


def empty(v):
    """Nothing there: a page fills in an empty list or text where an older document has none, and that is no change."""
    return v is None or v is False or v == "" or v == [] or v == {}


def noise(c):
    return c["op"] == "order" or (empty(c["from"]) and empty(c["to"]))


def step(o, s):
    if isinstance(s, dict):
        if not isinstance(o, list):
            return None
        if s["k"] == "#":
            i = int(s["v"])
            return o[i] if i < len(o) else None
        return next((x for x in o if key_of(x, s["k"]) == s["v"]), None)
    return o.get(s) if isinstance(o, dict) else None


def get(o, path):
    for s in path:
        o = step(o, s)
        if o is None:
            return None
    return o


def _put(o, path, v, gone):
    """Set (or, gone, take out) what a path names. o is this file's own copy."""
    up, last = get(o, path[:-1]), path[-1]
    if isinstance(last, dict):
        if not isinstance(up, list):
            return
        i = int(last["v"]) if last["k"] == "#" else next((n for n, x in enumerate(up) if key_of(x, last["k"]) == last["v"]), -1)
        if gone:
            if 0 <= i < len(up):
                del up[i]
        elif 0 <= i < len(up):
            up[i] = v
        else:
            up.append(v)
    elif isinstance(up, dict):
        if gone:
            up.pop(last, None)
        else:
            up[last] = v


# ---- small readers -----------------------------------------------------------------------------------------------------
def rows(doc, k):
    v = doc.get(k) if isinstance(doc, dict) else None
    return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []


def low(v):
    return str(v).strip().lower() if isinstance(v, str) else ""


def flat(v):
    """An id as it can be looked up: a record damaged enough to hold a list or an object for one has none."""
    return "" if v is None or isinstance(v, (dict, list)) else v


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


def owners_of(o):
    """An objective's owners, lower-cased (rdcore.js ownersOf)."""
    v = (o or {}).get("owner")
    return [low(x) for x in (v if isinstance(v, list) else [v]) if low(x)]


def find(doc, k, rid):
    return next((x for x in rows(doc, k) if x.get("id") == rid), None)


# ---- people ------------------------------------------------------------------------------------------------------------
def role(u):
    return low((u or {}).get("orgRole"))


def is_top(u):
    return role(u) in TOP


def _slug(s):
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", low(s)))


def leads(u, div_id, plan):
    """A lead of this division: named for it, for its unit, or by an old tracker's name (kit/orders.js leadsOf)."""
    if not u or not div_id:
        return False
    if div_id in (u.get("leadDivisions") or []):
        return True
    if role(u) != "lead":
        return False
    d = find(plan, "divisions", div_id)
    if d is None:
        return False
    if d.get("unitId") and d["unitId"] in (u.get("leadUnits") or []):
        return True
    return any(x == div_id or (_slug(x) and _slug(x) == _slug(d.get("name"))) for x in (u.get("leadOf") or []))


def owns(u, o):
    return bool(u) and low(u.get("email")) in owners_of(o)


def owner_or_lead(u, o, plan):
    """Its owners, its division's lead, the CTO and the CEO: who revises its locked plan, ends it, tracks its orders, and
    who sees its history (W-4 B)."""
    return is_top(u) or (bool(o) and (owns(u, o) or leads(u, o.get("divisionId"), plan)))


# ---- an objective: tentative, ended, locked ------------------------------------------------------------------------------
ENDS = ("achieved", "abandoned", "continued")


def _commit_record(plan, kind, item):
    hit = None
    for r in rows(plan, "commitState"):
        if r.get("kind") == kind and r.get("itemId") == item:
            hit = r
    return hit


def _under(plan, i):
    up = find(plan, "initiatives", i.get("parentId")) if i and i.get("parentId") else None
    return up if up is not None and up.get("divisionId") == i.get("divisionId") else None


def _init_parent(plan, i):
    """The initiative this one sits under: in its own division, and not one that sits under it (rdcore.js initParentOf)."""
    up = cur = _under(plan, i)
    seen = set()
    while cur is not None and cur.get("id") not in seen:
        if cur.get("id") == i.get("id"):
            return None
        seen.add(cur.get("id"))
        cur = _under(plan, cur)
    return up


def commit_status(plan, kind, item):
    """'committed' | 'tentative' | 'dropped', its initiative's when that one is out (rdcore.js commitOf)."""
    own = (_commit_record(plan, kind, item) or {}).get("status")
    st = own if own in ("tentative", "dropped") else "committed"
    if kind == "initiative":
        up = _init_parent(plan, find(plan, "initiatives", item))
        up = up and up.get("id")
    else:
        up = (find(plan, "objectives", item) or {}).get("initiativeId")
    if up:
        p = commit_status(plan, "initiative", up)
        if p == "dropped" or (p == "tentative" and st != "dropped"):
            return p
    return st


def ended_in(doc):
    """The objectives a division's document has closed: {objective id: its end record} (rdcore.js closedIn)."""
    return {flat(r.get("objectiveId")): r for r in rows(doc, "objectiveState") if flat(r.get("status")) in ENDS}


def _quarter_of(day):
    d = EPOCH + datetime.timedelta(days=int(day))
    return f"{d.year}Q{(d.month - 1) // 3 + 1}"


def quarter_range(q):
    m = re.match(r"^(\d{4})Q([1-4])$", q or "") if isinstance(q, str) else None
    if not m:
        return None
    y, i = int(m[1]), int(m[2]) - 1
    start = datetime.date(y, i * 3 + 1, 1)
    end = datetime.date(y + (i == 3), (i * 3 + 3) % 12 + 1, 1)
    return (start - EPOCH).days, (end - EPOCH).days - 1


def _lock_days(plan):
    n = plan.get("planLock", {}).get("days") if isinstance(plan.get("planLock"), dict) else None
    try:
        n = float(n)
    except (TypeError, ValueError):
        n = 0
    return int(math.floor(n + 0.5)) if n > 0 and math.isfinite(n) else 14


def locked(plan, o, day, ended=False):
    """Is this objective's plan locked on that day (calm/mods/plk state)? ended: its division's document has closed it."""
    if not o or ended or commit_status(plan, "objective", o.get("id")) != "committed":
        return False
    cfg = plan.get("planLock") if isinstance(plan.get("planLock"), dict) else {}
    on, days = bool(cfg.get("on")), _lock_days(plan)
    qr = quarter_range(o.get("quarter"))
    start = num(o.get("plannedStart")) if num(o.get("plannedStart")) is not None else (qr[0] if qr else None)
    end = num(o.get("plannedEnd")) if num(o.get("plannedEnd")) is not None else (qr[1] if qr else None)
    seg = None
    if start is not None:
        t = max(start, min(day, end) if end is not None else day)
        q = _quarter_of(t)
        qs, _ = quarter_range(q)
        kept = (cfg.get("kept") or {}).get(q) if isinstance(cfg.get("kept"), dict) else None
        q_lock = num(kept) if num(kept) is not None else qs + days
        begins = max(start, qs)
        lock_day = begins + days if begins > q_lock else q_lock
        since = num(cfg.get("since")) if on else None
        if since is not None and since > lock_day:
            lock_day = since
        seg = {"start": qs, "lock": lock_day, "first": _quarter_of(start) == q}
    since_day = seg["start"] if seg and not seg["first"] else -math.inf
    recs = [dict(x, day=num(x.get("day")) or 0) for x in rows(plan, "planLockLog") if x.get("objectiveId") == o.get("id")
            and x.get("act") in ("locked", "unlocked") and since_day <= (num(x.get("day")) or 0) <= day]
    lockable = bool(seg) and (end is None or seg["lock"] <= end)
    if recs and recs[-1]["act"] == "unlocked":
        return bool(on and lockable and seg["lock"] > recs[-1]["day"] and day >= seg["lock"])
    if recs:
        return True
    return bool(on and lockable and day >= seg["lock"])


# ---- what a plan's lock covers (rdcore.js capturePlanSnapshot, without what passing a gate writes) -----------------------
def _v(x, k, default=""):
    """x.k || default, as the snapshot reads a field."""
    v = x.get(k)
    return default if v is None or v == "" or v is False or v == 0 else v


def _linked(k):
    return k.get("linkParent") is not None or (bool(k.get("groupId")) and not k.get("isDefiner"))


def _iso(day):
    return (EPOCH + datetime.timedelta(days=int(day))).isoformat()


def _number(v):
    """A number, or one written as text (rdcore.js _finiteNum)."""
    if isinstance(v, str):
        try:
            v = float(v)
        except ValueError:
            return None
    return num(v)


def _asked(b):
    return isinstance(b, dict) and (b.get("lo") is not None or b.get("hi") is not None or bool(b.get("v")))


def _portal_of(doc, obj_id):
    """What an objective takes from the Analysis Portal, as a version keeps it (rdcore.js planPortal); None when nothing."""
    p = doc.get("portal") if isinstance(doc.get("portal"), dict) else {}
    r = p.get(obj_id)
    if not isinstance(r, dict) or not r.get("on"):
        return None
    listed = lambda k: r[k] if isinstance(r.get(k), list) else []   # noqa: E731
    return {"mode": r["mode"] if r.get("mode") in ("one", "best", "stat") else "best", "people": sorted(low(e) for e in listed("people")),
            "build": [b for b in listed("build") if _asked(b)]}


def _reads(k):
    """How a KPI reads the portal's samples (rdcore.js planReads), but for which ones someone picked by hand; None when it doesn't."""
    f = k.get("follow")
    if not isinstance(f, dict) or not f:
        return None
    c = f.get("cond") if isinstance(f.get("cond"), dict) else {}
    cond = {x: _number(c.get(x)) for x in ("T_C", "RH_pct", "P_value") if _number(c.get(x)) is not None}
    return {"a": _v(f, "a"), "key": _v(f, "key"), "step": _v(f, "step", "best"), "way": _v(f, "way"), "stat": _v(f, "stat", "average"),
            "n": max(_number(f.get("n")) or 0, 0) or 3, "all": f.get("of") == "all", "cond": dict(cond, gas=_v(c, "gas"), unit=_v(c, "P_unit", "kPa") if "P_value" in cond else "")}


def plan_of(doc, obj_id):
    """The part of an objective's plan in its division's document that its lock covers, each record under its id. The
    objective's own fields are the plan's document's (LOCKED_FIELDS)."""
    sets = {flat(s.get("id")): {"name": _v(s, "name"), "order": _v(s, "order", 0)} for s in rows(doc, "stageGateSets") if s.get("objectiveId") == obj_id}
    kpis = rows(doc, "kpis")
    gates, edges = {}, rows(doc, "stageGateEdges")
    for g in rows(doc, "stageGates"):
        if g.get("objectiveId") != obj_id:
            continue
        gates[g.get("id")] = {
            "set": g.get("setId") or None, "name": _v(g, "name"), "planned": g.get("plannedDate"), "intention": _v(g, "intention"),
            "gid": _v(g, "gate_id"), "committed": g.get("baselineDate"), "own": bool(g.get("ownSamples")),
            "preds": sorted([str(e.get("fromGate")), num(e.get("lagDays")) or 0] for e in edges if e.get("toGate") == g.get("id")),
            "kpis": {flat(k.get("id")): {"name": _v(k, "name"), "direction": _v(k, "direction"), "target": k.get("target"), "unit": _v(k, "unit"),
                                   "type": "" if k.get("follow") else _v(k, "targetType"), "reads": _reads(k),
                                   "linked": _linked(k), "parent": k.get("linkParent"), "local": str(k.get("localName") or "").strip() and k.get("localName")}
                     for k in kpis if k.get("hostType") == "stageGate" and k.get("hostId") == g.get("id")}}
    krs = {}
    for r in rows(doc, "keyResults"):
        if r.get("objectiveId") != obj_id:
            continue
        krs[r.get("id")] = {
            "statement": _v(r, "statement"), "type": _v(r, "trackingType", "kpi"),
            "kpis": {flat(k.get("id")): {"name": _v(k, "name"), "direction": _v(k, "direction"), "target": k.get("target"), "unit": _v(k, "unit"),
                                   "type": "" if k.get("follow") else _v(k, "targetType"), "reads": _reads(k), "linked": _linked(k)}
                     for k in kpis if k.get("hostType") == "keyResult" and k.get("hostId") == r.get("id")},
            "steps": {flat(x.get("id")): {"name": _v(x, "name"), "due": _iso(x["due"]) if num(x.get("due")) is not None else _v(x, "due"),
                                    "weight": None if x.get("weight") in (None, "") else x["weight"]}
                      for x in rows(r, "steps")}}
    return {"sets": sets, "gates": gates, "krs": krs, "portal": _portal_of(doc, obj_id)}


def tidied(doc):
    """The one clean-up of a page's that the snapshot would see: gates in no workstream, put in the objective's first one,
    or in a new 'General' (calm/kit/repair.js exec). -> the document as every page reads it (a copy when it changes)."""
    sets, gates = rows(doc, "stageGateSets"), rows(doc, "stageGates")
    have = {}
    for s in sets:
        have.setdefault(s.get("objectiveId"), []).append(s.get("id"))
    if all(g.get("setId") and g["setId"] in have.get(g.get("objectiveId"), ()) for g in gates):
        return doc
    return dict(doc, stageGates=[g if g.get("setId") and g["setId"] in have.get(g.get("objectiveId"), ())
                                 else dict(g, setId=(have.get(g.get("objectiveId")) or ["(General)"])[0]) for g in gates])


def _loose(doc, obj_id):
    """plan_of with the names a clean-up gives a workstream left out: a 'General' that holds what was in none."""
    p = plan_of(tidied(doc), obj_id)
    if not any(k != "(General)" for k in p["sets"]):
        p["sets"] = {"(General)": {"name": "General", "order": 0}} if p["gates"] else {}
    elif len(p["sets"]) == 1:
        (k, s), = p["sets"].items()
        if s == {"name": "General", "order": 0}:
            p["sets"] = {"(General)": s}
            for g in p["gates"].values():
                if g["set"] == k:
                    g["set"] = "(General)"
    return p


# ---- an objective's records in its division's document (rdcore.js objectiveData) ----------------------------------------
MINE = ("keyResults", "kpis", "stageGates", "tasks", "boards", "risks", "catchupPlans", "stageGateSets", "assumptions", "issues",
        "dependencies", "planVersions")
MAPS = ("gateMode", "etbTrees", "raidSeq", "portal")


def obj_of(doc, path, other=None):
    """The objective a change in a division's document is about, '' when it is about none. other: the document on the
    other side of the change, for a record that is only there."""
    top = path[0]
    if top in MAPS:
        return path[1] if len(path) > 1 and isinstance(path[1], str) else ""
    if len(path) < 2:
        return ""

    def look(d):
        if top == "chainGatesByDate":
            return flat((find(d, "stageGates", path[1]) or {}).get("objectiveId"))
        r = get(d, path[:2])
        if not isinstance(r, dict):
            return ""
        if flat(r.get("objectiveId")):
            return r["objectiveId"]
        if top == "kpiUpdates":
            return flat((find(d, "kpis", r.get("kpiId")) or {}).get("objectiveId"))
        if top == "stageGateEdges":
            return flat(((find(d, "stageGates", r.get("fromGate")) or find(d, "stageGates", r.get("toGate"))) or {}).get("objectiveId"))
        return ""
    return look(doc) or (look(other) if other is not None else "")


# ---- the rules, document by document --------------------------------------------------------------------------------------
class _Found:
    """What this save may not change, gathered by rule and by what it is about."""

    def __init__(self, may_be):
        self.out, self._may = {}, may_be

    def add(self, rule, obj, path):
        e = self.out.setdefault((rule, obj or ""), {"rule": rule, "obj": obj or "", "paths": []})
        e["paths"].append(list(path))

    def list(self):
        return [dict(e, who=self._may(e["rule"], e["obj"])) for e in self.out.values()]


# fields of an objective in the plan that its lock covers, and the one Execution and Sales write (a revised plan's end)
LOCKED_FIELDS = ("statement", "quarter", "plannedStart", "plannedEnd", "owner", "owners")
# what Product spec keeps in the plan's document, open to anyone signed in: the products' own KPIs and their readings, and
# what a model is made of
SPEC_IN_PLAN = ("kpis", "kpiUpdates", "kpiDefs", "composition")


def _plan(old, new, who, look, day, found):
    if is_top(who):
        return
    ids = {flat(o.get("id")) for o in rows(old, "objectives")}
    for c in diff(old, new):
        p = c["path"]
        if noise(c) or p[0] in SPEC_IN_PLAN:
            continue
        if p[0] == "objectives" and len(p) > 2 and isinstance(p[1], dict):
            o, f = find(old, "objectives", p[1]["v"]), p[2]
            if f == "parent":
                # a page drops a link to an objective that is gone, or one that runs in a ring
                if c["op"] == "del" and len(p) == 3:
                    up = (c["from"] or {}).get("objectiveId") if isinstance(c["from"], dict) else None
                    if up not in ids or up == o.get("id") or _ring(old, o):
                        continue
                if not ((old.get("okrLinks") or {}).get("owners") and owner_or_lead(who, o, old)):
                    found.add("parent", o.get("id"), p)
                continue
            if f == "plannedEnd":        # Revise plan and Build revised plan write it: anyone's until the plan locks
                if not locked(old, o, day, _ended(look, old, o)):
                    continue
                if owner_or_lead(who, o, old):
                    continue
                found.add("lock", o.get("id"), p)
                continue
        found.add("plan", p[1]["v"] if p[0] == "objectives" and len(p) > 1 and isinstance(p[1], dict) else "", p)


def _ring(plan, o):
    seen, x = set(), o
    while x is not None and isinstance(x.get("parent"), dict):
        if x.get("id") in seen:
            return True
        seen.add(x.get("id"))
        x = find(plan, "objectives", x["parent"].get("objectiveId"))
    return False


def _div_doc(look, plan, o):
    d = (o or {}).get("divisionId")
    return (look("EXEC-" + d) or look("BIZ-" + d)) if d else None


def _ended(look, plan, o):
    return bool(o) and o.get("id") in ended_in(_div_doc(look, plan, o))


def _from_order(doc, path):
    """Made by an order: its workstream, gates, targets, and the steps and KPIs that follow it."""
    r = get(doc, path[:2])
    if not isinstance(r, dict):
        return False
    if r.get("orderId"):
        return True
    if path[0] == "kpis" and r.get("hostType") == "stageGate":
        return bool((find(doc, "stageGates", r.get("hostId")) or {}).get("orderId"))
    if path[0] == "stageGateEdges":
        return any((find(doc, "stageGates", r.get(k)) or {}).get("orderId") for k in ("fromGate", "toGate"))
    if path[0] == "keyResults" and len(path) > 3 and path[2] == "steps":
        return bool((get(doc, path[:4]) or {}).get("orderId"))
    return False


COVERS = ("stageGateSets", "stageGates", "kpis", "stageGateEdges", "keyResults")


def covered(old, new, obj_id, changes):
    """Of one objective's changes, those its lock covers: each is tried alone, on the document before it and taken back
    from the one after it, and counts when either way the plan the lock keeps would differ."""
    part = lambda d: dict({k: [x for x in rows(d, k)] for k in COVERS}, portal=dict(d["portal"]) if isinstance(d.get("portal"), dict) else {})   # noqa: E731
    a, b = part(tidied(old)), part(tidied(new))
    pa, pb = _loose(a, obj_id), _loose(b, obj_id)
    if pa == pb:
        return []
    out = []
    for c in changes:
        if c["path"][0] not in COVERS and (c["path"][0] != "portal" or len(c["path"]) < 2):
            continue
        for base, plan0, v, gone in ((a, pa, c["to"], c["op"] == "del"), (b, pb, c["from"], c["op"] == "add")):
            d = dict(base)
            d[c["path"][0]] = _copied(base[c["path"][0]], c["path"][1:])
            _put(d, c["path"], v, gone)
            if _loose(d, obj_id) != plan0:
                out.append(c)
                break
    return out


def _copied(v, path):
    """A copy of a value along a path: the containers on it are new, everything else is shared."""
    c = list(v) if isinstance(v, list) else dict(v) if isinstance(v, dict) else v
    if path and isinstance(c, (list, dict)):
        s = path[0]
        if isinstance(s, dict) and isinstance(c, list):
            for i, x in enumerate(c):
                if (s["k"] == "#" and str(i) == s["v"]) or (s["k"] != "#" and key_of(x, s["k"]) == s["v"]):
                    c[i] = _copied(x, path[1:])
                    break
        elif isinstance(s, str) and isinstance(c, dict) and s in c:
            c[s] = _copied(c[s], path[1:])
    return c


def _analyzed(who, sample, look):
    """Whether this person analyzed or claimed a sample in the portal. True when the list can't be read here: the pages say
    no first, and this file is the more lenient of the two."""
    index = look("analysis")
    runs = index.get("runs") if isinstance(index, dict) else None
    if not isinstance(runs, list):
        return True
    me = low((who or {}).get("email"))
    for e in runs:
        if isinstance(e, dict) and e.get("sample_name") == sample:
            by = [low(x) for x in e.get("by") or [] if isinstance(x, str)] + [low(c.get("e")) for c in e.get("claims") or [] if isinstance(c, dict)]
            if me in by:
                return True
    return False


def _portal(c, who, look):
    """Whether a change is one of what an objective takes from the portal that this person, not its owner or lead, may not make."""
    p = c["path"]
    if p[0] == "portal":
        if len(p) > 2 and p[2] == "left":
            names = [p[3]] if len(p) > 3 else [n for v in (c["from"], c["to"]) if isinstance(v, dict) for n in v]
            return not all(_analyzed(who, n, look) for n in names)
        return True
    if p[0] == "stageGates" and len(p) > 2 and p[2] == "ownSamples":
        return True
    if p[0] != "kpis":
        return False
    if len(p) == 2:
        return c["op"] == "add" and bool((c["to"] or {}).get("follow"))
    return p[2] == "follow"


# versions a page writes by itself: the plan as a lock found it, and what orders changed in a locked plan
BY_ITSELF = ("lock", "orders")


def sided(old, new):
    """The two sides of a save, each with the portal's rules when either has any: the first one a document gets is then a
    change of its objective's, not of the document as a whole."""
    if isinstance(new.get("portal"), dict) and "portal" not in old:
        old = dict(old, portal={})
    if isinstance(old.get("portal"), dict) and "portal" not in new:
        new = dict(new, portal={})
    return old, new


def _division(name, old, new, who, look, day, found):
    old, new = sided(old, new)
    plan = look("portfolio") or {}
    div = re.sub(r"^(EXEC|BIZ)-", "", name)
    if is_top(who) and not ended_in(old):
        return
    closed, closed2 = ended_in(old), ended_in(new)
    by = {}
    for c in diff(old, new):
        if noise(c):
            continue
        by.setdefault("" if c["path"][0] == "objectiveState" else obj_of(old, c["path"], new), []).append(c)
    # ending, reopening, or an end record changed
    for oid in {**closed, **closed2}:
        a, b = closed.get(oid), closed2.get(oid)
        if a == b:
            continue
        o = find(plan, "objectives", oid)
        if "continued" in ((a or {}).get("status"), (b or {}).get("status")):
            if not is_top(who):
                found.add("plan", oid, ("objectiveState", {"k": "objectiveId", "v": oid}))
        elif not owner_or_lead(who, o, plan):
            found.add("end", oid, ("objectiveState", {"k": "objectiveId", "v": oid}))
    for oid, changes in by.items():
        if not oid:
            continue
        o = find(plan, "objectives", oid)
        if oid in closed and closed2.get(oid) == closed[oid]:
            # whoever may reopen it may have reopened it, changed it and ended it again in one save (a page that was
            # offline); which logic tree is open is a view, not a record
            if not owner_or_lead(who, o, plan):
                for c in changes:
                    if c["path"][-1] != "activeTid":
                        found.add("ended", oid, c["path"])
            continue
        if is_top(who):
            continue
        mine, held = owner_or_lead(who, o, plan), []
        if not mine and o is not None and locked(plan, o, day, oid in closed):
            held = [c for c in covered(old, new, oid, changes) if not (_from_order(old, c["path"]) or _from_order(new, c["path"]))]
            for c in held:
                found.add("lock", oid, c["path"])
            for c in changes:
                if c["path"][0] == "planVersions" and not (c["op"] == "add" and len(c["path"]) == 2 and (c["to"] or {}).get("kind") in BY_ITSELF):
                    found.add("lock", oid, c["path"])
        if not mine:
            for c in changes:
                if c not in held and _portal(c, who, look):
                    found.add("portal", oid, c["path"])
        for c in changes:
            if c["path"][0] != "kpis" or len(c["path"]) < 2 or (len(c["path"]) > 2 and c["path"][2] in ("final", "pullNote")):
                continue
            k, k2 = get(old, c["path"][:2]) or {}, get(new, c["path"][:2]) or {}
            if (k.get("pull") or k2.get("pull")) and not may_pull(who, k2.get("pull") or k.get("pull"), o, div, plan):
                found.add("pull", oid, c["path"])


# a pulled KPI that reads the orders, by what each of its rows is (calm/mods/pull isOrderEach)
ORDER_EACH = ("order", "shipment", "payment")


def may_pull(who, pull, o, div, plan):
    if is_top(who) or leads(who, div, plan):
        return True
    f = (o or {}).get("orders") if isinstance((o or {}).get("orders"), dict) else {}
    return owns(who, o) and isinstance(pull, dict) and pull.get("each") in ORDER_EACH and bool(f.get("takes") or f.get("delivers"))


def approvers_of(order, plan, users):
    """Who approves this order's answer now: a role follows whoever holds it (kit/orders.js approversOf)."""
    st = next((s for s in rows(order, "steps") if s.get("done") == "answer"), None)
    a = (st or {}).get("approver")
    if not isinstance(a, dict) or not a.get("kind"):
        return []
    on = [u for u in users if isinstance(u, dict) and not u.get("disabled")]
    if a["kind"] == "person":
        return [low(a.get("email"))] if low(a.get("email")) else []
    if a["kind"] in TOP:
        return [low(u.get("email")) for u in on if role(u) == a["kind"]]
    o = find(plan, "objectives", order.get("deliveringObjectiveId"))
    return [low(u.get("email")) for u in on if o and role(u) == "lead" and leads(u, o.get("divisionId"), plan)] if a["kind"] == "lead" else []


def _state_of(order):
    a = order.get("agreement") if isinstance(order, dict) else None
    p = a.get("approval") if isinstance(a, dict) else None
    return p.get("state") if isinstance(p, dict) else None


# what is done to every order once, from the Orders app's Settings: numbered by customer, older ones' units named
ONCE = ("perCustomer", "snOlder")


def _orders(old, new, who, look, day, found, users):
    if is_top(who):
        return _approvals(old, new, who, look, found, users)
    plan = look("portfolio") or {}
    sales_lead = any(d.get("kind") == "biz" and leads(who, d.get("id"), plan) for d in rows(plan, "divisions"))
    for c in diff(old, new):
        p = c["path"]
        if noise(c):
            continue
        if p[0] == "processes":
            if not sales_lead and not _process_tidied(c):
                found.add("process", "", p)
        elif p[0] == "tracking" and len(p) > 1:
            if not owner_or_lead(who, find(plan, "objectives", p[1]), plan):
                found.add("track", p[1], p)
        elif p[0] in ("deleted", "corrections"):
            found.add("order", p[1] if len(p) > 1 and isinstance(p[1], str) else "", p)
        elif p[0] == "orders" and len(p) == 2 and c["op"] == "del":
            found.add("order", p[1], p)
        elif p[0] == "orders" and len(p) == 3 and p[2] == "ref" and not empty(c["from"]):
            found.add("order", p[1], p)
        elif p[0] == "numbering" and (p[1] in ONCE if len(p) > 1 else any(isinstance(c["to"], dict) and c["to"].get(k) for k in ONCE)):
            found.add("order", "", p)
    _approvals(old, new, who, look, found, users)


# what a page fills in on a step that lacks it, and the process every document gets once (kit/orders.js repair)
STEP_FILL = {"team": "tech", "done": "manual", "approver": None}


def _process_tidied(c):
    p = c["path"]
    if len(p) == 2 and p[1] == "system" and c["op"] == "add":
        return True
    return c["op"] == "add" and len(p) > 3 and p[2] == "steps" and p[-1] in ("team", "done", "due", "approver", "from", "n", "unit")


def _approvals(old, new, who, look, found, users):
    """Approving, and sending an answer back: by the step's approver alone, the CTO and the CEO included only when the
    process names them. An order that is new here, such as an imported one, comes with whatever it had."""
    was, now = old.get("orders") or {}, new.get("orders") or {}
    if not isinstance(was, dict) or not isinstance(now, dict):
        return
    for oid, b in now.items():
        a = was.get(oid)
        if not isinstance(a, dict) or not isinstance(b, dict) or a == b:
            continue
        said = _state_of(b) == "approved" and _state_of(a) != "approved"
        back = not empty(b.get("sentBack")) and a.get("sentBack") != b.get("sentBack")
        if not said and not back:
            continue
        ok = approvers_of(b, look("portfolio") or {}, users) or approvers_of(a, look("portfolio") or {}, users)
        if low((who or {}).get("email")) not in ok:
            found.add("approve", oid, ("orders", oid, "agreement") if said else ("orders", oid, "sentBack"))


def may_be(rule, obj, name, look, users, old, new):
    """The people a rule lets make this change now, for the page to name."""
    plan = (old if name == "portfolio" else look("portfolio")) or {}
    on = [u for u in users if isinstance(u, dict) and low(u.get("email")) and not u.get("disabled")]
    o = find(plan, "objectives", obj)
    div = re.sub(r"^(EXEC|BIZ)-", "", name)
    if rule in ("signin", "ended"):
        return []
    if rule == "approve":
        return approvers_of((new.get("orders") or {}).get(obj) or {}, plan, users)
    if rule in ("lock", "end", "track", "portal") or (rule == "parent" and (plan.get("okrLinks") or {}).get("owners")):
        test = lambda u: owner_or_lead(u, o, plan)   # noqa: E731
    elif rule == "pull":
        test = lambda u: is_top(u) or leads(u, div, plan)   # noqa: E731
    elif rule == "process":
        test = lambda u: is_top(u) or any(d.get("kind") == "biz" and leads(u, d.get("id"), plan) for d in rows(plan, "divisions"))   # noqa: E731
    else:
        test = is_top
    return [low(u["email"]) for u in on if test(u)]


def check(name, old, new, who, look, day, users=()):
    """What this person may not change in this save: [] when all of it may go in."""
    old, new = old if isinstance(old, dict) else {}, new if isinstance(new, dict) else {}
    found = _Found(lambda rule, obj: may_be(rule, obj, name, look, users, old, new))
    if who is None:
        if any(not noise(c) for c in diff(old, new)):
            found.add("signin", "", ())
        return found.list()
    if name == "portfolio":
        _plan(old, new, who, look, day, found)
    elif name == "orders":
        _orders(old, new, who, look, day, found, users)
    elif name.startswith(("EXEC-", "BIZ-")):
        _division(name, old, new, who, look, day, found)
    elif not name.startswith("SPEC-") and not is_top(who):      # the old Gantt view: nothing writes it
        for c in diff(old, new):
            if not noise(c):
                found.add("plan", "", c["path"])
    return found.list()

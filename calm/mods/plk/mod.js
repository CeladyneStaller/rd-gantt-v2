/* ============================================================================
   plk: the plan lock (December 8; Corey's decisions L-1 to L-8 and N-1 to N-7, the orders exception, and the
   canvas "Execution & Planning: plan lock").
   Every objective's plan locks on its quarter's lock date, N days after the quarter starts (Planning › Settings, 14
   by default), or earlier when the CTO or CEO locks it. One that starts after its quarter's lock date locks N days
   after it starts (N-1). One that runs into a new quarter re-opens when that quarter starts and locks again on that
   quarter's lock date; what changed in between is one version (L-3, N-3). Objectives running when plan locks are
   turned on lock that day, with the plan as it stands (L-5). Tentative goals lock once they're committed.
   Once locked, a plan changes only through a revision committed with a reason and kept in Plan history as the
   objective's next version: key results through Revise OKR (here), stage-gates through Revise plan, or Build
   revised plan in Sales (mods/gates), the objective's statement, quarter, planned dates and owners through
   Planning's Edit objective (mods/ped, L-8, N-4). Who may revise: its owners, its division's lead, the CTO and the
   CEO (L-1); no approval, every revision is listed in Planning's Overview (L-2). Check-ins, readings, passing gates
   and steps done stay open, and so do layered-OKR links (L-7). A locked objective's Gantt bar doesn't drag (N-5).
   What orders add or move in a locked plan goes ahead and is recorded as a From orders version (mods/ord calls
   ordersBefore and ordersAfter around its sync; N-7). The CTO and CEO can unlock one for re-planning, with a reason
   (L-4); the unlock ends with Lock again or the quarter's lock date, whichever comes first, and every change since
   is one Re-planned version (N-6). Deleting a locked objective in Planning goes ahead and is recorded too: a Deleted
   version of its plan as it stood, with a reason (Corey, December 8, 14:50; mods/ped calls delCheck and delRecord).

   Data
     portfolio.planLock    { on, days, since, kept: { '2026Q4': day }, by, at }; absent: off
       since  the day plan locks were last turned on: an objective whose lock date had passed locks that day
       kept   a quarter under way when the days changed keeps the lock date it had (a change applies from the next one)
     portfolio.planLockLog [{ id, objectiveId, act: 'locked' | 'unlocked' | 'deleted', day, by, reason, how? }]
       A lock or unlock by hand holds within its quarter. how 'time': a time lock kept when plan locks were turned off.
       'deleted' (with statement and doc, its division's document): a locked objective deleted in Planning; the
       Overview lists it from here, whatever happens to its division. A lock's state reads locks and unlocks only.
     EXEC-/BIZ- planVersions [{ id, objectiveId, v, kind, committedDay, committedBy, reason, snapshot }]
       kind 'lock' | 'okr' | 'gates' | 'replan' | 'objective' | 'orders' | 'samples' (what it takes from the Analysis Portal, mods/port;
       December 23) | 'deleted'; none: a stage-gate revision from before the
       lock, or v1, the plan as first committed. The snapshot is RD.capturePlanSnapshot: gates, key results and the
       objective's own fields.
   A time lock isn't written the day it happens: its Locked version is written with the first change after it (the
   plan can't change in between) and is shown until then as if written (pendingLock), so the history has no gap.
   Planning writes division documents for this alone (apps/plan: writable and merges).
   ========================================================================== */
const PLK_KIND = {
  lock: ['Locked', 'st t-info'], okr: ['Key results', 'st t-none'], gates: ['Stage-gates', 'st t-none'], replan: ['Re-planned', 'st t-warn'],
  objective: ['Objective', 'st t-none'], orders: ['From orders', 'st t-none'], samples: ['Samples', 'st t-none'], first: ['Original', 'st t-none'],
  deleted: ['Deleted', 'st t-bad']
};
const PLK_DIR = { down: 'at most', up: 'at least', range: 'between' };

const PLK = {
  P(C) { return C.D.portfolio || {}; },
  cfg(C) { return PLK.P(C).planLock || {}; },
  on(C) { return !!PLK.cfg(C).on; },
  days(C) { const n = Number(PLK.cfg(C).days); return n > 0 && isFinite(n) ? Math.round(n) : 14; },
  /* the day plan locks were turned on, while they are */
  sinceDay(C) { const c = PLK.cfg(C); return c.on && c.since != null && isFinite(c.since) ? Number(c.since) : null; },
  /* a quarter's lock date: N days after it starts, or the date it kept when the days changed while it was under way */
  qLockDay(C, q) {
    const c = PLK.cfg(C), qr = F.qRange(q);
    if (!qr) return null;
    const kept = c.kept && c.kept[q];
    return kept != null && isFinite(kept) ? Number(kept) : qr.start + PLK.days(C);
  },
  nextQ(q) { const r = F.qRange(q); return r ? F.qOfDay(r.end + 1) : null; },
  obj(C, id) { return ((PLK.P(C).objectives) || []).find((o) => o && o.id === id) || null; },
  startDay(o) {
    if (!o) return null;
    if (o.plannedStart != null && isFinite(o.plannedStart)) return o.plannedStart;
    const r = F.qRange(o.quarter);
    return r ? r.start : null;
  },
  endDay(o) {
    if (!o) return null;
    if (o.plannedEnd != null && isFinite(o.plannedEnd)) return o.plannedEnd;
    const r = F.qRange(o.quarter);
    return r ? r.end : null;
  },
  /* the quarter of an objective's window a day falls in (clamped to the window), and when the objective locks in it */
  segment(C, o, today) {
    const s0 = PLK.startDay(o), e = PLK.endDay(o);
    if (s0 == null) return null;
    const t = Math.max(s0, e != null ? Math.min(today, e) : today);
    const q = F.qOfDay(t), qr = F.qRange(q);
    if (!qr) return null;
    const qLock = PLK.qLockDay(C, q), segStart = Math.max(s0, qr.start), late = segStart > qLock;
    let lockDay = late ? segStart + PLK.days(C) : qLock;
    const on = PLK.sinceDay(C), rollout = on != null && on > lockDay;
    if (rollout) lockDay = on;
    return { q: q, qStart: qr.start, qEnd: qr.end, segStart: segStart, qLock: qLock, lockDay: lockDay, late: late, rollout: rollout,
      first: F.qOfDay(s0) === q, start: s0, end: e };
  },
  /* { locked, how: 'manual' | 'time', since, by, reason, lockDay, daysLeft, unlocked, relocksOn, relocked, afterUnlock,
       reopened, notStarted, seg, tentative, ended } for an objective on a day */
  state(C, o, today) {
    if (!o) return { locked: false };
    const P = PLK.P(C);
    if (typeof RD.isCommitted === 'function' && !RD.isCommitted(P, 'objective', o.id)) return { locked: false, tentative: true };
    if (SAFE.endOf(C, o.id)) return { locked: false, ended: true };   // achieved or abandoned: all of it is read-only until it's reopened (December 21, D-3)
    const on = PLK.on(C), seg = PLK.segment(C, o, today);
    const from = seg && !seg.first ? seg.qStart : -Infinity;
    const recs = (P.planLockLog || []).filter((x) => x && x.objectiveId === o.id && (x.act === 'locked' || x.act === 'unlocked') && x.day >= from && x.day <= today);
    const rec = recs.length ? recs[recs.length - 1] : null;
    const base = { seg: seg, lockDay: seg ? seg.lockDay : null, days: PLK.days(C) };
    const lockable = !!seg && (seg.end == null || seg.lockDay <= seg.end);
    if (rec && rec.act === 'unlocked') {
      /* N-6: Lock again, or the quarter's lock date if it was still ahead at the unlock, whichever comes first */
      const relocksOn = on && lockable && seg.lockDay > rec.day ? seg.lockDay : null;
      if (relocksOn != null && today >= relocksOn) return Object.assign(base, { locked: true, how: 'time', since: relocksOn, by: '', reason: '', relocked: rec });
      return Object.assign(base, { locked: false, unlocked: rec, relocksOn: relocksOn });
    }
    if (rec && rec.act === 'locked') {
      const prev = recs.length > 1 ? recs[recs.length - 2] : null;
      return Object.assign(base, { locked: true, how: rec.how === 'time' ? 'time' : 'manual', since: rec.day, by: rec.by || '', reason: rec.reason || '',
        afterUnlock: prev && prev.act === 'unlocked' ? prev : null });
    }
    if (!on || !seg) return Object.assign(base, { locked: false, lockDay: null });
    if (lockable && today >= seg.lockDay) return Object.assign(base, { locked: true, how: 'time', since: seg.lockDay, by: '', reason: '' });
    if (!lockable && seg.end != null && today > seg.end) return Object.assign(base, { locked: false, ended: true, lockDay: null });
    if (!lockable) return Object.assign(base, { locked: false, lockDay: null });
    return Object.assign(base, { locked: false, daysLeft: seg.lockDay - today, notStarted: today < seg.start,
      reopened: !seg.first ? { since: seg.qStart, q: seg.q } : null });
  },
  /* how its lock day was set, for sentences: "Q4 2026’s lock date" */
  dayWhy(st) {
    const g = st.seg;
    if (!g) return '';
    if (g.rollout && st.since === g.lockDay) return 'when plan locks were turned on';
    if (g.late) return st.days + ' days after it started (it started after ' + F.q(g.q) + '’s lock date, ' + F.day(g.qLock) + ')';
    return F.q(g.q) + '’s lock date';
  },
  lockedLine(st, td) {
    if (st.relocked) return 'Locked again ' + F.dayAuto(st.since, td) + ', ' + PLK.dayWhy(st) + ', after re-planning (unlocked ' + F.dayAuto(st.relocked.day, td) + ' by ' + PLK.who(st.relocked.by) + ').';
    if (st.how === 'manual') return 'Locked ' + F.dayAuto(st.since, td) + (st.by ? ' by ' + PLK.who(st.by) : '') + (st.reason ? ': ' + st.reason : '.');
    return 'Locked ' + F.dayAuto(st.since, td) + ', ' + PLK.dayWhy(st) + (st.seg && !st.seg.first && !st.seg.late && !st.seg.rollout ? ', after re-opening for the quarter.' : '.');
  },
  /* when an unlock ends (N-6) */
  unlockEnds(C, st, td) {
    if (st.relocksOn != null) return 'It locks again ' + F.dayAuto(st.relocksOn, td) + ' (' + F.rel(st.relocksOn, td) + '), ' + PLK.dayWhy(Object.assign({}, st, { since: null })) + ', or sooner with Lock again.';
    const on = PLK.on(C) ? PLK.runsOn(C, st) : null;
    return 'It stays unlocked until the CTO or CEO locks it again' + (on ? ', or ' + F.dayAuto(on.locks, td) + ', ' + F.q(on.q) + '’s lock date' : '') + '.';
  },
  /* the next quarter it runs into, with the day it re-opens and the day it locks again */
  runsOn(C, st) {
    const g = st.seg;
    if (!g || g.end == null) return null;
    const nq = PLK.nextQ(g.q), r = nq ? F.qRange(nq) : null;
    if (!r || g.end < r.start) return null;
    return { q: nq, opens: r.start, locks: PLK.qLockDay(C, nq) };
  },
  ctxObj(C, ctx) { return ctx ? (ctx.obj || (ctx.objId ? PLK.obj(C, ctx.objId) : null)) : null; },
  locked(C, ctx) {
    const o = PLK.ctxObj(C, ctx);
    return !!(o && PLK.state(C, o, ctx.today != null ? ctx.today : C.D.today).locked);
  },
  lockedObj(C, objId) { const o = PLK.obj(C, objId); return !!(o && PLK.state(C, o, C.D.today).locked); },
  isLead(C, o) {
    const v = C.viewer();
    if (!v || !o) return false;
    const me = String(v.email).toLowerCase();
    if (RD.ownersOf(o).some((e) => String(e).trim().toLowerCase() === me)) return true;
    const u = F.person(v.email);
    return !!(u && (u.leadDivisions || []).indexOf(o.divisionId) >= 0);
  },
  /* who may commit a revision to a locked plan: its owners, its division's lead, the CTO and the CEO (L-1) */
  canRevise(C, ctx, o) { return !!o && !(ctx && ctx.ro) && !C.isRo() && (C.canEditPlan() || PLK.isLead(C, o)); },
  who(email) { return email ? F.name(email) : ''; },
  /* the lock feature in play: on, or something locked or unlocked by hand, or a version only the lock writes */
  inPlay(C, doc, objId) {
    if (PLK.on(C) || (PLK.P(C).planLockLog || []).length) return true;
    return !!(doc && objId && RD.planVersionsOf(doc, objId).some((r) => r.kind && r.kind !== 'gates'));
  },
  /* where a locked plan's stage-gates change: Revise plan, in Execution and (December 21, R-3) Sales; My Projects and
     Orders have none of their own */
  revWord() { return APP === 'exec' || APP === 'sales' ? 'Revise plan' : 'Revise plan, in Execution or Sales'; },
  revHere() { return APP === 'exec' || APP === 'sales'; },
  /* a plan edit on a locked objective (a sheet opened before it locked, or a path the screens don't offer): refused,
     with the way it changes instead. true when refused. */
  refuse(C, o, what) {
    if (typeof o === 'string') o = PLK.obj(C, o);
    if (!o || !PLK.state(C, o, C.D.today).locked) return false;
    const msg = 'The plan is locked: ' + (what === 'objective' ? 'its statement, quarter, dates and owners change in Edit objective, in Planning, with a reason.'
      : what === 'samples' ? 'what it takes from the Analysis Portal, and how it’s read, changes under Samples, in Execution, with a reason.'
      : what === 'gates' ? 'stage-gates, their dates and targets change through ' + PLK.revWord() + ', with a reason.'
        : 'key results and their targets change through Revise OKR, with a reason.');
    if (C.sheet && C.sheet()) C.sheetErr(msg); else C.toast(msg, 'info');
    return true;
  },

  /* ------------------------------------------------------------ versions: differences */
  tgtStr(t) { return t == null ? '' : typeof t === 'object' ? (t.lo != null ? t.lo : '') + '–' + (t.hi != null ? t.hi : '') : String(t); },
  tv(k) {
    if (k.type === 'binary') return 'pass or fail';
    if (k.target == null) return k.linked ? 'inherited' : 'no target';
    return (PLK_DIR[k.direction] || 'at least') + ' ' + PLK.tgtStr(k.target) + (k.unit || k.inUnit ? ' ' + (k.unit || k.inUnit) : '');      // a linked one is in the unit it had then
  },
  snap(doc, P, objId) { return RD.capturePlanSnapshot(doc, P, objId); },
  /* the objective's own fields a version keeps (the engine's snapshot.obj) */
  objRec(o) {
    return o ? { statement: o.statement || '', quarter: o.quarter || '', plannedStart: o.plannedStart == null ? null : o.plannedStart,
      plannedEnd: o.plannedEnd == null ? null : o.plannedEnd, owners: RD.ownersOf(o).slice() } : null;
  },
  objDiff(a, b) {
    if (!a || !b || !a.obj || !b.obj) return null;
    const x = a.obj, y = b.obj, out = { lines: [], c: { restated: 0, quarter: 0, dates: 0, owners: 0 } };
    const dd = (v) => (v == null ? 'none' : F.dayY(v));
    const nm = (l) => (l || []).map((e) => F.name(e)).join(', ') || 'none';
    if (x.statement !== y.statement) { out.c.restated++; out.lines.push({ k: 'o-s', t: 'Statement: “' + x.statement + '” to “' + y.statement + '”' }); }
    if (x.quarter !== y.quarter) { out.c.quarter++; out.lines.push({ k: 'o-q', t: 'Quarter: ' + (x.quarter ? F.q(x.quarter) : 'none') + ' to ' + (y.quarter ? F.q(y.quarter) : 'none') }); }
    if (x.plannedStart !== y.plannedStart) { out.c.dates++; out.lines.push({ k: 'o-ps', t: 'Planned start: ' + dd(x.plannedStart) + ' to ' + dd(y.plannedStart) }); }
    if (x.plannedEnd !== y.plannedEnd) { out.c.dates++; out.lines.push({ k: 'o-pe', t: 'Planned end: ' + dd(x.plannedEnd) + ' to ' + dd(y.plannedEnd) }); }
    if (JSON.stringify((x.owners || []).slice().sort()) !== JSON.stringify((y.owners || []).slice().sort())) { out.c.owners++; out.lines.push({ k: 'o-o', t: 'Owners: ' + nm(x.owners) + ' to ' + nm(y.owners) }); }
    return out;
  },
  objChips(d) {
    if (!d) return [];
    const c = d.c, x = [];
    if (c.restated) x.push({ t: 'Objective restated', cls: 'tag' });
    if (c.quarter) x.push({ t: 'Quarter changed', cls: 'tag plk-chg' });
    if (c.dates) x.push({ t: 'Dates moved', cls: 'tag' });
    if (c.owners) x.push({ t: 'Owners changed', cls: 'tag' });
    return x;
  },
  /* stage-gate changes between two snapshots, as chips */
  gateChipsOf(a, b) {
    if (!a || !b) return [];
    const d = RD.diffPlanSnapshots(a, b), x = [];
    const dc = PLK.detailChips(a, b, d.retargeted.length);
    if (d.wsAdded.length) x.push({ t: F.plural(d.wsAdded.length, 'workstream') + ' added', cls: 'tag gates-add' });
    if (d.wsRemoved.length) x.push({ t: F.plural(d.wsRemoved.length, 'workstream') + ' removed', cls: 'tag gates-rem' });
    if (d.added.length) x.push({ t: F.plural(d.added.length, 'gate') + ' added', cls: 'tag gates-add' });
    if (d.removed.length) x.push({ t: F.plural(d.removed.length, 'gate') + ' removed', cls: 'tag gates-rem' });
    if (d.moved.length) x.push({ t: F.plural(d.moved.length, 'gate') + ' moved', cls: 'tag' });
    if (dc.nT) x.push({ t: dc.nT + ' retargeted', cls: 'tag' });
    if (d.renamed.length) x.push({ t: d.renamed.length + ' renamed', cls: 'tag' });
    dc.chips.forEach((ch) => x.push(ch));
    if (d.finishChanged) x.push({ t: 'Finish moved', cls: 'tag gates-rem' });
    return x;
  },
  /* a KPI on this page by id, as Compare words a linked target: its name, direction, unit and what it links to */
  kpiOf(C, ctx) {
    if (typeof KPI === 'undefined' || !KPI || typeof KPI.pool !== 'function') return null;
    const pool = KPI.pool(C, ctx);
    return (id) => {
      const k = pool.find((x) => x.id === id);
      if (!k) return null;
      const par = k.linkParent != null ? pool.find((x) => x.id === k.linkParent) : null;
      return { name: RD.kpiName(k, pool) || '', direction: RD.kpiDirection(k, pool) || '', unit: RD.kpiUnit(k, pool) || '',
        parentName: par && typeof KPI.hostLabel === 'function' ? KPI.hostLabel(C, ctx, par) : '' };
    };
  },
  /* what changed on each gate kept in the plan, line by line (December 21): each target's old and new value, the
     commitment, predecessors, intention and gate ID. -> [{ id, tag, t }] for both compares. nameOf(id) names a gate
     that isn't in either snapshot (a predecessor in another objective); kpiOf (above) words a linked target */
  detailLines(a, b, nameOf, kpiOf) {
    if (!a || !b || typeof RD.diffGateDetails !== 'function') return [];
    const out = [], dd = (x) => (x == null ? 'no date' : F.dayY(x));
    const gname = (id) => {
      const g = ((b.gates || []).find((x) => x.id === id) || (a.gates || []).find((x) => x.id === id));
      return g ? g.name || g.id : (nameOf ? nameOf(id) : '') || id;
    };
    /* a linked target holds only its own override: its name and direction come from the page's KPIs, and its unit in a version from before December 26 */
    const live = (k) => (kpiOf && k ? kpiOf(k.kpiId) || {} : {});
    const tname = (k) => (k && (k.local || k.name)) || live(k).name || 'Linked target';
    const tvx = (k) => {
      if (!k || !k.linked) return PLK.tv(k);
      const l = live(k), kk = Object.assign({}, k, { direction: k.direction || l.direction || '', unit: k.unit || k.inUnit || l.unit || '' });
      return k.target == null ? 'inheriting its target' + (l.parentName ? ' from ' + l.parentName : '') : 'its own ' + PLK.tv(kk);
    };
    RD.diffGateDetails(a, b).forEach((g) => {
      const gn = g.name || g.id;
      g.targets.forEach((t, i) => {
        const id = 'dt-' + g.id + '-' + i;
        if (t.kind === 'added') out.push({ id: id, tag: 'Target added', t: gn + ': ' + tname(t.to) + ', ' + tvx(t.to) });
        else if (t.kind === 'removed') out.push({ id: id, tag: 'Target removed', t: gn + ': ' + tname(t.from) + ' (was ' + tvx(t.from) + ')' });
        else if (t.kind === 'unlinked') out.push({ id: id, tag: 'Target', t: gn + ', ' + tname(t.to) + ': unlinked, keeping ' + tvx(t.to) });
        else if (t.kind === 'renamed') out.push({ id: id, tag: 'Target', t: gn + ': ' + tname(t.from) + ' renamed ' + tname(t.to) });
        else {
          const what = [];
          if ((t.from.type || '') !== (t.to.type || '') && t.from.type != null && t.to.type != null) what.push('type ' + (t.from.type || 'none') + ' to ' + (t.to.type || 'none'));
          out.push({ id: id, tag: 'Target', t: gn + ', ' + tname(t.to) + ': ' + tvx(t.from) + ' to ' + tvx(t.to) + (what.length ? ' (' + what.join(', ') + ')' : '') });
        }
      });
      if (g.committed) out.push({ id: 'dc-' + g.id, tag: 'Commitment', t: gn + ': ' + (g.committed.from == null ? 'committed to ' + dd(g.committed.to) : g.committed.to == null ? 'released (was ' + dd(g.committed.from) + ')' : dd(g.committed.from) + ' to ' + dd(g.committed.to) + ', with its date') });
      if (g.preds) {
        const bits = [];
        g.preds.added.forEach((p) => bits.push('now after ' + gname(p.from) + (p.lag ? ' (+' + F.plural(p.lag, 'day') + ')' : '')));
        g.preds.removed.forEach((p) => bits.push('no longer after ' + gname(p.from)));
        g.preds.lag.forEach((p) => bits.push('lag after ' + gname(p.from) + ' ' + F.plural(p.lagFrom, 'day') + ' to ' + F.plural(p.lagTo, 'day')));
        out.push({ id: 'dp-' + g.id, tag: 'Predecessors', t: gn + ': ' + bits.join('; ') });
      }
      if (g.intention) out.push({ id: 'di-' + g.id, tag: 'Intention', t: gn + ': “' + (g.intention.from || 'none') + '” to “' + (g.intention.to || 'none') + '”' });
      if (g.gid) out.push({ id: 'dg-' + g.id, tag: 'Gate ID', t: gn + ': ' + (g.gid.from || 'none') + ' to ' + (g.gid.to || 'none') });
    });
    return out;
  },
  /* what changed since the objective's last version (a re-open window): 'one key result added, 1 gate moved' */
  pending(C, ctx) {
    const doc = ctx.doc, o = PLK.ctxObj(C, ctx), vs = doc && o ? RD.planVersionsOf(doc, o.id) : [];
    if (!vs.length) return '';
    const a = vs[vs.length - 1].snapshot, b = PLK.snap(doc, PLK.P(C), o.id);
    return PLK.gateChipsOf(a, b).concat(PLK.krChips(PLK.krDiff(a, b)), PLK.portDiff(a, b).chips, PLK.objChips(PLK.objDiff(a, b))).map((c) => c.t.charAt(0).toLowerCase() + c.t.slice(1)).join(', ');
  },
  /* the key results' tags as the Key results tab shows them (krTags): KR2 is the second, KR-M1 the first milestone one */
  tags(krs) {
    const m = {}; let ms = 0;
    (krs || []).forEach((r, i) => { m[r.id] = r.type === 'milestone' ? 'KR-M' + (++ms) : 'KR' + (i + 1); });
    return m;
  },
  /* what changed in the key results between two snapshots: one line each, and counts for the chips. null when either
     snapshot is from before key results were recorded. kpiOf (above) names a linked KPI, which has no name of its own */
  krDiff(a, b, kpiOf) {
    if (!a || !b || !a.krs || !b.krs) return null;
    const nameOf = (k, p) => k.name || (p && p.name) || ((kpiOf && kpiOf(k.id)) || {}).name || 'Linked KPI';
    const out = { lines: [], ids: {}, c: { added: 0, removed: 0, restated: 0, targets: 0, kpiAdd: 0, kpiRem: 0, stepAdd: 0, stepRem: 0, stepMoved: 0, stepRen: 0 } };
    const A = {}, tagA = PLK.tags(a.krs), tagB = PLK.tags(b.krs);
    a.krs.forEach((r) => { A[r.id] = r; });
    const day = (iso) => (iso ? F.dayY(F.fromIso(iso)) : 'no date');
    b.krs.forEach((r) => {
      const o = A[r.id], tag = tagB[r.id];
      const hit = (line) => { out.ids[r.id] = 1; out.lines.push(Object.assign({ kr: r.id }, line)); };
      if (!o) { out.c.added++; hit({ k: 'a-' + r.id, t: 'Added ' + tag + ' “' + r.statement + '”', cls: 'plk-add' }); return; }
      if (o.statement !== r.statement) { out.c.restated++; hit({ k: 's-' + r.id, t: tag + ' restated: “' + o.statement + '” to “' + r.statement + '”' }); }
      const ok = {}; (o.kpis || []).forEach((k) => { ok[k.id] = k; });
      (r.kpis || []).forEach((k) => {
        const p = ok[k.id];
        if (!p) { out.c.kpiAdd++; hit({ k: 'ka-' + k.id, t: tag + ': KPI added, ' + nameOf(k) + ', ' + PLK.tv(k), cls: 'plk-add' }); return; }
        if (JSON.stringify(p.target) !== JSON.stringify(k.target) || (p.unit || '') !== (k.unit || '') || (p.direction || '') !== (k.direction || '') || (!p.reads && !k.reads && (p.type || '') !== (k.type || ''))) {   // how one that follows the portal reads is told apart (portDiff)
          out.c.targets++; hit({ k: 't-' + k.id, t: tag + ' ' + nameOf(k, p) + ': target ' + PLK.tv(p) + ' to ' + PLK.tv(k) });
        }
      });
      (o.kpis || []).forEach((k) => { if (!(r.kpis || []).some((x) => x.id === k.id)) { out.c.kpiRem++; hit({ k: 'kr-' + k.id, t: tag + ': KPI removed, ' + nameOf(k), cls: 'plk-rem' }); } });
      const os = {}; (o.steps || []).forEach((s) => { os[s.id] = s; });
      (r.steps || []).forEach((s) => {
        const p = os[s.id];
        if (!p) { out.c.stepAdd++; hit({ k: 'sa-' + s.id, t: tag + ': step added, ' + s.name + (s.due ? ', due ' + day(s.due) : ''), cls: 'plk-add' }); return; }
        if (p.due !== s.due) { out.c.stepMoved++; hit({ k: 'sm-' + s.id, t: tag + ' step “' + s.name + '”: due ' + day(p.due) + ' to ' + day(s.due) }); }
        else if (!s.orderId && String(p.weight == null ? '' : p.weight) !== String(s.weight == null ? '' : s.weight)) { out.c.stepMoved++; hit({ k: 'sw-' + s.id, t: tag + ' step “' + s.name + '”: weight ' + (p.weight == null ? 'shared' : p.weight) + ' to ' + (s.weight == null ? 'shared' : s.weight) }); }
        if (p.name !== s.name) { out.c.stepRen++; hit({ k: 'sn-' + s.id, t: tag + ' step renamed: “' + p.name + '” to “' + s.name + '”' }); }
      });
      (o.steps || []).forEach((s) => { if (!(r.steps || []).some((x) => x.id === s.id)) { out.c.stepRem++; hit({ k: 'sr-' + s.id, t: tag + ': step removed, ' + s.name, cls: 'plk-rem' }); } });
    });
    a.krs.forEach((r) => { if (!b.krs.some((x) => x.id === r.id)) { out.c.removed++; out.lines.push({ kr: r.id, k: 'r-' + r.id, t: 'Removed ' + tagA[r.id] + ' “' + r.statement + '”', cls: 'plk-rem' }); } });
    return out;
  },
  krChips(d) {
    if (!d) return [];
    const c = d.c, x = [];
    if (c.added) x.push({ t: F.plural(c.added, 'key result') + ' added', cls: 'tag gates-add' });
    if (c.removed) x.push({ t: F.plural(c.removed, 'key result') + ' removed', cls: 'tag gates-rem' });
    if (c.restated) x.push({ t: c.restated + ' restated', cls: 'tag' });
    if (c.targets) x.push({ t: F.plural(c.targets, 'target') + ' changed', cls: 'tag plk-chg' });
    if (c.kpiAdd) x.push({ t: F.plural(c.kpiAdd, 'KPI') + ' added', cls: 'tag gates-add' });
    if (c.kpiRem) x.push({ t: F.plural(c.kpiRem, 'KPI') + ' removed', cls: 'tag gates-rem' });
    if (c.stepAdd) x.push({ t: F.plural(c.stepAdd, 'step') + ' added', cls: 'tag gates-add' });
    if (c.stepRem) x.push({ t: F.plural(c.stepRem, 'step') + ' removed', cls: 'tag gates-rem' });
    if (c.stepMoved) x.push({ t: F.plural(c.stepMoved, 'step') + ' moved', cls: 'tag' });
    if (c.stepRen) x.push({ t: F.plural(c.stepRen, 'step') + ' renamed', cls: 'tag' });
    return x;
  },
  /* what an objective takes from the Analysis Portal, and how each KPI and gate target reads it (December 23, K-6; mods/port): what changed,
     in lines and chips. Nothing for versions from before it was kept */
  portDiff(a, b) {
    const d = RD.diffPlanPortal(a, b), out = { lines: [], chips: [] }, R = RD.portal, nm = (e) => F.name(e);
    if (!d) return out;
    const tags = PLK.tags((b && b.krs) || []), gn = {}, how = (f, gate) => R.howText(f, gate), what = (f) => R.whatText(f);
    ((b && b.gates) || []).forEach((g) => { gn[g.id] = g.name || g.id; });
    if (d.rule) {
      const x = d.rule.from, y = d.rule.to, put = (k, t) => out.lines.push({ k: 'p-' + k, t: t });
      if (!x) put('on', 'Follows the Analysis Portal: ' + R.ruleText(y, nm));
      else if (!y) put('off', 'No longer follows the Analysis Portal (was ' + R.ruleText(x, nm) + ')');
      else {
        if (x.mode !== y.mode) put('mode', 'How KPIs get their values: ' + R.modeWord(x.mode) + ' to ' + R.modeWord(y.mode));
        if (JSON.stringify(x.people) !== JSON.stringify(y.people)) put('who', 'Whose samples count: ' + R.peopleText(x.people, nm) + ' to ' + R.peopleText(y.people, nm));
        if (JSON.stringify(x.build) !== JSON.stringify(y.build)) put('build', 'Cell build: ' + (R.buildText(x.build) || 'any') + ' to ' + (R.buildText(y.build) || 'any'));
      }
      out.chips.push(!x ? { t: 'Follows the portal', cls: 'tag gates-add' } : !y ? { t: 'Stopped following the portal', cls: 'tag gates-rem' } : { t: 'What counts changed', cls: 'tag plk-chg' });
    }
    d.kpis.forEach((k) => {
      const f = k.from, t = k.to, same = f && t && what(f) === what(t), say = (r) => (!r ? 'typed by hand' : same ? how(r, k.gate) : what(r) + ', ' + how(r, k.gate));
      out.lines.push({ k: 'p-k-' + k.id, t: (k.gate ? (gn[k.host] || k.host) + ', ' : (tags[k.host] || '') + ' ') + (k.name || 'a KPI') + ': ' + say(f) + ' to ' + say(t) });
    });
    d.same.forEach((g) => out.lines.push({ k: 'p-s-' + g.id, t: (g.name || g.id) + ': its targets read ' + (g.to ? 'the same samples' : 'samples of their own') }));
    const n = d.kpis.length + d.same.length;
    if (n && !(d.rule && (!d.rule.from || !d.rule.to))) out.chips.push({ t: n === 1 ? '1 KPI reads another way' : n + ' KPIs read another way', cls: 'tag plk-chg' });
    return out;
  },
  /* a version's chips: its gates', key results' and, but for a gate, key result or orders version, the objective's
     own (whose dates say what Finish moved would) */
  chipsFor(kind, gateChips, kd, od) {
    const own = kind === 'gates' || kind === 'okr' || kind === 'orders' ? [] : PLK.objChips(od);
    const dated = own.some((c) => c.t === 'Dates moved');
    return gateChips.filter((c) => !(dated && c.t === 'Finish moved')).concat(PLK.krChips(kd), own);
  },
  /* the chips the per-gate details add (December 21): a moved gate's target changes count as retargeted too, and
     commitments, predecessors, intention and gate ID changes show. -> { nT, chips } */
  detailChips(a, b, retargeted) {
    const dt = a && b && typeof RD.diffGateDetails === 'function' ? RD.diffGateDetails(a, b) : [];
    const nT = Math.max(retargeted || 0, dt.filter((g) => g.targets.some((t) => t.kind !== 'renamed')).length);
    const nC = dt.filter((g) => g.committed).length, nP = dt.filter((g) => g.preds).length, nD = dt.filter((g) => g.intention || g.gid).length;
    const x = [];
    if (nC) x.push({ t: F.plural(nC, 'commitment') + ' moved', cls: 'tag' });
    if (nP) x.push({ t: 'Predecessors changed', cls: 'tag' });
    if (nD) x.push({ t: nD === 1 ? '1 gate’s details changed' : nD + ' gates’ details changed', cls: 'tag' });
    return { nT: nT, chips: x };
  },
  /* the stage-gate chips of a written version, from the engine's summary and the per-gate details */
  gateChips(doc, objId, v) {
    const sm = RD.planVersionSummary(doc, objId, v) || { counts: {} }, c = sm.counts || {}, x = [];
    const vs = RD.planVersionsOf(doc, objId), i = vs.findIndex((r) => r.v === v);
    const dc = PLK.detailChips(i > 0 ? vs[i - 1].snapshot : null, i >= 0 ? vs[i].snapshot : null, c.retargeted);
    if (c.wsAdded) x.push({ t: F.plural(c.wsAdded, 'workstream') + ' added', cls: 'tag gates-add' });
    if (c.wsRemoved) x.push({ t: F.plural(c.wsRemoved, 'workstream') + ' removed', cls: 'tag gates-rem' });
    if (c.added) x.push({ t: F.plural(c.added, 'gate') + ' added', cls: 'tag gates-add' });
    if (c.removed) x.push({ t: F.plural(c.removed, 'gate') + ' removed', cls: 'tag gates-rem' });
    if (c.moved) x.push({ t: c.moved + ' moved', cls: 'tag' });
    if (dc.nT) x.push({ t: dc.nT + ' retargeted', cls: 'tag' });
    if (c.renamed) x.push({ t: c.renamed + ' renamed', cls: 'tag' });
    dc.chips.forEach((ch) => x.push(ch));
    if (sm.finishChanged) x.push({ t: 'Finish moved', cls: 'tag gates-rem' });
    return { chips: x, first: !!sm.first };
  },
  /* the objective's plan history, newest first: every version, its kind, who, when, why, what changed */
  hist(C, ctx, objId) {
    const doc = ctx.doc, vs = PLK.versionsOf(C, ctx, objId);
    const rows = vs.map((r, i) => {
      const prev = i > 0 ? vs[i - 1] : null;
      const kd = prev ? PLK.krDiff(prev.snapshot, r.snapshot) : null;
      const od = prev ? PLK.objDiff(prev.snapshot, r.snapshot) : null;
      const g = r.pending ? { chips: prev ? PLK.gateChipsOf(prev.snapshot, r.snapshot) : [], first: !prev } : PLK.gateChips(doc, objId, r.v);
      const kind = r.kind || (g.first ? 'first' : 'gates');
      const changes = PLK.chipsFor(kind, g.chips, kd, od).concat(prev ? PLK.portDiff(prev.snapshot, r.snapshot).chips : []);
      const chips = kind === 'lock' ? [{ t: 'Plan locked', cls: 'tag plk-lockchip' }].concat(changes) : changes;
      const K2 = PLK_KIND[kind] || PLK_KIND.gates;
      const both = kind === 'lock' && !!prev && changes.length > 0;
      const cmp = () => C.pushSheet('plk.cmp', { objId: objId, v: r.v }, {});
      const by = r.committedBy ? ' by ' + PLK.who(r.committedBy) : '';
      return {
        key: 'pv-' + r.v, v: 'v' + r.v, vn: r.v, kind: kind,
        tag: K2[0], tagCls: K2[1],
        live: i === vs.length - 1,
        reason: String(r.reason || '').trim() || (kind === 'first' ? 'plan as first committed' : 'revision'),
        date: r.pending ? (kind === 'replan' ? 'Locked again ' : 'Locked ') + F.dayY(r.committedDay) + ', recorded with its next change'
          : kind === 'orders' ? 'Recorded ' + F.dayY(r.committedDay) + (r.committedBy ? ', from a change by ' + PLK.who(r.committedBy) : '')
            : r.committedDay == null ? '' : (kind === 'lock' ? 'Locked ' : kind === 'replan' ? 'Locked again ' : 'Committed ') + F.dayY(r.committedDay) + by,
        chips: chips, hasChips: chips.length > 0,
        kd: kd,
        cmpLabel: kind === 'first' || kind === 'lock' || !prev ? 'View' : 'Compare to v' + prev.v,
        /* Execution's stage-gate compare for its own versions (they change gates only); the whole plan for the rest */
        cmp: (kind === 'gates' || kind === 'first') && !r.pending && PLK.revHere() ? () => C.pushSheet('gates.cmp', { objId: objId, v: r.v }, {})
          : kind === 'first' || kind === 'lock' || !prev ? () => C.pushSheet('plk.cmp', { objId: objId, v: r.v, view: true }, {}) : cmp,
        hasCmp2: both, cmp2Label: prev ? 'Compare to v' + prev.v : '', cmp2: cmp
      };
    }).reverse();
    return rows;
  },
  /* the version since the plan last locked that changed this key result, if any */
  krRevised(C, ctx, krId) {
    if (PLK.pendingLock(C, ctx, ctx.objId)) return null;   // locked again and nothing revised since
    const vs = RD.planVersionsOf(ctx.doc, ctx.objId);
    let base = -1;
    vs.forEach((r, i) => { if (r.kind === 'lock' || r.kind === 'replan') base = i; });
    if (base < 0) return null;
    let hit = null;
    for (let i = base + 1; i < vs.length; i++) {
      const d = PLK.krDiff(vs[i - 1].snapshot, vs[i].snapshot);
      if (d && d.ids[krId]) hit = { v: vs[i], d: d };
    }
    return hit;
  },

  /* ------------------------------------------------------------ versions: written */
  nextV(doc, objId) { const vs = RD.planVersionsOf(doc, objId); return vs.length ? (vs[vs.length - 1].v || 0) + 1 : 1; },
  push(doc, P, objId, kind, day, by, reason, snapshot) {
    const v = PLK.nextV(doc, objId);
    doc.planVersions = doc.planVersions || [];
    const rec = { id: 'PV-' + objId + '-' + v, objectiveId: objId, v: v, kind: kind, committedDay: day, committedBy: by || '', reason: reason || '',
      snapshot: snapshot || PLK.snap(doc, P, objId) };
    doc.planVersions.push(rec);
    return rec;
  },
  /* has the lock in force been recorded as a version? (the last Locked or Re-planned one is from its day or later) */
  recorded(vs, st) {
    let since = -1;
    vs.forEach((r, i) => { if (r.kind === 'lock' || r.kind === 'replan') since = i; });
    return since >= 0 && vs[since].committedDay != null && vs[since].committedDay >= st.since;
  },
  needsBaseline(C, ctx) {
    const o = PLK.ctxObj(C, ctx);
    if (!o || !ctx.doc) return false;
    const st = PLK.state(C, o, ctx.today != null ? ctx.today : C.D.today);
    return !!st.locked && !PLK.recorded(RD.planVersionsOf(ctx.doc, o.id), st);
  },
  lockReason(st) {
    const g = st.seg, un = st.relocked || st.afterUnlock;
    if (un) return (un.reason || 're-planned') + ' (unlocked ' + F.day(un.day) + ' to ' + F.day(st.since) + ')';
    if (st.how === 'manual') return st.reason || 'plan as locked';
    if (g && g.rollout && st.since === g.lockDay) return 'plan as it stood when plan locks were turned on';
    if (g && g.late) return 'plan as locked, ' + st.days + ' days after it started (after ' + F.q(g.q) + '’s lock date)';
    if (g && !g.first) return 'plan as locked for ' + F.q(g.q) + ', after re-opening ' + F.day(g.qStart);
    return 'plan as locked on ' + (g ? F.q(g.q) + '’s lock date' : 'its lock date');
  },
  /* inside a mutation, before a change to a locked plan: the plan as it locked, if that isn't recorded yet */
  ensureBaseline(D, doc, P, o, st) {
    if (!doc || !o || !st || !st.locked) return null;
    if (PLK.recorded(RD.planVersionsOf(doc, o.id), st)) return null;
    return PLK.push(doc, P, o.id, st.relocked || st.afterUnlock ? 'replan' : 'lock', st.since, st.by || '', PLK.lockReason(st));
  },
  /* a lock that has happened but isn't written yet: the version it will be, shown as if written */
  pendingLock(C, ctx, objId) {
    const o = PLK.obj(C, objId), td = ctx && ctx.today != null ? ctx.today : C.D.today, doc = ctx && ctx.doc;
    if (!o || !doc) return null;
    const st = PLK.state(C, o, td);
    if (!st.locked) return null;
    const vs = RD.planVersionsOf(doc, objId);
    if (PLK.recorded(vs, st)) return null;
    const v = (vs.length ? vs[vs.length - 1].v || 0 : 0) + 1;
    return { st: st, v: v, ver: { v: v, kind: st.relocked || st.afterUnlock ? 'replan' : 'lock', committedDay: st.since, committedBy: st.by || '',
      reason: PLK.lockReason(st), snapshot: PLK.snap(doc, PLK.P(C), objId), pending: true } };
  },
  /* versions, with the pending one on the end */
  versionsOf(C, ctx, objId) {
    const vs = RD.planVersionsOf(ctx.doc, objId).slice(), pl = PLK.pendingLock(C, ctx, objId);
    if (pl) vs.push(pl.ver);
    return vs;
  },
  /* the version number a revision committed now gets: after the Locked version, if that is written first */
  nextAfterBaseline(C, ctx) {
    const o = PLK.ctxObj(C, ctx);
    return PLK.nextV(ctx.doc, o.id) + (PLK.needsBaseline(C, ctx) ? 1 : 0);
  },
  logRec(P, objId, act, day, by, reason, how) {
    P.planLockLog = P.planLockLog || [];
    const n = P.planLockLog.filter((x) => x && x.objectiveId === objId).length + 1;
    const rec = { id: 'LK-' + objId + '-' + n, objectiveId: objId, act: act, day: day, by: by || '', reason: reason || '' };
    if (how) rec.how = how;
    P.planLockLog.push(rec);
    return rec;
  },
  /* inside a mutation: lock one objective now (after an unlock, one Re-planned version of every change since) */
  lockIn(C, D, o, reason, today, me) {
    const P = D.portfolio, doc = D.docs[PLK.docKey(C, o)];
    const was = PLK.state(C, o, today), by = me ? me.email : '';
    if (was.locked || was.ended) return false;
    if (doc) {
      if (was.unlocked) PLK.push(doc, P, o.id, 'replan', today, by, (was.unlocked.reason || 're-planned') + ' (unlocked ' + F.day(was.unlocked.day) + ' to ' + F.day(today) + ')');
      else PLK.push(doc, P, o.id, 'lock', today, by, reason || (was.reopened ? 'plan as locked for ' + F.q(was.seg.q) + ', before its lock date' : 'plan as locked'));
    }
    PLK.logRec(P, o.id, 'locked', today, by, reason);
    return true;
  },
  lockNow(C, o, reason, today) {
    const me = C.viewer();
    return C.mutate((D) => { if (!PLK.lockIn(C, D, o, reason, today, me)) return false; }, { msg: 'Plan locked. Changes to it now go through a revision, with a reason.' });
  },
  lockMany(C, objs, reason, today) {
    const me = C.viewer();
    let n = 0;
    return C.mutate((D) => { objs.forEach((o) => { if (PLK.lockIn(C, D, o, reason, today, me)) n++; }); if (!n) return false; }, { msg: F.plural(objs.length, 'objective') + ' locked.' });
  },
  unlock(C, o, reason, today) {
    const me = C.viewer();
    return C.mutate((D) => {
      const P = D.portfolio, doc = D.docs[PLK.docKey(C, o)], st0 = PLK.state(C, o, today);
      if (!st0.locked) return false;
      if (doc) PLK.ensureBaseline(D, doc, P, o, st0);   // a time lock not written yet goes first, so the re-plan compares with it
      PLK.logRec(P, o.id, 'unlocked', today, me ? me.email : '', reason);
    }, { msg: 'Unlocked for re-planning. Lock it again to record the changes as one revision.' });
  },
  docKey(C, o) {
    if (!o || !o.divisionId) return '';
    const div = (PLK.P(C).divisions || []).find((d) => d && d.id === o.divisionId);
    const k = (div && typeof RD.divisionKind === 'function' && RD.divisionKind(div) === 'biz' ? 'BIZ-' : 'EXEC-') + o.divisionId;
    const docs = C.D.docs || {};
    if (docs[k]) return k;
    return Object.keys(docs).find((x) => x.replace(/^(EXEC|BIZ)-/, '') === o.divisionId) || k;
  },

  /* ------------------------------------------------------------ orders (Corey, December 8, 11:21; N-7)
     What orders write into a locked plan goes ahead: an order's workstream, gates and requirement targets (its
     tracking rule, or Track in Execution), a gate's date following the order's expected date, steps that follow
     orders in a milestone key result (their dates and weights; a cancelled order's step leaving). Each change is
     recorded as a From orders version, written by whoever's change it followed. */
  ordersBefore(C) {
    const P = PLK.P(C), out = {}, td = C.D.today;
    if (!PLK.on(C) && !(P.planLockLog || []).length) return out;
    (P.objectives || []).forEach((o) => {
      if (!o) return;
      const st = PLK.state(C, o, td);
      if (!st.locked) return;
      const key = PLK.docKey(C, o), doc = (C.D.docs || {})[key];
      if (!doc) return;
      out[o.id] = { key: key, st: st, n: RD.planVersionsOf(doc, o.id).length, snap: PLK.snap(doc, P, o.id) };
    });
    return out;
  },
  planChanged(a, b) {
    const d = RD.diffPlanSnapshots(a, b), kd = PLK.krDiff(a, b), od = PLK.objDiff(a, b);
    return d.added.length + d.removed.length + d.moved.length + d.retargeted.length + d.renamed.length + d.wsAdded.length + d.wsRemoved.length + d.wsRenamed.length + (d.finishChanged ? 1 : 0) > 0
      || (typeof RD.diffGateDetails === 'function' && RD.diffGateDetails(a, b).length > 0)
      || !!(kd && kd.lines.length) || !!(od && od.lines.length) || !!RD.diffPlanPortal(a, b);
  },
  /* after a change: a From orders version for each locked plan that changed beyond its last version. -> how many */
  ordersAfter(C, pre, caught) {
    const P = PLK.P(C), me = C.viewer();
    let n = 0;
    Object.keys(pre || {}).forEach((objId) => {
      const x = pre[objId], doc = (C.D.docs || {})[x.key], o = PLK.obj(C, objId);
      if (!doc || !o) return;
      const vs = RD.planVersionsOf(doc, objId), base = vs.length > x.n ? vs[vs.length - 1].snapshot : x.snap;
      const now = PLK.snap(doc, P, objId);
      if (!PLK.planChanged(base, now)) return;
      /* the plan as it locked, first, if it was never recorded (a time lock): the plan before this change */
      if (vs.length === x.n && !PLK.recorded(vs, x.st)) PLK.push(doc, P, objId, x.st.relocked || x.st.afterUnlock ? 'replan' : 'lock', x.st.since, x.st.by || '', PLK.lockReason(x.st), x.snap);
      /* which orders: those whose gates, workstreams, targets or steps changed, and any the rule just tracked */
      const ids = {};
      const d = RD.diffPlanSnapshots(base, now);
      d.added.concat(d.removed).forEach((g) => { if (g.orderId) ids[g.orderId] = 1; });
      const gNow = {}; (now.gates || []).forEach((g) => { gNow[g.id] = g; });
      d.moved.concat(d.retargeted, d.renamed).forEach((m) => { const g = gNow[m.id]; if (g && g.orderId) ids[g.orderId] = 1; });
      d.wsAdded.concat(d.wsRemoved).forEach((w) => {
        const s = (now.sets || []).concat(base.sets || []).find((y) => y.id === w.id);
        if (s && s.orderId) ids[s.orderId] = 1;
        (w.gates || []).forEach((g) => { if (g.orderId) ids[g.orderId] = 1; });
      });
      const kd = PLK.krDiff(base, now);
      if (kd && kd.lines.length) {
        (now.krs || []).concat(base.krs || []).forEach((r) => {
          if (!kd.ids[r.id] && !kd.lines.some((l) => l.kr === r.id)) return;
          (r.steps || []).forEach((s) => { if (s.orderId) ids[s.orderId] = 1; });
          (r.kpis || []).forEach((k) => { if (k.orderId) ids[k.orderId] = 1; });
        });
      }
      (caught || []).forEach((oo) => { if (oo && oo.id) ids[oo.id] = 1; });
      const od = C.D.orders && C.D.orders.orders ? C.D.orders.orders : {};
      const names = Object.keys(ids).filter((id) => od[id]).map((id) => (typeof ORD !== 'undefined' && ORD.label ? ORD.label(od[id]) : id) + (od[id].customer ? ' (' + od[id].customer + ')' : ''));
      const nT = d.added.reduce((m, g) => m + ((g.kpis || []).length), 0);   // "3 gates added, with 2 targets"
      const what = PLK.gateChipsOf(base, now).concat(PLK.krChips(kd)).map((c) => c.t.charAt(0).toLowerCase() + c.t.slice(1) + (nT && / gates? added$/.test(c.t) ? ', with ' + F.plural(nT, 'target') : ''));
      PLK.push(doc, P, objId, 'orders', C.D.today, me ? me.email : '', (names.length ? F.list(names) : 'Orders') + ': ' + (what.length ? what.join(', ') : 'changed'), now);
      n++;
    });
    return n;
  },
  /* does it take or deliver orders (Edit objective's Customer orders box) */
  hasOrders(o) { return !!(o && o.orders && (o.orders.takes || o.orders.delivers)); },

  /* ------------------------------------------------------------ Planning: Edit objective (L-8, N-4) */
  /* the quarters an objective runs through */
  quarters(o) {
    const a = PLK.startDay(o), b = PLK.endDay(o), out = [];
    if (a == null || b == null || b < a) return out;
    let q = F.qOfDay(a);
    for (let i = 0; i < 12 && q; i++) { out.push(q); const r = F.qRange(q); if (!r || r.end >= b) break; q = PLK.nextQ(q); }
    return out;
  },
  /* a locked objective's statement, quarter, planned dates or owners change with a reason, recorded as a version */
  objEditVM(C, ctx, rec, d, data) {
    if (!rec) return null;
    const td = C.D.today, st = PLK.state(C, rec, td);
    if (!st.locked) return null;
    const doc = (C.D.docs || {})[PLK.docKey(C, rec)], vs = doc ? RD.planVersionsOf(doc, rec.id) : [];
    const next = (vs.length ? vs[vs.length - 1].v || 0 : 0) + 1 + (PLK.recorded(vs, st) ? 0 : 1);
    const after = data ? Object.assign({}, rec, data) : rec;
    const diff = PLK.objDiff({ obj: PLK.objRec(rec) }, { obj: PLK.objRec(after) });
    const lines = diff ? diff.lines.map((l) => ({ k: l.k, t: l.t })) : [];
    const q0 = PLK.quarters(rec), added = PLK.quarters(after).filter((q) => q0.indexOf(q) < 0 && F.qRange(q).end >= td);
    const qNote = added.length && PLK.on(C) ? 'It now runs into ' + F.list(added.map((q) => F.q(q))) + ': it re-opens ' + F.list(added.map((q) => F.day(F.qRange(q).start)))
      + ' and locks again on ' + (added.length === 1 ? F.q(added[0]) + '’s lock date, ' + F.day(PLK.qLockDay(C, added[0])) : 'each quarter’s lock date') + '.' : '';
    return {
      text: 'Locked ' + F.dayAuto(st.since, td) + '. A change to its statement, quarter, planned dates or owners is recorded in Plan history as v' + next + ', with your reason.',
      changed: lines.length > 0, lines: lines, summary: lines.map((l) => l.t).join('; '), reason: (d && d.plkReason) || '',
      onReason: (e) => C.setDraft({ plkReason: e && e.target ? e.target.value : '' }),
      ph: 'Required: why it changes, recorded with v' + next, next: next,
      hasQ: !!qNote && lines.length > 0, qNote: qNote
    };
  },
  /* before Edit objective saves: null (not locked, or nothing the lock covers changed), { err }, or what to record */
  objSaveCheck(C, rec, merged, reason) {
    const st = PLK.state(C, rec, C.D.today);
    if (!st.locked) return null;
    const diff = PLK.objDiff({ obj: PLK.objRec(rec) }, { obj: PLK.objRec(merged) });
    if (!diff || !diff.lines.length) return null;
    if (!String(reason || '').trim()) return { err: 'The objective is locked: say why it changes. The reason is recorded in Plan history.' };
    const key = PLK.docKey(C, rec), doc = (C.D.docs || {})[key], vs = doc ? RD.planVersionsOf(doc, rec.id) : [];
    return { st: st, reason: String(reason).trim(), key: key, next: (vs.length ? vs[vs.length - 1].v || 0 : 0) + 1 + (PLK.recorded(vs, st) ? 0 : 1) };
  },
  /* inside Edit objective's mutation, before the record changes, then after */
  objBefore(C, DD, chk, rec) { const doc = DD.docs[chk.key]; if (doc) PLK.ensureBaseline(DD, doc, DD.portfolio, rec, chk.st); },
  objAfter(C, DD, chk, objId) {
    const doc = DD.docs[chk.key];
    if (!doc) return 0;
    const me = C.viewer();
    return PLK.push(doc, DD.portfolio, objId, 'objective', DD.today, me ? me.email : '', chk.reason).v;
  },

  /* ------------------------------------------------------------ Planning: deleting a locked objective (Corey,
     December 8, 14:50: "deleting a locked objective is allowed and recorded as a version")
     One locked, or unlocked for re-planning, deletes with a reason: its plan as it stood is recorded as a Deleted
     version in its division's document (the Locked version first, if not written yet), and the log keeps a 'deleted'
     record naming it, which Planning's Overview lists. One not locked yet, or re-opened for a new quarter (its plan
     open until that quarter's lock date), deletes as before. mods/ped: the delete sheet and pedRunDelete. */
  delState(C, o) {
    const st = o ? PLK.state(C, o, C.D.today) : null;
    return st && (st.locked || st.unlocked) ? st : null;
  },
  /* the objectives among these whose deletion is recorded: [{ o, st, key, next }], next the Deleted version's number */
  delCheck(C, ids) {
    const out = [];
    (ids || []).forEach((id) => {
      const o = PLK.obj(C, id), st = PLK.delState(C, o);
      if (!st) return;
      const key = PLK.docKey(C, o), doc = (C.D.docs || {})[key], vs = doc ? RD.planVersionsOf(doc, o.id) : [];
      out.push({ o: o, st: st, key: key, next: (vs.length ? vs[vs.length - 1].v || 0 : 0) + 1 + (st.locked && !PLK.recorded(vs, st) ? 1 : 0) });
    });
    return out;
  },
  delWord(list) {
    return list.every((x) => x.st.locked) ? 'locked' : list.every((x) => !x.st.locked) ? 'unlocked for re-planning' : 'locked or unlocked for re-planning';
  },
  /* the delete sheet's lock note and reason: one objective, or the ones a cascade takes (single: the objective itself) */
  delVM(C, d, list, single) {
    if (!list.length) return null;
    const one = list.length === 1, w = PLK.delWord(list), x0 = list[0];
    const text = single
      ? 'Its plan is ' + w + '. Deleting it records the plan as it stands as v' + x0.next + ', Deleted, with your reason. It’s listed in Plan locks on the Overview.'
      : (one ? '“' + x0.o.statement + '” is ' + w : F.plural(list.length, 'objective') + ' among them are ' + w + ': ' + F.list(list.map((x) => '“' + x.o.statement + '”')))
        + '. Deleting ' + (one ? 'it' : 'them') + ' too records ' + (one ? 'its plan' : 'each one’s plan') + ' as it stands as a Deleted version, with your reason, listed in Plan locks on the Overview.';
    return {
      text: text, label: one ? 'Why it’s deleted' : 'Why they’re deleted', reason: (d && d.plkReason) || '',
      onReason: (e) => C.setDraft({ plkReason: e && e.target ? e.target.value : '' }),
      ph: (single ? 'Required' : one ? 'Required to delete it too' : 'Required to delete them too') + ': recorded with ' + (one ? 'v' + x0.next : 'each Deleted version')
    };
  },
  delErr(list) {
    return list.length === 1 ? 'The objective is ' + PLK.delWord(list) + ': say why it’s deleted. The reason is recorded with its Deleted version.'
      : 'The objectives are ' + PLK.delWord(list) + ': say why they’re deleted. The reason is recorded with each Deleted version.';
  },
  delMsg(list) {
    return list.length === 1 ? ' Recorded as v' + list[0].next + ', Deleted, in Plan locks on the Overview.'
      : ' ' + F.plural(list.length, 'locked plan') + ' recorded as Deleted versions, in Plan locks on the Overview.';
  },
  /* inside the delete's mutation, before the records go: for each, the Locked version if not written yet, then the
     Deleted version (the plan as it stands), then the log's record */
  delRecord(C, D, list, reason) {
    const me = C.viewer(), by = me ? me.email : '', P = D.portfolio;
    list.forEach((x) => {
      const doc = (D.docs || {})[x.key];
      if (doc) {
        PLK.ensureBaseline(D, doc, P, x.o, x.st);
        PLK.push(doc, P, x.o.id, 'deleted', D.today, by, reason);
      }
      const rec = PLK.logRec(P, x.o.id, 'deleted', D.today, by, reason);
      rec.statement = x.o.statement || '';
      rec.doc = x.key;
    });
  },
  /* what a Deleted version took with it */
  delChips(sn) {
    const nk = ((sn && sn.krs) || []).length, ng = ((sn && sn.gates) || []).length, x = [];
    if (nk) x.push({ t: F.plural(nk, 'key result'), cls: 'tag gates-rem' });
    if (ng) x.push({ t: F.plural(ng, 'stage-gate'), cls: 'tag gates-rem' });
    return x;
  },

  /* ------------------------------------------------------------ Execution and Sales: the head */
  headVM(C, ctx) {
    const o = ctx.obj;
    if (!o || ctx.view) return null;
    const td = ctx.today, st = PLK.state(C, o, td), cto = C.canEditPlan() && !ctx.ro && !C.isRo();
    if (st.tentative || st.ended) return null;
    const menuId = 'plk.head';
    const vs = PLK.versionsOf(C, ctx, o.id), live = vs.length ? vs[vs.length - 1].v : null;
    const out = { menuOpen: C.isMenu(menuId), toggle: () => C.toggleMenu(menuId), menuLabel: 'Plan lock', items: [], lines: [] };
    const hist = () => { C.closeMenus(); C.openSheet('plk.hist', { objId: o.id }, {}); };
    const sheet = (act) => () => { C.closeMenus(); C.openSheet('plk.lock', { objId: o.id, act: act }, { reason: '' }); };
    const on = PLK.on(C) ? PLK.runsOn(C, st) : null;
    if (st.locked) {
      out.cls = 'plk-chip on'; out.label = 'Plan locked' + (live ? ', v' + live : '');
      out.lines.push(PLK.lockedLine(st, td));
      out.lines.push('Key results change through Revise OKR and stage-gates through ' + PLK.revWord() + ', each with a reason; its statement, dates and owners through Edit objective in Planning. Check-ins stay open.');
      if (RD.portal.rule(ctx.doc, o.id)) out.lines.push('What it takes from the Analysis Portal, and how its KPIs read it, changes under Samples, with a reason too. Samples come in by themselves, and one can be left out any time.');
      if (PLK.hasOrders(o)) out.lines.push('Orders it ' + (o.orders.delivers ? 'delivers' : 'takes') + ' can still add or move their own gates, targets and steps; each change is recorded in Plan history as From orders.');
      if (on) out.lines.push('It runs into ' + F.q(on.q) + ': it re-opens ' + F.dayAuto(on.opens, td) + ' and locks again ' + F.dayAuto(on.locks, td) + '.');
      out.items.push({ k: 'h', label: 'Plan history', help: 'plk.hist', fn: hist, cls: 'mi' });
      if (cto) out.items.push({ k: 'u', label: 'Unlock for re-planning…', help: 'plk.unlock', fn: sheet('unlock'), cls: 'mi' });
    } else if (st.unlocked) {
      out.cls = 'plk-chip warn'; out.label = 'Unlocked for re-planning';
      out.lines.push('Unlocked ' + F.dayAuto(st.unlocked.day, td) + ' by ' + PLK.who(st.unlocked.by) + ': ' + st.unlocked.reason);
      out.lines.push(PLK.unlockEnds(C, st, td) + ' The changes since the unlock are recorded then as one revision.');
      out.items.push({ k: 'h', label: 'Plan history', help: 'plk.hist', fn: hist, cls: 'mi' });
      if (cto) out.items.push({ k: 'l', label: 'Lock again…', help: 'plk.relock', fn: sheet('relock'), cls: 'mi' });
    } else if (st.reopened) {
      out.cls = 'plk-chip warn'; out.label = 'Re-opened until ' + F.dayAuto(st.lockDay, td);
      out.lines.push('It runs into ' + F.q(st.seg.q) + ', so it re-opened ' + F.dayAuto(st.seg.qStart, td) + ' and locks again ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '), ' + F.q(st.seg.q) + '’s lock date. Until then, change it freely.');
      const pend = PLK.pending(C, ctx);
      out.lines.push(pend ? 'Changed since ' + F.dayAuto(st.seg.qStart, td) + ': ' + pend + '. Recorded as one version when it locks.' : 'Nothing has changed since it re-opened. Whatever changes is recorded as one version when it locks.');
      out.items.push({ k: 'h', label: 'Plan history', help: 'plk.hist', fn: hist, cls: 'mi' });
      if (cto) out.items.push({ k: 'l', label: 'Lock now…', help: 'plk.lock', fn: sheet('lock'), cls: 'mi' });
    } else if (st.lockDay != null) {
      out.cls = 'plk-chip'; out.label = 'Locks ' + F.dayAuto(st.lockDay, td);
      out.lines.push('Its key results, stage-gates, statement, dates and owners lock ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '), ' + PLK.dayWhy(st) + '. Until then, change them freely.');
      if (on) out.lines.push('It runs into ' + F.q(on.q) + ': it re-opens ' + F.dayAuto(on.opens, td) + ' and locks again ' + F.dayAuto(on.locks, td) + '.');
      if (vs.length) out.items.push({ k: 'h', label: 'Plan history', help: 'plk.hist', fn: hist, cls: 'mi' });
      if (cto) out.items.push({ k: 'l', label: 'Lock now…', help: 'plk.lock', fn: sheet('lock'), cls: 'mi' });
    } else return null;
    out.lines = out.lines.map((t, i) => ({ k: 'l' + i, t: t }));
    out.hasItems = out.items.length > 0;
    return out;
  },
  /* ------------------------------------------------------------ the Key results and Stage-gates tabs */
  krTabVM(C, ctx) {
    const o = ctx.obj;
    if (!o) return null;
    const td = ctx.today, st = PLK.state(C, o, td), can = PLK.canRevise(C, ctx, o);
    const hist = () => C.openSheet('plk.hist', { objId: o.id }, {});
    if (st.locked) {
      return {
        locked: true, canRevise: can, revise: () => PLK.openRevise(C, ctx), hist: hist,
        note: 'Locked ' + F.dayAuto(st.since, td) + '. Check-ins stay open; changes to key results go through Revise OKR' + (can ? '.' : ', by its owners, its division’s lead, the CTO or the CEO.'),
        noteCls: 'note t-info plk-note'
      };
    }
    if (st.unlocked) return { locked: false, canRevise: false, hist: hist, noteCls: 'note t-warn plk-note',
      note: 'Unlocked for re-planning by ' + PLK.who(st.unlocked.by) + (st.relocksOn != null ? ' until ' + F.dayAuto(st.relocksOn, td) + ' (' + F.rel(st.relocksOn, td) + '), or until it is locked again' : ' until it is locked again') + '. The changes are recorded then as one revision.' };
    if (st.reopened) return { locked: false, canRevise: false, hist: hist, noteCls: 'note t-warn plk-note',
      note: 'Re-opened for ' + F.q(st.seg.q) + ' until ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '): change key results freely. What changes is recorded as one version when it locks again.' };
    if (st.lockDay != null && st.daysLeft != null && st.daysLeft <= 14) return { locked: false, canRevise: false, hist: null, noteCls: 'note plk-note',
      note: 'Key results lock ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '), ' + PLK.dayWhy(st) + '. Until then, change them freely; after that, through Revise OKR.' };
    return null;
  },
  gatesTabVM(C, ctx) {
    const o = ctx.obj;
    if (!o) return null;
    const td = ctx.today, st = PLK.state(C, o, td), can = PLK.canRevise(C, ctx, o);
    const rev = PLK.revWord();
    if (st.locked) return { locked: true, canRevise: can && PLK.revHere(), revise: () => GATES.openRevise(C, ctx), hist: () => C.openSheet('plk.hist', { objId: o.id }, {}),
      note: 'Locked ' + F.dayAuto(st.since, td) + '. Marking gates passed and readings stay open; gates, dates, workstreams and targets change through ' + rev + (can ? '.' : ', by its owners, its division’s lead, the CTO or the CEO.')
        + (APP === 'sales' && can ? ' Build revised plan re-commits the unfinished gates’ dates.' : '')
        + (PLK.hasOrders(o) ? ' Orders still add and move their own gates and targets; each change is recorded in Plan history.' : ''),
      noteCls: 'note t-info plk-note' };
    if (st.unlocked) return { locked: false, canRevise: false, noteCls: 'note t-warn plk-note',
      note: 'Unlocked for re-planning by ' + PLK.who(st.unlocked.by) + (st.relocksOn != null ? ' until ' + F.dayAuto(st.relocksOn, td) + ' (' + F.rel(st.relocksOn, td) + '), or until it is locked again' : ' until it is locked again') + '. The changes are recorded then as one revision.' };
    if (st.reopened) return { locked: false, canRevise: false, noteCls: 'note t-warn plk-note',
      note: 'Re-opened for ' + F.q(st.seg.q) + ' until ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '): change stage-gates freely. What changes is recorded as one version when it locks again.' };
    if (st.lockDay != null && st.daysLeft != null && st.daysLeft <= 14) return { locked: false, canRevise: false, noteCls: 'note plk-note',
      note: 'Stage-gates lock ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + '), ' + PLK.dayWhy(st) + '. Until then, change them freely; after that, through ' + rev + '.' };
    return null;
  },
  /* a key result revised since the plan locked: "Revised in v4" */
  krRow(C, ctx, kr) {
    if (!PLK.locked(C, ctx)) return { hasRev: false };
    const h = PLK.krRevised(C, ctx, kr.id);
    if (!h) return { hasRev: false };
    const ln = h.d.lines.filter((l) => l.kr === kr.id);
    return { hasRev: true, revText: 'Revised in v' + h.v.v, revTitle: (ln.length ? ln.map((l) => l.t).join('; ') : 'Changed') + ' (v' + h.v.v + ', ' + F.day(h.v.committedDay) + ')' };
  },

  /* ------------------------------------------------------------ Revise OKR: one revision of the key results */
  openRevise(C, ctx) {
    if (!C.guard()) return;
    const o = PLK.ctxObj(C, ctx);
    if (!o || !ctx.doc) return;
    if (!PLK.canRevise(C, ctx, o)) { C.toast('Only its owners, its division’s lead, the CTO and the CEO can revise its key results.', 'info'); return; }
    const rv = { objId: o.id, docKey: ctx.docKey, reason: '', v: PLK.nextAfterBaseline(C, ctx), base: PLK.needsBaseline(C, ctx), krs: PLK.rvRows(C, ctx, ctx.doc, o.id), seq: 0 };
    C.setState({ plk_rv: rv });
    C.openSheet('plk.rv', { objId: o.id }, {});
  },
  /* a document's key results as the draft holds them. The …0 fields are what the draft opened with: Commit writes only what
     it changed, so what someone else revised meanwhile stays (December 21) */
  rvRows(C, ctx, doc, objId) {
    const pool = typeof krPool === 'function' ? krPool(C, Object.assign({}, ctx, { doc: doc })) : (doc.kpis || []);
    const kpisOf = (id) => (doc.kpis || []).filter((k) => k && k.hostType === 'keyResult' && k.hostId === id);
    const isMember = (k) => k.linkParent != null || (!!k.groupId && !k.isDefiner);
    return (doc.keyResults || []).filter((r) => r && r.objectiveId === objId).map((r) => ({
      id: r.id, isNew: false, del: false, type: r.trackingType || 'kpi', statement: r.statement || '', statement0: r.statement || '',
      kpis: kpisOf(r.id).map((k) => {
        const linked = isMember(k), lk = linked && typeof RD.linkOf === 'function' ? RD.linkOf(k, pool) : null;
        const dir = (typeof RD.kpiDirection === 'function' ? RD.kpiDirection(k, pool) : k.direction) || 'up';
        const eff = typeof RD.effTarget === 'function' ? RD.effTarget(k, pool) : k.target;
        const t = PLK.tgtStr(k.target);
        return { id: k.id, isNew: false, del: false, name: (typeof RD.kpiName === 'function' ? RD.kpiName(k, pool) : k.name) || k.name || '', dir: dir,
          unit: (typeof RD.kpiUnit === 'function' ? RD.kpiUnit(k, pool) : k.unit) || '', target: t, target0: t, range: dir === 'range',
          binary: ((RD.definerOf ? RD.definerOf(k, pool) || k : k).targetType) === 'binary', linked: linked, direct: !!(lk && lk.type === 'direct'),
          eff: eff == null ? '' : PLK.tgtStr(eff) };
      }),
      steps: (r.steps || []).filter(Boolean).map((s) => ({ id: s.id, isNew: false, del: false, bound: !!s.orderId, name: s.name || '', name0: s.name || '',
        due: s.due || '', due0: s.due || '', weight: s.weight == null ? '' : String(s.weight), weight0: s.weight == null ? '' : String(s.weight) }))
    }));
  },
  /* Revise OKR opened with changes a lock kept out (December 21; as Revise plan's gxReviseWith). steps: [{ was, mine }] */
  reviseWith(C, ctx, steps) {
    PLK.openRevise(C, ctx);
    const rv0 = C.state.plk_rv, objId = ctx && ctx.objId;
    if (!rv0 || rv0.objId !== objId) return false;
    const rv = K.clone(rv0);
    const newKpi = (k) => Object.assign({}, k, { id: 'NEW-' + (++rv.seq) + '-0', isNew: true, target0: '', eff: '' }), newStep = (s) => Object.assign({}, s, { id: 'NEWST-' + (++rv.seq), isNew: true, bound: false, name0: '', due0: '', weight0: '' });
    (steps || []).forEach((st) => {
      const a = PLK.rvRows(C, ctx, st.was, objId), z = PLK.rvRows(C, ctx, st.mine, objId);
      z.forEach((r) => {
        const o = a.find((x) => x.id === r.id), live = rv.krs.find((x) => x.id === r.id);
        if (!o) { rv.krs.push(Object.assign({}, r, { id: 'NEWKR-' + (++rv.seq), isNew: true, statement0: '', kpis: r.kpis.map(newKpi), steps: r.steps.map(newStep) })); return; }
        if (!live) return;
        if (r.statement !== o.statement) live.statement = r.statement;
        r.kpis.forEach((k) => { const w = o.kpis.find((x) => x.id === k.id), n = live.kpis.find((x) => x.id === k.id); if (!w) live.kpis.push(newKpi(k)); else if (n && w.target !== k.target) n.target = k.target; });
        o.kpis.forEach((k) => { const n = live.kpis.find((x) => x.id === k.id); if (n && !r.kpis.some((x) => x.id === k.id)) n.del = true; });
        r.steps.forEach((s) => { const w = o.steps.find((x) => x.id === s.id), n = live.steps.find((x) => x.id === s.id); if (!w) live.steps.push(newStep(s)); else if (n) ['name', 'due', 'weight'].forEach((f) => { if (w[f] !== s[f]) n[f] = s[f]; }); });
        o.steps.forEach((s) => { const n = live.steps.find((x) => x.id === s.id); if (n && !n.bound && !r.steps.some((x) => x.id === s.id)) n.del = true; });
      });
      a.forEach((r) => { const live = rv.krs.find((x) => x.id === r.id); if (live && !z.some((x) => x.id === r.id)) live.del = true; });
    });
    C.setState({ plk_rv: rv });
    return true;
  },
  rvSet(C, patch) { const rv = C.state.plk_rv; if (rv) C.setState({ plk_rv: Object.assign({}, rv, patch) }); },
  rvKr(C, krId, fn) { const rv = C.state.plk_rv; if (!rv) return; PLK.rvSet(C, { krs: rv.krs.map((r) => (r.id === krId ? fn(Object.assign({}, r)) : r)) }); },
  rvCounts(rv) {
    const c = { added: 0, removed: 0, restated: 0, targets: 0, kpiAdd: 0, kpiRem: 0, stepAdd: 0, stepRem: 0, stepMoved: 0 };
    rv.krs.forEach((r) => {
      if (r.isNew) { if (!r.del) c.added++; return; }
      if (r.del) { c.removed++; return; }
      if (r.statement.trim() !== r.statement0.trim()) c.restated++;
      r.kpis.forEach((k) => { if (k.isNew) { if (!k.del) c.kpiAdd++; } else if (k.del) c.kpiRem++; else if (String(k.target).trim() !== String(k.target0).trim()) c.targets++; });
      r.steps.forEach((s) => { if (s.isNew) { if (!s.del) c.stepAdd++; } else if (s.del) c.stepRem++; else if (s.due !== s.due0 || s.name.trim() !== s.name0.trim() || String(s.weight).trim() !== String(s.weight0).trim()) c.stepMoved++; });
    });
    return c;
  },
  /* a target typed in Revise OKR: a number, or for a range "6–10" (en dash, hyphen or "to"); blank: none */
  parseTarget(s, range) {
    const t = String(s == null ? '' : s).trim();
    if (t === '') return { ok: true, v: null };
    if (range) {
      const m = /^(-?[\d.,]+)\s*(?:–|—|-|to)\s*(-?[\d.,]+)$/i.exec(t);
      const lo = m ? K.num(m[1]) : null, hi = m ? K.num(m[2]) : null;
      return lo == null || hi == null ? { ok: false } : { ok: true, v: { lo: Math.min(lo, hi), hi: Math.max(lo, hi) } };
    }
    const n = K.num(t);
    return n == null ? { ok: false } : { ok: true, v: n };
  },
  /* the draft's problems, in the order a reader meets them: '' when it can be committed */
  rvCheck(rv) {
    const tags = PLK.tags(rv.krs.filter((r) => !r.isNew).map((r) => ({ id: r.id, type: r.type })));
    let nn = 0;
    for (let i = 0; i < rv.krs.length; i++) {
      const r = rv.krs[i], tag = r.isNew ? 'new key result ' + (++nn) : tags[r.id];
      if (r.del) continue;
      if (!String(r.statement).trim()) return 'Every key result needs a statement (' + tag + ').';
      for (let j = 0; j < r.kpis.length; j++) {
        const k = r.kpis[j];
        if (k.del || k.binary || k.direct) continue;
        if (k.isNew && !String(k.name).trim() && !String(r.statement).trim()) return 'Name the new KPI of ' + tag + '.';
        if (!PLK.parseTarget(k.target, k.range).ok) return k.range ? 'Use two numbers for the range of ' + (k.name || 'the KPI') + ' in ' + tag + ', like 6–10.' : 'Use a number for the target of ' + (k.name || 'the new KPI') + ' in ' + tag + ', like 1.85.';
      }
      for (let j = 0; j < r.steps.length; j++) {
        const s = r.steps[j];
        if (s.del || s.bound) continue;
        const nm = s.name ? '“' + s.name + '”' : 'step ' + (j + 1);
        if (!String(s.name).trim()) return 'Every step of ' + tag + ' needs a name.';
        if (String(s.weight).trim() !== '' && (K.num(s.weight) == null || K.num(s.weight) < 0)) return 'Use a number for the weight of ' + nm + ', like 25, or leave it blank to share what is left.';
        if (s.due && !/^\d{4}-\d{2}-\d{2}$/.test(String(s.due))) return 'Use a date like 2026-11-20 for ' + nm + ', or leave it blank.';
      }
    }
    return '';
  },
  rvCommit(C, ctx) {
    const rv = C.state.plk_rv;
    if (!rv) return;
    const o = PLK.obj(C, rv.objId);
    if (!o) { C.sheetErr('This objective no longer exists. Close this panel.'); return; }
    if (!PLK.canRevise(C, ctx, o)) { C.sheetErr('Only its owners, its division’s lead, the CTO and the CEO can revise its key results.'); return; }
    const c = PLK.rvCounts(rv), n = Object.keys(c).reduce((m, k) => m + c[k], 0);
    if (!n) { C.sheetErr('Nothing has changed yet.'); return; }
    const bad = PLK.rvCheck(rv);
    if (bad) { C.sheetErr(bad); return; }
    const reason = String(rv.reason || '').trim();
    const vNext = PLK.nextAfterBaseline(C, Object.assign({}, ctx, { obj: o, objId: o.id, doc: C.D.docs[rv.docKey] || ctx.doc }));
    if (!reason) { C.sheetErr('Say why the plan changes: the reason is recorded with v' + vNext + '.'); return; }
    const st = PLK.state(C, o, ctx.today), me = C.viewer();
    const ok = C.mutate((D) => {
      const doc = D.docs[rv.docKey], P = D.portfolio;
      if (!doc) return false;
      PLK.ensureBaseline(D, doc, P, o, st);
      doc.keyResults = doc.keyResults || [];
      doc.kpis = doc.kpis || [];
      const pool = typeof krPool === 'function' ? krPool(C, ctx) : doc.kpis;
      const goneKpis = [], goneKrs = [];
      rv.krs.forEach((r) => {
        if (r.del && !r.isNew) {
          goneKrs.push(r.id);
          doc.kpis.forEach((k) => { if (k.hostType === 'keyResult' && k.hostId === r.id) goneKpis.push(k.id); });
          return;
        }
        if (r.del) return;
        let rec = doc.keyResults.find((x) => x.id === r.id);
        if (r.isNew) {
          rec = { id: RD.allocId('keyResult', o.id, doc.keyResults.map((x) => x.id)), objectiveId: o.id, statement: '', trackingType: r.type };
          if (r.type === 'percentage') rec.progress = 0;
          if (r.type === 'milestone') { rec.creditMode = 'binary'; rec.steps = []; }
          doc.keyResults.push(rec);
        }
        if (!rec) return;
        if (r.isNew || String(r.statement).trim() !== String(r.statement0).trim()) rec.statement = String(r.statement).trim();
        r.kpis.forEach((k) => {
          if (k.del) { if (!k.isNew) goneKpis.push(k.id); return; }
          const t = PLK.parseTarget(k.target, k.range);
          if (k.isNew) {
            const dir = k.dir === 'down' ? 'down' : 'up';
            doc.kpis.push({ id: RD.allocId('kpi', o.id, doc.kpis.map((x) => x.id)), objectiveId: o.id, hostType: 'keyResult', hostId: rec.id, groupId: null, isDefiner: true,
              name: String(k.name || '').trim() || rec.statement, targetType: 'demonstration', direction: dir, target: t.v, unit: String(k.unit || '').trim() || null });
            return;
          }
          if (k.binary || k.direct || String(k.target).trim() === String(k.target0).trim()) return;
          const kk = doc.kpis.find((x) => x.id === k.id);
          if (!kk) return;
          kk.target = t.v;   // a linked KPI's own target overrides the one it inherits; blank inherits again
          /* a range entered as an average ± width % keeps that form (December 21): its new band, as an average and width */
          if (k.range && !k.linked) {
            const c = t.v ? (t.v.lo + t.v.hi) / 2 : 0;
            if (!t.v) delete kk.rangeSpec;
            else if (kk.rangeSpec && kk.rangeSpec.mode === 'pct' && c) kk.rangeSpec = { mode: 'pct', center: c, pct: Math.round((t.v.hi - t.v.lo) / Math.abs(c) * 1e8) / 1e6 };
            else kk.rangeSpec = { mode: 'minmax' };
          }
        });
        if (r.type === 'milestone') {
          const mine = {}; r.steps.forEach((s) => { if (!s.isNew) mine[s.id] = s; });
          let max = 0;   // new steps number on from the key result's own ('ST-4'), as its editor does
          (rec.steps || []).forEach((s) => { const m = /(\d+)$/.exec(String((s && s.id) || '')); if (m) max = Math.max(max, Number(m[1])); });
          const wt = (s) => (String(s.weight).trim() === '' ? null : K.num(s.weight));
          /* the steps as they stand, with what the draft changed or removed; one added since the draft opened stays */
          rec.steps = (rec.steps || []).filter((x) => x && !(mine[x.id] && mine[x.id].del && !mine[x.id].bound)).map((x) => {
            const s = mine[x.id];
            if (!s || s.bound) return x;   // a step from an order follows it
            const ch = {};
            if (String(s.name).trim() !== String(s.name0).trim()) ch.name = String(s.name).trim();
            if ((s.due || '') !== (s.due0 || '')) ch.due = s.due || '';
            if (String(s.weight).trim() !== String(s.weight0).trim()) ch.weight = wt(s);
            return Object.keys(ch).length ? Object.assign({}, x, ch) : x;
          }).concat(r.steps.filter((s) => s.isNew && !s.del).map((s) => ({ id: 'ST-' + (++max), name: String(s.name).trim(), weight: wt(s), due: s.due || '', completion: 0 })));
        }
      });
      if (goneKpis.length) {
        if (typeof krDetach === 'function') krDetach(doc, pool, goneKpis);
        doc.kpis = doc.kpis.filter((k) => goneKpis.indexOf(k.id) < 0);
        doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => goneKpis.indexOf(u.kpiId) < 0);
      }
      if (goneKrs.length) {
        if (typeof RD.okrDropLinks === 'function') RD.okrDropLinks(P, goneKrs, goneKpis);
        doc.keyResults = doc.keyResults.filter((x) => goneKrs.indexOf(x.id) < 0);
      }
      PLK.push(doc, P, o.id, 'okr', D.today, me ? me.email : '', reason);
    }, { msg: 'Key results revised as v' + vNext + '.' });
    if (!ok) return;
    C.setState({ plk_rv: null });
    C.closeAllSheets();
  },
  rvVM(C, ctx) {
    const rv = C.state.plk_rv, o = PLK.ctxObj(C, ctx);
    if (!rv || !o || rv.objId !== o.id) return { gone: true, title: 'Revise OKR', sub: '', cancel: () => { C.setState({ plk_rv: null }); C.closeAllSheets(); } };
    const tags = PLK.tags(rv.krs.filter((r) => !r.isNew).map((r) => ({ id: r.id, type: r.type })));
    const setKpi = (r, k, patch) => PLK.rvKr(C, r.id, (x) => Object.assign(x, { kpis: x.kpis.map((y) => (y.id === k.id ? Object.assign({}, y, patch) : y)) }));
    const setStep = (r, s, patch) => PLK.rvKr(C, r.id, (x) => Object.assign(x, { steps: x.steps.map((y) => (y.id === s.id ? Object.assign({}, y, patch) : y)) }));
    const val = (e) => (e && e.target ? e.target.value : '');
    let nn = 0;
    const krs = rv.krs.map((r) => {
      const tag = r.isNew ? 'New ' + (++nn) : tags[r.id];
      const kpis = r.kpis.map((k) => {
        const changed = !k.isNew && !k.del && String(k.target).trim() !== String(k.target0).trim();
        const was = k.target0 === '' ? (k.linked ? 'inherited' : 'no target') : (PLK_DIR[k.dir] || '') + ' ' + k.target0 + (k.unit ? ' ' + k.unit : '');
        return {
          k: 'k-' + k.id, name: k.name, unit: k.unit, dir: k.dir, dirWord: k.binary ? 'pass or fail' : (PLK_DIR[k.dir] || ''), target: k.target, isNew: k.isNew, isDel: k.del,
          cls: 'plk-kpi' + (k.del ? ' del' : changed ? ' chg' : k.isNew ? ' new' : ''),
          was: changed ? 'was ' + was : '', hasWas: changed,
          tOff: r.del || k.del || k.binary || k.direct,
          tPh: k.binary ? '' : k.linked ? (k.direct ? 'Inherited' : 'Inherits ' + (k.eff || 'its target')) : k.range ? 'e.g. 6–10' : 'Target',
          tTitle: k.direct ? 'Linked directly: its target is the one it inherits' : k.linked ? 'Linked: a target here overrides the one it inherits; blank inherits it' : '',
          tAria: tag + ' ' + (k.name || 'new KPI') + ' target', nameAria: tag + ' new KPI name', unitAria: tag + ' new KPI unit', dirAria: tag + ' new KPI direction',
          onTarget: (e) => setKpi(r, k, { target: val(e) }),
          onName: (e) => setKpi(r, k, { name: val(e) }),
          onUnit: (e) => setKpi(r, k, { unit: val(e) }),
          onDir: (e) => setKpi(r, k, { dir: val(e) === 'down' ? 'down' : 'up' }),
          del: () => PLK.rvKr(C, r.id, (x) => Object.assign(x, { kpis: k.isNew ? x.kpis.filter((y) => y.id !== k.id) : x.kpis.map((y) => (y.id === k.id ? Object.assign({}, y, { del: !y.del }) : y)) })),
          delLabel: k.del ? 'Undo' : 'Remove', delAria: (k.del ? 'Keep ' : 'Remove ') + (k.name || 'the new KPI') + ' from ' + tag
        };
      });
      const steps = r.steps.map((s) => {
        const moved = !s.isNew && !s.del && s.due !== s.due0;
        return {
          k: 's-' + s.id, name: s.name, due: s.due, weight: s.weight, isDel: s.del, bound: s.bound, off: r.del || s.del || s.bound,
          cls: 'plk-step' + (s.del ? ' del' : moved ? ' chg' : s.isNew ? ' new' : ''),
          was: moved ? 'was ' + (s.due0 ? F.dayY(F.fromIso(s.due0)) : 'no date') : s.bound ? 'Follows its order: it changes with the order, recorded as From orders' : '', hasWas: moved || s.bound,
          nameAria: tag + ' step name', dueAria: tag + ' step ' + (s.name || 'new') + ' due', wAria: tag + ' step ' + (s.name || 'new') + ' weight',
          onName: (e) => setStep(r, s, { name: val(e) }),
          onDue: (e) => setStep(r, s, { due: val(e) }),
          onW: (e) => setStep(r, s, { weight: val(e) }),
          canDel: !s.bound,
          del: () => PLK.rvKr(C, r.id, (x) => Object.assign(x, { steps: s.isNew ? x.steps.filter((y) => y.id !== s.id) : x.steps.map((y) => (y.id === s.id ? Object.assign({}, y, { del: !y.del }) : y)) })),
          delLabel: s.del ? 'Undo' : 'Remove', delAria: (s.del ? 'Keep step ' : 'Remove step ') + (s.name || 'new') + ' of ' + tag
        };
      });
      const restated = !r.isNew && !r.del && r.statement.trim() !== r.statement0.trim();
      const kpiN = r.kpis.filter((k) => !k.isNew).length;
      return {
        k: 'rv-' + r.id, tag: tag, statement: r.statement, isNew: r.isNew, isDel: r.del,
        cls: 'plk-kr' + (r.del ? ' del' : r.isNew ? ' new' : ''),
        typeWord: typeof krTypeLabel === 'function' ? krTypeLabel(r.type) : r.type, stAria: tag + ' statement',
        restated: restated, was: restated ? 'was “' + r.statement0 + '”' : '',
        onStatement: (e) => PLK.rvKr(C, r.id, (x) => Object.assign(x, { statement: val(e) })),
        isKpi: r.type === 'kpi' || kpis.length > 0, isMs: r.type === 'milestone', isPct: r.type === 'percentage' || r.type === 'subkr',
        kpis: kpis, hasKpis: kpis.length > 0, steps: steps, hasSteps: steps.length > 0,
        pctNote: r.type === 'subkr' ? 'Sub-key results are kept as they are: only its statement changes here.' : 'Progress is a check-in, set on the tab: nothing to plan here but its statement.',
        addKpi: () => PLK.rvKr(C, r.id, (x) => Object.assign(x, { kpis: x.kpis.concat([{ id: 'NEW-' + (++rv.seq) + '-' + x.kpis.length, isNew: true, del: false, name: '', dir: 'up', unit: '', target: '', target0: '', range: false, binary: false, linked: false, direct: false, eff: '' }]) })),
        addStep: () => PLK.rvKr(C, r.id, (x) => Object.assign(x, { steps: x.steps.concat([{ id: 'NEWST-' + (++rv.seq), isNew: true, del: false, bound: false, name: '', name0: '', due: '', due0: '', weight: '', weight0: '' }]) })),
        del: () => {
          const rv2 = C.state.plk_rv;
          PLK.rvSet(C, { krs: r.isNew ? rv2.krs.filter((x) => x.id !== r.id) : rv2.krs.map((x) => (x.id === r.id ? Object.assign({}, x, { del: !x.del }) : x)) });
        },
        delLabel: r.del ? 'Undo' : 'Remove key result', delAria: (r.del ? 'Keep ' : 'Remove ') + tag,
        delNote: r.del ? 'Will be removed' + (kpiN ? ' with its ' + F.plural(kpiN, 'KPI') + ' and their readings' : '') + '. Earlier versions keep it.' : '',
        ro: r.del
      };
    });
    const c = PLK.rvCounts(rv), parts = [];
    if (c.added) parts.push(F.plural(c.added, 'key result') + ' added');
    if (c.removed) parts.push(F.plural(c.removed, 'key result') + ' removed');
    if (c.restated) parts.push(c.restated + ' restated');
    if (c.targets) parts.push(F.plural(c.targets, 'target') + ' changed');
    if (c.kpiAdd) parts.push(F.plural(c.kpiAdd, 'KPI') + ' added');
    if (c.kpiRem) parts.push(F.plural(c.kpiRem, 'KPI') + ' removed');
    if (c.stepAdd) parts.push(F.plural(c.stepAdd, 'step') + ' added');
    if (c.stepRem) parts.push(F.plural(c.stepRem, 'step') + ' removed');
    if (c.stepMoved) parts.push(F.plural(c.stepMoved, 'step') + ' changed');
    const v = PLK.nextAfterBaseline(C, ctx), base = PLK.needsBaseline(C, ctx);
    return {
      gone: false, title: 'Revise OKR', sub: o.statement + ', v' + (v - 1) + ' to v' + v,
      intro: 'The plan is locked, so its key results change here. What you commit becomes v' + v + ' in Plan history, with your reason. Check-ins and readings don’t need a revision.' + (base ? ' The plan as it locked is recorded first, as v' + (v - 1) + '.' : ''),
      krs: krs,
      addKr: (e) => {
        const t = val(e);
        if (!t) return;
        const rv2 = C.state.plk_rv, seq = (rv2.seq || 0) + 1;
        PLK.rvSet(C, { seq: seq, krs: rv2.krs.concat([{ id: 'NEWKR-' + seq, isNew: true, del: false, type: t, statement: '', statement0: '',
          kpis: t === 'kpi' ? [{ id: 'NEW-' + seq + '-0', isNew: true, del: false, name: '', dir: 'up', unit: '', target: '', target0: '', range: false, binary: false, linked: false, direct: false, eff: '' }] : [],
          steps: t === 'milestone' ? [{ id: 'NEWST-' + seq, isNew: true, del: false, bound: false, name: '', name0: '', due: '', due0: '', weight: '', weight0: '' }] : [] }]) });
      },
      counts: parts.length ? parts.join(', ') : 'No changes yet',
      reason: rv.reason, onReason: (e) => PLK.rvSet(C, { reason: val(e) }),
      reasonPh: 'Required: why the plan changes, recorded with v' + v,
      commitLabel: 'Commit as v' + v,
      commit: () => PLK.rvCommit(C, ctx),
      cancel: () => { C.setState({ plk_rv: null }); C.closeAllSheets(); }
    };
  },

  /* ------------------------------------------------------------ Plan history and compare */
  histVM(C, ctx, objId) {
    const o = PLK.obj(C, objId);
    if (!o || !ctx.doc) return { gone: true, title: 'Plan history', sub: '' };
    const st = PLK.state(C, o, ctx.today), rows = PLK.hist(C, ctx, objId);
    const can = PLK.canRevise(C, ctx, o);
    return {
      gone: false, title: 'Plan history', sub: o.statement,
      lock: st.locked ? PLK.lockedLine(st, ctx.today).replace(/\.$/, '')
        : st.unlocked ? 'Unlocked for re-planning ' + F.dayY(st.unlocked.day) + ' by ' + PLK.who(st.unlocked.by) + ': ' + st.unlocked.reason
          : st.lockDay != null ? 'Locks ' + F.dayY(st.lockDay) + ' (' + F.rel(st.lockDay, ctx.today) + ')' : 'Not locked',
      lockCls: st.locked ? 'st t-info' : st.unlocked ? 'st t-warn' : 'st t-none',
      rows: rows, has: rows.length > 0, none: !rows.length, count: F.plural(rows.length, 'version'),
      canRevise: st.locked && can, canRevisePlan: st.locked && can && PLK.revHere(),
      reviseOkr: () => { C.closeAllSheets(); PLK.openRevise(C, ctx); },
      revisePlan: () => { C.closeAllSheets(); GATES.openRevise(C, ctx); }
    };
  },
  cmpVM(C, ctx, data) {
    const vs = PLK.versionsOf(C, ctx, data.objId), i = vs.findIndex((r) => r.v === data.v);
    if (i < 0 || (!data.view && i < 1)) return { gone: true, title: 'Compare', sub: '', lines: [], none: true, noneText: 'That version is no longer there.' };
    const r = vs[i], who = r.committedBy ? ' by ' + PLK.who(r.committedBy) : '';
    const fin = (lines) => lines.map((l) => Object.assign({ cls: '' }, l));
    if (data.view) {
      const lines = fin(PLK.viewLines(r.snapshot, PLK.kpiOf(C, ctx)));
      const kind = r.kind || (i === 0 ? 'first' : 'gates');
      return { gone: false, title: 'v' + r.v + (kind === 'lock' || kind === 'replan' ? ', the plan as it locked' : ', the plan as committed'), sub: (r.committedDay != null ? F.dayY(r.committedDay) : '') + who,
        reason: '“' + (r.reason || '') + '”', hasReason: !!r.reason, lines: lines, has: lines.length > 0, none: !lines.length, noneText: 'Nothing was recorded.' };
    }
    const p = vs[i - 1], od = PLK.objDiff(p.snapshot, r.snapshot), kpiOf = PLK.kpiOf(C, ctx), d = PLK.krDiff(p.snapshot, r.snapshot, kpiOf), gl = PLK.gateLines(p.snapshot, r.snapshot, kpiOf), pl = PLK.portDiff(p.snapshot, r.snapshot).lines, out = [];
    if (od && od.lines.length) out.push({ k: 'h-o', t: 'Objective', cls: 'plk-vh' }, ...od.lines);
    if (d && d.lines.length) out.push({ k: 'h-kr', t: 'Key results', cls: 'plk-vh' }, ...d.lines);
    if (pl.length) out.push({ k: 'h-p', t: 'Samples from the portal', cls: 'plk-vh' }, ...pl);
    if (gl.length) out.push({ k: 'h-g', t: 'Stage-gates', cls: 'plk-vh' }, ...gl);
    const lines = fin(out);
    return {
      gone: false, title: 'v' + r.v + ' compared to v' + p.v, sub: (PLK_KIND[r.kind || 'gates'] || PLK_KIND.gates)[0] + (r.committedDay != null ? ', ' + F.dayY(r.committedDay) : '') + who,
      reason: '“' + (r.reason || '') + '”', hasReason: !!r.reason,
      lines: lines, has: lines.length > 0, none: !lines.length,
      noneText: d || !p.snapshot || p.snapshot.krs ? 'Nothing changed.' : 'v' + p.v + ' didn’t record key results (versions before the lock hold stage-gates only).'
    };
  },
  gateLines(a, b, kpiOf) {
    if (!a || !b) return [];
    const d = RD.diffPlanSnapshots(a, b), out = [], dd = (x) => (x == null ? 'no date' : F.dayY(x));
    d.wsAdded.forEach((w) => out.push({ k: 'wa-' + w.id, t: 'Workstream added: ' + w.name, cls: 'plk-add' }));
    d.wsRemoved.forEach((w) => out.push({ k: 'wr-' + w.id, t: 'Workstream removed: ' + w.name, cls: 'plk-rem' }));
    d.wsRenamed.forEach((w) => out.push({ k: 'wn-' + w.id, t: 'Workstream renamed: ' + w.from + ' to ' + w.to }));
    d.added.forEach((g) => {
      out.push({ k: 'ga-' + g.id, t: 'Gate added: ' + g.name + ', ' + dd(g.plannedDate), cls: 'plk-add' });
      const ks = (g.kpis || []).map((k) => k.name + (k.target != null && k.target !== '' ? ', ' + (PLK_DIR[k.direction] || '') + ' ' + PLK.tgtStr(k.target) + (k.unit ? ' ' + k.unit : '') : ''));
      if (ks.length) out.push({ k: 'gk-' + g.id, t: 'Its targets: ' + ks.join('; '), cls: 'plk-vsub' });
    });
    d.removed.forEach((g) => out.push({ k: 'gr-' + g.id, t: 'Gate removed: ' + g.name, cls: 'plk-rem' }));
    d.moved.forEach((g) => out.push({ k: 'gm-' + g.id, t: g.name + ': ' + dd(g.from) + ' to ' + dd(g.to) + (g.deltaDays ? ' (' + (g.deltaDays > 0 ? '+' : '') + g.deltaDays + ' days)' : '') }));
    /* each target's old and new value, and the gate's other details (December 21), in place of "gate targets changed" */
    const dl = PLK.detailLines(a, b, null, kpiOf);
    if (!dl.length) d.retargeted.forEach((g) => out.push({ k: 'gt-' + g.id, t: g.name + ': gate targets changed' }));
    d.renamed.forEach((g) => out.push({ k: 'gn-' + g.id, t: 'Gate renamed: ' + g.from + ' to ' + g.to }));
    d.wsMoved.forEach((g) => out.push({ k: 'gw-' + g.id, t: g.name + ': moved from ' + g.fromName + ' to ' + g.toName }));
    dl.forEach((l) => out.push({ k: l.id, t: l.tag + ': ' + l.t }));
    if (d.finishChanged) out.push({ k: 'fin', t: 'Finish: ' + dd(d.fromFinish) + ' to ' + dd(d.toFinish) });
    return out;
  },
  /* the whole plan in one version: the objective, key results with their targets, gates with their dates */
  viewLines(sn, kpiOf) {
    const out = [], krs = (sn && sn.krs) || [], tags = PLK.tags(krs), ob = sn && sn.obj;
    if (ob) {
      out.push({ k: 'h-o', t: 'Objective', cls: 'plk-vh' }, { k: 'o-s', t: ob.statement, cls: 'strong' });
      out.push({ k: 'o-d', t: 'Planned ' + (ob.plannedStart != null ? F.dayY(ob.plannedStart) : '—') + ' to ' + (ob.plannedEnd != null ? F.dayY(ob.plannedEnd) : '—') + (ob.quarter ? ', ' + F.q(ob.quarter) : ''), cls: 'plk-vsub' });
      out.push({ k: 'o-o', t: 'Owners: ' + ((ob.owners || []).map((e) => F.name(e)).join(', ') || 'none'), cls: 'plk-vsub' });
    }
    if (krs.length) out.push({ k: 'h-kr', t: 'Key results', cls: 'plk-vh' });
    krs.forEach((r) => {
      out.push({ k: 'v-' + r.id, t: tags[r.id] + '  ' + r.statement, cls: 'strong' });
      (r.kpis || []).forEach((k) => out.push({ k: 'vk-' + k.id, t: (k.name || ((kpiOf && kpiOf(k.id)) || {}).name || 'Linked KPI') + ': ' + PLK.tv(k) + (k.reads ? '. Reads ' + RD.portal.whatText(k.reads) + ', ' + RD.portal.howText(k.reads, false) : ''), cls: 'plk-vsub' }));
      (r.steps || []).forEach((st) => out.push({ k: 'vs-' + st.id, t: st.name + (st.due ? ', due ' + F.dayY(F.fromIso(st.due)) : ''), cls: 'plk-vsub' }));
      if (r.type === 'percentage') out.push({ k: 'vp-' + r.id, t: '% completion', cls: 'plk-vsub' });
    });
    if (sn && sn.portal) out.push({ k: 'h-p', t: 'Samples from the portal', cls: 'plk-vh' }, { k: 'vp-r', t: RD.portal.ruleText(sn.portal, (e) => F.name(e)), cls: 'plk-vsub' });
    const gates = (sn && sn.gates) || [], sets = ((sn && sn.sets) || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    if (gates.length) out.push({ k: 'h-g', t: 'Stage-gates', cls: 'plk-vh' });
    sets.forEach((ws) => {
      const gs = gates.filter((g) => g.setId === ws.id).sort((a, b) => (a.order || 0) - (b.order || 0));
      if (!gs.length) return;
      out.push({ k: 'vw-' + ws.id, t: ws.name, cls: 'strong' });
      gs.forEach((g) => out.push({ k: 'vg-' + g.id, t: g.name + ', ' + (g.plannedDate != null ? F.dayY(g.plannedDate) : 'no date') + (g.actualDate != null ? ' (passed ' + F.dayY(g.actualDate) + ')' : ''), cls: 'plk-vsub' }));
    });
    const loose = gates.filter((g) => !sets.some((ws) => ws.id === g.setId));
    loose.forEach((g) => out.push({ k: 'vg-' + g.id, t: g.name + ', ' + (g.plannedDate != null ? F.dayY(g.plannedDate) : 'no date'), cls: 'plk-vsub' }));
    return out;
  },
  /* the lock sheet: Lock now, Unlock for re-planning, Lock again (one objective), Lock a quarter now (Planning) */
  lockVM(C, ctx, sh) {
    const act = sh.data.act, d = sh.d || {};
    const why = () => String((C.sheet() && (C.sheet().d || {}).reason) || d.reason || '').trim();
    if (act === 'lockq') {
      const q = sh.data.q, td = C.D.today, objs = PLK.openIn(C, q, td), qd = PLK.qLockDay(C, q);
      return {
        gone: false, title: 'Lock ' + F.q(q) + ' now', sub: F.plural(objs.length, 'objective') + ' still open',
        text: 'Locks now, instead of ' + F.dayY(qd) + ', the ' + F.plural(objs.length, 'objective') + ' of ' + F.q(q) + ' still open: ' + objs.map((o) => '“' + o.statement + '”').join(', ') + '. Each one’s plan as it stands is recorded as its Locked version.',
        go: 'Lock ' + F.plural(objs.length, 'objective'), ph: 'Optional: why now (recorded with each Locked version)',
        reason: d.reason || '', onReason: (e) => C.setDraft({ reason: e && e.target ? e.target.value : '' }),
        commit: () => {
          if (!C.guard()) return;
          if (!C.canEditPlan()) { C.sheetErr('Only the CTO and CEO can lock plans.'); return; }
          const now = PLK.openIn(C, q, C.D.today);
          if (!now.length) { C.closeAllSheets(); return; }
          if (PLK.lockMany(C, now, why() || 'locked with ' + F.q(q) + ', before its lock date', C.D.today)) C.closeAllSheets();
        }
      };
    }
    const o = PLK.obj(C, sh.data.objId);
    if (!o) return { gone: true, title: 'Plan lock', sub: '', text: 'That objective no longer exists.', go: '', ph: '', reason: '', commit: () => C.closeAllSheets() };
    const td = ctx.today != null ? ctx.today : C.D.today;
    const st = PLK.state(C, o, td), vs = ctx.doc ? PLK.versionsOf(C, ctx, o.id) : [], next = (vs.length ? vs[vs.length - 1].v || 0 : 0) + 1;
    const ends = st.lockDay != null && st.lockDay > td && st.seg && (st.seg.end == null || st.lockDay <= st.seg.end)
      ? 'It locks again ' + F.dayY(st.lockDay) + ', ' + PLK.dayWhy(Object.assign({}, st, { since: null })) + ', or sooner with Lock again'
      : 'It stays unlocked until the CTO or CEO locks it again' + ((() => { const on = PLK.on(C) ? PLK.runsOn(C, st) : null; return on ? ', or ' + F.dayY(on.locks) + ', ' + F.q(on.q) + '’s lock date' : ''; })());
    const T = {
      lock: ['Lock the plan now', 'Lock now', 'Locks its key results, stage-gates, statement, dates and owners now' + (st.lockDay != null && st.lockDay > td ? ' instead of ' + F.dayY(st.lockDay) : '') + '. The plan as it stands is recorded as v' + next + '. From then on, changes go through Revise OKR, Revise plan and Edit objective, each with a reason.', 'Optional: why lock it now (recorded with v' + next + ')'],
      unlock: ['Unlock for re-planning', 'Unlock', 'Its owners can then change key results and stage-gates directly, as before the lock. ' + ends + '. Every change since is recorded then as one revision, with this reason.', 'Required: why it needs re-planning'],
      relock: ['Lock again', 'Lock again', 'Records every change since it was unlocked as v' + next + ' (“' + (st.unlocked ? st.unlocked.reason : '') + '”), then locks it.', 'Optional note']
    }[act] || ['Plan lock', 'Close', '', ''];
    return {
      gone: false, title: T[0], sub: o.statement, text: T[2], go: T[1], ph: T[3],
      reason: d.reason || '', onReason: (e) => C.setDraft({ reason: e && e.target ? e.target.value : '' }),
      commit: () => {
        if (!C.guard()) return;
        if (!C.canEditPlan()) { C.sheetErr('Only the CTO and CEO can lock or unlock a plan.'); return; }
        const now = PLK.state(C, o, C.D.today), r = why();
        if (act === 'unlock') {
          if (!now.locked) { C.sheetErr('It isn’t locked any more. Close this panel.'); return; }
          if (!r) { C.sheetErr('Say why it needs re-planning.'); return; }
          if (PLK.unlock(C, o, r, C.D.today)) C.closeAllSheets();
          return;
        }
        if (now.locked) { C.sheetErr('It is locked already. Close this panel.'); return; }
        if (PLK.lockNow(C, o, r, C.D.today)) C.closeAllSheets();
      }
    };
  },

  /* ------------------------------------------------------------ Planning: Settings and the Overview panel */
  settingsVM(C) {
    const r = PLK.cfg(C), can = C.canEditPlan() && !C.isRo(), td = C.D.today, days = PLK.days(C);
    const set = (fn, msg) => {
      if (!C.guard()) return;
      if (!C.canEditPlan()) { C.toast('Only the CTO and CEO can change this.', 'info'); return; }
      const me = C.viewer();
      C.mutate((D) => {
        const P = D.portfolio;
        const cur = Object.assign({ on: false, days: 14 }, P.planLock || {});
        if (fn(cur, P) === false) return false;
        P.planLock = Object.assign(cur, { by: me ? me.email : '', at: D.today });
      }, { msg: msg });
    };
    const q0 = F.qOfDay(td), qs = [q0, PLK.nextQ(q0)];
    qs.push(PLK.nextQ(qs[1]));
    const since = PLK.sinceDay(C);
    const quarters = qs.filter(Boolean).map((q) => {
      const d = PLK.qLockDay(C, q), kept = !!(r.kept && r.kept[q] != null), qr = F.qRange(q);
      const roll = since != null && since > d && since <= qr.end;
      return { k: 'q-' + q, label: F.q(q), dayText: F.dayY(d),
        when: roll ? 'locked ' + F.dayAuto(since, td) + ', when plan locks were turned on' : d <= td ? 'locked ' + F.dayAuto(d, td) : F.rel(d, td),
        hasNote: kept, note: 'kept from when it started' };
    });
    return {
      on: !!r.on, off: !can, days: String(days),
      dayOpts: [7, 10, 14, 21, 30].map((n) => ({ v: String(n), label: n + ' days' })),
      toggle: (e) => {
        const want = !!(e && e.target && e.target.checked);
        if (want === !!r.on) return;
        set((cur, P) => {
          if (want) { cur.on = true; cur.since = td; return; }
          /* ones locked stay locked: a time lock in force becomes a lock of its own, from its day */
          (P.objectives || []).forEach((o) => {
            const st = o ? PLK.state(C, o, td) : null;
            if (st && st.locked && st.how === 'time') PLK.logRec(P, o.id, 'locked', st.since, '', '', 'time');
          });
          cur.on = false;
        }, want ? 'Plans now lock on each quarter’s lock date. Objectives past theirs locked today.' : 'Plans no longer lock on their own. Ones locked stay locked.');
      },
      onDays: (e) => {
        const n = Number(e && e.target ? e.target.value : days);
        if (!n || n === days) return;
        /* the quarter under way keeps its date: a change applies from the next quarter */
        const keepDay = PLK.qLockDay(C, q0);
        set((cur) => { cur.kept = Object.assign({}, cur.kept || {}); if (cur.kept[q0] == null) cur.kept[q0] = keepDay; cur.days = n; },
          'Quarters from ' + F.q(PLK.nextQ(q0)) + ' lock ' + n + ' days after they start. ' + F.q(q0) + ' keeps ' + F.day(keepDay) + '.');
      },
      quarters: quarters,
      hint: 'On its quarter’s lock date, every objective’s key results, stage-gates, statement, dates and owners lock. From then on they change through Revise OKR, Revise plan or Edit objective, each committed with a reason and kept in Plan history. Check-ins, readings and passing gates stay open, and what orders add or move is recorded as it happens.',
      hint2: 'An objective that starts after its quarter’s lock date locks ' + days + ' days after it starts. One that runs into a new quarter re-opens when that quarter starts and locks again on its lock date; what changed in between is recorded as one version. A change to the days applies from the next quarter: the quarter under way keeps its date.',
      who: can ? 'The CTO and CEO decide this for everyone (' + C.planEditorsText() + '). Either of you can also lock an objective early or unlock one for re-planning, on its page in Execution or Sales, or lock a whole quarter from the Overview. An unlock lasts until it is locked again or the quarter’s lock date, whichever comes first.' : 'Only the CTO and CEO can change this (' + C.planEditorsText() + ').',
      hasBy: !!r.by, byText: 'Last changed by ' + PLK.who(r.by) + (r.at != null ? ', ' + F.dayAuto(r.at, td) : '') + '.'
    };
  },
  panelVM(C) {
    const P = PLK.P(C), td = C.D.today, can = C.canEditPlan() && !C.isRo(), on = PLK.on(C);
    if (!on && !(P.planLockLog || []).length) return null;
    const q = F.qOfDay(td), qr = F.qRange(q), qd = PLK.qLockDay(C, q);
    const inQ = (o) => { const a = PLK.startDay(o), b = PLK.endDay(o); return a != null && b != null && a <= qr.end && b >= qr.start; };
    const all = (P.objectives || []).filter((o) => o && !SAFE.endOf(C, o.id) && (typeof RD.isCommitted !== 'function' || RD.isCommitted(P, 'objective', o.id)) && inQ(o));
    const open = [], unl = [], rev = [];
    const span = (o) => F.day(PLK.startDay(o)) + ' to ' + F.day(PLK.endDay(o));
    /* an objective's versions committed this quarter, but Locked ones (the lede counts those) */
    const revs = (objId, name, doc) => {
      const vs = RD.planVersionsOf(doc, objId);
      vs.forEach((r, i) => {
        if (!r.kind || r.kind === 'lock' || r.committedDay == null || r.committedDay < qr.start) return;
        const kd = i > 0 ? PLK.krDiff(vs[i - 1].snapshot, r.snapshot) : null, od = i > 0 ? PLK.objDiff(vs[i - 1].snapshot, r.snapshot) : null;
        const chips = r.kind === 'deleted' ? PLK.delChips(r.snapshot) : PLK.chipsFor(r.kind, PLK.gateChips(doc, objId, r.v).chips, kd, od);
        const K2 = PLK_KIND[r.kind] || PLK_KIND.gates;
        rev.push({ k: 'r-' + objId + '-' + r.v, name: name, v: 'v' + r.v, vn: r.v, day: r.committedDay, kind: K2[0], kindCls: K2[1],
          sub: F.dayAuto(r.committedDay, td) + (r.committedBy ? ' by ' + PLK.who(r.committedBy) : '') + ': “' + (r.reason || '') + '”', chips: chips, hasChips: chips.length > 0 });
      });
    };
    all.forEach((o) => {
      const st = PLK.state(C, o, td);
      const owners = RD.ownersOf(o).map((e) => F.first(e)).join(', ') || 'No owner';
      const go = (act) => () => C.openSheet('plk.lock', { objId: o.id, act: act }, { reason: '' });
      if (st.unlocked) unl.push({ k: 'u-' + o.id, help: 'plk.lockAgain', name: o.statement, sub: 'Unlocked ' + F.dayAuto(st.unlocked.day, td) + ' by ' + PLK.who(st.unlocked.by) + ': ' + st.unlocked.reason + ' ' + (st.relocksOn != null ? 'Locks again ' + F.dayAuto(st.relocksOn, td) + ' (' + F.rel(st.relocksOn, td) + ').' : 'Stays unlocked until locked again.'), can: can, act: 'Lock again…', go: go('relock') });
      else if (!st.locked && st.lockDay != null && !st.notStarted) {
        open.push({ k: 's-' + o.id, help: 'plk.lockNow', name: o.statement, day: st.lockDay, can: can, act: 'Lock now…', go: go('lock'),
          hasTag: !!st.reopened || st.seg.late, tag: st.reopened ? 'Re-opened' : st.seg.late ? 'Started late' : '',
          sub: owners + ', locks ' + F.dayAuto(st.lockDay, td) + ' (' + F.rel(st.lockDay, td) + ')'
            + (st.reopened ? '. It runs ' + span(o) + ', so it re-opened ' + F.dayAuto(st.seg.qStart, td) : st.seg.late ? ', ' + st.days + ' days after it started' : '') });
      }
      const doc = (C.D.docs || {})[PLK.docKey(C, o)];
      if (doc) revs(o.id, o.statement, doc);
    });
    /* objectives deleted this quarter while locked: their log record names them, and their division's document, if it
       is still here, holds their versions (the Deleted one last) */
    const seen = {};
    (P.planLockLog || []).forEach((x) => {
      if (!x || x.act !== 'deleted' || x.day < qr.start || x.day > qr.end || seen[x.objectiveId] || PLK.obj(C, x.objectiveId)) return;
      seen[x.objectiveId] = 1;
      const doc = (C.D.docs || {})[x.doc];
      if (doc && RD.planVersionsOf(doc, x.objectiveId).some((r) => r.kind === 'deleted')) { revs(x.objectiveId, x.statement, doc); return; }
      rev.push({ k: 'r-' + x.objectiveId + '-d', name: x.statement || x.objectiveId, v: '', vn: 0, day: x.day, kind: PLK_KIND.deleted[0], kindCls: PLK_KIND.deleted[1],
        sub: F.dayAuto(x.day, td) + (x.by ? ' by ' + PLK.who(x.by) : '') + ': “' + (x.reason || '') + '”', chips: [], hasChips: false });
    });
    open.sort((a, b) => a.day - b.day);
    rev.sort((a, b) => b.day - a.day || b.vn - a.vn);
    const lockedN = all.filter((o) => PLK.state(C, o, td).locked).length;
    const nq = PLK.nextQ(q), runOn = all.filter((o) => PLK.endDay(o) != null && PLK.endDay(o) > qr.end);
    const since = PLK.sinceDay(C), rolled = since != null && since > qd && since <= qr.end;
    return {
      lede: on ? F.q(q) + (qd > td ? ' locks ' + F.dayAuto(qd, td) + ' (' + F.rel(qd, td) + ')' : ' locked ' + F.dayAuto(rolled ? since : qd, td) + (rolled ? ', when plan locks were turned on' : '')) + '. ' + lockedN + ' of ' + F.plural(all.length, 'objective') + ' locked.'
        : 'Plans don’t lock on their own (Settings). ' + lockedN + ' of ' + F.plural(all.length, 'objective') + ' locked by hand.',
      canLockQ: can && on && open.length > 0, lockQLabel: 'Lock ' + F.q(q) + ' now…', lockQ: () => C.openSheet('plk.lock', { q: q, act: 'lockq' }, { reason: '' }),
      open: open, hasOpen: open.length > 0, openHead: 'Still open',
      unl: unl, hasUnl: unl.length > 0, unlHead: 'Unlocked for re-planning',
      rev: rev, hasRev: rev.length > 0, noRev: !rev.length, revHead: 'Revised since locking, ' + F.q(q),
      hasRunOn: on && runOn.length > 0, runOn: runOn.length ? F.plural(runOn.length, 'objective') + ' run into ' + F.q(nq) + ': ' + runOn.map((o) => '“' + o.statement + '”').join(', ') + '. ' + (runOn.length === 1 ? 'It re-opens ' : 'They re-open ') + F.dayAuto(F.qRange(nq).start, td) + (runOn.length === 1 ? ' and locks again ' : ' and lock again ') + F.dayAuto(PLK.qLockDay(C, nq), td) + '.' : ''
    };
  },
  /* the objectives of a quarter still open (not locked, not unlocked by hand, started) */
  openIn(C, q, td) {
    const qr = F.qRange(q), P = PLK.P(C);
    if (!qr) return [];
    return (P.objectives || []).filter((o) => {
      if (!o || SAFE.endOf(C, o.id) || (typeof RD.isCommitted === 'function' && !RD.isCommitted(P, 'objective', o.id))) return false;
      const a = PLK.startDay(o), b = PLK.endDay(o);
      if (a == null || b == null || a > qr.end || b < qr.start || a > td) return false;
      const st = PLK.state(C, o, td);
      return !st.locked && !st.unlocked && !st.ended;
    });
  }
};

MODS.plk = {
  state: { plk_rv: null },
  vm(C, ctx) {
    const s = C.sheet();
    const kind = s && s.kind;
    if (APP === 'plan') {
      const o = kind === 'plk.lock' && s.data && s.data.objId ? PLK.obj(C, s.data.objId) : null;
      return {
        settings: kind === 'shell.settings' ? PLK.settingsVM(C) : null,
        panel: PLK.panelVM(C),
        shLock: kind === 'plk.lock' ? PLK.lockVM(C, Object.assign({}, ctx, { today: C.D.today, obj: o, objId: o ? o.id : '', doc: o ? (C.D.docs || {})[PLK.docKey(C, o)] : null }), s) : null
      };
    }
    if (APP !== 'exec' && APP !== 'sales') return {};   // My Projects and Orders: the orders hook only (mods/ord)
    const tab = ctx && (ctx.tab || 'overview');
    return {
      head: ctx && ctx.obj ? PLK.headVM(C, ctx) : null,
      kr: ctx && ctx.obj && tab === 'krs' ? PLK.krTabVM(C, ctx) : null,
      gates: ctx && ctx.obj && tab === 'gates' ? PLK.gatesTabVM(C, ctx) : null,
      shRv: kind === 'plk.rv' ? PLK.rvVM(C, ctx) : null,
      shHist: kind === 'plk.hist' ? PLK.histVM(C, ctx, s.data.objId) : null,
      shCmp: kind === 'plk.cmp' ? PLK.cmpVM(C, ctx, s.data) : null,
      shLock: kind === 'plk.lock' ? PLK.lockVM(C, ctx, s) : null
    };
  }
};

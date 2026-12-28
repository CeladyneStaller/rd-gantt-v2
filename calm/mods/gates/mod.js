/* ============================================================================
   Stage-gates (X-gates). Built into Execution and Sales.
   Owns: the Stage-gates tab (workstreams, gates, the legacy "revised plan"
   banner, plan history), every gate
   and workstream sheet, Execution's versioned "Revise plan" editor and Sales'
   simple per-gate re-commit ("Build revised plan").

   Public (other modules and the shell call these):
     GATES.openRevise(C, ctx)        "Revise plan": Execution, and Sales on a locked plan (December 21)
     GATES.reviseWith(C, ctx, steps) the same, with changes a lock kept out filled in (steps: [{ was, mine }])
     GATES.openRecommit(C, ctx)      Sales: "Build revised plan"
     GATES.openGate(C, ctx, gateId)  go to the gate's objective, Stage-gates tab, open its sheet
     GATES.label(doc, gateId)        'SG-A1' (workstream letter + due-date position), as today
     MODS.gates.api === GATES (for scenario tests)
   Auto-pass runs after every C.mutate by any module (gxHook, installed once from state(C)).
   The Overview's stage-gate rows are drawn by mods/review (since October 15); a gate opened from there is
   expanded (gates_open) and highlighted (gates_focus) here.

   Rules and messages follow execution_app.template.html L3631–3753, L4588–4801,
   L5328–5767 and sales_app.template.html L3272–3621, L4140–4193. Fixes over today
   are marked "fixed:" below and listed in mods/gates/COVERAGE.md.
   ========================================================================== */

const GX_STATUS = [['pending', 'Pending'], ['active', 'In progress'], ['hit', 'Passed'], ['missed', 'Failed']];
const GX_STATE = { passed: ['Passed', 'ok'], 'passed-late': ['Passed late', 'warn'], overdue: ['Overdue', 'bad'], pending: ['Pending', 'none'], cancelled: ['Cancelled', 'none'], went: ['Continued', 'info'] };
const GX_VAR = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', none: 'var(--none)', info: 'var(--accent)' };

/* ------------------------------------------------------------------ helpers */
function gxErr(C, where, e) {
  try { console.error('[calm] gates ' + where, e); } catch (x) { /* no console */ }
  (C._vmErrors || (C._vmErrors = [])).push('gates.' + where + ': ' + (e && e.message ? e.message : e));
}
/* a getter on the view model that is computed once per render, only when the template reads it */
function gxLazy(C, o, key, fn, fb) {
  Object.defineProperty(o, key, {
    enumerable: true, configurable: true,
    get() { return C.memo('gates.' + key, () => { try { return fn(); } catch (e) { gxErr(C, key, e); return fb; } }); }
  });
}
function gxTxt(v) { return String(v == null ? '' : v).trim(); }
function gxSetsOf(doc, objId) {
  return ((doc && doc.stageGateSets) || []).filter((s) => s && s.objectiveId === objId).slice()
    .sort((a, b) => ((a.order || 0) - (b.order || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
}
function gxSortDue(list) {
  return list.slice().sort((a, b) => {
    const pa = a.plannedDate == null ? Infinity : a.plannedDate, pb = b.plannedDate == null ? Infinity : b.plannedDate;
    return (pa - pb) || String(a.name || '').localeCompare(String(b.name || '')) || String(a.id).localeCompare(String(b.id));
  });
}
function gxGatesOf(doc, objId) { return ((doc && doc.stageGates) || []).filter((g) => g && g.objectiveId === objId); }
function gxGate(doc, id) { return ((doc && doc.stageGates) || []).find((g) => g && g.id === id) || null; }
/* 'SG-A1': workstream letter by position, number by due date inside the workstream (today's gateLabel) */
function gxLabel(doc, gateId) {
  const gs = (doc && doc.stageGates) || [];
  const g = gs.find((x) => x && x.id === gateId);
  if (!g) return String(gateId);
  const peers = gxSortDue(gs.filter((x) => x.objectiveId === g.objectiveId && x.setId === g.setId));
  const n = peers.findIndex((x) => x.id === gateId) + 1;
  if (n < 1) return String(gateId);
  const si = gxSetsOf(doc, g.objectiveId).findIndex((s) => s.id === g.setId);
  return 'SG-' + (si >= 0 ? String.fromCharCode(65 + si) : '') + n;
}
function gxD(ctx, d) { return F.dayAuto(d, ctx.today); }
function gxDays(n) { return F.plural(Math.abs(n), 'day'); }
function gxObjName(ctx, objId) {
  const o = ((ctx.P && ctx.P.objectives) || []).find((x) => x.id === objId);
  return o ? (o.statement || o.id) : (objId || 'No objective');
}
/* every KPI the gate tables can resolve through: this doc, the portfolio, the spec docs (today's allKpisPool) */
function gxPool(C, ctx) {
  return C.memo('gates.pool', () => {
    try { if (typeof KPI !== 'undefined' && KPI && typeof KPI.pool === 'function') { const p = KPI.pool(C, ctx); if (Array.isArray(p)) return p; } } catch (e) { /* fall back below */ }
    const out = [], seen = {};
    const add = (k) => { if (k && k.id && !seen[k.id]) { seen[k.id] = 1; out.push(k); } };
    Object.keys(ctx.em || {}).forEach((key) => (((ctx.em[key] || {}).kpis) || []).forEach(add));
    const sp = ctx.spec || {};
    Object.keys(sp).forEach((key) => (((sp[key] || {}).kpis) || []).forEach(add));
    return out;
  });
}
function gxCasc(C, ctx) {
  return C.memo('gates.casc', () => {
    try { return RD.cascade(ctx.P, ctx.em, ctx.today); } catch (e) { return { gateEffective: {}, gateForecastEarliest: {}, gateAcceleration: {}, objectiveScheduleSlip: {} }; }
  });
}
function gxMarks(C, ctx) {
  if (APP === 'sales') return {};
  return C.memo('gates.marks', () => { try { return RD.gateVersionMarks(ctx.doc, ctx.objId) || {}; } catch (e) { return {}; } });
}
/* a plan revision by name: Execution's plan versions ("Plan v2"), Sales' re-commit ("The revised plan") */
function gxRevName(rev) { return rev && rev.v ? 'Plan v' + rev.v : 'The revised plan'; }
function gxMarkText(m) {
  if (!m) return null;
  if (m.kind === 'added') return { text: 'Added in v' + m.v, title: 'Added in plan version ' + m.v };
  if (m.kind === 'moved') {
    const d = m.deltaDays;
    return { text: 'Moved in v' + m.v + (d != null ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + gxDays(d) + ')' : ''), title: 'Date moved in plan version ' + m.v };
  }
  if (m.kind === 'retargeted') return { text: 'Retargeted in v' + m.v, title: 'Targets changed in plan version ' + m.v };
  return { text: 'Renamed in v' + m.v, title: 'Changed in plan version ' + m.v };
}
/* the KPI module's table for a gate (its footer carries Add target, Link a metric and, in Execution, Connect data) */
function gxKT(C, ctx, gid, opts) {
  opts = Object.assign({ connect: APP !== 'sales' }, opts || {});
  try {
    if (typeof KPI !== 'undefined' && KPI && typeof KPI.table === 'function') return KPI.table(C, ctx, { type: 'stageGate', id: gid }, opts);
  } catch (e) { gxErr(C, 'KPI.table threw', e); }
  return { key: 'stageGate:' + gid, head: { name: 'Target', target: 'Pass criterion' }, rows: [], has: false, empty: true, emptyText: 'The KPI table is not available in this build.',
    cols: 5, showActs: false, canAdd: false, add: null, addLabel: '', canLink: false, link: null, linkLabel: '', canConnect: false, connect: null, hasFoot: false };
}
function gxKpiTarget(C, ctx, gid, kpiId) {
  if (typeof KPI !== 'undefined' && KPI && typeof KPI.openTarget === 'function') { KPI.openTarget(C, ctx, { type: 'stageGate', id: gid }, kpiId || null); return; }
  C.toast('The target editor is not available in this build.', 'info');
}
function gxLink(C, ctx, gid) {
  if (typeof KPI !== 'undefined' && KPI && typeof KPI.openLink === 'function') { KPI.openLink(C, ctx, { type: 'stageGate', id: gid }); return; }
  C.toast('Linking a KPI is not available in this build.', 'info');
}
function gxConnect(C, ctx, gid) {
  if (typeof KPI !== 'undefined' && KPI && typeof KPI.openConnect === 'function') { KPI.openConnect(C, ctx, { host: { type: 'stageGate', id: gid } }); return; }
  C.toast('Connect data is not available in this build.', 'info');
}
/* the gate's KPIs as today's tables list them: own objective, hosted on this gate */
function gxGateKpis(C, ctx, g) {
  return gxPool(C, ctx).filter((k) => k.objectiveId === g.objectiveId && k.hostType === 'stageGate' && k.hostId === g.id);
}
function gxTargetText(dir, t, unit, isBin) {
  if (isBin) return 'Pass';
  if (t == null) return 'No target yet';
  if (typeof t === 'object') return F.n(t.lo) + ' to ' + F.u(t.hi, unit);
  return (dir === 'down' ? 'At most ' : dir === 'up' ? 'At least ' : '') + F.u(t, unit);
}
/* KPI rows of the completion sheet (today's gateKpiRows): name, Partial n/N, target, current coloured by the raw score */
function gxKpiRows(C, ctx, g) {
  const AK = gxPool(C, ctx), EM = ctx.em;
  return gxGateKpis(C, ctx, g).map((k) => {
    const defn = RD.definerOf(k, AK) || k;
    const unit = RD.kpiUnit(k, AK) || '';
    const p = RD.kpiScoreParts(k, AK, EM);
    const cv = RD.effValue(k, AK, EM);
    const isBin = defn.targetType === 'binary', isStat = defn.targetType === 'statistical';
    const tone = F.band(p.raw);
    let cur = 'No reading';
    if (cv != null) cur = isBin ? (Number(cv) >= 1 ? 'Met' : 'Not met') : F.u(isStat ? F.stat(cv) : cv, unit);
    return {
      name: RD.kpiName(k, AK) || 'Unnamed KPI',
      partial: !!p.partial, partialText: p.partial ? 'Partial, ' + p.n + ' of ' + p.expected : '',
      target: gxTargetText(RD.kpiDirection(k, AK), RD.effTarget(k, AK), unit, isBin),
      cur: cur, curCls: 'st ' + F.tone(cv == null ? 'none' : tone)
    };
  });
}
/* transitive successors through explicit predecessor links (fixed: today only blocks 2-cycles) */
function gxSuccessors(doc, gid) {
  const out = {}, stack = [gid];
  const edges = (doc && doc.stageGateEdges) || [];
  while (stack.length) {
    const x = stack.pop();
    edges.forEach((e) => { if (e && e.fromGate === x && !out[e.toGate]) { out[e.toGate] = 1; stack.push(e.toGate); } });
  }
  return out;
}
/* delete gates and everything that hangs off them. Today's workstream delete left predecessor links (it
   filtered e.from/e.to, but links are fromGate/toGate) and readings; plan commit left readings; gate
   delete left links and FMEA gate associations. fixed: all four go. Returns the counts. */
function gxRemoveGates(doc, ids) {
  const out = { gates: 0, kpis: 0, reads: 0, links: 0, risks: 0 };
  if (!ids || !ids.length) return out;
  const idset = {}; ids.forEach((i) => { idset[i] = 1; });
  const kids = {};
  doc.kpis = (doc.kpis || []).filter((k) => { if (k && k.hostType === 'stageGate' && idset[k.hostId]) { kids[k.id] = 1; out.kpis++; return false; } return true; });
  const r0 = (doc.kpiUpdates || []).length;
  doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => !(u && kids[u.kpiId]));
  out.reads = r0 - doc.kpiUpdates.length;
  const e0 = (doc.stageGateEdges || []).length;
  doc.stageGateEdges = (doc.stageGateEdges || []).filter((e) => !(e && (idset[e.fromGate] || idset[e.toGate])));
  out.links = e0 - doc.stageGateEdges.length;
  (doc.risks || []).forEach((r) => { if (r && r.gateId && idset[r.gateId]) { r.gateId = null; out.risks++; } });
  const g0 = (doc.stageGates || []).length;
  doc.stageGates = (doc.stageGates || []).filter((g) => !(g && idset[g.id]));
  out.gates = g0 - doc.stageGates.length;
  return out;
}
/* New ids: RD.allocId over every id the objective's history still refers to (live gates, plan-version
   snapshots, legacy catch-up entries), so a gate deleted in a revision never hands its id to a new one and
   plan history keeps reading "removed" and "added" rather than "renamed". */
function gxNewGateId(doc, objId, extra) {
  const ids = ((doc && doc.stageGates) || []).map((g) => g.id);
  ((doc && doc.planVersions) || []).forEach((v) => (((v && v.snapshot && v.snapshot.gates) || [])).forEach((g) => { if (g && g.id) ids.push(g.id); }));
  ((doc && doc.catchupPlans) || []).forEach((p) => (((p && p.gates) || [])).forEach((e) => { if (e && e.gateId) ids.push(e.gateId); }));
  return RD.allocId('stageGate', objId, ids.concat(extra || []));
}
/* the same for workstreams (November 24): plan history lists them, so a removed one never hands its id on */
function gxNewSetId(doc, objId, extra) {
  const ids = ((doc && doc.stageGateSets) || []).map((s) => s.id);
  ((doc && doc.planVersions) || []).forEach((v) => (((v && v.snapshot && v.snapshot.sets) || [])).forEach((s) => { if (s && s.id) ids.push(s.id); }));
  return RD.allocId('stageGateSet', objId, ids.concat(extra || []));
}
function gxNewKpiId(doc, objId) {
  const ids = ((doc && doc.kpis) || []).map((k) => k.id);
  ((doc && doc.planVersions) || []).forEach((v) => (((v && v.snapshot && v.snapshot.gates) || [])).forEach((g) => (((g && g.kpis) || [])).forEach((k) => { if (k && k.kpiId) ids.push(k.kpiId); })));
  return RD.allocId('kpi', objId, ids);
}
/* what deleting these gates takes with it, for the confirm text (quiet: only what there is, '' for nothing) */
/* December 8: Product spec's KPIs that read one of these gates' targets (mods/ssrc), as a sentence, or '' */
function gxReadersText(C, doc, ids) {
  const idset = new Set(ids);
  const ks = (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && idset.has(k.hostId)).map((k) => k.id);
  const r = typeof C.srcReadersText === 'function' ? C.srcReadersText(ks) : { text: '', n: 0 };
  const whose = ids.length === 1 ? 'its' : 'their';
  return r.n ? r.text + (r.n === 1 ? ' reads' : ' read') + ' its value from ' + (ks.length === 1 ? whose + ' target' : 'one of ' + whose + ' targets') + ' and will stop. ' : '';
}
/* KPIs that inherit from these gates' targets report to the next KPI up, or keep what they show (December 21, no
   fork: the tab's Delete gate and Delete workstream and Revise plan, as Revise OKR does). The pool is the page's KPIs
   as they stood before the change. */
function gxPool(C, ctx) { return typeof KPI !== 'undefined' && KPI && typeof KPI.pool === 'function' ? KPI.pool(C, ctx) : []; }
function gxDetach(doc, pool, gateIds) {
  if (typeof KPI === 'undefined' || !KPI || typeof KPI.detach !== 'function') return;
  const ids = {}; gateIds.forEach((i) => { ids[i] = 1; });
  const gone = (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && ids[k.hostId]).map((k) => k.id);
  if (gone.length) KPI.detach(doc, pool, gone);
}
function gxLoss(doc, ids) {
  const idset = {}; ids.forEach((i) => { idset[i] = 1; });
  const ks = (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && idset[k.hostId]);
  const kid = {}; ks.forEach((k) => { kid[k.id] = 1; });
  const nr = (doc.kpiUpdates || []).filter((u) => u && kid[u.kpiId]).length;
  const nl = (doc.stageGateEdges || []).filter((e) => e && (idset[e.fromGate] || idset[e.toGate])).length;
  const nf = (doc.risks || []).filter((r) => r && r.gateId && idset[r.gateId]).length;
  return [[ks.length, 'target'], [nr, 'reading'], [nl, 'predecessor link'], [nf, 'FMEA gate link']];
}
function gxLossText(doc, ids, quiet) { return F.list(gxLoss(doc, ids).filter((x, i) => x[0] || (!i && !quiet)).map((x) => F.plural(x[0], x[1]))); }

/* ---------------------------------------------------------------- auto-pass
   Today a gate with no passed date whose discounted readiness is exactly 100 is passed on every render
   (L3507). That also re-passed a gate the moment someone un-completed it (§24). Calm passes a gate when its
   readiness REACHES 100: after every data change (any module's C.mutate) the module compares each gate
   before and after, and on load every gate at 100 passes (seed_gates). fixed: un-complete now sticks. */
function gxDocKeys(D) {
  /* the documents this app edits: Execution's, Sales', or both for My Projects (apps/mine) */
  const pre = APP === 'sales' ? ['BIZ-'] : APP === 'mine' ? ['EXEC-', 'BIZ-'] : ['EXEC-'];
  return Object.keys((D && D.docs) || {}).filter((k) => pre.some((p) => k.indexOf(p) === 0));
}
/* a division's document with the portfolio and the specification documents (an inherited target from Product spec
   counts, December 8; kit/core.js engineMap) */
function gxEmOf(D, key) { const m = {}; m[String(key).replace(/^[A-Z]+-/, '')] = D.docs[key]; return RD.withPortfolio(D.portfolio, Object.assign(m, D.spec || {})); }
function gxAtTargetMap(D, keys) {
  const m = {};
  keys.forEach((key) => {
    const doc = D.docs[key];
    if (!doc || !(doc.stageGates || []).length) return;
    const em = gxEmOf(D, key);
    doc.stageGates.forEach((g) => { if (g && g.id) { let at = false; try { at = RD.gateAtTarget(g.id, em); } catch (e) { at = false; } m[key + '|' + g.id] = at; } });
  });
  return m;
}
/* what passed a gate that reads the Analysis Portal (December 23): " by LR-SSC-09", " by 3 samples" */
function gxBy(g) { const l = Array.isArray(g.passedBy) && g.completionMethod === 'auto' ? g.passedBy : []; return !l.length ? '' : ' by ' + (l.length === 1 ? String(l[0]).replace(/^\d{6}[_-]/, '') : l.length + ' samples'); }
function gxAutoPass(D, keys, before) {
  const after = gxAtTargetMap(D, keys), passed = [];
  keys.forEach((key) => {
    const doc = D.docs[key];
    if (!doc) return;
    (doc.stageGates || []).forEach((g) => {
      const k = key + '|' + g.id;
      if (g && RD.objectiveEndState(doc.objectiveState, g.objectiveId)) return;   // a closed objective's gates stay as they are (December 21)
      if (g && g.actualDate == null && after[k] && !(before && before[k]) && !REPAIR.followsStep(g) && REPAIR.passes(g, gxEmOf(D, key), String(key).replace(/^[A-Z]+-/, ''), D.today)) passed.push({ key: key, g: g });
    });
  });
  return passed;
}
function gxHook(C) {
  if (!C || C.__gxHook || typeof C.mutate !== 'function') return;
  C.__gxHook = true;
  const orig = C.mutate;
  C.mutate = function (fn, opts) {
    if (opts && opts.asWas) return orig.call(C, fn, opts);   // Undo puts things back as they were: no gate passes from it (kit/undo.js)
    let before = null, keys = null;
    /* the engine memo for the two gate checks (December 9, claude/performance-audit.md): before the change the data is
       what the last drawing scored, under its stamp; after it D.version has moved on, so the memo starts fresh */
    try { memoOn(C.dataStamp()); keys = gxDocKeys(C.D); before = gxAtTargetMap(C.D, keys); } catch (e) { before = null; } finally { memoOff(); }
    const ok = orig.call(C, fn, opts);
    if (ok && before) {
      try {
        let passed;
        try { memoOn(C.dataStamp()); passed = gxAutoPass(C.D, keys, before); } finally { memoOff(); }
        if (passed.length) {
          C.D.version = (C.D.version || 0) + 1;   // a passed gate changes what pulled KPIs read (mods/pull)
          const one = passed[0];
          C.toast(passed.length === 1
            ? gxLabel(C.D.docs[one.key], one.g.id) + ' ' + (one.g.name || '') + ' passed: every target is met.'
            : F.plural(passed.length, 'gate') + ' passed: every target is met.', 'ok');
        }
      } catch (e) { try { console.error('[calm] gates auto-pass failed', e); } catch (x) { /* ignore */ } }
    }
    return ok;
  };
}

/* ------------------------------------------------------------------ actions */
/* plan lock (December 8, mods/plk): a plan edit on a locked objective is refused, with the way it changes instead */
function gxLockRefuse(C, ctx, objId) { return typeof PLK !== 'undefined' && PLK.refuse(C, objId || ctx.objId, 'gates'); }
function gxLocked(C, ctx) { return typeof PLK !== 'undefined' && PLK.locked(C, ctx); }
/* say: the message, or C.mutate's options (UNDO.gone) */
function gxMutDoc(C, ctx, fn, say) {
  const key = ctx.docKey;
  return C.mutate((D) => { const doc = D.docs[key]; if (!doc) return false; return fn(doc, D); }, !say ? {} : typeof say === 'string' ? { msg: say } : say);
}
/* the edit sheet's fields as stored now; the sheet shows these live until the person edits a field, and
   saving writes only the fields they changed (so a gate that auto-passes, or is un-completed from the
   stacked completion sheet, while the editor is open is not overwritten by stale values) */
const GX_FIELDS = ['name', 'intention', 'gid', 'setId', 'planned', 'actual', 'status'];
function gxLive(g) {
  return {
    name: g.name || '', intention: g.intention || '', gid: g.gate_id || '', setId: g.setId || '',
    planned: F.iso(g.plannedDate), actual: F.iso(g.actualDate),
    status: g.status || (g.actualDate != null ? 'hit' : 'pending')
  };
}
function gxShown(sh, g) {
  const d = sh.d || {}, o = (sh.data && sh.data.orig) || {}, live = g ? gxLive(g) : {};
  const out = {};
  GX_FIELDS.forEach((f) => { out[f] = (g && d[f] === o[f]) ? live[f] : (d[f] == null ? '' : d[f]); });
  return out;
}
function gxDirty(sh, f) { const d = sh.d || {}, o = (sh.data && sh.data.orig) || {}; return d[f] !== o[f]; }
function gxOpenEdit(C, ctx, gid) {
  const g = gxGate(ctx.doc, gid);
  if (!g) { C.toast('That gate no longer exists.', 'err'); return; }
  const live = gxLive(g);
  C.openSheet('gates.edit', { id: gid, orig: live }, Object.assign({ predFrom: '', predLag: '' }, live), (X, at) => gxOpenEdit(X, at(ctx.objId), gid));
}
function gxOpenAdd(C, ctx, setId) {
  if (!C.guard() || !ctx.objId) return;
  if (gxLockRefuse(C, ctx)) return;
  const sets = gxSetsOf(ctx.doc, ctx.objId);
  C.setState({ gates_pend: [] });
  C.openSheet('gates.edit', { add: true, objId: ctx.objId }, {
    name: '', intention: '', gid: '', setId: setId || (sets[0] ? sets[0].id : ''),
    planned: '', actual: '', status: 'pending'
  });
}
function gxDateOrErr(C, iso, label) {
  const s = gxTxt(iso);
  if (!s) return { ok: true, v: null };
  const v = F.fromIso(s);
  if (v == null) { C.sheetErr(label + ' needs a date like 2026-11-13.'); return { ok: false }; }
  return { ok: true, v: v };
}
/* Add / save the gate sheet. Add: today's saveSub for a new stage-gate (plus a name check, an order, and the
   "General" workstream created only when the gate is actually added, not when the editor opens). */
function gxSaveGate(C, ctx, thenLink) {
  const sh = C.sheetOf('gates');
  if (!sh || sh.kind !== 'gates.edit') return;
  const g0 = sh.data.add ? null : gxGate(ctx.doc, sh.data.id);
  if (!sh.data.add && !g0) { C.sheetErr('This gate was deleted in the meantime. Close this panel.'); return; }
  const d = sh.data.add ? (sh.d || {}) : Object.assign({}, sh.d, gxShown(sh, g0));
  const name = gxTxt(d.name);
  if (!name) { C.sheetErr('Give the gate a name.'); return; }
  const pd = gxDateOrErr(C, d.planned, 'Planned date'); if (!pd.ok) return;
  const ad = gxDateOrErr(C, d.actual, 'Passed date'); if (!ad.ok) return;
  const status = GX_STATUS.some((s) => s[0] === d.status) ? d.status : 'pending';
  /* plan lock: on a locked objective only its passed date and status save here; the rest goes through Revise plan */
  const lockedNow = typeof PLK !== 'undefined' && PLK.lockedObj(C, sh.data.add ? (sh.data.objId || ctx.objId) : g0.objectiveId);
  if (sh.data.add && gxLockRefuse(C, ctx, sh.data.objId || ctx.objId)) return;
  if (sh.data.add) {
    const objId = sh.data.objId || ctx.objId;
    const pend = (C.state.gates_pend || []).slice();
    let newId = '';
    const ok = gxMutDoc(C, ctx, (doc) => {
      let sets = gxSetsOf(doc, objId);
      let setId = sets.some((s) => s.id === d.setId) ? d.setId : (sets[0] ? sets[0].id : '');
      if (!setId) {
        const set = { id: gxNewSetId(doc, objId), objectiveId: objId, name: 'General', order: 0, chained: true };
        (doc.stageGateSets = doc.stageGateSets || []).push(set);
        setId = set.id;
      }
      newId = gxNewGateId(doc, objId);
      (doc.stageGates = doc.stageGates || []).push({
        id: newId, objectiveId: objId, setId: setId, name: name,
        intention: gxTxt(d.intention) || null, gate_id: gxTxt(d.gid) || null,
        plannedDate: pd.v, actualDate: ad.v, status: status,
        order: gxGatesOf(doc, objId).length
      });
      doc.kpis = doc.kpis || [];
      pend.forEach((t) => {
        const kid = gxNewKpiId(doc, objId);
        doc.kpis.push(Object.assign({ id: kid, objectiveId: objId, hostType: 'stageGate', hostId: newId, groupId: null, isDefiner: true }, K.clone(t)));
      });
    }, 'Gate added.');
    if (!ok) return;
    C.setState({ gates_pend: [] });
    C.closeAllSheets();
    if (thenLink === true && newId) gxLink(C, ctx, newId);
    return;
  }
  const id = sh.data.id;
  const dirty = (f) => gxDirty(sh, f) && (!lockedNow || f === 'actual' || f === 'status');
  const ok = gxMutDoc(C, ctx, (doc) => {
    const g = gxGate(doc, id);
    if (!g) return false;
    const multi = gxSetsOf(doc, g.objectiveId).length > 1;
    if (dirty('name')) g.name = name;
    if (dirty('intention')) g.intention = gxTxt(d.intention) || null;
    if (dirty('gid')) g.gate_id = gxTxt(d.gid) || null;
    if (dirty('setId') && multi && gxSetsOf(doc, g.objectiveId).some((s) => s.id === d.setId)) g.setId = d.setId;
    if (dirty('planned')) g.plannedDate = pd.v;
    if (dirty('actual')) {
      if (ad.v == null && g.actualDate != null) { g.completionMethod = null; g.overrideJustification = null; RD.portal.unpass(g, doc, C.now()); }
      g.actualDate = ad.v;
    }
    if (dirty('status')) g.status = status;
  }, 'Gate saved.');
  if (ok) C.closeSheet();
  else if (!gxGate(ctx.doc, id)) C.closeSheet();
}
function gxDeleteGate(C, ctx, gid) {
  if (!C.guard()) return;
  const g = gxGate(ctx.doc, gid);
  if (!g) return;
  if (gxLockRefuse(C, ctx, g.objectiveId)) return;
  const took = UNDO.its(gxLoss(ctx.doc, [gid]));
  UNDO.ask(C, !took, {
    title: 'Delete this gate?',
    body: gxLabel(ctx.doc, gid) + ' ' + (g.name || '') + ' is deleted with its ' + gxLossText(ctx.doc, [gid], true) + '. ' + gxReadersText(C, ctx.doc, [gid]) +
      (gxInheritText(C, ctx, ctx.doc, [gid]) ? F.cap(gxInheritText(C, ctx, ctx.doc, [gid])) + '. ' : '') + UNDO.SAY,
    ok: 'Delete gate', danger: true,
    onOk: () => {
      const pool = gxPool(C, ctx);
      const ok = gxMutDoc(C, ctx, (doc) => { if (!gxGate(doc, gid)) return false; gxDetach(doc, pool, [gid]); gxRemoveGates(doc, [gid]); }, UNDO.gone(UNDO.q(g.name || gxLabel(ctx.doc, gid)), took, 'gate:' + gid));
      if (ok) {
        const top = C.sheet();
        if (top && top.kind.indexOf('gates.') === 0 && top.data && top.data.id === gid) C.closeAllSheets();
      }
    }
  });
}
/* Duplicate (today's sgDuplicate): the definition copies (name + " (copy)", intention, planned date, targets
   without readings); status, dates passed, readings and predecessor links do not.
   fixed: the original gate's editor no longer re-opens afterwards; the sheet closes. */
function gxDuplicate(C, ctx, gid, setId) {
  const g0 = gxGate(ctx.doc, gid);
  if (!g0) return;
  if (gxLockRefuse(C, ctx, g0.objectiveId)) return;
  const sets = gxSetsOf(ctx.doc, g0.objectiveId);
  const target = sets.find((s) => s.id === setId);
  const into = setId && setId !== g0.setId && target ? ' into ' + (target.name || 'the other workstream') : '';
  const ok = gxMutDoc(C, ctx, (doc) => {
    const g = gxGate(doc, gid);
    if (!g) return false;
    const objId = g.objectiveId;
    const ss = gxSetsOf(doc, objId);
    const id = gxNewGateId(doc, objId);
    const copy = {
      id: id, objectiveId: objId, setId: (ss.some((s) => s.id === setId) ? setId : g.setId) || (ss[0] ? ss[0].id : null),
      name: (g.name || '') + ' (copy)', intention: g.intention || '',
      plannedDate: g.plannedDate == null ? null : g.plannedDate,
      actualDate: null, status: 'pending',
      order: gxGatesOf(doc, objId).length
    };
    doc.stageGates.push(copy);
    doc.kpis = doc.kpis || [];
    doc.kpis.filter((k) => k.hostType === 'stageGate' && k.hostId === gid).forEach((k) => {
      const kid = gxNewKpiId(doc, objId);
      const nk = Object.assign({}, K.clone(k), { id: kid, hostId: id });
      delete nk.current;
      if (nk.follow) { nk.wasFollow = nk.follow; delete nk.follow; }   // unmeasured, so the copy doesn't pass on the samples that passed this one: set under Samples (mods/port)
      doc.kpis.push(nk);
    });
  }, 'Gate duplicated' + into + '.');
  if (ok) C.closeAllSheets();
}
function gxStartDuplicate(C, ctx, gid) {
  if (!C.guard()) return;
  const g = gxGate(ctx.doc, gid);
  if (!g) return;
  if (gxLockRefuse(C, ctx, g.objectiveId)) return;
  if (gxSetsOf(ctx.doc, g.objectiveId).length < 2) { gxDuplicate(C, ctx, gid, g.setId); return; }
  C.openSheet('gates.dup', { id: gid }, { to: g.setId || '' });
}
/* given: that it passed while this was open, on someone else's word or by a reading (kit/safe.js) */
function gxOpenMark(C, ctx, gid) {
  if (!C.guard()) return;
  const g = gxGate(ctx.doc, gid);
  if (!g) return;
  C.openSheet('gates.done', { id: gid }, { date: F.iso(ctx.today), just: '', given: g.actualDate != null ? 'completed ' + F.dayAuto(g.actualDate, ctx.today) + (g.completionMethod === 'auto' ? ' by its KPIs' : '') : '' }, (X, at) => gxOpenMark(X, at(ctx.objId), gid));
}
function gxOpenCompletion(C, ctx, gid, stacked) {
  const g = gxGate(ctx.doc, gid);
  if (!g) return;
  C[stacked ? 'pushSheet' : 'openSheet']('gates.comp', { id: gid }, { date: F.iso(g.actualDate), just: g.overrideJustification || '' }, (X, at) => gxOpenCompletion(X, at(ctx.objId), gid, stacked));
}
function gxOpenWs(C, ctx, setId) {
  if (!C.guard() || !ctx.objId) return;
  if (gxLockRefuse(C, ctx)) return;
  const s = setId ? (ctx.doc.stageGateSets || []).find((x) => x.id === setId) : null;
  C.openSheet('gates.ws', { id: s ? s.id : '' }, { name: s ? (s.name || '') : '', chained: s ? s.chained !== false : true }, s ? (X, at) => gxOpenWs(X, at(ctx.objId), s.id) : null);
}
function gxWsQ(set) { return UNDO.q(set.name || 'Unnamed workstream'); }
function gxDelWs(C, ctx, setId, stacked) {
  if (!C.guard()) return;
  const doc = ctx.doc;
  const set = (doc.stageGateSets || []).find((s) => s.id === setId);
  if (!set) return;
  if (gxLockRefuse(C, ctx, set.objectiveId)) return;
  const gates = gxGatesOf(doc, set.objectiveId).filter((g) => g.setId === setId);
  const others = gxSetsOf(doc, set.objectiveId).filter((s) => s.id !== setId);
  if (!gates.length) {
    const ok = gxMutDoc(C, ctx, (d) => { d.stageGateSets = (d.stageGateSets || []).filter((s) => s.id !== setId); }, UNDO.gone(gxWsQ(set), '', 'ws:' + setId));
    if (ok) C.closeAllSheets();
    return;
  }
  C[stacked ? 'pushSheet' : 'openSheet']('gates.wsdel', { id: setId }, { choice: others.length ? 'move' : 'keep', to: others.length ? others[0].id : '' });
}
function gxApplyWsDel(C, ctx) {
  const sh = C.sheetOf('gates');
  if (!sh || sh.kind !== 'gates.wsdel') return;
  const setId = sh.data.id, d = sh.d || {};
  const doc = ctx.doc;
  const set = (doc.stageGateSets || []).find((s) => s.id === setId);
  if (!set) { C.closeAllSheets(); return; }
  if (gxLockRefuse(C, ctx, set.objectiveId)) return;
  const ids = gxGatesOf(doc, set.objectiveId).filter((g) => g.setId === setId).map((g) => g.id);
  const others = gxSetsOf(doc, set.objectiveId).filter((s) => s.id !== setId);
  const choice = d.choice || (others.length ? 'move' : 'keep');
  if (choice === 'keep') { C.closeAllSheets(); return; }
  if (choice === 'move') {
    const to = others.some((s) => s.id === d.to) ? d.to : (others[0] ? others[0].id : '');
    if (!to) { C.sheetErr('Nowhere to move the gates to.'); return; }
    const ok = gxMutDoc(C, ctx, (dd) => {
      gxGatesOf(dd, set.objectiveId).forEach((g) => { if (g.setId === setId) g.setId = to; });
      dd.stageGateSets = (dd.stageGateSets || []).filter((s) => s.id !== setId);
    }, Object.assign(UNDO.gone(gxWsQ(set), UNDO.its([[ids.length, 'stage-gate']]), 'ws:' + setId), { msg: gxWsQ(set) + ' deleted.' + (ids.length ? ' ' + F.cap(UNDO.its([[ids.length, 'stage-gate']])) + (ids.length === 1 ? ' is' : ' are') + ' in ' + gxWsQ(others.find((s) => s.id === to)) + ' now.' : '') }));
    if (ok) C.closeAllSheets();
    return;
  }
  const pool = gxPool(C, ctx), took = UNDO.its([[ids.length, 'stage-gate']].concat(gxLoss(doc, ids)));
  const ok = gxMutDoc(C, ctx, (dd) => {
    gxDetach(dd, pool, ids);
    gxRemoveGates(dd, ids);
    dd.stageGateSets = (dd.stageGateSets || []).filter((s) => s.id !== setId);
  }, UNDO.gone(gxWsQ(set), took, 'ws:' + setId));
  if (ok) C.closeAllSheets();
}
function gxMoveWs(C, ctx, setId, toId, delta) {
  const objId = ctx.objId;
  if (gxLockRefuse(C, ctx)) return false;
  return gxMutDoc(C, ctx, (doc) => {
    const list = gxSetsOf(doc, objId);
    const from = list.findIndex((s) => s.id === setId);
    let to = toId ? list.findIndex((s) => s.id === toId) : from + (delta || 0);
    if (from < 0 || to < 0 || to >= list.length || from === to) return false;
    const moved = list.splice(from, 1)[0];
    list.splice(to, 0, moved);
    list.forEach((s, i) => { s.order = i; });
  }, 'Workstreams reordered.');
}
function gxRename(C, ctx) {
  const r = C.state.gates_ren;
  if (!r) return;
  const name = gxTxt(r.v);
  if (!name) { C.setState({ gates_ren: Object.assign({}, r, { err: 'Give the workstream a name.' }) }); return; }
  const set = (ctx.doc.stageGateSets || []).find((s) => s.id === r.setId);
  C.setState({ gates_ren: null });
  if (!set || set.name === name) return;
  if (gxLockRefuse(C, ctx, set.objectiveId)) return;
  gxMutDoc(C, ctx, (doc) => { const s = (doc.stageGateSets || []).find((x) => x.id === r.setId); if (!s) return false; s.name = name; }, 'Workstream renamed.');
}
function gxToggleChain(C, ctx, setId) {
  const set = (ctx.doc.stageGateSets || []).find((s) => s.id === setId);
  if (!set) return;
  if (gxLockRefuse(C, ctx, set.objectiveId)) return;
  const next = set.chained === false;
  gxMutDoc(C, ctx, (doc) => { const s = (doc.stageGateSets || []).find((x) => x.id === setId); if (!s) return false; s.chained = next; },
    next ? 'Workstream chained: a gate finishing late pushes the next one.' : 'Workstream set to independent: its gates keep their own dates.');
}

/* ---- plan revision (Execution): today's rpOpen / rpRender / rpCommit, held in gates_rp until Commit ---- */
/* the number the revision commits as: after the Locked version still to be written, when there is one (December 21:
   the draft said v3 and committed v4 on a time lock) */
function gxNextV(C, doc, objId) {
  const vs = RD.planVersionsOf(doc, objId);
  const lockObj = typeof PLK !== 'undefined' ? PLK.obj(C, objId) : null;
  const st = lockObj ? PLK.state(C, lockObj, C.D.today) : null;
  const base0 = !!(st && st.locked) && !PLK.recorded(vs, st);
  return vs.length ? RD.nextPlanVersionNumber(doc, objId) + (base0 ? 1 : 0) : 2;
}
/* KPIs that inherit from these gates' targets, or borrow their samples: when the gates go they keep what they show */
function gxInheritText(C, ctx, doc, gateIds) {
  if (typeof KPI === 'undefined' || !KPI || typeof KPI.pool !== 'function') return '';
  const ids = {}; gateIds.forEach((i) => { ids[i] = 1; });
  const mine = (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && ids[k.hostId]);
  if (!mine.length) return '';
  const set = {}, grp = {};
  mine.forEach((k) => { set[k.id] = 1; if (k.groupId && k.isDefiner) grp[k.groupId] = 1; });
  const kids = KPI.pool(C, ctx).filter((k) => k && !set[k.id] && ((k.linkParent != null && set[k.linkParent]) || (k.readsFrom && set[k.readsFrom]) || (k.groupId && !k.isDefiner && grp[k.groupId])));
  if (!kids.length) return '';
  return kids.length === 1 ? '1 KPI that inherits from its targets keeps what it shows' : kids.length + ' KPIs that inherit from its targets keep what they show';
}
function gxPredsOf(doc, gateId) {
  return ((doc && doc.stageGateEdges) || []).filter((e) => e && e.toGate === gateId)
    .map((e) => ({ from: e.fromGate, lag: Number(e.lagDays) || 0 })).sort((a, b) => String(a.from).localeCompare(String(b.from)));
}
/* Revise plan (December 21, R-1 to R-5): the draft holds every gate's targets (existing gates too), its predecessors,
   intention and gate id; nothing is saved until Commit, on locked and unlocked plans alike. Sales opens the same draft
   on a locked plan (R-3); its Build revised plan stays the quick re-date (gxOpenRecommit). */
function gxOpenRevise(C, ctx) {
  if (!C.guard()) return;
  if (!ctx || !ctx.objId) return;
  if (gxLocked(C, ctx) && !PLK.canRevise(C, ctx, PLK.ctxObj(C, ctx))) { C.toast('The plan is locked: only its owners, its division’s lead, the CTO and the CEO can revise it.', 'info'); return; }
  const doc = ctx.doc, objId = ctx.objId;
  const obj = ((ctx.P && ctx.P.objectives) || []).find((o) => o.id === objId), fin = obj && obj.plannedEnd != null ? obj.plannedEnd : null;
  const v = gxNextV(C, doc, objId);
  C.setState({ gates_rp: { objId: objId, docKey: ctx.docKey, sets: gxRpSets(doc, objId), gates: gxRpRows(doc, objId), finish: fin, finish0: fin, reason: '', v: v, seq: 0 } });
  C.openSheet('gates.revise', { objId: objId }, {});
}
/* a document's workstreams and gates as the draft holds them. The …0 fields are what the draft opened with: Commit writes
   only what it changed, so what someone else revised meanwhile stays (December 21) */
function gxRpSets(doc, objId) {
  /* workstreams too (November 24): renamed, added (isNew) or removed (del) in the draft; name0 is the name it opened with */
  return gxSetsOf(doc, objId).map((s) => ({ id: s.id, name: s.name || '', name0: s.name || '', isNew: false, del: false }));
}
function gxRpRows(doc, objId) {
  const hasK = typeof KPI !== 'undefined' && KPI && typeof KPI.draftItems === 'function';
  return gxGatesOf(doc, objId).slice().sort((a, b) => (a.order || 0) - (b.order || 0)).map((g, i) => {
    const preds = gxPredsOf(doc, g.id), ord = g.order == null ? i : g.order;
    return {
      id: g.id, setId: g.setId || null, ws0: g.setId || null, name: g.name || '', name0: g.name || '', planned: g.plannedDate == null ? null : g.plannedDate,
      planned0: g.plannedDate == null ? null : g.plannedDate, base: g.baselineDate == null ? null : g.baselineDate,
      passed: g.actualDate != null, order: ord, order0: ord, del: false, isNew: false,
      targets: hasK ? KPI.draftItems(doc, g.id) : [],
      intention: g.intention || '', intention0: g.intention || '', gid: g.gate_id || '', gid0: g.gate_id || '',
      preds: preds, preds0: JSON.stringify(preds)
    };
  });
}
/* Revise plan opened with changes a lock kept out (December 21): someone locked the plan while they were being made, so
   they weren't saved. steps: [{ was, mine }], the document before and after each. What changed goes into the draft, to be
   committed as a revision with its reason. True when it opened */
function gxReviseWith(C, ctx, steps) {
  gxOpenRevise(C, ctx);
  const rp0 = gxRp(C), objId = ctx && ctx.objId;
  if (!rp0 || rp0.objId !== objId) return false;
  const rp = K.clone(rp0), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), ids = {};
  const id = (x) => ids[x] || x;
  (steps || []).forEach((st) => {
    const sa = gxRpSets(st.was, objId), sz = gxRpSets(st.mine, objId), a = gxRpRows(st.was, objId), z = gxRpRows(st.mine, objId);
    sz.forEach((s) => {
      const o = sa.find((x) => x.id === s.id), live = rp.sets.find((x) => x.id === s.id);
      if (!o) { ids[s.id] = 'new-ws-' + (++rp.seq); rp.sets.push({ id: ids[s.id], name: s.name, name0: '', isNew: true, del: false }); } else if (live && o.name !== s.name) live.name = s.name;
    });
    sa.forEach((s) => { const live = rp.sets.find((x) => x.id === s.id); if (live && !sz.some((x) => x.id === s.id)) live.del = true; });
    z.filter((g) => !a.some((x) => x.id === g.id)).forEach((g) => { ids[g.id] = 'new-' + (++rp.seq); });
    z.forEach((g) => {
      const o = a.find((x) => x.id === g.id), live = rp.gates.find((x) => x.id === id(g.id));
      const fresh = (it) => Object.assign({}, it, { key: 'n:' + it.key, id: '', isNew: true, orig: null });
      if (!o) {
        rp.gates.push(Object.assign({}, g, { id: ids[g.id], setId: id(g.setId), ws0: null, name0: '', planned0: null, base: null, passed: false, isNew: true, intention0: '', gid0: '', preds0: '[]',
          preds: g.preds.map((p) => Object.assign({}, p, { from: id(p.from) })), targets: g.targets.map(fresh) }));
        return;
      }
      if (!live) return;
      ['name', 'planned', 'order', 'intention', 'gid'].forEach((f) => { if (!same(o[f], g[f])) live[f] = g[f]; });
      if (o.setId !== g.setId) live.setId = id(g.setId);
      if (!same(o.preds, g.preds)) live.preds = g.preds.map((p) => Object.assign({}, p, { from: id(p.from) }));
      g.targets.forEach((it) => {
        const was = o.targets.find((x) => x.id === it.id), now = live.targets.find((x) => x.id === it.id);
        if (!was) { live.targets.push(fresh(it)); return; }
        if (now && now.kind === it.kind) Object.keys(Object.assign({}, was.rec, it.rec)).forEach((f) => { if (same(was.rec[f], it.rec[f])) return; if (it.rec[f] === undefined) delete now.rec[f]; else now.rec[f] = it.rec[f]; });
      });
      o.targets.forEach((it) => { const now = live.targets.find((x) => x.id === it.id); if (now && !g.targets.some((x) => x.id === it.id)) now.del = true; });
    });
    a.forEach((g) => { const live = rp.gates.find((x) => x.id === g.id); if (live && !live.passed && !z.some((x) => x.id === g.id)) live.del = true; });
  });
  C.setState({ gates_rp: rp });
  return true;
}
function gxRp(C) { return C.state.gates_rp; }
function gxRpSet(C, patch) { const rp = gxRp(C); if (rp) C.setState({ gates_rp: Object.assign({}, rp, patch) }); }
function gxRpRow(C, rowId, patch) {
  const rp = gxRp(C);
  if (!rp) return;
  gxRpSet(C, { gates: rp.gates.map((g) => (g.id === rowId ? Object.assign({}, g, patch) : g)) });
}
/* the draft's removed workstreams: their gates go with them, stay put and take no gate in */
function gxRpOut(rp) { const m = {}; ((rp && rp.sets) || []).forEach((s) => { if (s.del) m[s.id] = 1; }); return m; }
function gxRpWs(C, setId, patch) {
  const rp = gxRp(C);
  if (!rp) return;
  gxRpSet(C, { sets: rp.sets.map((s) => (s.id === setId ? Object.assign({}, s, patch) : s)) });
}
function gxRpAddWs(C) {
  const rp = gxRp(C);
  if (!rp) return;
  const seq = (rp.seq || 0) + 1;
  gxRpSet(C, { seq: seq, sets: rp.sets.concat([{ id: 'new-ws-' + seq, name: '', name0: '', isNew: true, del: false }]) });
}
/* an existing workstream is marked (Undo keeps it); a new one is dropped outright, its new gates with it, and a
   gate moved into it goes back to the workstream it came from */
function gxRpDelWs(C, setId) {
  const rp = gxRp(C);
  const s = rp && rp.sets.find((x) => x.id === setId);
  if (!s || s.del) return;
  if (!s.isNew) { gxRpWs(C, setId, { del: true }); return; }
  let gs = rp.gates.filter((g) => !(g.isNew && g.setId === setId));
  gs.filter((g) => g.setId === setId).forEach((g) => { gs = gxRpPlace(gs, g.id, g.ws0); });
  gxRpSet(C, { sets: rp.sets.filter((x) => x.id !== setId), gates: gs });
}
/* today's rpWireDrag: the dragged row takes the target row's workstream and lands at its index */
function gxRpMove(C, fromId, toId) {
  const rp = gxRp(C);
  if (!rp || !fromId || !toId || fromId === toId) return;
  const gs = rp.gates.map((g) => Object.assign({}, g));
  const from = gs.findIndex((g) => g.id === fromId), to = gs.findIndex((g) => g.id === toId);
  if (from < 0 || to < 0) return;
  if (gxRpOut(rp)[gs[to].setId]) return;
  const moved = gs.splice(from, 1)[0];
  moved.setId = gs[to > from ? to - 1 : to].setId;
  gs.splice(to, 0, moved);
  gs.forEach((g, i) => { g.order = i; });
  gxRpSet(C, { gates: gs });
}
/* the row, last in the workstream: a copy of the list, its order renumbered */
function gxRpPlace(list, rowId, setId) {
  const gs = list.map((g) => Object.assign({}, g));
  const from = gs.findIndex((g) => g.id === rowId);
  if (from < 0) return gs;
  const moved = gs.splice(from, 1)[0];
  moved.setId = setId;
  let at = -1;
  gs.forEach((g, i) => { if (g.setId === setId) at = i; });
  gs.splice(at < 0 ? gs.length : at + 1, 0, moved);
  gs.forEach((g, i) => { g.order = i; });
  return gs;
}
/* dropping on a workstream (also an empty one) puts the row last in it */
function gxRpMoveToSet(C, fromId, setId) {
  const rp = gxRp(C);
  if (!rp || !fromId) return;
  if (!rp.gates.some((x) => x.id === fromId) || gxRpOut(rp)[setId]) return;
  gxRpSet(C, { gates: gxRpPlace(rp.gates, fromId, setId) });
}
/* keyboard alternative to dragging: move one place up or down in the plan, crossing into the next
   workstream at the edges (a removed one is skipped, its gates stay put) */
function gxRpStep(C, rowId, dir) {
  const rp = gxRp(C);
  if (!rp) return;
  const sets = rp.sets.filter((s) => !s.del);
  const order = [];
  sets.forEach((s) => rp.gates.forEach((g) => { if (g.setId === s.id) order.push(g); }));
  rp.gates.forEach((g) => { if (!rp.sets.some((s) => s.id === g.setId)) order.push(g); });
  const i = order.findIndex((g) => g.id === rowId);
  if (i < 0) return;
  const me = order[i];
  const setIdx = sets.findIndex((s) => s.id === me.setId);
  const nb = order[i + dir];
  const gs = rp.gates.map((g) => Object.assign({}, g));
  const mine = gs.find((g) => g.id === rowId);
  if (nb && nb.setId === me.setId) {
    const a = gs.findIndex((g) => g.id === rowId), b = gs.findIndex((g) => g.id === nb.id);
    const tmp = gs[a]; gs[a] = gs[b]; gs[b] = tmp;
  } else {
    const ns = sets[setIdx + dir];
    if (!ns) return;
    mine.setId = ns.id;
    const a = gs.findIndex((g) => g.id === rowId);
    gs.splice(a, 1);
    if (dir > 0) { const first = gs.findIndex((g) => g.setId === ns.id); gs.splice(first < 0 ? gs.length : first, 0, mine); }
    else { let last = -1; gs.forEach((g, j) => { if (g.setId === ns.id) last = j; }); gs.splice(last < 0 ? gs.length : last + 1, 0, mine); }
  }
  gs.forEach((g, j) => { g.order = j; });
  gxRpSet(C, { gates: gs });
}
function gxRpAdd(C, setId) {
  const rp = gxRp(C);
  if (!rp) return;
  const seq = (rp.seq || 0) + 1;
  const mx = rp.gates.length ? Math.max.apply(null, rp.gates.map((g) => g.order || 0)) : 0;
  gxRpSet(C, { seq: seq, gates: rp.gates.concat([{ id: 'new-' + seq, setId: setId, ws0: null, name: '', name0: '', planned: null, planned0: null, base: null, passed: false, order: mx + 1, del: false, isNew: true, targets: [],
    intention: '', intention0: '', gid: '', gid0: '', preds: [], preds0: '[]' }]) });
}
function gxRpDel(C, rowId) {
  const rp = gxRp(C);
  if (!rp) return;
  const g = rp.gates.find((x) => x.id === rowId);
  if (!g || g.passed) return;
  if (g.isNew) gxRpSet(C, { gates: rp.gates.filter((x) => x.id !== rowId) });
  else gxRpRow(C, rowId, { del: true });
}
/* the predecessor links as the draft has them: the live ones, each draft gate's own in place of its live ones, and
   none to or from a gate the draft removes */
function gxRpEdges(rp, doc) {
  const out = gxRpOut(rp), gone = {}, mine = {};
  rp.gates.forEach((g) => { mine[g.id] = 1; if (g.del || out[g.setId]) gone[g.id] = 1; });
  const edges = ((doc && doc.stageGateEdges) || []).filter((e) => e && !mine[e.toGate] && !gone[e.fromGate]);
  rp.gates.forEach((g) => { if (!gone[g.id]) (g.preds || []).forEach((p) => { if (!gone[p.from]) edges.push({ fromGate: p.from, toGate: g.id, lagDays: p.lag || 0 }); }); });
  return edges;
}
function gxSuccOf(edges, gid) {
  const out = {}, stack = [gid];
  while (stack.length) {
    const x = stack.pop();
    edges.forEach((e) => { if (e.fromGate === x && !out[e.toGate]) { out[e.toGate] = 1; stack.push(e.toGate); } });
  }
  return out;
}
/* a gate as the draft names it: this objective's from the draft, any other from its document */
function gxRpGateName(C, ctx, rp, doc, id) {
  const r = rp.gates.find((g) => g.id === id);
  if (r) return (r.isNew ? 'New gate' : gxLabel(doc, r.id)) + (gxTxt(r.name) ? ' ' + gxTxt(r.name) : '');
  const g = gxGate(doc, id);
  return g ? gxLabel(doc, g.id) + ' ' + (g.name || g.id) + (g.objectiveId !== rp.objId ? ' (' + gxObjName(ctx, g.objectiveId) + ')' : '') : 'A gate that no longer exists';
}
function gxRpPredsChanged(g) { return !g.isNew && JSON.stringify(g.preds || []) !== g.preds0; }
function gxRpMoves(g) { return !g.isNew && g.base != null && g.planned != null && g.planned !== g.planned0; }
/* what the draft changes on a kept gate, in words: "1 target changed, predecessors. Its commitment moves to Nov 27." */
function gxRpChanges(g) {
  if (g.isNew || g.del) return '';
  const out = [], tp = [], dp = [];
  if (typeof KPI !== 'undefined' && KPI && KPI.draftCounts) {
    const c = KPI.draftCounts(g.targets);
    if (c.changed) tp.push(c.changed + ' changed');
    if (c.added) tp.push(c.added + ' added');
    if (c.removed) tp.push(c.removed + ' to remove');
  }
  if (tp.length) out.push('Targets: ' + tp.join(', ') + '.');
  if (gxRpPredsChanged(g)) dp.push('predecessors');
  if (gxTxt(g.intention) !== gxTxt(g.intention0)) dp.push('intention');
  if (gxTxt(g.gid) !== gxTxt(g.gid0)) dp.push('gate ID');
  if (dp.length) out.push(F.cap(F.list(dp)) + ' changed.');
  if (gxRpMoves(g)) out.push('Its commitment moves with it to ' + F.dayY(g.planned) + '.');
  return out.join(' ');
}
function gxCommitRevise(C, ctx) {
  const rp = gxRp(C);
  if (!rp) return;
  const out = gxRpOut(rp);
  const gone = (g) => g.del || !!out[g.setId];
  if (rp.sets.some((s) => !s.del && !gxTxt(s.name))) { C.sheetErr('Every workstream needs a name before committing.'); return; }
  const bad = rp.gates.filter((g) => !gone(g) && (!gxTxt(g.name) || g.planned == null));
  if (bad.length) { C.sheetErr('Every gate needs a name and a date before committing.'); return; }
  const doc0 = C.D.docs[rp.docKey];
  if (!doc0) return;
  /* plan lock (December 8): a locked plan's revision says why, and the plan as it locked is recorded first */
  const lockObj = typeof PLK !== 'undefined' ? PLK.obj(C, rp.objId) : null;
  const lockSt = lockObj ? PLK.state(C, lockObj, C.D.today) : null, locked = !!(lockSt && lockSt.locked);
  if (locked && !gxTxt(rp.reason)) { C.sheetErr('The plan is locked: say why it changes. The reason is recorded with the revision.'); return; }
  if (locked && !PLK.canRevise(C, ctx, lockObj)) { C.sheetErr('Only its owners, its division’s lead, the CTO and the CEO can revise a locked plan.'); return; }
  const edges0 = gxRpEdges(rp, doc0);
  const loop = rp.gates.find((g) => !gone(g) && gxSuccOf(edges0, g.id)[g.id]);
  if (loop) { C.sheetErr('The predecessors make a loop through ' + (gxTxt(loop.name) || 'a gate') + '. Remove one of them before committing.'); return; }
  const vNext = gxNextV(C, doc0, rp.objId);
  /* the KPIs across the page as they stand, so KPIs that inherit from a removed target can keep what they show */
  const pool = typeof KPI !== 'undefined' && KPI && typeof KPI.pool === 'function' ? KPI.pool(C, ctx) : [];
  const hasK = typeof KPI !== 'undefined' && KPI && typeof KPI.applyDraft === 'function';
  const ok = C.mutate((D) => {
    const doc = D.docs[rp.docKey], P = D.portfolio, objId = rp.objId;
    if (!doc) return false;
    if (locked) PLK.ensureBaseline(D, doc, P, lockObj, lockSt);
    doc.planVersions = doc.planVersions || [];
    if (!RD.planVersionsOf(doc, objId).length) {
      doc.planVersions.push({ id: 'PV-' + objId + '-1', objectiveId: objId, v: 1, committedDay: D.today,
        reason: 'plan as first committed', snapshot: RD.capturePlanSnapshot(doc, P, objId) });
    }
    /* a removed workstream goes with every gate still in it (passed ones too: the history keeps them), one added
       on the tab since the draft opened included */
    const dropSets = rp.sets.filter((s) => s.del && !s.isNew).map((s) => s.id);
    const goneIds = rp.gates.filter((g) => gone(g) && !g.isNew).map((g) => g.id);
    gxGatesOf(doc, objId).forEach((g) => { if (out[g.setId] && !rp.gates.some((x) => x.id === g.id)) goneIds.push(g.id); });
    /* targets the revision removes: every target of a removed gate, and those the draft removes from a kept one. KPIs
       that inherit from them report to the next KPI up, or keep what they showed (no fork: as Revise OKR, December 21) */
    const goneSet = {}; goneIds.forEach((i) => { goneSet[i] = 1; });
    const dropK = [];
    rp.gates.forEach((g) => { if (!gone(g) && !g.isNew) (g.targets || []).forEach((it) => { if (it.del && it.id && it.kind !== 'order' && it.kind !== 'pull') dropK.push(it.id); }); });
    const goneK = (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && goneSet[k.hostId]).map((k) => k.id).concat(dropK);
    if (goneK.length && typeof KPI !== 'undefined' && KPI && typeof KPI.detach === 'function') KPI.detach(doc, pool, goneK);
    gxRemoveGates(doc, goneIds);
    if (dropK.length) {
      const dk = {}; dropK.forEach((i) => { dk[i] = 1; });
      doc.kpis = (doc.kpis || []).filter((k) => !(k && dk[k.id]));
      doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => !(u && dk[u.kpiId]));
    }
    doc.stageGateSets = (doc.stageGateSets || []).filter((s) => !(s && s.objectiveId === objId && dropSets.indexOf(s.id) >= 0));
    /* new workstreams get ids plan history has never used, after the others, chained as on the tab; a renamed
       one takes its new name (one renamed elsewhere meanwhile keeps that name unless the draft changed it) */
    const setIds = {};
    let ord = gxSetsOf(doc, objId).reduce((m, s) => Math.max(m, s.order || 0), -1);
    rp.sets.forEach((s) => {
      if (s.del) return;
      if (s.isNew) {
        setIds[s.id] = gxNewSetId(doc, objId, dropSets);
        doc.stageGateSets.push({ id: setIds[s.id], objectiveId: objId, name: gxTxt(s.name), order: ++ord, chained: true });
        return;
      }
      const rec = doc.stageGateSets.find((x) => x && x.id === s.id);
      if (rec && gxTxt(s.name) !== gxTxt(s.name0)) rec.name = gxTxt(s.name);
    });
    const taken = goneIds.slice();
    doc.kpis = doc.kpis || [];
    const realId = {};
    rp.gates.forEach((g) => {
      if (gone(g)) return;
      let rec = null;
      if (g.isNew) {
        const id = gxNewGateId(doc, objId, taken);                 /* fixed: today kept the temporary SGNEW-… id */
        taken.push(id);
        rec = { id: id, objectiveId: objId, setId: g.setId, name: '', intention: null, gate_id: null, plannedDate: null, actualDate: null, status: 'pending' };
        doc.stageGates.push(rec);
        realId[g.id] = id;
      } else rec = gxGate(doc, g.id);
      if (!rec) return;
      /* a committed gate's commitment moves with its date (R-4); the version records both */
      if (!g.isNew && rec.baselineDate != null && g.planned != null && g.planned !== g.planned0) rec.baselineDate = g.planned;
      if (g.isNew || g.setId !== g.ws0) rec.setId = setIds[g.setId] || g.setId;
      if (g.isNew || gxTxt(g.name) !== gxTxt(g.name0)) rec.name = gxTxt(g.name);
      if (g.isNew || g.planned !== g.planned0) rec.plannedDate = g.planned;
      if (g.isNew || g.order !== g.order0) rec.order = g.order;
      /* its intention and gate id (R-5), written only when the draft changed them */
      if (g.isNew || gxTxt(g.intention) !== gxTxt(g.intention0)) rec.intention = gxTxt(g.intention) || null;
      if (g.isNew || gxTxt(g.gid) !== gxTxt(g.gid0)) rec.gate_id = gxTxt(g.gid) || null;
    });
    const rid = (x) => realId[x] || x;
    const goneRow = {}; rp.gates.forEach((g) => { if (gone(g)) goneRow[g.id] = 1; });
    /* predecessors (R-5): a gate whose links the draft changed gets the draft's, a new gate's included */
    rp.gates.forEach((g) => {
      if (gone(g) || !(g.isNew ? (g.preds || []).length : gxRpPredsChanged(g))) return;
      const to = rid(g.id);
      doc.stageGateEdges = (doc.stageGateEdges || []).filter((e) => !(e && e.toGate === to));
      (g.preds || []).forEach((p) => {
        if (goneRow[p.from]) return;
        const from = rid(p.from);
        if (!gxGate(doc, from)) return;
        doc.stageGateEdges.push({ fromGate: from, toGate: to, lagDays: Math.max(0, Number(p.lag) || 0) });
      });
    });
    /* targets (R-1, R-2): each gate's draft, applied field by field */
    if (hasK) rp.gates.forEach((g) => { if (!gone(g)) KPI.applyDraft(doc, objId, rid(g.id), g.targets, pool, () => gxNewKpiId(doc, objId)); });
    else rp.gates.forEach((g) => {
      if (gone(g) || !g.isNew) return;
      (g.targets || []).forEach((t) => {
        const kid = gxNewKpiId(doc, objId);
        doc.kpis.push(Object.assign({ id: kid, objectiveId: objId, hostType: 'stageGate', hostId: rid(g.id), groupId: null, isDefiner: true }, K.clone(t.rec || t)));
      });
    });
    /* fixed: today the new committed finish only changed the in-memory portfolio and was never saved */
    const obj = ((P && P.objectives) || []).find((o) => o.id === objId);
    if (obj && rp.finish != null && rp.finish !== rp.finish0) obj.plannedEnd = rp.finish;
    const v = RD.nextPlanVersionNumber(doc, objId);
    const pv = { id: 'PV-' + objId + '-' + v, objectiveId: objId, v: v, committedDay: D.today,
      reason: gxTxt(rp.reason), snapshot: RD.capturePlanSnapshot(doc, P, objId) };
    if (typeof PLK !== 'undefined') pv.kind = 'gates';   // one Plan history with key results and the objective (mods/plk)
    /* who committed it (November 30, additive): the Usage page's work recorded counts it for them */
    if (D.me && D.me.email) pv.committedBy = D.me.email;
    doc.planVersions.push(pv);
  }, { msg: 'Revised plan committed as v' + vNext + '.' });   /* fixed: today the commit ended in a ReferenceError before this message */
  if (!ok) return;
  C.setState({ gates_rp: null });
  C.closeAllSheets();
}

/* ---- Sales: today's openCatchupModal / enactCatchup (the simple per-gate re-commit) ---- */
function gxOpenRecommit(C, ctx) {
  if (!C.guard() || !ctx.objId) return;
  const casc = gxCasc(C, ctx);
  const gates = gxSortDue(gxGatesOf(ctx.doc, ctx.objId).filter((g) => g.actualDate == null));
  if (!gates.length) { C.toast('No unfinished stage-gates to re-commit.', 'err'); return; }
  const dates = {};
  gates.forEach((g) => { const fc = casc.gateEffective[g.id]; dates[g.id] = F.iso(fc != null ? fc : g.plannedDate); });
  C.openSheet('gates.recommit', { objId: ctx.objId }, { dates: dates }, (X, at) => gxOpenRecommit(X, at(ctx.objId)));
}
function gxEnact(C, ctx) {
  const sh = C.sheetOf('gates');
  if (!sh || sh.kind !== 'gates.recommit') return;
  const objId = sh.data.objId;
  const ds = (sh.d && sh.d.dates) || {};
  const gates = gxGatesOf(ctx.doc, objId).filter((g) => g.actualDate == null);
  const map = {};
  let all = true;
  gates.forEach((g) => { const v = F.fromIso(ds[g.id] || ''); if (v == null) all = false; else map[g.id] = v; });
  if (!all) { C.sheetErr('Every gate needs a date.'); return; }
  const n = gates.length;
  /* plan lock (December 8): a locked plan's re-commit says why and is recorded in Plan history */
  const lockObj = typeof PLK !== 'undefined' ? PLK.obj(C, objId) : null;
  const lockSt = lockObj ? PLK.state(C, lockObj, C.D.today) : null, locked = !!(lockSt && lockSt.locked);
  const why = gxTxt((sh.d && sh.d.reason) || '');
  if (locked && !why) { C.sheetErr('The plan is locked: say why it changes. The reason is recorded with the revision.'); return; }
  if (locked && !PLK.canRevise(C, ctx, lockObj)) { C.sheetErr('Only its owners, its division’s lead, the CTO and the CEO can revise a locked plan.'); return; }
  const ok = gxMutDoc(C, ctx, (doc, D) => {
    if (locked) PLK.ensureBaseline(D, doc, D.portfolio, lockObj, lockSt);
    const prev = RD.activeCatchupPlan(doc.catchupPlans, objId);
    const prevOrig = {}, prevVer = {};
    if (prev) (prev.gates || []).forEach((e) => { prevOrig[e.gateId] = e.originalDate; prevVer[e.gateId] = e.version || 0; });
    const entries = [];
    gxGatesOf(doc, objId).filter((g) => g.actualDate == null).forEach((g) => {
      const nd = map[g.id];
      if (nd == null) return;
      const orig = (g.id in prevOrig) ? prevOrig[g.id] : g.plannedDate;
      entries.push({ gateId: g.id, originalDate: orig, newDate: nd, version: (prevVer[g.id] || 0) + 1 });
      if (g.baselineDate != null && nd !== g.plannedDate) g.baselineDate = nd;   // a re-commit is the gate's new commitment (R-4)
      g.plannedDate = nd;
    });
    doc.catchupPlans = (doc.catchupPlans || []).filter((p) => p.objectiveId !== objId);
    doc.catchupPlans.push({ id: 'catchup:' + objId, objectiveId: objId, enactedDay: D.today, gates: entries });
    if (locked) { const me = C.viewer(); PLK.push(doc, D.portfolio, objId, 'gates', D.today, me ? me.email : '', why); }
  }, 'Plan revision enacted: ' + F.plural(n, 'gate') + ' re-committed.');
  if (ok) C.closeAllSheets();
}
function gxClearPlan(C, ctx) {
  if (!C.guard()) return;
  const objId = ctx.objId;
  C.ask({
    title: 'Clear the revised plan?',
    body: 'This discards the revised plan and its tracking for this objective. The re-committed dates stay on the gates, but the original-to-new tracking and the re-committed tags go. ' + UNDO.SAY,
    label: 'Type CLEAR to confirm', placeholder: 'CLEAR', ok: 'Clear plan',
    onOk: (v) => {
      if (gxTxt(v) !== 'CLEAR') return 'Type CLEAR to confirm.';
      gxMutDoc(C, ctx, (doc) => { doc.catchupPlans = (doc.catchupPlans || []).filter((p) => p.objectiveId !== objId); }, { msg: 'Revised plan cleared.', undo: { back: 'The revised plan is back.' } });
      return '';
    }
  });
}

/* ------------------------------------------------------- view: the tab */
/* Kanban is its own tab (mods/kb) since October 15. Today's per-objective Gates / Kanban switch
   (doc.gateMode) is no longer read or written; stored values stay in the documents untouched. */
function gxHasBoards(ctx) { return ((ctx.doc && ctx.doc.boards) || []).some((b) => b && b.objectiveId === ctx.objId); }
function gxGateRow(C, ctx, g, setGates, info) {
  /* plan lock (December 8): a locked plan's gates change through Revise plan; marking them passed, readings and
     Connect data stay open */
  const doc = ctx.doc, td = ctx.today, em = ctx.em, canAct = !ctx.ro, canEdit = canAct && !info.locked;
  const casc = info.casc, marks = info.marks, rev = info.rev;
  let st = RD.classifyGate(g, td);
  const cancelled = ctx.ended && g.actualDate == null;
  const went = cancelled && RD.isCopyId(g.id);   // the copy a closed objective keeps of a gate that went on with its new one (rdcore.js)
  if (cancelled) st = went ? 'went' : 'cancelled';
  const passed = st === 'passed' || st === 'passed-late';
  const sc = RD.stageGateScore(g.id, em);
  const smp = RD.hostSample('stageGate', g.id, em);
  const raw = smp.partial ? RD.stageGateScore(g.id, em, true) : null;
  const label = gxLabel(doc, g.id);
  const tone = F.band(sc);
  /* ring: green check when passed, readiness as a filled arc otherwise, red edge when overdue */
  let ring = '';
  if (passed) ring = 'background: ' + (st === 'passed-late' ? GX_VAR.warn : GX_VAR.ok) + '; border-color: ' + (st === 'passed-late' ? GX_VAR.warn : GX_VAR.ok);
  else if (sc != null && !cancelled) {
    const c = GX_VAR[tone] || GX_VAR.none, r = Math.round(sc);
    ring = 'border-color: ' + c + '; background: conic-gradient(' + c + ' 0 ' + r + '%, var(--surface) ' + r + '% 100%)';
  } else if (st === 'overdue') ring = 'border-color: ' + GX_VAR.bad;
  /* state word: the dates decide (core classifyGate). The stored Status is shown, not ignored:
     In progress replaces Pending on a gate still on time, Failed shows as a note. */
  let word = GX_STATE[st][0], stTone = GX_STATE[st][1], note = '', noteCls = 'small';
  if (!passed && !cancelled) {
    if (g.status === 'active') { if (st === 'pending') { word = 'In progress'; stTone = 'info'; } else { note = 'In progress'; noteCls = 'small tx-info'; } }
    if (g.status === 'missed') { note = 'Marked failed'; noteCls = 'small tx-bad'; }
  }
  /* bound to a customer order (mods/ord, November 9): says so; the agreement and shipped gates follow the order */
  const oi = g.orderId && typeof ORDERS !== 'undefined' ? ORDERS.gateInfo(C, g) : null;
  if (oi && !note) { note = oi.note; noteCls = 'small'; }
  /* schedule line: planned, forecast, and today's delta badges in words (gateForecastMeta) */
  const when = [];
  when.push({ text: g.plannedDate != null ? 'Planned ' + gxD(ctx, g.plannedDate) : 'No planned date', cls: '' });
  if (cancelled) {
    when.push({ text: went ? 'Goes on with the new objective' : 'Cancelled when the objective ended', cls: '' });
  } else if (g.actualDate != null) {
    const dd = g.plannedDate != null ? g.actualDate - g.plannedDate : 0;
    if (dd > 0) when.push({ text: 'Finished ' + gxDays(dd) + ' late', cls: 'tx-warn' });
    if (dd < 0) when.push({ text: 'Finished ' + gxDays(dd) + ' early', cls: 'tx-ok' });
    /* a revision committed after it took the delay in: it no longer pushes the gates after it (RD.cascade) */
    if (dd > 0 && rev && g.actualDate <= rev.day) when.push({ text: gxRevName(rev) + ' takes this into account', cls: '' });
  } else if (g.plannedDate != null && casc.gateEffective[g.id] != null) {
    const eff = casc.gateEffective[g.id], slip = eff - g.plannedDate;
    if (slip > 0) {
      when.push({ text: 'Forecast ' + gxD(ctx, eff), cls: 'tx-bad' });
      if (g.plannedDate < td) when.push({ text: gxDays(slip) + ' late', cls: 'tx-bad' });
      else {
        const earlier = (setGates || []).filter((x) => x.plannedDate != null && x.plannedDate < g.plannedDate).sort((a, b) => a.plannedDate - b.plannedDate);
        /* the gate pushing it: late, or overdue and open; one that passed late before a revision is in the plan */
        const drv = earlier.find((x) => (x.actualDate != null && x.plannedDate != null && x.actualDate > x.plannedDate && !(rev && x.actualDate <= rev.day)) || (x.actualDate == null && x.plannedDate != null && x.plannedDate < td));
        when.push({ text: 'Pushed ' + gxDays(slip) + (drv ? ' by ' + gxLabel(doc, drv.id) : ' by an upstream gate'), cls: 'tx-warn' });
      }
    } else {
      const acc = casc.gateAcceleration[g.id] || 0;
      if (acc > 0) {
        when.push({ text: 'Forecast ' + gxD(ctx, eff), cls: '' });
        when.push({ text: 'Could finish ' + gxD(ctx, casc.gateForecastEarliest[g.id]) + ', ' + gxDays(acc) + ' earlier', cls: 'tx-ok' });
      }
    }
  }
  const mk = gxMarkText(marks[g.id]);
  const cu = RD.catchupEntry(doc.catchupPlans, ctx.objId, g.id);
  const tks = gxGateKpis(C, ctx, g);
  const AK = gxPool(C, ctx);
  const met = tks.filter((k) => { const s2 = RD.kpiScoreResolved(k, AK, em); return s2 != null && s2 >= 100; }).length;
  const metText = met + ' of ' + tks.length + ' met' + (smp.partial ? ', ' + smp.partialCount + ' partial' : '');
  const open = !!(C.state.gates_open || {})[g.id];
  const menuId = 'gates.g.' + g.id;
  return {
    id: g.id, key: 'gate-' + g.id,
    cls: 'gates-step' + (passed ? ' done' : '') + (cancelled ? ' cnl' : '') + (C.state.gates_focus === g.id ? ' is-focus' : ''),
    /* opened from the Overview's review table: highlighted for a moment, and its name takes focus */
    focus: !!C.state.gates_focus && C.state.gates_focus === g.id,
    ring: ring, passed: passed,
    label: label, name: g.name || g.id,
    open: () => gxOpenEdit(C, ctx, g.id),
    hasMark: !!mk, vmark: mk ? mk.text : '', vmarkTitle: mk ? mk.title : '',
    committed: g.baselineDate != null, committedTitle: g.baselineDate != null ? 'Committed to ' + F.dayY(g.baselineDate) + '; not pushed by late upstream gates' : '',
    recommitted: !!cu,
    hasRecommit: !!cu, recommitText: cu ? 'Revision v' + (cu.version || 1) + ': ' + gxD(ctx, cu.originalDate) + ' to ' + gxD(ctx, cu.newDate) : '',
    hasIntent: !!gxTxt(g.intention), intent: gxTxt(g.intention),
    when: when,
    stCls: 'st ' + F.tone(stTone), stWord: word,
    hasPartialTag: !!smp.partial,
    hasNote: !!note, note: note, noteCls: noteCls,
    ready: sc == null ? '—' : F.score(sc) + '%',
    fillCls: 'fill ' + F.tone(tone), fillStyle: 'width: ' + (sc == null ? 0 : Math.round(K.clamp(sc, 0, 100))) + '%',
    hasHatch: raw != null && sc != null && raw > sc,
    hatchStyle: raw != null && sc != null ? 'left: ' + K.clamp(sc, 0, 100) + '%; width: ' + (K.clamp(raw, 0, 100) - K.clamp(sc, 0, 100)) + '%' : '',
    hasPartial: !!smp.partial,
    partialText: smp.partial ? 'Partial check-in: ' + Math.round(raw == null ? 0 : raw) + '% without discount, ' + smp.n + ' of ' + smp.expected + ' samples. Readiness reaches 100 only once all ' + smp.expected + ' are in.' : '',
    canMark: canAct && !passed && !cancelled && !(oi && oi.follows),
    markLabel: 'Mark ' + label + ' complete',
    markComplete: () => gxOpenMark(C, ctx, g.id),
    isPassed: passed && !cancelled,
    passedText: g.actualDate != null ? 'Passed ' + gxD(ctx, g.actualDate) + gxBy(g) : '',
    passedCls: st === 'passed-late' ? 'tx-warn' : 'tx-ok',
    completion: () => gxOpenCompletion(C, ctx, g.id),
    hasTargets: tks.length > 0, noTargets: !tks.length,
    metText: metText,
    isOpen: open && tks.length > 0, openStr: open ? 'true' : 'false',
    chevCls: open ? 'gates-chev on' : 'gates-chev',
    toggle: () => C.setState({ gates_open: Object.assign({}, C.state.gates_open, { [g.id]: !open }) }),
    kt: open && tks.length ? gxKT(C, ctx, g.id, { key: 'gate:' + g.id, planLocked: !!info.locked }) : null,
    canEdit: canEdit, hasMenu: canEdit || (APP === 'exec' && canAct),
    addTarget: () => gxKpiTarget(C, ctx, g.id, null),
    addLink: () => gxLink(C, ctx, g.id),
    connect: () => gxConnect(C, ctx, g.id),
    menuOpen: C.isMenu(menuId) ? 'true' : 'false', showMenu: C.isMenu(menuId),
    toggleMenu: () => C.toggleMenu(menuId),
    menuLabel: 'Actions for ' + label,
    activity: typeof ACT !== 'undefined' && ACT.sees(C, ctx.objId) ? () => ACT.open(C, ctx.objId, { id: g.id, name: '“' + (g.name || g.id) + '”', sub: 'Stage-gate' }) : null,
    dup: () => gxStartDuplicate(C, ctx, g.id),
    del: () => gxDeleteGate(C, ctx, g.id)
  };
}
function gxTabVM(C, ctx) {
  const locked = gxLocked(C, ctx), mayRevise = !ctx.ro && (!locked || PLK.canRevise(C, ctx, PLK.ctxObj(C, ctx)));
  const doc = ctx.doc, objId = ctx.objId, canEdit = !ctx.ro && !locked;
  const all = gxGatesOf(doc, objId);
  const info = { casc: gxCasc(C, ctx), marks: gxMarks(C, ctx), rev: RD.planRevision(doc, objId), locked: locked };
  const sets = gxSetsOf(doc, objId);
  const multi = sets.length > 1;
  const ren = C.state.gates_ren;
  const blocks = sets.map((s, si) => {
    const gs = gxSortDue(all.filter((g) => g.setId === s.id));
    const pct = RD.setScore(s.id, ctx.em, ctx.today);
    const passedN = gs.filter((g) => g.actualDate != null).length;
    const chained = s.chained !== false;
    const menuId = 'gates.ws.' + s.id;
    const renaming = !!(ren && ren.setId === s.id);
    const lift = C.state.gates_drag === s.id;
    const hot = C.state.gates_over === s.id && C.state.gates_drag && C.state.gates_drag !== s.id;
    return {
      id: s.id, key: 'ws-' + s.id,
      cls: 'gates-ws dz' + (hot ? ' hot' : '') + (lift ? ' lift' : ''),
      letter: 'Workstream ' + String.fromCharCode(65 + si),
      name: s.name || 'Unnamed workstream',
      canEdit: canEdit,
      chainLabel: chained ? 'Chained' : 'Independent',
      chained: chained,
      chainTitle: chained ? 'Chained: a gate finishing late pushes the next gate. Click to make the gates independent.' : 'Independent: gates keep their own planned dates. Click to chain them.',
      chainTitleRo: chained ? 'Chained: a gate finishing late pushes the next gate.' : 'Independent: gates keep their own planned dates.',
      toggleChain: () => gxToggleChain(C, ctx, s.id),
      pct: pct == null ? '—' : Math.round(pct) + '%',
      fillCls: 'fill ' + F.tone(F.band(pct)), fillStyle: 'width: ' + (pct == null ? 0 : Math.round(pct)) + '%',
      passedText: ((s.orderId || s.orderStepSet || s.orderShared) && typeof ORDERS !== 'undefined' && ORDERS.setInfo(C, s) ? ORDERS.setInfo(C, s) + ' · ' : '') + passedN + ' of ' + gs.length + ' passed',
      gates: gs.map((g) => gxGateRow(C, ctx, g, gs, info)),
      empty: !gs.length,
      emptyText: canEdit ? 'No gates in this workstream yet. Use Add gate to give it its first checkpoint.' : 'No gates in this workstream yet.',
      addGate: () => gxOpenAdd(C, ctx, s.id),
      addLabel: 'Add a gate to ' + (s.name || 'this workstream'),
      renaming: renaming, notRenaming: !renaming,
      renVal: renaming ? ren.v : '', renErr: renaming ? (ren.err || '') : '',
      startRen: () => { if (C.guard()) C.setState({ gates_ren: { setId: s.id, v: s.name || '', err: '' }, menu: '' }); },
      onRen: (e) => C.setState({ gates_ren: Object.assign({}, C.state.gates_ren || { setId: s.id }, { v: e && e.target ? e.target.value : '', err: '' }) }),
      onRenKey: (e) => { if (!e) return; if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); gxRename(C, ctx); } else if (e.key === 'Escape') C.setState({ gates_ren: null }); },
      onRenBlur: () => { const r = C.state.gates_ren; if (r && r.setId === s.id) { if (gxTxt(r.v)) gxRename(C, ctx); else C.setState({ gates_ren: null }); } },
      menuOpen: C.isMenu(menuId) ? 'true' : 'false', showMenu: C.isMenu(menuId),
      toggleMenu: () => C.toggleMenu(menuId),
      menuLabel: 'Actions for workstream ' + (s.name || String.fromCharCode(65 + si)),
      edit: () => gxOpenWs(C, ctx, s.id),
      del: () => gxDelWs(C, ctx, s.id, false),
      canUp: si > 0, canDown: si < sets.length - 1,
      up: () => { C.closeMenus(); gxMoveWs(C, ctx, s.id, null, -1); },
      down: () => { C.closeMenus(); gxMoveWs(C, ctx, s.id, null, 1); },
      canDrag: canEdit && multi,
      onDragStart: (e) => {
        C._gxDrag = s.id;
        try { if (e && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); } } catch (x) { /* some browsers refuse */ }
        C.setState({ gates_drag: s.id });
      },
      onDragEnd: () => { C._gxDrag = null; C.setState({ gates_drag: '', gates_over: '' }); },
      onOver: (e) => {
        if (!C._gxDrag || C._gxDrag === s.id) return;
        if (e && e.preventDefault) e.preventDefault();
        if (C.state.gates_over !== s.id) C.setState({ gates_over: s.id });
      },
      onLeave: () => { if (C.state.gates_over === s.id) C.setState({ gates_over: '' }); },
      onDrop: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const src = C._gxDrag;
        C._gxDrag = null;
        C.setState({ gates_over: '', gates_drag: '' });
        if (!src || src === s.id || !canEdit) return;
        gxMoveWs(C, ctx, src, s.id, 0);
      }
    };
  });
  const cu = RD.activeCatchupPlan(doc.catchupPlans, objId);
  let cuVM = null;
  if (cu) {
    const slip = info.casc.objectiveScheduleSlip ? info.casc.objectiveScheduleSlip[objId] : null;
    const n = (cu.gates || []).length;
    cuVM = {
      text: F.plural(n, 'gate') + ' re-committed. Enacted ' + gxD(ctx, cu.enactedDay) + (slip != null ? ', now ' + (slip > 0 ? gxDays(slip) + ' behind schedule' : 'on schedule') : '') + '.',
      canEdit: mayRevise,
      /* Sales (December 21): the banner's button reads Build revised plan, as the sheet it opens (slot-gates) */
      revise: () => (APP === 'sales' ? gxOpenRecommit(C, ctx) : gxOpenRevise(C, ctx)),
      clear: () => gxClearPlan(C, ctx)
    };
  }
  /* the panel head counts this objective's gates (the Kanban tab counts its board's tiles) */
  return {
    has: !!objId,
    count: all.length,
    canAdd: canEdit,
    /* Sales: a revised plan can be built whenever work is unfinished, not only past the 10-day alarm (October 20;
       Execution revises from Plan history); with a plan active, its banner's Revise does it */
    canRecommit: APP === 'sales' && mayRevise && !cu && !ctx.ended && all.some((g) => g.actualDate == null) && !locked,
    /* a locked plan (December 21, R-3): beside Plan history and Revise plan */
    canRecommitLk: APP === 'sales' && mayRevise && !cu && !ctx.ended && all.some((g) => g.actualDate == null) && locked,
    recommit: () => { if (C.guard()) gxOpenRecommit(C, ctx); },
    addGate: () => gxOpenAdd(C, ctx, ''),
    addWs: () => gxOpenWs(C, ctx, ''),
    cu: cuVM,
    sets: blocks,
    noSets: !sets.length
  };
}

/* ----------------------------------------------- view: plan history (Execution) */
function gxHistVM(C, ctx) {
  if (APP === 'sales' || !ctx.objId) return null;   /* under the gates, Execution only */
  const doc = ctx.doc, objId = ctx.objId;
  /* plan lock (December 8): once plans lock, one history for key results, stage-gates and the objective (mods/plk) */
  if (typeof PLK !== 'undefined' && PLK.inPlay(C, doc, objId)) {
    const hr = PLK.hist(C, ctx, objId), lk = gxLocked(C, ctx);
    return { has: hr.length > 0, none: !hr.length, count: F.plural(hr.length, 'version'), held: '', hasHeld: false,
      rows: hr.map((x, i) => Object.assign({}, x, { hasTag: true, tag: i === 0 ? x.tag + ', live' : x.tag, tagCls: i === 0 && x.tagCls === 'st t-none' ? 'st t-ok' : x.tagCls })),
      canRevise: !ctx.ro && (!lk || PLK.canRevise(C, ctx, PLK.ctxObj(C, ctx))), revise: () => gxOpenRevise(C, ctx) };
  }
  const vs = RD.planVersionsOf(doc, objId);
  const finishes = vs.map((r) => r.snapshot && r.snapshot.finishDay).filter((v) => v != null);
  const held = finishes.length > 1 && finishes.every((f) => f === finishes[0]);
  const rows = vs.slice().reverse().map((r, i) => {
    const sm = RD.planVersionSummary(doc, objId, r.v) || { counts: {} };
    const c = sm.counts || {};
    /* the per-gate details (December 21), as the locked history's chips: a target unlinked or changed on a moved gate
       counts as retargeted, and commitments, predecessors, intention and gate ID changes show */
    const j = vs.indexOf(r);
    const dc = typeof PLK !== 'undefined' && PLK && typeof PLK.detailChips === 'function'
      ? PLK.detailChips(j > 0 ? vs[j - 1].snapshot : null, r.snapshot, c.retargeted) : { nT: c.retargeted || 0, chips: [] };
    const chips = [];
    if (c.wsAdded) chips.push({ t: F.plural(c.wsAdded, 'workstream') + ' added', cls: 'tag gates-add' });
    if (c.wsRemoved) chips.push({ t: F.plural(c.wsRemoved, 'workstream') + ' removed', cls: 'tag gates-rem' });
    if (c.wsRenamed) chips.push({ t: F.plural(c.wsRenamed, 'workstream') + ' renamed', cls: 'tag' });
    if (c.added) chips.push({ t: F.plural(c.added, 'gate') + ' added', cls: 'tag gates-add' });
    if (c.removed) chips.push({ t: F.plural(c.removed, 'gate') + ' removed', cls: 'tag gates-rem' });
    if (c.moved) chips.push({ t: c.moved + ' moved', cls: 'tag' });
    if (dc.nT) chips.push({ t: dc.nT + ' retargeted', cls: 'tag' });
    if (c.renamed) chips.push({ t: c.renamed + ' renamed', cls: 'tag' });
    dc.chips.forEach((x) => chips.push(x));
    if (c.wsMoved) chips.push({ t: c.wsMoved + ' changed workstream', cls: 'tag' });
    if (sm.reordered) chips.push({ t: 'Reordered', cls: 'tag' });
    if (sm.finishChanged) chips.push({ t: 'Finish moved', cls: 'tag gates-rem' });
    return {
      key: 'pv-' + r.v, v: 'v' + r.v,
      tag: i === 0 ? 'Live' : (sm.first ? 'Original' : ''), hasTag: i === 0 || !!sm.first,
      tagCls: i === 0 ? 'st t-ok' : 'st t-none',
      reason: gxTxt(r.reason) || (sm.first ? 'plan as first committed' : 'revision'),
      date: r.committedDay != null ? 'Committed ' + F.dayY(r.committedDay) : '',
      chips: chips, hasChips: chips.length > 0,
      cmpLabel: sm.first ? 'View' : 'Compare to v' + (r.v - 1),
      cmp: () => C.openSheet('gates.cmp', { objId: objId, v: r.v }, {})
    };
  });
  return {
    has: vs.length > 0, none: !vs.length,
    count: F.plural(vs.length, 'version'),
    held: held ? 'Finish held at ' + F.dayY(finishes[0]) + ' throughout' : '', hasHeld: held,
    rows: rows,
    canRevise: !ctx.ro,
    revise: () => gxOpenRevise(C, ctx)
  };
}

/* -------------------------------------------------------- view: sheets */
function gxSheetEdit(C, ctx, sh) {
  const doc = ctx.doc, d = sh.d || {}, ro = !!ctx.ro;
  const isAdd = !!sh.data.add;
  const g = isAdd ? null : gxGate(doc, sh.data.id);
  if (!isAdd && !g) return { gone: true, ro: ro, pro: ro, canDelete: false, title: 'Gate deleted', sub: '', isAdd: false, isEditMode: false, statuses: [], sets: [], preds: [], predOpts: [], hist: [] };
  const objId = isAdd ? (sh.data.objId || ctx.objId) : g.objectiveId;
  /* plan lock (December 8): pro, its plan fields read-only (name, intention, id, workstream, planned date, targets,
     predecessors, commitment) */
  const plk = typeof PLK !== 'undefined' && PLK.lockedObj(C, objId), pro = ro || plk;
  const sets = gxSetsOf(doc, objId);
  const v = isAdd ? d : gxShown(sh, g);
  const set = sets.find((s) => s.id === (isAdd ? d.setId : g.setId));
  const si = set ? sets.indexOf(set) : -1;
  const base = {
    gone: false, ro: ro, pro: pro, canEdit: !pro, isAdd: isAdd, isEditMode: !isAdd, canDelete: false,
    plkNote: plk && !ro ? 'The plan is locked: its name, date, workstream, targets, predecessors, intention and gate ID change through ' + (typeof PLK !== 'undefined' && PLK.revWord ? PLK.revWord() : 'Revise plan') + '. Its passed date and status stay open.' : '',
    title: isAdd ? 'Add stage-gate' : (g.name || g.id),
    sub: isAdd ? (sets.length ? gxObjName(ctx, objId) : 'Goes into a new workstream, General') : gxLabel(doc, g.id) + (set ? ', Workstream ' + String.fromCharCode(65 + si) + ': ' + (set.name || 'unnamed') : ''),
    name: v.name || '', onName: C.bindDraft('name'),
    intention: v.intention || '', onIntention: C.bindDraft('intention'),
    gid: v.gid || '', onGid: C.bindDraft('gid'),
    multi: isAdd ? sets.length > 0 : sets.length > 1,     /* adding: always say where the gate goes; editing: today's 2+ rule */
    setId: v.setId || '', onSet: C.bindDraft('setId'),
    sets: sets.map((s, i) => ({ v: s.id, label: 'Workstream ' + String.fromCharCode(65 + i) + ': ' + (s.name || 'unnamed') })),
    planned: v.planned || '', onPlanned: C.bindDraft('planned'),
    actual: v.actual || '', onActual: C.bindDraft('actual'),
    statuses: GX_STATUS.map((s) => ({
      label: s[1], on: v.status === s[0] ? 'true' : 'false',
      pick: () => {
        if (ro) return;
        const patch = { status: s[0] };
        const top = C.sheetOf('gates');
        const gNow = isAdd ? null : gxGate(ctx.doc, sh.data.id);
        const shownActual = top ? (isAdd ? (top.d || {}).actual : gxShown(top, gNow).actual) : '';
        if (s[0] === 'hit' && !gxTxt(shownActual)) patch.actual = F.iso(ctx.today);    /* today: Passed fills an empty passed date */
        C.setDraft(patch);
      }
    })),
    statusHint: 'The state shown on the gate (passed, passed late, overdue) always comes from its dates. In progress and Failed are shown beside it.',
    save: () => gxSaveGate(C, ctx, false),
    saveLabel: isAdd ? 'Add gate' : 'Save gate',
    addLink: () => gxSaveGate(C, ctx, true)
  };
  if (isAdd) {
    /* today's pending gate targets: drafts held until the gate is added (KPI module's draft mode) */
    base.kt = gxKT(C, ctx, '__pending__', { key: 'gate:new', pending: (C.state.gates_pend || []).slice(), onPending: (l) => C.setState({ gates_pend: Array.isArray(l) ? l : [] }) });
    base.preds = []; base.predOpts = []; base.hist = [];
    return base;
  }
  /* edit: targets, readiness, scheduling */
  const em = ctx.em;
  const sc = RD.stageGateScore(g.id, em);
  const smp = RD.hostSample('stageGate', g.id, em);
  base.kt = gxKT(C, ctx, g.id, { key: 'gsheet:' + g.id, planLocked: plk });
  base.readyText = sc == null ? 'Readiness: no readings yet' : 'Readiness ' + F.score(sc) + '%' + (smp.partial ? ', partial: ' + smp.n + ' of ' + smp.expected + ' samples' : '');
  /* commit baseline / release (today's gateSchedRow) */
  const committed = g.baselineDate != null;
  const draftPlanned = gxTxt(v.planned) ? F.fromIso(v.planned) : null;
  const changed = draftPlanned !== (g.plannedDate == null ? null : g.plannedDate);
  base.committed = committed; base.notCommitted = !committed;
  base.committedText = committed ? 'Committed to ' + F.dayY(g.baselineDate) : '';
  base.commitOff = g.plannedDate == null || changed;
  base.commitTitle = g.plannedDate == null ? 'Set a planned date first' : changed ? 'Save the new planned date first' : 'Fix the planned date as the committed baseline';
  base.commitHint = committed
    ? 'A committed gate is not pushed by late upstream gates, and it counts as passed late if it passes after this date.'
    : (g.plannedDate == null ? 'Set and save a planned date first; committing fixes it as the baseline.' : changed ? 'Save the new planned date first; committing fixes the saved date as the baseline.' : 'Committing fixes the planned date as the baseline, so upstream slips no longer push this gate.');
  base.commit = () => {
    gxMutDoc(C, ctx, (dd) => { const x = gxGate(dd, g.id); if (!x || x.plannedDate == null) return false; x.baselineDate = x.plannedDate; x.locked = true; },
      'Gate committed to ' + F.dayY(g.plannedDate) + '.');
  };
  base.release = () => { gxMutDoc(C, ctx, (dd) => { const x = gxGate(dd, g.id); if (!x) return false; x.baselineDate = null; x.locked = false; }, 'Commitment released.'); };
  /* predecessors with lag */
  const edges = (doc.stageGateEdges || []).filter((e) => e && e.toGate === g.id);
  base.preds = edges.map((e) => {
    const pg = gxGate(doc, e.fromGate);
    return {
      key: 'pr-' + e.fromGate, label: pg ? gxLabel(doc, pg.id) : e.fromGate,
      name: pg ? (pg.name || pg.id) + (pg.objectiveId !== g.objectiveId ? ' (' + gxObjName(ctx, pg.objectiveId) + ')' : '') : 'A gate that no longer exists',
      lag: e.lagDays ? 'then ' + gxDays(e.lagDays) : 'no lag',
      rmLabel: 'Remove predecessor ' + (pg ? gxLabel(doc, pg.id) : e.fromGate),
      remove: () => gxMutDoc(C, ctx, (dd) => {
        const n0 = (dd.stageGateEdges || []).length;
        dd.stageGateEdges = (dd.stageGateEdges || []).filter((x) => !(x.fromGate === e.fromGate && x.toGate === g.id));
        if (dd.stageGateEdges.length === n0) return false;
      }, UNDO.gone('Predecessor ' + (pg ? gxLabel(doc, pg.id) : e.fromGate), '', 'gate:' + g.id, 'removed'))
    };
  });
  base.noPreds = !edges.length;
  const taken = {}; edges.forEach((e) => { taken[e.fromGate] = 1; });
  const succ = gxSuccessors(doc, g.id);
  const objOrder = {}; (ctx.allObjs || []).forEach((o, i) => { objOrder[o.id] = i; });
  const cand = gxSortDue((doc.stageGates || []).filter((x) => x && x.id !== g.id && !taken[x.id] && !succ[x.id] && !RD.isCopyId(x.id)))
    .sort((a, b) => (a.objectiveId === g.objectiveId ? -1 : 0) - (b.objectiveId === g.objectiveId ? -1 : 0) || ((objOrder[a.objectiveId] == null ? 1e6 : objOrder[a.objectiveId]) - (objOrder[b.objectiveId] == null ? 1e6 : objOrder[b.objectiveId])));
  base.predOpts = [{ v: '', label: 'Pick a gate' }].concat(cand.map((x) => ({ v: x.id, label: gxLabel(doc, x.id) + ' ' + (x.name || x.id) + (x.objectiveId !== g.objectiveId ? ' (' + gxObjName(ctx, x.objectiveId) + ')' : '') })));
  base.canAddPred = !pro && cand.length > 0;
  base.predFrom = d.predFrom || ''; base.onPredFrom = C.bindDraft('predFrom');
  base.predLag = d.predLag == null ? '' : String(d.predLag); base.onPredLag = C.bindDraft('predLag');
  base.addPred = () => {
    const dd0 = C.draft() || {};
    const from = dd0.predFrom;
    if (!from || !gxGate(ctx.doc, from)) { C.toast('Pick a predecessor gate.', 'err'); return; }
    const lagS = gxTxt(dd0.predLag);
    const lagN = lagS === '' ? 0 : K.num(lagS);
    if (lagN == null) { C.sheetErr('Lag is a number of days, like 5.'); return; }
    if (gxSuccessors(ctx.doc, g.id)[from]) { C.sheetErr('That gate already waits for this one; linking both ways would make a loop.'); return; }
    const ok = gxMutDoc(C, ctx, (dd) => {
      dd.stageGateEdges = dd.stageGateEdges || [];
      if (dd.stageGateEdges.some((e) => e.fromGate === from && e.toGate === g.id)) return false;
      dd.stageGateEdges.push({ fromGate: from, toGate: g.id, lagDays: Math.max(0, lagN) });
    }, 'Predecessor added.');
    if (ok) C.setDraft({ predFrom: '', predLag: '' });
  };
  const after = (doc.stageGateEdges || []).filter((e) => e && e.fromGate === g.id).map((e) => gxGate(doc, e.toGate)).filter(Boolean);
  base.hasSucc = after.length > 0;
  base.succText = after.length ? 'Waiting on this gate: ' + F.list(after.map((x) => gxLabel(doc, x.id) + ' ' + (x.name || ''))) + '.' : '';
  base.chainNote = set && set.chained !== false ? 'This workstream is chained, so the gate also follows the gate before it in the workstream.' : (set ? 'This workstream is independent: only the predecessors above can push this gate.' : '');
  const mk = gxMarkText(gxMarks(C, ctx)[g.id]);
  const cu = RD.catchupEntry(doc.catchupPlans, g.objectiveId, g.id);
  const hist = [];
  if (mk) hist.push(mk.text + '.');
  if (cu) hist.push('Re-committed by the revised plan: revision v' + (cu.version || 1) + ', ' + gxD(ctx, cu.originalDate) + ' to ' + gxD(ctx, cu.newDate) + '.');
  if (g.actualDate != null) hist.push('Passed ' + F.dayY(g.actualDate) + ((g.completionMethod || 'manual') === 'auto' ? ', every target met' + ((g.passedBy || []).length ? ', by ' + F.list(g.passedBy) : '') + '.' : ', marked complete by hand.'));
  base.hasHist = hist.length > 0;
  base.hist = hist.map((t, i) => ({ key: 'h' + i, t: t }));
  base.canDelete = !pro;
  base.del = () => gxDeleteGate(C, ctx, g.id);
  base.dup = () => gxStartDuplicate(C, ctx, g.id);
  base.isPassed = g.actualDate != null;
  base.completion = () => gxOpenCompletion(C, ctx, g.id, true);
  return base;
}
function gxSheetDone(C, ctx, sh) {
  const g = gxGate(ctx.doc, sh.data.id);
  const d = sh.d || {};
  return {
    gone: !g,
    title: 'Mark complete',
    sub: g ? gxLabel(ctx.doc, g.id) + ' ' + (g.name || '') : 'This gate no longer exists',
    date: d.date || '', onDate: C.bindDraft('date'),
    just: d.just || '', onJust: C.bindDraft('just'),
    save: () => {
      const s = C.sheetOf('gates');
      if (!s || !g) return;
      const dd = s.d || {};
      const v = gxTxt(dd.date) ? F.fromIso(dd.date) : null;
      if (gxTxt(dd.date) && v == null) { C.sheetErr('Completed date needs a date like 2026-10-13.'); return; }
      const ok = gxMutDoc(C, ctx, (doc) => {
        const x = gxGate(doc, g.id);
        if (!x) return false;
        x.actualDate = v != null ? v : ctx.today;
        x.completionMethod = 'manual'; delete x.openSince;
        x.overrideJustification = gxTxt(dd.just);
      }, 'Gate marked complete.');
      if (ok) C.closeSheet();
    }
  };
}
function gxAfterComp(C, ctx, gid) {
  const top = C.sheet();
  if (top && top.kind === 'gates.edit' && top.data && top.data.id === gid) {
    const g = gxGate(ctx.doc, gid);
    if (g) { const a = F.iso(g.actualDate); C.setSheetData({ orig: Object.assign({}, top.data.orig, { actual: a }) }); C.setDraft({ actual: a }); }
  }
}
function gxSheetComp(C, ctx, sh) {
  const g = gxGate(ctx.doc, sh.data.id);
  const d = sh.d || {};
  if (!g) return { gone: true, ro: true, title: 'Completion', sub: 'This gate no longer exists', isAuto: false, isManual: false, rows: [], noRows: true };
  const method = g.completionMethod || 'manual';
  const oi = g.orderId && typeof ORDERS !== 'undefined' ? ORDERS.gateInfo(C, g) : null;
  const ro = !!ctx.ro || !!(oi && oi.follows);   /* a gate that follows its order changes with the order */
  const rows = gxKpiRows(C, ctx, g);
  return {
    gone: false, ro: ro, canEdit: !ro,
    title: 'Completion',
    sub: gxLabel(ctx.doc, g.id) + ' ' + (g.name || ''),
    date: d.date || '', onDate: C.bindDraft('date'),
    dateText: g.actualDate != null ? F.dayY(g.actualDate) : 'Not passed',
    isAuto: method === 'auto', isManual: method !== 'auto',
    savedJust: gxTxt(g.overrideJustification), hasSavedJust: !!gxTxt(g.overrideJustification),
    just: d.just || '', onJust: C.bindDraft('just'),
    rows: rows.map((r, i) => Object.assign({ key: 'ck-' + i }, r)), noRows: !rows.length,
    save: () => {
      const s = C.sheetOf('gates');
      if (!s) return;
      const dd = s.d || {};
      const v = gxTxt(dd.date) ? F.fromIso(dd.date) : null;
      if (gxTxt(dd.date) && v == null) { C.sheetErr('Passed date needs a date like 2026-10-13.'); return; }
      const ok = gxMutDoc(C, ctx, (doc) => {
        const x = gxGate(doc, g.id);
        if (!x) return false;
        if (v == null) { x.actualDate = null; x.completionMethod = null; x.overrideJustification = null; RD.portal.unpass(x, doc, C.now()); }
        else { x.actualDate = v; if ((x.completionMethod || 'manual') === 'manual') x.overrideJustification = gxTxt(dd.just); }
      }, v == null ? 'Gate un-completed.' : 'Completion updated.');
      if (ok) { C.closeSheet(); gxAfterComp(C, ctx, g.id); }
    },
    uncomplete: () => {
      const ok = gxMutDoc(C, ctx, (doc) => {
        const x = gxGate(doc, g.id);
        if (!x) return false;
        x.actualDate = null; x.completionMethod = null; x.overrideJustification = null; RD.portal.unpass(x, doc, C.now());
      }, 'Gate un-completed.');
      if (ok) { C.closeSheet(); gxAfterComp(C, ctx, g.id); }
    }
  };
}
function gxSheetWs(C, ctx, sh) {
  const d = sh.d || {};
  const set = sh.data.id ? (ctx.doc.stageGateSets || []).find((s) => s.id === sh.data.id) : null;
  const isNew = !sh.data.id;
  return {
    gone: !isNew && !set,
    title: isNew ? 'New workstream' : 'Edit workstream',
    sub: isNew ? 'A parallel track of gates in this objective' : (set ? set.name || 'Unnamed workstream' : ''),
    name: d.name || '', onName: C.bindDraft('name'),
    onKey: (e) => { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); gxSaveWs(C, ctx); } },
    chained: d.chained !== false, independent: d.chained === false,
    pickChained: () => C.setDraft({ chained: true }),
    pickIndependent: () => C.setDraft({ chained: false }),
    isNew: isNew, canDelete: !isNew && !!set,
    del: () => gxDelWs(C, ctx, sh.data.id, true),
    saveLabel: isNew ? 'Create workstream' : 'Save workstream',
    save: () => gxSaveWs(C, ctx)
  };
}
function gxSaveWs(C, ctx) {
  const sh = C.sheetOf('gates');
  if (!sh || sh.kind !== 'gates.ws') return;
  const d = sh.d || {};
  const name = gxTxt(d.name);
  if (!name) { C.sheetErr('Give the workstream a name.'); return; }
  const chained = d.chained !== false;
  const objId = ctx.objId;
  if (gxLockRefuse(C, ctx)) return;
  let ok;
  if (sh.data.id) {
    ok = gxMutDoc(C, ctx, (doc) => { const s = (doc.stageGateSets || []).find((x) => x.id === sh.data.id); if (!s) return false; s.name = name; s.chained = chained; }, 'Workstream updated.');
  } else {
    ok = gxMutDoc(C, ctx, (doc) => {
      doc.stageGateSets = doc.stageGateSets || [];
      doc.stageGateSets.push({ id: gxNewSetId(doc, objId), objectiveId: objId, name: name, order: gxSetsOf(doc, objId).length, chained: chained });
    }, 'Workstream added.');
  }
  if (ok) C.closeSheet();
}
function gxSheetWsDel(C, ctx, sh) {
  const doc = ctx.doc, d = sh.d || {};
  const set = (doc.stageGateSets || []).find((s) => s.id === sh.data.id);
  if (!set) return { gone: true, title: 'Delete workstream', sub: '', only: false, move: false, opts: [] };
  const n = gxGatesOf(doc, set.objectiveId).filter((g) => g.setId === set.id).length;
  const others = gxSetsOf(doc, set.objectiveId).filter((s) => s.id !== set.id);
  const choice = d.choice || (others.length ? 'move' : 'keep');
  const ids = gxGatesOf(doc, set.objectiveId).filter((g) => g.setId === set.id).map((g) => g.id);
  return {
    gone: false,
    title: 'Delete workstream',
    sub: set.name || 'Unnamed workstream',
    only: !others.length, move: others.length > 0,
    intro: !others.length
      ? (set.name || 'This workstream') + ' is the only workstream and holds ' + F.plural(n, 'stage-gate') + '.'
      : (set.name || 'This workstream') + ' holds ' + F.plural(n, 'stage-gate') + '. What should happen to ' + (n === 1 ? 'it' : 'them') + '?',
    keepOn: choice === 'keep', delOn: choice === 'delete', moveOn: choice === 'move',
    pickKeep: () => C.setDraft({ choice: 'keep' }),
    pickDel: () => C.setDraft({ choice: 'delete' }),
    pickMove: () => C.setDraft({ choice: 'move' }),
    delAllLabel: 'Delete the workstream and its ' + F.plural(n, 'stage-gate'),
    moveLabel: 'Move ' + (n === 1 ? 'it' : 'them') + ' to',
    delLabel: 'Delete ' + (n === 1 ? 'it' : 'them') + ' with the workstream',
    lossText: 'Their ' + gxLossText(doc, ids) + ' go too. ' + gxReadersText(C, doc, ids) +
      (gxInheritText(C, ctx, doc, ids) ? F.cap(gxInheritText(C, ctx, doc, ids)).replace(' its targets', ' their targets') + '. ' : '') + UNDO.SAY,
    to: d.to || (others[0] ? others[0].id : ''), onTo: (e) => C.setDraft({ to: e && e.target ? e.target.value : '', choice: 'move' }),
    opts: others.map((s) => ({ v: s.id, label: s.name || 'Unnamed workstream' })),
    goCls: choice === 'keep' ? 'btn pri' : 'btn danger solid',
    goLabel: choice === 'keep' ? 'Keep everything' : 'Continue',
    go: () => gxApplyWsDel(C, ctx)
  };
}
function gxSheetDup(C, ctx, sh) {
  const g = gxGate(ctx.doc, sh.data.id);
  const d = sh.d || {};
  if (!g) return { gone: true, title: 'Duplicate gate', sub: '', opts: [] };
  const sets = gxSetsOf(ctx.doc, g.objectiveId);
  return {
    gone: false,
    title: 'Duplicate gate',
    sub: gxLabel(ctx.doc, g.id) + ' ' + (g.name || ''),
    to: d.to || g.setId || '', onTo: C.bindDraft('to'),
    opts: sets.map((s, i) => ({ v: s.id, label: 'Workstream ' + String.fromCharCode(65 + i) + ': ' + (s.name || 'unnamed') })),
    go: () => { const s = C.sheetOf('gates'); gxDuplicate(C, ctx, g.id, s && s.d ? s.d.to || g.setId : g.setId); }
  };
}
function gxSheetRevise(C, ctx, sh) {
  const rp = gxRp(C);
  if (!rp || rp.objId !== sh.data.objId) return { gone: true, title: 'Revise plan', sub: '', blocks: [] };
  const doc = C.D.docs[rp.docKey] || ctx.doc;
  const out = gxRpOut(rp);
  const gone = (g) => g.del || !!out[g.setId];
  const live = rp.gates.filter((g) => !gone(g) && g.planned != null).map((g) => g.planned);
  const planEnd = live.length ? Math.max.apply(null, live) : null;
  const over = rp.finish != null && planEnd != null && planEnd > rp.finish;
  const nAdd = rp.gates.filter((g) => g.isNew && !gone(g)).length, nDel = rp.gates.filter((g) => gone(g) && !g.isNew).length;
  const wsAdd = rp.sets.filter((s) => s.isNew).length, wsDel = rp.sets.filter((s) => s.del).length;
  const wsRen = rp.sets.filter((s) => !s.isNew && !s.del && gxTxt(s.name) !== gxTxt(s.name0)).length;
  const flat = [];
  rp.sets.forEach((s) => { if (!s.del) rp.gates.forEach((g) => { if (g.setId === s.id) flat.push(g.id); }); });
  const rowVM = (g) => {
    const wsOut = !!out[g.setId];
    const locked = g.passed || g.del || wsOut;
    const kn = (g.targets || []).filter((t) => !t.del).length;
    const pos = flat.indexOf(g.id);
    const inh = gone(g) && !g.isNew ? gxInheritText(C, ctx, doc, [g.id]) : '';
    const note = wsOut ? (g.passed ? 'Passed, will be removed' : 'Will be removed') : g.del ? 'Will be removed' + (inh ? '; ' + inh : '') : g.passed ? 'Passed, locked' : '';
    const chg = locked ? '' : gxRpChanges(g);
    return {
      key: 'rp-' + g.id, id: g.id,
      cls: 'gates-rp-row' + (gone(g) ? ' del' : '') + (g.isNew ? ' new' : '') + (C.state.gates_rpOver === g.id ? ' hot' : ''),
      idText: g.isNew ? 'New' : gxLabel(doc, g.id),
      idCls: g.passed ? 'tid tx-ok' : 'tid',
      name: g.name, nameRo: locked,
      onName: (e) => gxRpRow(C, g.id, { name: e && e.target ? e.target.value : '' }),
      date: g.planned == null ? '' : F.iso(g.planned), dateOff: locked,
      onDate: (e) => gxRpRow(C, g.id, { planned: F.fromIso(e && e.target ? e.target.value : '') }),
      nameLabel: 'Gate name, ' + (g.isNew ? 'new gate' : gxLabel(doc, g.id)),
      dateLabel: 'Planned date, ' + (gxTxt(g.name) || (g.isNew ? 'new gate' : gxLabel(doc, g.id))),
      canDrag: !locked,
      onDragStart: (e) => { C._gxRpDrag = g.id; try { if (e && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', g.id); } } catch (x) { /* ignore */ } },
      onDragEnd: () => { C._gxRpDrag = null; if (C.state.gates_rpOver) C.setState({ gates_rpOver: '' }); },
      onOver: (e) => {
        if (!C._gxRpDrag || wsOut) return;
        if (e && e.stopPropagation) e.stopPropagation();          /* the row, not its workstream, is the drop target */
        if (C._gxRpDrag === g.id) return;
        if (e && e.preventDefault) e.preventDefault();
        if (C.state.gates_rpOver !== g.id) C.setState({ gates_rpOver: g.id });
      },
      onDrop: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        const src = C._gxRpDrag; C._gxRpDrag = null;
        if (C.state.gates_rpOver) C.setState({ gates_rpOver: '' });
        if (src && src !== g.id) gxRpMove(C, src, g.id);
      },
      /* a gate in a removed workstream goes with it: Undo is the workstream's */
      isDel: !!g.del && !wsOut, canEditRow: !locked,
      note: note, hasNote: !!note,
      noteCls: gone(g) ? 'small tx-bad' : 'small tx-ok',
      tgtLabel: kn ? F.plural(kn, 'target') : 'Add target',
      tgtTitle: 'Targets for ' + (gxTxt(g.name) || 'this gate'),
      openTargets: () => C.pushSheet('gates.rtgt', { row: g.id }, {}),
      /* predecessors, intention and gate ID (R-5); the commitment line */
      detLabel: 'Details', detAria: 'Predecessors, intention and gate ID of ' + (gxTxt(g.name) || 'this gate'),
      openDetails: () => C.pushSheet('gates.rdet', { row: g.id }, {}),
      chg: chg, hasChg: !!chg,
      canUp: !locked && pos > 0, canDown: !locked && pos >= 0 && pos < flat.length - 1,
      up: () => gxRpStep(C, g.id, -1), down: () => gxRpStep(C, g.id, 1),
      upLabel: 'Move ' + (gxTxt(g.name) || 'gate') + ' up', downLabel: 'Move ' + (gxTxt(g.name) || 'gate') + ' down',
      delLabel: 'Remove ' + (gxTxt(g.name) || 'this gate') + ' from the plan',
      del: () => gxRpDel(C, g.id),
      undo: () => gxRpRow(C, g.id, { del: false })
    };
  };
  const blocks = rp.sets.map((s, si) => {
    const mine = rp.gates.filter((g) => g.setId === s.id);
    const rows = mine.map(rowVM);
    const letter = String.fromCharCode(65 + si), nm = gxTxt(s.name);
    /* what removing it takes: its gates (passed ones too) and what hangs off them */
    const n = mine.length, np = mine.filter((g) => g.passed).length;
    const loss = gxLossText(doc, mine.map((g) => g.id), true);
    return {
      key: 'rpws-' + s.id, id: s.id,
      cls: 'gates-rp-ws dz' + (s.del ? ' del' : '') + (s.isNew ? ' new' : '') + (C.state.gates_rpOver === 'ws:' + s.id ? ' hot' : ''),
      label: 'Workstream ' + letter + (s.isNew ? ', new' : ''),
      name: s.name, nameShown: nm || 'Unnamed workstream', nameLabel: 'Name of workstream ' + letter,
      onName: (e) => gxRpWs(C, s.id, { name: e && e.target ? e.target.value : '' }),
      canEdit: !s.del, isDel: !!s.del,
      addLabel: 'Add a gate to ' + (nm || 'workstream ' + letter),
      add: () => gxRpAdd(C, s.id),
      delLabel: 'Remove workstream ' + (nm || letter) + ' from the plan',
      del: () => gxRpDelWs(C, s.id),
      undo: () => gxRpWs(C, s.id, { del: false }),
      delNote: 'Will be removed' + (n
        ? ' with ' + (n === 1 ? 'its gate' : 'its ' + n + ' gates') + (np ? ' (' + (np < n ? np + ' passed' : n === 1 ? 'passed' : 'all passed') + ')' : '') + (loss ? ', ' + (n === 1 ? 'its ' : 'their ') + loss : '') + '.'
        : '; it holds no gates.'),
      rows: rows, empty: !rows.length,
      onOver: (e) => { if (!C._gxRpDrag || s.del) return; if (e && e.preventDefault) e.preventDefault(); if (C.state.gates_rpOver !== 'ws:' + s.id) C.setState({ gates_rpOver: 'ws:' + s.id }); },
      onDrop: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const src = C._gxRpDrag; C._gxRpDrag = null;
        if (C.state.gates_rpOver) C.setState({ gates_rpOver: '' });
        if (src) gxRpMoveToSet(C, src, s.id);
      }
    };
  });
  const counts = [];
  if (wsAdd) counts.push(F.plural(wsAdd, 'workstream') + ' added');
  if (wsDel) counts.push(F.plural(wsDel, 'workstream') + ' removed');
  if (wsRen) counts.push(F.plural(wsRen, 'workstream') + ' renamed');
  if (nAdd) counts.push(F.plural(nAdd, 'gate') + ' added');
  if (nDel) counts.push(F.plural(nDel, 'gate') + ' removed');
  /* what the draft does to kept gates' targets, links and commitments (December 21) */
  const kept = rp.gates.filter((g) => !gone(g) && !g.isNew);
  if (typeof KPI !== 'undefined' && KPI && KPI.draftCounts) {
    const tc = { changed: 0, added: 0, removed: 0 };
    kept.forEach((g) => { const c = KPI.draftCounts(g.targets); tc.changed += c.changed; tc.added += c.added; tc.removed += c.removed; });
    if (tc.changed) counts.push(F.plural(tc.changed, 'target') + ' changed');
    if (tc.added) counts.push(F.plural(tc.added, 'target') + ' added');
    if (tc.removed) counts.push(F.plural(tc.removed, 'target') + ' removed');
  }
  const nMove = kept.filter(gxRpMoves).length, nPred = kept.filter(gxRpPredsChanged).length;
  const nDet = kept.filter((g) => gxTxt(g.intention) !== gxTxt(g.intention0) || gxTxt(g.gid) !== gxTxt(g.gid0)).length;
  if (nMove) counts.push(F.plural(nMove, 'commitment') + ' moved');
  if (nPred) counts.push('predecessors changed on ' + F.plural(nPred, 'gate'));
  if (nDet) counts.push(nDet === 1 ? '1 gate’s details changed' : nDet + ' gates’ details changed');
  return {
    gone: false,
    title: 'Revise plan',
    sub: 'Drafting v' + rp.v + ' for ' + gxObjName(ctx, rp.objId),
    v: 'v' + rp.v,
    blocks: blocks, noSets: !rp.sets.length,
    addWs: () => gxRpAddWs(C),
    hasFinish: rp.finish != null, noFinish: rp.finish == null,
    finish: rp.finish == null ? '' : F.iso(rp.finish),
    onFinish: (e) => { const v = F.fromIso(e && e.target ? e.target.value : ''); if (v != null) gxRpSet(C, { finish: v }); },
    finishText: rp.finish != null
      ? 'This plan ends ' + (planEnd != null ? F.dayY(planEnd) : 'with no dated gate') + (planEnd == null ? '.' : over ? ', past the committed finish.' : ', inside the committed finish.')
      : 'This objective has no committed finish date. Set one here to record it with the revision.',
    finishCls: over ? 'small tx-bad' : 'small',
    counts: counts.join(', '), hasCounts: counts.length > 0,
    reason: rp.reason || '', onReason: (e) => gxRpSet(C, { reason: e && e.target ? e.target.value : '' }),
    reasonPh: 'Recorded with v' + rp.v,
    commitLabel: 'Commit v' + rp.v,
    commit: () => gxCommitRevise(C, ctx),
    cancel: () => { C.setState({ gates_rp: null }); C.closeAllSheets(); }
  };
}
/* a gate's targets in the draft (R-1, R-2): every gate's, existing ones too. Nothing saves until Commit; Cancel on
   Revise plan throws them away. */
function gxSheetRtgt(C, ctx, sh) {
  const rp = gxRp(C);
  const row = rp && rp.gates.find((g) => g.id === sh.data.row);
  if (!row) return { gone: true, title: 'Targets', sub: '', note: '' };
  const doc = C.D.docs[rp.docKey] || ctx.doc;
  const sub = (row.isNew ? 'New gate' : gxLabel(doc, row.id)) + (gxTxt(row.name) ? ', ' + gxTxt(row.name) : '');
  const hint = 'Saved with the revision when you commit v' + rp.v + '.';
  let kt = null;
  try {
    if (typeof KPI !== 'undefined' && KPI && typeof KPI.draftTable === 'function') {
      kt = KPI.draftTable(C, ctx, { type: 'stageGate', id: row.id, title: sub }, { key: 'rp:' + row.id, items: row.targets || [], objId: rp.objId, hint: hint,
        onItems: (l) => gxRpRow(C, row.id, { targets: Array.isArray(l) ? l : [] }) });
    }
  } catch (e) { gxErr(C, 'KPI.draftTable threw', e); }
  if (!kt) kt = gxKT(C, ctx, '__none__', { key: 'rp:' + row.id, connect: false, readOnly: true });
  const c = typeof KPI !== 'undefined' && KPI && KPI.draftCounts ? KPI.draftCounts(row.targets) : { changed: 0, added: 0, removed: 0 };
  const parts = [];
  if (c.changed) parts.push(c.changed + ' changed');
  if (c.added) parts.push(c.added + ' added');
  if (c.removed) parts.push(c.removed + ' to remove');
  return {
    gone: false,
    title: 'Targets',
    sub: sub,
    kt: kt,
    note: (parts.length ? 'In this draft: ' + parts.join(', ') + '. ' : '') + 'Changes here are saved with the revision when you commit v' + rp.v + '; Cancel on Revise plan throws them away.'
  };
}
/* a gate's predecessors, intention and gate ID in the draft (R-5), and what happens to its commitment (R-4) */
function gxSheetRdet(C, ctx, sh) {
  const rp = gxRp(C);
  const row = rp && rp.gates.find((g) => g.id === sh.data.row);
  if (!row) return { gone: true, title: 'Gate details', sub: '' };
  const doc = C.D.docs[rp.docKey] || ctx.doc;
  const d = sh.d || {};
  const out = gxRpOut(rp);
  const goneRow = (g) => g.del || !!out[g.setId];
  const edges = gxRpEdges(rp, doc);
  const succ = gxSuccOf(edges, row.id);
  const taken = {}; (row.preds || []).forEach((p) => { taken[p.from] = 1; });
  const setPreds = (l) => gxRpRow(C, row.id, { preds: l.slice().sort((a, b) => String(a.from).localeCompare(String(b.from))) });
  const preds = (row.preds || []).map((p) => {
    const nm = gxRpGateName(C, ctx, rp, doc, p.from);
    return {
      key: 'rdp-' + p.from, name: nm,
      lag: String(p.lag || 0), lagLabel: 'Lag after ' + nm + ', in days',
      onLag: (e) => {
        const v = gxTxt(e && e.target ? e.target.value : '');
        const n = v === '' ? 0 : K.num(v);
        if (n == null || n < 0) { C.sheetErr('Lag is a number of days, like 5.'); return; }
        setPreds((row.preds || []).map((x) => (x.from === p.from ? { from: x.from, lag: Math.round(n) } : x)));
      },
      rmLabel: 'Remove predecessor ' + nm,
      remove: () => setPreds((row.preds || []).filter((x) => x.from !== p.from))
    };
  });
  /* candidates: this objective's gates as the draft has them, then the document's other gates; none that would loop */
  const ownC = rp.gates.filter((g) => g.id !== row.id && !goneRow(g) && !taken[g.id] && !succ[g.id]);
  const mineIds = {}; rp.gates.forEach((g) => { mineIds[g.id] = 1; });
  const others = gxSortDue(((doc && doc.stageGates) || []).filter((g) => g && !mineIds[g.id] && g.objectiveId !== rp.objId && !taken[g.id] && !succ[g.id]));
  const opts = [{ v: '', label: 'Pick a gate' }]
    .concat(ownC.map((g) => ({ v: g.id, label: gxRpGateName(C, ctx, rp, doc, g.id) })))
    .concat(others.map((g) => ({ v: g.id, label: gxRpGateName(C, ctx, rp, doc, g.id) })));
  const committed = row.base != null;
  const moves = gxRpMoves(row);
  return {
    gone: false,
    title: 'Gate details',
    sub: (row.isNew ? 'New gate' : gxLabel(doc, row.id)) + (gxTxt(row.name) ? ', ' + gxTxt(row.name) : ''),
    intention: row.intention || '', onIntention: (e) => gxRpRow(C, row.id, { intention: e && e.target ? e.target.value : '' }),
    intentionChg: !row.isNew && gxTxt(row.intention) !== gxTxt(row.intention0), intentionWas: 'Was: ' + (gxTxt(row.intention0) || 'none'),
    gid: row.gid || '', onGid: (e) => gxRpRow(C, row.id, { gid: e && e.target ? e.target.value : '' }),
    gidChg: !row.isNew && gxTxt(row.gid) !== gxTxt(row.gid0), gidWas: 'Was: ' + (gxTxt(row.gid0) || 'none'),
    preds: preds, hasPreds: preds.length > 0, noPreds: !preds.length,
    predsChg: gxRpPredsChanged(row), predsNote: 'Changed in this draft.',
    predOpts: opts, canAddPred: opts.length > 1,
    predFrom: d.predFrom || '', onPredFrom: C.bindDraft('predFrom'),
    predLag: d.predLag == null ? '' : String(d.predLag), onPredLag: C.bindDraft('predLag'),
    addPred: () => {
      const dd = C.draft() || {};
      const from = dd.predFrom;
      if (!from) { C.sheetErr('Pick a predecessor gate.'); return; }
      const lagS = gxTxt(dd.predLag), lagN = lagS === '' ? 0 : K.num(lagS);
      if (lagN == null || lagN < 0) { C.sheetErr('Lag is a number of days, like 5.'); return; }
      if (gxSuccOf(gxRpEdges(gxRp(C), doc), row.id)[from]) { C.sheetErr('That gate already waits for this one; linking both ways would make a loop.'); return; }
      const cur = (gxRp(C).gates.find((g) => g.id === row.id) || row).preds || [];
      if (cur.some((x) => x.from === from)) return;
      gxRpRow(C, row.id, { preds: cur.concat([{ from: from, lag: Math.round(lagN) }]).sort((a, b) => String(a.from).localeCompare(String(b.from))) });
      C.setDraft({ predFrom: '', predLag: '' });
    },
    commitText: !committed ? 'Not committed: there is no commitment to move.'
      : moves ? 'Committed to ' + F.dayY(row.base) + '. This revision moves the gate to ' + F.dayY(row.planned) + ', and its commitment moves with it; v' + rp.v + ' records both dates.'
        : 'Committed to ' + F.dayY(row.base) + '. If this revision moves the gate, its commitment moves with it.',
    commitCls: moves ? 'note t-warn' : 'note',
    hint: 'Saved with the revision when you commit v' + rp.v + '.'
  };
}
function gxSheetCmp(C, ctx, sh) {
  const doc = ctx.doc, objId = sh.data.objId, v = sh.data.v;
  const vs = RD.planVersionsOf(doc, objId);
  const to = vs.find((r) => r.v === v), from = vs.find((r) => r.v === v - 1);
  if (!to) return { gone: true, title: 'Plan history', sub: '', lines: [], groups: [], isFirst: false, isDiff: false };
  if (!from) {
    const gs = ((to.snapshot && to.snapshot.gates) || []);
    /* under its workstreams, as the tab shows them (November 24); a gate in none of them last */
    const ws = ((to.snapshot && to.snapshot.sets) || []).filter(Boolean);
    const row = (g, i) => ({ key: 'cg-' + g.id + '-' + i, name: g.name || g.id, date: g.plannedDate != null ? F.dayY(g.plannedDate) : 'No date' });
    const groups = ws.map((s, si) => {
      const mine = gs.filter((g) => g.setId === s.id);
      return { key: 'cw-' + s.id, name: 'Workstream ' + String.fromCharCode(65 + si) + ': ' + (s.name || 'Unnamed workstream'), gates: mine.map(row), empty: !mine.length };
    });
    const loose = gs.filter((g) => !ws.some((s) => s.id === g.setId));
    if (loose.length) groups.push({ key: 'cw-none', name: 'In no workstream', gates: loose.map(row), empty: false });
    return {
      gone: false, isFirst: true, isDiff: false,
      title: 'Plan v' + v + ', as first committed',
      sub: to.committedDay != null ? 'Committed ' + F.dayY(to.committedDay) : '',
      reason: '', hasReason: false,
      groups: groups,
      noGates: !groups.length,
      finish: to.snapshot && to.snapshot.finishDay != null ? 'Committed finish ' + F.dayY(to.snapshot.finishDay) : 'No committed finish',
      lines: [], none: false
    };
  }
  const df = RD.diffPlanSnapshots(from.snapshot, to.snapshot);
  const lines = [];
  const dt = (x) => (x != null ? F.dayY(x) : 'no date');
  /* workstreams first, each with the gates that came or went with it; those gates aren't listed again below */
  const told = {};
  df.wsAdded.forEach((s) => {
    s.gates.forEach((g) => { told[g.id] = 1; });
    lines.push({ k: 'Added', cls: 'tag gates-add', t: 'Workstream ' + s.name + (s.gates.length ? ', with ' + s.gates.map((g) => (g.name || g.id) + ', ' + dt(g.plannedDate)).join('; ') : ', no gates') });
  });
  df.wsRemoved.forEach((s) => {
    s.gates.forEach((g) => { told[g.id] = 1; });
    lines.push({ k: 'Removed', cls: 'tag gates-rem', t: 'Workstream ' + s.name + (s.gates.length ? ', with ' + s.gates.map((g) => g.name || g.id).join('; ') : ', no gates') });
  });
  df.wsRenamed.forEach((s) => lines.push({ k: 'Renamed', cls: 'tag', t: 'Workstream ' + s.from + ' to ' + s.to }));
  df.added.forEach((g) => { if (!told[g.id]) lines.push({ k: 'Added', cls: 'tag gates-add', t: (g.name || g.id) + ', ' + dt(g.plannedDate) }); });
  df.removed.forEach((g) => { if (!told[g.id]) lines.push({ k: 'Removed', cls: 'tag gates-rem', t: g.name || g.id }); });
  df.moved.forEach((m) => lines.push({ k: 'Moved', cls: 'tag', t: (m.name || m.id) + ': ' + dt(m.from) + ' to ' + dt(m.to) + (m.deltaDays != null ? ' (' + (m.deltaDays > 0 ? '+' : m.deltaDays < 0 ? '−' : '') + gxDays(m.deltaDays) + ')' : '') }));
  /* each target's old and new value, the commitment, predecessors, intention and gate ID (December 21) */
  const dl = typeof PLK !== 'undefined' && PLK.detailLines ? PLK.detailLines(from.snapshot, to.snapshot, (id) => { const g = gxGate(doc, id); return g ? gxLabel(doc, g.id) + ' ' + (g.name || '') + (g.objectiveId !== objId ? ' (' + gxObjName(ctx, g.objectiveId) + ')' : '') : ''; }, PLK.kpiOf(C, ctx)) : [];
  if (!dl.length) df.retargeted.forEach((m) => lines.push({ k: 'Retargeted', cls: 'tag', t: m.name || m.id }));
  dl.forEach((l) => lines.push({ k: l.tag, cls: 'tag', t: l.t }));
  df.renamed.forEach((m) => lines.push({ k: 'Renamed', cls: 'tag', t: (m.from || '') + ' to ' + (m.to || '') }));
  df.wsMoved.forEach((m) => lines.push({ k: 'Workstream', cls: 'tag', t: (m.name || m.id) + ': ' + m.fromName + ' to ' + m.toName }));
  if (df.finishChanged) lines.push({ k: 'Finish', cls: 'tag gates-rem', t: dt(df.fromFinish) + ' to ' + dt(df.toFinish) });
  if (df.reordered) lines.push({ k: 'Reordered', cls: 'tag', t: 'The gate order changed.' });
  return {
    gone: false, isFirst: false, isDiff: true,
    title: 'Compare v' + (v - 1) + ' and v' + v,
    sub: to.committedDay != null ? 'v' + v + ' committed ' + F.dayY(to.committedDay) : '',
    reason: gxTxt(to.reason) ? '“' + gxTxt(to.reason) + '”' : '', hasReason: !!gxTxt(to.reason),
    lines: lines.map((l, i) => Object.assign({ key: 'cl-' + i }, l)), none: !lines.length,
    groups: [], noGates: false, finish: ''
  };
}
function gxSheetRecommit(C, ctx, sh) {
  const objId = sh.data.objId;
  const casc = gxCasc(C, ctx);
  const ds = (sh.d && sh.d.dates) || {};
  const gates = gxSortDue(gxGatesOf(ctx.doc, objId).filter((g) => g.actualDate == null));
  const slip = casc.objectiveScheduleSlip ? casc.objectiveScheduleSlip[objId] : null;
  const rows = gates.map((g) => {
    const fc = casc.gateEffective[g.id];
    const v = ds[g.id] || '';
    return {
      key: 'rc-' + g.id, label: gxLabel(ctx.doc, g.id), name: g.name || g.id,
      cur: g.plannedDate != null ? gxD(ctx, g.plannedDate) : '—',
      fc: fc != null ? gxD(ctx, fc) : '—',
      value: v, filled: F.fromIso(v) != null,
      dateLabel: 'New commitment for ' + gxLabel(ctx.doc, g.id),
      onDate: (e) => C.setDraftPath('dates.' + g.id, e && e.target ? e.target.value : '')
    };
  });
  const dated = rows.filter((r) => r.filled).length;
  const all = rows.length > 0 && dated === rows.length;
  return {
    gone: !rows.length,
    title: 'Build revised plan',
    sub: gxObjName(ctx, objId),
    intro: 'This objective is ' + (slip != null && slip > 0 ? gxDays(slip) + ' behind' : 'off schedule') + '. Re-commit every unfinished stage-gate to a new date; keeping its current date is a plan to make up the time. Passed gates are not listed: the revised plan accounts for their delays, and after it only new slips count.',
    req: all ? 'Ready to enact' : 'All ' + rows.length + ' dates are required to enact', reqCls: all ? 'note t-ok' : 'note t-warn',
    rows: rows,
    count: dated + ' of ' + rows.length + ' dated',
    off: !all,
    enact: () => gxEnact(C, ctx),
    /* plan lock (December 8): a locked plan's re-commit is a revision, with its reason */
    locked: gxLocked(C, ctx),
    /* R-4 (December 21): a committed gate's commitment moves to its new date */
    hasCommitNote: gates.some((g) => g.baselineDate != null),
    commitNote: (function () {
      const cg = gates.filter((g) => g.baselineDate != null);
      if (!cg.length) return '';
      return (cg.length === 1 ? gxLabel(ctx.doc, cg[0].id) + ' ' + (cg[0].name || '') + ' is committed to ' + F.dayY(cg[0].baselineDate) + ': its commitment moves to the date you set.'
        : F.plural(cg.length, 'gate') + ' are committed: each one’s commitment moves to the date you set.');
    })(),
    reason: (sh.d && sh.d.reason) || '', onReason: (e) => C.setDraftPath('reason', e && e.target ? e.target.value : ''),
    reasonPh: 'Required: why the plan changes, recorded in Plan history'
  };
}

/* ------------------------------------------------------------------ public */
const GATES = {
  openRevise(C, ctx) { gxOpenRevise(C, ctx || C.ctx); },
  reviseWith(C, ctx, steps) { return gxReviseWith(C, ctx || C.ctx, steps); },
  /* Sales' Build revised plan: the quick re-date of the unfinished gates (the head's and the banner's buttons) */
  openRecommit(C, ctx) { if (C.guard()) gxOpenRecommit(C, ctx || C.ctx); },
  openGate(C, ctx, gateId) {
    ctx = ctx || C.ctx;
    const g = gxGate(ctx.doc, gateId);
    if (!g) { C.toast('That gate no longer exists.', 'err'); return; }
    const patch = { tab: 'gates', menu: '' };
    if (g.objectiveId !== ctx.objId) {
      patch.objId = g.objectiveId;
      if (!(ctx.objs || []).some((o) => o.id === g.objectiveId)) { patch.fQuarter = ''; patch.fProduct = ''; patch.fOwner = ''; }
    }
    C.setState(patch);
    gxOpenEdit(C, ctx, gateId);
  },
  label(doc, gateId) { return gxLabel(doc, gateId); }
};

MODS.gates = {
  state(C) {
    gxHook(C);
    return { gates_open: {}, gates_ren: null, gates_drag: '', gates_over: '', gates_pend: [], gates_rp: null, gates_rpOver: '', gates_focus: '' };
  },
  wide: ['gates.revise', 'gates.rtgt'],   // the draft's target table needs the room (December 21)
  api: GATES,
  vm(C, ctx) {
    const o = {};
    gxLazy(C, o, 'tab', () => gxTabVM(C, ctx), null);
    gxLazy(C, o, 'hist', () => gxHistVM(C, ctx), null);
    const sh = C.sheetOf('gates');
    const kinds = { shEdit: ['gates.edit', gxSheetEdit], shDone: ['gates.done', gxSheetDone], shComp: ['gates.comp', gxSheetComp],
      shWs: ['gates.ws', gxSheetWs], shWsDel: ['gates.wsdel', gxSheetWsDel], shDup: ['gates.dup', gxSheetDup], shRev: ['gates.revise', gxSheetRevise],
      shRtgt: ['gates.rtgt', gxSheetRtgt], shRdet: ['gates.rdet', gxSheetRdet], shCmp: ['gates.cmp', gxSheetCmp], shRec: ['gates.recommit', gxSheetRecommit] };
    Object.keys(kinds).forEach((k) => {
      const kind = kinds[k][0], fn = kinds[k][1];
      gxLazy(C, o, k, () => (sh && sh.kind === kind ? fn(C, ctx, sh) : null), null);
    });
    return o;
  },
  /* header search: gates in this division by name or gate id. One that went on with a new objective is found there, not in
     the copy the closed one keeps (December 22), as in every module's search */
  search(C, ctx, q) {
    const s = gxTxt(q).toLowerCase();
    if (!s || !ctx || !ctx.doc) return [];
    return (ctx.doc.stageGates || []).filter((g) => g && !RD.isCopyId(g.id) && !TENT.hidden(ctx.P, g.objectiveId) && ((g.name || '').toLowerCase().indexOf(s) >= 0 || (g.gate_id || '').toLowerCase().indexOf(s) >= 0))
      .slice(0, 8).map((g) => ({
        label: gxLabel(ctx.doc, g.id) + ' ' + (g.name || g.id),
        sub: 'Stage-gate' + (g.gate_id ? ', gate id ' + g.gate_id : '') + ', ' + gxObjName(ctx, g.objectiveId),
        go: () => GATES.openGate(C, ctx, g.id)
      }));
  }
};

/* the item cards (December 9; kit/items.js): a stage-gate's card is the kit's (ITEMS 'gate'); a workstream's heading
   is already its summary, so its card is the first line only (H-5) */
ITEMS.kind('ws', { label: 'Workstream' });
/* the gate and workstream editors' fields, for what someone else changes while they're open (kit/safe.js) */
SAFE.edit('gates.edit', {
  name: ['name'], intention: ['intention'], gid: ['gate ID'], planned: ['planned date', SAFE.day], actual: ['passed date', SAFE.day], predFrom: null, predLag: null,
  setId: ['workstream', (v, C) => { const x = ((C.ctx && C.ctx.doc && C.ctx.doc.stageGateSets) || []).find((q) => q.id === v); return x ? x.name || x.id : ''; }],
  status: ['status', (v) => ({ hit: 'passed', pending: 'not passed' }[v] || String(v || ''))]
});
SAFE.edit('gates.done', { given: SAFE.given('already complete'), date: null, just: null });
SAFE.edit('gates.comp', { date: ['passed date', SAFE.day], just: ['reason it was passed'] });
SAFE.edit('gates.recommit', { dates: ['dates', () => null] });
SAFE.edit('gates.ws', { name: ['name'], chained: ['gates', (v) => (v ? 'one after another' : 'side by side')] });

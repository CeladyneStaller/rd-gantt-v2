/* Closing a quarter (rdcore.js, December 22; claude/quarter-close-small-screens.md), headless: an objective continued
   in the current quarter closes with its score, and a new objective takes what is left (C-1 B): the key results picked,
   its unfinished stage-gates, open orders, Kanban, RAID log and logic trees. On the sample's documents, with orders
   tracked, KPIs that pull their readings, plan versions and layered objectives added, on January 4, 2027:
     - nothing is lost and nothing dangles: the closed objective has every record it had, the new one what goes on
     - the closed one shows what it showed: its score, each key result's and each KPI's, whatever happens later
     - the new one starts at the mean of the key results picked (C-2 A), and what points at the work follows it
     - "this quarter" on a Q4 key result still means Q4 in January
     - a finished gate, tile or experiment counts once, in the quarter it was finished in
     - taken back, the documents are what they were; what was added since comes along
   Then mutants of rdcore.js these checks must catch.

     node test/quarter.js
*/
const fs = require('fs');
const path = require('path');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };
const ORD = new Function(fs.readFileSync(path.join(__dirname, '..', 'kit', 'orders.js'), 'utf8') + '\n;return ORD;')();

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', String(g).slice(0, 900), '\n   want', String(w).slice(0, 900));
}
const ok = (label, c) => eq(label, !!c, true);
const clone = (x) => JSON.parse(JSON.stringify(x));
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const ISO = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
const MS = (iso) => Date.parse(iso + 'T16:00:00Z');
const SEED = path.join(__dirname, 'live', 'seeds', 'sample', 'state');
const STATE = {};
fs.readdirSync(SEED).forEach((f) => { STATE[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(SEED, f), 'utf8')); });
const TODAY = D('2027-01-04'), Q4 = '2026Q4', Q1 = '2027Q1';
const LISTS = [['keyResults', 'id'], ['kpis', 'id'], ['stageGateSets', 'id'], ['stageGates', 'id'], ['boards', 'id'], ['risks', 'rid'], ['assumptions', 'aid'], ['issues', 'iid'], ['dependencies', 'did']];

/* ------------------------------------------------------------------------------------------------- the world
   The sample, with what a quarter's end has on top: orders tracked in Execution (each order's own workstream on the
   Electrolyzer's qualification objective, a shared one on Fuel Cell's), a key result whose steps follow orders, KPIs
   that pull this quarter's orders and work, a board, a RAID log and a logic tree on Fuel Cell's roll-to-roll objective,
   two plan versions, and an objective above two others. */
const FC = 'OBJ-FC-2026Q4-01', FC2 = 'OBJ-FC-2026Q4-02', EL = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', BD = 'OBJ-BD-2026Q4-01';
function world(RD) {
  const S = clone(STATE), P = S.portfolio, W = { P: P, docs: {}, spec: {}, orders: S.orders, today: TODAY };
  Object.keys(S).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m) W.docs[m[1]] = S[k]; if (/^SPEC-/.test(k)) W.spec[k] = S[k]; });
  const fc = W.docs['DIV-FC'], el = W.docs['DIV-EL'], bd = W.docs['DIV-BD'], od = W.orders;
  const users = [{ email: 'corey@celadyne.com', name: 'Corey', orgRole: 'cto' }];
  const topt = (objId) => ({ objectiveId: objId, today: D('2026-10-14'), todayIso: '2026-10-14', who: 'erin@celadyne.com', P: P, users: users });
  /* Fuel Cell's roll-to-roll objective: a board, three RAID entries, a logic tree under way and one that has ended */
  fc.boards.push({ id: 'BRD-FC', objectiveId: FC, name: 'Line work', columns: ['a', 'b', 'c'].map((c, i) => ({ id: c, name: ['To do', 'Doing', 'Done'][i], gate_id: 'BRD-FC/' + c })), swimlanes: [{ id: 'l', name: 'Line', maxDaysPerCol: 14, deadline: '2026-12-18' }],
    tiles: [{ id: 't1', name: 'Shims', lane: 'l', col: 'c', startDate: '2026-10-05', enteredCol: '2026-11-02', gatePassed: { a: '2026-10-08', b: '2026-11-02' } }, { id: 't2', name: 'Map head', lane: 'l', col: 'b', startDate: '2026-11-02', enteredCol: '2026-12-01', gatePassed: { a: '2026-12-01' } },
      { id: 't3', name: 'Second die', lane: null, col: null }, { id: 't4', name: 'Dryer zones', lane: 'l', col: 'c', startDate: '2026-10-05', enteredCol: '2026-12-10', gatePassed: {} }] });
  const g3 = fc.stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-3'), g1 = fc.stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-1');
  RD.raidAdd(fc, 'a', FC, { text: 'One die holds the full width', status: 'check', checkBy: D('2026-12-01') });
  RD.raidAdd(fc, 'i', FC, { title: 'Edge bead', status: 'resolved', priority: 'med', blocks: [g1.id] });
  RD.raidAdd(fc, 'i', FC, { title: 'Thickness drifts past 30 m', status: 'open', priority: 'high', blocks: ['KR-FC-2026Q4-01-1', g3.id] });
  RD.raidAdd(fc, 'i', FC, { title: 'Oven door', status: 'resolved', priority: 'low' });
  RD.raidAdd(fc, 'd', FC, { what: 'Heads from the vendor', src: { kind: 'outside', name: 'Coatema', promised: D('2026-12-20') }, neededBy: D('2026-12-22') });
  RD.raidAdd(fc, 'd', FC2, { what: 'The full-roll map', src: { kind: 'gate', id: g3.id }, neededBy: D('2027-01-20') });
  const tree = (tid, name, ended) => ({ tid: tid, name: name, title: name, project_id: FC, root_experiment_id: 'e1', terminal_types: { halt: { kind: 'stop' } },
    experiments: { e1: { id: 'e1', code: 'EXP-001', name: 'Base', status: 'complete', completed_date: '2026-11-20', possible_results: [{ id: 'r', next_experiment_ids: ended ? [] : ['e2'], terminal: ended ? { type: 'halt' } : null }], actual_outcome: { result_id: 'r' } }, e2: { id: 'e2', code: 'EXP-002', name: 'Next', status: 'in_progress', planned_date: '2026-12-15' } } });
  fc.etbTrees[FC] = { schema: 2, trees: [tree('t_done', 'Die swell', true), tree('t_open', 'Drift', false)], activeTid: 't_open' };
  /* plan versions, the second one revised */
  const snap = RD.capturePlanSnapshot(fc, P, FC);
  fc.planVersions = fc.planVersions.filter((v) => v.objectiveId !== FC).concat([1, 2].map((v) => ({ id: 'PV-' + FC + '-' + v, objectiveId: FC, v: v, committedDay: D('2026-10-0' + v), kind: v === 1 ? 'lock' : 'gates', reason: 'x', snapshot: clone(snap) })));
  fc.stageGateEdges.push({ fromGate: g1.id, toGate: g3.id, lagDays: 3 }, { fromGate: g3.id, toGate: 'SG-FC-2026Q4-02-1', lagDays: 0 });
  g3.locked = true; g3.baselineDate = g3.plannedDate;
  /* orders: tracked, the Electrolyzer's each in its own workstream, Fuel Cell's in one shared one */
  const rule = (o, r) => ORD.normRule(r, o.steps);
  const kEl = el.stageGateSets.filter((s) => s.objectiveId === EL).length;
  ['ord-1038', 'ord-1043'].forEach((id) => { const o = od.orders[id]; if (o) { ORD.applyTracking(o, el, rule(o, { layout: 'own', tile: { on: false } }), topt(EL)); o.tracking = { madeOn: D('2026-10-14') }; } });
  ['ord-1036', 'ord-1041'].forEach((id) => { const o = od.orders[id]; if (o) { ORD.applyTracking(o, fc, rule(o, { layout: 'shared', shared: { per: 'step', name: 'Customer orders' }, tile: { on: true, boardId: 'BRD-FC' } }), topt(FC)); o.tracking = { madeOn: D('2026-10-14') }; } });
  od.tracking = { [FC]: { 'from-stock': { layout: 'shared', shared: { name: 'Customer orders', per: 'step' }, tile: { on: true, boardId: 'BRD-FC' }, changedAt: 5 } } };
  W.sets0 = kEl;
  /* key results that read orders: a KPI over this quarter's orders on each side, and one key result whose steps follow two */
  el.keyResults.push({ id: 'KR-EL-ORD', objectiveId: EL, statement: 'Deliver the Q4 orders', trackingType: 'kpi' });
  el.kpis.push({ id: 'KPI-EL-ORD', objectiveId: EL, hostType: 'keyResult', hostId: 'KR-EL-ORD', name: 'Value delivered', targetType: 'statistical', statistic: 'sum', direction: 'up', target: 1000000, unit: '$', linkParent: null, order: 0, pull: { v: 1, each: 'order', measure: 'booked', follow: true, exclude: [], scope: { orders: 'delivered', product: '', quarter: 'current' } } });
  el.keyResults.push({ id: 'KR-EL-STEPS', objectiveId: EL, statement: 'Ship them', trackingType: 'milestone', creditMode: 'partial', steps: [{ id: 'ST-1', name: 'PO-1038 shipped', orderId: 'ord-1038', orderAt: 'shipped', due: '2026-11-20', completion: 0, weight: null }, { id: 'ST-2', name: 'Crates', due: '2026-12-10', completion: 40, weight: 30 }, { id: 'ST-3', name: 'Labels', due: '2026-11-10', completion: 100, weight: 10 }] });
  /* and one over the division's work this quarter */
  fc.keyResults.push({ id: 'KR-FC-WORK', objectiveId: FC2, statement: 'Pass the gates on time', trackingType: 'kpi' });
  fc.kpis.push({ id: 'KPI-FC-WORK', objectiveId: FC2, hostType: 'keyResult', hostId: 'KR-FC-WORK', name: 'Gates on time', targetType: 'statistical', statistic: 'share', direction: 'up', target: 90, unit: '%', linkParent: null, order: 0, pull: { v: 1, each: 'gate', measure: 'onTime', states: ['ontime'], follow: true, exclude: [], scope: { div: 'DIV-FC', quarter: 'current', proj: '', owner: '', narrow: '' } } });
  /* another objective's KPI feeds one of Fuel Cell's, and a product's specification reads one */
  fc.kpis.push({ id: 'KPI-CHILD', objectiveId: FC2, hostType: 'keyResult', hostId: 'KR-FC-WORK', name: null, linkParent: 'KPI-FC-2026Q4-01-2-1', linkType: 'contribute', linkPriority: 0, targetType: 'statistical', direction: null, unit: null, target: null, order: 1 });
  fc.kpiUpdates.push({ id: 'U-CHILD', kpiId: 'KPI-CHILD', value: 91, timestamp: MS('2026-12-20') });
  return Object.assign(W, { fc: fc, el: el, bd: bd, od: od });
}
/* layered: one Fuel Cell objective above two others, in the same quarter; a yearly one above it, of another quarter */
function layer(W) {
  const by = (id) => W.P.objectives.find((o) => o.id === id);
  W.fc.keyResults.push({ id: 'KR-UP-1', objectiveId: 'OBJ-UP', statement: 'Scale the line', trackingType: 'percentage', progress: 10 }, { id: 'KR-UP-2', objectiveId: 'OBJ-UP', statement: 'Understand AST', trackingType: 'percentage', progress: 20 }, { id: 'KR-YR-1', objectiveId: 'OBJ-YR', statement: 'Membrane business', trackingType: 'percentage', progress: 5 });
  const i = W.P.objectives.indexOf(by(FC));
  W.P.objectives.splice(i, 0, Object.assign(clone(by(FC)), { id: 'OBJ-UP', statement: 'Up', orders: undefined, parent: { objectiveId: 'OBJ-YR', direct: 'KR-YR-1' } }), Object.assign(clone(by(FC)), { id: 'OBJ-YR', statement: 'Year', quarter: Q1, plannedEnd: D('2027-12-31'), orders: undefined }));
  by(FC).parent = { objectiveId: 'OBJ-UP', direct: 'KR-UP-1' };
  by(FC2).parent = { objectiveId: 'OBJ-UP', feeds: [{ kpiId: 'KPI-CHILD', krId: 'KR-UP-2' }] };
  return W;
}
const obj = (W, id) => W.P.objectives.find((o) => o.id === id);
const docOf = (W, id) => W.docs[obj(W, id).divisionId];
const emOf = (RD, W) => RD.withPortfolio(W.P, Object.assign({}, W.docs, W.spec));
const watch = (RD, W) => RD.setPullSource(() => ({ portfolio: W.P, docs: W.docs, spec: W.spec, orders: W.orders, today: W.today, todayIso: ISO(W.today) }));
const krsOf = (doc, id) => doc.keyResults.filter((k) => k.objectiveId === id);
const go = (RD, W, id, krIds, extra) => RD.continueObjective(W.P, docOf(W, id), W.orders, id, Object.assign({ quarter: Q1, krIds: krIds || krsOf(docOf(W, id), id).map((k) => k.id), day: W.today, note: 'What is left', by: 'corey@celadyne.com', at: 1000, em: emOf(RD, W) }, extra || {}));
const all = (W) => ({ P: W.P, docs: W.docs, orders: W.orders });

/* what an objective's page shows, by place in its lists: names, dates, states, scores and values; no ids */
function page(RD, W, id) {
  const doc = docOf(W, id), em = emOf(RD, W), kp = RD.allKpis ? RD.allKpis(em) : [].concat.apply([], Object.keys(em).map((k) => em[k].kpis || [])), mine = (x) => x.objectiveId === id;
  const kpi = (k) => [RD.kpiName(k, kp), RD.kpiDirection(k, kp), RD.kpiUnit(k, kp), RD.effectiveTarget(k, kp), r2(RD.effectiveValue(k, kp, em)), r2(RD.kpiScoreResolved(k, kp, em)), r2(RD.kpiScoreRaw(k, kp, em))];
  const gateName = {}; doc.stageGates.forEach((g) => { gateName[g.id] = g.name; });
  return {
    score: r2(RD.objectiveScore(id, em)),
    krs: krsOf(doc, id).map((k) => [k.statement, r2(RD.keyResultScore(k.id, em)), RD.kpisFor('keyResult', k.id, em).map(kpi), RD.milestoneLiveSteps(k, em).map((s) => [s.name, s.due, s.completion])]),
    sets: doc.stageGateSets.filter(mine).map((s) => [s.name, s.order, doc.stageGates.filter((g) => g.setId === s.id).map((g) => g.name).sort()]),
    gates: doc.stageGates.filter(mine).map((g) => [g.name, g.plannedDate, g.actualDate, g.baselineDate == null ? null : g.baselineDate, RD.kpisFor('stageGate', g.id, em).map(kpi)]),
    edges: doc.stageGateEdges.filter((e) => doc.stageGates.some((g) => mine(g) && g.id === e.toGate) && doc.stageGates.some((g) => mine(g) && g.id === e.fromGate)).map((e) => [gateName[e.fromGate], gateName[e.toGate], e.lagDays]),
    boards: doc.boards.filter(mine).map((b) => [b.name, b.columns.map((c) => c.name), b.tiles.map((t) => [t.name, t.lane, t.col])]),
    raid: ['risks', 'assumptions', 'issues', 'dependencies'].map((l) => doc[l].filter(mine).map((x) => [x.no, x.problem || x.text || x.title || x.what, x.status || ''])),
    trees: (doc.etbTrees[id] ? RD.etbTreesOf(doc.etbTrees[id]).trees : []).map((t) => [t.name || t.title, Object.keys(t.experiments).length]),
    readings: doc.kpis.filter(mine).map((k) => doc.kpiUpdates.filter((u) => u.kpiId === k.id).map((u) => u.value)),
    versions: RD.planVersionsOf(doc, id).map((v) => [v.v, v.snapshot.gates.map((g) => g.name)]), marks: Object.keys(RD.gateVersionMarks(doc, id)).length
  };
}
/* every id a record names is there, on its own objective where it has to be, and used once */
function sound(RD, W, doc, label) {
  const bad = [];
  LISTS.forEach((l) => { const seen = {}; (doc[l[0]] || []).forEach((x) => { if (seen[x[l[1]]]) bad.push('twice: ' + x[l[1]]); seen[x[l[1]]] = 1; if (!obj(W, x.objectiveId)) bad.push(l[0] + ' of nobody: ' + x.objectiveId); }); });
  const kr = {}, g = {}, s = {}, k = {}, up = {};
  doc.keyResults.forEach((x) => { kr[x.id] = x.objectiveId; }); doc.stageGates.forEach((x) => { g[x.id] = x.objectiveId; }); doc.stageGateSets.forEach((x) => { s[x.id] = x.objectiveId; }); doc.kpis.forEach((x) => { k[x.id] = x.objectiveId; });
  doc.kpis.forEach((x) => { const h = x.hostType === 'keyResult' ? kr[x.hostId] : x.hostType === 'stageGate' ? g[x.hostId] : x.objectiveId; if (h !== x.objectiveId) bad.push('target ' + x.id + ' on ' + x.hostId); });
  doc.stageGates.forEach((x) => { if (s[x.setId] !== x.objectiveId) bad.push('gate ' + x.id + ' in ' + x.setId); });
  doc.stageGateEdges.forEach((e) => { if (!g[e.fromGate] || !g[e.toGate]) bad.push('edge ' + e.fromGate + ' > ' + e.toGate); });
  doc.kpiUpdates.forEach((u) => { if (!k[u.kpiId]) bad.push('reading of ' + u.kpiId); if (u.id != null) { if (up[u.id]) bad.push('reading twice: ' + u.id); up[u.id] = 1; } });
  doc.boards.forEach((b) => b.columns.forEach((c) => { if (c.gate_id && c.gate_id.indexOf(b.id + '/') !== 0) bad.push('column ' + c.gate_id + ' on ' + b.id); }));
  W.P.objectives.forEach((o) => { const p = o.parent; if (!p) return; const u = obj(W, p.objectiveId); if (!u) { bad.push('under nobody: ' + o.id); return; } const ud = W.docs[u.divisionId]; [].concat(p.direct || [], (p.feeds || []).map((f) => f.krId)).forEach((x) => { const r = ud.keyResults.find((y) => y.id === x); if (!r || r.objectiveId !== u.id) bad.push(o.id + ' counts toward ' + x + ', not ' + u.id + '’s'); }); (p.feeds || []).forEach((f) => { const q = W.docs[o.divisionId].kpis.find((y) => y.id === f.kpiId); if (!q || q.objectiveId !== o.id) bad.push(o.id + ' feeds with ' + f.kpiId); }); });
  Object.keys(W.orders.orders).forEach((x) => { const o = W.orders.orders[x]; if (!obj(W, o.deliveringObjectiveId) || !obj(W, o.salesObjectiveId)) bad.push('order ' + x); });
  eq(label + ': every id is there once, and what it names too', bad.slice(0, 6), []);
}

function checks(RD, deep) {
  /* ---------------------------------------------------------------- the small rules */
  eq('three ways an objective ends', ['achieved', 'abandoned', 'continued', 'open', undefined].map((s) => RD.isEnd({ status: s })), [true, true, true, false, false]);
  eq('and their words', ['achieved', 'abandoned', 'continued'].map((s) => RD.endWord({ status: s })), ['Achieved', 'Abandoned', 'Continued']);
  eq('a copy’s id, and back', [RD.copyIdOf('KR-1', Q4), RD.isCopyId('KR-1~2026Q4'), RD.isCopyId('KR-1'), RD.isCopyId('KR~1'), RD.liveIdOf('KR-1~2026Q4'), RD.liveIdOf('KR-1')], ['KR-1~2026Q4', true, false, false, 'KR-1', 'KR-1']);
  const dates = (end, q, to, pick) => { const x = RD.carryDates({ quarter: q, plannedEnd: end == null ? null : D(end) }, to, pick == null ? null : D(pick)); return x && [ISO(x.from), ISO(x.end), x.shift]; };
  eq('planned to December 18: 13 weeks', dates('2026-12-18', Q4, Q1), ['2026-12-18', '2027-03-19', 91]);
  eq('another end: by as many days', dates('2026-12-18', Q4, Q1, '2027-02-26'), ['2026-12-18', '2027-02-26', 70]);
  eq('already planned into Q1: its dates stay', dates('2027-01-29', Q4, Q1), ['2027-01-29', '2027-01-29', 0]);
  eq('left from Q3, planned to September: two quarters on', dates('2026-09-25', '2026Q3', Q1), ['2026-09-25', '2027-03-26', 182]);
  eq('left from Q3, planned into November: one', dates('2026-11-20', '2026Q3', Q1), ['2026-11-20', '2027-02-19', 91]);
  eq('no planned end: the quarter’s', dates(null, Q4, Q1), ['2026-12-31', '2027-04-01', 91]);
  eq('no quarter: none', dates('2026-12-18', '', Q1), null);

  /* ---------------------------------------------------------------- "this quarter", once the quarter is over */
  {
    const W = world(RD); watch(RD, W);
    const kpis = () => [].concat.apply([], Object.keys(W.docs).map((k) => W.docs[k].kpis)), k = W.el.kpis.find((x) => x.id === 'KPI-EL-ORD'), w = W.fc.kpis.find((x) => x.id === 'KPI-FC-WORK');
    const val = (x) => r2(RD.effectiveValue(x, kpis(), emOf(RD, W)));
    W.today = D('2026-12-31'); const was = [val(k), val(w)];
    ok('the sample’s Q4 orders are worth something', was[0] > 0);
    ok('and some gates were on time', was[1] > 0);
    W.today = D('2027-01-01'); eq('on January 1 a Q4 key result still counts Q4', [val(k), val(w)], was);
    W.today = D('2027-02-15'); eq('and in February, while it is open', val(k), was[0]);
    eq('its quarter in words', RD.pullSpan(k, { portfolio: W.P, today: W.today, todayIso: ISO(W.today) }), { from: Q4, to: Q4, now: Q4 });
    eq('a Q1 one counts Q1', RD.pullSpan(Object.assign({}, k, { objectiveId: 'OBJ-EL-2027Q1-01' }), { portfolio: W.P, today: D('2027-02-15'), todayIso: '2027-02-15' }).to, Q1);
    eq('and today’s quarter before Q1 starts, as today', RD.pullSpan(Object.assign({}, k, { objectiveId: 'OBJ-EL-2027Q1-01' }), { portfolio: W.P, today: D('2026-12-15'), todayIso: '2026-12-15' }).to, Q4);
    eq('one on no objective: today’s', RD.pullSpan({ pull: { scope: { quarter: 'current' } } }, { portfolio: W.P, today: D('2027-02-15'), todayIso: '2027-02-15' }).to, Q1);
    const next = Object.assign(clone(k), { id: 'KPI-NEXT' }); next.pull.scope.quarter = 'next';
    eq('next quarter: the one after its own', RD.pullSpan(next, { portfolio: W.P, today: D('2027-02-15'), todayIso: '2027-02-15' }).to, Q1);
    const done = { id: 'KPI-DONE', objectiveId: FC2, hostType: 'keyResult', hostId: 'KR-FC-WORK', name: 'Tiles', targetType: 'statistical', statistic: 'count', direction: 'up', target: 10, linkParent: null, pull: { v: 1, each: 'tile', measure: 'finishedIn', window: 'quarter', follow: true, exclude: [], scope: { div: 'DIV-FC', quarter: '', proj: '', owner: '', narrow: '' } } };
    W.fc.kpis.push(done);
    W.today = D('2026-12-31'); const d0 = val(done); W.today = D('2027-01-20'); W.fc.boards[W.fc.boards.length - 1].tiles[1].col = 'c'; W.fc.boards[W.fc.boards.length - 1].tiles[1].enteredCol = '2027-01-10';
    eq('"this quarter so far" stops at the quarter’s end', [d0, val(done)], [2, 2]);
  }

  /* ---------------------------------------------------------------- continued: the closed one, the new one, the rest */
  [[EL, ['KR-EL-2026Q4-01-1', 'KR-EL-ORD', 'KR-EL-STEPS']], [FC, ['KR-FC-2026Q4-01-1']], [EL2, null], [BD, null], [FC2, ['KR-FC-2026Q4-02-1']]].forEach((x) => {
    const id = x[0], W = world(RD), doc = docOf(W, id); watch(RD, W);
    const L = id, before = page(RD, W, id), raw = clone(all(W)), scores = {}, em0 = emOf(RD, W), pick = x[1] || krsOf(doc, id).map((k) => k.id);
    W.P.objectives.forEach((o) => { if (o.id !== id) scores[o.id] = r2(RD.objectiveScore(o.id, em0)); });
    const start = pick.map((k) => RD.keyResultScore(k, em0)), c = RD.carryOf(W.P, doc, W.orders, id, pick, em0, TODAY), n = {}, spec0 = [].concat(W.P.kpis, W.spec['SPEC-DIV-EL'].kpis || []).map((k) => r2(RD.effectiveValue(k, [].concat.apply([], Object.keys(em0).map((y) => em0[y].kpis || [])), em0)));
    ['krs', 'kpis', 'gates', 'sets', 'risks', 'assumptions', 'issues', 'dependencies', 'trees', 'delivers', 'takes'].forEach((k) => { n[k] = c[k].length; });
    eq(L + ': looking at what goes on changes nothing', all(W), raw);
    const res = go(RD, W, id, pick), nid = res && res.id;
    ok(L + ': it continued', res);
    if (!res) return;
    sound(RD, W, doc, L);
    const o = obj(W, id), nu = obj(W, nid), em = emOf(RD, W), rec = RD.objectiveEndState(doc.objectiveState, id);
    eq(L + ': the plan has it closed, and a new one beside it', [o.continuedIn, nu.continues, nu.quarter, o.quarter, nu.statement, W.P.objectives.indexOf(nu) - W.P.objectives.indexOf(o)], [nid, id, Q1, Q4, o.statement, 1]);
    eq(L + ': the new one starts with the quarter, its end 13 weeks on', [ISO(nu.plannedStart), nu.plannedEnd - o.plannedEnd], ['2027-01-01', 91]);
    eq(L + ': the end record', [rec.status, rec.to, rec.quarter, ISO(rec.endedDay), rec.note, rec.by, rec.scoredDay], ['continued', nid, Q4, '2026-12-31', 'What is left', 'corey@celadyne.com', TODAY]);
    /* the closed objective's page, as it was */
    eq(L + ': the closed one’s page is what it was', page(RD, W, id), before);
    /* the new one's */
    const krs = krsOf(doc, nid);
    eq(L + ': the new one has the key results picked, under their own ids', krs.map((k) => k.id), pick);
    eq(L + ': it starts at their mean', r2(RD.objectiveScore(nid, em)), start.some((s) => s != null) ? r2(start.reduce((a, s) => a + (s || 0), 0) / start.length) : null);
    eq(L + ': each at the score it had', krs.map((k) => r2(RD.keyResultScore(k.id, em))), start.map(r2));
    const has = { krs: krs.length, kpis: doc.kpis, gates: doc.stageGates, sets: doc.stageGateSets, risks: doc.risks, assumptions: doc.assumptions, issues: doc.issues, dependencies: doc.dependencies };
    Object.keys(has).forEach((k) => { if (Array.isArray(has[k])) has[k] = has[k].filter((y) => y.objectiveId === nid).length; });
    has.trees = doc.etbTrees[nid] ? doc.etbTrees[nid].trees.length : 0;
    has.delivers = Object.keys(W.orders.orders).filter((k) => W.orders.orders[k].deliveringObjectiveId === nid).length; has.takes = Object.keys(W.orders.orders).filter((k) => W.orders.orders[k].salesObjectiveId === nid).length;
    eq(L + ': what goes on is on the new one', has, n);
    eq(L + ': no copy is on it', LISTS.map((l) => doc[l[0]].filter((y) => y.objectiveId === nid && RD.isCopyId(y[l[1]])).length), LISTS.map(() => 0));
    /* everyone else */
    const others = {};
    W.P.objectives.forEach((y) => { if (y.id !== id && y.id !== nid) others[y.id] = r2(RD.objectiveScore(y.id, em)); });
    eq(L + ': no other objective’s score moves', others, scores);
    eq(L + ': nor what a milestone, an initiative or a product reads', [].concat(W.P.kpis, W.spec['SPEC-DIV-EL'].kpis || []).map((k) => r2(RD.effectiveValue(k, [].concat.apply([], Object.keys(em).map((y) => em[y].kpis || [])), em))), spec0);
    eq(L + ': it is closed and can’t be continued again', go(RD, W, id, pick), null);
    /* later: readings, gates, orders, tiles; the closed page stays */
    const t2 = MS('2027-02-10');
    doc.kpis.filter((k) => k.objectiveId === nid && !k.pull).forEach((k, i) => doc.kpiUpdates.push({ id: 'LATE-' + i, kpiId: k.id, value: 1, timestamp: t2 }));
    doc.stageGates.forEach((g) => { if (g.objectiveId === nid && g.actualDate == null) g.actualDate = D('2027-02-01'); });
    doc.keyResults.forEach((k) => { if (k.objectiveId === nid) { k.progress = 100; (k.steps || []).forEach((s) => { s.completion = 100; }); } });
    Object.keys(W.orders.orders).forEach((k) => { const y = W.orders.orders[k]; y.shipments = [{ id: 'late', on: D('2027-02-02'), lines: (y.lines || []).map((l) => ({ lineId: l.id, qty: l.qty })) }]; y.receivedOn = D('2027-01-15'); });
    doc.boards.forEach((b) => { if (b.objectiveId === nid) b.tiles = []; });
    if (id !== FC2) W.fc.kpiUpdates.push({ id: 'LATE-C', kpiId: 'KPI-CHILD', value: 10, timestamp: t2 });
    W.today = D('2027-03-01');
    eq(L + ': whatever happens in Q1, the closed page stays', page(RD, W, id), before);
    W.today = TODAY;
  });

  /* ---------------------------------------------------------------- the parts, by hand, on Fuel Cell's roll-to-roll line */
  {
    const W = world(RD), fc = W.fc; watch(RD, W);
    const orderGate = (oid) => fc.stageGates.filter((g) => g.orderId === oid);
    const n36 = orderGate('ord-1036').length, n41 = orderGate('ord-1041').length, set41 = orderGate('ord-1041')[0].setId;
    eq('two orders in one workstream', [n36 > 1, n41 > 1, orderGate('ord-1036')[0].setId === set41], [true, true, true]);
    orderGate('ord-1041')[0].actualDate = D('2026-10-20');
    const res = go(RD, W, FC, ['KR-FC-2026Q4-01-1']), nid = res.id, set = (id) => fc.stageGateSets.find((s) => s.id === id);
    eq('the order shipped stays, the open one goes whole, its passed gate too', [W.orders.orders['ord-1036'].deliveringObjectiveId, W.orders.orders['ord-1041'].deliveringObjectiveId, orderGate('ord-1036').every((g) => g.objectiveId === FC), orderGate('ord-1041').length, orderGate('ord-1041').every((g) => g.objectiveId === nid)], [FC, nid, true, n41, true]);
    eq('both keep their workstream: the live one goes, the closed objective has its copy', [set(set41).objectiveId, orderGate('ord-1036')[0].setId, set(set41 + '~' + Q4).objectiveId], [nid, set41 + '~' + Q4, FC]);
    const b = ORD.bound(W.orders.orders['ord-1041'], fc);
    eq('the orders engine finds one gate a step, all on the new objective', [b.gates.length, Object.keys(b.gateOf).length, b.gates.every((g) => g.objectiveId === nid), fc.boards.find((x) => x === b.board).objectiveId], [n41, n41, true, nid]);
    eq('and nothing to redo there', ORD.previewTracking(W.orders.orders['ord-1041'], fc, ORD.normRule(W.orders.tracking[nid]['from-stock'], W.orders.orders['ord-1041'].steps), { objectiveId: nid, today: TODAY, todayIso: '2027-01-04', P: W.P, users: [] }).same, true);
    eq('the way it tracks orders goes with it', [!!W.orders.tracking[nid], !!W.orders.tracking[FC]], [true, true]);
    const h = W.orders.orders['ord-1041'].history; eq('the order says so in its history', [h[h.length - 1].what, h[h.length - 1].by, W.orders.orders['ord-1041'].changedAt], ['Its delivering objective closed for Q4 2026 and goes on in Q1 2027', 'corey@celadyne.com', 1000]);
    const g3 = fc.stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-3'), c3 = fc.stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-3~' + Q4), og = orderGate('ord-1041').find((g) => g.actualDate == null), was = clone(STATE['EXEC-DIV-FC'].stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-3'));
    eq('an unfinished gate moves 13 weeks, its commitment with it; the copy has the old date', [g3.plannedDate - was.plannedDate, g3.baselineDate === g3.plannedDate, c3.plannedDate, c3.baselineDate], [91, true, was.plannedDate, was.plannedDate]);
    eq('an order’s gate keeps the order’s date', og.plannedDate, fc.stageGates.find((g) => g.id === og.id + '~' + Q4).plannedDate);
    eq('a gate of another objective still waits on it; its dependency too', [fc.stageGateEdges.some((e) => e.fromGate === g3.id && e.toGate === 'SG-FC-2026Q4-02-1'), fc.dependencies.find((d) => d.objectiveId === FC2).src.id], [true, g3.id]);
    eq('the closed objective’s arrows are its own', fc.stageGateEdges.filter((e) => e.toGate === c3.id).map((e) => [e.fromGate, e.lagDays]), [['SG-FC-2026Q4-01-1', 3]]);
    const bd = fc.boards.find((x) => x.id === 'BRD-FC'), bc = fc.boards.find((x) => x.id === 'BRD-FC~' + Q4), openTile = b.tile.id;
    eq('the board: unfinished tiles go, the backlog’s and the order’s among them', [bd.objectiveId, bd.tiles.map((t) => t.id).sort(), bc.tiles.length], [nid, ['t2', 't3', openTile].sort(), 6]);
    eq('its columns are its own', [bd.columns[0].gate_id, bc.columns[0].gate_id], ['BRD-FC/a', 'BRD-FC~2026Q4/a']);
    eq('RAID: open entries go, with their numbers; the next number goes on', [fc.issues.filter((x) => x.objectiveId === nid).map((x) => x.no), fc.issues.filter((x) => x.objectiveId === FC).map((x) => x.no), RD.raidNextNo(fc, 'i', nid), fc.assumptions.filter((x) => x.objectiveId === nid).length, fc.dependencies.filter((x) => x.objectiveId === nid).length, fc.risks.filter((x) => x.objectiveId === nid).length], [[2], [1, 2, 3], 4, 1, 1, 1]);
    const ic = fc.issues.find((x) => x.objectiveId === FC && x.no === 2), il = fc.issues.find((x) => x.objectiveId === nid);
    eq('an entry names its own objective’s gates and key results', [il.blocks, ic.blocks], [['KR-FC-2026Q4-01-1', 'SG-FC-2026Q4-01-3'], ['KR-FC-2026Q4-01-1~2026Q4', 'SG-FC-2026Q4-01-3~2026Q4']]);
    eq('logic trees: the one under way goes', [fc.etbTrees[nid].trees.map((t) => [t.tid, t.project_id === nid]), fc.etbTrees[nid].activeTid, fc.etbTrees[FC].trees.map((t) => [t.tid, !!t.went, t.project_id === FC])], [[['t_open', true]], 't_open', [['t_done', false, true], ['t_open', true, true]]]);
    eq('Plan history stays with the closed one, about its own gates', [RD.planVersionsOf(fc, FC).length, RD.planVersionsOf(fc, nid).length, RD.planVersionsOf(fc, FC)[1].snapshot.gates.every((g) => fc.stageGates.some((y) => y.id === g.id && y.objectiveId === FC))], [2, 0, true]);
    const kc = fc.kpis.find((k) => k.id === 'KPI-FC-2026Q4-01-1-1~' + Q4);
    eq('a copied KPI stands alone', [kc.linkParent, !!kc.pull, kc.final.day], [null, false, TODAY]);
    const wait = go(RD, W, FC2, []); eq('a dependency follows too, when its own objective goes on', fc.dependencies.filter((d) => d.what === 'The full-roll map').map((d) => [d.objectiveId, d.src.id]), [[FC2, g3.id], [wait.id, g3.id]]);
  }

  {
    const W = world(RD), el = W.el; watch(RD, W);
    const nid = go(RD, W, EL).id, st = (id) => el.keyResults.find((k) => k.id === id).steps.map((s) => [s.name, s.due, s.completion]);
    eq('a key result’s steps: the unfinished one moves 13 weeks; a finished one and an order’s don’t', st('KR-EL-STEPS'), [['PO-1038 shipped', '2026-11-20', 0], ['Crates', '2027-03-11', 40], ['Labels', '2026-11-10', 100]]);
    eq('the closed one’s keep their dates', st('KR-EL-STEPS~' + Q4).map((x) => x[1]), ['2026-11-20', '2026-12-10', '2026-11-10']);
    const X = world(RD); watch(RD, X); go(RD, X, EL, null, { end: obj(X, EL).plannedEnd }); eq('the same end: no date moves', X.el.keyResults.find((k) => k.id === 'KR-EL-STEPS').steps[1].due, '2026-12-10');
  }

  /* ---------------------------------------------------------------- KPIs that pull: since the quarter they began in */
  {
    const W = world(RD), el = W.el; watch(RD, W);
    const kp = () => [].concat.apply([], Object.keys(W.docs).map((k) => W.docs[k].kpis)), val = (id) => r2(RD.effectiveValue(el.kpis.find((k) => k.id === id), kp(), emOf(RD, W)));
    const sent = W.orders.orders['ord-1042'];
    sent.agreement = { answer: 'agree', shipOn: D('2026-12-10'), on: D('2026-10-14'), approval: { state: 'approved' } }; sent.steps.forEach((s) => { if (s.done === 'manual') s.doneOn = D('2026-12-09'); }); sent.shipments = [{ id: 's', on: D('2026-12-10'), lines: sent.lines.map((l) => ({ lineId: l.id, qty: l.qty })) }];
    const v0 = val('KPI-EL-ORD'), nid = go(RD, W, EL).id, k = el.kpis.find((x) => x.id === 'KPI-EL-ORD');
    eq('an order shipped in Q4 stays with the closed one', [sent.deliveringObjectiveId, v0 > 0], [EL, true]);
    eq('it counts since Q4 2026', [k.pull.scope.quarter, k.pull.scope.since, val('KPI-EL-ORD')], ['current', Q4, v0]);
    const o = clone(W.orders.orders['ord-1038']); o.id = 'ord-new'; o.no = 2000; o.receivedOn = D('2027-01-12'); o.deliveringObjectiveId = nid; W.orders.orders['ord-new'] = o; W.today = D('2027-01-20');
    const worth = o.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
    eq('a Q1 order adds to it', val('KPI-EL-ORD'), r2(v0 + worth));
    eq('not to the closed one', val('KPI-EL-ORD~' + Q4), v0);
    const fresh = Object.assign(clone(k), { id: 'KPI-FRESH' }); delete fresh.pull.scope.since; el.kpis.push(fresh);
    eq('a new KPI on the new objective starts with Q1', val('KPI-FRESH'), r2(worth));
    const past = Object.assign(clone(k), { id: 'KPI-PAST' }); past.pull.scope.quarter = ''; el.kpis.push(past);
    ok('any time: with what the closed one delivered too', val('KPI-PAST') >= v0 + worth);
  }

  /* ---------------------------------------------------------------- finished work counts once */
  {
    const W = world(RD), fc = W.fc; watch(RD, W);
    const count = (each, measure, states, q, extra) => { const k = { id: '', objectiveId: 'OBJ-FC-2027Q1-01', hostType: 'keyResult', hostId: 'x', statistic: states ? 'count' : 'count', targetType: 'statistical', direction: 'up', target: 1, pull: Object.assign({ v: 1, each: each, measure: measure, states: states || [], window: 'd90', follow: true, exclude: [], scope: { div: 'DIV-FC', quarter: q, proj: '', owner: '', narrow: '' } }, extra || {}) }; const r = RD.pulledResult(k, { portfolio: W.P, docs: W.docs, spec: W.spec, orders: W.orders, today: TODAY, todayIso: '2027-01-04' }, { fresh: true }); return [r.items.length, r.value]; };
    const q = [['gate', 'onTime', ['ontime', 'late', 'overdue']], ['tile', 'finished', ['finished', 'open']], ['tile', 'finished', ['finished']], ['experiment', 'expStatus', ['planned', 'in_progress', 'complete']], ['experiment', 'expStatus', ['complete']], ['tree', 'treeOutcome', ['success', 'pause', 'stop', 'open']]];
    const a = q.map((x) => count(x[0], x[1], x[2], '')), narrow = { scope: { div: 'DIV-FC', quarter: '', proj: '', owner: '', narrow: 'BRD-FC' } }, bn = count('tile', 'finished', ['finished', 'open'], '', narrow);
    const picked = { follow: false, items: ['BRD-FC/t1', 'BRD-FC/t2'] }, pk = count('tile', 'finished', ['finished', 'open'], '', picked);
    fc.stageGates.filter((g) => g.orderId === 'ord-1041')[0].actualDate = D('2026-10-20');
    const g0 = count('gate', 'onTime', ['ontime', 'late'], '');
    go(RD, W, FC); go(RD, W, FC2);
    eq('gates, tiles, experiments and trees, over every quarter: as many as before', q.slice(1).map((x) => count(x[0], x[1], x[2], '')), a.slice(1));
    eq('a gate passed in Q4 counts once', count('gate', 'onTime', ['ontime', 'late'], ''), g0);
    eq('and in Q4', count('gate', 'onTime', ['ontime', 'late'], Q4)[1], g0[1]);
    eq('a board picked: its finished tiles and the rest', count('tile', 'finished', ['finished', 'open'], '', narrow), bn);
    eq('tiles picked by hand: the same ones', count('tile', 'finished', ['finished', 'open'], '', picked)[1], pk[1]);
  }

  /* ---------------------------------------------------------------- layered objectives */
  {
    const sc = (W, id) => r2(RD.objectiveScore(id, emOf(RD, W))), par = (W, id) => obj(W, id).parent;
    const W = layer(world(RD)); watch(RD, W);
    const s0 = { up: sc(W, 'OBJ-UP'), fc: sc(W, FC), yr: sc(W, 'OBJ-YR') }, raw = clone(all(W));
    eq('above: measured by one, fed by the other', [r2(RD.keyResultScore('KR-UP-1', emOf(RD, W))), RD.keyResultScore('KR-UP-2', emOf(RD, W)) != null, s0.yr], [s0.fc, true, s0.up]);
    const a = go(RD, W, FC, ['KR-FC-2026Q4-01-1']).id;
    eq('one below goes on first: the one above still counts what it closed with', [sc(W, 'OBJ-UP'), par(W, FC), par(W, a)], [s0.up, { objectiveId: 'OBJ-UP', direct: 'KR-UP-1' }, { objectiveId: 'OBJ-UP' }]);
    const a2 = go(RD, W, FC2, ['KR-FC-WORK']).id;
    eq('and with the one that feeds it', [sc(W, 'OBJ-UP'), par(W, FC2), par(W, a2)], [s0.up, { objectiveId: 'OBJ-UP', feeds: [{ kpiId: 'KPI-CHILD~2026Q4', krId: 'KR-UP-2' }] }, { objectiveId: 'OBJ-UP' }]);
    sound(RD, W, W.fc, 'layered, the ones below gone on');
    const pUp = page(RD, W, 'OBJ-UP'), u = go(RD, W, 'OBJ-UP').id;
    sound(RD, W, W.fc, 'layered, the one above gone on');
    eq('its closed page keeps what each key result scored', page(RD, W, 'OBJ-UP'), pUp);
    eq('the one above goes on: its new one counts the new ones', [par(W, a), par(W, a2), sc(W, 'OBJ-UP')], [{ objectiveId: u, direct: 'KR-UP-1' }, { objectiveId: u, feeds: [{ kpiId: 'KPI-CHILD', krId: 'KR-UP-2' }] }, s0.up]);
    eq('so it starts where the new one below does', r2(RD.keyResultScore('KR-UP-1', emOf(RD, W))), sc(W, a));
    eq('the closed ones keep their places in Q4', [par(W, FC), par(W, FC2)], [{ objectiveId: 'OBJ-UP', direct: 'KR-UP-1~2026Q4' }, { objectiveId: 'OBJ-UP', feeds: [{ kpiId: 'KPI-CHILD~2026Q4', krId: 'KR-UP-2~2026Q4' }] }]);
    eq('one above in another quarter counts the new one at once', [par(W, u), par(W, 'OBJ-UP'), sc(W, 'OBJ-YR')], [{ objectiveId: 'OBJ-YR', direct: 'KR-YR-1' }, { objectiveId: 'OBJ-YR' }, sc(W, u)]);
    RD.takeBackObjective(W.P, W.fc, W.orders, 'OBJ-UP', {});
    eq('the one above taken back: the closed ones measure it again, their new ones wait', [par(W, FC), par(W, FC2), par(W, a), par(W, a2)], [{ objectiveId: 'OBJ-UP', direct: 'KR-UP-1' }, { objectiveId: 'OBJ-UP', feeds: [{ kpiId: 'KPI-CHILD~2026Q4', krId: 'KR-UP-2' }] }, { objectiveId: 'OBJ-UP' }, { objectiveId: 'OBJ-UP' }]);
    [FC2, FC].forEach((id) => RD.takeBackObjective(W.P, docOf(W, id), W.orders, id, {}));
    eq('taken back, last first: as it was', strip(all(W)), strip(raw));
    const X = layer(world(RD)), rawX = clone(all(X)); watch(RD, X);
    const u2 = go(RD, X, 'OBJ-UP').id;
    eq('the one above first: those below follow their key results, still open in Q4', [par(X, FC), par(X, FC2), sc(X, u2)], [{ objectiveId: u2, direct: 'KR-UP-1' }, { objectiveId: u2, feeds: [{ kpiId: 'KPI-CHILD', krId: 'KR-UP-2' }] }, s0.up]);
    const b = go(RD, X, FC).id;
    eq('then one of them goes on: it counts in its place', [par(X, b), par(X, FC), r2(RD.keyResultScore('KR-UP-1', emOf(RD, X)))], [{ objectiveId: u2, direct: 'KR-UP-1' }, { objectiveId: u2 }, sc(X, b)]);
    sound(RD, X, X.fc, 'layered, the one above first');
    [FC, 'OBJ-UP'].forEach((id) => RD.takeBackObjective(X.P, docOf(X, id), X.orders, id, {}));
    eq('and back', strip(all(X)), strip(rawX));
    const Z = layer(world(RD)); watch(RD, Z);
    const z = go(RD, Z, FC2, ['KR-FC-2026Q4-02-1']).id, zu = go(RD, Z, 'OBJ-UP').id;
    eq('a key result left behind feeds nothing in the new quarter', [par(Z, z), par(Z, FC2)], [{ objectiveId: zu }, { objectiveId: 'OBJ-UP', feeds: [{ kpiId: 'KPI-CHILD', krId: 'KR-UP-2~2026Q4' }] }]);
    const V = layer(world(RD)); watch(RD, V);
    V.fc.objectiveState.push(Object.assign({ objectiveId: FC, status: 'achieved', endedDay: TODAY }, RD.finalScore(FC, emOf(RD, V), TODAY)));
    const pv = page(RD, V, 'OBJ-UP'), vu = go(RD, V, 'OBJ-UP').id;
    eq('one below that ended in Q4 goes on counting where its key result goes', [par(V, FC), r2(RD.keyResultScore('KR-UP-1', emOf(RD, V)))], [{ objectiveId: vu, direct: 'KR-UP-1' }, s0.fc]);
    eq('and the closed one keeps the score it gave', page(RD, V, 'OBJ-UP'), pv);
    const Y = layer(world(RD)); watch(RD, Y);
    go(RD, Y, FC, ['KR-FC-2026Q4-01-1']); go(RD, Y, 'OBJ-UP'); RD.takeBackObjective(Y.P, docOf(Y, FC), Y.orders, FC, {});
    ok('taken back in the other order, it counts where the work went', JSON.stringify(par(Y, FC)) === JSON.stringify({ objectiveId: RD.continuedId('OBJ-UP', Q1), direct: 'KR-UP-1' }));
    sound(RD, Y, Y.fc, 'layered, taken back in the other order');
  }

  /* ---------------------------------------------------------------- what waits on it */
  {
    const W = world(RD); watch(RD, W);
    W.P.objectiveEdges = [{ fromObj: EL2, toObj: 'OBJ-EL-2027Q1-01', lagDays: 14 }, { fromObj: EL, toObj: EL2, lagDays: 2 }];
    const casc = () => RD.cascade(W.P, emOf(RD, W), TODAY), ms = obj(W, EL2).milestoneIds.slice(), nid = go(RD, W, EL2).id;
    eq('what waited on it waits on the new one; what it waited on, both do', W.P.objectiveEdges, [{ fromObj: nid, toObj: 'OBJ-EL-2027Q1-01', lagDays: 14 }, { fromObj: EL, toObj: EL2, lagDays: 2 }, { fromObj: EL, toObj: nid, lagDays: 2 }]);
    const c = casc();
    ok('so it starts after the new one’s projected end', c.objectiveProjectedEnd['OBJ-EL-2027Q1-01'] >= c.objectiveProjectedEnd[nid] + 14);
    W.P.objectiveEdges = []; const c2 = casc();
    eq('the closed one’s forecast is history, not later than its plan', [c2.objectiveScheduleSlip[EL2], ISO(c2.objectiveProjectedEnd[EL2]), W.el.stageGates.filter((g) => g.objectiveId === EL2 && g.actualDate == null).every((g) => c2.gateEffective[g.id] === g.plannedDate)], [null, '2026-12-31', true]);
    /* any ending: its milestone and what waits on it count from the day it ended, not from today */
    { const X = world(RD); watch(RD, X); const o = obj(X, EL), late = () => RD.cascade(X.P, emOf(RD, X), D('2027-03-01')).objectiveProjectedEnd[EL];
      ok('open, an unpassed gate moves it on every day', late() >= D('2027-03-01')); X.el.objectiveState.push({ objectiveId: EL, status: 'abandoned', endedDay: D('2026-12-31') }); eq('ended, it is done with', ISO(late()), '2026-12-31'); X.el.objectiveState[X.el.objectiveState.length - 1].endedDay = null; eq('with no day, its planned end', late(), o.plannedEnd); }
    eq('its milestones are the new one’s too, those reached left out', obj(W, nid).milestoneIds, ms.filter((m) => W.P.milestones.find((y) => y.id === m).completedDate == null));
  }

  /* ---------------------------------------------------------------- taken back */
  [[EL, ['KR-EL-2026Q4-01-1', 'KR-EL-ORD', 'KR-EL-STEPS']], [FC, ['KR-FC-2026Q4-01-1']], [EL2, null], [BD, null], [FC2, []]].forEach((x) => {
    const W = world(RD), id = x[0]; watch(RD, W);
    const raw = strip(all(W)), nid = go(RD, W, id, x[1]).id;
    eq(id + ': it can be taken back', RD.takeBackWhy(W.P, docOf(W, id), id), '');
    eq(id + ': the new one is gone', [RD.takeBackObjective(W.P, docOf(W, id), W.orders, id, { by: 'corey@celadyne.com', at: 2000 }), !!obj(W, nid)], [nid, false]);
    eq(id + ': taken back, everything is as it was', strip(all(W)), raw);
  });
  {
    const W = world(RD), fc = W.fc; watch(RD, W);
    const nid = go(RD, W, FC).id, g3 = fc.stageGates.find((g) => g.id === 'SG-FC-2026Q4-01-3'), g4 = fc.stageGates.find((g) => g.objectiveId === nid && g.id !== g3.id && !g.orderId);
    /* January's work on the new one */
    fc.keyResults.push({ id: 'KR-NEW', objectiveId: nid, statement: 'New in Q1', trackingType: 'percentage', progress: 5 });
    fc.kpiUpdates.push({ id: 'U-NEW', kpiId: 'KPI-FC-2026Q4-01-1-1', value: 1.6, timestamp: MS('2027-01-05') });
    g3.plannedDate = D('2027-02-02'); fc.boards.find((b) => b.id === 'BRD-FC').tiles.push({ id: 't9', name: 'New tile', lane: 'l', col: 'a' });
    fc.boards.find((b) => b.id === 'BRD-FC').tiles = fc.boards.find((b) => b.id === 'BRD-FC').tiles.filter((t) => t.id !== 't3');
    RD.raidAdd(fc, 'i', nid, { title: 'New issue', status: 'open' });
    fc.etbTrees[nid].trees.push({ tid: 't_done', name: 'New tree', project_id: nid, experiments: {} });
    const o = clone(W.orders.orders['ord-1041']); o.id = 'ord-q1'; o.deliveringObjectiveId = nid; W.orders.orders['ord-q1'] = o;
    RD.takeBackObjective(W.P, fc, W.orders, FC, {});
    sound(RD, W, fc, 'taken back after a day’s work');
    eq('what was added since comes along', [fc.keyResults.some((k) => k.id === 'KR-NEW' && k.objectiveId === FC), fc.kpiUpdates.some((u) => u.id === 'U-NEW'), W.orders.orders['ord-q1'].deliveringObjectiveId, fc.issues.filter((i) => i.objectiveId === FC).map((i) => i.no), fc.etbTrees[FC].trees.map((t) => [t.tid, t.name, t.project_id === FC]), fc.boards.find((b) => b.id === 'BRD-FC').tiles.map((t) => t.id).filter((t) => !/^tile-ord/.test(t))],
      [true, true, FC, [1, 2, 3, 4], [['t_done', 'Die swell', true], ['t_open', 'Drift', true], ['t_2', 'New tree', true]], ['t1', 't2', 't4', 't9']]);
    eq('a date changed since stays; the others go back', [ISO(g3.plannedDate), g4.plannedDate], ['2027-02-02', STATE['EXEC-DIV-FC'].stageGates.find((g) => g.id === g4.id).plannedDate]);
    eq('it is open again', [RD.objectiveEndState(fc.objectiveState, FC), obj(W, FC).continuedIn], [null, undefined]);
    /* what stops it */
    const m = go(RD, W, FC).id;
    fc.objectiveState.push({ objectiveId: m, status: 'achieved', endedDay: 1 }); eq('not once the new one has ended', [RD.takeBackWhy(W.P, fc, FC), RD.takeBackObjective(W.P, fc, W.orders, FC, {})], ['ended', null]);
    fc.objectiveState.pop(); fc.planVersions.push({ id: 'PV-n', objectiveId: m, v: 1, snapshot: RD.capturePlanSnapshot(fc, W.P, m) }); eq('nor once its plan is locked or revised', RD.takeBackWhy(W.P, fc, FC), 'planned');
    fc.planVersions.pop(); W.P.objectives.splice(W.P.objectives.indexOf(obj(W, m)), 1); eq('nor once it was deleted', RD.takeBackWhy(W.P, fc, FC), 'gone');
    eq('one that never went on', RD.takeBackWhy(W.P, fc, FC2), 'none');
  }

  /* ---------------------------------------------------------------- twice: Q4 to Q1, Q1 to Q2 */
  {
    const W = world(RD), fc = W.fc; watch(RD, W);
    const a = go(RD, W, FC).id, p4 = page(RD, W, FC);
    W.today = D('2027-04-05');
    const p1 = page(RD, W, a), b = go(RD, W, a, null, { quarter: '2027Q2' }).id;
    sound(RD, W, fc, 'continued twice');
    eq('both closed pages stay as they were', [page(RD, W, FC), page(RD, W, a)], [p4, p1]);
    eq('the work keeps its ids the whole way', krsOf(fc, b).map((k) => k.id), ['KR-FC-2026Q4-01-1', 'KR-FC-2026Q4-01-2']);
    eq('copies by the quarter they closed', krsOf(fc, a).map((k) => k.id), ['KR-FC-2026Q4-01-1~2027Q1', 'KR-FC-2026Q4-01-2~2027Q1']);
    RD.takeBackObjective(W.P, fc, W.orders, a, {});
    eq('the last taken back leaves the first', [page(RD, W, FC), page(RD, W, a)], [p4, p1]);
  }

  /* ---------------------------------------------------------------- an ended objective keeps what it read (stampFinals) */
  {
    const W = world(RD), el = W.el; watch(RD, W);
    const before = page(RD, W, EL), em = emOf(RD, W), fin = RD.finalScore(EL, em, TODAY);
    RD.stampFinals(el, EL, em, TODAY);
    eq('only KPIs that read orders, other work or a linked KPI keep it', el.kpis.filter((k) => k.final).map((k) => k.id), ['KPI-EL-ORD']);
    eq('open, they still read live', r2(RD.effectiveValue(el.kpis.find((k) => k.id === 'KPI-EL-ORD'), el.kpis, em)), before.krs[3][2][0][4]);
    el.objectiveState.push(Object.assign({ objectiveId: EL, status: 'achieved', endedDay: TODAY }, fin));
    Object.keys(W.orders.orders).forEach((k) => { W.orders.orders[k].deliveringObjectiveId = EL2; });
    const now = page(RD, W, EL); eq('ended, they read what they had', [now.score, now.krs.map((k) => [k[1], k[2]])], [before.score, before.krs.map((k) => [k[1], k[2]])]);
    el.objectiveState.pop();
    ok('reopened, they read again', JSON.stringify(page(RD, W, EL).krs[3][2]) !== JSON.stringify(before.krs[3][2]));
    RD.clearFinals(el, EL); eq('and it is cleared', el.kpis.filter((k) => k.final).length, 0);
  }

  /* ---------------------------------------------------------------- its id; continued, but only the plan was saved */
  {
    eq('its id says where it began, and follows from the old one alone', [['OBJ-FC-2026Q4-01', Q1], ['OBJ-FC-2027Q1-C26Q4-01', '2027Q2'], ['OBJ-FC-2027Q1-01', '2027Q2'], ['OBJ-FC-1', Q1], ['OBJ-FC-1-C2027Q1', '2027Q2']].map((x) => RD.continuedId(x[0], x[1])),
      ['OBJ-FC-2027Q1-C26Q4-01', 'OBJ-FC-2027Q2-C26Q4-01', 'OBJ-FC-2027Q2-C27Q1-01', 'OBJ-FC-1-C2027Q1', 'OBJ-FC-1-C2027Q2']);
    eq('the next objective added to the quarter takes the next number', RD.allocId('objective', 'DIV-FC', ['OBJ-FC-2027Q1-C26Q4-01', 'OBJ-FC-2027Q1-01'], { quarter: Q1 }), 'OBJ-FC-2027Q1-02');
    [[FC, false], [EL2, false], [FC, true], [FC2, true], ['OBJ-UP', true]].forEach(([id, lay]) => {
      const M0 = lay ? layer(world(RD)) : world(RD);
      M0.P.objectiveEdges = (M0.P.objectiveEdges || []).concat([{ fromObj: id, toObj: 'OBJ-EL-2027Q1-01', lagDays: 7 }, { fromObj: EL, toObj: id, lagDays: 1 }]);
      const mk = () => { const W = clone({ P: M0.P, docs: M0.docs, spec: M0.spec, orders: M0.orders, today: M0.today }); watch(RD, W); return W; };
      const A = mk(); go(RD, A, id, null, { end: D('2027-02-26'), note: 'First try' });
      const B = mk(); B.P = A.P; watch(RD, B);                                    // the plan went in, the rest didn't
      ok(id + ': it is still open', !RD.objectiveEndState(docOf(B, id).objectiveState, id));
      const b = go(RD, B, id), F2 = mk(), f = go(RD, F2, id);
      eq(id + (lay ? ', layered' : '') + ': continued again, it is as if it was the first time', [b.id, strip(all(B))], [f.id, strip(all(F2))]);
      eq(id + ': and one objective, not two', B.P.objectives.filter((o) => o.continues === id).length, 1);
      /* the plan and the orders went in, and its division's document was refused: someone had ended it another way (kit/safe.js) */
      const G = mk(), g0 = JSON.stringify([G.P, G.orders]), nu = go(RD, G, id).id, lines = [];
      Object.keys(G.orders.orders).forEach((k) => (G.orders.orders[k].history || []).forEach((h) => { if (/^h-(deliver|sales)-/.test(h.id)) lines.push(h.id); }));
      ok(id + ': a line in an order handed over is named by where it goes', lines.every((h) => h === 'h-deliver-' + nu || h === 'h-sales-' + nu));
      const bare = (x) => { const y = clone(x); Object.keys(y[1].orders).forEach((k) => { delete y[1].orders[k].changedAt; delete y[1].orders[k].changedBy; }); return y; };
      eq(id + ': let go of, the plan and the orders are as they were', [RD.undoContinue(G.P, G.orders, id, nu), bare([G.P, G.orders])], [true, bare(JSON.parse(g0))]);
      eq(id + ': with nothing to let go of, nothing happens', [RD.undoContinue(G.P, G.orders, id, nu), RD.undoContinue(G.P, null, id, nu), RD.undoContinue(null, null, id, nu)], [false, false, false]);
    });
    /* handed over, taken back and handed over again: a line each time, and no two of one name */
    { const T = world(RD); watch(RD, T); go(RD, T, FC); RD.takeBackObjective(T.P, T.fc, T.orders, FC, {}); go(RD, T, FC); const ids = T.orders.orders['ord-1041'].history.map((h) => h.id); eq('a line for each time an order is handed over, each with its own name', [ids.length, new Set(ids).size, ids.filter((x) => /^h-deliver-/.test(x)).length], [6, 6, 3]); }
    const W = world(RD); watch(RD, W); W.P.objectives.push({ id: RD.continuedId(FC, Q1), divisionId: 'DIV-FC', quarter: Q1, statement: 'Someone’s' });
    eq('a name that is taken after all gets a number', go(RD, W, FC).id, RD.continuedId(FC, Q1) + '.2');
  }

  /* ---------------------------------------------------------------- refused */
  {
    const W = world(RD); watch(RD, W);
    const no = (id, extra) => { const raw = JSON.stringify(all(W)); const r = go(RD, W, id, null, extra); return [r, JSON.stringify(all(W)) === raw]; };
    eq('one of the current quarter doesn’t continue in it', no('OBJ-FC-2027Q1-01'), [null, true]);
    eq('nor into an earlier one', no(FC, { quarter: '2026Q3' }), [null, true]);
    eq('nor into none', no(FC, { quarter: '' }), [null, true]);
    eq('nor one that isn’t there', RD.continueObjective(W.P, W.fc, W.orders, 'OBJ-NO', { quarter: Q1, krIds: [], day: TODAY, em: emOf(RD, W) }), null);
    const noOrders = RD.continueObjective(W.P, W.fc, null, FC, { quarter: Q1, krIds: ['KR-FC-2026Q4-01-1'], day: TODAY, em: emOf(RD, W) });
    ok('without the Orders document it goes on all the same', noOrders);
  }

  if (deep) fuzz(RD);
}
/* the documents without what an order's own history says of the trip, and a one-tree bag as the pages read it */
function strip(x) {
  const y = clone(x);
  Object.keys(y.orders.orders).forEach((k) => { const o = y.orders.orders[k]; delete o.changedAt; delete o.changedBy; o.history = (o.history || []).filter((h) => !/objective closed for|objective, which is open again/.test(h.what)); });
  Object.keys(y.docs).forEach((k) => { const d = y.docs[k]; Object.keys(d.etbTrees || {}).forEach((o) => { const b = d.etbTrees[o]; if (b && !Array.isArray(b.trees)) d.etbTrees[o] = { schema: 2, trees: [Object.assign({}, b, { tid: b.tid || 't_main', name: b.name || 'Main' })], activeTid: b.tid || 't_main' }; });
    Object.keys(d.etbTrees || {}).forEach((o) => { d.etbTrees[o].trees = d.etbTrees[o].trees.map((t) => { const z = {}; Object.keys(t).sort().forEach((f) => { z[f] = t[f]; }); return z; }); }); });
  if (y.orders.tracking && !Object.keys(y.orders.tracking).length) delete y.orders.tracking;
  return y;
}
/* any state the documents can be in: gates passed or not, tiles anywhere, entries open or closed, readings added, links
   between objectives; any key results picked, the objectives in any order; then all taken back, last first */
function fuzz(RD) {
  let seed = 20261222; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let n = 0; n < 60; n++) {
    const W = rnd() < 0.5 ? world(RD) : layer(world(RD)); watch(RD, W);
    Object.keys(W.docs).forEach((dv) => {
      const d = W.docs[dv];
      d.stageGates.forEach((g) => { if (!g.orderId) g.actualDate = rnd() < 0.5 ? null : g.plannedDate + Math.floor(rnd() * 9) - 4; });
      d.boards.forEach((b) => b.tiles.forEach((t) => { if (!t.orderId && rnd() < 0.5) t.col = pick(b.columns).id; }));
      d.issues.forEach((x) => { x.status = pick(['open', 'progress', 'resolved']); }); d.assumptions.forEach((x) => { x.status = pick(['check', 'holds', 'wrong']); }); d.risks.forEach((x) => { x.status = pick(['open', 'resolved', 'mitigating']); });
      d.keyResults.forEach((k) => { if (k.trackingType === 'percentage') k.progress = Math.floor(rnd() * 101); });
      d.kpis.forEach((k) => { if (!k.pull && rnd() < 0.4) d.kpiUpdates.push({ id: 'F-' + n + '-' + k.id, kpiId: k.id, value: Math.round(rnd() * 1000) / 10, timestamp: MS('2026-12-0' + (1 + Math.floor(rnd() * 9))) }); });
    });
    const raw = strip(all(W)), open = W.P.objectives.filter((o) => o.quarter === Q4 && !RD.objectiveEndState(docOf(W, o.id).objectiveState, o.id)).map((o) => o.id).sort(() => rnd() - 0.5), done = [], pages = {};
    const sizes = () => Object.keys(W.docs).map((dv) => LISTS.map((l) => W.docs[dv][l[0]].filter((x) => !RD.isCopyId(x[l[1]])).length).join());
    const live0 = sizes();
    for (const id of open.slice(0, 1 + Math.floor(rnd() * open.length))) {
      const ks = krsOf(docOf(W, id), id).map((k) => k.id).filter(() => rnd() < 0.7), p = page(RD, W, id), up = W.P.objectives.filter((o) => o.quarter === Q4 && o.id !== id).map((o) => [o.id, r2(RD.objectiveScore(o.id, emOf(RD, W)))]);
      const res = go(RD, W, id, ks);
      if (!res) { eq('fuzz ' + n + ': ' + id + ' continues', false, true); continue; }
      done.push(id); pages[id] = p;
      eq('fuzz ' + n + ': ' + id + ', every closed page as it was', done.map((x) => JSON.stringify(page(RD, W, x)) === JSON.stringify(pages[x])), done.map(() => true));
      const now = {}; W.P.objectives.forEach((o) => { now[o.id] = r2(RD.objectiveScore(o.id, emOf(RD, W))); });
      eq('fuzz ' + n + ': ' + id + ', no other Q4 score moves', up.filter((x) => now[x[0]] !== x[1]), []);
      sound(RD, W, docOf(W, id), 'fuzz ' + n + ' ' + id);
    }
    eq('fuzz ' + n + ': no live record made or lost', sizes(), live0);
    done.slice().reverse().forEach((id) => RD.takeBackObjective(W.P, docOf(W, id), W.orders, id, {}));
    eq('fuzz ' + n + ': all taken back, as it was', JSON.stringify(strip(all(W))) === JSON.stringify(raw), true);
  }
}

module.exports = { world: world, layer: layer, page: page, ORD: ORD };
if (require.main === module) {
  checks(loadRD(RD_SRC), true);
  /* ---------------------------------------------------------------- mutants: small breaks these checks must catch */
  const MUTANTS = [
    ['continued isn’t an end', "continued: 'Continued' };", "goneon: 'Continued' };"],
    ['a Q4 key result starts over on January 1', 'if (own && own < now) now = own;', ''],
    ['a carried KPI starts over', 'if (!sc.since) sc.since = from;', ''],
    ['its earlier orders are forgotten', '&& !(sc.since && pullBefore(kpi.objectiveId, sc.since, src)[at])', ''],
    ['a copied KPI reads on', "if(kpi.final && typeof kpi.final==='object' && (isCopyId(kpi.id) || finalOf(kpi.objectiveId, execDocs))){", 'if(false){'],
    ['a stamped KPI reads its old value while open', '(isCopyId(kpi.id) || finalOf(kpi.objectiveId, execDocs))){', 'true){'],
    ['readings aren’t copied', 'if (u && kpiCopy[u.kpiId]) {', 'if (false) {'],
    ['the copy goes after the live one', 'out.push(copyOf ? copyOf(x) : remap(clone(x))); if (fix) fix(x); x.objectiveId = id; }\n        out.push(x);', 'if (fix) fix(x); x.objectiveId = id; out.push(x); out.push(copyOf ? copyOf(Object.assign({}, x, { objectiveId: objId })) : remap(clone(Object.assign({}, x, { objectiveId: objId })))); }\n        else out.push(x);'],
    ['passed gates go too', 'known(g) ? ords[g.orderId] : g.actualDate == null', 'known(g) ? ords[g.orderId] : true'],
    ['an order’s passed gate stays behind', 'known(g) ? ords[g.orderId] : g.actualDate == null', 'g.actualDate == null'],
    ['a shipped order goes', "if (dl && orderOpenFor(o, 'delivers'))", 'if (dl)'],
    ['the gates that stay lose their workstream', "ids[g.setId]) g.setId = ids[g.setId];", "ids[g.setId]) g.setId = g.setId;"],
    ['finished tiles go', '!tileFinished(b, t)', 'true'],
    ['resolved issues go', "return mine(x) && x.status !== 'resolved'; });\n    out.dependencies", "return mine(x); });\n    out.dependencies"],
    ['RAID numbers start over', 'doc.raidSeq[id] = clone(doc.raidSeq[objId]);', ''],
    ['ended trees go', '&& !pullTreeEnd(t); });\n    out.stays.trees', '; });\n    out.stays.trees'],
    ['dates stay', 'if (g.plannedDate != null) g.plannedDate += shift;', ''],
    ['an order’s gate moves with the plan', 'if (g.actualDate != null || g.orderId) return;\n      var w', 'if (g.actualDate != null) return;\n      var w'],
    ['an old commitment stays on a moved gate', 'if (g.locked && g.plannedDate != null) g.baselineDate = g.plannedDate; else delete g.baselineDate;', ''],
    ['steps keep their dates', 's.due = to; }', '}'],
    ['the score isn’t kept under the copies', 'krs[ids[k] || k] = fin.krs[k]', 'krs[k] = fin.krs[k]'],
    ['Plan history names gates that left', 'v.snapshot = remap(v.snapshot);', '{}'],
    ['what waited on it is let go', 'if (e.fromObj === objId) e.fromObj = id;', ''],
    ['the one above loses what was closed', "if (upObj && upObj.quarter === q && !endedAnywhere(upObj, em, doc))", 'if (false)'],
    ['the one below doesn’t follow', "under(y, link.direct ? { objectiveId: id, direct: link.direct } : { objectiveId: id, feeds: link.feeds }); return; }", 'return; }'],
    ['the new one below isn’t counted', "      under(next, par);", ""],
    ['a KPI left behind feeds the next quarter', "return !!k && k.objectiveId === next.id; });\n        if (on.length)", "return true; });\n        if (on.length)"],
    ['the order isn’t handed over', 'x[field] = id;\n', ''],
    ['tracking stays behind', 'orders.tracking[id] = clone(orders.tracking[objId]);', ''],
    ['a tile that went on is counted twice', 'if (t && !(t.went && on)) add(', 'if (t) add('],
    ['a gate passed before is counted twice', 'o.continues && g.actualDate != null && passedBefore(doc, g.id)', 'false'],
    ['a copy left as an open gate is counted', '(isCopyId(g.id) ? on && g.actualDate == null :', '(isCopyId(g.id) ? false :'],
    ['one that closes changes another’s result', '(isCopyId(g.id) ? on && g.actualDate == null :', '(isCopyId(g.id) ? g.actualDate == null :'],
    ['taking back forgets the tiles that stayed', "return now[t.id] || (stay.indexOf(t.id) >= 0 ? t : null);", 'return now[t.id] || null;'],
    ['taking back leaves the new dates', 'g.plannedDate = w.from;', ''],
    ['taking back overwrites a date changed since', 'if (w.to != null && g.plannedDate !== w.to) return;   // moved since', ''],
    ['taking back leaves the copies’ readings', 'return !(u && dead[u.kpiId]);', 'return true;'],
    ['taking back leaves the links below', "if (y && same(y.parent, w[1])) { if (w[0]) y.parent = w[0]; else delete y.parent; }", ''],
    ['a locked plan can be taken back', "return planVersionsOf(doc, r.to).length || (doc.catchupPlans", "return (doc.catchupPlans"],
    ['let go of, its orders stay handed over', "        x[f] = objId;\n", ''],
    ['let go of, an order still says it went', "if (x.history) x.history = x.history.filter(function (h) { return !(h && String(h.id).split('#')[0] === orderLine(f, id)); });", ''],
    ['let go of, its tracking stays', 'if (orders && orders.tracking) delete orders.tracking[id];\n    return true;', 'return true;'],
    ['an order’s line is anyone’s', "function orderLine(field, id) { return (field === 'salesObjectiveId' ? 'h-sales-' : 'h-deliver-') + id; }", "function orderLine(field, id) { return 'h' + String(Math.random()).slice(2, 8); }"],
    ['two lines of one name in an order', "while (taken[hid]) hid = k + '#' + (++n);", ''],
    ['a half-saved one is added twice', 'x.continues === objId) planBack(P, o, x, null);', 'x.continues === objId && false) planBack(P, o, x, null);'],
    ['a half-saved one keeps the closed links', 'feeds: a.feeds.map(live) }', 'feeds: a.feeds }'],
    ['a half-saved one loses its direct link', "else if (!a.direct && z && z.objectiveId === a.objectiveId) o.parent = nu.parent;", ''],
    ['an ended objective runs late forever', 'if (endedOn[id] != null) return (projEnd[id] = endedOn[id]);', ''],
    ['the closed plan’s gates run late forever', 'if (isCopyId(s.id) && s.plannedDate != null) return s.plannedDate;', '']
  ];
  MUTANTS.forEach(([name, from, to]) => {
    if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (' + (RD_SRC.split(from).length - 1) + ')'); return; }
    let M = null;
    try { M = loadRD(RD_SRC.replace(from, () => to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
    QUIET = true; MISSES = 0;
    try { checks(M, false); } catch (e) { MISSES++; }
    QUIET = false;
    if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
  });
  console.log((FAIL ? '' : 'ok ') + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
}

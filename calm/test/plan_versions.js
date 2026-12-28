/* Plan versions (rdcore.js), headless: what changed between two snapshots of an objective's plan, workstreams
   included (November 24: Revise plan adds, renames and removes workstreams, and Plan history says so), the
   one-line summary per version and the marks on gates. Then mutants of rdcore.js that these checks must catch.

     node test/plan_versions.js
*/
const fs = require('fs');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* "Qualify the stack": Durability (a passed cell build, a 500 h screen), Teardown (teardown, failure-mode review),
   Pilot line (a trial); targets on the screen and the review. Another objective's gate and workstream must never
   show up in its plan. */
function exec0() {
  return {
    stageGateSets: [
      { id: 'S1', objectiveId: 'O1', name: 'Durability', order: 0 },
      { id: 'S2', objectiveId: 'O1', name: 'Teardown', order: 1 },
      { id: 'S3', objectiveId: 'O1', name: 'Pilot line', order: 2 },
      { id: 'SX', objectiveId: 'O2', name: 'Elsewhere', order: 0 }
    ],
    stageGates: [
      { id: 'G1', objectiveId: 'O1', setId: 'S1', name: 'Cell build', plannedDate: 100, actualDate: 99, order: 0 },
      { id: 'G2', objectiveId: 'O1', setId: 'S1', name: '500 h screen', plannedDate: 130, actualDate: null, order: 1 },
      { id: 'G3', objectiveId: 'O1', setId: 'S2', name: 'Teardown', plannedDate: 150, actualDate: null, order: 2 },
      { id: 'G4', objectiveId: 'O1', setId: 'S2', name: 'Failure-mode review', plannedDate: 160, actualDate: null, order: 3 },
      { id: 'G5', objectiveId: 'O1', setId: 'S3', name: 'Pilot trial', plannedDate: 170, actualDate: null, order: 4 },
      { id: 'GX', objectiveId: 'O2', setId: 'SX', name: 'Not ours', plannedDate: 120, actualDate: null, order: 0 }
    ],
    kpis: [
      { id: 'K1', hostType: 'stageGate', hostId: 'G2', name: 'Voltage at 2 A/cm²', direction: 'down', target: 1.9, unit: 'V' },
      { id: 'K2', hostType: 'stageGate', hostId: 'G4', name: 'Root causes closed', direction: 'up', target: 3, unit: '' }
    ],
    planVersions: []
  };
}
const P0 = { objectives: [{ id: 'O1', plannedEnd: 200 }, { id: 'O2', plannedEnd: 180 }] };

function checks(RD) {
  /* the snapshot carries the objective's workstreams, in their order, and only its own */
  const e = exec0();
  const v1 = RD.capturePlanSnapshot(e, P0, 'O1');
  eq('snapshot: its workstreams, in order', v1.sets, [{ id: 'S1', name: 'Durability', order: 0 }, { id: 'S2', name: 'Teardown', order: 1 }, { id: 'S3', name: 'Pilot line', order: 2 }]);
  eq('snapshot: its gates and their workstreams', v1.gates.map((g) => [g.id, g.setId]), [['G1', 'S1'], ['G2', 'S1'], ['G3', 'S2'], ['G4', 'S2'], ['G5', 'S3']]);

  /* v2: Teardown goes (its failure-mode review moved to Durability first, and re-dated); Validation comes with two
     new gates and the pilot trial; Pilot line is renamed; the 500 h screen is re-dated */
  const e2 = clone(e);
  e2.stageGateSets = e2.stageGateSets.filter((s) => s.id !== 'S2');
  e2.stageGateSets.find((s) => s.id === 'S3').name = 'Pilot line trials';
  e2.stageGateSets.push({ id: 'S4', objectiveId: 'O1', name: 'Validation', order: 3 });
  e2.stageGates = e2.stageGates.filter((g) => g.id !== 'G3');
  e2.stageGates.find((g) => g.id === 'G4').setId = 'S1';
  e2.stageGates.find((g) => g.id === 'G4').plannedDate = 165;
  e2.stageGates.find((g) => g.id === 'G5').setId = 'S4';
  e2.stageGates.find((g) => g.id === 'G2').plannedDate = 137;
  e2.stageGates.push({ id: 'G6', objectiveId: 'O1', setId: 'S4', name: 'Burst test', plannedDate: 180, actualDate: null, order: 5 },
    { id: 'G7', objectiveId: 'O1', setId: 'S4', name: 'Leak test', plannedDate: 185, actualDate: null, order: 6 });
  const v2 = RD.capturePlanSnapshot(e2, P0, 'O1');
  const d = RD.diffPlanSnapshots(v1, v2);
  eq('removed workstream, with the gate that left with it (not the one moved out first)', d.wsRemoved.map((s) => [s.id, s.name, s.gates.map((g) => g.id)]), [['S2', 'Teardown', ['G3']]]);
  eq('…its gate as it stood in the earlier version', d.wsRemoved[0].gates[0].name + ', ' + d.wsRemoved[0].gates[0].plannedDate, 'Teardown, 150');
  eq('added workstream, with its new gates (not the one moved in)', d.wsAdded.map((s) => [s.id, s.name, s.gates.map((g) => g.id)]), [['S4', 'Validation', ['G6', 'G7']]]);
  eq('…its gates with their dates', d.wsAdded[0].gates.map((g) => g.plannedDate), [180, 185]);
  eq('renamed workstream', d.wsRenamed, [{ id: 'S3', from: 'Pilot line', to: 'Pilot line trials' }]);
  eq('gates that changed workstream, named as each version had them', d.wsMoved, [
    { id: 'G4', name: 'Failure-mode review', from: 'S2', to: 'S1', fromName: 'Teardown', toName: 'Durability' },
    { id: 'G5', name: 'Pilot trial', from: 'S3', to: 'S4', fromName: 'Pilot line', toName: 'Validation' }]);
  eq('the gates themselves, as before', [d.added.map((g) => g.id), d.removed.map((g) => g.id), d.moved.map((m) => m.id + ' ' + m.deltaDays)], [['G6', 'G7'], ['G3'], ['G2 7', 'G4 5']]);
  eq('a gate re-dated and moved across counts under both', d.moved.some((m) => m.id === 'G4') && d.wsMoved.some((m) => m.id === 'G4'), true);

  /* the summary and the marks */
  const ex = clone(e2);
  ex.planVersions = [{ id: 'PV-O1-1', objectiveId: 'O1', v: 1, committedDay: 90, reason: 'plan as first committed', snapshot: v1 },
    { id: 'PV-O1-2', objectiveId: 'O1', v: 2, committedDay: 95, reason: 'Teardown dropped', snapshot: v2 }];
  eq('summary counts the workstreams', RD.planVersionSummary(ex, 'O1', 2).counts,
    { added: 2, removed: 1, moved: 2, retargeted: 0, renamed: 0, wsAdded: 1, wsRemoved: 1, wsRenamed: 1, wsMoved: 2 });
  eq('the first version has no counts', RD.planVersionSummary(ex, 'O1', 1), { v: 1, first: true, counts: {} });
  const v3 = clone(v2); v3.sets = v3.sets.filter((s) => s.id !== 'S4'); v3.gates = v3.gates.filter((g) => g.setId !== 'S4');
  ex.planVersions.push({ id: 'PV-O1-3', objectiveId: 'O1', v: 3, committedDay: 99, reason: 'Validation dropped', snapshot: v3 });
  eq('…a version that only removes one', RD.planVersionSummary(ex, 'O1', 3).counts,
    { added: 0, removed: 3, moved: 0, retargeted: 0, renamed: 0, wsAdded: 0, wsRemoved: 1, wsRenamed: 0, wsMoved: 0 });
  const mk = RD.gateVersionMarks(ex, 'O1');
  eq('marks: new gates added, re-dated ones moved; a change of workstream alone marks nothing', [mk.G6 && mk.G6.kind, mk.G7 && mk.G7.kind, mk.G4 && mk.G4.kind, mk.G2 && mk.G2.kind, mk.G5 || null], ['added', 'added', 'moved', 'moved', null]);

  /* edges */
  const same = RD.diffPlanSnapshots(v1, clone(v1));
  eq('nothing changed: no workstream lines', [same.wsAdded, same.wsRemoved, same.wsRenamed, same.wsMoved], [[], [], [], []]);
  const blank = clone(v1); blank.sets[0].name = ''; const blank2 = clone(v1); delete blank2.sets[0].name;
  eq('a blank name and a missing one are the same name', RD.diffPlanSnapshots(blank, blank2).wsRenamed, []);
  const swap = clone(v1); swap.sets = swap.sets.filter((s) => s.id !== 'S3').concat([{ id: 'S9', name: 'Pilot line', order: 2 }]);
  swap.gates.find((g) => g.id === 'G5').setId = 'S9';
  const dsw = RD.diffPlanSnapshots(v1, swap);
  eq('another workstream under the same name: removed and added, not renamed', [dsw.wsRemoved.map((s) => s.id), dsw.wsAdded.map((s) => s.id), dsw.wsRenamed.length], [['S3'], ['S9'], 0]);
  eq('…its gate moved across, so neither lists it', [dsw.wsRemoved[0].gates.length, dsw.wsAdded[0].gates.length, dsw.wsMoved.map((m) => m.id + ':' + m.fromName + '>' + m.toName)], [0, 0, ['G5:Pilot line>Pilot line']]);
  const empty = clone(v1); empty.sets.push({ id: 'S5', name: 'Spares', order: 3 });
  eq('an empty workstream added', RD.diffPlanSnapshots(v1, empty).wsAdded, [{ id: 'S5', name: 'Spares', gates: [] }]);
  eq('…and removed', RD.diffPlanSnapshots(empty, v1).wsRemoved, [{ id: 'S5', name: 'Spares', gates: [] }]);
  const re = clone(v1); re.sets = re.sets.slice().reverse().map((s, i) => Object.assign(s, { order: i }));
  const dre = RD.diffPlanSnapshots(v1, re);
  eq('workstreams reordered: nothing to say about them', [dre.wsAdded.length, dre.wsRemoved.length, dre.wsRenamed.length, dre.wsMoved.length, dre.reordered], [0, 0, 0, 0, false]);
  const gone = clone(v1); gone.gates = gone.gates.filter((g) => g.id !== 'G4');
  const dg = RD.diffPlanSnapshots(v1, gone);
  eq('a gate removed from a workstream that stays: only the gate', [dg.removed.map((g) => g.id), dg.wsRemoved.length], [['G4'], 0]);
  /* snapshots from before workstreams counted: one without its workstreams, or a gate with none */
  const old1 = clone(v1); delete old1.sets;
  const dold = RD.diffPlanSnapshots(old1, v2);
  eq('a snapshot without its workstreams: no workstream lines', [dold.wsAdded.length, dold.wsRemoved.length, dold.wsRenamed.length, dold.wsMoved.length], [0, 0, 0, 0]);
  eq('…the gates still compared', [dold.added.map((g) => g.id), dold.removed.map((g) => g.id)], [['G6', 'G7'], ['G3']]);
  eq('…either way round', RD.diffPlanSnapshots(v2, old1).wsRemoved.length, 0);
  const nul = clone(v1); nul.gates.forEach((g) => { g.setId = null; });
  eq('a gate in no workstream that joined one has not changed workstream', RD.diffPlanSnapshots(nul, v1).wsMoved, []);
  eq('…nor one that left them all', RD.diffPlanSnapshots(v1, nul).wsMoved, []);
  eq('no snapshot to compare with: nothing', RD.diffPlanSnapshots(null, v1).wsAdded, []);

  /* the plan lock (December 8): a version records the whole plan, key results and the objective's own fields too */
  const ek = exec0();
  ek.keyResults = [
    { id: 'KR1', objectiveId: 'O1', statement: 'Hold 1.85 V', trackingType: 'kpi' },
    { id: 'KR2', objectiveId: 'O1', statement: 'Ship three stacks', trackingType: 'milestone', steps: [{ id: 'ST-1', name: 'First', due: '2026-11-01', weight: 40, completion: 100 }, { id: 'ST-2', name: 'Second', due: '', weight: null, completion: 0, orderId: 'ord-7' }, null] },
    { id: 'KR3', objectiveId: 'O1', statement: 'Close the review' },
    { id: 'KRX', objectiveId: 'O2', statement: 'Not ours', trackingType: 'kpi' }];
  ek.kpis.push({ id: 'K3', hostType: 'keyResult', hostId: 'KR1', name: 'Cell voltage', direction: 'down', target: 1.85, unit: 'V', targetType: 'statistical', isDefiner: true },
    { id: 'K4', hostType: 'keyResult', hostId: 'KR1', name: 'Crossover', linkParent: 'KP-9', target: null },
    { id: 'K5', hostType: 'keyResult', hostId: 'KR3', name: 'In range', direction: 'range', target: { lo: 6, hi: 10 }, groupId: 'GR-1', isDefiner: false, orderId: 'ord-7' },
    { id: 'K6', hostType: 'keyResult', hostId: 'KRX', name: 'Elsewhere', target: 1 });
  ek.stageGates[1].orderId = 'ord-7';
  ek.stageGateSets[2].orderId = 'ord-7';
  const PK = { objectives: [{ id: 'O1', statement: 'Qualify the stack', quarter: '2026Q4', plannedStart: 90, plannedEnd: 200, owner: ['toru@x', 'priya@x'] }, { id: 'O2', plannedEnd: 180 }] };
  const sk = RD.capturePlanSnapshot(ek, PK, 'O1');
  eq('its key results, only its own, in order', sk.krs.map((r) => [r.id, r.statement, r.type]), [['KR1', 'Hold 1.85 V', 'kpi'], ['KR2', 'Ship three stacks', 'milestone'], ['KR3', 'Close the review', 'kpi']]);
  eq('a key result’s KPIs: their own fields, linked or not', sk.krs[0].kpis, [
    { id: 'K3', name: 'Cell voltage', direction: 'down', target: 1.85, unit: 'V', type: 'statistical', linked: false },
    { id: 'K4', name: 'Crossover', direction: '', target: null, unit: '', type: '', linked: true }]);
  eq('a group member is linked; an order’s target says so', sk.krs[2].kpis, [{ id: 'K5', name: 'In range', direction: 'range', target: { lo: 6, hi: 10 }, unit: '', type: '', linked: true, orderId: 'ord-7' }]);
  /* December 26: a linked target's unit is the root's, which can be changed since; a version keeps the one it had */
  { const x = clone(ek), P2 = clone(PK), of = (e, p) => { const v = RD.capturePlanSnapshot(e, p, 'O1'); return [v.krs[0].kpis[1].inUnit, v.gates.find((g) => g.kpis.some((k) => k.kpiId === 'K7')).kpis.find((k) => k.kpiId === 'K7').inUnit, 'inUnit' in v.krs[0].kpis[0]]; };
    P2.kpis = [{ id: 'KP-9', name: 'Crossover', unit: '%', direction: 'down', target: 1 }]; x.kpis.push({ id: 'K7', hostType: 'stageGate', hostId: 'G4', linkParent: 'KP-1', name: null, target: null }, { id: 'KP-1', objectiveId: 'O2', hostType: 'keyResult', hostId: 'KRX', name: 'Witnessed value', unit: 'A/cm²', target: 2 });
    eq('the unit a linked one was read in, from the plan or from this document; its own says itself', of(x, P2), ['%', 'A/cm²', false]);
    const v1b = RD.capturePlanSnapshot(x, P2, 'O1'); x.kpis.find((k) => k.id === 'KP-1').unit = 'mA/cm²';
    eq('changed since, it is no change of this plan', [of(x, P2)[1], RD.diffGateDetails(v1b, RD.capturePlanSnapshot(x, P2, 'O1')).length], ['mA/cm²', 0]); }
  eq('steps: name, due, weight, its order; completion is no plan', sk.krs[1].steps, [{ id: 'ST-1', name: 'First', due: '2026-11-01', weight: 40, orderId: null }, { id: 'ST-2', name: 'Second', due: '', weight: null, orderId: 'ord-7' }]);
  eq('the objective’s own fields', sk.obj, { statement: 'Qualify the stack', quarter: '2026Q4', plannedStart: 90, plannedEnd: 200, owners: ['toru@x', 'priya@x'] });
  eq('gates and workstreams an order made carry it; others don’t', [sk.gates.map((g) => g.orderId || ''), sk.sets.map((x) => x.orderId || '')], [['', 'ord-7', '', '', ''], ['', '', 'ord-7']]);
  eq('no objective: no fields', RD.capturePlanSnapshot(ek, { objectives: [] }, 'O1').obj, null);
  eq('…and a diff of gates is the same as before', RD.diffPlanSnapshots(sk, RD.capturePlanSnapshot(ek, PK, 'O1')).moved.length, 0);
  /* which versions move the schedule: stage-gate ones and Re-planned; a Locked, Key results, Objective or From orders one doesn't */
  const er = exec0();
  const pv = (v, kind, day) => { const x = { id: 'PV-O1-' + v, objectiveId: 'O1', v: v, committedDay: day, reason: '', snapshot: {} }; if (kind) x.kind = kind; return x; };
  er.planVersions = [pv(1, 'lock', 100), pv(2, 'okr', 110)];
  eq('Locked then Key results: no revision', RD.planRevision(er, 'O1'), null);
  er.planVersions.push(pv(3, 'gates', 120), pv(4, 'objective', 130), pv(5, 'orders', 140));
  eq('a Stage-gates version is the revision, whatever came after', RD.planRevision(er, 'O1'), { day: 120, v: 3, kind: 'version' });
  er.planVersions.push(pv(6, 'replan', 150));
  eq('a Re-planned one too', RD.planRevision(er, 'O1'), { day: 150, v: 6, kind: 'version' });
  er.planVersions = [pv(1, null, 100), pv(2, null, 110)];
  eq('versions from before the lock (no kind) as ever', RD.planRevision(er, 'O1'), { day: 110, v: 2, kind: 'version' });

  /* December 21 (Revise plan drafts every gate's targets and details): a gate's snapshot holds its targets' type and
     link, its intention, gate id, commitment and predecessors; targets compare by value (a range too), with unit and
     type; diffGateDetails says what changed on each gate kept */
  const eg = exec0();
  eg.kpis[0].targetType = 'statistical';
  eg.kpis.push({ id: 'K7', hostType: 'stageGate', hostId: 'G4', linkParent: 'KP-1', localName: 'Its own name', name: null, target: null },
    { id: 'K8', hostType: 'stageGate', hostId: 'G2', name: 'Witnessed', targetType: 'binary', orderId: 'ord-3' },
    { id: 'K9', hostType: 'stageGate', hostId: 'G3', name: 'Spread', direction: 'range', target: { lo: 6, hi: 10 }, unit: 'mV', groupId: 'GR-2', isDefiner: true });
  Object.assign(eg.stageGates.find((g) => g.id === 'G2'), { intention: 'Show durability', gate_id: 'DUR-500', baselineDate: 130 });
  eg.stageGateEdges = [{ fromGate: 'G2', toGate: 'G4', lagDays: 5 }, { fromGate: 'GX', toGate: 'G4', lagDays: '2' }, { fromGate: 'G1', toGate: 'G4' }, null];
  const s1 = RD.capturePlanSnapshot(eg, P0, 'O1');
  const sg = (snap, id) => snap.gates.find((g) => g.id === id);
  eq('a gate’s targets: type, link, its local name, an order', [sg(s1, 'G2').kpis, sg(s1, 'G4').kpis], [[
    { kpiId: 'K1', name: 'Voltage at 2 A/cm²', direction: 'down', target: 1.9, unit: 'V', type: 'statistical', linked: false },
    { kpiId: 'K8', name: 'Witnessed', direction: '', target: null, unit: '', type: 'binary', linked: false, orderId: 'ord-3' }], [
    { kpiId: 'K2', name: 'Root causes closed', direction: 'up', target: 3, unit: '', type: '', linked: false },
    { kpiId: 'K7', name: '', direction: '', target: null, unit: '', type: '', linked: true, parent: 'KP-1', local: 'Its own name' }]]);
  eq('a group’s definer isn’t linked; a member is', [sg(s1, 'G3').kpis[0].linked, (() => { const x = clone(eg); x.kpis.find((k) => k.id === 'K9').isDefiner = false; return sg(RD.capturePlanSnapshot(x, P0, 'O1'), 'G3').kpis[0].linked; })()], [false, true]);
  eq('a gate’s intention, gate id, commitment', [sg(s1, 'G2').intention, sg(s1, 'G2').gid, sg(s1, 'G2').committed, sg(s1, 'G3').intention, sg(s1, 'G3').gid, sg(s1, 'G3').committed],
    ['Show durability', 'DUR-500', 130, '', '', null]);
  eq('its predecessors with lag, in order, another objective’s too', [sg(s1, 'G4').preds, sg(s1, 'G2').preds], [[{ from: 'G1', lag: 0 }, { from: 'G2', lag: 5 }, { from: 'GX', lag: 2 }], []]);
  eq('a snapshot with nothing changed: no details', RD.diffGateDetails(s1, clone(s1)), []);
  const sumOf = (a, b) => { const x = exec0(); x.planVersions = [{ v: 1, objectiveId: 'O1', snapshot: a }, { v: 2, objectiveId: 'O1', snapshot: b }]; return RD.planVersionSummary(x, 'O1', 2).counts.retargeted; };
  const chg = (f) => { const x = clone(s1); f(x); return x; };
  eq('a range changed is retargeted (it read “[object Object]” before)', sumOf(s1, chg((x) => { sg(x, 'G3').kpis[0].target = { lo: 5, hi: 9 }; })), 1);
  eq('…its unit', sumOf(s1, chg((x) => { sg(x, 'G3').kpis[0].unit = 'V'; })), 1);
  eq('…its type', sumOf(s1, chg((x) => { sg(x, 'G2').kpis[0].type = 'demonstration'; })), 1);
  eq('…a value the same in another form is not', sumOf(s1, chg((x) => { sg(x, 'G3').kpis[0].target = { lo: 6, hi: 10 }; })), 0);
  /* snapshots from before December 21 hold no type: types and links compare only when both do */
  const bare = (x) => { x.gates.forEach((g) => { g.kpis.forEach((k) => { delete k.type; delete k.linked; delete k.parent; delete k.local; }); delete g.intention; delete g.gid; delete g.committed; delete g.preds; }); return x; };
  const old = bare(clone(s1));
  eq('an old snapshot and a new one: a type alone is no change', [sumOf(old, chg((x) => { sg(x, 'G2').kpis[0].type = 'demonstration'; })), RD.diffGateDetails(old, s1)], [0, []]);
  eq('…a value still is', sumOf(old, chg((x) => { sg(x, 'G2').kpis[0].target = 1.8; })), 1);
  eq('…either way round', sumOf(chg((x) => { sg(x, 'G2').kpis[0].target = 1.8; }), old), 1);
  const s2 = chg((x) => {
    const g2 = sg(x, 'G2'), g3 = sg(x, 'G3'), g4 = sg(x, 'G4');
    g2.plannedDate = 144; g2.committed = 144; g2.intention = 'Show 500 h of durability'; g2.gid = 'DUR-1';
    g2.kpis[0].target = 1.85;
    g2.kpis.push({ kpiId: 'K10', name: 'Spread', direction: 'down', target: 15, unit: 'mV', type: '', linked: false });
    g3.kpis = [];
    g4.kpis[0].name = 'Root causes closed out';
    g4.kpis[1] = { kpiId: 'K7', name: 'Its own name', direction: 'up', target: 2, unit: '', type: 'demonstration', linked: false };
    g4.preds = [{ from: 'G1', lag: 0 }, { from: 'G2', lag: 7 }, { from: 'G3', lag: 1 }];
  });
  eq('what changed on each gate kept', RD.diffGateDetails(s1, s2), [
    { id: 'G2', name: '500 h screen', targets: [
      { kpiId: 'K1', name: 'Voltage at 2 A/cm²', kind: 'changed', from: sg(s1, 'G2').kpis[0], to: sg(s2, 'G2').kpis[0] },
      { kpiId: 'K10', name: 'Spread', kind: 'added', to: sg(s2, 'G2').kpis[2] }],
      committed: { from: 130, to: 144 }, preds: null, intention: { from: 'Show durability', to: 'Show 500 h of durability' }, gid: { from: 'DUR-500', to: 'DUR-1' } },
    { id: 'G3', name: 'Teardown', targets: [{ kpiId: 'K9', name: 'Spread', kind: 'removed', from: sg(s1, 'G3').kpis[0] }], committed: null, preds: null, intention: null, gid: null },
    { id: 'G4', name: 'Failure-mode review', targets: [
      { kpiId: 'K2', name: 'Root causes closed out', kind: 'renamed', from: sg(s1, 'G4').kpis[0], to: sg(s2, 'G4').kpis[0] },
      { kpiId: 'K7', name: 'Its own name', kind: 'unlinked', from: sg(s1, 'G4').kpis[1], to: sg(s2, 'G4').kpis[1] }],
      committed: null, preds: { added: [{ from: 'G3', lag: 1 }], removed: [{ from: 'GX', lag: 2 }], lag: [{ from: 'G2', lagFrom: 5, lagTo: 7 }] }, intention: null, gid: null }]);
  eq('a gate a revision added or removed isn’t a detail', RD.diffGateDetails(s1, chg((x) => { x.gates = x.gates.filter((g) => g.id !== 'G4'); x.gates.push({ id: 'G8', kpis: [], preds: [] }); })), []);
  eq('both new: a local name changed is a rename', RD.diffGateDetails(s1, chg((x) => { sg(x, 'G4').kpis[1].local = 'Another name'; })).map((g) => g.targets.map((t) => [t.kind, t.name])), [[['renamed', 'Another name']]]);
  eq('a link changed to another metric changes the target', RD.diffGateDetails(s1, chg((x) => { sg(x, 'G4').kpis[1].parent = 'KP-2'; })).map((g) => g.targets.map((t) => t.kind)), [['changed']]);
  eq('a commitment released', RD.diffGateDetails(s1, chg((x) => { sg(x, 'G2').committed = null; }))[0].committed, { from: 130, to: null });
  eq('a moved gate’s target changes count as retargeted only in the details (the engine counts it moved)', [
    RD.diffPlanSnapshots(s1, s2).moved.map((m) => m.id), RD.diffPlanSnapshots(s1, s2).retargeted.map((g) => g.id)], [['G2'], ['G3', 'G4']]);
  eq('no snapshots: no details', [RD.diffGateDetails(null, s1), RD.diffGateDetails(s1, null)], [[], []]);

  /* December 23 (objectives that follow the Analysis Portal, K-6): the rule, and how each KPI reads the samples, are part of the
     plan; which sample is left out, pinned or picked by hand isn't */
  const ep = exec0();
  ep.keyResults = [{ id: 'R1', objectiveId: 'O1', statement: 'Meets it' }];
  ep.kpis.push({ id: 'KA', hostType: 'keyResult', hostId: 'R1', name: 'Current density', direction: 'up', target: 1.2, targetType: 'demonstration', follow: { a: 'polcurve', key: 'j @ 0.6 V', cond: { T_C: 80, P_value: 150 }, way: '', stat: 'median', n: 4, of: 'new' } });
  Object.assign(ep.kpis[0], { targetType: 'statistical', follow: { a: 'eis', key: 'HFR', way: 'stat', stat: 'max', n: '3', of: 'pick', picks: ['a'] } });
  ep.portal = { O1: { on: true, mode: 'stat', people: ['Toru@celadyne.com', 'ana@celadyne.com'], build: [{ f: 'cathode_layer', v: ['HP6-12'] }, { f: 'loading' }], left: { a: { why: 'leak' } }, pin: 'b' } };
  const cap = (f) => { const x = clone(ep); if (f) f(x); return RD.capturePlanSnapshot(x, P0, 'O1'); }, p1 = cap(), kr1 = (x) => x.krs[0].kpis[0];
  eq('what follows the portal is in a version: the rule', p1.portal, { mode: 'stat', people: ['ana@celadyne.com', 'toru@celadyne.com'], build: [{ f: 'cathode_layer', v: ['HP6-12'] }] });
  eq('…how each KPI reads it, its type left to that', [kr1(p1).type, kr1(p1).reads, p1.gates.find((g) => g.id === ep.kpis[0].hostId).kpis.find((k) => k.kpiId === ep.kpis[0].id)].map((x) => (x && x.kpiId ? [x.type, x.reads] : x)),
    ['', { a: 'polcurve', key: 'j @ 0.6 V', cond: { T_C: 80, P_value: 150, P_unit: 'kPa' }, step: 'best', way: '', stat: 'median', n: 4, all: false }, ['', { a: 'eis', key: 'HFR', cond: {}, step: 'best', way: 'stat', stat: 'max', n: 3, all: false }]]);
  eq('…none while the rule is off, and none for a mode nobody knows but the default', [cap((x) => { x.portal.O1.on = false; }).portal, cap((x) => { delete x.portal; }).portal, cap((x) => { x.portal.O1.mode = 'x'; }).portal.mode], [null, null, 'best']);
  const dp = (f) => RD.diffPlanPortal(p1, cap(f));
  eq('left out, pinned, picked by hand, and the type it brings: no change of plan', dp((x) => { x.portal.O1.left = {}; x.portal.O1.pin = ''; x.kpis[0].follow.of = 'new'; delete x.kpis[0].follow.picks; x.kpis[0].targetType = 'demonstration'; }), null);
  eq('the toggle, people and cell build are', [dp((x) => { x.portal.O1.mode = 'one'; }), dp((x) => { x.portal.O1.people.pop(); }), dp((x) => { x.portal.O1.build = []; })].map((d) => [!!d.rule, d.rule.from.mode, d.rule.to.mode, d.rule.to.people.length, d.rule.to.build.length, d.kpis.length]),
    [[true, 'stat', 'one', 2, 1, 0], [true, 'stat', 'stat', 1, 1, 0], [true, 'stat', 'stat', 2, 0, 0]]);
  eq('how a KPI reads it, one that starts or stops, and a gate whose targets part ways', [dp((x) => { x.kpis.find((k) => k.id === 'KA').follow.of = 'all'; }), dp((x) => { delete x.kpis[0].follow; }), dp((x) => { x.stageGates.find((g) => g.id === ep.kpis[0].hostId).ownSamples = true; })].map((d) => [d.rule, d.kpis.map((k) => [k.id, k.host, k.gate, k.name, k.from && k.from.all, k.to && k.to.all]), d.same]),
    [[null, [['KA', 'R1', false, 'Current density', false, true]], []], [null, [[ep.kpis[0].id, ep.kpis[0].hostId, true, ep.kpis[0].name, false, null]], []], [null, [], [{ id: ep.kpis[0].hostId, name: ep.stageGates.find((g) => g.id === ep.kpis[0].hostId).name, to: false }]]]);
  const olds = clone(p1); delete olds.portal; olds.krs.forEach((r) => r.kpis.forEach((k) => { delete k.reads; })); olds.gates.forEach((g) => g.kpis.forEach((k) => { delete k.reads; }));
  eq('a version from before December 23 tells nothing of it, either way round', [RD.diffPlanPortal(olds, p1), RD.diffPlanPortal(p1, olds), RD.diffPlanPortal(null, p1), RD.diffPlanPortal(p1, clone(p1))], [null, null, null, null]);
  const typed = cap((x) => { delete x.kpis[0].follow; });
  eq('a gate’s target that starts to follow isn’t retargeted for the type it had', [sumOf(typed, p1), RD.diffGateDetails(typed, p1), RD.diffGateDetails(p1, typed)], [0, [], []]);
  eq('…its target still is', [sumOf(typed, cap((x) => { x.kpis[0].target = 1.5; })), RD.diffGateDetails(typed, cap((x) => { x.kpis[0].target = 1.5; })).length], [1, 1]);
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['plan lock: every kind moves the schedule', "return !r.kind || r.kind === 'gates' || r.kind === 'replan'; });", 'return true; });'],
  ['plan lock: a Re-planned version doesn’t move it', "return !r.kind || r.kind === 'gates' || r.kind === 'replan'; });", "return !r.kind || r.kind === 'gates'; });"],
  ['plan lock: no key results recorded', ".filter(function (r) { return r && r.objectiveId === objId; })\n      .map(function (r) {", ".filter(function (r) { return false; })\n      .map(function (r) {"],
  ['plan lock: another objective’s key results recorded', ".filter(function (r) { return r && r.objectiveId === objId; })\n      .map(function (r) {", ".filter(function (r) { return !!r; })\n      .map(function (r) {"],
  ['plan lock: a member reads as its own', "linked: k.linkParent != null || (!!k.groupId && !k.isDefiner) };", "linked: k.linkParent != null };"],
  ['plan lock: steps keep their completion', "orderId: x.orderId || null };", "orderId: x.orderId || null, completion: x.completion };"],
  ['plan lock: no owners', 'owners: ownersOf(obj).slice() } : null };', 'owners: [] } : null };'],
  ['plan lock: a gate’s order not recorded', 'if (g.orderId) x.orderId = g.orderId;', ''],
  ['removed workstreams not reported', 'if (s && !sb[s.id]) out.wsRemoved.push({', 'if (false) out.wsRemoved.push({'],
  ['a removed workstream lists every gate it had', "return g && g.setId === s.id && !b[g.id]; }) });", 'return g && g.setId === s.id; }) });'],
  ['an added workstream lists every gate it has', "return g && g.setId === s.id && !a[g.id]; }) });", 'return g && g.setId === s.id; }) });'],
  ['added workstreams not reported', "out.wsAdded.push({ id: s.id, name: s.name || '',", "({ id: s.id, name: s.name || '',"],
  ['renamed workstreams not reported', "if ((sa[s.id].name || '') !== (s.name || '')) out.wsRenamed", 'if (false) out.wsRenamed'],
  ['names compared as stored', "if ((sa[s.id].name || '') !== (s.name || '')) out.wsRenamed", 'if (sa[s.id].name !== s.name) out.wsRenamed'],
  ['a change of workstream not reported', 'o.setId !== g.setId) {', 'false) {'],
  ['joining a first workstream reads as a change', 'if (o && o.setId != null && g.setId != null && o.setId !== g.setId) {', 'if (o && o.setId !== g.setId) {'],
  ['the earlier name read from the later version', "fromName: sa[o.setId] ? (sa[o.setId].name || '') : ''", "fromName: sb[o.setId] ? (sb[o.setId].name || '') : ''"],
  ['a snapshot without workstreams read as having none', 'if (from && to && Array.isArray(from.sets) && Array.isArray(to.sets)) {', 'if (from && to && ((from.sets = from.sets || []), (to.sets = to.sets || []), true)) {'],
  ['summary: workstreams added not counted', 'wsAdded: d.wsAdded.length,', 'wsAdded: 0,'],
  ['summary: workstreams removed not counted', 'wsRemoved: d.wsRemoved.length,', 'wsRemoved: d.wsAdded.length,'],
  ['summary: renames not counted', 'wsRenamed: d.wsRenamed.length,', 'wsRenamed: 0,'],
  ['summary: changes of workstream not counted', 'wsMoved: d.wsMoved.length }', 'wsMoved: 0 }']
];
/* December 21: the gate snapshot's new fields, targets by value, the per-gate details */
RD_MUTANTS.push(
  ['gate snapshot: no type', "unit: k.unit || '', type: k.follow ? '' : k.targetType || '' };\n            if", "unit: k.unit || '' };\n            if"],
  ['gate snapshot: a member reads as its own', 'y.linked = k.linkParent != null || (!!k.groupId && !k.isDefiner);', 'y.linked = k.linkParent != null;'],
  ['gate snapshot: no link parent', 'if (k.linkParent != null) y.parent = k.linkParent;', ''],
  ['gate snapshot: no local name', "if (k.localName != null && String(k.localName).trim() !== '') y.local = String(k.localName);", ''],
  ['gate snapshot: an order not recorded on a target', 'if (k.orderId) y.orderId = k.orderId;\n            return inUnit(y, k);', 'return inUnit(y, k);'],
  ['gate snapshot: a linked target’s unit not kept', 'return inUnit(y, k);\n          });\n        var x', 'return y;\n          });\n        var x'],
  ['plan lock: a linked KPI’s unit not kept', '                   return inUnit(y, k);', '                   return y;'],
  ['a KPI’s own unit kept twice', "y.unit || !y.linked ? ''", "!y.linked && !y.unit ? ''"],
  ['a linked one’s unit only from this document', ".concat((portfolio && portfolio.kpis) || []).filter(function (k) { return !!k; });\n    var inUnit", ".filter(function (k) { return !!k; });\n    var inUnit"],
  ['gate snapshot: no commitment', 'committed: (g.baselineDate == null ? null : g.baselineDate),', 'committed: null,'],
  ['gate snapshot: no gate id', "intention: g.intention || '', gid: g.gate_id || '',", "intention: g.intention || '', gid: '',"],
  ['gate snapshot: every gate’s predecessors', 'preds: edges.filter(function (e) { return e.toGate === g.id; })', 'preds: edges.filter(function (e) { return true; })'],
  ['gate snapshot: predecessors unsorted', '.sort(function (p, q) { return String(p.from).localeCompare(String(q.from)); }) };', ' };'],
  ['gate snapshot: lag not a number', 'return { from: e.fromGate, lag: Number(e.lagDays) || 0 }; })', 'return { from: e.fromGate, lag: e.lagDays }; })'],
  ['targets keyed as strings again', "JSON.stringify(k.target == null ? null : k.target) + '|'", "(k.target == null ? '' : k.target) + '|'"],
  ['targets keyed without their unit', "+ '|' + (k.unit || '') +", '+'],
  ['targets keyed without their type', "(k.type != null ? '|' + k.type : '')", "''"],
  ['types compared with old snapshots', 'if (typed(o) && typed(g)) return', 'return'],
  ['details: links compared with old snapshots', "var full = has(p, 'type') && has(k, 'type');", 'var full = true;'],
  ['details: no unlinked', 'if (full && p.linked && !k.linked)', 'if (false)'],
  ['details: what a link links to ignored', "full ? (k.linked ? 'L' + (k.parent == null ? '' : String(k.parent)) : '-') : ''", "''"],
  ['details: local names compared with old snapshots', 'return (k && ((full && k.local) || k.name)) || \'\';', 'return (k && (k.local || k.name)) || \'\';'],
  ['details: no renames', "else if (cmpName(p, full) !== cmpName(k, full)) d.targets.push(", 'else if (false) d.targets.push('],
  ['details: no removed targets', "(o.kpis || []).forEach(function (k) { if (!now[k.kpiId]) d.targets.push(", "(o.kpis || []).forEach(function (k) { if (false) d.targets.push("],
  ['details: commitments compared with old snapshots', "if (has(o, 'committed') && has(g, 'committed') && (o.committed", 'if ((o.committed'],
  ['details: no lag changes', 'return has(pa, f) && pa[f] !== pb[f]; })', 'return false; })'],
  ['details: no predecessors removed', "var removed = Object.keys(pa).filter(function (f) { return !has(pb, f); })", 'var removed = Object.keys(pa).filter(function (f) { return false; })'],
  ['details: no intention', "if (has(o, 'intention') && has(g, 'intention') && (o.intention || '') !== (g.intention || ''))", 'if (false)'],
  ['details: no gate id', "if (has(o, 'gid') && has(g, 'gid') && (o.gid || '') !== (g.gid || ''))", 'if (false)'],
  ['portal: a rule that is off is in the plan', "var r = portalRule(exec, objId);\n    return r ? { mode", "var r = (exec.portal || {})[objId];\n    return r ? { mode"],
  ['portal: people compared as typed', 'people: portalList(r.people).map(portalLow).sort()', 'people: portalList(r.people)'],
  ['portal: a condition left blank is in the plan', 'build: portalList(r.build).filter(portalAsked) }', 'build: portalList(r.build) }'],
  ['portal: picking by hand is a change of plan', "all: f.of === 'all' };", "all: f.of };"],
  ['portal: a following KPI keeps its type in a version', "unit: k.unit || '', type: k.follow ? '' : k.targetType || '', linked", "unit: k.unit || '', type: k.targetType || '', linked"],
  ['portal: compared with older versions', 'if (!has(from) || !has(to)) return null;', ''],
  ['portal: a gate’s own samples not told', 'if (o && !o.ownSamples !== !g.ownSamples) out.same.push', 'if (false) out.same.push'],
  ['portal: a gate’s own samples not kept', 'if (g.ownSamples) x.ownSamples = true;', ''],
  ['portal: the type counts for one that starts to follow', "[o, g].forEach(function (x) { (x.kpis || []).forEach(function (k) { if (k.reads) reads[k.kpiId] = 1; }); });", ''],
  ['portal: …in the details too', '!p.reads && !k.reads) !== ask(k, full, !p.reads && !k.reads)', 'true) !== ask(k, full, true)'],
  ['details: unchanged gates listed', 'if (d.targets.length || d.committed || d.preds || d.intention || d.gid) out.push(d);', 'out.push(d);']
);
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(FAIL ? PASS + ' passed, ' + FAIL + ' failed' : PASS + ' passed, 0 failed');
if (FAIL) process.exitCode = 1;

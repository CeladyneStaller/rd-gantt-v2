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

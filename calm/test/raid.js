/* The RAID log's engine (rdcore.js, December 5), headless: the three lists per division document, numbers never
   used twice, an assumption's follow-up, what makes an assumption or an issue need attention, where a dependency
   stands, and an objective's RAID log moving with it. Then mutants of rdcore.js that these checks must catch.

     node test/raid.js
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
const T = 2477;   // Tue Oct 13, 2026

function doc0() {
  return {
    stageGates: [], risks: [{ rid: 'r1', objectiveId: 'O1', problem: 'Seal creep' }],
    assumptions: [
      { aid: 'a1', objectiveId: 'O1', no: 1, text: 'A', status: 'check', checkBy: T + 5 },
      { aid: 'a2', objectiveId: 'O1', no: 2, text: 'B', status: 'wrong', follow: { kind: 'issue', id: 'i1' } },
      { aid: 'a9', objectiveId: 'O2', no: 1, text: 'other objective' }
    ],
    issues: [{ iid: 'i1', objectiveId: 'O1', no: 1, title: 'X', priority: 'med', status: 'open' }],
    dependencies: [],
    raidSeq: { O1: { a: 3, i: 1 } }
  };
}

function checks(RD) {
  /* ---- the lists */
  const D = doc0();
  eq('items of one objective, in order', RD.raidItems(D, 'a', 'O1').map((x) => x.aid), ['a1', 'a2']);
  eq('a document from before has none', [RD.raidItems({}, 'a', 'O1'), RD.raidItems(null, 'i', 'O1'), RD.raidFind(null, 'd', 'x')], [[], [], null]);
  eq('found by its own id', [RD.raidFind(D, 'a', 'a2').text, RD.raidFind(D, 'i', 'i1').title, RD.raidFind(D, 'a', 'i1')], ['B', 'X', null]);

  /* ---- numbers: the next after the highest given out, never one used before */
  eq('the next number follows raidSeq (a3 was deleted)', RD.raidNextNo(D, 'a', 'O1'), 4);
  eq('or the highest number there, whichever is higher', RD.raidNextNo({ assumptions: [{ objectiveId: 'O1', no: 7 }], raidSeq: { O1: { a: 2 } } }, 'a', 'O1'), 8);
  eq('each kind and each objective counts on its own', [RD.raidNextNo(D, 'i', 'O1'), RD.raidNextNo(D, 'd', 'O1'), RD.raidNextNo(D, 'a', 'O2'), RD.raidNextNo({}, 'a', 'O1')], [2, 1, 2, 1]);

  const D2 = doc0();
  const x = RD.raidAdd(D2, 'a', 'O1', { text: 'New', no: 99, objectiveId: 'O9', aid: 'mine', owner: 'toru@celadyne.com' });
  eq('added: a new id, the objective, the next number; the fields as given', [/^a_/.test(x.aid), x.objectiveId, x.no, x.text, x.owner], [true, 'O1', 4, 'New', 'toru@celadyne.com']);
  eq('added to the list, and the number recorded', [D2.assumptions.length, D2.raidSeq.O1], [4, { a: 4, i: 1 }]);
  const D3 = { };
  const y = RD.raidAdd(D3, 'd', 'O1', { what: 'Plates' });
  eq('a document from before gets the list and raidSeq', [D3.dependencies.length, D3.raidSeq, y.no, /^d_/.test(y.did)], [1, { O1: { d: 1 } }, 1, true]);
  const D4 = { issues: [], raidSeq: [] };
  RD.raidAdd(D4, 'i', 'O1', { title: 'T' });
  eq('a broken raidSeq is replaced', D4.raidSeq, { O1: { i: 1 } });
  const D4b = { issues: [], raidSeq: { O1: 5 } };
  RD.raidAdd(D4b, 'i', 'O1', { title: 'T' });
  eq('so is a broken entry in it', D4b.raidSeq, { O1: { i: 1 } });
  eq('two adds get different ids', RD.raidAdd(D3, 'd', 'O1', {}).did !== y.did, true);

  const D5 = doc0();
  eq('deleted: true once, then false', [RD.raidRemove(D5, 'i', 'i1'), RD.raidRemove(D5, 'i', 'i1'), D5.issues.length], [true, false, 0]);
  eq('only that item goes', [RD.raidRemove(D5, 'a', 'a1'), D5.assumptions.map((a) => a.aid)], [true, ['a2', 'a9']]);
  eq('nothing to delete in a document from before', RD.raidRemove({}, 'a', 'a1'), false);
  const D6 = doc0();
  RD.raidRemove(D6, 'a', 'a2'); RD.raidRemove(D6, 'a', 'a1');
  eq('a deleted number is not given out again', RD.raidNextNo(D6, 'a', 'O1'), 4);

  /* ---- an assumption's follow-up */
  const F = doc0();
  const fol = (f) => RD.raidFollowed(F, { status: 'wrong', follow: f });
  eq('follow-ups', [fol({ kind: 'issue', id: 'i1' }), fol({ kind: 'issue', id: 'gone' }), fol({ kind: 'risk', id: 'r1' }), fol({ kind: 'risk', id: 'gone' }),
    fol({ kind: 'none', why: 'The plan allows for it' }), fol({ kind: 'none', why: '  ' }), fol({ kind: 'none' }), fol(null), RD.raidFollowed(F, null)],
  [true, false, true, false, true, false, false, false, false]);

  /* ---- what needs attention */
  const AA = (a) => RD.raidAssumptionAttention(F, a, T);
  eq('assumptions', [AA({ status: 'check', checkBy: T - 1 }), AA({ status: 'check', checkBy: T }), AA({ status: 'check', checkBy: null }), AA({ checkBy: T - 4 }),
    AA({ status: 'wrong', follow: null }), AA({ status: 'wrong', follow: { kind: 'issue', id: 'i1' } }), AA({ status: 'holds', checkBy: T - 9 }), AA({ status: 'wrong', checkBy: T - 9, follow: { kind: 'none', why: 'fine' } })],
  ['overdue', '', '', 'overdue', 'loose', '', '', '']);
  const IA = (i) => RD.raidIssueAttention(i, T);
  eq('issues', [IA({ status: 'open', priority: 'high', target: T + 9 }), IA({ status: 'progress', priority: 'med', target: T - 1 }), IA({ status: 'open', priority: 'low', target: T }),
    IA({ status: 'open', priority: 'low' }), IA({ status: 'resolved', priority: 'high', target: T - 9 }), IA({ priority: 'high', target: T - 2 }), IA(null)],
  ['high', 'overdue', '', '', '', 'high', '']);

  /* ---- where a dependency stands */
  const g = (o) => Object.assign({ id: 'G', objectiveId: 'O2' }, o);
  const gate = (o, need) => RD.raidDepState({ src: { kind: 'gate', id: 'G' }, neededBy: need }, o, T);
  const out = (src, need, rec) => RD.raidDepState({ src: Object.assign({ kind: 'outside', name: 'Basin' }, src), neededBy: need, received: rec }, null, T);
  const k = (r) => [r.key, r.why, r.days];
  eq('a gate passed', gate(g({ plannedDate: T - 3, actualDate: T - 4 }), T + 10), { key: 'done', why: 'passed', expected: null, doneOn: T - 4, days: 0 });
  eq('a gate passed late', k(gate(g({ plannedDate: T - 6, actualDate: T - 2 }), T - 9)), ['done', 'passed', 0]);
  eq('a gate deleted', k(gate(null, T + 10)), ['risk', 'gone', 0]);
  eq('needed already (beats an overdue gate)', k(gate(g({ plannedDate: T - 5 }), T - 1)), ['late', 'needed', 1]);
  eq('its gate overdue', gate(g({ plannedDate: T - 5 }), T + 17), { key: 'risk', why: 'overdue', expected: T - 5, doneOn: null, days: 5 });
  eq('its gate undated', k(gate(g({ plannedDate: null }), T + 17)), ['risk', 'undated', 0]);
  eq('planned after it is needed', gate(g({ plannedDate: T + 24 }), T + 20), { key: 'late', why: 'after', expected: T + 24, doneOn: null, days: 4 });
  eq('planned the day it is needed', k(gate(g({ plannedDate: T + 20 }), T + 20)), ['risk', 'tight', 0]);
  eq('three days to spare is tight', k(gate(g({ plannedDate: T + 17 }), T + 20)), ['risk', 'tight', 3]);
  eq('four days to spare is fine', k(gate(g({ plannedDate: T + 16 }), T + 20)), ['ok', 'spare', 4]);
  eq('no needed-by day', k(gate(g({ plannedDate: T + 16 }), null)), ['ok', 'spare', null]);
  eq('the baseline does not move a planned date', k(gate(g({ plannedDate: T + 10, baselineDate: T + 2 }), T + 20)), ['ok', 'spare', 10]);
  eq('outside: received', out({ promised: T + 5 }, T - 3, T - 1), { key: 'done', why: 'received', expected: null, doneOn: T - 1, days: 0 });
  eq('outside: the promise went by', k(out({ promised: T - 2 }, T + 9)), ['risk', 'overdue', 2]);
  eq('outside: promised today is not late yet', k(out({ promised: T }, T + 9)), ['ok', 'spare', 9]);
  eq('outside: no promise', k(out({}, T + 9)), ['risk', 'undated', 0]);
  eq('outside: promised after it is needed', k(out({ promised: T + 12 }, T + 6)), ['late', 'after', 6]);
  eq('outside: tight, spare', [k(out({ promised: T + 8 }, T + 10)), k(out({ promised: T + 5 }, T + 10))], [['risk', 'tight', 2], ['ok', 'spare', 5]]);
  eq('outside: needed already', k(out({ promised: T + 1 }, T - 2)), ['late', 'needed', 2]);
  eq('no source reads as outside', k(RD.raidDepState({ neededBy: T + 9 }, null, T)), ['risk', 'undated', 0]);
  eq('the margin', RD.RAID_MARGIN, 3);

  /* ---- an objective's RAID log moves with it (Sales' recover stranded data) */
  const from = { assumptions: [{ aid: 'a1', objectiveId: 'O1' }, { aid: 'ax', objectiveId: 'O2' }], issues: [{ iid: 'i1', objectiveId: 'O1' }], dependencies: [{ did: 'd1', objectiveId: 'O1' }],
    raidSeq: { O1: { a: 5, i: 2, d: 1 }, O2: { a: 1 } } };
  const to = { assumptions: [], raidSeq: { O1: { a: 2, i: 7 } } };
  const r = RD.moveObjectivePayload(from, to, 'O1');
  eq('the three lists move', [r.toDoc.assumptions.map((x) => x.aid), r.toDoc.issues.length, r.toDoc.dependencies.length, r.fromDoc.assumptions.map((x) => x.aid), r.fromDoc.issues.length],
    [['a1'], 1, 1, ['ax'], 0]);
  eq('the numbering: the higher of the two, so nothing is given out twice', [r.toDoc.raidSeq.O1, r.fromDoc.raidSeq, r.moved.raidSeq, r.moved.assumptions, r.moved.issues, r.moved.dependencies],
    [{ a: 5, i: 7, d: 1 }, { O2: { a: 1 } }, 1, 1, 1, 1]);
  eq('nothing changes the documents passed in', [from.assumptions.length, to.raidSeq.O1], [2, { a: 2, i: 7 }]);
  const r2 = RD.moveObjectivePayload({ assumptions: [] }, {}, 'O1');
  eq('no numbering to move', [r2.toDoc.raidSeq, r2.moved.raidSeq], [{}, 0]);
  eq('counts for the preview', [RD.objectivePayloadCounts(from, 'O1').raid, RD.objectivePayloadCounts(from, 'O2').raid, RD.objectivePayloadCounts({}, 'O1').raid], [3, 1, 0]);
  /* a retry (the target written, the source not yet): items already there, by their own ids, are not added twice */
  const r3 = RD.moveObjectivePayload(from, { assumptions: [{ aid: 'a1', objectiveId: 'O1' }], issues: [{ iid: 'i1', objectiveId: 'O1' }], dependencies: [{ did: 'd1', objectiveId: 'O1' }] }, 'O1');
  eq('a retry does not double them', [r3.toDoc.assumptions.length, r3.toDoc.issues.length, r3.toDoc.dependencies.length, r3.moved.assumptions, r3.moved.issues, r3.moved.dependencies, r3.fromDoc.assumptions.map((x) => x.aid), r3.fromDoc.issues.length],
    [1, 1, 1, 0, 0, 0, ['ax'], 0]);
  const r4 = RD.moveObjectivePayload({ issues: [{ iid: 'i2', objectiveId: 'O1' }, { iid: 'i3', objectiveId: 'O1' }] }, { issues: [{ iid: 'i9', objectiveId: 'O1' }] }, 'O1');
  eq('items with other ids all move', r4.toDoc.issues.map((x) => x.iid), ['i9', 'i2', 'i3']);
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['items of every objective', 'if (list[i] && list[i].objectiveId === objId) out.push(list[i]);', 'if (list[i]) out.push(list[i]);'],
  ['found by the wrong key', 'if (list[i] && list[i][RAID_IDS[k]] === id) return list[i];', 'if (list[i] && list[i].id === id) return list[i];'],
  ['the numbering ignores raidSeq', 'var top = (seq && Number(seq[k])) || 0;', 'var top = 0;'],
  ['the numbering ignores the numbers there', 'raidItems(doc, k, objId).forEach(function (x) { var n = Number(x.no) || 0; if (n > top) top = n; });', ''],
  ['adding does not record the number', '    seq[k] = no;\n    return x;', '    return x;'],
  ['the fields override the number', "Object.keys(fields || {}).forEach(function (f) { if (!(f in x)) x[f] = fields[f]; });", "Object.keys(fields || {}).forEach(function (f) { x[f] = fields[f]; });"],
  ['a broken raidSeq is kept', "if (!doc.raidSeq || typeof doc.raidSeq !== 'object' || Array.isArray(doc.raidSeq)) doc.raidSeq = {};", 'if (!doc.raidSeq) doc.raidSeq = {};'],
  ['a broken raidSeq entry is kept', "if (!seq || typeof seq !== 'object') seq = doc.raidSeq[objId] = {};", 'if (!seq) seq = doc.raidSeq[objId] = {};'],
  ['deleting nothing says it did', '    if (keep.length === list.length) return false;\n', ''],
  ['an issue follow-up need not exist', "if (f.kind === 'issue') return !!raidFind(doc, 'i', f.id);", "if (f.kind === 'issue') return true;"],
  ['a risk follow-up need not exist', "if (f.kind === 'risk') return ((doc && doc.risks) || []).some(function (p) { return p && p.rid === f.id; });", "if (f.kind === 'risk') return true;"],
  ['nothing more needs no reason', "return f.kind === 'none' && !!String(f.why || '').trim();", "return f.kind === 'none';"],
  ['an assumption is overdue on its check-by day', "if (st === 'check') return a.checkBy != null && a.checkBy < today ? 'overdue' : '';", "if (st === 'check') return a.checkBy != null && a.checkBy <= today ? 'overdue' : '';"],
  ['proved wrong always needs attention', "return st === 'wrong' && !raidFollowed(doc, a) ? 'loose' : '';", "return st === 'wrong' ? 'loose' : '';"],
  ['a resolved issue still counts', "if (!it || it.status === 'resolved') return '';", "if (!it) return '';"],
  ['high priority does not count', "if (it.priority === 'high') return 'high';", ''],
  ['an issue is overdue on its fix-by day', "return it.target != null && it.target < today ? 'overdue' : '';", "return it.target != null && it.target <= today ? 'overdue' : '';"],
  ['passed late is not delivered', "if (st === 'passed' || st === 'passed-late') return { key: 'done'", "if (st === 'passed') return { key: 'done'"],
  ['a deleted gate is fine', "if (!gate) return { key: 'risk', why: 'gone'", "if (!gate) return { key: 'ok', why: 'gone'"],
  ['received is not delivered', "if (dep.received != null) return { key: 'done', why: 'received'", "if (false) return { key: 'done', why: 'received'"],
  ['the needed-by day going by is not late', "if (need != null && need < today) return r('late', 'needed', today - need);", ''],
  ['an overdue gate is fine', "if (overdue) return r('risk', 'overdue', today - expected);", ''],
  ['a promise that went by is not overdue', 'overdue = expected != null && expected < today;', 'overdue = false;'],
  ['no date is fine', "if (expected == null) return r('risk', 'undated', 0);", "if (expected == null) return r('ok', 'undated', 0);"],
  ['on the day it is needed is late', "if (expected > need) return r('late', 'after', expected - need);", "if (expected >= need) return r('late', 'after', expected - need);"],
  ['the margin is exclusive', "if (need - expected <= RAID_MARGIN) return r('risk', 'tight', need - expected);", "if (need - expected < RAID_MARGIN) return r('risk', 'tight', need - expected);"],
  ['the margin is two days', 'var RAID_MARGIN = 3;', 'var RAID_MARGIN = 2;'],
  ['the baseline moves the date', 'expected = gate.plannedDate != null ? gate.plannedDate : null;', 'expected = gate.baselineDate != null ? gate.baselineDate : gate.plannedDate;'],
  ['the RAID lists stay behind', "move('assumptions',   function (x) { return x.objectiveId === objId; }, 'aid');", ''],
  ['assumptions are matched by id', "function (x) { return x.objectiveId === objId; }, 'aid');", "function (x) { return x.objectiveId === objId; });"],
  ['issues are matched by id', "move('issues',        function (x) { return x.objectiveId === objId; }, 'iid');", "move('issues',        function (x) { return x.objectiveId === objId; });"],
  ['dependencies are matched by id', "move('dependencies',  function (x) { return x.objectiveId === objId; }, 'did');", "move('dependencies',  function (x) { return x.objectiveId === objId; });"],
  ['the key is not used', "var keep = [], has = {}, k = key || 'id';", "var keep = [], has = {}, k = 'id';"],
  ['the target is not read for duplicates', "to[name].forEach(function (x) { if (x && x[k] != null) has[x[k]] = 1; });", ''],
  ['the numbering comes from the old document only', 'var n = Math.max(Number(fseq[k]) || 0, Number(tseq[k]) || 0);', 'var n = Number(fseq[k]) || 0;'],
  ['the numbering stays behind', '      to.raidSeq[objId] = mseq; moved.raidSeq = 1; delete from.raidSeq[objId];', '      moved.raidSeq = 1;'],
  ['the preview does not count the RAID log', "return n + (doc[key] || []).filter(function (x) { return x && x.objectiveId === objId; }).length; }, 0)", "return n; }, 0)"]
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

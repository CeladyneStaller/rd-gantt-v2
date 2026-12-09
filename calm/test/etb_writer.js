/* The experiment writer's engine (mods/etb, December 9), headless on the sample logic tree: a result's cells
   (Hit, Miss, Any or a condition) and the criteria they stand for, what the results cover (the outcomes no result
   takes, the ones two can take, and the fix for each), the writer's outcomes and Same as, its templates, and
   applyWriter, which adds or saves an experiment, linked, in one change.

     node test/etb_writer.js [board]        (default out/Main.dc.html)
*/
const { Sim } = require('./dc');
const RD = require(require('./engine_path'));

const file = process.argv[2] || 'out/Main.dc.html';
const s = new Sim(file);
const X = s.ns.ETB.core;
let PASS = 0, FAIL = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { PASS++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
const ok = (c, label) => eq(label, !!c, true);
const clone = (x) => JSON.parse(JSON.stringify(x));
const doc = s.c.D.docs['EXEC-DIV-EL'];
const tree0 = () => { const t = clone(RD.etbTreesOf(doc.etbTrees['OBJ-EL-2026Q4-01']).trees.find((x) => x.tid === 't_cell7')); X.normalizeTree(t); X.syncRepeats(t); return t; };

/* ---------------------------------------------------------------- cells */
{
  const t = tree0(), e1 = t.experiments.exp_001, e2 = t.experiments.exp_002;
  const k = e1.key_reads[0];
  eq('cells of EXP-1', e1.possible_results.map((r) => X.cellText(X.cellOf(r, k.id), 'mV')), ['Miss', 'Hit', '> 80 mV']);
  eq('a key read a result doesn’t test is Any', X.cellOf(e2.possible_results[0], 'kr_002_1'), 'any');
  eq('a cell as criteria', [X.cellCriteria('k', 'hit'), X.cellCriteria('k', 'miss'), X.cellCriteria('k', 'any'), X.cellCriteria('k', { status: null, conds: [{ op: '>', value: '15' }, { op: '<=', value: '80' }] })],
    [[{ key_read_id: 'k', status: 'hit' }], [{ key_read_id: 'k', status: 'miss' }], [], [{ key_read_id: 'k', op: '>', value: '15' }, { key_read_id: 'k', op: '<=', value: '80' }]]);
  eq('a band reads as one', X.cellText({ status: null, conds: [{ op: '>', value: '15' }, { op: '<=', value: '80' }] }, 'mV'), '15 to 80 mV');
  X.setCell(t, 'exp_002', 'res_002a', 'kr_002_1', 'hit', { user: 'QA' });
  eq('setCell writes the criterion in place, the others kept', t.experiments.exp_002.possible_results[0].criteria.map((c) => c.key_read_id + ':' + c.status), ['kr_002_2:hit', 'kr_002_3:hit', 'kr_002_1:hit']);
  X.setCell(t, 'exp_002', 'res_002a', 'kr_002_1', 'any', { user: 'QA' });
  eq('Any takes it off', t.experiments.exp_002.possible_results[0].criteria.some((c) => c.key_read_id === 'kr_002_1'), false);
  const n0 = (e1.audit_log || []).length;
  X.setCell(t, 'exp_001', 'res_001b', k.id, 'miss', { user: 'QA' });
  ok(e1.audit_log.length === n0 + 1 && /criteria$/.test(e1.audit_log[n0].field) && e1.audit_log[n0].user === 'QA', 'a complete experiment’s change is in its history');
}

/* ---------------------------------------------------------------- what the results cover */
{
  const t = tree0();
  const c1 = X.coverage(t.experiments.exp_001);
  eq('EXP-1: every outcome taken, one overlap', [c1.total, c1.covered, c1.gaps.length, c1.overlaps.map((o) => o.text + ' | ' + o.aLabel + ' | ' + o.bLabel + ' | ' + o.fix.label)],
    [3, 3, 0, ['Cell 7 deviation over 80 mV | Outlier confirmed | Voltage tap fault | Make it 15 to 80 mV']]);
  const c2 = X.coverage(t.experiments.exp_002);
  eq('EXP-2: one outcome without a result', [c2.total, c2.covered, c2.gaps.map((g) => g.text), c2.gaps[0].cells], [4, 3, ['Cell 7 deviation within 15 mV with gasket thickness spread over 0.02 mm'], { kr_002_1: 'any', kr_002_2: 'hit', kr_002_3: 'miss' }]);
  const c3 = X.coverage(t.experiments.exp_003);
  eq('EXP-3: a range’s two sides are one miss', [c3.total, c3.covered, c3.gaps.map((g) => g.text)], [4, 3, ['Cell 7 deviation within 15 mV with cell 7 voltage outside 1.78 to 1.85 V']]);
  eq('EXP-1·R1 has its source’s overlap', X.coverage(t.experiments.exp_004).overlaps.length, 1);
  /* the narrow fix ends the overlap */
  const f = c1.overlaps[0].fix;
  X.setCell(t, 'exp_001', f.resultId, f.krId, f.cell, { user: 'QA' });
  eq('narrowed: no overlap, no gap', [X.coverage(t.experiments.exp_001).overlaps.length, X.coverage(t.experiments.exp_001).gaps.length], [0, 0]);
  /* two results alike: the fix makes them one */
  const e = t.experiments.exp_003;
  X.setCell(t, 'exp_003', e.possible_results[1].id, e.key_reads[0].id, X.cellOf(e.possible_results[0], e.key_reads[0].id), {});
  X.setCell(t, 'exp_003', e.possible_results[1].id, e.key_reads[1].id, X.cellOf(e.possible_results[0], e.key_reads[1].id), {});
  const ov = X.coverage(e).overlaps;
  eq('alike: merge', [ov.length, ov[0].fix.kind, ov[0].fix.keep, ov[0].fix.drop, ov[0].fix.label], [1, 'merge', e.possible_results[0].id, e.possible_results[1].id, 'Make them one result']);
  /* results that never match */
  const e4 = clone(t.experiments.exp_002);
  e4.possible_results.push({ id: 'rx', label: 'Nothing', criteria: [] }, { id: 'ry', label: 'Lost', criteria: [{ key_read_id: 'gone', status: 'hit' }] });
  eq('never: no cell, or a condition on a removed key read', X.coverage(e4).never.map((n) => n.id + ':' + n.why), ['rx:none', 'ry:orphan']);
  eq('no results: empty', X.coverage({ key_reads: [{ id: 'k', critical_value: '1', direction: '<=' }], possible_results: [] }).empty, true);
}

/* ---------------------------------------------------------------- the writer's outcomes and Same as */
{
  const reads = (n) => Array.from({ length: n }, (_, i) => ({ id: 'k' + i, critical_value: '1', direction: '<=' }));
  eq('every mix: 2, 4, 8, 16; the all-hit one first', [1, 2, 3, 4].map((n) => X.mixes(reads(n)).length), [2, 4, 8, 16]);
  eq('two reads, ordered by misses', X.mixes(reads(2)).map((c) => c.k0 + ',' + c.k1), ['hit,hit', 'hit,miss', 'miss,hit', 'miss,miss']);
  eq('more than four: none', X.mixes(reads(5)), []);
  const rows = X.mixes(reads(2)).map((c, i) => ({ id: 'r' + i, label: 'R' + i, cells: c, same: null }));
  rows[3].same = 'r2';
  const eff = X.effectiveRows(rows, reads(2));
  eq('Same as widens the result it joins', [eff.length, eff[2].cells, eff[2].members], [3, { k0: 'miss', k1: 'any' }, ['r2', 'r3']]);
  eq('a union that isn’t one result is refused', X.unionCells({ k0: 'hit', k1: 'hit' }, { k0: 'miss', k1: 'miss' }, reads(2)), null);
}

/* ---------------------------------------------------------------- templates */
{
  const t = tree0(), after = { exp: 'exp_002', res: 'res_002c' };
  const g = X.templateFill('gonogo', t, after);
  eq('Go/no-go', [g.reads.map((k) => k.name), g.rows.map((r) => r.label), g.rows.map((r) => g.next[r.id].k + (g.next[r.id].t ? ':' + g.next[r.id].t : ''))], [['Cell voltage at 2 A/cm²'], ['Go', 'No-go'], ['new', 'end:halt']]);
  ok(/^w_kr_/.test(g.reads[0].id) && g.reads[0].source_kpi_gid, 'a writer id; the KPI link kept');
  const c = X.templateFill('cause', t, after);
  eq('Find the cause', [c.reads.map((k) => k.name), c.rows.map((r) => r.label), c.rows.map((r) => c.next[r.id].k + ':' + (c.next[r.id].name || c.next[r.id].t))], [['', 'Cell voltage at 2 A/cm²'], ['Symptom gone', 'Cause found', 'Not this cause'], ['end:target_achieved', 'new:Fix the cause', 'new:Look for the next cause']]);
  const m = X.templateFill('compare', t, after);
  eq('Compare two builds', [m.reads.map((k) => k.name), m.toggle, m.rows.length, m.reads.some((k) => k.source_kpi_gid)], [['Cell voltage at 2 A/cm², build A', 'Cell voltage at 2 A/cm², build B'], 'Build: A (as built) vs B', 4, false]);
  const r = X.templateFill('repeat', t, after);
  eq('Repeat a run', [r.repeatOf, r.name, r.reads.map((k) => k.id), r.rows.map((x) => x.src)], ['exp_002', 'Gasket compression check on cells 6 to 8 (repeat)', ['kr_002_1', 'kr_002_2', 'kr_002_3'], ['res_002a', 'res_002b', 'res_002c']]);
  eq('Blank', X.templateFill('blank', t, after), { reads: [], rows: [], next: {} });
  eq('with nothing to follow: blank reads', X.templateFill('gonogo', t, null).reads.map((k) => k.name), ['']);
}

/* ---------------------------------------------------------------- applyWriter */
{
  const t = tree0();
  const g = X.templateFill('gonogo', t, { exp: 'exp_004', res: 'exp_004_r1' });
  const w = { mode: 'new', after: { exp: 'exp_004', res: 'exp_004_r1' }, name: 'Second map', hypothesis: 'h', toggle: '', test: '', reads: g.reads, rows: g.rows, next: Object.assign({}, g.next) };
  w.next[g.rows[0].id] = { k: 'new', name: 'Durability run' };
  const res = X.applyWriter(t, w);
  const e = t.experiments[res.id];
  eq('added: today’s id and code', [res.id, res.code, e.name, e.status], ['exp_005', 'EXP-5', 'Second map', 'planned']);
  eq('its key reads and results, in its own ids', [e.key_reads.map((k) => k.id), e.possible_results.map((r) => r.id + ' ' + r.label)], [['kr_005_1'], ['res_005a Go', 'res_005b No-go']]);
  eq('linked after the result it follows', t.experiments.exp_004.possible_results[0].next_experiment_ids, ['exp_005']);
  eq('what each result leads to, the new one made', [e.possible_results[0].next_experiment_ids, e.possible_results[1].terminal.type, res.made.map((x) => x.code), t.experiments.exp_006.name], [['exp_006'], 'halt', ['EXP-6'], 'Durability run']);
  eq('the maps from the writer’s ids', [res.reads[g.reads[0].id], res.rows[g.rows[0].id], res.rows[g.rows[1].id]], ['kr_005_1', 'res_005a', 'res_005b']);
  eq('a key left as it is, in the saved ids', X.remapKey('g:' + g.reads[0].id + ':0', Object.assign({}, res.reads, res.rows)), 'g:kr_005_1:0');
  eq('the root is kept', t.root_experiment_id, 'exp_001');
  eq('the tree is valid after it', X.validateTree(t).filter((i) => i.level === 'error').length, 0);
  /* saved unchanged: the same results, the same links */
  const before = clone(t.experiments.exp_002);
  const rows = X.rowsFrom(before), next = {};
  rows.forEach((r, i) => { next[r.id] = X.nextFrom(before.possible_results[i]); });
  X.applyWriter(t, { mode: 'edit', expId: 'exp_002', after: null, name: before.name, hypothesis: before.hypothesis, toggle: before.toggle, test: before.test, reads: clone(before.key_reads), rows: rows, next: next });
  const after = t.experiments.exp_002;
  eq('Step by step, saved unchanged: ids, criteria and links kept', after.possible_results.map((r) => [r.id, r.label, r.criteria, r.next_experiment_ids, r.terminal && r.terminal.type]), before.possible_results.map((r) => [r.id, r.label, r.criteria, r.next_experiment_ids, r.terminal && r.terminal.type]));
  /* a repeat through the template is a clean linked copy */
  const rp = X.templateFill('repeat', t, { exp: 'exp_002', res: 'res_002c' });
  const rr = X.applyWriter(t, { mode: 'new', after: { exp: 'exp_002', res: 'res_002c' }, repeatOf: rp.repeatOf, name: rp.name, hypothesis: rp.hypothesis, toggle: rp.toggle, test: rp.test, reads: rp.reads, rows: rp.rows, next: rp.next });
  X.syncRepeats(t);
  const re = t.experiments[rr.id];
  eq('a repeat: linked, nothing overridden', [re.repeat_of, re.code, re.overrides, re.possible_results.map((r) => r.source_result_id)], ['exp_002', 'EXP-2·R1', {}, ['res_002a', 'res_002b', 'res_002c']]);
  /* Same as: one result for two outcomes */
  const rd = [{ id: 'w_kr_a', name: 'A', critical_value: '1', direction: '<=' }, { id: 'w_kr_b', name: 'B', critical_value: '2', direction: '<=' }];
  const mx = X.mixes(rd).map((c, i) => ({ id: 'w_x_' + i, label: ['Both', 'A only', 'B only', 'Neither'][i], concl: '', cells: c, same: null, extra: [] }));
  mx[3].same = 'w_x_2';
  const sm = X.applyWriter(t, { mode: 'new', after: null, name: 'Two reads', hypothesis: '', toggle: '', test: '', reads: rd, rows: mx, next: {} });
  eq('Same as: three results, B only widened', t.experiments[sm.id].possible_results.map((r) => r.label + ' ' + r.criteria.map((c) => c.status).join()), ['Both hit,hit', 'A only hit,miss', 'B only miss']);
  eq('an unlinked one leaves the root alone', t.root_experiment_id, 'exp_001');
  /* the first experiment of an empty tree is its root */
  const e0 = X.emptyTree('O'); const f = X.applyWriter(e0, { mode: 'new', after: null, name: 'First', hypothesis: '', toggle: '', test: '', reads: rd, rows: mx.slice(0, 2), next: {} });
  eq('the first is the root', [e0.root_experiment_id, f.code], [f.id, 'EXP-1']);
}

console.log(PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exitCode = 1;

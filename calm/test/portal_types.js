/* Fuel cells and electrolyzers, and the unit a KPI reads the portal in (rdcore.js RD.portal, December 26; claude/portal-connection.md, V-1 B,
   V-2 A), headless, on made-up cells (portal_cells.js), with every number worked out here again from the table itself:
     - each analysis is of one type of cell, a sample is an electrolyzer once it has an analysis of one, and a condition on the build can
       be asked of one type only
     - when the KPIs read both types and no sample has them all, "one sample" is one of each type, and a gate's targets share theirs
       within a type; a pin holds for its own type
     - what is proposed for a KPI is of the type asked, and a unit that could be a slip doesn't hide it
     - a KPI's unit changed takes every number kept in it along: its target and typed readings, those of the KPIs linked to it or that read
       its sample, and what the experiments ask; no score moves. What reads it from the plan or Product spec keeps its own unit
   Then mutants of rdcore.js these checks must catch.

     node test/portal_types.js
*/
const fs = require('fs');
const CELLS = require('./portal_cells');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', String(g).slice(0, 1200), '\n   want', String(w).slice(0, 1200));
}
const { copy, day, M, E, P, T, FC, OBJ, OB, KB, GB, TODAY, DRY, N2, HOT, LR, ELX } = CELLS;
const r4 = (v) => (v == null ? null : Math.round(v * 1e4) / 1e4), avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, up = (v, t) => Math.min(100, 100 * v / t), down = (v, t) => Math.min(100, 100 * t / v);
const F = {}, X = {}; LR.forEach((r) => { F[r[0].slice(7)] = { j: r[4], v: r[5], x: r[7] }; }); ELX.forEach((r) => { X[r[0].slice(7)] = { v1: r[3], v2: r[4], r: r[5] * 1000 }; });
const short = (r) => r.name.slice(7);
const J = KB + 1, XO = KB + 2, V = KB + 3, H = KB + 4, G1 = GB + 1, G2 = GB + 2, SG = 'SG-FC-2026Q4-04-1';

function checks(RD) {
  const PT = RD.portal, kpi = (w, id) => w.doc.kpis.find((k) => k.id === id) || w.P.kpis.find((k) => k.id === id);
  const look = (w, o) => PT.view(w.docs, FC, OB, PT.samples(w.index), o), rule = (w, o) => look(w, { rule: Object.assign({}, w.doc.portal[OB], o) });
  const sync = (w, id) => { const ch = PT.changes(w.docs, FC, id || OB, PT.samples(w.index), TODAY); if (ch) PT.put(w.doc, ch); return ch; };
  const by = (r, l) => l.map((id) => r.by[id].map(short)), S = PT.samples(CELLS.index(true)), at = (n) => S.find((s) => s.name.slice(7) === n);
  const val = (w, id) => RD.effValue(kpi(w, id), RD.allKpis(w.docs), w.docs), sc = (w, id) => r4((RD.kpiScoreParts(kpi(w, id), RD.allKpis(w.docs), w.docs)).score);

  /* ---- which type */
  eq('every analysis the table lists has a type', Object.keys(RD.ANALYSIS_METRICS).map((a) => [a, RD.analysisType(a)]).filter((x) => !RD.ANALYSIS_TYPES[x[1]]), []);
  eq('three of them are run on electrolyzers, the rest on fuel cells', [Object.keys(RD.ANALYSIS_METRICS).filter((a) => RD.analysisType(a) === 'elx'), RD.analysisType('CLR'), RD.analysisType('made up'), RD.analysisType(''), RD.analysisType('constructor')], [['elx_polcurve', 'elx_eis', 'durability'], 'fc', '', '', '']);
  const s = (l) => ({ units: l.map((a) => ({ a: a })) });
  eq('a sample is what it was measured as; an electrolyzer, whatever else was measured on it', [['polcurve', 'eis'], ['elx_eis'], ['crossover', 'elx_polcurve'], ['made up'], []].map((l) => [PT.kind(s(l)), PT.types(s(l))]),
    [['fc', { fc: true, elx: false }], ['elx', { fc: false, elx: true }], ['elx', { fc: true, elx: true }], ['', { fc: false, elx: false }], ['', { fc: false, elx: false }]]);

  /* ---- a condition of one type */
  let w = CELLS.worldBoth(), v = look(w); const inn = (x) => x.inn.map(short), st = (x, n) => { const r = x.rows.find((y) => short(y) === n); return r && [r.state, r.why]; };
  const fcs = ['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-08', 'LR-SSC-07', 'LR-SSC-06', 'LR-SSC-03', 'LR-SSC-01', 'LR-LSC-02', 'LR-LSC-01'];
  eq('a loading asked of the fuel cells: the electrolyzers count whatever theirs is', [inn(v).sort(), v.inn.filter((x) => PT.kind(x.s) === 'elx').map(short)], [fcs.concat(['ELX-HP6-12-01', 'ELX-HP6-12-02']).sort(), ['ELX-HP6-12-02', 'ELX-HP6-12-01']]);
  const ask = (t) => rule(w, { build: [{ f: 'membrane', v: ['HP6-12'] }, Object.assign({ f: 'loading', lo: 0.15, hi: 0.25 }, t ? { t: t } : {})] });
  eq('...asked of every cell, they don’t, and it says why', [st(ask(''), 'ELX-HP6-12-02'), inn(ask('')).sort()], [['no', 'Cathode loading is 0.3, not 0.15 to 0.25.'], fcs.slice().sort()]);
  eq('...asked of the electrolyzers, a fuel cell’s doesn’t matter', [st(ask('elx'), 'ELX-HP6-12-02')[0], st(ask('elx'), 'LR-SSC-02')[0]], ['no', 'in']);
  eq('nor does a build the portal lacks, when only the other type is asked for one', (() => { const x = copy(w.index); x.runs.forEach((r) => { if (/ELX-HP6-12-02|SSC-04/.test(r.sample_name)) delete r.build; }); const y = PT.view(w.docs, FC, OB, PT.samples(x), { rule: Object.assign({}, w.doc.portal[OB], { build: [{ f: 'loading', lo: 0.15, hi: 0.25, t: 'fc' }] }) }); return [st(y, 'ELX-HP6-12-02')[0], st(y, 'LR-SSC-04')]; })(), ['in', ['blank', 'The portal has no cell build for it.']]);
  eq('in words', PT.buildText([{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25, t: 'fc' }, { f: 'stand', v: ['Greenlight 1'], t: 'elx' }]), 'base membrane HP6-12, cathode loading 0.15 to 0.25 mg Pt/cm² on fuel cells and test stand Greenlight 1 on electrolyzers');
  eq('it’s part of the plan a lock covers; which sample is pinned isn’t', (() => { const y = CELLS.worldBoth(), snap = () => copy(RD.capturePlanSnapshot(y.doc, y.P, OB)), a = snap(); y.doc.portal[OB].pin = ['a', 'b']; const b = snap(); delete y.doc.portal[OB].build[1].t; const c = snap(); return [RD.diffPlanPortal(a, b), !!RD.diffPlanPortal(b, c).rule]; })(), [null, true]);

  /* ---- one sample: one of each type */
  let one = PT.reads(v, 'one');
  eq('no sample has every KPI: the best fuel cell and the best electrolyzer', [one.sample, one.split && [short(one.split.fc), short(one.split.elx)], by(one, [J, XO, V, H])], [null, ['LR-SSC-13', 'ELX-HP6-12-02'], [['LR-SSC-13'], ['LR-SSC-13'], ['ELX-HP6-12-02'], ['ELX-HP6-12-02']]]);
  const fs1 = (n) => avg([up(F[n].j, 0.36), down(F[n].x, 1.8)]), xs1 = (n) => avg([down(X[n].v2, 1.88), down(X[n].r, 110)]);
  eq('...each type ranked by the average of its own KPIs’ scores, a tie going to the newest', one.rank.map((y) => [short(y.row), y.t, y.n, y.of, y.full, r4(y.score)]),
    fcs.filter((n) => F[n].j != null).map((n, i) => [n, 'fc', 2, 2, true, r4(fs1(n)), i]).sort((a, b) => b[5] - a[5] || a[6] - b[6]).map((x) => x.slice(0, 6)).concat(['ELX-HP6-12-02', 'ELX-HP6-12-01'].map((n) => [n, 'elx', 2, 2, true, r4(xs1(n))])));
  eq('...the other ways don’t read one, but rank them the same', [PT.reads(v, 'best').rank.length, PT.reads(v, 'best').split, by(PT.reads(v, 'best'), [J, V])], [one.rank.length, { fc: null, elx: null }, [['LR-SSC-09'], ['ELX-HP6-12-02']]]);
  w.doc.portal[OB].mode = 'one'; sync(w);
  eq('...and that is what goes into the document', [[J, XO, V, H].map((k) => val(w, k)), r4(RD.objectiveScore(OB, w.docs))], [[0.389, 1.58, 1.861, 112.4], r4(avg([100, 100, 100, down(112.4, 110)]))]);
  eq('a statistic: each over its own type’s newest', (() => { const y = CELLS.worldBoth('stat'); sync(y); return [J, XO, V, H].map((k) => [r4(val(y, k)), sc(y, k)]); })(), [[avg([0.389, 0.358, 0.363, 0.374, 0.391]), 100], [1.92, r4(down(1.92, 1.8))], [r4(avg([1.884, 1.861])), r4(200 / 3)], [r4(avg([118.2, 112.4])), r4(down(115.3, 110) * 2 / 3)]]);
  /* a cell measured as both, with every value */
  const whole = (idx) => { const x = copy(idx), r = x.runs.find((y) => /ELX-HP6-12-01/.test(y.sample_name)); r.Data.push(CELLS.unit('polcurve', 'b20', DRY, { 'j @ 0.6 V': 0.33 }), CELLS.unit('crossover', 'c02', N2, { 'j_xover corrected': 1.7 })); return x; };
  w = CELLS.worldBoth('one'); w.index = whole(w.index); v = look(w); one = PT.reads(v, 'one');
  eq('once a sample has them all, they share one again', [one.split, short(one.sample), one.rank.map(short.length ? (y) => short(y.row) : null)], [null, 'ELX-HP6-12-01', ['ELX-HP6-12-01']]);
  /* pins */
  w = CELLS.worldBoth('one'); const pin = (p, idx) => { const y = copy(w.doc.portal[OB]); y.pin = p; const r = PT.reads(PT.view(w.docs, FC, OB, PT.samples(idx || w.index), { rule: y }), 'one'); return r.split ? [short(r.split.fc), short(r.split.elx)] : short(r.sample); }, F10 = '261009_LR-SSC-10', X01 = '261007_ELX-HP6-12-01';
  eq('a pin holds for its own type; the other goes on reading its best', [pin(F10), pin(X01), pin([F10, X01]), pin(['261006_LR-SSC-05', X01]), pin([])], [['LR-SSC-10', 'ELX-HP6-12-02'], ['LR-SSC-13', 'ELX-HP6-12-01'], ['LR-SSC-10', 'ELX-HP6-12-01'], ['LR-SSC-13', 'ELX-HP6-12-01'], ['LR-SSC-13', 'ELX-HP6-12-02']]);
  eq('...also once a sample turns up that has them all, until that one is pinned', [pin(F10, whole(w.index)), pin(X01, whole(w.index)), pin('', whole(w.index))], [['LR-SSC-10', 'ELX-HP6-12-02'], 'ELX-HP6-12-01', 'ELX-HP6-12-01']);
  eq('the names a pin holds', [PT.pins({ pin: 'a' }), PT.pins({ pin: ['a', 'b'] }), PT.pins({ pin: ['', 'b'] }), PT.pins({ pin: '' }), PT.pins(null)], [['a'], ['a', 'b'], ['b'], [], []]);
  eq('one set apart goes its own way beside them', (() => { const y = CELLS.worldBoth('one'); kpi(y, XO).follow.way = 'stat'; const r = PT.reads(look(y), 'one'); return [by(r, [XO])[0].length, by(r, [J, V])]; })(), [5, [['LR-SSC-13'], ['ELX-HP6-12-02']]]);
  eq('only one type on the toggle: one sample, as before', (() => { const y = CELLS.worldBoth('one'); [V, H].forEach((k) => { kpi(y, k).follow.way = 'best'; }); const r = PT.reads(look(y), 'one'); return [r.split, short(r.sample)]; })(), [null, 'LR-SSC-13']);

  /* ---- a gate that reads both */
  w = CELLS.worldBoth(); v = look(w); let r = PT.reads(v, 'best', true); const g = (id) => v.gs.find((d) => d.id === id);
  eq('its targets read their own type’s samples', [by(r, [G1, G2]), PT.mates(v, g(G1)).map((d) => d.id), r.pool[G1].length, r.pool[G2].length], [[['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11'], ['ELX-HP6-12-02', 'ELX-HP6-12-01']], [G1], 11, 2]);
  w.doc.kpis.push({ id: 'G3', objectiveId: OB, hostType: 'stageGate', hostId: SG, name: 'H₂ crossover, corrected', unit: 'mA/cm²', direction: 'down', target: 1.8, targetType: 'demonstration', order: 2, follow: { a: 'crossover', key: 'j_xover corrected', cond: N2, step: 'best', way: 'stat', stat: 'max', n: 5, of: 'new' } });
  kpi(w, G1).follow.n = 5; v = look(w); r = PT.reads(v, 'best', true);
  eq('two of one type share theirs: a cell that lacks one of the two values is passed over', [PT.mates(v, g(G1)).map((d) => d.id), PT.mates(v, g(G2)).map((d) => d.id), by(r, ['G3', G1])], [[G1, 'G3'], [G2], [['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09'], ['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09']]]);
  kpi(w, 'G3').follow.n = 7; kpi(w, G1).follow.n = 7;
  eq('...LR-SSC-08 has a crossover but no current density', [by(PT.reads(look(w), 'best', true), ['G3'])[0].indexOf('LR-SSC-08'), by(PT.reads(look(w, { rule: w.doc.portal[OB], same: { [SG]: false } }), 'best', true), ['G3'])[0].indexOf('LR-SSC-08')], [-1, 5]);
  w.index = whole(w.index); v = look(w);
  eq('once a sample has every value of the gate, they share it across types', [PT.mates(v, g(G1)).map((d) => d.id), by(PT.reads(v, 'best', true), [G1, G2])], [[G1, G2, 'G3'], [['ELX-HP6-12-01'], ['ELX-HP6-12-01']]]);
  /* it passes */
  w = CELLS.worldBoth(); [G1, G2].forEach((k) => { kpi(w, k).follow.n = 2; }); kpi(w, G1).target = 0.35;
  eq('it passes on the samples of both, the day the last was analyzed', sync(w).pass, [{ id: SG, day: day('2026-10-13'), by: ['261012_LR-SSC-13', '261012_LR-SSC-12', '261009_ELX-HP6-12-02', '261007_ELX-HP6-12-01'] }]);
  w = CELLS.worldBoth(); [G1, G2].forEach((k) => { kpi(w, k).follow.way = 'best'; kpi(w, k).targetType = 'demonstration'; });
  eq('shown once: by the first of each type to reach its target', sync(w).pass, [{ id: SG, day: day('2026-10-08'), by: ['261007_LR-SSC-06', '261007_ELX-HP6-12-01'] }]);
  w = CELLS.worldBoth(); [G1, G2].forEach((k) => { kpi(w, k).follow.way = 'best'; kpi(w, k).targetType = 'demonstration'; }); kpi(w, G2).target = 1.85;
  eq('...not while one type hasn’t', sync(w).pass, []);
  w = CELLS.worldBoth(); [G1, G2].forEach((k) => { kpi(w, k).follow.way = 'best'; kpi(w, k).targetType = 'demonstration'; }); sync(w); const gt = w.doc.stageGates.find((x) => x.id === SG); gt.actualDate = null; gt.completionMethod = null; PT.unpass(gt, w.doc, Date.parse('2026-10-13T18:00:00Z'));
  const later = (name, hm, u, more) => w.index.runs.push(Object.assign(CELLS.entry(60 + w.index.runs.length, name, '2026-10-13', M, CELLS.B(more), u), { timestamp: '2026-10-13T' + hm + ':00Z' }));
  later('261012_LR-SSC-14', '18:30', [CELLS.unit('polcurve', 'b20', DRY, { 'j @ 0.6 V': 0.37 })]);
  eq('un-passed by hand, it waits for a later sample of each type', [sync(w).pass, gt.actualDate], [[], null]);
  later('261012_ELX-HP6-12-03', '19:00', [CELLS.unit('elx_polcurve', 'b04', HOT, { 'V @ 2 A/cm²': 1.85 })], { loading: 0.3 });
  eq('...then those two pass it', sync(w).pass, [{ id: SG, day: day('2026-10-13'), by: ['261012_LR-SSC-14', '261012_ELX-HP6-12-03'] }]);

  /* ---- each KPI's own score */
  w = CELLS.worldBoth('stat'); v = look(w); const parts = PT.parts(v, PT.reads(v, 'stat').by, 'stat'); sync(w);
  eq('the score of each KPI in a draft is the one it gets once saved', [J, XO, V, H, G1, G2].map((k) => [r4(parts[k].score), parts[k].n, parts[k].expected]), [J, XO, V, H, G1, G2].map((k) => { const p = RD.kpiScoreParts(kpi(w, k), RD.allKpis(w.docs), w.docs); return [r4(p.score), p.n, p.expected]; }));

  /* ---- what is proposed */
  const guess = (n, u, d, t, l) => { const x = PT.guess({ id: 'a', name: n, unit: u, direction: d, hostType: 'keyResult' }, [], l || S, t); return x && [x.a, x.key, PT.condText(x.cond)]; };
  eq('of the type asked', [guess('High-frequency resistance', 'mΩ·cm²', 'down', 'fc'), guess('High-frequency resistance', 'mΩ·cm²', 'down', 'elx'), guess('H₂ crossover', 'mA/cm²', 'down', 'elx'), guess('Cell voltage at 1 A/cm²', 'V', 'down', 'fc'), guess('Cell voltage at 1 A/cm²', 'V', 'down', 'elx')],
    [['eis', 'HFR', '80 °C, 95% RH, 150 kPa'], ['elx_eis', 'HFR', '80 °C, 30 barg'], null, null, ['elx_polcurve', 'V @ 1 A/cm²', '80 °C, 30 barg']]);
  eq('of either, when none is asked', guess('High-frequency resistance', 'mΩ·cm²', 'down'), ['eis', 'HFR', '80 °C, 95% RH, 150 kPa']);
  eq('an electrolyzer has no humidity to match, whatever the name says; a fuel cell does', [guess('High-frequency resistance, 20% RH', 'mΩ·cm²', 'down', 'elx'), guess('High-frequency resistance, 20% RH', 'mΩ·cm²', 'down', 'fc'), guess('High-frequency resistance, 60 °C, 20% RH', 'mΩ·cm²', 'down', 'elx', [])], [['elx_eis', 'HFR', '80 °C, 30 barg'], ['eis', 'HFR', '80 °C, 20% RH, 150 kPa'], ['elx_eis', 'HFR', '60 °C']]);
  eq('a unit that could be a slip doesn’t hide the value; a share, a time or words nobody knows does', ['mV', 'A/cm²', '%', 'h', 'cycles', 'mΩ·cm² (hot)', 'mΩ·cm²'].map((u) => (guess('High-frequency resistance', u, 'down', 'fc') || [])[1] || null), ['HFR', 'HFR', null, null, null, null, 'HFR']);
  eq('...a CV in % is one of the value all the same', PT.guess({ id: 'a', name: 'High-frequency resistance', unit: '%', direction: 'down', hostType: 'keyResult', targetType: 'statistical', statistic: 'cv', readCount: 5 }, [], S, 'elx').a, 'elx_eis');

  /* ---- units */
  const u1 = (a, k) => PT.units({ a: a, key: k });
  eq('what a value can be read in, the portal’s own first', [u1('elx_polcurve', 'V @ 2 A/cm²'), u1('elx_polcurve', 'ΔV @ 2 A/cm²'), u1('polcurve', 'j @ 0.6 V'), u1('eis', 'HFR'), u1('crossover', 'R_short'), u1('crossover', 'j_xover corrected'), u1('ecsa', 'Average ECSA'), u1('durability', 'Degradation rate'), u1('durability', 'Duration'), u1('activation', 'Duration'), u1('cleaning', 'Cycles run'), u1('fc_durability', 'OCV loss'), u1('x', 'y'), PT.units(null)],
    [['V', 'mV'], ['mV', 'V'], ['A/cm²', 'mA/cm²'], ['mΩ·cm²', 'Ω·cm²'], ['Ω·cm²', 'mΩ·cm²'], ['mA/cm²', 'A/cm²', 'µA/cm²'], ['m²/g', 'cm²/mg'], ['µV/h', 'mV/h', 'mV/kh', 'V/kh'], ['h', 'min', 'days', 'kh'], ['min', 'h', 'days'], ['cycles'], ['%'], [], []]);
  const f = PT.factor;
  eq('what a number is multiplied by', [f('A/cm²', 'mA/cm²'), f('mΩ·cm²', 'Ω·cm²'), f('ohm cm2', 'mΩ·cm²'), f('µV/h', 'mV/kh'), f('h', 'days'), f('m²/g', 'cm²/mg'), f('mV', 'mV'), f(' V', 'V '), f('widgets', 'widgets')].map(r4), [1000, 0.001, 1000, 1, 0.0417, 10, 1, 1, 1]);
  eq('nothing, when they measure different things or one isn’t known', [f('mV', 'µV/h'), f('V', '%'), f('widgets', 'V'), f('', 'V'), f('V', ''), f('', ''), f(null, undefined)], [null, null, null, null, null, null, null]);

  /* ---- a KPI's unit changed: every number kept in it goes with it */
  const J1 = 'KPI-FC-2026Q4-03-1-1', R1 = 'KPI-FC-2026Q4-03-2-2', reading = (id, k, v2, o) => Object.assign({ id: id, kpiId: k, value: v2, timestamp: 5, note: '' }, o);
  const tree = () => ({ tid: 't1', name: 'Main', experiments: { e1: { id: 'e1', key_reads: [{ id: 'k1', source_kpi_gid: J1, unit: 'A/cm²', critical_value: '0.4', critical_value_hi: '', direction: '>=' }, { id: 'k2', name: 'Its own', unit: 'V', critical_value: '1.8' }, { id: 'k3', source_kpi_gid: 'kid', unit: 'A/cm²', critical_value: 0.3, critical_value_hi: '0.35' }],
    possible_results: [{ id: 'r1', criteria: [{ key_read_id: 'k1', op: '>=', value: '0.42' }, { key_read_id: 'k1', status: 'hit' }, { key_read_id: 'k2', op: '<', value: '1.7' }, { key_read_id: 'k1', op: '=', value: 'high' }] }] }, e2: null } });
  const rich = () => {
    const y = CELLS.world(), k = (o) => y.doc.kpis.push(Object.assign({ objectiveId: OBJ, hostType: 'stageGate', hostId: 'SG-FC-2026Q4-03-1', direction: 'up', targetType: 'demonstration' }, o));
    k({ id: 'kid', name: '', linkParent: J1, linkType: 'contribute', target: 0.35 }); k({ id: 'kidkid', name: '', linkParent: 'kid', linkType: 'contribute', target: 0.3 }); k({ id: 'direct', name: '', linkParent: J1, linkType: 'direct', target: null });
    k({ id: 'twin', name: 'Its spread', readsFrom: J1, targetType: 'statistical', statistic: 'range', readCount: 5, unit: 'A/cm²', direction: 'down', target: 0.05 }); k({ id: 'share', name: 'Its CV', readsFrom: J1, targetType: 'statistical', statistic: 'cv', readCount: 5, unit: '%', direction: 'down', target: 5 });
    k({ id: 'band', name: 'A band', readsFrom: J1, unit: 'A/cm²', direction: 'range', target: { lo: 0.36, hi: 0.44 }, rangeSpec: { mode: 'pct', center: 0.4, pct: 10 } }); k({ id: 'else', name: 'Another', unit: 'A/cm²', target: 0.5 });
    y.doc.kpiUpdates.push(reading('u1', J1, 0.36), reading('u2', 'kid', 0.34), reading('u3', 'else', 0.5), reading('u4', J1, 0.374, { src: { portal: 'analysis', job_id: 'j9', sample: 'S', bucket: 'polcurve', key: 'j @ 0.6 V' } }), reading('u5', J1, 'n/a'));
    y.doc.etbTrees = { [OBJ]: { schema: 2, trees: [tree()], activeTid: 't1' } };
    return y;
  };
  w = rich(); sync(w, OBJ);
  const score0 = r4(RD.objectiveScore(OBJ, w.docs)), all0 = ['kid', 'kidkid', 'twin', 'share', 'band', J1].map((k) => [val(w, k), sc(w, k)]), before = JSON.stringify(w.doc);
  eq('the KPIs whose numbers are in its unit: linked at any depth, or another statistic of its readings; not a CV', PT.unitKin(w.docs, J1).map((x) => [x.k.id, x.key, x.borrows]), [[J1, FC, false], ['kid', FC, false], ['direct', FC, false], ['twin', FC, true], ['band', FC, true], ['kidkid', FC, false]]);
  eq('nothing in the way', PT.unitStop(w.docs, FC, J1), null);
  eq('changed', PT.setUnit(w.docs, FC, { id: J1, unit: 'mA/cm²' }), true);
  eq('its own target, and theirs; the unit of those that have one', [J1, 'kid', 'kidkid', 'direct', 'twin', 'band', 'share', 'else'].map((id) => { const k = kpi(w, id); return [k.unit || '', k.target, RD.kpiUnit(k, w.doc.kpis)]; }),
    [['mA/cm²', 420, 'mA/cm²'], ['', 350, 'mA/cm²'], ['', 300, 'mA/cm²'], ['', null, 'mA/cm²'], ['mA/cm²', 50, 'mA/cm²'], ['mA/cm²', { lo: 360, hi: 440 }, 'mA/cm²'], ['%', 5, '%'], ['A/cm²', 0.5, 'A/cm²']]);
  eq('a band’s middle, not its width', kpi(w, 'band').rangeSpec, { mode: 'pct', center: 400, pct: 10 });
  eq('the readings typed on them; an imported one says how it comes from what the portal stores', ['u1', 'u2', 'u3', 'u4', 'u5'].map((id) => { const u = w.doc.kpiUpdates.find((x) => x.id === id); return [u.value, (u.src || {}).scale, (u.src || {}).value_raw]; }), [[360, null, null], [340, null, null], [0.5, null, null], [374, 1000, 0.374], ['n/a', null, null]]);
  const e1 = () => w.doc.etbTrees[OBJ].trees[0].experiments.e1;
  eq('what the experiments ask of them, as it was typed', [e1().key_reads.map((q) => [q.unit, q.critical_value, q.critical_value_hi]), e1().possible_results[0].criteria.map((c) => c.value || c.status)], [[['mA/cm²', '400', ''], ['V', '1.8', null], ['mA/cm²', 300, '350']], ['420', 'hit', '1.7', 'high']]);
  sync(w, OBJ);
  eq('and once the portal’s readings follow, every value is the same thing in the other unit, and no score has moved', [r4(RD.objectiveScore(OBJ, w.docs)), ['kid', 'kidkid', 'twin', 'share', 'band', J1].map((k) => [val(w, k), sc(w, k)])], [score0, all0.map((x, i) => [x[0] == null ? null : i === 3 ? x[0] : Number((x[0] * 1000).toPrecision(12)), x[1]])]);
  PT.setUnit(w.docs, FC, { id: J1, unit: 'A/cm²' }); sync(w, OBJ);
  eq('changed back, the document is as it was, to the letter', JSON.stringify(w.doc) === before, true);
  /* the number kept, one typed again, a unit that doesn't convert */
  w = rich(); PT.setUnit(w.docs, FC, { id: J1, unit: 'mA/cm²', keep: true });
  eq('a unit that was mistyped: the numbers stay, the unit is put right wherever it stands', [[J1, 'kid', 'twin'].map((id) => [kpi(w, id).unit || '', kpi(w, id).target]), w.doc.kpiUpdates.find((u) => u.id === 'u1').value, e1().key_reads[0].critical_value, e1().key_reads[0].unit], [[['mA/cm²', 0.42], ['', 0.35], ['mA/cm²', 0.05]], 0.36, '0.4', 'mA/cm²']);
  w = rich(); PT.setUnit(w.docs, FC, { id: J1, unit: 'mA/cm²', target: 410 });
  eq('a target typed again is the one it gets', [kpi(w, J1).target, kpi(w, 'kid').target], [410, 350]);
  w = rich(); kpi(w, R1).unit = 'mV'; w.doc.kpiUpdates.push(reading('u6', R1, 62)); PT.setUnit(w.docs, FC, { id: R1, unit: 'mΩ·cm²', target: 75 });
  eq('from a unit that doesn’t convert, the numbers stay', [kpi(w, R1).unit, kpi(w, R1).target, w.doc.kpiUpdates.find((u) => u.id === 'u6').value], ['mΩ·cm²', 75, 62]);
  w = rich(); kpi(w, J1).target = null; kpi(w, J1).unit = ''; PT.setUnit(w.docs, FC, { id: J1, unit: 'A/cm²' });
  eq('no target and no unit yet: it gets the unit', [kpi(w, J1).unit, kpi(w, J1).target, kpi(w, 'kid').target], ['A/cm²', null, 0.35]);
  eq('there is nothing to change on a KPI that isn’t there', PT.setUnit(w.docs, FC, { id: 'nope', unit: 'V' }), false);
  /* put back from the history: the KPI itself is back already, the rest follows */
  w = rich(); const b1 = JSON.stringify(w.doc); PT.setUnit(w.docs, FC, { id: J1, unit: 'mA/cm²' }); Object.assign(kpi(w, J1), { unit: 'A/cm²', target: 0.42 }); PT.setUnit(w.docs, FC, { id: J1, unit: 'A/cm²', from: 'mA/cm²', rest: true });
  eq('its unit and target put back by themselves: what was kept in it follows', JSON.stringify(w.doc) === b1, true);
  /* with the portal's readings in, whichever way it was changed: they are in its unit both times */
  eq('the same with what it reads of the portal, to the letter: converted, and with the numbers kept', [false, true].map((keep) => { const y = rich(); sync(y, OBJ); const b2 = JSON.stringify(y.doc); PT.setUnit(y.docs, FC, { id: J1, unit: 'mA/cm²', keep }); const as = JSON.stringify(y.doc); sync(y, OBJ); const same = JSON.stringify(y.doc) === as; Object.assign(kpi(y, J1), { unit: 'A/cm²', target: 0.42 }); PT.setUnit(y.docs, FC, { id: J1, unit: 'A/cm²', from: 'mA/cm²', keep, rest: true }); return [same, JSON.stringify(y.doc) === b2]; }), [[true, true], [true, true]]);
  /* what stops it */
  const stop = (fn) => { const y = rich(); fn(y); const x = PT.unitStop(y.docs, FC, J1); return x && [x.why, x.k.id]; };
  eq('a linked KPI has the unit of the one it is linked to', stop((y) => { y.doc.kpis.push({ id: 'top', objectiveId: OBJ, hostType: 'keyResult', hostId: 'x', name: 'Above', unit: 'A/cm²', target: 1 }); kpi(y, J1).linkParent = 'top'; }), ['linked', 'top']);
  eq('...not when what it was linked to is gone', stop((y) => { kpi(y, J1).linkParent = 'gone'; }), null);
  const far = { id: 'far', objectiveId: 'OBJ-X', hostType: 'keyResult', hostId: 'x', name: '', linkParent: J1, linkType: 'contribute', direction: 'up' };
  eq('a linked KPI on another objective is in the way only with a number of its own', [stop((y) => { y.doc.kpis.push(Object.assign({}, far, { target: null })); }), stop((y) => { y.doc.kpis.push(Object.assign({}, far, { target: 0.4 })); }), stop((y) => { y.doc.kpis.push(Object.assign({}, far, { target: 0.4, linkType: 'direct' })); }), stop((y) => { y.doc.kpis.push(Object.assign({}, far, { target: null })); y.doc.kpiUpdates.push(reading('f', 'far', 0.4)); }),
    stop((y) => { y.docs['SPEC-DIV-FC'] = { kpis: [Object.assign({}, far, { objectiveId: OBJ, target: 0.4 })], kpiUpdates: [] }; }), stop((y) => { y.doc.kpis.push(Object.assign({}, far, { objectiveId: OBJ, target: null, final: { value: 0.4 } })); })], [null, ['kin', 'far'], null, ['kin', 'far'], ['kin', 'far'], ['kin', 'far']]);
  eq('so is a sample borrowed into another KPI’s unit', stop((y) => { y.doc.kpis.push({ id: 'z', objectiveId: OBJ, hostType: 'keyResult', hostId: 'x', name: 'Z', unit: 'V', target: 1 }); kpi(y, 'twin').linkParent = 'z'; }), ['kin', 'twin']);
  eq('one that follows the portal itself has a unit of its own to change', (() => { const y = rich(); kpi(y, 'twin').follow = copy(kpi(y, J1).follow); return PT.unitKin(y.docs, J1).map((x) => x.k.id).indexOf('twin'); })(), -1);
  eq('another objective’s numbers are never touched', (() => { const y = rich(); y.doc.kpis.push(Object.assign({}, far, { target: 0.4 })); PT.setUnit(y.docs, FC, { id: J1, unit: 'mA/cm²' }); return kpi(y, 'far').target; })(), 0.4);
  eq('an experiment tree kept the way it was before there were several', (() => { const y = rich(); y.doc.etbTrees[OBJ] = tree(); PT.setUnit(y.docs, FC, { id: J1, unit: 'mA/cm²' }); return y.doc.etbTrees[OBJ].experiments.e1.key_reads[0].critical_value; })(), '400');

  /* ---- what reads it from elsewhere, in a unit of its own */
  w = CELLS.world(); sync(w, OBJ);
  w.P.kpis.push({ id: 'MS', hostType: 'milestone', hostId: 'M1', name: 'Dry current density', unit: 'A/cm²', direction: 'up', target: 0.4, sources: [J1] }, { id: 'PR', hostType: 'product', hostId: 'P1', name: 'Dry current density', unit: 'A/cm²', direction: 'up', target: 0.4, sources: [J1] },
    { id: 'PM', hostType: 'product', hostId: 'P1', name: 'In mA', unit: 'mA/cm²', direction: 'up', target: 400, sources: [J1] }, { id: 'P0', hostType: 'product', hostId: 'P1', name: 'No unit', unit: '', direction: 'up', target: 0.4, sources: [J1] }, { id: 'PX', hostType: 'product', hostId: 'P1', name: 'Words', unit: 'amps', direction: 'up', target: 0.4, sources: [J1] });
  const read = () => ['MS', 'PR', 'PM', 'P0', 'PX'].map((k) => [val(w, k), sc(w, k)]), s97 = r4(up(0.391, 0.4));
  eq('each reads it in its own unit; one with none, or words nobody knows, as it is', read(), [[0.391, s97], [0.391, s97], [391, s97], [0.391, s97], [0.391, s97]]);
  PT.setUnit(w.docs, FC, { id: J1, unit: 'mA/cm²' }); sync(w, OBJ);
  eq('the objective’s KPI in another unit: they read what they read before', read().slice(0, 3), [[0.391, s97], [0.391, s97], [391, s97]]);
  eq('a milestone takes the best of its sources, each in its own unit', (() => { const y = CELLS.world(); y.doc.kpis.push({ id: 'a', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'A', unit: 'V', target: 1 }, { id: 'b', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'B', unit: 'mV', target: 1 }); y.doc.kpiUpdates.push(reading('1', 'a', 0.6), reading('2', 'b', 650)); y.P.kpis.push({ id: 'MS', hostType: 'milestone', hostId: 'M1', name: 'V', unit: 'V', direction: 'up', target: 0.7, sources: ['a', 'b'] }); return [RD.effValue(y.P.kpis[0], RD.allKpis(y.docs), y.docs), RD.effValueSource(y.P.kpis[0], RD.allKpis(y.docs), y.docs).src]; })(), [0.65, 'b']);
  eq('its statistic of a source’s readings converts too; a CV is a share', ['average', 'cv'].map((q) => { const y = CELLS.world(); y.doc.kpis.push({ id: 'a', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'A', unit: 'mV', target: 1 }); y.doc.kpiUpdates.push(reading('1', 'a', 600), reading('2', 'a', 700)); y.P.kpis.push({ id: 'MS', hostType: 'milestone', hostId: 'M1', name: 'V', unit: 'V', direction: 'up', target: 0.7, targetType: 'statistical', statistic: q, readCount: 2, sources: ['a'] }); return r4(RD.effValue(y.P.kpis[0], RD.allKpis(y.docs), y.docs)); }), [0.65, r4(100 * Math.sqrt(5000) / 650)]);
  eq('a product’s KPI reading a CV, or one that follows the portal as one: as it is', (() => { const y = CELLS.world(); sync(y, OBJ); y.doc.kpis.push({ id: 'a', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'A', unit: 'mV', targetType: 'statistical', statistic: 'cv', readCount: 2, target: 1 }); y.doc.kpiUpdates.push(reading('1', 'a', 600), reading('2', 'a', 700)); const c = 'KPI-FC-2026Q4-03-3-G2'; kpi(y, c).unit = 'mA/cm²'; y.P.kpis.push({ id: 'P1', hostType: 'product', hostId: 'P1', unit: 'V', direction: 'down', target: 9, sources: ['a'] }, { id: 'P2', hostType: 'product', hostId: 'P1', unit: 'A/cm²', direction: 'down', target: 9, sources: [c] }); return ['P1', 'P2'].map((k) => r4(val(y, k)) === r4(val(y, k === 'P1' ? 'a' : c))); })(), [true, true]);

  /* ---- what the portal says of a sample */
  w = CELLS.worldBoth('one'); sync(w); const say = (n) => { const full = S.find((x) => x.name.slice(7) === n).name; return PT.says(w.docs, [FC], S, [full])[full].filter((x) => x.objective && x.objective.id === OB).map((x) => x.say); }, so = 'The objective scores ' + Math.floor(avg([100, 100, 100, down(112.4, 110)])) + '.', gate = ' Stage-gate SG-A1 reads it too.';
  eq('one of each type: the one its KPIs read, and another', ['LR-SSC-13', 'LR-SSC-10', 'ELX-HP6-12-02', 'ELX-HP6-12-01'].map((n) => say(n)[0]), ['The fuel cell KPIs read this one, the best fuel cell. ' + so + gate, 'The fuel cell KPIs read 261012_LR-SSC-13, which does better. ' + so, 'The electrolyzer KPIs read this one, the best electrolyzer. ' + so + gate, 'The electrolyzer KPIs read 261009_ELX-HP6-12-02, which does better. ' + so + gate]);
  w.doc.portal[OB].pin = [F10]; sync(w); eq('...pinned', [/^The fuel cell KPIs read this one, which is pinned\. /.test(say('LR-SSC-10')[0]), /^The electrolyzer KPIs read this one, the best electrolyzer\. /.test(say('ELX-HP6-12-02')[0])], [true, true]);
  w = CELLS.worldBoth('one'); kpi(w, XO).follow.way = 'best'; sync(w); eq('...with one set apart', /^The fuel cell KPIs that share one sample read this one, the best fuel cell\. /.test(say('LR-SSC-13')[0]), true);
  w = CELLS.worldBoth(); kpi(w, V).target = 1.7; kpi(w, H).target = 60; const r1 = w.index.runs.find((x) => /ELX-HP6-12-01/.test(x.sample_name)); r1.Data[1].key_values.HFR = 0.1; sync(w);
  const S2 = PT.samples(w.index), top = PT.reads(PT.view(w.docs, FC, OB, S2), 'one').split.fc.name;
  eq('the best of its type overall, though others read better on each KPI', (() => { const y = PT.reads(PT.view(w.docs, FC, OB, S2), 'best'), l = y.rank.filter((q) => q.t === 'fc'); return [top === l[0].row.name, PT.says(w.docs, [FC], S2, [top])[top].filter((x) => x.objective.id === OB)[0].say.indexOf(by(y, [J])[0][0] === short(l[0].row) || by(y, [XO])[0][0] === short(l[0].row) ? 'It’s the best so far for' : 'It’s the best fuel cell overall, though others read better on each KPI.')]; })(), [true, 0]);

  /* ---- as the broker runs it, and with the memo on */
  w = CELLS.worldBoth('one'); const run = PT.run({ docs: { portfolio: w.P, [FC]: copy(w.doc) }, index: w.index, today: TODAY, names: ['261009_ELX-HP6-12-02'] }), w2 = CELLS.worldBoth('one'), c2 = sync(w2, OB);
  eq('one run finds what the page does, for the objective that reads both', [run.follow, run.docs[FC].map((c) => c.objId).sort(), JSON.stringify(run.docs[FC].find((c) => c.objId === OB).put) === JSON.stringify(c2.put), /^The electrolyzer KPIs read this one/.test(run.says['261009_ELX-HP6-12-02'][0].say)], [2, [OBJ, OB], true, true]);
  w = CELLS.worldBoth('stat'); sync(w); w.P.kpis.push({ id: 'PR', hostType: 'product', hostId: 'P1', name: 'x', unit: 'mV', direction: 'down', target: 1900, sources: [V] });
  const every = () => RD.allKpis(w.docs).map((k) => [RD.effValue(k, RD.allKpis(w.docs), w.docs), RD.kpiScoreParts(k, RD.allKpis(w.docs), w.docs)]).concat([RD.objectiveScore(OB, w.docs), PT.reads(look(w), 'one').rank.map((x) => [x.row.name, x.score])]), off = JSON.stringify(every());
  RD.cacheOn('t2'); const on = JSON.stringify(every()), on2 = JSON.stringify(every()); RD.cacheOff();
  eq('with the engine’s memo on, the same answers', [on === off, on2 === off, val(w, 'PR')], [true, true, 1872.5]);
}

/* ------------------------------------------------------------------------------------------------------------- run */
checks(loadRD(RD_SRC));

const MUTANTS = [
  ['an electrolyzer with a crossover is a fuel cell', "return o.elx ? 'elx' : o.fc ? 'fc' : '';", "return o.fc ? 'fc' : o.elx ? 'elx' : '';"],
  ['durability is a fuel cell’s', "elx_eis: 'elx', durability: 'elx'", "elx_eis: 'elx', durability: 'fc'"],
  ['a condition of one type is asked of every cell', "return portalAsked(b) && (!b.t || b.t === t); }); }", "return portalAsked(b); }); }"],
  ['the type of a condition isn’t said', "+ (ANALYSIS_TYPES[b.t] ? ' on ' + portalLow(ANALYSIS_TYPES[b.t]) + 's' : '')", ""],
  ['one sample is one for both types', "    if (!by.fc.length || !by.elx.length) return null;\n", "    return null;\n"],
  ['one of each type, though a sample has them all', "if (!kept && v.inn.some(function (x) { return ds.every(", "if (false && v.inn.some(function (x) { return ds.every("],
  ['a pin gives way once a sample has them all', "var pins = portalPins(v.rule), kept = v.inn.some(", "var pins = [], kept = v.inn.some("],
  ['a pin holds for both types', "var x = pinned.filter(function (y) { return g.ds.some(function (d) { return y.vals[d.id]; }); })[0]", "var x = pinned[0]"],
  ['only the first of two pins holds', "function portalPins(r) { var p = r && r.pin; return Array.isArray(p) ? p.filter(Boolean)", "function portalPins(r) { var p = r && r.pin; return Array.isArray(p) ? p.slice(0, 1)"],
  ['each type is ranked by the newest', "return (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || portalNewest(a.row.s, b.row.s); });\n  }\n  /* the targets of a gate", "return portalNewest(a.row.s, b.row.s); });\n  }\n  /* the targets of a gate"],
  ['set apart, a KPI still shares the type’s sample', "v.ks.forEach(function (d) { if (d.way) out.by[d.id] = own(d, d.way); });\n      split.forEach", "split.forEach"],
  ['a gate’s targets share across types with no sample to share', "return l.filter(function (x) { return portalT(x) === portalT(d); });\n  }", "return l;\n  }"],
  ['a gate’s targets of one type go their own ways', "return l.filter(function (x) { return portalT(x) === portalT(d); });\n  }", "return [d];\n  }"],
  ['a gate passes on one type alone', "if (y) add(y); else open = true;\n    });", "if (y) add(y);\n    });\n    if (!names.length) open = true;"],
  ['a gate shown once names one type’s cell', "l.forEach(function (m) { done[m.id] = 1; });", "bests.forEach(function (m) { done[m.id] = 1; });"],
  ['a draft’s KPI scores leave the statistic out', "var map = portalDocs(v, portalDoc(v, by, mode)), all = allKpis(map), at = {}, out = {};", "var map = portalDocs(v, portalDoc(v, by, 'best')), all = allKpis(map), at = {}, out = {};"],
  ['what is proposed is of either type', "return !type || analysisType(x[0]) === type; }); };", "return true; }); };"],
  ['an electrolyzer’s humidity is matched', "analysisType(x[0]) === 'elx' ? portalCond(Object.assign({}, want, { RH_pct: null })) : want", "want"],
  ['a unit that is a slip hides the value', "if (!l.length && !cv && q && PORTAL_SLIP[q[0]]) l = means(null);", ""],
  ['a share is taken for a slip', "if (!l.length && !cv && q && PORTAL_SLIP[q[0]]) l = means(null);", "if (!l.length && !cv) l = means(null);"],
  ['any unit is offered, however far off', "return u !== m.unit && x != null && x <= 1e4 && x >= 1e-4; }));", "return u !== m.unit && x != null; }));"],
  ['a unit converts the wrong way', "p[0] === q[0] ? Number((p[1] / q[1]).toPrecision(12)) : null;\n  }", "p[0] === q[0] ? Number((q[1] / p[1]).toPrecision(12)) : null;\n  }"],
  ['a linked KPI’s own target stays behind', "if (linkOf(y, all).parent === k.id) q.push([y.id, false]);\n        else if", "if"],
  ['another statistic of its readings stays behind', "q.push([y.id, true]); }", "}"],
  ['a CV’s target is converted', "if (!(d.targetType === 'statistical' && d.statistic === 'cv')) q.push([y.id, true]);", "q.push([y.id, true]);"],
  ['one that follows by itself is converted twice', "else if (y.readsFrom === k.id && !y.follow) {", "else if (y.readsFrom === k.id) {"],
  ['a band’s middle stays behind', "if (y.k.rangeSpec && y.k.rangeSpec.center != null)", "if (false)"],
  ['typed readings stay behind', "u.value = n(u.value, m);\n", ""],
  ['what it reads of the portal stays in the old unit when the numbers are kept', "var m = u && u.src && u.src.follow ? x0 || 1 : by;", "var m = by;"],
  ['an imported reading forgets how it was scaled', "if (u.src && u.src.portal) {", "if (false) {"],
  ['the readings of another KPI are converted', "if (!u || !ids[u.kpiId] || m === 1", "if (!u || m === 1"],
  ['a unit kept as a slip converts the numbers', "by = c.keep || x0 == null ? 1 : x0", "by = x0 == null ? 1 : x0"],
  ['a target typed again is passed over', "if (!c.rest && Object.prototype.hasOwnProperty.call(c, 'target')) k.target = c.target;", ""],
  ['put back, the KPI is converted a second time', "if (y.k === k && c.rest) return;", ""],
  ['what an experiment asks stays behind', "words(r, 'critical_value');", ""],
  ['what a result asks stays behind', "typeof q.status !== 'string') words(q, 'value');", "false) words(q, 'value');"],
  ['a unit is changed from under another objective’s target', "|| (own && !near) ||", "||"],
  ['a closed objective’s value is in nobody’s way', "if (y.k.final || y.k.pull ||", "if ("],
  ['a borrowed sample in another KPI’s unit is in nobody’s way', "|| (y.borrows && lk.parent != null)) hit", ") hit"],
  ['another objective’s numbers are converted', "if (y.key !== key || y.k.objectiveId !== k.objectiveId) return;", "if (y.key !== key) return;"],
  ['a source is read as if it were in the reader’s unit', "if(sf!==1) e=Object.assign(", "if(false) e=Object.assign("],
  ['a CV read from a source is converted', "if(d.targetType==='statistical' && d.statistic==='cv') return 1;\n    var x=portalFactor(a, b);", "var x=portalFactor(a, b);"],
  ['a source nobody can convert reads nothing', "return x==null ? 1 : x;\n  }", "return x==null ? 0 : x;\n  }"],
  ['it says every KPI reads the sample of one type', "if (one && x.r.split) ['fc', 'elx']", "if (false) ['fc', 'elx']"],
  ['the best of its type is said to be the best of all', "(top.t ? portalLow(ANALYSIS_TYPES[top.t]) : 'sample')", "'sample'"],
  ['a pin of one type is said to be the best', "'read this one' + (pinned ? ', which is pinned.' : ', the best ' + w1 + '.')", "'read this one, the best ' + w1 + '.'"]
];
if (process.argv.indexOf('--no-mutants') < 0) {
  QUIET = true;
  MUTANTS.forEach((m) => {
    const n = RD_SRC.split(m[1]).length - 1;
    if (n !== 1) { FAIL++; console.log('FAIL mutant anchor (' + n + '):', m[0]); return; }
    MISSES = 0; let threw = false;
    try { checks(loadRD(RD_SRC.replace(m[1], () => m[2]))); } catch (e) { threw = true; }
    if (MISSES || threw) PASS++; else { FAIL++; console.log('FAIL mutant survived:', m[0]); }
  });
}
console.log(PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);

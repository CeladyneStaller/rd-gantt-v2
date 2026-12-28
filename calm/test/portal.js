/* KPIs that follow the Analysis Portal (rdcore.js RD.portal, December 23; N-6, claude/portal-kpis.md, K-1 to K-8 A),
   headless: which of the portal's samples count toward an objective, what each KPI and stage-gate target reads of them,
   how that goes into the document and what the portal says of a sample. On made-up cells (portal_cells.js), with every
   number worked out here again from the table itself:
     - a sample is one, however many entries the list has for it, and belongs to the day it was tested
     - it counts when these people analyzed or claimed it, in the quarter, built as asked, and not left out
     - one sample for all, the best of each, or a statistic of the newest; a KPI or a gate can go its own way
     - a gate's targets read the same samples, and it passes once every one is met, on the day the sample was analyzed
     - what it writes is ordinary readings, the same the second time; typed ones wait, and count again after
     - the engine reads them the same with its memo on
   Then mutants of rdcore.js these checks must catch.

     node test/portal.js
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
const ok = (label, c) => eq(label, !!c, true);
const copy = CELLS.copy, day = CELLS.day, { M, E, P, FC, OBJ, TODAY, DRY, WET, N2 } = CELLS;
const r4 = (v) => (v == null ? null : Math.round(v * 1e4) / 1e4);
const short = (r) => r.name.slice(7);
/* the separate arithmetic: an objective is the mean of its three key results, each the mean of its KPIs' scores, a score the
   share of the target met */
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, up = (v, t) => Math.min(100, 100 * v / t), down = (v, t) => Math.min(100, 100 * t / v);
const sd = (l) => { const m = avg(l); return Math.sqrt(l.reduce((a, v) => a + (v - m) * (v - m), 0) / (l.length - 1)); };
const med = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const objective = (j, v, r, x, e) => avg([up(j, 0.42), avg([up(v, 0.68), down(r, 75)]), avg([down(x, 1.5), up(e, 50)])]);
const T = {}; CELLS.LR.forEach((r) => { T[r[0].slice(7)] = { j: r[4], v: r[5], r: r[6] == null ? null : r[6] * 1000, x: r[7], e: r[8] }; });

function checks(RD) {
  const PT = RD.portal, S0 = PT.samples(CELLS.index());
  const names = (l) => l.map(short), byName = (l, n) => l.find((x) => x.name.slice(7) === n || x.name === n);
  const look = (w, opt) => PT.view(w.docs, FC, OBJ, PT.samples(w.index), opt), sync = (w, today) => { const ch = PT.changes(w.docs, FC, OBJ, PT.samples(w.index), today == null ? TODAY : today); if (ch) PT.put(w.doc, ch); return ch; };
  const kpi = (w, id) => w.doc.kpis.find((k) => k.id === id), score = (w) => RD.objectiveScore(OBJ, w.docs), rowsOf = (w, id) => w.doc.kpiUpdates.filter((u) => u.kpiId === id);
  const J1 = 'KPI-FC-2026Q4-03-1-1', V1 = 'KPI-FC-2026Q4-03-2-1', R1 = 'KPI-FC-2026Q4-03-2-2', X1 = 'KPI-FC-2026Q4-03-3-1', E1 = 'KPI-FC-2026Q4-03-3-2', G1 = 'KPI-FC-2026Q4-03-1-G1', G2J = 'KPI-FC-2026Q4-03-2-G1', G2X = 'KPI-FC-2026Q4-03-2-G2', G3J = 'KPI-FC-2026Q4-03-3-G1', G3C = 'KPI-FC-2026Q4-03-3-G2';

  /* ---- samples */
  eq('every sample of the list, newest test first', [S0.length, names(S0.slice(0, 5))], [18, ['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11', 'LR-SSC-10', 'GDL-TRIAL-A']]);
  const s13 = byName(S0, 'LR-SSC-13');
  eq('one: its days, who, build, stand', [s13.short, s13.t, s13.at, s13.dated, s13.by, s13.build.membrane_lot, s13.stand, s13.units.length], ['LR-SSC-13', day('2026-10-12'), day('2026-10-13'), true, [M], 'R08', 'Scribner 2', 7]);
  const ix = (runs) => ({ schema: 2, runs: runs }), en = (o) => Object.assign({ job_id: 'j', sample_name: '261005_A', timestamp: '2026-10-06T16:00:00Z', bin_id: 'b', run_date: '2026-10-05', Data: [CELLS.unit('polcurve', 'b1', WET, { OCV: 0.95 })] }, o);
  eq('no date in its name: the day it was analyzed', PT.samples(ix([en({ sample_name: 'CELL-7', run_date: undefined })])).map((s) => [s.t, s.dated, s.short]), [[day('2026-10-06'), false, 'CELL-7']]);
  eq('that day is Boise’s: 6 PM there is the next day in UTC, in summer time and in winter time', ['2026-10-31T23:30:00Z', '2026-11-01T05:59:00Z', '2026-11-01T06:00:00Z', '2027-01-01T06:59:00Z', '2027-01-01T07:00:00Z', '2026-03-08T06:30:00Z', '2026-03-09T05:59:00Z', '2026-03-09T06:00:00Z'].map((t) => PT.day(Date.parse(t))),
    ['2026-10-31', '2026-10-31', '2026-11-01', '2026-12-31', '2027-01-01', '2026-03-07', '2026-03-08', '2026-03-09'].map(day));
  const two = PT.samples(ix([
    en({ job_id: 'j1', timestamp: '2026-10-06T16:00:00Z', by: [M], stand: 'Scribner 1', build: { values: { membrane: 'HP6-12' } }, Data: [CELLS.unit('polcurve', 'b1', WET, { OCV: 0.95 }), CELLS.unit('eis', 'b1', WET, { HFR: 0.05 })] }),
    en({ job_id: 'j2', timestamp: '2026-10-08T16:00:00Z', by: [E], claims: [{ e: 'Priya@celadyne.com', at: '2026-10-09' }], Data: [CELLS.unit('polcurve', 'b1', WET, { OCV: 0.96 })] })]))[0];
  eq('two entries of one sample are one: its people, its latest analysis, its build', [two.name, two.by, two.who, two.at, two.build, two.stand], ['261005_A', [M, E], [M, E, P], day('2026-10-08'), { membrane: 'HP6-12' }, 'Scribner 1']);
  eq('...and the later analysis of one measurement takes the earlier one’s place', two.units.map((u) => [u.a, u.kv.OCV || u.kv.HFR, u.job]), [['eis', 0.05, 'j1'], ['polcurve', 0.96, 'j2']]);
  eq('a list that can’t be read has none', [PT.samples(null), PT.samples({ schema: 1, runs: [] }), PT.samples({ schema: 2, runs: [null, {}, { sample_name: 'x' }] })], [[], [], []]);
  eq('nor one still packed: a broker of before didn’t unpack it, and that is said', [PT.samples(ix([en({}), { sample_name: '[3 samples, do not remove]', Data: [], packed: { encoding: 'gzip+base64', data: '' } }])), /too old to unpack/.test(RD.validateAnalysisIndex(ix([{ packed: {} }])).reason)], [[], true]);
  eq('steps in the protocol’s order', ['zz1', 'b20', 'za3', 'b3', 'z9', '150h-c4', 'bol-a4', '20_84h-c22', '', 'EOL', 'BOL', '30k cycles', '100 h', '1000 h', 'a1'].sort(PT.stepCmp), ['', 'BOL', 'bol-a4', 'a1', 'b3', 'b20', 'z9', 'za3', 'zz1', '20_84h-c22', '150h-c4', '100 h', '1000 h', '30k cycles', 'EOL'].sort(PT.stepCmp));
  const order = ['zz1', 'b20', 'za3', 'b3', 'z9', 'a1'].sort(PT.stepCmp), dur = ['150h-c4', 'bol-a4', '20_84h-c22', '150h-a4', '150h-c4-2'].sort(PT.stepCmp);
  eq('a to z, then za, zz; a durability test’s by its hours', [order, dur], [['a1', 'b3', 'b20', 'z9', 'za3', 'zz1'], ['bol-a4', '20_84h-c22', '150h-a4', '150h-c4', '150h-c4-2']]);

  /* ---- conditions */
  const fits = PT.condFits;
  eq('within 2 °C, 2% RH and 5 kPa', [[{ T_C: 82, RH_pct: 18, P_value: 155 }], [{ T_C: 82.1, RH_pct: 20, P_value: 150 }], [{ T_C: 80, RH_pct: 22.5, P_value: 150 }], [{ T_C: 80, RH_pct: 20, P_value: 144 }]].map((c) => fits(DRY, c[0])), [true, false, false, false]);
  eq('a pressure in another unit is the same pressure', [fits(DRY, { T_C: 80, RH_pct: 20, P_value: 1.5, P_unit: 'barg' }), fits(DRY, { T_C: 80, RH_pct: 20, P_value: 21.8, P_unit: 'psi' }), fits(DRY, { T_C: 80, RH_pct: 20, P_value: 1.5, P_unit: 'kPa' })], [true, true, false]);
  eq('one a file didn’t say isn’t the one asked; one not asked is open', [fits(DRY, { T_C: 80, P_value: 150 }), fits({ T_C: 80 }, { T_C: 80, RH_pct: 40 }), fits({}, {})], [false, true, true]);
  eq('another gas rules a test out, an unnamed one doesn’t', [{ T_C: 80, O2_slpm: 0.2 }, { T_C: 80, Air_slpm: 0.4 }, { T_C: 80 }].map((c) => fits({ T_C: 80, gas: 'air' }, c)), [false, true, true]);
  eq('in words', [PT.condText(DRY), PT.condText({ T_C: 80, Air_slpm: 0.2 }), PT.condText({ T_C: 80.3, P_value: 1.5, P_unit: 'barg' }), PT.condText({})], ['80 °C, 20% RH, 150 kPa', '80 °C, air', '80.3 °C, 1.5 barg', '']);
  const cs = PT.conds(S0, 'polcurve', 'j @ 0.6 V');
  eq('where a value was measured, the most samples first', cs.map((c) => [PT.condText(c.cond), c.n]), [['80 °C, 95% RH, 150 kPa', 16], ['80 °C, 20% RH, 150 kPa', 15]]);
  const cg = (l) => PT.conds(PT.samples(ix(l.map((c, i) => en({ sample_name: '26100' + (i + 1) + '_G', run_date: '2026-10-0' + (i + 1), Data: [CELLS.unit('polcurve', 'b1', c, { OCV: 0.9 })] })))), 'polcurve', 'OCV').map((c) => [PT.condText(c.cond), c.n]);
  eq('near ones are one; a gas is told apart only where there are two', [cg([{ T_C: 80, Air_slpm: 1 }, { T_C: 80, Air_slpm: 1 }, { T_C: 80.4 }, { T_C: 79 }, { T_C: 95 }]), cg([{ T_C: 80, Air_slpm: 1 }, { T_C: 80, Air_slpm: 1 }, { T_C: 80 }, { T_C: 80, O2_slpm: 1 }])], [[['80 °C', 4], ['95 °C', 1]], [['80 °C, air', 3], ['80 °C, O₂', 1]]]);
  eq('the steps it was measured at', PT.steps(S0, { a: 'polcurve', key: 'j @ 0.6 V', cond: DRY }), ['b20', 'e20']);

  /* ---- units, names */
  const means0 = (n, u, d) => PT.means(n, u, d || 'up').map((x) => x.join('/'));
  const sc = (a, k, u, st) => PT.scale({ a: a, key: k }, u, st);
  eq('a stored value in the KPI’s unit', [sc('eis', 'HFR', 'mΩ·cm²'), sc('eis', 'HFR', 'Ω·cm²'), sc('eis', 'HFR', 'mohm cm2'), sc('eis', 'HFR', ''), sc('polcurve', 'OCV', 'mV'), sc('polcurve', 'j @ 0.6 V', 'mA/cm²'), sc('fc_durability', 'OCV decay rate', 'μV/hr'), sc('fc_durability', 'OCV decay rate', 'mV/kh'), sc('ecsa', 'Average ECSA', 'm²/gPt'), sc('ecsa', 'Average ECSA', 'cm²/mg'), sc('fc_durability', 'Hours to death', 'hours')], [1000, 1, 1000, 1000, 1000, 1000, 1, 1, 1, 10, 1]);
  eq('a unit it can’t be read in; one nobody knows reads as the portal shows it', [sc('eis', 'HFR', 'V'), sc('polcurve', 'j @ 0.6 V', '%'), sc('polcurve', 'OCV', 'widgets'), sc('eis', 'HFR', 'mΩ'), sc('polcurve', 'j @ 0.6 V', 'A cm⁻²')], [null, null, 1, 1000, 1]);
  eq('proposed by itself only in a unit that is surely the value’s', [['eis', 'HFR', 'mΩ·cm²'], ['eis', 'HFR', ''], ['eis', 'HFR', 'ohm cm2'], ['eis', 'HFR', 'mΩ'], ['eis', 'HFR', 'V'], ['polcurve', 'nope', 'V']].map((x) => PT.inUnit({ a: x[0], key: x[1] }, x[2])).concat([means0('High-frequency resistance', 'mΩ', 'down')]), [true, true, true, false, false, false, []]);
  { const w = CELLS.world(), k = w.doc.kpis.find((x) => x.id === 'KPI-FC-2026Q4-03-2-1'); k.unit = 'A/cm²'; const v = PT.view(w.docs, FC, OBJ, PT.samples(w.index)), d = v.ks.find((x) => x.id === k.id); eq('a KPI whose unit measures something else reads nothing, rather than a wrong number', [d.badUnit, v.inn.length, v.inn.filter((x) => x.vals[k.id]).length], [true, 11, 0]); }
  eq('a CV is a share, whatever its unit; a value the table doesn’t know is read as it is', [sc('eis', 'HFR', '%', 'cv'), sc('polcurve', 'made up', 'V')], [1000, 1]);
  const means = (n, u, d) => PT.means(n, u, d || 'up').map((x) => x.join('/'));
  eq('what a KPI’s name means, by its words, unit and direction', [
    means('Current density at 0.6 V, 20% RH', 'A/cm²'), means('j @ 0.65V', 'mA/cm²'), means('Current density at 700 mV', 'A/cm²'), means('Cell voltage at 1 A/cm², 95% RH', 'V'), means('Cell voltage at 1 A/cm²', 'V', 'down'), means('Voltage at 2 A/cm²', 'V', 'down'), means('Voltage at 2 A/cm²', 'V', 'up'),
    means('High-frequency resistance, 20% RH', 'mΩ·cm²', 'down'), means('H₂ crossover, corrected', 'mA/cm²', 'down'), means('Hydrogen crossover as measured', 'mA/cm²', 'down'), means('Electrochemical surface area', 'm²/g'), means('Open-circuit voltage', 'V'), means('OCV decay rate', 'µV/h', 'down'), means('Hours to death in the AST', 'h'), means('RH cycles to failure', 'cycles'), means('Short resistance', 'Ω·cm²')
  ], [['polcurve/j @ 0.6 V'], ['polcurve/j @ 0.65 V'], ['polcurve/j @ 0.7 V'], ['polcurve/V @ 1 A/cm²'], ['elx_polcurve/V @ 1 A/cm²'], ['elx_polcurve/V @ 2 A/cm²'], [],
    ['eis/HFR', 'elx_eis/HFR', 'durability/HFR_final'], ['crossover/j_xover corrected', 'crossover/|j_xover|'], ['crossover/|j_xover|'], ['ecsa/Average ECSA', 'cleaning/Final ECSA'], ['polcurve/OCV', 'fc_durability/OCV initial'], ['fc_durability/OCV decay rate'], ['fc_durability/Hours to death'], ['fc_durability/RH cycles to death'], ['crossover/R_short', 'fc_durability/R_short final']]);
  eq('not one it only sounds like', [means('Interfacial contact resistance', 'mΩ·cm²', 'down'), means('ECSA loss after 30k cycles', '%', 'down'), means('Current density at 0.6 V', 'V'), means('Proton conductivity', 'mS/cm'), means('H₂ crossover', 'mA/cm²', 'up'), means('Current density at 0.45 V', 'A/cm²')], [[], [], [], [], [], []]);
  eq('a current density with no voltage in its name: the one most of the samples have', [means('Current density, 20% RH', 'A/cm²').length, PT.guess({ id: 'a', name: 'Current density, 20% RH', unit: 'A/cm²', direction: 'up', hostType: 'keyResult' }, [], S0).key, PT.guess({ id: 'a', name: 'Current density', unit: 'A/cm²', direction: 'up', hostType: 'keyResult' }, [], PT.samples(ix([en({ Data: [CELLS.unit('polcurve', 'b1', WET, { 'j @ 0.7 V': 1 })] })]))).key], [5, 'j @ 0.6 V', 'j @ 0.7 V']);
  eq('the conditions a name gives', [PT.namedCond('Cell voltage at 1 A/cm², 95% RH'), PT.namedCond('OCV decay rate, 90 °C, 30% RH'), PT.namedCond('j at 0.6 V, 80C, RH 50, 1.5 bar, air'), PT.namedCond('ECSA')], [{ RH_pct: 95 }, { T_C: 90, RH_pct: 30 }, { T_C: 80, RH_pct: 50, P_value: 1.5, P_unit: 'bar', gas: 'air' }, {}]);
  const w0 = CELLS.world({ follow: false }), g = (id) => { const x = PT.guess(kpi(w0, id), w0.doc.kpis, S0); return x && [x.a, x.key, PT.condText(x.cond), x.step, x.way, x.stat, x.n, x.of]; };
  eq('proposed: each KPI as its name says, where most were tested; a gate’s target in its own way', [J1, V1, R1, X1, E1, G1, G2J, G2X, G3C].map(g), [
    ['polcurve', 'j @ 0.6 V', '80 °C, 20% RH, 150 kPa', 'best', '', 'average', 3, 'new'], ['polcurve', 'V @ 1 A/cm²', '80 °C, 95% RH, 150 kPa', 'best', '', 'average', 3, 'new'], ['eis', 'HFR', '80 °C, 20% RH, 150 kPa', 'best', '', 'median', 3, 'new'],
    ['crossover', 'j_xover corrected', '80 °C, 100% RH, 0 kPa', 'best', '', 'max', 3, 'new'], ['ecsa', 'Average ECSA', '80 °C, 100% RH, 0 kPa', 'best', '', 'average', 3, 'new'],
    ['polcurve', 'j @ 0.6 V', '80 °C, 20% RH, 150 kPa', 'best', 'best', 'average', 3, 'new'], ['polcurve', 'j @ 0.6 V', '80 °C, 20% RH, 150 kPa', 'best', 'stat', 'min', 3, 'new'], ['crossover', 'j_xover corrected', '80 °C, 100% RH, 0 kPa', 'best', 'stat', 'max', 3, 'new'], ['polcurve', 'j @ 0.6 V', '80 °C, 20% RH, 150 kPa', 'best', 'stat', 'cv', 5, 'new']]);
  eq('of a crossover’s two values, the one these samples have', PT.guess({ id: 'a', name: 'H2 crossover', unit: 'mA/cm²', direction: 'down', hostType: 'keyResult' }, [], PT.samples(ix([en({ Data: [CELLS.unit('crossover', 'c1', N2, { '|j_xover|': 2 })] })]))).key, '|j_xover|');
  eq('nothing the portal measures', PT.guess({ id: 'a', name: 'Continuous run length', unit: 'm', direction: 'up', hostType: 'keyResult' }, [], S0), null);
  ok('a KPI of the key results that is a statistic already keeps it, set apart from the toggle', (() => { const x = PT.guess({ id: 'a', name: 'OCV', unit: 'V', direction: 'up', hostType: 'keyResult', targetType: 'statistical', statistic: 'median', readCount: 6 }, [], S0); return x.way === 'stat' && x.stat === 'median' && x.n === 6; })());

  /* ---- what counts */
  let w = CELLS.world(), v = look(w);
  const st = {}; v.rows.forEach((r) => { (st[r.state] = st[r.state] || []).push(short(r)); });
  eq('11 count; what doesn’t, and who else’s would', st, { in: ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-08', 'LR-SSC-07', 'LR-SSC-06', 'LR-SSC-03', 'LR-SSC-01', 'LR-LSC-02', 'LR-LSC-01'], other: ['LR-SSC-12'], none: ['GDL-TRIAL-A', 'AST-0401'], no: ['N211-REF-02', 'LR-SSC-02'], left: ['LR-SSC-05'], blank: ['LR-SSC-04'] });
  eq('why', ['LR-SSC-02', 'N211-REF-02', 'LR-SSC-04', 'LR-SSC-05', 'AST-0401'].map((n) => byName(v.rows, n).why), ['Cathode loading is 0.4, not 0.15 to 0.25.', 'Base membrane is N211, not HP6-12.', 'The portal has no cell build for it.', 'The gasket leaked, so its crossover isn’t the membrane’s', 'It has none of these values under these conditions.']);
  eq('how many of the KPIs each has', [byName(v.rows, 'LR-SSC-08').n, byName(v.rows, 'LR-SSC-13').n], [3, 5]);
  const rule = (o) => look(w, { rule: Object.assign({}, w.doc.portal[OBJ], o) }), inn = (x) => names(x.inn);
  eq('Anyone: the same, and Priya’s', inn(rule({ people: [] })).filter((n) => inn(v).indexOf(n) < 0), ['LR-SSC-12']);
  eq('one person’s only, whatever case it was written in', inn(rule({ people: ['ERIN@celadyne.com'] })), ['LR-SSC-10', 'LR-SSC-07', 'LR-SSC-03']);
  const cl = copy(w.index); cl.runs.find((r) => /SSC-12/.test(r.sample_name)).claims = [{ e: E, at: '2026-10-13' }];
  ok('a sample someone claimed is theirs too', names(PT.view(w.docs, FC, OBJ, PT.samples(cl)).inn).indexOf('LR-SSC-12') >= 0);
  eq('no build asked: any counts', [inn(rule({ build: [] })).length, inn(rule({ build: [{ f: 'membrane', v: [] }, { f: 'loading', lo: null, hi: null }] })).length], [14, 14]);
  eq('a lot, either of two values, a test stand, words in the name', [inn(rule({ build: [{ f: 'membrane_lot', v: ['r08'] }] })), inn(rule({ build: [{ f: 'cathode_lot', v: ['C-104', 'C-121'] }] })), inn(rule({ build: [{ f: 'stand', v: ['Scribner 2'] }] })).length, inn(rule({ build: [{ f: 'name', v: ['lsc'] }] }))],
    [['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-08'], ['LR-SSC-02', 'LR-LSC-02', 'LR-LSC-01'], 8, ['LR-LSC-02', 'LR-LSC-01']]);
  eq('a limit on one side; the name’s reason', [inn(rule({ build: [{ f: 'loading', lo: 0.21, hi: null }] })), byName(rule({ build: [{ f: 'loading', lo: null, hi: 0.2 }] }).rows, 'LR-SSC-07').why, byName(rule({ build: [{ f: 'name', v: ['LSC'] }] }).rows, 'LR-SSC-07').why], [['LR-SSC-10', 'LR-SSC-07', 'LR-SSC-03', 'LR-SSC-02'], 'Cathode loading is 0.22, not at most 0.2.', 'Its name has no “LSC”.']);
  eq('part of a build missing says which', (() => { const x = copy(w.index); delete x.runs[0].build.values.loading; const y = byName(PT.view(w.docs, FC, OBJ, PT.samples(x)).rows, 'LR-LSC-01'); return [y.state, y.why, y.needs]; })(), ['blank', 'The portal doesn’t have its cathode loading.', ['Cathode loading']]);
  eq('an active area, once the portal keeps it', (() => { const x = copy(w.index); x.runs.forEach((r, i) => { if (i < 3) r.area = i ? 25 : 5; }); const y = PT.view(w.docs, FC, OBJ, PT.samples(x), { rule: Object.assign({}, w.doc.portal[OBJ], { build: [{ f: 'area', lo: 20, hi: 30 }] }) }); return [names(y.inn), byName(y.rows, 'LR-LSC-01').why, byName(y.rows, 'LR-SSC-13').state]; })(), [['LR-SSC-01', 'LR-LSC-02'], 'Active area is 5, not 20 to 30.', 'blank']);
  eq('tested in another quarter: not here, whenever it was analyzed', (() => { const x = copy(w.index); x.runs[2].sample_name = '260929_LR-SSC-01'; x.runs[2].run_date = '2026-09-29'; const y = PT.view(w.docs, FC, OBJ, PT.samples(x)); return [y.inn.length, !!byName(y.rows, 'LR-SSC-01')]; })(), [10, false]);
  eq('the quarter’s days, or the planned ones without a quarter', [PT.window({ quarter: '2026Q4' }), PT.window({ quarter: null, plannedStart: 5, plannedEnd: 9 }), PT.window({})], [{ from: day('2026-10-01'), to: day('2026-12-31'), q: '2026Q4' }, { from: 5, to: 9, q: '' }, null]);
  eq('a value far from the rest is marked, never dropped', v.inn.filter((r) => Object.keys(r.vals).some((k) => r.vals[k].far)).map((r) => [short(r), r.vals[R1].far, r.vals[R1].v, r.vals[R1].rest]), [['LR-SSC-11', true, 61, [86.2, 107.1, 9]]]);
  eq('...worked out here: more than 3.5 × 1.4826 median distances', (() => { const l = v.inn.filter((r) => r.vals[R1]).map((r) => r.vals[R1].v), m = med(l), s = 1.4826 * med(l.map((x) => Math.abs(x - m))); return l.filter((x) => Math.abs(x - m) > 3.5 * s); })(), [61]);

  /* ---- one sample's value */
  const def = (o, dir, more) => PT.def(Object.assign({ id: 'k', name: 'x', hostType: 'keyResult', unit: 'A/cm²', direction: dir || 'up', target: 0.4, targetType: 'demonstration', follow: Object.assign({ a: 'polcurve', key: 'j @ 0.6 V', cond: DRY, step: 'best', way: '', stat: 'average', n: 3, of: 'new' }, o) }, more), []), val = (n, d) => { const x = PT.value(byName(S0, n), d); return x && [x.v, x.step, x.steps]; };
  eq('its best step, its last, one by name', [val('LR-SSC-13', def({})), val('LR-SSC-13', def({ step: 'last' })), val('LR-SSC-13', def({ step: 'B20' })), val('LR-SSC-13', def({ step: 'z9' })), val('LR-SSC-13', def({}, 'down'))], [[0.389, 'b20', 2], [0.381, 'e20', 2], [0.389, 'b20', 1], null, [0.381, 'e20', 2]]);
  eq('a spread takes each sample’s best step by the value’s own direction', val('LR-SSC-13', def({ way: 'stat', stat: 'cv' }, 'down', { unit: '%', target: 5 })), [0.389, 'b20', 2]);
  eq('a range: the step nearest it', [val('LR-SSC-13', def({}, 'range', { target: { lo: 0.37, hi: 0.382 } })), val('LR-SSC-09', def({}, 'range', { target: { lo: 0.388, hi: 0.4 } }))], [[0.381, 'e20', 2], [0.391, 'b20', 2]]);
  eq('in the KPI’s unit, to six figures', [val('LR-SSC-13', def({ a: 'eis', key: 'HFR' }, 'down', { unit: 'mΩ·cm²' }))[0], val('LR-SSC-13', def({}, 'up', { unit: 'mA/cm²' }))[0], val('LR-SSC-08', def({}))], [87.6, 389, null]);

  /* ---- what each KPI reads */
  const by = (r, id) => r.by[id].map(short), five = ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-08'], dry5 = ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-07'];
  const best = PT.reads(v, 'best'), one = PT.reads(v, 'one'), stat = PT.reads(v, 'stat');
  eq('the best of each', [J1, V1, R1, X1, E1].map((k) => by(best, k)), [['LR-SSC-09'], ['LR-SSC-08'], ['LR-SSC-11'], ['LR-SSC-08'], ['LR-SSC-08']]);
  eq('one sample for all: the best overall among those with every value', [short(one.sample), [J1, V1, R1, X1, E1].map((k) => by(one, k)), one.rank.every((x) => x.full), one.rank.length], ['LR-SSC-13', [['LR-SSC-13'], ['LR-SSC-13'], ['LR-SSC-13'], ['LR-SSC-13'], ['LR-SSC-13']], true, 10]);
  eq('...ranked by the objective’s score on each alone', one.rank.map((x) => [short(x.row), r4(x.score)]), inn(v).filter((n) => T[n].j != null).map((n) => [n, r4(objective(T[n].j, T[n].v, T[n].r, T[n].x, T[n].e))]).sort((a, b) => b[1] - a[1]));
  eq('each KPI’s statistic, of the newest five that have it', [J1, V1, R1, X1, E1].map((k) => by(stat, k)), [dry5, five, dry5, five, five]);
  const f5 = (l, k) => l.map((n) => T[n][k]);
  eq('the three scores: 93, 97 and 89', [PT.score(v, one.by, 'one'), PT.score(v, best.by, 'best'), PT.score(v, stat.by, 'stat')].map(r4), [r4(objective(0.389, 0.669, 87.6, 1.58, 46.9)), r4(objective(0.391, 0.671, 61, 1.5, 49.1)), r4(objective(avg(f5(dry5, 'j')), avg(f5(five, 'v')), med(f5(dry5, 'r')), Math.max.apply(null, f5(five, 'x')), avg(f5(five, 'e'))))]);
  eq('...as the boards say', [PT.score(v, one.by, 'one'), PT.score(v, best.by, 'best'), PT.score(v, stat.by, 'stat')].map(Math.round), [93, 97, 89]);
  eq('pinned: that one, whatever does better', (() => { const x = PT.reads(rule({ mode: 'one', pin: '261009_LR-SSC-10' }), 'one'); return [short(x.sample), short(x.rank[0].row)]; })(), ['LR-SSC-10', 'LR-SSC-13']);
  eq('pinned to one that doesn’t count: the best overall', short(PT.reads(rule({ pin: '261006_LR-SSC-05' }), 'one').sample), 'LR-SSC-13');
  eq('no sample has every value: those with the most', (() => { const x = copy(w.index); x.runs.forEach((r) => { r.Data = r.Data.filter((u) => u.Analysis !== 'ecsa' || /SSC-08/.test(r.sample_name)); }); const y = PT.reads(PT.view(w.docs, FC, OBJ, PT.samples(x)), 'one'); return [short(y.sample), y.rank[0].full, y.rank.length]; })(), ['LR-SSC-13', false, 10]);
  w = CELLS.world(); Object.assign(kpi(w, X1).follow, { way: 'stat', stat: 'max', n: 5 }); v = look(w);
  eq('set apart, a KPI goes its own way in every mode', ['one', 'best', 'stat'].map((m) => by(PT.reads(v, m), X1)), [five, five, five]);
  eq('...and what one sample does best on leaves it out', PT.reads(v, 'one').rank.length, 10);

  /* ---- statistics: which samples */
  w = CELLS.world();
  const use = (o) => { Object.assign(kpi(w, J1).follow, { way: 'stat', stat: 'average', n: 3, of: 'new', picks: [] }, o); const x = look(w); return by(PT.reads(x, 'best'), J1); };
  eq('the newest n; every one; the ones picked, whatever n', [use({}), use({ of: 'all' }).length, use({ of: 'pick', picks: ['261008_LR-SSC-09', '261012_LR-SSC-13', '261006_LR-SSC-05'] }), use({ of: 'pick', picks: [] }), use({ n: 99 }).length], [['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10'], 10, ['LR-SSC-13', 'LR-SSC-09'], [], 10]);

  /* ---- stage-gates */
  w = CELLS.world(); v = look(w); let r = PT.reads(v, 'best', true);
  eq('shown once, on three in a row, on average over five', [G1, G2J, G2X, G3J, G3C].map((k) => by(r, k)), [['LR-SSC-09'], ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10'], ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10'], dry5, dry5]);
  eq('the same whatever the toggle says', ['one', 'stat'].map((m) => { const x = PT.reads(v, m, true); return [G1, G2J, G2X, G3J, G3C].every((k) => JSON.stringify(by(x, k)) === JSON.stringify(by(r, k))); }), [true, true]);
  eq('its targets read the same samples: one without a value is passed over', by(r, G2X).indexOf('LR-SSC-08') < 0 && r.pool[G2X].length, 10);
  kpi(w, G2J).follow.n = kpi(w, G2X).follow.n = 5;
  eq('...LR-SSC-08 has a crossover but no current density', [by(PT.reads(look(w), 'best', true), G2X), by(PT.reads(look(w, { rule: w.doc.portal[OBJ], same: { 'SG-FC-2026Q4-03-2': false } }), 'best', true), G2X)], [dry5, five]);
  w.doc.stageGates.find((x) => x.id === 'SG-FC-2026Q4-03-2').ownSamples = true;
  eq('unless that is unticked', by(PT.reads(look(w), 'best', true), G2X), five);
  w = CELLS.world(); ['way', 'stat'].forEach(() => {}); Object.assign(kpi(w, G2J).follow, { way: 'best' }); Object.assign(kpi(w, G2X).follow, { way: 'best' });
  eq('shown once on two targets is one cell doing both', (() => { const x = PT.reads(look(w), 'best', true); return [by(x, G2J), by(x, G2X)]; })(), [['LR-SSC-13'], ['LR-SSC-13']]);
  kpi(w, G2X).target = 1.4;
  eq('...none does: the one that meets the most, then comes nearest', by(PT.reads(look(w), 'best', true), G2J), (() => { const l = inn(look(w)).filter((n) => T[n].j != null), met = (n) => (T[n].j >= 0.38 ? 1 : 0) + (T[n].x <= 1.4 ? 1 : 0), near = (n) => up(T[n].j, 0.38) + down(T[n].x, 1.4); return [l.sort((a, b) => met(b) - met(a) || near(b) - near(a))[0]]; })());
  eq('...unshared, each its own best', (() => { const x = PT.reads(look(w, { rule: w.doc.portal[OBJ], same: { 'SG-FC-2026Q4-03-2': false } }), 'best', true); return [by(x, G2J), by(x, G2X)]; })(), [['LR-SSC-09'], ['LR-SSC-08']]);

  /* ---- writing it: ordinary readings */
  w = CELLS.world(); w.doc.kpiUpdates.push({ id: 'T1', kpiId: J1, value: 0.9, timestamp: Date.parse('2026-10-12T00:00:00Z'), note: 'typed', by: M });
  let ch = sync(w);
  eq('from no score to 97', [ch.was, Math.round(ch.now), Math.round(score(w))], [null, 97, 97]);
  eq('one reading a sample, with where it came from', rowsOf(w, J1).filter((u) => u.src), [{ id: 'UPD-PORT-' + J1 + '-261008_LR-SSC-09', kpiId: J1, value: 0.391, timestamp: Date.parse('2026-10-09T16:22:00Z'), note: '', by: M, batch: 'b_portal', src: { portal: 'analysis', follow: 1, sample: '261008_LR-SSC-09', bucket: 'polcurve', key: 'j @ 0.6 V', step: 'b20', cond: DRY, job_id: 'job-cell-12', run_t: '2026-10-09T16:22:00Z' } }]);
  eq('...scaled, with what the portal stores', rowsOf(w, R1).map((u) => [u.value, u.src.scale, u.src.value_raw]), [[61, 1000, 0.061]]);
  eq('a reading typed by hand is kept, and waits', [rowsOf(w, J1).length, RD.effValue(kpi(w, J1), w.doc.kpis, w.docs), RD.readingsFor(J1, w.docs).length], [2, 0.391, 1]);
  eq('the second time nothing changes', (() => { const b = JSON.stringify(w.doc), c = sync(w); return [c.same, JSON.stringify(w.doc) === b]; })(), [true, true]);
  eq('a gate’s statistic scores as any does', [G1, G2J, G2X, G3J, G3C].map((k) => r4(RD.effValue(kpi(w, k), w.doc.kpis, w.docs))), [0.391, 0.363, 1.7, r4(avg(f5(dry5, 'j'))), r4(100 * sd(f5(dry5, 'j')) / avg(f5(dry5, 'j')))]);
  w.doc.portal[OBJ].mode = 'stat'; ch = sync(w);
  eq('the toggle: each KPI a statistic over five, and back', [Math.round(score(w)), [J1, V1, R1, X1, E1].map((k) => { const y = kpi(w, k); return [y.targetType, y.statistic, y.readCount, RD.readingCount(k, w.docs)]; })], [89, [['statistical', 'average', 5, 5], ['statistical', 'average', 5, 5], ['statistical', 'median', 5, 5], ['statistical', 'max', 5, 5], ['statistical', 'average', 5, 5]]]);
  w.doc.portal[OBJ].mode = 'best'; ch = sync(w);
  eq('...a demonstration again, one reading each', [Math.round(score(w)), kpi(w, J1).targetType, 'statistic' in kpi(w, J1), 'readCount' in kpi(w, J1), ch.set.length, ch.drop.length], [97, 'demonstration', false, false, 5, 20]);
  w.doc.portal[OBJ].left['261009_LR-SSC-11'] = { why: 'x', by: M, at: TODAY }; sync(w);
  eq('left out, the marked one no longer carries the score: 97 to 95', [Math.round(score(w)), r4(score(w))], [95, r4(objective(0.391, 0.671, 86.2, 1.5, 49.1))]);
  eq('a KPI with fewer samples than it asks for is discounted', (() => { const y = CELLS.world(); y.doc.portal[OBJ].mode = 'stat'; kpi(y, J1).follow.n = 20; sync(y); const p = RD.kpiScoreParts(kpi(y, J1), y.doc.kpis, y.docs); return [p.n, p.expected, p.partial, r4(p.score), r4(p.raw)]; })(), [10, 20, true, r4(up(avg(inn(v).filter((n) => T[n].j != null).map((n) => T[n].j)), 0.42) / 2), r4(up(avg(inn(v).filter((n) => T[n].j != null).map((n) => T[n].j)), 0.42))]);
  w = CELLS.world(); sync(w); const re = w.index.runs.find((x) => /SSC-09/.test(x.sample_name)); re.job_id = 'job-again'; re.timestamp = '2026-10-13T09:00:00Z'; re.Data[0].key_values['j @ 0.6 V'] = 0.401; ch = sync(w);
  eq('analyzed again, a sample’s values are replaced', [ch.put.length, ch.drop.length, rowsOf(w, J1).map((u) => [u.value, u.src.job_id])], [4, 0, [[0.401, 'job-again']]]);
  w.index.runs = w.index.runs.filter((x) => !/SSC-09/.test(x.sample_name)); ch = sync(w);
  eq('taken out of the portal, it no longer counts; the gate it passed stays passed', [rowsOf(w, J1).map((u) => u.src.sample), w.doc.stageGates[0].passedBy], [['261012_LR-SSC-13'], ['261008_LR-SSC-09']]);

  /* ---- a gate passes */
  w = CELLS.world(); ch = sync(w);
  eq('once, by the first sample to reach it, on the day it was analyzed', [ch.pass, [0, 1, 2].map((i) => { const y = w.doc.stageGates[i]; return [y.actualDate, y.completionMethod || null, y.passedBy || null]; })], [[{ id: 'SG-FC-2026Q4-03-1', day: day('2026-10-09'), by: ['261008_LR-SSC-09'] }], [[day('2026-10-09'), 'auto', ['261008_LR-SSC-09']], [null, null, null], [null, null, null]]]);
  w = CELLS.world(); kpi(w, G2J).target = 0.36; ch = sync(w);
  eq('on three cells: every one named, the day the last was analyzed', ch.pass[1], { id: 'SG-FC-2026Q4-03-2', day: day('2026-10-13'), by: ['261012_LR-SSC-13', '261009_LR-SSC-11', '261009_LR-SSC-10'] });
  w = CELLS.world(); kpi(w, G2J).target = 0.36; ch = sync(w, day('2026-10-12'));
  eq('never later than today', ch.pass[1].day, day('2026-10-12'));
  w = CELLS.world(); kpi(w, G2J).follow.n = kpi(w, G2X).follow.n = 20; kpi(w, G2J).target = 0.2; kpi(w, G2X).target = 9;
  eq('not on fewer samples than it asks for', sync(w).pass.map((x) => x.id), ['SG-FC-2026Q4-03-1']);
  w = CELLS.world(); w.doc.kpis.push({ id: 'typed', objectiveId: OBJ, hostType: 'stageGate', hostId: 'SG-FC-2026Q4-03-1', name: 'Report written', targetType: 'demonstration', direction: 'up', target: 1, unit: '' });
  eq('a target typed by hand still has to be met', sync(w).pass, []);
  w.doc.kpiUpdates.push({ id: 'u9', kpiId: 'typed', value: 1, timestamp: 5 });
  eq('...then it passes, today', sync(w).pass, [{ id: 'SG-FC-2026Q4-03-1', day: TODAY, by: ['261008_LR-SSC-09'] }]);
  w = CELLS.world(); Object.assign(w.doc.stageGates[0], { orderId: 'O1', orderPasses: 'shipped' });
  eq('a gate an order passes waits for the order', sync(w).pass, []);
  w = CELLS.world(); w.doc.stageGates[0].actualDate = 5; w.doc.stageGates[0].completionMethod = 'manual'; sync(w);
  eq('one passed already stays as it was', [w.doc.stageGates[0].actualDate, w.doc.stageGates[0].completionMethod, w.doc.stageGates[0].passedBy], [5, 'manual', undefined]);
  w = CELLS.world(); [[G2J, 0.3909], [G2X, 1.93]].forEach((x) => { Object.assign(kpi(w, x[0]).follow, { way: 'best' }); kpi(w, x[0]).targetType = 'demonstration'; kpi(w, x[0]).target = x[1]; });
  eq('two targets shown once, by the one cell that does both', sync(w).pass[1], { id: 'SG-FC-2026Q4-03-2', day: day('2026-10-09'), by: ['261008_LR-SSC-09'] });
  /* un-passed by hand, a gate waits for a sample analyzed since */
  const gt = (x, i) => x.doc.stageGates[i], un = (x, i, at) => { const y = gt(x, i); y.actualDate = null; y.completionMethod = null; PT.unpass(y, x.doc, Date.parse(at)); }, more = (x, name, at, j, xo) => { const e = CELLS.entry(90 + x.index.runs.length, name, at.slice(0, 10), M, CELLS.B({}), [].concat(j == null ? [] : [CELLS.unit('polcurve', 'b20', DRY, { 'j @ 0.6 V': j })], xo == null ? [] : [CELLS.unit('crossover', 'b20', N2, { 'j_xover corrected': xo })])); e.timestamp = at; x.index.runs.push(e); };
  w = CELLS.world(); sync(w); un(w, 0, '2026-10-13T18:00:00Z'); ch = sync(w);
  eq('un-passed by hand, a gate stays open on the samples there are, though another meets it too', [ch.pass, gt(w, 0).actualDate, gt(w, 0).passedBy, gt(w, 0).openSince, PT.passedIn(w.docs, FC, gt(w, 0).id, TODAY)], [[], null, undefined, Date.parse('2026-10-13T18:00:00Z'), { day: day('2026-10-09'), by: ['261008_LR-SSC-09'], open: true }]);
  more(w, '261012_LR-SSC-14', '2026-10-13T18:30:00Z', 0.35); eq('...nor on a later one that misses it', sync(w).pass, []);
  more(w, '261012_LR-SSC-15', '2026-10-13T19:00:00Z', 0.381); eq('...a later one that meets it passes it, whatever reads best', [sync(w).pass, 'openSince' in gt(w, 0)], [[{ id: 'SG-FC-2026Q4-03-1', day: TODAY, by: ['261012_LR-SSC-15'] }], false]);
  w = CELLS.world(); kpi(w, G2J).target = 0.36; sync(w); un(w, 1, '2026-10-13T18:00:00Z');
  eq('on three cells: not on the same three', [sync(w).pass, PT.passedIn(w.docs, FC, gt(w, 1).id, TODAY).open], [[], true]);
  more(w, '261012_LR-SSC-14', '2026-10-13T18:30:00Z', 0.37, 1.6); eq('...once a later one is among them', [sync(w).pass, PT.passedIn(w.docs, FC, gt(w, 1).id, TODAY)], [[{ id: 'SG-FC-2026Q4-03-2', day: TODAY, by: ['261012_LR-SSC-14', '261012_LR-SSC-13', '261009_LR-SSC-11'] }], { day: TODAY, by: ['261012_LR-SSC-14', '261012_LR-SSC-13', '261009_LR-SSC-11'], open: false }]);
  w = CELLS.world(); [[G2J, 0.38], [G2X, 1.6]].forEach((x) => { Object.assign(kpi(w, x[0]).follow, { way: 'best' }); kpi(w, x[0]).targetType = 'demonstration'; kpi(w, x[0]).target = x[1]; }); sync(w); un(w, 1, '2026-10-13T18:00:00Z');
  more(w, '261012_LR-SSC-14', '2026-10-13T18:30:00Z', 0.39, 1.7); eq('two targets shown once: not by a later cell that does one of them', sync(w).pass, []);
  more(w, '261012_LR-SSC-15', '2026-10-13T19:00:00Z', 0.385, 1.55); eq('...by one that does both', sync(w).pass, [{ id: 'SG-FC-2026Q4-03-2', day: TODAY, by: ['261012_LR-SSC-15'] }]);
  w = CELLS.world(); w.doc.kpis.forEach((k) => { if (k.hostId === 'SG-FC-2026Q4-03-1') delete k.follow; }); gt(w, 0).passedBy = ['x']; un(w, 0, '2026-10-13T18:00:00Z');
  eq('a gate that doesn’t read the portal keeps nothing of it', [gt(w, 0).passedBy, gt(w, 0).openSince, PT.passedIn(w.docs, FC, gt(w, 0).id, TODAY)], [undefined, undefined, null]);
  /* what a gate owes it to, from the document alone */
  w = CELLS.world(); kpi(w, G2J).target = 0.36; sync(w);
  eq('from the document alone: the samples its targets read, the day of the last, never later than today', [PT.passedIn(w.docs, FC, gt(w, 1).id, TODAY), PT.passedIn(w.docs, FC, gt(w, 1).id, day('2026-10-12')).day, PT.passedIn(w.docs, FC, 'nothing', TODAY)], [{ day: TODAY, by: ['261012_LR-SSC-13', '261009_LR-SSC-11', '261009_LR-SSC-10'], open: false }, day('2026-10-12'), null]);
  w.doc.kpis.push({ id: 'typed', objectiveId: OBJ, hostType: 'stageGate', hostId: 'SG-FC-2026Q4-03-1', name: 'Report written', targetType: 'demonstration', direction: 'up', target: 1, unit: '' });
  eq('...today, when one of them was typed by hand', PT.passedIn(w.docs, FC, gt(w, 0).id, TODAY), { day: TODAY, by: ['261008_LR-SSC-09'], open: false });
  /* a value just at its target is met (0.68 of 0.68 came to 99.99999999999999 before December 23) */
  eq('a value just at its target scores 100 and passes', [0.17, 0.34, 0.68, 0.69, 1.36, 2.99, 5.19].map((t) => RD.kpiScore({ targetType: 'demonstration', direction: 'up', target: t }, t)), [100, 100, 100, 100, 100, 100, 100]);
  eq('...above it 100, just under it less', [RD.kpiScore({ direction: 'up', target: 0.68 }, 0.7), RD.kpiScore({ direction: 'up', target: 0.68 }, 0.6799) < 100, RD.kpiScore({ direction: 'up', target: 0 }, 5), RD.kpiScore({ direction: 'up', target: 0.5 }, 0.25)], [100, true, 0, 50]);

  /* ---- off, ended, stopped */
  w = CELLS.world(); w.doc.portal[OBJ].on = false;
  eq('a rule that is off does nothing', [PT.changes(w.docs, FC, OBJ, S0, TODAY), look(w)], [null, null]);
  w = CELLS.world(); sync(w); const end = score(w); w.doc.objectiveState = [Object.assign({ objectiveId: OBJ, status: 'achieved', endedDay: TODAY }, RD.finalScore(OBJ, w.docs, TODAY))]; w.index.runs = w.index.runs.slice(0, 3);
  eq('an objective that has ended keeps its score and its readings', [PT.changes(w.docs, FC, OBJ, PT.samples(w.index), TODAY), score(w) === end], [null, true]);
  w = CELLS.world(); w.doc.portal[OBJ].mode = 'stat'; w.doc.kpiUpdates.push({ id: 'T1', kpiId: J1, value: 0.9, timestamp: Date.parse('2026-10-13T19:00:00Z') }); sync(w); const vals = () => [J1, V1, R1, X1, E1, G2J].map((k) => r4(RD.effValue(kpi(w, k), w.doc.kpis, w.docs))), b4 = vals(), sb = score(w), now = Date.parse('2026-10-13T20:00:00Z');
  PT.stop(w.doc, w.doc.kpis.filter((k) => k.follow).map((k) => k.id), now); w.doc.portal[OBJ].on = false;
  eq('stopped: every KPI keeps the value it reads, as readings of now', [vals(), r4(score(w)), kpi(w, J1).follow, kpi(w, J1).wasFollow.key, w.doc.kpiUpdates.some((u) => u.src && u.src.follow), new Set(w.doc.kpiUpdates.map((u) => u.id)).size === w.doc.kpiUpdates.length], [b4, r4(sb), undefined, 'j @ 0.6 V', false, true]);
  w.doc.kpiUpdates.push({ id: 'T2', kpiId: V1, value: 0.7, timestamp: now + 1000 });
  eq('...and the next typed one counts', RD.effValue(kpi(w, V1), w.doc.kpis, w.docs), 0.7);

  /* ---- a KPI that follows, among linked ones */
  w = CELLS.world(); Object.assign(kpi(w, J1).follow, { way: 'stat', stat: 'min', n: 20 });
  w.doc.kpis.push({ id: 'up1', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'Above', targetType: 'demonstration', direction: 'up', target: 0.42, unit: 'A/cm²' }, { id: 'up2', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'Above, a statistic', targetType: 'statistical', statistic: 'max', readCount: 4, direction: 'up', target: 0.42, unit: 'A/cm²' }, { id: 'twin', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'Its spread', targetType: 'statistical', statistic: 'range', readCount: 10, direction: 'down', target: 0.1, unit: 'A/cm²', readsFrom: J1 });
  kpi(w, J1).linkParent = 'up1'; kpi(w, J1).linkType = 'contribute'; sync(w);
  const parts = (id) => { const p = RD.kpiScoreParts(kpi(w, id), w.doc.kpis, w.docs); return [RD.effValue(kpi(w, id), w.doc.kpis, w.docs), p.n, p.expected, r4(p.score)]; };
  eq('it reads its own statistic, not the one of the KPI it is linked to', parts(J1), [0.291, 10, 20, r4(up(0.291, 0.42) / 2)]);
  eq('the one above takes that value, and how much of its sample is in', parts('up1'), [0.291, 10, 20, r4(up(0.291, 0.42) / 2)]);
  eq('another KPI borrowing its samples has its own statistic of them', parts('twin'), [r4(0.391 - 0.291), 10, 10, 100].map((x, i) => (i ? x : RD.effValue(kpi(w, 'twin'), w.doc.kpis, w.docs))));
  ok('...their range', Math.abs(RD.effValue(kpi(w, 'twin'), w.doc.kpis, w.docs) - 0.1) < 1e-9);
  kpi(w, J1).linkParent = 'up2';
  eq('a statistical one above takes the samples into its own statistic', parts('up2'), [0.391, 10, 4, r4(up(0.391, 0.42))]);
  w.doc.kpis.push({ id: 'under', objectiveId: OBJ, hostType: 'task', hostId: 't', name: 'Under it', targetType: 'demonstration', direction: 'up', target: 0.42, unit: 'A/cm²', linkParent: J1, linkType: 'contribute' }); w.doc.kpiUpdates.push({ id: 'U1', kpiId: 'under', value: 0.5, timestamp: 9 }); w.doc.portal[OBJ].people = ['nobody@celadyne.com']; sync(w);
  eq('with no sample it reads nothing, whatever is linked to it', [RD.effValue(kpi(w, J1), w.doc.kpis, w.docs), RD.kpiScoreParts(kpi(w, J1), w.doc.kpis, w.docs)], [null, { score: null, raw: null, n: 0, expected: 20, factor: 1, partial: false }]);

  /* ---- the memo gives the same answers */
  w = CELLS.world(); w.doc.portal[OBJ].mode = 'stat'; w.doc.kpiUpdates.push({ id: 'T1', kpiId: J1, value: 0.9, timestamp: 9e12 }); sync(w);
  const all = () => w.doc.kpis.map((k) => [RD.effValue(k, w.doc.kpis, w.docs), RD.kpiScoreParts(k, w.doc.kpis, w.docs), RD.readingsFor(k.id, w.docs).map((u) => u.id)]).concat([score(w), w.doc.stageGates.map((x) => RD.stageGateScore(x.id, w.docs))]), off = JSON.stringify(all());
  RD.cacheOn('t1'); const on = JSON.stringify(all()), on2 = JSON.stringify(all()); RD.cacheOff();
  eq('with the engine’s memo on, the same answers', [on === off, on2 === off], [true, true]);

  /* ---- the objective moves on */
  const PF = () => { const x = CELLS.world(); sync(x); x.P.objectives[0].plannedEnd = day('2026-12-18'); return x; };
  w = PF(); kpi(w, J1).follow = Object.assign({}, kpi(w, J1).follow, { of: 'pick', picks: ['261012_LR-SSC-13'], pickedBy: M, pickedAt: 1 }); w.doc.portal[OBJ].pin = '261012_LR-SSC-13';
  const was = copy(w.doc.portal[OBJ]), c = RD.continueObjective(w.P, w.doc, null, OBJ, { quarter: '2027Q1', krIds: CELLS.KRS.map((x) => x[0]), end: day('2027-03-19'), endedDay: day('2027-01-04'), day: day('2027-01-04'), note: '', by: M, at: now, em: w.docs });
  eq('continued next quarter, it goes on following the same way, with nothing left out, pinned or picked', [w.doc.portal[c.id], w.doc.portal[OBJ], kpi(w, J1).follow.of, 'picks' in kpi(w, J1).follow], [Object.assign({}, was, { left: {}, pin: '' }), was, 'new', false]);
  eq('...the closed one keeps its score; the new one has none of last quarter’s samples', [Math.round(RD.objectiveScore(OBJ, w.docs)), (() => { const x = PT.changes(w.docs, FC, c.id, S0, day('2027-01-04')); PT.put(w.doc, x); return [x.drop.length > 0, RD.objectiveScore(c.id, w.docs)]; })(), PT.changes(w.docs, FC, OBJ, S0, day('2027-01-04'))], [97, [true, null], null]);
  w.doc.portal[c.id].people = [P]; RD.takeBackObjective(w.P, w.doc, null, OBJ, { today: day('2027-01-05'), by: M, at: now });
  eq('taken back, its rule as it reads now, its own samples left out as before', w.doc.portal, { [OBJ]: Object.assign({}, was, { people: [P] }) });
  w = PF(); const mv = RD.moveObjectivePayload(w.doc, {}, OBJ);
  eq('moved to another division, the rule goes with it', [mv.toDoc.portal[OBJ], mv.fromDoc.portal, mv.toDoc.kpis.every((k) => k.follow)], [CELLS.RULE(), {}, true]);
  eq('part of what an ended objective holds', RD.objectiveData(w.doc, OBJ).portal, CELLS.RULE());

  /* ---- what the portal says */
  w = CELLS.world(); ch = sync(w); const say = (n, o) => { const full = S0.concat([]).find((s) => s.name.slice(7) === n).name; return PT.says(w.docs, [FC], S0, [full], o)[full].map((x) => [x.state, x.lead + (x.objective ? ' ' + x.objective.statement : '') + x.tail, x.say, x.ask]); }, ob = 'Show a 20% RH polarization-curve gain';
  eq('counts, what it’s best for, the score and the gates', say('LR-SSC-09', { was: { [OBJ]: 94.4 } }), [['in', 'Counts toward ' + ob + ', for all 5 of its KPIs.', 'It’s the best so far for current density at 0.6 V. The objective goes from 94 to 97. It passed SG-A1, “Show 0.38 A/cm² once”. Stage-gate SG-A3 reads it too.', '']]);
  eq('the best overall', say('LR-SSC-13'), [['in', 'Counts toward ' + ob + ', for all 5 of its KPIs.', 'It’s the best sample overall, though others read better on each KPI. The objective scores 97. Stage-gates SG-A2 and SG-A3 read it too.', '']]);
  eq('some of the KPIs', say('LR-SSC-08'), [['in', 'Counts toward ' + ob + ', for 3 of its 5 KPIs.', 'It’s the best so far for cell voltage at 1 A/cm², H₂ crossover and electrochemical surface area. The objective scores 97.', '']]);
  eq('no build, not as asked, left out, someone else’s, nothing', ['LR-SSC-04', 'LR-SSC-02', 'LR-SSC-05', 'LR-SSC-12', 'AST-0401'].map((n) => say(n)[0]), [['blank', 'Doesn’t count yet toward ' + ob + ': it has no cell build.', 'It asks for its base membrane and cathode loading.', 'build'], ['no', 'Doesn’t count toward ' + ob + '.', 'Cathode loading is 0.4, not 0.15 to 0.25.', ''], ['left', 'Doesn’t count toward ' + ob + '.', 'It was left out by hand: the gasket leaked, so its crossover isn’t the membrane’s.', ''], ['other', 'Would count toward ' + ob + ', which reads other people’s samples.', 'Its owners can add yours in Execution, under Samples.', ''], ['none', 'Counts toward no objective.', 'None that follows the portal reads what it measured.', '']]);
  w.doc.portal[OBJ].mode = 'one'; sync(w); eq('one sample: the one every KPI reads, and another', [say('LR-SSC-13')[0][2], say('LR-SSC-09')[0][2]], ['Every KPI reads this sample, the best overall. The objective scores 93. Stage-gates SG-A2 and SG-A3 read it too.', 'The objective reads 261012_LR-SSC-13, which does better overall. The objective scores 93. It passed SG-A1, “Show 0.38 A/cm² once”. Stage-gate SG-A3 reads it too.']);
  w.doc.portal[OBJ].mode = 'stat'; sync(w); eq('a statistic: in it, or no longer', [say('LR-SSC-13')[0][2], say('LR-SSC-01')[0][2]], ['It’s in the statistics of 5 KPIs. The objective scores 89. Stage-gates SG-A2 and SG-A3 read it too.', 'Newer samples have taken its place in the statistics. The objective scores 89.']);
  /* one KPI set apart, the others on the toggle (Corey, December 23: the best and an average in one objective) */
  const whole = (x) => String(Math.round(x)), fiveJ = avg(['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-07'].map((n) => T[n].j)), mix = whole(objective(fiveJ, 0.671, 61, 1.5, 49.1)), shared = whole(objective(0.391, T['LR-SSC-11'].v, T['LR-SSC-11'].r, T['LR-SSC-11'].x, T['LR-SSC-11'].e));
  w = CELLS.world(); kpi(w, J1).follow.way = 'stat'; sync(w);
  eq('one of the KPIs an average, the rest each its best: said of each as it is read', ['LR-SSC-11', 'LR-SSC-13', 'LR-SSC-08', 'LR-SSC-01'].map((n) => say(n)[0][2]), [
    'It’s the best so far for high-frequency resistance. It’s in the statistic for current density at 0.6 V. The objective scores ' + mix + '. Stage-gates SG-A2 and SG-A3 read it too.',
    'It’s in the statistic for current density at 0.6 V. The objective scores ' + mix + '. Stage-gates SG-A2 and SG-A3 read it too.',
    'It’s the best so far for cell voltage at 1 A/cm², H₂ crossover and electrochemical surface area. The objective scores ' + mix + '.',
    'Other samples read better so far. The objective scores ' + mix + '.']);
  w = CELLS.world(); w.doc.portal[OBJ].mode = 'one'; kpi(w, J1).follow.way = 'best'; sync(w);
  eq('one sample for the KPIs on the toggle, one of them set apart', ['LR-SSC-11', 'LR-SSC-09', 'LR-SSC-01'].map((n) => say(n)[0][2]), [
    'The KPIs that share one sample read this one, the best overall. The objective scores ' + shared + '. Stage-gates SG-A2 and SG-A3 read it too.',
    'The objective reads 261009_LR-SSC-11, which does better overall. It’s the best so far for current density at 0.6 V. The objective scores ' + shared + '. It passed SG-A1, “Show 0.38 A/cm² once”. Stage-gate SG-A3 reads it too.',
    'The objective reads 261009_LR-SSC-11, which does better overall. The objective scores ' + shared + '.']);
  ['kpis'].forEach((l) => w.doc[l].forEach((k) => { if (k.follow && k.hostType === 'keyResult') k.follow.way = 'stat'; })); sync(w);
  eq('every one of them set apart: no sample is shared, whatever the toggle says', [say('LR-SSC-01')[0][2].split('. ')[0], /^It’s in the statistics for current density/.test(say('LR-SSC-13')[0][2])], ['Newer samples have taken its place in the statistics', true]);
  w = CELLS.world(); w.doc.portal[OBJ].mode = 'stat'; sync(w);
  eq('another quarter; no objective follows; a sample that isn’t there', (() => { const x = CELLS.world(); x.P.objectives[0].quarter = '2027Q1'; const a = PT.says(x.docs, [FC], S0, ['261012_LR-SSC-13'])['261012_LR-SSC-13'][0]; x.doc.portal = {}; const b = PT.says(x.docs, [FC], S0, ['261012_LR-SSC-13', 'nope']); return [a.lead, a.say, b['261012_LR-SSC-13'][0].say, b.nope]; })(), ['Doesn’t count toward', 'It was tested outside its quarter, Q1 2027.', 'None follows the portal yet.', []]);
  eq('a gate’s label as the stage-gates tab writes it', w.doc.stageGates.map((x) => PT.gateLabel(w.doc, x.id)), ['SG-A1', 'SG-A2', 'SG-A3']);

  /* ---- all of it at once, as the broker runs it */
  w = CELLS.world(); const inp = { docs: { portfolio: w.P, [FC]: w.doc, 'EXEC-DIV-EL': { kpis: [] } }, index: w.index, today: TODAY, names: ['261012_LR-SSC-13'] }, doc0 = copy(w.doc);
  const run = PT.run(copy(inp)), w2 = CELLS.world(), c2 = sync(w2);
  eq('one run: the changes each document needs, and what to say', [run.day, run.follow, Object.keys(run.docs), run.docs[FC].length, run.docs[FC][0].put.length, run.docs[FC][0].pass, run.says['261012_LR-SSC-13'][0].state], [TODAY, 1, [FC], 1, c2.put.length, c2.pass, 'in']);
  eq('...on the company’s day', PT.run({ docs: { portfolio: w.P, [FC]: copy(w.doc) }, index: w.index, now: Date.parse('2026-10-14T03:00:00Z') }).day, TODAY);
  PT.put(doc0, run.docs[FC][0]); eq('...written, the document is the one the page would have made', doc0, w2.doc);
  eq('...and a second run has nothing to change', PT.run({ docs: { portfolio: w.P, [FC]: doc0 }, index: w.index, today: TODAY }), { day: TODAY, follow: 1, docs: {}, says: {} });
  eq('a list it can’t read stops it, rather than taking every sample out', [{ schema: 9, runs: [] }, null, { schema: 2 }].map((ix) => { try { PT.run({ docs: { portfolio: w.P, [FC]: copy(w.doc) }, index: ix, today: TODAY }); return 'ran'; } catch (e) { return /^the portal’s list: /.test(e.message); } }), [true, true, true]);
  eq('which KPIs can follow: not one that reads other work, comes from an order, is worked out, passes or fails, or has its final value', [{}, { pull: {} }, { orderId: 'o' }, { calc: ['L'] }, { targetType: 'binary' }, { final: {} }, { hostType: 'milestone' }, { hostType: 'stageGate' }].map((x) => PT.can(Object.assign({ id: 'K', hostType: 'keyResult', targetType: 'demonstration' }, x))), [true, false, false, false, false, false, false, true]);
  const nm = (e) => ({ [M]: 'Maya', [E]: 'Erin' }[e] || e), r0 = CELLS.RULE(), f0 = CELLS.K[0][6];
  eq('the rule in words', [PT.ruleText(r0, nm), PT.ruleText(Object.assign({}, r0, { mode: 'stat', people: [], build: [] })), PT.ruleText(null), PT.buildText([{ f: 'name', v: ['SSC'] }, { f: 'stand', v: [] }, { f: 'area', lo: 5 }])],
    ['Best of each, samples of Maya and Erin, only base membrane HP6-12 and cathode loading 0.15 to 0.25 mg Pt/cm²', 'Statistics, samples of anyone', 'doesn’t follow the portal', 'sample name contains “SSC” and active area at least 5 cm²']);
  eq('how a KPI reads it, in words', [PT.whatText(f0), PT.whatText({ a: 'eis', key: 'HFR', step: 'b14' }), PT.whatText({ a: 'x', key: 'y', step: 'last' })].concat([[f0], [f0, true], [{ way: 'best' }], [{ way: 'stat', stat: 'max', n: 4 }], [{ way: 'stat', of: 'all' }], [{ way: 'stat', stat: 'cv', of: 'pick' }], [{ way: 'stat', all: true, n: 5 }]].map((x) => PT.howText(x[0], x[1]))),
    ['Polarization curve, j @ 0.6 V at 80 °C, 20% RH, 150 kPa', 'EIS, HFR, step b14', 'x, y, last step', 'as the objective does', 'its best sample', 'its best sample', 'the highest of the newest 4', 'the average of every sample, 3 at least', 'the CV of samples picked by hand', 'the average of every sample, 5 at least']);
  eq('...nor anything to say while nothing follows', PT.run({ docs: { portfolio: w.P, [FC]: CELLS.plan({ objectiveState: [] }, { follow: false }) }, index: w.index, today: TODAY, names: ['261012_LR-SSC-13'] }), { day: TODAY, follow: 0, docs: {}, says: {} });
}

/* ------------------------------------------------------------------------------------------------------------- run */
checks(loadRD(RD_SRC));

const MUTANTS = [
  ['a KPI that follows reads typed readings too', "if(out.length && followsPortal(kpiId, execDocs)) out=out.filter(fromPortal);", ""],
  ['the memo keeps typed readings of a KPI that follows', "if(followsPortal(id, execDocs)) ri.set(id, ra=ra.filter(fromPortal)); ra.sort", "ra.sort"],
  ['it takes the statistic of the KPI above', "root.targetType==='statistical' && !root.follow ? root : kpi", "true ? root : kpi"],
  ['a partial sample isn’t discounted above it', "else if(kids[i].follow && e.sample) ent.sample=e.sample;", ""],
  ['with no sample it reads what is linked to it', "if(kpi.follow) return followedEntry(kpi, execDocs, root);", "if(kpi.follow){ var fe=followedEntry(kpi, execDocs, root); if(fe) return fe; }"],
  ['0.68 of 0.68 is not met', "target > 0 && value >= target ? Math.max(100, 100 * value / target) : ", ""],
  ['the day in UTC', "(ms >= a && ms < b ? 6 : 7) * 3600000", "0"],
  ['no summer time', "(ms >= a && ms < b ? 6 : 7)", "7"],
  ['the later analysis is added beside the earlier', "if (s.units[i].id === id) { s.units.splice(i, 1); break; }", "if (false) break;"],
  ['claims don’t count', "portalList(r.claims).forEach(function (c) { if (c) add(s.who, c.e); });", ""],
  ['a pressure’s unit is ignored', "return v * (/^bar/.test(u) ? 100 : /^psi/.test(u) ? 6.894757 : 1);", "return v;"],
  ['a condition the file didn’t say passes', "a == null || (b != null && Math.abs(a - b) <= tol + 1e-9)", "a == null || b == null || Math.abs(a - b) <= tol + 1e-9"],
  ['the last step is the last listed', "f.step === 'last' ? function (a, b) { return portalStepCmp(b.step, a.step); }", "f.step === 'last' ? function (a, b) { return 0; }"],
  ['a spread picks each sample’s worst step', "up: spread ? (m && m.better < 0 ? 'down' : 'up') : dir", "up: dir"],
  ['the quarter goes by the day of the analysis', "s.t = s.dated ? day : s.at;", "s.t = s.at;"],
  ['anyone’s sample counts', "if (!mine) { if (row.state !== 'in') return null; row.state = 'other'; }", ""],
  ['a sample with no build counts', "else if (row.needs.length) {", "else if (false) {"],
  ['one left out counts', "if (l && row.state === 'in') { row.state = 'left';", "if (false) { row.state = 'left';"],
  ['the oldest n', "l.slice(0, Number(f.n) > 0 ? Number(f.n) : 3)", "l.slice(-(Number(f.n) > 0 ? Number(f.n) : 3))"],
  ['a gate’s targets read their own samples', "var mates = portalMates(v, d), one = mates.length > 1;", "var mates = portalMates(v, d), one = false;"],
  ['two targets shown once by two cells', "var b = d.way !== 'stat' && bests.length > 1 ? portalBestFor(v, bests, h) : null;", "var b = d.way !== 'stat' && bests.length > 1 ? portalBest(d, h) : null;"],
  ['the toggle moves the gates', "way = f.way || (gate ? 'best' : '')", "way = f.way && !gate ? f.way : ''"],
  ['a statistic set apart is said to be the best', "out[d.way || mode].push(d);", "out[mode].push(d);"],
  ['every KPI reads it, though one is set apart', "(apart ? 'The KPIs that share one sample read this one' : 'Every KPI reads this sample')", "'Every KPI reads this sample'"],
  ['a pin is ignored', "out.sample = pinned[0] || (out.rank[0] || {}).row || null;", "out.sample = (out.rank[0] || {}).row || null;"],
  ['the newest is the best overall', "y.score = portalScore(v, by, 'one'); return y;\n    }).sort(function (a, b) { return (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || portalNewest", "y.score = portalScore(v, by, 'one'); return y;\n    }).sort(function (a, b) { return portalNewest"],
  ['a gate passes on one target of two', "!gateAtTarget(g.id, map)) return;", "!(stageGateScore(g.id, map) > 95)) return;"],
  ['a gate is passed by the best, not the first', "sort(function (a, b) { return a.s.ts < b.s.ts ? -1 : a.s.ts > b.s.ts ? 1 : 0; })[0]; };", "sort(function (a, b) { return a.s.ts < b.s.ts ? 1 : a.s.ts > b.s.ts ? -1 : 0; })[0]; };"],
  ['a gate passes later than today', "Math.min(day, today), by: names, open: since > 0", "day, by: names, open: since > 0"],
  ['un-passed, it passes again on the same samples', "return ms(x) > since && ds.every(", "return ds.every("],
  ['...a statistic does', "if (!l.some(function (x) { return ms(x) > since; })) open = true; });", "});"],
  ['...from the document alone it does', "open: Number(g.openSince) > 0 && last <= Number(g.openSince) };", "open: false };"],
  ['un-passing one that doesn’t read the portal holds it open', "k.follow && k.hostType === 'stageGate' && k.hostId === g.id; })) g.openSince = now;", "k.hostType === 'stageGate' && k.hostId === g.id; })) g.openSince = now;"],
  ['from the document alone, later than today', "Math.min(day, today), by: names, open: Number(", "day, by: names, open: Number("],
  ['an order’s gate passes early', "|| gateFollowsStep(g) ||", "||"],
  ['an ended objective goes on changing', "function portalOn(doc, objId) { return !!portalRule(doc, objId) && !objectiveEndState(doc.objectiveState, objId); }", "function portalOn(doc, objId) { return !!portalRule(doc, objId); }"],
  ['readings it no longer reads stay', "if (!now[id]) out.drop.push(id); });", "});"],
  ['stopping lets the value go', "timestamp: now, batch: 'b_kept_' + now,", ""],
  ['continued, last quarter’s samples stay left out', "{ left: {}, pin: '' }); c.kpis", "{}); c.kpis"],
  ['far values: 2 spreads', "<= 3.5 * s) return;", "<= 1.2 * s) return;"],
  ['HFR as stored', "['HFR', '\\u03a9\\u00b7cm\\u00b2', -1, 'm\\u03a9\\u00b7cm\\u00b2', 1000]]],\n    crossover", "['HFR', '\\u03a9\\u00b7cm\\u00b2', -1]]],\n    crossover"],
  ['a value in the wrong unit is read all the same', "if (d.badUnit) return null;", ""],
  ['a guess in a unit nobody knows', "(!!portalUnit(u) && portalScale(f, unit) !== null)", "portalScale(f, unit) !== null"],
  ['a unit nobody knows reads nothing', "return !b || !a ? m.scale :", "return !b || !a ? null :"],
  ['an order’s target can follow', "&& !k.orderId && !portalList(k.calc).length", ""],
  ['a list it can’t read is an empty one', "if (!ok.ok) throw new Error(", "if (false) throw new Error("],
  ['a gas is never told apart', "&& (!w.gas || !g.gas || w.gas === g.gas)", ""]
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

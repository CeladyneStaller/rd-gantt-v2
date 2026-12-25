/* Made-up cells in the shape the Analysis Portal keeps its list of samples in (its record.build_index_entry, December
   2026), and an objective whose KPIs and stage-gates follow them (N-6). For portal.js, the engine by itself, and
   sc_port.js, the pages: every number they expect was worked out from this table by hand or by separate arithmetic
   (claude/portal-kpis.md). The sample's today is October 13, 2026. */
const EPOCH = Date.UTC(2020, 0, 1), day = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / 864e5);
const M = 'maya@celadyne.com', E = 'erin@celadyne.com', P = 'priya@celadyne.com';
const FC = 'EXEC-DIV-FC', DIV = 'DIV-FC', OBJ = 'OBJ-FC-2026Q4-03';
const copy = (x) => JSON.parse(JSON.stringify(x));
const DRY = { T_C: 80, RH_pct: 20, P_value: 150, P_unit: 'kPa' }, WET = { T_C: 80, RH_pct: 95, P_value: 150, P_unit: 'kPa' }, N2 = { T_C: 80, RH_pct: 100, P_value: 0, P_unit: 'kPa' };
const B = (o) => Object.assign({ membrane: 'HP6-12', membrane_lot: 'R07', anode_layer: 'GDE', anode_type: 'Pt/C, low loading', anode_lot: 'A-31', anode_loading: 0.1, cathode_layer: 'GDE', cathode_type: 'Pt/C, short side chain', cathode_lot: 'C-118', loading: 0.2 }, o);
const LSC = { cathode_type: 'Pt/C, long side chain', cathode_lot: 'C-104', membrane_lot: 'R05' };
/* name; analyzed on; by; build; j at 0.6 V and 20% RH; V at 1 A/cm² and 95% RH; HFR at 20% RH (Ω·cm², as stored);
   corrected crossover; ECSA; a second dry step's j */
const LR = [
  ['261001_LR-LSC-01', '2026-10-01', M, B(LSC), 0.302, 0.655, 0.1043, 1.62, 46.8],
  ['261001_LR-LSC-02', '2026-10-02', M, B(LSC), 0.291, 0.651, 0.1071, 1.71, 45.9],
  ['261002_LR-SSC-01', '2026-10-02', M, B({}), 0.327, 0.648, 0.0984, 1.74, 44.1],
  ['261002_LR-SSC-02', '2026-10-05', M, B({ loading: 0.4, cathode_lot: 'C-121' }), 0.408, 0.684, 0.0921, 1.66, 47.2],
  ['261005_LR-SSC-03', '2026-10-05', E, B({ loading: 0.21 }), 0.338, 0.657, 0.0952, 1.55, 46.0],
  ['261005_LR-SSC-04', '2026-10-06', E, null, 0.349, 0.659, 0.0941, 1.6, 46.6],
  ['261006_LR-SSC-05', '2026-10-06', M, B({}), 0.352, 0.661, 0.0933, 2.64, 47.1],
  ['261006_N211-REF-02', '2026-10-07', M, B({ membrane: 'N211', membrane_lot: '2024-11' }), 0.255, 0.662, 0.112, 1.3, 47.8],
  ['261007_LR-SSC-06', '2026-10-07', M, B({}), 0.368, 0.664, 0.0912, 1.61, 44.2, 0.359],
  ['261007_LR-SSC-07', '2026-10-08', E, B({ loading: 0.22 }), 0.361, 0.668, 0.0894, 1.83, 48.0],
  ['261008_LR-SSC-08', '2026-10-08', M, B({ membrane_lot: 'R08' }), null, 0.671, null, 1.5, 49.1],
  ['261008_LR-SSC-09', '2026-10-09', M, B({ membrane_lot: 'R08' }), 0.391, 0.652, 0.0862, 1.92, 43.0, 0.384],
  ['261009_LR-SSC-10', '2026-10-09', E, B({ membrane_lot: 'R08', loading: 0.21 }), 0.374, 0.667, 0.0881, 1.7, 47.5],
  ['261009_LR-SSC-11', '2026-10-12', M, B({ membrane_lot: 'R08' }), 0.363, 0.66, 0.061, 1.64, 46.2],
  ['261012_LR-SSC-12', '2026-10-12', P, B({ membrane_lot: 'R08' }), 0.358, 0.662, 0.0899, 1.77, 46.4],
  ['261012_LR-SSC-13', '2026-10-13', M, B({ membrane_lot: 'R08' }), 0.389, 0.669, 0.0876, 1.58, 46.9, 0.381]
];
const unit = (a, step, c, kv) => ({ Analysis: a, step: step, Conditions: c, key_values: kv });
const isoOf = (s) => '20' + s.slice(0, 2) + '-' + s.slice(2, 4) + '-' + s.slice(4, 6);
/* one entry of the portal's list */
function entry(n, name, at, by, build, data, stand) {
  const e = { job_id: 'job-cell-' + n, sample_name: name, script: 'Full Analysis', timestamp: at + 'T16:' + String(10 + n).slice(-2) + ':00Z', bin_id: 'cell-' + n, run_date: isoOf(name), stand: stand || (n % 2 ? 'Scribner 1' : 'Scribner 2'), by: [by], n_jobs: 1, Data: data };
  if (build) e.build = { at: e.timestamp, script: 'Full Analysis', values: build };
  return e;
}
/* the list: the 16 low-humidity cells, a durability test, and a trial with none of these values */
function index() {
  const runs = LR.map((r, i) => {
    const d = [];
    if (r[4] != null) d.push(unit('polcurve', 'b20', DRY, { OCV: 0.951, 'j @ 0.6 V': r[4], 'j @ 0.7 V': Math.round(r[4] * 420) / 1000 }));
    if (r[9] != null) d.push(unit('polcurve', 'e20', DRY, { OCV: 0.949, 'j @ 0.6 V': r[9] }));
    d.push(unit('polcurve', 'b14', WET, { OCV: 0.962, 'V @ 1 A/cm²': r[5], 'j @ 0.6 V': 1.31 }));
    if (r[6] != null) d.push(unit('eis', 'b20', DRY, { HFR: r[6] }));
    d.push(unit('eis', 'b14', WET, { HFR: 0.051 }), unit('crossover', 'c02', N2, { '|j_xover|': Math.round((r[7] + 0.16) * 100) / 100, 'j_xover corrected': r[7], R_short: 2150 }), unit('ecsa', 'd03', N2, { 'Average ECSA': r[8] }));
    return entry(i + 1, r[0], r[1], r[2], r[3], d);
  });
  runs.push(entry(17, '261003_AST-0401', '2026-10-12', M, B({ cathode_lot: 'C-104' }), [{ Analysis: 'fc_durability', step: '', Conditions: { T_C: 90, RH_pct: 30 }, key_values: { 'Hours tested': 232, 'OCV decay rate': 118, 'OCV initial': 0.958, 'Hours to death': 212 } }], 'FCTS 1'));
  runs.push(entry(18, '261008_GDL-TRIAL-A', '2026-10-09', M, B({ anode_layer: 'GDL', anode_type: 'Carbon paper trial', cathode_layer: 'GDL' }), [unit('polcurve', 'b14', { T_C: 80, RH_pct: 50 }, { OCV: 0.94, 'V @ 1 A/cm²': 0.612 })]));
  return { schema: 2, people: { [M]: 'Maya Okafor', [E]: 'Erin Walsh', [P]: 'Priya Natarajan' }, runs: runs };
}

/* the objective's key results, and their KPIs, each with the portal value it reads */
const KRS = [['KR-FC-2026Q4-03-11', 'Lift 20% RH current density at 0.6 V by 40%'], ['KR-FC-2026Q4-03-12', 'Give nothing back when humid, and cut the resistance'], ['KR-FC-2026Q4-03-13', 'Keep the membrane tight and the catalyst active']];
const K = [
  ['KPI-FC-2026Q4-03-1-1', 0, 'Current density at 0.6 V, 20% RH', 'A/cm²', 'up', 0.42, { a: 'polcurve', key: 'j @ 0.6 V', cond: DRY, step: 'best', way: '', stat: 'average', n: 5, of: 'new' }],
  ['KPI-FC-2026Q4-03-2-1', 1, 'Cell voltage at 1 A/cm², 95% RH', 'V', 'up', 0.68, { a: 'polcurve', key: 'V @ 1 A/cm²', cond: WET, step: 'best', way: '', stat: 'average', n: 5, of: 'new' }],
  ['KPI-FC-2026Q4-03-2-2', 1, 'High-frequency resistance, 20% RH', 'mΩ·cm²', 'down', 75, { a: 'eis', key: 'HFR', cond: DRY, step: 'best', way: '', stat: 'median', n: 5, of: 'new' }],
  ['KPI-FC-2026Q4-03-3-1', 2, 'H₂ crossover, corrected', 'mA/cm²', 'down', 1.5, { a: 'crossover', key: 'j_xover corrected', cond: N2, step: 'best', way: '', stat: 'max', n: 5, of: 'new' }],
  ['KPI-FC-2026Q4-03-3-2', 2, 'Electrochemical surface area', 'm²/g', 'up', 50, { a: 'ecsa', key: 'Average ECSA', cond: N2, step: 'best', way: '', stat: 'average', n: 5, of: 'new' }]
];
/* its stage-gates, each reading the same samples in its own way: shown once; on three cells in a row, both targets; on
   average over five, and close together */
const J = { a: 'polcurve', key: 'j @ 0.6 V', cond: DRY, step: 'best' }, X = { a: 'crossover', key: 'j_xover corrected', cond: N2, step: 'best' }, JN = 'Current density at 0.6 V, 20% RH';
const GATES = [
  ['SG-FC-2026Q4-03-1', 'Show 0.38 A/cm² once', '2026-11-13', [[JN, 'A/cm²', 'up', 0.38, Object.assign({ way: 'best', stat: 'average', n: 3, of: 'new' }, J)]]],
  ['SG-FC-2026Q4-03-2', 'Repeat it on three cells', '2026-12-04', [[JN, 'A/cm²', 'up', 0.38, Object.assign({ way: 'stat', stat: 'min', n: 3, of: 'new' }, J)], ['H₂ crossover, corrected', 'mA/cm²', 'down', 1.8, Object.assign({ way: 'stat', stat: 'max', n: 3, of: 'new' }, X)]]],
  ['SG-FC-2026Q4-03-3', 'Hold 0.42 A/cm² on average', '2026-12-16', [[JN, 'A/cm²', 'up', 0.42, Object.assign({ way: 'stat', stat: 'average', n: 5, of: 'new' }, J)], ['Spread of the current density, 20% RH', '%', 'down', 5, Object.assign({ way: 'stat', stat: 'cv', n: 5, of: 'new' }, J)]]]
];
const RULE = () => ({ on: true, mode: 'best', people: [M, E], pin: '', build: [{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25 }],
  left: { '261006_LR-SSC-05': { why: 'The gasket leaked, so its crossover isn’t the membrane’s', by: M, at: day('2026-10-07') } } });
/* put the objective into a division's document. o.follow false: the KPIs as they'd be typed, none following yet */
function plan(doc, o) {
  o = o || {};
  const on = o.follow !== false, mine = (x) => x.objectiveId !== OBJ, kid = (id) => id.indexOf('KPI-FC-2026Q4-03-') === 0, f = (x) => (on ? { follow: copy(x) } : {});
  ['keyResults', 'kpis', 'stageGateSets', 'stageGates'].forEach((l) => { doc[l] = (doc[l] || []).filter(mine); });
  doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => !kid(u.kpiId));
  KRS.forEach((r, i) => doc.keyResults.push({ id: r[0], objectiveId: OBJ, order: i + 1, statement: r[1], trackingType: 'kpi' }));
  K.forEach((k, i) => doc.kpis.push(Object.assign({ id: k[0], objectiveId: OBJ, hostType: 'keyResult', hostId: KRS[k[1]][0], name: k[2], unit: k[3], direction: k[4], target: k[5], targetType: 'demonstration', order: i }, f(k[6]))));
  if (o.gates !== false) {
    doc.stageGateSets.push({ id: 'SGSET-FC-2026Q4-03-1', objectiveId: OBJ, name: 'Low-humidity cells', order: 0, chained: true });
    GATES.forEach((g, i) => {
      doc.stageGates.push({ id: g[0], objectiveId: OBJ, setId: 'SGSET-FC-2026Q4-03-1', name: g[1], intention: '', plannedDate: day(g[2]), actualDate: null, status: 'pending', order: i });
      g[3].forEach((t, j) => { const w = t[4], st = w.way === 'stat'; doc.kpis.push(Object.assign({ id: 'KPI-' + g[0].slice(3) + '-G' + (j + 1), objectiveId: OBJ, hostType: 'stageGate', hostId: g[0], name: t[0], unit: t[1], direction: t[2], target: t[3], targetType: st ? 'statistical' : 'demonstration', order: j }, st ? { statistic: w.stat, readCount: w.n } : {}, f(w))); });
    });
  }
  doc.portal = doc.portal || {};
  if (on) doc.portal[OBJ] = RULE(); else delete doc.portal[OBJ];
  return doc;
}
/* onto a board's data: the objective, and the cells beside the sample's own runs (cells false: the list as it is) */
function carry(D, o) {
  o = o || {};
  plan(D.docs[FC], o);
  if (o.cells !== false) { const ix = index(); D.analysis = Object.assign({}, D.analysis, { schema: 2, people: ix.people, runs: ((D.analysis || {}).runs || []).concat(ix.runs) }); }
  return D;
}
/* by itself, for the engine: { docs: the engine's map, doc, index } */
function world(o) {
  const PF = { divisions: [{ id: DIV, name: 'Fuel Cell', kind: 'rd' }], initiatives: [], milestones: [], kpis: [], kpiUpdates: [], commitState: [],
    objectives: [{ id: OBJ, divisionId: DIV, quarter: '2026Q4', statement: 'Show a 20% RH polarization-curve gain', owner: [M, E], plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-18') }] };
  const doc = plan({ objectiveState: [], stageGateEdges: [] }, o);
  return { P: PF, doc: doc, docs: { __portfolio__: PF, [FC]: doc }, index: index() };
}
module.exports = { M, E, P, FC, DIV, OBJ, LR, K, KRS, GATES, DRY, WET, N2, RULE, B, day, copy, unit, entry, index, plan, carry, world, TODAY: day('2026-10-13') };

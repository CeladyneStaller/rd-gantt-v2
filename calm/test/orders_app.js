/* The Orders app's figures (row 6 of the orders canvas, November 15), headless: ORD.periodOf, facts, rollup, typeRollup,
   csvRows, csvText, gridOf, sortBy, groupBy, setTech and setShipText in kit/orders.js. The 55 orders behind boards 6.2 to 6.4 (Jan 1 to Mon Nov 16, 2026, eight
   customers, all six types, one cancelled) are built here as real orders; every figure the boards show, worked out on
   the canvas by its own script (scratch r6/data.js), is checked against the engine. Then the rules the boards don't
   show (a part shipment, over-shipping, a line of two types, a spares line, no unit, the periods, the spreadsheet), and
   mutants: small breaks of the code that this file must catch.

     node test/orders_app.js

   The same orders, required as a module, go into the Orders board for its screens (test/sc_oa.js).
*/
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'kit', 'orders.js'), 'utf8');
const load = (src) => new Function(src + '\n;return ORD;')();

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = D('2026-11-16');

/* ---------------------------------------------------------------- the canvas's catalog and orders (r6/data.js) */
const P = {
  divisions: [{ id: 'DIV-FC', name: 'Fuel Cell', kind: 'rd' }, { id: 'DIV-BD', name: 'Business Development', kind: 'biz' }],
  products: [{ id: 'PRD-HP', name: 'HP membrane', kind: 'membrane' }, { id: 'PRD-CCM', name: 'Tera CCM', kind: 'ccm' }, { id: 'PRD-UCC', name: 'Tera unitized CCM', kind: 'uccm' },
    { id: 'PRD-MEA', name: 'Tera MEA', kind: 'mea' }, { id: 'PRD-STK', name: 'Tera stack', kind: 'stack' }, { id: 'PRD-SYS', name: 'Tera system', kind: 'system' }],
  models: [{ id: 'M-HP12', productId: 'PRD-HP', name: 'HP6-12' }, { id: 'M-HP25', productId: 'PRD-HP', name: 'HP6-25' }, { id: 'M-TC25', productId: 'PRD-CCM', name: 'TC-25' },
    { id: 'M-TC50', productId: 'PRD-CCM', name: 'TC-50' }, { id: 'M-UCC50', productId: 'PRD-UCC', name: 'UCC-50' }, { id: 'M-MEA25', productId: 'PRD-MEA', name: 'Tera 25 MEA' },
    { id: 'M-T25', productId: 'PRD-STK', name: 'Tera 25-30-R5' }, { id: 'M-T10', productId: 'PRD-STK', name: 'Tera 10-30-R5' }, { id: 'M-SKID', productId: 'PRD-SYS', name: 'Tera 250 kW skid' }],
  objectives: []
};
const CAT = {
  s12: { productId: 'PRD-HP', modelId: 'M-HP12', unit: 'samples', unitPrice: 180, k: 'membrane' }, s25: { productId: 'PRD-HP', modelId: 'M-HP25', unit: 'samples', unitPrice: 160, k: 'membrane' },
  r12: { productId: 'PRD-HP', modelId: 'M-HP12', unit: 'm²', unitPrice: 310, k: 'membrane' }, r25: { productId: 'PRD-HP', modelId: 'M-HP25', unit: 'm²', unitPrice: 310, k: 'membrane' },
  c25: { productId: 'PRD-CCM', modelId: 'M-TC25', unit: 'pieces', unitPrice: 420, k: 'ccm' }, c50: { productId: 'PRD-CCM', modelId: 'M-TC50', unit: 'pieces', unitPrice: 640, k: 'ccm' },
  u50: { productId: 'PRD-UCC', modelId: 'M-UCC50', unit: 'pieces', unitPrice: 940, k: 'uccm' }, mea: { productId: 'PRD-MEA', modelId: 'M-MEA25', unit: 'pieces', unitPrice: 2150, k: 'mea' },
  t25: { productId: 'PRD-STK', modelId: 'M-T25', unit: 'stacks', unitPrice: 93000, k: 'stack' }, t10: { productId: 'PRD-STK', modelId: 'M-T10', unit: 'stacks', unitPrice: 41000, k: 'stack' },
  t32: { custom: true, desc: '32-cell stack, custom manifold', kind: 'stack', unit: 'stacks', unitPrice: 121500, k: 'stack' },
  kit: { custom: true, desc: 'Spares kit', kind: 'stack', unit: 'kits', unitPrice: 4500, k: 'stack' },
  sys: { productId: 'PRD-SYS', modelId: 'M-SKID', unit: 'systems', unitPrice: 690000, k: 'system' }
};
const CUST = { TAM: 'Tamarack Energy', RID: 'Ridgeline Power', SAW: 'Sawtooth H2 Hub', ROC: 'Rockfish Hydrogen', LAR: 'Larkspur Hydrogen', BFH: 'Bluefin Hydrogen', KES: 'Kestrel Fuel Systems', NOR: 'Northfork Utilities' };
const CODE = { membrane: 'MEM', ccm: 'CCM', uccm: 'UCC', mea: 'MEA', stack: 'STK', system: 'SYS' };
/* [no, customer, order date, [[catalog, qty]], held to, firmness, shipments [[date, [qty per line]]], more] */
const RAW = [
  [1001, 'TAM', '2026-01-06', [['s12', 10]], '2026-01-23', 'want', [['2026-01-21', [10]]]], [1002, 'RID', '2026-01-08', [['t25', 1]], '2026-03-20', 'need', [['2026-03-19', [1]]]],
  [1003, 'ROC', '2026-01-14', [['c25', 30]], '2026-02-13', 'want', [['2026-02-16', [30]]]], [1004, 'BFH', '2026-01-22', [['s25', 8]], '2026-02-06', 'want', [['2026-02-05', [8]]]],
  [1005, 'KES', '2026-02-02', [['r12', 30]], '2026-02-13', 'want', [['2026-02-12', [30]]]], [1006, 'LAR', '2026-02-09', [['c50', 40]], '2026-03-13', 'need', [['2026-03-12', [40]]]],
  [1007, 'TAM', '2026-02-17', [['mea', 6]], '2026-03-27', 'want', [['2026-03-31', [6]]]], [1008, 'RID', '2026-02-24', [['s12', 12]], '2026-03-10', 'want', [['2026-03-09', [12]]]],
  [1009, 'SAW', '2026-03-03', [['t25', 2]], '2026-05-15', 'need', [['2026-05-14', [2]]]], [1010, 'TAM', '2026-03-09', [['s12', 20]], '2026-03-24', 'want', [['2026-03-23', [20]]]],
  [1011, 'ROC', '2026-03-16', [['u50', 20]], '2026-04-24', 'want', [['2026-04-23', [20]]]], [1012, 'BFH', '2026-03-23', [['c50', 20]], '2026-04-17', 'want', [['2026-04-21', [20]]]],
  [1013, 'NOR', '2026-03-30', [['r25', 40]], '2026-04-10', 'want', [['2026-04-09', [40]]]], [1014, 'RID', '2026-04-06', [['mea', 12]], '2026-05-15', 'need', [['2026-05-13', [12]]]],
  [1015, 'KES', '2026-04-13', [['s12', 10]], '2026-04-28', 'want', [['2026-04-27', [10]]]], [1016, 'LAR', '2026-04-15', [['t10', 1]], '2026-06-12', 'want', [['2026-06-16', [1]]]],
  [1017, 'TAM', '2026-04-21', [['c25', 60]], '2026-05-22', 'want', [['2026-05-21', [60]]]], [1018, 'BFH', '2026-04-28', [['s12', 6]], '2026-05-12', 'tentative', [['2026-05-11', [6]]]],
  [1019, 'NOR', '2026-05-04', [['sys', 1]], '2026-10-30', 'need', [['2026-10-29', [1]]]], [1020, 'ROC', '2026-05-11', [['c50', 50]], '2026-06-12', 'want', [['2026-06-11', [50]]]],
  [1021, 'TAM', '2026-05-18', [['r12', 50]], '2026-05-29', 'want', [['2026-05-28', [50]]]], [1022, 'RID', '2026-05-20', [['t25', 1]], '2026-07-31', 'need', [['2026-07-30', [1]]]],
  [1023, 'KES', '2026-05-27', [['mea', 8]], '2026-07-02', 'want', [['2026-07-01', [8]]]], [1024, 'BFH', '2026-06-02', [['s25', 15]], '2026-06-17', 'want', [['2026-06-19', [15]]]],
  [1025, 'LAR', '2026-06-08', [['c50', 30]], '2026-07-10', 'want', [['2026-07-09', [30]]]], [1026, 'SAW', '2026-06-15', [['u50', 30]], '2026-07-24', 'want', [['2026-07-23', [30]]]],
  [1027, 'TAM', '2026-06-22', [['s12', 10]], '2026-07-07', 'want', [['2026-07-06', [10]]]], [1028, 'RID', '2026-06-29', [['r12', 20]], '2026-07-10', 'want', [['2026-07-09', [20]]]],
  [1029, 'BFH', '2026-07-06', [['t25', 2]], '2026-09-18', 'need', [['2026-09-17', [1]], ['2026-09-25', [1]]]], [1030, 'ROC', '2026-07-13', [['c25', 40]], '2026-08-14', 'want', [['2026-08-13', [40]]]],
  [1031, 'KES', '2026-07-20', [['s12', 8]], '2026-08-04', 'want', [['2026-08-03', [8]]]], [1032, 'TAM', '2026-08-03', [['mea', 10]], '2026-09-11', 'want', [['2026-09-10', [10]]]],
  [1033, 'NOR', '2026-08-17', [['r25', 60]], '2026-08-28', 'want', [['2026-08-27', [60]]]], [1034, 'LAR', '2026-09-01', [['t10', 1]], '2026-10-30', 'want', [['2026-10-29', [1]]]],
  [1035, 'RID', '2026-09-14', [['c50', 40]], '2026-10-16', 'need', [['2026-10-20', [40]]]], [1036, 'RID', '2026-10-01', [['r12', 10]], '2026-10-05', 'want', [['2026-10-05', [10]]]],
  [1037, 'BFH', '2026-10-01', [['s12', 12]], '2026-10-16', 'want', [], { cancelled: '2026-10-06', why: 'Bluefin paused the program' }],
  [1038, 'RID', '2026-10-01', [['mea', 4]], '2026-10-30', 'want', [['2026-10-29', [4]]], { price: [2200] }],
  [1039, 'ROC', '2026-10-02', [['c50', 60]], '2026-11-06', 'need', [['2026-11-05', [40]], ['2026-11-12', [20]]]], [1040, 'KES', '2026-10-05', [['u50', 12]], '2026-11-13', 'want', [['2026-11-13', [12]]]],
  [1041, 'TAM', '2026-10-05', [['r12', 40]], '2026-10-16', 'want', [['2026-10-14', [20]], ['2026-10-16', [20]]]], [1042, 'SAW', '2026-10-09', [['t25', 1]], '2026-12-11', 'need', []],
  [1043, 'RID', '2026-10-12', [['t25', 2]], '2026-12-11', 'need', []], [1044, 'BFH', '2026-10-20', [['s25', 10]], '2026-11-04', 'want', [['2026-11-03', [10]]]],
  [1045, 'LAR', '2026-10-26', [['c25', 50]], '2026-11-27', 'want', []], [1046, 'LAR', '2026-11-02', [['t32', 1]], '2027-01-08', 'asap', []],
  [1047, 'TAM', '2026-11-02', [['s12', 15]], '2026-11-17', 'want', [['2026-11-13', [10]]]], [1048, 'NOR', '2026-11-03', [['mea', 16]], '2026-12-18', 'want', []],
  [1049, 'TAM', '2026-11-04', [['r12', 30]], '2026-11-13', 'want', []], [1050, 'ROC', '2026-11-04', [['c50', 30]], '2026-12-11', 'want', []],
  [1051, 'SAW', '2026-11-05', [['t25', 1], ['kit', 1]], '2027-01-15', 'want', []], [1052, 'TAM', '2026-11-16', [['s12', 10]], '2026-11-27', 'want', []],
  [1053, 'ROC', '2026-11-16', [['c50', 40]], '2026-12-04', 'need', []], [1054, 'RID', '2026-11-16', [['mea', 12]], '2026-12-18', 'want', []],
  [1055, 'SAW', '2026-11-16', [['sys', 1]], '2027-03-12', 'tentative', []]
];
function build(raw) {
  return raw.map(([no, cc, recv, lines, hold, firm, ships, more]) => {
    const m = more || {};
    const ls = lines.map(([c, q], i) => {
      const x = Object.assign({}, CAT[c]);
      const l = Object.assign({ id: 'l' + (i + 1), qty: q }, x, { unitPrice: (m.price && m.price[i]) || x.unitPrice });
      delete l.k;
      return l;
    });
    const o = { id: 'o' + no, no: no, ref: cc + '-' + CODE[CAT[lines[0][0]].k] + '-' + no, customer: CUST[cc], receivedOn: D(recv), lines: ls, shipBy: D(hold), firmness: firm,
      shipments: ships.map(([d, qs], i) => ({ id: 's' + no + '-' + i, on: D(d), lines: qs.map((q, j) => ({ lineId: 'l' + (j + 1), qty: q })).filter((x) => x.qty > 0) })), steps: [], salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-FC' };
    if (m.cancelled) o.cancelled = { on: D(m.cancelled), at: 1, by: 'sam@celadyne.com', reason: m.why };
    return o;
  });
}

/* ---------------------------------------------------------------- the checks (run again on every mutant) */
function checks(O) {
  const orders = build(RAW);
  const per = O.periodOf('year', TODAY);
  const fs0 = orders.map((o) => O.facts(o, P, TODAY)).filter((f) => O.inPeriod(f.received, per));
  const R = O.rollup(fs0, per, TODAY);
  eq('board 6.2 tiles: 54 orders and 1 cancelled; $3,106,940 ordered, $1,780,940 shipped, $1,326,000 to ship; 13 open; on time 33 of 42, 12 not due yet; median lead 23 working days',
    R.totals, { orders: 54, cancelled: 1, value: 3106940, shipped: 1780940, toShip: 1326000, open: 13, complete: 41, onTime: { on: 33, late: 9, due: 42, wait: 12, noDate: 0 }, lead: 23, leadN: 41 });
  const row = (t) => [t.k, t.orders, t.open, t.value, t.shipped, t.units.map((u) => u.shipped + ' of ' + u.ordered + ' ' + u.unit).join('; '), t.onTime.on + ' of ' + t.onTime.due, t.lead, t.late.join(',')];
  eq('board 6.2, by product type: orders and open, ordered, shipped, units shipped in each unit, on time, median lead and the late ones (a spares kit counts under Stack in kits)', R.byType.map(row), [
    ['membrane', 20, 3, 110260, 98260, '119 of 134 samples; 250 of 280 m²', '16 of 18', 9, 'BFH-MEM-1024,TAM-MEM-1049'],
    ['ccm', 12, 3, 274000, 208200, '370 of 490 pieces', '5 of 9', 23, 'ROC-CCM-1003,BFH-CCM-1012,RID-CCM-1035,ROC-CCM-1039'],
    ['uccm', 3, 0, 58280, 58280, '62 of 62 pieces', '3 of 3', 28, ''],
    ['mea', 7, 2, 146400, 86200, '40 of 68 pieces', '4 of 5', 27, 'TAM-MEA-1007'],
    ['stack', 10, 4, 1138000, 640000, '8 of 13 stacks; 0 of 1 kits', '4 of 6', 50.5, 'LAR-STK-1016,BFH-STK-1029'],
    ['system', 2, 1, 1380000, 690000, '1 of 2 systems', '1 of 1', 128, '']]);
  eq('lead times by type, fastest to slowest (board 6.2\'s chart)', R.byType.map((t) => [t.k, t.leads.slice().sort((a, b) => a - b)]), [
    ['membrane', [2, 8, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10, 10, 10, 10, 11, 13]], ['ccm', [21, 22, 23, 23, 23, 23, 23, 26, 29]], ['uccm', [28, 28, 29]], ['mea', [20, 25, 27, 28, 30]],
    ['stack', [42, 44, 50, 51, 52, 59]], ['system', [128]]]);
  eq('orders received each month, by type; their value; and the value shipped that month', R.months.map((m) => [m.label, m.count, ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system'].map((k) => m.byKind[k]).join(''), m.value, m.shipped]), [
    ['Jan', 4, '210010', 108680, 1800], ['Feb', 4, '210100', 49960, 23180], ['Mar', 5, '211010', 233600, 137260], ['Apr', 5, '210110', 94880, 45800], ['May', 5, '110111', 847700, 253580],
    ['Jun', 5, '311000', 57800, 75400], ['Jul', 3, '110010', 204240, 165600], ['Aug', 2, '100100', 40100, 36840], ['Sep', 2, '010010', 66600, 207500], ['Oct', 9, '321120', 375580, 780900],
    ['Nov', 10, '320221', 1027800, 53080]]);
  eq('customers by value ordered, split by type', R.customers.map((c) => [c.name, c.orders, c.value, c.shipped, ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system'].map((k) => c.byKind[k] || 0)]), [
    ['Sawtooth H2 Hub', 5, 1094700, 214200, [0, 0, 28200, 0, 376500, 690000]], ['Northfork Utilities', 4, 755400, 721000, [31000, 0, 0, 34400, 0, 690000]],
    ['Ridgeline Power', 10, 469460, 257660, [11460, 25600, 0, 60400, 372000, 0]], ['Larkspur Hydrogen', 6, 269300, 126800, [0, 65800, 0, 0, 203500, 0]],
    ['Bluefin Hydrogen', 6, 205160, 205160, [6360, 12800, 0, 0, 186000, 0]], ['Rockfish Hydrogen', 7, 163400, 118600, [0, 144600, 18800, 0, 0, 0]],
    ['Tamarack Energy', 11, 108500, 96500, [48900, 25200, 0, 34400, 0, 0]], ['Kestrel Fuel Systems', 5, 41020, 41020, [12540, 0, 11280, 17200, 0, 0]]]);
  /* board 6.3: Membrane, in its own terms */
  const M = O.typeRollup(fs0, 'membrane', P, per, TODAY);
  eq('board 6.3 tiles: 20 orders, 3 open, $110,260 ordered and $98,260 shipped; samples and m² apart; 16 of 18 on time; median lead 9',
    [M.orders, M.open, M.value, M.shipped, M.units, M.onTime.on + ' of ' + M.onTime.due, M.lead, M.late], [20, 3, 110260, 98260,
      [{ unit: 'samples', ordered: 134, shipped: 119 }, { unit: 'm²', ordered: 280, shipped: 250 }], '16 of 18', 9, ['BFH-MEM-1024', 'TAM-MEM-1049']]);
  eq('by model and form (a model\'s samples and roll goods apart): orders, ordered, shipped and value', M.byModel.map((x) => [x.name, x.unit, x.n, x.qty, x.shipped, x.value, x.customers.length]), [
    ['HP6-12', 'm²', 6, 180, 150, 55800, 3], ['HP6-25', 'm²', 2, 100, 100, 31000, 1], ['HP6-12', 'samples', 9, 101, 86, 18180, 4], ['HP6-25', 'samples', 3, 33, 33, 5280, 1]]);
  eq('samples and m², ordered beside shipped, month by month', M.byUnit.map((u) => [u.unit, u.months.map((m) => m.ordered + '/' + m.shipped).join(' ')]), [
    ['samples', '18/10 12/8 20/32 16/10 0/6 25/15 8/10 0/8 0/0 10/0 25/20'], ['m²', '0/0 30/30 40/0 0/40 50/50 20/0 0/20 60/60 0/0 50/50 30/0']]);
  eq('its customers: orders, samples and m², and value', M.customers.map((c) => [c.name, c.orders, c.units.map((u) => u.ordered + ' ' + u.unit).join(', '), c.value]), [
    ['Tamarack Energy', 8, '65 samples, 120 m²', 48900], ['Northfork Utilities', 2, '100 m²', 31000], ['Kestrel Fuel Systems', 3, '18 samples, 30 m²', 12540],
    ['Ridgeline Power', 3, '12 samples, 30 m²', 11460], ['Bluefin Hydrogen', 4, '39 samples', 6360]]);
  eq('each order\'s lead time, fastest first, the late one marked', M.leads.map((x) => x.label + ':' + x.lead + (x.late ? 'L' : '')).join(' '),
    'RID-MEM-1036:2 KES-MEM-1005:8 NOR-MEM-1013:8 TAM-MEM-1021:8 RID-MEM-1028:8 NOR-MEM-1033:8 RID-MEM-1008:9 BFH-MEM-1018:9 TAM-MEM-1041:9 BFH-MEM-1004:10 TAM-MEM-1010:10 KES-MEM-1015:10 TAM-MEM-1027:10 KES-MEM-1031:10 BFH-MEM-1044:10 TAM-MEM-1001:11 BFH-MEM-1024:13L');
  /* the rest of the rules */
  rules(O);
  grid(O);
  cells(O);
  rich(O);
}
function rules(O) {
  /* the periods, as of Mon Nov 16, 2026 */
  const pw = (k, t) => { const p = O.periodOf(k, t); return [p.key, p.start == null ? null : new Date(Date.UTC(2020, 0, 1) + p.start * 864e5).toISOString().slice(0, 10), p.end == null ? null : new Date(Date.UTC(2020, 0, 1) + p.end * 864e5).toISOString().slice(0, 10), p.full]; };
  eq('periods: this year (the default, also for an unknown key), last year, this and last quarter, the last 12 months, all time',
    [pw('year', TODAY), pw('nope', TODAY), pw('lastYear', TODAY), pw('quarter', TODAY), pw('lastQuarter', TODAY), pw('last12', TODAY), pw('all', TODAY), pw('lastQuarter', D('2026-02-03'))], [
      ['year', '2026-01-01', '2026-12-31', 'This year, Jan 1 to Nov 16'], ['year', '2026-01-01', '2026-12-31', 'This year, Jan 1 to Nov 16'], ['lastYear', '2025-01-01', '2025-12-31', 'Last year, 2025'],
      ['quarter', '2026-10-01', '2026-12-31', 'This quarter, Q4 2026'], ['lastQuarter', '2026-07-01', '2026-09-30', 'Last quarter, Q3 2026'],
      ['last12', '2025-11-17', '2026-11-16', 'Last 12 months, Nov 17, 2025 to Nov 16'], ['all', null, null, 'All time'], ['lastQuarter', '2025-10-01', '2025-12-31', 'Last quarter, Q4 2025']]);
  const orders = build(RAW);
  const q4 = O.periodOf('quarter', TODAY), fq = orders.map((o) => O.facts(o, P, TODAY)).filter((f) => O.inPeriod(f.received, q4));
  const Rq = O.rollup(fq, q4, TODAY);
  eq('this quarter: the orders received since Oct 1, by month to this one', [Rq.totals.orders, Rq.totals.cancelled, Rq.totals.value, Rq.months.map((m) => m.label + ' ' + m.count).join(', ')], [19, 1, 1403380, 'Oct 9, Nov 10']);
  const all = O.periodOf('all', TODAY), Ra = O.rollup(orders.map((o) => O.facts(o, P, TODAY)), all, TODAY);
  eq('all time: from the first order\'s month to this one', [Ra.totals.orders, Ra.months.length, Ra.months[0].label, Ra.months[10].label], [54, 11, 'Jan', 'Nov']);
  const late = O.rollup([O.facts(Object.assign(build([[2001, 'TAM', '2025-12-01', [['s12', 4]], '2025-12-12', 'want', [['2025-12-11', [4]]]]])[0]), P, TODAY)].concat(fq.slice(0, 1)), O.periodOf('last12', TODAY), TODAY);
  eq('the last 12 months across two years: the year on its first month and on January', late.months.map((m) => m.label).join(' '), 'Nov 2025 Dec Jan 2026 Feb Mar Apr May Jun Jul Aug Sep Oct Nov');
  /* a part shipment counts its part; shipped beyond the quantity counts the quantity; on its date is on time */
  const x = build([
    [3001, 'TAM', '2026-10-01', [['s12', 30]], '2026-10-16', 'want', [['2026-10-09', [10]]]],
    [3002, 'BFH', '2026-10-01', [['s12', 30]], '2026-10-16', 'want', [['2026-10-16', [32]]]],
    [3003, 'ROC', '2026-10-01', [['c50', 10], ['mea', 2]], '2026-10-30', 'need', [['2026-10-29', [10, 1]]]],
    [3004, 'KES', '2026-10-01', [['t25', 1]], '2026-12-11', 'want', []]]);
  x[3].lines.push({ id: 'l2', desc: 'Spares kit', qty: 3, unitPrice: 100 });            // a line that isn't a unit of what ships
  x[3].lines.push({ id: 'l3', kind: 'stack', custom: true, desc: 'Gasket set', qty: 1, unitPrice: 50 });   // no unit given: its type's
  delete x[3].shipBy;
  const fx = x.map((o) => O.facts(o, P, TODAY));
  const brief = (f) => [f.label, f.value, f.shippedValue, f.toShip, f.units, f.unitsShipped, f.complete, f.open, f.onTime, f.lateBy, f.lead, f.noDate];
  eq('a part shipment; 32 shipped for 30 (the 30 count); two types on one order, one shipped part way; no date to keep, a spares line and a line with no unit',
    fx.map(brief), [['TAM-MEM-3001', 5400, 1800, 3600, 30, 10, false, true, false, 21, null, false], ['BFH-MEM-3002', 5400, 5400, 0, 30, 30, true, false, true, 0, 11, false],
      ['ROC-CCM-3003', 10700, 8550, 2150, 12, 11, false, true, false, 11, null, false], ['KES-STK-3004', 93350, 0, 93350, 2, 0, false, true, null, 0, null, true]]);
  eq('each line in its own unit, a line with none in its type\'s', fx[3].lines.map((l) => [l.kind, l.unit, l.unitLine]), [['stack', 'stacks', true], ['', 'units', false], ['stack', 'stacks', true]]);
  const Rx = O.rollup(fx, O.periodOf('quarter', TODAY), TODAY);
  eq('an order of two types counts under each, at each line\'s value, and once in the totals; months count it by its type', [Rx.totals.orders, Rx.totals.value,
    Rx.byType.filter((t) => t.orders).map((t) => t.k + ' ' + t.orders + ' ' + t.value + ' ' + t.shipped), Rx.months[0].byKind.ccm, Rx.months[0].byKind.mea, Rx.kinds.indexOf('') >= 0, Rx.totals.onTime],
  [4, 114850, ['membrane 2 10800 7200', 'ccm 1 6400 6400', 'mea 1 4300 2150', 'stack 1 93050 0', ' 1 300 0'], 1, 0, true, { on: 1, late: 2, due: 3, wait: 0, noDate: 1 }]);
  /* what's worked out from a type's spec, ordered and shipped */
  const w = build([[4001, 'TAM', '2026-10-01', [['s12', 40], ['r12', 2]], '2026-10-30', 'want', [['2026-10-20', [10, 1]]]], [4002, 'RID', '2026-10-01', [['t25', 3]], '2026-12-11', 'need', [['2026-11-02', [1]]]],
    [4003, 'ROC', '2026-10-01', [['c25', 100]], '2026-12-11', 'need', [['2026-11-02', [25]]]]]);
  w[0].lines[0].spec = { size: { L: 150, W: 150 } };
  w[0].lines[1].spec = { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } };
  w[1].lines[0].spec = { power: { V: 25 } };
  w[2].lines[0].spec = { membrane: { L: 70, W: 70 }, active: { L: 50, W: 50 }, anLoad: { V: 0.4 }, caLoad: { V: 0.3 } };
  const fw = w.map((o) => O.facts(o, P, TODAY)), q = O.periodOf('quarter', TODAY);
  const wk = (k) => O.typeRollup(fw, k, P, q, TODAY).worked.map((y) => [y.label, y.unit, y.ordered, y.shipped]);
  eq('worked out from the spec: membrane m² (40 samples of 225 cm², 2 rolls of 0.5 × 40 m); 25 kW stacks; a CCM\'s anode and cathode metal', [wk('membrane'), wk('stack'), wk('ccm')],
    [[['Membrane', 'm²', 0.9 + 40, 0.225 + 20]], [['Rated power', 'kW', 75, 25]], [['Anode metal', 'g', 1, 0.25], ['Cathode metal', 'g', 0.75, 0.1875]]]);
  /* the spreadsheet: a row per order line; money only for those who see it; quoting */
  const cx = build([[5001, 'TAM', '2026-10-01', [['s12', 10], ['kit', 1]], '2026-10-16', 'want', [['2026-10-09', [10, 0]]]]]);
  cx[0].customer = 'Tamarack Energy, Inc.';
  cx[0].customerPo = 'TE "77"';
  /* its technical update (November 18): the line's names, count, process record, dimensions as made and notes, the
     finished date, and the shipment's carrier, tracking and exporter ref */
  cx[0].lines[0].made = { names: 'TAM-MEM-5001-01 to -10', count: 10, proc: { blade: 12 }, dims: { size: { L: 150.5, W: 149.5 }, thick: { V: 18 } }, notes: 'Cut from roll R7' };
  cx[0].lines[1].made = { notes: 'Kitted with spare gaskets' };
  cx[0].made = { finishedOn: D('2026-10-08') };
  Object.assign(cx[0].shipments[0], { carrier: 'UPS', tracking: '1Z9', exporterRef: 'EX-1' });
  const fcx = cx.map((o) => O.facts(o, P, TODAY));
  const rows = O.csvRows(fcx, P, { status: () => 'Shipped 10 of 11', objName: (id) => (id === 'OBJ-BD' ? 'Close pilots' : 'Scale membrane') });
  /* its history too (November 18), so Import CSV reads an export back: the line's last shipment, the order's delivery,
     and with money its invoice and payment */
  eq('a row per line, with money', rows, [
    ['PO number', 'Customer', 'Customer PO', 'Order date', 'Type', 'Line', 'Product', 'Quantity', 'Unit', 'Unit price', 'Line value', 'Shipped', 'Shipped value', 'Held to', 'Firmness', 'Where it is', 'Taken by', 'Delivered by',
      'Shipped on', 'Carrier', 'Tracking', 'Exporter ref', 'Delivered on', 'Invoice', 'Invoiced on', 'Paid on',
      'Finished on', 'Serial numbers or names', 'Number made', 'Total blade height, mil', 'Cells per stack, as built', 'Compression', 'Dimensions as made', 'Thickness as made', 'Height as built', 'Weight as built', 'Production notes'],
    ['TAM-MEM-5001', 'Tamarack Energy, Inc.', 'TE "77"', '2026-10-01', 'Membrane', '1', 'HP6-12', 10, 'samples', 180, 1800, 10, 1800, '2026-10-16', 'Want', 'Shipped 10 of 11', 'Close pilots', 'Scale membrane',
      '2026-10-09', 'UPS', '1Z9', 'EX-1', '', '', '', '',
      '2026-10-08', 'TAM-MEM-5001-01 to -10', 10, 12, '', '', '150.5 × 149.5 mm', '18 µm', '', '', 'Cut from roll R7'],
    ['TAM-MEM-5001', 'Tamarack Energy, Inc.', 'TE "77"', '2026-10-01', 'Stack', '2', 'Spares kit', 1, 'kits', 4500, 4500, 0, 0, '2026-10-16', 'Want', 'Shipped 10 of 11', 'Close pilots', 'Scale membrane',
      '', '', '', '', '', '', '', '',
      '2026-10-08', '', '', '', '', '', '', '', '', '', 'Kitted with spare gaskets']]);
  eq('without money: no prices or values', O.csvRows(fcx, P, { money: false })[0], ['PO number', 'Customer', 'Customer PO', 'Order date', 'Type', 'Line', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Taken by', 'Delivered by',
    'Shipped on', 'Carrier', 'Tracking', 'Exporter ref', 'Delivered on',
    'Finished on', 'Serial numbers or names', 'Number made', 'Total blade height, mil', 'Cells per stack, as built', 'Compression', 'Dimensions as made', 'Thickness as made', 'Height as built', 'Weight as built', 'Production notes']);
  eq('as text: commas and quotes quoted, a line each', O.csvText(rows.slice(0, 2)).split('\r\n')[1],
    'TAM-MEM-5001,"Tamarack Energy, Inc.","TE ""77""",2026-10-01,Membrane,1,HP6-12,10,samples,180,1800,10,1800,2026-10-16,Want,Shipped 10 of 11,Close pilots,Scale membrane,2026-10-09,UPS,1Z9,EX-1,,,,,2026-10-08,TAM-MEM-5001-01 to -10,10,12,,,150.5 × 149.5 mm,18 µm,,,Cut from roll R7');
  /* only the types exported have their columns: a CCM alone, its own process record and dimensions as made */
  const cy = build([[5002, 'TAM', '2026-10-01', [['c25', 4]], '2026-10-16', 'want', []]]);
  eq('a CCM\'s columns of the technical update', O.csvRows(cy.map((o) => O.facts(o, P, TODAY)), P, { money: false })[0].slice(20),
    ['Finished on', 'Serial numbers or names', 'Number made', 'Coating', 'Transfer press', 'Anode blade height, mil', 'Cathode blade height, mil', 'Membrane area as made', 'Active area as made', 'Production notes']);
  const cc = build([[6001, 'TAM', '2026-10-01', [['s12', 5]], '2026-10-16', 'want', []], [6002, 'TAM', '2026-10-02', [['s12', 5]], '2026-10-16', 'want', []]]);
  cc[1].customer = ' tamarack energy ';
  const Rc = O.rollup(cc.map((o) => O.facts(o, P, TODAY)), O.periodOf('quarter', TODAY), TODAY);
  eq('a customer written two ways is one customer, by its first spelling', Rc.customers.map((c) => [c.name, c.orders, c.value]), [['Tamarack Energy', 2, 1800]]);
  eq('the median of an even count is the mean of the two middles; nothing gives none', [O.median([4, 1, 3, 2]), O.median([5]), O.median([]), O.median([null, 2])], [2.5, 5, null, 2]);
}

/* Ship Out Samples (November 18): Export CSV's rows as a grid, each column with its key, kind and part, each row the
   order and line it comes from; sorting and grouping as the page and Ordered and shipped do it */
function grid(O) {
  const gx = build([[7001, 'TAM', '2026-10-01', [['s12', 10], ['kit', 1]], '2026-10-16', 'want', [['2026-10-09', [10, 0]]]], [7002, 'ROC', '2026-11-02', [['c25', 4]], '2026-11-20', 'need', []]]);
  const fg = gx.map((o) => O.facts(o, P, TODAY)), G = O.gridOf(fg, P, { status: () => 'Open' });
  eq('a row per line, each with its order and line, the cells Export CSV writes', [G.rows.map((r) => [r.key, r.id, r.line, r.f.label]), G.rows.map((r) => r.cells), G.cols.map((c) => c.label)],
    [[[gx[0].id + ':0', gx[0].id, 0, 'TAM-MEM-7001'], [gx[0].id + ':1', gx[0].id, 1, 'TAM-MEM-7001'], [gx[1].id + ':0', gx[1].id, 0, 'ROC-CCM-7002']], O.csvRows(fg, P, { status: () => 'Open' }).slice(1),
      O.csvRows(fg, P, { status: () => 'Open' })[0]]);
  eq('each column: its key, the kind of value, the part of the order it tells', G.cols.filter((c) => /^(PO number|Order date|Quantity|Unit price|Shipped|Shipped on|Invoice|Number made|Coating|Total blade height, mil|Membrane area as made|Production notes)$/.test(c.label)).map((c) => [c.label, c.key, c.kind, c.part]), [
    ['PO number', 'po', 'text', 'order'], ['Order date', 'receivedOn', 'date', 'order'], ['Quantity', 'qty', 'num', 'order'], ['Unit price', 'unitPrice', 'money', 'money'],
    ['Shipped', 'shipped', 'num', 'ship'], ['Shipped on', 'shippedOn', 'date', 'ship'], ['Invoice', 'invoice', 'text', 'money'], ['Number made', 'made', 'num', 'tech'],
    ['Total blade height, mil', 'proc:total-blade-height-mil', 'num', 'tech'], ['Coating', 'proc:coating', 'text', 'tech'], ['Membrane area as made', 'dims:membrane-area-as-made', 'text', 'tech'],
    ['Production notes', 'techNotes', 'rich', 'tech']]);
  eq('every key its own', new Set(G.cols.map((c) => c.key)).size, G.cols.length);
  const cy = build([[7003, 'TAM', '2026-10-01', [['s12', 4]], '2026-10-16', 'want', []]]).map((o) => O.facts(o, P, TODAY));
  eq('colsOf: more orders add their types’ columns, the rows stay the given orders’', [O.gridOf(cy, P, { colsOf: fg }).cols.some((c) => c.label === 'Coating'), O.gridOf(cy, P, {}).cols.some((c) => c.label === 'Coating'), O.gridOf(cy, P, { colsOf: fg }).rows.length],
    [true, false, 1]);
  eq('an order with no lines: one row', O.gridOf([Object.assign({}, fg[1], { lines: [] })], P, {}).rows.map((r) => [r.line, r.cells[5]]), [[0, '']]);
  /* sorting: dates as written, numbers as numbers, words in their natural order, capitals aside; blanks last either way;
     descending the exact reverse, ties too */
  const L = [{ v: 'PO-10', n: 3 }, { v: 'po-9', n: '' }, { v: '', n: 12 }, { v: 'PO-2', n: 3 }, { v: null, n: 'n/a' }, { v: 'PO-2', n: -1 }];
  const by = (val, kind, dir) => O.sortBy(L, val, kind, dir).map((x) => L.indexOf(x));
  eq('words: natural order, capitals aside, ties as they came; blanks last', by((x) => x.v, 'text', 'asc'), [3, 5, 1, 0, 2, 4]);
  eq('descending: the exact reverse, blanks still last', by((x) => x.v, 'text', 'desc'), [0, 1, 5, 3, 4, 2]);
  eq('numbers as numbers, words after them, blanks last', [by((x) => x.n, 'num', 'asc'), by((x) => x.n, 'money', 'desc')], [[5, 0, 3, 2, 4, 1], [4, 2, 3, 0, 5, 1]]);
  eq('dates as written; numbers with their decimals; not-a-number blank', [O.sortBy(['2026-11-03', '2026-02-10', '', '2025-12-31'], (x) => x, 'date', 'asc'),
    O.sortBy([3.5, 12, 3.25, -1], (x) => x, 'num', 'asc'), O.sortBy([NaN, 2, 1], (x) => x, 'num', 'asc'), O.sortBy(['z', NaN, 'a'], (x) => x, 'text', 'asc')],
    [['2025-12-31', '2026-02-10', '2026-11-03', ''], [-1, 3.25, 3.5, 12], [1, 2, NaN], ['a', 'z', NaN]]);
  eq('the list itself untouched', L.map((x) => x.v), ['PO-10', 'po-9', '', 'PO-2', null, 'PO-2']);
  /* by several (November 18, later): each breaks the ties of the one before, its own way; a blank last at each */
  const M = [{ c: 'Tamarack', d: '2026-11-03', n: 2 }, { c: 'Basin', d: '2026-11-03', n: 9 }, { c: 'tamarack', d: '2026-10-01', n: 5 }, { c: 'Basin', d: '', n: 1 },
    { c: 'Basin', d: '2026-11-03', n: 3 }, { c: '', d: '2026-09-09', n: 4 }];
  const lv = (k, kind, dir) => ({ val: (x) => x[k], kind: kind, dir: dir });
  const all = (levels) => O.sortByAll(M, levels).map((x) => M.indexOf(x));
  eq('customer A to Z, then the date latest first, then the count largest first; blanks last at each level',
    all([lv('c', 'text', 'asc'), lv('d', 'date', 'desc'), lv('n', 'num', 'desc')]), [1, 4, 3, 0, 2, 5]);
  eq('customer Z to A, then the date earliest first', all([lv('c', 'text', 'desc'), lv('d', 'date', 'asc')]), [2, 0, 4, 1, 3, 5]);
  eq('ties on every level: as they came, the first level’s way (descending, the exact reverse)', [all([lv('c', 'text', 'asc')]), all([lv('c', 'text', 'desc')])], [[1, 3, 4, 0, 2, 5], [2, 0, 4, 3, 1, 5]]);
  eq('one level reads as sortBy; no level, the list as it is', [all([lv('n', 'num', 'asc')]), O.sortBy(M, (x) => x.n, 'num', 'asc').map((x) => M.indexOf(x)), all([]), all([null, { kind: 'text' }])],
    [[3, 0, 4, 5, 2, 1], [3, 0, 4, 5, 2, 1], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]]);
  /* grouping: a date by its month, an amount in dollars, words as written with capitals aside; blank its own group,
     last; each group keeps the list's order */
  const gs = O.groupBy(['2026-11-03', '', '2026-10-30', '2026-11-20', '2027-01-02'], (x) => x, 'date', 'asc');
  eq('dates by month, in order, the blank last', gs.map((g) => [g.k, g.label, g.items]), [['2026-10', 'October 2026', ['2026-10-30']], ['2026-11', 'November 2026', ['2026-11-03', '2026-11-20']],
    ['2027-01', 'January 2027', ['2027-01-02']], ['', 'No date', ['']]]);
  eq('the other way: latest first, the blank still last', O.groupBy(['2026-11-03', '', '2026-10-30'], (x) => x, 'date', 'desc').map((g) => g.label), ['November 2026', 'October 2026', 'No date']);
  eq('words: one group whatever the capitals, named as first written; amounts in dollars, by amount', [O.groupBy(['Acme', 'beta', 'ACME', ' acme ', ''], (x) => x, 'text', 'asc').map((g) => [g.label, g.items.length]),
    O.groupBy([1800, 250, 1800, 9.5], (x) => x, 'money', 'asc').map((g) => g.label)], [[['Acme', 3], ['beta', 1], ['Blank', 1]], ['$10', '$250', '$1,800']]);
}

/* a cell changed in place (November 19): a line's technical update one column at a time, as Import CSV reads that
   column; the last shipment's carrier, tracking and exporter ref */
function cells(O) {
  const ctx = { now: 99, who: 'toru@celadyne.com', today: D('2026-11-16') };
  const [cy] = build([[8001, 'ROC', '2026-10-01', [['c25', 40], ['mea', 2]], '2026-11-20', 'need', [['2026-11-02', [10, 0]], ['2026-11-09', [20, 0]]]]]);
  const no = (r) => r.err || '';
  eq('names, notes: set, and cleared away', [no(O.setTech(cy, 'l1', 'names', ' ROC-CCM-8001-01 to -40 ', P, ctx)), no(O.setTech(cy, 'l1', 'techNotes', 'Pressed at 140 °C', P, ctx)), cy.lines[0].made.names, cy.lines[0].made.notes,
    cy.lines[0].made.at, cy.lines[0].made.by, cy.made.by], ['', '', 'ROC-CCM-8001-01 to -40', 'Pressed at 140 °C', 99, 'toru@celadyne.com', 'toru@celadyne.com']);
  eq('what each change is called', [O.setTech(cy, 'l1', 'names', 'A to B', P, ctx).what, O.setTech(cy, 'l1', 'proc:coating', 'Slot die', P, ctx).what, O.setTech(cy, 'l1', 'dims:active-area-as-made', '50 × 50 mm', P, ctx).what],
    ['names', 'coating', 'active area as made']);
  O.setTech(cy, 'l1', 'techNotes', '', P, ctx);
  eq('a note cleared: gone', 'notes' in cy.lines[0].made, false);
  eq('the number made: a number, its count logged by today without a finished date', [no(O.setTech(cy, 'l1', 'made', '12', P, ctx)), cy.lines[0].made.count, cy.lines[0].made.log], ['', 12, [{ on: D('2026-11-16'), count: 12 }]]);
  cy.made.finishedOn = D('2026-11-10');
  eq('then by the finished date (the log in date order); the same count logs nothing more', [no(O.setTech(cy, 'l1', 'made', '30', P, ctx)), O.setTech(cy, 'l1', 'made', '30', P, ctx).what, cy.lines[0].made.log],
    ['', 'number made', [{ on: D('2026-11-10'), count: 30 }, { on: D('2026-11-16'), count: 12 }]]);
  eq('not a number: said, nothing changed', [O.setTech(cy, 'l1', 'made', 'thirty', P, ctx).err, cy.lines[0].made.count], ['The number made must be a number.', 30]);
  eq('cleared: no count, none made logged', [no(O.setTech(cy, 'l1', 'made', '', P, ctx)), 'count' in cy.lines[0].made, cy.lines[0].made.log.slice(-1)], ['', false, [{ on: D('2026-11-10'), count: 0 }]]);
  eq('the process record: a number field takes a number, a word field words', [no(O.setTech(cy, 'l1', 'proc:anode-blade-height-mil', '4.5', P, ctx)), O.setTech(cy, 'l1', 'proc:anode-blade-height-mil', 'thick', P, ctx).err, cy.lines[0].made.proc],
    ['', 'Anode blade height, mil must be a number.', { coating: 'Slot die', bladeA: 4.5 }]);
  eq('a field of another type: said', [O.setTech(cy, 'l1', 'proc:compression', '2 MPa', P, ctx).err, O.setTech(cy, 'l1', 'proc:nope', '1', P, ctx).err], ['Compression is for stack lines.', 'That column isn’t part of the technical update.']);
  eq('dimensions as made: any unit, read into the field’s', [no(O.setTech(cy, 'l1', 'dims:membrane-area-as-made', '7 cm x 7 cm', P, ctx)), cy.lines[0].made.dims.membrane, cy.lines[0].made.dims.active], ['', { L: 70, W: 70 }, { L: 50, W: 50 }]);
  eq('a size that isn’t one, or of another type: said', [O.setTech(cy, 'l1', 'dims:membrane-area-as-made', '70 mm', P, ctx).err, O.setTech(cy, 'l1', 'dims:height-as-built', '300 mm', P, ctx).err],
    ['Membrane area as made must be a length × width in mm.', 'Height as built is for stack lines.']);
  O.setTech(cy, 'l1', 'dims:membrane-area-as-made', '', P, ctx);
  eq('a size cleared: gone, the other kept', cy.lines[0].made.dims, { active: { L: 50, W: 50 } });
  const [nt] = build([[8002, 'TAM', '2026-10-01', [['s12', 4]], '2026-11-20', 'want', []]]);
  delete nt.lines[0].productId; delete nt.lines[0].modelId; nt.lines[0].custom = true; nt.lines[0].desc = 'Gasket set';
  eq('a line with no type keeps dimensions as made in words', [no(O.setTech(nt, 'l1', 'dims:dimensions-as-made', 'about 2 by 3 in', P, ctx)), nt.lines[0].made.dimsText], ['', 'about 2 by 3 in']);
  O.setTech(nt, 'l1', 'dims:dimensions-as-made', '', P, ctx);
  eq('everything cleared: no update left on the line', [nt.lines[0].made, O.setTech(nt, 'nope', 'names', 'x', P, ctx).err], [undefined, 'That line isn’t on the order any more.']);
  /* the shipment: the line's last, so every line on it */
  eq('the last shipment’s tracking, carrier and exporter ref', [no(O.setShipText(cy, 'l1', 'tracking', ' 1Z77 ')), no(O.setShipText(cy, 'l1', 'carrier', 'UPS')), no(O.setShipText(cy, 'l1', 'exporterRef', 'EX-9')),
    cy.shipments.map((s) => [s.tracking || '', s.carrier || '', s.exporterRef || '']), O.setShipText(cy, 'l1', 'tracking', 'x').on], ['', '', '', [['', '', ''], ['1Z77', 'UPS', 'EX-9']], D('2026-11-09')]);
  O.setShipText(cy, 'l1', 'exporterRef', '');
  eq('an exporter ref cleared: gone; a line not shipped, or another column: said', ['exporterRef' in cy.shipments[1], O.setShipText(cy, 'l2', 'tracking', 'x').err, O.setShipText(cy, 'l1', 'shippedOn', 'x').err],
    [false, 'Nothing has shipped on this line yet: record a shipment first.', 'That column isn’t part of a shipment.']);
}

/* rich notes (November 19): a few marks read into blocks to show, into one line, and what the box's buttons and keys do */
function rich(O) {
  const flat = (bs) => bs.map((b) => b.type + (b.start ? b.start : '') + ':' + b.rows.map((r) => r.map((x) => (x.b ? 'B' : '') + (x.i ? 'I' : '') + '[' + x.t + ']').join('')).join('|'));
  eq('bold, italic, both; a word_with_underscores, an escaped star, a lone one and an unclosed pair as written', flat(O.richOf('**Pressed** at *140 °C*, **_both_** and snake_case \\*x\\* 2 * 3 **open')),
    ['p:B[Pressed][ at ]I[140 °C][, ]BI[both][ and snake_case *x* 2 * 3 **open]']);
  eq('lines, paragraphs, a bulleted list (an empty item left out), a numbered one from its first number, then a line', flat(O.richOf('Line one\r\nline two\n\n- Roll R9\n* **Edge** trim\n- \n3. Clean\n4) Press\nAfter')),
    ['p:[Line one]|[line two]', 'ul:[Roll R9]|B[Edge][ trim]', 'ol3:[Clean]|[Press]', 'p:[After]']);
  eq('italic round bold; underscores as marks', flat(O.richOf('*a **b** c* and __u__ or _i_')), ['p:I[a ]BI[b]I[ c][ and ]B[u][ or ]I[i]']);
  eq('marks need words inside: spaces next to them, or nothing between, leave them as written', flat(O.richOf('** a** and *b * and ****')), ['p:[** a** and *b * and ****]']);
  eq('nothing, or only spaces', [O.richOf(''), O.richOf(null), O.richOf('  \n \n')], [[], [], []]);
  eq('an escaped star inside italic; underscores inside words; italic in italic as written; a blank line between two paragraphs',
    [flat(O.richOf('*a \\* b*')), flat(O.richOf('_x_y and z_')), flat(O.richOf('a_b c_')), flat(O.richOf('*x _y_ z*')), flat(O.richOf('a\n\nb'))],
    [['p:I[a * b]'], ['p:I[x_y and z]'], ['p:[a_b c_]'], ['p:I[x _y_ z]'], ['p:[a]', 'p:[b]']]);
  eq('in one line, a numbered item with its number', [O.richPlain('Pressed at **140 °C**\n- Roll R9\n- *Edge* trim\n\n2. Clean\n3. Press'), O.richPlain('just words'), O.richPlain('')],
    ['Pressed at 140 °C · Roll R9 · Edge trim · 2. Clean · 3. Press', 'just words', '']);
  eq('marked at all', ['plain *text', '- a', '**a**', '1. a', 'a\n\nb'].map(O.richHas), [false, true, true, true, false]);
  const w = (v, a, b, m) => { const r = O.richWrap(v, a, b, m); return r.v + ' [' + r.a + ',' + r.b + ']'; };
  eq('Bold and Italic on what’s selected: put round it, its spaces left out; taken off when it has them; the other kept',
    [w('make this bold', 5, 9, '**'), w('make **this** bold', 7, 11, '**'), w('make  this  x', 4, 12, '*'), w('**bold**', 2, 6, '*'), w('***both***', 3, 7, '*'), w('***both***', 3, 7, '**'), w('*it*', 1, 3, '*')],
    ['make **this** bold [7,11]', 'make this bold [5,9]', 'make  *this*  x [7,11]', '***bold*** [3,7]', '**both** [2,6]', '*both* [1,5]', 'it [0,2]']);
  eq('nothing selected: a pair to type into, an empty pair taken away, an italic pair inside a bold one; only spaces selected: nothing',
    [w('ab', 1, 1, '**'), w('a****b', 3, 3, '**'), w('a**b', 2, 2, '*'), w('a****b', 3, 3, '*'), w('a   b', 1, 4, '**'), w('ab', null, null, '*')],
    ['a****b [3,3]', 'ab [1,1]', 'ab [1,1]', 'a******b [4,4]', 'a   b [1,4]', 'ab** [3,3]']);
  eq('across lines: each line’s words, a list’s mark left out', [w('- one\n- two', 0, 11, '**'), w('one\n\n two ', 0, 10, '*')], ['- **one**\n- **two** [0,19]', '*one*\n\n *two*  [0,14]']);
  const l = (v, a, b, k) => { const r = O.richList(v, a, b, k); return r.v + ' [' + r.a + ',' + r.b + ']'; };
  eq('a list on the lines selected, a blank one kept blank; taken off when they are all its items; the other kind swapped in; the caret kept in its words',
    [l('one\ntwo', 0, 7, 'ul'), l('- one\n- two', 0, 11, 'ul'), l('one\n\ntwo', 0, 8, 'ol'), l('abc', 1, 1, 'ul'), l('- abc', 3, 3, 'ul'), l('- abc', 3, 3, 'ol'), l('x\none\ny', 3, 3, 'ol'), l('one\ntwo\n', 0, 4, 'ul')],
    ['- one\n- two [0,11]', 'one\ntwo [0,7]', '1. one\n\n2. two [0,14]', '- abc [3,3]', 'abc [1,1]', '1. abc [4,4]', 'x\n1. one\ny [6,6]', '- one\ntwo\n [0,5]']);
  const n = (v, a, b) => { const r = O.richEnter(v, a, b); return r ? r.v + ' [' + r.a + ']' : null; };
  eq('Enter in an item: the next; a numbered one counts on; an empty one ends the list; anywhere else, or before an item’s words, a plain new line',
    [n('- one', 5, 5), n('  * one', 7, 7), n('3. one', 6, 6), n('9) one\nnext', 6, 6), n('- one\n- ', 8, 8), n('plain', 5, 5), n('- one', 1, 1), n('- one', 2, 4)],
    ['- one\n-  [8]', '  * one\n  *  [12]', '3. one\n4.  [10]', '9) one\n10) \nnext [11]', '- one\n [6]', null, null, null]);
  /* Ship Out Samples: Production notes sorted and grouped by their words, not their marks */
  eq('the column: rich', O.gridCol('Production notes').kind, 'rich');
  const notes = ['**b** two', 'a one', '*c* three', ''];
  eq('sorted by their words, a blank last', O.sortBy(notes, (x) => x, 'rich', 'asc'), ['a one', '**b** two', '*c* three', '']);
  eq('grouped by their words', O.groupBy(['**Same**', 'same', '- same'], (x) => x, 'rich', 'asc').map((g) => g.label + ' ' + g.items.length), ['Same 3']);
}

/* test/sc_oa.js puts the same 55 orders on the Orders board */
module.exports = { D, TODAY, P, CAT, CUST, CODE, RAW, build };
if (require.main !== module) return;

checks(load(SRC));

/* ---------------------------------------------------------------- mutants */
const MUTANTS = [
  ['shipped value counts what was ordered', 'shippedValue: price != null ? r2(sh * price) : 0', 'shippedValue: price != null ? r2(q * price) : 0'],
  ['shipped beyond the quantity counts', 'sh = Math.min(q, got[l.id] || 0);', 'sh = got[l.id] || 0;'],
  ['cancelled orders count', '    const live = fs.filter((f) => !f.cancelled);\n    const leads', '    const live = fs;\n    const leads'],
  ['an open order past its date isn’t late', 'else if (num(today) != null && today > held) { onTime = false;', 'else if (false) { onTime = false;'],
  ['shipped on its date is late', 'onTime = done <= held;', 'onTime = done < held;'],
  ['lead time in calendar days', 'lead: done != null && recd != null ? wdBetween(recd, done) : null', 'lead: done != null && recd != null ? done - recd : null'],
  ['the median takes the upper middle', 'return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;', 'return s[m];'],
  ['an order of two types counts its whole value under each', 'value: r2(ls.reduce((a, x) => a + x.value, 0)), shipped: r2(ls.reduce((a, x) => a + x.shippedValue, 0)), units: unitsOf(ls, k),',
    'value: r2(os.reduce((a, f) => a + f.value, 0)), shipped: r2(ls.reduce((a, x) => a + x.shippedValue, 0)), units: unitsOf(ls, k),'],
  ['the period keeps every order', 'function inPeriod(day, per) { return !per || per.start == null ? true :', 'function inPeriod(day, per) { return true || per.start == null ? true :'],
  ['months count an order under each of its types', 'byKind[k] = rec0.filter((f) => f.kind === k).length;', 'byKind[k] = rec0.filter((f) => f.kinds.indexOf(k) >= 0).length;'],
  ['a line with no unit is in "units", whatever its type', "String((l && l.unit) || '').trim() || KIND_UNIT[lineKind(P, l)] || 'units'", "String((l && l.unit) || '').trim() || 'units'"],
  ['money for everyone in the spreadsheet', 'const money = opts.money !== false;', 'const money = true;'],
  ['the spreadsheet quotes nothing', "const cell = (v) => { const t = v == null ? '' : String(v); return /[\",\\r\\n]/.test(t)", "const cell = (v) => { const t = v == null ? '' : String(v); return false && /[\",\\r\\n]/.test(t)"],
  ['the last 12 months start a year back to the day', 'start = dayOfYmd(t.y - 1, t.m, t.d + 1); end = today;', 'start = dayOfYmd(t.y - 1, t.m, t.d); end = today;'],
  ['what\'s worked out counts in full once anything ships', 'shipped += v * e.x.shipped / e.x.qty;', 'shipped += v;'],
  ['open counts orders shipped complete', 'open: !cancelled && done == null,', 'open: !cancelled,'],
  ['units count a spares line', 'const ul = lines.some((x) => x.unitLine) ? lines.filter((x) => x.unitLine) : lines;', 'const ul = lines;'],
  ['the type\'s own unit doesn\'t come first', '.sort((a, b) => (a.unit === own ? 0 : 1) - (b.unit === own ? 0 : 1) || b.ordered - a.ordered', '.sort((a, b) => b.ordered - a.ordered'],
  ['an order not due waits as having no date', "else if (f.noDate) r.noDate++; else r.wait++;", "else r.noDate++;"],
  ['shipped complete on the first shipment', 'if (s && num(s.on) != null && (last == null || s.on > last)) last = s.on;', 'if (s && num(s.on) != null && last == null) last = s.on;'],
  ['the year on every month across years', "x.label = MON[x.m] + (years && (i === 0 || x.m === 0) ? ' ' + x.y : '');", "x.label = MON[x.m] + (years ? ' ' + x.y : '');"],
  ['a model\'s samples and roll goods together', "key = name + '|' + e.x.unit;", 'key = name;'],
  ['customers by name, case and all', "const key = f.customer.toLowerCase() || '(none)';", "const key = f.customer || '(none)';"],
  /* Ship Out Samples (November 18) */
  ['an order with no lines has no row, so the rows slip', 'for (let j = 0; j < Math.max(1, f.lines.length); j++, i++)', 'for (let j = 0; j < f.lines.length; j++, i++)'],
  ['a process record\'s numbers read as words', "kind: t && t.num ? 'num' : 'text', part: 'tech' };", "kind: 'text', part: 'tech' };"],
  ['the technical columns get no key of their own', "key: t ? t.key : 'col:' + slug(label)", "key: 'col:' + slug(label)"],
  ['a price told as part of the order', "'Unit price': ['unitPrice', 'money', 'money']", "'Unit price': ['unitPrice', 'money', 'order']"],
  ['other orders add no columns', 'arr(fs).concat(arr(opts.colsOf)).forEach((f) => {', 'arr(fs).forEach((f) => {'],
  ['blanks first', 'if (ab !== bb) return ab ? 1 : -1;', 'if (ab !== bb) return ab ? -1 : 1;'],
  ['blanks sorted with the rest', 'if (ab !== bb) return ab ? 1 : -1;', ''],
  ['descending keeps ties as they came', 'return ds[0] * (a.i - b.i);', 'return a.i - b.i;'],
  ['the second level never read', 'for (let j = 0; j < ls.length; j++) {', 'for (let j = 0; j < 1; j++) {'],
  ['every level the first one\'s way', 'if (c) return ds[j] * c;', 'if (c) return ds[0] * c;'],
  ['words by their codes', "const words = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });", "const words = (a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);"],
  ['numbers sorted as words', "if (kind !== 'num' && kind !== 'money') return words;", 'return words;'],
  ['words before numbers', 'xf !== yf ? (xf ? -1 : 1) : words(a, b);', 'xf !== yf ? (xf ? 1 : -1) : words(a, b);'],
  ['not a number is no blank', "typeof v === 'number' ? !isFinite(v) :", "typeof v === 'number' ? false :"],
  ['dates grouped by the day', "const t = String(v).trim(), m = kind === 'date' ? /^(\\d{4})-(\\d{2})/.exec(t) : null;", 'const t = String(v).trim(), m = null;'],
  ['words grouped with their capitals', 'return { k: t.toLowerCase(), label: t };', 'return { k: t, label: t };'],
  ['groups in the order first met', "return sortBy(out, (g) => g.k, kind === 'date' ? 'text' : kind, dir);", 'return out;'],
  ['groups one way only', "return sortBy(out, (g) => g.k, kind === 'date' ? 'text' : kind, dir);", "return sortBy(out, (g) => g.k, kind === 'date' ? 'text' : kind, 'asc');"],
  ['no date called blank', "label: kind === 'date' ? 'No date' : 'Blank' };", "label: 'Blank' };"],
  ['amounts grouped as written', "if (kind === 'money' && isFinite(Number(t))) return { k: t, label: money(Number(t)) };", ''],
  /* a cell changed in place (November 19) */
  ['a note cleared stays', 'if (t) m.notes = t; else delete m.notes;', 'm.notes = t;'],
  ['a count logged by today, finished or not', 'rec(o.made) && num(o.made.finishedOn) != null ? o.made.finishedOn : c.today', 'c.today'],
  ['a count in words taken', "if (t && !(n >= 0)) return { err: 'The number made must be a number.' };", ''],
  ['a process field of another type taken', "if (f.kinds.indexOf(kind) < 0) return { err: f.label + ' is for ' + kindsWords(f.kinds) + '.' };", ''],
  ['a process number in words taken', 'if (t && f.num && !(v != null && v === v)) return', 'if (false) return'],
  ['a size that isn\'t one clears the size', "if (t && !v) return { err: f.label + ' must be ' + sizesWords(sf) + '.' };", ''],
  ['a line with no type keeps no words', '} else if (f.free) { if (t) m.dimsText = t; else delete m.dimsText; }', '} else if (false) { m.dimsText = t; }'],
  ['an update emptied stays on the line', "if (Object.keys(m).some((k) => k !== 'at' && k !== 'by')) l.made = Object.assign(m, { at: c.now, by: c.who }); else delete l.made;", 'l.made = Object.assign(m, { at: c.now, by: c.who });'],
  ['the order\'s update not stamped', '    o.made = Object.assign({}, rec(o.made) ? o.made : {}, { at: c.now, by: c.who });\n    return { what: what };', '    return { what: what };'],
  ['the first shipment changed, not the last', 'const sh = lastShipOf(o)[lineId], t = String(text == null', 'const sh = arr(o && o.shipments).find((x) => arr(x.lines).some((y) => y.lineId === lineId)), t = String(text == null'],
  ['an exporter ref cleared kept empty', "else if (key === 'exporterRef') delete sh.exporterRef; else sh[key] = '';", "else sh[key] = '';"],
  /* rich notes (November 19) */
  ['a star isn’t a bullet', "const RICH_UL = /^ {0,3}([-*•])[ \\t]+(.*)$/", "const RICH_UL = /^ {0,3}([-])[ \\t]+(.*)$/"],
  ['1) isn’t a numbered item', "RICH_OL = /^ {0,3}(\\d{1,4})([.)])[ \\t]+(.*)$/", "RICH_OL = /^ {0,3}(\\d{1,4})([.])[ \\t]+(.*)$/"],
  ['an escaped star ends italic', "      if (s[j] === '\\\\') { j++; continue; }\n      if (!s.startsWith(m, j)) continue;", "      if (!s.startsWith(m, j)) continue;"],
  ['italic ends at a bold pair', "      if (m.length === 1 && s[j + 1] === m) { j++; continue; }                 // a pair: not one mark's end\n", ""],
  ['an underscore ends italic inside a word', "      if (m[0] === '_' && /[A-Za-z0-9]/.test(s[j + m.length] || '')) continue;   // inside a word (snake_case)\n", ""],
  ['an escaped star kept escaped', "      if (c === '\\\\' && '*_\\\\'.indexOf(s[k + 1] || '-') >= 0) { buf += s[k + 1]; k += 2; continue; }\n", ""],
  ['an underscore opens italic inside a word', "if ((c === '*' || c === '_') && !(c === '_' && /[A-Za-z0-9]/.test(s[k - 1] || ''))) {", "if (c === '*' || c === '_') {"],
  ['a mark opens before a space', "if (e > o && !/\\s/.test(s[o]) && !/\\s/.test(s[e - 1]) && !(m.length === 2 ? b : i)) {", "if (e > o && !/\\s/.test(s[e - 1]) && !(m.length === 2 ? b : i)) {"],
  ['a mark closes after a space', "if (e > o && !/\\s/.test(s[o]) && !/\\s/.test(s[e - 1]) && !(m.length === 2 ? b : i)) {", "if (e > o && !/\\s/.test(s[o]) && !(m.length === 2 ? b : i)) {"],
  ['italic inside italic', "if (e > o && !/\\s/.test(s[o]) && !/\\s/.test(s[e - 1]) && !(m.length === 2 ? b : i)) {", "if (e > o && !/\\s/.test(s[o]) && !/\\s/.test(s[e - 1])) {"],
  ['a blank line doesn’t end a paragraph', "      if (!type) { cur = null; return; }", "      if (!type) return;"],
  ['an empty item kept', "      if (!t.trim()) return;\n      if (!cur || cur.type !== type)", "      if (!cur || cur.type !== type)"],
  ['a numbered list from 1 whatever its first number', "cur = { type: type, start: o ? Number(o[1]) : null, rows: [] };", "cur = { type: type, start: o ? 1 : null, rows: [] };"],
  ['in one line, numbers dropped', "segs.push(bl.type === 'ol' ? bl.start + j + '. ' + t : t);", "segs.push(t);"],
  ['in one line, run together', "    return segs.join(' · ');", "    return segs.join(' ');"],
  ['a list isn’t a mark', "return richOf(text).some((bl) => bl.type !== 'p' || bl.rows.some(", "return richOf(text).some((bl) => bl.rows.some("],
  ['an empty pair never taken away', "      if (marked(a, a)) return { v: v.slice(0, a - n) + v.slice(a + n), a: a - n, b: a - n };\n", ""],
  ['bold read as italic', "return n === 2 ? pre >= 2 && post >= 2 : pre % 2 === 1 && post % 2 === 1; };", "return n === 2 ? pre >= 2 && post >= 2 : pre >= 1 && post >= 1; };"],
  ['marks round the spaces too', "      while (s < e && /\\s/.test(v[s])) s++;\n      while (e > s && /\\s/.test(v[e - 1])) e--;\n", ""],
  ['marks round a list’s mark', "      if (lm) s = e - lm[lm.length - 1].length;\n", ""],
  ['marks never taken off', "    if (pieces.length === 1 && marked(pieces[0][0], pieces[0][1])) {", "    if (false) {"],
  ['a list never taken off', "const off = lines.some((ln) => ln.trim()) && lines.every((ln) => !ln.trim() || re.test(ln));", "const off = false;"],
  ['a blank line between made an item', "(off ? strip(ln) : lines.length > 1 && !ln.trim() ? ln : (kind === 'ol'", "(off ? strip(ln) : (kind === 'ol'"],
  ['the caret lost in a list made', "    if (lines.length > 1 || a !== b) return { v: nv, a: s, b: s + block.length };", "    if (true) return { v: nv, a: s, b: s + block.length };"],
  ['an empty item goes on', "    if (!t.trim()) return { v: v.slice(0, s) + v.slice(e), a: s, b: s };\n", ""],
  ['Enter before an item’s words makes one', "    if (a - s < pre) return null;\n", ""],
  ['a numbered item doesn’t count on', "ln.slice(0, pre).replace(/\\d+/, String(Number(o[1]) + 1))", "ln.slice(0, pre)"],
  ['notes sorted by their marks', "    if (kind === 'rich') return (a, b) => words(richPlain(a), richPlain(b));\n", ""],
  ['notes grouped by their marks', "    if (kind === 'rich') { const w = richPlain(t); return { k: w.toLowerCase(), label: w }; }\n", ""],
  ['Production notes plain text', "'Production notes': ['techNotes', 'rich', 'tech']", "'Production notes': ['techNotes', 'text', 'tech']"]
];
MUTANTS.forEach(([name, from, to]) => {
  if (SRC.indexOf(from) < 0) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from kit/orders.js (update the mutant)'); return; }
  let M;
  try { M = load(SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});
console.log(PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;

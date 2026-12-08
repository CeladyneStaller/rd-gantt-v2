/* Product types by model (December 7), headless. A product has one type, or its type varies by model (product.kind
   'bymodel') and each model carries one (model.kind). ORD (kit/orders.js): a model's type (a one-type product's
   models have its type and can't override it), the types a product is ordered as, which of Add order's cards list
   it (a model with no type yet is on every card), a line's type (its own, its model's, its product's), the type a
   line in Add order or Change order is saved with (Any model takes the card's, a model sets it, a placed line keeps
   its type), and the import (a model's type, the site-acceptance rule by the line's type). RD (rdcore.js): a
   pulled key result over orders reads a line's type the same way. Then mutants of both.

     node test/ptype.js
*/
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'kit', 'orders.js'), 'utf8');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const load = (src) => new Function(src + '\n;return ORD;')();
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };
const ORD = load(SRC);
const RD = loadRD(RD_SRC);

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);

/* the catalog: HP membrane varies by model (HP6-12 a membrane, HP6-12 CCM a CCM, HP6-12 MEA an MEA, HP6-12 X with no
   type yet, listed last); Tera stack is a stack, and its model's own type (an MEA, kept from when it varied) is
   unused; Kit has no type; Bare varies by model and has no models; Skid varies by model, its 250 a system */
const P = {
  products: [
    { id: 'HP', name: 'HP membrane', kind: 'bymodel' },
    { id: 'TS', name: 'Tera stack', kind: 'stack' },
    { id: 'KIT', name: 'Kit' },
    { id: 'BARE', name: 'Bare', kind: 'bymodel' },
    { id: 'SK', name: 'Skid', kind: 'bymodel' }
  ],
  models: [
    { id: 'M-CCM', productId: 'HP', name: 'HP6-12 CCM', kind: 'ccm', order: 2 },
    { id: 'M-MEM', productId: 'HP', name: 'HP6-12', kind: 'membrane', order: 1 },
    { id: 'M-X', productId: 'HP', name: 'HP6-12 X' },
    { id: 'M-MEA', productId: 'HP', name: 'HP6-12 MEA', kind: 'mea', order: 3 },
    { id: 'M-TS', productId: 'TS', name: 'Tera 25-30-R5', kind: 'mea' },
    { id: 'M-KIT', productId: 'KIT', name: 'Kit A' },
    { id: 'M-SK', productId: 'SK', name: 'Skid 250', kind: 'system' },
    { id: 'M-SKC', productId: 'SK', name: 'Skid CCM', kind: 'ccm' },
    { id: 'M-TW1', productId: 'HP', name: 'Twin', kind: 'ccm', order: 9 },
    { id: 'M-TW2', productId: 'TS', name: 'Twin' }
  ]
};
/* the same catalog with no model lacking a type, and with two models of one type */
const noBare = () => { const p = clone(P); p.models = p.models.filter((m) => m.id !== 'M-X'); return p; };

function core(ORD) {
  /* ---- a model's type */
  eq('by model: HP membrane, Bare and Skid; not Tera stack, Kit or a product not there', ['HP', 'TS', 'KIT', 'BARE', 'SK', 'NONE', ''].map((id) => ORD.isByModel(P, id)), [true, false, false, true, true, false, false]);
  eq('a model’s type: its own under a product that varies by model; a one-type product’s model has its type, its own unused; none',
    ['M-MEM', 'M-CCM', 'M-MEA', 'M-X', 'M-TS', 'M-KIT', 'M-SK', 'M-TW2', 'NONE', ''].map((id) => ORD.modelKind(P, id)),
    ['membrane', 'ccm', 'mea', '', 'stack', '', 'system', 'stack', '', '']);
  eq('a product’s models in their order, blank last', ORD.modelsOf(P, 'HP').map((m) => m.id), ['M-MEM', 'M-CCM', 'M-MEA', 'M-TW1', 'M-X']);
  eq('the types a product is ordered as: its one, or its models’ in their order, each once', ['HP', 'TS', 'KIT', 'BARE', 'SK', 'NONE'].map((id) => ORD.productKinds(P, id)),
    [['membrane', 'ccm', 'mea'], ['stack'], [], [], ['system', 'ccm'], []]);
  eq('in words', ['HP', 'TS', 'KIT', 'BARE', 'SK'].map((id) => ORD.productTypeText(P, id)),
    ['Varies by model: Membrane, CCM and MEA', 'Stack', 'No type yet', 'Varies by model', 'Varies by model: System and CCM']);
  /* ---- Add order's cards: line 1 lists a product when one of its types is on the card, or it has one with no type yet */
  const on = (p, kinds) => ['HP', 'TS', 'KIT', 'BARE', 'SK'].filter((id) => ORD.offeredFor(p, id, kinds));
  eq('the CCM card: HP membrane and Skid (their CCM models), Kit (no type), Bare (no models yet)', on(P, ['ccm']), ['HP', 'KIT', 'BARE', 'SK']);
  eq('the Stack card: Tera stack, and HP membrane for its model with no type yet', on(P, ['stack']), ['HP', 'TS', 'KIT', 'BARE']);
  eq('without that model, HP membrane is on the cards of its models’ types only', [on(noBare(), ['stack']), on(noBare(), ['uccm', 'mea']), on(noBare(), ['membrane'])],
    [['TS', 'KIT', 'BARE'], ['HP', 'KIT', 'BARE'], ['HP', 'KIT', 'BARE']]);
  /* ---- the type a line takes from what it names */
  eq('named: its model’s, else its one-type product’s; none for a product that varies by model without a model',
    [['HP', ''], ['HP', 'M-CCM'], ['HP', 'M-X'], ['TS', ''], ['TS', 'M-TS'], ['KIT', 'M-KIT'], ['', '']].map((x) => ORD.namedKind(P, x[0], x[1])),
    ['', 'ccm', '', 'stack', 'stack', '', '']);
  eq('a line’s type: its own, else its model’s, else its product’s',
    [{ productId: 'HP', modelId: 'M-CCM', kind: 'mea' }, { productId: 'HP', modelId: 'M-CCM' }, { productId: 'HP', modelId: '' }, { productId: 'TS', modelId: 'M-TS' },
      { productId: 'KIT' }, { custom: true, kind: 'system' }, { productId: 'HP', modelId: 'M-MEM', kind: 'nonsense' }, null].map((l) => ORD.lineKind(P, l)),
    ['mea', 'ccm', '', 'stack', '', 'system', 'membrane', '']);
  const o = { lines: [{ productId: 'HP', modelId: '' }, { productId: 'HP', modelId: 'M-CCM' }, { productId: 'TS' }, { productId: 'HP', modelId: 'M-MEA', kind: 'ccm' }] };
  eq('an order’s type: its first line with one; its types, each once', [ORD.orderKind(P, o), ORD.orderKinds(P, o)], ['ccm', ['ccm', 'stack']]);
  /* ---- the type a draft line is saved with (Add order, Change order) */
  const dk = (l, card) => ORD.draftKind(P, l, card);
  eq('Any model takes the card’s type (decision 2); with no card, none', [dk({ productId: 'HP', modelId: '', kind: '' }, 'ccm'), dk({ productId: 'HP', modelId: '' }, '')], ['ccm', '']);
  eq('a model sets it, over the card', dk({ productId: 'HP', modelId: 'M-CCM', kind: '' }, 'membrane'), 'ccm');
  eq('a placed line keeps its type through Change order, its model’s changed or not', [dk({ productId: 'HP', modelId: 'M-CCM', kind: 'membrane' }, 'ccm'), dk({ productId: 'HP', modelId: '', kind: 'mea' }, 'ccm')], ['membrane', 'mea']);
  eq('a model with no type yet takes the card’s, like a product with no type', [dk({ productId: 'HP', modelId: 'M-X' }, 'stack'), dk({ productId: 'KIT', modelId: 'M-KIT' }, 'mea')], ['stack', 'mea']);
  eq('a one-type product’s type wins over a line’s own (decision 1)', [dk({ productId: 'TS', modelId: '', kind: 'ccm' }, 'mea'), dk({ productId: 'TS', modelId: 'M-TS', kind: 'mea' }, '')], ['stack', 'stack']);
  eq('a product with no type: the line’s own, else the card’s', [dk({ productId: 'KIT', kind: 'system' }, 'mea'), dk({ productId: 'KIT' }, 'mea')], ['system', 'mea']);
  eq('a custom item: its own, else the card’s; a product it names is no matter', [dk({ custom: true, kind: 'stack' }, 'mea'), dk({ custom: true, kind: '' }, 'mea'), dk({ custom: true, productId: 'TS' }, 'ccm'), dk(null, 'ccm')], ['stack', 'mea', 'ccm', '']);
  /* ---- the import: a model's type, the Type column for the rest, the site-acceptance rule by the line's type */
  const doc = ORD.blank(); doc.seq = 1043;
  const H = 'PO number,Customer,Order date,Product,Type,Quantity,Unit price';
  const txt = [H,
    'B-1,Basin Hydrogen,2026-03-02,HP6-12 CCM,,5,100',
    'B-2,Basin Hydrogen,2026-03-02,HP membrane,MEA,4,100',
    'B-3,Basin Hydrogen,2026-03-02,HP membrane,,4,100',
    'B-4,Basin Hydrogen,2026-03-02,Tera 25-30-R5,CCM,1,100',
    'B-5,Basin Hydrogen,2026-03-02,Skid 250,,1,100',
    'B-6,Basin Hydrogen,2026-03-02,Skid,CCM,1,100',
    'B-7,Basin Hydrogen,2026-03-02,Twin,Stack,1,100',
    'B-8,Basin Hydrogen,2026-03-02,Twin,CCM,1,100'].join('\n');
  const rs = ORD.csvParse(txt).rows;
  const plan = ORD.importPlan(rs, ORD.importMatch(rs[0]), { doc: doc, P: P, today: D('2026-11-16'), now: 5, who: 'corey@x.com', file: 'old.csv', close: true, takeOk: () => true, deliverOk: () => true });
  eq('imported lines: a model’s type; a product that varies by model, the row’s Type or none; a one-type product’s model, its product’s',
    plan.add.map((a) => a.po + ' ' + a.o.lines.map((l) => [l.productId, l.modelId, l.kind || '-', l.unit].join('/')).join(' ')),
    ['B-1 HP/M-CCM/ccm/pieces', 'B-2 HP//mea/pieces', 'B-3 HP//-/', 'B-4 TS/M-TS/stack/stacks', 'B-5 SK/M-SK/system/systems', 'B-6 SK//ccm/pieces', 'B-7 TS/M-TW2/stack/stacks', 'B-8 HP/M-TW1/ccm/pieces']);
  eq('their PO numbers’ type codes; the system model’s order goes on System with site acceptance, the skid’s CCM does not',
    plan.add.map((a) => a.label + ' ' + a.o.processId), ['BAS-CCM-1044 built-to-order', 'BAS-MEA-1045 built-to-order', 'PO-1046 built-to-order', 'BAS-STK-1047 built-to-order', 'BAS-SYS-1048 system', 'BAS-CCM-1049 built-to-order', 'BAS-STK-1050 built-to-order', 'BAS-CCM-1051 built-to-order']);
}
core(ORD);

/* ---- RD: a key result over orders, scoped to a type, reads each line's type as ORD does */
function rdChecks(RD) {
  const orders = {};
  const add = (id, lines) => { orders[id] = { id: id, no: Number(id.slice(2)), customer: 'Basin Hydrogen', receivedOn: D('2026-11-02'), lines: lines.map((l, i) => Object.assign({ id: 'l' + (i + 1), qty: 2, unitPrice: 10 }, l)), steps: [], shipments: [], payments: [] }; };
  add('o-1', [{ productId: 'HP', modelId: 'M-CCM' }]);                         // its model's type, not stored
  add('o-2', [{ productId: 'HP', modelId: 'M-CCM', kind: 'membrane' }]);      // placed as a membrane
  add('o-3', [{ productId: 'HP', modelId: '' }]);                               // no type
  add('o-4', [{ productId: 'TS', modelId: 'M-TS' }]);                           // a stack, its model's own type unused
  add('o-5', [{ productId: 'SK', modelId: 'M-SK' }, { productId: 'HP', modelId: 'M-MEA' }]);
  add('o-6', [{ productId: 'HP', modelId: 'M-X' }]);                            // a model with no type yet
  const src = { portfolio: P, docs: {}, today: D('2026-12-16'), todayIso: '2026-12-16', orders: { v: 1, seq: 3000, processes: {}, orders: orders } };
  const counted = (kind) => (RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: 'count',
    pull: { v: 1, each: 'order', measure: 'received', scope: { orders: 'all', product: '', quarter: '', type: kind }, follow: true, exclude: [] } }, src) || { items: [] }).items.filter((x) => x.counts).map((x) => x.id);
  const kinds = ORD.KINDS.map((k) => k[0]);
  eq('RD: the orders a type counts, as ORD has each order’s types', kinds.map((k) => k + ': ' + counted(k).join(' ')),
    kinds.map((k) => k + ': ' + Object.keys(orders).filter((id) => ORD.orderKinds(P, orders[id]).indexOf(k) >= 0).join(' ')));
  eq('RD: a model’s type when the line has none of its own; a line’s own over it; a one-type product’s model its product’s', [counted('ccm'), counted('membrane'), counted('stack'), counted('system'), counted('mea')],
    [['o-1'], ['o-2'], ['o-4'], ['o-5'], ['o-5']]);
  const km = { p: { TS: 'stack' }, m: { 'M-CCM': 'ccm' } };
  eq('RD: a line’s type from a map of products and models', [{ productId: 'HP', modelId: 'M-CCM' }, { productId: 'TS' }, { productId: 'HP', modelId: 'M-CCM', kind: 'mea' }, { productId: 'HP' }, null].map((l) => RD.ordLineKind(l, km)),
    ['ccm', 'stack', 'mea', '', '']);
  eq('RD: or, as before, a map of products alone', [{ productId: 'TS', modelId: 'M-CCM' }, { productId: 'HP', modelId: 'M-CCM' }, { productId: 'TS', kind: 'ccm' }].map((l) => RD.ordLineKind(l, { TS: 'stack' })),
    ['stack', '', 'ccm']);
}
rdChecks(RD);

/* ---- mutants: small deliberate breaks this file must catch */
const MUTANTS = [
  ['a one-type product’s model takes its own type', "return isByModel(P, m.productId) ? (isKind(m.kind) ? m.kind : '') : productKind(P, m.productId);", "return isKind(m.kind) ? m.kind : productKind(P, m.productId);"],
  ['a by-model product’s model reads its product’s type', "return isByModel(P, m.productId) ? (isKind(m.kind) ? m.kind : '') : productKind(P, m.productId);", 'return productKind(P, m.productId);'],
  ['every product varies by model', 'return !!p && p.kind === BY_MODEL;', 'return !!p;'],
  ['a line’s model ignored', "isKind(l.kind) ? l.kind : (l.modelId ? modelKind(P, l.modelId) : '') || productKind(P, l.productId);", 'isKind(l.kind) ? l.kind : productKind(P, l.productId);'],
  ['named: a model’s type ignored', "function namedKind(P, productId, modelId) { return (modelId ? modelKind(P, modelId) : '') || productKind(P, productId); }", 'function namedKind(P, productId, modelId) { return productKind(P, productId); }'],
  ['Change order takes the model’s type now', 'return (isByModel(P, l.productId) ? own || named : named || own) || d;', 'return (named || own) || d;'],
  ['a line’s own type wins over a one-type product', 'return (isByModel(P, l.productId) ? own || named : named || own) || d;', 'return (own || named) || d;'],
  ['a custom item ignores its own type', 'if (l.custom) return own || d;', 'if (l.custom) return d;'],
  ['a custom item reads the product it names', 'if (l.custom) return own || d;', ''],
  ['a model with no type yet is on no card', 'return !ms.length || ms.some((m) => !isKind(m.kind) || ks.indexOf(m.kind) >= 0);', 'return !ms.length || ms.some((m) => ks.indexOf(m.kind) >= 0);'],
  ['a product with no models is on no card', 'return !ms.length || ms.some((m) => !isKind(m.kind) || ks.indexOf(m.kind) >= 0);', 'return ms.some((m) => !isKind(m.kind) || ks.indexOf(m.kind) >= 0);'],
  ['a product with no type is on no card', 'if (!isByModel(P, productId)) { const k = productKind(P, productId); return !k || ks.indexOf(k) >= 0; }', 'if (!isByModel(P, productId)) { const k = productKind(P, productId); return ks.indexOf(k) >= 0; }'],
  ['models out of their order', '.sort((a, b) => o(a.m) - o(b.m) || a.i - b.i)', '.sort((a, b) => a.i - b.i)'],
  ['a type listed twice', 'modelsOf(P, productId).forEach((m) => { if (isKind(m.kind) && out.indexOf(m.kind) < 0) out.push(m.kind); });', 'modelsOf(P, productId).forEach((m) => { if (isKind(m.kind)) out.push(m.kind); });'],
  ['the types not named', "return 'Varies by model' + (ks.length ? ': ' + listWords(ks) : '');", "return 'Varies by model';"],
  ['import: a model’s type ignored', "const kind = (hit ? namedKind(P, l.productId, l.modelId) : '') || kk || '';", "const kind = (hit ? productKind(P, l.productId) : '') || kk || '';"],
  ['import: a model matched by its product’s type', 'if (ms.length) { const m = best(ms, (x) => modelKind(P, x.id));', 'if (ms.length) { const m = best(ms, (x) => productKind(P, x.productId));'],
  ['import: site acceptance by the product’s type', "pl && lineKind(P, pl) === 'system' && doc.processes.system", "pl && productKind(P, pl.productId) === 'system' && doc.processes.system"]
];
MUTANTS.forEach(([name, from, to]) => {
  if (SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from kit/orders.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = load(SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { core(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});
const RD_MUTANTS = [
  ['RD: a model’s type ignored', "var k = (l.modelId && mm ? mm[l.modelId] : '') || (l.productId && pm ? pm[l.productId] : '');", "var k = (l.productId && pm ? pm[l.productId] : '');"],
  ['RD: a map of products alone no longer read', 'var pm = km && ordRec(km.p) ? km.p : km,', 'var pm = km ? km.p : null,'],
  ['RD: { p, m } read as a map of products', 'var pm = km && ordRec(km.p) ? km.p : km,', 'var pm = km,'],
  ['RD: a one-type product’s model takes its own type', 'var k = byM[m.productId] ? m.kind : pk[m.productId];', 'var k = m.kind || pk[m.productId];'],
  ['RD: a by-model product’s models read as none', " else if (p.kind === 'bymodel') byM[p.id] = 1;", ''],
  ['RD: a line’s own type ignored', '    if (ordIsKind(l.kind)) return l.kind;\n    var pm = km', '    var pm = km']
];
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { rdChecks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exitCode = 1;

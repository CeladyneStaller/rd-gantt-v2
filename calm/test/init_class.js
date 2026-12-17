/* Products and models through the layers, where a passed-up slip comes from, and a project's pulled KPIs, in the engine
   (rdcore.js, December 17; claude/layers-across-apps.md, decided P-1 A, O-2 A, E-2 A), headless.
   An initiative with no product or model of its own takes the nearest one above it (RD.initClassOf), and
   RD.initClassFrom names the initiative it comes from; what is in it, an objective or a milestone, takes its initiative's
   through it (RD.effClass, effProduct, effModel), so a model's and a product's scores (RD.sliceScore) count the work under
   sub-initiatives too. An objective's own product or model is checked against its initiative's, own or inherited
   (RD.validateClassification). The cascade records, for an initiative whose projected end an initiative under it moved,
   which one and whether by its work or its planned end (initiativeEndFrom). A KPI pulled from a project reads the
   objectives of the project and of every project under it, leaving out one tentative or dropped by a record of its own
   with all under it. Hand-worked on a small world, with the engine memo off and on, then mutants of rdcore.js these
   checks must catch.

     node test/init_class.js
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
const TODAY = 1000;

/* ------------------------------------------------------------------------------------------- a small world
   Fuel Cell (FC): products PA (models MA1, MA2) and PB (model MB); Electrolyzer (EL): product PE (model ME).
     A (model MA1, to 1100)
       B (none, to 1080)
         C (none, to 1150; its objective to 1140)
           C2 (none, to 1170; its objective to 1160: its work moves C, B and A)
       D (its own product PB, to 1060)
     E (product PA)
       F (its own model MA2)
     G (none)
       H (none)
     L1 and L2 under each other (a loop: both sit under Fuel Cell); L2 has product PB
   Electrolyzer: X names A, of another division (it sits under Electrolyzer, with nothing to inherit);
     K (to 1100), J under K (no objectives, to 1200: its planned end counts)
   Objectives (FC unless named): OA in A, OB in B, OC in C, OC2 in C2, OD in D, OF in F, OH in H, OX in X (EL);
     own classes: OQ in B (MA1, the one it inherits), OY in B (PA: broader than MA1), OZ in C (PB: another product),
     OW in D (MB, PB's model), OV in F (PA: broader than MA2)
   Milestones: M1 in C; M2 in D, also in E. */
function world() {
  const ini = (id, div, end, extra) => Object.assign({ id: id, divisionId: div, name: id, plannedStart: 1000, plannedEnd: end }, extra || {});
  const ob = (id, init, end, extra) => Object.assign({ id: id, divisionId: id === 'OX' ? 'EL' : 'FC', initiativeId: init, quarter: '2026Q4', plannedStart: 1000, plannedEnd: end }, extra || {});
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'FC', name: 'Fuel Cell', unitId: 'U1', kind: 'rd', order: 1 }, { id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 2 }],
    products: [{ id: 'PA', divisionId: 'FC', name: 'PA' }, { id: 'PB', divisionId: 'FC', name: 'PB' }, { id: 'PE', divisionId: 'EL', name: 'PE' }],
    models: [{ id: 'MA1', productId: 'PA', name: 'MA1' }, { id: 'MA2', productId: 'PA', name: 'MA2' }, { id: 'MB', productId: 'PB', name: 'MB' }, { id: 'ME', productId: 'PE', name: 'ME' }],
    initiatives: [
      ini('A', 'FC', 1100, { modelId: 'MA1' }), ini('B', 'FC', 1080, { parentId: 'A' }), ini('C', 'FC', 1150, { parentId: 'B' }), ini('C2', 'FC', 1170, { parentId: 'C' }),
      ini('D', 'FC', 1060, { parentId: 'A', productId: 'PB' }), ini('E', 'FC', 1050, { productId: 'PA' }), ini('F', 'FC', 1050, { parentId: 'E', modelId: 'MA2' }),
      ini('G', 'FC', 1050), ini('H', 'FC', 1050, { parentId: 'G' }), ini('L1', 'FC', 1050, { parentId: 'L2' }), ini('L2', 'FC', 1050, { parentId: 'L1', productId: 'PB' }),
      ini('X', 'EL', 1050, { parentId: 'A' }), ini('K', 'EL', 1100), ini('J', 'EL', 1200, { parentId: 'K' })
    ],
    objectives: [
      ob('OA', 'A', 1090), ob('OB', 'B', 1070), ob('OC', 'C', 1140), ob('OC2', 'C2', 1160), ob('OD', 'D', 1040), ob('OF', 'F', 1040), ob('OH', 'H', 1040), ob('OX', 'X', 1040),
      ob('OQ', 'B', 1040, { modelId: 'MA1' }), ob('OY', 'B', 1040, { productId: 'PA' }), ob('OZ', 'C', 1040, { productId: 'PB' }),
      ob('OW', 'D', 1040, { modelId: 'MB' }), ob('OV', 'F', 1040, { productId: 'PA' })
    ],
    milestones: [
      { id: 'M1', initiativeId: 'C', name: 'M1', plannedDate: 1030, completedDate: null },
      { id: 'M2', initiativeId: 'D', alsoIn: ['E'], name: 'M2', plannedDate: 1030, completedDate: null }
    ]
  };
}
const SCORE = { OA: 80, OB: 40, OC: 60, OC2: 35, OD: 20, OF: 70, OH: 50, OQ: 90, OY: 30, OZ: 10, OW: 66, OV: 44 };
const kr = (o, i) => ({ id: 'K' + i, objectiveId: o, statement: o, trackingType: 'percentage', progress: SCORE[o] });
const DOCS = { FC: { keyResults: Object.keys(SCORE).map(kr) }, EL: { keyResults: [{ id: 'KX', objectiveId: 'OX', statement: 'OX', trackingType: 'percentage', progress: 75 }] } };

function checks(RD) {
  const P = world();
  const I = (id) => P.initiatives.find((x) => x.id === id), O = (id) => P.objectives.find((x) => x.id === id), M = (id) => P.milestones.find((x) => x.id === id);
  const cls = (c) => c.kind === 'model' ? 'model ' + c.modelId : c.kind === 'product' ? 'product ' + c.productId : c.kind;

  /* what each initiative is for, and where that comes from */
  const ids = ['A', 'B', 'C', 'C2', 'D', 'E', 'F', 'G', 'H', 'L1', 'L2', 'X', 'K', 'J'];
  eq('initClassOf: its own, else the nearest one above it', ids.map((id) => cls(RD.initClassOf(P, I(id)))),
    ['model MA1', 'model MA1', 'model MA1', 'model MA1', 'product PB', 'product PA', 'model MA2', 'agnostic', 'agnostic', 'agnostic', 'product PB', 'agnostic', 'agnostic', 'agnostic']);
  eq('initClassFrom: the initiative it comes from (none for nothing to inherit)', ids.map((id) => { const f = RD.initClassFrom(P, I(id)); return f ? f.id : null; }),
    ['A', 'A', 'A', 'A', 'D', 'E', 'F', null, null, null, 'L2', null, null, null]);

  /* effClass, effProduct, effModel through the layers */
  const objIds = ['OA', 'OB', 'OC', 'OC2', 'OD', 'OF', 'OH', 'OX', 'OQ', 'OY', 'OZ', 'OW', 'OV'];
  eq('an objective takes its initiative’s, through the layers; its own wins', objIds.map((id) => cls(RD.effClass(O(id), P))),
    ['model MA1', 'model MA1', 'model MA1', 'model MA1', 'product PB', 'model MA2', 'agnostic', 'agnostic', 'model MA1', 'product PA', 'product PB', 'model MB', 'product PA']);
  eq('effProduct', objIds.map((id) => RD.effProduct(O(id), P)), ['PA', 'PA', 'PA', 'PA', 'PB', 'PA', null, null, 'PA', 'PA', 'PB', 'PB', 'PA']);
  eq('effModel', objIds.map((id) => RD.effModel(O(id), P)), ['MA1', 'MA1', 'MA1', 'MA1', null, 'MA2', null, null, 'MA1', null, null, 'MB', null]);
  eq('an initiative under another takes the one above it', ['B', 'C', 'D', 'F', 'H', 'X'].map((id) => cls(RD.effClass(I(id), P))),
    ['model MA1', 'model MA1', 'product PB', 'model MA2', 'agnostic', 'agnostic']);
  eq('a top-level initiative: its own or nothing', ['A', 'E', 'G', 'K'].map((id) => cls(RD.effClass(I(id), P))), ['model MA1', 'product PA', 'agnostic', 'agnostic']);
  eq('a milestone takes its own initiative’s, through the layers', [RD.effProduct(M('M1'), P), RD.effModel(M('M1'), P), RD.effProduct(M('M2'), P)], ['PA', 'MA1', 'PB']);

  /* an objective's own product or model against its initiative's, own or inherited */
  const ok = (id) => RD.validateClassification(O(id), P).ok;
  eq('validateClassification against the inherited class', ['OB', 'OC', 'OQ', 'OY', 'OZ', 'OW', 'OV'].map(ok), [true, true, true, false, false, true, false]);
  eq('the same objectives directly under A read the same', ['OQ', 'OY', 'OZ'].map((id) => RD.validateClassification(Object.assign({}, O(id), { initiativeId: 'A' }), P).ok), [true, false, false]);

  /* a model's and a product's scores take in the work under sub-initiatives */
  const em = RD.withPortfolio(P, DOCS);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  eq('MA1: OA, OB, OC, OC2 and OQ', RD.sliceScore('model', 'MA1', P, em, null), mean([80, 40, 60, 35, 90]));
  eq('PA: MA1’s, OF, OY and OV', RD.sliceScore('product', 'PA', P, em, null), mean([80, 40, 60, 35, 70, 90, 30, 44]));
  eq('PB: OD, OZ and OW', RD.sliceScore('product', 'PB', P, em, null), mean([20, 10, 66]));
  eq('MB: OW', RD.sliceScore('model', 'MB', P, em, null), 66);

  /* where a passed-up slip comes from */
  const casc = RD.cascade(P, em, TODAY), from = casc.initiativeEndFrom || {};
  eq('C2’s work moves C, B and A, each named as C2’s work', [from.A, from.B, from.C], [{ id: 'C2', by: 'work' }, { id: 'C2', by: 'work' }, { id: 'C2', by: 'work' }]);
  eq('J’s planned end moves K, named as J’s planned end', from.K, { id: 'J', by: 'plan' });
  eq('only those four', Object.keys(from).sort(), ['A', 'B', 'C', 'K']);
  eq('their projected ends and slips', [casc.initiativeProjectedEnd.A, casc.longTermSlip.A, casc.initiativeProjectedEnd.C, casc.longTermSlip.C, casc.initiativeProjectedEnd.K, casc.longTermSlip.K],
    [1160, 60, 1160, 10, 1200, 100]);

  /* a KPI pulled from a project reads the project and every project under it */
  const src = (PP) => ({ portfolio: PP, docs: DOCS, today: TODAY, todayIso: RD.pullIsoOfDay(TODAY) });
  const pulled = (PP, proj) => {
    const k = { id: 'PK-' + proj, statistic: 'count', pull: { each: 'objective', measure: 'score', follow: true, exclude: [], scope: { div: 'all', quarter: '', proj: proj, owner: '', narrow: '' } } };
    const r = RD.pulledResult(k, src(PP), { fresh: true });
    return r ? r.items.map((x) => x.id).sort() : null;
  };
  eq('from A: A and every project under it', pulled(P, 'A'), ['OA', 'OB', 'OC', 'OC2', 'OD', 'OQ', 'OW', 'OY', 'OZ']);
  eq('from B: B, C and C2', pulled(P, 'B'), ['OB', 'OC', 'OC2', 'OQ', 'OY', 'OZ']);
  eq('from C2: its own', pulled(P, 'C2'), ['OC2']);
  const T = clone(P);
  T.commitState = [{ kind: 'initiative', itemId: 'B', status: 'tentative' }, { kind: 'objective', itemId: 'OW', status: 'dropped' }];
  eq('from A: B tentative on its own stays out, with C and C2; OW dropped stays out', pulled(T, 'A'), ['OA', 'OD']);
  eq('from B itself: its own objectives stay with it, C and C2 too', pulled(T, 'B'), ['OB', 'OC', 'OC2', 'OQ', 'OY', 'OZ']);
}

checks(loadRD(RD_SRC));
(function () { const RD = loadRD(RD_SRC); RD.cacheOn('c1'); checks(RD); RD.cacheOff(); })();   // the engine memo on

const RD_MUTANTS = [
  ['an objective takes its initiative’s own only', '    return init ? initClassOf(portfolio, init) : c;', '    return init ? ownClass(init) : c;'],
  ['an initiative under another inherits nothing', '    if (obj && obj.initiativeId == null && obj.parentId) return initClassOf(portfolio, obj);   // an initiative under another\n', '\n'],
  ['initClassOf does not walk up', "while (c.kind === 'agnostic' && up && n++ < 64) { up = initParentOf(portfolio, up); if (up) c = ownClass(up); }", 'if (false) {}'],
  ['initClassOf stops one level up', "while (c.kind === 'agnostic' && up && n++ < 64) { up = initParentOf(portfolio, up); if (up) c = ownClass(up); }", "if (c.kind === 'agnostic' && up) { up = initParentOf(portfolio, up); if (up) c = ownClass(up); }"],
  ['initClassFrom: always itself', "    while (up && ownClass(up).kind === 'agnostic' && n++ < 64) up = initParentOf(portfolio, up);\n    return up || null;", '    return init;'],
  ['validateClassification reads its initiative’s own class only', '    var io = initClassOf(portfolio, init);', '    var io = ownClass(init);'],
  ['where a slip comes from: not recorded', ' if (via) endFrom[I.id] = via; }', ' }'],
  ['where a slip comes from: always its work', "r[0] = I.plannedEnd; r[2] = I.id; r[3] = 'plan'; }", "r[0] = I.plannedEnd; r[2] = I.id; r[3] = 'work'; }"],
  ['where a slip comes from: the one directly under it', 'if (x[0] > r[0]) { r[0] = x[0]; r[2] = x[2]; r[3] = x[3]; }', 'if (x[0] > r[0]) { r[0] = x[0]; r[2] = kids[k].id; r[3] = x[3]; }'],
  ['a pulled KPI: the project’s own objectives only', "if (sc.proj && !(projBr || (projBr = initBranch(P, sc.proj, function (x) { return !ownOut(P, 'initiative', x.id); })))[o.initiativeId]) continue;", 'if (sc.proj && o.initiativeId !== sc.proj) continue;'],
  ['a pulled KPI: a tentative project under it counts', "(projBr = initBranch(P, sc.proj, function (x) { return !ownOut(P, 'initiative', x.id); }))", '(projBr = initBranch(P, sc.proj))']
];
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let Mx;
  try { Mx = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(Mx); Mx.cacheOn('m1'); checks(Mx); Mx.cacheOff(); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(FAIL ? PASS + ' passed, ' + FAIL + ' failed' : PASS + ' passed, 0 failed');
if (FAIL) process.exitCode = 1;

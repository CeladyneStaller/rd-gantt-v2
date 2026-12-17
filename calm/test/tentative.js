/* Tentative goals (rdcore.js), headless (December 4): which initiatives, milestones and objectives are tentative,
   committed or dropped (an objective by a record of its own too), and what the scores leave out. Then mutants of
   rdcore.js that these checks must catch.

     node test/tentative.js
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
const kinds = (RD, P, kind, ids) => ids.map((id) => { const c = RD.commitOf(P, kind, id); return [c.status, c.inherited, c.from, c.rec ? c.rec.id : null]; });

/* Two divisions in one unit. Electrolyzer: a committed initiative (two objectives scoring 50 and 70) and a grant
   application (an objective scoring 90, two milestones). Fuel Cell: one objective at 40, and a capacity plan as a
   tentative milestone on its committed initiative. */
function portfolio0() {
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 1 }, { id: 'FC', name: 'Fuel Cell', unitId: 'U1', kind: 'rd', order: 2 }],
    products: [{ id: 'PRD-1', divisionId: 'EL', name: 'Stack' }],
    models: [{ id: 'MDL-1', productId: 'PRD-1', name: 'S-1' }],
    initiatives: [
      { id: 'I1', divisionId: 'EL', name: 'Stack cost-down', modelId: 'MDL-1' },
      { id: 'I2', divisionId: 'EL', name: 'DOE demo', modelId: 'MDL-1' },
      { id: 'I3', divisionId: 'FC', name: 'Scale-up' }
    ],
    milestones: [
      { id: 'M1', initiativeId: 'I2', name: 'Kick-off' },
      { id: 'M2', initiativeId: 'I2', name: 'Factory acceptance' },
      { id: 'M3', initiativeId: 'I3', name: 'Two shifts' },
      { id: 'M4', initiativeId: 'I3', name: 'Pilot audit' }
    ],
    objectives: [
      { id: 'O1', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', order: 1 },
      { id: 'O2', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', order: 2 },
      { id: 'O3', divisionId: 'EL', initiativeId: 'I2', quarter: '2027Q2', order: 3 },
      { id: 'O4', divisionId: 'FC', initiativeId: 'I3', quarter: '2026Q4', order: 1 }
    ]
  };
}
const kr = (id, objectiveId, progress) => ({ id: id, objectiveId: objectiveId, trackingType: 'percentage', progress: progress });
function docs0() {
  return {
    EL: { keyResults: [kr('K1', 'O1', 50), kr('K2', 'O2', 70), kr('K3', 'O3', 90)], kpis: [], kpiUpdates: [], stageGates: [] },
    FC: { keyResults: [kr('K4', 'O4', 40)], kpis: [], kpiUpdates: [], stageGates: [] }
  };
}
const rec = (id, kind, itemId, status, extra) => Object.assign({ id: id, kind: kind, itemId: itemId, status: status, day: 2480 }, extra || {});

function checks(RD) {
  const D = docs0();
  /* nothing recorded: everything is committed, as before */
  const P0 = portfolio0();
  eq('no records: committed', kinds(RD, P0, 'initiative', ['I1', 'I2']).concat(kinds(RD, P0, 'milestone', ['M1'])).concat(kinds(RD, P0, 'objective', ['O3'])),
    [['committed', false, null, null], ['committed', false, null, null], ['committed', false, null, null], ['committed', false, null, null]]);
  eq('no records: the scores', [RD.rollupDivision('EL', P0, D), RD.rollupUnit('U1', P0, D), RD.rollupCompany(P0, D), RD.boundsOf('division', 'EL', P0)], [70, 62.5, (70 + 40) / 2, ['2026Q4', '2027Q2']]);
  eq('no records: isCommitted', [RD.isCommitted(P0, 'initiative', 'I2'), RD.isCommitted(P0, 'objective', 'O3')], [true, true]);
  eq('no records: the model and the product', [RD.sliceScore('model', 'MDL-1', P0, D), RD.sliceScore('product', 'PRD-1', P0, D), RD.sliceScore('model', 'MDL-1', P0, D, '2027Q2')], [70, 70, 90]);

  /* the grant application is tentative, and the capacity plan on a committed initiative */
  const P = portfolio0();
  P.commitState = [
    rec('CMT-1', 'initiative', 'I2', 'tentative', { basis: 'grant', decideBy: 2580, decides: 'DOE selection notice' }),
    rec('CMT-2', 'milestone', 'M3', 'tentative', { basis: 'capacity' })
  ];
  eq('the initiative: tentative, its own record', kinds(RD, P, 'initiative', ['I2', 'I1', 'I3']),
    [['tentative', false, null, 'CMT-1'], ['committed', false, null, null], ['committed', false, null, null]]);
  eq('its milestones and objective: tentative with it', kinds(RD, P, 'milestone', ['M1', 'M2']).concat(kinds(RD, P, 'objective', ['O3', 'O1'])),
    [['tentative', true, 'I2', 'CMT-1'], ['tentative', true, 'I2', 'CMT-1'], ['tentative', true, 'I2', 'CMT-1'], ['committed', false, null, null]]);
  eq('a tentative milestone of its own, on a committed initiative', kinds(RD, P, 'milestone', ['M3', 'M4']), [['tentative', false, null, 'CMT-2'], ['committed', false, null, null]]);
  eq('the record itself', RD.commitRecord(P, 'initiative', 'I2').decides, 'DOE selection notice');
  eq('a record names its kind: a milestone record never matches an initiative', [RD.commitRecord(P, 'initiative', 'M3'), RD.commitRecord(P, 'milestone', 'I2')], [null, null]);

  /* the scores: the tentative objective (90) stays out of the division, the unit, the company and the quarters */
  eq('Electrolyzer without the grant objective', RD.rollupDivision('EL', P, D), 60);
  eq('the unit, a flat mean of its committed objectives', RD.rollupUnit('U1', P, D), (50 + 70 + 40) / 3);
  eq('the company, the mean of the divisions', RD.rollupCompany(P, D), (60 + 40) / 2);
  eq('quarters: a quarter with only tentative work is gone', [RD.boundsOf('division', 'EL', P), RD.score('division', 'EL', P, D, '2027Q2')], [['2026Q4'], null]);
  eq('the company scope (a flat mean, as the Hub may ask for it) and its quarters', [RD.score('company', null, P, D), RD.boundsOf('company', null, P), RD.score('company', null, P0, D)], [(50 + 70 + 40) / 3, ['2026Q4'], (50 + 70 + 90 + 40) / 4]);
  eq('the model and the product leave it out too', [RD.sliceScore('model', 'MDL-1', P, D), RD.sliceScore('product', 'PRD-1', P, D), RD.sliceScore('model', 'MDL-1', P, D, '2027Q2')], [60, 60, null]);
  eq('the initiative and the objective keep their own scores', [RD.rollupInitiative('I2', P, D), RD.rollupObjective('O3', P, D), RD.objectiveScore('O3', D)], [90, 90, 90]);
  eq('isCommitted', [RD.isCommitted(P, 'initiative', 'I2'), RD.isCommitted(P, 'objective', 'O3'), RD.isCommitted(P, 'milestone', 'M3'), RD.isCommitted(P, 'objective', 'O4')], [false, false, false, true]);

  /* the last record wins: committed, then made tentative again */
  const P2 = clone(P);
  P2.commitState.push(rec('CMT-3', 'initiative', 'I2', 'committed', { note: 'Award notice received' }));
  eq('committed: the grant counts', [RD.commitOf(P2, 'initiative', 'I2').status, RD.commitOf(P2, 'objective', 'O3').status, RD.rollupDivision('EL', P2, D)], ['committed', 'committed', 70]);
  eq('the committed record is the item’s', RD.commitOf(P2, 'initiative', 'I2').rec.id, 'CMT-3');
  P2.commitState.push(rec('CMT-4', 'initiative', 'I1', 'tentative', { note: 'Budget moved to January' }));
  eq('a committed initiative made tentative leaves the scores', [RD.rollupDivision('EL', P2, D), RD.rollupCompany(P2, D)], [90, (90 + 40) / 2]);

  /* dropped: the initiative and everything under it; a milestone's own dropped record outranks a tentative initiative */
  const P3 = clone(P);
  P3.commitState.push(rec('CMT-5', 'milestone', 'M2', 'dropped'));
  eq('a dropped milestone stays dropped under a tentative initiative', kinds(RD, P3, 'milestone', ['M1', 'M2']), [['tentative', true, 'I2', 'CMT-1'], ['dropped', false, null, 'CMT-5']]);
  P3.commitState.push(rec('CMT-6', 'initiative', 'I2', 'dropped', { note: 'Not selected' }));
  eq('a dropped initiative drops what is under it', kinds(RD, P3, 'milestone', ['M1', 'M2']).concat(kinds(RD, P3, 'objective', ['O3'])),
    [['dropped', true, 'I2', 'CMT-6'], ['dropped', true, 'I2', 'CMT-6'], ['dropped', true, 'I2', 'CMT-6']]);
  eq('dropped work stays out of the scores', [RD.rollupDivision('EL', P3, D), RD.isCommitted(P3, 'objective', 'O3')], [60, false]);
  const P4 = clone(P);
  P4.commitState.push(rec('CMT-7', 'initiative', 'I3', 'dropped'));
  eq('a tentative milestone under a dropped initiative is dropped with it', kinds(RD, P4, 'milestone', ['M3']), [['dropped', true, 'I3', 'CMT-7']]);

  /* records the engine doesn't know never change anything; an objective's own record does */
  const P5 = portfolio0();
  P5.commitState = [rec('X1', 'objective', 'O1', 'tentative'), rec('X2', 'initiative', 'I1', 'paused'), null, rec('X3', 'initiative', 'NOPE', 'tentative')];
  eq('an objective can be tentative on its own; unknown statuses read as committed', kinds(RD, P5, 'objective', ['O1']).concat(kinds(RD, P5, 'initiative', ['I1'])),
    [['tentative', false, null, 'X1'], ['committed', false, null, 'X2']]);
  eq('so only that objective leaves the scores', [RD.rollupDivision('EL', P5, D), RD.rollupCompany(P5, D)], [80, (80 + 40) / 2]);
  const P6 = portfolio0();
  P6.objectives.push({ id: 'O9', divisionId: 'EL', initiativeId: null, quarter: '2026Q4', order: 9 });
  P6.commitState = [rec('CMT-1', 'initiative', 'I2', 'tentative')];
  eq('an objective in no initiative is committed', kinds(RD, P6, 'objective', ['O9']), [['committed', false, null, null]]);

  /* objectives with a decision of their own (December 4) */
  const P7 = portfolio0();
  P7.commitState = [rec('CMT-O2-1', 'objective', 'O2', 'tentative', { basis: 'customer', decideBy: 2500 })];
  eq('on a committed initiative: tentative on its own', kinds(RD, P7, 'objective', ['O2', 'O1']), [['tentative', false, null, 'CMT-O2-1'], ['committed', false, null, null]]);
  eq('out of its division, its initiative, its model; its own score stays', [RD.rollupDivision('EL', P7, D), RD.rollupInitiative('I1', P7, D), RD.sliceScore('model', 'MDL-1', P7, D), RD.objectiveScore('O2', D)], [70, 50, 70, 70]);
  eq('ownOut', [RD.ownOut(P7, 'objective', 'O2'), RD.ownOut(P7, 'objective', 'O1'), RD.ownOut(P7, 'initiative', 'I1')], [true, false, false]);
  const P8 = clone(P7);
  P8.commitState.push(rec('CMT-O2-2', 'objective', 'O2', 'committed'));
  eq('committed again: back in its initiative and its division', [RD.ownOut(P8, 'objective', 'O2'), RD.rollupInitiative('I1', P8, D), RD.rollupDivision('EL', P8, D)], [false, 60, 70]);
  const P9 = clone(P);
  P9.commitState.push(rec('CMT-O3-1', 'objective', 'O3', 'tentative', { basis: 'customer' }));
  eq('under a tentative initiative: its initiative decides first', kinds(RD, P9, 'objective', ['O3']), [['tentative', true, 'I2', 'CMT-1']]);
  eq('a decision of its own leaves even a tentative initiative\'s score', RD.rollupInitiative('I2', P9, D), null);
  P9.commitState.push(rec('CMT-I2-9', 'initiative', 'I2', 'committed'));
  eq('the initiative committed, the objective stays tentative on its own', [kinds(RD, P9, 'objective', ['O3'])[0], RD.rollupDivision('EL', P9, D)], [['tentative', false, null, 'CMT-O3-1'], 60]);
  const P10 = clone(P);
  P10.commitState.push(rec('CMT-O3-1', 'objective', 'O3', 'dropped'));
  eq('dropped on its own under a tentative initiative: stays dropped', kinds(RD, P10, 'objective', ['O3']), [['dropped', false, null, 'CMT-O3-1']]);

  /* pulled KPIs: every division's objectives leave tentative work out, unless the KPI pulls that project */
  const src = { portfolio: P, docs: D, today: 2480, todayIso: '2026-10-13' };
  const avg = (scope) => RD.pulledResult({ id: 'KP-' + JSON.stringify(scope), statistic: 'average', pull: { v: 1, each: 'objective', measure: 'score', scope: scope } }, src, { fresh: true });
  const all = avg({ div: 'all', quarter: '' });
  eq('pulled: every division, committed objectives only', [all.value, all.n, (all.items || []).map((x) => x.id)], [(50 + 70 + 40) / 3, 3, ['O1', 'O2', 'O4']]);
  const proj = avg({ div: 'all', quarter: '', proj: 'I2' });
  eq('pulled: the tentative project by name', [proj.value, proj.n], [90, 1]);
  const src7 = { portfolio: P7, docs: D, today: 2480, todayIso: '2026-10-13' };
  const proj7 = RD.pulledResult({ id: 'KP7', statistic: 'average', pull: { v: 1, each: 'objective', measure: 'score', scope: { div: 'all', quarter: '', proj: 'I1' } } }, src7, { fresh: true });
  eq('pulled: a committed project leaves out its objective with a decision of its own', [proj7.value, proj7.n], [50, 1]);
  const src0 = { portfolio: portfolio0(), docs: D, today: 2480, todayIso: '2026-10-13' };
  eq('pulled: nothing recorded, every objective', RD.pulledResult({ id: 'KP0', statistic: 'average', pull: { v: 1, each: 'objective', measure: 'score', scope: { div: 'all', quarter: '' } } }, src0, { fresh: true }).n, 4);
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['the last record does not win', 'if (r && r.kind === kind && r.itemId === itemId) hit = r; }', 'if (r && r.kind === kind && r.itemId === itemId && !hit) hit = r; }'],
  ['records match any kind', 'if (r && r.kind === kind && r.itemId === itemId) hit = r; }', 'if (r && r.itemId === itemId) hit = r; }'],
  ['objectives ignore records of their own', 'var own = commitRecord(portfolio, kind, itemId);', "var own = kind === 'objective' ? null : commitRecord(portfolio, kind, itemId);"],
  ['any record of its own reads as out', "return !!r && (r.status === 'tentative' || r.status === 'dropped');", 'return !!r;'],
  ['any status counts as not committed', "var st = own && (own.status === 'tentative' || own.status === 'dropped') ? own.status : 'committed';", "var st = own ? own.status : 'committed';"],
  ['nothing inherits', "    } else {\n      var list", "    } else if (false) {\n      var list"],   // December 16: initiatives inherit too (layered initiatives), in the branch above
  ['milestones inherit from the wrong list', "(kind === 'milestone' ? portfolio.milestones : portfolio.objectives)", '(portfolio.objectives)'],
  ['a dropped initiative does not drop what is under it', "if (p.status === 'dropped' || (p.status === 'tentative' && st !== 'dropped'))", "if (p.status === 'tentative' && st !== 'dropped')"],
  ['a tentative initiative does not carry its work', "if (p.status === 'dropped' || (p.status === 'tentative' && st !== 'dropped'))", "if (p.status === 'dropped')"],
  ['a dropped milestone is made tentative by its initiative', "(p.status === 'tentative' && st !== 'dropped')", "(p.status === 'tentative')"],
  ['inheritance not marked', "return { status: p.status, rec: p.rec, inherited: true, from: parent };", "return { status: p.status, rec: p.rec, inherited: false, from: parent };"],
  ['divisions count tentative work', "case 'division':   return objs.filter(function (o) { return o.divisionId === entityId && real(o); });", "case 'division':   return objs.filter(function (o) { return o.divisionId === entityId; });"],
  ['units count tentative work', "return unitIdOfDivision(o.divisionId, portfolio) === entityId && real(o); });", "return unitIdOfDivision(o.divisionId, portfolio) === entityId; });"],
  ['the company counts tentative work', "case 'company':    return objs.filter(real);", "case 'company':    return objs.slice();"],
  ['initiatives count objectives with a decision of their own', "return !!br[o.initiativeId] && !ownOut(portfolio, 'objective', o.id); });", 'return !!br[o.initiativeId]; });'],
  ['initiatives leave out the objectives that follow them', "return !!br[o.initiativeId] && !ownOut(portfolio, 'objective', o.id); });", 'return !!br[o.initiativeId] && real(o); });'],
  ['products and models count tentative work', "      return isCommitted(portfolio, 'objective', o.id);   // a product's", "      return true;   // a product's"],
  ['pulled KPIs count tentative work', "if (sc.proj ? ownOut(P, 'objective', o.id) : !isCommitted(P, 'objective', o.id)) continue;", "if (sc.proj ? ownOut(P, 'objective', o.id) : false) continue;"],
  ['pulled KPIs leave a named tentative project out', "if (sc.proj ? ownOut(P, 'objective', o.id) : !isCommitted(P, 'objective', o.id)) continue;", "if (!isCommitted(P, 'objective', o.id)) continue;"],
  ['a project\'s pull counts objectives with a decision of their own', "if (sc.proj ? ownOut(P, 'objective', o.id) : !isCommitted(P, 'objective', o.id)) continue;", "if (sc.proj ? false : !isCommitted(P, 'objective', o.id)) continue;"]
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

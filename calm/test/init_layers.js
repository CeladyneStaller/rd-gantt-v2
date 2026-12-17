/* Layered initiatives and shared milestones in the engine (rdcore.js, December 16; claude/gantt-marks-shared-milestones.md,
   decided I-1 A to I-3 A and S-1 A to S-4 A), headless.
   An initiative can sit under another initiative of its own division (initiative.parentId): RD.initParentOf reads it and
   ignores one that names itself, no initiative, an initiative of another division, or one on a loop (every initiative on
   a loop sits under its division). The one above takes in the initiatives under it, at any depth, as the Gantt draws
   their bars (I-2 A): one with objectives under it and no KPIs of its own ends with its work, however far its planned
   end runs; one with KPIs of its own, or no objectives under it, keeps its planned end too. It takes in their
   objectives in its objective score (I-3 A), leaving out one tentative or dropped by a record of its
   own with all under it; an initiative under a tentative or dropped one is so with it. A milestone can be in more than
   one initiative (milestone.alsoIn, any division): RD.msInitIds lists them, its own first; it counts in each one's
   projected end (S-2 A). Hand-worked on a small world, with the engine memo off and on, then the sample, then mutants of
   rdcore.js these checks must catch.

     node test/init_layers.js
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
   Electrolyzer (EL):  A (to 1100)
                         B under A (to 1080)
                           C under B (to 1150; its work to 1140): runs past both
                       S under itself; T under an initiative that doesn't exist; L1 and L2 under each other (a loop);
                       Q under L1; D (to 1050)
   Fuel Cell (FC):     X names A, of another division: it sits directly under Fuel Cell
   Objectives: OA in A (to 1090, scores 80), OB in B (to 1070, 40), OC in C (to 1140, 60), OD in D (to 1040, 20).
   Milestones: M1 in A (1060); MS made in D, also in A and X (1120), its alsoIn naming D again, a blank and a number. */
function world() {
  const ini = (id, div, end, extra) => Object.assign({ id: id, divisionId: div, name: id, plannedStart: 1000, plannedEnd: end }, extra || {});
  const ob = (id, init, end) => ({ id: id, divisionId: 'EL', initiativeId: init, quarter: '2026Q4', plannedStart: 1000, plannedEnd: end });
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 1 }, { id: 'FC', name: 'Fuel Cell', unitId: 'U1', kind: 'rd', order: 2 }],
    initiatives: [
      ini('A', 'EL', 1100), ini('B', 'EL', 1080, { parentId: 'A' }), ini('C', 'EL', 1150, { parentId: 'B' }), ini('X', 'FC', 1100, { parentId: 'A' }),
      ini('S', 'EL', 1010, { parentId: 'S' }), ini('T', 'EL', 1010, { parentId: 'NOPE' }), ini('L1', 'EL', 1010, { parentId: 'L2' }), ini('L2', 'EL', 1010, { parentId: 'L1' }),
      ini('Q', 'EL', 1030, { parentId: 'L1' }), ini('D', 'EL', 1050)
    ],
    milestones: [
      { id: 'M1', initiativeId: 'A', name: 'M1', plannedDate: 1060, completedDate: null },
      { id: 'MS', initiativeId: 'D', alsoIn: ['A', 'X', 'D', '', null, 5], name: 'MS', plannedDate: 1120, completedDate: null }
    ],
    objectives: [ob('OA', 'A', 1090), ob('OB', 'B', 1070), ob('OC', 'C', 1140), ob('OD', 'D', 1040)]
  };
}
const DOCS = { EL: { keyResults: [['OA', 80], ['OB', 40], ['OC', 60], ['OD', 20]].map((x, i) => ({ id: 'K' + i, objectiveId: x[0], statement: x[0], trackingType: 'percentage', progress: x[1] })) } };

function checks(RD) {
  const P = world();
  const par = (id) => { const r = RD.initParentOf(P, P.initiatives.find((x) => x.id === id)); return r ? r.id : null; };
  const ids = P.initiatives.map((x) => x.id);
  eq('the initiative each sits under', ids.map(par), [null, 'A', 'B', null, null, null, null, null, 'L1', null]);
  eq('levels', ids.map((id) => RD.initLevel(P, id)), [1, 2, 3, 1, 1, 1, 1, 1, 2, 1]);
  eq('above C, nearest first', RD.initAncestors(P, 'C'), ['B', 'A']);
  eq('an unknown initiative: level 0, nothing above', [RD.initLevel(P, 'NOPE'), RD.initAncestors(P, 'NOPE')], [0, []]);
  eq('directly under A; under L1', [RD.initChildren(P, 'A').map((x) => x.id), RD.initChildren(P, 'L1').map((x) => x.id), RD.initChildren(P, 'C').length], [['B'], ['Q'], 0]);
  eq('A and all under it', Object.keys(RD.initBranch(P, 'A')).sort(), ['A', 'B', 'C']);
  eq('B left out, with C', Object.keys(RD.initBranch(P, 'A', (x) => x.id !== 'B')), ['A']);
  eq('C left out', Object.keys(RD.initBranch(P, 'A', (x) => x.id !== 'C')).sort(), ['A', 'B']);
  eq('no branch for nothing', RD.initBranch(P, ''), {});
  eq('would loop', [RD.initWouldLoop(P, 'A', 'C'), RD.initWouldLoop(P, 'C', 'A'), RD.initWouldLoop(P, 'A', 'A'), RD.initWouldLoop(P, 'A', ''), RD.initWouldLoop(P, 'Q', 'L2')], [true, false, true, false, false]);
  /* a record not in the plan (an editor's draft of B under C) is read as it is: a loop, so under its division */
  eq('a draft of B under C', RD.initParentOf(P, Object.assign({}, P.initiatives[1], { parentId: 'C' })), null);
  eq('a draft of D under B', (RD.initParentOf(P, Object.assign({}, P.initiatives[9], { parentId: 'B' })) || {}).id, 'B');
  const MS = P.milestones[1];
  eq('a milestone’s initiatives, its own first, each once', [RD.msInitIds(MS), RD.msInitIds(P.milestones[0]), RD.msInitIds(null), RD.msInitIds({ alsoIn: ['A'] })], [['D', 'A', 'X'], ['A'], [], ['A']]);
  eq('in', [RD.msInInit(MS, 'X'), RD.msInInit(MS, 'D'), RD.msInInit(MS, 'B'), RD.msInInit(null, 'A'), RD.msInInit(MS, '')], [true, true, false, false, false]);

  /* the cascade (I-2 A, S-2 A) */
  const c = RD.cascade(P, {}, TODAY), pe = c.initiativeProjectedEnd, sl = c.longTermSlip;
  eq('C ends as planned', [pe.C, sl.C], [1150, 0]);
  eq('B takes in C’s work, not its planned end', [pe.B, sl.B], [1140, 60]);
  eq('A takes in B and C', [pe.A, sl.A], [1140, 40]);
  eq('D takes in its milestone in A and X too', [pe.D, sl.D], [1120, 70]);
  eq('X, in Fuel Cell: the milestone, not A', [pe.X, sl.X], [1120, 20]);
  eq('L1 takes in Q; L2, on the loop, nothing', [pe.L1, pe.L2, pe.Q], [1030, 1010, 1030]);
  eq('S and T as planned', [pe.S, pe.T], [1010, 1010]);
  /* without the initiatives under them, as their own work says */
  const P2 = world();
  P2.initiatives.forEach((x) => { delete x.parentId; });
  const c2 = RD.cascade(P2, {}, TODAY);
  eq('without layers', ['A', 'B', 'C', 'L1'].map((id) => c2.initiativeProjectedEnd[id]), [1120, 1080, 1150, 1010]);
  /* a plan the cascade is given without C (a page leaves it out): B and A as their own work says */
  const P3 = world();
  P3.initiatives = P3.initiatives.filter((x) => x.id !== 'C');
  P3.objectives = P3.objectives.filter((o) => o.id !== 'OC');
  const c3 = RD.cascade(P3, {}, TODAY);
  eq('C left out', [c3.initiativeProjectedEnd.B, c3.initiativeProjectedEnd.A], [1080, 1120]);
  /* a milestone in no other initiative counts in its own only */
  const P4 = world();
  delete P4.milestones[1].alsoIn;
  const c4 = RD.cascade(P4, {}, TODAY);
  eq('MS in D only', [c4.initiativeProjectedEnd.D, c4.initiativeProjectedEnd.X, c4.initiativeProjectedEnd.A], [1120, 1100, 1140]);
  /* C with a KPI of its own: its own dates stand, so its planned end counts above it */
  const P5 = world();
  P5.kpis = [{ id: 'KC', hostType: 'initiative', hostId: 'C' }, { id: 'KO', hostType: 'objective', hostId: 'B' }];
  const c5 = RD.cascade(P5, {}, TODAY);
  eq('C with a KPI of its own', [c5.initiativeProjectedEnd.B, c5.initiativeProjectedEnd.A, c5.longTermSlip.A], [1150, 1150, 50]);
  /* one with no objectives of its own, under D: E (to 1200) holds F (to 1050, its objective to 1045); G (to 1180) holds
     nothing, a milestone only (1110) */
  const P6 = world();
  P6.initiatives.push({ id: 'E', divisionId: 'EL', name: 'E', plannedStart: 1000, plannedEnd: 1200, parentId: 'D' }, { id: 'F', divisionId: 'EL', name: 'F', plannedStart: 1000, plannedEnd: 1050, parentId: 'E' },
    { id: 'G', divisionId: 'EL', name: 'G', plannedStart: 1000, plannedEnd: 1180, parentId: 'Q' });
  P6.objectives.push({ id: 'OF', divisionId: 'EL', initiativeId: 'F', quarter: '2026Q4', plannedStart: 1000, plannedEnd: 1045 });
  P6.milestones.push({ id: 'MG', initiativeId: 'G', name: 'MG', plannedDate: 1110, completedDate: null });
  const c6 = RD.cascade(P6, {}, TODAY);
  eq('E ends with the work under it; D is not moved by E’s planned end', [c6.initiativeProjectedEnd.E, c6.longTermSlip.E, c6.initiativeProjectedEnd.D], [1200, 0, 1120]);
  eq('G, no objectives: its planned end counts, through Q, in L1', [c6.initiativeProjectedEnd.Q, c6.initiativeProjectedEnd.L1, c6.longTermSlip.L1], [1180, 1180, 170]);

  /* the objective score (I-3 A); the target score stays its own */
  const em = RD.withPortfolio(P, DOCS);
  const sc = (id, PP) => RD.rollupInitiative(id, PP || P, RD.withPortfolio(PP || P, DOCS));
  eq('objective scores', ['OA', 'OB', 'OC', 'OD'].map((id) => RD.objectiveScore(id, em)), [80, 40, 60, 20]);
  eq('A: its objectives and those under it; B: its and C’s; C: its own', [sc('A'), sc('B'), sc('C')], [60, 50, 60]);
  const tent = (kind, id, status) => ({ kind: kind, itemId: id, status: status || 'tentative', day: 990 });
  const PB = world(); PB.commitState = [tent('initiative', 'B')];
  eq('B tentative by its own record: out of A’s, with C', [sc('A', PB), sc('B', PB)], [80, 50]);
  const PC = world(); PC.commitState = [tent('objective', 'OC')];
  eq('OC tentative by its own record: out of A’s and B’s', [sc('A', PC), sc('B', PC)], [60, 40]);
  const PA = world(); PA.commitState = [tent('initiative', 'A')];
  eq('A tentative: its own score still counts all under it', sc('A', PA), 60);
  eq('an initiative’s KPIs aren’t its objectives: A’s target score has no reading', RD.initiativeScoreParts('A', P, em, TODAY).target, null);

  /* tentative and dropped, with the initiative above */
  const st = (PP, kind, id) => { const x = RD.commitOf(PP, kind, id); return [x.status, x.inherited, x.from]; };
  eq('under a tentative A', ['B', 'C'].map((id) => st(PA, 'initiative', id)), [['tentative', true, 'A'], ['tentative', true, 'B']]);
  eq('their objectives and milestones too', [st(PA, 'objective', 'OB'), st(PA, 'objective', 'OC'), st(PA, 'milestone', 'M1')], [['tentative', true, 'B'], ['tentative', true, 'C'], ['tentative', true, 'A']]);
  eq('X, of another division, isn’t', st(PA, 'initiative', 'X'), ['committed', false, null]);
  eq('not counted', [RD.isCommitted(PA, 'initiative', 'C'), RD.isCommitted(PA, 'objective', 'OC'), RD.isCommitted(PA, 'objective', 'OD')], [false, false, true]);
  const PD = world(); PD.commitState = [tent('initiative', 'A', 'dropped'), tent('initiative', 'B')];
  eq('dropped above wins', [st(PD, 'initiative', 'B')[0], st(PD, 'initiative', 'C')[0]], ['dropped', 'dropped']);
  const PE = world(); PE.commitState = [tent('initiative', 'A'), tent('initiative', 'B', 'dropped')];
  eq('dropped by its own record under a tentative one', [st(PE, 'initiative', 'B'), st(PE, 'initiative', 'C')], [['dropped', false, null], ['dropped', true, 'B']]);
  eq('a loop inherits nothing', st(Object.assign(world(), { commitState: [tent('initiative', 'L1')] }), 'initiative', 'L2'), ['committed', false, null]);
}
checks(loadRD(RD_SRC));
/* the same with the engine memo on, as a page draws */
(function () {
  const RD = loadRD(RD_SRC);
  RD.cacheOn('t1');
  checks(RD);
  RD.cacheOff();
})();

/* ------------------------------------------------------------------------------- the sample, as a page holds it
   No initiative in the sample sits under another and no milestone is in two: its cascade is what it was. Put
   Low-humidity durability under Roll-to-roll membrane scale-up and only Roll-to-roll's projected end can move: to the
   end of Low-humidity durability's work if that is later (it has objectives and no KPIs of its own, so its planned end
   doesn't count); its objective score becomes the score of both their objectives; the rig-like milestone shared with
   Tera component lock moves Tera's end and nothing else. */
const path = require('path');
const SEED = path.join(__dirname, 'live', 'seeds', 'sample', 'state');
const STATE = {};
fs.readdirSync(SEED).forEach((f) => { STATE[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(SEED, f), 'utf8')); });
const STODAY = Math.round((Date.parse('2026-10-13T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);   // 2477
(function () {
  const RD = loadRD(RD_SRC);
  const docs = {};
  Object.keys(STATE).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m) docs[m[1]] = STATE[k]; if (/^SPEC-/.test(k)) docs[k] = STATE[k]; });
  const run = (P) => RD.cascade(P, RD.withPortfolio(P, docs), STODAY);
  const P = clone(STATE.portfolio);
  eq('the sample: no layers, no shared milestone', [P.initiatives.filter((i) => i.parentId).length, P.milestones.filter((m) => (m.alsoIn || []).length).length], [0, 0]);
  const before = run(P);
  const P2 = clone(P);
  P2.initiatives.find((i) => i.id === 'INIT-FC-02').parentId = 'INIT-FC-01';
  const after = run(P2);
  const moved = Object.keys(after.initiativeProjectedEnd).filter((id) => after.initiativeProjectedEnd[id] !== before.initiativeProjectedEnd[id]);
  const lh = 'INIT-FC-02', ends = [];
  eq('Low-humidity durability: objectives, no KPIs of its own', [P.objectives.some((o) => o.initiativeId === lh), (P.kpis || []).some((k) => k.hostType === 'initiative' && k.hostId === lh)], [true, false]);
  P.milestones.filter((m) => m.initiativeId === lh).forEach((m) => ends.push(before.milestoneEffective[m.id]));
  P.objectives.filter((o) => o.initiativeId === lh && !(o.milestoneIds || []).length).forEach((o) => ends.push(before.objectiveProjectedEnd[o.id]));
  const work = Math.max.apply(null, ends.filter((v) => isFinite(v)));
  eq('its work ends before its planned end', work < P.initiatives.find((i) => i.id === lh).plannedEnd, true);
  eq('only Roll-to-roll can move, to the later of its end and that work', [moved.every((id) => id === 'INIT-FC-01'), after.initiativeProjectedEnd['INIT-FC-01']],
    [true, Math.max(before.initiativeProjectedEnd['INIT-FC-01'], work)]);
  eq('the objectives’ ends don’t move', JSON.stringify(after.objectiveProjectedEnd), JSON.stringify(before.objectiveProjectedEnd));
  const em = RD.withPortfolio(P2, docs);
  const mine = (id) => P2.objectives.filter((o) => o.initiativeId === id && RD.isCommitted(P2, 'objective', o.id)).map((o) => RD.objectiveScore(o.id, em)).filter((v) => v != null);
  const both = mine('INIT-FC-01').concat(mine('INIT-FC-02'));
  eq('its objective score: both initiatives’ objectives', RD.rollupInitiative('INIT-FC-01', P2, em), both.reduce((a, b) => a + b, 0) / both.length);
  eq('the one under it scores as before', RD.rollupInitiative('INIT-FC-02', P2, em), RD.rollupInitiative('INIT-FC-02', P, RD.withPortfolio(P, docs)));
  const P3 = clone(P);
  const fcMs = P3.milestones.find((m) => m.initiativeId === 'INIT-FC-01');
  fcMs.plannedDate = before.initiativeProjectedEnd['INIT-EL-01'] + 30;
  const solo = run(P3);
  fcMs.alsoIn = ['INIT-EL-01'];
  const shared = run(P3);
  const diff = Object.keys(shared.initiativeProjectedEnd).filter((id) => shared.initiativeProjectedEnd[id] !== solo.initiativeProjectedEnd[id]);
  eq('a milestone shared with Tera component lock moves Tera’s end, and only Tera’s', [diff, shared.initiativeProjectedEnd['INIT-EL-01']], [['INIT-EL-01'], shared.milestoneEffective[fcMs.id]]);
})();

const RD_MUTANTS = [
  ['a parent in another division counts', 'return up && up.divisionId === init.divisionId ? up : null;', 'return up ? up : null;'],
  ['a loop not broken', '{ if (cur.id === init.id) return null; seen[cur.id] = 1;', '{ seen[cur.id] = 1;'],
  ['the branch ignores keep', 'if (!out[k.id] && (!keep || keep(k))) {', 'if (!out[k.id]) {'],
  ['the objective score: its own objectives only', "return !!br[o.initiativeId] && !ownOut(portfolio, 'objective', o.id); });", "return o.initiativeId === entityId && !ownOut(portfolio, 'objective', o.id); });"],
  ['a tentative initiative under it still counts', "var br = initBranch(portfolio, entityId, function (x) { return !ownOut(portfolio, 'initiative', x.id); });", 'var br = initBranch(portfolio, entityId);'],
  ['projected end: no roll-up', "      if (pe !== initProjEnd[I.id]) { initProjEnd[I.id] = pe; slip[I.id] = pe - I.plannedEnd; if (via) endFrom[I.id] = via; }\n", '\n'],
  ['projected end: one level only', 'var x = drawnEnd(kids[k], depth + 1);', 'var x = [ownWork[kids[k].id], !!ownObj[kids[k].id]];'],
  ['projected end: the earliest', 'if (isFinite(e) && (!isFinite(pe) || e > pe)) { pe = e;', 'if (isFinite(e) && (!isFinite(pe) || e < pe)) { pe = e;'],
  ['projected end: the planned end of one under it always counts', 'if ((hostsKpi[I.id] || !r[1]) && isFinite(I.plannedEnd)', 'if (isFinite(I.plannedEnd)'],
  ['projected end: the planned end of one under it never counts', 'if ((hostsKpi[I.id] || !r[1]) && isFinite(I.plannedEnd)', 'if (false && isFinite(I.plannedEnd)'],
  ['projected end: KPIs of its own not read', "if (k && k.hostType === 'initiative' && k.hostId != null) hostsKpi[k.hostId] = 1;", 'if (false) hostsKpi[k.hostId] = 1;'],
  ['projected end: objectives further under not seen', '        if (x[1]) r[1] = true;\n', '\n'],
  ['projected end: the end of the work under it not taken', '        if (x[0] > r[0]) { r[0] = x[0]; r[2] = x[2]; r[3] = x[3]; }\n', '\n'],
  ['slip not worked out again', '{ initProjEnd[I.id] = pe; slip[I.id] = pe - I.plannedEnd; if (via) endFrom[I.id] = via; }', '{ initProjEnd[I.id] = pe; if (via) endFrom[I.id] = via; }'],
  ['a shared milestone counts in its own initiative only', 'miles.forEach(function (m) { if (msInInit(m, I.id)) add(effective[m.id]); });', 'miles.forEach(function (m) { if (m.initiativeId === I.id) add(effective[m.id]); });'],
  ['alsoIn not read', "return !!m && !!initId && (m.initiativeId === initId || (Array.isArray(m.alsoIn) && m.alsoIn.indexOf(initId) >= 0));", 'return !!m && !!initId && m.initiativeId === initId;'],
  ['its own initiative left out of the list', '    if (m.initiativeId) out.push(m.initiativeId);\n', '\n'],
  ['listed twice', "if (a[i] && typeof a[i] === 'string' && out.indexOf(a[i]) < 0) out.push(a[i]);", 'if (a[i]) out.push(a[i]);'],
  ['an initiative under a tentative one is committed', "    if (kind === 'initiative') {\n      /* layered initiatives", "    if (kind === 'initiative' && false) {\n      /* layered initiatives"],
  ['dropped by its own record reads tentative under a tentative one', "if (pu.status === 'dropped' || (pu.status === 'tentative' && st !== 'dropped')) return", "if (pu.status === 'dropped' || pu.status === 'tentative') return"],
  ['the memo: parents read raw', 'ix.par[x.id] = up ? up.id : null;', 'ix.par[x.id] = x.parentId || null;'],
  ['the memo: a draft read as the stored record', 'if (ix && ix.byId[init.id] === init) {', 'if (ix && ix.byId[init.id]) {']
];   // (one under itself needs no check of its own: it is a loop of one; and parents never loop, so initAncestors' guard can't be caught)
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(M); M.cacheOn('m1'); checks(M); M.cacheOff(); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(FAIL ? PASS + ' passed, ' + FAIL + ' failed' : PASS + ' passed, 0 failed');
if (FAIL) process.exitCode = 1;

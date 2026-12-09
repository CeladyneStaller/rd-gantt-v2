/* Layered OKRs (rdcore.js), headless (December 7): an objective under another, counting toward one of its key results
   directly or through KPIs that feed its key results. What a key result then scores and how big each share is
   (D-12: a KPI link counts that KPI's own score; D-13: a pass/fail KPI weighs 1; D-15: the key result's own measure
   is one more share, as big as an average feeding KPI, once it has one; D-16: a direct link counts the objective's
   score alone), no score yet counting 0 once another share has one, tentative objectives left out, the documents
   the page loaded, loops, and what deleting a key result or a KPI leaves. Then mutants of rdcore.js that these
   checks must catch.

     node test/okr_layers.js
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
const r4 = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4);

/* Electrolyzer's "Ship the 1 MW stack" (O1) has three key results: K11 (% completion 50), K12 (its own KPI at 30 of
   100) and K13 (% completion not set). Under it:
     O2 (Electrolyzer) measures K11 directly; its key results are at 80 and 40, so it scores 60.
     O3 (Fuel Cell) feeds K12 with P3a (5 of 10, so 50); its other key result is at 100, so O3 scores 75.
     O4 (Electrolyzer) feeds K12 with P4a (5 of 5) and K13 with P4b, pass/fail, passed (it kept an old target of 40).
     O5 (Fuel Cell) feeds K13 with P5a (target 20, no reading yet).
     O6 (Electrolyzer) sits under it, not linked yet. */
function portfolio0() {
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 1 }, { id: 'FC', name: 'Fuel Cell', unitId: 'U1', kind: 'rd', order: 2 }],
    initiatives: [{ id: 'I1', divisionId: 'EL', name: 'Stack' }, { id: 'I2', divisionId: 'FC', name: 'Membranes' }],
    objectives: [
      { id: 'O1', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', statement: 'Ship the 1 MW stack', order: 1 },
      { id: 'O2', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', statement: 'Qualify the stack', order: 2, parent: { objectiveId: 'O1', direct: 'K11' } },
      { id: 'O3', divisionId: 'FC', initiativeId: 'I2', quarter: '2026Q4', statement: 'Supply membranes', order: 1, parent: { objectiveId: 'O1', feeds: [{ kpiId: 'P3a', krId: 'K12' }] } },
      { id: 'O4', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', statement: 'Build hardware', order: 3, parent: { objectiveId: 'O1', feeds: [{ kpiId: 'P4a', krId: 'K12' }, { kpiId: 'P4b', krId: 'K13' }] } },
      { id: 'O5', divisionId: 'FC', initiativeId: 'I2', quarter: '2026Q4', statement: 'Make MEAs', order: 2, parent: { objectiveId: 'O1', feeds: [{ kpiId: 'P5a', krId: 'K13' }] } },
      { id: 'O6', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', statement: 'Write the manual', order: 4, parent: { objectiveId: 'O1' } }
    ],
    commitState: []
  };
}
const pctKr = (id, objectiveId, progress) => ({ id: id, objectiveId: objectiveId, statement: id, trackingType: 'percentage', progress: progress });
const kpiKr = (id, objectiveId) => ({ id: id, objectiveId: objectiveId, statement: id, trackingType: 'kpi' });
const kpi = (id, objectiveId, krId, extra) => Object.assign({ id: id, name: id, objectiveId: objectiveId, hostType: 'keyResult', hostId: krId, target: 10, direction: 'up', unit: 'parts' }, extra || {});
const reading = (kpiId, value, ts) => ({ id: 'U-' + kpiId + '-' + (ts || 1), kpiId: kpiId, value: value, timestamp: ts || 1 });
function docs0() {
  return {
    EL: {
      keyResults: [pctKr('K11', 'O1', 50), kpiKr('K12', 'O1'), pctKr('K13', 'O1', null), pctKr('K21', 'O2', 80), pctKr('K22', 'O2', 40), kpiKr('K41', 'O4'), pctKr('K61', 'O6', 90)],
      kpis: [kpi('P12', 'O1', 'K12', { target: 100, unit: '%' }), kpi('P4a', 'O4', 'K41', { target: 5 }), kpi('P4b', 'O4', 'K41', { targetType: 'binary', target: 40, direction: null, unit: '' })],
      kpiUpdates: [reading('P12', 30), reading('P4a', 5), reading('P4b', 1)], stageGates: []
    },
    FC: {
      keyResults: [kpiKr('K31', 'O3'), pctKr('K32', 'O3', 100), kpiKr('K51', 'O5')],
      kpis: [kpi('P3a', 'O3', 'K31', { target: 10 }), kpi('P5a', 'O5', 'K51', { target: 20, unit: 'MEAs' })],
      kpiUpdates: [reading('P3a', 5)], stageGates: []
    }
  };
}
const parts = (RD, em, krId) => { const r = RD.okrKrParts(krId, em); return r ? [r4(r.score), r.direct, r4(r.aside), r.parts.map((p) => [p.kind, p.objective ? p.objective.id : null, p.kpi ? p.kpi.id : null, r4(p.w), r4(p.s), r4(p.share)])] : null; };

function checks(RD) {
  const P = portfolio0(), D = docs0();
  const em = (p, d) => RD.withPortfolio(p || P, d || D);
  const E = em();
  const krs = (e) => ['K11', 'K12', 'K13'].map((k) => r4(RD.keyResultScore(k, e)));

  /* ---- the reading of a link */
  eq('a parent record, normalized', [RD.okrParentOf(P.objectives[1]), RD.okrParentOf(P.objectives[5]), RD.okrParentOf(P.objectives[0])],
    [{ objectiveId: 'O1', direct: 'K11', feeds: [] }, { objectiveId: 'O1', direct: null, feeds: [] }, null]);
  eq('not a parent: no objective named, not an object', [RD.okrParentOf({ parent: {} }), RD.okrParentOf({ parent: 'O1' }), RD.okrParentOf(null)], [null, null, null]);
  eq('a direct link reads no feeds; a KPI named twice feeds once', [
    RD.okrParentOf({ parent: { objectiveId: 'O1', direct: 'K11', feeds: [{ kpiId: 'P4a', krId: 'K12' }] } }).feeds,
    RD.okrParentOf({ parent: { objectiveId: 'O1', feeds: [{ kpiId: 'P4a', krId: 'K12' }, { kpiId: 'P4a', krId: 'K13' }, { kpiId: 'P4b' }, null] } }).feeds
  ], [[], [{ kpiId: 'P4a', krId: 'K12' }]]);
  eq('linked: directly or through KPIs; not when only under', ['O1', 'O2', 'O3', 'O6'].map((id) => RD.okrIsLinked(P.objectives.find((o) => o.id === id))), [false, true, true, false]);
  eq('the objectives under O1', RD.okrChildren(P, 'O1').map((o) => o.id), ['O2', 'O3', 'O4', 'O5', 'O6']);
  eq('what counts toward each key result', ['K11', 'K12', 'K13'].map((k) => RD.okrKrLinks(P, k, 'O1').map((x) => [x.objective.id, x.kind, x.kpiId || null])),
    [[['O2', 'direct', null]], [['O3', 'feed', 'P3a'], ['O4', 'feed', 'P4a']], [['O4', 'feed', 'P4b'], ['O5', 'feed', 'P5a']]]);

  /* ---- weights (D-13): a plain number target, else 1 */
  const all = D.EL.kpis.concat(D.FC.kpis);
  eq('a number target weighs itself; pass/fail weighs 1, even with an old target', [RD.okrFeedWeight(all[1], all), RD.okrFeedWeight(all[2], all), RD.okrFeedWeight(all[3], all)], [5, 1, 10]);
  eq('a range, a zero, no target, no KPI: 1; a negative target weighs its size', [
    RD.okrFeedWeight(kpi('X1', 'O3', 'K31', { direction: 'range', target: { lo: 2, hi: 4 } }), []),
    RD.okrFeedWeight(kpi('X2', 'O3', 'K31', { target: 0 }), []),
    RD.okrFeedWeight(kpi('X3', 'O3', 'K31', { target: null }), []),
    RD.okrFeedWeight(null, []),
    RD.okrFeedWeight(kpi('X4', 'O3', 'K31', { target: -8, direction: 'down' }), [])
  ], [1, 1, 1, 1, 8]);

  /* ---- D-16: measured directly, a key result takes the objective's score alone; its own measure is set aside */
  eq('K11: O2\'s score, 60; its own 50 aside', parts(RD, E, 'K11'), [60, true, 50, [['direct', 'O2', null, 1, 60, 1]]]);
  /* ---- D-12, D-15: fed through KPIs, each KPI's own score by its target, and the key result's own measure as an
     average KPI: (7.5 x 30 + 10 x 50 + 5 x 100) / 22.5. O3 scores 75; only P3a's 50 counts */
  eq('K12: its own 30 as an average share, P3a\'s 50 (not O3\'s 75) and P4a\'s 100 by their targets', parts(RD, E, 'K12'),
    [54.4444, false, null, [['own', null, null, 7.5, 30, 0.3333], ['feed', 'O3', 'P3a', 10, 50, 0.4444], ['feed', 'O4', 'P4a', 5, 100, 0.2222]]]);
  /* K13 has no measure of its own yet: no share for it. P5a has no reading: it counts 0 beside P4b's 100 */
  eq('K13: no share of its own yet; P5a unread counts 0 beside P4b', parts(RD, E, 'K13'),
    [4.7619, false, null, [['feed', 'O4', 'P4b', 1, 100, 0.0476], ['feed', 'O5', 'P5a', 20, null, 0.9524]]]);
  eq('the key results\' scores', krs(E), [60, 54.4444, 4.7619]);
  eq('their own measures, as before', ['K11', 'K12', 'K13'].map((k) => r4(RD.keyResultOwnScore(k, E))), [50, 30, null]);
  eq('O1: the mean of its key results, as before', r4(RD.objectiveScore('O1', E)), r4((60 + 1225 / 22.5 + 100 / 21) / 3));
  eq('nothing linked: no parts; a key result that isn\'t there: none', [RD.okrKrParts('K21', E), RD.okrKrParts('K-GONE', E), RD.keyResultScore('K-GONE', E)], [null, null, null]);
  eq('the objectives under keep their own scores', ['O2', 'O3', 'O4', 'O6'].map((id) => r4(RD.objectiveScore(id, E))), [60, 75, 100, 90]);
  eq('scoring again gives the same', [krs(E), krs(em())], [[60, 54.4444, 4.7619], [60, 54.4444, 4.7619]]);

  /* D-15: once K13 has a measure of its own (0%), it is one more share, as big as an average KPI (10.5) */
  const D2 = clone(D);
  D2.EL.keyResults.find((k) => k.id === 'K13').progress = 0;
  eq('K13 at 0%: its own share joins, as big as an average KPI', parts(RD, em(P, D2), 'K13'),
    [3.1746, false, null, [['own', null, null, 10.5, 0, 0.3333], ['feed', 'O4', 'P4b', 1, 100, 0.0317], ['feed', 'O5', 'P5a', 20, null, 0.6349]]]);
  /* none scored: no score; the key result then counts 0 in its objective, as an unscored key result does */
  const D3 = clone(D);
  D3.EL.kpiUpdates = D3.EL.kpiUpdates.filter((u) => u.kpiId !== 'P4b');
  eq('K13 with nothing read: no score', [r4(RD.keyResultScore('K13', em(P, D3))), r4(RD.objectiveScore('O1', em(P, D3)))], [null, r4((60 + 1225 / 22.5 + 0) / 3)]);
  /* a reading that lands moves the key result above */
  const D4 = clone(D);
  D4.FC.kpiUpdates.push(reading('P5a', 15, 2));
  eq('P5a read at 15 of 20: K13 moves', r4(RD.keyResultScore('K13', em(P, D4))), r4((100 + 20 * 75) / 21));
  /* the undiscounted score reaches the feeds too: P3a, a statistic of 4 samples with 1 read */
  const D5 = clone(D);
  Object.assign(D5.FC.kpis[0], { targetType: 'statistical', statistic: 'average', readCount: 4 });
  const sc5 = RD.keyResultScore('K12', em(P, D5)), raw5 = RD.keyResultScore('K12', em(P, D5), true);
  eq('a partial check-in feeds its discounted score; raw, its score so far', [r4(sc5), r4(raw5)], [r4((225 + 10 * 12.5 + 500) / 22.5), r4((225 + 500 + 500) / 22.5)]);

  /* ---- what counts */
  const P2 = clone(P);
  P2.commitState.push({ id: 'CMT-O3', kind: 'objective', itemId: 'O3', status: 'tentative', day: 2500 });
  eq('a tentative objective counts nowhere', parts(RD, em(P2), 'K12'), [65, false, null, [['own', null, null, 5, 30, 0.5], ['feed', 'O4', 'P4a', 5, 100, 0.5]]]);
  P2.commitState.push({ id: 'CMT-O2', kind: 'objective', itemId: 'O2', status: 'dropped', day: 2500 });
  eq('a dropped one neither: K11 is its own again', [RD.okrKrParts('K11', em(P2)), r4(RD.keyResultScore('K11', em(P2)))], [null, 50]);
  const P3 = clone(P);
  P3.objectives.find((o) => o.id === 'O5').parent = { objectiveId: 'O1', feeds: [{ kpiId: 'P3a', krId: 'K13' }] };
  eq('only an objective\'s own KPIs feed', parts(RD, em(P3), 'K13'), [100, false, null, [['feed', 'O4', 'P4b', 1, 100, 1]]]);
  const P4 = clone(P);
  P4.objectives.find((o) => o.id === 'O6').parent = { objectiveId: 'O1', feeds: [{ kpiId: 'P6x', krId: 'K11' }] };
  P4.objectives.find((o) => o.id === 'O4').parent = { objectiveId: 'O1', feeds: [{ kpiId: 'P4a', krId: 'K11' }, { kpiId: 'P4b', krId: 'K13' }] };
  eq('measured directly, nothing else counts toward it', parts(RD, em(P4), 'K11'), [60, true, 50, [['direct', 'O2', null, 1, 60, 1]]]);
  const P5 = clone(P);
  P5.objectives.find((o) => o.id === 'O5').parent = { objectiveId: 'O6', feeds: [{ kpiId: 'P5a', krId: 'K12' }] };
  eq('a link names the objective it sits under: another\'s key result is ignored', parts(RD, em(P5), 'K12')[0], 54.4444);
  const P6 = clone(P);
  P6.objectives.find((o) => o.id === 'O3').parent.feeds.push({ kpiId: 'P3a', krId: 'K12' });
  eq('a KPI named twice counts once', parts(RD, em(P6), 'K12')[0], 54.4444);
  const P7 = clone(P);
  P7.objectives.find((o) => o.id === 'O2').parent = { objectiveId: 'O1', direct: 'K11', feeds: [{ kpiId: 'P2x', krId: 'K12' }] };
  eq('a direct link with feeds stored too: the feeds are ignored', [parts(RD, em(P7), 'K11')[0], parts(RD, em(P7), 'K12')[0]], [60, 54.4444]);

  /* ---- the documents the page loaded: Execution scores on one division's document; the objectives under, and
     their KPIs, are read on every document the page has (the pull source) */
  const only = em(P, { EL: D.EL });
  eq('one document, no pull source: Fuel Cell\'s KPIs can\'t be read, so its own share is P4a\'s size', parts(RD, only, 'K12')[0], r4((5 * 30 + 5 * 100) / 10));
  RD.setPullSource(() => ({ portfolio: P, docs: D, today: 2500, todayIso: '2026-11-03' }));
  try {
    eq('the pull source: every document', [parts(RD, em(P, { EL: D.EL }), 'K12')[0], parts(RD, em(P, { EL: D.EL }), 'K11')[0]], [54.4444, 60]);
  } finally { RD.setPullSource(null); }

  /* ---- a target from Product spec (December 8): O3's P3a takes its target from a model's specification KPI, M1, in a
     SPEC- document. The objectives under are read with the specification documents: the pull source's (Calm's pages),
     or those in the map handed in (the Hub's pull source has none) */
  const Ds = clone(D);
  Object.assign(Ds.FC.kpis[0], { target: null, linkParent: 'M1', linkType: 'contribute' });
  const SPEC = { 'SPEC-FC': { keyResults: [], kpis: [{ id: 'M1', name: 'M1', objectiveId: 'MDL-1', hostType: 'keyResult', hostId: 'MK1', target: 10, direction: 'up', unit: 'parts' }], kpiUpdates: [] } };
  RD.setPullSource(() => ({ portfolio: P, docs: Ds, today: 2500, todayIso: '2026-11-03' }));
  try {
    eq('no specification document anywhere: P3a has no target, so it feeds nothing', parts(RD, em(P, { EL: Ds.EL }), 'K12')[3].map((x) => [x[0], x[2], x[4]]), [['own', null, 30], ['feed', 'P3a', null], ['feed', 'P4a', 100]]);
    eq('in the map handed in (the Hub): P3a feeds its 50 again', parts(RD, em(P, Object.assign({ EL: Ds.EL }, SPEC)), 'K12')[0], 54.4444);
  } finally { RD.setPullSource(null); }
  RD.setPullSource(() => ({ portfolio: P, docs: Ds, spec: SPEC, today: 2500, todayIso: '2026-11-03' }));
  try {
    eq('in the pull source (Calm\'s pages): the same', parts(RD, em(P, { EL: Ds.EL }), 'K12')[0], 54.4444);
  } finally { RD.setPullSource(null); }

  /* ---- rollups: unchanged, so an objective under another counts on its own and through its parent */
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  eq('Electrolyzer: the mean of its objectives, O2 and O4 counted on their own too', r4(RD.rollupDivision('EL', P, E)), r4(mean(['O1', 'O2', 'O4', 'O6'].map((id) => RD.objectiveScore(id, E)))));
  eq('Fuel Cell: as before (O5 has no score yet, so it drops out)', r4(RD.rollupDivision('FC', P, E)), 75);

  /* ---- loops: never an objective under itself */
  const P8 = clone(P);
  P8.objectives.push({ id: 'O7', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', statement: 'Test the seals', parent: { objectiveId: 'O2' } });
  eq('the objectives above, nearest first', [RD.okrAncestors(P8, 'O7'), RD.okrAncestors(P8, 'O1')], [['O2', 'O1'], []]);
  eq('under itself, or under one below it: a loop', [RD.okrWouldLoop(P8, 'O1', 'O1'), RD.okrWouldLoop(P8, 'O1', 'O7'), RD.okrWouldLoop(P8, 'O1', 'O2'), RD.okrWouldLoop(P8, 'O7', 'O3'), RD.okrWouldLoop(P8, 'O3', 'O7'), RD.okrWouldLoop(P8, 'O3', '')], [true, true, true, false, false, false]);
  /* a loop stored anyway (two pages saving at once): it scores, finitely, and the same every time */
  const P9 = clone(P);
  P9.objectives[0].parent = { objectiveId: 'O2', direct: 'K21' };
  const a1 = r4(RD.objectiveScore('O1', em(P9))), a2 = r4(RD.objectiveScore('O1', em(P9)));
  eq('a stored loop: a finite score, the same twice', [a1 != null && isFinite(a1), a1 === a2, RD.okrAncestors(P9, 'O1')], [true, true, ['O2', 'O1']]);
  eq('…and the rest still score as before', [r4(RD.keyResultScore('K12', em(P9))), r4(RD.keyResultScore('K13', em(P9)))], [54.4444, 4.7619]);

  /* ---- deleting: a key result or a KPI that is gone takes its links with it; the objectives stay under */
  const P10 = clone(P);
  eq('K11 deleted: O2 stays under O1, not linked', [RD.okrDropLinks(P10, ['K11'], []).map((o) => o.id), P10.objectives[1].parent], [['O2'], { objectiveId: 'O1' }]);
  eq('K13 deleted: O4 keeps P4a; O5 is not linked', [RD.okrDropLinks(P10, ['K13'], []).map((o) => o.id), P10.objectives[3].parent, P10.objectives[4].parent],
    [['O4', 'O5'], { objectiveId: 'O1', feeds: [{ kpiId: 'P4a', krId: 'K12' }] }, { objectiveId: 'O1' }]);
  eq('P3a deleted: O3 is not linked', [RD.okrDropLinks(P10, [], ['P3a']).map((o) => o.id), P10.objectives[2].parent], [['O3'], { objectiveId: 'O1' }]);
  eq('nothing linked to what is gone: nothing changes', [RD.okrDropLinks(P10, ['K21'], ['P12']), RD.okrDropLinks(P10, [], [])], [[], []]);
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['the layers are ignored', 'if (lk) return lk.score;', 'if (false) return lk.score;'],
  ['a direct link does not count alone', "if (p.direct === krId) return [{ objective: objs[i], kind: 'direct' }];", "if (p.direct === krId) out.push({ objective: objs[i], kind: 'direct' });"],
  ['feeds read beside a direct link', 'if (!p.direct && Array.isArray(p.feeds)) for', 'if (Array.isArray(p.feeds)) for'],
  ['a KPI named twice feeds twice', "if (f && f.kpiId && f.krId && !seen[f.kpiId])", 'if (f && f.kpiId && f.krId)'],
  ['links to another objective\'s key result count', 'if (!p || (upId != null && p.objectiveId !== upId)) continue;', 'if (!p) continue;'],
  ['tentative objectives count', "if (isCommitted(P, 'objective', links[i].objective.id)) counted.push(links[i]);", 'counted.push(links[i]);'],
  ['other objectives\' KPIs feed', 'if (!k || k.objectiveId !== o.id) continue;', 'if (!k) continue;'],
  ['a pass/fail KPI weighs its target', "if (defn.targetType === 'binary') return 1;", ''],
  ['a zero target weighs nothing', 'return isFinite(n) && n > 0 ? n : 1;', 'return isFinite(n) ? n : 1;'],
  ['a negative target weighs 1', 'var n = Math.abs(Number(t));', 'var n = Number(t);'],
  ['a KPI feeds its objective\'s score (D-12)', 's: raw ? kpiScoreRaw(k, kpis, full) : kpiScoreResolved(k, kpis, full) });', 's: scoreOf(o) });'],
  ['the undiscounted score is not passed on', 's: raw ? kpiScoreRaw(k, kpis, full) : kpiScoreResolved(k, kpis, full) });', 's: kpiScoreResolved(k, kpis, full) });'],
  ['the own share weighs 1 (D-15)', "parts.unshift({ kind: 'own', objective: null, kpi: null, w: mean(weights), s: own });", "parts.unshift({ kind: 'own', objective: null, kpi: null, w: 1, s: own });"],
  ['an unmeasured key result gets a share (D-15)', 'if (!direct && own != null) parts.unshift', 'if (!direct) parts.unshift'],
  ['a direct link counts the own measure too (D-16)', 'if (!direct && own != null) parts.unshift', 'if (own != null) parts.unshift'],
  ['an unscored share is left out', 'for (var m = 0; m < parts.length; m++) { sw += parts[m].w;', 'for (var m = 0; m < parts.length; m++) { if (parts[m].s != null) sw += parts[m].w;'],
  ['nothing scored reads 0', 'score: any && sw ? sum / sw : null,', 'score: sw ? sum / sw : null,'],
  ['the objectives under are read on this page\'s map alone', 'var full = okrFullMap(execDocs), kpis = allKpis(full)', 'var full = execDocs, kpis = allKpis(full)'],
  ['the objectives under are read without the specification documents', "for (k in sp) if (sp.hasOwnProperty(k) && /^SPEC-/.test(k)) m[k] = sp[k];", ''],
  ['the pull source\'s specification documents are ignored', 'sp = src.spec || execDocs || {};', 'sp = execDocs || {};'],
  ['the map\'s are ignored', 'sp = src.spec || execDocs || {};', 'sp = src.spec || {};'],
  ['no loop guard', 'if (OKR_BUSY[o.id]) return null;', 'if (false) return null;'],
  ['the loop guard never lets go', 'finally { delete OKR_BUSY[o.id]; }', 'finally { }'],
  ['an objective may sit under itself', 'return !!parentId && (parentId === childId || okrAncestors', 'return !!parentId && (okrAncestors'],
  ['only the nearest objective above', 'out.push(p.objectiveId); cur = p.objectiveId; }', 'out.push(p.objectiveId); cur = null; }'],
  ['a deleted key result keeps its direct link', 'if (p.direct && gk[p.direct]) { delete p.direct; hit = true; }', 'if (p.direct && gk[p.direct]) { hit = true; }'],
  ['a deleted KPI keeps feeding', 'return f && !gk[f.krId] && !gp[f.kpiId];', 'return f && !gk[f.krId];'],
  ['the last feed gone leaves an empty list', 'if (keep.length) p.feeds = keep; else delete p.feeds;', 'p.feeds = keep;']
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

/* An initiative scored by its targets (rdcore.js, December 15; claude/initiative-scores.md), headless:
   RD.initiativeScoreParts, decided I-1 A to I-3 A. An initiative's targets are the KPIs hosted on it that have a target.
   Once one has a reading it is scored by them, as a key result is by its KPIs (unread ones count 0, a short sample is
   discounted), and banded by its pace through its own planned dates (the key result's rule). Until then, or with no
   targets, it is scored and banded by its objectives, as before. Division, unit and company scores still read the
   objectives. Hand-worked on a small world, then on the sample's documents as a page holds them. Then mutants of
   rdcore.js these checks must catch.

     node test/init_scores.js
*/
const fs = require('fs');
const path = require('path');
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
const r2 = (v) => (v == null ? v : Math.round(v * 100) / 100);
/* the parts, rounded to the hundredth, in a fixed order */
const parts = (p) => [p.targets, r2(p.target), r2(p.objective), p.lead, r2(p.score), p.band, p.dated, r2(p.elapsed), r2(p.gap), p.past];

/* ------------------------------------------------------------------------------------------- a small world
   Electrolyzer (EL) and Fuel Cell (FC), one unit. Days 1000 to 1100 are a planned window of 100 days.
     I1 Paced          1000 to 1100; objectives at 50 and 70 (60); targets: T1 40 of 100, read; T2 in Fuel Cell's
                       document, unread (counts 0); T3 has no target, so it is no target. Target score 20.
     I2 Undated        no planned dates; an objective at 90; T4 read at 70 of 100.
     I3 No targets     1000 to 1100; an objective at 40.
     I4 Unread         1000 to 1100; an objective at 85; T5 not read yet.
     I5 Met            1000 to 1100; no objectives; T6 at 50 of 50.
     I6 One day        1000 to 1000 (no window); T7 read at 90 of 100.
     I7 High           1000 to 1100; T8 read at 90 of 100.
   A key result's KPI hosted on "I1" by id is not the initiative's. */
function portfolio0() {
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 1 }, { id: 'FC', name: 'Fuel Cell', unitId: 'U1', kind: 'rd', order: 2 }],
    initiatives: [
      { id: 'I1', divisionId: 'EL', name: 'Paced', plannedStart: 1000, plannedEnd: 1100 },
      { id: 'I2', divisionId: 'EL', name: 'Undated' },
      { id: 'I3', divisionId: 'EL', name: 'No targets', plannedStart: 1000, plannedEnd: 1100 },
      { id: 'I4', divisionId: 'FC', name: 'Unread', plannedStart: 1000, plannedEnd: 1100 },
      { id: 'I5', divisionId: 'FC', name: 'Met', plannedStart: 1000, plannedEnd: 1100 },
      { id: 'I6', divisionId: 'FC', name: 'One day', plannedStart: 1000, plannedEnd: 1000 },
      { id: 'I7', divisionId: 'FC', name: 'High', plannedStart: 1000, plannedEnd: 1100 }
    ],
    milestones: [],
    objectives: [
      { id: 'O1', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', order: 1 },
      { id: 'O2', divisionId: 'EL', initiativeId: 'I1', quarter: '2026Q4', order: 2 },
      { id: 'O3', divisionId: 'EL', initiativeId: 'I2', quarter: '2026Q4', order: 3 },
      { id: 'O4', divisionId: 'EL', initiativeId: 'I3', quarter: '2026Q4', order: 4 },
      { id: 'O5', divisionId: 'FC', initiativeId: 'I4', quarter: '2026Q4', order: 1 }
    ]
  };
}
const kr = (id, objectiveId, progress) => ({ id: id, objectiveId: objectiveId, trackingType: 'percentage', progress: progress });
const tgt = (id, host, target, extra) => Object.assign({ id: id, objectiveId: null, hostType: 'initiative', hostId: host, name: id, targetType: 'demonstration', direction: 'up', target: target, unit: '%', isDefiner: true, groupId: null }, extra || {});
const read = (kpiId, value, day) => ({ id: 'UPD-' + kpiId + '-' + day, kpiId: kpiId, value: value, timestamp: Date.UTC(2020, 0, 1) + day * 86400000 + 15 * 3600000, note: '' });
function docs0() {
  return {
    EL: {
      keyResults: [kr('K1', 'O1', 50), kr('K2', 'O2', 70), kr('K3', 'O3', 90), kr('K4', 'O4', 40)],
      kpis: [tgt('T1', 'I1', 100), tgt('T3', 'I1', null), tgt('T4', 'I2', 100),
        Object.assign(tgt('KX', 'I1', 100), { hostType: 'keyResult' })],
      kpiUpdates: [read('T1', 40, 1004), read('T4', 70, 1004), read('KX', 100, 1004)], stageGates: []
    },
    FC: {
      keyResults: [kr('K5', 'O5', 85)],
      kpis: [tgt('T2', 'I1', 200), tgt('T5', 'I4', 10), tgt('T6', 'I5', 50), tgt('T7', 'I6', 100), tgt('T8', 'I7', 100)],
      kpiUpdates: [read('T6', 50, 1004), read('T7', 90, 1004), read('T8', 90, 1004)], stageGates: []
    }
  };
}

/* ------------------------------------------------------------------------------- the sample, as a page holds it */
const SEED = path.join(__dirname, 'live', 'seeds', 'sample', 'state');
const STATE = {};
fs.readdirSync(SEED).forEach((f) => { STATE[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(SEED, f), 'utf8')); });
const DAY = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = DAY('2026-10-13');   // the sample's today, 2477
function sampleEm(RD) {
  const P = STATE.portfolio, docs = {};
  Object.keys(STATE).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m) docs[m[1]] = STATE[k]; if (/^SPEC-/.test(k)) docs[k] = STATE[k]; });
  return { P: P, em: RD.withPortfolio(P, docs) };
}

function checks(RD) {
  const P = portfolio0(), D = docs0();
  const at = (id, today) => parts(RD.initiativeScoreParts(id, P, D, today));

  /* I1: two targets (one read at 40, one unread in another division's document), one KPI with no target */
  eq('I1 a tenth through: target 20 leads, 10 points ahead, on track', at('I1', 1010), [2, 20, 60, 'targets', 20, 'on-track', true, 10, -10, false]);
  eq('I1 before its start: none of its time used, on track', at('I1', 990), [2, 20, 60, 'targets', 20, 'on-track', true, 0, -20, false]);
  eq('I1 30% through: 10 points behind, still on track', at('I1', 1030), [2, 20, 60, 'targets', 20, 'on-track', true, 30, 10, false]);
  eq('I1 31% through: 11 behind, at risk', at('I1', 1031), [2, 20, 60, 'targets', 20, 'at-risk', true, 31, 11, false]);
  eq('I1 half through: 30 behind, at risk', at('I1', 1050), [2, 20, 60, 'targets', 20, 'at-risk', true, 50, 30, false]);
  eq('I1 51% through: 31 behind, off track', at('I1', 1051), [2, 20, 60, 'targets', 20, 'off-track', true, 51, 31, false]);
  eq('I1 on its planned end, not met: off track, past', at('I1', 1100), [2, 20, 60, 'targets', 20, 'off-track', true, 100, 80, true]);
  eq('I1 after its end: the time used stays 100', at('I1', 1200), [2, 20, 60, 'targets', 20, 'off-track', true, 100, 80, true]);
  eq('I1 the day before its end is not past', at('I1', 1099)[9], false);
  /* the objectives' score is rollupInitiative's, and nothing above the initiative reads its targets */
  eq('I1 its objective score is rollupInitiative', RD.initiativeScoreParts('I1', P, D, 1010).objective, RD.rollupInitiative('I1', P, D));
  const bare = clone(D); bare.EL.kpis = bare.EL.kpis.filter((k) => k.hostType !== 'initiative'); bare.FC.kpis = []; bare.EL.kpiUpdates = bare.EL.kpiUpdates.filter((u) => u.kpiId === 'KX'); bare.FC.kpiUpdates = [];
  eq('the division, unit and company scores are the same without the targets',
    [RD.rollupDivision('EL', P, D), RD.rollupDivision('FC', P, D), RD.rollupUnit('U1', P, D), RD.rollupCompany(P, D), RD.rollupInitiative('I1', P, D)],
    [RD.rollupDivision('EL', P, bare), RD.rollupDivision('FC', P, bare), RD.rollupUnit('U1', P, bare), RD.rollupCompany(P, bare), RD.rollupInitiative('I1', P, bare)]);
  eq('…and are the mean of the objectives', [RD.rollupDivision('EL', P, D), RD.rollupDivision('FC', P, D)], [62.5, 85]);
  /* T2 read too: both targets count */
  const D2 = clone(D); D2.FC.kpiUpdates.push(read('T2', 160, 1006));
  eq('I1 both read: (40 + 80) / 2 = 60', parts(RD.initiativeScoreParts('I1', P, D2, 1050)), [2, 60, 60, 'targets', 60, 'on-track', true, 50, -10, false]);
  /* a reading on a KPI with no target changes nothing */
  const D3 = clone(D); D3.EL.kpiUpdates.push(read('T3', 5, 1006));
  eq('I1 a reading on its KPI with no target changes nothing', at('I1', 1010), parts(RD.initiativeScoreParts('I1', P, D3, 1010)));

  /* I2: no planned dates: banded by the score alone */
  eq('I2 no planned dates: 70 at risk by the score bands, whatever the day', [at('I2', 900), at('I2', 5000)],
    [[1, 70, 90, 'targets', 70, 'at-risk', false, null, null, false], [1, 70, 90, 'targets', 70, 'at-risk', false, null, null, false]]);
  /* I3: no targets: by its objectives, as before */
  eq('I3 no targets: its objectives lead (40, off track); the time used is still given', at('I3', 1010), [0, null, 40, 'objectives', 40, 'off-track', true, 10, null, false]);
  eq('I3 its band is the score band, never pace', at('I3', 1100)[5], 'off-track');
  /* I4: a target not read yet: its objectives lead until it is */
  eq('I4 its target unread: its objectives lead (85, on track)', at('I4', 1090), [1, null, 85, 'objectives', 85, 'on-track', true, 90, null, false]);
  const D4 = clone(D); D4.FC.kpiUpdates.push(read('T5', 2, 1080));
  eq('I4 once read: 20, 90% through, off track', parts(RD.initiativeScoreParts('I4', P, D4, 1090)), [1, 20, 85, 'targets', 20, 'off-track', true, 90, 70, false]);
  /* I5: met is on track, even past its end; no objectives at all */
  eq('I5 met, past its end: on track; no objective score', at('I5', 1300), [1, 100, null, 'targets', 100, 'on-track', true, 100, 0, true]);
  /* I6: start and end on the same day is no window */
  eq('I6 a one-day window is no dates: the score bands', at('I6', 1000), [1, 90, null, 'targets', 90, 'on-track', false, null, null, false]);
  /* I7: no today given: no pace, the score bands */
  eq('I7 with today: 90 at 95% through, on track', at('I7', 1095), [1, 90, null, 'targets', 90, 'on-track', true, 95, 5, false]);
  eq('I7 without today: the score bands, no time used', parts(RD.initiativeScoreParts('I7', P, D)), [1, 90, null, 'targets', 90, 'on-track', true, null, null, false]);
  eq('I1 without today: 20 by the score bands, off track', parts(RD.initiativeScoreParts('I1', P, D)), [2, 20, 60, 'targets', 20, 'off-track', true, null, null, false]);
  /* an initiative the plan doesn't have */
  eq('an unknown initiative: nothing', at('I9', 1010), [0, null, null, 'objectives', null, 'no-band', false, null, null, false]);
  /* tentative work: the parts are its own; an objective with a decision of its own leaves its objective score */
  const PT = portfolio0(); PT.commitState = [{ id: 'CMT-1', kind: 'initiative', itemId: 'I1', status: 'tentative', basis: 'grant', day: 990 },
    { id: 'CMT-2', kind: 'objective', itemId: 'O2', status: 'dropped', day: 990 }];
  eq('a tentative initiative keeps its own target score; a dropped objective leaves its objective score',
    parts(RD.initiativeScoreParts('I1', PT, D, 1010)), [2, 20, 50, 'targets', 20, 'on-track', true, 10, -10, false]);
  /* nothing is changed by asking */
  const P0 = JSON.stringify(P), D0 = JSON.stringify(D);
  RD.initiativeScoreParts('I1', P, D, 1010); RD.initiativeScoreParts('I4', P, D, 1010);
  eq('asking changes neither the plan nor the documents', [JSON.stringify(P) === P0, JSON.stringify(D) === D0], [true, true]);

  /* ---- the sample on October 13, as its boards show it */
  const S = sampleEm(RD);
  const sp = (id) => RD.initiativeScoreParts(id, S.P, S.em, TODAY);
  const round = (p) => [p.targets, p.target == null ? null : Math.round(p.target), p.objective == null ? null : Math.round(p.objective), p.lead, p.band, p.elapsed == null ? null : Math.round(p.elapsed), p.gap == null ? null : Math.round(p.gap), p.past];
  /* Tera component lock, Jul 1 to Dec 31: stack voltage efficiency 73.1 of 75 is 97.5; 104 of 183 days used, 56.8% */
  eq('the sample: Tera component lock leads by its target, 97, on track, 41 points ahead', round(sp('INIT-EL-01')), [1, 97, 63, 'targets', 'on-track', 57, -41, false]);
  eq('…its target score hand-worked: 73.1 / 75', r2(sp('INIT-EL-01').target), r2(73.1 / 75 * 100));
  eq('…the time used hand-worked: 104 of 183 days', r2(sp('INIT-EL-01').elapsed), r2(104 / 183 * 100));
  /* Utility pilot program, Oct 1 to Mar 31: 1 MW of 3 is 33.3; 12 of 181 days, 6.6% */
  eq('the sample: Utility pilot program, 33, on track, 27 ahead', round(sp('INIT-BD-01')), [1, 33, 48, 'targets', 'on-track', 7, -27, false]);
  /* Roll-to-roll, Jul 1 to Mar 31: line yield's average 82.3 of 85 is 96.9, three of five readings: 58.1 */
  eq('the sample: Roll-to-roll membrane scale-up, 58 (a short sample, discounted), on track', round(sp('INIT-FC-01')), [1, 58, 89, 'targets', 'on-track', 38, -20, false]);
  eq('…its discount hand-worked: (78 + 83 + 86) / 3 / 85 × 3 / 5', r2(sp('INIT-FC-01').target), r2((78 + 83 + 86) / 3 / 85 * 100 * 3 / 5));
  eq('the sample: Low-humidity durability has no targets: its objectives, 35, off track (12 of 272 days used)', round(sp('INIT-FC-02')), [0, null, 35, 'objectives', 'off-track', 4, null, false]);
  eq('the sample: Stack cost-down has no targets and no score', round(sp('INIT-EL-02')).slice(0, 5), [0, null, null, 'objectives', 'no-band']);
  eq('the sample: every initiative\'s objective score is rollupInitiative', (S.P.initiatives || []).map((i) => sp(i.id).objective), (S.P.initiatives || []).map((i) => RD.rollupInitiative(i.id, S.P, S.em)));
  eq('the sample: the leading score is the target score exactly when one is read',
    (S.P.initiatives || []).map((i) => { const p = sp(i.id); return p.score === (p.target != null ? p.target : p.objective); }), (S.P.initiatives || []).map(() => true));
}

checks(loadRD(RD_SRC));

/* the engine memo (December 9): the same parts with it on, cold and warm */
(function () {
  const RD = loadRD(RD_SRC), S = sampleEm(RD);
  const all = () => (S.P.initiatives || []).map((i) => RD.initiativeScoreParts(i.id, S.P, S.em, TODAY));
  const off = JSON.stringify(all());
  RD.cacheOn('t1'); const cold = JSON.stringify(all()), warm = JSON.stringify(all()); RD.cacheOff();
  eq('with the engine memo on, cold and warm: the same parts', [cold === off, warm === off], [true, true]);
})();

const RD_MUTANTS = [
  ['targets read from another host type', "ks = kpisFor('initiative', initId, execDocs), n = 0;", "ks = kpisFor('keyResult', initId, execDocs), n = 0;"],
  ['a KPI with no target counts as a target', 'for (var j = 0; j < ks.length; j++) if (hasTarget(ks[j], all)) n++;', 'for (var j = 0; j < ks.length; j++) n++;'],
  ['the target score undiscounted', 'var ts = n ? meanScorable(ks, execDocs) : null;', 'var ts = n ? meanScorable(ks, execDocs, true) : null;'],
  ['the objectives always lead', 'var by = ts != null;', 'var by = false;'],
  ['the targets lead before any is read', 'var by = ts != null;', 'var by = n > 0;'],
  ['the targets banded by score, not pace', "band: by ? keyResultPaceBand(ts, paced ? ps : null, paced ? pe : null, today) : band(os),", 'band: by ? band(ts) : band(os),'],
  ['the objectives banded by pace', "band: by ? keyResultPaceBand(ts, paced ? ps : null, paced ? pe : null, today) : band(os),", "band: by ? keyResultPaceBand(ts, paced ? ps : null, paced ? pe : null, today) : keyResultPaceBand(os, ps, pe, today),"],
  ['the time used not floored at its start', 'var elapsed = paced ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null;', 'var elapsed = paced ? Math.min(1, (today - ps) / (pe - ps)) * 100 : null;'],
  ['the time used not capped at its end', 'var elapsed = paced ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null;', 'var elapsed = paced ? Math.max(0, (today - ps) / (pe - ps)) * 100 : null;'],
  ['past only after its end', 'past: elapsed != null && elapsed >= 100', 'past: elapsed != null && elapsed > 100'],
  ['the gap the wrong way round', 'gap: by && elapsed != null ? elapsed - ts : null', 'gap: by && elapsed != null ? ts - elapsed : null'],
  ['a gap for the objectives too', 'gap: by && elapsed != null ? elapsed - ts : null', 'gap: elapsed != null ? elapsed - (by ? ts : os) : null'],
  ['a one-day window counts as dates', 'isFinite(ps) && isFinite(pe) && pe > ps;', 'isFinite(ps) && isFinite(pe) && pe >= ps;'],
  ['paced without a today', 'var paced = dated && today != null && isFinite(today);', 'var paced = dated;'],
  ['its planned dates never read', 'var ps = init ? init.plannedStart : null, pe = init ? init.plannedEnd : null;', 'var ps = null, pe = null;'],
  ['the score is always the objectives\'', "lead: by ? 'targets' : 'objectives', score: by ? ts : os,", "lead: by ? 'targets' : 'objectives', score: os,"],
  ['the objective score is the target score', 'targets: n, target: ts, objective: os,', 'targets: n, target: ts, objective: by ? ts : os,']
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

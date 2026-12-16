/* An objective that starts after milestones (rdcore.js cascade, December 15; claude/timeline-export-external-milestones.md,
   E-4 A), headless. objective.waitsFor lists milestones it can't start before: its start is the latest of its planned
   start, its objective predecessors' ends (plus lag) and the days those milestones are in hand, and its projected end is
   that start plus its planned length, or its own work's forecast if later (as an objective predecessor moves it). A
   milestone is in hand on its completed date; until then on its planned date, lifted by the projected end of the
   objectives that link it and by its milestone predecessors (plus lag). A milestone missing from the portfolio (left
   out of the cascade: paused, tentative) holds nothing up; a loop is broken and reported. Waiting is no room to finish
   early (the acceleration flag). Hand-worked on a small world, then the sample unchanged, then mutants of rdcore.js
   these checks must catch.

     node test/ms_waits.js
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
   One division, two initiatives. Every objective is childless, so its own forecast is its planned end.
     B  1000 to 1040   starts after M1 (planned 1020, not in hand): starts 1020, ends 1060; it links M10 (planned 1050),
                       which follows it to 1060
     C  1000 to 1040   starts after M2 (planned 1010, completed 995): in hand on 995, before its start: ends 1040
     A  1000 to 1050   links M3 (planned 1030), which follows it to 1050
     D  1000 to 1020   starts after M3: in hand 1050, so ends 1070
     E  1000 to 1010   starts after M4 (planned 1040), whose predecessor M5 (planned 1060) has a lag of 5: 1065, ends 1075
     F  1000 to 1030   starts after M6 (planned 990): no hold, ends 1030
     G  1000 to 1010   starts after M1 and M3: the later, 1050, ends 1060
     H  1000 to 1020   starts after MX, not in the portfolio (left out): no hold, ends 1020
     I  1000 to 1020   links M7 (planned 1015) and starts after it: a loop, broken at M7's planned date, 1015; ends 1035
     K2 1000 to 1010   starts after M1: ends 1030; links M9 (planned 1025), which follows it to 1030
     L  1000 to 1005   starts after M9: ends 1035
     N  1000 to 1010   follows A (lag 10, 1060) and starts after M1 (1020): ends 1070
     Q  1000 to 1010   follows F (1030) and starts after M5 (1060): ends 1070
     S  1000 to 1010   starts after M11, in a milestone loop with M12 (planned 1030 and 1040): broken, ends 1050
     T  1000 to 1010   no waitsFor field: ends 1010
   Initiative IN2 holds E alone and is planned to end 1050: E's wait makes it 25 days late. */
function portfolio0() {
  const ob = (id, s, e, extra) => Object.assign({ id: id, divisionId: 'EL', initiativeId: id === 'E' ? 'IN2' : 'IN1', quarter: '2026Q4', plannedStart: s, plannedEnd: e }, extra || {});
  const ms = (id, planned, extra) => Object.assign({ id: id, initiativeId: 'IN1', name: id, plannedDate: planned, completedDate: null }, extra || {});
  return {
    units: [{ id: 'U1', name: 'Technical', order: 1 }],
    divisions: [{ id: 'EL', name: 'Electrolyzer', unitId: 'U1', kind: 'rd', order: 1 }],
    initiatives: [{ id: 'IN1', divisionId: 'EL', name: 'One', plannedStart: 1000, plannedEnd: 1200 }, { id: 'IN2', divisionId: 'EL', name: 'Two', plannedStart: 1000, plannedEnd: 1050 }],
    milestones: [
      ms('M1', 1020, { external: true, partner: 'Kestrel Metals' }), ms('M2', 1010, { completedDate: 995, external: true }), ms('M3', 1030),
      ms('M4', 1040), ms('M5', 1060), ms('M6', 990), ms('M7', 1015), ms('M9', 1025), ms('M10', 1050), ms('M11', 1030), ms('M12', 1040)
    ],
    objectives: [
      ob('B', 1000, 1040, { waitsFor: ['M1'], milestoneIds: ['M10'] }), ob('C', 1000, 1040, { waitsFor: ['M2'] }), ob('A', 1000, 1050, { milestoneIds: ['M3'] }),
      ob('D', 1000, 1020, { waitsFor: ['M3'] }), ob('E', 1000, 1010, { waitsFor: ['M4'] }), ob('F', 1000, 1030, { waitsFor: ['M6'] }),
      ob('G', 1000, 1010, { waitsFor: ['M1', 'M3'] }), ob('H', 1000, 1020, { waitsFor: ['MX'] }), ob('I', 1000, 1020, { waitsFor: ['M7'], milestoneIds: ['M7'] }),
      ob('K2', 1000, 1010, { waitsFor: ['M1'], milestoneIds: ['M9'] }), ob('L', 1000, 1005, { waitsFor: ['M9'] }), ob('N', 1000, 1010, { waitsFor: ['M1'] }),
      ob('Q', 1000, 1010, { waitsFor: ['M5'] }), ob('S', 1000, 1010, { waitsFor: ['M11'] }), ob('T', 1000, 1010)
    ],
    objectiveEdges: [{ fromObj: 'A', toObj: 'N', lagDays: 10 }, { fromObj: 'F', toObj: 'Q', lagDays: 0 }],
    milestoneEdges: [{ fromMs: 'M5', toMs: 'M4', lagDays: 5 }, { fromMs: 'M11', toMs: 'M12', lagDays: 0 }, { fromMs: 'M12', toMs: 'M11', lagDays: 0 }]
  };
}
const ENDS = { B: 1060, C: 1040, A: 1050, D: 1070, E: 1075, F: 1030, G: 1060, H: 1020, I: 1035, K2: 1030, L: 1035, N: 1070, Q: 1070, S: 1050, T: 1010 };

function checks(RD) {
  const P = portfolio0();
  const c = RD.cascade(P, {}, TODAY);
  const pe = c.objectiveProjectedEnd;
  Object.keys(ENDS).forEach((id) => eq('objective ' + id + ': projected end', pe[id], ENDS[id]));
  eq('M10 follows B, which waited on M1', c.milestoneEffective.M10, 1060);
  eq('M9 follows K2, which waited on M1', c.milestoneEffective.M9, 1030);
  eq('M3 follows A (it doesn\'t wait itself)', c.milestoneEffective.M3, 1050);
  eq('a wait is no room to finish early: B, D and E', [c.objectiveAcceleration.B, c.objectiveAcceleration.D, c.objectiveAcceleration.E], [0, 0, 0]);
  eq('IN2 slips with E', [c.initiativeProjectedEnd.IN2, c.longTermSlip.IN2], [1075, 25]);
  eq('the loops are broken and reported', ['OBJ:I', 'MS:M11'].map((k) => (c.cycles || []).indexOf(k) >= 0), [true, true]);
  /* the planned dates themselves never move */
  eq('planned dates untouched', P.objectives.map((o) => o.plannedStart + '-' + o.plannedEnd).join(','), portfolio0().objectives.map((o) => o.plannedStart + '-' + o.plannedEnd).join(','));
  /* without waitsFor, every objective ends as planned or as its predecessors say */
  const P2 = portfolio0();
  P2.objectives.forEach((o) => { delete o.waitsFor; });
  const c2 = RD.cascade(P2, {}, TODAY);
  eq('without waits: B, D, E and G as planned; N still follows A', ['B', 'D', 'E', 'G', 'N'].map((id) => c2.objectiveProjectedEnd[id]), [1040, 1020, 1010, 1010, 1070]);
  /* an empty list and a list of nothing known change nothing */
  const P3 = portfolio0();
  P3.objectives.forEach((o) => { o.waitsFor = o.id === 'B' ? [] : o.id === 'D' ? ['NOPE'] : o.waitsFor; });
  const c3 = RD.cascade(P3, {}, TODAY);
  eq('an empty list, and an unknown milestone', [c3.objectiveProjectedEnd.B, c3.objectiveProjectedEnd.D], [1040, 1020]);
  /* a milestone completed late holds its objective to the day it came */
  const P4 = portfolio0();
  P4.milestones.find((m) => m.id === 'M1').completedDate = 1033;
  const c4 = RD.cascade(P4, {}, TODAY);
  eq('M1 completed on 1033: B starts then', c4.objectiveProjectedEnd.B, 1073);
}
checks(loadRD(RD_SRC));

/* ------------------------------------------------------------------------------- the sample, as a page holds it
   No objective in the sample starts after a milestone, so its cascade is what it was. A wait on a milestone in hand
   before an objective's start changes nothing; one 11 days past its start moves that objective, and only it. */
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
  eq('the sample: no objective waits', P.objectives.filter((o) => (o.waitsFor || []).length).length, 0);
  const before = run(P);
  const P2 = clone(P), o = P2.objectives.find((x) => x.id === 'OBJ-EL-2027Q1-01');
  o.waitsFor = ['MS-EL-01-02'];   // Tera design freeze, Nov 20, 2026: in hand before its Jan 4, 2027 start
  eq('a wait on a milestone in hand before its start changes nothing', JSON.stringify(run(P2).objectiveProjectedEnd), JSON.stringify(before.objectiveProjectedEnd));
  P2.milestones.push({ id: 'MS-EL-02-X1', initiativeId: o.initiativeId, name: 'Second-source bipolar plates delivered', plannedDate: o.plannedStart + 11, completedDate: null, external: true, partner: 'Kestrel Metals' });
  o.waitsFor = ['MS-EL-02-X1'];
  const moved = run(P2);
  const diff = Object.keys(moved.objectiveProjectedEnd).filter((id) => moved.objectiveProjectedEnd[id] !== before.objectiveProjectedEnd[id]);
  eq('a wait 11 days past its start moves it, and only it, 11 days', [diff, moved.objectiveProjectedEnd[o.id] - before.objectiveProjectedEnd[o.id]], [[o.id], 11]);
})();

const RD_MUTANTS = [
  ['a completed milestone read by its plan', 'if (m.completedDate != null) return m.completedDate;', 'if (false) return m.completedDate;'],
  ['the objectives that link it ignored', '        d = d == null ? e : Math.max(d, e);\n', '\n'],
  ['its milestone predecessors ignored', "        if (e.toMs !== mid) return;\n        var f = waitDay(e.fromMs);", "        if (true) return;\n        var f = waitDay(e.fromMs);"],
  ['a predecessor\'s lag ignored', 'if (f != null) d = d == null ? f + (e.lagDays || 0) : Math.max(d, f + (e.lagDays || 0));', 'if (f != null) d = d == null ? f : Math.max(d, f);'],
  ['its planned date not read', '      var d = m.plannedDate;\n      objs.forEach(function (o) {\n        if ((o.milestoneIds || []).indexOf(mid) < 0) return;', '      var d = null;\n      objs.forEach(function (o) {\n        if ((o.milestoneIds || []).indexOf(mid) < 0) return;'],
  ['the start not raised', '      cs = waitStart(o, cs);   // the milestones it starts after\n', '      waitStart(o, cs);\n'],
  ['a wait read as room to finish early', '      cs = waitStart(o, cs);   // waiting on a milestone is no room to finish early', ''],
  ['the earliest milestone, not the latest', 'if (w != null && isFinite(w)) cs = Math.max(cs, w);', 'if (w != null && isFinite(w)) cs = Math.min(cs, w);'],
  ['only its first milestone', '(o.waitsFor || []).forEach(function (mid) { var w = waitDay(mid);', '(o.waitsFor || []).slice(0, 1).forEach(function (mid) { var w = waitDay(mid);'],
  ['a loop through an objective not reported', "        if (objStack[o.id]) { cycles.push('OBJ:' + o.id); return; }", '        if (objStack[o.id]) { return; }'],
  ['a loop through an objective not broken here', "        if (objStack[o.id]) { cycles.push('OBJ:' + o.id); return; }\n", ''],
  ['a milestone loop not broken', "      if (waitStack[mid]) { cycles.push('MS:' + mid); return m.plannedDate; }\n", '']
];   // (not reporting a milestone loop here would survive: Stage 4 reports the same loop)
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

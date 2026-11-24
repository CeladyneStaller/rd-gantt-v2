// Pulled KPIs (October 2026): a statistical KPI whose readings are PULLED from other work. Each matching
// objective, key result, stage-gate, workstream, kanban tile, experiment or logic tree gives one reading and
// the KPI's statistic runs over them; the value then scores like any statistical KPI, so key results,
// objectives, gate readiness and auto-pass take it unchanged (effectiveValueEntry).
//
// Every expectation below is worked out by hand from the fixture (percentage key results with known
// progress, gates with known dates, tiles with known columns), never by calling the pull code twice.
const C = require((process.env.RD_SRC || '.') + '/rdcore.js');
let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) { f++; console.log('FAIL:', m); } };
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 1e-9;
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : '\n   got  ' + JSON.stringify(a) + '\n   want ' + JSON.stringify(b)));

const day = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = day('2026-10-13'), TISO = '2026-10-13';
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---------------------------------------------------------------- the fixture */
function fixture() {
  const P = {
    divisions: [
      { id: 'D1', name: 'Fuel Cell', kind: 'rd', order: 1 }, { id: 'D2', name: 'Electrolyzer', kind: 'rd', order: 2 },
      { id: 'B1', name: 'Business Development', kind: 'biz', order: 3 }, { id: 'D9', name: 'Not loaded', kind: 'rd', order: 4 }
    ],
    objectives: [
      { id: 'H', divisionId: 'D1', quarter: '2026Q4', statement: 'Technical excellence', owner: ['cto@x'], plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-31'), order: 0 },
      { id: 'O1', divisionId: 'D1', quarter: '2026Q4', statement: 'O1', owner: ['Erin@X'], initiativeId: 'I1', plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-31'), order: 1 },
      { id: 'O4', divisionId: 'D1', quarter: '2026Q4', statement: 'O4 (no key results)', owner: [], order: 2 },
      { id: 'O6', divisionId: 'D1', quarter: '2026Q4', statement: 'O6', owner: ['maya@x'], initiativeId: 'I2', plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-31'), order: 3 },
      { id: 'O2', divisionId: 'D2', quarter: '2026Q4', statement: 'O2', owner: ['erin@x'], initiativeId: 'I1', plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-31'), order: 1 },
      { id: 'O3', divisionId: 'D2', quarter: '2027Q1', statement: 'O3', owner: [], order: 2 },
      { id: 'O5', divisionId: 'B1', quarter: '2026Q4', statement: 'O5', owner: [], order: 1 },
      { id: 'O9', divisionId: 'D9', quarter: '2026Q4', statement: 'O9 (document not loaded)', owner: [], order: 1 }
    ],
    initiatives: [{ id: 'I1', name: 'Init one' }, { id: 'I2', name: 'Init two' }],
    milestones: [], kpis: [], kpiUpdates: []
  };
  const kr = (id, objectiveId, progress, extra) => Object.assign({ id, objectiveId, statement: id, trackingType: 'percentage', progress }, extra || {});
  const docs = {
    D1: {
      keyResults: [{ id: 'KRH', objectiveId: 'H', statement: 'Host KR', trackingType: 'kpi' }, kr('KR1a', 'O1', 90), kr('KR6a', 'O6', 100)],
      kpis: [], kpiUpdates: [],
      stageGateSets: [{ id: 'WS1', objectiveId: 'O1', name: 'Workstream 1', order: 1 }, { id: 'WS2', objectiveId: 'O1', name: 'Workstream 2', order: 2 }],
      stageGates: [
        { id: 'G1', objectiveId: 'O1', setId: 'WS1', name: 'On time', plannedDate: day('2026-10-05'), actualDate: day('2026-10-04') },
        { id: 'G2', objectiveId: 'O1', setId: 'WS1', name: 'Late', plannedDate: day('2026-10-01'), actualDate: day('2026-10-08') },
        { id: 'G3', objectiveId: 'O1', setId: 'WS2', name: 'Overdue', plannedDate: day('2026-10-03'), actualDate: null },
        { id: 'G4', objectiveId: 'O1', setId: 'WS2', name: 'Not due', plannedDate: day('2026-11-20'), actualDate: null },
        { id: 'G5', objectiveId: 'O1', setId: 'WS2', name: 'No date', plannedDate: null, actualDate: null },
        { id: 'G6', objectiveId: 'O1', setId: 'WS1', name: 'Re-baselined', plannedDate: day('2026-10-12'), baselineDate: day('2026-10-02'), actualDate: day('2026-10-06') }
      ],
      boards: [{
        id: 'BRD', objectiveId: 'O1', name: 'Board',
        columns: [{ id: 'c1', name: 'Spec' }, { id: 'c2', name: 'Test' }, { id: 'c3', name: 'Done' }],
        swimlanes: [{ id: 'L1', maxDaysPerCol: 10 }, { id: 'L2', maxDaysPerCol: 0, deadline: '2026-10-01' }],
        tiles: [
          { id: 't1', name: 'Done 3 days ago', col: 'c3', lane: 'L1', enteredCol: '2026-10-10', startDate: '2026-09-20' },
          { id: 't2', name: 'Done 20 days ago', col: 'c3', lane: 'L1', enteredCol: '2026-09-23', startDate: '2026-09-01' },
          { id: 't3', name: 'Done 60 days ago', col: 'c3', lane: 'L1', enteredCol: '2026-08-14', startDate: '2026-07-01' },
          { id: 't4', name: 'Testing 12 days', col: 'c2', lane: 'L1', enteredCol: '2026-10-01' },
          { id: 't5', name: 'Spec 8 days', col: 'c1', lane: 'L1', enteredCol: '2026-10-05' },
          { id: 't6', name: 'Spec 2 days', col: 'c1', lane: 'L1', enteredCol: '2026-10-11' },
          { id: 't7', name: 'Past the lane deadline', col: 'c2', lane: 'L2', enteredCol: '2026-10-12' },
          { id: 't8', name: 'Parked', col: null, lane: null },
          { id: 't9', name: 'Done, no date', col: 'c3', lane: 'L1' },
          { id: 't10', name: 'Done, no start', col: 'c3', lane: 'L1', enteredCol: '2026-10-12' }
        ]
      }],
      etbTrees: {}
    },
    D2: {
      keyResults: [kr('KR2a', 'O2', 40), kr('KR2b', 'O2', 60), kr('KR3a', 'O3', 70)],
      kpis: [], kpiUpdates: [], stageGateSets: [], stageGates: [], boards: [],
      etbTrees: {
        O2: { trees: [
          { tid: 't_a', name: 'Tree A', terminal_types: { target_achieved: { kind: 'success', label: 'Target achieved' } },
            experiments: {
              E1: { code: 'EXP-1', name: 'First', status: 'complete', planned_date: '2026-09-01', completed_date: '2026-10-01', hypothesis_verdict: 'confirmed',
                possible_results: [{ id: 'r1', next_experiment_ids: ['E2'] }], actual_outcome: { result_id: 'r1' } },
              E2: { code: 'EXP-2', name: 'Second', status: 'complete', planned_date: '2026-10-02', completed_date: '2026-10-11', hypothesis_verdict: 'refuted',
                possible_results: [{ id: 'r2', terminal: { type: 'target_achieved' } }], actual_outcome: { result_id: 'r2' } },
              E3: { code: 'EXP-3', name: 'Third', status: 'in_progress', planned_date: '2026-10-03' },
              E4: { code: 'EXP-4', name: 'Ahead of plan', status: 'in_progress', planned_date: '2026-10-20' },
              E5: { code: 'EXP-5', name: 'Planned', status: 'planned', planned_date: '2026-11-01' },
              E6: { code: 'EXP-6', name: 'Old', status: 'complete', completed_date: '2026-06-01', actual_outcome: { result_id: 'inconclusive', next_experiment_ids: [] } }
            } },
          { tid: 't_b', name: 'Tree B', experiments: {
              F1: { code: 'F-1', status: 'complete', completed_date: '2026-10-09', possible_results: [{ id: 'x', terminal: { type: 'conduct_fmea', label: 'To an FMEA' } }], actual_outcome: { result_id: 'x' } }
            } },
          { tid: 't_c', name: 'Tree C', experiments: { G1: { code: 'G-1', status: 'in_progress', planned_date: '2026-10-10' } } }
        ], activeTid: 't_a' }
      }
    },
    B1: { keyResults: [kr('KR5a', 'O5', 55)], kpis: [], kpiUpdates: [], stageGateSets: [], stageGates: [], boards: [], etbTrees: {} }
  };
  return { P, docs };
}
/* a pulled KPI on the host key result (objective H), over objective scores this quarter in R&D unless told otherwise */
function pk(id, statistic, pull, extra) {
  return Object.assign({ id, objectiveId: 'H', hostType: 'keyResult', hostId: 'KRH', groupId: null, isDefiner: true, name: id, targetType: 'statistical',
    statistic, direction: 'up', target: 80, unit: '%',
    pull: Object.assign({ v: 1, each: 'objective', measure: 'score', states: [], window: 'd30', follow: true, exclude: [] }, pull || {},
      { scope: Object.assign({ div: 'rd', quarter: 'current', proj: '', owner: '', narrow: '' }, (pull && pull.scope) || {}) }) }, extra || {});
}
let FX = fixture();
let SRC = null;
const source = () => (SRC = { portfolio: FX.P, docs: FX.docs, today: TODAY, todayIso: TISO });
C.setPullSource(() => SRC);
source();
const R = (k, opts) => C.pulledResult(k, SRC, opts);
const val = (k) => { const r = R(k, { fresh: true }); return r ? r.value : undefined; };
const ids = (r, pred) => r.items.filter(pred || ((x) => x.counts)).map((x) => x.id);
const reset = () => { FX = fixture(); source(); };

/* ---------------------------------------------------------------- objectives: scores and statistics */
{
  // R&D, current quarter (2026Q4): O1 90, O4 no score, O6 100, O2 mean(40, 60) = 50. Not H (holds it), O3 (2027Q1), O5 (biz), O9 (not loaded)
  const xs = [90, 100, 50];
  const r = R(pk('A', 'average'), { fresh: true });
  eq(r.items.map((x) => x.id), ['H', 'O1', 'O4', 'O6', 'O2'], 'objectives in division order, then objective order; O9 (no document here) and other kinds never listed');
  eq(ids(r), ['O1', 'O6', 'O2'], 'counted: the scored ones');
  eq(r.items.filter((x) => !x.counts).map((x) => [x.id, x.why, x.host]), [['H', 'host', true], ['O4', 'noScore', false]], 'its own objective is listed as the host; O4 waits with no score');
  ok(near(r.value, 80) && r.n === 3, 'average of 90, 100, 50 = 80');
  ok(near(val(pk('A', 'median')), 90), 'median 90');
  ok(near(val(pk('A', 'min')), 50) && near(val(pk('A', 'max')), 100), 'min 50, max 100');
  ok(near(val(pk('A', 'sum')), 240), 'total 240');
  ok(near(val(pk('A', 'range')), 50), 'range 50');
  const mu = 80, sd = Math.sqrt(((90 - mu) ** 2 + (100 - mu) ** 2 + (50 - mu) ** 2) / 2);
  ok(near(val(pk('A', 'stddev')), sd), 'standard deviation (sample) ' + sd.toFixed(3));
  ok(near(val(pk('A', 'cv')), 100 * sd / mu), 'CV = sd / mean, in %');
  ok(near(C.computeStat('sum', xs), 240), 'computeStat knows sum');
  /* thresholds: strictly above / below */
  ok(val(pk('A', 'countAbove', null, { threshold: 90 })) === 1, 'count above 90: only 100 (strict)');
  ok(val(pk('A', 'countAbove', null, { threshold: 89.9 })) === 2, 'count above 89.9: 90 and 100');
  ok(val(pk('A', 'countBelow', null, { threshold: 90 })) === 1, 'count below 90: only 50');
  ok(near(val(pk('A', 'shareAbove', null, { threshold: 60 })), 200 / 3), 'share above 60: two of three');
  ok(near(val(pk('A', 'shareBelow', null, { threshold: 60 })), 100 / 3), 'share below 60: one of three');
  ok(val(pk('A', 'countAbove', null, { threshold: '' })) === 3, 'a missing threshold reads 0');
  const hits = R(pk('A', 'countBelow', null, { threshold: 95 }), { fresh: true });
  eq(hits.items.filter((x) => x.hit).map((x) => x.id), ['O1', 'O2'], 'the items past the threshold are flagged (hit)');
  ok(hits.k === 2 && hits.thr === 95, 'k and the threshold travel with the result');
  ok(val(pk('A', 'bogus')) !== undefined && near(val(pk('A', 'bogus')), 80), 'an unknown statistic reads as the kind\'s first (average)');
}

/* ---------------------------------------------------------------- which work */
{
  ok(near(val(pk('A', 'average', { scope: { div: 'D2' } })), 50), 'one division: Electrolyzer, this quarter: O2 only');
  ok(near(val(pk('A', 'average', { scope: { div: 'D2', quarter: '' } })), 60), 'any quarter: O2 50 and O3 70');
  ok(near(val(pk('A', 'average', { scope: { div: 'D2', quarter: 'next' } })), 70), 'next quarter: O3 (2027Q1)');
  ok(near(val(pk('A', 'average', { scope: { quarter: '2027Q1' } })), 70), 'a fixed quarter');
  ok(near(val(pk('A', 'average', { scope: { proj: 'I1' } })), 70), 'one project (I1): O1 90 and O2 50');
  ok(near(val(pk('A', 'average', { scope: { owner: 'erin@x' } })), 70), 'one owner, any case: O1 and O2');
  /* older records hold the owner as one email, not a list (the live portfolio does) */
  FX.P.objectives.find((o) => o.id === 'O2').owner = ' ERIN@x ';
  FX.P.objectives.find((o) => o.id === 'O1').owner = 'Erin@X';
  source();
  ok(near(val(pk('A', 'average', { scope: { owner: 'erin@x' } })), 70), 'an owner held as one email still matches, in any case, spaces trimmed: O1 and O2');
  ok(near(val(pk('A', 'average', { scope: { owner: ' ERIN@X ' } })), 70), 'the scope\'s owner is trimmed and read in any case too');
  ok(near(val(pk('A', 'average', { scope: { owner: 'maya@x' } })), 100), 'a list beside them still works: O6');
  reset();
  ok(near(val(pk('A', 'average', { scope: { div: 'biz' } })), 55), 'every business division: O5');
  const all = R(pk('A', 'average', { scope: { div: 'all' } }), { fresh: true });
  eq(all.items.map((x) => x.id), ['H', 'O1', 'O4', 'O6', 'O2', 'O5'], '"all": every division, R&D and business, in division order');
  ok(near(all.value, 73.75), '"all": 90, 100, 50 and the business division\'s O5 55 = 73.75');
  ok(near(val(pk('A', 'average', { scope: { div: '' } })), 73.75), 'no division given: every division');
  ok(near(val(pk('A', 'average', { scope: { div: 'B1' } })), 55), 'one business division from an R&D host');
  ok(val(pk('A', 'average', { scope: { div: 'D9' } })) === null, 'a division whose document isn\'t loaded: nothing to pull, no value');
  /* left out by hand, or only the picked ones */
  const ex = R(pk('A', 'average', { exclude: ['O1'] }), { fresh: true });
  ok(near(ex.value, 75) && ex.items.find((x) => x.id === 'O1').why === 'hand' && ex.items.find((x) => x.id === 'O1').hand === true, 'left out by hand: O1 listed, not counted (75)');
  const only = R(pk('A', 'average', { follow: false, items: ['O2', 'O6'] }), { fresh: true });
  ok(near(only.value, 75), 'a picked list: O2 and O6 only (75)');
  eq(only.items.filter((x) => x.why === 'notPicked').map((x) => x.id), ['O1', 'O4'], 'the rest listed as not picked (the host stays the host)');
  ok(near(val(pk('A', 'average', { follow: false, items: ['O2'], exclude: ['O2'] })), 50), 'with a picked list, exclude is ignored');
  ok(near(val(pk('A', 'average', { follow: false })), 80), 'follow false without a list: every match (an older record)');
}

/* ---------------------------------------------------------------- business units: any division, of any kind */
{
  // Ops (order 0): Electrolyzer (R&D) and Business Development (business); Tech (order 1): Fuel Cell
  FX.P.units = [{ id: 'U2', name: 'Tech', order: 1 }, { id: 'U1', name: 'Ops', order: 0 }];
  FX.P.divisions[0].unitId = 'U2'; FX.P.divisions[1].unitId = 'U1'; FX.P.divisions[2].unitId = 'U1';
  source();
  const u1 = R(pk('A', 'average', { scope: { div: 'unit:U1' } }), { fresh: true });
  eq(u1.items.map((x) => x.id), ['O2', 'O5'], 'a unit: every division in it, R&D and business alike');
  ok(near(u1.value, 52.5), 'Ops: O2 50 and O5 55');
  ok(near(val(pk('A', 'average', { scope: { div: 'unit:U2' } })), 95), 'Tech: O1 90 and O6 100 (the host never counts)');
  ok(val(pk('A', 'average', { scope: { div: 'unit:NOPE' } })) === null, 'a unit nobody is in: nothing to pull');
  eq(R(pk('A', 'average', { scope: { div: 'all' } }), { fresh: true }).items.map((x) => x.id), ['O2', 'O5', 'H', 'O1', 'O4', 'O6'], 'unit order first (Ops 0, Tech 1), then division order');
  eq(R(pk('A', 'average'), { fresh: true }).items.map((x) => x.id), ['O2', 'H', 'O1', 'O4', 'O6'], 'every R&D division: in unit order too');
  FX.P.divisions[1].unitId = ''; source();
  eq(R(pk('A', 'average', { scope: { div: 'all' } }), { fresh: true }).items.map((x) => x.id), ['O5', 'H', 'O1', 'O4', 'O6', 'O2'], 'a division in no unit comes after every unit');
  FX.P.units = [{ id: 'U2', name: 'Tech' }, { id: 'U1', name: 'Ops' }]; FX.P.divisions[1].unitId = 'U1'; source();
  eq(R(pk('A', 'average', { scope: { div: 'all' } }), { fresh: true }).items.map((x) => x.id), ['H', 'O1', 'O4', 'O6', 'O2', 'O5'], 'units without an order: their place in the list (Tech, then Ops)');
  reset();
}

/* ---------------------------------------------------------------- statuses */
{
  const st = R(pk('S', 'share', { measure: 'status' }), { fresh: true });
  eq(st.items.filter((x) => x.counts).map((x) => [x.id, x.state]), [['O1', 'on-track'], ['O6', 'on-track'], ['O2', 'off-track']], 'objective status bands (80 / 65)');
  ok(near(st.value, 200 / 3) && st.k === 2 && st.n === 3, 'share on track (the default pick): two of three');
  ok(val(pk('S', 'count', { measure: 'status' })) === 2, 'count on track: 2');
  ok(val(pk('S', 'count', { measure: 'status', states: ['off-track', 'at-risk'] })) === 1, 'count off track or at risk: 1');
  ok(val(pk('S', 'share', { measure: 'status', scope: { div: 'D9' } })) === null, 'a share of nothing: no value');
  ok(val(pk('S', 'count', { measure: 'status', scope: { div: 'D9' } })) === null, 'a count of statuses over nothing: no value either (only dated happenings count to 0)');
  ok(near(val(pk('S', 'average', { measure: 'status' })), 200 / 3), 'a number statistic on a status reads as the status\'s first (share)');
}

/* ---------------------------------------------------------------- key results */
{
  // KRs of R&D Q4 objectives: KRH (the host: never), KR1a 90, KR6a 100, KR2a 40, KR2b 60
  const r = R(pk('K', 'average', { each: 'keyResult', measure: 'krScore' }), { fresh: true });
  eq(r.items.map((x) => [x.id, x.counts, x.why]), [['KRH', false, 'host'], ['KR1a', true, null], ['KR6a', true, null], ['KR2a', true, null], ['KR2b', true, null]], 'key results of the objectives in scope; its own key result never');
  ok(near(r.value, 72.5), 'average key result score 72.5');
  // pace: objectives Oct 1 to Dec 31, today Oct 13: elapsed = 12/91 = 13.2%; 90 and 100 are on track; 40 and 60 too (behind by < 10? no: ahead)
  const p = R(pk('K', 'count', { each: 'keyResult', measure: 'krPace' }), { fresh: true });
  eq(p.items.filter((x) => x.counts).map((x) => x.state), ['on-track', 'on-track', 'on-track', 'on-track'], 'every key result ahead of its objective\'s pace');
  FX.docs.D2.keyResults[0].progress = 0; source();
  const p2 = R(pk('K', 'count', { each: 'keyResult', measure: 'krPace', states: ['at-risk'] }), { fresh: true });
  ok(p2.value === 1 && p2.items.find((x) => x.id === 'KR2a').state === 'at-risk', 'a key result 13 points behind the line is at risk');
  reset();
}

/* ---------------------------------------------------------------- stage-gates and workstreams */
{
  // O1's gates: G1 on time; G2 7 days late; G3 overdue 10 days (Oct 3 to Oct 13); G4 not due; G5 no date; G6 4 days past its baseline
  const g = R(pk('G', 'average', { each: 'gate', measure: 'daysLate', scope: { div: 'D1' } }), { fresh: true });
  eq(g.items.map((x) => [x.id, x.counts ? x.num : x.why]), [['G2', 7], ['G3', 10], ['G1', 0], ['G6', 4], ['G4', 'notDue'], ['G5', 'noDate']], 'gates in planned order, undated last; waiting ones say why');
  ok(near(g.value, 21 / 4), 'average days late over the gates due so far: (0 + 7 + 10 + 4) / 4');
  ok(val(pk('G', 'countAbove', { each: 'gate', measure: 'daysLate', scope: { div: 'D1' } }, { threshold: 5 })) === 2, 'gates more than 5 days late: G2 and G3');
  const ot = R(pk('G', 'share', { each: 'gate', measure: 'onTime', scope: { div: 'D1' } }), { fresh: true });
  eq(ot.items.filter((x) => x.counts).map((x) => [x.id, x.state]), [['G2', 'late'], ['G3', 'overdue'], ['G1', 'ontime'], ['G6', 'late']], 'passed on time, passed late (against the baseline when there is one), overdue');
  ok(near(ot.value, 25), 'share passed on time: 1 of 4');
  ok(val(pk('G', 'count', { each: 'gate', measure: 'onTime', states: ['overdue'], scope: { div: 'D1' } })) === 1, 'count overdue: 1');
  ok(val(pk('G', 'count', { each: 'gate', measure: 'onTime', scope: { div: 'D1', narrow: 'WS2' } })) === 0, 'narrowed to Workstream 2: G3 overdue only, none on time');
  eq(R(pk('G', 'count', { each: 'gate', measure: 'onTime', scope: { div: 'D1', narrow: 'WS2' } }), { fresh: true }).items.map((x) => x.id), ['G3', 'G4', 'G5'], 'only that workstream\'s gates');
  /* workstreams: WS1 3 of 3 passed (G1, G2, G6) = 100; WS2 0 of 3 = 0 */
  const w = R(pk('W', 'min', { each: 'workstream', measure: 'wsShare', scope: { div: 'D1' } }), { fresh: true });
  eq(w.items.map((x) => [x.id, x.num]), [['WS1', 100], ['WS2', 0]], 'each workstream\'s share of gates passed');
  ok(w.value === 0, 'the weakest workstream: 0');
  /* objective gate health: the weakest workstream, per objective */
  ok(val(pk('H', 'average', { measure: 'health', scope: { div: 'D1' } })) === 0, 'O1\'s gate health is its weakest workstream (0); the others have none');
  eq(R(pk('H', 'average', { measure: 'health', scope: { div: 'D1' } }), { fresh: true }).items.filter((x) => !x.counts && !x.host).map((x) => x.why), ['noWorkstreams', 'noWorkstreams'], 'no workstreams: waiting');
  /* gate readiness from its targets */
  FX.docs.D1.kpis.push({ id: 'T1', objectiveId: 'O1', hostType: 'stageGate', hostId: 'G4', name: 'Thing', targetType: 'demonstration', direction: 'up', target: 10, unit: '' });
  FX.docs.D1.kpiUpdates.push({ id: 'u1', kpiId: 'T1', value: 5, timestamp: 1 });
  source();
  const rd = R(pk('R', 'average', { each: 'gate', measure: 'gateScore', scope: { div: 'D1' } }), { fresh: true });
  eq(rd.items.filter((x) => x.counts).map((x) => [x.id, x.num]), [['G4', 50]], 'readiness: G4 at 50 (5 of 10); gates without targets wait');
  reset();
}

/* ---------------------------------------------------------------- kanban tiles */
{
  const T = (measure, statistic, extra) => pk('T', statistic, Object.assign({ each: 'tile', measure, scope: { div: 'D1' } }, extra || {}));
  const fin = R(T('finished', 'share'), { fresh: true });
  eq(fin.items.map((x) => x.id), ['BRD/t1', 'BRD/t2', 'BRD/t3', 'BRD/t4', 'BRD/t5', 'BRD/t6', 'BRD/t7', 'BRD/t8', 'BRD/t9', 'BRD/t10'], 'every tile of the objectives\' boards, board/tile ids');
  ok(fin.items.find((x) => x.id === 'BRD/t8').why === 'parked', 'a parked tile waits');
  ok(near(fin.value, 500 / 9) && fin.n === 9 && fin.k === 5, 'share finished: 5 of the 9 placed (t1, t2, t3, t9, t10)');
  ok(val(T('finished', 'count', { states: ['open'] })) === 4, 'count not finished: 4');
  // tileHealth: L1 limit 10 days: t4 12 days breached; t5 8 days at risk (>= 80%); t6 2 days on track. L2: past its deadline, breached
  const sh = R(T('stageHealth', 'count', { states: ['breached'] }), { fresh: true });
  eq(sh.items.filter((x) => x.counts).map((x) => [x.id, x.state]), [['BRD/t4', 'breached'], ['BRD/t5', 'at-risk'], ['BRD/t6', 'on-track'], ['BRD/t7', 'breached']], 'stage health of the tiles still in a stage');
  ok(sh.value === 2, 'breached: 2');
  ok(sh.items.find((x) => x.id === 'BRD/t1').why === 'finished', 'finished tiles have no stage clock: waiting (finished)');
  eq(R(T('daysInStage', 'max'), { fresh: true }).items.filter((x) => x.counts).map((x) => x.num), [12, 8, 2, 1], 'days in the current stage');
  ok(val(pk('T', 'countAbove', { each: 'tile', measure: 'daysInStage', scope: { div: 'D1' } }, { threshold: 7 })) === 2, 'more than 7 days in a stage: 2');
  // finished within a window: t1 Oct 10 (3 days), t10 Oct 12 (1 day), t2 Sep 23 (20 days), t3 Aug 14 (60 days), t9 undated
  const w30 = R(T('finishedIn', 'count'), { fresh: true });
  ok(w30.value === 3, 'finished in the last 30 days: t1, t2, t10');
  eq(w30.items.filter((x) => !x.counts).map((x) => [x.id, x.why]), [['BRD/t3', 'beforeWindow'], ['BRD/t4', 'notFinished'], ['BRD/t5', 'notFinished'], ['BRD/t6', 'notFinished'], ['BRD/t7', 'notFinished'], ['BRD/t8', 'parked'], ['BRD/t9', 'noFinishDate']], 'the rest wait, with why');
  ok(val(T('finishedIn', 'count', { window: 'd7' })) === 2, 'last 7 days: t1 and t10');
  ok(val(T('finishedIn', 'count', { window: 'd90' })) === 4, 'last 90 days: t3 too');
  ok(val(T('finishedIn', 'count', { window: 'quarter' })) === 2, 'this quarter so far (from Oct 1): t1 and t10');
  ok(near(val(T('finishedIn', 'perWeek')), 3 / (30 / 7)), 'per week: 3 in 30 days');
  ok(near(val(T('finishedIn', 'perWeek', { window: 'quarter' })), 2 / (13 / 7)), 'per week this quarter: 2 in 13 days (Oct 1 to 13)');
  ok(val(T('finishedIn', 'count', { scope: { div: 'D2' } })) === 0, 'a count of dated happenings over nothing is 0, not empty');
  const dtf = R(T('daysToFinish', 'average'), { fresh: true });
  eq(dtf.items.filter((x) => x.counts).map((x) => [x.id, x.num]), [['BRD/t1', 20], ['BRD/t2', 22]], 'days to finish, for tiles finished in the window with a start date');
  ok(dtf.items.find((x) => x.id === 'BRD/t10').why === 'noStart', 'no start date: waiting');
  ok(near(dtf.value, 21), 'average 21 days');
  ok(val(T('finished', 'share', { scope: { div: 'D1', narrow: 'NOPE' } })) === null, 'narrowed to a board that isn\'t there: nothing');
}

/* ---------------------------------------------------------------- experiments and logic trees */
{
  const E = (measure, statistic, extra) => pk('E', statistic, Object.assign({ each: 'experiment', measure, scope: { div: 'D2' } }, extra || {}));
  const all = R(E('expStatus', 'count'), { fresh: true });
  eq(all.items.map((x) => x.id), ['O2:t_a:E1', 'O2:t_a:E2', 'O2:t_a:E3', 'O2:t_a:E4', 'O2:t_a:E5', 'O2:t_a:E6', 'O2:t_b:F1', 'O2:t_c:G1'], 'every experiment of every tree, objective:tree:experiment');
  ok(all.value === 3, 'in progress (the default pick): E3, E4, G1');
  ok(val(E('expStatus', 'count', { states: ['complete'] })) === 4, 'complete: E1, E2, E6, F1');
  ok(val(E('concluded', 'count')) === 3, 'concluded in the last 30 days: E1 (Oct 1), E2 (Oct 11), F1 (Oct 9)');
  ok(val(E('concluded', 'count', { window: 'd7' })) === 2, 'last 7 days: E2 and F1');
  const hy = R(E('hypothesis', 'share'), { fresh: true });
  eq(hy.items.filter((x) => x.counts).map((x) => [x.id, x.state, x.det.inconclusive]), [['O2:t_a:E1', 'confirmed', false], ['O2:t_a:E2', 'refuted', false], ['O2:t_a:E6', 'none', true], ['O2:t_b:F1', 'none', false]], 'hypothesis verdicts of the concluded ones');
  ok(near(hy.value, 25), 'share confirmed: 1 of 4');
  const dr = R(E('daysRunning', 'max'), { fresh: true });
  eq(dr.items.filter((x) => x.counts).map((x) => [x.id, x.num]), [['O2:t_a:E3', 10], ['O2:t_c:G1', 3]], 'days running since the planned start');
  ok(dr.items.find((x) => x.id === 'O2:t_a:E4').why === 'notStarted', 'in progress ahead of its planned start: waiting (notStarted)');
  ok(dr.items.find((x) => x.id === 'O2:t_a:E5').why === 'notRunning', 'planned: not running');
  ok(val(E('expStatus', 'count', { scope: { div: 'D2', narrow: 'O2:t_b' } })) === 0 && R(E('expStatus', 'count', { scope: { div: 'D2', narrow: 'O2:t_b' } }), { fresh: true }).items.length === 1, 'narrowed to one tree');
  const tr = R(pk('Z', 'count', { each: 'tree', measure: 'treeOutcome', scope: { div: 'D2' } }), { fresh: true });
  eq(tr.items.map((x) => [x.id, x.state, x.det.end && x.det.end.label]), [['O2:t_a', 'success', 'Target achieved'], ['O2:t_b', 'pause', 'To an FMEA'], ['O2:t_c', 'open', null]], 'where each tree ended: followed from its root through the recorded outcomes');
  ok(tr.value === 1, 'ended at the target: 1');
  eq(C.pullTreeEnd({ experiments: { A: { actual_outcome: { result_id: 'other', next_experiment_ids: ['B'] } }, B: { possible_results: [{ id: 'q', terminal: { type: 'halt' } }], actual_outcome: { result_id: 'q' }, code: 'B-1' } } }),
    { kind: 'stop', type: 'halt', label: 'halt', at: 'B-1' }, 'an "other" outcome follows its own next experiment; an unknown terminal halts');
  ok(C.pullTreeEnd({ experiments: { A: { possible_results: [{ id: 'r', next_experiment_ids: ['B'] }], actual_outcome: { result_id: 'r' } }, B: {} } }) === null, 'still open: the path stops at an experiment with no outcome');
}

/* ---------------------------------------------------------------- the KPI in the scores */
{
  const k = pk('KA', 'average', null, { target: 100 });
  FX.docs.D1.kpis.push(k); source();
  const em = C.withPortfolio(FX.P, FX.docs);
  const pp = C.kpiScoreParts(k, FX.docs.D1.kpis, em);
  ok(near(pp.score, 80) && near(pp.raw, 80) && pp.partial === false, 'scored like a statistical KPI: 80 against 100');
  ok(near(C.keyResultScore('KRH', em), 80), 'its key result takes it');
  ok(near(C.objectiveScore('H', em), 80), 'and its objective');
  k.readCount = 20;
  FX.docs.D1.kpiUpdates.push({ id: 'x1', kpiId: 'KA', value: 1, timestamp: 5 }); source();
  const pp2 = C.kpiScoreParts(k, FX.docs.D1.kpis, C.withPortfolio(FX.P, FX.docs));
  ok(near(pp2.score, 80) && pp2.partial === false, 'never discounted, never read from posted readings (a stray readCount and reading change nothing)');
  /* a gate target at 100 passes the gate */
  const gk = { id: 'GT', objectiveId: 'O1', hostType: 'stageGate', hostId: 'G4', name: 'Tiles finished', targetType: 'statistical', statistic: 'share', direction: 'up', target: 100, unit: '%',
    pull: { v: 1, each: 'tile', measure: 'finished', states: ['finished'], window: 'd30', scope: { div: 'D1', quarter: '', proj: '', owner: '', narrow: 'BRD' }, follow: true, exclude: [] } };
  FX.docs.D1.kpis.push(gk); source();
  ok(near(C.stageGateScore('G4', C.withPortfolio(FX.P, FX.docs)), 500 / 9) && !C.gateAtTarget('G4', C.withPortfolio(FX.P, FX.docs)), 'a gate target pulled from the board: 5 of 9, not at target');
  FX.docs.D1.boards[0].tiles.forEach((t) => { if (t.col) { t.col = 'c3'; t.enteredCol = t.enteredCol || '2026-10-13'; } }); source();
  ok(C.gateAtTarget('G4', C.withPortfolio(FX.P, FX.docs)), 'every tile finished: the gate is at target (and auto-passes where the apps pass gates)');
  reset();
}

/* ---------------------------------------------------------------- loops, sources and caching */
{
  /* two objectives each pulling the other's score: never itself, and a loop reads no value inside it */
  FX.P.objectives.push({ id: 'X', divisionId: 'D2', quarter: '2026Q4', statement: 'X', order: 9 });
  FX.docs.D2.keyResults.push({ id: 'KRX', objectiveId: 'X', statement: 'X KR', trackingType: 'kpi' });
  const a = pk('LA', 'average', { scope: { div: 'rd' } }, { target: 50 });
  const b = Object.assign(pk('LB', 'average', { scope: { div: 'rd' } }, { target: 100 }), { objectiveId: 'X', hostId: 'KRX' });
  FX.docs.D1.kpis.push(a); FX.docs.D2.kpis.push(b); source();
  let threw = false, va = null, vb = null;
  try { va = C.pulledValue(a, SRC); vb = C.pulledValue(b, SRC); } catch (e) { threw = true; }
  ok(!threw && va != null && vb != null && isFinite(va) && isFinite(vb), 'a loop between two objectives settles: ' + (va && va.toFixed(2)) + ', ' + (vb && vb.toFixed(2)));
  // a (target 50) reads O1 90, O6 100, O2 50 and X, whose KR holds b; inside that read b meets a again, which has no value
  // there, so H waits and b = mean(90, 100, 50) = 80, X = 80, a = 80. Read from b's side: a = 80 without X, scores 100,
  // so H = 100 and b = mean(100, 90, 100, 50) = 85.
  ok(near(va, 80) && near(vb, 85), 'the inner read of a loop has no value, so each side reads the other without itself');
  ok(near(C.pulledValue(a, SRC), va) && near(C.pulledValue(b, SRC), vb), 'and reads the same again (results across a loop are worked out afresh, not kept half-done)');
  reset();
}
{
  /* the page's source wins over the map a caller hands in; results are kept per source object */
  const k = pk('C1', 'average');
  const em = C.withPortfolio(FX.P, { D2: FX.docs.D2 });               // a narrower map, as Execution's selected division
  ok(near(C.effValue(k, [k], em), 80), 'the page\'s documents, not the map handed in (the KPI\'s value as every score reads it)');
  const before = C.pulledValue(k, SRC);
  FX.docs.D2.keyResults[0].progress = 100;                              // change without a new source: kept
  ok(near(C.pulledValue(k, SRC), before), 'kept while the source is the same object');
  ok(near(C.pulledResult(k, SRC, { fresh: true }).value, (90 + 100 + 80) / 3), 'fresh: worked out again');
  source();
  ok(near(C.pulledValue(k, SRC), (90 + 100 + 80) / 3), 'a new source (the next change): worked out again');
  C.setPullSource(null);
  const m = C.withPortfolio(FX.P, FX.docs);
  Object.defineProperty(m, '__pullSrc', { value: { portfolio: FX.P, docs: FX.docs, today: TODAY, todayIso: TISO }, enumerable: false });
  ok(near(C.effValue(k, [k], m), (90 + 100 + 80) / 3), 'no page source: the map handed in (with its own source when it carries one)');
  const m2 = C.withPortfolio(FX.P, FX.docs);
  const v2 = C.effValue(k, [k], m2);
  ok(v2 === null || isFinite(v2), 'no source at all: the map and today\'s date (the Hub, the broker): ' + v2);
  ok(Object.keys(m2).indexOf('__pullSrc') < 0, 'what it keeps on the map is not enumerable (documents never carry it)');
  C.setPullSource(() => SRC);
  reset();
}
{
  /* odd records never throw */
  const odd = [pk('Q1', 'average', { each: 'nope', measure: 'nope' }), pk('Q2', 'average', { each: 'tile', measure: 'score' }), { id: 'Q3', pull: 'x' }, { id: 'Q4' }, null];
  let threw = false; const vs = [];
  try { odd.forEach((k) => vs.push(C.pulledValue(k, SRC))); } catch (e) { threw = true; }
  ok(!threw && vs.every((v) => v === null), 'unknown measures, a measure on the wrong kind of work, no pull: no value, no throw');
  eq([C.pullDayOfIso('2026-10-13'), C.pullIsoOfDay(TODAY), C.pullDayOfIso(''), C.pullIsoOfDay(null)], [TODAY, TISO, null, ''], 'day counts and ISO dates');
  /* the catalogue agrees with itself */
  const kinds = { number: 1, state: 1, event: 1 };
  ok(Object.keys(C.PULL_MEASURES).every((m) => kinds[C.PULL_MEASURES[m][1]] && C.PULL_STATS[C.PULL_MEASURES[m][1]].length), 'every measure has a kind with statistics');
  ok(Object.keys(C.PULL_MEASURES).filter((m) => C.PULL_MEASURES[m][1] === 'state').every((m) => C.PULL_STATES[m] && C.PULL_STATES[m][1].every((x) => C.PULL_STATES[m][0].indexOf(x) >= 0)), 'every status reading lists its states and a default pick among them');
  eq(Object.keys(C.PULL_MEASURES).filter((m) => ['order', 'shipment', 'payment'].indexOf(C.PULL_MEASURES[m][0]) < 0).length, 20, 'twenty readings over seven kinds of work');
}
{
  /* customer orders as a source (November 9, Patch 3). Today is Tue Oct 13, 2026. Worked by hand:
     o1 PO-1036 (taken by OS, delivered by OT): PO Tue Sep 1, answered Wed Sep 2 (1 working day), shipped all Sep 29
        against Sep 30, invoiced $2,000 due Oct 31, paid Oct 20
     o2 PO-1043: PO Thu Oct 1, answered Tue Oct 6 (Oct 2, 5, 6: 3 working days), asked Dec 11 (a need date) and
        agreed Dec 18, not accepted: held to Dec 11; shipped 1 stack and 5 spares Dec 10 (on time), 1 stack Dec 14
        (late); $186,500 invoiced, due Oct 10, $100,000 paid Oct 5: unpaid past due
     o3 PO-1044 (taken by OS2): PO Mon Oct 12, not answered: 1 working day so far, waiting
     o4 PO-1045: cancelled, never counts
     o5 PO-1046: a catalog order, no agreement needed
     o6 PO-1047: PO Wed Sep 30, not answered: 9 working days so far, late
     o7 PO-1048 (taken by OS3; its agreement needs the CTO's approval): PO Fri Oct 9, answered Mon Oct 12, the
        approval waits: 2 working days so far, waiting
     o8 PO-1049 (the same): PO Tue Sep 1, answered Wed Sep 2, approved Tue Sep 8: 5 working days, late
     o9 PO-1050: PO Wed Sep 2, agreed Thu Sep 3 (1 working day), then a change reopened it: the first agreement
        counts, within
     o10 PO-1051 (delivered by OT2): a custom item, two 32-cell stacks made to order, and a spares kit of 4, all
        shipped Oct 9: 2 units (a custom item is a unit, the kit is not) */
  const D_ = day;
  const step = (extra) => [Object.assign({ id: 'agree', done: 'answer' }, extra || {})];
  const ORDERS = { v: 1, seq: 1047, processes: {}, orders: {
    o1: { id: 'o1', no: 1036, customer: 'Ridgeline Power', salesObjectiveId: 'OS', deliveringObjectiveId: 'OT', receivedOn: D_('2026-09-01'), shipBy: D_('2026-09-30'), firmness: 'want',
      lines: [{ id: 'l1', productId: 'P1', qty: 2, unitPrice: 1000 }], steps: step(), agreement: { answer: 'agree', on: D_('2026-09-02'), shipOn: D_('2026-09-30') },
      shipments: [{ id: 's1', on: D_('2026-09-29'), lines: [{ lineId: 'l1', qty: 2 }] }], invoice: { amount: 2000, on: D_('2026-10-01'), dueOn: D_('2026-10-31') }, payments: [{ id: 'p1', on: D_('2026-10-20'), amount: 2000 }] },
    o2: { id: 'o2', no: 1043, customer: 'Ridgeline Power', salesObjectiveId: 'OS', deliveringObjectiveId: 'OT', receivedOn: D_('2026-10-01'), shipBy: D_('2026-12-11'), firmness: 'need',
      lines: [{ id: 'l1', productId: 'P1', qty: 2, unitPrice: 93000 }, { id: 'l2', desc: 'Spares kit', qty: 5, unitPrice: 100 }], steps: step(), agreement: { answer: 'deviate', on: D_('2026-10-06'), shipOn: D_('2026-12-18'), customer: null },
      shipments: [{ id: 's2', on: D_('2026-12-10'), lines: [{ lineId: 'l1', qty: 1 }, { lineId: 'l2', qty: 5 }] }, { id: 's3', on: D_('2026-12-14'), lines: [{ lineId: 'l1', qty: 1 }] }],
      invoice: { amount: 186500, on: D_('2026-10-02'), dueOn: D_('2026-10-10') }, payments: [{ id: 'p2', on: D_('2026-10-05'), amount: 100000 }] },
    o3: { id: 'o3', no: 1044, customer: 'Bluefin Hydrogen', salesObjectiveId: 'OS2', deliveringObjectiveId: 'OT', receivedOn: D_('2026-10-12'), shipBy: null, firmness: 'tentative',
      lines: [{ id: 'l1', productId: 'P2', qty: 1, unitPrice: 500 }], steps: step(), agreement: null, shipments: [], payments: [] },
    o4: { id: 'o4', no: 1045, customer: 'Juniper Grid', salesObjectiveId: 'OS', deliveringObjectiveId: 'OT', receivedOn: D_('2026-10-02'), lines: [{ id: 'l1', productId: 'P1', qty: 1, unitPrice: 999 }], steps: step(), cancelled: { at: 1, reason: 'Withdrawn' }, shipments: [], payments: [] },
    o5: { id: 'o5', no: 1046, customer: 'Tamarack Energy', salesObjectiveId: 'OS', deliveringObjectiveId: 'OT', receivedOn: D_('2026-10-07'), lines: [{ id: 'l1', productId: 'P2', qty: 3, unitPrice: 100 }], steps: step({ skipCatalog: true }), requirements: [], agreement: null, shipments: [], payments: [] },
    o6: { id: 'o6', no: 1047, customer: 'Sawtooth H2 Hub', salesObjectiveId: 'OS', deliveringObjectiveId: 'OT', receivedOn: D_('2026-09-30'), lines: [{ id: 'l1', productId: 'P1', qty: 1, unitPrice: 700 }], steps: step(), agreement: null, shipments: [], payments: [] },
    o7: { id: 'o7', no: 1048, customer: 'Juniper Grid', salesObjectiveId: 'OS3', deliveringObjectiveId: 'OT', receivedOn: D_('2026-10-09'), lines: [{ id: 'l1', productId: 'P3', qty: 1, unitPrice: 10 }], steps: step({ approver: { kind: 'cto' } }),
      agreement: { answer: 'deviate', on: D_('2026-10-12'), shipOn: null, approval: { state: 'waiting' } }, shipments: [], payments: [] },
    o8: { id: 'o8', no: 1049, customer: 'Juniper Grid', salesObjectiveId: 'OS3', deliveringObjectiveId: 'OT', receivedOn: D_('2026-09-01'), lines: [{ id: 'l1', productId: 'P3', qty: 1, unitPrice: 10 }], steps: step({ approver: { kind: 'cto' } }),
      agreement: { answer: 'agree', on: D_('2026-09-02'), approval: { state: 'approved', on: D_('2026-09-08'), by: 'cto@x' } }, shipments: [], payments: [] },
    o9: { id: 'o9', no: 1050, customer: 'Juniper Grid', salesObjectiveId: 'OS3', deliveringObjectiveId: 'OT', receivedOn: D_('2026-09-02'), lines: [{ id: 'l1', productId: 'P3', qty: 1, unitPrice: 10 }], steps: step(),
      pastAgreements: [{ answer: 'agree', on: D_('2026-09-03') }], agreement: null, shipments: [], payments: [] },
    o10: { id: 'o10', no: 1051, customer: 'Juniper Grid', salesObjectiveId: 'OS4', deliveringObjectiveId: 'OT2', receivedOn: D_('2026-09-02'), steps: step(), agreement: null, payments: [],
      lines: [{ id: 'l1', custom: true, desc: '32-cell stack, custom manifold', qty: 2, unitPrice: 120000, note: 'Manifold per drawing RP-M-12' }, { id: 'l2', desc: 'Spares kit', qty: 4, unitPrice: 100 }],
      shipments: [{ id: 's10', on: D_('2026-10-09'), lines: [{ lineId: 'l1', qty: 2 }, { lineId: 'l2', qty: 4 }] }] }
  } };
  const SO = Object.assign({}, SRC || {}, { portfolio: (SRC && SRC.portfolio) || {}, docs: (SRC && SRC.docs) || {}, today: TODAY, todayIso: TISO, orders: ORDERS });
  const ok_ = (k) => C.pulledResult(k, SO);
  const ord = (id, stat, pull, objId) => pk(id, stat, pull, { objectiveId: objId || 'OS' });
  const sc = (orders, quarter, product) => ({ orders: orders, quarter: quarter == null ? '' : quarter, product: product || '' });
  let r = ok_(ord('B1', 'sum', { each: 'order', measure: 'booked', scope: sc('taken', '2026Q4') }));
  eq([r.value, r.n, r.items.map((x) => x.name)], [186800, 2, ['PO-1043 · Ridgeline Power', 'PO-1046 · Tamarack Energy']], 'booked this quarter by the objective that takes them: $186,500 and $300, the cancelled order left out');
  r = ok_(ord('B2', 'sum', { each: 'order', measure: 'booked', scope: sc('taken', '') }));
  eq(r.value, 189500, 'booked, any quarter: $2,000 + $186,500 + $300 + $700');
  eq(ok_(ord('B3', 'sum', { each: 'order', measure: 'booked', scope: sc('all', '', 'P2') })).value, 800, 'a product: the orders with a line of it, whoever takes them ($500 and $300)');
  r = ok_(ord('A1', 'share', { each: 'order', measure: 'agreedIn', states: ['within'], scope: sc('taken', '') }));
  eq([Math.round(r.value * 100) / 100, r.n, r.k, r.items.map((x) => x.id + ':' + (x.counts ? x.state : x.why))], [33.33, 3, 1, ['o1:within', 'o2:late', 'o5:noAgreement', 'o6:late']], 'agreed within 2 working days: 1 of 3 (PO-1043 took 3, PO-1047 has waited 9)');
  eq([r.items[1].det.wd, r.items[3].det.wd, r.items[3].det.open], [3, 9, true], 'the working days each took or has waited');
  eq(ok_(ord('A2', 'share', { each: 'order', measure: 'agreedIn', n: 3, states: ['within'], scope: sc('taken', '') })).k, 2, 'within 3 working days: PO-1043 is in time');
  r = ok_(ord('A3', 'share', { each: 'order', measure: 'agreedIn', states: ['within'], scope: sc('all', '') }));
  eq(r.items.find((x) => x.id === 'o3').why, 'notAnswered', 'not answered after 1 working day: waiting, not late');
  r = ok_(ord('A4', 'share', { each: 'order', measure: 'agreedIn', states: ['within'], scope: sc('taken', '') }, 'OS3'));
  eq(r.items.map((x) => x.id + ':' + (x.counts ? x.state : x.why)), ['o7:notAnswered', 'o8:late', 'o9:within'], 'agreed means its approval too, and the first agreement counts after a change reopens it');
  eq([r.items[0].det.pend, r.items[0].det.wd, r.items[1].det.wd, r.items[1].det.on, r.items[2].det.wd], ['approval', 2, 5, D_('2026-09-08'), 1], 'the approval waits 2 working days in; approved on the 5th; agreed on the 1st');
  eq(ok_(ord('A5', 'share', { each: 'order', measure: 'agreedIn', states: ['within'], scope: sc('taken', '') }, 'OS3')).value, 50, 'the waiting one doesn\'t count yet: 1 of 2');
  r = ok_(ord('S1', 'share', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: sc('delivered', '') }, 'OT'));
  eq([Math.round(r.value * 100) / 100, r.n, r.items.map((x) => x.id + ':' + x.state)], [66.67, 3, ['s1:ontime', 's2:ontime', 's3:late']], 'shipments on or before the date held to: 2 of 3 (the unaccepted Dec 18 doesn\'t count, Dec 11 does)');
  eq(ok_(ord('S2', 'count', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: sc('delivered', '') }, 'OT')).value, 2, 'counted, not shared');
  eq(ok_(ord('S3', 'share', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: sc('taken', '') }, 'OT')).n, 0, 'taken by: an objective that only delivers counts nothing');
  eq(ok_(ord('U1', 'sum', { each: 'shipment', measure: 'unitsShipped', scope: sc('delivered', '') }, 'OT')).value, 4, 'units shipped: 2 + 1 + 1 (the spares kit is not a unit)');
  eq(ok_(ord('C1', 'sum', { each: 'payment', measure: 'cash', scope: sc('taken', '2026Q4') })).value, 102000, 'cash collected this quarter: $2,000 on Oct 20 and $100,000 on Oct 5');
  r = ok_(ord('P1', 'share', { each: 'order', measure: 'paidInTerms', states: ['interms'], scope: sc('taken', '') }));
  eq([r.value, r.items.map((x) => x.id + ':' + (x.counts ? x.state : x.why))], [50, ['o1:interms', 'o2:late', 'o5:notInvoiced', 'o6:notInvoiced']], 'invoices paid within terms: PO-1036 paid by its due date, PO-1043 unpaid past it');
  eq(ok_(ord('X1', 'sum', { each: 'shipment', measure: 'unitsShipped', scope: sc('delivered', '') }, 'OT')).items.length, 3, 'one item per shipment');
  eq(ok_(ord('U2', 'sum', { each: 'shipment', measure: 'unitsShipped', scope: sc('delivered', '') }, 'OT2')).value, 2, 'units shipped: a custom item counts, the spares kit beside it does not');
  eq(ok_(ord('B4', 'sum', { each: 'order', measure: 'booked', scope: sc('taken', '') }, 'OS4')).value, 240400, 'order value: the custom stacks and the kit, $240,000 + $400');
  eq(C.pulledResult(ord('X2', 'sum', { each: 'order', measure: 'booked', scope: sc('taken', '') }), Object.assign({}, SO, { orders: null })).value, null, 'no Orders document (the Hub, the broker): no value');
  eq(ok_(ord('X3', 'sum', { each: 'order', measure: 'cash', scope: sc('taken', '') })).value, null, 'a measure on the wrong kind of item: no value');
  eq(Object.keys(C.PULL_MEASURES).filter((m) => ['order', 'shipment', 'payment'].indexOf(C.PULL_MEASURES[m][0]) >= 0).length, 30, 'thirty readings over orders, shipments and payments (six since November 9, fourteen since November 10; a spec value, one worked out, the units on the POs and seven made, shipped or delivered since November 14)');
}
{
  /* more readings over orders (November 10, row 4 of the canvas): the canvas's eight orders, as of Fri Dec 18, 2026.
     Every order is taken by OBJ-BD and delivered by OBJ-SE. Worked by hand (board 4.4):
       PO-1038 Ridgeline  $8,800   built to order  PO Thu Oct 1, agreed Fri Oct 2 (1 wd), held to Oct 30, shipped all Oct 29,
                                                   invoiced Nov 3 due Dec 3, paid Nov 4 (1 day)
       PO-1047 Tamarack   $12,400  from stock      PO Mon Oct 26, held to Fri Nov 20 (asked), 20 m² Nov 5 and 20 m² Nov 20,
                                                   invoiced Nov 24 due Dec 24, unpaid (not due)
       PO-1043 Ridgeline  $186,000 built to order  PO Tue Oct 27, agreed Fri Oct 30 (3 wd), held to Dec 11, shipped all Dec 11,
                                                   invoiced Dec 16 due Jan 15; Built and tested passed Dec 4 on its readings
       PO-1045 Sawtooth   $12,400  from stock      PO Mon Nov 2, held to Mon Nov 9, shipped Tue Nov 10 (1 wd late),
                                                   invoiced Nov 11 due Dec 11, paid Dec 14 (33 days, late)
       PO-1046 Larkspur   $121,500 built to order  PO Mon Nov 2, ASAP, agreed Fri Nov 6 (4 wd) to ship Jan 8, nothing shipped
       PO-1051 Sawtooth   $97,500  built to order  PO Thu Nov 5, agreed Fri Nov 6 (1 wd), held to Jan 15, nothing shipped
       PO-1049 Tamarack   $24,800  from stock      PO Mon Nov 9, held to Fri Nov 13, shipped Tue Nov 17 (2 wd late),
                                                   invoiced Nov 17 due Dec 17, unpaid: 1 day overdue
       PO-1044 Bluefin    $186,000 built to order  PO Tue Nov 10, agreed Thu Nov 12 (2 wd), held to Fri Dec 18 (today),
                                                   1 of 2 stacks shipped Dec 18, its Shipped gate moved to Tue Dec 22;
                                                   Built and tested marked by hand Dec 15 with cell voltage 1.91 V */
  const D_ = day, T_ = D_('2026-12-18');
  const BTO = (o) => [{ id: 'po', done: 'added', due: { from: 'po', n: 0, unit: 'wd' } }, { id: 'agree', done: 'answer', due: { from: 'po', n: 2, unit: 'wd' } },
    Object.assign({ id: 'build', done: 'manual', due: { from: 'ship', n: -5, unit: 'wd' } }, o.build || {}), Object.assign({ id: 'ship', done: 'shipped', due: { from: 'ship', n: 0, unit: 'wd' } }, o.ship || {}),
    { id: 'deliver', done: 'accepted', due: { from: 'ship', n: 5, unit: 'd' } }, { id: 'invoice', done: 'invoiced', due: { from: 'delivery', n: 0, unit: 'd' } }, { id: 'pay', done: 'paid', due: { from: 'invoice', n: 0, unit: 'd', terms: true } }];
  const FS = () => [{ id: 'po', done: 'added', due: { from: 'po', n: 0, unit: 'wd' } }, { id: 'agree', done: 'answer', skipCatalog: true, due: { from: 'po', n: 2, unit: 'wd' } },
    { id: 'pick', done: 'manual', due: { from: 'ship', n: -1, unit: 'wd' } }, { id: 'ship', done: 'shipped', due: { from: 'ship', n: 0, unit: 'wd' } },
    { id: 'deliver', done: 'accepted', due: { from: 'ship', n: 5, unit: 'd' } }, { id: 'invoice', done: 'invoiced', due: { from: 'delivery', n: 0, unit: 'd' } }, { id: 'pay', done: 'paid', due: { from: 'invoice', n: 0, unit: 'd', terms: true } }];
  const base = (id, no, cust, proc) => ({ id: id, no: no, customer: cust, salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-SE', processId: proc, terms: 30, requirements: [], payments: [], shipments: [] });
  const REQ = [{ id: 'r1', type: 'kpi', name: 'Stack power at rated current' }, { id: 'r2', type: 'kpi', name: 'Cell voltage at 2 A/cm²' }, { id: 'r3', type: 'passfail', name: 'Leak test at 42 bar' }];
  const inv = (on, amt, due) => ({ number: 'INV', amount: amt, on: D_(on), dueOn: D_(due) });
  const shp = (id, on, lineId, qty) => ({ id: id, on: D_(on), lines: [{ lineId: lineId, qty: qty }] });
  const O2 = {
    o1038: Object.assign(base('o1038', 1038, 'Ridgeline Power', 'built-to-order'), { receivedOn: D_('2026-10-01'), shipBy: D_('2026-10-30'), firmness: 'want',
      lines: [{ id: 'l1', desc: '4 test articles', qty: 4, unitPrice: 2200 }], agreement: { answer: 'agree', on: D_('2026-10-02'), shipOn: D_('2026-10-30') },
      shipments: [shp('s38', '2026-10-29', 'l1', 4)], invoice: inv('2026-11-03', 8800, '2026-12-03'), payments: [{ id: 'p38', on: D_('2026-11-04'), amount: 8800 }] }),
    o1047: Object.assign(base('o1047', 1047, 'Tamarack Energy', 'from-stock'), { receivedOn: D_('2026-10-26'), shipBy: D_('2026-11-20'), firmness: 'want', agreement: null,
      lines: [{ id: 'l1', productId: 'PRD-CM50', qty: 40, unit: 'm²', unitPrice: 310 }], shipments: [shp('s47a', '2026-11-05', 'l1', 20), shp('s47b', '2026-11-20', 'l1', 20)], invoice: inv('2026-11-24', 12400, '2026-12-24') }),
    o1043: Object.assign(base('o1043', 1043, 'Ridgeline Power', 'built-to-order'), { receivedOn: D_('2026-10-27'), shipBy: D_('2026-12-11'), firmness: 'need', requirements: REQ,
      lines: [{ id: 'l1', productId: 'PRD-T25', modelId: 'MDL-T25-30-R5', qty: 2, unitPrice: 93000 }], agreement: { answer: 'agree', on: D_('2026-10-30'), shipOn: D_('2026-12-11') },
      shipments: [shp('s43', '2026-12-11', 'l1', 2)], invoice: inv('2026-12-16', 186000, '2027-01-15') }),
    o1045: Object.assign(base('o1045', 1045, 'Sawtooth H2 Hub', 'from-stock'), { receivedOn: D_('2026-11-02'), shipBy: D_('2026-11-09'), firmness: 'want', agreement: null,
      lines: [{ id: 'l1', productId: 'PRD-MEA', qty: 2, unitPrice: 6200 }], shipments: [shp('s45', '2026-11-10', 'l1', 2)], invoice: inv('2026-11-11', 12400, '2026-12-11'), payments: [{ id: 'p45', on: D_('2026-12-14'), amount: 12400 }] }),
    o1046: Object.assign(base('o1046', 1046, 'Larkspur Hydrogen', 'built-to-order'), { receivedOn: D_('2026-11-02'), shipBy: null, firmness: 'asap',
      lines: [{ id: 'l1', custom: true, desc: '32-cell stack, custom manifold', qty: 1, unitPrice: 121500 }], agreement: { answer: 'agree', on: D_('2026-11-06'), shipOn: D_('2027-01-08') } }),
    o1051: Object.assign(base('o1051', 1051, 'Sawtooth H2 Hub', 'built-to-order'), { receivedOn: D_('2026-11-05'), shipBy: D_('2027-01-15'), firmness: 'want', requirements: [REQ[0], REQ[2]],
      lines: [{ id: 'l1', productId: 'PRD-T25', modelId: 'MDL-T25-30-R5', qty: 1, unitPrice: 93000 }, { id: 'l2', desc: 'Spares kit', qty: 1, unitPrice: 4500 }], agreement: { answer: 'agree', on: D_('2026-11-06'), shipOn: D_('2027-01-15') } }),
    o1049: Object.assign(base('o1049', 1049, 'Tamarack Energy', 'from-stock'), { receivedOn: D_('2026-11-09'), shipBy: D_('2026-11-13'), firmness: 'want', agreement: null,
      lines: [{ id: 'l1', productId: 'PRD-MEA', qty: 4, unitPrice: 6200 }], shipments: [shp('s49', '2026-11-17', 'l1', 4)], invoice: inv('2026-11-17', 24800, '2026-12-17') }),
    o1044: Object.assign(base('o1044', 1044, 'Bluefin Hydrogen', 'built-to-order'), { receivedOn: D_('2026-11-10'), shipBy: D_('2026-12-18'), firmness: 'need', requirements: REQ,
      lines: [{ id: 'l1', productId: 'PRD-T25', modelId: 'MDL-T25-30-R5', qty: 2, unitPrice: 93000 }], agreement: { answer: 'agree', on: D_('2026-11-12'), shipOn: D_('2026-12-18') },
      shipments: [shp('s44', '2026-12-18', 'l1', 1)] })
  };
  O2.o1038.steps = BTO({ build: { doneOn: D_('2026-10-23') } }); O2.o1043.steps = BTO({ build: { doneOn: D_('2026-12-04') } });
  O2.o1046.steps = BTO({}); O2.o1051.steps = BTO({}); O2.o1044.steps = BTO({ build: { doneOn: D_('2026-12-15') }, ship: { expectedOn: D_('2026-12-22') } });
  O2.o1047.steps = FS(); O2.o1045.steps = FS(); O2.o1049.steps = FS();
  /* the Execution document: each order's Built and tested gate, the targets its requirements became, their readings */
  const tk = (id, gate, ord, rq, name, extra) => Object.assign({ id: id, objectiveId: 'OBJ-SE', hostType: 'stageGate', hostId: gate, name: name, orderId: ord, orderReqId: rq, orderPart: '' }, extra);
  const PW = { targetType: 'statistical', statistic: 'min', direction: 'up', target: 25, unit: 'kW', readCount: 6 }, CV = { targetType: 'statistical', statistic: 'average', direction: 'down', target: 1.9, unit: 'V', readCount: 6 }, LK = { targetType: 'binary', direction: null, target: null, unit: '' };
  const reads = (kpiId, vals) => vals.map((v, i) => ({ id: kpiId + 'u' + i, kpiId: kpiId, value: v, timestamp: 1000 + i }));
  const SE = { keyResults: [], stageGateSets: [], boards: [],
    stageGates: [{ id: 'G43', objectiveId: 'OBJ-SE', name: 'PO-1043 · Built and tested', plannedDate: D_('2026-12-04'), actualDate: D_('2026-12-04'), orderId: 'o1043', orderStepId: 'build', orderPasses: 'targets' },
      { id: 'G44', objectiveId: 'OBJ-SE', name: 'PO-1044 · Built and tested', plannedDate: D_('2026-12-11'), actualDate: D_('2026-12-15'), orderId: 'o1044', orderStepId: 'build', orderPasses: 'targets' },
      { id: 'G51', objectiveId: 'OBJ-SE', name: 'PO-1051 · Built and tested', plannedDate: D_('2027-01-08'), actualDate: null, orderId: 'o1051', orderStepId: 'build', orderPasses: 'targets' }],
    kpis: [tk('K43P', 'G43', 'o1043', 'r1', 'Stack power at rated current', PW), tk('K43V', 'G43', 'o1043', 'r2', 'Cell voltage at 2 A/cm²', CV), tk('K43L', 'G43', 'o1043', 'r3', 'Leak test at 42 bar', LK),
      tk('K44P', 'G44', 'o1044', 'r1', 'Stack power at rated current', PW), tk('K44V', 'G44', 'o1044', 'r2', 'Cell voltage at 2 A/cm²', CV), tk('K44L', 'G44', 'o1044', 'r3', 'Leak test at 42 bar', LK),
      tk('K51P', 'G51', 'o1051', 'r1', 'Stack power at rated current', PW), tk('K51L', 'G51', 'o1051', 'r3', 'Leak test at 42 bar', LK)],
    kpiUpdates: [].concat(reads('K43P', [25.3, 25.6, 25.8, 25.4, 25.9, 25.5]), reads('K43V', [1.85, 1.86, 1.87, 1.86, 1.85, 1.87]), reads('K43L', [1]),
      reads('K44P', [25.6, 25.9, 26.0, 25.7, 25.8, 26.1]), reads('K44V', [1.90, 1.91, 1.92, 1.91, 1.90, 1.92]), reads('K44L', [1])) };
  const SRC2 = { portfolio: { objectives: [{ id: 'OBJ-BD', divisionId: 'BD' }, { id: 'OBJ-SE', divisionId: 'SE' }], divisions: [], milestones: [], kpis: [], kpiUpdates: [] },
    docs: { SE: SE, BD: { keyResults: [], kpis: [], kpiUpdates: [], stageGates: [], stageGateSets: [], boards: [] } }, today: T_, todayIso: '2026-12-18', orders: { v: 1, seq: 1051, processes: {}, orders: O2 } };
  const R2 = (k) => C.pulledResult(k, SRC2, { fresh: true }) || { items: [], value: null };
  const q4 = (extra) => ({ orders: 'taken', quarter: 'current', product: '', customer: '', process: '' , ...(extra || {}) });
  const kO = (stat, pull, objId) => pk('', stat, Object.assign({ v: 1, follow: true, exclude: [] }, pull), { objectiveId: objId || 'OBJ-BD' });
  const r1 = (x) => Math.round(x * 10) / 10, r2_ = (x) => Math.round(x * 100) / 100;
  const why = (r) => r.items.map((x) => 'PO-' + x.ord.no + ':' + (x.counts ? (x.state || x.num) : x.why));
  /* money */
  let r = R2(kO('sum', { each: 'order', measure: 'booked', scope: q4() }));
  eq([r.value, r.n], [649400, 8], 'Q4: $649,400 booked from 8 orders');
  eq(R2(kO('count', { each: 'order', measure: 'booked', scope: q4() })).value, 8, 'Count, a new statistic for any number: 8 orders');
  r = R2(kO('sum', { each: 'shipment', measure: 'valueShipped', scope: q4() }));
  eq([r.value, r.n, r.items.map((x) => x.id + ':' + x.num)], [337400, 7, ['s38:8800', 's43:186000', 's44:93000', 's45:12400', 's47a:6200', 's47b:6200', 's49:24800']], 'value shipped: each shipment\'s lines at the order\'s prices, a part shipment its part: $337,400');
  eq(R2(kO('sum', { each: 'order', measure: 'invoiced', scope: q4() })).value, 244400, 'value invoiced in Q4: $244,400 from 5 invoices');
  eq(R2(kO('sum', { each: 'payment', measure: 'cash', scope: q4() })).value, 21200, 'cash collected: $21,200');
  r = R2(kO('sum', { each: 'order', measure: 'backlog', scope: q4() }));
  eq([r.value, why(r)], [312000, ['PO-1038:shippedAll', 'PO-1043:shippedAll', 'PO-1044:93000', 'PO-1045:shippedAll', 'PO-1046:121500', 'PO-1047:shippedAll', 'PO-1049:shippedAll', 'PO-1051:97500']], 'backlog as of today: $312,000, PO-1044\'s second stack included');
  eq(R2(kO('sum', { each: 'order', measure: 'backlog', scope: q4({ quarter: '2026Q3' }) })).value, 312000, 'read as of today, whatever the period');
  r = R2(kO('sum', { each: 'order', measure: 'owed', scope: q4() }));
  eq([r.value, why(r)], [223200, ['PO-1038:paid', 'PO-1043:186000', 'PO-1044:notInvoiced', 'PO-1045:paid', 'PO-1046:notInvoiced', 'PO-1047:12400', 'PO-1049:24800', 'PO-1051:notInvoiced']], 'amount owed: $223,200 on three invoices');
  r = R2(kO('sum', { each: 'order', measure: 'overdue', scope: q4() }));
  eq([r.value, r.items.find((x) => x.id === 'o1049').det.over, r.items.find((x) => x.id === 'o1047').why], [24800, 1, 'notDue'], 'amount overdue: $24,800, PO-1049 a day past due; PO-1047 not due');
  r = R2(kO('share', { each: 'order', measure: 'paidInTerms', states: ['interms'], scope: q4() }));
  eq([r2_(r.value), why(r)], [33.33, ['PO-1038:interms', 'PO-1045:late', 'PO-1047:notDue', 'PO-1049:late']], 'paid within terms, dated by the due date: 1 of 3, PO-1047 waits');
  r = R2(kO('average', { each: 'order', measure: 'daysToPaid', scope: q4() }));
  eq([r.value, r.items.map((x) => x.num)], [17, [1, 33]], 'days to get paid, dated by the payment: 1 and 33, average 17');
  /* delivery and delays */
  r = R2(kO('share', { each: 'order', measure: 'completeOnTime', states: ['ontime'], scope: q4() }));
  eq([r.value, why(r)], [60, ['PO-1038:ontime', 'PO-1043:ontime', 'PO-1044:notDue', 'PO-1045:late', 'PO-1047:ontime', 'PO-1049:late']], 'complete and on time, dated by the date held to: 3 of 5, PO-1044 waits (held to today)');
  r = R2(kO('shareByValue', { each: 'order', measure: 'completeOnTime', states: ['ontime'], scope: q4() }));
  eq([r2_(r.value), r.wk, r.wn], [84.78, 207200, 244400], 'share by value: $207,200 of $244,400');
  eq(r1(R2(kO('shareByValue', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: q4() })).value), r1(100 * (8800 + 6200 + 6200 + 186000 + 93000) / 337400), 'shipments weigh their own value');
  eq(R2(kO('share', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: q4() })).k, 5, 'today\'s per-shipment reading: 5 of 7');
  r = R2(kO('max', { each: 'order', measure: 'wdLate', scope: q4() }));
  eq([r.value, r.items.filter((x) => x.counts).map((x) => x.num)], [2, [0, 0, 1, 0, 2]], 'working days late: 0, 0, 1, 0, 2, the highest 2');
  eq(R2(kO('average', { each: 'order', measure: 'wdLate', scope: q4() })).value, 0.6, 'average 0.6');
  r = R2(kO('max', { each: 'order', measure: 'forecastSlip', scope: q4() }));
  eq([r.value, why(r), r.items.find((x) => x.id === 'o1044').det.exp], [2, ['PO-1038:shippedAll', 'PO-1043:shippedAll', 'PO-1044:2', 'PO-1045:shippedAll', 'PO-1046:0', 'PO-1047:shippedAll', 'PO-1049:shippedAll', 'PO-1051:0'], D_('2026-12-22')], 'forecast slip: PO-1044 expected Dec 22, 2 working days past its date');
  r = R2(kO('median', { each: 'order', measure: 'leadTime', scope: q4() }));
  eq([r.value, r.items.map((x) => x.num)], [19, [20, 33, 6, 19, 6]], 'lead time, PO to shipped complete: median 19');
  eq(R2(kO('median', { each: 'order', measure: 'leadTime', scope: q4({ process: 'built-to-order' }) })).value, 26.5, 'built to order only: 20 and 33');
  r = R2(kO('average', { each: 'order', measure: 'daysToAgree', scope: q4() }));
  eq([r2_(r.value), why(r)], [2.2, ['PO-1038:1', 'PO-1043:3', 'PO-1044:2', 'PO-1045:noAgreement', 'PO-1046:4', 'PO-1047:noAgreement', 'PO-1049:noAgreement', 'PO-1051:1']], 'days to agree: 1, 3, 2, 4, 1; stock orders skip agreement');
  eq(R2(kO('share', { each: 'order', measure: 'agreedIn', states: ['within'], scope: q4() })).value, 60, 'agreed within 2 working days: 3 of 5');
  /* requirements */
  r = R2(kO('min', { each: 'order', measure: 'reqReading', req: { name: 'stack power at rated current', part: '' }, scope: q4({ quarter: '' }) }));
  eq([r.value, why(r)], [25.3, ['PO-1043:25.3', 'PO-1044:25.6', 'PO-1051:notTested']], 'a requirement by name (any case): stack power 25.3 and 25.6 kW, PO-1051 not tested');
  eq(R2(kO('min', { each: 'order', measure: 'reqReading', req: { name: 'Stack power at rated current' }, scope: q4() })).items.length, 2, 'dated by the gate carrying it: PO-1051\'s is planned for January');
  r = R2(kO('share', { each: 'order', measure: 'reqMet', states: ['met'], req: { name: 'Cell voltage at 2 A/cm²' }, scope: q4() }));
  eq([r.value, why(r)], [50, ['PO-1043:met', 'PO-1044:missed']], 'cell voltage against each order\'s own target: 1.86 met, 1.91 missed');
  r = R2(kO('share', { each: 'order', measure: 'reqMet', states: ['met'], req: { all: true }, scope: q4({ quarter: '' }) }));
  eq([r.value, why(r), r.items[1].det.met], [50, ['PO-1043:met', 'PO-1044:missed', 'PO-1051:notTested'], 2], 'every requirement: 1 of 2 orders met all; PO-1044 met 2 of 3');
  const SE0 = SE.kpiUpdates;
  SE.kpiUpdates = SE0.filter((u) => !/^K43Pu[345]$/.test(u.id));
  r = R2(kO('min', { each: 'order', measure: 'reqReading', req: { name: 'Stack power at rated current' }, scope: q4() }));
  eq([r.value, why(r), r.items[0].det.part], [25.3, ['PO-1043:25.3', 'PO-1044:25.6'], { n: 3, of: 6 }],
    'partly read, it counts what has been read so far (November 14): PO-1043\'s lowest of 25.3, 25.6 and 25.8, 3 of 6 read');
  SE.kpiUpdates = SE0.filter((u) => !/^K43Pu[12345]$/.test(u.id)).concat([{ id: 'K43Px', kpiId: 'K43P', value: 24.1, timestamp: 9000 }]);
  eq([R2(kO('min', { each: 'order', measure: 'reqReading', req: { name: 'Stack power at rated current' }, scope: q4() })).value,
    why(R2(kO('share', { each: 'order', measure: 'reqMet', states: ['met'], req: { name: 'Stack power at rated current' }, scope: q4() }))),
    R2(kO('share', { each: 'order', measure: 'reqMet', states: ['met'], req: { name: 'Stack power at rated current' }, scope: q4() })).items[0].det.part],
    [24.1, ['PO-1043:missed', 'PO-1044:met'], { n: 2, of: 6 }], 'each reading moves it: a second, 24.1 kW, lowers the lowest and misses PO-1043\'s 25 kW so far');
  SE.kpiUpdates = SE0;
  eq(R2(kO('min', { each: 'order', measure: 'reqReading', req: { name: 'Leak test at 42 bar' }, scope: q4() })).items[0].why, 'notNumber', 'a pass or fail check has no reading to take a statistic of');
  /* volume */
  r = R2(kO('perWeek', { each: 'order', measure: 'received', scope: q4() }));
  eq([R2(kO('count', { each: 'order', measure: 'received', scope: q4() })).value, Math.round(r.value * 10000) / 10000, r.win.days], [8, 0.7089, 79], 'orders received: 8, over the 79 days of Q4 so far: 0.71 a week');
  /* which orders */
  eq(R2(kO('sum', { each: 'order', measure: 'booked', scope: q4({ process: 'from-stock' }) })).value, 49600, 'a process: the three stock orders');
  eq(R2(kO('sum', { each: 'order', measure: 'booked', scope: q4({ customer: ' tamarack energy' }) })).value, 37200, 'a customer, any case: Tamarack\'s two');
  r = R2(kO('share', { each: 'order', measure: 'completeOnTime', states: ['ontime'], scope: q4(), follow: false, items: ['o1038', 'o1043', 'o1044'] }));
  eq([r.value, r.n, why(r).filter((x) => /notPicked/.test(x)).length], [100, 2, 3], 'only the orders picked: 2 of 2 on time, PO-1044 waits, the rest not picked');
  eq(R2(kO('sum', { each: 'shipment', measure: 'valueShipped', scope: q4(), follow: false, items: ['o1047'] })).value, 12400, 'picking an order picks its shipments');
  eq(R2(kO('sum', { each: 'order', measure: 'booked', scope: q4() }, 'OBJ-SE')).n, 0, 'taken by: the delivering objective takes none');
  eq(R2(kO('sum', { each: 'order', measure: 'booked', scope: q4({ orders: 'delivered' }) }, 'OBJ-SE')).value, 649400, 'delivered by: it delivers all eight');
  const SRC3 = Object.assign({}, SRC2, { today: D_('2026-12-21'), todayIso: '2026-12-21' });
  r = C.pulledResult(kO('share', { each: 'order', measure: 'completeOnTime', states: ['ontime'], scope: q4() }), SRC3, { fresh: true });
  eq([why(r).find((x) => /1044/.test(x)), r.items.find((x) => x.id === 'o1044').det.late, r.value], ['PO-1044:late', 1, 50], 'held to Fri Dec 18, still open on Mon Dec 21: late, 1 working day so far; 3 of 6');
  /* a key result's milestones from orders (board 4.2): one step per order, done when the order reaches a step; its
     completion follows the order wherever the page has the Orders document */
  eq(R2(kO('sum', { each: 'shipment', measure: 'valueShipped', scope: q4(), exclude: ['o1044'] })).value, 244400, 'an order left out by hand takes its shipments with it');
  C.setPullSource(() => SRC2);
  const ms = (extra, steps) => Object.assign({ id: 'KRM', objectiveId: 'OBJ-SE', trackingType: 'milestone', creditMode: 'binary', steps: steps || [
    { id: 'm1', name: 'PO-1038', orderId: 'o1038', orderAt: 'shipped', weight: null, completion: 0 },
    { id: 'm2', name: 'PO-1043', orderId: 'o1043', orderAt: 'shipped', weight: null, completion: 0 },
    { id: 'm3', name: 'PO-1044', orderId: 'o1044', orderAt: 'shipped', weight: null, completion: 0 }] }, extra || {});
  const MS = (kr) => Math.round(C.milestoneKrScore(kr, null) * 100) / 100;
  eq([MS(ms()), MS(ms({ creditMode: 'partial' }))], [66.67, 83.33], 'equal weights: 2 of 3 shipped complete (67); by units, PO-1044 half shipped (83)');
  eq([MS(ms({ orderWeight: 'value' })), MS(ms({ orderWeight: 'value', creditMode: 'partial' }))], [51.15, 75.58], 'by value: $8,800 and $186,000 of $380,800 (51); by units 76');
  eq(C.milestoneLiveSteps(ms({ orderWeight: 'value' }), null).map((x) => x.weight), [2.31, 48.84, 48.85], 'weights by value: two decimals, the last takes what is left');
  eq(C.milestoneLiveSteps(ms({ creditMode: 'partial' }), null).map((x) => x.completion), [100, 100, 50], 'each step\'s completion from its order');
  const mix = ms({ orderWeight: 'value' }, [{ id: 'h', name: 'Customer sign-off', weight: 40, completion: 100 }].concat(ms().steps));
  eq(C.milestoneLiveSteps(mix, null).map((x) => x.weight), [40, 1.39, 29.31, 29.3], 'a step of its own keeps its weight; the orders share the 60 left by value');
  eq(MS(mix), 70.7, 'and score with it: 40 + 1.39 + 29.31, PO-1044 not complete');
  O2.o1043.cancelled = true;
  eq([C.milestoneLiveSteps(ms(), null).map((x) => x.id), MS(ms())], [['m1', 'm3'], 50], 'a cancelled order\'s step leaves; blank weights share again');
  delete O2.o1043.cancelled;
  eq(C.milestoneLiveSteps(ms({}, ms().steps.concat([{ id: 'm9', orderId: 'gone', orderAt: 'shipped' }])), null).length, 3, 'so does a removed order\'s');
  const at = (ord, a, credit) => MS(ms({ creditMode: credit || 'binary' }, [{ id: 'x', orderId: ord, orderAt: a, completion: 0 }]));
  eq([at('o1046', 'answer'), at('o1049', 'answer'), at('o1044', 'build'), at('o1046', 'build'), at('o1049', 'build'), at('o1038', 'invoiced'), at('o1044', 'invoiced')], [100, 100, 100, 0, 0, 100, 0],
    'other steps: agreed (a stock order skips it), Built and tested by its own step id (a stock order has none), invoiced');
  eq([at('o1038', 'paid'), at('o1049', 'paid'), at('o1049', 'paid', 'partial'), at('o1044', 'paid', 'partial')], [100, 0, 0, 0], 'paid: in full, or not at all; no invoice, nothing');
  O2.o1049.payments = [{ id: 'p49', on: D_('2026-12-18'), amount: 12400 }];
  eq([at('o1049', 'paid'), at('o1049', 'paid', 'partial')], [0, 50], 'half paid: done by units, half credit');
  O2.o1049.payments = [];
  O2.o1051.shipments = [shp('s51', '2026-12-18', 'l1', 1)];
  eq([at('o1051', 'shipped', 'partial'), at('o1051', 'shipped')], [99, 0], 'the stack shipped, the spares kit not: every unit, but not complete (99, no credit when done)');
  O2.o1051.shipments = [];
  SE.keyResults = [ms({ creditMode: 'partial' })];
  eq(Math.round(C.keyResultScore('KRM', SRC2.docs) * 100) / 100, 83.33, 'the key result scores the same wherever it is read');
  C.setPullSource(null);
  eq(Math.round(C.keyResultScore('KRM', { SE: SE }) * 100) / 100, 0, 'a page without the Orders document reads the steps as saved');
  SE.keyResults[0].steps.forEach((x, i) => { x.completion = [100, 100, 50][i]; });
  eq(Math.round(C.keyResultScore('KRM', { SE: SE }) * 100) / 100, 83.33, 'as the page that has it saved them');
  SE.keyResults = [];
  /* a target from the orders (November 13): left blank, a KPI over the orders takes its statistic over each order's
     own target; a total of what reaches a stage, what the POs received in its period ask for, the figure on the POs
     gives (November 18; before, what the orders held to a date by its end had due); typing one overrides it. Q4 2026
     as of Fri Dec 18, taken by OBJ-BD: all eight POs arrived in Q4, Oct 1 to Nov 10, $649,400 in all. Each Invoiced
     step is due on delivery, five days after shipping (from the last shipment once complete, else the date held to);
     each Paid step 30 days after the invoice. */
  const kT = (stat, pull, objId) => Object.assign(kO(stat, pull, objId), { target: null });
  const TG = (stat, pull, objId) => C.pulledTarget(kT(stat, pull, objId), SRC2, { fresh: true });
  const tg = (stat, pull, objId) => { const t = TG(stat, pull, objId); return t ? [t.target, t.direction, t.how, t.n] : null; };
  eq(tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4() }), [649400, 'up', 'po', 8], 'value shipped: what the eight POs received in Q4 ask for, $649,400');
  eq(tg('sum', { each: 'shipment', measure: 'unitsShipped', scope: q4() }), [56, 'up', 'po', 8], 'units: 4 test articles, 40 m², 2 + 2 + 4 + 2 stacks and MEAs, the custom stack, PO-1051\'s stack and not its spares kit');
  eq(tg('sum', { each: 'order', measure: 'invoiced', scope: q4() }), [649400, 'up', 'po', 8], 'value invoiced: the same POs\' value, whenever their Invoiced steps are due');
  eq(tg('sum', { each: 'payment', measure: 'cash', scope: q4() }), [649400, 'up', 'po', 8], 'cash: the same, whenever their invoices are due');
  const posQ4 = (measure, sc) => R2(kO('sum', { each: 'order', measure: measure, scope: sc || q4() })).value;
  eq([posQ4('booked'), posQ4('unitsOrdered')], [649400, 56], 'the figures on the POs for the same orders: the same numbers (Corey, November 18)');
  eq(tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4({ quarter: 'next' }) }), null, 'next quarter: no PO yet, no target');
  eq(tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4({ quarter: '' }) })[0], 649400, 'any time: every order\'s value');
  eq([tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4(), exclude: ['o1044'] })[0], tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4(), follow: false, items: ['o1047'] })[0]], [463400, 12400], 'left out by hand, or not picked: its PO neither');
  eq([tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4(), follow: false, items: ['s47a', 's45'] }), tg('sum', { each: 'payment', measure: 'cash', scope: q4(), follow: false, items: ['p38'] })],
    [[24800, 'up', 'po', 2], [8800, 'up', 'po', 1]], 'a shipment or payment picked picks its order\'s PO: PO-1047 and PO-1045, $12,400 each; PO-1038, $8,800');
  eq(tg('sum', { each: 'shipment', measure: 'valueShipped', scope: q4({ quarter: '2026Q3' }) }), null, 'no PO in the period: no target');
  /* a PO from September counts in Q3; one with no date only any time, as on the POs counts them */
  const rec38 = O2.o1038.receivedOn, rec46 = O2.o1046.receivedOn;
  O2.o1038.receivedOn = D_('2026-09-30'); delete O2.o1046.receivedOn;
  const tgv = (sc) => { const t = tg('sum', { each: 'shipment', measure: 'valueShipped', scope: sc }); return t ? t[0] : null; };
  eq([[tgv(q4()), tgv(q4({ quarter: '2026Q3' })), tgv(q4({ quarter: '' }))], [posQ4('booked'), posQ4('booked', q4({ quarter: '2026Q3' })), posQ4('booked', q4({ quarter: '' }))]],
    [[519100, 8800, 649400], [519100, 8800, 649400]], 'PO-1038 moved to Sep 30 counts in Q3, PO-1046 with no date only any time: the target and on the POs alike');
  O2.o1038.receivedOn = rec38; O2.o1046.receivedOn = rec46;
  eq([TG('average', { each: 'shipment', measure: 'valueShipped', scope: q4() }), TG('sum', { each: 'order', measure: 'booked', scope: q4() }), TG('sum', { each: 'order', measure: 'backlog', scope: q4() }), TG('count', { each: 'order', measure: 'received', scope: q4() }), TG('stddev', { each: 'order', measure: 'leadTime', scope: q4() }), TG('count', { each: 'order', measure: 'wdLate', scope: q4() })],
    [null, null, null, null, null, null], 'none: an average shipment, order value received, backlog, orders received, a spread, a count of readings');
  eq(tg('median', { each: 'order', measure: 'leadTime', scope: q4() }), [19, 'down', 'lead', 5], 'lead time: PO to the date each order is held to, 21, 33, 5, 19 and 4 working days; median 19');
  eq(tg('average', { each: 'order', measure: 'leadTime', scope: q4() })[0], 16.4, 'average 16.4');
  eq(tg('average', { each: 'order', measure: 'daysToAgree', scope: q4() }), [2, 'down', 'agree', 5], 'days to agree: each agreement step due 2 working days after its PO; stock orders skip it');
  eq(tg('average', { each: 'order', measure: 'daysToPaid', scope: q4() }), [30, 'down', 'terms', 2], 'days to get paid: each invoice\'s 30-day terms');
  eq([tg('max', { each: 'order', measure: 'wdLate', scope: q4() }), tg('max', { each: 'order', measure: 'forecastSlip', scope: q4() })[0], tg('sum', { each: 'order', measure: 'overdue', scope: q4() })[0]], [[0, 'down', 'zero', 6], 0, 0], 'late, slip and overdue: 0');
  eq(tg('sum', { each: 'order', measure: 'owed', scope: q4() }), [198400, 'down', 'owedOk', 3], 'amount owed: what is not due yet, PO-1043\'s and PO-1047\'s, not PO-1049\'s ($198,400)');
  eq([tg('share', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: q4() }), tg('count', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: q4() }), tg('shareByValue', { each: 'order', measure: 'completeOnTime', states: ['ontime'], scope: q4() })],
    [[100, 'up', 'all', 7], [7, 'up', 'all', 7], [100, 'up', 'all', 5]], 'every one on time: 100%, or all 7 shipments');
  eq([tg('share', { each: 'order', measure: 'paidInTerms', states: ['late'], scope: q4() }), TG('share', { each: 'order', measure: 'paidInTerms', states: ['interms', 'late'], scope: q4() })], [[0, 'down', 'none', 3], null], 'counting the late ones: none (0); counting both: no target');
  eq([tg('countAbove', { each: 'order', measure: 'wdLate', scope: q4() }), tg('shareBelow', { each: 'order', measure: 'wdLate', scope: q4() })], [[0, 'down', 'none', 5], [100, 'up', 'all', 5]], 'a threshold: more than it late, none; less, all of them');
  const CVr = { name: 'Cell voltage at 2 A/cm²' }, K44V = SE.kpis.find((k) => k.id === 'K44V'), K43V = SE.kpis.find((k) => k.id === 'K43V');
  eq(tg('min', { each: 'order', measure: 'reqReading', req: { name: 'Stack power at rated current' }, scope: q4({ quarter: '' }) }), [25, 'up', 'req', 3], 'a requirement: each order\'s own target on its gate, PO-1051\'s though not tested yet: at least 25 kW');
  eq(tg('average', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), [1.9, 'down', 'req', 2], 'cell voltage: at most 1.9 V, its direction from the orders');
  K44V.target = 1.95;
  eq(['average', 'max', 'min'].map((st) => tg(st, { each: 'order', measure: 'reqReading', req: CVr, scope: q4() })[0]), [1.925, 1.95, 1.9], 'PO-1044 agreed at 1.95 V: the statistic over the two targets');
  K44V.direction = 'up';
  eq(TG('average', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), null, 'targets pointing different ways: none');
  Object.assign(K43V, { target: { lo: 1.8, hi: 1.9 }, direction: 'range' }); Object.assign(K44V, { target: { lo: 1.82, hi: 1.92 }, direction: 'range' });
  eq(tg('average', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), [{ lo: 1.81, hi: 1.91 }, 'range', 'req', 2], 'ranges: the statistic over each end');
  Object.assign(K43V, { target: 1.9, direction: 'down' }); Object.assign(K44V, { target: 1.9, direction: 'down' });
  eq([tg('shareBelow', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), tg('countAbove', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), tg('share', { each: 'order', measure: 'reqMet', states: ['met'], req: CVr, scope: q4() })],
    [[100, 'up', 'all', 2], [0, 'down', 'none', 2], [100, 'up', 'all', 2]], 'at most: below a threshold is the good side; met, all of them');
  eq(C.pulledTarget(Object.assign(kT('sum', { each: 'shipment', measure: 'valueShipped', scope: q4() }), { target: 400000 }), SRC2, { fresh: true }), null, 'a target typed: none worked out');
  eq(C.pulledTarget(kT('share', { each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: q4() }), Object.assign({}, SRC2, { orders: null }), { fresh: true }), null, 'a page without the Orders document (the Hub): no target from them, as no value');
  /* the rule apart from today's figure: blank, a target comes once something gives one; or never, whatever is read */
  const TR = (stat, pull, objId) => C.pulledTargetRule(kT(stat, pull, objId), SRC2, { fresh: true });
  const q3 = () => q4({ quarter: '2026Q3' });
  eq([TR('sum', { each: 'shipment', measure: 'valueShipped', scope: q3() }), TR('median', { each: 'order', measure: 'leadTime', scope: q3() }), tg('median', { each: 'order', measure: 'leadTime', scope: q3() })],
    [true, true, null], 'a rule, though nothing gives a target yet: no PO in Q3, no order shipped complete in it');
  eq([TR('sum', { each: 'shipment', measure: 'valueShipped', scope: q4() }), TR('median', { each: 'order', measure: 'leadTime', scope: q4() }), TR('average', { each: 'order', measure: 'reqReading', req: CVr, scope: q4() }), TR('share', { each: 'order', measure: 'paidInTerms', states: ['late'], scope: q4() }), TR('countAbove', { each: 'order', measure: 'wdLate', scope: q4() })],
    [true, true, true, true, true], 'a rule where a target is worked out: what the POs ask for, lead time, a requirement, the late ones, a threshold');
  eq([TR('average', { each: 'shipment', measure: 'valueShipped', scope: q4() }), TR('count', { each: 'order', measure: 'leadTime', scope: q4() }), TR('stddev', { each: 'order', measure: 'leadTime', scope: q4() }), TR('sum', { each: 'order', measure: 'booked', scope: q4() }),
    TR('share', { each: 'order', measure: 'paidInTerms', states: ['interms', 'late'], scope: q4() }), TR('sum', { each: 'order', measure: 'valueShipped', scope: q4() }), C.pulledTargetRule({ id: 'KX', target: null }, SRC2)],
    [false, false, false, false, false, false, false], 'never: an average shipment, a count, a spread, order value received, both picks, a measure read per the wrong thing, a KPI typed in');
  eq([C.ordStepDueOn(O2.o1044, O2.o1044.steps[5]), C.ordStepDueOn(O2.o1046, O2.o1046.steps[6]), C.ordStepDueOn(O2.o1038, O2.o1038.steps[4])], [D_('2026-12-23'), D_('2027-02-12'), D_('2026-11-03')],
    'step due dates: PO-1044 invoiced Dec 23, PO-1046 paid Feb 12, PO-1038 delivered five days after shipping complete');
  C.setPullSource(() => SRC2);
  const KV = Object.assign(kT('sum', { each: 'shipment', measure: 'valueShipped', scope: q4() }), { id: 'KV', hostId: 'KRV', direction: 'down' });
  SE.keyResults = [{ id: 'KRV', objectiveId: 'OBJ-BD', trackingType: 'kpi' }]; SE.kpis.push(KV);
  eq([C.effTarget(KV, SE.kpis), C.kpiDirection(KV, SE.kpis), C.hasTarget(KV, SE.kpis)], [649400, 'up', true], 'the score reads it, with its direction, whatever the KPI\'s says');
  eq(Math.round(C.keyResultScore('KRV', SRC2.docs) * 100) / 100, 51.96, 'the key result: $337,400 shipped of $649,400 on the POs (52)');
  KV.target = 337400;
  eq([C.effTarget(KV, SE.kpis), C.kpiDirection(KV, SE.kpis)], [337400, 'down'], 'typed: the target and direction typed');
  SE.kpis.pop(); SE.keyResults = [];
  C.setPullSource(() => SRC);
}

/* ---------------------------------------------------------------- a total of an area (November 14) */
{
  /* Corey: "Sum of area shipped seems to sum the area of 1 sample per order. It should be total area shipped (area *
     sample count)." Four membrane orders as of Mon Nov 16, each checking its samples' area ("Membrane, area", cm²):
       PO-1061 Tamarack  10 samples, all ten read (225.2 cm² on average), 6 shipped Nov 3 and 4 on Nov 10
       PO-1062 Kestrel    8 samples, read (224 cm²), nothing shipped yet: it waits
       PO-1063 Ridgeline  5 samples and 5 spare frames, the requirement on the samples' line only, read (226 cm²),
                          both lines shipped Nov 12
       PO-1064 Bluefin    3 samples shipped Nov 13, not tested yet: it waits
     A Total of the area reads each shipment: its units on the requirement's lines × the order's area per unit, the
     average of its readings: 6 × 225.2 + 4 × 225.2 + 5 × 226 = 1,351.2 + 900.8 + 1,130 = 3,382 cm². Any other
     statistic reads one unit per order, as before. */
  const D_ = day, T_ = D_('2026-11-16');
  const AREA = { id: 'rq', type: 'dim', name: 'Membrane', shape: 'lw', spec: 'tol', axes: { L: { value: 150, tol: 1, unit: 'mm' }, W: { value: 150, tol: 1, unit: 'mm' } }, calc: { A: 'cm²' } };
  const ln = (id, qty) => ({ id: id, productId: 'PRD-FC-1', qty: qty, unit: 'samples', unitPrice: 180 });
  const sh = (id, on, lines) => ({ id: id, on: D_(on), lines: lines.map((x) => ({ lineId: x[0], qty: x[1] })) });
  const ob = (id, no, cust, extra) => Object.assign({ id: id, no: no, customer: cust, salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-FC', processId: 'built-to-order',
    receivedOn: D_('2026-10-20'), shipBy: D_('2026-11-20'), terms: 30, payments: [], shipments: [], steps: [] }, extra);
  const OA = {
    o1061: ob('o1061', 1061, 'Tamarack Energy', { lines: [ln('l1', 10)], requirements: [AREA], shipments: [sh('s61a', '2026-11-03', [['l1', 6]]), sh('s61b', '2026-11-10', [['l1', 4]])] }),
    o1062: ob('o1062', 1062, 'Kestrel Fuel Systems', { lines: [ln('l1', 8)], requirements: [AREA] }),
    o1063: ob('o1063', 1063, 'Ridgeline Power', { lines: [ln('l1', 5), { id: 'l2', custom: true, desc: 'Spare frames', qty: 5, unit: 'pieces', unitPrice: 40 }],
      requirements: [Object.assign({}, AREA, { lineIds: ['l1'] })], shipments: [sh('s63', '2026-11-12', [['l1', 5], ['l2', 5]])] }),
    o1064: ob('o1064', 1064, 'Bluefin Hydrogen', { lines: [ln('l1', 3)], requirements: [AREA], shipments: [sh('s64', '2026-11-13', [['l1', 3]])] })
  };
  const TGA = { lo: 222.01, hi: 228.01 };
  const ka = (id, ord, n) => ({ id: id, objectiveId: 'OBJ-FC', hostType: 'stageGate', hostId: 'G' + id, name: 'Membrane - Area', orderId: ord, orderReqId: 'rq', orderPart: 'A',
    targetType: 'statistical', statistic: 'average', direction: 'range', target: Object.assign({}, TGA), rangeSpec: { mode: 'minmax' }, unit: 'cm²', readCount: n });
  const rd = (kpiId, vals) => vals.map((v, i) => ({ id: kpiId + 'u' + i, kpiId: kpiId, value: v, timestamp: 2000 + i, calc: true }));
  const FC = { keyResults: [], stageGateSets: [], boards: [],
    stageGates: ['K61', 'K62', 'K63', 'K64'].map((k) => ({ id: 'G' + k, objectiveId: 'OBJ-FC', name: k, plannedDate: D_('2026-11-02'), actualDate: k === 'K64' ? null : D_('2026-11-02') })),
    kpis: [ka('K61', 'o1061', 10), ka('K62', 'o1062', 8), ka('K63', 'o1063', 5), ka('K64', 'o1064', 3)],
    kpiUpdates: [].concat(rd('K61', [224.4, 225.0, 225.6, 225.2, 224.8, 225.4, 225.0, 225.6, 225.2, 225.8]), rd('K62', [223.6, 224.4, 224, 224, 223.8, 224.2, 223.9, 224.1]),
      rd('K63', [225.6, 226.4, 226, 225.8, 226.2])) };
  const SA = { portfolio: { objectives: [{ id: 'OBJ-BD', divisionId: 'BD' }, { id: 'OBJ-FC', divisionId: 'FC' }], divisions: [], milestones: [], kpis: [], kpiUpdates: [] },
    docs: { FC: FC, BD: { keyResults: [], kpis: [], kpiUpdates: [], stageGates: [], stageGateSets: [], boards: [] } }, today: T_, todayIso: '2026-11-16', orders: { v: 1, seq: 1064, processes: {}, orders: OA } };
  const kA = (stat, part, quarter) => pk('', stat, { v: 1, follow: true, exclude: [], each: 'order', measure: 'reqReading', req: { name: 'Membrane', part: part || 'A' },
    scope: { orders: 'taken', quarter: quarter == null ? '' : quarter, product: '', customer: '', process: '' } }, { objectiveId: 'OBJ-BD', target: null, direction: null, unit: 'cm²' });
  const RA = (k) => C.pulledResult(k, SA, { fresh: true }) || { items: [], value: null };
  const whyA = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.num : x.why));
  const near3 = (x) => Math.round(x * 1000) / 1000;
  let r = RA(kA('sum'));
  eq([near3(r.value), whyA(r)], [3382, ['o1061/s61a:1351.2', 'o1061/s61b:900.8', 'o1062:noneShipped', 'o1063/s63:1130', 'o1064/s64:notTested']],
    'a total of the area: each shipment\'s samples × the order\'s area per unit, 3,382 cm²; one not shipped and one not tested wait');
  eq(r.items.filter((x) => x.counts).map((x) => [x.det.each, x.det.units, x.det.uw, x.det.on]), [[225.2, 6, 'samples', D_('2026-11-03')], [225.2, 4, 'samples', D_('2026-11-10')], [226, 5, 'samples', D_('2026-11-12')]],
    'each says what it multiplied: one sample\'s area, the samples shipped (the spare frames aren\'t on the requirement), when');
  eq([C.ordAreaTotal(kA('sum')), C.ordAreaTotal(kA('sum', 'V')), C.ordAreaTotal(kA('average')), C.ordAreaTotal(kA('sum', 'L'))], [true, true, false, false], 'only a total of an area or volume reads per shipment');
  r = RA(kA('average'));
  eq([near3(r.value), whyA(r)], [225.067, ['o1061:225.2', 'o1062:224', 'o1063:226', 'o1064:notTested']], 'an average reads one unit per order, as before');
  eq(near3(RA(kA('sum', 'A', 'current')).value), 3382, 'this quarter: the shipments in it; one not shipped has no date and isn\'t listed');
  eq(whyA(RA(kA('sum', 'A', '2026Q3'))), [], 'last quarter: nothing shipped in it');
  const tA = C.pulledTarget(kA('sum'), SA, { fresh: true });
  eq([near3(tA.target.lo), near3(tA.target.hi), tA.direction, tA.how, tA.n], [3996.18, 4104.18, 'range', 'req', 4],
    'left blank, its target: one sample\'s target for each sample shipped, tested yet or not (18 samples × 222.01 to 228.01 cm²)');
  /* in another unit (November 15): the same total in m², its readings and its target converted, never relabeled */
  const kAm = (stat) => { const k = kA(stat); k.pull.k = 0.0001; k.pull.unit = 'm²'; k.unit = 'm²'; return k; };
  const p12 = (x) => Number(x.toPrecision(12));
  r = RA(kAm('sum'));
  eq([p12(r.value), r.items.filter((x) => x.counts).map((x) => [x.num, x.det.each, x.det.unit])], [0.3382, [[0.13512, 0.02252, 'm²'], [0.09008, 0.02252, 'm²'], [0.113, 0.0226, 'm²']]],
    'shown in m² (November 15): 1,351.2 cm² is 0.13512 m², 225.2 cm² a sample 0.02252 m²; 3,382 cm² in all, 0.3382 m²');
  const tAm = C.pulledTarget(kAm('sum'), SA, { fresh: true });
  eq([p12(tAm.target.lo), p12(tAm.target.hi), tAm.direction], [0.399618, 0.410418, 'range'], 'its target from the orders in m² too: 3,996.18 to 4,104.18 cm²');
  eq([RA(Object.assign(kAm('countAbove'), { threshold: 0.0225 })).value, RA(Object.assign(kA('countAbove'), { threshold: 225 })).value, RA(Object.assign(kAm('countAbove'), { threshold: 225 })).value], [2, 2, 0],
    'a threshold reads the KPI\'s unit: one sample\'s area above 0.0225 m² as above 225 cm², two orders; 225 read as m², none');
  const kA0 = kA('sum'); kA0.pull.k = 0; kA0.pull.unit = 'm²';
  eq(p12(RA(kA0).value), 3382, 'a factor that isn\'t a positive number changes nothing');
  const K63 = FC.kpis.find((k) => k.id === 'K63');
  Object.assign(K63, { statistic: 'max', direction: 'down', target: 228.01 });
  eq([near3(RA(kA('sum')).value), near3(RA(kA('max')).items.find((x) => x.id === 'o1063').num)], [3382, 226.4],
    'checked at most: the target reads its largest sample (226.4), the total still each sample\'s average (226)');
  Object.assign(K63, { statistic: 'average', direction: 'range', target: Object.assign({}, TGA) });
  OA.o1061.shipments.pop();
  eq(near3(RA(kA('sum')).value), 2481.2, 'a shipment fewer, its area fewer: 1,351.2 + 1,130');
}

/* ---------------------------------------------------------------- the product-type spec (November 14) */
{
  /* Corey: "The adding KPI modal in execution should incorporate the new PO type specific fields to run statistics on
     or reference." Seven orders as of Mon Nov 16; a line's type is its own (custom lines) or its product's in Planning:
       PO-2001 Tamarack   (received Sep 21, last quarter) 10 membrane samples 150 × 150 mm, 12 µm, for an electrolyzer
       PO-2002 Kestrel    (Oct 12) line 1, 2 rolls of membrane 300 mm × 50 m, 25 µm (a custom line, typed membrane);
                          line 2, 40 CCMs: membrane 100 × 100 mm, active 70.7 × 70.7 mm, loadings 0.4 and 0.3 mg/cm²
       PO-2003 Ridgeline  (Nov 2) 6 membrane samples 100 × 50 mm, 12 µm, with a radical scavenger, its use not said
       PO-2004 Bluefin    (Nov 9) 2 stacks: 22 cells of 300 cm² at 2 A/cm², at most 2 V a cell, 25 kW
       PO-2005            (Nov 3) cancelled: 12 µm membrane, never counts
       PO-2006 Harbor     (Nov 10) 3 membrane samples, no spec yet
       PO-2007 Osprey     (Nov 11) a line of a product no longer in Planning, and no type of its own */
  const D_ = day, T_ = D_('2026-11-16');
  const ob = (id, no, cust, on, lines, extra) => Object.assign({ id: id, no: no, customer: cust, salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-FC', processId: 'built-to-order',
    receivedOn: D_(on), shipBy: D_('2026-12-18'), terms: 30, payments: [], shipments: [], steps: [], requirements: [], lines: lines }, extra || {});
  const OS = {
    o2001: ob('o2001', 2001, 'Tamarack Energy', '2026-09-21', [{ id: 'l1', productId: 'PRD-M12', qty: 10, unit: 'samples', unitPrice: 180, spec: { size: { L: 150, W: 150, tol: 1 }, thick: { V: 12, tol: 0.5 }, use: 'ez' } }]),
    o2002: ob('o2002', 2002, 'Kestrel Fuel Systems', '2026-10-12', [{ id: 'l1', custom: true, kind: 'membrane', desc: 'Roll goods', qty: 2, unit: 'rolls', unitPrice: 9000, spec: { form: 'roll', rollW: { V: 300 }, rollL: { V: 50 }, rolls: { V: 2 }, thick: { V: 25 } } },
      { id: 'l2', productId: 'PRD-CCM', qty: 40, unit: 'pieces', unitPrice: 95, spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 }, anLoad: { V: 0.4 }, caLoad: { V: 0.3 } } }]),
    o2003: ob('o2003', 2003, 'Ridgeline Power', '2026-11-02', [{ id: 'l1', productId: 'PRD-M12', qty: 6, unit: 'samples', unitPrice: 150, spec: { size: { L: 100, W: 50 }, thick: { V: 12 }, scavenger: true } }]),
    o2004: ob('o2004', 2004, 'Bluefin Hydrogen', '2026-11-09', [{ id: 'l1', productId: 'PRD-STK', qty: 2, unit: 'stacks', unitPrice: 61000, spec: { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, cellV: { V: 2 }, power: { V: 25 } } }]),
    o2005: ob('o2005', 2005, 'Corvid Labs', '2026-11-03', [{ id: 'l1', productId: 'PRD-M12', qty: 4, unit: 'samples', unitPrice: 150, spec: { thick: { V: 12 } } }], { cancelled: true }),
    o2006: ob('o2006', 2006, 'Harbor Cells', '2026-11-10', [{ id: 'l1', productId: 'PRD-M12', qty: 3, unit: 'samples', unitPrice: 150 }]),
    o2007: ob('o2007', 2007, 'Osprey Gas', '2026-11-11', [{ id: 'l1', productId: 'PRD-GONE', qty: 1, unit: 'pieces', unitPrice: 500, spec: { thick: { V: 12 } } }])
  };
  const SS = { portfolio: { objectives: [{ id: 'OBJ-BD', divisionId: 'BD' }, { id: 'OBJ-FC', divisionId: 'FC' }], divisions: [], milestones: [], kpis: [], kpiUpdates: [],
      products: [{ id: 'PRD-M12', name: 'Membrane 12', kind: 'membrane' }, { id: 'PRD-CCM', name: 'CCM 50', kind: 'ccm' }, { id: 'PRD-STK', name: 'Tera stack', kind: 'stack' }] },
    docs: { BD: { keyResults: [], kpis: [], kpiUpdates: [], stageGates: [], stageGateSets: [], boards: [] } }, today: T_, todayIso: '2026-11-16', orders: { v: 1, seq: 2007, processes: {}, orders: OS } };
  const kS = (measure, stat, field, scope) => pk('', stat, { v: 1, follow: true, exclude: [], each: 'order', measure: measure, field: field,
    scope: Object.assign({ orders: 'taken', quarter: '', product: '', customer: '', process: '' }, scope || {}) }, { objectiveId: 'OBJ-BD', target: null, direction: null, unit: '' });
  const RS = (k) => C.pulledResult(k, SS, { fresh: true }) || { items: [], value: null };
  const whyS = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.num : x.why));
  const r4 = (x) => (x == null ? x : Math.round(x * 10000) / 10000);
  const THK = { kind: 'membrane', key: 'thick' };
  let r = RS(kS('spec', 'average', THK));
  eq([r4(r.value), whyS(r)], [16.3333, ['o2001/l1:12', 'o2002/l1:25', 'o2003/l1:12', 'o2006/l1:noSpec']],
    'a spec value: each membrane line\'s thickness, (12 + 25 + 12) / 3; a line without it waits; cancelled, other types and untyped lines aren\'t listed');
  eq(r.items.map((x) => x.name), ['PO-2001 · Tamarack Energy', 'PO-2002 · Kestrel Fuel Systems · line 1', 'PO-2003 · Ridgeline Power', 'PO-2006 · Harbor Cells'], 'named by order, and by line when it has several');
  eq(whyS(RS(kS('spec', 'average', THK, { quarter: 'current' }))), ['o2002/l1:25', 'o2003/l1:12', 'o2006/l1:noSpec'], 'dated by the PO: this quarter leaves out Tamarack\'s, received in September');
  eq(whyS(RS(kS('spec', 'max', { kind: 'membrane', key: 'size', axis: 'W' }))), ['o2001/l1:150', 'o2002/l1:noSpec', 'o2003/l1:50', 'o2006/l1:noSpec'], 'a size reads its axis: the samples\' width; roll goods have none');
  r = RS(kS('specCalc', 'sum', { kind: 'membrane', calc: 'm2' }));
  eq([r4(r.value), whyS(r)], [30.255, ['o2001/l1:0.225', 'o2002/l1:30', 'o2003/l1:0.03', 'o2006/l1:noSpec']],
    'worked out: membrane for the order, 225 cm² × 10 = 0.225 m², 2 rolls × 0.3 m × 50 m = 30 m², 50 cm² × 6 = 0.03 m², 30.255 m² in all');
  eq(whyS(RS(kS('specCalc', 'sum', { kind: 'ccm', calc: 'anG' }))), ['o2002/l2:0.7997584'], 'anode metal for the order: 0.4 mg/cm² × 49.9849 cm² × 40 CCMs = 0.7997584 g');
  eq(whyS(RS(kS('specCalc', 'sum', { kind: 'stack', calc: 'powerOrder' }))), ['o2004/l1:50'], 'rated power for the order: 25 kW × 2 stacks');
  eq(C.pulledTarget(kS('spec', 'average', THK), SS, { fresh: true }), null, 'no target from the orders: a spec value is typed');
  /* the filters: which orders */
  const kR = (scope) => kS('received', 'count', undefined, scope);
  eq([RS(kR({})).value, RS(kR({ type: 'membrane' })).value, RS(kR({ type: 'ccm' })).value, RS(kR({ type: 'stack' })).value, RS(kR({ type: 'system' })).value], [6, 4, 1, 1, 0],
    'orders of a type: six orders (not the cancelled one), four with a membrane line (a custom line by its own type), one with CCMs, one with stacks');
  const idsS = (r) => r.items.map((x) => x.id + (x.counts ? '' : ':' + x.why));
  eq(idsS(RS(kR({ spec: { kind: 'membrane', key: 'thick', axis: 'V', v: 12 } }))), ['o2001', 'o2003'], 'with a spec value: 12 µm membrane (not the cancelled order, nor a line with no type)');
  eq(idsS(RS(kR({ spec: { kind: 'membrane', key: 'use', v: 'ez' } }))), ['o2001'], 'a choice: for an electrolyzer; one not said isn\'t');
  eq(idsS(RS(kR({ spec: { kind: 'membrane', key: 'form', v: 'samples', def: 'samples' } }))), ['o2001', 'o2003', 'o2006'], 'a choice not made reads its default: samples, the roll goods not');
  OS.o2006.lines[0].spec = { form: 'sheets' };
  eq([idsS(RS(kR({ spec: { kind: 'membrane', key: 'form', v: 'samples', def: 'samples', opts: ['samples', 'roll'] } }))), idsS(RS(kR({ spec: { kind: 'membrane', key: 'form', v: 'sheets', def: 'samples', opts: ['samples', 'roll'] } })))],
    [['o2001', 'o2003', 'o2006'], []], 'a choice not one of its options reads its default, as the order sheet shows it');
  delete OS.o2006.lines[0].spec;
  eq([idsS(RS(kR({ spec: { kind: 'membrane', key: 'scavenger', v: true } }))), idsS(RS(kR({ spec: { kind: 'membrane', key: 'scavenger', v: false } })))], [['o2003'], ['o2001', 'o2002', 'o2006']],
    'a flag: with a radical scavenger, or without (not ticked)');
  eq(whyS(RS(kR({ type: 'ccm', spec: { kind: 'membrane', key: 'thick', axis: 'V', v: 25 } }))), [], 'type and spec value together: a line of both (Kestrel\'s 25 µm is on its membrane line, not its CCMs)');
  eq(whyS(RS(kS('booked', 'sum', undefined, { type: 'stack' }))), ['o2004:122000'], 'any order measure keeps to them: the value of stack orders');
  eq(whyS(RS(kS('spec', 'average', THK, { spec: { kind: 'membrane', key: 'form', v: 'roll', def: 'samples' } }))), ['o2002/l1:25'], 'a spec value of the type read keeps to its lines: roll goods\' thickness');
  eq(whyS(RS(kS('spec', 'average', THK, { spec: { kind: 'ccm', key: 'anLoad', axis: 'V', v: 0.4 } }))), ['o2002/l1:25'], 'of another type, to its orders: membrane thickness on orders with 0.4 mg/cm² CCMs');
  OS.o2007.lines[0].kind = 'membrane';
  eq(whyS(RS(kS('spec', 'average', THK, { quarter: 'current' }))), ['o2002/l1:25', 'o2003/l1:12', 'o2006/l1:noSpec', 'o2007/l1:12'], 'a line typed when added counts by its own type, its product gone or not');
  /* Corey, November 14: "KPIs from spec values and derived from spec values should still have options for sum, etc." A
     Total counts every unit, as a total of an area does: one unit's value × the units on its line (roll goods, their
     rolls); a value for the line in all counts once; every other statistic reads one value a line */
  const whyU = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.num + (x.det.units != null ? '=' + x.det.units + '×' + x.det.each : '') : x.why));
  r = RS(kS('spec', 'sum', { kind: 'stack', key: 'power' }));
  eq([r.value, whyU(r), r.items[0].det.uw, RS(kS('spec', 'average', { kind: 'stack', key: 'power' })).value], [50, ['o2004/l1:50=2×25'], 'stacks', 25], 'a Total of rated power counts both stacks: 2 × 25 kW; the Average, one value a line');
  r = RS(kS('specCalc', 'sum', { kind: 'membrane', calc: 'areaEach' }));
  eq([r.value, whyU(r)], [302550, ['o2001/l1:2250=10×225', 'o2002/l1:300000=2×150000', 'o2003/l1:300=6×50', 'o2006/l1:noSpec', 'o2007/l1:noSpec']],
    'the area of each sample or roll, totalled (November 15): 10 × 225 cm², 2 rolls of 300 mm × 50 m (150,000 cm² each) and 6 × 50 cm²');
  eq([whyU(RS(kS('spec', 'sum', { kind: 'membrane', key: 'rollW' }))), whyU(RS(kS('spec', 'sum', { kind: 'membrane', key: 'rolls' })))],
    [['o2001/l1:noSpec', 'o2002/l1:600=2×300', 'o2003/l1:noSpec', 'o2006/l1:noSpec', 'o2007/l1:noSpec'], ['o2001/l1:noSpec', 'o2002/l1:2', 'o2003/l1:noSpec', 'o2006/l1:noSpec', 'o2007/l1:noSpec']],
    'roll goods count their rolls (2 × 300 mm), whatever their quantity says; the rolls themselves are the line\'s, counted once');
  const q3 = OS.o2003.lines[0].qty;
  delete OS.o2003.lines[0].qty;
  r = RS(kS('spec', 'sum', THK));
  eq([r.value, whyU(r)], [182, ['o2001/l1:120=10×12', 'o2002/l1:50=2×25', 'o2003/l1:noQty', 'o2006/l1:noSpec', 'o2007/l1:12=1×12']], 'a line with no quantity can\'t be totalled and waits');
  OS.o2003.lines[0].qty = q3;
  eq(whyU(RS(kS('specCalc', 'sum', { kind: 'membrane', calc: 'm2' }))).slice(0, 2), ['o2001/l1:0.225', 'o2002/l1:30'], 'a value for the order counts once');
  /* Corey, November 14: "Also allow spec values and derived from spec values from multiple order types. Ex: Producing a
     certain m2 of membrane is relevant to both the CCM and membrane orders so summing both membrane areas together would
     be ideal". pull.fields, a value per type */
  const kF = (measure, stat, fields, scope, extra) => { const k = kS(measure, stat, undefined, scope); delete k.pull.field; k.pull.fields = fields; Object.assign(k.pull, extra || {}); return k; };
  const M2 = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }];
  r = RS(kF('specCalc', 'sum', M2));
  eq([r4(r.value), whyS(r)], [30.655, ['o2001/l1:0.225', 'o2002/l1:30', 'o2002/l2:0.4', 'o2003/l1:0.03', 'o2006/l1:noSpec', 'o2007/l1:noSpec']],
    'membrane m² on membrane and CCM orders, as one: 0.225 + 30 + 0.4 (the CCMs) + 0.03 m²');
  eq([whyS(RS(kF('specCalc', 'sum', [M2[0], { kind: 'membrane', calc: 'areaEach' }]))).length, whyS(RS(kF('specCalc', 'sum', [M2[1]], {}, { field: M2[0] })))], [5, ['o2002/l2:0.4']],
    'a value per type, the first kept; pull.fields before pull.field');
  r = RS(kF('specCalc', 'sum', M2, { spec: { kind: 'membrane', key: 'form', v: 'roll', def: 'samples', opts: ['samples', 'roll'] } }));
  eq([r4(r.value), whyS(r)], [30.4, ['o2002/l1:30', 'o2002/l2:0.4']], 'a spec value of one type keeps to its lines, and the other types\' to its orders: roll goods and the CCMs ordered with them');
  eq([C.ordSpecPer({ kind: 'membrane', key: 'rolls' }), C.ordSpecPer({ kind: 'mea', key: 'testCells' }), C.ordSpecPer({ kind: 'stack', key: 'power' }), C.ordSpecPer({ kind: 'stack', calc: 'h2Order' }), C.ordSpecPer({ kind: 'stack', calc: 'h2' }),
    C.ordSpecUnits('membrane', { qty: 40, spec: { form: 'roll' } }), C.ordSpecUnits('stack', { qty: 0 }), C.ordSpecUnits('ccm', { qty: 250 })], ['line', 'line', 'unit', 'line', 'unit', 1, null, 250],
    'one unit\'s value or the line\'s; the units: roll goods at least one roll, else a quantity above 0');
  /* worked out, by hand */
  const ccm = { qty: 40, spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 }, anLoad: { V: 0.4 }, caLoad: { V: 0.3 } } };
  eq(['memArea', 'actArea', 'actShare', 'border', 'memM2', 'anMg', 'anG', 'caMg', 'caG'].map((k) => C.ordCalc('ccm', ccm, k)), [100, 49.9849, 49.9849, 14.65, 0.4, 19.99396, 0.7997584, 14.99547, 0.5998188],
    'a CCM: 100 cm² of membrane, 70.7² = 4,998.49 mm² active (50%), (29.3 + 29.3) / 4 = 14.65 mm border, 0.4 m² for 40, metal at 0.4 and 0.3 mg/cm²');
  const stk = { qty: 2, spec: { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, cellV: { V: 2 }, power: { V: 25 } } };
  eq(['current', 'h2', 'limitKw', 'powerOrder', 'h2Order'].map((k) => r4(C.ordCalc('stack', stk, k))), [600, 11.9141, 26.4, 50, 23.8282],
    'a stack: 300 cm² × 2 A/cm² = 600 A; 600 A × 22 cells / 2F × 2.016 g/mol = 11.91 kg/day; 600 × 22 × 2 V = 26.4 kW; two of them');
  const sys = { qty: 1, spec: { power: { V: 1000 }, sec: { V: 52 } } };
  eq(['h2', 'water', 'powerOrder', 'h2Order'].map((k) => r4(C.ordCalc('system', sys, k))), [461.5385, 4.1246, 1000, 461.5385], 'a system: 1,000 kW × 24 h / 52 kWh/kg = 461.5 kg/day; × 18.015 / 2.016 = 4.12 m³ of water');
  eq([C.ordCalc('membrane', { qty: 0, spec: { size: { L: 150, W: 150 } } }, 'm2'), C.ordCalc('stack', { qty: 2, spec: { active: { V: 300 } } }, 'current'), C.ordCalc('system', { spec: { power: { V: 10 }, sec: { V: 0 } } }, 'h2'), C.ordCalc('mea', ccm, 'nope')],
    [null, null, null, null], 'nothing worked out without its inputs: no quantity, no current density, no specific energy, an unknown value');
  eq([C.ordSpecNum({ spec: { size: { L: 150, W: 150 } } }, 'size', 'L'), C.ordSpecNum({ spec: { thick: { V: '12' } } }, 'thick'), C.ordSpecNum({}, 'thick'), C.ordLineKind({ kind: 'mea', productId: 'PRD-CCM' }, { 'PRD-CCM': 'ccm' }), C.ordLineKind({ kind: 'nope', productId: 'PRD-CCM' }, { 'PRD-CCM': 'ccm' })],
    [150, null, null, 'mea', 'ccm'], 'a spec number reads its axis, a number only; a line\'s own type beats its product\'s, a type unknown doesn\'t');
}

/* ---------------------------------------------------------------- on the POs, or delivering them (row 7) */
{
  /* Corey, November 14: "Sometimes we want to track KPIs on POs (ex: secure POs for x membrane area) or track KPIs on
     order progress (ex: produce x membrane area for POs or ship x membrane area)." Row 7's eight membrane and CCM orders
     on Fuel Cell's objectives, as of Mon Nov 16 (canvas boards 7.1 to 7.5, every figure on them):
       RID-CCM-1036  PO Sep 15, held to Oct 16: 250 CCMs on 100 × 100 mm; made 100 by Sep 29, 250 by Oct 9; shipped and
                     delivered in October
       TAM-MEM-1041  PO Sep 28, held to Oct 30: 2 rolls 500 mm × 40 m; made Oct 21, shipped Oct 27, delivered Nov 2
       BFH-MEM-1049  PO Oct 6, held to Oct 28: 30 samples 150 × 150 mm; 32 made Oct 22, 30 shipped, delivered Oct 30
       KES-CCM-1050  PO Oct 20, held to Dec 4: 400 CCMs on 120 × 120 mm; 60 made by Oct 30, 160 by Nov 13
       TAM-MEM-1052  PO Nov 2, held to Nov 20: 10 samples; made Nov 12, shipped Nov 13, not delivered yet
       COR-MEM-1054  PO Nov 9, held to Dec 11: 3 rolls 300 mm × 50 m; one made Nov 13
       HAR-CCM-1055  PO Nov 11, held to Jan 15: 200 CCMs on 100 × 100 mm
       RID-MEM-1057  PO Nov 13, held to Feb 12: 4 rolls 500 mm × 50 m */
  const d = day, T7 = d('2026-11-16');
  const line = (x) => Object.assign({ id: 'l1', productId: x.kind === 'ccm' ? 'PRD-CCM' : 'PRD-MEM' }, x);
  const mk = (no, ref, cust, po, held, l, ships, deliv) => ({ id: 'r' + no, no: no, ref: ref, customer: cust, salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-FC', processId: 'built-to-order',
    receivedOn: d(po), shipBy: d(held), terms: 30, payments: [], steps: [], requirements: [], lines: [line(l)],
    shipments: (ships || []).map((s, i) => ({ id: 'sh' + no + i, on: d(s[0]), lines: [{ lineId: 'l1', qty: s[1] }] })), acceptance: deliv ? { on: d(deliv), verdict: 'accepts' } : undefined });
  const log = (...xs) => ({ count: xs[xs.length - 1][1], log: xs.map((x) => ({ on: d(x[0]), count: x[1] })) });
  const roll = (w, len, n) => ({ form: 'roll', rollW: { V: w }, rollL: { V: len }, rolls: { V: n } });
  const OR = {};
  [mk(1036, 'RID-CCM-1036', 'Ridgeline Power', '2026-09-15', '2026-10-16', { kind: 'ccm', qty: 250, unit: 'pieces', unitPrice: 40, spec: { membrane: { L: 100, W: 100 } }, made: log(['2026-09-29', 100], ['2026-10-09', 250]) }, [['2026-10-14', 250]], '2026-10-20'),
    mk(1041, 'TAM-MEM-1041', 'Tamarack Energy', '2026-09-28', '2026-10-30', { kind: 'membrane', qty: 2, unit: 'rolls', unitPrice: 9000, spec: Object.assign(roll(500, 40, 2), { thick: { V: 12 } }), made: log(['2026-10-21', 2]) }, [['2026-10-27', 2]], '2026-11-02'),
    mk(1049, 'BFH-MEM-1049', 'Bluefin Hydrogen', '2026-10-06', '2026-10-28', { kind: 'membrane', qty: 30, unit: 'samples', unitPrice: 150, spec: { size: { L: 150, W: 150 }, thick: { V: 25 } }, made: log(['2026-10-22', 32]) }, [['2026-10-26', 30]], '2026-10-30'),
    mk(1050, 'KES-CCM-1050', 'Kestrel Fuel Systems', '2026-10-20', '2026-12-04', { kind: 'ccm', qty: 400, unit: 'pieces', unitPrice: 45, spec: { membrane: { L: 120, W: 120 } }, made: log(['2026-10-30', 60], ['2026-11-13', 160]) }),
    mk(1052, 'TAM-MEM-1052', 'Tamarack Energy', '2026-11-02', '2026-11-20', { kind: 'membrane', qty: 10, unit: 'samples', unitPrice: 150, spec: { size: { L: 150, W: 150 }, thick: { V: 12 } }, made: log(['2026-11-12', 10]) }, [['2026-11-13', 10]]),
    mk(1054, 'COR-MEM-1054', 'Corvid Labs', '2026-11-09', '2026-12-11', { kind: 'membrane', qty: 3, unit: 'rolls', unitPrice: 7000, spec: Object.assign(roll(300, 50, 3), { thick: { V: 18 } }), made: log(['2026-11-13', 1]) }),
    mk(1055, 'HAR-CCM-1055', 'Harbor Cells', '2026-11-11', '2027-01-15', { kind: 'ccm', qty: 200, unit: 'pieces', unitPrice: 40, spec: { membrane: { L: 100, W: 100 } } }),
    mk(1057, 'RID-MEM-1057', 'Ridgeline Power', '2026-11-13', '2027-02-12', { kind: 'membrane', qty: 4, unit: 'rolls', unitPrice: 11000, spec: Object.assign(roll(500, 50, 4), { thick: { V: 12 } }) })
  ].forEach((o) => { OR[o.id] = o; });
  const S7 = { portfolio: { objectives: [{ id: 'OBJ-BD', divisionId: 'BD' }, { id: 'OBJ-FC', divisionId: 'FC' }], divisions: [], milestones: [], kpis: [], kpiUpdates: [], products: [] },
    docs: { FC: { keyResults: [], kpis: [], kpiUpdates: [], stageGates: [], stageGateSets: [], boards: [] } }, today: T7, todayIso: '2026-11-16', orders: { v: 1, seq: 1057, processes: {}, orders: OR } };
  const k7 = (measure, stat, fields, scope, extra) => pk('', stat, Object.assign({ v: 1, follow: true, exclude: [], each: 'order', measure: measure, fields: fields,
    scope: Object.assign({ orders: 'delivered', quarter: 'current', product: '', customer: '', process: '' }, scope || {}) }, extra || {}), { objectiveId: 'OBJ-FC', target: null, direction: null, unit: '' });
  const R7 = (k) => C.pulledResult(k, S7, { fresh: true }) || { items: [], value: null };
  const T7t = (k) => { const t = C.pulledTarget(k, S7, { fresh: true }); return t ? t.target : null; };
  const M2 = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }];
  const prog = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.num + '/' + x.det.due : x.why));
  /* on the POs: what the POs ask for, when each arrives; the target is typed */
  let r = R7(Object.assign(k7('spec', 'sum', M2), { objectiveId: 'OBJ-BD', pull: Object.assign(k7('spec', 'sum', M2).pull, { scope: { orders: 'taken', quarter: 'current', product: '', customer: '', process: '' } }) }));
  eq([r.value, r.items.length, T7t(Object.assign(k7('spec', 'sum', M2), { objectiveId: 'OBJ-BD' }))], [153.66, 6, null],
    'board 7.2: membrane m² on the POs this quarter, from membrane and CCM lines, 153.66 m² on 6 POs; no target from the orders (Sam types 250 m²)');
  eq([R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all' })).value, R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all', type: 'ccm' })).value, T7t(k7('unitsOrdered', 'sum', undefined, { orders: 'all' }))],
    [647, 600, null], 'units on the POs this quarter, 647 of every kind; 600 CCMs (board 7.2), and no target from the orders');
  /* delivering them: the orders set the target, what the POs received this quarter ask for, the figure on the POs
     gives (Corey, November 18: "These numbers should be the same"; before, what the orders held to a date by the
     quarter's end had due, less what was done before it: 93.16 m²) */
  r = R7(k7('specMade', 'sum', M2));
  eq([r.value, T7t(k7('specMade', 'sum', M2)), prog(r)], [59.704, 153.66, ['r1036/l1:1.5/0', 'r1041/l1:40/0', 'r1049/l1:0.675/0.675', 'r1050/l1:2.304/5.76', 'r1052/l1:0.225/0.225', 'r1054/l1:15/45', 'r1055/l1:0/2', 'r1057/l1:0/100']],
    'made this quarter 59.704 of 153.66 m², what the six POs of this quarter ask for; the two September POs listed for what was made of them in it, no part of the target');
  eq(r.items.find((x) => x.id === 'r1050/l1').det, { stage: 'made', amt: 'spec', kind: 'ccm', done: 2.304, before: 0, due: 5.76, ordered: 5.76, units: 160, unitsBefore: 0, unitsNow: 160, unitsOrdered: 400, uw: 'pieces', last: d('2026-11-13'), on: d('2026-10-20'), line: 1 },
    'a line\'s progress: 160 of 400 made, latest Nov 13, 2.304 of the 5.76 m² its PO of Oct 20 asks for');
  eq([R7(k7('specShipped', 'sum', M2)).value, T7t(k7('specShipped', 'sum', M2)), R7(k7('specDelivered', 'sum', M2)).value, T7t(k7('specDelivered', 'sum', M2))], [43.4, 153.66, 43.175, 153.66],
    'shipped 43.4 of 153.66 m²; delivered 43.175 of 153.66 m² (TAM-MEM-1052 shipped, not delivered yet)');
  eq([R7(k7('specMade', 'sum', M2, { quarter: '' })).value, T7t(k7('specMade', 'sum', M2, { quarter: '' })), R7(k7('specMade', 'sum', M2, { quarter: 'next' })).value, T7t(k7('specMade', 'sum', M2, { quarter: 'next' }))],
    [60.704, 196.16, null, null], 'any time: everything made of every PO; next quarter: no PO and nothing made yet, no value and no target');
  eq([Number(R7(k7('specMade', 'average', M2)).value.toPrecision(12)), T7t(k7('specMade', 'average', M2))], [7.463, null], 'other statistics read one value a line, this quarter\'s POs with nothing made yet among them, and take no target from the orders');
  r = R7(k7('specMade', 'sum', [{ kind: 'membrane', calc: 'areaEach' }]));
  eq([r.value, T7t(k7('specMade', 'sum', [{ kind: 'membrane', calc: 'areaEach' }])), prog(r)], [559000, 1459000, ['r1041/l1:400000/0', 'r1049/l1:6750/6750', 'r1052/l1:2250/2250', 'r1054/l1:150000/450000', 'r1057/l1:0/1000000']],
    'one unit\'s value counts every unit made: 30 and 10 samples at 225 cm²; roll goods by the roll (November 15): 2 of 500 mm × 40 m made, 1 of 3 of 300 mm × 50 m; 4 rolls of 500 mm × 50 m ordered');
  /* value and units, an order at a time */
  r = R7(k7('valueMade', 'sum'));
  eq([r.value, T7t(k7('valueMade', 'sum')), r.items.map((x) => x.id + ':' + x.num)], [44200, 97000, ['r1036:6000', 'r1041:18000', 'r1049:4500', 'r1050:7200', 'r1052:1500', 'r1054:7000', 'r1055:0', 'r1057:0']],
    'value made this quarter at the order prices, $44,200 of the $97,000 this quarter\'s POs ask for (the 32nd BFH sample counts as one of 30)');
  eq([R7(k7('unitsMade', 'sum')).value, T7t(k7('unitsMade', 'sum')), R7(k7('valueDelivered', 'sum')).value, T7t(k7('valueDelivered', 'sum')), R7(k7('unitsDelivered', 'sum')).value, T7t(k7('unitsDelivered', 'sum'))],
    [353, 647, 32500, 97000, 282, 647], 'units made, 353 of 647; value delivered $32,500 of $97,000; units delivered 282 of 647');
  /* the same numbers: left blank, every stage aims at what on the POs counts for the same orders, in any period */
  const pos7 = (measure, fields, quarter) => { const v = R7(k7(measure, 'sum', fields, { quarter: quarter })).value; return v == null ? null : Number(v.toPrecision(12)); };
  const same7 = (quarter) => [pos7('spec', M2, quarter), T7t(k7('specMade', 'sum', M2, { quarter: quarter })), T7t(k7('specShipped', 'sum', M2, { quarter: quarter })), T7t(k7('specDelivered', 'sum', M2, { quarter: quarter })),
    pos7('booked', undefined, quarter), T7t(k7('valueMade', 'sum', undefined, { quarter: quarter })), T7t(k7('valueDelivered', 'sum', undefined, { quarter: quarter })),
    pos7('unitsOrdered', undefined, quarter), T7t(k7('unitsMade', 'sum', undefined, { quarter: quarter })), T7t(k7('unitsDelivered', 'sum', undefined, { quarter: quarter }))];
  eq(['current', '2026Q3', '', 'next'].map(same7), [[153.66, 153.66, 153.66, 153.66, 97000, 97000, 97000, 647, 647, 647], [42.5, 42.5, 42.5, 42.5, 28000, 28000, 28000, 252, 252, 252],
    [196.16, 196.16, 196.16, 196.16, 125000, 125000, 125000, 899, 899, 899], [null, null, null, null, null, null, null, null, null, null]],
    'membrane m², order value and units: on the POs, and the target made, shipped and delivered aim at, this quarter, last quarter, any time and next quarter');
  /* a PO with no date counts any time, never in a quarter; roll goods with no quantity still ask for their m², with
     nothing to count made against (the line waits), as on the POs counts them */
  const o57 = OR.r1057, l57 = o57.lines[0], keep57 = [o57.receivedOn, l57.qty];
  delete o57.receivedOn; delete l57.qty;
  eq([same7('').slice(0, 4), same7('current').slice(0, 4), R7(k7('specMade', 'sum', M2, { quarter: '' })).items.filter((x) => x.id === 'r1057/l1').map((x) => x.why + ':' + x.det.due)],
    [[196.16, 196.16, 196.16, 196.16], [53.66, 53.66, 53.66, 53.66], ['noQty:100']], 'RID-MEM-1057 with no PO date and no quantity: its 100 m² any time, waiting; not this quarter');
  o57.receivedOn = keep57[0]; l57.qty = keep57[1];
  /* a type picked: the new measures count only its lines (an order with membrane and CCM lines) */
  const mix = OR.r1052, keepL = mix.lines;
  mix.lines = keepL.concat([line({ id: 'l2', kind: 'ccm', qty: 50, unit: 'pieces', unitPrice: 30, spec: { membrane: { L: 100, W: 100 } }, made: log(['2026-11-12', 50]) })]);
  eq([R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all', type: 'ccm' })).value, R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all', type: 'membrane' })).value, R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all' })).value,
    R7(k7('unitsMade', 'sum', undefined, { type: 'membrane' })).value, R7(k7('valueMade', 'sum', undefined, { type: 'ccm' })).value],
    [650, 47, 697, 43, 14700], 'with a type picked, the units ordered, made and their value count its lines only: TAM-MEM-1052\'s 50 CCMs count as CCMs, its 10 samples as membrane');
  eq(['ccm', 'membrane'].map((ty) => [R7(k7('unitsOrdered', 'sum', undefined, { orders: 'all', type: ty })).value, T7t(k7('unitsMade', 'sum', undefined, { orders: 'all', type: ty })), T7t(k7('unitsDelivered', 'sum', undefined, { orders: 'all', type: ty }))]),
    [[650, 650, 650], [47, 47, 47]], 'and the units made and delivered aim at the units of its lines on the POs');
  mix.lines = keepL;
  /* left out by hand: neither its value nor its target */
  eq([R7(k7('specMade', 'sum', M2, {}, { exclude: ['r1050/l1'] })).value, T7t(k7('specMade', 'sum', M2, {}, { exclude: ['r1050/l1'] }))], [57.4, 147.9], 'a line left out by hand takes its 2.304 of 5.76 m² with it');
  /* made: the count kept with its date; before the log, its count as of the finished date; never less than shipped */
  const o52 = OR.r1052, l52 = o52.lines[0], keep52 = l52.made;
  l52.made = { count: 10 }; o52.made = { finishedOn: d('2026-10-01') };
  eq([C.ordLineDone(o52, l52, 'made', d('2026-10-01')), C.ordLineDone(o52, l52, 'made', d('2026-09-30'))], [10, 0], 'a count from before the log: as of the order\'s finished date');
  delete l52.made; delete o52.made;
  eq([C.ordLineDone(o52, l52, 'made', d('2026-11-12')), C.ordLineDone(o52, l52, 'made', d('2026-11-13'))], [0, 10], 'nothing recorded made: what shipped was made, on its ship date');
  l52.made = keep52;
  OR.r1049.acceptance.verdict = 'rejects';
  eq(R7(k7('specDelivered', 'sum', M2)).value, 42.5, 'a delivery rejected isn\'t delivered');
  OR.r1049.acceptance.verdict = 'accepts';
  eq([C.ordLineDone(OR.r1049, OR.r1049.lines[0], 'made', T7), C.ordLineDone(OR.r1036, OR.r1036.lines[0], 'made', d('2026-09-30')), C.ordLineDone(OR.r1036, OR.r1036.lines[0], 'delivered', d('2026-10-19'))], [30, 100, 0],
    'at most the quantity (32 made for 30); the count by a day (100 by the end of September); delivered once received');
}

/* ---------------------------------------------------------------- units, and reading several types (November 15) */
{
  /* Corey, November 15: "1. The KPIs units should be able to be changed. Ex: Sometimes m2 makes sense and sometimes cm2
     makes sense. 2. Membrane area required with 'deliver on them' works for CCMs, but it does not recognize the membrane
     orders. We need an audit of the cross order type KPI logic." Four orders Fuel Cell delivers, as of Mon Nov 16:
       NOR-MEM-2101  PO Nov 2, held to Nov 13: 40 m² of HP membrane, ordered by the m², no sizes; 25 m² shipped Nov 10
       KES-MEM-2102  PO Nov 3, held to Nov 20: 2,000 cm² of membrane, by the cm², no sizes; nothing shipped
       RID-CCM-2103  PO Nov 4, held to Nov 25: 100 CCMs on 100 × 100 mm (100 cm² each); 40 shipped Nov 12
       TAM-MEM-2104  PO Nov 5, held to Nov 30: 20 samples 150 × 150 mm (225 cm² each); all 20 shipped Nov 11
     Membrane for the order: 40, 0.2, 1 and 0.45 m². Shipped this quarter: 25 + 0 + 0.4 + 0.45 = 25.85 m², against
     40 + 0.2 + 1 + 0.45 = 41.65 m² due. Before, the two ordered by area had no sizes and waited: 0.85 of 1.45 m² */
  const d = day, T9 = d('2026-11-16');
  const mk = (no, ref, po, held, l, ships) => ({ id: 'u' + no, no: no, ref: ref, customer: ref.slice(0, 3), salesObjectiveId: 'OBJ-BD', deliveringObjectiveId: 'OBJ-FC', processId: 'built-to-order',
    receivedOn: d(po), shipBy: d(held), terms: 30, payments: [], steps: [], requirements: [], lines: [Object.assign({ id: 'l1', productId: l.kind === 'ccm' ? 'PRD-CCM' : 'PRD-MEM' }, l)],
    shipments: (ships || []).map((s, i) => ({ id: 'sh' + no + i, on: d(s[0]), lines: [{ lineId: 'l1', qty: s[1] }] })) });
  const OU = {};
  [mk(2101, 'NOR-MEM-2101', '2026-11-02', '2026-11-13', { qty: 40, unit: 'm²', unitPrice: 300 }, [['2026-11-10', 25]]),
    mk(2102, 'KES-MEM-2102', '2026-11-03', '2026-11-20', { qty: 2000, unit: 'cm2', unitPrice: 0.04 }),
    mk(2103, 'RID-CCM-2103', '2026-11-04', '2026-11-25', { kind: 'ccm', qty: 100, unit: 'pieces', unitPrice: 40, spec: { membrane: { L: 100, W: 100 } } }, [['2026-11-12', 40]]),
    mk(2104, 'TAM-MEM-2104', '2026-11-05', '2026-11-30', { qty: 20, unit: 'samples', unitPrice: 150, spec: { size: { L: 150, W: 150 } } }, [['2026-11-11', 20]])
  ].forEach((o) => { OU[o.id] = o; });
  const SU = { portfolio: { objectives: [{ id: 'OBJ-BD', divisionId: 'BD' }, { id: 'OBJ-FC', divisionId: 'FC' }], divisions: [], milestones: [], kpis: [], kpiUpdates: [], products: [{ id: 'PRD-MEM', kind: 'membrane' }, { id: 'PRD-CCM', kind: 'ccm' }] },
    docs: { FC: { keyResults: [], kpis: [], kpiUpdates: [], stageGates: [], stageGateSets: [], boards: [] } }, today: T9, todayIso: '2026-11-16', orders: { v: 1, seq: 2104, processes: {}, orders: OU } };
  const kU = (measure, stat, fields, extra) => pk('', stat, Object.assign({ v: 1, follow: true, exclude: [], each: 'order', measure: measure, fields: fields,
    scope: { orders: 'delivered', quarter: 'current', product: '', customer: '', process: '' } }, extra || {}), { objectiveId: 'OBJ-FC', target: null, direction: null, unit: '' });
  const RU = (k) => C.pulledResult(k, SU, { fresh: true }) || { items: [], value: null };
  const TU = (k) => { const t = C.pulledTarget(k, SU, { fresh: true }); return t ? t.target : null; };
  const p12 = (x) => (x == null ? x : Number(x.toPrecision(12)));
  const progU = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.num + '/' + x.det.due : x.why));
  const M2 = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }];
  eq([C.ordCalc('membrane', OU.u2101.lines[0], 'm2'), C.ordCalc('membrane', OU.u2102.lines[0], 'm2'), C.ordCalc('membrane', OU.u2101.lines[0], 'areaEach'), C.ordAreaQty({ qty: 500, unit: 'sq ft' }), C.ordAreaQty({ qty: 5, unit: 'samples' }), C.ordAreaUnit(' M2 ')],
    [40, 0.2, null, 46.45152, null, 'm²'], 'ordered by area: 40 m², 2,000 cm² is 0.2 m², 500 sq ft 46.45 m²; no area of each; samples aren\'t an area');
  eq(['square metres', 'Sq. Ft', 'CM²', 'm 2', 'rolls'].map(C.ordAreaUnit), ['m²', 'ft²', 'cm²', 'm²', ''], 'area units as people type them');
  let r = RU(kU('specShipped', 'sum', M2));
  eq([p12(r.value), p12(TU(kU('specShipped', 'sum', M2))), progU(r)], [25.85, 41.65, ['u2101/l1:25/40', 'u2102/l1:0/0.2', 'u2103/l1:0.4/1', 'u2104/l1:0.45/0.45']],
    'membrane and CCM lines read as one, the membrane ordered by area too: 25.85 of 41.65 m² shipped');
  eq([p12(RU(kU('spec', 'sum', M2)).value), p12(RU(kU('specCalc', 'sum', [{ kind: 'membrane', calc: 'm2' }])).value)], [41.65, 40.65], 'on the POs: 41.65 m²; the membrane alone, 40.65 m²');
  /* in cm²: each type's value times its factor (what the builder saves from kit/orders.js unitFactor) */
  const M2cm = [{ kind: 'membrane', calc: 'm2', k: 10000 }, { kind: 'ccm', calc: 'memM2', k: 10000 }];
  r = RU(kU('specShipped', 'sum', M2cm, { unit: 'cm²' }));
  eq([p12(r.value), p12(TU(kU('specShipped', 'sum', M2cm, { unit: 'cm²' }))), progU(r), r.items[2].det.ordered], [258500, 416500, ['u2101/l1:250000/400000', 'u2102/l1:0/2000', 'u2103/l1:4000/10000', 'u2104/l1:4500/4500'], 10000],
    'the same in cm²: 258,500 of 416,500 cm², every reading and its target converted');
  /* types in two units of one kind: a CCM's membrane area each (cm²) with the membrane for the order (m²), in m² */
  const MIX = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memArea', k: 0.0001 }];
  eq([p12(RU(kU('specShipped', 'sum', MIX)).value), p12(TU(kU('specShipped', 'sum', MIX))), progU(RU(kU('specShipped', 'sum', MIX)))[2]], [25.85, 41.65, 'u2103/l1:0.4/1'],
    'a CCM\'s area each, 100 cm² × 100 CCMs in m², adds to the membrane in m²: the same 25.85 of 41.65');
  eq([RU(kU('specShipped', 'countAbove', M2cm, { unit: 'cm²' })).value, RU(Object.assign(kU('specShipped', 'countAbove', M2cm), { threshold: 3000 })).value, RU(Object.assign(kU('specShipped', 'countAbove', M2), { threshold: 0.3 })).value],
    [3, 3, 3], 'a threshold in the KPI\'s unit: above 3,000 cm² as above 0.3 m²');
  /* the area of each sample or roll: 20 samples of 225 cm²; ordered by area, no area of each: it waits */
  eq(progU(RU(kU('specShipped', 'sum', [{ kind: 'membrane', calc: 'areaEach' }]))), ['u2101/l1:noSpec', 'u2102/l1:noSpec', 'u2104/l1:4500/4500'], 'the area of each: the samples\'; a quantity in m² has no "each"');
  /* before November 15, what the membrane ordered by area read: nothing */
  const keep = [OU.u2101.lines[0].unit, OU.u2102.lines[0].unit];
  OU.u2101.lines[0].unit = 'sheets'; OU.u2102.lines[0].unit = 'pieces';
  eq([p12(RU(kU('specShipped', 'sum', M2)).value), progU(RU(kU('specShipped', 'sum', M2))).slice(0, 2)], [0.85, ['u2101/l1:noSpec', 'u2102/l1:noSpec']], 'a unit the table doesn\'t know waits, as every membrane ordered by area did before');
  OU.u2101.lines[0].unit = keep[0]; OU.u2102.lines[0].unit = keep[1];
}

console.log(f ? `\n${f}/${n} FAILED` : `\nPASS — ${n} pulled KPI assertions green`); process.exit(f ? 1 : 0);

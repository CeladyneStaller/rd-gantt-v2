/* MERGE.three: the portfolio merge that runs when a save is refused because someone saved first.

     node test/merge.js
*/
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'kit', 'merge.js'), 'utf8');
const MERGE = new Function(src + '\n;return MERGE;')();
const REPAIR = new Function(fs.readFileSync(path.join(__dirname, '..', 'kit', 'repair.js'), 'utf8') + '\n;return REPAIR;')();   // portfolio lists (December 4)

let PASS = 0, FAIL = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) PASS++; else { FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w); }
}
const clone = (x) => JSON.parse(JSON.stringify(x));

const base = {
  objectives: [
    { id: 'OBJ-1', statement: 'Qualify the stack', plannedEnd: 100, owners: ['a@x'] },
    { id: 'OBJ-2', statement: 'Lock components', plannedEnd: 120, owners: ['b@x'] }
  ],
  milestones: [{ id: 'MS-1', name: 'Build 2', plannedDate: 90 }],
  kpis: [],
  milestoneState: { 'MS-1': { status: 'active' } },
  divisions: [{ id: 'DIV-EL', name: 'Electrolyzer', order: 1 }]
};

/* 1. different records: both changes kept */
{
  const mine = clone(base); mine.objectives[0].statement = 'Qualify the 10-cell stack';
  const theirs = clone(base); theirs.objectives[1].plannedEnd = 127;
  const r = MERGE.three(base, mine, theirs);
  eq('different records: ok', r.ok, true);
  eq('different records: mine', r.value.objectives[0].statement, 'Qualify the 10-cell stack');
  eq('different records: theirs', r.value.objectives[1].plannedEnd, 127);
}
/* 2. different fields of one record: both kept (a finish moved from Execution survives a Planning rename) */
{
  const mine = clone(base); mine.objectives[0].statement = 'Renamed here';
  const theirs = clone(base); theirs.objectives[0].plannedEnd = 107;
  const r = MERGE.three(base, mine, theirs);
  eq('one record, two fields', [r.ok, r.value.objectives[0].statement, r.value.objectives[0].plannedEnd], [true, 'Renamed here', 107]);
}
/* 3. the same field: this page's value wins (today's Planning re-applies your change) */
{
  const mine = clone(base); mine.objectives[0].plannedEnd = 111;
  const theirs = clone(base); theirs.objectives[0].plannedEnd = 107;
  const r = MERGE.three(base, mine, theirs);
  eq('same field: mine wins', [r.ok, r.value.objectives[0].plannedEnd], [true, 111]);
}
/* 4. additions on both sides with different ids: both kept, theirs first then mine */
{
  const mine = clone(base); mine.kpis.push({ id: 'KPI-A', name: 'Mine' });
  const theirs = clone(base); theirs.kpis.push({ id: 'KPI-B', name: 'Theirs' });
  const r = MERGE.three(base, mine, theirs);
  eq('both added', [r.ok, r.value.kpis.map((k) => k.id)], [true, ['KPI-B', 'KPI-A']]);
}
/* 5. the same new id on both sides with different content: a clash */
{
  const mine = clone(base); mine.kpis.push({ id: 'KPI-A', name: 'Mine' });
  const theirs = clone(base); theirs.kpis.push({ id: 'KPI-A', name: 'Theirs' });
  const r = MERGE.three(base, mine, theirs);
  eq('id collision', r.ok, false);
}
/* 6. deletes: mine deletes an untouched record -> gone; they delete a record I didn't touch -> gone */
{
  const mine = clone(base); mine.objectives = mine.objectives.filter((o) => o.id !== 'OBJ-2');
  const theirs = clone(base); theirs.milestones = [];
  const r = MERGE.three(base, mine, theirs);
  eq('clean deletes', [r.ok, r.value.objectives.map((o) => o.id), r.value.milestones], [true, ['OBJ-1'], []]);
}
/* 7. I delete what they changed: a clash */
{
  const mine = clone(base); mine.objectives = mine.objectives.filter((o) => o.id !== 'OBJ-2');
  const theirs = clone(base); theirs.objectives[1].statement = 'Changed there';
  eq('delete vs change', MERGE.three(base, mine, theirs).ok, false);
}
/* 8. they delete what I changed: a clash */
{
  const mine = clone(base); mine.objectives[1].statement = 'Changed here';
  const theirs = clone(base); theirs.objectives = theirs.objectives.filter((o) => o.id !== 'OBJ-2');
  eq('change vs delete', MERGE.three(base, mine, theirs).ok, false);
}
/* 9. maps keyed by id merge per key */
{
  const mine = clone(base); mine.milestoneState['MS-1'] = { status: 'paused' };
  const theirs = clone(base); theirs.milestoneState['MS-9'] = { status: 'active' };
  const r = MERGE.three(base, mine, theirs);
  eq('map keys', [r.ok, r.value.milestoneState], [true, { 'MS-1': { status: 'paused' }, 'MS-9': { status: 'active' } }]);
}
/* 9b. tentative goals (December 4): records appended on two pages at once, each with its own id, both kept */
{
  const b = clone(base); b.commitState = [{ id: 'CMT-1', kind: 'initiative', itemId: 'INI-1', status: 'tentative', day: 2480 }];
  const mine = clone(b); mine.commitState.push({ id: 'CMT-2', kind: 'initiative', itemId: 'INI-1', status: 'committed', day: 2481 });
  const theirs = clone(b); theirs.commitState.push({ id: 'CMT-3', kind: 'milestone', itemId: 'MS-1', status: 'tentative', day: 2481 });
  const r = MERGE.three(b, mine, theirs);
  eq('commitment records from two pages', [r.ok, r.value.commitState.map((x) => x.id)], [true, ['CMT-1', 'CMT-3', 'CMT-2']]);
  /* the first records, made on two pages: a saved portfolio without the list is repaired to an empty one on load and before
     the merge, so the list merges record by record as above (kit/repair.js) */
  const b0 = clone(base); delete b0.commitState; REPAIR.portfolio(b0);
  const first = clone(b0); first.commitState.push({ id: 'CMT-1', kind: 'milestone', itemId: 'MS-1', status: 'tentative', day: 2481 });
  const other = clone(base); delete other.commitState; REPAIR.portfolio(other); other.commitState.push({ id: 'CMT-2', kind: 'initiative', itemId: 'INI-1', status: 'tentative', day: 2481 });
  const r2 = MERGE.three(b0, first, other);
  eq('the first records, made on two pages', [Array.isArray(b0.commitState), r2.ok, r2.value.commitState.map((x) => x.id)], [true, true, ['CMT-2', 'CMT-1']]);
}
/* 10. lists without ids (owners) merge as sets (safe saving, December 21): each side's additions and removals; one that
   both replaced is the same thing changed twice, and mine wins */
{
  const mine = clone(base); mine.objectives[0].owners = ['a@x', 'c@x'];
  const theirs = clone(base); theirs.objectives[0].owners = ['d@x'];
  eq('plain list, both changed', MERGE.three(base, mine, theirs).value.objectives[0].owners, ['d@x', 'c@x']);
  mine.objectives[0].owners = ['c@x'];
  eq('plain list, one replaced by both', MERGE.three(base, mine, theirs).value.objectives[0].owners, ['c@x']);
  const mine2 = clone(base);
  eq('plain list, theirs only', MERGE.three(base, mine2, theirs).value.objectives[0].owners, ['d@x']);
}
/* 11. nothing changed on this side: theirs exactly */
{
  const theirs = clone(base); theirs.divisions.push({ id: 'DIV-FC', name: 'Fuel Cell', order: 2 });
  const r = MERGE.three(base, clone(base), theirs);
  eq('mine unchanged -> theirs', r.value, theirs);
}
/* 12. inputs are never modified */
{
  const b = clone(base), m = clone(base), t = clone(base);
  m.objectives[0].statement = 'x'; t.objectives[1].statement = 'y';
  const m0 = JSON.stringify(m), t0 = JSON.stringify(t), b0 = JSON.stringify(b);
  MERGE.three(b, m, t);
  eq('inputs untouched', [JSON.stringify(b) === b0, JSON.stringify(m) === m0, JSON.stringify(t) === t0], [true, true, true]);
}
/* 13. a field added on both sides with different values: mine */
{
  const mine = clone(base); mine.objectives[0].note = 'mine';
  const theirs = clone(base); theirs.objectives[0].note = 'theirs';
  eq('field added both sides', MERGE.three(base, mine, theirs).value.objectives[0].note, 'mine');
}
/* 14. a field removed here and untouched there: removed; removed there and untouched here: removed */
{
  const mine = clone(base); delete mine.objectives[0].owners;
  const theirs = clone(base); delete theirs.objectives[1].owners;
  const r = MERGE.three(base, mine, theirs);
  eq('field removals', [r.ok, 'owners' in r.value.objectives[0], 'owners' in r.value.objectives[1]], [true, false, false]);
}
/* 15. layered OKRs (December 7): an objective's link to the objective above changes as one value */
{
  const b2 = clone(base); b2.objectives[0].parent = { objectiveId: 'OBJ-2' };
  const mine = clone(b2); mine.objectives[0].parent = { objectiveId: 'OBJ-2', direct: 'KR-1' };
  const theirs = clone(b2); theirs.objectives[0].parent = { objectiveId: 'OBJ-2', feeds: [{ kpiId: 'KPI-9', krId: 'KR-2' }] };
  const r = MERGE.three(b2, mine, theirs);
  eq('a link changed on both sides: this page\'s, never a mix', [r.ok, r.value.objectives[0].parent], [true, { objectiveId: 'OBJ-2', direct: 'KR-1' }]);
  const m2 = clone(b2); m2.objectives[0].parent = { objectiveId: 'OBJ-3' };
  const t2 = clone(b2); t2.objectives[0].parent = { objectiveId: 'OBJ-2', direct: 'KR-2' };
  eq('moved here, linked there: no key result of the old objective carried over', MERGE.three(b2, m2, t2).value.objectives[0].parent, { objectiveId: 'OBJ-3' });
  eq('linked there only: theirs', MERGE.three(b2, clone(b2), t2).value.objectives[0].parent, { objectiveId: 'OBJ-2', direct: 'KR-2' });
  const m3 = clone(base); m3.objectives[0].parent = { objectiveId: 'OBJ-2', direct: 'KR-1' };
  const t3 = clone(base); t3.objectives[0].parent = { objectiveId: 'OBJ-2', feeds: [{ kpiId: 'KPI-9', krId: 'KR-2' }] };
  eq('a link added on both sides: this page\'s', MERGE.three(base, m3, t3).value.objectives[0].parent, { objectiveId: 'OBJ-2', direct: 'KR-1' });
  const t4 = clone(b2); t4.objectives[0].statement = 'Renamed there';
  const r4 = MERGE.three(b2, mine, t4);
  eq('a link here, a rename there: both', [r4.value.objectives[0].parent, r4.value.objectives[0].statement], [{ objectiveId: 'OBJ-2', direct: 'KR-1' }, 'Renamed there']);
  const b5 = clone(base); b5.okrLinks = { owners: false, by: 'a@x', at: 1 };
  const m5 = clone(b5); m5.okrLinks = { owners: true, by: 'b@x', at: 2 };
  const t5 = clone(b5); t5.okrLinks = { owners: false, by: 'c@x', at: 3 };
  eq('the setting: this page\'s, whole', MERGE.three(b5, m5, t5).value.okrLinks, { owners: true, by: 'b@x', at: 2 });
  const m7 = clone(b5); m7.okrLinks = { owners: true, by: 'b@x', at: 1 };
  const t7 = clone(b5); t7.okrLinks = { owners: false, by: 'c@x', at: 3 };
  eq('the setting: who and when never mix', MERGE.three(b5, m7, t7).value.okrLinks, { owners: true, by: 'b@x', at: 1 });
  const b6 = clone(base); b6.objectives[1].note = { a: 1, b: 1 };
  const m6 = clone(b6); m6.objectives[1].note = { a: 2, b: 1 };
  const t6 = clone(b6); t6.objectives[1].note = { a: 1, b: 2 };
  eq('other objects still merge field by field', MERGE.three(b6, m6, t6).value.objectives[1].note, { a: 2, b: 2 });
}
/* 16. REPAIR drops a link to an objective that isn't there, to itself, or of the wrong shape, and breaks a stored loop */
{
  const RD = require(require('./engine_path'));
  const R2 = new Function('RD', fs.readFileSync(path.join(__dirname, '..', 'kit', 'repair.js'), 'utf8') + '\n;return REPAIR;')(RD);
  const P = clone(base);
  P.objectives.push({ id: 'OBJ-3', parent: { objectiveId: 'OBJ-1', direct: 'KR-1' } }, { id: 'OBJ-4', parent: { objectiveId: 'OBJ-GONE' } }, { id: 'OBJ-5', parent: { objectiveId: 'OBJ-5' } },
    { id: 'OBJ-6', parent: 'OBJ-1' }, { id: 'OBJ-7', parent: { direct: 'KR-1' } }, { id: 'OBJ-8', parent: null });
  P.objectives[0].parent = { objectiveId: 'OBJ-2' };
  P.objectives[1].parent = { objectiveId: 'OBJ-1' };
  R2.portfolio(P);
  eq('repaired links', P.objectives.map((o) => [o.id, 'parent' in o ? o.parent : 'none']), [
    ['OBJ-1', 'none'], ['OBJ-2', { objectiveId: 'OBJ-1' }], ['OBJ-3', { objectiveId: 'OBJ-1', direct: 'KR-1' }], ['OBJ-4', 'none'], ['OBJ-5', 'none'], ['OBJ-6', 'none'], ['OBJ-7', 'none'], ['OBJ-8', 'none']]);
  const before = JSON.stringify(P);
  R2.portfolio(P);
  eq('repairing again changes nothing', JSON.stringify(P), before);
}
/* 17. a division's document (the plan lock, December 8: Planning's Locked and Objective versions merge rather than drop
   when Execution saved first): versions added on each side are both kept; the same version written twice clashes */
{
  const ex = { keyResults: [{ id: 'KR-1', objectiveId: 'OBJ-1', statement: 'Hold 1.85 V' }], kpis: [], stageGates: [{ id: 'SG-1', objectiveId: 'OBJ-1', name: 'Build', plannedDate: 10 }],
    planVersions: [{ id: 'PV-OBJ-1-1', objectiveId: 'OBJ-1', v: 1, kind: 'lock', committedDay: 5, reason: 'plan as locked', snapshot: { gates: [] } }] };
  const mine = clone(ex);
  mine.planVersions.push({ id: 'PV-OBJ-2-1', objectiveId: 'OBJ-2', v: 1, kind: 'lock', committedDay: 9, reason: 'locked with Q4', snapshot: { gates: [] } });
  const theirs = clone(ex);
  theirs.planVersions.push({ id: 'PV-OBJ-1-2', objectiveId: 'OBJ-1', v: 2, kind: 'okr', committedDay: 9, reason: 'HFR', snapshot: { gates: [] } });
  theirs.stageGates[0].actualDate = 9;
  const m = MERGE.three(ex, mine, theirs);
  eq('both versions kept, their gate passed', [m.ok, m.value.planVersions.map((v) => v.id), m.value.stageGates[0].actualDate], [true, ['PV-OBJ-1-1', 'PV-OBJ-1-2', 'PV-OBJ-2-1'], 9]);
  const mine2 = clone(ex);
  mine2.planVersions.push({ id: 'PV-OBJ-1-2', objectiveId: 'OBJ-1', v: 2, kind: 'objective', committedDay: 9, reason: 'Dates', snapshot: { gates: [] } });
  const m2 = MERGE.three(ex, mine2, theirs);
  eq('the same version written on both sides, as is: a clash', [m2.ok, m2.clashes.length > 0], [false, true]);
  mine2.planVersions.push({ id: 'PV-OBJ-1-3', objectiveId: 'OBJ-1', v: 3, kind: 'objective', committedDay: 9, reason: 'More', snapshot: { gates: [] } },
    { id: 'PV-OBJ-2-1', objectiveId: 'OBJ-2', v: 1, kind: 'lock', committedDay: 9, reason: 'other objective', snapshot: { gates: [] } });
  const r2 = MERGE.versionsAfter(ex, mine2, theirs);
  eq('renumbered after theirs, in order; another objective’s untouched', r2.planVersions.map((v) => [v.id, v.v, v.reason]),
    [['PV-OBJ-1-1', 1, 'plan as locked'], ['PV-OBJ-1-3', 3, 'Dates'], ['PV-OBJ-1-4', 4, 'More'], ['PV-OBJ-2-1', 1, 'other objective']]);
  eq('mine itself unchanged', mine2.planVersions[1].v, 2);
  const m3 = MERGE.three(ex, r2, theirs);
  eq('then both histories merge', [m3.ok, m3.value.planVersions.filter((v) => v.objectiveId === 'OBJ-1').map((v) => [v.v, v.kind])], [true, [[1, 'lock'], [2, 'okr'], [3, 'objective'], [4, 'objective']]]);
  eq('nothing of theirs new: mine as it is', MERGE.versionsAfter(ex, mine2, ex) === mine2, true);
}
/* 18. the plan lock's records (December 8): two pages' first ones both kept, once a load has repaired the list in */
{
  const P0 = clone(base); REPAIR.portfolio(P0);
  eq('repair adds the records list', P0.planLockLog, []);
  const a = clone(P0); a.planLockLog.push({ id: 'LK-OBJ-1-1', objectiveId: 'OBJ-1', act: 'locked', day: 5, by: 'a@x', reason: '' });
  const b = clone(P0); b.planLockLog.push({ id: 'LK-OBJ-2-1', objectiveId: 'OBJ-2', act: 'locked', day: 5, by: 'b@x', reason: '' });
  eq('both kept', MERGE.three(P0, a, b).value.planLockLog.map((r) => r.id), ['LK-OBJ-2-1', 'LK-OBJ-1-1']);
}
/* names that follow from what a record is about, not given out (December 22): the objective that continues another, a closed
   objective's copy, an order's line saying where it went. Made on both sides they are one thing; a name given out twice is two */
{
  const both = (id, k) => { const row = (by) => ({ [k || 'id']: id, by: by }), r = MERGE.rebase([{ l: [] }, { l: [row('mine')] }], { l: [row('theirs')] }, {}); return [r.lost.length, r.value.l.map((x) => x[k || 'id'])]; };
  [['OBJ-FC-2027Q1-C26Q4-01'], ['SG-FC-2026Q4-01-3~2026Q4'], ['r_seal~2026Q4', 'rid'], ['h-deliver-OBJ-FC-2027Q1-C26Q4-01'], ['h-sales-OBJ-BD-2027Q1-C26Q4-01#2']].forEach((x) => eq(x[0] + ' made on both sides is one', both(x[0], x[1]), [0, [x[0]]]));
  eq('an objective added on both sides is two', both('OBJ-FC-2027Q1-02'), [0, ['OBJ-FC-2027Q1-02', 'OBJ-FC-2027Q1-03']]);
}
/* readings a KPI takes from the portal's samples (December 23): worked out from the rule by the broker and by the page alike, so two
   saves never clash over them. A KPI's are this page's where its own step changed them, else the other side's */
{
  const R = (k, n, v) => ({ id: 'UPD-PORT-' + k + '-' + n, kpiId: k, value: v, src: { follow: 1, sample: n } }), T = (id, k, v) => ({ id: id, kpiId: k, value: v });
  const b = { kpis: [{ id: 'K1', target: 1 }, { id: 'K2', target: 1 }, { id: 'K3', target: 1 }], portal: { O1: { mode: 'best', left: {}, people: ['a@x'] } }, stageGates: [{ id: 'G1', name: 'Gate', actualDate: null }], kpiUpdates: [T('t1', 'K3', 1), R('K1', 's1', 5), R('K2', 's1', 7), T('t2', 'K3', 2)] };
  const ids = (d) => d.kpiUpdates.map((u) => u.id.replace('UPD-PORT-', ''));
  /* here: s1 left out, so K1 and K2 read s0. There: a new sample s2 is best for K2 */
  const m = clone(b); m.portal.O1.left.s1 = { why: 'leak' }; m.kpiUpdates = [T('t1', 'K3', 1), R('K1', 's0', 4), T('t2', 'K3', 2), T('t3', 'K3', 3)];
  m.kpiUpdates.push(R('K2', 's1', 7));
  const t = clone(b); t.kpiUpdates = [T('t1', 'K3', 1), R('K1', 's1', 5), R('K2', 's2', 8), T('t2', 'K3', 2), T('t4', 'K3', 4)]; Object.assign(t.stageGates[0], { actualDate: 9, completionMethod: 'auto', passedBy: ['s2'] });
  let r = MERGE.rebase([b, m], t, {});
  eq('no clash, the rule and the typed readings of both', [r.lost.length, r.value.portal.O1.left, r.value.kpiUpdates.filter((u) => /^t/.test(u.id)).map((u) => u.id)], [0, { s1: { why: 'leak' } }, ['t1', 't2', 't4', 't3']]);
  eq('K1 reads what this page put in, K2 what the other side did', r.value.kpiUpdates.filter((u) => u.src).map((u) => [u.kpiId, u.src.sample, u.value]).sort(), [['K1', 's0', 4], ['K2', 's2', 8]]);
  eq('the gate their sample passed', r.value.stageGates[0], { id: 'G1', name: 'Gate', actualDate: 9, completionMethod: 'auto', passedBy: ['s2'] });
  eq('the same, merged whole', (() => { const x = MERGE.three(b, m, t); return [x.ok, ids(x.value).sort()]; })(), [true, ids(r.value).sort()]);
  /* both changed the same KPI's: this page's, whole, never a mix of two answers */
  const t2 = clone(b); t2.kpiUpdates = [T('t1', 'K3', 1), R('K1', 's2', 9), R('K1', 's3', 9.5), R('K2', 's1', 7), T('t2', 'K3', 2)];
  r = MERGE.rebase([b, m], t2, {});
  eq('one KPI changed on both sides has this page’s, never some of each', [r.lost.length, r.value.kpiUpdates.filter((u) => u.kpiId === 'K1').map((u) => u.src.sample)], [0, ['s0']]);
  /* a KPI deleted on either side takes its readings with it */
  const m3 = clone(b); m3.kpis.shift(); m3.kpiUpdates = m3.kpiUpdates.filter((u) => u.kpiId !== 'K1');
  r = MERGE.rebase([b, m3], t2, {}); eq('a KPI deleted here: none of its samples come back', [r.value.kpis.map((k) => k.id), r.value.kpiUpdates.filter((u) => u.kpiId === 'K1')], [['K2', 'K3'], []]);
  const t3 = clone(b); t3.kpis.shift(); t3.kpiUpdates = t3.kpiUpdates.filter((u) => u.kpiId !== 'K1');
  r = MERGE.rebase([b, m], t3, {}); eq('...nor for one deleted there', r.value.kpiUpdates.filter((u) => u.kpiId === 'K1'), []);
  /* a document with none is left as the lists have it */
  const p = { kpis: [{ id: 'K3' }], kpiUpdates: [T('t1', 'K3', 1)] }, q = clone(p), z = clone(p); q.kpiUpdates.push(T('t5', 'K3', 5)); z.kpiUpdates.push(T('t6', 'K3', 6));
  eq('typed ones only: as before', MERGE.rebase([p, q], z, {}).value.kpiUpdates.map((u) => u.id), ['t1', 't6', 't5']);
  /* a gate un-passed here while it was given another name there */
  const g0 = { stageGates: [{ id: 'G1', name: 'Gate', actualDate: 9, completionMethod: 'auto', passedBy: ['s1'] }] }, g1 = clone(g0), g2 = clone(g0); Object.assign(g1.stageGates[0], { actualDate: null, completionMethod: null, openSince: 77 }); delete g1.stageGates[0].passedBy; g2.stageGates[0].name = 'Renamed';
  eq('un-passed here, renamed there: both, whole', MERGE.rebase([g0, g1], g2, {}).value.stageGates[0], { id: 'G1', name: 'Renamed', actualDate: null, completionMethod: null, openSince: 77 });
}

console.log(PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exitCode = 1;

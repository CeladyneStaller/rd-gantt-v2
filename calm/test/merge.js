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
/* 10. lists without ids (owners): mine wins when both changed, theirs when only they did */
{
  const mine = clone(base); mine.objectives[0].owners = ['a@x', 'c@x'];
  const theirs = clone(base); theirs.objectives[0].owners = ['d@x'];
  eq('plain list, both changed', MERGE.three(base, mine, theirs).value.objectives[0].owners, ['a@x', 'c@x']);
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
console.log(PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exitCode = 1;

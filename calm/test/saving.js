/* Safe saving (December 21): two people in one document. The merge that replays one page's unsaved steps on what the
   others saved (kit/merge.js rebase), the rules a division's document adds and the words it uses (kit/safe.js), and a
   closed objective's final score (rdcore.js). Data only: the pages are in sc_saving.js and live/e2e.js.

     node test/saving.js [out/Main.dc.html]
*/
const path = require('path');
process.chdir(path.join(__dirname, '..'));
const { Sim } = require('./dc');
const S = new Sim(process.argv[2] || 'out/Main.dc.html');
const { MERGE, SAFE, RD, ORD, F } = S.ns;
const OB = new Sim('out/Orders-A.dc.html'), SB = new Sim('out/Spec-A.dc.html');   // for their sample orders and specifications
let PASS = 0, FAIL = 0;
function eq(l, got, want) { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) PASS++; else { FAIL++; console.log('FAIL', l, '\n   got ', String(g).slice(0, 700), '\n   want', String(w).slice(0, 700)); } }
function ok(l, c) { if (c) PASS++; else { FAIL++; console.log('FAIL', l); } }
const J = (x) => JSON.parse(JSON.stringify(x));
const P = J(S.c.D.portfolio), DOC = J(S.c.D.docs['EXEC-DIV-EL']);
const EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', ID = 'EXEC-DIV-EL';
const paths = (l) => l.map((x) => MERGE.pathText(x.path));

/* a page to merge on: only what kit/safe.js asks of one */
function page(doc, extra) {
  const C = { D: Object.assign({ portfolio: J(P), docs: { [ID]: doc || J(DOC) }, orders: null, spec: {}, today: S.c.D.today, version: 1 }, extra || {}), ctx: { objId: EL1 }, state: {}, said: [], toasts: [], guard: () => true, sheet: () => null, canEditPlan: () => true, viewer: () => null };
  C.notice = (n) => C.said.push(n); C.toast = (t) => C.toasts.push(t); C.setState = () => {};
  C.mutate = (fn) => fn(C.D) !== false;
  return C;
}
/* this page's steps against what the others did, both from `base` */
function run(base, mine, theirs, C) {
  const states = [J(base)];
  [].concat(mine).forEach((fn) => { const d = J(states[states.length - 1]); fn(d); states.push(d); });
  const t = J(base);
  [].concat(theirs).forEach((fn) => fn(t));
  C = C || page(states[states.length - 1]);
  C.D.docs[ID] = states[states.length - 1];
  const out = SAFE.merge(C, ID, states, t);
  C.D.docs[ID] = out.value;
  SAFE.tell(C, ID, out);
  return { out: out, v: out.value, C: C, t: t, mine: states[states.length - 1] };
}

/* ================================================================ 1. the merge's parts */
{
  const m = (b, x, y) => MERGE.three(b, x, y);
  eq('records known by another key', m({ a: [{ aid: '1', t: 'x' }] }, { a: [{ aid: '1', t: 'x' }, { aid: '2' }] }, { a: [{ aid: '1', t: 'y' }, { aid: '3' }] }).value.a, [{ aid: '1', t: 'y' }, { aid: '3' }, { aid: '2' }]);
  eq('gate edges by their two ends', m({ e: [{ fromGate: 'A', toGate: 'B', lagDays: 0 }] }, { e: [{ fromGate: 'A', toGate: 'B', lagDays: 2 }] }, { e: [{ fromGate: 'A', toGate: 'B', lagDays: 0 }, { fromGate: 'B', toGate: 'C' }] }).value.e, [{ fromGate: 'A', toGate: 'B', lagDays: 2 }, { fromGate: 'B', toGate: 'C' }]);
  eq('plain values as a set', m({ o: ['a', 'b'] }, { o: ['a', 'b', 'c'] }, { o: ['b', 'd'] }).value.o, ['b', 'd', 'c']);
  eq('both removed, both added', m({ o: ['a', 'b', 'c'] }, { o: ['b', 'c', 'x'] }, { o: ['a', 'c', 'y'] }).value.o, ['c', 'y', 'x']);
  eq('records with no name, as a set', m({ l: [{ t: 1 }] }, { l: [{ t: 1 }, { t: 2 }] }, { l: [{ t: 1 }, { t: 3 }] }).value.l, [{ t: 1 }, { t: 3 }, { t: 2 }]);
  eq('one owner, replaced on both sides: this page’s', m({ o: ['a'] }, { o: ['b'] }, { o: ['c'] }).value.o, ['b']);
  eq('two owners, one replaced on each side', m({ o: ['a', 'b'] }, { o: ['c', 'b'] }, { o: ['a', 'd'] }).value.o.sort(), ['c', 'd']);
  eq('records with no name, in their places', m({ l: [{ t: 1, by: 'x' }, { t: 2 }] }, { l: [{ t: 1, by: 'y' }, { t: 2 }] }, { l: [{ t: 9, by: 'x' }, { t: 3 }] }).value.l, [{ t: 9, by: 'y' }, { t: 3 }]);
  eq('one taken out and one added isn’t in place: never a mix of two', m({ l: [{ t: 1 }, { t: 2, n: 'b' }, { t: 3 }] }, { l: [{ t: 2, n: 'b' }, { t: 3 }, { t: 4 }] }, { l: [{ t: 1 }, { t: 2, n: 'theirs' }, { t: 3 }] }).value.l, [{ t: 2, n: 'theirs' }, { t: 3 }, { t: 4 }]);
  eq('readings that repeat, added at the end of each', m({ r: [1, 1] }, { r: [1, 1, 2] }, { r: [1, 1, 1] }).value.r, [1, 1, 1, 2]);
  eq('readings changed on both sides: this page’s', m({ r: [1, 1] }, { r: [2, 1, 1] }, { r: [1, 1, 5] }).value.r, [2, 1, 1]);
  const ids = (l) => l.map((x) => x.id).join('');
  const L = (s) => ({ l: s.split('').map((id) => ({ id: id })) });
  eq('their additions first, then this page’s', ids(m(L('ab'), L('abx'), L('aby')).value.l), 'abyx');
  eq('an addition in the middle stays there', ids(m(L('abc'), L('axbc'), L('abcy')).value.l), 'axbcy');
  eq('a list this page re-ordered: its order, theirs after the one it followed', ids(m(L('abc'), L('cab'), L('abcy')).value.l), 'cyab');
  eq('re-ordered here, theirs added: every record once', ids(m(L('abc'), L('cab'), L('abcy')).value.l).split('').sort().join(''), 'abcy');
  eq('re-ordered here: this page’s order', ids(m(L('abc'), L('cab'), L('abcy')).value.l).replace('y', ''), 'cab');
  eq('re-ordered there: their order', ids(m(L('abc'), L('abcx'), L('cab')).value.l).replace('x', ''), 'cab');
  eq('first in an empty list', ids(m(L(''), L('x'), L('y')).value.l), 'yx');
  /* fields that go together */
  const k = (t, u) => ({ kpis: [{ id: 'K', name: 'n', target: t, unit: u, direction: 'up' }] });
  eq('a target and its unit go in together', m(k(10, 'mV'), k(8000, 'µV'), k(12, 'mV')).value.kpis[0], { id: 'K', name: 'n', target: 8000, unit: 'µV', direction: 'up' });
  eq('only the unit changed here, the target there: both of this page’s', m(k(10, 'mV'), k(10, 'V'), k(12, 'mV')).value.kpis[0], { id: 'K', name: 'n', target: 10, unit: 'V', direction: 'up' });
  eq('a name isn’t one of them', m(k(10, 'mV'), { kpis: [Object.assign(k(10, 'mV').kpis[0], { name: 'mine' })] }, k(12, 'mV')).value.kpis[0], { id: 'K', name: 'mine', target: 12, unit: 'mV', direction: 'up' });
  const o = (s, e) => ({ objectives: [{ id: 'O', plannedStart: s, plannedEnd: e }] });
  eq('planned start and end', m(o(1, 9), o(1, 5), o(6, 9)).value.objectives[0], { id: 'O', plannedStart: 1, plannedEnd: 5 });
  /* the same data */
  ok('field order doesn’t matter', MERGE.same({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }));
  ok('a field holding undefined isn’t there', MERGE.same({ a: 1, b: undefined }, { a: 1 }) && MERGE.same({ a: 1 }, { a: 1, b: undefined }));
  ok('different lengths, kinds and values differ', !MERGE.same([1], [1, 2]) && !MERGE.same([], {}) && !MERGE.same({ a: null }, { a: 0 }) && !MERGE.same({ a: 1 }, { a: 1, b: 2 }) && !MERGE.same(null, undefined));
  /* differences and paths */
  const a = { l: [{ id: '1', n: 'a', s: { x: 1 } }, { id: '2' }], k: 1, z: 1 }, z = { l: [{ id: '3' }, { id: '1', n: 'b', s: { x: 1, y: 2 } }], k: 2, w: 0 };
  eq('a difference, by path', MERGE.diff(a, z).map((c) => c.op + ' ' + MERGE.pathText(c.path)), ['set l[1].n', 'add l[1].s.y', 'del l[2]', 'add l[3]', 'set k', 'del z', 'add w']);
  eq('nothing differs', MERGE.diff(a, J(a)), []);
  { const u = { l: [{ t: 1 }, { t: 2 }] }, w = { l: [{ t: 1 }, { t: 5 }] }, d = MERGE.diff(u, w);
    eq('a record with no name, by its place', [d.map((c) => c.op + ' ' + MERGE.pathText(c.path)), MERGE.get(w, d[0].path), MERGE.put(u, d[0].path, 7), u.l[1].t], [['set l[1].t'], 5, true, 7]); }
  eq('a new order', MERGE.diff(L('ab'), L('ba')).map((c) => c.op), ['order']);
  const p = [ 'l', { k: 'id', v: '1' }, 'n' ], q = J(a);
  eq('a value by its path', [MERGE.get(a, p), MERGE.get(a, ['l', { k: 'id', v: '9' }, 'n']), MERGE.get(a, ['no', 'way'])], ['a', undefined, undefined]);
  ok('put back', MERGE.put(q, p, 'c') && q.l[0].n === 'c' && MERGE.put(q, ['l', { k: 'id', v: '1' }, 's', 'x'], undefined) && !('x' in q.l[0].s));
  ok('nowhere to put it', MERGE.put(q, ['l', { k: 'id', v: '9' }, 'n'], 'c') === false && MERGE.put(q, ['no', 'way'], 1) === false);
  ok('a record taken out and put back', MERGE.put(q, ['l', { k: 'id', v: '2' }], undefined) && q.l.length === 1 && MERGE.put(q, ['l', { k: 'id', v: '2' }], { id: '2', v: 1 }) && q.l[1].v === 1);
  /* names */
  eq('the next free name', [MERGE.nextName('KR-1-4', { 'KR-1-5': 1 }), MERGE.nextName('exp_004', {}), MERGE.nextName('tile', { 'tile-2': 1 }), MERGE.nextName('KPI-9', {})], ['KR-1-6', 'exp_005', 'tile-3', 'KPI-10']);
  eq('a name changes whole, in values and in a map’s names', MERGE.rename({ a: 'KR-1', b: ['KR-1', 'KR-10'], 'KR-1': { of: 'KR-1' }, t: 'KR-1 is late' }, { 'KR-1': 'KR-2' }), { a: 'KR-2', b: ['KR-2', 'KR-10'], 'KR-2': { of: 'KR-2' }, t: 'KR-1 is late' });
}

/* ================================================================ 2. an open editor's draft */
{
  const was = { name: 'A', pct: '84', rows: [{ id: 1, v: 1 }, { id: 2, v: 2 }], ui: 0 };
  let r = MERGE.draft(was, { name: 'Mine', pct: '84', rows: was.rows, ui: 3 }, { name: 'A', pct: '95', rows: was.rows, ui: 0 }, null);
  eq('a field nobody touched here follows', [r.draft.name, r.draft.pct, r.draft.ui, r.marks], ['Mine', '95', 3, { pct: { was: '84', theirs: '95', mine: false } }]);
  r = MERGE.draft({ name: 'A', pct: '95' }, { name: 'Mine', pct: '95' }, { name: 'B', pct: '97' }, r.marks);
  eq('one that was touched keeps the person’s; a second change keeps what it was first', [r.draft, r.marks], [{ name: 'Mine', pct: '97' }, { pct: { was: '84', theirs: '97', mine: false }, name: { was: 'A', theirs: 'B', mine: true } }]);
  r = MERGE.draft({ name: 'B', pct: '97' }, { name: 'Mine', pct: '97' }, { name: 'Mine', pct: '84' }, r.marks);
  eq('back to what it was, or the same as this page’s: nothing to say', [r.draft, r.marks], [{ name: 'Mine', pct: '84' }, {}]);
  r = MERGE.draft(was, Object.assign({}, was, { rows: [{ id: 1, v: 9 }, { id: 2, v: 2 }] }), Object.assign({}, was, { rows: [{ id: 1, v: 1 }, { id: 2, v: 7 }, { id: 3, v: 3 }] }));
  eq('rows merge', [r.draft.rows, r.marks.rows.mine, r.marks.rows.part], [[{ id: 1, v: 9 }, { id: 2, v: 7 }, { id: 3, v: 3 }], false, true]);
  r = MERGE.draft(was, Object.assign({}, was, { rows: [{ id: 1, v: 9 }] }), Object.assign({}, was, { rows: [{ id: 1, v: 5 }, { id: 2, v: 2 }] }));
  eq('one row changed on both sides', [r.draft.rows, r.marks.rows.mine], [[{ id: 1, v: 9 }], true]);
  eq('nothing changed', MERGE.draft(was, was, J(was)).changed, false);
}

/* ================================================================ 3. two people, two different edits: both kept */
const kr = (d, n) => d.keyResults.find((x) => x.id === 'KR-EL-2026Q4-01-' + n), g = (d, n) => d.stageGates.find((x) => x.id === 'SG-EL-2026Q4-01-' + n);
const board = (d) => d.boards.find((b) => b.id === 'BRD-EL-LOCK');
const EXP = (d) => { const t = d.etbTrees[EL1]; const x = t.trees ? t.trees[0] : t; return x.experiments; };
let SEED = 0;
const EDITS = {
  'tile moved a stage': (d) => { const t = board(d).tiles.find((x) => x.id === 'tile-endp'); t.col = 'col-st'; t.enteredCol = '2026-10-13'; },
  'another tile given to someone': (d) => { board(d).tiles[0].assignee = 'x@y'; },
  'key result progress': (d) => { kr(d, 2).progress = 95; },
  'key result reworded': (d) => { kr(d, 1).statement = 'Reworded'; },
  'reading posted': (d) => { d.kpiUpdates.push({ id: 'UPD-A' + SEED, kpiId: 'KPI-EL-2026Q4-01-1-1', value: 1.81, timestamp: SEED, note: '' }); },
  'gate re-dated': (d) => { g(d, 3).plannedDate += 7; },
  'gate passed': (d) => { g(d, 2).actualDate = 2477; g(d, 2).status = 'hit'; },
  'problem reworded': (d) => { d.risks[0].problem = 'Reworded'; },
  'a cause added deep in another problem': (d) => { d.risks[1].modes[0].effects[0].causes.push({ cid: 'cz' + SEED, cause: 'new', severity: 1 }); },
  'RAID assumption added': (d) => { RD.raidAdd(d, 'a', EL1, { text: 'added ' + SEED, status: 'open' }); },
  'RAID issue resolved': (d) => { d.issues[0].status = 'resolved'; d.issues[0].resolvedOn = 2477; },
  'experiment noted': (d) => { const e = EXP(d); e[Object.keys(e)[0]].notes = 'noted'; },
  'task progress': (d) => { d.tasks[0].percentComplete = 55; },
  'dependency between gates': (d) => { d.stageGateEdges.push({ fromGate: g(d, 1).id, toGate: g(d, 4).id, lagDays: SEED }); },
  'workstream renamed': (d) => { d.stageGateSets[0].name = 'Renamed'; }
};
{
  const names = Object.keys(EDITS); let n = 0;
  names.forEach((a, i) => names.forEach((b, j) => {
    if (j < i || (a === b && !/posted|assumption added|cause added/.test(a))) return;
    const A = (d) => { SEED = 1; EDITS[a](d); }, B = (d) => { SEED = 2; EDITS[b](d); };
    const r = run(DOC, A, B), want = J(DOC); B(want); A(want);
    n++;
    const sort = (d) => { d = J(d); ['kpiUpdates', 'assumptions'].forEach((k) => (d[k] || []).sort((x, y) => String(x.id || x.text).localeCompare(String(y.id || y.text)))); (d.assumptions || []).forEach((x) => { delete x.no; delete x.aid; }); (d.risks || []).forEach((x) => (x.modes || []).forEach((q) => (q.effects || []).forEach((e) => (e.causes || []).sort((x1, y1) => String(x1.cid).localeCompare(String(y1.cid)))))); return d; };
    ok('both kept: ' + a + ' / ' + b, MERGE.same(sort(r.v), sort(want)) && !r.out.lost.length && !r.out.replaced.length && !r.C.said.length);
  }));
  eq('pairs tried', n, 108);
}

/* ================================================================ 4. the same field twice: the later save, and what it replaced (D-1, D-6) */
{
  let r = run(DOC, (d) => { kr(d, 2).progress = 80; }, (d) => { kr(d, 2).progress = 95; });
  eq('the later save wins', kr(r.v, 2).progress, 80);
  eq('one message, that says so', r.C.said.map((n) => [n.title, n.foot, n.lines.map((l) => [l.where, l.text, l.label])]), [['Your save replaced someone else’s change', '', [['KR2, progress', 'Your 80% replaced their 95%.', 'Put 95% back']]]]);
  eq('put back', [r.C.said[0].lines[0].fn(), kr(r.C.D.docs[ID], 2).progress], ['Progress is back to 95%.', 95]);
  /* pressed later: the objective has ended since, or its plan has locked, so the button says why and changes nothing */
  r = run(DOC, (d) => { kr(d, 2).progress = 80; }, (d) => { kr(d, 2).progress = 95; });
  r.C.D.docs[ID].objectiveState = [{ objectiveId: EL1, status: 'achieved', endedDay: 2470, note: '', score: 73, raw: 90, krs: {}, scoredDay: 2470 }];
  eq('ended since: not put back', [r.C.said[0].lines[0].fn(), kr(r.C.D.docs[ID], 2).progress, /^This objective ended on /.test(r.C.toasts.slice(-1)[0])], [false, 80, true]);
  r = run(DOC, (d) => { kr(d, 1).statement = 'Mine, a longer wording'; }, (d) => { kr(d, 1).statement = 'Their wording of it'; });
  eq('a wording', r.C.said[0].lines.map((l) => [l.where, l.text, l.label]), [['KR1, statement', 'Yours replaced theirs: “Their wording of it”.', 'Put theirs back']]);
  r = run(DOC, (d) => { board(d).tiles[0].assignee = 'toru@celadyne.com'; }, (d) => { delete board(d).tiles[0].assignee; });
  r = run(DOC, (d) => { delete board(d).tiles[0].assignee; }, (d) => { board(d).tiles[0].assignee = 'toru@celadyne.com'; });
  eq('cleared here, changed there', [board(r.v).tiles[0].assignee, r.C.said[0].lines.map((l) => [l.text, l.label])], [undefined, [['You cleared it. They had set it to Toru Hayashi.', 'Put Toru Hayashi back']]]);
  r = run(DOC, (d) => { board(d).tiles[0].assignee = 'toru@celadyne.com'; }, (d) => { delete board(d).tiles[0].assignee; });
  eq('cleared there, changed here', r.C.said[0].lines.map((l) => [l.text, l.label]), [['Your Toru Hayashi went in. They had cleared it.', 'Clear it']]);
  eq('they had cleared it, or removed it', [r.out.lost.length, r.out.replaced.length, board(r.v).tiles[0].assignee], [0, 1, 'toru@celadyne.com']);
  r = run(DOC, [(d) => { kr(d, 2).progress = 80; }, (d) => { kr(d, 2).progress = 85; }, (d) => { d.tasks[0].percentComplete = 1; }], (d) => { kr(d, 2).progress = 95; });
  eq('changed twice here: the last value, once', r.C.said[0].lines.map((l) => l.text), ['Your 85% replaced their 95%.']);
  r = run(DOC, [(d) => { kr(d, 2).progress = 80; }, (d) => { kr(d, 2).progress = 95; }], (d) => { kr(d, 2).progress = 95; });
  eq('the same in the end: nothing to say', r.C.said, []);
  r = run(DOC, (d) => { kr(d, 2).progress = 95; }, (d) => { kr(d, 2).progress = 95; });
  eq('both made the same change: nothing to say', [r.C.said, kr(r.v, 2).progress], [[], 95]);
  r = run(DOC, (d) => { g(d, 3).plannedDate += 7; kr(d, 2).progress = 1; }, (d) => { g(d, 3).plannedDate += 14; kr(d, 2).progress = 2; });
  eq('two at once: one message, two lines', [r.C.said.length, r.C.said[0].title, r.C.said[0].lines.length], [1, 'Your save replaced 2 of someone else’s changes', 2]);
  ok('a date by its day', r.C.said[0].lines.some((l) => /planned date$/.test(l.where) && /^Your [A-Z][a-z]{2} \d+(, \d{4})? replaced their [A-Z][a-z]{2} \d+(, \d{4})?\.$/.test(l.text)));
  r = run(DOC, (d) => { const k = d.kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1'); k.unit = 'mV'; }, (d) => { const k = d.kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1'); k.target = 9; });
  /* a range is one value: told once, both ends, and put back whole */
  const RG = J(DOC); RG.kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1').target = { lo: 1, hi: 2 }; RG.kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1').direction = 'range';
  const rg = (d) => d.kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1').target;
  let q = run(RG, (d) => { Object.assign(rg(d), { lo: 1.5, hi: 2.5 }); }, (d) => { Object.assign(rg(d), { lo: 3, hi: 4 }); });
  eq('a range, told as one', q.C.said[0].lines.map((l) => l.text), ['Your 1.5–2.5 V replaced their 3–4 V.']);
  eq('put back, both ends', [q.C.said[0].lines[0].fn(), rg(q.C.D.docs[ID])], ['Target is back to 3–4 V.', { lo: 3, hi: 4 }]);
  ok('a target left behind by its unit is told', r.out.replaced.some((x) => x.path[x.path.length - 1] === 'target' && x.theirs === 9));
  /* another objective's: it names which */
  const d2 = DOC.keyResults.find((x) => x.objectiveId === EL2);
  r = run(DOC, (d) => { d.keyResults.find((x) => x.id === d2.id).statement = 'Mine'; }, (d) => { d.keyResults.find((x) => x.id === d2.id).statement = 'Theirs'; });
  ok('an objective not on screen is named', / in “Lock Tera/.test(r.C.said[0].lines[0].where));
}

/* ================================================================ 5. a delete against a change: the first save stands (D-5) */
const dropKr = (n) => (d) => { const id = 'KR-EL-2026Q4-01-' + n, ks = {}; d.kpis.forEach((k) => { if (k.hostId === id) ks[k.id] = 1; }); d.keyResults = d.keyResults.filter((x) => x.id !== id); d.kpis = d.kpis.filter((k) => !ks[k.id]); d.kpiUpdates = d.kpiUpdates.filter((u) => !ks[u.kpiId]); };
{
  const n1 = DOC.kpis.filter((k) => k.hostId === 'KR-EL-2026Q4-01-1').length, u1 = DOC.kpiUpdates.length;
  let r = run(DOC, [dropKr(1), (d) => { d.tasks[0].percentComplete = 77; }], (d) => { kr(d, 1).statement = 'Reworded there'; });
  ok('still here, whole', kr(r.v, 1).statement === 'Reworded there' && r.v.kpis.filter((k) => k.hostId === 'KR-EL-2026Q4-01-1').length === n1 && r.v.kpiUpdates.length === u1);
  eq('the rest is saved', r.v.tasks[0].percentComplete, 77);
  eq('and it says so', [r.C.said[0].title, r.C.said[0].foot, r.C.said[0].lines.map((l) => [l.where, l.text, l.label])], ['One of your changes wasn’t saved', 'Your other change is saved.', [['Reworded there', 'Someone reworded it while you were deleting it, so it’s still here.', 'Delete it anyway']]]);
  eq('Delete it anyway', [r.C.said[0].lines[0].fn(), !!kr(r.C.D.docs[ID], 1), r.C.D.docs[ID].kpis.some((k) => k.hostId === 'KR-EL-2026Q4-01-1'), r.C.D.docs[ID].tasks[0].percentComplete], ['Key result deleted.', false, false, 77]);
  r = run(DOC, dropKr(1), (d) => { kr(d, 1).statement = 'Reworded there'; });
  r.C.D.docs[ID].objectiveState = [{ objectiveId: EL1, status: 'achieved', endedDay: 2470, note: '', score: 73, raw: 90, krs: {}, scoredDay: 2470 }];
  eq('Delete it anyway, once the objective has ended: it says so and deletes nothing', [r.C.said[0].lines[0].fn(), !!kr(r.C.D.docs[ID], 1), /^This objective ended on /.test(r.C.toasts.slice(-1)[0])], [false, true, true]);
  const kp = DOC.kpis.find((k) => k.hostId === 'KR-EL-2026Q4-01-1');
  r = run(DOC, dropKr(1), (d) => { d.kpiUpdates.push({ id: 'UPD-NEW', kpiId: kp.id, value: 1, timestamp: 9 }); });
  eq('a reading posted there counts as a change', [!!kr(r.v, 1), r.v.kpiUpdates.some((u) => u.id === 'UPD-NEW'), r.C.said[0].lines[0].text, r.C.said[0].lines[0].where], [true, true, 'Someone posted a reading on it while you were deleting it, so it’s still here.', kr(DOC, 1).statement]);
  r.C.said[0].lines[0].fn();
  eq('deleted anyway, the new reading goes with it', [!!kr(r.C.D.docs[ID], 1), r.C.D.docs[ID].kpiUpdates.some((u) => u.id === 'UPD-NEW')], [false, false]);
  r = run(DOC, [(d) => { d.kpis.find((k) => k.id === kp.id).target = 0.8; }, (d) => { kr(d, 2).progress = 91; }], dropKr(1));
  eq('they deleted what this page changed', [!!kr(r.v, 1), r.v.kpis.some((k) => k.id === kp.id), kr(r.v, 2).progress, r.C.said[0].lines.map((l) => [l.where, l.label])], [false, false, 91, [[kr(DOC, 1).statement, undefined]]]);
  ok('what wasn’t saved, by name', /^Someone deleted this key result while you were changing it\. Your new target, 0\.8.*, wasn’t saved\.$/.test(r.C.said[0].lines[0].text));
  r = run(DOC, (d) => { d.kpis.push({ id: 'KPI-NEW', objectiveId: EL1, hostType: 'keyResult', hostId: 'KR-EL-2026Q4-01-1', name: 'Extra' }); }, dropKr(1));
  eq('something added to what they deleted', [r.v.kpis.some((k) => k.id === 'KPI-NEW'), /^Someone deleted this key result while you were changing it\. Your new target, “Extra”, wasn’t saved\.$/.test(r.C.said[0].lines[0].text)], [false, true]);
  r = run(DOC, dropKr(1), dropKr(1));
  eq('both deleted it: nothing to say', [!!kr(r.v, 1), r.C.said], [false, []]);
  const t0 = board(DOC).tiles[0].id;
  r = run(DOC, (d) => { board(d).tiles = board(d).tiles.filter((t) => t.id !== t0); }, (d) => { board(d).tiles[1].assignee = 'x@y'; });
  eq('a tile deleted beside one they changed: both', [board(r.v).tiles.some((t) => t.id === t0), board(r.v).tiles.some((t) => t.assignee === 'x@y'), r.C.said], [false, true, []]);
  r = run(DOC, (d) => { const id = g(d, 2).id; d.stageGates = d.stageGates.filter((x) => x.id !== id); d.stageGateEdges = d.stageGateEdges.filter((e) => e.fromGate !== id && e.toGate !== id); d.kpis = d.kpis.filter((k) => k.hostId !== id); }, (d) => { d.stageGateEdges.push({ fromGate: g(d, 2).id, toGate: g(d, 5) ? g(d, 5).id : g(d, 4).id, lagDays: 3 }); });
  ok('a gate they made something wait for stays', !!g(r.v, 2) && r.C.said.length === 1);
  /* what isn't a use */
  r = run(DOC, dropKr(1), (d) => { d.planVersions.push({ id: 'PV-' + EL2 + '-1', objectiveId: EL2, v: 1, kind: 'okr', snapshot: { note: 'KR-EL-2026Q4-01-1' } }); });
  eq('a version’s snapshot doesn’t keep a record alive', [!!kr(r.v, 1), r.C.said], [false, []]);
}

/* ================================================================ 6. added at once: one name each */
const addKr = (st) => (d) => { const id = RD.allocId('keyResult', EL1, d.keyResults.map((k) => k.id)); d.keyResults.push({ id: id, objectiveId: EL1, statement: st, trackingType: 'kpi' }); d.kpis.push({ id: RD.allocId('kpi', EL1, d.kpis.map((k) => k.id)), objectiveId: EL1, hostType: 'keyResult', hostId: id, name: st + ' KPI', targetType: 'demonstration', direction: 'up', target: 5 }); };
{
  let r = run(DOC, [addKr('Mine'), (d) => { d.keyResults.find((k) => k.statement === 'Mine').statement = 'Mine, reworded'; }], addKr('Theirs'));
  const last = r.v.keyResults.filter((k) => k.objectiveId === EL1).slice(-2), idOf = (st) => r.v.keyResults.find((k) => k.statement === st).id;
  eq('both key results, theirs first', last.map((k) => k.statement), ['Theirs', 'Mine, reworded']);
  ok('an id each', idOf('Theirs') !== idOf('Mine, reworded') && new Set(r.v.keyResults.map((k) => k.id)).size === r.v.keyResults.length && new Set(r.v.kpis.map((k) => k.id)).size === r.v.kpis.length);
  eq('each with its own KPI', [r.v.kpis.find((k) => k.name === 'Mine KPI').hostId, r.v.kpis.find((k) => k.name === 'Theirs KPI').hostId], [idOf('Mine, reworded'), idOf('Theirs')]);
  eq('a passing word', [r.C.said, r.C.toasts], [[], ['Someone else added KR4 at the same moment, so yours is KR5.']]);
  r = run(DOC, addKr('Mine'), (d) => { kr(d, 2).progress = 1; });
  eq('added beside other work: no word', r.C.toasts, []);
  /* a name every record has its own of: a key result's step ST-4 changes there and nowhere else */
  const steps = (id, st) => (d) => { const k = d.keyResults.find((x) => x.id === id); k.steps = (k.steps || []).concat([{ id: 'ST-' + ((k.steps || []).length + 1), name: st, completion: 0 }]); };
  const S0 = J(DOC); [1, 2].forEach((n) => { const k = kr(S0, n); k.steps = [{ id: 'ST-1', name: 'one', completion: 0 }, { id: 'ST-2', name: 'two', completion: 0 }]; });
  kr(S0, 2).steps.push({ id: 'ST-3', name: 'its own', completion: 0 });
  r = run(S0, [steps('KR-EL-2026Q4-01-1', 'mine'), (d) => { kr(d, 1).steps[2].completion = 40; }], steps('KR-EL-2026Q4-01-1', 'theirs'));
  eq('a step added to one key result by both', [kr(r.v, 1).steps.map((x) => [x.id, x.name, x.completion]), kr(r.v, 2).steps.map((x) => x.id), r.out.lost.length], [[['ST-1', 'one', 0], ['ST-2', 'two', 0], ['ST-3', 'theirs', 0], ['ST-4', 'mine', 40]], ['ST-1', 'ST-2', 'ST-3'], 0]);
  r = run(S0, (d) => { kr(d, 1).steps.pop(); }, steps('KR-EL-2026Q4-02-1', 'elsewhere'));
  eq('a step deleted here, one of its name added elsewhere: both', [kr(r.v, 1).steps.map((x) => x.id), r.C.said], [['ST-1'], []]);
  /* what an objective has one of */
  const plan = (day, n) => (d) => { d.catchupPlans = (d.catchupPlans || []).filter((x) => x.objectiveId !== EL1).concat([{ id: 'catchup:' + EL1, objectiveId: EL1, enactedDay: day, gates: [{ gateId: g(d, n).id, expectedDate: day + 9 }] }]); };
  r = run(DOC, plan(2477, 2), plan(2476, 3));
  eq('two revised plans at once are one', r.v.catchupPlans.filter((x) => x.objectiveId === EL1).map((x) => [x.id, x.enactedDay, x.gates.length]), [['catchup:' + EL1, 2477, 2]]);
  const calc = (v) => (d) => { d.kpiUpdates.push({ id: 'UPD-X-calc-1', kpiId: 'KPI-EL-2026Q4-01-1-1', value: v, timestamp: 5 }); };
  r = run(DOC, calc(1), calc(2));
  eq('a reading both pages worked out is one', r.v.kpiUpdates.filter((u) => /^UPD-X-calc/.test(u.id)).map((u) => [u.id, u.value]), [['UPD-X-calc-1', 1]]);
  /* the first logic tree of an objective, made by both */
  const NEW = 'OBJ-EL-2026Q4-02', tree = (n) => (d) => { d.etbTrees[NEW] = { schema: 2, activeTid: 't_main', trees: [{ tid: 't_main', tree_id: 'tree_' + n, name: n, experiments: { exp_001: { id: 'exp_001', code: 'EXP-001', hypothesis: n } } }] }; };
  const T0 = J(DOC); delete T0.etbTrees[NEW];
  r = run(T0, tree('mine'), tree('theirs'));
  eq('both trees are kept', [r.v.etbTrees[NEW].trees.map((x) => [x.name, x.experiments.exp_001.hypothesis]), new Set(r.v.etbTrees[NEW].trees.map((x) => x.tid)).size, r.out.lost.length], [[['theirs', 'theirs'], ['mine', 'mine']], 2, 0]);
  const raid = (t) => (d) => RD.raidAdd(d, 'a', EL1, { text: t, status: 'open' });
  r = run(DOC, [raid('mine 1'), raid('mine 2')], raid('theirs'));
  const nos = r.v.assumptions.filter((x) => x.objectiveId === EL1).map((x) => x.no);
  ok('RAID entries: a number each', new Set(nos).size === nos.length && r.v.assumptions.filter((x) => /^mine/.test(x.text)).length === 2 && r.v.assumptions.some((x) => x.text === 'theirs'));
  ok('the next number follows on', RD.raidNextNo(r.v, 'a', EL1) === Math.max.apply(null, nos) + 1);
  ok('and it says so', r.C.toasts.length === 2 && /^Someone else added A\d+ at the same moment, so yours is A\d+\.$/.test(r.C.toasts[0]));
  const exp = (h) => (d) => { const e = EXP(d), ids = Object.keys(e), n = 'exp_' + String(Math.max.apply(null, ids.map((x) => Number(x.split('_')[1]))) + 1).padStart(3, '0'); e[n] = { id: n, code: 'EXP-' + String(ids.length + 1).padStart(3, '0'), hypothesis: h, status: 'planned', possible_results: [{ id: 'r_' + n, label: 'x', next_experiment_ids: [] }] }; const f = e[ids[0]]; f.possible_results[0].next_experiment_ids = (f.possible_results[0].next_experiment_ids || []).concat([n]); };
  const X0 = J(DOC), many = {}; [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach((n) => { const i = 'exp_00' + n; many[i] = { id: i, code: 'EXP-00' + n, hypothesis: 'its own ' + n, possible_results: [{ id: 'r', next_experiment_ids: n < 9 ? ['exp_00' + (n + 1)] : [] }] }; });
  X0.etbTrees[EL2] = { schema: 2, activeTid: 't_main', trees: [{ tid: 't_main', tree_id: 'tree_el2', experiments: many }] };
  r = run(X0, [exp('mine'), (d) => { const e = EXP(d); e[Object.keys(e).find((k) => e[k].hypothesis === 'mine')].notes = 'more'; }], exp('theirs'));
  const ex = EXP(r.v), mineId = Object.keys(ex).find((k) => ex[k].hypothesis === 'mine'), theirId = Object.keys(ex).find((k) => ex[k].hypothesis === 'theirs');
  ok('no other tree is touched, whatever its experiments are called', MERGE.same(r.v.etbTrees[EL2], X0.etbTrees[EL2]) && !r.out.lost.length && r.out.renamedAt.length === 1);
  eq('and a later step lands on the right one', [ex[mineId].notes, ex[theirId].notes], ['more', undefined]);
  ok('experiments: both, under their own names', mineId && theirId && mineId !== theirId && ex[mineId].id === mineId && ex[mineId].code !== ex[theirId].code);
  ok('and both follow from where they were added', [mineId, theirId].every((i) => ex[Object.keys(EXP(DOC))[0]].possible_results[0].next_experiment_ids.indexOf(i) >= 0));
}

/* ================================================================ 7. a plan locked, an objective ended meanwhile */
const lockV = (o) => (d) => { const vs = d.planVersions.filter((v) => v.objectiveId === o), n = Math.max.apply(null, [0].concat(vs.map((v) => v.v))) + 1; d.planVersions.push({ id: 'PV-' + o + '-' + n, objectiveId: o, v: n, kind: 'lock', committedDay: 2477, reason: '', snapshot: RD.capturePlanSnapshot(d, P, o) }); };
const endO = (o) => (d) => { d.objectiveState = (d.objectiveState || []).concat([Object.assign({ objectiveId: o, status: 'achieved', endedDay: 2477, note: '' }, RD.finalScore(o, RD.withPortfolio(P, { 'DIV-EL': d }), 2477))]); };
{
  let r = run(DOC, [(d) => { g(d, 2).plannedDate = 2522; }, (d) => { kr(d, 2).progress = 91; }], lockV(EL1));
  eq('the lock wins over what it covers; a check-in goes in', [g(r.v, 2).plannedDate, kr(r.v, 2).progress], [g(DOC, 2).plannedDate, 91]);
  eq('and says so', r.C.said[0].lines.map((l) => [l.where, l.text]), [[g(DOC, 2).name, 'The plan was locked while you were editing. Your new planned date, Nov 27, wasn’t saved.']]);
  r = run(DOC, [(d) => { kr(d, 1).statement = 'Reworded'; }], lockV(EL1));
  ok('a statement too', kr(r.v, 1).statement === kr(DOC, 1).statement && /^The plan was locked while you were editing\. Your new statement, “Reworded”, wasn’t saved\.$/.test(r.C.said[0].lines[0].text));
  r = run(DOC, [(d) => { g(d, 2).actualDate = 2477; g(d, 2).status = 'hit'; }, (d) => { d.kpiUpdates.push({ id: 'U9', kpiId: 'KPI-EL-2026Q4-01-1-1', value: 2, timestamp: 1 }); }, (d) => { board(d).tiles[0].name = 'x'; }], lockV(EL1));
  eq('passing a gate, readings and the Kanban stay open', [g(r.v, 2).actualDate, r.v.kpiUpdates.some((u) => u.id === 'U9'), board(r.v).tiles[0].name, r.C.said], [2477, true, 'x', []]);
  r = run(DOC, (d) => { g(d, 2).plannedDate = 2522; }, lockV(EL2));
  eq('another objective’s lock changes nothing here', [g(r.v, 2).plannedDate, r.C.said], [2522, []]);
  /* two revisions at once */
  const rev = (n, why) => (d) => { g(d, n).plannedDate += 5; const vs = d.planVersions.filter((v) => v.objectiveId === EL1), k = vs[vs.length - 1].v + 1; d.planVersions.push({ id: 'PV-' + EL1 + '-' + k, objectiveId: EL1, v: k, kind: 'gates', committedDay: 2477, reason: why, snapshot: RD.capturePlanSnapshot(d, P, EL1) }); };
  r = run(DOC, rev(2, 'mine'), rev(3, 'theirs'));
  const vs = r.v.planVersions.filter((v) => v.objectiveId === EL1).slice(-2);
  eq('two revisions at once: both, in order', vs.map((v) => [v.reason, v.v]), [['theirs', 3], ['mine', 4]]);
  ok('the later one’s snapshot is the plan as it now stands', MERGE.same(J(vs[1].snapshot), J(RD.capturePlanSnapshot(r.v, P, EL1))));
  r = run(DOC, rev(2, 'mine'), lockV(EL1));
  eq('a revision committed as it locked: kept, after the lock', r.v.planVersions.filter((v) => v.objectiveId === EL1).slice(-2).map((v) => v.kind), ['lock', 'gates']);
  /* ended */
  r = run(DOC, [(d) => { kr(d, 2).progress = 91; }, (d) => { board(d).tiles[0].name = 'x'; }], endO(EL1));
  eq('ended meanwhile: nothing of this page’s on it goes in', [kr(r.v, 2).progress, r.C.said[0].lines[0].text], [84, 'Someone ended this objective while you were editing. Your new progress, 91%, wasn’t saved.']);
  ok('another objective’s work does', board(r.v).tiles[0].name === (board(DOC).objectiveId === EL1 ? board(DOC).tiles[0].name : 'x'));
  r = run(DOC, endO(EL1), endO(EL1));
  eq('ended twice at once: theirs, no word', [r.v.objectiveState.filter((x) => x.objectiveId === EL1).length, r.C.said], [1, []]);
  r = run(DOC, endO(EL1), (d) => { endO(EL1)(d); d.objectiveState[d.objectiveState.length - 1].status = 'abandoned'; });
  eq('ended two ways at once: the first stands, and it says so', [r.v.objectiveState.filter((x) => x.objectiveId === EL1).map((x) => x.status), r.C.said[0].lines.map((l) => l.text)], [['abandoned'], ['Someone else ended it at the same moment, as abandoned on Oct 13. That stands.']]);
}

/* ================================================================ 8. a closed objective: its final score, and nothing moves it */
{
  const em = (d) => RD.withPortfolio(P, { 'DIV-EL': d }), d = J(DOC), before = RD.objectiveScore(EL1, em(d)), raw = RD.objectiveScore(EL1, em(d), true), k1 = RD.keyResultScore('KR-EL-2026Q4-01-1', em(d));
  endO(EL1)(d);
  eq('what ending records', [d.objectiveState[0].score, d.objectiveState[0].raw, d.objectiveState[0].krs['KR-EL-2026Q4-01-1'][0], d.objectiveState[0].scoredDay], [before, raw, k1, 2477]);
  kr(d, 2).progress = 1; d.kpiUpdates = []; d.keyResults.push({ id: 'KR-L', objectiveId: EL1, statement: 'late', trackingType: 'percentage', progress: 0 });
  eq('nothing moves it', [RD.objectiveScore(EL1, em(d)), RD.objectiveScore(EL1, em(d), true), RD.keyResultScore('KR-EL-2026Q4-01-1', em(d))], [before, raw, k1]);
  eq('its division reads it', RD.rollupDivision('DIV-EL', P, em(d)), RD.rollupDivision('DIV-EL', P, em((() => { const z = J(DOC); endO(EL1)(z); return z; })())));
  const old = J(DOC); old.objectiveState = [{ objectiveId: EL1, status: 'achieved', endedDay: 2400, note: '' }]; kr(old, 2).progress = 1;
  ok('ended before final scores were kept: worked out, as before', RD.objectiveScore(EL1, em(old)) < before && RD.finalOf(EL1, em(old)) === null);
  const re = J(d); re.objectiveState = []; ok('reopened: worked out again', RD.objectiveScore(EL1, em(re)) !== before);
  const none = J(DOC); none.keyResults = none.keyResults.filter((x) => x.objectiveId !== EL1); endO(EL1)(none);
  eq('no score to record is no score', [none.objectiveState[0].score, RD.objectiveScore(EL1, em(none))], [null, null]);
  /* the net under the pages */
  const base = J(DOC); endO(EL1)(base);
  const cur = J(base); kr(cur, 2).progress = 5; cur.kpiUpdates.push({ id: 'UX', kpiId: 'KPI-EL-2026Q4-01-1-1', value: 1, timestamp: 1 }); cur.keyResults.push({ id: 'KR-N', objectiveId: EL1, statement: 'x' });
  const other = cur.keyResults.find((x) => x.objectiveId === EL2); other.statement = 'Another objective’s';
  const C = page(cur); const w = console.warn; let warned = 0; console.warn = () => { warned++; };
  ok('a change to a closed objective is put back', SAFE.hold(C, [{ id: ID, base: JSON.stringify(base) }]) && warned === 1);
  eq('all of it, and nothing else', [kr(cur, 2).progress, cur.kpiUpdates.some((u) => u.id === 'UX'), cur.keyResults.some((k) => k.id === 'KR-N'), other.statement], [84, false, false, 'Another objective’s']);
  /* the logic tree is one of its records, but for which tree is open */
  const tr = J(base), T = (d) => d.etbTrees[EL1].trees[0], x1 = Object.keys(T(tr).experiments)[0]; T(tr).experiments[x1].name = 'Slipped in'; tr.etbTrees[EL1].activeTid = 't_other';
  eq('its experiments too', [SAFE.hold(page(tr), [{ id: ID, base: JSON.stringify(base) }]), T(tr).experiments[x1].name === T(base).experiments[x1].name, tr.etbTrees[EL1].activeTid], [true, true, 't_other']);
  const view = J(base); view.etbTrees[EL1].activeTid = 't_other'; eq('which tree is open isn’t a change', SAFE.hold(page(view), [{ id: ID, base: JSON.stringify(base) }]), false);
  eq('nothing to put back', SAFE.hold(C, [{ id: ID, base: JSON.stringify(cur) }]), false);
  const reop = J(base); reop.objectiveState = []; kr(reop, 2).progress = 5; eq('reopened: its changes stay', [SAFE.hold(page(reop), [{ id: ID, base: JSON.stringify(base) }]), kr(reop, 2).progress], [false, 5]);
  /* reopened, changed and ended again with nothing saved in between, as someone offline can: the same day and outcome */
  const again = J(base), steps = []; steps.push(JSON.stringify(again)); again.objectiveState = []; steps.push(JSON.stringify(again)); kr(again, 2).progress = 5; steps.push(JSON.stringify(again)); again.objectiveState = J(base.objectiveState);
  eq('ended again, with what changed in between', [SAFE.hold(page(again), [{ id: ID, base: JSON.stringify(base), steps: steps }]), kr(again, 2).progress], [false, 5]);
  const later = J(base); kr(later, 2).progress = 5; later.objectiveState[0].endedDay = 2478; eq('ended again on another day', [SAFE.hold(page(later), [{ id: ID, base: JSON.stringify(base) }]), kr(later, 2).progress], [false, 5]);
  const fresh = J(DOC); kr(fresh, 2).progress = 5; endO(EL1)(fresh); eq('changed, then ended: both stay', [SAFE.hold(page(fresh), [{ id: ID, base: JSON.stringify(DOC) }]), kr(fresh, 2).progress], [false, 5]);
  const rec = J(base); delete rec.objectiveState[0].scoredDay; const rec2 = J(base); eq('recording a final score isn’t a change to it', SAFE.hold(page(rec2), [{ id: ID, base: JSON.stringify(rec) }]), false);
  console.warn = w;
}

/* ================================================================ 9. the plan and the orders */
{
  const go = (base, mine, theirs, id, extra) => { const C = page(null, extra); const st = [J(base)]; [].concat(mine).forEach((fn) => { const d = J(st[st.length - 1]); fn(d); st.push(d); }); const t = J(base); [].concat(theirs).forEach((fn) => fn(t)); const out = SAFE.merge(C, id, st, t); SAFE.setDoc(C.D, id, out.value); SAFE.tell(C, id, out); return { out: out, v: out.value, C: C }; };
  const ob = (d, id) => d.objectives.find((x) => x.id === id);
  let r = go(P, (d) => { ob(d, EL1).plannedEnd += 7; }, (d) => { ob(d, EL1).plannedEnd += 14; ob(d, EL2).statement = 'Theirs'; }, 'portfolio');
  eq('the plan names what it replaced', [ob(r.v, EL2).statement, r.C.said[0].lines.length, /, planned end$/.test(r.C.said[0].lines[0].where)], ['Theirs', 1, true]);
  r = go(P, (d) => { ob(d, EL1).owner = ['toru@celadyne.com', 'priya@celadyne.com']; }, (d) => { ob(d, EL1).owner = ['toru@celadyne.com', 'erin@celadyne.com']; }, 'portfolio');
  eq('two owners added at once: both', [ob(r.v, EL1).owner, r.C.said], [['toru@celadyne.com', 'erin@celadyne.com', 'priya@celadyne.com'], []]);
  r = go(P, (d) => { ob(d, EL1).statement = 'Mine'; }, (d) => { d.planLockLog = (d.planLockLog || []).concat([{ id: 'L1', objectiveId: EL1, act: 'locked', day: 2477 }]); }, 'portfolio');
  eq('locked in Planning meanwhile', [ob(r.v, EL1).statement, r.C.said[0].lines[0].text], [ob(P, EL1).statement, 'The plan was locked while you were editing. Your new statement, “Mine”, wasn’t saved.']);
  r = go(P, (d) => { d.initiatives = d.initiatives.filter((i) => i.id !== ob(P, EL1).initiativeId); d.objectives.forEach((x) => { if (x.initiativeId === ob(P, EL1).initiativeId) x.initiativeId = null; }); }, (d) => { d.initiatives.find((i) => i.id === ob(P, EL1).initiativeId).name = 'Renamed'; }, 'portfolio');
  eq('an initiative deleted here, renamed there: it stays, with its objectives', [ob(r.v, EL1).initiativeId, r.C.said[0].lines[0].where], [ob(P, EL1).initiativeId, 'Renamed']);
  /* the orders: ORD.merge's numbers, a step at a time */
  const O = { orders: { o1: { id: 'o1', no: 1001, customer: 'A', notes: '' } }, seq: 1001 };
  r = go(O, [(d) => { d.orders.o2 = { id: 'o2', no: 1002, ref: 'PO-1002', customer: 'B' }; d.seq = 1002; }, (d) => { d.orders.o2.notes = 'mine'; }], (d) => { d.orders.o3 = { id: 'o3', no: 1002, ref: 'PO-1002', customer: 'C' }; d.seq = 1002; }, 'orders');
  eq('two orders at once', [r.v.orders.o3.no, r.v.orders.o2.no, r.v.orders.o2.notes, r.C.toasts], [1002, 1003, 'mine', ['PO-1002 is now PO-1003: another order took its number.']]);
  r = go(O, (d) => { delete d.orders.o1; }, (d) => { d.orders.o1.notes = 'theirs'; }, 'orders');
  eq('an order deleted here, changed there', [!!r.v.orders.o1, r.C.said[0].lines.map((l) => [l.text, l.label])], [true, [['Someone changed it while you were deleting it, so it’s still here.', 'Delete it anyway']]]);
  r = go(O, (d) => { d.orders.o1.notes = 'mine'; }, (d) => { delete d.orders.o1; }, 'orders');
  eq('changed here, deleted there', [!!r.v.orders.o1, r.C.said[0].lines.map((l) => [l.text, l.label])], [false, [['Someone deleted this order while you were changing it. Your new notes, “mine”, weren’t saved.', undefined]]]);
  r = go(O, (d) => { d.orders.o1.notes = 'mine'; }, (d) => { d.orders.o1.notes = 'theirs'; }, 'orders');
  eq('an order’s field', [r.v.orders.o1.notes, r.C.said[0].lines[0].where, r.C.said[0].lines[0].text], ['mine', 'PO-1001, notes', 'Yours replaced theirs: “theirs”.']);

  /* what someone gives as one act is never made of two people's: the answer, the delivery, the invoice (December 21) */
  const OD = J(OB.c.D.orders), oo = (d, no) => ORD.orderList(d).find((x) => x.no === no), lines = (q) => (q.C.said[0] ? q.C.said[0].lines.map((l) => [l.where, l.text, l.label]) : []);
  const ans = (by, answer, ship, at, more) => (d) => { const x = oo(d, 1043); x.agreement = Object.assign({ answer: answer, deviations: '', reasons: '', shipOn: ship, note: '', on: 2477, at: at, by: by, customer: null, approval: null, targets: null }, more); x.changedAt = at; x.changedBy = by; };
  const back = (by, why, at) => (d) => { oo(d, 1043).agreement = { answer: 'pushback', reasons: why, on: 2477, at: at, by: by }; };
  r = go(OD, ans('priya@celadyne.com', 'agree', 2520, 5000), ans('toru@celadyne.com', 'agree', 2510, 4000), 'orders');
  eq('answered by two at once: the later one, whole, in one line', [oo(r.v, 1043).agreement.by, oo(r.v, 1043).agreement.shipOn, lines(r)], ['priya@celadyne.com', 2520, [['PO-1043, answer', 'Yours replaced theirs: agreed by Toru Hayashi, shipping Nov 15.', 'Put theirs back']]]);
  eq('put back, whole', [r.C.said[0].lines[0].fn(), oo(r.C.D.orders, 1043).agreement.by, oo(r.C.D.orders, 1043).agreement.shipOn, oo(r.C.D.orders, 1043).agreement.at], ['Theirs is back.', 'toru@celadyne.com', 2510, 4000]);
  r = go(OD, back('priya@celadyne.com', 'No capacity', 5000), ans('toru@celadyne.com', 'agree', 2510, 4000, { approval: { state: 'waiting' }, targets: { r1: 2 } }), 'orders');
  eq('pushed back against agreed: nothing of the agreement in it', [oo(r.v, 1043).agreement, lines(r)[0][1]], [{ answer: 'pushback', reasons: 'No capacity', on: 2477, at: 5000, by: 'priya@celadyne.com' }, 'Yours replaced theirs: agreed by Toru Hayashi, shipping Nov 15.']);
  /* the same on an order that never had the field, and on one answered before: never the other's parts */
  const PB = { answer: 'pushback', reasons: 'No capacity', on: 2477, at: 5000, by: 'priya@celadyne.com' };
  const U0 = J(OD); delete oo(U0, 1043).agreement;
  r = go(U0, back('priya@celadyne.com', 'No capacity', 5000), ans('toru@celadyne.com', 'agree', 2510, 4000, { approval: { state: 'waiting' }, targets: { r1: 2 } }), 'orders');
  eq('on an order with no answer field', oo(r.v, 1043).agreement, PB);
  const U1 = J(OD); ans('erin@celadyne.com', 'deviate', 2500, 1000, { deviations: 'Later' })(U1);
  r = go(U1, back('priya@celadyne.com', 'No capacity', 5000), ans('toru@celadyne.com', 'agree', 2510, 4000, { deviations: 'Smaller', targets: { r1: 2 } }), 'orders');
  eq('answered again by two at once', oo(r.v, 1043).agreement, PB);
  r = go(OD, ans('priya@celadyne.com', 'agree', 2510, 5000), back('toru@celadyne.com', 'No capacity', 4000), 'orders');
  eq('agreed against pushed back, with why', lines(r)[0][1], 'Yours replaced theirs: pushed back by Toru Hayashi, “No capacity”.');
  r = go(OD, ans('priya@celadyne.com', 'agree', 2510, 5000), ans('toru@celadyne.com', 'agree', 2510, 4000), 'orders');
  eq('the same answer twice: nothing to say', [oo(r.v, 1043).agreement.by, r.C.said], ['priya@celadyne.com', []]);
  const A0 = J(OD); ans('toru@celadyne.com', 'agree', 2510, 4000, { approval: { state: 'waiting' } })(A0);
  r = go(A0, (d) => { oo(d, 1043).agreement.approval = { state: 'approved', on: 2477, at: 6000, by: 'corey@celadyne.com', note: '' }; }, (d) => { oo(d, 1043).agreement.customer = 'accepted'; }, 'orders');
  eq('two parts of one answer: both', [oo(r.v, 1043).agreement.approval.state, oo(r.v, 1043).agreement.customer, r.C.said], ['approved', 'accepted', []]);
  const inv = (n, at, by) => (d) => { oo(d, 1041).invoice = { number: n, amount: 93000, on: 2477, dueOn: 2507, by: by, at: at }; };
  r = go(OD, inv('INV-9', 5000, 'sam@celadyne.com'), inv('INV-8', 4000, 'priya@celadyne.com'), 'orders');
  eq('two invoices', lines(r), [['PO-1041, invoice', 'Yours replaced theirs: #INV-8, $93,000.', 'Put theirs back']]);
  /* a step done by two at once: its day is told, and who and when go back with it */
  const st = (d) => oo(d, 1041).steps.find((x) => x.doneOn == null || x.id === ST), ST = oo(OD, 1041).steps.find((x) => x.doneOn == null).id;
  const did = (on, at, by) => (d) => { Object.assign(oo(d, 1041).steps.find((x) => x.id === ST), { doneOn: on, doneAt: at, doneBy: by }); };
  r = go(OD, did(2477, 5000, 'priya@celadyne.com'), did(2476, 4000, 'toru@celadyne.com'), 'orders');
  eq('one line, by its day', [lines(r).length, /^PO-1041, step “.+”, done date$/.test(lines(r)[0][0]), lines(r)[0].slice(1)], [1, true, ['Your Oct 13 replaced their Oct 12.', 'Put Oct 12 back']]);
  r.C.said[0].lines[0].fn();
  eq('who and when go back with the day', (() => { const x = st(r.C.D.orders); return [x.doneOn, x.doneAt, x.doneBy]; })(), [2476, 4000, 'toru@celadyne.com']);
  r = go(OD, did(2477, 5000, 'priya@celadyne.com'), (d) => { did(2476, 4000, 'toru@celadyne.com')(d); st(d).via = 'tile'; }, 'orders');
  eq('nothing of how the other one did it is left in it', (() => { const x = oo(r.v, 1041).steps.find((y) => y.id === ST); return [x.doneOn, x.doneBy, x.via]; })(), [2477, 'priya@celadyne.com', undefined]);
  r = go(OD, did(2477, 5000, 'priya@celadyne.com'), did(2477, 4000, 'toru@celadyne.com'), 'orders');
  eq('done by two on the same day: nothing to say', r.C.said, []);
  const made = (n, at, more) => (d) => { const l = oo(d, 1041).lines[0]; l.made = Object.assign({}, l.made, { count: n, at: at }, more); };
  r = go(OD, made(4, 5000), made(7, 4000, { notes: 'Two cracked' }), 'orders');
  eq('what was made: the count is told, their note is in', [lines(r).map((x) => x[0].replace(/“.*”/, '“…”')), lines(r)[0].slice(1), oo(r.v, 1041).lines[0].made.notes], [['PO-1041, line “…”, number made'], ['Your 4 replaced their 7.', 'Put 7 back'], 'Two cracked']);
}

/* ================================================================ 9b. every field a document holds, as it would be told */
{
  const C = page(null, { orders: J(OB.c.D.orders), spec: J(SB.c.D.spec), docs: J(S.c.D.docs) });
  const docs = { portfolio: C.D.portfolio, [ID]: C.D.docs[ID], 'SPEC-DIV-EL': C.D.spec['SPEC-DIV-EL'], orders: C.D.orders };
  const NAMES = ['id', 'aid', 'iid', 'did', 'rid', 'kid', 'mid', 'eid', 'cid', 'xid', 'krid', 'tid', 'tree_id', 'key_read_id', 'gateId', 'kpiId', 'milestoneId', 'objectiveId', 'sampleId'];
  const seen = {}, bad = [], quiet = {};
  Object.keys(docs).forEach((id) => {
    const doc = docs[id];
    const leaf = (v, path) => {
      const last = path[path.length - 1], pat = id + ' ' + path.map((x) => (typeof x === 'object' ? '[]' : /\d/.test(x) ? '*' : x)).join('.');
      if (seen[pat] || typeof last === 'object' || v == null || v === '' || NAMES.indexOf(last) >= 0) return;
      seen[pat] = 1;
      C.said = [];
      const other = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : 'Another';
      SAFE.tell(C, id, { value: doc, lost: [], replaced: [{ path: path, mine: other, theirs: v }], kept: 1, renamed: {}, renamedAt: [], base: doc, mine: doc });
      const l = C.said[0] && C.said[0].lines[0];
      if (!l) { if (!/ (planVersions|raidSeq)|kpiUpdates\.\[\]\.src/.test(pat)) quiet[last] = 1; return; }
      const all = l.where + ' | ' + l.text + ' | ' + l.label;
      if (/undefined|null|NaN|\[object|^Item|^A setting| ,|“”/.test(all)) bad.push(pat + ': ' + all);
      if (/\d{1,3}(,\d{3}){3}|\b(OBJ|KR|SG|KPI|MDL|PRD|INIT|MS|UNIT|DIV|TSK|BRD|SGSET|LK|PV)-[A-Z]{2}/.test(all)) bad.push('a stamp or an id: ' + pat + ': ' + all);
    };
    const walk = (v, path) => {
      if (Array.isArray(v)) { if (v.length && v.every((x) => typeof x !== 'object')) leaf(v, path); v.forEach((x, i) => { if (x && typeof x === 'object') { const k = MERGE.keyOf ? NAMES.find((q) => x[q] != null && x[q] !== '' && typeof x[q] !== 'object') : null; walk(x, path.concat([k ? { k: k, v: String(x[k]) } : { k: '#', v: String(i) }])); } }); return; }
      if (v && typeof v === 'object') { Object.keys(v).forEach((k) => walk(v[k], path.concat([k]))); return; }
      leaf(v, path);
    };
    walk(doc, []);
  });
  eq('each names its place and its value, with no stamp or id in it', bad, []);
  ok('fields looked at: ' + Object.keys(seen).length, Object.keys(seen).length > 280);
  /* never told: who and when, counters, and what the page works out */
  eq('what isn’t told', Object.keys(quiet).sort().join(' '), 'activeTid at batch by changedAt changedBy completionMethod createdAt createdBy created_date doneAt doneBy gate_id hostType isDefiner kind label mode modified_date no order project_id recorded_by recorded_date root_experiment_id savedAt schema schema_version seq system timestamp v');   // kind, label: an experiment tree's end states; gate_id: a Kanban column's own; mode: a range's; system: what was seeded
}

/* ================================================================ 10. anything against anything: nothing goes without a word */
{
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const lists = ['keyResults', 'kpis', 'stageGates', 'tasks', 'kpiUpdates', 'assumptions', 'risks'];
  const key = { assumptions: 'aid', risks: 'rid' };
  const change = (who) => (d) => {
    const l = lists[rnd(lists.length)], a = d[l]; if (!a || !a.length) return;
    const x = a[rnd(a.length)], what = rnd(10);
    if (what === 0) { d[l] = a.filter((y) => y !== x); return; }
    if (what === 1) { const id = key[l] || 'id'; a.push(Object.assign(J(x), { [id]: x[id] + '-' + who + rnd(1000), note: who })); return; }
    const f = { keyResults: 'statement', kpis: 'name', stageGates: 'intention', tasks: 'percentComplete', kpiUpdates: 'note', assumptions: 'text', risks: 'problem' }[l];
    x[f] = f === 'percentComplete' ? rnd(100) : who + ' ' + rnd(100000);
  };
  let bad = 0, clean = 0, told = 0;
  for (let n = 0; n < 250; n++) {
    const mine = [change('m'), change('m'), change('m')], theirs = [change('t'), change('t')];
    const r = run(DOC, mine, theirs), v = r.v, t = r.t;
    const lost = r.out.lost.length, rep = paths(r.out.replaced);
    /* every change of theirs is there, unless this page's value took its place and it says so */
    const gone = MERGE.diff(DOC, t).filter((c) => { const now = MERGE.get(v, c.path); if (c.op === 'del') return now !== undefined; if (c.op === 'add') return now === undefined; return c.op === 'set' && !MERGE.same(now, c.to) && rep.indexOf(MERGE.pathText(c.path)) < 0; }).filter((c) => !MERGE.diff(DOC, r.mine).some((q) => q.op === 'del' && MERGE.pathText(c.path).indexOf(MERGE.pathText(q.path)) === 0));
    /* every change of this page's is there, or something was said */
    const mineGone = MERGE.diff(DOC, r.mine).filter((c) => { const now = MERGE.get(v, c.path); return c.op === 'del' ? now !== undefined : c.op === 'set' ? !MERGE.same(now, c.to) : c.op === 'add' ? now === undefined : false; });
    if (gone.length || (mineGone.length && !lost)) { bad++; if (bad < 4) console.log('  round ' + n, paths(gone), paths(mineGone), lost); }
    if (lost) told++; else if (!rep.length) clean++;
    if (lost && !(r.C.said.length === 1 && r.C.said[0].lines.every((l) => l.where && l.text))) { bad++; console.log('  round ' + n + ': lost without a word'); }
  }
  eq('250 rounds of random edits: nothing lost without a word', bad, 0);
  ok('and they were of every kind (' + clean + ' clean, ' + told + ' told)', clean > 60 && told > 10);
  let r = run(DOC, [change('m')], []); ok('nobody else changed anything: this page’s', MERGE.same(r.v, r.mine));
  r = run(DOC, [], [change('t')]); ok('nothing here changed: theirs', MERGE.same(r.v, r.t));
}
/* ================================================================ 11. a document put back as it was (the backups, December 22) */
{
  const C = page(), swap = (now, then) => SAFE.swap(C, now, then), change = (fn, d) => { d = J(d || DOC); fn(d); return d; };
  const line = (x) => [x.one, x.tag, x.name, x.of].concat(x.n > 1 ? [x.n] : []), was = (x) => [x.where, x.of].concat(x.parts.map((p) => [p.label, p.from, p.to]));
  const stack = 'Qualify the 10-cell short stack for durability testing', parts = 'Lock Tera 25-30-R5 components';
  eq('the same document: nothing', swap(DOC, J(DOC)), { back: [], gone: [], was: [], n: 0 });

  /* what was deleted since comes back, told once by what it is: its targets and readings come with it */
  const kr = DOC.keyResults.find((r) => r.trackingType === 'kpi' && r.objectiveId === EL1), its = DOC.kpis.filter((k) => k.hostId === kr.id).map((k) => k.id);
  const less = change((d) => { d.keyResults = d.keyResults.filter((r) => r.id !== kr.id); d.kpis = d.kpis.filter((k) => k.hostId !== kr.id); d.kpiUpdates = d.kpiUpdates.filter((u) => its.indexOf(u.kpiId) < 0); });
  ok('the sample’s key result has targets and readings', its.length > 0 && DOC.kpiUpdates.some((u) => its.indexOf(u.kpiId) >= 0));
  let r = swap(less, DOC);
  eq('a key result deleted since comes back, in one line', [r.back.map(line), r.gone, r.was, r.n], [[['key result', 'KR1', kr.statement, stack]], [], [], 1]);
  r = swap(DOC, less);
  eq('and one added since goes, in one line', [r.back, r.gone.map(line), r.was, r.n], [[], [['key result', 'KR1', kr.statement, stack]], [], 1]);

  /* readings of a target that stays: a line a target, with how many */
  const u0 = DOC.kpiUpdates[0], k0 = DOC.kpis.find((k) => k.id === u0.kpiId);
  r = swap(change((d) => { d.kpiUpdates.push(Object.assign(J(u0), { id: 'KU-A' }), Object.assign(J(u0), { id: 'KU-B' })); }), DOC);
  eq('two readings since: one line', [r.gone.map((x) => [x.one, x.list, x.name, x.n]), r.back, r.was, r.n], [[['reading', 'kpiUpdates', k0.name, 2]], [], [], 1]);
  ok('with what the target is on', r.gone[0].of && r.gone[0].of !== r.gone[0].name);

  /* fields go back to how they were: one thing, one line, each with its value now and then */
  const pct = DOC.keyResults.find((x) => x.trackingType === 'percentage');
  r = swap(DOC, change((d) => { const x = d.keyResults.find((y) => y.id === pct.id); x.progress = 20; x.statement = 'An older wording'; x.modified_date = 'then'; }));
  eq('two fields of a key result', [r.was.map(was), r.back, r.gone, r.n], [[['KR2', stack, ['statement', '“' + pct.statement + '”', '“An older wording”'], ['progress', pct.progress + '%', '20%']]], [], [], 1]);
  const b0 = DOC.boards[0], t0 = b0.tiles[0], c0 = b0.columns.find((c) => c.id !== t0.col);
  r = swap(DOC, change((d) => { d.boards[0].tiles[0].col = c0.id; }));
  eq('a tile’s column, by its name, whatever page is open', r.was.map(was), [['“' + t0.name + '”', parts, ['column', '“' + b0.columns.find((c) => c.id === t0.col).name + '”', '“' + c0.name + '”']]]);
  eq('the order of a list, a stamp and a counter aren’t told', swap(DOC, change((d) => { d.keyResults.reverse(); d.keyResults[0].modified_date = 'then'; d.keyResults[0].order = 9; })).n, 0);
  const g0 = DOC.stageGates[0];
  r = swap(DOC, change((d) => { delete d.stageGates[0].intention; d.stageGates[0].plannedDate -= 9; }));
  eq('a value that wasn’t there then goes back to nothing', r.was.map((x) => x.parts.map((p) => [p.label, !!p.from, p.to])), [[['intention', !!g0.intention, '']].concat([['planned date', true, F.dayAuto(g0.plannedDate - 9, S.c.D.today)]]).filter((x) => x[0] !== 'intention' || g0.intention)]);

  /* an objective's logic trees, all of them at once; none with nothing in them */
  const E1 = { schema: 2, activeTid: 't', trees: [{ tid: 't', name: 'Main', experiments: { a: { id: 'a', name: 'One' }, b: { id: 'b', name: 'Two' } } }] }, bare = change((d) => { d.etbTrees = {}; });
  r = swap(bare, change((d) => { d.etbTrees = { [EL2]: E1 }; }));
  eq('an objective’s logic trees come back as one', [r.back, r.gone, r.was, r.n], [[{ k: 'etbTrees.' + EL2, one: 'logic trees', list: 'etbTrees', name: '', tag: '', of: parts, n: 2 }], [], [], 1]);
  eq('or go', swap(change((d) => { d.etbTrees = { [EL2]: E1 }; }), bare).gone.map((x) => [x.one, x.n]), [['logic trees', 2]]);
  eq('empty ones aren’t told', swap(bare, change((d) => { d.etbTrees = { [EL2]: { schema: 2, trees: [], activeTid: null } }; })).n, 0);
  r = swap(change((d) => { d.etbTrees = { [EL2]: E1 }; }), change((d) => { const e = J(E1); delete e.trees[0].experiments.b; e.trees[0].name = 'First'; d.etbTrees = { [EL2]: e }; }));
  eq('one experiment of them, and a tree’s name', [r.gone.map((x) => [x.one, x.name, x.of]), r.was.map((x) => x.parts.map((p) => [p.label, p.from, p.to]))], [[['experiment', 'Two', parts]], [[['name', '“Main”', '“First”']]]]);

  /* its plan history goes back too, which a merge has no need to say; the plan's own log and counters aren't told */
  const pv = (o, v) => ({ id: 'PV-' + o + '-' + v, objectiveId: o, v: v, at: 'x', by: 'y', reason: 'z' }), hist = (list) => change((d) => { d.planVersions = list; });
  r = swap(hist([pv(EL1, 1), pv(EL1, 2), pv(EL1, 3), pv(EL2, 1)]), hist([pv(EL1, 1)]));
  eq('versions in each objective’s plan history, counted', r.gone.map((x) => [x.one, x.of, x.n]), [['plan version', stack, 2], ['plan version', parts, 1]]);
  const locks = (list) => change((p) => { p.planLockLog = list.map((x, i) => ({ id: 'L' + i, objectiveId: x[0], act: x[1], day: 1, by: 'y' })); }, P);
  eq('plans locked since, and one unlocked', swap(locks([[EL1, 'locked'], [EL2, 'locked'], [EL1, 'unlocked']]), locks([])).gone.map((x) => [x.list, x.name, x.of, x.n]), [['planLockLog', 'locked', '', 2], ['planLockLog', 'unlocked', stack, 1]]);
  eq('an experiment’s own log of who did what: not told', (() => { const log = (l) => change((d) => { Object.values(d.etbTrees[EL1].trees[0].experiments)[0].audit_log = l; }); return swap(log([{ id: 'a', at: 'x' }, { id: 'b', at: 'y' }]), log([{ id: 'a', at: 'x' }])).n; })(), 0);
  eq('nor an entry in the plan’s own log that says no act', swap(change((p) => { p.planLockLog = [{ id: 'L9', at: 'x' }]; }, P), P).n, 0);
  eq('the RAID log’s next number: not told', swap(change((d) => { d.raidSeq = { [EL1]: 9 }; }), DOC).n, 0);

  /* a plan version keeps a copy of the plan, ids and all: what was added or deleted beside it is still told by its own name
     (until later on December 22 each gate and target was told as one more plan version) */
  const v2 = DOC.planVersions.find((x) => x.objectiveId === EL1 && x.v === 2), g1 = DOC.stageGates.find((g) => g.objectiveId === EL1 && !DOC.kpis.some((k) => k.hostId === g.id)), g2 = DOC.stageGates.find((g) => g.objectiveId === EL1 && g !== g1 && DOC.kpis.some((k) => k.hostId === g.id));
  ok('the sample’s second version has both gates in its copy', !!v2 && !!g1 && !!g2 && [g1, g2].every((g) => JSON.stringify(v2.snapshot).indexOf(g.id) > 0));
  const revised = change((d) => { d.kpis.push({ id: 'KPI-LATER', objectiveId: EL1, hostType: 'stageGate', hostId: g2.id, name: 'A target added later', targetType: 'demonstration', direction: 'up', target: 5 }); });
  const before = J(DOC); before.planVersions = before.planVersions.filter((x) => x.id !== v2.id); before.stageGates = before.stageGates.filter((g) => g.id !== g1.id);
  const told3 = [['plan version', '', '', stack], ['stage-gate', '', g1.name, stack], ['target', '', 'A target added later', stack]].map(String).sort(), one3 = (l) => l.map((x) => String([x.one, x.tag, x.list === 'planVersions' ? '' : x.name, x.of])).sort();
  eq('a revision, the gate it added and a target added after it: three lines', one3(swap(revised, before).gone), told3);
  eq('and back again', one3(swap(before, revised).back), told3);

  /* the plan and the orders */
  r = swap(P, change((p) => { p.objectives = p.objectives.filter((o) => o.id !== EL2); p.milestones[0].plannedDate += 7; p.initiatives.push(Object.assign(J(p.initiatives[0]), { id: 'INIT-OLD', name: 'Second-source ionomer' })); }, P));
  eq('the plan: an initiative back, an objective gone, a milestone’s date', [r.back.map(line), r.gone.map(line), r.was.map(was)],
    [[['initiative', '', 'Second-source ionomer', '']], [['objective', '', parts, '']], [['“' + P.milestones[0].name + '”', '', ['planned date', F.dayAuto(P.milestones[0].plannedDate, S.c.D.today), F.dayAuto(P.milestones[0].plannedDate + 7, S.c.D.today)]]]]);
  const O = J(OB.c.D.orders), ids = Object.keys(O.orders).sort(), a0 = O.orders[ids[0]], a1 = O.orders[ids[1]];
  r = swap(O, change((o) => { delete o.orders[ids[0]]; o.orders[ids[1]].customer = 'Older name'; o.orders[ids[1]].lines[0].qty += 4; }, O));
  eq('the orders: one gone, another’s customer and a line’s quantity', [r.gone.map((x) => [x.one, x.name]), r.back, r.was.map((x) => [x.where.split(',')[0], x.parts.map((p) => p.label).join()]).sort()],
    [[['order', ORD.numberText ? ORD.numberText(a0) : 'PO-' + a0.no]], [], [['PO-' + a1.no, 'customer'], ['PO-' + a1.no, 'quantity']]]);
  const SP = J(SB.c.D.spec['SPEC-DIV-FC']), m0 = Object.keys(SP.modelSpec)[0];
  r = SAFE.swap(SB.c, SP, change((d) => { const k = d.kpis[0]; k.name = 'An older name'; }, SP));
  eq('a specification’s KPI', [r.was.length, r.was[0].parts.map((p) => p.label), r.n], [1, ['name'], 1]);
  ok('and a model’s own record', !!m0 && swap(SP, change((d) => { delete d.modelSpec[m0]; }, SP)).gone.length === 1);

  /* anything against anything: every change is told, in words with no id in them, and the other way round it is the reverse */
  let seed = 11, bad = 0, told = 0; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const lists = ['keyResults', 'kpis', 'stageGates', 'tasks', 'assumptions', 'risks'], f = { keyResults: 'statement', kpis: 'name', stageGates: 'intention', tasks: 'percentComplete', assumptions: 'text', risks: 'problem' };
  for (let n = 0; n < 120; n++) {
    const then = change((d) => { for (let i = 0; i < 3; i++) { const l = lists[rnd(lists.length)], a = d[l]; if (!a || !a.length) continue; const x = a[rnd(a.length)]; if (rnd(3) === 0) d[l] = a.filter((y) => y !== x); else x[f[l]] = l === 'tasks' ? rnd(100) : 'then ' + rnd(9999); } });
    const x = swap(DOC, then), y = swap(then, DOC), diff = MERGE.diff(DOC, then).filter((c) => c.op !== 'order');
    if (diff.length && !x.n) { bad++; console.log('  round ' + n + ': untold', paths(diff)); }
    if (JSON.stringify(x.gone.map(line).sort()) !== JSON.stringify(y.back.map(line).sort()) || x.was.length !== y.was.length) { bad++; console.log('  round ' + n + ': not the reverse'); }
    const words = JSON.stringify([x.back.map(line), x.gone.map(line), x.was.map(was)]);
    if (/undefined|\[object|null|"[A-Z]{2,4}-[A-Z]{2}-\d{4}/.test(words)) { bad++; console.log('  round ' + n + ': ' + words.slice(0, 300)); }
    /* with a plan version, a deleted plan's copy or an end record going too, the rest is told word for word as without it */
    const copy = [['planVersions', { id: 'PV-X', objectiveId: EL1, v: 9, at: 'x', by: 'y', reason: 'z', snapshot: J(DOC) }], ['planLockLog', { id: 'L-X', objectiveId: EL1, act: 'deleted', day: 1, by: 'y', doc: J(DOC) }], ['objectiveState', { objectiveId: EL2, status: 'achieved', endedDay: 1, krs: DOC.keyResults.map((k) => ({ id: k.id, score: 1 })) }]][n % 3];
    const kept = change((d) => { d[copy[0]] = [copy[1]].concat(d[copy[0]] || []); }), with2 = swap(kept, then).gone.filter((z) => z.list !== copy[0]).map(line).sort(), none2 = x.gone.map(line).sort();
    if (JSON.stringify(with2) !== JSON.stringify(none2)) { bad++; console.log('  round ' + n + ': with a copy in ' + copy[0] + ' gone too', JSON.stringify(with2).slice(0, 200), JSON.stringify(none2).slice(0, 200)); }
    if (x.n) told++;
  }
  eq('120 rounds: every change told, no id in the words, and the reverse the other way', bad, 0);
  ok('of ' + told + ' with something to tell', told > 100);
}
console.log(PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);

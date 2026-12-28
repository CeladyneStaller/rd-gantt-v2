/* The history's words (mods/act, December 22) on what the broker keeps (broker/activity_store.py): each change, told from
   the small part kept of it, reads as it would from the whole documents before and after; and Put back and Bring back
   leave the document as it was. The changes: the sample's own past, one of every kind made by hand, and random ones.
     node test/act.js out/Main.dc.html */
const path = require('path');
const { execFileSync } = require('child_process');
const { Sim, done } = require('./dc');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const s = new Sim(process.argv[2] || 'out/Main.dc.html');
const { ACT, SAFE, MERGE, seed_act } = s.ns, C = s.c, D = C.D;
const clone = (x) => JSON.parse(JSON.stringify(x)), docs = () => Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec);

/* ---- the broker's parts of a list of changes: [{ name, a, b }] -> [[{ ref, also, a, b, items }]] */
function kept(list) {
  const code = 'import sys, json; sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True\n'
    + 'import activity_rules as R, activity_store as S\n'
    + 'for l in sys.stdin:\n  x = json.loads(l)\n  ch = [c for c in R.diff(x["a"], x["b"]) if not R.noise(c)]\n'
    + '  print(json.dumps([dict(d, ref=k[0], also=bool(k[1])) for k, d in S.parts(x["name"], x["a"], x["b"], ch).items()]))\n';
  const out = execFileSync(PY, ['-c', code, path.join(__dirname, '..', '..', 'broker')], { input: list.map((x) => JSON.stringify(x)).join('\n') + '\n', maxBuffer: 1 << 28, env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) }).toString();
  return out.trim().split('\n').map((l) => JSON.parse(l));
}
const say = (l) => [l.what, l.text, l.val, l.sub].filter(Boolean).join(' | ');
const lines = (name, ps) => ACT.lines(C, { id: 'e', at: 0, by: 'x', app: 'exec', doc: name, kind: 'save', note: null, parts: ps });
const by = (l) => { const o = {}; l.forEach((x) => { const k = x.obj || ''; (o[k] = o[k] || []).push(say(x)); }); Object.keys(o).forEach((k) => o[k].sort()); return o; };

/* ---- one change of every kind, by hand ---- */
const E = 'EXEC-DIV-EL', B = 'BIZ-DIV-BD', P = 'portfolio', O = 'orders', SP = 'SPEC-DIV-EL', EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', BD1 = 'OBJ-BD-2026Q4-01';
const at = (l, id, k) => l.find((x) => x[k || 'id'] === id), drop = (d, k, f) => { d[k] = d[k].filter((x) => !f(x)); };
const HAND = [
  ['a key result reworded', E, (d) => { at(d.keyResults, 'KR-EL-2026Q4-01-3').statement = 'Hold crossover under 0.8% at 30 bar'; }, ['KR3 | reworded; it was | “Hold H₂-in-O₂ crossover under 1% at 30 bar” | “Hold crossover under 0.8% at 30 bar”']],
  ['a target changed', E, (d) => { const k = d.kpis.find((x) => x.hostType === 'keyResult' && x.target === 1.85); k.target = 1.8; }, ['“Cell voltage at 2 A/cm²” | target from 1.85 V to | 1.8 V']],
  ['a target cleared', E, (d) => { const k = d.kpis.find((x) => x.hostType === 'keyResult' && x.target === 1.85); k.target = null; }, ['“Cell voltage at 2 A/cm²” | target cleared; it was | 1.85 V']],
  ['a key result deleted, with its targets and readings', E, (d) => { const id = 'KR-EL-2026Q4-01-3', ks = d.kpis.filter((k) => k.hostId === id).map((k) => k.id); drop(d, 'keyResults', (x) => x.id === id); drop(d, 'kpis', (x) => x.hostId === id); drop(d, 'kpiUpdates', (x) => ks.indexOf(x.kpiId) >= 0); }, ['KR3 | key result deleted | “Hold H₂-in-O₂ crossover under 1% at 30 bar”']],
  ['a gate passed by its targets', E, (d) => { const g = d.stageGates.find((x) => x.objectiveId === EL1 && x.actualDate == null); g.actualDate = D.today; g.status = 'done'; g.completionMethod = 'auto'; }, [/passed by itself: every target is met$/]],
  ['a gate no longer passed', E, (d) => { const g = at(d.stageGates, 'SG-EL-2026Q4-02-1'); g.actualDate = null; g.status = 'active'; delete g.completionMethod; delete g.overrideJustification; }, ['“PTL spec review” | no longer passed; it was | Oct 9']],
  ['a workstream added and a gate moved into it', E, (d) => { d.stageGateSets.push({ id: 'SGS-NEW', objectiveId: EL1, name: 'Long hold', order: 9 }); at(d.stageGates, 'SG-EL-2026Q4-01-2').setId = 'SGS-NEW'; }, ['“Durability screen, 500 h” | workstream from “' + (at(docs()[E].stageGateSets, at(docs()[E].stageGates, 'SG-EL-2026Q4-01-2').setId).name) + '” to | “Long hold”', '“Long hold” | workstream added']],
  ['an objective ended', E, (d) => { (d.objectiveState = d.objectiveState || []).push({ objectiveId: EL2, status: 'abandoned', endedDay: D.today, note: 'The supplier left the market' }); }, ['The objective | ended as | abandoned | “The supplier left the market”']],
  ['a tile moved', E, (d) => { const b = at(d.boards, 'BRD-EL-LOCK'), t = b.tiles[0]; t.col = b.columns.find((c) => c.id !== t.col).id; }, [/moved from .+ to \| .+/]],
  ['a tile added, another deleted', E, (d) => { const b = at(d.boards, 'BRD-EL-LOCK'); b.tiles = b.tiles.slice(1).concat([{ id: 'tile-x', name: 'Gasket trial', col: b.columns[0].id }]); }, ['“Gasket trial” | Kanban tile added', /Kanban tile deleted$/]],
  ['an FMEA rating', E, (d) => { const r = d.risks[0]; (r.modes || [])[0].effects[0].severity = 9; }, [/severity (from .+ to|set to) \| 9/]],
  ['an experiment’s verdict', E, (d) => { const t = d.etbTrees[EL1].trees[0], x = t.experiments[Object.keys(t.experiments)[0]]; x.conclusion = 'Two gaskets failed the same way'; }, [/conclusion/]],
  ['a plan version', E, (d) => { d.planVersions.push({ id: 'PV-NEW', objectiveId: EL1, v: 3, kind: 'okr', committedDay: D.today, committedBy: 'toru@celadyne.com', reason: 'KR3 was out of reach', snapshot: { big: 'x' } }); }, ['The plan | revised, now | version 3 | “KR3 was out of reach”']],
  ['the lock’s own version', E, (d) => { d.planVersions.push({ id: 'PV-L', objectiveId: EL1, v: 3, kind: 'lock', committedDay: D.today, snapshot: {} }); }, ['The plan | locked on its lock date']],
  ['a milestone step weighed', B, (d) => { d.keyResults.find((r) => (r.steps || []).length).steps[1].weight = 40; }, [/^KR-M1, step “.+” \| weight (from .+ to|set to) \| 40$/]],
  ['an objective tentative', P, (d) => { (d.commitState = d.commitState || []).push({ kind: 'objective', itemId: EL2, status: 'tentative', reason: 'Waits on the grant' }); }, ['“Lock Tera 25-30-R5 components” | made tentative | “Waits on the grant”']],
  ['a plan unlocked', P, (d) => { (d.planLockLog = d.planLockLog || []).push({ id: 'PLL-1', objectiveId: EL1, act: 'unlocked', day: D.today, by: 'corey@celadyne.com', reason: 'Re-planning Q4' }); }, ['The plan | unlocked for re-planning | “Re-planning Q4”']],
  ['a milestone moved and renamed', P, (d) => { const m = d.milestones[0]; m.name = 'Audit ready'; m.plannedDate += 14; }, [/^“?Audit ready”? \| .*(planned date|name) from/]],
  ['an objective deleted', P, (d) => { drop(d, 'objectives', (x) => x.id === EL2); }, ['“Lock Tera 25-30-R5 components” | objective deleted']],
  ['an order’s customer PO', O, (d) => { d.orders['ord-1042'].customerPo = 'SW-77'; }, [/^PO-1042 \| customer PO (from .+ to|set to) \| .*SW-77/]],
  ['an order’s step done', O, (d) => { const o = d.orders['ord-1042'], st = o.steps.find((x) => x.done === 'manual'); st.doneOn = D.today; st.doneAt = 1; st.doneBy = 'toru@celadyne.com'; }, [/^PO-1042, step “.+” \| done, dated \| Oct 13$/]],
  ['an order deleted', O, (d) => { delete d.orders['ord-1043']; d.deleted = { 'del-1': { at: 1, by: 'corey@celadyne.com', reason: '', orders: [{ id: 'ord-1043', label: 'PO-1043', customer: 'Ridgeline Power' }] } }; }, ['PO-1043 | order deleted | Ridgeline Power']],
  ['a specification', SP, (d) => { const k = d.kpis.find((x) => x.target != null && typeof x.target === 'number'); k.target = k.target + 1; }, [/target from .+ to \| /]]
];

s.step('each kind of change, in words, told from the part the broker keeps', () => {
  const list = HAND.map((h) => { const a = clone(docs()[h[1]]), b = clone(a); h[2](b); return { name: h[1], a: a, b: b }; });
  const got = kept(list);
  HAND.forEach((h, i) => {
    const small = lines(h[1], got[i].filter((p) => !p.also)), b1 = clone(list[i].b);
    delete b1.deleted;                       // the log of deleted orders: the deletion itself is told
    const whole = lines(h[1], [{ ref: '', a: list[i].a, b: b1 }]);
    const want = h[3], say1 = small.map(say).sort();
    s.ok(want.length === say1.length && want.every((w) => say1.some((t) => (w instanceof RegExp ? w.test(t) : w === t))), h[0] + ': ' + JSON.stringify(say1));
    if (h[1] !== P || !/tentative|unlocked/.test(h[0])) s.eq(h[0] + ': the same from the whole documents', by(small), by(whole.map((l) => Object.assign({}, l, { obj: l.obj || (small[0] || {}).obj || '' }))));
    const size = JSON.stringify(got[i].filter((p) => !p.also)).length, full = JSON.stringify(list[i].b).length;
    s.ok(size < full / 3 || size < 6000, h[0] + ': a small part of the document (' + size + ' of ' + full + ')');
  });
});

s.step('the sample’s own past: its parts here are the broker’s', () => {
  const first = {}, list = [];
  const cur = {};
  Object.keys(docs()).forEach((k) => { first[k] = clone(docs()[k]); });
  seed_act.steps.forEach((x) => { const b = cur[x[3]] || first[x[3]], a = clone(b); x[5](a); cur[x[3]] = a; list.push({ name: x[3], a: a, b: b, refs: x[4] }); });
  const got = kept(list);
  list.forEach((x, i) => {
    s.eq('what ' + x.name + ' ' + i + ' is about', got[i].map((p) => p.ref).sort(), x.refs.slice().sort());
    const mine = seed_act.parts(C, x.name, x.a, x.b);
    got[i].forEach((p) => { const m = mine.find((y) => y.ref === p.ref && y.also === p.also); s.eq('said the same (' + i + ', ' + p.ref + ')', lines(x.name, [p]).map(say).sort(), m ? lines(x.name, [m]).map(say).sort() : null); });
  });
});

/* ---- random changes: words from the part and from the whole; then each line put back ---- */
let seed = 20261222;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }, pick = (l) => l[rnd(l.length)];
function records(v, path2, out) {
  if (Array.isArray(v)) { const k = MERGE.keyFor ? MERGE.keyFor([v]) : (v.length && v.every((x) => x && typeof x === 'object' && typeof x.id === 'string') ? 'id' : ''); v.forEach((x) => { if (x && typeof x === 'object') { if (k) out.push({ list: v, rec: x, key: k, top: path2 }); records(x, path2, out); } }); } else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k !== 'snapshot' && k !== 'history') records(v[k], path2 || k, out); });
  return out;
}
function mess(d) {
  const rs = records(d, '', []).filter((r) => r.top !== 'planVersions'), n = 1 + rnd(3);
  for (let i = 0; i < n; i++) {
    const r = pick(rs), how = rnd(10);
    if (how === 0 && r.list.indexOf(r.rec) >= 0) { r.list.splice(r.list.indexOf(r.rec), 1); continue; }
    if (how === 1) { const c = clone(r.rec); c[r.key] = 'NEW-' + rnd(1e6); r.list.push(c); continue; }
    const f = pick(Object.keys(r.rec).filter((k) => k !== r.key && !/Id$|^objectiveId$|^hostType$|^kpiId$/.test(k)) || ['x']), v = r.rec[f];
    if (f == null) continue;
    r.rec[f] = typeof v === 'number' ? v + 1 + rnd(5) : typeof v === 'boolean' ? !v : typeof v === 'string' ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? '2026-11-1' + rnd(9) : v + ' again') : v == null ? (rnd(2) ? 'set now' : 7) : v;
  }
}
s.step('random changes read the same from their part as from the whole documents', () => {
  const names = Object.keys(docs()), list = [];
  for (let i = 0; i < 240; i++) { const name = pick(names), a = clone(docs()[name]), b = clone(a); mess(b); if (JSON.stringify(a) !== JSON.stringify(b)) list.push({ name: name, a: a, b: b }); }
  const got = kept(list);
  let bad = 0, n = 0;
  list.forEach((x, i) => {
    const small = [].concat.apply([], got[i].filter((p) => !p.also).map((p) => lines(x.name, [p]))).map(say).sort(), whole = lines(x.name, [{ ref: '', a: x.a, b: x.b }]).map(say).sort();
    n += whole.length;
    /* the plan's records are kept one by one, so one deleted with another is told too */
    const more = small.filter((t) => whole.indexOf(t) < 0), same = x.name === 'portfolio' ? whole.every((t) => small.indexOf(t) >= 0) && more.every((t) => / deleted$/.test(t)) : JSON.stringify(small) === JSON.stringify(whole);
    if (!same) { bad++; if (bad < 6) s.eq('random ' + i + ' in ' + x.name, small, whole); }
  });
  s.eq('of ' + list.length + ' changes, told differently', bad, 0);
  s.ok(n > 200, 'lines told: ' + n);
});

s.step('each line put back: the document is as it was, and what changed since stays', () => {
  const names = Object.keys(docs()), list = [];
  for (let i = 0; i < 160; i++) { const name = pick(names), a = clone(docs()[name]), b = clone(a); mess(b); if (JSON.stringify(a) !== JSON.stringify(b)) list.push({ name: name, a: a, b: b }); }
  const got = kept(list);
  let n = 0, bad = 0;
  const sort = (d) => JSON.stringify(d, (k, v) => (Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x)) ? v.map((x) => JSON.stringify(x)).sort() : v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, q) => { if (v[q] != null && v[q] !== '' && !(Array.isArray(v[q]) && !v[q].length)) o[q] = v[q]; return o; }, {}) : v));
  list.forEach((x, i) => {
    /* every change of the save put back, one line at a time; what was added stays, so it is taken out of both sides */
    const e = { id: 'e', doc: x.name, parts: got[i].filter((p) => !p.also) }, all = ACT.lines(C, Object.assign(e, { kind: 'save', note: null }));
    let doc = clone(x.b);
    all.filter((l) => l.can).forEach((l) => { n++; doc = ACT.undone(C, doc, e, l); });
    const left = MERGE.diff(x.a, doc).filter((c) => c.op !== 'order' && c.op !== 'add'), undoable = all.filter((l) => l.can).length;
    /* what is left differs only where nothing was offered: counters, readings, stamps */
    const quiet = left.filter((c) => { const top = MERGE.pathText(c.path); return all.some((l) => l.can && l.x && (l.gone ? top === MERGE.pathText(l.x.path) : l.x.paths.some((p) => MERGE.pathText(p.path) === top))); });
    if (undoable && quiet.length) { bad++; if (bad < 6) s.eq('put back ' + i + ' in ' + x.name, quiet.map((c) => c.op + ' ' + MERGE.pathText(c.path)), []); }
  });
  s.eq('of ' + n + ' lines put back, not as it was', bad, 0);
  s.ok(n > 100, 'lines put back: ' + n);
});
s.step('a deleted key result comes back in its place, with its targets, readings and what named it, on top of what changed since', () => {
  const a = clone(docs()[E]), b = clone(a), id = 'KR-EL-2026Q4-01-2', ks = a.kpis.filter((k) => k.hostId === id).map((k) => k.id);
  a.tasks = [{ id: 'T-1', name: 'Rig time', objectiveId: EL1, keyResultId: id, krIds: [id, 'KR-EL-2026Q4-01-1'] }];
  Object.assign(b, clone(a));
  drop(b, 'keyResults', (x) => x.id === id); drop(b, 'kpis', (x) => x.hostId === id); drop(b, 'kpiUpdates', (x) => ks.indexOf(x.kpiId) >= 0); b.tasks[0].keyResultId = null; b.tasks[0].krIds = ['KR-EL-2026Q4-01-1'];
  const ps = kept([{ name: E, a: a, b: b }])[0], e = { id: 'e', doc: E, kind: 'save', note: null, parts: ps }, l = ACT.lines(C, e).find((x) => x.gone);
  const since = clone(b); at(since.keyResults, 'KR-EL-2026Q4-01-1').statement = 'Demonstrate uniformity across the build'; since.keyResults.push({ id: 'KR-NEW', objectiveId: EL1, statement: 'A new one', trackingType: 'percentage' });
  const doc = ACT.undone(C, clone(since), e, l);
  s.eq('in its place', doc.keyResults.filter((r) => r.objectiveId === EL1).map((r) => r.id), a.keyResults.filter((r) => r.objectiveId === EL1).map((r) => r.id).concat(['KR-NEW']));
  s.eq('as it was', at(doc.keyResults, id), at(a.keyResults, id));
  s.eq('with its targets', doc.kpis.filter((k) => k.hostId === id), a.kpis.filter((k) => k.hostId === id));
  s.eq('and readings', doc.kpiUpdates.filter((u) => ks.indexOf(u.kpiId) >= 0).length, a.kpiUpdates.filter((u) => ks.indexOf(u.kpiId) >= 0).length);
  s.eq('the task that named it names it again', [doc.tasks[0].keyResultId, doc.tasks[0].krIds.slice().sort()], [id, a.tasks[0].krIds.slice().sort()]);
  s.eq('what changed since stays', at(doc.keyResults, 'KR-EL-2026Q4-01-1').statement, 'Demonstrate uniformity across the build');
});
/* ---- bringing back, and ids that are given out again (December 25; N-7) ---- */
/* saves, oldest first, as the broker keeps them and an open history lists them; the page has the document as the last one left it */
function past(name, a, fns) {
  const list = [];
  let was = clone(a);
  fns.forEach((fn) => { const b = clone(was); fn(b); list.push({ name: name, a: was, b: b, note: fn.back ? { back: true } : null }); was = b; });
  const got = kept(list), feed = list.map((x, i) => ({ id: 'e' + i, at: i, by: 'x', app: 'exec', doc: name, kind: 'save', note: x.note, parts: got[i].filter((p) => !p.also) }));
  D.docs[name] = was; D.version++;
  ACT.s(C).of = { list: feed.slice().reverse() };
  return feed;
}
s.step('a new key result that was given the deleted one’s id is not the deleted one: it can still be brought back, under an id of its own', () => {
  const was = D.docs[E], a = clone(was), id = 'KR-EL-2026Q4-01-3', old = at(a.keyResults, id).statement, ks = a.kpis.filter((k) => k.hostId === id).map((k) => k.id);
  a.keyResults = a.keyResults.filter((r) => r.objectiveId !== EL1 || Number(r.id.split('-').pop()) <= 3);      // it is the last, so its number is the next one given out
  const gone = (d) => { drop(d, 'keyResults', (x) => x.id === id); drop(d, 'kpis', (x) => x.hostId === id); drop(d, 'kpiUpdates', (x) => ks.indexOf(x.kpiId) >= 0); };
  const fresh = (d) => { d.keyResults.push({ id: s.ns.RD.allocId('keyResult', EL1, d.keyResults.map((x) => x.id)), objectiveId: EL1, statement: 'Something new', trackingType: 'percentage', progress: 0, order: 9 }); };
  let f = past(E, a, [gone]), l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('nothing in its place: it can come back', [ACT.now(C, f[0], l).same, l.can], [true, true]);
  f = past(E, a, [gone, fresh]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('the new one has its id', at(D.docs[E].keyResults, id).statement, 'Something new');
  s.eq('and is not it', [ACT.now(C, f[0], l).here, ACT.now(C, f[0], l).same], [undefined, true]);
  s.ok(ACT.putBack(C, f[0], l), 'brought back');
  const d = D.docs[E], k = d.keyResults.find((r) => r.statement === old);
  s.eq('beside the new one, with an id of its own', [k && k.id, at(d.keyResults, id).statement], ['KR-EL-2026Q4-01-4', 'Something new']);
  s.eq('with its KPI and reading', [d.kpis.filter((x) => x.hostId === k.id).length, d.kpiUpdates.filter((u) => d.kpis.some((x) => x.hostId === k.id && x.id === u.kpiId)).length], [ks.length, a.kpiUpdates.filter((u) => ks.indexOf(u.kpiId) >= 0).length]);
  s.eq('asked again: it is back already', ACT.now(C, f[0], l), { here: true });
  /* changed since it came back: still the same one, by the save that brought it back */
  const back = (x) => { const y = ACT.undone(C, x, f[0], l); Object.keys(y).forEach((q) => { x[q] = y[q]; }); }; back.back = true;
  f = past(E, a, [gone, fresh, back, (x) => { at(x.keyResults, 'KR-EL-2026Q4-01-4').statement = 'Reworded since'; }]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('reworded since: back already', ACT.now(C, f[0], l), { here: true });
  /* and gone again since: the first line can bring it back too */
  f = past(E, a, [gone, fresh, back, (x) => { drop(x, 'keyResults', (y) => y.id === 'KR-EL-2026Q4-01-4'); }]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('deleted again since: it can come back', ACT.now(C, f[0], l).same, true);
  /* written again by hand, word for word, under the freed id: still not the one that had the KPI and its reading */
  f = past(E, a, [gone, (x) => { fresh(x); at(x.keyResults, id).statement = old; }]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('written again under its id: not it', ACT.now(C, f[0], l).same, true);
  /* back under its own id, then reworded */
  f = past(E, a, [gone, back, (x) => { at(x.keyResults, id).statement = 'Reworded since'; }]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.eq('back in its place and reworded', ACT.now(C, f[0], l), { here: true });
  /* a history that doesn't say how it came back: its name does */
  const e = f[0]; ACT.s(C).of = { list: [e] };
  s.eq('nothing kept that tells, another name: not it', ACT.now(C, e, l).same, true);
  at(D.docs[E].keyResults, id).statement = old; at(D.docs[E].keyResults, id).order = 77; D.version++;
  s.eq('nothing kept that tells, its name: it', ACT.now(C, e, ACT.lines(C, e).find((x) => x.gone)).here, true);
  D.docs[E] = was; D.version++;
});
s.step('an experiment, whose name every tree gives out: only the tree it was in is touched', () => {
  const was = D.docs[E], a = clone(was), T = a.etbTrees[EL1].trees, ids = Object.keys(T[0].experiments), x = ids[ids.length - 1], other = JSON.stringify(T[1]);
  const gone = (d) => { delete d.etbTrees[EL1].trees[0].experiments[x]; }, fresh = (d) => { d.etbTrees[EL1].trees[0].experiments[x] = { code: 'NEW', title: 'Something new', key_reads: [], possible_results: [] }; };
  const f = past(E, a, [gone, fresh]), l = ACT.lines(C, f[0]).find((y) => y.gone);
  s.eq('not back: something new has its name', ACT.now(C, f[0], l).same, true);
  s.ok(ACT.putBack(C, f[0], l), 'brought back');
  const t = D.docs[E].etbTrees[EL1].trees;
  s.eq('beside the new one, under the next name', [t[0].experiments[x].code, Object.keys(t[0].experiments).length], ['NEW', ids.length + 1]);
  s.ok(Object.keys(t[0].experiments).some((k) => k !== x && JSON.stringify(t[0].experiments[k]).indexOf(JSON.stringify(a.etbTrees[EL1].trees[0].experiments[x].code)) > 0), 'the old one is there');
  s.eq('the other tree as it was', JSON.stringify(t[1]), other);
  D.docs[E] = was; D.version++;
});
s.step('a reading removed on its own can be brought back too, into its place; one whose KPI has gone can’t', () => {
  const was = D.docs[E], a = clone(was), k = a.kpis.find((x) => a.kpiUpdates.filter((u) => u.kpiId === x.id).length > 2 && !x.follow), mine = a.kpiUpdates.filter((u) => u.kpiId === k.id), one = mine[1];
  let f = past(E, a, [(d) => { drop(d, 'kpiUpdates', (u) => u.id === one.id); }]), l = ACT.lines(C, f[0])[0];
  const val = SAFE.valueText(C, 'value', one.value, k, a, 'value');
  s.eq('told with its value, and offered', [l.text, l.val, l.can], ['reading deleted; it was', val, true]);
  s.eq('it can come back', ACT.now(C, f[0], l).same, true);
  s.ok(ACT.putBack(C, f[0], l), 'brought back');
  const byDay = (l) => l.slice().sort((x, y) => x.timestamp - y.timestamp);
  s.eq('as it was, with its date and who posted it, so in its place on the list', byDay(D.docs[E].kpiUpdates.filter((u) => u.kpiId === k.id)), byDay(mine));
  s.eq('and it says so', s.toasts().slice(-1), ['The reading of ' + val.replace(/\u00a0/g, ' ') + ' is back.']);
  s.eq('asked again: back already', ACT.now(C, f[0], l), { here: true });
  /* several in one save, a new one posted since */
  f = past(E, a, [(d) => { drop(d, 'kpiUpdates', (u) => u.kpiId === k.id); }, (d) => { d.kpiUpdates.push({ id: 'UPD-NEW', kpiId: k.id, value: 1.5, timestamp: 9e12 }); }]); l = ACT.lines(C, f[0])[0];
  s.eq('told together', [l.text, l.can], [mine.length + ' readings deleted', true]);
  s.ok(ACT.putBack(C, f[0], l), 'brought back together');
  s.eq('all of them, and the new one', D.docs[E].kpiUpdates.filter((u) => u.kpiId === k.id).map((u) => u.id).sort(), mine.map((u) => u.id).concat(['UPD-NEW']).sort());
  s.ok(/^\d+ readings of “.+” are back\.$/.test(s.toasts().slice(-1)[0]), 'says how many, and of what: ' + s.toasts().slice(-1));
  f = past(E, a, [(d) => { drop(d, 'kpiUpdates', (u) => u.kpiId === k.id); }, (d) => { d.kpiUpdates.push(clone(one)); }]); l = ACT.lines(C, f[0])[0];
  s.eq('one of them back since: the others still can be', ACT.now(C, f[0], l).same, true);
  /* its KPI gone since */
  f = past(E, a, [(d) => { drop(d, 'kpiUpdates', (u) => u.id === one.id); }, (d) => { drop(d, 'kpis', (x) => x.id === k.id); drop(d, 'kpiUpdates', (u) => u.kpiId === k.id); }]); l = ACT.lines(C, f[0])[0];
  s.eq('its KPI is gone: nothing to put it on', ACT.now(C, f[0], l), { gone: true });
  /* what a KPI or a tile was on */
  f = past(E, a, [(d) => { drop(d, 'kpis', (x) => x.id === k.id); drop(d, 'kpiUpdates', (u) => u.kpiId === k.id); }, (d) => { drop(d, k.hostType === 'keyResult' ? 'keyResults' : 'stageGates', (x) => x.id === k.hostId); }]);
  s.eq('a KPI whose key result has gone since', ACT.now(C, f[0], ACT.lines(C, f[0]).find((x) => x.gone)), { gone: true });
  const b = a.boards.find((x) => (x.tiles || []).length), tile = b.tiles[0];
  f = past(E, a, [(d) => { const x = at(d.boards, b.id); x.tiles = x.tiles.slice(1); }, (d) => { drop(d, 'boards', (x) => x.id === b.id); }]);
  s.eq('a tile whose board has gone since', ACT.now(C, f[0], ACT.lines(C, f[0]).find((x) => x.gone)), { gone: true });
  const link = a.stageGateEdges[0], cutLink = (d) => { d.stageGateEdges = d.stageGateEdges.filter((x) => !(x.fromGate === link.fromGate && x.toGate === link.toGate)); };
  [link.fromGate, link.toGate].forEach((g) => { f = past(E, a, [cutLink, (d) => { drop(d, 'stageGates', (x) => x.id === g); }]); s.eq('a predecessor, one of whose gates has gone since', ACT.now(C, f[0], ACT.lines(C, f[0]).find((x) => x.gone)), { gone: true }); });
  f = past(E, a, [cutLink]); l = ACT.lines(C, f[0]).find((x) => x.gone); s.eq('both there: it can come back', ACT.now(C, f[0], l).same, true);
  f = past(E, a, [(d) => { const x = at(d.boards, b.id); x.tiles = x.tiles.slice(1); }]); l = ACT.lines(C, f[0]).find((x) => x.gone);
  s.ok(ACT.putBack(C, f[0], l) && at(D.docs[E].boards, b.id).tiles.some((t) => t.id === tile.id), 'a tile, with its board there');
  s.eq('at the end of its list: the part the broker keeps doesn’t say where it was', at(D.docs[E].boards, b.id).tiles.slice(-1)[0].id, tile.id);
  D.docs[E] = was; D.version++;
});
/* KPIs that follow the Analysis Portal (December 23): the rule, and what each sample changed, on the made-up cells */
s.step('the portal’s samples, and the rule on them, in words', () => {
  const CELLS = require('./portal_cells'), RD = s.ns.RD, R = RD.portal, FC = CELLS.FC, OBJ = CELLS.OBJ, J1 = 'KPI-FC-2026Q4-03-1-1';
  CELLS.carry(D);
  const all = R.samples(D.analysis), em = (d) => RD.withPortfolio(D.portfolio, Object.assign({ 'DIV-FC': d }, D.spec));
  const put = (d, l) => { const ch = R.changes(em(d), 'DIV-FC', OBJ, l || all, CELLS.TODAY); if (ch && !ch.same) R.put(d, ch); return d; };
  const from = (fn, l0, l1) => { const a = put(clone(D.docs[FC]), l0), b = clone(a); fn(b, b.portal[OBJ]); return { name: FC, a: a, b: put(b, l1) }; }, less = (n) => all.filter((x) => n.indexOf(x.name.slice(7)) < 0);
  const off = clone(D.docs[FC]); off.portal = {}; off.kpis.forEach((k) => { delete k.follow; });
  const stat = from(() => {}); stat.a.portal[OBJ].mode = 'stat'; put(stat.a, less(['LR-SSC-13'])); stat.b = clone(stat.a); put(stat.b);
  const has = (l, ts) => ts.every((t) => l.some((y) => (t instanceof RegExp ? t.test(y) : t === y))), JD = '“Current density at 0.6 V, 20% RH” | reads | ', HF = '“High-frequency resistance, 20% RH” | reads | ', avg = (l) => l.reduce((x, y) => x + y, 0) / l.length;
  const T = {}; CELLS.LR.forEach((r) => { T[r[0].slice(7)] = r; });
  const CASES = [
    ['it starts', { name: FC, a: off, b: clone(D.docs[FC]) }, (l) => l.length === 12 && l.filter((t) => / \| portal value set to \| /.test(t)).length === 10 && has(l, ['Samples | come from the Analysis Portal now: | best of each | Best of each, samples of Maya Okafor and Erin Walsh, only base membrane HP6-12 and cathode loading 0.15 to 0.25 mg Pt/cm²', '261006_LR-SSC-05 | left out | “The gasket leaked, so its crossover isn’t the membrane’s”', '“Current density at 0.6 V, 20% RH” | portal value set to | Polarization curve, j @ 0.6 V at 80 °C, 20% RH, 150 kPa, the lowest of the newest 3'])],
    ['better samples', from(() => {}, less(['LR-SSC-09', 'LR-SSC-11'])), (l) => l.length === 7 && has(l, [JD + '0.391 A/cm² | From 261008_LR-SSC-09, in place of ' + T['LR-SSC-13'][4] + ' A/cm² from 261012_LR-SSC-13', HF + '61 mΩ·cm² | From 261009_LR-SSC-11, in place of 86.6 mΩ·cm² from 261012_LR-SSC-13'.replace('86.6', String(Math.round(T['LR-SSC-13'][6] * 1e4) / 10)), JD + '0.363 A/cm² | 3 samples, with 261009_LR-SSC-11 and without 261007_LR-SSC-07'])],
    ['the first one, which passes a gate', from(() => {}, less(['LR-SSC-09', 'LR-SSC-13'])), (l) => l.length === 7 && has(l, [JD + '0.391 A/cm² | From 261008_LR-SSC-09, in place of ' + T['LR-SSC-10'][4] + ' A/cm² from 261009_LR-SSC-10', '“Show 0.38 A/cm² once” | passed by itself: every target is met | By 261008_LR-SSC-09'])],
    ['analyzed again', (() => { const x = from(() => {}), i = clone(D.analysis), e = i.runs.find((y) => /LR-SSC-09/.test(y.sample_name)); e.Data.forEach((u) => { if (u.Analysis === 'polcurve') Object.keys(u.key_values).forEach((k) => { if (k === 'j @ 0.6 V' && u.key_values[k] === 0.391) u.key_values[k] = 0.395; }); }); put(x.b, R.samples(i)); return x; })(), (l) => l.length === 4 && has(l, [JD + '0.395 A/cm² | From 261008_LR-SSC-09, analyzed again', JD + Number(avg([T['LR-SSC-13'][4], T['LR-SSC-11'][4], T['LR-SSC-10'][4], 0.395, T['LR-SSC-07'][4]]).toPrecision(4)) + ' A/cm² | 5 samples'])],
    ['one sample, pinned', from((d, r) => { r.mode = 'one'; r.pin = '261008_LR-SSC-09'; }), (l) => l.length === 6 && has(l, ['Samples | how KPIs get their values from best of each to | one sample', '261008_LR-SSC-09 | pinned: every KPI reads it', HF + '86.2 mΩ·cm² | From 261008_LR-SSC-09, in place of 61 mΩ·cm² from 261009_LR-SSC-11'])],
    ['left out, whose, how built', from((d, r) => { r.left['261009_LR-SSC-11'] = { why: 'Loose lead', by: CELLS.M, at: CELLS.TODAY }; delete r.left['261006_LR-SSC-05']; r.people = [CELLS.M]; r.build = [r.build[0]]; }), (l) => has(l, ['261009_LR-SSC-11 | left out | “Loose lead”', '261006_LR-SSC-05 | counts again', 'Samples | whose samples count from Maya Okafor and Erin Walsh to | Maya Okafor', 'Samples | cell build from base membrane HP6-12 and cathode loading 0.15 to 0.25 mg Pt/cm² to | base membrane HP6-12'])],
    ['a statistic takes another in, and lets the oldest go', stat, (l) => has(l, [JD + Number(avg(['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-07'].map((n) => T[n][4])).toPrecision(4)) + ' A/cm² | 5 samples, with 261012_LR-SSC-13 and without 261007_LR-SSC-06'])],
    ['it stops', (() => { const x = from(() => {}); x.b = clone(x.a); R.stop(x.b, x.b.kpis.filter((k) => k.follow).map((k) => k.id), CELLS.TODAY * 864e5); x.b.portal[OBJ].on = false; return x; })(), (l) => has(l, ['Samples | no longer come from the Analysis Portal']) && !l.some((t) => / reads /.test(t))]
  ];
  const got = kept(CASES.map((x) => x[1]));
  CASES.forEach((x, i) => {
    const small = [].concat.apply([], got[i].filter((p) => !p.also).map((p) => lines(FC, [p]))), t = small.map(say).sort(), whole = lines(FC, [{ ref: OBJ, a: x[1].a, b: x[1].b }]).map(say).sort();
    s.ok(x[2](t), x[0] + ': ' + JSON.stringify(t));
    s.eq(x[0] + ': the same from the whole documents', t, whole);
    if (/^a statistic/.test(x[0])) s.ok(lines(FC, got[i].filter((p) => !p.also).map((p) => Object.assign({}, p, { some: [J1] }))).map(say).indexOf('“Current density at 0.6 V, 20% RH” | reads | 5 samples, with 261012_LR-SSC-13 and without 261007_LR-SSC-06') >= 0, 'with too many samples to keep, no value is said, only which came and went');
    s.eq(x[0] + ': which samples count, and what is read of them, is put back under Samples, not here', small.filter((l) => l.can && !/^passed by itself|^portal value/.test(l.text)).map(say), []);
  });
});
/* a KPI's unit changed, with every number kept in it (December 26; V-2 A of claude/portal-connection.md): said once, on the KPIs that have
   that unit of their own; and put back, the document is as it was, to the letter */
s.step('a new unit, in words, and put back', () => {
  const CELLS = require('./portal_cells'), RD = s.ns.RD, R = RD.portal, FC = CELLS.FC, OBJ = CELLS.OBJ, J1 = 'KPI-FC-2026Q4-03-1-1', H1 = 'KPI-FC-2026Q4-03-2-2', was = D.docs[FC];
  const em = (d) => RD.withPortfolio(D.portfolio, Object.assign({}, D.docs, { [FC]: d }, D.spec)), put = (d) => { const ch = R.changes(em(d), FC, OBJ, R.samples(D.analysis), CELLS.TODAY); if (ch && !ch.same) R.put(d, ch); return d; };
  const a = put(clone(D.docs[FC])), at = (d, id) => d.kpis.find((k) => k.id === id);
  a.kpiUpdates.push({ id: 'UPD-OLD', kpiId: J1, value: 0.36, timestamp: 1, by: 'x' }, { id: 'UPD-KID', kpiId: 'KID', value: 0.33, timestamp: 2, by: 'x' });
  a.kpis.push({ id: 'KID', objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[2][0], name: 'Linked', linkParent: J1, linkType: 'contribute', target: 0.4, targetType: 'demonstration' },
    { id: 'BAND', objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[2][0], name: 'Linked, in a band', linkParent: J1, linkType: 'contribute', direction: 'range', target: { lo: 0.36, hi: 0.44 }, targetType: 'demonstration' },
    { id: 'BOR', objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[2][0], name: 'Its spread', unit: 'A/cm²', readsFrom: J1, target: 0.02, direction: 'down', targetType: 'statistical', statistic: 'stddev' },
    { id: 'BOR2', objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[2][0], name: 'Its lowest', unit: 'mΩ·cm²', readsFrom: H1, target: 70, direction: 'down', targetType: 'statistical', statistic: 'min' });
  a.etbTrees = Object.assign({}, a.etbTrees, { [OBJ]: { schema: 2, activeTid: 't', trees: [{ tid: 't', name: 'T', experiments: { e1: { id: 'e1', code: 'EXP-1', name: 'Try', key_reads: [{ id: 'k1', name: 'j', source_kpi_gid: J1, unit: 'A/cm²', critical_value: '0.38', critical_value_hi: 0.5 }, { id: 'k2', name: 'Its own', unit: 'A/cm²', critical_value: 0.3 }, { id: 'k3', name: 'r', source_kpi_gid: H1, unit: 'mΩ·cm²', critical_value: 80 }], possible_results: [{ id: 'r1', name: 'Good', criteria: [{ id: 'c1', key_read_id: 'k1', comparison: '>=', value: 0.38 }, { id: 'c2', key_read_id: 'k2', comparison: '>=', value: 0.3 }] }] } }, order: ['e1'] }] } });
  const mk = (id, c, fn) => { const b = clone(a); R.setUnit(em(b), FC, Object.assign({ id: id }, c)); if (fn) fn(b); return { name: FC, a: a, b: put(b) }; };
  const JD = '“Current density at 0.6 V, 20% RH” | ', SP = '“Its spread” | ';
  const CASES = [
    ['converted', mk(J1, { unit: 'mA/cm²' }), [JD + 'unit from “A/cm²” to “mA/cm²” and target from 0.42 A/cm² to 420 mA/cm²', SP + 'unit from “A/cm²” to “mA/cm²” and target from 0.02 A/cm² to 20 mA/cm²']],
    ['its number kept', mk(J1, { unit: 'mA/cm²', keep: true }), [JD + 'unit from “A/cm²” to | “mA/cm²”', SP + 'unit from “A/cm²” to | “mA/cm²”']],
    ['its number typed again', mk(J1, { unit: 'mA/cm²', keep: true, target: 400 }), [JD + 'unit from “A/cm²” to “mA/cm²” and target from 0.42 A/cm² to 400 mA/cm²', SP + 'unit from “A/cm²” to | “mA/cm²”']],
    ['a unit that doesn’t convert', mk(H1, { unit: 'V', target: 0.7 }), ['“High-frequency resistance, 20% RH” | reads no sample any more | It read 261009_LR-SSC-11', '“High-frequency resistance, 20% RH” | unit from “mΩ·cm²” to “V” and target from 75 mΩ·cm² to 0.7 V', '“Its lowest” | unit from “mΩ·cm²” to | “V”', '“Try”, key read “r” | unit from “mΩ·cm²” to | “V”']],
    ['of a range, only its high end changed as well', mk(J1, { unit: 'mA/cm²' }, (b) => { at(b, 'BAND').target = { lo: 360, hi: 430 }; }), [JD + 'unit from “A/cm²” to “mA/cm²” and target from 0.42 A/cm² to 420 mA/cm²', SP + 'unit from “A/cm²” to “mA/cm²” and target from 0.02 A/cm² to 20 mA/cm²', '“Linked, in a band” | target from 0.36–0.44 A/cm² to | 360–430 mA/cm²']],
    ['a linked target changed as well, and what an experiment asks: those are said', mk(J1, { unit: 'mA/cm²' }, (b) => { at(b, 'KID').target = 390; at(b, 'BAND').target = { lo: 350, hi: 440 }; b.etbTrees[OBJ].trees[0].experiments.e1.key_reads[0].critical_value = '385'; b.kpiUpdates.find((u) => u.id === 'UPD-OLD').value = 361; }), null]
  ];
  const got = kept(CASES.map((x) => x[1]));
  CASES.forEach((x, i) => {
    const ps = got[i].filter((p) => !p.also), l = lines(FC, ps), t = l.map(say).sort();
    if (x[2]) s.eq(x[0], t, x[2].slice().sort()); else s.ok(t.length === 6 && [/“Linked” \| target from 0\.4 A\/cm² to \| 390 mA\/cm²/, /“Linked, in a band” \| target/, /“Try”, key read “j” \| target from 0\.38 A\/cm² to \| 385 mA\/cm²/, /“Current density at 0\.6 V, 20% RH” \| .*361/].every((r) => t.some((y) => r.test(y))), x[0] + ': ' + JSON.stringify(t));
    s.eq(x[0] + ': the same from the whole documents', t, lines(FC, [{ ref: OBJ, a: a, b: x[1].b }]).map(say).sort());
    if (i > 3) return;
    const e = { id: 'e', doc: FC, parts: got[i] }, u = lines(FC, got[i]).find((y) => /unit from/.test(y.text) && /Current density|High-frequency/.test(y.what));
    /* a unit that didn't convert left the portal's reading out: the portal's own rule puts it in again, as the page does after any change */
    if (i === 3) { D.docs[FC] = clone(x[1].b); s.eq(x[0] + ': put back, with what borrows its samples and what the experiment asks', [u.can, MERGE.diff(a, put(ACT.undone(C, clone(x[1].b), e, u))).filter((c) => c.op !== 'order').map((c) => MERGE.pathText(c.path))], [true, []]); return; }
    D.docs[FC] = clone(x[1].b); s.eq(x[0] + ': put back, everything is as it was', [u.can, ACT.now(C, e, u).same, MERGE.diff(a, ACT.undone(C, clone(x[1].b), e, u)).filter((c) => c.op !== 'order').map((c) => MERGE.pathText(c.path))], [true, true, []]);
  });
  /* the portal's values have more figures than a table shows: converted, they are the same values, and nothing is said of them */
  { const la = clone(a), lu = la.kpiUpdates.find((y) => y.kpiId === J1 && y.src && y.src.follow); lu.value = 0.39123456789012; const lb = clone(la); R.setUnit(em(lb), FC, { id: J1, unit: 'mA/cm²' }); const lt = lines(FC, kept([{ name: FC, a: la, b: lb }])[0]).map(say);
    s.eq('a reading with many figures, converted: only the unit is said', [lt.length, lt.filter((t) => /reads/.test(t)), lb.kpiUpdates.find((y) => y.id === lu.id).value], [2, [], 391.23456789]); }
  /* a target that is a range: told whole; and put back with everything kept in its unit, whether it converted or was typed again. (Which sample
     is the best for a range depends on it, so the portal's rule is applied after, as the page does) */
  const ra = clone(a); Object.assign(at(ra, J1), { direction: 'range', target: { lo: 0.36, hi: 0.44 } }); put(ra);
  [['a range converted', { unit: 'mA/cm²' }, '360–440'], ['a range kept', { unit: 'mA/cm²', keep: true }, ''], ['a range typed again', { unit: 'mA/cm²', keep: true, target: { lo: 350, hi: 450 } }, '350–450'], ['one end of it typed again', { unit: 'mA/cm²', keep: true, target: { lo: 0.36, hi: 450 } }, '0.36–450'], ['typed again, one end where it would have converted to', { unit: 'mA/cm²', keep: true, target: { lo: 360, hi: 450 } }, '360–450']].forEach((x) => {
    const rb = clone(ra); R.setUnit(em(rb), FC, Object.assign({ id: J1 }, x[1])); put(rb); const ps = kept([{ name: FC, a: ra, b: rb }])[0]; D.docs[FC] = clone(rb); D.version++;
    const e = { id: 'e', doc: FC, parts: ps }, u = lines(FC, ps).find((y) => /unit from/.test(y.text) && y.what.indexOf('Current density') > 0);
    s.eq(x[0] + ': in words, and put back to the letter', [say(u), MERGE.diff(ra, put(ACT.undone(C, clone(rb), e, u))).filter((c) => c.op !== 'order').map((c) => MERGE.pathText(c.path))], [JD + (x[2] ? 'unit from “A/cm²” to “mA/cm²” and target from 0.36–0.44 A/cm² to ' + x[2] + ' mA/cm²' : 'unit from “A/cm²” to | “mA/cm²”'), []]);
  });
  /* put back on the page, with the button: the pages' own copy, and a unit only reworded, which moves nothing else */
  D.docs[FC] = clone(CASES[0][1].b); D.version++; let e = { id: 'e', at: 0, by: 'x', app: 'exec', kind: 'save', note: null, doc: FC, parts: got[0] }, u = ACT.lines(C, e).find((y) => /unit from/.test(y.text) && y.what.indexOf('Current density') > 0);
  s.eq('put back on the page', [ACT.putBack(C, e, u), at(D.docs[FC], J1).unit, at(D.docs[FC], J1).target, at(D.docs[FC], 'KID').target, D.docs[FC].kpiUpdates.filter((y) => y.kpiId === J1).map((y) => y.value).sort()], [true, 'A/cm²', 0.42, 0.4, [0.36, 0.391]]);
  /* (what borrows its samples has another unit there, by mistake: that stays) */
  const w = clone(a); at(w, 'BOR2').unit = 'Ω·cm²'; const v = clone(w); at(v, H1).unit = 'mohm cm2'; D.docs[FC] = clone(v); D.version++; const g = kept([{ name: FC, a: w, b: v }])[0]; e = Object.assign({}, e, { parts: g }); u = ACT.lines(C, e)[0];
  s.eq('a unit reworded, and put back: nothing else moves', [say(u), MERGE.diff(w, ACT.undone(C, clone(v), e, u)).length], ['“High-frequency resistance, 20% RH” | unit from “mΩ·cm²” to | “mohm cm2”', 0]);
  /* pins: one sample, or one of each type of cell */
  const pin = (p, q) => { const x = clone(a), y = clone(a); x.portal[OBJ].mode = y.portal[OBJ].mode = 'one'; x.portal[OBJ].pin = p; y.portal[OBJ].pin = q; return kept([{ name: FC, a: x, b: y }])[0]; }, F1 = '261008_LR-SSC-09', F2 = '261009_LR-SSC-10', X1 = '261009_ELX-HP6-12-02', told = (p, q) => lines(FC, pin(p, q)).map(say).sort();
  D.docs[FC] = clone(a);
  s.eq('one pinned, another in its place, none', [told('', F1), told(F1, F2), told(F1, '')], [[F1 + ' | pinned: every KPI reads it'], [F2 + ' | pinned: every KPI reads it'], [F1 + ' | no longer pinned']]);
  at(D.docs[FC], H1).follow = Object.assign({}, at(D.docs[FC], H1).follow, { a: 'elx_eis' });
  s.eq('one of each type', [told(F1, [X1, F1]), told([X1, F1], X1), told([F1, X1], [X1, F1])], [[X1 + ' | pinned: the KPIs on its type of cell read it'], [F1 + ' | no longer pinned'], []]);
  D.docs[FC] = was; D.version++;
});
done();

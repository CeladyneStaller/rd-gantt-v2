/* Who may change what: the broker's rules (broker/activity_rules.py, December 22; N-4) against the pages' own code, on
   made-up plans, people and changes. The two are written twice, in Python and in JavaScript, so they are asked the same
   questions here: is this plan locked on that day, does its lock cover that change, who leads, owns or approves, what
   changed. Where they may differ the broker must be the more lenient one: the pages say no first.
     node test/rules.js out/Main.dc.html
   What it does with a save: activity_broker.test.py at the repo's root. Every change the other suites make by clicking,
   put to the rules as whoever made it: node test/run_all.js --rules (rules_rec.js). */
const path = require('path');
const { execFileSync } = require('child_process');
const { Sim, done } = require('./dc');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const s = new Sim(process.argv[2] || 'out/Main.dc.html');
const { RD, F, K, MERGE, PLK, SAFE, ORD, PULL, TENT } = s.ns, C = s.c, D = C.D;
const clone = (x) => JSON.parse(JSON.stringify(x));
let seed = 41;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }, pick = (l) => l[rnd(l.length)], maybe = (n) => rnd(n) === 0;
/* the same questions to the broker's file: [{ fn, … }] -> answers */
function broker(qs) {
  const code = [
    'import sys, json; sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True',
    'import activity_rules as R',
    'def ask(q):',
    '    f = q["fn"]',
    '    if f == "locked": return [R.locked(q["plan"], o, q["day"], q["ended"].get(o["id"], False)) for o in q["plan"]["objectives"]]',
    '    if f == "commit": return [R.commit_status(q["plan"], k, i) for k, i in q["items"]]',
    '    if f == "ended": return sorted(R.ended_in(q["doc"]))',
    '    if f == "diff": return [[c["op"], [s if isinstance(s, str) else [s["k"], s["v"]] for s in c["path"]]] for c in R.diff(q["a"], q["b"])]',
    '    if f == "covered":',
    '        q["a"], q["b"] = R.sided(q["a"], q["b"])',
    '        ch = [c for c in R.diff(q["a"], q["b"]) if not R.noise(c) and R.obj_of(q["a"], c["path"], q["b"]) == q["obj"]]',
    '        return len(R.covered(q["a"], q["b"], q["obj"], ch))',
    '    if f == "who": return [[R.leads(q["u"], q["div"], q["plan"]), R.owner_or_lead(q["u"], o, q["plan"])] for o in q["objs"]]',
    '    if f == "approvers": return sorted(R.approvers_of(q["order"], q["plan"], q["users"]))',
    '    if f == "pull": return R.may_pull(q["u"], q["pull"], q["o"], q["o"]["divisionId"], q["plan"])',
    'for l in sys.stdin: print(json.dumps(ask(json.loads(l))))'
  ].join('\n');
  const out = execFileSync(PY, ['-c', code, path.join(__dirname, '..', '..', 'broker')], { input: qs.map((x) => JSON.stringify(x)).join('\n') + '\n', maxBuffer: 1 << 29, env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }) }).toString();
  return out.trim().split('\n').map((l) => JSON.parse(l));
}
const P0 = clone(D.portfolio), EL = 'EXEC-DIV-EL', DOC0 = clone(D.docs[EL]), Q = ['2026Q3', '2026Q4', '2027Q1', '2027Q2', '', null], T0 = F.fromIso('2026-10-13');

/* ---- a made-up plan: windows, quarters, locks by date and by hand, tentative and dropped goals, layers ---- */
function madePlan() {
  const P = clone(P0), day = (n) => T0 - 100 + rnd(n || 260);
  P.objectives.forEach((o) => { o.quarter = pick(Q); if (maybe(3)) delete o.plannedStart; else o.plannedStart = day(); if (maybe(3)) o.plannedEnd = null; else o.plannedEnd = (o.plannedStart || T0) + rnd(180); });
  P.planLock = maybe(5) ? undefined : { on: !maybe(4), days: pick([14, 7, 30, 0, null, '21', 2.5]), since: maybe(3) ? null : day(160), kept: maybe(2) ? { '2026Q4': day(120), '2027Q1': null } : undefined };
  P.planLockLog = [];
  for (let i = rnd(9); i > 0; i--) P.planLockLog.push({ id: 'L' + i, objectiveId: pick(P.objectives).id, act: pick(['locked', 'unlocked', 'locked', 'deleted']), day: maybe(9) ? null : day(200), by: 'corey@celadyne.com' });
  P.commitState = [];
  for (let i = rnd(5); i > 0; i--) P.commitState.push(maybe(2) ? { kind: 'objective', itemId: pick(P.objectives).id, status: pick(['tentative', 'dropped', 'committed']) } : { kind: 'initiative', itemId: pick(P.initiatives).id, status: pick(['tentative', 'dropped', 'committed']) });
  P.initiatives.forEach((i) => { if (maybe(3)) i.parentId = pick(P.initiatives).id; });
  return P;
}
s.step('locked on that day? the broker says as the pages do', () => {
  const qs = [], want = [], n = { yes: 0, no: 0 };
  for (let i = 0; i < 160; i++) {
    const P = madePlan(), ended = {};
    D.portfolio = P; C.D.version++;
    [EL, 'EXEC-DIV-FC', 'BIZ-DIV-BD'].forEach((k) => { D.docs[k].objectiveState = P.objectives.filter((o) => 'EXEC-' + o.divisionId === k || 'BIZ-' + o.divisionId === k).filter(() => maybe(6)).map((o) => { ended[o.id] = true; return { objectiveId: o.id, status: pick(['achieved', 'abandoned', 'continued']), endedDay: T0 }; }); });
    [0, 1, 2].forEach(() => { const day = T0 - 60 + rnd(240); qs.push({ fn: 'locked', plan: JSON.parse(JSON.stringify(P)), day: day, ended: ended }); want.push(P.objectives.map((o) => { const b = !!PLK.state(C, o, day).locked; n[b ? 'yes' : 'no']++; return b; })); });
  }
  const got = broker(qs), bad = got.map((g, i) => [g, want[i], i]).filter((x) => JSON.stringify(x[0]) !== JSON.stringify(x[1]));
  s.eq('of ' + qs.length + ' plans on a day, answered differently', bad.length, 0);
  if (bad.length) console.log('     first: ' + JSON.stringify(bad[0]) + ' ' + JSON.stringify(qs[bad[0][2]].plan.objectives.map((o) => [o.id, o.quarter, o.plannedStart, o.plannedEnd])) + JSON.stringify([qs[bad[0][2]].plan.planLock, qs[bad[0][2]].plan.planLockLog, qs[bad[0][2]].day]).slice(0, 900));
  s.ok(n.yes > 200 && n.no > 200, 'locked ' + n.yes + ' times, open ' + n.no);
});
s.step('tentative, dropped or committed, through its initiative and the ones above it', () => {
  const qs = [], want = [];
  for (let i = 0; i < 120; i++) { const P = madePlan(), items = P.objectives.map((o) => ['objective', o.id]).concat(P.initiatives.map((x) => ['initiative', x.id])); qs.push({ fn: 'commit', plan: P, items: items }); want.push(items.map((x) => RD.commitOf(P, x[0], x[1]).status)); }
  const got = broker(qs);
  s.eq('answered differently', got.filter((g, i) => JSON.stringify(g) !== JSON.stringify(want[i])).length, 0);
  s.ok(new Set([].concat.apply([], want)).size === 3, 'all three came up');
});
D.portfolio = clone(P0); Object.keys(D.docs).forEach((k) => { D.docs[k].objectiveState = []; }); C.D.version++;

/* ---- what changed, and what a lock covers ---- */
function records(v, top, out) {
  if (Array.isArray(v)) v.forEach((x) => { if (x && typeof x === 'object') { out.push({ list: v, rec: x, top: top }); records(x, top, out); } }); else if (v && typeof v === 'object') Object.keys(v).forEach((k) => records(v[k], top || k, out));
  return out;
}
const IDKEYS = /^(id|aid|iid|did|rid|kid|mid|eid|cid|xid|krid|tid|tree_id)$/;
function mess(d, only) {
  const rs = records(d, '', []).filter((r) => !only || only.indexOf(r.top) >= 0);
  for (let i = 1 + rnd(2); i > 0; i--) {
    const r = pick(rs), how = rnd(12), at = r.list.indexOf(r.rec);
    if (how === 0 && at >= 0) { r.list.splice(at, 1); continue; }
    if (how === 1) { const c = clone(r.rec); Object.keys(c).forEach((k) => { if (IDKEYS.test(k)) c[k] = 'N' + rnd(1e6); }); r.list.push(c); continue; }
    if (how === 2 && r.list.length > 1 && at >= 0) { r.list.splice(at, 1); r.list.push(r.rec); continue; }
    const ks = Object.keys(r.rec), k = maybe(7) ? pick(['note', 'progress', 'actualDate', 'status', 'plannedDate', 'target', 'weight', 'due']) : pick(ks), v = r.rec[k];
    if (IDKEYS.test(k)) continue;
    if (maybe(9)) { delete r.rec[k]; continue; }
    r.rec[k] = typeof v === 'number' ? v + pick([1, -1, 7, 0.5]) : typeof v === 'boolean' ? !v : typeof v === 'string' ? (maybe(4) ? '' : v + 'x') : v == null ? pick([3, 'set', true, '']) : Array.isArray(v) ? v.slice(1) : v;
  }
}
s.step('what changed: the same paths as the pages’ own comparison', () => {
  const docs = [DOC0, D.docs['BIZ-DIV-BD'], P0, D.orders, D.spec['SPEC-DIV-EL']].map(clone), qs = [];
  for (let i = 0; i < 300; i++) { const a = clone(pick(docs)), b = clone(a); mess(b); qs.push({ fn: 'diff', a: a, b: b }); }
  const got = broker(qs), want = qs.map((q) => MERGE.diff(q.a, q.b).map((c) => [c.op, c.path.map((x) => (typeof x === 'string' ? x : [x.k, String(x.v)]))]));
  const sort = (l) => l.map((x) => JSON.stringify(x)).sort(), bad = got.map((g, i) => i).filter((i) => JSON.stringify(sort(got[i])) !== JSON.stringify(sort(want[i])));
  s.eq('of ' + qs.length + ' changes, compared differently', bad.length, 0);
  if (bad.length) s.eq('first', sort(got[bad[0]]).slice(0, 6), sort(want[bad[0]]).slice(0, 6));
});
s.step('what a lock covers: nothing the pages call open, and nothing they call part of the plan goes by', () => {
  const objs = P0.objectives.filter((o) => 'EXEC-' + o.divisionId === EL).map((o) => o.id), qs = [], want = [], tops = ['stageGateSets', 'stageGates', 'kpis', 'stageGateEdges', 'keyResults', 'kpiUpdates', 'tasks', 'boards', 'issues'];
  for (let i = 0; i < 420; i++) {
    const a = clone(DOC0), b = clone(a);
    if (maybe(3)) { const g = pick(b.stageGates); g.actualDate = T0; g.completionMethod = 'auto'; } else mess(b, tops);
    objs.forEach((o) => { const sa = SAFE.planOf(C, a, o), sb = SAFE.planOf(C, b, o); qs.push({ fn: 'covered', a: a, b: b, obj: o }); want.push(!MERGE.same(sa, sb)); });
  }
  const got = broker(qs), over = got.map((g, i) => i).filter((i) => got[i] > 0 && !want[i]), under = got.map((g, i) => i).filter((i) => got[i] === 0 && want[i]);
  const tell = (i) => MERGE.diff(qs[i].a, qs[i].b).map((c) => c.op + ' ' + MERGE.pathText(c.path) + ' ' + JSON.stringify(c.from) + ' > ' + JSON.stringify(c.to)).join('; ').slice(0, 300);
  s.eq('covered here, open on the pages', over.map(tell).slice(0, 4), []);
  /* a gate in no workstream is tidied by the page as it loads, so that is nobody's change; and the order of a list is let go here */
  const real = under.filter((i) => !/setId|stageGateSets|(^|; )order /.test(tell(i)) && !/\.order (?!.*(name|target|plannedDate|statement))/.test(tell(i)));
  s.eq('part of the plan on the pages, let through here', real.map(tell).slice(0, 6), []);
  s.ok(want.filter(Boolean).length > 60, 'changes to a plan: ' + want.filter(Boolean).length + '; let through as tidying: ' + (under.length - real.length));
});

s.step('what a lock covers of what follows the Analysis Portal', () => {
  const X = require('./portal_cells.js'), a0 = X.plan(clone(D.docs[X.FC])), qs = [], want = [], n = { yes: 0, no: 0 };
  const VAL = { on: [true, false, 1], mode: ['one', 'best', 'stat', 'x', undefined], people: [[], ['Maya@celadyne.com', 'erin@celadyne.com'], ['erin@celadyne.com', 'maya@celadyne.com'], ['priya@celadyne.com'], null], pin: ['', 'a', '261012_LR-SSC-13'],
    build: [[], null, [{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25 }], [{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25 }, { f: 'stand' }], [{ f: 'stand', v: [] }, { f: 'area', lo: null, hi: null }], [{ f: 'loading', lo: 0 }]], left: [{}, { a: { why: 'x' } }, undefined] };
  const F1 = { a: ['polcurve', 'eis', ''], key: ['OCV', 'j @ 0.6 V', undefined], step: ['best', '', 'last', 'b14', undefined], way: ['', 'best', 'stat', undefined], stat: ['average', 'median', '', undefined], n: [3, 5, '3', 0, undefined], of: ['new', 'all', 'pick', undefined], picks: [[], ['a']], pickedBy: ['maya@celadyne.com'],
    cond: [{}, null, X.DRY, { T_C: 80, RH_pct: 20, P_value: 150 }, { T_C: '80', RH_pct: 20, P_value: 150, P_unit: 'kPa' }, { T_C: 80, RH_pct: 20, P_value: 150, P_unit: 'bar' }, { T_C: 80, RH_pct: 20, P_value: 150, gas: 'air' }] };
  const set = (r, m) => { const k = pick(Object.keys(m)), v = pick(m[k]); if (v === undefined) delete r[k]; else r[k] = clone(v); };
  for (let i = 0; i < 600; i++) {
    const a = clone(a0), ks = (d) => d.kpis.filter((k) => k.objectiveId === X.OBJ);
    if (maybe(3)) { set(a.portal[X.OBJ], VAL); set(pick(ks(a)).follow, F1); }
    if (maybe(8)) delete a.portal;
    const b = clone(a), how = rnd(8);
    if (how < 3 && b.portal) set(b.portal[X.OBJ], VAL); else if (how < 6) set(pick(ks(b)).follow || {}, F1);
    else if (how === 6) { const g = pick(b.stageGates.filter((x) => x.objectiveId === X.OBJ)); g.ownSamples = pick([false, true, null, 0]); }
    else { const k = pick(ks(b)); if (maybe(2)) delete k.follow; else Object.assign(k, { targetType: pick(['statistical', 'demonstration']), statistic: 'cv', readCount: 4 }); }
    if (maybe(9)) { b.portal = b.portal || {}; b.portal[X.OBJ] = pick([{ on: true, mode: 'stat' }, { on: false }, undefined]); if (!b.portal[X.OBJ]) delete b.portal[X.OBJ]; }
    const w = !MERGE.same(SAFE.planOf(C, a, X.OBJ), SAFE.planOf(C, b, X.OBJ)); n[w ? 'yes' : 'no']++;
    qs.push({ fn: 'covered', a: clone(a), b: clone(b), obj: X.OBJ }); want.push(w);
  }
  const got = broker(qs), bad = got.map((g, i) => i).filter((i) => (got[i] > 0) !== want[i]);
  s.eq('of ' + qs.length + ' changes, answered differently', bad.slice(0, 5).map((i) => want[i] + ' ' + MERGE.diff(qs[i].a, qs[i].b).map((c) => c.op + ' ' + MERGE.pathText(c.path) + ' ' + JSON.stringify(c.from) + ' > ' + JSON.stringify(c.to)).join('; ').slice(0, 300)), []);
  s.ok(n.yes > 150 && n.no > 150, 'part of the plan ' + n.yes + ' times, not ' + n.no);
});

/* ---- who ---- */
const ORDER_EACH = ['order', 'shipment', 'payment'];      // mods/pull isOrderEach
const PEOPLE = D.roster.users.filter((u) => !u.disabled).map((u) => clone(u)).concat([
  { email: 'ann@celadyne.com', orgRole: 'lead', leadUnits: ['UNIT-TECHNI'], leadDivisions: [] }, { email: 'bo@celadyne.com', orgRole: 'lead', leadOf: ['Fuel Cell'], leadDivisions: [] }, { email: 'cy@celadyne.com', orgRole: 'ic', leadDivisions: ['DIV-EL'] }, { email: 'di@celadyne.com', orgRole: 'ic', leadUnits: ['UNIT-TECHNI'], leadOf: ['Electrolyzer'], leadDivisions: [] }]);
s.step('who leads a division and who may act for an objective', () => {
  D.roster.users = PEOPLE.map(clone); F.setRoster(D.roster.users);
  const P = clone(P0); P.objectives.forEach((o) => { o.owner = maybe(2) ? pick(PEOPLE).email.toUpperCase() : [pick(PEOPLE).email, pick(PEOPLE).email + ' ']; });
  D.portfolio = P; C.D.version++;
  const qs = [], want = [];
  PEOPLE.forEach((u) => { C.setViewer(u.email); (P.divisions || []).forEach((d) => { const os = P.objectives.filter((o) => o.divisionId === d.id); qs.push({ fn: 'who', u: u, div: d.id, plan: P, objs: os.length ? os : [{ id: 'x', divisionId: d.id }] });
    want.push((os.length ? os : [{ id: 'x', divisionId: d.id }]).map((o) => [ORD.leadsOf(D.roster.users, P, d.id).indexOf(u.email) >= 0, SAFE.mayEnd(C, o) ])); }); });
  const got = broker(qs);
  const stricter = [];
  let wider = 0;
  got.forEach((g, i) => g.forEach((x, j) => { if ((!x[0] && want[i][j][0]) || (!x[1] && want[i][j][1])) stricter.push([qs[i].u.email, qs[i].div, qs[i].objs[j].owner, x, want[i][j]]); if (x[1] && !want[i][j][1]) wider++; }));
  s.eq('anyone the pages let act is let act', stricter.slice(0, 4), []);
  s.ok(wider < got.length, 'led by a unit or an old tracker’s name counts here too: ' + wider);
  /* pulled KPIs: a division's lead; one that reads orders, its owners too when the objective takes or delivers them */
  const p2 = [], w2 = [];
  PEOPLE.forEach((u) => { C.setViewer(u.email); P.objectives.forEach((o) => { [{ each: 'order' }, { each: 'shipment' }, { each: 'objective' }, { each: 'gate' }, {}].forEach((pull) => { if (maybe(2)) o.orders = { takes: maybe(2), delivers: maybe(2) }; C.D.version++; p2.push({ fn: 'pull', u: clone(u), pull: pull, o: clone(o), plan: clone(P) }); w2.push(!!(ORDER_EACH.indexOf(pull.each) >= 0 ? PULL.canOrders(C, o.id) : PULL.isLeader(C, o.divisionId))); }); }); });
  const g2 = broker(p2);
  s.eq('a pulled KPI: nobody the pages let change it is stopped', g2.map((g, i) => (g || !w2[i] ? '' : p2[i].u.email + ' ' + JSON.stringify(p2[i].pull))).filter(Boolean).slice(0, 5), []);
  s.eq('and nobody else gets by but someone the Hub names for a division without the role', K.uniq(g2.map((g, i) => (g && !w2[i] ? p2[i].u.email : '')).filter(Boolean)).join(), 'cy@celadyne.com');
  s.ok(w2.filter(Boolean).length > 20, 'let ' + w2.filter(Boolean).length + ' of ' + w2.length);
});
s.step('who approves an order', () => {
  const P = D.portfolio, qs = [], want = [];
  for (let i = 0; i < 80; i++) { const o = clone(pick(Object.keys(D.orders.orders).map((k) => D.orders.orders[k]))), st = o.steps.find((x) => x.done === 'answer'); if (st) st.approver = pick([null, { kind: 'lead' }, { kind: 'cto' }, { kind: 'ceo' }, { kind: 'person', email: 'Toru@celadyne.com' }, { kind: 'person', email: '' }]); o.deliveringObjectiveId = maybe(5) ? '' : pick(P.objectives).id; const us = PEOPLE.map((u) => Object.assign({}, u, { disabled: maybe(6) })); qs.push({ fn: 'approvers', order: o, plan: P, users: us }); want.push(ORD.approversOf(st, o, P, us).map((e) => String(e).toLowerCase()).sort()); }
  s.eq('the same people approve', broker(qs).map((g, i) => (JSON.stringify(g) === JSON.stringify(want[i]) ? '' : JSON.stringify([qs[i].order.steps.find((x) => x.done === 'answer').approver, g, want[i]]))).filter(Boolean).slice(0, 4), []);
});
s.step('what has ended', () => {
  const qs = [], want = [];
  for (let i = 0; i < 40; i++) { const d = { objectiveState: P0.objectives.filter(() => maybe(2)).map((o) => ({ objectiveId: o.id, status: pick(['achieved', 'abandoned', 'continued', 'reopened', '', null]) })) }; qs.push({ fn: 'ended', doc: d }); want.push(Object.keys(RD.closedIn(d)).sort()); }
  s.eq('the same objectives', broker(qs), want);
});
done();

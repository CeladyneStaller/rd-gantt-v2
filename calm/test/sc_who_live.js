/* Who is saving, on the live pages against a broker that knows (December 22; N-4: kit/who.js, NET.send in kit/net.js,
   mods/act): signing in without leaving the page, a sign-in that ends with a change on the page, a page nobody is signed
   in on, a change the broker turns down, and the history read from the broker.
     node test/sc_who_live.js                       builds the live boards it needs into out/live-who, runs them all
     node test/sc_who_live.js out/live-who/Main.dc.html
   Nothing leaves this process: fetch is an in-memory broker that answers as broker/activity_routes.py does (its rules are a
   test's own here; the real ones: test/rules.js, activity_broker.test.py; the real broker and browser: live/e2e.js). */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ROOT = path.join(__dirname, '..'), BOARDS = { exec: 'Main', plan: 'Plan-A', mine: 'Mine-A', orders: 'Orders-A' };
if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try { execFileSync(PY, ['build.py'].concat(Object.keys(BOARDS), ['--flag=live', '--out=out/live-who']), { cwd: ROOT, stdio: 'pipe' }); } catch (e) { console.log('FAIL live build: ' + String(e.stdout || e.message).slice(-400)); fail++; }
  if (!fail) Object.keys(BOARDS).forEach((a) => {
    const r = spawnSync(process.execPath, [__filename, path.join('out', 'live-who', BOARDS[a] + '.dc.html')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
    const lines = String((r.stdout || '') + (r.stderr || '')).trim().split('\n'), m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
    lines.slice(0, -1).forEach((l) => console.log(l));
    if (m) { pass += Number(m[1]); fail += Number(m[2]); console.log((Number(m[2]) ? 'FAIL ' : 'ok   ') + a + ': ' + m[0]); } else { fail++; console.log('FAIL ' + a + ': no result (exit ' + r.status + ') ' + lines.slice(-3).join(' | ')); }
  });
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;
}
const { Sim, load, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/live-who/Main.dc.html', BROKER = 'https://web-production-b17a2.up.railway.app', TOKEN = 'tok-live-1';
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

/* ------------------------------------------------------------------ the broker: documents, people, a sign-in, the history */
const reply = (status, data) => ({ status: status, ok: status >= 200 && status < 300, json: () => Promise.resolve(clone(data)) });
const PINS = { 'corey@celadyne.com': '111111', 'toru@celadyne.com': '222222', 'maya@celadyne.com': '333333', 'dana@celadyne.com': '444444' };
const B = {
  reset(docs, users) { Object.assign(this, { seq: 0, state: {}, log: [], users: clone(users), rules: 'trial', ended: {}, saves: [], refuse: null, old: false, history: true, down: false, wrong: 0, busy: null, page: 30, unchecked: 0, drop: 0, nosignin: false }); Object.keys(docs).forEach((id) => this.keep(id, docs[id])); },
  keep(id, doc) { const n = ++this.seq; this.state[id] = { doc: clone(doc), version: n, etag: 'e' + n }; return this.state[id]; },
  who(h) { const t = h['X-Hub-Session'] || '', e = t.indexOf('tok:') === 0 ? t.slice(4) : ''; const u = e && this.users.find((x) => x.email === e && !x.disabled); return u && !this.ended[e] ? u : null; },
  puts(id) { return this.log.filter((r) => r.method === 'PUT' && (!id || r.id === id)); },
  handle(url, o) {
    o = o || {};
    const u = new URL(String(url)), method = String(o.method || 'GET').toUpperCase(), h = o.headers || {}, p = decodeURIComponent(u.pathname), body = o.body ? JSON.parse(o.body) : undefined, m = /^\/state\/([^/]+)(\/version)?$/.exec(p);
    if (u.origin !== BROKER) return Promise.reject(new TypeError('refused: not the broker'));
    if (this.down) return Promise.reject(new TypeError('Failed to fetch'));
    const r = { method: method, path: p, q: u.search, id: m ? m[1] : '', hub: h['X-Hub-Session'], body: body };
    this.log.push(r);
    const res = this.answer(r, u, h, m);
    return res.then ? res.then((x) => { r.status = x.status; return x; }) : (r.status = res.status, Promise.resolve(res));
  },
  answer(r, u, h, m) {
    const me = this.who(h), top = me && /^(cto|ceo)$/.test(me.orgRole), p = r.path, q = (k) => u.searchParams.get(k);
    if (this.old && h['X-Hub-Session'] != null) return Promise.reject(new TypeError('CORS: x-hub-session is not allowed'));
    if (this.old && /^\/(who|activity)/.test(p)) return reply(404, { detail: 'Not Found' });
    if (p === '/who' && this.drop > 0) { this.drop--; return Promise.reject(new TypeError('Failed to fetch')); }
    if (h.Authorization !== 'Bearer ' + TOKEN) return reply(401, { error: 'unauthorized' });
    if (p === '/who') return reply(200, { ok: true, rules: this.rules, signed: !!me, ended: !!h['X-Hub-Session'] && !me, email: me ? me.email : '', history: this.history, signin: !this.nosignin });
    if (p === '/hub/signin') {
      if (this.busy) return reply(this.busy.status, this.busy.body);
      if (PINS[r.body.email] !== r.body.pin) return reply(401, { ok: false, reason: 'wrong', left: 5 - ++this.wrong, lockMinutes: 15 });
      const x = this.users.find((y) => y.email === r.body.email), now = Date.now();
      delete this.ended[x.email];
      return reply(200, { ok: true, token: 'tok:' + x.email, issuedAt: now, expiresAt: now + (r.body.remember ? 30 * 86400000 : 8 * 3600000), user: Object.assign({ role: 'user' }, x) });
    }
    if (p === '/roster') return reply(200, { users: this.users });
    if (/^\/prefs\//.test(p)) return reply(200, { prefs: { kbDone: {} } });
    if (p === '/backups') return reply(503, { ok: false, reason: 'off' });
    if (p === '/activity/last') { const out = {}; q('refs').split(',').forEach((k) => { const s = this.saves.find((x) => x.by && x.kind !== 'refused' && x.parts.some((y) => y.ref === k)); if (s) out[k] = [s.at, s.by]; }); return me ? reply(200, { ok: true, last: out }) : reply(401, { ok: false, reason: 'ended' }); }
    if (/^\/activity/.test(p) && !me) return reply(401, { ok: false, reason: 'ended' });
    if (p === '/activity/of' || p === '/activity') {
      const b = Number(q('before')) || 1e12, all = this.saves.filter((x) => x.id < b && (p === '/activity' ? (q('would') ? x.would : x.kind !== 'refused') && (q('by') == null || x.by === q('by')) : x.kind !== 'refused' && x.parts.some((y) => y.ref === q('ref')) && (!q('item') || x.items.indexOf(q('item')) >= 0)));
      return reply(200, { ok: true, saves: all.slice(0, this.page), more: all.length > this.page, began: this.saves.length ? this.saves[this.saves.length - 1].at : null, people: Array.from(new Set(this.saves.map((x) => x.by))) });
    }
    if (p === '/activity/rules') { if (!top) return reply(403, { ok: false, reason: 'role' }); if (r.body) { this.rules = r.body.on ? 'on' : 'trial'; this.turned = Date.now(); } return reply(200, { ok: true, on: this.rules === 'on', at: this.turned || null, by: this.turned ? me.email : '', began: 5, checked: 12, stopped: 2, unchecked: this.unchecked, signin: true }); }
    if (m) {
      const cur = this.state[m[1]];
      if (r.method === 'GET') return cur ? reply(200, m[2] ? { version: cur.version, etag: cur.etag } : cur) : reply(404, {});
      if (this.rules === 'on' && !me) return reply(r.body.sign ? 401 : 426, { detail: { reason: 'signin' } });
      if (String(h['If-Match']) !== (cur ? cur.etag : '0')) return reply(412, { detail: { reason: 'etag mismatch' } });
      const no = this.refuse && this.refuse(m[1], cur.doc, r.body.doc, me, r);
      if (no) return reply(no.status || 403, { detail: no.detail || { reason: 'rule', refused: no.refused, you: no.you || { orgRole: me ? me.orgRole : 'ic', leadDivisions: (me && me.leadDivisions) || [] } } });
      const was = clone(cur.doc), nv = this.keep(m[1], r.body.doc);
      this.save(me ? me.email : '', r.body.app, m[1], was, r.body.doc, r.body.back ? { back: 1 } : null);
      return reply(200, { etag: nv.etag, version: nv.version, rules: this.rules, signed: !!me });
    }
    return reply(404, { error: 'no route' });
  },
  save(by, app, doc, a, b, note, at) { const id = (this.saves[0] ? this.saves[0].id : 0) + 1; this.saves.unshift({ id: id, at: at || Date.now(), by: by, app: app, doc: doc, kind: 'save', note: note, would: null, items: ITEMS(a, b), parts: REFS(doc, a, b).map((ref) => ({ ref: ref, a: a, b: b })) }); }
};
/* what a save is about, and which items it touched: enough for these documents */
let NS = null;
const chg = (a, b) => NS.MERGE.diff(a, b).filter((c) => c.op !== 'order');
function REFS(doc, a, b) { return Array.from(new Set(chg(a, b).map((c) => { const r = NS.MERGE.get(a, c.path.slice(0, 2)) || NS.MERGE.get(b, c.path.slice(0, 2)) || {}; return doc === 'portfolio' ? r.id : doc === 'orders' ? c.path[1] : c.path[0] === 'objectiveState' ? c.path[1].v : r.objectiveId || ''; }))); }
function ITEMS(a, b) { return Array.from(new Set(chg(a, b).map((c) => (typeof c.path[1] === 'object' ? c.path[1].v : '')))); }

/* ------------------------------------------------------------------ the page around the board */
function sampleDocs() {
  const RD = require(require('./engine_path')), srcs = [fs.readFileSync(path.join(ROOT, 'data', 'sample.js'), 'utf8')], names = [];
  execFileSync(PY, ['-B', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import build; print("\\n".join(build.all_seed_files()))', ROOT]).toString().trim().split('\n').filter(Boolean).forEach((rel) => { const s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); let m; srcs.push(s); const re = /^function\s+(seed_\w+)\s*\(/gm; while ((m = re.exec(s))) names.push(m[1]); });
  const S = new Function('RD', srcs.join('\n') + '\nvar S = calmSample();\n' + names.map((n) => n + '(S);').join('\n') + '\nreturn S;')(RD), docs = { portfolio: S.portfolio, orders: S.orders };
  [S.docs, S.spec].forEach((x) => Object.keys(x || {}).forEach((k) => { docs[k] = x[k]; }));
  return { docs: docs, users: S.roster.users };
}
const SAMPLE = sampleDocs();
let W = null, onFocus = [], store = null;
const intervals = [];
NS = load(FILE).ns;
W = global.window;
W.fetch = global.fetch = (u, o) => B.handle(u, o);
W.addEventListener = (t, fn) => { if (t === 'focus') onFocus.push(fn); };
W.removeEventListener = () => {};
W.history = { state: null, replaceState() {} };
global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
global.setInterval = (fn, ms) => { intervals.push({ fn: fn, ms: ms, on: true }); return intervals.length; };
global.clearInterval = (id) => { if (intervals[id - 1]) intervals[id - 1].on = false; };
{ const dcSet = global.setTimeout, off = new Set(); let tid = 0; global.setTimeout = (fn, ms) => { const id = ++tid; dcSet(() => { if (!off.has(id)) fn(); }, ms); return id; }; global.clearTimeout = (id) => { if (id) off.add(id); }; }
const APP = new Sim(FILE).c.APP;
const EL = 'EXEC-DIV-EL', EL1 = 'OBJ-EL-2026Q4-01', KR2 = 'KR-EL-2026Q4-01-2', CTO = 'corey@celadyne.com', TORU = 'toru@celadyne.com', MAYA = 'maya@celadyne.com';
async function settle(s, n) { for (let i = 0; i < (n || 24); i++) await new Promise((r) => setImmediate(r)); s.flush(0); for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); s.render(); return s; }
async function saveNow(s) { s.flush(3000); await settle(s); s.flush(0); await settle(s); return s; }
async function boot(o) {
  o = o || {};
  B.reset(o.docs || SAMPLE.docs, o.users || SAMPLE.users);
  Object.assign(B, o.broker || {});
  if (o.before) o.before();
  const ls = { rd_broker_token: TOKEN };
  if (o.hub) ls.hub_session_v1 = JSON.stringify({ email: o.hub, role: 'user', orgRole: o.role || 'ic', issuedAt: Date.now() - 1000, expiresAt: Date.now() + 8 * 3600000, token: 'tok:' + o.hub });
  const m = ls;
  store = m;
  W.localStorage = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { if (o.keepsNothing) throw new Error('storage is blocked'); m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
  { const s0 = {}; W.sessionStorage = { getItem: (k) => (k in s0 ? s0[k] : null), setItem: (k, v) => { s0[k] = String(v); }, removeItem: (k) => { delete s0[k]; } }; }
  const href = 'https://celadynestaller.github.io/CeladyneHQ/' + { exec: 'execution_app', plan: 'planning_app', mine: 'my_projects', orders: 'orders_app' }[APP] + '.html' + (o.search || '');
  W.location = { href: href, search: o.search || '', assign() {} };
  onFocus = []; intervals.length = 0;
  const s = new Sim(FILE);
  NS = s.ns;
  s.c.componentDidMount();
  await settle(s);
  if (APP === 'exec' && !o.search) { s.c.setState({ divId: 'DIV-EL', objId: EL1, tab: 'krs', fQuarter: '' }); s.render(); await settle(s); }
  return s;
}
const doc = (id) => B.state[id].doc, kr = (d) => d.keyResults.find((x) => x.id === KR2), toasts = (s) => (s.c.state.toasts || []).map((t) => t.text), out = (s) => s.vals.ui.out, dlg = (s) => s.vals.ui.sign;
const set = (s, v) => { s.c.mutate((D) => { kr(D.docs[EL]).progress = v; }); s.render(); };
const save = (s) => (s.c.state.save || {});
const STEPS = [], step = (l, fn) => STEPS.push([l, fn]);

if (APP === 'exec') {
  step('signed in, on trial: nothing is said, and a save carries the sign-in, the app and the day', async () => {
    const s = await boot({ hub: TORU, role: 'lead' });
    s.eq('no banner, no dialog', [out(s), dlg(s)], [null, null]);
    s.eq('asked once', B.log.filter((r) => r.path === '/who').length, 1);
    set(s, 61); await saveNow(s);
    const r = B.puts(EL)[0];
    s.eq('the save', [r.hub, r.body.app, r.body.day, r.body.sign, 'back' in r.body, r.status], ['tok:' + TORU, 'exec', s.c.D.today, 1, false, 200]);
    s.eq('in', kr(doc(EL)).progress, 61);
    s.clean('signed in');
  });
  step('nobody signed in, on trial: it says so, saves without a name, and signs in where you are', async () => {
    const s = await boot({});
    s.eq('the banner', [out(s).text, out(s).label], ['This page isn’t signed in to the Hub. What you change is saved without your name.', 'Sign in']);
    set(s, 62); await saveNow(s);
    s.eq('saved, with no name', [kr(doc(EL)).progress, B.puts(EL)[0].hub, B.saves[0].by], [62, '', '']);
    s.eq('no history to someone it doesn’t know', [s.vals.act.head, B.log.filter((r) => /^\/activity/.test(r.path)).length], [null, 0]);
    s.click('key:ui.signin');
    s.eq('the dialog', [dlg(s).title, dlg(s).ask, dlg(s).fixed, dlg(s).laterLabel], ['Sign in to make changes', true, false, 'Cancel']);
    const D = { within: 'Sign in to make changes' };
    s.click('key:ui.signGo'); s.eq('an email is asked for', dlg(s).err, 'Enter your email.');
    s.type('Email', TORU, D); s.click('key:ui.signGo'); s.eq('and a PIN', dlg(s).err, 'Enter your PIN.');
    s.type('PIN', '123', D); s.click('key:ui.signGo'); s.eq('of six digits', dlg(s).err, 'PIN must be at least 6 digits.');
    s.eq('nothing was sent yet', B.log.filter((r) => r.path === '/hub/signin').length, 0);
    s.type('PIN', '999999', D); s.click('key:ui.signGo'); s.eq('busy', [dlg(s).busy, dlg(s).goLabel], [true, 'Signing in…']); await settle(s);
    s.eq('a wrong one', [dlg(s).err, dlg(s).pin], ['Email or PIN is incorrect. 4 more tries, then a 15-minute wait.', '']);
    B.busy = { status: 429, body: { ok: false, reason: 'locked', until: Date.now() + 600000, scope: 'email' } };
    s.type('PIN', '222222', D); s.click('key:ui.signGo'); await settle(s); s.ok(/^Too many wrong PINs for this email\. Try again after \d+:\d\d [AP]M\.$/.test(dlg(s).err), 'locked: ' + dlg(s).err);
    B.busy = null;
    s.type('PIN', '222222', D); s.click('key:ui.signGo'); await settle(s);
    s.eq('in: dialog and banner gone, as Toru', [dlg(s), out(s), (s.c.viewer() || {}).email, toasts(s).slice(-1)[0]], [null, null, TORU, 'Signed in as Toru Hayashi.']);
    const h = JSON.parse(store.hub_session_v1);
    s.eq('the Hub’s own record is kept', [h.email, h.orgRole, h.token, h.expiresAt - h.issuedAt > 29 * 86400000, 'pin' in h], [TORU, 'lead', 'tok:' + TORU, true, false]);
    set(s, 63); await saveNow(s);
    s.eq('and saves carry the name', [B.puts(EL).slice(-1)[0].hub, B.saves[0].by], ['tok:' + TORU, TORU]);
    s.eq('the history is there now', s.vals.act.head && s.vals.act.head.text, 'You changed it just now');
  });
  step('a sign-in that ends with a change on the page, the rules on: the change waits, the PIN is asked for, and it saves', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'on' } });
    s.eq('nothing to say at first', [out(s), s.c.state.ro], [null, false]);
    B.ended[TORU] = true;
    set(s, 64); await saveNow(s);
    s.eq('not saved', [B.puts(EL)[0].status, kr(doc(EL)).progress, save(s).state, save(s).why], [401, 84, 'error', 'Not saved: your sign-in has ended']);
    s.eq('still on the page', kr(s.c.D.docs[EL]).progress, 64);
    s.eq('the dialog knows who you are', [dlg(s).title, dlg(s).fixed, dlg(s).name, dlg(s).email, dlg(s).laterLabel], ['Sign in to save your changes', true, 'Toru Hayashi', TORU, 'Not now']);
    s.click('key:ui.signLater'); s.eq('Not now closes it', dlg(s), null);
    s.eq('and the banner says what waits', [out(s).text, out(s).label], ['What you changed isn’t saved yet: your Hub sign-in has ended.', 'Sign in to save it']);
    set(s, 65); await saveNow(s); s.eq('it doesn’t come back by itself', dlg(s), null);
    s.click('key:ui.signin'); s.type('PIN', '222222', { within: 'Sign in to save your changes' }); s.click('key:ui.signGo'); await settle(s); await saveNow(s);
    s.eq('saved, in Toru’s name', [kr(doc(EL)).progress, B.saves[0].by, save(s).state, dlg(s), out(s)], [65, TORU, 'saved', null, null]);
    s.eq('and said', toasts(s).slice(-1)[0], 'Signed in. What you changed is saved.');
  });
  step('the rules on and nobody signed in: view only until someone is', async () => {
    const s = await boot({ broker: { rules: 'on' } });
    s.eq('view only, and why', [s.c.isRo(), out(s).text, out(s).label], [true, 'View only: this page isn’t signed in to the Hub.', 'Sign in to make changes']);
    s.eq('trying to change something asks for a sign-in', [s.c.mutate(() => {}), dlg(s) === null], [false, true]); s.render();
    s.ok(!!dlg(s), 'the dialog');
    s.eq('nothing was sent', B.puts().length, 0);
    s.type('Email', 'TORU@celadyne.com ', { within: 'Sign in to make changes' }); s.type('PIN', '222222', { within: 'Sign in to make changes' }); s.key('PIN', 'Enter', { within: 'Sign in to make changes' }); await settle(s);
    s.eq('in, and editable', [s.c.isRo(), (s.c.viewer() || {}).email], [false, TORU]);
    set(s, 66); await saveNow(s); s.eq('saved', kr(doc(EL)).progress, 66);
  });
  step('signed in on another tab meanwhile: this page goes on in that name', async () => {
    const s = await boot({ broker: { rules: 'on' } });
    s.ok(s.c.isRo(), 'view only');
    store.hub_session_v1 = JSON.stringify({ email: MAYA, orgRole: 'ic', issuedAt: Date.now(), expiresAt: Date.now() + 3600000, token: 'tok:' + MAYA });
    onFocus.forEach((f) => f()); await settle(s);
    s.eq('as Maya', [(s.c.viewer() || {}).email, s.c.isRo(), out(s)], [MAYA, false, null]);
  });
  step('a change the broker turns down is undone and said; the person’s other changes are saved', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'on' } });
    const no = [{ rule: 'end', obj: EL1, who: [CTO], paths: [['objectiveState', { k: 'objectiveId', v: EL1 }]] }];
    B.refuse = (id, a, b, me) => ((b.objectiveState || []).length > (a.objectiveState || []).length ? { refused: no, you: { orgRole: 'ic', leadDivisions: [] } } : null);
    set(s, 70); s.flush(1000);
    s.c.mutate((D) => { const d = D.docs[EL]; d.objectiveState = (d.objectiveState || []).concat([{ objectiveId: EL1, status: 'abandoned', endedDay: D.today }]); }, { allowRo: true, msg: 'Objective ended.' }); s.ok(toasts(s).indexOf('Objective ended.') >= 0, 'the page says so at first'); await saveNow(s);
    s.eq('refused once, then the rest saved', B.puts(EL).map((r) => r.status), [403, 200]);
    s.eq('the other change is in', kr(doc(EL)).progress, 70);
    s.eq('the objective is open again here', [(s.c.D.docs[EL].objectiveState || []).length, s.c.isClosed()], [0, '']);
    const n = s.vals.ui.notices[0];
    s.eq('said once', [s.vals.ui.notices.length, n.title, n.lines.map((l) => l.where + ' | ' + l.text)], [1, 'One of your changes wasn’t saved', ['Qualify the 10-cell short stack for durability testing | You ended it as abandoned. Only its owners, its division’s lead, the CTO and the CEO can end an objective, and the Hub has you as an engineer now. It’s open again here.']]);
    s.eq('and the page knows the role now', s.ns.F.person(TORU).orgRole, 'ic');
    s.eq('saved, not in error', save(s).state, 'saved');
    s.eq('and nothing left on the screen saying it was done', (s.c.state.toasts || []).filter((t) => t.kind === 'ok').map((t) => t.text), []);
  });
  step('two changes made apart in one save: only the one that breaks a rule goes back', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'on' } });
    const k = s.c.D.docs[EL].kpis.find((x) => x.hostType === 'keyResult' && x.target === 1.85), was = k.target;
    B.refuse = (id, a, b) => (b.kpis.find((x) => x.id === k.id).target !== was ? { refused: [{ rule: 'lock', obj: EL1, who: [CTO], paths: [['kpis', { k: 'id', v: k.id }, 'target']] }] } : null);
    s.c.mutate((D) => { D.docs[EL].kpis.find((x) => x.id === k.id).target = 1.7; }); s.flush(400); s.advance(2000); set(s, 71); await saveNow(s); await saveNow(s);
    s.eq('the target is back, the progress saved', [s.c.D.docs[EL].kpis.find((x) => x.id === k.id).target, kr(doc(EL)).progress, doc(EL).kpis.find((x) => x.id === k.id).target], [was, 71, was]);
    const n = s.vals.ui.notices[0];
    s.eq('in words', [n.lines[0].where, n.lines[0].text, n.foot], ['KR1, Demonstrate cell-to-cell uniformity across the 10-cell build', 'Your new target, 1.7 V, wasn’t saved. Only its owners, its division’s lead, the CTO and the CEO can revise a locked plan.', 'Your other change is saved.']);
  });
  step('two deletes, one turned down: its message goes with its Undo; the other’s stays, and brings it back (December 25, N-7)', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'on' } }), U = s.ns.UNDO, d = () => s.c.D.docs[EL], isu = d().issues.find((x) => x.objectiveId === EL1), k = d().kpis.find((x) => x.hostType === 'keyResult' && x.target === 1.85), texts = () => s.vals.ui.undos.map((x) => x.text.replace(/\u00a0/g, ' '));
    B.refuse = (id, a, b) => (!b.kpis.some((x) => x.id === k.id) ? { refused: [{ rule: 'lock', obj: EL1, who: [CTO], paths: [['kpis', { k: 'id', v: k.id }]] }] } : null);
    s.c.mutate((D) => { const x = D.docs[EL]; x.kpis = x.kpis.filter((y) => y.id !== k.id); x.kpiUpdates = x.kpiUpdates.filter((y) => y.kpiId !== k.id); }, U.gone('“' + k.name + '”', 'its readings')); s.flush(300);
    s.c.mutate((D) => { const x = D.docs[EL]; x.issues = x.issues.filter((y) => y.iid !== isu.iid); }, U.gone('I1', '')); s.render();
    s.eq('both said, with Undo', texts().length, 2);
    await saveNow(s); await saveNow(s);
    s.eq('the KPI is back, the issue gone', [d().kpis.some((x) => x.id === k.id), doc(EL).kpis.some((x) => x.id === k.id), doc(EL).issues.some((x) => x.iid === isu.iid)], [true, true, false]);
    s.eq('one message left, the one that stood', texts(), ['I1 deleted.']);
    s.undo(); await saveNow(s); s.eq('and its Undo works', doc(EL).issues.some((x) => x.iid === isu.iid), true);
  });
  step('asked again while the page stays open: drawn only when the answer is another one (December 27)', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'trial' } }), asks = () => B.log.filter((r) => r.path === '/who').length;
    const poll = async () => { s.c.net.who.at = Date.now() - 6 * 60000; intervals.filter((x) => x.on).forEach((x) => x.fn()); await settle(s); await settle(s); };
    let n = asks(), rev = s.c.state.rev;
    await poll();
    s.eq('the same answer: asked, and nothing drawn for it', [asks(), s.c.state.rev], [n + 1, rev]);
    B.rules = 'on'; await poll();
    s.eq('the rules turned on meanwhile: drawn', [asks(), s.c.net.who.rules, s.c.state.rev > rev], [n + 2, 'on', true]);
    rev = s.c.state.rev; await poll();
    s.eq('and once', s.c.state.rev, rev);
  });
  step('the broker can’t check now: the change stays, and goes in when it can', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { rules: 'on' } });
    let n = 0;
    B.refuse = () => (n++ < 1 ? { status: 503, detail: { reason: 'unchecked' } } : null);
    set(s, 72); await saveNow(s);
    s.eq('kept', [kr(s.c.D.docs[EL]).progress, kr(doc(EL)).progress, s.vals.ui.notices.length], [72, 84, 0]);
    intervals.filter((x) => x.on).forEach((x) => x.fn()); await settle(s); s.flush(60000); await settle(s); await saveNow(s);
    s.eq('in', kr(doc(EL)).progress, 72);
  });
  step('a broker from before: the page works as it did, with no banner, no history and no sign-in on its saves', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { old: true } });
    s.eq('nothing of it shows', [out(s), s.vals.act.head, s.c.net.who], [null, null, null]);
    set(s, 73); await saveNow(s);
    s.eq('and it saves', [kr(doc(EL)).progress, B.puts(EL)[0].hub, B.puts(EL)[0].status], [73, undefined, 200]);
    s.click('key:kr.menu'); s.ok(!s.has('Activity'), 'nor in an item’s menu');
  });
  step('the answer about who is here lost on the way: it is asked again, and saves carry the sign-in meanwhile', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { drop: 2 } });
    s.eq('no banner on a guess, no history yet', [out(s), s.vals.act.head, s.c.net.who.at], [null, null, 0]);
    set(s, 74); await saveNow(s); s.eq('in Toru’s name', B.saves[0].by, TORU);
    intervals.filter((x) => x.on).forEach((x) => x.fn()); await settle(s); await settle(s);
    s.eq('known at the next check', [s.c.net.who.history, s.vals.act.head && s.vals.act.head.text], [true, 'You changed it just now']);
  });
  step('the broker brought up to date, and its rules turned on, with this page open: what waits goes in with no PIN asked for', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { old: true } });
    s.eq('a broker from before', s.c.net.who, null);
    B.old = false; B.rules = 'on';
    set(s, 75); await saveNow(s); await settle(s); await saveNow(s);
    s.eq('refused once, then saved in his name', [B.puts(EL).map((r) => r.status), B.saves[0].by, kr(doc(EL)).progress, dlg(s)], [[401, 200], TORU, 75, null]);
  });
  step('and with nobody signed in: the PIN is asked for', async () => {
    const s = await boot({ broker: { old: true } });
    B.old = false; B.rules = 'on';
    set(s, 76); await saveNow(s); await settle(s);
    s.eq('asked', [dlg(s) && dlg(s).title, kr(doc(EL)).progress], ['Sign in to save your changes', 84]);
  });
  step('a broker that signs nobody in yet: the page asks nobody to', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { nosignin: true } });
    s.eq('nothing of it shows', [out(s), s.vals.act.head, s.c.net.who], [null, null, null]);
    set(s, 77); await saveNow(s); s.eq('and it saves', [kr(doc(EL)).progress, B.puts(EL)[0].hub], [77, undefined]);
  });
  step('more came in than a page of the history holds: the list starts over, with no gap in it', async () => {
    const s = await boot({ hub: TORU, role: 'lead', broker: { page: 3 }, before: () => { let d = doc(EL); for (let i = 0; i < 6; i++) { const b = clone(d); kr(b).progress = 20 + i; B.save(MAYA, 'exec', EL, d, b, null, Date.now() - (60 - i) * 60000); d = b; } B.keep(EL, d); } });
    s.click('key:act.open'); await settle(s); const vals = () => [].concat.apply([], s.vals.act.list.days.map((d) => [].concat.apply([], d.saves.map((v) => v.lines)))).map((l) => l.val);
    s.eq('a page of three', [vals(), s.vals.act.list.more], [['25%', '24%', '23%'], true]);
    let d = doc(EL); for (let i = 0; i < 5; i++) { const b = clone(d); kr(b).progress = 50 + i; B.save(MAYA, 'exec', EL, d, b, null, Date.now() - (10 - i) * 1000); d = b; } B.keep(EL, d);
    intervals.filter((x) => x.on).forEach((x) => x.fn()); await settle(s); await settle(s);
    s.eq('the newest three, and more below', [vals(), s.vals.act.list.more], [['54%', '53%', '52%'], true]);
    s.click('key:act.more'); await settle(s); s.eq('with none left out', vals(), ['54%', '53%', '52%', '51%', '50%', '25%']);
  });
  step('the history: who changed it last, the list a page at a time, one change put back', async () => {
    const s = await boot({ hub: TORU, role: 'lead', before: () => { let d = doc(EL); for (let i = 0; i < 40; i++) { const b = clone(d); kr(b).progress = 20 + i; B.save(i % 2 ? TORU : MAYA, 'exec', EL, d, b, null, Date.now() - (41 - i) * 3600000); d = b; } B.page = 15; B.keep(EL, d); } });
    s.eq('the line', s.vals.act.head.text, 'You changed it 2 hours ago');
    s.eq('asked once for it', B.log.filter((r) => r.path === '/activity/last').length, 1);
    s.render(); s.render(); await settle(s); s.eq('not again while nothing changes', B.log.filter((r) => r.path === '/activity/last').length, 1);
    s.click('key:act.open'); s.ok(s.vals.act.list.wait, 'reading'); await settle(s);
    const L = () => s.vals.act.list, all = () => [].concat.apply([], L().days.map((d) => [].concat.apply([], d.saves.map((v) => v.lines))));
    s.eq('a page of it', [all().length, L().more, L().hasFoot], [15, true, false]);
    s.eq('in words', all()[0].what + ' ' + all()[0].text + ' ' + all()[0].val, 'KR2 progress from 58% to 59%');
    s.click('key:act.more'); await settle(s); s.click('key:act.more'); await settle(s);
    s.eq('all of it', [all().length, L().more, /^Kept since .+, the day the broker began recording who saved what\.$/.test(L().foot)], [40, false, true]);
    s.click('Put back KR2', { nth: 1 }); s.eq('asked first', [all()[1].asking, all()[1].say], [true, 'It has changed again since: it’s 59% now. Progress goes back to 57%. It’s saved as your change.']);
    s.click('key:act.backGo'); await saveNow(s); await settle(s);
    s.eq('saved, and marked as put back', [kr(doc(EL)).progress, B.puts(EL).slice(-1)[0].body.back, B.saves[0].note], [57, 1, { back: 1 }]);
    s.eq('and on top of the list by itself', [all()[0].text, all()[0].val, all().length], ['put back: progress from 59% to', '57%', 41]);
    set(s, 58); await saveNow(s); s.eq('the next save is an ordinary one', 'back' in B.puts(EL).slice(-1)[0].body, false);
    await settle(s); s.eq('also there', [all()[0].text, all().length], ['progress from 57% to', 42]);
    B.ended[TORU] = true; s.c.closeAllSheets(); s.render(); s.click('key:act.open'); await settle(s);
    s.eq('a sign-in that ended', [L().err, L().errText, L().againLabel], [true, 'Your Hub sign-in has ended. Sign in to see this.', 'Sign in']);
    B.ended = {}; B.down = true; s.c.closeAllSheets(); s.render(); s.click('key:act.open'); await settle(s);
    s.eq('no broker', [L().err, L().errText, L().againLabel], [true, 'Couldn’t reach the broker. Check your connection and try again.', 'Try again']);
    B.down = false; s.click('key:act.again'); await settle(s); s.eq('and again', [L().err, all().length > 0], [false, true]);
  });
  step('one key result’s own history, asked for by itself; and who doesn’t see any', async () => {
    let s = await boot({ hub: TORU, role: 'lead', before: () => { const d = doc(EL), b = clone(d); kr(b).progress = 30; B.save(MAYA, 'exec', EL, d, b); const c = clone(b); c.keyResults.find((x) => x.id === 'KR-EL-2026Q4-01-3').statement = 'Hold it'; B.save(MAYA, 'exec', EL, b, c); } });
    s.c.setState({ menu: '' }); s.ns.ACT.open(s.c, EL1, { id: KR2, name: 'KR2', sub: 'x' }); s.render(); await settle(s);
    s.eq('asked by item', B.log.filter((r) => r.path === '/activity/of').slice(-1)[0].q, '?ref=' + EL1 + '&item=' + KR2);
    s.eq('told without its name on each line', [s.vals.act.list.title, s.vals.act.list.days[0].saves[0].lines.map((l) => [l.what, l.text, l.val])], ['Activity on KR2', [['', 'Progress from 84% to', '30%']]]);
    s = await boot({ hub: MAYA });
    s.eq('Maya owns nothing in this division', [s.vals.act.head, B.log.filter((r) => /^\/activity/.test(r.path)).length], [null, 0]);
  });
  step('a browser that keeps nothing, such as one inside Confluence: the sign-in holds for this page', async () => {
    const s = await boot({ keepsNothing: true, broker: { rules: 'on' } });
    s.click('key:ui.signin'); s.type('Email', TORU, { within: 'Sign in to make changes' }); s.type('PIN', '222222', { within: 'Sign in to make changes' }); s.click('key:ui.signGo'); await settle(s);
    s.eq('nothing was kept', store.hub_session_v1, undefined);
    set(s, 67); await saveNow(s); s.eq('and it saves', [kr(doc(EL)).progress, B.saves[0].by], [67, TORU]);
  });
}
if (APP === 'plan') {
  const P = () => doc('portfolio');
  step('Planning: every change and the rules, from the broker', async () => {
    const s = await boot({ hub: CTO, role: 'cto', before: () => { const d = P(), b = clone(d); b.milestones[0].plannedDate += 7; B.save('dana@celadyne.com', 'plan', 'portfolio', d, b); B.saves[0].would = null; const e = doc(EL), f = clone(e); kr(f).progress = 12; B.save('', 'exec', EL, e, f); B.saves[0].would = [{ rule: 'signin', obj: '', who: [] }]; } });
    s.ok(s.vals.sh.tabs.some((t) => t.label === 'Activity'), 'the tab');
    s.click('Activity'); await settle(s); const A = () => s.vals.act.all;
    s.eq('the list', A().days.map((d) => d.rows.map((r) => [r.name, r.where, r.app])), [[['Not signed in', 'Qualify the 10-cell short stack for durability testing', 'Execution'], ['Dana Whitcomb', 'The plan', 'Planning']]]);
    s.eq('how many would be refused', A().views[1].label + ' ' + A().views[1].n, 'Would be refused 2');
    s.click('~Would be refused'); await settle(s); s.eq('those', [A().days[0].rows.length, A().days[0].rows[0].rule, B.log.filter((r) => r.path === '/activity').slice(-1)[0].q], [1, 'The page wasn’t signed in to the Hub.', '?since=0&would=1']);
    s.click('Settings'); await settle(s); s.eq('Settings’ section', [s.vals.act.settings.head.slice(0, 14), s.vals.act.settings.count], ['On trial since', '12 saves checked. 2 would have been refused.']);
    s.click('key:act.rulesOpen'); s.click('key:act.rulesGo'); s.click('Turn them on'); await settle(s);
    s.eq('on', [B.rules, /^On since .+, turned on by Corey Staller$/.test(s.vals.act.rules.head), s.c.net.who.rules, toasts(s).slice(-1)[0]], ['on', true, 'on', 'The rules are on.']);
    s.click('key:act.rulesGo'); s.click('Back to the trial', { within: 'Go back to the trial?' }); await settle(s); s.eq('and back', [B.rules, s.vals.act.rules.trial], ['trial', true]);
    s.clean('activity');
  });
  step('a save the broker couldn’t check: in the list as that, and counted apart', async () => {
    const s = await boot({ hub: CTO, role: 'cto', broker: { unchecked: 1 }, before: () => { const e = doc(EL), f = clone(e), g = clone(e); kr(f).progress = 12; kr(g).progress = 13; B.save(TORU, 'exec', EL, e, f); B.save(TORU, 'exec', EL, f, g, { unchecked: 1 }); } });
    s.click('Activity'); await settle(s);
    s.eq('a row of its own, saying so', s.vals.act.all.days[0].rows.map((r) => [r.lines.length, r.hasRule && r.rule]), [[1, 'The broker couldn’t check this one, so it was saved.'], [1, false]]);
    s.click('Settings'); await settle(s); s.eq('counted', s.vals.act.settings.count, '12 saves checked. 2 would have been refused. 1 couldn’t be checked, and went in.');
  });
  step('for the CTO and the CEO only', async () => {
    const s = await boot({ hub: TORU, role: 'lead' });
    s.eq('no tab, nothing asked', [s.vals.sh.tabs.some((t) => t.label === 'Activity'), B.log.filter((r) => /^\/activity/.test(r.path)).length], [false, 0]);
    s.click('Settings'); await settle(s); s.eq('nor in Settings', s.vals.act.settings, null);
  });
  step('a broker with no volume: said in Settings, and no tab', async () => {
    const s = await boot({ hub: CTO, role: 'cto', broker: { history: false } });
    s.eq('no tab', s.vals.sh.tabs.some((t) => t.label === 'Activity'), false);
  });
  step('signed out: one banner, which signs in; then the plan can be changed', async () => {
    const s = await boot({});
    s.eq('said once: the plan is view only to anyone it doesn’t know', [out(s).text, s.vals.sh.lock], ['View only: this page isn’t signed in to the Hub.', null]);
    s.click('key:ui.signin'); s.type('Email', CTO, { within: 'Sign in to make changes' }); s.type('PIN', '111111', { within: 'Sign in to make changes' }); s.click('key:ui.signGo'); await settle(s);
    s.eq('the CTO', [s.c.canEditPlan(), s.vals.sh.tabs.some((t) => t.label === 'Activity')], [true, true]);
  });
}
if (APP === 'mine') {
  step('My Projects: signed out, it asks for a sign-in; signed in, each objective says who changed it last', async () => {
    const s = await boot({ before: () => { const d = doc(EL), b = clone(d); kr(b).progress = 31; B.save(MAYA, 'exec', EL, d, b, null, Date.now() - 7200000); } });
    s.ok(!!out(s), 'the banner');
    s.click('key:ui.signin'); s.type('Email', TORU, { within: 'Sign in to make changes' }); s.type('PIN', '222222', { within: 'Sign in to make changes' }); s.click('key:ui.signGo'); await settle(s); await settle(s);
    s.eq('Toru’s projects', (s.c.viewer() || {}).email, TORU);
    const rows = (s.vals.sh.rows || []).filter((r) => r.hist);
    s.eq('the line', rows.map((r) => [r.name, r.hist.text]), [['Qualify the 10-cell short stack for durability testing', 'Maya changed it 2 hours ago']]);
    s.eq('asked for them all at once', B.log.filter((r) => r.path === '/activity/last').length, 1);
  });
}
if (APP === 'orders') {
  step('Orders: an order says who changed it last, to those who see its history', async () => {
    const s = await boot({ hub: TORU, role: 'lead', before: () => { const d = doc('orders'), b = clone(d); b.orders['ord-1042'].customerPo = 'SW-9'; b.orders['ord-1042'].lines[0].unitPrice = 77; B.save(MAYA, 'sales', 'orders', d, b, null, Date.now() - 7200000); } });
    s.ns.ORDERS.open(s.c, 'ord-1042'); s.render(); await settle(s);
    s.eq('the line', s.vals.act.sheet && s.vals.act.sheet.text, 'Maya changed it 2 hours ago');
    s.click('key:act.open'); await settle(s);
    const lines = () => s.vals.act.list.days[0].saves[0].lines.map((l) => [l.what, l.text, l.val].filter(Boolean).join(' '));
    s.ok(lines().some((l) => /customer PO/.test(l)) && lines().some((l) => /\$77/.test(l)), 'its changes, a price to someone who sees money: ' + JSON.stringify(lines()));
    const m = await boot({ hub: 'nora@celadyne.com', users: SAMPLE.users.concat([{ email: 'nora@celadyne.com', name: 'Nora Lind', orgRole: 'ic', leadDivisions: [] }]), docs: (() => { const d = clone(SAMPLE.docs); d.portfolio.objectives.find((o) => o.id === EL1).owner = ['nora@celadyne.com']; return d; })(),
      before: () => { const d = doc('orders'), b = clone(d); b.orders['ord-1042'].lines[0].unitPrice = 77; B.save(MAYA, 'sales', 'orders', d, b); } });
    m.ns.ORDERS.open(m.c, 'ord-1042'); m.render(); await settle(m); m.click('key:act.open'); await settle(m);
    const t = JSON.stringify(m.vals.act.list.days);
    m.ok(!m.ns.ORDERS.seesMoney(m.c) && !/\$|93,000/.test(t) && /unit price changed/.test(t), 'someone who doesn’t see money: that it changed, not from or to what: ' + t.slice(0, 700));
  });
}
(async () => {
  for (const x of STEPS) {
    try { await x[1](); } catch (e) { new Sim(FILE).ok(false, 'step "' + x[0] + '": ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e)); }
  }
  done();
})();

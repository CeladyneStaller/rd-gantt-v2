/* Live-build scenarios for the Execution / Sales shell (apps/exec/*, LIVE.md).
     node test/sc_exec_live.js                              builds both live boards into out/live, runs both
     node test/sc_exec_live.js out/live/Main.dc.html        one board you built yourself:
     node test/sc_exec_live.js out/live/Sales-A.dc.html       python3 build.py exec sales --flag=live --out=out/live
   Nothing here touches the network: before any board code runs, `fetch` (on the global and on the board's
   window) is replaced by an in-memory broker that speaks today's contract (GET/PUT /state/<id> with etags and
   If-Match, GET /state/<id>/version, GET /roster, GET|PATCH /prefs/<email>, GET /analysis) and refuses any
   other address. Its documents are the shared sample (data/sample.js plus every seed, evaluated here with a
   separate engine copy), so the module UIs the scenarios click behave as in the sample harness.
   The board boots through componentDidMount (NET.boot); `settle()` lets the broker's promises resolve, and
   dc.js's fake timers (s.advance / s.flush) run NET's save debounce, its load retries and the toasts. */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
/* the Python that runs the build: RD_PYTHON (sweep.py and build.py --check set it), else `python` on Windows (python.org
   installs no python3 there) and `python3` elsewhere */
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const ROOT = path.join(__dirname, '..');

/* no board given (test/run_all.js runs it this way): build both live boards, then run this file on each */
if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try {
    execFileSync(PY, ['build.py', 'exec', 'sales', '--flag=live', '--out=out/live'], { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    console.log('FAIL live build: ' + String((e.stdout || '') + (e.stderr || '') || e.message).trim().split('\n').slice(-3).join(' | '));
    fail++;
  }
  if (!fail) {
    ['Main.dc.html', 'Sales-A.dc.html'].forEach((b) => {
      const r = spawnSync(process.execPath, [__filename, path.join('out', 'live', b)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
      const lines = String((r.stdout || '') + (r.stderr || '')).trim().split('\n');
      const m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
      lines.slice(0, -1).forEach((l) => console.log(l));
      if (m) { pass += Number(m[1]); fail += Number(m[2]); console.log('ok   ' + b + ': ' + m[0]); } else { fail++; console.log('FAIL ' + b + ': no result (exit ' + r.status + ')'); }
    });
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;   // a CommonJS module may return at the top level: the single-board scenarios below are not run here
}

const { Sim, load, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/live/Main.dc.html';
const BROKER = 'https://web-production-b17a2.up.railway.app';
const TOKEN = 'tok-live-1';

/* ------------------------------------------------------------------ the in-memory broker */
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
function reply(status, data) {
  return { status: status, ok: status >= 200 && status < 300, json: () => (data === undefined ? Promise.reject(new SyntaxError('no body')) : Promise.resolve(clone(data))) };
}
const B = {
  token: TOKEN, seq: 0, state: {}, users: [], prefs: {}, analysis: { schema: 2, runs: [] }, log: [], answers: [], rules: [], foreign: [],
  reset(docs, users) {
    this.seq = 0; this.state = {}; this.prefs = {}; this.log = []; this.answers = []; this.rules = []; this.token = TOKEN;
    this.users = clone(users || []);
    Object.keys(docs).forEach((id) => this.put(id, docs[id]));
  },
  /* another editor (or the test) saves a document: new version, new etag */
  put(id, doc) {
    const cur = this.state[id];
    const version = (cur ? cur.version : 0) + 1;
    this.state[id] = { doc: clone(doc), version: version, etag: 'E' + (++this.seq) };
    return this.state[id];
  },
  doc(id) { return this.state[id] ? clone(this.state[id].doc) : null; },
  puts(id) { return this.log.filter((x) => x.method === 'PUT' && (!id || x.id === id)); },
  gets(id) { return this.log.filter((x) => x.method === 'GET' && x.id === id); },
  /* a one-off answer for the next matching call: { method, path, status | offline, before() } */
  once(rule) { this.rules.push(Object.assign({ once: true }, rule)); },
  handle(url, opts) {
    opts = opts || {};
    let u;
    try { u = new URL(String(url)); } catch (e) { this.foreign.push(String(url)); return Promise.reject(new TypeError('bad url')); }
    if (u.origin !== BROKER) { this.foreign.push(String(url)); return Promise.reject(new TypeError('refused: not the broker')); }
    const method = String(opts.method || 'GET').toUpperCase();
    const h = opts.headers || {};
    const p = decodeURIComponent(u.pathname);
    if (p === '/who') return Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({ detail: 'Not Found' }) });   // a broker from before December 22: the one that knows who is saving is test/sc_who_live.js’s
    let body;
    try { body = opts.body ? JSON.parse(opts.body) : undefined; } catch (e) { body = undefined; }
    const m = /^\/state\/([^/]+)(\/version)?$/.exec(p);
    const entry = { method: method, path: p, id: m ? m[1] : '', version: !!(m && m[2]), ifMatch: h['If-Match'], auth: h.Authorization, body: body, n: this.log.length, keepalive: !!opts.keepalive };
    this.log.push(entry);
    for (let i = 0; i < this.rules.length; i++) {
      const r = this.rules[i];
      if (r.method !== method || r.path !== p) continue;
      if (r.once) this.rules.splice(i, 1);
      if (r.before) r.before();
      if (r.offline) return Promise.reject(new TypeError('Failed to fetch'));
      if (r.status) return Promise.resolve(reply(r.status, r.body || { error: 'injected ' + r.status }));
      break;
    }
    if (h.Authorization !== 'Bearer ' + this.token) return Promise.resolve(reply(401, { error: 'unauthorized' }));
    if (m) {
      const id = m[1];
      const cur = this.state[id];
      if (method === 'GET' && m[2]) return Promise.resolve(cur ? reply(200, { version: cur.version, etag: cur.etag }) : reply(404, { error: 'not found' }));
      if (method === 'GET') return Promise.resolve(cur ? reply(200, { doc: cur.doc, etag: cur.etag, version: cur.version }) : reply(404, { error: 'not found' }));
      if (method === 'PUT') {
        const want = cur ? cur.etag : '0';
        if (String(h['If-Match']) !== want) return Promise.resolve(reply(412, { error: 'precondition failed' }));
        const nv = this.put(id, body && body.doc);
        return Promise.resolve(reply(200, { etag: nv.etag, version: nv.version }));
      }
    }
    if (p === '/roster' && method === 'GET') return Promise.resolve(reply(200, { users: this.users }));
    if (p === '/analysis' && method === 'GET') return Promise.resolve(reply(200, this.analysis));
    const pm = /^\/prefs\/(.+)$/.exec(p);
    if (pm && method === 'GET') return Promise.resolve(reply(200, { prefs: this.prefs[pm[1]] || { kbDone: {} } }));
    if (pm && method === 'PATCH') {
      const cur = this.prefs[pm[1]] || { kbDone: {} };
      Object.keys((body && body.kbDone) || {}).forEach((k) => { if (body.kbDone[k] == null) delete cur.kbDone[k]; else cur.kbDone[k] = body.kbDone[k]; });
      this.prefs[pm[1]] = cur;
      return Promise.resolve(reply(200, { prefs: cur }));
    }
    return Promise.resolve(reply(404, { error: 'no route' }));
  }
};
/* no real request can leave this process */
const fakeFetch = (url, opts) => { const n = B.log.length, p = B.handle(url, opts), e = B.log[n]; return p.then((r) => { if (e) B.answers.push({ method: e.method, id: e.id, status: r.status }); return r; }); };
global.fetch = fakeFetch;

/* ------------------------------------------------------------------ the sample, as broker documents */
function sampleDocs() {
  const RD = require(require('./engine_path'));
  const seeds = execFileSync(PY, ['-B', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import build; print("\\n".join(build.all_seed_files()))', ROOT]).toString().trim().split('\n').filter(Boolean);
  const srcs = [fs.readFileSync(path.join(ROOT, 'data', 'sample.js'), 'utf8')];
  const names = [];
  seeds.forEach((rel) => {
    const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    srcs.push(s);
    let mm;
    const re = /^function\s+(seed_\w+)\s*\(/gm;
    while ((mm = re.exec(s))) names.push(mm[1]);
  });
  const S = new Function('RD', srcs.join('\n') + '\nvar S = calmSample();\n' + names.map((n) => n + '(S);').join('\n') + '\nreturn S;')(RD);
  const docs = { portfolio: S.portfolio };
  Object.keys(S.docs || {}).forEach((k) => { docs[k] = S.docs[k]; });
  Object.keys(S.spec || {}).forEach((k) => { docs[k] = S.spec[k]; });
  if (S.orders) docs.orders = S.orders;   // the shared Orders document (November 9)
  return { docs: docs, users: S.roster.users, RD: RD };
}
const SAMPLE = sampleDocs();
const RD = SAMPLE.RD;

/* ------------------------------------------------------------------ the page around the board */
let W = null;          // the board's window (dc.js makes a new one per board file)
const listeners = {};
const intervals = [];
const navigated = [];
function makeStore(init) {
  const m = Object.assign({}, init || {});
  return { getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m };
}
function prepWindow() {
  load(FILE);                       // parses and evaluates the board once (dc.js installs its globals here)
  W = global.window;
  W.fetch = fakeFetch;
  W.addEventListener = (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); };
  W.removeEventListener = (t, fn) => { listeners[t] = (listeners[t] || []).filter((f) => f !== fn); };
  W.history = { state: null, replaceState(st, t, url) { const u = new URL(url, W.location.href); W.location.href = u.href; W.location.search = u.search; } };
  global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  global.setInterval = (fn, ms) => { intervals.push({ fn: fn, ms: ms, on: true }); return intervals.length; };
  global.clearInterval = (id) => { if (intervals[id - 1]) intervals[id - 1].on = false; };
  global.fetch = fakeFetch;
  /* dc.js's fake clock has no clearTimeout (a no-op), so NET's 2.5 s save cap would re-send a save that a
     browser cancels; ids and cancelling are layered on top of dc.js's timers here */
  const dcSetTimeout = global.setTimeout;
  let tid = 0;
  const cancelled = new Set();
  global.setTimeout = (fn, ms) => { const id = ++tid; dcSetTimeout(() => { if (cancelled.has(id)) { cancelled.delete(id); return; } fn(); }, ms); return id; };
  global.clearTimeout = (id) => { if (id) cancelled.add(id); };
}
prepWindow();
const LIVE_SIM = new Sim(FILE);
const APPNAME = LIVE_SIM.c.APP;
const SALES = APPNAME === 'sales';

/* a fresh page: storage, address and broker as given; the board is constructed and NOT yet mounted */
function page(o) {
  o = o || {};
  const href = 'https://celadynestaller.github.io/CeladyneHQ/' + (SALES ? 'sales_app.html' : 'execution_app.html') + (o.search || '');
  const u = new URL(href);
  W.location = { href: u.href, search: u.search, assign(url) { navigated.push(String(url)); } };
  const ls = Object.assign({}, o.token === null ? {} : { rd_broker_token: o.token || TOKEN }, o.storage || {});
  if (o.hub) ls.hub_session_v1 = JSON.stringify({ email: o.hub, role: 'user', orgRole: o.role || 'cto', issuedAt: Date.now() - 1000, expiresAt: Date.now() + 8 * 3600000 });
  W.localStorage = makeStore(ls);
  W.sessionStorage = makeStore(o.session || {});
  if (!o.keepBroker) B.reset(o.docs || SAMPLE.docs, o.users || SAMPLE.users);
  intervals.length = 0;
  navigated.length = 0;
  return new Sim(FILE);
}
async function settle(s, n) {
  for (let i = 0; i < (n || 20); i++) await new Promise((r) => setImmediate(r));
  if (s) s.render();
  return s;
}
async function boot(o) {
  const s = page(o);
  s.c.componentDidMount();
  await settle(s);
  return s;
}
/* run NET's debounced save (and anything else due), then let the broker answer */
async function saveNow(s) { s.flush(3000); await settle(s); s.flush(0); await settle(s); return s; }

const toasts = (s) => (s.c.state.toasts || []).map((t) => t.text);
const hasToast = (s, t) => s.ok(toasts(s).indexOf(t) >= 0, 'toast: ' + t + ' (got ' + JSON.stringify(toasts(s)) + ')');
/* a first load's "Loaded X." (December 17): said for screen readers as the loading card leaves, not a toast */
const hasSaid = (s, t) => s.eq('said, not a toast: ' + t, [s.c.state.said, toasts(s).indexOf(t) >= 0, s.vals.ui.said], [t, false, t]);
const banner = (s) => (s.vals.sh.banner ? s.vals.sh.banner.text : '');
const detail = (s) => (s.vals.sh.banner ? s.vals.sh.banner.detail : '');
const settings = (s) => { s.click('Settings'); return s; };
const closeSheets = (s) => { s.c.closeAllSheets(); s.render(); return s; };
const day = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const sel = (s) => [s.c.ctx.divId, s.c.ctx.objId];
const PICKER = 'key:exec.side.division';   // the division picker (its title went with help, December 8)
const pickDivision = (s, name) => { s.click(PICKER); s.click('~' + name, { within: 'Divisions' }); return s; };
const quarterOf = (id) => ((SAMPLE.docs.portfolio.objectives || []).find((o) => o.id === id) || {}).quarter || '';
/* the quarter the left panel opens on when nothing asks for one (shellAutoQuarter): the current quarter when
   the division's list (narrowed to an owner, if any) has objectives in it, else every quarter */
function autoQuarter(s, divId, owner) {
  const now = s.ns.F.qOfDay(s.c.D.today);
  const key = String(owner || '').trim().toLowerCase();
  return s.c.D.portfolio.objectives.some((o) => o.divisionId === divId && o.quarter === now && (!key || RD.ownersOf(o).some((v) => String(v).trim().toLowerCase() === key))) ? now : '';
}
/* the sample with its quarters moved so that its Q4 2026 is the quarter the clock is in now (the page's today is
   the real date), so these scenarios mean the same on any day; `move` puts a division's objectives elsewhere */
const NOWQ = (() => { const d = new Date(); return d.getFullYear() + 'Q' + (Math.floor(d.getMonth() / 3) + 1); })();
function shiftQ(q, n) { const m = /^(\d{4})Q([1-4])$/.exec(q); const k = Number(m[1]) * 4 + Number(m[2]) - 1 + n; return Math.floor(k / 4) + 'Q' + (k % 4 + 1); }
function docsNow(move) {
  const docs = clone(SAMPLE.docs);
  const map = { '2026Q3': shiftQ(NOWQ, -1), '2026Q4': NOWQ, '2027Q1': shiftQ(NOWQ, 1) };
  docs.portfolio.objectives.forEach((o) => { if (map[o.quarter]) o.quarter = map[o.quarter]; if (move && move[o.divisionId]) o.quarter = move[o.divisionId]; });
  return docs;
}
const NEXT_OBJ = SALES ? 'OBJ-BD-2027Q1-01' : 'OBJ-FC-2027Q1-01';   // the sample's Q1 2027: next quarter in docsNow()
const ED = { within: 'Editor' };
const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const POST = (name) => new RegExp('post a reading for ' + rx(name) + '$', 'i');

/* the two apps' sample facts */
const K_ = SALES ? {
  key: 'BIZ-DIV-BD', other: 'BIZ-DIV-PT', first: 'DIV-BD', firstName: 'Business Development', second: 'DIV-PT', secondName: 'Partnerships',
  objA: 'OBJ-BD-2026Q4-01', objADiv: 'DIV-BD', objB: 'OBJ-BD-2027Q1-01', objBDiv: 'DIV-BD', wrongDiv: 'DIV-EL', wrongObj: 'OBJ-EL-2026Q4-01',
  owner: 'SAM@celadyne.com ', ownerDiv: 'DIV-BD', ownerObjs: ['OBJ-BD-2026Q4-01', 'OBJ-BD-2027Q1-01'], word: 'business',
  kpiName: 'Qualified pipeline value', kpiValue: '4', kpiId: 'KPI-BD-2026Q4-01-2-1'
} : {
  key: 'EXEC-DIV-EL', other: 'EXEC-DIV-FC', first: 'DIV-FC', firstName: 'Fuel Cell', second: 'DIV-EL', secondName: 'Electrolyzer',
  objA: 'OBJ-EL-2026Q4-01', objADiv: 'DIV-EL', objB: 'OBJ-FC-2026Q4-02', objBDiv: 'DIV-FC', wrongDiv: 'DIV-BD', wrongObj: 'OBJ-BD-2026Q4-01',
  owner: 'MAYA@celadyne.com ', ownerDiv: 'DIV-FC', ownerObjs: ['OBJ-FC-2026Q4-02', 'OBJ-FC-2026Q4-03'], word: 'R&D',
  kpiName: 'H₂ in O₂', kpiValue: '1.25', kpiId: 'KPI-EL-2026Q4-01-3-1'
};
const OWN_DOCS = SALES ? ['BIZ-DIV-BD', 'BIZ-DIV-PT'] : ['EXEC-DIV-FC', 'EXEC-DIV-EL'];
/* the other app's documents: loaded read-only since October 19, so a pulled KPI can reach any objective */
const OTHER_DOCS = SALES ? ['EXEC-DIV-FC', 'EXEC-DIV-EL'] : ['BIZ-DIV-BD', 'BIZ-DIV-PT'];
/* Sales opens on All divisions (decided October 16) and remembers no division: rd_division is Execution's
   (and Product spec's), so Sales neither reads nor writes it */
const LOADED_FIRST = SALES ? 'Loaded all business divisions.' : 'Loaded ' + K_.firstName + '.';
const remembered = () => W.localStorage.getItem('rd_division');
const REMEMBER = (id) => (SALES ? null : id);

/* async steps, reported like dc.js's s.step */
const STEPS = [];
function step(label, fn) { STEPS.push([label, fn]); }

/* ------------------------------------------------------------------------ 1. construction and the plan */
step('constructed with no data: nothing picked, no hand-off taken, "Loading…"', async () => {
  const s = page({ session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB }) } });
  s.eq('state before the load', [s.c.state.sh_load, s.c.state.divId, s.c.state.objId, s.c.ctx.loaded], ['loading', '', '', false]);
  s.ok(!!W.sessionStorage.getItem('celadyne-calm-open'), 'the hand-off waits for the load');
  s.expect('Loading…');
  s.ok(s.has('Loading…', { within: 'Objectives' }), 'sidebar says Loading…');
  s.ok(!s.has('Save', { tag: 'button' }) && !s.has(PICKER), 'no Save, no picker');
  s.clean('before the first load');
  s.eq('no request before componentDidMount', B.log.length, 0);
});

step('plan: what each app loads and may write', async () => {
  const s = await boot({});
  const got = B.log.filter((x) => x.method === 'GET' && x.id && !x.version).map((x) => x.id);
  const want = ['portfolio'].concat(OWN_DOCS, OTHER_DOCS, ['SPEC-DIV-FC', 'SPEC-DIV-EL'], ['orders']);
  s.eq('roster first', B.log[0].path, '/roster');
  s.eq('documents loaded', got, want);
  const plan = s.c.net.plan;
  s.eq('roster, prefs, autoPass', [plan.roster, plan.prefs, plan.autoPass], [true, true, true]);
  s.eq('docs(P)', plan.docs(s.c.D.portfolio), want.slice(1));
  const ids = ['portfolio', 'EXEC-DIV-EL', 'EXEC-DIV-FC', 'BIZ-DIV-BD', 'BIZ-DIV-PT', 'SPEC-DIV-EL', 'SPEC-DIV-FC'];
  s.eq('writable', ids.map((id) => plan.writable(id)), SALES ? [true, false, false, true, true, false, false] : [true, true, true, false, false, false, false]);
  s.eq('quiet: the other app\'s documents', ids.map((id) => !!(plan.quiet && plan.quiet(id))), SALES ? [false, true, true, false, false, false, false] : [false, false, false, true, true, false, false]);
  s.eq('registered read-only', OTHER_DOCS.map((id) => s.c.net.reg[id] && s.c.net.reg[id].writable), [false, false]);
  s.eq('the shared Orders document: written by both apps, never quiet', [plan.writable('orders'), !!(plan.quiet && plan.quiet('orders')), s.c.net.reg.orders && s.c.net.reg.orders.writable], [true, false, true]);
  s.eq('nothing written on load', B.puts().length, 0);
  const info = s.ns.NET.info(s.c);
  s.eq('NET.info', [info.loaded, info.offline, info.pending, info.hasToken, info.docs.slice().sort()], [true, false, 0, true, want.slice().sort()]);
  s.eq('every request went to the broker with the token', [B.foreign.length, B.log.every((x) => x.auth === 'Bearer ' + TOKEN)], [0, true]);
  s.eq('first division, first objective', s.c.ctx.divId, K_.first);
  s.ok(!!s.c.ctx.objId || !s.c.ctx.allObjs.length, 'an objective is selected when there is one');
  s.eq('Sales: All divisions', [s.c.state.divAll, s.c.ctx.all], [SALES, SALES]);
  s.eq('remembered', remembered(), REMEMBER(K_.first));
  hasSaid(s, LOADED_FIRST);
  s.eq('no banner', banner(s), '');
  s.eq('loaded state', [s.c.state.sh_load, s.c.ctx.loaded], ['ok', true]);
  s.clean('loaded');
});

step('signed in through the Hub: roster names, prefs pulled', async () => {
  const s = await boot({ hub: 'corey@celadyne.com', role: 'cto' });
  s.ok(B.log.some((x) => x.method === 'GET' && x.path === '/prefs/corey@celadyne.com'), 'GET /prefs/<email>');
  s.eq('me', s.vals.sh.me.name, 'Corey');
  s.clean('signed in');
});

/* ------------------------------------------------------------------------ 2. load states */
step('no token: says so; saving one in Settings loads', async () => {
  const s = await boot({ token: null });
  s.eq('no request without a token', B.log.length, 0);
  s.eq('state', s.c.state.sh_load, 'notoken');
  s.eq('banner', banner(s), 'No broker token in this browser yet. Open this app from the Hub, or add the token in Settings.');
  s.expect('Not loaded. No broker token in this browser yet. Open this app from the Hub, or add the token in Settings.');
  s.ok(s.has('Not loaded.', { within: 'Objectives' }), 'sidebar says Not loaded.');
  s.clean('no token');
  s.click('Open settings');
  s.expect('No token saved. Nothing loads or saves until you add one.');
  s.expect('Not loaded');
  s.type('Broker token', '  ' + TOKEN + '  ');
  s.click('Save token');
  hasToast(s, 'Token saved.');
  await settle(s);
  s.eq('kept in this browser, trimmed', W.localStorage.getItem('rd_broker_token'), TOKEN);
  s.eq('loaded', [s.c.net.loaded, s.c.state.sh_load, banner(s)], [true, 'ok', '']);
  hasSaid(s, LOADED_FIRST);
  s.eq('the field is empty again', s.vals.sh.settings.tokenDraft, '');
  s.ok(!s.text.includes(TOKEN), 'the token is never on screen');
  s.expect('A token is saved in this browser.');
  s.expect('Connected');
  s.clean('after saving the token');
});

step('a refused token, a missing portfolio, a server error', async () => {
  let s = await boot({ token: 'not-the-token' });
  s.eq('401', [s.c.state.sh_load, banner(s), s.vals.sh.banner.cls], ['badtoken', 'The broker didn’t accept the token (401). Check it in Settings.', 'banner t-bad']);
  s.expect('Not loaded. The broker didn’t accept the token; check it in Settings.');
  s.click('Open settings');
  s.eq('settings from the empty state', s.c.sheet().kind, 'shell.settings');
  s.clean('401');

  const noP = Object.assign({}, SAMPLE.docs);
  delete noP.portfolio;
  s = await boot({ docs: noP });
  s.eq('no portfolio', [s.c.state.sh_load, banner(s)], ['noportfolio', 'No portfolio doc on the broker yet — create it from the Planning app first.']);
  s.expect('Not loaded. There is no portfolio on the broker yet; create it from the Planning app first.');
  s.ok(s.has('Open Planning'), 'Open Planning');
  B.put('portfolio', SAMPLE.docs.portfolio);
  s.click('Try again');
  await settle(s);
  s.eq('loaded after Try again', [s.c.state.sh_load, banner(s)], ['ok', '']);
  hasSaid(s, LOADED_FIRST);

  s = page({});
  B.once({ method: 'GET', path: '/state/portfolio', status: 500 });
  s.c.componentDidMount();
  await settle(s);
  s.eq('500', [s.c.state.sh_load, banner(s)], ['fail', 'Load failed (500). Check the token in Settings.']);
  s.expect('Not loaded. The last load failed; check the token in Settings.');
  s.click('Dismiss message');
  s.eq('dismissed', s.c.state.sh_banner, null);
  s.click('Try again');
  await settle(s);
  s.eq('loaded', s.c.state.sh_load, 'ok');
  s.clean('after a failed load');
});

step('no division of this app\'s kind yet', async () => {
  const docs = Object.assign({}, SAMPLE.docs);
  const P = clone(docs.portfolio);
  P.divisions = P.divisions.filter((d) => (SALES ? RD.divisionKind(d) !== 'biz' : RD.divisionKind(d) === 'biz'));
  docs.portfolio = P;
  const s = await boot({ docs: docs });
  s.eq('loaded, nothing to show', [s.c.net.loaded, s.c.state.sh_load, s.c.ctx.divId], [true, 'ok', '']);
  s.eq('banner', banner(s), SALES ? 'No business (kind=biz) divisions yet — add one in the Planning app.' : 'No R&D (kind=rd) divisions yet — add one in the Planning app.');
  s.expect(SALES ? 'No business divisions yet. Add one in the Planning app.' : 'No R&D divisions yet. Add one in the Planning app.');
  s.ok(!toasts(s).some((t) => /^Loaded /.test(t)), 'no Loaded toast');
  s.eq('own documents not asked for', B.log.filter((x) => OWN_DOCS.indexOf(x.id) >= 0).length, 0);
  s.clean('no divisions');
});

step('the broker unreachable: says so and keeps trying', async () => {
  const s = page({});
  B.once({ method: 'GET', path: '/state/portfolio', offline: true });
  s.c.componentDidMount();
  await settle(s);
  s.eq('offline', [s.c.state.sh_load, banner(s), s.vals.sh.banner.cls], ['offline', 'Couldn’t reach the broker. Check your connection; this page keeps trying.', 'banner t-warn']);
  s.expect('Not loaded. Couldn’t reach the broker; this page keeps trying.');
  s.ok(!s.vals.sh.offline, 'no second offline banner while nothing is loaded');
  s.clean('offline load');
  /* NET tries again by itself (5 s, then longer); the shell only shows the states */
  const n = B.gets('portfolio').length;
  s.advance(4000);
  await settle(s);
  s.eq('not yet', B.gets('portfolio').length, n);
  s.advance(2000);
  await settle(s);
  s.eq('tried again', B.gets('portfolio').length, n + 1);
  s.eq('loaded', [s.c.net.loaded, s.c.state.sh_load, banner(s)], [true, 'ok', '']);
  /* the loading card had shown the failure: it leaves as the page is drawn, and the words come with it (December 27) */
  s.eq('the card is leaving', s.vals.ui.load.cls, 'cl is-leaving');
  hasSaid(s, LOADED_FIRST);
});

/* ------------------------------------------------------------------------ 3. page parameters (first load) */
step('?objective= opens in its own division, over ?division=', async () => {
  const s = await boot({ search: '?division=' + K_.second + '&objective=' + K_.objA });
  s.eq('selection', sel(s), [K_.objADiv, K_.objA]);
  s.eq('a link naming a division lists one division (Sales too)', s.c.state.divAll, false);
  s.eq('remembered', remembered(), REMEMBER(K_.objADiv));
  s.eq('a plain link has no message', banner(s), '');
  s.eq('filters: the objective\'s own quarter, chosen by the page', [s.c.state.fQuarter, s.c.state.sh_qAuto, s.c.state.fProduct, s.c.state.fOwner], [quarterOf(K_.objA), true, '', '']);
  s.clean('objective link');
});

step('filters that would hide the objective are dropped, and said so', async () => {
  const s = await boot({ search: '?quarter=2026Q3&objective=' + K_.objB });
  s.eq('objective opened', sel(s), [K_.objBDiv, K_.objB]);
  s.eq('quarter dropped', s.c.state.fQuarter, '');
  s.eq('banner', banner(s), 'Opened the link.');
  s.ok(/dropped because they would hide|No objectives here are in Q3 2026/.test(detail(s)), 'explained: ' + detail(s));
});

step('?quarter=active is the current quarter', async () => {
  const s = await boot({ search: '?division=' + K_.first + '&quarter=active' });
  const q = s.ns.F.qOfDay(s.c.D.today);
  const has = s.c.D.portfolio.objectives.some((o) => o.divisionId === K_.first && o.quarter === q);
  s.eq('quarter', s.c.state.fQuarter, has ? q : '');
  if (!has) s.ok(/No objectives here are in/.test(detail(s)), 'explained');
});

step('unknown objective, wrong-kind division, unknown division', async () => {
  let s = await boot({ search: '?objective=OBJ-NOPE-1', storage: { rd_division: K_.second } });
  s.eq('remembered division (Sales: All divisions)', [s.c.ctx.divId, s.c.state.divAll], SALES ? [K_.first, true] : [K_.second, false]);
  s.ok(/There is no objective OBJ-NOPE-1, so the link opened without one\./.test(detail(s)), 'explained');
  s = await boot({ search: '?objective=' + K_.wrongObj + '&division=' + K_.objADiv });
  s.eq('division from ?division=', s.c.ctx.divId, K_.objADiv);
  s.ok(new RegExp(K_.wrongObj + ' belongs to .*, which isn\'t a ' + rx(K_.word) + ' division for this app\\.').test(detail(s)), 'foreign objective explained: ' + detail(s));
  s = await boot({ search: '?division=' + K_.wrongDiv, storage: { rd_division: K_.second } });
  s.eq('wrong kind: the first division (not the remembered one, like today; Sales: All divisions)', [s.c.ctx.divId, s.c.state.divAll], [K_.first, SALES]);
  hasToast(s, 'That division isn\'t a ' + K_.word + ' division for this app.');
  s = await boot({ search: '?division=DIV-ZZ' });
  s.eq('unknown: the first division (Sales: All divisions)', [s.c.ctx.divId, s.c.state.divAll], [K_.first, SALES]);
  s.ok(/There is no division DIV-ZZ\./.test(detail(s)), 'explained');
  s.clean('odd links');
});

step('?owner= and ?product=', async () => {
  let s = await boot({ search: '?division=' + K_.ownerDiv + '&owner=' + encodeURIComponent(K_.owner) });
  s.eq('owner filter, case-insensitive', s.c.state.fOwner, K_.owner.trim().toLowerCase());
  const oq = autoQuarter(s, K_.ownerDiv, K_.owner);
  s.eq('their objectives only, in the quarter the page opens on', s.c.ctx.objs.map((o) => o.id), K_.ownerObjs.filter((id) => !oq || quarterOf(id) === oq));
  s.ok(/Only objectives owned by /.test(detail(s)), 'said so');
  s.click('key:exec.side.ownerClear');
  s.eq('cleared', s.c.state.fOwner, '');
  if (!SALES) {
    s = await boot({ search: '?division=DIV-FC&product=PRD-FC-1' });
    s.eq('product filter', s.c.state.fProduct, 'PRD-FC-1');
  }
});

step('?readonly (NET) and ?token= (NET) with a link', async () => {
  let s = await boot({ search: '?readonly&objective=' + K_.objA });
  s.eq('read-only, at the objective', [s.c.state.ro, s.c.ctx.objId], [true, K_.objA]);
  s.ok(s.has('Read-only'), 'pill');
  s.vals.sh.head.openEnd();
  s.render();
  hasToast(s, 'Read-only view — editing is disabled.');
  settings(s);
  const cb = s.find('Preview the read-only view', { tag: 'input' });
  s.eq('the preview is locked on, as today\'s ?readonly is fixed', [cb.attrs.checked, cb.attrs.disabled], [true, true]);
  s.expect('This page was opened with ?readonly, so it stays read-only. Open it without ?readonly to edit.');
  s.check('Preview the read-only view', false);
  s.eq('still read-only', s.c.state.ro, true);
  closeSheets(s);
  await saveNow(s);
  s.eq('nothing written in read-only', B.puts().length, 0);
  s = await boot({ token: null, search: '?token=' + TOKEN + '&objective=' + K_.objA });
  s.eq('token taken', W.localStorage.getItem('rd_broker_token'), TOKEN);
  s.ok(W.location.href.indexOf('token') < 0, 'removed from the address bar: ' + W.location.href);
  s.eq('loaded at the objective', [s.c.net.loaded, s.c.ctx.objId], [true, K_.objA]);
});

step('the parameters wait for the first load that succeeds', async () => {
  const s = await boot({ token: null, search: '?objective=' + K_.objB });
  s.eq('nothing yet', s.c.state.sh_load, 'notoken');
  settings(s);
  s.type('Broker token', TOKEN);
  s.click('Save token');
  await settle(s);
  s.eq('the link applied on the first good load', sel(s), [K_.objBDiv, K_.objB]);
  s.eq('remembered', remembered(), REMEMBER(K_.objBDiv));
});

/* ------------------------------------------------------------------------ 4. without parameters */
step('the hand-off from another app, else the remembered division', async () => {
  let s = await boot({ session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB, tab: 'risks' }) } });
  s.eq('opened at the hand-off', [s.c.ctx.divId, s.c.ctx.objId, s.c.state.tab], [K_.objBDiv, K_.objB, 'risks']);
  s.eq('taken once', W.sessionStorage.getItem('celadyne-calm-open'), null);
  s.eq('remembered', remembered(), REMEMBER(K_.objBDiv));
  s.eq('Sales: still All divisions', s.c.state.divAll, SALES);
  s = await boot({ session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, division: K_.second }) } });
  s.eq('a hand-off naming only a division opens it alone', [s.c.ctx.divId, s.c.state.divAll], [K_.second, false]);
  s = await boot({ session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB, tab: 'tasks' }) } });
  s.eq('a hand-off to the Tasks tab (removed October 15) opens the Overview', [s.c.ctx.objId, s.c.state.tab], [K_.objB, 'overview']);
  s = await boot({ session: { 'celadyne-calm-open': JSON.stringify({ app: 'plan', objective: K_.objB }) }, storage: { rd_division: K_.second } });
  s.eq('another app\'s hand-off is left alone (Sales: All divisions, whatever is remembered)', [s.c.ctx.divId, !!W.sessionStorage.getItem('celadyne-calm-open'), s.c.state.divAll], [SALES ? K_.first : K_.second, true, SALES]);
  s = await boot({ search: '?objective=' + K_.objA, session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB }) } });
  s.eq('the link wins over a hand-off, which is used up', [s.c.ctx.objId, W.sessionStorage.getItem('celadyne-calm-open')], [K_.objA, null]);
  s = await boot({ storage: { rd_division: 'DIV-GONE' } });
  s.eq('a remembered division that is gone: the first', s.c.ctx.divId, K_.first);
});

/* tentative goals (December 4): an objective tentative or dropped in Planning is not in Execution or Sales */
step('an objective tentative in Planning: a link, a view link and a hand-off open nothing of it, and say why', async () => {
  const docs = JSON.parse(JSON.stringify(SAMPLE.docs));
  docs.portfolio.commitState = [{ id: 'CMT-' + K_.objB + '-1', kind: 'objective', itemId: K_.objB, status: 'tentative', act: 'made', day: 2470, by: 'corey@celadyne.com', basis: 'grant', note: '' }];
  const name = docs.portfolio.objectives.find((o) => o.id === K_.objB).statement;
  const note = name + ' is tentative in Planning, so it isn’t in ' + (SALES ? 'Sales' : 'Execution') + ' until it’s committed.';
  let s = await boot({ docs: docs, search: '?objective=' + K_.objB });
  s.eq('a link: its division, without it, and why', [s.c.ctx.divId, s.c.ctx.objId !== K_.objB, banner(s), detail(s)], [K_.objBDiv, true, 'Opened the link.', note]);
  s.ok(!s.c.ctx.sideObjs.some((o) => o.id === K_.objB) && s.c.ctx.sideObjs.length > 0, 'the sidebar lists the others');
  s = await boot({ docs: docs, search: '?objective=' + K_.objB + '&view=krs' });
  s.eq('a view link: nothing of it, and why', [s.c.ctx.obj, s.vals.sh.empty.text], [null, note + ' This view has nothing to show.']);
  s = await boot({ docs: docs, session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB }) } });
  s.eq('a hand-off: its division, without it, and used up', [s.c.ctx.divId, s.c.ctx.objId !== K_.objB, W.sessionStorage.getItem('celadyne-calm-open')], [K_.objBDiv, true, null]);
  docs.portfolio.commitState.push({ id: 'CMT-' + K_.objB + '-2', kind: 'objective', itemId: K_.objB, status: 'committed', act: 'committed', day: 2471, by: 'corey@celadyne.com', note: '' });
  s = await boot({ docs: docs, search: '?objective=' + K_.objB + '&view=krs' });
  s.eq('committed: the view shows it', s.c.ctx.objId, K_.objB);
});

step('a reload keeps the selection while it exists', async () => {
  const s = await boot({ hub: 'corey@celadyne.com' });
  s.click(PICKER);
  s.click('~' + K_.secondName, { within: 'Divisions' });
  const objs = s.c.ctx.objs;   // the objectives the left panel lists (its quarter)
  if (objs.length > 1) s.click('~' + (objs[1].statement || objs[1].id), { within: 'Objectives' });
  const before = sel(s);
  const tab = 'krs';
  s.c.setState({ tab: tab });
  const n = B.gets('portfolio').length;
  settings(s);
  s.click('Load from the broker');
  await settle(s);
  s.eq('loaded again', B.gets('portfolio').length, n + 1);
  s.eq('same selection and tab', sel(s).concat([s.c.state.tab]), before.concat([tab]));
  hasToast(s, 'Loaded ' + K_.secondName + '.');
  /* the division disappears from the portfolio on the broker */
  const P = B.doc('portfolio');
  P.divisions = P.divisions.filter((d) => d.id !== K_.second);
  B.put('portfolio', P);
  s.click('Load from the broker');
  await settle(s);
  s.eq('back to the first division (Sales: All divisions)', [s.c.ctx.divId, s.c.state.divAll], [K_.first, SALES]);
  s.eq('remembered', remembered(), REMEMBER(K_.first));
  s.clean('after reloads');
});

/* ------------------------------------------------------------------------ 4b. the quarter the left panel opens on */
step('the left panel opens on the current quarter, with its first objective', async () => {
  const s = await boot({ docs: docsNow() });
  s.eq('this quarter, picked by the page', [s.c.state.fQuarter, s.c.state.sh_qAuto], [NOWQ, true]);
  s.eq('the quarter picker shows it', s.vals.sh.fq.v, NOWQ);
  s.ok(s.c.ctx.objs.length > 0 && s.c.ctx.objs.every((o) => o.quarter === NOWQ), 'only this quarter\'s objectives are listed');
  s.ok(s.c.ctx.allObjs.length > s.c.ctx.objs.length, 'the division has objectives in other quarters too');
  s.eq('its first objective is open', s.c.ctx.objId, s.c.ctx.objs[0].id);
  s.eq('nothing to explain', banner(s), '');
  s.clean('current quarter');
});

step('a division with nothing this quarter lists every quarter; back again, this quarter', async () => {
  const s = await boot({ docs: docsNow({ [K_.second]: shiftQ(NOWQ, 2) }) });
  s.eq('first division: this quarter', [s.c.ctx.divId, s.c.state.fQuarter], [K_.first, NOWQ]);
  pickDivision(s, K_.secondName);
  s.eq('nothing this quarter there: every quarter', [s.c.ctx.divId, s.c.state.fQuarter, s.c.state.sh_qAuto], [K_.second, '', true]);
  s.eq('every objective listed', s.c.ctx.objs.length, s.c.ctx.allObjs.length);
  pickDivision(s, K_.firstName);
  s.eq('back: this quarter again', s.c.state.fQuarter, NOWQ);
});

step('an objective from another quarter opens in its own quarter (a link or the hand-off)', async () => {
  let s = await boot({ docs: docsNow(), search: '?objective=' + NEXT_OBJ });
  s.eq('open, its quarter listed', [s.c.ctx.objId, s.c.state.fQuarter, s.c.state.sh_qAuto], [NEXT_OBJ, shiftQ(NOWQ, 1), true]);
  s.eq('no filters to explain', banner(s), '');
  s = await boot({ docs: docsNow(), session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: NEXT_OBJ }) } });
  s.eq('the hand-off too', [s.c.ctx.objId, s.c.state.fQuarter], [NEXT_OBJ, shiftQ(NOWQ, 1)]);
  pickDivision(s, K_.secondName);
  s.eq('still the page\'s pick: the next division opens on its current quarter', s.c.state.fQuarter, autoQuarter(s, K_.second, ''));
});

step('a quarter the person picks is kept, across divisions; so is a link\'s ?quarter=', async () => {
  let s = await boot({ docs: docsNow() });
  s.type('Quarter', '');
  s.eq('All quarters, picked by the person', [s.c.state.fQuarter, s.c.state.sh_qAuto], ['', false]);
  s.eq('every objective listed', s.c.ctx.objs.length, s.c.ctx.sideObjs.length);
  pickDivision(s, K_.secondName);
  s.eq('kept in the next division', s.c.state.fQuarter, '');
  s = await boot({ docs: docsNow() });
  s.type('Quarter', shiftQ(NOWQ, 1));
  s.eq('next quarter, picked by the person', [s.c.state.fQuarter, s.c.state.sh_qAuto], [shiftQ(NOWQ, 1), false]);
  s = await boot({ docs: docsNow(), search: '?division=' + K_.first + '&quarter=' + shiftQ(NOWQ, 1) });
  s.eq('the link\'s quarter, not the page\'s', [s.c.state.fQuarter, s.c.state.sh_qAuto], [shiftQ(NOWQ, 1), false]);
});

step('Open a link leaves out a quarter the page picked by itself', async () => {
  const s = await boot({ docs: docsNow() });
  settings(s);
  s.click('Open a link');
  s.ok(!/quarter=/.test(s.vals.sh.linkSheet.url), 'no quarter in ' + s.vals.sh.linkSheet.url);
  closeSheets(s);
  s.type('Quarter', shiftQ(NOWQ, 1));
  settings(s);
  s.click('Open a link');
  s.ok(s.vals.sh.linkSheet.url.indexOf('quarter=' + shiftQ(NOWQ, 1)) >= 0, 'a quarter the person picked is in ' + s.vals.sh.linkSheet.url);
});

/* ------------------------------------------------------------------------ 5. saving through the UI */
step('a reading posted in the UI is saved: PUT of this division\'s document, client calm-2', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const etag0 = B.state[K_.key].etag, v0 = B.state[K_.key].version;
  s.click('Record readings');
  s.click(POST(K_.kpiName), { within: 'Editor' });   // in the sheet: the review table behind it has the same button
  s.type('New value for ' + K_.kpiName, K_.kpiValue);
  s.key('New value for ' + K_.kpiName, 'Enter');
  s.expect('Reading posted.');
  s.eq('saving', s.c.state.save.state, 'saving');
  s.expect('Saving…');
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to ' + K_.key, puts.map((x) => x.id), [K_.key]);
  const put = puts[0] || {};
  s.eq('If-Match the loaded etag, client calm-2', [put.ifMatch, put.body && put.body.client], [etag0, 'calm-2']);
  const r = ((put.body && put.body.doc && put.body.doc.kpiUpdates) || []).filter((u) => u.kpiId === K_.kpiId).slice(-1)[0] || {};
  s.eq('the reading is in the written document', [r.value, r.by], [Number(K_.kpiValue), 'corey@celadyne.com']);
  s.eq('the broker has it', B.state[K_.key].version, v0 + 1);
  s.eq('saved', [s.c.state.save.state, s.ns.NET.info(s.c).pending], ['saved', 0]);
  s.expect('Saved just now');
  await saveNow(s);
  s.eq('no second write', B.puts().length, 1);
  s.clean('after saving');
});

/* the plan lock (December 8, mods/plk): what a locked objective's revision and an unlock write. The page's today is the
   real one, so the objective is locked by a record of its own (the day after it started), not by date. */
step('the plan lock: Revise OKR on a locked objective saves its division’s document; Unlock saves the portfolio', async () => {
  const docs = clone(SAMPLE.docs);
  const o = docs.portfolio.objectives.find((x) => x.id === K_.objA);
  docs.portfolio.planLockLog = [{ id: 'LK-' + K_.objA + '-1', objectiveId: K_.objA, act: 'locked', day: o.plannedStart + 1, by: 'corey@celadyne.com', reason: 'Freeze for the review' }];
  const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com', docs: docs });
  s.ok(!!s.vals.plk.kr && s.vals.plk.kr.locked === true, 'locked by its record');
  const n0 = RD.planVersionsOf(s.c.D.docs[K_.key], K_.objA).length;
  s.click('Revise OKR', { within: 'Key results' });
  const kr0 = s.vals.plk.shRv.krs[0];
  s.type(kr0.stAria, 'Restated on the live page');
  s.type('Why the plan changes', 'A live revision');
  s.click(s.vals.plk.shRv.commitLabel);
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to ' + K_.key + ', by calm-2', puts.map((x) => [x.id, x.body && x.body.client]), [[K_.key, 'calm-2']]);
  const vs = RD.planVersionsOf(puts[0].body.doc, K_.objA);
  s.eq('the Locked version from its record, then Key results', vs.slice(n0).map((v) => [v.kind, v.reason, v.committedBy]), [['lock', 'Freeze for the review', 'corey@celadyne.com'], ['okr', 'A live revision', 'corey@celadyne.com']]);
  s.click(s.vals.plk.head.label);
  s.click('Unlock for re-planning…');
  s.type('Reason', 'Re-plan on the live page');
  s.click('Unlock', ED);
  await saveNow(s);
  const p2 = B.puts().slice(1);
  s.eq('then the portfolio, with the record', [p2.map((x) => x.id), ((p2[0] && p2[0].body.doc.planLockLog) || []).map((r) => r.act)], [['portfolio'], ['locked', 'unlocked']]);
  s.eq('saved', [s.c.state.save.state, s.ns.NET.info(s.c).pending], ['saved', 0]);
  s.clean('plan lock');
});

/* December 8: a gate whose only target takes its target from Product spec (through KR3's KPI, linked to the model's Stack
   power) and reads 26.5 kW passes when the page loads, and that is saved: load-time auto-pass works out the gate over
   the specification documents too (kit/net.js hands REPAIR.autoPass D.spec) */
if (!SALES) {
  step('a gate whose target comes from Product spec passes on load once it is met, and that is saved', async () => {
    const docs = clone(SAMPLE.docs);
    const el = docs['EXEC-DIV-EL'], Q = 'OBJ-EL-2026Q4-01', SGA5 = 'SG-EL-2026Q4-01-5', KR3 = 'KR-EL-2026Q4-01-3', SP = 'KPI-EL-1-1-1-1';
    el.kpis.push({ id: 'KPI-X-1', objectiveId: Q, hostType: 'keyResult', hostId: KR3, linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 9 },
      { id: 'KPI-X-2', objectiveId: Q, hostType: 'stageGate', hostId: SGA5, linkParent: 'KPI-X-1', linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 0 });
    el.kpiUpdates.push({ id: 'UPD-X-2', kpiId: 'KPI-X-2', value: 26.5, timestamp: Date.now() - 3600e3, note: '' });
    const s = await boot({ search: '?objective=' + Q, hub: 'corey@celadyne.com', docs: docs });
    await saveNow(s);
    const puts = B.puts();
    s.eq('one write, Electrolyzer’s document, by calm-2', puts.map((x) => [x.id, x.body && x.body.client]), [['EXEC-DIV-EL', 'calm-2']]);
    const g = puts[0] && puts[0].body.doc.stageGates.find((x) => x.id === SGA5);
    s.eq('SG-A5 passed on load, today, automatically', g && [g.actualDate, g.completionMethod], [s.c.D.today, 'auto']);
    s.clean('passed on load');
  });
  step('… and when another editor’s reading arrives with the poll', async () => {
    const docs = clone(SAMPLE.docs);
    const el = docs['EXEC-DIV-EL'], Q = 'OBJ-EL-2026Q4-01', SGA5 = 'SG-EL-2026Q4-01-5', KR3 = 'KR-EL-2026Q4-01-3', SP = 'KPI-EL-1-1-1-1';
    el.kpis.push({ id: 'KPI-X-1', objectiveId: Q, hostType: 'keyResult', hostId: KR3, linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 9 },
      { id: 'KPI-X-2', objectiveId: Q, hostType: 'stageGate', hostId: SGA5, linkParent: 'KPI-X-1', linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 0 });
    const s = await boot({ search: '?objective=' + Q, hub: 'corey@celadyne.com', docs: docs });
    await saveNow(s);
    s.eq('unread: nothing passes, nothing written', B.puts().length, 0);
    const theirs = B.doc('EXEC-DIV-EL');
    theirs.kpiUpdates.push({ id: 'UPD-X-2', kpiId: 'KPI-X-2', value: 26.5, timestamp: Date.now() - 60e3, note: '' });
    B.put('EXEC-DIV-EL', theirs);
    await s.ns.NET.poll(s.c);
    await settle(s);
    await saveNow(s);
    const puts = B.puts();
    s.eq('then one write, Electrolyzer’s document', puts.map((x) => x.id), ['EXEC-DIV-EL']);
    const g = puts[0] && puts[0].body.doc.stageGates.find((x) => x.id === SGA5);
    s.eq('SG-A5 passed with the poll, automatically', g && [g.actualDate, g.completionMethod], [s.c.D.today, 'auto']);
  });
}

/* October 19: the Overview's review table posts readings with the KPI table's own controls */
step('a reading posted on the Overview\'s review table is saved the same way', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const etag0 = B.state[K_.key].etag;
  const RV = { within: 'review' };
  if (s.has('Expand all', RV)) s.click('Expand all', RV);
  s.click('Post a reading for ' + K_.kpiName, RV);
  s.type('New value for ' + K_.kpiName, K_.kpiValue, RV);
  s.key('New value for ' + K_.kpiName, 'Enter', RV);
  s.expect('Reading posted.');
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to ' + K_.key, puts.map((x) => x.id), [K_.key]);
  const put = puts[0] || {};
  s.eq('If-Match the loaded etag, client calm-2', [put.ifMatch, put.body && put.body.client], [etag0, 'calm-2']);
  const r = ((put.body && put.body.doc && put.body.doc.kpiUpdates) || []).filter((u) => u.kpiId === K_.kpiId).slice(-1)[0] || {};
  s.eq('the reading is in the written document, signed', [r.value, r.by], [Number(K_.kpiValue), 'corey@celadyne.com']);
  s.eq('saved', [s.c.state.save.state, s.ns.NET.info(s.c).pending], ['saved', 0]);
  s.clean('posted from the Overview');
});
step('a ?readonly page\'s review table has values only, and writes nothing', async () => {
  const s = await boot({ search: '?readonly&objective=' + K_.objA });
  const RV = { within: 'review' };
  if (s.has('Expand all', RV)) s.click('Expand all', RV);
  s.ok(!s.has('Post a reading for ' + K_.kpiName, RV), 'no posting');
  await saveNow(s);
  s.eq('nothing written', B.puts().length, 0);
});

if (!SALES) {
  step('Revise plan\'s new committed finish is saved to the portfolio', async () => {
    const s = await boot({ search: '?objective=OBJ-EL-2026Q4-01', hub: 'corey@celadyne.com' });
    const pe0 = B.state.portfolio.etag;
    s.click('Stage-gates', { within: 'Objective sections' });
    s.click('Revise plan', { within: 'gates-history' });
    s.eq('revise sheet', s.c.sheet().kind, 'gates.revise');
    s.type('Committed finish', '2027-01-08', ED);
    s.type('Why this revision', 'Live save check.', ED);
    s.click('Commit v3', ED);
    hasToast(s, 'Revised plan committed as v3.');
    await saveNow(s);
    const pp = B.puts('portfolio');
    s.eq('portfolio written once', pp.length, 1);
    s.eq('If-Match and client', pp[0] ? [pp[0].ifMatch, pp[0].body.client] : [], [pe0, 'calm-2']);
    s.eq('new planned finish on the broker', B.doc('portfolio').objectives.find((o) => o.id === 'OBJ-EL-2026Q4-01').plannedEnd, day('2027-01-08'));
    s.eq('the plan version went to EXEC-DIV-EL', B.puts().map((x) => x.id).sort(), ['EXEC-DIV-EL', 'portfolio']);
    s.eq('v3 on the broker', ((B.doc('EXEC-DIV-EL').planVersions || []).filter((v) => v.objectiveId === 'OBJ-EL-2026Q4-01').map((v) => v.v)), [1, 2, 3]);
  });
  /* November 24: workstreams added and removed in a revision */
  step('Revise plan removing a workstream and adding one writes EXEC-DIV-EL only, its version naming both', async () => {
    const s = await boot({ search: '?objective=OBJ-EL-2026Q4-01', hub: 'corey@celadyne.com' });
    const O = 'OBJ-EL-2026Q4-01';
    s.click('Stage-gates', { within: 'Objective sections' });
    s.click('Revise plan', { within: 'gates-history' });
    s.click('Remove workstream Teardown and analysis from the plan', ED);
    s.click('Add workstream', ED);
    s.type('Name of workstream C', 'Validation', ED);
    s.click('Commit v3', ED);
    hasToast(s, 'Revised plan committed as v3.');
    await saveNow(s);
    s.eq('written: EXEC-DIV-EL only (the finish is unchanged)', B.puts().map((x) => x.id), ['EXEC-DIV-EL']);
    const d = B.doc('EXEC-DIV-EL');
    s.eq('on the broker: Teardown gone with its gates, Validation added', [d.stageGateSets.filter((x) => x.objectiveId === O).map((x) => x.name),
      d.stageGates.filter((g) => g.objectiveId === O && /-0?[45]$/.test(g.id)).length], [['Durability', 'Validation'], 0]);
    const vs = RD.planVersionsOf(d, O);
    const df = RD.diffPlanSnapshots(vs[1].snapshot, vs[2].snapshot);
    s.eq('v3 names both', [df.wsRemoved.map((x) => x.name + ': ' + x.gates.length), df.wsAdded.map((x) => x.name + ': ' + x.gates.length)], [['Teardown and analysis: 2'], ['Validation: 0']]);
  });
} else {
  step('End objective is saved to BIZ-DIV-BD only', async () => {
    const s = await boot({ search: '?objective=' + K_.objA, hub: 'sam@celadyne.com' });   // its owner
    s.click('End objective', { within: 'objective-head' });
    s.click('End objective', { within: 'Editor' });
    await saveNow(s);
    s.eq('written', B.puts().map((x) => x.id), ['BIZ-DIV-BD']);
    s.ok(!!RD.objectiveEndState(B.doc('BIZ-DIV-BD').objectiveState, K_.objA), 'ended on the broker');
  });
}

/* ---- safe saving (December 21, D-1 to D-6): two people on one document. `second` opens another page on the same broker,
   with its own sign-in and storage, does something there and saves; then the first page's browser is back in front */
async function second(o, act) {
  const keep = [W.localStorage, W.sessionStorage, W.location];
  const t = await boot(Object.assign({ keepBroker: true }, o));
  await act(t);
  await saveNow(t);
  t.eq('the other page saved', [t.c.state.save.state, t.ns.NET.info(t.c).pending], ['saved', 0]);
  W.localStorage = keep[0]; W.sessionStorage = keep[1]; W.location = keep[2];
  return t;
}
/* the messages that stay: [title, [where, text, button], …, foot] */
const notes = (s) => (s.vals.ui.notices || []).map((n) => [n.title].concat(n.lines.map((l) => [l.where, l.text, l.label])).concat(n.hasFoot ? [n.foot] : []));
const NOTE = (n) => ({ within: 'notice-' + (n || 1) });
const statuses = (id) => B.answers.filter((x) => x.method === 'PUT' && (!id || x.id === id)).map((x) => x.status);
const krOf = (d, id) => (d.keyResults || []).find((k) => k.id === id);
const KR_ = SALES ? { a: 'KR-BD-2026Q4-01-1', kpi: 'KR-BD-2026Q4-01-2', tag: 'KR-M1', kpiTag: 'KR2' } : { a: 'KR-EL-2026Q4-01-2', kpi: 'KR-EL-2026Q4-01-3', tag: 'KR2', kpiTag: 'KR3' };
const postReading = (s, v) => {
  s.click('Record readings');
  s.click(POST(K_.kpiName), { within: 'Editor' });   // in the sheet: the review table behind it has the same button
  s.type('New value for ' + K_.kpiName, v || K_.kpiValue);
  s.key('New value for ' + K_.kpiName, 'Enter');
  closeSheets(s);
};
/* a key result's statement, through its editor */
const restate = (s, tag, text) => {
  s.click('Key results', { within: 'Objective sections' });
  s.click('Actions for ' + tag);
  s.click('Edit key result', { within: 'Actions for ' + tag });
  s.type('Statement', text, { within: 'kr-sheet' });
  s.click('Save key result');
};

step('412: someone else saved first: this page’s change is made again on theirs and saved, with nothing to say', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  await second({ search: '?objective=' + K_.objA, hub: SALES ? 'sam@celadyne.com' : 'toru@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Edited by another editor'); });
  const n0 = (s.c.D.docs[K_.key].kpiUpdates || []).length;
  postReading(s);
  await saveNow(s);
  s.eq('theirs, mine refused, then both together', statuses(K_.key), [200, 412, 200]);
  const b = B.doc(K_.key);
  s.eq('both on the broker', [krOf(b, KR_.a).statement, b.kpiUpdates.length, b.kpiUpdates.slice(-1)[0].value], ['Edited by another editor', n0 + 1, Number(K_.kpiValue)]);
  s.eq('and on this page, at the broker’s etag', [JSON.stringify(s.c.D.docs[K_.key]) === JSON.stringify(b), s.c.net.reg[K_.key].etag], [true, B.state[K_.key].etag]);
  s.eq('nothing said, nothing left to save', [notes(s), banner(s), s.c.state.save.state, s.ns.NET.info(s.c).pending], [[], '', 'saved', 0]);
  await saveNow(s);
  s.eq('no write after it', B.puts(K_.key).length, 3);
  s.clean('after the merge');
});

step('two readings of one target at once: both are kept', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const has = (d) => d.kpiUpdates.filter((u) => u.kpiId === K_.kpiId);
  const n0 = has(B.doc(K_.key)).length;
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { postReading(t, '3.5'); });
  postReading(s, '4');
  await saveNow(s);
  const got = has(B.doc(K_.key));
  s.eq('both there, each with its own id, by its own person', [got.length, got.slice(-2).map((u) => u.value).sort(), got.slice(-2).map((u) => u.by).sort(), new Set(got.map((u) => u.id)).size], [n0 + 2, [3.5, 4], ['corey@celadyne.com', 'dana@celadyne.com'], n0 + 2]);
  s.eq('nothing said', notes(s), []);
});

step('the same field, changed by both: the later save wins, says what it replaced, and can put it back (D-1, D-6)', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Dana’s wording'); });
  restate(s, KR_.tag, 'Corey’s wording');
  await saveNow(s);
  s.eq('the later save wins', krOf(B.doc(K_.key), KR_.a).statement, 'Corey’s wording');
  s.eq('and says so', notes(s), [['Your save replaced someone else’s change', [KR_.tag + ', statement', 'Yours replaced theirs: “Dana’s wording”.', 'Put theirs back']]]);
  s.expect('Your save replaced someone else’s change');
  await saveNow(s); s.advance(60000);
  s.eq('it stays until it is closed', notes(s).length, 1);
  s.click('Put theirs back', NOTE());
  await saveNow(s);
  s.eq('theirs again, on the page and the broker', [krOf(s.c.D.docs[K_.key], KR_.a).statement, krOf(B.doc(K_.key), KR_.a).statement], ['Dana’s wording', 'Dana’s wording']);
  s.eq('the message goes', notes(s), []);
  hasToast(s, 'Statement is back to “Dana’s wording”.');
  s.clean('put back');
});
if (!SALES) {
  step('a number changed by both is named with both values', async () => {
    const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' });
    const slide = (x, v) => { x.c.setState({ kr_open: { [KR_.a]: true } }); x.render(); x.type('Progress of ' + KR_.tag, v); };
    await second({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'toru@celadyne.com' }, async (t) => { slide(t, '95'); });
    slide(s, '80');
    await saveNow(s);
    s.eq('both values', notes(s), [['Your save replaced someone else’s change', ['KR2, progress', 'Your 80% replaced their 95%.', 'Put 95% back']]]);
    s.click('Put 95% back', NOTE());
    await saveNow(s);
    s.eq('back', krOf(B.doc(K_.key), KR_.a).progress, 95);
    hasToast(s, 'Progress is back to 95%.');
  });
  step('what is saved already isn’t played again when a later save merges', async () => {
    const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' });
    const slide = (x, v) => { x.c.setState({ kr_open: { [KR_.a]: true } }); x.render(); x.type('Progress of ' + KR_.tag, v); };
    slide(s, '80'); s.advance(400); slide(s, '85');
    s.ok(s.c.net.reg[K_.key].log.length > 0, 'two unsaved steps');
    await saveNow(s);
    s.eq('saved, and the steps are done with', [krOf(B.doc(K_.key), KR_.a).progress, s.c.net.reg[K_.key].log.length], [85, 0]);
    await second({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'toru@celadyne.com' }, async (t) => { slide(t, '95'); });
    s.click('Overview', { within: 'Objective sections' });
    postReading(s);
    await saveNow(s);
    s.eq('their 95 stands, the reading is in, and there is nothing to say', [krOf(B.doc(K_.key), KR_.a).progress, B.doc(K_.key).kpiUpdates.slice(-1)[0].value, notes(s)], [95, Number(K_.kpiValue), []]);
  });
}
step('an open editor takes in what the poll brings, and Save keeps both (F-2)', async () => {
  const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' });
  s.click('Actions for ' + KR_.tag); s.click('Edit key result', { within: 'Actions for ' + KR_.tag });
  s.type('Statement', 'Reworded here', { within: 'kr-sheet' });
  const theirs = B.doc(K_.key), f = SALES ? 'weight' : 'progress', v = SALES ? 3 : 95;
  krOf(theirs, KR_.a)[f] = v; B.put(K_.key, theirs);
  await s.ns.NET.poll(s.c); await settle(s);
  s.ok(Object.keys((s.c.sheet() || {}).marks || {}).length > 0 || SALES, 'marked in the editor');
  s.click('Save key result');
  await saveNow(s);
  s.eq('both on the broker', [krOf(B.doc(K_.key), KR_.a).statement, krOf(B.doc(K_.key), KR_.a)[f]], ['Reworded here', v]);
  s.eq('nothing to say', notes(s), []);
});
step('what they deleted stays deleted; the other changes still save (D-5)', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const n0 = B.doc(K_.key).kpiUpdates.filter((u) => u.kpiId === K_.kpiId).length;
  await second({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'dana@celadyne.com' }, async (t) => {
    t.click('Actions for ' + KR_.kpiTag); t.click('Delete key result', { within: 'Actions for ' + KR_.kpiTag }); t.click('Delete key result', { within: 'Delete ' + KR_.kpiTag + '?' });
  });
  s.ok(!krOf(B.doc(K_.key), KR_.kpi), 'they deleted it');
  postReading(s);
  restate(s, KR_.tag, 'Still saved');
  await saveNow(s);
  const b = B.doc(K_.key);
  s.eq('it stays deleted, with its target and readings', [!krOf(b, KR_.kpi), b.kpis.some((k) => k.id === K_.kpiId), b.kpiUpdates.some((u) => u.kpiId === K_.kpiId)], [true, false, false]);
  s.eq('the other change is saved', krOf(b, KR_.a).statement, 'Still saved');
  const n = notes(s);
  s.eq('one message', [n.length, n[0][0], n[0][n[0].length - 1]], [1, 'One of your changes wasn’t saved', 'Your other change is saved.']);
  s.eq('counted for the Usage page as not saved, once', s.ns.USAGE.peek().counts.filter((c) => c[1] === 'refused').map((c) => [c[2], c[4]]), [['conflict', 1]]);
  s.ok(/^Someone deleted this key result while you were changing it\. Your new reading, .+, wasn’t saved\.$/.test(n[0][1][1]), 'by name, with the value: ' + n[0][1].join(' | '));
  s.click('Close', NOTE());
  s.eq('closed', notes(s), []);
  s.ok(n0 >= 0);
  s.clean('deleted under a change');
});
step('what I was deleting, they changed: it stays, with one press to delete it anyway (D-5)', async () => {
  const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' });
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Reworded meanwhile'); });
  s.click('Actions for ' + KR_.tag); s.click('Delete key result', { within: 'Actions for ' + KR_.tag }); if (s.c.state.dlg) s.click('Delete key result', { within: 'Delete ' + KR_.tag + '?' });
  s.eq('it said it was deleted, with Undo', s.all('key:ui.undo').length, 1);
  await saveNow(s);
  s.eq('that didn’t stand, so the message goes, and its Undo (N-7)', s.all('key:ui.undo').length, 0);
  s.eq('still there, as they have it', (krOf(B.doc(K_.key), KR_.a) || {}).statement, 'Reworded meanwhile');
  s.eq('and says so', notes(s), [['One of your changes wasn’t saved', ['Reworded meanwhile', 'Someone reworded it while you were deleting it, so it’s still here.', 'Delete it anyway']]]);
  s.click('Delete it anyway', NOTE());
  await saveNow(s);
  s.eq('deleted now', [!krOf(B.doc(K_.key), KR_.a), notes(s)], [true, []]);
  s.eq('and it can be taken back', s.toasts().slice(-1), ['“Reworded meanwhile” deleted.']);
  s.undo(); await saveNow(s);
  s.eq('Undo: there again, as they had it', (krOf(B.doc(K_.key), KR_.a) || {}).statement, 'Reworded meanwhile');
});

step('a delete that met their change: its message has gone by the time the rest is on its way, not after', async () => {
  const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' }), up = [], other = s.vals.kr.rows.find((r) => r.id === KR_.kpi).tag;
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Reworded meanwhile'); });
  restate(s, other, 'Mine, saved with it');
  s.click('Actions for ' + KR_.tag); s.click('Delete key result', { within: 'Actions for ' + KR_.tag }); if (s.c.state.dlg) s.click('Delete key result', { within: 'Delete ' + KR_.tag + '?' });
  [1, 2].forEach(() => B.once({ method: 'PUT', path: '/state/' + K_.key, before: () => up.push((s.c.state.toasts || []).filter((t) => t.undo).length) }));
  await saveNow(s);
  s.eq('there with the first save, gone with the second', [up, B.puts(K_.key).slice(-1)[0].body.doc.keyResults.find((r) => r.id === KR_.kpi).statement], [[1, 0], 'Mine, saved with it']);
});
step('a delete taken back (N-7): two saves, the second kept as something put back; what they changed in between stays; pressed before the first save goes, nothing is written', async () => {
  const s = await boot({ search: '?objective=' + K_.objA + '&tab=krs', hub: 'corey@celadyne.com' }), kr = (id) => krOf(B.doc(K_.key), id);
  const del = () => { s.click('Actions for ' + KR_.tag); s.click('Delete key result', { within: 'Actions for ' + KR_.tag }); if (s.c.state.dlg) s.click('Delete key result', { within: 'Delete ' + KR_.tag + '?' }); };
  const part = () => { const d = B.doc(K_.key), ks = d.kpis.filter((k) => k.hostId === KR_.a).map((k) => k.id); return JSON.stringify([d.keyResults.map((r) => r.id), kr(KR_.a), d.kpis.filter((k) => ks.indexOf(k.id) >= 0), d.kpiUpdates.filter((u) => ks.indexOf(u.kpiId) >= 0)]); }, was = part();
  del(); s.undo(); await saveNow(s);
  s.eq('taken back at once: nothing to save', [B.puts(K_.key).length, part() === was, s.c.state.save.state], [0, true, 'saved']);
  del(); await saveNow(s);
  s.eq('gone from the broker', kr(KR_.a), undefined);
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, t.vals.kr.rows.find((r) => r.id === KR_.kpi).tag, 'Reworded in between'); });
  s.undo(); await saveNow(s); await settle(s, 40);
  s.eq('back on the broker as it was, in its place; and theirs', [part() === was, kr(KR_.kpi).statement], [true, 'Reworded in between']);
  const mine = B.puts(K_.key).filter((x) => x.body.back);
  s.ok(mine.length >= 1 && B.puts(K_.key).slice(-1)[0].body.back === 1, 'kept as something put back');
  s.eq('nothing was lost, and nothing to read', [notes(s), s.toasts().slice(-1)[0].indexOf('“') === 0 && /is back/.test(s.toasts().slice(-1)[0])], [[], true]);
  s.clean('taken back');
});

step('they ended the objective meanwhile: nothing goes in, its final score stands, and the page is read-only (D-3, D-10)', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { t.click('End objective', { within: 'objective-head' }); t.click('End objective', { within: 'Editor' }); });
  const rec = RD.objectiveEndState(B.doc(K_.key).objectiveState, K_.objA);
  s.eq('ended, with its final score as the page had it', [rec.status, rec.scoredDay === s.c.D.today, Math.round(rec.score)], ['abandoned', true, SALES ? 57 : 73]);
  const frozen = JSON.stringify(RD.objectiveData(B.doc(K_.key), K_.objA));
  postReading(s);
  await saveNow(s);
  s.eq('its records are as they were when it ended', JSON.stringify(RD.objectiveData(B.doc(K_.key), K_.objA)) === frozen, true);
  const n = notes(s);
  s.eq('it says so', [n.length, n[0][0], /^Someone ended this objective while you were editing\. Your new reading, .+, wasn’t saved\.$/.test(n[0][1][1])], [1, 'One of your changes wasn’t saved', true]);
  s.expect('Final score');
  s.eq('read-only here now', [s.c.ctx.ro, s.has('Record readings'), s.has('End objective', { within: 'objective-head' }), s.has('Reopen', { within: 'objective-head' })], [true, false, false, true]);
  s.eq('saved', s.c.state.save.state, 'saved');
  s.clean('ended meanwhile');
});

if (!SALES) {
  step('they locked the plan meanwhile: readings go in, plan changes wait for a revision, which opens with them (D-1)', async () => {
    const O = K_.objA, G = 'SG-EL-2026Q4-01-2';
    const docs = clone(SAMPLE.docs);
    const base = docs.portfolio.objectives.find((x) => x.id === O), t0 = Math.floor((new Date().getTime() - Date.UTC(2020, 0, 1)) / 86400000);   // the real day, as the page has it
    base.plannedStart = t0 - 1; base.plannedEnd = t0 + 77; base.quarter = NOWQ;   // it started yesterday, so it isn't locked by date yet
    docs.portfolio.planLock = { on: true, days: 14, since: t0 - 300 };
    const s = await boot({ docs: docs, search: '?objective=' + O, hub: 'toru@celadyne.com' });
    await second({ search: '?objective=' + O, hub: 'corey@celadyne.com' }, async (t) => { t.click(t.vals.plk.head.label); t.click('Lock now…'); t.type('Reason', 'Locked by Corey', ED); t.click('Lock now', ED); });
    s.ok(RD.planVersionsOf(B.doc(K_.key), O).slice(-1)[0].kind === 'lock', 'they locked it');
    const g0 = B.doc(K_.key).stageGates.find((g) => g.id === G);
    s.c.mutate((D) => { D.docs[K_.key].stageGates.find((g) => g.id === G).name = 'Durability screen, 700 h'; });
    postReading(s);
    await saveNow(s);
    const b = B.doc(K_.key);
    s.eq('the plan is as they locked it; the reading is in', [b.stageGates.find((g) => g.id === G).name, b.kpiUpdates.slice(-1)[0].value], [g0.name, Number(K_.kpiValue)]);
    s.eq('it says so, with the way to do it', notes(s), [['One of your changes wasn’t saved', ['Durability screen, 500 h', 'The plan was locked while you were editing. Your new name, “Durability screen, 700 h”, wasn’t saved.', 'Revise plan'], 'Your other change is saved.']]);
    s.click('Revise plan', NOTE());
    const names = [].concat(...s.vals.gates.shRev.blocks.map((x) => x.rows.map((r) => r.name)));
    s.ok(names.indexOf('Durability screen, 700 h') >= 0, 'the revision opens with it filled in: ' + names.join(', '));
    s.eq('the message goes', notes(s), []);
    s.type('Why this revision', 'Longer screen', ED);
    s.click(s.vals.gates.shRev.commitLabel, ED);
    await saveNow(s);
    s.eq('committed', [B.doc(K_.key).stageGates.find((g) => g.id === G).name, RD.planVersionsOf(B.doc(K_.key), O).slice(-1)[0].reason], ['Durability screen, 700 h', 'Longer screen']);
    s.clean('locked meanwhile');
  });
}

step('offline for a long time: its steps are kept, not without end, and all of it saves once it is back', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  B.once({ method: 'PUT', path: '/state/' + K_.key, offline: true });
  const kr = (d) => krOf(d, KR_.a);
  s.c.mutate((D) => { kr(D.docs[K_.key]).statement = 'Step 0'; }); await saveNow(s);
  for (let i = 1; i <= 60; i++) { s.advance(200); s.c.mutate((D) => { kr(D.docs[K_.key]).statement = 'Step ' + i; }); }
  s.ok(s.c.net.reg[K_.key].log.length <= 40 && s.c.net.reg[K_.key].log.length >= 15, 'steps kept: ' + s.c.net.reg[K_.key].log.length);
  s.ok(/isn’t|aren’t saved yet/.test(s.ns.VER.unsaved(s.c)), 'a newer version waits: ' + s.ns.VER.unsaved(s.c));
  const theirs = B.doc(K_.key), n = theirs.keyResults.filter((k) => k.objectiveId === K_.objA).length; krOf(theirs, KR_.kpi).weight = 4; B.put(K_.key, theirs);
  await s.ns.NET.poll(s.c); await settle(s); await saveNow(s);
  s.eq('the last step and theirs, both there', [kr(B.doc(K_.key)).statement, krOf(B.doc(K_.key), KR_.kpi).weight, B.doc(K_.key).keyResults.filter((k) => k.objectiveId === K_.objA).length, notes(s)], ['Step 60', 4, n, []]);
  s.eq('and nothing waits any more', s.ns.VER.unsaved(s.c), '');
});
step('a merge is told once it is saved, not before', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Dana’s wording'); });
  restate(s, KR_.tag, 'Corey’s wording');
  B.once({ method: 'PUT', path: '/state/' + K_.key, status: 412 });             // the page's save, refused
  B.once({ method: 'PUT', path: '/state/' + K_.key, offline: true });          // the merged one, lost on the way
  await saveNow(s);
  s.eq('not on the broker yet, so nothing is said', [s.c.state.save.state, krOf(B.doc(K_.key), KR_.a).statement, notes(s)], ['offline', 'Dana’s wording', []]);
  await s.ns.NET.poll(s.c); await settle(s); await saveNow(s);
  s.eq('saved, then said, once', [krOf(B.doc(K_.key), KR_.a).statement, notes(s).map((n) => n[0])], ['Corey’s wording', ['Your save replaced someone else’s change']]);
});
step('a change to a closed objective, however it came about, is put back before a save (D-3)', async () => {
  const docs = clone(SAMPLE.docs);
  docs[K_.key].objectiveState = [{ objectiveId: K_.objA, status: 'achieved', endedDay: 2470, note: '', score: 73, raw: 90, krs: {}, scoredDay: 2470 }];
  const s = await boot({ docs: docs, search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const was = JSON.stringify(RD.objectiveData(s.c.D.docs[K_.key], K_.objA)), warn = console.warn;
  console.warn = () => {};
  s.c.mutate((D) => { krOf(D.docs[K_.key], KR_.a).statement = 'Slipped through'; }, { allowRo: true });
  await saveNow(s);
  console.warn = warn;
  s.eq('nothing written, and the page is as it was', [B.puts(K_.key).length, JSON.stringify(RD.objectiveData(s.c.D.docs[K_.key], K_.objA)) === was, s.c.state.save.state], [0, true, 'saved']);
});

step('offline while they saved: nothing is lost, and both are there once it is back', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  B.once({ method: 'PUT', path: '/state/' + K_.key, offline: true });
  postReading(s);
  await saveNow(s);
  s.eq('offline, kept here', [s.c.state.save.state, s.ns.NET.info(s.c).pending], ['offline', 1]);
  await second({ search: '?objective=' + K_.objA, hub: 'dana@celadyne.com' }, async (t) => { restate(t, KR_.tag, 'Saved while Corey was offline'); });
  await s.ns.NET.poll(s.c);
  await settle(s); await saveNow(s);
  const b = B.doc(K_.key);
  s.eq('both', [krOf(b, KR_.a).statement, b.kpiUpdates.slice(-1)[0].value], ['Saved while Corey was offline', Number(K_.kpiValue)]);
  s.eq('back online, nothing to say', [s.c.state.save.state, notes(s)], ['saved', []]);
});
step('a page that keeps losing the race keeps its change and saves it when it can', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  let n = 0;
  for (let i = 0; i < 5; i++) B.once({ method: 'PUT', path: '/state/' + K_.key, status: 412, before: () => { n++; const d = B.doc(K_.key); krOf(d, KR_.a).statement = 'Save ' + n; B.put(K_.key, d); } });
  postReading(s);
  await saveNow(s);
  const b = B.doc(K_.key);
  s.eq('one save, tried again at once until it went in: the last of theirs, and mine', [n, krOf(b, KR_.a).statement, b.kpiUpdates.slice(-1)[0].value, s.c.state.save.state], [5, 'Save 5', Number(K_.kpiValue), 'saved']);
  s.eq('nothing to say', notes(s), []);
});

step('another editor\'s change arrives with the poll', async () => {
  const s = await boot({ search: '?objective=' + K_.objA });
  const theirs = B.doc(K_.key);
  theirs.keyResults.find((k) => k.objectiveId === K_.objA).statement = 'Renamed elsewhere';
  B.put(K_.key, theirs);
  await s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('banner', [banner(s), s.vals.sh.banner.cls], ['Updated from another editor.', 'banner t-info']);
  s.expect('Renamed elsewhere');
  s.eq('nothing written', B.puts().length, 0);
});

step('the other app\'s documents: their changes come in with the poll, without a word', async () => {
  const s = await boot({ search: '?objective=' + K_.objA });
  const other = OTHER_DOCS[0];
  const theirs = B.doc(other);
  theirs.keyResults[0].statement = 'Renamed in the other app';
  B.put(other, theirs);
  await s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('taken in', s.c.D.docs[other].keyResults[0].statement, 'Renamed in the other app');
  s.eq('no banner, no toast', [banner(s), toasts(s).filter((t) => /another editor/i.test(t))], ['', []]);
  s.eq('nothing written', B.puts().length, 0);
  const mine = B.doc(K_.key), again = B.doc(other);
  mine.keyResults.find((k) => k.objectiveId === K_.objA).statement = 'Renamed here, elsewhere';
  again.keyResults[0].statement = 'Renamed again';
  B.put(K_.key, mine); B.put(other, again);
  await s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('with one of this app\'s own: the usual message', banner(s), 'Updated from another editor.');
  s.eq('both taken in', [s.c.D.docs[K_.key].keyResults.find((k) => k.objectiveId === K_.objA).statement, s.c.D.docs[other].keyResults[0].statement], ['Renamed here, elsewhere', 'Renamed again']);
  s.eq('still nothing written', B.puts().length, 0);
});

/* October 19, Corey: "KPIs adding in the sales app cannot see objectives in the execution app. I need to be able
   to reference any objective, regardless of division or business unit." */
step('a pulled KPI here reaches the other app\'s objectives, and is saved to this app\'s document only', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  const kr = s.c.D.docs[K_.key].keyResults.find((k) => k.objectiveId === K_.objA && k.trackingType === 'kpi');
  if (s.has('Key results', { tag: 'button' })) s.click('Key results', { tag: 'button' });
  s.click('~' + kr.statement);
  s.click('Add KPI', { within: 'kpi-t:keyResult:' + kr.id });
  s.click('Pulled from other work', ED);
  const b = () => s.vals.pull.build;
  s.eq('the CTO starts on every division', b().div.v, 'all');
  const listed = [].concat(...b().div.groups.map((g) => g.opts.map((o) => o.v)));
  s.ok(OTHER_DOCS.every((id) => listed.indexOf(id.replace(/^(EXEC|BIZ)-/, '')) >= 0), 'the other app\'s divisions are listed (' + listed.join(', ') + ')');
  const kind = SALES ? 'rd' : 'biz';
  s.type('Division', kind, ED);
  s.type('Quarter', '', ED);
  /* the other app's objective scores, read plainly from the page's documents */
  const D = s.c.D, m = {};
  D.portfolio.divisions.forEach((d) => { const k = (D.docs['EXEC-' + d.id] ? 'EXEC-' : 'BIZ-') + d.id; if (D.docs[k]) m[d.id] = D.docs[k]; });
  const em = s.ns.RD.withPortfolio(D.portfolio, m);
  const kindOf = (id) => RD.divisionKind(D.portfolio.divisions.find((d) => d.id === id) || {});
  const scores = D.portfolio.objectives.filter((o) => m[o.divisionId] && kindOf(o.divisionId) === kind).map((o) => s.ns.RD.objectiveScore(o.id, em)).filter((x) => x != null);
  s.ok(scores.length > 1, 'the other app has scored objectives (' + scores.length + ')');
  s.eq('their average', b().tiles[0].value, Math.round(10 * scores.reduce((a, x) => a + x, 0) / scores.length) / 10 + '%');
  s.type('Average, name', 'Cross-app objective score', ED);
  s.click('Add KPI', ED);
  await saveNow(s);
  s.eq('written: this app\'s document only', B.puts().map((x) => x.id), [K_.key]);
  const k = (B.doc(K_.key).kpis || []).find((x) => x.name === 'Cross-app objective score');
  s.eq('on the broker, pulling the other app\'s objectives', k ? [k.pull.each, k.pull.scope.div] : null, ['objective', kind]);
  s.eq('the other app\'s documents untouched', OTHER_DOCS.map((id) => B.state[id].version), [1, 1]);
  s.clean('a pulled KPI across the apps');
});

/* October 20, Corey: "clicking pull from other work yields a white window. No content shown". The live portfolio holds
   each objective's owner as one email, not a list; the sheet's Owner choice threw on it and the sheet came up empty. */
step('the live portfolio\'s owners, one email each: the pulled sheet opens, lists them and saves', async () => {
  const docs = clone(SAMPLE.docs);
  docs.portfolio.objectives.forEach((o) => { const v = RD.ownersOf(o); o.owner = v.length ? String(v[0]) : ''; });
  const s = await boot({ docs: docs, search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  s.eq('owners are one email here', typeof s.c.D.portfolio.objectives.find((o) => o.id === K_.objA).owner, 'string');
  const kr = s.c.D.docs[K_.key].keyResults.find((k) => k.objectiveId === K_.objA && k.trackingType === 'kpi');
  if (s.has('Key results', { tag: 'button' })) s.click('Key results', { tag: 'button' });
  s.click('~' + kr.statement);
  s.click('Add KPI', { within: 'kpi-t:keyResult:' + kr.id });
  s.click('Pulled from other work', ED);
  const b = () => s.vals.pull.build;
  s.ok(!!b() && s.has('Which work', ED), 'the sheet opens');
  s.eq('no view errors', (s.c._vmErrors || []).length, 0);
  const owners = b().owner.opts.map((x) => x.v).filter(Boolean);
  s.ok(owners.indexOf('maya@celadyne.com') >= 0 && owners.indexOf('sam@celadyne.com') >= 0, 'owners from both apps are listed (' + owners.length + ')');
  s.type('Owner', 'maya@celadyne.com', ED);
  s.type('Average, name', 'Average of Maya\'s objectives', ED);
  s.click('Add KPI', ED);
  await saveNow(s);
  s.eq('written: this app\'s document only', B.puts().map((x) => x.id), [K_.key]);
  const k = (B.doc(K_.key).kpis || []).find((x) => x.name === 'Average of Maya\'s objectives');
  s.eq('saved with her as the owner', k ? k.pull.scope.owner : null, 'maya@celadyne.com');
  s.clean('owners held as one email');
});

step('offline while saving: kept here, Try again saves', async () => {
  const s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  B.once({ method: 'PUT', path: '/state/' + K_.key, offline: true });
  s.click('End objective', { within: 'objective-head' });
  s.click('End objective', { within: 'Editor' });
  await saveNow(s);
  s.eq('offline', [s.c.state.sim.offline, s.c.state.save.state], [true, 'offline']);
  s.ok(s.has('You are offline. Changes are kept here and save when you are back online.'), 'offline banner');
  s.expect('Offline, changes kept here');
  settings(s);
  s.expect('Offline');
  s.expect('Unsaved changes in 1 document.');
  const n = B.gets('portfolio').length;
  s.click('Load from the broker');
  s.expect('You are offline with unsaved changes in 1 document. They save when the connection returns; load again after that.');
  await settle(s);
  s.eq('offline: no reload, the change is kept', [B.gets('portfolio').length, s.ns.NET.info(s.c).pending, s.c.ctx.loaded], [n, 1, true]);
  closeSheets(s);
  s.click('Try now', { within: 'offline' });
  await settle(s);
  s.eq('back online and saved', [s.c.state.sim.offline, s.c.state.save.state], [false, 'saved']);
  s.ok(!!RD.objectiveEndState(B.doc(K_.key).objectiveState, K_.objA), 'the change reached the broker');
  s.ok(!s.vals.sh.offline, 'banner gone');
});

step('a refused save (426, 401) keeps the page and says why', async () => {
  let s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  B.once({ method: 'PUT', path: '/state/' + K_.key, status: 426 });
  s.click('End objective', { within: 'objective-head' });
  s.click('End objective', { within: 'Editor' });
  await saveNow(s);
  s.eq('outdated', [banner(s), s.c.state.sh_load, s.c.ctx.loaded], ['This page is out of date. Reload it to keep working.', 'ok', true]);
  s.expect('Not saved: reload this page.');
  s = await boot({ search: '?objective=' + K_.objA, hub: 'corey@celadyne.com' });
  B.once({ method: 'PUT', path: '/state/' + K_.key, status: 401 });
  s.click('End objective', { within: 'objective-head' });
  s.click('End objective', { within: 'Editor' });
  await saveNow(s);
  s.eq('401 on save', [banner(s), s.c.state.sh_load], ['The broker didn’t accept the token (401). Check it in Settings.', 'ok']);
  s.ok(s.has('End objective', { within: 'objective-head' }) || s.has('Reopen'), 'the page is still there');
  settings(s);
  s.click('Load from the broker');
  await settle(s);
  s.eq('a good load clears the load message', banner(s), '');
});

/* ------------------------------------------------------------------------ 6. Settings and links */
step('Settings: no simulations; the real broker, read-only preview, links and Hub sign-in', async () => {
  let s = await boot({ hub: 'corey@celadyne.com' });
  settings(s);
  ['Go offline', 'Back online', 'Back online after a teammate saved', 'Receive a teammate\'s change', 'Simulate a failed load', 'Simulate a missing portfolio', 'Restore the sample data', 'Reload from the broker']
    .forEach((t) => s.ok(!s.has(t), 'no "' + t + '"'));
  ['Sample data', 'Sync'].forEach((t) => s.ok(!s.has(t, { tag: 'h3' }), 'no ' + t + ' section'));
  const vm = s.vals.sh.settings;
  s.eq('no simulation in the view model either', [vm.sync, vm.reset, vm.simFail, vm.simNoPortfolio], [null, null, null, null]);
  s.ok(!/sample data|prototype|simulat/i.test(textOf(s.find('Editor'))), 'no sample or simulation wording');
  s.expect('Your theme and broker token stay in this browser.');
  s.ok(s.has('Load from the broker') && s.has('Open a link') && s.has('Preview the read-only view'), 'real controls');
  const tok = s.find('Broker token', { tag: 'input' });
  s.eq('password field, empty', [tok.attrs.type, tok.attrs.value], ['password', '']);
  s.expect('A token is saved in this browser.');
  s.expect('Connected');
  s.expect('Last loaded just now.');
  s.expect('No unsaved changes.');
  s.expect('Build: ');
  const hub = s.vals.sh.settings.hub;
  s.eq('fixed picker', [hub.fixed, hub.value], [true, 'corey@celadyne.com']);
  s.ok(/^From your Hub sign-in \(corey@celadyne\.com\)\..* Kanban Done-column choices follow you to any device\.$/.test(hub.hint), hub.hint);
  s.eq('plan note', hub.planNote, 'You can change the plan in Planning.');
  s.click('Dark');
  s.eq('theme kept', W.localStorage.getItem('rd_theme'), 'dark');
  s.eq('the preview can be switched here', s.find('Preview the read-only view', { tag: 'input' }).attrs.disabled, false);
  s.expect('The view a link with ?readonly opens: nothing saves and editing controls are hidden.');
  s.check('Preview the read-only view', true);
  s.eq('read-only preview', s.c.state.ro, true);
  s.check('Preview the read-only view', false);
  s.clean('settings');
  s = await boot({});
  settings(s);
  const h2 = s.vals.sh.settings.hub;
  s.eq('signed out', [h2.fixed, h2.value, h2.hint], [true, '', 'Sign in to the Hub, then reload this page. Done-column choices are kept in this browser only.']);
  s.ok(/^Planning is view only for you: the plan is changed by the CTO and CEO \(.+\)\.$/.test(h2.planNote), h2.planNote);
  s.clean('settings, signed out');
});

step('Open a link: a real fresh load at that address; Copy link unchanged', async () => {
  const s = await boot({ search: '?objective=' + K_.objA });
  settings(s);
  s.click('Open a link');
  const app = SALES ? 'sales_app.html' : 'execution_app.html';
  s.eq('starts as this view (Sales: All divisions, so no division)', s.vals.sh.linkSheet.url, app + '?' + (SALES ? '' : 'division=' + K_.objADiv + '&') + 'objective=' + K_.objA);
  s.click('Copy link');
  hasToast(s, 'Link copied.');
  s.click('Clear all', { within: 'Parameters' });
  s.type('~Objective', K_.objB, { within: 'Parameters' });
  s.check('~Read-only', true, { within: 'Parameters' });
  const before = JSON.stringify([sel(s), s.c.state.ro, s.c.state.sh_banner]);
  const n = B.log.length;
  s.click('Open this link');
  s.eq('navigated', navigated, [app + '?objective=' + K_.objB + '&readonly']);
  s.eq('nothing simulated here', JSON.stringify([sel(s), s.c.state.ro, s.c.state.sh_banner]), before);
  s.eq('no request', B.log.length, n);
});

/* ------------------------------------------------------------------------ 6b. views by direct link */
const VIEW_OBJ = SALES ? 'OBJ-BD-2026Q4-01' : 'OBJ-EL-2026Q4-02';
const VIEW_NAME = SALES ? 'Close three utility pilot agreements' : 'Lock Tera 25-30-R5 components';
const APPWORD = SALES ? 'Sales' : 'Execution';
const APPFILE = SALES ? 'sales_app.html' : 'execution_app.html';
const PAGEBASE = 'https://celadynestaller.github.io/CeladyneHQ/';
const VIEW_KR = (SAMPLE.docs[K_.key].keyResults || []).filter((k) => k.objectiveId === VIEW_OBJ).map((k) => k.id);
const viewSide = (s) => s.has((el) => el.tag === 'aside' && el.attrs['aria-label'] === 'Navigation');
const viewTabs = (s) => s.has((el) => el.attrs['aria-label'] === 'Objective sections');
const pill = (s) => { const p = s.all((el) => el.attrs['data-k'] === 'view-status')[0]; return p ? textOf(p) : ''; };
/* a view page's top label (round 2, October 21): its breadcrumb, app / unit / division / quarter / view */
const vcrumb = (s) => { const n = s.all((el) => el.tag === 'nav', { within: 'view-top' })[0]; return n ? textOf(n) : ''; };
const vhead = (s) => s.has((el) => el.attrs['data-k'] === 'objective-head');
const reviewLink = (name) => (el) => el.tag === 'button' && /\breview-link\b/.test(el.attrs.class || '') && textOf(el).indexOf(name) >= 0;
function catchOpens() { const opened = []; W.open = (u, t, f) => { opened.push([String(u), t, f]); return null; }; return opened; }
function catchCopies() { const copied = []; W.navigator.clipboard.writeText = (t) => { copied.push(String(t)); return { then(ok) { if (ok) ok(); return this; } }; }; return copied; }

step('?view= opens a view page from its first frame; its tab title names it; the remembered division stays', async () => {
  const s = page({ search: '?objective=' + VIEW_OBJ + '&view=krs', storage: { rd_division: K_.first } });
  s.eq('a view page before anything loads', [s.c.state.view, s.c.state.tab, viewSide(s), viewTabs(s)], ['krs', 'krs', false, false]);
  s.ok(s.has((el) => el.attrs['data-k'] === 'empty') && s.see('Loading…'), 'Loading…');
  s.eq('the top label from the first frame', vcrumb(s), APPWORD + ' / Loading… / Key results');
  s.ok(!vhead(s), 'no head until the objective loads');
  s.ok(!/Saved/.test(pill(s)) && pill(s).includes('Open in ' + APPWORD), 'no save state before a load: ' + pill(s));
  s.c.componentDidMount();
  await settle(s);
  s.eq('loaded at its objective', [s.c.net.loaded, s.c.ctx.objId, s.c.ctx.view], [true, VIEW_OBJ, 'krs']);
  s.ok(!viewSide(s) && !viewTabs(s), 'no sidebar or tabs');
  s.ok(vhead(s) && s.see(VIEW_NAME), 'the objective head');
  const o = s.c.ctx.obj;
  s.ok(/ \/ Key results$/.test(vcrumb(s)) && vcrumb(s).indexOf(s.c.ctx.div.name + ' / ') > 0, 'the top label: ' + vcrumb(s));
  s.eq('the Key results panel\'s facts', s.vals.sh.head.facts.map((f) => f.label), ['Key results', 'On pace', 'KPIs', 'Milestone steps']);
  s.eq('as many key results as the broker\'s document', s.vals.sh.head.facts[0].value, String((B.doc(K_.key).keyResults || []).filter((k) => k.objectiveId === o.id).length));
  s.ok(!s.has('End objective'), 'End objective stays on the Overview view');
  s.ok(s.has((el) => el.attrs['data-k'] === 'kr-panel'), 'the Key results panel');
  s.eq('the tab title', global.document.title, 'Key results – ' + VIEW_NAME);
  s.eq('the remembered division is left alone', W.localStorage.getItem('rd_division'), K_.first);
  s.ok(/Saved/.test(pill(s)), 'the top label\'s save state: ' + pill(s));
  s.eq('no message', banner(s), '');
  s.clean('live view');
});

step('?readonly view: nothing to edit, nothing saved; ?item= highlights its item, then lets go', async () => {
  const kr = VIEW_KR[0];
  const s = await boot({ search: '?objective=' + VIEW_OBJ + '&view=krs&readonly&item=' + kr });
  s.eq('read-only', [s.c.state.ro, s.c.ctx.view], [true, 'krs']);
  s.ok(!s.has('Add key result'), 'no Add key result');
  s.ok(pill(s).includes('Read-only') && !/Saved/.test(pill(s)), 'the top label says Read-only: ' + pill(s));
  s.eq('the key result highlighted and open', [s.c.state.kr_focus, !!(s.c.state.kr_open || {})[kr]], [kr, true]);
  s.flush(9000);
  s.eq('then the highlight goes', s.c.state.kr_focus, '');
  await saveNow(s);
  s.eq('nothing written', B.puts().length, 0);
  const s2 = await boot({ search: '?objective=' + VIEW_OBJ + '&view=overview&item=NOT-AN-ITEM' });
  s2.eq('an item that isn\'t there is ignored', [s2.c.ctx.view, s2.c.ctx.objId, s2.c.state.kr_focus || '', s2.c.state.gates_focus || ''], ['overview', VIEW_OBJ, '', '']);
  s2.ok(s2.has((el) => el.attrs['data-k'] === 'objective-head') && s2.has((el) => el.attrs['data-k'] === 'review'), 'the Overview view: head and review');
  s2.eq('its title', global.document.title, 'Overview – ' + VIEW_NAME);
});

step('an editable view saves through the broker', async () => {
  const s = await boot({ search: '?objective=' + VIEW_OBJ + '&view=gates', hub: 'corey@celadyne.com' });
  s.click((el) => el.on.onClick && /^Chained: /.test(el.attrs['aria-label'] || ''));
  await saveNow(s);
  const puts = B.puts(K_.key);
  s.eq('one PUT of this division\'s document, from this page', [puts.length, puts[0] && puts[0].body && puts[0].body.client], [1, 'calm-2']);
  s.eq('the workstream is independent on the broker', B.doc(K_.key).stageGateSets.find((x) => x.objectiveId === VIEW_OBJ).chained, false);
  s.ok(/Saved/.test(pill(s)), 'the top label: ' + pill(s));
  s.eq('the Stage-gates panel', s.vals.sh.head.facts.map((f) => f.label), ['Stage-gates', 'Gate health', 'Next gate', 'Schedule', 'RAID log']);
});

step('links from a live view open new browser tabs at whole addresses', async () => {
  const s = await boot({ search: '?objective=' + VIEW_OBJ + '&view=overview&readonly' });
  const opened = catchOpens();
  const kr = s.vals.review.groups.find((g) => g.label === 'Key results').rows.find((r) => r.isRow && r.hasLink);
  const krId = kr.k.replace(/^review:/, '');
  s.click(reviewLink(kr.name));
  s.eq('a review row: its own view, the item, read-only, in a new tab', opened[0], [PAGEBASE + APPFILE + '?objective=' + VIEW_OBJ + '&view=krs&item=' + krId + '&readonly', '_blank', 'noopener']);
  s.eq('this page stays as it is', [s.c.state.view, s.c.state.kr_focus || ''], ['overview', '']);
  s.click((el) => el.on.onClick && /\bshl-vopen\b/.test(el.attrs.class || ''));
  s.eq('"Open in ' + APPWORD + '": the whole app at this objective', opened[1][0], PAGEBASE + APPFILE + '?objective=' + VIEW_OBJ + '&readonly');
  if (SALES) s.eq('Sales: no Current step, so no link to Experiments (gone November 3)', s.has('Open experiments'), false);
  else {
    s.click('Open experiments');
    s.eq('Current step: the app\'s Experiments tab', opened[2][0], PAGEBASE + APPFILE + '?objective=' + VIEW_OBJ + '&tab=exp&readonly');
  }
  W.open = () => null;
});

step('Sales: a live link naming the Experiments tab opens the Overview; Execution opens the tab', async () => {
  const s = await boot({ search: '?objective=' + VIEW_OBJ + '&tab=exp' });
  s.eq(SALES ? 'Sales: the Overview (no Experiments tab since November 3)' : 'Execution: the Experiments tab', [s.c.state.view, s.c.state.tab, s.c.ctx.objId], ['', SALES ? 'overview' : 'exp', VIEW_OBJ]);
  s.eq('the tabs', s.vals.sh.tabs.map((t) => t.id), ['overview', 'krs', 'gates', 'kanban'].concat(SALES ? ['orders'] : [], ['risks'], SALES ? [] : ['exp']));   // Orders (November 9): Sales' objective takes orders; this Execution one delivers none
});

step('the whole app: ?tab= opens a tab; "Link to this view" copies the whole address and opens a new tab', async () => {
  const s = await boot({ search: '?objective=' + VIEW_OBJ + '&tab=kanban' });
  s.eq('?tab= opens the app on that tab', [s.c.state.view, s.c.state.tab, s.c.ctx.objId], ['', 'kanban', VIEW_OBJ]);
  const opened = catchOpens(), copied = catchCopies();
  s.click('~Link to this view');
  s.click('Read-only', { within: 'What the link allows' });
  s.click('Copy link');
  s.eq('copied', copied, [PAGEBASE + APPFILE + '?objective=' + VIEW_OBJ + '&view=kanban&readonly']);
  hasToast(s, 'Link copied.');
  s.click('Open in a new tab');
  s.eq('opened', opened, [[PAGEBASE + APPFILE + '?objective=' + VIEW_OBJ + '&view=kanban&readonly', '_blank', 'noopener']]);
  s.eq('this page stays the whole app', [s.c.state.view, s.c.state.tab, viewSide(s)], ['', 'kanban', true]);
  const s2 = await boot({ search: '?tab=risks', session: { 'celadyne-calm-open': JSON.stringify({ app: APPNAME, objective: K_.objB, tab: 'krs' }) } });
  s2.eq('a link\'s ?tab= wins over a hand-off\'s', [s2.c.ctx.objId, s2.c.state.tab], [K_.objB, 'risks']);
  W.open = () => null;
});

step('a view link whose objective isn\'t here: a message, never another objective', async () => {
  let s = await boot({ search: '?objective=OBJ-NOPE-1&view=overview' });
  const opened = catchOpens();
  s.eq('nothing shown in its place', [s.c.ctx.obj, s.c.state.sh_viewMissing, s.c.ctx.view], [null, 'OBJ-NOPE-1', 'overview']);
  s.expect('There is no objective OBJ-NOPE-1 in ' + APPWORD + ', so this view has nothing to show. The link may be out of date.');
  s.ok(!s.has((el) => el.attrs['data-k'] === 'objective-head') && !viewSide(s), 'no head, no sidebar');
  s.eq('the top label names no division for it', vcrumb(s), APPWORD + ' / Overview');
  s.eq('its title', global.document.title, 'Overview – ' + APPWORD);
  s.click('Open ' + APPWORD);
  s.eq('the way into the app', opened.map((x) => x[0]), [PAGEBASE + APPFILE]);
  s = await boot({ search: '?objective=' + K_.wrongObj + '&view=krs' });
  s.eq('an objective of the other app: the same', [s.c.ctx.obj, s.c.state.sh_viewMissing], [null, K_.wrongObj]);
  s.clean('missing objective');
  W.open = () => null;
});

step('a view page with no token or a refused one: what to do, without Settings to point at', async () => {
  let s = await boot({ token: null, search: '?objective=' + VIEW_OBJ + '&view=kanban' });
  const msg = 'No broker token in this browser yet. Open ' + APPWORD + ' from the Hub once, then reload this page.';
  s.eq('not loaded', s.c.state.sh_load, 'notoken');
  s.eq('the banner', banner(s), msg);
  s.expect('Not loaded. ' + msg);
  s.ok(s.has('Open ' + APPWORD), 'and the way into the app');
  s = await boot({ search: '?objective=' + VIEW_OBJ + '&view=kanban', storage: { rd_broker_token: 'not-the-token' } });
  s.eq('a refused token', banner(s), 'The broker didn’t accept this browser’s token (401). Open ' + APPWORD + ' to check it in Settings, then reload this page.');
  s = page({ search: '?objective=' + VIEW_OBJ + '&view=kanban' });
  B.once({ method: 'GET', path: '/state/portfolio', status: 500 });
  s.c.componentDidMount();
  await settle(s);
  s.eq('a server error', banner(s), 'Load failed (500). Reload the page to try again.');
  s = await boot({ token: null, search: '?token=' + TOKEN + '&objective=' + VIEW_OBJ + '&view=kanban' });
  s.eq('an embed\'s ?token= is taken as usual, and the view loads', [W.localStorage.getItem('rd_broker_token'), s.c.net.loaded, s.c.ctx.view, s.c.ctx.objId], [TOKEN, true, 'kanban', VIEW_OBJ]);
  s.ok(W.location.href.indexOf('token') < 0, 'removed from the address bar');
});

/* ------------------------------------------------------------------------ 7. Sales: recover stranded data */
if (SALES) {
  const SRC = 'BIZ-DIV-PT', MINE = 'BIZ-DIV-BD', OBJ = 'OBJ-BD-2027Q1-01';
  const cnt = (d) => RD.objectivePayloadCounts(d || {}, OBJ);
  const ZERO = { keyResults: 0, kpis: 0, stageGates: 0, tasks: 0, boards: 0, risks: 0, raid: 0 };
  const plus = (a, b) => { const o = {}; Object.keys(a).forEach((k) => { o[k] = a[k] + b[k]; }); return o; };
  async function openRecover(o) {
    const s = await boot(Object.assign({ search: '?division=DIV-BD' }, o || {}));
    settings(s);
    s.click('Recover stranded execution data');
    return s;
  }
  step('Sales recover: this division first, then the source', async () => {
    const s = await openRecover();
    s.expect('1 key result, 1 KPI, 1 stage-gate and 1 task stranded in Partnerships');
    const here0 = cnt(B.doc(MINE)), there0 = cnt(B.doc(SRC));
    const srcEtag = B.state[SRC].etag, mineEtag = B.state[MINE].etag;
    const n0 = B.log.length;
    s.click('Move it all here');
    s.expect('Moving…');
    await settle(s);
    const calls = B.log.slice(n0).filter((x) => !x.version);
    const at = (m, id) => calls.findIndex((x) => x.method === m && x.id === id);
    s.ok(at('GET', SRC) >= 0 && at('GET', SRC) < at('PUT', MINE) && at('PUT', MINE) < at('PUT', SRC), 'fresh read, then this division, then the source: ' + calls.map((x) => x.method + ' ' + x.id).join(', '));
    const pm = calls[at('PUT', MINE)], ps = calls[at('PUT', SRC)];
    s.eq('If-Match: registered etag here, the fresh read\'s etag there', [pm.ifMatch, ps.ifMatch], [mineEtag, srcEtag]);
    s.eq('client', [pm.body.client, ps.body.client], ['calm-2', 'calm-2']);
    s.eq('moved here on the broker (nothing lost or doubled)', cnt(B.doc(MINE)), plus(here0, there0));
    s.eq('gone from the source on the broker', cnt(B.doc(SRC)), ZERO);
    s.ok(B.doc(MINE).kpiUpdates.some((u) => u.id === 'UPD-HL-1') && !B.doc(SRC).kpiUpdates.some((u) => u.id === 'UPD-HL-1'), 'the reading moved with its KPI');
    s.eq('the page has both documents as the broker has them', [cnt(s.c.D.docs[MINE]), cnt(s.c.D.docs[SRC])], [plus(here0, there0), ZERO]);
    s.eq('registered etags', [s.c.net.reg[MINE].etag, s.c.net.reg[SRC].etag], [B.state[MINE].etag, B.state[SRC].etag]);
    s.expect('1 objective recovered.');
    s.expect('Recovered from Partnerships.');
    hasToast(s, '1 objective recovered.');
    await saveNow(s);
    s.eq('two writes in all', B.puts().length, 2);
    s.click('Recover stranded execution data');
    s.expect('No stranded execution data found for this division’s objectives.');
    s.clean('recovered');
  });
  step('Sales recover: an objective\'s RAID log alone is found and moved, its numbering with it (December 5)', async () => {
    const OBJ2 = 'OBJ-BD-2026Q4-01';
    const docs = JSON.parse(JSON.stringify(SAMPLE.docs));
    docs[SRC].assumptions = (docs[SRC].assumptions || []).concat([{ aid: 'a_stray_7', objectiveId: OBJ2, no: 7, text: 'Left behind', status: 'check' }]);
    docs[SRC].raidSeq = Object.assign({}, docs[SRC].raidSeq || {}, { [OBJ2]: { a: 7 } });
    const s = await openRecover({ docs: docs });
    s.expect('1 RAID log item stranded in Partnerships');
    s.click('Move it all here');
    await settle(s);
    s.expect('2 objectives recovered.');
    const mine = B.doc(MINE), src = B.doc(SRC);
    s.eq('moved here on the broker, numbered on; gone from the source', [mine.assumptions.some((a) => a.aid === 'a_stray_7'), mine.raidSeq[OBJ2], src.assumptions.some((a) => a.aid === 'a_stray_7'), OBJ2 in (src.raidSeq || {})], [true, { a: 7, i: 2, d: 2 }, false, false]);
    s.clean('the RAID log recovered');
  });
  step('Sales recover: a refused write here never touches the source', async () => {
    const s = await openRecover();
    const there0 = cnt(B.doc(SRC)), srcEtag = B.state[SRC].etag;
    /* another editor saves Business Development while the move reads the source */
    B.once({ method: 'GET', path: '/state/' + SRC, before: () => { const d = B.doc(MINE); d.tasks = (d.tasks || []).concat([{ id: 'TSK-ELSEWHERE-1', objectiveId: K_.objA, name: 'Added elsewhere', plannedStart: null, plannedEnd: null, percentComplete: 0, actualStart: null, actualEnd: null }]); B.put(MINE, d); } });
    const n0 = B.log.length;
    s.click('Move it all here');
    await settle(s);
    const puts = B.log.slice(n0).filter((x) => x.method === 'PUT');
    s.eq('one refused write here, none to the source', puts.map((x) => x.id), [MINE]);
    s.eq('the source is untouched', [cnt(B.doc(SRC)), B.state[SRC].etag], [there0, srcEtag]);
    s.eq('the page\'s copy too', cnt(s.c.D.docs[SRC]), there0);
    s.expect('0 recovered, 1 failed — reopen to retry.');
    s.expect('Not moved (another editor saved first). Reopen to retry.');
    hasToast(s, '0 recovered, 1 failed — reopen to retry.');
    /* the poll brings their change in; then the retry works */
    await s.ns.NET.poll(s.c);
    await settle(s);
    s.ok(s.c.D.docs[MINE].tasks.some((t) => t.id === 'TSK-ELSEWHERE-1'), 'their change arrived');
    s.click('Recover stranded execution data');
    s.click('Move it all here');
    await settle(s);
    s.expect('1 objective recovered.');
    s.ok(B.doc(MINE).tasks.some((t) => t.id === 'TSK-ELSEWHERE-1'), 'their change kept');
    s.eq('moved', cnt(B.doc(SRC)), ZERO);
  });
  step('Sales recover: offline here, nothing written anywhere', async () => {
    const s = await openRecover();
    const there0 = cnt(B.doc(SRC));
    B.once({ method: 'PUT', path: '/state/' + MINE, offline: true });
    const n0 = B.log.length;
    s.click('Move it all here');
    await settle(s);
    s.eq('no write reached the broker', B.log.slice(n0).filter((x) => x.method === 'PUT').map((x) => x.id), [MINE]);
    s.eq('the source is untouched', cnt(B.doc(SRC)), there0);
    s.expect('Not moved (couldn’t reach the broker). Reopen to retry.');
  });
  step('Sales recover: the source write fails, so the data is in both and a second scan tidies up', async () => {
    const s = await openRecover();
    const here0 = cnt(B.doc(MINE)), there0 = cnt(B.doc(SRC));
    B.once({ method: 'PUT', path: '/state/' + SRC, status: 412 });
    s.click('Move it all here');
    await settle(s);
    s.eq('here on the broker', cnt(B.doc(MINE)), plus(here0, there0));
    s.eq('still in the source', cnt(B.doc(SRC)), there0);
    s.expect('1 objective recovered. Moved here, but still in Partnerships: scan again to tidy up.');
    s.expect('Moved here, but still in Partnerships (another editor saved first): scan again to tidy up.');
    s.click('Recover stranded execution data');
    s.expect('1 key result, 1 KPI, 1 stage-gate and 1 task stranded in Partnerships');
    s.click('Move it all here');
    await settle(s);
    s.eq('not doubled here', cnt(B.doc(MINE)), plus(here0, there0));
    s.eq('the source is tidy', cnt(B.doc(SRC)), ZERO);
    s.expect('1 objective recovered.');
  });
  step('Sales recover: scanning works in read-only, moving is blocked', async () => {
    const s = await openRecover({ search: '?division=DIV-BD&readonly' });
    s.expect('Read-only view: moving is disabled.');
    s.ok(!s.has('Move it all here'), 'no move button');
    s.vals.sh.settings.recover.move();
    s.render();
    hasToast(s, 'Read-only view — editing is disabled.');
    await settle(s);
    s.eq('nothing written', B.puts().length, 0);
  });
  /* All divisions (decided October 16): every business division is scanned and each objective's data goes to
     the division it belongs to now, its document written before the source's, one objective at a time */
  const PT_OBJ = 'OBJ-PT-2026Q4-01';
  function docsTwoWays() {
    const docs = clone(SAMPLE.docs);
    docs.portfolio.objectives.push({ id: PT_OBJ, divisionId: 'DIV-PT', initiativeId: null, quarter: '2026Q4', statement: 'Sign two channel partners', owner: ['ken@celadyne.com'], plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-18'), milestoneIds: [], productId: null, modelId: null, order: 1 });
    docs[MINE].keyResults.push({ id: 'KR-PT-2026Q4-01-9', objectiveId: PT_OBJ, statement: 'Stranded partner key result', trackingType: 'percentage', progress: 10 });
    return docs;
  }
  step('Sales recover in All divisions: every division scanned, each objective to its own division', async () => {
    const s = await boot({ docs: docsTwoWays() });
    s.eq('All divisions', s.c.state.divAll, true);
    settings(s);
    s.expect('This scans every business division and moves any stranded execution data to the division its objective belongs to now.');
    s.click('Recover stranded execution data');
    s.eq('a row per objective, naming where it goes', s.vals.sh.settings.recover.rows.map((r) => r.name + ': ' + r.text), [
      'Build the Q1 hydrogen-hub pipeline: 1 key result, 1 KPI, 1 stage-gate and 1 task stranded in Partnerships; it moves to Business Development',
      'Sign two channel partners: 1 key result stranded in Business Development; it moves to Partnerships'
    ]);
    const hub0 = plus(cnt(B.doc(MINE)), cnt(B.doc(SRC)));
    const n0 = B.log.length;
    s.click('Move it all');
    await settle(s, 40);
    const calls = B.log.slice(n0).filter((x) => !x.version && /^BIZ-/.test(x.id || '')).map((x) => x.method + ' ' + x.id);
    s.eq('each objective: a fresh read of its source, its own division, then the source', calls, ['GET ' + SRC, 'PUT ' + MINE, 'PUT ' + SRC, 'GET ' + MINE, 'PUT ' + SRC, 'PUT ' + MINE]);
    s.eq('the hub pipeline\'s data in Business Development only', [cnt(B.doc(MINE)), cnt(B.doc(SRC))], [hub0, ZERO]);
    s.eq('the partner key result in Partnerships only', [B.doc(MINE).keyResults.some((k) => k.id === 'KR-PT-2026Q4-01-9'), B.doc(SRC).keyResults.some((k) => k.id === 'KR-PT-2026Q4-01-9')], [false, true]);
    s.expect('2 objectives recovered.');
    s.expect('Recovered from Partnerships.');
    s.expect('Recovered from Business Development.');
    s.click('Recover stranded execution data');
    s.expect('No stranded execution data found for any business division’s objectives.');
    s.clean('recovered both ways');
  });
  step('Sales recover in All divisions: a source write that fails says where the data went', async () => {
    const s = await boot({ docs: docsTwoWays() });
    settings(s);
    s.click('Recover stranded execution data');
    B.once({ method: 'PUT', path: '/state/' + SRC, status: 412 });
    s.click('Move it all');
    await settle(s, 40);
    s.expect('2 objectives recovered. Moved, but still in Partnerships: scan again to tidy up.');
    s.expect('Moved to Business Development, but still in Partnerships (another editor saved first): scan again to tidy up.');
    s.ok(B.doc(SRC).keyResults.some((k) => k.id === 'KR-PT-2026Q4-01-9'), 'the second objective still moved');
  });
} else {
  step('Execution has no recovery', async () => {
    const s = await boot({});
    settings(s);
    s.ok(!s.has('Recover stranded execution data') && !s.has('Maintenance'), 'no Maintenance');
  });
}

/* ------------------------------------------------------------------------ customer orders (November 9) */
/* the shared Orders document: Sales and Execution both write it, whole-document PUTs like the others; a 412
   merges field by field (ORD.merge), and two orders added at once get different numbers */
const ORD_OBJ = SALES ? 'OBJ-BD-2026Q4-01' : 'OBJ-EL-2026Q4-01';
const ordersOf = (doc) => Object.values((doc && doc.orders) || {});
async function ordersPage() {
  return boot(SALES ? { search: '?objective=' + ORD_OBJ + '&tab=orders', hub: 'sam@celadyne.com', role: 'lead' } : { search: '?objective=' + ORD_OBJ + '&tab=orders', hub: 'toru@celadyne.com', role: 'lead' });
}
/* this app's change: Sales adds an order, Execution answers PO-1043 */
function ordersChange(s) {
  if (SALES) {
    s.click('Add order');
    s.type('Customer', 'Bluefin Hydrogen', ED);
    s.type('Line 1 product', 'PRD-EL-1', ED);
    s.type('Line 1 quantity', '1', ED);
    s.type('Line 1 unit price', '93000', ED);
    s.click('Tentative', { within: 'How firm is the date' });
    s.click('Add order', ED);
    return;
  }
  s.click('Open PO-1043, Ridgeline Power');
  s.click('Answer', { within: 'Technical agreement' });
  s.click('Record agreement');
}
step('orders: a change is saved to the Orders document, client calm-2', async () => {
  const s = await ordersPage();
  s.eq('the Orders tab, from the link', [s.c.ctx.objId, s.c.ctx.tab], [ORD_OBJ, 'orders']);
  const etag0 = B.state.orders.etag;
  ordersChange(s);
  await saveNow(s);
  const puts = B.puts('orders');
  s.eq('one write, If-Match the loaded etag, client calm-2', [puts.length, puts[0] && puts[0].ifMatch, puts[0] && puts[0].body.client], [1, etag0, 'calm-2']);
  const mine = SALES ? ordersOf(B.doc('orders')).find((o) => o.customer === 'Bluefin Hydrogen') : ordersOf(B.doc('orders')).find((o) => o.no === 1043);
  s.ok(SALES ? !!mine && mine.no === 1044 : !!(mine && mine.agreement && mine.agreement.by === 'toru@celadyne.com'), 'the broker has it');
  /* Execution's answer also makes the order's gates in the delivering objective's document (Patch 2, November 9) */
  s.eq(SALES ? 'only the Orders document was written' : 'the Orders document and the delivering objective\'s Execution document were written', B.puts().map((x) => x.id).sort(), SALES ? ['orders'] : ['EXEC-DIV-EL', 'orders']);
  if (!SALES) {
    const ex = B.doc('EXEC-DIV-EL');
    s.eq('the broker has the gates bound to PO-1043, each saved once', [(ex.stageGates || []).filter((g) => g.orderId === mine.id).map((g) => g.name), B.puts('EXEC-DIV-EL').length], [['Technical agreement', 'Built and tested', 'Shipped'], 1]);
  }
  s.eq('saved', s.c.state.save.state, 'saved');
  s.clean('after saving an order change');
});
step('orders: another editor saved first (412): merged field by field and saved again', async () => {
  const s = await ordersPage();
  const theirs = B.doc('orders');
  /* the other editor: Sales took PO-1044 for another customer, and added a file to PO-1043 */
  const t43 = ordersOf(theirs).find((o) => o.no === 1043);
  t43.files = (t43.files || []).concat([{ id: 'f-theirs', name: 'Ridgeline-spec-rev-C.pdf', url: 'https://example.com/rev-c.pdf' }]);
  const base = ordersOf(theirs).find((o) => o.no === 1038);
  theirs.orders['ord-theirs'] = Object.assign(JSON.parse(JSON.stringify(base)), { id: 'ord-theirs', no: 1044, customer: 'Juniper Grid', history: [] });
  theirs.seq = 1044;
  B.put('orders', theirs);
  ordersChange(s);
  await saveNow(s);
  await saveNow(s);
  const puts = B.puts('orders');
  s.eq('refused once, then saved merged', puts.length, 2);
  const got = B.doc('orders');
  const o43 = ordersOf(got).find((o) => o.no === 1043);
  s.ok(o43.files.some((f) => f.id === 'f-theirs'), 'their file on PO-1043 is kept');
  s.ok(ordersOf(got).some((o) => o.customer === 'Juniper Grid' && o.no === 1044), 'their PO-1044 is kept');
  if (SALES) {
    const mine = ordersOf(got).find((o) => o.customer === 'Bluefin Hydrogen');
    s.eq('this page\'s new order moves to the next number', [mine && mine.no, got.seq], [1045, 1045]);
    s.ok(toasts(s).some((t) => /PO-1044 is now PO-1045: another order took its number\./.test(t)), 'and says so');
  } else {
    s.eq('this page\'s answer is kept', o43.agreement && o43.agreement.by, 'toru@celadyne.com');
    s.eq('nothing to say (December 21)', [notes(s), toasts(s).filter((t) => /merged|another editor/i.test(t))], [[], []]);
  }
  s.eq('the page has the merged document', JSON.stringify(s.c.D.orders), JSON.stringify(got));
  s.clean('after the merge');
});
step('orders: a broker without ORDERS_BIN says so on the save', async () => {
  const s = await ordersPage();
  B.once({ method: 'PUT', path: '/state/orders', status: 500, body: { detail: "no bin id configured for doc 'orders' — set env var ORDERS_BIN" } });
  ordersChange(s);
  await saveNow(s);
  s.eq('the save state names the missing variable', [s.c.state.save.state, s.c.state.save.why], ['error', 'Orders not saved: the broker has no ORDERS_BIN yet.']);
  s.ok(!s.c.state.sim.offline, 'not reported as offline');
});
step('orders: a broker with no Orders document yet: the page starts one, the first save creates it', async () => {
  const docs = Object.assign({}, SAMPLE.docs);
  delete docs.orders;
  const s = await boot(Object.assign({ docs: docs }, SALES ? { search: '?objective=' + ORD_OBJ + '&tab=orders', hub: 'sam@celadyne.com', role: 'lead' } : { search: '?objective=' + ORD_OBJ + '&tab=orders', hub: 'toru@celadyne.com', role: 'lead' }));
  s.eq('a blank document with the three processes (System with site acceptance since Patch 3)', [Object.keys(s.c.D.orders.processes).sort(), ordersOf(s.c.D.orders).length], [['built-to-order', 'from-stock', 'system'], 0]);
  s.eq('nothing written on load', B.puts().length, 0);
  s.eq('an empty tab says so', s.vals.ord.tab.emptyText, SALES ? 'No orders yet. Add the first one when a PO arrives.' : 'No orders yet. They appear here when Sales adds an order this objective delivers.');
  if (SALES) {
    ordersChange(s);
    await saveNow(s);
    const put = B.puts('orders')[0];
    s.eq('created with If-Match "0", numbered PO-1001', [put && put.ifMatch, ordersOf(B.doc('orders')).map((o) => o.no)], ['0', [1001]]);
  }
});

/* ------------------------------------------------------------------------ usage counts (kit/usage.js, November 30) */
/* a document whose listeners can be driven: pointer, keys, hiding the page */
function usageDoc() {
  const ls = {};
  return { visibilityState: 'visible', ls: ls,
    addEventListener(t, fn) { (ls[t] = ls[t] || []).push(fn); },
    removeEventListener(t, fn) { ls[t] = (ls[t] || []).filter((f) => f !== fn); },
    fire(t) { (ls[t] || []).slice().forEach((f) => f({ type: t })); } };
}
const usagePosts = () => B.log.filter((x) => x.method === 'POST' && x.path === '/usage');
const localDay = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

step('usage: the page counts its opening, tabs, sheets, saves and active minutes, and sends code names only to POST /usage', async () => {
  const before = global.document;
  const D = usageDoc();
  global.document = D;
  try {
    const s = await boot({ hub: 'corey@celadyne.com', role: 'cto' });
    const U = s.ns.USAGE;
    const base = usagePosts().length;
    const num = (kind, key) => U.peek().counts.filter((c) => c[1] === kind && c[2] === key).reduce((a, c) => a + c[4], 0);
    s.ok(U.peek().on, 'counting once the page is mounted');
    s.eq('the first load: one open', num('open', ''), 1);
    s.eq('the tab it opened on', num('tab', 'overview'), 1);
    s.click('Stage-gates', { within: 'Objective sections' });
    s.eq('a tab chosen: Stage-gates', num('tab', 'gates'), 1);
    s.render();
    s.eq('a render on the same tab counts nothing more', num('tab', 'gates'), 1);
    s.c.openSheet('shell.settings', {}, {});
    s.render();
    s.eq('a sheet, by its kind', num('sheet', 'shell.settings'), 1);
    s.ok(U.peek().counts.some((c) => c[1] === 'sheet' && c[3] === 'gates'), 'with the tab it was opened from');
    closeSheets(s);
    s.c.mutate((d) => { d.portfolio.usageProbe = 1; });
    await saveNow(s);
    s.eq('a save, by its document kind', num('save', 'portfolio'), 1);
    B.once({ method: 'PUT', path: '/state/portfolio', status: 412 });
    s.c.mutate((d) => { d.portfolio.usageProbe = 2; });
    await saveNow(s);
    s.eq('a save someone else got to first, merged and saved: nothing was lost, so nothing is counted as refused (December 21)', num('refused', 'conflict'), 0);
    s.eq('and the merged save counts', num('save', 'portfolio'), 2);
    B.once({ method: 'PUT', path: '/state/portfolio', offline: true });
    s.c.mutate((d) => { d.portfolio.usageProbe = 3; });
    await saveNow(s);
    s.eq('a save with no connection: refused, offline', num('refused', 'offline'), 1);
    D.fire('pointerdown'); D.fire('keydown'); D.fire('scroll');
    s.eq('a click, a key and a scroll in one minute: one active minute', num('active', ''), 1);
    s.eq('nothing sent before a minute has passed', usagePosts().length, base);
    s.advance(60000);
    await settle(s);
    s.eq('a minute after the first count, the counts went (POST /usage)', usagePosts().length, base + 1);
    const first = usagePosts()[base];
    const b = (first && first.body) || {};
    s.eq('who, which app, where, device, client', [b.email, b.app, b.src, b.dev, b.client], ['corey@celadyne.com', APPNAME, 'direct', 'desktop', 'calm-2']);
    s.eq('with the broker token, not kept alive (the page is still open)', [first && first.auth, first && first.keepalive], ['Bearer ' + TOKEN, false]);
    const got = {};
    (b.counts || []).forEach((c) => { got[c[1] + ':' + c[2]] = (got[c[1] + ':' + c[2]] || 0) + c[4]; });
    s.eq('everything counted, in one request', got, { 'open:': 1, 'tab:overview': 1, 'tab:gates': 1, 'sheet:shell.settings': 1, 'save:portfolio': 2, 'refused:offline': 1, 'active:': 1 });
    const kinds = ['open', 'tab', 'sheet', 'save', 'refused', 'active'];
    s.ok((b.counts || []).every((c) => c.length === 5 && /^\d{4}-\d{2}-\d{2}$/.test(c[0]) && kinds.indexOf(c[1]) >= 0 && /^([a-z0-9][a-z0-9._:-]*)?$/.test(c[2]) && /^([a-z0-9][a-z0-9._:-]*)?$/.test(c[3]) && Number.isInteger(c[4]) && c[4] > 0),
      'only days, kinds, code names and counts');
    s.eq('the day is the browser\'s own', (b.counts || [[]])[0][0], localDay(Date.now()));
    const bySlot = {};
    (b.slots || []).forEach((c) => { bySlot[c[1] + ':' + c[2]] = (bySlot[c[1] + ':' + c[2]] || 0) + c[4]; });
    s.eq('the same counts by the quarter hour (December 1)', bySlot, got);
    s.ok((b.slots || []).length > 0 && b.slots.every((c) => c.length === 5 && Number.isInteger(c[0]) && kinds.indexOf(c[1]) >= 0 && Number.isInteger(c[4]) && c[4] > 0),
      'each with its quarter hour, kind, code names and count');
    s.eq('each quarter hour since 1970, UTC: the one each was counted in', [...new Set((b.slots || []).map((c) => c[0]))], [Math.floor((Date.now() - 60000) / 900000)]);
    s.ok(!/OBJ-|KR-|SG-|PO-|Tera|Sawtooth|Ridgeline|Staller/.test(JSON.stringify(b)), 'no objective, key result, gate, order, product, customer or name in it');
    s.eq('nothing waits once sent', U.peek().n, 0);
    D.fire('wheel');
    s.eq('a new minute counts again', num('active', ''), 1);
    s.advance(60000);
    await settle(s);
    s.advance((900000 - (Date.now() % 900000) - 10000 + 900000) % 900000);   // ten seconds before a quarter hour, nothing waiting
    D.fire('wheel');
    const q1 = Math.floor(Date.now() / 900000);
    s.advance(20000);
    D.fire('wheel');
    s.eq('across a quarter hour: one day count, two quarter hours', [U.peek().counts.filter((c) => c[1] === 'active').map((c) => c[4]),
      U.peek().slots.filter((c) => c[1] === 'active').map((c) => [c[0] - q1, c[4]]), U.peek().n], [[2], [[0, 1], [1, 1]], 2]);
    D.visibilityState = 'hidden';
    s.advance(60000);
    await settle(s);
    D.fire('touchstart');
    s.eq('nothing counts while the page is hidden', U.peek().n, 0);
    D.visibilityState = 'visible';

    /* a send that fails changes nothing on the page */
    const saveBefore = s.c.state.save.state, offBefore = !!s.c.state.sim.offline;
    B.once({ method: 'POST', path: '/usage', status: 500 });
    s.click('Kanban', { within: 'Objective sections' });
    s.advance(61000); await settle(s);
    B.once({ method: 'POST', path: '/usage', offline: true });
    s.click('RAID log', { within: 'Objective sections' });
    s.advance(61000); await settle(s);
    s.eq('a refused or lost send: the save state and the connection are as they were', [s.c.state.save.state, !!s.c.state.sim.offline], [saveBefore, offBefore]);
    s.ok(!toasts(s).some((t) => /usage/i.test(t)), 'and nothing is said about it');
    s.eq('a lost batch is dropped, not sent again', U.peek().n, 0);

    /* 200 different counts go at once */
    const n0 = usagePosts().length;
    for (let i = 0; i < 200; i++) U.sheet('probe.' + i);
    await settle(s);
    s.eq('at 200 counts the batch goes without waiting', usagePosts().length, n0 + 1);
    s.eq('with all 200', ((usagePosts()[n0] || {}).body || { counts: [] }).counts.length, 200);
    s.eq('and their 200 quarter hours', (((usagePosts()[n0] || {}).body || {}).slots || []).length, 200);

    /* hiding the page sends what's waiting, kept alive */
    s.click('Overview', { within: 'Objective sections' });
    D.visibilityState = 'hidden';
    D.fire('visibilitychange');
    await settle(s);
    const last = usagePosts()[usagePosts().length - 1];
    s.eq('hidden: sent at once, kept alive', [last.keepalive, (last.body.counts || []).some((c) => c[1] === 'tab' && c[2] === 'overview')], [true, true]);
    D.visibilityState = 'visible';
    s.c.componentWillUnmount();
    s.eq('unmounted: the counter lets go of the page', [U.peek().on, Object.keys(D.ls).filter((t) => D.ls[t].length)], [false, []]);
  } finally {
    global.document = before;
  }
});

step('usage: the minute runs from the first count; an embedded phone page says so; the timing and the edges', async () => {
  const before = global.document;
  const D = usageDoc();
  global.document = D;
  const keep = { top: W.top, self: W.self, matchMedia: W.matchMedia, screen: W.screen, add: W.addEventListener, remove: W.removeEventListener };
  const winL = {};
  W.addEventListener = (t, fn) => { (winL[t] = winL[t] || []).push(fn); };
  W.removeEventListener = (t, fn) => { winL[t] = (winL[t] || []).filter((f) => f !== fn); };
  /* inside a frame (a Confluence embed), on a phone */
  W.self = W; W.top = {};
  W.matchMedia = (q) => ({ matches: /coarse/.test(q) });
  W.screen = { width: 390, height: 844 };
  try {
    const s = await boot({ hub: 'corey@celadyne.com', role: 'cto' });
    const U = s.ns.USAGE;
    const n0 = usagePosts().length;
    const num = (kind, key) => U.peek().counts.filter((c) => c[1] === kind && c[2] === key).reduce((a, c) => a + c[4], 0);
    s.advance(30000);
    D.fire('pointerdown');
    s.advance(31000); await settle(s);
    s.eq('sent a minute after the first count, not the last', usagePosts().length, n0 + 1);
    s.eq('embedded, on a phone', [usagePosts()[n0].body.src, usagePosts()[n0].body.dev], ['embed', 'phone']);
    for (let i = 0; i < 300; i++) U.save('portfolio');
    await settle(s);
    s.eq('one thing counted 300 times waits as one count', [usagePosts().length, U.peek().n], [n0 + 1, 1]);
    s.advance(20000);
    D.fire('visibilitychange');
    await settle(s);
    s.eq('back in view: nothing sent', usagePosts().length, n0 + 1);
    (winL.pagehide || []).forEach((f) => f({ type: 'pagehide' }));
    await settle(s);
    s.eq('leaving the page: sent at once, kept alive', [usagePosts().length, (usagePosts()[n0 + 1] || {}).keepalive], [n0 + 2, true]);
    D.visibilityState = 'hidden'; D.fire('visibilitychange'); await settle(s);
    D.visibilityState = 'visible';
    s.eq('nothing waiting: nothing sent', usagePosts().length, n0 + 2);
    U.sheet('probe.a');
    s.advance(50000); await settle(s);
    s.eq('50 s after a new first count: still waiting (the sent batch\'s minute is over)', usagePosts().length, n0 + 2);
    s.advance(11000); await settle(s);
    s.eq('a minute after it: sent', usagePosts().length, n0 + 3);
    await s.ns.NET.reload(s.c); await settle(s);
    s.eq('a reload: the opening counted once a page', num('open', ''), 0);
    s.c.openSheet('shell.settings', {}, {}); s.c.pushSheet('shell.link', {}, {}); s.render();
    s.eq('a sheet stacked on another counts too', num('sheet', 'shell.link'), 1);
    closeSheets(s);
    B.once({ method: 'PUT', path: '/state/portfolio', status: 426 });
    s.c.mutate((d) => { d.portfolio.usageProbe = 9; });
    await saveNow(s);
    s.eq('a save refused as out of date: refused, outdated', num('refused', 'outdated'), 1);
    s.c.componentWillUnmount(); await settle(s);
    const n1 = usagePosts().length;
    U.save('portfolio'); U.sheet('probe.b');
    s.advance(61000); await settle(s);
    s.eq('after the page let go, nothing counts or goes', [U.peek().n, usagePosts().length], [0, n1]);
    s.eq('nothing left listening on the window', Object.keys(winL).filter((t) => winL[t].length), []);
  } finally {
    global.document = before;
    W.top = keep.top; W.self = keep.self; W.matchMedia = keep.matchMedia; W.screen = keep.screen; W.addEventListener = keep.add; W.removeEventListener = keep.remove;
  }
});

step('usage: every kind of activity counts; a tablet and a small window aren\'t phones; a second page takes over cleanly', async () => {
  const before = global.document;
  const D = usageDoc();
  global.document = D;
  const keep = { matchMedia: W.matchMedia, screen: W.screen };
  try {
    /* a tablet: a coarse pointer on a big screen */
    W.matchMedia = (q) => ({ matches: /coarse/.test(q) }); W.screen = { width: 1024, height: 1366 };
    const a = await boot({ hub: 'corey@celadyne.com', role: 'cto' });
    const U = a.ns.USAGE;
    const active = () => U.peek().counts.filter((c) => c[1] === 'active').reduce((x, c) => x + c[4], 0);
    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach((t) => { a.advance(60000); const b0 = active(); D.fire(t); a.eq(t + ': an active minute', active() - b0, 1); });
    const n0 = usagePosts().length;
    a.advance(61000); await settle(a);
    a.eq('a tablet counts as a desktop', (usagePosts()[n0] || { body: {} }).body.dev, 'desktop');
    /* a second page on the same script */
    a.advance(60000);
    D.fire('pointerdown');
    W.matchMedia = () => ({ matches: false }); W.screen = { width: 390, height: 844 };   // a small window with a mouse
    const b = await boot({ hub: 'corey@celadyne.com', role: 'cto', keepBroker: true });
    b.eq('the new page counts its own first tab', U.peek().counts.some((c) => c[1] === 'tab' && c[2] === 'overview'), true);
    D.fire('keydown');
    b.eq('and its own active minute', active(), 1);
    a.c.componentWillUnmount();
    b.eq('the old page leaving doesn\'t stop the new one', U.peek().on, true);
    const n1 = usagePosts().length;
    b.advance(61000); await settle(b);
    b.eq('a small window with a mouse is a desktop', (usagePosts()[n1] || { body: {} }).body.dev, 'desktop');
    b.c.componentWillUnmount();
  } finally {
    global.document = before;
    W.matchMedia = keep.matchMedia; W.screen = keep.screen;
  }
});

/* ------------------------------------------------------------------------ help writes nothing (December 8, CONTRACT.md §10) */
step('help writes nothing but this browser’s storage: no PUT, no /prefs, whatever is clicked in it', async () => {
  const s = await boot({ hub: 'corey@celadyne.com', role: 'cto' });
  await saveNow(s);
  const n0 = B.log.length;
  const W0 = W.localStorage;
  s.click('key:help.open');
  ['guides', 'news', 'caps', 'page'].forEach((x) => s.click('key:help.sec.' + x));
  s.click('key:help.sec.caps'); s.click('key:help.capsMine'); s.click('key:help.capsAll');
  s.click('key:help.sec.guides');
  s.click('key:help.guideStart', { nth: 0 });
  s.ok(!!s.vals.help.guide, 'a guide started');
  s.click('key:help.guideStop');
  s.click('key:exec.settings');
  s.click('key:help.cards'); s.click('key:help.cards');
  closeSheets(s);
  s.advance(61000); await settle(s); s.flush(3000); await settle(s);
  const sent = B.log.slice(n0).filter((x) => !(x.method === 'GET') && !(x.method === 'POST' && x.path === '/usage'));
  s.eq('nothing written to the broker (Help opened is only counted, like any sheet)', sent.map((x) => x.method + ' ' + x.path), []);
  s.eq('no /prefs asked or written', B.log.slice(n0).filter((x) => /^\/prefs/.test(x.path)).map((x) => x.method + ' ' + x.path), []);
  s.ok(W0.getItem('rd_help_seen') != null && W0.getItem('rd_help_cards') == null, 'what it keeps is this browser’s: notes read, the cards back on');
  s.clean('help writes nothing');
});

step('usage: no broker token, nothing is sent', async () => {
  const s = await boot({ token: null, hub: 'corey@celadyne.com', role: 'cto' });
  const n0 = usagePosts().length;
  s.ns.USAGE.sheet('probe.c');
  s.advance(61000); await settle(s);
  s.eq('nothing sent', usagePosts().length, n0);
});

step('usage: without a Hub sign-in the counts carry no one; the page closing sends them', async () => {
  const s = await boot({});
  const n0 = usagePosts().length;
  s.c.componentWillUnmount();
  await settle(s);
  const p = usagePosts()[n0];
  s.ok(!!p, 'closing the page sends what is waiting');
  s.eq('no sign-in: no one, kept alive', [p && p.body.email, p && p.keepalive], ['', true]);
});

module.exports = { B: B, SAMPLE: SAMPLE, page: page, boot: boot, settle: settle, saveNow: saveNow };
if (require.main === module) {
  (async function run() {
    for (const [label, fn] of STEPS) {
      try { await fn(); } catch (e) { LIVE_SIM.ok(false, 'step "' + label + '": ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n     ')); }
    }
    LIVE_SIM.eq('no request ever left for another address', B.foreign, []);
    done();
  })();
}

/* Live-build scenarios for the Usage page (apps/usage, November 30).
     node test/sc_usage_live.js                                builds the live board into out/live and runs it
     node test/sc_usage_live.js out/live/Usage-A.dc.html       a board you built yourself:
                                                                 python3 build.py usage --flag=live --out=out/live
   Nothing here touches the network: `fetch` is an in-memory broker that speaks today's contract plus the usage routes
   (broker/usage_routes.py) and refuses any other address. What the page must do: read the roster and the documents
   with the broker token and never write one; read usage only with the usage key, never the broker token, and keep the
   key in this browser only once it opened usage; say plainly when the broker can't keep or open usage; change the
   kept span and Include me's default, and forget a person, with the key; apply ?page=, ?person= and ?app= once; and
   not count itself. */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ROOT = path.join(__dirname, '..');

if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try {
    execFileSync(PY, ['build.py', 'usage', '--flag=live', '--out=out/live'], { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    console.log('FAIL live build: ' + String((e.stdout || '') + (e.stderr || '') || e.message).trim().split('\n').slice(-3).join(' | '));
    fail++;
  }
  if (!fail) {
    const r = spawnSync(process.execPath, [__filename, path.join('out', 'live', 'Usage-A.dc.html')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
    const lines = String(r.stdout || '').trim().split('\n');
    const m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
    lines.slice(0, -1).concat(String(r.stderr || '').trim().split('\n').filter(Boolean)).forEach((l) => console.log(l));
    if (m) { pass += Number(m[1]); fail += Number(m[2]); } else { fail++; console.log('FAIL Usage-A.dc.html: no result (exit ' + r.status + ')'); }
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;
}

const { Sim, load, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/live/Usage-A.dc.html';
const BROKER = 'https://web-production-b17a2.up.railway.app';
const TOKEN = 'tok-live-1', KEY = 'usage-key-live-1';
const COREY = { hub: 'corey@celadyne.com', role: 'cto' };
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
function reply(status, data) {
  return { status: status, ok: status >= 200 && status < 300, json: () => (data === undefined ? Promise.reject(new SyntaxError('no body')) : Promise.resolve(clone(data))) };
}
const COLS = ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'];
/* by the quarter hour (December 1): GET /usage/slots and the resolution setting; `old` is a broker from before them */
const QCOLS = ['q', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'], RES = ['15m', '30m', '1h', 'day', 'month'];
const B = {
  token: TOKEN, key: KEY, seq: 0, state: {}, users: [], log: [], rules: [], foreign: [], usage: [], slots: [], old: false, settings: null,
  reset(docs, users, usage, slots, old) {
    this.seq = 0; this.state = {}; this.log = []; this.rules = []; this.token = TOKEN; this.key = KEY;
    this.users = clone(users || []);
    this.usage = clone(usage || []);
    this.slots = clone(slots || []);
    this.old = !!old;
    this.settings = Object.assign({ keepDays: 396, includeMe: false }, old ? {} : { resolution: 'day' }, { firstDay: this.usage.length ? this.usage[0][0] : null, bytes: 52000 });
    Object.keys(docs).forEach((id) => { this.state[id] = { doc: clone(docs[id]), version: 1, etag: 'E' + (++this.seq) }; });
  },
  once(rule) { this.rules.push(Object.assign({ once: true }, rule)); },
  /* another editor saves a document: new version, new etag */
  put(id, doc) { const cur = this.state[id]; this.state[id] = { doc: clone(doc), version: (cur ? cur.version : 0) + 1, etag: 'E' + (++this.seq) }; },
  doc(id) { return this.state[id] ? clone(this.state[id].doc) : null; },
  handle(url, opts) {
    opts = opts || {};
    let u;
    try { u = new URL(String(url)); } catch (e) { this.foreign.push(String(url)); return Promise.reject(new TypeError('bad url')); }
    if (u.origin !== BROKER) { this.foreign.push(String(url)); return Promise.reject(new TypeError('refused: not the broker')); }
    const method = String(opts.method || 'GET').toUpperCase();
    const h = opts.headers || {};
    const p = decodeURIComponent(u.pathname);
    if ((method === 'GET' || method === 'HEAD') && opts.body != null) return Promise.reject(new TypeError('Request with GET/HEAD method cannot have body.'));   // as fetch does
    let body;
    try { body = opts.body ? JSON.parse(opts.body) : undefined; } catch (e) { body = undefined; }
    const m = /^\/state\/([^/]+)(\/version)?$/.exec(p);
    this.log.push({ method: method, path: p, query: u.search, id: m ? m[1] : '', auth: h.Authorization, body: body });
    for (let i = 0; i < this.rules.length; i++) {
      const r = this.rules[i];
      if (r.method !== method || r.path !== p) continue;
      if (r.once) this.rules.splice(i, 1);
      if (r.offline) return Promise.reject(new TypeError('Failed to fetch'));
      if (r.status) return Promise.resolve(reply(r.status, r.nobody ? undefined : r.body || { detail: 'injected ' + r.status }));
      break;
    }
    if (/^\/usage/.test(p)) {
      if (p === '/usage' && method === 'POST') return Promise.resolve(h.Authorization === 'Bearer ' + this.token ? reply(204) : reply(401, { detail: 'unauthorized' }));
      if (h.Authorization !== 'Bearer ' + this.key) return Promise.resolve(reply(401, { detail: 'unauthorized' }));
      if (p === '/usage/settings' && method === 'GET') return Promise.resolve(reply(200, this.settings));
      if (p === '/usage/settings' && method === 'PATCH') {
        const b = body || {};
        if ('resolution' in b && (this.old || RES.indexOf(b.resolution) < 0)) return Promise.resolve(reply(400, { detail: this.old ? 'unknown setting resolution' : 'resolution: 15m, 30m, 1h, day or month' }));
        Object.assign(this.settings, b); return Promise.resolve(reply(200, this.settings));
      }
      if (p === '/usage/slots' && method === 'GET' && !this.old) {
        const a = u.searchParams.get('from') || '', z = u.searchParams.get('to') || '';
        if (!/^[0-9]{1,12}$/.test(a) || !/^[0-9]{1,12}$/.test(z) || Number(z) - Number(a) >= 14 * 96) return Promise.resolve(reply(400, { detail: 'from and to: quarter hours, at most 14 days apart' }));
        return Promise.resolve(reply(200, { cols: QCOLS, rows: this.slots.filter((r) => r[0] >= Number(a) && r[0] <= Number(z)) }));
      }
      if (p === '/usage/days' && method === 'GET') {
        const from = u.searchParams.get('from'), to = u.searchParams.get('to');
        return Promise.resolve(reply(200, { cols: COLS, rows: this.usage.filter((r) => r[0] >= from && r[0] <= to) }));
      }
      if (p === '/usage/forget' && method === 'POST') {
        const e = String((body && body.email) || '').toLowerCase();
        const n = this.usage.filter((r) => r[1] === e).length + this.slots.filter((r) => r[1] === e).length;
        this.usage = this.usage.filter((r) => r[1] !== e);
        this.slots = this.slots.filter((r) => r[1] !== e);
        return Promise.resolve(reply(200, { email: e, deleted: n }));
      }
      return Promise.resolve(reply(404, { detail: 'no route' }));
    }
    if (h.Authorization !== 'Bearer ' + this.token) return Promise.resolve(reply(401, { error: 'unauthorized' }));
    if (m) {
      const cur = this.state[m[1]];
      if (method === 'GET' && m[2]) return Promise.resolve(cur ? reply(200, { version: cur.version, etag: cur.etag }) : reply(404, { error: 'not found' }));
      if (method === 'GET') return Promise.resolve(cur ? reply(200, { doc: cur.doc, etag: cur.etag, version: cur.version }) : reply(404, { error: 'not found' }));
      if (method === 'PUT') return Promise.resolve(reply(500, { error: 'the Usage page must not write' }));
    }
    if (p === '/roster' && method === 'GET') return Promise.resolve(reply(200, { users: this.users }));
    return Promise.resolve(reply(404, { error: 'no route' }));
  }
};
const fakeFetch = (url, opts) => B.handle(url, opts);
global.fetch = fakeFetch;

/* ------------------------------------------------------------------ the sample, as broker documents, and some usage */
function sample() {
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
  if (S.orders) docs.orders = S.orders;
  return { docs: docs, users: S.roster.users };
}
const SAMPLE = sample();
/* a few counts on the days before today: a live build's today is the machine's own local day, as in the other live suites */
const T0 = new Date();
const day = (k) => new Date(Date.UTC(T0.getFullYear(), T0.getMonth(), T0.getDate()) + k * 86400000).toISOString().slice(0, 10);
const USAGE = [
  [day(-9), 'lena@celadyne.com', 'mine', 'active', '', 'owned', 'direct', 'desktop', 12],
  [day(-3), 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 40],
  [day(-3), 'toru@celadyne.com', 'exec', 'sheet', 'gates.revise', 'gates', 'direct', 'desktop', 1],
  [day(-2), 'maya@celadyne.com', 'mine', 'active', '', 'owned', 'embed', 'desktop', 15],
  [day(-2), 'corey@celadyne.com', 'plan', 'active', '', 'gantt', 'direct', 'desktop', 30],
  [day(-1), 'toru@celadyne.com', 'exec', 'active', '', 'krs', 'direct', 'phone', 25],
  [day(-1), '', 'exec', 'active', '', 'overview', 'embed', 'desktop', 6],
  [day(-1), 'toru@celadyne.com', 'exec', 'sheet', 'probe.x', 'krs', 'direct', 'phone', 1]
];
/* and by the quarter hour, from the board's clock (dc.js's, at load): Maya an hour and a half before; Toru the last three
   whole quarter hours, with his saves, and 5 minutes into the one in progress, which isn't counted yet */
const Q1 = Math.floor(Date.UTC(2026, 9, 13, 16, 0, 0) / 900000);
const SLOTS = [
  [Q1 - 6, 'maya@celadyne.com', 'mine', 'active', '', 'owned', 'embed', 'desktop', 10],
  [Q1 - 3, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 15],
  [Q1 - 3, 'toru@celadyne.com', 'exec', 'open', '', '', 'direct', 'desktop', 1],
  [Q1 - 3, 'toru@celadyne.com', 'exec', 'save', 'exec', 'gates', 'direct', 'desktop', 2],
  [Q1 - 2, '', 'exec', 'active', '', 'overview', 'embed', 'desktop', 4],
  [Q1 - 2, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 15],
  [Q1 - 1, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 15],
  [Q1, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 5]
];
const USG = require('../apps/usage/engine.js');

/* ------------------------------------------------------------------ the page around the board */
let W = null;
const intervals = [];
const DOCL = {};
function makeStore(init) {
  const m = Object.assign({}, init || {});
  return { getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m };
}
function prepWindow() {
  load(FILE);
  W = global.window;
  W.fetch = fakeFetch;
  W.addEventListener = () => {};
  W.removeEventListener = () => {};
  W.history = { state: null, replaceState(st, t, url) { const u = new URL(url, W.location.href); W.location.href = u.href; W.location.search = u.search; } };
  /* the page's listeners kept, so a step can hide the page and show it again (December 3) */
  global.document = { visibilityState: 'visible', addEventListener(t, fn) { (DOCL[t] = DOCL[t] || []).push(fn); }, removeEventListener() {} };
  global.setInterval = (fn, ms) => { intervals.push({ fn: fn, ms: ms, on: true }); return intervals.length; };
  global.clearInterval = (id) => { if (intervals[id - 1]) intervals[id - 1].on = false; };
  global.fetch = fakeFetch;
}
prepWindow();
const LIVE_SIM = new Sim(FILE);
function page(o) {
  o = o || {};
  const u = new URL('https://celadynestaller.github.io/CeladyneHQ/usage_app.html' + (o.search || ''));
  W.location = { href: u.href, search: u.search, assign() {} };
  const ls = Object.assign({}, o.token === null ? {} : { rd_broker_token: TOKEN }, o.key ? { rd_usage_key: o.key } : {}, o.storage || {});
  const who = o.hub === undefined ? COREY : o.hub;
  if (who) ls.hub_session_v1 = JSON.stringify({ email: who.hub, role: 'user', orgRole: who.role, issuedAt: Date.now() - 1000, expiresAt: Date.now() + 8 * 3600000 });
  W.localStorage = makeStore(ls);
  W.sessionStorage = makeStore({});
  B.reset(SAMPLE.docs, SAMPLE.users, o.usage || USAGE, o.slots || SLOTS, o.old);
  if (o.resolution) B.settings.resolution = o.resolution;
  intervals.length = 0;
  Object.keys(DOCL).forEach((k) => { delete DOCL[k]; });
  global.document.visibilityState = 'visible';
  return new Sim(FILE);
}
/* NET's 25-second poll, now */
async function poll(s) { intervals.filter((x) => x.on && x.ms >= 20000 && x.ms < 60000).forEach((x) => x.fn()); return settle(s); }
/* the Usage page's minute (December 3), now */
async function tick(s) { intervals.filter((x) => x.on && x.ms === 60000).forEach((x) => x.fn()); return settle(s); }
/* the page hidden, or shown again: the page's visibilitychange listeners, as the browser calls them */
async function seen(s, v) { global.document.visibilityState = v ? 'visible' : 'hidden'; (DOCL.visibilitychange || []).forEach((fn) => fn()); return settle(s); }
async function settle(s, n) { for (let i = 0; i < (n || 30); i++) await new Promise((r) => setImmediate(r)); if (s) s.render(); return s; }
async function boot(o) { const s = page(o); s.c.componentDidMount(); await settle(s); return s; }
const usageCalls = () => B.log.filter((x) => /^\/usage\//.test(x.path));
const F_ISO = (s) => s.ns.F.iso(s.c.D.today);
const STEPS = [];
function step(label, fn) { STEPS.push([label, fn]); }

step('no key in this browser: the documents load with the broker token, the key screen shows, nothing of usage is asked', async () => {
  const s = await boot({});
  s.eq('what it read: the roster, the portfolio, every division document of both apps and Orders', B.log.filter((x) => x.method === 'GET').map((x) => x.path).sort(),
    ['/roster', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/EXEC-DIV-EL', '/state/EXEC-DIV-FC', '/state/orders', '/state/portfolio']);
  s.ok(B.log.every((x) => x.auth === 'Bearer ' + TOKEN), 'all with the broker token');
  s.expect('Usage needs its key');
  s.expect('Paste USAGE_KEY from the broker’s settings on Railway. It stays in this browser, and nothing loads without it.');
  s.eq('no usage asked for, nothing written, nothing counted', [usageCalls().length, B.log.filter((x) => x.method !== 'GET').length], [0, 0]);
  s.clean('key screen');
});

step('a wrong key: nothing loads, nothing is kept in this browser', async () => {
  const s = await boot({});
  s.type('Usage key', 'not-the-key');
  s.click('Open usage');
  await settle(s);
  s.expect('That key didn’t open usage. Nothing was loaded.');
  s.eq('one call, with the key typed, not the broker token', usageCalls().map((x) => [x.method, x.path, x.auth]), [['GET', '/usage/settings', 'Bearer not-the-key']]);
  s.eq('Open usage works again', s.find('Open usage', { handler: 'onClick' }).attrs.disabled, false);
  s.eq('not kept', W.localStorage.getItem('rd_usage_key'), null);
});

step('the right key: settings, then 24 weeks of counts, with the key; kept in this browser; the Overview shows them', async () => {
  const s = await boot({});
  s.type('Usage key', KEY);
  s.key('Usage key', 'Enter');
  await settle(s);
  const u = usageCalls();
  s.eq('settings first, then the days', u.map((x) => x.method + ' ' + x.path), ['GET /usage/settings', 'GET /usage/days']);
  s.ok(u.every((x) => x.auth === 'Bearer ' + KEY), 'both with the usage key');
  s.eq('24 weeks to today', u[1].query, '?from=' + day(-168) + '&to=' + day(0));
  s.eq('kept in this browser', W.localStorage.getItem('rd_usage_key'), KEY);
  s.ok(!s.has('Usage needs its key') && s.vals.sh.isOverview, 'the Overview');
  s.eq('people active in the last 7 days (Toru, Maya; Corey left out; no one counts toward no one)', s.vals.sh.ov.tiles[0].value, '2');
  s.ok(/^Also 6 min from pages that couldn’t see a Hub sign-in/.test(s.vals.sh.ov.anon), 'the minutes with no sign-in, apart');
  s.eq('the broker token never went to a usage route, nor the key anywhere else', [B.log.filter((x) => /^\/usage/.test(x.path)).some((x) => x.auth === 'Bearer ' + TOKEN), B.log.filter((x) => !/^\/usage/.test(x.path)).some((x) => x.auth === 'Bearer ' + KEY)], [false, false]);
  s.clean('loaded');
});

step('a key kept from before opens usage straight after the documents', async () => {
  const s = await boot({ key: KEY });
  s.ok(!s.has('Usage needs its key') && s.vals.sh.isOverview, 'no key screen');
  s.eq('loaded', usageCalls().map((x) => x.path), ['/usage/settings', '/usage/days']);
});

step('a kept key that no longer works (changed on Railway): back to the key screen, and it is forgotten here', async () => {
  B.key = 'a-new-key';
  const s = page({ key: KEY });
  B.key = 'a-new-key';
  s.c.componentDidMount();
  await settle(s);
  s.expect('Usage needs its key');
  s.expect('That key didn’t open usage. Nothing was loaded.');
  s.eq('forgotten here', W.localStorage.getItem('rd_usage_key'), null);
});

step('a broker that can\'t keep or open usage says what to set; no connection says so', async () => {
  let s = page({});
  B.once({ method: 'GET', path: '/usage/settings', status: 503, body: { detail: 'usage is not kept on this broker: set USAGE_DB' } });
  s.c.componentDidMount(); await settle(s);
  s.type('Usage key', KEY); s.click('Open usage'); await settle(s);
  s.expect('Usage isn’t kept on this broker yet: add a volume to the broker on Railway and set USAGE_DB.');
  s.eq('said once, under the key', s.vals.sh.banner, null);
  s = page({});
  B.once({ method: 'GET', path: '/usage/settings', status: 503, body: { detail: 'usage key not configured' } });
  s.c.componentDidMount(); await settle(s);
  s.type('Usage key', KEY); s.click('Open usage'); await settle(s);
  s.expect('The broker has no usage key yet: set USAGE_KEY on Railway.');
  s = page({});
  B.once({ method: 'GET', path: '/usage/settings', offline: true });
  s.c.componentDidMount(); await settle(s);
  s.type('Usage key', KEY); s.click('Open usage'); await settle(s);
  s.expect('Couldn’t reach the broker. Check your connection and try again.');
  s.eq('none of them kept the key', W.localStorage.getItem('rd_usage_key'), null);
});

step('a kept key while usage can\'t be reached: a banner, the key stays, and Try again opens usage', async () => {
  const s = page({ key: KEY });
  B.once({ method: 'GET', path: '/usage/settings', offline: true });
  s.c.componentDidMount();
  await settle(s);
  s.expect('Couldn’t reach the broker. Check your connection and try again.');
  s.expect('Usage didn’t load.');
  s.eq('the key stays in this browser', W.localStorage.getItem('rd_usage_key'), KEY);
  s.click('Try again');
  s.eq('while it asks, it says so, and Try again steps aside', [s.vals.sh.loading && s.vals.sh.loading.text, s.has('Try again')], ['Loading usage…', false]);
  await settle(s);
  s.ok(s.vals.sh.isOverview && s.vals.sh.banner === null, 'opened, and the banner is gone');
  s.clean('retried');
});

step('a typed key whose counts don\'t load (500): said, and the key isn\'t kept', async () => {
  const s = page({});
  B.once({ method: 'GET', path: '/usage/days', status: 500 });
  s.c.componentDidMount(); await settle(s);
  s.type('Usage key', KEY);
  s.click('Open usage');
  s.eq('Open usage waits while it asks', s.find('Open usage', { handler: 'onClick' }).attrs.disabled, true);
  await settle(s);
  s.expect('Usage didn’t load (500). Try again.');
  s.expect('Usage needs its key');
  s.eq('said under the key, not in a banner too', s.vals.sh.banner, null);
  s.eq('not kept', W.localStorage.getItem('rd_usage_key'), null);
});

step('a key pasted with a curly quote or a dash from a document isn\'t sent', async () => {
  const s = await boot({});
  s.type('Usage key', 'usage-key-live-1’');
  s.click('Open usage');
  await settle(s);
  s.expect('That key didn’t open usage. Nothing was loaded.');
  s.eq('nothing asked', usageCalls().length, 0);
  s.type('Usage key', '  ' + KEY + ' ');
  s.click('Open usage');
  await settle(s);
  s.ok(s.vals.sh.isOverview, 'spaces around a key are dropped');
});

step('a proxy\'s 502 with no JSON body: said with its status', async () => {
  const s = page({ key: KEY });
  B.once({ method: 'GET', path: '/usage/days', status: 502, nobody: true });
  s.c.componentDidMount(); await settle(s);
  s.expect('Usage didn’t load (502). Try again.');
});

step('a load that failed (500) says so, keeps trying, and the banner goes once a load works', async () => {
  const s = page({ key: KEY });
  B.once({ method: 'GET', path: '/state/portfolio', status: 500 });
  s.c.componentDidMount(); await settle(s);
  s.expect('Load failed (500). This page keeps trying.');
  s.flush(6000); await settle(s);
  s.ok(!s.vals.sh.banner && s.vals.sh.isOverview, 'loaded on the retry: no banner, the Overview');
  /* the same without a key: the banner goes with the documents' load, and the key screen stays */
  const g = page({});
  B.once({ method: 'GET', path: '/state/portfolio', status: 500 });
  g.c.componentDidMount(); await settle(g);
  g.expect('Load failed (500). This page keeps trying.');
  g.flush(6000); await settle(g);
  g.ok(!g.vals.sh.banner && g.has('Usage needs its key'), 'no key: the banner goes, the key screen stays');
});

step('the broker\'s Include me default applies when the page opens', async () => {
  const s = page({ key: KEY });
  B.settings.includeMe = true;
  s.c.componentDidMount(); await settle(s);
  s.ok(/you included\.$/.test(s.vals.sh.ov.sub), 'Overview: you included');
  s.eq('the switch is on', s.vals.sh.incl.on, 'true');
});

step('a banner is a status, and can be put away', async () => {
  const s = page({ key: KEY });
  B.once({ method: 'GET', path: '/usage/settings', offline: true });
  s.c.componentDidMount(); await settle(s);
  s.eq('a status', s.find((el) => el.attrs && el.attrs['data-k'] === 'us-banner').attrs.role, 'status');
  s.click('Dismiss');
  s.eq('gone', s.vals.sh.banner, null);
});

step('the theme kept in this browser', async () => {
  [['dark', 'dark'], ['system', 'system'], ['neon', 'light']].forEach(([kept, want]) => {
    const s = page({ key: KEY, storage: { rd_theme: kept } });
    s.eq('rd_theme ' + kept, s.c.state.theme, want);
  });
});

step('signed out of the Hub: the page says so, and usage still opens with the key', async () => {
  const s = await boot({ key: KEY, hub: null });
  s.eq('who', [s.vals.sh.me.name, s.vals.sh.me.role], ['Not signed in', 'Hub sign-in']);
  s.ok(s.vals.sh.isOverview, 'usage opens');
});

step('a link to a person, before the key: no name in the breadcrumb yet', async () => {
  const s = await boot({ search: '?person=toru@celadyne.com' });
  s.expect('Usage needs its key');
  s.eq('crumb', [s.vals.sh.crumb, s.vals.sh.hasPerson], ['People', false]);
});

step('a small team: the people chart keeps the team\'s scale, a tiny week still shows, and no one gone quiet hides that list', async () => {
  const wks = USG.weeks(day(0), 12);
  const rows = [];
  /* Toru 8 hours a day, Monday to Friday, in the week before last: 40 h; Maya 18 minutes in the last week */
  for (let i = 0; i < 5; i++) rows.push([USG.addDays(wks[10].start, i), 'toru@celadyne.com', 'exec', 'active', '', 'overview', 'direct', 'desktop', 480]);
  rows.push([wks[11].start, 'maya@celadyne.com', 'mine', 'active', '', 'mine', 'direct', 'desktop', 18]);
  /* everyone else on the roster a minute today (this week isn't charted), so no one has gone quiet */
  SAMPLE.users.filter((u) => !u.disabled && u.email !== COREY.hub).forEach((u) => rows.push([day(0), u.email, 'exec', 'active', '', 'overview', 'direct', 'desktop', 1]));
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const s = await boot({ key: KEY, usage: rows });
  const ov = s.vals.sh.ov;
  s.eq('people each week: the axis still reaches above the team of 7', ov.ppl.ticks.map((x) => x.label), ['0', '2', '4', '6', '8']);
  s.eq('hours: 40 h under a top of 60', ov.hrs.ticks.map((x) => x.label), ['0', '15', '30', '45', '60']);
  s.eq('Maya\'s 18 minutes: a sliver, not nothing', ov.hrs.bars[11].style, 'height: 2px');
  s.eq('no one gone quiet: the list hides', ov.hasQuiet, false);
});

step('Apps and features: an app nobody opened, and a sheet off the list', async () => {
  const s = await boot({ key: KEY, search: '?app=spec' });
  s.eq('Product Designer, unopened: no share from either place', s.vals.sh.ap.tiles[3].value + ' ' + s.vals.sh.ap.tiles[3].of + '; ' + s.vals.sh.ap.tiles[3].sub, '0% embedded; 0% from a direct link');
  s.click('~Execution', { within: 'us-apptabs' });
  const off = s.vals.sh.ap.sheets.find((x) => x.name === 'probe.x');
  s.eq('by its code name, said to be off the list', [off && off.code, off && off.hasCode], ['Not on the list', true]);
});

step('People: someone with no counts at all', async () => {
  const s = await boot({ key: KEY, search: '?page=people' });
  const ken = s.vals.sh.pp.rows.find((r) => r.name === 'Ken Albright');
  s.eq('not seen', [ken.quiet, ken.quietText, ken.sub], [true, 'Not seen in 24 weeks', 'Engineer. Nothing in the last 24 weeks.']);
});

step('Settings: a broker that has kept nothing yet', async () => {
  const s = page({ key: KEY, search: '?page=settings' });
  B.settings.bytes = null; B.settings.firstDay = null;
  s.c.componentDidMount(); await settle(s);
  s.eq('the store', s.vals.sh.st.store, 'size unknown, nothing kept yet');
});

step('Settings: the kept span and Include me\'s default change on the broker, with the key', async () => {
  const s = await boot({ key: KEY });
  s.click('Settings', { within: 'Settings' });
  s.type('Keep usage for', '183');
  await settle(s);
  const p = B.log.filter((x) => x.method === 'PATCH');
  s.eq('PATCH /usage/settings with the usage key', p.map((x) => [x.path, x.auth, x.body]), [['/usage/settings', 'Bearer ' + KEY, { keepDays: 183 }]]);
  s.ok(s.c.state.toasts.some((t) => t.text === 'Usage is kept for 6 months.'), 'said');
  s.click('Include me when the page opens');
  await settle(s);
  s.eq('Include me by default', B.settings.includeMe, true);
  s.eq('and now', s.find('Include me when the page opens', { handler: 'onClick' }).attrs['aria-checked'], 'true');
  B.once({ method: 'PATCH', path: '/usage/settings', status: 401 });
  s.type('Keep usage for', '0');
  await settle(s);
  s.ok(s.c.state.toasts.some((t) => t.text === 'That key didn’t open usage. Nothing was loaded.'), 'a refused change says so');
  s.eq('and changes nothing here', s.c.D.usage.settings.keepDays, 183);
});

step('Settings: deleting a person\'s history goes to the broker with the key, and leaves the page without them', async () => {
  const s = await boot({ key: KEY });
  s.click('Settings', { within: 'Settings' });
  s.type('Person', 'lena@celadyne.com');
  s.click('Delete Lena’s usage');
  s.click('Delete usage');
  await settle(s);
  const f = B.log.filter((x) => x.path === '/usage/forget');
  s.eq('POST /usage/forget, with the key', f.map((x) => [x.method, x.auth, x.body]), [['POST', 'Bearer ' + KEY, { email: 'lena@celadyne.com' }]]);
  s.eq('gone on the broker and here', [B.usage.some((r) => r[1] === 'lena@celadyne.com'), s.c.D.usage.rows.some((r) => r.email === 'lena@celadyne.com')], [false, false]);
  s.ok(s.c.state.toasts.some((t) => t.text === 'Lena Fischer’s usage is deleted.'), 'said');
  s.eq('the choice starts again', [s.find('Delete usage', { handler: 'onClick' }).attrs.disabled, s.c.state.us_forget], [true, '']);
});

step('Settings: a delete the broker refuses changes nothing and says why', async () => {
  const s = await boot({ key: KEY });
  s.click('Settings', { within: 'Settings' });
  s.type('Person', 'lena@celadyne.com');
  s.click('Delete Lena’s usage');
  B.once({ method: 'POST', path: '/usage/forget', status: 503, body: { detail: 'usage is not kept on this broker: set USAGE_DB' } });
  s.click('Delete usage');
  await settle(s);
  s.ok(s.c.state.toasts.some((t) => t.text === 'Usage isn’t kept on this broker yet: add a volume to the broker on Railway and set USAGE_DB.'), 'said why');
  s.eq('nothing gone, on the broker or here', [B.usage.some((r) => r[1] === 'lena@celadyne.com'), s.c.D.usage.rows.some((r) => r.email === 'lena@celadyne.com')], [true, true]);
});

/* ---- the time resolution (December 1) */
const vals4 = (s) => s.vals.sh.ov.tiles.slice(0, 4).map((t) => t.value);
const slotsQ = (r) => r.query.replace(/^\?from=(\d+)&to=(\d+)$/, (m, a, z) => (Number(a) - Q1) + '..' + (Number(z) - Q1));

step('Settings: the time resolution changes on the broker, with the key, and the page loads what it reads', async () => {
  const s = await boot({ key: KEY });
  s.click('Settings', { within: 'Settings' });
  s.eq('Day, and it can change', [s.find('Time resolution', { tag: 'select' }).attrs.value, s.find('Time resolution', { tag: 'select' }).attrs.disabled], ['day', false]);
  B.log = [];
  s.type('Time resolution', '15m');
  await settle(s);
  const u = usageCalls();
  s.eq('PATCH, then the settings, the days and the quarter hours, all with the key', u.map((x) => x.method + ' ' + x.path), ['PATCH /usage/settings', 'GET /usage/settings', 'GET /usage/days', 'GET /usage/slots']);
  s.ok(u.every((x) => x.auth === 'Bearer ' + KEY), 'with the usage key');
  s.eq('the change', u[0].body, { resolution: '15m' });
  s.eq('the quarter hours of the longest period and the one before (2 × 96), four more, to the one in progress', slotsQ(u[3]), '-196..0');
  s.eq('on the broker', B.settings.resolution, '15m');
  s.ok(s.c.state.toasts.some((t) => t.text === 'Shown by the quarter hour now.'), 'said, once loaded');
  s.click('Overview', { within: 'us-pages' });
  /* by hand: the last hour is the four whole quarter hours before the one in progress, in any time zone */
  s.eq('the last hour: Toru, three quarter hours, 45 minutes and two saves; his 5 minutes since wait', vals4(s), ['1', '3', '45 min', '2']);
  s.eq('the hour before: Maya', s.vals.sh.ov.tiles[0].sub, '1 the hour before');
  s.ok(/^Also 4 min from pages that couldn’t see a Hub sign-in/.test(s.vals.sh.ov.anon), 'the minutes with no sign-in, apart');
  s.eq('no note: there are quarter hours', s.vals.sh.slots, '');
  /* the other resolutions' reads */
  const reads = {};
  for (const id of ['30m', '1h', 'month', 'day']) {
    s.click('Settings', { within: 'Settings' });
    B.log = [];
    s.type('Time resolution', id);
    await settle(s);
    reads[id] = usageCalls().map((x) => x.method + ' ' + x.path + (x.path === '/usage/slots' ? ' ' + slotsQ(x) : x.path === '/usage/days' ? x.query : ''));
  }
  s.eq('30 minutes: 2 × 96 half hours, in quarter hours', reads['30m'], ['PATCH /usage/settings', 'GET /usage/settings', 'GET /usage/days?from=' + day(-168) + '&to=' + day(0), 'GET /usage/slots -388..0']);
  s.eq('Hour: 2 × 96 hours, eight days', reads['1h'], ['PATCH /usage/settings', 'GET /usage/settings', 'GET /usage/days?from=' + day(-168) + '&to=' + day(0), 'GET /usage/slots -772..0']);
  const ym = day(0).slice(0, 7), m12 = USG.addMonths(ym, -12) + '-01';
  /* at Month: what was loaded is twelve months; Planning, first used on the first day loaded, may have begun before it */
  B.usage.unshift([m12, 'erin@celadyne.com', 'plan', 'active', '', 'gantt', 'direct', 'desktop', 20]);
  s.click('Settings', { within: 'Settings' });
  s.type('Time resolution', 'month');
  await settle(s);
  s.click('Overview', { within: 'us-pages' });
  const since = s.vals.sh.ov.apps.filter((a) => a.hasSince).map((a) => a.name);
  s.eq('an app first seen in the first month loaded doesn\'t say since when; one first seen later does', [since.indexOf('Planning') < 0, since.indexOf('Execution') >= 0], [true, true]);
  s.click('People', { within: 'us-pages' });
  const ken = s.vals.sh.pp.rows.find((r) => r.name === 'Ken Albright');
  s.eq('someone with no counts: nothing in the 12 months loaded', [ken.quietText, ken.sub], ['Not seen in 12 months', 'Engineer. Nothing in the last 12 months.']);
  s.click('Settings', { within: 'Settings' });
  s.type('Time resolution', 'day');
  await settle(s);
  B.usage.shift();
  s.eq('Month: twelve months of days, from the first of the month a year before; no quarter hours', reads.month, ['PATCH /usage/settings', 'GET /usage/settings', 'GET /usage/days?from=' + m12 + '&to=' + day(0)]);
  s.eq('Day: 24 weeks, as before', reads.day, ['PATCH /usage/settings', 'GET /usage/settings', 'GET /usage/days?from=' + day(-168) + '&to=' + day(0)]);
  s.eq('and kept', B.settings.resolution, 'day');
  s.clean('resolutions');
});

step('a kept resolution opens with its quarter hours; a refused change says so and changes nothing', async () => {
  const s = await boot({ key: KEY, resolution: '30m' });
  s.eq('settings, days, quarter hours', usageCalls().map((x) => x.method + ' ' + x.path), ['GET /usage/settings', 'GET /usage/days', 'GET /usage/slots']);
  s.eq('by the half hour', s.vals.sh.ov.tiles[1].label, 'Active half hours');
  const rs = USG.rowsAt('30m', s.c.D.usage.rows, USG.slotRows(s.c.D.usage.slots), -new Date(s.c.D.usage.at).getTimezoneOffset());
  const w = USG.windowOf('30m', 4, s.c.D.usage.at, -new Date(s.c.D.usage.at).getTimezoneOffset(), F_ISO(s));
  const T = USG.totals(rs, USG.people(s.c.D.roster.users, 'corey@celadyne.com', false), w.from, w.to);
  s.eq('the last 2 hours, by the engine', vals4(s), [String(T.people), String(T.activeDays), T.minutes < 60 ? Math.round(T.minutes) + ' min' : (Math.round(T.minutes / 6) / 10).toFixed(1) + ' h', String(T.saves)]);
  s.click('Settings', { within: 'Settings' });
  B.once({ method: 'PATCH', path: '/usage/settings', status: 401 });
  s.type('Time resolution', '1h');
  await settle(s);
  s.ok(s.c.state.toasts.some((t) => t.text === 'That key didn’t open usage. Nothing was loaded.'), 'a refused change says so');
  s.eq('and changes nothing', [s.c.D.usage.settings.resolution, B.settings.resolution, s.find('Time resolution', { tag: 'select' }).attrs.value], ['30m', '30m', '30m']);
  s.eq('nothing loaded again', B.log.filter((x) => x.path === '/usage/slots').length, 1);
});

step('quarter hours that don\'t load: said like the days, the key stays, and Try again opens usage', async () => {
  const s = page({ key: KEY, resolution: '15m' });
  B.once({ method: 'GET', path: '/usage/slots', status: 500 });
  s.c.componentDidMount();
  await settle(s);
  s.expect('Usage didn’t load (500). Try again.');
  s.eq('the key stays', W.localStorage.getItem('rd_usage_key'), KEY);
  s.click('Try again');
  await settle(s);
  s.ok(s.vals.sh.isOverview && s.vals.sh.banner === null, 'opened, and the banner is gone');
  s.eq('the last hour', vals4(s), ['1', '3', '45 min', '2']);
});

step('no quarter hours on the broker yet: a note on the Overview, People, and Apps and features; Day has none', async () => {
  const s = await boot({ key: KEY, resolution: '15m', slots: [] });
  const NOTE = 'Nothing counted by the quarter hour yet. Pages and a broker from December 1 on count by the quarter hour; Day and Month show what came before.';
  s.eq('the note', s.vals.sh.slots, NOTE);
  s.expect('Nothing counted by the quarter hour yet.');
  s.eq('nothing in the last hour', vals4(s), ['0', '0', '0 min', '0']);
  s.click('People', { within: 'us-pages' });
  s.eq('People too', s.vals.sh.slots, NOTE);
  s.click('Apps and features', { within: 'us-pages' });
  s.eq('and Apps and features', s.vals.sh.slots, NOTE);
  s.click('Settings', { within: 'Settings' });
  s.eq('not on Settings', s.vals.sh.slots, '');
  s.type('Time resolution', 'day');
  await settle(s);
  s.click('Overview', { within: 'us-pages' });
  s.eq('by the day: no note, and the days as ever', [s.vals.sh.slots, s.vals.sh.ov.tiles[0].value], ['', '2']);
});

step('a broker from before December 1: no resolution kept, Day, and the choice waits for its update', async () => {
  const s = await boot({ key: KEY, old: true });
  s.eq('settings and the days only', usageCalls().map((x) => x.method + ' ' + x.path), ['GET /usage/settings', 'GET /usage/days']);
  s.eq('the Overview by the day', [s.vals.sh.ov.tiles[1].label, s.vals.sh.ov.tiles[0].value, s.vals.sh.slots], ['Active days', '2', '']);
  s.click('Settings', { within: 'Settings' });
  s.eq('Day, and it can\'t change yet', [s.find('Time resolution', { tag: 'select' }).attrs.value, s.find('Time resolution', { tag: 'select' }).attrs.disabled], ['day', true]);
  s.expect('The broker needs its December 1 update before this can change. Until then, everything counts by the day.');
  s.clean('old broker');
});

step('Settings: deleting a person\'s history at 15 minutes takes their quarter hours too, on the broker and here', async () => {
  const s = await boot({ key: KEY, resolution: '15m' });
  s.click('Settings', { within: 'Settings' });
  s.type('Person', 'toru@celadyne.com');
  s.click('Delete Toru’s usage');
  s.click('Delete usage');
  await settle(s);
  s.eq('gone on the broker and here', [B.slots.some((r) => r[1] === 'toru@celadyne.com'), USG.slotRows(s.c.D.usage.slots).some((r) => r.email === 'toru@celadyne.com')], [false, false]);
  s.click('Overview', { within: 'us-pages' });
  s.eq('the last hour without him', vals4(s), ['0', '0', '0 min', '0']);
});

step('Settings: Forget it here removes the key from this browser and shows the key screen', async () => {
  const s = await boot({ key: KEY });
  s.click('Settings', { within: 'Settings' });
  s.click('Forget it here');
  s.eq('gone from this browser', W.localStorage.getItem('rd_usage_key'), null);
  s.expect('Usage needs its key');
  s.ok(s.c.state.toasts.some((t) => t.text === 'The usage key is forgotten in this browser.'), 'said');
  s.eq('and the counts with it', s.c.D.usage, null);
  s.eq('Open usage is ready for another key', s.find('Open usage', { handler: 'onClick' }).attrs.disabled, false);
  /* another key's counts (the key changed on Railway): what shows is the new load, not the old figures */
  B.key = 'usage-key-live-2';
  B.usage = B.usage.filter((r) => r[1] !== 'maya@celadyne.com');
  s.type('Usage key', 'usage-key-live-2');
  s.click('Open usage');
  await settle(s);
  s.ok(s.vals.sh.isSettings, 'back where it was, on Settings');
  s.click('Overview', { within: 'us-pages' });
  s.eq('people active in the last 7 days: Toru only now', s.vals.sh.ov.tiles[0].value, '1');
});

step('another editor\'s change comes in without a word, and the figures follow it', async () => {
  const s = await boot({ key: KEY });
  s.click('People', { within: 'us-pages' });
  const reads = () => (s.vals.sh.pp.rows.find((r) => r.name === 'Toru Hayashi') || {}).reads;
  const before = Number(reads());
  const doc = B.doc('EXEC-DIV-FC');
  doc.kpiUpdates = (doc.kpiUpdates || []).concat([{ id: 'UPD-LIVE-1', kpiId: 'KPI-X', value: 1, timestamp: new Date(T0.getFullYear(), T0.getMonth(), T0.getDate() - 1, 12).getTime(), by: 'toru@celadyne.com', note: '' }]);
  B.put('EXEC-DIV-FC', doc);
  await poll(s);
  s.eq('the new reading counts', Number(reads()), before + 1);
  s.ok(!(s.c.state.toasts || []).some((t) => /another editor/.test(t.text)), 'no "Updated from another editor."');
});

step('links: ?page=, ?person= and ?app= apply on the first load', async () => {
  let s = await boot({ key: KEY, search: '?page=people' });
  s.eq('?page=people', s.c.state.us_page, 'people');
  s = await boot({ key: KEY, search: '?person=Toru@celadyne.com' });
  s.eq('?person=', [s.c.state.us_page, s.c.state.us_person], ['person', 'toru@celadyne.com']);
  s.expect('Toru Hayashi');
  s = await boot({ key: KEY, search: '?app=orders' });
  s.eq('?app=', [s.c.state.us_page, s.c.state.us_app], ['apps', 'orders']);
  s.eq('another app: no link to the portal', [s.vals.sh.ap.isPortal, s.has((el) => el.tag === 'a' && el.attrs && el.attrs.href === 'https://analysis-portal-production.up.railway.app/')], [false, false]);
  s = await boot({ key: KEY, search: '?app=portal' });
  s.eq('?app=portal: the Analysis Portal, with a link to it at its own address', [s.c.state.us_app, s.vals.sh.ap.isPortal,
    s.has((el) => el.tag === 'a' && el.attrs && el.attrs.href === 'https://analysis-portal-production.up.railway.app/')], ['portal', true, true]);
  s.expect('Open the Analysis Portal');
  s = await boot({ key: KEY, search: '?page=person&app=nonsense' });
  s.eq('a page or an app it doesn\'t have: the Overview', [s.c.state.us_page, s.c.state.us_app, !!s.vals.sh.isOverview], ['overview', 'exec', true]);
});

/* ------------------------------------------------------------------ as the counts come in (December 3, A-1 to A-4) */
const CLK = (ms) => { const d = new Date(ms), h = d.getHours(); return (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
const UPD = (s) => { const el = s.all((e) => e.attrs && e.attrs['data-k'] === 'us-upd')[0]; return el ? textOf(el).replace(/\s+/g, ' ').trim() : null; };
const PEOPLE = (s) => (s.vals.sh.ov.tiles.find((t) => t.k === 'us-t-people') || {}).value;
step('as the counts come in: every minute while the page shows, the settings and the last three days read again, quietly (A-1, A-3, A-4)', async () => {
  const s = await boot({ key: KEY });
  const today = F_ISO(s), t0 = Date.now();
  s.eq('a minute’s refresh, and the header says when the figures were read, with Refresh', [intervals.filter((x) => x.on && x.ms === 60000).length, UPD(s), !!s.find('Refresh', { handler: 'onClick' })],
    [1, 'Updated ' + CLK(t0), true]);
  const n0 = B.log.length, rev0 = s.c.state.us_rev, people0 = PEOPLE(s);
  s.advance(60000);
  await tick(s);
  s.eq('a minute on: the settings, then only the last three days, with the usage key', B.log.slice(n0).map((x) => [x.method, x.path, x.query, x.auth]),
    [['GET', '/usage/settings', '', 'Bearer ' + KEY], ['GET', '/usage/days', '?from=' + USG.addDays(today, -2) + '&to=' + today, 'Bearer ' + KEY]]);
  s.eq('nothing new: the figures not worked out again; the time moved on', [s.c.state.us_rev, PEOPLE(s), UPD(s)], [rev0, people0, 'Updated ' + CLK(t0 + 60000)]);
  /* someone's page sends yesterday's counts */
  B.usage.push([day(-1), 'lena@celadyne.com', 'plan', 'active', '', 'gantt', 'direct', 'desktop', 20]);
  s.advance(60000);
  await tick(s);
  s.eq('a count come in: the figures follow it', [s.c.state.us_rev, PEOPLE(s)], [rev0 + 1, String(Number(people0) + 1)]);
  s.click('People', { within: 'us-pages' });
  s.ok(s.vals.sh.pp.rows.some((r) => r.name === 'Lena Fischer' || /lena/i.test(r.name)), 'and People shows her');
  s.click('Overview', { within: 'us-pages' });
  /* what was loaded before the three days stays as it was */
  s.eq('the days before the three kept as loaded', USG.rows(s.c.D.usage.raw).filter((r) => r.day < USG.addDays(today, -2)).length, USAGE.filter((r) => r[0] < USG.addDays(today, -2)).length);
  s.eq('nothing written, nothing counted', [B.log.filter((x) => x.method !== 'GET').length, B.log.filter((x) => x.path === '/usage').length], [0, 0]);
  s.clean('refreshed');
});

step('as the counts come in: none while the page is hidden, one at once when it shows again, and Refresh (A-2, A-3)', async () => {
  const s = await boot({ key: KEY });
  const today = F_ISO(s);
  let n0 = B.log.length;
  await seen(s, false);
  s.advance(60000);
  await tick(s);
  s.eq('hidden: neither going out of sight nor the minute reads anything of usage', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).length, 0);
  B.usage.push([day(-1), 'lena@celadyne.com', 'plan', 'active', '', 'gantt', 'direct', 'desktop', 20]);
  n0 = B.log.length;
  await seen(s, true);
  s.eq('shown again: read at once', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.path + x.query),
    ['/usage/settings', '/usage/days?from=' + USG.addDays(today, -2) + '&to=' + today]);
  s.eq('…and the figures follow', PEOPLE(s), '3');
  n0 = B.log.length;
  s.advance(5000);
  s.click('Refresh');
  await settle(s);
  s.eq('Refresh reads them now', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.path), ['/usage/settings', '/usage/days']);
  s.eq('…and says when', UPD(s), 'Updated ' + CLK(Date.now()));
  /* one at a time: the minute coming while Refresh's is under way reads nothing more */
  n0 = B.log.length;
  s.click('Refresh');
  s.render();
  s.eq('Refresh can’t be pressed while one is under way', s.find('Refresh', { handler: 'onClick' }).attrs.disabled, true);
  intervals.filter((x) => x.on && x.ms === 60000).forEach((x) => x.fn());
  await settle(s);
  s.eq('…and the minute coming meanwhile reads nothing more', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.path), ['/usage/settings', '/usage/days']);
  s.eq('…pressable again after', s.find('Refresh', { handler: 'onClick' }).attrs.disabled, false);
});

step('as the counts come in: a refresh that fails keeps the figures and says since when; a key that stops working goes back to the key screen', async () => {
  const s = await boot({ key: KEY });
  const t0 = Date.now(), people0 = PEOPLE(s), rev0 = s.c.state.us_rev;
  B.usage.push([day(-1), 'lena@celadyne.com', 'plan', 'active', '', 'gantt', 'direct', 'desktop', 20]);
  B.once({ method: 'GET', path: '/usage/days', status: 503 });
  s.advance(60000);
  await tick(s);
  s.eq('the broker away: the figures as they were, not updated since the last read', [PEOPLE(s), s.c.state.us_rev, UPD(s), s.find((e) => e.attrs && e.attrs['data-k'] === 'us-upd').attrs.class],
    [people0, rev0, 'Not updated since ' + CLK(t0), 'us-upd stale']);
  s.ok(!s.c.state.us_banner && !(s.c.state.toasts || []).length, 'no banner, no toast');
  B.once({ method: 'GET', path: '/usage/settings', offline: true });
  s.advance(60000);
  await tick(s);
  s.eq('offline: the same', UPD(s), 'Not updated since ' + CLK(t0));
  s.advance(60000);
  await tick(s);
  s.eq('a minute later it reads again, and puts it right', [UPD(s), PEOPLE(s)], ['Updated ' + CLK(Date.now()), String(Number(people0) + 1)]);
  B.key = 'a-new-usage-key';
  s.advance(60000);
  await tick(s);
  s.eq('the key no longer opens usage: the key screen, and it isn’t kept', [!!s.vals.sh.gate, s.c.state.us_keyErr, W.localStorage.getItem('rd_usage_key')],
    [true, 'That key didn’t open usage. Nothing was loaded.', null]);
  let n0 = B.log.length;
  s.advance(60000);
  await tick(s);
  s.eq('…and the minute reads nothing without a key', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).length, 0);
  /* a refresh under way with a key that stops working, answered after a new key was put in: the new key stays */
  const s2 = await boot({ key: KEY });
  B.key = 'a-new-usage-key';
  s2.click('Refresh');
  s2.c.setState({ us_key: 'a-new-usage-key' });
  await settle(s2);
  s2.eq('the old key’s 401 come late: the new key kept, no key screen', [s2.c.state.us_key, !!s2.vals.sh.gate, W.localStorage.getItem('rd_usage_key')], ['a-new-usage-key', false, KEY]);
});

step('as the counts come in, finer than a day: the quarter hours read again, and a quarter hour closing moves the figures on', async () => {
  const s = await boot({ key: KEY, resolution: '15m' });
  const q0 = Math.floor(Date.now() / 900000), rev0 = s.c.state.us_rev;
  let n0 = B.log.length;
  s.advance(60000);
  await tick(s);
  s.eq('their quarter hours too: the last three days of them, to the one in progress',
    B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.path + x.query).slice(-1), ['/usage/slots?from=' + (q0 - 288) + '&to=' + q0]);
  s.eq('nothing new in the same quarter hour: not worked out again', s.c.state.us_rev, rev0);
  /* the quarter hour in progress closes with nothing new in it: the windows move on all the same */
  s.advance(15 * 60000);
  await tick(s);
  s.eq('a quarter hour closed, nothing new: the figures move on', s.c.state.us_rev, rev0 + 1);
  s.click('People', { within: 'us-pages' });
  const toru = () => (s.vals.sh.pp.rows.find((r) => r.name === 'Toru Hayashi') || {});
  const t0 = JSON.stringify(toru());
  /* Toru's minutes come in late for a quarter hour already closed */
  B.slots.push([q0, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 'direct', 'desktop', 10]);
  s.advance(60000);
  await tick(s);
  s.eq('a closed quarter hour’s counts come in late: the figures follow, Toru’s minutes in them', [s.c.state.us_rev, JSON.stringify(toru()) !== t0], [rev0 + 2, true]);
  n0 = B.log.length;
  s.advance(60000);
  await tick(s);
  s.eq('the next minute, nothing new: not worked out again', s.c.state.us_rev, rev0 + 2);
  /* the resolution changed in another browser: what it reads, all at once */
  B.settings.resolution = 'day';
  n0 = B.log.length;
  s.advance(60000);
  await tick(s);
  s.eq('a resolution changed elsewhere: read again in full', B.log.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.path),
    ['/usage/settings', '/usage/settings', '/usage/days']);
  s.eq('…by the day now', s.c.D.usage.settings.resolution, 'day');
});

step('the Usage page never writes a document and never counts itself', async () => {
  const s = await boot({ key: KEY });
  s.click('People', { within: 'us-pages' });
  s.click('Apps and features', { within: 'us-pages' });
  s.c.openSheet('kit.probe', {}, {}); s.render(); s.c.closeAllSheets(); s.render();
  /* even a change to a document (no control here makes one) stays unsaved */
  s.c.mutate((D) => { D.docs['EXEC-DIV-FC'].usageProbe = 1; });
  s.advance(120000); await settle(s);
  s.eq('no PUT, no POST /usage', [B.log.filter((x) => x.method === 'PUT').length, B.log.filter((x) => x.path === '/usage').length], [0, 0]);
  s.eq('the counter is off here', s.ns.USAGE.peek().on, false);
});

if (require.main === module) {
  (async function run() {
    for (const [label, fn] of STEPS) {
      try { await fn(); } catch (e) { LIVE_SIM.ok(false, 'step "' + label + '": ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n     ')); }
    }
    LIVE_SIM.eq('no request ever left for another address', B.foreign, []);
    done();
  })();
}

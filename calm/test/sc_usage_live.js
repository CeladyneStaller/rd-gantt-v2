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

const { Sim, load, done } = require('./dc');
const FILE = process.argv[2] || 'out/live/Usage-A.dc.html';
const BROKER = 'https://web-production-b17a2.up.railway.app';
const TOKEN = 'tok-live-1', KEY = 'usage-key-live-1';
const COREY = { hub: 'corey@celadyne.com', role: 'cto' };
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
function reply(status, data) {
  return { status: status, ok: status >= 200 && status < 300, json: () => (data === undefined ? Promise.reject(new SyntaxError('no body')) : Promise.resolve(clone(data))) };
}
const COLS = ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'];
const B = {
  token: TOKEN, key: KEY, seq: 0, state: {}, users: [], log: [], rules: [], foreign: [], usage: [], settings: null,
  reset(docs, users, usage) {
    this.seq = 0; this.state = {}; this.log = []; this.rules = []; this.token = TOKEN; this.key = KEY;
    this.users = clone(users || []);
    this.usage = clone(usage || []);
    this.settings = { keepDays: 396, includeMe: false, firstDay: this.usage.length ? this.usage[0][0] : null, bytes: 52000 };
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
      if (p === '/usage/settings' && method === 'PATCH') { Object.assign(this.settings, body || {}); return Promise.resolve(reply(200, this.settings)); }
      if (p === '/usage/days' && method === 'GET') {
        const from = u.searchParams.get('from'), to = u.searchParams.get('to');
        return Promise.resolve(reply(200, { cols: COLS, rows: this.usage.filter((r) => r[0] >= from && r[0] <= to) }));
      }
      if (p === '/usage/forget' && method === 'POST') {
        const e = String((body && body.email) || '').toLowerCase();
        const n = this.usage.filter((r) => r[1] === e).length;
        this.usage = this.usage.filter((r) => r[1] !== e);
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
const USG = require('../apps/usage/engine.js');

/* ------------------------------------------------------------------ the page around the board */
let W = null;
const intervals = [];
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
  global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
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
  B.reset(SAMPLE.docs, SAMPLE.users, o.usage || USAGE);
  intervals.length = 0;
  return new Sim(FILE);
}
/* NET's 25-second poll, now */
async function poll(s) { intervals.filter((x) => x.on && x.ms >= 20000).forEach((x) => x.fn()); return settle(s); }
async function settle(s, n) { for (let i = 0; i < (n || 30); i++) await new Promise((r) => setImmediate(r)); if (s) s.render(); return s; }
async function boot(o) { const s = page(o); s.c.componentDidMount(); await settle(s); return s; }
const usageCalls = () => B.log.filter((x) => /^\/usage\//.test(x.path));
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

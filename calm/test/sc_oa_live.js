/* Live-build scenarios for Orders (apps/orders, LIVE.md), built November 15.
     node test/sc_oa_live.js                                builds the live board into out/live and runs it
     node test/sc_oa_live.js out/live/Orders-A.dc.html      a board you built yourself:
                                                              python3 build.py orders --flag=live --out=out/live
   Nothing here touches the network: as in sc_mine_live.js, `fetch` is replaced by an in-memory broker that speaks
   today's contract and refuses any other address; its documents are the shared sample. What Orders adds: it reads
   every division's document of both apps, the specifications and the Orders document, and writes the Orders document
   and, when an order's change passes a gate, Execution's (never the portfolio, BIZ- or SPEC-); an engineer signed in
   to the Hub sees no money; ?period=, ?type=, ?view=table and ?order= apply on the first load; a 412 on the Orders
   document merges and saves again; only the Orders document's changes from another editor are said. Saved views
   (November 18): Ship Out Samples' and Ordered and shipped's arrangement follows the person through /prefs (area
   ordersApp), waits in this browser while the broker can't be reached, and stays in this browser when signed out;
   the columns' order, sort levels and folded groups too, and a view saved in the earlier form reads and moves over.
   A Ship Out Samples cell changed in place (November 19) writes the Orders document only. Renumbering by customer
   (November 19) is one save of the Orders document, and a link with the number an order had opens it. A completed
   order corrected (November 19), from its sheet or a cell, is one save of the Orders document, with its history line
   and the log's. */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ROOT = path.join(__dirname, '..');

/* no board given (test/run_all.js runs it this way): build the live board, then run this file on it */
if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try {
    execFileSync(PY, ['build.py', 'orders', '--flag=live', '--out=out/live'], { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    console.log('FAIL live build: ' + String((e.stdout || '') + (e.stderr || '') || e.message).trim().split('\n').slice(-3).join(' | '));
    fail++;
  }
  if (!fail) {
    const r = spawnSync(process.execPath, [__filename, path.join('out', 'live', 'Orders-A.dc.html')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
    /* the count is the child's last line on stdout; its console warnings (stderr) are shown before ours */
    const lines = String(r.stdout || '').trim().split('\n');
    const m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
    lines.slice(0, -1).concat(String(r.stderr || '').trim().split('\n').filter(Boolean)).forEach((l) => console.log(l));
    if (m) { pass += Number(m[1]); fail += Number(m[2]); } else { fail++; console.log('FAIL Orders-A.dc.html: no result (exit ' + r.status + ')'); }
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;   // a CommonJS module may return at the top level: the scenarios below run in the child
}

const { Sim, load, done } = require('./dc');
const FILE = process.argv[2] || 'out/live/Orders-A.dc.html';
const BROKER = 'https://web-production-b17a2.up.railway.app';   // never reached: the fake fetch answers it
const TOKEN = 'tok-live-1';
const PRIYA = { hub: 'priya@celadyne.com', role: 'ic' }, TORU = { hub: 'toru@celadyne.com', role: 'lead' };
const SAM = { hub: 'sam@celadyne.com', role: 'lead' }, ERIN = { hub: 'erin@celadyne.com', role: 'lead' };
const COREY = { hub: 'corey@celadyne.com', role: 'cto' }, DANA = { hub: 'dana@celadyne.com', role: 'ceo' };

/* ------------------------------------------------------------------ the in-memory broker */
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
function reply(status, data) {
  return { status: status, ok: status >= 200 && status < 300, json: () => (data === undefined ? Promise.reject(new SyntaxError('no body')) : Promise.resolve(clone(data))) };
}
const B = {
  token: TOKEN, seq: 0, state: {}, users: [], prefs: {}, log: [], rules: [], foreign: [],
  reset(docs, users) {
    this.seq = 0; this.state = {}; this.prefs = {}; this.log = []; this.rules = []; this.token = TOKEN;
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
  /* a one-off answer for the next matching call: { method, path, status | offline } */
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
    this.log.push({ method: method, path: p, id: m ? m[1] : '', version: !!(m && m[2]), ifMatch: h['If-Match'], auth: h.Authorization, body: body });
    for (let i = 0; i < this.rules.length; i++) {
      const r = this.rules[i];
      if (r.method !== method || r.path !== p) continue;
      if (r.once) this.rules.splice(i, 1);
      if (r.offline) return Promise.reject(new TypeError('Failed to fetch'));
      if (r.status) return Promise.resolve(reply(r.status, { error: 'injected ' + r.status }));
      break;
    }
    if (h.Authorization !== 'Bearer ' + this.token) return Promise.resolve(reply(401, { error: 'unauthorized' }));
    if (m) {
      const cur = this.state[m[1]];
      if (method === 'GET' && m[2]) return Promise.resolve(cur ? reply(200, { version: cur.version, etag: cur.etag }) : reply(404, { error: 'not found' }));
      if (method === 'GET') return Promise.resolve(cur ? reply(200, { doc: cur.doc, etag: cur.etag, version: cur.version }) : reply(404, { error: 'not found' }));
      if (method === 'PUT') {
        if (String(h['If-Match']) !== (cur ? cur.etag : '0')) return Promise.resolve(reply(412, { error: 'precondition failed' }));
        const nv = this.put(m[1], body && body.doc);
        return Promise.resolve(reply(200, { etag: nv.etag, version: nv.version }));
      }
    }
    if (p === '/roster' && method === 'GET') return Promise.resolve(reply(200, { users: this.users }));
    const pm = /^\/prefs\/(.+)$/.exec(p);
    if (pm && method === 'GET') return Promise.resolve(reply(200, { prefs: this.prefs[pm[1]] || { kbDone: {} } }));
    /* the broker's merge: only the keys sent change, null removes one, an area left empty goes */
    if (pm && method === 'PATCH') {
      const cur = clone(this.prefs[pm[1]] || {});
      Object.keys(body || {}).forEach((a) => {
        const b = Object.assign({}, cur[a] || {});
        Object.keys(body[a] || {}).forEach((k) => { if (body[a][k] == null) delete b[k]; else b[k] = body[a][k]; });
        if (Object.keys(b).length) cur[a] = b; else delete cur[a];
      });
      this.prefs[pm[1]] = cur;
      return Promise.resolve(reply(200, { email: pm[1], prefs: cur, version: ++this.seq }));
    }
    return Promise.resolve(reply(404, { error: 'no route' }));
  }
};
/* no real request can leave this process */
const fakeFetch = (url, opts) => B.handle(url, opts);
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
  return { docs: docs, users: S.roster.users };
}
const SAMPLE = sampleDocs();

/* ------------------------------------------------------------------ the page around the board */
let W = null;
const intervals = [];
function makeStore(init) {
  const m = Object.assign({}, init || {});
  return { getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m };
}
function prepWindow() {
  load(FILE);                       // parses and evaluates the board once (dc.js installs its globals here)
  W = global.window;
  W.fetch = fakeFetch;
  W.addEventListener = () => {};
  W.removeEventListener = () => {};
  W.history = { state: null, replaceState(st, t, url) { const u = new URL(url, W.location.href); W.location.href = u.href; W.location.search = u.search; } };
  global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  global.setInterval = (fn, ms) => { intervals.push({ fn: fn, ms: ms, on: true }); return intervals.length; };
  global.clearInterval = (id) => { if (intervals[id - 1]) intervals[id - 1].on = false; };
  global.fetch = fakeFetch;
  /* dc.js's fake clock has no clearTimeout; NET's save cap needs one (as in sc_exec_live.js) */
  const dcSetTimeout = global.setTimeout;
  let tid = 0;
  const cancelled = new Set();
  global.setTimeout = (fn, ms) => { const id = ++tid; dcSetTimeout(() => { if (cancelled.has(id)) { cancelled.delete(id); return; } fn(); }, ms); return id; };
  global.clearTimeout = (id) => { if (id) cancelled.add(id); };
}
prepWindow();
const LIVE_SIM = new Sim(FILE);

/* a fresh page: storage, address and broker as given; the board is constructed and NOT yet mounted */
function page(o) {
  o = o || {};
  const u = new URL('https://celadynestaller.github.io/CeladyneHQ/orders_app.html' + (o.search || ''));
  W.location = { href: u.href, search: u.search, assign() {} };
  const ls = Object.assign({}, o.token === null ? {} : { rd_broker_token: o.token || TOKEN }, o.storage || {});
  if (o.hub) ls.hub_session_v1 = JSON.stringify({ email: o.hub, role: 'user', orgRole: o.role || 'ic', issuedAt: Date.now() - 1000, expiresAt: Date.now() + 8 * 3600000 });
  W.localStorage = makeStore(ls);
  W.sessionStorage = makeStore(o.session || {});
  if (!o.keepBroker) B.reset(o.docs || SAMPLE.docs, o.users || SAMPLE.users);
  intervals.length = 0;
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


const ord = (s, no) => Object.values(s.c.D.orders.orders).find((o) => o.no === no);
const brokerOrd = (no) => Object.values(B.doc('orders').orders).find((o) => o.no === no);
const SAMPLE_ORD = (no) => Object.values(SAMPLE.docs.orders.orders).find((o) => o.no === no);
const banner = (s) => (s.vals.sh.banner ? s.vals.sh.banner.text : '');
const toasts = (s) => (s.c.state.toasts || []).map((t) => t.text);
const closeSheets = (s) => { s.c.closeAllSheets(); s.render(); return s; };
const dollars = (s) => (s.text.match(/\$[\d,]+/g) || []);
const ED = { within: 'Editor' };
const DOCS = ['portfolio', 'EXEC-DIV-FC', 'EXEC-DIV-EL', 'BIZ-DIV-BD', 'BIZ-DIV-PT', 'SPEC-DIV-FC', 'SPEC-DIV-EL', 'orders'];

const STEPS = [];
function step(label, fn) { STEPS.push([label, fn]); }

/* ------------------------------------------------------------------------ 1. construction, the plan, sign-in */
step('constructed with no data: "Loading…", and nothing asked of the broker', async () => {
  const s = page(COREY);
  s.eq('loading', [s.c.state.oa_load, s.c.ctx.loaded, s.vals.sh.isOverview, s.vals.sh.empty.text], ['loading', false, false, 'Loading the orders from the broker…']);
  s.ok(!s.has('Add order'), 'no Add order before the load');
  s.eq('no request before componentDidMount', B.log.length, 0);
  s.clean('before the first load');
});

step('plan: every division’s documents and the Orders document; writes the Orders document and Execution’s', async () => {
  const s = await boot(COREY);
  const got = B.log.filter((x) => x.method === 'GET' && x.id && !x.version).map((x) => x.id);
  s.eq('roster first', B.log[0].path, '/roster');
  s.eq('documents loaded', got, DOCS);
  s.eq('then this person’s saved views', B.log.filter((x) => /^\/prefs\//.test(x.path)).map((x) => x.method + ' ' + x.path), ['GET /prefs/corey@celadyne.com']);
  const plan = s.c.net.plan;
  s.eq('roster, prefs, autoPass', [plan.roster, plan.prefs, plan.autoPass], [true, true, true]);
  s.eq('docs(P)', plan.docs(s.c.D.portfolio), DOCS.slice(1));
  const ids = ['portfolio', 'EXEC-DIV-EL', 'EXEC-DIV-FC', 'BIZ-DIV-BD', 'BIZ-DIV-PT', 'SPEC-DIV-EL', 'SPEC-DIV-FC', 'orders'];
  s.eq('writable: the Orders document and Execution’s', ids.map((id) => plan.writable(id)), [false, true, true, false, false, false, false, true]);
  s.eq('quiet: all but the Orders document', ids.map((id) => !!plan.quiet(id)), [false, true, true, true, true, true, true, false]);
  s.eq('registered read-only', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-EL'].map((id) => s.c.net.reg[id] && s.c.net.reg[id].writable), [false, false, false]);
  s.eq('nothing written on load', B.puts().length, 0);
  s.eq('every request went to the broker with the token', [B.foreign.length, B.log.every((x) => x.auth === 'Bearer ' + TOKEN)], [0, true]);
  s.eq('loaded: the overview', [s.c.state.oa_load, s.c.ctx.loaded, s.vals.sh.isOverview, banner(s), s.vals.sh.empty], ['ok', true, true, '', null]);
  s.eq('the five orders of the last 12 months', s.vals.sh.types.map((t) => t.label + ' ' + t.n).slice(-1), ['No type yet 5']);
  s.click('Settings', { within: 'oa-pages' });
  s.eq('the picker is fixed to the Hub person', [s.vals.sh.settings.hub.fixed, s.vals.sh.settings.hub.value], [true, 'corey@celadyne.com']);
  s.ok(!s.has('Restore the sample data'), 'no sample data to restore');
  s.expect('Build: calm-2 (Orders).');
  closeSheets(s);
  s.clean('loaded');
});

step('the Hub sign-in decides who sees money and who may act', async () => {
  let s = await boot(PRIYA);
  s.eq('an engineer: no dollar, no Add order', [dollars(s), s.has('Add order'), s.vals.sh.money], [[], false, false]);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Actions for PO-1041');
  const m = s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1041').menu;
  s.eq('her menu opens the order only', [m.acts.map((a) => a.label), m.only], [['Open the order'], 'Nothing for you to do on it now.']);
  s.eq('nothing written', B.puts().length, 0);
  s = await boot(SAM);
  s.eq('the Sales owner: money and Add order', [dollars(s).length > 0, s.has('Add order')], [true, true]);
  s = await boot({});
  s.eq('signed out: no money, nothing to do', [dollars(s), s.has('Add order'), s.vals.sh.me.name], [[], false, 'Signed out']);
  s.clean('sign-in');
});

/* ------------------------------------------------------------------------ 2. load states */
step('no token: says so and asks for nothing; a token saved in Settings loads', async () => {
  const s = await boot(Object.assign({ token: null }, COREY));
  s.eq('no request without a token', B.log.length, 0);
  s.eq('state', s.c.state.oa_load, 'notoken');
  s.eq('the panel', s.vals.sh.empty.text, 'Not loaded. No broker token in this browser yet. Open this page from the Hub or another app, or add the token in Settings.');
  s.eq('the banner', banner(s), 'No broker token in this browser yet. Open this page from the Hub or another app, or add the token in Settings.');
  s.click('Open settings');
  s.expect('No token saved. Nothing loads or saves until you add one.');
  s.click('Save token');
  s.ok(toasts(s).indexOf('Paste the broker token first.') >= 0, 'an empty token is not saved');
  s.type('Broker token', '  ' + TOKEN + '  ');
  s.click('Save token');
  await settle(s);
  s.eq('kept in this browser, trimmed', W.localStorage.getItem('rd_broker_token'), TOKEN);
  s.eq('loaded', [s.c.net.loaded, s.c.state.oa_load, banner(s)], [true, 'ok', '']);
  s.ok(!s.see(TOKEN), 'the token is never shown');
  closeSheets(s);
  s.ok(s.vals.sh.isOverview, 'the overview');
  s.clean('token saved');
});

step('the broker refuses the token (401)', async () => {
  const s = await boot(Object.assign({ token: 'stale' }, COREY));
  s.eq('state', s.c.state.oa_load, 'badtoken');
  s.eq('the banner', banner(s), 'The broker didn’t accept the token (401). Check it in Settings.');
  s.eq('the panel', s.vals.sh.empty.text, 'Not loaded. The broker didn’t accept the token; check it in Settings.');
  s.ok(s.has('Open settings'), 'a way to Settings');
  s.clean('401');
});

step('a failed load says so with the status; Try again loads', async () => {
  const s = page(COREY);
  B.once({ method: 'GET', path: '/state/orders', status: 500 });
  s.c.componentDidMount();
  await settle(s);
  s.eq('the banner', banner(s), 'Load failed (500). Check the token in Settings.');
  s.eq('the panel', s.vals.sh.empty.text, 'Not loaded. The last load failed; check the token in Settings.');
  s.click('Try again');
  await settle(s);
  s.eq('loaded on the second try', [s.c.net.loaded, s.vals.sh.isOverview, banner(s)], [true, true, '']);
  s.clean('failed then loaded');
});

step('offline at load: says so, and tries again by itself', async () => {
  const s = page(COREY);
  B.once({ method: 'GET', path: '/state/portfolio', offline: true });
  s.c.componentDidMount();
  await settle(s);
  s.eq('the banner', banner(s), 'Couldn’t reach the broker. Check your connection; this page keeps trying.');
  s.eq('the panel', s.vals.sh.empty.text, 'Not loaded. Couldn’t reach the broker; this page keeps trying.');
  s.advance(6000);
  await settle(s, 40);
  s.eq('loaded on its own', [s.c.net.loaded, s.vals.sh.isOverview, banner(s)], [true, true, '']);
  s.clean('offline then loaded');
});

/* ------------------------------------------------------------------------ 3. what it writes */
step('Record shipment from a row saves to the Orders document only', async () => {
  const s = await boot(ERIN);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Actions for PO-1041');
  s.click('~Record shipment', { within: 'oa-menu' });
  s.type('Carrier', 'UPS', ED);
  s.click('Record shipment', { within: 'Editor', nth: 0 });
  const etag0 = B.state.orders.etag;
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch, puts[0] && puts[0].body.client], [['orders'], etag0, 'calm-2']);
  s.eq('the broker has the shipment', brokerOrd(1041).shipments.map((x) => [x.lines[0].qty, x.carrier || '']), [[20, 'FedEx Freight'], [20, 'UPS']]);
  s.eq('the row follows', s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1041').shipped, '40 of 40 m²');
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('shipped');
});

step('a Ship Out Samples cell changed in place saves to the Orders document only', async () => {
  const s = await boot(ERIN);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  const sp = () => s.vals.sh.sp, row = (po) => sp().rows.find((r) => r.cells[0].t === po);
  s.eq('her own: the shipped line’s shipment', row('PO-1041').cells.filter((c) => c.edit).map((c) => c.k), ['c-carrier', 'c-tracking']);
  s.click('~Change Tracking: PO-1041, line 1');
  s.type('Tracking: PO-1041, line 1', '1Z999AA10123456784');
  s.key('Tracking: PO-1041, line 1', 'Enter');
  const etag0 = B.state.orders.etag;
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('the broker has it, on the line’s shipment, with its history', [brokerOrd(1041).shipments.map((x) => x.tracking || ''), brokerOrd(1041).history.slice(-1)[0].what],
    [['1Z999AA10123456784'], 'Changed the shipment of ' + row('PO-1041').cells.find((c) => c.k === 'c-shippedOn').t + ': tracking']);
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('cell');
});

step('PO numbers by customer: the CTO renumbers from Settings in one save; a link by the number an order had opens it', async () => {
  const docs = clone(SAMPLE.docs), refs = { 1036: 'RID-MEM-1036', 1038: 'RID-STK-1038', 1041: 'TAM-MEM-1041', 1042: 'SAW-STK-1042', 1043: 'RID-STK-1043' };
  Object.values(docs.orders.orders).forEach((o) => { if (refs[o.no]) o.ref = refs[o.no]; });
  docs.orders.numbering = { customers: { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' }, 'tamarack energy': { name: 'Tamarack Energy', code: 'TAM' }, 'sawtooth h2 hub': { name: 'Sawtooth H2 Hub', code: 'SAW' } } };
  let s = await boot(Object.assign({ docs: docs }, COREY));
  s.click('Settings', { within: 'oa-pages' });
  s.click('Renumber by customer…');
  s.check('I understand the new numbers replace the current ones', true);
  const etag0 = B.state.orders.etag;
  s.click('Renumber 5 orders');
  await saveNow(s);
  const puts = B.puts();
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('on the broker: each customer’s from 1001 by order date, the number each had, numbers by customer from now on', [[1036, 1038, 1041, 1042, 1043].map((n) => brokerOrd(n).ref + ' ' + brokerOrd(n).formerRefs.join()),
    B.doc('orders').numbering.customers['ridgeline power'].seq, B.doc('orders').numbering.perCustomer.moved],
    [['RID-MEM-1001 RID-MEM-1036', 'RID-STK-1002 RID-STK-1038', 'TAM-MEM-1001 TAM-MEM-1041', 'SAW-STK-1001 SAW-STK-1042', 'RID-STK-1003 RID-STK-1043'], 1003, 5]);
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('renumbered');
  s = await boot(Object.assign({ search: '?order=RID-STK-1043', keepBroker: true }, COREY));
  s.eq('a link with the number it had opens it', [s.c.sheet() && s.c.sheet().kind, s.vals.ord.order && s.vals.ord.order.title], ['ord.order', 'RID-STK-1003 · Ridgeline Power']);
  s.clean('link');
});

/* December 1: older orders not shipped yet take their customers' next CT names, once, from Settings */
step('Serial numbers for older orders: the CTO names them from Settings in one save; the broker keeps each line’s names, each customer’s count and when', async () => {
  const s = await boot(COREY);
  s.click('Settings', { within: 'oa-pages' });
  s.click('Name their units…');
  s.eq('the list', s.vals.ord.snolder.rows.map((r) => [r.ref, r.names]), [['PO-1038', 'CT-1 thru CT-4'], ['PO-1042', 'CT-1'], ['PO-1043', 'CT-5 thru CT-6']]);
  const etag0 = B.state.orders.etag;
  s.click('Name the units of 3 orders');
  await saveNow(s);
  const puts = B.puts(), bd = B.doc('orders');
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('on the broker: the names, each order following them, its history; each customer’s count; when, by whom, how many',
    [[1038, 1042, 1043].map((n) => [brokerOrd(n).lines[0].made.names, brokerOrd(n).serials, brokerOrd(n).history.slice(-1)[0].what]),
      [bd.numbering.customers['ridgeline power'].sn, bd.numbering.customers['sawtooth h2 hub'].sn], [bd.numbering.snOlder.by, bd.numbering.snOlder.orders, bd.numbering.snOlder.units]],
    [[['CT-1 thru CT-4', true, 'Serial numbers given from Settings: CT-1 thru CT-4'], ['CT-1', true, 'Serial numbers given from Settings: CT-1'], ['CT-5 thru CT-6', true, 'Serial numbers given from Settings: CT-5 thru CT-6']],
      [6, 1], ['corey@celadyne.com', 3, 7]]);
  s.eq('orders that shipped as they were', [1036, 1041].map((n) => [brokerOrd(n).serials, brokerOrd(n).lines.map((l) => (l.made && l.made.names) || null)]), [1036, 1041].map((n) => [SAMPLE_ORD(n).serials, SAMPLE_ORD(n).lines.map((l) => (l.made && l.made.names) || null)]));
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('older orders named');
});
step('an older order’s update saved as the CTO named the older orders (412): no CT name is given twice, and it says so', async () => {
  const s = await boot(TORU);
  s.ns.ORDERS.open(s.c, Object.values(s.c.D.orders.orders).find((o) => o.no === 1043).id); s.render();
  s.click('Technical update', { within: 'Technical update' });
  s.eq('offered Ridgeline’s next', s.vals.ord.update.lines.map((l) => l.names), ['CT-1 thru CT-2']);
  const theirs = B.doc('orders');
  s.ns.ORD.snOlder(theirs, SAMPLE.docs.portfolio, { now: Date.now(), who: 'corey@celadyne.com' });
  B.put('orders', theirs);                 // named from Settings on another page; this page hasn't polled yet
  s.click('Save update');
  await saveNow(s);
  await settle(s, 40);
  s.flush(3000);
  await settle(s, 40);
  const bd = B.doc('orders');
  s.eq('on the broker: Settings’ names kept; this page’s moved past them, in its history; the count the highest',
    [brokerOrd(1038).lines[0].made.names, brokerOrd(1043).lines[0].made.names, brokerOrd(1043).history.slice(-1)[0].what, bd.numbering.customers['ridgeline power'].sn],
    ['CT-1 thru CT-4', 'CT-7 thru CT-8', 'Serial numbers CT-1 thru CT-2 were given to another order at the same time: now CT-7 thru CT-8', 8]);
  s.ok(toasts(s).some((t) => /PO-1043’s CT-1 thru CT-2 are now CT-7 thru CT-8: another order was given those serial numbers at the same time\./.test(t)), 'and it says so');
  s.clean('412, older orders');
});

step('how a line was made (December 2): the technical update’s rows and units, and the note they write, save to the Orders document only', async () => {
  const docs = clone(SAMPLE.docs);
  Object.values(docs.orders.orders).find((o) => o.no === 1043).lines[0].kind = 'ccm';
  const s = await boot(Object.assign({ docs: docs }, TORU));
  s.ns.ORDERS.open(s.c, ord(s, 1043).id); s.render();
  s.click('Technical update', { within: 'Technical update' });
  const l = () => s.vals.ord.update.lines[0], ED = { within: 'Editor' };
  s.type('Base membrane name', 'BF-12', ED);
  s.type('Anode tape catalyst loading, mg/cm²', '0.44', ED);
  s.type('CT-1 anode decal, %', '93', ED);
  const NOTE = '**Base membrane:** BF-12\n\n**Anode catalyst tape:** 0.44 mg/cm²\n**Sample catalyst loading:**\n- CT-1: anode decal 93%, 0.41 mg/cm²';
  s.eq('a row per unit by the names offered; the note written as typed', [l().build.units.rows.map((u) => u.name), l().notes, l().nt.tag], [['CT-1', 'CT-2'], NOTE, 'Follows the inputs']);
  const etag0 = B.state.orders.etag;
  s.click('Save update');
  await saveNow(s);
  const puts = B.puts(), m = brokerOrd(1043).lines[0].made;
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('on the broker: the inputs as typed, the note, what they wrote', [m.build, m.tapes.a.map((t) => t.load), m.units, m.notes, Object.keys(m.noteFrom)],
    [{ base: { name: 'BF-12' } }, ['0.44'], { 'CT-1': { a: '93' } }, NOTE, ['base', 'tapeA', 'loads', 'u:CT-1']]);
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('how it was made');
});

step('the decal’s units and a second press (December 2, canvas row 9): picked units and both presses save to the Orders document only', async () => {
  const docs = clone(SAMPLE.docs);
  Object.values(docs.orders.orders).find((o) => o.no === 1043).lines[0].kind = 'ccm';
  const s = await boot(Object.assign({ docs: docs }, TORU));
  s.ns.ORDERS.open(s.c, ord(s, 1043).id); s.render();
  s.click('Technical update', { within: 'Technical update' });
  const ED = { within: 'Editor' };
  s.type('Decal pressure', '500', ED); s.type('Decal pressure units', 'psi(g)', ED);
  s.click('Add a decal press', ED);
  s.type('Decal press 2 pressure', '25', ED); s.type('Decal press 2 anode decal length', '2.78', ED); s.type('Decal press 2 anode decal width', '2.78', ED);
  s.type('Decal press 2 anode decal units', 'in', ED);
  const etag0 = B.state.orders.etag;
  s.click('Save update');
  await saveNow(s);
  const puts = B.puts(), m = brokerOrd(1043).lines[0].made;
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('on the broker: each press with the units picked beside its values; the note a line each',
    [m.build, m.notes], [{ decal: { pres: '500', presU: 'psi(g)' }, decal2: { pres: '25', aL: '2.78', aW: '2.78', presU: 'ft-lb', aU: 'in' } },
      '**Decal press 1:** 500 psi(g)\n**Decal press 2:** 25 ft-lb; anode decal 2.78 × 2.78 in']);
  s.clean('decal presses');
});

/* a sample order made complete, as an import closes one: shipped whole, delivered, invoiced and paid, the rest skipped */
function completed(docs, no) {
  const o = Object.values(docs.orders.orders).find((x) => x.no === no), on = o.receivedOn + 20, by = 'corey@celadyne.com';
  const value = (o.lines || []).reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0);
  o.shipments = [{ id: 'sh-done', on: on, lines: o.lines.map((l) => ({ lineId: l.id, qty: l.qty })), carrier: 'FedEx Freight', tracking: 'T-1', files: [], by: by, at: 1 }];
  o.acceptance = { on: on + 3, name: '', condition: 'good', verdict: 'accepts', file: null, by: by, at: 1 };
  o.invoice = { number: 'INV-' + no, amount: value, on: on + 3, dueOn: on + 33, by: by, at: 1 };
  o.payments = [{ id: 'pay-done', on: on + 20, amount: value, ref: '', by: by, at: 1 }];
  o.agreement = null;
  o.steps.forEach((st) => { if (st.done === 'manual' || st.done === 'answer') st.skipped = { on: on, by: by, reason: 'Closed on import' }; });
  return o;
}
step('a completed order corrected, from its sheet and in a cell: one save of the Orders document each, its history and the log', async () => {
  const docs = clone(SAMPLE.docs);
  completed(docs, 1041);
  let s = await boot(Object.assign({ docs: docs }, COREY));
  const id = brokerOrd(1041).id, d0 = brokerOrd(1041).acceptance.on;
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.click('~Shipped ');
  s.click('Columns');
  s.check('Delivered on', true, ED);
  s.click('Done', ED);
  s.click('Correct completed orders');
  s.type('~Why you’re correcting them', 'The import was a day out', ED);
  s.click('Start correcting');
  const sp = () => s.vals.sh.sp, cell = (k) => sp().rows.find((r) => r.cells[0].t === 'PO-1041').cells.find((c) => c.k === 'c-' + k);
  s.click(cell('deliveredOn').edit.aria);
  s.type('Delivered on: PO-1041, line 1', new Date(Date.UTC(2020, 0, 1) + (d0 + 1) * 864e5).toISOString().slice(0, 10));
  s.key('Delivered on: PO-1041, line 1', 'Enter');
  let etag0 = B.state.orders.etag;
  await saveNow(s);
  let puts = B.puts();
  s.eq('one write, to the Orders document, at its etag', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  const log = () => Object.values(B.doc('orders').corrections || {});
  s.eq('the broker has it, its history line and the log’s', [brokerOrd(1041).acceptance.on - d0, /^Corrected: delivered .* to .*\. Why: The import was a day out$/.test(brokerOrd(1041).history.slice(-1)[0].what), log().map((x) => [x.by, x.reason, x.order.label])],
    [1, true, [['corey@celadyne.com', 'The import was a day out', 'PO-1041']]]);
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((x) => B.puts(x).length), [0, 0, 0]);
  s.clean('a cell corrected');
  s = await boot(Object.assign({ search: '?order=PO-1041', keepBroker: true }, COREY));
  s.click('Correct order');
  s.type('Tracking', 'T-2', ED);
  s.type('~Why it’s corrected', 'Tracking typed wrong', ED);
  etag0 = B.state.orders.etag;
  const n0 = B.puts().length;
  s.click('Save correction');
  await saveNow(s);
  puts = B.puts().slice(n0);
  s.eq('from its sheet: one write, to the Orders document', [puts.map((x) => x.id), puts[0] && puts[0].ifMatch], [['orders'], etag0]);
  s.eq('on the broker: corrected, still complete, two lines in the log', [brokerOrd(1041).shipments[0].tracking, brokerOrd(1041).history.slice(-1)[0].what, log().length, brokerOrd(1041).id],
    ['T-2', 'Corrected: shipment of ' + s.ns.ORD.fixDay(brokerOrd(1041).shipments[0].on) + ' tracking T-1 to T-2. Why: Tracking typed wrong', 2, id]);
  s.clean('a sheet corrected');
});

step('Add order saves the order with who takes it and who delivers it', async () => {
  const s = await boot(SAM);
  s.click('Add order');
  s.type('Customer', 'Ridgeline Power', ED);
  s.type('Line 1 product', 'PRD-EL-1', ED);
  s.type('Line 1 quantity', '1', ED);
  s.type('Line 1 unit price', '93000', ED);
  s.type('~Desired ship date', '2027-02-26', ED);
  s.click('Add order', ED);
  s.ok(toasts(s).some((t) => /^PO-1044 added\. Serial number CT-1\. Toru is asked to agree by /.test(t)), 'added, its unit named, and Toru asked to agree');
  await saveNow(s);
  s.eq('one write, to the Orders document', B.puts().map((x) => x.id), ['orders']);
  const o = brokerOrd(1044);
  s.eq('on the broker, with both objectives', o && [o.customer, o.salesObjectiveId, o.deliveringObjectiveId, o.createdBy], ['Ridgeline Power', 'OBJ-BD-2026Q4-01', 'OBJ-EL-2026Q4-01', 'sam@celadyne.com']);
  s.eq('its unit named CT-1 (November 19), in the same write: the order follows it, its customer counts from it', [o.lines[0].made, o.serials, B.doc('orders').numbering.customers['ridgeline power'].sn], [{ names: 'CT-1' }, true, 1]);
  s.eq('counted on the overview', s.vals.sh.ov.tiles[0].sub, '6 orders');
  s.clean('added');
});

step('the CTO adds an order with no objective: saved to the Orders document only', async () => {
  const s = await boot(COREY);
  s.click('Add order');
  s.type('Customer', 'Basin Hydrogen', ED);
  s.type('Line 1 product', 'PRD-EL-1', ED);
  s.type('Line 1 quantity', '1', ED);
  s.type('Line 1 unit price', '93000', ED);
  s.type('~Desired ship date', '2027-02-26', ED);
  s.type('Taken by, in Sales', 'none', ED);
  s.type('Delivered by, in Execution', 'none', ED);
  s.click('Add order', ED);
  await saveNow(s);
  s.eq('one write, to the Orders document', B.puts().map((x) => x.id), ['orders']);
  const o = brokerOrd(1044);
  s.eq('on the broker, with no objective', o && [o.customer, o.salesObjectiveId, o.deliveringObjectiveId, o.createdBy], ['Basin Hydrogen', '', '', 'corey@celadyne.com']);
  s.clean('no objective');
});
step('Import CSV saves its orders to the Orders document only; an engineer has none', async () => {
  const e = await boot({ hub: 'maya@celadyne.com', role: 'ic' });
  e.click('Ordered and shipped', { within: 'oa-pages' });
  e.eq('an engineer: no Import CSV', e.all('Import CSV').length, 0);
  const s = await boot(COREY);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Import CSV');
  s.type('~Or paste the rows', 'PO number,Customer,Order date,Product,Quantity,Unit price,Shipped,Shipped on\nX-1,Basin Hydrogen,2026-09-01,PRD-EL-1,1,93000,1,2026-10-15\nX-2,Basin Hydrogen,2026-10-20,PRD-EL-1,2,93000,,\n', ED);
  s.eq('what it adds', s.vals.sh.imp.plan.sum, '2 orders to add, 2 lines');
  s.click('Import 2 orders', ED);
  await saveNow(s);
  s.eq('one write, to the Orders document', B.puts().map((x) => x.id), ['orders']);
  const a = brokerOrd(1044), b = brokerOrd(1045);
  s.eq('on the broker: no objective, the number in the file, its history', [a && [a.customer, a.salesObjectiveId, a.deliveringObjectiveId, a.importedAs, a.shipments.length, a.history.map((h) => h.what), a.createdBy], b && [b.importedAs, b.shipments.length]],
    [['Basin Hydrogen', '', '', 'X-1', 1, ['Imported from rows pasted in as X-1, with a shipment'], 'corey@celadyne.com'], ['X-2', 0]]);
  s.eq('never the portfolio, Sales’ or the specifications', ['portfolio', 'BIZ-DIV-BD', 'SPEC-DIV-FC'].map((id) => B.puts(id).length), [0, 0, 0]);
  s.clean('imported');
});
step('the CTO deletes two orders: written to the Orders document only, with the log', async () => {
  const s = await boot(COREY);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Select');
  s.check('Select PO-1041, ' + s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1041').customer, true);
  s.check('Select PO-1042, ' + s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1042').customer, true);
  s.click('Delete 2 orders');
  s.type('~Why, for the log', 'Test orders', ED);
  s.check('~I understand they can’t be brought back', true, ED);
  s.click('Delete 2 orders', ED);
  await saveNow(s);
  s.eq('one write, to the Orders document', B.puts().map((x) => x.id), ['orders']);
  const lg = Object.values(B.doc('orders').deleted || {});
  s.eq('on the broker: gone, and the log', [brokerOrd(1041), brokerOrd(1042), lg.length, lg[0] && lg[0].by, lg[0] && lg[0].reason, lg[0] && lg[0].orders.map((o) => o.label)],
    [undefined, undefined, 1, 'corey@celadyne.com', 'Test orders', ['PO-1041', 'PO-1042']]);
  s.clean('deleted');
});
step('another editor saved the Orders document first (412): the saves merge', async () => {
  const s = await boot(ERIN);
  const theirs = B.doc('orders');
  Object.values(theirs.orders).find((o) => o.no === 1043).notes = 'Call before shipping.';
  B.put('orders', theirs);                 // saved by someone else; this page hasn't polled yet
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Actions for PO-1041');
  s.click('~Record shipment', { within: 'oa-menu' });
  s.click('Record shipment', { within: 'Editor', nth: 0 });
  await saveNow(s);
  await settle(s, 40);
  s.flush(3000);
  await settle(s, 40);
  const puts = B.puts('orders');
  s.eq('refused once, then saved over theirs', [puts.length >= 2, B.state.orders.version >= 3], [true, true]);
  s.eq('both on the broker: their note and this shipment', [brokerOrd(1043).notes, brokerOrd(1041).shipments.length], ['Call before shipping.', 2]);
  s.clean('412');
});
step('two editors add an order for one customer at once (412): the later page’s serial numbers move on, and it says so', async () => {
  const s = await boot(SAM);
  const theirs = B.doc('orders'), o43 = Object.values(theirs.orders).find((o) => o.no === 1043);
  theirs.orders['ord-theirs'] = Object.assign(JSON.parse(JSON.stringify(o43)), { id: 'ord-theirs', no: 1044, customer: 'Ridgeline Power', serials: true, history: [], shipments: [], payments: [],
    lines: [{ id: 'lt', productId: 'PRD-EL-1', qty: 2, unitPrice: 93000, made: { names: 'CT-1 thru CT-2' } }] });
  delete theirs.orders['ord-theirs'].ref;
  theirs.seq = 1044;
  if (!theirs.numbering) theirs.numbering = { customers: {}, types: {} };
  theirs.numbering.customers['ridgeline power'] = Object.assign({ name: 'Ridgeline Power' }, theirs.numbering.customers['ridgeline power'] || {}, { sn: 2 });
  B.put('orders', theirs);                 // added by someone else; this page hasn't polled yet
  s.click('Add order');
  s.type('Customer', 'Ridgeline Power', ED);
  s.type('Line 1 product', 'PRD-EL-1', ED);
  s.type('Line 1 quantity', '1', ED);
  s.type('Line 1 unit price', '93000', ED);
  s.type('~Desired ship date', '2027-02-26', ED);
  s.click('Add order', ED);
  await saveNow(s);
  await settle(s, 40);
  s.flush(3000);
  await settle(s, 40);
  const mine = brokerOrd(1045);
  s.eq('on the broker: theirs as they gave it; this page’s order and its name moved on, in its history; the count the highest',
    [brokerOrd(1044).lines[0].made.names, mine && mine.lines[0].made.names, mine && mine.history.slice(-1)[0].what, B.doc('orders').numbering.customers['ridgeline power'].sn],
    ['CT-1 thru CT-2', 'CT-3', 'Serial number CT-1 was given to another order at the same time: now CT-3', 3]);
  s.eq('and it says so, once each (December 21: a merge says nothing else)', toasts(s).filter((t) => /another|merged/i.test(t)), ['PO-1044 is now PO-1045: another order took its number.', 'PO-1045’s CT-1 is now CT-3: another order was given that serial number at the same time.']);
  s.eq('nothing lost', (s.vals.ui.notices || []).length, 0);
  s.clean('412, serial numbers');
});

step('?readonly: nothing to do, nothing saves, and Settings can’t turn it off', async () => {
  const s = await boot(Object.assign({ search: '?readonly' }, COREY));
  s.eq('read-only', [s.c.isRo(), s.vals.sh.roOn, s.vals.sh.showSave, s.has('Add order')], [true, true, false, false]);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.click('Actions for PO-1043');
  s.eq('the menu opens the order only', s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1043').menu.acts.map((a) => a.label), ['Open the order']);
  s.click('Close menu');
  s.c.mutate((D) => { D.orders.seq = 2000; });
  await saveNow(s);
  s.eq('nothing written', B.puts().length, 0);
  s.click('Settings', { within: 'oa-pages' });
  s.eq('locked by the link', s.vals.sh.settings.roLocked, true);
  closeSheets(s);
  s.clean('read-only');
});

/* ------------------------------------------------------------------------ saved views (November 18) */
const views = () => JSON.parse(W.localStorage.getItem('rd_orders_views') || '{}');
const prefPaths = () => B.log.filter((x) => /^\/prefs\//.test(x.path)).map((x) => x.method + ' ' + x.path);
step('saved views follow the person: sent to /prefs as they change, and another browser shows them', async () => {
  const s = await boot(COREY);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.eq('Ship Out Samples: the open lines, by the date held to', [s.vals.sh.crumb, s.vals.sh.sp.lines, s.vals.sh.sp.head.map((h) => h.label).slice(0, 3), s.vals.sh.sp.dir.label], ['Ship Out Samples', '4 lines', ['PO number', 'Customer', 'Product'], 'Earliest first']);
  s.type('Group by', 'customer');
  await settle(s);
  s.click('Columns');
  s.check('Order date', true, ED);
  await settle(s);
  closeSheets(s);
  s.click('All 5');
  await settle(s);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.type('Sort by', 'customer');
  await settle(s);
  const patches = B.log.filter((x) => x.method === 'PATCH');
  s.eq('each change sent as it happens, to this person’s ordersApp area', patches.map((x) => [x.path, Object.keys(x.body).join(), Object.keys(x.body.ordersApp).join()]),
    [['/prefs/corey@celadyne.com', 'ordersApp', 'ship'], ['/prefs/corey@celadyne.com', 'ordersApp', 'shipCols'], ['/prefs/corey@celadyne.com', 'ordersApp', 'ship'], ['/prefs/corey@celadyne.com', 'ordersApp', 'table']]);
  s.eq('on the broker: only what differs from the default, the columns in their own setting', B.prefs['corey@celadyne.com'].ordersApp, {
    ship: { group: 'customer', show: 'all' }, shipCols: ['po', 'customer', 'product', 'qty', 'unit', 'shipped', 'heldTo', 'firmness', 'where', 'shippedOn', 'carrier', 'tracking', 'receivedOn'],
    table: { sort: [{ k: 'customer', dir: 'asc' }] } });
  s.eq('nothing waits in this browser; no document written', [views().pend, B.puts().length], [{}, 0]);
  const s2 = await boot(Object.assign({ keepBroker: true }, COREY));
  s2.click('Ship Out Samples', { within: 'oa-pages' });
  s2.eq('another browser: the same columns, grouping and Show', [s2.vals.sh.sp.head.map((h) => h.label).slice(-2), s2.vals.sh.sp.groupBy.v, s2.vals.sh.sp.groups.map((g) => g.label), s2.vals.sh.sp.lines],
    [['Tracking', 'Order date'], 'customer', ['Ridgeline Power', 'Sawtooth H2 Hub', 'Tamarack Energy'], '5 lines']);
  s2.click('Ordered and shipped', { within: 'oa-pages' });
  s2.eq('and the table’s sort', [s2.vals.sh.tb.sortBy.v, s2.vals.sh.tb.foot], ['customer', '5 orders, by customer, A to Z']);
  const s3 = await boot(Object.assign({ keepBroker: true }, DANA));
  s3.click('Ship Out Samples', { within: 'oa-pages' });
  s3.eq('someone else: their own (the defaults)', [s3.vals.sh.sp.groupBy.v, s3.vals.sh.sp.head.length, s3.vals.sh.sp.lines], ['', 12, '4 lines']);
  s3.type('Group by', '');
  s3.click('Earliest first');
  s3.click('Latest first');
  await settle(s3);
  s3.eq('picking what is already shown sends nothing; back to the default removes the setting', [prefPaths().filter((x) => /dana/.test(x)), B.prefs['dana@celadyne.com']],
    [['GET /prefs/dana@celadyne.com', 'PATCH /prefs/dana@celadyne.com', 'PATCH /prefs/dana@celadyne.com'], {}]);
  s.clean('views');
});
step('a view changed while the broker can’t be reached waits in this browser and goes on the next visit', async () => {
  const s = await boot(COREY);
  const down = { method: 'PATCH', path: '/prefs/corey@celadyne.com', offline: true };
  B.rules.push(down);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.type('Group by', 'customer');
  await settle(s);
  s.eq('not on the broker; waiting here; on screen', [B.prefs['corey@celadyne.com'], views().pend, s.vals.sh.sp.groupBy.v], [undefined, { 'corey@celadyne.com': { ship: { group: 'customer' } } }, 'customer']);
  s.ns.NET.pullPrefs(s.c);
  await settle(s);
  s.eq('the broker’s older view, pulled meanwhile, doesn’t undo it', [s.c.D.prefs.ordersApp, s.vals.sh.sp.groupBy.v], [undefined, 'customer']);
  s.type('Sort by', 'customer');
  await settle(s);
  s.eq('a second change waits with it', views().pend['corey@celadyne.com'].ship, { sort: [{ k: 'customer', dir: 'asc' }], group: 'customer' });
  B.rules.splice(B.rules.indexOf(down), 1);
  const s2 = await boot(Object.assign({ keepBroker: true, storage: Object.assign({}, W.localStorage._m) }, COREY));
  s2.click('Ship Out Samples', { within: 'oa-pages' });
  s2.eq('the next visit shows it at once', s2.vals.sh.sp.groupBy.v, 'customer');
  await settle(s2, 40);
  s2.eq('and sends it once /prefs answers: on the broker, nothing waiting', [prefPaths(), B.prefs['corey@celadyne.com'].ordersApp, views().pend],
    [['GET /prefs/corey@celadyne.com', 'PATCH /prefs/corey@celadyne.com', 'GET /prefs/corey@celadyne.com', 'PATCH /prefs/corey@celadyne.com', 'PATCH /prefs/corey@celadyne.com',
      'GET /prefs/corey@celadyne.com', 'PATCH /prefs/corey@celadyne.com'], { ship: { sort: [{ k: 'customer', dir: 'asc' }], group: 'customer' } }, {}]);
  s2.clean('waiting views');
});
step('changes in quick succession go one request at a time, and the broker ends with all of them', async () => {
  const s = await boot(COREY);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.type('Group by', 'customer');
  s.type('Sort by', 'customer');
  s.click('All 5');
  s.eq('one request on its way; the rest wait for it', [B.log.filter((x) => x.method === 'PATCH').length, s.vals.sh.sp.groupBy.v, s.vals.sh.sp.sortBy.v, s.vals.sh.sp.lines], [1, 'customer', 'customer', '5 lines']);
  await settle(s, 40);
  s.eq('then the rest in one: on the broker, nothing waiting', [B.log.filter((x) => x.method === 'PATCH').map((x) => x.body.ordersApp.ship), B.prefs['corey@celadyne.com'].ordersApp, views().pend],
    [[{ group: 'customer' }, { sort: [{ k: 'customer', dir: 'asc' }], group: 'customer', show: 'all' }], { ship: { sort: [{ k: 'customer', dir: 'asc' }], group: 'customer', show: 'all' } }, {}]);
  s.clean('quick changes');
});
step('the columns’ order, sort levels and folded groups go to /prefs and come back in another browser', async () => {
  const s = await boot(COREY);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.click('Columns');
  s.click('Move Customer up', ED);
  closeSheets(s);
  s.type('Sort by', 'customer');
  s.type('Then by', 'product');
  s.type('Group by', 'customer');
  s.click('Ridgeline Power', { within: 'oa-grid' });
  await settle(s, 40);
  const mine = () => B.prefs['corey@celadyne.com'].ordersApp;
  s.eq('on the broker', [mine().shipCols.slice(0, 3), mine().ship.sort, mine().ship.group, mine().ship.fold.all, mine().ship.fold.x.length],
    [['customer', 'po', 'product'], [{ k: 'customer', dir: 'asc' }, { k: 'product', dir: 'asc' }], 'customer', false, 1]);
  const s2 = await boot(Object.assign({ keepBroker: true }, COREY));
  s2.click('Ship Out Samples', { within: 'oa-pages' });
  s2.eq('another browser: the same order, levels and folded group', [s2.vals.sh.sp.head.map((h) => h.label).slice(0, 2), s2.vals.sh.sp.levels.map((l) => l.v), s2.vals.sh.sp.groups.map((g) => g.label + ' ' + g.exp)],
    [['Customer', 'PO number'], ['customer', 'product', ''], ['Ridgeline Power false', 'Sawtooth H2 Hub true', 'Tamarack Energy true']]);
  s2.clean('order, levels and folds');
});
step('a view saved before these changes, on the broker, reads as it did and moves over to the new form on the next change', async () => {
  B.reset(SAMPLE.docs, SAMPLE.users);
  const s = page(Object.assign({ keepBroker: true }, COREY));
  B.prefs['corey@celadyne.com'] = { ordersApp: { ship: { cols: ['po', 'customer', 'receivedOn', 'where'], sort: 'customer', dir: 'desc', group: 'customer', show: 'all' }, table: { sort: 'held', dir: 'asc' } } };
  s.c.componentDidMount();
  await settle(s, 40);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.eq('read as saved', [s.vals.sh.sp.head.map((h) => h.label), s.vals.sh.sp.levels[0].v, s.vals.sh.sp.levels[0].dir.label, s.vals.sh.sp.groupBy.v, s.vals.sh.sp.lines],
    [['PO number', 'Customer', 'Order date', 'Where it is'], 'customer', 'Z to A', 'customer', '5 lines']);
  s.click('Open 4');
  await settle(s, 40);
  const last = B.log.filter((x) => x.method === 'PATCH').slice(-1)[0];
  s.eq('one request moves it over: the columns their own setting, the sort as levels; the table’s left as it was', [Object.keys(last.body.ordersApp).sort(), B.prefs['corey@celadyne.com'].ordersApp],
    [['ship', 'shipCols'], { ship: { sort: [{ k: 'customer', dir: 'desc' }], group: 'customer' }, table: { sort: 'held', dir: 'asc' }, shipCols: ['po', 'customer', 'receivedOn', 'where'] }]);
  s.click('Ordered and shipped', { within: 'oa-pages' });
  s.eq('the table’s older sort read too', [s.vals.sh.tb.levels[0].v, s.vals.sh.tb.levels[0].dir.label], ['held', 'Earliest first']);
  s.clean('older views');
});
step('signed out: views stay in this browser, and /prefs is never asked', async () => {
  const s = await boot({});
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.type('Group by', 'customer');
  s.click('Columns');
  s.eq('the sheet says where they’re kept', s.vals.sh.cols.sub, 'Ship Out Samples · 12 of 26 shown. Saved in this browser. Sign in to the Hub to keep it on every device.');
  closeSheets(s);
  await settle(s);
  s.eq('in this browser only', [views().anon, prefPaths()], [{ ship: { group: 'customer' } }, []]);
  const s2 = await boot({ storage: Object.assign({}, W.localStorage._m) });
  s2.click('Ship Out Samples', { within: 'oa-pages' });
  s2.eq('kept for the next visit in this browser', s2.vals.sh.sp.groupBy.v, 'customer');
  s2.clean('signed out');
});

/* ------------------------------------------------------------------------ 4. links and parameters */
step('?period=, ?type=, ?view=table or ship and ?order= apply on the first load', async () => {
  let s = await boot(Object.assign({ search: '?period=all&type=stack' }, COREY));
  s.eq('a type’s page, all time', [s.vals.sh.crumb, s.vals.sh.period.v], ['Stack', 'all']);
  s = await boot(Object.assign({ search: '?view=table&period=lastYear' }, COREY));
  s.eq('the table, last year: none', [s.vals.sh.crumb, s.vals.sh.tb.noRowsText], ['Ordered and shipped', 'No orders received in this period.']);
  s = await boot(Object.assign({ search: '?view=ship' }, COREY));
  s.eq('Ship Out Samples', s.vals.sh.crumb, 'Ship Out Samples');
  s = await boot(Object.assign({ search: '?period=decade&type=widgets' }, COREY));
  s.eq('unknown values: the overview, the last 12 months', [s.vals.sh.crumb, s.vals.sh.period.v], ['Overview', 'last12']);
  s = await boot(Object.assign({ search: '?order=po-1043' }, PRIYA));
  s.eq('an order by its PO number, in any case: its sheet', [s.c.sheet() && s.c.sheet().kind, s.vals.ord.order && s.vals.ord.order.title], ['ord.order', 'PO-1043 · Ridgeline Power']);
  s.eq('no money on it for her', dollars(s), []);
  s = await boot(Object.assign({ search: '?order=PO-9999' }, COREY));
  s.eq('one that isn’t here says so', [s.c.sheet(), toasts(s)], [null, ['No order PO-9999 here.']]);
  s.eq('nothing written', B.puts().length, 0);
  s.clean('parameters');
});

step('another editor’s change: the Orders document says so, the others come in quietly', async () => {
  const s = await boot(COREY);
  const poll = intervals.find((x) => x.on);
  s.ok(!!poll, 'the page polls');
  if (!poll) return;
  const ex = B.doc('EXEC-DIV-FC');
  ex.kpiUpdates = (ex.kpiUpdates || []).slice();
  B.put('EXEC-DIV-FC', ex);
  poll.fn();
  await settle(s, 40);
  s.eq('Execution’s document: quiet', banner(s), '');
  const theirs = B.doc('orders');
  Object.values(theirs.orders).find((o) => o.no === 1038).customer = 'Ridgeline Power Co-op';
  B.put('orders', theirs);
  poll.fn();
  await settle(s, 40);
  s.eq('the Orders document: said, and on screen', [banner(s), s.vals.sh.ov.customers.map((c) => c.name).indexOf('Ridgeline Power Co-op') >= 0], ['Updated from another editor.', true]);
  s.eq('nothing written', B.puts().length, 0);
  s.clean('poll');
});

/* usage counts (kit/usage.js, November 30): the Orders app's pages are its tabs */
step('usage: Orders counts its opening and each page chosen, by its code name', async () => {
  const s = await boot(COREY);
  const U = s.ns.USAGE;
  const tabs = () => U.peek().counts.filter((c) => c[1] === 'tab').map((c) => c[2]);
  s.eq('opened once', U.peek().counts.filter((c) => c[1] === 'open').map((c) => c[4]), [1]);
  s.eq('the page it opened on', tabs(), ['overview']);
  s.click('Ship Out Samples', { within: 'oa-pages' });
  s.eq('Ship Out Samples counts as ship', tabs(), ['overview', 'ship']);
  s.ok(U.peek().counts.every((c) => !/PO-|Sawtooth|Ridgeline|Tamarack/.test(c.join(' '))), 'no order or customer in any count');
});

/* ------------------------------------------------------------------------ help writes nothing (help's patch 2, CONTRACT.md §10) */
step('help writes nothing but this browser’s storage: no PUT, no /prefs, whatever is clicked in it; Guides links the practice copy', async () => {
  const s = await boot(COREY);
  await saveNow(s);
  const n0 = B.log.length;
  s.click('key:help.open');
  ['guides', 'news', 'caps', 'page'].forEach((x) => s.click('key:help.sec.' + x));
  s.click('key:help.sec.caps'); s.click('key:help.capsMine'); s.click('key:help.capsAll');
  s.click('key:help.sec.guides');
  s.eq('Guides links the practice copy beside the page, and each guide gains Practice this', [s.vals.help.sheet.practice && s.vals.help.sheet.practice.href, s.vals.help.sheet.guides[0].practice],
    ['practice/orders_app.html', 'practice/orders_app.html?guide=' + s.ns.HELP.guidesFor()[0].id]);
  s.click('key:help.guideStart', { nth: 0 });
  s.ok(!!s.vals.help.guide, 'a guide started');
  s.click('key:help.guideStop');
  s.click('key:orders.nav.settings');
  s.click('key:help.cards'); s.click('key:help.cards');
  closeSheets(s);
  s.advance(61000); await settle(s); s.flush(3000); await settle(s);
  const sent = B.log.slice(n0).filter((x) => !(x.method === 'GET') && !(x.method === 'POST' && x.path === '/usage'));
  s.eq('nothing written to the broker (Help opened is only counted, like any sheet)', sent.map((x) => x.method + ' ' + x.path), []);
  s.eq('no /prefs asked or written', B.log.slice(n0).filter((x) => /^\/prefs/.test(x.path)).map((x) => x.method + ' ' + x.path), []);
  s.ok(W.localStorage.getItem('rd_help_seen') != null && W.localStorage.getItem('rd_help_cards') == null, 'what it keeps is this browser’s: notes read, the cards back on');
  s.clean('help writes nothing');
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

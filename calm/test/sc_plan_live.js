/* Live-build scenarios for the Planning shell (apps/plan/*, LIVE.md): its APP_LIVE_* hooks driving kit/net.js
   against an in-memory broker.
     node test/sc_plan_live.js                            builds the live board into out/live, then runs on it
     node test/sc_plan_live.js out/live/Plan-A.dc.html    a board you built yourself:
                                                            python3 build.py plan --flag=live --out=out/live
   Nothing here touches the network: before any board code runs, fetch (on the global and on the board's
   window) is an in-memory broker speaking today's contract (GET/PUT /state/<id> with etags and If-Match,
   GET /state/<id>/version, GET /roster, GET|PATCH /prefs/<email>) that refuses any other address. Its documents are the shared sample
   (data/sample.js plus every seed, evaluated here), so the views the scenarios click behave as in the sample
   harness. The helpers live in this file (test/dc.js is unchanged): the board boots through
   componentDidMount (NET.boot), settle() lets the broker's promises resolve, and dc.js's fake timers run NET's
   debounce, its load retries and the toasts (with clearTimeout honoured, as a browser does).
*/
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
/* the Python that runs the build: RD_PYTHON (sweep.py and build.py --check set it), else `python` on Windows (python.org
   installs no python3 there) and `python3` elsewhere */
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/* no board given (test/run_all.js runs it this way): build the live board, then run this file on it */
if (require.main === module && !process.argv[2]) {
  try {
    execFileSync(PY, ['build.py', 'plan', '--flag=live', '--out=out/live'], { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    console.log('FAIL live build: ' + String((e.stdout || '') + (e.stderr || '') || e.message).trim().split('\n').slice(-3).join(' | '));
    console.log('0 passed, 1 failed');
    process.exitCode = 1;
    return;   // a CommonJS module may return at the top level
  }
  const r = spawnSync(process.execPath, [__filename, path.join('out', 'live', 'Plan-A.dc.html')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = String((r.stderr || '') + (r.stdout || '')).trim().split('\n');
  lines.forEach((l) => console.log(l));
  if (r.status !== 0 || !/ 0 failed$/.test(lines[lines.length - 1] || '')) process.exitCode = 1;
  return;
}

/* never the network: every fetch goes to a step's in-memory broker, and before that to nothing at all */
global.fetch = () => Promise.reject(new TypeError('refused: this test never uses the network'));
const { Sim, load, done, textOf, jsWhere } = require('./dc');
const FILE = process.argv[2];
const T0 = Date.UTC(2026, 9, 13, 16, 0, 0);          // the driver's clock at every new board
const TOKEN = 'tok-live-7f3a9c';
const PAGE = 'https://celadynestaller.github.io/CeladyneHQ/planning_app.html';
const EDITORS = 'Corey Staller and Dana Whitcomb';
const clone = (x) => JSON.parse(JSON.stringify(x));
/* the kit's console warnings are kept for the scenarios to check, so the last line stays the result */
const WARN = [];
console.warn = function () { WARN.push(Array.prototype.join.call(arguments, ' ')); };

/* ------------------------------------------------------------ the sample, as broker documents */
const ENGINE = fs.existsSync(path.join(__dirname, 'engine_path.js')) ? require('./engine_path') : path.join(ROOT, 'engine', 'rdcore.js');
const SEED = (function () {
  const RD = require(ENGINE);
  const seeds = execFileSync(PY, ['-B', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import build; print("\\n".join(build.all_seed_files()))', ROOT]).toString().trim().split('\n').filter(Boolean);
  const srcs = [fs.readFileSync(path.join(ROOT, 'data', 'sample.js'), 'utf8')];
  const names = [];
  seeds.forEach((rel) => {
    const s = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    srcs.push(s);
    let m;
    const re = /^function\s+(seed_\w+)\s*\(/gm;
    while ((m = re.exec(s))) names.push(m[1]);
  });
  const S = new Function('RD', srcs.join('\n') + '\nvar S = calmSample();\n' + names.map((n) => n + '(S);').join('\n') + '\nreturn S;')(RD);
  return clone({ portfolio: S.portfolio, docs: S.docs || {}, spec: S.spec || {}, orders: S.orders || null, roster: (S.roster && S.roster.users) || [] });
})();

/* ------------------------------------------------------------ the browser pieces the live kit uses */
let CURRENT = null, BOARD = null;
const NET = () => BOARD.ns.NET;
/* the board a step runs (the patched copy for the kit proposal). dc.js installs fresh globals when it first
   loads a board; its clearTimeout is a no-op, so cancelling is layered on its timers here, as a browser does */
function use(file) {
  if (file === CURRENT) return;
  BOARD = load(file);
  CURRENT = file;
  const dcSetTimeout = global.setTimeout;
  if (dcSetTimeout.layered) return;
  let tid = 0;
  const cancelled = new Set();
  global.setTimeout = (fn, ms) => { const id = ++tid; dcSetTimeout(() => { if (cancelled.has(id)) { cancelled.delete(id); return; } fn(); }, ms); return id; };
  global.setTimeout.layered = true;
  global.clearTimeout = (id) => { if (id) cancelled.add(id); };
}
use(FILE);
const INTERVALS = [];
global.setInterval = (fn, ms) => { INTERVALS.push({ fn: fn, ms: ms }); return INTERVALS.length; };   // the 25 s poll: run by hand (NET.poll)
global.clearInterval = () => {};
let ENV = null;
function env(o) {
  o = o || {};
  const w = global.window;
  w.fetch = global.fetch;
  const local = Object.assign({}, o.local || {});
  const sess = Object.assign({}, o.session || {});
  const store = (m) => ({ getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } });
  w.localStorage = store(local);
  w.sessionStorage = store(sess);
  const assigned = [], copied = [];
  let reloads = 0;
  w.location = {
    href: PAGE + (o.search || ''), search: o.search || '',
    assign(u) { assigned.push(String(u)); }, reload() { reloads++; }
  };
  w.history = { state: null, replaceState(st, t, url) { const u = new URL(url, w.location.href); w.location.href = u.href; w.location.search = u.search; } };
  w.addEventListener = () => {};
  w.removeEventListener = () => {};
  w.self = w;
  w.top = o.embed ? { frame: 'confluence' } : w;          // inEmbed(): window.self !== window.top
  w.navigator = { clipboard: { writeText: (t) => { copied.push(String(t)); return { then(ok) { if (ok) ok(); return this; } }; } } };
  global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  ENV = { local: local, sess: sess, assigned: assigned, copied: copied, reloads: () => reloads };
  return ENV;
}
function hub(email, orgRole) {
  return JSON.stringify({ email: email, role: 'user', issuedAt: T0 - 60000, expiresAt: T0 + 8 * 3600000, orgRole: orgRole });
}

/* ------------------------------------------------------------ the in-memory broker */
const ALL = [];                          // every request any broker saw, for the suite-wide write check
const FOREIGN = [];                      // any request for another address (refused)
function broker(o) {
  o = o || {};
  const B = { docs: {}, log: [], token: o.token || TOKEN, roster: clone(o.roster || SEED.roster), down: false, fail: null, beforePut: null, prefs: clone(o.prefs || {}) };
  let n = 0;
  B.save = (id, doc) => { const cur = B.docs[id]; B.docs[id] = { doc: clone(doc), version: (cur ? cur.version : 0) + 1, etag: 'e' + (++n) + '-' + id }; return B.docs[id]; };
  if (!o.empty) {
    B.save('portfolio', SEED.portfolio);
    Object.keys(SEED.docs).forEach((id) => { if ((o.skip || []).indexOf(id) < 0) B.save(id, SEED.docs[id]); });
    Object.keys(SEED.spec).forEach((id) => { if ((o.skip || []).indexOf(id) < 0) B.save(id, SEED.spec[id]); });
    B.save('gantt-view', { overrides: {} });          // today's pass-through document: Calm never reads or writes it
    if (SEED.orders && (o.skip || []).indexOf('orders') < 0) B.save('orders', SEED.orders);   // written only by a product's switch to Varies by model (December 7)
    B.save('SPEC-DIV-BD', { keyResults: [], stageGates: [], kpis: [], kpiUpdates: [], modelSpec: {} });   // a business division has no spec to read
  }
  B.gets = () => B.log.filter((r) => r.method === 'GET').map((r) => r.path);
  B.puts = () => B.log.filter((r) => r.method === 'PUT');
  return B;
}
async function serve(B, url, opts) {
  const base = NET().BROKER;
  if (String(url).indexOf(base + '/') !== 0) { FOREIGN.push(String(url)); throw new TypeError('refused: not the broker'); }
  const p = String(url).slice(base.length);
  if (p === '/who') return { status: 404, ok: false, json: async () => ({ detail: 'Not Found' }) };   // a broker from before December 22: the one that knows who is saving is test/sc_who_live.js’s
  const method = (opts && opts.method) || 'GET';
  const h = (opts && opts.headers) || {};
  const r = { method: method, path: p, ifMatch: h['If-Match'] == null ? null : String(h['If-Match']), auth: h.Authorization || '' };
  if (opts && opts.body) { const body = JSON.parse(opts.body); r.client = body.client; r.doc = body.doc; r.body = body; }
  B.log.push(r); ALL.push(r);
  const res = (status, data) => { r.status = status; return { status: status, ok: status >= 200 && status < 300, json: async () => clone(data), blob: async () => ({ file: data }) }; };
  if (h['X-Hub-Session'] != null) r.hub = h['X-Hub-Session'];
  if (B.hold) { const h = B.hold(r); if (h) await h; }     // a slow answer: the step releases it
  if (B.down) { r.status = 'offline'; throw new TypeError('Failed to fetch'); }
  if (r.auth !== 'Bearer ' + B.token) return res(401, { error: 'bad token' });
  const forced = B.fail ? B.fail(r) : 0;
  if (forced) return res(forced, { error: 'forced' });
  let m;
  if (p === '/roster' && method === 'GET') return res(200, { users: B.roster });
  /* per-person view settings (the broker's /prefs, December 7: the Gantt grid's years): a PATCH merges by area and
     key, and null removes a key, as the broker does */
  if ((m = /^\/prefs\/([^/]+)$/.exec(p))) {
    const who = decodeURIComponent(m[1]).toLowerCase();
    if (method === 'GET') return res(200, { email: who, prefs: B.prefs[who] || {}, version: B.pv || 0 });
    if (method === 'PATCH') {
      const cur = clone(B.prefs[who] || {});
      Object.keys(r.body || {}).forEach((a) => {
        const bucket = Object.assign({}, cur[a] || {});
        Object.keys(r.body[a] || {}).forEach((k) => { if (r.body[a][k] == null) delete bucket[k]; else bucket[k] = r.body[a][k]; });
        if (Object.keys(bucket).length) cur[a] = bucket; else delete cur[a];
      });
      if (Object.keys(cur).length) B.prefs[who] = cur; else delete B.prefs[who];
      B.pv = (B.pv || 0) + 1;
      return res(200, { email: who, prefs: cur, version: B.pv });
    }
  }
  if ((m = /^\/state\/([^/]+)\/version$/.exec(p)) && method === 'GET') {
    const d = B.docs[decodeURIComponent(m[1])];
    return d ? res(200, { version: d.version, etag: d.etag }) : res(404, { error: 'no document' });
  }
  if ((m = /^\/state\/([^/]+)$/.exec(p))) {
    const id = decodeURIComponent(m[1]);
    if (method === 'GET') { const d = B.docs[id]; return d ? res(200, { doc: d.doc, etag: d.etag, version: d.version }) : res(404, { error: 'no document' }); }
    if (method === 'PUT') {
      if (B.beforePut) { const f = B.beforePut; B.beforePut = null; f(r); }    // another editor saves first, once
      const cur = B.docs[id];
      if (r.ifMatch !== (cur ? cur.etag : '0')) return res(412, { error: 'precondition failed' });
      const saved = B.save(id, r.doc);
      return res(200, { etag: saved.etag, version: saved.version });
    }
  }
  if (/^\/backups/.test(p) && B.backups) { const a = B.backups(r); return res(a[0], a[1]); }     // the nightly backups (December 22): the backups' steps answer them
  return res(404, { error: 'unknown' });
}

/* ------------------------------------------------------------ driving a board */
const tick = () => new Promise((r) => setImmediate(r));
/* let the kit's promises run; ms advances the driver's clock first (700 ms debounce, 2.5 s cap) */
async function settle(s, ms) {
  for (let i = 0; i < 25; i++) { await tick(); s.flush(i === 0 && ms ? ms : 0); }
  return s.render();
}
/* a board as the page starts (before componentDidMount): o = { broker, token, hub, search, embed, session, file, local } */
function open(o) {
  o = o || {};
  use(o.file || FILE);
  const local = Object.assign({}, o.local || {});   // o.local: this browser's storage from an earlier visit
  if (o.token !== null) local.rd_broker_token = o.token || TOKEN;
  if (o.hub) local.hub_session_v1 = o.hub;
  const B = o.broker || null;
  global.fetch = (url, opts) => (B ? serve(B, url, opts) : Promise.reject(new TypeError('Failed to fetch')));
  env({ local: local, session: o.session, search: o.search, embed: o.embed });   // the board's window gets the same fetch
  const s = new Sim(o.file || FILE);
  s.B = B;
  s.env = ENV;
  return s;
}
async function boot(o) {
  const s = open(o);
  s.c.componentDidMount();
  await settle(s);
  return s;
}
const toasts = (s) => (s.c.state.toasts || []).map((t) => t.text);
const RD_ = (s) => s.ns.RD;
const hasToast = (s, t) => toasts(s).some((x) => x.indexOf(t) >= 0);
const go = (s, tab) => s.click(tab, { tag: 'button', within: 'Views' });
const obj = (P, id) => (P.objectives || []).find((o) => o.id === id);
const qNow = (s) => s.ns.F.qOfDay(s.c.D.today);
const pending = [];
const R = new Sim(FILE);                 // a reporter for steps that fail before they have a board
function step(label, fn) {
  pending.push(async () => {
    try { await fn(); } catch (e) { R.ok(false, 'step "' + label + '": ' + jsWhere(BOARD.parsed, String(e && e.stack || e)).split('\n').slice(0, 6).join('\n     ')); }
  });
}
/* a random walk over everything clickable, Settings aside (its token and load buttons have their own steps);
   saving: let the kit's saves run now and then. Returns '' or the handler that threw. */
async function walk(s, steps, seed, saving) {
  let x = seed;
  const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const VALUES = ['', '1', '2026-11-05', 'abc', '75', 'Renamed', '2027Q1', '3'];
  for (let i = 0; i < steps; i++) {
    if (s.c.sheet() && s.c.sheet().kind === 'shell.settings') { s.c.closeAllSheets(); s.render(); }
    const hs = [];
    s.els.forEach((el) => Object.keys(el.on).forEach((nm) => { if (el.attrs['aria-label'] !== 'Settings') hs.push({ el: el, n: nm }); }));
    if (!hs.length) break;
    const h = hs[Math.floor(rand() * hs.length)];
    let value = VALUES[Math.floor(rand() * VALUES.length)];
    if (h.el.tag === 'select') {
      const opts = s.els.filter((e) => e.tag === 'option' && (e.parent === h.el || (e.parent && e.parent.parent === h.el)));
      if (opts.length) value = String(opts[Math.floor(rand() * opts.length)].attrs.value);
    }
    try {
      h.el.on[h.n](s.ev(h.el, { key: rand() < 0.3 ? 'Enter' : 'a', target: { value: value, checked: rand() < 0.5, dataset: {} }, clientX: Math.floor(rand() * 900) }));
      if (saving && rand() < 0.15) await settle(s, 3000); else s.render();
    } catch (e) { return h.n + ' "' + (textOf(h.el) || h.el.attrs['aria-label'] || h.el.tag).slice(0, 40) + '": ' + e.message; }
  }
  return '';
}
/* edit an objective's statement through the UI, as a person would */
function editObjective(s, from, to) {
  go(s, 'Structure');
  s.click('More actions for ' + from);
  s.click('Edit');
  s.type('Statement', to, { within: 'Editor' });
  s.click('Save objective', { within: 'Editor' });
}
const DOCS = ['EXEC-DIV-FC', 'SPEC-DIV-FC', 'EXEC-DIV-EL', 'SPEC-DIV-EL', 'BIZ-DIV-BD', 'BIZ-DIV-PT', 'orders'];

/* ===================================================================== loading */
step('the page starts empty, says it is loading, and asks the broker for nothing yet', async () => {
  const B = broker();
  const s = open({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.eq('nothing requested before the page mounts', B.log.length, 0);
  s.eq('loading phase', s.c.state.pl_load.phase, 'loading');
  s.expect('Loading the plan from the broker…');
  s.ok(!s.vals.sh.ready, 'the views wait for the first load');
  s.ok(!s.has('Add unit') && !s.has('Company'), 'no plan content while loading');
  s.eq('save indicator', s.vals.sh.save.text, 'Loading…');
  s.ok(!s.vals.sh.save.showBtn, 'no Save button before anything is loaded');
  s.eq('nothing loaded, so the view is read-only', s.c.ctx.ro, true);
  s.ok(!s.vals.sh.roOn, 'but the top bar shows no Read-only marker for that');
  s.clean('loading');
});

step('every division\'s documents load, and nothing is written on load', async () => {
  const B = broker({ skip: ['BIZ-DIV-PT'] });          // one document the broker doesn't have yet (404)
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const gets = B.gets();
  s.eq('roster, then the portfolio', gets.slice(0, 2), ['/roster', '/state/portfolio']);
  s.eq('then each division\'s execution document and each R&D division\'s spec', gets.slice(2).filter((g) => /^\/state\//.test(g)).sort(), DOCS.map((id) => '/state/' + id).sort());
  s.eq('beside them the person\'s own view settings (with the plan since December 27), the scores of the nights before (December 23) and, once they are in, how the backups stand (for the CTO and the CEO)', gets.filter((g) => !/^\/state\/|^\/roster$/.test(g)), ['/prefs/corey%40celadyne.com', '/scores', '/backups']);
  s.eq('the backups last: nothing waits for them', gets[gets.length - 1], '/backups');
  s.ok(gets.indexOf('/state/gantt-view') < 0, 'gantt-view is never read');
  s.ok(gets.indexOf('/state/SPEC-DIV-BD') < 0 && gets.indexOf('/state/SPEC-DIV-PT') < 0, 'business divisions have no spec to read');
  s.eq('the stored token on every call', B.log.every((r) => r.auth === 'Bearer ' + TOKEN), true);
  s.eq('execution documents in C.D.docs', Object.keys(s.c.D.docs).sort(), ['BIZ-DIV-BD', 'BIZ-DIV-PT', 'EXEC-DIV-EL', 'EXEC-DIV-FC']);
  s.eq('spec documents in C.D.spec', Object.keys(s.c.D.spec).sort(), ['SPEC-DIV-EL', 'SPEC-DIV-FC']);
  s.eq('a missing document is a blank one', [s.c.D.docs['BIZ-DIV-PT'].keyResults, s.c.D.docs['BIZ-DIV-PT'].stageGates], [[], []]);
  s.eq('the portfolio as the broker has it', s.c.D.portfolio.objectives.length, SEED.portfolio.objectives.length);
  s.eq('NET registry', NET().info(s.c).docs.sort(), ['portfolio'].concat(DOCS).sort());
  s.eq('loaded', [s.c.state.pl_load.phase, s.c.state.pl_load.loaded, s.vals.sh.ready], ['ok', true, true]);
  s.eq('no banner', s.vals.sh.load, null);
  s.expect('Saved just now');
  s.expect('Company').expect('Fuel Cell').expect('Electrolyzer').expect('Business Development');
  s.ok(!hasToast(s, 'Loaded portfolio'), 'the page\'s own first load is quiet (the person did not ask for it)');
  await settle(s, 3000);
  s.eq('nothing written on load', B.puts().length, 0);
  s.eq('one poll timer', INTERVALS.length > 0 && INTERVALS[INTERVALS.length - 1].ms, 25000);
  s.clean('loaded');
  /* the scores are the engine's, on the loaded documents */
  const RD = s.ns.RD;
  const m = {};
  Object.keys(s.c.D.docs).forEach((k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; });
  s.eq('company score', s.vals.pov.company.score, s.ns.F.score(RD.rollupCompany(s.c.D.portfolio, RD.withPortfolio(s.c.D.portfolio, m))));
  for (const tab of ['Structure', 'Gantt', 'Milestones', 'Overview']) { go(s, tab); s.clean('tab ' + tab); }
});

/* ===================================================================== who may write */
step('the CTO (Hub sign-in) edits an objective: only the portfolio is PUT, by client calm-2', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.eq('signed in from the Hub', [s.c.viewer().email, s.c.viewer().role, s.c.canEditPlan()], ['corey@celadyne.com', 'CTO', true]);
  s.eq('no View only banner', s.vals.sh.lock, null);
  const etag0 = B.docs.portfolio.etag;
  editObjective(s, 'Run full roll-to-roll membrane production', 'Run full roll-to-roll membrane production at 2 m/min');
  s.eq('changed here at once', obj(s.c.D.portfolio, 'OBJ-FC-2026Q4-01').statement, 'Run full roll-to-roll membrane production at 2 m/min');
  s.expect('Saving…');
  s.eq('not before the 700 ms debounce', B.puts().length, 0);
  await settle(s, 800);
  const puts = B.puts();
  s.eq('one PUT', puts.length, 1);
  s.eq('of the portfolio', puts.map((r) => r.path), ['/state/portfolio']);
  s.eq('client calm-2, If-Match the loaded etag', [puts[0].client, puts[0].ifMatch, puts[0].status], ['calm-2', etag0, 200]);
  s.eq('the whole document, with the change', obj(puts[0].doc, 'OBJ-FC-2026Q4-01').statement, 'Run full roll-to-roll membrane production at 2 m/min');
  s.eq('the broker has it', obj(B.docs.portfolio.doc, 'OBJ-FC-2026Q4-01').statement, 'Run full roll-to-roll membrane production at 2 m/min');
  s.expect('Saved just now');
  /* a second change goes out with the etag the first save got back */
  const etag1 = B.docs.portfolio.etag;
  editObjective(s, 'Lock Tera 25-30-R5 components', 'Lock every Tera 25-30-R5 component');
  await settle(s, 800);
  s.eq('second PUT, If-Match the first save\'s etag', [B.puts().length, B.puts()[1].ifMatch, B.puts()[1].status], [2, etag1, 200]);
  s.ok(etag1 !== etag0, 'the etag moved on');
  /* the Save button flushes; nothing else is written */
  s.click('Save');
  await settle(s);
  s.ok(hasToast(s, 'Saved.'), 'Save says Saved.');
  s.eq('still only portfolio PUTs', B.puts().every((r) => r.path === '/state/portfolio' && r.client === 'calm-2'), true);
  s.clean('after edits');
});

step('the CTO adds a milestone from a product\'s group on Milestones: one portfolio PUT, under the product\'s own initiative', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Milestones');
  s.click('Add a milestone to Tera stack');
  s.eq('the editor, with the initiative tied to Tera stack itself', [s.c.sheet().kind, s.c.sheet().data.type, s.c.draft().initiativeId], ['ped.edit', 'milestone', 'INIT-EL-02']);
  s.type('Name', 'Stack cost-down review', { within: 'Editor' });
  s.click('Add milestone', { within: 'Editor' });
  await settle(s, 800);
  const puts = B.puts();
  s.eq('one PUT, of the portfolio', puts.map((r) => r.path + ' ' + r.status), ['/state/portfolio 200']);
  const m = (puts[0].doc.milestones || []).find((x) => x.name === 'Stack cost-down review');
  s.eq('with the milestone, under Stack cost-down', m && m.initiativeId, 'INIT-EL-02');
  s.ok(s.vals.pms.rows.some((r) => r.isMs && r.name === 'Stack cost-down review'), 'and on the Milestones page');
  s.clean('add milestone');
});

step('a lead (Hub sign-in) sees the plan view only and nothing is ever written', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('toru@celadyne.com', 'lead') });
  s.eq('a lead', [s.c.viewer().email, s.c.viewer().role, s.c.canEditPlan()], ['toru@celadyne.com', 'Lead', false]);
  s.expect('You can see the whole plan. Changes are made by the CTO and CEO: ' + EDITORS + '.');
  s.eq('top-bar marker', [s.vals.sh.roOn, s.vals.sh.roLabel], [true, 'View only']);
  s.ok(!s.vals.sh.save.showBtn, 'no Save button');
  go(s, 'Structure');
  s.ok(!s.has('Add unit') && !s.has('Add division'), 'no add buttons');
  go(s, 'Milestones');
  s.ok(!s.has('Add milestone', { tag: 'button' }) && s.vals.pms.rows.some((r) => r.isGroup) && !s.vals.pms.rows.some((r) => r.canAdd), 'no Add milestone, at the top or on a group (December 2)');
  go(s, 'Structure');
  const before = JSON.stringify(s.c.D.portfolio);
  s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-EL-2026Q4-01'); s.render();
  s.eq('the editor is refused', s.c.sheet(), null);
  s.ok(hasToast(s, 'Planning changes are made by the CTO and CEO (' + EDITORS + ').'), 'with the reason');
  s.eq('C.mutate refuses', s.c.mutate((D) => { D.portfolio.objectives[0].statement = 'hacked'; }), false);
  const threw = await walk(s, 600, 17, false);
  await settle(s, 3000);
  s.eq('no handler failed', threw, '');
  s.eq('the portfolio is untouched', JSON.stringify(s.c.D.portfolio), before);
  s.eq('nothing was PUT', B.puts().length, 0);
  s.clean('lead');
});

step('a random walk as the CTO: every write is a portfolio PUT and the broker ends with the page\'s plan', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const threw = await walk(s, 900, 29, true);
  await settle(s, 3000);
  await settle(s, 3000);
  s.eq('no handler failed', threw, '');
  s.ok(B.puts().length > 0, 'the walk changed the plan (' + B.puts().length + ' saves)');
  s.eq('every write a portfolio PUT by calm-2, none refused', B.puts().filter((r) => !(r.path === '/state/portfolio' && r.client === 'calm-2' && r.status === 200)).length, 0);
  s.eq('nothing left unsaved', NET().info(s.c).pending, 0);
  s.eq('the broker has exactly the page\'s plan', JSON.stringify(B.docs.portfolio.doc), JSON.stringify(s.c.D.portfolio));
  s.eq('execution and spec documents untouched on the broker', DOCS.filter((id) => B.docs[id]).every((id) => B.docs[id].version === 1), true);
  s.clean('after the walk');
});

step('an engineer (ic) cannot change the plan either', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('priya@celadyne.com', 'ic') });
  s.eq('an engineer, view only', [s.c.viewer().role, s.c.canEditPlan(), s.c.ctx.ro], ['Engineer', false, true]);
  s.eq('C.mutate refuses', s.c.mutate((D) => { D.portfolio.units[0].name = 'x'; }), false);
  await settle(s, 3000);
  s.eq('nothing was PUT', B.puts().length, 0);
});

step('the broker\'s roster decides the role, not the Hub session', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('ken@celadyne.com', 'cto') });   // the roster says Ken is an engineer
  s.eq('roster role wins', [s.c.viewer().role, s.c.canEditPlan()], ['Engineer', false]);
  s.expect('You can see the whole plan.');
});

/* ===================================================================== the page's parameters */
step('?tab=gantt&division=DIV-FC&quarter=active applies from the first frame and after the load', async () => {
  const B = broker();
  const s = open({ broker: B, hub: hub('corey@celadyne.com', 'cto'), search: '?tab=gantt&division=DIV-FC&quarter=active' });
  const q = qNow(s);
  s.eq('before the load', [s.c.state.tab, s.c.state.f.div, s.c.state.f.q], ['gantt', 'DIV-FC', q]);
  s.c.componentDidMount();
  await settle(s);
  s.eq('after the load', [s.c.state.tab, s.c.state.f.div, s.c.state.f.q, s.c.state.f.prod, s.c.state.ro, s.c.state.present], ['gantt', 'DIV-FC', q, '', false, false]);
  s.ok(/^\d{4}Q[1-4]$/.test(q), 'active = the current calendar quarter (' + q + ')');
  s.ok(s.vals.sh.pageCls.indexOf('wide') >= 0, 'the Gantt view');
  s.expect('Division: Fuel Cell');
  s.expect('Quarter: ' + s.ns.F.q(q));
  s.eq('the hand-off store is untouched', s.env.sess['celadyne-calm-open'], undefined);
  s.clean('gantt link');
});

step('parameter names in any case; ganttActive and ganttQuarter; tab=portfolio is Structure', async () => {
  const s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto'), search: '?TAB=Portfolio&Division=DIV-EL&Unit=UNIT-TECHNI&product=PRD-EL-1&quarter=2026Q4&GanttActive=1&ganttquarter=true' });
  s.eq('applied', [s.c.state.tab, s.c.state.f.div, s.c.state.f.unit, s.c.state.f.prod, s.c.state.f.q, s.c.state.pg_active, s.c.state.pg_timeframe], ['structure', 'DIV-EL', 'UNIT-TECHNI', 'PRD-EL-1', '2026Q4', true, true]);
  s.eq('still editable', [s.c.state.ro, s.c.ctx.ro], [false, false]);
});

step('?present: read-only from the first frame, chrome hidden, and Exit present mode lifts it', async () => {
  const B = broker();
  const s = open({ broker: B, hub: hub('corey@celadyne.com', 'cto'), search: '?present=1&tab=milestones' });
  s.eq('present and read-only before the load', [s.c.state.present, s.c.state.ro, s.c.state.tab], [true, true, 'milestones']);
  s.ok(!s.has('Views'), 'no sidebar, even while loading');
  s.c.componentDidMount();
  await settle(s);
  s.eq('after the load', [s.c.state.present, s.c.state.ro, s.c.ctx.ro], [true, true, true]);
  s.expect('Present mode, read-only');
  s.ok(!s.has('Settings', { tag: 'button' }), 'no top bar');
  s.ok(!s.vals.pms.canAdd && s.vals.pms.rows.some((r) => r.isGroup) && !s.vals.pms.rows.some((r) => r.canAdd), 'no Add milestone on Milestones (December 2)');
  s.click('Exit present mode');
  s.eq('present off lifts the read-only it implied', [s.c.state.present, s.c.state.ro], [false, false]);
  await settle(s, 3000);
  s.eq('nothing written', B.puts().length, 0);
});

step('?readonly (any value, as today and as the kit reads it) turns editing off for the CTO too', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), search: '?readonly=0' });
  s.eq('read-only', [s.c.state.ro, s.c.ctx.ro, s.vals.sh.roLabel], [true, true, 'Read-only']);
  s.eq('C.mutate refuses', s.c.mutate((D) => { D.portfolio.units[0].name = 'x'; }), false);
  s.ok(hasToast(s, 'Read-only view — editing is disabled.'), 'with the read-only message');
  await settle(s, 3000);
  s.eq('nothing written', B.puts().length, 0);
});

step('?tab=settings opens Settings over the Overview once loaded', async () => {
  const s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto'), search: '?tab=settings' });
  s.eq('Overview with Settings open', [s.c.state.tab, s.c.sheet() && s.c.sheet().kind], ['overview', 'shell.settings']);
});

/* ===================================================================== hand-off from another app */
step('a hand-off waits for the documents, then opens the objective\'s lineage', async () => {
  const B = broker();
  const handoff = JSON.stringify({ app: 'plan', tab: 'structure', objective: 'OBJ-EL-2026Q4-01' });
  const s = open({ broker: B, hub: hub('corey@celadyne.com', 'cto'), session: { 'celadyne-calm-open': handoff } });
  s.eq('not read while nothing is loaded', [s.env.sess['celadyne-calm-open'], s.c.state.tab, (s.c.state.sheets || []).length], [handoff, 'overview', 0]);
  s.c.componentDidMount();
  await settle(s);
  s.eq('read once loaded', s.env.sess['celadyne-calm-open'], undefined);
  s.eq('tab and lineage', [s.c.state.tab, s.c.sheet() && s.c.sheet().kind, s.c.state.focus], ['structure', 'ped.lineage', { type: 'objective', id: 'OBJ-EL-2026Q4-01' }]);
  s.expect('Qualify the 10-cell short stack for durability testing');
  s.clean('hand-off');
  /* a reload keeps the view, and does not take a later hand-off */
  s.c.closeAllSheets(); go(s, 'Milestones');
  s.env.sess['celadyne-calm-open'] = JSON.stringify({ app: 'plan', objective: 'OBJ-FC-2026Q4-01' });
  await NET().reload(s.c); await settle(s);
  s.eq('reload keeps the view', [s.c.state.tab, (s.c.state.sheets || []).length], ['milestones', 0]);
  s.ok(!!s.env.sess['celadyne-calm-open'], 'a reload leaves a hand-off for the next page load');
});

step('parameters win over a hand-off (which is still used up)', async () => {
  const s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto'), search: '?tab=gantt', session: { 'celadyne-calm-open': JSON.stringify({ app: 'plan', objective: 'OBJ-EL-2026Q4-01' }) } });
  s.eq('the link\'s view, no lineage', [s.c.state.tab, (s.c.state.sheets || []).length], ['gantt', 0]);
  s.eq('hand-off used up', s.env.sess['celadyne-calm-open'], undefined);
});

/* ===================================================================== conflicts and other editors */
/* the messages that stay: [title, [where, text, button], …, foot] */
const notes = (s) => (s.vals.ui.notices || []).map((n) => [n.title].concat(n.lines.map((l) => [l.where, l.text, l.label])).concat(n.hasFoot ? [n.foot] : []));
const CUT = 'OBJ-EL-2027Q1-01';
step('412: another editor changed a different objective; the merge keeps both and saves', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const etag0 = B.docs.portfolio.etag;
  B.beforePut = () => {                     // Dana saves first, on another objective
    const theirs = clone(B.docs.portfolio.doc);
    obj(theirs, 'OBJ-EL-2026Q4-02').statement = 'Lock Tera components (Dana)';
    B.save('portfolio', theirs);
  };
  editObjective(s, 'Run full roll-to-roll membrane production', 'Run roll-to-roll production at 2 m/min');
  await settle(s, 800);
  const puts = B.puts();
  s.eq('a refused PUT, then the merged one', puts.map((r) => [r.path, r.status]), [['/state/portfolio', 412], ['/state/portfolio', 200]]);
  s.eq('first If-Match was the loaded etag', puts[0].ifMatch, etag0);
  s.ok(puts[1].ifMatch !== etag0, 'the merged PUT matches their etag');
  const last = puts[1].doc;
  s.eq('both changes in the final PUT', [obj(last, 'OBJ-FC-2026Q4-01').statement, obj(last, 'OBJ-EL-2026Q4-02').statement], ['Run roll-to-roll production at 2 m/min', 'Lock Tera components (Dana)']);
  s.eq('and on the page', [obj(s.c.D.portfolio, 'OBJ-FC-2026Q4-01').statement, obj(s.c.D.portfolio, 'OBJ-EL-2026Q4-02').statement], ['Run roll-to-roll production at 2 m/min', 'Lock Tera components (Dana)']);
  s.eq('nothing to say: nothing was lost or replaced (December 21)', [notes(s), hasToast(s, 'Saved, merged with a change another editor saved first.')], [[], false]);
  s.eq('client calm-2 on both', puts.map((r) => r.client), ['calm-2', 'calm-2']);
  s.expect('Saved just now');
  s.clean('merged');
});

/* product types by model (December 7): switching a product to Varies by model stores its order lines' type, so
   Planning writes the Orders document that once; another editor's change to an order merges order by order */
step('a product switching to Varies by model: the portfolio and, this once, the Orders document are PUT; a change to another order merges', async () => {
  const B = broker();
  const P0 = clone(B.docs.portfolio.doc);
  P0.products.find((p) => p.id === 'PRD-FC-1').kind = 'membrane';
  P0.models.push({ id: 'MDL-FC-1-2', productId: 'PRD-FC-1', name: 'HP6-12 CCM', order: 2 });
  B.save('portfolio', P0);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const oEtag0 = B.docs.orders.etag, ED = { within: 'Editor' };
  B.beforePut = () => {                     // Sam saves first, on a stack order
    const theirs = clone(B.docs.orders.doc);
    theirs.orders['ord-1042'].customerPo = 'SH-77 (Sam)';
    B.save('orders', theirs);
  };
  go(s, 'Structure');
  s.click('More actions for HP membrane');
  s.click('Edit');
  s.type('Product type', 'bymodel', ED);
  s.expect('2 order lines take Membrane from this product today.');
  s.click('Save product', ED);
  await settle(s, 800);
  const byPath = (p) => B.puts().filter((r) => r.path === p).map((r) => r.status);
  s.eq('the portfolio once; the Orders document refused once (Sam saved first), then merged', [byPath('/state/portfolio'), byPath('/state/orders')], [[200], [412, 200]]);
  s.eq('every PUT by calm-2; the first of the orders If-Match the loaded etag', [B.puts().every((r) => r.client === 'calm-2'), B.puts().find((r) => r.path === '/state/orders').ifMatch], [true, oEtag0]);
  const bo = B.docs.orders.doc.orders, bp = B.docs.portfolio.doc;
  s.eq('the broker’s orders: HP membrane’s lines store Membrane, the stacks’ lines nothing, and Sam’s change kept',
    [['ord-1036', 'ord-1041', 'ord-1038', 'ord-1042', 'ord-1043'].map((id) => bo[id].lines.map((l) => l.kind || '-').join(',')), bo['ord-1042'].customerPo],
    [['membrane', 'membrane', '-', '-', '-'], 'SH-77 (Sam)']);
  s.eq('the broker’s portfolio: HP membrane varies by model, its models start as Membrane', [bp.products.find((p) => p.id === 'PRD-FC-1').kind, bp.models.filter((m) => m.productId === 'PRD-FC-1').map((m) => m.kind)], ['bymodel', ['membrane', 'membrane']]);
  s.eq('and on the page', [s.c.D.orders.orders['ord-1042'].customerPo, s.c.D.orders.orders['ord-1036'].lines[0].kind], ['SH-77 (Sam)', 'membrane']);
  const n = B.puts().length;
  editObjective(s, 'Run full roll-to-roll membrane production', 'Run full roll-to-roll membrane production at 2 m/min');
  await settle(s, 800);
  s.eq('the next change: the portfolio alone', B.puts().slice(n).map((r) => r.path), ['/state/portfolio']);
  s.ok(!WARN.some((w) => /was not saved/.test(w)), 'no change was left unsaved');
  s.clean('switch saved live');
});

/* tentative goals (December 4): each change is one portfolio PUT, and records two editors append merge by id */
step('Make tentative, then Commit: one portfolio PUT each, with the records', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Structure');
  s.click('More actions for Roll-to-roll membrane scale-up');
  s.click('Make tentative…');
  s.type('Why it’s no longer committed', 'Capex approval moved to the December board');
  s.click('Make tentative', { tag: 'button' });
  await settle(s, 800);
  let puts = B.puts();
  s.eq('one PUT, of the portfolio', puts.map((r) => r.path + ' ' + r.status), ['/state/portfolio 200']);
  s.eq('with its record', (puts[0].doc.commitState || []).map((r) => [r.id, r.itemId, r.status, r.act, r.by]), [['CMT-INIT-FC-01-1', 'INIT-FC-01', 'tentative', 'made', 'corey@celadyne.com']]);
  go(s, 'Overview');
  s.click('Commit Roll-to-roll membrane scale-up as a real goal');
  s.type('What decided it', 'Board approved the capex');
  s.click('Commit initiative');
  await settle(s, 800);
  puts = B.puts();
  s.eq('a second PUT', puts.map((r) => r.path + ' ' + r.status), ['/state/portfolio 200', '/state/portfolio 200']);
  s.eq('the broker keeps both records, in order', (B.docs.portfolio.doc.commitState || []).map((r) => r.id + ' ' + r.status), ['CMT-INIT-FC-01-1 tentative', 'CMT-INIT-FC-01-2 committed']);
  s.eq('only portfolio PUTs', puts.every((r) => r.path === '/state/portfolio' && r.client === 'calm-2'), true);
  s.clean('tentative, then committed');
});

step('412: another editor made a different goal tentative; both records are kept', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.beforePut = () => {                     // Dana saves first: Stack cost-down rests on a budget approval
    const theirs = clone(B.docs.portfolio.doc);
    theirs.commitState = (theirs.commitState || []).concat([{ id: 'CMT-INIT-EL-02-1', kind: 'initiative', itemId: 'INIT-EL-02', status: 'tentative', act: 'made', day: 2477, by: 'dana@celadyne.com', basis: 'budget', decideBy: null, decides: '', note: 'Waiting on the board' }]);
    B.save('portfolio', theirs);
    B.beforePut = null;
  };
  go(s, 'Structure');
  s.click('More actions for Roll-to-roll membrane scale-up');
  s.click('Make tentative…');
  s.type('Why it’s no longer committed', 'Capex approval moved');
  s.click('Make tentative', { tag: 'button' });
  await settle(s, 800);
  const puts = B.puts();
  s.eq('a refused PUT, then the merged one', puts.map((r) => [r.path, r.status]), [['/state/portfolio', 412], ['/state/portfolio', 200]]);
  s.eq('both records in the final PUT', (puts[1].doc.commitState || []).map((r) => r.id), ['CMT-INIT-EL-02-1', 'CMT-INIT-FC-01-1']);
  s.eq('nothing to say: nothing was lost or replaced (December 21)', [notes(s), hasToast(s, 'Saved, merged with a change another editor saved first.')], [[], false]);
  go(s, 'Overview');
  s.eq('both on the page', s.vals.ptg.ov.rows.map((g) => g.name).sort(), ['Roll-to-roll membrane scale-up', 'Stack cost-down']);
  s.clean('merged records');
});

step('412: they deleted what I changed: it stays deleted, by name, and my other change still saves (D-5)', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.beforePut = () => {
    const theirs = clone(B.docs.portfolio.doc);
    theirs.objectives = theirs.objectives.filter((o) => o.id !== 'OBJ-FC-2026Q4-01');
    B.save('portfolio', theirs);
  };
  editObjective(s, 'Run full roll-to-roll membrane production', 'Changed here');
  editObjective(s, obj(s.c.D.portfolio, CUT).statement, 'Cut stack cost by a fifth');
  await settle(s, 800);
  s.eq('a refused PUT, then what still holds', B.puts().map((r) => r.status), [412, 200]);
  s.eq('gone on the page and the broker', [obj(s.c.D.portfolio, 'OBJ-FC-2026Q4-01'), obj(B.docs.portfolio.doc, 'OBJ-FC-2026Q4-01')], [undefined, undefined]);
  s.eq('the other change is saved', obj(B.docs.portfolio.doc, CUT).statement, 'Cut stack cost by a fifth');
  s.eq('and it says so', notes(s), [['One of your changes wasn’t saved', ['Run full roll-to-roll membrane production', 'Someone deleted this objective while you were changing it. Your new statement, “Changed here”, wasn’t saved.', ''], 'Your other change is saved.']]);
  await settle(s, 3000);
  s.eq('nothing more written', B.puts().length, 2);
  s.clean('deleted under a change');
});

step('412: the same field changed by both: mine wins, their value is one press away (D-1, D-6)', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.beforePut = () => {
    const theirs = clone(B.docs.portfolio.doc);
    obj(theirs, 'OBJ-FC-2026Q4-01').statement = 'Dana’s wording';
    B.save('portfolio', theirs);
  };
  editObjective(s, 'Run full roll-to-roll membrane production', 'Corey’s wording');
  await settle(s, 800);
  s.eq('mine', obj(B.docs.portfolio.doc, 'OBJ-FC-2026Q4-01').statement, 'Corey’s wording');
  s.eq('named', notes(s), [['Your save replaced someone else’s change', ['“Corey’s wording”, statement', 'Yours replaced theirs: “Dana’s wording”.', 'Put theirs back']]]);
  s.click('Put theirs back', { within: 'notice-1' });
  await settle(s, 800);
  s.eq('theirs', [obj(B.docs.portfolio.doc, 'OBJ-FC-2026Q4-01').statement, notes(s)], ['Dana’s wording', []]);
  s.clean('put back');
});

step('412: they locked the plan while I changed its statement: it isn’t saved, and says why', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.beforePut = () => {
    const theirs = clone(B.docs.portfolio.doc);
    theirs.planLockLog = (theirs.planLockLog || []).concat([{ id: 'LK-OBJ-FC-2026Q4-01-1', objectiveId: 'OBJ-FC-2026Q4-01', act: 'locked', day: s.c.D.today, by: 'dana@celadyne.com', reason: 'Freeze' }]);
    B.save('portfolio', theirs);
  };
  editObjective(s, 'Run full roll-to-roll membrane production', 'Changed as it locked');
  await settle(s, 800);
  s.eq('as it was', obj(B.docs.portfolio.doc, 'OBJ-FC-2026Q4-01').statement, 'Run full roll-to-roll membrane production');
  s.eq('and says so', notes(s), [['One of your changes wasn’t saved', ['Run full roll-to-roll membrane production', 'The plan was locked while you were editing. Your new statement, “Changed as it locked”, wasn’t saved.', '']]]);
  s.clean('locked under a change');
});

step('412: two objectives added at once: both are there, each with its own number', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  let theirs = null;
  const add = (x, statement) => { go(x, 'Structure'); x.click('More actions for Stack cost-down'); x.click('Add objective'); x.type('Statement', statement, { within: 'Editor' }); x.click('Add objective', { within: 'Editor' }); };
  add(s, 'Added by Corey');
  const mine = s.c.D.portfolio.objectives.find((o) => o.statement === 'Added by Corey');
  B.beforePut = () => { const p = clone(B.docs.portfolio.doc); theirs = Object.assign(clone(mine), { statement: 'Added by Dana' }); p.objectives.push(theirs); B.save('portfolio', p); };
  await settle(s, 800);
  const got = B.docs.portfolio.doc.objectives.filter((o) => /^Added by/.test(o.statement));
  s.eq('both', got.map((o) => o.statement).sort(), ['Added by Corey', 'Added by Dana']);
  s.eq('theirs keeps the number', [got.find((o) => o.statement === 'Added by Dana').id, new Set(got.map((o) => o.id)).size], [mine.id, 2]);
  s.eq('nothing lost to say', notes(s), []);
});

step('an objective that has ended is read-only here: no edit, no delete, no drag; the broker isn’t asked (D-3)', async () => {
  const B = broker(), el = clone(B.docs['EXEC-DIV-EL'].doc), O = 'OBJ-EL-2026Q4-01';
  el.objectiveState = (el.objectiveState || []).filter((x) => x.objectiveId !== O).concat([{ objectiveId: O, status: 'achieved', endedDay: 2530, note: '', score: 91, raw: 91, krs: {}, scoredDay: 2530 }]);
  B.save('EXEC-DIV-EL', el);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const st = obj(s.c.D.portfolio, O).statement;
  s.eq('Planning scores it from the record', Math.round(s.ns.RD.objectiveScore(O, s.ns.RD.withPortfolio(s.c.D.portfolio, { 'DIV-EL': s.c.D.docs['EXEC-DIV-EL'], 'DIV-FC': s.c.D.docs['EXEC-DIV-FC'] }))), 91);
  go(s, 'Structure');
  s.click('More actions for ' + st);
  s.click('Edit');
  s.eq('no editor', (s.c.state.sheets || []).length, 0);
  s.ok((s.c.state.toasts || []).some((t) => /^This objective ended on .+\. Reopen it in Execution to change it\.$/.test(t.text)), 'and says who can and where');
  await settle(s, 3000);
  s.eq('nothing written', B.puts().length, 0);
  s.clean('ended');
});

step('polling brings another editor\'s change in without writing anything', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const theirs = clone(B.docs.portfolio.doc);
  obj(theirs, 'OBJ-EL-2027Q1-01').statement = 'Cut stack cost 20%';
  B.save('portfolio', theirs);
  await NET().poll(s.c); await settle(s);
  s.eq('their change is here', obj(s.c.D.portfolio, 'OBJ-EL-2027Q1-01').statement, 'Cut stack cost 20%');
  s.ok(hasToast(s, 'Updated from another editor.'), 'Updated from another editor.');
  s.eq('nothing written', B.puts().length, 0);
});

/* ===================================================================== the plan lock (December 8, mods/plk) */
/* Planning writes a division's document for the plan lock alone: the Locked, Re-planned and Objective versions in its
   Plan history. Those requests are the only division-document writes the suite-wide rule below allows. The live
   board's today is the real one, so the objective is locked by a record of its own (from Oct 2, 2026), not by date. */
const LOCKW = new Set();
const lockWrites = (B) => B.log.forEach((r) => LOCKW.add(r));
const EL1 = 'OBJ-EL-2026Q4-01';
const pvOf = (doc, objId) => ((doc && doc.planVersions) || []).filter((v) => v.objectiveId === objId).sort((a, b) => a.v - b.v);
const isoDay = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
function lockedBroker() {
  const B = broker();
  const P0 = clone(B.docs.portfolio.doc);
  P0.planLockLog = [{ id: 'LK-' + EL1 + '-1', objectiveId: EL1, act: 'locked', day: obj(P0, EL1).plannedStart + 1, by: 'corey@celadyne.com', reason: 'Freeze for the customer review' }];
  B.save('portfolio', P0);
  return B;
}
/* Edit objective on the locked objective: its planned end a week later, with a reason */
function editEnd(s, why) {
  const o = obj(s.c.D.portfolio, EL1), end0 = o.plannedEnd;
  go(s, 'Structure');
  s.click('More actions for ' + o.statement);
  s.click('Edit');
  s.type('Planned end', isoDay(o.plannedEnd + 7), { within: 'Editor' });
  s.type('Why it changes', why, { within: 'Editor' });
  s.click('Save objective', { within: 'Editor' });
  return end0;
}
step('the plan lock: turning it on in Settings writes the portfolio, nothing else', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.click('Settings');
  s.check('Lock every objective’s plan on its quarter’s lock date', true);
  s.c.closeAllSheets(); s.render();
  await settle(s, 800);
  s.eq('one portfolio PUT', B.puts().map((r) => [r.path, r.status, r.client]), [['/state/portfolio', 200, 'calm-2']]);
  s.eq('the broker has it, from today', [B.docs.portfolio.doc.planLock.on, B.docs.portfolio.doc.planLock.days, B.docs.portfolio.doc.planLock.since], [true, 14, s.c.D.today]);
  await settle(s, 3000);
  s.eq('a lock by date writes no version on the spot', B.puts().length, 1);
  lockWrites(B);
  s.clean('on');
});

step('the plan lock: Edit objective on a locked objective PUTs the portfolio and its division’s Locked and Objective versions', async () => {
  const B = lockedBroker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const end0 = editEnd(s, 'The endurance hold runs a week longer');
  s.ok(hasToast(s, 'Objective saved. Recorded as v4 in Plan history.'), 'saved, and says which version');
  await settle(s, 800);
  s.eq('the portfolio and Electrolyzer’s document, by calm-2', B.puts().map((r) => [r.path, r.status, r.client]).sort(), [['/state/EXEC-DIV-EL', 200, 'calm-2'], ['/state/portfolio', 200, 'calm-2']]);
  s.eq('the new end on the broker', obj(B.docs.portfolio.doc, EL1).plannedEnd, end0 + 7);
  const vs = pvOf(B.docs['EXEC-DIV-EL'].doc, EL1);
  s.eq('v3 Locked (its record), v4 Objective', vs.slice(2).map((v) => [v.v, v.kind, v.reason, v.committedBy]), [[3, 'lock', 'Freeze for the customer review', 'corey@celadyne.com'], [4, 'objective', 'The endurance hold runs a week longer', 'corey@celadyne.com']]);
  s.eq('v4 holds the new end', vs[3].snapshot.obj.plannedEnd, end0 + 7);
  const bare = (d) => { const x = clone(d); s.ns.REPAIR.exec(x); delete x.planVersions; return JSON.stringify(x); };
  s.eq('nothing else in the division’s document changed', bare(B.docs['EXEC-DIV-EL'].doc), bare(SEED.docs['EXEC-DIV-EL']));
  await settle(s, 3000);
  s.eq('nothing more written', B.puts().length, 2);
  lockWrites(B);
  s.clean('edit objective');
});

step('412 on a division document: Planning’s versions merge with Execution’s reading, both kept', async () => {
  const B = lockedBroker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const once = (r) => {
    if (r.path !== '/state/EXEC-DIV-EL') { B.beforePut = once; return; }
    const theirs = clone(B.docs['EXEC-DIV-EL'].doc);   // Toru posts a reading in Execution meanwhile
    theirs.kpiUpdates.push({ id: 'UPD-TH-live-1', kpiId: 'KPI-EL-2026Q4-01-3-1', value: 0.7, timestamp: T0, note: '' });
    B.save('EXEC-DIV-EL', theirs);
  };
  B.beforePut = once;
  editEnd(s, 'A week more');
  await settle(s, 800);
  s.eq('the portfolio, a refused division PUT, the merged one', B.puts().map((r) => [r.path, r.status]), [['/state/portfolio', 200], ['/state/EXEC-DIV-EL', 412], ['/state/EXEC-DIV-EL', 200]]);
  const el = B.docs['EXEC-DIV-EL'].doc;
  s.eq('both on the broker', [pvOf(el, EL1).slice(2).map((v) => v.kind), el.kpiUpdates.some((u) => u.id === 'UPD-TH-live-1')], [['lock', 'objective'], true]);
  s.eq('and on the page', [pvOf(s.c.D.docs['EXEC-DIV-EL'], EL1).length, s.c.D.docs['EXEC-DIV-EL'].kpiUpdates.some((u) => u.id === 'UPD-TH-live-1')], [4, true]);
  s.eq('nothing to say: nothing was lost or replaced (December 21)', [notes(s), hasToast(s, 'Saved, merged with a change another editor saved first.')], [[], false]);
  lockWrites(B);
  s.clean('merged division document');
});

step('412 where Execution wrote a version too: Planning’s go after theirs, renumbered, and nothing is lost', async () => {
  const B = lockedBroker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const once = (r) => {
    if (r.path !== '/state/EXEC-DIV-EL') { B.beforePut = once; return; }
    const theirs = clone(B.docs['EXEC-DIV-EL'].doc);   // Toru commits Revise OKR as v3 meanwhile
    theirs.planVersions.push({ id: 'PV-' + EL1 + '-3', objectiveId: EL1, v: 3, kind: 'okr', committedDay: s.c.D.today, committedBy: 'toru@celadyne.com', reason: 'HFR', snapshot: clone(theirs.planVersions[1].snapshot) });
    B.save('EXEC-DIV-EL', theirs);
  };
  B.beforePut = once;
  editEnd(s, 'A week more');
  await settle(s, 800);
  s.eq('the portfolio, a refused division PUT, the merged one', B.puts().map((r) => [r.path, r.status]), [['/state/portfolio', 200], ['/state/EXEC-DIV-EL', 412], ['/state/EXEC-DIV-EL', 200]]);
  s.eq('their v3, then Planning’s as v4 and v5', pvOf(B.docs['EXEC-DIV-EL'].doc, EL1).map((v) => [v.id, v.v, v.kind || '']).slice(2),
    [['PV-' + EL1 + '-3', 3, 'okr'], ['PV-' + EL1 + '-4', 4, 'lock'], ['PV-' + EL1 + '-5', 5, 'objective']]);
  s.eq('the page has the same', pvOf(s.c.D.docs['EXEC-DIV-EL'], EL1).map((v) => v.v), [1, 2, 3, 4, 5]);
  s.eq('nothing to say: nothing was lost or replaced (December 21)', [notes(s), hasToast(s, 'Saved, merged with a change another editor saved first.')], [[], false]);
  await settle(s, 3000);
  s.eq('nothing more written', B.puts().length, 3);
  lockWrites(B);
  s.clean('renumbered');
});

step('the plan lock: deleting a locked objective PUTs the portfolio (gone, and the log’s record) and its division’s Locked and Deleted versions', async () => {
  const B = lockedBroker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  const o = obj(s.c.D.portfolio, EL1);
  go(s, 'Structure');
  s.click('More actions for ' + o.statement);
  s.click('Delete');
  s.click('Delete objective', { within: 'Editor' });
  s.eq('a reason first: nothing deleted, nothing written', [!!obj(s.c.D.portfolio, EL1), B.puts().length], [true, 0]);
  s.type('Why it’s deleted', 'Tera cancelled the program', { within: 'Editor' });
  s.click('Delete objective', { within: 'Editor' });
  s.ok(/^“.*” deleted, with its .*\. Recorded as v4, Deleted, in Plan locks on the Overview\.$/.test(s.toasts().slice(-1)[0]), 'deleted, and says where it’s recorded: ' + s.toasts());
  await settle(s, 800);
  s.eq('the portfolio and Electrolyzer’s document, by calm-2', B.puts().map((r) => [r.path, r.status, r.client]).sort(), [['/state/EXEC-DIV-EL', 200, 'calm-2'], ['/state/portfolio', 200, 'calm-2']]);
  const P1 = B.docs.portfolio.doc;
  s.eq('gone from the plan; the log names it', [!!obj(P1, EL1), P1.planLockLog.map((r) => [r.act, r.reason, r.statement, r.doc])],
    [false, [['locked', 'Freeze for the customer review', undefined, undefined], ['deleted', 'Tera cancelled the program', o.statement, 'EXEC-DIV-EL']]]);
  const vs = pvOf(B.docs['EXEC-DIV-EL'].doc, EL1);
  s.eq('v3 Locked (its record), v4 Deleted, with the plan as it stood', vs.slice(2).map((v) => [v.v, v.kind, v.reason, v.committedBy, v.snapshot.obj && v.snapshot.obj.statement]),
    [[3, 'lock', 'Freeze for the customer review', 'corey@celadyne.com', o.statement], [4, 'deleted', 'Tera cancelled the program', 'corey@celadyne.com', o.statement]]);
  const bare = (d) => { const x = clone(d); s.ns.REPAIR.exec(x); delete x.planVersions; return JSON.stringify(x); };
  s.eq('nothing else in the division’s document changed', bare(B.docs['EXEC-DIV-EL'].doc), bare(SEED.docs['EXEC-DIV-EL']));
  await settle(s, 3000);
  s.eq('nothing more written', B.puts().length, 2);
  go(s, 'Overview');
  s.eq('Plan locks lists it', s.vals.plk.panel.rev.map((x) => [x.name, x.v, x.kind]), [[o.statement, 'v4', 'Deleted']]);
  lockWrites(B);
  s.clean('deleted');
});

/* ===================================================================== load phases */
step('no token: today\'s message, a way to Settings, and no request at all', async () => {
  const B = broker();
  const s = await boot({ broker: B, token: null, hub: hub('corey@celadyne.com', 'cto'), search: '?tab=gantt' });
  s.eq('phase', s.c.state.pl_load.phase, 'notoken');
  s.expect('No broker token in this browser yet. Open this app from the Hub, or add the token in Settings.');
  s.eq('no request', B.log.length, 0);
  s.ok(!s.vals.sh.ready, 'nothing to show');
  s.eq('indicator', s.vals.sh.save.text, 'Not loaded');
  s.click('Open Settings', { within: 'load' });
  s.eq('Settings opens', s.c.sheet() && s.c.sheet().kind, 'shell.settings');
  s.expect('No token set — add one to load live data.');
  s.click('Save token');
  s.ok(hasToast(s, 'Paste the token first.'), 'an empty token is not saved');
  s.type('Broker token', TOKEN);
  s.click('Save token');
  s.ok(hasToast(s, 'Token saved.'), 'Token saved.');
  await settle(s);
  s.eq('stored in this browser', s.env.local.rd_broker_token, TOKEN);
  s.eq('loaded', [s.c.state.pl_load.phase, s.vals.sh.ready], ['ok', true]);
  s.ok(hasToast(s, 'Loaded portfolio + 4 exec + 2 spec docs.'), 'the load message (the person asked for it)');
  s.eq('the link\'s view, set when the page started, holds after its first successful load', [s.c.state.tab, s.c.state.f.div], ['gantt', '']);
  s.eq('draft cleared', s.c.state.bkDraft, '');
  /* the kit hands the page's parameters to the first successful load, which opens the link's view afresh
     (closing Settings); a kit that hands them only to the page's first attempt leaves Settings open */
  if (!(s.c.sheet() && s.c.sheet().kind === 'shell.settings')) s.click('Settings');
  s.expect('Token set. Live sync active.');
  s.ok(s.text.indexOf(TOKEN) < 0, 'the token itself is never on screen');
  s.clean('token saved');
});

step('the broker refuses the token (401)', async () => {
  const B = broker({ token: 'the-right-one' });
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.eq('phase', [s.c.state.pl_load.phase, s.c.state.pl_load.status], ['badtoken', 401]);
  s.expect('The broker didn’t accept the token (401). Check it in Settings.');
  s.ok(s.has('Open Settings'), 'a way to fix it');
  s.ok(!s.vals.sh.ready, 'nothing shown');
});

step('a failed load says so with the status', async () => {
  const B = broker();
  B.fail = (r) => (r.path === '/state/portfolio' && r.method === 'GET' ? 500 : 0);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.eq('phase', [s.c.state.pl_load.phase, s.c.state.pl_load.status], ['fail', 500]);
  s.expect('Load failed (500). Check the token in Settings.');
  s.clean('fail');
});

step('offline at load: Try again once the connection is back', async () => {
  const B = broker();
  B.down = true;
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.eq('phase', s.c.state.pl_load.phase, 'offline');
  s.expect('Couldn’t reach the broker. Check your connection; this page keeps trying.');
  s.eq('indicator', s.vals.sh.save.text, 'Offline');
  B.down = false;
  s.click('Try again');
  await settle(s);
  s.eq('loaded', [s.c.state.pl_load.phase, s.vals.sh.ready, s.vals.sh.load], ['ok', true, null]);
  s.ok(hasToast(s, 'Loaded portfolio + 4 exec + 2 spec docs.'), 'load message');
});

step('offline at load: the kit tries again by itself (when it retries), quietly', async () => {
  if (BOARD.parsed.script.indexOf('function retryLoad') < 0) { console.log('skip: this kit does not retry a failed load by itself'); return; }
  const B = broker();
  B.down = true;
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), search: '?tab=milestones' });
  s.eq('offline first', s.c.state.pl_load.phase, 'offline');
  B.down = false;
  await settle(s, 6000);
  s.eq('loaded by the retry', [s.c.state.pl_load.phase, s.vals.sh.ready, s.c.state.tab], ['ok', true, 'milestones']);
  s.ok(!hasToast(s, 'Loaded portfolio'), 'nobody asked, so no load message');
});

step('a reload that fails after a good load keeps the plan on screen and says why', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Structure');
  B.fail = (r) => (r.path === '/state/portfolio' && r.method === 'GET' ? 503 : 0);
  s.click('Settings');
  s.click('Load from the broker');
  await settle(s);
  s.eq('phase', [s.c.state.pl_load.phase, s.c.state.pl_load.status], ['fail', 503]);
  s.ok(hasToast(s, 'Load failed (503). Check the token in Settings.'), 'the person asked: told how it went');
  s.c.closeAllSheets(); s.render();
  s.expect('Load failed (503). Check the token in Settings.');
  s.eq('the plan stays on screen, on the same view', [s.vals.sh.ready, s.c.state.tab], [true, 'structure']);
  s.expect('Run full roll-to-roll membrane production');
  s.eq('nothing written', B.puts().length, 0);
});

step('a lost connection while editing keeps the change and saves it when the broker answers again', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.down = true;
  editObjective(s, 'Cut stack cost 18%', 'Cut stack cost 19%');
  await settle(s, 800);
  s.eq('offline, change kept', [s.vals.sh.save.text, obj(s.c.D.portfolio, 'OBJ-EL-2027Q1-01').statement], ['Offline, changes kept here', 'Cut stack cost 19%']);
  B.down = false;
  await NET().poll(s.c); await settle(s);
  const ok = B.puts().filter((r) => r.status === 200);
  s.eq('saved when back', [ok.length, ok.length && obj(ok[0].doc, 'OBJ-EL-2027Q1-01').statement], [1, 'Cut stack cost 19%']);
  s.expect('Saved just now');
});

step('an out-of-date page (426) is told to reload', async () => {
  const B = broker();
  B.fail = (r) => (r.method === 'PUT' ? 426 : 0);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  editObjective(s, 'Cut stack cost 18%', 'Cut stack cost 17%');
  await settle(s, 800);
  s.eq('phase', s.c.state.pl_load.phase, 'outdated');
  s.expect('This page is out of date. Reload it to keep working.');
  s.expect('Not saved: reload this page.');
  s.eq('no more editing on an out-of-date page', s.c.ctx.ro, true);
  go(s, 'Structure');
  s.ok(!s.has('Add unit'), 'editing controls hidden');
  s.click('Reload the page');
  s.eq('reloads the page', s.env.reloads(), 1);
});

/* ===================================================================== Settings */
step('Settings: no simulations; the broker section works on the real connection', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.click('Settings');
  for (const t of ['Simulate sync', 'A teammate saves a change', 'Next save: conflict that merges', 'The broker can\'t be reached (offline)', 'The broker rejects the token (401)', 'Restore the sample data', 'Sample data', 'These settings apply to this prototype only.']) s.expectNot(t);
  for (const t of ['Hub sign-in', 'Appearance', 'Preview the read-only view', 'Present mode', 'Broker', 'Link to a view']) s.expect(t);
  s.expect('Token set. Live sync active.');
  s.expect('Last loaded just now.');
  s.expect('You can change the plan.');
  const sel = s.find('Signed in as', { tag: 'select' });
  s.eq('the Hub picker is fixed', [sel.attrs.disabled, s.vals.sh.settings.hub.value], [true, 'corey@celadyne.com']);
  s.expect('From your Hub sign-in (corey@celadyne.com). To see someone else’s view, sign in as them in the Hub.');
  const n0 = B.gets().length;
  s.click('Load from the broker');
  await settle(s);
  s.eq('loads again: the roster, portfolio, the scores of the nights before, the six documents and the Orders document, then the person\'s settings', [B.gets().slice(n0).filter((g) => !/^\/prefs\//.test(g)).length, B.gets().slice(n0).filter((g) => /^\/prefs\//.test(g))], [10, ['/prefs/corey%40celadyne.com']]);
  s.ok(hasToast(s, 'Loaded portfolio + 4 exec + 2 spec docs.'), 'load message');
  s.check('Preview the read-only view', true);
  s.eq('read-only preview', [s.c.state.ro, s.c.ctx.ro], [true, true]);
  s.check('Preview the read-only view', false);
  s.click('Dark');
  s.eq('theme remembered', [s.vals.theme, s.env.local.rd_theme], ['dark', 'dark']);
  s.ok(s.text.indexOf(TOKEN) < 0, 'the token is never on screen');
  s.clean('settings');
  s.click('Remove token');
  s.ok(hasToast(s, 'Token removed.'), 'Token removed.');
  await settle(s);
  s.eq('removed from this browser', s.env.local.rd_broker_token, undefined);
  s.eq('phase', s.c.state.pl_load.phase, 'notoken');
  s.expect('No token set — add one to load live data.');
  s.eq('stale plan stays to read, not to change', [s.vals.sh.ready, s.c.ctx.ro], [true, true]);
  s.eq('nothing written', B.puts().length, 0);
});

/* December 8: a change still waiting to save when the person turns the read-only preview on is saved all the same
   (the random walk once left "Saving…" on a read-only page for good); a ?readonly page still writes nothing (above) */
step('a change waiting when the read-only preview goes on is saved, then the page is read-only', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  editObjective(s, 'Cut stack cost 18%', 'Cut stack cost 18% by Q1');
  s.click('Settings');
  s.check('Preview the read-only view', true);
  s.eq('read-only at once, the save still waiting', [s.c.state.ro, B.puts().length], [true, 0]);
  await settle(s, 3000);
  s.eq('then saved', [B.puts().map((r) => r.path + ' ' + r.status), s.c.state.save.state, obj(B.docs.portfolio.doc, 'OBJ-EL-2027Q1-01').statement], [['/state/portfolio 200'], 'saved', 'Cut stack cost 18% by Q1']);
  s.eq('still read-only: nothing else can change', s.c.mutate((D) => { D.portfolio.units[0].name = 'x'; }), false);
  await settle(s, 3000);
  s.eq('nothing more written', B.puts().length, 1);
  s.clean('saved before read-only');
});

step('the link builder: Copy link carries the token, the screen never shows it, Open goes to the link', async () => {
  const s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto') });
  s.click('Settings');
  s.type('Opens on', 'gantt');
  s.type('Division', 'DIV-FC', { within: 'Editor', nth: 0 });
  s.type('Quarter', 'active', { within: 'Editor' });
  s.check('Gantt: active work only', true);
  const plain = PAGE + '?tab=gantt&division=DIV-FC&quarter=active&ganttActive=1';
  s.eq('the link', s.vals.sh.settings.link.url, plain);
  s.check('Include the broker token (for an SSO-gated Confluence embed)', true);
  s.eq('shown with the token hidden', s.vals.sh.settings.link.url, plain + '&token=…');
  s.ok(s.text.indexOf(TOKEN) < 0, 'not on screen');
  s.click('Copy link');
  s.eq('copied with the token', s.env.copied, [plain + '&token=' + TOKEN]);
  s.ok(hasToast(s, 'Link copied.'), 'Link copied.');
  const before = JSON.stringify([s.c.state.tab, s.c.state.f]);
  s.click('Open this link here');
  s.eq('goes to the link (the page loads it fresh)', s.env.assigned, [plain + '&token=' + TOKEN]);
  s.eq('no simulated load here', JSON.stringify([s.c.state.tab, s.c.state.f]), before);
  s.type('Open a pasted link', 'javascript:alert(1)');
  s.click('Open');
  s.ok(hasToast(s, 'That isn’t a link Planning can open.'), 'only web links');
  s.eq('not followed', s.env.assigned.length, 1);
  s.type('Open a pasted link', '?tab=milestones&present=1');
  s.key('Open a pasted link', 'Enter');
  s.eq('a pasted query opens on this page', s.env.assigned[1], PAGE + '?tab=milestones&present=1');
  for (const word of ['Renamed item', 'celadyne.github.io/rd-gantt-v2/planning_app.html?tab=gantt']) {
    s.c.setState({ toasts: [] });
    s.type('Open a pasted link', word);
    s.key('Open a pasted link', 'Enter');
    s.ok(hasToast(s, 'That isn’t a link Planning can open. Paste the whole link, starting with https://.'), 'not a whole link: ' + word);
  }
  s.eq('neither followed', s.env.assigned.length, 2);
});

/* ===================================================================== signed out, and Confluence embeds */
step('signed out inside a Confluence embed: View only, with a link to the full page', async () => {
  const B = broker();
  const s = await boot({ broker: B, embed: true, search: '?tab=gantt&present=0' });
  s.eq('signed out', [s.c.viewer(), s.c.canEditPlan()], [null, false]);
  s.expect('Inside a Confluence page your Hub sign-in isn’t visible, so the plan is view only here.');
  const a = s.find('Open the full page to edit', { tag: 'a' });
  s.eq('opens this same page in a new tab', [a.attrs.href, a.attrs.target, a.attrs.rel], [PAGE + '?tab=gantt&present=0', '_blank', 'noopener']);
  s.click('Settings');
  s.expect('Inside a Confluence page the browser hides your Hub sign-in. Open the full page to sign in and edit.');
  s.c.closeAllSheets(); s.render();
  s.eq('nothing written', B.puts().length, 0);
  s.clean('embed');
});

step('signed out on the full page: today\'s signed-out text, no link', async () => {
  const s = await boot({ broker: broker() });
  s.expect('You’re not signed in to the Hub, so the plan is view only. Changes are made by the CTO and CEO: ' + EDITORS + '.');
  s.ok(!s.has('Open the full page to edit'), 'no full-page link outside an embed');
  s.click('Settings');
  s.expect('Signed out: the plan is view only. Planning changes are made by the CTO and CEO (' + EDITORS + ').');
  s.expect('Sign in to the Hub, then reload this page.');
});

step('signed in inside an embed (the browser allowed it): the usual banners, no link', async () => {
  const s = await boot({ broker: broker(), embed: true, hub: hub('toru@celadyne.com', 'lead') });
  s.expect('You can see the whole plan. Changes are made by the CTO and CEO: ' + EDITORS + '.');
  s.ok(!s.has('Open the full page to edit'), 'no link for a signed-in viewer');
});

step('while the roster is still loading, the lock texts leave out the empty list of editors', async () => {
  const s = open({ broker: broker() });
  s.expect('You’re not signed in to the Hub, so the plan is view only. Changes are made by the CTO and CEO.');
  s.ok(s.text.indexOf('()') < 0 && s.text.indexOf('CEO: .') < 0, 'no empty brackets');
});

/* ===================================================================== no portfolio yet */
/* Today's Planning starts from a blank portfolio when the broker has none and saves it with If-Match "0" on the
   first change (APP_LIVE_PLAN's createPortfolio; the other apps stop at 'noportfolio'). */
step('no portfolio yet: the CTO starts the plan; it is PUT with If-Match "0"', async () => {
  const file = FILE;
  try {
    const B = broker({ empty: true });
    const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), file: file });
    s.eq('an empty plan, loaded', [s.c.state.pl_load.loaded, s.vals.sh.ready, s.c.ctx.ro], [true, true, false]);
    if (s.c.state.pl_load.phase === 'noportfolio') s.expect('There is no plan on the broker yet. Your first change creates it.');
    s.expect('No divisions yet. Add one in the Structure tab to begin.');
    s.eq('no division documents to read; the Orders document is still asked for (read only), and the person\'s settings; then how the backups stand', B.gets(), ['/roster', '/state/portfolio', '/prefs/corey%40celadyne.com', '/scores', '/state/orders', '/backups']);
    await settle(s, 3000);
    s.eq('nothing written until a change', B.puts().length, 0);
    go(s, 'Structure');
    s.click('Add unit');
    s.type('Name', 'Technical', { within: 'Editor' });
    s.click('Add unit', { within: 'Editor' });
    await settle(s, 800);
    const puts = B.puts();
    s.eq('created with If-Match "0"', puts.map((r) => [r.path, r.ifMatch, r.status, r.client]), [['/state/portfolio', '0', 200, 'calm-2']]);
    s.eq('the broker has the new plan', B.docs.portfolio.doc.units.map((u) => u.name), ['Technical']);
    s.eq('the banner is gone', s.vals.sh.load, null);
    const etagA = B.docs.portfolio.etag;
    s.click('Add unit');
    s.type('Name', 'Business', { within: 'Editor' });
    s.click('Add unit', { within: 'Editor' });
    await settle(s, 800);
    s.eq('then with the etag it got back', [B.puts().length, B.puts()[1].ifMatch, B.puts()[1].status], [2, etagA, 200]);
    const v = await boot({ broker: broker({ empty: true }), hub: hub('toru@celadyne.com', 'lead'), file: file });
    v.expect('There is no plan on the broker yet.');
    v.expectNot('Your first change creates it.');
    go(v, 'Structure');
    v.ok(!v.has('Add unit'), 'a lead cannot start the plan');
  } finally { /* nothing to clean up */ }
});

/* ===================================================================== run */
/* usage counts (kit/usage.js, November 30): Planning's tabs by their code names */
step('usage: Planning counts its opening and each tab chosen', async () => {
  const s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto') });
  const U = s.ns.USAGE;
  const tabs = () => U.peek().counts.filter((c) => c[1] === 'tab').map((c) => c[2]);
  s.eq('opened once', U.peek().counts.filter((c) => c[1] === 'open').map((c) => c[4]), [1]);
  s.eq('the tab it opened on', tabs(), ['overview']);
  go(s, 'Gantt');
  go(s, 'Milestones');
  go(s, 'Milestones');
  s.eq('each tab chosen once, by its code name', tabs(), ['overview', 'gantt', 'milestones']);
  s.eq('counting', U.peek().on, true);
});

/* ===================================================================== the Gantt grid's years (December 7) */
const yearsOf = (s) => s.vals.pgt.years.map((y) => y.label);
const prefPaths = (B) => B.log.filter((r) => /^\/prefs\//.test(r.path)).map((r) => r.method + ' ' + r.path);
step('the Gantt grid\'s years follow the person: sent to /prefs as they change, and another browser shows them', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('priya@celadyne.com', 'ic') });
  go(s, 'Gantt');
  s.eq('the default: last year to two years ahead', yearsOf(s), ['2025', '2026', '2027', '2028']);
  s.ok(s.c.isRo(), 'Priya views the plan only');
  s.click('Change years');
  s.expect('Saved to your account, so it follows you to any device.');
  s.type('First year', '-3', { within: 'pgt-years' });
  s.eq('at once on screen', yearsOf(s), ['2023', '2024', '2025', '2026']);
  await settle(s);
  s.eq('one PATCH of her settings, then nothing waits here', [prefPaths(B), JSON.parse(s.env.local.rd_gantt_years || '{}').pend], [['GET /prefs/priya%40celadyne.com', 'PATCH /prefs/priya%40celadyne.com'], {}]);
  s.eq('on the broker: only the choice', B.prefs['priya@celadyne.com'], { planning: { ganttYears: { from: -3, to: 0 } } });
  s.eq('no document written', B.puts().length, 0);
  /* another browser: nothing kept there, the broker's choice shows */
  const s2 = await boot({ broker: B, hub: hub('priya@celadyne.com', 'ic') });
  go(s2, 'Gantt');
  s2.eq('another browser shows her years', yearsOf(s2), ['2023', '2024', '2025', '2026']);
  /* someone else's are their own */
  const s3 = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s3, 'Gantt');
  s3.eq('Corey: the default', yearsOf(s3), ['2025', '2026', '2027', '2028']);
  /* back to the default removes it */
  s2.click('Change years');
  s2.click('Back to the default', { within: 'pgt-years' });
  await settle(s2);
  s2.eq('back to the default: nothing on the broker', [B.prefs['priya@celadyne.com'], yearsOf(s2)], [undefined, ['2025', '2026', '2027', '2028']]);
  s2.type('First year', '-1', { within: 'pgt-years' });
  await settle(s2);
  s2.eq('picking the default sends nothing', prefPaths(B).filter((x) => /^PATCH/.test(x)).length, 2);
  s2.clean('years');
});

step('the years chosen offline wait in this browser and go once /prefs answers again', async () => {
  const B = broker({ prefs: { 'corey@celadyne.com': { planning: { ganttYears: { from: -2, to: 1 } } } } });
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Gantt');
  s.eq('his years from the broker', yearsOf(s), ['2024', '2025', '2026', '2027']);
  B.fail = (r) => (r.method === 'PATCH' && /^\/prefs\//.test(r.path) ? 503 : 0);
  s.click('Change years');
  s.type('Last year', '3', { within: 'pgt-years' });
  await settle(s);
  s.eq('refused: not on the broker; waiting here; on screen', [B.prefs['corey@celadyne.com'].planning, JSON.parse(s.env.local.rd_gantt_years).pend, yearsOf(s)],
    [{ ganttYears: { from: -2, to: 1 } }, { 'corey@celadyne.com': { from: 0, to: 3 } }, ['2026', '2027', '2028', '2029']]);
  s.eq('asked once, not again and again', B.log.filter((r) => r.method === 'PATCH' && /^\/prefs\//.test(r.path)).length, 1);
  /* someone else signs in on this browser meanwhile: their choice waits beside his */
  const sp = await boot({ broker: B, hub: hub('priya@celadyne.com', 'ic'), local: s.env.local });
  go(sp, 'Gantt');
  sp.click('Change years');
  sp.type('First year', '-2', { within: 'pgt-years' });
  await settle(sp);
  sp.eq('both wait here', JSON.parse(sp.env.local.rd_gantt_years).pend, { 'corey@celadyne.com': { from: 0, to: 3 }, 'priya@celadyne.com': { from: -2, to: 1 } });
  NET().pullPrefs(s.c);
  await settle(s);
  s.eq('the broker\'s older choice, pulled meanwhile, does not undo it', yearsOf(s), ['2026', '2027', '2028', '2029']);
  B.fail = null;
  /* his next visit in this browser: /prefs answers, and what waited for him goes */
  const s2 = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), local: sp.env.local });
  go(s2, 'Gantt');
  s2.eq('sent once /prefs answers: on the broker; hers still waits for her', [B.prefs['corey@celadyne.com'], JSON.parse(s2.env.local.rd_gantt_years).pend, yearsOf(s2)],
    [{ planning: { ganttYears: { from: 0, to: 3 } } }, { 'priya@celadyne.com': { from: -2, to: 1 } }, ['2026', '2027', '2028', '2029']]);
  s2.clean('offline years');
});

step('back to the default while /prefs refuses: the default stays, a pull of the older choice does not undo it, and it goes on the next visit', async () => {
  const B = broker({ prefs: { 'corey@celadyne.com': { planning: { ganttYears: { from: -2, to: 1 } } } } });
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Gantt');
  B.fail = (r) => (r.method === 'PATCH' && /^\/prefs\//.test(r.path) ? 503 : 0);
  s.click('Change years');
  s.click('Back to the default', { within: 'pgt-years' });
  await settle(s);
  NET().pullPrefs(s.c);
  await settle(s);
  s.eq('waiting here: the default, after a pull of the older choice too', [JSON.parse(s.env.local.rd_gantt_years).pend, yearsOf(s), B.prefs['corey@celadyne.com']],
    [{ 'corey@celadyne.com': null }, ['2025', '2026', '2027', '2028'], { planning: { ganttYears: { from: -2, to: 1 } } }]);
  B.fail = null;
  const s2 = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), local: s.env.local });
  go(s2, 'Gantt');
  s2.eq('the next visit sends it: gone from the broker, nothing waiting', [B.prefs['corey@celadyne.com'], JSON.parse(s2.env.local.rd_gantt_years).pend, yearsOf(s2)],
    [undefined, {}, ['2025', '2026', '2027', '2028']]);
  s2.clean('offline reset');
});

step('a value waiting in this browser that is not a choice reads as the default', async () => {
  const B = broker();
  B.fail = (r) => (r.method === 'PATCH' && /^\/prefs\//.test(r.path) ? 503 : 0);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto'), local: { rd_gantt_years: JSON.stringify({ pend: { 'corey@celadyne.com': { from: 2, to: 5 } } }) } });
  go(s, 'Gantt');
  s.click('Change years');
  s.eq('the default, nothing to reset', [yearsOf(s), s.vals.pgt.yrs.custom], [['2025', '2026', '2027', '2028'], false]);
  s.clean('not a choice');
});

step('two changes of the years in a row: one request at a time, and the last one stays', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  go(s, 'Gantt');
  let release = null;
  B.hold = (r) => (r.method === 'PATCH' && /^\/prefs\//.test(r.path) && !release ? new Promise((ok) => { release = ok; }) : null);
  s.click('Change years');
  s.type('First year', '-3', { within: 'pgt-years' });
  await settle(s);
  s.type('Last year', '3', { within: 'pgt-years' });
  await settle(s);
  const patches = () => B.log.filter((r) => r.method === 'PATCH' && /^\/prefs\//.test(r.path));
  s.eq('while the first is unanswered, the second waits', patches().map((r) => r.body.planning.ganttYears), [{ from: -3, to: 0 }]);
  s.eq('on screen at once', yearsOf(s), ['2026', '2027', '2028', '2029']);
  release();
  await settle(s);
  s.eq('then it goes: the broker ends with the last choice, nothing waits', [patches().map((r) => r.body.planning.ganttYears), B.prefs['corey@celadyne.com'], JSON.parse(s.env.local.rd_gantt_years).pend],
    [[{ from: -3, to: 0 }, { from: 0, to: 3 }], { planning: { ganttYears: { from: 0, to: 3 } } }, {}]);
  s.eq('still on screen', yearsOf(s), ['2026', '2027', '2028', '2029']);
  s.clean('two in a row');
});

/* ------------------------------------------------------------------------ help writes nothing (help's patch 2, CONTRACT.md §10) */
/* ------------------------------------------------------------ the nightly backups (December 22; mods/bak, broker/backup_routes.py) */
const BK = [];                           // what a restore changed at the broker: not a PUT of this page's
/* a broker that keeps backups, answering as backup_routes.py does: two nights, the older with an older plan and an older
   Electrolyzer document. o.no: { 'METHOD /path': [status, body] | (r) => … } answers instead */
function keeps(B, o) {
  o = o || {};
  const at = (d, h) => Date.UTC(2026, 9, d, h || 9, 4) / 1000, names = () => Object.keys(B.docs).filter((n) => n !== 'gantt-view');
  const versions = () => names().reduce((m, n) => { m[n] = B.docs[n].version; return m; }, {});
  const now = {}; names().forEach((n) => { now[n] = clone(B.docs[n].doc); });
  const old = clone(now);
  old.portfolio.milestones[0].plannedDate -= 7;
  old.portfolio.initiatives.push(Object.assign(clone(old.portfolio.initiatives[0]), { id: 'INIT-OLD', name: 'Second-source ionomer' }));
  old['EXEC-DIV-EL'].keyResults.find((k) => k.trackingType === 'percentage').progress = 5;
  const K = B.bk = { copies: [{ id: '2026-10-13', kind: 'night', at: at(13), docs: now, v: versions() }, { id: '2026-10-12', kind: 'night', at: at(12), docs: old, v: Object.assign(versions(), { portfolio: 0, 'EXEC-DIV-EL': 0 }) }], failed: null, kept: true };
  B.backups = (r) => {
    const path = decodeURIComponent(r.path), key = r.method + ' ' + path, no = (o.no || {})[key];
    if (no) return typeof no === 'function' ? no(r) : no;
    const m = /^\/backups(?:\/([^/]+))?(?:\/(doc|file|restore))?(?:\/(.+))?$/.exec(path), c = m && K.copies.find((x) => x.id === m[1]);
    if (key === 'GET /backups') return [200, { ok: true, on: true, volume: true, night: { id: '2026-10-13', due: at(13), kept: K.kept }, next: at(14, 9) - 240, keep: { days: 30, months: 12 }, failed: K.failed,
      copies: K.copies.map((x) => ({ id: x.id, kind: x.kind, at: x.at, by: x.by || '', about: x.about || null, size: 1, missing: [], docs: x.v })), now: versions() }];
    if (key === 'POST /backups') { K.copies.unshift({ id: '2026-10-13-160000-asked', kind: 'asked', at: at(13, 16), by: r.body.by, docs: clone(now), v: versions() }); return [200, { ok: true, id: '2026-10-13-160000-asked', same: false }]; }
    if (!c) return [404, { ok: false, reason: 'missing', message: 'That backup isn’t there any more.' }];
    if (!m[2]) return [200, { ok: true, id: c.id, kind: c.kind, at: c.at, by: '', about: null, missing: [], since: names().filter((n) => !c.docs[n]), docs: Object.keys(c.docs).map((n) => ({ name: n, version: c.v[n], updatedAt: c.at - 3600, bytes: 1, same: JSON.stringify(c.docs[n]) === JSON.stringify(B.docs[n].doc) })) }];
    if (m[2] === 'doc') return c.docs[m[3]] ? [200, { ok: true, name: m[3], version: 1, updatedAt: c.at, doc: c.docs[m[3]] }] : [404, { ok: false, reason: 'missing', message: 'That backup isn’t there any more.' }];
    if (m[2] === 'file') return [200, 'zip of ' + c.id];
    const moved = r.body.docs.filter((d) => d.etag !== B.docs[d.name].etag).map((d) => d.name);
    if (moved.length) return [412, { ok: false, reason: 'changed', message: 'Someone saved it while you were looking.', docs: moved }];
    const done = {};
    for (const d of r.body.docs) {
      if (B.refuse === d.name) return [502, { ok: false, reason: 'save', message: 'JSONBin answered 500', done: Object.keys(done), failed: d.name, left: [], before: 'b' }];
      const x = B.save(d.name, c.docs[d.name]); BK.push(d.name); done[d.name] = { version: x.version, etag: x.etag, updatedAt: 1 };
    }
    return [200, { ok: true, docs: done, before: 'b' }];
  };
  return B;
}
const BAKS = (s) => s.B.log.filter((r) => /^\/backups/.test(r.path)), bakSaid = (s) => { const e = s.all((x) => x.attrs['data-k'] === 'bak-settings')[0]; return e ? textOf(e).replace(/\s+/g, ' ').trim() : null; };
const bakBox = (s, name) => { const e = s.all((x) => x.tag === 'input' && x.on.onChange, { within: 'bakd-' + name })[0]; s.fire(e, 'onChange', { target: { checked: !e.attrs.checked } }); };
const bakSure = (s) => s.check((e) => e.tag === 'input' && e.parent && / bak-sure /.test(' ' + (e.parent.attrs.class || '') + ' '), true);
const bakLine = (s, k) => s.all((e) => e.tag === 'li', { within: k }).map((e) => textOf(e).replace(/\s+/g, ' ').trim());
/* the CTO's page on the backup from the night of October 12 */
async function bakCopy(o, B) {
  B = keeps(B || broker(), o);
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.click('key:plan.settings'); s.click('key:bak.open'); await settle(s);
  s.click('key:bak.openCopy', { within: 'bak-2026-10-12' }); await settle(s);
  return s;
}

step('the backups: asked after every load, and the page is drawn for them only where they show (December 27)', async () => {
  const s = await boot({ broker: keeps(broker()), hub: hub('corey@celadyne.com', 'cto') }), n = BAKS(s).length, rev = s.c.state.rev;
  const go = async () => { s.ns.BAK.check(s.c); await settle(s); };
  await go();
  s.eq('nothing to say on the Overview: read, not drawn', [BAKS(s).length, s.c._bak.list.st, s.c.state.rev], [n + 1, 'ok', rev]);
  s.c.openSheet('shell.settings', {}, {}); s.render(); await go();
  s.ok(s.c.state.rev > rev && /^Backups Last night’s backup is in/.test(bakSaid(s)), 'in Settings: drawn: ' + String(bakSaid(s)).slice(0, 60));
  s.click('key:bak.open'); await settle(s); const r1 = s.c.state.rev; await go();
  s.eq('and in the list, which alone asks', s.c.state.rev, r1 + 1);
});
step('the backups: only the CTO’s and the CEO’s pages ask, with their Hub sign-in once the Hub gives one', async () => {
  const who = async (email, role, token) => { const B = keeps(broker()), h = JSON.parse(hub(email, role)); if (token) h.token = token; const s = await boot({ broker: B, hub: JSON.stringify(h) }); s.click('key:plan.settings'); await settle(s); return s; };
  let s = await who('dana@celadyne.com', 'ceo', 'hub1.abc.def');
  s.eq('at the start and as Settings opens', BAKS(s).map((r) => [r.method, r.path, r.hub]), [['GET', '/backups', 'hub1.abc.def'], ['GET', '/backups', 'hub1.abc.def']]);
  s.ok(/^Backups Last night’s backup is in: Oct 13, .* Every document is copied each night at /.test(bakSaid(s)), 'and Settings says how they stand: ' + bakSaid(s));
  s.eq('no document request carries it', s.B.log.filter((r) => r.hub && !/^\/backups/.test(r.path)).length, 0);
  s = await who('corey@celadyne.com', 'cto');
  s.eq('no sign-in from the Hub: none is sent', BAKS(s).map((r) => 'hub' in r), [false, false]);
  s = await who('toru@celadyne.com', 'lead', 'hub1.abc.def');
  s.eq('a lead’s page never asks', [BAKS(s).length, bakSaid(s)], [0, null]);
  s.clean('a lead’s Settings');
});
step('the backups are asked about again every six hours', async () => {
  const s = await boot({ broker: keeps(broker()), hub: hub('corey@celadyne.com', 'cto') });
  s.eq('once at the start', BAKS(s).length, 1);
  s.advance(5 * 3600 * 1000); await settle(s); s.eq('not before', BAKS(s).length, 1);
  /* Settings asks too, and the six hours start again from there: one question at a time, never two */
  s.click('key:plan.settings'); await settle(s); s.click('key:ui.close'); s.click('key:plan.settings'); await settle(s); s.click('key:ui.close');
  s.advance(5 * 3600 * 1000); await settle(s); s.eq('twice for Settings, and not again yet', BAKS(s).length, 3);
  s.B.bk.kept = false; s.B.bk.failed = { tries: 3, why: 'the volume is full', at: 0, again: T0 / 1000 + 7 * 3600 };
  s.advance(3601 * 1000); await settle(s); s.eq('then again, once', BAKS(s).length, 4);
  s.ok(/Last night’s backup failed: the volume is full\. Tried 3 times\./.test(s.text), 'and a night that failed meanwhile shows on the Overview');
  s.clean('six hours on');
});
step('an answer that comes in after a newer one is left out', async () => {
  const B = keeps(broker()), answer = B.backups; let open_, n = 0; const gate = new Promise((r) => { open_ = r; });
  B.backups = (r) => r.then_ || answer(r);
  B.hold = (r) => { if (r.path !== '/backups' || n++) return null; r.then_ = clone(answer(r)); return gate; };      // the first one: as things stood, and late
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  B.bk.kept = false; B.bk.failed = { tries: 4, why: 'the volume is full', at: 0, again: T0 / 1000 + 3600 };
  s.click('key:plan.settings'); await settle(s); open_(); await settle(s);
  s.ok(/Tried 4 times\./.test(bakSaid(s)), 'the newer one stands: ' + bakSaid(s));
});
step('a broker without backups, one that doesn’t answer, one that refuses', async () => {
  let s = await boot({ broker: broker(), hub: hub('corey@celadyne.com', 'cto') });
  s.click('key:plan.settings'); await settle(s);
  s.eq('from before December 22: Settings says to deploy the newest', bakSaid(s), 'Backups The broker doesn’t keep backups yet. Deploy its newest version. Only ' + EDITORS + ' see this.');
  s.eq('and the page works as ever', [s.see('Deploy its newest version'), s.all((e) => e.attrs['data-k'] === 'bak-warn').length, s.c.net.phase], [true, 0, 'ok']);
  s = await boot({ broker: keeps(broker(), { no: { 'GET /backups': () => { throw new TypeError('Failed to fetch'); } } }), hub: hub('corey@celadyne.com', 'cto') });
  s.click('key:plan.settings'); await settle(s);
  s.ok(/^Backups The broker didn’t answer about backups\. If it was deployed before December 22, deploy its newest version\./.test(bakSaid(s)), 'no answer: ' + bakSaid(s));
  s.eq('which isn’t the page losing its broker', [s.c.net.offline || false, s.see('Offline')], [false, false]);
  for (const [a, want] of [[[403, { ok: false, reason: 'role', message: 'Only the CTO and the CEO can use the backups.' }], 'Only the CTO and the CEO can use the backups.'], [[401, { ok: false, reason: 'ended', message: 'Sign in to the Hub again, then reload this page.' }], 'Sign in to the Hub again, then reload this page.'], [[500, null], 'The backups can’t be read: the broker answered 500.']]) {
    s = await boot({ broker: keeps(broker(), { no: { 'GET /backups': a } }), hub: hub('corey@celadyne.com', 'cto') });
    s.click('key:plan.settings'); await settle(s);
    s.eq('its own reason: ' + want, bakSaid(s), 'Backups ' + want + ' Only ' + EDITORS + ' see this.');
  }
  s = await boot({ broker: keeps(broker(), { no: { 'GET /backups': [503, { ok: false, reason: 'off', message: 'Backups are off: this broker has no volume to keep them on.' }] } }), hub: hub('corey@celadyne.com', 'cto') });
  s.ok(s.see('Backups are off: this broker has no volume to keep them on. In Railway, attach a volume'), 'off is said on the Overview, with what to do');
  s.clean('a broker without them');
});
step('a list already read stays when the broker is away for a moment', async () => {
  const B = keeps(broker()), s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') }), answer = B.backups;
  B.backups = () => { throw new TypeError('Failed to fetch'); };
  s.click('key:plan.settings'); s.click('key:bak.open'); await settle(s);
  s.eq('asked, and still there', [BAKS(s).length >= 3, /Last night’s backup is in: Oct 13/.test(s.text), s.all('key:bak.openCopy').length], [true, true, 2]);
  B.backups = () => [503, { ok: false, reason: 'off', message: 'Backups are off: this broker has no volume to keep them on.' }];
  s.click('key:ui.close'); s.click('key:plan.settings'); await settle(s);
  s.eq('an answer that they’re off is said at once, and there is nothing to open', [/^Backups Backups are off/.test(bakSaid(s)), s.has('key:bak.open', { within: 'bak-settings' }), s.has('key:bak.take')], [true, false, false]);
  B.backups = answer; s.click('key:ui.close'); s.click('key:plan.settings'); await settle(s);
  s.ok(/^Backups Last night’s backup is in/.test(bakSaid(s)), 'and so is one that they’re back');
});
step('a document put back: compared, then the broker puts it back and this page reads it again', async () => {
  const s = await bakCopy(), B = s.B, C = s.c, n0 = B.log.length, before = clone(C.D.portfolio);
  s.eq('the documents that have changed since', s.all((e) => / bak-doc /.test(' ' + (e.attrs.class || '') + ' ')).map((e) => e.attrs['aria-label']), ['The plan', 'Electrolyzer in Execution']);
  let open_; const gate = new Promise((r) => { open_ = r; });
  B.hold = (r) => (/\/doc\//.test(r.path) ? gate : null);
  bakBox(s, 'portfolio'); await settle(s);
  s.eq('it says it is working it out, and nothing can be put back yet', [s.see('Working out what would change…'), s.all('key:bak.restore')[0].attrs.disabled], [true, true]);
  bakSure(s); s.eq('not even with the box ticked', [s.all('key:bak.restore')[0].attrs.disabled, s.all('key:bak.restore')[0].attrs['data-off']], [true, 'Wait until what would change is worked out.']);
  open_(); await settle(s); B.hold = null;
  s.eq('then what would', [bakLine(s, 'portfolio-was').length, bakLine(s, 'portfolio-back')], [1, ['Initiative “Second-source ionomer”']]);
  s.eq('from the copy and from the broker, each asked once', B.log.slice(n0).filter((r) => r.method === 'GET').map((r) => decodeURIComponent(r.path)).sort(), ['/backups/2026-10-12/doc/portfolio', '/state/portfolio']);
  const etag = B.docs.portfolio.etag, n1 = B.log.length, gets = () => B.log.slice(n1).filter((r) => r.method === 'GET').map((r) => r.path);
  s.click('key:bak.restore'); s.eq('Restoring…, and no second press', [textOf(s.all('key:bak.restore')[0]), s.all('key:bak.restore')[0].attrs.disabled], ['Restoring…', true]);
  s.eq('nor any other change meanwhile', [s.all((e) => e.tag === 'input' && e.on.onChange, { within: 'bak-copy' }).map((e) => !!e.attrs.disabled), s.all('key:bak.file')[0].attrs.disabled], [[true, true], true]);
  await settle(s);
  const post = B.log.slice(n1).filter((r) => r.method !== 'GET' && r.path !== '/usage');
  s.eq('one request: which document, as compared, and by whom', post.map((r) => [r.method, r.path, r.body]), [['POST', '/backups/2026-10-12/restore', { docs: [{ name: 'portfolio', etag: etag }], by: 'corey@celadyne.com' }]]);
  s.eq('the page reads that document again, and the list', gets(), ['/state/portfolio', '/backups']);
  s.eq('and shows it as it was', [C.D.portfolio.initiatives.some((i) => i.id === 'INIT-OLD'), C.D.portfolio.milestones[0].plannedDate, C.sheet().kind], [true, before.milestones[0].plannedDate - 7, 'bak.list']);
  s.ok(hasToast(s, 'The plan is back as of Oct 12. What was replaced is kept as a backup too.'), 'and says so');
  await settle(s, 30000);
  s.eq('with nothing of its own left to save', [NET().unsaved(C), B.puts().length], [false, 0]);
  s.clean('put back');
});
step('a change this page hasn’t saved yet goes first', async () => {
  const s = await bakCopy(), B = s.B;
  s.c.mutate((D) => { D.portfolio.objectives[0].statement = 'Typed a moment ago'; }); s.render();
  bakBox(s, 'portfolio'); await settle(s);
  const n = B.log.findIndex((r) => r.method === 'PUT'), g = B.log.map((r) => r.method + ' ' + r.path).lastIndexOf('GET /state/portfolio');
  s.ok(n > 0 && g > n, 'saved, then compared');
  s.ok(bakLine(s, 'portfolio-was').some((t) => /Typed a moment ago/.test(t)), 'so it is among what would change');
  bakSure(s); s.click('key:bak.restore'); await settle(s);
  s.eq('and it goes back', [B.docs.portfolio.doc.objectives[0].statement === 'Typed a moment ago', s.c.sheet().kind], [false, 'bak.list']);
  /* a page that can't save: nothing is put back */
  const t = await bakCopy(); bakBox(t, 'portfolio'); await settle(t); bakSure(t);
  t.B.fail = (r) => (r.method === 'PUT' ? 503 : 0);
  t.c.mutate((D) => { D.portfolio.objectives[0].statement = 'Can’t be saved'; }, { anyway: true }); t.render();
  const n0 = t.B.log.length; t.click('key:bak.restore'); await settle(t);
  t.eq('one it can’t save stops it', [t.see('Your latest changes aren’t saved yet. Restore once they are.'), t.B.log.slice(n0).some((r) => /restore/.test(r.path)), t.all('key:bak.restore')[0].attrs.disabled], [true, false, true]);
});
step('someone saved it meanwhile (412): nothing is put back, and it is compared again', async () => {
  const s = await bakCopy(), B = s.B;
  bakBox(s, 'portfolio'); bakBox(s, 'EXEC-DIV-EL'); await settle(s); bakSure(s);
  const d = clone(B.docs.portfolio.doc); d.objectives[0].statement = 'Theirs, just now'; B.save('portfolio', d);
  s.click('key:bak.restore'); await settle(s);
  s.expect('Someone saved the plan while you were looking, so nothing was put back. What would change is worked out again.');
  s.eq('neither', [B.docs.portfolio.doc.objectives[0].statement, B.docs['EXEC-DIV-EL'].version], ['Theirs, just now', 1]);
  s.ok(bakLine(s, 'portfolio-was').some((t) => /Theirs, just now/.test(t)), 'theirs is in it now');
  bakSure(s); s.click('key:bak.restore'); await settle(s);
  s.eq('then both go back', [B.docs.portfolio.doc.initiatives.some((i) => i.id === 'INIT-OLD'), B.docs['EXEC-DIV-EL'].version, s.c.sheet().kind], [true, 2, 'bak.list']);
});
step('JSONBin refuses one of two part way (502): what went back, what didn’t, and the rest again', async () => {
  const s = await bakCopy(), B = s.B;
  bakBox(s, 'portfolio'); bakBox(s, 'EXEC-DIV-EL'); await settle(s); bakSure(s);
  B.refuse = 'EXEC-DIV-EL'; s.click('key:bak.restore'); await settle(s);
  s.expect('The plan is back as of Oct 12, but Electrolyzer’s Execution document isn’t: JSONBin answered 500. Restore the rest again in a minute.');
  s.eq('the page has the plan as it is now, and the other is still ticked', [s.c.D.portfolio.initiatives.some((i) => i.id === 'INIT-OLD'), s.c.state.bak_tick, s.all((e) => / bak-doc /.test(' ' + (e.attrs.class || '') + ' ')).map((e) => e.attrs['aria-label'])], [true, { 'EXEC-DIV-EL': true }, ['Electrolyzer in Execution']]);
  B.refuse = ''; bakSure(s); s.click('key:bak.restore'); await settle(s);
  s.eq('again, and it does', [B.docs['EXEC-DIV-EL'].version, s.c.sheet().kind], [2, 'bak.list']);
  const t = await bakCopy(); bakBox(t, 'portfolio'); await settle(t); bakSure(t); t.B.refuse = 'portfolio'; t.click('key:bak.restore'); await settle(t);
  t.expect('The plan didn’t go back: JSONBin answered 500. Restore the rest again in a minute.');
});
step('other refusals of a restore, and one document that can’t be read', async () => {
  let s = await bakCopy({ no: { 'POST /backups/2026-10-12/restore': [503, { ok: false, reason: 'no-copy', message: 'Nothing was put back: a backup of today couldn’t be kept first (the volume is full).' }] } });
  bakBox(s, 'portfolio'); await settle(s); bakSure(s); s.click('key:bak.restore'); await settle(s);
  s.expect('Nothing was put back: a backup of today couldn’t be kept first (the volume is full).');
  s.eq('the box is to tick again', s.all('key:bak.restore')[0].attrs.disabled, true);
  s = await bakCopy({ no: { 'POST /backups/2026-10-12/restore': () => { throw new TypeError('Failed to fetch'); } } });
  bakBox(s, 'portfolio'); await settle(s); bakSure(s); s.click('key:bak.restore'); await settle(s);
  s.expect('Nothing was put back: the broker didn’t answer.');
  let n = 0;
  s = await bakCopy({ no: { 'GET /backups/2026-10-12/doc/portfolio': (r) => (n++ ? [200, { ok: true, doc: s0.docs.portfolio }] : [409, { ok: false, reason: 'broken', message: 'That backup can’t be read.' }]) } });
  const s0 = s.B.bk.copies[1];
  bakBox(s, 'portfolio'); await settle(s);
  s.eq('a document that can’t be read says so, with Try again', [s.see('That backup can’t be read.'), s.all('key:bak.restore')[0].attrs.disabled], [true, true]);
  s.click('key:bak.again'); await settle(s);
  s.eq('which compares it', bakLine(s, 'portfolio-back'), ['Initiative “Second-source ionomer”']);
  s.clean('after refusals');
});
step('a backup from before logic trees came in sets: its one tree is the same tree', async () => {
  const B = broker(), O = 'OBJ-EL-2026Q4-02', d = clone(B.docs['EXEC-DIV-EL'].doc), tree = { tid: 't_main', name: 'Main', experiments: { a: { id: 'a', name: 'Torque sweep' } } };
  d.etbTrees[O] = { schema: 2, trees: [tree], activeTid: 't_main' }; B.save('EXEC-DIV-EL', d);
  const s = await bakCopy(null, B), was = B.bk.copies[1].docs['EXEC-DIV-EL'];
  was.etbTrees[O] = { experiments: clone(tree.experiments) };
  bakBox(s, 'EXEC-DIV-EL'); await settle(s);
  s.eq('only the key result that did change', [bakLine(s, 'EXEC-DIV-EL-was').length, bakLine(s, 'EXEC-DIV-EL-back').length, bakLine(s, 'EXEC-DIV-EL-gone').length], [1, 0, 0]);
  delete was.etbTrees[O]; s.click('key:ui.back'); s.click('key:bak.openCopy', { within: 'bak-2026-10-12' }); await settle(s);
  bakBox(s, 'EXEC-DIV-EL'); await settle(s);
  s.eq('and trees it didn’t have go as one', bakLine(s, 'EXEC-DIV-EL-gone'), ['Its logic trees, with 1 experiment Objective “Lock Tera 25-30-R5 components”']);
  s.clean('older logic trees');
});
step('the panel closed while it restores: what came of it is still said', async () => {
  for (const [why, want] of [[null, 'The plan is back as of Oct 12. What was replaced is kept as a backup too.'], [[503, { ok: false, reason: 'no-copy', message: 'Nothing was put back: a backup of today couldn’t be kept first (the volume is full).' }], 'Nothing was put back: a backup of today couldn’t be kept first (the volume is full).']]) {
    let open_; const gate = new Promise((r) => { open_ = r; });
    const s = await bakCopy(why ? { no: { 'POST /backups/2026-10-12/restore': why } } : {});
    s.B.hold = (r) => (/restore$/.test(r.path) ? gate : null);
    bakBox(s, 'portfolio'); await settle(s); bakSure(s); s.click('key:bak.restore'); await settle(s);
    s.click('key:ui.close'); s.eq('closed', s.c.state.sheets.length, 0);
    s.click('key:plan.settings'); open_(); await settle(s);
    s.eq(want.slice(0, 40), [toasts(s).some((t) => t === want), s.c.state.sheets.map((x) => [x.kind, x.err || ''])], [true, [['shell.settings', '']]]);
    s.clean('closed meanwhile');
  }
});
step('one backup opened while another is still being read; a download; Back up now', async () => {
  const B = keeps(broker()), s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  s.click('key:plan.settings'); s.click('key:bak.open'); await settle(s);
  let open_; const gate = new Promise((r) => { open_ = r; });
  B.hold = (r) => (r.path === '/backups/2026-10-12' ? gate : null);
  s.click('key:bak.openCopy', { within: 'bak-2026-10-12' }); await settle(s);
  s.expect('Reading this backup…'); s.click('key:ui.back');
  s.click('key:bak.openCopy', { within: 'bak-2026-10-13' }); await settle(s);
  open_(); await settle(s); B.hold = null;
  s.ok(s.see('Backup from Tue, Oct 13') && !s.see('Backup from Mon, Oct 12') && s.see('Everything is the same as now'), 'the late answer isn’t shown in its place');
  const got = []; s.c.downloadBlob = (b, name) => { got.push([b, name]); return true; };
  s.click('key:bak.file'); await settle(s);
  s.eq('the file, by its night', got, [[{ file: 'zip of 2026-10-13' }, 'rd-backup-2026-10-13.zip']]);
  s.click('key:ui.back'); s.click('key:bak.take'); await settle(s);
  s.eq('Back up now says by whom', B.log.filter((r) => r.method === 'POST' && r.path === '/backups').map((r) => r.body), [{ by: 'corey@celadyne.com' }]);
  s.ok(hasToast(s, 'Backed up. It’s the newest in the list.') && s.see('Asked for by Corey Staller'), 'and it’s in the list');
  s.clean('a backup by hand');
});

step('help writes nothing but this browser’s storage: no PUT, no /prefs, whatever is clicked in it; Guides links the practice copy', async () => {
  const B = broker();
  const s = await boot({ broker: B, hub: hub('corey@celadyne.com', 'cto') });
  await settle(s, 3000);
  const n0 = B.log.length;
  s.click('key:help.open');
  ['guides', 'news', 'caps', 'page'].forEach((x) => s.click('key:help.sec.' + x));
  s.click('key:help.sec.caps'); s.click('key:help.capsMine'); s.click('key:help.capsAll');
  s.click('key:help.sec.guides');
  s.eq('Guides links the practice copy beside the page, and each guide gains Practice this', [s.vals.help.sheet.practice && s.vals.help.sheet.practice.href, s.vals.help.sheet.guides[0].practice],
    ['practice/planning_app.html', 'practice/planning_app.html?guide=' + s.ns.HELP.guidesFor()[0].id]);
  s.click('key:help.guideStart', { nth: 0 });
  s.ok(!!s.vals.help.guide, 'a guide started');
  s.click('key:help.guideStop');
  s.click('key:plan.settings');
  s.click('key:help.cards'); s.click('key:help.cards');
  s.c.closeAllSheets(); s.render();
  s.advance(61000); await settle(s, 3000);
  const sent = B.log.slice(n0).filter((x) => !(x.method === 'GET') && !(x.method === 'POST' && x.path === '/usage'));
  s.eq('nothing written to the broker (Help opened is only counted, like any sheet)', sent.map((x) => x.method + ' ' + x.path), []);
  s.eq('no /prefs asked or written', B.log.slice(n0).filter((x) => /^\/prefs/.test(x.path)).map((x) => x.method + ' ' + x.path), []);
  s.ok(s.env.local.rd_help_seen != null && s.env.local.rd_help_cards == null, 'what it keeps is this browser’s: notes read, the cards back on');
  s.clean('help writes nothing');
});

(async () => {
  for (const f of pending) await f();
  /* the suite-wide rule: Planning writes the portfolio, and the Orders document only for a product's switch to Varies
     by model (December 7: its step checks those, two), always as client calm-2 (usage counts, POST /usage, are not
     writes to any document: the usage step checks them; nor is a person's own view setting, PATCH /prefs/<them>: the
     years step checks those) */
  const writes = ALL.filter((r) => r.method !== 'GET' && !(r.method === 'POST' && r.path === '/usage') && !(r.method === 'PATCH' && /^\/prefs\//.test(r.path)) && !(r.method === 'POST' && /^\/backups/.test(r.path)));
  R.ok(writes.length > 0, 'the suite made writes to check');
  /* and a division's document for the plan lock (December 8): its steps check what those PUTs hold */
  const div = (r) => /^\/state\/(EXEC|BIZ)-/.test(r.path);
  R.eq('every write is a PUT of the portfolio by calm-2, or of the Orders document in the switch, or a plan-lock version', writes.filter((r) => !(r.method === 'PUT' && r.client === 'calm-2' && (r.path === '/state/portfolio' || r.path === '/state/orders' || (div(r) && LOCKW.has(r))))).map((r) => r.method + ' ' + r.path), []);
  R.eq('division documents: only in the plan-lock steps', writes.filter((r) => div(r)).length, writes.filter((r) => div(r) && LOCKW.has(r)).length);
  R.ok(writes.filter((r) => div(r)).length >= 5, 'and those steps wrote some');
  R.eq('the Orders document: the switch’s two PUTs and no more', writes.filter((r) => r.path === '/state/orders').map((r) => r.status), [412, 200]);
  R.eq('never a gantt-view read or write', ALL.filter((r) => /gantt-view/.test(r.path)).length, 0);
  R.eq('no request ever left for another address', FOREIGN, []);
  done();
})();

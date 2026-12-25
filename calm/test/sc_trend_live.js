/* Scores over time on the live pages (mods/trend, kit/net.js; December 23; N-3): the record is asked for once, beside the
   documents, and never waited for; a broker from before it or with none leaves each page as it was; no answer keeps what the
   page has and asks again; asked again after an hour and when the day turns, not at every poll; the choice of Change since
   is kept on the person's account; and none of it writes a document.
     node test/sc_trend_live.js                       builds the live boards it needs into out/live-trend, runs them all
     node test/sc_trend_live.js out/live-trend/Plan-A.dc.html
   Nothing leaves this process: fetch is an in-memory broker that answers GET /scores as broker/score_routes.py does (that
   one: scores_broker.test.py; the real broker and browser: live/e2e.js). */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ROOT = path.join(__dirname, '..'), BOARDS = { plan: 'Plan-A', exec: 'Main', sales: 'Sales-A', mine: 'Mine-A' };
if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try { execFileSync(PY, ['build.py'].concat(Object.keys(BOARDS), ['--flag=live', '--out=out/live-trend']), { cwd: ROOT, stdio: 'pipe' }); } catch (e) { console.log('FAIL live build: ' + String(e.stdout || e.message).slice(-400)); fail++; }
  if (!fail) Object.keys(BOARDS).forEach((a) => {
    const r = spawnSync(process.execPath, [__filename, path.join('out', 'live-trend', BOARDS[a] + '.dc.html')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
    const lines = String((r.stdout || '') + (r.stderr || '')).trim().split('\n'), m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
    lines.slice(0, -1).forEach((l) => console.log(l));
    if (m) { pass += Number(m[1]); fail += Number(m[2]); console.log((Number(m[2]) ? 'FAIL ' : 'ok   ') + a + ': ' + m[0]); } else { fail++; console.log('FAIL ' + a + ': no result (exit ' + r.status + ') ' + lines.slice(-3).join(' | ')); }
  });
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;
}
const { Sim, load, done, textOf } = require('./dc');
/* the page's clock is the harness's (Tuesday October 13, 2026, moved on by s.advance), whatever day this is run: the sample's
   nights end the evening before */
{ const Real = Date; global.Date = class extends Real { constructor() { if (arguments.length) super(...arguments); else super(global.Date.now()); } }; }
const FILE = process.argv[2] || 'out/live-trend/Plan-A.dc.html', BROKER = 'https://web-production-b17a2.up.railway.app', TOKEN = 'tok-live-1';
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x))), HOUR = 3600000;
const CTO = 'corey@celadyne.com', TORU = 'toru@celadyne.com', O1 = 'OBJ-EL-2026Q4-01', EL = 'EXEC-DIV-EL';

/* ------------------------------------------------------------------ the broker: documents, settings, the record */
const reply = (status, data) => ({ status: status, ok: status >= 200 && status < 300, json: () => Promise.resolve(clone(data)) });
const B = {
  reset(docs, users) { Object.assign(this, { seq: 0, state: {}, log: [], users: clone(users), prefs: {}, how: 'on', rec: clone(REC), held: null }); Object.keys(docs).forEach((k) => this.keep(k, docs[k])); return this; },
  keep(id, doc) { const n = ++this.seq; this.state[id] = { doc: clone(doc), version: n, etag: 'e' + n }; return this.state[id]; },
  asks() { return this.log.filter((r) => r.path === '/scores'); },
  writes() { return this.log.filter((r) => r.method !== 'GET' && !/^\/(prefs|usage)/.test(r.path)); },
  handle(url, o) {
    o = o || {};
    const u = new URL(String(url)), method = String(o.method || 'GET').toUpperCase(), h = o.headers || {}, p = decodeURIComponent(u.pathname), body = o.body ? JSON.parse(o.body) : undefined, m = /^\/state\/([^/]+)(\/version)?$/.exec(p);
    if (u.origin !== BROKER) return Promise.reject(new TypeError('refused: not the broker'));
    this.log.push({ method: method, path: p, id: m ? m[1] : '', auth: h.Authorization, body: body });
    if (h.Authorization !== 'Bearer ' + TOKEN) return Promise.resolve(reply(401, { error: 'unauthorized' }));
    if (p === '/scores') {
      const ok = () => reply(200, Object.assign({ ok: true, on: true }, this.rec));
      if (this.how === 'held') return new Promise((res) => { this.held = () => res(ok()); });
      return this.how === 'down' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(this.how === 'old' ? reply(404, { detail: 'Not Found' }) : this.how === 'off' ? reply(200, { ok: true, on: false, why: 'no volume' }) : this.how === 'broken' ? reply(500, { detail: 'boom' }) : ok());
    }
    return Promise.resolve(this.answer(p, method, h, body, m));
  },
  answer(p, method, h, body, m) {
    if (p === '/who') return reply(200, { ok: true, rules: 'trial', signed: false, ended: false, email: '', history: true, signin: true });
    if (p === '/roster') return reply(200, { users: this.users });
    if (/^\/prefs\//.test(p)) { const e = p.slice(7); if (method === 'PATCH') { const cur = this.prefs[e] = this.prefs[e] || {}; Object.keys(body).forEach((a) => { cur[a] = Object.assign({}, cur[a], body[a]); Object.keys(cur[a]).forEach((k) => { if (cur[a][k] == null) delete cur[a][k]; }); }); } return reply(200, { prefs: Object.assign({ kbDone: {} }, this.prefs[e]) }); }
    if (p === '/backups') return reply(503, { ok: false, reason: 'off' });
    if (m) {
      const cur = this.state[m[1]];
      if (method === 'GET') return cur ? reply(200, m[2] ? { version: cur.version, etag: cur.etag } : cur) : reply(404, {});
      const nv = this.keep(m[1], body.doc); return reply(200, { etag: nv.etag, version: nv.version });
    }
    return reply(404, { error: 'no route' });
  }
};

/* ------------------------------------------------------------------ the page around the board */
function sampleDocs() {
  const RD = require(require('./engine_path')), srcs = [fs.readFileSync(path.join(ROOT, 'data', 'sample.js'), 'utf8')], names = [];
  execFileSync(PY, ['-B', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import build; print("\\n".join(build.all_seed_files()))', ROOT]).toString().trim().split('\n').filter(Boolean).forEach((rel) => { const s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); let m; srcs.push(s); const re = /function\s+(seed_\w+)\s*\(\s*S/g; while ((m = re.exec(s))) names.push(m[1]); });
  const S = new Function('RD', srcs.join('\n') + '\nvar S = calmSample();\n' + names.map((n) => n + '(S);').join('\n') + '\nreturn S;')(RD), docs = { portfolio: S.portfolio, orders: S.orders };
  [S.docs, S.spec].forEach((x) => Object.keys(x || {}).forEach((k) => { docs[k] = x[k]; }));
  return { docs: docs, users: S.roster.users, scores: S.scores };
}
const SAMPLE = sampleDocs(), REC = Object.assign({ missed: null }, SAMPLE.scores);
load(FILE);
const W = global.window, intervals = [];
W.fetch = global.fetch = (u, o) => B.handle(u, o);
W.addEventListener = () => {}; W.removeEventListener = () => {};
W.history = { state: null, replaceState() {} };
global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
global.setInterval = (fn, ms) => { intervals.push({ fn: fn, ms: ms, on: true }); return intervals.length; };
global.clearInterval = (id) => { if (intervals[id - 1]) intervals[id - 1].on = false; };
{ const dcSet = global.setTimeout, off = new Set(); let tid = 0; global.setTimeout = (fn, ms) => { const id = ++tid; dcSet(() => { if (!off.has(id)) fn(); }, ms); return id; }; global.clearTimeout = (id) => { if (id) off.add(id); }; }
const APP = new Sim(FILE).c.APP;
let store = {};
async function settle(s, n) { for (let i = 0; i < (n || 24); i++) await new Promise((r) => setImmediate(r)); s.flush(0); for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); s.render(); return s; }
async function boot(o) {
  o = o || {};
  B.reset(SAMPLE.docs, SAMPLE.users); Object.assign(B, o.broker || {});
  store = Object.assign({ rd_broker_token: TOKEN }, o.store);
  W.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  { const s0 = {}; W.sessionStorage = { getItem: (k) => (k in s0 ? s0[k] : null), setItem: (k, v) => { s0[k] = String(v); }, removeItem: (k) => { delete s0[k]; } }; }
  store.hub_session_v1 = JSON.stringify({ email: o.who || CTO, role: 'user', orgRole: o.who === TORU ? 'lead' : 'cto', issuedAt: Date.now() - 1000, expiresAt: Date.now() + 8 * HOUR, token: 'tok' });
  W.location = { href: 'https://celadynestaller.github.io/CeladyneHQ/' + { exec: 'execution_app', plan: 'planning_app', mine: 'my_projects', sales: 'sales_app' }[APP] + '.html', search: '', assign() {} };
  intervals.length = 0;
  const s = new Sim(FILE);
  s.c.componentDidMount();
  await settle(s);
  if (APP === 'exec' || APP === 'sales') { s.c.setState(APP === 'exec' ? { divId: 'DIV-EL', objId: O1, tab: 'krs', fQuarter: '' } : { divId: 'DIV-BD', objId: 'OBJ-BD-2026Q4-01', tab: 'krs', fQuarter: '' }); s.render(); }
  if (APP === 'plan') { s.c.setState({ tab: 'overview' }); s.render(); }
  return s;
}
/* a poll, as the page's own clock runs it */
async function poll(s, ms) { if (ms) s.advance(ms); const i = intervals.filter((x) => x.on).slice(-1)[0]; if (i) i.fn(); await settle(s); return s; }
const drawn = (s) => s.els.some((e) => /(^| )tr-(hero|mini|cap|d)( |$)/.test(e.attrs.class || '')), rec = (s) => s.ns.TR.rec(s.c);
const words = (s) => (APP === 'plan' ? s.vals.trend.ov && s.vals.trend.ov.d.text + ' ' + s.vals.trend.ov.since : APP === 'mine' ? s.vals.sh.roll.score.tr && s.vals.sh.roll.score.tr.text + ' ' + s.vals.sh.roll.score.since : s.vals.trend.head && s.vals.trend.head.d.text + ' ' + s.vals.trend.head.since);
const WANT = { plan: '34 since last week', exec: '58 since last week', sales: '23 since last week', mine: null }[APP];
const STEPS = [], step = (l, fn) => STEPS.push([l, fn]);

step('asked for once, beside the documents, and drawn', async () => {
  const s = await boot({ who: APP === 'mine' ? TORU : CTO });
  s.eq('one request, with the broker’s token', B.asks().map((r) => [r.method, r.auth]), [['GET', 'Bearer ' + TOKEN]]);
  const at = B.log.findIndex((r) => r.path === '/scores'), last = B.log.map((r) => /^\/state\//.test(r.path)).lastIndexOf(true);
  s.ok(at < last, 'before the documents are in, not after them: ' + at + ' of ' + last);
  s.ok(drawn(s) && !!rec(s), 'on the page'); if (WANT) s.eq('the sample’s own numbers', words(s), WANT); else s.ok(/^\d+ since last week$/.test(words(s)), words(s));
  s.eq('and nothing was written', B.writes(), []); s.clean('drawn');
});
step('never waited for: the page is there without it, and it joins when it comes', async () => {
  const s = await boot({ broker: { how: 'held' }, who: APP === 'mine' ? TORU : CTO });
  s.ok(s.c.net.loaded && !drawn(s) && !rec(s), 'loaded, without lines'); s.clean('waiting');
  s.ok(!s.vals.ui || !/Loading/.test(textOf(s.root).slice(0, 400)), 'and no longer loading');
  B.held(); await settle(s); s.ok(drawn(s), 'here'); s.clean('here');
});
['old', 'off'].forEach((how) => step(how === 'old' ? 'a broker from before: each page as it was' : 'a broker that keeps none: the same', async () => {
  const s = await boot({ broker: { how: how } });
  s.eq('no record', rec(s), null); s.ok(!drawn(s), 'no lines'); s.eq('nothing said about it', (s.c.state.toasts || []).length, 0); s.clean(how);
  await poll(s, 30000); await poll(s, 30000); s.eq('not asked at every poll', B.asks().length, 1);
  B.how = 'on'; await poll(s, HOUR); s.eq('but again after an hour: the broker may have been updated', B.asks().length, 2); s.ok(!!rec(s), 'and then it’s there'); s.clean('after an hour');
}));
step('no answer: what the page has stands, and it asks again in a minute', async () => {
  const s = await boot({ broker: { how: 'down' } });
  s.ok(s.c.net.loaded && !rec(s), 'the page loads all the same'); s.clean('no answer');
  await poll(s, 20000); s.eq('not at once', B.asks().length, 1);
  B.how = 'on'; await poll(s, 45000); s.eq('a minute on', [B.asks().length, !!rec(s)], [2, true]);
  const was = rec(s); B.how = 'broken'; await poll(s, HOUR + 1000); s.eq('a failure later on', B.asks().length, 3); s.ok(rec(s) === was && (APP === 'mine' || drawn(s)), 'keeps the lines it has'); s.clean('a failure');
  await poll(s, 61000); s.eq('and tries again', B.asks().length, 4);
});
step('asked again after an hour, and as soon as the day turns', async () => {
  const s = await boot(); await poll(s, 30000); await poll(s, 25 * 60000); s.eq('not before', B.asks().length, 1);
  await poll(s, 36 * 60000); s.eq('an hour on', B.asks().length, 2);
  const td = s.c.today(); let left = 0; while (s.c.today() === td && left < 24 * 60) { s.advance(60000); left++; }
  const n = B.asks().length; s.ok(s.c.today() === td + 1, 'the day turns'); s.c.net.scoresAt = Date.now() - 60000; await poll(s); s.eq('and it asks', B.asks().length, n + 1);
  await poll(s, 30000); s.eq('once', B.asks().length, n + 1);
});
step('a night that came in is drawn without a reload', async () => {
  const s = await boot({ who: APP === 'mine' ? TORU : CTO }), v = s.c.D.version;
  B.rec.s['o:' + O1].push([2470, 1]); B.rec.s['o:' + O1].sort((a, b) => a[0] - b[0]); await poll(s, HOUR + 1000);
  s.ok(s.c.D.version > v || rec(s).s['o:' + O1].length === B.rec.s['o:' + O1].length, 'taken in'); s.eq('its value', s.ns.TR.val(s.c, 'o:' + O1, 2470), 1); s.eq('no document written', B.writes(), []);
});
if (APP === 'plan') step('Change since: kept on the account, read back from it, and cleared for a week', async () => {
  let s = await boot(); s.click('key:trend.since=4 weeks ago'); s.flush(5000); await settle(s);
  const sent = () => B.log.filter((r) => r.method === 'PATCH');
  s.eq('saved to this person’s settings, and only there', [sent().map((r) => [r.path, r.body]), B.writes()], [[['/prefs/' + CTO, { planning: { scoresSince: 'm' } }]], []]);
  s.eq('and in this browser', JSON.parse(store.rd_scores_since), { [CTO]: 'm' });
  s.eq('every change follows', s.vals.trend.ov.since, 'in 4 weeks');
  s.click('key:trend.since=Last week'); s.flush(5000); await settle(s);
  s.eq('a week again: cleared', [sent().slice(-1)[0].body, B.prefs[CTO]], [{ planning: { scoresSince: null } }, { planning: {} }]);
  s = await boot({ broker: { prefs: { [CTO]: { planning: { scoresSince: 'q' } } } } }); await settle(s); s.render();
  s.eq('on another computer: the account’s', [s.ns.TR.since(s.c), s.vals.trend.ov.moved.title], ['q', 'What moved since Oct 1']);
});
if (APP === 'plan') step('a plan with nothing scored yet: the Overview as it was', async () => {
  const s = await boot(); s.c.mutate((D) => { Object.keys(D.docs).forEach((k) => { D.docs[k].keyResults = []; }); }, { quiet: true }); s.render();
  s.eq('no line for a company with no score', s.vals.trend.ov, null); s.clean('nothing scored');
});
(async () => {
  for (const x of STEPS) {
    try { await x[1](); } catch (e) { new Sim(FILE).ok(false, 'step "' + x[0] + '": ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e)); }
  }
  done();
})();

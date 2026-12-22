/* The newer-version check (kit/version.js; December 21, F-3, D-2 and D-7), headless: when it looks, what it takes for a
   newer version, when it may load it by itself, what holds it back, and that every app opens again on the view the person
   had.
     node test/version.js              every sample board in out/
   The page's fetch, clock, tab and reload are stood in for here; the real pages are checked by live/e2e.js. */
const path = require('path');
const fs = require('fs');
const { Sim, load, done, textOf } = require('./dc');

const DIR = (process.argv[2] || 'out').replace(/[\\/]+$/, '');
const board = (b) => path.join(DIR, b + '.dc.html');
const OWN = 'aaaaaaaaaa', NEW = 'bbbbbbbbbb', NEWER = 'cccccccccc';

/* ------------------------------------------------------------ the browser around a board */
let SERVER, TAB, RELOADS, SCROLL, LISTEN;
function browser() {
  const w = global.window;
  if (!global.setTimeout.layered) {
    const dcSet = global.setTimeout, off = new Set();
    let n = 0;
    global.setTimeout = (fn, ms) => { const id = ++n; dcSet(() => { if (!off.has(id)) fn(); }, ms); return id; };
    global.setTimeout.layered = true;
    global.clearTimeout = (id) => { if (id) off.add(id); };
    global.setInterval = (fn, ms) => { const id = ++n; const again = () => dcSet(() => { if (off.has(id)) return; fn(); again(); }, ms); again(); return id; };
    global.clearInterval = global.clearTimeout;
  }
  SERVER = { version: { v: OWN, day: '2026-10-12' }, page: "BUILD = '" + OWN + "'", status: 200, file: true, asked: [], mod: 'Tue, 13 Oct 2026 14:05:00 GMT', before: null };
  TAB = { hidden: false, focus: null };
  RELOADS = 0; SCROLL = { y: 0, to: [] };
  LISTEN = { win: {}, doc: {} };
  const store = {};
  w.sessionStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, _m: store };
  w.location = { href: 'https://example.test/hq/execution_app.html?division=DIV-EL', pathname: '/hq/execution_app.html', search: '?division=DIV-EL', reload() { RELOADS++; }, assign() {} };
  const add = (m) => (t, fn) => { (m[t] = m[t] || []).push(fn); }, del = (m) => (t, fn) => { m[t] = (m[t] || []).filter((x) => x !== fn); };
  w.addEventListener = add(LISTEN.win); w.removeEventListener = del(LISTEN.win);
  global.document = { addEventListener: add(LISTEN.doc), removeEventListener: del(LISTEN.doc), get visibilityState() { return TAB.hidden ? 'hidden' : 'visible'; }, get activeElement() { return TAB.focus; } };
  Object.defineProperty(w, 'scrollY', { configurable: true, get: () => SCROLL.y });
  w.scrollTo = (x, y) => { SCROLL.to.push(y); SCROLL.y = y; };
  w.fetch = async (url, o) => {
    SERVER.asked.push([String(url).replace(/\?t=\d+$/, ''), (o || {}).cache || '']);
    const isFile = /^version\.json/.test(url);
    if (SERVER.down) throw new TypeError('Failed to fetch');
    if (isFile) {
      if (!SERVER.file) return { ok: false, status: 404, headers: { get: () => null }, json: async () => { throw new SyntaxError('html'); } };
      return { ok: SERVER.status === 200, status: SERVER.status, headers: { get: (k) => (/last-modified/i.test(k) ? SERVER.mod : null) }, json: async () => (SERVER.raw !== undefined ? SERVER.raw : Object.assign({}, SERVER.pages || {}, { [SERVER.name]: SERVER.version })) };
    }
    if (SERVER.before) SERVER.before();
    return { ok: SERVER.pageOk !== false, status: 200, text: async () => SERVER.page };
  };
}
const publish = (v, onServer) => { SERVER.version = { v: v, day: '2026-10-13' }; if (onServer !== false) SERVER.page = "BUILD = '" + v + "'"; };
const tick = () => new Promise((r) => setImmediate(r));
async function settle(s) { for (let i = 0; i < 8; i++) await tick(); s.render(); return s; }
/* time passes, with nothing drawn on the way */
async function pass(s, ms, step) {
  const draw = s.render;
  s.render = () => s;
  for (let t = 0; t < ms; t += step || 5000) { s.advance(Math.min(step || 5000, ms - t)); await tick(); await tick(); await tick(); }
  delete s.render;
  if (s.render !== draw) s.render = draw;
  s.render();
  return s;
}
const fire = (m, t) => (m[t] || []).slice().forEach((fn) => fn({}));
const hide = (s) => { TAB.hidden = true; fire(LISTEN.doc, 'visibilitychange'); return s; };
const show = (s) => { TAB.hidden = false; fire(LISTEN.doc, 'visibilitychange'); return s; };
const touch = () => fire(LISTEN.win, 'pointermove');
const files = () => SERVER.asked.filter((x) => /^version\.json/.test(x[0])).length;
const pages = () => SERVER.asked.filter((x) => !/^version\.json/.test(x[0]));
const toasts = (s) => (s.c.state.toasts || []).map((t) => t.text);

function open(b, own) {
  load(board(b));
  browser();
  const s = new Sim(board(b)), V = s.ns.VER;
  browser();   // the board's own globals are in; the page's are put back round it
  SERVER.name = V.PAGES[s.c.APP];
  V.own(own === undefined ? OWN : own);
  s.render();
  return s;
}
/* a page that has found a newer version, with nothing yet stopping it */
async function found(b, v) {
  const s = open(b || 'Main');
  s.ns.VER.start(s.c);
  publish(v || NEW);
  await pass(s, 20000);
  s.eq('found', s.c.state.nv && s.c.state.nv.v, v || NEW);
  return s;
}

const STEPS = [];
const step = (label, fn) => STEPS.push([label, fn]);

/* ------------------------------------------------------------ which page is which */
step('every page of the build has its name here, and its version line', async () => {
  const s = open('Main'), py = fs.readFileSync(path.join(__dirname, '..', 'standalone.py'), 'utf8');
  const names = [...new Set((py.match(/\b[a-z_]+\.html\b/g) || []))].filter((x) => Object.values(s.ns.VER.PAGES).indexOf(x) >= 0).sort();
  s.eq('the seven pages standalone.py writes', names, Object.values(s.ns.VER.PAGES).sort());
  s.ok(py.indexOf("'@@BUILD@@'") >= 0 && fs.readFileSync(path.join(__dirname, '..', 'kit', 'version.js'), 'utf8').indexOf("const BUILD = '@@BUILD@@';") >= 0, 'the mark the build replaces is the one the page has');
});
step('a sample board or a practice copy has no version: no button, no line, nothing asked for', async () => {
  const s = open('Main', '');
  s.eq('nothing', [s.vals.ui.nv, s.vals.ui.hasVer, s.vals.ui.ver], [null, false, '']);
  s.ns.VER.start(s.c);
  await pass(s, 400000);
  s.eq('nothing asked', [SERVER.asked, s.c.ver == null], [[], true]);
});

/* ------------------------------------------------------------ when it looks */
step('it looks 20 seconds after the page opens, then every five minutes', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c);
  await pass(s, 15000);
  s.eq('not yet', files(), 0);
  await pass(s, 5000);
  s.eq('at 20 seconds, past the browser’s cache', [files(), SERVER.asked[0]], [1, ['version.json', 'no-store']]);
  await pass(s, 290000);
  s.eq('not before five minutes', files(), 1);
  await pass(s, 25000);
  s.eq('then again', files(), 2);
  await pass(s, 600000);
  s.eq('and again: four in all, 15 minutes on', files(), 4);
  s.eq('the same version all along: nothing on the page', [s.vals.ui.nv, RELOADS, pages().length], [null, 0, 0]);
  s.ok(/^This page is the version .*\(aaaaaaaaaa\), the newest\.$/.test(s.vals.ui.ver), 'Settings: ' + s.vals.ui.ver);
  s.ns.VER.start(s.c);
  await pass(s, 20000);
  s.eq('started once only', files(), 4);
});
step('it looks when the tab comes back', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c);
  await pass(s, 20000);
  hide(s); await pass(s, 60000); show(s); await settle(s);
  s.eq('at once', files(), 2);
});
step('stopped, it lets go of the page', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c); s.ns.VER.stop(s.c);
  await pass(s, 700000);
  s.eq('no look, no listener', [files(), Object.values(LISTEN.win).concat(Object.values(LISTEN.doc)).reduce((n, l) => n + l.length, 0)], [0, 0]);
});

/* ------------------------------------------------------------ what it takes for a newer one */
step('no file, a broken one, one without this page, a refusal, no connection: nothing changes', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c);
  const ask = async () => { await s.ns.VER.check(s.c); await settle(s); return [s.vals.ui.nv, toasts(s).length]; };
  SERVER.file = false; s.eq('no file', await ask(), [null, 0]);
  SERVER.file = true; SERVER.status = 500; publish(NEW); s.eq('a server error', await ask(), [null, 0]);
  SERVER.status = 200; SERVER.raw = null; s.eq('null', await ask(), [null, 0]);
  SERVER.raw = 'x'; s.eq('a word', await ask(), [null, 0]);
  SERVER.raw = { 'planning_app.html': { v: NEW } }; s.eq('another page’s version', await ask(), [null, 0]);
  SERVER.raw = { 'execution_app.html': {} }; s.eq('no version in it', await ask(), [null, 0]);
  SERVER.raw = undefined; SERVER.down = true; s.eq('no connection', await ask(), [null, 0]);
  SERVER.down = false; await ask();
  s.eq('then the real one', s.c.state.nv.v, NEW);
});
step('a newer version puts the button in the top bar; the one after it replaces it; taken back, the button goes', async () => {
  const s = await found();
  s.ok(s.has('New version', { tag: 'button' }), 'the button');
  s.eq('when it came out and what this page is', s.vals.ui.nv.out, 'Published today at ' + new Date(Date.parse(SERVER.mod)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ') + '. This page is from ' + s.ns.F.dayAuto(s.ns.F.fromIso(s.ns.HELP_NOTES ? s.ns.HELP_NOTES[0].id.slice(0, 10) : '2026-12-21'), s.ns.F.fromIso('2026-10-13')) + '.');
  s.ok(/A newer one is out: New version, at the top, loads it\.$/.test(s.vals.ui.ver), 'Settings says so: ' + s.vals.ui.ver);
  publish(NEWER); touch(); await s.ns.VER.check(s.c); await settle(s);
  s.eq('a third', s.c.state.nv.v, NEWER);
  publish(OWN); await s.ns.VER.check(s.c); await settle(s);
  s.eq('taken back', [s.c.state.nv, s.has('New version', { tag: 'button' })], [null, false]);
});
step('the day it is from, without a time the server gives', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c); SERVER.mod = ''; publish(NEW);
  await s.ns.VER.check(s.c); await settle(s);
  s.ok(/^From Oct 13\. This page is from /.test(s.vals.ui.nv.out), s.vals.ui.nv.out);
  s.c.setState({ nv: { v: NEW, day: '', at: null } }); s.render();
  s.ok(/^Published since this page was opened\. /.test(s.vals.ui.nv.out), s.vals.ui.nv.out);
});

/* ------------------------------------------------------------ when it loads by itself */
step('in the background for five seconds, it loads: past the cache, with the view kept', async () => {
  const s = await found();
  SCROLL.y = 420;
  hide(s);
  await pass(s, 4000, 1000);
  s.eq('not at four seconds', RELOADS, 0);
  await pass(s, 2000, 1000);
  s.eq('then once', RELOADS, 1);
  s.eq('it fetched the page first, past the cache, by its own address', pages(), [['/hq/execution_app.html?division=DIV-EL', 'reload']]);
  const kept = JSON.parse(global.window.sessionStorage._m.rd_comeback);
  s.eq('where the person was', [kept.app, kept.y, kept.s.objId, kept.s.tab], ['exec', 420, s.c.state.objId, s.c.state.tab]);
  await pass(s, 60000);
  s.eq('and only once', RELOADS, 1);
});
step('back before five seconds, it stays', async () => {
  const s = await found();
  hide(s); await pass(s, 3000, 1000); show(s); await pass(s, 20000, 1000);
  s.eq('no reload', RELOADS, 0);
});
step('found while the tab is in the background, it loads within half a minute', async () => {
  const s = open('Main');
  s.ns.VER.start(s.c);
  hide(s); publish(NEW);
  await pass(s, 40000);
  s.eq('loaded', RELOADS, 1);
});
step('not touched for ten minutes, it loads; a touch starts the ten minutes again', async () => {
  const s = await found();
  touch();
  await pass(s, 590000);
  s.eq('not yet', RELOADS, 0);
  touch();
  await pass(s, 590000);
  s.eq('touched: not yet', RELOADS, 0);
  await pass(s, 30000);
  s.eq('ten minutes on', RELOADS, 1);
  s.eq('what counts as a touch', Object.keys(LISTEN.win).sort(), ['keydown', 'pointerdown', 'pointermove', 'touchstart', 'wheel']);
});

/* ------------------------------------------------------------ what holds it back */
const holds = [
  ['an open panel', (s) => s.c.openSheet('shell.settings', {}, {}), (s) => s.c.closeAllSheets()],
  ['a question on screen', (s) => s.c.confirm({ title: 'x', body: 'y', ok: 'z', onOk() {} }), (s) => s.c.setState({ dlg: null })],
  ['a menu', (s) => s.c.toggleMenu('shell.sec'), (s) => s.c.closeMenus()],
  ['a message not read yet', (s) => s.c.notice({ tone: 'warn', title: 'x', lines: [{ where: 'a', text: 'b' }] }), (s) => s.c.setState({ notices: [] })],
  ['presenting', (s) => s.c.setState({ present: true }), (s) => s.c.setState({ present: false })],
  ['the logic tree full screen', (s) => s.c.setState({ etb_full: true }), (s) => s.c.setState({ etb_full: false })],
  ['a guide', (s) => s.c.setState({ help_guide: { id: 'g', i: 0 } }), (s) => s.c.setState({ help_guide: null })],
  ['a practice exercise', (s) => s.c.setState({ help_ex: { id: 'e' } }), (s) => s.c.setState({ help_ex: null })],
  ['a search', (s) => s.c.setState({ q: 'stack' }), (s) => s.c.setState({ q: '' })],
  ['a value being typed in place', (s) => s.c.setState({ kpi_ed: { id: 'k', v: '1' } }), (s) => s.c.setState({ kpi_ed: null })],
  ['the cursor in a field', () => { TAB.focus = { tagName: 'INPUT', type: 'text' }; }, () => { TAB.focus = null; }],
  ['the cursor in a note', () => { TAB.focus = { tagName: 'DIV', isContentEditable: true }; }, () => { TAB.focus = null; }]
];
holds.forEach((h) => step('held back by ' + h[0] + ', then let go', async () => {
  const s = await found();
  h[1](s); s.render();
  s.ok(s.ns.VER.busy(s.c), 'busy');
  hide(s); await pass(s, 60000);
  s.eq('it waits', RELOADS, 0);
  h[2](s); s.render();
  await pass(s, 20000);
  s.eq('then loads', RELOADS, 1);
}));
step('a ticked box, a button or its own popover doesn’t hold it back', async () => {
  const s = await found();
  [{ tagName: 'INPUT', type: 'checkbox' }, { tagName: 'BUTTON' }, { tagName: 'BODY' }, null].forEach((el) => { TAB.focus = el; s.eq(el ? el.tagName + ' ' + (el.type || '') : 'nothing', s.ns.VER.busy(s.c), false); });
  TAB.focus = null;
  s.c.toggleMenu('ui.nv'); s.render();
  s.eq('its own popover', s.ns.VER.busy(s.c), false);
  TAB.focus = { tagName: 'SELECT' };
  s.eq('a menu picked from, in front: held; in the background: not', [s.ns.VER.busy(s.c), (TAB.hidden = true, s.ns.VER.busy(s.c))], [true, false]);
});
step('something opened while the new page is on its way: it stays', async () => {
  const s = await found();
  SERVER.before = () => { s.c.openSheet('shell.settings', {}, {}); };
  hide(s); await pass(s, 6000, 1000);
  s.eq('fetched, not loaded', [pages().length, RELOADS], [1, 0]);
});
step('the server hasn’t got it yet: no reload, and no going round in circles', async () => {
  const s = await found();
  SERVER.page = "BUILD = '" + OWN + "'";
  hide(s); await pass(s, 240000);
  s.eq('looked for, not loaded', [pages().length, RELOADS, toasts(s)], [1, 0, []]);
  await pass(s, 90000);
  s.eq('the whole page is asked for once in five minutes, no oftener', [pages().length, RELOADS], [2, 0]);
  SERVER.page = "BUILD = '" + NEW + "'";
  await pass(s, 200000);
  s.eq('there now: not asked for yet', RELOADS, 0);
  await pass(s, 130000);
  s.eq('loaded at the next look', [pages().length, RELOADS], [3, 1]);
});
step('a version newer yet doesn’t wait for those five minutes', async () => {
  const s = await found();
  SERVER.page = "BUILD = '" + OWN + "'";
  hide(s); await pass(s, 30000);
  s.eq('the first isn’t there', [pages().length, RELOADS], [1, 0]);
  publish(NEWER);
  await s.ns.VER.check(s.c); await settle(s);
  s.eq('the next one is, and loads at once', [pages().length, RELOADS], [2, 1]);
});

/* ------------------------------------------------------------ the button */
step('Load it now: at once, unless something isn’t saved', async () => {
  const s = await found();
  s.click('New version', { tag: 'button' });
  s.expect('A newer version is out');
  s.expect('You come back to this same view.');
  s.click('Load it now'); await settle(s);
  s.eq('loaded', RELOADS, 1);
});
step('Load it now waits for an open panel’s changes, and says why', async () => {
  const s = await found();
  s.c.openSheet('shell.end', { objId: s.c.state.objId }, { status: 'achieved', date: '2026-10-13', note: '' }); s.render();
  s.type('Why is it ending?', 'half written', { within: 'Editor' });
  s.click('New version', { tag: 'button' });
  s.eq('says why, and the button is off', [s.vals.ui.nv.wait, s.vals.ui.nv.off], ['The open panel has changes that aren’t saved. Save or close it first.', true]);
  s.vals.ui.nv.load(); await settle(s);
  s.eq('nothing loaded', [RELOADS, pages().length], [0, 0]);
  s.c.closeAllSheets(); s.c.setState({ kpi_ed: { id: 'k', v: '1' }, menu: 'ui.nv' }); s.render();
  s.eq('a value in place', s.vals.ui.nv.wait, 'You’re changing a value. Finish it first.');
  s.c.setState({ kpi_ed: null }); s.render();
  s.eq('nothing to wait for', [s.vals.ui.nv.wait, s.vals.ui.nv.off], ['', false]);
});
step('Load it now before the server has it, or with no connection, says so', async () => {
  const s = await found();
  SERVER.page = "BUILD = '" + OWN + "'";
  s.vals.ui.nv.load(); await settle(s);
  s.eq('not yet', [RELOADS, toasts(s).slice(-1)[0], s.c.state.nv.going], [0, 'The new version isn’t on the server yet. Try again in a minute.', false]);
  SERVER.pageOk = false;
  s.vals.ui.nv.load(); await settle(s);
  s.eq('refused', toasts(s).slice(-1)[0], 'The new version couldn’t be loaded. Try again in a minute.');
  SERVER.down = true;
  s.vals.ui.nv.load(); await settle(s);
  s.eq('offline', [RELOADS, toasts(s).slice(-1)[0]], [0, 'The new version couldn’t be loaded. Check the connection and try again.']);
});

/* ------------------------------------------------------------ and back where the person was */
step('coming back: this app’s own view, within five minutes, once', async () => {
  const s = await found(), V = s.ns.VER, mem = global.window.sessionStorage._m;
  s.c.setState({ tab: 'gates', objId: 'OBJ-EL-2026Q4-02' }); SCROLL.y = 300;
  const stay = () => { SCROLL.y = 300; V.keep(s.c); };
  stay();
  s.c.setState({ tab: 'overview', objId: '' }); SCROLL.y = 0;
  s.eq('back', [V.back(s.c), s.c.state.tab, s.c.state.objId], [true, 'gates', 'OBJ-EL-2026Q4-02']);
  await pass(s, 1500, 100);
  s.eq('scrolled to where it was', SCROLL.y, 300);
  s.eq('once', [V.back(s.c), mem.rd_comeback], [false, undefined]);
  stay(); s.advance(301000);
  s.eq('not after five minutes', V.back(s.c), false);
  stay(); mem.rd_comeback = mem.rd_comeback.replace('"app":"exec"', '"app":"plan"');
  s.eq('not another app’s', V.back(s.c), false);
  mem.rd_comeback = '{broken';
  s.eq('nor what can’t be read', V.back(s.c), false);
  stay(); const k = JSON.parse(mem.rd_comeback); k.s.sheets = [{ kind: 'x' }]; k.s.ro = true; mem.rd_comeback = JSON.stringify(k);
  V.back(s.c);
  s.eq('only what a view is', [(s.c.state.sheets || []).length, s.c.state.ro], [0, false]);
});
/* each app, moved about as a person would; a page opened after the reload shows the same text */
const VIEWS = {
  Main: (s) => { s.type('Quarter', ''); s.click('~Lock Tera 25-30-R5 components', { within: 'Objectives' }); s.click('Kanban', { within: 'Objective sections' }); },
  'Sales-A': (s) => { s.type('Quarter', ''); s.click('Stage-gates', { within: 'Objective sections' }); },
  'Plan-A': (s) => { s.click('Gantt', { within: 'Views' }); s.click('Timeframe'); s.click('Initiatives'); s.click('key:pgt.showPaused'); s.c.setState({ pg_hideTent: true, pg_showDropped: true }); s.click('key:pgt.showMs'); },
  'Mine-A': (s) => { s.click('Team Projects'); s.type('Quarter', '2026Q4'); s.click('Collapse to objectives'); },
  'Orders-A': (s) => { s.click('Ordered and shipped', { within: 'oa-pages' }); },
  'Spec-A': (s) => { s.click('~HP6-12', { within: 'Products' }); },
  'Usage-A': (s) => { s.click('People', { within: 'us-pages' }); }
};
step('what it brings back is what the apps keep: every name in the list is one of theirs', async () => {
  const s = open('Main'), root = path.join(__dirname, '..');
  const src = ['kit', 'apps', 'mods'].map((d) => fs.readdirSync(path.join(root, d), { recursive: true }).filter((f) => /\.js$/.test(f) && f !== 'version.js').map((f) => fs.readFileSync(path.join(root, d, f), 'utf8')).join('\n')).join('\n');
  s.eq('unknown names', s.ns.VER.KEEP.filter((k) => !new RegExp('(?:\\.|\\b)' + k + '\\b').test(src)), []);
  s.eq('and none twice', s.ns.VER.KEEP.length, new Set(s.ns.VER.KEEP).size);
});
Object.keys(VIEWS).forEach((b) => step(b + ': the same view after the reload', async () => {
  let s = open(b);
  const at0 = s.text;
  VIEWS[b](s);
  s.flush(20000);   // what the clicks said has gone
  const was = s.text;
  s.ok(was !== at0, 'moved about');
  s.ns.VER.keep(s.c);
  const mem = global.window.sessionStorage._m.rd_comeback, view = JSON.stringify(s.ns.VER.KEEP.map((k) => [k, s.c.state[k]]).filter((x) => x[1] !== undefined));
  s = open(b);
  s.eq('a fresh page is elsewhere', s.text === was, false);
  global.window.sessionStorage._m.rd_comeback = mem;
  s.ok(s.ns.VER.back(s.c), 'back');
  s.eq('everything picked, opened and filtered', JSON.stringify(s.ns.VER.KEEP.map((k) => [k, s.c.state[k]]).filter((x) => x[1] !== undefined)) === view, true);
  s.render();
  const now = s.text;
  if (now !== was) { let i = 0; while (i < now.length && now[i] === was[i]) i++; s.eq('the same text', now.slice(Math.max(0, i - 40), i + 80), was.slice(Math.max(0, i - 40), i + 80)); } else s.ok(true, 'the same text');
}));

(async () => {
  for (const [label, fn] of STEPS) {
    try { await fn(); } catch (e) { const s = open('Main'); s.ok(false, 'step "' + label + '": ' + String(e && e.stack ? e.stack : e).split('\n').slice(0, 5).join('\n   ')); }
  }
  done();
})();

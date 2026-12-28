/* The loading display on every live board (December 17, 2026; kit/load.js, kit/part-load.html, kit/net.js,
   claude/loading-display.md). Corey's picks: W-1 A the Hub's card in every app, W-2 A Build, W-3 B the logo at the
   top left builds and "Updating …" shows in the top bar, W-4 A the Hub's failure card with a countdown and Details
   for anyone, W-5 A the slow card at 8 s with Try again (and a request timeout), W-6 B a fade under Reduce motion;
   the Celadyne logo at the top left of every app; a problem once the page has data stays a banner, with the next
   check and Try now. Since December 27 (claude/efficiency-audit.md: E-1, E-2, C-1 A) the card leaves as soon as the page
   is drawn, a browser that has opened the app before asks for its documents beside the plan, and a save the broker's
   storage didn't take is said for what it is.
     node test/sc_load_live.js                         builds the seven live boards into out/live-load, runs each
     node test/sc_load_live.js out/live-load/X.dc.html  one board
   The page around the board, the in-memory broker and the sample documents are sc_exec_live.js's (required, not
   run), so nothing here touches the network. A request can be held here until the scenario lets it answer. */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const ROOT = path.join(__dirname, '..');
const OUT = path.join('out', 'live-load');   // its own folder: the other live suites build theirs at the same time
const BOARDS = ['Main.dc.html', 'Sales-A.dc.html', 'Plan-A.dc.html', 'Mine-A.dc.html', 'Orders-A.dc.html', 'Spec-A.dc.html', 'Usage-A.dc.html'];

if (require.main === module && !process.argv[2]) {
  let pass = 0, fail = 0;
  try {
    execFileSync(PY, ['build.py', '--flag=live', '--out=' + OUT], { cwd: ROOT, stdio: 'pipe' });
  } catch (e) {
    console.log('FAIL live build: ' + String((e.stdout || '') + (e.stderr || '') || e.message).trim().split('\n').slice(-3).join(' | '));
    fail++;
  }
  if (!fail) {
    BOARDS.forEach((b) => {
      const r = spawnSync(process.execPath, [__filename, path.join(OUT, b)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
      const lines = String((r.stdout || '') + (r.stderr || '')).trim().split('\n');
      const m = /(\d+) passed, (\d+) failed/.exec(lines[lines.length - 1] || '');
      lines.slice(0, -1).forEach((l) => console.log(l));
      if (m) { pass += Number(m[1]); fail += Number(m[2]); console.log('ok   ' + b + ': ' + m[0]); } else { fail++; console.log('FAIL ' + b + ': no result (exit ' + r.status + ')'); }
    });
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  if (fail) process.exitCode = 1;
  return;
}

const H = require('./sc_exec_live');   // loads the board named on the command line, with its page and broker
const { done } = require('./dc');
const { B, page, settle } = H;
const FILE = process.argv[2];
const BOARD = path.basename(FILE);

/* requests held until the scenario lets them answer: hold('GET', '/state/portfolio') */
const HOLDS = [];
const handle0 = B.handle.bind(B);
B.handle = (url, opts) => {
  let p = '';
  try { p = decodeURIComponent(new URL(String(url)).pathname); } catch (e) { p = ''; }
  const method = String((opts && opts.method) || 'GET').toUpperCase();
  const h = HOLDS.find((x) => !x.started && x.method === method && x.path === p);
  if (!h) return handle0(url, opts);
  h.started = true;
  return new Promise((ok) => { h.release = () => ok(handle0(url, opts)); });
};
function hold(method, p) { const h = { method: method, path: p, started: false, release: null }; HOLDS.push(h); return h; }
function dropHolds() { HOLDS.length = 0; }

let S0 = null;   // the first page made: its assertions count for the file
const STEPS = [];
const step = (label, fn) => STEPS.push([label, fn]);
const card = (s) => s.vals.ui.load;
const gets = (p) => B.log.filter((x) => x.method === 'GET' && x.path === p).length;

/* the board's words */
const probe = page({});
S0 = probe;
const L = () => probe.ns.LOAD;
const W = probe.ns.LOAD.words();
const SETTINGS = { 'Main.dc.html': 'shell.settings', 'Sales-A.dc.html': 'shell.settings', 'Plan-A.dc.html': 'shell.settings', 'Spec-A.dc.html': 'shell.settings', 'Mine-A.dc.html': 'mine.settings', 'Orders-A.dc.html': 'oa.settings' }[BOARD] || '';
const TITLES = { 'Main.dc.html': 'Getting Execution ready', 'Sales-A.dc.html': 'Getting Sales ready', 'Plan-A.dc.html': 'Getting Planning ready', 'Mine-A.dc.html': 'Getting your projects ready', 'Orders-A.dc.html': 'Getting Orders ready', 'Spec-A.dc.html': 'Getting Product spec ready', 'Usage-A.dc.html': 'Getting Usage ready' };
const ANNOUNCES = { 'Main.dc.html': 'Loaded Fuel Cell.', 'Sales-A.dc.html': 'Loaded all business divisions.', 'Spec-A.dc.html': 'Loaded SPEC-DIV-FC.' }[BOARD] || '';

/* ------------------------------------------------------------------------ 1. the first frame */
step('the first frame: the card is up before anything else draws, in this app\'s words', async () => {
  const s = page({});
  const v = card(s);
  s.eq('up, loading, the first step', [v.on, v.title, v.say, v.isLoading, v.hasBar, v.hasActs, v.hasGo], [true, TITLES[BOARD], 'Checking your access', true, true, false, false]);
  s.eq('the bar starts at the first step', v.barStyle, 'transform: scaleX(0.120)');
  s.eq('the logo builds; a status, busy', [v.markCls, v.role, v.busy, v.modal], ['cl-mark is-building', 'status', 'true', 'false']);
  s.eq('it fades in (a quick load never shows it)', v.cls, 'cl');
  s.ok(s.has(TITLES[BOARD], { within: 'load' }), 'drawn: ' + TITLES[BOARD]);
  s.eq('the logo at the top left, not building', s.vals.ui.logoCls, 'brand-mark logo');
  s.eq('the root', s.vals.ui.rootCls, 'cw');
  /* the page's own HTML carries the same title from its first paint (standalone.py) */
  const sa = fs.readFileSync(path.join(ROOT, 'standalone.py'), 'utf8');
  const all = {};
  sa.replace(/'(Execution|Sales|Planning|Product spec|My Projects|Orders|Usage)': '(Getting [^']+)'/g, (m, a, t) => { all[a] = t; return m; });
  s.eq('standalone.py\'s first-paint title is LOAD\'s', Object.values(all).indexOf(W.title) >= 0, true);
});

/* ------------------------------------------------------------------------ 2. a quick load */
step('a quick load: the card never shows, and goes at once', async () => {
  const s = page({});
  s.c.componentDidMount();
  await settle(s);
  s.eq('loaded, the card gone', [s.c.net.loaded, card(s).on], [true, false]);
  s.eq('nothing held back', s.c._clSaid || '', '');
  if (ANNOUNCES) s.eq('a first load\'s words, for screen readers, not a toast', [s.c.state.said, (s.c.state.toasts || []).some((t) => t.text === ANNOUNCES)], [ANNOUNCES, false]);
  s.eq('the page does not rise (the card never showed)', s.vals.ui.rootCls, 'cw');
});

/* ------------------------------------------------------------------------ 3. the steps and the bar */
step('the steps: access, the plan, the divisions in turn, the last; the bar never goes back', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.eq('waiting on the plan', [card(s).say, card(s).barStyle], ['Loading the plan', 'transform: scaleX(0.300)']);
  /* hold one document of each division, then let the plan answer */
  const docIds = s.c.net.plan.docs(H.SAMPLE.docs.portfolio).filter((id) => id !== 'portfolio');
  const hd = docIds.map((id) => hold('GET', '/state/' + id));
  hp.release();
  await settle(s);
  const divs = Array.from(new Set(docIds.filter((id) => /^(EXEC|BIZ|SPEC)-/.test(id)).map((id) => id.replace(/^(EXEC|BIZ|SPEC)-/, ''))));
  const say0 = card(s).say;
  if (W.docs) s.eq('Orders: one line for the documents', say0, W.docs);
  else s.eq('none of the divisions in yet', say0, 'Loading divisions · 0 of ' + divs.length);
  const barOf = () => parseFloat(/scaleX\(([\d.]+)\)/.exec(card(s).barStyle)[1]);
  const bars = [barOf()];
  /* the first division's documents, one by one: the bar moves 0.6 of the way by each document's share */
  const first = divs[0];
  const firstDocs = hd.filter((h) => h.path.replace(/^\/state\/(EXEC|BIZ|SPEC)-/, '') === first);
  let n = 0;
  for (const h of firstDocs) {
    h.release();
    await settle(s);
    n++;
    s.eq('the bar after ' + n + ' of ' + docIds.length + ' documents', card(s).barStyle, 'transform: scaleX(' + (0.3 + 0.6 * n / docIds.length).toFixed(3) + ')');
    bars.push(barOf());
  }
  if (!W.docs && divs.length > 1) s.eq('one division has all its documents', card(s).say, 'Loading divisions · 1 of ' + divs.length);
  for (const h of hd) {
    if (h.release && firstDocs.indexOf(h) < 0) { h.release(); await settle(s); if (card(s).on && card(s).say.indexOf('Loading') === 0) bars.push(barOf()); }
  }
  s.ok(bars.every((b, i) => i === 0 || b >= bars[i - 1]), 'the bar only fills: ' + bars.join(' '));
  s.eq('loaded', s.c.net.loaded, true);
  dropHolds();
});

/* ------------------------------------------------------------------------ 4. shown, then leaves */
step('a load that takes a while: the card leaves as soon as the page is drawn, and the page rises', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.advance(301);   // shown at 0.3 s, and only just
  s.eq('up', [card(s).on, card(s).cls], [true, 'cl']);
  hp.release();
  await settle(s);
  s.eq('the data is in: the page is drawn with the card already leaving, its last step and a full bar on it', [s.c.net.loaded, card(s).cls, card(s).barStyle, s.vals.ui.rootCls], [true, 'cl is-leaving', 'transform: scaleX(1.000)', 'cw cl-rise']);
  s.ok(/^(Opening|Laying out|Finding|Sorting|Scoring|Adding)/.test(card(s).say), 'the last step: ' + card(s).say);
  if (ANNOUNCES) s.eq('the words come with the page', s.c.state.said, ANNOUNCES);
  s.advance(199);
  s.eq('still going at 0.199 s', [card(s).cls, s.vals.ui.rootCls], ['cl is-leaving', 'cw cl-rise']);
  s.advance(1);
  s.eq('gone at 0.2 s, and the rise is over', [card(s).on, s.vals.ui.rootCls], [false, 'cw']);
  dropHolds();
});

step('a load that starts again while the card is leaving: a card of its own, and the rise is over', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.advance(301);
  hp.release();
  await settle(s);
  s.eq('leaving', [card(s).cls, s.vals.ui.rootCls], ['cl is-leaving', 'cw cl-rise']);
  s.advance(100);
  s.ns.LOAD.starting(s.c);
  s.render();
  s.eq('the new one waits its 0.3 s, over a page at rest', [card(s).cls, card(s).say, s.vals.ui.rootCls], ['cl', 'Checking your access', 'cw']);
  s.advance(150);
  s.eq('and the old one’s end isn’t its end', card(s).on, true);
  s.ns.LOAD.done(s.c);
  s.render();
  s.eq('done before it showed: gone at once', [card(s).on, s.vals.ui.rootCls], [false, 'cw']);
  dropHolds();
});

step('its 0.2 s count from the drawing, however long that takes', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.advance(400);
  /* a drawing that takes 0.9 s: the browser says it is done (setState's callback) only then */
  const set0 = s.c.setState, said = [];
  s.c.setState = function (p, cb) { set0.call(this, p, cb ? () => said.push(cb) : undefined); };
  hp.release();
  await settle(s);
  s.c.setState = set0;
  s.eq('one drawing to wait for', said.length, 1);
  s.advance(900);
  s.eq('the card is still on the page', card(s).cls, 'cl is-leaving');
  said.forEach((f) => f());
  s.advance(199);
  s.eq('0.199 s after it', card(s).on, true);
  s.advance(1);
  s.eq('0.2 s after it', card(s).on, false);
  dropHolds();
});

/* ------------------------------------------------------------------------ 5. slow */
step('a slow broker: at 8 s the slow card, the seconds, and Try again starts the load over', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.advance(7999);
  s.eq('loading until 8 s', card(s).cls, 'cl');
  s.advance(1);
  const v = card(s);
  s.eq('the slow card', [v.cls, v.title, v.hasGo, v.hasWait, v.markCls, v.role, v.modal], ['cl is-slow', W.slow, true, true, 'cl-mark is-building is-slow', 'dialog', 'true']);
  s.eq('what it waits on, and for how long', v.wait, 'Waiting on the broker · 8 s');
  s.eq('the body', v.body, 'The broker is slower than usual today. The page opens by itself when the data arrives.');
  s.ok(/is-stalled/.test(v.barCls), 'the bar stalls');
  s.advance(3000);
  s.eq('the seconds count up', card(s).wait, 'Waiting on the broker · 11 s');
  /* Try again while the broker is still stuck: the load starts over, on the same card */
  const n0 = HOLDS.filter((h) => h.started).length;
  const hp2 = hold('GET', '/state/portfolio');
  s.click('Try again', { within: 'load' });
  await settle(s);
  s.eq('a new request', [HOLDS.filter((h) => h.started).length, hp2.started], [n0 + 1, true]);
  s.eq('back to loading, without a second fade-in', [card(s).cls, card(s).title, card(s).hasGo], ['cl no-intro', W.title, false]);
  s.advance(7999);
  s.eq('slow again 8 s after Try again, not before', card(s).cls, 'cl no-intro');
  s.advance(1);
  s.eq('slow again', [card(s).cls, card(s).wait], ['cl is-slow no-intro', 'Waiting on the broker · 8 s']);
  const n = gets('/state/portfolio');
  s.click('Try again', { within: 'load' });
  await settle(s);
  s.eq('the stuck request dropped, the load started over, and it loaded', [gets('/state/portfolio'), s.c.net.loaded], [n + 1, true]);
  s.eq('the card goes (it was on screen: it leaves)', card(s).cls, 'cl is-leaving no-intro');
  s.advance(200);
  s.eq('gone', card(s).on, false);
  hp.release();
  hp2.release();
  await settle(s);
  s.eq('the held answers, if they come now, change nothing', [s.c.net.loaded, card(s).on], [true, false]);
  dropHolds();
});

/* ------------------------------------------------------------------------ 6. the request timeout */
step('a request the broker never answers is given up at 20 s: the failure card, counting down', async () => {
  const s = page({});
  hold('GET', '/state/portfolio');
  s.c.componentDidMount();
  await settle(s);
  s.advance(19999);
  await settle(s);
  s.eq('still waiting at 19.999 s', [card(s).cls, s.c.net.phase], ['cl is-slow', 'loading']);
  s.advance(1);
  await settle(s);
  const v = card(s);
  s.eq('given up as a dropped connection', s.c.net.phase, 'offline');
  s.eq('the card', [v.cls, v.title, v.markCls, v.badgeCls, v.bBang, v.role], ['cl is-failed', W.reach, 'cl-mark is-stopped', 'cl-badge t-warn', true, 'alertdialog']);
  s.eq('what to do, and the page\'s next try', v.body, 'Check your connection. This page tries again in 5 s.');
  s.eq('Details, folded', [v.hasMore, v.moreLabel, v.hasDetail], [true, 'Details', false]);
  s.click('Details', { within: 'load' });
  s.eq('Details open: what the broker said', [card(s).moreLabel, card(s).line, card(s).hint], ['Hide details', 'GET /state/portfolio → no answer in 20 s', 'The broker didn’t answer. It may be restarting, or this device may be offline.']);
  s.advance(2000);
  s.eq('the countdown', card(s).body, 'Check your connection. This page tries again in 3 s.');
  dropHolds();
  const hr = hold('GET', '/state/portfolio');
  s.advance(3000);
  await settle(s);
  s.eq('the page\'s own try: the same card, trying, the logo building', [card(s).cls, card(s).body, card(s).markCls, card(s).trying], ['cl is-failed', 'Check your connection. Trying again now…', 'cl-mark is-building', true]);
  hr.release();
  await settle(s);
  s.eq('and it loaded', s.c.net.loaded, true);
});

/* ------------------------------------------------------------------------ 7. failures */
step('the broker answers with an error: the failure card, Details, Try again now', async () => {
  const s = page({});
  B.once({ method: 'GET', path: '/state/portfolio', status: 503 });
  s.c.componentDidMount();
  await settle(s);
  let v = card(s);
  s.eq('the card', [v.cls, v.title, v.badgeCls, v.body], ['cl is-failed', W.fail, 'cl-badge t-bad', 'The broker answered with an error. This page tries again in 5 s.']);
  s.eq('one button: Try again', [v.showRetry, v.showRetry2, v.showSettings, v.showHub, v.showPlanning], [true, false, false, false, false]);
  s.click('Details', { within: 'load' });
  s.eq('what the broker said', [card(s).line, card(s).hint], ['GET /state/portfolio → 503 unavailable', 'The broker answered with an error. Its log on Railway says why.']);
  s.advance(1000);   // the card has been on screen a while
  B.once({ method: 'GET', path: '/state/portfolio', status: 500 });
  s.click('Try again', { within: 'load' });
  s.eq('trying: the logo builds, the button waits', [card(s).trying, card(s).markCls, card(s).body], [true, 'cl-mark is-building', 'The broker answered with an error. Trying again now…']);
  await settle(s);
  v = card(s);
  s.eq('failed again: the next try is further off', [v.cls, v.trying, v.body], ['cl is-failed', false, 'The broker answered with an error. This page tries again in 10 s.']);
  s.eq('the page\'s own try waits for it', s.ns.NET.info(s.c).retryAt - Date.now(), 10000);
  s.eq('Details stays as it was, with the new answer', [v.moreLabel, v.line], ['Hide details', 'GET /state/portfolio → 500 server error']);
  s.click('Try again', { within: 'load' });
  await settle(s);
  s.eq('loaded on Try again: the card leaves, its last step on it', [s.c.net.loaded, card(s).cls, card(s).barStyle], [true, 'cl is-leaving', 'transform: scaleX(1.000)']);
  s.eq('the countdown is over', s.ns.NET.info(s.c).retryAt, 0);
});

step('the broker turns the request away (4xx): Settings, and Try again', async () => {
  const s = page({});
  B.once({ method: 'GET', path: '/state/portfolio', status: 403 });
  s.c.componentDidMount();
  await settle(s);
  const v = card(s);
  s.eq('the card', [v.title, v.badgeCls, v.body], [W.fail, 'cl-badge t-bad', 'The broker turned the request away (403).' + (SETTINGS ? ' Check the token in Settings.' : '')]);
  s.eq('no countdown: the page doesn\'t try again by itself', s.c.net.retry, null);
  s.eq('the buttons', [v.showRetry2, v.showSettings, v.showRetry], SETTINGS ? [true, true, false] : [false, false, true]);
  s.eq('Details', (s.click('Details', { within: 'load' }), card(s).line), 'GET /state/portfolio → 403 forbidden');
  s.advance(9000);
  s.eq('8 s on, still the failure (never the slow card)', [card(s).cls, card(s).title], ['cl is-failed', W.fail]);
});

step('no token in this browser: the Hub and Settings', async () => {
  const s = page({ token: null });
  s.c.componentDidMount();
  await settle(s);
  const v = card(s);
  s.eq('no request', B.log.filter((x) => /^\/state\//.test(x.path)).length, 0);
  s.eq('the card', [v.cls, v.title, v.badgeCls, v.bInfo, v.hasMore], ['cl is-failed', 'No broker token in this browser yet', 'cl-badge t-info', true, false]);
  s.eq('the body', v.body, SETTINGS ? 'Open ' + W.app + ' from the Hub once, or paste the token in Settings.' : 'Open ' + W.app + ' from the Hub once, and it brings the token.');
  s.eq('the Hub (secondary when Settings is there)', [v.hubSec, v.hubPri, v.showSettings], SETTINGS ? [true, false, true] : [false, true, false]);
  const hub = s.find('Open the Hub', { within: 'load', tag: 'a' });
  s.eq('the Hub opens in a new tab', [hub.attrs.href, hub.attrs.target, hub.attrs.rel], ['https://celadynestaller.github.io/CeladyneHQ/', '_blank', 'noopener']);
  if (!SETTINGS) return;
  s.click('Open settings', { within: 'load' });
  s.eq('the card steps aside for Settings', [card(s).on, s.c.sheet() && s.c.sheet().kind], [false, SETTINGS]);
  /* saving a token loads: the card comes back for the load (and goes at once when it is quick) */
  const hp = hold('GET', '/state/portfolio');
  const p = s.ns.NET.saveToken(s.c, B.token);
  await settle(s);
  s.eq('the card is back for the load, fading in', [card(s).on, card(s).title, card(s).cls], [true, W.title, 'cl']);
  hp.release();
  await p;
  await settle(s);
  s.eq('loaded with the token, the card gone', [s.c.net.loaded, card(s).on], [true, false]);
  dropHolds();
});

step('a refused token (401)', async () => {
  const s = page({ token: 'not-the-token' });
  s.c.componentDidMount();
  await settle(s);
  const v = card(s);
  s.eq('the card', [v.title, v.badgeCls], ['The broker didn’t accept the token', 'cl-badge t-bad']);
  s.eq('the body', v.body, SETTINGS ? 'The token saved in this browser is wrong or was replaced. Paste the current one in Settings.' : 'The token saved in this browser is wrong or was replaced. Open ' + W.app + ' from the Hub again.');
  s.click('Details', { within: 'load' });
  s.ok(/^GET \/(roster|state\/portfolio) → 401 unauthorized$/.test(card(s).line), 'what the broker said: ' + card(s).line);
  s.eq('the usual reason', card(s).hint, 'Usually a broker token mismatch. The token has to match on the broker and in the Hub settings.');
  s.eq('no countdown', [s.c.net.retry, /tries again/.test(v.body)], [null, false]);
});

step('no plan on the broker yet (Planning makes one)', async () => {
  const docs = Object.assign({}, H.SAMPLE.docs);
  delete docs.portfolio;
  const s = page({ docs: docs });
  s.c.componentDidMount();
  await settle(s);
  if (BOARD === 'Plan-A.dc.html') { s.eq('Planning starts a blank plan: no card', [s.c.net.loaded, card(s).on], [true, false]); return; }
  const v = card(s);
  s.eq('the card', [v.title, v.badgeCls, v.body, v.showPlanning], ['There’s no plan on the broker yet', 'cl-badge t-info', 'Planning starts it. Make the plan there first, then come back.', true]);
  s.eq('Open Planning', s.find('Open Planning', { within: 'load', tag: 'a' }).attrs.href, 'Plan-A.dc.html');
});

step('the broker is up and its storage is not: Details says which', async () => {
  const s = page({});
  B.once({ method: 'GET', path: '/state/portfolio', status: 502, body: { detail: { reason: 'storage unavailable', cause: 'JSONBin HTTP 500' } } });
  s.c.componentDidMount();
  await settle(s);
  s.click('Details', { within: 'load' });
  s.eq('what the broker said', [card(s).line, card(s).hint], ['GET /state/portfolio → 502 bad gateway', 'The broker is up, but its storage (JSONBin) didn’t answer.']);
});

/* ------------------------------------------------------------------------ 7b. opened before in this browser (December 27, E-2) */
const asked = () => B.log.filter((x) => x.method === 'GET' && x.id && !x.version).map((x) => x.id);
const KEY = 'rd_docs_' + probe.c.APP;
const stored = () => { try { return JSON.parse(global.window.localStorage.getItem(KEY)); } catch (e) { return null; } };
const idsOf = (s) => s.c.net.plan.docs(H.SAMPLE.docs.portfolio).filter((id) => id !== 'portfolio');
step('a first opening asks for the plan, then for what it lists; the next asks for both at once', async () => {
  const s = page({});
  s.c.componentDidMount();
  await settle(s);
  const ids = idsOf(s);
  s.eq('the first: the plan, then its documents', asked(), ['portfolio'].concat(ids));
  s.eq('their names are kept in this browser, and nothing else', stored(), ids);
  const again = page({ storage: { [KEY]: JSON.stringify(ids) } });
  const hp = hold('GET', '/state/portfolio');
  again.c.componentDidMount();
  await settle(again);
  s.eq('the next: every document is on its way before the plan has answered', [asked().concat('portfolio').sort(), again.c.net.loaded, card(again).on], [ids.concat('portfolio').sort(), false, true]);
  hp.release();
  await settle(again);
  s.eq('each asked for once', asked().sort(), ids.concat('portfolio').sort());
  s.eq('the same page', [again.c.net.loaded, card(again).on, Object.keys(again.c.net.reg).sort()], [true, false, Object.keys(s.c.net.reg).sort()]);
  s.ok(Object.keys(again.c.net.reg).every((id) => again.c.net.reg[id].base === s.c.net.reg[id].base), 'with the same documents in it');
  dropHolds();
});

step('the plan has changed since: what it added is asked for after it, what it dropped is let go', async () => {
  const s0 = page({});
  s0.c.componentDidMount();
  await settle(s0);
  const ids = idsOf(s0), added = ids[ids.length - 1], s = page({ storage: { [KEY]: JSON.stringify(ids.slice(0, -1).concat('EXEC-DIV-GONE')) } });
  s.c.componentDidMount();
  await settle(s);
  s.eq('asked for', [asked().slice(-1), asked().filter((x) => x === 'EXEC-DIV-GONE').length, asked().length], [[added], 1, ids.length + 2]);
  s.eq('the page has what the plan lists, and nothing more', [s.c.net.loaded, Object.keys(s.c.net.reg).sort(), !!(s.c.D.docs || {})['EXEC-DIV-GONE']], [true, ids.concat('portfolio').sort(), false]);
  s.eq('the new list is kept', stored(), ids);
});

step('what this browser holds is no use, or it holds nothing: the page opens as it did before', async () => {
  const many0 = page({});
  many0.c.componentDidMount();
  await settle(many0);
  for (const junk of ['', 'x', '{}', '"EXEC-DIV-FC"', '[null, 3, "", "portfolio", "portfolio"]']) {
    const s = page({ storage: { [KEY]: junk } });
    s.c.componentDidMount();
    await settle(s);
    s.eq('kept: ' + (junk || 'nothing'), [asked(), s.c.net.loaded], [['portfolio'].concat(idsOf(s)), true]);
  }
  const twice = page({ storage: { [KEY]: JSON.stringify(idsOf(many0).concat(idsOf(many0))) } });
  twice.c.componentDidMount();
  await settle(twice);
  many0.eq('kept twice: asked for once', asked().sort(), idsOf(many0).concat('portfolio').sort());
  const many = page({ storage: { [KEY]: JSON.stringify(Array.from({ length: 60 }, (x, i) => 'EXEC-DIV-X' + i)) } });
  many.c.componentDidMount();
  await settle(many);
  many.ok(asked().filter((x) => /^EXEC-DIV-X/.test(x)).length === 40 && many.c.net.loaded, '40 names at most: ' + asked().length);
  const s = page({});
  global.window.localStorage.setItem = () => { throw new Error('storage blocked'); };
  s.c.componentDidMount();
  await settle(s);
  s.eq('a browser that keeps nothing', [asked(), s.c.net.loaded], [['portfolio'].concat(idsOf(s)), true]);
});

step('one of them fails: the failure card as before, and the next try loads', async () => {
  const s0 = page({});
  s0.c.componentDidMount();
  await settle(s0);
  const ids = idsOf(s0), s = page({ storage: { [KEY]: JSON.stringify(ids) } });
  B.once({ method: 'GET', path: '/state/' + ids[0], status: 503 });
  s.c.componentDidMount();
  await settle(s);
  s.eq('failed', [s.c.net.loaded, card(s).cls], [false, 'cl is-failed']);
  s.advance(5000);
  await settle(s);
  s.eq('loaded', s.c.net.loaded, true);
  /* a refused token stops the load at the roster, whatever else is on its way */
  const bad = page({ token: 'not-the-token', storage: { [KEY]: JSON.stringify(ids) } });
  bad.c.componentDidMount();
  await settle(bad);
  s.eq('a refused token', [bad.c.net.loaded, card(bad).title], [false, 'The broker didn’t accept the token']);
});

step('the person’s own settings: in the first drawing when they are in by then, and never waited for', async () => {
  const s = page({ hub: 'corey@celadyne.com', role: 'cto' });
  B.prefs['corey@celadyne.com'] = { kbDone: {}, planning: { ganttYears: { from: 2025, to: 2031 } } };
  const pulls = () => B.log.filter((x) => x.method === 'GET' && x.path === '/prefs/corey@celadyne.com').length;
  /* what each drawing in a browser finds: the page loaded, the settings in. React draws once for all the changes of
     one turn, after what was already waiting to go on (standalone/runtime.js) */
  const found = [];
  let due = false;
  const set = s.c.setState;
  s.c.setState = function (p, cb) {
    set.call(this, p, cb);
    if (due) return;
    due = true;
    setImmediate(() => { due = false; found.push([!!(s.c.net && s.c.net.loaded), !!(s.c.net && s.c.net.prefsReady)]); });
  };
  s.c.componentDidMount();
  await settle(s);
  if (!s.c.net.plan.prefs) { s.eq('this app reads none', pulls(), 0); return; }
  s.eq('in time: there with the first drawing, asked for once', [found.find((x) => x[0]), s.c.D.prefs.planning, pulls()], [[true, true], { ganttYears: { from: 2025, to: 2031 } }, 1]);
  /* the same again, as on every return to the tab: nothing to draw */
  const rev = s.c.state.rev;
  await s.ns.NET.pullPrefs(s.c);
  s.eq('the same settings again: not a drawing', [pulls(), s.c.state.rev], [2, rev]);
  B.prefs['corey@celadyne.com'] = { kbDone: {}, planning: { ganttYears: { from: 2026, to: 2030 } } };
  await s.ns.NET.pullPrefs(s.c);
  s.eq('new ones: drawn', [s.c.state.rev, s.c.D.prefs.planning.ganttYears.to], [rev + 1, 2030]);
  /* late: the page doesn't wait, and takes them in when they come, without asking twice */
  const late = page({ hub: 'corey@celadyne.com', role: 'cto' });
  B.prefs['corey@celadyne.com'] = { kbDone: {}, planning: { ganttYears: { from: 2025, to: 2031 } } };
  const h = hold('GET', '/prefs/corey@celadyne.com');
  late.c.componentDidMount();
  await settle(late);
  s.eq('late: the page is there without them', [late.c.net.loaded, card(late).on, late.c.net.prefsReady], [true, false, false]);
  h.release();
  await settle(late);
  s.eq('and takes them in when they come', [late.c.net.prefsReady, late.c.D.prefs.planning, pulls()], [true, { ganttYears: { from: 2025, to: 2031 } }, 1]);
  dropHolds();
  /* none kept yet, and late: that is news too, once */
  const bare = page({ hub: 'corey@celadyne.com', role: 'cto' });
  const h2 = hold('GET', '/prefs/corey@celadyne.com');
  bare.c.componentDidMount();
  await settle(bare);
  const r0 = bare.c.state.rev;
  h2.release();
  await settle(bare);
  s.eq('none kept, and late: drawn once for knowing it', [bare.c.net.prefsReady, bare.c.state.rev], [true, r0 + 1]);
  dropHolds();
  /* not there at all, and known before the plan is in: asked for again on the next return to the tab, as before */
  const none = page({ hub: 'corey@celadyne.com', role: 'cto' });
  B.once({ method: 'GET', path: '/prefs/corey@celadyne.com', status: 500 });
  const h3 = hold('GET', '/state/portfolio');
  none.c.componentDidMount();
  await settle(none);
  h3.release();
  await settle(none);
  s.eq('the broker can’t say: the page is there', [none.c.net.loaded, card(none).on, none.c.net.prefsReady], [true, false, false]);
  dropHolds();
  /* another person signed in while the page was on its way: theirs, not the first one's */
  const two = page({ hub: 'corey@celadyne.com', role: 'cto' });
  B.prefs['dana@celadyne.com'] = { kbDone: {}, planning: { ganttYears: { from: 2027, to: 2028 } } };
  const h4 = hold('GET', '/state/portfolio');
  two.c.componentDidMount();
  await settle(two);
  two.c._hub = { email: 'dana@celadyne.com', orgRole: 'lead' };
  h4.release();
  await settle(two);
  s.eq('another person by then: theirs', [two.c.viewer().email, (two.c.D.prefs.planning || { ganttYears: {} }).ganttYears.from], ['dana@celadyne.com', 2027]);
  dropHolds();
});

/* ------------------------------------------------------------------------ 8. once the page has data */
step('a load someone asks for: the logo builds and the top bar says so; no card', async () => {
  const s = page({});
  s.c.componentDidMount();
  await settle(s);
  const hp = hold('GET', '/state/portfolio');
  const p = s.ns.NET.reload(s.c);
  await settle(s);
  s.eq('updating', [card(s).on, s.vals.ui.logoCls, s.vals.ui.isUpdating, s.vals.ui.updating], [false, 'brand-mark logo is-building', true, W.updating]);
  if (BOARD !== 'Usage-A.dc.html') s.ok(s.has(W.updating), 'drawn: ' + W.updating);   // Usage has no save indicator, and no load to ask for
  hp.release();
  await p;
  await settle(s);
  s.eq('done', [s.vals.ui.logoCls, s.vals.ui.isUpdating, s.vals.ui.notUpdating], ['brand-mark logo', false, true]);
  s.eq('nothing said (a later load is the app\'s own business)', s.c._clSaid || '', '');
  dropHolds();
});

step('offline once loaded: the banner counts down to the next check, Try now checks at once', async () => {
  const s = page({});
  s.c.componentDidMount();
  await settle(s);
  /* the next check finds the broker gone */
  const doc = Object.keys(s.c.net.reg)[0];
  B.once({ method: 'GET', path: '/state/' + doc + '/version', offline: true });
  await s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('offline', s.c.net.offline, true);
  s.eq('the next check', s.vals.ui.offlineNext, 'Checking again in 25 s');
  s.advance(7000);
  s.eq('counting down', s.vals.ui.offlineNext, 'Checking again in 18 s');
  s.eq('NET.info says when', [s.ns.NET.info(s.c).nextCheck > Date.now(), s.ns.NET.info(s.c).checking], [true, false]);
  /* Try now finds it still gone: the next check is 25 s from now */
  B.once({ method: 'GET', path: '/state/' + doc + '/version', offline: true });
  await s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('still offline, the next check 25 s on', [s.c.net.offline, s.vals.ui.offlineNext], [true, 'Checking again in 25 s']);
  s.advance(7000);
  /* Try now: the logo builds while it checks */
  const hv = hold('GET', '/state/' + doc + '/version');
  const p = s.ns.NET.poll(s.c);
  await settle(s);
  s.eq('checking', [s.vals.ui.offlineNext, s.vals.ui.logoCls, s.ns.NET.info(s.c).checking], ['Checking now…', 'brand-mark logo is-building', true]);
  hv.release();
  await p;
  await settle(s);
  s.eq('back online', [s.c.net.offline, s.vals.ui.offlineNext, s.vals.ui.logoCls], [false, '', 'brand-mark logo']);
  dropHolds();
});

/* ------------------------------------------------------------------------ 9. storage doesn't take a save (December 27, E-1) */
const writes = (s) => Object.keys(s.c.net.reg).find((id) => s.c.net.reg[id].writable);
const touch = (s, id, v) => s.c.mutate((D) => { const o = id === 'portfolio' ? D.portfolio : id === 'orders' ? D.orders : (D.docs || {})[id] || (D.spec || {})[id]; o.zzNote = v; });
const no = (o) => ({ detail: Object.assign({ reason: 'storage write failed', doc: 'x', cause: 'JSONBin timed out', message: '', refused: false, bytes: 400000, limit: 1000000 }, o) });
const save1 = async (s) => { s.advance(700); await settle(s); };
const poll = async (s) => { await s.ns.NET.poll(s.c); await settle(s); };
const notes = (s) => (s.vals.ui.notices || []);
step('storage doesn’t answer a save: said beside Save, a message from the second time on, gone once it is saved', async () => {
  const s = page({ hub: 'corey@celadyne.com', role: 'cto' });
  s.c.componentDidMount();
  await settle(s);
  const id = writes(s);
  if (!id) return;   // Usage writes nothing
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no() });
  touch(s, id, 1);
  await save1(s);
  s.eq('not offline: the save didn’t go in', [s.c.net.offline, s.c.state.sim.offline, s.c.state.save.state, s.vals.ui.saveText, s.vals.ui.saveTone], [false, false, 'error', 'Not saved yet: storage didn’t answer', 't-bad']);
  s.eq('once mostly passes: no message yet', notes(s).length, 0);
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no() });
  await poll(s);
  const n = notes(s)[0] || { lines: [{}] };
  s.eq('the next check tries it again, and then a message stays', [B.puts(id).length, notes(s).length, n.title, n.lines[0].text], [2, 1, 'Your last change isn’t saved yet', 'The broker is up, but its storage (JSONBin) isn’t answering.']);
  s.eq('which says where, and what to do', [n.lines[0].where, n.lines[0].label, n.foot], [id === 'portfolio' ? 'The plan' : id === 'orders' ? 'The orders' : ((H.SAMPLE.docs.portfolio.divisions.find((d) => id.slice(-d.id.length) === d.id) || {}).name || '') + (/^SPEC/.test(id) ? ' in Product spec' : ''), 'Try now', 'It’s still on this page, so keep it open. The page tries again every 25 seconds.']);
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no() });
  await poll(s);
  s.eq('again: the same message, not another', notes(s).length, 1);
  s.click('Try now', { within: 'Your last change isn’t saved yet' });
  await settle(s);
  s.eq('Try now: saved, and the message is gone', [s.c.state.save.state, notes(s).length, (B.doc(id) || {}).zzNote], ['saved', 0, 1]);
  s.eq('nothing is left to say', s.c.net.stuck, null);
});

step('storage turns a save away: said at once, with the size when that is why', async () => {
  const s = page({ hub: 'corey@celadyne.com', role: 'cto' });
  s.c.componentDidMount();
  await settle(s);
  const id = writes(s);
  if (!id) return;
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 413', bytes: 1011200 }) });
  touch(s, id, 1);
  await save1(s);
  s.eq('beside Save', s.vals.ui.saveText, 'Not saved: storage refused it');
  s.eq('the message, at once', (notes(s)[0] || { lines: [{}] }).lines[0].text, 'It’s too large for the broker’s storage: 1,012 KB, and storage takes 1,000. Deleting what it no longer needs makes room.');
  /* closed: it isn't said again while it goes on */
  s.click('Close', { within: 'Your last change isn’t saved yet' });
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 413', bytes: 1011200 }) });
  await poll(s);
  s.eq('closed stays closed', [notes(s).length, s.vals.ui.saveText], [0, 'Not saved: storage refused it']);
  await poll(s);
  s.eq('saved', s.c.state.save.state, 'saved');
  /* it didn't answer, and then says no: the message says so too */
  for (let i = 0; i < 2; i++) { B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no() }); if (!i) { touch(s, id, 5); await save1(s); } else await poll(s); }
  s.eq('not answering', [notes(s).length, notes(s)[0].lines[0].text], [1, 'The broker is up, but its storage (JSONBin) isn’t answering.']);
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 413', bytes: 1011200 }) });
  await poll(s);
  s.eq('then too large: one message, the new one', [notes(s).length, /^It’s too large/.test(notes(s)[0].lines[0].text), s.vals.ui.saveText], [1, true, 'Not saved: storage refused it']);
  await poll(s);
  s.eq('and gone once it is saved', [notes(s).length, s.c.state.save.state], [0, 'saved']);
  /* and the next time it is new again; for another reason, in other words */
  B.once({ method: 'PUT', path: '/state/' + id, status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 403' }) });
  touch(s, id, 2);
  await save1(s);
  s.eq('for another reason', (notes(s)[0] || { lines: [{}] }).lines[0].text, 'The broker’s storage (JSONBin) turned the save away. The broker’s log on Railway says why.');
  await poll(s);
});

step('two documents, one of which storage turns away: the other saves, and the message stays with the one that didn’t', async () => {
  const s = page({ hub: 'corey@celadyne.com', role: 'cto' });
  s.c.componentDidMount();
  await settle(s);
  const ids = Object.keys(s.c.net.reg).filter((id) => s.c.net.reg[id].writable);
  if (ids.length < 2) return;
  touch(s, ids[0], 1); touch(s, ids[1], 1);
  B.once({ method: 'PUT', path: '/state/' + ids[1], status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 403' }) });
  await save1(s);
  const n = notes(s)[0], where = n && n.lines[0].where;
  s.eq('one saved, one not', [B.puts(ids[0]).length, notes(s).length, s.c.state.save.state], [1, 1, 'error']);
  touch(s, ids[0], 2);
  B.once({ method: 'PUT', path: '/state/' + ids[1], status: 502, body: no({ refused: true, cause: 'JSONBin HTTP 403' }) });
  await save1(s);
  s.eq('the first saves again: the same message, about the other', [B.doc(ids[0]).zzNote, notes(s).map((x) => [x.k, x.lines[0].where])], [2, [[n.k, where]]]);
  await poll(s);
  s.eq('then that one too', [notes(s).length, B.doc(ids[1]).zzNote], [0, 1]);
});

step('no answer from the broker itself is still being offline, and storage that can’t be read is not', async () => {
  const s = page({ hub: 'corey@celadyne.com', role: 'cto' });
  s.c.componentDidMount();
  await settle(s);
  const id = writes(s), any = Object.keys(s.c.net.reg)[0];
  B.once({ method: 'GET', path: '/state/' + any + '/version', status: 502, body: { detail: { reason: 'storage unavailable', cause: 'JSONBin HTTP 500' } } });
  await poll(s);
  s.eq('the broker answered: online, and the other documents were looked at', [s.c.net.offline, B.log.filter((x) => x.version).length], [false, Object.keys(s.c.net.reg).length]);
  B.once({ method: 'GET', path: '/state/' + any + '/version', status: 502, body: '<html>Bad gateway</html>' });
  await poll(s);
  s.eq('Railway’s own 502, with the broker down: offline', s.c.net.offline, true);
  await poll(s);
  s.eq('back', s.c.net.offline, false);
  if (!id) return;
  B.once({ method: 'PUT', path: '/state/' + id, status: 502 });
  touch(s, id, 1);
  await save1(s);
  s.eq('a save that met it: offline, as before', [s.c.net.offline, s.c.state.save.state], [true, 'offline']);
});

step('saves keep waiting: only reads time out', async () => {
  const s = page({});
  s.c.componentDidMount();
  await settle(s);
  let state = 'pending';
  const doc = Object.keys(s.c.net.reg)[0];
  const hw = hold('PUT', '/state/' + doc);
  s.ns.NET.put(s.c, doc, JSON.parse(s.c.net.reg[doc].base || '{}')).then(() => { state = 'saved'; }, (e) => { state = e && e.timeout ? 'timed out' : 'failed'; });
  await settle(s);
  s.advance(25000);
  await settle(s);
  s.eq('a write is never given up on', [hw.started, state], [true, 'pending']);
  hw.release();
  await settle(s);
  s.eq('it lands when the broker answers', state, 'saved');
  dropHolds();
});

/* ------------------------------------------------------------------------ 9. the words */
step('what the broker said, for each answer', async () => {
  const D = L().detail;
  s0Eq('a 502', D('fail', 502, { method: 'GET', path: '/state/EXEC-DIV-EL' }).line, 'GET /state/EXEC-DIV-EL → 502 bad gateway');
  s0Eq('a 429', D('fail', 429, { method: 'GET', path: '/roster' }).line, 'GET /roster → 429 too many requests');
  s0Eq('an answer with no code', D('fail', null, {}).line, 'GET /state/portfolio → error');
  s0Eq('a 418: the code alone, no reason', [D('fail', 418, { path: '/state/x' }).line, D('fail', 418, { path: '/state/x' }).hint], ['GET /state/x → 418', '']);
  s0Eq('no token: nothing to show', D('notoken').line, '');
  s0Eq('a dropped connection', D('offline', null, { method: 'GET', path: '/roster', offline: true }).line, 'GET /roster → no answer');
});
function s0Eq(label, got, want) { S0.eq(label, got, want); }

if (require.main === module) {
  (async function run() {
    for (const [label, fn] of STEPS) {
      dropHolds();
      try { await fn(); } catch (e) { S0.ok(false, 'step "' + label + '": ' + String((e && e.stack) || e).split('\n').slice(0, 6).join('\n     ')); }
    }
    S0.eq('no request ever left for another address', B.foreign, []);
    done();
  })();
}

/* The loading display on every live board (December 17, 2026; kit/load.js, kit/part-load.html, kit/net.js,
   claude/loading-display.md). Corey's picks: W-1 A the Hub's card in every app, W-2 A Build, W-3 B the logo at the
   top left builds and "Updating …" shows in the top bar, W-4 A the Hub's failure card with a countdown and Details
   for anyone, W-5 A the slow card at 8 s with Try again (and a request timeout), W-6 B a fade under Reduce motion;
   the Celadyne logo at the top left of every app; a problem once the page has data stays a banner, with the next
   check and Try now.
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
step('a load that takes a while: the card stays 0.6 s once shown, then leaves as the page rises', async () => {
  const s = page({});
  const hp = hold('GET', '/state/portfolio');
  const t0 = Date.now();
  s.c.componentDidMount();
  await settle(s);
  s.advance(400);   // shown at 0.3 s
  hp.release();
  await settle(s);
  s.eq('the data is in: the last step, a full bar, still up', [s.c.net.loaded, card(s).on, card(s).barStyle, card(s).cls], [true, true, 'transform: scaleX(1.000)', 'cl']);
  s.ok(/^(Opening|Laying out|Finding|Sorting|Scoring|Adding)/.test(card(s).say), 'the last step: ' + card(s).say);
  if (ANNOUNCES) s.eq('the words wait for the card', s.c.state.said, '');
  s.advance(t0 + 300 + 600 - Date.now() - 1);
  s.eq('not yet at 0.9 s', card(s).cls, 'cl');
  s.advance(1);
  s.eq('leaving at 0.9 s: clicks go through, the page rises', [card(s).cls, s.vals.ui.rootCls], ['cl is-leaving', 'cw cl-rise']);
  if (ANNOUNCES) s.eq('and the words come now', s.c.state.said, ANNOUNCES);
  s.advance(480);
  s.eq('gone 0.48 s later', card(s).on, false);
  s.advance(1400);
  s.eq('the rise ends', s.vals.ui.rootCls, 'cw');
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
  s.eq('the card goes (it was on screen: it leaves)', card(s).on, true);
  s.flush(0);
  s.advance(480);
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
  s.eq('loaded on Try again: the last step, then the card leaves', [s.c.net.loaded, card(s).cls, card(s).barStyle], [true, 'cl', 'transform: scaleX(1.000)']);
  s.flush(0);
  s.eq('the card leaves', card(s).cls, 'cl is-leaving');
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

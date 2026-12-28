#!/usr/bin/env node
/* ============================================================================
   e2e.js: the seven built pages (the six apps and the Usage page), and the six apps' practice copies (practice/, help's
   patch 2), against the REAL broker on this machine (JSONBin
   faked by fakebin.py; usage kept in a temporary SQLite file), in headless Chromium. Nothing leaves the machine: the broker refuses non-loopback hosts and the pages'
   external requests are answered locally or blocked (lib.js).

     python build.py                                   (repo root: the seven pages)
     node calm/test/live/e2e.js [--pages DIR] [--only WORD] [--skip WORD] [--steps N] [--trial] [--portal DIR] [--hub DIR]

   --pages   where planning_app.html, execution_app.html, sales_app.html, product_designer.html, my_projects.html,
             orders_app.html and usage_app.html are, with practice/ beside them
             (default: the repo root, where build.py writes them)
   --only    run the sections whose title contains WORD (e.g. --only Sales)
   --skip    leave out the sections whose title contains WORD (e.g. --skip mapped: all but the real-snapshot rehearsal)
   --steps   random-walk length per page (default 150)
   --trial   leave the broker's rules on trial (who may change what, December 22), as on the day it is deployed; without
             it they are on from the start, so a page that offers what the broker would turn down fails
   --portal  the Analysis Portal's analysis-portal-lite folder (or RD_PORTAL_DIR), for the "Analysis Portal" section:
             its real server, run by portal_up.py, passing its page's counts on to this run's broker; skipped
             without it (the portal's Python packages are needed then)
   --hub     the folder with the Hub's index.html (or RD_HUB_DIR), for the "Hub" section: the page itself, served with
             its broker address pointed at this run's broker, signing in and saving through /hub/*; skipped without it
   RD_OLD_EXEC_APP=<file>   an execution_app.html from before the Calm patch, for the "old tab" section
                            (git show cfcbc3f:execution_app.html > old.html); skipped without it
   OLD_BROKER_DIR=<dir>     a broker/ folder from before the patch, for the "pages first" section; skipped
                            without it

   Needs Python 3 with broker/requirements.txt (fastapi, uvicorn, and quickjs-ng for the nights' scores), Node, and
   Playwright with Chromium.
   Ends with "N passed, M failed".
   ========================================================================== */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const http = require('http');
const zlib = require('zlib');
const live = require('./lib');
const { T } = live;

const ARGS = process.argv.slice(2);
const arg = (name, dflt) => { const i = ARGS.indexOf(name); return i >= 0 && ARGS[i + 1] ? ARGS[i + 1] : dflt; };
const REPO = path.resolve(__dirname, '..', '..', '..');
const PAGES = path.resolve(arg('--pages', REPO));
const ONLY = arg('--only', '');
const SKIP = arg('--skip', '');
const STEPS = Number(arg('--steps', 150));
const FILES = { planning: 'planning_app.html', execution: 'execution_app.html', sales: 'sales_app.html', spec: 'product_designer.html', mine: 'my_projects.html', orders: 'orders_app.html', usage: 'usage_app.html' };
/* the broker of this run keeps usage (November 30) in a temporary SQLite file and opens it with this key */
const USAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-e2e-usage-'));
const USAGE_KEY = 'e2e-usage-key';
/* and its nightly backups (December 22) beside it, as on the volume Railway gives it. Last night's and an older night's are
   there from the start, kept by the broker's own code and scored by it (December 23): a night with its copy is what every
   page finds on any day, and the nightly run has nothing to read while a section counts what is asked of JSONBin */
const BACKUPS = path.join(USAGE_DIR, 'backups');
const PYTHON = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
function keepNights(nights) {
  execFileSync(PYTHON, ['-B', '-c',
    'import json, sys, time\nsys.path.insert(0, sys.argv[1])\nimport backup_store as b\nfor n in json.load(sys.stdin): b.write("night", n["docs"], time.time() - 86400 * n["ago"], roster=n["roster"])\nimport score_routes\nscore_routes.tick()', path.join(REPO, 'broker')],
  { env: Object.assign({}, process.env, { BACKUP_DIR: BACKUPS, SCORES_DB: path.join(USAGE_DIR, 'scores.db'), BROKER_TOKEN: 'test-token' }), input: JSON.stringify(nights) });
}
async function firstNights() {
  const now = {}, roster = (await broker.api('/roster')).body;
  for (const n of Object.keys((await broker.config()).docs)) { const d = await broker.get(n).catch(() => null); if (d && d.doc) now[n] = d; }
  const old = live.clone(now), P = old.portfolio.doc;
  P.milestones[0].plannedDate -= 7;
  P.initiatives.push(Object.assign(live.clone(P.initiatives[0]), { id: 'INIT-OLD-1', name: 'Second-source ionomer', order: 99 }));
  old['EXEC-DIV-EL'].doc.keyResults.find((k) => k.trackingType === 'percentage').progress = 5;
  ['portfolio', 'EXEC-DIV-EL'].forEach((n) => { old[n].version = 0; });
  keepNights([{ ago: 1, docs: old, roster: roster }, { ago: 0, docs: now, roster: roster }]);
}
async function rulesOn(on) {
  const r = await broker.api('/activity/rules', { method: 'POST', body: { on: on }, headers: broker.signed() });
  if (r.status !== 200 || r.body.on !== on) throw new Error('POST /activity/rules -> ' + r.status + ' ' + r.text.slice(0, 200));
}
const CTO = { email: 'corey@celadyne.com', orgRole: 'cto' };
const LEAD = { email: 'toru@celadyne.com', orgRole: 'lead' };
const IC = { email: 'maya@celadyne.com', orgRole: 'ic' };
const PRIYA = { email: 'priya@celadyne.com', orgRole: 'ic' };
/* what each app may write (LIVE.md) */
const WRITES = {
  /* Planning: the portfolio; the Orders document only when a product's type switches to Varies by model (December 7); a
     division's document only for the plan lock's versions (December 8: the "Plan lock" section checks what they hold) */
  planning: (p) => p === '/state/portfolio' || p === '/state/orders' || /^\/state\/(EXEC|BIZ)-/.test(p),
  /* the shared Orders document (November 9): Sales, Execution and My Projects write it */
  execution: (p) => p === '/state/portfolio' || p === '/state/orders' || /^\/state\/EXEC-/.test(p),
  sales: (p) => p === '/state/portfolio' || p === '/state/orders' || /^\/state\/BIZ-/.test(p),
  spec: (p) => p === '/state/portfolio' || /^\/state\/SPEC-/.test(p),
  /* My Projects: readings, progress and steps go to the objective's own document, of either app; never the portfolio */
  mine: (p) => p === '/state/orders' || /^\/state\/(EXEC|BIZ)-/.test(p),
  /* Orders (November 15): the Orders document, and Execution's when an order's change passes a gate; never the portfolio */
  orders: (p) => p === '/state/orders' || /^\/state\/EXEC-/.test(p),
  /* the Usage page (November 30) reads the documents and never writes one */
  usage: () => false
};
/* the browser logs every non-2xx answer as a console error; these are the ones a scenario provokes on purpose */
const PROVOKED = /Failed to load resource: the server responded with a status of (412|426|401|502|503)/;

let broker, site, browser;
const waitText = (r, t, ms) => r.page.waitForFunction((s) => document.body && document.body.innerText.includes(s), t, { timeout: ms || 20000 });
const has = async (r, t) => (await r.text()).includes(t);
const puts = (r, from) => r.log.broker.slice(from || 0).filter((x) => x.method === 'PUT');
const stateWrites = (r, from) => r.log.broker.slice(from || 0).filter((x) => x.method !== 'GET' && /^\/state\//.test(x.path));
const clean = (r, extra) => r.unexpected().filter((e) => !(extra && extra.test(e)));
async function page(file, opts) {
  return live.open(browser, site.url(file), Object.assign({ hubSession: CTO }, opts || {}));
}
async function section(title, fn) {
  if (ONLY && title.toLowerCase().indexOf(ONLY.toLowerCase()) < 0) return;
  if (SKIP && title.toLowerCase().indexOf(SKIP.toLowerCase()) >= 0) return;
  T.section(title);
  try {
    await broker.recover();
    await broker.reset();
    await fn();
  } catch (e) {
    T.ok(false, title + ': crashed: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e));
  }
}

/* a random walk of real clicks, typing and choices that never leaves the page (test/browser_lib.js), minus
   the broker token field, which would only lock the page out */
async function walk(p, steps, seed, skip) {
  let x = seed;
  const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const VALUES = ['', '1', '42', '2026-11-05', 'abc', '75', 'Renamed item', '2027Q1', '-3', '0.5'];
  let acted = 0;
  for (let i = 0; i < steps; i++) {
    const n = await p.evaluate((skipSrc) => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
      const all = Array.from(document.querySelectorAll('button, a[href], input, select, textarea'));
      const menu = Array.from(document.querySelectorAll('.scrim')).some(vis);   // an open menu covers the page, what is off the screen too (December 23)
      const reachable = (el) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return !menu;
        const top = document.elementFromPoint(cx, cy);
        if (!top) return false;
        if (top === el || el.contains(top) || top.contains(el)) return true;
        const lab = el.closest('label');
        return !!lab && lab.contains(top);
      };
      const modals = Array.from(document.querySelectorAll('[aria-modal="true"]')).filter(vis);
      const top = modals.length ? modals[modals.length - 1] : null;
      const list = all.filter((el) => {
        if (!vis(el) || el.disabled) return false;
        if (top && !top.contains(el) && !(el.matches('.sheet-scrim, .scrim') && el.closest('.cw'))) return false;
        if (el.tagName === 'A') { const h = el.getAttribute('href') || ''; if (!h.startsWith('#')) return false; }
        if (el.tagName === 'INPUT' && (el.type === 'file' || el.type === 'hidden' || el.type === 'password')) return false;
        const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).toLowerCase();
        if (/token|open (this|with these) (link|parameters)/.test(label)) return false;
        if (skipSrc && new RegExp(skipSrc).test(label)) return false;
        return reachable(el);
      });
      document.querySelectorAll('[data-walk]').forEach((el) => el.removeAttribute('data-walk'));
      list.forEach((el, i) => el.setAttribute('data-walk', String(i)));
      return list.length;
    }, skip ? skip.source : '');
    if (!n) break;
    const el = p.locator('[data-walk="' + Math.floor(rand() * n) + '"]');
    try {
      const info = await el.evaluate((e) => ({ tag: e.tagName, type: e.type || '' }));
      if (rand() < 0.06) await p.keyboard.press('Escape');
      else if (info.tag === 'SELECT') {
        const vals = await el.evaluate((e) => Array.from(e.options).map((o) => o.value));
        if (vals.length) await el.selectOption(vals[Math.floor(rand() * vals.length)], { timeout: 600 });
      } else if (info.tag === 'TEXTAREA' || (info.tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color'].includes(info.type))) {
        const v = VALUES[Math.floor(rand() * VALUES.length)];
        await el.fill(info.type === 'date' ? '2026-11-05' : info.type === 'number' ? String(Math.floor(rand() * 100)) : v, { timeout: 600 });
        if (rand() < 0.4) await el.press('Enter', { timeout: 600 });
      } else await el.click({ timeout: 600 });
      acted++;
    } catch (e) { /* covered by a panel or gone after a re-render: pick again */ }
    if (rand() < 0.05) await p.waitForTimeout(400);
  }
  return acted;
}
/* every unsaved change reaches the broker: the page says Saved and has nothing pending */
async function settled(r) {
  await r.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await r.page.waitForTimeout(3200);
}

const SECTIONS = [];
const add = (title, fn) => SECTIONS.push([title, fn]);

/* ---------------------------------------------------------------------------------------------- loads */
/* a measure over the orders, where the sheet lists it (November 14, row 7): its track, then its amount and stage, or its
   name in the track's list */
async function pickMeasure(ed, track, amount, stage, name) {
  await ed.locator('[data-k="pull-tracks"]').getByRole('radio', { name: new RegExp('^' + track) }).click();
  if (amount) await ed.locator('[data-k="pull-amount"]').getByRole('button', { name: amount, exact: true }).click();
  if (stage) await ed.locator('[data-k="pull-stage"]').getByRole('button', { name: stage, exact: true }).click();
  if (name) await ed.locator('[data-k="pull-mlist"]').getByRole('radio', { name: new RegExp('^' + name) }).click();
}

add('Every page loads from the broker and writes nothing on load', async () => {
  const want = {
    /* every page reads the shared Orders document too (November 9; Product spec since December 21); Planning asks how the
       nightly backups stand, for the CTO and the CEO (December 22) */
    planning: ['/roster', '/state/portfolio', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/orders', '/backups'],
    /* Execution and Sales read each other's documents too (October 19: a pulled KPI reaches any objective) */
    execution: ['/roster', '/state/portfolio', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/orders'],
    sales: ['/roster', '/state/portfolio', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/orders'],
    /* Product spec: the specifications, and Execution's documents to read (December 4: readings that come up from key
       results and gates reach the products and models), Sales' and the Orders document (December 21: a KPI fed by them) */
    spec: ['/roster', '/state/portfolio', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/orders'],
    /* My Projects: every division's document of both apps (objectives from anywhere), and the specifications */
    mine: ['/roster', '/state/portfolio', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/orders'],
    /* Orders (November 15): every division's document, the specifications (Add order's Product spec check) and the Orders document */
    orders: ['/roster', '/state/portfolio', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/SPEC-DIV-FC', '/state/SPEC-DIV-EL', '/state/orders'],
    /* Usage (November 30): the roster, every division's document of both apps and Orders, for its figures from the
       documents; nothing of usage without its key */
    usage: ['/roster', '/state/portfolio', '/state/EXEC-DIV-FC', '/state/EXEC-DIV-EL', '/state/BIZ-DIV-BD', '/state/BIZ-DIV-PT', '/state/orders']
  };
  /* who is signed in, as the broker has it (all but Usage), and who changed what is on screen last (December 22) */
  Object.keys(want).forEach((app) => { if (app !== 'usage') want[app].push('/who'); });
  ['execution', 'sales', 'mine'].forEach((app) => want[app].push('/activity/last'));
  ['planning', 'execution', 'sales', 'mine'].forEach((app) => want[app].push('/scores'));   // every score as each night ended (December 23)
  for (const app of Object.keys(FILES)) {
    const r = await page(FILES[app]);
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(3500);
    const reads = r.log.broker.filter((x) => x.method === 'GET' && !/\/version$|^\/prefs\//.test(x.path)).map((x) => x.path);
    T.eq(app + ': read the documents it needs', reads.slice().sort(), want[app].slice().sort());
    T.ok(r.log.broker.every((x) => x.status === 200), app + ': every call answered 200');
    T.eq(app + ': wrote nothing on load', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.ok(!(await has(r, 'Prototype with sample data')) && !(await has(r, 'Restore the sample data')), app + ': no prototype wording');
    T.eq(app + ': title', await r.page.title(), { planning: 'R&D Planning', execution: 'R&D Execution', sales: 'Sales', spec: 'Product Specification', mine: 'My Projects', orders: 'Orders', usage: 'Usage' }[app]);
    T.eq(app + ': nothing sent to the production broker', r.log.prodBroker, []);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

/* ---------------------------------------------------------------------------------------------- Planning */
async function planEdit(p, from, to) {
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await p.getByRole('button', { name: 'More actions for ' + from }).click();
  await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  const editor = p.locator('[aria-label="Editor"]');
  await editor.getByLabel('Statement').fill(to);
  await editor.getByRole('button', { name: 'Save objective' }).click();
}
const objOf = (P, id) => (P.objectives || []).find((o) => o.id === id) || {};

add('Planning: the CTO edits, another editor saves first, the plan merges', async () => {
  const r = await page(FILES.planning);
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'Run full roll-to-roll membrane production');
  T.ok(!(await has(r, 'View only')), 'the CTO is not view only');
  await planEdit(r.page, 'Run full roll-to-roll membrane production', 'Run full roll-to-roll membrane production at 2 m/min');
  await live.waitFor(async () => objOf((await broker.get('portfolio')).doc, 'OBJ-FC-2026Q4-01').statement === 'Run full roll-to-roll membrane production at 2 m/min', { timeout: 10000, what: 'the statement on the broker' });
  T.eq('one portfolio PUT, accepted', puts(r).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
  await broker.saveAs('portfolio', (P) => { objOf(P, 'OBJ-EL-2026Q4-02').statement = 'Lock Tera components (Dana)'; });
  await planEdit(r.page, 'Run full roll-to-roll membrane production at 2 m/min', 'Run roll-to-roll production at 2 m/min');
  await live.waitFor(async () => objOf((await broker.get('portfolio')).doc, 'OBJ-FC-2026Q4-01').statement === 'Run roll-to-roll production at 2 m/min', { timeout: 10000, what: 'the merged save' });
  T.eq('nothing lost, so nothing to say (safe saving, December 21)', await r.page.locator('.nt').count(), 0);
  const P = (await broker.get('portfolio')).doc;
  T.eq('both changes on the broker', [objOf(P, 'OBJ-FC-2026Q4-01').statement, objOf(P, 'OBJ-EL-2026Q4-02').statement], ['Run roll-to-roll production at 2 m/min', 'Lock Tera components (Dana)']);
  T.eq('a refused PUT, then the merged one', puts(r).slice(1).map((x) => x.status), [412, 200]);
  T.ok(await has(r, 'Lock Tera components (Dana)'), 'their change is on the page too');
  T.eq('only the portfolio written', [...new Set(puts(r).map((x) => x.path))], ['/state/portfolio']);
  T.eq('no errors', clean(r, /status of 412/), []);
  await r.close();
});

add('Planning: a lead and a Confluence embed see it view only', async () => {
  let r = await page(FILES.planning, { hubSession: LEAD });
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'View only');
  T.ok(await has(r, 'Changes are made by the CTO and CEO'), 'the banner says who can change the plan');
  T.eq('nothing written', stateWrites(r).length, 0);
  await r.close();
  /* inside an iframe the Hub sign-in isn't visible: view only, and the page asks for one there (December 22). With a broker
     from before it links to the full page instead: "Pages first" */
  const frameHost = await live.serve({ files: { 'confluence.html': (() => { const f = path.join(require('os').tmpdir(), 'calm-e2e-confluence.html'); fs.writeFileSync(f, '<!doctype html><title>Wiki</title><iframe id="f" style="width:1300px;height:800px" src="' + site.url(FILES.planning + '?tab=gantt') + '"></iframe>'); return f; })() } });
  try {
    r = await live.open(browser, frameHost.url('confluence.html'), { hubSession: null });
    const fr = r.page.frameLocator('#f');
    await fr.getByText('View only: this page isn’t signed in to the Hub.').waitFor({ timeout: 20000 });
    T.eq('one banner, with the way in', [await fr.getByRole('button', { name: /^Sign in( to make changes)?$/ }).count(), await fr.getByText('Changes are made by the CTO and CEO').count(), await fr.getByRole('link', { name: 'Open the full page to edit' }).count()], [1, 0, 0]);
    T.eq('nothing written there either', stateWrites(r).length, 0);
    await r.close();
  } finally { await frameHost.close(); }
});

add('Planning: present mode and ?readonly never write', async () => {
  for (const q of ['?present', '?readonly=1']) {
    const r = await page(FILES.planning + q);
    await r.page.waitForLoadState('networkidle');
    /* present mode shows no control but Exit present mode, which this walk leaves alone (leaving it is how one edits) */
    const acted = await walk(r.page, Math.round(STEPS / 2), 41 + q.length, q === '?present' ? /exit present mode/ : null);
    await settled(r);
    if (q === '?present') T.eq(q + ': nothing to act on but Exit present mode', [acted, await r.page.getByRole('button', { name: 'Exit present mode' }).count()], [0, 1]);
    else T.ok(acted > STEPS * 0.15, q + ': the walk acted ' + acted + ' times');
    T.eq(q + ': nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq(q + ': no errors', clean(r), []);
    await r.close();
  }
});

/* Milestones (December 2): Division > Product > Model, and Add milestone on a group */
add('Planning: Milestones by division, product and model; Add milestone on a product saves under its own initiative', async () => {
  const r = await page(FILES.planning + '?tab=milestones');
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'Grouped by division, product and model');
  T.eq('the groups, in order', (await r.page.locator('tr.pms-grp .pms-gbtn').allInnerTexts()).map((t) => t.trim()),
    ['Fuel Cell', 'HP membrane', 'HP6-12', 'Electrolyzer', 'Tera stack', 'Tera 25-30-R5', 'Business Development']);
  T.eq('Add milestone at the top and on each group', await r.page.getByRole('button', { name: /^Add (milestone|a milestone to )/ }).count(), 8);
  await r.page.getByRole('button', { name: 'Add a milestone to Tera stack', exact: true }).click();
  const editor = r.page.locator('[aria-label="Editor"]');
  T.eq('the editor starts with the initiative tied to Tera stack itself', await editor.getByLabel('Initiative').inputValue(), 'INIT-EL-02');
  await editor.getByLabel('Name').fill('Stack cost-down review');
  await editor.getByRole('button', { name: 'Add milestone', exact: true }).click();
  await live.waitFor(async () => ((await broker.get('portfolio')).doc.milestones || []).some((m) => m.name === 'Stack cost-down review' && m.initiativeId === 'INIT-EL-02'), { timeout: 10000, what: 'the milestone on the broker' });
  T.eq('portfolio PUTs only, accepted', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))], ['/state/portfolio 200']);
  await waitText(r, '4 milestones');
  T.eq('no errors', clean(r), []);
  await r.close();
  await broker.saveAs('portfolio', (P) => { P.milestones = (P.milestones || []).filter((m) => m.name !== 'Stack cost-down review'); });
});

/* The Gantt grid's years (December 7): last year to two years ahead by default; a person's own choice, made in Settings,
   is kept on their account (/prefs, area planning) and shows in any browser they sign in on; signed out, this browser
   keeps it. The years are counted from the page's own today, so this runs the same in any year. */
add('Planning: the Gantt grid\'s years: four by default; a person\'s own from Settings, kept on the broker (/prefs) and shown in another browser; signed out, kept in this one', async () => {
  const yearsOn = (pg) => pg.locator('[aria-label="Timeframe quarters"] .pgt-yr').allInnerTexts();
  const yearsSeen = async (pg, want, ms) => {
    const until = Date.now() + (ms || 5000);
    for (;;) { const got = await yearsOn(pg); if (JSON.stringify(got) === JSON.stringify(want) || Date.now() > until) return got; await live.sleep(100); }
  };
  const prefsOf = async (email) => ((((await broker.readDoc('prefs')).doc || {}).users || {})[email]);
  const gantt = async (opts) => { const r = await page(FILES.planning + '?tab=gantt', opts); await r.page.waitForLoadState('networkidle'); await r.page.locator('.pgt-yr').first().waitFor({ timeout: 20000 }); return r; };
  const r = await gantt({ hubSession: PRIYA });
  const p = r.page;
  const Y = await p.evaluate(() => new Date().getFullYear());
  const span = (a, b) => { const o = []; for (let y = Y + a; y <= Y + b; y++) o.push(String(y)); return o; };
  T.eq('the default: last year, this year and the next two', await yearsOn(p), span(-1, 2));
  await p.getByRole('button', { name: 'Change years' }).click();
  const sec = p.locator('[data-k="pgt-years"]');
  await sec.waitFor({ timeout: 10000 });
  T.ok((await sec.innerText()).includes('Saved to your account, so it follows you to any device.'), 'Settings says it is kept on her account');
  await sec.getByRole('combobox', { name: /^First year/ }).selectOption('-3');   /* its name goes on with the year chosen */
  T.eq('three years back: on screen at once, this year last', await yearsSeen(p, span(-3, 0), 3000), span(-3, 0));
  await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PATCH' && /^\/prefs\//.test(x.path) && x.status === 200), { timeout: 10000, what: 'PATCH /prefs' });
  T.eq('on the broker, for her: only the choice', await prefsOf('priya@celadyne.com'), { planning: { ganttYears: { from: -3, to: 0 } } });
  T.eq('a view choice writes no document', stateWrites(r).length, 0);
  /* another browser: nothing kept there, the broker's choice shows */
  const r2 = await gantt({ hubSession: PRIYA });
  T.eq('another browser shows her years', await yearsSeen(r2.page, span(-3, 0), 10000), span(-3, 0));
  /* someone else's are their own */
  const r3 = await gantt();
  T.eq('the CTO: the default', await yearsOn(r3.page), span(-1, 2));
  /* back to the default removes it */
  await r2.page.getByRole('button', { name: 'Change years' }).click();
  await r2.page.locator('[data-k="pgt-years"]').getByRole('button', { name: 'Back to the default' }).click();
  await live.waitFor(async () => (await prefsOf('priya@celadyne.com')) === undefined, { timeout: 10000, what: 'her choice removed on the broker' });
  T.eq('back to the default: the default on screen, nothing on the broker', await yearsSeen(r2.page, span(-1, 2), 3000), span(-1, 2));
  /* signed out on the full page: this browser keeps it, and nothing goes to /prefs */
  const r4 = await gantt({ hubSession: null });
  const p4 = r4.page;
  T.eq('signed out: the default', await yearsOn(p4), span(-1, 2));
  await p4.getByRole('button', { name: 'Change years' }).click();
  const sec4 = p4.locator('[data-k="pgt-years"]');
  await sec4.waitFor({ timeout: 10000 });
  T.ok((await sec4.innerText()).includes('Not signed in through the Hub, so this browser keeps it.'), 'Settings says this browser keeps it');
  await sec4.getByRole('combobox', { name: /^Last year/ }).selectOption('3');
  T.eq('signed out: three ahead, on screen at once, this year first', await yearsSeen(p4, span(0, 3), 3000), span(0, 3));
  await p4.reload();
  await p4.locator('.pgt-yr').first().waitFor({ timeout: 20000 });
  T.eq('kept in this browser across a reload', await yearsOn(p4), span(0, 3));
  await p4.getByRole('button', { name: 'Change years' }).click();
  await sec4.waitFor({ timeout: 10000 });
  T.eq('Settings shows them again', [await sec4.getByRole('combobox', { name: /^First year/ }).inputValue(), await sec4.getByRole('combobox', { name: /^Last year/ }).inputValue()], ['0', '3']);
  T.eq('signed out: nothing sent to /prefs', r4.log.broker.filter((x) => /^\/prefs\//.test(x.path)).length, 0);
  T.eq('no document written by any of them', [r, r2, r3, r4].map((x) => stateWrites(x).length), [0, 0, 0, 0]);
  T.eq('no errors', clean(r).concat(clean(r2), clean(r3), clean(r4)), []);
  for (const x of [r, r2, r3, r4]) await x.close();
});

/* Export image (December 11; mods/pex, claude/gantt-export.md): the files a browser really makes. A PNG at the slide's
   pixels with its dpi written in (pHYs), drawn in color with the image's own embedded font; black and white with no
   status color; a technical one at the size the caption says; the SVG as previewed; the print tab for a PDF, which
   prints to one page of the slide's size; Copy image on the clipboard; a view-only lead exports too; present mode
   has no button; and nothing is ever written. */
function pngRead(buf) {
  const crc = (b) => { if (typeof zlib.crc32 === 'function') return zlib.crc32(b) >>> 0; let c, r = 0xFFFFFFFF; for (let n = 0; n < b.length; n++) { c = (r ^ b[n]) & 0xFF; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; r = (r >>> 8) ^ c; } return (r ^ 0xFFFFFFFF) >>> 0; };
  if (![137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => buf[i] === b)) return null;
  const out = { types: [], crcOk: true, idat: [] };
  for (let i = 8; i < buf.length;) {
    const len = buf.readUInt32BE(i), type = buf.slice(i + 4, i + 8).toString('latin1'), data = buf.slice(i + 8, i + 8 + len);
    if (buf.readUInt32BE(i + 8 + len) !== crc(buf.slice(i + 4, i + 8 + len))) out.crcOk = false;
    if (out.types[out.types.length - 1] !== type) out.types.push(type);
    if (type === 'IHDR') { out.w = data.readUInt32BE(0); out.h = data.readUInt32BE(4); out.depth = data[8]; out.ctype = data[9]; }
    if (type === 'pHYs') { out.ppmX = data.readUInt32BE(0); out.ppmY = data.readUInt32BE(4); out.unit = data[8]; }
    if (type === 'IDAT') out.idat.push(data);
    i += 12 + len;
  }
  return out;
}
/* the pixels, unfiltered (8-bit RGB or RGBA, as a canvas writes them) */
function pngPixels(info) {
  const bpp = info.ctype === 6 ? 4 : info.ctype === 2 ? 3 : 0;
  if (!bpp || info.depth !== 8) return null;
  const raw = zlib.inflateSync(Buffer.concat(info.idat)), stride = info.w * bpp, px = Buffer.alloc(info.h * stride);
  for (let y = 0; y < info.h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, b = y ? px[dst - stride + x] : 0, c = x >= bpp && y ? px[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + x] = v & 255;
    }
  }
  /* how many pixels are near each colour asked for, how many are white, how many dark in a box */
  return {
    near(hex, d) { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); let n = 0; for (let i = 0; i < px.length; i += bpp) if (Math.abs(px[i] - r) <= d && Math.abs(px[i + 1] - g) <= d && Math.abs(px[i + 2] - b) <= d) n++; return n; },
    white() { let n = 0; for (let i = 0; i < px.length; i += bpp) if (px[i] === 255 && px[i + 1] === 255 && px[i + 2] === 255) n++; return n / (info.w * info.h); },
    dark(x1, y1, x2, y2) { let n = 0; for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) { const i = (y * info.w + x) * bpp; if (px[i] + px[i + 1] + px[i + 2] < 240) n++; } return n; }
  };
}
add('Planning: Export image: a real PNG, SVG and print page, the clipboard, view only, present mode, nothing written', async () => {
  let r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
  await r.page.waitForLoadState('networkidle');
  const p = r.page;
  await p.getByRole('button', { name: 'Export image' }).click();
  const dlg = p.locator('[aria-label="Editor"]');
  const img = dlg.locator('img.pex-img');
  await img.waitFor({ timeout: 15000 });
  await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  T.eq('the preview: the drawing, a slide', await img.evaluate((i) => [i.naturalWidth, i.naturalHeight]), [1920, 1080]);
  const caption = async () => [(await dlg.locator('.pex-file').innerText()).trim(), (await dlg.locator('.pex-cap .sub').innerText()).trim()];
  const [fileName, dims] = await caption();
  T.ok(/^rd-roadmap-\d{4}-\d{2}-\d{2}\.png$/.test(fileName) && dims === '3840 × 2160 px, 288 dpi: a 16:9 slide page', 'the caption: ' + fileName + ', ' + dims);
  /* the embedded font is what draws the text: without its @font-face the same drawing comes out different */
  const font = await p.evaluate(async () => {
    const svg = decodeURIComponent(document.querySelector('img.pex-img').src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
    const noFont = svg.replace(/@font-face\{[^}]*\}/g, '');
    const draw = (s) => new Promise((res, rej) => { const im = new Image(); im.onload = () => setTimeout(() => { const c = document.createElement('canvas'); c.width = 960; c.height = 540; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 960, 540); res(g.getImageData(0, 0, 960, 540).data); }, 150); im.onerror = () => rej(new Error('no image')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); });
    const a = await draw(svg), b = await draw(noFont);
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
    return { faces: (svg.match(/@font-face/g) || []).length, left: (noFont.match(/@font-face/g) || []).length, n: n };
  });
  T.ok(font.faces === 2 && font.left === 0 && font.n > 2000, 'the image’s own font draws its text (' + font.n + ' pixels differ without it)');
  /* Download PNG */
  const [d1] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
  T.eq('saved under the caption’s name', d1.suggestedFilename(), fileName);
  const png = pngRead(fs.readFileSync(await d1.path()));
  T.eq('a PNG at 3840 × 2160, its dpi right after its header, every CRC good', png && [png.w, png.h, png.types.slice(0, 2), png.ppmX, png.ppmY, png.unit, png.crcOk], [3840, 2160, ['IHDR', 'pHYs'], 11339, 11339, 1, true]);
  const px = pngPixels(png);
  const white = px.white();
  T.ok(white > 0.6 && white < 0.98, 'drawn on white: ' + Math.round(white * 100) + '% white');
  T.ok(px.near('#B4352A', 10) > 200 && px.near('#C98A16', 10) > 200 && px.near('#12784A', 10) > 100, 'off track, at risk and done in their colours');
  T.ok(px.dark(140, 130, 700, 200) > 2000, 'the title is there, in dark ink');
  await waitText(r, 'Downloaded ' + fileName + ', 3840 × 2160.');
  /* black and white */
  await dlg.getByRole('group', { name: 'Colors' }).getByRole('button', { name: 'Black and white' }).click();
  const [d2] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
  const bw = pngPixels(pngRead(fs.readFileSync(await d2.path())));
  T.eq('black and white: no status colour anywhere', [bw.near('#B4352A', 24), bw.near('#C98A16', 24), bw.near('#12784A', 24)], [0, 0, 0]);
  await dlg.getByRole('group', { name: 'Colors' }).getByRole('button', { name: 'Color', exact: true }).click();
  /* the technical image, at the size its caption says */
  await dlg.getByRole('button', { name: /^Technical audience/ }).click();
  await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth === 2400; }, null, { timeout: 15000 });
  const [tFile, tDims] = await caption();
  const m = /^(\d+) × (\d+) px, (\d+) dpi: twice the drawing$/.exec(tDims);
  T.ok(!!m && /^rd-plan-full-gantt-\d{4}-\d{2}-\d{2}\.png$/.test(tFile), 'technical: ' + tFile + ', ' + tDims);
  const [d3] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
  const tp = pngRead(fs.readFileSync(await d3.path()));
  T.eq('technical: the PNG the caption promised', m && [d3.suggestedFilename(), tp.w, tp.h, tp.ppmX], [tFile, Number(m[1]), Number(m[2]), Math.round(Number(m[3]) / 0.0254)]);
  T.ok(tp.w * tp.h <= 16777216, 'within what an iPad’s canvas holds');
  await dlg.getByRole('button', { name: /^General audience/ }).click();
  /* SVG */
  await dlg.getByRole('group', { name: 'File' }).getByRole('button', { name: 'SVG' }).click();
  const [d4] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download SVG' }).click()]);
  const svgFile = fs.readFileSync(await d4.path(), 'utf8');
  const shown = await img.evaluate((i) => decodeURIComponent(i.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')));
  T.eq('the SVG: the drawing in the preview, byte for byte', [d4.suggestedFilename(), svgFile === shown, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1920" height="1080"/.test(svgFile)], [fileName.replace(/\.png$/, '.svg'), true, true]);
  /* PDF: the print page in a new tab, one page the slide's size */
  await dlg.getByRole('group', { name: 'File' }).getByRole('button', { name: 'PDF' }).click();
  const [pop] = await Promise.all([p.waitForEvent('popup'), dlg.getByRole('button', { name: 'Save as PDF' }).click()]);
  await pop.waitForLoadState('load');
  await pop.waitForFunction(() => { const i = document.querySelector('img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  const pi = await pop.evaluate(() => ({ title: document.title, rules: [...document.styleSheets].map((x) => [...x.cssRules].map((c) => c.cssText).join(' ')).join(' '), w: document.querySelector('img').naturalWidth }));
  T.eq('the print page: titled for the file, the slide’s page, the drawing', [pi.title, /@page\s*\{\s*size:\s*13\.333in 7\.5in;\s*margin:\s*0(px)?;?\s*\}/.test(pi.rules), pi.w], [fileName.replace(/\.png$/, ''), true, 1920]);
  const pdf = (await pop.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
  T.ok(!!box && Math.abs(Number(box[1]) - 960) < 1.5 && Math.abs(Number(box[2]) - 540) < 1.5 && (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length === 1, 'it prints to one page, 13.33 × 7.5 in: ' + (box ? box[1] + ' × ' + box[2] + ' pt' : 'no MediaBox'));
  await waitText(r, 'The print dialog opens in a new tab, set to a 16:9 slide page. Choose Save as PDF.');
  await pop.close();
  await dlg.getByRole('group', { name: 'File' }).getByRole('button', { name: 'PNG' }).click();
  /* Copy image */
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await dlg.getByRole('button', { name: 'Copy image' }).click();
  await waitText(r, 'Copied the image, 3840 × 2160. Paste it into a slide, an email or a chat.');
  const clip = await p.evaluate(async () => { const items = await navigator.clipboard.read(); const b = await items[0].getType('image/png'); const bm = await createImageBitmap(b); return [items[0].types.indexOf('image/png') >= 0, bm.width, bm.height]; });
  T.eq('on the clipboard: the PNG', clip, [true, 3840, 2160]);
  T.eq('the choices kept in this browser, the line under the title not', await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('rd_gantt_export') || '{}')['corey@celadyne.com'] || {}; return [v.aud, v.fmt, v.colors, 'sub' in v]; }), ['general', 'png', 'color', false]);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
  /* a lead sees the plan view only, and exports it */
  r = await page(FILES.planning + '?tab=gantt', { hubSession: LEAD, context: { acceptDownloads: true } });
  await waitText(r, 'View only');
  await r.page.getByRole('button', { name: 'Export image' }).click();
  const dl2 = r.page.locator('[aria-label="Editor"]');
  await r.page.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  const [d5] = await Promise.all([r.page.waitForEvent('download'), dl2.getByRole('button', { name: 'Download PNG' }).click()]);
  T.eq('view only: exported', [d5.suggestedFilename(), pngRead(fs.readFileSync(await d5.path())).w], [fileName, 3840]);
  T.eq('view only: nothing written', stateWrites(r).length, 0);
  T.eq('view only: no errors', clean(r), []);
  await r.close();
  r = await page(FILES.planning + '?present&tab=gantt');
  await r.page.waitForLoadState('networkidle');
  await r.page.getByRole('button', { name: 'Exit present mode' }).waitFor({ timeout: 15000 });
  T.eq('present mode: no Export image', await r.page.getByRole('button', { name: 'Export image' }).count(), 0);
  await r.close();
});

/* Export image's What it covers (December 11, X-1 to X-3): ticks in the real page narrow the image, never the Gantt
   or the address; a download is the image as ticked; the ticks don't outlive the page. */
add('Planning: Export image covers the divisions, products and models ticked, for that page only', async () => {
  let r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
  await r.page.waitForLoadState('networkidle');
  const p = r.page;
  const url0 = p.url();
  const openDlg = async () => {
    await p.getByRole('button', { name: 'Export image' }).click();
    await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
    return p.locator('[aria-label="Editor"]');
  };
  const shown = () => p.evaluate(() => { const i = document.querySelector('img.pex-img'); return i ? decodeURIComponent(i.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')) : ''; });
  let dlg = await openDlg();
  const box = (name) => dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox', { name: new RegExp('^' + name.replace(/[-]/g, '\\-') + '\\b') });
  T.eq('nine rows, none ticked', [await dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox').count(), await dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox', { checked: true }).count()], [9, 0]);
  await box('Electrolyzer').check();
  await box('Tera 25-30-R5').check();
  await box('Business Development').check();
  await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && decodeURIComponent(i.src).indexOf('Tera 25-30-R5 and Business Development, as of') >= 0; }, null, { timeout: 15000 });
  const svg = await shown();
  T.ok(svg.indexOf('>Tera component lock<') >= 0 && svg.indexOf('>Utility pilot program<') >= 0 && svg.indexOf('>Stack cost-down<') < 0 && svg.indexOf('>Roll-to-roll membrane scale-up<') < 0, 'the image: Tera component lock and Utility pilot program only');
  T.ok(/narrowed/.test(await dlg.locator('label.pex-node', { hasText: 'Electrolyzer' }).first().innerText()), 'Electrolyzer says narrowed');
  const [d] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
  const png = pngRead(fs.readFileSync(await d.path()));
  T.eq('downloaded as ticked: a slide PNG', png && [png.w, png.h], [3840, 2160]);
  await dlg.getByRole('button', { name: 'Close' }).first().click();
  const fbVal = (name) => p.locator('label.pl-fb-f', { hasText: name }).first().locator('select').inputValue();
  T.eq('the Gantt’s own filters and the address untouched', [await fbVal('Division'), await fbVal('Product'), p.url()], ['', '', url0]);
  dlg = await openDlg();
  T.eq('reopened: still ticked', await dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox', { checked: true }).count(), 3);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.page.reload();
  await r.page.waitForLoadState('networkidle');
  dlg = await openDlg();
  T.eq('a new visit: nothing ticked', await dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox', { checked: true }).count(), 0);
  T.ok((await shown()).indexOf('>10 objectives on this roadmap<') >= 0, 'and the whole plan');
  await r.close();
});

/* Export image in a custom shape, and tentative goals only (December 11, R-1 A and T-1 A): a real 2:3 PNG at the pixels
   and dpi the caption gives, drawn to its own shape; 21:9 shrunk and said; its print page that shape; Only shows the
   tentative goals the broker holds and says when none are in view. The goals are set on the broker, then put back. */
add('Planning: Export image in a custom shape, and tentative goals only', async () => {
  const n0 = new Date(), today = Math.round((Date.UTC(n0.getFullYear(), n0.getMonth(), n0.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);   // the page's own day (kit/core.js liveToday)
  const before = (await broker.get('portfolio')).doc.commitState;
  await broker.saveAs('portfolio', (P) => { P.commitState = [
    { id: 'CMT-INIT-EL-02-1', kind: 'initiative', itemId: 'INIT-EL-02', status: 'tentative', act: 'made', day: today - 20, by: CTO.email, basis: 'grant', decideBy: today + 60, decides: 'DOE award notice' },
    { id: 'CMT-OBJ-BD-2027Q1-01-1', kind: 'objective', itemId: 'OBJ-BD-2027Q1-01', status: 'tentative', act: 'made', day: today - 10, by: CTO.email, basis: 'customer', decideBy: today + 45, decides: 'Utility RFP outcome' }]; });
  let r = null;
  try {
    r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
    await r.page.waitForLoadState('networkidle');
    const p = r.page;
    await p.getByRole('button', { name: 'Export image' }).click();
    const dlg = p.locator('[aria-label="Editor"]');
    const loaded = (w, h) => p.waitForFunction((x) => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth === x[0] && i.naturalHeight === x[1]; }, [w, h], { timeout: 15000 });
    await loaded(1920, 1080);
    const dims = async () => (await dlg.locator('.pex-cap .sub').innerText()).trim();
    /* Custom, 2:3 to start */
    await dlg.getByRole('group', { name: 'Size' }).getByRole('button', { name: 'Custom' }).click();
    await loaded(1176, 1764);
    T.eq('Custom: its boxes, 2:3; the caption', [await dlg.getByRole('spinbutton', { name: 'Width' }).inputValue(), await dlg.getByRole('spinbutton', { name: 'Height' }).inputValue(), await dims()], ['2', '3', '2352 × 3528 px, 288 dpi: a custom 2:3 shape']);
    const shown = () => p.evaluate(() => decodeURIComponent(document.querySelector('img.pex-img').src.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')));
    T.ok((await shown()).indexOf('<svg xmlns="http://www.w3.org/2000/svg" width="1176" height="1764" viewBox="0 0 1176 1764"') === 0, 'the preview: drawn to its own shape, nothing stretched');
    const [d1] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
    const png = pngRead(fs.readFileSync(await d1.path()));
    T.eq('a 2352 × 3528 PNG at 288 dpi, every CRC good', png && [png.w, png.h, png.types.slice(0, 2), png.ppmX, png.ppmY, png.crcOk], [2352, 3528, ['IHDR', 'pHYs'], 11339, 11339, true]);
    const px = pngPixels(png);
    T.ok(px.dark(144, 100, 760, 200) > 2000, 'its title in dark ink, at the slide’s size');
    await waitText(r, 'Downloaded ' + d1.suggestedFilename() + ', 2352 × 3528.');
    /* 21:9: too little height for the plan at 2200 wide, so Fill (the default since December 14) lays it out wider, and says so */
    await dlg.getByRole('spinbutton', { name: 'Width' }).fill('21');
    await dlg.getByRole('spinbutton', { name: 'Width' }).press('Tab');
    await dlg.getByRole('spinbutton', { name: 'Height' }).fill('9');
    await dlg.getByRole('spinbutton', { name: 'Height' }).press('Tab');
    await loaded(2200, 943);
    const notes = (await dlg.locator('.pex-note').allInnerTexts()).map((t) => t.trim());
    T.eq('21:9: the caption', await dims(), '4400 × 1886 px, 288 dpi: a custom 21:9 shape');
    T.ok(!notes.some((t) => /^Shrunk/.test(t)) && notes.every((t) => /^Laid out to fill a custom 21:9 shape: text at \d+% of its usual size\.$|left out/.test(t)) && notes.indexOf('2 tentative goals left out. Choose Include, under Tentative, to show them hatched.') >= 0, 'Fill, not shrunk, with the tentative goals left out: ' + notes.join(' | '));
    /* the print page that shape */
    await dlg.getByRole('group', { name: 'File' }).getByRole('button', { name: 'PDF' }).click();
    const [pop] = await Promise.all([p.waitForEvent('popup'), dlg.getByRole('button', { name: 'Save as PDF' }).click()]);
    await pop.waitForLoadState('load');
    const pdf = (await pop.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
    T.ok(!!box && Math.abs(Number(box[1]) - 15.28 * 72) < 1.5 && Math.abs(Number(box[2]) - 6.55 * 72) < 1.5 && (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length === 1, 'it prints to one 21:9 page, 15.28 × 6.55 in: ' + (box ? box[1] + ' × ' + box[2] + ' pt' : 'no MediaBox'));
    await waitText(r, 'The print dialog opens in a new tab, set to 21:9, landscape. Choose Save as PDF.');
    await pop.close();
    await dlg.getByRole('group', { name: 'File' }).getByRole('button', { name: 'PNG' }).click();
    await dlg.getByRole('group', { name: 'Size' }).getByRole('button', { name: 'Slide 16:9' }).click();
    await loaded(1920, 1080);
    /* tentative goals only */
    await dlg.getByRole('group', { name: 'Tentative goals' }).getByRole('button', { name: 'Only' }).click();
    await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && decodeURIComponent(i.src).indexOf('Tentative goals only, as of') >= 0; }, null, { timeout: 15000 });
    const svg = await shown();
    T.ok(svg.indexOf('>Cut stack cost') >= 0 && svg.indexOf('>Build the Q1') >= 0 && svg.indexOf('>Stack cost-down<') >= 0 && svg.indexOf('>Utility pilot program<') >= 0, 'Only: the two tentative goals in their lanes');
    T.ok(svg.indexOf('>Tera component lock<') < 0 && svg.indexOf('>Roll-to-roll membrane scale-up<') < 0 && svg.indexOf('>Close three utility') < 0 && svg.indexOf('>Lock Tera 25-30-R5') < 0, 'nothing committed');
    const box2 = (name) => dlg.getByRole('group', { name: 'Divisions, products and models' }).getByRole('checkbox', { name: new RegExp('^' + name.replace(/[-]/g, '\\-') + '\\b') });
    await box2('Fuel Cell').check();
    await dlg.locator('.pex-stage .empty').waitFor({ timeout: 15000 });
    T.eq('Fuel Cell ticked: none in view, nothing to save, and why', [(await dlg.locator('.pex-stage .empty').innerText()).trim(), await dlg.getByRole('button', { name: 'Download PNG' }).isDisabled()], ['Nothing to show: no tentative goals in view. Choose Include, or clear a filter.', true]);
    T.eq('kept in this browser: Only, and the shape', await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('rd_gantt_export') || '{}')['corey@celadyne.com'] || {}; return [v.general && v.general.tent, v.ratio]; }), ['only', { w: 21, h: 9 }]);
    T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq('no errors', clean(r), []);
  } finally {
    if (r) await r.close();
    await broker.saveAs('portfolio', (P) => { if (before === undefined) delete P.commitState; else P.commitState = before; });
  }
});

/* Export image Scale (December 14, F-1 A and F-2 A): on real downloads, a 21:9 PNG under Fill has the chart's ink at
   its left edge, where Fit leaves a white band the width its note implies; each choice by a real click, and kept. */
add('Planning: Export image Scale, Fill reaching both edges of the shape, Fit leaving white at its sides', async () => {
  const r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
  try {
    await r.page.waitForLoadState('networkidle');
    const p = r.page;
    await p.getByRole('button', { name: 'Export image' }).click();
    const dlg = p.locator('[aria-label="Editor"]');
    const scale = dlg.getByRole('group', { name: 'Scale' });
    const shownSvg = () => p.evaluate(() => { const i = document.querySelector('img.pex-img'); return i && i.complete ? decodeURIComponent(i.src) : ''; });
    await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth === 1920; }, null, { timeout: 15000 });
    T.eq('Scale: Fill and Fit, Fill pressed', [await scale.getByRole('button').allInnerTexts(), await scale.getByRole('button', { pressed: true }).allInnerTexts()], [['Fill', 'Fit'], ['Fill']]);
    await dlg.getByRole('group', { name: 'Minimum text size' }).getByRole('button', { name: 'Off' }).click();   // Fill's and Fit's notes show when no minimum is held in their place
    await dlg.getByRole('group', { name: 'Size' }).getByRole('button', { name: 'Custom' }).click();
    await dlg.getByRole('spinbutton', { name: 'Width' }).fill('21');
    await dlg.getByRole('spinbutton', { name: 'Width' }).press('Tab');
    await dlg.getByRole('spinbutton', { name: 'Height' }).fill('9');
    await dlg.getByRole('spinbutton', { name: 'Height' }).press('Tab');
    await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth === 2200 && i.naturalHeight === 943; }, null, { timeout: 15000 });
    const save = async () => { const [d] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]); return pngRead(fs.readFileSync(await d.path())); };
    const fill = await save();
    const fillNote = (await dlg.locator('.pex-note').allInnerTexts()).map((t) => t.trim()).find((t) => /^Laid out to fill/.test(t)) || '';
    T.ok(/^Laid out to fill a custom 21:9 shape: text at \d+% of its usual size\.$/.test(fillNote), 'Fill: laid out to fill, and said: ' + fillNote);
    const before = await shownSvg();
    await scale.getByRole('button', { name: 'Fit' }).click();
    await p.waitForFunction((b) => { const i = document.querySelector('img.pex-img'); return i && i.complete && decodeURIComponent(i.src) !== b; }, before, { timeout: 15000 });
    const fitNote = (await dlg.locator('.pex-note').allInnerTexts()).map((t) => t.trim()).find((t) => /^Shrunk to/.test(t)) || '';
    const pct = +((/^Shrunk to (\d+)% to fit a custom 21:9 shape\. Fit the rows keeps the full size\.$/.exec(fitNote) || [])[1] || 0);
    T.ok(pct > 0 && pct < 97, 'Fit: shrunk, and said: ' + fitNote);
    const fit = await save();
    T.eq('both the same 4400 × 1886 PNG at 288 dpi', [fill.w, fill.h, fill.ppmX, fit.w, fit.h, fit.ppmX], [4400, 1886, 11339, 4400, 1886, 11339]);
    const band = Math.floor(4400 * (1 - pct / 100) / 2 * 0.8);   /* most of the white band Fit's note implies */
    const fillPx = pngPixels(fill), fitPx = pngPixels(fit);
    T.ok(fitPx.dark(0, 0, band, 1886) === 0 && fitPx.dark(4400 - band, 0, 4400, 1886) === 0, 'Fit: white at both sides, ' + band + ' px each');
    T.ok(fillPx.dark(0, 0, band, 1886) > 300 && fillPx.dark(4400 - band, 0, 4400, 1886) > 300, 'Fill: the chart’s ink in those same strips, at both edges: ' + fillPx.dark(0, 0, band, 1886) + ' and ' + fillPx.dark(4400 - band, 0, 4400, 1886) + ' dark pixels');
    T.eq('Fit kept in this browser', await p.evaluate(() => (JSON.parse(localStorage.getItem('rd_gantt_export') || '{}')['corey@celadyne.com'] || {}).scale), 'fit');
    await dlg.getByRole('group', { name: 'Size' }).getByRole('button', { name: 'Fit the rows' }).click();
    T.eq('Fit the rows: no scale to choose', await scale.count(), 0);
    T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

/* Minimum text size (December 14, M-1 A to M-3 A), held (H-1 A and H-2 A): on the real page, the downloaded PNG's
   smallest words at the minimum or more, at the file's own pixels and dpi; at 12 pt the words that gave way named under
   the preview; Off the image as laid out, kept for the next visit; nothing written. */
add('Planning: Export image minimum text size, held: the PNG’s words at the minimum, what gave way named', async () => {
  const r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
  try {
    await r.page.waitForLoadState('networkidle');
    const p = r.page;
    await p.getByRole('button', { name: 'Export image' }).click();
    const dlg = p.locator('[aria-label="Editor"]');
    const min = () => dlg.getByRole('group', { name: 'Minimum text size' });
    const hint = async () => (await min().locator('xpath=../following-sibling::div[contains(@class,"hint")]').first().innerText()).replace(/\s+/g, ' ').trim();
    const notes = async () => (await dlg.locator('.pex-note').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const ready = () => p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth === 1920; }, null, { timeout: 15000 });
    await ready();
    T.eq('Minimum: Off to 12 pt, 10 pressed', [await min().getByRole('button').allInnerTexts(), await min().getByRole('button', { pressed: true }).allInnerTexts()], [['Off', '8 pt', '10 pt', '12 pt'], ['10 pt']]);
    const HELD = 'Words smaller than this on the slide are raised to it; a label too long for its bar sits beside it.';
    T.eq('held: every word 10 pt or more, nothing flagged', [await hint(), await dlg.locator('.pex-flag').count()], [HELD + ' Here every word is 10 pt or more.', 0]);
    /* the preview's smallest type and the scale it's drawn at, against the PNG the browser makes: its pixels and dpi */
    const measure = async (label, want) => {
      const svg = await p.evaluate(() => decodeURIComponent(document.querySelector('img.pex-img').src.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')));
      const type = Math.min(...(svg.match(/font-size="[\d.]+"/g) || []).map((x) => +x.slice(11, -1)));
      const sc = +((/<g transform="translate\([-\d.]+ [-\d.]+\) scale\(([\d.]+)\)">/.exec(svg) || [])[1] || 1);
      const [d] = await Promise.all([p.waitForEvent('download'), dlg.getByRole('button', { name: 'Download PNG' }).click()]);
      const png = pngRead(fs.readFileSync(await d.path()));
      const dpi = png.ppmX * 0.0254, pt = type * sc * (png.w / 1920) / dpi * 72;
      T.ok(pt >= want - 0.01 && png.w === 3840 && png.h === 2160 && png.crcOk, label + ': the PNG’s smallest words ' + pt.toFixed(2) + ' pt (type ' + type + ' at ' + sc + ', in ' + png.w + ' px at ' + Math.round(dpi) + ' dpi), every CRC good');
      await waitText(r, 'Downloaded ' + d.suggestedFilename() + ', 3840 × 2160.');
      return pt;
    };
    await measure('at 10 pt', 10);
    /* 12 pt: held as far as the slide allows, what gave way named */
    await min().getByRole('button', { name: '12 pt' }).click();
    await p.waitForFunction(() => /12 pt or more|under your 12 pt/.test(document.querySelector('[aria-label="Editor"]').innerText), null, { timeout: 15000 });
    await ready();
    /* the live plan on today's timeline: held, or, if the slide can't hold it, flagged at the size the PNG has */
    const n12 = await notes(), h12 = await hint(), f12 = await dlg.locator('.pex-flag').count();
    if (!f12) {
      T.ok(h12 === HELD + ' Here every word is 12 pt or more.' && n12.some((t) => /^To hold 12 pt on the slide, .* are left out[.:]/.test(t)), 'at 12 pt: held, the words that gave way named: ' + n12.join(' | '));
      await measure('at 12 pt', 12);
    } else {
      const said = (await dlg.locator('.pex-flag').first().innerText()).replace(/\s+/g, ' ').trim();
      const m = /^Text under your 12 pt minimum This plan needs more room than the slide has at 12 pt: its words come out at ([\d.]+) pt at the least, with (.+) left out\. /.exec(said);
      T.ok(!!m && h12 === HELD && (await dlg.locator('.pex-footflag').innerText()).trim() === 'Text under your 12 pt minimum', 'at 12 pt more than the slide holds: flagged, with what gave way: ' + said.slice(0, 220));
      const pt = await measure('at 12 pt, as large as it fits', m ? +m[1] - 0.25 : 99);
      T.ok(m && Math.abs(Math.min(Math.round(pt * 2) / 2, 11.5) - +m[1]) < 0.01 && pt < 12, 'the flag’s ' + (m ? m[1] : '?') + ' pt is the PNG’s, to the half point and under 12: ' + pt.toFixed(2));
    }
    /* Off: the image as laid out, nothing flagged, and kept */
    await min().getByRole('button', { name: 'Off' }).click();
    await p.waitForFunction(() => /No minimum: words keep their usual sizes/.test(document.querySelector('[aria-label="Editor"]').innerText), null, { timeout: 15000 });
    await ready();
    T.ok(/^No minimum: words keep their usual sizes\. Here the smallest come out at [\d.]+ pt: the dates and status under each bar\.$/.test(await hint()) && !(await notes()).some((t) => /^To hold/.test(t)), 'Off: every word its usual size, the size given: ' + (await hint()));
    T.eq('the remembered line beside Download', (await dlg.locator('.sh-foot .sub').innerText()).trim(), 'Your choices are remembered in this browser.');
    T.eq('kept in this browser', await p.evaluate(() => (JSON.parse(localStorage.getItem('rd_gantt_export') || '{}')['corey@celadyne.com'] || {}).min), { screen: 0, paper: 8 });
    await p.reload();
    await p.waitForLoadState('networkidle');
    await p.getByRole('button', { name: 'Export image' }).click();
    await min().waitFor({ timeout: 15000 });
    T.eq('the next visit: Off still', await min().getByRole('button', { pressed: true }).allInnerTexts(), ['Off']);
    T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

/* ---------------------------------------------------------------------------------------------- Execution */
/* ---------------------------------------------------------------------------------------------- initiative scores */
add('Initiative scores: Planning colors and fills an initiative by its target, ticked at today, both scores in its details and Structure; a reading on the broker moves it, in My Projects too; nothing written', async () => {
  /* December 15 (claude/initiative-scores.md, I-1 A to I-4 B): Tera component lock's target, Stack voltage efficiency, is
     read, so it is scored by it and colored by its pace through its planned dates. Every number is the engine's, on the
     broker's documents and today's date, as the pages read them. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const now = new Date(), today = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
  const world = async () => {
    const P = (await broker.readDoc('portfolio')).doc, docs = {};
    for (const id of ['EXEC-DIV-FC', 'EXEC-DIV-EL', 'BIZ-DIV-BD', 'BIZ-DIV-PT', 'SPEC-DIV-FC', 'SPEC-DIV-EL']) docs[/^SPEC-/.test(id) ? id : id.replace(/^(EXEC|BIZ)-/, '')] = (await broker.readDoc(id)).doc;
    return { P: P, em: RD.withPortfolio(P, docs) };
  };
  const TERA = 'INIT-EL-01', WORD = { 'on-track': 'on track', 'at-risk': 'at risk', 'off-track': 'off track' }, TONE = { 'on-track': 't-ok', 'at-risk': 't-warn', 'off-track': 't-bad' };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const pace = (ip) => ip.target >= 100 ? 'its target met' : ip.past ? 'its planned end reached, not met'
    : Math.round(ip.elapsed) + '% of the way through, ' + (Math.round(ip.gap) < 0 ? plural(-Math.round(ip.gap), 'point') + ' ahead of pace' : Math.round(ip.gap) === 0 ? 'on pace' : plural(Math.round(ip.gap), 'point') + ' behind pace');
  const text = async (r) => (await r.text()).replace(/ /g, ' ');
  /* no request for a template's unfilled address ("{{…}}"), among everything the page fetched */
  const unfilled = (r) => r.page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /%7B%7B|\{\{/.test(u)));
  let w = await world(), ip = RD.initiativeScoreParts(TERA, w.P, w.em, today);
  const init = w.P.initiatives.find((i) => i.id === TERA);
  const ticked = () => today >= init.plannedStart && today <= init.plannedEnd;
  T.eq('the engine: Tera component lock leads by its target', [ip.lead, ip.targets, Math.round(ip.target)], ['targets', 1, 97]);
  /* ---- the Gantt */
  let r = await page(FILES.planning + '?tab=gantt');
  await r.page.waitForLoadState('networkidle');
  let p = r.page;
  const bar = () => p.locator('button.pgt-bar[data-item="init:' + TERA + '"]');
  const geo = () => bar().evaluate((el) => {
    const cs = getComputedStyle(el), af = getComputedStyle(el, '::after'), b = el.getBoundingClientRect(), t = document.querySelector('.pgt-today');
    const tr = t ? t.getBoundingClientRect() : null;
    return { cls: el.className, tf: cs.getPropertyValue('--tf').trim(), bg: cs.backgroundImage, after: af.content, afLeft: parseFloat(af.left), x: b.left, todayX: tr ? tr.left + tr.width / 2 : null };
  });
  await bar().waitFor({ timeout: 20000 });
  let g = await geo();
  const cl = g.cls.split(/\s+/);
  T.ok(cl.includes('tfill') && cl.includes(TONE[ip.band]) && cl.includes('ttick') === ticked(), 'its bar: ' + WORD[ip.band] + ' by its pace, filled' + (ticked() ? ', ticked' : '') + ': ' + g.cls);
  T.ok(Math.abs(parseFloat(g.tf) - ip.target) < 0.01 && /linear-gradient/.test(g.bg), 'drawn filled to its target score: ' + g.tf);
  if (ticked()) T.ok(g.after !== 'none' && g.todayX != null && Math.abs(g.x + 1.5 + g.afLeft - g.todayX) < 2.5, 'the tick sits on the today line: ' + (g.x + 1.5 + g.afLeft).toFixed(1) + ' vs ' + (g.todayX || 0).toFixed(1));
  await waitText(r, 'Initiative with targets: filled to its target score, ticked at today');
  /* its details */
  await bar().click();
  const pop = p.locator('[data-k="gantt-details"]');
  await waitText(r, 'Colored by');
  const pt = (await pop.innerText()).replace(/\s+/g, ' ');
  T.ok(pt.includes('Target score ' + Math.round(ip.target) + ', ' + WORD[ip.band]) && pt.includes('Pace ' + pace(ip)[0].toUpperCase() + pace(ip).slice(1))
    && pt.includes('Objective score ' + Math.round(ip.objective) + ', ' + WORD[RD.band(ip.objective)]) && pt.includes('Colored by Its target, against its planned dates'), 'its details name both scores and its pace: ' + pt.slice(0, 400));
  await pop.getByRole('button', { name: 'Close details' }).click();
  await p.waitForFunction(() => !document.querySelector('[data-k="gantt-details"]'), null, { timeout: 5000 });
  /* Structure: the target score, its objectives' under it */
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await waitText(r, 'target score; objectives');
  T.ok((await text(r)).includes('target score; objectives ' + Math.round(ip.objective)), 'Structure: its objectives\' ' + Math.round(ip.objective) + ' under its target score');
  /* Export image opens with its preview, and no page fetched an unfilled address */
  await p.getByRole('button', { name: 'Gantt', exact: true }).click();
  await p.getByRole('button', { name: 'Export image' }).click();
  await p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  T.eq('Planning fetched no unfilled address, the export preview open', await unfilled(r), []);
  T.eq('Planning wrote nothing', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('Planning: no errors', clean(r), []);
  await r.close();
  /* ---- a reading on the broker: 30 of 75 is 40 */
  await broker.saveAs('portfolio', (doc) => { doc.kpiUpdates = (doc.kpiUpdates || []).concat([{ id: 'UPD-E2E-TERA', kpiId: 'KPI-EL-01-1', value: 30, timestamp: Date.now(), note: '' }]); });
  w = await world();
  const ip2 = RD.initiativeScoreParts(TERA, w.P, w.em, today);
  T.eq('the engine: 40 now', Math.round(ip2.target), 40);
  r = await page(FILES.planning + '?tab=gantt');
  await r.page.waitForLoadState('networkidle');
  p = r.page;
  await bar().waitFor({ timeout: 20000 });
  g = await geo();
  T.ok(g.cls.split(/\s+/).includes(TONE[ip2.band]) && Math.abs(parseFloat(g.tf) - 40) < 0.01, 'the Gantt follows: ' + WORD[ip2.band] + ', filled to 40: ' + g.cls + ' ' + g.tf);
  T.eq('Planning wrote nothing (after the reading)', stateWrites(r).length, 0);
  T.eq('Planning: no errors (after the reading)', clean(r), []);
  await r.close();
  /* ---- My Projects: the project by its target, its bar and tick, both scores in its caption */
  r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: CTO });
  p = r.page;
  await p.waitForFunction(() => /: \d+ projects? and \d+ objectives?\./.test(((document.querySelector('.mine-head .sub') || {}).textContent) || ''), null, { timeout: 20000 });
  const aria = 'Target score 40, ' + WORD[ip2.band] + ', ' + pace(ip2);
  const mbar = p.locator('.mine-bar[role="img"][aria-label="' + aria + '"]');
  T.eq('My Projects: Tera’s bar says its target score and pace', await mbar.count(), 1);
  T.eq('…filled to it, ticked at the time used', await mbar.evaluate((el) => [el.querySelector('.track span').getAttribute('style').replace(/;\s*$/, ''), !!el.querySelector('.tick'), el.querySelector('.tick') ? el.querySelector('.tick').getAttribute('style').replace(/;\s*$/, '') : '']),
    ['width: 40%', ip2.elapsed != null, ip2.elapsed != null ? 'left: ' + Math.round(ip2.elapsed) + '%' : '']);
  T.ok((await text(r)).includes('Scored by its target: ' + pace(ip2) + '. Its objectives: ' + Math.round(ip2.objective) + ', '), 'its caption names both scores');
  T.eq('My Projects fetched no unfilled address', await unfilled(r), []);
  T.eq('My Projects wrote nothing', stateWrites(r).length, 0);
  T.eq('My Projects: no errors', clean(r), []);
  await r.close();
});

/* Export timeline and external milestones (December 15, claude/timeline-export-external-milestones.md, all A): a milestone
   ticked External in its editor reaches the broker with its partner and is drawn inside a second outline; an objective
   set to start after it moves as the engine says, and its details say why; an initiative's details export its own
   timeline, its whole timeline or the Gantt's timeframe, as a real PNG, the choice kept. The pages' today is the real
   one: the checks hold in any quarter. */
add('Export timeline and external milestones: External and its partner reach the broker and ring the mark; Starts after moves an objective; an initiative exports its own timeline, writing nothing', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const now = new Date(), today = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
  const liveP = (P) => {
    const off = {};
    (P.milestones || []).forEach((m) => { if (RD.milestonePaused(P.milestoneState, m.id)) off[m.id] = 1; });
    return Object.assign({}, P, { milestones: P.milestones.filter((m) => !off[m.id]), objectives: P.objectives.map((o) => Object.assign({}, o, { milestoneIds: (o.milestoneIds || []).filter((x) => !off[x]) })) });
  };
  const world = async () => {
    const P = (await broker.readDoc('portfolio')).doc, docs = {};
    for (const id of ['EXEC-DIV-FC', 'EXEC-DIV-EL', 'BIZ-DIV-BD', 'BIZ-DIV-PT']) docs[id.replace(/^(EXEC|BIZ)-/, '')] = (await broker.readDoc(id)).doc;
    return { P: P, casc: RD.cascade(liveP(P), RD.withPortfolio(P, docs), today) };
  };
  const PILOT = 'MS-BD-01-01', COST = 'OBJ-EL-2027Q1-01', R2R = 'INIT-FC-01', LEGEND = 'External milestone: a partner delivers it';
  const r = await page(FILES.planning + '?tab=gantt', { context: { acceptDownloads: true } });
  await r.page.waitForLoadState('networkidle');
  const p = r.page;
  const pop = p.locator('[data-k="gantt-details"]'), editor = p.locator('[aria-label="Editor"]');
  const mk = (id) => p.locator('button.pgt-mk[data-item="ms:' + id + '"]');
  const bar = (item) => p.locator('button.pgt-bar[data-item="' + item + '"]');
  const closePop = async () => { await pop.getByRole('button', { name: 'Close details' }).click(); await p.waitForFunction(() => !document.querySelector('[data-k="gantt-details"]'), null, { timeout: 5000 }); };
  await mk(PILOT).waitFor({ timeout: 20000 });
  T.eq('none external yet: no legend line, no ring', [await has(r, LEGEND), await p.locator('.pgt-mk.ext').count()], [false, 0]);
  /* ---- E-1 A: External and its partner, through the editor, to the broker */
  await mk(PILOT).click();
  await pop.getByRole('button', { name: 'Edit milestone' }).click();
  const ext = editor.locator('[data-k="ped-ext"]');
  T.eq('no partner field until ticked', await ext.getByLabel('Partner', { exact: true }).count(), 0);
  await ext.getByRole('checkbox').check();
  await ext.getByLabel('Partner', { exact: true }).fill('Ridgeline Utility');
  await ext.getByLabel('Partner', { exact: true }).press('Tab');
  await editor.getByRole('button', { name: 'Save milestone', exact: true }).click();
  await live.waitFor(async () => { const m = ((await broker.get('portfolio')).doc.milestones || []).find((x) => x.id === PILOT); return !!m && m.external === true && m.partner === 'Ridgeline Utility'; }, { timeout: 10000, what: 'External and its partner on the broker' });
  T.eq('portfolio PUTs only, accepted', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))], ['/state/portfolio 200']);
  /* ---- E-2 A: its mark inside a second outline, its status fill kept; its label's diamond ringed; the legend */
  await p.waitForFunction((id) => { const b = document.querySelector('button.pgt-mk[data-item="ms:' + id + '"]'); return b && b.classList.contains('ext'); }, PILOT, { timeout: 10000 });
  const ring = await mk(PILOT).evaluate((el) => { const a = getComputedStyle(el, '::after'), b = el.getBoundingClientRect(); return { content: a.content, style: a.borderTopStyle, w: parseFloat(a.width), box: b.width, bg: getComputedStyle(el).backgroundColor }; });
  T.ok(ring.content !== 'none' && ring.style === 'solid' && ring.w > ring.box, 'its mark inside a second outline: ' + JSON.stringify(ring));
  await waitText(r, LEGEND);
  T.ok(await p.locator('.pgt-dot.dia.ext').count() >= 1 && (await p.locator('.pgt-dot.dia.ext').first().evaluate((el) => getComputedStyle(el).boxShadow)) !== 'none', 'its label’s diamond, ringed');
  T.ok(/Ridgeline Utility delivers it/.test(await mk(PILOT).getAttribute('aria-label')), 'its mark names the partner');
  /* ---- E-4 A: the cost-down starts after the first pilot */
  await bar('obj:' + COST).click();
  await pop.getByRole('button', { name: 'Edit objective' }).click();
  await editor.locator('[data-k="ped-waitsFor"]').getByRole('checkbox', { name: /^First pilot energized/ }).check();
  await editor.getByRole('button', { name: 'Save objective', exact: true }).click();
  await live.waitFor(async () => { const o = ((await broker.get('portfolio')).doc.objectives || []).find((x) => x.id === COST); return !!o && JSON.stringify(o.waitsFor) === JSON.stringify([PILOT]); }, { timeout: 10000, what: 'Starts after on the broker' });
  const w = await world(), o = w.P.objectives.find((x) => x.id === COST);
  const held = w.casc.milestoneEffective[PILOT] - o.plannedStart, late = w.casc.objectiveProjectedEnd[COST] - o.plannedEnd;
  T.ok(held > 0 && late > 0, 'the engine: it starts ' + held + ' days late and ends ' + late + ' days late');
  await bar('obj:' + COST).click();
  await waitText(r, 'Starts after');
  const pt = (await pop.innerText()).replace(/\s+/g, ' ');
  T.ok(pt.includes('Starts after “First pilot energized”, Ridgeline Utility, ') && pt.includes(': ' + held + ' days after its planned start') && pt.includes('(+' + late + ' days)'), 'its details say what holds it: ' + pt.slice(0, 420));
  await closePop();
  await mk(PILOT).click();
  const mt = (await pop.innerText()).replace(/\s+/g, ' ');
  T.ok(mt.includes('External milestone, Utility pilot program') && mt.includes('Delivered by Ridgeline Utility, outside the team') && mt.includes('Waiting on it “Cut stack cost 18%”'), 'the milestone’s details: ' + mt.slice(0, 420));
  await closePop();
  /* E-3 A: the Milestones tab and Structure */
  const ringed = (sel) => p.locator(sel).first().evaluate((el) => getComputedStyle(el).boxShadow);
  await p.locator('button[data-help="plan.tab.milestones"]').click();   // the tab (the Gantt's Show row has a Milestones chip since December 17)
  await p.locator('.pms-extl').first().waitFor({ timeout: 10000 });
  T.ok((await ringed('.pms-dia.ext')) !== 'none' && /External\s*Ridgeline Utility/.test(await p.locator('.pms-extl').first().innerText()), 'the Milestones tab: ringed, External and its partner');
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await p.locator('.pst-ext').first().waitFor({ timeout: 10000 });
  T.ok((await ringed('.ped-dmd.ext')) !== 'none' && (await p.locator('.pst-ext').count()) === 1, 'Structure: ringed, tagged External');
  await p.getByRole('button', { name: 'Gantt', exact: true }).click();
  await mk(PILOT).waitFor({ timeout: 10000 });
  /* ---- X-1 to X-3 A: Export timeline, with the Gantt's Timeframe on, writing nothing */
  await p.getByRole('button', { name: 'Timeframe', exact: true }).click();
  const logAt = r.log.broker.length;
  await bar('init:' + R2R).click();
  await pop.getByRole('button', { name: 'Export timeline' }).click();
  const img = editor.locator('img.pex-img');
  const ready = () => p.waitForFunction(() => { const i = document.querySelector('img.pex-img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  await img.waitFor({ timeout: 15000 });
  await ready();
  const words = () => p.evaluate(() => { const svg = decodeURIComponent(document.querySelector('img.pex-img').src.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')); return Array.from(svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)).map((m) => m[1]).join(' '); });
  const dates = () => editor.getByRole('group', { name: 'Dates' }).locator('button[aria-pressed="true"]').allInnerTexts();
  T.eq('the dialog, its whole timeline first', [await editor.locator('h2').first().innerText(), await dates()], ['Export timeline', ['Its whole timeline']]);
  const OBJS = ['Qualify HP6-12 at 80 °C', 'Run full roll-to-roll', 'Scale coated MEA to 300 cm²'];
  let st = await words();
  T.ok(OBJS.every((x) => st.includes(x)) && st.includes('Roll-to-roll membrane scale-up') && !st.includes('Tera component lock') && !st.includes('Utility pilot program'), 'its whole timeline: its three objectives and nothing else');
  const [d1] = await Promise.all([p.waitForEvent('download'), editor.getByRole('button', { name: 'Download PNG' }).click()]);
  const png = pngRead(fs.readFileSync(await d1.path()));
  T.ok(/^roll-to-roll-membrane-scale-up-\d{4}-\d{2}-\d{2}\.png$/.test(d1.suggestedFilename()) && png && png.w === 3840 && png.h === 2160 && png.crcOk, 'a real PNG, named for it: ' + d1.suggestedFilename());
  await editor.getByRole('group', { name: 'Dates' }).getByRole('button', { name: 'The Gantt’s timeframe' }).click();
  await p.waitForFunction(() => { const b = document.querySelector('[aria-label="Dates"] button[aria-pressed="true"]'); return b && /Gantt/.test(b.textContent); }, null, { timeout: 5000 });
  await ready();
  st = await words();
  T.ok(OBJS.filter((x) => st.includes(x)).length < 3, 'the Gantt’s timeframe: fewer objectives (' + OBJS.filter((x) => st.includes(x)).length + ')');
  T.ok(/^Q[1-4] \d{4}, as the Gantt shows it: \d of its 3 objectives and \d of its 2 milestones\.$/.test((await editor.locator('[data-k="pex-init"] .hint').innerText()).trim()), 'its hint counts what it holds');
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  /* the choice is kept: the page again */
  await p.reload();
  await p.waitForLoadState('networkidle');
  await p.getByRole('button', { name: 'Timeframe', exact: true }).waitFor({ timeout: 20000 });
  await bar('init:' + R2R).click();
  await pop.getByRole('button', { name: 'Export timeline' }).click();
  await img.waitFor({ timeout: 15000 });
  T.eq('kept in this browser', await dates(), ['The Gantt’s timeframe']);
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  /* E-3 A: the whole plan's image rings the pilot and names its partner */
  await p.getByRole('button', { name: 'Export image' }).click();
  await img.waitFor({ timeout: 15000 });
  await ready();
  st = await words();
  /* the partner's name is among the first words left out where there is no room, and today's line moves: test/pex.js checks it on a fixed day */
  T.ok(st.includes('First pilot energized') && st.includes('External: a partner delivers it'), 'Export image: the pilot, and external in the key' + (st.includes('by Ridgeline Utility') ? ', by its partner' : ' (no room for its partner today)'));
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  T.eq('exporting wrote nothing', stateWrites(r, logAt).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

/* Row marks, layered initiatives and shared milestones (December 16, claude/gantt-marks-shared-milestones.md): every row's
   mark as drawn; Sits under and Add initiative under this one through the real editor to the broker, the rings and the
   nesting they draw; Also in these initiatives to the broker, the milestone listed under both with its link mark; taken
   out of one from its row there; after a reload, all of it read back from the broker. */
add('Layered initiatives and shared milestones: Sits under and Also in reach the broker; the marks, rings, nesting and link mark drawn; one taken out of an initiative', async () => {
  const r = await page(FILES.planning + '?tab=gantt');
  await r.page.waitForLoadState('networkidle');
  const p = r.page;
  const pop = p.locator('[data-k="gantt-details"]'), editor = p.locator('[aria-label="Editor"]');
  const bar = (item) => p.locator('button.pgt-bar[data-item="' + item + '"]');
  const rowOf = (key) => p.locator('.pgt-row[data-k="' + key + '"]');
  const dotOf = (key) => rowOf(key).locator('.pgt-lab .pgt-dot').first();
  const port = async () => (await broker.get('portfolio')).doc;
  const order = () => p.evaluate(() => [...document.querySelectorAll('.pgt-row[data-k]')].map((el) => el.getAttribute('data-k')));
  const sitsUnder = editor.locator('label.fld', { hasText: /^Sits under/ }).locator('select');   // its name reads the choice too
  await bar('init:INIT-FC-02').waitFor({ timeout: 20000 });
  /* L-1: what each row is, as drawn */
  T.eq('a unit: layers, no dot', [await rowOf('grp:unit:UNIT-TECHNI').locator('.pgt-ico svg').count(), await rowOf('grp:unit:UNIT-TECHNI').locator('.pgt-dot').count()], [1, 0]);
  const box = (loc) => loc.evaluate((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), getComputedStyle(el).borderTopLeftRadius, getComputedStyle(el).boxShadow]; });
  T.eq('a division: a square', (await box(dotOf('division:DIV-FC'))).slice(0, 3), [9, 9, '2px']);
  T.eq('an initiative: a bar, no ring', await box(dotOf('initiative:INIT-FC-02')), [15, 7, '4px', 'none']);
  T.eq('an objective: a circle', (await box(dotOf('objective:OBJ-FC-2026Q4-02'))).slice(0, 3), [8, 8, '50%']);
  T.ok(await p.locator('[data-k="gantt-rows-legend"]').isVisible() && /Initiative: one ring for each level under another/.test(await p.locator('[data-k="gantt-rows-legend"]').innerText()), 'the legend’s Rows line');
  /* I-1 A: Low-humidity durability under Roll-to-roll membrane scale-up, through Edit initiative */
  await bar('init:INIT-FC-02').click();
  await pop.getByRole('button', { name: 'Edit initiative' }).click();
  await sitsUnder.selectOption('INIT-FC-01');
  await editor.getByRole('button', { name: 'Save initiative', exact: true }).click();
  await live.waitFor(async () => { const i = ((await port()).initiatives || []).find((x) => x.id === 'INIT-FC-02'); return !!i && i.parentId === 'INIT-FC-01'; }, { timeout: 10000, what: 'Sits under on the broker' });
  T.eq('portfolio PUTs only, accepted', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))], ['/state/portfolio 200']);
  await p.waitForFunction(() => { const d = document.querySelector('.pgt-row[data-k="initiative:INIT-FC-02"] .pgt-lab .pgt-dot'); return d && d.classList.contains('lv2'); }, null, { timeout: 10000 });
  const one = (await box(dotOf('initiative:INIT-FC-02')))[3];
  T.ok(/0px 0px 0px 2px, .*0px 0px 0px 3\.5px$/.test(one), 'one ring, as an external milestone’s: ' + one);
  let k = await order();
  T.ok(k.indexOf('initiative:INIT-FC-01') < k.indexOf('initiative:INIT-FC-02') && k.indexOf('initiative:INIT-FC-02') < k.indexOf('division:DIV-EL'), 'drawn under Roll-to-roll, in Fuel Cell');
  /* Add initiative under this one, on its row: a third level, two rings */
  await rowOf('initiative:INIT-FC-02').hover();
  await rowOf('initiative:INIT-FC-02').getByRole('button', { name: 'Add initiative under this one', exact: true }).click();
  T.eq('the editor: under Low-humidity durability', await sitsUnder.inputValue(), 'INIT-FC-02');
  await editor.getByLabel('Name', { exact: true }).fill('Humidity chamber upgrade');
  await editor.getByLabel('Planned start', { exact: true }).fill('2026-11-02');
  await editor.getByLabel('Planned end', { exact: true }).fill('2027-01-29');
  await editor.getByRole('button', { name: 'Add initiative', exact: true }).click();
  let added = null;
  await live.waitFor(async () => { added = ((await port()).initiatives || []).find((x) => x.name === 'Humidity chamber upgrade'); return !!added; }, { timeout: 10000, what: 'the new initiative on the broker' });
  T.eq('saved under it, in Fuel Cell', [added.parentId, added.divisionId], ['INIT-FC-02', 'DIV-FC']);
  await p.waitForFunction((id) => { const d = document.querySelector('.pgt-row[data-k="initiative:' + id + '"] .pgt-lab .pgt-dot'); return d && d.classList.contains('lv3'); }, added.id, { timeout: 10000 });
  const two = (await box(dotOf('initiative:' + added.id)))[3];
  T.ok((two.match(/0px 0px 0px/g) || []).length === 4, 'two rings: ' + two);
  /* S-1 A: Pilot line ready for customer audit also in Tera component lock, through Edit milestone */
  const PILOT = 'MS-FC-01-01';
  await p.locator('button.pgt-mk[data-item="ms:' + PILOT + '"]').first().click();
  await pop.getByRole('button', { name: 'Edit milestone' }).click();
  await editor.locator('[data-k="ped-alsoIn"]').getByRole('checkbox', { name: /^Tera component lock/ }).check();
  await editor.getByRole('button', { name: 'Save milestone', exact: true }).click();
  await live.waitFor(async () => { const m = ((await port()).milestones || []).find((x) => x.id === PILOT); return !!m && JSON.stringify(m.alsoIn) === JSON.stringify(['INIT-EL-01']); }, { timeout: 10000, what: 'Also in on the broker' });
  await rowOf('milestone:' + PILOT + '@INIT-EL-01').waitFor({ timeout: 10000 });
  k = await order();
  T.ok(k.indexOf('milestone:' + PILOT) > k.indexOf('initiative:INIT-FC-01') && k.indexOf('milestone:' + PILOT + '@INIT-EL-01') > k.indexOf('initiative:INIT-EL-01'), 'listed under both initiatives');
  T.eq('its link marks', [await rowOf('milestone:' + PILOT).locator('.pgt-share').getAttribute('aria-label'), await rowOf('milestone:' + PILOT + '@INIT-EL-01').locator('.pgt-share').getAttribute('aria-label')], ['Also in Tera component lock', 'Also in Roll-to-roll membrane scale-up']);
  await waitText(r, 'Milestone in more than one initiative, listed under each');
  /* from Tera component lock's row: take it out of that one */
  await rowOf('milestone:' + PILOT + '@INIT-EL-01').hover();
  await rowOf('milestone:' + PILOT + '@INIT-EL-01').getByRole('button', { name: 'Delete milestone', exact: true }).click();
  await editor.getByRole('button', { name: 'Take it out of Tera component lock', exact: true }).click();
  await live.waitFor(async () => { const m = ((await port()).milestones || []).find((x) => x.id === PILOT); return !!m && m.initiativeId === 'INIT-FC-01' && (m.alsoIn || []).length === 0; }, { timeout: 10000, what: 'taken out on the broker' });
  await p.waitForFunction((key) => !document.querySelector('.pgt-row[data-k="' + key + '"]'), 'milestone:' + PILOT + '@INIT-EL-01', { timeout: 10000 });
  T.ok(await rowOf('milestone:' + PILOT).count() === 1, 'still under Roll-to-roll');
  /* read back from the broker */
  await p.reload();
  await p.waitForLoadState('networkidle');
  await bar('init:INIT-FC-02').waitFor({ timeout: 20000 });
  await p.waitForFunction((id) => { const d = document.querySelector('.pgt-row[data-k="initiative:' + id + '"] .pgt-lab .pgt-dot'); return d && d.classList.contains('lv3'); }, added.id, { timeout: 10000 });
  T.ok(true, 'after a reload: the third level, two rings');
  T.eq('Planning wrote only the portfolio', [...new Set(stateWrites(r).map((x) => x.path))], ['/state/portfolio']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

/* Layers across the apps (December 17; claude/layers-across-apps.md, P-2, P-3 A, G-1 A, G-2 A, R-1 A, K-1 A), in the
   browser: Edit initiative offers its division's products under another initiative and says what it inherits; a move
   to another division clears the old division's product, named first, and reaches the broker; the Gantt's Milestones
   chip takes the diamonds and the key's milestone line away and back, writing nothing; the add buttons wear the mark
   of what they add; Link a metric's chips narrow the list in Execution and in Product spec, writing nothing. */
add('Layers across the apps: inherited products and a division move; the Milestones chip; the add buttons; Link a metric’s chips', async () => {
  const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
  await broker.saveAs('portfolio', (d) => {
    d.initiatives.push(
      { id: 'INIT-FC-01-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-01', name: 'Coating line commissioning', desc: '', plannedStart: D('2026-10-01'), plannedEnd: D('2027-02-26'), productId: null, modelId: null, order: 3 },
      { id: 'INIT-FC-01-B', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Inline thickness gauge', desc: '', plannedStart: D('2026-11-02'), plannedEnd: D('2027-03-19'), productId: null, modelId: null, order: 4 },
      { id: 'INIT-FC-03', divisionId: 'DIV-FC', name: 'Edge seal redesign', desc: '', plannedStart: D('2026-11-02'), plannedEnd: D('2027-02-26'), productId: 'PRD-FC-1', modelId: null, order: 5 });
    d.objectives.push({ id: 'OBJ-FC-2026Q4-07', divisionId: 'DIV-FC', initiativeId: 'INIT-FC-03', quarter: '2026Q4', statement: 'Halve the edge-seal leak rate', owner: ['erin@celadyne.com'], plannedStart: D('2026-11-09'), plannedEnd: D('2026-12-18'), milestoneIds: [], productId: null, modelId: null, order: 9 });
  });
  const r = await page(FILES.planning + '?tab=gantt');
  await r.page.waitForLoadState('networkidle');
  const p = r.page, editor = p.locator('[aria-label="Editor"]'), pop = p.locator('[data-k="gantt-details"]');
  const rowOf = (key) => p.locator('.pgt-row[data-k="' + key + '"]');
  const bar = (item) => p.locator('button.pgt-bar[data-item="' + item + '"]');
  const port = async () => (await broker.get('portfolio')).doc;
  const field = (re) => editor.locator('label.fld', { hasText: re }).locator('select');
  await bar('init:INIT-FC-01').waitFor({ timeout: 20000 });
  await p.getByRole('group', { name: 'Collapse to' }).getByRole('button', { name: 'Objectives', exact: true }).click();
  const writes0 = r.log.broker.length;
  /* G-1 A, G-2 A: the Milestones chip */
  const msChip = p.locator('[data-help="pgt.showMs"]');
  const nMs = () => p.locator('.pgt-row[data-k^="milestone:"], .pgt-row[data-k^="milestonekr:"], .pgt-row[data-k^="mstep:"]').count();
  T.eq('Milestones: on at first', await msChip.getAttribute('aria-pressed'), 'true');
  T.ok(await nMs() > 0 && /Milestone: planned date, then effective date/.test(await p.locator('.pgt-legend').first().innerText()), 'the diamonds and their key');
  await msChip.click();
  await p.waitForFunction(() => !document.querySelector('.pgt-row[data-k^="milestone:"]'), null, { timeout: 10000 });
  T.eq('off: no diamond rows, the paused chip greyed', [await nMs(), await msChip.getAttribute('aria-pressed'), await p.locator('[data-help="pgt.showPaused"]').isDisabled()], [0, 'false', true]);
  T.ok(!/Milestone: planned date/.test(await p.locator('.pgt-legend').first().innerText()), 'nor in the key');
  await msChip.click();
  await rowOf('milestone:MS-FC-01-01').waitFor({ timeout: 10000 });
  T.eq('back on; the chip wrote nothing', [await msChip.getAttribute('aria-pressed'), stateWrites(r, writes0).length], ['true', 0]);
  /* R-1 A: the add buttons */
  const marks = (key, name) => rowOf(key).getByRole('button', { name: name, exact: true }).locator('svg > *').evaluateAll((els) => els.map((e) => e.tagName.toLowerCase()).join(' '));
  await rowOf('initiative:INIT-FC-01').hover();
  T.eq('an initiative’s: circle +, diamond +, bar +', [await marks('initiative:INIT-FC-01', 'Add objective here'), await marks('initiative:INIT-FC-01', 'Add milestone here'), await marks('initiative:INIT-FC-01', 'Add initiative under this one')], ['circle path', 'path path', 'rect path']);
  await rowOf('division:DIV-FC').hover();
  T.eq('a division’s Add initiative here: bar +', await marks('division:DIV-FC', 'Add initiative here'), 'rect path');
  /* P-2: Inline thickness gauge, two levels under HP6-12 */
  await bar('init:INIT-FC-01-B').click();
  await pop.getByRole('button', { name: 'Edit initiative' }).click();
  T.eq('its Product choices', await field(/^Product/).locator('option').allInnerTexts(), ['None: inherit HP6-12', 'HP membrane']);
  T.ok(await editor.getByText('Inherited from Roll-to-roll membrane scale-up, two levels up. Leave it to keep inheriting, or pick any Fuel Cell product.').isVisible(), 'where it comes from');
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  /* P-3 A: Edge seal redesign to Electrolyzer, under Stack cost-down */
  await bar('init:INIT-FC-03').click();
  await pop.getByRole('button', { name: 'Edit initiative' }).click();
  await field(/^Division/).selectOption('DIV-EL');
  await field(/^Sits under/).selectOption('INIT-EL-02');
  T.eq('HP membrane, until saved', (await field(/^Product/).locator('option:checked').innerText()).trim(), 'HP membrane, cleared when saved');
  await editor.getByRole('button', { name: 'Save initiative', exact: true }).click();
  await editor.getByText(/Its product, HP membrane, is a Fuel Cell one, so it will be cleared: it will inherit Tera stack from Stack cost-down\./).waitFor({ timeout: 10000 });
  T.eq('nothing moved yet', ((await port()).initiatives.find((x) => x.id === 'INIT-FC-03') || {}).divisionId, 'DIV-FC');
  await editor.getByRole('button', { name: 'Move anyway', exact: true }).click();
  await live.waitFor(async () => { const i = ((await port()).initiatives || []).find((x) => x.id === 'INIT-FC-03'); return !!i && i.divisionId === 'DIV-EL'; }, { timeout: 10000, what: 'the move on the broker' });
  const i3 = (await port()).initiatives.find((x) => x.id === 'INIT-FC-03');
  T.eq('under Stack cost-down, its product cleared', [i3.parentId, i3.productId || null, i3.modelId || null], ['INIT-EL-02', null, null]);
  T.eq('Planning wrote only the portfolio', [...new Set(stateWrites(r).map((x) => x.path))], ['/state/portfolio']);
  T.eq('no errors', clean(r), []);
  await r.close();
  /* K-1 A: Execution's Link a metric */
  const x = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(x, 'Loaded ');
  const q = x.page, ed = q.locator('aside[aria-label="Editor"]');
  await q.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  await q.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"]').getByRole('button', { name: 'Link a metric' }).click();
  const show = ed.locator('[aria-label="Show metrics from"]');
  const n0 = await ed.locator('label.kpi-opt').count();
  T.eq('All, lit, counts every metric', [(await show.getByRole('button').first().innerText()).replace(/\s+/g, ' ').trim(), await show.getByRole('button').first().getAttribute('aria-pressed')], ['All ' + n0, 'true']);
  await show.getByRole('button', { name: /^Milestones/ }).click();
  const n1 = await ed.locator('label.kpi-opt').count();
  T.ok(n1 > 0 && n1 < n0 && (await ed.locator('label.kpi-opt').allInnerTexts()).every((t) => /milestone /.test(t)), 'Milestones: their targets only (' + n1 + ' of ' + n0 + ')');
  await show.getByRole('button', { name: /^Milestones/ }).click();
  T.eq('the lit chip again: every one', await ed.locator('label.kpi-opt').count(), n0);
  T.eq('Execution wrote nothing', stateWrites(x).length, 0);
  T.eq('no errors', clean(x), []);
  await x.close();
  /* K-1 A: Product spec's Link a metric */
  const sp = await page(FILES.spec + '?division=DIV-EL');
  await waitText(sp, 'Loaded ');
  const sq = sp.page, sed = sq.locator('aside[aria-label="Editor"]');
  await sq.getByRole('button', { name: 'Link a metric to S1', exact: true }).click();
  const sshow = sed.locator('[aria-label="Show metrics from"]');
  T.eq('its chips', (await sshow.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['All 10', 'Specifications 3', 'This product 6', 'Initiatives 1']);
  await sshow.getByRole('button', { name: /^Initiatives/ }).click();
  T.eq('Initiatives: one', await sed.locator('button.sspec-cand').count(), 1);
  await sshow.getByRole('button', { name: /^All/ }).click();
  T.eq('All: ten', await sed.locator('button.sspec-cand').count(), 10);
  T.eq('Product spec wrote nothing', stateWrites(sp).length, 0);
  T.eq('no errors', clean(sp), []);
  await sp.close();
});

add('Execution: a link, a saved edit, a 412, a poll, Settings', async () => {
  const r = await page(FILES.execution + '?division=DIV-FC&objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'the objective from ?objective= is open');
  T.eq('remembered division', await r.page.evaluate(() => localStorage.getItem('rd_division')), 'DIV-EL');
  await r.page.getByRole('button', { name: 'End objective' }).first().click();
  await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'End objective' }).click();
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), { timeout: 10000, what: 'the end state on the broker' });
  T.eq('one PUT, to EXEC-DIV-EL, answered 200', puts(r).map((x) => x.path + ' ' + x.status), ['/state/EXEC-DIV-EL 200']);
  await waitText(r, 'Saved');
  await broker.saveAs('EXEC-DIV-EL', (doc) => { doc.keyResults.find((k) => k.objectiveId === 'OBJ-EL-2026Q4-01').statement = 'Edited by another editor'; });
  await r.page.getByRole('button', { name: 'Reopen' }).click();
  await r.page.getByRole('alertdialog', { name: 'Reopen this objective?' }).getByRole('button', { name: 'Reopen', exact: true }).click();
  await live.waitFor(async () => !((await broker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), { timeout: 10000, what: 'the reopening on the broker' });
  T.ok(puts(r).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 412), 'the stale save got 412');
  T.ok(await has(r, 'Edited by another editor'), 'their change is on the page');
  T.eq('and on the broker, with the reopening', (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.objectiveId === 'OBJ-EL-2026Q4-01').statement, 'Edited by another editor');
  await broker.saveAs('EXEC-DIV-EL', (doc) => { doc.keyResults.find((k) => k.objectiveId === 'OBJ-EL-2026Q4-01').statement = 'Renamed again elsewhere'; });
  await r.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await waitText(r, 'Updated from another editor.');
  T.ok(await has(r, 'Renamed again elsewhere'), 'the poll brought the change in');
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await waitText(r, 'Load from the broker');
  const st = await r.text();
  T.ok(!/Simulate|Go offline|Restore the sample data|teammate/.test(st), 'Settings: no simulations');
  T.eq('the token is never on the page', st.includes(broker.token), false);
  T.eq('no errors', clean(r, /status of 412/), []);
  await r.close();
});

add('Execution: Revise plan saves the new finish to the portfolio', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  const p = r.page;
  await p.getByRole('button', { name: 'Stage-gates', exact: true }).click();
  await p.getByRole('button', { name: 'Revise plan' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('textbox', { name: 'Committed finish' }).fill('2027-01-08');
  await ed.getByRole('textbox', { name: 'Why this revision' }).fill('End-to-end check.');
  await ed.getByRole('button', { name: /^Commit v\d+$/ }).click();
  await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PUT' && x.path === '/state/portfolio' && x.status === 200), { timeout: 10000, what: 'the portfolio PUT' });
  await settled(r);
  const P = (await broker.get('portfolio')).doc;
  const o = P.objectives.find((x) => x.id === 'OBJ-EL-2026Q4-01');
  T.ok(o && o.plannedEnd > 0, 'the portfolio on the broker has a planned finish');
  T.eq('written: the portfolio and EXEC-DIV-EL', [...new Set(puts(r).filter((x) => x.status === 200).map((x) => x.path))].sort(), ['/state/EXEC-DIV-EL', '/state/portfolio']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Execution: Revise plan removes a workstream with its gates, renames one, adds one; one PUT; Plan history and Compare say so', async () => {
  /* November 24, Corey: "allow entire workstreams to be deleted or added so that the plan history can reflect those
     changes." A drill objective of its own: Build (a passed cell build, a screen), Teardown (one gate with a target and
     a reading); no plan versions yet, so the commit writes v1 and v2. Cleaned up after. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const iso = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayY = (d) => { const t = new Date(Date.UTC(2020, 0, 1) + d * 86400000); return MON[t.getUTCMonth()] + ' ' + t.getUTCDate() + ', ' + t.getUTCFullYear(); };
  const nowQ = (() => { const t = new Date(Date.UTC(2020, 0, 1) + today * 86400000); return t.getUTCFullYear() + 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1); })();
  const OBJ = 'OBJ-WSREV-1', WA = 'SGSET-WSREV-1-1', WB = 'SGSET-WSREV-1-2', g = (i) => 'SG-WSREV-1-' + i;
  await broker.saveAs('portfolio', (doc) => { doc.objectives.push({ id: OBJ, divisionId: 'DIV-EL', initiativeId: null, quarter: nowQ, statement: 'Workstream revision drill', owner: ['corey@celadyne.com'],
    plannedStart: today - 30, plannedEnd: today + 90, milestoneIds: [], productId: null, modelId: null, order: 98 }); return doc; });
  await broker.saveAs('EXEC-DIV-EL', (doc) => {
    doc.stageGateSets = (doc.stageGateSets || []).concat([{ id: WA, objectiveId: OBJ, name: 'Build', order: 0, chained: true }, { id: WB, objectiveId: OBJ, name: 'Teardown', order: 1, chained: true }]);
    doc.stageGates.push(
      { id: g(1), objectiveId: OBJ, setId: WA, name: 'Cell build', intention: null, gate_id: null, plannedDate: today - 4, actualDate: today - 5, status: 'passed', order: 0 },
      { id: g(2), objectiveId: OBJ, setId: WA, name: 'Screen', intention: null, gate_id: null, plannedDate: today + 10, actualDate: null, status: 'pending', order: 1 },
      { id: g(3), objectiveId: OBJ, setId: WB, name: 'Teardown', intention: null, gate_id: null, plannedDate: today + 20, actualDate: null, status: 'pending', order: 2 });
    doc.kpis.push({ id: 'KPI-WSREV-1-1', objectiveId: OBJ, hostType: 'stageGate', hostId: g(3), name: 'Thinning', targetType: 'demonstration', direction: 'down', target: 10, unit: '%', groupId: null, isDefiner: true, order: 0 });
    doc.kpiUpdates.push({ id: 'UPD-WSREV-1', kpiId: 'KPI-WSREV-1-1', value: 14, timestamp: Date.now(), note: '' });
    return doc;
  });
  const r = await page(FILES.execution + '?objective=' + OBJ + '&tab=gates');
  await waitText(r, 'Loaded Electrolyzer.');
  const p = r.page;
  await waitText(r, 'Teardown');
  await p.locator('[data-k="gates-history"]').getByRole('button', { name: 'Revise plan' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Name of workstream A', { exact: true }).fill('Build and test');
  await ed.getByRole('button', { name: 'Remove workstream Teardown from the plan' }).click();
  await waitText(r, 'Will be removed with its gate, its 1 target and 1 reading.');
  T.eq('a removed workstream offers no name box or Add gate', [await ed.getByLabel('Name of workstream B', { exact: true }).count(), await ed.getByRole('button', { name: 'Add a gate to Teardown' }).count()], [0, 0]);
  await ed.getByRole('button', { name: 'Add workstream' }).click();
  await ed.getByLabel('Name of workstream C', { exact: true }).fill('Validation');
  await ed.getByRole('button', { name: 'Add a gate to Validation' }).click();
  await ed.getByLabel('Gate name, new gate', { exact: true }).fill('Burst test');
  await ed.getByLabel('Planned date, Burst test', { exact: true }).fill(iso(today + 30));
  /* the screen dragged into Validation, by its handle, in Chromium; dropping it on the removed Teardown does nothing */
  const handle = ed.locator('[data-k="rp-' + g(2) + '"] .handle');
  await handle.dragTo(ed.locator('[data-k="rpws-' + WB + '"]'));
  T.eq('nothing joins a removed workstream', await ed.locator('[data-k="rpws-' + WB + '"] [data-k="rp-' + g(2) + '"]').count(), 0);
  await handle.dragTo(ed.locator('[data-k^="rpws-new-ws-"]'));
  await live.waitFor(async () => (await ed.locator('[data-k^="rpws-new-ws-"] [data-k="rp-' + g(2) + '"]').count()) === 1, { timeout: 5000, what: 'the screen in Validation' });
  T.ok((await ed.innerText()).includes('1 workstream added, 1 workstream removed, 1 workstream renamed, 1 gate added, 1 gate removed'), 'the draft counts');
  await ed.getByLabel('Why this revision').fill('Teardown dropped; validation added.');
  const before = r.log.broker.length;
  await ed.getByRole('button', { name: 'Commit v2' }).click();
  await waitText(r, 'Revised plan committed as v2.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
  await settled(r);
  T.eq('one PUT, of EXEC-DIV-EL only', stateWrites(r, before).filter((x) => x.status === 200).map((x) => x.path), ['/state/EXEC-DIV-EL']);
  const d = (await broker.get('EXEC-DIV-EL')).doc;
  T.eq('on the broker: Build renamed, Teardown gone, Validation added under a new id',
    d.stageGateSets.filter((x) => x.objectiveId === OBJ).map((x) => [x.id, x.name]), [[WA, 'Build and test'], ['SGSET-WSREV-1-3', 'Validation']]);
  T.eq('…the teardown gone with its target and reading; the screen and the burst test in Validation',
    [d.stageGates.filter((x) => x.objectiveId === OBJ).map((x) => [x.name, x.setId]).sort(), d.kpis.filter((k) => k.id === 'KPI-WSREV-1-1').length, d.kpiUpdates.filter((u) => u.id === 'UPD-WSREV-1').length],
    [[['Burst test', 'SGSET-WSREV-1-3'], ['Cell build', WA], ['Screen', 'SGSET-WSREV-1-3']], 0, 0]);
  const vs = RD.planVersionsOf(d, OBJ);
  const df = RD.diffPlanSnapshots(vs[0].snapshot, vs[1].snapshot);
  T.eq('v1 then v2; v2 names the workstreams', [vs.map((v) => v.v), df.wsRemoved.map((x) => x.name + ': ' + x.gates.map((y) => y.name)), df.wsAdded.map((x) => x.name + ': ' + x.gates.map((y) => y.name)),
    df.wsRenamed.map((x) => x.from + ' > ' + x.to), df.wsMoved.map((x) => x.name + ': ' + x.fromName + ' > ' + x.toName)],
    [[1, 2], ['Teardown: Teardown'], ['Validation: Burst test'], ['Build > Build and test'], ['Screen: Build > Validation']]);
  const row = p.locator('[data-k="pv-2"]');
  T.eq('Plan history: v2\'s chips', (await row.locator('.tag').allInnerTexts()).map((x) => x.trim()), ['1 workstream added', '1 workstream removed', '1 workstream renamed', '1 gate added', '1 gate removed', '1 changed workstream']);
  await row.getByRole('button', { name: 'Compare to v1' }).click();
  await waitText(r, 'Compare v1 and v2');
  const cmp = await ed.innerText();
  T.ok(['Workstream Validation, with Burst test, ' + dayY(today + 30), 'Workstream Teardown, with Teardown', 'Workstream Build to Build and test', 'Screen: Build to Validation'].every((x) => cmp.includes(x)), 'Compare names each change');
  await ed.getByRole('button', { name: 'Close' }).last().click();
  T.eq('no errors', clean(r), []);
  await r.close();
  /* a reload reads the same from the broker */
  const r2 = await page(FILES.execution + '?objective=' + OBJ + '&tab=gates');
  await waitText(r2, 'Loaded Electrolyzer.');
  await waitText(r2, 'Validation');
  const t2 = await r2.text();
  T.ok(t2.includes('Build and test') && !/Workstream [A-Z]\s*Teardown/.test(t2), 'reloaded: the tab shows the revised workstreams');
  T.eq('reloaded: no errors', clean(r2), []);
  await r2.close();
  /* clean up */
  await broker.saveAs('EXEC-DIV-EL', (doc) => {
    doc.stageGateSets = doc.stageGateSets.filter((x) => x.objectiveId !== OBJ);
    doc.stageGates = doc.stageGates.filter((x) => x.objectiveId !== OBJ);
    doc.kpis = doc.kpis.filter((k) => k.objectiveId !== OBJ);
    doc.planVersions = (doc.planVersions || []).filter((v) => v.objectiveId !== OBJ);
    return doc;
  });
  await broker.saveAs('portfolio', (doc) => { doc.objectives = doc.objectives.filter((o) => o.id !== OBJ); return doc; });
});

/* December 21 (R-1 to R-5): Revise plan holds a locked plan's target edits, a moved commitment, predecessors and gate ID
   in its draft; nothing reaches the broker until Commit, which writes them in one PUT; Plan history's Compare names each
   target's old and new value. Sales revises its locked plan the same way, beside Build revised plan. */
add('Revise plan, in the draft: a locked plan’s targets, commitment, predecessor and gate ID wait for Commit; one PUT; Compare names each change; Sales too', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const iso = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayY = (d) => { const t = new Date(Date.UTC(2020, 0, 1) + d * 86400000); return MON[t.getUTCMonth()] + ' ' + t.getUTCDate() + ', ' + t.getUTCFullYear(); };
  const nowQ = (() => { const t = new Date(Date.UTC(2020, 0, 1) + today * 86400000); return t.getUTCFullYear() + 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1); })();
  const OBJ = 'OBJ-RVD-1', W = 'SGSET-RVD-1-1', g = (i) => 'SG-RVD-1-' + i, BD = 'OBJ-BD-2026Q4-01';
  /* locked by records of their own (the day after they started), so the scenario means the same on any day */
  const lockRec = (P, objId) => { const o = P.objectives.find((x) => x.id === objId); (P.planLockLog = P.planLockLog || []).push({ id: 'LK-' + objId + '-1', objectiveId: objId, act: 'locked', day: o.plannedStart + 1, by: CTO.email, reason: 'Freeze for the review' }); };
  await broker.saveAs('portfolio', (doc) => {
    doc.objectives.push({ id: OBJ, divisionId: 'DIV-EL', initiativeId: null, quarter: nowQ, statement: 'Revise plan draft drill', owner: ['corey@celadyne.com'],
      plannedStart: today - 30, plannedEnd: today + 90, milestoneIds: [], productId: null, modelId: null, order: 97 });
    doc.planLock = { on: true, days: 14, since: today - 400, by: CTO.email };
    lockRec(doc, OBJ); lockRec(doc, BD);
    return doc;
  });
  await broker.saveAs('EXEC-DIV-EL', (doc) => {
    doc.stageGateSets = (doc.stageGateSets || []).concat([{ id: W, objectiveId: OBJ, name: 'Durability', order: 0, chained: true }]);
    doc.stageGates.push(
      { id: g(1), objectiveId: OBJ, setId: W, name: 'Screen', intention: null, gate_id: null, plannedDate: today + 10, baselineDate: today + 10, actualDate: null, status: 'pending', order: 0 },
      { id: g(2), objectiveId: OBJ, setId: W, name: 'Review', intention: null, gate_id: null, plannedDate: today + 20, actualDate: null, status: 'pending', order: 1 });
    doc.kpis.push({ id: 'KPI-RVD-1-1', objectiveId: OBJ, hostType: 'stageGate', hostId: g(1), name: 'Decay rate', targetType: 'demonstration', direction: 'down', target: 10, unit: 'µV/h', groupId: null, isDefiner: true, order: 0 },
      { id: 'KPI-RVD-1-2', objectiveId: OBJ, hostType: 'stageGate', hostId: g(1), name: 'Crossover', targetType: 'demonstration', direction: 'down', target: 1, unit: '%', groupId: null, isDefiner: true, order: 1 });
    doc.kpiUpdates.push({ id: 'UPD-RVD-1', kpiId: 'KPI-RVD-1-2', value: 0.6, timestamp: Date.now(), note: '' });
    return doc;
  });
  const r = await page(FILES.execution + '?objective=' + OBJ + '&tab=gates');
  try {
    await waitText(r, 'Loaded Electrolyzer.');
    const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
    await waitText(r, 'Review');
    await p.locator('[data-help="gates.lockRevise"]').click();
    await waitText(r, 'Drafting v2');
    const opened = r.log.broker.length;
    /* R-1, R-2: the screen's decay limit tightened and its crossover target removed, in the draft */
    await ed.locator('[data-help="gates.revTargets"][data-hid="' + g(1) + '"]').click();
    await waitText(r, 'Changes here are saved with the revision when you commit v2; Cancel on Revise plan throws them away.');
    await ed.getByRole('button', { name: 'Actions for Decay rate', exact: true }).click();
    await ed.getByRole('menuitem', { name: 'Edit target', exact: true }).click();
    await waitText(r, 'Saved with the revision when you commit v2.');
    await ed.getByLabel('Target', { exact: true }).fill('8');
    await ed.getByRole('button', { name: 'Save target', exact: true }).click();
    await waitText(r, 'Target changed in the draft.');
    await waitText(r, 'was ≤ 10 µV/h');
    await ed.getByRole('button', { name: 'Actions for Crossover', exact: true }).click();
    await ed.getByRole('menuitem', { name: 'Remove target', exact: true }).click();
    await waitText(r, 'Will be removed with its 1 reading.');
    await ed.getByRole('button', { name: 'Done', exact: true }).click();
    /* R-4: the committed screen moved a week, its commitment with it; R-5: the review waits two days for it, gate ID RV-2 */
    await ed.getByLabel('Planned date, Screen', { exact: true }).fill(iso(today + 17));
    await ed.getByLabel('Planned date, Screen', { exact: true }).press('Tab');
    await waitText(r, 'Its commitment moves with it to ' + dayY(today + 17) + '.');
    await ed.locator('[data-help="gates.revDetails"][data-hid="' + g(2) + '"]').click();
    await ed.getByLabel('Add a predecessor').selectOption(g(1));
    await ed.locator('.gates-rdet-lag input').last().fill('2');
    await ed.locator('.gates-rdet-lag input').last().press('Tab');
    await ed.getByRole('button', { name: 'Add', exact: true }).click();
    await ed.getByLabel('Gate ID', { exact: true }).fill('RV-2');
    await ed.getByLabel('Gate ID', { exact: true }).press('Tab');
    await waitText(r, 'Was: none');
    await ed.getByRole('button', { name: 'Done', exact: true }).click();
    await waitText(r, '1 target changed, 1 target removed, 1 commitment moved, predecessors changed on 1 gate, 1 gate’s details changed');
    await settled(r);
    T.eq('nothing reached the broker while drafting', stateWrites(r, opened), []);
    await ed.getByLabel('Why this revision').fill('Rig 2 is down for a week');
    await ed.getByLabel('Why this revision').press('Tab');
    const before = r.log.broker.length;
    await ed.getByRole('button', { name: 'Commit v2', exact: true }).click();
    await waitText(r, 'Revised plan committed as v2.');
    await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
    await settled(r);
    T.eq('one PUT, of EXEC-DIV-EL only', stateWrites(r, before).filter((x) => x.status === 200).map((x) => x.path), ['/state/EXEC-DIV-EL']);
    const d = (await broker.get('EXEC-DIV-EL')).doc;
    const gg = (id) => d.stageGates.find((x) => x.id === id);
    T.eq('on the broker: the target, the removed one and its reading, the date and its commitment, the gate ID, the predecessor',
      [d.kpis.find((k) => k.id === 'KPI-RVD-1-1').target, d.kpis.some((k) => k.id === 'KPI-RVD-1-2'), d.kpiUpdates.some((u) => u.id === 'UPD-RVD-1'),
        gg(g(1)).plannedDate, gg(g(1)).baselineDate, gg(g(2)).gate_id, (d.stageGateEdges || []).filter((e) => e.toGate === g(2)).map((e) => [e.fromGate, e.lagDays])],
      [8, false, false, today + 17, today + 17, 'RV-2', [[g(1), 2]]]);
    T.eq('v1 Locked, v2 Stage-gates with the reason', RD.planVersionsOf(d, OBJ).map((v) => [v.v, v.kind, v.reason]), [[1, 'lock', 'Freeze for the review'], [2, 'gates', 'Rig 2 is down for a week']]);
    /* Plan history and Compare */
    await p.locator('[data-help="gates.lockHist"]').click();
    await waitText(r, 'Compare to v1');
    await ed.getByRole('button', { name: 'Compare to v1', exact: true }).click();
    await waitText(r, 'Compare v1 and v2');
    const cmp = await ed.innerText();
    T.ok(['Screen, Decay rate: at most 10 µV/h to at most 8 µV/h', 'Screen: Crossover (was at most 1 %)', 'Screen: ' + dayY(today + 10) + ' to ' + dayY(today + 17) + ', with its date',
      'Review: now after Screen (+2 days)', 'Review: none to RV-2'].every((x) => cmp.includes(x)), 'Compare names each change');
    await ed.getByRole('button', { name: 'Close' }).last().click();
    await waitText(r, 'Plan history');
    await ed.getByRole('button', { name: 'Done', exact: true }).click();
    await live.waitFor(async () => (await p.locator('aside[aria-label="Editor"]').count()) === 0, { timeout: 5000, what: 'Plan history closed' });
    /* a draft cancelled writes nothing */
    await p.locator('[data-help="gates.lockRevise"]').click();
    await waitText(r, 'Drafting v3');
    await ed.locator('[data-help="gates.revTargets"][data-hid="' + g(1) + '"]').click();
    await ed.getByRole('button', { name: 'Actions for Decay rate', exact: true }).click();
    await ed.getByRole('menuitem', { name: 'Edit target', exact: true }).click();
    await ed.getByLabel('Target', { exact: true }).fill('7');
    await ed.getByRole('button', { name: 'Save target', exact: true }).click();
    await waitText(r, 'Target changed in the draft.');
    await ed.getByRole('button', { name: 'Done', exact: true }).click();
    const c0 = r.log.broker.length;
    await ed.getByRole('button', { name: 'Cancel', exact: true }).click();
    await settled(r);
    T.eq('Cancel: nothing written, the target as committed', [stateWrites(r, c0), (await broker.get('EXEC-DIV-EL')).doc.kpis.find((k) => k.id === 'KPI-RVD-1-1').target], [[], 8]);
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); }

  /* Sales: BD locked; Revise plan beside the revised plan's Build revised plan; one PUT of BIZ-DIV-BD */
  const sl = await page(FILES.sales + '?objective=' + BD + '&tab=gates');
  try {
    await waitText(sl, 'Loaded ');
    const p = sl.page, ed = p.locator('aside[aria-label="Editor"]');
    await waitText(sl, 'Interconnection study scoped');
    await p.locator('[data-help="gates.cuRecommit"]').click();
    await waitText(sl, 'Enact plan revision');
    await ed.getByRole('button', { name: 'Cancel', exact: true }).click();
    await p.locator('[data-help="gates.lockRevise"]').click();
    await waitText(sl, 'Drafting v2');
    await ed.locator('[data-help="gates.revTargets"][data-hid="SG-BD-2026Q4-01-2"]').click();
    await ed.getByRole('button', { name: 'Actions for Pilot sites with a study plan', exact: true }).click();
    await ed.getByRole('menuitem', { name: 'Edit target', exact: true }).click();
    await ed.getByLabel('Target', { exact: true }).fill('4');
    await ed.getByRole('button', { name: 'Save target', exact: true }).click();
    await waitText(sl, 'Target changed in the draft.');
    await ed.getByRole('button', { name: 'Done', exact: true }).click();
    await ed.getByLabel('Why this revision').fill('A fourth utility joined the pilot');
    await ed.getByLabel('Why this revision').press('Tab');
    const before = sl.log.broker.length;
    await ed.getByRole('button', { name: 'Commit v2', exact: true }).click();
    await waitText(sl, 'Revised plan committed as v2.');
    await live.waitFor(async () => puts(sl, before).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
    await settled(sl);
    T.eq('Sales: one PUT, of BIZ-DIV-BD only', stateWrites(sl, before).filter((x) => x.status === 200).map((x) => x.path), ['/state/BIZ-DIV-BD']);
    const d = (await broker.get('BIZ-DIV-BD')).doc;
    T.eq('on the broker: the target; v1 Locked, v2 Stage-gates', [d.kpis.find((k) => k.hostId === 'SG-BD-2026Q4-01-2').target, RD.planVersionsOf(d, BD).map((v) => v.kind)], [4, ['lock', 'gates']]);
    T.eq('Sales: no errors', clean(sl), []);
  } finally { await sl.close(); }
});

/* ---------------------------------------------------------------------------------------------- safe saving (December 21) */
/* two people at once on the real pages and the real broker (F-1, F-2; D-1, D-5, D-6): one goes offline, both change things,
   and the first one comes back. claude/suite-audit.md; the merges themselves are in test/saving.js and the live suites */
const goOffline = async (r) => { await r.ctx.setOffline(true); await r.page.evaluate(() => window.dispatchEvent(new Event('offline'))); };
const goOnline = async (r) => { await r.ctx.setOffline(false); await r.page.evaluate(() => window.dispatchEvent(new Event('online'))); };
/* the other editors' saves, now rather than at the next 25 s poll */
const pollNow = (r) => r.page.evaluate(() => window.dispatchEvent(new Event('online')));
const noteLines = async (r) => (await r.page.locator('.nt').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
/* a page kept offline logs its failed requests, and a save that meets another one logs the 412 */
const OFF_OK = /status of 412|ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|Failed to load resource/;

add('Safe saving: Corey offline and Toru on one objective: each one’s change is kept; the progress both set is named with both values, and put back', async () => {
  const EL1 = 'OBJ-EL-2026Q4-01', KR2 = 'KR-EL-2026Q4-01-2', G3 = 'SG-EL-2026Q4-01-3', url = FILES.execution + '?objective=' + EL1 + '&tab=krs';
  const doc = async () => (await broker.get('EXEC-DIV-EL')).doc, kr = async () => (await doc()).keyResults.find((k) => k.id === KR2);
  const a = await page(url), b = await page(url, { hubSession: LEAD });
  try {
    await waitText(a, 'Loaded '); await waitText(b, 'Loaded ');
    const set = async (r, v) => { if (!(await r.page.getByLabel('Progress of KR2', { exact: true }).count())) await r.page.locator('[data-k="' + KR2 + '"] button.kr-main').click(); await r.page.getByLabel('Progress of KR2', { exact: true }).fill(String(v)); };
    const was = (await kr()).progress;
    await goOffline(a);
    await set(a, 80);
    await a.page.locator('button.nav, [data-help^="exec.tab"]').first().waitFor();
    /* and a gate of the same objective, which Toru doesn't touch */
    await a.page.getByRole('button', { name: 'Stage-gates', exact: true }).click();
    await a.page.locator('[data-k="ws-SGSET-EL-2026Q4-01-1"]').getByRole('button', { name: '1,000 h endurance hold', exact: true }).first().click();
    const ed = a.page.locator('aside[aria-label="Editor"]');
    await ed.getByLabel('Name', { exact: true }).fill('Endurance hold, 1,000 h at 80 °C');
    await ed.getByRole('button', { name: 'Save gate', exact: true }).click();
    T.eq('offline: nothing of Corey’s on the broker', [(await kr()).progress, (await doc()).stageGates.find((g) => g.id === G3).name], [was, '1,000 h endurance hold']);
    /* Toru: the same progress, and the key result's own wording */
    await set(b, 95);
    await live.waitFor(async () => (await kr()).progress === 95, { timeout: 10000, what: 'Toru’s 95% on the broker' });
    await broker.saveAs('EXEC-DIV-EL', (d) => { d.keyResults.find((k) => k.id === KR2).statement = 'Reworded by Toru'; });
    await goOnline(a);
    await waitText(a, 'Your 80% replaced their 95%.', 40000);
    const d1 = await doc();
    T.eq('on the broker: the later 80%, Toru’s wording, Corey’s gate', [d1.keyResults.find((k) => k.id === KR2).progress, d1.keyResults.find((k) => k.id === KR2).statement, d1.stageGates.find((g) => g.id === G3).name], [80, 'Reworded by Toru', 'Endurance hold, 1,000 h at 80 °C']);
    T.eq('one message, about that alone', await noteLines(a), ['Your save replaced someone else’s change KR2, progress Your 80% replaced their 95%. Put 95% back']);
    /* it stays; Toru's page takes the merge in, and is told nothing was lost of his but by Corey's page */
    await a.page.waitForTimeout(6000);
    T.eq('still there', (await noteLines(a)).length, 1);
    await pollNow(b);
    await waitText(b, 'Updated from another editor.');
    T.eq('Toru’s page: the value as it is now, and no message', [await b.page.getByLabel('Progress of KR2', { exact: true }).inputValue(), await noteLines(b)], ['80', []]);
    await a.page.getByRole('button', { name: 'Put 95% back', exact: true }).click();
    await live.waitFor(async () => (await kr()).progress === 95, { timeout: 10000, what: 'the 95% back on the broker' });
    T.eq('the message goes', await noteLines(a), []);
    T.eq('Corey: no errors', clean(a, OFF_OK), []);
    T.eq('Toru: no errors', clean(b), []);
  } finally { await a.close(); await b.close(); }
});

add('Safe saving: a gate’s editor open while Toru saves the gate: his date comes in, marked, and Save keeps both; deleted by him, it says so and saves nothing', async () => {
  const EL1 = 'OBJ-EL-2026Q4-01', G3 = 'SG-EL-2026Q4-01-3', NAME = '1,000 h endurance hold';
  const gate = async () => (await broker.get('EXEC-DIV-EL')).doc.stageGates.find((g) => g.id === G3) || null;
  const r = await page(FILES.execution + '?objective=' + EL1 + '&tab=gates');
  try {
    await waitText(r, 'Loaded ');
    const ed = r.page.locator('aside[aria-label="Editor"]'), open = (n) => r.page.locator('[data-k="ws-SGSET-EL-2026Q4-01-1"]').getByRole('button', { name: n, exact: true }).first().click();
    const g0 = await gate();
    await open(NAME);
    await ed.getByLabel('Name', { exact: true }).fill('Endurance hold');
    await broker.saveAs('EXEC-DIV-EL', (d) => { Object.assign(d.stageGates.find((g) => g.id === G3), { plannedDate: g0.plannedDate + 7, intention: 'Run by Toru’s team' }); });
    await pollNow(r);
    await waitText(r, 'Changed by someone else while this was open.');
    T.eq('his date is in the editor, with what is typed here', [await ed.getByLabel('Name', { exact: true }).inputValue(), (await ed.locator('.chg').count()) >= 1], ['Endurance hold', true]);
    await ed.getByRole('button', { name: 'Save gate', exact: true }).click();
    await live.waitFor(async () => (await gate()).name === 'Endurance hold', { timeout: 10000, what: 'the gate on the broker' });
    const g1 = await gate();
    T.eq('both on the broker', [g1.name, g1.plannedDate, g1.intention], ['Endurance hold', g0.plannedDate + 7, 'Run by Toru’s team']);
    T.eq('no save was refused: the editor was up to date', puts(r).map((x) => x.status), [200]);
    await open('Endurance hold');
    await ed.getByLabel('Name', { exact: true }).fill('Endurance hold, again');
    await broker.saveAs('EXEC-DIV-EL', (d) => { d.stageGates = d.stageGates.filter((g) => g.id !== G3); });
    await pollNow(r);
    await waitText(r, 'Someone else deleted this while it was open, so it can’t be saved.');
    if (await ed.getByRole('button', { name: 'Save gate', exact: true }).count()) await ed.getByRole('button', { name: 'Save gate', exact: true }).click();
    await r.page.waitForTimeout(3000);
    T.eq('it stays deleted, and nothing was written', [await gate(), puts(r).length], [null, 1]);
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

add('Safe saving: the CTO locks a plan while Toru, offline, changes a gate and posts a reading: the reading goes in, the gate waits for a revision that opens filled in', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const EL1 = 'OBJ-EL-2026Q4-01', G2 = 'SG-EL-2026Q4-01-2', t0 = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000 - Date.UTC(2020, 0, 1)) / 86400000), now = new Date();
  const doc = async () => (await broker.get('EXEC-DIV-EL')).doc, gate = async () => (await doc()).stageGates.find((g) => g.id === G2);
  /* it started yesterday, in this quarter, so its lock date hasn't come */
  await broker.saveAs('portfolio', (P) => { Object.assign(P.objectives.find((o) => o.id === EL1), { plannedStart: t0 - 1, plannedEnd: t0 + 77, quarter: now.getFullYear() + 'Q' + (Math.floor(now.getMonth() / 3) + 1) }); P.planLock = { on: true, days: 14, since: t0 - 300 }; });
  const b = await page(FILES.execution + '?objective=' + EL1 + '&tab=gates', { hubSession: LEAD }), a = await page(FILES.execution + '?objective=' + EL1);
  try {
    await waitText(a, 'Loaded '); await waitText(b, 'Loaded ');
    const name0 = (await gate()).name, ed = b.page.locator('aside[aria-label="Editor"]');
    await goOffline(b);
    await b.page.locator('[data-k="ws-SGSET-EL-2026Q4-01-1"]').getByRole('button', { name: name0, exact: true }).first().click();
    await ed.getByLabel('Name', { exact: true }).fill('Durability screen, 700 h');
    await ed.getByRole('button', { name: 'Save gate', exact: true }).click();
    await b.page.getByRole('button', { name: 'Key results', exact: true }).click();
    await b.page.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
    await b.page.getByRole('button', { name: /^(Add readings|Readings) for High-frequency resistance$/ }).first().click();
    await b.page.getByLabel('New reading for High-frequency resistance').first().fill('58.5');
    await b.page.getByLabel('New reading for High-frequency resistance').first().press('Enter');
    /* the CTO locks it now */
    await a.page.locator('[data-help="plk.head"]').first().click();
    await a.page.getByRole('menuitem', { name: 'Lock now…', exact: true }).click();
    await a.page.locator('aside[aria-label="Editor"]').getByLabel('Reason').fill('Freeze for the review');
    await a.page.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Lock now', exact: true }).click();
    await live.waitFor(async () => RD.planVersionsOf(await doc(), EL1).slice(-1)[0].kind === 'lock', { timeout: 10000, what: 'the lock on the broker' });
    await goOnline(b);
    await waitText(b, 'The plan was locked while you were editing.', 40000);
    T.eq('the gate is as it was locked, and the reading is in', [(await gate()).name, (await doc()).kpiUpdates.filter((u) => u.value === 58.5).map((u) => u.by)], [name0, [LEAD.email]]);
    T.eq('said by name, with the way to do it', await noteLines(b), ['One of your changes wasn’t saved ' + name0 + ' The plan was locked while you were editing. Your new name, “Durability screen, 700 h”, wasn’t saved. Revise plan Your other change is saved.']);
    await b.page.locator('.nt').getByRole('button', { name: 'Revise plan', exact: true }).click();
    await ed.getByText('Durability screen, 700 h').first().waitFor({ timeout: 10000 }).catch(() => {});
    T.ok((await ed.innerText()).includes('Durability screen, 700 h') || (await ed.locator('input').evaluateAll((l) => l.some((x) => x.value === 'Durability screen, 700 h'))), 'the revision opens with it filled in');
    await ed.getByLabel('Why this revision').fill('A longer screen');
    await ed.getByLabel('Why this revision').press('Tab');
    await ed.getByRole('button', { name: /^Commit .*v\d+$/ }).click();
    await live.waitFor(async () => (await gate()).name === 'Durability screen, 700 h', { timeout: 10000, what: 'the revision on the broker' });
    const v = RD.planVersionsOf(await doc(), EL1).slice(-1)[0];
    T.eq('committed by Toru, with his reason', [v.committedBy, v.reason], [LEAD.email, 'A longer screen']);
    T.eq('Toru: no errors', clean(b, OFF_OK), []);
    T.eq('the CTO: no errors', clean(a), []);
  } finally { await a.close(); await b.close(); }
});

add('A closed objective: its final score kept on the broker whatever arrives after; read-only in Execution, My Projects and Planning; who may reopen it', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const EL1 = 'OBJ-EL-2026Q4-01', NAME = 'Qualify the 10-cell short stack for durability testing', url = FILES.execution + '?objective=' + EL1;
  const doc = async () => (await broker.get('EXEC-DIV-EL')).doc, rec = async () => RD.objectiveEndState((await doc()).objectiveState, EL1);
  const score = async () => { const P = (await broker.get('portfolio')).doc, docs = {}; for (const id of ['EXEC-DIV-EL', 'EXEC-DIV-FC', 'SPEC-DIV-EL', 'SPEC-DIV-FC', 'BIZ-DIV-BD', 'BIZ-DIV-PT']) docs[id] = (await broker.get(id)).doc; return RD.objectiveScore(EL1, RD.withPortfolio(P, docs)); };
  const big = (r) => r.page.locator('.shl-big').first().innerText().then((t) => t.trim());
  const live0 = await score();
  const r = await page(url);
  try {
    await waitText(r, 'Loaded ');
    const shown = await big(r);
    await r.page.getByRole('button', { name: 'End objective', exact: true }).first().click();
    const ed = r.page.locator('aside[aria-label="Editor"]');
    T.eq('the panel shows the score it will keep', await ed.locator('.shl-big').innerText().then((t) => t.trim()), shown);
    await ed.getByRole('radio', { name: /^Achieved/ }).click();
    await ed.getByRole('button', { name: 'End objective', exact: true }).click();
    await live.waitFor(async () => !!(await rec()), { timeout: 10000, what: 'the end record on the broker' });
    const e = await rec();
    T.eq('the record: the engine’s score, today', [e.status, Math.round(e.score * 100), Object.keys(e.krs).length > 0, e.scoredDay != null], ['achieved', Math.round(live0 * 100), true, true]);
    await waitText(r, 'Everything on this page is read-only until it’s reopened.');
    T.eq('no way to change it', [await r.page.getByRole('button', { name: 'End objective', exact: true }).count(), await r.page.getByRole('button', { name: 'Record readings', exact: true }).count()], [0, 0]);
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); }
  /* a reading that would have moved it (an old page, a script): the score stands, on every reader of the engine */
  const kpi = (await doc()).kpis.find((k) => k.objectiveId === EL1 && k.hostType === 'keyResult' && k.target != null && typeof k.target !== 'object');
  await broker.saveAs('EXEC-DIV-EL', (d) => { d.kpiUpdates.push({ id: 'UPD-E2E-LATE', kpiId: kpi.id, value: 1e6, timestamp: Date.now(), by: 'late@celadyne.com' }); });
  T.eq('the engine over the broker’s documents: the recorded score', Math.round((await score()) * 100), Math.round((await rec()).score * 100));
  /* My Projects: Toru, its owner, has no value to post on it; Planning refuses to edit it */
  const m = await page(FILES.mine + '?quarter=all', { hubSession: LEAD });
  try {
    await waitText(m, NAME);
    await m.page.getByRole('button', { name: 'Expand all' }).click();
    const krs = (await doc()).kpis.filter((k) => k.objectiveId === EL1 && k.name).map((k) => k.name);
    const labels = await m.page.getByRole('button', { name: /^(Update|Post a reading for) / }).evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
    T.eq('My Projects: none of its readings can be posted', labels.filter((l) => krs.some((n) => l === 'Post a reading for ' + n) && !/Interfacial/.test(l)), []);
    T.eq('My Projects: no errors', clean(m), []);
  } finally { await m.close(); }
  const q = await page(FILES.planning);
  try {
    await q.page.waitForLoadState('networkidle');
    await waitText(q, NAME);
    await q.page.getByRole('button', { name: 'Structure', exact: true }).click();
    await q.page.getByRole('button', { name: 'More actions for ' + NAME }).click();
    await q.page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await waitText(q, 'Reopen it in Execution to change it.');
    T.eq('Planning: nothing opened, nothing written', [await q.page.locator('aside[aria-label="Editor"]').count(), puts(q).length], [0, 0]);
    T.eq('Planning: no errors', clean(q), []);
  } finally { await q.close(); }
  /* Priya reads who can reopen it; Toru, its lead, reopens it, asked first */
  const p = await page(url, { hubSession: PRIYA });
  try {
    await waitText(p, 'Its owners, its division’s lead, the CTO or the CEO can reopen it.');
    T.eq('Priya: no Reopen', await p.page.getByRole('button', { name: 'Reopen', exact: true }).count(), 0);
    T.eq('the score it was closed with, though a reading came after', await big(p), String(Math.round((await rec()).score)));
  } finally { await p.close(); }
  const t = await page(url, { hubSession: LEAD });
  try {
    await waitText(t, 'Loaded ');
    await t.page.getByRole('button', { name: 'Reopen', exact: true }).click();
    const ask = t.page.getByRole('alertdialog', { name: 'Reopen this objective?' });
    T.ok(/Its final score of \d+ is dropped\./.test(await ask.innerText()), 'it says what goes');
    await ask.getByRole('button', { name: 'Reopen', exact: true }).click();
    await live.waitFor(async () => !(await rec()), { timeout: 10000, what: 'the reopening on the broker' });
    await t.page.getByRole('button', { name: 'End objective', exact: true }).first().waitFor({ timeout: 10000 });
    T.ok(true, 'it can be changed again');
    T.eq('Toru: no errors', clean(t), []);
  } finally { await t.close(); }
});

add('A new version of the page: New version loads it and comes back to the same view; by itself once the tab is hidden, never with something typed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-e2e-ver-')), F0 = FILES.execution, html0 = fs.readFileSync(path.join(PAGES, F0), 'utf8');
  const vers = JSON.parse(fs.readFileSync(path.join(PAGES, 'version.json'), 'utf8')), v0 = vers[F0].v;
  const publish = (v) => { fs.writeFileSync(path.join(dir, F0), html0.split("'" + v0 + "'").join("'" + v + "'")); fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify(Object.assign({}, vers, { [F0]: Object.assign({}, vers[F0], { v: v }) }))); };
  publish(v0);
  const own = await live.serve({ files: { [F0]: path.join(dir, F0), 'version.json': path.join(dir, 'version.json') } });
  const r = await live.open(browser, own.url(F0 + '?objective=OBJ-EL-2026Q4-01'), { hubSession: CTO });
  const back = () => r.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  const mark = (x) => r.page.evaluate((v) => { window.__mark = v; }, x), marked = () => r.page.evaluate(() => window.__mark || '');
  const nv = r.page.locator('[data-help="ui.newver"]');
  try {
    await waitText(r, 'Loaded ');
    /* the same version: nothing */
    await back(); await r.page.waitForTimeout(1500);
    T.eq('this version is the newest: no button', await nv.count(), 0);
    /* where the person is: the RAID log, and a key result opened on the way */
    await r.page.getByRole('button', { name: 'RAID log', exact: true }).click();
    await waitText(r, 'Assumptions');
    publish('e2e-two');
    await back();
    await nv.waitFor({ timeout: 10000 });
    await mark('one');
    await nv.click();
    const pop = r.page.getByRole('dialog', { name: 'New version' });
    T.ok(/^A newer version is out Published (today at \d+:\d\d [AP]M|.+ at .+)\. This page is from .+\. It loads by itself once this tab is in the background, /.test((await pop.innerText()).replace(/\s+/g, ' ').trim()), 'when it was published, and which one this is: ' + (await pop.innerText()).replace(/\s+/g, ' '));
    await pop.getByRole('button', { name: 'Load it now', exact: true }).click();
    await live.waitFor(async () => (await marked().catch(() => 'one')) === '', { timeout: 15000, what: 'the page to load again' });
    await waitText(r, 'Loaded ');
    await waitText(r, 'Assumptions');
    T.eq('the new version, on the same tab, and no button', [await r.page.evaluate((v) => document.documentElement.innerHTML.includes("'" + v + "'"), 'e2e-two'), await r.page.getByRole('button', { name: 'RAID log', exact: true }).getAttribute('aria-current') || await r.page.getByRole('button', { name: 'RAID log', exact: true }).getAttribute('aria-pressed') || '', await nv.count()].slice(0, 1).concat([await nv.count()]), [true, 0]);
    /* a newer one yet, with something typed in a panel: hidden, it waits */
    publish('e2e-three');
    await back();
    await nv.waitFor({ timeout: 10000 });
    await mark('two');
    await r.page.getByRole('button', { name: 'Stage-gates', exact: true }).click();
    await r.page.locator('[data-k="ws-SGSET-EL-2026Q4-01-1"]').getByRole('button', { name: '1,000 h endurance hold', exact: true }).first().click();
    const ed = r.page.locator('aside[aria-label="Editor"]');
    await ed.getByLabel('Name', { exact: true }).fill('Half-typed');
    await hidePage(r);
    await r.page.waitForTimeout(8000);
    T.eq('hidden with something typed: it waits, and what was typed is there', [await marked(), await ed.getByLabel('Name', { exact: true }).inputValue()], ['two', 'Half-typed']);
    await back();
    await ed.getByRole('button', { name: 'Cancel', exact: true }).click();
    const drop = r.page.getByRole('button', { name: 'Discard changes', exact: true });
    if (await drop.count()) await drop.click();
    await r.page.mouse.move(5, 5);
    await hidePage(r);
    await live.waitFor(async () => (await marked().catch(() => 'two')) === '', { timeout: 40000, what: 'the page to load by itself' });
    await waitText(r, 'Loaded ');
    T.ok(await r.page.evaluate((v) => document.documentElement.innerHTML.includes("'" + v + "'"), 'e2e-three'), 'loaded by itself once hidden, with nothing open');
    await r.page.locator('[data-k="ws-SGSET-EL-2026Q4-01-1"]').first().waitFor({ timeout: 10000 });
    T.ok(true, 'on the tab the person was on');
    T.eq('nothing written', stateWrites(r).length, 0);
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); await own.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

add('January: Execution, Sales and My Projects keep last quarter’s open objectives at the top until each is ended or moved', async () => {
  /* the page's clock two weeks into the next quarter after the sample's */
  const at = '2027-01-14T10:00:00', EL1 = 'Qualify the 10-cell short stack for durability testing';
  const jan = async (file, o) => { const r = await live.open(browser, site.url(file), { hubSession: Object.assign({ ttlMs: 90 * 86400000 }, o || CTO), goto: false }); await r.page.clock.install({ time: new Date(at) }); await r.page.goto(site.url(file), { waitUntil: 'load' }); await r.page.clock.resume(); return r; };
  await broker.saveAs('portfolio', (P) => { const o = P.objectives.find((x) => x.id === 'OBJ-BD-2026Q4-01'); if (!P.objectives.some((x) => /^OBJ-BD-2027Q1/.test(x.id))) P.objectives.push(Object.assign({}, o, { id: 'OBJ-BD-2027Q1-09', quarter: '2027Q1', statement: 'Close two pilot orders in Q1' })); });
  const groups = async (r) => (await r.page.locator('.grp').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  const r = await jan(FILES.execution + '?division=DIV-EL');
  try {
    await waitText(r, 'Loaded ');
    T.eq('Execution: the group, before this quarter’s, with the button that closes it (December 22)', await groups(r), ['Still open from Q4 2026 Close Q4', 'Q1 2027']);
    T.ok(await r.page.locator('.obj', { hasText: EL1 }).count() === 1, 'with the objective nobody ended');
    T.ok(!/Q4 2026/.test((await r.page.locator('h1').first().innerText())) && !(await r.page.locator('h1').first().innerText()).includes(EL1), 'the page opens on this quarter’s own');
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); }
  const s2 = await jan(FILES.sales);
  try { await waitText(s2, 'Loaded '); await waitText(s2, 'Still open from Q4 2026'); T.eq('Sales: no errors', clean(s2), []); } finally { await s2.close(); }
  const m = await jan(FILES.mine, LEAD);
  try { await waitText(m, '2 of them still open from Q4 2026'); T.ok(await m.page.getByText('From Q4 2026', { exact: true }).first().isVisible(), 'My Projects: a group for them, on top of the tree'); T.eq('My Projects: no errors, nothing written', [clean(m), stateWrites(m).length], [[], 0]); } finally { await m.close(); }
});

/* ---------------------------------------------------------------------------------------------- closing a quarter (December 22) */
/* the real pages in the first days of January, on the real broker: claude/quarter-close-small-screens.md, C-1 B, C-3 B. What
   a close stores is test/quarter.js's and test/sc_quarter.js's; here, that it is saved whole, in three documents, once */
const FCQ = 'OBJ-FC-2026Q4-01', FCQ2 = 'OBJ-FC-2026Q4-02', FCNEW = 'OBJ-FC-2027Q1-C26Q4-01';
const inJan = async (file, o, text) => { const r = await live.open(browser, site.url(file), { hubSession: Object.assign({ ttlMs: 90 * 86400000 }, o || CTO), goto: false }); await r.page.clock.install({ time: new Date('2027-01-05T10:00:00') }); await r.page.goto(site.url(file), { waitUntil: 'load' }); await r.page.clock.resume(); if (file !== FILES.planning) await waitText(r, text || 'Loaded '); return r; };
const endRec = (d, id) => (d.objectiveState || []).filter((x) => x.objectiveId === id && /^(achieved|abandoned|continued)$/.test(x.status))[0] || null;
const qcSheet = (r) => r.page.locator('aside[aria-label="Editor"]');
const qcCard = (r, id) => r.page.locator('[data-k="qc-' + id + '"]');
const bareDoc = (d) => { const x = JSON.parse(JSON.stringify(d)); ['updatedAt', 'rev', 'savedAt', 'savedBy', 'updatedBy'].forEach((k) => delete x[k]); return x; };

add('January: the CTO closes Fuel Cell’s Q4: one continues, one is achieved; the plan, the division’s document and the orders are each saved once, and it can be taken back', async () => {
  const before = { P: (await broker.get('portfolio')).doc, d: (await broker.get('EXEC-DIV-FC')).doc, o: (await broker.get('orders')).doc };
  const r = await inJan(FILES.execution + '?division=DIV-FC');
  try {
    await r.page.locator('[data-k="close-q"]').click();
    await qcCard(r, FCQ).getByRole('radio', { name: 'Continue in Q1 2027' }).click();
    await qcCard(r, FCQ2).getByRole('radio', { name: 'Achieved' }).click();
    const score = (await qcCard(r, FCQ).locator('.qc-num').innerText()).trim(), start = (await qcCard(r, FCQ).locator('[data-k="qc-start"]').innerText()).trim();
    const w0 = r.log.broker.length;
    await qcSheet(r).locator('[data-k="qc-save"]').click();
    await live.waitFor(async () => { const o = (await broker.get('orders')).doc.orders['ord-1041']; return o.deliveringObjectiveId === FCNEW; }, { timeout: 15000, what: 'the order handed over on the broker' });
    const P = (await broker.get('portfolio')).doc, d = (await broker.get('EXEC-DIV-FC')).doc, O = (await broker.get('orders')).doc, nu = P.objectives.find((x) => x.id === FCNEW);
    T.eq('the plan: one new objective, which continues it', [nu && nu.quarter, nu && nu.continues, P.objectives.length, objOf(P, FCQ).continuedIn], ['2027Q1', FCQ, before.P.objectives.length + 1, FCNEW]);
    T.eq('the division’s document: both closed, with their scores', [endRec(d, FCQ).status, endRec(d, FCQ).to, Math.abs(endRec(d, FCQ).score - Number(score)) < 1, endRec(d, FCQ2).status, endRec(d, FCQ2).score != null], ['continued', FCNEW, true, 'achieved', true]);
    T.ok(d.keyResults.some((k) => k.objectiveId === FCNEW) && d.stageGates.some((g) => g.objectiveId === FCNEW), 'with the work on the new one');
    T.eq('the orders: the open one goes on, the shipped one stays', [O.orders['ord-1041'].deliveringObjectiveId, O.orders['ord-1036'].deliveringObjectiveId], [FCNEW, FCQ]);
    T.eq('saved in that order, each once', stateWrites(r, w0).map((x) => x.path.replace('/state/', '') + ' ' + x.status), ['portfolio 200', 'EXEC-DIV-FC 200', 'orders 200']);
    /* both pages, loaded afresh by someone else */
    const b = await inJan(FILES.execution + '?objective=' + FCNEW, { email: 'erin@celadyne.com', orgRole: 'lead' });
    try {
      await waitText(b, 'Continued from Q4 2026, which closed at ' + score + '.');
      T.ok((await b.page.locator('[data-k="score-panel"]').innerText()).indexOf(start.replace(/^.* starts at /, '')) >= 0, 'it starts where the sheet said: ' + start);
      T.eq('a lead isn’t offered to take it back', await b.page.locator('[data-k="q-back"]').count(), 0);
      await b.page.locator('[data-k="q-prev"]').click(); await waitText(b, 'This page is the record of Q4 2026, so nothing on it changes.');
      T.eq('the closed page: its score', (await b.page.locator('.shl-big').innerText()).trim(), score);
      T.eq('Erin: no errors, nothing written', [clean(b), stateWrites(b).length], [[], 0]);
    } finally { await b.close(); }
    /* Planning, for the CEO: what is left there, and My Projects draws both */
    const c = await inJan(FILES.planning, { email: 'dana@celadyne.com', orgRole: 'ceo' });
    try { await c.page.locator('[data-k="qcq-2026Q4"]').waitFor({ timeout: 10000 }); T.ok(/Fuel Cell/.test(await c.page.locator('[data-k="qcp-2026Q4-DIV-FC"]').innerText()), 'Planning’s Overview: the division, with what is still open'); T.eq('Dana: no errors, nothing written', [clean(c), stateWrites(c).length], [[], 0]); } finally { await c.close(); }
    /* taken back */
    await r.page.goto(site.url(FILES.execution + '?objective=' + FCQ), { waitUntil: 'load' }); await waitText(r, 'Loaded ');
    await r.page.locator('[data-k="q-back"]').click(); await r.page.getByRole('button', { name: 'Take it back', exact: true }).click();
    await live.waitFor(async () => (await broker.get('orders')).doc.orders['ord-1041'].deliveringObjectiveId === FCQ, { timeout: 15000, what: 'the order back on the broker' });
    const P2 = (await broker.get('portfolio')).doc, d2 = (await broker.get('EXEC-DIV-FC')).doc;
    T.eq('the plan as it was', bareDoc(P2).objectives, bareDoc(before.P).objectives);
    T.eq('and the division’s records, but for the one achieved', [d2.stageGates.filter((g) => g.objectiveId === FCQ).map((g) => [g.id, g.plannedDate]).sort(), d2.keyResults.filter((k) => k.objectiveId === FCQ).map((k) => k.id).sort(), endRec(d2, FCQ), endRec(d2, FCQ2).status],
      [before.d.stageGates.filter((g) => g.objectiveId === FCQ).map((g) => [g.id, g.plannedDate]).sort(), before.d.keyResults.filter((k) => k.objectiveId === FCQ).map((k) => k.id).sort(), null, 'achieved']);
    T.eq('Corey: no errors', clean(r), []);
  } finally { await r.close(); }
});

add('January: a lead ends the objective the CTO, offline, continues: the lead’s stands, nothing is left of the other, and the CTO’s second one is saved', async () => {
  const P0 = (await broker.get('portfolio')).doc, r = await inJan(FILES.execution + '?division=DIV-FC');
  try {
    await goOffline(r);
    await r.page.locator('[data-k="close-q"]').click();
    await qcCard(r, FCQ).getByRole('radio', { name: 'Continue in Q1 2027' }).click();
    await qcCard(r, FCQ2).getByRole('radio', { name: 'Continue in Q1 2027' }).click();
    await qcSheet(r).locator('[data-k="qc-save"]').click();
    await waitText(r, '2 continue in Q1 2027.');
    await broker.saveAs('EXEC-DIV-FC', (d) => { d.objectiveState = (d.objectiveState || []).concat([{ objectiveId: FCQ, status: 'achieved', endedDay: 2556, note: 'Done', by: 'erin@celadyne.com', score: 80, raw: 80, krs: {}, scoredDay: 2561 }]); });
    await goOnline(r);
    await waitText(r, 'Someone else ended it at the same moment, as achieved on Dec 31, 2026. That stands, so it wasn’t continued.', 40000);
    await live.waitFor(async () => { const P = (await broker.get('portfolio')).doc, o = (await broker.get('orders')).doc.orders['ord-1041']; return !P.objectives.some((x) => x.id === FCNEW) && o.deliveringObjectiveId === FCQ; }, { timeout: 20000, what: 'the plan and the orders letting go of it' });
    await r.page.waitForTimeout(3000);
    const P = (await broker.get('portfolio')).doc, d = (await broker.get('EXEC-DIV-FC')).doc, second = P.objectives.filter((x) => x.continues);
    T.eq('Erin’s stands', [endRec(d, FCQ).status, endRec(d, FCQ).by, objOf(P, FCQ).continuedIn], ['achieved', 'erin@celadyne.com', undefined]);
    T.eq('the second one went on', [second.map((x) => x.continues), endRec(d, FCQ2).status, endRec(d, FCQ2).to, d.keyResults.some((k) => k.objectiveId === second[0].id)], [[FCQ2], 'continued', second[0].id, true]);
    T.eq('and nothing else in the plan changed', P.objectives.length, P0.objectives.length + 1);
    T.eq('one message', (await noteLines(r)).length, 1);
    T.eq('no errors', clean(r, OFF_OK), []);
  } finally { await r.close(); }
});

add('January: the CTO, offline, and the CEO continue the same objective: one new objective, the first one’s, and the CTO is told', async () => {
  const a = await inJan(FILES.execution + '?division=DIV-FC'), b = await inJan(FILES.execution + '?division=DIV-FC', { email: 'dana@celadyne.com', orgRole: 'ceo' });
  const close = async (r, end) => { await r.page.locator('[data-k="close-q"]').click(); await qcCard(r, FCQ).getByRole('radio', { name: 'Continue in Q1 2027' }).click(); if (end) await qcCard(r, FCQ).getByLabel('New planned end').fill(end); await qcSheet(r).locator('[data-k="qc-save"]').click(); await waitText(r, '1 continues in Q1 2027.'); };
  try {
    await goOffline(a); await close(a);
    await close(b, '2027-03-05');
    await live.waitFor(async () => (await broker.get('orders')).doc.orders['ord-1041'].deliveringObjectiveId === FCNEW, { timeout: 15000, what: 'Dana’s on the broker' });
    const P1 = (await broker.get('portfolio')).doc, d1 = (await broker.get('EXEC-DIV-FC')).doc;
    await goOnline(a);
    await waitText(a, 'Someone else closed it at the same moment, and it continues in Q1 2027. That stands.', 40000);
    await a.page.waitForTimeout(3000);
    const P = (await broker.get('portfolio')).doc, d = (await broker.get('EXEC-DIV-FC')).doc;
    T.eq('the plan and the document are Dana’s', [P.objectives, d.keyResults, d.stageGates, d.objectiveState], [P1.objectives, d1.keyResults, d1.stageGates, d1.objectiveState]);
    T.eq('one new objective', P.objectives.filter((x) => x.continues === FCQ).map((x) => [x.id, x.plannedEnd]), [[FCNEW, 2620]]);
    T.eq('one message', (await noteLines(a)).length, 1);
    T.eq('no errors', [clean(a, OFF_OK), clean(b)], [[], []]);
  } finally { await a.close(); await b.close(); }
});

/* December 22: Orders opened on This year, which on January 1 left out every order before it, the open ones too */
add('January: Orders opens on the last 12 months, so what is left to ship stays in its totals and lists', async () => {
  const r = await inJan(FILES.orders, CTO, 'Needs attention');
  try {
    const pick = r.page.locator('select[aria-label="Period"]:visible'), tab = (n) => r.page.getByRole('navigation', { name: 'Orders pages' }).getByRole('button', { name: n }).click();
    const tile = async () => (await r.page.locator('.oa-tile[data-k="toship"]').innerText()).replace(/\s+/g, ' ').trim();
    T.eq('the period, and what is left to ship', [await pick.inputValue(), await tile()], ['last12', 'To ship $294,000 4 open orders']);
    await tab('Ship Out Samples');
    await waitText(r, '4 lines in 4 orders');
    T.ok(true, 'Ship Out Samples lists the open orders’ lines');
    await pick.selectOption('year');
    await waitText(r, 'No orders received in this period.');
    await tab('Overview');
    T.eq('This year has none yet', [await pick.inputValue(), await tile()], ['year', 'To ship $0 0 open orders']);
    T.eq('no errors, nothing written', [clean(r), stateWrites(r).length], [[], 0]);
  } finally { await r.close(); }
});

/* December 22: the nightly backups (broker/backup_routes.py, mods/bak): from the page to the broker's disk and back */
add('Planning: a document put back from a backup, by the CTO alone, and seen by everyone', async () => {
  const r = await page(FILES.planning), p = r.page, other = await live.open(browser, site.url(FILES.planning + '?tab=structure'), { hubSession: LEAD });
  const key = (k) => p.locator('[data-help="' + k + '"]:visible'), said = async (k) => (await p.locator('[data-k="' + k + '"]').innerText()).replace(/\s+/g, ' ').trim();
  const list = async (k) => (await p.locator('[data-k="' + k + '"] li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  const openAt = async (n) => { await key('bak.openCopy').nth(n).click(); await p.locator('[data-k="bak-copy"] .bak-doc, [data-k="bak-same"]').first().waitFor({ timeout: 10000 }); };
  const inits = async () => (await broker.get('portfolio')).doc.initiatives.map((i) => i.name);
  try {
    await waitText(r, 'Mean of division scores'); await waitText(other, 'Structure');
    await key('plan.settings').first().click();
    await p.waitForFunction(() => /backup is in/.test((document.querySelector('[data-k="bak-settings"]') || {}).innerText || ''), null, { timeout: 10000 });
    T.ok(/^Backups Last night’s backup is in: .+ Every document is copied each night at \d{1,2}:00 [AP]M, and kept 30 nights, then one a month for a year\. See backups Back up now Only .+ see this\.$/.test(await said('bak-settings')), 'Settings says last night’s is in: ' + await said('bak-settings'));
    T.eq('and the Overview says nothing of it', await p.locator('[data-k="bak-warn"]').count(), 0);
    await key('bak.open').click(); await p.locator('.bak-r').first().waitFor({ timeout: 10000 });
    T.eq('two nights, and what changed in the last', [await p.locator('.bak-r').count(), await p.locator('.bak-r .bak-what').first().innerText()], [2, 'Changed since the one before: the plan and Electrolyzer’s Execution document.']);
    /* the older one: the plan, compared with what the broker has now */
    await openAt(1);
    T.eq('what has changed since', await p.locator('.bak-doc').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['The plan', 'Electrolyzer in Execution']);
    await p.locator('[data-k="bakd-portfolio"] input').check();
    await p.locator('[data-k="bakd-sum-portfolio"]').waitFor({ timeout: 10000 });
    T.eq('what would change', [await said('bakd-sum-portfolio'), await list('portfolio-back'), (await list('portfolio-was')).length], ['1 thing goes back to how it was and 1 comes back.', ['Initiative “Second-source ionomer”'], 1]);
    /* someone saves the plan first: nothing goes back, and theirs is in what would change */
    await broker.saveAs('portfolio', (d) => { d.objectives[0].statement = 'Saved while the CTO was looking'; });
    await p.locator('.bak-sure input').check(); await key('bak.restore').click();
    await waitText(r, 'while you were looking, so nothing was put back.');
    T.eq('nothing went back', (await inits()).includes('Second-source ionomer'), false);
    await p.locator('[data-k="portfolio-was"] li', { hasText: 'Saved while the CTO was looking' }).waitFor({ timeout: 10000 });
    T.ok(true, 'theirs is in what would change now');
    const v = (await broker.get('portfolio')).version;
    await p.locator('.bak-sure input').check(); await key('bak.restore').click();
    await waitText(r, 'What was replaced is kept as a backup too.');
    const doc = (await broker.get('portfolio'));
    T.eq('then the plan is as it was that night, as its next version', [doc.version, doc.doc.initiatives.some((i) => i.name === 'Second-source ionomer'), doc.doc.objectives[0].statement === 'Saved while the CTO was looking'], [v + 1, true, false]);
    T.eq('Execution’s document isn’t touched', (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.trackingType === 'percentage').progress !== 5, true);
    T.eq('the page wrote no document itself', stateWrites(r).length, 0);
    await p.locator('.bak-r .bak-what', { hasText: 'Before Corey Staller restored the plan' }).first().waitFor({ timeout: 10000 });     // the list is read again after the message
    T.eq('what it replaced is at the top of the list, by whom', await p.locator('.bak-r .bak-what').first().innerText().then((t) => t.replace(/\s+/g, ' ')), 'Before Corey Staller restored the plan Changed since the one before: the plan.');
    /* everyone else's page has it at its next look */
    await other.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
    await other.page.waitForFunction(() => document.body.innerText.includes('Second-source ionomer'), null, { timeout: 40000 });
    T.ok(true, 'a page open elsewhere shows the initiative again');
    /* and back: from the backup kept just before */
    await openAt(0);
    await p.locator('[data-k="bakd-portfolio"] input').check(); await p.locator('[data-k="bakd-sum-portfolio"]').waitFor({ timeout: 10000 });
    await p.locator('.bak-sure input').check(); await key('bak.restore').click();
    await live.waitFor(async () => (await broker.get('portfolio')).doc.objectives[0].statement === 'Saved while the CTO was looking', { timeout: 15000, what: 'the plan as it stood' });
    T.eq('undone', (await inits()).includes('Second-source ionomer'), false);
    /* a real file: a zip with a JSON for each document */
    await key('ui.close').first().click(); await key('plan.settings').first().click(); await key('bak.open').click();
    const row = p.locator('.bak-r', { hasText: 'Changed since the one before: the plan and Electrolyzer’s Execution document.' });
    const [d] = await Promise.all([p.waitForEvent('download'), row.locator('[data-help="bak.file"]').click()]);
    const buf = fs.readFileSync(await d.path());
    T.ok(/^rd-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(d.suggestedFilename()) && buf.slice(0, 2).toString() === 'PK' && buf.includes('manifest.json') && buf.includes('portfolio.json'), 'Download gives that night’s zip: ' + d.suggestedFilename());
    /* Back up now */
    const n = await p.locator('.bak-r').count();
    await key('bak.take').click(); await waitText(r, 'Backed up. It’s the newest in the list.');
    await p.waitForFunction((k) => document.querySelectorAll('.bak-r').length === k + 1, n, { timeout: 10000 });
    T.ok(/^Asked for by Corey Staller/.test(await p.locator('.bak-r .bak-what').first().innerText()), 'Back up now adds one, by whom');
    /* a lead: no Backups on the page, and the broker refuses him by his own sign-in; nobody without one */
    await other.page.locator('[data-help="plan.settings"]:visible').first().click();
    await other.page.locator('.sheet h2', { hasText: 'Settings' }).waitFor({ timeout: 5000 });
    T.eq('a lead’s Settings has no Backups, and his page never asked', [await other.page.locator('[data-k="bak-settings"]').count(), other.log.broker.filter((x) => /^\/backups/.test(x.path)).length], [0, 0]);
    const as = async (h) => (await broker.api('/backups', { headers: h || {} })).status, tok = (who) => ({ 'X-Hub-Session': live.hubToken(live.hubSession(who.email, who.orgRole), HUB_SECRET) });
    T.eq('the broker: the CTO, a lead, a forged sign-in, none', [await as(tok(CTO)), await as(tok(LEAD)), await as({ 'X-Hub-Session': tok(CTO)['X-Hub-Session'].slice(0, -4) + 'AAAA' }), await as()], [200, 403, 401, 401]);
    T.eq('no errors', [clean(r, PROVOKED), clean(other)], [[], []]);
  } finally { await r.close(); await other.close(); }
});

/* ---------------------------------------------------------------------------------------------- who changed what, and who may (December 22; N-4) */
/* The rules are on in this run unless a section goes back to the trial, so every other section shows too that nothing a
   page lets someone do is turned down. claude/who-changed-what.md; the pages' side against a broker in memory:
   test/sc_who_live.js; the broker's own: activity_broker.test.py */
const NO_SIGN = /status of (401|403|429)/;
/* these sections are about the rules being on, so they are, also in a run on trial */
const rulesWere = () => ARGS.indexOf('--trial') < 0;
const addOn = (title, fn) => add(title, async () => { await rulesOn(true); try { await fn(); } finally { await rulesOn(rulesWere()); } });
const hubDo = async (act, body) => { const r = await broker.api('/hub/users/' + act, { method: 'POST', body: body, token: live.hubToken(live.hubSession(CTO.email, CTO.orgRole), HUB_SECRET) }); if (r.status !== 200) throw new Error('/hub/users/' + act + ' -> ' + r.status + ' ' + r.text.slice(0, 200)); return r.body; };
const askHistory = (path, who) => broker.api(path, { headers: broker.signed(who) });
const WHO_OBJ = 'OBJ-EL-2026Q4-01', WHO_KR = 'KR-EL-2026Q4-01-2';
const elDoc = async () => (await broker.get('EXEC-DIV-EL')).doc, elKr = async () => (await elDoc()).keyResults.find((k) => k.id === WHO_KR);
const setKr2 = async (r, v) => { if (!(await r.page.getByLabel('Progress of KR2', { exact: true }).count())) await r.page.locator('[data-k="' + WHO_KR + '"] button.kr-main').click(); await r.page.getByLabel('Progress of KR2', { exact: true }).fill(String(v)); };
/* the dialog is on the screen, whole, and in front: what a person could read and use */
const inView = (loc) => loc.evaluate((e) => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && e.contains(t); });

addOn('Who is saving: nobody signed in, so the page is view only until someone signs in on it; then it saves in that name, and the next page is signed in too', async () => {
  await setPeople({ [LEAD.email]: { pin: '246810' } });
  const r = await page(FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs', { hubSession: null });
  try {
    await waitText(r, 'View only: this page isn’t signed in to the Hub.');
    T.eq('no way to change anything yet', [await r.page.getByRole('button', { name: 'End objective', exact: true }).count(), await r.page.locator('[data-k="act-last"]').count()], [0, 0]);
    await r.page.getByRole('button', { name: 'Sign in to make changes', exact: true }).click();
    const d = r.page.getByRole('dialog', { name: 'Sign in to make changes' });
    await d.waitFor();
    T.ok(await inView(d), 'the dialog is whole on the screen, in front');
    T.eq('the cursor is in Email', await r.page.evaluate(() => (document.activeElement || {}).type), 'email');
    await d.getByLabel('Email').fill(LEAD.email);
    await d.getByLabel('PIN').fill('000000');
    await d.getByRole('button', { name: 'Sign in', exact: true }).click();
    await d.getByText('Email or PIN is incorrect. 4 more tries, then a 15-minute wait.').waitFor({ timeout: 10000 });
    await d.getByLabel('PIN').fill('246810');
    await d.getByLabel('PIN').press('Enter');
    await waitText(r, 'Signed in as Toru Hayashi.');
    T.eq('the dialog and the banner are gone', [await d.count(), await r.page.locator('[data-k="signed-out"]').count()], [0, 0]);
    const h = await r.page.evaluate(() => JSON.parse(localStorage.getItem('hub_session_v1')));
    T.eq('the Hub’s own record, with no PIN in it', [h.email, h.orgRole, h.leadDivisions, typeof h.token, h.expiresAt - h.issuedAt, JSON.stringify(h).includes('246810')], [LEAD.email, 'lead', ['DIV-EL'], 'string', 30 * 86400000, false]);
    await setKr2(r, 66);
    await live.waitFor(async () => (await elKr()).progress === 66, { timeout: 10000, what: 'the progress on the broker' });
    const of = (await askHistory('/activity/of?ref=' + WHO_OBJ)).body;
    T.eq('kept in Toru’s name, from Execution', [of.saves[0].by, of.saves[0].app, of.saves[0].kind], [LEAD.email, 'exec', 'save']);
    await waitText(r, 'You changed it just now');
    /* the next page in this browser: signed in, with nothing to ask */
    const p2 = await r.ctx.newPage();
    await p2.goto(site.url(FILES.mine), { waitUntil: 'load' });
    await live.waitFor(async () => (await live.words(p2)).includes('You changed it'), { timeout: 20000, what: 'whose change it was, in My Projects' });
    T.eq('My Projects is signed in too', await p2.locator('[data-k="signed-out"]').count(), 0);
    T.eq('no errors', clean(r, NO_SIGN), []);
  } finally { await r.close(); }
});

addOn('A sign-in that ends with a change on the page: the change waits there, the PIN is asked for, and it saves', async () => {
  await setPeople({ [LEAD.email]: { pin: '246810' } });
  const r = await page(FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs', { hubSession: LEAD });
  try {
    await waitText(r, 'Loaded ');
    const was = (await elKr()).progress;
    await hubDo('reset-pin', { email: LEAD.email, pin: '135791' });          // an admin gives him a new PIN: every sign-in of his ends
    await setKr2(r, 67);
    const d = r.page.getByRole('dialog', { name: 'Sign in to save your changes' });
    await d.waitFor({ timeout: 15000 });
    T.ok(await inView(d), 'the dialog is whole on the screen, in front');
    T.eq('his name is there, only the PIN is asked for', [await d.getByText('Toru Hayashi').count(), await d.getByLabel('Email').count(), await r.page.evaluate(() => (document.activeElement || {}).type)], [1, 0, 'password']);
    T.eq('nothing saved, nothing lost', [(await elKr()).progress, puts(r).map((x) => x.status), await r.page.getByLabel('Progress of KR2', { exact: true }).inputValue()], [was, [401], '67']);
    await d.getByRole('button', { name: 'Not now', exact: true }).click();
    await waitText(r, 'What you changed isn’t saved yet: your Hub sign-in has ended.');
    await r.page.getByRole('button', { name: 'Sign in to save it', exact: true }).click();
    await d.getByLabel('PIN').fill('135791');
    await d.getByRole('button', { name: 'Sign in', exact: true }).click();
    await waitText(r, 'Signed in. What you changed is saved.');
    T.eq('on the broker', (await elKr()).progress, 67);
    T.eq('no errors', clean(r, NO_SIGN), []);
  } finally { await r.close(); }
});

addOn('A page inside Confluence: it asks for the sign-in there, saves there, and another embedded page is signed in too', async () => {
  await setPeople({ [LEAD.email]: { pin: '246810' } });
  const f = path.join(require('os').tmpdir(), 'calm-e2e-wiki.html');
  fs.writeFileSync(f, '<!doctype html><title>Wiki</title><iframe id="a" style="width:1300px;height:900px" src="' + site.url(FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs') + '"></iframe><iframe id="b" style="width:1300px;height:700px"></iframe>');
  const host = await live.serve({ files: { 'wiki.html': f } });
  const r = await live.open(browser, host.url('wiki.html'), { hubSession: null, viewport: { width: 1360, height: 1000 } });
  try {
    const a = r.page.frameLocator('#a');
    await a.getByText('View only: this page isn’t signed in to the Hub.').waitFor({ timeout: 20000 });
    await a.getByRole('button', { name: 'Sign in to make changes', exact: true }).click();
    const d = a.getByRole('dialog', { name: 'Sign in to make changes' });
    T.ok(/so other embedded pages open signed in too/.test(await d.innerText()), 'it says it once covers them all');
    await d.getByLabel('Email').fill(LEAD.email);
    await d.getByLabel('PIN').fill('246810');
    await d.getByRole('button', { name: 'Sign in', exact: true }).click();
    await a.getByText('Signed in as Toru Hayashi.').waitFor({ timeout: 15000 });
    await a.locator('[data-k="' + WHO_KR + '"] button.kr-main').click();
    await a.getByLabel('Progress of KR2', { exact: true }).fill('68');
    await live.waitFor(async () => (await elKr()).progress === 68, { timeout: 10000, what: 'the embedded page’s save' });
    await r.page.evaluate((u) => { document.getElementById('b').src = u; }, site.url(FILES.mine));
    const b = r.page.frameLocator('#b');
    await b.getByText('You changed it').first().waitFor({ timeout: 20000 });
    T.eq('the second one asks for nothing', await b.locator('[data-k="signed-out"]').count(), 0);
  } finally { await r.close(); await host.close(); }
});

addOn('A change the broker turns down: Toru’s role changes while he works; what he may no longer do goes back and is said, his other change is saved', async () => {
  await broker.saveAs('portfolio', (P) => { P.objectives.find((o) => o.id === WHO_OBJ).owner = [PRIYA.email]; });
  const r = await page(FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs', { hubSession: LEAD });
  try {
    await waitText(r, 'Loaded ');
    await hubDo('edit', { email: LEAD.email, role: 'user', orgRole: 'ic', leadDivisions: [], leadUnits: [] });
    await goOffline(r);
    await setKr2(r, 69);
    await r.page.waitForTimeout(1200);                       // a step of its own
    await r.page.getByRole('button', { name: 'End objective', exact: true }).first().click();
    const ed = r.page.locator('aside[aria-label="Editor"]');
    await ed.getByRole('radio', { name: /^Abandoned/ }).click();
    await ed.getByRole('button', { name: 'End objective', exact: true }).click();
    await goOnline(r);
    await waitText(r, 'One of your changes wasn’t saved', 40000);
    T.eq('said: what, who may, and what the Hub has him as now', await noteLines(r), ['One of your changes wasn’t saved Qualify the 10-cell short stack for durability testing You ended it as abandoned. Only its owners, its division’s lead, the CTO and the CEO can end an objective, and the Hub has you as an engineer now. It’s open again here. Your other change is saved.']);
    const d = await elDoc();
    T.eq('on the broker: the progress, and the objective open', [d.keyResults.find((k) => k.id === WHO_KR).progress, (d.objectiveState || []).length], [69, 0]);
    T.eq('refused once, then the rest saved', puts(r).map((x) => x.status), [403, 200]);
    T.ok(await waitText(r, 'Saved'), 'and nothing is left to save');
    T.eq('he no longer sees who changed it', await r.page.locator('[data-k="act-last"]').count(), 0);
    const no = (await askHistory('/activity?would=1', CTO)).body.saves[0];
    T.eq('the CTO’s list of what was refused has it', [no.kind, no.by, no.would.map((w) => w.rule)], ['refused', LEAD.email, ['end']]);
    T.eq('no errors', clean(r, /status of 403|ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|Failed to load resource/), []);
  } finally { await r.close(); }
});

add('Who changed what: an objective’s history from three people’s pages; one change put back, a deleted item brought back; one key result’s own; who sees it', async () => {
  const url = FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs';
  /* the document as it was before this section: what a put back must come to */
  const was = await elKr(), list = (r) => r.page.locator('[data-k="act-list"]'), lines = async (r) => (await list(r).locator('.act-l > span').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  const m = await page(FILES.mine + '?quarter=all', { hubSession: LEAD });
  try {
    await waitText(m, 'Qualify the 10-cell short stack for durability testing');
    await m.page.getByRole('button', { name: 'Expand all' }).click();
    await m.page.getByRole('button', { name: 'Post a reading for H₂ in O₂ after 500 h', exact: true }).first().click();
    await m.page.getByLabel('New value for H₂ in O₂ after 500 h').fill('0.57');
    await m.page.getByLabel('New value for H₂ in O₂ after 500 h').press('Enter');
    await live.waitFor(async () => (await elDoc()).kpiUpdates.some((u) => u.value === 0.57), { timeout: 10000, what: 'Toru’s reading' });
    T.eq('My Projects: no errors', clean(m), []);
  } finally { await m.close(); }
  const p = await page(url, { hubSession: PRIYA });
  try {
    await waitText(p, 'Loaded ');
    T.eq('Priya doesn’t own this one: no line, and the broker says no too', [await p.page.locator('[data-k="act-last"]').count(), (await askHistory('/activity/of?ref=' + WHO_OBJ, PRIYA)).status], [0, 403]);
    await setKr2(p, 33);
    await live.waitFor(async () => (await elKr()).progress === 33, { timeout: 10000, what: 'Priya’s 33%' });
  } finally { await p.close(); }
  await broker.saveAs('EXEC-DIV-EL', (d) => { d.issues = d.issues.filter((i) => i.iid !== 'i_OBJ-EL-2026Q4-01_1'); }, { as: LEAD, extra: { app: 'exec', sign: 1 } });
  const r = await page(url);
  try {
    await waitText(r, 'Toru changed it just now');
    await r.page.locator('[data-k="act-last"]').first().click();
    await list(r).locator('.act-save').first().waitFor({ timeout: 15000 });
    const top = (await lines(r)).slice(0, 3);
    T.ok(/^I\d issue deleted “/.test(top[0]) && /^KR2 progress from \d+% to 33% “/.test(top[1]) && /^“H₂ in O₂ after 500 h” new reading, 0\.57%$/.test(top[2]), 'the three, newest first: ' + JSON.stringify(top));
    T.eq('by whom', (await list(r).locator('.act-who .strong').allInnerTexts()).slice(0, 3), ['Toru Hayashi', 'Priya Natarajan', 'Toru Hayashi']);
    await r.page.getByRole('button', { name: 'Put back KR2', exact: true }).first().click();
    const ask = r.page.locator('.act-ask');
    T.eq('asked first', (await ask.innerText()).replace(/\s+/g, ' ').trim(), 'Progress goes back to ' + was.progress + '%. It’s saved as your change. Put ' + was.progress + '% back Cancel');
    await ask.getByRole('button', { name: 'Put ' + was.progress + '% back', exact: true }).click();
    await live.waitFor(async () => (await elKr()).progress === was.progress, { timeout: 10000, what: 'the progress put back' });
    await live.waitFor(async () => /^KR2 put back: progress from 33% to/.test((await lines(r))[0] || ''), { timeout: 15000, what: 'it on top of the list' });
    T.eq('kept as the CTO’s, marked as a put back', await askHistory('/activity/of?ref=' + WHO_OBJ).then((x) => [x.body.saves[0].by, x.body.saves[0].note]), [CTO.email, { back: 1 }]);
    await r.page.getByRole('button', { name: /^Bring back I\d$/ }).first().click();
    await r.page.locator('.act-ask').getByRole('button', { name: /^Bring .* back$|^Bring it back$/ }).click();
    await live.waitFor(async () => (await elDoc()).issues.some((i) => i.iid === 'i_OBJ-EL-2026Q4-01_1'), { timeout: 10000, what: 'the issue back' });
    /* one key result's own, from its menu */
    await r.page.getByRole('button', { name: 'Close', exact: true }).last().click();
    await r.page.locator('[data-k="' + WHO_KR + '"]').getByRole('button', { name: /^(More actions|Actions) (for|on) /i }).first().click();
    await r.page.getByRole('menuitem', { name: 'Activity', exact: true }).click();
    await r.page.getByText('Activity on KR2').waitFor({ timeout: 10000 });
    await list(r).locator('.act-save').first().waitFor({ timeout: 15000 });
    T.ok((await lines(r)).every((t) => /^(Put back: progress |Progress |Reworded)/.test(t)), 'only what happened to it, without its name on each line: ' + JSON.stringify(await lines(r)));
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); }
});

/* ten seconds to take a delete back (December 25; N-7, kit/undo.js): on the real pages, in Chromium, with the real broker and its rules on.
   Beside these, every delete the pages have is taken back by run_all.js --undo, and put to the rules by run_all.js --rules */
const UN = {
  msgs: async (r) => (await r.page.locator('.toast.un .un-t').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()),
  up: (r, t) => r.page.locator('.toast.un', { hasText: t }).waitFor({ timeout: 10000 }),
  press: (r) => r.page.locator('.toast.un .un-b').last().click(),
  same: (a, b) => { const o = (x) => (Array.isArray(x) ? x.map(o) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((m, k) => { m[k] = o(x[k]); return m; }, {}) : x); return JSON.stringify(o(a)) === JSON.stringify(o(b)); },
  LOCK: 'OBJ-EL-2026Q4-02', board: async () => (await elDoc()).boards.find((b) => b.objectiveId === 'OBJ-EL-2026Q4-02'),
  on: async (id) => (await UN.board()).tiles.some((t) => t.id === id),
  tile: async (r, id) => { await r.page.locator('[data-k="kb-tile:' + id + '"] .kb-tn').click(); await r.page.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Delete tile', exact: true }).click({ timeout: 8000 }); },
  refused: (r) => puts(r).filter((x) => x.status !== 200).map((x) => x.path + ' ' + x.status)
};
addOn('Undo: a tile goes at once, and is back with one press, on the broker too; the message is there ten seconds, and longer while pointed at; Ctrl+Z does the same, not while typing; Activity tells both', async () => {
  const r = await page(FILES.execution + '?objective=' + UN.LOCK + '&tab=kanban', { hubSession: LEAD }), p = r.page;
  try {
    await waitText(r, 'Loaded ');
    const was = await UN.board();
    await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.');
    T.eq('nothing asked', await p.getByRole('alertdialog').count(), 0);
    await live.waitFor(async () => !(await UN.on('tile-gasket')), { timeout: 8000, what: 'the tile off the broker' });
    await UN.press(r); await waitText(r, '“Gaskets” is back.');
    await p.waitForFunction(() => { const e = document.querySelector('[data-k="kb-tile:tile-gasket"]'); return !!e && e.getAnimations().some((a) => a.playState === 'running') && /rgb/.test(getComputedStyle(e).boxShadow); }, null, { timeout: 2000 }); T.ok(true, 'and outlined for a moment');
    await live.waitFor(() => UN.on('tile-gasket'), { timeout: 8000, what: 'the tile back on the broker' });
    T.ok(UN.same(await UN.board(), was), 'the board on the broker is as it was');
    T.eq('two saves, both taken', puts(r).map((x) => x.path + ' ' + x.status), ['/state/EXEC-DIV-EL 200', '/state/EXEC-DIV-EL 200']);
    /* its ten seconds, by the clock: three of them pointed at */
    await p.mouse.move(5, 5);
    const t0 = Date.now(); await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.');
    const line = () => p.locator('.toast.un .un-l').evaluate((e) => { const b = e.getBoundingClientRect(), t = getComputedStyle(e).transform, m = /matrix\(([\d.]+)/.exec(t); return { w: m ? Number(m[1]) : 1, run: e.getAnimations().map((a) => a.playState)[0], h: b.height }; });
    const l0 = await line(); await p.waitForTimeout(2000); const l1 = await line();
    T.ok(l0.w > l1.w && l1.w > 0.6 && l1.w < 0.9, 'the line runs down: ' + JSON.stringify([l0, l1]));
    await p.locator('.toast.un').hover(); const l2 = await line(); await p.waitForTimeout(3000); const l3 = await line();
    T.ok(Math.abs(l2.w - l3.w) < 0.02 && l3.run === 'paused', 'and stands still while pointed at: ' + JSON.stringify([l2, l3]));
    await p.mouse.move(5, 5); await p.locator('.toast.un').waitFor({ state: 'detached', timeout: 12000 });
    const took = (Date.now() - t0) / 1000; T.ok(took > 12.5 && took < 15.5, 'there for its ten seconds and the three it was pointed at: ' + took.toFixed(1) + ' s');
    T.eq('and the tile stays deleted', await UN.on('tile-gasket'), false);
    /* the keyboard */
    await UN.tile(r, 'tile-endp'); await UN.up(r, '“End plates and compression” deleted.');
    const find = p.getByRole('searchbox').or(p.locator('input[type="search"], input[placeholder^="Search"]')).first(); await find.click(); await find.type('pla'); await p.keyboard.press('Control+z');
    T.eq('typing: it undoes the typing, not the delete', await UN.msgs(r), ['“End plates and compression” deleted.']);
    await live.waitFor(async () => !(await UN.on('tile-endp')), { timeout: 8000, what: 'the second tile off the broker' });
    await find.fill(''); await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press('Control+z'); await waitText(r, '“End plates and compression” is back.');
    await live.waitFor(() => UN.on('tile-endp'), { timeout: 8000, what: 'the second tile back on the broker' });
    T.eq('nothing the broker turned down', UN.refused(r), []);
    /* two up at once: what is said about one’s button doesn’t cover the other’s */
    await UN.tile(r, 'tile-endp'); await UN.tile(r, 'tile-ptl'); const bs = p.locator('.toast.un .un-b'); T.eq('two, the older one above', await UN.msgs(r), ['“End plates and compression” deleted.', '“Porous transport layer” deleted.']);
    await bs.last().hover(); await p.locator('.help-card').waitFor({ timeout: 5000 });
    T.eq('its card is above both', await bs.evaluateAll((l) => l.map((e) => { const b = e.getBoundingClientRect(), x = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!x && x.closest('.un-b') === e; })), [true, true]);
    await bs.first().click(); await waitText(r, '“End plates and compression” is back.'); await UN.press(r); await waitText(r, '“Porous transport layer” is back.');
    await live.waitFor(async () => (await UN.on('tile-endp')) && (await UN.on('tile-ptl')), { timeout: 8000, what: 'both back on the broker' }); await settled(r); await p.mouse.move(5, 5);
    /* the history has both, each as its own save, and the one after the ten seconds can still be brought back there (U-3 A) */
    await settled(r);
    await p.locator('[data-k="act-last"]').first().click(); const list = p.locator('[data-k="act-list"]'); await list.locator('.act-save').first().waitFor({ timeout: 15000 });
    const said = (await list.locator('.act-l > span').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const i = said.findIndex((t) => /^“End plates and compression” brought back/.test(t));
    T.ok(i >= 0 && said.slice(i + 1).some((t) => /^“End plates and compression” Kanban tile deleted/.test(t)), 'the Undo, and the delete before it: ' + JSON.stringify(said.slice(0, 5)));
    await p.getByRole('button', { name: /^Bring back .*Gaskets/ }).first().click(); await p.locator('.act-ask').getByRole('button', { name: /^Bring .* back$|^Bring it back$/ }).click();
    await live.waitFor(() => UN.on('tile-gasket'), { timeout: 10000, what: 'Gaskets, brought back from Activity' });
    T.ok(UN.same((await UN.board()).tiles.find((t) => t.id === 'tile-gasket'), was.tiles.find((t) => t.id === 'tile-gasket')), 'as it was');
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});
addOn('Undo with two people: what the other one changed in between stays; something new with the deleted one’s id stays too; when what it was on is gone, it says so', async () => {
  const O = 'OBJ-EL-2026Q4-01', KR = 'KR-EL-2026Q4-01-3', kr = async (id) => (await elDoc()).keyResults.find((k) => k.id === id);
  const r = await page(FILES.execution + '?objective=' + O + '&tab=krs', { hubSession: LEAD }), p = r.page;
  try {
    await waitText(r, 'Loaded ');
    const d0 = await elDoc(), was = d0.keyResults.find((k) => k.id === KR), ks = d0.kpis.filter((k) => k.hostId === KR), reads = d0.kpiUpdates.filter((u) => ks.some((k) => k.id === u.kpiId)).length, W = p.locator('[data-k="' + KR + '"]');
    await W.getByRole('button', { name: /^(More actions|Actions) (for|on) /i }).first().click(); await p.getByRole('menuitem', { name: 'Delete key result', exact: true }).click();
    const q = p.getByRole('alertdialog'); await q.waitFor({ timeout: 8000 });
    T.ok(/ You’ll have 10 seconds to undo it\.$/.test((await q.innerText()).replace(/\s+/g, ' ').replace(/ (Cancel|Delete key result)( (Cancel|Delete key result))?$/, '')), 'asks, since its KPI goes with it, and says how long there is: ' + (await q.innerText()).replace(/\s+/g, ' '));
    await q.getByRole('button', { name: 'Delete key result', exact: true }).click(); await UN.up(r, 'deleted, with its KPI');
    await p.locator('.toast.un').hover();
    await live.waitFor(async () => !(await kr(KR)), { timeout: 8000, what: 'the key result off the broker' });
    /* Corey, meanwhile: the next key result's words, and a new one, which gets the freed id */
    await broker.saveAs('EXEC-DIV-EL', (d) => { d.keyResults.find((k) => k.id === WHO_KR).statement = 'Reworded by Corey in between'; d.keyResults.push({ id: KR, objectiveId: O, statement: 'A new one by Corey', trackingType: 'percentage', progress: 5, order: 9 }); }, { extra: { app: 'exec', sign: 1 } });
    await UN.press(r); await waitText(r, 'is back, with its KPI');
    await live.waitFor(async () => (await elDoc()).keyResults.some((k) => k.statement === was.statement), { timeout: 12000, what: 'the key result back on the broker' });
    await settled(r);
    const d = await elDoc(), back = d.keyResults.find((k) => k.statement === was.statement), kb = d.kpis.filter((k) => k.hostId === back.id);
    T.eq('Corey’s two changes are there', [d.keyResults.find((k) => k.id === WHO_KR).statement, d.keyResults.find((k) => k.id === KR).statement, d.keyResults.find((k) => k.id === KR).progress], ['Reworded by Corey in between', 'A new one by Corey', 5]);
    T.eq('and the one that came back has a number of its own, its KPI and its readings', [back.id !== KR, kb.length, d.kpiUpdates.filter((u) => kb.some((k) => k.id === u.kpiId)).length, d.kpis.filter((k) => k.hostId === KR).length], [true, ks.length, reads, 0]);
    /* a tile whose board someone else deletes */
    await p.goto(site.url(FILES.execution + '?objective=' + UN.LOCK + '&tab=kanban')); await waitText(r, 'Loaded ');
    await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.'); await p.locator('.toast.un').hover();
    await live.waitFor(async () => !(await UN.on('tile-gasket')), { timeout: 8000, what: 'the tile off the broker' });
    await broker.saveAs('EXEC-DIV-EL', (x) => { x.boards = x.boards.filter((b) => b.objectiveId !== UN.LOCK); }, { extra: { app: 'exec', sign: 1 } });
    await pollNow(r); await p.locator('[data-k="kb-tile:tile-endp"]').waitFor({ state: 'detached', timeout: 10000 });
    await UN.press(r); await waitText(r, 'It can’t come back: what it was on has been deleted since.');
    await settled(r); T.eq('and it isn’t', (await elDoc()).boards.some((b) => (b.tiles || []).some((t) => t.id === 'tile-gasket')), false);
    T.eq('no errors besides the save that met another', clean(r, /412/), []);
  } finally { await r.close(); }
});
addOn('Undo offline: deleted and brought back, nothing is left to save; a delete that meets someone’s change once back is refused, and its message goes', async () => {
  const r = await page(FILES.execution + '?objective=' + UN.LOCK + '&tab=kanban', { hubSession: LEAD }), p = r.page;
  try {
    await waitText(r, 'Loaded '); const was = await UN.board();
    await goOffline(r);
    await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.'); await UN.press(r); await waitText(r, '“Gaskets” is back.');
    await goOnline(r); await p.waitForTimeout(3500);
    T.eq('nothing written: there is nothing to say', [puts(r).filter((x) => x.status === 200).length, UN.same(await UN.board(), was)], [0, true]);
    await goOffline(r); await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.'); await p.locator('.toast.un').hover();
    await broker.saveAs('EXEC-DIV-EL', (d) => { d.boards.find((b) => b.objectiveId === UN.LOCK).tiles.find((t) => t.id === 'tile-gasket').name = 'Gaskets, EPDM'; }, { extra: { app: 'exec', sign: 1 } });
    await goOnline(r); await waitText(r, 'wasn’t saved', 30000);
    T.eq('it stays, as Corey named it, and nothing says it was deleted', [(await UN.board()).tiles.find((t) => t.id === 'tile-gasket').name, await UN.msgs(r)], ['Gaskets, EPDM', []]);
    await p.locator('.nt').getByRole('button', { name: 'Delete it anyway', exact: true }).click(); await UN.up(r, '“Gaskets, EPDM” deleted.');
    await UN.press(r); await live.waitFor(() => UN.on('tile-gasket'), { timeout: 10000, what: 'the tile back on the broker' });
    T.eq('no page errors', r.log.pageErrors, []);
  } finally { await r.close(); }
});
addOn('Undo of drags: a tile on the Kanban, a bar on the Gantt; and in Planning an objective whose work is in Execution', async () => {
  const r = await page(FILES.execution + '?objective=' + UN.LOCK + '&tab=kanban', { hubSession: LEAD });
  try {
    await waitText(r, 'Loaded '); const was = await UN.board(), t = was.tiles.find((x) => x.id === 'tile-endp'), to = was.columns.find((c) => c.id !== t.col && was.columns.indexOf(c) === 1) || was.columns[1];
    await r.page.locator('[data-k="kb-tile:tile-endp"]').dragTo(r.page.locator('[data-k="kb-cell:' + t.lane + ':' + to.id + '"]')); await UN.up(r, 'End plates and compression');
    await live.waitFor(async () => (await UN.board()).tiles.find((x) => x.id === 'tile-endp').col === to.id, { timeout: 8000, what: 'the tile in its new stage on the broker' });
    await UN.press(r); await live.waitFor(async () => (await UN.board()).tiles.find((x) => x.id === 'tile-endp').col === t.col, { timeout: 8000, what: 'the tile back in its stage' });
    T.ok(UN.same(await UN.board(), was), 'the board as it was, with the days the tile had there');
    /* a stage with tiles, from Configure: asked first, and back between the stages it was between, its tiles in it */
    await r.page.getByRole('button', { name: 'Configure', exact: true }).click(); await r.page.getByRole('button', { name: 'Delete stage Samples in test', exact: true }).click();
    await r.page.getByRole('alertdialog').getByRole('button', { name: 'Delete stage', exact: true }).click(); await UN.up(r, '“Samples in test” deleted, with its 2 tiles.');
    await live.waitFor(async () => (await UN.board()).columns.length === was.columns.length - 1, { timeout: 8000, what: 'the stage off the broker' });
    await UN.press(r); await live.waitFor(async () => UN.same(await UN.board(), was), { timeout: 8000, what: 'the board as it was' });
    await r.page.keyboard.press('Escape');
    T.eq('Execution: nothing turned down, no errors', [UN.refused(r), clean(r)], [[], []]);
  } finally { await r.close(); }
  const q = await page(FILES.planning + '?tab=gantt'), p = q.page, port = async () => (await broker.get('portfolio')).doc, ob = async (id) => (await port()).objectives.find((o) => o.id === id);
  try {
    await p.waitForLoadState('networkidle'); await p.getByRole('button', { name: 'Gantt', exact: true }).first().click();
    const B = p.locator('.pgt-row[data-k="objective:' + UN.LOCK + '"] [data-help="pgt.bar"]').first(); await B.waitFor({ timeout: 15000 }); await B.scrollIntoViewIfNeeded();
    const o0 = await ob(UN.LOCK), x = await B.boundingBox();
    await p.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await p.mouse.down(); await p.mouse.move(x.x + x.width / 2 + 30, x.y + x.height / 2, { steps: 6 }); await p.mouse.up();
    await p.locator('.toast.un').waitFor({ timeout: 8000 }); await live.waitFor(async () => (await ob(UN.LOCK)).plannedStart > o0.plannedStart, { timeout: 8000, what: 'the bar’s new dates on the broker' });
    await UN.press(q); await live.waitFor(async () => (await ob(UN.LOCK)).plannedStart === o0.plannedStart, { timeout: 8000, what: 'the bar back on its dates' });
    T.ok(UN.same(await ob(UN.LOCK), o0), 'the objective as it was');
    /* an objective, its work in Execution, and what links it */
    const P0 = await port(), E0 = await elDoc();
    await p.getByRole('button', { name: 'Structure', exact: true }).first().click();
    await p.getByRole('button', { name: 'More actions for Lock Tera 25-30-R5 components', exact: true }).first().click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    const d = p.getByRole('alertdialog'); await d.waitFor({ timeout: 8000 });
    T.ok(/key results?.* stage-gates?.*go with it/.test((await d.innerText()).replace(/\s+/g, ' ')), 'the question names its work: ' + (await d.innerText()).replace(/\s+/g, ' '));
    await d.getByRole('button', { name: 'Delete objective', exact: true }).click(); await p.locator('.toast.un').waitFor({ timeout: 8000 });
    await live.waitFor(async () => !(await ob(UN.LOCK)), { timeout: 8000, what: 'the objective off the broker' });
    await UN.press(q); await live.waitFor(() => ob(UN.LOCK), { timeout: 8000, what: 'the objective back' }); await settled(q);
    T.eq('the plan and Execution’s document as they were', [UN.same(await port(), P0), UN.same(await elDoc(), E0)], [true, true]);
    T.eq('Planning: nothing turned down, no errors', [UN.refused(q), clean(q)], [[], []]);
  } finally { await q.close(); }
});
addOn('Undo in the other apps: a tile in Sales, a reading in My Projects, a metric in Product spec, two orders while someone else saves the orders', async () => {
  const SAM = { email: 'sam@celadyne.com', orgRole: 'lead' };
  const a = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=kanban', { hubSession: SAM });
  try {
    await waitText(a, 'Loaded '); const doc = async () => (await broker.get('BIZ-DIV-BD')).doc.boards, was = await doc();
    await UN.tile(a, 'tile-snake'); await UN.up(a, '“Snake River Electric” deleted.'); await live.waitFor(async () => !JSON.stringify(await doc()).includes('"tile-snake"'), { timeout: 8000, what: 'the tile off the broker' });
    await UN.press(a); await live.waitFor(async () => UN.same(await doc(), was), { timeout: 8000, what: 'Sales’ board as it was' });
    T.eq('Sales: nothing turned down, no errors', [UN.refused(a), clean(a)], [[], []]);
  } finally { await a.close(); }
  const m = await page(FILES.mine + '?quarter=all', { hubSession: LEAD });
  try {
    await waitText(m, 'Qualify the 10-cell short stack for durability testing'); await m.page.getByRole('button', { name: 'Expand all' }).click();
    const reads = async () => (await elDoc()).kpiUpdates, was = await reads();
    await m.page.getByRole('button', { name: 'Readings for Cell voltage at 2 A/cm²', exact: true }).first().click(); await m.page.getByRole('button', { name: /^Remove reading / }).first().click(); await UN.up(m, /^Reading of .* removed\./);
    await live.waitFor(async () => (await reads()).length === was.length - 1, { timeout: 8000, what: 'the reading off the broker' });
    await UN.press(m); await live.waitFor(async () => UN.same((await reads()).slice().sort((x, y) => (x.id < y.id ? -1 : 1)), was.slice().sort((x, y) => (x.id < y.id ? -1 : 1))), { timeout: 8000, what: 'the reading back' });
    T.eq('My Projects: nothing turned down, no errors', [UN.refused(m), clean(m)], [[], []]);
  } finally { await m.close(); }
  const s = await page(FILES.spec + '?division=DIV-EL');
  try {
    await waitText(s, 'Loaded '); const doc = async () => (await broker.get('SPEC-DIV-EL')).doc, was = await doc();
    await s.page.getByRole('button', { name: 'More actions for S2', exact: true }).first().click(); await s.page.getByRole('menuitem', { name: 'Delete specification', exact: true }).click();
    const d = s.page.getByRole('alertdialog'); if (await d.count()) await d.getByRole('button', { name: 'Delete specification', exact: true }).click(); await s.page.locator('.toast.un').waitFor({ timeout: 8000 });
    await live.waitFor(async () => (await doc()).keyResults.length === was.keyResults.length - 1, { timeout: 8000, what: 'the specification off the broker' });
    await UN.press(s); await live.waitFor(async () => UN.same((await doc()).keyResults, was.keyResults), { timeout: 8000, what: 'the specification back' }); await settled(s);
    const now = await doc(); T.eq('with its metrics and readings', ['kpis', 'kpiUpdates', 'stageGates'].map((x) => UN.same(now[x], was[x])), [true, true, true]);
    T.eq('Product spec: nothing turned down, no errors', [UN.refused(s), clean(s)], [[], []]);
  } finally { await s.close(); }
  const o = await page(FILES.orders + '?view=table');
  try {
    await waitText(o, 'orders, newest first'); const doc = async () => (await broker.get('orders')).doc, was = await doc(), two = (x) => Object.values(x.orders).filter((y) => y.no === 1041 || y.no === 1042).sort((x1, y1) => x1.no - y1.no);
    await o.page.getByRole('button', { name: 'Select orders to delete' }).click(); await o.page.getByRole('checkbox', { name: /^Select PO-1041,/ }).check(); await o.page.getByRole('checkbox', { name: /^Select PO-1042,/ }).check();
    await o.page.getByRole('button', { name: 'Delete 2 orders' }).click(); const ed = o.page.locator('aside[aria-label="Editor"]'); await ed.getByRole('checkbox', { name: 'I understand they’re deleted for everyone' }).check(); await ed.locator('[data-k="ord-del-go"]').click();
    await UN.up(o, /^2 orders deleted/); await o.page.locator('.toast.un').hover(); await live.waitFor(async () => !two(await doc()).length, { timeout: 8000, what: 'the two orders off the broker' });
    await broker.saveAs('orders', (d) => { Object.values(d.orders).find((x) => x.no === 1043).notes = 'Call before shipping.'; }, { extra: { app: 'orders', sign: 1 } });
    await UN.press(o); await live.waitFor(async () => two(await doc()).length === 2, { timeout: 12000, what: 'the two orders back' }); await settled(o);
    const now = await doc(); T.eq('as they were, out of the log, and the other person’s note kept', [UN.same(two(now), two(was)), Object.keys(now.deleted || {}).length, Object.values(now.orders).find((x) => x.no === 1043).notes, now.seq], [true, Object.keys(was.deleted || {}).length, 'Call before shipping.', was.seq]);
    T.eq('Orders: no errors besides the save that met another', clean(o, /412/), []);
  } finally { await o.close(); }
});
add('Undo on a phone: the message fits, its button is a finger high and under nothing, a tap does it and doesn’t hold the time', async () => {
  const r = await page(FILES.execution + '?objective=' + UN.LOCK + '&tab=kanban', { hubSession: LEAD, viewport: { width: 390, height: 844 }, context: { hasTouch: true, isMobile: true } }), p = r.page;
  try {
    await waitText(r, 'Loaded ');
    await p.locator('[data-k="kb-tile:tile-gasket"]').scrollIntoViewIfNeeded(); await UN.tile(r, 'tile-gasket'); await UN.up(r, '“Gaskets” deleted.');
    const g = await p.locator('.toast.un').evaluate((e) => { const b = e.getBoundingClientRect(), u = e.querySelector('.un-b').getBoundingClientRect(), el = document.elementFromPoint(u.left + u.width / 2, u.top + u.height / 2); return { l: b.left, r: b.right, h: u.height, top: !!el && !!el.closest('.un-b'), wide: document.documentElement.scrollWidth }; });
    T.ok(g.l >= 0 && g.r <= 390 && g.h >= 44 && g.top && g.wide <= 390, 'inside the screen, 44 px high, on top: ' + JSON.stringify(g));
    await p.locator('.toast.un .un-t').tap(); const run = () => p.locator('.toast.un .un-l').evaluate((e) => e.getAnimations().map((a) => a.playState)[0]);
    T.eq('a tap on its words doesn’t hold it: a finger leaves nothing there to go away', await run(), 'running');
    await p.locator('.toast.un .un-b').tap(); await waitText(r, '“Gaskets” is back.'); await live.waitFor(() => UN.on('tile-gasket'), { timeout: 8000, what: 'the tile back' });
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

add('The rules on trial, then on, from Planning: a page nobody is signed in on saves without a name, the CTO finds it, turns the rules on, and it no longer saves', async () => {
  await rulesOn(false);
  await setPeople({ [LEAD.email]: { pin: '246810' } });
  const r = await page(FILES.execution + '?objective=' + WHO_OBJ + '&tab=krs', { hubSession: null });
  let q = null;
  try {
    await waitText(r, 'This page isn’t signed in to the Hub. What you change is saved without your name.');
    await setKr2(r, 41);
    await live.waitFor(async () => (await elKr()).progress === 41, { timeout: 10000, what: 'the save with no name' });
    q = await page(FILES.planning);
    await q.page.waitForLoadState('networkidle');
    await q.page.getByRole('button', { name: 'Activity', exact: true }).first().click();
    const rows = () => q.page.locator('.act-r');
    await rows().first().waitFor({ timeout: 15000 });
    T.eq('the CTO’s list: from Execution, nobody signed in', (await rows().first().innerText()).replace(/\s+/g, ' ').replace(/^\S+ [AP]M /, '').trim(), '? Not signed in KR2 progress from 84% to 41% “Validate the accelerated stress-test protocol v2” Qualify the 10-cell short stack for durability testing Execution');
    await q.page.getByRole('button', { name: /^Would be refused/ }).click();
    await q.page.getByText('The page wasn’t signed in to the Hub.').first().waitFor({ timeout: 15000 });
    await q.page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await q.page.getByRole('button', { name: 'See the rules', exact: true }).click();
    await q.page.getByRole('button', { name: 'Turn the rules on', exact: true }).click();
    await q.page.getByRole('alertdialog', { name: 'Turn the rules on?' }).getByRole('button', { name: 'Turn them on', exact: true }).click();
    await waitText(q, 'The rules are on.');
    T.eq('on the broker', (await askHistory('/activity/rules')).body.on, true);
    await setKr2(r, 42);
    const d = r.page.getByRole('dialog', { name: 'Sign in to save your changes' });
    await d.waitFor({ timeout: 15000 });
    T.eq('the page nobody is signed in on: kept there, asked for a sign-in', (await elKr()).progress, 41);
    await d.getByLabel('Email').fill(LEAD.email);
    await d.getByLabel('PIN').fill('246810');
    await d.getByRole('button', { name: 'Sign in', exact: true }).click();
    await live.waitFor(async () => (await elKr()).progress === 42, { timeout: 10000, what: 'the save in Toru’s name' });
    T.eq('Planning: no errors', clean(q), []);
    T.eq('Execution: no errors', clean(r, NO_SIGN), []);
  } finally { await r.close(); if (q) await q.close(); await rulesOn(rulesWere()); }
});

addOn('Random walks as a lead, engineers and Sales, the rules on: the broker turns down nothing the pages let them do', async () => {
  const SAM = { email: 'sam@celadyne.com', orgRole: 'lead' };
  let saved = 0;
  for (const [who, app, q, seed] of [[LEAD, 'execution', '?objective=' + WHO_OBJ + '&tab=krs', 71], [PRIYA, 'execution', '?objective=OBJ-EL-2026Q4-02&tab=gates', 72], [IC, 'execution', '?objective=OBJ-FC-2026Q4-02&tab=risks', 73], [SAM, 'sales', '?tab=krs', 74]]) {
    const r = await page(FILES[app] + q, { hubSession: who });
    await r.page.waitForLoadState('networkidle');
    await walk(r.page, Math.round(STEPS * 0.6), seed);
    await settled(r);
    saved += puts(r).filter((x) => x.status === 200).length;
    T.eq(who.email.split('@')[0] + ' in ' + app + ': nothing turned down', puts(r).filter((x) => x.status === 401 || x.status === 403 || x.status === 503).map((x) => x.path + ' ' + x.status), []);
    await r.close();
  }
  T.ok(saved >= 5, 'and there was something to turn down: ' + saved + ' saves');
});

add('A phone: Menu slides the live pages’ sidebar over the page, and picking an objective closes it', async () => {
  const r = await live.open(browser, site.url(FILES.execution + '?division=DIV-EL'), { hubSession: CTO, goto: false });
  try {
    await r.page.setViewportSize({ width: 390, height: 844 }); await r.page.goto(site.url(FILES.execution + '?division=DIV-EL'), { waitUntil: 'load' }); await waitText(r, 'Loaded ');
    const side = r.page.locator('aside.side'), inView = async () => { const b = await side.boundingBox(); return !!b && b.x >= -1 && (await side.evaluate((e) => getComputedStyle(e).visibility)) === 'visible'; };
    T.eq('away at first', await inView(), false);
    await r.page.locator('[data-k="menu"]').click(); await r.page.waitForTimeout(400); T.eq('Menu brings it', await inView(), true);
    await side.locator('button.obj', { hasText: 'Lock Tera 25-30-R5 components' }).click(); await r.page.waitForTimeout(400);
    T.eq('an objective picked: the page, without it', [await inView(), (await r.page.locator('h1').first().innerText()).trim()], [false, 'Lock Tera 25-30-R5 components']);
    T.eq('nothing runs past the screen', await r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    /* Help's Show me for something in the sidebar: the menu slides in first, then it is ringed there */
    await r.page.locator('[data-help="help.open"]:visible').click();
    await r.page.locator('.help-row', { hasText: 'Pick the division whose objectives the sidebar lists.' }).first().locator('[data-help="help.showMe"]').click();
    await r.page.locator('.help-ring').waitFor({ timeout: 5000 });
    const ring = await r.page.locator('.help-ring').boundingBox(), at = await side.locator('[data-help="exec.side.division"]').boundingBox();
    T.eq('Show me opens the menu and rings what it names', [await inView(), !!ring && !!at && Math.abs(ring.x + 5 - at.x) < 3 && Math.abs(ring.y + 5 - at.y) < 3], [true, true]);
    T.eq('no errors, nothing written', [clean(r), stateWrites(r).length], [[], 0]);
  } finally { await r.close(); }
});

add('Execution: the Done column choice follows the person (/prefs)', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-02');
  await waitText(r, 'Loaded Electrolyzer.');
  const p = r.page;
  await p.getByRole('button', { name: 'Kanban', exact: true }).click();
  await p.getByRole('button', { name: 'All finished' }).first().click();
  await p.getByRole('menuitemradio', { name: '30 days' }).or(p.getByRole('button', { name: '30 days' })).first().click();
  await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PATCH' && /^\/prefs\//.test(x.path) && x.status === 200), { timeout: 10000, what: 'PATCH /prefs' });
  const prefs = (await broker.readDoc('prefs')).doc;
  const mine = ((prefs.users || {})['corey@celadyne.com'] || {}).kbDone || {};
  T.eq('stored on the broker for this person', mine['BRD-EL-LOCK'] && mine['BRD-EL-LOCK'].win, 30);
  T.eq('no document written for a view choice', stateWrites(r).length, 0);
  await r.close();
  const r2 = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-02');
  await waitText(r2, 'Loaded Electrolyzer.');
  await r2.page.getByRole('button', { name: 'Kanban', exact: true }).click();
  await r2.page.waitForTimeout(800);
  T.ok(await r2.page.getByRole('button', { name: 'Last 30 days' }).count() > 0, 'another browser shows the same choice');
  T.eq('no errors', clean(r).concat(clean(r2)), []);
  await r2.close();
});

add('Execution: Connect data reads the analysis index, by KPI and by type of cell, and brings a resistance in in the KPI’s unit', async () => {
  const ID = 'EXEC-DIV-EL', CV = 'KPI-EL-2026Q4-01-1-1', HFR = 'KPI-EL-2026Q4-01-1-2', C05 = 'TS10-B2-C05', RES = 'HFR from ' + C05 + ' (Electrolyzer EIS)';
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  try {
    await waitText(r, 'Loaded Electrolyzer.');
    const p = r.page, ed = p.locator('aside[aria-label="Editor"]'), say = (t) => String(t).replace(/\s+/g, ' ').trim();
    await p.getByRole('button', { name: 'Record readings' }).first().click();
    await p.locator('[data-k="kpi-t:all:keyResult:KR-EL-2026Q4-01-1"]').getByRole('button', { name: 'Connect data' }).click();
    await live.waitFor(async () => r.log.broker.some((x) => x.path === '/analysis'), { timeout: 10000, what: 'GET /analysis' });
    T.ok(r.log.broker.some((x) => x.path === '/analysis' && x.status === 200), 'GET /analysis answered 200');
    await ed.getByText('What these KPIs read now').waitFor({ timeout: 10000 });
    T.eq('each KPI with the samples behind it, and the unit the portal measures in', [await ed.locator('[data-k="cd-now"] .cd-kp').count(), (await ed.locator('[data-k="cd-now"] .cd-kr').count()) >= 6, /Portal: mΩ·cm²/.test(await ed.locator('[data-k="cd-now"]').innerText())], [2, true, true]);
    T.eq('what they read is electrolyzers, so those are listed', [say(await ed.locator('[data-k="cd-type"] button[aria-pressed="true"]').innerText()), await ed.getByText('The last 5 electrolyzer samples').count()], ['Electrolyzer', 1]);
    await ed.locator('[data-k="cd-type"]').getByRole('button', { name: 'Fuel cell', exact: true }).click();
    T.eq('or fuel cells: none of the stack’s cells', [await ed.getByText('The last 5 fuel cell samples').count(), await ed.locator('.kpi-cd-shead', { hasText: 'TS10-B2-C' }).count()], [1, 0]);
    await ed.locator('[data-k="cd-type"]').getByRole('button', { name: 'Electrolyzer', exact: true }).click();
    await ed.locator('.kpi-cd-shead', { hasText: C05 }).click();
    await ed.getByLabel('Import ' + RES, { exact: true }).check();
    T.eq('it goes to the KPI that means it, in that KPI’s unit', [await ed.getByLabel('Import ' + RES + ' into', { exact: true }).inputValue(), await ed.getByLabel('Unit for ' + RES, { exact: true }).inputValue()], [HFR, 'mΩ·cm²']);
    const n0 = r.log.broker.length;
    await ed.getByRole('button', { name: 'Apply changes', exact: true }).click();
    const got = async () => (await broker.get(ID)).doc.kpiUpdates.filter((u) => u.src && u.src.sample === C05);
    await live.waitFor(async () => (await got()).length, { timeout: 10000, what: 'the reading on the broker' });
    const u = (await got())[0], raw = [].concat(...(await broker.readDoc('analysis')).record.runs.filter((x) => x.sample_name === C05).map((x) => x.Data)).find((x) => x.Analysis === 'elx_eis').key_values.HFR;
    T.eq('kept in the KPI’s unit, with what the portal stores, in one PUT', [(await got()).length, u.kpiId, Math.abs(u.value - raw * 1000) < 1e-9, u.src.bucket, u.src.value_raw, u.src.scale, stateWrites(r, n0).map((x) => [x.method, x.path, x.status])], [1, HFR, true, 'elx_eis', raw, 1000, [['PUT', '/state/' + ID, 200]]]);
    T.ok(CV !== HFR && !(await got()).some((x) => x.kpiId === CV), 'and nothing on the voltage');
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

/* ---------------------------------------------------------------- KPIs that follow the Analysis Portal (December 24; N-6) */
/* The real broker and the real pages on made-up cells (test/portal_cells.js), the list kept packed, as the portal keeps it
   once it is large. The portal's own server is played by the one call it makes, POST /portal/samples; with --portal the real
   one makes it (the section "Analysis Portal: a sample analyzed there"). */
const CELLS = require('../portal_cells');
const portalKeeps = (runs, people) => broker.writeRaw('analysis', { schema: 2, people: people || {}, runs: [{ job_id: '', bin_id: '', script: '', Data: [], timestamp: '2026-12-01T00:00:00Z',
  sample_name: '[' + runs.length + ' samples, do not remove: only a newer version of this portal can list them]', packed: { encoding: 'gzip+base64', data: zlib.gzipSync(JSON.stringify(runs)).toString('base64') } }] });
const portalTells = (names, why, by) => broker.api('/portal/samples', { method: 'POST', body: { names: names, why: why, by: by || '' }, token: SIGNIN_TOKEN });
/* a cell built as the others are, with its own current density and crossover */
const laterCell = (n, name, at, j, x) => CELLS.entry(n, name, at, CELLS.M, CELLS.B({ membrane_lot: 'R08' }), [CELLS.unit('polcurve', 'b20', CELLS.DRY, { OCV: 0.95, 'j @ 0.6 V': j }), CELLS.unit('polcurve', 'b14', CELLS.WET, { OCV: 0.96, 'V @ 1 A/cm²': 0.669 }),
  CELLS.unit('eis', 'b20', CELLS.DRY, { HFR: 0.0876 }), CELLS.unit('crossover', 'c02', CELLS.N2, { 'j_xover corrected': x }), CELLS.unit('ecsa', 'd03', CELLS.N2, { 'Average ECSA': 46.9 })]);
const flat = (t) => String(t).replace(/\s+/g, ' ').trim();
/* the page looks for others' changes now, as it does when someone comes back to its tab */
const lookAgain = (r) => r.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

add('Execution: an objective follows the Analysis Portal: Maya sets it up from its packed list; a cell analyzed later reaches the open page; a gate passes on three in a row; one left out; the history and My Projects; then stopped', async () => {
  const ID = CELLS.FC, J1 = 'KPI-FC-2026Q4-03-1-1', HFR = 'KPI-FC-2026Q4-03-2-2', G2 = 'SG-FC-2026Q4-03-2', url = FILES.execution + '?objective=' + CELLS.OBJ;
  /* the two analyzed later are analyzed today, whatever day this runs, and were tested in the objective's quarter */
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Boise' }), at = new Date(Date.now() - 60000).toISOString();
  const ix = CELLS.index(), S14 = Object.assign(laterCell(40, '261215_LR-SSC-14', today, 0.4, 1.7), { timestamp: at }), S15 = Object.assign(laterCell(41, '261216_LR-SSC-15', today, 0.405, 1.6), { timestamp: at });
  await portalKeeps(ix.runs, ix.people);
  await broker.saveAs(ID, (d) => { CELLS.plan(d, { follow: false }); }, { as: CTO, extra: { app: 'exec', sign: 1 } });
  await broker.restart();
  const stored = async () => broker.get(ID), reads = (d, k) => d.kpiUpdates.filter((u) => u.kpiId === k && /^UPD-PORT-/.test(u.id)).map((u) => [u.src.sample.slice(7), u.value]), gate = (d, id) => d.stageGates.find((g) => g.id === id);
  const r = await page(url + '&tab=krs', { hubSession: IC });
  let m = null, q = null;
  try {
    await waitText(r, 'Loaded Fuel Cell.');
    const p = r.page, ed = p.locator('aside[aria-label="Editor"]'), panel = p.locator('[data-k="pt-panel"]');
    await p.getByRole('button', { name: 'Follow the portal', exact: true }).click();
    await ed.getByText('10 of 10 matched by name, unit and conditions').waitFor({ timeout: 15000 });
    T.ok(r.log.broker.some((x) => x.path === '/analysis' && x.status === 200), 'the list came from the broker, unpacked');
    T.eq('whose: its owners, with how many each', (await ed.locator('[data-k="pt-people"] button[aria-pressed="true"]').allInnerTexts()).map(flat), ['Maya Okafor 11', 'Erin Walsh 4']);
    await ed.getByLabel('Add a condition on the cell build').selectOption('membrane');
    await ed.getByLabel('Add a condition on the cell build').selectOption('loading');
    await ed.getByLabel('Cathode loading, at least').fill('0.15'); await ed.getByLabel('Cathode loading, at most').fill('0.25');
    await ed.getByText('12 of 15 samples count').waitFor({ timeout: 10000 });
    const n0 = r.log.broker.length;
    await ed.getByRole('button', { name: 'Follow the portal', exact: true }).click();
    await live.waitFor(async () => { const d = (await stored()).doc; return d.portal && d.portal[CELLS.OBJ]; }, { timeout: 10000, what: 'the rule on the broker' });
    await panel.getByText('12 of 15 count').waitFor({ timeout: 10000 });
    let w = await stored();
    T.eq('saved in one PUT, in the objective’s own document', stateWrites(r, n0).map((x) => [x.method, x.path, x.status]), [['PUT', '/state/' + ID, 200]]);
    T.eq('the rule', [w.doc.portal[CELLS.OBJ].on, w.doc.portal[CELLS.OBJ].mode, w.doc.portal[CELLS.OBJ].people], [true, 'best', [CELLS.M, CELLS.E]]);
    T.eq('each KPI reads its best sample; the first gate passed by the cell that reached it, on its day', [reads(w.doc, J1), reads(w.doc, HFR), gate(w.doc, 'SG-FC-2026Q4-03-1').passedBy, gate(w.doc, 'SG-FC-2026Q4-03-1').actualDate],
      [[['LR-SSC-09', 0.391]], [['LR-SSC-11', 61]], ['261008_LR-SSC-09'], CELLS.day('2026-10-09')]);
    /* a moment later the broker applies the same rules to the save, and finds nothing to change */
    await p.waitForTimeout(4000);
    T.eq('the broker, applying them after the save, agrees with the page: nothing more is written', [(await stored()).version, (await broker.api('/health', { token: null })).body.portal.follow], [w.version, 1]);

    /* a cell analyzed in the portal: its server tells the broker, which answers what it counts toward and puts it in */
    await portalKeeps(ix.runs.concat([S14]), ix.people);
    let a = await portalTells([S14.sample_name], 'stored', IC.email);
    T.eq('what the portal shows under it', [a.status, a.body.follow, a.body.changed, a.body.says[S14.sample_name].map((x) => [x.state, x.objective.statement, flat(x.lead + ' ' + x.objective.statement + x.tail)])],
      [200, 1, [CELLS.OBJ], [['in', 'Show a 20% RH polarization-curve gain', 'Counts toward Show a 20% RH polarization-curve gain, for all 5 of its KPIs.']]]);
    w = await stored();
    T.eq('its value is in, the best so far', reads(w.doc, J1), [['LR-SSC-14', 0.4]]);
    await lookAgain(r);
    const row = panel.locator('[data-k="ps:' + S14.sample_name + '"]');
    await row.waitFor({ timeout: 20000 });
    T.ok(/New/.test(await row.innerText()) && /0\.400/.test(await row.innerText()), 'the open page has it, marked New: ' + flat(await row.innerText()));
    await panel.getByText('13 of 16 count').waitFor({ timeout: 10000 });

    /* a second: the newest three meet both targets, so the gate on three in a row passes by itself */
    await portalKeeps(ix.runs.concat([S14, S15]), ix.people);
    a = await portalTells([S15.sample_name], 'stored', IC.email);
    T.ok(a.status === 200 && a.body.says[S15.sample_name][0].state === 'in', 'told of the second');
    w = await stored();
    T.eq('the gate on three cells in a row passed by itself, by the three, on the day the third was analyzed', [gate(w.doc, G2).completionMethod, gate(w.doc, G2).passedBy.map((x) => x.slice(7)).sort(), gate(w.doc, G2).actualDate], ['auto', ['LR-SSC-13', 'LR-SSC-14', 'LR-SSC-15'], CELLS.day(today)]);
    await lookAgain(r);
    await panel.locator('[data-k="ps:' + S15.sample_name + '"]').waitFor({ timeout: 20000 });
    await p.getByRole('button', { name: 'Open Stage-gates', exact: true }).click();
    await waitText(r, 'Passed ' + new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' by 3 samples');
    T.ok(true, 'the page says which passed it');

    /* the history: the portal's, by whoever analyzed the sample; the broker keeps what the words need */
    const h = await askHistory('/activity/of?ref=' + CELLS.OBJ);
    T.eq('kept as the portal’s, by Maya, about that sample', h.body.saves.slice(0, 2).map((x) => [x.app, x.kind, x.by, x.note.samples, x.note.why]), [['portal', 'portal', IC.email, [S15.sample_name], 'stored'], ['portal', 'portal', IC.email, [S14.sample_name], 'stored']]);
    await p.reload({ waitUntil: 'load' });
    await waitText(r, 'Loaded Fuel Cell.');
    await p.locator('[data-k="act-last"]').first().click();
    const act = p.locator('[data-k="act-list"]');
    await act.locator('.act-save').first().waitFor({ timeout: 15000 });
    const first = flat(await act.locator('.act-save').first().innerText());
    T.ok(/Analyzed: 261216_LR-SSC-15/.test(first) && /passed by itself: every target is met/.test(first) && /0\.405/.test(first), 'and in words: ' + first.slice(0, 400));
    await p.getByRole('button', { name: 'Close', exact: true }).last().click();

    /* left out, with a reason: its values go, and neither the broker nor the portal puts them back */
    await p.getByRole('tab', { name: /^Samples/ }).or(p.getByRole('button', { name: /^Samples( \d+)?$/ })).first().click();
    await panel.waitFor({ timeout: 10000 });
    const r15 = panel.locator('[data-k="ps:' + S15.sample_name + '"]');
    await r15.getByRole('button', { name: /^More for |^Actions/ }).click();
    await r15.getByRole('menuitem', { name: 'Leave it out, with a reason', exact: true }).click();
    const box = p.locator('[aria-modal="true"]').last();
    await box.getByLabel('Why').fill('Its gasket leaked');
    await box.getByRole('button', { name: 'Leave it out', exact: true }).click();
    await live.waitFor(async () => (await stored()).doc.portal[CELLS.OBJ].left[S15.sample_name], { timeout: 10000, what: 'it left out on the broker' });
    w = await stored();
    T.eq('left out by Maya, with her reason; the best is the one before again; the gate stays passed', [w.doc.portal[CELLS.OBJ].left[S15.sample_name].by, w.doc.portal[CELLS.OBJ].left[S15.sample_name].why, reads(w.doc, J1), gate(w.doc, G2).completionMethod],
      [IC.email, 'Its gasket leaked', [['LR-SSC-14', 0.4]], 'auto']);
    a = await portalTells([S15.sample_name], 'corrected', LEAD.email);
    await p.waitForTimeout(2500);
    T.eq('corrected in the portal, it says why it doesn’t count, and stays out', [a.body.says[S15.sample_name].map((x) => [x.state, flat(x.say || (x.lead + ' ' + x.objective.statement + x.tail))]), reads((await stored()).doc, J1), a.body.changed],
      [[['left', 'It was left out by hand: its gasket leaked.']], [['LR-SSC-14', 0.4]], []]);
    T.eq('Execution: no errors', clean(r), []);

    /* someone who doesn't own the objective looks, and changes nothing of it */
    q = await page(url + '&tab=samples', { hubSession: PRIYA });
    await q.page.locator('[data-k="pt-panel"]').getByText('13 of 17 count').waitFor({ timeout: 20000 });
    T.eq('Priya sees the samples; nothing to change', [await q.page.getByRole('button', { name: 'Change what counts' }).count(), stateWrites(q).length, clean(q)], [0, 0, []]);

    /* My Projects: where her samples went, and from there to the Samples tab */
    m = await page(FILES.mine, { hubSession: IC });
    const mine = m.page.locator('[data-k="pt-mine"]');
    await mine.waitFor({ timeout: 20000 });
    const rows = (await mine.locator('[role="listitem"]').allInnerTexts()).map(flat);
    T.ok(/^LR-SSC-15|261216_LR-SSC-15/.test(rows[0]) && /Left out by Maya/.test(rows[0]) && /Counts/.test(rows[1]), 'her newest samples, and where each went: ' + JSON.stringify(rows.slice(0, 2)));
    const [tab] = await Promise.all([m.ctx.waitForEvent('page', { timeout: 15000 }), mine.locator('[data-help="port.mineGo"]').first().click()]);
    await tab.waitForLoadState('domcontentloaded');
    T.ok(/execution_app\.html\?objective=OBJ-FC-2026Q4-03&tab=samples$/.test(tab.url()), 'its objective’s samples, in Execution: ' + tab.url().replace(/^https?:\/\/[^/]+/, ''));
    await tab.close();
    T.eq('My Projects: no errors, nothing written', [clean(m), stateWrites(m).length], [[], 0]);

    /* stopped: every KPI keeps the value it has, as an ordinary reading, and the portal's samples go nowhere */
    await p.getByRole('button', { name: 'Change what counts', exact: true }).click();
    await ed.getByRole('button', { name: 'Stop following', exact: true }).click();
    await p.locator('[aria-modal="true"]').last().getByRole('button', { name: 'Stop following', exact: true }).click();
    await live.waitFor(async () => !(await stored()).doc.portal[CELLS.OBJ].on, { timeout: 10000, what: 'the rule stopped' });
    w = await stored();
    T.eq('the value kept, as a reading; no KPI follows', [w.doc.kpiUpdates.filter((u) => u.kpiId === J1).map((u) => [/^UPD-KEPT-/.test(u.id), u.value]), w.doc.kpis.filter((k) => k.objectiveId === CELLS.OBJ && k.follow).length], [[[true, 0.4]], 0]);
    a = await portalTells([S14.sample_name], 'stored', IC.email);
    T.eq('and the portal has nothing to show under a sample', [a.status, a.body.follow, a.body.says], [200, 0, {}]);
    T.eq('Execution: no errors at the end', clean(r), []);
  } finally { await r.close(); if (m) await m.close(); if (q) await q.close(); }
});

/* fuel cells and electrolyzers on one objective, and the unit a KPI reads the portal in (December 27; claude/portal-connection.md, V-1 B, V-2 A) */
add('Execution: one objective reads fuel cells and electrolyzers, each KPI its own type; a new unit converts its target, readings and the gate that reads the same value in one PUT, the broker agrees; a cell analyzed later; the history says it once, and Put back undoes it', async () => {
  const ID = CELLS.FC, OB = CELLS.OB, J = CELLS.KB + 1, X = CELLS.KB + 2, V = CELLS.KB + 3, H = CELLS.KB + 4, G = CELLS.GB + 1, GV = CELLS.GB + 2, JN = 'Current density at 0.6 V, 20% RH', url = FILES.execution + '?objective=' + OB;
  const ix = CELLS.index(true), at = new Date(Date.now() - 60000).toISOString();
  await portalKeeps(ix.runs, ix.people);
  await broker.saveAs('portfolio', (d) => { d.objectives = d.objectives.filter((o) => o.id !== OB).concat([CELLS.OBJB()]); }, { as: CTO, extra: { app: 'plan', sign: 1 } });
  await broker.restart();
  await broker.saveAs(ID, (d) => { CELLS.plan(d); CELLS.planBoth(d, 'best'); }, { as: CTO, extra: { app: 'exec', sign: 1 } });
  const doc = async () => (await broker.get(ID)).doc, kpi = (d, id) => d.kpis.find((k) => k.id === id), reads = (d, id) => d.kpiUpdates.filter((u) => u.kpiId === id && /^UPD-PORT-/.test(u.id)).map((u) => [u.src.sample.slice(7), u.value]);
  /* the broker's own pass, on the save: nobody has the page open */
  await live.waitFor(async () => reads(await doc(), H).length, { timeout: 20000, what: 'the broker’s pass after the save' });
  let d = await doc();
  T.eq('the broker reads each KPI from its own type of cell, in the KPI’s unit; the loading is asked of the fuel cells only', [J, X, V, H].map((id) => reads(d, id)), [[['LR-SSC-09', 0.391]], [['LR-SSC-08', 1.5]], [['ELX-HP6-12-02', 1.861]], [['ELX-HP6-12-02', 112.4]]]);
  const r = await page(url + '&tab=samples', { hubSession: PRIYA });
  let m = null;
  try {
    const p = r.page, ed = p.locator('aside[aria-label="Editor"]'), panel = p.locator('[data-k="pt-panel"]'), line = (id) => ed.locator('tr[data-k="pr-' + id + '"]');
    await panel.waitFor({ timeout: 20000 });
    T.eq('the samples in two groups', (await panel.locator('tr.pt-gr').allInnerTexts()).map(flat), ['Fuel cells 12', 'Electrolyzers 2']);
    await p.getByRole('button', { name: 'Change what counts', exact: true }).click();
    await line(J).waitFor({ timeout: 10000 });
    T.eq('the type on each line', await Promise.all([J, X, V, H, G, GV].map(async (id) => flat(await line(id).locator('.pt-ks button[aria-pressed="true"]').innerText()))), ['Fuel cell', 'Fuel cell', 'Electrolyzer', 'Electrolyzer', 'Fuel cell', 'Electrolyzer']);
    T.eq('what each reads now, and the portal’s unit under it', [flat(await line(H).locator('.pt-rnc').innerText()), flat(await line(H).locator('.pt-uc').innerText()).split('Portal: ')[1]], ['112 mΩ·cm² 98 Best of 2 samples ELX-HP6-12-02 Oct 9', 'mΩ·cm²']);
    const before = await doc(), n0 = r.log.broker.length;
    await line(J).getByLabel('Unit for ' + JN, { exact: true }).selectOption('mA/cm²');
    T.ok(/now read j @ 0\.6 V in mA\/cm²\. Their targets convert with it, so no score changes\./.test(flat(await ed.locator('[data-k="pt-unotes"]').innerText())), 'said once: ' + flat(await ed.locator('[data-k="pt-unotes"]').innerText()));
    await ed.getByRole('button', { name: 'Save', exact: true }).click();
    await live.waitFor(async () => kpi(await doc(), J).unit === 'mA/cm²', { timeout: 10000, what: 'the unit on the broker' });
    d = await doc();
    T.eq('the unit, the target and the reading, with the gate’s that reads the same value; one PUT', [[J, G].map((id) => [kpi(d, id).unit, kpi(d, id).target]), reads(d, J), stateWrites(r, n0).map((x) => [x.method, x.path, x.status])],
      [[['mA/cm²', 360], ['mA/cm²', 360]], [['LR-SSC-09', 391]], [['PUT', '/state/' + ID, 200]]]);
    const v1 = (await broker.get(ID)).version;
    await p.waitForTimeout(4000);
    T.eq('the broker, applying them after the save, agrees: nothing more is written', (await broker.get(ID)).version, v1);
    T.ok(/391/.test(await panel.innerText()) && !/0\.391/.test(await panel.innerText()), 'the Samples tab in the new unit');

    /* an electrolyzer analyzed later: it counts for the electrolyzer KPIs only, and is the best of them */
    const E3 = Object.assign(CELLS.entry(43, '261214_ELX-HP6-12-03', new Date().toLocaleDateString('en-CA', { timeZone: 'America/Boise' }), CELLS.M, { membrane: 'HP6-12', membrane_lot: 'R08', anode_layer: 'CCM', cathode_layer: 'CCM', loading: 0.3 },
      [CELLS.unit('elx_polcurve', 'b04', CELLS.HOT, { 'V @ 1 A/cm²': 1.68, 'V @ 2 A/cm²': 1.852 }), CELLS.unit('elx_eis', 'b04', CELLS.HOT, { HFR: 0.1093 })], 'Greenlight 1'), { timestamp: at });
    await portalKeeps(ix.runs.concat([E3]), ix.people);
    const a = await portalTells([E3.sample_name], 'stored', IC.email);
    T.eq('what the portal shows under it', [a.status, a.body.changed, a.body.says[E3.sample_name].filter((x) => x.objective && x.objective.id === OB).map((x) => [x.state, /HP6-12 data sheet/.test(x.objective.statement)])], [200, [OB], [['in', true]]]);
    d = await doc();
    T.eq('the electrolyzer KPIs read it; the fuel cell ones as before, in their new unit', [reads(d, V), reads(d, H), reads(d, J), reads(d, X)], [[['ELX-HP6-12-03', 1.852]], [['ELX-HP6-12-03', 109.3]], [['LR-SSC-09', 391]], [['LR-SSC-08', 1.5]]]);
    await lookAgain(r);
    await panel.locator('[data-k="ps:' + E3.sample_name + '"]').waitFor({ timeout: 20000 });
    T.eq('on the open page, in its group', (await panel.locator('tr.pt-gr').allInnerTexts()).map(flat), ['Fuel cells 12', 'Electrolyzers 3']);

    /* My Projects: what the portal reads under her KPI, in the unit it has */
    m = await page(FILES.mine, { hubSession: PRIYA });
    await waitText(m, 'Publish the HP6-12 data sheet');
    await m.page.getByRole('button', { name: 'Expand all' }).click();
    const under = m.page.locator('.mine-rrow', { hasText: 'Portal reads' });
    await under.first().waitFor({ timeout: 15000 });
    const all = (await under.allInnerTexts()).map(flat);
    T.ok(all.some((t) => /^Portal reads 391 LR-SSC-09/.test(t)) && all.some((t) => /^Portal reads 109 ELX-HP6-12-03/.test(t)), 'My Projects says what each reads: ' + JSON.stringify(all.slice(0, 4)));
    T.eq('My Projects: no errors, nothing written', [clean(m), stateWrites(m).length], [[], 0]);

    /* the history: one line a KPI, and Put back undoes it to the letter, whatever came in since */
    await p.reload({ waitUntil: 'load' });
    await waitText(r, 'Loaded Fuel Cell.');
    await p.locator('[data-k="act-last"]').first().click();
    const act = p.locator('[data-k="act-list"]'), says = async () => (await act.locator('.act-l > span').allInnerTexts()).map(flat);
    await act.locator('.act-save').first().waitFor({ timeout: 15000 });
    const unitLines = (await says()).filter((t) => /unit from/.test(t));
    T.eq('a unit and its target, said once for each of the two', unitLines.map((t) => /unit from “A\/cm²” to “mA\/cm²” and target from 0\.36 A\/cm² to 360 mA\/cm²/.test(t)), [true, true]);
    for (let i = 0; i < 2; i++) {
      const n1 = r.log.broker.length;
      const l = act.locator('.act-l', { hasText: 'unit from “A/cm²”' }).nth(i);
      await l.locator('.act-back').click();
      await p.locator('.act-ask').locator('button').first().click();
      await live.waitFor(async () => { const x = await doc(); return [J, G].filter((id) => kpi(x, id).unit === 'A/cm²').length === i + 1; }, { timeout: 10000, what: 'unit ' + (i + 1) + ' put back' });
      T.eq('put back in one PUT', stateWrites(r, n1).map((x) => [x.method, x.status]), [['PUT', 200]]);
    }
    const now = await doc(), core = (x) => ({ kpis: x.kpis.filter((k) => k.objectiveId === OB), reads: [J, X].map((id) => x.kpiUpdates.filter((u) => u.kpiId === id)) });
    T.ok(UN.same(core(before), core(now)), 'the KPIs and their readings are as they were, to the letter');
    T.eq('and the cell analyzed since stays', reads(now, V), [['ELX-HP6-12-03', 1.852]]);
    const v2 = (await broker.get(ID)).version; await p.waitForTimeout(4000);
    T.eq('the broker agrees with that too', (await broker.get(ID)).version, v2);
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); if (m) await m.close(); }
});

add('Execution: offline keeps the change and saves it when back', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  await r.ctx.setOffline(true);
  await r.page.getByRole('button', { name: 'End objective' }).first().click();
  await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'End objective' }).click();
  await waitText(r, 'Changes are kept here', 15000);
  T.ok(!((await broker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), 'not on the broker while offline');
  await r.ctx.setOffline(false);
  await r.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), { timeout: 15000, what: 'the change on the broker after reconnecting' });
  T.ok(true, 'saved once back online');
  T.eq('no errors besides the offline requests', r.log.pageErrors, []);
  await r.close();
});

add('Execution: read-only links never write', async () => {
  const r = await page(FILES.execution + '?readonly=1&objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  const acted = await walk(r.page, STEPS, 11);
  await settled(r);
  T.ok(acted > STEPS * 0.3, 'the walk acted ' + acted + ' times');
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Execution: a storage error at load writes nothing and the page retries by itself', async () => {
  await broker.restart();
  await broker.fail('EXEC-DIV-EL', { mode: 500, ops: 'read' });
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await r.page.waitForTimeout(2500);
  T.ok(r.log.broker.some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 502), 'the broker answers 502, not 404');
  T.eq('nothing written while the read fails', stateWrites(r).length, 0);
  await broker.recover();
  await waitText(r, 'Loaded Electrolyzer.', 20000);
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'it loaded by itself once storage answered, with the link applied');
  T.eq('still nothing written', stateWrites(r).length, 0);
  T.eq('no errors besides the 502', clean(r, /status of 502/), []);
  await r.close();
});

/* the loading display (December 17, kit/load.js; claude/loading-display.md): the Hub's card over the page until
   the data is in, its failure card with the next try and Details, the slow card and its Try again, the 20 s
   timeout, and the logo at the top left, which builds while a load you asked for runs */
add('Loading: a first load that fails shows the card, Details and the next try; Try again loads', async () => {
  await broker.restart();
  await broker.fail('portfolio', { mode: 500, ops: 'read' });
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  const card = r.page.locator('[data-k="load"]');
  await r.page.locator('[data-k="load"].is-failed').waitFor({ timeout: 15000 });
  T.eq('the page\'s first-paint copy is gone', await r.page.locator('#calm-load-static').count(), 0);
  T.eq('the title', (await card.locator('.cl-title').innerText()).trim(), 'Execution couldn’t load');
  T.ok(/^The broker answered with an error\. This page tries again in \d+ s\.$/.test((await card.locator('.cl-body').innerText()).trim()), 'what to do, and the next try');
  T.eq('the badge, the stopped logo', [await card.locator('.cl-badge.t-bad').count(), await card.locator('.cl-mark.is-stopped').count()], [1, 1]);
  await card.getByRole('button', { name: 'Details' }).click();
  T.eq('what the broker said', (await card.locator('.cl-detail code').innerText()).trim(), 'GET /state/portfolio → 502 bad gateway');
  T.eq('Details is a toggle', await card.locator('.cl-more').getAttribute('aria-expanded'), 'true');
  await broker.recover();
  await card.getByRole('button', { name: 'Try again' }).click();
  await waitText(r, 'Loaded Electrolyzer.', 15000);
  await r.page.locator('[data-k="load"]').waitFor({ state: 'detached', timeout: 5000 });
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'loaded, with the link applied');
  T.eq('the Celadyne logo at the top left', await r.page.locator('.brand-mark.logo .lg-p').count(), 4);
  T.eq('nothing written', stateWrites(r).length, 0);
  T.eq('no errors besides the 502', clean(r, /status of 502/), []);
  await r.close();
});

add('Loading: a slow broker shows the slow card at 8 s; a request with no answer is given up at 20 s', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  /* from here the browser holds every request for the plan unanswered (the broker itself answers its storage
     errors within its own 20 s), and the page loads again */
  const HELD = /\/state\/portfolio$/;
  await r.ctx.route(HELD, () => {});
  await r.page.reload();
  const card = r.page.locator('[data-k="load"]');
  await card.locator('.cl-say').waitFor({ timeout: 10000 });
  T.eq('loading', (await card.locator('.cl-title').innerText()).trim(), 'Getting Execution ready');
  await r.page.locator('[data-k="load"].is-slow').waitFor({ timeout: 12000 });
  T.eq('the slow card', (await card.locator('.cl-title').innerText()).trim(), 'Still loading Execution');
  T.ok(/^Waiting on the broker · \d+ s$/.test((await card.locator('.cl-wait').innerText()).trim()), 'what it waits on, and how long');
  T.eq('Try again has the focus', await r.page.evaluate(() => document.activeElement && document.activeElement.textContent.trim()), 'Try again');
  /* Try again drops the stuck request and starts over: still held, so the card is loading again */
  await card.getByRole('button', { name: 'Try again' }).click();
  await r.page.locator('[data-k="load"]:not(.is-slow) .cl-say').waitFor({ timeout: 5000 });
  T.eq('back to the loading card', (await card.locator('.cl-title').innerText()).trim(), 'Getting Execution ready');
  /* 20 s after Try again the page gives the request up as a dropped connection, and counts down to its next try */
  await r.page.locator('[data-k="load"].is-failed').waitFor({ timeout: 26000 });
  T.eq('the failure card', (await card.locator('.cl-title').innerText()).trim(), 'Execution couldn’t reach the broker');
  T.ok(/^Check your connection\. This page tries again in \d+ s\.$/.test((await card.locator('.cl-body').innerText()).trim()), 'and its next try');
  await card.getByRole('button', { name: 'Details' }).click();
  T.eq('what the broker said', (await card.locator('.cl-detail code').innerText()).trim(), 'GET /state/portfolio → no answer in 20 s');
  await r.ctx.unroute(HELD);
  await waitText(r, 'Loaded Electrolyzer.', 15000);
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'it loaded by itself on its next try');
  T.eq('nothing written', stateWrites(r).length, 0);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Loading: a load you ask for builds the logo and says "Updating the objectives" in the top bar', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  T.eq('a first load says it for screen readers, not as a toast', await r.page.locator('.toast', { hasText: 'Loaded Electrolyzer.' }).count(), 0);
  await broker.restart();
  await broker.fail('portfolio', { mode: 'slow', delay: 2.5, ops: 'read' });
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await r.page.getByRole('button', { name: 'Load from the broker' }).click();
  await r.page.keyboard.press('Escape');
  await r.page.locator('[data-k="updating"]').waitFor({ timeout: 3000 });
  T.eq('the top bar says so', (await r.page.locator('[data-k="updating"]').first().innerText()).trim(), 'Updating the objectives');
  T.eq('the logo builds', await r.page.locator('.brand-mark.logo.is-building').count(), 1);
  T.eq('no card over a page that has data', await r.page.locator('[data-k="load"]').count(), 0);
  await r.page.locator('[data-k="updating"]').waitFor({ state: 'detached', timeout: 15000 });
  T.eq('done: the logo stops', await r.page.locator('.brand-mark.logo.is-building').count(), 0);
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'the page stayed');
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Execution: a failed reload keeps the page and its data', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  await broker.restart();
  await broker.fail('portfolio', { mode: 500, ops: 'read' });
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await r.page.getByRole('button', { name: 'Load from the broker' }).click();
  await r.page.waitForTimeout(1500);
  await r.page.keyboard.press('Escape');
  T.ok(await has(r, 'Qualify the 10-cell short stack for durability testing'), 'the objective is still on the page');
  await broker.recover();
  await r.page.getByRole('button', { name: 'End objective' }).first().click();
  await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'End objective' }).click();
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), { timeout: 10000, what: 'an edit after the failed reload is saved' });
  T.ok(true, 'and it still saves');
  await r.close();
});

add('Execution: no token, then a token from Settings; a refused token', async () => {
  let r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-02', { token: null });
  await waitText(r, 'Open this app from the Hub, or add the token in Settings.');
  T.eq('no state request without a token', r.log.broker.filter((x) => /^\/state\//.test(x.path)).length, 0);
  /* the loading card says so over the page (December 17), and its Open settings steps aside for Settings */
  await r.page.locator('[data-k="load"]').getByText('No broker token in this browser yet').waitFor();
  await r.page.locator('[data-k="load"]').getByRole('button', { name: 'Open settings' }).click();
  T.eq('the card stepped aside', await r.page.locator('[data-k="load"]').count(), 0);
  await r.page.getByLabel('Broker token').fill(broker.token);
  await r.page.getByRole('button', { name: 'Save token' }).click();
  await waitText(r, 'Loaded Fuel Cell.');
  T.eq('kept in this browser', await r.page.evaluate(() => localStorage.getItem('rd_broker_token')), broker.token);
  T.eq('the link applied on the first good load', await r.page.evaluate(() => localStorage.getItem('rd_division')), 'DIV-FC');
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.execution, { token: 'wrong-token' });
  await waitText(r, 'The broker didn’t accept the token');
  T.eq('nothing written', stateWrites(r).length, 0);
  await r.close();
  r = await page(FILES.execution + '?token=' + encodeURIComponent(broker.token) + '&objective=OBJ-FC-2026Q4-02', { token: null });
  await waitText(r, 'Loaded Fuel Cell.');
  T.ok(!/token=/i.test(r.page.url()), 'a ?token= link loads, and the token leaves the address bar');
  await r.close();
});

add('Execution and Sales: the kanban has its own tab, and there is no Tasks tab', async () => {
  for (const [app, q] of [['execution', '?objective=OBJ-EL-2026Q4-02'], ['sales', '?division=DIV-BD&objective=OBJ-BD-2026Q4-01']]) {
    const r = await page(FILES[app] + q);
    await waitText(r, 'Loaded ');
    const p = r.page;
    const tabs = (await p.locator('[aria-label="Objective sections"]').getByRole('button').allInnerTexts()).map((t) => t.trim());
    /* Orders (November 9) on an objective switched on for them: Sales' pilot objective takes orders */
    T.eq(app + ': tabs (Sales: no Experiments since November 3)', tabs, ['Overview', 'Key results', 'Stage-gates', 'Kanban'].concat(app === 'sales' ? ['Orders', 'RAID log'] : ['RAID log', 'Experiments']));   // the Risks tab became the RAID log (December 5)
    T.eq(app + ': no Up next on the Overview (tasks removed October 15)', await p.getByText('Up next', { exact: true }).count(), 0);
    await p.getByRole('button', { name: 'Stage-gates', exact: true }).click();
    await p.waitForSelector('[data-k="gates-panel"]');
    T.eq(app + ': Stage-gates shows the gates, no board and no switch', [await p.locator('[data-k="kb"]').count(), await p.getByRole('group', { name: 'Show stage-gates as' }).count()], [0, 0]);
    await p.getByRole('button', { name: 'Kanban', exact: true }).click();
    await p.waitForSelector('[data-k="kb"]');
    T.eq(app + ': Kanban shows the board, not the gates', await p.locator('[data-k="gates-panel"]').count(), 0);
    T.eq(app + ': moving between them writes nothing', stateWrites(r).length, 0);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Execution: the Experiments tab reads Current step, Logic trees, then the logic tree', async () => {
  /* November 3: Logic trees (the trees, Manage trees, New tree) moved out of Current step to sit just above the logic
     tree it opens. (Sales has had no Experiments tab since the same day; its own section follows.) */
  for (const [app, q] of [['execution', '?objective=OBJ-EL-2026Q4-01']]) {
    const r = await page(FILES[app] + q);
    await waitText(r, 'Loaded ');
    const p = r.page;
    await p.getByRole('button', { name: 'Experiments', exact: true }).click();
    await p.waitForSelector('[data-k="etb"]');
    const tops = await p.evaluate(() => ['current-step', 'logic-trees', 'etb'].map((k) => { const el = document.querySelector('[data-k="' + k + '"]'); return el ? Math.round(el.getBoundingClientRect().top + scrollY) : null; }));
    {
      T.ok(tops[0] < tops[1] && tops[1] < tops[2], 'execution: Current step, Logic trees, then the logic tree, top to bottom (' + tops.join(', ') + ')');
      const lt = p.locator('[data-k="logic-trees"]');
      T.eq('execution: Manage trees and New tree are in Logic trees, not Current step', [await lt.getByRole('button', { name: 'Manage trees', exact: true }).count(), await lt.getByRole('button', { name: 'New tree' }).count(), await p.locator('[data-k="current-step"]').getByRole('button', { name: 'Manage trees', exact: true }).count(), await p.locator('[data-k="current-step"]').getByRole('button', { name: 'New tree' }).count()], [1, 1, 0, 0]);
      const trees = lt.locator('button.step-tree');
      const n = await trees.count();
      T.ok(n >= 2, 'execution: the trees are in it (' + n + ')');
      const pick = trees.nth(1), name = (await pick.locator('.strong').innerText()).trim();
      await pick.click();
      await p.waitForTimeout(300);
      T.eq('execution: picking one there opens it in the logic tree below', [await pick.getAttribute('aria-pressed'), (await p.locator('[data-k="etb"] .h2, [data-k="etb"] h2').first().innerText()).trim() === 'Logic tree', (await p.locator('[data-k="etb"]').innerText()).includes(name)], ['true', true, true]);
    }
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Sales: no Experiments tab; a link to it opens the Overview, and the stored logic tree is kept', async () => {
  /* November 3: Sales' board leaves out the current step and the logic tree. Its Overview has no Current step card,
     a link naming the Experiments tab opens the Overview, and the document's stored tree stays as it was. */
  const before = JSON.stringify((((await broker.get('BIZ-DIV-BD')).doc || {}).etbTrees || {})['OBJ-BD-2026Q4-01'] || null);
  T.ok(before !== 'null', 'sales: the seed holds a logic tree for the pilot objective');
  const r = await page(FILES.sales + '?division=DIV-BD&objective=OBJ-BD-2026Q4-01&tab=exp');
  await waitText(r, 'Loaded ');
  const p = r.page;
  const tabs = (await p.locator('[aria-label="Objective sections"]').getByRole('button').allInnerTexts()).map((t) => t.trim());
  T.eq('sales: the tabs, no Experiments', tabs, ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'Orders', 'RAID log']);   // Orders: it takes orders (November 9)
  T.eq('sales: ?tab=exp opens the Overview', await p.locator('[aria-label="Objective sections"] [aria-current="page"]').innerText().then((t) => t.trim()), 'Overview');
  T.eq('sales: no Current step card, no logic tree, nothing about experiments', [await p.locator('[data-k="ov-step"]').count(), await p.locator('[data-k="etb"]').count(), await p.locator('[data-k="current-step"]').count(), await p.getByText('Open experiments').count(), await p.getByText('Record outcome').count()], [0, 0, 0, 0, 0]);
  T.ok((await p.locator('.ov-three > [data-k]').count()) === 2, 'sales: Latest readings and Initiative metrics side by side');
  for (const t of ['Key results', 'Stage-gates', 'Kanban', 'Orders', 'RAID log', 'Overview']) await p.getByRole('button', { name: t, exact: true }).click();
  T.eq('sales: going through every tab writes nothing', stateWrites(r).length, 0);
  T.eq('sales: the stored tree is as it was', JSON.stringify((((await broker.get('BIZ-DIV-BD')).doc || {}).etbTrees || {})['OBJ-BD-2026Q4-01'] || null), before);
  T.eq('sales: no errors', clean(r), []);
  await r.close();
});

add('Execution: the logic tree goes full screen and back', async () => {
  for (const [app, q] of [['execution', '?objective=OBJ-EL-2026Q4-01']]) {   // Sales has no logic tree since November 3
    const r = await page(FILES[app] + q);
    await waitText(r, 'Loaded ');
    const p = r.page;
    await p.getByRole('button', { name: 'Experiments', exact: true }).click();
    await p.waitForSelector('[data-k="etb"]');
    const btn = p.locator('[data-k="etb-full"]');
    /* the panel: full screen or not, covering the window, the browser's own full screen, the page behind held still,
       the graph's height, and what's on top at the window's top edge */
    const state = () => p.evaluate(() => {
      const el = document.querySelector('[data-k="etb"]'), b = el.getBoundingClientRect(), g = el.querySelector('.etb-gwrap');
      const t = document.elementFromPoint(innerWidth / 2, 6);
      return {
        full: /\betb-full\b/.test(el.className),
        covers: Math.round(b.left) === 0 && Math.round(b.top) === 0 && Math.round(b.right) === innerWidth && Math.round(b.bottom) === innerHeight,
        fs: !!document.fullscreenElement, locked: getComputedStyle(document.documentElement).overflow === 'hidden',
        gh: g ? Math.round(g.getBoundingClientRect().height) : 0, onTop: !!(t && t.closest('[data-k="etb"]')),
        /* the graph and its legend reach the bottom of the panel's body (nothing left over) */
        gap: (() => { const body = el.querySelector('.etb-body'), leg = el.querySelector('.etb-legend'); if (!body || !leg) return null; return Math.abs(Math.round(body.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(body).paddingBottom) || 0) - leg.getBoundingClientRect().bottom)); })()
      };
    });
    T.eq(app + ': a Full screen button in the logic tree\'s header', [await btn.count(), await btn.getAttribute('aria-label')], [1, 'Full screen']);
    await btn.click();
    await p.waitForTimeout(500);
    let st = await state();
    T.eq(app + ': full screen: the tree covers the window, the browser goes full screen, the page behind holds still', [st.full, st.covers, st.fs, st.locked, st.onTop], [true, true, true, true, true]);
    T.ok(st.gh > 560 && st.gap <= 1, app + ': the graph takes the height that\'s left (' + st.gh + ' px, ' + st.gap + ' px to spare)');
    T.eq(app + ': the button says how to leave', [(await btn.textContent()).trim(), await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-k'))], ['Exit full screen', 'etb-full']);
    await p.locator('[data-k="etb"] button.etb-gn').first().click();
    await p.waitForSelector('aside[aria-label="Editor"]');
    T.ok(await p.evaluate(() => { const a = document.querySelector('aside[aria-label="Editor"]').getBoundingClientRect(); const t = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2); return !!(t && t.closest('aside[aria-label="Editor"]')); }), app + ': an experiment opens over it');
    await p.locator('aside[aria-label="Editor"] .sh-head').getByRole('button', { name: 'Close' }).click();
    st = await state();
    T.eq(app + ': closing the experiment leaves full screen as it was', [st.full, st.fs], [true, true]);
    await btn.click();
    await p.waitForTimeout(400);
    st = await state();
    T.eq(app + ': Exit full screen: back in the page, the browser too, and the page scrolls again', [st.full, st.covers, st.fs, st.locked], [false, false, false, false]);
    /* leaving the browser's full screen (what Esc does there) leaves the tree's too */
    await btn.click();
    await p.waitForTimeout(400);
    await p.evaluate(() => document.exitFullscreen());
    await p.waitForTimeout(400);
    st = await state();
    T.eq(app + ': leaving the browser\'s full screen leaves it too', [st.full, st.fs, st.locked], [false, false, false]);
    /* where the browser can't go full screen (a Confluence embed, a phone): the tree still fills the window; Escape ends it */
    await p.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => false }));
    await btn.click();
    await p.waitForTimeout(300);
    st = await state();
    T.eq(app + ': no browser full screen: the tree still fills the window', [st.full, st.covers, st.fs], [true, true, false]);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    T.eq(app + ': Escape ends it', (await state()).full, false);
    T.eq(app + ': nothing written', stateWrites(r).length, 0);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Execution: the logic tree graph zooms with the wheel and moves when dragged, as the old graph did', async () => {
  /* October 22: the Calm graph (October 14) had lost what Cytoscape gave the old one: the wheel zooms around the
     pointer (at Cytoscape's rate, ten times for 250 px), dragging the background moves the graph, two fingers pinch.
     An experiment still drags itself and still opens. In the panel and in full screen; the page never scrolls. */
  for (const [app, q] of [['execution', '?objective=OBJ-EL-2026Q4-01']]) {   // Sales has no logic tree since November 3
    const r = await page(FILES[app] + q, { context: { hasTouch: true } });
    await waitText(r, 'Loaded ');
    const p = r.page;
    await p.getByRole('button', { name: 'Experiments', exact: true }).click();
    await p.waitForSelector('[data-k="etb"] .etb-gwrap');
    /* a load past 0.3 s shows the loading card, and the page rises as it leaves (December 17): measured once it is still */
    await p.waitForTimeout(300);
    await p.waitForFunction(() => !document.querySelector('.cw.cl-rise'));
    await p.evaluate(() => { const b = document.querySelector('[data-k="etb"]').getBoundingClientRect(); window.scrollTo(0, b.top + scrollY - 40); });
    await p.waitForTimeout(200);
    /* the view as drawn: the shift and zoom, the page's scroll, an experiment's middle and offset, the editor */
    const view = (label) => p.evaluate((label) => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), c = w.querySelector('.etb-gcanvas');
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([\d.]+)\)/.exec(c.style.transform) || [];
      const n = label ? Array.from(w.querySelectorAll('button.etb-gn')).find((b) => b.getAttribute('aria-label') === label) : null;
      const nb = n ? n.getBoundingClientRect() : null;
      return { x: +m[1], y: +m[2], z: +m[3], page: Math.round(scrollY), node: nb ? [nb.left + nb.width / 2, nb.top + nb.height / 2] : null, style: n ? n.getAttribute('style') : null, editor: !!document.querySelector('aside[aria-label="Editor"]'), moving: /\betb-panning\b/.test(w.className) };
    }, label);
    /* an experiment wholly inside the area */
    const pickNode = () => p.evaluate(() => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), a = w.getBoundingClientRect();
      const n = Array.from(w.querySelectorAll('button.etb-gn')).find((b) => { const q = b.getBoundingClientRect(); return q.left > a.left + 4 && q.right < a.right - 4 && q.top > a.top + 4 && q.bottom < a.bottom - 4; });
      return n ? n.getAttribute('aria-label') : null;
    });
    /* a spot on the background with background gap px to its right too (a finger on an experiment drags it) */
    const bgSpot = (gap) => p.evaluate((gap) => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), a = w.getBoundingClientRect();
      const bg = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && w.contains(t) && !t.closest('button'); };
      for (let y = a.top + 30; y < a.bottom - 30; y += 11) for (let x = a.left + 60; x < a.right - 60 - gap; x += 13) if (bg(x, y) && bg(x + gap, y) && bg(x + gap / 2, y)) return [x, y];
      return null;
    }, gap);
    const fit = async () => { await p.locator('[data-k="etb"]').getByRole('button', { name: 'Fit', exact: true }).click(); await p.waitForTimeout(150); };
    const near = (a, b, d) => Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d;
    const wheelAtNode = async (where) => {
      const label = await pickNode();
      const v0 = await view(label);
      await p.mouse.move(v0.node[0], v0.node[1]);
      await p.mouse.wheel(0, -100);
      await p.waitForTimeout(250);
      const v1 = await view(label);
      T.ok(Math.abs(v1.z / v0.z - Math.pow(10, 0.4)) < 0.01 || v1.z === 2.5, app + where + ': one wheel notch zooms in as the old graph did (' + Math.round(v0.z * 100) + '% to ' + Math.round(v1.z * 100) + '%)');
      T.ok(near(v1.node, v0.node, 2), app + where + ': the experiment under the pointer stays under it (' + [v1.node[0] - v0.node[0], v1.node[1] - v0.node[1]].map((d) => d.toFixed(1)) + ' px)');
      T.eq(app + where + ': the page doesn\'t scroll', v1.page, v0.page);
      await p.mouse.wheel(0, 100);
      await p.waitForTimeout(250);
      const v2 = await view(label);
      T.ok(Math.abs(v2.z - v0.z) < 0.002 || v1.z === 2.5, app + where + ': a notch back out returns it');
    };
    await wheelAtNode('');
    /* dragging the background moves the graph, opens nothing and selects no text (it starts on a label where
       there is one) */
    await fit();
    const spot = (await p.evaluate(() => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), a = w.getBoundingClientRect();
      for (let y = a.top + 12; y < a.bottom - 12; y += 7) for (let x = a.left + 12; x < a.right - 12; x += 9) {
        const t = document.elementFromPoint(x, y);
        if (t && w.contains(t) && !t.closest('button') && Array.from(t.childNodes).some((c) => c.nodeType === 3 && c.textContent.trim())) return [x, y];
      }
      return null;
    })) || await bgSpot(0);
    const d0 = await view(null);
    await p.mouse.move(spot[0], spot[1]);
    await p.mouse.down();
    await p.mouse.move(spot[0] - 60, spot[1] - 40, { steps: 6 });
    const dm = await view(null);
    await p.mouse.up();
    await p.waitForTimeout(200);
    const d1 = await view(null);
    T.ok(Math.abs(d1.x - d0.x + 60) < 0.11 && Math.abs(d1.y - d0.y + 40) < 0.11 && d1.z === d0.z, app + ': dragging the background by (-60, -40) moves the graph with it');
    T.eq(app + ': a grabbing hand while it moves; nothing opened or selected, the page still', [dm.moving, d1.moving, d1.editor, await p.evaluate(() => String(getSelection())), d1.page], [true, false, false, '', d0.page]);
    /* what moves past the area's edge is hidden by it */
    await fit();
    const top = await p.evaluate(() => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), a = w.getBoundingClientRect();
      const n = Array.from(w.querySelectorAll('button.etb-gn')).sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top)[0];
      const b = n.getBoundingClientRect();
      return { label: n.getAttribute('aria-label'), lift: Math.ceil(b.top + b.height / 2 - a.top) + 30 };
    });
    const sp2 = await bgSpot(0);
    await p.mouse.move(sp2[0], sp2[1]);
    await p.mouse.down();
    await p.mouse.move(sp2[0], sp2[1] - top.lift, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(150);
    T.ok(await p.evaluate((label) => {
      const w = document.querySelector('[data-k="etb"] .etb-gwrap'), n = Array.from(w.querySelectorAll('button.etb-gn')).find((b) => b.getAttribute('aria-label') === label);
      const b = n.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return b.top + b.height / 2 < w.getBoundingClientRect().top && !(t && w.contains(t));
    }, top.label), app + ': moved up past the area\'s top, an experiment is hidden, not drawn over the page');
    /* an experiment still drags itself, and still opens */
    await fit();
    const label = await pickNode();
    const n0 = await view(label);
    await p.mouse.move(n0.node[0], n0.node[1]);
    await p.mouse.down();
    await p.mouse.move(n0.node[0] + 40, n0.node[1] + 20, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(200);
    const n1 = await view(label);
    T.ok(near([n1.node[0] - n0.node[0], n1.node[1] - n0.node[1]], [40, 20], 1) && n1.x === n0.x && n1.y === n0.y && !n1.editor, app + ': an experiment dragged moves itself, not the view, and doesn\'t open');
    await p.locator('[data-k="etb"] button.etb-gn[aria-label="' + label + '"]').click();
    await p.waitForSelector('aside[aria-label="Editor"]');
    T.ok(true, app + ': a click still opens it');
    await p.locator('aside[aria-label="Editor"] .sh-head').getByRole('button', { name: 'Close' }).click();
    await p.locator('[data-k="etb"]').getByRole('button', { name: 'Re-layout', exact: true }).click();
    await p.waitForTimeout(150);
    /* two fingers pinch around the point between them; one finger moves it */
    const cdp = await p.context().newCDPSession(p);
    const tp = await bgSpot(100);
    const cx = tp[0] + 50, cy = tp[1];
    const t0 = await view(null);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 50, y: cy, id: 1 }, { x: cx + 50, y: cy, id: 2 }] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 50 - 10 * i, y: cy, id: 1 }, { x: cx + 50 + 10 * i, y: cy, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(200);
    const t1 = await view(null);
    const org = await p.evaluate(() => { const w = document.querySelector('[data-k="etb"] .etb-gwrap'), b = w.getBoundingClientRect(); return [b.left + w.clientLeft, b.top + w.clientTop]; });
    const under = (v) => [(cx - org[0] - v.x) / v.z, (cy - org[1] - v.y) / v.z];
    T.ok(Math.abs(t1.z / t0.z - 2) < 0.01 && near(under(t1), under(t0), 0.5) && t1.page === t0.page, app + ': two fingers going from 100 to 200 px apart: twice the zoom, around the point between them');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 3 }] });
    for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + 10 * i, y: cy + 5 * i, id: 3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(200);
    const t2 = await view(null);
    T.ok(Math.abs(t2.x - t1.x - 40) < 0.11 && Math.abs(t2.y - t1.y - 20) < 0.11 && t2.page === t1.page && !t2.editor, app + ': one finger moves it');
    await cdp.detach();
    /* full screen: + zooms around the middle of the bigger area (measured, not remembered from the panel), and the
       same wheel */
    await fit();
    await p.locator('[data-k="etb-full"]').click();
    await p.waitForTimeout(500);
    const midOf = (v) => p.evaluate((v) => { const w = document.querySelector('[data-k="etb"] .etb-gwrap'); return [(w.clientWidth / 2 - v.x) / v.z, (w.clientHeight / 2 - v.y) / v.z]; }, v);
    const f0 = await view(null), m0 = await midOf(f0);
    await p.locator('[data-k="etb"]').getByRole('button', { name: 'Zoom in', exact: true }).click();
    await p.waitForTimeout(150);
    const f1 = await view(null), m1 = await midOf(f1);
    T.ok(Math.abs(f1.z / f0.z - 1.2) < 0.01 && near(m1, m0, 0.5), app + ': full screen: + zooms in around the middle of the area (' + m0.map((d, i) => (m1[i] - d).toFixed(2)) + ')');
    await fit();
    await wheelAtNode(' (full screen)');
    await p.locator('[data-k="etb-full"]').click();
    await p.waitForTimeout(300);
    T.eq(app + ': nothing written', stateWrites(r).length, 0);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Execution: the logic tree\'s Waterfall draws its labels, at its own size, clear of the bars', async () => {
  /* October 22: every label the chart draws from the tree (months, names, dates, outcomes) was missing, because the
     runtime wrapped bound text in an HTML span, which SVG doesn't draw. The chart was also drawn 920 wide and
     stretched to its area, so on a big screen or in full screen its text grew to twice its size. Now it is drawn at
     its area's width (at least 680), every label shows, and a name beside its bar never sits on a bar. */
  for (const [app, q] of [['execution', '?objective=OBJ-EL-2026Q4-01']]) {   // Sales has no logic tree since November 3
    for (const vw of [1440, 1920]) {
      const r = await page(FILES[app] + q, { viewport: { width: vw, height: 1000 } });
      await waitText(r, 'Loaded ');
      const p = r.page;
      const tag = app + ' at ' + vw + ' px';
      await p.getByRole('button', { name: 'Experiments', exact: true }).click();
      await p.waitForSelector('[data-k="etb"]');
      await p.locator('[data-k="etb"]').getByRole('button', { name: 'Waterfall', exact: true }).click();
      await p.waitForSelector('svg.etb-wf');
      await p.waitForTimeout(300);
      /* what the chart shows: its labels drawn, its size against its area's, and what sits on what */
      const look = () => p.evaluate(() => {
        const svg = document.querySelector('svg.etb-wf'), wrap = svg.closest('.etb-wfwrap');
        const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const hit = (a, c) => a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1;
        const texts = Array.from(svg.querySelectorAll('text')).map((t) => ({ el: t, cls: t.getAttribute('class') || '', s: t.textContent, bx: box(t), own: t.closest('g.etb-wf-g') }));
        const boxes = Array.from(svg.querySelectorAll('rect.etb-wf-bar, rect.etb-wf-term')).filter((x) => !/etb-wf-leg/.test(x.nextElementSibling ? x.nextElementSibling.getAttribute('class') || '' : '')).map((x) => ({ g: x.closest('g.etb-wf-g'), bx: box(x) }));
        const over = [];
        texts.forEach((t, i) => {
          if (/etb-wf-leg/.test(t.cls)) return;
          boxes.forEach((b) => {
            if (t.own && b.g === t.own) return;   // a name inside its own bar
            if (/etb-wf-termtext/.test(t.cls) && hit(t.bx, b.bx) && t.bx.l >= b.bx.l - 1 && t.bx.r <= b.bx.r + 1) return;   // an outcome in its box
            if (hit(t.bx, b.bx)) over.push(t.s + ' on a bar');
          });
          texts.forEach((u, j) => { if (j > i && !/etb-wf-leg/.test(u.cls) && hit(t.bx, u.bx)) over.push(t.s + ' on ' + u.s); });
        });
        const lead = svg.querySelector('.etb-wf-lead'), out = svg.querySelector('.etb-wf-out');
        const os = out ? getComputedStyle(out) : null;
        return {
          spans: svg.querySelectorAll('span').length,
          blank: texts.filter((t) => !(t.el.getComputedTextLength() > 0)).map((t) => t.cls),
          all: texts.map((t) => t.s).join(' | '),
          width: Math.round(svg.getBoundingClientRect().width), area: wrap.clientWidth, drawn: Number(svg.getAttribute('width')),
          leadPx: lead ? Math.round(lead.getBoundingClientRect().height) : 0,
          over: over,
          halo: os ? [os.paintOrder.split(' ')[0], os.stroke === getComputedStyle(wrap).backgroundColor] : null
        };
      });
      let v = await look();
      T.eq(tag + ': every label is drawn (none in an HTML span)', [v.spans, v.blank], [0, []]);
      T.ok(/Kick-off/.test(v.all) && /EXP-1 /.test(v.all) && /today/.test(v.all) && / to /.test(v.all), tag + ': names, dates, outcomes and months show');
      T.ok(v.drawn === Math.max(680, v.area) && Math.abs(v.width - v.drawn) <= 1, tag + ': drawn at its area\'s width, not stretched (' + v.drawn + ' in ' + v.area + ')');
      T.ok(v.leadPx >= 11 && v.leadPx <= 18, tag + ': text at its own size (' + v.leadPx + ' px lines)');
      T.eq(tag + ': no label on a bar or another label', v.over, []);
      if (v.halo) T.eq(tag + ': a name beside its bar is edged in the background, so lines pass behind it', v.halo, ['stroke', true]);
      /* full screen: the chart takes the wider area at the same text size */
      await p.locator('[data-k="etb-full"]').click();
      await p.waitForTimeout(600);
      const f = await look();
      T.ok(f.drawn === f.area && f.area > v.area && Math.abs(f.width - f.drawn) <= 1 && f.leadPx === v.leadPx && !f.over.length && !f.blank.length, tag + ': full screen: drawn at the wider area\'s width (' + f.drawn + '), text the same size, nothing overlapping');
      await p.locator('[data-k="etb-full"]').click();
      await p.waitForTimeout(400);
      if (vw === 1440) {
        /* a narrower window: drawn again at the new width */
        await p.setViewportSize({ width: 1200, height: 1000 });
        await p.waitForTimeout(500);
        const n = await look();
        T.ok(n.area < v.area && n.drawn === Math.max(680, n.area) && Math.abs(n.width - n.drawn) <= 1 && !n.over.length, tag + ': a narrower window draws it again at the new width (' + n.drawn + '), nothing overlapping');
        /* a name with room on neither side of its bar is cut short; hovering it shows the whole name */
        const cuts = await p.evaluate(() => Array.from(document.querySelectorAll('svg.etb-wf text.etb-wf-out')).filter((t) => t.querySelector('title')).map((t) => {
          const shown = Array.from(t.childNodes).filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join('');
          return { shown: shown, whole: t.querySelector('title').textContent };
        }));
        T.ok((app === 'sales' ? cuts.length > 0 : true) && cuts.every((c) => /…$/.test(c.shown) && c.whole.indexOf(c.shown.slice(0, -1)) === 0 && c.whole.length > c.shown.length), tag + ': a name cut short ends in … and shows whole on hover (' + cuts.map((c) => c.shown).join(', ') + ')');
        /* an area narrower than 680: the chart stays 680 wide, at its text size, and the area scrolls sideways */
        await p.setViewportSize({ width: 1000, height: 1000 });
        await p.waitForTimeout(500);
        const m = await look(), sc = await p.evaluate(() => { const w = document.querySelector('svg.etb-wf').closest('.etb-wfwrap'); return w.scrollWidth > w.clientWidth; });
        T.ok(m.area < 680 && m.drawn === 680 && Math.abs(m.width - 680) <= 1 && sc && m.leadPx === v.leadPx, tag + ': an area narrower than 680 (' + m.area + ') scrolls; the chart stays 680 wide, text the same size');
        await p.setViewportSize({ width: 1200, height: 1000 });
        await p.waitForTimeout(300);
        /* a bar still opens its experiment */
        await p.locator('svg.etb-wf g.etb-wf-g').first().click();
        await p.waitForSelector('aside[aria-label="Editor"]');
        T.ok(true, tag + ': a bar opens its experiment');
        await p.locator('aside[aria-label="Editor"] .sh-head').getByRole('button', { name: 'Close' }).click();
      }
      T.eq(tag + ': nothing written', stateWrites(r).length, 0);
      T.eq(tag + ': no errors', clean(r), []);
      await r.close();
    }
  }
});

add('Execution and Sales: a KPI reading posted on the Overview\'s review table saves', async () => {
  /* October 19: KPI and target rows take readings with the KPI table's own controls */
  for (const [app, obj, docId, name, value, kpiId, unit] of [
    ['execution', 'OBJ-EL-2026Q4-01', 'EXEC-DIV-EL', 'H₂ in O₂', '0.51', 'KPI-EL-2026Q4-01-3-1', '%'],
    ['sales', 'OBJ-BD-2026Q4-01', 'BIZ-DIV-BD', 'Qualified pipeline value', '4.05', 'KPI-BD-2026Q4-01-2-1', ' $M']]) {
    const r = await page(FILES[app] + '?objective=' + obj);
    await waitText(r, 'Loaded ');
    const rv = r.page.locator('[data-k="review"]');
    const ex = rv.getByRole('button', { name: 'Expand all' });
    if (await ex.count()) await ex.click();
    const val = rv.getByRole('button', { name: 'Post a reading for ' + name, exact: true });
    await val.click();
    const input = rv.getByLabel('New value for ' + name);
    await input.fill(value);
    await input.press('Enter');
    await waitText(r, 'Reading posted.');
    await live.waitFor(async () => puts(r).some((x) => x.path === '/state/' + docId && x.status === 200), { timeout: 10000, what: app + ': the PUT of ' + docId });
    const u = (((await broker.get(docId)).doc.kpiUpdates) || []).filter((x) => x.kpiId === kpiId).slice(-1)[0] || {};
    T.eq(app + ': the reading is on the broker', u.value, Number(value));
    T.eq(app + ': the row shows it', (await val.innerText()).trim(), value + unit);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Execution: a pulled KPI saves, reads other divisions\' documents, and every reader agrees', async () => {
  /* October 19 (mods/pull): the CTO adds the average of every objective score on an Electrolyzer key result (the
     CTO starts on every division, R&D and business alike). It saves with what it pulls; its value reads Fuel Cell's
     and Sales' documents too; a fresh page and the engine alone (as the Hub reads it, from the broker's documents
     and today's date) agree. Nothing else is written. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded ');
  const p = r.page;
  const before = r.log.broker.length;
  await p.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  const kt = p.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"]');
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'Pulled from other work' }).click();
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
  T.eq('only Electrolyzer\'s document is written', [...new Set(stateWrites(r, before).map((x) => x.path))], ['/state/EXEC-DIV-EL']);
  const doc = (await broker.get('EXEC-DIV-EL')).doc;
  const k = (doc.kpis || []).find((x) => x.pull);
  T.ok(!!k, 'the pulled KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('with what it pulls', [k.hostType, k.hostId, k.targetType, k.statistic, k.target, k.unit, k.pull.each, k.pull.measure, k.pull.scope.div, k.pull.scope.quarter, k.pull.follow, k.pull.by],
    ['keyResult', 'KR-EL-2026Q4-01-1', 'statistical', 'average', 80, '%', 'objective', 'score', 'all', 'current', true, CTO.email]);
  /* the engine alone over the broker's documents: every division's objectives this quarter, never its own */
  const P = (await broker.get('portfolio')).doc, docs = {};
  for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
  const em = RD.withPortfolio(P, docs);
  const now = new Date(), q = now.getUTCFullYear() + 'Q' + (Math.floor(now.getUTCMonth() / 3) + 1);
  const objs = (P.objectives || []).filter((o) => docs[o.divisionId] && o.quarter === q && o.id !== 'OBJ-EL-2026Q4-01');
  const xs = objs.map((o) => RD.objectiveScore(o.id, em)).filter((x) => x != null);
  T.ok(objs.some((o) => o.divisionId === 'DIV-FC') && objs.some((o) => o.divisionId === 'DIV-BD') && xs.length >= 2, 'it reads Fuel Cell\'s and Business Development\'s objectives too (' + objs.map((o) => o.id).join(', ') + ')');
  const want = Math.round(10 * xs.reduce((a, x) => a + x, 0) / xs.length) / 10 + '%';
  const row = kt.locator('.kpi-row', { hasText: k.name });
  T.eq('the row', (await row.getByRole('button', { name: 'Readings for ' + k.name }).innerText()).trim(), want);
  const page1 = (await p.locator('nav[aria-label="Objectives"] button', { hasText: 'Qualify the 10-cell' }).innerText()).match(/\d+\s*$/);
  const engine = RD.objectiveScore('OBJ-EL-2026Q4-01', em);
  T.eq('the objective\'s score, here and from the engine alone', page1 ? Number(page1[0]) : null, Math.round(engine));
  await settled(r);
  await r.close();
  /* a fresh page reads it the same, and loading writes nothing */
  const r2 = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(r2, 'Loaded ');
  await r2.page.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  const v2 = r2.page.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"]').getByRole('button', { name: 'Readings for ' + k.name });
  T.eq('a fresh page shows the same value', (await v2.innerText()).trim(), want);
  await v2.click();
  T.ok(await has(r2, 'Pulls each objective’s score: every division'), 'and what it pulled');
  T.eq('loading wrote nothing', stateWrites(r2).length, 0);
  T.eq('no errors', clean(r).concat(clean(r2)), []);
  await r2.close();
  /* a lead elsewhere: values only */
  const r3 = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs', { hubSession: { email: 'erin@celadyne.com', orgRole: 'lead' } });
  await waitText(r3, 'Loaded ');
  await r3.page.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  T.eq('Fuel Cell\'s lead gets no menu on it', await r3.page.getByRole('button', { name: 'Actions for ' + k.name }).count(), 0);
  T.eq('no errors (lead)', clean(r3), []);
  await r3.close();
});

add('Sales: a pulled KPI reaches Execution\'s objectives', async () => {
  /* October 19, Corey: "KPIs adding in the sales app cannot see objectives in the execution app. I need to be able to
     reference any objective, regardless of division or business unit." The CTO adds, on a Business Development key
     result, the average of Fuel Cell's objective scores: Sales lists Execution's divisions, reads their documents,
     and writes only its own. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  /* October 20: the live portfolio holds each objective's owner as one email, not a list, and the sheet came up
     blank on it ("clicking pull from other work yields a white window"); hold them that way here, then put them back */
  const owners0 = {};
  ((await broker.get('portfolio')).doc.objectives || []).forEach((o) => { owners0[o.id] = o.owner; });
  await broker.saveAs('portfolio', (doc) => { (doc.objectives || []).forEach((o) => { if (Array.isArray(o.owner)) o.owner = o.owner.length ? String(o.owner[0]) : ''; }); return doc; });
  try {
    const r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=krs');
    await waitText(r, 'Loaded ');
    const p = r.page;
    const before = r.log.broker.length;
    await p.locator('[data-k="KR-BD-2026Q4-01-2"] button.kr-main').click();
    const kt = p.locator('[data-k="kpi-t:keyResult:KR-BD-2026Q4-01-2"]');
    await kt.getByRole('button', { name: 'Add KPI' }).click();
    const ed = p.locator('aside[aria-label="Editor"]');
    await ed.getByRole('button', { name: 'Pulled from other work' }).click();
    const div = ed.locator('label.fld', { has: p.locator('span.lab', { hasText: /^Division$/ }) }).locator('select');   // its name reads the choice too
    T.eq('the CTO starts on every division', await div.inputValue(), 'all');
    T.eq('Execution\'s divisions are listed, with their unit', [await div.locator('option[value="DIV-FC"]').count(), await div.locator('option[value="DIV-EL"]').count(), await div.locator('option[value="unit:UNIT-TECHNI"]').count()], [1, 1, 1]);
    const own = ed.locator('label.fld', { has: p.locator('span.lab', { hasText: /^Owner$/ }) }).locator('select');
    T.eq('owners held as one email are listed, Execution\'s too', await own.locator('option[value="maya@celadyne.com"]').count(), 1);
    await div.selectOption('DIV-FC');
    await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
    await waitText(r, 'KPI added.');
    await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
    T.eq('only Business Development\'s document is written', [...new Set(stateWrites(r, before).map((x) => x.path))], ['/state/BIZ-DIV-BD']);
    const k = ((await broker.get('BIZ-DIV-BD')).doc.kpis || []).find((x) => x.pull);
    T.ok(!!k, 'the pulled KPI is on the broker');
    if (!k) { await r.close(); return; }
    T.eq('pulling Fuel Cell\'s objectives', [k.pull.each, k.pull.measure, k.pull.scope.div, k.pull.scope.quarter], ['objective', 'score', 'DIV-FC', 'current']);
    /* the engine alone over the broker's documents */
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const em = RD.withPortfolio(P, docs);
    const now = new Date(), q = now.getUTCFullYear() + 'Q' + (Math.floor(now.getUTCMonth() / 3) + 1);
    const objs = (P.objectives || []).filter((o) => o.divisionId === 'DIV-FC' && o.quarter === q);
    const xs = objs.map((o) => RD.objectiveScore(o.id, em)).filter((x) => x != null);
    T.ok(xs.length >= 2, 'Fuel Cell\'s objectives this quarter (' + objs.map((o) => o.id).join(', ') + ')');
    const want = Math.round(10 * xs.reduce((a, x) => a + x, 0) / xs.length) / 10 + '%';
    T.eq('the row', (await kt.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name }).innerText()).trim(), want);
    await settled(r);
    T.eq('no errors', clean(r), []);
    await r.close();
  } finally {
    await broker.saveAs('portfolio', (doc) => { (doc.objectives || []).forEach((o) => { if (Object.prototype.hasOwnProperty.call(owners0, o.id)) o.owner = owners0[o.id]; }); return doc; });
  }
});

add('Execution and Sales: a plan revision takes in the delay of a gate that passed late', async () => {
  /* October 20, Corey: "a plan revision should be assumed to already capture the 3d delay or mitigation of it. The
     objective may then have a plan to be back on track pending the due date for the last stage-gate." A drill
     objective in each app: SG1 due 6 days ago passed 3 days ago, SG2 to SG5 chained every 10 days from 10 days out.
     Before, each later gate is pushed 3 days by SG1. Revised (Execution: Revise plan moves SG2 to SG5 out 3 days;
     Sales: Build revised plan from the Stage-gates panel), nothing is pushed, the objective is on schedule, SG1 says
     the plan took its delay in, and the engine alone over the broker's documents agrees. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const iso = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
  const nowQ = (() => { const t = new Date(Date.UTC(2020, 0, 1) + today * 86400000); return t.getUTCFullYear() + 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1); })();
  const LATER = [2, 3, 4, 5];
  for (const [app, div, key, word] of [['execution', 'DIV-EL', 'EXEC-DIV-EL', 'Plan v2'], ['sales', 'DIV-BD', 'BIZ-DIV-BD', 'The revised plan']]) {
    const OBJ = 'OBJ-DRILL-' + div, WS = 'SGSET-DRILL-' + div, gid = (i) => 'SG-DRILL-' + div + '-' + i;
    await broker.saveAs('portfolio', (doc) => { doc.objectives.push({ id: OBJ, divisionId: div, initiativeId: null, quarter: nowQ, statement: 'Revision drill', owner: ['corey@celadyne.com'],
      plannedStart: today - 30, plannedEnd: today + 60, milestoneIds: [], productId: null, modelId: null, order: 99 }); return doc; });
    await broker.saveAs(key, (doc) => {
      doc.stageGateSets = (doc.stageGateSets || []).concat([{ id: WS, objectiveId: OBJ, name: 'Pilot', order: 1, chained: true }]);
      [[-6, -3], [10], [20], [30], [40]].forEach(([pd, ad], i) => doc.stageGates.push({ id: gid(i + 1), objectiveId: OBJ, setId: WS, name: 'Drill gate ' + (i + 1), intention: null, gate_id: null,
        plannedDate: today + pd, actualDate: ad == null ? null : today + ad, status: ad == null ? 'pending' : 'passed', order: i }));
      return doc;
    });
    const r = await page(FILES[app] + '?objective=' + OBJ + '&tab=gates');
    await waitText(r, 'Loaded ');
    const p = r.page;
    await waitText(r, 'Drill gate 5');
    T.eq(app + ': before, SG2 to SG5 are each pushed 3 days by SG1', ((await r.text()).match(/Pushed 3 days by SG-A1/g) || []).length, 4);
    const before = r.log.broker.length;
    if (app === 'execution') {
      await p.locator('[data-k="gates-history"]').getByRole('button', { name: 'Revise plan' }).click();
      const ed = p.locator('aside[aria-label="Editor"]');
      for (const i of LATER) await ed.getByLabel('Planned date, Drill gate ' + i, { exact: true }).fill(iso(today + 10 * (i - 1) + 3));
      await ed.getByLabel('Why this revision').fill('Gate 1 ran 3 days over.');
      await ed.getByRole('button', { name: 'Commit v2' }).click();
      await waitText(r, 'Revised plan committed as v2.');
    } else {
      await p.locator('[data-k="gates-panel"]').getByRole('button', { name: 'Build revised plan' }).click();
      const ed = p.locator('aside[aria-label="Editor"]');
      for (const i of LATER) await ed.getByLabel('New commitment for SG-A' + i, { exact: true }).fill(iso(today + 10 * (i - 1) + 3));
      await ed.getByRole('button', { name: 'Enact plan revision' }).click();
      await waitText(r, 'Plan revision enacted: 4 gates re-committed.');
    }
    await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/' + key && x.status === 200), { timeout: 10000, what: app + ': the PUT of ' + key });
    T.eq(app + ': only its own documents are written', [...new Set(stateWrites(r, before).map((x) => x.path))].filter((x) => x !== '/state/portfolio'), ['/state/' + key]);
    await waitText(r, word + ' takes this into account');
    const txt = await r.text();
    T.eq(app + ': nothing is pushed any more', (txt.match(/Pushed \d+ days? by/g) || []).length, 0);
    T.ok(txt.includes('Finished 3 days late'), app + ': SG1 keeps its 3 days');
    T.ok(txt.includes('Delays before it are part of the plan; only new slips count.'), app + ': the head says the plan took the delays in');
    /* the engine alone over the broker's documents */
    const P = (await broker.get('portfolio')).doc, d = (await broker.get(key)).doc;
    const c = RD.cascade(P, RD.withPortfolio(P, { [div]: d }), today);
    T.eq(app + ': the engine alone: SG2 to SG5 on their new dates, on schedule', [LATER.map((i) => c.gateEffective[gid(i)] - today), c.objectiveScheduleSlip[OBJ]], [[13, 23, 33, 43], 0]);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

add('Execution and Sales: views by direct link, editable and read-only', async () => {
  for (const [app, obj, docId, appWord] of [['execution', 'OBJ-EL-2026Q4-02', 'EXEC-DIV-EL', 'Execution'], ['sales', 'OBJ-BD-2026Q4-01', 'BIZ-DIV-BD', 'Sales']]) {
    /* the Overview view: the top label, the head, the score panel and the review table with its headings; no
       sidebar, tabs or app top bar (round 2, October 21) */
    let r = await page(FILES[app] + '?objective=' + obj + '&view=overview');
    const p = r.page;
    await p.waitForSelector('[data-k="review"]');
    T.eq(app + ': no sidebar, app top bar or tabs', [await p.locator('aside[aria-label="Navigation"]').count(), await p.locator('header.top:not([data-k="view-top"])').count(), await p.locator('[aria-label="Objective sections"]').count()], [0, 0, 0]);
    const crumbText = async (pg) => (await pg.locator('[data-k="view-top"] nav').innerText()).replace(/\s+/g, ' ').trim();
    T.ok(new RegExp('^' + appWord + ' / .+ / Q4 2026 / Overview$').test(await crumbText(p)), app + ': the top label: ' + (await crumbText(p)));
    T.eq(app + ': the head and the score panel', [await p.locator('[data-k="objective-head"]').count(), await p.locator('[data-k="score-panel"]').count()], [1, 1]);
    T.eq(app + ': the app\'s five facts and End objective', [await p.locator('.shl-facts .fact').count(), await p.getByRole('button', { name: 'End objective', exact: true }).count()], [5, 1]);
    T.ok(/^Overview – /.test(await p.title()), app + ': the tab title names the view: ' + (await p.title()));
    await live.waitFor(async () => (await p.locator('[data-k="view-status"]').innerText()).includes('Saved'), { timeout: 10000, what: app + ': the top label\'s save state' });
    T.ok((await p.locator('[data-k="view-status"]').innerText()).replace(/\s+/g, ' ').includes('Open in ' + appWord), app + ': the top label opens the app');
    /* the top label sits above the head, across the page, on one line at this width */
    const tb = await p.locator('[data-k="view-top"]').boundingBox(), hb = await p.locator('[data-k="objective-head"]').boundingBox();
    T.ok(tb && hb && tb.y + tb.height <= hb.y && tb.height < 70, app + ': the top label above the head (' + (tb && Math.round(tb.height)) + ' px tall)');
    T.ok(await p.locator('[data-k^="review-sub:ws:"]').count() >= 1 && await p.locator('[data-k^="review-sub:lane:"]').count() >= 1, app + ': workstream and swimlane headings');
    T.eq(app + ': the remembered division is left alone', await p.evaluate(() => localStorage.getItem('rd_division')), null);
    /* a review row opens a new browser tab at its own view, the item highlighted */
    const krLink = p.locator('[data-k="review"] .review-link').first();
    const [popup] = await Promise.all([p.context().waitForEvent('page'), krLink.click()]);
    await popup.waitForLoadState('domcontentloaded');
    T.ok(/[?&]view=krs&item=/.test(popup.url()), app + ': a review row opens its own view in a new tab (' + popup.url().replace(/^[^?]*/, '') + ')');
    await popup.waitForSelector('[data-k="kr-panel"]');
    await live.waitFor(async () => (await popup.locator('.kr-item.is-focus').count()) === 1, { timeout: 10000, what: app + ': the highlighted key result' });
    T.ok(true, app + ': the item is highlighted there');
    T.eq(app + ': this tab stays the Overview view', await p.locator('[data-k="review"]').count(), 1);
    await popup.close();
    T.eq(app + ': no errors (Overview view)', clean(r), []);
    await r.close();
    /* an editable view saves like the app; its panel is the Stage-gates one, with the schedule note, and no End objective */
    r = await page(FILES[app] + '?objective=' + obj + '&view=gates');
    await r.page.waitForSelector('[data-k="gates-panel"]');
    await live.waitFor(async () => (await r.page.locator('[data-k="view-status"]').innerText()).includes('Saved'), { timeout: 10000, what: app + ': loaded' });
    T.ok(/ \/ Stage-gates$/.test(await crumbText(r.page)), app + ': the top label ends in Stage-gates');
    T.eq(app + ': the Stage-gates panel', await r.page.locator('.shl-facts .fact .sub:first-child').allInnerTexts(), ['Stage-gates', 'Gate health', 'Next gate', 'Schedule', 'RAID log']);   // where Open high risk was (December 5)
    T.eq(app + ': the schedule note, no End objective', [await r.page.locator('[data-k="plan-active"], [data-k="alarm"]').count(), await r.page.getByRole('button', { name: 'End objective', exact: true }).count()], [1, 0]);
    await r.page.locator('button.chip[aria-label^="Chained:"]').first().click();
    await live.waitFor(async () => puts(r).some((x) => x.path === '/state/' + docId && x.status === 200), { timeout: 10000, what: app + ': the view\'s save' });
    T.eq(app + ': the editable view saved its document only', puts(r).map((x) => x.path + ' ' + x.status), ['/state/' + docId + ' 200']);
    T.ok(((await broker.get(docId)).doc.stageGateSets || []).some((x) => x.objectiveId === obj && x.chained === false), app + ': the change is on the broker');
    T.eq(app + ': no errors (editable view)', clean(r), []);
    await r.close();
    /* a read-only view: a walk of real clicks writes nothing; new tabs it opens are closed as they come */
    r = await page(FILES[app] + '?objective=' + obj + '&view=kanban&readonly');
    await r.page.waitForSelector('[data-k="kb"]');
    r.page.context().on('page', (pg) => { pg.close().catch(() => {}); });
    T.ok((await r.page.locator('[data-k="view-status"]').innerText()).includes('Read-only'), app + ': the top label says Read-only');
    T.eq(app + ': the Kanban panel, no schedule note', [await r.page.locator('.shl-facts .fact .sub:first-child').allInnerTexts(), await r.page.locator('[data-k="plan-active"], [data-k="alarm"]').count()], [['Tiles', 'Stages overdue', 'Next stage due', 'Swimlane deadline'], 0]);
    T.eq(app + ': no editing controls or drag hints', [await r.page.getByRole('button', { name: 'Add tile', exact: true }).count(), await r.page.getByText('Drag a tile between columns').count()], [0, 0]);
    const acted = await walk(r.page, Math.round(STEPS / 2), 71 + app.length);
    await settled(r);
    T.ok(acted > STEPS * 0.1, app + ': the walk acted ' + acted + ' times');
    T.eq(app + ': the read-only view wrote nothing', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq(app + ': no errors (read-only view)', clean(r), []);
    await r.close();
  }
  /* a view link whose objective isn't there: a message, nothing else */
  let r = await page(FILES.execution + '?objective=OBJ-NOPE-1&view=krs');
  await waitText(r, 'There is no objective OBJ-NOPE-1 in Execution, so this view has nothing to show.');
  T.eq('unknown objective: no other objective shown', [await r.page.locator('[data-k="kr-panel"]').count(), await r.page.locator('aside[aria-label="Navigation"]').count()], [0, 0]);
  T.eq('unknown objective: no errors', clean(r), []);
  await r.close();
  /* the whole app: "Link to this view" copies the whole address and opens it in a new tab; ?tab= opens a tab */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-02&tab=kanban');
  await waitText(r, 'Loaded Electrolyzer.');
  T.eq('?tab= opens the app on that tab', await r.page.locator('[data-k="kb"]').count(), 1);
  await r.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await r.page.getByRole('button', { name: 'Link to this view' }).click();
  await r.page.getByRole('group', { name: 'What the link allows' }).getByRole('button', { name: 'Read-only' }).click();
  await r.page.getByRole('button', { name: 'Copy link', exact: true }).click();
  await waitText(r, 'Link copied.');
  const copied = await r.page.evaluate(() => navigator.clipboard.readText());
  T.ok(/^http:\/\/[^/]+\/execution_app\.html\?objective=OBJ-EL-2026Q4-02&view=kanban&readonly$/.test(copied), 'Copy link copies the whole address: ' + copied.replace(/^[^?]*/, ''));
  const [tab2] = await Promise.all([r.page.context().waitForEvent('page'), r.page.getByRole('button', { name: 'Open in a new tab' }).click()]);
  await tab2.waitForSelector('[data-k="kb"]');
  T.eq('the new tab is the read-only Kanban view', [await tab2.locator('aside[aria-label="Navigation"]').count(), (await tab2.locator('[data-k="view-status"]').innerText()).includes('Read-only')], [0, true]);
  await tab2.close();
  T.eq('the whole app wrote nothing', stateWrites(r).length, 0);
  T.eq('no errors (link to this view)', clean(r), []);
  await r.close();
});

add('Execution and Sales open on the current quarter', async () => {
  const d = new Date();
  const NOWQ = d.getFullYear() + 'Q' + (Math.floor(d.getMonth() / 3) + 1);
  const P = (await broker.get('portfolio')).doc;
  for (const app of ['execution', 'sales']) {
    const r = await page(FILES[app]);
    await waitText(r, 'Loaded ');
    /* Execution: the division it remembers; Sales: All divisions (decided October 16), every business division */
    const div = await r.page.evaluate(() => localStorage.getItem('rd_division'));
    if (app === 'sales') T.eq('sales: remembers no division', div, null);
    const biz = P.divisions.filter((d) => d.kind === 'biz').map((d) => d.id);
    const mine = P.objectives.filter((o) => (app === 'sales' ? biz.indexOf(o.divisionId) >= 0 : o.divisionId === div));
    const want = mine.some((o) => o.quarter === NOWQ) ? NOWQ : '';
    T.eq(app + ': the quarter picker opens on ' + (want || 'all quarters'), await r.page.getByLabel('Quarter').inputValue(), want);
    const side = async () => (await r.page.locator('[aria-label="Objectives"]').first().innerText()).replace(/\s+/g, ' ');
    if (want) {
      const s1 = await side();
      T.ok(mine.filter((o) => o.quarter === NOWQ).every((o) => s1.includes(o.statement)), app + ': this quarter\'s objectives are listed');
      T.ok(mine.filter((o) => o.quarter !== NOWQ).every((o) => !s1.includes(o.statement)), app + ': other quarters\' are not');
    }
    await r.page.getByLabel('Quarter').selectOption('');
    await r.page.waitForTimeout(300);
    const s2 = await side();
    T.ok(mine.every((o) => s2.includes(o.statement)), app + ': All quarters lists every objective again');
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
});

/* ---------------------------------------------------------------------------------------------- Sales */
add('Sales opens on All divisions: every business division\'s objectives, by division', async () => {
  const P = (await broker.get('portfolio')).doc;
  const r = await page(FILES.sales);
  const p = r.page;
  await waitText(r, 'Loaded all business divisions.');
  T.eq('remembers no division', await p.evaluate(() => localStorage.getItem('rd_division')), null);
  const pick = p.locator('button.shl-pick');
  T.ok((await pick.innerText()).includes('All divisions'), 'the picker says All divisions');
  await p.getByLabel('Quarter').selectOption('');
  await p.waitForTimeout(300);
  const side = async () => (await p.locator('[aria-label="Objectives"]').first().innerText()).replace(/\s+/g, ' ');
  const s1 = await side();
  const biz = P.divisions.filter((d) => d.kind === 'biz');
  T.ok(biz.length > 1 && biz.every((d) => s1.includes(d.name)), 'every business division heads the list: ' + s1);
  T.ok(P.objectives.filter((o) => biz.some((d) => d.id === o.divisionId)).every((o) => s1.includes(o.statement)), 'every business objective is listed');
  await pick.click();
  await p.getByRole('menuitemradio', { name: /Partnerships/ }).click();
  await waitText(r, 'Switched to Partnerships.');
  T.ok((await pick.innerText()).includes('Partnerships'), 'one division on the picker');
  await pick.click();
  await p.getByRole('menuitemradio', { name: 'All divisions' }).click();
  await waitText(r, 'Switched to all divisions.');
  T.eq('still no remembered division', await p.evaluate(() => localStorage.getItem('rd_division')), null);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Sales: recover stranded data, this division first', async () => {
  const r = await page(FILES.sales + '?division=DIV-BD');
  await waitText(r, 'Loaded Business Development.');
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await r.page.getByRole('button', { name: 'Recover stranded execution data' }).click();
  await waitText(r, 'stranded in Partnerships');
  const n0 = r.log.broker.length;
  await r.page.getByRole('button', { name: 'Move it all here' }).click();
  await waitText(r, 'Recovered from Partnerships.');
  const calls = r.log.broker.slice(n0).filter((x) => x.method === 'PUT' || (x.method === 'GET' && x.path === '/state/BIZ-DIV-PT')).map((x) => x.method + ' ' + x.path + ' ' + x.status);
  T.eq('fresh read, this division, then the source', calls, ['GET /state/BIZ-DIV-PT 200', 'PUT /state/BIZ-DIV-BD 200', 'PUT /state/BIZ-DIV-PT 200']);
  const bd = (await broker.get('BIZ-DIV-BD')).doc, pt = (await broker.get('BIZ-DIV-PT')).doc;
  T.ok(bd.keyResults.some((k) => k.objectiveId === 'OBJ-BD-2027Q1-01'), 'moved into BIZ-DIV-BD');
  T.ok(!pt.keyResults.some((k) => k.objectiveId === 'OBJ-BD-2027Q1-01'), 'gone from BIZ-DIV-PT');
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Sales: a refused write here never touches the source', async () => {
  const r = await page(FILES.sales + '?division=DIV-BD');
  await waitText(r, 'Loaded Business Development.');
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await r.page.getByRole('button', { name: 'Recover stranded execution data' }).click();
  await waitText(r, 'stranded in Partnerships');
  await broker.fail('BIZ-DIV-BD', { mode: 503, ops: 'write' });
  const n1 = r.log.broker.length;
  await r.page.getByRole('button', { name: 'Move it all here' }).click();
  await waitText(r, 'reopen to retry');
  T.eq('one refused write here, none to the source', puts(r, n1).map((x) => x.path + ' ' + x.status), ['/state/BIZ-DIV-BD 502']);
  T.ok((await broker.get('BIZ-DIV-PT')).doc.keyResults.some((k) => k.objectiveId === 'OBJ-BD-2027Q1-01'), 'the source still holds the data');
  await broker.recover();
  await r.close();
});

add('Sales: the kanban drag saves BIZ-DIV-BD only', async () => {
  const r = await page(FILES.sales + '?division=DIV-BD&objective=OBJ-BD-2026Q4-01');
  await waitText(r, 'Loaded Business Development.');
  const p = r.page;
  await p.getByRole('button', { name: 'Kanban', exact: true }).click();
  await p.waitForSelector('[data-k="kb"]');
  /* both ends whole on screen first, once nothing above them is still coming in: scrolling in the middle of a drag drops it */
  await p.waitForLoadState('networkidle');
  await p.locator('[data-k="kb-cell:lane-ut:col-di"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  await p.locator('[data-k="kb-tile:tile-snake"]').dragTo(p.locator('[data-k="kb-cell:lane-ut:col-di"]'));
  await live.waitFor(async () => puts(r).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'PUT BIZ-DIV-BD' });
  const b = (await broker.get('BIZ-DIV-BD')).doc.boards.find((x) => x.id === 'BRD-BD-PIPE');
  const t = b && b.tiles.find((x) => x.id === 'tile-snake');
  T.eq('the tile moved on the broker', t && [t.lane, t.col], ['lane-ut', 'col-di']);
  T.eq('only BIZ-DIV-BD written', [...new Set(puts(r).map((x) => x.path))], ['/state/BIZ-DIV-BD']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

/* ---------------------------------------------------------------------------------------------- Product spec */
/* Chains of linked KPIs (December 4): Electrolyzer's short-stack objective. KR1 links a KPI to the Tera 25-30-R5's Stack
   power, which links to the Tera stack's Rated stack power; SG-A1's target then links to KR1's KPI. A reading posted on
   the gate goes up through all of them: Execution's key result, then Product spec's model and product, and the engine
   alone over the broker's documents agrees. The model's Stack power has no reading of its own here (one would outrank
   what comes up from below, as the Link sheet says). Execution writes only its own document; Product spec, nothing. */
add('KPI chains: a stage-gate reading reaches the key result, the model and the product', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const MODEL = 'KPI-EL-1-1-1-1', PROD = 'KPI-PRD-EL-1-1';
  await broker.saveAs('SPEC-DIV-EL', (d) => { d.kpiUpdates = (d.kpiUpdates || []).filter((u) => u.kpiId !== MODEL); });
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded ');
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  const before = r.log.broker.length;
  /* KR1: the model's KPI is offered though it links to the product, and says so */
  await p.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  const kt = p.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"]');
  await kt.getByRole('button', { name: 'Link a metric' }).click();
  const toModel = ed.locator('label.kpi-opt').filter({ hasText: /, links to product Tera stack$/ });
  T.eq('KR1’s Link sheet: the model’s KPI, and where it leads', await toModel.count() === 1 ? (await toModel.innerText()).replace(/\s+/g, ' ').trim() : await toModel.count(), 'Rated stack power (kW) ≥ 25 kW, links to product Tera stack');
  await toModel.locator('input').check();
  await ed.getByRole('button', { name: 'Link', exact: true }).click();
  await waitText(r, 'Linked to model Tera 25-30-R5 spec (contribute).');
  await live.waitFor(async () => (((await broker.get('EXEC-DIV-EL')).doc.kpis) || []).some((k) => k.linkParent === MODEL && k.hostId === 'KR-EL-2026Q4-01-1'), { timeout: 10000, what: 'KR1’s new KPI on the broker' });
  const krk = (await broker.get('EXEC-DIV-EL')).doc.kpis.find((k) => k.linkParent === MODEL && k.hostId === 'KR-EL-2026Q4-01-1');
  /* SG-A1: KR1's new KPI is offered with the whole path; link the gate's target to it */
  await p.getByRole('button', { name: 'Stage-gates', exact: true }).click();
  await p.locator('[data-k="gate-SG-EL-2026Q4-01-1"]').getByRole('button', { name: /^Targets/ }).click();
  const gt = p.locator('[data-k="kpi-t:gate:SG-EL-2026Q4-01-1"]');
  await gt.getByRole('button', { name: 'Link a metric' }).click();
  const toKr = ed.locator('label.kpi-opt').filter({ hasText: /links to model Tera 25-30-R5 spec, then product Tera stack$/ });
  T.eq('SG-A1’s Link sheet: KR1’s KPI, and the whole path', await toKr.count() === 1 ? (await toKr.innerText()).replace(/\s+/g, ' ').trim() : await toKr.count(), 'Rated stack power (kW) ≥ 25 kW, links to model Tera 25-30-R5 spec, then product Tera stack');
  await toKr.locator('input').check();
  T.eq('nothing above has a reading of its own: no note', await ed.locator('[data-k="kpi-lk-own"]').count(), 0);
  await ed.getByRole('button', { name: 'Link', exact: true }).click();
  await waitText(r, 'Linked to key result “Demonstrate cell-to-cell uniformity across the 10-cell build” (contribute).');
  const grow = gt.locator('tr.kpi-row').filter({ hasText: 'Linked → KR1 → Tera 25-30-R5 → Tera stack' });
  T.eq('the gate’s target shows the whole path', await grow.count(), 1);
  /* a reading on the gate */
  await grow.getByRole('button', { name: 'Post a reading for Rated stack power' }).click();
  const input = gt.getByLabel('New value for Rated stack power');
  await input.fill('26.5');
  await input.press('Enter');
  await waitText(r, 'Reading posted.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).some((u) => u.value === 26.5), { timeout: 10000, what: 'the gate’s reading on the broker' });
  const doc = (await broker.get('EXEC-DIV-EL')).doc;
  const gk = doc.kpis.find((k) => k.linkParent === krk.id && k.hostId === 'SG-EL-2026Q4-01-1');
  T.eq('stored: gate → KR1 → model → product', [gk && gk.hostType, gk && gk.linkType, krk.linkType, (doc.kpiUpdates || []).filter((u) => gk && u.kpiId === gk.id).map((u) => u.value)], ['stageGate', 'contribute', 'contribute', [26.5]]);
  T.eq('Execution writes only its own document', [...new Set(stateWrites(r, before).map((x) => x.path))], ['/state/EXEC-DIV-EL']);
  /* KR1's KPI takes it, on the Key results tab */
  await p.getByRole('button', { name: 'Key results', exact: true }).click();
  const krow = p.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"] tr[data-k="kpi:' + krk.id + '"]');
  T.eq('KR1’s KPI reads the gate’s 26.5', (await krow.locator('.kpi-cur').innerText()).trim().split('\n')[0], '26.5 kW');
  T.eq('… and names it', (await krow.locator('.kpi-badges').innerText()).replace(/\s+/g, ' ').trim(), 'Linked → Tera 25-30-R5 → Tera stack Linked from SG-A1');
  T.eq('Execution: no errors', clean(r), []);
  await settled(r);
  await r.close();
  /* Product spec: the model's Stack power and the product's Rated stack power both read it */
  const sp = await page(FILES.spec + '?division=DIV-EL');
  await waitText(sp, 'Loaded ');
  const cur = async (id) => (await sp.page.locator('tr[data-k="' + id + '"] td:nth-child(3)').first().innerText()).trim().split('\n')[0];
  T.eq('Product spec: the model’s KPI, two links up from the gate', await cur(MODEL), '26.5 kW');
  T.eq('Product spec: the product’s KPI, three links up', await cur(PROD), '26.5 kW');
  /* the engine alone over the broker's documents agrees */
  const P = (await broker.get('portfolio')).doc, docs = {};
  for (const d of P.divisions || []) {
    const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null);
    if (g && g.doc) docs[d.id] = g.doc;
    if (RD.divisionKind(d) !== 'biz') { const s2 = await broker.get('SPEC-' + d.id).catch(() => null); if (s2 && s2.doc) docs['SPEC-' + d.id] = s2.doc; }
  }
  const em = RD.withPortfolio(P, docs);
  const all = [].concat(...Object.keys(em).map((k) => (em[k] && em[k].kpis) || []));
  T.eq('the engine: the product reads the gate’s reading', [RD.effValue(all.find((k) => k.id === PROD), all, em), RD.effValueSource(all.find((k) => k.id === PROD), all, em).src], [26.5, gk && gk.id]);
  T.eq('Product spec writes nothing', stateWrites(sp).length, 0);
  T.eq('Product spec: no errors', clean(sp), []);
  await sp.close();
});

/* December 8 (mods/ssrc, "Product spec & Execution: product KPIs read objective KPIs"): a product KPI made in Product
   spec reads the KPI an objective already has. Offered by name and unit (B), read (its sources go with the portfolio);
   Execution shows "Read by Tera stack" and its readings reach the product; Add from objectives (C); a model's
   specification reads a gate's target (D-6, the SPEC document). Product spec never writes Execution's documents. */
add('Product KPIs read objective KPIs: suggested, read, shown in Execution, added from objectives', async () => {
  const RD = require(path.join(REPO, 'rdcore.js'));
  const CV = 'KPI-EL-2026Q4-01-1-1', HFR = 'KPI-EL-2026Q4-01-1-2', DEC = 'KPI-EL-2026Q4-01-5-1', SE = 'KPI-EL-1-1-2-1';
  const engine = async () => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) {
      if (RD.divisionKind(d) === 'biz') continue;
      const g = await broker.get('EXEC-' + d.id).catch(() => null); if (g && g.doc) docs['EXEC-' + d.id] = g.doc;
      const s2 = await broker.get('SPEC-' + d.id).catch(() => null); if (s2 && s2.doc) docs['SPEC-' + d.id] = s2.doc;
    }
    const em = RD.withPortfolio(P, docs);
    return { P, em, all: [].concat(...Object.keys(em).map((k) => (em[k] && em[k].kpis) || [])) };
  };
  const sp = await page(FILES.spec + '?division=DIV-EL');
  await waitText(sp, 'Loaded ');
  const p = sp.page, ed = p.locator('aside[aria-label="Editor"]'), pk = p.locator('[data-k="product-kpis"]');
  /* a new product KPI with the key result's name and unit */
  await pk.getByRole('button', { name: 'Add product KPI' }).click();
  await ed.getByLabel('Name').fill('Cell voltage at 2 A/cm²');
  await ed.getByRole('button', { name: 'At most', exact: true }).click();
  await ed.getByRole('textbox', { name: 'Target', exact: true }).fill('1.85');
  await ed.getByLabel('Unit').fill('V');
  await ed.getByRole('button', { name: 'Save product KPI' }).click();
  await waitText(sp, 'Product KPI saved.');
  /* B: offered KR1's Cell voltage; Read it */
  const box = p.locator('[data-k="ssub-sugg"]');
  T.eq('B: offered by name and unit', (await box.innerText()).replace(/\s+/g, ' ').trim(),
    'An objective KPI has the same name and unit as one of these Cell voltage at 2 A/cm² Cell voltage at 2 A/cm² on KR1 of “Qualify the 10-cell short stack for durability testing”, 1.825 V, Oct 13 Read it');
  await box.getByRole('button', { name: 'Read KR1 for Cell voltage at 2 A/cm²' }).click();
  await waitText(sp, '“Cell voltage at 2 A/cm²” reads KR1’s Cell voltage at 2 A/cm².');
  await live.waitFor(async () => ((await broker.get('portfolio')).doc.kpis || []).some((k) => k.hostType === 'product' && k.name === 'Cell voltage at 2 A/cm²' && (k.sources || [])[0] === CV), { timeout: 10000, what: 'the product KPI’s sources on the broker' });
  const mine = (await broker.get('portfolio')).doc.kpis.find((k) => k.hostType === 'product' && k.name === 'Cell voltage at 2 A/cm²');
  const row = pk.locator('tr[data-k="' + mine.id + '"]');
  let E = await engine();
  const v0 = RD.effValue(E.all.find((k) => k.id === mine.id), E.all, E.em), sm0 = RD.kpiScoreParts(E.all.find((k) => k.id === mine.id), E.all, E.em);
  T.eq('the engine over the broker’s documents: the key result’s own value and sample (D-4)', [Math.round(v0 * 1000) / 1000, sm0.n, sm0.expected, Math.round(sm0.score)], [1.825, 4, 10, 40]);
  T.eq('its row: what it reads, its value, where from, the sample', (await row.innerText()).replace(/\s+/g, ' ').trim().split(' Post')[0].replace(/ Value$/, ''),
    'Cell voltage at 2 A/cm² Reads KR1 of “Qualify the 10-cell short…” ≤ 1.85 V 1.825 V From KR1, Oct 13, 4 of 10 readings 40');
  T.eq('Product spec wrote only the portfolio', [...new Set(stateWrites(sp).map((x) => x.path))], ['/state/portfolio']);
  await settled(sp);
  await sp.close();
  /* Execution: Read by Tera stack; a new reading there reaches the product */
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded ');
  const xp = r.page, before = r.log.broker.length;
  await xp.locator('[data-k="KR-EL-2026Q4-01-1"] button.kr-main').click();
  const krow = xp.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-1"] tr[data-k="kpi:' + CV + '"]');
  T.eq('Execution: the key result’s KPI says Product spec reads it', (await krow.locator('.kpi-badges').innerText()).replace(/\s+/g, ' ').trim(), 'Read by Tera stack');
  await krow.getByRole('button', { name: /^(Add readings|Readings) for Cell voltage at 2 A\/cm²$/ }).first().click();
  const vin = xp.getByLabel('New reading for Cell voltage at 2 A/cm²').first();
  await vin.fill('1.80');
  await vin.press('Enter');
  await waitText(r, 'Reading added.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).some((u) => u.kpiId === CV && u.value === 1.8), { timeout: 10000, what: 'the reading on the broker' });
  T.eq('Execution writes only its own document', [...new Set(stateWrites(r, before).map((x) => x.path))], ['/state/EXEC-DIV-EL']);
  T.eq('Execution: no errors', clean(r), []);
  await settled(r);
  await r.close();
  E = await engine();
  const v1 = RD.effValue(E.all.find((k) => k.id === mine.id), E.all, E.em);
  T.eq('the engine: the product reads the new average of 5', Math.round(v1 * 1000) / 1000, 1.82);
  const sp2 = await page(FILES.spec + '?division=DIV-EL');
  await waitText(sp2, 'Loaded ');
  const p2 = sp2.page, ed2 = p2.locator('aside[aria-label="Editor"]'), pk2 = p2.locator('[data-k="product-kpis"]');
  T.eq('Product spec shows it', (await pk2.locator('tr[data-k="' + mine.id + '"] td:nth-child(3)').innerText()).replace(/\s+/g, ' ').trim().split(' From')[0], '1.82 V');
  /* C: Add from objectives — High-frequency resistance, with the product's own target */
  await pk2.getByRole('button', { name: 'Add from objectives…' }).click();
  T.ok(/^\d+ of \d+ objectives, \d+ KPIs$/.test((await ed2.locator('.ssrc-sum .strong').innerText()).trim()), 'C opens with its filters and says what they leave');
  await ed2.getByLabel('Find a KPI, key result, gate or objective').fill('cell voltage');
  const cvRow = ed2.locator('[data-k="a-' + CV + '"]');
  T.eq('C: the key result’s KPI the product reads already is not offered again', [await cvRow.locator('input[type=checkbox]').isDisabled(), (await cvRow.locator('.tag').innerText()).trim()], [true, 'Already read by “' + mine.name + '”']);
  await ed2.getByLabel('Find a KPI, key result, gate or objective').fill('high-frequency');
  await ed2.locator('[data-k="a-' + HFR + '"] .ssrc-lab').getByText('High-frequency resistance', { exact: true }).click();
  T.ok(await ed2.locator('[data-k="a-' + HFR + '"] input[type=checkbox]').isChecked(), 'C: clicking a row’s name ticks it');
  await ed2.getByLabel('Product target for High-frequency resistance').fill('58');
  await ed2.getByRole('button', { name: 'Add 1 product KPI' }).click();
  await waitText(sp2, '1 product KPI added, each reading its objective KPI.');
  await live.waitFor(async () => ((await broker.get('portfolio')).doc.kpis || []).some((k) => k.hostType === 'product' && (k.sources || [])[0] === HFR), { timeout: 10000, what: 'the added product KPI on the broker' });
  const hk = (await broker.get('portfolio')).doc.kpis.find((k) => k.hostType === 'product' && (k.sources || [])[0] === HFR);
  T.eq('C: a product KPI reading the key result, with its own target', [hk.hostId, hk.name, hk.direction, hk.target, hk.unit], ['PRD-EL-1', 'High-frequency resistance', 'down', 58, 'mΩ·cm²']);
  /* D-6: the model's Specific energy reads the 500 h gate's decay (in another unit: warned) */
  await p2.locator('button[aria-label="More actions for Specific energy"]').first().click();
  await p2.getByRole('menuitem', { name: 'Read from objective KPIs…' }).click();
  T.ok(await ed2.getByRole('button', { name: 'Read from none' }).isDisabled(), 'A: it reads nothing and nothing is ticked, so the button is off');
  await ed2.getByLabel('Find a KPI, key result, gate or objective').fill('voltage decay');
  await ed2.locator('[data-k="r-' + DEC + '"] input[type=checkbox]').check();
  T.eq('a different unit is warned on the ticked row (D-5)', (await ed2.locator('[data-k="r-' + DEC + '"] .ssrc-warn').innerText()).trim(), 'In µV/h, not kWh/kg');
  await ed2.getByRole('button', { name: 'Read from 1 objective KPI' }).click();
  await waitText(sp2, '“Specific energy” reads 1 objective KPI.');
  await live.waitFor(async () => (((await broker.get('SPEC-DIV-EL')).doc.kpis || []).find((k) => k.id === SE) || {}).sources, { timeout: 10000, what: 'the specification’s sources on the broker' });
  T.eq('D-6: written in the SPEC document', (await broker.get('SPEC-DIV-EL')).doc.kpis.find((k) => k.id === SE).sources, [DEC]);
  T.ok(stateWrites(sp2).every((x) => WRITES.spec(x.path)) && !stateWrites(sp2).some((x) => /^\/state\/(EXEC|BIZ)-/.test(x.path)), 'Product spec wrote only the portfolio and SPEC documents');
  T.eq('Product spec: no errors', clean(sp2), []);
  await settled(sp2);
  await sp2.close();
});

add('Product spec: an edit, a 412, a merged portfolio save, a poll', async () => {
  const r = await page(FILES.spec + '?division=DIV-EL', { hubSession: LEAD });
  const p = r.page;
  const editor = p.locator('[aria-label="Editor"]');
  await waitText(r, 'Loaded SPEC-DIV-EL.');
  const v0 = (await broker.readDoc('SPEC-DIV-EL')).version;
  await p.getByRole('button', { name: 'Edit spec details' }).click();
  await editor.getByLabel('Target application').fill('Grid PEM electrolysis, 30 bar');
  await editor.getByRole('button', { name: 'Save spec details' }).click();
  await live.waitFor(async () => (await broker.readDoc('SPEC-DIV-EL')).version > v0, { timeout: 15000 });
  T.eq('stored', (await broker.readDoc('SPEC-DIV-EL')).doc.modelSpec['MDL-EL-1-1'].application, 'Grid PEM electrolysis, 30 bar');
  await broker.saveAs('SPEC-DIV-EL', (d) => { d.keyResults.find((k) => k.id === 'KR-EL-1-1-2').statement = 'Specific energy, edited by a teammate'; });
  await p.getByRole('button', { name: 'Edit spec details' }).click();
  await editor.getByLabel('Notes').fill('This change meets a newer save');
  await editor.getByRole('button', { name: 'Save spec details' }).click();
  await live.waitFor(async () => JSON.stringify((await broker.readDoc('SPEC-DIV-EL')).doc).includes('This change meets a newer save'), { timeout: 15000, what: 'the merged save' });
  T.eq('both changes stored (safe saving, December 21)', (await broker.readDoc('SPEC-DIV-EL')).doc.keyResults.find((k) => k.id === 'KR-EL-1-1-2').statement, 'Specific energy, edited by a teammate');
  await broker.saveAs('portfolio', (P) => { P.initiatives.find((i) => i.id === 'INIT-EL-02').desc = 'Take 20% out of the stack bill of materials.'; });
  await p.getByRole('button', { name: 'Add product KPI' }).click();
  await editor.getByLabel('Name').fill('Stack cost');
  await editor.getByRole('button', { name: 'At most', exact: true }).click();
  await editor.getByRole('textbox', { name: 'Target', exact: true }).fill('1800');
  await editor.getByLabel('Unit').fill('$/kW');
  await editor.getByRole('button', { name: 'Save product KPI' }).click();
  await live.waitFor(async () => (await broker.readDoc('portfolio')).doc.kpis.some((k) => k.name === 'Stack cost'), { timeout: 15000, what: 'the merged portfolio' });
  T.eq('nothing lost, so nothing to say', await p.locator('.nt').count(), 0);
  const P = (await broker.readDoc('portfolio')).doc;
  T.eq('both changes in the stored portfolio', [P.initiatives.find((i) => i.id === 'INIT-EL-02').desc, P.kpis.some((k) => k.name === 'Stack cost')], ['Take 20% out of the stack bill of materials.', true]);
  await broker.saveAs('SPEC-DIV-FC', (d) => { d.modelSpec['MDL-FC-1-1'].notes = 'Hold for the RH sweep.'; });
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await waitText(r, 'Updated from another editor.');
  T.ok(stateWrites(r).every((x) => WRITES.spec(x.path)), 'wrote only SPEC documents and the portfolio');
  T.eq('no errors', clean(r, /status of 412/), []);
  await r.close();
});

/* ---------------------------------------------------------------------------------------------- walks */
/* ---------------------------------------------------------------------------------------------- Orders */
/* November 9 (Patch 1 of "Sales & Execution: linking orders"): one order from PO to approval across three pages,
   each saving the shared Orders document through the real broker, and two editors saving at once */
const SAM = { email: 'sam@celadyne.com', orgRole: 'lead' };
const ordersOn = async () => Object.values(((await broker.get('orders')).doc || {}).orders || {});
async function addOrder(r, customer) {
  const p = r.page;
  await p.getByRole('button', { name: 'Add order' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Customer', { exact: true }).fill(customer);
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 quantity').fill('2');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel(/^Desired ship date/).fill('2026-12-18');
  await ed.getByRole('button', { name: 'Add requirement' }).click();
  await ed.getByRole('menuitem', { name: /^KPI/ }).click();
  const rq = ed.locator('[aria-label="Requirement 1: KPI"]');
  await rq.getByLabel('Name').fill('Stack power at rated current');
  await ed.locator('[aria-label="Requirement 1: Stack power at rated current"]').getByLabel('Target', { exact: true }).fill('25');
  await ed.locator('[aria-label="Requirement 1: Stack power at rated current"]').getByLabel('Unit').fill('kW');
  T.ok(/^Product spec: the measured requirement is within the Tera 25-30-R5’s spec\.$/.test(await ed.locator('[data-k="ord-specnote"]').innerText()), 'the Product spec check, as Sam types');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
}
add('Orders: Sales adds one, Execution answers it, the CTO approves it in My Projects, Sales confirms', async () => {
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  T.ok(await has(r, 'Waiting on technical'), 'Sales: the Orders tab lists the sample orders');
  await addOrder(r, 'Bluefin Hydrogen');
  await waitText(r, 'PO-1044 added.');
  await live.waitFor(async () => (await ordersOn()).some((o) => o.no === 1044 && o.customer === 'Bluefin Hydrogen'), { timeout: 10000, what: 'PO-1044 on the broker' });
  T.eq('Sales: one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders', { hubSession: LEAD });
  await waitText(r, 'PO-1044 · Bluefin Hydrogen');
  await r.page.getByRole('button', { name: 'Open PO-1044, Bluefin Hydrogen' }).click();
  const ed = r.page.locator('aside[aria-label="Editor"]');
  await ed.locator('[data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  await ed.getByRole('button', { name: 'Agree with deviations' }).click();
  await ed.getByLabel('Deviations').fill('Outlet 28 bar, not 30, as rated.');
  await ed.getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Agreement recorded. Waiting for Corey Staller to approve.');
  await live.waitFor(async () => { const o = (await ordersOn()).find((x) => x.no === 1044); return !!(o && o.agreement && o.agreement.approval && o.agreement.approval.state === 'waiting'); }, { timeout: 10000, what: 'the answer on the broker' });
  /* the answer also makes the order's three gates in the delivering objective's document (Patch 2, November 9) */
  T.eq('Execution: wrote the Orders document and the objective\'s own', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))].sort(), ['/state/EXEC-DIV-EL 200', '/state/orders 200']);
  T.eq('Execution: the gates are bound to PO-1044', ((await broker.get('EXEC-DIV-EL')).doc.stageGates || []).filter((g) => g.orderId && (g.name === 'Technical agreement' || g.name === 'Shipped')).length, 2);
  T.eq('Execution: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.mine);
  await waitText(r, 'Approve technical agreement: PO-1044, Bluefin Hydrogen');
  T.ok(await has(r, 'Not an owner of either objective'), 'My Projects: why the CTO is asked');
  await r.page.getByRole('button', { name: 'Review: Approve technical agreement: PO-1044, Bluefin Hydrogen' }).click();
  await r.page.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Approve agreement' }).click();
  await waitText(r, 'Approved. Technical agreement passes.');
  await live.waitFor(async () => { const o = (await ordersOn()).find((x) => x.no === 1044); return !!(o && o.agreement.approval.state === 'approved' && o.agreement.approval.by === 'corey@celadyne.com'); }, { timeout: 10000, what: 'the approval on the broker' });
  T.eq('My Projects: wrote the Orders document, and passed the bound agreement gate', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))].sort(), ['/state/EXEC-DIV-EL 200', '/state/orders 200']);
  T.ok(((await broker.get('EXEC-DIV-EL')).doc.stageGates || []).some((g) => g.orderId && g.name === 'Technical agreement' && g.actualDate != null), 'My Projects: the agreement gate passed on the broker');
  T.eq('My Projects: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'Confirm with Bluefin Hydrogen');
  await r.page.getByRole('button', { name: 'Open PO-1044, Bluefin Hydrogen' }).click();
  await r.page.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Customer accepted' }).click();
  await live.waitFor(async () => (await ordersOn()).find((x) => x.no === 1044).agreement.customer === 'accepted', { timeout: 10000, what: 'the customer\'s acceptance on the broker' });
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
});
add('Orders: agreeing makes a tile and gates; the tile dropped in its last stage records the shipment', async () => {
  let r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=kanban');
  await waitText(r, 'Loaded Electrolyzer.');
  let p = r.page;
  await p.getByRole('button', { name: 'Add board' }).first().click();
  await waitText(r, 'Board added.');
  await p.getByRole('button', { name: 'Orders', exact: true }).click();
  await p.getByRole('button', { name: 'Open PO-1043, Ridgeline Power' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.locator('[data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  T.eq('the answer: tracked as before rules, a tile and three gates', [await ed.locator('[data-k="ord-trkrule"]').innerText(), await ed.locator('[data-k="ord-trk-tile"]').innerText(), await ed.locator('[data-k="ord-trk-gates"] .ord-tg').count()],
    ['No rule yet for Built to order: its own workstream and a tile on Board 1, made when technical agrees.', 'A tile in Board 1 › Standard, in Prospect.', 3]);
  await ed.getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Made a tile and 3 gates with 6 targets in Execution.');
  await live.waitFor(async () => { const d = (await broker.get('EXEC-DIV-EL')).doc; return (d.stageGates || []).filter((g) => g.orderId).length === 3 && (d.boards || []).some((b) => (b.tiles || []).some((t) => t.orderId)); }, { timeout: 10000, what: 'the tile and gates on the broker' });
  const o43 = (await ordersOn()).find((o) => o.no === 1043);
  let d = (await broker.get('EXEC-DIV-EL')).doc;
  const brd = d.boards.find((b) => (b.tiles || []).some((t) => t.orderId === o43.id));
  const tile = brd.tiles.find((t) => t.orderId === o43.id);
  T.eq('on the broker: bound to the order, the targets on Built and tested', [tile.col, d.stageGates.filter((g) => g.orderId === o43.id).map((g) => g.name), d.kpis.filter((k) => k.orderId === o43.id).length], [brd.columns[0].id, ['Technical agreement', 'Built and tested', 'Shipped'], 6]);
  await p.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Close', exact: true }).first().click();
  await p.getByRole('button', { name: 'Kanban', exact: true }).click();
  await p.waitForSelector('[data-k="kb"]');
  const last = brd.columns[brd.columns.length - 1].id;
  const cell = '[data-k="kb-cell:' + tile.lane + ':' + last + '"]', tl = '[data-k="kb-tile:' + tile.id + '"]';
  await p.locator(cell).scrollIntoViewIfNeeded();
  await p.locator(tl).scrollIntoViewIfNeeded();
  await p.locator(tl).dragTo(p.locator(cell));
  await waitText(r, 'Record shipment: PO-1043');
  T.ok(await has(r, 'opened by moving the tile to Closed'), 'Record shipment opens from the tile');
  await p.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'Record shipment' }).click();
  await waitText(r, 'Shipped. Sales is asked to confirm delivery.');
  await live.waitFor(async () => { const x = (await broker.get('EXEC-DIV-EL')).doc; const b = x.boards.find((y) => y.id === brd.id); const t = b && b.tiles.find((y) => y.id === tile.id); return !!t && t.col === last && x.stageGates.some((g) => g.orderId === o43.id && g.name === 'Shipped' && g.actualDate != null); }, { timeout: 10000, what: 'the tile in its last stage and the Shipped gate passed, on the broker' });
  T.ok((await ordersOn()).find((o) => o.no === 1043).shipments.length === 1, 'the shipment is on the order');
  T.eq('no errors', clean(r), []);
  await r.close();
  /* a fresh page reads it all back: the order says where it is tracked */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
  await waitText(r, 'PO-1043 · Ridgeline Power');
  await r.page.getByRole('button', { name: 'Open PO-1043, Ridgeline Power' }).click();
  T.ok(/Board 1 › Standard, in Closed/.test(await r.page.locator('[data-k="ord-tracked"]').innerText()), 'reloaded: the order shows its tile and gates');
  T.eq('reloaded: no errors', clean(r), []);
  await r.close();
});
add('Orders: two editors save at once: merged field by field, a taken number moves on', async () => {
  const r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  /* Execution saves first: a file on PO-1043, and (from another Sales tab) a new PO-1044 */
  await broker.saveAs('orders', (doc) => {
    const o43 = Object.values(doc.orders).find((o) => o.no === 1043);
    o43.files = (o43.files || []).concat([{ id: 'f-e2e', name: 'Ridgeline-spec-rev-C.pdf', url: 'https://example.com/rev-c.pdf' }]);
    const src = Object.values(doc.orders).find((o) => o.no === 1038);
    doc.orders['ord-e2e'] = Object.assign(JSON.parse(JSON.stringify(src)), { id: 'ord-e2e', no: 1044, customer: 'Juniper Grid', history: [] });
    doc.seq = 1044;
  });
  await addOrder(r, 'Bluefin Hydrogen');
  await waitText(r, 'PO-1044 is now PO-1045: another order took its number.');
  const all = await ordersOn();
  T.eq('both new orders on the broker, numbered apart', all.filter((o) => o.no >= 1044).map((o) => o.no + ' ' + o.customer).sort(), ['1044 Juniper Grid', '1045 Bluefin Hydrogen']);
  T.ok(all.find((o) => o.no === 1043).files.some((f) => f.id === 'f-e2e'), 'the other editor\'s file is kept');
  T.eq('the counter', (await broker.get('orders')).doc.seq, 1045);
  T.eq('a refused PUT, then the merged one', puts(r).map((x) => x.status), [412, 200]);
  T.ok(await has(r, 'PO-1045 · Bluefin Hydrogen') && await has(r, 'PO-1044 · Juniper Grid'), 'the page shows the merged orders');
  T.eq('no errors', clean(r, /status of 412/), []);
  await r.close();
});

add('Orders: a key result reads the orders; the page agrees with the engine, and follows a shipment', async () => {
  /* Patch 3 (November 9): Sam adds "Shipments on or before the agreed date" on Business Development's KR2, read from
     the orders. Nobody posts a reading; the value is the engine's over the broker's documents; a shipment recorded in
     Execution moves it on the next load. Values come from the engine alone, so earlier sections' orders don't matter. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const engine = async (k) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    return RD.pulledResult(Object.assign({}, k, { id: '' }), { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today });
  };
  const fmt = (v) => (v == null ? '—' : String(Math.round(v * 10) / 10) + '%');
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=krs', { hubSession: SAM });
  await waitText(r, 'Loaded ');
  let p = r.page;
  const before = r.log.broker.length;
  await p.locator('[data-k="KR-BD-2026Q4-01-2"] button.kr-main').click();
  let kt = p.locator('[data-k="kpi-t:keyResult:KR-BD-2026Q4-01-2"]');
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'From the orders' }).click();
  T.ok(await has(r, 'No readings to post: the value follows the orders.'), 'the sheet says nobody posts readings');
  await ed.locator('label.fld', { has: p.locator('span.lab', { hasText: /^Period$/ }) }).locator('select').selectOption('');   // any time: the sample's dates, whatever today is
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
  T.eq('only Business Development\'s document is written, never the orders', [...new Set(stateWrites(r, before).map((x) => x.path))], ['/state/BIZ-DIV-BD']);
  const k = ((await broker.get('BIZ-DIV-BD')).doc.kpis || []).find((x) => x.pull && x.pull.each === 'shipment');
  T.ok(!!k, 'the KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('what it reads', [k.pull.measure, k.pull.scope, k.statistic, k.unit, k.pull.by], ['shipOnTime', { orders: 'taken', product: '', quarter: '', customer: '', process: '' }, 'share', '%', SAM.email]);
  const w = await engine(k);
  T.ok(!!w && w.n >= 2, 'the engine counts the sample\'s shipments (' + (w && w.n) + ')');
  const valueOn = (rr, kk) => kk.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
  T.eq('the row shows the engine\'s value', (await valueOn(r, kt).innerText()).trim(), fmt(w.value));
  await valueOn(r, kt).click();
  T.ok(await has(r, 'Reads whether each shipment went by its date'), 'its drawer says what it reads');
  await settled(r);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
  /* Erin ships the rest of PO-1041 from Fuel Cell's Orders tab */
  r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=orders', { hubSession: { email: 'erin@celadyne.com', orgRole: 'lead' } });
  await waitText(r, 'PO-1041 · Tamarack Energy');
  await r.page.getByRole('button', { name: 'Open PO-1041, Tamarack Energy' }).click();
  const ed2 = r.page.locator('aside[aria-label="Editor"]');
  await ed2.locator('[data-k^="st-ship-"]').getByRole('button', { name: 'Record shipment' }).click();
  await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'Record shipment' }).click();
  await waitText(r, 'Shipped. Sales is asked to confirm delivery.');
  await live.waitFor(async () => (await ordersOn()).find((o) => o.no === 1041).shipments.length === 2, { timeout: 10000, what: 'the second shipment of PO-1041 on the broker' });
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
  const w2 = await engine(k);
  T.eq('the engine counts one shipment more', w2.n, w.n + 1);
  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=krs', { hubSession: SAM });
  await waitText(r, 'Loaded ');
  p = r.page;
  await p.locator('[data-k="KR-BD-2026Q4-01-2"] button.kr-main').click();
  kt = p.locator('[data-k="kpi-t:keyResult:KR-BD-2026Q4-01-2"]');
  T.eq('reloaded, Sales follows: ' + fmt(w.value) + ' to ' + fmt(w2.value), (await valueOn(r, kt).innerText()).trim(), fmt(w2.value));
  T.eq('reloaded: no errors', clean(r), []);
  await r.close();
});

add('Orders: a custom item, a note on each line, a requirement on one line and ASAP, saved and read by technical', async () => {
  /* November 9, after Patch 3: Sam orders a catalog stack and a custom stack made to order, with a note on each, a leak
     test on the custom one only, ASAP; the Orders document keeps all of it, and Toru's answer sheet shows it */
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  let p = r.page;
  await p.getByRole('button', { name: 'Add order' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Customer', { exact: true }).fill('Larkspur Hydrogen');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel('Line 1 notes').fill('With a spare MEA set');
  await ed.getByRole('button', { name: 'Add custom item' }).click();
  await ed.getByLabel('Line 2 custom item').fill('32-cell stack, custom manifold');
  await ed.getByLabel('Line 2 unit price').fill('120000');
  await ed.getByLabel('Line 2 notes').fill('Manifold per drawing RP-M-12 rev B');
  await ed.getByRole('button', { name: 'ASAP', exact: true }).click();
  T.ok(await ed.getByLabel(/^Desired ship date/).isDisabled(), 'ASAP: the date is off');
  await ed.getByRole('button', { name: 'Add requirement' }).click();
  await ed.getByRole('menuitem', { name: /^Pass or fail/ }).click();
  await ed.locator('[aria-label="Requirement 1: Pass or fail"]').getByLabel('Name').fill('Leak test at 30 bar');
  const rq = ed.locator('[aria-label="Requirement 1: Leak test at 30 bar"]');
  await rq.getByRole('button', { name: 'Some lines' }).click();
  await rq.getByLabel(/^Line 2: /).check();
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.customer === 'Larkspur Hydrogen'), { timeout: 10000, what: 'the order on the broker' });
  const o = (await ordersOn()).find((x) => x.customer === 'Larkspur Hydrogen');
  T.eq('on the broker: the custom item, the notes, ASAP with no date', [o.lines.map((l) => [!!l.custom, l.desc || '', l.note || '']), o.firmness, o.shipBy == null, o.processId],
    [[[false, '', 'With a spare MEA set'], [true, '32-cell stack, custom manifold', 'Manifold per drawing RP-M-12 rev B']], 'asap', true, 'built-to-order']);
  T.eq('on the broker: the leak test on the custom item only', o.requirements.map((q) => [q.name, q.lineIds]), [['Leak test at 30 bar', [o.lines[1].id]]]);
  T.eq('Sales: one PUT, to the Orders document', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))], ['/state/orders 200']);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders', { hubSession: LEAD });
  const label = 'PO-' + o.no + ' · Larkspur Hydrogen';
  await waitText(r, label);
  p = r.page;
  T.ok(await has(r, 'ASAP · Built to order'), 'the Orders tab says ASAP');
  await p.getByRole('button', { name: 'Open PO-' + o.no + ', Larkspur Hydrogen' }).click();
  await p.locator('aside[aria-label="Editor"] [data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  const lines = p.locator('aside[aria-label="Editor"] [data-k="ord-alines"]');
  await lines.waitFor();
  const txt = (await lines.innerText()).replace(/\s+/g, ' ').trim();
  T.ok(/1\. 1 × Tera 25-30-R5/.test(txt) && /With a spare MEA set/.test(txt) && /2\. 1 × 32-cell stack, custom manifold Custom/.test(txt) && /Manifold per drawing RP-M-12 rev B/.test(txt), 'technical reads each line, its note, the custom item marked: ' + txt);
  T.ok(await has(r, 'Leak test at 30 bar (line 2).'), 'and which line the leak test is on');
  T.ok(await has(r, 'ASAP: propose the earliest date you can ship.'), 'ASAP: propose the earliest date');
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
});

add('Orders: a dimension as length / width / thickness, saved size by size; agreeing makes one KPI per size', async () => {
  /* November 10: Sam asks for a membrane 300 ± 1 by 200 ± 1 mm, 50 ± 2 µm thick; the Orders document keeps each size,
     and the CTO's answer makes Membrane - Length, - Width and - Thickness on Built and tested, each the average
     reading of the two stacks within its tolerance */
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  let p = r.page;
  await p.getByRole('button', { name: 'Add order' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Customer', { exact: true }).fill('Quillback Energy');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 quantity').fill('2');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel(/^Desired ship date/).fill('2026-12-18');
  await ed.getByRole('button', { name: 'Add requirement' }).click();
  await ed.getByRole('menuitem', { name: /^Dimension/ }).click();
  await ed.locator('[aria-label="Requirement 1: Dimension"]').getByLabel('Name').fill('Membrane');
  const rq = ed.locator('[aria-label="Requirement 1: Membrane"]');
  await rq.getByRole('group', { name: 'Dimensions' }).getByRole('button', { name: 'Length / width / thickness' }).click();
  for (const [ax, nom, tol, unit] of [['Length', '300', '1', 'mm'], ['Width', '200', '1', 'mm'], ['Thickness', '50', '2', 'µm']]) {
    await rq.getByLabel(ax + ' nominal').fill(nom);
    await rq.getByLabel(ax + ' tolerance, ±').fill(tol);
    await rq.getByLabel(ax + ' unit').fill(unit);
  }
  T.ok(await has(r, 'Becomes 3 KPIs on Built and tested, one per size: Membrane - Length, Membrane - Width and Membrane - Thickness, each the average reading within its tolerance.'), 'the sheet says what agreeing makes');
  T.eq('the Product spec check, size by size', await ed.locator('[data-k="ord-specnote"]').innerText(), 'Product spec: 0 of the 3 measured values are within the Tera 25-30-R5’s spec. Membrane - Thickness is rated 90 µm; the order asks for 50 ± 2 µm. 2 have no spec value to check against.');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.customer === 'Quillback Energy'), { timeout: 10000, what: 'the order on the broker' });
  const o = (await ordersOn()).find((x) => x.customer === 'Quillback Energy');
  T.eq('on the broker: the shape and each size with its unit', [o.requirements[0].shape, o.requirements[0].spec, o.requirements[0].axes],
    ['lwt', 'tol', { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, tol: 1, unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } }]);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
  await waitText(r, 'PO-' + o.no + ' · Quillback Energy');
  p = r.page;
  await p.getByRole('button', { name: 'Open PO-' + o.no + ', Quillback Energy' }).click();
  await p.locator('aside[aria-label="Editor"] [data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  await p.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Made 3 gates with 3 targets in Execution.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).filter((k) => k.orderId === o.id).length === 3, { timeout: 10000, what: 'the targets on the broker' });
  const ks = (await broker.get('EXEC-DIV-EL')).doc.kpis.filter((k) => k.orderId === o.id);
  T.eq('on the broker: one KPI per size, the average of the two stacks within its tolerance', ks.map((k) => [k.name, k.statistic, k.direction, k.target, k.unit, k.readCount]), [
    ['Membrane - Length', 'average', 'range', { lo: 299, hi: 301 }, 'mm', 2], ['Membrane - Width', 'average', 'range', { lo: 199, hi: 201 }, 'mm', 2], ['Membrane - Thickness', 'average', 'range', { lo: 48, hi: 52 }, 'µm', 2]]);
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
});

add('Orders: area and volume ticked under the sizes become KPIs; a stack’s area is worked out as its sizes are posted; a total of it counts every stack shipped', async () => {
  /* November 12: Sam ticks the membrane's area (in the length's mm²) and its volume (in cm³); the CTO's answer makes
     them KPIs beside the sizes, their targets the sizes' limits multiplied; a length and a width posted in Record
     readings give that stack's area in the same save, and nobody posts it by hand */
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  let p = r.page;
  await p.getByRole('button', { name: 'Add order' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Customer', { exact: true }).fill('Rockfish Hydrogen');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 quantity').fill('2');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel(/^Desired ship date/).fill('2026-12-18');
  await ed.getByRole('button', { name: 'Add requirement' }).click();
  await ed.getByRole('menuitem', { name: /^Dimension/ }).click();
  await ed.locator('[aria-label="Requirement 1: Dimension"]').getByLabel('Name').fill('Membrane');
  const rq = ed.locator('[aria-label="Requirement 1: Membrane"]');
  await rq.getByRole('group', { name: 'Dimensions' }).getByRole('button', { name: 'Length / width / thickness' }).click();
  for (const [ax, nom, tol, unit] of [['Length', '300', '1', 'mm'], ['Width', '200', '1', 'mm'], ['Thickness', '50', '2', 'µm']]) {
    await rq.getByLabel(ax + ' nominal').fill(nom);
    await rq.getByLabel(ax + ' tolerance, ±').fill(tol);
    await rq.getByLabel(ax + ' unit').fill(unit);
  }
  await rq.getByLabel('Area of Membrane, L × W').check();
  await rq.getByLabel('Volume of Membrane, L × W × T').check();
  await rq.getByLabel('Volume unit').selectOption('cm³');
  T.ok(await has(r, '59,501 to 60,501 mm² (60,000 nominal), worked out from the sizes'), 'the area, worked out in mm²');
  T.ok(await has(r, '2.85605 to 3.14605 cm³ (3 nominal), worked out from the sizes'), 'the volume, worked out in cm³');
  T.ok(await has(r, 'Becomes 5 KPIs on Built and tested, one per size and one for its area and volume'), 'the sheet says what agreeing makes');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.customer === 'Rockfish Hydrogen'), { timeout: 10000, what: 'the order on the broker' });
  const o = (await ordersOn()).find((x) => x.customer === 'Rockfish Hydrogen');
  T.eq('on the broker: what is ticked, and the unit picked (blank: the length’s own)', o.requirements[0].calc, { A: '', V: 'cm³' });
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
  await waitText(r, 'PO-' + o.no + ' · Rockfish Hydrogen');
  p = r.page;
  await p.getByRole('button', { name: 'Open PO-' + o.no + ', Rockfish Hydrogen' }).click();
  await p.locator('aside[aria-label="Editor"] [data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  await p.locator('aside[aria-label="Editor"]').getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Made 3 gates with 5 targets in Execution.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).filter((k) => k.orderId === o.id).length === 5, { timeout: 10000, what: 'the targets on the broker' });
  const ks = (await broker.get('EXEC-DIV-EL')).doc.kpis.filter((k) => k.orderId === o.id);
  T.eq('on the broker: the area and volume beside the sizes, their targets the sizes’ limits multiplied', ks.map((k) => [k.name, k.target, k.unit, k.readCount, k.calc || null]), [
    ['Membrane - Length', { lo: 299, hi: 301 }, 'mm', 2, null], ['Membrane - Width', { lo: 199, hi: 201 }, 'mm', 2, null], ['Membrane - Thickness', { lo: 48, hi: 52 }, 'µm', 2, null],
    ['Membrane - Area', { lo: 59501, hi: 60501 }, 'mm²', 2, ['L', 'W']], ['Membrane - Volume', { lo: 2.856048, hi: 3.146052 }, 'cm³', 2, ['L', 'W', 'T']]]);
  T.eq('Execution, answering: no errors', clean(r), []);
  await r.close();
  /* one stack's length and width, typed in Record readings */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  p = r.page;
  await p.getByRole('button', { name: 'Record readings' }).first().click();
  const sh = p.locator('aside[aria-label="Editor"]');
  for (const [name, v] of [['Membrane - Length', '300.2'], ['Membrane - Width', '200.1']]) {
    await sh.getByRole('button', { name: 'Add readings for ' + name }).click();
    await sh.getByLabel('New reading for ' + name).fill(v);
    await sh.getByRole('button', { name: 'Add reading', exact: true }).click();
    await sh.getByRole('button', { name: 'Readings for ' + name, exact: true }).waitFor({ timeout: 10000 });
  }
  const kA = ks.find((k) => k.orderPart === 'A'), kV = ks.find((k) => k.orderPart === 'V');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).some((u) => u.kpiId === kA.id), { timeout: 10000, what: 'the area reading on the broker' });
  const ups = (await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || [];
  T.eq('on the broker: that stack’s area, worked out; no volume until a thickness is read', [ups.filter((u) => u.kpiId === kA.id).map((u) => [u.value, !!u.calc]), ups.filter((u) => u.kpiId === kV.id).length], [[[60070.02, true]], 0]);
  await sh.getByRole('button', { name: 'Readings for Membrane - Area', exact: true }).click();
  await waitText(r, 'Worked out: each unit’s length × width, from their readings. Post those instead.');
  T.eq('nobody posts the area by hand', await sh.getByLabel('New reading for Membrane - Area').count(), 0);
  T.eq('Execution, readings: no errors', clean(r), []);
  await r.close();
  {
    /* November 14, Corey: "Sum of area shipped seems to sum the area of 1 sample per order. It should be total area shipped
       (area * sample count)." Rockfish's second stack is read, both stacks ship today (as a poll brings it in), and a key
       result totals the area: 2 × 60,000.02 mm², the two stacks' average, not one stack's */
    const RD = require(path.join(REPO, 'rdcore.js'));
    const now = new Date(), today = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
    await broker.saveAs('orders', (doc) => { const x = doc.orders[o.id]; x.shipments = [{ id: 'SH-E2E-A', on: today, lines: [{ lineId: x.lines[0].id, qty: 2 }], by: 'priya@celadyne.com' }]; });
    let r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
    await waitText(r, 'Loaded Electrolyzer.');
    let p = r.page;
    /* the second stack's length and width, typed in Record readings */
    await p.getByRole('button', { name: 'Record readings' }).first().click();
    const sh = p.locator('aside[aria-label="Editor"]');
    for (const [name, v] of [['Membrane - Length', '299.8'], ['Membrane - Width', '199.9']]) {
      await sh.getByRole('button', { name: 'Readings for ' + name, exact: true }).click();
      await sh.getByLabel('New reading for ' + name).fill(v);
      await sh.getByRole('button', { name: 'Add reading', exact: true }).click();
      await waitText(r, v);
    }
    await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).filter((u) => u.kpiId === kA.id).length === 2, { timeout: 10000, what: 'the second stack’s area on the broker' });
    T.eq('on the broker: both stacks’ areas, worked out', ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).filter((u) => u.kpiId === kA.id).map((u) => u.value), [60070.02, 59930.02]);
    await settled(r);
    T.eq('Execution, readings: no errors', clean(r), []);
    await r.close();
    /* a key result totals the area of Rockfish's orders, any time */
    r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
    await waitText(r, 'Loaded Electrolyzer.');
    p = r.page;
    const before = r.log.broker.length;
    await p.locator('[data-k="KR-EL-2026Q4-01-3"] button.kr-main').click();
    const kt = p.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-3"]');
    await kt.getByRole('button', { name: 'Add KPI' }).click();
    const ed = p.locator('aside[aria-label="Editor"]');
    await ed.getByRole('button', { name: 'From the orders' }).click();
    await pickMeasure(ed, 'Requirements', '', '', 'Requirement reading');
    const selOf = (lab) => ed.locator('label.fld', { has: p.locator('span.lab', { hasText: new RegExp('^' + lab + '$') }) }).locator('select');
    await selOf('Requirement').selectOption('Membrane|A');
    await selOf('Period').selectOption('');
    await selOf('Customer').selectOption('Rockfish Hydrogen');
    const stats = ed.locator('[data-k="pull-stats"]');
    for (const st of ['Total', 'Min']) await stats.getByRole('button', { name: st, exact: true }).click();
    T.ok(await has(r, 'Total counts every unit shipped: each shipment’s units × one unit’s area'), 'the requirement says how a total reads the area');
    T.ok(/Rockfish Hydrogen, shipped [A-Z][a-z]{2} \d{1,2}[\s\S]*?120,000\.04 mm²/.test(await r.text()), 'the builder lists the shipment: 120,000.04 mm²');
    await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
    await waitText(r, 'KPI added.');
    await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
    const k = ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).find((x) => x.hostId === 'KR-EL-2026Q4-01-3' && x.pull && x.pull.measure === 'reqReading' && x.statistic === 'sum');
    T.ok(!!k, 'the KPI is on the broker');
    if (!k) { await r.close(); return; }
    T.eq('what it reads', [k.pull.req, k.pull.scope.customer, k.unit], [{ name: 'Membrane', part: 'A' }, 'Rockfish Hydrogen', 'mm²']);
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const w = RD.pulledResult(Object.assign({}, k, { id: '' }), { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today }) || { items: [] };
    T.eq('the engine: one shipment, 2 stacks × their average area', [w.value, w.items.map((x) => [x.id, x.units, x.det && x.det.each])], [120000.04, [[o.id + '/SH-E2E-A', 2, 60000.02]]]);
    const cell = kt.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
    T.eq('the row: the total, not one stack’s', (await cell.innerText()).trim(), '120,000.04 mm²');
    const views = p.locator('[data-k="KR-EL-2026Q4-01-3"] [data-k="kr-ordviews"]');
    T.ok(/The requirement readings, order by order[\s\S]*Rockfish Hydrogen[\s\S]*60,000\.02 met/.test(await views.innerText()), 'opened: the column, one stack’s area, met');
    await settled(r);
    T.eq('Execution, key results: no errors', clean(r), []);
    await r.close();
    /* the order says what read it */
    r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
    await waitText(r, 'PO-' + o.no + ' · Rockfish Hydrogen');
    p = r.page;
    await p.getByRole('button', { name: 'Open PO-' + o.no + ', Rockfish Hydrogen' }).click();
    T.ok(/120,000\.04 mm²[\s\S]*Shipped [A-Z][a-z]{2} \d{1,2}: 2 × 60,000\.02 mm² each/.test(await r.text()), 'the order: read by the total, its stacks shipped');
    await settled(r);
    T.eq('no errors', clean(r), []);
    await r.close();
  }
});

add('Orders: a key result reads a value worked out from a type’s spec, kept to a spec value; the row is the engine’s and moves when the spec does; a Total counts every unit; several types read as one', async () => {
  /* November 14, Corey: "The adding KPI modal in execution should incorporate the new PO type specific fields to run
     statistics on or reference." The stacks' spec as Sales keeps it (PO-1043: 2 stacks of 22 cells, 300 cm² at 2 A/cm²;
     PO-1042: 1 of 30 cells at 2.5 A/cm²); a key result totals the hydrogen the 22-cell stacks make, for their orders */
  const RD = require(path.join(REPO, 'rdcore.js'));
  await broker.saveAs('orders', (doc) => {
    const at = (no) => Object.keys(doc.orders).map((k) => doc.orders[k]).find((x) => x.no === no);
    Object.assign(at(1043).lines[0], { kind: 'stack', spec: { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, cellV: { V: 2 }, power: { V: 25 } } });
    Object.assign(at(1042).lines[0], { kind: 'stack', spec: { cells: { V: 30 }, active: { V: 300 }, j: { V: 2.5 }, power: { V: 40 } } });
  });
  let r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded Electrolyzer.');
  let p = r.page;
  const before = r.log.broker.length;
  await p.locator('[data-k="KR-EL-2026Q4-01-3"] button.kr-main').click();
  const kt = p.locator('[data-k="kpi-t:keyResult:KR-EL-2026Q4-01-3"]');
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'From the orders' }).click();
  await pickMeasure(ed, 'On the POs', 'From the spec');   // November 14, row 7: a value worked out and the spec's, one list
  const selOf = (lab) => ed.locator('label.fld', { has: p.locator('span.lab', { hasText: new RegExp('^' + lab + '$') }) }).locator('select');
  T.ok(await ed.getByRole('checkbox', { name: 'Read stack lines' }).isChecked(), 'the type the orders have, ticked');
  await ed.getByLabel('Stack value').selectOption('h2Order');
  await selOf('Spec value').selectOption('stack|cells|V|22');
  T.ok(await has(r, 'Each order line of the types picked: a value its spec asks for, such as a thickness or a rated power, or one the order sheet works out from it'), 'the sheet says what it reads');
  T.eq('named after it', await ed.getByLabel('Total, name').inputValue(), 'Total stack hydrogen made, for the order');
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
  const k = ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).find((x) => x.hostId === 'KR-EL-2026Q4-01-3' && x.pull && x.pull.measure === 'specCalc');
  T.ok(!!k, 'the KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('what it reads, the lines it keeps to', [k.pull.fields, k.pull.scope.spec && k.pull.scope.spec.label, k.statistic, k.unit], [[{ kind: 'stack', calc: 'h2Order' }], 'Cells: 22', 'sum', 'kg/day']);
  const engine = async (kk) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const now = new Date(), today = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
    return RD.pulledResult(Object.assign({}, kk || k, { id: '' }), { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today }) || { items: [], value: null };
  };
  const cell = kt.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
  let w = await engine();
  T.eq('the engine: one line, 2 stacks × 11.914 kg/day', [Math.round(w.value * 1000) / 1000, w.items.map((x) => x.id)], [23.828, [w.items[0] && w.items[0].ord.id + '/l1']]);
  T.eq('the row: the engine’s value', (await cell.innerText()).trim(), '23.828 kg/day');
  /* technical raises PO-1043's current density, as a poll brings it in */
  await broker.saveAs('orders', (doc) => { const x = Object.keys(doc.orders).map((kk) => doc.orders[kk]).find((y) => y.no === 1043); x.lines[0].spec.j = { V: 2.2 }; });
  await r.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await live.waitFor(async () => (await cell.innerText()).trim() === '26.211 kg/day', { timeout: 15000, what: 'the row after the spec changed' });
  w = await engine();
  T.eq('moved with the spec: the engine’s value, on the row', [Math.round(w.value * 1000) / 1000, (await cell.innerText()).trim()], [26.211, '26.211 kg/day']);
  /* a Total of one stack's rated power counts every stack: 2 × 25 kW and 40 kW */
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  await ed.getByRole('button', { name: 'From the orders' }).click();
  await pickMeasure(ed, 'On the POs', 'From the spec');
  await ed.getByLabel('Stack value').selectOption('power|V');
  const stats = ed.getByRole('group', { name: 'Statistics' });
  await stats.getByRole('button', { name: 'Total', exact: true }).click();
  await stats.getByRole('button', { name: 'Average', exact: true }).click();
  const before2 = r.log.broker.length;
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before2).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of the Total' });
  const kp = ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).find((x) => x.hostId === 'KR-EL-2026Q4-01-3' && x.pull && x.pull.measure === 'spec');
  T.eq('a Total of rated power on the broker', kp ? [kp.statistic, kp.pull.fields, kp.unit] : null, ['sum', [{ kind: 'stack', key: 'power', axis: 'V' }], 'kW']);
  if (kp) {
    const cellP = kt.locator('.kpi-row', { hasText: kp.name }).getByRole('button', { name: 'Readings for ' + kp.name });
    T.eq('the row: every stack, 90 kW', (await cellP.innerText()).trim(), '90 kW');
  }
  await settled(r);
  T.eq('Execution, key results: no errors', clean(r), []);
  await r.close();
  /* several types as one: membrane m² on Fuel Cell's membrane order and its CCM order */
  await broker.saveAs('orders', (doc) => {
    const at = (no) => Object.keys(doc.orders).map((kk) => doc.orders[kk]).find((x) => x.no === no);
    Object.assign(at(1041).lines[0], { kind: 'membrane', spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } } });
    Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 } } });
  });
  r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded Fuel Cell.');
  p = r.page;
  const before3 = r.log.broker.length;
  await p.locator('[data-k="KR-FC-2026Q4-01-1"] button.kr-main').click();
  const kf = p.locator('[data-k="kpi-t:keyResult:KR-FC-2026Q4-01-1"]');
  await kf.getByRole('button', { name: 'Add KPI' }).click();
  const ed2 = p.locator('aside[aria-label="Editor"]');
  await ed2.getByRole('button', { name: 'From the orders' }).click();
  await pickMeasure(ed2, 'On the POs', 'From the spec');
  T.eq('the type the orders have, its amount for the order', await ed2.getByLabel('Membrane value').inputValue(), 'm2');
  await ed2.getByRole('checkbox', { name: 'Read CCM lines' }).check();
  T.eq('the CCMs read their membrane m²', await ed2.getByLabel('CCM value').inputValue(), 'memM2');
  await ed2.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before3).some((x) => x.path === '/state/EXEC-DIV-FC' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-FC' });
  const km = ((await broker.get('EXEC-DIV-FC')).doc.kpis || []).find((x) => x.hostId === 'KR-FC-2026Q4-01-1' && x.pull && x.pull.measure === 'specCalc');
  T.eq('a value per type on the broker', km ? [km.pull.fields, km.statistic, km.unit] : null, [[{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }], 'sum', 'm²']);
  if (km) {
    w = await engine(km);
    const cellM = kf.locator('.kpi-row', { hasText: km.name }).getByRole('button', { name: 'Readings for ' + km.name });
    T.eq('the engine and the row: 40 m² of rolls and 2.5 m² under the CCMs', [w.value, (await cellM.innerText()).trim()], [42.5, '42.5 m²']);
  }
  await settled(r);
  T.eq('Execution, Fuel Cell key results: no errors', clean(r), []);
  await r.close();
});

add('Orders: a key result delivering them: membrane m² made against what this quarter’s POs ask for; technical’s count moves it on the broker', async () => {
  /* November 14, Corey: "I wanted the order to set the target and the progress on delivering the order is the current
     value." Row 7: PO-1036, 250 CCMs on 100 × 100 mm of membrane, 10 shipped; PO-1041, 2 rolls of 500 mm × 40 m, 20 of its
     40 m² shipped. Made counts what shipped until technical records a count. The target, left blank, is what the POs
     received this quarter ask for, the figure on the POs gives (November 18) */
  const RD = require(path.join(REPO, 'rdcore.js'));
  await broker.saveAs('orders', (doc) => {
    const at = (no) => Object.keys(doc.orders).map((k) => doc.orders[k]).find((x) => x.no === no);
    Object.assign(at(1041).lines[0], { kind: 'membrane', spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } } });
    Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 } } });
    [at(1036), at(1041)].forEach((o) => { delete o.lines[0].made; });
  });
  const engine = async (kk) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const now = new Date(), today = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
    const src = { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today };
    const t = RD.pulledTarget(Object.assign({}, kk, { id: '', target: null }), src, { fresh: true });
    return Object.assign(RD.pulledResult(Object.assign({}, kk, { id: '' }), src, { fresh: true }) || { items: [], value: null }, { tgt: t ? t.target : null });
  };
  let r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded Fuel Cell.');
  let p = r.page;
  const before = r.log.broker.length;
  await p.locator('[data-k="KR-FC-2026Q4-01-1"] button.kr-main').click();
  const kf = p.locator('[data-k="kpi-t:keyResult:KR-FC-2026Q4-01-1"]');
  await kf.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'From the orders' }).click();
  await pickMeasure(ed, 'Delivering them', 'From the spec', 'Made');
  await ed.getByRole('checkbox', { name: 'Read CCM lines' }).check();
  T.eq('membrane m² from both types', [await ed.getByLabel('Membrane value').inputValue(), await ed.getByLabel('CCM value').inputValue()], ['m2', 'memM2']);
  T.ok(await has(r, 'Total: left blank, ≥ 42.5 m² from the orders (what 2 order lines on the POs received this quarter ask for).'), 'the target from the orders, and where it comes from');
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/EXEC-DIV-FC' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-FC' });
  const k = ((await broker.get('EXEC-DIV-FC')).doc.kpis || []).find((x) => x.hostId === 'KR-FC-2026Q4-01-1' && x.pull && x.pull.measure === 'specMade');
  T.ok(!!k, 'the KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('delivering them, made, from the spec; no target typed', [k.pull.fields, k.statistic, k.unit, k.target], [[{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }], 'sum', 'm²', null]);
  let w = await engine(k);
  const cell = kf.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
  T.eq('the engine: made is what shipped, 0.1 m² and 20 m², of the 42.5 m² the POs ask for; the row the same', [w.value, w.tgt, (await cell.innerText()).trim()], [20.1, 42.5, '20.1 m²']);
  T.eq('the same number on the POs: membrane m² on this quarter’s POs (Corey, November 18)', (await engine(Object.assign({}, k, { pull: Object.assign({}, k.pull, { measure: 'spec' }) }))).value, w.tgt);
  const it36 = w.items.find((x) => x.ord && x.ord.no === 1036);
  await settled(r);
  T.eq('Execution, delivering them: no errors', clean(r), []);
  await r.close();
  /* technical records 150 CCMs made on PO-1036: kept with today's date, the key result moves */
  r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=orders');
  const lab = it36 ? it36.name : 'PO-1036 · Ridgeline Power';
  await waitText(r, lab);
  p = r.page;
  await p.getByRole('button', { name: 'Open ' + lab.replace(' · ', ', ') }).click();
  const ex = p.locator('aside[aria-label="Editor"]');
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: /^(Technical update|Change the update)$/ }).click();
  T.ok(await has(r, 'A new count is dated by the finished date, or today.'), 'the count says how it’s dated');
  await ex.getByLabel('Number of CCMs made').fill('150');
  await ex.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await waitText(r, 'Technical update saved.');
  await live.waitFor(async () => { const o = (await ordersOn()).find((y) => y.no === 1036); return !!(o && o.lines[0].made && o.lines[0].made.count === 150); }, { timeout: 10000, what: 'the count on the broker' });
  const o36 = (await ordersOn()).find((y) => y.no === 1036), now = new Date(), today = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
  T.eq('on the broker: the count kept with today’s date', o36.lines[0].made.log, [{ on: today, count: 150 }]);
  w = await engine(k);
  T.eq('the engine: 1.5 m² under the CCMs now', [w.value, w.tgt], [21.5, 42.5]);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution, the update: no errors', clean(r), []);
  await r.close();
  r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=krs');
  await waitText(r, 'Loaded Fuel Cell.');
  await r.page.locator('[data-k="KR-FC-2026Q4-01-1"] button.kr-main').click();
  const cell2 = r.page.locator('[data-k="kpi-t:keyResult:KR-FC-2026Q4-01-1"] .kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
  T.eq('the row moved with the count', (await cell2.innerText()).trim(), '21.5 m²');
  await settled(r);
  T.eq('Execution, key results: no errors', clean(r), []);
  await r.close();
});

add('Orders: a From stock order, its agreement skipped, is tracked from its sheet; one already tracked gets its tile once a board exists', async () => {
  /* November 10: "Track it in Execution" was offered only on a fully agreed order, so a From stock order of catalog
     items (its agreement skips itself, so there is no answer either) could never be tracked */
  let r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=orders');
  await waitText(r, 'PO-1041 · Tamarack Energy');
  let p = r.page;
  await p.getByRole('button', { name: 'Open PO-1041, Tamarack Energy' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  T.ok(await has(r, 'Skipped: catalog items with no added requirements.'), 'its agreement skipped itself');
  await ed.locator('[data-k="ord-trk"]').getByRole('button', { name: 'Track it now' }).click();
  await waitText(r, 'Made 2 gates in Execution.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-FC')).doc.stageGates || []).filter((g) => g.orderId).length === 2, { timeout: 10000, what: 'the gates on the broker' });
  const o41 = (await ordersOn()).find((o) => o.no === 1041);
  const d = (await broker.get('EXEC-DIV-FC')).doc;
  T.eq('on the broker: Picked and packed (passed) and Shipped, bound to PO-1041', d.stageGates.filter((g) => g.orderId === o41.id).map((g) => [g.name, g.actualDate != null]), [['Picked and packed', true], ['Shipped', false]]);
  await live.waitFor(async () => puts(r).some((x) => x.path === '/state/orders'), { timeout: 10000, what: 'the order’s history on the broker' });   // saved after the objective's document
  T.eq('Execution: wrote the objective\'s document, and the order\'s history in the Orders document', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))].sort(), ['/state/EXEC-DIV-FC 200', '/state/orders 200']);
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
  /* a board added afterwards: the tracked order offers its tile */
  r = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&tab=kanban');
  await waitText(r, 'Loaded Fuel Cell.');
  p = r.page;
  await p.getByRole('button', { name: 'Add board' }).first().click();
  await waitText(r, 'Board added.');
  await p.getByRole('button', { name: 'Orders', exact: true }).click();
  await p.getByRole('button', { name: 'Open PO-1041, Tamarack Energy' }).click();
  await p.locator('aside[aria-label="Editor"] [data-k="ord-trk"]').getByRole('button', { name: 'Add its tile' }).click();
  await waitText(r, 'PO-1041: a tile made.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-FC')).doc.boards || []).some((b) => (b.tiles || []).some((t) => t.orderId === o41.id)), { timeout: 10000, what: 'the tile on the broker' });
  T.eq('on the broker: one tile, the same two gates', [((await broker.get('EXEC-DIV-FC')).doc.boards || []).reduce((n, b) => n + (b.tiles || []).filter((t) => t.orderId === o41.id).length, 0), ((await broker.get('EXEC-DIV-FC')).doc.stageGates || []).filter((g) => g.orderId === o41.id).length], [1, 2]);
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
});

add('Orders: a rule set on the Orders tab is saved in the Orders document; the next order agreed is tracked by it', async () => {
  const r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=kanban');
  await waitText(r, 'Loaded Electrolyzer.');
  const p = r.page;
  await p.getByRole('button', { name: 'Add board' }).first().click();
  await waitText(r, 'Board added.');
  await p.getByRole('button', { name: 'Orders', exact: true }).click();
  await p.locator('[data-k="ord-strip"]').getByRole('button', { name: 'Set a rule' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'A workstream per step' }).click();
  await ed.getByLabel('Tile stage while at Technical agreement').selectOption({ label: 'Prospect' });
  await ed.getByLabel('Tile stage while at Built and tested').selectOption({ label: 'Working' });
  await ed.getByLabel('Tile stage while at Delivered').selectOption({ label: 'Closed' });
  await ed.getByRole('button', { name: 'Save rule' }).click();
  await waitText(r, 'Rule saved for Built to order.');
  await live.waitFor(async () => { const o = (await broker.get('orders')).doc || {}; return !!(o.tracking && o.tracking['OBJ-EL-2026Q4-01'] && o.tracking['OBJ-EL-2026Q4-01']['built-to-order']); }, { timeout: 10000, what: 'the rule on the broker' });
  const rule = (await broker.get('orders')).doc.tracking['OBJ-EL-2026Q4-01']['built-to-order'];
  T.eq('on the broker, in the Orders document: a workstream per step, stages on the new board', [rule.layout, Object.keys(rule.tile.stages).sort(), rule.changedBy], ['step', ['agree', 'build', 'deliver'], 'corey@celadyne.com']);
  T.ok(/Built to order: a gate in each step’s workstream and a tile on Board 1/.test(await p.locator('[data-k="ord-strip"]').innerText()), 'the strip says the rule');
  await p.getByRole('button', { name: 'Open PO-1043, Ridgeline Power' }).click();
  await ed.locator('[data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  T.eq('the answer: by the rule, the tile in the stage of Built and tested', [await ed.locator('[data-k="ord-trkrule"]').innerText(), await ed.locator('[data-k="ord-trk-tile"]').innerText()],
    ['This objective’s rule for Built to order: a gate in each step’s workstream and a tile on Board 1, made when technical agrees.', 'A tile in Board 1 › Standard, in Working.']);
  await ed.getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Made a tile and 3 gates with 6 targets in Execution.');
  await live.waitFor(async () => { const d = (await broker.get('EXEC-DIV-EL')).doc; return (d.stageGateSets || []).filter((x) => x.orderStepSet).length === 3 && (d.stageGates || []).filter((g) => g.orderId).length === 3; }, { timeout: 10000, what: 'the step workstreams on the broker' });
  const d = (await broker.get('EXEC-DIV-EL')).doc;
  const o43 = (await ordersOn()).find((o) => o.no === 1043);
  const tile = d.boards.map((b) => (b.tiles || []).find((t) => t.orderId === o43.id)).find(Boolean);
  T.eq('on the broker: a gate in each step’s workstream, the tile in Working, the order made once', [d.stageGateSets.filter((x) => x.orderStepSet).map((x) => x.name), d.boards.find((b) => (b.tiles || []).includes(tile)).columns.find((c) => c.id === tile.col).name, o43.tracking.madeOn != null],
    [['Orders · Technical agreement', 'Orders · Built and tested', 'Orders · Shipped'], 'Working', true]);
  T.eq('Execution: wrote the objective\'s document and the Orders document', [...new Set(puts(r).map((x) => x.path + ' ' + x.status))].sort(), ['/state/EXEC-DIV-EL 200', '/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders: a key result reads the value shipped to one customer; the row is the engine\'s value', async () => {
  /* November 10 (row 4 of the canvas, board 4.1): measures in families, a customer picked. Sam adds "Value shipped"
     for Tamarack Energy, any time, on Business Development's KR2. Values come from the engine over the broker's
     documents, so earlier sections' shipments don't matter. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const engine = async (k) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    return RD.pulledResult(Object.assign({}, k, { id: '' }), { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today });
  };
  const r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=krs', { hubSession: SAM });
  await waitText(r, 'Loaded ');
  const p = r.page, before = r.log.broker.length;
  await p.locator('[data-k="KR-BD-2026Q4-01-2"] button.kr-main').click();
  const kt = p.locator('[data-k="kpi-t:keyResult:KR-BD-2026Q4-01-2"]');
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'From the orders' }).click();
  T.ok(await has(r, 'The orders, two ways') && await has(r, 'How they go'), 'what to track comes first');   // November 14, row 7
  await pickMeasure(ed, 'Delivering them', 'Order value', 'Shipped');
  T.ok(await has(r, 'Each shipment’s lines at their order prices'), 'the measure picked says what it reads');
  const selOf = (lab) => ed.locator('label.fld', { has: p.locator('span.lab', { hasText: new RegExp('^' + lab + '$') }) }).locator('select');
  await selOf('Period').selectOption('');
  await selOf('Customer').selectOption('Tamarack Energy');
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
  const k = ((await broker.get('BIZ-DIV-BD')).doc.kpis || []).find((x) => x.pull && x.pull.measure === 'valueShipped');
  T.ok(!!k, 'the KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('what it reads', [k.pull.each, k.pull.scope, k.statistic, k.unit], ['shipment', { orders: 'taken', product: '', quarter: '', customer: 'Tamarack Energy', process: '' }, 'sum', '$']);
  const w = await engine(k);
  T.ok(!!w && w.n >= 1 && w.value > 0, 'the engine values Tamarack\'s shipments (' + (w && w.value) + ')');
  const cell = kt.locator('.kpi-row', { hasText: k.name }).getByRole('button', { name: 'Readings for ' + k.name });
  T.eq('the row shows the engine\'s value', (await cell.innerText()).trim(), '$' + Number(w.value).toLocaleString('en-US', { maximumFractionDigits: 2 }));
  /* Patch C (board 4.3): opened, the money behind it, from booked to collected */
  const views = p.locator('[data-k="KR-BD-2026Q4-01-2"] [data-k="kr-ordviews"]');
  T.ok(/The order money, from booked to collected[\s\S]*Booked[\s\S]*Shipped[\s\S]*Invoiced[\s\S]*Collected/.test(await views.innerText()), 'opened, the money behind it');
  await settled(r);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders: a target left blank comes from the orders; the row reads the engine\'s, and a typed one overrides it', async () => {
  /* November 13: Sam adds "Value shipped" this quarter on Business Development's KR2 and leaves its target blank: it
     aims at what the POs it takes received this quarter ask for (November 18; before, what they had due to ship). The
     figure comes from the engine over the broker's documents, so earlier sections' orders don't matter. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const today = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86400000);
  const engine = async (k, pos) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const src = { portfolio: P, docs: docs, orders: (await broker.get('orders')).doc, today: today };
    if (pos) { const v = RD.pulledResult(Object.assign({}, k, { id: '', pull: Object.assign({}, k.pull, pos) }), src, { fresh: true }); return v ? v.value : null; }   // the same KPI, on the POs
    return RD.pulledTarget(Object.assign({}, k, { id: '' }), src, { fresh: true });
  };
  const money = (v) => '$' + (Math.round(Number(v) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=krs', { hubSession: SAM });
  await waitText(r, 'Loaded ');
  const p = r.page, before = r.log.broker.length;
  await p.locator('[data-k="KR-BD-2026Q4-01-2"] button.kr-main').click();
  const kt = p.locator('[data-k="kpi-t:keyResult:KR-BD-2026Q4-01-2"]');
  await kt.getByRole('button', { name: 'Add KPI' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'From the orders' }).click();
  await pickMeasure(ed, 'Delivering them', 'Order value', 'Shipped');
  T.ok(await has(r, 'Total: left blank, ≥ $'), 'blank: the sheet says the target comes from the orders');
  T.eq('no direction to pick while it does', await ed.getByLabel('Total, direction').count(), 0);
  const ph = await ed.getByLabel('Total, target').getAttribute('placeholder');
  await ed.getByLabel('Total, name').fill('Value shipped against the POs');
  await ed.getByRole('button', { name: 'Add KPI', exact: true }).click();
  await waitText(r, 'KPI added.');
  await live.waitFor(async () => puts(r, before).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
  const k = ((await broker.get('BIZ-DIV-BD')).doc.kpis || []).find((x) => x.name === 'Value shipped against the POs');
  T.ok(!!k, 'the KPI is on the broker');
  if (!k) { await r.close(); return; }
  T.eq('saved with no target: the orders give it one', [k.target, k.statistic, k.pull.measure, k.pull.scope.quarter], [null, 'sum', 'valueShipped', 'current']);
  const t = await engine(k);
  T.ok(!!t && t.how === 'po' && t.target > 0, 'the engine works one out: what ' + (t && t.n) + ' POs received this quarter ask for (' + (t && t.target) + ')');
  if (!t) { await r.close(); return; }
  T.eq('the sheet showed the engine\'s figure where the target goes', ph, money(t.target));
  T.eq('the same number on the POs: order value received this quarter, for the orders it takes (Corey, November 18)', await engine(k, { each: 'order', measure: 'booked' }), t.target);
  const row = kt.locator('.kpi-row', { hasText: k.name });
  T.ok((await row.innerText()).indexOf('≥ ' + money(t.target) + ', from the orders') >= 0, 'the row reads the engine\'s target, from the orders');
  await row.locator('[data-help="kpi.name"]', { hasText: k.name }).click();   /* its title went with help (December 8): its key */
  await ed.getByLabel('Total, target').fill('5000');
  await ed.getByLabel('Total, target').press('Tab');
  await ed.getByRole('button', { name: 'Save', exact: true }).click();
  await live.waitFor(async () => (((await broker.get('BIZ-DIV-BD')).doc.kpis || []).find((x) => x.id === k.id) || {}).target === 5000, { timeout: 10000, what: 'the typed target on the broker' });
  T.ok((await row.innerText()).indexOf('≥ $5,000') >= 0 && (await row.innerText()).indexOf('from the orders') < 0, 'typed: the row says the target typed');
  await settled(r);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders: two orders ticked in Execution become a key result\'s milestones; Sales lists it on the order', async () => {
  /* November 10, Patch B (board 4.2): the CTO ticks PO-1038 and PO-1043 on Electrolyzer's Orders tab and makes a key
     result whose steps follow them. Earlier sections move these orders on, so the steps are checked for their
     shape and for following the broker's orders, not for a fixed state. */
  let r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
  await waitText(r, 'PO-1043 · Ridgeline Power');
  let p = r.page;
  const before = r.log.broker.length;
  await p.getByRole('checkbox', { name: 'Tick PO-1038, Ridgeline Power' }).check();
  await p.getByRole('checkbox', { name: 'Tick PO-1043, Ridgeline Power' }).check();
  T.ok(/^2 orders ticked · \$/.test((await p.locator('[data-k="ord-pickbar"]').innerText()).trim()), 'the bar counts them');
  await p.locator('[data-k="ord-pickbar"]').getByRole('button', { name: 'Use in a key result' }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Name').fill('Deliver Ridgeline’s Q4 orders');
  await ed.getByLabel('Name').blur();
  await ed.getByRole('button', { name: 'Create key result' }).click();
  await waitText(r, 'Key result added: 2 milestone steps, one per order.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.keyResults || []).some((k) => k.statement === 'Deliver Ridgeline’s Q4 orders'), { timeout: 10000, what: 'the key result on the broker' });
  const kr = (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.statement === 'Deliver Ridgeline’s Q4 orders');
  const ords = await ordersOn(), o38 = ords.find((o) => o.no === 1038), o43 = ords.find((o) => o.no === 1043);
  T.eq('on the broker: a milestone key result, a step per order, done when it ships complete', [kr.objectiveId, kr.trackingType, kr.creditMode, kr.steps.map((x) => [x.orderId === o38.id || x.orderId === o43.id, x.orderAt, /^\d{4}-\d{2}-\d{2}$/.test(x.due)])],
    ['OBJ-EL-2026Q4-01', 'milestone', 'partial', [[true, 'shipped', true], [true, 'shipped', true]]]);
  const RD = require(path.join(REPO, 'rdcore.js'));
  T.eq('each step\'s completion follows its order on the broker', kr.steps.map((x) => x.completion), kr.steps.map((x) => RD.ordMilestoneCompletion(ords.find((o) => o.id === x.orderId), 'shipped')));
  T.eq('Execution: wrote only its own document', [...new Set(puts(r, before).map((x) => x.path + ' ' + x.status))].sort(), ['/state/EXEC-DIV-EL 200']);
  T.eq('Execution: no errors', clean(r), []);
  await r.close();
  /* Sales: PO-1043 lists the key result; Sales reads it but can't leave it out of Execution's key result */
  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  p = r.page;
  await p.getByRole('button', { name: 'Open PO-1043, Ridgeline Power' }).click();
  const rd = p.locator('aside[aria-label="Editor"] [data-k="ord-readers"]');
  T.ok(/Execution\s+Deliver Ridgeline’s Q4 orders\s+A milestone step, 50%/.test(await rd.innerText()), 'listed under Key results that read it');
  T.eq('Sales can\'t leave it out of Execution\'s key result', await rd.getByRole('button', { name: 'Leave it out of Deliver Ridgeline’s Q4 orders' }).count(), 0);
  await settled(r);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
});

/* November 13 (orders by product type, Patch 1): the catalog's types give orders already added their PO number in the
   new format; Sales adds a membrane order with every field of the sheet kept today; Execution records the technical
   update; Sales records the delivery. Each through the real broker, by clicks */
add('Orders by type: PO numbers, the order sheet’s fields, the technical update and the delivery', async () => {
  await broker.saveAs('portfolio', (d) => { d.products.forEach((p) => { const k = { 'PRD-FC-1': 'membrane', 'PRD-EL-1': 'stack', 'PRD-EL-2': 'system' }[p.id]; if (k) p.kind = k; }); });
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1043 · Ridgeline Power');
  await live.waitFor(async () => (await ordersOn()).every((o) => o.ref), { timeout: 10000, what: 'every order numbered on the broker' });
  T.eq('orders already added take the new format, their number kept', (await ordersOn()).map((o) => o.ref).sort(), ['RID-MEM-1036', 'RID-STK-1038', 'RID-STK-1043', 'SAW-STK-1042', 'TAM-MEM-1041']);
  T.eq('saved once, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Add order' }).click();
  await ed.getByRole('group', { name: 'What’s ordered' }).getByRole('button', { name: /^Membrane/ }).click();
  await ed.getByLabel('Customer', { exact: true }).fill('Bluefin Hydrogen');
  T.eq('a new customer: its code offered', await ed.getByLabel(/^Customer code/).inputValue(), 'BLU');
  await ed.getByLabel(/^Customer code/).fill('BFH');
  await ed.getByLabel('Point of contact').fill('Dana Whitfield');
  await ed.getByLabel('Line 1 product').selectOption('PRD-FC-1');
  await ed.getByLabel('Line 1 quantity').fill('10');
  await ed.getByLabel('Line 1 unit price').fill('120');
  await ed.getByLabel('Line 1 dimensions of each sample length').fill('150');
  await ed.getByLabel('Line 1 dimensions of each sample width').fill('150');
  await ed.getByLabel('Line 1 dimensions of each sample tolerance').fill('1');
  await waitText(r, 'Area each 225 cm²');
  T.eq('worked out from the sizes', (await ed.locator('[data-k="ord-calcs"]').innerText()).replace(/\s+/g, ' ').trim(), 'Worked out Area each 225 cm² Membrane for the order 0.225 m²');
  await ed.getByLabel('Shipping address').fill('Bluefin Hydrogen, Receiving\nAttn: Dana Whitfield');
  await ed.getByLabel(/^Country/).fill('Canada');
  await ed.getByLabel('Order notes').fill('Second round after their October screening.');
  await ed.getByLabel(/^Requirements, from the customer/).fill('10 pieces, 150 × 150 mm.');
  await ed.getByLabel(/^Desired ship date/).fill('2026-11-27');
  T.eq('the PO number, built as Sam filled the sheet', (await ed.locator('[data-k="ord-po"] .ord-ponum').innerText()).replace(/\s+/g, ''), 'BFH-MEM-1044');
  T.eq('the line counts samples', await ed.getByLabel('Line 1 unit', { exact: true }).inputValue(), 'samples');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await waitText(r, 'BFH-MEM-1044 added.');
  await live.waitFor(async () => (await ordersOn()).some((o) => o.ref === 'BFH-MEM-1044'), { timeout: 10000, what: 'BFH-MEM-1044 on the broker' });
  const o = (await ordersOn()).find((x) => x.ref === 'BFH-MEM-1044');
  T.eq('on the broker: the sheet kept today, field by field', [o.no, o.contact, o.shipTo, o.notes, o.customerReqs, o.lines[0].kind, o.lines[0].unit, o.lines[0].spec],
    [1044, { name: 'Dana Whitfield' }, { address: 'Bluefin Hydrogen, Receiving\nAttn: Dana Whitfield', country: 'Canada' }, 'Second round after their October screening.', '10 pieces, 150 × 150 mm.', 'membrane', 'samples', { size: { L: 150, W: 150, tol: 1 } }]);
  T.eq('and its customer’s code, and its samples named CT-1 thru CT-10 (November 19) with the count kept', [(await broker.get('orders')).doc.numbering.customers['bluefin hydrogen'], o.lines[0].made],
    [{ name: 'Bluefin Hydrogen', code: 'BFH', sn: 10 }, { names: 'CT-1 thru CT-10' }]);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders', { hubSession: LEAD });
  await waitText(r, 'RID-STK-1038 · Ridgeline Power');
  await r.page.getByRole('button', { name: 'Open RID-STK-1038, Ridgeline Power' }).click();
  const ex = r.page.locator('aside[aria-label="Editor"]');
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  await ex.getByLabel('Stack serial numbers').fill('T25-R5-0038 to -0041');
  await ex.getByLabel('Cells per stack, as built').fill('10');
  await ex.getByLabel('Height as built, mm').fill('821.2');
  await ex.getByLabel('Notes on the build').fill('All four passed the leak test.');
  await ex.getByLabel(/^Factory test passed/).fill('2026-10-12');
  await ex.getByLabel(/^Ship date/).fill('2026-10-13');
  await ex.getByLabel(/^Exporter ref/).fill('EXP-26-0398');
  await ex.getByLabel('Carrier', { exact: true }).fill('Freight, crated');
  T.eq('what saving marks', await ex.locator('[data-k="ord-updsays"]').innerText(), 'Saving marks Built and tested on Oct 12 and Shipped on Oct 13.');
  await ex.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await waitText(r, 'Technical update saved.');
  await live.waitFor(async () => ((await ordersOn()).find((y) => y.no === 1038).shipments || []).length > 0, { timeout: 10000, what: 'the shipment on the broker' });
  const b = (await ordersOn()).find((y) => y.no === 1038);
  T.eq('on the broker: what was made, Built and tested done, shipped with the exporter ref', [b.lines[0].made.names, b.lines[0].made.proc, b.lines[0].made.dims, b.steps[2].doneOn != null, b.shipments.map((x) => x.exporterRef)],
    ['T25-R5-0038 to -0041', { cells: 10 }, { height: { H: 821.2 } }, true, ['EXP-26-0398']]);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1038 · Ridgeline Power');
  await r.page.getByRole('button', { name: 'Open RID-STK-1038, Ridgeline Power' }).click();
  const sl = r.page.locator('aside[aria-label="Editor"]');
  await sl.locator('[data-k^="st-deliver"]').getByRole('button', { name: 'Record delivery' }).click();
  T.ok((await sl.locator('[data-k="ord-shipped"]').innerText()).includes('Exporter ref EXP-26-0398 · T25-R5-0038 to -0041'), 'what shipped, from the technical update');
  await sl.getByLabel('Received by', { exact: true }).fill('Jordan Alvarez, Ridgeline Power');
  await sl.getByRole('group', { name: 'Shock and tilt indicators' }).getByRole('button', { name: 'Not tripped' }).click();
  await sl.getByRole('group', { name: 'The customer' }).getByRole('button', { name: 'Accepts with notes' }).click();
  await sl.getByLabel(/^Notes/).fill('One crate’s tilt label was loose.');
  await sl.locator('.sh-foot').getByRole('button', { name: 'Record delivery' }).click();
  await waitText(r, 'Delivery recorded.');
  await live.waitFor(async () => !!(await ordersOn()).find((y) => y.no === 1038).acceptance, { timeout: 10000, what: 'the delivery on the broker' });
  const c = (await ordersOn()).find((y) => y.no === 1038);
  T.eq('on the broker: received by, the condition, the indicators and the acceptance', [c.acceptance.name, c.acceptance.condition, c.acceptance.indicators, c.acceptance.verdict, c.acceptance.note],
    ['Jordan Alvarez, Ridgeline Power', 'good', 'ok', 'notes', 'One crate’s tilt label was loose.']);
  T.eq('Sales: no errors', clean(r), []);
  await r.close();
});
/* Patch 2 (November 13): each type's spec, the values worked out from it, the checks it makes, how it ships */
add('Orders by type, Patch 2: a stack’s spec, its checks and how it ships on the broker; Execution answers from the spec and sees each result', async () => {
  await broker.saveAs('portfolio', (d) => { d.products.forEach((p) => { const k = { 'PRD-FC-1': 'membrane', 'PRD-EL-1': 'stack', 'PRD-EL-2': 'system' }[p.id]; if (k) p.kind = k; }); });
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1043 · Ridgeline Power');
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Add order' }).click();
  await ed.getByLabel('Customer', { exact: true }).fill('Ridgeline Power');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 quantity').fill('2');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  T.eq('needed and not given yet', await ed.locator('[data-k="ord-missing"]').innerText(), 'Still to give: cells, active area, current density, rated power and H₂ outlet pressure. Technical needs them to build it.');
  for (const [l, v] of [['Line 1 cells', '22'], ['Line 1 active area', '300'], ['Line 1 current density', '2'], ['Line 1 rated power', '25'], ['Line 1 cell voltage', '1.9'], ['Line 1 H₂ outlet pressure', '30'],
    ['Line 1 height', '820'], ['Line 1 height tolerance', '3'], ['Line 1 runs per stack', '3'], ['Line 1 leak test at', '42'], ['Line 1 process ports', 'Per drawing ICD-T25 rev B']]) await ed.getByLabel(l, { exact: true }).fill(v);
  await ed.getByRole('group', { name: 'Line 1 pressure' }).getByRole('button', { name: 'Balanced' }).click();
  await ed.getByLabel('Line 1 thermocouples at the inlet and outlet', { exact: true }).check();
  await ed.getByRole('group', { name: 'Line 1 preserved' }).getByRole('button', { name: 'Wet, DI water' }).click();
  T.eq('worked out as Sam types: the current, the hydrogen and the power at the voltage limit', (await ed.locator('[data-k="ord-calcs"]').innerText()).replace(/\s+/g, ' ').trim(),
    'Worked out Rated current 600 A Hydrogen made 11.91 kg/day at rated current, all current to hydrogen Power at the voltage limit 25.08 kW');
  T.eq('nothing still to give', await ed.locator('[data-k="ord-missing"]').count(), 0);
  const ckRows = () => ed.locator('[data-k="ord-checks"] tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('input').checked, tr.cells[1].innerText.trim(), tr.cells[2].querySelector('span > span').innerText.trim(), tr.cells[3].innerText.trim()]));
  T.eq('the checks from the spec, each ticked', await ckRows(), [[true, 'Sample count', 'Factory test runs', '3 per unit'], [true, 'KPI', 'Stack power at rated current', '≥ 25 kW'], [true, 'KPI', 'Cell voltage at 2 A/cm²', '≤ 1.9 V'],
    [true, 'KPI', 'H₂ outlet pressure', '≥ 30 bar'], [true, 'Dimension', 'Stack height', '820 ± 3 mm'], [true, 'Pass or fail', 'Leak test at 42 bar', 'Pass'], [true, 'Document', 'Factory test report', 'Attached']]);
  await ed.getByLabel('Check Leak test at 42 bar', { exact: true }).uncheck();
  T.eq('unticked, it stays listed', [(await ckRows())[5][0], await ed.locator('[data-k="ord-checks"] tbody tr.off').count(), await ed.locator('[data-k="ord-checksays"]').innerText()],
    [false, 1, '6 checks made from the spec. Each ticked one becomes a target in Execution, as the requirements typed below do.']);
  await ed.getByLabel(/^Desired ship date/).fill('2026-12-18');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await waitText(r, 'RID-STK-1044 added.');
  await live.waitFor(async () => (await ordersOn()).some((o) => o.ref === 'RID-STK-1044'), { timeout: 10000, what: 'RID-STK-1044 on the broker' });
  let o = (await ordersOn()).find((x) => x.ref === 'RID-STK-1044');
  const L = o.lines[0], LID = (x) => String(x || '').split(L.id).join('L');
  T.eq('on the broker: the line’s type, its spec, how it ships and the check unticked', [L.kind, Object.keys(L.spec).sort(), L.spec.cells, L.spec.height, L.spec.pmode, L.spec.tc, L.spec.ports, L.ships, L.unchecked],
    ['stack', ['active', 'cellV', 'cells', 'height', 'j', 'leakBar', 'pmode', 'ports', 'power', 'pressure', 'runs', 'tc'], { V: 22 }, { H: 820, tol: 3 }, 'bal', true, 'Per drawing ICD-T25 rev B', { preserve: 'wet' }, ['leak']]);
  T.eq('its checks are its requirements, each from the line’s spec, by a lasting id', o.requirements.map((q) => [LID(q.id), q.name, q.fromSpec.key, LID(q.sampleId)]), [
    ['rs-L-runs', 'Factory test runs', 'runs', ''], ['rs-L-power', 'Stack power at rated current', 'power', 'rs-L-runs'], ['rs-L-cellV', 'Cell voltage at 2 A/cm²', 'cellV', 'rs-L-runs'],
    ['rs-L-pressure', 'H₂ outlet pressure', 'pressure', ''], ['rs-L-height', 'Stack height', 'height', ''], ['rs-L-fat', 'Factory test report', 'fat', '']]);
  T.eq('on the model’s catalog spec', !!o.offCatalog, false);
  await p.getByRole('button', { name: 'Open RID-STK-1044, Ridgeline Power' }).click();
  T.eq('the order sheet shows its spec, what’s worked out and how it ships', await ed.locator('[data-k="ord-ospec"] .kv > .k').allInnerTexts(), ['Rating', 'Dimensions', 'Interfaces', 'Factory test', 'Worked out', 'Ships as']);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders');
  await waitText(r, 'RID-STK-1044 · Ridgeline Power');
  await r.page.getByRole('button', { name: 'Open RID-STK-1044, Ridgeline Power' }).click();
  const ex = r.page.locator('aside[aria-label="Editor"]');
  await ex.locator('[data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  T.eq('what Sales sent: the line’s spec, a line per group, and how it ships', await ex.locator('[data-k="ord-alines"] .sub').allInnerTexts(), [
    'Rating: 22 cells; Active area 300 cm²; Current density 2 A/cm²; Rated power 25 kW; Cell voltage at rated current at most 1.9 V; H₂ outlet pressure 30 bar; Balanced pressure', 'Dimensions: Height 820 ± 3 mm',
    'Interfaces: Process ports: Per drawing ICD-T25 rev B; Thermocouples at the inlet and outlet', 'Factory test: 3 runs per stack; Leak test at 42 bar', 'Ships as: Wet, DI water; Crated with shock and tilt indicators']);
  await ex.getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'with 5 targets in Execution.');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).filter((k) => k.orderId === o.id).length === 5, { timeout: 10000, what: 'the targets on the broker' });
  const kp = (await broker.get('EXEC-DIV-EL')).doc.kpis.filter((k) => k.orderId === o.id);
  T.eq('on the broker: a target for each ticked check that is read, bound to its requirement’s id; the runs are their sample', kp.map((k) => [LID(k.orderReqId), k.name]),
    [['rs-L-power', 'Stack power at rated current'], ['rs-L-cellV', 'Cell voltage at 2 A/cm²'], ['rs-L-pressure', 'H₂ outlet pressure'], ['rs-L-height', 'Stack height'], ['rs-L-fat', 'Factory test report']]);
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  const results = (box) => box.locator('[data-k="ord-results"] tbody tr').evaluateAll((trs) => trs.map((tr) => Array.from(tr.cells).map((c) => c.innerText.trim())));
  T.eq('the technical update: each requirement with its result, none read yet', await results(ex), [['Stack power at rated current', 'At least 25 kW', 'No reading', 'Waits'], ['Cell voltage at 2 A/cm²', 'At most 1.9 V', 'No reading', 'Waits'],
    ['H₂ outlet pressure', 'At least 30 bar', 'No reading', 'Waits'], ['Stack height', '817 to 823 mm', 'No reading', 'Waits'], ['Factory test report', 'Pass', 'No reading', 'Waits']]);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution, answering: no errors', clean(r), []);
  await r.close();

  /* a reading typed in Record readings: its result shows on the technical update */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01');
  await waitText(r, 'Loaded Electrolyzer.');
  await r.page.getByRole('button', { name: 'Record readings' }).first().click();
  const rs = r.page.locator('aside[aria-label="Editor"]');
  await rs.getByRole('button', { name: 'Post a reading for H₂ outlet pressure' }).click();
  await rs.getByLabel('New value for H₂ outlet pressure').fill('31');
  await rs.getByLabel('New value for H₂ outlet pressure').press('Enter');
  const kP = kp.find((k) => LID(k.orderReqId) === 'rs-L-pressure');
  await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).some((u) => u.kpiId === kP.id), { timeout: 10000, what: 'the reading on the broker' });
  await rs.getByRole('button', { name: 'Close', exact: true }).first().click();
  await r.page.getByRole('button', { name: 'Orders', exact: true }).click();
  await r.page.getByRole('button', { name: 'Open RID-STK-1044, Ridgeline Power' }).click();
  await rs.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  T.eq('the reading’s result, read from its target', (await results(rs))[2], ['H₂ outlet pressure', 'At least 30 bar', '31 bar', 'Met']);
  T.eq('Execution, readings: no errors', clean(r), []);
  await r.close();

  /* Sales changes the spec after the agreement: off the model's catalog now; agreement reopens */
  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1044 · Ridgeline Power');
  await r.page.getByRole('button', { name: 'Open RID-STK-1044, Ridgeline Power' }).click();
  const sl = r.page.locator('aside[aria-label="Editor"]');
  await sl.getByRole('button', { name: 'Change order' }).click();
  await sl.getByLabel('Line 1 rated power', { exact: true }).fill('26');
  T.eq('Sam is told before saving', await sl.locator('.sh-foot .sub').innerText(), 'This change reopens Technical agreement: technical answers again. The earlier answer stays in the history.');
  await sl.locator('.sh-foot').getByRole('button', { name: 'Save changes' }).click();
  await waitText(r, 'RID-STK-1044 changed. Technical agreement reopened.');
  await live.waitFor(async () => { const x = (await ordersOn()).find((y) => y.ref === 'RID-STK-1044'); return !!x && !x.agreement; }, { timeout: 10000, what: 'the change on the broker' });
  o = (await ordersOn()).find((y) => y.ref === 'RID-STK-1044');
  T.eq('on the broker: off the model’s catalog now, the power check follows, the agreement in the history', [o.offCatalog, o.requirements.find((q) => q.fromSpec && q.fromSpec.key === 'power').target, o.pastAgreements.length, o.history.slice(-1)[0].what],
    [true, 26, 1, 'Changed: type or spec. Technical agreement reopened']);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales, changing: no errors', clean(r), []);
  await r.close();
});
/* Patch 3 (November 13): a system's payment schedule, each milestone its own invoice (30% with the order, 60% on
   shipping, 10% at site acceptance); factory acceptance, installed and site acceptance as steps. The broker's Orders
   document is from before Patch 3: the first save carries the System process in, once */
add('Orders by type, Patch 3: a system on System with site acceptance, its schedule, each invoice and payment; technical records the site steps', async () => {
  await broker.saveAs('portfolio', (d) => { d.products.forEach((p) => { const k = { 'PRD-FC-1': 'membrane', 'PRD-EL-1': 'stack', 'PRD-EL-2': 'system' }[p.id]; if (k) p.kind = k; }); });
  const n0 = new Date(), today = Math.round((Date.UTC(n0.getFullYear(), n0.getMonth(), n0.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);   // the page's own day (kit/core.js liveToday)
  const iso = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);
  const sysOn = async () => (await ordersOn()).find((x) => x.ref === 'SAW-SYS-1044');
  const stepOf = (o, id) => o.steps.find((x) => x.id === id) || {};
  let r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1043 · Ridgeline Power');
  await live.waitFor(async () => !!(await broker.get('orders')).doc.processes.system, { timeout: 10000, what: 'the System process on the broker' });
  let od = (await broker.get('orders')).doc;
  T.eq('the Orders document from before Patch 3 takes the System process with its first save, once', [Object.keys(od.processes).sort(), od.seeded, od.processes.system.steps.map((x) => x.id), od.processes.system.pay.map((m) => m.share + '@' + m.at)],
    [['built-to-order', 'from-stock', 'system'], { system: true }, ['po', 'agree', 'build', 'fat', 'ship', 'deliver', 'install', 'sat', 'pay'], ['30@po', '60@ship', '10@sat']]);
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Add order' }).click();
  await ed.getByLabel('Customer', { exact: true }).fill('Sawtooth H2 Hub');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-2');
  await ed.getByLabel('Line 1 quantity').fill('1');
  await ed.getByLabel('Line 1 unit price').fill('690000');
  await ed.getByLabel(/^Desired ship date/).fill(iso(today + 60));
  await ed.getByLabel(/^Delivered by/).selectOption('OBJ-EL-2026Q4-01');
  T.eq('the Tera system follows Built to order until Planning changes it: one invoice, as before', [await ed.getByLabel(/^Order process/).inputValue(), await ed.locator('[data-k="ord-payone"]').innerText()],
    ['built-to-order', 'One invoice, recorded at Invoiced, due Net 30.']);
  await ed.getByLabel(/^Order process/).selectOption('system');
  const payRows = () => ed.locator('[data-k="ord-pay"] tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('select').value, tr.querySelector('input').value, tr.cells[2].innerText.trim()]));
  T.eq('System with site acceptance: its schedule, 30/60/10 of $690,000', await payRows(), [['po', '30', '$207,000'], ['ship', '60', '$414,000'], ['sat', '10', '$69,000']]);
  await ed.getByLabel('Milestone 1 share', { exact: true }).fill('20');
  await waitText(r, 'In all 90% · $690,000');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  T.eq('not added until the shares add up to 100%', await ed.getByRole('alert').innerText(), 'The milestones add up to 90%; they must add up to 100%.');
  await ed.getByLabel('Milestone 2 share', { exact: true }).fill('70');
  T.eq('they do now', [await ed.locator('[data-k="ord-paytotal"]').innerText(), (await payRows()).map((x) => x[2])], ['In all 100% · $690,000', ['$138,000', '$483,000', '$69,000']]);
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await waitText(r, 'SAW-SYS-1044 added.');
  await live.waitFor(async () => !!(await sysOn()), { timeout: 10000, what: 'SAW-SYS-1044 on the broker' });
  let o = await sysOn();
  T.eq('on the broker: on System with site acceptance, its schedule by milestone, no single invoice', [o.processId, o.payPlan.map((m) => [m.id, m.share, m.at]), o.steps.map((x) => x.id), o.deliveringObjectiveId, !!o.invoice],
    ['system', [['m-po', 20, 'po'], ['m-ship', 70, 'ship'], ['m-sat', 10, 'sat']], ['po', 'agree', 'build', 'fat', 'ship', 'deliver', 'install', 'sat', 'pay'], 'OBJ-EL-2026Q4-01', false]);
  await p.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  const PL = ['pl-name', 'pl-amt', 'pl-sent', 'pl-due', 'pl-st'];
  const plan = () => ed.locator('[data-k="ord-plan"] .ord-st').evaluateAll((rs, ks) => rs.map((x) => ks.map((k) => x.querySelector('[data-k="' + k + '"]').innerText.trim().replace(/\s+/g, ' '))), PL);
  const pl = await plan();
  T.eq('the order sheet: each milestone, its amount and status', pl.map((x) => [x[0], x[1], x[4]]), [['20% with the order', '$138,000', 'Not sent'], ['70% on shipping', '$483,000', 'Not sent'], ['10% at site acceptance', '$69,000', 'Not sent']]);
  T.ok(pl[0][2] === 'To record' && /^Once Shipped is done, about /.test(pl[1][2]) && /^Once Site acceptance is done, about /.test(pl[2][2]), 'the deposit’s invoice to record now; the others once their step is done: ' + pl.map((x) => x[2]).join(' | '));
  await ed.getByRole('button', { name: 'Record invoice for 20% with the order' }).click();
  T.eq('the invoice sheet: the milestone and its amount', [await ed.locator('.sh-title h2').innerText(), await ed.getByLabel(/^Amount/).inputValue()], ['Record invoice: SAW-SYS-1044 · 20% with the order', '138000']);
  await ed.getByLabel('Invoice', { exact: true }).fill('INV-2026-201');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Record invoice' }).click();
  await waitText(r, 'Invoice recorded.');
  if (!(await ed.locator('[data-k="ord-plan"]').count())) await p.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  await ed.getByRole('button', { name: 'Record payment on INV-2026-201' }).click();
  T.eq('the payment sheet: the invoice it pays, what is left on it', [await ed.getByLabel(/^Invoice/).locator('option').allInnerTexts(), await ed.locator('[data-k="ord-paysays"]').innerText()],
    [['INV-2026-201 · 20% with the order · $138,000 left'], 'This covers INV-2026-201.']);
  await ed.getByLabel(/^Amount/).fill('100000');
  await ed.getByLabel('Reference', { exact: true }).fill('ACH 55120');
  await waitText(r, 'A smaller amount leaves $38,000 on INV-2026-201.');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Record payment' }).click();
  await waitText(r, 'Payment recorded. $38,000 left on INV-2026-201.');
  await live.waitFor(async () => ((await sysOn()).payments || []).length > 0, { timeout: 10000, what: 'the payment on the broker' });
  o = await sysOn();
  T.eq('on the broker: the invoice on its milestone, the payment naming it', [o.payPlan[0].invoice.number, o.payPlan[0].invoice.amount, o.payPlan[0].invoice.on, o.payments.map((x) => [x.amount, x.invoiceId, x.ref]), o.payPlan.slice(1).map((m) => !!m.invoice)],
    ['INV-2026-201', 138000, today, [[100000, 'm-po', 'ACH 55120']], [false, false]]);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales: no errors', clean(r), []);
  await r.close();

  /* Execution agrees: a system with no spec given checks its factory acceptance test and its documents, each a
     target; Factory acceptance carries them, so the technical update marks it once they are met */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders', { hubSession: LEAD });
  await waitText(r, 'SAW-SYS-1044 · Sawtooth H2 Hub');
  await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  let ex = r.page.locator('aside[aria-label="Editor"]');
  await ex.locator('[data-k="ord-agree"]').getByRole('button', { name: 'Answer' }).click();
  await ex.getByRole('button', { name: 'Record agreement' }).click();
  await waitText(r, 'Agreement recorded.');
  const kpsOf = async () => ((await broker.get('EXEC-DIV-EL')).doc.kpis || []).filter((k) => k.orderId === o.id);
  await live.waitFor(async () => !!(await sysOn()).agreement && (await kpsOf()).length === 2, { timeout: 10000, what: 'the agreement and its targets on the broker' });
  const kp = await kpsOf();
  T.eq('on the broker: a target for each check', kp.map((k) => k.name), ['Factory acceptance test', 'P&ID, electrical drawings and O&M manual']);
  if (!(await ex.locator('[data-k="ord-upd"]').count())) await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  const site = () => ex.locator('[data-k="ord-updsite"] .fld').evaluateAll((fs) => fs.map((f) => f.innerText.trim().replace(/\s+/g, ' ')));
  const finHint = () => ex.locator('label.fld').filter({ hasText: 'Factory acceptance passed' }).locator('.hint').innerText();
  T.eq('one date marks the steps before shipping; on site, technical’s own steps after it', [await ex.getByLabel(/^Factory acceptance passed/).count(), await site()],
    [1, ['Installed Marks Installed once the order reaches it.', 'Site acceptance passed Marks Site acceptance once the order reaches it.']]);
  await ex.getByLabel(/^Factory acceptance passed/).fill(iso(today));
  T.eq('Factory acceptance carries the targets: it waits for them', [await finHint(), await ex.locator('[data-k="ord-updsays"]').innerText()],
    ['Factory acceptance waits: 0 of 2 targets met. Mark it from its step with a note.', 'Saving records what was made. It marks no step yet.']);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution, agreeing: no errors', clean(r), []);
  await r.close();

  /* the factory acceptance test passed and the documents attached, in Record readings */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01', { hubSession: LEAD });
  await waitText(r, 'Loaded Electrolyzer.');
  await r.page.getByRole('button', { name: 'Record readings' }).first().click();
  ex = r.page.locator('aside[aria-label="Editor"]');
  for (const k of kp) {
    await ex.getByRole('button', { name: 'Post a reading for ' + k.name }).click();
    await ex.getByLabel('New value for ' + k.name).fill('1');
    await ex.getByLabel('New value for ' + k.name).press('Enter');
  }
  await live.waitFor(async () => { const u = (await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []; return kp.every((k) => u.some((x) => x.kpiId === k.id)); }, { timeout: 10000, what: 'the readings on the broker' });
  await waitText(r, 'SAW-SYS-1044: Factory acceptance is done on the order.');
  await live.waitFor(async () => stepOf(await sysOn(), 'build').doneOn != null, { timeout: 10000, what: 'Factory acceptance and Built on the broker' });
  o = await sysOn();
  const gatesOf = async () => ((await broker.get('EXEC-DIV-EL')).doc.stageGates || []).filter((g) => g.orderId === o.id && (g.orderStepId === 'build' || g.orderStepId === 'fat')).map((g) => [g.orderStepId, g.actualDate]);
  T.eq('its targets met, Factory acceptance passes its gate: done on the order, Built with it, and Built’s gate follows', [stepOf(o, 'fat').doneOn, stepOf(o, 'fat').via, stepOf(o, 'build').doneOn, stepOf(o, 'build').via, await gatesOf()],
    [today, 'gate', today, 'gate', [['build', today], ['fat', today]]]);
  await ex.getByRole('button', { name: 'Close', exact: true }).first().click();
  await r.page.getByRole('button', { name: 'Orders', exact: true }).click();
  await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  const fd = (await ex.locator('[data-k="ord-findone"]').innerText()).replace(/\s+/g, ' ');
  T.ok(/^Factory acceptance passed Done \w+ \d+(, \d{4})? by Toru Hayashi$/.test(fd) && !(await ex.getByLabel(/^Factory acceptance passed/).count()), 'both done by their gates: said, no date to give; the update ships it: ' + fd);
  await ex.getByLabel(/^Ship date/).fill(iso(today));
  await ex.getByLabel('Carrier', { exact: true }).fill('Flatbed, tarped');
  await ex.getByLabel('Installed', { exact: true }).fill(iso(today));
  const says1 = await ex.locator('[data-k="ord-updsays"]').innerText();
  T.ok(/^Saving marks Shipped on \w+ \d+(, \d{4})?\.$/.test(says1), 'what saving marks: not Installed, which waits for the receipt at site: ' + says1);
  await ex.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await waitText(r, 'Technical update saved.');
  T.ok(await has(r, 'Technical update saved. Shipped; Sales is asked to confirm delivery.'), 'saved: shipped');
  await live.waitFor(async () => ((await sysOn()).shipments || []).length > 0, { timeout: 10000, what: 'the shipment on the broker' });
  o = await sysOn();
  T.eq('on the broker: shipped; Installed not yet', [o.shipments.map((x) => [x.on, x.carrier]), stepOf(o, 'install').doneOn == null], [[[today, 'Flatbed, tarped']], true]);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution: no errors', clean(r), []);
  await r.close();

  /* Sales records the receipt at site; Installed and Site acceptance are technical's, shown read-only */
  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'SAW-SYS-1044 · Sawtooth H2 Hub');
  await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  let sl = r.page.locator('aside[aria-label="Editor"]');
  const plan2 = () => sl.locator('[data-k="ord-plan"] .ord-st').evaluateAll((rs, ks) => rs.map((x) => ks.map((k) => x.querySelector('[data-k="' + k + '"]').innerText.trim().replace(/\s+/g, ' '))), ['pl-name', 'pl-sent', 'pl-st']);
  T.eq('shipped: the second invoice is Sam’s to record; the third waits', (await plan2()).map((x) => [x[0], x[1] === 'To record']), [['20% with the order', false], ['70% on shipping', true], ['10% at site acceptance', false]]);
  T.eq('Installed and Site acceptance are technical’s: no action for Sales', [await sl.locator('[data-k^="st-install"]').count(), await sl.locator('[data-k^="st-install"] button, [data-k^="st-sat"] button').count()], [1, 0]);
  await sl.locator('[data-k^="st-deliver"]').getByRole('button', { name: 'Record delivery' }).click();
  T.eq('the receipt at site, then technical’s steps and the invoice they send', [await sl.getByLabel('Date received at site', { exact: true }).inputValue(), await sl.locator('[data-k="ord-verdict"]').innerText(), await sl.locator('[data-k="ord-sitenote"]').innerText()],
    [iso(today), 'Saving marks Received at site; Installed is next.', 'Then technical records Installed and Site acceptance in the technical update; 10% of the order is invoiced at site acceptance.']);
  await sl.getByLabel('Received by', { exact: true }).fill('Avery Chen, Sawtooth H2 Hub');
  await sl.getByRole('group', { name: 'Shock and tilt indicators' }).getByRole('button', { name: 'Not tripped' }).click();
  await sl.locator('.sh-foot').getByRole('button', { name: 'Record delivery' }).click();
  await waitText(r, 'Delivery recorded.');
  await live.waitFor(async () => !!(await sysOn()).acceptance, { timeout: 10000, what: 'the receipt on the broker' });
  o = await sysOn();
  T.eq('on the broker: received at site, accepted', [o.acceptance.on, o.acceptance.name, o.acceptance.verdict, o.acceptance.indicators, stepOf(o, 'install').doneOn == null], [today, 'Avery Chen, Sawtooth H2 Hub', 'accepts', 'ok', true]);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales, receipt: no errors', clean(r), []);
  await r.close();

  /* Execution records Installed and Site acceptance in its technical update */
  r = await page(FILES.execution + '?objective=OBJ-EL-2026Q4-01&tab=orders', { hubSession: LEAD });
  await waitText(r, 'SAW-SYS-1044 · Sawtooth H2 Hub');
  await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  ex = r.page.locator('aside[aria-label="Editor"]');
  await ex.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Change the update' }).click();
  await ex.getByLabel('Installed', { exact: true }).fill(iso(today));
  await ex.getByLabel('Site acceptance passed', { exact: true }).fill(iso(today));
  const says2 = await ex.locator('[data-k="ord-updsays"]').innerText();
  T.ok(/^Saving marks Installed on \w+ \d+(, \d{4})? and Site acceptance on \w+ \d+(, \d{4})?\.$/.test(says2), 'now both, in turn: ' + says2);
  await ex.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await waitText(r, 'Technical update saved.');
  await live.waitFor(async () => stepOf(await sysOn(), 'sat').doneOn != null, { timeout: 10000, what: 'site acceptance on the broker' });
  o = await sysOn();
  T.eq('on the broker: Installed and Site acceptance done, by Toru', [stepOf(o, 'install').doneOn, stepOf(o, 'sat').doneOn, stepOf(o, 'sat').doneBy], [today, today, LEAD.email]);
  T.ok(stateWrites(r).every((x) => WRITES.execution(x.path)), 'Execution writes only what it may');
  T.eq('Execution, on site: no errors', clean(r), []);
  await r.close();

  /* Sales: each invoice is ready once its step is done */
  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'SAW-SYS-1044 · Sawtooth H2 Hub');
  await r.page.getByRole('button', { name: 'Open SAW-SYS-1044, Sawtooth H2 Hub' }).click();
  sl = r.page.locator('aside[aria-label="Editor"]');
  T.eq('site acceptance done: the last invoice is Sam’s to record too', (await plan2()).map((x) => [x[0], x[1] === 'To record']), [['20% with the order', false], ['70% on shipping', true], ['10% at site acceptance', true]]);
  T.eq('and both can be recorded', await sl.getByRole('button', { name: /^Record invoice for / }).evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label'))), ['Record invoice for 70% on shipping', 'Record invoice for 10% at site acceptance']);
  T.eq('Sales, last: no errors', clean(r), []);
  await r.close();
});
/* ---------------------------------------------------------------------------------------------- the Orders app */
/* November 15 (row 6 of the orders canvas): every order in one app, over the same Orders document; a row's menu offers
   the person's own steps and saves through the real broker; money for Sales and leaders only */
add('Orders app: the overview and the table; Erin ships from a row; Sam adds an order; Priya sees no money', async () => {
  let r = await page(FILES.orders);
  await waitText(r, 'Needs attention');
  T.ok(await has(r, '$303,300'), 'the CTO: what was ordered in the last 12 months');
  T.ok(await has(r, 'No type yet'), 'the sample’s orders have no type yet');
  await r.page.getByRole('navigation', { name: 'Orders pages' }).getByRole('button', { name: /^Ordered and shipped/ }).click();
  await waitText(r, '5 orders, newest first');
  await r.page.getByRole('button', { name: 'Export CSV' }).click();
  const href = await r.page.locator('[data-k="oa-download"]').getAttribute('href');
  T.ok(/^data:text\/csv;charset=utf-8,/.test(href) && decodeURIComponent(href.split(',')[1]).indexOf('Unit price') > 0, 'Export CSV: a spreadsheet with prices, for the CTO');
  T.eq('the CTO: nothing written', stateWrites(r).length, 0);
  T.eq('the CTO: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.orders + '?view=table', { hubSession: { email: 'erin@celadyne.com', orgRole: 'lead' } });
  await waitText(r, '5 orders, newest first');
  await r.page.getByRole('button', { name: 'Actions for PO-1041' }).click();
  /* a lead may add an order (with no objective, November 18), so Order again is on her menu too */
  T.eq('Erin’s menu: her steps, Order again, and the links', await r.page.locator('[data-k="oa-menu"] [role="menuitem"]').evaluateAll((xs) => xs.map((x) => x.textContent.trim())),
    ['Open the order', 'Record shipment20 left to ship', 'Technical update', 'Order again', 'Open in Sales', 'Open in Execution']);
  await r.page.getByRole('menuitem', { name: /^Record shipment/ }).click();
  await r.page.locator('aside[aria-label="Editor"]').getByLabel('Carrier').fill('UPS');
  await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'Record shipment' }).click();
  await live.waitFor(async () => ((await ordersOn()).find((o) => o.no === 1041) || {}).shipments.length === 2, { timeout: 10000, what: 'the second shipment of PO-1041 on the broker' });
  T.eq('Erin: one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  await waitText(r, '40 of 40 m²');
  T.ok(stateWrites(r).every((x) => WRITES.orders(x.path)), 'Orders writes only what it may');
  T.eq('Erin: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.orders, { hubSession: SAM });
  await waitText(r, 'Needs attention');
  await r.page.getByRole('button', { name: 'Add order' }).click();
  const ed = r.page.locator('aside[aria-label="Editor"]');
  T.eq('who takes it: Sam’s objective, picked', await ed.getByLabel('Taken by, in Sales').inputValue(), 'OBJ-BD-2026Q4-01');
  await ed.getByLabel('Customer', { exact: true }).fill('Kestrel Fuel Systems');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 model').selectOption('MDL-EL-1-1');
  await ed.getByLabel('Line 1 quantity').fill('1');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel(/^Desired ship date/).fill('2027-02-26');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.no === 1044 && o.customer === 'Kestrel Fuel Systems'), { timeout: 10000, what: 'PO-1044 on the broker' });
  const o = (await ordersOn()).find((x) => x.no === 1044);
  T.eq('on the broker, taken by Sales and delivered by Electrolyzer', [o.salesObjectiveId, o.deliveringObjectiveId, o.createdBy], ['OBJ-BD-2026Q4-01', 'OBJ-EL-2026Q4-01', 'sam@celadyne.com']);
  T.eq('Sam: one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('Sam: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.orders + '?order=PO-1043', { hubSession: PRIYA });
  await waitText(r, 'PO-1043 · Ridgeline Power');
  await r.page.waitForTimeout(500);
  const text = await r.text();
  T.eq('Priya: the order opens from its link, and no dollar anywhere', [(text.match(/\$[\d,]+/g) || []).length, await has(r, 'Add order')], [0, false]);
  T.eq('Priya: nothing written', stateWrites(r).length, 0);
  T.eq('Priya: no errors', clean(r), []);
  await r.close();
});

add('Orders app: Import CSV, a file picked in the browser; its order with no objective, its history and its technical update on the broker', async () => {
  const r = await page(FILES.orders + '?view=table');   // the CTO
  await waitText(r, '5 orders, newest first');
  await r.page.getByRole('button', { name: 'Import CSV' }).click();
  const ed = r.page.locator('aside[aria-label="Editor"]');
  const csv = 'PO number,Customer,Order date,Product,Quantity,Unit price,Shipped,Shipped on,Exporter ref,Delivered on,Invoice,Invoiced on,Paid on,Finished on,Number made,Serial numbers,Production notes\r\n' +
    'X-1,Basin Hydrogen,3/2/2026,PRD-EL-1,1,"$93,000",1,3/20/2026,EX-12,3/24/2026,INV-9,3/25/2026,4/20/2026,3/18/2026,1,SN-0042,"Leak test at 30 bar, passed first time"\r\n';
  await ed.locator('input[type="file"]').setInputFiles({ name: 'old-orders.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿' + csv, 'utf8') });
  await waitText(r, '1 order to add, 1 line');
  T.ok(await has(r, 'old-orders.csv: 1 row under its header, 17 columns'), 'the file read in the browser');
  T.ok(await has(r, '4 columns read: what was made, how, and when it was finished.'), 'the technical update’s columns read');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Import 1 order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.importedAs === 'X-1'), { timeout: 10000, what: 'the imported order on the broker' });
  const o = (await ordersOn()).find((x) => x.importedAs === 'X-1');
  T.eq('on the broker: no objective, its shipment, delivery, invoice and payment', [o.customer, o.salesObjectiveId, o.deliveringObjectiveId, o.shipments.length, !!o.acceptance, o.invoice && [o.invoice.number, o.invoice.amount], o.payments.length, o.createdBy],
    ['Basin Hydrogen', '', '', 1, true, ['INV-9', 93000], 1, 'corey@celadyne.com']);
  const lm = o.lines[0].made || {};
  T.eq('and its technical update: the finished date, the line’s count, serial number and notes, the exporter ref', [o.made && o.made.finishedOn != null, lm.count, lm.names, lm.notes, o.shipments[0].exporterRef],
    [true, 1, 'SN-0042', 'Leak test at 30 bar, passed first time', 'EX-12']);
  T.eq('one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  await waitText(r, '6 orders, newest first');
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders app: the CTO selects two orders and deletes them; gone from the broker, with a line in the log', async () => {
  const r = await page(FILES.orders + '?view=table');   // the CTO
  await waitText(r, '5 orders, newest first');
  await r.page.getByRole('button', { name: 'Select orders to delete' }).click();
  await r.page.getByRole('checkbox', { name: /^Select PO-1041,/ }).check();
  await r.page.getByRole('checkbox', { name: /^Select PO-1042,/ }).check();
  await waitText(r, '2 orders selected');
  await r.page.getByRole('button', { name: 'Delete 2 orders' }).click();
  const ed = r.page.locator('aside[aria-label="Editor"]');
  await waitText(r, 'Delete 2 orders?');
  T.ok(await ed.locator('[data-k="ord-del-go"]').isDisabled(), 'not until ticked');
  await ed.getByLabel('Why, for the log in Settings (optional)').fill('Test orders');
  await ed.getByRole('checkbox', { name: 'I understand they’re deleted for everyone' }).check();
  await ed.locator('[data-k="ord-del-go"]').click();
  await live.waitFor(async () => !(await ordersOn()).some((o) => o.no === 1041 || o.no === 1042), { timeout: 10000, what: 'the two orders gone from the broker' });
  const doc = (await broker.get('orders')).doc || {}, lg = Object.values(doc.deleted || {});
  T.eq('on the broker: three orders left, and the log', [Object.keys(doc.orders || {}).length, lg.length, lg[0] && lg[0].by, lg[0] && lg[0].reason, lg[0] && lg[0].orders.map((o) => o.label).sort()],
    [3, 1, 'corey@celadyne.com', 'Test orders', ['PO-1041', 'PO-1042']]);
  T.eq('one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  await waitText(r, '3 orders, newest first');
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders app: Ship Out Samples arranged by the CTO (a column dragged into place, two sort levels, a group folded); his view kept on the broker (/prefs) and shown on his next visit; the table’s sort too; the CEO has her own', async () => {
  let r = await page(FILES.orders + '?view=ship');   // the CTO
  await waitText(r, 'columns shown');
  const p = r.page, grid = () => r.page.locator('[data-k="oa-grid"]');
  await p.getByLabel('Group by').selectOption('customer');
  await p.getByRole('button', { name: 'Columns', exact: true }).click();
  const ed = p.locator('aside[aria-label="Editor"]');
  await ed.getByRole('checkbox', { name: 'Order date', exact: true }).check();
  await ed.locator('[data-k="co-receivedOn"]').dragTo(ed.locator('[data-k="co-product"]'));
  await live.waitFor(async () => (await ed.locator('[data-k="co-receivedOn"] .n').innerText()).trim() === '3', { timeout: 10000, what: 'Order date dragged to third' });
  await ed.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  await grid().getByRole('button', { name: 'Customer', exact: true }).click();
  await p.getByLabel('Then by', { exact: true }).selectOption('product');
  await grid().locator('tr.oa-gr button').first().click();
  const viewOn = async () => (((((await broker.readDoc('prefs')).doc.users || {})['corey@celadyne.com'] || {}).ordersApp) || {});
  await live.waitFor(async () => {
    const v = await viewOn(), sh = v.ship || {};
    return sh.group === 'customer' && JSON.stringify(sh.sort) === JSON.stringify([{ k: 'customer', dir: 'asc' }, { k: 'product', dir: 'asc' }]) && !!sh.fold && (v.shipCols || [])[2] === 'receivedOn';
  }, { timeout: 10000, what: 'the view on the broker' });
  const heads = await grid().locator('thead th:not(.oa-op)').allInnerTexts(), groups = await grid().locator('tr.oa-gr .oa-grl').allInnerTexts();
  const folded = await grid().locator('tr.oa-gr button[aria-expanded="false"]').count();
  T.eq('his columns (Order date dragged into place), groups and the one folded on screen', [heads.slice(0, 3).map((x) => x.trim()), groups.length > 0, folded], [['PO number', 'Customer', 'Order date'], true, 1]);
  T.eq('no document written for a view', stateWrites(r).length, 0);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');
  await r.page.waitForSelector('[data-k="oa-grid"] tr.oa-gr', { timeout: 20000 });
  T.eq('the next visit: the same columns, groups and folded group, sorted his way', [(await grid().locator('thead th:not(.oa-op)').allInnerTexts()).map((x) => x.trim()), await grid().locator('tr.oa-gr .oa-grl').allInnerTexts(),
    await grid().locator('tr.oa-gr button[aria-expanded="false"]').count(), await r.page.getByLabel('Group by').inputValue(), await r.page.getByLabel('Then by', { exact: true }).inputValue(),
    (await grid().locator('th[aria-sort="ascending"]').innerText()).trim()], [heads.map((x) => x.trim()), groups, 1, 'customer', 'product', 'Customer']);
  await r.page.getByRole('navigation', { name: 'Orders pages' }).getByRole('button', { name: /^Ordered and shipped/ }).click();
  await r.page.getByLabel('Sort by').selectOption('customer');
  await waitText(r, '5 orders, by customer, A to Z');
  await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PATCH' && /^\/prefs\//.test(x.path) && x.status === 200), { timeout: 10000, what: 'PATCH /prefs' });
  T.eq('the table’s sort on the broker', (((((await broker.readDoc('prefs')).doc.users || {})['corey@celadyne.com'] || {}).ordersApp || {}).table || {}).sort, [{ k: 'customer', dir: 'asc' }]);
  const patches = r.log.broker.filter((x) => x.method === 'PATCH');
  T.eq('nothing written but his /prefs', [stateWrites(r).length, patches.length > 0, patches.every((x) => /^\/prefs\/corey(@|%40)celadyne\.com$/.test(x.path) && x.status === 200)], [0, true, true]);
  T.eq('no errors (next visit)', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship', { hubSession: { email: 'dana@celadyne.com', orgRole: 'ceo' } });
  await waitText(r, 'columns shown');
  await r.page.waitForTimeout(800);
  T.eq('the CEO: her own view, the default', [await r.page.getByLabel('Group by').inputValue(), await grid().locator('tr.oa-gr').count(), (await grid().locator('thead th:not(.oa-op)').allInnerTexts()).length], ['', 0, 12]);
  T.eq('no errors (CEO)', clean(r), []);
  await r.close();
});

add('Orders app: a Ship Out Samples cell changed in place by the CTO; Enter saves it to the Orders document and puts focus back on the cell; a refusal stays in the cell; Escape leaves it', async () => {
  const r = await page(FILES.orders + '?view=ship');   // the CTO
  await waitText(r, 'columns shown');
  const p = r.page, grid = p.locator('[data-k="oa-grid"]'), focused = () => p.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));
  T.eq('a button to open each line’s order before its columns', [(await grid.locator('thead th').first().innerText()).trim(), await grid.locator('thead th:not(.oa-op)').count(),
    await grid.getByRole('button', { name: 'Open PO-1041, line 1', exact: true }).count()], ['Open', 12, 1]);
  await grid.getByRole('button', { name: /^Change Tracking: PO-1041, line 1/ }).click();
  const box = grid.getByLabel('Tracking: PO-1041, line 1', { exact: true });
  await live.waitFor(async () => (await focused()) === 'Tracking: PO-1041, line 1', { timeout: 5000, what: 'the cell’s box focused' });
  await box.fill('1Z999AA10123456784');
  await box.press('Enter');
  await live.waitFor(async () => ((await ordersOn()).find((o) => o.no === 1041) || { shipments: [] }).shipments.some((x) => x.tracking === '1Z999AA10123456784'), { timeout: 10000, what: 'the tracking number on the broker' });
  await live.waitFor(async () => (await focused()) === 'Change Tracking: PO-1041, line 1, now 1Z999AA10123456784', { timeout: 5000, what: 'focus back on the cell' });
  const o = (await ordersOn()).find((x) => x.no === 1041);
  T.eq('on the broker: the line’s shipment and the history', [o.shipments.slice(-1)[0].tracking, /^Changed the shipment of .+: tracking$/.test(o.history.slice(-1)[0].what)], ['1Z999AA10123456784', true]);
  await grid.getByRole('button', { name: /^Change Quantity: PO-1041, line 1/ }).click();
  const q = grid.getByLabel('Quantity: PO-1041, line 1', { exact: true });
  await q.fill('0');
  await q.press('Enter');
  await waitText(r, 'The quantity must be a number above 0.');
  T.eq('a refusal stays in the cell, said', [await q.getAttribute('aria-invalid'), (await grid.locator('.oa-cerr').innerText()).trim(), await q.inputValue()], ['true', 'The quantity must be a number above 0.', '0']);
  await q.press('Escape');
  await live.waitFor(async () => /^Change Quantity: PO-1041, line 1, now /.test(await focused() || ''), { timeout: 5000, what: 'Escape: focus back on the cell' });
  T.eq('Escape: no box left, the quantity as it was', [await grid.locator('.oa-ced').count(), (await ordersOn()).find((x) => x.no === 1041).lines[0].qty], [0, o.lines[0].qty]);
  T.eq('one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders app: Ship Out Samples, a long cell in full when clicked (Maya); rich notes typed in a cell with Ctrl+B and a list’s button, Enter going on with the list, Ctrl+Enter saving it to the broker (the CTO)', async () => {
  const full = 'HP12-0921-01 to -40, cut from rolls R9 and R10, edges trimmed 5 mm each side';
  await broker.saveAs('orders', (d) => {
    const o = Object.values(d.orders).find((x) => x.no === 1041);
    o.lines[0].made = { names: full, notes: 'Pressed at **140 °C**\n- Roll R9\n- *Edge* trimmed', at: 1, by: 'toru@celadyne.com' };
    return d;
  });
  const cols = async (p) => {
    await p.getByRole('button', { name: 'Columns', exact: true }).click();
    const ed = p.locator('aside[aria-label="Editor"]');
    await ed.getByRole('checkbox', { name: 'Serial numbers or names', exact: true }).check();
    await ed.getByRole('checkbox', { name: 'Production notes', exact: true }).check();
    await ed.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  };
  let r = await page(FILES.orders + '?view=ship', { hubSession: IC });
  await waitText(r, 'columns shown');
  let p = r.page;
  const grid = () => p.locator('[data-k="oa-grid"]'), focused = () => p.evaluate(() => document.activeElement && (document.activeElement.getAttribute('aria-label') || document.activeElement.getAttribute('title') || document.activeElement.textContent));
  const inSight = (cell) => cell.evaluate((el) => { const a = el.getBoundingClientRect(), b = el.closest('.oa-gscroll').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= -1 && a.bottom <= window.innerHeight + 1; });
  const sighted = async (cell) => { await live.waitFor(() => inSight(cell), { timeout: 3000, what: 'in sight' }).catch(() => {}); return inSight(cell); };
  await cols(p);
  const nm = grid().locator('td[data-k$="|names"]').first(), pn = grid().locator('td[data-k$="|techNotes"]').first();
  const clamp = await nm.locator('.oa-ct').evaluate((el) => [getComputedStyle(el).webkitLineClamp, el.scrollHeight > el.clientHeight]);
  T.eq('two lines of it; the notes’ words in one line', [clamp, (await pn.innerText()).trim()], [['2', true], 'Pressed at 140 °C · Roll R9 · Edge trimmed']);
  await nm.getByRole('button', { name: /^HP12-0921-01/ }).click();
  await live.waitFor(async () => /^Show less of Serial numbers or names/.test(await focused() || ''), { timeout: 5000, what: 'Show less focused' });
  T.eq('clicked: all of it', [(await nm.locator('.oa-cfull').innerText()).trim(), await nm.locator('.oa-ct').count()], [full, 0]);
  await pn.getByRole('button', { name: /^Pressed at/ }).click();
  await live.waitFor(async () => (await pn.locator('.rt-ul li').count()) === 2, { timeout: 5000, what: 'the notes in full' });
  T.eq('the notes in full, formatted; the other back to two lines', [await pn.locator('.rt-b').innerText(), await pn.locator('.rt-b').evaluate((el) => getComputedStyle(el).fontWeight), await pn.locator('.rt-i').evaluate((el) => getComputedStyle(el).fontStyle),
    await nm.locator('.oa-ct').count()], ['140 °C', '600', 'italic', 1]);
  T.eq('the last column, grown: scrolled into sight', await sighted(pn), true);
  await p.keyboard.press('Escape');
  await live.waitFor(async () => (await pn.locator('.rt-ul').count()) === 0, { timeout: 5000, what: 'Esc puts it back' });
  const onCell = () => p.evaluate(() => document.activeElement && document.activeElement.className + ': ' + document.activeElement.textContent.trim());
  await live.waitFor(async () => /^oa-cx:/.test(await onCell() || ''), { timeout: 5000, what: 'focus back on the cell' }).catch(() => {});
  T.eq('Esc: back, focus on the cell', await p.evaluate(() => document.activeElement && document.activeElement.className + ': ' + document.activeElement.textContent.trim()), 'oa-cx: Pressed at 140 °C · Roll R9 · Edge trimmed');
  T.eq('nothing written', puts(r).length, 0);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');   // the CTO
  await waitText(r, 'columns shown');
  p = r.page;
  // timers 60 ms late, as on a busy machine: a key typed straight after Enter or Ctrl+B still lands where it should
  await p.evaluate(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, Math.max(ms || 0, 60), ...a); });
  await cols(p);
  await grid().getByRole('button', { name: /^Change Production notes: PO-1041, line 1/ }).click();
  const box = grid().getByLabel('Production notes: PO-1041, line 1', { exact: true });
  await live.waitFor(async () => (await focused()) === 'Production notes: PO-1041, line 1', { timeout: 5000, what: 'the box focused' });
  T.eq('a box that shows all of it', await box.evaluate((el) => [el.tagName, el.value, el.scrollHeight <= el.clientHeight + 2]), ['TEXTAREA', 'Pressed at **140 °C**\n- Roll R9\n- *Edge* trimmed', true]);
  T.eq('the cell, grown at the table’s edge: scrolled into sight', await sighted(grid().locator('td[data-k$="|techNotes"]').first()), true);
  await box.fill('Cut from roll R9 at 140 C');
  await box.evaluate((el) => el.setSelectionRange(20, 25));
  await box.press('Control+b');
  await live.waitFor(async () => (await box.inputValue()) === 'Cut from roll R9 at **140 C**', { timeout: 5000, what: 'Ctrl+B' });
  T.eq('Ctrl+B: the selection marked, still selected', await box.evaluate((el) => [el.selectionStart, el.selectionEnd, document.activeElement === el]), [22, 27, true]);
  await box.evaluate((el) => { el.setSelectionRange(0, 0); window.__rtBlurs = 0; el.addEventListener('blur', () => { window.__rtBlurs++; }); });
  await grid().getByRole('button', { name: 'Bulleted list', exact: true }).click();
  await live.waitFor(async () => (await box.inputValue()) === '- Cut from roll R9 at **140 C**', { timeout: 5000, what: 'a bulleted list' });
  T.eq('its button keeps the box open and focused: focus never left it', [await grid().locator('.oa-ced').count(), await box.evaluate((el) => document.activeElement === el), await p.evaluate(() => window.__rtBlurs)], [1, true, 0]);
  await box.press('End');
  await box.press('Enter');
  await live.waitFor(async () => (await box.inputValue()) === '- Cut from roll R9 at **140 C**\n- ', { timeout: 5000, what: 'Enter: the next item' });
  await box.type('Edges trimmed');
  T.eq('the preview', (await grid().locator('.rt-prev .rt-ul li').allInnerTexts()).map((x) => x.trim()), ['Cut from roll R9 at 140 C', 'Edges trimmed']);
  await box.press('Control+Enter');
  await live.waitFor(async () => (((await ordersOn()).find((o) => o.no === 1041) || { lines: [{}] }).lines[0].made || {}).notes === '- Cut from roll R9 at **140 C**\n- Edges trimmed', { timeout: 10000, what: 'the notes on the broker' });
  await live.waitFor(async () => /^Change Production notes: PO-1041, line 1/.test(await focused() || ''), { timeout: 5000, what: 'focus back on the cell' });
  T.eq('Ctrl+Enter: saved with its marks, one PUT to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('Orders app: PO numbers by customer; the CTO renumbers in Settings, one PUT; the broker keeps each order’s new number and the one it had; a link with the old number opens the order', async () => {
  const refs = { 1036: 'RID-MEM-1036', 1038: 'RID-STK-1038', 1041: 'TAM-MEM-1041', 1042: 'SAW-STK-1042', 1043: 'RID-STK-1043' };
  await broker.saveAs('orders', (d) => {
    Object.values(d.orders).forEach((o) => { if (refs[o.no]) o.ref = refs[o.no]; });
    d.numbering = Object.assign({}, d.numbering, { customers: { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' }, 'tamarack energy': { name: 'Tamarack Energy', code: 'TAM' }, 'sawtooth h2 hub': { name: 'Sawtooth H2 Hub', code: 'SAW' } } });
    return d;
  });
  let r = await page(FILES.orders);   // the CTO
  await waitText(r, 'Needs attention');
  const p = r.page;
  await p.getByRole('navigation', { name: 'Orders pages' }).getByRole('button', { name: 'Settings' }).click();
  await p.getByRole('button', { name: 'Renumber by customer…' }).click();
  await waitText(r, '5 orders get new numbers.');
  T.eq('the list to download', await p.locator('[data-k="ord-renum-csv"]').getAttribute('download'), 'po-numbers-by-customer.csv');
  const go = p.getByRole('button', { name: 'Renumber 5 orders' });
  T.eq('off until ticked', await go.isDisabled(), true);
  await p.getByRole('checkbox', { name: 'I understand the new numbers replace the current ones' }).check();
  await go.click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.ref === 'RID-STK-1003'), { timeout: 10000, what: 'the new numbers on the broker' });
  const os = await ordersOn(), by = (n) => os.find((o) => o.no === n);
  T.eq('on the broker: each customer’s from 1001 by order date, with the number each had', [1036, 1038, 1041, 1042, 1043].map((n) => by(n).ref + ' ' + (by(n).formerRefs || []).join()),
    ['RID-MEM-1001 RID-MEM-1036', 'RID-STK-1002 RID-STK-1038', 'TAM-MEM-1001 TAM-MEM-1041', 'SAW-STK-1001 SAW-STK-1042', 'RID-STK-1003 RID-STK-1043']);
  await waitText(r, 'Each customer counts its own orders since');
  T.eq('one PUT, to the Orders document', puts(r).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?order=RID-STK-1043');
  await waitText(r, 'RID-STK-1003 · Ridgeline Power');
  T.ok(true, 'a link with the number it had opens the order');
  T.eq('no errors, nothing written', [clean(r), puts(r).length], [[], 0]);
  await r.close();
});

add('Orders app: the CTO corrects a completed order from its sheet (its order date, a shipment’s date) and in Ship Out Samples (its delivered date, why asked once); one PUT to the Orders document each; the broker keeps them with their history lines and the log; Settings lists them', async () => {
  const isoOf = (d) => new Date(Date.UTC(2020, 0, 1) + d * 864e5).toISOString().slice(0, 10);
  let keep = null;
  await broker.saveAs('orders', (d) => {   // made complete, as an import closes an order
    const o = Object.values(d.orders).find((x) => x.no === 1041), on = o.receivedOn + 20, by = 'corey@celadyne.com';
    const value = (o.lines || []).reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0);
    keep = JSON.parse(JSON.stringify(o));
    o.shipments = [{ id: 'sh-done', on: on, lines: o.lines.map((l) => ({ lineId: l.id, qty: l.qty })), carrier: 'FedEx Freight', tracking: 'T-1', files: [], by: by, at: 1 }];
    o.acceptance = { on: on + 3, name: '', condition: 'good', verdict: 'accepts', file: null, by: by, at: 1 };
    o.invoice = { number: 'INV-1041', amount: value, on: on + 3, dueOn: on + 33, by: by, at: 1 };
    o.payments = [{ id: 'pay-done', on: on + 20, amount: value, ref: '', by: by, at: 1 }];
    o.steps.forEach((st) => { if ((st.done === 'manual' || st.done === 'answer') && !st.doneOn) st.skipped = { on: on, by: by, reason: 'Closed on import' }; });
    return d;
  });
  const o0 = (await ordersOn()).find((x) => x.no === 1041), label = o0.ref || 'PO-1041', day = (d) => new Date(Date.UTC(2020, 0, 1) + d * 864e5).toUTCString().slice(8, 11) + ' ' + Number(isoOf(d).slice(8));
  let r = await page(FILES.orders + '?order=' + encodeURIComponent(label));   // the CTO
  const ed = r.page.locator('aside[aria-label="Editor"]');
  await ed.getByRole('button', { name: 'Correct order', exact: true }).click();
  await waitText(r, 'What was recorded');
  await ed.getByLabel('Order date', { exact: true }).fill(isoOf(o0.receivedOn - 1));
  await ed.getByLabel('Shipped on', { exact: true }).fill(isoOf(o0.shipments[0].on + 1));
  await ed.getByLabel(/^Why it’s corrected/).fill('The import was a day out');
  const words = ['order date ' + day(o0.receivedOn) + ' to ' + day(o0.receivedOn - 1), 'shipment of ' + day(o0.shipments[0].on) + ' dated ' + day(o0.shipments[0].on + 1)];
  await live.waitFor(async () => (await ed.locator('[data-k="ord-fix-words"] li').count()) === 2, { timeout: 5000, what: 'the changes listed' });
  T.eq('each change said before saving', (await ed.locator('[data-k="ord-fix-words"] li').allInnerTexts()).map((x) => x.trim()), words);
  await ed.getByRole('button', { name: 'Save correction', exact: true }).click();
  await live.waitFor(async () => ((await ordersOn()).find((x) => x.no === 1041) || {}).receivedOn === o0.receivedOn - 1, { timeout: 10000, what: 'the correction on the broker' });
  let o1 = (await ordersOn()).find((x) => x.no === 1041);
  const log = async () => Object.values(((await broker.get('orders')).doc || {}).corrections || {});
  T.eq('on the broker: corrected, still with its PO number; its history line; the log’s', [o1.shipments[0].on - o0.shipments[0].on, o1.ref || 'PO-1041', o1.history.slice(-1)[0].what, (await log()).map((x) => [x.by, x.reason, x.what])],
    [1, label, 'Corrected: ' + words.join('; ') + '. Why: The import was a day out', [['corey@celadyne.com', 'The import was a day out', words]]]);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');
  await waitText(r, 'columns shown');
  const p = r.page, grid = p.locator('[data-k="oa-grid"]'), ed2 = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('button', { name: /^All \d+$/ }).click();
  await p.getByRole('button', { name: 'Columns', exact: true }).click();
  await ed2.getByRole('checkbox', { name: 'Delivered on', exact: true }).check();
  await ed2.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  await p.getByRole('button', { name: 'Correct completed orders', exact: true }).click();
  await ed2.getByLabel(/^Why you’re correcting them/).fill('The delivery was a day later');
  await ed2.getByRole('button', { name: 'Start correcting', exact: true }).click();
  await waitText(r, 'Done correcting');
  T.eq('the bar says so, and why', (await p.locator('[data-k="oa-fixbar"]').innerText()).replace(/\s+/g, ' ').trim(),
    'Correcting completed orders: their cells change in place, dates too. Each change goes in the order’s history with why, and in Settings › Corrections. Why: The delivery was a day later Change why Done correcting');
  await grid.getByRole('button', { name: new RegExp('^Change Delivered on: ' + label + ', line 1') }).click();
  const box = grid.getByLabel('Delivered on: ' + label + ', line 1', { exact: true });
  T.eq('a date box, said to be a correction', [await box.getAttribute('type'), (await grid.locator('.oa-cnote').innerText()).trim()], ['date', 'A correction: kept in its history, with why.']);
  await box.fill(isoOf(o1.acceptance.on + 1));
  await box.press('Enter');
  await live.waitFor(async () => ((await ordersOn()).find((x) => x.no === 1041) || { acceptance: {} }).acceptance.on === o1.acceptance.on + 1, { timeout: 10000, what: 'the delivered date on the broker' });
  const o2 = (await ordersOn()).find((x) => x.no === 1041);
  T.eq('on the broker: its history line, the log’s', [o2.history.slice(-1)[0].what, (await log()).length], ['Corrected: delivered ' + day(o1.acceptance.on) + ' to ' + day(o1.acceptance.on + 1) + '. Why: The delivery was a day later', 2]);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  await p.getByRole('button', { name: 'Done correcting', exact: true }).click();
  await p.getByRole('button', { name: 'Settings', exact: true }).first().click();
  await waitText(r, 'Corrections');
  T.eq('Settings lists them, newest first, with why', (await p.locator('[data-k="ord-fixes"] .sub').allInnerTexts()).slice(1).map((x) => x.trim()), ['Why: The delivery was a day later', 'Why: The import was a day out']);
  T.eq('no errors', clean(r), []);
  await r.close();
  await broker.saveAs('orders', (d) => { const o = Object.values(d.orders).find((x) => x.no === 1041); Object.keys(o).forEach((k) => { delete o[k]; }); Object.assign(o, keep); return d; });
});

add('Orders app: an order added names its units CT-1, CT-2 … for its customer, on the broker in one PUT; Ship Out Samples shows each run as CT-x thru CT-y; technical renames them in the cell, kept as typed', async () => {
  let r = await page(FILES.orders);   // the CTO
  await waitText(r, 'Needs attention');
  await r.page.getByRole('button', { name: 'Add order' }).click();
  const ed = r.page.locator('aside[aria-label="Editor"]');
  await ed.getByLabel('Customer', { exact: true }).fill('Serial Test Co');
  await ed.getByLabel('Line 1 product').selectOption('PRD-EL-1');
  await ed.getByLabel('Line 1 quantity').fill('3');
  await ed.getByLabel('Line 1 unit price').fill('93000');
  await ed.getByLabel(/^Desired ship date/).fill('2027-02-26');
  await ed.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await live.waitFor(async () => (await ordersOn()).some((o) => o.customer === 'Serial Test Co'), { timeout: 10000, what: 'the order on the broker' });
  const o = (await ordersOn()).find((x) => x.customer === 'Serial Test Co'), label = o.ref || 'PO-' + o.no;
  T.eq('on the broker: a name a unit, from CT-1 for a customer new here; the order follows them; its count kept',
    [o.lines[0].made, o.serials, (((await broker.get('orders')).doc.numbering || {}).customers || {})['serial test co'].sn], [{ names: 'CT-1 thru CT-3' }, true, 3]);
  T.ok(await r.page.evaluate((t) => document.body.innerText.indexOf(t) >= 0, label + ' added. Serial numbers CT-1 thru CT-3.'), 'said as it’s added');
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');
  await waitText(r, 'columns shown');
  const p = r.page, grid = p.locator('[data-k="oa-grid"]'), ed2 = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Columns', exact: true }).click();
  await ed2.getByRole('checkbox', { name: 'Serial numbers or names', exact: true }).check();
  await ed2.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  await grid.getByRole('button', { name: 'Change Serial numbers or names: ' + label + ', line 1, now CT-1 thru CT-3', exact: true }).click();
  const box = grid.getByLabel('Serial numbers or names: ' + label + ', line 1', { exact: true });
  T.eq('the box starts with what the cell shows', await box.inputValue(), 'CT-1 thru CT-3');
  await box.fill('CT-1, CT-2, CT-3R');
  await box.press('Enter');
  await live.waitFor(async () => (((await ordersOn()).find((x) => x.id === o.id) || {}).lines[0].made || {}).names === 'CT-1, CT-2, CT-3R', { timeout: 10000, what: 'the names on the broker' });
  await grid.getByRole('button', { name: 'Change Serial numbers or names: ' + label + ', line 1, now CT-1 thru CT-2, CT-3R', exact: true }).waitFor({ timeout: 5000 });
  T.ok(true, 'renamed as typed on the broker; the cell shows the run');
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  await broker.saveAs('orders', (d) => { delete d.orders[o.id]; if (d.numbering && d.numbering.customers) delete d.numbering.customers['serial test co']; return d; });
});

add('Orders app: older orders not shipped yet take their customer’s next CT names, once, from Settings: listed first, one PUT, the broker keeps each line’s names and the count; Ship Out Samples shows each run; an older order’s technical update gives its own as it saves', async () => {
  const CO = 'Older Test Co';
  let keep = null, day = 0;
  const mk = (t, id, no, on, lines, extra) => Object.assign(JSON.parse(JSON.stringify(t)), {
    id: id, no: no, cno: no - 200, ref: 'OTC-STK-' + (no - 200), formerRefs: [], customer: CO, receivedOn: on, shipBy: on - 30, lines: lines, serials: false, shipments: [], acceptance: null, invoice: null, payments: [],
    cancelled: null, agreement: null, pastAgreements: [], made: null, history: [], files: [], requirements: [],
    steps: t.steps.map((st) => { const x = JSON.parse(JSON.stringify(st)); ['doneOn', 'doneAt', 'doneBy', 'skipped', 'note', 'expectedOn'].forEach((k) => { delete x[k]; }); return x; })
  }, extra || {});
  const ln = (id, qty, names) => Object.assign({ id: id, productId: 'PRD-EL-1', modelId: 'MDL-EL-1-1', kind: 'stack', qty: qty, unit: 'stacks', unitPrice: 1000 }, names ? { made: { names: names } } : {});
  await broker.saveAs('orders', (d) => {
    keep = JSON.parse(JSON.stringify(d));
    const t = Object.values(d.orders).find((o) => o.no === 1043);
    day = t.receivedOn;
    Object.values(d.orders).forEach((o) => { if (!o.cancelled && !(o.shipments || []).length) o.serials = true; });   // the others named already, for this section
    d.orders['otc-a'] = mk(t, 'otc-a', 1201, day, [ln('l1', 3)]);
    d.orders['otc-b'] = mk(t, 'otc-b', 1202, day - 5, [ln('l1', 1), ln('l2', 2)]);
    d.orders['otc-n'] = mk(t, 'otc-n', 1203, day - 9, [ln('l1', 2, 'CT-1 thru CT-2')], { serials: true });
    d.numbering = Object.assign({ customers: {}, types: {} }, d.numbering || {});
    d.numbering.customers = Object.assign({}, d.numbering.customers, { 'older test co': { name: CO, code: 'OTC', seq: 1003, sn: 2 } });
    return d;
  });
  let r = await page(FILES.orders);   // the CTO
  await waitText(r, 'Needs attention');
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  await p.getByRole('navigation', { name: 'Orders pages' }).getByRole('button', { name: 'Settings' }).click();
  await waitText(r, '2 orders not shipped yet have no serial numbers on 6 units');
  await p.getByRole('button', { name: 'Name their units…' }).click();
  await waitText(r, '2 orders get serial numbers for 6 units.');
  const tbl = ed.locator('[data-k="ord-snolder-tbl"] tbody tr');
  T.eq('the list: oldest order first, each from the customer’s next, past the names it gave', [await tbl.locator('td:nth-child(3)').allInnerTexts(), await tbl.locator('td:nth-child(4)').allInnerTexts()],
    [['OTC-STK-1002', 'OTC-STK-1001'], ['line 1 CT-3; line 2 CT-4 thru CT-5', 'CT-6 thru CT-8']]);
  T.eq('the list to download', await ed.locator('[data-k="ord-snolder-csv"]').getAttribute('download'), 'serial-numbers-for-older-orders.csv');
  await ed.getByRole('button', { name: 'Name the units of 2 orders', exact: true }).click();
  await live.waitFor(async () => !!((await ordersOn()).find((o) => o.id === 'otc-a') || {}).serials, { timeout: 10000, what: 'the names on the broker' });
  const os = await ordersOn(), by = (id) => os.find((o) => o.id === id), nb = (await broker.get('orders')).doc.numbering;
  T.eq('on the broker: each line its names, each order following them with a line in its history; the count; when and by whom',
    [['otc-b', 'otc-a', 'otc-n'].map((id) => by(id).lines.map((l) => (l.made || {}).names || null)), ['otc-b', 'otc-a'].map((id) => [by(id).serials, by(id).history.slice(-1)[0].what]),
      nb.customers['older test co'].sn, [nb.snOlder.by, nb.snOlder.orders, nb.snOlder.units]],
    [[['CT-3', 'CT-4 thru CT-5'], ['CT-6 thru CT-8'], ['CT-1 thru CT-2']], [[true, 'Serial numbers given from Settings: line 1 CT-3; line 2 CT-4 thru CT-5'], [true, 'Serial numbers given from Settings: CT-6 thru CT-8']],
      8, ['corey@celadyne.com', 2, 6]]);
  await waitText(r, 'Corey Staller named the units of 2 older orders');
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');
  await waitText(r, 'columns shown');
  const p2 = r.page, grid = p2.locator('[data-k="oa-grid"]'), ed2 = p2.locator('aside[aria-label="Editor"]');
  await p2.getByRole('button', { name: 'Columns', exact: true }).click();
  await ed2.getByRole('checkbox', { name: 'Serial numbers or names', exact: true }).check();
  await ed2.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  await grid.getByRole('button', { name: 'Change Serial numbers or names: OTC-STK-1001, line 1, now CT-6 thru CT-8', exact: true }).waitFor({ timeout: 5000 });
  T.ok(true, 'Ship Out Samples shows the run');
  T.eq('no errors, nothing written', [clean(r), puts(r).filter((x) => /^\/state\//.test(x.path)).length], [[], 0]);
  await r.close();
  await broker.saveAs('orders', (d) => { d.orders['otc-c'] = mk(d.orders['otc-a'], 'otc-c', 1204, day + 1, [ln('l1', 2)]); d.numbering.customers['older test co'].seq = 1004; return d; });
  r = await page(FILES.orders + '?order=OTC-STK-1004');
  await waitText(r, 'OTC-STK-1004 · Older Test Co');
  const ed3 = r.page.locator('aside[aria-label="Editor"]');
  await ed3.locator('[data-k="ord-upd"]').getByRole('button', { name: 'Technical update' }).click();
  T.eq('its technical update offers the customer’s next', await ed3.getByLabel('Stack serial numbers', { exact: true }).inputValue(), 'CT-9 thru CT-10');
  await ed3.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await waitText(r, 'Technical update saved. Serial numbers CT-9 thru CT-10.');
  await live.waitFor(async () => !!((await ordersOn()).find((o) => o.id === 'otc-c') || {}).serials, { timeout: 10000, what: 'the update on the broker' });
  const c = (await ordersOn()).find((o) => o.id === 'otc-c');
  T.eq('on the broker: given as it saved; the count', [c.lines[0].made.names, (await broker.get('orders')).doc.numbering.customers['older test co'].sn], ['CT-9 thru CT-10', 10]);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  await broker.saveAs('orders', () => keep);
});

add('Orders app: how a CCM line was made (December 2): the technical update’s rows in a wide sheet, a row per CCM with its loading worked out, the note written as typed, one PUT; Ship Out Samples shows it, in full when clicked (Maya); the CTO adds a line in the cell, then an input changed rewrites its line and keeps the typed one', async () => {
  let keep = null;
  await broker.saveAs('orders', (d) => {
    keep = JSON.parse(JSON.stringify(d));
    const t = Object.values(d.orders).find((o) => o.no === 1043);
    d.orders['btc-a'] = Object.assign(JSON.parse(JSON.stringify(t)), {
      id: 'btc-a', no: 1301, cno: 1101, ref: 'BTC-CCM-1101', formerRefs: [], customer: 'Build Test Co', serials: true, shipments: [], acceptance: null, invoice: null, payments: [],
      cancelled: null, agreement: null, pastAgreements: [], made: null, history: [], files: [], requirements: [],
      lines: [{ id: 'l1', productId: '', modelId: '', desc: 'Tera CCM TC-50', custom: true, kind: 'ccm', qty: 2, unit: 'pieces', unitPrice: 600, made: { names: 'CT-1 thru CT-2' } }],
      steps: t.steps.map((st) => { const x = JSON.parse(JSON.stringify(st)); ['doneOn', 'doneAt', 'doneBy', 'skipped', 'note', 'expectedOn'].forEach((k) => { delete x[k]; }); return x; })
    });
    return d;
  });
  const NOTE = '**Base membrane:** BF-12\n**Blade height:** 10 mil\n**Glue layer:** 2 layers\n\n**Anode catalyst tape:** 0.44 mg/cm²\n**Sample catalyst loading:**\n- CT-1: anode decal 93%, 0.41 mg/cm²\n- CT-2: anode decal 92%, 0.40 mg/cm²';
  const made = async () => ((((await ordersOn()).find((o) => o.id === 'btc-a') || {}).lines || [{}])[0].made || {});
  const openUpdate = async (r, button) => {
    await waitText(r, 'BTC-CCM-1101 · Build Test Co');
    const ed = r.page.locator('aside[aria-label="Editor"]');
    await ed.locator('[data-k="ord-upd"]').getByRole('button', { name: button }).click();
    await ed.getByLabel('Base membrane name', { exact: true }).waitFor({ timeout: 5000 });
    return ed;
  };
  let r = await page(FILES.orders + '?order=BTC-CCM-1101');   // the CTO
  let ed = await openUpdate(r, 'Technical update');
  T.eq('a wide sheet', await r.page.locator('aside.sheet').evaluate((el) => [el.classList.contains('wide'), Math.round(el.getBoundingClientRect().width)]), [true, 860]);
  T.eq('the rows in the order asked; a row per CCM', [await ed.locator('.ord-brl > span:first-child').allInnerTexts(), await ed.locator('.ord-ut tbody td.nm').allInnerTexts()],
    [['Base membrane', 'sPPSU', 'Blade height', 'Crosslinker', 'Solvent type', 'Crosslinking conditions', 'Glue layer', 'Decal conditions', 'Anode catalyst tape', 'Cathode catalyst tape'], ['CT-1', 'CT-2']]);
  await ed.getByLabel('Base membrane name', { exact: true }).fill('BF-12');
  await ed.getByLabel('Blade height, mil', { exact: true }).fill('10');
  await ed.getByLabel('Has a glue layer', { exact: true }).check();
  await ed.getByLabel('Glue layers', { exact: true }).fill('2');
  await ed.getByLabel('Anode tape catalyst loading, mg/cm²', { exact: true }).fill('0.44');
  await ed.getByLabel('CT-1 anode decal, %', { exact: true }).fill('93');
  await ed.getByLabel('CT-2 anode decal, %', { exact: true }).fill('92');
  const lo = ed.getByLabel('CT-1 anode catalyst loading, mg/cm²', { exact: true }), box = ed.getByLabel('Production notes', { exact: true });
  await live.waitFor(async () => (await box.inputValue()) === NOTE, { timeout: 5000, what: 'the note written as typed' });
  T.eq('the loading worked out: dashed, saying how', [await lo.inputValue(), await lo.evaluate((el) => getComputedStyle(el).borderTopStyle), (await ed.locator('.ord-ufx').first().innerText()).trim()], ['0.41', 'dashed', '0.44 × 93%']);
  T.eq('the note: said, shown formatted', [(await ed.locator('[data-k="ord-nttag"]').innerText()).trim(), (await ed.locator('[data-k="ord-ntsaid"]').innerText()).trim(), await ed.locator('.rt-prev .rt-ul li').count(),
    await ed.locator('.rt-prev .rt-b').first().evaluate((el) => getComputedStyle(el).fontWeight)], ['Follows the inputs', 'Wrote 7 lines from the inputs.', 2, '600']);
  await ed.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await live.waitFor(async () => !!(await made()).noteFrom, { timeout: 10000, what: 'the update on the broker' });
  const m = await made();
  T.eq('on the broker: the inputs as typed, the note, what they wrote', [m.build, m.tapes.a.map((x) => x.load), m.units, m.notes, Object.keys(m.noteFrom).length],
    [{ base: { name: 'BF-12' }, blade: '10', glue: { layers: '2', on: true } }, ['0.44'], { 'CT-1': { a: '93' }, 'CT-2': { a: '92' } }, NOTE, 7]);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  const cols = async (p) => {
    await p.getByRole('button', { name: 'Columns', exact: true }).click();
    const e2 = p.locator('aside[aria-label="Editor"]');
    await e2.getByRole('checkbox', { name: 'Production notes', exact: true }).check();
    await e2.locator('.sh-foot').getByRole('button', { name: 'Done' }).click();
  };
  r = await page(FILES.orders + '?view=ship', { hubSession: IC });
  await waitText(r, 'columns shown');
  let p = r.page;
  await cols(p);
  const pn = () => p.locator('[data-k="oa-grid"] td[data-k^="oa-c:btc-a"][data-k$="|techNotes"]');
  T.eq('Ship Out Samples: two lines of it, its lines between dots', (await pn().innerText()).trim(),
    'Base membrane: BF-12 · Blade height: 10 mil · Glue layer: 2 layers · Anode catalyst tape: 0.44 mg/cm² · Sample catalyst loading: · CT-1: anode decal 93%, 0.41 mg/cm² · CT-2: anode decal 92%, 0.40 mg/cm²');
  await pn().getByRole('button', { name: /^Base membrane/ }).click();
  await live.waitFor(async () => (await pn().locator('.rt-ul li').count()) === 2, { timeout: 5000, what: 'the note in full' });
  T.eq('clicked: in full, formatted', [(await pn().locator('.rt-b').first().innerText()).trim(), (await pn().locator('.rt-ul li').allInnerTexts()).map((x) => x.trim())],
    ['Base membrane:', ['CT-1: anode decal 93%, 0.41 mg/cm²', 'CT-2: anode decal 92%, 0.40 mg/cm²']]);
  T.eq('nothing written', puts(r).filter((x) => /^\/state\//.test(x.path)).length, 0);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?view=ship');   // the CTO
  await waitText(r, 'columns shown');
  p = r.page;
  await cols(p);
  await p.locator('[data-k="oa-grid"]').getByRole('button', { name: /^Change Production notes: BTC-CCM-1101, line 1/ }).click();
  const cell = p.locator('[data-k="oa-grid"]').getByLabel('Production notes: BTC-CCM-1101, line 1', { exact: true });
  await cell.fill(NOTE + '\n\nPacked with desiccant.');
  await cell.press('Control+Enter');
  await live.waitFor(async () => /Packed with desiccant\.$/.test((await made()).notes || ''), { timeout: 10000, what: 'the typed line on the broker' });
  T.eq('the note as typed on the broker; the inputs and what they wrote as they were', [(await made()).units['CT-2'], Object.keys((await made()).noteFrom).length], [{ a: '92' }, 7]);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.orders + '?order=BTC-CCM-1101');
  ed = await openUpdate(r, 'Change the update');
  await ed.getByLabel('CT-2 anode decal, %', { exact: true }).fill('90');
  const box2 = ed.getByLabel('Production notes', { exact: true });
  await live.waitFor(async () => (await box2.inputValue()).indexOf('- CT-2: anode decal 90%, 0.40 mg/cm²') >= 0, { timeout: 5000, what: 'CT-2’s line rewritten' });
  T.eq('CT-2 changed: its line rewritten, the typed line kept, said', [(await box2.inputValue()).split('\n').slice(-1)[0], (await ed.locator('[data-k="ord-ntsaid"]').innerText()).trim()],
    ['Packed with desiccant.', 'Rewrote CT-2’s line from the inputs. Kept the line typed by hand.']);
  await ed.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await live.waitFor(async () => ((await made()).units['CT-2'] || {}).a === '90', { timeout: 10000, what: 'the change on the broker' });
  T.eq('on the broker: CT-2’s line as the inputs say, the typed line kept', (await made()).notes.split('\n').slice(-3), ['- CT-2: anode decal 90%, 0.40 mg/cm²', '', 'Packed with desiccant.']);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  /* the decal's units and a second press (December 2, canvas row 9): picked in the page, both presses on the broker */
  r = await page(FILES.orders + '?order=BTC-CCM-1101');
  ed = await openUpdate(r, 'Change the update');
  T.eq('the pressure in ft-lb and the sizes in cm until changed', [await ed.getByLabel('Decal pressure units', { exact: true }).inputValue(), await ed.getByLabel('Anode decal units', { exact: true }).inputValue()],
    ['ft-lb', 'cm']);
  await ed.getByLabel('Decal pressure', { exact: true }).fill('25');
  await ed.getByLabel('Anode decal length', { exact: true }).fill('2.78');
  await ed.getByLabel('Anode decal width', { exact: true }).fill('2.78');
  await ed.getByLabel('Anode decal units', { exact: true }).selectOption('in');
  await ed.getByRole('button', { name: 'Add a decal press', exact: true }).click();
  await ed.getByLabel('Decal press 2 pressure', { exact: true }).fill('500');
  await ed.getByLabel('Decal press 2 pressure units', { exact: true }).selectOption('psi(g)');
  const box3 = ed.getByLabel('Production notes', { exact: true });
  await live.waitFor(async () => (await box3.inputValue()).indexOf('**Decal press 2:** 500 psi(g)') >= 0, { timeout: 5000, what: 'the second press’s line' });
  T.eq('a row each, Decal press 1 and 2, the second one to take out',
    [(await ed.locator('.ord-brl > span:first-child').allInnerTexts()).filter((t) => /^Decal/.test(t)), await ed.getByRole('button', { name: 'Remove decal press 2', exact: true }).count()],
    [['Decal press 1', 'Decal press 2'], 1]);
  await ed.locator('.sh-foot').getByRole('button', { name: 'Save update' }).click();
  await live.waitFor(async () => !!((await made()).build || {}).decal2, { timeout: 10000, what: 'the second press on the broker' });
  T.eq('on the broker: each press with its units, a line each in the note after the glue layer’s',
    [(await made()).build.decal, (await made()).build.decal2, (await made()).notes.split('\n').slice(2, 6)],
    [{ pres: '25', aL: '2.78', aW: '2.78', presU: 'ft-lb', aU: 'in' }, { pres: '500', presU: 'psi(g)' },
      ['**Glue layer:** 2 layers', '**Decal press 1:** 25 ft-lb; anode decal 2.78 × 2.78 in', '**Decal press 2:** 500 psi(g)', '']]);
  T.eq('one PUT, to the Orders document', puts(r).filter((x) => /^\/state\//.test(x.path)).map((x) => x.path + ' ' + x.status), ['/state/orders 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
  await broker.saveAs('orders', () => keep);
});

add('Random walks as the CTO: no errors, only allowed documents written, everything saved', async () => {
  for (const app of Object.keys(FILES)) {
    await broker.reset();
    /* the Usage page walks its pages with the key (the walk never types in the key's password field) */
    const r = await page(FILES[app], app === 'usage' ? { storage: { rd_usage_key: USAGE_KEY } } : {});
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(1500);
    const acted = await walk(r.page, STEPS, 7 + app.length);
    await settled(r);
    T.ok(acted > STEPS * 0.3, app + ': the walk acted ' + acted + ' times');
    const w = stateWrites(r);
    T.eq(app + ': wrote only what it may', w.filter((x) => !WRITES[app](x.path)).map((x) => x.path), []);
    T.eq(app + ': every write accepted', w.filter((x) => x.status !== 200).map((x) => x.method + ' ' + x.path + ' ' + x.status), []);
    T.eq(app + ': nothing left unsaved', await r.page.evaluate(() => /Saving…|Not saved|Offline/.test(document.body.innerText)), false);
    T.eq(app + ': no errors', clean(r), []);
    console.log('   ' + app + ': ' + acted + ' actions, ' + w.length + ' writes');
    await r.close();
  }
});

add('View-only people never write documents', async () => {
  /* Orders (November 15): an engineer may act on no order, so nothing is written even without ?readonly */
  for (const [app, who] of [['planning', LEAD], ['planning', IC], ['execution', IC], ['mine', PRIYA], ['orders', PRIYA]]) {
    await broker.reset();
    const r = await page(FILES[app] + (app === 'execution' ? '?readonly=1' : app === 'mine' ? '?readonly=1&quarter=all' : ''), { hubSession: who });
    await r.page.waitForLoadState('networkidle');
    const acted = await walk(r.page, STEPS, 23 + app.length);
    await settled(r);
    T.ok(acted > STEPS * 0.3, app + ' as ' + who.orgRole + ': the walk acted ' + acted + ' times');
    T.eq(app + ' as ' + who.orgRole + ': nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
    T.eq(app + ' as ' + who.orgRole + ': no errors', clean(r), []);
    await r.close();
  }
});

/* ---------------------------------------------------------------------------------------------- My Projects */
add('My Projects: a reading and a percent key result save to the objective\'s own document; a 412; links', async () => {
  const r = await page(FILES.mine + '?quarter=all', { hubSession: PRIYA });
  await waitText(r, 'Lock Tera 25-30-R5 components');
  T.ok(await has(r, '1 project: the objective you own, and 3 experiments you run in Toru’s objective.'), 'Priya: her objective and her experiments in Toru’s');
  await r.page.getByRole('button', { name: 'Expand all' }).click();
  const val = r.page.getByRole('button', { name: 'Post a reading for Interfacial contact resistance', exact: true });
  await val.click();
  const input = r.page.getByLabel('New value for Interfacial contact resistance');
  await input.fill('9');
  await input.press('Enter');
  await waitText(r, 'Reading posted.');
  await live.waitFor(async () => puts(r).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the PUT of EXEC-DIV-EL' });
  const doc = (await broker.get('EXEC-DIV-EL')).doc;
  const u = (doc.kpiUpdates || []).filter((x) => x.kpiId === 'KPI-EL-2026Q4-02-3-1').slice(-1)[0] || {};
  T.eq('the reading is on the broker, by her', [u.value, u.by], [9, 'priya@celadyne.com']);
  T.eq('SG-A1 passed on its own', ((doc.stageGates || []).find((g) => g.id === 'SG-EL-2026Q4-02-2') || {}).completionMethod, 'auto');
  T.eq('only EXEC-DIV-EL written', puts(r).map((x) => x.path + ' ' + x.status), ['/state/EXEC-DIV-EL 200']);
  /* the title opens the objective in Execution, in a new tab */
  const link = r.page.locator('a.mine-olink', { hasText: 'Lock Tera 25-30-R5 components' }).first();
  T.eq('the link', [await link.getAttribute('href'), await link.getAttribute('target'), await link.getAttribute('rel')], ['execution_app.html?objective=OBJ-EL-2026Q4-02', '_blank', 'noopener']);
  const [tab] = await Promise.all([r.ctx.waitForEvent('page'), link.click()]);
  await tab.waitForLoadState('load');
  await tab.waitForFunction(() => document.body && document.body.innerText.includes('Loaded Electrolyzer.'), null, { timeout: 20000 });
  T.ok(/execution_app\.html\?objective=OBJ-EL-2026Q4-02$/.test(tab.url()), 'a new tab on Execution, by the objective');
  T.eq('Execution opened that objective', await tab.evaluate(() => (document.querySelector('h1') || {}).textContent || ''), 'Lock Tera 25-30-R5 components');
  await tab.close();
  T.eq('no hand-off left in this tab', await r.page.evaluate(() => sessionStorage.getItem('celadyne-calm-open')), null);
  /* another editor saves first */
  await broker.saveAs('EXEC-DIV-EL', (d) => { d.keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-1').progress = 64; });
  await r.page.getByRole('button', { name: 'Update KR1, % complete' }).click();
  const kr = r.page.getByLabel('New value for KR1, in %');
  await kr.fill('75');
  await kr.press('Enter');
  /* the later save wins, names what it replaced, and can put it back (safe saving, December 21) */
  await waitText(r, 'Your 75% replaced their 64%.');
  T.ok(puts(r).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 412), 'the stale save got 412');
  T.eq('hers on the broker', (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-1').progress, 75);
  await r.page.getByRole('button', { name: 'Put 64% back', exact: true }).click();
  await live.waitFor(async () => (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-1').progress === 64, { timeout: 10000, what: 'theirs back' });
  T.eq('their value on the broker and on the page', [(await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-1').progress, (await r.page.getByRole('button', { name: 'Update KR1, % complete' }).innerText()).trim()], [64, '64%']);
  await r.page.getByRole('button', { name: 'Update KR1, % complete' }).click();
  await kr.fill('75');
  await kr.press('Enter');
  await waitText(r, 'KR1 set to 75%.');
  await live.waitFor(async () => (await broker.get('EXEC-DIV-EL')).doc.keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-1').progress === 75, { timeout: 10000, what: 'KR1 at 75 on the broker' });
  T.ok(true, 'made again, it saves');
  await r.page.getByRole('button', { name: 'Settings' }).click();
  await waitText(r, 'Load from the broker');
  const st = await r.text();
  T.ok(!/Restore the sample data|Prototype with sample data/.test(st), 'Settings: no sample data');
  T.eq('the token is never on the page', st.includes(broker.token), false);
  T.eq('no errors', clean(r, /status of 412/), []);
  await r.close();
});

add('My Projects: a header opens its view of the objective in a new tab', async () => {
  const r = await page(FILES.mine + '?quarter=all', { hubSession: LEAD });
  await waitText(r, 'Lock Tera 25-30-R5 components');
  const kr = r.page.locator('[data-k="g:OBJ-EL-2026Q4-02:kr"] a.mine-glink');
  T.eq('Key results: its view by direct link', [await kr.getAttribute('href'), await kr.getAttribute('target')], ['execution_app.html?objective=OBJ-EL-2026Q4-02&view=krs', '_blank']);
  const [tab] = await Promise.all([r.ctx.waitForEvent('page'), kr.click()]);
  await tab.waitForLoadState('load');
  await tab.waitForFunction(() => document.body && document.body.innerText.includes('Freeze the porous transport layer spec'), null, { timeout: 20000 });
  T.ok(/execution_app\.html\?objective=OBJ-EL-2026Q4-02&view=krs$/.test(tab.url()), 'a new tab on the Key results view');
  T.ok(await tab.evaluate(() => !document.querySelector('nav[aria-label="Apps"]')), 'a view page: no sidebar');
  await tab.close();
  const rk = r.page.locator('[data-k="g:OBJ-EL-2026Q4-01:risk"] a.mine-glink');
  T.eq('Risks has no view: the app on its tab', await rk.getAttribute('href'), 'execution_app.html?objective=OBJ-EL-2026Q4-01&tab=risks');
  const [t2] = await Promise.all([r.ctx.waitForEvent('page'), rk.click()]);
  await t2.waitForLoadState('load');
  await t2.waitForFunction(() => document.body && document.body.innerText.includes('Loaded Electrolyzer.'), null, { timeout: 20000 });
  T.eq('Execution on the RAID log tab', await t2.evaluate(() => { const b = document.querySelector('nav[aria-label="Objective sections"] [aria-current="page"]'); return b ? b.textContent.trim() : ''; }), 'RAID log');
  await t2.close();
  T.eq('no hand-off left in this tab', await r.page.evaluate(() => sessionStorage.getItem('celadyne-calm-open')), null);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('My Projects: Team Projects for a lead, Sales objectives for Sam', async () => {
  let r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: LEAD });
  await waitText(r, 'Electrolyzer, the team you lead: 2 projects and 3 objectives.');
  T.eq('Team Projects is on', await r.page.getByRole('button', { name: 'Team Projects' }).getAttribute('aria-pressed'), 'true');
  for (const t of ['Qualify the 10-cell short stack for durability testing', 'Lock Tera 25-30-R5 components', 'Cut stack cost 18%']) T.ok(await has(r, t), 'Team Projects: ' + t);
  await r.page.getByRole('button', { name: 'Owned Projects' }).click();
  T.eq('the choice is remembered in this browser', await r.page.evaluate(() => localStorage.getItem('rd_mine_view')), 'owned');
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.mine + '?quarter=all', { hubSession: { email: 'sam@celadyne.com', orgRole: 'lead' } });
  await waitText(r, 'Close three utility pilot agreements');
  T.eq('a business objective opens in Sales', await r.page.locator('a.mine-olink', { hasText: 'Close three utility pilot agreements' }).first().getAttribute('href'), 'sales_app.html?objective=OBJ-BD-2026Q4-01');
  await r.page.getByRole('button', { name: 'Expand all' }).click();
  const val = r.page.getByRole('button', { name: 'Post a reading for Qualified pipeline value', exact: true });
  await val.click();
  const input = r.page.getByLabel('New value for Qualified pipeline value');
  await input.fill('4.05');
  await input.press('Enter');
  await live.waitFor(async () => puts(r).some((x) => x.path === '/state/BIZ-DIV-BD' && x.status === 200), { timeout: 10000, what: 'the PUT of BIZ-DIV-BD' });
  const u = (((await broker.get('BIZ-DIV-BD')).doc.kpiUpdates) || []).filter((x) => x.kpiId === 'KPI-BD-2026Q4-01-2-1').slice(-1)[0] || {};
  T.eq('the reading is on the broker, by him', [u.value, u.by], [4.05, 'sam@celadyne.com']);
  T.eq('only BIZ-DIV-BD written', puts(r).map((x) => x.path + ' ' + x.status), ['/state/BIZ-DIV-BD 200']);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('My Projects: the CTO and the CEO choose the divisions in their Team Projects', async () => {
  let r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: CTO });
  /* the lede once the documents are in ("…: 4 projects and 8 objectives."), not the one shown while loading */
  const loaded = () => r.page.waitForFunction(() => /: \d+ projects? and \d+ objectives?\./.test(((document.querySelector('.mine-head .sub') || {}).textContent) || ''), null, { timeout: 20000 });
  const lede = async () => ((await r.page.locator('.mine-head .sub').first().innerText()) || '').trim();
  await loaded();
  T.ok(/^R&D divisions: /.test(await lede()), 'the CTO: the R&D divisions by default');
  await r.page.getByRole('button', { name: 'Change divisions' }).click();
  await r.page.getByRole('radio', { name: /Every division/ }).check();
  await r.page.locator('aside[aria-label="Editor"] .sh-head').getByRole('button', { name: 'Close' }).click();
  await r.page.waitForTimeout(200);
  T.ok(/^Every division: /.test(await lede()), 'every division, once he chooses it');
  await r.page.reload();
  await loaded();
  T.ok(/^Every division: /.test(await lede()), 'kept in this browser after a reload');
  T.eq('nothing written, no /prefs', [stateWrites(r).length, r.log.broker.filter((x) => /^\/prefs\//.test(x.path)).length], [0, 0]);
  T.eq('no errors', clean(r), []);
  await r.close();
  r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: { email: 'dana@celadyne.com', orgRole: 'ceo' } });
  await loaded();
  T.ok(/^Business divisions: /.test(await lede()), 'the CEO: the business divisions by default');
  T.eq('no errors (CEO)', clean(r), []);
  await r.close();
});

add('My Projects: the panel above the tree', async () => {
  const r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: LEAD });
  await r.page.waitForSelector('[data-k="roll"]', { timeout: 20000 });
  const p = r.page;
  T.ok(await p.evaluate(() => { const s = document.querySelector('[data-k="scope"]'); return !!s && !!s.querySelector('select[aria-label="Quarter"]') && !!s.querySelector('[aria-label="View"]'); }), 'the view and the quarter sit beside the title');
  const objs = await p.locator('.mine-row.k-obj').count();
  T.eq('the panel counts the objectives in the tree', (await p.locator('[data-k="roll-objs"] .mine-fv').innerText()).trim(), String(objs));
  T.eq('a timeline row for each', await p.locator('[data-k="roll-timeline"] .mine-tlrow.is-obj').count(), objs);
  const dot = p.locator('[data-k="roll-spread"] .mine-dot').first();
  const name = String(await dot.getAttribute('aria-label')).split(': ')[0];   /* its title is its aria-label since help (December 8) */
  const treeTop = () => p.evaluate(() => document.querySelector('[data-k="tree"]').getBoundingClientRect().top);
  const top0 = await treeTop();
  await dot.click();
  await p.waitForTimeout(900);
  T.eq('a dot filters the tree to its objective', [await p.getByLabel('Filter by name').inputValue(), await p.locator('.mine-row.k-obj').count()], [name, 1]);
  const top = await treeTop();
  T.ok(top0 > 400 && top >= -2 && top < 120, 'and scrolls the tree up into view (its top from ' + Math.round(top0) + ' to ' + Math.round(top) + ')');
  await p.getByRole('button', { name: 'Show them below' }).click();
  await p.waitForTimeout(200);
  T.eq('Show them below: every reading due', [await p.getByLabel('Filter by name').inputValue(), await p.locator('.mine-due').getAttribute('aria-pressed')], ['', 'true']);
  const rows0 = await p.locator('[data-k="roll-timeline"] .mine-tlrow').count();
  await p.getByRole('button', { name: 'Fold Tera component lock' }).click();
  T.eq('a project folds on the timeline', await p.locator('[data-k="roll-timeline"] .mine-tlrow').count(), rows0 - 2);
  await p.getByRole('button', { name: 'Open Tera component lock' }).click();
  T.eq('and opens', await p.locator('[data-k="roll-timeline"] .mine-tlrow').count(), rows0);
  const labels = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('.mine-mon > span')).filter((x) => x.textContent.trim()).map((x) => x.getBoundingClientRect()); let n = 0; for (let i = 1; i < b.length; i++) if (b[i].left < b[i - 1].right + 2) n++; return n; });
  T.eq('month labels never overlap', labels, 0);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

add('My Projects: Group and sort arranges the timeline and the tree; the mark is the time elapsed', async () => {
  const r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: CTO });
  await r.page.waitForSelector('[data-k="roll"]', { timeout: 20000 });
  const p = r.page;
  /* Group and sort (round 6's A): a button after the quarter menu; Group by and Sort by only in its popover */
  const btn = p.locator('[data-k="group-sort"]'), pop = p.locator('[data-k="group-sort-pop"]');
  const tinted = async () => /\bon\b/.test(await btn.getAttribute('class'));
  const focusIn = () => p.evaluate(() => { const a = document.activeElement; return a ? (a.closest('[data-k="group-sort-pop"]') ? 'popover' : a.getAttribute('data-k') || a.tagName) : ''; });
  /* where the popover sits: under the button, its right edge on the button's, inside the window, on top of the page */
  const placed = () => p.evaluate(() => {
    const a = document.querySelector('[data-k="group-sort-pop"]').getBoundingClientRect(), b = document.querySelector('[data-k="group-sort"]').getBoundingClientRect();
    const pts = [[a.left + 8, a.top + 8], [a.right - 8, a.top + 8], [a.left + a.width / 2, a.bottom - 8], [a.right - 8, a.bottom - 8]];
    const onTop = pts.every(([x, y]) => { const t = document.elementFromPoint(x, y); return !!(t && t.closest('[data-k="group-sort-pop"]')); });
    return { under: a.top >= b.bottom - 0.5 && a.top - b.bottom < 12, rightAligned: Math.abs(a.right - b.right) < 1, inside: a.left >= 0 && a.right <= window.innerWidth, onTop: onTop };
  });
  T.eq('closed: the button untinted, no Group by or Sort by on the page', [await btn.getAttribute('aria-expanded'), await tinted(), await pop.count(), await p.getByLabel('Sort by').count()], ['false', false, 0, 0]);
  T.ok(await p.evaluate(() => { const q = document.querySelector('[data-k="scope"] select[aria-label="Quarter"]'), b = document.querySelector('[data-k="group-sort"]'); return !!q && !!(q.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && Math.abs(q.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2; }), 'beside the quarter menu, on its row');
  await btn.click();
  await pop.waitFor({ timeout: 5000 });
  await p.waitForTimeout(150);
  T.eq('it opens: under the button, in the window, nothing over it; it takes the focus', [await placed(), await focusIn()], [{ under: true, rightAligned: true, inside: true, onTop: true }, 'popover']);
  await p.keyboard.press('Shift+Tab');
  T.eq('Shift+Tab: back to the button', await focusIn(), 'group-sort');
  await p.keyboard.press('Escape');
  T.eq('Escape there closes it', [await pop.count(), await btn.getAttribute('aria-expanded')], [0, 'false']);
  await p.keyboard.press('Enter');
  await pop.waitFor({ timeout: 5000 });
  await p.waitForTimeout(150);
  await p.keyboard.press('Tab');
  T.eq('Enter opens it from the keyboard; Tab goes to its first control', await p.evaluate(() => { const a = document.activeElement; return [!!a.closest('[data-k="group-sort-pop"]'), a.getAttribute('aria-label')]; }), [true, 'Close']);
  await p.getByLabel('Group by', { exact: true }).selectOption('division');
  await p.getByLabel('Add a grouping level').selectOption('project');
  await p.getByLabel('Sort by').selectOption('score');
  await p.waitForTimeout(250);
  T.eq('still open after three changes; the button tinted; the arrangement in words', [await pop.count(), await tinted(), (await p.locator('[data-k="group-sort-words"]').textContent()).trim()], [1, true, 'Grouped by division, then project, lowest score first.']);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(100);
  T.eq('Escape closes it and puts the focus back on the button', [await pop.count(), await focusIn()], [0, 'group-sort']);
  /* the tree's groups and objectives, and the timeline's rows, in order; each project's scores as shown */
  const seen = () => p.evaluate(() => {
    const tree = Array.from(document.querySelectorAll('[data-k="tree"] .mine-row')).filter((x) => /\bk-(set|proj|obj)\b/.test(x.className));
    const tl = Array.from(document.querySelectorAll('[data-k="roll-timeline"] .mine-tlrow')).map((x) => x.getAttribute('data-k').replace(/^tlp:/, 'p:').replace(/^tlo:/, 'o:'));
    const groups = [];
    tree.forEach((x) => { if (/\bk-(set|proj)\b/.test(x.className)) groups.push([]); else if (groups.length) { const t = (x.querySelector('.mine-score') || {}).textContent; groups[groups.length - 1].push(t ? Number(t) : null); } });
    return { tree: tree.map((x) => x.getAttribute('data-k')), tl: tl, groups: groups };
  });
  let v = await seen();
  T.ok(v.tree.length > 0 && v.tree[0].indexOf('p:division:') === 0, 'divisions head the tree');
  T.eq('the timeline: the same layers in the same order', v.tl, v.tree);
  T.ok(v.groups.every((g) => g.every((x, i) => i === 0 || x == null || (g[i - 1] != null && g[i - 1] <= x))), 'lowest score first in each group, unscored last');
  T.eq('kept in this browser', JSON.parse(await p.evaluate(() => localStorage.getItem('rd_mine_arrange'))), { gb: ['division', 'project'], sort: 'score' });
  await p.reload();
  await p.waitForSelector('[data-k="roll"]', { timeout: 20000 });
  T.eq('after a reload: tinted, named with the arrangement', [await tinted(), await btn.getAttribute('aria-label')], [true, 'Group and sort: Grouped by division, then project, lowest score first.']);
  await btn.click();
  T.eq('after a reload', [await p.getByLabel('Group by, level 1').inputValue(), await p.getByLabel('Group by, level 2').inputValue(), await p.getByLabel('Sort by').inputValue()], ['division', 'project', 'score']);
  /* a click outside it (on a timeline caret) closes it and goes no further; the next click folds */
  const n0 = await p.locator('[data-k="roll-timeline"] .mine-tlrow').count();
  const caret = p.locator('[data-k="roll-timeline"] .mine-tlrow.is-set').first().locator('button.mine-car');
  await caret.scrollIntoViewIfNeeded();   /* What's new's banner (December 8, until read) can put it just below the fold */
  const car = await caret.boundingBox();
  await p.mouse.click(car.x + car.width / 2, car.y + car.height / 2);
  T.eq('a click outside closes it, and nothing under it happens', [await pop.count(), await p.locator('[data-k="roll-timeline"] .mine-tlrow').count()], [0, n0]);
  await p.locator('[data-k="roll-timeline"] .mine-tlrow.is-set').first().locator('button.mine-car').click();
  T.ok((await p.locator('[data-k="roll-timeline"] .mine-tlrow').count()) < n0, 'a division folds on the timeline');
  await btn.click();
  await p.getByRole('button', { name: 'Remove the division level' }).click();
  await p.waitForTimeout(100);
  T.eq('removing a level keeps the popover open, and the focus in it', [await pop.count(), await focusIn()], [1, 'popover']);
  await p.getByRole('button', { name: 'Remove the project level' }).click();
  await p.waitForTimeout(150);
  v = await seen();
  T.eq('no levels: one list, the timeline alike', [v.tree.every((k) => k.indexOf('o:') === 0), v.tl], [true, v.tree]);
  await p.getByRole('button', { name: 'Back to the default' }).click();
  await p.waitForTimeout(150);
  T.eq('Back to the default: Project, Planning order, untinted, nothing kept; still open, the focus in it', [await p.getByLabel('Group by', { exact: true }).inputValue(), await p.getByLabel('Sort by').inputValue(), await tinted(), await p.evaluate(() => localStorage.getItem('rd_mine_arrange')), await pop.count(), await focusIn()], ['project', '', false, null, 1, 'popover']);
  await p.getByRole('button', { name: 'Close', exact: true }).click();
  await p.waitForTimeout(100);
  T.eq('Close closes it and puts the focus back on the button', [await pop.count(), await focusIn()], [0, 'group-sort']);
  /* a phone: the controls keep to the right, so the popover stays in the window */
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  await btn.click();
  T.eq('on a phone, it fits the window', await placed(), { under: true, rightAligned: true, inside: true, onTop: true });
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForTimeout(200);
  /* the mark: the share of this quarter gone by, on the page's own clock */
  const m = await p.evaluate(() => {
    const el = document.querySelector('.mine-elapsed'), plot = document.querySelector('.mine-plot'), lab = document.querySelector('.mine-mlbl');
    const a = el.getBoundingClientRect(), b = plot.getBoundingClientRect(), c = lab.getBoundingClientRect();
    const key = Array.from(document.querySelectorAll('.mine-zk')).map((x) => x.getBoundingClientRect());
    return { at: (a.left + a.width / 2 - b.left) / b.width * 100, label: lab.textContent.trim(), clear: key.every((k) => k.top >= c.bottom - 0.5) && c.left >= b.left - 1 && c.right <= b.right + 1 };
  });
  const now = new Date(), y = now.getFullYear(), qn = Math.floor(now.getMonth() / 3);
  const d0 = Date.UTC(y, qn * 3, 1), d1 = Date.UTC(y, qn * 3 + 3, 1) - 864e5, td = Date.UTC(y, now.getMonth(), now.getDate());
  const e = Math.max(0, Math.min(1, (td - d0) / (d1 - d0))) * 100;
  T.ok(Math.abs(m.at - e) < 0.6, 'the mark at the time elapsed in this quarter (' + m.at.toFixed(1) + '%, ' + e.toFixed(1) + '% by the date)');
  T.eq('its label, inside the line and clear of the key', [m.label, m.clear], [Math.round(e) + '% elapsed', true]);
  T.eq('nothing written', stateWrites(r).map((x) => x.method + ' ' + x.path), []);
  T.eq('no errors', clean(r), []);
  await r.close();
});

/* The quarter My Projects opens on (December 7): the current quarter, by the page's own date; ?quarter=active names it,
   as in Execution; ?quarter=later is this quarter and later, what the page opened on before */
add('My Projects: opens on the current quarter; ?quarter=later opens on this quarter and later', async () => {
  const P = (await broker.get('portfolio')).doc;
  const open = async (q) => {
    const r = await page(FILES.mine + (q || ''), { hubSession: LEAD });
    await r.page.getByRole('combobox', { name: 'Quarter', exact: true }).waitFor({ timeout: 20000 });
    await r.page.waitForLoadState('networkidle');
    return r;
  };
  const r = await open();
  const p = r.page, sel = p.getByRole('combobox', { name: 'Quarter', exact: true });
  const NOWQ = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + 'Q' + (Math.floor(d.getMonth() / 3) + 1); });
  const tree = async () => (await live.words(p, '[data-k="tree"]')).replace(/\s+/g, ' ');
  const his = P.objectives.filter((o) => (o.owner || []).indexOf(LEAD.email) >= 0);
  T.eq('the quarter menu: the current quarter', await sel.inputValue(), NOWQ);
  const t1 = await tree();
  T.ok(his.filter((o) => o.quarter === NOWQ).every((o) => t1.includes(o.statement)), 'his objectives this quarter are listed');
  T.ok(his.filter((o) => o.quarter !== NOWQ).every((o) => !t1.includes(o.statement)), 'other quarters\' are not');
  await sel.selectOption('');
  await p.waitForTimeout(300);
  const t2 = await tree();
  T.ok(his.filter((o) => String(o.quarter) > NOWQ).every((o) => t2.includes(o.statement)), 'This quarter and later: his later quarters too');
  T.eq('no errors', clean(r), []);
  await r.close();
  for (const [q, want] of [['?quarter=later', ''], ['?quarter=active', NOWQ]]) {
    const r2 = await open(q);
    T.eq(q + ': the quarter menu', await r2.page.getByRole('combobox', { name: 'Quarter', exact: true }).inputValue(), want);
    T.eq(q + ': nothing written, no errors', [stateWrites(r2).length, clean(r2)], [0, []]);
    await r2.close();
  }
});

/* ---------------------------------------------------------------------------------------------- Usage (November 30) */
const isoDay = (k) => { const d = new Date(Date.now() + k * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const shortDay = (iso) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(iso.slice(5, 7)) - 1] + ' ' + Number(iso.slice(8));
async function usageRows(from, to) {
  const r = await broker.api('/usage/days?from=' + from + '&to=' + to, { token: USAGE_KEY });
  if (r.status !== 200) throw new Error('GET /usage/days -> ' + r.status);
  return r.body.rows.map((x) => Object.fromEntries(r.body.cols.map((c, i) => [c, x[i]])));
}
/* the page goes out of sight (another tab, a closed laptop): it sends what it counted, with keepalive */
const hidePage = (r) => r.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
const usagePosts = (r) => r.log.broker.filter((x) => x.path === '/usage');
/* by the quarter hour (December 1): the broker's rows from quarter hour a to b (since 1970, UTC), with the key */
async function slotRowsOf(a, b) {
  const r = await broker.api('/usage/slots?from=' + a + '&to=' + b, { token: USAGE_KEY });
  if (r.status !== 200) throw new Error('GET /usage/slots -> ' + r.status);
  return r.body.rows.map((x) => Object.fromEntries(r.body.cols.map((c, i) => [c, x[i]])));
}
const qNow = () => Math.floor(Date.now() / 900000);
/* summed by app, kind, key and tab, in key order: rows from two quarter hours come in a different order from the day's */
const byCount = (list) => {
  const s = {};
  list.forEach((x) => { const k = x.app + ':' + x.kind + ':' + x.key + ':' + x.tab; s[k] = (s[k] || 0) + x.n; });
  return Object.fromEntries(Object.keys(s).sort().map((k) => [k, s[k]]));
};

add('Usage: every app counts to the broker; only the Usage page reads the counts, with its key', async () => {
  /* a clean start: the pages of the sections before counted too, and a walk may have changed the settings */
  const roster = ((await broker.api('/roster')).body || {}).users || [];
  for (const u of roster) await broker.api('/usage/forget', { method: 'POST', body: { email: u.email }, token: USAGE_KEY });
  T.eq('the settings back to the defaults', (await broker.api('/usage/settings', { method: 'PATCH', body: { keepDays: 396, includeMe: false, resolution: 'day' }, token: USAGE_KEY })).status, 200);
  const today = isoDay(0), yday = isoDay(-1);
  T.eq('nothing counted for anyone on the roster', (await usageRows(isoDay(-30), today)).filter((x) => x.email).length, 0);

  /* each app, as the CTO: a key pressed (an active minute), then its counts go. Execution's after the minute, as
     they do while someone works; the others' when the page goes out of sight, with keepalive */
  const APPKEY = { planning: 'plan', execution: 'exec', sales: 'sales', spec: 'spec', mine: 'mine', orders: 'orders' };
  for (const app of Object.keys(APPKEY)) {
    const r = await page(FILES[app]);
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(1500);
    await r.page.keyboard.press('Shift');
    if (app === 'execution') await live.waitFor(async () => usagePosts(r).length > 0, { timeout: 75000, what: 'Execution\'s counts after a minute' });
    else { await hidePage(r); await live.waitFor(async () => usagePosts(r).length > 0, { timeout: 10000, what: app + '\'s counts when hidden' }); }
    T.ok(usagePosts(r).every((x) => x.method === 'POST' && x.status === 204), app + ': its counts went as POST /usage and were taken (204)');
    T.eq(app + ': nothing links to the Usage page', await r.page.locator('a[href*="usage_app"]').count(), 0);
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
  const rows = (await usageRows(today, today)).filter((x) => x.email === CTO.email);
  for (const app of Object.keys(APPKEY)) {
    const kinds = new Set(rows.filter((x) => x.app === APPKEY[app]).map((x) => x.kind));
    T.ok(kinds.has('open') && kinds.has('tab') && kinds.has('active'), app + ': its opening, its tab and an active minute are on the broker, for the CTO');
  }
  T.ok(rows.length > 0 && rows.every((x) => x.src === 'direct' && x.dev === 'desktop'), 'opened directly, on a desktop');
  /* the same counts by the quarter hour (December 1): summed, each app's are the day's */
  const qs = (await slotRowsOf(qNow() - 96, qNow())).filter((x) => x.email === CTO.email);
  T.eq('by the quarter hour too, adding up to the day\'s counts', byCount(qs), byCount(rows));
  T.ok(qs.length > 0 && qs.every((x) => Number.isInteger(x.q) && x.q <= qNow()), 'each in a quarter hour so far');
  T.eq('the broker token can\'t read usage', (await broker.api('/usage/days?from=' + today + '&to=' + today)).status, 401);
  /* yesterday's counts from two people's pages, sent as their pages send them */
  for (const [who, app, tab, min] of [[LEAD.email, 'exec', 'gates', 35], [IC.email, 'mine', 'mine', 20]]) {
    const r = await broker.api('/usage', { method: 'POST', body: { client: 'calm-2', email: who, app: app, src: 'direct', dev: 'desktop', counts: [[yday, 'open', '', tab, 1], [yday, 'active', '', tab, min]] } });
    T.eq('a page\'s counts for ' + who + ' taken', r.status, 204);
  }

  /* the Usage page: nothing without its key; a wrong key loads nothing and isn't kept; the right one opens it */
  let r = await page(FILES.usage);
  await waitText(r, 'Usage needs its key');
  await r.page.waitForLoadState('networkidle');
  T.eq('usage: nothing of usage asked for without the key', r.log.broker.filter((x) => /^\/usage/.test(x.path)).map((x) => x.path), []);
  await r.page.getByRole('textbox', { name: 'Usage key', exact: true }).fill('not-the-key');
  await r.page.getByRole('button', { name: 'Open usage', exact: true }).click();
  await waitText(r, 'That key didn’t open usage. Nothing was loaded.');
  T.eq('usage: a wrong key isn\'t kept', await r.page.evaluate(() => localStorage.getItem('rd_usage_key')), null);
  await r.page.getByRole('textbox', { name: 'Usage key', exact: true }).fill(USAGE_KEY);
  await r.page.getByRole('textbox', { name: 'Usage key', exact: true }).press('Enter');
  await waitText(r, 'People active');
  T.eq('usage: the key is kept in this browser', await r.page.evaluate(() => localStorage.getItem('rd_usage_key')), USAGE_KEY);
  T.eq('usage: its calls', r.log.broker.filter((x) => /^\/usage/.test(x.path)).map((x) => x.method + ' ' + x.path + ' ' + x.status),
    ['GET /usage/settings 401', 'GET /usage/settings 200', 'GET /usage/days 200']);
  T.eq('usage: people active in the last 7 days (Toru and Maya; the CTO left out)', (await r.page.locator('[data-k="us-t-people"] .v').innerText()).trim().split(/\s/)[0], '2');
  T.ok(await has(r, 'you left out.'), 'usage: says the CTO is left out');
  await r.page.getByRole('switch', { name: 'Include me' }).click();
  await waitText(r, 'you included.');
  await r.page.getByRole('button', { name: 'People', exact: true }).click();
  await waitText(r, 'Active days, last 28');
  T.ok(await has(r, 'Last active ' + shortDay(yday) + '.'), 'usage: People says when someone was last active');
  T.ok(await has(r, 'Last active ' + shortDay(today) + '.'), 'usage: and the CTO, included, active today');

  /* Settings: the kept span and a person's history, on the broker, with the key */
  await r.page.getByRole('button', { name: 'Settings', exact: true }).click();
  await r.page.getByLabel('Keep usage for', { exact: true }).selectOption('183');
  await waitText(r, 'Usage is kept for 6 months.');
  T.eq('usage: kept 6 months, on the broker', (await broker.api('/usage/settings', { token: USAGE_KEY })).body.keepDays, 183);
  /* the time resolution (December 1): 15 minutes, on the broker, and Toru's quarter hour half an hour ago shows (his
     history goes next, so Maya's last day stays yesterday for the link below) */
  const q1 = qNow();
  T.eq('a page\'s counts by the quarter hour taken', (await broker.api('/usage', { method: 'POST', body: { client: 'calm-2', email: LEAD.email, app: 'exec', src: 'direct', dev: 'desktop',
    counts: [[today, 'active', '', 'gates', 12]], slots: [[q1 - 2, 'active', '', 'gates', 12]] } })).status, 204);
  const n0 = r.log.broker.length;
  await r.page.getByLabel('Time resolution', { exact: true }).selectOption('15m');
  await waitText(r, 'Shown by the quarter hour now.');
  T.eq('usage: 15 minutes, on the broker', (await broker.api('/usage/settings', { token: USAGE_KEY })).body.resolution, '15m');
  T.eq('usage: the change, then what it reads, quarter hours too', r.log.broker.slice(n0).filter((x) => /^\/usage/.test(x.path)).map((x) => x.method + ' ' + x.path + ' ' + x.status),
    ['PATCH /usage/settings 200', 'GET /usage/settings 200', 'GET /usage/days 200', 'GET /usage/slots 200']);
  await r.page.getByRole('button', { name: 'People', exact: true }).click();
  await waitText(r, 'Active quarter hours, last 24');
  const toruRow = (await r.page.locator('[data-k="us-p-' + LEAD.email + '"]').innerText()).replace(/\s+/g, ' ');
  T.ok(/\b12 min\b/.test(toruRow), 'usage: People by the quarter hour shows Toru\'s: ' + toruRow);
  await r.page.getByRole('button', { name: 'Overview', exact: true }).click();
  await waitText(r, 'People active each quarter hour');
  T.eq('usage: 96 quarter hours to a chart, close together', [await r.page.locator('.us-dense').count(), await r.page.locator('[data-k="us-ppl"] .us-bar').count()], [2, 96]);
  await r.page.getByRole('button', { name: 'Settings', exact: true }).click();
  await r.page.getByLabel('Time resolution', { exact: true }).selectOption('day');
  await waitText(r, 'Shown by the day now.');
  T.eq('usage: back to Day, on the broker', (await broker.api('/usage/settings', { token: USAGE_KEY })).body.resolution, 'day');
  await r.page.getByLabel('Person', { exact: true }).selectOption(LEAD.email);
  await r.page.getByRole('button', { name: /^Delete Toru/ }).click();
  await r.page.getByRole('button', { name: 'Delete usage', exact: true }).click();
  await waitText(r, 'usage is deleted.');
  T.eq('usage: Toru\'s counts are gone from the broker', (await usageRows(isoDay(-30), today)).filter((x) => x.email === LEAD.email).length, 0);
  T.eq('usage: the page wrote no document and counted nothing of itself', r.log.broker.filter((x) => /^\/state\//.test(x.path) && x.method !== 'GET' || x.path === '/usage').length, 0);
  T.eq('usage: no errors but the wrong key\'s 401', clean(r, PROVOKED), []);
  await r.close();

  /* a link to a person, with the key already in this browser */
  r = await page(FILES.usage + '?person=' + IC.email, { storage: { rd_usage_key: USAGE_KEY } });
  await waitText(r, 'Plan versions committed');
  T.ok(await has(r, 'Maya Okafor') && await has(r, 'Last active ' + shortDay(yday) + '.'), 'usage: ?person= opens that person');
  T.eq('usage: no errors', clean(r), []);
  await r.close();

  /* as the counts come in (December 3, A-1 to A-4): the page's own clock run on a minute reads the settings and the
     last three days again, and the figures follow; Refresh reads them at once; nothing is written */
  r = await page(FILES.usage, { storage: { rd_usage_key: USAGE_KEY }, goto: false });
  await r.page.clock.install();
  const dayReads = [];
  r.page.on('request', (q) => { const u = new URL(q.url()); if (u.pathname === '/usage/days') dayReads.push(u.search); });
  await r.page.goto(site.url(FILES.usage));
  await waitText(r, 'People active');
  const upd = async () => (await r.page.locator('[data-k="us-upd"]').innerText()).trim();
  const tile = async (k) => (await r.page.locator('[data-k="us-t-' + k + '"] .v').innerText()).trim().split(/\s/)[0];
  T.ok(/^Updated \d{1,2}:\d{2} [AP]M$/.test(await upd()), 'usage: says when the figures were read: ' + await upd());
  T.eq('usage: Refresh beside it', await r.page.getByRole('button', { name: 'Refresh', exact: true }).count(), 1);
  const people0 = await tile('people');
  T.eq('a page\'s counts for Toru, yesterday, taken', (await broker.api('/usage', { method: 'POST', body: { client: 'calm-2', email: LEAD.email, app: 'exec', src: 'direct', dev: 'desktop',
    counts: [[yday, 'open', '', 'gates', 1], [yday, 'active', '', 'gates', 15]] } })).status, 204);
  const n1 = r.log.broker.length;
  await r.page.clock.fastForward(61000);
  await live.waitFor(async () => (await tile('people')) === String(Number(people0) + 1), { timeout: 10000, what: 'Toru counted a minute on' });
  T.eq('usage: a minute on, the settings and the last three days read again, and nothing else of usage',
    [r.log.broker.slice(n1).filter((x) => /^\/usage/.test(x.path)).map((x) => x.method + ' ' + x.path + ' ' + x.status), dayReads.slice(-1)],
    [['GET /usage/settings 200', 'GET /usage/days 200'], ['?from=' + isoDay(-2) + '&to=' + today]]);
  const time0 = await tile('time');
  T.eq('a page\'s counts for Maya, yesterday, taken', (await broker.api('/usage', { method: 'POST', body: { client: 'calm-2', email: IC.email, app: 'mine', src: 'direct', dev: 'desktop',
    counts: [[yday, 'active', '', 'mine', 30]] } })).status, 204);
  const n2 = r.log.broker.length;
  await r.page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await live.waitFor(async () => (await tile('time')) !== time0, { timeout: 10000, what: 'Maya\'s minutes after Refresh' });
  T.eq('usage: Refresh reads them at once', r.log.broker.slice(n2).filter((x) => /^\/usage/.test(x.path)).map((x) => x.method + ' ' + x.path + ' ' + x.status),
    ['GET /usage/settings 200', 'GET /usage/days 200']);
  T.eq('usage: still wrote nothing and counted nothing of itself', r.log.broker.filter((x) => (/^\/state\//.test(x.path) && x.method !== 'GET') || x.path === '/usage').length, 0);
  T.eq('usage: no errors', clean(r), []);
  await r.close();
  await broker.api('/usage/settings', { method: 'PATCH', body: { keepDays: 396, includeMe: false, resolution: 'day' }, token: USAGE_KEY });
});

/* ---------------------------------------------------------------------------------------------- the Analysis Portal (December 1) */
/* The portal at its own address counts its use as the apps do and posts the counts to its server, which passes them
   on to the broker with the broker's usage-only token (USAGE_POST_TOKEN). Since December 3 the portal has its own
   sign-in: the Hub's email and PIN, which its server has this run's broker check (POST /auth/pin, with SIGNIN_TOKEN)
   against the users bin, the PIN hashed as the Hub hashes it; the counts are named by that sign-in. --portal DIR (the
   analysis-portal-lite folder): its real server runs here (portal_up.py, python -I; no JSONBin, nothing stored
   anywhere). Skipped without it. */
const PORTAL_DIR = arg('--portal', process.env.RD_PORTAL_DIR || '');
const PORTAL_PROD = 'https://analysis-portal-production.up.railway.app';
const USAGE_POST = 'e2e-usage-post-token';
const SIGNIN_TOKEN = 'e2e-signin-token';
const SESSION_SECRET = 'e2e-session-secret';
/* the Hub's portal tile, word for word as it goes in the Hub's tools list (url of 'analysis-portal') */
const HUB_TILE = "(s) => 'https://analysis-portal-production.up.railway.app/' + (s && s.email ? '#hub=' + btoa(JSON.stringify({ email: s.email, expiresAt: s.expiresAt })) : '')";
const tileTo = (server, who) => (0, eval)(HUB_TILE)(live.hubSession(who.email, who.orgRole, who.ttlMs)).replace(PORTAL_PROD, server);
/* the Hub's deriveHash, line for line, in Node's WebCrypto: a PIN as the Hub stores it */
async function hubPinHash(pin, saltB64, iterations) {
  const subtle = require('crypto').webcrypto.subtle;
  const baseKey = await subtle.importKey('raw', new TextEncoder().encode(pin), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(Buffer.from(saltB64, 'base64')), iterations: iterations, hash: 'SHA-256' }, baseKey, 256);
  return Buffer.from(new Uint8Array(bits)).toString('base64');
}
/* PINs for some of the sample's people, set in the users bin as the Hub sets them (and anything else changed in their
   records); the broker restarted, so it reads the bin afresh. The section after resets the bin. */
async function setPeople(change) {
  const rec = (await broker.readDoc('users')).record;
  for (const u of rec.users) {
    const c = change[u.email];
    if (!c) continue;
    if (c.pin) { const salt = Buffer.from('e2e salt for ' + u.email).toString('base64'); Object.assign(u, { salt: salt, iterations: 2000, pinHash: await hubPinHash(c.pin, salt, 2000) }); }
    if ('disabled' in c) u.disabled = c.disabled;
  }
  await broker.writeRaw('users', rec);
  await broker.restart();
}
/* a sign-in as the portal's server signs it (app/signin.py), standing in for time passing */
function portalCookie(url, p) {
  const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const body = b64u(JSON.stringify(p));
  const mac = require('crypto').createHmac('sha256', SESSION_SECRET).update('v1.' + body).digest();
  return { name: 'portal_session', value: 'v1.' + body + '.' + b64u(mac), domain: new URL(url).hostname, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' };
}
/* the portal's cookies in a browser (Playwright's filter by address leaves out Secure ones at an http:// address) */
const portalCookies = async (ctx) => (await ctx.cookies()).filter((c) => c.domain === '127.0.0.1' && /^portal_/.test(c.name));
/* the portal's real server (portal_up.py, run isolated from another folder): {url, stop()} */
function startPortal(dir, o) {
  const args = ['-I', path.join(__dirname, 'portal_up.py'), path.resolve(dir), '--exit-with-parent'];
  if (o.usageUrl) args.push('--usage-url', o.usageUrl, '--usage-token', o.usageToken);
  if (o.jobsDir) args.push('--jobs-dir', o.jobsDir);
  if (o.adminCode) args.push('--admin-code', o.adminCode);
  if (o.signinToken) args.push('--signin-token', o.signinToken, '--session-secret', o.sessionSecret);
  if (o.signin) args.push('--signin', o.signin);
  if (o.frameAncestors) args.push('--frame-ancestors', o.frameAncestors);
  if (o.store) args.push('--store-url', o.store.url, '--store-key', o.store.key, '--store-index', o.store.index);
  if (o.executionUrl) args.push('--execution-url', o.executionUrl);
  const group = process.platform !== 'win32';
  const proc = require('child_process').spawn(process.env.RD_PYTHON || (group ? 'python3' : 'python'), args, { cwd: os.tmpdir(), stdio: ['ignore', 'pipe', 'pipe'], detached: group });
  const err = [];
  /* the server and the processes its analyses run in */
  const kill = (sig) => { try { if (group) process.kill(-proc.pid, sig); else proc.kill(sig); } catch (e) { /* gone */ } };
  const stop = () => new Promise((resolve) => {
    if (proc.exitCode != null || proc.signalCode != null) { kill('SIGKILL'); resolve(); return; }
    const t = setTimeout(() => kill('SIGKILL'), 5000);
    proc.once('exit', () => { clearTimeout(t); kill('SIGKILL'); resolve(); });
    kill('SIGTERM');
  });
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => { stop(); reject(new Error('portal_up gave no PORTAL_URL in 120 s\n' + err.slice(-20).join('\n'))); }, 120000);
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d;
      const m = /^PORTAL_URL=(\S+)$/m.exec(buf);
      if (m && !done) { done = true; clearTimeout(timer); resolve({ url: m[1], stop: stop, stderr: () => err.join('\n') }); }
    });
    proc.stderr.on('data', (d) => { err.push(...String(d).split('\n')); if (err.length > 400) err.splice(0, err.length - 400); });
    proc.on('exit', (code, sig) => { if (!done) { done = true; clearTimeout(timer); reject(new Error('portal_up exited with ' + (sig || code) + '\n' + err.slice(-20).join('\n'))); } });
  });
}
/* a stepped polarization run as a potentiostat writes it: ten current holds of a minute each (dv: a cell a little
   worse or better) */
function polcurveCsv(dv) {
  let x = 7;
  const noise = () => { x = (x * 1103515245 + 12345) % 2147483648; return (x / 2147483648 - 0.5) * 0.002; };
  const rows = ['Elapsed Time (s),Step Number,Voltage (V),Current (A)'];
  let t = 0;
  [0.5, 1, 2, 4, 6, 8, 10, 12, 15, 20].forEach((amps, i) => {
    for (let k = 0; k < 60; k++) rows.push([t++, i + 1, (1.40 + (dv || 0) + 0.06 * Math.log10(amps / 0.1) + 0.012 * amps + noise()).toFixed(5), (amps + noise()).toFixed(5)].join(','));
  });
  return rows.join('\n') + '\n';
}
/* the portal page's one CDN script (JSZip), from a local copy when there is one; blocked otherwise, and only zipped
   uploads need it */
const JSZIP = [() => require.resolve('jszip/dist/jszip.min.js'), () => '/opt/npm-tools/node_modules/jszip/dist/jszip.min.js']
  .map((f) => { try { return f(); } catch (e) { return null; } }).find((f) => f && fs.existsSync(f));
const PORTAL_CDN = JSZIP ? { 'cdnjs\\.cloudflare\\.com/ajax/libs/jszip/': JSZIP } : {};
/* the portal reads its stored runs from JSONBin, which this run doesn't reach: its 502s are expected here */
const NO_STORE = /status of 502 \(Bad Gateway\) \(http:\/\/127\.0\.0\.1:\d+\/api\/(view\/runs|admin\/unlock)/;
/* a wrong PIN, a lock: the sign-in's own answers (401, 429), which the browser logs */
const SIGNIN_NO = /status of (401 \(Unauthorized\)|429 \(Too Many Requests\)) \(http:\/\/127\.0\.0\.1:\d+\/api\/signin\)/;
/* the portal's rows on the broker today, by person, src and kind:key, once the server has passed them on */
async function portalRows(want) {
  let rows = [];
  await live.waitFor(async () => { rows = (await usageRows(isoDay(0), isoDay(0))).filter((x) => x.app === 'portal'); return want(rows); }, { timeout: 15000, what: 'the portal\'s counts on the broker' }).catch(() => {});
  return rows;
}
const sumRows = (rows) => { const s = {}; rows.forEach((x) => { const k = x.kind + ':' + x.key; s[k] = (s[k] || 0) + x.n; }); return s; };
/* the page goes out of sight, in a frame of its own */
const hideFrame = (f) => f.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
/* the sign-in page's message, once it shows one */
const signinSays = async (pg) => { await pg.waitForSelector('#signinMsg:not([hidden])', { timeout: 15000 }); return pg.locator('#signinMsg').innerText(); };
/* a sign-in tried that won't let anyone in: what the page then says */
async function refusedSays(pg, email, pin) {
  await pg.fill('#signinEmail', email);
  await pg.fill('#signinPin', pin);
  await pg.click('#signinBtn');
  await pg.waitForFunction(() => !document.getElementById('signinBtn').disabled, null, { timeout: 15000 });
  return signinSays(pg);
}

add('Analysis Portal: its own sign-in, and its use counted through its server in the name signed in', async () => {
  if (!PORTAL_DIR || !fs.existsSync(path.join(PORTAL_DIR, 'app', 'main.py'))) { console.log('   skipped: pass --portal <the analysis-portal-lite folder>'); return; }
  const USG = require(path.join(live.CALM, 'apps', 'usage', 'engine.js'));
  const roster = ((await broker.api('/roster')).body || {}).users || [];
  for (const u of roster) await broker.api('/usage/forget', { method: 'POST', body: { email: u.email }, token: USAGE_KEY });
  const today = isoDay(0);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-e2e-portal-'));
  fs.mkdirSync(path.join(tmp, 'jobs'));
  fs.mkdirSync(path.join(tmp, 'jobs-test'));
  const csvs = [['E2E-ELX-01', 0], ['E2E-ELX-02', 0.015]].map(([name, dv]) => { const f = path.join(tmp, name + '.csv'); fs.writeFileSync(f, polcurveCsv(dv)); return [name, f]; });
  /* Toru and Maya have PINs, as the Hub keeps them; the sample's own are no PINs at all */
  await setPeople({ [LEAD.email]: { pin: '4821' }, [IC.email]: { pin: '1357' } });
  const TORU = roster.find((u) => u.email === LEAD.email).name;
  /* a wiki page elsewhere (Confluence, say), at another site than the portal's: localhost, where the portal is 127.0.0.1 */
  fs.writeFileSync(path.join(tmp, 'embed.html'), '<!DOCTYPE html><title>A wiki page</title><iframe id="p" src="about:blank" style="width:1200px;height:800px"></iframe>');
  let portal = null, testPortal = null, embedSite = null, otherSite = null;
  try {
    embedSite = await live.serve({ files: { 'embed.html': path.join(tmp, 'embed.html') } });
    otherSite = await live.serve({ files: { 'embed.html': path.join(tmp, 'embed.html') } });
    const wikiUrl = embedSite.url('embed.html').replace('127.0.0.1', 'localhost');
    /* the production portal asks this run's broker about PINs and passes its counts on to it, and lets the wiki frame it;
       the test portal has no sign-in (SIGNIN=off) and isn't told where the broker is */
    portal = await startPortal(PORTAL_DIR, { usageUrl: broker.url, usageToken: USAGE_POST, jobsDir: path.join(tmp, 'jobs'), adminCode: 'e2e-admin-code',
      signinToken: SIGNIN_TOKEN, sessionSecret: SESSION_SECRET, frameAncestors: new URL(wikiUrl).origin });
    testPortal = await startPortal(PORTAL_DIR, { jobsDir: path.join(tmp, 'jobs-test'), signin: 'off' });

    /* ── signing in ───────────────────────────────────────────────────────────────────────────────────────────── */
    /* Toru opens it from the Hub's tile: the sign-in page, his email filled in from the tile, nothing else of the portal */
    let r = await live.open(browser, tileTo(portal.url, LEAD), { token: null, cdn: PORTAL_CDN });
    const asked = [];
    r.page.on('request', (q) => { const u = new URL(q.url()); if (u.origin === portal.url) asked.push(q.method() + ' ' + u.pathname); });
    await r.page.waitForSelector('#signinEmail', { timeout: 30000 });
    T.eq('portal: from the Hub\'s tile, the sign-in page, the email filled in, the cursor in PIN, the address clean',
      [await r.page.locator('#signinEmail').inputValue(), await r.page.evaluate(() => document.activeElement && document.activeElement.id), r.page.url()],
      [LEAD.email, 'signinPin', portal.url + '/']);
    T.eq('portal: nothing else of it before signing in: no tabs, no scripts, no counts', [await r.page.locator('#tab-analysis').count(), await r.page.evaluate(() => typeof window.PortalUsage), asked],
      [0, 'undefined', []]);
    T.eq('portal: its fine print', await r.page.locator('#signinFine').innerText(), 'The same email and PIN as the Hub. This browser stays signed in for 30 days, or until you sign out.');
    await r.page.fill('#signinPin', '1111');
    await r.page.click('#signinBtn');
    T.eq('portal: a wrong PIN, said, with the tries left', await signinSays(r.page), 'That email and PIN don’t match. 4 more tries, then a 15-minute wait.');
    T.eq('portal: the PIN box emptied, the cursor in it', [await r.page.locator('#signinPin').inputValue(), await r.page.evaluate(() => document.activeElement.id)], ['', 'signinPin']);
    await r.page.fill('#signinPin', '4821');
    await r.page.click('#signinBtn');
    await r.page.waitForSelector('#tab-trends', { timeout: 30000 });
    T.eq('portal: the right PIN, and the portal opens with him signed in at the right of its header', [await r.page.locator('#whoBox .who-name').innerText(),
      await r.page.locator('#whoBox').getAttribute('title'), await r.page.locator('#signOutBtn').isVisible(), r.page.url()], [TORU, LEAD.email, true, portal.url + '/']);
    const ck = (await portalCookies(r.ctx)).find((c) => c.name === 'portal_session');
    T.eq('portal: kept in a cookie no page script reads, sent over HTTPS only, not to other sites\' requests, for 30 days and a week',
      ck && [ck.httpOnly, ck.secure, ck.sameSite, Math.round((ck.expires * 1000 - Date.now()) / 86400000)], [true, true, 'Lax', 37]);
    T.eq('portal: the page can\'t read it', await r.page.evaluate(() => document.cookie.indexOf('portal_session')), -1);
    const relayed = [];
    const watch = (pg) => pg.on('response', (x) => { if (new URL(x.url()).pathname === '/api/usage') relayed.push(x.request().method() + ' ' + x.status()); });
    watch(r.page);
    await r.page.waitForFunction(() => Array.from(document.querySelectorAll('#sel option')).some((o) => o.value === 'Electrolyzer Pol Curve'), null, { timeout: 30000 });
    T.eq('portal: its scripts, from its server', await r.page.evaluate(() => Array.from(document.querySelectorAll('#sel option')).map((o) => o.value).filter(Boolean)),
      ['FC Durability', 'Fuel Cell Full Analysis', 'Electrolyzer Pol Curve', 'Electrolyzer Durability']);
    T.eq('portal: the tabs and actions it counts are the Usage page\'s', await r.page.evaluate(() => [PortalUsage.TABS, PortalUsage.ACTIONS]),
      [USG.TABS.portal.map((t) => t[0]), Object.keys(USG.SHEETS).filter((k) => /^portal\./.test(k)).map((k) => k.slice(7))]);
    T.eq('portal: nothing of the tile kept in the browser', await r.page.evaluate(() => localStorage.getItem('portal_hub_v1')), null);

    /* two analyses, uploaded and run on the portal's server; their results downloaded and compared */
    const runs = [];
    for (const [name, file] of csvs) {
      const before = await r.page.locator('.job').count();
      await r.page.selectOption('#sel', 'Electrolyzer Pol Curve');
      await r.page.locator('#param-sample_name').fill(name);
      await r.page.setInputFiles('#fi', file);
      await r.page.locator('#go:not([disabled])').click();
      await live.waitFor(async () => (await r.page.locator('.job').count()) === before + 1, { timeout: 30000, what: name + '\'s job' });
      const id = await r.page.locator('.job').first().getAttribute('id');
      await r.page.waitForSelector('#' + id + ' .tag-complete, #' + id + ' .tag-failed', { timeout: 180000 });
      runs.push(r.page.locator('#' + id));
    }
    T.eq('portal: both analyses ran on its server and finished', [await runs[0].locator('.tag').first().innerText(), await runs[1].locator('.tag').first().innerText()], ['complete', 'complete']);
    const job = runs[0];
    const links = await job.locator('a.fg-dl, a.dl-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    T.ok(links.length === 3 && links.every((h) => h.indexOf('/api/download/') === 0), 'portal: its two plots and workbook, each from its server');
    await job.locator('button.fg-view').first().click();
    const img = await (await r.page.waitForFunction(() => { const i = document.getElementById('lb-img'); return i && i.complete && i.naturalWidth > 0 && [i.naturalWidth, i.src]; }, null, { timeout: 15000 })).jsonValue();
    T.ok(img[0] > 100 && img[1].indexOf(portal.url + '/api/download/') === 0, 'portal: a plot opens in the page (its image sent with the sign-in)');
    await r.page.keyboard.press('Escape');
    let [dl] = await Promise.all([r.page.waitForEvent('download', { timeout: 30000 }), job.locator('a.dl-link').first().click()]);
    T.ok(/\.xlsx$/.test(dl.suggestedFilename()) && fs.statSync(await dl.path()).size > 1000, 'portal: the workbook downloads');
    [dl] = await Promise.all([r.page.waitForEvent('download', { timeout: 30000 }), job.locator('a.dl-all-btn').click()]);
    T.ok(/\.zip$/.test(dl.suggestedFilename()) && fs.statSync(await dl.path()).size > 1000, 'portal: Download All Results gives a zip');
    for (const j of runs) await j.locator('.file-group', { hasText: 'polcurve_a1.png' }).locator('button.fg-cmp').click();
    await r.page.locator('#compareFab').click();
    await r.page.locator('#compareGoBtnAll').click();
    await live.waitFor(async () => (await r.page.locator('.job').count()) === 3, { timeout: 30000, what: 'the comparison\'s job' });
    await r.page.waitForSelector('.job:first-child .tag-complete, .job:first-child .tag-failed', { timeout: 180000 });
    T.eq('portal: the comparison ran on its server and finished', await r.page.locator('.job').first().locator('.tag').first().innerText(), 'complete');

    /* its tabs: Recall, Comparisons and Trends read the stored runs, which this run has none of (no JSONBin) */
    for (const tab of ['view', 'compare', 'trends', 'analysis']) {
      await r.page.locator('#tab-' + tab).click();
      await r.page.waitForTimeout(400);
    }
    await r.page.locator('#tab-view').click();
    await waitText(r, 'Could not load history: HTTP 502');
    await r.page.locator('#tab-analysis').click();
    /* Admin: still its own code, as before; the code goes to the server and its answer comes back */
    await r.page.locator('#adminBtn').click();
    await r.page.locator('#admCode').fill('e2e-admin-code');
    await r.page.locator('#admUnlockBtn').click();
    const answer = await live.waitFor(async () => { const t = await r.page.locator('#admGateErr').innerText(); return t.trim() && t; }, { timeout: 15000, what: 'the server\'s answer to the code' });
    T.ok(/JSONBIN_API_KEY env var is not set/.test(answer), 'portal: signed in, Admin still asks for its code; the code reached the server (accepted), and its answer came back: no store here');
    await r.page.locator('#admGate').getByRole('button', { name: 'Cancel', exact: true }).click();
    await r.page.keyboard.press('Shift');
    await hidePage(r);
    await live.waitFor(async () => relayed.length > 0, { timeout: 10000, what: 'the portal\'s counts when hidden' });
    T.ok(relayed.every((x) => x === 'POST 204'), 'portal: its counts went to its own server as POST /api/usage (204)');
    T.eq('portal: the page itself calls no broker', [r.log.broker.length, r.log.prodBroker, r.log.blocked], [0, [], []]);
    T.eq('portal: no error but its store\'s 502s and the wrong PIN\'s 401', clean(r, new RegExp(NO_STORE.source + '|' + SIGNIN_NO.source)), []);

    /* on the broker: Toru's use, by tab and action, passed on by the portal's server in his name; Admin not opened, not counted */
    let rows = await portalRows((rs) => sumRows(rs)['sheet:portal.compare'] === 1);
    T.ok(rows.length > 0 && rows.every((x) => x.email === LEAD.email && x.src === 'direct' && x.dev === 'desktop'), 'portal: counted for Toru, by his sign-in, opened directly, on a desktop');
    const sum = sumRows(rows);
    T.ok(sum['active:'] >= 1, 'portal: an active minute');
    delete sum['active:'];
    T.eq('portal: its opening, its tabs and its actions', sum, { 'open:': 1, 'sheet:portal.compare': 1, 'sheet:portal.download': 2, 'sheet:portal.run': 2,
      'tab:analysis': 3, 'tab:compare': 1, 'tab:trends': 1, 'tab:view': 2 });
    /* by the quarter hour too (December 1), passed on by its server: the same counts */
    const pq = (await slotRowsOf(qNow() - 96, qNow())).filter((x) => x.app === 'portal' && x.email === LEAD.email);
    T.eq('portal: its quarter hours, passed on, add up to the day\'s', byCount(pq), byCount(rows));

    /* a bookmark in the same browser, later: still signed in, still Toru */
    const bm = await r.ctx.newPage();
    watch(bm);
    await bm.goto(portal.url + '/', { waitUntil: 'load' });
    await bm.waitForSelector('#tab-trends', { timeout: 30000 });
    await bm.locator('#tab-trends').click();
    await bm.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    rows = await portalRows((rs) => rs.filter((x) => x.kind === 'open').reduce((a, x) => a + x.n, 0) === 2);
    T.eq('portal from a bookmark: still signed in, counted for Toru', [rows.filter((x) => x.kind === 'open').map((x) => x.email + ':' + x.n), rows.every((x) => x.email === LEAD.email)],
      [[LEAD.email + ':2'], true]);

    /* a day on: the server asks the broker whether he is still on the roster, and renews the sign-in */
    const now = Date.now();
    await r.ctx.addCookies([portalCookie(portal.url, { e: LEAD.email, n: 'Toru', exp: now + 10 * 86400000, chk: now - 86400000 - 60000 })]);
    await bm.reload({ waitUntil: 'load' });
    await bm.waitForSelector('#tab-trends', { timeout: 30000 });
    const renewed = (await portalCookies(r.ctx)).find((c) => c.name === 'portal_session');
    const pay = JSON.parse(Buffer.from(renewed.value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    T.eq('portal a day on: checked with the broker, still on the roster, the sign-in renewed with the roster\'s name, its end unchanged',
      [Math.abs(pay.chk - Date.now()) < 60000, pay.n, pay.exp === now + 10 * 86400000, await bm.locator('#whoBox .who-name').innerText()], [true, TORU, true, TORU]);
    /* past its 30 days, while a page is open: the next request is refused, and the page goes back to the sign-in, which says so */
    await r.ctx.addCookies([portalCookie(portal.url, { e: LEAD.email, n: TORU, exp: Date.now() - 1000, chk: Date.now() - 2000 })]);
    await bm.locator('#tab-view').click();
    T.eq('portal past its 30 days: back to the sign-in, saying it ended', await signinSays(bm), 'Your sign-in has ended. Sign in again.');
    T.eq('portal: and the ended cookie gone', (await portalCookies(r.ctx)).filter((c) => c.name === 'portal_session').length, 0);
    await bm.fill('#signinEmail', LEAD.email);
    await bm.fill('#signinPin', '4821');
    await bm.click('#signinBtn');
    await bm.waitForSelector('#tab-trends', { timeout: 30000 });
    /* Sign out: the counts waiting sent first, then the sign-in page saying so; the sign-in gone from this browser */
    await bm.locator('#tab-compare').click();
    await bm.locator('#signOutBtn').click();
    T.eq('portal Sign out: the sign-in page, saying so', await signinSays(bm), 'You’ve signed out on this browser.');
    T.eq('portal Sign out: the sign-in gone, the address as it was', [(await portalCookies(r.ctx)).filter((c) => /^portal_/.test(c.name)).length, bm.url()], [0, portal.url + '/']);
    rows = await portalRows((rs) => (sumRows(rs)['tab:compare'] || 0) === 2);
    T.eq('portal Sign out: what was waiting counted before it, for Toru', [sumRows(rows)['tab:compare'], rows.every((x) => x.email === LEAD.email)], [2, true]);
    const ap = await (await bm.request.get(portal.url + '/api/jobs')).status();
    T.eq('portal signed out: its API answers 401', ap, 401);
    await bm.close();
    await r.close();

    /* five wrong PINs for Maya lock her email; the right one is refused until the lock ends */
    r = await live.open(browser, portal.url + '/', { token: null, cdn: PORTAL_CDN });
    await r.page.waitForSelector('#signinEmail', { timeout: 30000 });
    T.eq('portal at its own address, no tile: the email box takes the cursor', await r.page.evaluate(() => document.activeElement.id), 'signinEmail');
    const says = [];
    for (let i = 0; i < 5; i++) says.push(await refusedSays(r.page, IC.email, '000' + i));
    T.eq('portal: five wrong PINs, 4 tries left down to 1, then locked', says.slice(0, 4).map((x) => /(\d) more tr/.exec(x)[1]), ['4', '3', '2', '1']);
    T.ok(/^Too many wrong PINs for this email\. Try again after \d{1,2}:\d\d (AM|PM)( tomorrow)?\.$/.test(says[4]), 'portal: the fifth locks her email, until a time (' + says[4] + ')');
    T.eq('portal: while locked, even the right PIN is refused', [await refusedSays(r.page, IC.email, '1357'), await r.page.locator('#tab-analysis').count()], [says[4], 0]);
    T.eq('portal: no error but the sign-in\'s own answers', clean(r, SIGNIN_NO), []);
    await r.close();

    /* ── inside a wiki page at another site: it signs in there, kept apart from the portal's own tab ───────────────── */
    r = await live.open(browser, portal.url + '/', { token: null, cdn: PORTAL_CDN });
    await r.page.fill('#signinEmail', LEAD.email);
    await r.page.fill('#signinPin', '4821');
    await r.page.click('#signinBtn');
    await r.page.waitForSelector('#tab-trends', { timeout: 30000 });
    const wiki = await r.ctx.newPage();
    const crossSite = [];
    /* the wiki page's own requests only, not the portal's inside its frame */
    wiki.on('response', (x) => { if (new URL(x.url()).pathname === '/api/usage' && x.request().method() === 'POST' && x.request().frame() === wiki.mainFrame()) crossSite.push(x.status()); });
    await wiki.goto(wikiUrl, { waitUntil: 'load' });
    await wiki.evaluate((u) => { document.getElementById('p').src = u; }, portal.url + '/');
    let frame = await live.waitFor(async () => { const f = wiki.frames().find((x) => x.url().indexOf(portal.url) === 0); return f && (await f.locator('#signinForm:not([hidden])').count()) && f; },
      { timeout: 30000, what: 'the sign-in inside the wiki page' });
    T.eq('portal in a wiki page: its own sign-in, though the browser is signed in at the portal\'s address: one line, no fine print',
      [await frame.locator('#signinSub').innerText(), await frame.locator('#signinFine').isVisible(), await frame.locator('#themeToggle').isVisible()], ['Sign in to see this view.', false, false]);
    await frame.fill('#signinEmail', LEAD.email);
    await frame.fill('#signinPin', '4821');
    await frame.click('#signinBtn');
    frame = await live.waitFor(async () => { const f = wiki.frames().find((x) => x.url().indexOf(portal.url) === 0); return f && (await f.locator('#tab-trends').count()) && f; },
      { timeout: 30000, what: 'the portal inside the wiki page' });
    const all = await portalCookies(r.ctx);
    T.eq('portal in a wiki page: signed in there, with a cookie of its own for that site, the portal\'s own kept as it was',
      all.filter((c) => /^portal_/.test(c.name)).map((c) => [c.name, c.sameSite, c.partitionKey ? 'partitioned' : 'not']).sort(),
      [['portal_embed', 'None', 'partitioned'], ['portal_session', 'Lax', 'not']]);
    await frame.locator('#tab-view').click();
    await hideFrame(frame);
    rows = await portalRows((rs) => rs.some((x) => x.src === 'embed'));
    T.eq('portal in a wiki page: counted for Toru, as embedded', rows.filter((x) => x.src === 'embed').map((x) => x.email + ':' + x.kind + ':' + x.key).sort(),
      [LEAD.email + ':active:', LEAD.email + ':open:', LEAD.email + ':tab:analysis', LEAD.email + ':tab:view']);
    T.eq('portal: no count anywhere without a name', (await usageRows(today, today)).filter((x) => x.app === 'portal' && !x.email).length, 0);
    /* the wiki page's own script trying a change at the portal with the browser's sign-in: refused */
    await wiki.evaluate((u) => fetch(u + '/api/usage', { method: 'POST', mode: 'no-cors', credentials: 'include', body: '{"counts":[]}' }).catch(() => null), portal.url);
    await live.waitFor(async () => crossSite.length > 0, { timeout: 10000, what: 'the wiki\'s request' });
    T.eq('portal: a change asked from another site\'s page, with the sign-in: 403', crossSite, [403]);
    /* Sign out inside the wiki page: that sign-in only */
    await frame.locator('#signOutBtn').click();
    frame = await live.waitFor(async () => { const f = wiki.frames().find((x) => x.url().indexOf(portal.url) === 0); return f && (await f.locator('#signinMsg:not([hidden])').count()) && f; },
      { timeout: 30000, what: 'the sign-in inside the wiki page again' });
    await r.page.reload({ waitUntil: 'load' });
    T.eq('portal: signed out inside the wiki page; still signed in at its own address', [await frame.locator('#signinMsg').innerText(), await r.page.locator('#whoBox').count()],
      ['You’ve signed out on this browser.', 1]);
    await wiki.close();
    /* a browser that won't keep a sign-in inside another site's page: no PIN box, the view offered in a new tab */
    const wiki2 = await r.ctx.newPage();
    await wiki2.route(portal.url + '/api/signin/probe?check=1', (q) => q.fulfill({ status: 200, contentType: 'application/json', body: '{"kept":false}' }));
    await wiki2.goto(wikiUrl, { waitUntil: 'load' });
    await wiki2.evaluate((u) => { document.getElementById('p').src = u; }, portal.url + '/?from=wiki');
    frame = await live.waitFor(async () => { const f = wiki2.frames().find((x) => x.url().indexOf(portal.url) === 0); return f && (await f.locator('#signinGate:not([hidden])').count()) && f; },
      { timeout: 30000, what: 'the gate inside the wiki page' });
    T.eq('portal in a wiki page, in a browser that won\'t keep its sign-in: no PIN box, the view at its own address in a new tab',
      [await frame.locator('#signinForm').isVisible(), await frame.locator('#signinOpen').getAttribute('href'), await frame.locator('#signinOpen').getAttribute('target')],
      [false, portal.url + '/?from=wiki', '_blank']);
    await wiki2.close();
    /* a site the portal doesn't name in FRAME_ANCESTORS: the browser won't show it in a frame there */
    const odd = await r.ctx.newPage();
    const refused = [];
    odd.on('console', (m) => { if (/frame-ancestors/.test(m.text())) refused.push(m.text()); });
    await odd.goto(otherSite.url('embed.html').replace('127.0.0.1', 'localhost'), { waitUntil: 'load' });
    await odd.evaluate((u) => { document.getElementById('p').src = u; }, portal.url + '/');
    await live.waitFor(async () => refused.length > 0, { timeout: 15000, what: 'the browser refusing the frame' }).catch(() => {});
    T.eq('portal in another site\'s page that isn\'t named: not shown', [refused.length > 0, await Promise.all(odd.frames().map((f) => f.locator('#signinForm, #tab-trends').count().catch(() => 0))).then((n) => n.reduce((a, b) => a + b, 0))],
      [true, 0]);
    await odd.close();
    await r.close();

    /* disabled in the Hub: out at the next daily check */
    await setPeople({ [LEAD.email]: { disabled: true } });
    r = await live.open(browser, portal.url + '/api/signin/me', { token: null, cdn: PORTAL_CDN });
    await r.ctx.addCookies([portalCookie(portal.url, { e: LEAD.email, n: TORU, exp: Date.now() + 5 * 86400000, chk: Date.now() - 86400000 - 60000 })]);
    await r.page.goto(portal.url + '/', { waitUntil: 'load' });
    T.eq('portal: disabled in the Hub, out at the next daily check, the sign-in page saying it ended', await signinSays(r.page), 'Your sign-in has ended. Sign in again.');
    T.eq('portal: and can\'t sign in again', (await refusedSays(r.page, LEAD.email, '4821')).indexOf('That email and PIN don’t match.'), 0);
    await r.close();

    /* the test portal (SIGNIN=off): open with no sign-in, as before; its page counts as the production one, and its
       server drops the counts */
    const before = (await usageRows(today, today)).filter((x) => x.app === 'portal').length;
    r = await live.open(browser, tileTo(testPortal.url, LEAD), { token: null, cdn: PORTAL_CDN });
    const testPosts = [];
    r.page.on('response', (x) => { if (new URL(x.url()).pathname === '/api/usage') testPosts.push(x.status()); });
    await r.page.waitForSelector('#tab-trends', { timeout: 30000 });
    T.eq('test portal: open with no sign-in, no name or Sign out in its header', [await r.page.locator('#whoBox').count(), await r.page.locator('#signOutBtn').count()], [0, 0]);
    await r.page.locator('#tab-compare').click();
    await hidePage(r);
    await live.waitFor(async () => testPosts.length > 0, { timeout: 10000, what: 'the test portal\'s counts' });
    await r.page.waitForTimeout(2000);
    T.eq('test portal: its page posts as usual (204), and nothing reaches the broker', [testPosts, (await usageRows(today, today)).filter((x) => x.app === 'portal').length], [[204], before]);
    T.eq('test portal: no error but its store\'s 502s', clean(r, NO_STORE), []);
    await r.close();

    /* the Usage page: the portal's actions by name, used today (its 28-day figures are of whole days, so today's use
       joins them tomorrow), who it names, and a link to it at its own address */
    r = await page(FILES.usage + '?app=portal', { storage: { rd_usage_key: USAGE_KEY } });
    await waitText(r, 'Each action the portal counts, by uses over twelve weeks.');
    T.eq('usage: the portal chosen', await r.page.locator('[data-k="us-apptabs"] [aria-selected="true"]').getAttribute('data-k'), 'us-at-portal');
    const acts = await r.page.locator('[data-k="us-asheets"] tbody tr').evaluateAll((trs) => trs.map((tr) => [tr.cells[0].innerText.trim(), tr.cells[3].innerText.trim(), tr.cells[4].innerText.trim()]));
    T.eq('usage: its actions, by name, uses in twelve weeks and when last used', [await r.page.locator('[data-k="us-asheets"] th').first().innerText(), acts.slice().sort()],
      ['Action', [['Compare uploaded runs', '1', shortDay(today)], ['Download results', '2', shortDay(today)], ['Run an analysis', '2', shortDay(today)]]]);
    T.eq('usage: says everyone signs in to the portal', await r.page.locator('[data-k="us-anote"]').innerText(), 'Everyone signs in to the portal, so its counts carry a name.');
    T.eq('usage: a link to the portal at its own address', await r.page.getByRole('link', { name: 'Open the Analysis Portal', exact: true }).getAttribute('href'), PORTAL_PROD + '/');
    T.eq('usage: no errors', clean(r), []);
    await r.close();
  } finally {
    if (portal) await portal.stop();
    if (testPortal) await testPortal.stop();
    if (embedSite) await embedSite.close();
    if (otherSite) await otherSite.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* a sample analyzed in the portal reaches the objective that follows it (December 24; N-6): the portal's real server
   stores it in this run's JSONBin, in the packed list the broker reads, and tells the broker (app/objectives.py) */
add('Analysis Portal: a sample analyzed there, by whoever is signed in, reaches the objective that follows it; the line under it says so and leads to it; one without the build asked for says that; one corrected there comes in; removed, it goes', async () => {
  if (!PORTAL_DIR || !fs.existsSync(path.join(PORTAL_DIR, 'app', 'main.py'))) { console.log('   skipped: pass --portal <the analysis-portal-lite folder>'); return; }
  if (!fs.existsSync(path.join(PORTAL_DIR, 'app', 'objectives.py'))) { console.log('   skipped: this portal is from before December 24'); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-e2e-portal2-')), OBJ = 'OBJ-EL-2026Q4-01', KR = 'KR-EL-2026Q4-01-1', V1 = 'KPI-E2E-V1', NAMES = ['261207_E2E-ELX-01', '261208_E2E-ELX-02', '261209_E2E-ELX-03'];
  fs.mkdirSync(path.join(tmp, 'jobs'));
  const files = NAMES.map((n, i) => { const f = path.join(tmp, n + '.csv'); fs.writeFileSync(f, polcurveCsv(0.03 - i * 0.015)); return f; });   // each a little better than the one before
  await setPeople({ [LEAD.email]: { pin: '4821' } });
  await broker.writeRaw('analysis', { schema: 2, runs: [] });
  await broker.restart();
  const store = { url: broker.fakebinUrl, key: 'fakebin-master-key-for-tests', index: (await broker.readDoc('analysis')).binId };
  /* a KPI on Toru's objective that the portal measures, typed by hand so far */
  await broker.saveAs('EXEC-DIV-EL', (d) => { d.kpis.push({ id: V1, objectiveId: OBJ, hostType: 'keyResult', hostId: KR, name: 'Cell voltage at 1 A/cm²', unit: 'V', direction: 'down', target: 1.5, targetType: 'demonstration', order: 9 }); }, { as: CTO, extra: { app: 'exec', sign: 1 } });
  const doc = async () => (await broker.get('EXEC-DIV-EL')).doc, reads = async () => (await doc()).kpiUpdates.filter((u) => u.kpiId === V1).map((u) => u.src && u.src.sample);
  let portal = null, r = null, x = null;
  try {
    portal = await startPortal(PORTAL_DIR, { usageUrl: broker.url, usageToken: USAGE_POST, jobsDir: path.join(tmp, 'jobs'), adminCode: 'e2e-admin-code', signinToken: SIGNIN_TOKEN, sessionSecret: SESSION_SECRET,
      store: store, executionUrl: site.url(FILES.execution) });
    r = await live.open(browser, portal.url + '/', { token: null, cdn: PORTAL_CDN });
    await r.page.waitForSelector('#signinEmail', { timeout: 30000 });
    await r.page.fill('#signinEmail', LEAD.email); await r.page.fill('#signinPin', '4821'); await r.page.click('#signinBtn');
    await r.page.waitForSelector('#tab-trends', { timeout: 30000 });
    await r.page.waitForFunction(() => Array.from(document.querySelectorAll('#sel option')).some((o) => o.value === 'Electrolyzer Pol Curve'), null, { timeout: 30000 });
    /* membrane: what its cell was built with; '' leaves the build blank, which the page asks about once */
    const analyze = async (i, membrane) => {
      const before = await r.page.locator('.job').count();
      await r.page.selectOption('#sel', 'Electrolyzer Pol Curve');
      await r.page.locator('#param-sample_name').fill(NAMES[i]);
      await r.page.setInputFiles('#fi', files[i]);
      if (membrane) await r.page.locator('#param-membrane').fill(membrane);
      await r.page.locator('#go:not([disabled])').click();
      if (!membrane) { await waitText(r, 'or run again to leave it blank'); await r.page.locator('#go:not([disabled])').click(); }
      await live.waitFor(async () => (await r.page.locator('.job').count()) === before + 1, { timeout: 30000, what: NAMES[i] + '\'s job' });
      const id = await r.page.locator('.job').first().getAttribute('id');
      await r.page.waitForSelector('#' + id + ' .tag-complete, #' + id + ' .tag-failed', { timeout: 180000 });
      return r.page.locator('#' + id);
    };
    /* the first, before anything follows the portal: stored, in the packed list, and nothing said under it */
    const j1 = await analyze(0, 'HP6-20');
    const list = async () => (await broker.api('/analysis')).body.runs;
    await live.waitFor(async () => { const rec = (await broker.readDoc('analysis')).record; return rec.runs.length === 1 && rec.runs[0].packed; }, { timeout: 30000, what: 'the sample in the list, packed' });
    await r.page.waitForTimeout(2500);
    T.eq('nothing follows the portal yet: nothing under the analysis', await j1.locator('.job-cnts').count(), 0);
    T.eq('kept as Toru’s, tested on the day its name says', (await list()).map((e) => [e.sample_name, e.run_date, e.by, e.build.values]), [[NAMES[0], '2026-12-07', [LEAD.email], { membrane: 'HP6-20' }]]);

    /* Toru has the objective follow it, in Execution: only cells on HP6-20 */
    x = await page(FILES.execution + '?objective=' + OBJ + '&tab=krs', { hubSession: LEAD });
    await waitText(x, 'Loaded Electrolyzer.');
    const ed = x.page.locator('aside[aria-label="Editor"]'), panel = x.page.locator('[data-k="pt-panel"]');
    await x.page.getByRole('button', { name: 'Follow the portal', exact: true }).click();
    await ed.getByLabel('Add a condition on the cell build').selectOption('membrane');
    T.eq('it reads what the portal measured, and asks for the membrane it was built with', [await ed.getByLabel('Portal value for Cell voltage at 1 A/cm²').inputValue(), flat(await ed.locator('[data-k="pt-build"] button[aria-pressed="true"]').first().innerText())], ['elx_polcurve|V @ 1 A/cm²', 'HP6-20 1']);
    await ed.getByText('1 of 1 sample counts').waitFor({ timeout: 10000 });
    await ed.getByRole('button', { name: 'Follow the portal', exact: true }).click();
    await live.waitFor(async () => (await reads())[0] === NAMES[0], { timeout: 10000, what: 'the first sample read by the KPI' });

    /* another, analyzed there now: in the KPI by the time the line under it says so */
    const j2 = await analyze(1, 'HP6-20');
    const line = j2.locator('.job-cnts .job-cnt');
    await live.waitFor(async () => (await line.count()) === 1 && !/Looking up/.test(await line.innerText()), { timeout: 30000, what: 'the line under it' });
    const st = (await broker.get('portfolio')).doc.objectives.find((o) => o.id === OBJ).statement;
    T.eq('the line under it: what it counts toward, and a link there', [flat(await line.innerText()).replace(/ (The objective (goes|scores)) .*$/, ' $1'), await line.locator('a').getAttribute('href')],
      /* the average of 10 it had for 2 A/cm² stays one; the new KPI takes the best */
      ['Counts toward ' + st + ', for 2 of its 3 KPIs. It’s the best so far for cell voltage at 1 A/cm². It’s in the statistic for cell voltage at 2 A/cm². The objective goes', site.url(FILES.execution) + '?objective=' + OBJ + '&tab=samples']);
    T.eq('its better value is what the KPI reads', await reads(), [NAMES[1]]);
    T.eq('kept in the history as the portal’s, by Toru', await askHistory('/activity/of?ref=' + OBJ).then((h) => [h.body.saves[0].app, h.body.saves[0].by, h.body.saves[0].note]), ['portal', LEAD.email, { samples: [NAMES[1]], why: 'stored' }]);
    await lookAgain(x);
    await panel.locator('[data-k="ps:' + NAMES[1] + '"]').waitFor({ timeout: 20000 });
    T.ok(/New/.test(await panel.locator('[data-k="ps:' + NAMES[1] + '"]').innerText()), 'and Toru’s open Samples tab has it, marked New');

    /* one with no build: it says what is missing, and opens the sample to add it */
    const j3 = await analyze(2, ''), l3 = j3.locator('.job-cnts .job-cnt');
    await live.waitFor(async () => (await l3.count()) === 1 && !/Looking up/.test(await l3.innerText()), { timeout: 30000, what: 'the line under the third' });
    T.eq('one without a cell build doesn’t count yet, and why', flat(await l3.innerText()), 'Doesn’t count yet toward ' + st + ': it has no cell build. It asks for its base membrane. Add its build');
    T.eq('so the KPI still reads the second', await reads(), [NAMES[1]]);
    await l3.getByRole('button', { name: 'Add its build', exact: true }).click();
    await r.page.locator('#sdName').waitFor({ timeout: 20000 });
    T.ok((await r.page.locator('#sdVeil').innerText()).includes(NAMES[2]), 'Add its build opens that sample’s details');
    /* its build added in Admin: the broker is told, and it comes in */
    const admin = (what, body) => r.page.evaluate(async ([p, b]) => { const a = await fetch('/api/admin/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ code: 'e2e-admin-code' }, b)) }); return { status: a.status, body: await a.json() }; }, [what, body]);
    const key = (await list()).find((e) => e.sample_name === NAMES[2]).bin_id;
    const plan = await admin('build', { keys: [key], set: { membrane: 'HP6-20' } });
    await r.page.waitForTimeout(1500);
    T.eq('looked at first: nothing changed, the KPI as it was', [plan.status, plan.body.applied || false, await reads()], [200, false, [NAMES[1]]]);
    const did = await admin('build', { keys: [key], set: { membrane: 'HP6-20' }, apply: true, token: plan.body.token || '' });
    T.eq('its build saved', [did.status, did.body.applied], [200, true]);
    await live.waitFor(async () => (await reads())[0] === NAMES[2], { timeout: 20000, what: 'the corrected sample in the KPI' });
    T.eq('by whoever corrected it', await askHistory('/activity/of?ref=' + OBJ).then((h) => [h.body.saves[0].by, h.body.saves[0].note.why]), [LEAD.email, 'corrected']);
    /* deleted from the portal: its value goes, and the next best takes its place */
    const gone = await admin('delete', { keys: [key], purge: true, apply: true });
    T.ok(gone.status === 200 && gone.body.applied, 'deleted there');
    await live.waitFor(async () => (await reads())[0] === NAMES[1], { timeout: 20000, what: 'the deleted sample out of the KPI' });
    T.eq('Execution: no errors', clean(x), []);
    T.eq('the portal: no errors', clean(r), []);
  } finally { if (r) await r.close(); if (x) await x.close(); if (portal) await portal.stop(); fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* ---------------------------------------------------------------------------------------------- the Hub (December 3) */
/* The Hub page holds no JSONBin key: it signs in through this run's broker (POST /hub/signin, the same wrong-PIN counts
   as the portal's), sends the broker's signed token with every change, and reads and saves the users and the Hub
   settings through /hub/*. --hub DIR (or RD_HUB_DIR): the folder with the Hub's index.html, served here with its broker
   address pointed at this run's broker; everything else it asks for off this machine (its fonts, icons and the safety
   check-in's script) is answered locally or blocked. Skipped without it. */
const HUB_DIR = arg('--hub', process.env.RD_HUB_DIR || '');
const HUB_SECRET = 'e2e-hub-session-secret-0123456789abcdef';
const HUB_SETTINGS_BIN = 'fakebin-hub-settings';
/* the Hub's own answers on purpose (a wrong PIN, a wait, a sign-in ended, a refusal, the users bin made unreadable), and
   the first portfolio read on a device that has no broker token yet (it comes with the settings, a moment later) */
const HUB_NO = new RegExp('status of (401 \\(Unauthorized\\)|429 \\(Too Many Requests\\)|503 \\(Service Unavailable\\)|409 \\(Conflict\\)) ' +
  '\\(http://127\\.0\\.0\\.1:\\d+/(hub/|state/portfolio)|\\[rd\\] broker data load failed — objective tiles will not render: Error: broker GET portfolio failed: 401');
const hubActive = () => ['view-login', 'view-hub', 'view-noaccounts'].some((id) => { const el = document.getElementById(id); return el && el.classList.contains('active'); });
async function hubOpen(hubSite, opts) {
  const r = await live.open(browser, hubSite.url('index.html'), Object.assign({ token: null }, opts || {}));
  await r.page.waitForFunction(hubActive, null, { timeout: 20000 });
  return r;
}
const hubView = (r) => r.page.evaluate(() => (document.querySelector('.view.active') || {}).id || '');
/* the message a box shows, and its look: inline-error (red), inline-warn (amber) or inline-info (green) */
const hubSaid = (r, id) => r.page.evaluate((x) => {
  const el = document.getElementById(x);
  return el && el.style.display !== 'none' ? { text: el.textContent, kind: ['inline-error', 'inline-warn', 'inline-info'].find((c) => el.classList.contains(c)) || '' } : null;
}, id || 'login-error');
async function hubSignIn(r, email, pin, remember) {
  /* as a person would, wait for the cursor first: the page puts it in Email 50 ms after showing Sign in, and a
     PIN typed before then lands in the email box */
  await r.page.waitForFunction(() => document.getElementById('view-login').contains(document.activeElement), null, { timeout: 20000 });
  await r.page.fill('#login-email', email);
  await r.page.fill('#login-pin', pin);
  if (remember === false) await r.page.locator('#login-remember').uncheck(); else await r.page.locator('#login-remember').check();
  await r.page.evaluate(() => { const e = document.getElementById('login-error'); e.textContent = ''; e.style.display = 'none'; });
  await r.page.click('#login-submit');
  await r.page.waitForFunction(() => document.getElementById('view-hub').classList.contains('active') ||
    document.getElementById('login-error').style.display !== 'none', null, { timeout: 20000 });
}
const hubStored = (r) => r.page.evaluate(() => JSON.parse(localStorage.getItem('hub_session_v1') || 'null'));
async function hubToast(r, re) {
  await r.page.waitForFunction((s) => [...document.querySelectorAll('#toast-stack .toast')].some((t) => new RegExp(s).test(t.textContent)), re.source, { timeout: 15000 });
  return true;
}
async function hubMenu(r, item) {
  if ((await hubView(r)) !== 'view-hub') {
    throw new Error('not on the Hub (' + (await hubView(r)) + '): ' + JSON.stringify(await hubSaid(r)) + ' | broker: ' +
      r.log.broker.slice(-8).map((x) => x.method + ' ' + x.path.split('?')[0] + ' ' + x.status).join(', '));
  }
  await r.page.click('#header-user-pill');
  await r.page.click('#' + item);
}
const usersNow = async () => (await broker.readDoc('users')).record.users;
async function modalSays(r, id) {
  await r.page.waitForFunction((x) => { const e = document.getElementById(x); return e && e.style.display !== 'none' && e.textContent; }, id, { timeout: 15000 });
  return hubSaid(r, id);
}

/* ---------------------------------------------------------------------------------------------- tentative goals */
add('Tentative goals: Planning makes an initiative and an objective tentative and commits them; Execution and Sales leave them out; the Hub\'s rollups too', async () => {
  /* December 4: the CTO makes Roll-to-roll membrane scale-up tentative in Planning (one portfolio PUT with the record);
     Execution leaves its objectives out (a link or a view link to one says why); the broker's engine (what the Hub
     loads) leaves its three objectives out of Fuel Cell, the Technical unit and the company; the Hub's leadership
     tiles show that. Committed again, everything counts. Then an objective on its own: Sales leaves it out until
     it is committed. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const engine = async (drop) => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    if (drop) delete P.commitState;
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    const em = RD.withPortfolio(P, docs);
    return { div: RD.rollupDivision('DIV-FC', P, em), unit: RD.rollupUnit('UNIT-TECHNI', P, em), company: RD.rollupCompany(P, em) };
  };
  const shown = (v) => (v == null || !isFinite(v) ? '—' : String(Math.round(v)));
  const all0 = await engine(false);
  const r = await page(FILES.planning);
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'Run full roll-to-roll membrane production');
  const p = r.page, ed = p.locator('[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await p.getByRole('button', { name: 'More actions for Roll-to-roll membrane scale-up' }).click();
  await p.getByRole('menuitem', { name: 'Make tentative…', exact: true }).click();
  await waitText(r, 'leave Fuel Cell’s score');
  await ed.getByLabel('Why it’s no longer committed').fill('Capex approval moved to the December board');
  await ed.getByRole('button', { name: 'Make tentative', exact: true }).click();
  await waitText(r, 'Made tentative. Roll-to-roll membrane scale-up is outside every score until committed.');
  await live.waitFor(async () => (((await broker.get('portfolio')).doc.commitState) || []).length === 1, { timeout: 10000, what: 'the record on the broker' });
  const rec = (await broker.get('portfolio')).doc.commitState[0];
  T.eq('the record on the broker', [rec.id, rec.kind, rec.itemId, rec.status, rec.act, rec.by], ['CMT-INIT-FC-01-1', 'initiative', 'INIT-FC-01', 'tentative', 'made', CTO.email]);
  T.eq('one portfolio PUT, accepted', puts(r).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
  T.ok(await has(r, 'Tentative'), 'Structure shows it');
  const tent = await engine(false), without = await engine(true);
  T.ok(shown(tent.div) !== shown(without.div) && shown(without.div) === shown(all0.div), 'the broker\'s engine leaves its objectives out of Fuel Cell (' + shown(tent.div) + ', not ' + shown(without.div) + ')');
  await p.getByRole('button', { name: 'Overview', exact: true }).click();
  await waitText(r, 'Not in this score: 1 tentative initiative');
  T.ok(await has(r, 'Tentative goals'), 'the Overview lists it');
  /* Execution leaves its objectives out: a link to one opens Fuel Cell and says why, a view link too; nothing written */
  const TENT_NOTE = 'Run full roll-to-roll membrane production is tentative in Planning, so it isn’t in Execution until it’s committed.';
  const x = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01');
  await waitText(x, 'Loaded ');
  await waitText(x, TENT_NOTE);
  const side = async (q) => (await q.page.locator('nav[aria-label="Objectives"]').innerText());
  T.ok(!(await side(x)).includes('Run full roll-to-roll membrane production') && (await side(x)).includes('Root-cause AST degradation'), 'Execution: Fuel Cell without its objectives');
  T.eq('Execution: loading wrote nothing', stateWrites(x).length, 0);
  T.eq('Execution: no errors', clean(x), []);
  await x.close();
  const xv = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01&view=krs');
  await waitText(xv, TENT_NOTE + ' This view has nothing to show.');
  T.eq('Execution, a view link: no errors', clean(xv), []);
  await xv.close();
  /* the Hub: the CEO's leadership tiles read the broker's engine */
  let hubSite = null;
  try {
  const hubTiles = async () => {
    const h = await hubOpen(hubSite);
    await hubSignIn(h, 'dana@celadyne.com', '246813');
    await h.page.waitForFunction(() => window.__hubReady && document.querySelector('.o3-roll'), null, { timeout: 20000 });
    const tiles = await h.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.o3-roll')].map((el) => [(el.querySelector('.o3-roll-top b') || {}).textContent, ((el.querySelector('.o3-roll-all b') || {}).textContent || '').trim()])));
    T.eq('the Hub: no errors', clean(h, HUB_NO), []);
    await h.close();
    return tiles;
  };
  if (HUB_DIR && fs.existsSync(path.join(HUB_DIR, 'index.html'))) {
    const files = { 'index.html': path.join(HUB_DIR, 'index.html') };
    ['logo.png', 'manifest.json'].forEach((f) => { if (fs.existsSync(path.join(HUB_DIR, f))) files[f] = path.join(HUB_DIR, f); });
    hubSite = await live.serve({ files: files });
    await setPeople({ 'dana@celadyne.com': { pin: '246813' } });
    const t = await hubTiles();
    T.eq('the Hub, while tentative: the company and the Technical unit as the engine says', [t.Company, t.Technical], [shown(tent.company), shown(tent.unit)]);
    T.ok(t.Technical !== shown(without.unit), 'and not as they were (' + t.Technical + ', not ' + shown(without.unit) + ')');
  } else console.log('   the Hub part skipped: pass --hub <the folder with the Hub\'s index.html>');
  /* committed again from the Overview's panel */
  const before = r.log.broker.length;
  await p.getByRole('button', { name: 'Commit Roll-to-roll membrane scale-up as a real goal' }).click();
  await ed.getByRole('textbox', { name: 'What decided it' }).fill('Board approved the capex');
  await ed.getByRole('button', { name: 'Commit initiative', exact: true }).click();
  await waitText(r, 'Committed. Roll-to-roll membrane scale-up now counts toward Fuel Cell’s score.');
  await live.waitFor(async () => (((await broker.get('portfolio')).doc.commitState) || []).length === 2, { timeout: 10000, what: 'the second record' });
  T.eq('a second portfolio PUT', puts(r, before).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
  const back = await engine(false);
  T.eq('the engine counts it again', [shown(back.div), shown(back.unit), shown(back.company)], [shown(all0.div), shown(all0.unit), shown(all0.company)]);
  const x2 = await page(FILES.execution + '?objective=OBJ-FC-2026Q4-01');
  await waitText(x2, 'Loaded ');
  T.ok((await side(x2)).includes('Run full roll-to-roll membrane production') && !(await has(x2, TENT_NOTE)), 'Execution: back, once committed');
  await x2.close();
  /* an objective on its own: made tentative from Structure's menu; Sales leaves it out; committed from the Overview */
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await p.getByRole('button', { name: 'More actions for Close three utility pilot agreements' }).click();
  await p.getByRole('menuitem', { name: 'Make tentative…', exact: true }).click();
  await waitText(r, 'It leaves Sales until it’s committed');
  await ed.getByLabel('Why it’s no longer committed').fill('Two utilities paused their pilot budgets');
  await ed.getByRole('button', { name: 'Make tentative', exact: true }).click();
  await waitText(r, 'Made tentative. Close three utility pilot agreements is outside every score until committed.');
  await live.waitFor(async () => (((await broker.get('portfolio')).doc.commitState) || []).length === 3, { timeout: 10000, what: 'the objective\'s record' });
  const orec = (await broker.get('portfolio')).doc.commitState[2];
  T.eq('its own record', [orec.id, orec.kind, orec.itemId, orec.status], ['CMT-OBJ-BD-2026Q4-01-1', 'objective', 'OBJ-BD-2026Q4-01', 'tentative']);
  const sv = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01');
  await waitText(sv, 'Close three utility pilot agreements is tentative in Planning, so it isn’t in Sales until it’s committed.');
  T.ok(!(await side(sv)).includes('Close three utility pilot agreements') && (await side(sv)).includes('Build the Q1 hydrogen-hub pipeline'), 'Sales: the other objective of its initiative stays');
  T.eq('Sales: loading wrote nothing', stateWrites(sv).length, 0);
  T.eq('Sales: no errors', clean(sv), []);
  await sv.close();
  await p.getByRole('button', { name: 'Overview', exact: true }).click();
  await p.getByRole('button', { name: 'Commit Close three utility pilot agreements as a real goal' }).click();
  await ed.getByRole('button', { name: 'Commit objective', exact: true }).click();
  await waitText(r, 'Committed. Close three utility pilot agreements now counts toward Business Development’s score.');
  await live.waitFor(async () => (((await broker.get('portfolio')).doc.commitState) || []).length === 4, { timeout: 10000, what: 'the objective committed' });
  const sv2 = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01');
  await waitText(sv2, 'Loaded ');
  T.ok((await side(sv2)).includes('Close three utility pilot agreements'), 'Sales: back, once committed');
  await sv2.close();
  if (hubSite) {
    const t = await hubTiles();
    T.eq('the Hub, committed: as before', [t.Company, t.Technical], [shown(all0.company), shown(all0.unit)]);
  }
  T.eq('Planning wrote only the portfolio', [...new Set(stateWrites(r).map((x) => x.path))], ['/state/portfolio']);
  T.eq('Planning: no errors', clean(r), []);
  } finally { if (hubSite) await hubSite.close(); await r.close(); }
});

/* ---------------------------------------------------------------------------------------------- the RAID log */
add('RAID log: Execution keeps assumptions and issues in its division\'s document, numbered on; Sales\' dependency reads Execution\'s stage-gate', async () => {
  /* December 5: the Risks tab became each objective's RAID log, the FMEA its R. What Execution adds goes to EXEC-DIV-EL,
     numbered A5 and I5 after the sample's four, and a reload keeps it. Sales' D1 needs Execution's 500 h screen (SG-A2):
     it reads that gate from Execution's document, so the gate passed there is delivered in Sales. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const OBJ = 'OBJ-EL-2026Q4-01', GATE = 'SG-EL-2026Q4-01-2';
  let today = null;   // the page's own day (its local date, as liveToday works it out)
  const tab = (p) => p.locator('[aria-label="Objective sections"]').getByRole('button', { name: 'RAID log', exact: true }).click();
  const r = await page(FILES.execution + '?objective=' + OBJ);
  const p = r.page, ed = p.locator('aside[aria-label="Editor"]');
  try {
    await waitText(r, 'Loaded Electrolyzer.');
    today = await p.evaluate(() => { const n = new Date(); return Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(2020, 0, 1)) / 86400000); });
    T.ok((await p.locator('.shl-facts .fact .sub:first-child').allInnerTexts()).includes('RAID log'), 'the head: RAID log, where Open high risk was');
    await tab(p);
    await waitText(r, '16 items');
    await p.locator('[data-k="raid-assumptions"]').getByRole('button', { name: 'Add assumption', exact: true }).click();
    await ed.getByLabel('What the plan takes as true').fill('The stack holds 30 bar at 80 °C');
    await ed.locator('.sh-foot').getByRole('button', { name: 'Add assumption', exact: true }).click();
    await waitText(r, 'Assumption added.');
    await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.assumptions || []).length === 5, { timeout: 10000, what: 'the assumption on the broker' });
    let doc = (await broker.get('EXEC-DIV-EL')).doc;
    const a5 = doc.assumptions.find((a) => a.no === 5) || {};
    T.eq('on the broker: A5, to check, numbered on', [a5.text, a5.status, a5.objectiveId, a5.owner, doc.raidSeq[OBJ].a], ['The stack holds 30 bar at 80 °C', 'check', OBJ, CTO.email, 5]);
    await p.getByRole('button', { name: 'It happened: raise an issue from PTFE creeps above 70 °C under the 30 N·m clamp load', exact: true }).click();
    await ed.locator('.sh-foot').getByRole('button', { name: 'Raise issue', exact: true }).click();
    await waitText(r, 'Issue raised.');
    await live.waitFor(async () => ((await broker.get('EXEC-DIV-EL')).doc.issues || []).length === 5, { timeout: 10000, what: 'the issue on the broker' });
    doc = (await broker.get('EXEC-DIV-EL')).doc;
    const i5 = doc.issues.find((i) => i.no === 5) || {};
    T.eq('the issue, from the FMEA\'s cause', [i5.priority, i5.from, i5.blocks, i5.raised, i5.raisedBy, doc.raidSeq[OBJ].i], ['high', { kind: 'risk', rid: 'r_el_seal', cid: 'c_el_seal_1' }, [GATE], today, CTO.email, 5]);
    T.ok(doc.risks.some((x) => x.rid === 'r_el_seal' && x.objectiveId === OBJ), 'its cause stays in the FMEA');
    await p.reload();
    await waitText(r, 'Loaded Electrolyzer.');
    await tab(p);
    await waitText(r, 'The stack holds 30 bar at 80 °C');
    T.eq('after a reload: the cause shows its issue', await p.getByRole('button', { name: /^I5 · happened / }).count(), 1);
    T.eq('Execution wrote only its division\'s document', [...new Set(stateWrites(r).map((x) => x.path))], ['/state/EXEC-DIV-EL']);
    T.eq('Execution: no errors', clean(r), []);
  } finally { await r.close(); }
  /* Sales: D1 as Execution's gate stands, then delivered once the gate passes there */
  const dep = (await broker.get('BIZ-DIV-BD')).doc.dependencies.find((d) => d.no === 1);
  const gate0 = (await broker.get('EXEC-DIV-EL')).doc.stageGates.find((g) => g.id === GATE);
  const WORD = { done: 'Delivered', late: 'Late', risk: 'At risk', ok: 'On track' };
  const sv = await page(FILES.sales + '?division=DIV-BD&objective=OBJ-BD-2026Q4-01');
  try {
    await waitText(sv, 'Loaded ');
    await tab(sv.page);
    const row = sv.page.locator('[data-k="raid-d-' + dep.did + '"]');
    await row.waitFor();
    const want = WORD[RD.raidDepState(dep, gate0, today).key];
    T.ok((await row.innerText()).includes(want), 'Sales: D1 ' + want + ', as Execution\'s SG-A2 stands');
  } finally { await sv.close(); }
  await broker.saveAs('EXEC-DIV-EL', (d) => { d.stageGates.find((g) => g.id === GATE).actualDate = today - 1; });
  const sv2 = await page(FILES.sales + '?division=DIV-BD&objective=OBJ-BD-2026Q4-01');
  try {
    await waitText(sv2, 'Loaded ');
    await tab(sv2.page);
    const row = sv2.page.locator('[data-k="raid-d-' + dep.did + '"]');
    await row.waitFor();
    T.ok(/Delivered/.test(await row.innerText()), 'the gate passed in Execution: delivered in Sales');
    T.eq('Sales wrote nothing', stateWrites(sv2).length, 0);
    T.eq('Sales: no errors', clean(sv2), []);
  } finally { await sv2.close(); }
});

/* ---------------------------------------------------------------------------------------------- layered OKRs */
add('Layered OKRs: Planning puts an objective under another, measuring a key result directly; with the CTO\'s leave, an owner puts hers under it from Execution, through its KPIs; the broker\'s engine scores the layers', async () => {
  /* December 7: the CTO puts "Lock Tera 25-30-R5 components" under "Qualify the 10-cell short stack", measuring its
     KR2 directly: one portfolio PUT, the link on the objective. The broker's engine (what the Hub loads) gives KR2
     Lock Tera's score. In Execution, Erin (Run full roll-to-roll's owner) has no Put it under another objective…
     until the CTO lets owners link (the plan keeps the setting); then she puts it under "Qualify the 10-cell short
     stack" with both its KPIs feeding KR1: the page's shares and the engine's KR1 agree. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const O1 = 'OBJ-EL-2026Q4-01', O2 = 'OBJ-EL-2026Q4-02', O3 = 'OBJ-FC-2026Q4-01', KR1 = 'KR-EL-2026Q4-01-1', KR2 = 'KR-EL-2026Q4-01-2';
  const THICK = 'KPI-FC-2026Q4-01-1-1', COND = 'KPI-FC-2026Q4-01-2-1';
  const engine = async () => {
    const P = (await broker.get('portfolio')).doc, docs = {};
    for (const d of P.divisions || []) { const g = await broker.get((RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null); if (g && g.doc) docs[d.id] = g.doc; }
    return { P: P, em: RD.withPortfolio(P, docs) };
  };
  const objOf = async (id) => ((await broker.get('portfolio')).doc.objectives || []).find((o) => o.id === id) || {};
  const shown = (v) => (v == null || !isFinite(v) ? '—' : String(Math.round(v)));
  const e0 = await engine();
  const r = await page(FILES.planning);
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'Lock Tera 25-30-R5 components');
  const p = r.page, ed = p.locator('[aria-label="Editor"]');
  try {
    await p.getByRole('button', { name: 'Structure', exact: true }).click();
    await p.getByRole('button', { name: 'More actions for Lock Tera 25-30-R5 components' }).click();
    await p.getByRole('menuitem', { name: 'Put it under another objective…', exact: true }).click();
    await ed.getByLabel('Under objective').selectOption(O1);
    await ed.getByRole('button', { name: 'Directly, one key result', exact: true }).click();
    await ed.locator('[data-k="' + KR2 + '"] input').check();
    await waitText(r, 'then (“Lock Tera 25-30-R5 components” alone, its own measure set aside)');
    await ed.getByRole('button', { name: 'Save link', exact: true }).click();
    await waitText(r, 'Link saved.');
    await live.waitFor(async () => !!((await objOf(O2)).parent), { timeout: 10000, what: 'the link on the broker' });
    T.eq('on the broker, on the objective', (await objOf(O2)).parent, { objectiveId: O1, direct: KR2 });
    T.eq('one portfolio PUT, accepted', puts(r).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
    T.ok(await has(r, 'Direct: KR2'), 'Structure nests it, measuring KR2');
    /* the Gantt nests it too (17:30): Collapse to Objectives folds the work under every objective and keeps the one
       under it in view; every objective row adds one under it */
    await p.getByRole('button', { name: 'Gantt', exact: true }).click();
    await p.locator('[aria-label="Collapse to"]').getByRole('button', { name: 'Objectives', exact: true }).click();
    const gk = await p.evaluate(() => [...document.querySelectorAll('.pgt-row[data-k]')].map((el) => el.getAttribute('data-k')));
    const i1 = gk.indexOf('objective:' + O1);
    T.eq('the Gantt, collapsed to objectives: Lock Tera right under Qualify the 10-cell stack, no stage-gates or boards',
      [i1 >= 0, gk[i1 + 1], gk.filter((k) => /^(stagegate|stagegateset|board|boardtile|milestonekr|mstep):/.test(k))], [true, 'objective:' + O2, []]);
    const gRow = p.locator('[data-k="objective:' + O2 + '"]');
    await gRow.hover();
    await gRow.getByRole('button', { name: 'Add objective under this one', exact: true }).click();
    await waitText(r, 'New objective, under “Lock Tera 25-30-R5 components”');
    await ed.getByRole('button', { name: 'Cancel', exact: true }).click();
    T.eq('the Gantt wrote nothing', puts(r).length, 1);
    const e1 = await engine();
    T.eq('the broker\'s engine: KR2 is Lock Tera\'s score, its own measure set aside', shown(RD.keyResultScore(KR2, e1.em)), shown(RD.objectiveScore(O2, e1.em)));
    T.ok(shown(RD.keyResultScore(KR2, e1.em)) !== shown(RD.keyResultOwnScore(KR2, e1.em)), 'not its own ' + shown(RD.keyResultOwnScore(KR2, e1.em)));
    T.ok(shown(RD.objectiveScore(O1, e1.em)) !== shown(RD.objectiveScore(O1, e0.em)), 'Qualify the 10-cell stack moves with it: ' + shown(RD.objectiveScore(O1, e0.em)) + ' to ' + shown(RD.objectiveScore(O1, e1.em)));
    T.eq('Planning wrote only the portfolio', [...new Set(stateWrites(r).map((x) => x.path))], ['/state/portfolio']);
    T.eq('Planning: no errors', clean(r), []);
  } finally { await r.close(); }

  /* Execution: Erin has no button while owners may not link; the CTO lets them; then she puts Run full roll-to-roll
     under Qualify the 10-cell short stack, its KPIs feeding KR1 */
  const ERIN = { email: 'erin@celadyne.com', orgRole: 'lead' };
  const PUT = 'Put it under another objective…';
  const y0 = await page(FILES.execution + '?objective=' + O3, { hubSession: ERIN });
  try {
    await waitText(y0, 'Loaded ');
    await waitText(y0, 'Run full roll-to-roll membrane production');
    T.eq('the setting off: no ' + PUT + ' for its owner', await y0.page.getByRole('button', { name: PUT, exact: true }).count(), 0);
    T.eq('Execution (Erin, off): wrote nothing, no errors', [stateWrites(y0).length, clean(y0)], [0, []]);
  } finally { await y0.close(); }
  const x = await page(FILES.execution + '?objective=' + O3);
  try {
    await waitText(x, 'Loaded ');
    await waitText(x, 'None: a top-level objective.');
    T.eq('the CTO: ' + PUT + ' always', await x.page.locator('[data-k="xokr-top"]').getByRole('button', { name: PUT, exact: true }).count(), 1);
    await x.page.getByRole('button', { name: 'Settings', exact: true }).click();
    await x.page.getByLabel('Owners may link their objectives to the key results above them').check();
    await waitText(x, 'Owners and division leads can now link their objectives here and in Sales.');
    await live.waitFor(async () => !!(((await broker.get('portfolio')).doc.okrLinks || {}).owners), { timeout: 10000, what: 'the setting in the plan' });
    const st = (await broker.get('portfolio')).doc.okrLinks;
    T.eq('kept in the plan', [st.owners, st.by], [true, CTO.email]);
    T.eq('one portfolio PUT', puts(x).map((y) => y.path + ' ' + y.status), ['/state/portfolio 200']);
    T.eq('Execution (the CTO): no errors', clean(x), []);
  } finally { await x.close(); }
  const y = await page(FILES.execution + '?objective=' + O3, { hubSession: ERIN });
  try {
    await waitText(y, 'Loaded ');
    const strip = y.page.locator('[data-k="xokr-top"]');
    await strip.waitFor();
    T.ok(/None: a top-level objective\./.test(await strip.innerText()), 'the setting on: Above it, none, and the button');
    await strip.getByRole('button', { name: PUT, exact: true }).click();
    const yed = y.page.locator('[aria-label="Editor"]');
    await yed.getByLabel('Under objective').selectOption(O1);
    await yed.getByRole('button', { name: 'Through its KPIs', exact: true }).click();
    await yed.getByLabel('Key result that Thickness variation (2σ) feeds').selectOption(KR1);
    await yed.getByLabel('Key result that Proton conductivity feeds').selectOption(KR1);
    await waitText(y, 'The KPIs that feed it count in different units');
    const line = await yed.locator('[data-k="okrl-shares"]').innerText();
    await yed.getByRole('button', { name: 'Save link', exact: true }).click();
    await waitText(y, 'Link saved.');
    await live.waitFor(async () => (((await objOf(O3)).parent || {}).feeds || []).length === 2, { timeout: 10000, what: 'the feeds on the broker' });
    T.eq('Erin\'s link, on the objective in the plan', (await objOf(O3)).parent, { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }, { kpiId: COND, krId: KR1 }] });
    T.eq('Erin wrote only the portfolio, once', puts(y).map((z) => z.path + ' ' + z.status), ['/state/portfolio 200']);
    const e2 = await engine();
    const parts = RD.okrKrParts(KR1, e2.em);
    const pct = (w) => Math.round(100 * w) + '%';
    const want = 'its own measure ' + pct(parts.parts[0].share) + ', Proton conductivity ' + pct(parts.parts.find((q) => q.kpi && q.kpi.id === COND).share) + ', Thickness variation (2σ) ' + pct(parts.parts.find((q) => q.kpi && q.kpi.id === THICK).share);
    T.ok(line.indexOf(want) >= 0, 'the sheet\'s shares are the broker engine\'s: ' + want);
    T.ok(shown(RD.keyResultScore(KR1, e2.em)) !== shown(RD.keyResultOwnScore(KR1, e2.em)), 'KR1 moves: ' + shown(RD.keyResultOwnScore(KR1, e2.em)) + ' to ' + shown(RD.keyResultScore(KR1, e2.em)));
    T.ok(/Proton conductivity feeds it, weighs 95 mS\/cm/.test(await y.page.locator('[data-k="xokr-up"]').innerText()), 'the strip says how it counts');
    T.eq('Execution (Erin): no errors', clean(y), []);
  } finally { await y.close(); }
});

add('Plan lock: the CTO turns it on in Planning (the portfolio only); a locked objective’s Edit objective records its versions in its division’s document; Toru revises its key results in Execution; the CTO unlocks and locks it again; Sam revises his in Sales', async () => {
  /* December 8. The pages' today is the real one, so the objectives are locked by records of their own (the day after
     they started), not by date: the scenario means the same on any day. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const EL1 = 'OBJ-EL-2026Q4-01', BD = 'OBJ-BD-2026Q4-01', HFR = 'KPI-EL-2026Q4-01-1-2';
  const pv = async (id, objId) => RD.planVersionsOf((await broker.get(id)).doc, objId);
  const kinds = async (id, objId) => (await pv(id, objId)).map((v) => v.kind || '');
  const lockRec = (P, objId, n) => { const o = (P.objectives || []).find((x) => x.id === objId); (P.planLockLog = P.planLockLog || []).push({ id: 'LK-' + objId + '-' + n, objectiveId: objId, act: 'locked', day: o.plannedStart + 1, by: CTO.email, reason: 'Freeze for the review' }); };
  const iso = (d) => new Date(Date.UTC(2020, 0, 1) + d * 86400000).toISOString().slice(0, 10);

  /* Planning: Settings turns plan locks on: one portfolio PUT */
  const r = await page(FILES.planning);
  try {
    await r.page.waitForLoadState('networkidle');
    await waitText(r, 'Qualify the 10-cell short stack for durability testing');
    await r.page.getByRole('button', { name: 'Settings', exact: true }).click();
    await r.page.getByLabel('Lock every objective’s plan on its quarter’s lock date').check();
    await waitText(r, 'Plans now lock on each quarter’s lock date.');
    await live.waitFor(async () => !!(((await broker.get('portfolio')).doc.planLock || {}).on), { timeout: 10000, what: 'plan locks on, on the broker' });
    const pl = (await broker.get('portfolio')).doc.planLock;
    T.eq('on the broker: on, 14 days, by the CTO', [pl.on, pl.days, pl.by], [true, 14, CTO.email]);
    T.eq('one portfolio PUT', puts(r).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
    T.eq('Planning (on): no errors', clean(r), []);
  } finally { await r.close(); }

  /* Qualify the 10-cell short stack locked by a record; Planning's Edit objective moves its end with a reason */
  await broker.saveAs('portfolio', (P) => { lockRec(P, EL1, 1); lockRec(P, BD, 1); });
  const end0 = ((await broker.get('portfolio')).doc.objectives.find((o) => o.id === EL1)).plannedEnd;
  const q = await page(FILES.planning);
  try {
    await q.page.waitForLoadState('networkidle');
    await waitText(q, 'Qualify the 10-cell short stack for durability testing');
    const p = q.page, ed = p.locator('[aria-label="Editor"]');
    await p.getByRole('button', { name: 'Structure', exact: true }).click();
    await p.getByRole('button', { name: 'More actions for Qualify the 10-cell short stack for durability testing' }).click();
    await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    await waitText(q, 'A change to its statement, quarter, planned dates or owners is recorded in Plan history as v4, with your reason.');
    await ed.getByLabel('Planned end').fill(iso(end0 + 7));
    await waitText(q, 'Recorded in Plan history as v4: Planned end:');
    await ed.getByRole('button', { name: 'Save objective', exact: true }).click();
    await waitText(q, 'The objective is locked: say why it changes.');
    await ed.getByLabel('Why it changes').fill('The endurance hold runs a week longer');
    await ed.getByRole('button', { name: 'Save objective', exact: true }).click();
    await waitText(q, 'Objective saved. Recorded as v4 in Plan history.');
    await live.waitFor(async () => (await pv('EXEC-DIV-EL', EL1)).length === 4, { timeout: 10000, what: 'v4 on the broker' });
    const vs = await pv('EXEC-DIV-EL', EL1);
    T.eq('Electrolyzer’s document: v3 Locked (its record), v4 Objective', vs.slice(2).map((v) => [v.kind, v.reason, v.committedBy]), [['lock', 'Freeze for the review', CTO.email], ['objective', 'The endurance hold runs a week longer', CTO.email]]);
    T.eq('the end moved in the plan', ((await broker.get('portfolio')).doc.objectives.find((o) => o.id === EL1)).plannedEnd, end0 + 7);
    T.eq('the portfolio and Electrolyzer’s document, once each', puts(q).map((x) => x.path + ' ' + x.status).sort(), ['/state/EXEC-DIV-EL 200', '/state/portfolio 200']);
    T.eq('Planning (Edit objective): no errors', clean(q), []);
  } finally { await q.close(); }

  /* Execution: Toru (its owner and lead) revises a target through Revise OKR: v5, Electrolyzer's document only */
  const x = await page(FILES.execution + '?objective=' + EL1 + '&tab=krs', { hubSession: LEAD });
  try {
    await waitText(x, 'Loaded ');
    await waitText(x, 'Check-ins stay open; changes to key results go through Revise OKR.');
    T.eq('no Add key result on a locked plan', await x.page.getByRole('button', { name: 'Add key result', exact: true }).count(), 0);
    await x.page.locator('[data-k="kr-panel"]').getByRole('button', { name: 'Revise OKR', exact: true }).click();
    const ed = x.page.locator('[aria-label="Editor"]');
    await ed.getByLabel('KR1 High-frequency resistance target').fill('65');
    await ed.getByLabel('KR1 High-frequency resistance target').press('Tab');
    await ed.getByLabel('Why the plan changes').fill('HFR target too tight for the new PTL');
    await ed.getByLabel('Why the plan changes').press('Tab');
    await ed.getByRole('button', { name: 'Commit as v5', exact: true }).click();
    await waitText(x, 'Key results revised as v5.');
    await live.waitFor(async () => (await pv('EXEC-DIV-EL', EL1)).length === 5, { timeout: 10000, what: 'v5 on the broker' });
    const d = (await broker.get('EXEC-DIV-EL')).doc;
    T.eq('v5 Key results by Toru; the target in the document', [RD.planVersionsOf(d, EL1)[4].kind, RD.planVersionsOf(d, EL1)[4].committedBy, d.kpis.find((k) => k.id === HFR).target], ['okr', LEAD.email, 65]);
    T.eq('Execution (Toru) wrote Electrolyzer’s document only', [...new Set(stateWrites(x).map((y) => y.path))], ['/state/EXEC-DIV-EL']);
    T.eq('Execution (Toru): no errors', clean(x), []);
  } finally { await x.close(); }

  /* Execution: the CTO unlocks it (the portfolio), then locks it again (a Re-planned version) */
  const u = await page(FILES.execution + '?objective=' + EL1 + '&tab=krs');
  try {
    await waitText(u, 'Loaded ');
    await u.page.getByRole('button', { name: 'Plan locked, v5', exact: true }).click();
    await u.page.getByRole('menuitem', { name: 'Unlock for re-planning…', exact: true }).click();
    const ed = u.page.locator('[aria-label="Editor"]');
    await ed.getByLabel('Reason').fill('The customer moved the durability window');
    await ed.getByRole('button', { name: 'Unlock', exact: true }).click();
    await waitText(u, 'Unlocked for re-planning. Lock it again to record the changes as one revision.');
    await live.waitFor(async () => ((await broker.get('portfolio')).doc.planLockLog || []).some((y) => y.act === 'unlocked'), { timeout: 10000, what: 'the unlock on the broker' });
    await u.page.getByRole('button', { name: 'Unlocked for re-planning', exact: true }).click();
    await u.page.getByRole('menuitem', { name: 'Lock again…', exact: true }).click();
    await ed.getByRole('button', { name: 'Lock again', exact: true }).click();
    await waitText(u, 'Plan locked. Changes to it now go through a revision, with a reason.');
    await live.waitFor(async () => (await pv('EXEC-DIV-EL', EL1)).length === 6, { timeout: 10000, what: 'v6 on the broker' });
    T.eq('v6 Re-planned, with the unlock’s reason', [(await pv('EXEC-DIV-EL', EL1))[5].kind, /^The customer moved the durability window \(unlocked /.test((await pv('EXEC-DIV-EL', EL1))[5].reason)], ['replan', true]);
    T.eq('the records', ((await broker.get('portfolio')).doc.planLockLog || []).filter((y) => y.objectiveId === EL1).map((y) => y.act), ['locked', 'unlocked', 'locked']);
    T.eq('Execution (the CTO) wrote the portfolio and Electrolyzer’s document', [...new Set(stateWrites(u).map((y) => y.path))].sort(), ['/state/EXEC-DIV-EL', '/state/portfolio']);
    T.eq('Execution (the CTO): no errors', clean(u), []);
  } finally { await u.close(); }

  /* Sales: Sam revises his own key result: the Locked version, then Key results, in Business Development's document */
  const SAM = { email: 'sam@celadyne.com', orgRole: 'lead' };
  const sl = await page(FILES.sales + '?objective=' + BD + '&tab=krs', { hubSession: SAM });
  try {
    await waitText(sl, 'Loaded ');
    await sl.page.locator('[data-k="kr-panel"]').getByRole('button', { name: 'Revise OKR', exact: true }).click();
    const ed = sl.page.locator('[aria-label="Editor"]');
    await ed.getByLabel('KR2 statement').fill('Grow qualified pipeline to $5 M');
    await ed.getByLabel('KR2 statement').press('Tab');
    await ed.getByLabel('Why the plan changes').fill('Two more utilities in the funnel');
    await ed.getByLabel('Why the plan changes').press('Tab');
    await ed.getByRole('button', { name: 'Commit as v2', exact: true }).click();
    await waitText(sl, 'Key results revised as v2.');
    await live.waitFor(async () => (await pv('BIZ-DIV-BD', BD)).length === 2, { timeout: 10000, what: 'v2 on the broker' });
    T.eq('Business Development’s document: Locked, then Key results by Sam', [await kinds('BIZ-DIV-BD', BD), (await pv('BIZ-DIV-BD', BD))[1].committedBy], [['lock', 'okr'], SAM.email]);
    T.eq('Sales (Sam) wrote its division’s document only', [...new Set(stateWrites(sl).map((y) => y.path))], ['/state/BIZ-DIV-BD']);
    T.eq('Sales (Sam): no errors', clean(sl), []);
  } finally { await sl.close(); }
});

add('Plan lock: deleting a locked objective in Planning asks why and records a Deleted version in its division’s document; Plan locks lists it; Execution still loads', async () => {
  /* December 8, 14:50 (Corey): "deleting a locked objective is allowed and recorded as a version". Locked by a record of
     its own (the day after it started), so the scenario means the same on any day. */
  const RD = require(path.join(REPO, 'rdcore.js'));
  const EL1 = 'OBJ-EL-2026Q4-01', NAME = 'Qualify the 10-cell short stack for durability testing';
  const pv = async (id, objId) => RD.planVersionsOf((await broker.get(id)).doc, objId);
  await broker.saveAs('portfolio', (P) => {
    const o = P.objectives.find((x) => x.id === EL1);
    (P.planLockLog = P.planLockLog || []).push({ id: 'LK-' + EL1 + '-1', objectiveId: EL1, act: 'locked', day: o.plannedStart + 1, by: CTO.email, reason: 'Freeze for the review' });
  });
  const r = await page(FILES.planning);
  try {
    await r.page.waitForLoadState('networkidle');
    await waitText(r, NAME);
    const p = r.page, ed = p.locator('[aria-label="Editor"]');
    await p.getByRole('button', { name: 'Structure', exact: true }).click();
    await p.getByRole('button', { name: 'More actions for ' + NAME }).click();
    await p.getByRole('menuitem', { name: 'Delete', exact: true }).click();
    await waitText(r, 'Its plan is locked. Deleting it records the plan as it stands as v4, Deleted, with your reason.');
    await ed.getByRole('button', { name: 'Delete objective', exact: true }).click();
    await waitText(r, 'The objective is locked: say why it’s deleted.');
    T.eq('nothing written without a reason', puts(r).length, 0);
    await ed.getByLabel('Why it’s deleted').fill('Tera cancelled the program');
    await ed.getByLabel('Why it’s deleted').press('Tab');
    await ed.getByRole('button', { name: 'Delete objective', exact: true }).click();
    await waitText(r, 'Recorded as v4, Deleted, in Plan locks on the Overview.');
    await live.waitFor(async () => (await pv('EXEC-DIV-EL', EL1)).length === 4, { timeout: 10000, what: 'v4 on the broker' });
    const vs = await pv('EXEC-DIV-EL', EL1), P1 = (await broker.get('portfolio')).doc;
    T.eq('Electrolyzer’s document: v3 Locked (its record), v4 Deleted with the plan as it stood', vs.slice(2).map((v) => [v.kind, v.reason, v.committedBy, v.snapshot.obj && v.snapshot.obj.statement]),
      [['lock', 'Freeze for the review', CTO.email, NAME], ['deleted', 'Tera cancelled the program', CTO.email, NAME]]);
    T.eq('the portfolio: gone, and the log names it', [P1.objectives.some((o) => o.id === EL1), (P1.planLockLog || []).map((x) => [x.act, x.statement || '', x.doc || ''])],
      [false, [['locked', '', ''], ['deleted', NAME, 'EXEC-DIV-EL']]]);
    await live.waitFor(async () => puts(r).length >= 2, { timeout: 10000, what: 'both saves' });
    T.eq('the portfolio and Electrolyzer’s document, once each', puts(r).map((x) => x.path + ' ' + x.status).sort(), ['/state/EXEC-DIV-EL 200', '/state/portfolio 200']);
    await p.getByRole('button', { name: 'Overview', exact: true }).click();
    await waitText(r, 'by Corey Staller: “Tera cancelled the program”');
    T.eq('Plan locks lists it as Deleted', (await p.locator('[data-k="r-' + EL1 + '-4"]').innerText()).replace(/\s+/g, ' ').trim().startsWith('v4 Deleted ' + NAME), true);
    T.eq('Planning (delete): no errors', clean(r), []);
  } finally { await r.close(); }

  /* Execution loads Electrolyzer's document, versions of a deleted objective and all */
  const x = await page(FILES.execution);
  try {
    await waitText(x, 'Loaded ');
    T.eq('Execution: no errors, nothing written', [clean(x), stateWrites(x).length], [[], 0]);
  } finally { await x.close(); }
});

add('Product types by model: Planning switches HP membrane to Varies by model (its lines’ type stored on the broker, the Orders document once) and types a model; Sales adds a CCM by its model; the Orders app’s CCM page names it', async () => {
  /* December 7: HP membrane is a membrane with a second model, HP6-12 CCM. The CTO switches it to Varies by model: one
     portfolio PUT and one Orders document PUT, its two older orders' lines storing Membrane, its models starting as
     Membrane. He makes HP6-12 CCM a CCM (the portfolio alone). Sam adds a CCM order: the CCM card lists HP membrane
     with Any CCM model and HP6-12 CCM; the line is a CCM, and so is its PO number. The Orders app's CCM page names
     HP membrane's CCM model. */
  await broker.saveAs('portfolio', (d) => {
    d.products.forEach((p) => { const k = { 'PRD-FC-1': 'membrane', 'PRD-EL-1': 'stack', 'PRD-EL-2': 'system' }[p.id]; if (k) p.kind = k; });
    d.models.push({ id: 'MDL-FC-1-2', productId: 'PRD-FC-1', name: 'HP6-12 CCM', order: 2 });
  });
  const prodOn = async (id) => ((await broker.get('portfolio')).doc.products || []).find((x) => x.id === id) || {};
  const modelsOn = async () => ((await broker.get('portfolio')).doc.models || []).filter((m) => m.productId === 'PRD-FC-1').map((m) => m.kind || null);
  const linesOn = async () => (await ordersOn()).filter((o) => ['ord-1036', 'ord-1041', 'ord-1038'].indexOf(o.id) >= 0).sort((x, y) => x.no - y.no).map((o) => o.lines.map((l) => l.kind || '-').join(','));
  let r = await page(FILES.planning);
  await r.page.waitForLoadState('networkidle');
  await waitText(r, 'HP membrane');
  const p = r.page, ed = p.locator('[aria-label="Editor"]');
  await p.getByRole('button', { name: 'Structure', exact: true }).click();
  await p.getByRole('button', { name: 'More actions for HP membrane' }).click();
  await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await ed.getByLabel('Product type').selectOption('bymodel');
  await waitText(r, '2 order lines take Membrane from this product today.');
  T.eq('its models and their types, as they start', (await ed.locator('[data-k="ped-mtypes"]').innerText()).replace(/\s+/g, ' ').trim(), 'HP6-12 Membrane HP6-12 CCM Membrane');
  await ed.getByRole('button', { name: 'Save product', exact: true }).click();
  await waitText(r, 'Product saved. Its type varies by model; 2 order lines keep Membrane.');
  await live.waitFor(async () => (await linesOn()).join(' ') === 'membrane - membrane', { timeout: 10000, what: 'the lines’ type on the broker' });
  await live.waitFor(async () => (await prodOn('PRD-FC-1')).kind === 'bymodel', { timeout: 10000, what: 'the product on the broker' });
  T.eq('on the broker: HP membrane varies by model, its models start as Membrane; its lines store Membrane, the stack’s nothing',
    [(await prodOn('PRD-FC-1')).kind, await modelsOn(), await linesOn()], ['bymodel', ['membrane', 'membrane'], ['membrane', '-', 'membrane']]);
  T.eq('one portfolio PUT and one Orders document PUT, accepted', puts(r).map((x) => x.path + ' ' + x.status).sort(), ['/state/orders 200', '/state/portfolio 200']);
  const n = puts(r).length;
  await p.getByRole('button', { name: 'More actions for HP6-12 CCM' }).click();
  await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await ed.getByLabel(/^Type/).selectOption('ccm');
  await ed.getByRole('button', { name: 'Save model', exact: true }).click();
  await waitText(r, 'Model saved.');
  await live.waitFor(async () => (await modelsOn())[1] === 'ccm', { timeout: 10000, what: 'the model’s type on the broker' });
  T.eq('a model’s type: the portfolio alone', puts(r).slice(n).map((x) => x.path + ' ' + x.status), ['/state/portfolio 200']);
  T.ok(await has(r, 'Varies by model'), 'Structure says it varies by model');
  T.ok(stateWrites(r).every((x) => WRITES.planning(x.path)), 'Planning writes only what it may');
  T.eq('Planning: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.sales + '?objective=OBJ-BD-2026Q4-01&tab=orders', { hubSession: SAM });
  await waitText(r, 'RID-STK-1043 · Ridgeline Power');
  const se = r.page.locator('aside[aria-label="Editor"]');
  await r.page.getByRole('button', { name: 'Add order' }).click();
  await se.getByRole('group', { name: 'What’s ordered' }).getByRole('button', { name: /^CCM/ }).click();
  await se.getByLabel('Customer', { exact: true }).fill('Tamarack Energy');
  await se.getByLabel('Line 1 product').selectOption('PRD-FC-1');
  T.eq('line 1’s models: Any CCM model and the CCM one', await se.getByLabel('Line 1 model').locator('option').allInnerTexts(), ['Any CCM model', 'HP6-12 CCM (CCM)']);
  await se.getByLabel('Line 1 model').selectOption('MDL-FC-1-2');
  await se.getByLabel('Line 1 quantity').fill('25');
  await se.getByLabel('Line 1 unit price').fill('180');
  await se.getByLabel(/^Desired ship date/).fill('2026-11-27');
  T.eq('the PO number with the CCM code; the line counts pieces', [(await se.locator('[data-k="ord-po"] .ord-ponum').innerText()).replace(/\s+/g, ''), await se.getByLabel('Line 1 unit', { exact: true }).inputValue()], ['TAM-CCM-1044', 'pieces']);
  await se.locator('.sh-foot').getByRole('button', { name: 'Add order' }).click();
  await waitText(r, 'TAM-CCM-1044 added.');
  await live.waitFor(async () => (await ordersOn()).some((o) => o.ref === 'TAM-CCM-1044'), { timeout: 10000, what: 'TAM-CCM-1044 on the broker' });
  const o = (await ordersOn()).find((x) => x.ref === 'TAM-CCM-1044');
  T.eq('on the broker: HP membrane, its CCM model, a CCM line', [o.lines[0].productId, o.lines[0].modelId, o.lines[0].kind, o.lines[0].unit], ['PRD-FC-1', 'MDL-FC-1-2', 'ccm', 'pieces']);
  T.ok(stateWrites(r).every((x) => WRITES.sales(x.path)), 'Sales writes only what it may');
  T.eq('Sales: no errors', clean(r), []);
  await r.close();

  r = await page(FILES.orders);
  await waitText(r, 'Ordered and shipped');
  await r.page.locator('[data-k="nav-ccm"]').click();
  await waitText(r, 'HP membrane (HP6-12 CCM)');
  T.ok(await has(r, 'TAM-CCM-1044'), 'the CCM page lists the order');
  T.eq('Orders: nothing written', stateWrites(r).length, 0);
  T.eq('Orders: no errors', clean(r), []);
  await r.close();
});
add('Hub: signs in through the broker, which keeps its users and settings; the page holds no key', async () => {
  if (!HUB_DIR || !fs.existsSync(path.join(HUB_DIR, 'index.html'))) { console.log('   skipped: pass --hub <the folder with the Hub\'s index.html>'); return; }
  const html = fs.readFileSync(path.join(HUB_DIR, 'index.html'), 'utf8');
  T.ok(!/X-Master-Key|api\.jsonbin\.io\/v3/.test(html), 'the page sends no JSONBin key and names no JSONBin address');
  T.ok(!/\$2[aby]\$\d\d\$/.test(html) && !/(^|[^0-9a-f])[0-9a-f]{24}([^0-9a-f]|$)/.test(html), 'and holds nothing shaped like a JSONBin key or bin id');
  const files = { 'index.html': path.join(HUB_DIR, 'index.html') };
  ['logo.png', 'manifest.json'].forEach((f) => { if (fs.existsSync(path.join(HUB_DIR, f))) files[f] = path.join(HUB_DIR, f); });
  const hubSite = await live.serve({ files: files });
  const pages = [];
  const open = async (opts) => { const r = await hubOpen(hubSite, opts); pages.push(r); return r; };
  try {
    const roster = (await usersNow()).map((u) => u.email);
    await broker.writeRaw(HUB_SETTINGS_BIN, { version: 2, trackers: [{ id: 'fc', name: 'Fuel cells', divisionId: 'DIV-FC' }], activeQuarter: '',
      brokerToken: 'the-old-copy-in-the-bin' }, { create: true });
    await setPeople({ [CTO.email]: { pin: '135792' }, [LEAD.email]: { pin: '246810' }, [IC.email]: { pin: '111111' }, 'dana@celadyne.com': { pin: '222222' } });

    /* signing in */
    const r = await open();
    T.eq('signed out: the sign-in screen', await hubView(r), 'view-login');
    await hubSignIn(r, LEAD.email, '000000');
    T.eq('a wrong PIN: how many tries are left and the wait after them', await hubSaid(r),
      { text: 'Email or PIN is incorrect. 4 more tries, then a 15-minute wait.', kind: 'inline-error' });
    T.eq('the PIN box empties; the email stays', await r.page.evaluate(() => [document.getElementById('login-pin').value, document.getElementById('login-email').value]), ['', LEAD.email]);
    for (let i = 0; i < 3; i++) await hubSignIn(r, LEAD.email, '000000');
    T.eq('counting down', (await hubSaid(r)).text, 'Email or PIN is incorrect. 1 more try, then a 15-minute wait.');
    await hubSignIn(r, LEAD.email, '000000');
    const locked = await hubSaid(r);
    T.ok(/^Too many wrong PINs for this email\. Try again after .+\.$/.test(locked.text) && locked.kind === 'inline-warn', 'the fifth: a wait, in amber, until a time (' + locked.text + ')');
    await hubSignIn(r, LEAD.email, '246810');
    T.eq('while it lasts, even the right PIN waits', [await hubView(r), (await hubSaid(r)).kind], ['view-login', 'inline-warn']);
    const portalTry = await broker.api('/auth/pin', { method: 'POST', body: { email: LEAD.email, pin: '246810', addr: '10.0.0.9' }, token: SIGNIN_TOKEN });
    T.eq('the portal\'s sign-in waits too: one count for both', portalTry.status, 429);
    /* each later wait is twice as long, so a third is an hour or more: said in hours (the broker's answer stands in
       for the hours of waiting it would take to get it) */
    const later = await open();
    await later.page.route(/\/hub\/signin$/, (q) => q.fulfill({ status: 401, contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: false, reason: 'wrong', left: 2, lockMinutes: 120 }) }));
    await hubSignIn(later, LEAD.email, '000000');
    T.eq('a wait of an hour or more, in hours', await hubSaid(later),
      { text: 'Email or PIN is incorrect. 2 more tries, then a 2-hour wait.', kind: 'inline-error' });
    await hubSignIn(r, IC.email, '111111');
    T.eq('the right PIN: the Hub', await hubView(r), 'view-hub');
    const s1 = await hubStored(r);
    T.ok(s1 && /^hub1\./.test(s1.token) && s1.email === IC.email && s1.role === 'user' && s1.orgRole === 'ic' && s1.issuedAt > 0,
      'hub_session_v1: the broker\'s token, with the fields it always had');
    T.ok(Math.abs(s1.expiresAt - Date.now() - 30 * 864e5) < 300000, 'Remember this device: 30 days');
    T.ok(!/pinHash|"salt"|iterations/.test(JSON.stringify(s1)), 'no hash, salt or rounds in it');
    await live.waitFor(async () => ((await usersNow()).find((u) => u.email === IC.email) || {}).lastLogin > 0, { timeout: 10000, what: 'lastLogin' });
    T.ok(true, 'the broker saved lastLogin');
    await live.waitFor(async () => (await r.page.evaluate(() => (STATE.config || {}).brokerToken)) === broker.token, { timeout: 20000, what: 'the broker token, with the settings' });
    T.ok(true, 'the broker token comes with the Hub settings: the broker\'s own, not the bin\'s old copy');
    await live.waitFor(async () => r.log.broker.some((x) => x.path === '/state/portfolio' && x.status === 200), { timeout: 20000, what: 'the portfolio' });
    T.ok(true, 'and the portfolio loads with it');
    T.ok(!r.log.blocked.some((u) => /jsonbin/i.test(u)), 'nothing went to JSONBin');
    const day = await open();
    await hubSignIn(day, 'dana@celadyne.com', '222222', false);
    T.ok(Math.abs((await hubStored(day)).expiresAt - Date.now() - 864e5) < 300000, 'unticked: a day');

    /* my own settings: the broker saves just those fields, on my own record */
    const before = await usersNow();
    await hubMenu(r, 'acct-edit');
    const dv = r.page.locator('[data-o3="default-view"][data-v="collapsed"]').first();
    await dv.waitFor({ timeout: 15000 });
    await dv.click();
    await live.waitFor(async () => r.log.broker.some((x) => x.path === '/hub/me/prefs' && x.method === 'POST' && x.status === 200), { timeout: 10000, what: 'the save' });
    const after = await usersNow();
    T.ok(Object.values((after.find((u) => u.email === IC.email) || {}).sectionDefaults || {}).includes('collapsed'), 'a default view, saved on Maya\'s own record');
    T.eq('nobody else\'s record touched', after.filter((u) => u.email !== IC.email), before.filter((u) => u.email !== IC.email));
    T.ok(!r.log.broker.some((x) => /^\/hub\/users/.test(x.path)), 'the page never asked for the users list');

    /* changing my PIN signs my other devices out */
    const r2 = await open();
    await hubSignIn(r2, IC.email, '111111');
    T.eq('Maya on a second device', [await hubView(r2), await hubSaid(r2)], ['view-hub', null]);
    await hubMenu(r, 'acct-pin');
    await r.page.fill('#changepin-current', '999999');
    await r.page.fill('#changepin-new', '135791');
    await r.page.fill('#changepin-new2', '135791');
    await r.page.click('#modal-content [data-act="save"]');
    T.eq('the current PIN wrong: the tries left, counted as at sign-in', await modalSays(r, 'change-pin-error'),
      { text: 'Current PIN is incorrect. 4 more tries, then a 15-minute wait.', kind: 'inline-error' });
    T.eq('the current PIN box empties', await r.page.inputValue('#changepin-current'), '');
    await r.page.fill('#changepin-current', '111111');
    await r.page.click('#modal-content [data-act="save"]');
    T.ok(await hubToast(r, /^PIN changed\. Your other devices are signed out\.$/), 'changed: "PIN changed. Your other devices are signed out."');
    const s1b = await hubStored(r);
    T.ok(s1b.token && s1b.token !== s1.token && s1b.expiresAt === s1.expiresAt, 'this device has a new token, ending when the old one would have');
    await r2.page.reload();
    await r2.page.waitForFunction(() => document.getElementById('view-login').classList.contains('active'), null, { timeout: 20000 });
    T.eq('the other device: back to Sign in, saying why', await hubSaid(r2), { text: 'Your sign-in has ended. Sign in again.', kind: 'inline-info' });
    T.eq('and its session is gone from that device', await hubStored(r2), null);
    await r.page.reload();
    await r.page.waitForFunction(hubActive, null, { timeout: 20000 });
    await r.page.waitForTimeout(1500);
    T.eq('this device carries on', await hubView(r), 'view-hub');
    await hubSignIn(r2, IC.email, '111111');
    T.eq('the old PIN is wrong now', (await hubSaid(r2)).text, 'Email or PIN is incorrect. 4 more tries, then a 15-minute wait.');
    await hubSignIn(r2, IC.email, '135791');
    T.eq('the new one works', await hubView(r2), 'view-hub');

    /* admins: the list, Reset PIN, Disable, Remove, Add, the last admin, the Hub settings */
    const ra = await open();
    await hubSignIn(ra, CTO.email, '135792');
    await hubMenu(ra, 'header-settings-btn');
    await ra.page.waitForSelector('#drawer-user-list .user-row', { timeout: 15000 });
    const listed = await ra.page.$$eval('#drawer-user-list .user-row .email', (els) => els.map((e) => e.getAttribute('title')));
    T.eq('the admin\'s list comes from the broker', listed.slice().sort(), roster.slice().sort());
    const usersAnswer = await broker.api('/hub/users', { token: (await hubStored(ra)).token });
    T.ok(usersAnswer.status === 200 && !/pinHash|"salt"|"iterations"|sessionsFrom/.test(usersAnswer.text), 'with no hash, salt, rounds or sessionsFrom in it');
    T.eq('the Users note', await ra.page.locator('#drawer-admin-section .drawer-section-note').innerText(),
      'Admins only. Changes reach people within five minutes. Reset PIN, Disable and Remove also sign them out of the Hub and the portal.');
    T.eq('the footer names no bin', (await ra.page.locator('#drawer-config-section .drawer-foot').innerText()).replace(/\s+/g, ' ').trim(),
      'Users and settings: kept by the broker · division links: Fuel cells');
    await ra.page.click(`#drawer-user-list button[data-act="reset"][data-email="${IC.email}"]`);
    T.eq('Reset PIN says they\'re signed out', await ra.page.locator('#modal-content p.intro').innerText(),
      'They’re signed out of the Hub and the portal. Share the new PIN with them in person; they can change it after signing in.');
    await ra.page.fill('#resetpin-input', '424242');
    await ra.page.click('#modal-content [data-act="save"]');
    T.ok(await hubToast(ra, /^PIN reset for maya@celadyne\.com\. They’re signed out\.$/), 'reset: "PIN reset for maya@celadyne.com. They’re signed out."');
    await r2.page.reload();
    await r2.page.waitForFunction(() => document.getElementById('view-login').classList.contains('active'), null, { timeout: 20000 });
    T.eq('Maya\'s device: signed out', (await hubSaid(r2)).text, 'Your sign-in has ended. Sign in again.');
    await hubSignIn(r2, IC.email, '424242');
    T.eq('the PIN she was given works', await hubView(r2), 'view-hub');
    await ra.page.click(`#drawer-user-list button[data-act="toggle"][data-email="${LEAD.email}"]`);
    T.ok(await hubToast(ra, /^toru@celadyne\.com disabled and signed out$/), 'Disable: "toru@celadyne.com disabled and signed out"');
    T.ok((await usersNow()).find((u) => u.email === LEAD.email).disabled === true, 'Toru disabled in the users bin');
    await ra.page.waitForSelector(`#drawer-user-list button[data-act="toggle"][data-email="${LEAD.email}"][title="Enable"]`, { timeout: 15000 });
    await ra.page.click(`#drawer-user-list button[data-act="toggle"][data-email="${LEAD.email}"]`);
    T.ok(await hubToast(ra, /^toru@celadyne\.com enabled$/), 'and enabled again');
    await ra.page.click('#drawer-user-list button[data-act="delete"][data-email="ken@celadyne.com"]');
    T.eq('Remove says their sessions end too', await ra.page.locator('#modal-content p.intro').innerText(),
      'This deletes the account permanently and signs them out of the Hub and the portal.');
    await ra.page.click('#modal-content [data-act="confirm"]');
    T.ok(await hubToast(ra, /^ken@celadyne\.com removed$/), 'removed');
    T.ok(!(await usersNow()).some((u) => u.email === 'ken@celadyne.com'), 'Ken is out of the users bin');
    await ra.page.click('#drawer-add-user');
    await ra.page.fill('#adduser-email', 'new.person@celadyne.com');
    await ra.page.fill('#adduser-pin', '777777');
    await ra.page.click('#modal-content [data-act="save"]');
    T.ok(await hubToast(ra, /^new\.person@celadyne\.com added$/), 'Add user: added');
    const added = (await usersNow()).find((u) => u.email === 'new.person@celadyne.com');
    T.ok(added && added.role === 'user' && added.iterations === 200000 && added.pinHash && added.salt, 'the broker hashed the new PIN the Hub\'s way');
    const r3 = await open();
    await hubSignIn(r3, 'new.person@celadyne.com', '777777');
    T.eq('the new person signs in', await hubView(r3), 'view-hub');
    await ra.page.waitForSelector('#drawer-user-list button[data-act="edit"][data-email="dana@celadyne.com"]', { timeout: 15000 });
    await ra.page.click('#drawer-user-list button[data-act="edit"][data-email="dana@celadyne.com"]');
    await ra.page.locator('#edituser-admin').uncheck();
    await ra.page.click('#modal-content [data-act="save"]');
    T.ok(await hubToast(ra, /^dana@celadyne\.com updated$/), 'Dana is no longer an admin');
    T.eq('Dana\'s own device still says admin', (await hubStored(day)).role, 'admin');
    await day.page.reload();
    await live.waitFor(async () => ((await hubStored(day)) || {}).role === 'user', { timeout: 15000, what: 'the role, from the broker' }).catch(() => {});
    T.eq('until it asks the broker (at load, and every five minutes): then a user', ((await hubStored(day)) || {}).role, 'user');
    await ra.page.waitForSelector(`#drawer-user-list button[data-act="edit"][data-email="${CTO.email}"]`, { timeout: 15000 });
    await ra.page.click(`#drawer-user-list button[data-act="edit"][data-email="${CTO.email}"]`);
    await ra.page.locator('#edituser-admin').uncheck();
    await ra.page.click('#modal-content [data-act="save"]');
    T.eq('unticking Admin on the only admin: refused, with why', await modalSays(ra, 'edit-user-error'),
      { text: 'The Hub needs at least one admin. Make someone else an admin first.', kind: 'inline-error' });
    T.eq('still an admin', (await usersNow()).find((u) => u.email === CTO.email).role, 'admin');
    await ra.page.click('#modal-content [data-act="cancel"]');
    const q = await ra.page.$$eval('#drawer-quarter-select option', (os) => os.map((o) => o.value).filter((v) => v));
    if (q.length) {
      await ra.page.selectOption('#drawer-quarter-select', q[q.length - 1]);
      await ra.page.click('#drawer-quarter-save');
      await live.waitFor(async () => ((await broker.readDoc(HUB_SETTINGS_BIN)).record || {}).activeQuarter === q[q.length - 1], { timeout: 10000, what: 'the quarter saved' });
      const stored = (await broker.readDoc(HUB_SETTINGS_BIN)).record;
      T.ok(stored.updatedBy === CTO.email && stored.version === 2 && stored.trackers.length === 1 && !('brokerToken' in stored),
        'the pinned quarter saved through the broker: merged, who saved it noted, the bin\'s copy of the token gone');
    } else {
      T.ok(false, 'the quarter picker offers a quarter');
    }

    /* a device signed in before this change: its record has no token, so it signs in once more */
    const ro = await open({ hubSession: IC });
    T.eq('a sign-in from before: Sign in, saying it ended', [await hubView(ro), await hubSaid(ro)],
      ['view-login', { text: 'Your sign-in has ended. Sign in again.', kind: 'inline-info' }]);
    T.eq('and it is gone from the device', await hubStored(ro), null);
    T.eq('nothing read on its strength: only whether anyone can sign in', ro.log.broker.map((x) => x.path.split('?')[0]), ['/hub/status']);
    const rd = await open({ storage: { hub_config_v1: { masterKey: 'an-old-key', usersBinId: 'an-old-bin', hubConfigBinId: 'another', trackerBinId: '', trackers: [{ id: 'x', name: 'X' }] } } });
    T.eq('a device\'s old JSONBin settings are dropped on load; the rest kept', await rd.page.evaluate(() => JSON.parse(localStorage.getItem('hub_config_v1'))),
      { trackers: [{ id: 'x', name: 'X' }] });

    /* the broker can't read the users bin: nothing counts, and the page says so */
    await broker.restart();
    await broker.fail('users', { mode: 500, ops: 'read' });
    const rf = await open();
    T.eq('at load: the sign-in screen, saying PINs can\'t be checked', await hubSaid(rf), { text: 'The Hub can’t check PINs right now. Try again in a minute.', kind: 'inline-warn' });
    await hubSignIn(rf, 'dana@celadyne.com', '222222');
    T.eq('and when signing in', await hubSaid(rf), { text: 'The Hub can’t check PINs right now. Try again in a minute.', kind: 'inline-warn' });
    await broker.recover();

    /* an empty users bin: No accounts yet, never a form to make yourself admin */
    const keep = (await broker.readDoc('users')).record;
    await broker.writeRaw('users', { schemaVersion: 1, users: [] });
    await broker.restart();
    const re = await open();
    T.eq('an empty users bin: No accounts yet', [await hubView(re), await re.page.locator('#view-noaccounts h1').innerText()], ['view-noaccounts', 'No accounts yet']);
    T.eq('nothing on the page to create an admin', await re.page.locator('#view-noaccounts input').count(), 0);
    await broker.writeRaw('users', keep);
    await broker.restart();
    await re.page.click('#noaccounts-check');
    await re.page.waitForFunction(() => document.getElementById('view-login').classList.contains('active'), null, { timeout: 20000 });
    T.ok(true, 'once there is someone, Check again shows the sign-in');

    /* twenty wrong tries in an hour from one network (here, this machine) start a wait for everyone on it */
    let said = null;
    for (let i = 0; i < 25; i++) {
      await hubSignIn(re, 'nobody' + i + '@celadyne.com', '000000');
      said = await hubSaid(re);
      if (/network/.test(said.text)) break;
    }
    T.ok(/^Too many wrong PINs from this network\. Try again after .+\.$/.test(said.text) && said.kind === 'inline-warn',
      'twenty wrong tries from one network: a wait for everyone on it (' + said.text + ')');
    await broker.restart();

    for (const p of pages) T.eq(p.page.url().split('/').pop() + ': no unexpected errors (page ' + (pages.indexOf(p) + 1) + ')', clean(p, HUB_NO), []);
  } finally {
    for (const p of pages) await p.close().catch(() => {});
    await hubSite.close();
  }
});

/* The Hub scores key results that read the orders as Execution does (December 4). It reads the Orders document with
   its other documents and hands them to the engine as every app does (RD.setPullSource): an objective whose key results
   read only the orders gets a score, and one that mixes them with other key results isn't pulled down by them.
   OBJ-FC-2026Q4-02 (Maya's; its percentage key result is at 45) gains a key result booking $400,000 of orders, and one
   read from every division's objectives (days behind plan on average, which turns on today's date); a new objective has
   only two, value shipped against what the POs ask for (the target left blank) and $500,000 booked. Both are given to
   the CTO, whose Hub lists them under Your objectives. */
const E2E_ALONE = 'OBJ-FC-E2E-ORD', E2E_MIXED = 'OBJ-FC-2026Q4-02';
add('Hub: objectives whose key results read the orders score as in Execution, alone and mixed', async () => {
  if (!HUB_DIR || !fs.existsSync(path.join(HUB_DIR, 'index.html'))) { console.log('   skipped: pass --hub <the folder with the Hub\'s index.html>'); return; }
  const files = { 'index.html': path.join(HUB_DIR, 'index.html') };
  ['logo.png', 'manifest.json'].forEach((f) => { if (fs.existsSync(path.join(HUB_DIR, f))) files[f] = path.join(HUB_DIR, f); });
  const hubSite = await live.serve({ files: files });
  const pages = [];
  const RD = require(path.join(REPO, 'rdcore.js'));
  /* the orders missing on purpose, as a broker without ORDERS_BIN answers them, and unreachable */
  const NO_ORDERS = new RegExp(HUB_NO.source + '|status of (404 \\(Not Found\\)|500 \\(Internal Server Error\\)) \\(http://127\\.0\\.0\\.1:\\d+/state/orders');
  try {
    await setPeople({ [CTO.email]: { pin: '135792' } });
    const quarter = (await broker.get('portfolio')).doc.objectives.find((o) => o.id === E2E_MIXED).quarter;
    await broker.writeRaw(HUB_SETTINGS_BIN, { version: 2, trackers: [], activeQuarter: quarter }, { create: true });
    const scope = { div: 'rd', quarter: '', proj: '', owner: '', narrow: '', orders: 'all', product: '' };
    const kpi = (id, kr, obj, name, each, measure, target, extra) => Object.assign({ id: id, objectiveId: obj, hostType: 'keyResult', hostId: kr,
      groupId: null, isDefiner: true, name: name, targetType: 'statistical', statistic: 'sum', direction: 'up', target: target, unit: '$',
      pull: { v: 1, each: each, measure: measure, states: [], window: 'd30', follow: true, exclude: [], scope: Object.assign({}, scope) } }, extra || {});
    const KRS = [
      { id: 'KR-FC-E2E-ORD-1', objectiveId: E2E_ALONE, statement: 'Ship what the POs ask for', trackingType: 'kpi' },
      { id: 'KR-FC-E2E-ORD-2', objectiveId: E2E_ALONE, statement: 'Book $500,000 of orders', trackingType: 'kpi' },
      { id: 'KR-FC-E2E-ORD-3', objectiveId: E2E_MIXED, statement: 'Book $400,000 of orders', trackingType: 'kpi' },
      { id: 'KR-FC-E2E-ORD-4', objectiveId: E2E_MIXED, statement: 'Objectives within 10 days of plan, on average', trackingType: 'kpi' }];
    const late = kpi('KPI-FC-E2E-ORD-4', 'KR-FC-E2E-ORD-4', E2E_MIXED, 'Days behind plan, on average', 'objective', 'slip', 10, { statistic: 'average', direction: 'down', unit: 'days' });
    late.pull.scope = { div: 'all', quarter: '', proj: '', owner: '', narrow: '' };
    const KPIS = [
      kpi('KPI-FC-E2E-ORD-1', 'KR-FC-E2E-ORD-1', E2E_ALONE, 'Value shipped', 'shipment', 'valueShipped', null),
      kpi('KPI-FC-E2E-ORD-2', 'KR-FC-E2E-ORD-2', E2E_ALONE, 'Order value received', 'order', 'booked', 500000),
      kpi('KPI-FC-E2E-ORD-3', 'KR-FC-E2E-ORD-3', E2E_MIXED, 'Order value received', 'order', 'booked', 400000), late];
    await broker.saveAs('portfolio', (P) => {
      P.objectives.push({ id: E2E_ALONE, statement: 'Deliver what the POs ask for', divisionId: 'DIV-FC', quarter: quarter, owner: [CTO.email] });
      const m = P.objectives.find((o) => o.id === E2E_MIXED);
      m.owner = [].concat(m.owner || []).concat([CTO.email]);
    });
    await broker.saveAs('EXEC-DIV-FC', (D) => { D.keyResults = (D.keyResults || []).concat(KRS); D.kpis = (D.kpis || []).concat(KPIS); });
    const NAME = {};
    ((await broker.get('EXEC-DIV-FC')).doc.keyResults || []).forEach((k) => { NAME[k.id] = k.statement; });
    const ALONE_KRS = ['KR-FC-E2E-ORD-1', 'KR-FC-E2E-ORD-2'];
    const MIXED_KRS = ((await broker.get('EXEC-DIV-FC')).doc.keyResults || []).filter((k) => k.objectiveId === E2E_MIXED).map((k) => k.id);
    T.eq('the mixed objective: its own key result and the two added', MIXED_KRS, ['KR-FC-2026Q4-02-1', 'KR-FC-E2E-ORD-3', 'KR-FC-E2E-ORD-4']);
    const shown = (v) => (v == null || !isFinite(v) ? '—' : String(Math.round(v)));
    /* the engine over the broker's documents, with the orders or without them (what the Hub showed before) */
    const engineSays = async (objId, krIds, withOrders) => {
      const P = (await broker.get('portfolio')).doc, docs = {}, spec = {};
      for (const d of P.divisions || []) {
        const biz = RD.divisionKind(d) === 'biz';
        const g = await broker.get((biz ? 'BIZ-' : 'EXEC-') + d.id).catch(() => null);
        if (g && g.doc) docs[d.id] = g.doc;
        if (!biz) { const sp = await broker.get('SPEC-' + d.id).catch(() => null); if (sp && sp.doc) spec['SPEC-' + d.id] = sp.doc; }
      }
      const n = new Date(), today = Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(2020, 0, 1)) / 86400000);
      const src = { portfolio: P, docs: docs, orders: withOrders ? (await broker.get('orders')).doc : null, today: today };
      RD.setPullSource(() => src);
      try {
        const em = RD.withPortfolio(P, Object.assign({}, docs, spec));
        return { obj: shown(RD.objectiveScore(objId, em)), krs: Object.fromEntries(krIds.map((id) => [id, shown(RD.keyResultScore(id, em))])) };
      } finally { RD.setPullSource(null); }
    };
    /* what Execution shows: the header's score and each key result's */
    const execSays = async (objId, krIds) => {
      const r = await page(FILES.execution + '?objective=' + objId + '&tab=krs', { hubSession: CTO });
      await waitText(r, 'Loaded ');
      await settled(r);
      const out = { obj: (await r.page.locator('.shl-big').first().innerText()).trim(), krs: {} };
      for (const id of krIds) out.krs[id] = (await r.page.locator('[data-k="' + id + '"] .kr-score').first().innerText()).trim();
      T.eq('Execution, ' + objId + ': no errors', clean(r), []);
      await r.close();
      return out;
    };
    /* what the Hub shows: the objective's card (its row opened) under Your objectives, its OKR score and each key result's */
    const hubSays = async (r, objId, krIds) => {
      await r.page.waitForFunction((id) => window.__hubReady && document.querySelector('[data-row="' + id + '"], article.o3-card[data-obj="' + id + '"]'), objId, { timeout: 20000 });
      const card = r.page.locator('#tile-sections article.o3-card[data-obj="' + objId + '"]');
      if (!(await card.count())) { await r.page.locator('#tile-sections [data-row="' + objId + '"] button.o3-expand').click(); await card.waitFor({ timeout: 10000 }); }
      const obj = (await card.locator('.o3-stat[title="Mean of key result scores"] b').innerText()).trim();
      const byName = Object.fromEntries(await card.locator('.o3-kr').evaluateAll((els) => els.map((e) => [e.querySelector('.o3-kr-name').textContent, e.querySelector('.o3-kr-pct').textContent.replace('%', '')])));
      return { obj: obj, krs: Object.fromEntries(krIds.map((id) => [id, byName[NAME[id]] === undefined ? null : byName[NAME[id]]])) };
    };
    const hubIn = async (route) => {
      const r = await hubOpen(hubSite);
      pages.push(r);
      if (route) await route(r);
      await hubSignIn(r, CTO.email, '135792');
      T.eq('signed in to the Hub', await hubView(r), 'view-hub');
      return r;
    };

    const exAlone = await execSays(E2E_ALONE, ALONE_KRS), exMixed = await execSays(E2E_MIXED, MIXED_KRS);
    T.eq('Execution shows the engine\'s scores with the orders (alone)', exAlone, await engineSays(E2E_ALONE, ALONE_KRS, true));
    T.eq('and (mixed)', exMixed, await engineSays(E2E_MIXED, MIXED_KRS, true));
    T.ok(exAlone.obj !== '—' && Object.values(exAlone.krs).every((x) => x !== '—'), 'Execution scores the objective that reads only the orders (' + exAlone.obj + ')');
    const before = await engineSays(E2E_MIXED, MIXED_KRS, false);
    T.ok(before.obj !== exMixed.obj && before.krs['KR-FC-E2E-ORD-3'] === '—', 'without the orders the mixed objective reads lower (' + before.obj + ' against ' + exMixed.obj + ')');

    const r = await hubIn();
    T.eq('the Hub: the objective that reads only the orders, as in Execution', await hubSays(r, E2E_ALONE, ALONE_KRS), exAlone);
    T.eq('the Hub: the objective that mixes them, as in Execution', await hubSays(r, E2E_MIXED, MIXED_KRS), exMixed);
    /* each load of the planning data reads the orders with it (sign-in loads it twice: again once the broker token arrives) */
    const loads = (p) => r.log.broker.filter((x) => x.method === 'GET' && x.path === p && x.status === 200).length;
    const n0 = [loads('/state/orders'), loads('/state/portfolio')];
    T.ok(n0[0] > 0 && n0[0] === n0[1], 'the orders are read with the other documents, each time they are (' + n0.join(' and ') + ')');

    /* an order changes (PO-1043 takes a third unit): the Hub's next refresh reads it, and agrees with Execution again */
    await broker.saveAs('orders', (O) => { O.orders['ord-1043'].lines[0].qty = 3; });
    const exAlone2 = await execSays(E2E_ALONE, ALONE_KRS);
    T.ok(exAlone2.obj !== exAlone.obj, 'the change moves the objective in Execution (' + exAlone.obj + ' to ' + exAlone2.obj + ')');
    await r.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await r.page.waitForFunction(([id, was]) => { const b = document.querySelector('#tile-sections article.o3-card[data-obj="' + id + '"] .o3-stat[title="Mean of key result scores"] b'); return b && b.textContent.trim() !== was; },
      [E2E_ALONE, exAlone.obj], { timeout: 20000 }).catch(() => {});
    T.eq('refreshed, the Hub follows the order', await hubSays(r, E2E_ALONE, ALONE_KRS), exAlone2);
    T.eq('the refresh read them again, with the rest', [loads('/state/orders') - n0[0], loads('/state/portfolio') - n0[1]], [1, 1]);

    /* the orders can't be read: missing, as a broker without ORDERS_BIN answers them, then unreachable. The Hub scores
       without them, as before, and the console says why */
    const answer = (status, body) => (q) => q.fulfill({ status: status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    const ro = await hubIn((x) => x.page.route(/\/state\/orders\?/, answer(404, { detail: 'orders not found' })));
    const withoutAlone = await engineSays(E2E_ALONE, ALONE_KRS, false), withoutMixed = await engineSays(E2E_MIXED, MIXED_KRS, false);
    T.eq('no Orders document: the objective that reads only the orders has no score', await hubSays(ro, E2E_ALONE, ALONE_KRS), withoutAlone);
    T.ok(withoutAlone.obj === '—', 'none, as before');
    T.eq('no Orders document: the mixed objective scores without them', await hubSays(ro, E2E_MIXED, MIXED_KRS), withoutMixed);
    T.ok(ro.log.warnings.some((w) => /^\[rd\] orders not loaded; key results that read the orders score without them: Error: the broker has no Orders document \(is ORDERS_BIN set\?\)/.test(w)),
      'the console says why: is ORDERS_BIN set?');
    T.eq('and the rest of the Hub is there', await ro.page.evaluate(() => !!window.__hubReady && !document.getElementById('o3-notice').textContent.trim()), true);
    await ro.page.unroute(/\/state\/orders\?/);
    await ro.page.route(/\/state\/orders\?/, answer(500, { detail: 'JSONBin did not answer' }));
    const warned = ro.log.warnings.length;
    await ro.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await live.waitFor(async () => ro.log.warnings.length > warned, { timeout: 15000, what: 'a second warning' }).catch(() => {});
    T.ok(/^\[rd\] orders not loaded; key results that read the orders score without them: Error: broker GET orders failed: 500/.test(ro.log.warnings[warned] || ''),
      'the orders unreachable on a refresh: the console says so too');
    T.eq('the Hub still shows its objectives, scored without the orders', [await hubSays(ro, E2E_ALONE, ALONE_KRS), await hubSays(ro, E2E_MIXED, MIXED_KRS)], [withoutAlone, withoutMixed]);

    for (const p of pages) T.eq('Hub page ' + (pages.indexOf(p) + 1) + ': no unexpected errors', clean(p, NO_ORDERS), []);
  } finally {
    for (const p of pages) await p.close().catch(() => {});
    await hubSite.close();
  }
});

/* ---------------------------------------------------------------------------------------------- real data */
/* The Hub's Apps menu (December 7): every app but the Usage page, in the order the apps list one another, each opening
   its page in a new tab with the broker token, as the menu's first four always did */
add('Hub: the Apps menu lists every app but Usage, each with the broker token', async () => {
  if (!HUB_DIR || !fs.existsSync(path.join(HUB_DIR, 'index.html'))) { console.log('   skipped: pass --hub <the folder with the Hub\'s index.html>'); return; }
  const files = { 'index.html': path.join(HUB_DIR, 'index.html') };
  ['logo.png', 'manifest.json'].forEach((f) => { if (fs.existsSync(path.join(HUB_DIR, f))) files[f] = path.join(HUB_DIR, f); });
  const hubSite = await live.serve({ files: files });
  let r = null;
  try {
    await broker.writeRaw(HUB_SETTINGS_BIN, { version: 2, trackers: [], activeQuarter: '' }, { create: true });
    await setPeople({ [IC.email]: { pin: '111111' } });
    r = await hubOpen(hubSite);
    await hubSignIn(r, IC.email, '111111');
    T.eq('signed in', await hubView(r), 'view-hub');
    await live.waitFor(async () => (await r.page.evaluate(() => (STATE.config || {}).brokerToken)) === broker.token, { timeout: 20000, what: 'the broker token, with the settings' });
    await r.page.click('#apps-menu-btn');
    await r.page.locator('#apps-menu-list').waitFor({ state: 'visible', timeout: 5000 });
    const items = await r.page.$$eval('#apps-menu-list [role="menuitem"]', (els) => els.filter((e) => e.offsetParent !== null)
      .map((e) => ({ name: e.querySelector('b').textContent, href: e.getAttribute('href') || '', target: e.getAttribute('target') })));
    const PAGES = ['my_projects.html', 'planning_app.html', 'execution_app.html', 'sales_app.html', 'orders_app.html', 'product_designer.html'];
    T.eq('every app but Usage, in the order the apps list one another', items.map((x) => x.name),
      ['My Projects app', 'Planning app', 'Execution app', 'Sales app', 'Orders app', 'Product design app']);
    T.eq('each opens its page in a new tab, with the broker token', items.map((x) => [x.href, x.target]),
      PAGES.map((f) => ['https://celadynestaller.github.io/rd-gantt-v2/' + f + '?token=' + encodeURIComponent(broker.token), '_blank']));
    T.ok(PAGES.every((f) => fs.existsSync(path.join(REPO, f))), 'each a page this repo builds');
    T.ok(!items.some((x) => /usage/i.test(x.name + ' ' + x.href)), 'no Usage page');
    T.eq('the keyboard starts on the first', await r.page.evaluate(() => document.activeElement && document.activeElement.id), 'app-menu-mine');
    await r.page.keyboard.press('Escape');
    T.eq('Escape closes it', await r.page.evaluate(() => document.getElementById('apps-menu-list').hidden), true);
    T.eq('no errors', clean(r, HUB_NO), []);
  } finally { if (r) await r.close(); await hubSite.close(); }
});

/* ---------------------------------------------------------------------------------------------- help (December 8) */
add('Help: a card on a real hover after its delay; Stop, then Sales after a reload; Settings; ? on the tab; a guide that posts a reading; What’s new kept read; Do it now from search', async () => {
  const URL_EXEC = FILES.execution + '?division=DIV-EL&objective=OBJ-EL-2026Q4-01';
  const r = await page(URL_EXEC);
  const p = r.page;
  try {
    await waitText(r, 'Loaded Electrolyzer.');
    T.ok(await has(r, 'Updated December 27: Fuel cells or electrolyzers, in your unit. 1 change since your last visit.'), 'a first visit: the banner names the newest update (December 27: fuel cells or electrolyzers)');
    T.eq('and a dot on ?', await p.locator('[data-help="help.open"] .help-dot').count(), 1);
    /* a real hover: the card 0.48 s after the pointer lands, within 10 ms */
    await p.getByRole('button', { name: 'Stage-gates', exact: true }).click();
    const add = p.locator('[data-help="gates.addWs"]');
    await add.scrollIntoViewIfNeeded();
    await p.mouse.move(2, 600);
    await p.evaluate(() => {
      window.__hp = {};
      document.querySelector('[data-help="gates.addWs"]').addEventListener('pointerover', () => { if (!window.__hp.over) window.__hp.over = performance.now(); });
      new MutationObserver(() => { if (!window.__hp.card && document.querySelector('.help-card')) window.__hp.card = performance.now(); }).observe(document.body, { childList: true, subtree: true });
    });
    const box = await add.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
    await live.waitFor(async () => p.evaluate(() => !!window.__hp.card), { timeout: 3000, what: 'the card' });
    const late = await p.evaluate(() => window.__hp.card - window.__hp.over);
    T.ok(late >= 480 - 10 && late <= 480 + 10, 'the card 0.48 s after the pointer landed, within 10 ms: ' + Math.round(late) + ' ms');
    console.log('   a real hover: the card on the page ' + late.toFixed(1) + ' ms after the pointer landed');
    T.eq('its words', (await p.locator('.help-card b').first().innerText()).trim(), 'Add workstream');
    /* Stop describing buttons; then Sales, after a reload, shows none */
    await p.locator('[data-help="help.stop"]').click();
    T.eq('kept in this browser', await p.evaluate(() => localStorage.getItem('rd_help_cards')), 'off');
    await p.goto(site.url(FILES.sales));
    await waitText(r, 'Saved');
    const st = p.locator('[data-help="exec.save"]');
    const sb = await st.boundingBox();
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2, { steps: 2 });
    await p.waitForTimeout(1200);
    T.eq('Sales: no card', await p.locator('.help-card').count(), 0);
    /* Settings › Appearance turns them back on */
    await p.locator('[data-help="exec.settings"]:visible').click();   // the one in the bar; a phone's is at its sidebar's foot (December 22)
    const sw = p.locator('[data-help="help.cards"]');
    T.eq('the switch is off', await sw.getAttribute('aria-checked'), 'false');
    await sw.click();
    T.eq('on again, nothing kept', [await sw.getAttribute('aria-checked'), await p.evaluate(() => localStorage.getItem('rd_help_cards'))], ['true', null]);
    await p.keyboard.press('Escape');
    await p.locator('aside[aria-label="Editor"] [data-help="ui.close"]').first().click().catch(() => {});
    await p.mouse.move(2, 600);
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2, { steps: 2 });
    await p.waitForSelector('.help-card', { timeout: 3000 });
    T.eq('a card again', (await p.locator('.help-card b').first().innerText()).trim(), 'Save');
    /* ? opens Help on the tab you're on */
    await p.getByRole('button', { name: 'Key results', exact: true }).click();
    await p.locator('[data-help="help.open"]').click();
    const helpSheet = p.locator('[data-k="help-page"]');
    await helpSheet.waitFor({ timeout: 5000 });
    T.eq('Help opens on Key results', (await helpSheet.locator('h3').first().innerText()).trim(), 'Key results');
    T.ok((await r.text()).includes('Sales, Key results'), 'its crumb names the app and the tab');
    /* What's new: read, then a reload keeps it read */
    await p.locator('[data-help="help.sec.news"]').click();
    await p.locator('[data-help="ui.close"]').first().click();
    await p.reload();
    await waitText(r, 'Saved');
    T.ok(!(await has(r, 'since your last visit')), 'after a reload: no banner');
    T.eq('and no dot', await p.locator('[data-help="help.open"] .help-dot').count(), 0);
    /* a guide: Post a KPI reading, on the broker, each step ticking */
    await p.goto(site.url(URL_EXEC));
    await waitText(r, 'Loaded Electrolyzer.');
    const w0 = r.log.broker.length;
    await p.locator('[data-help="help.open"]').click();
    await p.locator('[data-help="help.sec.guides"]').click();
    await p.locator('[data-k="help-g-post"] [data-help="help.guideStart"]').click();
    const g = p.locator('[data-k="help-guide"]');
    await g.waitFor({ timeout: 5000 });
    const ticked = () => g.locator('li.done').count();
    await p.getByRole('button', { name: 'Key results', exact: true }).click();
    await live.waitFor(async () => (await ticked()) >= 1, { timeout: 3000, what: 'step 1 ticked' });
    await p.locator('[data-help="kr.row"][data-hid="KR-EL-2026Q4-01-3"]').click();
    await live.waitFor(async () => (await ticked()) >= 2, { timeout: 3000, what: 'step 2 ticked' });
    await p.getByRole('button', { name: 'Post a reading for H₂ in O₂' }).first().click();
    await p.getByLabel('New value for H₂ in O₂').fill('0.55');
    await p.getByLabel('New value for H₂ in O₂').press('Enter');
    await live.waitFor(async () => puts(r, w0).some((x) => x.path === '/state/EXEC-DIV-EL' && x.status === 200), { timeout: 10000, what: 'the reading saved on the broker' });
    await live.waitFor(async () => (await g.innerText()).includes('Done. Every step is complete.'), { timeout: 3000, what: 'the guide done' });
    T.ok(true, 'the guide ticked each step as the reading was posted, and is done');
    T.ok(((await broker.get('EXEC-DIV-EL')).doc.kpiUpdates || []).some((u) => Number(u.value) === 0.55), 'the reading is on the broker');
    await g.locator('[data-help="help.guideStop"]').click();
    T.eq('help itself wrote nothing: the one PUT is the reading', puts(r, w0).map((x) => x.path), ['/state/EXEC-DIV-EL']);
    T.ok(!r.log.broker.slice(w0).some((x) => x.method !== 'GET' && /^\/prefs/.test(x.path)), 'no /prefs written (a page re-reads them when its window gets focus)');
    /* Do it now from search: Mark … complete opens its sheet */
    await p.locator('input[type="search"]').first().fill('pass a gate');
    const doIt = p.locator('[data-help="exec.result"]', { hasText: /^Mark SG-/ }).first();
    await doIt.waitFor({ timeout: 5000 });
    await doIt.click();
    await live.waitFor(async () => (await r.text()).includes('Completed date'), { timeout: 5000, what: 'the Mark complete sheet' });
    T.ok(await p.getByRole('button', { name: 'Stage-gates', exact: true }).evaluate((b) => b.getAttribute('aria-current') === 'page'), 'Do it now went to Stage-gates');
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

/* the item cards (December 9; kit/items.js, the canvas "R&D suite: hover cards for items"): rest the pointer on an item
   for real and wait for its card */
async function hoverItem(p, sel) {
  const b = p.locator(sel).first();
  await b.scrollIntoViewIfNeeded();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(400);
  const box = await b.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  const card = p.locator('[data-k="item-card"]');
  await card.waitFor({ timeout: 3000 });
  return card;
}
add('Item summaries: a card on a real hover over an item in each app, saying what a click does; Stop showing summaries, then its own switch in Settings; help writes nothing', async () => {
  const SIX = [
    { app: 'execution', url: FILES.execution + '?division=DIV-EL&objective=OBJ-EL-2026Q4-01', sel: '[data-help="exec.side.objective"][data-item^="obj:"]', first: 'Click to open', kind: 'Objective', settings: 'exec.settings' },
    { app: 'sales', url: FILES.sales, sel: '[data-help="exec.side.objective"][data-item^="obj:"]', first: 'Click to open', kind: 'Objective', settings: 'exec.settings' },
    { app: 'mine', url: FILES.mine + '?quarter=all', opts: { hubSession: LEAD }, sel: '[data-help="mine.rowOpen"][data-item^="obj:"]', first: 'Click to open in Execution, in a new tab', kind: 'Objective', settings: 'mine.settings' },
    { app: 'planning', url: FILES.planning, sel: '[data-item-at="pov.objTile"]', first: 'Click to open details', kind: 'Objective', one: true, settings: 'plan.settings' },
    { app: 'orders', url: FILES.orders, sel: '[data-help="orders.ovOpen"][data-item^="order:"]', first: 'Click to open', kind: 'Order', settings: 'orders.nav.settings' },
    { app: 'spec', url: FILES.spec + '?division=DIV-EL', sel: '[data-help="spec.modelPick"][data-item^="model:"]', first: 'Click to open its specification', kind: 'Model', settings: 'spec.settings' }
  ];
  for (const x of SIX) {
    const r = await page(x.url, x.opts);
    const p = r.page;
    try {
      await p.waitForLoadState('networkidle');
      await p.locator('[data-help="help.open"]').waitFor({ timeout: 20000 });
      await p.locator(x.sel).first().waitFor({ timeout: 20000 });
      await p.waitForTimeout(800);
      const w0 = r.log.broker.length;
      const card = await hoverItem(p, x.sel);
      T.eq(x.app + ': its first line says what a click does, and the kind of item', [(await card.locator('.itc-act > span').first().innerText()).trim(), (await card.locator('.itc-kind').innerText()).trim()], [x.first, x.kind]);
      const box = await card.boundingBox();
      const vp = p.viewportSize();
      T.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1, x.app + ': inside the window (' + (box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)].join(', ')) + ')');
      if (x.one) {
        T.eq(x.app + ': already its summary, so the first line only', [await card.locator('.itc-hd').count(), await card.locator('[data-help="help.itemStop"]').count()], [0, 0]);
      } else {
        T.ok(Math.round(box.width) === 336, x.app + ': 336 px wide, like the help card');
        T.ok((await card.locator('.itc-ttl').innerText()).trim().length > 0, x.app + ': its name');
        /* Stop showing summaries: off in this browser, then on again from Settings › Appearance */
        await card.locator('[data-help="help.itemStop"]').click();
        T.eq(x.app + ': off, kept in this browser apart from the help cards', await p.evaluate(() => [localStorage.getItem('rd_item_cards'), localStorage.getItem('rd_help_cards')]), ['off', null]);
        await p.mouse.move(1, 1);
        await p.waitForTimeout(600);
        const b = p.locator(x.sel).first();
        const bb = await b.boundingBox();
        await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 2 });
        await p.waitForTimeout(1000);
        T.eq(x.app + ': off: no item card, its help card instead', [await p.locator('[data-k="item-card"]').count(), await p.locator('.help-card').count()], [0, 1]);
        await p.mouse.move(1, 1);
        await p.locator('[data-help="' + x.settings + '"]:visible').first().click();
        const sw = p.locator('[data-help="help.items"]');
        await sw.waitFor({ timeout: 5000 });
        T.eq(x.app + ': Settings has its own switch, off', await sw.getAttribute('aria-checked'), 'false');
        await sw.click();
        T.eq(x.app + ': on again, nothing kept', [await sw.getAttribute('aria-checked'), await p.evaluate(() => localStorage.getItem('rd_item_cards'))], ['true', null]);
      }
      await p.waitForTimeout(600);
      T.eq(x.app + ': help wrote nothing: no PUT', puts(r, w0).map((y) => y.path), []);
      T.eq(x.app + ': no errors', clean(r), []);
    } finally { await r.close(); }
  }
});

/* help's patch 2 (December 9): Help in the other four pages, and the practice copies (practice/, beside the pages) */
const PRACTICE_OF = { planning: 'plan', execution: 'exec', sales: 'sales', spec: 'spec', mine: 'mine', orders: 'orders' };
/* rest the pointer on a keyed button for real and wait for the card with its label (the words in its help.js) */
async function hoverCard(p, key, want) {
  const b = p.locator('[data-help="' + key + '"]:visible').first();
  await b.scrollIntoViewIfNeeded();
  await p.mouse.move(1, 1);
  await p.waitForTimeout(400);
  const box = await b.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 2 });
  await live.waitFor(async () => (await p.locator('.help-card b').first().innerText().catch(() => '')).trim() === want, { timeout: 3000, what: 'the card for ' + key });
  return want;
}

add('Help in Planning, Orders, Product spec and the Usage page: a card on a real hover; ? on the page; the switch in Settings; the practice copy linked; a viewer’s guide; help writes nothing', async () => {
  const FOUR = [
    { app: 'planning', url: FILES.planning, page: 'Overview', hover: ['plan.settings', 'Settings'], settings: 'plan.settings' },
    { app: 'orders', url: FILES.orders, page: 'Overview', hover: ['orders.add', 'Add order'], settings: 'orders.nav.settings' },
    { app: 'spec', url: FILES.spec + '?division=DIV-EL', page: 'Products and models', hover: ['spec.settings', 'Settings'], settings: 'spec.settings' },
    { app: 'usage', url: FILES.usage, opts: { storage: { rd_usage_key: USAGE_KEY } }, page: 'Overview', hover: ['usage.nav.people', 'People'], settings: 'usage.nav.settings' }
  ];
  for (const x of FOUR) {
    const r = await page(x.url, x.opts);
    const p = r.page;
    try {
      await p.waitForLoadState('networkidle');
      await p.locator('[data-help="help.open"]').waitFor({ timeout: 20000 });
      await p.waitForTimeout(800);
      const w0 = r.log.broker.length;
      await hoverCard(p, x.hover[0], x.hover[1]);
      T.ok(true, x.app + ': a card on a real hover, with its words (' + x.hover[1] + ')');
      /* ? opens Help on the page you're on */
      await p.mouse.move(1, 1);
      await p.locator('[data-help="help.open"]').click();
      const sheet = p.locator('[data-k="help-page"]');
      await sheet.waitFor({ timeout: 5000 });
      T.eq(x.app + ': ? opens Help on ' + x.page, (await sheet.locator('h3').first().innerText()).trim(), x.page);
      const secs = await p.locator('[data-help^="help.sec."]').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-help')));
      if (x.app === 'usage') {
        T.eq('usage: This page and What’s new only', secs, ['help.sec.page', 'help.sec.news']);
        T.eq('usage: no practice copy', await p.locator('[data-help="help.practiceCopy"], [data-help="help.practiceThis"]').count(), 0);
      } else {
        T.eq(x.app + ': This page, Guides, What’s new and Capabilities', secs, ['help.sec.page', 'help.sec.guides', 'help.sec.news', 'help.sec.caps']);
        await p.locator('[data-help="help.sec.guides"]').click();
        const copy = p.locator('[data-help="help.practiceCopy"]');
        await copy.waitFor({ timeout: 5000 });
        T.eq(x.app + ': Guides links the practice copy', await copy.evaluate((a) => a.href), site.url('practice/' + FILES[x.app]));
        const each = await p.locator('[data-k="help-guides"] [data-help="help.practiceThis"]').evaluateAll((as) => as.map((a) => a.href));
        T.ok(each.length > 0 && each.every((h) => h.indexOf(site.url('practice/' + FILES[x.app]) + '?guide=') === 0), x.app + ': each guide has Practice this (' + each.length + ')');
      }
      /* its Close (a sheet doesn't take focus when it opens, so Escape right away goes to ?, in every sheet: not help's) */
      await p.locator('.help-head [data-help="ui.close"]').click();
      await p.locator('.help-head').waitFor({ state: 'detached', timeout: 5000 });
      /* the switch in Settings */
      await p.locator('[data-help="' + x.settings + '"]:visible').first().click();
      const sw = p.locator('[data-help="help.cards"]');
      await sw.waitFor({ timeout: 5000 });
      T.eq(x.app + ': Settings has the switch, on', await sw.getAttribute('aria-checked'), 'true');
      await sw.click();
      T.eq(x.app + ': off, kept in this browser', [await sw.getAttribute('aria-checked'), await p.evaluate(() => localStorage.getItem('rd_help_cards'))], ['false', 'off']);
      await sw.click();
      T.eq(x.app + ': on again, nothing kept', [await sw.getAttribute('aria-checked'), await p.evaluate(() => localStorage.getItem('rd_help_cards'))], ['true', null]);
      await p.waitForTimeout(600);
      T.eq(x.app + ': help wrote nothing: no PUT', puts(r, w0).map((y) => y.path), []);
      T.ok(!r.log.broker.slice(w0).some((y) => y.method !== 'GET' && /^\/prefs/.test(y.path)), x.app + ': and no /prefs');
      T.eq(x.app + ': no errors', clean(r), []);
    } finally { await r.close(); }
  }
  /* an engineer in Planning: the guides that only look (R-5; what moved since December 23), and one done by real clicks */
  const r = await page(FILES.planning, { hubSession: IC });
  const p = r.page;
  try {
    await p.waitForLoadState('networkidle');
    await p.locator('[data-help="help.open"]').waitFor({ timeout: 20000 });
    const w0 = r.log.broker.length;
    await p.locator('[data-help="help.open"]').click();
    await p.locator('[data-help="help.sec.guides"]').click();
    await p.locator('[data-k="help-guides"]').waitFor({ timeout: 5000 });
    const ids = await p.locator('[data-k="help-guides"] [data-k^="help-g-"]').evaluateAll((ds) => ds.map((d) => d.getAttribute('data-k').slice(7)));
    T.eq('Planning, an engineer: the four guides that only look', ids, ['plan-moved', 'plan-lineage', 'plan-quarter', 'plan-report']);
    await p.locator('[data-k="help-g-plan-quarter"] [data-help="help.guideStart"]').click();
    const g = p.locator('[data-k="help-guide"]');
    await g.waitFor({ timeout: 5000 });
    const ticked = () => g.locator('li.done').count();
    await p.locator('[data-help="plan.tab.gantt"]').click();
    await live.waitFor(async () => (await ticked()) >= 1, { timeout: 3000, what: 'step 1 ticked' });
    await p.locator('[data-help="pgt.timeframe"]').click();
    await live.waitFor(async () => (await ticked()) >= 2, { timeout: 3000, what: 'step 2 ticked' });
    await p.locator('[data-help="pgt.tfQuarter"][data-hid="2027Q1"]').click();
    await live.waitFor(async () => (await g.innerText()).includes('Done. Every step is complete.'), { timeout: 3000, what: 'the guide done' });
    T.ok(true, 'Show one quarter on the Gantt: each step ticked as it was done, then done');
    await g.locator('[data-help="help.guideStop"]').click();
    T.eq('the guide wrote nothing', r.log.broker.slice(w0).filter((y) => y.method !== 'GET').map((y) => y.method + ' ' + y.path).filter((y) => !/^POST \/usage/.test(y)), []);
    T.eq('no errors', clean(r), []);
  } finally { await r.close(); }
});

add('Practice copies: the six apps on the sample data; no request beyond the page (no broker, no /usage); storage prefixed calm-practice:; Practice as; a link back; ?guide=; an exercise and Start over by real clicks', async () => {
  const SIX = [['planning', 'plan-quarter', 'Show one quarter on the Gantt'], ['execution', 'post', 'Post a KPI reading'], ['sales', 'order', 'Add an order'],
    ['spec', 'spec-add', 'Add a specification to a model'], ['mine', 'post', 'Post a KPI reading'], ['orders', 'orders-late', 'Find what’s late or due soon']];
  for (const [app, guide, title] of SIX) {
    const file = FILES[app], here = site.url('practice/' + file);
    const r = await page('practice/' + file, { goto: false });
    const p = r.page;
    const reqs = [];
    p.on('request', (q) => reqs.push(q.url()));
    try {
      await p.goto(here + '?guide=' + guide, { waitUntil: 'load' });
      const banner = p.locator('[data-k="practice-banner"]');
      await banner.waitFor({ timeout: 20000 });
      await p.waitForLoadState('networkidle');
      await p.waitForTimeout(1000);
      T.ok((await banner.innerText()).includes('on the sample data. Nothing here is saved, so try anything.'), app + ': the banner says it’s practice');
      const g = p.locator('[data-k="help-guide"]');
      await g.waitFor({ timeout: 5000 });
      T.ok((await g.innerText()).includes(title), app + ': ?guide=' + guide + ' starts ' + title);
      T.eq(app + ': the CTO’s sign-in practices as Corey', await banner.locator('select').inputValue(), 'corey@celadyne.com');
      T.eq(app + ': the exercise card gives way to the guide (they share the corner)', await p.locator('[data-k="practice-card"]').count(), 0);
      await g.locator('[data-help="help.guideStop"]').click();
      await p.locator('[data-k="practice-card"]').waitFor({ timeout: 3000 });
      T.ok(true, app + ': Stop the guide: the exercise card');
      T.eq(app + ': a link back to the real app', await banner.locator('[data-help="help.openReal"]').evaluate((a) => a.href), site.url(file));
      const keys = await p.evaluate(() => Object.keys(localStorage));
      T.eq(app + ': its storage is calm-practice: (beside the sign-in and token this harness put there)', keys.filter((k) => !/^calm-practice:/.test(k) && k !== 'hub_session_v1' && k !== 'rd_broker_token'), []);
      const beyond = reqs.filter((u) => u.split('?')[0] !== here && !/^(data|blob):/.test(u) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
      T.eq(app + ': no request beyond the page', beyond, []);
      T.eq(app + ': nothing to the broker, no /usage', r.log.broker.concat(r.log.blocked), []);
      const fonts = reqs.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u)).length;
      console.log('   ' + app + ': ' + reqs.length + ' requests: the page' + (fonts ? ' and ' + fonts + ' for its fonts (as the live page)' : ''));
      T.eq(app + ': no errors', clean(r), []);
    } finally { await r.close(); }
  }
  /* Planning: an exercise by real clicks, kept in calm-practice: storage; Start over; then the link back to the real app */
  const file = FILES.planning;
  const r = await page('practice/' + file);
  const p = r.page;
  try {
    const card = p.locator('[data-k="practice-card"]');
    await card.waitFor({ timeout: 20000 });
    await p.waitForLoadState('networkidle');
    T.ok((await card.innerText()).includes('0 of 8 done'), 'Planning practice: eight exercises for the CTO, none done');
    await p.locator('[data-help="plan.tab.gantt"]').click();
    await p.locator('[data-help="pgt.timeframe"]').click();
    await p.locator('[data-help="pgt.tfQuarter"][data-hid="2027Q1"]').click();
    await live.waitFor(async () => (await card.innerText()).includes('1 of 8 done'), { timeout: 3000, what: 'the exercise ticked' });
    T.ok(await card.locator('[data-k="help-x-p-quarter"].done').count() === 1, 'Show only Q1 2027 on the Gantt: ticked by its rule');
    T.eq('kept in the practice store', await p.evaluate(() => localStorage.getItem('calm-practice:rd_help_practice')), JSON.stringify({ plan: ['p-quarter'] }));
    T.eq('and nothing unprefixed', await p.evaluate(() => localStorage.getItem('rd_help_practice')), null);
    await p.locator('[data-k="practice-banner"] [data-help="help.startOver"]').click();
    await live.waitFor(async () => (await card.innerText()).includes('0 of 8 done'), { timeout: 3000, what: 'Start over' });
    T.eq('Start over: every exercise to do again', await p.evaluate(() => localStorage.getItem('calm-practice:rd_help_practice')), null);
    T.eq('nothing to the broker', r.log.broker, []);
    T.eq('no errors', clean(r), []);
    await p.locator('[data-k="practice-banner"] [data-help="help.openReal"]').click();
    await p.waitForURL(site.url(file), { timeout: 10000 });
    await p.waitForLoadState('networkidle');
    T.ok(r.log.broker.some((x) => x.path === '/state/portfolio' && x.status === 200), 'Open the real Planning: the real app, on the broker');
    T.eq('the real app has no practice banner', await p.locator('[data-k="practice-banner"]').count(), 0);
  } finally { await r.close(); }
});

/* ---------------------------------------------------------------------------------------------- speed (December 9) */
/* claude/performance-audit.md: the broker compresses what it sends and lets a browser keep a preflight's answer for 2
   hours; a page asks for the roster and the portfolio at the same time; and the engine memo keeps Planning quick on a
   plan twice today's size (test/live/mkseed.js builds it from the sample). The time limits are wide: today's pages, at
   that size, take a second for the Overview and 180 ms a keystroke, and freeze for a second on each help tip.
   claude/efficiency-audit.md (December 27): the broker answers the roster from what it keeps; a browser that has opened an
   app before asks for its documents beside the plan; the loading card leaves as soon as the page is drawn; and typing in an
   open panel leaves the page behind it as it was. */
function rawGet(method, url, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const q = http.request({ method: method, hostname: u.hostname, port: u.port, path: u.pathname, headers: headers || {} }, (r) => {
      const parts = [];
      r.on('data', (c) => parts.push(c));
      r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }));
    });
    q.on('error', reject);
    q.end();
  });
}
add('Speed: compressed answers, a 2-hour preflight cache, the roster and the portfolio together, and Planning on a plan twice today’s size', async () => {
  /* the broker */
  const auth = { Authorization: 'Bearer ' + broker.token };
  const zipped = await rawGet('GET', broker.url + '/state/portfolio', Object.assign({ 'Accept-Encoding': 'gzip' }, auth));
  const plain = await rawGet('GET', broker.url + '/state/portfolio', Object.assign({ 'Accept-Encoding': 'identity' }, auth));
  const unzipped = zipped.headers['content-encoding'] === 'gzip' ? JSON.parse(zlib.gunzipSync(zipped.body).toString('utf8')) : null;
  T.eq('the portfolio goes compressed to a browser, and reads back the same', [zipped.status, zipped.headers['content-encoding'], JSON.stringify(unzipped) === plain.body.toString('utf8')], [200, 'gzip', true]);
  T.ok(zipped.body.length * 3 < plain.body.length, 'much smaller: ' + zipped.body.length + ' bytes for ' + plain.body.length);
  T.eq('a client that doesn’t ask gets it as before', plain.headers['content-encoding'], undefined);
  const pre = await rawGet('OPTIONS', broker.url + '/state/portfolio', { Origin: 'https://celadynestaller.github.io', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' });
  T.eq('a preflight’s answer may be kept 2 hours', [pre.status, pre.headers['access-control-max-age']], [200, '7200']);

  /* the team list, from what the broker keeps: the users bin takes 0.6 s, and nobody waits for it */
  await broker.api('/roster');
  await broker.fail('users', { mode: 'slow', delay: 0.6 });
  const quick = [];
  for (let i = 0; i < 3; i++) { const t0 = Date.now(), a = await broker.api('/roster'); quick.push(Date.now() - t0); if (a.status !== 200) quick.push(a.status); }
  T.ok(quick.length === 3 && Math.max.apply(null, quick) < 300, 'the roster is answered at once while its bin takes 0.6 s: ' + quick.join(', ') + ' ms');
  await broker.recover();

  /* what a page asks for, and when; and its loading card, as the browser saw it. The broker's answers come 0.4 s late
     here, as they might from far away, so what waits for what shows */
  const asked = (p) => p.evaluate(() => performance.getEntriesByType('resource').filter((x) => /\/(roster|state\/[^/]+|prefs\/[^/]+)$/.test(x.name)).map((x) => ({ p: decodeURIComponent(new URL(x.name).pathname), at: x.startTime, end: x.responseEnd })));
  let r = await page(FILES.planning, { goto: false });
  await r.ctx.route(/\/(roster|state\/[^/]+|prefs\/[^/]+)$/, async (route) => { await live.sleep(400); await route.fallback(); });
  await r.ctx.addInitScript(() => {
    window.__card = [];
    new MutationObserver(() => {
      const c = document.querySelector('#dc-root [data-k="load"]'), now = c ? c.className : '', L = window.__card, m = document.querySelector('#dc-root main');
      if (!L.length ? now : L[L.length - 1].cls !== now) L.push({ cls: now, at: performance.now(), page: !!m && m.innerText.length > 200 });
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  const go = async () => { await r.page.goto(site.url(FILES.planning)); await waitText(r, 'Run full roll-to-roll membrane production'); await r.page.waitForLoadState('networkidle'); await r.page.waitForTimeout(400); return { req: await asked(r.page), card: await r.page.evaluate(() => window.__card) }; };
  const first = await go(), of = (g, re) => g.req.filter((x) => re.test(x.p)), docsOf = (g) => of(g, /\/state\/(?!portfolio$)/), plan1 = of(first, /\/state\/portfolio$/)[0], ro1 = of(first, /\/roster$/)[0];
  T.ok(plan1.at < ro1.end - 300, 'the portfolio is asked for while the roster is on its way (' + Math.round(ro1.end - plan1.at) + ' ms before it comes)');
  T.ok(docsOf(first).length >= 6 && docsOf(first).every((x) => x.at >= plan1.end - 1), 'a first opening learns its documents from the plan, then asks for them: ' + docsOf(first).length);
  const again = await go(), plan2 = of(again, /\/state\/portfolio$/)[0], last = (g) => Math.max.apply(null, docsOf(g).concat(of(g, /\/state\/portfolio$/)).map((x) => x.end));
  T.eq('the next asks for the same ones, each once', docsOf(again).map((x) => x.p).sort(), docsOf(first).map((x) => x.p).sort());
  T.ok(docsOf(again).every((x) => x.at < plan2.end - 300), 'all beside the plan');
  T.ok(last(first) - plan1.at > 700 && last(again) - plan2.at < last(first) - plan1.at - 250, 'so one wait for the broker less: ' + Math.round(last(again) - plan2.at) + ' ms for all, not ' + Math.round(last(first) - plan1.at));
  T.eq('what the browser keeps for that: the documents’ names', await r.page.evaluate(() => JSON.parse(localStorage.getItem('rd_docs_plan')).sort()), docsOf(first).map((x) => x.p.replace('/state/', '')).sort());
  const steps = again.card.map((x) => x.cls), gone = again.card[again.card.length - 1], out = again.card.find((x) => /is-leaving/.test(x.cls));
  T.eq('the loading card: shown, leaving, gone', steps.map((x) => (x === '' ? 'gone' : /is-leaving/.test(x) ? 'leaving' : 'shown')), ['shown', 'leaving', 'gone']);
  T.ok(!!out && out.page, 'it starts to leave with the page already drawn under it');
  T.ok(!!out && gone.at - out.at >= 150 && gone.at - out.at < 600, 'and is gone in ' + (out ? Math.round(gone.at - out.at) : '?') + ' ms (0.2 s, and what the browser takes)');
  T.eq('Planning loaded, no errors', clean(r), []);
  await r.close();

  /* Planning on a plan twice today's size */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calm-e2e-speed-'));
  try {
    const n = require('./mkseed').write(path.join(live.SEEDS, 'sample'), dir, { reps: 14 });
    await broker.reset({ seed: dir });
    r = await live.open(browser, site.url(FILES.planning), { hubSession: CTO, goto: false });
    await r.ctx.addInitScript(() => {
      window.__speed = { ev: [], lt: [] };
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__speed.ev.push({ n: e.name, d: e.duration, at: e.startTime }))).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch (e) { /* no Event Timing */ }
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__speed.lt.push({ d: e.duration, at: e.startTime }))).observe({ type: 'longtask', buffered: true }); } catch (e) { /* no long tasks */ }
    });
    await r.page.goto(site.url(FILES.planning), { waitUntil: 'load', timeout: 60000 });
    await r.page.waitForLoadState('networkidle');
    await waitText(r, 'Run full roll-to-roll membrane production', 30000);
    T.ok(n.objectives >= 140 && n.kpis >= 2000, 'the plan: ' + n.objectives + ' objectives, ' + n.kpis + ' KPIs, ' + n.kpiUpdates + ' readings');
    const p = r.page;
    const view = (label) => p.locator('nav[aria-label="Views"] button', { hasText: new RegExp('^' + label + '$') });
    const since = async () => p.evaluate(() => performance.now());
    const worst = async (from, kinds) => p.evaluate((a) => window.__speed.ev.filter((e) => e.at >= a.from && a.kinds.indexOf(e.n) >= 0).reduce((m, e) => Math.max(m, e.d), 0), { from: from, kinds: kinds });
    const settle = () => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 150)))));
    const tabs = [];
    for (let i = 0; i < 3; i++) {
      await view('Structure').click(); await settle();
      const t0 = await since();
      await view('Overview').click(); await settle();
      tabs.push(await worst(t0, ['click', 'pointerup', 'pointerdown']));
    }
    const tab = Math.min.apply(null, tabs);
    T.ok(tabs.every((x) => x > 0), 'the browser timed each switch (Event Timing)');
    T.ok(tab <= 300, 'the Overview tab, click to screen: ' + Math.round(tab) + ' ms (300 at most; 1,000 before the memo)');
    await view('Structure').click(); await settle();
    await p.getByRole('button', { name: /^More actions for / }).first().click();
    await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
    /* the editor's first field: its text inputs carry no type (perf.js finds it the same way) */
    const field = p.locator('aside[aria-label="Editor"] textarea, aside[aria-label="Editor"] input[type="text"], aside[aria-label="Editor"] input:not([type])').first();
    await field.click();
    const t1 = await since();
    await p.keyboard.type('abcdef', { delay: 60 });
    await settle();
    T.ok((await field.inputValue()).endsWith('abcdef'), 'the six keystrokes went into the editor');
    const key = await worst(t1, ['keydown', 'keypress', 'keyup', 'input']);
    T.ok(key <= 80, 'a keystroke in the editor: ' + Math.round(key) + ' ms at worst (80 at most; 180 before)');
    /* typing leaves the page behind the editor alone: not one element of it is touched. Closing the editor draws it again */
    await p.evaluate(() => { window.__page = 0; window.__was = document.querySelector('#dc-root main'); new MutationObserver((l) => { window.__page += l.length; }).observe(window.__was, { childList: true, subtree: true, attributes: true, characterData: true }); });
    await p.keyboard.type('ghij', { delay: 40 }); await settle();
    T.eq('typing changes nothing in the page behind it', [await p.evaluate(() => window.__page), await p.evaluate(() => window.__was === document.querySelector('#dc-root main')), (await field.inputValue()).endsWith('abcdefghij')], [0, true, true]);
    await p.keyboard.press('Escape');
    const discard = p.getByRole('button', { name: 'Discard changes' });
    if (await discard.count()) await discard.click();
    await p.keyboard.press('Escape');
    T.eq('the editor closed, nothing kept', await p.locator('aside[aria-label="Editor"]').count(), 0);
    await view('Overview').click(); await settle();
    const b = await view('Gantt').boundingBox();
    await p.mouse.move(5, 5); await settle();
    const t2 = await since();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.waitForTimeout(800);
    T.eq('the help tip showed', await p.locator('.help-card').count(), 1);
    await p.mouse.move(b.x + b.width + 500, b.y + 300);
    await p.waitForTimeout(500);
    T.eq('and hid', await p.locator('.help-card').count(), 0);
    const tip = await p.evaluate((from) => window.__speed.lt.filter((e) => e.at >= from).reduce((m, e) => Math.max(m, e.d), 0), t2);
    T.ok(tip <= 150, 'a help tip shown and hidden: the page’s longest task ' + Math.round(tip) + ' ms (150 at most; a second before)');
    T.eq('no errors', clean(r), []);
    console.log('   Planning at twice today’s size: Overview ' + Math.round(tab) + ' ms, a keystroke ' + Math.round(key) + ' ms, a help tip ' + Math.round(tip) + ' ms');
    await r.close();
  } finally {
    await broker.reset({ seed: 'sample' });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------------------------------------------------------------------------------------- storage (December 27) */
/* claude/efficiency-audit.md E-1: JSONBin takes 1,000,000 bytes for a record (fakebin.py refuses more, as it does). A document
   that would need 700,000 is stored compressed; what storage turns away is said on the page for what it is, and kept there;
   and Planning's Settings shows how much room each document has left */
add('Storage: a document past the limit is stored compressed and works as before; a save storage doesn’t take is said, kept and sent again; Settings shows the room', async () => {
  const ID = 'EXEC-DIV-EL', OBJ = 'OBJ-EL-2026Q4-02', LIMIT = 1000000;   // the objective with a board
  const raw = async () => broker.readDoc(ID), bytes = (x) => Buffer.byteLength(JSON.stringify(x));
  /* text that compresses to about its own size, once it is in base64 again */
  const noise = (n, from) => { const out = [], c = require('crypto'); let h = c.createHash('sha256').update('noise ' + (from || 0)).digest(); for (let i = 0; i < n; i++) { h = c.createHash('sha256').update(h).digest(); out.push(h.toString('base64')); } return out; };
  const words = (n) => Array.from({ length: n }, (x, i) => 'Seal creep at ' + (40 + (i % 60)) + ' °C, reading ' + i + ': ' + ((i * 7919) % 997) / 1000 + ' Ω·cm², held ' + (i % 24) + ' h at 2 A/cm²');
  /* small: as before */
  let b = (await broker.saveAs(ID, (d) => { d.zzNotes = words(20); })).body;
  let rec = (await raw()).record;
  T.eq('a small one is stored as it always was', [!!rec.doc, rec.packed, rec.version], [true, undefined, b.version]);
  /* more than twice what the bin takes */
  b = (await broker.saveAs(ID, (d) => { d.zzNotes = words(30000); })).body;
  const big = await broker.get(ID); rec = (await raw()).record;
  T.ok(bytes(big.doc) > 2 * LIMIT, 'a document of ' + Math.round(bytes(big.doc) / 1000) + ' KB');
  T.eq('is stored compressed, with its version beside it', [rec.doc, rec.version, rec.packed && rec.packed.encoding, bytes(rec) < LIMIT], [undefined, big.version, 'gzip+base64', true]);
  await broker.restart();
  T.eq('and read back the same by a broker that starts afresh', JSON.stringify((await broker.get(ID)).doc) === JSON.stringify(big.doc), true);
  const room = (await broker.api('/storage')).body, mine = room.docs.find((x) => x.name === ID);
  T.eq('/storage: what it takes, and what it would', [room.limit, room.near, mine.bytes === bytes(rec), mine.plain > 2 * LIMIT, mine.refused], [LIMIT, 700000, true, true, null]);

  /* the page reads and changes it as any other */
  const r = await page(FILES.execution + '?objective=' + OBJ, { hubSession: LEAD }), p = r.page;
  try {
    await waitText(r, 'Loaded Electrolyzer.');
    /* a tile on the board: one small change to this document */
    const add1 = async (title) => {
      await p.locator('nav.tabs[aria-label="Objective sections"] button', { hasText: /^Kanban$/ }).click();
      await p.locator('button[data-help="kb.addTile"]').first().click();
      const ed = p.locator('aside[aria-label="Editor"]'); await ed.locator('input').first().fill(title);
      await ed.locator('.sh-foot').getByRole('button', { name: 'Add tile', exact: true }).click();
    };
    const has1 = async (title) => JSON.stringify((await broker.get(ID)).doc.boards || []).indexOf(title) > 0;
    await add1('Check the crimp again');
    await live.waitFor(() => has1('Check the crimp again'), { timeout: 10000, what: 'the tile on the broker' });
    const now = await broker.get(ID);
    T.eq('a change saves, with everything else in it', [now.version, now.doc.zzNotes.length, now.doc.zzNotes[29999] === big.doc.zzNotes[29999], !!(await raw()).record.packed], [big.version + 1, 30000, true, true]);

    /* as full as storage takes it, even compressed: the next tile is one too many */
    let n = 20300, at = 0;
    for (let i = 0; i < 12 && !(at > LIMIT - 150 && at <= LIMIT); i++) { n += at ? Math.floor((LIMIT - 40 - at) / 48) || -1 : 0; await broker.saveAs(ID, (d) => { d.zzNotes = noise(n); }); at = bytes((await raw()).record); }
    T.ok(at > LIMIT - 150 && at <= LIMIT, 'full: ' + at + ' bytes of ' + LIMIT);
    await lookAgain(r); await p.waitForTimeout(300);
    const v = (await broker.get(ID)).version;
    await add1('Order spare gaskets ' + noise(6, 9).join(' '));
    const save = p.locator('.saveind'), note = p.locator('section.nt[aria-label="Your last change isn’t saved yet"]');
    await note.waitFor({ timeout: 10000 });
    T.eq('said beside Save, at once', flat(await save.innerText()), 'Not saved: storage refused it');
    T.ok(/Electrolyzer It’s too large for the broker’s storage: 1,\d\d\d KB, and storage takes 1,000\. Deleting what it no longer needs makes room\. Try now/.test(flat(await note.innerText())), 'and why: ' + flat(await note.innerText()).slice(0, 200));
    T.eq('it isn’t called offline', await p.locator('[data-k="offline"]').count(), 0);
    T.eq('nothing reached the broker', [(await broker.get(ID)).version, await has1('Order spare gaskets')], [v, false]);
    T.ok(await has(r, 'Order spare gaskets'), 'the change is still on the page');
    const st = (await broker.api('/storage')).body.docs.find((x) => x.name === ID), health = (await broker.api('/health', { token: null })).body.storage;
    T.eq('/storage and /health say which', [st.refused.cause, st.refused.bytes > LIMIT, health.refused, health.near], ['JSONBin HTTP 413', true, [ID], [ID]]);
    /* somebody makes room; Try now sends the change again, on top of that */
    await broker.saveAs(ID, (d) => { d.zzNotes = words(20); });
    await note.getByRole('button', { name: 'Try now' }).click();
    await live.waitFor(() => has1('Order spare gaskets'), { timeout: 10000, what: 'the change once storage takes it' });
    await note.waitFor({ state: 'detached', timeout: 5000 });
    T.ok(/^Saved/.test(flat(await save.innerText())), 'saved, and the message is gone');
    rec = (await raw()).record;
    T.eq('small again, and stored as it always was', [!!rec.doc, rec.packed, rec.doc.zzNotes.length, (await broker.api('/health', { token: null })).body.storage.refused], [true, undefined, 20, []]);

    /* storage that doesn’t answer: the page tries again by itself, and says so from the second time on */
    await broker.fail(ID, { mode: 500, ops: 'write' });
    await add1('Torque audit');
    await p.waitForFunction(() => /Not saved yet: storage didn’t answer/.test((document.querySelector('.saveind') || {}).innerText || ''), null, { timeout: 10000 });
    T.eq('once: only beside Save', await note.count(), 0);
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await note.waitFor({ timeout: 40000 });
    T.ok(/The broker is up, but its storage \(JSONBin\) isn’t answering\./.test(flat(await note.innerText())), 'then a message');
    await broker.recover();
    await live.waitFor(() => has1('Torque audit'), { timeout: 40000, what: 'the change, sent again by itself' });
    await note.waitFor({ state: 'detached', timeout: 5000 });
    T.ok(true, 'and it goes once the change is in');
    T.eq('no errors besides the ones storage gave', clean(r, /status of (412|502|500|413)/), []);
  } finally { await r.close(); }

  /* Planning's Settings, for the CTO */
  await broker.saveAs(ID, (d) => { d.zzNotes = words(20); });
  const q = await page(FILES.planning, { hubSession: CTO });
  try {
    await waitText(q, 'Run full roll-to-roll membrane production');
    const box = q.page.locator('[data-k="bak-room"]'), openSettings = async () => { await q.page.getByRole('button', { name: 'Settings', exact: true }).first().click(); await box.getByRole('button', { name: / each document$/ }).waitFor({ timeout: 10000 }); };
    await openSettings();
    T.ok(/^Storage Every document has room\. The largest, .+, takes \d+ KB of 1,000 KB\./.test(flat(await box.innerText())), 'every document has room: ' + flat(await box.innerText()).slice(0, 120));
    await box.getByRole('button', { name: 'Show each document' }).click();
    T.ok(/The plan \d+ KB/.test(flat(await box.innerText())), 'and what each takes');
    await q.page.keyboard.press('Escape');
    /* what doesn’t compress: near the limit, even so */
    await broker.saveAs(ID, (d) => { d.zzNotes = noise(16000); });
    await openSettings();
    await box.getByText('even compressed').waitFor({ timeout: 10000 });   // the last answer stands until the new one is in
    T.ok(/^Storage Electrolyzer’s Execution document takes [789]\d\d KB of the 1,000 KB storage has for each document, even compressed\./.test(flat(await box.innerText())), 'a warning from 70%: ' + flat(await box.innerText()).slice(0, 140));
    T.eq('/health names it', (await broker.api('/health', { token: null })).body.storage.near, [ID]);
    T.eq('no errors', clean(q), []);
  } finally { await q.close(); }
});

add('Rehearsal on the real snapshot (mapped/)', async () => {
  const seedDir = path.join(live.SEEDS, 'mapped');
  if (!fs.existsSync(path.join(seedDir, 'manifest.json'))) execFileSync(process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [path.join(__dirname, 'export_mapped.py')], { stdio: 'inherit' });
  await broker.reset({ seed: 'mapped' });
  const before = {};
  for (const id of ['portfolio', 'EXEC-DIV-EL', 'EXEC-DIV-EXP', 'EXEC-DIV-FC']) before[id] = (await broker.get(id)).doc;
  const cto = { email: 'cto.test@celadyne.test', orgRole: 'cto' };
  for (const app of ['planning', 'execution', 'spec']) {
    const r = await page(FILES[app], { hubSession: cto });
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(3500);
    T.ok(r.log.broker.some((x) => x.path === '/state/portfolio' && x.status === 200), app + ': loaded the real portfolio');
    const w = stateWrites(r);
    T.eq(app + ': load writes only what it may', w.filter((x) => !WRITES[app](x.path)).map((x) => x.path), []);
    if (w.length) console.log('   ' + app + ' wrote on load (auto-pass of gates at target): ' + w.map((x) => x.path + ' ' + x.status).join(', '));
    T.eq(app + ': no errors', clean(r), []);
    await r.close();
  }
  for (const id of Object.keys(before)) {
    const now = (await broker.get(id)).doc;
    const count = (d) => JSON.stringify(['objectives', 'keyResults', 'kpis', 'stageGates', 'tasks', 'divisions', 'products'].map((k) => (d[k] || []).length));
    T.eq(id + ': nothing lost (list sizes)', count(now), count(before[id]));
  }
  for (const app of ['planning', 'execution', 'spec']) {
    const r = await page(FILES[app], { hubSession: cto });
    await r.page.waitForLoadState('networkidle');
    const acted = await walk(r.page, Math.round(STEPS / 2), 31 + app.length);
    await settled(r);
    const w = stateWrites(r);
    T.eq(app + ' walk on real data: wrote only what it may', w.filter((x) => !WRITES[app](x.path)).map((x) => x.path), []);
    T.eq(app + ' walk on real data: every write accepted', w.filter((x) => x.status !== 200).map((x) => x.path + ' ' + x.status), []);
    T.eq(app + ' walk on real data: no errors', clean(r), []);
    console.log('   ' + app + ' on real data: ' + acted + ' actions, ' + w.length + ' writes');
    await r.close();
  }
  /* the Overview's review table for every objective of every division on the real data: it renders, says
     nothing broken (no undefined / NaN / [object …]) and raises no error; only counts are printed */
  let seen = 0, rows = 0;
  for (const div of ['DIV-EL', 'DIV-EXP', 'DIV-FC']) {
    const r = await page(FILES.execution + '?division=' + div, { hubSession: cto });
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(1500);
    await r.page.getByLabel('Quarter', { exact: true }).selectOption('');   /* every quarter, not only the current one */
    await r.page.waitForTimeout(150);
    const objs = r.page.locator('nav[aria-label="Objectives"] button.obj');
    const n = await objs.count();
    for (let i = 0; i < n; i++) {
      await objs.nth(i).click();
      await r.page.locator('.tabs .tab', { hasText: 'Overview' }).first().click();
      await r.page.waitForTimeout(150);
      const panel = r.page.locator('[data-k="review"]');
      const ok = (await panel.count()) === 1;
      const txt = ok ? await panel.innerText() : '';
      T.ok(ok && !/\bundefined\b|\bNaN\b|\[object /.test(txt), 'real data, ' + div + ' objective ' + (i + 1) + ': the review table renders cleanly');
      rows += await r.page.locator('[data-k="review"] .review-row.is-item').count();
      seen++;
    }
    T.eq('real data, ' + div + ': no errors on the Overview', clean(r), []);
    await r.close();
  }
  T.ok(seen > 0, 'real data: review tables checked');
  console.log('   execution Overview on real data: ' + seen + ' objectives, ' + rows + ' review rows');
  /* My Projects on the real data: the CTO's Team Projects (every division) fully open, then each roster person's
     own view; it renders cleanly, writes nothing, raises no error. Only counts are printed. */
  {
    const r = await page(FILES.mine + '?view=team&quarter=all', { hubSession: cto });
    await r.page.waitForLoadState('networkidle');
    await r.page.waitForTimeout(2000);
    await r.page.getByRole('button', { name: 'Expand all' }).click();
    await r.page.waitForTimeout(500);
    const txt = await r.text();
    const n = await r.page.locator('.mine-row.k-obj').count();
    T.ok(n > 0, 'real data, My Projects: the CTO sees objectives in Team Projects');
    T.ok(!/\bundefined\b|\bNaN\b|\[object /.test(txt), 'real data, My Projects: the tree renders cleanly');
    T.eq('real data, My Projects: nothing written but automatic gate passes', stateWrites(r).filter((x) => !WRITES.mine(x.path)).length, 0);
    T.eq('real data, My Projects: no errors', clean(r).length, 0);
    console.log('   My Projects on real data, CTO Team Projects: ' + n + ' objectives, ' + (await r.page.locator('.mine-row').count()) + ' rows');
    /* the panel above the tree: past 12 objectives the timeline starts with each project folded to one row */
    const tl = await r.page.evaluate(() => {
      const q = (sel) => document.querySelectorAll(sel).length;
      const b = Array.from(document.querySelectorAll('.mine-mon > span')).filter((x) => x.textContent.trim()).map((x) => x.getBoundingClientRect());
      let overlap = 0;
      for (let i = 1; i < b.length; i++) if (b[i].left < b[i - 1].right + 2) overlap++;
      const panel = document.querySelector('[data-k="roll"]');
      return { rows: q('[data-k="roll-timeline"] .mine-tlrow'), proj: q('[data-k="roll-timeline"] .mine-tlrow.is-proj'), treeProj: q('.mine-row.k-proj'), dots: q('.mine-dot'), months: b.length, overlap: overlap, clean: !!panel && !/\bundefined\b|\bNaN\b|\[object /.test(panel.innerText) };
    });
    T.ok(tl.clean, 'real data, My Projects: the panel renders cleanly');
    T.eq('real data, My Projects: the timeline starts folded, a row per project', [tl.rows, tl.proj], n > 12 ? [tl.treeProj, tl.treeProj] : [tl.rows, tl.treeProj]);
    T.eq('real data, My Projects: month labels never overlap', tl.overlap, 0);
    console.log('   My Projects panel on real data: ' + tl.dots + ' scored objectives, ' + tl.proj + ' projects on the timeline, ' + tl.months + ' month labels');
    /* Group by and Sort by on the real data: division, product, model and owner in layers, by score; the timeline and
       the tree agree, everything renders cleanly (counts only) */
    await r.page.locator('[data-k="group-sort"]').click();
    await r.page.getByLabel('Group by', { exact: true }).selectOption('division');
    for (const d of ['product', 'model', 'owner']) await r.page.getByLabel('Add a grouping level').selectOption(d);
    await r.page.getByLabel('Sort by').selectOption('score');
    await r.page.keyboard.press('Escape');
    await r.page.waitForTimeout(100);
    T.eq('real data, My Projects: Escape closes Group and sort', await r.page.locator('[data-k="group-sort-pop"]').count(), 0);
    await r.page.getByRole('button', { name: 'Expand all' }).click();
    await r.page.waitForTimeout(400);
    const gr = await r.page.evaluate(() => {
      const tree = Array.from(document.querySelectorAll('[data-k="tree"] .mine-row')).filter((x) => /\bk-(set|proj|obj)\b/.test(x.className)).map((x) => x.getAttribute('data-k'));
      const tl = Array.from(document.querySelectorAll('[data-k="roll-timeline"] .mine-tlrow')).map((x) => x.getAttribute('data-k').replace(/^tlp:/, 'p:').replace(/^tlo:/, 'o:'));
      const panel = document.querySelector('[data-k="roll"]'), treeEl = document.querySelector('[data-k="tree"]');
      return { tree: tree, tl: tl, sets: tree.filter((k) => k.indexOf('p:') === 0).length, objs: tree.filter((k) => k.indexOf('o:') === 0).length, clean: !/\bundefined\b|\bNaN\b|\[object /.test(panel.innerText + treeEl.innerText) };
    });
    T.ok(gr.clean, 'real data, My Projects: grouped four levels deep, it renders cleanly');
    T.eq('real data, My Projects: every objective once', gr.objs, n);
    /* past 12 objectives the timeline folds the last level (owner), so it has every group row the tree has */
    T.eq('real data, My Projects: the timeline has the tree’s groups, in its order', gr.tl.filter((k) => k.indexOf('p:') === 0), gr.tree.filter((k) => k.indexOf('p:') === 0));
    T.eq('real data, My Projects: no errors after grouping', clean(r).length, 0);
    console.log('   My Projects grouped on real data (division, product, model, owner): ' + gr.sets + ' group rows, ' + gr.objs + ' objectives');
    await r.close();
    const users = (((await broker.api('/roster')).body || {}).users || []).filter((x) => x && x.email && !x.disabled);
    let people = 0, withRows = 0, objs = 0, bad = 0, errs = 0;
    for (const x of users) {
      const q = await page(FILES.mine + '?quarter=all', { hubSession: { email: x.email, orgRole: x.orgRole || 'ic' } });
      await q.page.waitForLoadState('networkidle');
      await q.page.waitForTimeout(800);
      const k = await q.page.locator('.mine-row.k-obj').count();
      const t = await q.text();
      people++;
      if (k) { withRows++; objs += k; }
      if (/\bundefined\b|\bNaN\b|\[object /.test(t)) bad++;
      errs += clean(q).length;
      await q.close();
    }
    T.ok(people > 0, 'real data, My Projects: the roster has people');
    T.eq('real data, My Projects: every person’s view renders cleanly', bad, 0);
    T.eq('real data, My Projects: no errors for anyone', errs, 0);
    console.log('   My Projects on real data: ' + people + ' people, ' + withRows + ' with objectives of their own (' + objs + ' objective rows)');
  }
});

/* ---------------------------------------------------------------------------------------------- scores over time (December 23) */
/* on a broker of its own, with the sample's nights on its volume: each made from the sample's documents as they stood
   (test/nights.js asOf), written as that night's copy and scored by the broker's own code (nights.py). The pages' clock is the
   sample's day; the broker's is this machine's, and it sends 460 nights back from that, so this holds until January 2028. The
   words and numbers are test/sc_trend.js's: here, that the real broker gives them, what a browser draws from them, and what
   test/sc_trend.js can't have: another computer, a phone, and the folders of ops/backup_docs.py */
async function nightsOn(b, volume, days) {
  const D = { docs: {}, spec: {} }, asOf = require('../nights.js').asOf;
  for (const n of Object.keys((await b.config()).docs)) {
    const x = await b.get(n).catch(() => null);
    if (!x || !x.doc) continue;
    if (n === 'portfolio' || n === 'orders') D[n] = x.doc; else if (/^SPEC-/.test(n)) D.spec[n] = x.doc; else if (/^(EXEC|BIZ)-/.test(n)) D.docs[n] = x.doc;
  }
  const out = JSON.parse(execFileSync(PYTHON, ['-B', path.join(__dirname, 'nights.py'), volume], { input: JSON.stringify({ nights: days.map((d) => ({ day: d, docs: asOf(D, d) })), keep: false }), maxBuffer: 1 << 28 }).toString());
  if (out.kept !== days.length) throw new Error('nights.py kept ' + out.kept + ' of ' + days.length + ' nights ' + JSON.stringify(out.failed) + '; is broker/requirements.txt installed?');
}
add('Scores over time: the lines from the broker’s nights, what moved and why, one choice for every computer, and a folder’s older night', async () => {
  const vol = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-e2e-nights-')), DAY = '2026-10-13T16:00:00Z', EL1 = 'OBJ-EL-2026Q4-01', range = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => a + i);
  const b = await live.startBroker({ seed: 'sample', env: { RAILWAY_VOLUME_MOUNT_PATH: vol, HUB_SESSION_SECRET: HUB_SECRET } });
  const own = await live.serve({ files: Object.fromEntries(Object.values(FILES).concat(['version.json']).map((f) => [f, path.join(PAGES, f)])), broker: b });
  const on = async (file, o, more) => {
    const r = await live.open(browser, own.url(file), Object.assign({ hubSession: Object.assign({ ttlMs: 400 * 86400000 }, o || CTO), token: b.token, goto: false }, more || {}));
    await r.page.clock.install({ time: new Date(DAY) }); await r.page.goto(own.url(file), { waitUntil: 'load' }); await r.page.clock.resume();
    await r.page.waitForLoadState('networkidle');
    return r;
  };
  const say = async (r, k) => (await r.page.locator('[data-k="' + k + '"]').first().innerText()).replace(/\s+/g, ' ').trim();
  const ops = (file, args) => execFileSync(PYTHON, ['-B', path.join(REPO, 'ops', file)].concat(args), { env: Object.assign({}, process.env, { BROKER_URL: b.url, BROKER_TOKEN: b.token, HUB_SESSION_SECRET: HUB_SECRET }), encoding: 'utf8' });
  try {
    T.eq('/health says how it stands', (await b.api('/health')).body.scores, { on: true, nights: 0, last: null, failed: (await b.api('/health')).body.scores.failed });
    let r = await on(FILES.planning);
    T.eq('before the first night: today’s score, and when the line starts', [await say(r, 'tr-company'), await say(r, 'tr-note'), await r.page.locator('[data-k="tr-moved"]').count()], ['Q4 2026 56', 'Recorded each night from tonight.', 0]);
    await r.close();

    /* four nights, and one only a folder knows, sent with the script the README gives */
    await nightsOn(b, vol, range(2473, 2476));
    const dir = path.join(vol, 'made', 'backup-20261002-190000');
    fs.mkdirSync(path.dirname(dir)); ops('backup_docs.py', ['--out', dir]);
    T.ok(/so it would be the night of October 2, 2026 \(\d+ documents\)[\s\S]*nothing was sent/.test(ops('score_backups.py', [dir, '--day', '2026-10-02'])), 'the script says which night a folder stands for, and sends nothing by itself');
    T.ok(/The night of October 2, 2026 is kept, \d+ scores/.test(ops('score_backups.py', [dir, '--day', '2026-10-02', '--yes'])), 'with --yes it is kept');
    T.ok(/was there already, and stays as it is/.test(ops('score_backups.py', [dir, '--day', '2026-10-02', '--yes'])), 'once');
    r = await on(FILES.planning);
    T.eq('the first nights, said in a line', [await say(r, 'tr-note'), await r.page.locator('.tr-hero .tr-one').count()], ['Recorded each night since Oct 9. Oct 2 comes from a backup made by hand.', 1]);
    await r.close();

    /* the sample's whole record, but for that one night, which stays as it was sent */
    await nightsOn(b, vol, range(2378, 2465).concat(range(2467, 2472)));
    const raw = await rawGet('GET', b.url + '/scores', { Authorization: 'Bearer ' + b.token, 'Accept-Encoding': 'gzip' }), rec = JSON.parse(zlib.gunzipSync(raw.body).toString('utf8'));
    T.eq('the record: three months of nights in a few KB', [raw.status, rec.nights, rec.hand, raw.body.length < 6000], [200, [[2378, 2476]], [2466], true]);
    r = await on(FILES.planning);
    T.eq('the company’s score this quarter, and its change', await say(r, 'tr-company'), 'Q4 2026 56 34 since last week');
    const box = await r.page.locator('.tr-hero .tr-plot').boundingBox(), ln = await r.page.locator('.tr-hero path.tr-line').evaluate((e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height, stroke: getComputedStyle(e).stroke }; }), dot = await r.page.locator('.tr-hero .tr-dot').boundingBox();
    T.ok(ln.w > box.width * 0.1 && ln.h > box.height * 0.4 && ln.x >= box.x - 1 && ln.y >= box.y - 1 && ln.stroke !== 'none', 'its line is drawn inside its box: ' + JSON.stringify(ln));
    T.ok(Math.abs(dot.x + dot.width / 2 - (ln.x + ln.w)) < 3 && Math.abs(dot.y + dot.height / 2 - ln.y) < 4, 'and ends on today’s point');
    const hit = r.page.locator('.tr-hero [data-k="n-2472"]'); await hit.hover();
    T.ok(await hit.locator('.tr-tip').isVisible(), 'pointing at a night says what it was'); T.ok(/^Oct 8\s*\d+[\s\S]*Electrolyzer\s*\d+/.test((await hit.locator('.tr-tip').innerText()).trim()), (await hit.locator('.tr-tip').innerText()).replace(/\s+/g, ' '));
    T.eq('what moved', [await r.page.locator('[data-k="tr-moved"] h2').innerText(), await r.page.locator('[data-k="tr-moved"] .tr-row').count()], ['What moved since last week', 6]);
    await r.page.locator('[data-k="mv-' + EL1 + '"] .tr-name button').click(); await r.page.getByRole('button', { name: 'See every change' }).click();
    await r.page.locator('[data-k="tr-days"]').waitFor();
    T.eq('every change to one of them, the two around the folder’s night among them', [await r.page.locator('[data-k="tr-days"] .tr-li').count(), /Cell voltage at 2 A\/cm² read 1\.84 V/.test(await say(r, 'tr-days'))], [13, true]);
    await r.page.locator('.sh-foot').getByRole('button', { name: 'Close', exact: true }).click();
    await r.page.locator('[data-k="since-m"]').click();
    await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PATCH' && /^\/prefs\//.test(x.path) && x.status === 200), { timeout: 10000, what: 'the choice kept on the account' });
    T.eq('nothing else written, no errors', [stateWrites(r), clean(r)], [[], []]);
    await r.close();
    r = await on(FILES.planning); await waitText(r, 'What moved in 4 weeks'); T.ok(true, 'on another computer the choice is there'); await r.close();
    r = await on(FILES.planning, LEAD); T.eq('someone else has their own, and sees the same lines', [await r.page.locator('[data-k="tr-moved"] h2').innerText(), await say(r, 'tr-company')], ['What moved since last week', 'Q4 2026 56 34 since last week']); await r.close();

    /* Execution: a change of today's moves the last point, and the nights stay */
    r = await on(FILES.execution + '?division=DIV-EL&objective=' + EL1, LEAD);
    const mini = r.page.locator('[data-k="tr-open"]');
    T.eq('Execution: beside the score', (await mini.innerText()).replace(/\s+/g, ' ').trim(), '58 since last week');
    const first = await mini.locator('path.tr-line').getAttribute('d');
    await b.saveAs('EXEC-DIV-EL', (d) => { d.keyResults.find((k) => k.id === 'KR-EL-2026Q4-01-2').progress = 24; });
    await r.page.clock.fastForward(31000); await live.waitFor(async () => (await mini.innerText()).replace(/\s+/g, ' ').trim() === '38 since last week', { timeout: 20000, what: 'someone else’s change on the line' });
    const then = await mini.locator('path.tr-line').getAttribute('d');
    T.ok(then !== first && then.split('L').slice(0, -1).join('L') === first.split('L').slice(0, -1).join('L'), 'someone else’s change moves today’s point alone');
    await mini.click(); await r.page.locator('[data-k="tr-days"]').waitFor();
    T.eq('its first line is today', (await r.page.locator('[data-k="tr-days"] .tr-lday').first().innerText()).trim(), 'Today');
    T.eq('Execution: nothing written, no errors', [stateWrites(r), clean(r)], [[], []]); await r.close();

    /* a phone: nothing wider than the screen, and a tap says what a night was */
    r = await on(FILES.planning, CTO, { viewport: { width: 390, height: 844 } });
    T.eq('on a phone nothing runs past the edge', await r.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await r.page.locator('.tr-hero').scrollIntoViewIfNeeded(); await r.page.locator('.tr-hero [data-k="n-2474"]').click(); T.ok(await r.page.locator('.tr-hero [data-k="n-2474"] .tr-tip').isVisible(), 'and a tap on a night says it');
    const tip = await r.page.locator('.tr-hero [data-k="n-2474"] .tr-tip').boundingBox(); T.ok(tip.x >= 0 && tip.x + tip.width <= 390, 'inside the screen: ' + JSON.stringify(tip));
    T.eq('phone: no errors', clean(r), []); await r.close();
    r = await on(FILES.mine, LEAD); T.ok(/^\d+ since last week$/.test(await say(r, 'roll-since')), 'My Projects: the mean’s change: ' + await say(r, 'roll-since')); T.eq('My Projects: no errors, nothing written', [clean(r), stateWrites(r)], [[], []]); await r.close();
  } finally { await own.close(); await b.stop(); fs.rmSync(vol, { recursive: true, force: true }); }
});

/* ---------------------------------------------------------------------------------------------- the update itself */
add('An old tab after the update cannot save (426)', async () => {
  const old = process.env.RD_OLD_EXEC_APP;
  if (!old || !fs.existsSync(old)) { console.log('   skipped: set RD_OLD_EXEC_APP to an execution_app.html from before the patch'); return; }
  const oldSite = await live.serve({ files: { 'old_execution_app.html': old } });
  try {
    const r = await live.open(browser, oldSite.url('old_execution_app.html'), { hubSession: CTO });
    await r.page.waitForFunction(() => { const m = document.getElementById('msg'); return m && /Loaded|failed/i.test(m.textContent || ''); }, null, { timeout: 30000 });
    T.ok(/Loaded/.test(await r.page.evaluate(() => document.getElementById('msg').textContent)), 'the old page still reads (it sends the token)');
    const v0 = (await broker.readDoc('EXEC-DIV-FC')).version;
    /* a change in the old page (its own document and save path): exec is the old app's open document */
    await r.page.evaluate(() => { exec.e2eMarker = Date.now(); return flushPersist(); });
    await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PUT'), { timeout: 10000, what: 'the old page\'s save' });
    await r.page.waitForTimeout(500);
    T.ok(puts(r).every((x) => x.status === 426), 'its save is refused with 426');
    T.eq('nothing stored', (await broker.readDoc('EXEC-DIV-FC')).version, v0);
    T.ok(/Save failed \(426\)/.test(await r.page.evaluate(() => document.getElementById('msg').textContent)), 'it says "Save failed (426)."');
    await r.close();
  } finally { await oldSite.close(); }
});

add('Pages first: the new pages work with the broker from before the patch', async () => {
  const dir = process.env.OLD_BROKER_DIR;
  if (!dir || !fs.existsSync(path.join(dir, 'broker.py'))) { console.log('   skipped: set OLD_BROKER_DIR to a broker/ folder from before the patch'); return; }
  const oldBroker = await live.startBroker({ seed: 'sample', brokerDir: dir });
  const oldSite = await live.serve({ files: Object.fromEntries(Object.values(FILES).map((f) => [f, path.join(PAGES, f)])), broker: oldBroker });
  const scoresAt = (await oldBroker.api('/scores')).status;   // 200 from December 23 on, with no nights kept here; 404 before
  const knowsWho = (await oldBroker.api('/who')).status === 200;   // a broker of December 22 or later says who is signed in; one from before it can't
  try {
    for (const app of ['planning', 'execution', 'sales', 'spec']) {
      const r = await live.open(browser, oldSite.url(FILES[app]), { hubSession: CTO, token: oldBroker.token });
      await r.page.waitForLoadState('networkidle');
      await r.page.waitForTimeout(1500);
      T.ok(r.log.broker.some((x) => x.path === '/state/portfolio' && x.status === 200), app + ': loads from the old broker');
      /* the broker from before November 9 has no Orders document: its 404 is expected and the page carries on without it
         (Product spec doesn't load it) */
      T.ok(r.log.broker.some((x) => x.path === '/who' && x.status === (knowsWho ? 200 : 404)) || (!knowsWho && r.log.failed.some((x) => /\/who /.test(x))), app + ': asks who is signed in, which it ' + (knowsWho ? 'says' : 'can’t say'));
      if (app !== 'spec') T.eq(app + ': asks for the nights’ scores, which it keeps none of, and draws no lines (December 23)', [r.log.broker.filter((x) => x.path === '/scores').map((x) => x.status), await r.page.locator('[class^="tr-"]:not(.tr-sc), [class*=" tr-"]:not(.tr-sc)').count()], [[scoresAt], 0]);
      T.eq(app + ': no errors', clean(r, /status of 404 \(Not Found\) \(http:\/\/[^)]*\/(state\/orders|who|scores)\)$|\/who' from origin .* has been blocked by CORS policy|net::ERR_FAILED \(http:\/\/[^)]*\/who\)|status of (404|503) \([^)]*\) \(http:\/\/[^)]*\/backups\)$/), []);
      await r.close();
    }
    /* a broker that can't sign anyone in from here: nothing about signing in or the history, and an embedded Planning
       links to the full page as before (December 22) */
    const f = path.join(require('os').tmpdir(), 'calm-e2e-old-wiki.html');
    fs.writeFileSync(f, '<!doctype html><title>Wiki</title><iframe id="f" style="width:1300px;height:800px" src="' + oldSite.url(FILES.planning + '?tab=gantt') + '"></iframe>');
    const host = await live.serve({ files: { 'wiki.html': f }, broker: oldBroker }), w = await live.open(browser, host.url('wiki.html'), { hubSession: null, token: oldBroker.token });
    const a = w.page.frameLocator('#f').getByRole('link', { name: 'Open the full page to edit' });
    await a.waitFor({ timeout: 20000 });
    T.eq('Planning inside Confluence: a link to the full page, in a new tab', [await a.getAttribute('target'), /planning_app\.html\?tab=gantt$/.test(await a.getAttribute('href')), await w.page.frameLocator('#f').locator('[data-k="signed-out"]').count()], ['_blank', true, 0]);
    await w.close(); await host.close();
    const r = await live.open(browser, oldSite.url(FILES.execution + '?objective=OBJ-EL-2026Q4-01'), { hubSession: CTO, token: oldBroker.token });
    await waitText(r, 'Loaded Electrolyzer.');
    T.eq('no history line, no sign-in banner', [await r.page.locator('[data-k="act-last"]').count(), await r.page.locator('[data-k="signed-out"]').count()], [0, 0]);
    await r.page.getByRole('button', { name: 'End objective' }).first().click();
    await r.page.locator('aside[aria-label="Editor"] .sh-foot').getByRole('button', { name: 'End objective' }).click();
    await live.waitFor(async () => r.log.broker.some((x) => x.method === 'PUT' && x.status === 200), { timeout: 10000, what: 'a save accepted by the old broker' });
    T.ok(((await oldBroker.get('EXEC-DIV-EL')).doc.objectiveState || []).some((s) => s.objectiveId === 'OBJ-EL-2026Q4-01'), 'a save from the new page lands on the old broker');
    await r.close();
    /* objectives that follow the Analysis Portal (December 24): a broker that can't put samples in by itself leaves it to the pages;
       one that doesn't know the packed list hands it over packed, and the page says so instead of finding no samples */
    if ((await oldBroker.api('/portal/samples', { method: 'POST', body: {}, token: 'x' })).status === 404) {
      const ix = CELLS.index(), url = oldSite.url(FILES.execution + '?objective=' + CELLS.OBJ);
      await oldBroker.saveAs(CELLS.FC, (d) => { CELLS.plan(d, { follow: false }); }, { as: CTO, extra: { app: 'exec', sign: 1 } });
      await oldBroker.writeRaw('analysis', ix);
      await oldBroker.restart();
      const f = await live.open(browser, url + '&tab=krs', { hubSession: CTO, token: oldBroker.token }), ed = f.page.locator('aside[aria-label="Editor"]');
      await f.page.getByRole('button', { name: 'Follow the portal', exact: true }).click();
      await ed.getByText('15 of 15 samples count').waitFor({ timeout: 15000 });
      await ed.getByRole('button', { name: 'Follow the portal', exact: true }).click();
      const J1 = async () => (await oldBroker.get(CELLS.FC)).doc.kpiUpdates.filter((u) => u.kpiId === 'KPI-FC-2026Q4-03-1-1').map((u) => u.value);
      await live.waitFor(async () => (await J1()).length === 1, { timeout: 10000, what: 'the page’s own reading of the samples on the old broker' });
      T.eq('an objective follows the portal on the old broker, by the page alone', await J1(), [0.408]);
      T.eq('...no errors', clean(f, /status of 404 \(Not Found\) \(http:\/\/[^)]*\/(state\/orders|who|scores)\)$|\/who' from origin .* has been blocked by CORS policy|net::ERR_FAILED \(http:\/\/[^)]*\/who\)|status of (404|503)/), []);
      await f.close();
      await oldBroker.writeRaw('analysis', { schema: 2, runs: [{ job_id: '', bin_id: '', script: '', Data: [], timestamp: '', sample_name: '[18 samples, do not remove]', packed: { encoding: 'gzip+base64', data: zlib.gzipSync(JSON.stringify(ix.runs)).toString('base64') } }] });
      await oldBroker.restart();
      const g = await live.open(browser, url + '&tab=samples', { hubSession: CTO, token: oldBroker.token });
      await waitText(g, 'The portal’s list of samples can’t be read here');
      T.eq('a packed list on the old broker: it says so, and the samples it reads stay', [/broker/.test(await g.page.locator('[data-k="pt-panel"]').innerText()), await J1()], [true, [0.408]]);
      await g.close();
    } else {
      /* a broker that puts them in by itself, from before a KPI's unit could change (December 27): what a page converts, it reads the same, and
         writes nothing. An objective on fuel cells and electrolyzers needs the broker first (calm/LIVE.md) */
      const J1 = 'KPI-FC-2026Q4-03-1-1', G1 = 'KPI-FC-2026Q4-03-1-G1', ix = CELLS.index(), got = async () => { const d = (await oldBroker.get(CELLS.FC)).doc; return [J1, G1].map((id) => { const k = d.kpis.find((x) => x.id === id); return [k.unit, k.target, d.kpiUpdates.filter((u) => u.kpiId === id).map((u) => u.value)]; }); };
      await oldBroker.writeRaw('analysis', ix);
      await oldBroker.restart();
      await oldBroker.saveAs(CELLS.FC, (d) => { CELLS.plan(d); }, { as: CTO, extra: { app: 'exec', sign: 1 } });
      await live.waitFor(async () => (await got())[0][2].length, { timeout: 20000, what: 'the old broker’s own pass' });
      const f = await live.open(browser, oldSite.url(FILES.execution + '?objective=' + CELLS.OBJ + '&tab=samples'), { hubSession: CTO, token: oldBroker.token }), ed = f.page.locator('aside[aria-label="Editor"]');
      await f.page.getByRole('button', { name: 'Change what counts', exact: true }).click();
      await ed.locator('tr[data-k="pr-' + J1 + '"]').getByLabel('Unit for Current density at 0.6 V, 20% RH', { exact: true }).selectOption('mA/cm²');
      await ed.getByRole('button', { name: 'Save', exact: true }).click();
      await live.waitFor(async () => (await got())[0][0] === 'mA/cm²', { timeout: 10000, what: 'the unit on the old broker' });
      const v = (await oldBroker.get(CELLS.FC)).version;
      T.eq('a unit changed on the new page, on the old broker', await got(), [['mA/cm²', 420, [391]], ['mA/cm²', 380, [391]]]);
      await f.page.waitForTimeout(4000);
      T.eq('...whose own pass reads it the same, and writes nothing', [(await oldBroker.get(CELLS.FC)).version, await got()], [v, [['mA/cm²', 420, [391]], ['mA/cm²', 380, [391]]]]);
      T.eq('...no errors', clean(f, /status of 404 \(Not Found\) \(http:\/\/[^)]*\/(state\/orders|who|scores)\)$|\/who' from origin .* has been blocked by CORS policy|net::ERR_FAILED \(http:\/\/[^)]*\/who\)|status of (404|503)/), []);
      await f.close();
    }
  } finally { await oldSite.close(); await oldBroker.stop(); }
});

(async () => {
  for (const f of Object.values(FILES).concat(Object.keys(PRACTICE_OF).map((a) => 'practice/' + FILES[a]))) {
    if (!fs.existsSync(path.join(PAGES, f))) { console.log('FAIL missing ' + path.join(PAGES, f) + ' (run python build.py first)'); process.exit(1); }
  }
  broker = await live.startBroker({ seed: 'sample', env: { USAGE_DB: path.join(USAGE_DIR, 'usage.db'), USAGE_KEY: USAGE_KEY, USAGE_POST_TOKEN: USAGE_POST,
    SIGNIN_TOKEN: SIGNIN_TOKEN, HUB_SESSION_SECRET: HUB_SECRET, HUB_CONFIG_BIN: HUB_SETTINGS_BIN, RAILWAY_VOLUME_MOUNT_PATH: USAGE_DIR } });
  await firstNights();
  /* who may change what (December 22): the rules are on from the start, so every section also shows that nothing a page
     lets someone do is turned down by the broker (--trial: as they are the day the broker is deployed) */
  if (rulesWere()) await rulesOn(true);
  site = await live.serve({ files: Object.fromEntries(Object.values(FILES).concat(['version.json']).map((f) => [f, path.join(PAGES, f)])
    .concat(Object.keys(PRACTICE_OF).map((a) => ['practice/' + FILES[a], path.join(PAGES, 'practice', FILES[a])]))) });
  browser = await live.chromium.launch();
  const t0 = Date.now();
  try {
    for (const [title, fn] of SECTIONS) await section(title, fn);
  } finally {
    await browser.close();
    await site.close();
    await broker.stop();
    fs.rmSync(USAGE_DIR, { recursive: true, force: true });
  }
  console.log('\n(' + Math.round((Date.now() - t0) / 1000) + ' s)');
  T.done();
})().catch((e) => { console.log('FAIL (crash) ' + (e && e.stack ? e.stack : e)); process.exitCode = 1; });

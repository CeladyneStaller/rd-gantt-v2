#!/usr/bin/env node
/* ============================================================================
   perf.js: how long the live pages take to answer, at a chosen size of data (December 9, claude/performance-audit.md).
   The real built pages against the real broker on this machine (fakebin for JSONBin), in headless Chromium; nothing
   leaves the machine (lib.js blocks every non-loopback request). Prints a table; checks nothing (the e2e's Speed
   section holds the limits).

     node test/live/perf.js [--pages DIR] [--scale 7] [--seed DIR] [--apps planning,execution,sales,mine,spec,orders]
                            [--reps 3] [--cpu 1] [--out FILE] [--profile DIR]

   --scale   build the data with test/live/mkseed.js: 7 is the size of the real data on November 9, 14 twice that
   --seed    or use a seed set directory as it is
   --cpu     Chrome's CPU slow-down (2 = half speed, about a slower laptop)
   --profile write CPU profiles (.cpuprofile, for Chrome's Performance panel) of each app's load and walk
   Each step: how many drawings it caused, their JavaScript (the views, the template, React), the time spent in the
   modules' views alone, and click to screen as the browser measures it (Event Timing; under 16 ms is not reported).
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const live = require('./lib');

const ARGS = process.argv.slice(2);
const arg = (n, d) => { const i = ARGS.indexOf(n); return i >= 0 && ARGS[i + 1] ? ARGS[i + 1] : d; };
const PAGES = path.resolve(arg('--pages', path.join(__dirname, '..', '..', '..')));
const SCALE = Number(arg('--scale', 7));
let SEED = arg('--seed', '');
const APPS = arg('--apps', 'planning').split(',');
const REPS = Number(arg('--reps', 3));
const OUT = arg('--out', '');
const PROFILE = arg('--profile', '');
const CPU = Number(arg('--cpu', 1));
const CTO = { email: 'corey@celadyne.com', orgRole: 'cto' };
const FILES = { planning: 'planning_app.html', execution: 'execution_app.html', sales: 'sales_app.html', spec: 'product_designer.html', mine: 'my_projects.html', orders: 'orders_app.html' };

/* in the page: hook the Calm component once React has mounted it, and time every render */
const INIT = () => {
  const P = window.__perf = { renders: [], cur: null, depth: 0, hooked: false, t0: performance.now(), ev: [] };
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => P.ev.push({ n: e.name, s: e.startTime, d: e.duration, p: e.processingEnd - e.processingStart, w: e.processingStart - e.startTime }))).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch (e) { /* no Event Timing */ }
  function hook() {
    const root = document.getElementById('dc-root');
    if (!root) return false;
    const key = Object.keys(root).find((k) => k.indexOf('__reactContainer') === 0);
    if (!key) return false;
    let f = root[key], host = null;
    for (let i = 0; f && i < 6; i++, f = f.child) if (f.stateNode && f.stateNode.logic) { host = f.stateNode; break; }
    if (!host) return false;
    const C = host.logic;
    P.C = C;
    const rv = C.renderVals, cvm = C.computeVM, cdu = C.componentDidUpdate;
    C.renderVals = function () {
      const t = performance.now();
      P.cur = { t0: t, vm: 0, vms: {}, tag: P.tag || '' };
      const out = rv.apply(this, arguments);
      P.cur.rv = performance.now() - t;
      return out;
    };
    C.computeVM = function (n) {
      const t = performance.now();
      P.depth++;
      try { return cvm.apply(this, arguments); } finally {
        P.depth--;
        const d = performance.now() - t;
        if (P.cur && P.depth === 0) { P.cur.vm += d; P.cur.vms[n] = (P.cur.vms[n] || 0) + d; }
      }
    };
    C.componentDidUpdate = function () {
      const c = P.cur;
      if (c) {
        c.commit = performance.now();
        c.js = c.commit - c.t0;
        P.cur = null;
        const tp = performance.now();
        try { return cdu.apply(this, arguments); } finally {
        c.post = performance.now() - tp;
        requestAnimationFrame(() => {
          const t1 = performance.now();
          document.body.getBoundingClientRect();
          c.layout = performance.now() - t1;
          c.frame = performance.now() - c.t0;
          P.renders.push(c);
        });
        }
      }
      return cdu.apply(this, arguments);
    };
    P.hooked = true;
    return true;
  }
  const iv = setInterval(() => { try { if (hook()) clearInterval(iv); } catch (e) { /* not yet */ } }, 5);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function settle(page, ms) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
  await sleep(ms == null ? 120 : ms);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
}
async function take(page) { return page.evaluate(() => { const r = window.__perf.renders; window.__perf.renders = []; return r; }); }
async function takeEv(page) { return page.evaluate(() => { const r = window.__perf.ev; window.__perf.ev = []; return r; }); }
async function domSize(page) { return page.evaluate(() => document.getElementsByTagName('*').length); }

const results = { pages: PAGES, seed: null, cpu: CPU, apps: {} };
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

/* one measured step: run it, wait for the page to settle, collect the renders it caused */
async function step(rec, page, name, fn, wait) {
  await take(page);
  await takeEv(page);
  await page.evaluate((n) => { window.__perf.tag = n; }, name);
  const tw0 = Date.now();
  await fn();
  await settle(page, wait);
  const rs = await take(page);
  await sleep(60);
  const evs = await takeEv(page);
  const wall = Date.now() - tw0;
  const evMax = evs.reduce((a, e) => Math.max(a, e.d), 0);
  const js = rs.reduce((a, r) => a + r.js + (r.post || 0), 0), lay = rs.reduce((a, r) => a + (r.layout || 0), 0);
  const vm = rs.reduce((a, r) => a + r.vm + r.rv, 0);
  const vms = {};
  rs.forEach((r) => Object.keys(r.vms).forEach((k) => { vms[k] = (vms[k] || 0) + r.vms[k]; }));
  const row = { name: name, ev: evMax, evs: evs.map((e) => e.n + ':' + Math.round(e.d)).join(' '), post: rs.reduce((a, r) => a + (r.post || 0), 0), renders: rs.length, js: js, layout: lay, views: vm, maxRender: rs.reduce((a, r) => Math.max(a, r.js + (r.layout || 0)), 0), vms: vms, dom: await domSize(page) };
  (rec.steps[name] = rec.steps[name] || []).push(row);
  return row;
}

const guard = async (what, fn) => { try { await fn(); } catch (e) { console.log('   (skipped ' + what + ': ' + String(e.message || e).split('\n')[0].slice(0, 120) + ')'); } };
const ACTIONS = {
  planning: async (rec, p) => {
    const view = (label) => p.locator('nav[aria-label="Views"] button', { hasText: new RegExp('^' + label + '$') });
    for (let i = 0; i < REPS; i++) {
      for (const t of ['Structure', 'Gantt', 'Milestones', 'Overview']) await step(rec, p, 'tab ' + t, () => view(t).click());
    }
    await step(rec, p, 'tab Structure', () => view('Structure').click());
    for (let i = 0; i < REPS; i++) {
      const sel = p.locator('select[aria-label="Division"], label:has-text("Division") select').first();
      const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
      await step(rec, p, 'filter division', () => sel.selectOption(opts[i % opts.length]));
      await step(rec, p, 'filter clear', () => sel.selectOption(''));
    }
    await guard('sheets', async () => { for (let i = 0; i < REPS; i++) {
      const more = p.getByRole('button', { name: /^More actions for / }).nth(i);
      await step(rec, p, 'row menu open', () => more.click());
      await step(rec, p, 'sheet open (Edit)', () => p.getByRole('menuitem', { name: 'Edit', exact: true }).click());
      const field = p.locator('[aria-label="Editor"] textarea, [aria-label="Editor"] input[type="text"], [aria-label="Editor"] input:not([type])').first();
      await field.click({ timeout: 5000 });
      for (let k = 0; k < 4; k++) await step(rec, p, 'type a character', () => p.keyboard.type('x'), 40);
      await step(rec, p, 'sheet close (Escape)', () => p.keyboard.press('Escape'));
      const discard = p.getByRole('button', { name: 'Discard changes' });
      if (await discard.count()) await step(rec, p, 'discard dialog OK', () => discard.click());
      await p.keyboard.press('Escape');
    } });
    await step(rec, p, 'tab Gantt', () => view('Gantt').click());
    for (let i = 0; i < REPS; i++) {
      const sc = p.locator('.pgt-yr, .pgt-head button').first();
      if (await sc.count()) await step(rec, p, 'gantt control', () => sc.click());
    }
    await step(rec, p, 'tab Overview', () => view('Overview').click());
    /* help tips and item cards: each one shown or hidden is a render of the whole page */
    await guard('hover', async () => { for (let i = 0; i < REPS; i++) {
      const b = await view('Gantt').boundingBox();
      await p.mouse.move(5, 5);
      await settle(p, 400);
      await step(rec, p, 'hover: tip shows', () => p.mouse.move(b.x + b.width / 2, b.y + b.height / 2), 700);
      await step(rec, p, 'hover: tip hides', () => p.mouse.move(b.x + b.width + 600, b.y + 300), 500);
    } });
  },
  execution: async (rec, p) => {
    const objs = p.locator('nav[aria-label="Objectives"] button');
    const n = await objs.count();
    const tab = (label) => p.locator('nav.tabs[aria-label="Objective sections"] button', { hasText: new RegExp('^' + label + '$') });
    for (let i = 0; i < REPS; i++) {
      await step(rec, p, 'pick objective', () => objs.nth((i * 7 + 3) % n).click());
      for (const t of ['Key results', 'Stage-gates', 'Kanban', 'RAID log', 'Experiments', 'Overview']) {
        if (await tab(t).count()) await step(rec, p, 'tab ' + t, () => tab(t).click());
      }
    }
  },
  mine: async (rec, p) => {
    const btns = p.locator('.seg[aria-label="View"] button');
    const n = await btns.count();
    for (let i = 0; i < REPS; i++) for (let j = 0; j < n; j++) { const b = btns.nth(j); const lbl = (await b.innerText()).trim(); await step(rec, p, 'view ' + lbl, () => b.click()); }
    const arr = p.locator('button[data-k="group-sort"]');
    for (let i = 0; i < REPS; i++) if (await arr.count()) { await step(rec, p, 'group and sort open', () => arr.click()); await step(rec, p, 'group and sort close', () => p.keyboard.press('Escape')); }
  },
  spec: async (rec, p) => {
    const ms = p.locator('nav[aria-label="Products"] button[data-item^="model:"]');
    const n = await ms.count();
    for (let i = 0; i < REPS * 2; i++) if (n) await step(rec, p, 'pick model', () => ms.nth((i * 3 + 1) % n).click());
    const ps = p.locator('nav[aria-label="Products"] button[data-item^="prod:"]');
    const np = await ps.count();
    for (let i = 0; i < REPS; i++) if (np) await step(rec, p, 'pick product', () => ps.nth(i % np).click());
  },
  orders: async (rec, p) => {
    const btns = p.locator('nav[aria-label="Orders pages"] button[data-k]:not([data-k="nav-settings"])');
    const n = await btns.count();
    for (let i = 0; i < REPS; i++) for (let j = 0; j < n; j++) { const b = btns.nth(j); const lbl = (await b.innerText()).trim().slice(0, 18); await step(rec, p, 'page ' + lbl, () => b.click()); }
  },
  sales: null
};
ACTIONS.sales = ACTIONS.execution;

(async () => {
  let tmp = null;
  if (!SEED) {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'calm-perf-'));
    const c = require('./mkseed').write(path.join(live.SEEDS, 'sample'), tmp, { reps: SCALE, models: 'copied' });
    console.log('data: ' + c.objectives + ' objectives, ' + c.keyResults + ' key results, ' + c.kpis + ' KPIs, ' + c.kpiUpdates + ' readings, ' + c.stageGates + ' gates (scale ' + SCALE + ')');
    SEED = tmp;
  }
  SEED = path.resolve(SEED);
  results.seed = SEED;
  const broker = await live.startBroker({ seed: SEED });
  const site = await live.serve({ root: PAGES });
  const browser = await live.chromium.launch();
  try {
    for (const app of APPS) {
      const rec = results.apps[app] = { load: [], steps: {} };
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await live.open(browser, site.url(FILES[app]), { hubSession: CTO, goto: false });
        await r.ctx.addInitScript(INIT);
        const cdp = await r.ctx.newCDPSession(r.page);
        if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
        if (PROFILE && attempt === 1) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
        const t0 = Date.now();
        await r.page.goto(site.url(FILES[app]), { waitUntil: 'load' });
        await r.page.waitForFunction(() => window.__perf && window.__perf.hooked && window.__perf.C && window.__perf.C.net && window.__perf.C.net.loaded, null, { timeout: 60000, polling: 20 });
        await settle(r.page, 300);
        const loadMs = Date.now() - t0;
        const nav = await r.page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd }; });
        const rs = await take(r.page);
        const lt = { wall: loadMs, dcl: nav.dcl, load: nav.load, renders: rs.length, js: rs.reduce((a, x) => a + x.js, 0), maxRender: rs.reduce((a, x) => Math.max(a, x.js), 0), dom: await domSize(r.page) };
        if (PROFILE && attempt === 1) {
          const { profile } = await cdp.send('Profiler.stop');
          fs.mkdirSync(PROFILE, { recursive: true });
          fs.writeFileSync(path.join(PROFILE, app + '-load.cpuprofile'), JSON.stringify(profile));
        }
        rec.load.push(lt);
        if (attempt === 0) { await r.close(); continue; }
        if (PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
        await ACTIONS[app](rec, r.page);
        if (PROFILE) {
          const { profile } = await cdp.send('Profiler.stop');
          fs.writeFileSync(path.join(PROFILE, app + '-steps.cpuprofile'), JSON.stringify(profile));
        }
        const errs = r.unexpected();
        rec.errors = errs.slice(0, 5);
        await r.close();
      }
      /* summary */
      const sum = { load: rec.load[1], steps: {} };
      Object.keys(rec.steps).forEach((k) => {
        const rows = rec.steps[k];
        sum.steps[k] = { n: rows.length, ev: med(rows.map((x) => x.ev)), post: med(rows.map((x) => x.post)), renders: med(rows.map((x) => x.renders)), js: med(rows.map((x) => x.js)), layout: med(rows.map((x) => x.layout)), views: med(rows.map((x) => x.views)), dom: med(rows.map((x) => x.dom)) };
      });
      rec.summary = sum;
      console.log('\n== ' + app + '  load: ' + JSON.stringify(sum.load) + (rec.errors && rec.errors.length ? '\n   errors: ' + rec.errors.join(' | ').slice(0, 300) : ''));
      Object.keys(sum.steps).forEach((k) => { const s = sum.steps[k]; console.log('   ' + k.padEnd(26) + ' x' + String(s.n).padEnd(3) + ' renders ' + String(s.renders).padStart(2) + '   js ' + s.js.toFixed(1).padStart(7) + ' ms  (views ' + s.views.toFixed(1).padStart(7) + ')   layout ' + s.layout.toFixed(1).padStart(6) + ' ms   post ' + s.post.toFixed(1).padStart(5) + '   input-to-paint ' + (s.ev ? s.ev.toFixed(0) : '<16').padStart(4) + ' ms   dom ' + s.dom); });
    }
  } finally {
    if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
    await browser.close();
    await site.close();
    await broker.stop();
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });

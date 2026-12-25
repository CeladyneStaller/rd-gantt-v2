/* The practice copies (help's patch 2, board W3; claude/help-rollout-plan.md, CONTRACT.md §10). standalone.py --practice
   packages the six apps on the sample data under the live pages' names, in practice/, their browser storage prefixed
   calm-practice:. Each one here builds and loads, says what it is in its banner, keeps Appearance and Start over in
   Settings and drops the simulations, ticks its exercises by real clicks (each by its own rule, and only its own), starts
   over, practices as another person, starts a guide from ?guide=, and touches only its own storage, with no request.
     node test/practice.js              (builds them into a temporary folder)
     node test/practice.js --no-build   (the boards already in out/practice) */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { Sim, load, done, textOf, PY } = require('./dc');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'out', 'practice');
/* the harness's own counts (dc.js), so done() reports this suite as every other */
const ok = (c, label) => Sim.prototype.ok.call({}, c, label);
const eq = (label, got, want) => Sim.prototype.eq.call({}, label, got, want);

/* ------------------------------------------------------------------ 1. the pages */
const PAGES = { exec: 'execution_app.html', sales: 'sales_app.html', plan: 'planning_app.html', spec: 'product_designer.html', mine: 'my_projects.html', orders: 'orders_app.html' };
const TITLES = { exec: 'Execution', sales: 'Sales', plan: 'Planning', spec: 'Product spec', mine: 'My Projects', orders: 'Orders' };
const BOARD = { exec: 'Main.dc.html', sales: 'Sales-A.dc.html', plan: 'Plan-A.dc.html', spec: 'Spec-A.dc.html', mine: 'Mine-A.dc.html', orders: 'Orders-A.dc.html' };
if (process.argv.indexOf('--no-build') < 0) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'calm-practice-'));
  execFileSync(PY, [path.join(ROOT, 'standalone.py'), '--practice', '--out=' + tmp], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  const got = fs.readdirSync(tmp).filter((f) => /\.html$/.test(f)).sort();
  eq('standalone.py --practice writes the six apps under the live names, and no Usage page', got, Object.values(PAGES).sort());
  Object.keys(PAGES).forEach((a) => {
    const html = fs.readFileSync(path.join(tmp, PAGES[a]), 'utf8');
    ok(html.indexOf('storagePrefix: "calm-practice:"') >= 0, PAGES[a] + ': its storage is prefixed calm-practice:');
    ok(/<title>Practice: [^<]+<\/title>/.test(html), PAGES[a] + ': its title says Practice');
    ok(html.indexOf('const PRACTICE = true;') >= 0 && html.indexOf('const LIVE = true;') < 0, PAGES[a] + ': built with the practice flag, not the live one');
    ok(!/<script[^>]+src="https?:/.test(html), PAGES[a] + ': one self-contained file, nothing loaded from elsewhere');
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* ------------------------------------------------------------------ 2. each board, as a browser runs it */
/* the runtime's own storage view (standalone/runtime.js prefixed()), over a store that records every key written */
const RT = fs.readFileSync(path.join(ROOT, 'standalone', 'runtime.js'), 'utf8');
const prefixedSrc = RT.slice(RT.indexOf('function prefixed('), RT.indexOf('/* the `window` the board\'s code sees'));
const prefixed = new Function(prefixedSrc + '\nreturn prefixed;')();
function realStore() {
  const m = new Map();
  return { m: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] || null, get length() { return m.size; } };
}
let REQUESTS = [];
global.fetch = (u) => { REQUESTS.push(String(u)); return new Promise(() => {}); };

let s, STORE;
function open(app, o) {
  o = o || {};
  const file = path.join(OUT, BOARD[app]);
  const L = load(file);
  if (L.ns.HP) L.ns.HP.st = null;   /* the help module's handle on storage, as a reload makes it again */
  if (!o.keep) STORE = realStore();
  global.window.localStorage = prefixed(STORE, 'calm-practice:', { hub_session_v1: 1 });
  global.window.location = { href: 'https://example.test/practice/' + PAGES[app] + (o.search || ''), search: o.search || '' };
  global.window.fetch = global.fetch;
  global.window.navigator.sendBeacon = (u) => { REQUESTS.push('beacon ' + u); return true; };
  s = new Sim(file);
  if (s.c.componentDidMount) s.c.componentDidMount();
  s.flush(1500);
  return s;
}
const ex = () => s.vals.help.ex;
const doneNow = () => ((s.c.state.help_ex || {}).done || []).slice();
const tick = () => { s.flush(600); return s; };
/* a stand-in for the DOM over the rendered tree, as test/sc_help.js has: help finds a button on the page (Show me, an
   exercise's seen: rule) and hears the root's pointer down (an exercise that saves in place) */
const attrStr = (el, n) => { const v = el.attrs[n]; return v == null || v === false ? null : String(v); };
function simple(el, sel) {
  const parts = sel.match(/(^[a-z]+)|\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || [];
  return parts.every((p) => {
    if (p[0] === '.') return String(el.attrs.class || '').split(/\s+/).indexOf(p.slice(1)) >= 0;
    if (p[0] === '[') { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p); if (!m) return false; const v = attrStr(el, m[1]); return m[2] == null ? v != null : v === m[2]; }
    if (p[0] === ':') return false;
    return el.tag === p;
  });
}
const matchSel = (el, sel) => sel.split(',').map((x) => x.trim()).some((x) => simple(el, x));
const under = (el, anc) => { let p = el; while (p) { if (p === anc) return true; p = p.parent; } return false; };
function D(el) {
  if (!el) return null;
  if (el._dom) return el._dom;
  const isRoot = /\bcw\b/.test(String(el.attrs.class || ''));
  const scope = () => (isRoot ? s.els : s.els.filter((x) => x !== el && under(x, el)));
  const box = () => { const i = Math.max(0, s.els.indexOf(el)); const b = { left: 24 + (i % 8) * 170, top: 70 + (Math.floor(i / 8) % 26) * 34, width: 140, height: 28 }; return Object.assign({ right: b.left + b.width, bottom: b.top + b.height, x: b.left, y: b.top }, b); };
  el._dom = {
    nodeType: 1, isConnected: true, tagName: el.tag.toUpperCase(),
    get disabled() { const d = el.attrs.disabled; return !!d && d !== 'false'; },
    getAttribute: (n) => attrStr(el, n),
    classList: { contains: (c) => String(el.attrs.class || '').split(/\s+/).indexOf(c) >= 0 },
    closest: (sel) => { let p = el; while (p && p.tag !== '#root') { if (matchSel(p, sel)) return D(p); p = p.parent; } return null; },
    matches: (sel) => matchSel(el, sel),
    getBoundingClientRect: box,
    getClientRects: () => (s.els.indexOf(el) >= 0 ? [box()] : []),
    querySelector: (sel) => D(scope().find((x) => matchSel(x, sel)) || null),
    querySelectorAll: (sel) => scope().filter((x) => matchSel(x, sel)).map(D),
    click: () => { if (el.on.onClick) s.fire(el, 'onClick'); },
    scrollIntoView() {}, focus() {}, blur() {}
  };
  return el._dom;
}
const rootEl = () => s.els.find((el) => /\bcw\b/.test(String(el.attrs.class || '')));
global.document = { querySelector: (sel) => (sel === '.cw' ? D(rootEl()) : null) };
/* a press, as a browser sends it: the root's pointer down with the button as its target, then the click */
function press(q) {
  const el = s.find(q, { handler: 'onClick' });
  s.fire(rootEl(), 'onPointerDown', { target: D(el), currentTarget: D(rootEl()) });
  s.fire(el, 'onClick');
  return s;
}
/* an inline editor's field, by the start of its label: its whole label, to type in and press Enter on */
const inputLike = (re) => String(s.find((el) => (el.tag === 'input' || el.tag === 'textarea') && (el.on.onChange || el.on.onKeyDown) && re.test(String(el.attrs['aria-label'] || ''))).attrs['aria-label']);
const step = (label, fn) => { try { fn(); } catch (e) { ok(false, 'step "' + label + '": ' + String(e.stack || e).split('\n').slice(0, 5).join('\n     ')); } };
const word = (k) => s.ns.HELP.word(k);
const cancelSheets = () => { s.c.closeAllSheets(); s.render(); };

/* the jobs, by real clicks (each exercise's own) */
const ACT = {
  /* Execution (Maya) */
  'x-need': () => s.click('key:review.need'),
  'x-post': () => {
    s.click('key:exec.tab.krs'); s.click('key:kr.row@KR-EL-2026Q4-01-3');
    press('key:kpi.value@KPI-EL-2026Q4-01-3-1');
    const input = inputLike(/^New value for H₂/);
    s.type(input, '0.55'); s.key(input, 'Enter');
  },
  'x-a2': () => { s.click('key:exec.tab.gates'); s.click('key:gates.targets@SG-EL-2026Q4-01-2'); },
  'x-a3': () => {
    s.click('key:exec.tab.gates'); s.click('key:gates.mark@SG-EL-2026Q4-01-3');
    s.type('~Override justification', 'Held 1,000 h on the bench; passed by hand.', { within: 'Editor' }); s.click('key:gates.doneSave');
  },
  'x-follow': () => {
    s.click('key:exec.tab.krs'); s.click('key:port.start');
    ok(s.see('9 of 9 samples count') || /of \d+ samples count/.test(s.text), 'the practice copy’s own cells count: ' + ((s.vals.port.rule || {}).count || ''));
    s.click('key:port.save');
    ok(s.c.ctx.tab === 'samples' && s.see('261012_TS10-B2-C09'), 'and its samples are on the Samples tab');
  },
  'x-kb': () => {
    s.click('key:exec.tab.kanban'); s.click('key:kb.tile@kb-tile:tile-s101');
    const stage = s.find((el) => el.tag === 'select' && /stage/i.test(String(el.attrs['aria-label'] || '') + ' ' + require('./dc').labelOf(el).join(' ')));
    const opts = (stage.kids || []).filter((k) => k.tag === 'option').map((k) => k.attrs.value);
    s.type((el) => el === stage, opts[opts.indexOf(String(stage.attrs.value)) + 1] || opts[0]);
    press('key:kb.tileSave');
  },
  'x-answer': () => {
    s.click('key:exec.tab.orders'); s.click('key:ord.open@ord-1043'); s.click('key:ord.answer');
    s.click('Agree with deviations', { within: 'Answer' }); s.type('Deviations', 'Outlet 28 bar, not 30, as rated.', { within: 'Editor' }); s.click('key:ord.answerSave');
  },
  'x-issue': () => {
    s.click('key:exec.tab.risks'); s.click('key:raid.add'); s.click('key:raid.addIssue');
    s.type('What’s wrong', 'The bench chiller tripped overnight.', { within: 'raid-item' }); s.click('key:raid.itemOk');
  },
  /* the writer (December 9): after a result, one key read, two results, then Create experiment */
  'x-exp': () => {
    s.click('key:exec.tab.exp'); s.click('key:etb.add'); s.click('key:etb.wPick'); s.click('key:etb.wNext');
    s.type('Name', 'Gasket torque sweep'); s.click('key:etb.wNext');
    s.click('key:etb.wAddRead'); s.type('~Key read 1, its name', 'Torque spread'); s.type('Pass value', '2'); s.click('key:etb.wNext');
    s.type(/^Result name/, 'Even', { nth: 0 }); s.type(/^Result name/, 'Uneven', { nth: 1 });
    s.click('key:etb.wNext'); s.click('key:etb.wNext');
  },
  'x-link': () => { s.click('key:exec.tab.gates'); s.click('key:exec.vlink'); s.click('key:exec.vlRo'); },
  'x-trend': () => { s.click('key:trend.open'); ok(s.see('Every change'), 'every change to the score, on the practice copy’s own nights'); },
  /* Sales (Maya; a KPI that reads the orders as Sam, its objective's owner) */
  's-order': () => {
    s.click('key:exec.tab.orders'); s.click('key:ord.add');
    s.type('Customer', 'Bluefin Hydrogen', { within: 'Editor' }); s.type('~Customer’s PO number', 'BH-2207', { within: 'Editor' });
    s.type('Line 1 product', 'PRD-EL-1', { within: 'Editor' }); s.type('Line 1 model', 'MDL-EL-1-1', { within: 'Editor' });
    s.type('Line 1 quantity', '2', { within: 'Editor' }); s.type('Line 1 unit price', '93,000', { within: 'Editor' });
    s.click('Need', { within: 'How firm is the date' }); s.type('~Desired ship date', '2026-12-18', { within: 'Editor' });
    s.click('key:ord.addSave');
  },
  's-deliver': () => {
    s.click('key:exec.tab.orders'); s.click('key:ord.open@ord-1038'); s.click('key:ord.stepAct=~Record delivery');
    s.type('~Received by', 'Jordan Alvarez, Ridgeline Power'); s.click('key:ord.markSave');
  },
  's-kpi': () => {
    s.click('key:exec.tab.krs'); s.click('key:kr.row@KR-BD-2026Q4-01-2'); s.click('key:kpi.add'); s.click('key:kpi.tgOrders'); s.click('key:pull.save');
  },
  /* My Projects (Maya) */
  'm-read': () => {
    s.click('key:mine.expandAll');
    s.click('key:mine.value');
    s.type('Add readings', '31');
    press('key:mine.readingAdd');
  },
  'm-progress': () => {
    press('key:mine.rowValue@i:OBJ-FC-2026Q4-02:kr:KR-FC-2026Q4-02-1');
    const input = inputLike(/^New value for /);
    s.type(input, '60'); s.key(input, 'Enter');
  },
  'm-check': () => s.click('key:mine.needsCheckin'),
  /* Planning (Maya: the three for viewers; Corey: the ones that change the plan) */
  'p-lineage': () => { s.click('key:plan.tab.structure'); s.click('key:pst.lineage@OBJ-EL-2026Q4-01'); },
  'p-moved': () => { s.click('key:plan.tab.overview'); s.click('key:trend.row@OBJ-EL-2026Q4-01'); s.click('key:trend.open'); },
  'p-quarter': () => { s.click('key:plan.tab.gantt'); s.click('key:pgt.timeframe'); s.click('key:pgt.tfQuarter@2027Q1'); },
  'p-report': () => { s.click('key:plan.tab.milestones'); s.click('key:pms.report@MS-EL-01-01'); },
  'p-addobj': () => {
    s.click('key:plan.tab.structure'); s.click('key:pst.menu@INIT-EL-02'); s.click('key:pst.miAddObj');
    s.type('Statement', 'Halve the stack bill of materials'); s.click('key:ped.save');
  },
  'p-move': () => { s.click('key:plan.tab.gantt'); press('key:pgt.bar@OBJ-EL-2026Q4-02'); press('key:pgt.popLater'); },
  'p-type': () => {
    s.click('key:plan.tab.structure'); s.click('key:pst.menu@PRD-EL-1'); s.click('key:pst.miEdit');
    s.type('Product type', 'stack'); s.click('key:ped.save');
  },
  /* the backup of five nights ago still has it; one from the night after doesn't */
  'p-backup': () => {
    const at = (n) => 'bak-' + s.ns.F.iso(s.c.today() - n), plan = () => s.all((e) => e.tag === 'input' && e.on.onChange, { within: 'bakd-portfolio' })[0], tickIt = () => { const e = plan(); s.fire(e, 'onChange', { target: { checked: true } }); };
    s.click('key:plan.settings'); s.click('key:bak.open');
    s.click('key:bak.openCopy', { within: at(4) }); tickIt();
    ok(!s.has('Comes back'), 'four nights ago: it isn’t in that one');
    s.click('key:ui.back'); s.click('key:bak.openCopy', { within: at(5) }); tickIt();
    ok(s.see('Initiative “Second-source ionomer”'), 'five nights ago: it is');
    s.check((e) => e.tag === 'input' && e.parent && / bak-sure /.test(' ' + (e.parent.attrs.class || '') + ' '), true); s.click('key:bak.restore');
  },
  /* Orders (Maya: three to look at; Corey: adding one, and a shipment) */
  'o-late': () => { s.click('key:orders.nav.overview'); s.click('key:orders.ovOpen'); },
  'o-cust': () => { s.click('key:orders.nav.table'); s.type('Customer', 'Ridgeline Power'); },
  'o-group': () => { s.click('key:orders.nav.ship'); s.type('Group by', 'customer', { within: 'sp-arr' }); },
  'o-add': () => {
    s.click('key:orders.add');
    s.type('Customer', 'Bluefin Hydrogen', { within: 'Editor' }); s.type('~Customer’s PO number', 'BH-2207', { within: 'Editor' });
    s.type('Line 1 product', 'PRD-EL-1', { within: 'Editor' }); s.type('Line 1 quantity', '2', { within: 'Editor' });
    s.type('Line 1 unit price', '93,000', { within: 'Editor' }); s.type('~Desired ship date', '2026-12-18', { within: 'Editor' });
    s.click('key:ord.addSave');
  },
  'o-ship': () => { s.click('key:orders.nav.table'); if (s.has('key:orders.clearFilters')) s.click('key:orders.clearFilters'); s.click('key:orders.rowMenu@ord-1041'); s.click('key:orders.act.ship'); s.click('key:ord.recordShipment'); },
  /* Product spec (Maya) */
  's-spec': () => { s.click('key:sspec.add'); s.type('Specification', 'Stack efficiency above 70% at rated load'); s.click('key:sspec.save'); },
  's-value': () => { s.click('key:sspec.metricOpen@KPI-EL-1-1-3-1'); s.type('~Target', '4'); s.click('key:sspec.metricSave'); },
  's-reorder': () => { s.click('key:scomp.menu@SG-EL-1-1-3'); press('key:scomp.up@SG-EL-1-1-3'); }
};
/* what a change left behind, for Start over to put back */
const TRACE = {
  exec: () => { const d = s.c.D.docs['EXEC-DIV-EL']; const g = (d.stageGates || []).find((x) => x.id === 'SG-EL-2026Q4-01-3'); return !!(g && g.actualDate != null); },
  sales: () => { const o = s.c.D.orders && s.c.D.orders.orders['ord-1038']; return !!(o && o.acceptance); },
  mine: () => { const d = s.c.D.docs['EXEC-DIV-FC']; const k = (d.keyResults || []).find((x) => x.id === 'KR-FC-2026Q4-02-1'); return !!(k && k.progress === 60); },
  plan: () => (s.c.D.portfolio.initiatives || []).some((i) => i.name === 'Second-source ionomer'),   // the last exercise puts the plan back as it was, the others' changes with it
  orders: () => { const o = s.c.D.orders && s.c.D.orders.orders['ord-1041']; return !!(o && o.shipments.length > 1); },
  spec: () => JSON.stringify(s.c.D.spec || {}).indexOf('Stack efficiency above 70% at rated load') >= 0
};
/* a guide to start from ?guide=: one anyone may run, whose first step isn't done on arrival where the app has one */
const GUIDE = { exec: 'post', sales: 'post', mine: 'post', plan: 'plan-lineage', orders: 'ship', spec: 'spec-add' };
/* who else to practice as: whoever the rest are for */
const AS = { exec: 'toru@celadyne.com', plan: 'corey@celadyne.com', orders: 'corey@celadyne.com', sales: 'sam@celadyne.com' };
/* Settings: what a practice copy drops (the simulations, the Hub sign-in, the broker token) and keeps */
const SET = { exec: ['exec.settings', ['exec.set.goOffline', 'exec.set.simFail', 'exec.set.saveToken', 'exec.set.reset']], sales: ['exec.settings', ['exec.set.goOffline', 'exec.set.saveToken', 'exec.set.reset']],
  mine: ['mine.settings', ['mine.set.saveToken', 'mine.set.reset']], plan: ['plan.settings', ['plan.set.teammate', 'plan.set.saveToken', 'plan.set.reset']],
  orders: ['orders.nav.settings', ['orders.set.saveToken', 'orders.set.reset']], spec: ['spec.settings', ['spec.set.conflict', 'spec.set.saveToken', 'spec.set.reset']] };

Object.keys(BOARD).forEach((app) => {
  const title = TITLES[app];
  REQUESTS = [];
  step(app + ': loads with its banner, its link back and its Settings', () => {
    open(app);
    eq(app + ': the practice flag', [s.ns.HELP.on(), !!s.vals.help.practice], [true, true]);
    const p = s.vals.help.practice;
    eq(app + ': the banner', [p.lead, p.text, p.realLabel], ['Practice copy of ' + title + ',', 'on the sample data. Nothing here is saved, so try anything.', 'Open the real ' + title]);
    const real = s.find('key:help.openReal');
    eq(app + ': Open the real ' + title + ' links back to the live page beside it', real.attrs.href, '../' + PAGES[app]);
    s.click('key:' + SET[app][0]);
    ok(s.has('key:help.startOver') && s.has('key:help.cards'), app + ': Settings keeps Start over and Appearance’s switch');
    eq(app + ': and drops the simulations, the token and Restore', SET[app][1].filter((k) => s.has('key:' + k)), []);
    cancelSheets();
  });
  step(app + ': each exercise ticks itself by real clicks, and only its own', () => {
    open(app);
    const all = s.ns.HELP.exercisesFor(app).map((x) => x.id);
    let shown = ex().items.map((x) => x.k.replace('help-x-', ''));
    ok(shown.length >= 3, app + ': three exercises at least for its default person: ' + shown.join(', '));
    eq(app + ': none done yet', ex().count, '0 of ' + shown.length + ' done');
    let want = [];
    const run = (ids) => ids.forEach((id) => {
      if (want.indexOf(id) >= 0) return;
      ACT[id]();
      tick();
      want = want.concat([id]);
      eq(app + ': ' + id + ' ticks itself, and nothing else', doneNow().slice().sort(), want.slice().sort());
      cancelSheets(); s.c.closeMenus(); s.render();
    });
    run(shown);
    eq(app + ': the count', ex().count, shown.length + ' of ' + shown.length + ' done');
    ok(ex().allDone, app + ': all done says so');
    if (AS[app]) {
      /* Practice as…: someone the rest are for */
      s.type('Practice as', AS[app]);
      eq(app + ': practicing as ' + AS[app], s.c.viewer().email, AS[app]);
      shown = ex().items.map((x) => x.k.replace('help-x-', ''));
      ok(shown.length > want.length, app + ': more to try as ' + AS[app] + ': ' + shown.join(', '));
      run(shown);
    }
    eq(app + ': every exercise done', want.slice().sort(), all.slice().sort());
    const kept = JSON.parse(STORE.getItem('calm-practice:rd_help_practice') || '{}');
    eq(app + ': kept in this browser, under the practice copies’ own prefix', (kept[app] || []).slice().sort(), all.slice().sort());
    ok(TRACE[app](), app + ': what was done shows in the data');
    /* Start over: the sample data as it was, every exercise to do again */
    s.click('key:help.startOver');
    tick();
    eq(app + ': Start over', [doneNow(), (JSON.parse(STORE.getItem('calm-practice:rd_help_practice') || '{}')[app] || [])], [[], []]);
    eq(app + ': and the data as it was', TRACE[app](), false);
    ok(/^0 of \d+ done$/.test(ex().count), app + ': nothing done: ' + ex().count);
  });
  step(app + ': ?guide= starts a guide there, and a reload keeps the exercises done', () => {
    const g = s.ns.HELP.guideOf(GUIDE[app], app);
    open(app, { search: '?guide=' + g.id });
    eq(app + ': the guide ' + g.id + ' runs', s.c.state.help_guide && s.c.state.help_guide.id, g.id);
    const gv = s.vals.help.guide;
    if (/^Step 1 of /.test(gv.count)) eq(app + ': its first card says it’s the practice copy', gv.lead, 'This is the practice copy: try anything, nothing here is saved.');
    else ok(gv.lead === '', app + ': its first step was done already (' + gv.count + '), so no lead');
    s.click('key:help.guideStop');
    const first = ex().items[0].k.replace('help-x-', '');
    ACT[first](); tick(); cancelSheets();
    open(app, { keep: true });
    ok(doneNow().indexOf(first) >= 0, app + ': ' + first + ' still done after a reload');
  });
  step(app + ': only its own storage, and no request', () => {
    const keys = [...STORE.m.keys()];
    ok(keys.length > 0 && keys.every((k) => k.indexOf('calm-practice:') === 0), app + ': every key it wrote is calm-practice:’s: ' + keys.join(', '));
    eq(app + ': no request beyond the page (no broker, no usage counts)', REQUESTS, []);
  });
  s.clean(app + ' practice');
});

done();

/* Scenario test for the Current step (mods/step) and the logic-tree editor (mods/etb), X-exp.
     node test/sc_exp.js out/xexp/Main.dc.html
     node test/sc_exp.js out/xexp/Sales-A.dc.html
   Covers: the Overview card, current-step cards and numbers, readings (inline and the statistical
   list with batches), the provisional strip, Conclude… and the recorder, Connect data for an
   experiment, several logic trees and their manager, every editor view and sheet, the multi-tree
   container rule, Clear all data, read-only and search, in Execution. Sales has had no Experiments tab since
   November 3 (its board carries neither module): there it checks they're gone and a stored tree is kept.
   Numbers are checked against the live engine (rdcore.js, loaded separately).
   At the end it checks that every handler site in mods/step and mods/etb was fired. */
const path = require('path');
const { Sim, done, textOf } = require('./dc');
const RD = require(require('./engine_path'));

const file = process.argv[2] || 'out/xexp/Main.dc.html';
const SALES = /Sales/.test(file);

/* ------------------------------------------------ handler-site coverage for my files */
const HIT = new Set();
const baseRender = Sim.prototype.render;
Sim.prototype.render = function () {
  baseRender.call(this);
  this.els.forEach((el) => Object.keys(el.on).forEach((name) => {
    const fn = el.on[name]; if (fn.__cov) return;
    const key = name.toLowerCase() + '@' + el.line;
    const w = function () { HIT.add(key); return fn.apply(this, arguments); };
    w.__cov = true; el.on[name] = w;
  }));
  return this;
};

/* ------------------------------------------------ helpers */
let s = new Sim(file);
const fresh = () => { s = new Sim(file); return s; };
const doc = () => s.c.D.docs[s.c.ctx.docKey];
const bagOf = (obj) => doc().etbTrees[obj || s.c.ctx.objId];
const treeOf = (obj, tid) => { const w = RD.etbTreesOf(bagOf(obj)); return w.trees.find((t) => t.tid === (tid || w.activeTid)); };
const toasts = () => (s.c.state.toasts || []).map((t) => t.text);
const hasToast = (t) => toasts().some((x) => (t instanceof RegExp ? t.test(x) : x === t));
const lastToast = () => toasts()[toasts().length - 1] || '';
const sheetKind = () => (s.c.sheet() ? s.c.sheet().kind : '');
const ST = () => s.vals.step;
const EV = () => s.vals.etb;
const goTab = (label, tab) => { if (s.c.state.tab !== tab) s.click(label); };
const goExp = () => goTab('Experiments', 'exp');
const em = () => RD.withPortfolio(s.c.D.portfolio, { [s.c.ctx.divId]: doc() });
const pool = () => (doc().kpis || []).concat(s.c.D.portfolio.kpis || []);
const engCurrent = (exp, krId) => RD.keyReadCurrent(exp.key_reads.find((k) => k.id === krId), { kpis: pool(), execDocs: em(), experiment: exp });
function card(tid, expId) { for (const b of ST().blocks) for (const c of b.cards) if (c.key === 'card-' + tid + '-' + expId) return c; return null; }
function krRow(tid, expId, krId) { const c = card(tid, expId); return c && c.rows ? c.rows.find((r) => r.key === 'kr-' + expId + '-' + krId) : null; }
function setRo(on) { s.c.closeAllSheets(); s.render(); s.click('Settings'); s.check('Preview the read-only view', on); s.click('Close'); }
function openObj(divId, objId) { s.c.setState({ divId: divId, objId: objId, sheets: [], menu: '' }); s.render(); }
const OBJ = SALES ? 'OBJ-BD-2026Q4-01' : 'OBJ-EL-2026Q4-01';
/* key and blur on a text field (never on a container that merely contains the label text) */
function fieldEl(q, handler, opts) {
  const list = s.all(q, opts).filter((e) => (e.tag === 'input' || e.tag === 'textarea') && e.on[handler]);
  const el = list[(opts && opts.nth) || 0];
  if (!el) throw new Error('no field with ' + handler + ' for ' + String(q));
  return el;
}
const keyIn = (q, key, opts) => s.fire(fieldEl(q, 'onKeyDown', opts), 'onKeyDown', { key: key });
const blurIn = (q, opts) => s.fire(fieldEl(q, 'onBlur', opts), 'onBlur');
const field = (label, value, opts) => { s.type(label, value, opts); keyIn(label, 'Enter', opts); };
/* the first experiment of a tree, written with the writer: one key read, two results */
function writeFirst(name) {
  s.click('Add experiment…');
  s.type('Name', name); s.click('key:etb.wNext');
  s.click('key:etb.wAddRead'); s.type('~Key read 1, its name', 'Cell spread'); s.type('Pass value', '20');
  s.click('key:etb.wNext');
  s.type(/^Result name/, 'Even', { nth: 0 }); s.type(/^Result name/, 'One outlier', { nth: 1 });
  s.click('key:etb.wNext'); s.click('key:etb.wNext');
}

s.clean('initial');

/* ====================================================================== Sales: no experiments (November 3) */
if (SALES) {
  s.step('Sales: no Experiments tab, no Current step card, no logic tree; the stored tree is kept', () => {
    const before = JSON.stringify(bagOf(OBJ));
    s.eq('the tabs', s.vals.sh.tabs.map((t) => t.label), ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'Orders', 'RAID log']);   // Orders: this objective takes orders (November 9)
    s.eq('neither module on the board', [!!s.ns.MODS.step, !!s.ns.MODS.etb, typeof s.ns.ETB], [false, false, 'undefined']);
    s.eq('nothing about experiments on the Overview', [s.has((el) => el.attrs['data-k'] === 'ov-step'), s.has('Open experiments'), s.has('Record outcome'), s.has('~Current step')], [false, false, false, false]);
    s.c.setState({ tab: 'exp' }); s.render();
    s.eq('a stale tab state shows no experiments', [s.has((el) => el.attrs['data-k'] === 'current-step'), s.has((el) => el.attrs['data-k'] === 'etb')], [false, false]);
    s.c.setState({ tab: 'overview' }); s.render();
    const found = (q) => { s.type('Search', q); return [].concat.apply([], (s.vals.sh.search.groups || []).map((x) => (x.items || []).map((i) => x.label + ': ' + i.label))); };
    const iron = found('Ironwood');
    s.eq('search: the pilot-offer tree\'s EXP-3 … Ironwood isn\'t found; the Ironwood kanban tile still is', [iron.filter((l) => /EXP-3|^(Current step|Experiments|Logic tree)/.test(l)), iron.some((l) => /^Kanban tiles: Ironwood/.test(l))], [[], true]);
    const pilot = found('pilot');
    s.ok(pilot.length > 0 && !pilot.some((l) => /^(Current step|Experiments|Logic tree)/.test(l)), 'search still finds the objective and its work, no logic trees or current steps (' + pilot.length + ' results)');
    s.type('Search', '');
    s.ok(!!JSON.parse(before), 'the sample keeps its pilot-offer tree');
    s.eq('and nothing changed it', JSON.stringify(bagOf(OBJ)), before);
    s.clean('sales: no experiments');
  });
  done();
  return;
}

if (!SALES) {
/* ====================================================================== Execution */
const C7 = 't_cell7', XO = 't_xover';
const CV = 'KPI-EL-2026Q4-01-1-1', XKPI = 'KPI-EL-2026Q4-01-3-1';

s.step('Overview: Current step card lists every current step and opens the Experiments tab', () => {
  goTab('Overview', 'overview');
  const ov = ST().ov;
  s.eq('two current steps, one per tree', ov.items.map((o) => [o.code, o.tree]), [['EXP-2', 'Cell 7 voltage outlier'], ['EXP-2', 'Crossover margin at 30 bar']]);
  s.eq('strip and reads on the card', [ov.items[0].strip, ov.items[0].reads], ['Trending toward: Compression was the cause', '2 of 3 key reads measured']);
  s.eq('second card matched', ov.items[1].strip, 'Matched: Margin holds');
  s.click('~Gasket compression check', { within: 'Current step summary' });
  s.eq('row opens the Experiments tab', s.c.state.tab, 'exp');
  goTab('Overview', 'overview');
  s.click('Open experiments');
  s.eq('link opens the Experiments tab', s.c.state.tab, 'exp');
  s.clean('overview card');
});

s.step('Current step: trees header, ranges, cards and engine numbers', () => {
  goExp();
  s.eq('count', ST().count, '2');
  s.eq('tree buttons', ST().trees.map((t) => [t.name, t.range, t.unplanned, t.on]), [['Cell 7 voltage outlier', '0–2', true, 'true'], ['Crossover margin at 30 bar', '0–1', false, 'false']]);
  s.expect('Unplanned branch');
  const w = RD.etbTreesOf(bagOf(OBJ));
  const t1 = w.trees.find((t) => t.tid === C7);
  s.eq('engine range tree 1', RD.nextStepRange(t1, 'exp_002'), { min: 0, max: 2, unplanned: true, capped: false });
  const exp = t1.experiments.exp_002;
  const cv = engCurrent(exp, 'kr_002_1'), dev = engCurrent(exp, 'kr_002_2');
  const r1 = krRow(C7, 'exp_002', 'kr_002_1'), r2 = krRow(C7, 'exp_002', 'kr_002_2'), r3 = krRow(C7, 'exp_002', 'kr_002_3');
  s.eq('cell voltage = engine', [r1.val, r1.sub, r1.chip, r1.crit, r1.unit], [String(parseFloat(cv.value.toFixed(4))), 'average, ' + cv.n + ' of 10', 'From 4 samples', '≤ 1.85 V', 'V']);
  s.eq('engine cell voltage', [cv.value, cv.n], [1.825, 4]);
  s.eq('deviation = engine', [r2.val, r2.sub], [String(dev.value), 'average, 1 of 3']);
  s.eq('no read yet', [r3.noRead, r3.val], [true, 'No read']);
  s.eq('statistical rows open the list, single rows edit inline', [r1.clickStat, r1.clickOne, r3.clickStat, r3.clickOne], [true, false, false, true]);
  const c = card(C7, 'exp_002');
  s.eq('status follows the data', [c.statusW, c.code, c.hasHyp], ['In progress', 'EXP-2', true]);
  s.eq('strip', [c.strip.head, c.strip.sub], ['Trending toward: Compression was the cause', 'Provisional, awaiting Gasket thickness spread, Cell voltage at 2 A/cm² (4 of 10 reads), Cell 7 deviation from stack mean (1 of 3 reads).']);
  s.eq('Conclude… disabled with its reason', [c.concludeOn, c.concludeOff, c.concludeWhy], [false, true, 'Conclude opens once every key read has its data: no data yet for Gasket thickness spread; Cell voltage at 2 A/cm² has 4 of 10 reads; Cell 7 deviation from stack mean has 1 of 3 reads.']);
  s.ok(!s.all('Conclude…', { within: 'card-' + C7 + '-exp_002' }).some((el) => el.on.onClick), 'a disabled Conclude… has no handler');
  const c2 = card(XO, 'exp_002');
  s.eq('tree 2 matched and ready', [c2.strip.head, c2.strip.sub, c2.concludeOn], ['Matched: Margin holds', 'Crossover is not a risk for the durability campaign.', true]);
  s.clean('cards');
});

s.step('Mini graphs: show and hide per tree, nodes open the experiment', () => {
  goExp();
  s.ok(ST().blocks.every((b) => b.graphLazy), 'graphs start hidden with several trees');
  s.click('Show graph', { nth: 0 });
  const b = ST().blocks[0];
  s.ok(b.graphOpen && b.graph.has, 'graph drawn once shown');
  s.eq('remembered per objective and tree', Object.keys(s.c.state.step_graph), [OBJ + '|' + C7]);
  s.ok(b.graph.nodes.some((n) => n.isExp && n.code === 'EXP-2'), 'current experiment in the graph');
  s.ok(b.graph.nodes.some((n) => n.isStatic && n.text === 'Compression was the cause'), 'result labels in the graph');
  s.click('~EXP-2 Gasket compression check on cells 6 to 8, In progress', { within: 'Graph of the current step and its next steps' });
  s.eq('node opens the editor', [sheetKind(), s.c.sheet().data.expId], ['etb.exp', 'exp_002']);
  s.c.closeAllSheets(); s.render();
  s.click('Hide graph');
  s.ok(ST().blocks[0].graphLazy, 'hidden again');
  s.click('~Gasket compression check on cells 6 to 8', { within: 'card-' + C7 + '-exp_002', tag: 'button' });
  s.eq('card title opens the experiment', sheetKind(), 'etb.exp');
  s.c.closeAllSheets(); s.render();
  s.clean('mini graph');
});

s.step('Inline reading for a single-value key read (Enter, Escape, blur)', () => {
  goExp();
  const lbl = 'Add a reading for Gasket thickness spread';
  s.click(lbl);
  s.ok(krRow(C7, 'exp_002', 'kr_002_3').editing, 'field open');
  s.type(lbl, '9');
  keyIn(lbl, 'Escape');
  s.ok(!krRow(C7, 'exp_002', 'kr_002_3').editing && !treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_3, 'Escape cancels');
  s.click(lbl);
  s.type(lbl, '0.03 0.015');
  keyIn(lbl, 'Enter');
  s.eq('the last number typed is stored on the experiment', treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_3, [0.015]);
  s.ok(hasToast('1 reading recorded. The step stays in progress until you conclude it.'), 'toast');
  s.eq('cell shows it', krRow(C7, 'exp_002', 'kr_002_3').val, '0.015');
  s.click(lbl);
  s.type(lbl, '0.016');
  blurIn(lbl);
  s.eq('blur commits', treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_3, [0.015, 0.016]);
  s.eq('container kept', [bagOf(OBJ).schema, bagOf(OBJ).trees.length], [2, 2]);
  s.clean('inline');
});

s.step('Statistical list: add, remove (two clicks), new batch, Escape and outside click close it', () => {
  goExp();
  const name = 'Cell 7 deviation from stack mean';
  const lbl = 'Add a reading for ' + name;
  s.click(lbl, { within: 'card-' + C7 + '-exp_002' });
  let r = krRow(C7, 'exp_002', 'kr_002_2');
  s.ok(r.popOpen, 'list open');
  s.eq('rows', r.pop.rows.map((p) => [p.v, p.tag]), [['12', 'Entered']]);
  s.eq('header', [r.pop.statLbl, r.pop.computed, r.pop.cnt, r.pop.crit], ['average', '12', '1 of 3 reads', '≤ 15 mV']);
  const pop = 'Readings for ' + name;
  s.type('Add readings', '14 13', { within: pop });
  s.click('Add', { within: pop });
  r = krRow(C7, 'exp_002', 'kr_002_2');
  s.eq('three readings', treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_2, [12, 14, 13]);
  s.eq('complete', [r.pop.cnt, r.sub, r.val], ['3 of 3 reads', 'average, 3 of 3', '13']);
  s.ok(hasToast('2 readings added.'), 'toast');
  /* one press removes it, with ten seconds to take it back (N-7) */
  s.click('Remove 14', { within: pop });
  s.eq('removed', treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_2, [12, 13]);
  s.ok(hasToast('Reading of 14 mV removed.'), 'remove toast: ' + s.toasts());
  s.undo(); s.eq('Undo: back in its place', treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_2, [12, 14, 13]);
  s.click('Remove 14', { within: pop });
  s.click('New batch', { within: pop });
  s.ok(krRow(C7, 'exp_002', 'kr_002_2').pop.batchPending, 'batch pending');
  s.type('Add readings', '11', { within: pop });
  keyIn('Add readings', 'Enter', { within: pop });
  const store = treeOf(OBJ, C7).experiments.exp_002.key_read_readings.kr_002_2;
  s.ok(store.length === 3 && typeof store[2] === 'object' && store[2].v === 11 && /^b/.test(store[2].batch), 'new batch entry stored with its batch id');
  r = krRow(C7, 'exp_002', 'kr_002_2');
  s.eq('only the latest batch counts', [r.val, r.sub, r.pop.rows.filter((p) => p.hasNote).length], ['11', 'average, 1 of 3', 2]);
  s.expect('Earlier batch, not counted');
  keyIn('Add readings', 'Escape', { within: pop });
  s.ok(!krRow(C7, 'exp_002', 'kr_002_2').popOpen, 'Escape closes');
  s.click(lbl, { within: 'card-' + C7 + '-exp_002' });
  s.fire(s.find(pop, { handler: 'onKeyDown' }), 'onKeyDown', { key: 'Escape' });
  s.ok(!krRow(C7, 'exp_002', 'kr_002_2').popOpen, 'Escape on the list closes');
  s.click(lbl, { within: 'card-' + C7 + '-exp_002' });
  s.click('Close menu');
  s.ok(!krRow(C7, 'exp_002', 'kr_002_2').popOpen, 'an outside click closes');
  s.click(lbl, { within: 'card-' + C7 + '-exp_002' });
  s.click('Close readings');
  s.ok(!krRow(C7, 'exp_002', 'kr_002_2').popOpen, 'close button closes');
  s.clean('stat list');
});

s.step('Statistical list on a linked key read posts KPI readings in the current batch', () => {
  goExp();
  const name = 'Cell voltage at 2 A/cm²';
  const lbl = 'Add a reading for ' + name;
  const before = doc().kpiUpdates.filter((u) => u.kpiId === CV).length;
  const curBatch = RD.latestBatchId(RD.readingsFor(CV, em()));
  s.click(lbl, { within: 'card-' + C7 + '-exp_002' });
  const r = krRow(C7, 'exp_002', 'kr_002_1');
  s.eq('imported rows tagged by sample', r.pop.rows.map((p) => p.tag).sort(), ['TS10-B2-C01', 'TS10-B2-C02', 'TS10-B2-C03', 'TS10-B2-C04']);
  s.type('Add readings', '1.84', { within: 'Readings for ' + name });
  s.click('Add', { within: 'Readings for ' + name });
  const ups = doc().kpiUpdates.filter((u) => u.kpiId === CV);
  s.eq('one KPI reading added', ups.length, before + 1);
  const u = ups[ups.length - 1];
  s.eq('reading shape', [u.value, u.note, u.batch || null], [1.84, 'exp EXP-2', curBatch || null]);
  s.eq('now 5 of 10', krRow(C7, 'exp_002', 'kr_002_1').sub, 'average, 5 of 10');
  s.click('Remove 1.84', { within: 'Readings for ' + name });
  s.eq('KPI reading removed', doc().kpiUpdates.filter((x) => x.kpiId === CV).length, before);
  s.click('Close readings');
  s.clean('linked list');
});

s.step('Conclude… opens the recorder; auto-pick, user choice wins, no duplicate readings', () => {
  goExp();
  const before = doc().kpiUpdates.length;
  s.click('Conclude…', { within: 'card-' + XO + '-exp_002' });
  s.eq('recorder', sheetKind(), 'step.rec');
  let R = ST().rec;
  s.eq('title', [R.title, R.sub], ['Record the outcome', 'EXP-2 Crossover at 30 bar after recalibrating the GC']);
  /* audit A2: a linked key read takes its KPI's name through today's allKpisPool, which includes the spec target this
     KPI is linked to, so it reads "H₂ in O₂" (as in the KPI tables), not the stored "H₂ in O₂ crossover" */
  s.eq('pre-filled', R.krs.map((k) => [k.name, k.v, k.crit]), [['H₂ in O₂', '0.62', 'Target ≤ 1 %'], ['Crossover after a 100 h hold', '0.74', 'Target ≤ 1 %']]);
  s.eq('verdict', R.concl.head, 'Matched: Margin holds');
  s.eq('auto-picked the match', R.results.filter((x) => x.on).map((x) => x.id), ['res_002a']);
  s.eq('choices', R.results.map((x) => [x.label, x.mark]), [['Margin holds', 'Matches'], ['Margin erodes over the hold', 'Ruled out'], ['Over the limit when fresh', 'Ruled out'], ['Unanticipated: no defined result fits', ''], ['Inconclusive: the data could not decide', '']]);
  s.eq('date defaults to today', R.date, '2026-10-13');
  s.check('~Margin erodes over the hold', true, { within: 'rp-res_002b' });
  s.type('Measured Crossover after a 100 h hold', '0.7');
  R = ST().rec;
  s.eq('the user’s choice is kept', R.results.filter((x) => x.on).map((x) => x.id), ['res_002b']);
  s.check('~Margin holds', true, { within: 'rp-res_002a' });
  s.type('Measured Crossover after a 100 h hold', '');
  R = ST().rec;
  s.eq('incomplete: verdict trends, Record still needs a choice', [R.concl.head.indexOf('Trending toward') === 0 || R.concl.head.indexOf('results still possible') > 0 || R.concl.head.indexOf('Enter measured') === 0, R.recordOff], [true, false]);
  s.type('Measured Crossover after a 100 h hold', '0.74');
  s.type('Recorded date', '2026-10-12');
  s.click('Record outcome');
  const t = treeOf(OBJ, XO), e = t.experiments.exp_002;
  s.eq('outcome stored', [e.status, e.actual_outcome.result_id, e.actual_outcome.recorded_date], ['complete', 'res_002a', '2026-10-12']);
  s.eq('raw values stored', e.actual_outcome.key_read_values, { kr_002_1: 0.62, kr_002_2: 0.74 });
  s.eq('recorded by the signed-in person until a name is set', e.actual_outcome.recorded_by, s.c.D.me.name);
  s.eq('nothing re-posted (values unchanged)', doc().kpiUpdates.length, before);
  s.ok(hasToast('Outcome recorded.'), 'toast');
  s.eq('container kept, both trees', bagOf(OBJ).trees.map((x) => x.tid), [C7, XO]);
  s.eq('tree 2 has no current step left', card(XO, 'exp_003'), null);
  s.clean('recorder');
});

s.step('Recorder posts only new linked values; Unanticipated when nothing matches; recorded by', () => {
  fresh(); goExp();
  s.click('Logic tree settings');
  s.type('~Your name (for the audit log)', 'Toru Hayashi');
  s.click('Save name');
  s.ok(hasToast('Name saved. It is used for “recorded by” and the audit log.'), 'name saved');
  const before = doc().kpiUpdates.filter((u) => u.kpiId === XKPI).length;
  s.click('Conclude…', { within: 'card-' + XO + '-exp_002' });
  s.type('Measured H₂ in O₂', '1.4');   /* the KPI's resolved name (audit A2) */
  let R = ST().rec;
  s.eq('nothing matches: Unanticipated is picked', [R.concl.head, R.results.filter((x) => x.on).map((x) => x.id)], ['Matched: Over the limit when fresh', ['res_002c']]);
  s.type('Measured Crossover after a 100 h hold', '0.74');
  s.check('~Unanticipated', true, { within: 'rp-other' });
  s.click('Record outcome');
  const e = treeOf(OBJ, XO).experiments.exp_002;
  s.eq('sentinel outcome recorded by the editor', [e.actual_outcome.result_id, e.actual_outcome.recorded_by], ['other', 'Toru Hayashi']);
  const ups = doc().kpiUpdates.filter((u) => u.kpiId === XKPI);
  s.eq('one new KPI reading', [ups.length, ups[ups.length - 1].value, ups[ups.length - 1].note], [before + 1, 1.4, 'exp EXP-2']);
  s.ok(hasToast('Outcome recorded. 1 KPI reading posted to the objective.'), 'toast with count');
  s.clean('recorder posts');
});

s.step('Recorder: Cancel and Close keep everything; no key reads and no results', () => {
  fresh(); goExp();
  s.click('Conclude…', { within: 'card-' + XO + '-exp_002' });
  s.click('Cancel');
  s.eq('cancelled', [sheetKind(), treeOf(OBJ, XO).experiments.exp_002.actual_outcome], ['', null]);
  s.click('Conclude…', { within: 'card-' + XO + '-exp_002' });
  s.click('Close');
  s.eq('closed', sheetKind(), '');
  s.c.openSheet('step.rec', { tid: XO, expId: 'nope' }, {}); s.render();
  s.expect('This experiment no longer exists.');
  s.c.closeAllSheets(); s.render();
  s.clean('recorder cancel');
});

s.step('Connect data from the recorder: the recorder stays open and takes the imported value', () => {
  fresh(); goExp();
  s.click('Conclude…', { within: 'card-' + XO + '-exp_002' });
  s.click('Connect data', { within: 'Editor' });
  s.flush(1000);
  s.eq('pushed over the recorder', s.c.state.sheets.map((x) => x.kind), ['step.rec', 'kpi.connect']);
  const cd = s.vals.kpi.cd;
  const smp = cd.samples[0]; smp.toggle(); s.flush(0);
  const row = s.vals.kpi.cd.samples[0].unitList[0].rows[0];
  row.toggle({ target: { checked: true } }); s.flush(0);
  const row2 = s.vals.kpi.cd.samples[0].unitList[0].rows[0];
  row2.onTarget({ target: { value: 'kr_002_2' } }); s.flush(0);
  s.click(s.vals.kpi.cd.applyLabel);
  const ex = treeOf(OBJ, XO).experiments.exp_002;
  const v = ex.key_read_readings.kr_002_2;
  s.eq('a single-valued key read keeps one reading', v.length, 1);
  s.eq('back on the recorder', sheetKind(), 'step.rec');
  s.eq('the recorder shows the imported value', ST().rec.krs[1].v, String(v[0].v));
  s.click('Cancel');
  s.clean('recorder connect');
});

s.step('Connect data for an experiment (KPI sheet in record mode): remove and re-target', () => {
  fresh(); goExp();
  const before = doc().kpiUpdates.filter((u) => u.kpiId === CV && u.src).length;
  s.click('Connect data', { within: 'card-' + C7 + '-exp_002' });
  s.flush(1000);
  s.eq('KPI connect sheet', [sheetKind(), s.c.sheet().data.title, s.c.sheet().data.label], ['kpi.connect', 'Connect data: fill key reads', 'EXP-2 Gasket compression check on cells 6 to 8']);
  s.eq('what each key read has now, against what the experiment asks', [s.vals.kpi.cd.kpisHead, s.vals.kpi.cd.kpis.map((k) => [k.name, k.crit, k.now, k.how, k.none])], ['What these key reads have now',
    [['Cell voltage at 2 A/cm²', '≤ 1.85 V', '1.825 V', 'Average of 4 of 10 samples', false], ['Cell 7 deviation from stack mean', '≤ 15 mV', '12 mV', 'Average of 1 of 3 samples', true], ['Gasket thickness spread', '≤ 0.02 mm', 'Not measured', '', true]]]);
  s.check('Keep V @ 2 A/cm² from TS10-B2-C04', false);
  s.click('Apply changes');
  s.eq('reading removed from the KPI', doc().kpiUpdates.filter((u) => u.kpiId === CV && u.src).length, before - 1);
  s.eq('cell now from 3 samples', krRow(C7, 'exp_002', 'kr_002_1').chip, 'From 3 samples');
  s.eq('container kept', bagOf(OBJ).trees.length, 2);
  s.clean('connect linked');
});

s.step('Connect data from the recorder refreshes its values; unlinked imports are stored on the experiment', () => {
  fresh();
  openObj('DIV-FC', 'OBJ-FC-2026Q4-02');
  goExp();
  const T = 't_main';
  s.eq('a legacy single tree is read as one tree', [ST().trees.map((t) => t.name), ST().hasTrees], [['Main'], true]);
  const c = card(T, 'exp_002');
  s.eq('imported unlinked readings', [krRow(T, 'exp_002', 'kr_002_1').val, krRow(T, 'exp_002', 'kr_002_1').sub, krRow(T, 'exp_002', 'kr_002_1').chip], ['30.5', 'average, 2 of 3', 'From 2 samples']);
  s.ok(c.concludeOff, 'not ready');
  s.click('Connect data', { within: 'card-' + T + '-exp_002' });
  s.flush(1000);
  s.eq('its own two, stored on the experiment', s.vals.kpi.cd.kpis.map((k) => [k.how, k.rows.map((r) => r.name)])[0], ['Average of 2 of 3 samples', ['HP6-AST-01', 'HP6-AST-02']]);
  s.check('Keep Average ECSA from HP6-AST-02', false);
  s.click('Apply changes');
  const ex = treeOf('OBJ-FC-2026Q4-02', 't_main').experiments.exp_002;
  s.eq('removed from the experiment', ex.key_read_readings.kr_002_1.map((x) => x.v), [31.2]);
  s.eq('a legacy tree is written back as a container', [bagOf('OBJ-FC-2026Q4-02').schema, bagOf('OBJ-FC-2026Q4-02').trees.length, bagOf('OBJ-FC-2026Q4-02').trees[0].tid], [2, 1, 't_main']);
  s.ok(hasToast('1 removed.'), 'toast');
  /* import the third cell's 30k ECSA into the unlinked statistical key read (the KPI sheet, driven by its view model) */
  s.click('Connect data', { within: 'card-' + T + '-exp_002' });
  s.flush(1000);
  s.vals.kpi.cd.onName({ target: { value: 'HP6-AST-03' } }); s.flush(0);
  const smp = s.vals.kpi.cd.samples.find((x) => x.name === 'HP6-AST-03');
  s.ok(!!smp, 'HP6-AST-03 offered');
  smp.toggle(); s.flush(0);
  const u30 = s.vals.kpi.cd.samples.find((x) => x.name === 'HP6-AST-03').unitList.find((u) => /30k/.test(u.run + ' ' + u.cond) && /ecsa/i.test(u.analysis));
  const rowv = u30 && u30.rows.find((r) => r.key === 'Average ECSA');
  s.ok(!!rowv, 'its 30k ECSA value');
  rowv.toggle({ target: { checked: true } }); s.flush(0);
  s.click(s.vals.kpi.cd.applyLabel);
  const ex2 = treeOf('OBJ-FC-2026Q4-02', 't_main').experiments.exp_002;
  const last = ex2.key_read_readings.kr_002_1[ex2.key_read_readings.kr_002_1.length - 1];
  s.ok(last && last.v === 33.9 && last.src && last.src.sample === 'HP6-AST-03' && last.src.portal === 'analysis' && /^b/.test(last.batch || ''), 'stored on the experiment with its source and batch');
  s.ok(hasToast('1 reading added.'), 'import toast');
  s.eq('cell value follows the latest batch', krRow(T, 'exp_002', 'kr_002_1').sub, 'average, 1 of 3');
  /* the same cell analyzed again since (December 23): the value here comes up to date, never a second one */
  const run = s.c.D.analysis.runs.find((r) => r.job_id === last.src.job_id), n0 = ex2.key_read_readings.kr_002_1.length;
  run.job_id = 'job-again-ast3'; run.Data.forEach((u) => { if (u.key_values && u.key_values['Average ECSA'] === 33.9) u.key_values['Average ECSA'] = 34.4; });
  s.c.D.version = (s.c.D.version || 0) + 1; s.render();
  s.click('Connect data', { within: 'card-' + T + '-exp_002' }); s.flush(1000);
  s.eq('still connected, and told apart', [].concat(...s.vals.kpi.cd.kpis.map((k) => k.rows)).filter((r) => r.name === 'HP6-AST-03').map((r) => r.hasAgain), [true]);
  s.vals.kpi.cd.onName({ target: { value: 'HP6-AST-03' } }); s.flush(0);
  s.vals.kpi.cd.samples.find((x) => x.name === 'HP6-AST-03').toggle(); s.flush(0);
  s.vals.kpi.cd.samples.find((x) => x.name === 'HP6-AST-03').unitList.find((u) => /30k/.test(u.run + ' ' + u.cond) && /ecsa/i.test(u.analysis)).rows.find((r) => r.key === 'Average ECSA').toggle({ target: { checked: true } }); s.flush(0);
  s.click(s.vals.kpi.cd.applyLabel);
  const ex3 = treeOf('OBJ-FC-2026Q4-02', 't_main').experiments.exp_002.key_read_readings.kr_002_1, l3 = ex3[ex3.length - 1];
  s.eq('brought up to date in place', [ex3.length, l3.v, l3.src.job_id, l3.batch === last.batch], [n0, 34.4, 'job-again-ast3', true]);
  s.ok(hasToast('1 brought up to date.'), 'its toast');
  s.clean('connect unlinked');
});

s.step('Logic-tree manager: rename, reorder, open, delete with impact; New tree', () => {
  fresh(); goExp();
  s.click('Manage trees');
  s.eq('manager', sheetKind(), 'step.trees');
  let M = ST().mgr;
  s.eq('rows', M.rows.map((r) => [r.name, r.meta, r.isActive, r.canDel]), [['Cell 7 voltage outlier', '4 experiments, 0–2 next steps', true, true], ['Crossover margin at 30 bar', '3 experiments, 0–1 next steps', false, true]]);
  s.eq('footer', M.count, '2 trees, 7 experiments');
  s.type('Tree name', 'Crossover margin', { nth: 1 });
  keyIn('Tree name', 'Enter', { nth: 1 });
  s.eq('renamed in its slot', bagOf(OBJ).trees.map((t) => t.name), ['Cell 7 voltage outlier', 'Crossover margin']);
  s.ok(hasToast('Logic tree renamed.'), 'rename toast');
  s.type('Tree name', '  ', { nth: 0 });
  blurIn('Tree name', { nth: 0 });
  s.eq('blank name kept the old one', bagOf(OBJ).trees[0].name, 'Cell 7 voltage outlier');
  s.type('Tree name', 'zz', { nth: 0 });
  keyIn('Tree name', 'Escape', { nth: 0 });
  s.eq('Escape drops the typing, manager stays', [bagOf(OBJ).trees[0].name, sheetKind()], ['Cell 7 voltage outlier', 'step.trees']);
  s.click('Move Crossover margin up');
  s.eq('reordered', bagOf(OBJ).trees.map((t) => t.tid), [XO, C7]);
  s.click('Move Crossover margin down');
  s.eq('back', bagOf(OBJ).trees.map((t) => t.tid), [C7, XO]);
  s.click('Open');
  s.eq('made active', bagOf(OBJ).activeTid, XO);
  s.click('Delete', { nth: 1 });
  s.expect('Its 3 experiments are deleted with it.');
  s.expect('1 KPI reading on the KPIs it links to stay where they are');
  s.click('Delete tree');
  s.eq('deleted, active falls back', [bagOf(OBJ).trees.map((t) => t.tid), bagOf(OBJ).activeTid], [[C7], C7]);
  M = ST().mgr;
  s.eq('the last tree cannot be deleted', M.rows[0].canDel, false);
  s.click('Done');
  s.eq('closed', sheetKind(), '');
  s.click('Manage trees'); s.click('Close');
  s.eq('close button', sheetKind(), '');
  s.click('New tree');
  s.type('Name', 'Membrane crossover');
  s.click('Create tree');
  s.eq('created and active', [bagOf(OBJ).trees.map((t) => t.name), bagOf(OBJ).activeTid === bagOf(OBJ).trees[1].tid], [['Cell 7 voltage outlier', 'Membrane crossover'], true]);
  s.ok(hasToast('Logic tree created.'), 'create toast');
  s.eq('a new tree is empty', Object.keys(bagOf(OBJ).trees[1].experiments), []);
  s.eq('its block says so', ST().blocks[1].emptyText, 'No current experiment on this tree. Conclude the prior step, or add experiments below.');
  s.click('~Cell 7 voltage outlier', { within: 'Logic trees', tag: 'button' });
  s.eq('header switches the active tree', bagOf(OBJ).activeTid, C7);
  s.clean('manager');
});

s.step('New tree is offered with no tree at all; the writer starts the tree', () => {
  fresh();
  openObj('DIV-EL', 'OBJ-EL-2026Q4-02');
  goExp();
  s.ok(!bagOf('OBJ-EL-2026Q4-02'), 'no tree stored');
  s.ok(s.has('New tree'), 'New tree visible');
  s.eq('empty states', [ST().blocks[0].emptyText, EV().ol.empty, EV().g.empty], ['No current experiment on the active branch. Conclude the prior step, or add experiments below.', true, true]);
  s.click('Add experiment…');
  s.eq('the writer opens at the plan: nothing to follow yet', [sheetKind(), EV().wr.s1, EV().wr.sub, EV().wr.hasBack], ['etb.write', true, 'It starts the tree', false]);
  s.ok(!bagOf('OBJ-EL-2026Q4-02'), 'nothing stored while writing');
  s.type('Name', 'First light map');
  s.click('key:etb.wNext');
  s.click('key:etb.wAddRead');
  s.type('~Key read 1, its name', 'Cell spread'); s.type('Pass value', '20'); s.type('Unit', 'mV');
  s.click('key:etb.wNext');
  s.eq('every mix of hits and misses', EV().wr.rows.map((r) => r.cells.map((c) => c.text).join()), ['Hit', 'Miss']);
  s.type(/^Result name/, 'Even', { nth: 0 }); s.type(/^Result name/, 'One outlier', { nth: 1 });
  s.click('key:etb.wNext');
  s.click('It ends', { within: 'wn-' + s.c.sheet().d.w.rows[0].id });
  s.click('key:etb.wNext');
  const b = bagOf('OBJ-EL-2026Q4-02');
  s.eq('container with Main', [b.schema, b.trees.length, b.trees[0].tid, b.trees[0].name], [2, 1, 't_main', 'Main']);
  const t = b.trees[0], e = t.experiments.exp_001;
  s.eq('the first experiment is the root', [t.root_experiment_id, e.code, e.name, e.possible_results.map((r) => r.label)], ['exp_001', 'EXP-1', 'First light map', ['Even', 'One outlier']]);
  s.eq('written in one change, then closed', [sheetKind(), lastToast()], ['', 'EXP-1 added.']);
  s.clean('first tree');
});

s.step('Editor views: status line, Outline, Graph, Waterfall, JSON, Tests', () => {
  fresh(); goExp();
  const st = EV().st;
  s.eq('status line', [st.title, st.count, st.reach, st.outcome, st.issues], ['Cell 7 voltage outlier', '4 experiments', '2 active, 2 pending, 0 not pursued', 'Plan in progress', 'No errors, 3 warnings']);
  s.click('~3 warnings: view');
  s.eq('issues sheet', sheetKind(), 'etb.issues');
  s.ok(EV().iss.groups.length === 1 && EV().iss.groups[0].rows.every((r) => r.rule === 'Rule 6'), 'three rule-6 warnings');
  s.click('Open EXP-1·R1', { nth: 0 });
  s.eq('issue opens the sheet', [sheetKind(), s.c.sheet().data.expId], ['etb.exp', 'exp_004']);
  s.c.closeAllSheets(); s.render();
  s.click('~3 warnings: view');
  s.click('Close');
  /* Outline */
  s.click('Outline');
  const ol = EV().ol;
  s.eq('decision history', ol.story.map((x) => [x.code, x.result]), [['EXP-1', 'Outlier confirmed'], ['EXP-2', 'Awaiting result']]);
  s.eq('accomplishments', ol.accSum, '0 cleared, 2 would clear');
  s.click('~Stage-gate accomplishments');
  s.ok(EV().ol.accOpen, 'accomplishments open');
  s.expect('Would be cleared by EXP-2, Compression was the cause');
  s.ok(ol.items.some((i) => i.isNode && i.code === 'EXP-1·R1' && i.repeatOf === 'Repeat of EXP-1'), 'repeat tag');
  s.ok(ol.items.some((i) => i.isResult && i.label === 'Voltage tap fault' && i.crit[0].text === 'Cell 7 deviation from stack mean > 80 mV'), 'manual criterion text');
  s.eq('what is left to check, by experiment', ol.items.filter((i) => i.isNode).map((i) => [i.code, i.hasCheck ? i.checkText : '', i.toWrite]), [['EXP-1', '1 to check', false], ['EXP-2', '1 to check', false], ['EXP-3', '1 to check', false], ['EXP-1·R1', '1 to check', false]]);
  s.ok(ol.items.filter((i) => i.isResult && i.next.isNone).length === 3 && s.see('Not decided yet') && !s.see('No next step defined'), 'a result with nothing after it is not decided, not an error');
  s.click('~EXP-1 Outlier confirmed', { within: 'Decision history' });
  s.eq('a concluded step opens read-only', sheetKind(), 'etb.detail');
  s.c.closeAllSheets(); s.render();
  s.click('~EXP-3', { within: 'ol-exp_003' });
  s.eq('a planned step opens its sheet', sheetKind(), 'etb.exp');
  s.c.closeAllSheets(); s.render();
  /* Graph */
  s.click('Graph');
  const z0 = EV().g.zoomText;
  s.click('Zoom in');
  s.ok(EV().g.zoomText !== z0, 'zoomed in');
  s.click('Zoom out'); s.click('Zoom out');
  s.click('Fit');
  s.eq('fit restores', EV().g.zoomText, z0);
  const nodeLbl = '~EXP-3 Swap the cell 7 MEA and retest';
  const n = s.find(nodeLbl, { handler: 'onPointerDown', tag: 'button' });
  s.fire(n, 'onPointerDown', { clientX: 100, clientY: 100 });
  s.fire(s.find(nodeLbl, { handler: 'onPointerMove', tag: 'button' }), 'onPointerMove', { clientX: 160, clientY: 130 });
  s.fire(s.find(nodeLbl, { handler: 'onPointerUp', tag: 'button' }), 'onPointerUp', { clientX: 160, clientY: 130 });
  s.ok(Object.keys(s.c.state.etb_off[OBJ + '|' + C7] || {}).includes('exp_003'), 'dragged node keeps its offset');
  s.click(nodeLbl);
  s.eq('the click that ends a drag does not open', sheetKind(), '');
  s.click('Re-layout');
  s.ok(!s.c.state.etb_off[OBJ + '|' + C7], 're-layout clears the offsets');
  s.click(nodeLbl);
  s.eq('a click opens it', [sheetKind(), s.c.sheet().data.expId], ['etb.exp', 'exp_003']);
  s.c.closeAllSheets(); s.render();
  s.eq('badges: what is left to check', EV().g.nodes.filter((x) => x.hasCheck).map((x) => x.code + ': ' + x.checkText), ['EXP-1: 1 to check', 'EXP-2: 1 to check', 'EXP-3: 1 to check', 'EXP-1·R1: 1 to check']);
  s.ok(/, 1 to check$/.test(s.find(nodeLbl, { tag: 'button' }).attrs['aria-label']), 'the badge is in the node’s name');
  s.click('Result Compression was the cause, clears a stage-gate');
  s.eq('a result pill opens the sheet at its row', [sheetKind(), s.c.sheet().data.expId, s.c.sheet().d.hl, EV().exp.rows.filter((r) => / hl/.test(r.cls)).map((r) => r.label.v)], ['etb.exp', 'exp_002', 'res_002a', ['Compression was the cause']]);
  s.ok(!s.c.sheetDirty(s.c.sheet()), 'a picked-out row is not an unsaved change');
  s.c.closeAllSheets(); s.render();
  const nd = EV().g.nodes.filter((x) => x.isOpenBtn);
  s.eq('Not decided, dashed, where a result has nothing after it', [nd.length, nd[0].text, / k-nonext /.test(nd[0].cls + ' ')], [3, 'Not decided', true]);
  s.click('~Not decided: what happens after this result', { nth: 0 });
  s.eq('it opens that row’s Leads to', [sheetKind(), s.c.sheet().data.expId, s.c.sheet().d.hl, s.c.state.menu], ['etb.exp', 'exp_004', 'exp_004_r1', 'etb.lead:exp_004:exp_004_r1']);
  s.ok(EV().exp.rows[0].lead.open && EV().exp.menuOpen, 'menu open, the sheet’s own scrim there');
  s.click((el) => /\betb-mscrim\b/.test(String(el.attrs.class || '')));
  s.eq('a click beside the menu closes it, the sheet stays', [s.c.state.menu, sheetKind()], ['', 'etb.exp']);
  s.c.closeAllSheets(); s.render();
  s.expect('A gap or an overlap in its results');
  /* Waterfall */
  s.click('Waterfall');
  const wf = EV().wf;
  s.ok(wf.rows.filter((r) => r.isExp).length === 4 && wf.rows.some((r) => r.isTerm), 'bars and terminal pills');
  s.ok(wf.rows.some((r) => r.isExp && r.dates === 'Projected'), 'projected bars');
  s.click('~Open EXP-2 Gasket');
  s.eq('a bar opens the sheet', [sheetKind(), s.c.sheet().data.expId], ['etb.exp', 'exp_002']);
  s.c.closeAllSheets(); s.render();
  s.fire(s.find('~Open EXP-3', { handler: 'onKeyDown' }), 'onKeyDown', { key: 'Enter' });
  s.eq('Enter on a bar opens it', s.c.sheet().data.expId, 'exp_003');
  s.c.closeAllSheets(); s.render();
  /* JSON */
  s.click('JSON');
  s.ok(EV().js.text.indexOf('"tree_id": "tree_el_cell7_2026"') > 0, 'raw model shown');
  s.type('Raw model', '{ bad');
  s.click('Format');
  s.ok(/^Invalid JSON: /.test(EV().js.msg), 'format reports invalid JSON');
  s.click('Validate');
  s.ok(/^JSON parse error: /.test(EV().js.issues[0].text), 'validate reports the parse error');
  s.click('Apply changes');
  s.ok(/^JSON parse error: /.test(EV().js.issues[0].text), 'apply refuses');
  s.type('Raw model', '{"title":"x"}');
  s.click('Apply changes');
  s.eq('apply needs an experiments map', EV().js.issues[0].text, 'The document must be an object with an “experiments” map.');
  s.click('Revert');
  s.click('Format');
  s.eq('formatted', EV().js.msg, 'Formatted.');
  s.click('Validate');
  s.eq('validate lists the rule numbers', EV().js.issues.map((i) => i.text.slice(0, 7)), ['Rule 6:', 'Rule 6:', 'Rule 6:']);
  const v = JSON.parse(EV().js.text); v.title = 'Cell 7 outlier hunt'; v.tid = 'hijack'; v.name = 'Cell 7 outlier hunt';
  s.type('Raw model', JSON.stringify(v));
  s.click('Apply changes');
  const b = bagOf(OBJ);
  s.eq('applied in its own slot, tid kept', [b.trees.length, b.trees[0].tid, b.trees[0].title, b.trees[1].tid], [2, C7, 'Cell 7 outlier hunt', XO]);
  s.ok(hasToast('Logic tree JSON applied.'), 'apply toast');
  s.click('Copy JSON');
  s.ok(hasToast('Logic tree JSON copied to the clipboard.'), 'copy toast');
  { const real = global.window.navigator.clipboard.writeText; global.window.navigator.clipboard.writeText = () => ({ then(ok, no) { if (no) no(new Error('Write permission denied.')); return this; } });
    s.click('Copy JSON');
    s.ok(hasToast('Copy didn’t work here. Select the text and copy it instead.'), 'a refused copy says so');
    global.window.navigator.clipboard.writeText = real; }
  /* Tests */
  s.click('Tests');
  s.click('Run tests');
  s.ok(/^(\d+) of \1 passed$/.test(EV().ts.summary), 'every in-page test passes: ' + EV().ts.summary);
  s.clean('views');
});

s.step('Toolbar: Add experiment… opens the writer; Reload, Save keep every tree (today’s Save dropped the others)', () => {
  fresh(); goExp();
  s.click('Add experiment…');
  const W = EV().wr;
  s.eq('the writer asks which result it follows', [sheetKind(), W.s0, W.title, W.sub, W.picks[0].code], ['etb.write', true, 'New experiment', 'Choose where it starts', 'EXP-1·R1']);
  s.eq('results not decided yet first', W.picks[0].res.map((r) => r.now), ['Not decided yet', 'Not decided yet', 'Not decided yet']);
  s.click('Close');
  s.eq('nothing written: it closes without asking', [sheetKind(), Object.keys(treeOf(OBJ, C7).experiments).length], ['', 4]);
  s.click('Save', { within: 'Experiment logic tree' });
  s.ok(toasts().some((x) => /^Saved at \d/.test(x)), 'saved');
  s.eq('both trees still there', bagOf(OBJ).trees.map((x) => x.tid), [C7, XO]);
  s.ok(/Stored in EXEC-DIV-EL, saved /.test(EV().st.stored), 'status line says where and when');
  s.click('Reload');
  s.ok(hasToast(/^Loaded at .* for OBJ-EL-2026Q4-01\.$/), 'reload toast');
  s.ok(/, loaded /.test(EV().st.stored), 'loaded time');
  s.c.setState({ sim: Object.assign({}, s.c.state.sim, { offline: true }) }); s.render();
  s.click('Save', { within: 'Experiment logic tree' });
  s.ok(hasToast('You are offline. Changes stay here and save when the connection returns.'), 'offline save');
  s.c.setState({ sim: Object.assign({}, s.c.state.sim, { offline: false }) }); s.render();
  s.clean('toolbar');
});

s.step('Sheet: the plan, key reads, KPI picker with its target, pass conditions incl. between, statistic, unlink', () => {
  fresh(); goExp();
  s.click('~EXP-3 Swap the cell 7 MEA and retest', { within: 'Logic tree graph' });
  const live = () => treeOf(OBJ, C7).experiments.exp_003;
  s.eq('header: status, where it starts, saved as you go', [EV().exp.title, EV().exp.statusW, EV().exp.afterText, EV().exp.savedText], ['EXP-3 Swap the cell 7 MEA and retest', 'Planned', 'EXP-2 › Cell 7 MEA is the problem', 'Saved as you go']);
  s.ok(!s.has('Code') && !s.has('Status', { tag: 'select' }), 'no code or status field: status follows the data');
  s.type('Name', 'Swap the MEA'); blurIn('Name');
  s.eq('name on blur', live().name, 'Swap the MEA');
  s.type('Name', 'Swap the MEA, lot 2611'); keyIn('Name', 'Enter');
  s.eq('name on Enter', live().name, 'Swap the MEA, lot 2611');
  s.type('Name', 'zzz'); keyIn('Name', 'Escape');
  s.eq('Escape drops the typing', [live().name, sheetKind()], ['Swap the MEA, lot 2611', '']);
  s.click('~EXP-3 Swap the MEA, lot 2611', { within: 'Logic tree graph' });
  s.type('~Hypothesis', 'New hypothesis'); keyIn('~Hypothesis', 'Enter');
  s.eq('Enter does not commit a multi-line field', live().hypothesis, 'A replacement MEA from a different lot brings cell 7 within 15 mV of the mean.');
  blurIn('~Hypothesis');
  s.type('~What you vary', 'MEA lot 2611'); keyIn('~What you vary', 'Enter');
  s.type('~What you vary', 'MEA lot 2611'); blurIn('~What you vary');
  s.type('~How you test', 'Swap and rerun'); keyIn('~How you test', 'Enter'); blurIn('~How you test');
  s.eq('text fields', [live().hypothesis, live().toggle, live().test], ['New hypothesis', 'MEA lot 2611', 'Swap and rerun']);
  /* key reads */
  const nK = live().key_reads.length;
  s.click('Add key read');
  const kid = live().key_reads[nK].id;
  s.type('Key read name', 'Cell 7 HFR', { nth: nK }); keyIn('Key read name', 'Enter', { nth: nK });
  s.type('Key read name', 'Cell 7 HFR', { nth: nK }); blurIn('Key read name', { nth: nK });
  s.type('Unit', 'mΩ', { nth: nK }); blurIn('Unit', { nth: nK });
  s.type('Unit', 'mΩ', { nth: nK }); keyIn('Unit', 'Enter', { nth: nK });
  s.eq('custom key read', [live().key_reads[nK].name, live().key_reads[nK].unit], ['Cell 7 HFR', 'mΩ']);
  s.eq('a new key read is Any in every result', EV().exp.rows.map((r) => r.cells[nK].text), EV().exp.rows.map(() => 'Any'));
  s.type('Pass when', 'range', { nth: nK });
  s.type('Pass value', '41', { nth: nK }); blurIn('Pass value', { nth: nK });
  s.type('Pass value', '40', { nth: nK }); keyIn('Pass value', 'Enter', { nth: nK });
  const hiAt = EV().exp.reads.slice(0, nK).filter((k) => k.isRange).length;
  s.type('Upper pass value', '55', { nth: hiAt }); keyIn('Upper pass value', 'Enter', { nth: hiAt });
  s.eq('between', [live().key_reads[nK].direction, live().key_reads[nK].critical_value, live().key_reads[nK].critical_value_hi], ['range', '40', '55']);
  s.type('Upper pass value', '56', { nth: hiAt }); blurIn('Upper pass value', { nth: hiAt });
  s.eq('high bound on blur', live().key_reads[nK].critical_value_hi, '56');
  const stAt = EV().exp.reads.slice(0, nK).filter((k) => !k.statRo).length;
  s.type('Statistic', 'median', { nth: stAt });
  s.type('Expected reads', '4'); keyIn('Expected reads', 'Enter');
  s.eq('statistic', [live().key_reads[nK].statistic, live().key_reads[nK].readCount], ['median', 4]);
  s.type('Expected reads', 'x'); blurIn('Expected reads');
  s.eq('a bad count clears it', live().key_reads[nK].readCount, null);
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 HFR/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.ok(live().possible_results[0].criteria.some((c) => c.key_read_id === kid && c.status === 'hit'), 'a cell on the new key read');
  s.click('Remove the key read Cell 7 HFR');
  s.click('Remove key read', { within: 'Remove the key read “Cell 7 HFR”?' });
  s.ok(!live().key_reads.some((k) => k.id === kid) && !live().possible_results.some((r) => (r.criteria || []).some((c) => c.key_read_id === kid || c.key_read_id == null)), 'removed after confirming, its cells with it');
  s.click('Link a KPI');
  const P = EV().exp.pick;
  s.eq('picker opens inside the sheet', [EV().exp.kpiOpen, sheetKind(), P.groups.map((g) => g.label)], [true, 'etb.exp', ['Key results', 'Stage-gates']]);
  s.eq('rows follow the KPI', [P.groups[0].rows[0].name, P.groups[0].rows[0].unit, P.groups[0].rows[0].label.slice(0, 14)], ['Cell voltage at 2 A/cm²', '(V)', 'Key result 1: ']);
  s.ok(!s.c.sheetDirty(s.c.sheet()), 'an open picker is not an unsaved change');
  s.click('Cancel', { within: 'Link a key read to a KPI' });
  s.ok(!EV().exp.kpiOpen, 'Cancel closes it');
  s.click('Link a KPI');
  s.click('~Cell voltage at 2 A/cm²', { tag: 'button', within: 'Link a key read to a KPI' });
  const lk = live().key_reads[live().key_reads.length - 1];
  const kpi = pool().find((k) => k.id === CV);
  s.eq('linked key read, its pass value the KPI’s target', [lk.source_kpi_gid, lk.name, lk.unit, lk.direction, lk.critical_value, sheetKind(), EV().exp.kpiOpen], [CV, 'Cell voltage at 2 A/cm²', 'V', '<=', String(RD.effTarget(kpi, pool())), 'etb.exp', false]);
  s.ok(hasToast('Key read linked to Cell voltage at 2 A/cm².'), 'toast');
  s.ok(EV().exp.reads.some((k) => k.linked && k.tag === 'Linked to KR1' && k.statRo), 'linked tag, statistic inherited');
  s.click('Unlink', { nth: EV().exp.reads.filter((k) => k.canUnlink).length - 1 });
  const ul = live().key_reads[live().key_reads.length - 1];
  s.eq('unlinked: it keeps the name and unit', [ul.source_kpi_gid, ul.name, ul.unit], [undefined, 'Cell voltage at 2 A/cm²', 'V']);
  s.clean('sheet fields');
});

s.step('Sheet: the results table, cells, gaps and overlaps with their fixes, Leads to, gate flags, amend', () => {
  fresh(); goExp();
  s.click('~EXP-2 Gasket compression check on cells 6 to 8', { within: 'Logic tree graph' });
  const live = () => treeOf(OBJ, C7).experiments.exp_002;
  const R = (id) => live().possible_results.find((r) => r.id === id);
  s.eq('heads: the key reads', EV().exp.heads.map((h) => h.name + ' ' + h.crit), ['Cell voltage ≤ 1.85 V', 'Cell 7 deviation ≤ 15 mV', 'Gasket thickness spread ≤ 0.02 mm']);
  s.eq('rows', EV().exp.rows.map((r) => r.label.v + ': ' + r.cells.map((c) => c.text).join(', ')), ['Compression was the cause: Any, Hit, Hit', 'Cell 7 MEA is the problem: Any, Miss, Hit', 'Both still out of spec: Any, Miss, Miss']);
  s.type('Result name: Compression was the cause', 'Compression fixed it'); blurIn('Result name: Compression was the cause');
  s.type('Result name: Compression fixed it', 'Compression caused it'); keyIn('Result name: Compression fixed it', 'Enter');
  s.eq('label', R('res_002a').label, 'Compression caused it');
  s.type('What it would mean', 'Lock the gasket tolerance.', { nth: 0 }); keyIn('What it would mean', 'Enter', { nth: 0 }); blurIn('What it would mean', { nth: 0 });
  s.eq('conclusion (not complete yet)', R('res_002a').conclusion, 'Lock the gasket tolerance.');
  /* a cell: Hit, Miss, Any, and back */
  const cellA = () => s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell voltage: /.test(String(el.attrs['aria-label'] || '')));
  s.fire(cellA(), 'onClick');
  s.eq('Any to Hit', R('res_002a').criteria.find((c) => c.key_read_id === 'kr_002_1').status, 'hit');
  s.fire(cellA(), 'onClick');
  s.eq('Hit to Miss', R('res_002a').criteria.find((c) => c.key_read_id === 'kr_002_1').status, 'miss');
  s.fire(cellA(), 'onClick');
  s.ok(!R('res_002a').criteria.some((c) => c.key_read_id === 'kr_002_1'), 'Miss to Any: no criterion');
  /* the gap: leave it, undo, then add a result for it */
  s.eq('the gap', EV().exp.notes.map((n) => n.b + ' ' + n.t), ['3 of 4 outcomes have a result. Cell 7 deviation within 15 mV with gasket thickness spread over 0.02 mm has none, so if it happens the step can only be recorded as unanticipated.']);
  s.click('Leave it');
  s.eq('left as it is, kept on the experiment', [live().left_outcomes.length, EV().exp.left.map((l) => l.t), EV().exp.notes.length], [1, ['Left as unanticipated: Cell 7 deviation within 15 mV with gasket thickness spread over 0.02 mm.'], 0]);
  s.eq('the badge goes', EV().g.nodes.find((x) => x.code === 'EXP-2').hasCheck, false);
  s.click('Undo');
  s.eq('back on the list', [(live().left_outcomes || []).length, EV().exp.notes.length], [0, 1]);
  s.click('Add a result for it');
  const nr = live().possible_results[3];
  s.eq('a result for the gap, picked out', [nr.criteria.map((c) => c.key_read_id + ':' + c.status), s.c.sheet().d.hl, EV().exp.notes.map((n) => n.b)], [['kr_002_2:hit', 'kr_002_3:miss'], nr.id, ['All 4 outcomes have one result each.']]);
  s.ok(!s.c.sheetDirty(s.c.sheet()), 'saved as it goes: nothing to discard');
  s.click('Remove the result without a name');
  s.click('Remove result', { within: 'Remove the result “' + nr.id + '”?' });
  s.eq('result removed', live().possible_results.length, 3);
  s.click('Add result');
  s.eq('Add result starts at the gap', live().possible_results[3].criteria.map((c) => c.key_read_id + ':' + c.status), ['kr_002_2:hit', 'kr_002_3:miss']);
  /* a result that can never match: its condition lost its key read */
  s.c.mutate((D) => { const t = RD.etbTreesOf(D.docs[s.c.ctx.docKey].etbTrees[OBJ]).trees.find((x) => x.tid === C7); t.experiments.exp_002.possible_results[3].criteria.push({ key_read_id: 'kr_gone', status: 'hit' }); }); s.render();
  s.ok(EV().exp.notes.some((n) => / has a condition with no key read\.$/.test(n.b)) && EV().exp.rows[3].hasOrphans, 'flagged, on the row too');
  s.click('Remove the condition');
  s.ok(!live().possible_results[3].criteria.some((c) => c.key_read_id === 'kr_gone'), 'the lost condition removed');
  /* gate flags */
  s.click('Clears a stage-gate…', { nth: 0 });
  s.eq('an empty flag to fill in', R('res_002a').accomplishments.length, 2);
  s.type('The stage-gate it clears', 'SG-EL-2026Q4-01-1', { nth: 0 });
  s.eq('gate picked', R('res_002a').accomplishments[1].gate_id, 'SG-EL-2026Q4-01-1');
  s.click('Clears a stage-gate…', { nth: 0 });
  s.click(/^Stop Compression caused it clearing this stage-gate$/);
  s.eq('an empty flag removed', R('res_002a').accomplishments.length, 2);
  const gopts = EV().exp.rows[0].acc.find((a) => a.unset) ? null : EV().exp.rows[0].acc;
  s.ok(gopts && gopts.every((a) => /^Clears /.test(a.text)), 'flags read Clears <gate>');
  s.click(/^Stop Compression caused it clearing SG-/, { nth: 1 });
  s.eq('gate flag removed', R('res_002a').accomplishments.length, 1);
  /* Leads to */
  const leadOf = (i) => s.all((el) => el.attrs['data-help'] === 'etb.lead')[i];
  s.fire(leadOf(0), 'onClick');
  s.eq('the menu', [s.c.state.menu, EV().exp.rows[0].lead.items.filter((x) => x.item).map((x) => (x.code ? x.code + ' ' : '') + x.label + (x.sub ? ' (' + x.sub + ')' : ''))],
    ['etb.lead:exp_002:res_002a', ['New experiment… (made and linked)', 'EXP-1 Map cell voltages at first light', 'EXP-3 Swap the cell 7 MEA and retest (after EXP-2)', 'EXP-1·R1 Map cell voltages at first light (repeat) (after EXP-3)', 'Repeat EXP-2 (a linked copy)', 'Target achieved', 'Conduct FMEA', 'Halt', 'Not decided yet']]);
  s.ok(!s.c.sheetDirty(s.c.sheet()), 'an open menu is not an unsaved change');
  s.click('Halt', { tag: 'button', within: 'Leads to' });
  s.eq('an end', [R('res_002a').terminal.type, s.c.state.menu], ['halt', '']);
  s.fire(leadOf(0), 'onClick');
  s.click('~EXP-3 Swap the cell 7 MEA and retest', { tag: 'button', within: 'Leads to' });
  s.eq('one in the tree', [R('res_002a').next_experiment_ids, R('res_002a').terminal], [['exp_003'], null]);
  s.click('Open EXP-3', { nth: 0 });
  s.eq('open the next one, over this sheet', [s.c.sheet().data.expId, s.c.state.sheets.length], ['exp_003', 2]);
  s.click('key:etb.goAfter');
  s.eq('After EXP-2 › … opens that sheet at that row', [s.c.sheet().data.expId, s.c.sheet().d.hl], ['exp_002', 'res_002b']);
  s.c.closeAllSheets(); s.render();
  s.click('~EXP-2 Gasket compression check on cells 6 to 8', { within: 'Logic tree graph' });
  s.fire(leadOf(2), 'onClick');
  s.click('Repeat EXP-2 (a linked copy)');
  const rep = treeOf(OBJ, C7).experiments[R('res_002c').next_experiment_ids[0]];
  s.eq('a repeat as what follows', [rep.repeat_of, rep.code, lastToast()], ['exp_002', 'EXP-2·R1', 'EXP-2·R1 added after EXP-2 › Both still out of spec: a linked copy, its results not decided yet.']);
  s.fire(leadOf(2), 'onClick');
  s.click('Not decided yet', { tag: 'button', within: 'Leads to' });
  s.eq('not decided', [R('res_002c').next_experiment_ids, R('res_002c').terminal], [[], null]);
  /* the overlap on EXP-1, narrowed (it's complete: the change is in its history) */
  s.c.closeAllSheets(); s.render();
  s.click('~EXP-1 Map cell voltages at first light', { within: 'Logic tree graph' });
  s.click('Edit results');
  const e1 = () => treeOf(OBJ, C7).experiments.exp_001;
  s.eq('the overlap', EV().exp.notes.map((n) => n.b + ' ' + n.t), ['Two results can both match. Cell 7 deviation over 80 mV fits Outlier confirmed and Voltage tap fault. At Conclude you’d pick one.']);
  s.click('Leave it');
  s.eq('left', [e1().left_outcomes, EV().exp.left.map((l) => l.t)], [['o:res_001a|res_001c'], ['Left as it is: Outlier confirmed and Voltage tap fault can both match.']]);
  s.click('Undo');
  s.click('Make it 15 to 80 mV');
  const crit = e1().possible_results[0].criteria;
  s.eq('narrowed to a band', [crit.map((c) => c.op + ' ' + c.value), EV().exp.rows[0].cells[0].text, EV().exp.notes.map((n) => n.b)], [['> 15', '<= 80'], '15 to 80 mV', ['All 3 outcomes have one result each.']]);
  s.ok(/criteria$/.test(e1().audit_log[e1().audit_log.length - 1].field), 'in the history: it was complete');
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 deviation: 15 to 80 mV/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 deviation: Hit/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 deviation: Miss/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 deviation: Any/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.eq('a condition comes back after Any', e1().possible_results[0].criteria.map((c) => c.op + ' ' + c.value), ['> 15', '<= 80']);
  /* two results the same: make them one */
  s.fire(s.find((el) => el.attrs['data-help'] === 'etb.cell' && /^Cell 7 deviation: 15 to 80 mV/.test(String(el.attrs['aria-label'] || ''))), 'onClick');
  s.eq('two results alike, and 15 to 80 mV without one', [EV().exp.rows.map((r) => r.cells[0].text), EV().exp.notes.map((n) => n.acts.map((a) => a.label).join())], [['Hit', 'Hit', '> 80 mV'], ['Add a result for it,Leave it', 'Make them one result,Leave it']]);
  s.click('Make them one result');
  s.click('Make them one', { within: '~take both?' });
  s.eq('one result takes both', e1().possible_results.length, 2);
  /* amend a conclusion once complete */
  s.click('Amend', { nth: 0 });
  s.type('Conclusion', 'The cell is fine; the first read was noise.');
  s.click('Save amendment');
  s.expect('A reason is required.');
  s.type('Reason for the change', 'Second map agreed.');
  s.click('Save amendment');
  const au = e1().audit_log[e1().audit_log.length - 1];
  s.eq('amended with reason', [e1().possible_results[0].conclusion, au.reason], ['The cell is fine; the first read was noise.', 'Second map agreed.']);
  s.click('Amend', { nth: 0 });
  s.type('Reason for the change', 'x');
  s.click('Cancel', { within: 'res-' + e1().possible_results[0].id });
  s.eq('cancel keeps it', e1().possible_results[0].conclusion, 'The cell is fine; the first read was noise.');
  s.ok(EV().exp.hasAudit && EV().exp.audit.some((a) => a.reason === 'Reason: Second map agreed.'), 'history listed');
  s.clean('results');
});

s.step('Sheet: Conclude…, an unanticipated outcome, the More menu (clear, raw JSON, delete), notes', () => {
  fresh(); goExp();
  s.click('~EXP-3 Swap the cell 7 MEA and retest', { within: 'Logic tree graph' });
  const live = () => treeOf(OBJ, C7).experiments.exp_003;
  s.click('key:etb.conclude');
  s.eq('Conclude… opens the recorder over the sheet', [sheetKind(), s.c.state.sheets.length], ['step.rec', 2]);
  s.check('~Inconclusive: the data could not decide', true);
  s.click('key:step.recordOutcome');
  s.eq('recorded', [live().actual_outcome.result_id, live().status, sheetKind()], ['inconclusive', 'complete', '']);
  s.click('~EXP-3 Swap the cell 7 MEA and retest', { within: 'Logic tree graph' });
  s.eq('with an outcome it opens read-only', sheetKind(), 'etb.detail');
  s.click('Edit results');
  s.eq('the outcome in the sheet', [EV().exp.hasSent, EV().exp.sent.word, EV().exp.canConclude], [true, 'Recorded as inconclusive', false]);
  s.type('What happened (note)', 'Rig tripped'); blurIn('What happened (note)');
  s.type('Conclusion', 'Rerun after the rig check', { within: 'sent-inconclusive' }); blurIn('Conclusion', { within: 'sent-inconclusive' });
  s.type('Leads to', 'term:conduct_fmea', { within: 'sent-inconclusive' });
  s.eq('its fields', [live().actual_outcome.note, live().actual_outcome.conclusion, live().actual_outcome.terminal.type], ['Rig tripped', 'Rerun after the rig check', 'conduct_fmea']);
  s.type('Leads to', 'exp:exp_004', { within: 'sent-inconclusive' });
  s.type('Leads to', 'none', { within: 'sent-inconclusive' });
  s.eq('not decided', [live().actual_outcome.next_experiment_ids, live().actual_outcome.terminal], [[], null]);
  s.type('What happened (note)', 'x'); keyIn('What happened (note)', 'Enter');
  s.eq('Enter does not commit a note', live().actual_outcome.note, 'Rig tripped');
  s.type('What happened (note)', 'Rig tripped'); blurIn('What happened (note)');
  s.type('Conclusion', 'y', { within: 'sent-inconclusive' }); keyIn('Conclusion', 'Escape', { within: 'sent-inconclusive' });
  s.eq('Escape drops the typing and closes', [live().actual_outcome.conclusion, sheetKind()], ['Rerun after the rig check', '']);
  s.click('~Not decided: what happens after this result', { nth: 0 });
  s.eq('a Not decided after an unanticipated outcome opens its sheet', [sheetKind(), s.c.sheet().data.expId], ['etb.exp', 'exp_003']);
  /* More */
  s.click('More for this experiment');
  s.ok(s.c.state.menu === 'etb.more:exp_003' && EV().exp.menuOpen, 'More open');
  s.click('Clear the recorded outcome');
  s.click('Clear outcome');
  s.eq('cleared: in progress again', [live().actual_outcome, live().status], [null, 'in_progress']);
  s.type('Notes', 'Lot 2611 arrives Oct 20.'); blurIn('Notes');
  s.type('Notes', 'Lot 2611 arrives Oct 21.'); keyIn('Notes', 'Enter');
  s.eq('notes', live().notes, 'Lot 2611 arrives Oct 20.');
  s.type('Notes', 'Lot 2611 arrives Oct 20.'); blurIn('Notes');
  s.click('More for this experiment');
  s.click('Edit raw JSON');
  s.ok(!s.c.sheetDirty(s.c.sheet()), 'opening the JSON is not an unsaved change');
  s.type('This experiment as JSON', '{ nope');
  s.ok(s.c.sheetDirty(s.c.sheet()), 'typing in it is');
  s.click('Apply', { within: 'Editor' });
  s.ok(/^Parse error: /.test(EV().exp.raw.msg), 'parse error');
  s.type('This experiment as JSON', '[1]');
  s.click('Apply', { within: 'Editor' });
  s.eq('array refused', EV().exp.raw.msg, 'Parse error: the experiment must be a JSON object.');
  const j = JSON.parse(JSON.stringify(live())); j.owner = 'MO'; j.planned_date = '2026-11-02'; j.id = 'other';
  s.type('This experiment as JSON', JSON.stringify(j));
  s.click('Apply', { within: 'Editor' });
  s.eq('raw JSON applied, id kept', [live().owner, live().planned_date, live().id, EV().exp.raw.msg, s.c.sheetDirty(s.c.sheet())], ['MO', '2026-11-02', 'exp_003', 'Applied.', false]);
  s.click('Hide raw JSON');
  s.ok(!EV().exp.raw.open, 'hidden');
  s.click('More for this experiment');
  s.click('Delete experiment');
  s.click('Delete experiment', { within: 'Delete EXP-3?' });
  s.ok(!treeOf(OBJ, C7).experiments.exp_003 && !treeOf(OBJ, C7).experiments.exp_002.possible_results.find((r) => r.id === 'res_002b').next_experiment_ids.length, 'deleted and inbound links cleared');
  s.eq('sheet closed', sheetKind(), '');
  s.clean('outcomes');
});

s.step('Writer: which result it follows, templates, key reads from the experiment before and the KPIs, Same as, what follows, the preview', () => {
  fresh(); goExp();
  const W = () => EV().wr, w = () => s.c.sheet().d.w;
  s.click('Add experiment…');
  s.click('key:etb.wNext');
  s.eq('a result to follow first', [W().hint, W().hasErr], ['Choose the result it follows.', true]);
  s.click('~Outlier confirmed', { within: 'pk-exp_004', tag: 'button' });
  s.eq('picked; the error goes with a change', [W().sub, W().hasErr], ['After EXP-1·R1 › Outlier confirmed', false]);
  s.click('key:etb.wNext');
  s.eq('step 1: the templates', [W().s1, W().tpls.map((t) => t.label + (t.off ? ' (off)' : ''))], [true, ['Blank', 'Go/no-go', 'Find the cause', 'Compare two builds', 'Repeat a run']]);
  s.click('Go/no-go');
  s.eq('Go/no-go: one key read from the experiment it follows', [w().reads.map((k) => k.name + ' ' + k.direction + ' ' + k.critical_value), w().rows.map((r) => r.label), W().tplWhat], [['Cell 7 deviation from stack mean <= 15'], ['Go', 'No-go'], 'One key read. A hit goes on to the next experiment; a miss stops here.']);
  s.click('Compare two builds');
  s.eq('Compare: the measure on two builds', [w().reads.map((k) => k.name), w().toggle, w().rows.length], [['Cell 7 deviation from stack mean, build A', 'Cell 7 deviation from stack mean, build B'], 'Build: A (as built) vs B', 4]);
  s.click('Repeat a run');
  s.eq('Repeat: a linked copy', [w().name, W().code, W().isRepeat], ['Map cell voltages at first light (repeat)', 'EXP-1·R1·R1', true]);
  s.click('Find the cause');
  s.eq('Find the cause: a blank cause and the symptom', [w().reads.map((k) => k.name), w().rows.map((r) => r.label), w().name], [['', 'Cell 7 deviation from stack mean'], ['Symptom gone', 'Cause found', 'Not this cause'], '']);
  s.click('key:etb.wNext');
  s.eq('a name first', W().hint, 'Give it a name.');
  s.type('Name', 'Tap or cell'); s.type('~Hypothesis', 'The tap reads high.'); s.type('What you vary', 'The tap'); s.type('How you test', 'Re-seat and read');
  s.click('key:etb.wNext');
  s.click('key:etb.wNext');
  s.eq('every key read named', W().hint, 'Name every key read.');
  s.type('~Key read 1, its name', 'Tap resistance'); s.type('Unit', 'Ω', { nth: 0 });
  s.click('key:etb.wNext');
  s.eq('every pass value', W().hint, 'Give every key read its pass value.');
  s.type('Pass value', '2', { nth: 0 });
  s.type('Pass when', 'range', { nth: 0 }); s.type('Upper pass value', '3');
  s.type('Pass when', '<=', { nth: 0 });
  s.type('Statistic', 'average', { nth: 0 }); s.type('Expected reads', '3');
  s.eq('the key read', [w().reads[0].name, w().reads[0].unit, w().reads[0].direction, w().reads[0].critical_value, w().reads[0].statistic, w().reads[0].readCount], ['Tap resistance', 'Ω', '<=', '2', 'average', 3]);
  s.eq('suggestions: the experiment before, then KPIs', W().sugs.map((x) => x.from).slice(0, 2), ['KR1', 'KR1']);
  s.click(W().sugs[0].label + ' ' + W().sugs[0].from);
  s.ok(w().reads[2].source_kpi_gid && W().reads[2].linked && W().reads[2].statRo, 'a KPI key read, linked, its statistic from the KPI');
  s.type('Another KPI', s.find('Another KPI', { tag: 'select' }).kids.filter((k) => k.tag === 'option')[1].attrs.value);
  s.ok(w().reads.length === 4 && w().reads[3].source_kpi_gid, 'one more from the list');
  s.click('Unlink', { nth: 0 });
  s.ok(!w().reads[2].source_kpi_gid && w().reads[2].name, 'unlinked, its name kept');
  s.click('key:etb.wAddRead');
  s.click('Remove the key read 5');
  s.click('Remove the key read ' + EV().wr.reads[3].nameText);
  s.click('Remove the key read ' + w().reads[2].name);
  s.eq('two key reads left', w().reads.length, 2);
  s.click('key:etb.wNext');
  s.eq('step 3: the template’s rows kept', [W().s3, W().rows.map((r) => r.label + ': ' + r.cells.map((c) => c.text).join(', ')), W().notes.map((n) => n.b)], [true, ['Symptom gone: Any, Hit', 'Cause found: Miss, Miss', 'Not this cause: Hit, Miss'], ['All 4 outcomes have one result each.']]);
  s.fire(s.all((el) => el.attrs['data-help'] === 'etb.wCell')[0], 'onClick');
  s.eq('a cell changed: Symptom gone needs a hit now', [w().rows[0].cells[w().reads[0].id], W().notes.map((n) => n.b)], ['hit', ['3 of 4 outcomes have a result.']]);
  s.click('Leave it');
  s.eq('left', W().left.length, 1);
  s.click('Undo');
  s.click('Add a result for it');
  s.type(/^Result name/, 'Both off', { nth: 3 });
  s.type(/^What .* would mean$/, 'Check both', { nth: 3 });
  s.type('Same as another result', w().rows[0].id, { nth: 3 });
  s.eq('Same as: one result takes both', [W().rows[3].merged, W().rows[0].noSame, W().nRows, W().rows[0].cells.map((c) => c.text)], [true, true, '3', ['Any', 'Hit']]);
  s.ok(W().rows[0].cells.every((c) => c.off) && W().rows[3].cells.every((c) => c.off), 'merged cells are fixed until Same as changes');
  s.type('Same as another result', '', { nth: 2 });
  s.click('Remove Both off');
  s.click('key:etb.wAddRow');
  s.click(/^Remove /, { nth: 3 });
  s.click('key:etb.wNext');
  s.eq('step 4: what the template said follows', W().nexts.map((n) => n.label + ': ' + n.segs.filter((x) => x.on === 'true')[0].label + (n.isNew ? ' ' + n.newName : '')), ['Symptom gone: It ends', 'Cause found: New experiment Fix the cause', 'Not this cause: New experiment Look for the next cause']);
  s.eq('the preview', [W().prev.foot, W().prev.nodes.filter((n) => / fresh/.test(n.cls)).map((n) => n.code)], ['Adds 3 experiments, all linked. No branch left open.', ['EXP-5', 'EXP-6', 'EXP-7']]);
  s.click('One in the tree', { within: 'wn-' + w().rows[2].id });
  s.type('~The experiment after Not this cause', 'exp_002');
  s.click('Not decided', { within: 'wn-' + w().rows[1].id });
  s.click('New experiment', { within: 'wn-' + w().rows[1].id });
  s.type('~The new experiment’s name, after Cause found', '');
  s.click('It ends', { within: 'wn-' + w().rows[0].id });
  s.type('~How it ends after Symptom gone', 'halt');
  s.eq('what Create will do, and that something’s missing', W().hint, 'Creates EXP-5. Something’s missing: you’ll see what first.');
  s.click('key:etb.wNext');
  s.eq('a new experiment without a name: named before it’s created', [s.c.state.dlg.title, s.c.state.dlg.body, s.c.state.dlg.ok, s.c.state.dlg.cancel],
    ['Create EXP-5 unfinished?', 'The new experiment after Cause found has no name, so it isn’t made: what follows Cause found stays not decided. You can finish it later: open it from the tree.', 'Create anyway', 'Keep writing']);
  s.click('Keep writing');
  s.eq('Keep writing: nothing added', [sheetKind(), Object.keys(treeOf(OBJ, C7).experiments).length], ['etb.write', 4]);
  s.type('~The new experiment’s name, after Cause found', 'Re-terminate the tap');
  s.eq('the preview follows', W().prev.foot, 'Adds 2 experiments, all linked. No branch left open.');
  s.click('key:etb.wBack');
  s.eq('Back', W().s3, true);
  s.click('Change', { nth: 0 });
  s.eq('Change goes back to that step', W().s1, true);
  s.click('key:etb.wNext'); s.click('key:etb.wNext'); s.click('key:etb.wNext');
  s.click('Step 2, What you’ll measure: done, click to change it');
  s.eq('a step done opens again', W().s2, true);
  s.click('key:etb.wNext'); s.click('key:etb.wNext');
  s.click('Close');
  s.click('Discard changes', { within: 'Discard your changes?' });
  s.eq('closing asks first, then drops it', [sheetKind(), Object.keys(treeOf(OBJ, C7).experiments).length], ['', 4]);
  /* again, and create it */
  s.click('Add experiment…');
  s.click('~Within normal spread', { within: 'pk-exp_004', tag: 'button' });
  s.click('key:etb.wNext');
  s.click('Go/no-go');
  s.type('Name', 'Second map');
  s.click('key:etb.wNext'); s.click('key:etb.wNext'); s.click('key:etb.wNext');
  s.type('~The new experiment’s name, after Go', 'Start the durability run');
  s.click('key:etb.wNext');
  const t = treeOf(OBJ, C7), ne = t.experiments.exp_005, made = t.experiments.exp_006;
  s.eq('made and linked, in one change', [ne.code, ne.name, t.experiments.exp_004.possible_results[1].next_experiment_ids, ne.possible_results.map((r) => r.label + ' ' + (r.terminal ? r.terminal.type : r.next_experiment_ids.join())), made.name, lastToast()],
    ['EXP-5', 'Second map', ['exp_005'], ['Go exp_006', 'No-go halt'], 'Start the durability run', 'EXP-5 added after EXP-1·R1 › Within normal spread, with EXP-6 to write.']);
  s.eq('the new ones picked out in the graph for a moment', EV().g.nodes.filter((n) => / fresh/.test(n.cls)).map((n) => n.code), ['EXP-5', 'EXP-6']);
  s.advance(14900);
  s.eq('for 15 seconds', EV().g.nodes.filter((n) => / fresh/.test(n.cls)).length, 2);
  s.advance(200);   // nothing else happens on the page: it ends by itself (December 27)
  s.eq('then not, and the page is told so', [EV().g.nodes.filter((n) => / fresh/.test(n.cls)).length, s.c.state.etb_fresh], [0, null]);
  /* one with only a name opens in the writer, without step 0 */
  s.ok(EV().g.nodes.find((n) => n.code === 'EXP-6').toWrite && s.see('to write'), 'EXP-6 is to write');
  s.click('~EXP-6 Start the durability run', { within: 'Logic tree graph' });
  s.eq('it opens in the writer', [sheetKind(), W().title, W().s1, W().showTpls, W().sub], ['etb.write', 'Write EXP-6', true, true, 'After EXP-5 › Go']);
  s.c.closeAllSheets(); s.render();
  /* Leads to › New experiment… writes the next one and comes back to the sheet */
  s.click('~EXP-2 Gasket compression check on cells 6 to 8', { within: 'Logic tree graph' });
  s.fire(s.all((el) => el.attrs['data-help'] === 'etb.lead')[2], 'onClick');
  s.click('~New experiment…', { within: 'Leads to' });
  s.eq('the writer over the sheet, at step 1', [sheetKind(), s.c.state.sheets.length, W().s1, W().sub], ['etb.write', 2, true, 'After EXP-2 › Both still out of spec']);
  s.type('Name', 'FMEA on the gaskets');
  s.click('key:etb.wNext'); s.click('key:etb.wAddRead');
  s.type('~Key read 1, its name', 'Leak rate'); s.type('Pass value', '0.1');
  s.click('key:etb.wNext');
  s.type(/^Result name/, 'Tight', { nth: 0 }); s.type(/^Result name/, 'Leaks', { nth: 1 });
  s.click('key:etb.wNext'); s.click('key:etb.wNext');
  s.eq('back on the sheet, linked', [sheetKind(), EV().exp.rows[2].lead.code, EV().exp.rows[2].lead.name], ['etb.exp', 'EXP-7', 'FMEA on the gaskets']);
  /* Step by step on one that's written: it saves what's there, ids kept */
  const before = JSON.stringify(treeOf(OBJ, C7).experiments.exp_002.possible_results.map((r) => r.id));
  s.click('key:etb.guide');
  s.eq('Step by step', [sheetKind(), W().title, W().showTpls], ['etb.write', 'Write EXP-2 step by step', false]);
  s.click('key:etb.wNext'); s.click('key:etb.wNext'); s.click('key:etb.wNext');
  s.eq('Save', W().nextLabel, 'Save');
  s.click('key:etb.wNext');
  s.eq('saved, the results’ ids kept', [JSON.stringify(treeOf(OBJ, C7).experiments.exp_002.possible_results.map((r) => r.id)), lastToast()], [before, 'EXP-2 saved.']);
  /* a next step logged with just a name (Corey, December 9): Create now says what's missing, then adds it */
  s.c.closeAllSheets(); s.render();
  s.click('Add experiment…');
  s.click('~Voltage tap fault', { within: 'pk-exp_004', tag: 'button' });
  s.click('key:etb.wNext');
  s.click('Create now');
  s.eq('a name first', W().hint, 'Give it a name.');
  s.type('Name', 'Check the tap crimp');
  s.click('Create now');
  s.eq('what it’s missing, before it’s added', [s.c.state.dlg.title, s.c.state.dlg.body],
    ['Create EXP-8 unfinished?', 'It has no key reads: what you’ll measure, and the value that makes each a hit. It has no possible results: what you could see, and what each would mean. You can finish it later: open it from the tree.']);
  s.click('Create anyway');
  const cn = treeOf(OBJ, C7).experiments.exp_008;
  s.eq('added with just a name, linked', [cn.code, cn.name, cn.key_reads.length, cn.possible_results.length, treeOf(OBJ, C7).experiments.exp_004.possible_results[2].next_experiment_ids, sheetKind(), lastToast()],
    ['EXP-8', 'Check the tap crimp', 0, 0, ['exp_008'], '', 'EXP-8 added after EXP-1·R1 › Voltage tap fault.']);
  s.ok(EV().g.nodes.find((n) => n.code === 'EXP-8').toWrite, 'marked to write in the tree');
  /* later: a key read, then Save now; one without results is one to check */
  s.click('~EXP-8 Check the tap crimp', { within: 'Logic tree graph' });
  s.eq('it opens in the writer', [sheetKind(), W().title, W().nowLabel], ['etb.write', 'Write EXP-8', 'Save now']);
  s.click('key:etb.wNext'); s.click('key:etb.wAddRead');
  s.type('~Key read 1, its name', 'Crimp resistance'); s.type('Pass value', '5'); s.type('Unit', 'mΩ');
  s.click('key:etb.wAddRead');
  s.click('Save now');
  s.eq('the empty key read is dropped; results still missing', s.c.state.dlg.body, 'It has no possible results: what you could see, and what each would mean. You can finish it later: open it from the tree.');
  s.click('Save anyway');
  const cn2 = treeOf(OBJ, C7).experiments.exp_008;
  s.eq('saved as it is', [cn2.key_reads.map((k) => k.name + ' ' + k.critical_value + ' ' + k.unit), cn2.possible_results.length, lastToast()], [['Crimp resistance 5 mΩ'], 0, 'EXP-8 saved.']);
  /* its highlight ends 15 seconds after it was made, not the one of another made meanwhile */
  const next = Object.assign({}, s.c.state.etb_fresh, { at: s.c.now() + 10000 });
  s.advance(10000); s.c.setState({ etb_fresh: next }); s.advance(5100);
  s.eq('one made ten seconds later keeps its own time', s.c.state.etb_fresh === next, true);
  s.eq('no result yet: one to check', [EV().g.nodes.find((n) => n.code === 'EXP-8').toWrite, EV().g.nodes.find((n) => n.code === 'EXP-8').checkText], [false, '1 to check']);
  s.clean('writer');
});

s.step('Repeats: linked fields, overridden marks, re-link one, re-link all, open the source', () => {
  fresh(); goExp();
  s.click('~EXP-1·R1', { within: 'Logic tree graph' });
  const ex = EV().exp;
  s.eq('repeat banner', [ex.isRepeat, ex.repeatText, ex.overrides.map((o) => o.label)], [true, 'A repeat of EXP-1. Linked fields follow it until you change them here.', ['How you test']]);
  s.eq('marks', [ex.mk.hypothesis.text, ex.mk.test.text], ['Linked', 'Overridden']);
  s.click('Link How you test again');
  const live = () => treeOf(OBJ, C7).experiments.exp_004;
  s.eq('re-linked: follows the source', [live().overrides.test, live().test], [undefined, treeOf(OBJ, C7).experiments.exp_001.test]);
  s.type('~What you vary', 'Taps re-seated'); keyIn('~What you vary', 'Enter');
  s.type('~Hypothesis', 'Still an outlier'); blurIn('~Hypothesis');
  s.eq('overridden by editing', [live().overrides.toggle, live().overrides.hypothesis], [true, true]);
  s.click('Link every field again');
  s.eq('all linked again', [live().overrides, live().toggle], [{}, treeOf(OBJ, C7).experiments.exp_001.toggle]);
  s.click('Open the source');
  s.eq('source opened', s.c.sheet().data.expId, 'exp_001');
  s.click('Close');
  s.eq('back on the repeat', sheetKind(), 'etb.exp');
  s.c.closeAllSheets(); s.render();
  s.clean('repeats');
});

s.step('Read-only detail for a concluded step; observed evidence and verdict', () => {
  fresh(); goExp();
  s.click('~EXP-1 Map cell voltages at first light', { within: 'Logic tree graph' });
  s.eq('detail', sheetKind(), 'etb.detail');
  const d = EV().det;
  s.eq('lines', d.lines.map((l) => [l.k, l.v]), [['Observed', 'Outlier confirmed'], ['Recorded', '2026-10-02 by Toru Hayashi'], ['Conclusion', 'Cell 7 is a real outlier. Check compression on cells 6 to 8 first.']]);
  s.eq('next', [d.next.isExp, d.next.code], [true, 'EXP-2']);
  s.expect('Read-only view');
  s.click('Close');
  s.click('~EXP-1 Map cell voltages at first light', { within: 'Logic tree graph' });
  s.click('Edit results');
  const k = EV().exp.reads[0];
  s.eq('observed evidence uses the key read rule', [k.obsText, k.verdict], ['Measured 41 mV', 'Misses target']);
  s.eq('the observed row', EV().exp.rows.filter((r) => r.observed).map((r) => r.label.v), ['Outlier confirmed']);
  s.c.closeAllSheets(); s.render();
  s.click('~Crossover margin at 30 bar', { within: 'Logic trees', tag: 'button' });
  s.click('~EXP-1 Crossover at 30 bar, first build', { within: 'Logic tree graph' });
  s.eq('sentinel detail', EV().det.lines.map((l) => l.k + ': ' + l.v), ['Outcome: Inconclusive', 'Note: The gas chromatograph drifted 0.3% during the run.', 'Conclusion: Recalibrate the GC and repeat before deciding.']);
  s.click('Edit results');
  s.ok(EV().exp.hasSent && EV().exp.sent.key === 'sent-inconclusive', 'the recorded outcome in the sheet');
  s.clean('detail');
});

s.step('Settings: Clear all data clears only the open tree, says it saves, and can be taken back', () => {
  fresh(); goExp();
  s.click('Logic tree settings');
  s.type('~Your name (for the audit log)', 'TH');
  keyIn('~Your name (for the audit log)', 'Enter');
  s.eq('name kept', s.c.state.etb_editor, 'TH');
  s.click('Logic tree settings');
  s.click('Clear all data');
  s.expect('This is saved right away. Other logic trees on this objective are kept, and KPI readings already posted stay on their KPIs. You’ll have 10 seconds to undo it.');
  const was = JSON.stringify(bagOf(OBJ));
  s.click('Clear all data', { within: 'Clear “Cell 7 voltage outlier”?' });
  const b = bagOf(OBJ);
  s.eq('cleared in place', [b.trees.length, b.trees[0].tid, b.trees[0].name, Object.keys(b.trees[0].experiments).length, Object.keys(b.trees[1].experiments).length], [2, C7, 'Cell 7 voltage outlier', 0, 3]);
  s.ok(s.toasts().some((x) => /^“Cell 7 voltage outlier” cleared of its \d+ experiments\. A blank tree is ready\.$/.test(x)), 'honest toast: ' + s.toasts());
  s.undo(); s.eq('Undo: every experiment is back', JSON.stringify(bagOf(OBJ)), was);
  s.clean('clear');
});

s.step('Read-only: no Conclude, Connect data, Manage, New tree, Add experiment or Save; cells are plain', () => {
  fresh(); goExp();
  setRo(true);
  goExp();
  ['Conclude…', 'Connect data', 'Manage trees', 'New tree', 'Add experiment…', 'Save', 'Apply changes'].forEach((t) => s.ok(!s.has(t, { handler: 'onClick' }), 'hidden: ' + t));
  const r = krRow(C7, 'exp_002', 'kr_002_1');
  s.eq('plain cells', [r.plain, r.clickStat, r.clickOne], [true, false, false]);
  s.click('~Crossover margin at 30 bar', { within: 'Logic trees', tag: 'button' });
  s.eq('switching trees is a view change', bagOf(OBJ).activeTid, XO);
  s.click('~EXP-2 Crossover at 30 bar after', { within: 'Logic tree graph' });
  s.ok(EV().exp.ro && !EV().exp.canEdit, 'sheet read-only');
  s.expect('Read-only view. Nothing here can be changed.');
  s.ok(!EV().exp.canConclude && !EV().exp.canGuide && !s.has('Add result') && !s.has('Add key read') && EV().exp.rows.every((r) => r.cells.every((c) => c.off)), 'no Conclude…, Step by step, adds or cell changes');
  s.c.closeAllSheets(); s.render();
  s.click('Logic tree settings');
  s.ok(!s.has('Clear all data'), 'no Clear all data');
  s.click('Close');
  const before = JSON.stringify(bagOf(OBJ).trees);
  s.eq('nothing changed', JSON.stringify(bagOf(OBJ).trees), before);
  setRo(false);
  s.clean('read-only');
});

s.step('Search: logic trees, current steps and experiments', () => {
  fresh();
  s.type('Search', 'Gasket');
  const g = s.vals.sh.search.groups;
  const all = [].concat.apply([], g.map((x) => x.items.map((i) => i.label)));
  s.ok(all.some((l) => /EXP-2 Gasket compression check/.test(l)), 'experiment found');
  s.click('~EXP-2 Gasket compression check', { within: 'Search results', nth: 0 });
  s.eq('opened on the Experiments tab', s.c.state.tab, 'exp');
  s.ok(/^etb\./.test(sheetKind()) || sheetKind() === '', 'opened the experiment or the tab');
  s.c.closeAllSheets(); s.render();
  s.type('Search', 'Crossover margin');
  s.ok([].concat.apply([], s.vals.sh.search.groups.map((x) => x.items.map((i) => i.label))).includes('Crossover margin at 30 bar'), 'tree found');
  s.click('~Crossover margin at 30 bar', { within: 'Search results' });
  s.eq('tree opened', bagOf(OBJ).activeTid, XO);
  s.clean('search');
});

}

/* ------------------------------------------------ full screen (October 22) */
s.step('Full screen: the logic tree takes the window and comes back; the graph fits the screen; Escape', () => {
  fresh(); goExp();
  const panel = () => s.find((el) => el.attrs['data-k'] === 'etb');
  const btn = () => s.find((el) => el.attrs['data-k'] === 'etb-full');
  s.eq('in the header, after Settings: an icon', [btn().attrs.class, btn().attrs['aria-label'], btn().attrs['data-help'], textOf(btn()), panel().attrs.class],
    ['btn sm q ic', 'Full screen', 'etb.fullscreen', '', 'panel etb']);
  const bar = btn().parent;
  s.eq('the last of the header’s buttons', bar.kids.filter((k) => k.tag === 'button').map((k) => k.attrs['aria-label'] || textOf(k)).slice(-2), ['Logic tree settings', 'Full screen']);
  const g0 = EV().g, z0 = g0.zoomText;
  /* the screen the graph fits to (the Sim has no window size until a test gives it one) */
  global.window.innerWidth = 1600; global.window.innerHeight = 1000;
  try {
    s.render();
    s.eq('not in full screen, the fit is the panel’s', EV().g.zoomText, z0);
    s.click('Full screen');
    s.eq('full screen: the panel covers the window; the button says how to leave', [s.c.state.etb_full, panel().attrs.class, btn().attrs.class, btn().attrs['aria-label'], textOf(btn())],
      [true, 'panel etb etb-full', 'btn sm', 'Exit full screen', 'Exit full screen']);
    const want = Math.round(Math.min(1.25, Math.max(0.2, Math.min((1600 - 64) / g0.W, (1000 - 250) / g0.H))) * 100) + '%';
    s.eq('the graph fits the screen, less the panel’s bars', EV().g.zoomText, want);
    s.ok(want !== z0, 'bigger than in the panel');
    s.eq('nothing saved for it', s.c.state.etb_full && !JSON.stringify(doc()).includes('etb_full'), true);
    /* the views and the experiments work in full screen */
    s.click('Outline');
    s.eq('views switch and the panel stays full screen', [EV().isOutline, panel().attrs.class], [true, 'panel etb etb-full']);
    s.click('Graph');
    const node = s.all((el) => el.tag === 'button' && /\betb-gn\b/.test(el.attrs.class || '') && el.on.onClick)[0];
    s.fire(node, 'onClick');
    s.ok(/^etb\./.test(sheetKind()) && s.c.state.etb_full, 'an experiment opens over it, and full screen stays');
    s.c.closeAllSheets(); s.render();
    /* keys: other keys and an Escape something else took leave it; Escape ends it */
    s.key((el) => el.attrs['data-k'] === 'etb', 'Enter');
    s.fire(panel(), 'onKeyDown', { key: 'Escape', defaultPrevented: true });
    s.eq('other keys, or an Escape already handled, leave it', s.c.state.etb_full, true);
    let taken = 0;
    s.fire(panel(), 'onKeyDown', { key: 'Escape', preventDefault() { taken++; } });
    s.eq('Escape: back in the page; it takes the key', [s.c.state.etb_full, panel().attrs.class, btn().attrs['aria-label'], taken], [false, 'panel etb', 'Full screen', 1]);
    s.eq('the fit is the panel’s again', EV().g.zoomText, z0);
    s.fire(panel(), 'onKeyDown', { key: 'Escape', preventDefault() { taken++; } });
    s.eq('Escape in the page does nothing, and leaves the key to others', [s.c.state.etb_full, taken], [false, 1]);
    /* a zoom you chose is kept */
    s.click('Zoom in');
    const zin = EV().g.zoomText;
    s.click('Full screen');
    s.eq('your zoom stays in full screen', EV().g.zoomText, zin);
    s.click('Exit full screen');
    s.eq('the button ends it', [s.c.state.etb_full, panel().attrs.class], [false, 'panel etb']);
    s.click('Fit');
    /* a small window: never less room than the panel's own */
    global.window.innerWidth = 700; global.window.innerHeight = 600;
    s.click('Full screen');
    s.eq('a small window fits as the panel does', EV().g.zoomText, z0);
    s.click('Exit full screen');
    /* a big screen: no bigger than 125%, as in the panel */
    global.window.innerWidth = 2560; global.window.innerHeight = 1600;
    s.click('Full screen');
    s.eq('a big screen stops at 125%', EV().g.zoomText, '125%');
    s.click('Exit full screen');
  } finally { delete global.window.innerWidth; delete global.window.innerHeight; s.render(); }
  /* read-only: still there (it only changes how the tree is shown) */
  setRo(true); goExp();
  s.click('Full screen');
  s.eq('read-only: full screen too', s.c.state.etb_full, true);
  s.click('Exit full screen');
  setRo(false);
  s.clean('full screen');
});

/* ------------------------------------------------ moving around the graph (October 22) */
s.step('Graph: the wheel zooms around the pointer, dragging the background moves it, as the old graph did', () => {
  fresh(); goExp();
  if (!EV().isGraph) s.click('Graph');
  const wrap = () => s.find((el) => el.attrs['aria-label'] === 'Logic tree graph' && el.on.onPointerDown);
  s.expect('Select an experiment to open its details. Drag one to move it, drag the background to move around, scroll to zoom.');
  /* a stand-in for the graph area: 1000 x 560 at (100, 200), a 1 px border, and the wheel listener it is given */
  const area = () => {
    const el = { clientLeft: 1, clientTop: 1, clientWidth: 998, clientHeight: 558, listeners: [], cls: new Set() };
    el.getBoundingClientRect = () => ({ left: 100, top: 200, right: 1100, bottom: 760, width: 1000, height: 560 });
    el.addEventListener = (type, fn, opts) => el.listeners.push({ type: type, fn: fn, opts: opts });
    el.classList = { add: (c) => el.cls.add(c), remove: (c) => el.cls.delete(c) };
    el.setPointerCapture = () => { el.captured = true; };
    el.releasePointerCapture = () => { el.captured = false; };
    return el;
  };
  const key = s.c._etbG.key;
  const fitZ = s.c._etbG.fitZ;
  const zoom = () => { const z = (s.c.state.etb_zoom || {})[key]; return z == null ? fitZ : z; };
  const shift = () => (s.c.state.etb_pan || {})[key] || { x: 0, y: 0 };
  const under = (cx, cy) => [(cx - shift().x) / zoom(), (cy - shift().y) / zoom()];   // the graph point at (cx, cy) in the area
  const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  /* the area: as tall as the graph at its fit, so zooming never moves the page */
  const W = EV().g.W, H = EV().g.H;
  s.eq('the area is as tall as the graph at its fit (240 to 560 px)', EV().g.area, 'height:' + Math.round(Math.min(560, Math.max(240, H * fitZ + 2))) + 'px');
  s.eq('the graph drawn at the top left, at its fit', EV().g.canvas, 'width:' + W + 'px;height:' + H + 'px;transform:translate(0.0px,0.0px) scale(' + fitZ.toFixed(3) + ')');
  const canvasEl = () => s.find((el) => /\betb-gcanvas\b/.test(el.attrs.class || ''), { within: 'Logic tree graph' });
  s.eq('drawn so: the area, and the graph in it', [wrap().attrs.style, canvasEl().attrs.style], [EV().g.area, EV().g.canvas]);
  const el = area();
  s.fire(wrap(), 'onMouseEnter', { currentTarget: el });
  s.fire(wrap(), 'onMouseEnter', { currentTarget: el });
  s.eq('the pointer over the graph gives it one wheel listener, one that may stop the page scrolling', el.listeners.map((l) => [l.type, l.opts && l.opts.passive]), [['wheel', false]]);
  const wheel = (ev) => { let stopped = 0; el.listeners[0].fn(Object.assign({ deltaX: 0, deltaY: 0, deltaMode: 0, clientX: 600, clientY: 400, ctrlKey: false, preventDefault() { stopped++; } }, ev)); s.render(); return stopped; };
  /* zoom in at (600, 400): the point under the pointer stays under it */
  const cx = 600 - 100 - 1, cy = 400 - 200 - 1;
  const at0 = under(cx, cy);
  s.eq('a wheel turn in: taken from the page', wheel({ deltaY: -25 }), 1);
  s.ok(Math.abs(zoom() - fitZ * Math.pow(10, 0.1)) < 1e-9, 'zoomed in at the old graph’s rate, ten times for 250 px (' + Math.round(fitZ * 100) + '% to ' + EV().g.zoomText + ')');
  s.ok(near(under(cx, cy), at0), 'the point under the pointer stays under it');
  s.eq('drawn there', [EV().g.canvas, canvasEl().attrs.style], Array(2).fill('width:' + W + 'px;height:' + H + 'px;transform:translate(' + shift().x.toFixed(1) + 'px,' + shift().y.toFixed(1) + 'px) scale(' + zoom().toFixed(3) + ')'));
  /* a run of turns at moving points: each keeps its own point */
  const at1 = under(cx + 50, cy + 20);
  wheel({ deltaY: -25, clientX: 650, clientY: 420 });
  s.ok(near(under(cx + 50, cy + 20), at1), 'a second turn elsewhere keeps that point');
  const at2 = under(cx + 50, cy + 20);
  wheel({ deltaY: 25, clientX: 650, clientY: 420 });
  s.ok(near(under(cx + 50, cy + 20), at2), 'and zooming out too');
  /* lines (Firefox) as pixels; the limits; sideways swipes; a pinch */
  s.click('Fit');
  wheel({ deltaY: 1, deltaMode: 1 });
  s.ok(Math.abs(zoom() - fitZ * Math.pow(10, -33 / 250)) < 1e-9, 'a line out, 33 px a line as the old graph counted');
  s.click('Fit');
  wheel({ deltaY: -1, deltaMode: 2 });
  s.ok(Math.abs(zoom() - fitZ * Math.pow(10, 100 / 250)) < 1e-9, 'a page in, as one notch');
  s.click('Fit');
  wheel({ deltaY: -100000 });
  s.eq('as far in as the buttons go', [EV().g.zoomText, zoom()], ['250%', 2.5]);
  const sh = shift();
  s.eq('at the limit the wheel is still the graph’s, and nothing moves', [wheel({ deltaY: -100 }), zoom(), shift()], [1, 2.5, sh]);
  wheel({ deltaY: 100000 });
  s.eq('as far out as the buttons go', EV().g.zoomText, '20%');
  s.click('Fit');
  s.eq('Fit: back to the fit, at the top left', [(s.c.state.etb_zoom || {})[key], (s.c.state.etb_pan || {})[key]], [undefined, undefined]);
  s.eq('a sideways swipe moves it sideways', [wheel({ deltaX: 80, deltaY: 10 }), zoom(), shift()], [1, fitZ, { x: -80, y: -10 }]);
  s.eq('in lines too', [wheel({ deltaX: -2, deltaY: 0, deltaMode: 1 }), shift()], [1, { x: -14, y: -10 }]);
  s.eq('no movement: nothing', [wheel({ deltaY: 0 }), shift()], [0, { x: -14, y: -10 }]);
  const pin = under(cx, cy);
  wheel({ deltaX: 30, deltaY: -10, ctrlKey: true });
  s.ok(zoom() > fitZ && near(under(cx, cy), pin), 'a pinch (ctrl + wheel) zooms in, around the pointer');
  /* the buttons zoom around the middle of the area (as measured) */
  s.click('Fit');
  const mid = under(998 / 2, 558 / 2);
  s.click('Zoom in');
  s.ok(Math.abs(zoom() - fitZ * 1.2) < 1e-9 && near(under(499, 279), mid), 'Zoom in: 20% more, around the middle');
  s.click('Zoom out');
  s.ok(Math.abs(zoom() - fitZ) < 1e-9 && near(under(499, 279), mid), 'Zoom out: back, around the middle');
  /* dragging the background: the graph moves with the pointer */
  const bg = { closest: () => null }, node = { closest: (q) => (q === 'button' ? {} : null) };
  const ptr = (name, x, y, extra) => s.fire(wrap(), name, Object.assign({ currentTarget: el, target: bg, button: 0, pointerType: 'mouse', pointerId: 7, clientX: x, clientY: y }, extra || {}));
  s.click('Fit');
  ptr('onPointerDown', 500, 300);
  ptr('onPointerMove', 499, 299);
  s.eq('a 2 px wobble doesn’t move it', [shift(), el.cls.has('etb-panning')], [{ x: 0, y: 0 }, false]);
  ptr('onPointerMove', 450, 260);
  s.eq('dragged 50 left and 40 up: it moves with the pointer', [shift(), el.cls.has('etb-panning'), el.captured, zoom()], [{ x: -50, y: -40 }, true, true, fitZ]);
  ptr('onPointerMove', 470, 330, { pointerId: 8 });
  s.eq('another pointer doesn’t move it', shift(), { x: -50, y: -40 });
  ptr('onPointerUp', 450, 260);
  s.eq('let go: done', [s.c._etbPan, el.cls.has('etb-panning'), el.captured], [null, false, false]);
  ptr('onPointerMove', 400, 200);
  s.eq('moving after that does nothing', shift(), { x: -50, y: -40 });
  ptr('onPointerDown', 500, 300);
  ptr('onPointerMove', 560, 330);
  ptr('onPointerUp', 560, 330);
  s.eq('a second drag starts where the first left it', shift(), { x: 10, y: -10 });
  ptr('onPointerDown', 500, 300, { target: node });
  ptr('onPointerMove', 400, 200);
  s.eq('on an experiment: its own drag, not the view’s', [shift(), s.c._etbPan], [{ x: 10, y: -10 }, null]);
  ptr('onPointerDown', 500, 300, { button: 2 });
  s.eq('other buttons do nothing', s.c._etbPan, null);
  ptr('onPointerDown', 500, 300, { pointerType: 'touch', pointerId: 9 });
  ptr('onPointerMove', 520, 300, { pointerType: 'touch', pointerId: 9 });
  ptr('onPointerCancel', 520, 300, { pointerType: 'touch', pointerId: 9 });
  s.eq('a finger moves it too; a cancelled drag ends', [shift(), s.c._etbPan, el.cls.has('etb-panning')], [{ x: 30, y: -10 }, null, false]);
  /* two fingers pinch: zoomed by how far apart they go, around the point between them, moving with it */
  s.click('Fit');
  const f = (name, id, x, y, extra) => ptr(name, x, y, Object.assign({ pointerType: 'touch', pointerId: id }, extra || {}));
  f('onPointerDown', 21, 400, 300);
  f('onPointerDown', 22, 600, 300);
  const pm = under(500 - 101, 300 - 201);
  s.eq('two fingers down: a pinch under way, nothing moved yet', [zoom(), shift(), el.cls.has('etb-panning')], [fitZ, { x: 0, y: 0 }, true]);
  f('onPointerMove', 22, 700, 300);
  s.ok(Math.abs(zoom() - fitZ * 1.5) < 1e-9, 'from 200 to 300 px apart: 1.5 times the zoom');
  s.ok(near(under(550 - 101, 300 - 201), pm), 'what was between them stays between them');
  f('onPointerMove', 21, 450, 350);
  s.ok(Math.abs(zoom() - fitZ * Math.hypot(250, 50) / 200) < 1e-9 && near(under(575 - 101, 325 - 201), pm), 'both moving: it zooms and moves with them');
  const zp = zoom(), sp = shift();
  f('onPointerDown', 23, 520, 420);
  f('onPointerMove', 23, 300, 100);
  s.eq('a third finger has no part in it', [zoom(), shift()], [zp, sp]);
  f('onPointerUp', 22, 700, 300);
  f('onPointerMove', 21, 460, 360);
  s.eq('one lifted: the other goes on moving it', [zoom(), shift()], [zp, { x: sp.x + 10, y: sp.y + 10 }]);
  f('onPointerUp', 23, 300, 100);
  s.ok(!!s.c._etbPan, 'lifting the finger that had no part changes nothing');
  f('onPointerUp', 21, 460, 360);
  s.eq('the last lifted: done', [s.c._etbPan, el.cls.has('etb-panning')], [null, false]);
  f('onPointerDown', 24, 400, 300);
  f('onPointerDown', 25, 600, 300);
  f('onPointerMove', 25, 100000, 300);
  s.eq('pinched apart: no further in than the buttons go', zoom(), 2.5);
  f('onPointerMove', 25, 401, 300);
  s.eq('and together: no further out', zoom(), 0.2);
  f('onPointerCancel', 24, 400, 300);
  f('onPointerCancel', 25, 401, 300);
  s.eq('cancelled: done', s.c._etbPan, null);
  s.click('Re-layout');
  s.eq('Re-layout: the fit at the top left again', [(s.c.state.etb_zoom || {})[key], (s.c.state.etb_pan || {})[key]], [undefined, undefined]);
  /* a wheel or a press arms an area the pointer hasn't come over */
  const el2 = area();
  s.fire(wrap(), 'onWheel', { currentTarget: el2, deltaY: -100 });
  s.eq('a wheel arms the graph area too', el2.listeners.length, 1);
  const el3 = area();
  ptr('onPointerDown', 500, 300, { currentTarget: el3 });
  ptr('onPointerUp', 500, 300, { currentTarget: el3 });
  s.eq('so does pressing on it', el3.listeners.length, 1);
  /* full screen: the area takes the room left; the wheel works there the same */
  s.click('Full screen');
  s.eq('full screen: no fixed height', [EV().g.area, wrap().attrs.style || ''], ['', '']);
  const fz = zoom(), f0 = under(cx, cy);
  wheel({ deltaY: -100 });
  s.ok(zoom() > fz && near(under(cx, cy), f0), 'the wheel zooms around the pointer in full screen');
  s.click('Exit full screen');
  s.click('Fit');
  s.eq('nothing saved', [JSON.stringify(doc()).includes('etb_zoom'), JSON.stringify(doc()).includes('etb_pan')], [false, false]);
  /* a short graph (the first experiment of an objective that had none): the area is never less than 240 px tall */
  openObj('DIV-EL', 'OBJ-EL-2026Q4-02');
  goExp();
  s.ok(!bagOf(s.c.ctx.objId), 'an objective with no logic tree yet');
  writeFirst('First light map'); s.c.closeAllSheets(); s.render();
  if (!EV().isGraph) s.click('Graph');
  s.ok(EV().g.H * s.c._etbG.fitZ + 2 < 240, 'one experiment: shorter than 240 px at its fit (' + Math.round(EV().g.H * s.c._etbG.fitZ) + ' px)');
  s.eq('the area is 240 px tall all the same', [EV().g.area, wrap().attrs.style], ['height:240px', 'height:240px']);
  s.clean('pan and zoom');
});

/* ------------------------------------------------ the Experiments tab's order (November 3) */
s.step('Experiments tab: Current step, then Logic trees (with Manage trees and New tree), then the logic tree', () => {
  fresh(); goExp();
  const at = (k) => s.els.findIndex((el) => el.attrs['data-k'] === k);
  s.ok(at('current-step') >= 0 && at('current-step') < at('logic-trees') && at('logic-trees') < at('etb'), 'Current step, Logic trees, the logic tree, in that order');
  const panel = s.find((el) => el.attrs['data-k'] === 'logic-trees');
  s.eq('the panel, its trees counted', [panel.attrs['aria-label'], textOf(s.find((el) => el.tag === 'h2' && textOf(el) === 'Logic trees', { within: 'logic-trees' })), textOf(s.find((el) => /\bcnt\b/.test(el.attrs.class || ''), { within: 'logic-trees' }))], ['Logic trees', 'Logic trees', '2']);
  s.eq('Manage trees and New tree are in it, not in Current step', [s.has('Manage trees', { within: 'logic-trees', handler: 'onClick' }), s.has('New tree', { within: 'logic-trees', handler: 'onClick' }), s.has('Manage trees', { within: 'current-step' }), s.has('New tree', { within: 'current-step' })], [true, true, false, false]);
  s.eq('so are the trees, the open one pressed', s.all((el) => el.tag === 'button' && el.on.onClick && /\bstep-tree\b/.test(el.attrs.class || ''), { within: 'logic-trees' }).map((el) => [textOf(el).split(' ')[0], String(el.attrs['aria-pressed'])]), [['Cell', 'true'], ['Crossover', 'false']]);
  s.click('~Crossover margin at 30 bar', { within: 'logic-trees', tag: 'button' });
  s.eq('picking one opens it below', [bagOf(OBJ).activeTid, EV().st.title], ['t_xover', 'Crossover margin at 30 bar']);
  s.click('New tree', { within: 'logic-trees' });
  s.type('Name', 'Membrane crossover');
  s.click('Create tree');
  s.eq('New tree adds one, counted, and opens it', [textOf(s.find((el) => /\bcnt\b/.test(el.attrs.class || ''), { within: 'logic-trees' })), bagOf(OBJ).trees[2].name, bagOf(OBJ).activeTid === bagOf(OBJ).trees[2].tid], ['3', 'Membrane crossover', true]);
  s.click('Manage trees', { within: 'logic-trees' });
  s.eq('Manage trees opens the manager', sheetKind(), 'step.trees');
  s.click('Done');
  /* read-only: the trees still switch; nothing to manage or add */
  setRo(true);
  s.eq('read-only: the trees, no Manage trees or New tree', [at('logic-trees') > at('current-step'), s.has('Manage trees'), s.has('New tree'), s.all((el) => /\bstep-tree\b/.test(el.attrs.class || ''), { within: 'logic-trees' }).length], [true, false, false, 3]);
  setRo(false);
  /* an objective with no tree yet: New tree and a word on how to start; read-only, no panel at all */
  openObj('DIV-EL', 'OBJ-EL-2026Q4-02');
  goExp();
  s.eq('no tree yet: the panel offers New tree and says how to start', [at('logic-trees') > at('current-step'), ST().treeCount, s.has('New tree', { within: 'logic-trees', handler: 'onClick' }), s.has('Manage trees'), s.has('No logic trees yet. Create one with New tree, or add an experiment below to start the first.')], [true, '0', true, false, true]);
  setRo(true);
  s.eq('read-only with no tree: no panel', at('logic-trees'), -1);
  setRo(false);
  s.clean('order');
});

/* ------------------------------------------------ the Waterfall (October 22) */
s.step('Waterfall: drawn at its area’s width; a name that fits neither in nor along its bar goes beside it, clear of it', () => {
  fresh(); goExp();
  s.click('Waterfall');
  const wf = () => EV().wf;
  const svgEl = () => s.find((el) => el.attrs['aria-label'] === 'Waterfall timeline of the experiments');
  /* nothing measured yet (no page here): 920 wide, as before */
  s.eq('unmeasured: 920 wide', [wf().W, wf().vb, String(svgEl().attrs.width)], [920, '0 0 920 ' + wf().H, '920']);
  /* measured: the area's width, never under 680 (the area then scrolls); the height doesn't depend on it */
  const H0 = wf().H;
  s.c._etbWfW = 1398; s.render();
  s.eq('drawn at the width measured', [wf().W, wf().vb, String(svgEl().attrs.width), wf().H], [1398, '0 0 1398 ' + H0, '1398', H0]);
  s.c._etbWfW = 500; s.render();
  s.eq('never under 680', wf().W, 680);
  /* where each name goes, at every width: in its bar, along it (the bar drawn longer), after it as drawn, or before
     it clear of the arrow; with room on neither side, on the roomier one, cut short with an ellipsis */
  const placed = (widths) => { const seen = {}, bad = [];
  widths.forEach((w) => {
    s.c._etbWfW = w; s.render();
    const plotL = 156, plotR = wf().W - 26;
    wf().rows.filter((r) => r.isExp).forEach((r) => {
      if (r.inside === r.outside) bad.push(w + ' ' + r.text + ': in and out');
      if (r.inside) { if (r.cut) bad.push(w + ' ' + r.text + ': cut inside'); seen[r.ext ? 'along' : 'in'] = 1; return; }
      const est = r.text.length * 6.6, xe = r.bx + r.bw, T = 0.25;
      const ra = plotR - (xe + 8), rb = (r.bx - 14) - (plotL + 4), after = r.oanchor === 'start', room = after ? ra : rb;
      if (after ? Math.abs(r.ox - (xe + 8)) > 0.11 : Math.abs(r.ox - (r.bx - 14)) > 0.11) bad.push(w + ' ' + r.text + ': not beside its bar');
      if (!r.cut) {
        if (r.otext !== r.text || est > room + T) bad.push(w + ' ' + r.text + ': whole without room');
        if (!after && est <= ra - T) bad.push(w + ' ' + r.text + ': before though it fit after');
      } else {
        if (est <= ra - T || est <= rb - T) bad.push(w + ' ' + r.text + ': cut though it fit');
        if (room < Math.max(ra, rb) - T) bad.push(w + ' ' + r.text + ': cut on the smaller side');
        if (!/…$/.test(r.otext) || r.otext.length * 6.6 > room + T || r.otext.length < 8 || r.text.indexOf(r.otext.slice(0, -1)) !== 0) bad.push(w + ' ' + r.text + ': cut wrong (' + r.otext + ')');
      }
      seen[(after ? 'after' : 'before') + (r.cut ? ' cut' : '')] = 1;
    });
  });
  return { seen: Object.keys(seen).sort(), bad: bad }; };
  const sample = placed([680, 800, 920, 1080, 1398, 2200]);
  s.eq('every name placed by the rule', sample.bad, []);
  s.eq('the sample trees use each placement', sample.seen, ['along', 'before', 'in']);
  s.c._etbWfW = 680; s.render();
  const outs = () => s.all((el) => el.tag === 'text' && /\betb-wf-out\b/.test(el.attrs.class || '')).map((el) => textOf(el));
  const shown = () => wf().rows.filter((r) => r.isExp && r.outside).map((r) => r.otext + (r.cut ? ' ' + r.text : ''));
  s.eq('a name beside its bar shows as placed', outs(), shown());
  /* a bar too short to draw (planned and completed the same day) is drawn 18 wide; a name beside it starts after that */
  s.c._etbWfW = 920; s.render();
  s.click('JSON');
  const t = JSON.parse(EV().js.text);
  const rid = Object.keys(t.experiments).find((k) => t.experiments[k].code === 'EXP-1');
  t.experiments[rid].completed_date = t.experiments[rid].planned_date;
  t.experiments[rid].name = 'A name far too long to go in or along a bar this short, by design';
  s.type('Raw model', JSON.stringify(t));
  s.click('Apply changes');
  s.click('Waterfall');
  const r1 = wf().rows.find((r) => r.isExp && r.text.indexOf('EXP-1 A name far too long') === 0);
  s.eq('a day-long bar: drawn 18 wide, its name after it', [r1.bw, r1.outside, r1.oanchor], [18, true, 'start']);
  s.ok(Math.abs(r1.ox - (r1.bx + 18 + 8)) <= 0.11, 'the name starts 8 past the bar as drawn, not inside it (' + r1.ox + ' vs ' + r1.bx + ')');
  /* names with room on neither side: cut short on the roomier one, the whole name kept as the hover title */
  s.click('JSON');
  const t2 = JSON.parse(EV().js.text);
  const longName = (k) => 'Map cell voltages again under every load step and hold, with the full stack instrumented end to end ' + k;
  Object.keys(t2.experiments).forEach((k) => { const e = t2.experiments[k]; if (e.code === 'EXP-1' || e.code === 'EXP-1·R1') e.name = longName(e.code); });
  s.type('Raw model', JSON.stringify(t2));
  s.click('Apply changes');
  s.click('Waterfall');
  const cuts = placed([680, 800]);
  s.eq('long names: placed by the rule, cut on either side', [cuts.bad, cuts.seen.filter((x) => / cut$/.test(x))], [[], ['after cut', 'before cut']]);
  s.c._etbWfW = 680; s.render();
  s.eq('a cut name shows cut, its whole name after it', outs(), shown());
  s.ok(wf().rows.filter((r) => r.isExp && r.cut).every((r) => s.has((el) => el.tag === 'title' && textOf(el) === r.text)), 'each cut name keeps the whole of it as its hover title');
  /* the measuring: once drawn, the chart's area is measured and the chart drawn again at that width; a resize of the
     window measures again; one listener however often it is drawn */
  const area = { clientWidth: 1203.4 }, listeners = {};
  global.document = { querySelector: (q) => (q === '[data-k="etb"] .etb-wfwrap' ? area : null) };
  global.window.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
  try {
    s.c._etbWfW = undefined; s.render();
    s.eq('drawn first at 920', wf().W, 920);
    const rev0 = s.c.state.rev || 0;
    s.advance(20);
    s.eq('then at its area’s width (the page told to draw again)', [wf().W, (s.c.state.rev || 0) > rev0], [1203, true]);
    s.eq('one resize listener', (listeners.resize || []).length, 1);
    area.clientWidth = 1000;
    listeners.resize[0]();
    s.advance(20);
    s.eq('a resize draws it again at the new width', wf().W, 1000);
    s.render(); s.render(); s.advance(20); s.render(); s.advance(20);
    s.eq('drawing again adds no listener and changes nothing', [listeners.resize.length, wf().W], [1, 1000]);
    const rev1 = s.c.state.rev || 0;
    s.render(); s.advance(20);
    s.eq('the same width measured: the page isn’t drawn again', s.c.state.rev || 0, rev1);
    area.clientWidth = 0;
    listeners.resize[0](); s.advance(20);
    s.eq('an area not on screen (0 wide) keeps the last width', wf().W, 1000);
  } finally { delete global.document; delete global.window.addEventListener; }
  s.clean('waterfall');
});

/* ------------------------------------------------ every handler site in my files was fired */
(function coverage() {
  const parsed = s.parsed; const mine = [];
  (function collect(n) { if (n.attrs) for (const k of Object.keys(n.attrs)) if (k.startsWith('on')) { const hit = parsed.srcmap[n.line]; if (hit && /mods\/(step|etb)\//.test(hit[0])) mine.push({ key: k + '@' + n.line, at: hit[0] + ':' + hit[1] + ' ' + k }); } (n.kids || []).forEach(collect); })(parsed.tree);
  const missed = mine.filter((m) => !HIT.has(m.key));
  s.eq('handler sites in mods/step and mods/etb fired (' + mine.length + ')', missed.map((m) => m.at), []);
})();
done();

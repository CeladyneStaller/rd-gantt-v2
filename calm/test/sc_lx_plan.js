/* Products and models through the layers, the Gantt's Milestones chip and add buttons, a shared milestone and a passed-up
   slip on the Overview, on Planning's board (December 17, 2026; claude/layers-across-apps.md, decided P-1 A, P-2 as
   Corey set it, P-3 A, G-1 A, G-2 A, R-1 A, O-1 A, O-2 A), clicking the real controls on the sample (Tuesday October
   13, 2026).
   P-1: an initiative with no product or model of its own takes the nearest one above it, and its objectives and
   milestones take it through it: the Product filter, Custom grouping, the Overview's blocks and scores follow.
   P-2: under another initiative, Edit initiative offers any product of its division and their models; the empty choice
   says what it inherits; a product equal to the inherited one is stored blank; what is shown as inherited follows a
   change of Sits under or Initiative. P-3: a move to another division clears the old division's products in the moved
   branch, named in the move warning first. G-1, G-2: Milestones in the toolbar, on at every visit, takes every diamond
   off the chart and the key, greys the paused chip, and Export starts without them. R-1: Add objective is a circle +,
   Add initiative a bar +. O-1: a milestone in two initiatives counts and shows in both divisions and both product
   blocks; O-2: a slip from an initiative under it says where it comes from.
     node test/sc_lx_plan.js out/Plan-A.dc.html */
const { Sim, done } = require('./dc');

const file = process.argv[2] || 'out/Plan-A.dc.html';
const DAY = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
let STORE = {};
const useStore = () => { global.window.localStorage = { getItem: (k) => (k in STORE ? STORE[k] : null), setItem: (k, v) => { STORE[k] = String(v); }, removeItem: (k) => { delete STORE[k]; } }; };
let s = new Sim(file);
useStore();
console.log('board:', file);

const IN = { within: 'Editor' };
const sheet = () => s.c.sheet();
const sheetKind = () => { const t = sheet(); return t ? t.kind : ''; };
const closeAll = () => { s.c.closeAllSheets(); s.render(); };
const goView = (v) => s.click(v, { tag: 'button', within: 'Views' });
const rows = () => s.vals.pgt.rows;
const row = (k) => rows().find((r) => r.key === k) || null;
const keys = () => rows().map((r) => r.key);
const P = () => s.c.D.portfolio;
const ini = (id) => P().initiatives.find((x) => x.id === id) || null;
const obj = (id) => P().objectives.find((x) => x.id === id) || null;
const level = (lv) => s.click(lv, { tag: 'button', within: '~Collapse' });
const field = (k) => (s.vals.ped.edit.fields || []).find((f) => f.key === k);
const opts = (k) => field(k).opts.map((o) => o.label);
const toast = () => { const t = s.c.state.toasts || []; return t.length ? t[t.length - 1].text : ''; };
const RD = () => s.ns.RD;
const edit = (type, id) => { closeAll(); s.ns.PED.open(s.c, s.c.ctx, type, id); s.render(); };
const msChip = () => s.find((el) => el.tag === 'button' && el.attrs['data-help'] === 'pgt.showMs');
const msClick = () => s.fire(msChip(), 'onClick');   // the toolbar's chip (the sidebar has a Milestones view too)

/* December 16's layers (Coating line commissioning under Roll-to-roll membrane scale-up, model HP6-12; Inline thickness
   gauge under that; neither with a product or model of its own), the Humidity test rig in Low-humidity durability and
   Tera component lock, and Edge seal redesign, its own product HP membrane, with one objective */
function layer() {
  s.c.mutate((D) => {
    const PP = D.portfolio;
    PP.initiatives.push(
      { id: 'INIT-FC-01-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-01', name: 'Coating line commissioning', desc: '', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2027-02-26'), productId: null, modelId: null, order: 3 },
      { id: 'INIT-FC-01-B', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Inline thickness gauge', desc: '', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-03-19'), productId: null, modelId: null, order: 4 },
      { id: 'INIT-FC-03', divisionId: 'DIV-FC', name: 'Edge seal redesign', desc: '', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-02-26'), productId: 'PRD-FC-1', modelId: null, order: 5 });
    const ob = (id, init, st, a, b, q) => ({ id: id, divisionId: 'DIV-FC', initiativeId: init, quarter: q || '2026Q4', statement: st, owner: ['erin@celadyne.com'], plannedStart: DAY(a), plannedEnd: DAY(b), milestoneIds: [], productId: null, modelId: null });
    PP.objectives.push(
      ob('OBJ-FC-2026Q4-06', 'INIT-FC-01-A', 'Commission the second coating head', '2026-11-02', '2026-12-18'),
      ob('OBJ-FC-2027Q1-02', 'INIT-FC-01-B', 'Match the inline gauge to offline micrometry', '2027-01-04', '2027-03-12', '2027Q1'),
      ob('OBJ-FC-2026Q4-07', 'INIT-FC-03', 'Halve the edge-seal leak rate', '2026-11-09', '2026-12-18'));
    PP.milestones.push(
      { id: 'MS-FC-01-B1', initiativeId: 'INIT-FC-01-B', name: 'Gauge installed on the line', plannedDate: DAY('2026-12-11'), completedDate: null, trl: null, mrl: null, order: 3 },
      { id: 'MS-FC-02-X1', initiativeId: 'INIT-FC-02', alsoIn: ['INIT-EL-01'], name: 'Humidity test rig delivered', plannedDate: DAY('2026-11-06'), completedDate: null, trl: null, mrl: null, order: 1, external: true, partner: 'Apex Test Systems' });
    D.docs['EXEC-DIV-FC'].keyResults.push(
      { id: 'KR-FC-2026Q4-06-1', objectiveId: 'OBJ-FC-2026Q4-06', statement: 'Second head running at line speed', trackingType: 'percentage', progress: 72, order: 1 },
      { id: 'KR-FC-2027Q1-02-1', objectiveId: 'OBJ-FC-2027Q1-02', statement: 'Gauge within 0.5 µm of micrometry', trackingType: 'percentage', progress: 30, order: 1 },
      { id: 'KR-FC-2026Q4-07-1', objectiveId: 'OBJ-FC-2026Q4-07', statement: 'Leak rate under 0.5 sccm', trackingType: 'percentage', progress: 40, order: 1 });
  }, { quiet: true });
}
function fresh() {
  s = new Sim(file);
  STORE = {};
  useStore();
  layer();
  s.render();
}
fresh();

/* ================================================================== P-1: through the layers */
s.step('P-1: the Product filter keeps the initiatives under Roll-to-roll, which inherit HP6-12, and their work', () => {
  goView('Gantt'); level('Objectives');
  s.type('Product', 'PRD-FC-1');
  const k = keys();
  ['initiative:INIT-FC-01-A', 'initiative:INIT-FC-01-B', 'objective:OBJ-FC-2026Q4-06', 'objective:OBJ-FC-2027Q1-02', 'milestone:MS-FC-01-B1'].forEach((x) => s.ok(k.indexOf(x) >= 0, 'HP membrane shows ' + x));
  s.type('Product', 'PRD-EL-1');
  s.ok(!keys().some((x) => /INIT-FC-01-|OBJ-FC-2026Q4-06|OBJ-FC-2027Q1-02/.test(x)), 'Tera stack does not');
  s.type('Product', '');
  s.eq('the engine: their product and model', ['OBJ-FC-2026Q4-06', 'OBJ-FC-2027Q1-02'].map((id) => [RD().effProduct(obj(id), P()), RD().effModel(obj(id), P())]), [['PRD-FC-1', 'MDL-FC-1-1'], ['PRD-FC-1', 'MDL-FC-1-1']]);
  s.eq('the gauge’s milestone too', RD().effModel(P().milestones.find((m) => m.id === 'MS-FC-01-B1'), P()), 'MDL-FC-1-1');
  s.clean('product filter');
});

s.step('P-1: Custom grouping by model puts their objectives under HP6-12', () => {
  s.c.setState({ group: { mode: 'custom', dims: ['model'] } }); s.render();
  level('Objectives');
  const k = keys(), g = k.indexOf('grp:/model:MDL-FC-1-1');
  s.ok(g >= 0, 'an HP6-12 group');
  const after = k.slice(g + 1), next = after.findIndex((x) => /^grp:/.test(x)), inG = next < 0 ? after : after.slice(0, next);
  s.ok(inG.indexOf('objective:OBJ-FC-2026Q4-06') >= 0 && inG.indexOf('objective:OBJ-FC-2027Q1-02') >= 0, 'both objectives in it');
  s.c.setState({ group: { mode: 'hierarchy', dims: ['division'] } }); s.render();
});

s.step('P-1: the Overview counts them in HP6-12 and HP membrane, and shows them in HP membrane’s block', () => {
  goView('Overview');
  const em = s.c.ctx.em;
  const both = ['OBJ-FC-2026Q4-06', 'OBJ-FC-2027Q1-02'];
  const withThem = RD().sliceScore('model', 'MDL-FC-1-1', P(), em, null);
  const without = (() => { const PP = JSON.parse(JSON.stringify(P())); PP.objectives = PP.objectives.filter((o) => both.indexOf(o.id) < 0); return RD().sliceScore('model', 'MDL-FC-1-1', PP, RD().withPortfolio(PP, s.c.D.docs), null); })();
  s.ok(withThem != null && without != null && withThem !== without, 'HP6-12’s score takes them in');
  const fc = s.vals.pov.groups.find((g) => g.id === 'DIV-FC');
  const hp = fc.blocks.find((b) => b.label === 'HP membrane');
  s.ok(hp.objs.some((t) => t.id === 'OBJ-FC-2026Q4-06'), 'Commission the second coating head is in HP membrane’s block');
  s.ok(!fc.blocks.some((b) => b.label === 'Unclassified' && b.objs.some((t) => t.id === 'OBJ-FC-2026Q4-06')), 'not Unclassified');
});

/* ================================================================== P-2: Edit initiative under another */
s.step('P-2: an initiative under another shows what it inherits, and offers its division’s products', () => {
  goView('Gantt');
  edit('initiative', 'INIT-FC-01-B');
  s.eq('shown inherited', [field('productId').v, field('modelId').v], ['PRD-FC-1', 'MDL-FC-1-1']);
  s.eq('its hint', field('productId').hint, 'Inherited from Roll-to-roll membrane scale-up, two levels up. Leave it to keep inheriting, or pick any Fuel Cell product.');
  s.eq('Product: Fuel Cell’s products, None says what it inherits', opts('productId'), ['None: inherit HP6-12', 'HP membrane']);
  s.eq('Model: Fuel Cell’s models', opts('modelId'), ['None', 'HP membrane, HP6-12']);
  s.click('Save initiative', { tag: 'button' });
  s.eq('saved unchanged: still blank, still inheriting', [ini('INIT-FC-01-B').productId, ini('INIT-FC-01-B').modelId], [null, null]);
  edit('initiative', 'INIT-FC-01-A');
  s.eq('one level up', field('productId').hint, 'Inherited from Roll-to-roll membrane scale-up, the initiative above it. Leave it to keep inheriting, or pick any Fuel Cell product.');
  s.type('Model', 'MDL-FC-1-1', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('picking the inherited model again stores it blank', [ini('INIT-FC-01-A').productId, ini('INIT-FC-01-A').modelId], [null, null]);
  edit('initiative', 'INIT-FC-01');
  s.eq('a top-level initiative: every product, as before', opts('productId'), ['None', 'HP membrane', 'Tera stack', 'Tera system']);
  closeAll();
  s.clean('p-2 inherited');
});

s.step('P-2: under Roll-to-roll (HP6-12), Edge seal redesign keeps its own product, HP membrane', () => {
  edit('initiative', 'INIT-FC-03');
  s.type('Sits under', 'INIT-FC-01', IN);
  s.eq('its own, kept', [field('productId').v, field('modelId').v], ['PRD-FC-1', '']);
  s.eq('its hint', field('productId').hint, 'Its own. Any Fuel Cell product can be set here.');
  s.eq('the choices', opts('productId'), ['None: inherit HP6-12', 'HP membrane']);
  s.click('Save initiative', { tag: 'button' });
  s.eq('saved under Roll-to-roll with HP membrane', [ini('INIT-FC-03').parentId, ini('INIT-FC-03').productId, ini('INIT-FC-03').modelId], ['INIT-FC-01', 'PRD-FC-1', null]);
  s.eq('the plain message', toast(), 'Initiative saved.');
  s.eq('its objective counts toward HP membrane, not HP6-12', [RD().effProduct(obj('OBJ-FC-2026Q4-07'), P()), RD().effModel(obj('OBJ-FC-2026Q4-07'), P())], ['PRD-FC-1', null]);
  edit('initiative', 'INIT-FC-03');
  s.type('Product', '', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('None: it inherits HP6-12, and so does its objective', [ini('INIT-FC-03').productId, RD().effModel(obj('OBJ-FC-2026Q4-07'), P())], [null, 'MDL-FC-1-1']);
  s.clean('p-2 own');
});

s.step('P-1: what is shown as inherited follows a change of Sits under, and of an objective’s initiative', () => {
  fresh(); goView('Gantt');
  edit('initiative', 'INIT-FC-01-A');
  s.eq('inherits HP6-12', [field('productId').v, field('modelId').v], ['PRD-FC-1', 'MDL-FC-1-1']);
  s.type('Sits under', '', IN);
  s.eq('directly under Fuel Cell: nothing to inherit', [field('productId').v, field('modelId').v, field('productId').hasHint], ['', '', false]);
  s.type('Sits under', 'INIT-FC-03', IN);
  s.eq('under Edge seal redesign: its product', [field('productId').v, field('modelId').v], ['PRD-FC-1', '']);
  s.ok(/^Inherited from Edge seal redesign, the initiative above it/.test(field('productId').hint), 'from Edge seal redesign');
  s.click('Save initiative', { tag: 'button' });
  s.eq('stored blank: it inherits from Edge seal redesign', [ini('INIT-FC-01-A').parentId, ini('INIT-FC-01-A').productId, ini('INIT-FC-01-A').modelId], ['INIT-FC-03', null, null]);
  fresh(); goView('Gantt');
  edit('objective', 'OBJ-FC-2027Q1-02');
  s.eq('an objective two levels under HP6-12', [field('productId').v, field('modelId').v], ['PRD-FC-1', 'MDL-FC-1-1']);
  s.eq('its hint', field('productId').hint, 'Inherited from Roll-to-roll membrane scale-up, above its initiative. Leave it to keep inheriting.');
  s.click('Save objective', { tag: 'button' });
  s.eq('saved unchanged: blank, still inheriting', [obj('OBJ-FC-2027Q1-02').productId, obj('OBJ-FC-2027Q1-02').modelId], [null, null]);
  edit('objective', 'OBJ-FC-2026Q4-07');
  s.eq('in Edge seal redesign: HP membrane', [field('productId').v, field('modelId').v], ['PRD-FC-1', '']);
  s.type('Initiative', 'INIT-FC-01-B', IN);
  s.eq('moved to Inline thickness gauge: HP6-12 shown', [field('productId').v, field('modelId').v], ['PRD-FC-1', 'MDL-FC-1-1']);
  s.click('Save objective', { tag: 'button' });
  s.eq('saved blank: it inherits HP6-12 there', [obj('OBJ-FC-2026Q4-07').initiativeId, obj('OBJ-FC-2026Q4-07').productId, obj('OBJ-FC-2026Q4-07').modelId], ['INIT-FC-01-B', null, null]);
  s.clean('follows');
});

/* ================================================================== P-3: a move to another division */
s.step('P-3: Edge seal redesign moved to Electrolyzer, under Stack cost-down: HP membrane is cleared, named first', () => {
  fresh(); goView('Gantt');
  edit('initiative', 'INIT-FC-03');
  s.type('Division', 'DIV-EL', IN);
  s.type('Sits under', 'INIT-EL-02', IN);
  s.eq('Electrolyzer’s products, and HP membrane until saved', opts('productId'), ['None: inherit Tera stack', 'Tera stack', 'Tera system', 'HP membrane, cleared when saved']);
  s.eq('the field still shows it', field('productId').v, 'PRD-FC-1');
  s.eq('its hint', field('productId').hint, 'HP membrane is a Fuel Cell product, so saving clears it: it will inherit Tera stack from Stack cost-down.');
  s.click('Save initiative', { tag: 'button' });
  s.eq('the move warning names it', s.vals.ped.edit.warn, 'Moving this initiative from Fuel Cell to Electrolyzer. Its 1 objective stays in Fuel Cell. It’ll show under Electrolyzer here but remain in Fuel Cell in the execution app. Its product, HP membrane, is a Fuel Cell one, so it will be cleared: it will inherit Tera stack from Stack cost-down. Select Move anyway to go ahead.');
  s.eq('nothing moved yet', [ini('INIT-FC-03').divisionId, ini('INIT-FC-03').productId], ['DIV-FC', 'PRD-FC-1']);
  s.click('Move anyway', { tag: 'button' });
  s.eq('moved, its product cleared', [ini('INIT-FC-03').divisionId, ini('INIT-FC-03').parentId, ini('INIT-FC-03').productId, ini('INIT-FC-03').modelId], ['DIV-EL', 'INIT-EL-02', null, null]);
  s.eq('the message', toast(), 'Initiative saved. Its product, HP membrane, is a Fuel Cell one, so it was cleared: it inherits Tera stack from Stack cost-down.');
  s.eq('it inherits Tera stack', RD().effProduct(ini('INIT-FC-03'), P()), 'PRD-EL-1');
  s.clean('p-3 one');
});

s.step('P-3: Roll-to-roll moved to Electrolyzer with the initiatives under it: every Fuel Cell product in the branch cleared', () => {
  fresh(); goView('Gantt');
  s.c.mutate((D) => { D.portfolio.initiatives.find((x) => x.id === 'INIT-FC-01-A').productId = 'PRD-FC-1'; }, { quiet: true });
  edit('initiative', 'INIT-FC-01');
  s.type('Division', 'DIV-EL', IN);
  s.eq('directly under Electrolyzer, its own model until saved', opts('modelId'), ['None', 'HP membrane, HP6-12, cleared when saved']);
  s.eq('its hint', field('productId').hint, 'HP6-12 is a Fuel Cell model, so saving clears it.');
  s.click('Save initiative', { tag: 'button' });
  s.ok(/Their Fuel Cell products will be cleared, and they inherit from above: its own model HP6-12 and Coating line commissioning’s product HP membrane\. Select Move anyway to go ahead\.$/.test(s.vals.ped.edit.warn), 'the warning names both');
  s.click('Move anyway', { tag: 'button' });
  s.eq('all three in Electrolyzer, both cleared', ['INIT-FC-01', 'INIT-FC-01-A', 'INIT-FC-01-B'].map((id) => [ini(id).divisionId, ini(id).productId || null, ini(id).modelId || null]),
    [['DIV-EL', null, null], ['DIV-EL', null, null], ['DIV-EL', null, null]]);
  s.eq('the message', toast(), 'Initiative saved. Its model, HP6-12, is a Fuel Cell one, so it was cleared. Coating line commissioning now inherits from above.');
  s.clean('p-3 branch');
});

s.step('P-3: an initiative that only inherits names no product when it moves; a product to clear warns alone', () => {
  fresh(); goView('Gantt');
  edit('initiative', 'INIT-FC-01-A');
  s.type('Division', 'DIV-EL', IN);
  s.eq('nothing above it there: nothing shown', [field('productId').v, field('modelId').v, field('productId').hasHint], ['', '', false]);
  s.click('Save initiative', { tag: 'button' });
  s.ok(/^Moving this initiative and the 1 initiative under it from Fuel Cell to Electrolyzer\./.test(s.vals.ped.edit.warn) && !/cleared/.test(s.vals.ped.edit.warn), 'its objectives stay, no product named: ' + s.vals.ped.edit.warn);
  closeAll();
  s.c.mutate((D) => { D.portfolio.objectives = D.portfolio.objectives.filter((o) => o.id !== 'OBJ-FC-2026Q4-07'); }, { quiet: true });
  edit('initiative', 'INIT-FC-03');
  s.type('Division', 'DIV-EL', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('no objective left behind, a product to clear: warned', s.vals.ped.edit.warn, 'Moving this initiative from Fuel Cell to Electrolyzer. Its product, HP membrane, is a Fuel Cell one, so it will be cleared. Select Move anyway to go ahead.');
  s.click('Move anyway', { tag: 'button' });
  s.eq('moved, directly under Electrolyzer, cleared', [ini('INIT-FC-03').divisionId, ini('INIT-FC-03').parentId || null, ini('INIT-FC-03').productId], ['DIV-EL', null, null]);
  s.eq('the message', toast(), 'Initiative saved. Its product, HP membrane, is a Fuel Cell one, so it was cleared.');
});

s.step('P-3: a move within the division keeps every product; one with nothing to clear and no objective left warns nothing', () => {
  fresh(); goView('Gantt');
  edit('initiative', 'INIT-FC-03');
  s.type('Sits under', 'INIT-FC-01-B', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('no warning, saved', [sheetKind(), ini('INIT-FC-03').parentId, ini('INIT-FC-03').productId], ['', 'INIT-FC-01-B', 'PRD-FC-1']);
  s.c.mutate((D) => { D.portfolio.objectives = D.portfolio.objectives.filter((o) => o.id !== 'OBJ-FC-2026Q4-07'); D.portfolio.initiatives.find((x) => x.id === 'INIT-FC-03').productId = null; }, { quiet: true });
  edit('initiative', 'INIT-FC-03');
  s.type('Division', 'DIV-EL', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('moved at once', [sheetKind(), ini('INIT-FC-03').divisionId], ['', 'DIV-EL']);
});

/* ================================================================== G-1, G-2: the Milestones chip */
s.step('G-1: Milestones, on at first, takes every diamond off the chart and the key; bars and scores stay', () => {
  fresh(); goView('Gantt'); level('Objectives');
  const chip = () => s.find((el) => el.tag === 'button' && el.attrs['data-help'] === 'pgt.showMs');
  s.eq('on', [chip().attrs['aria-pressed'], /\bon\b/.test(chip().attrs.class)], ['true', true]);
  s.click('Expand all', { tag: 'button', within: '~Collapse' });
  const kinds = () => keys().filter((x) => /^(milestone|milestonekr|mstep):/.test(x)).length;
  s.ok(kinds() > 5 && keys().some((x) => /^milestonekr:/.test(x)) && keys().some((x) => /^mstep:/.test(x)), 'milestones, milestone key results and their steps show');
  s.ok(s.see('Milestone: planned date, then effective date'), 'the key has them');
  const geo = () => { const M = s.ns.PGT.model(s.c, s.c.ctx); const out = {}; (function w(l) { l.forEach((n) => { if (n.entity === 'initiative' || n.entity === 'objective') out[n.key] = n.g; w(n.kids || []); }); })(M.roots); return JSON.stringify(out); };
  const before = geo(), score = s.ns.RD.rollupInitiative('INIT-FC-01', P(), s.c.ctx.em);
  msClick();
  s.eq('off', chip().attrs['aria-pressed'], 'false');
  s.eq('no diamond rows', kinds(), 0);
  s.ok(!s.see('Milestone: planned date, then effective date') && !s.has((e) => e.tag === 'span' && /\bdia\b/.test(e.attrs.class || ''), { within: 'gantt-rows-legend' }), 'nor in the key');
  s.eq('bars and dates as they were', geo(), before);
  s.eq('scores as they were', s.ns.RD.rollupInitiative('INIT-FC-01', P(), s.c.ctx.em), score);
  const paused = s.find((el) => el.tag === 'button' && el.attrs['data-help'] === 'pgt.showPaused');
  s.eq('the paused chip greyed', paused.attrs.disabled, true);
  msClick();
  s.ok(kinds() > 5 && !s.find((el) => el.tag === 'button' && el.attrs['data-help'] === 'pgt.showPaused').attrs.disabled, 'back on, the paused chip too');
  s.clean('milestones chip');
});

s.step('G-2: on at every visit; nothing kept in the browser', () => {
  msClick();
  s.eq('off for now', s.c.state.pg_hideMs, true);
  s.ok(!Object.keys(STORE).some((k) => /mile/i.test(k) || /hideMs/.test(STORE[k])), 'not stored');
  const st = STORE;
  s = new Sim(file); STORE = st; useStore(); layer(); s.render(); goView('Gantt');
  s.eq('the next visit: on', [s.c.state.pg_hideMs || false, s.find((el) => el.tag === 'button' && el.attrs['data-help'] === 'pgt.showMs').attrs['aria-pressed']], [false, 'true']);
});

s.step('G-1: Export starts without milestones while the Gantt hides them; ticking brings them back for that image', () => {
  fresh(); goView('Gantt');
  const msBox = () => s.vals.pex.dlg.checks.find((c) => c.label === 'Milestones, with their dates');
  const pic = () => decodeURIComponent(String(s.vals.pex.dlg.src));
  s.click('Export image', { tag: 'button' });
  s.eq('Gantt showing them: ticked, no hint', [msBox().on, msBox().hasHint], [true, false]);
  s.ok(pic().indexOf('Gauge installed on the line') >= 0, 'the image has them');
  closeAll();
  msClick();
  s.click('Export image', { tag: 'button' });
  s.eq('hidden on the Gantt: unticked, saying why', [msBox().on, msBox().hint], [false, 'Unticked because the Gantt hides milestones. Tick to put them in this image.']);
  s.ok(pic().indexOf('Gauge installed on the line') < 0, 'the image leaves them out');
  s.check('~Milestones, with their dates', true);
  s.eq('ticked: back', [msBox().on, msBox().hasHint], [true, false]);
  s.ok(pic().indexOf('Gauge installed on the line') >= 0, 'the image has them again');
  closeAll();
  s.click('Export image', { tag: 'button' });
  s.eq('the next opening starts unticked again', msBox().on, false);
  s.check('~Milestones, with their dates', false);
  closeAll();
  msClick();
  s.click('Export image', { tag: 'button' });
  s.eq('the Gantt showing them again: the stored choice, ticked', msBox().on, true);
  closeAll();
});

/* ================================================================== R-1: the add buttons */
s.step('R-1: Add objective is a circle +, Add initiative a bar +, Add milestone the diamond +', () => {
  fresh(); goView('Gantt'); level('Objectives');
  const icon = (rk, label) => {
    const b = s.find((el) => el.tag === 'button' && el.attrs['aria-label'] === label, { within: rk });
    const svg = b.kids.find((k) => k.tag === 'svg');
    return svg ? svg.kids.map((k) => k.tag).join(' ') : '';
  };
  s.eq('an initiative’s row', ['Add objective here', 'Add milestone here', 'Add initiative under this one'].map((l) => icon('initiative:INIT-FC-01', l)), ['circle path', 'path path', 'rect path']);
  s.eq('a division’s Add initiative here: the bar +', icon('division:DIV-FC', 'Add initiative here'), 'rect path');
  s.eq('an objective’s Add objective under this one: the circle +', icon('objective:OBJ-FC-2026Q4-01', 'Add objective under this one'), 'circle path');
  s.eq('their flags', row('initiative:INIT-FC-01').acts.map((a) => [a.label, a.isAdd, a.isAddObj, a.isAddInit, a.isAddMs].join('/')),
    ['Edit initiative/false/false/false/false', 'Add objective here/false/true/false/false', 'Add milestone here/false/false/false/true', 'Add initiative under this one/false/false/true/false', 'Delete initiative/false/false/false/false']);
  s.click('Add objective here', { within: 'initiative:INIT-FC-01' });
  s.eq('the circle + adds an objective there', [sheetKind(), s.vals.ped.edit.title], ['ped.edit', 'Add objective']);
  closeAll();
  s.click('Add initiative under this one', { within: 'initiative:INIT-FC-01' });
  s.eq('the bar + adds an initiative under it', [sheetKind(), field('parentId').v], ['ped.edit', 'INIT-FC-01']);
  closeAll();
});

/* ================================================================== O-1, O-2: the Overview */
s.step('O-1: the rig counts in both divisions and shows in both product blocks; its details name both', () => {
  fresh(); goView('Overview');
  const card = (id) => { let c = null; s.vals.pov.units.forEach((u) => u.divs.forEach((d) => { if (d.id === id) c = d; })); return c; };
  const nMs = (id) => +String(card(id).meta).match(/(\d+) milestones?/)[1];
  const fc = nMs('DIV-FC'), el = nMs('DIV-EL');
  s.c.mutate((D) => { D.portfolio.milestones.find((m) => m.id === 'MS-FC-02-X1').alsoIn = []; }, { quiet: true }); s.render();
  s.eq('without its second initiative: one fewer in Electrolyzer only', [nMs('DIV-FC'), nMs('DIV-EL')], [fc, el - 1]);
  s.c.mutate((D) => { D.portfolio.milestones.find((m) => m.id === 'MS-FC-02-X1').alsoIn = ['INIT-EL-01']; }, { quiet: true }); s.render();
  const holds = (id) => s.ns.ITEMS.card(s.c, 'div', id, {}).parts.map((p) => JSON.stringify(p)).join(' ');
  s.ok(holds('DIV-EL').indexOf(el + ' milestones') >= 0, 'Electrolyzer’s card in Planning holds it too');
  const block = (div, label) => (s.vals.pov.groups.find((g) => g.id === div) || { blocks: [] }).blocks.find((b) => b.label === label) || { mss: [] };
  s.eq('in HP membrane’s block and Tera stack’s', [block('DIV-FC', 'HP membrane').mss.some((t) => t.id === 'MS-FC-02-X1'), block('DIV-EL', 'Tera stack').mss.some((t) => t.id === 'MS-FC-02-X1')], [true, true]);
  s.c.openSheet('pov.detail', { type: 'milestone', id: 'MS-FC-02-X1' }); s.render();
  const d = s.vals.pov.detail;
  s.eq('its details: both initiatives, both products', [d.sub, d.badges.slice(1).map((b) => b.text)], ['Milestone, Low-humidity durability and Tera component lock', ['HP membrane', 'Tera stack']]);
  closeAll();
});

s.step('O-2: Fuel Cell’s most delayed initiatives say where a passed-up slip comes from', () => {
  s.c.openSheet('pov.detail', { type: 'division', id: 'DIV-FC' }); s.render();
  const cl = s.vals.pov.detail.delayed.find((x) => x.name === 'Coating line commissioning');
  s.eq('Coating line commissioning: from the gauge’s work', [cl.slip, cl.src, cl.hasSrc], ['+14 days', 'From Inline thickness gauge’s work, under it', true]);
  s.ok(s.see('From Inline thickness gauge’s work, under it'), 'on screen');
  const own = s.vals.pov.detail.delayed.filter((x) => x.name !== 'Coating line commissioning' && x.name !== 'Roll-to-roll membrane scale-up');
  s.ok(own.every((x) => !x.hasSrc), 'one late by its own work says nothing more');
  closeAll();
});

done();

/* Layered initiatives and shared milestones in Execution, and Link a metric's filter chips (December 17, 2026;
   claude/layers-across-apps.md, decided E-1 A, E-2 A, K-1 A), clicking the real controls on the sample (Tuesday
   October 13, 2026).
   E-1: Link a metric offers the targets of its objective's initiative and of every initiative above it, each above one
   under a heading of its own, their milestones' with them; a milestone shared into one says where else it is. K-1: chips
   above the list, one for each kind it offers, with counts; one at a time; the lit chip again, or All, shows every one;
   a chip that hides the pick clears it; one kind alone gets no chips. E-2: a KPI pulled from a project reads the
   project and every project under it; the Project list is a tree; its words and hint say so. Initiative metrics lists
   the division's initiatives as a tree; the objective's header names the initiative above its own.
     node test/sc_lx_exec.js out/Main.dc.html */
const { Sim, done } = require('./dc');

const file = process.argv[2] || 'out/Main.dc.html';
const DAY = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
let s = new Sim(file);
console.log('board:', file);
const ED = { within: 'Editor' };
const SHOW = { within: 'Show metrics from' };
const pickDiv = (name) => { s.click('key:exec.side.division'); return s.click('~' + name, { within: 'Divisions' }); };
const pickObj = (txt) => s.click('~' + txt, { within: 'Objectives' });
const tab = (name) => { if (!s.has(name, { tag: 'button' })) return s; return s.click(name, { tag: 'button' }); };
const ktOf = (key) => { const v = s.vals.kpi; const all = (v && v.tables) || []; return all.find((t) => t.key === key) || null; };
const openKR = (krId, label) => { if (!s.has((el) => el.attrs['data-k'] === 'kpi-t:keyResult:' + krId)) s.click('~' + label); return s; };
const lk = () => s.vals.kpi.lk;
const heads = () => lk().items.filter((i) => i.isHead).map((i) => i.label);
const opts = () => lk().items.filter((i) => !i.isHead);
const chips = () => lk().chips.map((c) => c.label + ' ' + c.n + (c.on === 'true' ? '*' : ''));
const pick = () => (s.c.sheet().d || {}).pick || '';
const closeAll = () => { s.c.closeAllSheets(); s.render(); };
const b = () => s.vals.pull.build;

/* December 16's layers under Roll-to-roll membrane scale-up and the shared Humidity test rig; targets on Coating line
   commissioning, on the gauge's install and on the rig; a key result measured by a KPI on the gauge objective */
function layer() {
  s.c.mutate((D) => {
    const PP = D.portfolio;
    PP.initiatives.push(
      { id: 'INIT-FC-01-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-01', name: 'Coating line commissioning', desc: '', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2027-02-26'), productId: null, modelId: null, order: 3 },
      { id: 'INIT-FC-01-B', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Inline thickness gauge', desc: '', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-03-19'), productId: null, modelId: null, order: 4 });
    const ob = (id, init, st, a, b2, q) => ({ id: id, divisionId: 'DIV-FC', initiativeId: init, quarter: q || '2026Q4', statement: st, owner: ['maya@celadyne.com'], plannedStart: DAY(a), plannedEnd: DAY(b2), milestoneIds: [], productId: null, modelId: null, order: 9 });
    PP.objectives.push(
      ob('OBJ-FC-2026Q4-06', 'INIT-FC-01-A', 'Commission the second coating head', '2026-11-02', '2026-12-18'),
      ob('OBJ-FC-2027Q1-02', 'INIT-FC-01-B', 'Match the inline gauge to offline micrometry', '2027-01-04', '2027-03-12', '2027Q1'));
    PP.milestones.push(
      { id: 'MS-FC-01-B1', initiativeId: 'INIT-FC-01-B', name: 'Gauge installed on the line', plannedDate: DAY('2026-12-11'), completedDate: null, trl: null, mrl: null, order: 3 },
      { id: 'MS-FC-02-X1', initiativeId: 'INIT-FC-02', alsoIn: ['INIT-EL-01'], name: 'Humidity test rig delivered', plannedDate: DAY('2026-11-06'), completedDate: null, trl: null, mrl: null, order: 1, external: true, partner: 'Apex Test Systems' });
    PP.kpis = PP.kpis || [];
    PP.kpis.push(
      { id: 'KPI-FC-01-A-1', objectiveId: null, hostType: 'initiative', hostId: 'INIT-FC-01-A', name: 'Coating thickness Cpk', targetType: 'demonstration', direction: 'up', target: 1.33, unit: '', isDefiner: true, groupId: null },
      { id: 'KPI-FC-01-B1-1', objectiveId: null, hostType: 'milestone', hostId: 'MS-FC-01-B1', name: 'Gauge repeatability', targetType: 'demonstration', direction: 'down', target: 0.3, unit: 'µm', isDefiner: true, groupId: null },
      { id: 'KPI-FC-02-X1-1', objectiveId: null, hostType: 'milestone', hostId: 'MS-FC-02-X1', name: 'Chamber RH control', targetType: 'demonstration', direction: 'down', target: 2, unit: '% RH', isDefiner: true, groupId: null });
    const FC = D.docs['EXEC-DIV-FC'];
    FC.keyResults.push(
      { id: 'KR-FC-2026Q4-06-1', objectiveId: 'OBJ-FC-2026Q4-06', statement: 'Second head running at line speed', trackingType: 'percentage', progress: 72, order: 1 },
      { id: 'KR-FC-2027Q1-02-1', objectiveId: 'OBJ-FC-2027Q1-02', statement: 'Gauge within 0.5 µm of micrometry', trackingType: 'kpi', order: 1 });
    FC.kpis.push({ id: 'KPI-FC-2027Q1-02-1-1', objectiveId: 'OBJ-FC-2027Q1-02', hostType: 'keyResult', hostId: 'KR-FC-2027Q1-02-1', name: 'Gauge offset vs micrometry', targetType: 'demonstration', direction: 'down', target: 0.5, unit: 'µm', order: 0 });
  }, { quiet: true });
}
function fresh() { s = new Sim(file); layer(); s.render(); }
fresh();

/* ================================================================== E-1, K-1: Link a metric */
s.step('E-1: the gauge objective links to its initiative’s targets and those of each initiative above it, each under a heading', () => {
  pickDiv('Fuel Cell'); pickObj('Match the inline gauge'); tab('Key results');
  openKR('KR-FC-2027Q1-02-1', 'KR1 Gauge within 0.5');
  s.click('Link a metric', { within: 'kpi-t:keyResult:KR-FC-2027Q1-02-1' });
  s.eq('the sheet', s.c.sheet().kind, 'kpi.link');
  const h = heads();
  s.eq('its initiative, the one above it, the one above that, first', h.slice(0, 3), ['Initiative: Inline thickness gauge', 'Initiative above it: Coating line commissioning', 'Initiative above that: Roll-to-roll membrane scale-up']);
  s.ok(h.indexOf('Product: HP membrane') > 2, 'then HP membrane, which it inherits through the layers');
  const at = (name) => { const its = lk().items; const i = its.findIndex((x) => !x.isHead && x.label.indexOf(name) === 0); let j = i; while (j >= 0 && !its[j].isHead) j--; return j >= 0 ? its[j].label : ''; };
  s.eq('each under its own', [at('Gauge repeatability'), at('Coating thickness Cpk')], ['Initiative: Inline thickness gauge', 'Initiative above it: Coating line commissioning']);
  s.ok(/^Initiative above that/.test(at('Continuous run length')), 'Roll-to-roll’s milestone target under Roll-to-roll');
  s.eq('a milestone’s target says its milestone', opts().find((o) => o.label.indexOf('Gauge repeatability') === 0).sub, '≤ 0.3 µm, milestone Gauge installed on the line');
});

s.step('K-1: chips by kind, with counts; one at a time; the lit chip again shows every one', () => {
  const all = opts().length;
  s.ok(chips()[0] === 'All ' + all + '*', 'All, lit, with every metric');
  s.ok(['Initiatives', 'Milestones'].every((w) => chips().some((c) => c.indexOf(w + ' ') === 0)), 'Initiatives and Milestones');
  s.ok(!chips().some((c) => /^Stage-gates /.test(c)), 'no chip for a kind it doesn’t offer');
  const n = (w) => +chips().find((c) => c.indexOf(w + ' ') === 0).split(' ')[1].replace('*', '');
  s.eq('the counts add up', lk().chips.slice(1).reduce((a, c) => a + +c.n, 0), all);
  const first = pick();
  s.eq('the first metric is picked when the sheet opens', first, 'KPI-FC-01-B1-1');
  s.click('Milestones ' + n('Milestones'), SHOW);
  s.eq('Milestones lit', chips().filter((c) => /\*$/.test(c)), ['Milestones ' + n('Milestones') + '*']);
  s.eq('only milestones’ targets', opts().map((o) => /, milestone /.test(o.sub)), Array(n('Milestones')).fill(true));
  s.eq('a pick it shows stays', pick(), first);
  s.click('Initiatives ' + n('Initiatives'), SHOW);
  s.eq('only initiatives’ targets', opts().map((o) => o.label), ['Coating thickness Cpk', 'Line yield (%)'].slice(0, n('Initiatives')));
  s.eq('a pick it hides is cleared', [pick(), lk().canLink], ['', false]);
  s.ok(!s.see('Links to'), 'nothing named as linked');
  s.check('~' + opts()[0].label, true, { within: 'Metric to link to' });
  s.eq('picked in view', pick(), 'KPI-FC-01-A-1');
  s.click('Initiatives ' + n('Initiatives'), SHOW);
  s.eq('the lit chip again: every one, the pick kept', [chips()[0], opts().length, pick()], ['All ' + all + '*', all, 'KPI-FC-01-A-1']);
  s.click('Milestones ' + n('Milestones'), SHOW);
  s.eq('Milestones hides it: cleared', pick(), '');
  s.click('All ' + all, SHOW);
  s.eq('All: every one, nothing picked', [opts().length, pick()], [all, '']);
  s.check('~Coating thickness Cpk', true, { within: 'Metric to link to' });
  s.click('Link', ED);
  const lkd = s.c.D.docs['EXEC-DIV-FC'].kpis.find((k) => k.hostId === 'KR-FC-2027Q1-02-1' && k.linkParent === 'KPI-FC-01-A-1');
  s.ok(!!lkd, 'linked to Coating thickness Cpk');
  s.clean('chips');
});

s.step('K-1: Key results and Stage-gates on a stage-gate’s list; one kind alone gets no chips', () => {
  fresh();
  pickDiv('Electrolyzer'); pickObj('Qualify the 10-cell'); tab('Stage-gates');
  s.ns.KPI.openLink(s.c, s.c.ctx, { type: 'stageGate', id: 'SG-EL-2026Q4-01-1' }); s.render();
  const n = (w) => { const c = lk().chips.find((x) => x.label === w); return c ? +c.n : 0; };
  s.ok(n('Key results') > 0 && n('Models') > 0, 'Key results and Models among its chips');
  s.click('Key results ' + n('Key results'), SHOW);
  s.ok(heads().some((x) => /^Objective: /.test(x)) && !heads().some((x) => /^(Product|Model): /.test(x)), 'its objective’s key results, and nothing else');
  s.eq('as many as the chip says', opts().length, n('Key results'));
  closeAll();
  s.c.mutate((D) => {
    D.portfolio.initiatives.push({ id: 'INIT-FC-09', divisionId: 'DIV-FC', name: 'Solo initiative', desc: '', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2026-12-31'), productId: null, modelId: null, order: 9 });
    D.portfolio.objectives.push({ id: 'OBJ-FC-2026Q4-09', divisionId: 'DIV-FC', initiativeId: 'INIT-FC-09', quarter: '2026Q4', statement: 'One target to link to', owner: ['maya@celadyne.com'], plannedStart: DAY('2026-10-05'), plannedEnd: DAY('2026-12-11'), milestoneIds: [], productId: null, modelId: null, order: 10 });
    D.portfolio.kpis.push({ id: 'KPI-FC-09-1', objectiveId: null, hostType: 'initiative', hostId: 'INIT-FC-09', name: 'Solo target', targetType: 'demonstration', direction: 'up', target: 5, unit: '', isDefiner: true, groupId: null });
    D.docs['EXEC-DIV-FC'].keyResults.push({ id: 'KR-FC-2026Q4-09-1', objectiveId: 'OBJ-FC-2026Q4-09', statement: 'Hit the solo target', trackingType: 'kpi', order: 1 });
  }, { quiet: true });
  s.render();
  pickDiv('Fuel Cell'); pickObj('One target to link to'); tab('Key results');
  s.ns.KPI.openLink(s.c, s.c.ctx, { type: 'keyResult', id: 'KR-FC-2026Q4-09-1' }); s.render();
  s.eq('one metric of one kind: no chips', [opts().map((o) => o.label), lk().hasChips], [['Solo target'], false]);
  s.ok(!s.has((el) => el.attrs['aria-label'] === 'Show metrics from'), 'none drawn');
  closeAll();
});

s.step('a shared milestone’s target is offered in Tera component lock, saying where else it is', () => {
  fresh();
  pickDiv('Electrolyzer'); pickObj('Qualify the 10-cell'); tab('Key results');
  s.ns.KPI.openLink(s.c, s.c.ctx, { type: 'keyResult', id: 'KR-EL-2026Q4-01-1' }); s.render();
  const rig = opts().find((o) => o.label.indexOf('Chamber RH control') === 0);
  s.eq('the rig’s target', rig && rig.sub, '≤ 2% RH, milestone Humidity test rig delivered, also in Low-humidity durability');
  const n = lk().chips.find((c) => c.label === 'Milestones').n;
  s.click('Milestones ' + n, SHOW);
  s.ok(opts().some((o) => o.label.indexOf('Chamber RH control') === 0), 'among the milestones');
  closeAll();
});

/* ================================================================== E-2: a KPI pulled from a project */
s.step('E-2: a KPI pulled from Roll-to-roll reads it and the projects under it; the list is a tree', () => {
  fresh();
  pickDiv('Fuel Cell'); pickObj('Run full roll-to-roll'); tab('Key results');
  const kr = s.c.ctx.doc.keyResults.find((k) => k.objectiveId === 'OBJ-FC-2026Q4-01' && (k.trackingType || 'kpi') === 'kpi');
  openKR(kr.id, 'KR' + (s.c.ctx.doc.keyResults.filter((k) => k.objectiveId === 'OBJ-FC-2026Q4-01').indexOf(kr) + 1) + ' ');
  s.click('Add KPI', { within: 'kpi-t:keyResult:' + kr.id });
  s.click('Pulled from other work', ED);
  s.type('Division', 'DIV-FC', ED);
  s.type('Quarter', '', ED);
  const labels = b().proj.opts.map((o) => o.label.replace(/\u00a0/g, '_'));
  s.eq('the tree: each project after the one it sits under', labels.slice(0, 4), ['Any project', 'Roll-to-roll membrane scale-up', '__Coating line commissioning, under Roll-to-roll membrane scale-up', '____Inline thickness gauge, under Coating line commissioning']);
  s.type('Project', 'INIT-FC-01', ED);
  s.eq('its hint', b().projHint, 'Takes in the 2 projects under it: Coating line commissioning and Inline thickness gauge. Its objective score counts them too.');
  s.ok(s.see('Takes in the 2 projects under it: Coating line commissioning and Inline thickness gauge.'), 'on screen');
  s.c.mutate((D) => { D.portfolio.commitState = (D.portfolio.commitState || []).concat([{ kind: 'initiative', itemId: 'INIT-FC-01-B', status: 'tentative', basis: 'other', decides: 'Gauge vendor quote', decideBy: null, at: s.c.D.today, by: 'corey@celadyne.com' }]); }, { quiet: true });
  s.render();
  s.eq('the gauge tentative on its own: left out, as its score leaves it', b().projHint, 'Takes in the project under it: Coating line commissioning. Its objective score counts it too.');
  s.ok(!s.see('Match the inline gauge to offline micrometry'), 'its objective is not pulled');
  s.c.mutate((D) => { D.portfolio.commitState = (D.portfolio.commitState || []).filter((x) => x.itemId !== 'INIT-FC-01-B'); }, { quiet: true });
  s.render();
  const items = [].concat(...b().groups.map((g) => g.items)).map((x) => x.k || x.id || x.name);
  s.ok(s.see('Commission the second coating head') && s.see('Match the inline gauge to offline micrometry'), 'their objectives are pulled');
  s.ok(/Roll-to-roll membrane scale-up and the 2 projects under it/.test(b().pulledLine), 'its words: ' + b().pulledLine);
  s.type('Project', 'INIT-FC-01-B', ED);
  s.eq('the lowest one: no hint', b().hasProjHint, false);
  s.ok(!/projects? under it/.test(b().pulledLine), 'its own words');
  s.type('Project', 'INIT-FC-01', ED);
  s.click('Add KPI', ED);
  const k = s.c.ctx.doc.kpis.find((x) => x.hostId === kr.id && x.pull && x.pull.scope && x.pull.scope.proj === 'INIT-FC-01');
  s.ok(!!k, 'saved with the project');
  s.clean('pull');
  void items;
});

/* ================================================================== Initiative metrics and the header */
s.step('Initiative metrics: the division’s initiatives as a tree; the ones above the objective’s say it counts toward them', () => {
  fresh();
  pickDiv('Fuel Cell'); pickObj('Match the inline gauge');
  s.ok(s.see('Inline thickness gauge, under Coating line commissioning'), 'the header names the initiative above its own');
  s.c.setState({ tab: 'overview', initm_open: true }); s.render();
  const bl = s.vals.initm.blocks;
  s.eq('tree order', bl.map((x) => x.id).slice(0, 3), ['INIT-FC-01', 'INIT-FC-01-A', 'INIT-FC-01-B']);
  s.eq('indents', bl.slice(0, 3).map((x) => x.lvStyle), ['', 'margin-left: 24px', 'margin-left: 48px']);
  s.eq('marks', bl.slice(0, 3).map((x) => [x.mine, x.above, x.hasUnder ? x.underText : '']),
    [[false, true, ''], [false, true, 'Under Roll-to-roll membrane scale-up'], [true, false, 'Under Coating line commissioning']]);
  s.ok(s.see('This objective counts toward it'), 'on screen');
});

done();

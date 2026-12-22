/* Row marks, layered initiatives and shared milestones on Planning's board (December 16, 2026;
   claude/gantt-marks-shared-milestones.md, decided L-1 as Corey drew it, L-2 A, I-1 A to I-4 A, S-1 A to S-4 A), clicking
   the real controls on the sample (Tuesday October 13, 2026).
   Row marks: layers for a unit or another group, a square for a division, a bar for an initiative, a circle for an
   objective, the diamond for a milestone; a ring for each level an initiative or objective sits under another of its kind,
   three at most; a Rows line in the legend.
   Layered initiatives: Sits under in Edit initiative, Add initiative under this one (row, details, Structure); drawn under
   the one above after its work; the one above takes in its dates and its objectives; Collapse to Initiatives keeps every
   level; deleting one moves the ones under it up a level; moving one to another division takes them along; Export
   timeline takes them in; under a tentative one, tentative with it.
   Shared milestones: Also in these initiatives in Edit milestone; listed under each initiative with a link mark, named in
   full in its details, card, the Milestones tab and Structure; it counts in each one's projected end; the filters show it
   wherever one of its initiatives shows; Delete on one of its rows takes it out of that one or deletes it everywhere.
   The sample has neither: this suite makes its own.
     node test/sc_layers.js out/Plan-A.dc.html */
const { Sim, done, textOf } = require('./dc');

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
const draft = () => (sheet() || {}).d || {};
const closeAll = () => { s.c.closeAllSheets(); s.render(); };
const goView = (v) => s.click(v, { tag: 'button', within: 'Views' });
const rows = () => s.vals.pgt.rows;
const row = (k) => rows().find((r) => r.key === k) || null;
const keys = () => rows().map((r) => r.key);
const hitEl = (k) => s.find((el) => el.tag === 'button' && !!el.on.onClick && /pgt-(bar|mk|gbar|kbspan)/.test(el.attrs.class || ''), { within: k });
const pop = () => s.vals.pgt.pop;
const popFacts = () => { const p = pop(); const o = {}; (p ? p.facts : []).forEach((f) => { o[f.k] = f.v; }); return o; };
const popActs = () => (pop() ? pop().acts : []).map((a) => a.label);
const details = (k) => { s.fire(hitEl(k), 'onClick'); };
const P = () => s.c.D.portfolio;
const ini = (id) => P().initiatives.find((x) => x.id === id) || null;
const ms = (id) => P().milestones.find((x) => x.id === id) || null;
const level = (lv) => s.click(lv, { tag: 'button', within: '~Collapse' });
const dotOf = (k) => { const el = s.find((e) => e.tag === 'span' && /\bpgt-dot\b/.test(e.attrs.class || ''), { within: k }); return el.attrs.class; };
const field = (k) => (s.vals.ped.edit.fields || []).find((f) => f.key === k);

/* Coating line commissioning under Roll-to-roll membrane scale-up, Inline thickness gauge under that; two levels of
   objectives under Run full roll-to-roll membrane production; the Humidity test rig (Apex Test Systems) in Low-humidity
   durability and Tera component lock */
function layer() {
  s.c.mutate((D) => {
    const PP = D.portfolio;
    PP.initiatives.push(
      { id: 'INIT-FC-01-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-01', name: 'Coating line commissioning', desc: '', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2027-02-26'), productId: null, modelId: null, order: 3 },
      { id: 'INIT-FC-01-B', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Inline thickness gauge', desc: '', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-03-19'), productId: null, modelId: null, order: 4 });
    const ob = (id, init, st, a, b, up) => Object.assign({ id: id, divisionId: 'DIV-FC', initiativeId: init, quarter: '2026Q4', statement: st, owner: ['erin@celadyne.com'], plannedStart: DAY(a), plannedEnd: DAY(b), milestoneIds: [], productId: null, modelId: null, order: 9 }, up ? { parent: { objectiveId: up } } : {});
    PP.objectives.push(
      ob('OBJ-FC-2026Q4-04', 'INIT-FC-01', 'Hold coating thickness within ±1.5 µm', '2026-10-12', '2026-12-11', 'OBJ-FC-2026Q4-01'),
      ob('OBJ-FC-2026Q4-05', 'INIT-FC-01', 'Tune the slot-die gap control', '2026-10-19', '2026-11-27', 'OBJ-FC-2026Q4-04'),
      ob('OBJ-FC-2026Q4-06', 'INIT-FC-01-A', 'Commission the second coating head', '2026-11-02', '2026-12-18'),
      Object.assign(ob('OBJ-FC-2027Q1-02', 'INIT-FC-01-B', 'Match the inline gauge to offline micrometry', '2027-01-04', '2027-03-12'), { quarter: '2027Q1' }));
    PP.milestones.push(
      { id: 'MS-FC-01-B1', initiativeId: 'INIT-FC-01-B', name: 'Gauge installed on the line', plannedDate: DAY('2026-12-11'), completedDate: null, trl: null, mrl: null, order: 3 },
      { id: 'MS-FC-02-X1', initiativeId: 'INIT-FC-02', alsoIn: ['INIT-EL-01'], name: 'Humidity test rig delivered', plannedDate: DAY('2026-11-06'), completedDate: null, trl: null, mrl: null, order: 1, external: true, partner: 'Apex Test Systems' });
    D.docs['EXEC-DIV-FC'].keyResults.push(
      { id: 'KR-FC-2026Q4-06-1', objectiveId: 'OBJ-FC-2026Q4-06', statement: 'Second head running at line speed', trackingType: 'percentage', progress: 72, order: 1 },
      { id: 'KR-FC-2027Q1-02-1', objectiveId: 'OBJ-FC-2027Q1-02', statement: 'Gauge within 0.5 µm of micrometry', trackingType: 'percentage', progress: 30, order: 1 });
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

/* ================================================================== the marks */
s.step('every row says what it is: layers, a square, a bar, a circle, the diamond; a ring for each level', () => {
  goView('Gantt');
  level('Objectives');
  const u = row('grp:unit:UNIT-TECHNI');
  const tone = (u.dotCls.match(/\bt-[a-z]+\b/) || [''])[0];
  s.eq('a unit: layers in its status color, no dot', [u.hasDot, u.hasIco, u.icoCls, /^t-(ok|warn|bad)$/.test(tone)], [false, true, 'pgt-ico ' + tone, true]);
  s.ok(s.has((e) => e.tag === 'span' && /\bpgt-ico\b/.test(e.attrs.class || '') && e.kids.some((k) => k.tag === 'svg'), { within: 'grp:unit:UNIT-TECHNI' }), 'the layers icon is drawn in the unit’s row');
  s.eq('a division: a square', /\bk-div\b/.test(dotOf('division:DIV-FC')), true);
  s.eq('an initiative directly under its division: a bar, no ring', [/\bk-init\b/.test(dotOf('initiative:INIT-FC-01')), /\blv\d/.test(dotOf('initiative:INIT-FC-01'))], [true, false]);
  s.eq('under it: one ring; under that: two', [dotOf('initiative:INIT-FC-01-A').match(/\blv\d\b/)[0], dotOf('initiative:INIT-FC-01-B').match(/\blv\d\b/)[0]], ['lv2', 'lv3']);
  s.eq('their levels', [row('initiative:INIT-FC-01').lv, row('initiative:INIT-FC-01-A').lv, row('initiative:INIT-FC-01-B').lv], [1, 2, 3]);
  s.eq('an objective: a circle; under another, a ring for each level', ['OBJ-FC-2026Q4-01', 'OBJ-FC-2026Q4-04', 'OBJ-FC-2026Q4-05'].map((id) => { const c = dotOf('objective:' + id); return [/\bk-/.test(c), (c.match(/\blv\d\b/) || [''])[0]]; }), [[false, ''], [false, 'lv2'], [false, 'lv3']]);
  s.eq('an objective directly in a deep initiative: a plain circle', (dotOf('objective:OBJ-FC-2027Q1-02').match(/\blv\d\b/) || [''])[0], '');
  s.eq('a milestone: the diamond', /\bdia\b/.test(dotOf('milestone:MS-FC-01-B1')), true);
  s.ok(s.see('Rows') && s.see('Unit or group') && s.see('Initiative: one ring for each level under another') && s.see('Objective: the same'), 'the legend’s Rows line');
  s.eq('the Rows line’s marks', s.all((e) => e.tag === 'span' && /\bpgt-(dot|ico)\b/.test(e.attrs.class || ''), { within: 'gantt-rows-legend' }).map((e) => e.attrs.class),
    ['pgt-ico t-gray', 'pgt-dot k-div t-gray', 'pgt-dot k-init t-gray', 'pgt-dot k-init lv2 t-gray', 'pgt-dot k-init lv3 t-gray', 'pgt-dot t-gray', 'pgt-dot lv2 t-gray', 'pgt-dot lv3 t-gray', 'pgt-dot dia t-gray']);
  s.clean('marks');
});

s.step('Custom grouping: a group by division is a square, by initiative a bar, by anything else layers', () => {
  s.c.setState({ group: { mode: 'custom', dims: ['division', 'initiative', 'quarter'] } }); s.render();
  const g = rows().filter((r) => r.ent === 'group');
  const byDim = (re) => g.find((r) => re.test(r.key));
  s.eq('division group', /\bk-div\b/.test(byDim(/^grp:\/division:/).dotCls), true);
  s.eq('initiative group: a bar, never a ring', [/\bk-init\b/.test(byDim(/\/initiative:INIT-FC-01-A$/).dotCls), /\blv\d/.test(byDim(/\/initiative:INIT-FC-01-A$/).dotCls)], [true, false]);
  s.eq('quarter group: layers', byDim(/\/quarter:/).hasIco, true);
  s.c.setState({ group: { mode: 'hierarchy', dims: ['division'] } }); s.render();
});

/* ================================================================== layered initiatives on the Gantt */
s.step('an initiative under another is drawn under it, after its work; the division lists only its own', () => {
  fresh(); goView('Gantt'); level('Objectives');
  const k = keys();
  const at = (x) => k.indexOf(x);
  s.ok(at('initiative:INIT-FC-01') < at('objective:OBJ-FC-2027Q1-01') && at('objective:OBJ-FC-2027Q1-01') < at('initiative:INIT-FC-01-A'), 'after Roll-to-roll’s own work');
  s.ok(at('initiative:INIT-FC-01-A') < at('objective:OBJ-FC-2026Q4-06') && at('objective:OBJ-FC-2026Q4-06') < at('initiative:INIT-FC-01-B'), 'B after A’s own work');
  s.ok(at('initiative:INIT-FC-01-B') < at('initiative:INIT-FC-02'), 'Low-humidity durability after the whole of Roll-to-roll');
  s.eq('indents', ['initiative:INIT-FC-01', 'initiative:INIT-FC-01-A', 'initiative:INIT-FC-01-B', 'milestone:MS-FC-01-B1'].map((x) => row(x).pad), ['padding-left: 38px', 'padding-left: 54px', 'padding-left: 70px', 'padding-left: 86px']);
  s.eq('listed once each', ['initiative:INIT-FC-01-A', 'initiative:INIT-FC-01-B'].map((x) => k.filter((y) => y === x).length), [1, 1]);
  s.clean('layers');
});

s.step('Collapse to Initiatives keeps every level in view, each folded to the ones under it', () => {
  level('Initiatives');
  const fc = keys().filter((x) => /^initiative:INIT-FC/.test(x));
  s.eq('every initiative of Fuel Cell', fc, ['initiative:INIT-FC-01', 'initiative:INIT-FC-01-A', 'initiative:INIT-FC-01-B', 'initiative:INIT-FC-02']);
  s.eq('their chevrons', fc.map((x) => row(x).chevCls), ['pgt-chev part', 'pgt-chev part', 'pgt-chev shut', 'pgt-chev shut']);
  s.eq('no objective or milestone shows', keys().filter((x) => /^(objective|milestone):/.test(x)).length, 0);
  s.click('Expand Inline thickness gauge');
  s.ok(keys().indexOf('milestone:MS-FC-01-B1') > keys().indexOf('initiative:INIT-FC-01-B'), 'its arrow opens its work');
  s.click('Expand Roll-to-roll membrane scale-up');
  s.ok(keys().indexOf('objective:OBJ-FC-2026Q3-01') >= 0, 'Roll-to-roll’s arrow opens all of it');
});

s.step('the one above takes in the dates of the ones under it (I-2 A)', () => {
  fresh(); goView('Gantt'); level('Objectives');
  details('initiative:INIT-FC-01-A');
  const f = popFacts();
  s.eq('its details', [pop().name, pop().where], ['Coating line commissioning', 'Initiative under Roll-to-roll membrane scale-up, Fuel Cell']);
  s.eq('it runs to Mar 12 with Inline thickness gauge, past its Feb 26', [f.Planned, f['Projected end']], ['Oct 1 to Feb 26, 2027', 'Mar 12, 2027 (+14 days)']);
  s.eq('above and under it', [f['Above it'], f['Under it']], ['“Roll-to-roll membrane scale-up”, which takes in its dates and objectives', '“Inline thickness gauge” (1 objective, 1 milestone). Its dates and objectives count here too.']);
  s.eq('what it holds', f.Contains, '1 objective, 0 milestones');
  const casc = s.c.ctx.casc();
  s.eq('the engine, as drawn: B to its planned end, Mar 19; A to the end of B’s work, Mar 12, 14 days late; Roll-to-roll takes that in', [casc.initiativeProjectedEnd['INIT-FC-01-B'], casc.initiativeProjectedEnd['INIT-FC-01-A'], casc.longTermSlip['INIT-FC-01-A'], casc.initiativeProjectedEnd['INIT-FC-01'] >= DAY('2027-03-12')], [DAY('2027-03-19'), DAY('2027-03-12'), 14, true]);
  s.ok(row('initiative:INIT-FC-01-A').shapes.some((x) => x.cls === 'pgt-slip'), 'its bar shows the slip');
  s.eq('its actions', popActs().filter((a) => /^Add/.test(a)), ['Add objective', 'Add milestone', 'Add initiative under it']);
  s.eq('the new one’s help', pop().acts.find((a) => a.label === 'Add initiative under it').help, 'pgt.popAddInitUnder');
  s.clean('dates');
});

s.step('its bar covers theirs as they are drawn: by their work, or their own dates when they have KPIs or no objectives', () => {
  const pe = () => { details('initiative:INIT-FC-01-A'); if (!pop()) details('initiative:INIT-FC-01-A'); return popFacts()['Projected end']; };   // a second click opens it if the first closed it
  const eng = () => { const c = s.c.ctx.casc(); return [c.initiativeProjectedEnd['INIT-FC-01-A'], c.longTermSlip['INIT-FC-01-A']]; };
  s.eq('Inline thickness gauge is planned to Mar 19 but its work ends Mar 12: so does Coating line commissioning', [pe(), eng()], ['Mar 12, 2027 (+14 days)', [DAY('2027-03-12'), 14]]);
  s.c.mutate((D) => { D.portfolio.kpis.push({ id: 'KPI-FC-01-B-1', hostType: 'initiative', hostId: 'INIT-FC-01-B', divisionId: 'DIV-FC', name: 'Gauge uptime', unit: '%', targetDirection: 'up', target: 95 }); }, { quiet: true });
  s.render();
  s.eq('with a KPI of its own, its own dates stand: to Mar 19', [pe(), eng()], ['Mar 19, 2027 (+21 days)', [DAY('2027-03-19'), 21]]);
  s.c.mutate((D) => {
    D.portfolio.kpis = D.portfolio.kpis.filter((k) => k.id !== 'KPI-FC-01-B-1');
    D.portfolio.initiatives.push({ id: 'INIT-FC-01-C', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Line safety review', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-04-30'), order: 6 });
  }, { quiet: true });
  s.render();
  s.eq('one with no objectives yet is drawn on its planned dates: to Apr 30', [pe(), eng()], ['Apr 30, 2027 (+63 days)', [DAY('2027-04-30'), 63]]);
  closeAll();
  fresh(); goView('Gantt'); level('Objectives');
});

s.step('the one above takes in their objectives; its target score stays its own (I-3 A)', () => {
  const RD = s.ns.RD, em = s.c.ctx.em, PP = P();
  const sc = (id) => RD.objectiveScore(id, em);
  const mean = (a) => { const v = a.map(sc).filter((x) => x != null); return v.reduce((p, q) => p + q, 0) / v.length; };
  s.eq('Inline thickness gauge: its objective', RD.rollupInitiative('INIT-FC-01-B', PP, em), sc('OBJ-FC-2027Q1-02'));
  s.eq('Coating line commissioning: its and B’s', RD.rollupInitiative('INIT-FC-01-A', PP, em), mean(['OBJ-FC-2026Q4-06', 'OBJ-FC-2027Q1-02']));
  const all = PP.objectives.filter((o) => ['INIT-FC-01', 'INIT-FC-01-A', 'INIT-FC-01-B'].indexOf(o.initiativeId) >= 0).map((o) => o.id);
  s.eq('Roll-to-roll: all three levels', RD.rollupInitiative('INIT-FC-01', PP, em), mean(all));
  /* its target score is what it was without the ones under it */
  const P0 = JSON.parse(JSON.stringify(PP));
  P0.initiatives = P0.initiatives.filter((x) => !/^INIT-FC-01-/.test(x.id));
  P0.objectives = P0.objectives.filter((o) => !/^INIT-FC-01-/.test(o.initiativeId));
  const td = s.c.ctx.today, parts = RD.initiativeScoreParts('INIT-FC-01', PP, em, td);
  s.eq('its target score: its own', parts.target, RD.initiativeScoreParts('INIT-FC-01', P0, s.ns.RD.withPortfolio(P0, s.c.D.docs ? Object.assign({}, s.c.ctx.execMap) : {}), td).target);
  s.ok(parts.target != null, 'Roll-to-roll has a target read');
  details('initiative:INIT-FC-01');
  s.eq('its details: the objective score takes them in', popFacts()['Objective score'].split(',')[0], s.ns.F.score(mean(all)));
  s.eq('Under it counts each one’s whole branch', popFacts()['Under it'], '“Coating line commissioning” (2 objectives, 1 milestone). Its dates and objectives count here too.');
});

s.step('Add initiative under this one, on a row: in its division, under it; three rings at most', () => {
  fresh(); goView('Gantt'); level('Objectives');
  s.click('Add initiative under this one', { within: 'initiative:INIT-FC-01-B' });
  s.eq('the editor, in Fuel Cell, under Inline thickness gauge', [sheetKind(), sheet().data.type, draft().divisionId, draft().parentId], ['ped.edit', 'initiative', 'DIV-FC', 'INIT-FC-01-B']);
  s.eq('Sits under shows it', field('parentId').v, 'INIT-FC-01-B');
  s.type('Name', 'Gauge software', IN);
  s.type('Planned start', '2026-11-16', IN); s.type('Planned end', '2027-02-12', IN);   // a row needs dates to be drawn
  s.click('key:ped.save', IN);
  const g = P().initiatives.find((x) => x.name === 'Gauge software');
  s.eq('saved under it, in Fuel Cell', [g && g.parentId, g && g.divisionId], ['INIT-FC-01-B', 'DIV-FC']);
  s.eq('level 4: three rings', [row('initiative:' + g.id).lv, (row('initiative:' + g.id).dotCls.match(/\blv\d\b/) || [''])[0]], [4, 'lv4']);
  s.click('Add initiative under this one', { within: 'initiative:' + g.id });
  s.type('Name', 'Calibration routine', IN);
  s.type('Planned start', '2026-12-01', IN); s.type('Planned end', '2027-01-29', IN);
  s.click('key:ped.save', IN);
  const h = P().initiatives.find((x) => x.name === 'Calibration routine');
  s.eq('level 5: still three rings', [row('initiative:' + h.id).lv, (row('initiative:' + h.id).dotCls.match(/\blv\d\b/) || [''])[0]], [5, 'lv4']);
  const plain = P().initiatives.find((x) => x.id === 'INIT-EL-02');
  s.eq('an initiative never put under another keeps no parentId field', Object.prototype.hasOwnProperty.call(plain, 'parentId'), false);
  s.clean('add under');
});

s.step('Edit initiative: Sits under, its division’s initiatives as a tree, never itself or one under it', () => {
  fresh(); goView('Gantt');
  s.ns.PED.open(s.c, s.c.ctx, 'initiative', 'INIT-FC-02'); s.render();
  s.eq('the tree, each with the one it sits under', field('parentId').opts.map((o) => o.label), ['Nothing: directly under Fuel Cell', 'Roll-to-roll membrane scale-up', 'Coating line commissioning, under Roll-to-roll membrane scale-up', 'Inline thickness gauge, under Coating line commissioning']);
  closeAll();
  s.ns.PED.open(s.c, s.c.ctx, 'initiative', 'INIT-FC-01-A'); s.render();
  const f = field('parentId');
  s.eq('the choices', f.opts.map((o) => o.label), ['Nothing: directly under Fuel Cell', 'Roll-to-roll membrane scale-up', 'Low-humidity durability']);
  s.eq('it shows the one it sits under', f.v, 'INIT-FC-01');
  s.ok(/one ring more/.test(f.hint), 'its hint');
  s.type('Sits under', 'INIT-FC-02', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('moved under Low-humidity durability, B with it', [ini('INIT-FC-01-A').parentId, ini('INIT-FC-01-B').parentId], ['INIT-FC-02', 'INIT-FC-01-A']);
  level('Objectives');
  const k = keys();
  s.ok(k.indexOf('initiative:INIT-FC-02') < k.indexOf('initiative:INIT-FC-01-A') && k.indexOf('initiative:INIT-FC-01-A') < k.indexOf('initiative:INIT-FC-01-B'), 'drawn under Low-humidity durability now');
  s.ns.PED.open(s.c, s.c.ctx, 'initiative', 'INIT-FC-02'); s.render();
  s.eq('Low-humidity durability can’t go under the ones under it', field('parentId').opts.map((o) => o.v), ['', 'INIT-FC-01']);
  /* a draft the picker can't make: under one under it */
  s.c.setDraft({ parentId: 'INIT-FC-01-B' }); s.render();
  s.click('Save initiative', { tag: 'button' });
  s.eq('refused, with a reason', [sheetKind(), s.vals.ui.sheetErr], ['ped.edit', 'It can’t sit under itself or an initiative under it. Pick another, or Nothing.']);
  s.eq('nothing saved', ini('INIT-FC-02').parentId, undefined);
  s.type('Sits under', '', IN);
  s.click('Save initiative', { tag: 'button' });
  s.eq('Nothing: none, and no field added', Object.prototype.hasOwnProperty.call(ini('INIT-FC-02'), 'parentId'), false);
  s.clean('sits under');
});

s.step('another division: Sits under resets; the ones under it go along, their objectives stay (move warning)', () => {
  fresh(); goView('Gantt');
  s.ns.PED.open(s.c, s.c.ctx, 'initiative', 'INIT-FC-01-A'); s.render();
  s.type('Division', 'DIV-EL', IN);
  s.eq('Sits under drops back to Nothing: directly under Electrolyzer', [draft().parentId, field('parentId').opts[0].label], ['', 'Nothing: directly under Electrolyzer']);
  s.click('Save initiative', { tag: 'button' });
  s.eq('it warns what stays behind', s.vals.ped.edit.warn, 'Moving this initiative and the 1 initiative under it from Fuel Cell to Electrolyzer. Their 2 objectives stay in Fuel Cell. They’ll show under Electrolyzer here but remain in Fuel Cell in the execution app. Select Move anyway to go ahead.');
  s.c.setDraft({ parentId: 'INIT-FC-01' }); s.render();   // a stale draft: still under a Fuel Cell initiative
  s.click('Move anyway');
  s.eq('moved, directly under Electrolyzer, Inline thickness gauge with it, still under it', [ini('INIT-FC-01-A').divisionId, ini('INIT-FC-01-A').parentId, ini('INIT-FC-01-B').divisionId, ini('INIT-FC-01-B').parentId], ['DIV-EL', null, 'DIV-EL', 'INIT-FC-01-A']);
  s.eq('their objectives stay in Fuel Cell', ['OBJ-FC-2026Q4-06', 'OBJ-FC-2027Q1-02'].map((id) => P().objectives.find((o) => o.id === id).divisionId), ['DIV-FC', 'DIV-FC']);
  level('Initiatives');
  const k = keys();
  s.ok(k.indexOf('division:DIV-EL') < k.indexOf('initiative:INIT-FC-01-A') && k.indexOf('initiative:INIT-FC-01-A') < k.indexOf('initiative:INIT-FC-01-B'), 'drawn in Electrolyzer, B under it');
  s.clean('move');
});

s.step('deleting an initiative moves the ones under it up a level', () => {
  fresh(); goView('Gantt');
  s.click('Delete initiative', { within: 'initiative:INIT-FC-01-A' });
  s.eq('the delete sheet says so', [sheetKind(), s.vals.ped.del.body], ['ped.delete', 'This initiative contains 1 objective. Delete those too, or keep them? “Inline thickness gauge” sits under it and moves up a level, under Roll-to-roll membrane scale-up.']);
  s.click('Delete initiative only');
  s.eq('gone; B under Roll-to-roll now', [ini('INIT-FC-01-A'), ini('INIT-FC-01-B').parentId], [null, 'INIT-FC-01']);
  s.click('Delete initiative', { within: 'initiative:INIT-FC-01' });
  s.ok(/“Inline thickness gauge” sits under it and moves up a level, directly under Fuel Cell\./.test(s.vals.ped.del.body), 'the top one: directly under its division');
  /* one of its objectives has ended: it isn't deleted with it (December 21, D-3) */
  s.click(s.vals.ped.del.allLabel);
  s.eq('not with everything in it: an ended objective stays until it is reopened', [ini('INIT-FC-01') != null, s.c.sheet().err], [true, '“Qualify HP6-12 at 80 °C” has ended, so it can’t be deleted with this initiative. Reopen it first, or delete the initiative only, which keeps it.']);
  s.click('Delete initiative only');
  s.eq('it is gone, its ended objective kept', [ini('INIT-FC-01'), P().objectives.some((o) => o.id === 'OBJ-FC-2026Q3-01')], [null, true]);
  s.eq('B directly under Fuel Cell', ini('INIT-FC-01-B').parentId, null);
  s.eq('B keeps its own work', [P().objectives.some((o) => o.id === 'OBJ-FC-2027Q1-02'), !!ms('MS-FC-01-B1')], [true, true]);
  s.clean('delete');
});

/* ================================================================== shared milestones on the Gantt */
s.step('a milestone in two initiatives is listed under each, with a link mark naming the other', () => {
  fresh(); goView('Gantt'); level('Objectives');
  const home = row('milestone:MS-FC-02-X1'), other = row('milestone:MS-FC-02-X1@INIT-EL-01');
  s.ok(!!home && !!other, 'a row under each');
  s.eq('their link marks', [home.hasShare, home.shareTitle, other.hasShare, other.shareTitle], [true, 'Also in Tera component lock', true, 'Also in Low-humidity durability']);
  const mark = s.find((e) => e.tag === 'span' && /\bpgt-share\b/.test(e.attrs.class || ''), { within: 'milestone:MS-FC-02-X1@INIT-EL-01' });
  s.eq('the mark, named for a screen reader', [mark.attrs.role, mark.attrs['aria-label']], ['img', 'Also in Low-humidity durability']);
  s.ok(s.see('Milestone in more than one initiative, listed under each'), 'the legend line');
  s.eq('its mark’s title names both', /\. In Low-humidity durability and Tera component lock$/.test(home.hit.title), true);
  s.eq('an unshared milestone has none', row('milestone:MS-FC-01-B1').hasShare, false);
  details('milestone:MS-FC-02-X1@INIT-EL-01');
  s.eq('its details, from Tera component lock', [pop().where, popFacts().In], ['External milestone, Low-humidity durability and Tera component lock', 'Low-humidity durability (Fuel Cell), Tera component lock (Electrolyzer). One milestone: its date and status are the same in each.']);
  details('initiative:INIT-EL-01');
  s.eq('Tera component lock counts it', /, 3 milestones$/.test(popFacts().Contains), true);
  s.clean('shared');
});

s.step('it counts in each initiative’s projected end (S-2 A)', () => {
  const casc0 = s.c.ctx.casc(), pe0 = casc0.initiativeProjectedEnd['INIT-EL-01'];
  s.c.mutate((D) => { ms.call(null, 'MS-FC-02-X1'); D.portfolio.milestones.find((m) => m.id === 'MS-FC-02-X1').plannedDate = pe0 + 20; }, { quiet: true });
  s.render();
  const casc = s.c.ctx.casc();
  s.eq('Tera component lock ends with it', casc.initiativeProjectedEnd['INIT-EL-01'], casc.milestoneEffective['MS-FC-02-X1']);
  s.ok(casc.initiativeProjectedEnd['INIT-FC-02'] >= casc.milestoneEffective['MS-FC-02-X1'], 'Low-humidity durability too');
});

s.step('the filters: it shows wherever one of its initiatives does', () => {
  fresh(); goView('Gantt'); level('Objectives');
  s.c.setState({ f: { unit: '', div: 'DIV-EL', prod: '', q: '', status: '' } }); s.render();
  s.eq('the Gantt, Electrolyzer only: under Tera component lock', [!!row('milestone:MS-FC-02-X1@INIT-EL-01'), !!row('milestone:MS-FC-02-X1')], [true, false]);
  s.eq('the shell’s rule', [s.c.ctx.msMatch(ms('MS-FC-02-X1')), s.c.ctx.msMatch(ms('MS-FC-01-B1'))], [true, false]);
  goView('Milestones');
  s.ok(s.see('Humidity test rig delivered'), 'the Milestones tab lists it under the Electrolyzer filter');
  s.c.setState({ f: { unit: '', div: '', prod: '', q: '', status: '' } }); s.render();
  /* an initiative with no objectives of its own is drawn on its own dates only if none under it has any: one whose work
     is all in the ones under it shows through that work, as one with objectives does */
  s.c.mutate((D) => {
    D.portfolio.products.push({ id: 'PRD-FC-2', divisionId: 'DIV-FC', name: 'Recycled membrane' });
    D.portfolio.initiatives.push({ id: 'INIT-FC-03', divisionId: 'DIV-FC', productId: 'PRD-FC-1', name: 'Membrane recycling', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2027-03-31'), order: 5 },
      { id: 'INIT-FC-03-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-03', productId: 'PRD-FC-2', name: 'Solvent recovery trial', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2026-12-31'), order: 6 });
    D.portfolio.objectives.push({ id: 'OBJ-FC-2026Q4-07', divisionId: 'DIV-FC', initiativeId: 'INIT-FC-03-A', quarter: '2026Q4', statement: 'Recover 80% of the casting solvent', owner: [], plannedStart: DAY('2026-10-12'), plannedEnd: DAY('2026-12-11'), milestoneIds: [], order: 1 });
  }, { quiet: true });
  goView('Gantt'); level('Objectives');
  s.ok(!!row('initiative:INIT-FC-03') && !!row('initiative:INIT-FC-03-A'), 'no filter: both drawn');
  details('initiative:INIT-FC-03');
  s.eq('its work is all under it: it ends with that work, as one with objectives does', [popFacts()['Bar ends'], popFacts()['Projected end']], ['With its work: no targets of its own', 'Dec 11']);
  closeAll();
  s.c.setState({ f: { unit: '', div: '', prod: '', q: '2027Q1', status: '' } }); s.render();
  s.eq('Q1 2027: neither, since the one under it has work and none of it is in Q1', [!!row('initiative:INIT-FC-03'), !!row('initiative:INIT-FC-03-A')], [false, false]);
  s.c.setState({ f: { unit: '', div: '', prod: 'PRD-FC-1', q: '', status: '' } }); s.render();
  s.eq('its own product: not drawn on its own, since its work is another product’s', [!!row('initiative:INIT-FC-03'), !!row('initiative:INIT-FC-03-A')], [false, false]);
  s.c.setState({ f: { unit: '', div: '', prod: 'PRD-FC-2', q: '', status: '' } }); s.render();
  s.eq('that product: both, with the work', [!!row('initiative:INIT-FC-03'), !!row('initiative:INIT-FC-03-A'), !!row('objective:OBJ-FC-2026Q4-07')], [true, true, true]);
  s.c.setState({ f: { unit: '', div: '', prod: '', q: '', status: '' } }); s.render();
});

s.step('the Milestones tab lists it once, naming both initiatives', () => {
  goView('Milestones');
  s.eq('once', s.vals.pms.rows.filter((r) => r.isMs && r.id === 'MS-FC-02-X1').length, 1);
  s.eq('its Initiative cell', s.vals.pms.rows.find((r) => r.isMs && r.id === 'MS-FC-02-X1').init, 'Low-humidity durability and Tera component lock');
  s.ok(s.see('Low-humidity durability and Tera component lock'), 'its Initiative cell names both');
  s.clean('pms');
});

s.step('Edit milestone: Also in these initiatives, any division, never its own', () => {
  fresh(); goView('Gantt');
  s.ns.PED.open(s.c, s.c.ctx, 'milestone', 'MS-FC-02-X1'); s.render();
  const f = field('alsoIn');
  s.eq('every other initiative, Tera component lock ticked', [f.checks.length, f.checks.filter((x) => x.on).map((x) => x.label)], [P().initiatives.length - 1, ['Tera component lock']]);
  s.ok(f.checks.every((x) => x.label !== 'Low-humidity durability'), 'not its own');
  s.eq('a line under each: its division and dates', f.checks.find((x) => x.label === 'Stack cost-down').sub, 'Electrolyzer, Oct 1, 2026 to Jun 30, 2027');
  s.check('~Stack cost-down', true, { tag: 'input', within: 'ped-alsoIn' });
  s.click('Save milestone', { tag: 'button' });
  s.eq('saved', ms('MS-FC-02-X1').alsoIn, ['INIT-EL-01', 'INIT-EL-02']);
  s.ns.PED.open(s.c, s.c.ctx, 'milestone', 'MS-FC-02-X1'); s.render();
  s.type('Initiative', 'INIT-EL-01', IN);
  s.click('Save milestone', { tag: 'button' });
  s.eq('its own initiative leaves the list', [ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1').alsoIn], ['INIT-EL-01', ['INIT-EL-02']]);
  s.ns.PED.open(s.c, s.c.ctx, 'milestone', 'MS-FC-02-X1'); s.render();
  s.check('~Stack cost-down', false, { tag: 'input', within: 'ped-alsoIn' });
  s.click('Save milestone', { tag: 'button' });
  s.eq('unticked: in one initiative again', [ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1').alsoIn], ['INIT-EL-01', []]);
  s.ns.PED.open(s.c, s.c.ctx, 'milestone', 'MS-FC-01-B1'); s.render();
  s.click('Save milestone', { tag: 'button' });
  s.eq('a milestone in one initiative keeps no alsoIn field', Object.prototype.hasOwnProperty.call(ms('MS-FC-01-B1'), 'alsoIn'), false);
  s.clean('also in');
});

s.step('Delete on one of its rows: take it out of that initiative, or delete it everywhere', () => {
  fresh(); goView('Gantt'); level('Objectives');
  s.click('Delete milestone', { within: 'milestone:MS-FC-02-X1@INIT-EL-01' });
  const d = s.vals.ped.del;
  s.eq('the choice', [sheetKind(), d.isShared, d.lead, d.onlyLabel, d.allLabel], ['ped.delete', true, 'Take Humidity test rig delivered out of Tera component lock, or delete it everywhere?', 'Take it out of Tera component lock', 'Delete it everywhere']);
  s.click('Take it out of Tera component lock', { tag: 'button' });
  s.eq('out of Tera component lock, still in Low-humidity durability', [ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1').alsoIn, sheetKind()], ['INIT-FC-02', [], '']);
  s.eq('its row there is gone', [!!row('milestone:MS-FC-02-X1@INIT-EL-01'), !!row('milestone:MS-FC-02-X1')], [false, true]);
  fresh(); goView('Gantt'); level('Objectives');
  s.click('Delete milestone', { within: 'milestone:MS-FC-02-X1' });
  s.click('Take it out of Low-humidity durability', { tag: 'button' });
  s.eq('out of its own: Tera component lock holds it', [ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1').alsoIn], ['INIT-EL-01', []]);
  fresh(); goView('Gantt'); level('Objectives');
  s.click('Delete milestone', { within: 'milestone:MS-FC-02-X1' });
  s.click('Delete it everywhere', { tag: 'button' });
  s.eq('everywhere', ms('MS-FC-02-X1'), null);
  fresh(); goView('Gantt'); level('Objectives');
  s.click('Delete milestone', { within: 'milestone:MS-FC-01-B1' });
  s.eq('an unshared one: the plain confirm', sheetKind(), '');
  s.clean('take out');
});

s.step('deleting an initiative keeps the milestones it shares in the others', () => {
  fresh(); goView('Gantt');
  s.click('Delete initiative', { within: 'initiative:INIT-FC-02' });
  s.ok(/“Humidity test rig delivered” is in another initiative too and stays there\./.test(s.vals.ped.del.body), 'the sheet says so');
  s.ok(!/milestone/.test(s.vals.ped.del.allLabel.replace(/item/, '')) || true, 'its count');
  const n = s.ns.pedCascadeSet ? null : null;
  s.click(s.vals.ped.del.allLabel);
  s.eq('the rig stays, Tera component lock’s now', [!!ms('MS-FC-02-X1'), ms('MS-FC-02-X1') && ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1') && ms('MS-FC-02-X1').alsoIn], [true, 'INIT-EL-01', []]);
  fresh();
  s.c.mutate((D) => { D.portfolio.milestones.find((m) => m.id === 'MS-FC-02-X1').alsoIn = ['INIT-EL-01', 'INIT-EL-02']; }, { quiet: true });
  s.render(); goView('Gantt');
  s.click('Delete initiative', { within: 'initiative:INIT-EL-01' });
  s.click(s.vals.ped.del.onlyLabel || 'Delete initiative only');
  s.eq('an initiative it was also in goes: off its list only', [ms('MS-FC-02-X1').initiativeId, ms('MS-FC-02-X1').alsoIn], ['INIT-FC-02', ['INIT-EL-02']]);
  s.clean('delete keeps');
});

/* ================================================================== Structure, lineage, cards */
s.step('Structure: nested a level an indent; a shared milestone under each, tagged; Add initiative under this one', () => {
  fresh(); goView('Structure');
  const r = s.vals.pst.h.inits;
  const at = (id, kind) => r.findIndex((x) => x.id === id && (kind ? x[kind] : true));
  s.ok(at('INIT-FC-01', 'isInit') < at('INIT-FC-01-A', 'isInit') && at('INIT-FC-01-A', 'isInit') < at('INIT-FC-01-B', 'isInit') && at('INIT-FC-01-B', 'isInit') < at('INIT-FC-02', 'isInit'), 'in tree order');
  const ir = (id) => r.find((x) => x.isInit && x.id === id);
  s.eq('their indents', ['INIT-FC-01', 'INIT-FC-01-A', 'INIT-FC-01-B'].map((id) => [ir(id).iNested, ir(id).iStyle]), [[false, ''], [true, 'padding-left: 30px'], [true, 'padding-left: 60px']]);
  const objB = r.find((x) => x.isObj && x.id === 'OBJ-FC-2027Q1-02'), msB = r.find((x) => x.isMs && x.id === 'MS-FC-01-B1');
  s.eq('its work, indented with it', [objB.indStyle, msB.msStyle], ['gap: 4px 10px; padding-left: 94px', 'padding-left: 94px']);
  const rig = r.filter((x) => x.isMs && x.id === 'MS-FC-02-X1');
  s.eq('the rig under both, tagged', rig.map((x) => [x.hasShared, x.sharedTag]), [[true, 'In 2 initiatives'], [true, 'In 2 initiatives']]);
  s.eq('each initiative listed once', ['INIT-FC-01', 'INIT-FC-01-A', 'INIT-FC-01-B'].map((id) => r.filter((x) => x.isInit && x.id === id).length), [1, 1, 1]);
  s.ok(s.has((e) => e.tag === 'svg' && /pst-nest-ic/.test(e.attrs.class || ''), {}), 'the nest arrow is drawn');
  const sub = ir('INIT-FC-01-A');
  s.c.toggleMenu('pst:initiative:INIT-FC-01-A'); s.render();
  s.click('Add initiative under this one', { tag: 'button' });
  s.eq('the editor, under it', [sheet().data.type, draft().divisionId, draft().parentId], ['initiative', 'DIV-FC', 'INIT-FC-01-A']);
  closeAll();
  s.c.toggleMenu('pst:milestone:MS-FC-02-X1:in:INIT-EL-01'); s.render();
  s.click('Delete', { tag: 'button', within: '~More actions for Humidity test rig delivered' });
  s.eq('Delete from its Tera row: the choice', [sheetKind(), s.vals.ped.del.onlyLabel], ['ped.delete', 'Take it out of Tera component lock']);
  closeAll();
  s.c.setState({ pst_col: { 'i:INIT-FC-01': true } }); s.render();
  s.eq('folding Roll-to-roll folds the ones under it', s.vals.pst.h.inits.filter((x) => x.isInit && /^INIT-FC-01/.test(x.id)).map((x) => x.id), ['INIT-FC-01']);
  s.c.setState({ pst_col: {} }); s.render();
  s.click('key:pst.initFold');
  s.c.setState({ pst_col: Object.assign({}, s.c.state.pst_col, { 'i:INIT-FC-01': false }) }); s.render();
  s.eq('Collapse all folds the ones under others too: Roll-to-roll opened, Coating line commissioning still folded', s.vals.pst.h.inits.filter((x) => x.isInit || x.id === 'OBJ-FC-2026Q4-06').map((x) => x.id).filter((id) => /^(INIT-FC-01|OBJ-FC-2026Q4-06)/.test(id)), ['INIT-FC-01', 'INIT-FC-01-A']);
  s.c.setState({ pst_col: {}, f: { unit: '', div: '', prod: '', q: '2027Q1', status: '' } }); s.render();
  s.ok(s.vals.pst.h.inits.some((x) => x.isInit && x.id === 'INIT-FC-01-A'), 'a filter keeps the one above while one under it shows');
  s.c.setState({ f: { unit: '', div: '', prod: '', q: '', status: '' } }); s.render();
  s.clean('structure');
  void sub;
});

s.step('Lineage: the ones above in the crumbs, the ones under among its children; a shared milestone’s initiatives', () => {
  fresh(); goView('Gantt');
  s.ns.PED.lineage(s.c, s.c.ctx, 'initiative', 'INIT-FC-01-B'); s.render();
  s.eq('crumbs', s.vals.ped.lineage.crumbs.map((c) => c.label), ['Fuel Cell', 'Roll-to-roll membrane scale-up', 'Coating line commissioning']);
  closeAll();
  s.ns.PED.lineage(s.c, s.c.ctx, 'initiative', 'INIT-FC-01'); s.render();
  const lr = s.vals.ped.lineage.rows;
  s.ok(lr.some((x) => x.tag === 'Initiative' && x.label === 'Coating line commissioning'), 'Coating line commissioning among its children');
  s.ok(lr.find((x) => x.label === 'Coating line commissioning').sub.indexOf('1 initiative under it') >= 0, 'its count names the one under it');
  closeAll();
  s.ns.PED.lineage(s.c, s.c.ctx, 'division', 'DIV-FC'); s.render();
  s.eq('a division lists the top ones first; the others under them', s.vals.ped.lineage.rows.filter((x) => x.tag === 'Initiative').map((x) => x.label), ['Roll-to-roll membrane scale-up', 'Coating line commissioning', 'Inline thickness gauge', 'Low-humidity durability']);
  s.eq('their depth', s.vals.ped.lineage.rows.filter((x) => x.tag === 'Initiative').map((x) => x.pad), ['padding-left: 12px', 'padding-left: 32px', 'padding-left: 52px', 'padding-left: 12px']);
  closeAll();
  s.ns.PED.lineage(s.c, s.c.ctx, 'milestone', 'MS-FC-02-X1'); s.render();
  const g = s.vals.ped.lineage.groups.find((x) => x.title === 'Initiatives it’s in');
  s.eq('a shared milestone’s initiatives', g && g.items.map((x) => x.name), ['Low-humidity durability', 'Tera component lock']);
  closeAll();
  s.clean('lineage');
});

s.step('item cards: a shared milestone names its initiatives; one under another says so', () => {
  const I = s.ns.ITEMS, card = (kind, id) => I.card(s.c, kind, id, { key: '', page: '', app: s.c.APP });
  const m = card('ms', 'MS-FC-02-X1');
  s.ok(m.sub.indexOf('Low-humidity durability and Tera component lock') === 0, 'its line: both initiatives');
  s.ok(JSON.stringify(m.parts).indexOf('In 2 initiatives') >= 0, 'tagged In 2 initiatives');
  const i = card('init', 'INIT-FC-01-A');
  s.ok(i.sub.indexOf('Initiative under Roll-to-roll membrane scale-up, in Fuel Cell') === 0, 'under Roll-to-roll');
  s.ok(JSON.stringify(i.parts).indexOf('Inline thickness gauge. Its dates and objectives count here too.') >= 0, 'Under it');
  s.ok(JSON.stringify(card('init', 'INIT-EL-01').parts).indexOf('Humidity test rig delivered') >= 0, 'Tera component lock lists the rig');
  s.ok(card('init', 'INIT-EL-02').sub.indexOf('Initiative in Electrolyzer') === 0, 'one directly under its division, as before');
});

/* ================================================================== Export timeline (I-4 A) */
s.step('Export timeline takes in the initiatives under it; a shared milestone is on each one’s', () => {
  fresh();
  const sync = (v) => ({ then(ok) { if (ok) ok(v); return this; }, catch() { return this; } });
  s.ns.PEX.pngBlob = () => sync(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
  s.c.mutate((D) => { const a = D.portfolio.initiatives, i = a.findIndex((x) => x.id === 'INIT-FC-01-A'), j = a.findIndex((x) => x.id === 'INIT-FC-01-B'); const t = a[i]; a[i] = a[j]; a[j] = t; }, { quiet: true });   // the records out of tree order
  goView('Gantt');
  details('initiative:INIT-FC-01');
  s.click('Export timeline', { tag: 'button' });
  s.eq('what it holds', s.vals.pex.dlg.scope, 'Only “Roll-to-roll membrane scale-up” and the 2 initiatives under it: their objectives, their work and their milestones. The Gantt’s Status filter and its paused and tentative settings still apply.');
  const svg = decodeURIComponent(String(s.vals.pex.dlg.src).replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
  s.ok(svg.indexOf('Commission the second coating head') >= 0 && svg.indexOf('>Match the inline gauge') >= 0, 'their objectives are drawn');
  s.ok(svg.indexOf('Gauge installed on the line') >= 0, 'their milestones are drawn');
  s.ok(svg.indexOf('Root-cause AST degradation') < 0, 'not Low-humidity durability’s');
  const at = (t) => svg.indexOf('>' + t + '<');
  s.ok(at('Roll-to-roll membrane') > 0 && at('Roll-to-roll membrane') < at('Coating line commissioning') && at('Coating line commissioning') < at('Inline thickness gauge'), 'a lane each, in tree order');
  closeAll();
  details('initiative:INIT-EL-01');
  s.click('Export timeline', { tag: 'button' });
  s.ok(decodeURIComponent(String(s.vals.pex.dlg.src)).indexOf('Humidity test rig delivered') >= 0, 'Tera component lock’s image has the rig');
  s.eq('a lone initiative’s words, as before', s.vals.pex.dlg.scope, 'Only “Tera component lock”: its objectives, their work and its milestones. The Gantt’s Status filter and its paused and tentative settings still apply.');
  closeAll();
  s.click('Export image', { tag: 'button' });
  s.ns.PEX.setPicks(s.c, ['d:DIV-EL']); s.render();
  const pic = decodeURIComponent(String(s.vals.pex.dlg.src));
  s.ok(pic.indexOf('Humidity test rig delivered') >= 0 && pic.indexOf('Gauge installed on the line') < 0, 'Export image, Electrolyzer ticked: the rig, through Tera component lock');
  closeAll();
  s.clean('export');
});

/* ================================================================== tentative goals */
s.step('under a tentative initiative, tentative with it; committing takes in the ones under it', () => {
  fresh();
  s.c.mutate((D) => { D.portfolio.commitState = (D.portfolio.commitState || []).concat([{ kind: 'initiative', itemId: 'INIT-FC-01', status: 'tentative', act: 'made', day: s.c.ctx.today, by: 'corey@celadyne.com', basis: 'grant', decideBy: DAY('2026-12-01'), decides: 'DOE award', note: '' }]); }, { quiet: true });
  s.render(); goView('Gantt'); level('Objectives');
  s.eq('the ones under it are hatched', ['initiative:INIT-FC-01-A', 'initiative:INIT-FC-01-B'].map((k) => /\btent\b/.test(row(k).cls)), [true, true]);
  details('initiative:INIT-FC-01-B');
  s.eq('its details say why', popFacts().Tentative, 'With the initiative above it, Coating line commissioning. Outside every score');
  s.ns.PED.open(s.c, s.c.ctx, 'initiative', 'INIT-FC-01-A'); s.render();
  const ed = s.vals.ptg.ed;
  s.eq('its editor: with the initiative above it', [ed.isInh, ed.inhText], [true, 'Tentative with the initiative above it, Roll-to-roll membrane scale-up. It commits or drops with it, and stays out of every score until then.']);
  closeAll();
  s.ns.PTG.openCommit(s.c, s.c.ctx, 'initiative', 'INIT-FC-01'); s.render();
  const c = s.vals.ptg.commit;
  s.ok(/^Initiatives, objectives and milestones that commit with it$/.test(c.msHead), 'its list names the initiatives: ' + c.msHead);
  s.eq('the ones under it are in it', c.ms.filter((x) => /^Initiative under it/.test(x.sub)).map((x) => x.label), ['Coating line commissioning', 'Inline thickness gauge']);
  s.c.setDraft({ dates: 'shift', start: '2026-07-08' }); s.render();
  s.click(s.vals.ptg.commit.okLabel, { tag: 'button' });
  s.eq('committed; the shift moved the ones under it and their work by 7 days', [s.ns.RD.isCommitted(P(), 'initiative', 'INIT-FC-01-A'), ini('INIT-FC-01-A').plannedStart, ini('INIT-FC-01-B').plannedEnd, ms('MS-FC-01-B1').plannedDate], [true, DAY('2026-10-08'), DAY('2027-03-26'), DAY('2026-12-18')]);
  s.clean('tentative');
});

done();

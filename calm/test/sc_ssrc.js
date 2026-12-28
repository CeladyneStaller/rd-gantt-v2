/* Product KPIs and model specifications that read objective KPIs (mods/ssrc, December 8), on the Product spec board.
     node test/sc_ssrc.js out/Spec-A.dc.html
   Corey, December 8: "The product KPI just needs the ability to read the KPI value from the objective KPI … if I
   add a new product, I need recreate all KPIs downstream to be linked." Then, on the first canvas: "We have 30
   objectives. That list will get extremely difficult to navigate. Add filtering options." Decided D-1 to D-7 (see
   mods/ssrc/mod.js). Clicks and types like a person, then checks what is on screen, the documents (s.c.D) and the
   numbers against the engine (rdcore.js, loaded here independently, over the maps the page hands it). */
const { Sim, done, textOf } = require('./dc');
const RD = require(require('./engine_path'));
const fs = require('fs');
const path = require('path');
/* every handler site of the feature must be fired: mods/ssrc, and its sites in Product spec's other templates */
const HIT = new Set();
const _render = Sim.prototype.render;
Sim.prototype.render = function () {
  const r = _render.call(this);
  this.els.forEach((el) => Object.keys(el.on).forEach((n) => { const f = el.on[n]; el.on[n] = (e) => { HIT.add(n.toLowerCase() + '@' + el.line); return f(e); }; }));
  return r;
};
const FILE = process.argv[2] || 'out/Spec-A.dc.html';
const fresh = () => new Sim(FILE);
const spec = (s) => s.c.D.spec['SPEC-DIV-EL'];
const pf = (s) => s.c.D.portfolio;
const exe = (s, dv) => s.c.D.docs['EXEC-' + (dv || 'DIV-EL')];
const execOf = (s) => { const o = {}; Object.keys(s.c.D.docs || {}).forEach((id) => { if (/^EXEC-/.test(id)) o[id] = s.c.D.docs[id]; }); return o; };
/* the maps Product spec hands the engine: its SPEC document, the portfolio and Execution's documents (read only) */
const emOf = (s) => RD.withPortfolio(pf(s), Object.assign({ DOC: spec(s) }, execOf(s)));
const akOf = (s) => { const ex = execOf(s); return spec(s).kpis.concat(pf(s).kpis || []).concat(...Object.keys(ex).map((id) => ex[id].kpis || [])); };
const kOf = (s, id) => akOf(s).find((k) => k.id === id);
const toasts = (s) => s.vals.ui.toasts.map((t) => t.text);
const saw = (s, text) => toasts(s).some((t) => t.indexOf(text) >= 0);
const top = (s) => { const sh = s.c.state.sheets || []; return sh.length ? sh[sh.length - 1] : null; };
const pick = (s) => s.vals.ssrc.pick;
const adder = (s) => s.vals.ssrc.add;
const snapExec = (s) => JSON.stringify(execOf(s));
const R3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
/* a menu button by its label, the nth of them (the spec "Rated stack power" and the product KPI share a name) */
const menuBtn = (s, name, nth) => s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'More actions for ' + name && !!el.on.onClick)[nth || 0];
const openMenu = (s, name, nth) => { const b = menuBtn(s, name, nth); if (!b) throw new Error('no menu for ' + name); s.fire(b, 'onClick'); };
const sel = (s, key, v) => s.type((el) => el.tag === 'select' && el.attrs['data-k'] === key, v);
const boxOf = (rowKey) => (el) => el.tag === 'input' && el.attrs.type === 'checkbox' && !!el.parent && (el.parent.attrs['data-k'] === rowKey || (!!el.parent.parent && el.parent.parent.attrs['data-k'] === rowKey));
const tickRow = (s, rowKey, on) => s.check(boxOf(rowKey), on !== false);
/* A's button, as drawn: its label and whether it is off */
const pickBtn = (s) => { const b = s.all((el) => el.tag === 'button' && /\bpri\b/.test(el.attrs.class || '') && el.on.onClick && /^Read from /.test(textOf(el)))[0]; return [textOf(b), b.attrs.disabled === true]; };
const rowOf = (s, rowKey) => s.all((el) => el.attrs['data-k'] === rowKey)[0];
const groupHead = (s, objId) => s.all((el) => el.tag === 'button' && el.parent && el.parent.attrs['data-k'] === 'g-' + objId && el.on.onClick)[0];

/* More objectives in Execution (the sample has three with KPIs): Electrolyzer in Q3 2026 to Q1 2027 on Tera stack,
   Tera system and none, Fuel Cell on HP membrane, and one tentative objective (never offered: only committed work).
   As if Execution had saved them; Product spec only reads them. */
const at = (m, d) => Date.UTC(2026, m - 1, d, 15);
function inject(s) {
  const P = pf(s), EL = exe(s), FC = exe(s, 'DIV-FC');
  const span = { '2026Q3': [2373, 2459], '2026Q4': [2465, 2543], '2027Q1': [2560, 2641] };
  const O = (id, div, q, statement, owner, cls) => P.objectives.push(Object.assign({ id, divisionId: div, initiativeId: null, quarter: q, statement, owner, plannedStart: span[q][0], plannedEnd: span[q][1], milestoneIds: [], productId: null, modelId: null, order: 50 + P.objectives.length }, cls));
  const KR = (doc, objId, id, statement) => doc.keyResults.push({ id, objectiveId: objId, statement, trackingType: 'kpi' });
  const G = (doc, objId, id, name, plannedDate) => {
    const set = 'SGSET-' + objId + '-1';
    if (!doc.stageGateSets.some((x) => x.id === set)) doc.stageGateSets.push({ id: set, objectiveId: objId, name: 'Stage-gates', order: 0, chained: true });
    doc.stageGates.push({ id, objectiveId: objId, setId: set, name, gate_id: '', plannedDate, actualDate: null, status: 'active', order: doc.stageGates.filter((g) => g.objectiveId === objId).length });
  };
  const KP = (doc, objId, id, hostType, hostId, name, type, dir, target, unit, more) => doc.kpis.push(Object.assign({ id, objectiveId: objId, hostType, hostId, name, targetType: type, direction: dir, target, unit, order: 0 }, more || {}));
  const U = (doc, kpiId, ts, value) => doc.kpiUpdates.push({ id: 'U-' + kpiId + '-' + ts, kpiId, value, timestamp: ts, note: '', by: 'toru@celadyne.com' });
  O('OBJ-T-E1', 'DIV-EL', '2026Q3', 'Reach 1.90 V at 2 A/cm² on the 3-cell stack', ['toru@celadyne.com'], { productId: 'PRD-EL-1' });
  KR(EL, 'OBJ-T-E1', 'KR-T-E1-1', 'Cut cell voltage to 1.90 V');
  KP(EL, 'OBJ-T-E1', 'KPI-T-E1-1', 'keyResult', 'KR-T-E1-1', 'Cell voltage at 2 A/cm²', 'statistical', 'down', 1.9, 'V', { statistic: 'average', readCount: 6 });
  U(EL, 'KPI-T-E1-1', at(8, 12), 1.91); U(EL, 'KPI-T-E1-1', at(8, 19), 1.89);
  G(EL, 'OBJ-T-E1', 'SG-T-E1-1', '3-cell build', 2395);
  KP(EL, 'OBJ-T-E1', 'KPI-T-E1-G1', 'stageGate', 'SG-T-E1-1', 'Leak test at 30 bar', 'binary', null, null, null);
  U(EL, 'KPI-T-E1-G1', at(7, 23), 1);
  O('OBJ-T-E2', 'DIV-EL', '2026Q4', 'Commission the Tera 250 kW skid controls', ['ken@celadyne.com'], { modelId: 'MDL-EL-2-1' });
  KR(EL, 'OBJ-T-E2', 'KR-T-E2-1', 'Follow a grid ramp');
  KP(EL, 'OBJ-T-E2', 'KPI-T-E2-1', 'keyResult', 'KR-T-E2-1', 'Ramp rate', 'demonstration', 'up', 10, '%/s');
  U(EL, 'KPI-T-E2-1', at(10, 8), 7.5);
  G(EL, 'OBJ-T-E2', 'SG-T-E2-1', 'Factory acceptance test', 2515);
  KP(EL, 'OBJ-T-E2', 'KPI-T-E2-G1', 'stageGate', 'SG-T-E2-1', 'Factory acceptance passed', 'binary', null, null, null);
  O('OBJ-T-E3', 'DIV-EL', '2026Q4', 'Map PTL porosity against mass-transport loss', ['priya@celadyne.com'], {});
  KR(EL, 'OBJ-T-E3', 'KR-T-E3-1', 'Find the porosity with the lowest loss');
  KP(EL, 'OBJ-T-E3', 'KPI-T-E3-1', 'keyResult', 'KR-T-E3-1', 'Mass-transport overpotential', 'demonstration', 'down', 60, 'mV');
  U(EL, 'KPI-T-E3-1', at(10, 9), 72);
  O('OBJ-T-E4', 'DIV-EL', '2027Q1', 'Raise operating pressure to 40 bar', ['toru@celadyne.com'], { productId: 'PRD-EL-1' });
  KR(EL, 'OBJ-T-E4', 'KR-T-E4-1', 'Hold crossover at 40 bar');
  KP(EL, 'OBJ-T-E4', 'KPI-T-E4-1', 'keyResult', 'KR-T-E4-1', 'H₂ in O₂ at 40 bar', 'demonstration', 'down', 1.5, '%');
  G(EL, 'OBJ-T-E4', 'SG-T-E4-1', '40 bar build', 2580);
  KP(EL, 'OBJ-T-E4', 'KPI-T-E4-G1', 'stageGate', 'SG-T-E4-1', 'Stack power at 2 A/cm²', 'demonstration', 'up', 25, 'kW');
  O('OBJ-T-F1', 'DIV-FC', '2026Q4', 'Measure chemical durability by OCV hold', ['maya@celadyne.com'], { modelId: 'MDL-FC-1-1' });
  KR(FC, 'OBJ-T-F1', 'KR-T-F1-1', 'Hold OCV for 500 h');
  KP(FC, 'OBJ-T-F1', 'KPI-T-F1-1', 'keyResult', 'KR-T-F1-1', 'OCV decay rate', 'demonstration', 'down', 0.5, 'mV/h');
  U(FC, 'KPI-T-F1-1', at(10, 12), 0.62);
  O('OBJ-T-F2', 'DIV-FC', '2027Q1', 'Reach 95 mS/cm at 30% RH', ['erin@celadyne.com'], { productId: 'PRD-FC-1' });
  KR(FC, 'OBJ-T-F2', 'KR-T-F2-1', 'Raise low-humidity conductivity');
  KP(FC, 'OBJ-T-F2', 'KPI-T-F2-1', 'keyResult', 'KR-T-F2-1', 'Proton conductivity at 30% RH', 'demonstration', 'up', 95, 'mS/cm');
  /* tentative: Planning has not committed it, so nothing reads it */
  O('OBJ-T-T1', 'DIV-EL', '2026Q4', 'Try a thinner membrane', ['toru@celadyne.com'], { productId: 'PRD-EL-1' });
  KR(EL, 'OBJ-T-T1', 'KR-T-T1-1', 'Thin it');
  KP(EL, 'OBJ-T-T1', 'KPI-T-T1-1', 'keyResult', 'KR-T-T1-1', 'Membrane thickness', 'demonstration', 'down', 12, 'µm');
  P.commitState = (P.commitState || []).concat([{ id: 'CS-T-1', kind: 'objective', itemId: 'OBJ-T-T1', status: 'tentative' }]);
  s.c.D.version++;
  s.render();
}
/* an independent count of what a filter leaves: committed objectives in Execution's documents with key-result or
   gate KPIs, by a test on the objective; the KPIs of those */
function countOf(s, test) {
  const P = pf(s), ex = execOf(s);
  let objs = 0, kpis = 0, total = 0;
  (P.objectives || []).forEach((o) => {
    const doc = ex['EXEC-' + o.divisionId];
    if (!doc || !RD.isCommitted(P, 'objective', o.id)) return;
    const ks = (doc.kpis || []).filter((k) => k.objectiveId === o.id && (k.hostType === 'keyResult' || k.hostType === 'stageGate')
      && (k.hostType !== 'keyResult' || (doc.keyResults || []).some((r) => r.id === k.hostId)) && (k.hostType !== 'stageGate' || (doc.stageGates || []).some((g) => g.id === k.hostId)));
    if (!ks.length) return;
    total++;
    if (test(o)) { objs++; kpis += ks.length; }
  });
  return { objs, kpis, total };
}
const prodOf = (s, o) => RD.effProduct(o, pf(s));

/* ===================================================================== A on the sample */
{
  const s = fresh();
  s.step('the Product KPIs panel: Add from objectives…, and Read from objective KPIs… in a product KPI’s menu', () => {
    s.clean('initial');
    s.ok(s.has('Add from objectives…', { within: 'product-kpis' }), 'Add from objectives… beside Add product KPI');
    openMenu(s, 'Rated stack power', 1);
    s.expect('Read from objective KPIs…');
    s.click('Read from objective KPIs…');
    s.eq('the sheet', [top(s).kind, pick(s).title, pick(s).sub], ['ssrc.pick', 'Read from objective KPIs', '“Rated stack power”, product Tera stack, ≥ 25 kW']);
    const c = countOf(s, (o) => o.divisionId === 'DIV-EL' && o.quarter >= '2026Q4' && prodOf(s, o) === 'PRD-EL-1');
    s.eq('it opens on this product, this quarter and later, in its division', [pick(s).f.summary, pick(s).f.sels.map((x) => x.v)], [c.objs + ' of ' + c.total + ' objectives, ' + c.kpis + ' KPIs', ['from', 'DIV-EL', 'PRD-EL-1', '', '']]);
    const kids = RD.childrenOf('KPI-PRD-EL-1-1', akOf(s)).length;
    s.eq('two KPIs in Execution link to it: said so', [kids, pick(s).notes.map((n) => n.text)], [2, ['2 KPIs in Execution link to it as well; with what it reads, the newest reading counts.']]);
    s.eq('nothing ticked; none has the same name and unit', [pick(s).n, pick(s).hasSugg, pick(s).saveLabel], [0, false, 'Read from none']);
    s.eq('it reads nothing, nothing is ticked: nothing to save, the button is off', pickBtn(s), ['Read from none', true]);
    tickRow(s, s.all((el) => /^r-/.test(el.attrs['data-k'] || ''))[0].attrs['data-k']);
    s.eq('one ticked: on', pickBtn(s), ['Read from 1 objective KPI', false]);
    tickRow(s, s.all((el) => /^r-/.test(el.attrs['data-k'] || ''))[0].attrs['data-k'], false);
    s.eq('unticked again: off', pickBtn(s), ['Read from none', true]);
    s.clean('the sheet');
    s.click('Cancel');
    s.eq('closed, nothing written', top(s), null);
  });
}

/* ===================================================================== the filters, over more objectives */
{
  const s = fresh();
  inject(s);
  const X0 = snapExec(s), SP0 = JSON.stringify(spec(s));
  s.step('nine objectives with KPIs (the tentative one is never offered); the list opens on this product', () => {
    openMenu(s, 'Rated stack power', 1);
    s.click('Read from objective KPIs…');
    const c = countOf(s, (o) => o.divisionId === 'DIV-EL' && o.quarter >= '2026Q4' && prodOf(s, o) === 'PRD-EL-1');
    s.eq('3 of 9: the tentative objective is left out', [c.total, pick(s).f.summary], [9, '3 of 9 objectives, ' + c.kpis + ' KPIs']);
    s.eq('this quarter first, then the coming ones; three or fewer open by themselves', pick(s).groups.map((g) => [g.key, g.open]), [['g-OBJ-EL-2026Q4-01', true], ['g-OBJ-EL-2026Q4-02', true], ['g-OBJ-T-E4', true]]);
    s.ok(!s.see('Try a thinner membrane'), 'the tentative objective is not listed');
    s.eq('each objective says its division, quarter, owners and product', pick(s).groups[1].sub, 'Electrolyzer, Q4 2026, Toru Hayashi and Priya Natarajan, Tera stack');
    s.clean('nine objectives');
  });
  s.step('Quarter: all quarters; past ones last, newest first; more than three fold, Open all opens them', () => {
    sel(s, 'qtr', 'all');
    const c = countOf(s, (o) => o.divisionId === 'DIV-EL' && prodOf(s, o) === 'PRD-EL-1');
    s.eq('four', [pick(s).f.summary, pick(s).groups.map((g) => g.key)], [c.objs + ' of 9 objectives, ' + c.kpis + ' KPIs', ['g-OBJ-EL-2026Q4-01', 'g-OBJ-EL-2026Q4-02', 'g-OBJ-T-E4', 'g-OBJ-T-E1']]);
    s.eq('folded: no rows', [pick(s).groups.every((g) => !g.open), s.all((el) => el.attrs && /^r-/.test(el.attrs['data-k'] || '')).length], [true, 0]);
    s.eq('the filters say so, and Reset filters is offered', [pick(s).f.canReset, pick(s).f.foldLabel], [true, 'Open all']);
    s.click('Open all');
    s.eq('open: every KPI of the four', [s.all((el) => /^r-/.test(el.attrs['data-k'] || '')).length, pick(s).f.foldLabel], [c.kpis, 'Fold all']);
    s.click('Fold all');
    s.eq('folded again', s.all((el) => /^r-/.test(el.attrs['data-k'] || '')).length, 0);
    s.fire(groupHead(s, 'OBJ-T-E1'), 'onClick');
    s.eq('one opened by its own button', [pick(s).groups.filter((g) => g.open).map((g) => g.key), s.all((el) => /^r-/.test(el.attrs['data-k'] || '')).length], [['g-OBJ-T-E1'], 2]);
    s.eq('its header says it is open', groupHead(s, 'OBJ-T-E1').attrs['aria-expanded'], true);
    sel(s, 'qtr', '2026Q3');
    s.eq('one quarter: Q3 2026', [pick(s).f.summary, pick(s).groups.map((g) => g.key)], ['1 of 9 objectives, 2 KPIs', ['g-OBJ-T-E1']]);
    s.clean('quarters');
  });
  s.step('Division and Product: every division, every product, each choice counting its objectives under the others', () => {
    sel(s, 'qtr', 'all');
    sel(s, 'div', 'all');
    s.eq('a product outside the division stays picked when the division widens', pick(s).f.sels[2].v, 'PRD-EL-1');
    sel(s, 'prod', '');
    s.eq('all nine', pick(s).f.summary.split(',')[0], '9 of 9 objectives');
    const n = (pid) => countOf(s, (o) => (pid === 'none' ? !prodOf(s, o) : prodOf(s, o) === pid)).objs;
    s.eq('Product: each counted; Sales (Business Development) never offered', [pick(s).f.sels[2].opts.map((o) => o.label), pick(s).f.sels[1].opts.map((o) => o.label)],
      [['All products', 'HP membrane (' + n('PRD-FC-1') + ')', 'Tera stack (' + n('PRD-EL-1') + ')', 'Tera system (' + n('PRD-EL-2') + ')', 'No product (' + n('none') + ')'], ['Fuel Cell', 'Electrolyzer', 'All divisions']]);
    sel(s, 'prod', 'none');
    s.eq('No product: the objective classed to none', pick(s).groups.map((g) => g.key), ['g-OBJ-T-E3']);
    sel(s, 'prod', 'PRD-FC-1');
    sel(s, 'own', 'erin@celadyne.com');
    sel(s, 'div', 'DIV-EL');
    s.eq('…and so does the owner', pick(s).f.sels[3].v, '');
    s.eq('a division that does not hold the product drops it', [pick(s).f.sels[2].v, pick(s).f.summary.split(',')[0]], ['', countOf(s, (o) => o.divisionId === 'DIV-EL').objs + ' of 9 objectives']);
    s.clean('divisions and products');
  });
  s.step('Owner and Unit: counted the same way; an empty choice is left out', () => {
    sel(s, 'div', 'all');
    const own = (em) => countOf(s, (o) => (o.owner || []).indexOf(em) >= 0).objs;
    s.eq('owners, by name', pick(s).f.sels[3].opts.map((o) => o.label), ['Anyone', 'Erin Walsh (' + own('erin@celadyne.com') + ')', 'Ken Albright (1)', 'Maya Okafor (' + own('maya@celadyne.com') + ')', 'Priya Natarajan (' + own('priya@celadyne.com') + ')', 'Toru Hayashi (' + own('toru@celadyne.com') + ')']);
    sel(s, 'own', 'priya@celadyne.com');
    const pn = (pid) => countOf(s, (o) => (o.owner || []).indexOf('priya@celadyne.com') >= 0 && (pid === 'none' ? !prodOf(s, o) : prodOf(s, o) === pid)).objs;
    s.eq('with an owner picked, products count hers; the ones with none are left out', pick(s).f.sels[2].opts.map((o) => o.label), ['All products', 'Tera stack (' + pn('PRD-EL-1') + ')', 'No product (' + pn('none') + ')']);
    sel(s, 'own', 'toru@celadyne.com');
    s.eq('Toru’s', pick(s).f.summary.split(',')[0], own('toru@celadyne.com') + ' of 9 objectives');
    s.ok(pick(s).f.sels[4].opts.some((o) => o.label === 'kW (1)'), 'units count KPIs: one in kW among Toru’s');
    s.ok(!pick(s).f.sels[4].opts.some((o) => /^mV\b/.test(o.label)), 'a unit none of Toru’s KPIs has is left out (mV)');
    sel(s, 'unit', 'kW');
    s.eq('kW: the 40 bar gate', [pick(s).f.summary, pick(s).groups.map((g) => [g.key, g.count])], ['1 of 9 objectives, 1 KPI', [['g-OBJ-T-E4', '1 of 2 KPIs']]]);
    sel(s, 'own', 'ken@celadyne.com');
    s.eq('a picked unit stays a choice when nothing is left under it', [pick(s).f.sels[4].opts.find((o) => o.v === 'kW').label, pick(s).none, pick(s).noneText], ['kW (0)', true, 'No objective KPI matches these filters.']);
    s.click('Reset filters');
    const c = countOf(s, (o) => o.divisionId === 'DIV-EL' && o.quarter >= '2026Q4' && prodOf(s, o) === 'PRD-EL-1');
    s.eq('Reset filters: back to the opening ones', [pick(s).f.summary, pick(s).f.sels.map((x) => x.v), pick(s).f.canReset], ['3 of 9 objectives, ' + c.kpis + ' KPIs', ['from', 'DIV-EL', 'PRD-EL-1', '', ''], false]);
    s.clean('owners and units');
  });
  s.step('Key results, Stage-gates, With readings; the search', () => {
    const ex = exe(s);
    const shown = () => s.all((el) => /^r-/.test(el.attrs['data-k'] || '')).map((el) => el.attrs['data-k'].slice(2));
    const all0 = shown();
    s.click('Stage-gates');
    s.ok(shown().length > 0 && shown().every((id) => ex.kpis.find((k) => k.id === id).hostType === 'keyResult'), 'Stage-gates off: key-result KPIs only');
    s.eq('its chip says so', s.all((el) => el.tag === 'button' && textOf(el) === 'Stage-gates')[0].attrs['aria-pressed'], false);
    s.click('Stage-gates');
    s.click('With readings');
    const withR = all0.filter((id) => RD.effValue(kOf(s, id), akOf(s), emOf(s)) != null);
    s.eq('With readings: only KPIs with a value', shown().sort(), withR.sort());
    s.click('With readings');
    s.type('Find a KPI, key result, gate or objective', 'voltage');
    s.eq('a search opens what it finds', [pick(s).groups.map((g) => [g.key, g.open, g.count]), shown().map((id) => kOf(s, id).name)],
      [[['g-OBJ-EL-2026Q4-01', true, '3 of 8 KPIs']], ['Cell voltage at 2 A/cm²', 'Voltage decay rate', 'Voltage decay rate, 1,000 h']]);
    sel(s, 'qtr', 'all'); sel(s, 'div', 'all'); sel(s, 'prod', '');
    s.type('Find a KPI, key result, gate or objective', 'o');
    s.ok(pick(s).groups.length > 3 && pick(s).groups.every((g) => g.open), 'a search opens every objective it finds, however many (' + pick(s).groups.length + ')');
    s.click('Reset filters');
    s.type('Find a KPI, key result, gate or objective', 'sg-a2');
    s.eq('a gate’s tag, any case', shown().map((id) => [kOf(s, id).hostType, kOf(s, id).hostId]).every((x) => x[0] === 'stageGate' && x[1] === 'SG-EL-2026Q4-01-2'), true);
    s.type('Find a KPI, key result, gate or objective', 'lock tera');
    s.eq('an objective’s statement: all its KPIs', pick(s).groups.map((g) => [g.key, g.count]), [['g-OBJ-EL-2026Q4-02', '1 KPI']]);
    s.type('Find a KPI, key result, gate or objective', 'nothing like this');
    s.eq('none: said so, with Reset filters', [pick(s).none, s.see('No objective KPI matches these filters.')], [true, true]);
    s.fire(s.all((el) => el.tag === 'button' && textOf(el) === 'Reset filters' && el.parent && /ssrc-none/.test(el.parent.attrs.class || ''))[0], 'onClick');
    s.eq('Reset filters from the empty list', [pick(s).f.q, pick(s).none], ['', false]);
    s.clean('chips and search');
  });
  s.step('tick two, one in another unit; a search hides one; Ticked only; untick; read from one', () => {
    tickRow(s, 'r-KPI-T-E4-G1');
    tickRow(s, 'r-KPI-EL-2026Q4-01-1-1');
    const rv = pick(s).groups.find((g) => g.key === 'g-OBJ-EL-2026Q4-01').rows.find((r) => r.key === 'r-KPI-EL-2026Q4-01-1-1');
    s.eq('a different unit: warned on the ticked row (D-5)', [rv.on, rv.warn, rv.warnCls], [true, 'In V, not kW', 'tag ssrc-warn']);
    s.expect('In V, not kW');
    s.eq('the group says how many are ticked', pick(s).groups.find((g) => g.key === 'g-OBJ-EL-2026Q4-01').tickText, '1 ticked');
    s.eq('the rule and the button', [pick(s).rule, pick(s).saveLabel], ['With 2 ticked, the newest reading counts.', 'Read from 2 objective KPIs']);
    s.type('Find a KPI, key result, gate or objective', 'stack power');
    s.eq('a tick the search hides is still ticked, and said so', [pick(s).f.hasTickNote, pick(s).f.tickNote, top(s).d.sources], [true, '1 ticked not shown', ['KPI-T-E4-G1', 'KPI-EL-2026Q4-01-1-1']]);
    s.click('Ticked only (2)');
    s.eq('Ticked only: every ticked KPI, whatever the filters', [pick(s).f.summary, pick(s).groups.map((g) => g.rows.map((r) => r.key))], ['2 ticked KPIs in 2 objectives', [['r-KPI-EL-2026Q4-01-1-1'], ['r-KPI-T-E4-G1']]]);
    s.eq('no Reset filters while it shows them', pick(s).f.canReset, false);
    tickRow(s, 'r-KPI-EL-2026Q4-01-1-1', false);
    s.eq('unticked', [top(s).d.sources, pick(s).f.only.label], [['KPI-T-E4-G1'], 'Ticked only (1)']);
    s.click('Ticked only (1)');
    s.eq('filtering is not an unsaved change; ticking is', [JSON.stringify(top(s).d), s.c.sheetDirty(top(s))], ['{"sources":["KPI-T-E4-G1"]}', true]);
    s.click('Read from 1 objective KPI');
    s.ok(saw(s, '“Rated stack power” reads 1 objective KPI.'), 'toast: “Rated stack power” reads 1 objective KPI.');
    s.eq('written on the product KPI in the portfolio', pf(s).kpis.find((k) => k.id === 'KPI-PRD-EL-1-1').sources, ['KPI-T-E4-G1']);
    s.eq('nothing written to Execution’s documents or the SPEC document', [snapExec(s) === X0, JSON.stringify(spec(s)) === SP0], [true, true]);
    s.eq('closed', top(s), null);
    s.clean('read from one');
  });
  s.step('the row: what it reads; its value is the newest of what reaches it (D-2), from the engine', () => {
    s.expect('Reads SG-A1 of “Raise operating pressure…”');
    const k = kOf(s, 'KPI-PRD-EL-1-1');
    const e = RD.effValueSource(k, akOf(s), emOf(s));
    s.ok(e && !e.own && e.via !== 'KPI-T-E4-G1', 'the gate has no reading yet: the KPIs linked to it still give its value');
    /* Execution posts 27.5 kW on the 40 bar gate, newer than anything else that reaches it */
    exe(s).kpiUpdates.push({ id: 'U-T-E4-G1', kpiId: 'KPI-T-E4-G1', value: 27.5, timestamp: Date.UTC(2026, 9, 13, 18), note: '', by: 'toru@celadyne.com' });
    s.c.D.version++; s.render();
    s.eq('27.5 kW, through the gate', [R3(RD.effValue(k, akOf(s), emOf(s))), RD.effValueSource(k, akOf(s), emOf(s)).via], [27.5, 'KPI-T-E4-G1']);
    const row = s.all((el) => el.tag === 'tr' && el.attrs['data-k'] === 'KPI-PRD-EL-1-1')[0];
    s.ok(/27\.5 kW/.test(textOf(row)) && /From SG-A1, Oct 13/.test(textOf(row)), 'the row shows 27.5 kW, from SG-A1, Oct 13');
    s.ok(new RegExp('\\b' + Math.round(RD.kpiScoreResolved(k, akOf(s), emOf(s))) + '\\b').test(textOf(row)), 'its score, from the engine');
    s.clean('the row');
  });
  s.step('a key result read through its gate: From names the key result, dated by the gate’s reading', () => {
    /* the 40 bar objective's crossover KPI has no reading; a gate target links to it and has one */
    exe(s).kpis.push({ id: 'KPI-T-E4-G3', objectiveId: 'OBJ-T-E4', hostType: 'stageGate', hostId: 'SG-T-E4-1', linkParent: 'KPI-T-E4-1', linkType: 'contribute', name: null, direction: null, target: 1.2, unit: null, order: 2 });
    exe(s).kpiUpdates.push({ id: 'U-T-E4-G3', kpiId: 'KPI-T-E4-G3', value: 0.9, timestamp: Date.UTC(2026, 9, 12, 15), note: '', by: 'toru@celadyne.com' });
    s.click('Add product KPI');
    s.type('Name', 'Crossover at pressure');
    s.click('At most');
    s.type('Target', '1');
    s.type('Unit', '%');
    s.click('Save product KPI');
    const k = pf(s).kpis.find((x) => x.name === 'Crossover at pressure');
    openMenu(s, 'Crossover at pressure');
    s.click('Read from objective KPIs…');
    sel(s, 'qtr', 'all');
    s.type('Find a KPI, key result, gate or objective', '40 bar');
    tickRow(s, 'r-KPI-T-E4-1');
    s.click('Read from 1 objective KPI');
    const e = RD.effValueSource(kOf(s, k.id), akOf(s), emOf(s));
    s.eq('the engine: through the key result, from the gate', [e.via, e.src, R3(e.value)], ['KPI-T-E4-1', 'KPI-T-E4-G3', 0.9]);
    s.ok(/From KR1, Oct 12/.test(textOf(s.all((el) => el.tag === 'tr' && el.attrs['data-k'] === k.id)[0])), 'the row: From KR1 (the key result it reads), Oct 12 (the gate’s reading)');
    s.clean('through its gate');
  });
  s.step('its editor: Reads from objective KPIs, Change what it reads…, and Back', () => {
    s.click('Rated stack power', { within: 'product-kpis' });
    s.eq('Edit product KPI', [top(s).kind, s.vals.sspec.metricSheet.title], ['sspec.metric', 'Edit product KPI']);
    s.expect('SG-A1’s Stack power at 2 A/cm² of “Raise operating pressure to 40 bar”.');
    s.click('Change what it reads…');
    s.eq('A on top of the editor, with what it reads ticked', [s.c.state.sheets.map((x) => x.kind), top(s).d.sources], [['sspec.metric', 'ssrc.pick'], ['KPI-T-E4-G1']]);
    s.eq('what it reads is what is ticked: the button is off', pickBtn(s), ['Read from 1 objective KPI', true]);
    s.type('Find a KPI, key result, gate or objective', '40 bar');
    tickRow(s, 'r-KPI-T-E4-G1', false);
    tickRow(s, 'r-KPI-T-E4-1');
    s.eq('one swapped for another, as many ticked: on', [top(s).d.sources, pickBtn(s)], [['KPI-T-E4-1'], ['Read from 1 objective KPI', false]]);
    tickRow(s, 'r-KPI-T-E4-1', false);
    tickRow(s, 'r-KPI-T-E4-G1');
    s.eq('swapped back: off', pickBtn(s), ['Read from 1 objective KPI', true]);
    s.click('Back');
    s.eq('back to the editor', top(s).kind, 'sspec.metric');
    s.click('Cancel');
    s.eq('closed', top(s), null);
    s.clean('the editor');
  });
}

/* ===================================================================== B: suggestions */
{
  const s = fresh();
  inject(s);
  const addProdKpi = (name, unit, dir, target) => {
    s.click('Add product KPI');
    s.type('Name', name);
    s.click(dir === 'down' ? 'At most' : 'At least');
    s.type('Target', String(target));
    s.type('Unit', unit);
    s.click('Save product KPI');
    return pf(s).kpis.find((k) => k.hostType === 'product' && k.name === name);
  };
  s.step('a new product KPI with an objective KPI’s name and unit is offered it; Read it', () => {
    s.ok(!s.has('ssub-sugg'), 'no suggestion box on the sample');
    const k = addProdKpi('Cell voltage at 2 A/cm²', 'V', 'down', 1.85);
    s.ok(!!k, 'added');
    s.eq('one suggestion: this product’s objectives first, then the newest reading', [s.vals.ssub.prod.suggHead, s.vals.ssub.prod.sugg.map((x) => [x.kpiId, x.srcId])],
      ['An objective KPI has the same name and unit as one of these', [[k.id, 'KPI-EL-2026Q4-01-1-1']]]);
    s.expect('Cell voltage at 2 A/cm² on KR1 of “Qualify the 10-cell short stack for durability testing”, 1.825 V, Oct 13');
    s.c.setState({ ro: true }); s.render();
    s.ok(!s.has((el) => el.attrs && el.attrs['data-k'] === 'ssub-sugg'), 'read-only: no suggestions');
    s.c.setState({ ro: false }); s.render();
    s.ok(s.has((el) => el.attrs && el.attrs['data-k'] === 'ssub-sugg'), 'back: the suggestion box');
    s.ok(!s.has('Read all 1'), 'one suggestion: no Read all');
    s.click('Read KR1 for Cell voltage at 2 A/cm²');
    s.ok(saw(s, '“Cell voltage at 2 A/cm²” reads KR1’s Cell voltage at 2 A/cm².'), 'toast');
    s.eq('it reads it now; the box is gone', [pf(s).kpis.find((x) => x.id === k.id).sources, s.vals.ssub.prod.hasSugg], [['KPI-EL-2026Q4-01-1-1'], false]);
    const v = RD.effValue(kOf(s, k.id), akOf(s), emOf(s)), p = RD.kpiScoreParts(kOf(s, k.id), akOf(s), emOf(s));
    s.eq('its value and its sample are the key result’s own (D-4): 1.825 V, 4 of 10', [R3(v), p.n, p.expected, R3(p.score)], [1.825, 4, 10, 40]);
    s.ok(/1\.825 V/.test(textOf(s.all((el) => el.tag === 'tr' && el.attrs['data-k'] === k.id)[0])) && /4 of 10 readings/.test(textOf(s.all((el) => el.tag === 'tr' && el.attrs['data-k'] === k.id)[0])), 'the row: 1.825 V, From KR1, 4 of 10 readings');
    /* A shows the same name and unit at the top: tick the 3-cell stack's too, then leave with the X (nothing saved) */
    openMenu(s, 'Cell voltage at 2 A/cm²', 0);
    s.click('Change what it reads…');
    s.eq('Same name and unit: both key results, the one it reads ticked', pick(s).sugg.map((x) => [x.key, x.on]), [['s-KPI-EL-2026Q4-01-1-1', true], ['s-KPI-T-E1-1', false]]);
    tickRow(s, 's-KPI-T-E1-1');
    s.eq('ticked from the top', [top(s).d.sources, pick(s).rule], [['KPI-EL-2026Q4-01-1-1', 'KPI-T-E1-1'], 'With 2 ticked, the newest reading counts.']);
    s.fire(s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'Close' && !!el.on.onClick)[0], 'onClick');
    s.eq('the X leaves it as it was', [top(s), pf(s).kpis.find((x) => x.id === k.id).sources], [null, ['KPI-EL-2026Q4-01-1-1']]);
    s.clean('read it');
  });
  s.step('two more: one on another product’s objective, one in another division; Read all 2', () => {
    const a = addProdKpi('Ramp rate', '%/s', 'up', 10);
    const b = addProdKpi('OCV decay rate', 'mV/h', 'down', 0.5);
    s.eq('two suggestions', [s.vals.ssub.prod.suggHead, s.vals.ssub.prod.sugg.map((x) => x.srcId)], ['2 objective KPIs have the same name and unit as these', ['KPI-T-E2-1', 'KPI-T-F1-1']]);
    s.expect('Ramp rate on KR1 of “Commission the Tera 250 kW skid controls” (Tera system), 7.5%/s, Oct 8');
    s.click('Read all 2');
    s.ok(saw(s, '2 product KPIs now read their objective KPIs.'), 'toast');
    s.eq('both read theirs', [a.id, b.id].map((id) => pf(s).kpis.find((x) => x.id === id).sources), [['KPI-T-E2-1'], ['KPI-T-F1-1']]);
    s.eq('no box', s.vals.ssub.prod.hasSugg, false);
    s.clean('read all');
  });
  s.step('in another unit that converts: offered all the same, read in the product’s own unit, and it says so (December 26)', () => {
    const f = exe(s, 'DIV-FC').kpis.find((x) => x.id === 'KPI-T-F1-1'), b = pf(s).kpis.find((x) => x.hostType === 'product' && x.name === 'OCV decay rate'), rowOf = (id) => textOf(s.all((el) => el.tag === 'tr' && el.attrs['data-k'] === id)[0]);
    s.ok(/0\.62 mV\/h/.test(rowOf(b.id)), 'in the same unit: ' + rowOf(b.id));
    /* the objective's KPI goes to µV/h (as the portal has it), with its target and its reading */
    RD.portal.setUnit(Object.assign({ __portfolio__: pf(s) }, s.c.D.docs), 'EXEC-DIV-FC', { id: f.id, unit: 'µV/h' }); s.c.D.version++; s.render();
    s.eq('the objective’s: 620 µV/h of 500; the product’s still 0.62 mV/h, with the same score', [f.unit, f.target, R3(RD.effValue(kOf(s, f.id), akOf(s), emOf(s))), R3(RD.effValue(kOf(s, b.id), akOf(s), emOf(s))), RD.kpiScoreParts(kOf(s, b.id), akOf(s), emOf(s)).score === RD.kpiScoreParts(kOf(s, f.id), akOf(s), emOf(s)).score], ['µV/h', 500, 620, 0.62, true]);
    s.ok(/0\.62 mV\/h/.test(rowOf(b.id)), 'on its row too: ' + rowOf(b.id));
    openMenu(s, 'OCV decay rate', 0); s.click('Change what it reads…');
    const r = pick(s).sugg.find((x) => x.key === 's-KPI-T-F1-1'); s.eq('at the top, as one of its name, with what is done about the unit', [r.on, r.warn, r.warnCls, /^620 µV\/h/.test(r.last)], [true, 'In µV/h, read here in mV/h', 'tag', true]);
    s.fire(s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'Close' && !!el.on.onClick)[0], 'onClick');
    s.c.mutate((D) => { delete D.portfolio.kpis.find((x) => x.id === b.id).sources; }); s.render();
    s.eq('reading nothing, it is offered it again', s.vals.ssub.prod.sugg.map((x) => [x.kpiId, x.srcId]), [[b.id, 'KPI-T-F1-1']]); s.click('Read KR1 for OCV decay rate'); s.ok(/0\.62 mV\/h/.test(rowOf(b.id)), 'and reads it in its own unit');
    s.clean('another unit');
  });
  s.step('no suggestion for a product KPI that something already links to, or one that reads already', () => {
    /* an objective KPI named like Rated stack power, in kW: still not offered, two KPIs link to it already */
    exe(s).kpis.push({ id: 'KPI-T-E4-G2', objectiveId: 'OBJ-T-E4', hostType: 'stageGate', hostId: 'SG-T-E4-1', name: 'Rated stack power', targetType: 'demonstration', direction: 'up', target: 25, unit: 'kW', order: 1 });
    s.c.D.version++; s.render();
    s.ok(RD.childrenOf('KPI-PRD-EL-1-1', akOf(s)).length === 2 && !s.vals.ssub.prod.sugg.some((x) => x.kpiId === 'KPI-PRD-EL-1-1'), 'Rated stack power: two KPIs link to it');
    s.c.setState({ ro: true }); s.render();
    s.ok(!s.has('Add from objectives…') && !menuBtn(s, 'Rated stack power', 1), 'read-only: no Add from objectives…, no menus');
    s.c.setState({ ro: false }); s.render();
    s.clean('no suggestion');
  });
}

/* ===================================================================== C: Add from objectives */
{
  const s = fresh();
  inject(s);
  const X0 = snapExec(s), SP0 = JSON.stringify(spec(s));
  s.step('Add from objectives…: every product in the division, this quarter and later, folded', () => {
    s.click('Add from objectives…');
    const c = countOf(s, (o) => o.divisionId === 'DIV-EL' && o.quarter >= '2026Q4');
    s.eq('the sheet', [top(s).kind, adder(s).title, adder(s).sub, adder(s).f.summary], ['ssrc.add', 'Add product KPIs from objective KPIs', 'Product Tera stack', c.objs + ' of 9 objectives, ' + c.kpis + ' KPIs']);
    s.eq('All products: a new product has no objectives of its own yet', adder(s).f.sels[2].v, '');
    s.eq('five: folded', [adder(s).groups.length, adder(s).groups.every((g) => !g.open)], [5, true]);
    s.eq('nothing ticked: Add is off', [adder(s).canSave, adder(s).saveLabel], [false, 'Add product KPIs']);
    s.clean('C opens');
  });
  s.step('C’s own filters: Quarter, chips, Ticked only, Open all, Reset filters, the X', () => {
    sel(s, 'qtr', 'all');
    s.eq('all quarters', adder(s).f.summary.split(',')[0], countOf(s, (o) => o.divisionId === 'DIV-EL').objs + ' of 9 objectives');
    s.click('Open all');
    s.click('Key results');
    const ex = exe(s);
    const keys = s.all((el) => /^a-/.test(el.attrs['data-k'] || '')).map((el) => el.attrs['data-k'].slice(2));
    s.ok(keys.length > 0 && keys.every((id) => (ex.kpis.find((k) => k.id === id) || {}).hostType === 'stageGate') && adder(s).f.chips[0].pressed === false, 'Key results off: gate targets only');
    s.click('Key results');
    s.click('Fold all');
    s.click('With readings');
    s.eq('With readings on', adder(s).f.chips[2].pressed, true);
    s.click('With readings');
    s.click('Open all');
    s.eq('open', adder(s).groups.every((g) => g.open), true);
    s.click('Fold all');
    s.click('Reset filters');
    s.eq('back to the opening filters', adder(s).f.sels.map((x) => x.v), ['from', 'DIV-EL', '', '', '']);
    s.type('Find a KPI, key result, gate or objective', 'nothing like this');
    s.fire(s.all((el) => el.tag === 'button' && textOf(el) === 'Reset filters' && el.parent && /ssrc-none/.test(el.parent.attrs.class || ''))[0], 'onClick');
    s.eq('the empty list’s Reset filters', adder(s).f.q, '');
    s.fire(groupHead(s, 'OBJ-T-E2'), 'onClick');
    tickRow(s, 'a-KPI-T-E2-1');
    s.click('Ticked only (1)');
    s.eq('Ticked only', adder(s).f.summary, '1 ticked KPI in 1 objective');
    s.click('Ticked only (1)');
    tickRow(s, 'a-KPI-T-E2-1', false);
    s.fire(s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'Close' && !!el.on.onClick)[0], 'onClick');
    s.eq('the X closes it', top(s), null);
    s.click('Add from objectives…');
    s.click('Cancel');
    s.eq('Cancel closes it', top(s), null);
    s.click('Add from objectives…');
    s.clean('C’s filters');
  });
  s.step('tick one with a target, a pass-or-fail gate, a bad target; then add', () => {
    s.fire(groupHead(s, 'OBJ-T-E3'), 'onClick');
    tickRow(s, 'a-KPI-T-E3-1');
    s.eq('its target, the objective KPI’s to start', adder(s).groups.find((g) => g.key === 'g-OBJ-T-E3').rows[0].tgt, '60');
    s.type('Product target for Mass-transport overpotential', 'abc');
    s.click('Add 1 product KPI');
    s.eq('a number, please', s.c.state.sheets[0].err, 'Use a number for the target of Mass-transport overpotential, like 1.8.');
    s.type('Product target for Mass-transport overpotential', '55');
    s.type('Find a KPI, key result, gate or objective', 'factory');
    tickRow(s, 'a-KPI-T-E2-G1');
    s.expect('Pass or fail');
    s.eq('two ticked, one hidden by the search', [adder(s).saveLabel, adder(s).f.tickNote], ['Add 2 product KPIs', '1 ticked not shown']);
    const n0 = pf(s).kpis.length;
    s.click('Add 2 product KPIs');
    s.ok(saw(s, '2 product KPIs added, each reading its objective KPI.'), 'toast');
    const made = pf(s).kpis.slice(n0);
    s.eq('two product KPIs on Tera stack, each reading the KPI it came from', made.map((k) => [k.hostType, k.hostId, k.objectiveId, k.name, k.targetType, k.direction, k.target, k.unit, k.sources]),
      [['product', 'PRD-EL-1', null, 'Mass-transport overpotential', 'demonstration', 'down', 55, 'mV', ['KPI-T-E3-1']], ['product', 'PRD-EL-1', null, 'Factory acceptance passed', 'binary', null, null, null, ['KPI-T-E2-G1']]]);
    s.eq('ids of their own', [new Set(akOf(s).map((k) => k.id)).size === akOf(s).length, made.every((k) => /^KPI-/.test(k.id))], [true, true]);
    s.eq('nothing written to Execution or the SPEC document', [snapExec(s) === X0, JSON.stringify(spec(s)) === SP0], [true, true]);
    s.eq('the 72 mV reading scores against 55 mV, from the engine', R3(RD.effValue(kOf(s, made[0].id), akOf(s), emOf(s))), 72);
    s.ok(s.see('Reads KR1 of “Map PTL porosity against…”'), 'its row says what it reads');
    s.clean('added');
  });
  s.step('one a KPI of this product reads already is not offered again; a tick another save overtakes is dropped', () => {
    s.click('Add from objectives…');
    sel(s, 'qtr', 'all');
    s.click('Open all');
    const r = rowOf(s, 'a-KPI-T-E3-1');
    s.eq('Mass-transport overpotential: read by the product KPI just added, its box off', [/\bhas\b/.test(r.attrs.class), s.all(boxOf('a-KPI-T-E3-1'))[0].attrs.disabled, textOf(r).indexOf('Already read by “Mass-transport overpotential”') >= 0], [true, true, true]);
    s.eq('one nothing here reads: its box on', [/\bhas\b/.test(rowOf(s, 'a-KPI-T-E2-1').attrs.class), s.all(boxOf('a-KPI-T-E2-1'))[0].attrs.disabled], [false, false]);
    /* Tera system reads the 40 bar crossover: still offered to Tera stack */
    pf(s).kpis.push({ id: 'KPI-PRD-EL-2-9', objectiveId: null, hostType: 'product', hostId: 'PRD-EL-2', linkParent: null, name: 'Crossover', targetType: 'demonstration', direction: 'down', target: 2, unit: '%', sources: ['KPI-T-E4-1'] });
    s.c.D.version++; s.render();
    s.eq('read by another product only: offered', s.all(boxOf('a-KPI-T-E4-1'))[0].attrs.disabled, false);
    tickRow(s, 'a-KPI-T-E2-1');
    tickRow(s, 'a-KPI-T-E4-1');
    s.eq('two ticked', adder(s).saveLabel, 'Add 2 product KPIs');
    /* meanwhile another tab adds a product KPI to Tera stack that reads the ramp rate */
    pf(s).kpis.push({ id: 'KPI-PRD-EL-1-9', objectiveId: null, hostType: 'product', hostId: 'PRD-EL-1', linkParent: null, name: 'Ramp rate', targetType: 'demonstration', direction: 'up', target: 10, unit: '%/s', sources: ['KPI-T-E2-1'] });
    s.c.D.version++; s.render();
    const rr = adder(s).groups.find((g) => g.key === 'g-OBJ-T-E2').rows.find((x) => x.key === 'a-KPI-T-E2-1');
    s.eq('the ramp rate: read here now, so no longer ticked', [rr.has, rr.on, adder(s).saveLabel], [true, false, 'Add 1 product KPI']);
    const n0 = pf(s).kpis.length;
    s.click('Add 1 product KPI');
    s.eq('only the crossover is added', pf(s).kpis.slice(n0).map((k) => [k.hostId, k.name, k.sources]), [['PRD-EL-1', 'H₂ in O₂ at 40 bar', ['KPI-T-E4-1']]]);
    s.clean('read already');
  });
}

/* ===================================================================== D-6: a model's specifications and components */
{
  const s = fresh();
  const P0 = JSON.stringify(pf(s)), X0 = snapExec(s);
  s.step('a specification’s menu and a component metric’s: Read from objective KPIs…; not on a linked one', () => {
    openMenu(s, 'Rated stack power', 0);
    s.ok(!s.see('Read from objective KPIs…'), 'the linked specification (it inherits from the product KPI) cannot');
    openMenu(s, 'Rated stack power', 0);
    openMenu(s, 'Specific energy');
    s.expect('Read from objective KPIs…');
    s.click('Read from objective KPIs…');
    s.eq('A for the model’s specification', [pick(s).sub, pick(s).f.sels[2].v], ['“Specific energy”, model Tera 25-30-R5, ≤ 52 kWh/kg', 'PRD-EL-1']);
    s.click('Cancel');
    s.clean('menus');
  });
  s.step('the model’s Decay reads the 500 h gate: written in the SPEC document; scored in the model', () => {
    const kid = 'KPI-EL-1-1-3-1';
    openMenu(s, 'Decay at 2 A/cm²');
    s.click('Read from objective KPIs…');
    const own = (spec(s).kpiUpdates || []).filter((u) => u.kpiId === kid).length;
    s.eq('its own readings in Product spec are said to outrank what it reads', pick(s).notes.map((n) => n.text).filter((t) => /of its own/.test(t)).length, own ? 1 : 0);
    s.type('Find a KPI, key result, gate or objective', 'decay');
    tickRow(s, 'r-KPI-EL-2026Q4-01-5-1');
    s.click('Read from 1 objective KPI');
    s.ok(saw(s, '“Decay at 2 A/cm²” reads 1 objective KPI.'), 'toast');
    s.eq('written in the SPEC document, not the portfolio or Execution', [spec(s).kpis.find((k) => k.id === kid).sources, JSON.stringify(pf(s)) === P0, snapExec(s) === X0], [['KPI-EL-2026Q4-01-5-1'], true, true]);
    const k = kOf(s, kid), e = RD.effValueSource(k, akOf(s), emOf(s));
    s.eq('its value: its own readings outrank; else the gate’s', e && e.own ? 'own' : e && e.via, own ? 'own' : 'KPI-EL-2026Q4-01-5-1');
    s.expect('Reads SG-A2 of “Qualify the 10-cell short…”');
    const krS = RD.keyResultScore('KR-EL-1-1-3', emOf(s)), mS = RD.objectiveScore('MDL-EL-1-1', emOf(s));
    const card = s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'More actions for S3')[0];
    let p = card; while (p && !/^S3 /.test(textOf(p))) p = p.parent;
    s.ok(krS != null && !!p && new RegExp('\\b' + Math.round(krS) + '\\b').test(textOf(p)), 'S3’s score on its card, from the engine (' + Math.round(krS) + ')');
    s.ok(mS != null && s.see('Tera 25-30-R5 ' + Math.round(mS)), 'the model’s score in the tree, from the engine (' + Math.round(mS) + ')');
    s.clean('the specification reads');
  });
  s.step('a component metric reads a gate; the specification sheet’s Reads line', () => {
    openMenu(s, 'Interfacial contact resistance');
    s.click('Read from objective KPIs…');
    sel(s, 'prod', '');
    s.type('Find a KPI, key result, gate or objective', 'contact');
    const rk = s.all((el) => /^r-/.test(el.attrs['data-k'] || ''))[0].attrs['data-k'];
    tickRow(s, rk);
    s.click('Read from 1 objective KPI');
    s.eq('written on the component metric', spec(s).kpis.find((k) => k.id === 'KPI-EL-1-1-C3-1').sources, [rk.slice(2)]);
    /* the specification sheet: S3 Decay at 2 A/cm² */
    openMenu(s, 'S3');
    s.click('Edit specification', { within: 'More actions for S3' });
    s.expect('SG-A2’s Voltage decay rate of “Qualify the 10-cell short stack for durability testing”.');
    s.click('Change what it reads…');
    s.eq('A on top of the specification sheet', [s.c.state.sheets.map((x) => x.kind), top(s).d.sources], [['sspec.spec', 'ssrc.pick'], ['KPI-EL-2026Q4-01-5-1']]);
    tickRow(s, 'r-KPI-EL-2026Q4-01-5-1', false);
    s.click('Read from none');
    s.ok(saw(s, '“Decay at 2 A/cm²” reads nothing now.'), 'toast: reads nothing now');
    s.eq('its sources are gone from the document', spec(s).kpis.find((k) => k.id === 'KPI-EL-1-1-3-1').sources, undefined);
    s.eq('back to the specification sheet, saying so', [top(s).kind, s.see('Nothing yet. Its value comes from its own readings and the KPIs linked to it.')], ['sspec.spec', true]);
    s.click('Cancel');
    /* the component's own sheet carries the same table and menu */
    openMenu(s, 'C3');
    s.click('Edit component', { within: 'More actions for C3' });
    const b = s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'More actions for Interfacial contact resistance' && !!el.on.onClick);
    s.fire(b[b.length - 1], 'onClick');
    s.click('Change what it reads…');
    s.eq('A on top of the component sheet', s.c.state.sheets.map((x) => x.kind).slice(-1), ['ssrc.pick']);
    s.c.closeAllSheets(); s.render();
    s.clean('component and specification sheet');
  });
}

/* ===================================================================== what is gone, and what outranks */
{
  const s = fresh();
  s.step('a source Execution deleted: Reads nothing now; A drops it when saved', () => {
    pf(s).kpis.find((k) => k.id === 'KPI-PRD-EL-1-1').sources = ['KPI-GONE'];
    s.c.D.version++; s.render();
    s.expect('Reads nothing now');
    openMenu(s, 'Rated stack power', 1);
    s.expect('Change what it reads…');
    s.click('Change what it reads…');
    s.eq('nothing ticked', top(s).d.sources, []);
    s.click('Read from none');
    s.eq('dropped', pf(s).kpis.find((k) => k.id === 'KPI-PRD-EL-1-1').sources, undefined);
    s.clean('gone');
  });
  s.step('a product KPI with readings of its own: said so in A', () => {
    s.type('New reading for Rated stack power, in kW', '26', { within: 'product-kpis' });
    s.key('New reading for Rated stack power, in kW', 'Enter', { within: 'product-kpis' });
    const own = (pf(s).kpiUpdates || []).filter((u) => u.kpiId === 'KPI-PRD-EL-1-1').length;
    openMenu(s, 'Rated stack power', 1);
    s.click('Read from objective KPIs…');
    s.ok(own > 0 && pick(s).notes.some((n) => n.text === '“Rated stack power” has ' + own + ' reading' + (own === 1 ? '' : 's') + ' of its own, posted here in Product spec. A KPI’s own readings outrank what it reads.'), 'the note on its own readings');
    s.click('Cancel');
    s.clean('own readings');
  });
  s.step('a sheet whose KPI was deleted meanwhile', () => {
    openMenu(s, 'Specific energy');
    s.click('Read from objective KPIs…');
    const i = spec(s).kpis.findIndex((k) => k.id === 'KPI-EL-1-1-2-1');
    spec(s).kpis.splice(i, 1);
    s.c.D.version++; s.render();
    s.eq('said so; Close', [pick(s).gone, s.see('This KPI was deleted.'), pick(s).saveLabel], [true, true, 'Close']);
    s.fire(s.all((el) => el.tag === 'button' && textOf(el) === 'Close' && !!el.on.onClick)[0], 'onClick');
    s.eq('closed', top(s), null);
    s.clean('deleted meanwhile');
  });
}

/* every handler site of the feature: mods/ssrc, and the December 8 sites in sspec and ssub */
{
  const s0 = fresh();
  const sites = [];
  (function walk(n) { if (n.attrs) for (const k of Object.keys(n.attrs)) if (k.startsWith('on')) sites.push(k + '@' + n.line); (n.kids || []).forEach(walk); })(s0.parsed.tree);
  const mine = sites.filter((k) => {
    const m = s0.parsed.srcmap[k.split('@')[1]];
    if (!m) return false;
    if (m[0] === 'mods/ssrc/slot-sheets.html') return true;
    if (!/^mods\/(sspec|ssub)\//.test(m[0])) return false;
    const src = fs.readFileSync(path.join(__dirname, '..', m[0]), 'utf8').split('\n')[m[1] - 1] || '';
    return /srcLabel|\.src\}\}|readsLabel|\.reads\}\}|addFrom|readAll|sg\.read/.test(src);
  });
  const missed = mine.filter((k) => !HIT.has(k.toLowerCase()));
  s0.ok(mine.length > 20 && !missed.length, 'every handler site of the feature is fired (' + (mine.length - missed.length) + ' of ' + mine.length + ')' + (missed.length ? ': ' + missed.map((k) => k + ' ' + (s0.parsed.srcmap[k.split('@')[1]] || []).join(':')).join(', ') : ''));
}
done();

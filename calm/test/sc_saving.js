/* Safe saving on the pages (December 21; F-1, F-2 and D-1 to D-12), by real clicks on the sample boards.
     node test/sc_saving.js out/Main.dc.html        and Sales-A, Plan-A, Mine-A, Orders-A, Spec-A
   1. Every editor of a record, while someone else changes that record: what this person hadn't touched is taken in, said in the
      editor and kept by Save; what both changed stays theirs to choose, with the other value one press away; a record that
      went can't be saved back.
   2. An objective that has ended: nothing on it changes from any page, whatever is pressed; its final score; who may end it,
      reopen it and record today's score as final.
   3. What is still open from an earlier quarter, above the page's own.
   4. What a lock kept out, opened again in Revise plan and Revise OKR.
   The merge itself is test/saving.js; saving through the broker, the live suites and live/e2e.js. */
const path = require('path');
const { Sim, done, textOf } = require('./dc');
const file = process.argv[2] || 'out/Main.dc.html';
let s = new Sim(file);
const APP = s.c.APP, SALES = APP === 'sales';
const fresh = (o) => { s = new Sim(file); if (o) { s.c.setState(o); s.render(); } return s; };
const J = (x) => JSON.parse(JSON.stringify(x));
const by = (l, id, k) => (l || []).find((x) => x && x[k || 'id'] === id);
const P = (D) => D.portfolio;
/* someone else's save comes in, as the page takes it (kit/net.js: the document, then C.rebaseSheets) */
function land(fn) { fn(s.c.D); s.c.D.version = (s.c.D.version || 0) + 1; s.c.rebaseSheets(); s.c.bump(); return s.flush(0); }
const sheet = () => s.c.sheet();
const marks = () => { const c = s.vals.ui.chg; return Object.keys(c).filter((k) => c[k] && c[k].on).map((k) => c[k]); };
const mark = (k) => { const c = s.vals.ui.chg; return c[k] || c.list.find((x) => x.k === 'chg-' + k) || null; };
const pick = (id) => { s.c.setState({ objId: id, sheets: [], menu: '' }); return s.render(); };
const tab = (t) => s.click(t, { within: 'Objective sections' });
const ED = { within: 'Editor' };
const TAKEN = /^Changed by someone else while this was open\./, YOURS = /^Someone else changed this while you were editing/, PART = /^Someone else changed part of this while it was open\. Your changes are still in it\.$/;
const GONE = 'Someone else deleted this while it was open, so it can’t be saved.';

/* ============================================================ 1. an open editor */
const EL = 'EXEC-DIV-EL', BD = 'BIZ-DIV-BD', EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', BD1 = 'OBJ-BD-2026Q4-01';
const DOC = SALES ? BD : EL, doc = (D) => D.docs[DOC], spec = (D) => D.spec['SPEC-DIV-EL'];
const drop = (l, id, k) => { const i = l.findIndex((x) => x && x[k || 'id'] === id); if (i >= 0) l.splice(i, 1); };
/* each: open it; the record; a field of someone else's (record field, value, draft field); this person's (label, draft
   field, value typed, record field, what is stored); the other's value for that same field; Save's words; the record's delete */
const EDITORS = {
  exec: [
    { name: 'a stage-gate', kind: 'gates.edit', open: () => { tab('Stage-gates'); s.click('1,000 h endurance hold', { within: 'ws-SGSET-EL-2026Q4-01-1' }); }, rec: (D) => by(doc(D).stageGates, 'SG-EL-2026Q4-01-3'),
      theirs: ['intention', 'Theirs'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save gate', del: (D) => drop(doc(D).stageGates, 'SG-EL-2026Q4-01-3'), list: (D) => doc(D).stageGates },
    { name: 'a workstream', kind: 'gates.ws', open: () => { tab('Stage-gates'); s.click('Actions for workstream Durability', { within: 'ws-SGSET-EL-2026Q4-01-1' }); s.click('Edit workstream', { within: 'ws-SGSET-EL-2026Q4-01-1' }); }, rec: (D) => by(doc(D).stageGateSets, 'SGSET-EL-2026Q4-01-1'),
      theirs: ['chained', false], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save workstream', del: (D) => drop(doc(D).stageGateSets, 'SGSET-EL-2026Q4-01-1'), list: (D) => doc(D).stageGateSets },
    { name: 'a target', kind: 'kpi.target', open: () => { tab('Key results'); s.click('~Demonstrate cell-to-cell'); s.click('key:kpi.name=Cell voltage at 2 A/cm²'); }, rec: (D) => by(doc(D).kpis, 'KPI-EL-2026Q4-01-1-1'),
      theirs: ['unit', 'mV'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save KPI', del: (D) => drop(doc(D).kpis, 'KPI-EL-2026Q4-01-1-1'), list: (D) => doc(D).kpis },
    { name: 'a linked target’s override', kind: 'kpi.override', open: () => { tab('Key results'); s.click('~Hold H₂-in-O₂ crossover'); s.click('key:kpi.override=~H₂ in O₂'); }, rec: (D) => by(doc(D).kpis, 'KPI-EL-2026Q4-01-3-1'),
      theirs: ['target', 0.8], mine: ['Name here', 'name', 'Mine', 'localName'], clash: 'Theirs too', save: 'Save override', del: (D) => drop(doc(D).kpis, 'KPI-EL-2026Q4-01-3-1'), list: (D) => doc(D).kpis },
    { name: 'a problem', kind: 'fmea.edit', open: () => { tab('RAID log'); s.click('Seal creep at 80 °C lets hydrogen into the oxygen loop', { within: 'prob-r_el_seal' }); }, rec: (D) => by(doc(D).risks, 'r_el_seal', 'rid'),
      theirs: ['status', 'resolved'], mine: ['Problem', 'problem', 'Mine', 'problem'], clash: 'Theirs too', save: 'Save changes', del: (D) => drop(doc(D).risks, 'r_el_seal', 'rid'), list: (D) => doc(D).risks },
    { name: 'a Kanban tile', kind: 'kb.tile', obj: EL2, open: () => { tab('Kanban'); s.click('Porous transport layer'); }, rec: (D) => by(by(doc(D).boards, 'BRD-EL-LOCK').tiles, 'tile-ptl'),
      theirs: ['assignee', 'toru@celadyne.com'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save tile', in: { within: 'kb-tile-sheet' }, del: (D) => drop(by(doc(D).boards, 'BRD-EL-LOCK').tiles, 'tile-ptl'), list: (D) => by(doc(D).boards, 'BRD-EL-LOCK').tiles },
    { name: 'an assumption', kind: 'raid.item', open: () => { tab('RAID log'); s.click('~The 500 h screen at 80 °C'); }, rec: (D) => doc(D).assumptions.find((x) => x.objectiveId === EL1 && x.no === 1),
      theirs: ['rides', 'Theirs'], mine: ['What the plan takes as true', 'text', 'Mine', 'text'], clash: 'Theirs too', save: 'Save', del: (D) => { const l = doc(D).assumptions; l.splice(l.findIndex((x) => x.objectiveId === EL1 && x.no === 1), 1); }, list: (D) => doc(D).assumptions }
  ],
  sales: [
    { name: 'a stage-gate', kind: 'gates.edit', open: () => { pick(BD1); tab('Stage-gates'); s.click('Interconnection study scoped', { within: '~ws-' }); }, rec: (D) => by(doc(D).stageGates, 'SG-BD-2026Q4-01-2'),
      theirs: ['intention', 'Theirs'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save gate', del: (D) => drop(doc(D).stageGates, 'SG-BD-2026Q4-01-2'), list: (D) => doc(D).stageGates },
    { name: 'a target', kind: 'kpi.target', open: () => { pick(BD1); tab('Key results'); s.click('~Grow qualified pipeline'); s.click('key:kpi.name=Qualified pipeline value'); }, rec: (D) => by(doc(D).kpis, 'KPI-BD-2026Q4-01-2-1'),
      theirs: ['unit', '€M'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save KPI', del: (D) => drop(doc(D).kpis, 'KPI-BD-2026Q4-01-2-1'), list: (D) => doc(D).kpis }
  ],
  plan: [
    { name: 'an objective', kind: 'ped.edit', open: () => { go('Structure'); menu('Qualify the 10-cell short stack for durability testing', 'Edit'); }, rec: (D) => by(P(D).objectives, EL1),
      theirs: ['plannedEnd', 2550], mine: ['Statement', 'statement', 'Mine', 'statement'], clash: 'Theirs too', save: 'Save objective', del: (D) => drop(P(D).objectives, EL1), list: (D) => P(D).objectives },
    { name: 'an initiative', kind: 'ped.edit', open: () => { go('Structure'); menu('Stack cost-down', 'Edit'); }, rec: (D) => by(P(D).initiatives, 'INIT-EL-02'),
      theirs: ['desc', 'Theirs'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save initiative', del: (D) => drop(P(D).initiatives, 'INIT-EL-02'), list: (D) => P(D).initiatives },
    { name: 'a milestone', kind: 'ped.edit', open: () => { go('Structure'); menu('Pilot line ready for customer audit', 'Edit'); }, rec: (D) => by(P(D).milestones, 'MS-FC-01-01'),
      theirs: ['trl', 6], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save milestone', del: (D) => drop(P(D).milestones, 'MS-FC-01-01'), list: (D) => P(D).milestones },
    { name: 'a product', kind: 'ped.edit', open: () => { go('Structure'); menu('HP membrane', 'Edit'); }, rec: (D) => by(P(D).products, 'PRD-FC-1'),
      theirs: ['code', 'ZZ'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save product', del: (D) => drop(P(D).products, 'PRD-FC-1'), list: (D) => P(D).products },
    { name: 'a division', kind: 'ped.edit', open: () => { go('Structure'); menu('Partnerships', 'Edit'); }, rec: (D) => by(P(D).divisions, 'DIV-PT'),
      theirs: null, mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save division', del: (D) => drop(P(D).divisions, 'DIV-PT'), list: (D) => P(D).divisions },
    { name: 'an initiative’s target', kind: 'ped.target', open: () => { go('Structure'); menu('Tera component lock', 'Edit'); s.click('~Edit target Stack voltage efficiency'); }, rec: (D) => by(P(D).kpis, 'KPI-EL-01-1'),
      theirs: ['unit', 'pct'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: 'Save target', then: 'Save initiative', del: (D) => drop(P(D).kpis, 'KPI-EL-01-1'), list: (D) => P(D).kpis },
    { name: 'a milestone’s report', kind: 'pms.report', open: () => { go('Milestones'); const m = by(P(s.c.D).milestones, 'MS-EL-01-01'); if (m.milestoneReport) m.milestoneReport.locked = false; s.c.bump(); s.render(); s.click('~Open report', { within: 'MS-EL-01-01' }); }, rec: (D) => (by(P(D).milestones, 'MS-EL-01-01') || {}).milestoneReport,
      theirs: ['author', 'Theirs'], mine: ['Project', 'project', 'Mine', 'project'], clash: 'Theirs too', save: 'Save report', gone: 'This milestone no longer exists, so its report can’t be shown.', del: (D) => drop(P(D).milestones, 'MS-EL-01-01'), list: (D) => P(D).milestones }
  ],
  spec: [
    { name: 'the spec details', kind: 'shell.model', open: () => { s.click('Edit spec details'); }, rec: (D) => spec(D).modelSpec['MDL-EL-1-1'],
      theirs: ['maturity', 'Theirs'], mine: ['Target application', 'application', 'Mine', 'application'], clash: 'Theirs too', save: 'Save spec details' },
    { name: 'a specification', kind: 'sspec.spec', open: () => { s.click('Edit S1'); }, rec: (D) => by(spec(D).keyResults, 'KR-EL-1-1-1'),
      theirs: ['notes', 'Theirs'], mine: ['Specification', 'statement', 'Mine', 'statement'], clash: 'Theirs too', save: 'Update specification', del: (D) => drop(spec(D).keyResults, 'KR-EL-1-1-1'), list: (D) => spec(D).keyResults },
    { name: 'a component', kind: 'scomp.comp', open: () => { s.click('key:scomp.edit@SG-EL-1-1-1'); }, rec: (D) => by(spec(D).stageGates, 'SG-EL-1-1-1'),
      theirs: ['notes', 'Theirs'], mine: ['Name', 'name', 'Mine', 'name'], clash: 'Theirs too', save: '~Save', del: (D) => drop(spec(D).stageGates, 'SG-EL-1-1-1'), list: (D) => spec(D).stageGates }
  ],
  orders: [
    { name: 'an order', kind: 'ord.add', open: () => { rowMenu('PO-1043', 'Change order'); }, rec: (D) => ord(D, 1043),
      theirs: ['notes', 'Theirs'], mine: ['~Customer’s PO number', 'customerPo', 'Mine', 'customerPo'], clash: 'Theirs too', save: 'Save changes' }
  ],
  mine: []
};
const go = (v) => s.click(v, { within: 'Views' });
const menu = (name, item) => { s.click('More actions for ' + name); s.click(item); };
const ord = (D, no) => Object.values(D.orders.orders).find((o) => o.no === no);
const rowMenu = (ref, item) => { s.click('Ordered and shipped', { within: 'oa-pages' }); s.click('Actions for ' + ref); s.click(item, { within: 'oa-menu' }); };

(EDITORS[APP] || []).forEach((e) => {
  const IN = e.in || ED, k = e.mine[1], f = e.mine[3];
  const start = () => { fresh(); if (e.obj) pick(e.obj); e.open(); s.eq(e.name + ': the editor', sheet() && sheet().kind, e.kind); };
  const save = () => { s.click(e.save, IN); if (e.then && sheet()) s.click(e.then, ED); };
  if (e.theirs) s.step(e.name + ': what someone else changed is taken in, said, and kept', () => {
    start();
    s.eq('nothing said at first', marks().length, 0);
    s.type(e.mine[0], e.mine[2], IN);
    land((D) => { e.rec(D)[e.theirs[0]] = e.theirs[1]; });
    s.eq('yours still there', String(sheet().d[k]), e.mine[2]);
    s.ok(marks().some((m) => !m.mine && TAKEN.test(m.text)), 'said: ' + JSON.stringify(marks().map((m) => [m.label, m.text])));
    save();
    const r = e.rec(s.c.D);
    s.eq('both saved', [r[f], r[e.theirs[0]]], [e.mine[2], e.theirs[1]]);
    s.clean(e.name + ', taken in');
  });
  s.step(e.name + ': the same field changed by both: yours stays, theirs one press away', () => {
    start();
    s.type(e.mine[0], e.mine[2], IN);
    land((D) => { e.rec(D)[f] = e.clash; });
    const m = marks().find((x) => x.mine);
    s.ok(m && YOURS.test(m.text) && m.text.indexOf(e.clash) > 0, 'said, with their value: ' + JSON.stringify(marks().map((x) => [x.label, x.text])));
    s.eq('yours still there', String(sheet().d[k]), e.mine[2]);
    s.click('Use theirs', ED);
    s.eq('theirs, with nothing left to say', [String(sheet().d[k]), marks().length], [e.clash, 0]);
    s.type(e.mine[0], 'Typed on from theirs', IN);
    s.eq('taken, so typing on from it says nothing', marks().length, 0);
    s.type(e.mine[0], e.clash, IN);
    save();
    s.eq('saved as theirs', e.rec(s.c.D)[f], e.clash);
    start();
    s.type(e.mine[0], e.mine[2], IN);
    land((D) => { e.rec(D)[f] = e.clash; });
    save();
    s.eq('or saved over: yours', e.rec(s.c.D)[f], e.mine[2]);
    s.clean(e.name + ', clash');
  });
  if (e.del) s.step(e.name + ': deleted while it was open: it says so, and Save brings nothing back', () => {
    start();
    s.type(e.mine[0], e.mine[2], IN);
    land((D) => { e.del(D); });
    s.expect(e.gone || GONE);
    const n = e.list(s.c.D).length, before = JSON.stringify(e.list(s.c.D));
    if (s.all(e.save, IN).some((x) => x.on.onClick)) s.click(e.save, IN);   // some editors take their Save away with the record
    s.eq('nothing added, nothing changed', [e.list(s.c.D).length, JSON.stringify(e.list(s.c.D)) === before], [n, true]);
    s.ok(!!sheet(), 'the editor is still open, so nothing typed is lost');
    s.clean(e.name + ', deleted');
  });
});

/* the panels that are about more than one field, or about something done once */
if (APP === 'exec') {
  s.step('the experiment writer takes in what someone else wrote, key read by key read', () => {
    fresh(); tab('Experiments');
    const exps = () => { const b = doc(s.c.D).etbTrees[EL1]; return b.trees.find((t) => t.tid === 't_xover').experiments; };
    s.ns.ETB.open(s.c, s.c.ctx, 't_xover', 'exp_003', { edit: true }); s.render();
    s.click('key:etb.guide');
    s.eq('the writer', sheet().kind, 'etb.write');
    s.type('Hypothesis', 'Mine', ED);
    land(() => { exps().exp_003.test = 'Theirs'; exps().exp_003.name = 'Renamed by someone else'; });
    s.ok(marks().some((m) => PART.test(m.text)), 'said: ' + JSON.stringify(marks().map((m) => m.text)));
    s.eq('both in the draft', [sheet().d.w.hypothesis, sheet().d.w.test, sheet().d.w.name], ['Mine', 'Theirs', 'Renamed by someone else']);
    s.clean('writer');
  });
  s.step('recording an outcome someone else had just recorded: it says so before it replaces it', () => {
    fresh(); tab('Experiments');
    const exp = () => doc(s.c.D).etbTrees[EL1].trees.find((t) => t.tid === 't_xover').experiments.exp_002;
    s.click('Conclude…', { within: 'card-t_xover-exp_002' });
    s.eq('the recorder', [sheet().kind, marks().length], ['step.rec', 0]);
    land(() => { exp().actual_outcome = { result_id: 'res_002b', recorded_date: '2026-10-13', recorded_by: 'Toru Hayashi', key_read_values: {} }; exp().status = 'complete'; });
    s.eq('said', marks().map((m) => [m.label, m.text]), [['Outcome', 'Recorded as “Margin erodes over the hold” by Toru Hayashi, while this was open. Saving replaces it.']]);
    s.clean('recorder');
  });
  s.step('what an objective takes from the portal: the same, for that objective alone', () => {
    const CELLS = require('./portal_cells'), FC = CELLS.FC, OBJ = CELLS.OBJ, rule = () => s.c.D.docs[FC].portal[OBJ];
    const start = () => { fresh(); CELLS.carry(s.c.D); s.c.D.version++; s.c.setState({ divId: 'DIV-FC', objId: OBJ, tab: 'samples', fQuarter: '', fProduct: '', fOwner: '' }); s.render(); s.click('Change what counts'); };
    const theirs = (fn) => land((D) => { D.docs[FC] = JSON.parse(JSON.stringify(D.docs[FC])); fn(D, D.docs[FC].portal[OBJ]); });
    start(); s.eq('its sheet', [sheet().kind, marks().length], ['port.rule', 0]);
    s.type('Cathode loading, at most', '0.3', ED);
    theirs((D, r) => { r.mode = 'one'; r.people.push(CELLS.P); });
    s.eq('taken in, and said', [sheet().d.mode, sheet().d.people.length, marks().map((m) => [m.label, m.text])], ['one', 3, [['Whose samples count', 'Changed by someone else while this was open. It was Maya and Erin.'], ['How KPIs get their values', 'Changed by someone else while this was open. It was Best of each.']]]);
    s.click('key:port.save'); s.eq('both saved', [rule().mode, rule().people.length, rule().build[1]], ['one', 3, { f: 'loading', lo: 0.15, hi: 0.3 }]);
    start(); s.type('Cathode loading, at most', '0.3', ED);
    theirs((D, r) => { r.build[1].hi = 0.35; });
    s.eq('the same condition changed by both: yours stays, with theirs beside it', [sheet().d.build[1].hi, marks().map((m) => [m.label, m.text])], ['0.3', [['Cell build', 'Someone else changed this while you were editing: base membrane HP6-12 and cathode loading 0.15 to 0.35 mg Pt/cm². Saving replaces it.']]]);
    s.click('Use theirs', ED); s.eq('or theirs', [sheet().d.build[1].hi, marks().length], [0.35, 0]);
    start(); theirs((D, r) => { const d = D.docs[FC]; s.ns.RD.portal.stop(d, d.kpis.filter((k) => k.follow).map((k) => k.id), s.c.now()); r.on = false; });
    s.ok(s.see('Someone stopped it while this was open. Saving starts it again.'), 'stopped meanwhile: it says so'); s.clean('stopped');
    start(); s.type('Cathode loading, at most', '0.3', ED); const kept = JSON.stringify(s.c.D.docs[FC].portal);
    theirs((D) => { drop(P(D).objectives, OBJ); });
    s.expect(GONE); s.ok(s.all('key:port.save')[0].attrs.disabled, 'an objective deleted meanwhile: nothing to save'); s.eq('and no other objective’s rule in its place', [JSON.stringify(s.c.D.docs[FC].portal) === kept, marks().length], [true, 0]); s.clean('deleted');
    start(); theirs((D) => { D.docs[FC].objectiveState = (D.docs[FC].objectiveState || []).concat([{ objectiveId: OBJ, status: 'achieved', endedDay: s.c.D.today }]); });
    s.click('key:port.save'); s.ok(/^This objective ended on /.test(sheet().err), 'ended meanwhile: ' + sheet().err);
  });
  s.step('a passed gate’s record, a pulled KPI: the same', () => {
    fresh(); tab('Stage-gates');
    s.click('Passed Sep 30', { within: 'gate-SG-EL-2026Q4-01-1' });
    s.eq('its record', sheet().kind, 'gates.comp');
    land((D) => { by(doc(D).stageGates, 'SG-EL-2026Q4-01-1').overrideJustification = 'Theirs'; });
    s.eq('taken in', [sheet().d.just, marks().map((m) => m.label)], ['Theirs', ['Reason it was passed']]);
    fresh();
    doc(s.c.D).kpis.push({ id: 'KPI-PULLED', objectiveId: EL1, hostType: 'keyResult', hostId: 'KR-EL-2026Q4-01-1', name: 'Pulled', statistic: 'average', direction: 'up', target: 50, unit: '%', pull: { each: 'objective', measure: 'score', scope: { div: 'all' }, follow: true, window: 'd30', states: [] } });
    s.c.bump(); s.render(); tab('Key results'); s.click('~Demonstrate cell-to-cell'); s.click('Actions for Pulled'); s.click('Edit KPI');
    s.eq('the pulled KPI’s sheet', sheet().kind, 'pull.build');
    land((D) => { by(doc(D).kpis, 'KPI-PULLED').target = 70; });
    s.eq('its target taken in', [sheet().d.tg.average.target, marks().length], ['70', 1]);
    land((D) => { drop(doc(D).kpis, 'KPI-PULLED'); });
    s.expect(GONE);
    s.clean('records');
  });
}
if (SALES) s.step('Build revised plan: a gate someone else re-dated keeps their date', () => {
  fresh(); pick(BD1);
  s.click('Build revised plan', { within: 'plan-active' });
  s.eq('the dates', sheet().kind, 'gates.recommit');
  const id = 'SG-BD-2026Q4-01-2';
  land((D) => { by(doc(D).stageGates, id).plannedDate = 2520; });
  s.eq('theirs in it', [sheet().d.dates[id], marks().map((m) => m.label)], [s.ns.F.iso(2520), ['Dates']]);
  s.clean('re-date');
});
if (APP === 'plan') s.step('putting an objective under another as someone else does: it says where they put it', () => {
  fresh(); go('Structure'); menu('Lock Tera 25-30-R5 components', 'Put it under another objective…');
  s.eq('the link sheet', sheet().kind, 'okrl.link');
  land((D) => { by(P(D).objectives, EL2).parent = { objectiveId: EL1 }; });
  s.eq('taken in', [sheet().d.parent, marks().some((m) => TAKEN.test(m.text))], [EL1, true]);
  s.clean('link');
});
if (APP === 'spec') s.step('Read from objective KPIs: what someone else ticked is in it', () => {
  fresh();
  const k = P(s.c.D).kpis.find((x) => x.hostType === 'product' && x.name === 'Rated stack power');
  { const b = s.all((el) => el.tag === 'button' && el.attrs['aria-label'] === 'More actions for Rated stack power' && !!el.on.onClick); s.fire(b[b.length - 1], 'onClick'); }
  s.click('Read from objective KPIs…');
  s.eq('the sheet', sheet().kind, 'ssrc.pick');
  land((D) => { by(P(D).kpis, k.id).sources = ['KPI-EL-2026Q4-01-5-1']; });
  s.eq('ticked', [sheet().d.sources, marks().map((m) => m.label)], [['KPI-EL-2026Q4-01-5-1'], ['What it reads']]);
  /* what the person filtered or folded in a panel is kept with it, and stays */
  s.c.setSheetData({ kf: 'keyResult', open: { a: true } });
  land((D) => { by(P(D).kpis, k.id).sources = []; });
  s.eq('and what was filtered in it stays', [sheet().d.sources, sheet().data.kf, sheet().data.open], [[], 'keyResult', { a: true }]);
  s.clean('sources');
});
if (APP === 'orders') {
  s.step('the technical update: a count someone else recorded is kept with the notes typed here', () => {
    fresh(); rowMenu('PO-1043', 'Technical update');
    s.eq('the update', sheet().kind, 'ord.update');
    const l = ord(s.c.D, 1043).lines[0].id;
    s.type('~Notes', 'Mine', ED);
    land((D) => { const x = ord(D, 1043).lines[0]; x.made = Object.assign({}, x.made, { count: 1, at: 5, by: 'toru@celadyne.com' }); });
    s.eq('their count is in it, with these notes', [sheet().d.lines[l].count, sheet().d.lines[l].notes], ['1', 'Mine']);
    s.eq('said', marks().map((m) => [m.label, PART.test(m.text)]), [['What was made', true]]);
    s.click('Save update', ED);
    s.eq('both saved', [ord(s.c.D, 1043).lines[0].made.count, ord(s.c.D, 1043).lines[0].made.notes], [1, 'Mine']);
    s.clean('update');
  });
  s.step('answering what someone else has just answered: it says so before it replaces it', () => {
    fresh(); rowMenu('PO-1043', '~Answer the agreement');
    s.eq('the answer', [sheet().kind, marks().length], ['ord.answer', 0]);
    land((D) => { ord(D, 1043).agreement = { answer: 'agree', deviations: '', reasons: '', shipOn: 2510, note: '', on: 2477, at: 5, by: 'toru@celadyne.com', customer: null, approval: null, targets: null }; });
    s.eq('said', marks().map((m) => [m.label, m.text]), [['Answer', 'Agreed by Toru Hayashi, shipping Nov 15, while this was open. Saving replaces it.']]);
    land((D) => { ord(D, 1043).agreement = null; });
    s.eq('taken back: nothing to say', marks().length, 0);
    s.clean('answer');
  });
  s.step('PO numbers: a customer added meanwhile is in the list, and the codes typed here stay', () => {
    fresh(); s.click('Settings', { within: 'oa-pages' }); s.click('Edit PO numbers');
    s.eq('the panel', sheet().kind, 'ord.po');
    const k = Object.keys(sheet().d.cust)[0];
    s.c.setDraft({ cust: Object.assign({}, sheet().d.cust, { [k]: 'QQ1' }) }); s.render();
    land((D) => { const o = J(ord(D, 1043)); Object.assign(o, { id: 'ord-new', no: 1099, customer: 'Brand New Co', history: [] }); D.orders.orders['ord-new'] = o; });
    s.eq('both', [sheet().d.cust[k], Object.keys(sheet().d.cust).some((x) => /brand new/i.test(x))], ['QQ1', true]);
    s.clean('po');
  });
}

/* what someone else did while a panel about doing it was open */
if (APP === 'exec') {
  s.step('how an objective’s orders are tracked, one order’s own tracking: two people on one rule', () => {
    const RULE = (o) => Object.assign({ start: 'agree', layout: 'own', changedAt: 5, changedBy: 'toru@celadyne.com' }, o), T = (D) => D.orders.tracking = D.orders.tracking || {};
    fresh(); s.click('Orders', { within: 'Objective sections' }); s.click('Set a rule');
    s.eq('the panel', [sheet().kind, sheet().d.procId], ['ord.rule', 'built-to-order']);
    s.click('A workstream per step', ED);
    land((D) => { T(D)[EL1] = { 'built-to-order': RULE({ start: 'arrive' }) }; });
    s.eq('their start and this layout, both in it', [sheet().d.r['built-to-order'].start, sheet().d.r['built-to-order'].layout, marks().some((m) => PART.test(m.text))], ['arrive', 'step', true]);
    /* another process, read once it is picked */
    s.click('~From stock', ED);
    land((D) => { T(D)[EL1]['from-stock'] = RULE({ layout: 'step' }); });
    const pid = sheet().d.procId;
    s.ok(pid !== 'built-to-order', 'the other process: ' + pid);
    land((D) => { T(D)[EL1][pid] = RULE({ layout: 'step' }); });
    s.eq('theirs for it too, with nothing changed here', sheet().d.r[pid].layout, 'step');
    s.click('Save rule');
    s.eq('both saved', [T(s.c.D)[EL1]['built-to-order'].layout, T(s.c.D)[EL1]['built-to-order'].start, T(s.c.D)[EL1][pid].changedBy], ['step', 'arrive', 'toru@celadyne.com']);
    fresh(); s.click('Orders', { within: 'Objective sections' }); s.click('Open PO-1043, Ridgeline Power'); s.check('Custom tracking for this order', true);
    s.eq('the panel', sheet().kind, 'ord.custom');
    s.click('A workstream per step', ED);
    land((D) => { ord(D, 1043).tracking = { custom: true, rule: RULE({ start: 'arrive', layout: 'own' }) }; });
    s.eq('their start (as soon as it arrives, so now), this layout', [sheet().d.start, sheet().d.layout], ['now', 'step']);
    s.clean('tracking');
  });
  s.step('Mark complete, proved wrong: someone else had just done it, and it says so', () => {
    fresh(); tab('Stage-gates');
    s.click('Mark complete', { within: 'gate-SG-EL-2026Q4-01-5' });
    s.eq('the panel', [sheet().kind, marks().length], ['gates.done', 0]);
    land((D) => { const g = by(doc(D).stageGates, 'SG-EL-2026Q4-01-5'); g.actualDate = 2476; g.completionMethod = 'auto'; });
    s.eq('said', marks().map((m) => [m.label, m.text]), [['Already complete', 'Completed Oct 12 by its KPIs, while this was open. Saving replaces it.']]);
    fresh(); tab('RAID log');
    s.click('More actions for A1'); s.click('Proved wrong…');
    s.eq('the panel', [sheet().kind, marks().length], ['raid.wrong', 0]);
    s.type('What we found', 'Mine', ED);
    land((D) => { Object.assign(doc(D).assumptions.find((x) => x.objectiveId === EL1 && x.no === 1), { status: 'holds', decided: 2476, decidedBy: 'toru@celadyne.com', outcome: 'The 500 h screen passed' }); });
    s.eq('said, with what they found, and this one’s words kept', [marks().map((m) => m.text), sheet().d.learned], [['Marked as holding by Toru Hayashi (“The 500 h screen passed”), while this was open. Saving replaces it.'], 'Mine']);
    s.clean('acts');
  });
  s.step('an experiment open over its problem follows it when someone else’s save moves it, and says when it went', () => {
    const ex = () => s.vals.fmea.ex, at = (D) => by(doc(D).risks, 'r_el_seal', 'rid');
    const inDraft = (id) => { const out = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.xid === id) out.push(o); Object.keys(o).forEach((k) => walk(o[k])); }; walk(s.c.state.sheets[0].d); return out[0]; };
    [['fx_seal02', { mi: 0, xi: 0 }], ['fx_seal03', { mi: 0, ei: 0, xi: 0 }], ['fx_seal01', { mi: 0, ei: 0, ci: 0, xi: 0 }]].forEach((c) => {
      fresh(); tab('RAID log');
      s.ns.FMEA.open(s.c, s.c.ctx, 'r_el_seal', c[1]); s.render();
      const title = ex().title;
      /* a failure mode, an effect, a cause and an experiment, each before this one */
      land((D) => {
        const p = at(D), copy = (o) => JSON.parse(JSON.stringify(o).replace(/"(mid|eid|cid|xid)":"/g, '"$1":"z_'));
        const m = p.modes[0];
        m.effects[0].causes[0].experiments.unshift(copy(m.effects[0].causes[0].experiments[0]));
        m.effects[0].causes.unshift(copy(m.effects[0].causes[0]));
        m.effects[0].experiments.unshift(copy(m.effects[0].experiments[0]));
        m.effects.unshift(copy(m.effects[0]));
        m.experiments.unshift(copy(m.experiments[0]));
        p.modes.unshift(copy(m));
      });
      s.eq(c[0] + ': still the same one', [ex().ok, ex().title], [true, title]);
      s.type('Hypothesis', 'Mine', ED);
      s.eq('typed into it, not into what took its place', [inDraft(c[0]).hypothesis, JSON.stringify(s.c.state.sheets[0].d).split('"Mine"').length], ['Mine', 2]);
      land((D) => { at(D).modes.splice(1, 1); });
      s.eq('gone with its failure mode, unless this person’s change keeps it', ex().ok, !!inDraft(c[0]));
    });
    fresh(); tab('RAID log');
    s.ns.FMEA.open(s.c, s.c.ctx, 'r_el_seal', { mi: 0, xi: 0 }); s.render();
    land((D) => { at(D).modes[0].experiments.shift(); });
    s.eq('deleted: it says so, and nothing is typed anywhere', [ex().ok, ex().missing], [false, true]);
    s.clean('experiment');
  });
  s.step('a sub-key result open over its key result: the one it was, wherever it is now', () => {
    const FC = 'EXEC-DIV-FC', K = 'KR-FC-2026Q4-03-1', kr = (D) => by(D.docs[FC].keyResults, K);
    const open = () => { fresh(); s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-03' }); s.render(); tab('Key results'); s.ns.KR.openEditor(s.c, s.c.ctx, K); s.render(); s.vals.kr.sheet.subs[1].edit(); s.render(); s.eq('the sub-key result', [sheet().kind, sheet().d.name], ['kr.sub', 'Current density at 0.6 V, 20% RH']); };
    const save = () => s.click('Save sub-key result');
    const names = () => s.c.state.sheets[0].d.subKrs.map((x) => x.name);
    open(); s.type('Name', 'Mine', { within: 'kr-sub' });
    land((D) => { kr(D).subKrs.shift(); }); save();
    s.eq('the first one deleted by someone else: this one still changed, and not added again', names(), ['Mine']);
    open(); s.type('Name', 'Mine', { within: 'kr-sub' });
    land((D) => { kr(D).subKrs[1].weight = 3; }); save();
    s.eq('this one changed by someone else: still this one', names(), ['Swap to the short-side-chain ionomer', 'Mine']);
    open(); s.type('Name', 'Mine', { within: 'kr-sub' });
    land((D) => { kr(D).subKrs.pop(); }); save();
    s.eq('deleted: it can’t be saved', [s.vals.ui.sheetErr, names()], [GONE, ['Swap to the short-side-chain ionomer']]);
    s.clean('sub-key result');
  });
}
if (APP === 'plan') s.step('tentative goals: someone else committed, dropped or made it tentative first', () => {
  const N = 'Stack cost-down', ID = 'INIT-EL-02', add = (st) => (D) => { P(D).commitState = (P(D).commitState || []).concat([{ id: 'CMT-' + ID + '-' + (P(D).commitState || []).filter((r) => r.itemId === ID).length + 1, kind: 'initiative', itemId: ID, status: st, act: st, day: 2477, by: 'dana@celadyne.com', basis: 'grant', decideBy: 2540, decides: 'The award', note: '' }]); };
  const err = () => [sheet().gone, sheet().err];
  fresh(); go('Structure'); menu(N, 'Make tentative…');
  s.eq('make tentative', sheet().kind, 'ptg.mark');
  land(add('tentative'));
  s.eq('it is already', err(), ['Someone else made this tentative while it was open.', 'Someone else made this tentative while it was open.']);
  const start = () => { fresh(); add('tentative')(s.c.D); s.c.D.version++; s.c.bump(); s.render(); go('Structure'); };
  start(); menu(N, 'Commit as a real goal…');
  land((D) => { by(P(D).initiatives, ID).plannedStart += 7; });
  s.eq('commit: the start someone else moved is the one it offers', [sheet().kind, sheet().d.start, !!sheet().gone], ['ptg.commit', s.ns.F.iso(by(P(s.c.D).initiatives, ID).plannedStart), false]);
  land(add('committed'));
  s.eq('committed by someone else', err()[1], 'Someone else committed this as a real goal while it was open.');
  const n = P(s.c.D).commitState.length;
  s.click('key:ptg.commitOk', ED);
  s.eq('and not twice', P(s.c.D).commitState.length, n);
  start(); menu(N, 'Commit as a real goal…'); land(add('dropped'));
  s.eq('dropped by someone else', err()[1], 'Someone else dropped this while it was open.');
  start(); menu(N, 'Drop…'); land(add('committed'));
  s.eq('drop: committed by someone else', [sheet().kind, err()[1]], ['ptg.drop', 'Someone else committed this as a real goal while it was open.']);
  land((D) => { drop(P(D).initiatives, ID); });
  s.eq('deleted', err()[1], GONE);
  s.clean('tentative');
});
if (APP === 'orders') s.step('marking a step: the step it was about, wherever it is now', () => {
  const O = () => ord(s.c.D, 1043);
  const open = () => { fresh(); O().agreement = { answer: 'agree', deviations: '', reasons: '', shipOn: 2510, note: '', on: 2470, at: 5, by: 'toru@celadyne.com', customer: null, approval: { state: 'approved', on: 2470, at: 6, by: 'corey@celadyne.com', note: '' }, targets: {} }; s.c.D.version++; s.c.bump(); s.render(); rowMenu('PO-1043', '~Mark Built and tested done'); s.eq('the panel', [sheet().kind, O().steps[sheet().data.idx].id], ['ord.mark', 'build']); };
  open(); land(() => { O().steps.splice(1, 0, { id: 'extra', name: 'Extra check', done: 'manual' }); });
  s.eq('a step added before it', [O().steps[sheet().data.idx].id, !!sheet().gone], ['build', false]);
  s.c.setState({ toasts: [] }); s.click('~Mark', { within: 'Editor', nth: 0 });
  s.eq('the right one marked', O().steps.filter((x) => x.doneOn != null).map((x) => x.id), ['build']);
  open(); land(() => { O().steps[2].doneOn = 2477; O().steps[2].doneBy = 'toru@celadyne.com'; O().steps[2].doneAt = 5; });
  s.eq('marked by someone else', marks().map((m) => m.text), ['Marked done on Oct 13 by Toru Hayashi, while this was open. Saving replaces it.']);
  open(); land(() => { O().steps.splice(2, 1); });
  s.eq('taken out of the order', sheet().gone, 'Someone else took this step out of the order while it was open.');
  s.clean('mark');
});
if (APP === 'orders') s.step('Record shipment: what is left follows a shipment someone else records', () => {
  const O = () => ord(s.c.D, 1041);
  fresh(); const was = O().shipments.map((x) => x.lines[0].qty);
  rowMenu('PO-1041', '~Record shipment');
  s.eq('what is left of the 40', [sheet().kind, s.vals.ord.ship.rows[0].v], ['ord.ship', '20']);
  land(() => { O().shipments.push({ id: 'sh-t', on: 2477, at: 5, by: 'erin@celadyne.com', lines: [{ lineId: 'l1', qty: 4 }] }); });
  s.eq('sixteen left, and it says so', [s.vals.ord.ship.rows[0].v, marks().map((m) => m.label)], ['16', ['What is left to ship']]);
  s.type('Carrier', 'UPS', ED); s.click('Record shipment', { within: 'Editor', nth: 0 });
  s.eq('both shipments', O().shipments.map((x) => x.lines[0].qty), was.concat([4, 16]));
  s.clean('ship');
});
if (APP === 'orders') s.step('the order processes: a step someone else renamed, and one typed here', () => {
  fresh(); s.click('Settings', { within: 'oa-pages' }); s.click('Edit order processes');
  s.eq('the panel', sheet().kind, 'ord.procs');
  const pid = sheet().d.pid;
  s.type((el) => (el.on.onChange || el.on.onInput) && el.attrs.value === sheet().d.name, 'Mine', ED);
  land((D) => { D.orders.processes[pid].steps[2].name = 'Theirs'; });
  s.eq('both', [sheet().d.name, sheet().d.steps[2].name, marks().map((m) => m.label)], ['Mine', 'Theirs', ['Steps']]);
  s.clean('processes');
});
if (APP === 'spec') s.step('a sub-specification open over its specification: the one it was, wherever it is now', () => {
  const D2 = 'SPEC-DIV-FC', K = 'KR-FC-1-1-3', kr = (D) => by(D.spec[D2].keyResults, K), NAME = 'High-frequency resistance at 20% RH';
  const open = () => { fresh(); s.click('~HP6-12'); s.click('~Edit sub-spec “' + NAME + '”'); s.eq('the sub-specification', [sheet().kind, sheet().d.name], ['sspec.sub', NAME]); };
  const names = () => s.c.state.sheets[0].d.subKrs.map((x) => x.name), all = kr(s.c.D).subKrs.map((x) => x.name), i = all.indexOf(NAME);
  open(); s.type('Sub-spec name', 'Mine'); land((D) => { kr(D).subKrs.shift(); }); s.click('Save sub-spec');
  s.eq('one before it deleted by someone else', names(), all.map((x, j) => (j === i ? 'Mine' : x)).slice(1));
  open(); s.type('Sub-spec name', 'Mine'); land((D) => { kr(D).subKrs.splice(i, 1); }); s.click('Save sub-spec');
  s.eq('deleted: it can’t be saved', [s.vals.ui.sheetErr, names()], [GONE, all.filter((x, j) => j !== i)]);
  s.clean('sub-specification');
});

/* ============================================================ 2. an objective that has ended */
const OF = SALES ? BD1 : EL1, DAY = s.c.D.today;
const dataOf = (id) => { const o = by(P(s.c.D).objectives, id), k = Object.keys(s.c.D.docs).find((x) => x.slice(-o.divisionId.length) === o.divisionId); const x = J(s.ns.RD.objectiveData(s.c.D.docs[k], id)); return JSON.stringify([x, o]).replace(/"activeTid":"[^"]*"/g, '"activeTid":""'); };   // which logic tree is open is a view, not a record
const end = (id, extra) => { const o = by(P(s.c.D).objectives, id), k = Object.keys(s.c.D.docs).find((x) => x.slice(-o.divisionId.length) === o.divisionId), d = s.c.D.docs[k]; d.objectiveState = (d.objectiveState || []).filter((x) => x.objectiveId !== id).concat([Object.assign({ objectiveId: id, status: 'achieved', endedDay: DAY - 3, note: '' }, extra)]); s.c.D.version++; s.c.bump(); s.render(); return d; };
const who = (email) => { s.c.setViewer(email); s.c.setState({ toasts: [] }); return s.render(); };
if (APP === 'exec' || SALES) {
  s.step('End objective records its final score, and the page is read-only from then on (D-3, D-9, D-10)', () => {
    fresh(); if (SALES) pick(BD1);
    const big = s.vals.sh.head.score.big;
    s.click('End objective', { within: 'objective-head' });
    s.expect('Final score');
    s.click('~Achieved', { within: 'Outcome' });
    s.click('End objective', ED);
    const r = doc(s.c.D).objectiveState.find((x) => x.objectiveId === OF);
    s.eq('the record', [r.status, r.scoredDay, s.ns.F.score(r.score)], ['achieved', DAY, big]);
    s.eq('the head', [s.vals.sh.head.score.word, s.vals.sh.head.score.big, s.c.ctx.ro], ['Final score', big, true]);
    s.clean('ended');
  });
  /* whatever is pressed, typed or dragged on it, on every tab: its records and its plan stay as they were */
  s.step('nothing on it changes, whatever is pressed on any tab', () => {
    fresh(); if (SALES) pick(BD1);
    end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY });
    const was = dataOf(OF), log = [];
    let n = 0;
    ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'Experiments', 'RAID log'].forEach((t) => {
      if (!s.has(t, { within: 'Objective sections' })) return;
      const goT = () => { s.c.setState({ sheets: [], dlg: null, menu: '', kpi_ed: null, objId: OF }); s.render(); tab(t); };
      goT();
      const main = () => s.els.filter((el) => (el.on.onClick || el.on.onChange || el.on.onInput || el.on.onBlur || el.on.onDrop) && !/^(Settings|Reopen|End objective|Record|Help|What’s new|See what)/.test(textOf(el)) && !/shell\.|ui\.|help\./.test(el.attrs['data-help'] || ''));
      const total = main().length;
      for (let i = 0; i < total; i++) {
        goT();
        const el = main()[i];
        if (!el || el.tag === 'a') continue;
        const id = (textOf(el) || el.attrs['aria-label'] || el.tag).slice(0, 40);
        try {
          if (el.on.onClick) s.fire(el, 'onClick'); else if (el.on.onChange || el.on.onInput) s.fire(el, el.on.onChange ? 'onChange' : 'onInput', { target: { value: '1', checked: true, dataset: {} } }); else if (el.on.onDrop) s.fire(el, 'onDrop'); else s.fire(el, 'onBlur');
          /* what it opened: its first button that isn't a way out */
          if (sheet() && s.c.state.objId === OF) { const b = s.all((x) => x.tag === 'button' && x.on.onClick && /\bpri\b|dng/.test(x.attrs.class || ''), ED)[0]; if (b && !/^(End|Reopen|Record)/.test(textOf(b))) s.fire(b, 'onClick'); }
        } catch (e) { /* a control that needs more than a press */ }
        n++;
        if (dataOf(OF) !== was) { log.push(t + ': ' + id); const d = by(P(s.c.D).objectives, OF); fresh(); if (SALES) pick(BD1); end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY }); }
      }
    });
    s.eq(n + ' controls tried; what changed it', log, []);
    s.ok(n > 60, 'enough of them: ' + n);
  });
  s.step('ended before final scores were kept: today’s score, said to be that, and Record makes it final (D-11)', () => {
    fresh(); if (SALES) pick(BD1);
    end(OF);
    const h = () => s.vals.sh.head;
    s.expect('No final score was recorded');
    s.eq('read-only all the same', [s.c.ctx.ro, s.has('End objective', { within: 'objective-head' }), s.has('Reopen', { within: 'objective-head' })], [true, false, true]);
    const big = h().score.big, again = h().record;
    s.click('Record ' + big + ' as final');
    if (s.c.state.dlg) s.click('~Record', { within: '~ecord' });
    const r = doc(s.c.D).objectiveState.find((x) => x.objectiveId === OF);
    s.eq('recorded', [r.scoredDay, s.ns.F.score(r.score), r.endedDay], [DAY, big, DAY - 3]);
    s.ok(!s.has('~No final score was recorded'), 'nothing more to record');
    s.c.D.today++; again(); s.c.D.today--; s.render();
    s.eq('recorded once: a second press changes nothing', doc(s.c.D).objectiveState.find((x) => x.objectiveId === OF).scoredDay, DAY);
    s.clean('recorded');
  });
  s.step('who may end it, reopen it and record its score: its owners, its division’s lead, the CTO, the CEO (D-12)', () => {
    const lead = SALES ? 'sam@celadyne.com' : 'toru@celadyne.com', other = SALES ? 'toru@celadyne.com' : 'erin@celadyne.com', ic = 'priya@celadyne.com';
    /* the button is there for those who may; one kept from an earlier view says who can, and opens nothing */
    const may = (email) => { fresh(); if (SALES) pick(BD1); who(email); const b = s.has('End objective', { within: 'objective-head' }); s.vals.sh.head.openEnd(); s.render(); return [b, !!sheet() && sheet().kind === 'shell.end', (s.c.state.toasts || []).map((t) => t.text)[0] || '']; };
    const NO = [false, false, 'An objective is ended and reopened by its owners, its division’s lead, the CTO or the CEO.'], YES = [true, true, ''];
    s.eq('CTO, CEO, its lead, another division’s lead, an IC', ['corey@celadyne.com', 'dana@celadyne.com', lead, other, ic].map(may), [YES, YES, YES, NO, NO]);
    fresh(); if (SALES) pick(BD1); by(P(s.c.D).objectives, OF).owner = [ic]; who(ic); s.click('End objective', { within: 'objective-head' });
    s.eq('an IC who owns it', !!sheet() && sheet().kind, 'shell.end');
    /* the sheet opened by someone who may, saved once they may not (the owner changed by someone else meanwhile) */
    by(P(s.c.D).objectives, OF).owner = []; s.c.bump(); s.render(); s.click('End objective', ED);
    s.eq('refused at the last press too', [sheet() && sheet().err, doc(s.c.D).objectiveState.some((x) => x.objectiveId === OF)], [NO[2], false]);
    fresh(); if (SALES) pick(BD1); end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY }); who(ic);
    s.eq('an IC can’t reopen it, and reads who can', [s.has('Reopen', { within: 'objective-head' }), s.has('~Its owners, its division’s lead, the CTO or the CEO can reopen it.')], [false, true]);
    who(lead); s.click('Reopen', { within: 'objective-head' });
    s.expect('Reopen this objective?');
    s.click('Reopen', { within: 'Reopen this objective?' });
    s.ok(!doc(s.c.D).objectiveState.some((x) => x.objectiveId === OF), 'its lead reopened it, asked first');
    s.clean('who may');
  });
  s.step('ended by someone else while one of its editors is open: it says so, and saves again once it’s reopened', () => {
    const G = SALES ? 'SG-BD-2026Q4-01-2' : 'SG-EL-2026Q4-01-3', NM = SALES ? 'Interconnection study scoped' : '1,000 h endurance hold', ENDED = 'This objective ended on Oct 10. Reopen it to change it.';
    fresh(); if (SALES) pick(BD1); tab('Stage-gates'); s.click(NM, { within: '~ws-' }); s.type('Name', 'Mine', ED);
    const was = dataOf(OF);
    land((D) => { doc(D).objectiveState = (doc(D).objectiveState || []).concat([{ objectiveId: OF, status: 'achieved', endedDay: DAY - 3, note: '', score: 73, raw: 90, krs: {}, scoredDay: DAY }]); });
    s.eq('said, in the editor', [sheet().kind, sheet().err], ['gates.edit', ENDED]);
    land((D) => { by(doc(D).stageGates, G).intention = 'Theirs'; });
    s.eq('and nothing offered to choose, since it can’t be saved', marks().length, 0);
    land((D) => { by(doc(D).stageGates, G).intention = J(by(JSON.parse(was)[0].stageGates, G)).intention; });
    s.eq('what was typed stays', sheet().d.name, 'Mine');
    if (s.all('Save gate', ED).some((x) => x.on.onClick)) s.click('Save gate', ED);
    s.eq('nothing saved', by(doc(s.c.D).stageGates, G).name, NM);
    land((D) => { doc(D).objectiveState = doc(D).objectiveState.filter((x) => x.objectiveId !== OF); });
    s.eq('reopened by them: it can be saved', [sheet().err, dataOf(OF) === was], ['', true]);
    s.click('Save gate', ED);
    s.eq('saved', [by(doc(s.c.D).stageGates, G).name, sheet()], ['Mine', null]);
    /* the End objective panel itself */
    fresh(); if (SALES) pick(BD1); s.click('End objective', { within: 'objective-head' });
    land((D) => { doc(D).objectiveState = (doc(D).objectiveState || []).concat([{ objectiveId: OF, status: 'achieved', endedDay: DAY - 3, note: 'Theirs', score: 73, raw: 90, krs: {}, scoredDay: DAY }]); });
    s.eq('End objective too', [sheet().kind, sheet().err], ['shell.end', ENDED]);
    s.click('End objective', ED);
    s.eq('their record stands', doc(s.c.D).objectiveState.filter((x) => x.objectiveId === OF).map((x) => x.note), ['Theirs']);
    s.clean('ended meanwhile');
  });
  s.step('orders, auto-pass and links leave an ended objective as it was', () => {
    fresh(); if (SALES) pick(BD1);
    end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY });
    const was = dataOf(OF), D = s.c.D;
    /* a reading that would pass a gate, already there; the pass the page makes on load */
    const g = doc(D).stageGates.find((x) => x.objectiveId === OF && x.actualDate == null), k = doc(D).kpis.find((x) => x.hostId === g.id && x.target != null && typeof x.target !== 'object');
    const w = J(doc(D));
    if (k) w.kpiUpdates.push({ id: 'UPD-Z', kpiId: k.id, value: k.direction === 'down' ? 0 : 1e6, timestamp: Date.now() });
    const map = { [by(P(D).objectives, OF).divisionId]: w };
    s.ns.REPAIR.autoPass(w, P(D), map, D.spec, DAY);
    s.eq('not passed by its readings', w.stageGates.find((x) => x.id === g.id).actualDate, null);
    s.eq('its records as they were', dataOf(OF), was);
    s.clean('left alone');
  });
  /* ========================================================== 3. still open from an earlier quarter */
  s.step('January: last quarter’s open objectives come first, under their quarter, until each is ended or moved (D-4)', () => {
    /* as the live page opens in January: today's quarter, picked by the page and not by a person (shellAutoQuarter) */
    fresh(); s.c.D.today = 2570; s.c.setState({ fQuarter: '2027Q1', sh_qAuto: true, objId: '' }); s.c.bump(); s.render();   // Jan 14, 2027
    const heads = () => s.vals.sh.objGroups.map((g) => g.label);
    s.ok(heads().some((l) => /^Still open from Q4 2026/.test(l)), 'the group: ' + JSON.stringify(heads()));
    s.eq('first', heads().findIndex((l) => /^Still open/.test(l)), 0);
    const ids = () => [].concat(...s.vals.sh.objGroups.filter((g) => /^Still open/.test(g.label)).map((g) => g.objs.map((x) => x.id)));
    s.ok(ids().indexOf(OF) >= 0, 'with it in it: ' + ids().join(', '));
    const open = by(P(s.c.D).objectives, s.c.ctx.objId);
    s.eq('the page opens on this quarter’s own', open && open.quarter, '2027Q1');
    end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY });
    s.ok(ids().indexOf(OF) < 0, 'ended: no longer in it');
    s.type('Quarter', '2026Q4');
    s.ok(!heads().some((l) => /^Still open/.test(l)), 'a quarter picked: no such group');
    s.type('Quarter', '');
    s.ok(!heads().some((l) => /^Still open/.test(l)), 'nor with every quarter shown');
    s.clean('still open');
  });
}
if (APP === 'plan') s.step('Planning: an ended objective can’t be edited or deleted, nor its initiative deleted with it (the Gantt’s drag: sc_gantt.js, sc_plan_live.js)', () => {
  fresh(); end(EL1, { score: 73, raw: 90, krs: {}, scoredDay: DAY });
  const was = JSON.stringify(by(P(s.c.D).objectives, EL1)), st = by(P(s.c.D).objectives, EL1).statement, said = () => (s.c.state.toasts || []).map((t) => t.text).slice(-1)[0] || '';
  go('Structure'); menu(st, 'Edit');
  s.eq('no editor; it says why', [sheet() == null, said()], [true, 'This objective ended on Oct 10. Reopen it in Execution to change it.']);
  menu(st, 'Delete'); if (sheet()) s.click(s.vals.ped.del.allLabel || '~Delete', ED);
  s.ok(!!by(P(s.c.D).objectives, EL1), 'not deleted');
  s.c.closeAllSheets(); s.render();
  menu('Tera component lock', 'Delete'); s.click(s.vals.ped.del.allLabel);
  s.ok(!!by(P(s.c.D).objectives, EL1) && !!by(P(s.c.D).initiatives, 'INIT-EL-01'), 'nor with its initiative');
  s.ok(/has ended, so it can’t be deleted with this initiative\. Reopen it first, or delete the initiative only, which keeps it\.$/.test(sheet().err), sheet().err);
  s.eq('as it was', JSON.stringify(by(P(s.c.D).objectives, EL1)), was);
  s.clean('planning');
});
if (APP === 'mine') s.step('My Projects: an ended objective’s rows are values only; the others still take readings', () => {
  fresh(); s.c.setViewer('toru@celadyne.com'); s.render(); s.type('Quarter', '*'); s.click('Expand all');
  const live = () => s.els.filter((el) => el.on.onClick && /^(Update|Post a reading for) /.test(el.attrs['aria-label'] || '')).length;
  const n = live();
  s.ok(n > 0, 'values to update: ' + n);
  [EL1, EL2].forEach((id) => end(id, { score: 73, raw: 90, krs: {}, scoredDay: DAY }));
  const m = live();
  s.ok(m < n, 'fewer with two ended: ' + m);
  const was = [EL1, EL2].map(dataOf);
  const all = () => s.els.filter((el) => el.on.onClick && el.tag === 'button' && !/^(Settings|What|Help)/.test(textOf(el)) && !/shell\.|ui\.|help\./.test(el.attrs['data-help'] || ''));
  const total = all().length;
  for (let i = 0; i < total; i++) { s.c.setState({ sheets: [], dlg: null, menu: '', mine_edit: null, kpi_ed: null, mine_q: '*' }); s.render(); const el = all()[i]; if (!el) continue; try { s.fire(el, 'onClick'); const b = sheet() && s.all((x) => x.tag === 'button' && x.on.onClick && /\bpri\b/.test(x.attrs.class || ''), ED)[0]; if (b) s.fire(b, 'onClick'); } catch (e) { /* needs more than a press */ } }
  s.eq(total + ' buttons pressed: both as they were', [EL1, EL2].map(dataOf).map((x, i) => x === was[i]), [true, true]);
});

if (APP === 'mine') s.step('My Projects: a value being typed when someone ends its objective isn’t saved, and it says why', () => {
  const said = () => (s.c.state.toasts || []).map((t) => t.text);
  [['Update KR1, % complete', 'New value for KR1, in %', '90', EL2], ['Post a reading for Interfacial contact resistance', 'New value for Interfacial contact resistance', '9', EL2]].forEach((x) => {
    fresh(); s.c.setViewer('toru@celadyne.com'); s.c.setState({ toasts: [] }); s.render(); s.type('Quarter', '*'); s.click('Expand all');
    s.click(x[0]); s.type(x[1], x[2]);
    const was = dataOf(x[3]);
    land((D) => { const d = D.docs['EXEC-DIV-EL']; d.objectiveState = (d.objectiveState || []).concat([{ objectiveId: x[3], status: 'achieved', endedDay: DAY - 3, note: '', score: 52, raw: 60, krs: {}, scoredDay: DAY }]); });
    if (s.has(x[1])) s.key(x[1], 'Enter');
    s.eq(x[0] + ': as it was when it ended', dataOf(x[3]) === was, true);
    s.ok(!s.has(x[0]), 'no value button on it any more');
  });
  s.clean('ended under a value');
});

/* ============================================================ 4. what a lock kept out, opened again in a revision */
if (APP === 'exec' || SALES) {
  const lockNow = (t, id) => { const o = by(P(s.c.D).objectives, id); t.planVersions = (t.planVersions || []).concat([{ id: 'PV-' + id + '-9', objectiveId: id, v: 9, kind: 'lock', committedDay: DAY, committedBy: 'corey@celadyne.com', reason: 'Locked', snapshot: s.ns.RD.capturePlanSnapshot(t, P(s.c.D), id) }]); return o; };
  const refused = (...mine) => {
    fresh(); if (SALES) pick(BD1);
    P(s.c.D).planLock = { on: true, days: 14, since: DAY - 300 };
    const id = DOC, base = J(doc(s.c.D)), theirs = J(base), steps = [base];
    lockNow(theirs, OF); mine.forEach((fn) => { const d = J(steps[steps.length - 1]); fn(d); steps.push(d); });
    const after = steps[steps.length - 1];
    P(s.c.D).planLockLog = [{ id: 'LK-' + OF + '-1', objectiveId: OF, act: 'locked', day: DAY, by: 'corey@celadyne.com', reason: 'Locked' }];
    s.c.D.docs[id] = after;
    const out = s.ns.SAFE.merge(s.c, id, steps, theirs);
    s.c.D.docs[id] = out.value; s.c.D.version++;
    s.ns.SAFE.tell(s.c, id, out); s.c.bump(); return s.render();
  };
  s.step('a gate’s new date the lock kept out: Revise plan opens with it, and commits it', () => {
    const G = SALES ? 'SG-BD-2026Q4-01-2' : 'SG-EL-2026Q4-01-3';
    refused((d) => { by(d.stageGates, G).plannedDate += 7; });
    const want = by(doc(s.c.D).stageGates, G).plannedDate + 7;
    s.expect('One of your changes wasn’t saved');
    s.click('Revise plan', { within: 'notice-1' });
    s.eq('the revision, and the message answered', [sheet().kind, (s.c.state.notices || []).length], ['gates.revise', 0]);
    s.eq('not in the plan yet', by(doc(s.c.D).stageGates, G).plannedDate, want - 7);
    s.type('Why this revision', 'As agreed', ED);
    s.click(s.vals.gates.shRev.commitLabel, ED);
    s.eq('committed, with its reason', [by(doc(s.c.D).stageGates, G).plannedDate, doc(s.c.D).planVersions.filter((v) => v.objectiveId === OF).slice(-1)[0].reason], [want, 'As agreed']);
    s.clean('revise plan');
  });
  if (!SALES) s.step('two gates the lock kept out, one after the other: one press of Revise plan opens with both, and answers both', () => {
    const A = 'SG-EL-2026Q4-01-3', B = 'SG-EL-2026Q4-01-4';
    refused((d) => { by(d.stageGates, A).plannedDate += 7; }, (d) => { by(d.stageGates, B).plannedDate += 9; });
    const want = [A, B].map((id, i) => by(doc(s.c.D).stageGates, id).plannedDate + [7, 9][i]);
    s.eq('two lines, a button each', [s.vals.ui.notices[0].title, s.vals.ui.notices[0].lines.map((l) => l.label)], ['2 of your changes weren’t saved', ['Revise plan', 'Revise plan']]);
    s.click('Revise plan', { within: 'notice-1', nth: 0 });
    s.eq('the message is answered', (s.c.state.notices || []).length, 0);
    s.type('Why this revision', 'As agreed', ED);
    s.click(s.vals.gates.shRev.commitLabel, ED);
    s.eq('both committed', [A, B].map((id) => by(doc(s.c.D).stageGates, id).plannedDate), want);
    s.clean('both');
  });
  s.step('Put theirs back: done, unless the plan has locked or the objective has ended since, which it says', () => {
    const K = SALES ? 'KR-BD-2026Q4-01-2' : 'KR-EL-2026Q4-01-2', st = () => by(doc(s.c.D).keyResults, K).statement, said = () => (s.c.state.toasts || []).map((t) => t.text).slice(-1)[0] || '';
    const replaced = () => {
      fresh(); if (SALES) pick(BD1);
      const base = J(doc(s.c.D)), theirs = J(base), after = J(base);
      by(theirs.keyResults, K).statement = 'Theirs'; by(after.keyResults, K).statement = 'Mine';
      const out = s.ns.SAFE.merge(s.c, DOC, [base, after], theirs);
      s.c.D.docs[DOC] = out.value; s.c.D.version++; s.ns.SAFE.tell(s.c, DOC, out); s.c.bump(); s.render();
    };
    replaced(); s.click('Put theirs back', { within: 'notice-1' });
    s.eq('put back', [st(), said(), (s.c.state.notices || []).length], ['Theirs', 'Statement is back to “Theirs”.', 0]);
    replaced(); P(s.c.D).planLock = { on: true, days: 14, since: DAY - 300 }; lockNow(doc(s.c.D), OF); P(s.c.D).planLockLog = [{ id: 'LK-' + OF + '-1', objectiveId: OF, act: 'locked', day: DAY, by: 'corey@celadyne.com', reason: 'Locked' }]; s.c.D.version++; s.c.bump(); s.render();
    s.click('Put theirs back', { within: 'notice-1' });
    s.eq('locked since', [st(), /locked/.test(said()), (s.c.state.notices || []).length], ['Mine', true, 1]);
    replaced(); end(OF, { score: 73, raw: 90, krs: {}, scoredDay: DAY });
    s.click('Put theirs back', { within: 'notice-1' });
    s.eq('ended since', [st(), said()], ['Mine', 'This objective ended on Oct 10. Reopen it to change it.']);
    s.clean('put back');
  });
  s.step('a key result’s wording the lock kept out: Revise OKR opens with it, and commits it', () => {
    const K = SALES ? 'KR-BD-2026Q4-01-2' : 'KR-EL-2026Q4-01-2';
    refused((d) => { by(d.keyResults, K).statement = 'Reworded as it locked'; });
    s.click('Revise OKR', { within: 'notice-1' });
    s.eq('the revision', sheet().kind, 'plk.rv');
    s.ok(s.vals.plk.shRv.krs.some((k) => k.st === 'Reworded as it locked' || JSON.stringify(k).indexOf('Reworded as it locked') > 0), 'with it filled in');
    s.type('Why the plan changes', 'As agreed', ED);
    s.click(s.vals.plk.shRv.commitLabel, ED);
    s.eq('committed', by(doc(s.c.D).keyResults, K).statement, 'Reworded as it locked');
    s.clean('revise okr');
  });
}

done();

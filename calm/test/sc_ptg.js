/* Tentative goals in Planning (December 4), clicking the real controls: Make tentative (a reason required, the score
   it costs), Structure's tags and decisions, the Overview's cards and Tentative goals panel, the Gantt's hatch, pin
   and chips (no slip while tentative, though the schedule says it slips), Milestones' status, the editor's
   Commitment section, a new tentative milestone with an overdue decision, Commit (shifting the plan, a milestone kept
   tentative, one committed with its initiative), Drop (an objective moved, one dropping with it, one another editor
   moved first), Reopen as tentative, a lead's view only, and deleting a goal with its records. Then an objective on
   its own (the second round): Make tentative with its open orders, no Open in Execution or Sales from Structure,
   the grouped list, lineage, the editor, the Overview's details or the Gantt, Commit with a shift of its quarter,
   kept tentative when its initiative commits, Drop and Reopen, added tentative, and group scores without it.

     node test/sc_ptg.js out/Plan-A.dc.html
*/
const { Sim, done, textOf } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Plan-A.dc.html';
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = D('2026-10-13');

const s = new Sim(FILE);
const P = () => s.c.D.portfolio;
const em = () => {
  const m = {};
  Object.keys(s.c.D.docs).forEach((k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; });
  return RD.withPortfolio(P(), m);
};
const go = (tab) => s.click(tab, { tag: 'button', within: 'Views' });
const menu = (name, item) => { s.click('More actions for ' + name); s.click(item); };
const menuItems = (name) => { s.click('More actions for ' + name); const r = s.vals.pst.h.inits.find((x) => x.menuOpen); const out = r ? r.items.map((x) => x.label) : []; s.c.closeMenus(); s.render(); return out; };
const lastToast = () => { const t = (s.c.state.toasts || []).map((x) => x.text); return t[t.length - 1] || ''; };
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const recs = () => (P().commitState || []).map((r) => r.id + ':' + r.kind + ':' + r.itemId + ':' + r.status + ':' + r.act);
const byId = (key, id) => (P()[key] || []).find((x) => x.id === id);
const srow = (id) => s.vals.pst.h.inits.find((r) => r.id === id) || null;
const card = (divId) => s.vals.pov.units.reduce((a, u) => a.concat(u.divs), []).find((d) => d.id === divId) || null;
const unit = (name) => s.vals.pov.units.find((u) => u.name === name) || null;
const grow = (key) => s.vals.pgt.rows.find((r) => r.key === key) || null;
const msRow = (id) => s.vals.pms.rows.find((r) => r.isMs && r.id === id) || null;
const popFacts = () => { const p = s.vals.pgt.pop; const o = {}; (p ? p.facts : []).forEach((f) => { o[f.k] = f.v; }); return o; };
const rowText = (k) => { const el = s.els.find((e) => e.tag === 'tr' && e.attrs['data-k'] === k); return el ? textOf(el) : ''; };
const fmt = (v) => (v == null ? '—' : String(Math.round(v)));
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
/* the oracle: a division's score as the mean of its objectives' own scores, leaving out the ones named */
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const divScore = (divId, out) => mean(P().objectives.filter((o) => o.divisionId === divId && out.indexOf(o.id) < 0).map((o) => RD.objectiveScore(o.id, em())).filter((x) => x != null));
const unitScore = (divIds, out) => mean(P().objectives.filter((o) => divIds.indexOf(o.divisionId) >= 0 && out.indexOf(o.id) < 0).map((o) => RD.objectiveScore(o.id, em())).filter((x) => x != null));
const FC01_OBJS = ['OBJ-FC-2026Q3-01', 'OBJ-FC-2026Q4-01', 'OBJ-FC-2027Q1-01'];

/* ------------------------------------------------------------------ the plan as saved */
s.step('a slow task makes Roll-to-roll membrane scale-up slip', () => {
  s.c.D.docs['EXEC-DIV-FC'].tasks.push({ id: 'TSK-TEST-SOAK', objectiveId: 'OBJ-FC-2027Q1-01', name: 'Long soak test', plannedStart: TODAY - 200, plannedEnd: TODAY + 150, percentComplete: 2, actualStart: TODAY - 200, actualEnd: null });
  s.c.bump(); s.render();
  const c = s.c.ctx.casc();
  s.ok(c.longTermSlip['INIT-FC-01'] > 0 && c.objectiveProjectedEnd['OBJ-FC-2027Q1-01'] > byId('objectives', 'OBJ-FC-2027Q1-01').plannedEnd, 'it slips');
  s.eq('the Overview says so', card('DIV-FC').slip, 'Worst initiative slip: ' + plural(Math.round(c.longTermSlip['INIT-FC-01']), 'day'));
});

/* ------------------------------------------------------------------ Make tentative */
s.step('a committed goal offers Make tentative; done and inherited ones do not', () => {
  go('Structure');
  const items = menuItems('Roll-to-roll membrane scale-up');
  s.ok(items.indexOf('Make tentative…') >= 0 && items.indexOf('Make tentative…') === items.indexOf('Show lineage') - 1, 'initiative: Make tentative…, before Show lineage');
  s.ok(items.indexOf('Commit as a real goal…') < 0 && items.indexOf('Drop…') < 0, 'nothing to commit or drop yet');
  s.ok(menuItems('Pilot line ready for customer audit').indexOf('Make tentative…') >= 0, 'a milestone can be made tentative');
  s.ok(menuItems('10-cell stack built and leak-tested').indexOf('Make tentative…') < 0, 'an achieved milestone cannot');
  s.ok(menuItems('Run full roll-to-roll membrane production').indexOf('Make tentative…') >= 0, 'an objective can be made tentative on its own');
  s.ok(menuItems('Qualify HP6-12 at 80 °C').indexOf('Make tentative…') < 0, 'an achieved objective cannot');
  s.eq('no records yet', P().commitState, []);
  s.ok(!s.see('kept out of scores and slip alerts'), 'no header note yet');
  s.clean('menus');
});

s.step('Make tentative needs a reason and shows what it costs the score', () => {
  const before = divScore('DIV-FC', []), after = divScore('DIV-FC', FC01_OBJS);
  menu('Roll-to-roll membrane scale-up', 'Make tentative…');
  s.eq('the sheet', [sheetKind(), s.vals.ptg.mark.title, s.vals.ptg.mark.sub], ['ptg.mark', 'Make tentative', 'Roll-to-roll membrane scale-up']);
  s.expect('Its 3 objectives leave Fuel Cell’s score: ' + fmt(before) + ' now, ' + fmt(after) + ' without them.');
  s.expect('2 milestones are tentative with it.');
  s.eq('a grant application, decision in 60 days, by default', [s.vals.ptg.mark.fields.basis, s.vals.ptg.mark.fields.decideBy], ['grant', '2026-12-12']);
  s.click('Make tentative', { tag: 'button' });
  s.expect('Say why it’s no longer committed: the history keeps it.');
  s.eq('nothing saved without a reason', P().commitState, []);
  s.type('Rests on', 'budget');
  s.eq('the placeholder follows what it rests on', s.vals.ptg.mark.fields.decidesPh, 'e.g. Board approves the capex');
  s.type('Decision expected', '2026-12-15');
  s.type('What decides it', 'Board approves the coating line capex');
  s.type('Why it’s no longer committed', 'Capex approval moved to the December board');
  s.click('Make tentative', { tag: 'button' });
  s.eq('closed', sheetKind(), '');
  s.eq('toast', lastToast(), 'Made tentative. Roll-to-roll membrane scale-up is outside every score until committed.');
  s.eq('one record, appended', P().commitState, [{ id: 'CMT-INIT-FC-01-1', kind: 'initiative', itemId: 'INIT-FC-01', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'budget', decideBy: D('2026-12-15'), decides: 'Board approves the coating line capex', note: 'Capex approval moved to the December board' }]);
  s.eq('the engine agrees', ['INIT-FC-01', 'MS-FC-01-01', 'OBJ-FC-2026Q4-01'].map((id, k) => RD.commitOf(P(), ['initiative', 'milestone', 'objective'][k], id).status), ['tentative', 'tentative', 'tentative']);
  s.clean('make tentative');
});

/* ------------------------------------------------------------------ Structure */
s.step('Structure: the tag and decision on the goal, its work follows it', () => {
  const r = srow('INIT-FC-01');
  s.eq('initiative row', [r.stWord, r.stCls, r.hasTent, r.tentTag, r.hasDec, r.decText, r.decCls], ['Tentative', 'st t-tent', true, 'Tentative', true, 'Decide by Dec 15', 'ptg-dec']);
  /* its own leading score (December 15: its target's, line yield, once read) still shows, muted, the objectives' under it */
  s.eq('its own score still shows, muted', [r.hasScore, r.score, r.scoreCls], [true, fmt(RD.initiativeScoreParts('INIT-FC-01', P(), em(), s.c.D.today).score), 'num strong tx-none']);
  s.eq('…its target score, the objectives\' under it', [r.score, r.scoreSub], [fmt(RD.initiativeScoreParts('INIT-FC-01', P(), em(), s.c.D.today).target), 'target score; objectives\u00a0' + fmt(RD.rollupInitiative('INIT-FC-01', P(), em()))]);
  s.eq('the row reads its tag and decision', rowText('INIT-FC-01'), 'Roll-to-roll membrane scale-up INIT-FC-01 Tentative Fuel Cell Jul 1 to Mar 31, 2027 Decide by Dec 15 Tentative ' + r.score + ' ' + r.scoreSub.replace(/\u00a0/g, ' '));
  FC01_OBJS.forEach((id) => { const o = srow(id); s.eq(id + ' follows it', [o.stWord, o.hasTent, o.hasDec], ['Tentative', false, false]); });
  ['MS-FC-01-01', 'MS-FC-01-02'].forEach((id) => { const m = srow(id); s.eq(id + ' follows it', [m.stWord, m.hasTent, m.dmdCls], ['Tentative', false, 'ped-dmd tent']); });
  const oi = menuItems('Run full roll-to-roll membrane production');
  s.ok(['Make tentative…', 'Commit as a real goal…', 'Drop…', 'Open in Execution'].every((x) => oi.indexOf(x) < 0), 'an objective that follows it has no commitment actions, and no way into Execution');
  s.eq('header note', [s.vals.pst.h.hasTentNote, s.vals.pst.h.tentNote], [true, '1 tentative goal, kept out of scores and slip alerts']);
  const items = menuItems('Roll-to-roll membrane scale-up');
  s.ok(items.indexOf('Commit as a real goal…') >= 0 && items.indexOf('Drop…') >= 0 && items.indexOf('Make tentative…') < 0, 'its menu: Commit and Drop');
  const mi = menuItems('Pilot line ready for customer audit');
  s.ok(mi.indexOf('Make tentative…') < 0 && mi.indexOf('Commit as a real goal…') < 0 && mi.indexOf('Drop…') < 0, 'a milestone that follows it has no commitment actions');
  s.ok(srow('INIT-FC-02').stWord !== 'Tentative' && !srow('INIT-FC-02').hasTent, 'other initiatives unchanged');
  s.click('Custom', { within: 'Group by' });
  const gr = s.vals.pst.g.rows.find((x) => x.isObj && x.id === 'OBJ-FC-2026Q4-01');
  s.eq('the grouped list: tagged with its initiative, no way into Execution', [gr.tentText, gr.tentTitle, gr.hasOpen], ['Tentative', 'Tentative with its initiative, Roll-to-roll membrane scale-up: not in Execution or any score', false]);
  s.click('Hierarchy', { within: 'Group by' });
  s.clean('structure');
});

/* ------------------------------------------------------------------ Overview */
s.step('Overview: the scores and the slip leave it out; the panel lists it', () => {
  go('Overview');
  const fc = card('DIV-FC');
  s.eq('Fuel Cell card', [fc.score, fc.meta, fc.hasTent, fc.tent, fc.slip], [fmt(divScore('DIV-FC', FC01_OBJS)), '2 objectives, 0 milestones', true, 'Not in this score: 1 tentative initiative', 'No initiative is slipping']);
  s.eq('its status mix counts the committed two', fc.mix.reduce((n, x) => n + Number(x.n), 0), 2);
  s.expect('Not in this score: 1 tentative initiative');
  s.eq('Electrolyzer untouched', [card('DIV-EL').score, card('DIV-EL').hasTent], [fmt(divScore('DIV-EL', [])), false]);
  s.eq('Technical unit: a flat mean of its committed objectives', unit('Technical').score, fmt(unitScore(['DIV-FC', 'DIV-EL'], FC01_OBJS)));
  const divs = P().divisions.map((d) => divScore(d.id, FC01_OBJS)).filter((x) => x != null);
  s.eq('company: the mean of the divisions', s.vals.pov.company.score, fmt(mean(divs)));
  const slice = (id) => s.vals.pov.slices.rows.find((x) => x.id === id);
  s.eq('HP membrane and HP6-12 (both initiatives of Fuel Cell are on HP6-12): committed objectives only', [slice('PRD-FC-1').overall.v, slice('MDL-FC-1-1').overall.v], [fmt(divScore('DIV-FC', FC01_OBJS)), fmt(divScore('DIV-FC', FC01_OBJS))]);
  const ov = s.vals.ptg.ov;
  s.eq('panel', [ov.has, ov.count, ov.rows.length], [true, '1', 1]);
  const g = ov.rows[0];
  s.eq('its row', [g.name, g.kindWord, g.where, g.basis, g.decides, g.decDay, g.decRel, g.adds, g.addsSub], ['Roll-to-roll membrane scale-up', 'Initiative', 'Fuel Cell', 'Budget approval', 'Board approves the coating line capex', 'Dec 15', 'in 63 days', '2 milestones and 3 objectives', 'Jul 2026 to Mar 2027']);
  s.ok(s.has('Commit Roll-to-roll membrane scale-up as a real goal', { within: 'tentative-goals' }) && s.has('Drop Roll-to-roll membrane scale-up', { within: 'tentative-goals' }), 'Commit and Drop in the panel');
  s.eq('this quarter', ov.recent.map((x) => x.t), ['Made tentative Oct 13: Roll-to-roll membrane scale-up (Capex approval moved to the December board)']);
  const active = JSON.stringify(s.vals.pov.groups);
  s.ok(active.indexOf('Run full roll-to-roll membrane production') < 0 && active.indexOf('Root-cause AST degradation') >= 0, 'Active this quarter: committed work only');
  s.click('Open details for Fuel Cell');
  const sum = {}; (s.vals.pov.detail ? s.vals.pov.detail.sum : []).forEach((x) => { sum[x.k] = x.v; });
  s.eq('the division details', [sum['In the plan'], sum['Worst slip'], sum.Tentative], ['2 objectives, 0 milestones', 'None', '1 tentative initiative, outside these figures']);
  s.c.closeAllSheets(); s.render();
  s.clean('overview');
});

/* ------------------------------------------------------------------ Gantt */
s.step('Gantt: hatched with the decision pin, no slip though it slips, the chip hides it', () => {
  go('Gantt');
  const c = s.c.ctx.casc();
  s.ok(c.longTermSlip['INIT-FC-01'] > 0 && c.objectiveProjectedEnd['OBJ-FC-2027Q1-01'] > byId('objectives', 'OBJ-FC-2027Q1-01').plannedEnd, 'the schedule still says it slips');
  const r = grow('initiative:INIT-FC-01');
  s.ok(/\btent\b/.test(r.cls) && /pgt-bar\b.*\btent\b/.test(r.hit.cls), 'row and bar hatched');
  s.eq('a pin at the decision, no slip', r.shapes.map((x) => x.cls), ['pgt-dec']);
  s.ok(/^Tentative, /.test(r.hit.title) && !/projected/.test(r.hit.title), 'its title: tentative, nothing projected');
  s.ok(/Decision expected Dec 15: Budget approval: Board approves the coating line capex/.test(r.shapes[0].title), 'the pin says what decides it');
  s.eq('its slipping objective: hatched, no slip, no pin of its own', [/\btent\b/.test(grow('objective:OBJ-FC-2027Q1-01').hit.cls), grow('objective:OBJ-FC-2027Q1-01').shapes.map((x) => x.cls)], [true, []]);
  ['milestone:MS-FC-01-01', 'milestone:MS-FC-01-02'].forEach((k) => {
    const m = grow(k);
    s.eq(k + ': at its planned date, hatched, no projection', [/pgt-mk tent/.test(m.hit.cls), m.shapes.length, /^Tentative, planned /.test(m.hit.title)], [true, 0, true]);
  });
  s.click('Custom', { within: 'Group by' });
  s.type('Grouping level 1', 'quarter');
  const q3 = grow('grp:/quarter:2026Q3');
  s.eq('a quarter of tentative work only: no score in its dot', q3.dotCls, 'pgt-dot t-none');
  s.click(q3.hit.label);
  s.eq('nor in its details', [popFacts().Objectives, popFacts().Score], ['1', 'No score yet']);
  s.click('Close details');
  s.type('Grouping level 1', 'division');
  s.click('Hierarchy', { within: 'Group by' });
  const fb = s.ns.PGT.cascade(s.c, Object.assign({}, s.c.ctx, { casc: null }));
  s.eq('the Gantt\'s own cascade leaves them out too', [fb.milestoneEffective['MS-FC-01-01'], fb.milestoneEffective['MS-EL-01-02'] != null], [undefined, true]);
  s.eq('chip', [s.vals.pgt.hasTent, s.vals.pgt.tentLabel, s.vals.pgt.tentOn, s.vals.pgt.hasDropped], [true, '1 tentative', 'true', false]);
  s.expect('Tentative: outside scores until committed').expect('Decision expected');
  s.click('1 tentative');
  s.eq('hidden', [!!grow('initiative:INIT-FC-01'), !!grow('objective:OBJ-FC-2026Q4-01'), !!grow('initiative:INIT-FC-02'), s.vals.pgt.tentOn], [false, false, true, 'false']);
  s.click('1 tentative');
  s.ok(!!grow('initiative:INIT-FC-01'), 'shown again');
  s.click(grow('initiative:INIT-FC-01').hit.label);
  const f = popFacts();
  s.eq('details', [f.Tentative, f.Decision, f['Projected end']], ['Budget approval: Board approves the coating line capex. Outside every score until committed', 'Dec 15', undefined]);
  s.ok(s.has('Commit as a real goal', { within: 'gantt-details' }) && s.has('Drop', { within: 'gantt-details' }), 'Commit and Drop in the details');
  s.click('Close details');
  s.click(grow('objective:OBJ-FC-2027Q1-01').hit.label);
  s.eq('an objective in it says so, with no projection', [popFacts().Tentative, popFacts()['Projected end']], ['With its initiative, Roll-to-roll membrane scale-up. Outside every score and out of Execution', undefined]);
  s.ok(!s.has('Commit as a real goal', { within: 'gantt-details' }), 'it is committed with its initiative, not on its own');
  s.ok(!s.vals.pgt.pop.hasHandoff && !s.has('Open in Execution', { within: 'gantt-details' }), 'and it isn’t in Execution');
  s.click('Close details');
  s.clean('gantt');
});

/* ------------------------------------------------------------------ Milestones */
s.step('Milestones: Tentative with its initiative, at the planned date', () => {
  go('Milestones');
  ['MS-FC-01-01', 'MS-FC-01-02'].forEach((id) => {
    const m = msRow(id);
    s.eq(id, [m.status, m.stCls, m.hasStSub, m.stSub, m.eff, m.planned, m.hasSlip, /\btent\b/.test(m.dotCls)], ['Tentative', 'st t-tent', true, 'With its initiative', m.planned, m.planned, false, true]);
  });
  s.eq('others unchanged', [msRow('MS-EL-01-02').status !== 'Tentative', msRow('MS-EL-01-02').hasStSub], [true, false]);
  s.clean('milestones');
});

/* ------------------------------------------------------------------ the editor */
s.step('the editor: the Commitment section, its history, and a change of details', () => {
  go('Structure');
  menu('Roll-to-roll membrane scale-up', 'Edit');
  const ed = s.vals.ptg.ed;
  s.eq('section', [ed.isTent, ed.showFields, ed.fields.basis, ed.fields.decideBy, ed.fields.decides, ed.canAct], [true, true, 'budget', '2026-12-15', 'Board approves the coating line capex', true]);
  s.expect('Its 2 milestones and 3 objectives are tentative with it, and its objectives are out of Execution.');
  s.eq('history', ed.history, 'Made tentative Oct 13, 2026, Corey (budget approval): Capex approval moved to the December board.');
  s.ok(s.has('Commit as a real goal…', { within: 'commitment' }) && s.has('Drop…', { within: 'commitment' }), 'Commit and Drop in the section');
  s.type('What decides it', 'December board approves the coating line capex', { within: 'commitment' });
  s.click('Save initiative');
  s.eq('a record of the change', recs(), ['CMT-INIT-FC-01-1:initiative:INIT-FC-01:tentative:made', 'CMT-INIT-FC-01-2:initiative:INIT-FC-01:tentative:edited']);
  s.eq('its details', [P().commitState[1].decides, P().commitState[1].basis, P().commitState[1].decideBy], ['December board approves the coating line capex', 'budget', D('2026-12-15')]);
  menu('Roll-to-roll membrane scale-up', 'Edit');
  s.eq('history grows', s.vals.ptg.ed.history, 'Made tentative Oct 13, 2026, Corey (budget approval): Capex approval moved to the December board. Details changed Oct 13, 2026, Corey (budget approval).');
  s.click('Save initiative');
  s.eq('saving with nothing changed adds nothing', P().commitState.length, 2);
  menu('Pilot line ready for customer audit', 'Edit');
  s.eq('a milestone in it', [s.vals.ptg.ed.isInh, s.vals.ptg.ed.canAct], [true, false]);
  s.expect('Tentative with its initiative, Roll-to-roll membrane scale-up. It commits or drops with it, and stays out of every score until then.');
  s.type('Initiative', 'INIT-FC-02', { within: 'Editor' });
  s.eq('moved to a committed initiative in the draft: committed, as it will be once saved', [s.vals.ptg.ed.isInh, s.vals.ptg.ed.isComm, s.vals.ptg.ed.isTent], [false, true, false]);
  s.c.closeAllSheets(); s.render();
  menu('Roll-to-roll membrane scale-up', 'Add objective');
  s.expect('Tentative with its initiative, Roll-to-roll membrane scale-up. It commits or drops with it, and stays out of every score and out of Execution until then.');
  s.ok(!s.has('Tentative', { tag: 'button', within: 'commitment' }), 'no choice: it follows its initiative');
  s.type('Statement', 'Train the second coating shift', { within: 'Editor' });
  s.click('Add objective');
  const o = P().objectives.find((x) => x.statement === 'Train the second coating shift');
  s.eq('added, tentative with it, no record of its own', [!!o, o && RD.commitOf(P(), 'objective', o.id).status, P().commitState.length], [true, 'tentative', 2]);
  /* Tentative picked, then the initiative changed to a tentative one: it follows that one, with no record */
  menu('Stack cost-down', 'Add milestone');
  s.click('Tentative', { tag: 'button', within: 'commitment' });
  s.type('Name', 'Coating audit rehearsal', { within: 'Editor' });
  s.type('Initiative', 'INIT-FC-01', { within: 'Editor' });
  s.expect('Tentative with its initiative, Roll-to-roll membrane scale-up. It commits or drops with it, and stays out of every score until then.');
  s.click('Add milestone');
  const m = P().milestones.find((x) => x.name === 'Coating audit rehearsal');
  s.eq('it follows its initiative, with no record of its own', [m && m.initiativeId, m && RD.commitOf(P(), 'milestone', m.id).status, P().commitState.length], ['INIT-FC-01', 'tentative', 2]);
  menu('Coating audit rehearsal', 'Delete');
  s.click('Delete milestone');
  menu('Low-humidity durability', 'Edit');
  s.eq('a committed initiative', [s.vals.ptg.ed.isComm, s.vals.ptg.ed.commText], [true, 'Committed: a real goal, in every score.']);
  s.ok(s.has('Make tentative…', { within: 'commitment' }), 'Make tentative… in the section');
  s.c.closeAllSheets(); s.render();
  s.clean('editor');
});

/* ------------------------------------------------------------------ a tentative milestone of its own */
s.step('a new milestone, tentative on its own, with an overdue decision', () => {
  menu('Stack cost-down', 'Add milestone');
  s.eq('new: Committed by default', s.vals.ptg.ed.segs.map((x) => x.label + ':' + x.on), ['Committed:true', 'Tentative:false']);
  s.expect('A real goal: it counts toward the scores from the start.');
  s.type('Name', 'Third press line running', { within: 'Editor' });
  s.type('Planned date', '2027-05-14', { within: 'Editor' });
  s.click('Tentative', { tag: 'button', within: 'commitment' });
  s.type('Rests on', 'capacity', { within: 'commitment' });
  s.type('Decision expected', '2026-10-09', { within: 'commitment' });
  s.type('What decides it', 'Q1 order book above 400 m²', { within: 'commitment' });
  s.click('Add milestone');
  const m = P().milestones.find((x) => x.name === 'Third press line running');
  s.ok(!!m, 'added');
  const r = P().commitState[P().commitState.length - 1];
  s.eq('its record', [r.id, r.kind, r.itemId, r.status, r.act, r.basis, r.decideBy, r.decides, r.note], ['CMT-' + m.id + '-1', 'milestone', m.id, 'tentative', 'added', 'capacity', D('2026-10-09'), 'Q1 order book above 400 m²', '']);
  const sr = srow(m.id);
  s.eq('Structure: tag and an amber decision', [sr.stWord, sr.hasTent, sr.decText, sr.decCls], ['Tentative', true, 'Decision 4 days overdue', 'ptg-dec late']);
  s.eq('header note', s.vals.pst.h.tentNote, '2 tentative goals, kept out of scores and slip alerts');
  go('Milestones');
  s.eq('Milestones: amber too', [msRow(m.id).status, msRow(m.id).stSub, msRow(m.id).stSubCls], ['Tentative', 'Decision 4 days overdue', 'ptg-dec late']);
  s.click('Milestone actions', { within: m.id });
  const items = msRow(m.id).items.map((x) => x.label);
  s.ok(items.indexOf('Commit as a real goal…') >= 0 && items.indexOf('Drop…') >= 0, 'its menu here: Commit and Drop');
  s.c.closeMenus(); s.render();
  go('Overview');
  s.eq('Overview: soonest decision first', s.vals.ptg.ov.rows.map((g) => [g.name, g.kindWord, g.decRel, g.decCls]), [['Third press line running', 'Milestone', 'Decision 4 days overdue', 'ptg-dec late'], ['Roll-to-roll membrane scale-up', 'Initiative', 'in 63 days', 'sub']]);
  s.eq('its row says where it belongs', [s.vals.ptg.ov.rows[0].where, s.vals.ptg.ov.rows[0].adds], ['Electrolyzer', 'A milestone of Stack cost-down']);
  s.eq('Electrolyzer card', [card('DIV-EL').tent, card('DIV-EL').score], ['Not in this score: 1 tentative milestone', fmt(divScore('DIV-EL', []))]);
  go('Gantt');
  s.eq('Gantt: an amber pin', grow('milestone:' + m.id).shapes.map((x) => x.cls), ['pgt-dec late']);
  s.eq('chip counts both', s.vals.pgt.tentLabel, '2 tentative');
  s.clean('tentative milestone');
});

/* ------------------------------------------------------------------ Commit */
s.step('Commit: shift the plan, keep one milestone tentative', () => {
  go('Overview');
  const before = divScore('DIV-FC', FC01_OBJS.concat([P().objectives.find((x) => x.statement === 'Train the second coating shift').id]));
  s.click('Commit Roll-to-roll membrane scale-up as a real goal');
  const c = s.vals.ptg.commit;
  s.eq('the sheet', [sheetKind(), c.title, c.sub, c.lead], ['ptg.commit', 'Commit initiative as a real goal', 'Roll-to-roll membrane scale-up', 'Roll-to-roll membrane scale-up rests on a budget approval: December board approves the coating line capex. The decision was expected Dec 15, 2026.']);
  s.expect('Fuel Cell’s score goes from ' + fmt(before) + ' to ' + fmt(divScore('DIV-FC', [])) + ' with its 4 objectives.');
  s.eq('its objectives and milestones, ticked', [c.msHead, c.ms.map((m) => m.label + ':' + m.on)], ['Objectives and milestones that commit with it', ['Qualify HP6-12 at 80 °C:true', 'Run full roll-to-roll membrane production:true', 'Scale coated MEA to 300 cm²:true', 'Train the second coating shift:true', 'Pilot line ready for customer audit:true', 'First 300 cm² MEA shipped:true']]);
  s.expect('Its 4 objectives show in Execution, with their key results and stage-gates.');
  s.eq('an objective says its quarter', c.ms.map((m) => m.sub).slice(0, 4), ['Objective, Q3 2026', 'Objective, Q4 2026', 'Objective, Q1 2027', 'Objective, no quarter']);
  s.check('~First 300 cm² MEA shipped', false);
  s.expect('First 300 cm² MEA shipped stays tentative, resting on the same decision.');
  s.check('Shift the plan to start on', true);
  s.type('Shift the plan to start on', '', { tag: 'input', nth: 1 });
  s.click('Commit initiative');
  s.expect('Pick the new start date, or keep the planned dates.');
  s.type('Shift the plan to start on', '2026-09-28', { tag: 'input', nth: 1 });
  s.eq('its objectives in their new quarters', s.vals.ptg.commit.ms.map((m) => m.sub).slice(0, 3), ['Objective, Q4 2026', 'Objective, Q1 2027', 'Objective, Q2 2027']);
  s.eq('the preview (the new objective has no quarter to move)', s.vals.ptg.commit.shiftNote, 'Moves it, its 2 milestones and 4 objectives, later by 89 days: Sep 28 to Jun 28, 2027. 3 objectives move to Q4 2026, Q1 2027 and Q2 2027.');
  s.type('What decided it', 'Board approved the capex');
  s.type('Decided on', '2026-10-20');
  s.click('Commit initiative');
  s.expect('The day it was decided can’t be after today.');
  s.eq('nothing committed yet', RD.commitOf(P(), 'initiative', 'INIT-FC-01').status, 'tentative');
  s.type('Decided on', '2026-10-12');
  const was = { i: [byId('initiatives', 'INIT-FC-01').plannedStart, byId('initiatives', 'INIT-FC-01').plannedEnd], m1: byId('milestones', 'MS-FC-01-01').plannedDate, m2: byId('milestones', 'MS-FC-01-02').plannedDate, o: FC01_OBJS.map((id) => [byId('objectives', id).plannedStart, byId('objectives', id).plannedEnd]) };
  s.click('Commit initiative');
  s.eq('closed', sheetKind(), '');
  s.eq('toast', lastToast(), 'Committed. Roll-to-roll membrane scale-up now counts toward Fuel Cell’s score.');
  const i = byId('initiatives', 'INIT-FC-01');
  s.eq('the initiative moved 89 days', [i.plannedStart - was.i[0], i.plannedEnd - was.i[1]], [89, 89]);
  s.eq('its milestones moved', [byId('milestones', 'MS-FC-01-01').plannedDate - was.m1, byId('milestones', 'MS-FC-01-02').plannedDate - was.m2], [89, 89]);
  s.eq('its objectives moved, quarters with them', FC01_OBJS.map((id, k) => [byId('objectives', id).plannedStart - was.o[k][0], byId('objectives', id).plannedEnd - was.o[k][1], byId('objectives', id).quarter]), [[89, 89, '2026Q4'], [89, 89, '2027Q1'], [89, 89, '2027Q2']]);
  const tail = P().commitState.slice(-2);
  s.eq('records: committed, and the milestone kept', tail.map((r) => [r.id, r.kind, r.itemId, r.status, r.act, r.day, r.basis || '', r.note]), [
    ['CMT-INIT-FC-01-3', 'initiative', 'INIT-FC-01', 'committed', 'committed', D('2026-10-12'), '', 'Board approved the capex'],
    ['CMT-MS-FC-01-02-1', 'milestone', 'MS-FC-01-02', 'tentative', 'kept', D('2026-10-12'), 'budget', 'When Roll-to-roll membrane scale-up was committed']
  ]);
  s.eq('the engine', [RD.commitOf(P(), 'initiative', 'INIT-FC-01').status, RD.commitOf(P(), 'milestone', 'MS-FC-01-01').status, RD.commitOf(P(), 'milestone', 'MS-FC-01-02').status], ['committed', 'committed', 'tentative']);
  const fc = card('DIV-FC');
  s.eq('Fuel Cell counts it again, slip and all', [fc.score, fc.tent, /^Worst initiative slip: /.test(fc.slip)], [fmt(divScore('DIV-FC', [])), 'Not in this score: 1 tentative milestone', true]);
  s.eq('the panel', s.vals.ptg.ov.rows.map((g) => g.name), ['Third press line running', 'First 300 cm² MEA shipped']);
  s.ok(s.vals.ptg.ov.recent.map((x) => x.t).indexOf('Committed Oct 12: Roll-to-roll membrane scale-up (Board approved the capex)') >= 0, 'this quarter: committed');
  go('Gantt');
  s.ok(grow('objective:OBJ-FC-2027Q1-01').shapes.some((x) => /pgt-slip/.test(x.cls)) && !/\btent\b/.test(grow('objective:OBJ-FC-2027Q1-01').hit.cls), 'committed: its slip shows again');
  s.clean('commit');
});

s.step('Commit a milestone on its own, decided last quarter', () => {
  go('Overview');
  s.click('Commit First 300 cm² MEA shipped as a real goal');
  s.eq('milestone wording', [s.vals.ptg.commit.title, /^Keep the planned date, /.test(s.vals.ptg.commit.keepLabel), s.vals.ptg.commit.shiftLabel, s.vals.ptg.commit.hasMs], ['Commit milestone as a real goal', true, 'Move it to', false]);
  s.expect('It joins Fuel Cell’s milestone counts.');
  s.type('Decided on', '2026-09-30');
  s.click('Commit milestone');
  s.eq('toast', lastToast(), 'Committed. First 300 cm² MEA shipped is a real goal now.');
  s.eq('its record, on the day decided', [P().commitState[P().commitState.length - 1].itemId, P().commitState[P().commitState.length - 1].day], ['MS-FC-01-02', D('2026-09-30')]);
  s.eq('panel', s.vals.ptg.ov.rows.map((g) => g.name), ['Third press line running']);
  s.ok(!s.vals.ptg.ov.recent.some((x) => /First 300/.test(x.t)), 'decided last quarter: not in this quarter\'s line');
  s.eq('Fuel Cell has nothing left out', card('DIV-FC').hasTent, false);
  s.clean('commit milestone');
});

s.step('Commit an initiative with a milestone tentative on its own: it commits with it', () => {
  go('Structure');
  const m = P().milestones.find((x) => x.name === 'Third press line running');
  menu('Stack cost-down', 'Make tentative…');
  s.type('Why it’s no longer committed', 'Cost-down waits on the supplier deal');
  s.click('Make tentative', { tag: 'button' });
  s.eq('the milestone follows it now', [RD.commitOf(P(), 'milestone', m.id).inherited, srow(m.id).hasTent], [true, false]);
  menu('Stack cost-down', 'Commit as a real goal…');
  s.eq('its objective and both milestones listed, ticked', s.vals.ptg.commit.ms.map((x) => x.label + ':' + x.on), ['Cut stack cost 18%:true', 'Second-source PTL qualified:true', 'Third press line running:true']);
  s.click('Commit initiative');
  s.eq('records: the initiative, and the milestone\'s own', P().commitState.slice(-2).map((r) => [r.itemId, r.status, r.act]), [['INIT-EL-02', 'committed', 'committed'], [m.id, 'committed', 'committed']]);
  s.eq('the engine', [RD.commitOf(P(), 'milestone', m.id).status, RD.commitOf(P(), 'milestone', 'MS-EL-02-01').status], ['committed', 'committed']);
  s.eq('no tentative goals left', s.vals.pst.h.hasTentNote, false);
  s.clean('commit with its own');
});

/* ------------------------------------------------------------------ an objective tentative on its own */
const BD1 = 'OBJ-BD-2026Q4-01', BD1N = 'Close three utility pilot agreements';
const BD1ROWS = ['objective:' + BD1, 'stagegate:SG-BD-2026Q4-01-1', 'milestonekr:KR-BD-2026Q4-01-1', 'board:BRD-BD-PIPE'];
s.step('an objective made tentative on its own: out of the score, out of Sales, its open order said', () => {
  const ORD = s.ns.ORD, open = (id) => ORD.openOrdersOf(s.c.D.orders, id).map((o) => o.no);
  s.eq('the sample: it takes 5 orders, 4 open; Run full roll-to-roll membrane production delivers 2 of them', [Object.values(s.c.D.orders.orders).filter((o) => o.salesObjectiveId === BD1).length, open(BD1).length, open('OBJ-FC-2026Q4-01').every((n) => open(BD1).indexOf(n) >= 0)], [5, 4, true]);
  s.eq('an order one objective takes and another delivers counts once', s.ns.PTG.openOrders(s.c.D, [BD1, 'OBJ-FC-2026Q4-01']), 4);
  go('Overview');
  s.click('Open details for ' + BD1N);
  s.ok(s.vals.pov.detail.hasApp && s.has('Open in Sales'), 'committed: its details open it in Sales');
  s.c.closeAllSheets(); s.render();
  go('Gantt');
  s.eq('committed: the Gantt opens it and its work in Sales', BD1ROWS.map((k) => { s.click(grow(k).hit.label); const h = s.vals.pgt.pop.hasHandoff; s.click('Close details'); return h; }), BD1ROWS.map(() => true));
  go('Structure');
  const items = menuItems(BD1N);
  s.ok(items.indexOf('Make tentative…') >= 0 && items.indexOf('Open in Sales') >= 0, 'committed: Make tentative…, and Open in Sales');
  menu('Utility pilot program', 'Make tentative…');
  s.expect('Its 2 objectives leave Business Development’s score: ' + fmt(divScore('DIV-BD', [])) + ' now, no score without them.');
  s.c.closeAllSheets(); s.render();
  const before = divScore('DIV-BD', []), after = divScore('DIV-BD', [BD1]);
  menu(BD1N, 'Make tentative…');
  s.eq('the sheet', [sheetKind(), s.vals.ptg.mark.title, s.vals.ptg.mark.sub], ['ptg.mark', 'Make tentative', BD1N]);
  s.eq('what it does', s.vals.ptg.mark.lines.map((x) => [x.t, x.cls]), [
    ['It leaves Business Development’s score: ' + fmt(before) + ' now, ' + fmt(after) + ' without it.', 'note t-warn'],
    ['It leaves Sales until it’s committed: its key results, stage-gates and readings stay in Business Development’s execution document and come back with it.', 'sub'],
    ['4 open orders stay in the Orders app, but Sales won’t list them until it’s committed.', 'note t-warn'],
    ['The Overview lists it under Tentative goals, and this change this quarter. Its history keeps it.', 'sub']
  ]);
  s.type('Rests on', 'customer');
  s.type('Decision expected', '2026-11-20');
  s.type('What decides it', 'Utility board signs the pilot LOI');
  s.type('Why it’s no longer committed', 'Two utilities paused their pilot budgets');
  s.click('Make tentative', { tag: 'button' });
  s.eq('toast', lastToast(), 'Made tentative. ' + BD1N + ' is outside every score until committed.');
  const r = P().commitState[P().commitState.length - 1];
  s.eq('its own record', [r.id, r.kind, r.itemId, r.status, r.act, r.basis, r.decideBy, r.decides, r.note], ['CMT-' + BD1 + '-1', 'objective', BD1, 'tentative', 'made', 'customer', D('2026-11-20'), 'Utility board signs the pilot LOI', 'Two utilities paused their pilot budgets']);
  const c = RD.commitOf(P(), 'objective', BD1);
  s.eq('the engine: tentative on its own, its initiative committed', [c.status, c.inherited, RD.commitOf(P(), 'initiative', 'INIT-BD-01').status, RD.commitOf(P(), 'objective', 'OBJ-BD-2027Q1-01').status], ['tentative', false, 'committed', 'committed']);
  const sr = srow(BD1);
  s.eq('Structure: status, tag and decision', [sr.stWord, sr.hasTent, sr.tentTag, sr.decText, sr.decCls], ['Tentative', true, 'Tentative', 'Decide by Nov 20', 'ptg-dec']);
  s.ok(rowText(BD1).indexOf(BD1N + ' ' + BD1 + ' Tentative') >= 0, 'the row reads its tag');
  const mi = menuItems(BD1N);
  s.ok(mi.indexOf('Commit as a real goal…') >= 0 && mi.indexOf('Drop…') >= 0 && mi.indexOf('Make tentative…') < 0, 'its menu: Commit and Drop');
  s.ok(mi.indexOf('Open in Sales') < 0, 'and no way into Sales');
  s.eq('its initiative stays committed', [srow('INIT-BD-01').stWord !== 'Tentative', srow('INIT-BD-01').hasTent], [true, false]);
  menu('Utility pilot program', 'Make tentative…');
  s.expect('Its 1 objective leaves Business Development’s score: ' + fmt(divScore('DIV-BD', [BD1])) + ' now, no score without it.');
  s.c.closeAllSheets(); s.render();
  s.eq('header note', s.vals.pst.h.tentNote, '1 tentative goal, kept out of scores and slip alerts');
  s.click(BD1N);   // its name shows its lineage
  s.eq('lineage: no Open in Sales', [sheetKind(), s.vals.ped.lineage.title, s.vals.ped.lineage.isObj, s.has('Open in Sales')], ['ped.lineage', BD1N, false, false]);
  s.c.closeAllSheets(); s.render();
  menu(BD1N, 'Edit');
  const ed = s.vals.ptg.ed;
  s.eq('the editor', [ed.isTent, ed.canAct, ed.fields.basis, ed.fields.decides, s.vals.ped.edit.isObjEdit], [true, true, 'customer', 'Utility board signs the pilot LOI', false]);
  s.expect('Planned here like any objective, but out of Sales and outside division, unit and company scores and slip alerts until you commit it.');
  s.ok(!s.has('Open in Sales'), 'the editor: no Open in Sales');
  s.c.closeAllSheets(); s.render();
  s.clean('objective tentative');
});

s.step('the objective in the grouped list, the Overview and the Gantt', () => {
  s.click('Custom', { within: 'Group by' });
  const g = s.vals.pst.g.rows.find((x) => x.isObj && x.id === BD1);
  s.eq('grouped list: its tag, no Open in Sales', [g.hasTent, g.tentText, g.tentCls, g.tentTitle, g.hasOpen], [true, 'Tentative', 'tag tent', 'Tentative: not in Sales or any score', false]);
  const other = s.vals.pst.g.rows.find((x) => x.isObj && x.id === 'OBJ-BD-2027Q1-01');
  s.eq('its sibling: no tag, Open in Sales', [other.hasTent, other.hasOpen, other.openLabel], [false, true, 'Open in Sales']);
  const grp = s.vals.pst.g.rows.find((x) => x.isGroup && x.label === 'Business Development');
  s.eq('the group: both listed, the score without it', [grp.count, grp.score], ['2 objectives', fmt(divScore('DIV-BD', [BD1]))]);
  s.click('Hierarchy', { within: 'Group by' });
  go('Overview');
  const bd = card('DIV-BD');
  s.eq('Business Development card', [bd.score, bd.hasTent, bd.tent], [fmt(divScore('DIV-BD', [BD1])), true, 'Not in this score: 1 tentative objective']);
  const row = s.vals.ptg.ov.rows.find((x) => x.id === BD1);
  s.eq('the panel', [row.kindWord, row.where, row.basis, row.decides, row.decDay, row.adds, row.addsSub], ['Objective', 'Business Development', 'Customer demand', 'Utility board signs the pilot LOI', 'Nov 20', 'An objective of Utility pilot program', 'Q4 2026']);
  s.ok(s.has('Commit ' + BD1N + ' as a real goal', { within: 'tentative-goals' }), 'Commit in the panel');
  s.ok(s.vals.ptg.ov.recent.map((x) => x.t).indexOf('Made tentative Oct 13: ' + BD1N + ' (Two utilities paused their pilot budgets)') >= 0, 'this quarter: made tentative');
  s.ok(JSON.stringify(s.vals.pov.groups).indexOf(BD1N) < 0, 'Active this quarter: not there');
  /* its details, open while another editor commits it and makes it tentative again */
  s.c.openSheet('pov.detail', { type: 'objective', id: BD1 }, {}); s.render();
  s.eq('details: a Tentative badge, no Open in Sales', [s.vals.pov.detail.badges.map((b) => b.text).indexOf('Tentative') >= 0, s.vals.pov.detail.hasApp, s.has('Open in Sales')], [true, false, false]);
  s.c.closeAllSheets(); s.render();
  go('Gantt');
  const gr = grow('objective:' + BD1);
  s.ok(/\btent\b/.test(gr.cls) && /\btent\b/.test(gr.hit.cls), 'hatched');
  s.eq('its own decision pin', gr.shapes.map((x) => x.cls), ['pgt-dec']);
  s.click(gr.hit.label);
  s.eq('details', [popFacts().Tentative, popFacts().Decision], ['Customer demand: Utility board signs the pilot LOI. Outside every score and out of Sales until committed', 'Nov 20']);
  s.ok(s.has('Commit as a real goal', { within: 'gantt-details' }) && s.has('Drop', { within: 'gantt-details' }), 'Commit and Drop in its details');
  s.ok(!s.vals.pgt.pop.hasHandoff && !s.has('Open in Sales', { within: 'gantt-details' }), 'no Open in Sales');
  s.click('Close details');
  s.eq('nor from its stage-gates, key results or board', BD1ROWS.slice(1).map((k) => { s.click(grow(k).hit.label); const h = s.vals.pgt.pop.hasHandoff; s.click('Close details'); return h; }), [false, false, false]);
  s.eq('the chip counts it', s.vals.pgt.tentLabel, '1 tentative');
  s.clean('objective views');
});

s.step('Commit the objective, shifting it a quarter later: back in Sales', () => {
  go('Overview');
  s.click('Commit ' + BD1N + ' as a real goal');
  const c = s.vals.ptg.commit;
  s.eq('the sheet', [c.title, c.hasMs, /^Keep the planned dates, /.test(c.keepLabel), c.shiftLabel], ['Commit objective as a real goal', false, true, 'Shift it to start on']);
  s.expect('Business Development’s score goes from ' + fmt(divScore('DIV-BD', [BD1])) + ' to ' + fmt(divScore('DIV-BD', [])) + ' with it.');
  s.expect('It shows in Sales, with its key results and stage-gates.');
  s.check('Shift it to start on', true);
  s.type('Shift it to start on', '2027-01-04', { tag: 'input', nth: 1 });
  s.eq('the preview', s.vals.ptg.commit.shiftNote, 'Moves it later by 95 days: Jan 4, 2027 to Mar 23, 2027. Its quarter moves to Q1 2027.');
  s.type('What decided it', 'Pilot LOI signed');
  const was = [byId('objectives', BD1).plannedStart, byId('objectives', BD1).plannedEnd];
  s.click('Commit objective');
  s.eq('toast', lastToast(), 'Committed. ' + BD1N + ' now counts toward Business Development’s score.');
  const o = byId('objectives', BD1);
  s.eq('moved, its quarter with it', [o.plannedStart - was[0], o.plannedEnd - was[1], o.quarter], [95, 95, '2027Q1']);
  s.eq('its record', P().commitState.slice(-1).map((r) => [r.id, r.itemId, r.status, r.act, r.note]), [['CMT-' + BD1 + '-2', BD1, 'committed', 'committed', 'Pilot LOI signed']]);
  s.eq('the engine', RD.commitOf(P(), 'objective', BD1).status, 'committed');
  s.eq('Business Development counts it again', [card('DIV-BD').score, card('DIV-BD').hasTent], [fmt(divScore('DIV-BD', [])), false]);
  go('Structure');
  s.ok(menuItems(BD1N).indexOf('Open in Sales') >= 0, 'Open in Sales again');
  s.click(BD1N);
  s.eq('and in its lineage', [s.vals.ped.lineage.title, s.vals.ped.lineage.isObj, s.has('Open in Sales')], [BD1N, true, true]);
  s.c.closeAllSheets(); s.render();
  s.clean('objective commit');
});

s.step('Commit an initiative, keeping one objective tentative; drop it, reopen it, commit it', () => {
  menu('Stack cost-down', 'Make tentative…');
  s.expect('Its 1 objective leaves Electrolyzer’s score. It has no score yet, so Electrolyzer stays at ' + fmt(divScore('DIV-EL', [])) + '.');
  s.expect('Its 1 objective leaves Execution until it’s committed: its key results, stage-gates and readings stay in Electrolyzer’s execution document and come back with it.');
  s.type('Rests on', 'grant');
  s.type('What decides it', 'ARPA-E award');
  s.type('Why it’s no longer committed', 'Cost-down rides on the ARPA-E award now');
  s.click('Make tentative', { tag: 'button' });
  menu('Stack cost-down', 'Commit as a real goal…');
  s.check('~Cut stack cost 18%', false, { within: 'Objectives and milestones that commit with it' });
  s.expect('Cut stack cost 18% stays tentative, resting on the same decision.');
  s.expect('It counts toward Electrolyzer’s score and the company’s once it has committed objectives.');
  s.ok(!s.see('show in Execution'), 'no objective to show in Execution');
  s.click('Commit initiative');
  const tail = P().commitState.slice(-2);
  s.eq('records: the initiative, and its objective kept on the same decision', tail.map((r) => [r.kind, r.itemId, r.status, r.act, r.basis || '', r.decides || '', r.note]), [
    ['initiative', 'INIT-EL-02', 'committed', 'committed', '', '', ''],
    ['objective', 'OBJ-EL-2027Q1-01', 'tentative', 'kept', 'grant', 'ARPA-E award', 'When Stack cost-down was committed']
  ]);
  s.eq('the engine', [RD.commitOf(P(), 'initiative', 'INIT-EL-02').status, RD.commitOf(P(), 'objective', 'OBJ-EL-2027Q1-01').status, RD.commitOf(P(), 'objective', 'OBJ-EL-2027Q1-01').inherited], ['committed', 'tentative', false]);
  go('Overview');
  const row = s.vals.ptg.ov.rows.find((x) => x.id === 'OBJ-EL-2027Q1-01');
  s.eq('the panel: the objective on its own', [row.kindWord, row.adds, row.addsSub, row.basis], ['Objective', 'An objective of Stack cost-down', 'Q1 2027', 'Grant application']);
  s.eq('Electrolyzer card', card('DIV-EL').tent, 'Not in this score: 1 tentative objective');
  s.click('Drop Cut stack cost 18%');
  const d = s.vals.ptg.drop;
  s.eq('the drop sheet', [d.title, d.hasObjs, d.hasMs, d.lines.map((x) => x.t)], ['Drop objective', false, false, [
    'It leaves the Gantt and the Overview’s tentative goals. Show dropped on the Gantt brings it back.',
    'Structure keeps it, marked dropped, with its history. Reopen it as tentative if it comes back.',
    'It stays out of Execution; its key results and stage-gates stay in Electrolyzer’s execution document.'
  ]]);
  s.type('What happened', 'Not selected for award');
  s.click('Drop objective');
  s.eq('toast', lastToast(), 'Dropped. Cut stack cost 18% stays on record.');
  s.eq('the engine', RD.commitOf(P(), 'objective', 'OBJ-EL-2027Q1-01').status, 'dropped');
  go('Structure');
  const sr = srow('OBJ-EL-2027Q1-01');
  s.eq('Structure: dimmed, says what happened', [sr.stWord, / pst-dim/.test(sr.cls), sr.decText], ['Dropped', true, 'Oct 13: Not selected for award']);
  s.click('Custom', { within: 'Group by' });
  const g = s.vals.pst.g.rows.find((x) => x.isObj && x.id === 'OBJ-EL-2027Q1-01');
  s.eq('grouped list: Dropped', [g.tentText, g.tentCls, g.hasOpen], ['Dropped', 'tag dropped', false]);
  s.click('Hierarchy', { within: 'Group by' });
  menu('Cut stack cost 18%', 'Edit');
  s.expect('Dropped Oct 13, 2026: Not selected for award. Kept on record, outside every score and out of Execution and off the Gantt.');
  s.c.closeAllSheets(); s.render();
  menu('Cut stack cost 18%', 'Reopen as tentative…');
  s.expect('It comes back on the Gantt and the Overview’s tentative goals, outside every score and out of Execution until committed.');
  s.click('Reopen as tentative', { tag: 'button' });
  s.eq('reopened', RD.commitOf(P(), 'objective', 'OBJ-EL-2027Q1-01').status, 'tentative');
  menu('Cut stack cost 18%', 'Edit');
  s.eq('the history tells it all', s.vals.ptg.ed.history, 'Kept tentative Oct 13, 2026, Corey (grant application): When Stack cost-down was committed. Dropped Oct 13, 2026, Corey: Not selected for award. Reopened as tentative Oct 13, 2026, Corey (grant application).');
  s.click('Commit as a real goal…', { within: 'commitment' });
  s.click('Commit objective');
  s.eq('committed', [RD.commitOf(P(), 'objective', 'OBJ-EL-2027Q1-01').status, sheetKind()], ['committed', '']);
  s.eq('no tentative goals left', s.vals.pst.h.hasTentNote, false);
  s.clean('objective kept, dropped, reopened');
});

s.step('a new objective added as tentative, then deleted with its records', () => {
  menu('Utility pilot program', 'Add objective');
  s.eq('new: Committed by default', s.vals.ptg.ed.segs.map((x) => x.label + ':' + x.on), ['Committed:true', 'Tentative:false']);
  s.click('Tentative', { tag: 'button', within: 'commitment' });
  s.expect('Planned here like any objective, but out of Sales and outside division, unit and company scores and slip alerts until you commit it.');
  s.type('Statement', 'Sign a hydrogen-hub offtake LOI', { within: 'Editor' });
  s.type('Rests on', 'customer', { within: 'commitment' });
  s.type('What decides it', 'Hub consortium picks its offtaker', { within: 'commitment' });
  s.click('Add objective');
  const o = P().objectives.find((x) => x.statement === 'Sign a hydrogen-hub offtake LOI');
  const r = P().commitState[P().commitState.length - 1];
  s.eq('added with its record', [!!o, r.kind, r.itemId, r.status, r.act, r.basis, r.decides], [true, 'objective', o && o.id, 'tentative', 'added', 'customer', 'Hub consortium picks its offtaker']);
  s.eq('Structure', [srow(o.id).stWord, srow(o.id).hasTent], ['Tentative', true]);
  menu('Sign a hydrogen-hub offtake LOI', 'Commit as a real goal…');
  s.expect('It joins Business Development’s score once it is scored. No score yet, so Business Development stays at ' + fmt(divScore('DIV-BD', [o.id])) + '.');
  s.c.closeAllSheets(); s.render();
  menu('Sign a hydrogen-hub offtake LOI', 'Delete');
  s.click('Delete objective');
  s.eq('gone with its record', [!!byId('objectives', o.id), P().commitState.some((x) => x.itemId === o.id)], [false, false]);
  /* as saved: a Partnerships initiative with one objective, nothing scored yet */
  s.c.mutate((DD) => {
    DD.portfolio.initiatives.push({ id: 'INIT-PT-01', divisionId: 'DIV-PT', name: 'Channel partner program', plannedStart: TODAY, plannedEnd: TODAY + 150, productId: null, modelId: null, order: 1 });
    DD.portfolio.objectives.push({ id: 'OBJ-PT-2027Q1-01', divisionId: 'DIV-PT', initiativeId: 'INIT-PT-01', quarter: '2027Q1', statement: 'Sign two channel partners', owner: [], plannedStart: null, plannedEnd: null, milestoneIds: [], productId: null, modelId: null, order: 1 });
  });
  s.render();
  menu('Sign two channel partners', 'Make tentative…');
  s.expect('It leaves Partnerships’s score. It has no score yet, so Partnerships still has no score.');
  s.type('Why it’s no longer committed', 'Partner terms still open');
  s.click('Make tentative', { tag: 'button' });
  menu('Sign two channel partners', 'Commit as a real goal…');
  s.expect('It joins Partnerships’s score once it is scored. No score yet, so Partnerships still has no score.');
  s.eq('no dates to shift', s.vals.ptg.commit.canShift, false);
  s.click('Commit objective');
  s.eq('committed', RD.commitOf(P(), 'objective', 'OBJ-PT-2027Q1-01').status, 'committed');
  s.clean('new tentative objective');
});

/* ------------------------------------------------------------------ Drop and Reopen */
s.step('Drop: one objective moves, one drops with it, one another editor moved first', () => {
  /* as saved: a second Fuel Cell product, and an objective of Low-humidity durability on its model; a third objective */
  s.c.mutate((DD) => {
    const Q = DD.portfolio;
    Q.products.push({ id: 'PRD-FC-9', divisionId: 'DIV-FC', name: 'Thin membrane', order: 9 });
    Q.models.push({ id: 'MDL-FC-9-1', productId: 'PRD-FC-9', name: 'TM-8', order: 1 });
    Object.assign(Q.initiatives.find((x) => x.id === 'INIT-FC-02'), { modelId: null, productId: null });
    Object.assign(Q.objectives.find((x) => x.id === 'OBJ-FC-2026Q4-02'), { modelId: 'MDL-FC-9-1', productId: null });
    Q.objectives.push({ id: 'OBJ-FC-2026Q4-09', divisionId: 'DIV-FC', initiativeId: 'INIT-FC-02', quarter: '2026Q4', statement: 'Write up the AST findings', owner: [], plannedStart: null, plannedEnd: null, milestoneIds: [], productId: null, modelId: null, order: 9 });
  });
  go('Structure');
  menu('Low-humidity durability', 'Make tentative…');
  s.type('Why it’s no longer committed', 'Waiting on the DOE durability call');
  s.click('Make tentative', { tag: 'button' });
  menu('Low-humidity durability', 'Drop…');
  const d = s.vals.ptg.drop;
  s.eq('the sheet', [sheetKind(), d.title, d.objHead, d.objs.map((o) => o.label)], ['ptg.drop', 'Drop initiative', '3 objectives under it', ['Root-cause AST degradation', 'Show a 20% RH polarization-curve gain', 'Write up the AST findings']]);
  s.eq('choices: drop, or move to a committed initiative of the division', d.objs[0].opts.map((o) => o.label), ['Drops with it', 'Move to Roll-to-roll membrane scale-up']);
  s.type('What happens to Root-cause AST degradation', 'INIT-FC-01');
  s.type('What happens to Write up the AST findings', 'INIT-FC-01');
  s.type('What happened', 'DOE call cancelled');
  byId('objectives', 'OBJ-FC-2026Q4-09').initiativeId = null;   // another editor's change arrives: out of the initiative
  s.c.bump(); s.render();
  s.click('Drop initiative');
  s.eq('toast', lastToast(), 'Dropped. Low-humidity durability stays on record, and 1 objective moved.');
  s.eq('moved, its model cleared to fit the new initiative', [byId('objectives', 'OBJ-FC-2026Q4-02').initiativeId, byId('objectives', 'OBJ-FC-2026Q4-02').modelId], ['INIT-FC-01', null]);
  s.eq('the other editor\'s change kept', byId('objectives', 'OBJ-FC-2026Q4-09').initiativeId, null);
  s.eq('the engine', [RD.commitOf(P(), 'initiative', 'INIT-FC-02').status, RD.commitOf(P(), 'objective', 'OBJ-FC-2026Q4-02').status, RD.commitOf(P(), 'objective', 'OBJ-FC-2026Q4-03').status], ['dropped', 'committed', 'dropped']);
  const r = srow('INIT-FC-02');
  s.eq('Structure: dimmed, says what happened', [r.stWord, r.stCls, / pst-dim/.test(r.cls), r.decText, r.hasTent], ['Dropped', 'st t-drop', true, 'Oct 13: DOE call cancelled', false]);
  const items = menuItems('Low-humidity durability');
  s.ok(items.indexOf('Reopen as tentative…') >= 0 && items.indexOf('Commit as a real goal…') < 0 && items.indexOf('Drop…') < 0, 'only Reopen');
  s.eq('header note', s.vals.pst.h.tentNote, '1 dropped, kept out of scores and slip alerts');
  go('Gantt');
  s.eq('hidden, with a chip', [!!grow('initiative:INIT-FC-02'), s.vals.pgt.droppedLabel, s.vals.pgt.droppedOn], [false, '1 dropped', 'false']);
  s.click('1 dropped');
  s.ok(/\bdropped\b/.test(grow('initiative:INIT-FC-02').hit.cls) && /\bdropped\b/.test(grow('objective:OBJ-FC-2026Q4-03').hit.cls), 'shown on request, dotted');
  s.click('1 dropped');
  go('Overview');
  s.ok(s.vals.ptg.ov.recent.map((x) => x.t).indexOf('Dropped Oct 13: Low-humidity durability (DOE call cancelled)') >= 0, 'this quarter: dropped');
  s.eq('Fuel Cell without the dropped objective', card('DIV-FC').score, fmt(divScore('DIV-FC', ['OBJ-FC-2026Q4-03'])));
  s.clean('drop');
});

s.step('Reopen as tentative', () => {
  go('Structure');
  menu('Low-humidity durability', 'Reopen as tentative…');
  s.eq('the sheet', [s.vals.ptg.mark.title, s.vals.ptg.mark.whyLabel, s.vals.ptg.mark.fields.basis], ['Reopen as tentative', 'What changed', 'grant']);
  s.click('Reopen as tentative', { tag: 'button' });
  s.eq('no reason needed', [sheetKind(), lastToast()], ['', 'Reopened as tentative. Low-humidity durability is outside every score until committed.']);
  s.eq('record', [P().commitState[P().commitState.length - 1].act, RD.commitOf(P(), 'objective', 'OBJ-FC-2026Q4-03').status], ['reopened', 'tentative']);
  s.eq('Structure', srow('INIT-FC-02').stWord, 'Tentative');
  menu('Low-humidity durability', 'Edit');
  s.eq('the history tells it all', s.vals.ptg.ed.history, 'Made tentative Oct 13, 2026, Corey (grant application): Waiting on the DOE durability call. Dropped Oct 13, 2026, Corey: DOE call cancelled. Reopened as tentative Oct 13, 2026, Corey (grant application).');
  s.c.closeAllSheets(); s.render();
  s.clean('reopen');
});

/* ------------------------------------------------------------------ a lead: view only */
s.step('a lead sees tentative goals but cannot change them', () => {
  s.click('Settings'); s.type('Signed in as', 'toru@celadyne.com'); s.c.closeAllSheets(); s.render();
  s.eq('locked', s.c.ctx.ro, true);
  go('Overview');
  s.eq('the panel, without actions', [s.vals.ptg.ov.rows.map((g) => g.name), s.vals.ptg.ov.rows.every((g) => !g.canAct)], [['Low-humidity durability'], true]);
  s.ok(!s.has('Commit Low-humidity durability as a real goal') && !s.has('Drop Low-humidity durability'), 'no Commit or Drop buttons');
  go('Structure');
  const items = menuItems('Low-humidity durability');
  s.ok(['Make tentative…', 'Commit as a real goal…', 'Drop…', 'Reopen as tentative…'].every((x) => items.indexOf(x) < 0), 'no commitment items in the menu');
  const before = JSON.stringify(P());
  s.ns.PTG.openCommit(s.c, s.c.ctx, 'initiative', 'INIT-FC-02'); s.render();
  s.ns.PTG.openDrop(s.c, s.c.ctx, 'initiative', 'INIT-FC-02'); s.render();
  s.ns.PTG.openMark(s.c, s.c.ctx, 'initiative', 'INIT-EL-01'); s.render();
  s.eq('every sheet refused', s.c.sheet(), null);
  s.eq('nothing changed', JSON.stringify(P()), before);
  go('Gantt');
  s.click(grow('initiative:INIT-FC-02').hit.label);
  s.ok(!s.has('Commit as a real goal', { within: 'gantt-details' }) && !s.has('Drop', { within: 'gantt-details' }), 'no Commit or Drop in the details');
  s.eq('it still says what it rests on', popFacts().Tentative, 'Grant application. Outside every score until committed');
  s.click('Close details');
  s.click('Settings'); s.type('Signed in as', 'corey@celadyne.com'); s.c.closeAllSheets(); s.render();
  s.clean('lead');
});

/* ------------------------------------------------------------------ delete */
s.step('deleting a goal deletes its records, and nothing else', () => {
  go('Structure');
  const m = P().milestones.find((x) => x.name === 'Third press line running');
  const mine = P().commitState.filter((r) => r.itemId === m.id).length;
  const others = P().commitState.filter((r) => r.itemId !== m.id).map((r) => r.id);
  menu('Third press line running', 'Delete');
  s.click('Delete milestone');
  s.eq('gone with its records', [mine, !!byId('milestones', m.id), P().commitState.map((r) => r.id)], [2, false, others]);
  s.clean('delete');
});

done();

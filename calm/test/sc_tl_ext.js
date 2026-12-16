/* Export timeline and external milestones on Planning's board (December 15, 2026; claude/timeline-export-external-milestones.md,
   decided all A), clicking the real controls on the sample (Tuesday October 13, 2026).
   Export timeline: an initiative's details offer it after Show lineage (X-1 A: view-only people too, not in present
   mode); it opens Export image for that initiative alone; its dates are its whole timeline (X-2 A, kept with the other
   choices) or the Gantt's timeframe; the whole timeline lifts the Timeframe, the Quarter filter and Active only (X-3 A);
   a general image gives each objective its own row (X-4 A).
   External milestones: Edit milestone's External tick and partner (E-1 A); the Gantt's mark inside a second outline,
   its label's diamond ringed, a legend line (E-2 A); its details, card, the Milestones tab, Structure and both images
   (E-3 A); an objective's Starts after milestones, which moves its projected end, and the details that say so (E-4 A).
   The sample has no external milestone: this suite marks its own.
     node test/sc_tl_ext.js out/Plan-A.dc.html */
const { Sim, done, textOf } = require('./dc');

const file = process.argv[2] || 'out/Plan-A.dc.html';
const DAY = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
let STORE = {};
const useStore = () => { global.window.localStorage = { getItem: (k) => (k in STORE ? STORE[k] : null), setItem: (k, v) => { STORE[k] = String(v); }, removeItem: (k) => { delete STORE[k]; } }; };
let s = new Sim(file);
useStore();
console.log('board:', file);

const DLG = () => s.vals.pex.dlg;
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const svgOf = () => decodeURIComponent(String(DLG().src).replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
const unesc = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
const svgTexts = () => [...svgOf().matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], t: unesc(m[3]) }));
const svgJoined = () => svgTexts().map((x) => x.t).join(' ');
const yOf = (t) => { const hit = svgTexts().find((x) => x.t === t || x.t.indexOf(t) === 0); return hit ? hit.y : null; };
const pressed = (group) => s.all((el) => el.tag === 'button' && el.attrs['aria-pressed'] === 'true', { within: group }).map((el) => textOf(el));
const stored = (who) => { try { return (JSON.parse(STORE.rd_gantt_export || '{}') || {})[who] || null; } catch (e) { return null; } };
const IN = { within: 'Editor' };
const goGantt = () => s.click('Gantt', { tag: 'button', within: 'Views' });
const close = () => s.click('key:ui.close', IN);
const rows = () => s.vals.pgt.rows;
const row = (k) => rows().find((r) => r.key === k) || null;
const hitEl = (k) => s.find((el) => el.tag === 'button' && !!el.on.onClick && /pgt-(bar|mk|gbar|kbspan)/.test(el.attrs.class || ''), { within: k });
const pop = () => s.vals.pgt.pop;
const popFacts = () => { const p = pop(); const o = {}; (p ? p.facts : []).forEach((f) => { o[f.k] = f.v; }); return o; };
const popActs = () => (pop() ? pop().acts : []).map((a) => a.label);
const details = (k) => { s.fire(hitEl(k), 'onClick'); };
const P = () => s.c.D.portfolio;
const msOf = (id) => P().milestones.find((m) => m.id === id);
const objOf = (id) => P().objectives.find((o) => o.id === id);
const expand = () => s.click('Expand all', { tag: 'button' });
function standIns() {
  const sync = (v) => ({ then(ok) { if (ok) ok(v); return this; }, catch() { return this; } });
  s.ns.PEX.pngBlob = () => sync(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
}
standIns();
/* three external milestones, as Kestrel Metals, Apex Test Systems and Ridgeline Utility would deliver them; the
   component lock feeds the plates, the cost-down waits on them, and the 20% RH work waits on the rig */
function mark() {
  s.c.mutate((D) => {
    const PP = D.portfolio;
    PP.milestones.push({ id: 'MS-EL-02-X1', initiativeId: 'INIT-EL-02', name: 'Second-source bipolar plates delivered', plannedDate: DAY('2027-01-15'), completedDate: null, trl: null, mrl: null, order: 2, external: true, partner: 'Kestrel Metals' });
    PP.milestones.push({ id: 'MS-FC-02-X1', initiativeId: 'INIT-FC-02', name: 'Humidity test rig delivered', plannedDate: DAY('2026-10-09'), completedDate: DAY('2026-10-09'), trl: null, mrl: null, order: 1, external: true, partner: 'Apex Test Systems' });
    PP.milestones.push({ id: 'MS-BD-01-X1', initiativeId: 'INIT-BD-01', name: 'Interconnection approval', plannedDate: DAY('2026-12-04'), completedDate: null, trl: null, mrl: null, order: 2, external: true, partner: 'Ridgeline Utility' });
    PP.objectives.find((o) => o.id === 'OBJ-EL-2026Q4-02').milestoneIds.push('MS-EL-02-X1');
    PP.objectives.find((o) => o.id === 'OBJ-EL-2027Q1-01').waitsFor = ['MS-EL-02-X1'];
    PP.objectives.find((o) => o.id === 'OBJ-FC-2026Q4-03').waitsFor = ['MS-FC-02-X1'];
  });
}

/* ================================================================== Export timeline */
s.step('an initiative’s details offer Export timeline after Show lineage; it opens Export image for it alone, writing nothing', () => {
  goGantt();
  s.click('Timeframe', { tag: 'button' });   // Q4 2026, the current quarter
  s.eq('the Gantt shows Q4 2026', s.c.state.pg_timeframe, true);
  details('initiative:INIT-FC-01');
  const acts = popActs();
  s.eq('its last two actions', acts.slice(-2), ['Show lineage', 'Export timeline']);
  const a = pop().acts.find((x) => x.label === 'Export timeline');
  s.eq('quiet, with its own help', [a.cls, a.help], ['btn sm q', 'pgt.popExport']);
  const v0 = s.c.D.version;
  s.click('Export timeline', { tag: 'button' });
  s.eq('the dialog, for the initiative', [sheetKind(), s.c.sheet().data.init, DLG().title], ['pex.dlg', 'INIT-FC-01', 'Export timeline']);
  s.eq('what it holds', DLG().scope, 'Only “Roll-to-roll membrane scale-up”: its objectives, their work and its milestones. The Gantt’s Status filter and its paused and tentative settings still apply.');
  s.eq('the initiative stands in for the divisions, products and models', [DLG().isInit, DLG().cov.has, s.has('Divisions, products and models')], [true, false, false]);
  s.eq('nothing written', [s.c.D.version, STORE.rd_gantt_export], [v0, undefined]);
  s.clean('open');
});

s.step('its whole timeline first (X-2 A): July 2026 to March 2027, past the Gantt’s Q4 2026, every objective a row (X-4 A)', () => {
  const I = DLG().init;
  s.eq('what it covers', [I.name, I.where], ['Roll-to-roll membrane scale-up', 'An initiative in Fuel Cell, planned Jul 2026 to Mar 2027.']);
  s.eq('its dates', pressed('Dates'), ['Its whole timeline']);
  s.eq('what they hold', I.hint, 'Jul 2026 to Mar 2027: all of it, 3 objectives and 2 milestones. The Gantt’s Timeframe, Quarter filter and Active only don’t apply.');
  s.eq('its words', [DLG().titleV, DLG().titlePh, DLG().subPh, DLG().file], ['', 'Roll-to-roll membrane scale-up', 'Fuel Cell, its whole timeline, as of October 13, 2026', 'roll-to-roll-membrane-scale-up-2026-10-13.png']);
  const t = svgJoined();
  s.ok(t.indexOf('Roll-to-roll membrane scale-up') >= 0 && t.indexOf('Fuel Cell, its whole timeline, as of October 13, 2026') >= 0, 'titled and subtitled');
  ['Qualify HP6-12 at 80 °C', 'Scale coated MEA to 300 cm²', 'Pilot line ready for customer audit', 'First 300 cm² MEA shipped', 'Q3 2026', 'Q1 2027'].forEach((w) => s.ok(t.indexOf(w) >= 0, 'in the image: ' + w));
  ['Tera component lock', 'Low-humidity durability', 'Utility pilot program', 'Root-cause AST degradation', 'Q2 2027'].forEach((w) => s.ok(t.indexOf(w) < 0, 'not in the image: ' + w));
  const y = ['Qualify HP6-12 at 80 °C', 'Run full roll-to-roll', 'Scale coated MEA to 300 cm²'].map(yOf);
  s.ok(y.every((v) => v != null) && y[0] < y[1] && y[1] < y[2], 'one objective a row, in date order: ' + JSON.stringify(y));
  s.clean('whole');
});

s.step('the Gantt’s timeframe: Q4 2026 alone, as the Gantt shows it; the choice is kept with the other choices', () => {
  s.click('key:pex.initDates=The Gantt’s timeframe', IN);
  s.eq('its dates', pressed('Dates'), ['The Gantt’s timeframe']);
  s.eq('what they hold', DLG().init.hint, 'Q4 2026, as the Gantt shows it: 1 of its 3 objectives and 1 of its 2 milestones.');
  s.eq('the line under the title', DLG().subPh, 'Fuel Cell, Q4 2026, as of October 13, 2026');
  const t = svgJoined();
  ['Run full roll-to-roll', 'Pilot line ready for customer audit', 'Q4 2026'].forEach((w) => s.ok(t.indexOf(w) >= 0, 'in the image: ' + w));
  ['Qualify HP6-12 at 80 °C', 'Scale coated MEA to 300 cm²', 'First 300 cm² MEA shipped', 'Q3 2026', 'Q1 2027'].forEach((w) => s.ok(t.indexOf(w) < 0, 'not in the image: ' + w));
  s.eq('kept in this browser', stored('corey@celadyne.com').initDates, 'gantt');
  s.clean('gantt');
});

s.step('a title of its own lasts the session, per audience; the technical image is the initiative’s full Gantt', () => {
  s.type('Title', 'Roll-to-roll: the plan', IN);
  s.eq('typed', [DLG().titleV, DLG().file], ['Roll-to-roll: the plan', 'roll-to-roll-the-plan-2026-10-13.png']);
  s.ok(svgJoined().indexOf('Roll-to-roll: the plan') >= 0, 'in the image');
  s.eq('not kept for the full plan', s.ns.PEX.opts(s.c).general.title, 'R&D roadmap');
  s.click('key:pex.initDates=Its whole timeline', IN);
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('technical: its own title', [DLG().titleV, DLG().titlePh, DLG().subPh], ['', 'Roll-to-roll membrane scale-up, full Gantt', 'As of October 13, 2026. Fuel Cell, its whole timeline.']);
  const t = svgJoined();
  ['Roll-to-roll membrane scale-up', 'Qualify HP6-12 at 80 °C', 'Scale coated MEA to 300 cm²', 'Pilot line ready for customer audit'].forEach((w) => s.ok(t.indexOf(w) >= 0, 'technical, in the image: ' + w));
  ['Tera component lock', 'Low-humidity durability', 'Utility pilot program'].forEach((w) => s.ok(t.indexOf(w) < 0, 'technical, not in the image: ' + w));
  s.type('Title', 'Roll-to-roll, every row', IN);
  s.eq('technical: typed', DLG().titleV, 'Roll-to-roll, every row');
  s.click('key:pex.aud=~General audience', IN);
  s.eq('back to general: the title typed for it', DLG().titleV, 'Roll-to-roll: the plan');
  close();
  s.eq('closed', sheetKind(), '');
  s.clean('words');
});

s.step('the whole timeline lifts the Quarter filter and Active only (X-3 A); the Gantt’s timeframe keeps them', () => {
  s.type('Quarter', '2026Q4');
  s.click('Active only', { tag: 'button' });
  details('initiative:INIT-FC-01');
  s.click('Export timeline', { tag: 'button' });
  s.eq('whole, the filters lifted', DLG().init.hint, 'Jul 2026 to Mar 2027: all of it, 3 objectives and 2 milestones. The Gantt’s Timeframe, Quarter filter and Active only don’t apply.');
  s.ok(svgJoined().indexOf('Qualify HP6-12 at 80 °C') >= 0, 'the closed Q3 objective is in');
  s.eq('nor does the line under the title name them', DLG().subPh, 'Fuel Cell, its whole timeline, as of October 13, 2026');
  s.click('key:pex.initDates=The Gantt’s timeframe', IN);
  s.eq('the Gantt’s timeframe keeps them', DLG().init.hint, 'Q4 2026, as the Gantt shows it: 1 of its 3 objectives and 1 of its 2 milestones.');
  s.eq('and says so', DLG().subPh, 'Fuel Cell, Q4 2026 objectives, Q4 2026, active work only, as of October 13, 2026');
  close();
  s.type('Quarter', '');
  s.click('Active only', { tag: 'button' });
  s.click('Timeframe', { tag: 'button' });   // off
  details('initiative:INIT-FC-01');
  s.click('Export timeline', { tag: 'button' });
  s.eq('the Timeframe off: the Gantt shows it all', DLG().init.hint, 'As the Gantt shows it (its Timeframe is off): all of it, 3 objectives and 2 milestones.');
  close();
  s.clean('filters');
});

s.step('Export image itself is as it was: the whole plan, packed lanes, no initiative', () => {
  s.click('Export image', { tag: 'button' });
  s.eq('Export image', [DLG().title, DLG().isInit, DLG().cov.has, s.c.sheet().data.init], ['Export image', false, true, undefined]);
  const t = svgJoined();
  ['Tera component lock', 'Utility pilot program', 'Roll-to-roll membrane scale-up'].forEach((w) => s.ok(t.indexOf(w) >= 0, 'the whole plan: ' + w));
  s.eq('a lane packs its objectives side by side', yOf('Qualify HP6-12 at 80 °C') === yOf('Scale coated MEA to 300 cm²'), true);
  close();
  s.clean('export image');
});

s.step('view-only people get it; present mode hides it', () => {
  s = new Sim(file);   // a new visit, as Priya
  useStore(); standIns();
  s.click('Settings');
  s.type('Signed in as', 'priya@celadyne.com');
  s.ok(s.c.isRo(), 'Priya only views the plan');
  goGantt();
  details('initiative:INIT-FC-01');
  s.eq('view only: lineage and Export timeline, no edits', popActs(), ['Show lineage', 'Export timeline']);
  s.click('Export timeline', { tag: 'button' });
  s.eq('her dialog: the default, its whole timeline', [DLG().title, pressed('Dates')], ['Export timeline', ['Its whole timeline']]);
  close();
  s.click('Settings');
  s.type('Signed in as', 'corey@celadyne.com');
  s.ok(!s.c.isRo(), 'Corey again');
  s.click('Settings');
  s.check('Present mode', true);
  s.c.setState({ pg_sel: 'initiative:INIT-FC-01', menu: 'pgt.pop' });
  s.render();
  s.ok(popActs().indexOf('Export timeline') < 0 && popActs().indexOf('Show lineage') >= 0, 'present mode: no Export timeline');
  s.click('Exit present mode');
  s.clean('people');
});

/* ================================================================== External milestones */
s.step('Edit milestone: External, with the partner’s name once ticked (E-1 A)', () => {
  goGantt();
  s.eq('none in the sample: no legend line', [s.vals.pgt.hasExt, s.see('External milestone: a partner delivers it')], [false, false]);
  s.ns.PGT.ped.edit(s.c, s.c.ctx, 'milestone', 'MS-BD-01-01');
  s.render();
  s.ok(s.has('~Delivered by an external partner'), 'the tick');
  s.ok(!s.has('Partner', { tag: 'label' }), 'no partner field until ticked');
  s.check('~Delivered by an external partner', true, IN);
  s.ok(s.has('Partner', { tag: 'label' }), 'the partner field');
  s.type('Partner', '  Ridgeline Utility ', IN);
  s.click('Save milestone', { tag: 'button' });
  s.eq('saved', [msOf('MS-BD-01-01').external, msOf('MS-BD-01-01').partner], [true, 'Ridgeline Utility']);
  s.ns.PGT.ped.edit(s.c, s.c.ctx, 'milestone', 'MS-BD-01-01');
  s.render();
  s.eq('reopened as saved: ticked, its partner', [s.all((el) => el.tag === 'input' && el.attrs.type === 'checkbox' && !!el.attrs.checked, { within: 'ped-ext' }).length, s.all((el) => el.tag === 'input' && el.attrs.value === 'Ridgeline Utility', IN).length], [1, 1]);
  s.check('~Delivered by an external partner', false, IN);
  s.click('Save milestone', { tag: 'button' });
  s.eq('unticked: no partner either', [msOf('MS-BD-01-01').external, msOf('MS-BD-01-01').partner], [false, null]);
  s.clean('edit milestone');
});

s.step('the Gantt: its mark inside a second outline, its label’s diamond ringed, a legend line (E-2 A)', () => {
  mark();
  goGantt();
  expand();
  const r = row('milestone:MS-EL-02-X1'), rd = row('milestone:MS-FC-02-X1'), rp = row('milestone:MS-FC-01-01');
  s.ok(/\bpgt-mk\b/.test(r.hit.cls) && / ext\b/.test(r.hit.cls), 'its mark: ' + r.hit.cls);
  s.ok(/ ext\b/.test(rd.hit.cls) && /\bpassed\b|\bdone\b/.test(rd.hit.cls), 'a delivered one keeps its fill: ' + rd.hit.cls);
  s.ok(!/ ext\b/.test(rp.hit.cls) && !/ ext\b/.test(rp.dotCls), 'ours is as it was');
  s.ok(/\bdia\b/.test(r.dotCls) && / ext\b/.test(r.dotCls), 'its label’s diamond: ' + r.dotCls);
  s.eq('its title names the partner', r.hit.title, 'Projected Jan 15, 2027. External: Kestrel Metals delivers it');
  s.eq('the legend', [s.vals.pgt.hasExt, s.see('External milestone: a partner delivers it')], [true, true]);
  s.clean('marks');
});

s.step('its details: who delivers it, the work it follows, the work waiting on it; and the objective it holds (E-3, E-4 A)', () => {
  details('milestone:MS-EL-02-X1');
  s.eq('where', pop().where, 'External milestone, Stack cost-down');
  const f = popFacts();
  s.eq('its facts', [f['Delivered by'], f.Planned, f.Follows, f['Waiting on it']], ['Kestrel Metals, outside the team', 'Jan 15, 2027', '“Lock Tera 25-30-R5 components”, ends Nov 20', '“Cut stack cost 18%”']);
  details('objective:OBJ-EL-2027Q1-01');
  const g = popFacts();
  s.eq('the cost-down starts after the plates: 11 days late', [g['Projected end'], g['Starts after']], ['Apr 6, 2027 (+11 days)', '“Second-source bipolar plates delivered”, Kestrel Metals, Jan 15, 2027: 11 days after its planned start']);
  s.eq('said as a warning', pop().facts.find((x) => x.k === 'Starts after').cls, 'tx-warn');
  details('objective:OBJ-FC-2026Q4-03');
  const h = popFacts();
  s.eq('the 20% RH work waits on a rig delivered on time', [h['Starts after'], h['Projected end']], ['“Humidity test rig delivered”, Apex Test Systems, delivered Oct 9', 'Dec 18']);
  details('milestone:MS-FC-01-01');
  s.eq('ours, linked: it follows its objective', [pop().where, popFacts()['Delivered by'], popFacts().Follows], ['Milestone, Roll-to-roll membrane scale-up', undefined, '“Run full roll-to-roll membrane production”, ends Dec 18']);
  s.clean('details');
});

s.step('Edit objective: Starts after milestones (E-4 A); one it waits on isn’t offered to link', () => {
  s.ns.PGT.ped.edit(s.c, s.c.ctx, 'objective', 'OBJ-EL-2026Q4-01');
  s.render();
  const fs2 = s.vals.ped.edit.fields;
  const waits = fs2.find((x) => x.key === 'waitsFor'), links = fs2.find((x) => x.key === 'milestoneIds');
  s.eq('its label and hint', [waits.label, waits.hint], ['Starts after milestones', 'It can’t start before these are in hand: its start, and so its projected end, moves with them.']);
  s.eq('external ones first, saying who', waits.checks.slice(0, 3).map((c) => c.label + ' | ' + c.sub), [
    'Second-source bipolar plates delivered | External, Kestrel Metals, Jan 15, 2027',
    'Humidity test rig delivered | External, Apex Test Systems, delivered Oct 9, 2026',
    'Interconnection approval | External, Ridgeline Utility, Dec 4, 2026']);
  s.ok(waits.checks.every((c) => c.label !== 'Tera design freeze'), 'the milestone it links isn’t offered to wait on');
  s.ok(links.checks.some((c) => c.label === 'Second-source bipolar plates delivered' && /^External, Kestrel Metals, Stack cost-down/.test(c.sub)), 'linking: an external one says so');
  s.check('~Interconnection approval', true, { tag: 'input', within: 'ped-waitsFor' });
  s.ok(s.vals.ped.edit.fields.find((x) => x.key === 'milestoneIds').checks.every((c) => c.label !== 'Interconnection approval'), 'once waited on, not offered to link');
  s.check('~Pilot line ready for customer audit', true, { tag: 'input', within: 'ped-waitsFor' });
  s.check('~Humidity test rig delivered', true, { tag: 'input', within: 'ped-waitsFor' });
  s.click('Save objective', { tag: 'button' });
  s.eq('saved', objOf('OBJ-EL-2026Q4-01').waitsFor, ['MS-BD-01-X1', 'MS-FC-01-01', 'MS-FC-02-X1']);
  details('objective:OBJ-EL-2026Q4-01');
  s.eq('each milestone it starts after, on the day it is in hand: the pilot line’s effective Dec 18, the rig delivered Oct 9', pop().facts.filter((x) => x.k === 'Starts after').map((x) => x.v + ' | ' + x.cls), [
    '“Interconnection approval”, Ridgeline Utility, Dec 4: 64 days after its planned start | tx-warn',
    '“Pilot line ready for customer audit”, Dec 18: 78 days after its planned start | tx-warn',
    '“Humidity test rig delivered”, Apex Test Systems, delivered Oct 9: 8 days after its planned start | tx-warn']);
  const pe = s.ns.PGT.cascade(s.c, s.c.ctx).objectiveProjectedEnd['OBJ-EL-2026Q4-01'], o1 = objOf('OBJ-EL-2026Q4-01');
  s.eq('the latest holds it: it ends 78 days late, or later', [pe - o1.plannedEnd >= 78, popFacts()['Projected end'].indexOf('(+' + (pe - o1.plannedEnd) + ' days)') > 0], [true, true]);
  s.ns.PGT.ped.edit(s.c, s.c.ctx, 'objective', 'OBJ-EL-2026Q4-01');
  s.render();
  s.check('~Interconnection approval', false, { tag: 'input', within: 'ped-waitsFor' });
  s.check('~Pilot line ready for customer audit', false, { tag: 'input', within: 'ped-waitsFor' });
  s.check('~Humidity test rig delivered', false, { tag: 'input', within: 'ped-waitsFor' });
  s.click('Save objective', { tag: 'button' });
  s.eq('unticked', objOf('OBJ-EL-2026Q4-01').waitsFor, []);
  s.clean('edit objective');
});

/* a card as its lines (test/sc_items.js reads them the same way) */
function cardLines(id) {
  const I = s.ns.ITEMS, c = I.card(s.c, 'ms', id, { key: '', page: '', app: s.c.APP });
  const sh = I.shape(c, { kind: 'Milestone' });
  const sg = (l) => l.map((g) => g.t).join('');
  const out = [];
  sh.parts.forEach((p) => {
    if (p.isStatus) out.push('status: ' + p.items.map((x) => x.word).join(', ') + (p.tags.length ? ' [' + p.tags.map((t) => t.t).join('] [') + ']' : ''));
    if (p.isFacts) p.items.forEach((f) => out.push(f.label + ': ' + sg(f.v)));
  });
  return out;
}
s.step('its card, the Milestones tab and Structure (E-3 A)', () => {
  const card = cardLines('MS-EL-02-X1');
  s.ok(card.some((l) => /^status: .*\[External\]/.test(l)), 'the card’s tag: ' + JSON.stringify(card));
  s.ok(card.indexOf('Delivered by: Kestrel Metals, outside the team') >= 0, 'the card names the partner');
  s.ok(cardLines('MS-FC-01-01').every((l) => l.indexOf('Delivered by') < 0 && l.indexOf('External') < 0), 'ours: no tag, no partner');
  s.click('Milestones', { within: 'Views' });
  const mr = s.vals.pms.rows.find((r) => r.isMs && r.id === 'MS-EL-02-X1');
  s.eq('the Milestones tab', [/ ext\b/.test(mr.dotCls), mr.hasExt, mr.extPartner], [true, true, 'Kestrel Metals']);
  s.ok(s.see('Kestrel Metals') && s.see('Apex Test Systems'), 'its partners, under their names');
  const ours = s.vals.pms.rows.find((r) => r.isMs && r.id === 'MS-FC-01-01');
  s.eq('ours', [/ ext\b/.test(ours.dotCls), ours.hasExt], [false, false]);
  s.click('Structure', { within: 'Views' });
  const sr = s.all((el) => el.tag === 'span' && el.attrs.class === 'tag pst-ext');
  s.eq('Structure tags each external one', sr.length, 3);
  s.eq('and rings its diamond', s.all((el) => el.tag === 'span' && /\bped-dmd\b/.test(el.attrs.class || '') && / ext\b/.test(el.attrs.class || '')).length, 3);
  s.clean('elsewhere');
});

s.step('both images: ringed, by its partner, in the key (E-2, E-3 A)', () => {
  goGantt();
  s.click('Export image', { tag: 'button' });
  const svg = svgOf(), t = svgJoined();
  s.ok(t.indexOf('by Kestrel Metals, Jan 15') >= 0 && t.indexOf('by Apex Test Systems, reached Oct 9') >= 0 && t.indexOf('by Ridgeline Utility, Dec 4') >= 0, 'the general image: by its partner');
  s.ok(t.indexOf('External: a partner delivers it') >= 0, 'the general key');
  const rings = (svg.match(/<polygon points="[^"]+" fill="none" stroke="#17202C" stroke-width="1.8" stroke-linejoin="round"\/>/g) || []).length;
  s.eq('three ringed milestones, and one in the key', rings, 4);
  /* a label right of its diamond starts 14 units from its centre, an external one's 19, clear of its outline */
  const dias = [...svg.matchAll(/<polygon points="([-\d.]+),([-\d.]+) [^"]*" fill="[^"]*" stroke="[^"]*" stroke-width="2"/g)].map((m) => ({ x: +m[1], y: +m[2] }));
  const gap = (name) => { const tx = svgTexts().find((x) => x.t === name); const d = dias.filter((q) => q.x < tx.x && Math.abs(q.y - tx.y) < 30).sort((a, b) => b.x - a.x)[0]; return tx.x - d.x; };
  const ratio = gap('Humidity test rig delivered') / gap('Tera design freeze');
  s.ok(Math.abs(ratio - 19 / 14) < 0.03, 'an external label sits clear of its outline: ' + ratio.toFixed(3));
  s.click('key:pex.aud=~Technical audience', IN);
  const t2 = svgJoined(), svg2 = svgOf();
  s.ok(t2.indexOf('External milestone: a partner delivers it') >= 0, 'the technical key');
  ['Kestrel Metals', 'Apex Test Systems', 'Ridgeline Utility'].forEach((w) => s.ok(t2.indexOf(w) >= 0, 'its partner as its owner: ' + w));
  s.ok((svg2.match(/fill="none" stroke="#17202C" stroke-width="1.5" stroke-linejoin="round"\/>/g) || []).length >= 7, 'ringed in its row, on the chart, and in the key');
  s.click('key:pex.aud=~General audience', IN);
  close();
  s.clean('images');
});

done();

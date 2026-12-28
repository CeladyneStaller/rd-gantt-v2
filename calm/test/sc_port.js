/* An objective that follows the Analysis Portal, on the pages (December 23; mods/port, N-6, claude/portal-kpis.md, K-1 to
   K-8 A), clicking the real controls. The cells are made up (portal_cells.js); every number is worked out here from their
   table, not read from the engine. The rules by themselves: portal.js.
     node test/sc_port.js out/Main.dc.html     Execution: setting it up from the key results, the Samples tab in its three
                                               ways, a sample left out, counted again and pinned, a KPI's own samples,
                                               the stage-gates, a locked plan, stopping, who may, the list missing, an
                                               ended objective, what someone else changes meanwhile; fuel cells
                                               or electrolyzers on each line, the units, and what each reads now
                                               (December 26; V-1 to V-3 of claude/portal-connection.md)
     node test/sc_port.js out/Mine-A.dc.html   My Projects: your portal samples, and a KPI's samples in the tree
   Then: every handler site in mods/port the board renders was fired. */
const { Sim, done, textOf } = require('./dc');
const CELLS = require('./portal_cells');
const FILE = process.argv[2] || 'out/Main.dc.html', MINE = /Mine/.test(FILE);
const { M, E, P, OBJ, FC, day, copy, TODAY } = CELLS;
const COREY = 'corey@celadyne.com', TORU = 'toru@celadyne.com';

/* every handler fired, by its template line */
const fired = new Set(), origFire = Sim.prototype.fire, origType = Sim.prototype.type, origCheck = Sim.prototype.check;
const hitOf = (self, q, opts) => self.all(q, opts).filter((e) => e.on.onChange || e.on.onInput || e.on.onClick)[(opts && opts.nth) || 0];
Sim.prototype.fire = function (el, name, extra) { fired.add(name.toLowerCase() + '@' + el.line); return origFire.call(this, el, name, extra); };
Sim.prototype.type = function (q, v, opts) { const el = hitOf(this, q, opts); if (el) fired.add('onchange@' + el.line); return origType.call(this, q, v, opts); };
Sim.prototype.check = function (q, on, opts) { const el = hitOf(this, q, opts); if (el) fired.add('onchange@' + el.line); return origCheck.call(this, q, on, opts); };

/* ---- the arithmetic, by itself: an objective is the mean of its three key results, each the mean of its KPIs' scores,
   a score the share of the target met, 100 at most; shown rounded, never up into a better band */
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, up = (v, t) => Math.min(100, 100 * v / t), down = (v, t) => Math.min(100, 100 * t / v);
const med = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const sd = (l) => { const m = avg(l); return Math.sqrt(l.reduce((a, v) => a + (v - m) * (v - m), 0) / (l.length - 1)); };
const objective = (j, v, r, x, e) => avg([up(j, 0.42), avg([up(v, 0.68), down(r, 75)]), avg([down(x, 1.5), up(e, 50)])]);
const T = {}; CELLS.LR.forEach((r) => { T[r[0].slice(7)] = { j: r[4], v: r[5], r: r[6] == null ? null : Math.round(r[6] * 1e4) / 10, x: r[7], e: r[8] }; });
const IN = ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09', 'LR-SSC-08', 'LR-SSC-07', 'LR-SSC-06', 'LR-SSC-03', 'LR-SSC-01', 'LR-LSC-02', 'LR-LSC-01'];   // the ones that count, newest test first
const have = (l, k) => l.map((n) => T[n][k]).filter((v) => v != null), newest = (k, n) => have(IN, k).slice(0, n);
const bestOf = (l) => objective(Math.max(...have(l, 'j')), Math.max(...have(l, 'v')), Math.min(...have(l, 'r')), Math.min(...have(l, 'x')), Math.max(...have(l, 'e')));
const oneOf = (n) => { const t = T[n]; return objective(t.j, t.v, t.r, t.x, t.e); };
const statOf = () => objective(avg(newest('j', 5)), avg(newest('v', 5)), med(newest('r', 5)), Math.max(...newest('x', 5)), avg(newest('e', 5)));
const R0 = (x) => { const r = Math.round(x); return String(r > x && r >= 100 ? r - 1 : r); };
const f3 = (v) => String(Math.round(v * 1000) / 1000), fig = (v) => String(Number(v.toPrecision(3)));                // as a KPI's row rounds a statistic; to three figures

const J1 = 'KPI-FC-2026Q4-03-1-1', V1 = 'KPI-FC-2026Q4-03-2-1', HFR = 'KPI-FC-2026Q4-03-2-2', X1 = 'KPI-FC-2026Q4-03-3-1', E1 = 'KPI-FC-2026Q4-03-3-2', G1 = 'KPI-FC-2026Q4-03-1-G1', G2J = 'KPI-FC-2026Q4-03-2-G1', G2X = 'KPI-FC-2026Q4-03-2-G2', G3C = 'KPI-FC-2026Q4-03-3-G2';
let s;
const doc = () => s.c.D.docs[FC], rule = () => doc().portal[OBJ], kpi = (id) => doc().kpis.find((k) => k.id === id), gate = (i) => doc().stageGates.find((g) => g.id === 'SG-FC-2026Q4-03-' + i);
const reads = (id) => doc().kpiUpdates.filter((u) => u.kpiId === id && u.src && u.src.follow).map((u) => u.src.sample.slice(7)).sort();
const toasts = () => (s.c.state.toasts || []).map((x) => x.text), said = (t) => s.ok(toasts().some((x) => x.indexOf(t) >= 0), 'said: ' + t + (toasts().some((x) => x.indexOf(t) >= 0) ? '' : ' (not in ' + JSON.stringify(toasts().slice(-3)) + ')'));
const sheet = () => { const t = s.c.sheet(); return t ? t.kind : ''; }, err = () => { const t = s.c.sheet(); return t ? t.err || '' : ''; };
const bump = () => { s.c.D.version = (s.c.D.version || 0) + 1; return s.render(); };
/* a board with the cells beside the sample's own runs, on that objective. o.follow false: nothing follows yet */
function open(o, who) {
  o = o || {};
  s = new Sim(FILE);
  CELLS.carry(s.c.D, o); s.c.D.nowMs += 3600e3;   // eleven in the morning: every cell's analysis is behind it
  if (o.analysis !== undefined) s.c.D.analysis = o.analysis;
  if (o.lock) s.c.D.portfolio.planLock = { on: true, days: 1, since: day('2026-06-01') };   // it starts October 12, so it locks today
  if (o.data) o.data(s.c.D);
  if (o.ready !== false && o.follow !== false && !MINE) { const R = s.ns.RD, em = R.withPortfolio(s.c.D.portfolio, Object.assign({ 'DIV-FC': doc() }, s.c.D.spec)), l = R.portal.samples(s.c.D.analysis), ch = l.length ? R.portal.changes(em, 'DIV-FC', OBJ, l, TODAY) : null; if (ch) R.portal.put(doc(), ch); }
  bump();
  if (who) { s.c.setViewer(who); s.render(); }
  if (!MINE) s.c.setState({ divId: 'DIV-FC', objId: OBJ, tab: o.tab || 'samples', fQuarter: '', fProduct: '', fOwner: '' });
  return s.render();
}
/* the objective's score as the sidebar shows it */
const side = () => { for (const g of s.vals.sh.objGroups) for (const x of g.objs) if (/20% RH/.test(x.name)) return x.right; return null; };
const tab = () => s.vals.port.tab, trows = () => [].concat(...tab().groups.map((g) => g.rows)), rows = () => trows().map((r) => r.name.slice(7)), row = (n) => trows().find((r) => r.name.slice(7) === n);
const nowOf = (r) => r.rn.v + (r.rn.unit ? ' ' + r.rn.unit : ''), under = (r) => (r.reads ? (r.reads.has ? r.reads.chips.map((x) => x.v + ' ' + x.name).join('; ') : r.reads.none) + ' | ' + r.reads.what : null);   // the line under a KPI that follows
const modes = () => tab().modes.map((m) => m.score), mode = () => (tab().modes.find((m) => m.on === 'true') || {}).label;
const within = (n) => ({ within: 'ps:' + CELLS.LR.find((r) => r[0].slice(7) === n)[0] });
const wide = (n) => CELLS.LR.find((r) => r[0].slice(7) === n)[0];
const menu = (n, item) => { s.click('key:port.menu', within(n)); s.click(item, within(n)); };
const krRows = () => { CELLS.KRS.forEach((k) => { if (!s.vals.kr.rows.find((r) => r.id === k[0]).open && !(s.vals.kr.rows.find((r) => r.id === k[0]).kt)) s.click('key:kr.row@' + k[0]); }); return [].concat(...s.vals.kr.rows.map((r) => (r.kt ? r.kt.rows : []))); };
const outNow = () => s.click('Leave it out', { within: '~Leave out ' });
const drawer = () => krRows().map((r) => r.drawer).filter(Boolean)[0] || null;

if (!MINE) {
  /* ================================================================= Execution */
  open({ follow: false, tab: 'krs' });
  s.step('Nothing follows yet: a way in on the key results, and no Samples tab', () => {
    s.clean('key results');
    s.eq('tabs', s.vals.sh.tabs.map((t) => t.id).indexOf('samples'), -1);
    s.ok(s.has('Follow the portal'), 'the button');
    s.ok(!s.vals.port.line, 'and no line about samples');
    s.c.setState({ tab: 'samples' }); s.render();
    s.eq('a link to a tab this objective hasn’t opens the Overview', s.c.ctx.tab, 'overview');
    s.c.setState({ tab: 'krs' }); s.render();
  });
  s.step('The sheet proposes it all: its owners’ samples this quarter, and a portal value for each KPI', () => {
    const v0 = s.c.D.version;
    s.click('Follow the portal');
    s.clean('the sheet');
    const r = s.vals.port.rule;
    s.eq('title', [r.title, r.sub], ['Follow the portal', 'Show a 20% RH polarization-curve gain']);
    s.eq('whose: Maya and Erin own it; Priya analyzed one', r.people.map((p) => [p.label, p.n, p.on]), [['Maya Okafor', '11', 'true'], ['Erin Walsh', '4', 'true'], ['Priya Natarajan', '1', 'false'], ['Anyone', '', 'false']]);
    s.eq('its quarter', [r.when, r.range], ['Q4 2026', 'Oct 1 to Dec 31']);
    s.eq('every KPI and target is matched', r.readsHead, '10 of 10 matched by name, unit and conditions');
    s.eq('a value and its conditions, for each', r.krRows.concat(...r.sgGroups.map((g) => g.rows)).map((x) => [x.src, x.conds.find((c) => c.v === x.cond).label]), [
      ['polcurve|j @ 0.6 V', '80 °C, 20% RH, 150 kPa'], ['polcurve|V @ 1 A/cm²', '80 °C, 95% RH, 150 kPa'], ['eis|HFR', '80 °C, 20% RH, 150 kPa'], ['crossover|j_xover corrected', '80 °C, 100% RH, 0 kPa'], ['ecsa|Average ECSA', '80 °C, 100% RH, 0 kPa'],
      ['polcurve|j @ 0.6 V', '80 °C, 20% RH, 150 kPa'], ['polcurve|j @ 0.6 V', '80 °C, 20% RH, 150 kPa'], ['crossover|j_xover corrected', '80 °C, 100% RH, 0 kPa'], ['polcurve|j @ 0.6 V', '80 °C, 20% RH, 150 kPa'], ['polcurve|j @ 0.6 V', '80 °C, 20% RH, 150 kPa']]);
    s.eq('a target that is a statistic keeps its own; the first is shown once', [].concat(...r.sgGroups.map((g) => g.rows)).map((x) => [x.way, x.isStat ? x.stat + ' ' + x.n : '']), [['best', ''], ['stat', 'min 3'], ['stat', 'max 3'], ['stat', 'average 5'], ['stat', 'cv 5']]);
    s.eq('a CV is in %, whatever it is of', r.sgGroups[2].rows[1].target, '≤ 5%');
    s.eq('15 of theirs count, whatever they were built with', r.count, '15 of 15 samples count');
    s.ok(s.has('Follow the portal', { within: 'Editor' }) && !s.vals.port.rule.hasStop, 'nothing to stop');
    s.eq('nothing is written until it’s saved', s.c.D.version, v0);
  });
  s.step('Whose, and how the cells were built', () => {
    s.type('Add a condition on the cell build', 'membrane');
    let b = s.vals.port.rule.build[0];
    s.eq('the membrane most of them have is asked first', [b.label, b.vals.map((v) => [v.label, v.n, v.on]), b.cut], ['Base membrane', [['HP6-12', '13', 'true'], ['N211', '1', 'false']], 'Leaves out 1']);
    s.eq('one has no build recorded, so it can’t count', [s.vals.port.rule.count, s.vals.port.rule.blank], ['13 of 15 samples count', '261005_LR-SSC-04 has no cell build in the portal, so it can’t count until someone adds it.']);
    s.click('~N211', { within: 'Editor' }); s.eq('either will do', [s.vals.port.rule.count, s.vals.port.rule.build[0].cut], ['14 of 15 samples count', 'All of them have it']);
    s.click('~N211', { within: 'Editor' });
    s.type('Add a condition on the cell build', 'loading');
    s.type('Cathode loading, at least', '0.15'); s.type('Cathode loading, at most', '0.25');
    b = s.vals.port.rule.build[1];
    s.eq('a range', [b.unit, b.cut, s.vals.port.rule.count], ['mg Pt/cm²', 'Leaves out 1', '12 of 15 samples count']);
    s.click('~Priya Natarajan', { within: 'Editor' }); s.eq('Priya’s too', s.vals.port.rule.count, '13 of 16 samples count');
    s.click('~Priya Natarajan', { within: 'Editor' });
    s.click('Anyone', { within: 'Editor' }); s.eq('or anyone’s, with one of the sample’s own runs that nobody is named on', [s.vals.port.rule.count, s.vals.port.rule.people.filter((p) => p.on === 'true').map((p) => p.label)], ['13 of 17 samples count', ['Anyone']]);
    s.click('Anyone', { within: 'Editor' }); s.eq('back to its owners', s.vals.port.rule.count, '12 of 15 samples count');
    s.type('Add a condition on the cell build', 'name'); s.type('Sample name contains', 'LSC'); s.eq('by part of the name', s.vals.port.rule.count, '2 of 15 samples count');
    s.click('Remove sample name'); s.eq('and without', s.vals.port.rule.build.length, 2);
    s.clean('with conditions');
  });
  s.step('One line’s choices: typed by hand, another value, a step, set apart', () => {
    const line = () => s.vals.port.rule.krRows[0];
    s.type('Portal value for Current density at 0.6 V, 20% RH', '', { nth: 0 });
    s.eq('typed by hand', [line().on, s.vals.port.rule.readsHead], [false, '9 of 10 matched by name, unit and conditions']);
    s.type('Portal value for Current density at 0.6 V, 20% RH', 'polcurve|j @ 0.7 V', { nth: 0 });
    s.eq('only values its unit can hold are listed', line().srcGroups[0].opts.some((o) => /OCV|V @|HFR|ECSA|Hours/.test(o.v)), false);
    s.eq('another one takes the conditions most were tested at', [line().conds.find((c) => c.v === line().cond).label, line().step], ['80 °C, 20% RH, 150 kPa', 'best']);
    s.type('Portal value for Current density at 0.6 V, 20% RH', 'polcurve|j @ 0.6 V', { nth: 0 });
    s.eq('its steps, in the protocol’s order', line().steps.map((x) => x.label), ['Best', 'Last', 'b20', 'e20']);
    s.type('Step for Current density at 0.6 V, 20% RH', 'e20', { nth: 0 }); s.eq('three were tested there twice', [line().target, line().rn.how], ['≥ 0.42 A/cm²', 'Best of 3 samples']);
    s.type('Step for Current density at 0.6 V, 20% RH', 'best', { nth: 0 });
    s.type('Test conditions for Current density at 0.6 V, 20% RH', line().conds.find((c) => c.label === '80 °C, 95% RH, 150 kPa').v, { nth: 0 });
    s.eq('other conditions', line().rn.how, 'Best of 12 samples');
    s.type('Test conditions for Current density at 0.6 V, 20% RH', line().conds.find((c) => c.label === '80 °C, 20% RH, 150 kPa').v, { nth: 0 });
    s.type('How Current density at 0.6 V, 20% RH is read', 'stat', { nth: 0 }); s.type('Statistic for Current density at 0.6 V, 20% RH', 'stddev', { nth: 0 });
    s.eq('set apart, it can read a spread', [line().way, line().stat, line().stats.some((x) => x.v === 'cv')], ['stat', 'stddev', true]);
    s.type('How Current density at 0.6 V, 20% RH is read', '', { nth: 0 }); s.eq('back to the toggle, it is an average again', [line().way, line().stat], ['', 'average']);
    s.clean('a line');
  });
  s.step('The same value read another way too, with a target of its own; one that was also measured', () => {
    s.click('Read Current density at 0.6 V, 20% RH in another way too', { nth: 0 });
    const r = () => s.vals.port.rule;
    s.eq('a new line under it: a statistic, as it is read once', [r().krRows.length, r().krRows[1].isNew, r().krRows[1].way, r().krRows[1].n], [6, true, 'stat', '3']);
    s.click('key:port.save'); s.eq('it needs a target', err(), 'Give the new “Current density at 0.6 V, 20% RH” a target.');
    s.type('Target for Current density at 0.6 V, 20% RH, read another way', '0.35');
    s.type('Where Current density at 0.6 V, 20% RH goes', 'stageGate|SG-FC-2026Q4-03-1');
    s.eq('it can go to a stage-gate', [r().krRows.length, r().sgGroups[0].rows.length, r().sgGroups[0].two, r().sgGroups[0].label], [5, 2, true, 'Same samples for both']);
    s.type('Where Current density at 0.6 V, 20% RH goes', 'keyResult|' + CELLS.KRS[0][0]);
    s.click('Don’t add Current density at 0.6 V, 20% RH'); s.eq('or not at all', r().krRows.length, 5);
    s.ok(r().hasAlso && r().also.length === 3 && r().moreAlso, 'also measured on them'); s.click('~Show ', { within: 'pt-also' }); s.ok(r().also.length > 3 && !r().moreAlso, 'all of those');
    s.click('Add Open-circuit voltage, 95% RH as a KPI'); s.type('Target for Open-circuit voltage, 95% RH, read another way', '0.95');
    s.eq('a KPI to add', r().krRows[5].name + ' ' + r().krRows[5].sign, 'Open-circuit voltage, 95% RH ≥');
  });
  s.step('The gates’ targets on the same samples; the ways to get a value; the score before it is saved', () => {
    const g = () => s.vals.port.rule.sgGroups[1];
    s.eq('two targets, on the same samples', [g().two, g().same], [true, true]);
    s.check('Same samples for both', false, { nth: 0 }); s.eq('each its own', g().same, false);
    s.check('Same samples for both', true, { nth: 0 }); s.eq('and back', g().same, true);
    s.type('How many samples for Current density at 0.6 V, 20% RH', '4', { nth: 0 });
    s.eq('how many is one setting for them', g().rows.map((x) => x.n), ['4', '4']);
    s.type('How many samples for Current density at 0.6 V, 20% RH', '', { nth: 0 }); s.click('key:port.save');
    s.eq('a number is needed', err(), 'Say how many samples “Current density at 0.6 V, 20% RH” takes: 1 or more.');
    s.type('How many samples for Current density at 0.6 V, 20% RH', '3', { nth: 0 });
    s.type('Which samples for Current density at 0.6 V, 20% RH', 'all', { nth: 0 }); s.eq('which ones too', g().rows.map((x) => x.of), ['all', 'all']);
    s.type('Which samples for Current density at 0.6 V, 20% RH', 'new', { nth: 0 });
    s.click('Don’t add Open-circuit voltage, 95% RH');
    const l12 = IN.concat(['LR-SSC-05']);
    s.eq('each way with the score it would give', s.vals.port.rule.modes.map((m) => [m.label, m.score]), [['One sample', R0(Math.max(...l12.filter((n) => T[n].j != null).map(oneOf)))], ['Best of each', R0(bestOf(l12))], ['Statistics', R0(statOf())]].map((x, i) => (i === 2 ? [x[0], s.vals.port.rule.modes[2].score] : x)));
    s.eq('the foot says it', [s.vals.port.rule.count, s.vals.port.rule.score, s.vals.port.rule.was], ['12 of 15 samples count', R0(bestOf(l12)), 'now —']);
    s.click('key:port.mode=~One sample'); s.eq('another way', [s.vals.port.rule.score, s.vals.port.rule.modes[0].on], [R0(oneOf('LR-SSC-13')), 'true']);
    s.click('key:port.mode=~Best of each');
  });
  s.step('Save: the KPIs read the samples, a gate passes on its sample, and the Samples tab opens', () => {
    s.click('key:port.save');
    s.clean('saved');
    s.eq('closed, on the Samples tab', [sheet(), s.c.ctx.tab], ['', 'samples']);
    said('12 samples count. The objective scores ' + R0(bestOf(IN.concat(['LR-SSC-05']))) + '.');
    const r = rule();
    s.eq('the rule', [r.on, r.mode, r.people, r.build], [true, 'best', [M, E], [{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25 }]]);
    s.eq('one reading each, from its best sample', [reads(J1), reads(V1), reads(HFR), reads(X1), reads(E1)], [['LR-SSC-09'], ['LR-SSC-08'], ['LR-SSC-11'], ['LR-SSC-08'], ['LR-SSC-08']]);
    s.eq('SG-A1 passed by the first to reach it, on its analysis day', [gate(1).actualDate, gate(1).passedBy, gate(1).completionMethod], [day('2026-10-09'), ['261008_LR-SSC-09'], 'auto']);
    said('SG-A1 “Show 0.38 A/cm² once” passed, by 261008_LR-SSC-09.');
    s.eq('no plan version: the plan isn’t locked', (doc().planVersions || []).filter((v) => v.objectiveId === OBJ).length, 0);
    s.ok(s.vals.sh.tabs.some((t) => t.id === 'samples'), 'the tab is there now');
  });

  /* ---- the tab */
  open({});
  s.step('The Samples tab: what counts, the three ways, and what each KPI reads', () => {
    const v0 = s.c.D.version;
    s.clean('samples'); s.render(); s.eq('looking changes nothing', s.c.D.version, v0);
    s.eq('counted', tab().countWords, '11 of 15 count');
    s.eq('the rule in words', tab().chips.map((c) => [c.t, c.v, c.n]), [['Analyzed by', 'Maya and Erin', ''], ['Tested in', 'Q4 2026', ''], ['Base membrane', 'HP6-12', 'leaves out 1'], ['Cathode loading', '0.15 to 0.25 mg Pt/cm²', 'leaves out 1']]);
    s.eq('scores of the three ways', modes(), [R0(oneOf('LR-SSC-13')), R0(bestOf(IN)), R0(statOf())]);
    s.eq('the one in use, and the objective’s own score', [mode(), tab().total, side()], ['Best of each', R0(bestOf(IN)), R0(bestOf(IN))]);
    s.eq('newest test first', rows(), IN);
    s.eq('what each column reads now', tab().cols.map((c) => [c.now, c.sub, c.score]), [['0.391', 'LR-SSC-09', R0(up(0.391, 0.42))], ['0.671', 'LR-SSC-08', R0(up(0.671, 0.68))], ['61.0', 'LR-SSC-11', '100'], ['1.50', 'LR-SSC-08', '100'], ['49.1', 'LR-SSC-08', R0(up(49.1, 50))]]);
    const j = have(IN, 'j'); s.eq('its average, spread and how many meet it', [tab().cols[0].avg, tab().cols[3].hit], [avg(j).toFixed(3) + ' ± ' + sd(j).toFixed(3), '1 of 11']);
    s.eq('a sample’s score on it alone, and one that lacks some', [row('LR-SSC-13').score, row('LR-SSC-10').score, row('LR-SSC-08').score], [R0(oneOf('LR-SSC-13')), R0(oneOf('LR-SSC-10')), '3 of 5']);
    s.eq('tags', [row('LR-SSC-13').tags.map((t) => t.t), row('LR-SSC-09').tags.map((t) => t.t), row('LR-SSC-07').tags], [['New', 'Best overall'], ['Passed SG-A1'], []]);
    s.eq('new since yesterday', tab().news, 'New since yesterday: 261012_LR-SSC-13 and 261009_LR-SSC-11. They count for all 5 KPIs.');
    s.eq('one far from the rest is pointed out, once', tab().far.map((f) => f.t), ['61 mΩ·cm² on 261009_LR-SSC-11 is far from the other 9 samples (86.2 to 107.1), and the objective reads it now. Check it, or leave it out.']);
    s.eq('those that don’t count, and why', tab().outs.map((o) => [o.name.slice(7), o.why]), [['N211-REF-02', 'Base membrane is N211, not HP6-12.'], ['LR-SSC-05', 'Left out by Maya, Oct 7: the gasket leaked, so its crossover isn’t the membrane’s.'], ['LR-SSC-04', 'The portal has no cell build for it.'], ['LR-SSC-02', 'Cathode loading is 0.4, not 0.15 to 0.25.']]);
    s.eq('others’ that would', tab().other.t, '1 more sample fits too: 261012_LR-SSC-12. Priya analyzed it.');
    s.eq('two of theirs have none of these values', tab().bare, '2 more samples of theirs have none of these values: 261008_GDL-TRIAL-A and 261003_AST-0401.');
    s.eq('the gates, in a line', tab().gates, 'Stage-gates read these samples too, each in its own way. SG-A1 passed on Oct 9, SG-A2 has 1 of 2 targets met and SG-A3 has 1 of 2 targets met.');
    s.eq('every number on it is marked for what it is', row('LR-SSC-09').cells[0].t, 'Current density at 0.6 V, 20% RH: 0.391 A/cm², step b20, the best of 2 steps, 80 °C, 20% RH, 150 kPa. The objective reads this one');
  });
  s.step('Sorting: by a KPI, its best first; by score; by date', () => {
    s.click('Sort by High-frequency resistance, 20% RH, best first'); s.eq('lowest resistance first, none last', [rows()[0], rows()[1], rows()[10]], ['LR-SSC-11', 'LR-SSC-09', 'LR-SSC-08']);
    s.click('Sort by High-frequency resistance, 20% RH, best first'); s.eq('and the other way, none still last', [rows()[0], rows()[10]], ['LR-LSC-02', 'LR-SSC-08']);
    s.click('Sort by the score on each sample alone'); s.eq('by score', rows().slice(0, 3), ['LR-SSC-13', 'LR-SSC-11', 'LR-SSC-10']);
    s.click('Sort by test date'); s.eq('by date again', rows(), IN);
  });
  s.step('One sample: every KPI reads the best overall, and another can be pinned', () => {
    s.click('key:port.mode=~One sample');
    said('Every KPI reads 261012_LR-SSC-13. The objective goes from ' + R0(bestOf(IN)) + ' to ' + R0(oneOf('LR-SSC-13')) + '.');
    s.eq('all from one', [reads(J1), reads(V1), reads(HFR), reads(X1), reads(E1)].map(String), ['LR-SSC-13', 'LR-SSC-13', 'LR-SSC-13', 'LR-SSC-13', 'LR-SSC-13']);
    s.eq('the row says so', [tab().nowLabel, tab().cols[0].sub, row('LR-SSC-13').cls], ['Reads LR-SSC-13', 'step b20', 'pt-r on']);
    menu('LR-SSC-08', 'Read every KPI from this one');
    s.eq('a pinned one, though it lacks two', [rule().pin.slice(7), reads(J1), reads(V1), tab().cols[0].now, tab().cols[0].sub], ['LR-SSC-08', [], ['LR-SSC-08'], 'Not measured', 'on this sample']);
    s.eq('tagged', row('LR-SSC-08').tags.map((t) => t.t), ['Pinned']);
    menu('LR-SSC-08', 'Back to the best overall'); s.eq('unpinned', [rule().pin, reads(J1)], ['', ['LR-SSC-13']]);
    said('Back to the best overall.');
  });
  s.step('Statistics: each its own, of the newest five', () => {
    s.click('key:port.mode=~Statistics');
    s.eq('scored', tab().total, R0(statOf()));
    s.eq('read', tab().cols.map((c) => c.now), [avg(newest('j', 5)).toFixed(3), avg(newest('v', 5)).toFixed(3), med(newest('r', 5)).toFixed(1), Math.max(...newest('x', 5)).toFixed(2), avg(newest('e', 5)).toFixed(1)]);
    s.eq('five readings each, kept as a statistic', [reads(J1).length, kpi(J1).targetType, kpi(J1).statistic, kpi(J1).readCount], [5, 'statistical', 'average', 5]);
    s.type('Statistic for H₂ crossover, corrected', 'average'); s.eq('another statistic', [tab().cols[3].now, kpi(X1).statistic], [avg(newest('x', 5)).toFixed(2), 'average']);
    s.type('Statistic for H₂ crossover, corrected', 'max');
    s.ok(tab().isStat && tab().cols[0].ci.indexOf(' to ') > 0, 'with the 95% interval of the average');
    s.click('key:port.mode=~Best of each');
    s.eq('back to one reading each', [reads(J1), kpi(J1).targetType, 'statistic' in kpi(J1)], [['LR-SSC-09'], 'demonstration', false]);
  });
  s.step('A sample left out, with a reason, and counted again', () => {
    menu('LR-SSC-11', 'Leave it out, with a reason');
    s.ok(s.see('Leave out 261009_LR-SSC-11?'), 'asked');
    outNow(); s.ok(s.see('Say why, so the next person knows.'), 'a reason is needed');
    s.type('Why', 'The reference lead had come loose'); outNow();
    said('261009_LR-SSC-11 no longer counts.');
    const l = IN.filter((n) => n !== 'LR-SSC-11');
    s.eq('its value goes, and the next best takes its place', [reads(HFR), tab().cols[2].now, tab().total], [['LR-SSC-09'], '86.2', R0(bestOf(l))]);
    s.eq('kept: who, when, why', rule().left['261009_LR-SSC-11'], { why: 'The reference lead had come loose', by: COREY, at: TODAY });
    s.eq('in the list below', [tab().countWords, tab().outs[0].name.slice(7), tab().outs[0].why], ['10 of 15 count', 'LR-SSC-11', 'Left out by Corey, Oct 13: the reference lead had come loose.']);
    s.eq('nothing is far from the rest now', tab().far, []);
    s.click('Count 261009_LR-SSC-11 again'); s.eq('counts again', [tab().countWords, reads(HFR), '261009_LR-SSC-11' in rule().left], ['11 of 15 count', ['LR-SSC-11'], false]);
    s.click('key:port.leave', { within: 'pf:261009_LR-SSC-11|HFR' }); s.ok(s.see('Leave out 261009_LR-SSC-11?'), 'from the line about it too'); s.click('Cancel');
  });
  s.step('Someone else’s samples; the portal; the stage-gates', () => {
    s.click('Count Priya’s too'); said('Priya’s samples count too.');
    s.eq('hers is in', [rule().people, tab().countWords, tab().other], [[M, E, P], '12 of 16 count', null]);
    menu('LR-SSC-13', 'Open in the portal'); said('Opens 261012_LR-SSC-13 in the Analysis Portal, in a new tab.');
    s.click('Add the build of 261005_LR-SSC-04 in the portal'); said('Opens 261005_LR-SSC-04 in the Analysis Portal, in a new tab.');
    s.click('key:port.menu', within('LR-SSC-07')); s.key((e) => / pt-mw /.test(' ' + (e.attrs.class || '') + ' '), 'Escape', within('LR-SSC-07')); s.ok(!s.c.state.menu, 'Escape closes the menu');
    s.click('Open Stage-gates'); s.eq('to the gates', s.c.ctx.tab, 'gates');
  });
  s.step('The stage-gates: a line, what passed one, and un-passing one keeps it open', () => {
    s.clean('stage-gates');
    s.ok(s.see('All 5 targets here read samples from the portal, each in its own way. The toggle in Samples doesn’t change them.'), 'the line');
    s.ok(s.see('Passed Oct 9 by LR-SSC-09'), 'by which sample');
    s.click('key:gates.completion@SG-FC-2026Q4-03-1'); s.click('key:gates.compUndo');
    s.eq('open again, and it stays open on the samples there are, though SSC-13 meets it too', [gate(1).actualDate, gate(1).passedBy, gate(1).openSince > 0], [null, undefined, true]);
    const e = CELLS.entry(200, '261013_LR-SSC-14', '2026-10-13', M, CELLS.B({}), [CELLS.unit('polcurve', 'b20', CELLS.DRY, { 'j @ 0.6 V': 0.385 })]); e.timestamp = new Date(s.c.now() + 1800e3).toISOString();
    s.c.D.nowMs += 3600e3; s.c.D.analysis = Object.assign({}, s.c.D.analysis, { runs: s.c.D.analysis.runs.concat([e]) }); s.c.mutate(() => {}); s.render();
    s.eq('a sample analyzed since passes it', gate(1).passedBy, ['261013_LR-SSC-14']);
    s.click('key:gates.completion@SG-FC-2026Q4-03-1'); s.click('key:gates.compUndo');
    s.click('key:gates.mark@SG-FC-2026Q4-03-1'); s.type('~Override justification', 'Witnessed by the customer', { within: 'Editor' }); s.click('key:gates.doneSave');
    s.eq('by hand', [gate(1).actualDate, gate(1).completionMethod, gate(1).openSince], [TODAY, 'manual', undefined]);
    s.click('key:gates.targets@SG-FC-2026Q4-03-2'); s.click('key:kpi.value@' + G2J); s.click('key:port.toTab', { within: 'pt-strip' }); s.eq('from a target’s samples to all of them', s.c.ctx.tab, 'samples');
    s.click('Open Stage-gates'); s.click('key:port.toTab', { within: 'pt-line' }); s.eq('and from the line', s.c.ctx.tab, 'samples');
    s.click('Open Stage-gates'); s.click('Revise plan'); s.click('key:gates.revTargets@SG-FC-2026Q4-03-2'); s.eq('Revise plan says how its targets are read', s.vals.gates.shRtgt.kt.rows.map((r) => r.sub), ['The lowest of the newest 3, from the portal', 'The highest of the newest 3, from the portal']);
    s.c.closeAllSheets(); s.c.setState({ tab: 'samples' }); s.render();
  });

  /* ---- a KPI's own samples */
  open({ tab: 'krs' });
  s.step('The key results: a line, and each KPI from its sample', () => {
    s.ok(s.see('All 5 KPIs here read samples from the portal, each its own best of 11.'), 'the line');
    s.ok(!s.has('Follow the portal'), 'no way in: it follows already');
    s.eq('each KPI: a tag, its value, and of how many', krRows().map((r) => [r.badges.map((b) => b.label).join(), r.valText, r.sub]), [['Portal', '0.391 A/cm²', 'Best of 10'], ['Portal', '0.671 V', 'Best of 11'], ['Portal', '61 mΩ·cm²', 'Best of 10'], ['Portal', '1.5 mA/cm²', 'Best of 11'], ['Portal', '49.1 m²/g', 'Best of 11']]);
    s.eq('under each, the sample its score rests on, and what the portal measured there', krRows().map(under), [
      '0.391 LR-SSC-09, Oct 8 | Fuel cell polarization curve, j @ 0.6 V, measured in A/cm², at 80 °C, 20% RH, 150 kPa', '0.671 LR-SSC-08, Oct 8 | Fuel cell polarization curve, V @ 1 A/cm², measured in V, at 80 °C, 95% RH, 150 kPa',
      '61.0 LR-SSC-11, Oct 9, far from the rest | Fuel cell EIS, HFR, measured in mΩ·cm², at 80 °C, 20% RH, 150 kPa', '1.50 LR-SSC-08, Oct 8 | Fuel cell H₂ crossover, corrected, measured in mA/cm², at 80 °C, 100% RH, 0 kPa', '49.1 LR-SSC-08, Oct 8 | Fuel cell ECSA, average, measured in m²/g, at 80 °C, 100% RH, 0 kPa']);
    s.eq('on the page, a line for each', s.els.filter((e) => /(^| )pt-rrow( |$)/.test(e.attrs.class || '')).length, 5);
    s.ok(krRows().every((r) => !r.canPost && !r.editing && !r.chip), 'nobody posts one');
    s.clean('key results');
  });
  s.step('The samples behind one: best first, the one it reads marked', () => {
    s.click('key:kpi.value@' + J1);
    const d = drawer();
    s.clean('its samples');
    s.eq('head', [d.title, d.statLine, d.cnt], ['Samples behind Current density at 0.6 V, 20% RH', 'Best = 0.391 A/cm²', '10 samples measured']);
    s.eq('best first', d.rows.slice(0, 3).map((r) => [r.v, r.when, r.by, r.note]), [['0.391 A/cm²', '261008_LR-SSC-09', 'Oct 8, Maya', 'Read by the objective'], ['0.389 A/cm²', '261012_LR-SSC-13', 'Oct 12, Maya', ''], ['0.374 A/cm²', '261009_LR-SSC-10', 'Oct 9, Erin', '']]);
    s.eq('every sample on one line, the one it reads last, on top', [d.port.strip.dots.length, d.port.strip.dots[9].cls, d.port.strip.hasT, d.port.which], [10, 'pt-dot on', true, null]);
    s.ok(!d.canEdit && !s.has('New reading'), 'and no place to type');
    s.click('key:port.toTab', { within: 'pt-strip' }); s.eq('to the Samples tab', s.c.ctx.tab, 'samples');
    s.click('Key results'); s.ok(drawer(), 'it stays open'); s.click('Close readings'); s.ok(!drawer(), 'closed');
    s.click('Actions for Current density at 0.6 V, 20% RH'); s.click('Samples behind it'); s.ok(drawer(), 'from its menu too'); s.click('Close readings');
  });
  s.step('A reading typed on it waits', () => {
    s.c.mutate((D) => { D.docs[FC].kpiUpdates.push({ id: 'UPD-TYPED', kpiId: J1, value: 9.9, timestamp: s.c.now(), note: '', by: M }); }); s.render();
    s.eq('unread, and not among the latest', [krRows()[0].valText, s.vals.kpi.latest.rows.some((r) => r.val.indexOf('9.9') >= 0)], ['0.391 A/cm²', false]);
  });
  s.step('Statistics: the newest, all, or picked by hand', () => {
    s.click('Samples'); s.click('key:port.mode=~Statistics'); s.click('Key results');
    s.click('key:kpi.value@' + J1);
    let d = drawer();
    s.eq('newest first, each against the target', [d.statLine, d.rows.slice(0, 2).map((r) => [r.when.slice(7), r.note]), d.port.alike], ['Average of the newest 5 = ' + f3(avg(newest('j', 5))) + ' A/cm²', [['LR-SSC-13', 'Counts, and misses it'], ['LR-SSC-11', 'Counts, and misses it']], 'Same cathode lot (C-118) and anode lot (A-31). Different membrane lots: R08 and R07.']);
    s.click('All that count'); d = drawer(); said('It reads every sample that counts.');
    s.eq('all of them', [d.statLine, reads(J1).length, kpi(J1).follow.of], ['Average of all 10 = ' + f3(Number(avg(have(IN, 'j')).toPrecision(12))) + ' A/cm²', 10, 'all']);
    s.click('Pick by hand'); d = drawer(); said('Tick the ones to read.');
    s.eq('starts with the ones it read, as many as it asks for', [d.rows.filter((r) => r.tick).length, d.rows.filter((r) => r.on).map((r) => r.when.slice(7)), kpi(J1).follow.pickedBy, kpi(J1).follow.pickedAt], [10, newest('j', 9).length ? IN.filter((n) => T[n].j != null).slice(0, 5) : [], COREY, TODAY]);
    s.check('Read 261007_LR-SSC-06', true); said('5 are picked already. Untick one first.');
    s.check('Read 261012_LR-SSC-13', false); s.check('Read 261007_LR-SSC-06', true);
    s.eq('four of the newest and SSC-06', [reads(J1), drawer().statLine], [['LR-SSC-06', 'LR-SSC-07', 'LR-SSC-09', 'LR-SSC-10', 'LR-SSC-11'], 'Average of 5 picked by hand = ' + f3(avg(['LR-SSC-06', 'LR-SSC-07', 'LR-SSC-09', 'LR-SSC-10', 'LR-SSC-11'].map((n) => T[n].j))) + ' A/cm²']);
    s.ok(drawer().hint.indexOf('Picked by Corey, Oct 13. The newest 5 would read ' + f3(avg(newest('j', 5))) + ' A/cm². New samples wait until someone ticks them.') === 0, 'what the newest would read: ' + drawer().hint);
    s.click('The newest 5'); s.eq('back to the newest', reads(J1), IN.filter((n) => T[n].j != null).slice(0, 5).sort()); said('It reads the newest 5 by itself.');
  });
  s.step('A gate on three cells in a row: both its targets read the same ones', () => {
    s.click('Stage-gates'); s.click('key:gates.targets@SG-FC-2026Q4-03-2'); s.click('key:kpi.value@' + G2J);
    const d = () => [].concat(...s.vals.gates.tab.sets.map((w) => [].concat(...w.gates.map((g) => (g.kt ? g.kt.rows.map((r) => r.drawer) : []))))).filter(Boolean)[0];
    s.clean('the gate’s samples');
    s.eq('one without the other value can’t count for it', d().rows.map((r) => [r.when.slice(7), r.note]).filter((r) => r[1]).slice(0, 4), [['LR-SSC-13', 'Counts, and meets it'], ['LR-SSC-11', 'Counts, and misses it, far from the rest'].slice(0, 1).concat(['Counts, and misses it']), ['LR-SSC-10', 'Counts, and misses it']]);
    s.ok(d().hint.indexOf('Both targets of this gate read the same samples, so it needs 3 in a row that meet both.') === 0, 'in words: ' + d().hint);
    s.click('Pick by hand'); s.check('Read 261009_LR-SSC-11', false); s.check('Read 261008_LR-SSC-09', true); s.check('Read 261009_LR-SSC-10', false);
    s.eq('one choice for both', [reads(G2J), reads(G2X), kpi(G2X).follow.picks.length], [['LR-SSC-09', 'LR-SSC-13'], ['LR-SSC-09', 'LR-SSC-13'], 2]);
  });
  s.step('Editing one: its target, not how it reads', () => {
    s.click('Key results'); s.click('Actions for Current density at 0.6 V, 20% RH'); s.click('Edit KPI');
    s.ok(s.has('kpi-follow') === false && s.see('Reads Polarization curve, j @ 0.6 V at 80 °C, 20% RH, 150 kPa from the Analysis Portal, as the objective does. That is set under Samples.'), 'it says what it reads');
    s.ok(!s.vals.kpi.tg.typed && !s.has('Statistical', { within: 'Target type' }), 'no type to pick');
    s.type('Target', '0.38', { within: 'Editor' }); s.click('Save KPI');
    s.eq('its target is changed, its samples aren’t', [kpi(J1).target, kpi(J1).targetType, kpi(J1).follow.key, krRows()[0].score], [0.38, 'statistical', 'j @ 0.6 V', R0(up(avg(newest('j', 5)), 0.38))]);
    s.click('key:kr.menu', { nth: 0 }); s.click('Edit key result'); s.ok(s.vals.kr.sheet.kpis[0].follow.indexOf('Reads Polarization curve') === 0 && !s.vals.kr.sheet.kpis[0].typed, 'nor in the key result’s editor');
    s.click('Save key result'); s.eq('saved as it was', [kpi(J1).targetType, kpi(J1).statistic, kpi(J1).follow.n], ['statistical', 'average', 5]);
    s.click('key:kr.menu', { nth: 0 }); s.click('key:kr.dup'); const k2 = doc().kpis.filter((k) => k.name === kpi(J1).name && k.hostType === 'keyResult')[1];
    s.eq('a copy starts unmeasured', [!!k2.follow, !!k2.wasFollow, reads(k2.id)], [false, true, []]);
  });

  /* ---- a new target on the page changes what's best overall, at once */
  open({ tab: 'samples' });
  s.step('Another change on the page: what the rule says of it goes in with it', () => {
    s.click('key:port.mode=~One sample'); s.eq('LR-SSC-13 is best', rule().pin + reads(J1), 'LR-SSC-13');
    s.click('Key results'); krRows(); s.click('Actions for High-frequency resistance, 20% RH'); s.click('Edit KPI'); s.type('Target', '20', { within: 'Editor' }); s.click('Save KPI');
    /* with 20 mΩ·cm² asked, a low resistance is worth more than anything else here */
    const o2 = (n) => { const t = T[n]; return avg([up(t.j, 0.42), avg([up(t.v, 0.68), down(t.r, 20)]), avg([down(t.x, 1.5), up(t.e, 50)])]); }, best = IN.filter((n) => T[n].j != null).sort((a, b) => o2(b) - o2(a))[0];
    s.eq('the best overall follows the new target', [reads(J1), reads(HFR)], [[best], [best]]);
  });

  /* ---- a locked plan */
  open({ lock: true });
  s.step('A locked plan: leaving a sample out is open, and what counts is a revision with a reason', () => {
    const vs = () => (doc().planVersions || []).filter((v) => v.objectiveId === OBJ);
    s.ok(s.ns.PLK.lockedObj(s.c, OBJ), 'locked');
    menu('LR-SSC-11', 'Leave it out, with a reason'); s.type('Why', 'Loose lead'); outNow();
    s.eq('no version for that', [rule().left['261009_LR-SSC-11'].why, vs().length], ['Loose lead', 0]);
    menu('LR-SSC-08', 'Read every KPI from this one'); s.eq('switching to one sample is one, though: the sheet opens with it', [sheet(), s.vals.port.rule.modes.find((m) => m.on === 'true').label, rule().mode], ['port.rule', 'One sample', 'best']);
    s.ok(s.see('The plan is locked, so this is a revision of it. It’s kept in Plan history as v2, with your reason.'), 'it says so');
    s.click('Save the revision'); s.eq('a reason is needed', err(), 'The plan is locked: say why this changes. The reason is kept in Plan history.');
    s.type('Why it changes', 'The customer wants every number from one cell'); s.click('Save the revision');
    s.eq('two versions: the plan as it locked, then this', vs().map((v) => [v.v, v.kind, v.reason]), [[1, 'lock', vs()[0].reason], [2, 'samples', 'The customer wants every number from one cell']]);
    said('Kept in Plan history as v2.'); s.eq('and it’s done, with the pin', [rule().mode, rule().pin.slice(7), reads(V1)], ['one', 'LR-SSC-08', ['LR-SSC-08']]);
    menu('LR-SSC-13', 'Read every KPI from this one'); s.eq('another pin needs none', [sheet(), rule().pin.slice(7), vs().length], ['', 'LR-SSC-13', 2]);
  });
  s.step('What Plan history says of it', () => {
    s.c.openSheet('plk.hist', { objId: OBJ }, {}); s.render();
    const h = s.vals.plk.shHist.rows[0];
    s.eq('its line', [h.v, h.tag, h.chips.map((c) => c.t)], ['v2', 'Samples', ['What counts changed']]);
    s.click('Compare to v1'); s.ok(s.see('How KPIs get their values: Best of each to One sample'), 'compared');
    s.c.closeAllSheets(); s.render();
    s.click('Change what counts'); s.type('Statistic for Current density at 0.6 V, 20% RH', 'median', { nth: 0 }); s.type('Why it changes', 'One odd cell'); s.click('Save the revision');
    const l = s.ns.PLK.portDiff(doc().planVersions.slice(-2)[0].snapshot, doc().planVersions.slice(-1)[0].snapshot);
    s.eq('a target read another way', [l.lines.map((x) => x.t), l.chips.map((c) => c.t)], [['Repeat it on three cells, Current density at 0.6 V, 20% RH: the lowest of the newest 3 to the median of the newest 3'], ['1 KPI reads another way']]);
  });

  /* ---- stopping, and starting again */
  open({});
  s.step('Stop following: each KPI keeps the value it has', () => {
    s.click('Change what counts'); s.eq('the sheet is the rule as it is', [s.vals.port.rule.saveLabel, s.vals.port.rule.count, s.vals.port.rule.build.map((b) => b.label), s.vals.port.rule.readsHead], ['Save', '11 of 15 samples count', ['Base membrane', 'Cathode loading'], '10 of 10 read the portal']);
    s.click('key:port.stop'); s.ok(s.see('Stop following the portal?'), 'asked'); s.click('Stop following', { within: 'Stop following the portal?' });
    s.eq('off, on the key results', [rule().on, s.c.ctx.tab, s.vals.sh.tabs.some((t) => t.id === 'samples')], [false, 'krs', false]); said('It no longer follows the portal.');
    s.eq('its value stands, as a reading of today', [kpi(J1).follow, krRows()[0].valText, krRows()[0].canPost], [undefined, '0.391 A/cm²', true]);
    s.click('Follow the portal'); s.eq('starting again, the rule is as it was', [s.vals.port.rule.build.length, s.vals.port.rule.count], [2, '11 of 15 samples count']); s.click('Cancel');
  });
  s.step('One KPI typed by hand again, the rest following', () => {
    open({}); s.click('Change what counts'); s.type('Portal value for Electrochemical surface area', ''); s.click('key:port.save');
    s.eq('it keeps its value, and takes readings', [kpi(E1).follow, tab().cols.length], [undefined, 4]);
    s.click('Key results'); const r = krRows().find((x) => x.id === E1); s.eq('typed', [r.valText, r.canPost, r.badges], ['49.1 m²/g', true, []]);
    s.ok(s.see('4 of 5 KPIs here read samples from the portal'), 'the line counts them');
  });

  /* ---- who may */
  s.step('Someone who doesn’t own it: looks, and leaves out only a sample they analyzed', () => {
    open({}, P);
    s.clean('as Priya');
    s.ok(!s.has('Change what counts') && s.see('Its owners, its division’s lead, the CTO and the CEO set what counts. You can leave out a sample you analyzed.'), 'who can');
    s.ok(tab().modes.every((m) => m.off) && !tab().other.who.length, 'nothing to press');
    s.click('key:port.menu', within('LR-SSC-13')); s.eq('nor on a row', [s.has('Read every KPI from this one'), s.has('Leave it out, with a reason'), s.has('Open in the portal')], [false, false, true]); s.c.closeMenus(); s.render();
    s.c.mutate((D) => { D.docs[FC].portal[OBJ].people.push(P); }); s.render();
    s.click('key:port.menu', within('LR-SSC-12')); s.ok(s.has('Leave it out, with a reason') && !s.has('Read every KPI from this one'), 'her own, she can leave out');
    s.click('Key results'); s.ok(!s.has('Follow the portal'), 'no way in for her either');
  });
  s.step('A read-only page, and an ended objective, only show it', () => {
    open({}); s.c.setState({ ro: true }); s.render(); s.clean('read only');
    s.ok(!s.has('Change what counts') && !tab().hasWho && tab().modes.every((m) => m.off), 'nothing to change'); s.click('key:port.menu', within('LR-SSC-13')); s.ok(!s.has('Leave it out, with a reason'), 'nor on a row');
    open({ data: (D) => { D.docs[FC].objectiveState.push({ objectiveId: OBJ, status: 'achieved', endedDay: TODAY, scoredDay: TODAY, score: 97 }); } });
    s.clean('ended'); s.ok(s.vals.sh.tabs.some((t) => t.id === 'samples') && !s.has('Change what counts') && !tab().hasNews && !tab().late, 'as it closed');
    s.ok(!row('LR-SSC-13').menu.canLeave && !row('LR-SSC-13').tags.some((t) => t.t === 'New'), 'nothing is new on it, or to leave out');
  });

  /* ---- the list, and a sample on its way in */
  s.step('No list to read: the values stand, and it says so', () => {
    open({ analysis: null });
    s.clean('no list'); s.eq('said', [tab().ok, tab().wait.text, tab().chips.length], [false, 'The portal’s samples aren’t here.', 4]);
    open({ analysis: { schema: 1, runs: [] }, ready: false }); s.ok(/can’t be read here/.test(tab().wait.text), 'unreadable: ' + tab().wait.text); s.click('Try again');
    open({}); s.c.D.analysis = null; bump(); s.click('Key results'); s.eq('the KPIs still show what they read', [krRows()[0].valText, krRows()[0].sub, krRows()[0].reads.chips.map((x) => x.v + ' ' + x.name)], ['0.391 A/cm²', 'Best', ['0.391 LR-SSC-09']]);
    s.click('key:kpi.value@' + J1); s.eq('and which sample', drawer().rows.map((r) => [r.when, r.note]), [['261008_LR-SSC-09', 'Read by the objective']]);
    s.click('Samples'); s.ok(!s.has('Change what counts'), 'no rule to change without the samples');
  });
  s.step('A sample the document hasn’t yet: on its way in, or put in now', () => {
    open({ ready: false });
    s.ok(/^261008_LR-SSC-09, .* and \d more aren’t in the KPIs yet\. The broker puts them in within about a minute\.$/.test(tab().late.t), tab().late.t);
    s.click('Put them in now'); s.eq('in', [tab().late, reads(J1), tab().total], [null, ['LR-SSC-09'], R0(bestOf(IN))]);
  });

  /* ---- someone else, meanwhile */
  s.step('What someone else changes while the sheet is open is taken in', () => {
    open({}); s.click('Change what counts');
    s.c.D.docs[FC] = copy(doc()); rule().mode = 'one'; s.c.D.version++; s.c.rebaseSheets(); s.render();
    s.eq('the draft follows what nobody touched here', s.c.sheet().d.mode, 'one');
    s.type('Cathode loading, at most', '0.3'); s.click('key:port.save'); s.eq('both are in', [rule().mode, rule().build[1].hi], ['one', 0.3]);
  });
  s.step('A rule changed at the same moment as a lock: it opens as a revision, filled in', () => {
    open({ lock: true });
    const was = copy(doc()), mine = copy(doc()); mine.portal[OBJ].mode = 'stat'; mine.kpis.find((k) => k.id === J1).follow.n = 4;
    const act = s.ns.APP_REVISE(s.c, { docId: FC, objId: OBJ, samples: true, steps: [{ was: was, mine: mine }] });
    s.eq('what the message offers', act.label, 'Change what counts'); act.fn(); s.render();
    s.eq('the sheet, with it made', [sheet(), s.c.sheet().d.mode, s.c.sheet().d.reads[J1].n, !!s.vals.port.rule.lock], ['port.rule', 'stat', 4, true]);
  });
  s.step('Many samples: forty rows, then all', () => {
    open({ data: (D) => { const add = []; for (let i = 0; i < 45; i++) add.push(CELLS.entry(100 + i, '2610' + String(1 + i % 12).padStart(2, '0') + '_MORE-' + i, '2026-10-12', M, CELLS.B({}), [CELLS.unit('polcurve', 'b20', CELLS.DRY, { 'j @ 0.6 V': 0.3 })])); D.analysis.runs = D.analysis.runs.concat(add); } });
    s.eq('forty of them', [trows().length, tab().moreLabel], [40, 'Show all 56']); s.click('Show all 56'); s.eq('all', [trows().length, tab().moreLabel], [56, 'Show the first 40']); s.click('Show the first 40');
  });
  s.step('The Overview: a KPI there opens the same samples, and says how it is read', () => {
    open({ tab: 'overview' }); s.click('Expand all'); s.clean('the overview');
    s.ok(s.see('Best of 10 samples: 261008_LR-SSC-09.') && s.see('Highest of the newest 3.'), 'in its line');
    s.eq('its card', (() => { const c = s.ns.ITEMS.card(s.c, 'kpi', J1, { key: 'review.value', page: 'overview', app: 'exec' }); return [c.act, c.parts[1].line2, c.parts[2].items[0].name, c.parts[3].items[0].v]; })(), ['Click to see its samples', 'Best of 10 samples', '261008_LR-SSC-09 · Oct 9 · Maya', 'Polarization curve, j @ 0.6 V at 80 °C, 20% RH, 150 kPa']);
    s.click('Samples behind Current density at 0.6 V, 20% RH', { nth: 1 }); s.ok(s.see('Lowest of the newest 3 = 0.363 A/cm²'), 'its samples');   // the second there is SG-A2's
    s.click('Pick by hand'); s.check('Read 261009_LR-SSC-11', false); s.eq('picked there too', reads(G2J), ['LR-SSC-10', 'LR-SSC-13']);
    s.click('The newest 3'); s.click('key:port.toTab', { within: 'pt-strip' }); s.eq('to the Samples tab', s.c.ctx.tab, 'samples');
  });
  s.step('The gate’s own sheets show the same samples', () => {
    open({ tab: 'gates' });
    s.click('key:port.toTab', { within: 'pt-line' }); s.eq('the line’s button', s.c.ctx.tab, 'samples'); s.click('Key results'); s.click('key:port.toTab', { within: 'pt-line' }); s.eq('and the key results’ one', s.c.ctx.tab, 'samples'); s.click('Stage-gates');
    s.click('key:gates.name@SG-FC-2026Q4-03-2'); s.eq('its editor', sheet(), 'gates.edit'); s.click('key:kpi.value@' + G2J, { within: 'Editor' }); s.clean('in the gate’s editor');
    s.ok(s.see('Lowest of the newest 3 = 0.363 A/cm²'), 'its samples'); s.click('Pick by hand', { within: 'Editor' }); s.check('Read 261009_LR-SSC-11', false, { within: 'Editor' }); s.eq('picked there', reads(G2J).length, 2); s.click('key:port.toTab', { within: 'Editor' }); s.eq('and to the Samples tab', s.c.ctx.tab, 'samples');
    s.c.closeAllSheets(); s.render(); s.click('Overview');
    s.click('View readings'); s.ok(!s.has('New reading'), 'all of them, with nothing to type'); s.click('key:kpi.value@' + J1, { within: 'Editor' }); s.ok(s.see('Best = 0.391 A/cm²'), 'one’s samples'); s.clean('all readings');
    s.click('key:kpi.value@' + G2J, { within: 'Editor' }); s.click('The newest 3', { within: 'Editor' }); s.eq('the newest again', reads(G2J).length, 3); s.click('Pick by hand', { within: 'Editor' }); s.check('Read 261009_LR-SSC-10', false, { within: 'Editor' }); s.click('key:port.toTab', { within: 'Editor' }); s.eq('to the tab', s.c.ctx.tab, 'samples');
  });
  s.step('Setting it up on a locked plan: a revision too', () => {
    open({ follow: false, tab: 'krs', lock: true });
    s.click('Follow the portal'); s.eq('it says so', [!!s.vals.port.rule.lock, s.vals.port.rule.saveLabel], [true, 'Save the revision']);
    s.type('Why it changes', 'The portal has every number'); s.click('Save the revision');
    s.eq('the plan as it locked, then this', doc().planVersions.filter((v) => v.objectiveId === OBJ).map((v) => [v.v, v.kind]), [[1, 'lock'], [2, 'samples']]);
    s.c.openSheet('plk.hist', { objId: OBJ }, {}); s.render(); s.click('Compare to v1');
    s.ok(s.see('KPIs follow the Analysis Portal') || s.see('follow the portal') || s.see('Follows the Analysis Portal'), 'compared: ' + JSON.stringify(s.ns.PLK.portDiff(doc().planVersions.slice(-2)[0].snapshot, doc().planVersions.slice(-1)[0].snapshot).lines.slice(0, 2).map((x) => x.t)));
  });
  s.step('A gate target’s line: another value, conditions, a step, shown once or a statistic, and read again', () => {
    open({}); s.click('Change what counts');
    const g = (i) => s.vals.port.rule.sgGroups[i], nm = 'Current density at 0.6 V, 20% RH', where = { within: 'pt-rsg' }, nth = 0;
    s.type('Portal value for ' + nm, 'polcurve|j @ 0.7 V', Object.assign({ nth: nth }, where)); s.eq('another value', g(0).rows[0].src, 'polcurve|j @ 0.7 V');
    s.type('Portal value for ' + nm, 'polcurve|j @ 0.6 V', Object.assign({ nth: nth }, where));
    s.type('Test conditions for ' + nm, g(0).rows[0].conds.find((c) => c.label === '80 °C, 95% RH, 150 kPa').v, Object.assign({ nth: nth }, where)); s.eq('other conditions', g(0).rows[0].conds.find((c) => c.v === g(0).rows[0].cond).label, '80 °C, 95% RH, 150 kPa');
    s.type('Test conditions for ' + nm, g(0).rows[0].conds.find((c) => c.label === '80 °C, 20% RH, 150 kPa').v, Object.assign({ nth: nth }, where));
    s.type('Step for ' + nm, 'last', Object.assign({ nth: nth }, where)); s.eq('a step', g(0).rows[0].step, 'last'); s.type('Step for ' + nm, 'best', Object.assign({ nth: nth }, where));
    s.type('How ' + nm + ' is read', 'stat', Object.assign({ nth: nth }, where)); s.eq('a statistic of three', [g(0).rows[0].way, g(0).rows[0].n], ['stat', '3']);
    s.type('How ' + nm + ' is read', 'best', Object.assign({ nth: nth }, where)); s.eq('or shown once', g(0).rows[0].way, 'best');
    s.click('Read ' + nm + ' in another way too', Object.assign({ nth: nth }, where)); s.eq('a second target on it', [g(0).rows.length, g(0).rows[1].isNew], [2, true]);
    s.click('Don’t add ' + nm); s.eq('or not', g(0).rows.length, 1);
  });
  s.step('No list yet when it is set up: it waits, and asks again', () => {
    open({ follow: false, tab: 'krs', analysis: null }); s.click('Follow the portal');
    s.eq('it says so, and can’t be saved', [s.vals.port.rule.wait.text, s.vals.port.rule.noSave, !!s.all('key:port.save')[0].attrs.disabled], ['The portal’s samples aren’t here.', true, true]); s.clean('waiting');
    const idx = CELLS.index(); s.c.D.analysis = idx; bump(); s.ok(s.vals.port.rule && !s.vals.port.rule.wait && s.vals.port.rule.count === '15 of 15 samples count', 'it goes on once they are: ' + JSON.stringify(s.vals.port.rule && (s.vals.port.rule.count || s.vals.port.rule.wait)));
    open({ follow: false, tab: 'krs', analysis: { schema: 1, runs: [] } }); s.click('Follow the portal'); s.ok(s.vals.port.rule.wait, 'an empty one is no list'); if (s.has('Try again')) s.click('Try again');
  });
  s.step('Many that don’t count: twelve, then all', () => {
    open({ data: (D) => { const add = []; for (let i = 0; i < 14; i++) add.push(CELLS.entry(100 + i, '2610' + String(1 + i % 12).padStart(2, '0') + '_OTHER-' + i, '2026-10-12', M, CELLS.B({ membrane: 'N211' }), [CELLS.unit('polcurve', 'b20', CELLS.DRY, { 'j @ 0.6 V': 0.3 })])); D.analysis.runs = D.analysis.runs.concat(add); } });
    s.eq('twelve of them', [tab().outs.length, tab().moreOut], [12, 'Show all 18']); s.click('Show all 18'); s.eq('all', tab().outs.length, 18);
  });
  s.step('An experiment that measures one: it shows what the KPI reads, and its own value stays with the outcome', () => {
    open({ tab: 'exp' });
    const k = kpi(J1), X = s.ns.ETB, ctx = s.c.ctx;
    const kr = { id: 'kr-x', source_kpi_gid: J1 };
    s.eq('it follows the portal', s.ns.STEP.follows(s.c, ctx, kr), true); s.eq('one that doesn’t', s.ns.STEP.follows(s.c, ctx, { id: 'kr-y', source_kpi_gid: '' }), false);
    s.ok(k && X, 'the KPI and the experiments are here');
  });

  /* ---- fuel cell or electrolyzer on each line, the units, and what each reads now (December 26) */
  const R1 = () => s.vals.port.rule, lines = () => R1().krRows.concat(...R1().sgGroups.map((g) => g.rows)), ln = (id) => lines().find((x) => x.k === 'pr-' + id), at1 = (id) => ({ within: 'pr-' + id });
  const kindIs = (x) => x.kinds.find((y) => y.on === 'true').label, kindsNow = () => lines().map((x) => kindIs(x)[0]).join('');      // F: fuel cell, E: electrolyzer; the key results' lines, then the gates'
  const rnow = (id) => { const x = ln(id).rn; return x.has ? [x.v + (x.unit ? ' ' + x.unit : ''), x.score, x.how] : x.none; };
  const JN = 'Current density at 0.6 V, 20% RH', VN = 'Cell voltage at 1 A/cm², 95% RH', HN = 'High-frequency resistance, 20% RH', G3J = 'KPI-FC-2026Q4-03-3-G1', EX = {};
  CELLS.ELX.forEach((r) => { EX[r[0].slice(7)] = { v: r[4], r: Math.round(r[5] * 1e4) / 10 }; });
  const mA = (id) => doc().kpiUpdates.filter((u) => u.kpiId === id && u.src && u.src.follow).map((u) => u.value).sort((a, b) => a - b);
  open({ elx: true });
  s.step('Fuel cell or electrolyzer, on each line: only that type’s values, from that type’s cells', () => {
    s.click('Change what counts'); s.clean('the sheet');
    s.eq('ten lines of fuel cells, and nothing else to say of it', [kindsNow(), R1().kNote, R1().build.some((b) => b.hasOf), R1().count], ['FFFFFFFFFF', null, false, '11 of 15 samples count']);
    const was = () => lines().map((x) => [x.src, x.cond, x.u.v, x.target, rnow(x.k.slice(3))]), was0 = was();
    s.eq('its values in groups: those its unit can hold, then the others, each with its unit where it isn’t the KPI’s', ln(J1).srcGroups.map((g) => [g.label, g.opts.length > 4, g.opts.every((o) => / \(.+\)$/.test(o.label) === (g.label !== 'In A/cm²' || /xover/.test(o.v)))]), [['In A/cm²', true, true], ['In another unit', true, true]]);
    s.click('Electrolyzer', at1(HFR));
    s.eq('one line to electrolyzer: its value by the KPI’s name, and the others as they were', [ln(HFR).src, ln(HFR).conds.find((c) => c.v === ln(HFR).cond).label, kindsNow(), ln(J1).src], ['elx_eis|HFR', '80 °C, 30 barg', 'FFEFFFFFFF', 'polcurve|j @ 0.6 V']);
    s.eq('only the electrolyzer’s values are offered there', [].concat(...ln(HFR).srcGroups.map((g) => g.opts)).map((o) => o.v.split('|')[0]).filter((a) => !/^(elx_polcurve|elx_eis|durability)$/.test(a)), []);
    s.eq('its cells have another loading, and the line says why none counts', rnow(HFR), 'Nothing yet: 2 samples have it, but the cell build leaves them out');
    s.eq('with both types read, a condition says which cells it is asked of', R1().build.map((b) => [b.hasOf, b.of, b.ofs.map((o) => o.label)]), [[true, '', ['Every cell', 'Fuel cells', 'Electrolyzers']], [true, '', ['Every cell', 'Fuel cells', 'Electrolyzers']]]);
    s.type('Which cells cathode loading is asked of', 'fc');
    s.eq('the loading asked of fuel cells: the two electrolyzers count', [rnow(HFR), R1().count, R1().score], [[Math.round(EX['ELX-HP6-12-02'].r) + ' mΩ·cm²', R0(down(EX['ELX-HP6-12-02'].r, 75)), 'Best of 2 samples'], '13 of 17 samples count', R0(objective(0.391, 0.671, EX['ELX-HP6-12-02'].r, 1.5, 49.1))]);
    s.type('Which cells cathode loading is asked of', '');
    s.eq('the rest of them in one click, if that is what was meant', [R1().kNote.t, R1().kNote.label], ['KR2, High-frequency resistance, 20% RH, is set to Electrolyzer.', 'Set the other 9 lines to it too']);
    s.click('Set the other 9 lines to it too'); s.eq('all of them', [kindsNow(), R1().kNote], ['EEEEEEEEEE', null]);
    s.eq('a voltage that is better higher has no match there, and the line says so; it keeps its value until then', [ln(V1).src, ln(V1).noMatch, rnow(V1)], ['', 'No electrolyzer value goes by its name. Pick one, or type it by hand.', ['0.671 V', R0(up(0.671, 0.68)), 'Keeps this value, then typed by hand']]);
    lines().forEach((x) => s.click('Fuel cell', { within: x.k })); s.eq('and back, one by one: everything as it was', was(), was0);
    s.type('Portal value for H₂ crossover, corrected', '', at1(X1)); s.eq('typed by hand, still a fuel cell’s line', [kindIs(ln(X1)), ln(X1).on, rnow(X1)[2]], ['Fuel cell', false, 'Keeps this value, then typed by hand']);
    s.type('Portal value for H₂ crossover, corrected', 'crossover|j_xover corrected', at1(X1)); s.eq('picked again', rnow(X1), ['1.50 mA/cm²', '100', 'Best of 11 samples']);
    s.click('Read ' + JN + ' in another way too', at1(J1)); const nw = () => lines().find((x) => x.isNew);
    s.eq('a line read another way has its type too', kindIs(nw()), 'Fuel cell'); s.click('Electrolyzer', { within: nw().k }); s.eq('and takes one of the other’s values, in its unit', [/^(elx_|durability)/.test(nw().src), nw().u.v, nw().unit], [true, 'V', 'V']);
    s.type('Unit for ' + JN, 'mV', { within: nw().k }); s.eq('in another of its units', nw().unit, 'mV'); s.click('Don’t add ' + JN);
    s.clean('types');
  });
  s.step('Saved: one objective reads both types, and the Samples tab groups their cells', () => {
    s.click('Electrolyzer', at1(HFR)); s.type('Which cells cathode loading is asked of', 'fc'); s.click('key:port.save'); s.clean('saved');
    s.eq('what is kept: the value, which says its type by itself; and the cells a condition is asked of', [kpi(HFR).follow.a, kpi(HFR).follow.key, 'type' in kpi(HFR).follow, rule().build], ['elx_eis', 'HFR', false, [{ f: 'membrane', v: ['HP6-12'] }, { f: 'loading', lo: 0.15, hi: 0.25, t: 'fc' }]]);
    s.eq('its reading', [reads(HFR), mA(HFR)], [['ELX-HP6-12-02'], [EX['ELX-HP6-12-02'].r]]);
    s.eq('two groups, and each column says its type', [tab().groups.map((g) => [g.head, g.n]), tab().cols.map((c) => c.kind + (c.hasKind ? '' : ', hidden'))], [[['Fuel cells', '11'], ['Electrolyzers', '2']], ['Fuel cell', 'Fuel cell', 'Electrolyzer', 'Fuel cell', 'Fuel cell']]);
    s.eq('scored on both', [tab().total, side(), tab().countWords], [R0(objective(0.391, 0.671, EX['ELX-HP6-12-02'].r, 1.5, 49.1)), R0(objective(0.391, 0.671, EX['ELX-HP6-12-02'].r, 1.5, 49.1)), '13 of 17 count']);
    s.eq('the rule in words says which cells', tab().chips[3], { k: 'pc:Cathode loading, fuel cells', t: 'Cathode loading, fuel cells', v: '0.15 to 0.25 mg Pt/cm²', n: 'leaves out 1', hasN: true });
    s.click('Key results'); s.eq('under the KPI', under(krRows().find((r) => r.id === HFR)), '112 ELX-HP6-12-02, Oct 9 | Electrolyzer EIS, HFR, measured in mΩ·cm², at 80 °C, 30 barg');
    s.click('Samples'); s.click('Change what counts'); s.eq('opened again, as it is', [kindsNow(), R1().build[1].of, R1().kNote], ['FFEFFFFFFF', 'fc', null]);
    s.type('Portal value for ' + HN, '', at1(HFR)); s.eq('typed by hand from now on: the line stays an electrolyzer’s', [ln(HFR).on, kindIs(ln(HFR))], [false, 'Electrolyzer']);
  });

  open({ data: (D) => { D.docs[FC].kpiUpdates.push({ id: 'UPD-OLD', kpiId: J1, value: 0.36, timestamp: D.nowMs - 864e5, note: '', by: M }); } });
  s.step('A unit changed: the target and every line on that value go with it, and no score moves', () => {
    s.click('Change what counts');
    s.eq('the unit each is read in, and what the portal measures it in', R1().krRows.map((x) => [x.u.v, x.u.pu, x.u.opts.map((o) => o.v).join()]), [['A/cm²', 'A/cm²', 'A/cm²,mA/cm²'], ['V', 'V', 'V,mV'], ['mΩ·cm²', 'mΩ·cm²', 'mΩ·cm²,Ω·cm²'], ['mA/cm²', 'mA/cm²', 'mA/cm²,A/cm²,µA/cm²'], ['m²/g', 'm²/g', 'm²/g,cm²/mg']]);
    s.eq('a CV is in %, with no unit to pick', [ln(G3C).u.sel, ln(G3C).u.text, ln(G3C).u.pu, rnow(G3C)[0]], [false, '%', 'A/cm²', fig(100 * sd(newest('j', 5)) / avg(newest('j', 5))) + '%']);
    const total = R1().score, five = avg(newest('j', 5)), low3 = Math.min(...newest('j', 3));
    s.type('Unit for ' + JN, 'mA/cm²', at1(J1));
    s.eq('its target, and those of the three gate targets on it', [J1, G1, G2J, G3J].map((id) => [ln(id).u.v, ln(id).target, ln(id).was, rnow(id)]), [
      ['mA/cm²', '≥ 420 mA/cm²', 'was ≥ 0.42 A/cm²', ['391 mA/cm²', R0(up(0.391, 0.42)), 'Best of 10 samples']], ['mA/cm²', '≥ 380 mA/cm²', 'was ≥ 0.38 A/cm²', ['391 mA/cm²', '100', 'Best of 10 samples']],
      ['mA/cm²', '≥ 380 mA/cm²', 'was ≥ 0.38 A/cm²', [f3(low3 * 1000) + ' mA/cm²', R0(up(low3, 0.38)), 'Lowest of the newest 3']], ['mA/cm²', '≥ 420 mA/cm²', 'was ≥ 0.42 A/cm²', [f3(five * 1000) + ' mA/cm²', R0(up(five, 0.42)), 'Average of the newest 5']]]);
    s.eq('said once, for all of them', R1().uNotes.map((u) => [u.t, u.only, u.label]), [['KR1, SG-A1, SG-A2 and SG-A3 now read j @ 0.6 V in mA/cm². Their targets convert with it, so no score changes.', true, 'Only KR1']]);
    s.eq('the CV beside them shows its cells in it too, and stays a share', [ln(G3C).u.text, ln(G3C).rn.rows[0].v, ln(G3J).rn.rows[0].v, rnow(G3C)[1]], ['%', '389', '389', '100']);
    s.eq('the objective scores what it did', [R1().score, R1().hasWas], [total, false]);
    s.click('Only KR1'); s.eq('or that line alone', [J1, G1, G2J, G3J].map((id) => ln(id).u.v), ['mA/cm²', 'A/cm²', 'A/cm²', 'A/cm²']); s.eq('and it says so', [R1().uNotes[0].t, R1().uNotes[0].only], ['KR1 now reads j @ 0.6 V in mA/cm². Its target converts with it, so its score stays the same.', false]);
    s.click('Change back'); s.eq('or not at all', [ln(J1).u.v, ln(J1).target, R1().hasUNotes], ['A/cm²', '≥ 0.42 A/cm²', false]);
    s.clean('units');
  });
  s.step('One that was mistyped keeps its number, and can be typed again', () => {
    s.type('Unit for ' + JN, 'mA/cm²', at1(J1)); s.click('Keep the target of ' + JN + ' at 0.42 mA/cm²', at1(J1));
    s.eq('its number, in the new unit, on that line alone', [ln(J1).tgIn, ln(J1).tv2, ln(J1).tUnit, rnow(J1)[1], ln(G1).target], [true, '0.42', 'mA/cm²', '100', '≥ 380 mA/cm²']);
    s.ok(R1().uNotes.some((u) => /Check its target|Its target keeps its number/.test(u.t)) || R1().uNotes.length === 1, 'said: ' + JSON.stringify(R1().uNotes.map((u) => u.t)));
    s.type('Target for ' + JN, 'four hundred', at1(J1)); s.click('key:port.save'); s.eq('a target is a number', err(), 'Give “' + JN + '” a target: a number, in mA/cm².');
    s.type('Target for ' + JN, '400', at1(J1)); s.eq('scored against it', rnow(J1), ['391 mA/cm²', R0(up(391, 400)), 'Best of 10 samples']);
  });
  s.step('Saved: the unit, the targets, the readings, and one typed before it followed', () => {
    s.click('key:port.save'); s.clean('saved');
    s.eq('units and targets', [J1, G1, G2J, G3J, G3C].map((id) => [kpi(id).unit, kpi(id).target]), [['mA/cm²', 400], ['mA/cm²', 380], ['mA/cm²', 380], ['mA/cm²', 420], ['%', 5]]);
    s.eq('readings', [mA(J1), mA(G1), mA(G2J), mA(G3J), mA(G3C)], [[391], [391], [363, 374, 389], [361, 363, 374, 389, 391], [0.361, 0.363, 0.374, 0.389, 0.391]]);
    s.eq('one typed on it before: its number stays with its target, which was typed again', doc().kpiUpdates.find((u) => u.id === 'UPD-OLD').value, 0.36);
    s.eq('the column', [tab().cols[0].target, tab().cols[0].now, tab().cols[0].hasPu && tab().cols[0].pu, tab().cols[2].hasPu], ['≥ 400 mA/cm²', '391', 'Portal: A/cm²', false]);
    s.eq('scored', tab().total, R0(avg([up(391, 400), avg([up(0.671, 0.68), down(61, 75)]), avg([down(1.5, 1.5), up(49.1, 50)])])));
    s.eq('a cell of it, pointed at', row('LR-SSC-09').cells[0].t.split(',').slice(0, 3).join(), 'Current density at 0.6 V, 20% RH: 391 mA/cm²'.split(',').concat(row('LR-SSC-09').cells[0].t.split(',').slice(2, 3)).join());
    s.click('Key results'); s.eq('its row, and the line under it', [krRows()[0].valText, under(krRows()[0])], ['391 mA/cm²', '391 LR-SSC-09, Oct 8 | Fuel cell polarization curve, j @ 0.6 V, measured in A/cm², shown in mA/cm², at 80 °C, 20% RH, 150 kPa']);
    s.click('Samples'); s.click('Change what counts'); s.eq('opened again: that is its unit', [ln(J1).u.v, ln(J1).target, ln(J1).hasWas, R1().hasUNotes], ['mA/cm²', '≥ 400 mA/cm²', false, false]);
    s.type('Unit for ' + JN, 'A/cm²', at1(J1)); s.click('key:port.save');
    s.eq('back to the portal’s: everything converts, the one typed by hand too', [[J1, G1, G2J, G3J].map((id) => [kpi(id).unit, kpi(id).target]), mA(J1), doc().kpiUpdates.find((u) => u.id === 'UPD-OLD').value], [[['A/cm²', 0.4], ['A/cm²', 0.38], ['A/cm²', 0.38], ['A/cm²', 0.42]], [0.391], 0.00036]);
  });
  s.step('A value measured in another unit takes the KPI’s unit with it, and its target is there to check', () => {
    open({}); s.click('Change what counts'); s.type('Portal value for ' + VN, 'eis|HFR', at1(V1));
    s.eq('its unit, and the target as it was typed', [ln(V1).u.v, ln(V1).u.pu, ln(V1).tgIn, ln(V1).tv2, R1().uNotes[0].t], ['mΩ·cm²', 'mΩ·cm²', true, '0.68', 'KR2 now reads HFR in mΩ·cm². Check its target.']);
    s.type('Target for ' + VN, '80', at1(V1)); s.eq('with one typed, it scores', rnow(V1).slice(0, 1).concat(rnow(V1)[1] !== '—'), [rnow(V1)[0], true]);
    s.type('Portal value for ' + VN, 'polcurve|V @ 1 A/cm²', at1(V1)); s.eq('and back, as it was', [ln(V1).u.v, ln(V1).target, ln(V1).tgIn, rnow(V1), R1().hasUNotes], ['V', '≥ 0.68 V', false, ['0.671 V', R0(up(0.671, 0.68)), 'Best of 11 samples'], false]);
    s.click('Cancel');
  });
  const unitOf = (u, t) => (D) => { const k = D.docs[FC].kpis.find((y) => y.id === HFR); k.unit = u; if (t !== undefined) k.target = t; };
  s.step('A resistance set to mV: it is offered HFR all the same, in amber, and Save asks for a unit that reads', () => {
    open({ follow: false, tab: 'krs', data: unitOf('mV') }); s.click('Follow the portal');
    s.eq('offered, and it says what is wrong', [ln(HFR).src, ln(HFR).u.bad, ln(HFR).u.v, rnow(HFR)], ['eis|HFR', true, 'mV', 'Nothing: mV doesn’t convert from mΩ·cm². Pick another unit.']);
    s.ok(s.all('Unit for ' + HN)[0].attrs.class.indexOf('pt-bad') > 0, 'in amber'); s.clean('a unit that can’t be');
    s.click('key:port.save'); s.eq('it isn’t saved like that', [err(), sheet()], ['“' + HN + '” would read nothing: mV doesn’t convert from mΩ·cm². Pick another unit for it, or Typed by hand.', 'port.rule']);
    s.type('Unit for ' + HN, 'mΩ·cm²', at1(HFR)); s.eq('picked: it reads, its number kept and there to check', [ln(HFR).u.bad, rnow(HFR), ln(HFR).tgIn, ln(HFR).tv2], [false, ['61.0 mΩ·cm²', '100', 'Best of 14 samples'], true, '75']);
    s.click('key:port.save'); s.eq('saved', [kpi(HFR).unit, kpi(HFR).target, mA(HFR), sheet()], ['mΩ·cm²', 75, [61], '']);
  });
  s.step('A unit that is something else altogether: typed by hand, and the line says what the portal has', () => {
    open({ follow: false, tab: 'krs', data: unitOf('cycles') }); s.click('Follow the portal');
    s.eq('not proposed', [ln(HFR).src, ln(HFR).hint, R1().readsHead], ['', 'The portal measures HFR in mΩ·cm². Pick it to read it here.', '9 of 10 matched by name, unit and conditions']);
    s.type('Portal value for ' + HN, 'eis|HFR', at1(HFR)); s.eq('picked: the portal’s unit, and the hint has gone', [ln(HFR).u.v, ln(HFR).hint, ln(HFR).tgIn], ['mΩ·cm²', '', true]);
  });
  s.step('A target a thousand times off: most likely its unit, and one click puts it right', () => {
    open({ follow: false, tab: 'krs', data: unitOf('Ω·cm²') }); s.click('Follow the portal');
    s.eq('it asks', [ln(HFR).off.t, ln(HFR).off.label, ln(J1).off], ['75 Ω·cm² is about 1,000 times what it reads. Is it mΩ·cm²?', 'Make it mΩ·cm²', null]);
    s.click('Make it mΩ·cm²'); s.eq('its number kept', [ln(HFR).u.v, ln(HFR).tv2, ln(HFR).off, rnow(HFR)], ['mΩ·cm²', '75', null, ['61.0 mΩ·cm²', '100', 'Best of 14 samples']]);
  });
  s.step('A unit that can’t change here says why', () => {
    open({ data: (D) => { const d = D.docs[FC], o2 = d.kpis.find((k) => k.objectiveId !== OBJ && k.hostType === 'keyResult'); d.kpis.push({ id: 'KPI-KID', objectiveId: o2.objectiveId, hostType: 'keyResult', hostId: o2.hostId, name: 'Its own current density', linkParent: J1, linkType: 'contribute', target: 0.4, targetType: 'demonstration', direction: 'up' }); d.kpis.push({ id: 'KPI-ROOT', objectiveId: o2.objectiveId, hostType: 'keyResult', hostId: o2.hostId, name: 'Voltage, for everyone', unit: 'V', direction: 'up', target: 0.68, targetType: 'demonstration', isDefiner: true }); const v = d.kpis.find((k) => k.id === V1); v.linkParent = 'KPI-ROOT'; v.linkType = 'direct'; } });
    s.click('Change what counts');
    s.eq('another KPI is linked to it with a number of its own', [ln(J1).u.sel, ln(J1).u.text, ln(J1).u.why], [false, 'A/cm²', 'Stays: a KPI of “' + s.c.D.portfolio.objectives.find((o) => o.id === kpi('KPI-KID').objectiveId).statement + '” is linked to it, and has a number of its own in A/cm²']);
    s.eq('it takes its unit from another', [ln(V1).u.sel, ln(V1).u.text, ln(V1).u.why], [false, 'V', 'From the KPI it’s linked to']);
    s.type('Unit for ' + JN, 'mA/cm²', at1(G1)); s.eq('the others on that value still can, without it', [J1, G1, G2J].map((id) => ln(id).u.v), ['A/cm²', 'mA/cm²', 'mA/cm²']); s.clean('units that stay');
  });
  s.step('Statistics: every sample behind each, ten, then all; the sheet five, then all', () => {
    open({}); s.click('key:port.mode=~Statistics'); s.click('Key results');
    s.eq('the five', krRows()[0].reads.chips.map((x) => x.v + ' ' + x.name), ['0.389 LR-SSC-13', '0.363 LR-SSC-11', '0.374 LR-SSC-10', '0.391 LR-SSC-09', '0.361 LR-SSC-07']);
    s.eq('no more of them than that', krRows()[0].reads.hasMore, false);
    s.click('key:kpi.value@' + V1); s.click('All that count'); const l = () => krRows()[1].reads;
    s.eq('ten of eleven', [l().chips.length, l().more], [10, '1 more']); s.click('1 more'); s.eq('all', [l().chips.length, l().more], [11, 'Show 10']); s.click('Show 10');
    s.click('Samples'); s.click('Change what counts'); s.eq('in the sheet', [ln(V1).rn.rows.length, ln(V1).rn.more, ln(J1).rn.hasMore], [5, '6 more', false]); s.click('6 more', at1(V1)); s.eq('all of them', [ln(V1).rn.rows.length, ln(V1).rn.more], [11, 'Show 5']);
    s.eq('its value and theirs as the statistic writes them', [rnow(V1)[0], ln(V1).rn.rows[0]], [f3(avg(have(IN, 'v'))) + ' V', { k: V1 + ':261012_LR-SSC-13', name: 'LR-SSC-13', v: '0.669', t: '261012_LR-SSC-13, step b14: 0.669 V', far: false, cls: 'pt-rr1' }]);
    s.check('Same samples for both', false, { nth: 0 }); s.type('Which samples for H₂ crossover, corrected', 'all', at1(G2X)); s.eq('a gate’s line too', [ln(G2X).rn.how, ln(G2X).rn.more], ['Highest of all 11', '6 more']); s.click('6 more', at1(G2X)); s.eq('all of them', ln(G2X).rn.rows.length, 11); s.click('key:port.save');
    s.click('Stage-gates'); s.click('key:gates.targets@SG-FC-2026Q4-03-2'); const shown = () => s.els.filter((e) => /(^| )pt-q( |$)/.test(e.attrs.class || '')).length;
    s.eq('and under a gate’s targets', [s.els.filter((e) => /(^| )pt-rrow( |$)/.test(e.attrs.class || '')).length, shown()], [2, 13]); s.click('1 more'); s.eq('all of them there', shown(), 14); s.clean('gates');
    s.click('Overview'); s.click('View readings'); s.ok(s.see('Portal reads'), 'and in all the readings'); s.click('1 more', { within: 'Editor' }); s.clean('all readings');
  });
  s.step('An objective of both types: each target reads its own cells, one of each, and a gate shares within a type', () => {
    open({ both: 'stat' }); const OB = CELLS.OB, KB = (i) => CELLS.KB + i, GB = (i) => CELLS.GB + i;
    const fcs = IN.concat('LR-SSC-12').sort((a, b) => IN.concat('LR-SSC-12').indexOf(a) - IN.concat('LR-SSC-12').indexOf(b)), newF = ['LR-SSC-13', 'LR-SSC-12', 'LR-SSC-11', 'LR-SSC-10', 'LR-SSC-09'].map((n) => T[n]), ev = [EX['ELX-HP6-12-01'], EX['ELX-HP6-12-02']];
    s.c.setState({ objId: OB }); { const R = s.ns.RD, em = R.withPortfolio(s.c.D.portfolio, Object.assign({ 'DIV-FC': doc() }, s.c.D.spec)); R.portal.put(doc(), R.portal.changes(em, 'DIV-FC', OB, R.portal.samples(s.c.D.analysis), TODAY)); bump(); }
    s.clean('both'); s.eq('its cells', [tab().groups.map((g) => [g.head, g.n]), fcs.length], [[['Fuel cells', '12'], ['Electrolyzers', '2']], 12]);
    s.click('Change what counts');
    s.eq('two lines of each, and one of each on the gate', kindsNow(), 'FFEEFE');
    s.eq('each of its own cells; two electrolyzers of the three asked for', [1, 2, 3, 4].map((i) => rnow(KB(i))), [
      [f3(avg(newF.map((t) => t.j))) + ' A/cm²', '100', 'Average of the newest 5'], [f3(Math.max(...newF.map((t) => t.x))) + ' mA/cm²', R0(down(Math.max(...newF.map((t) => t.x)), 1.8)), 'Highest of the newest 5'],
      [f3(avg(ev.map((t) => t.v))) + ' V', R0(200 / 3), 'Average of the newest 3, 2 so far'], [f3(avg(ev.map((t) => t.r))) + ' mΩ·cm²', R0(down(avg(ev.map((t) => t.r)), 110) * 2 / 3), 'Median of the newest 3, 2 so far']]);
    s.eq('the gate’s two can’t share a sample, and it says so in place of the tick', [rnow(GB(1))[0], rnow(GB(2))[0], R1().sgGroups[0].two, R1().sgGroups[0].apart], ['0.358 A/cm²', '1.884 V', false, 'Each reads its own type’s samples']);
    s.type('How many samples for ' + JN, '2', { within: 'pr-' + GB(1) }); s.eq('so how many one takes is its own', [ln(GB(1)).n, ln(GB(2)).n, rnow(GB(1))[0]], ['2', '3', '0.358 A/cm²']); s.type('How many samples for ' + JN, '3', { within: 'pr-' + GB(1) });
    s.click('key:port.mode=~One sample', { within: 'Editor' });
    s.eq('one sample: the best of each type', [1, 2, 3, 4].map((i) => [rnow(KB(i))[0], ln(KB(i)).rn.rows[0].name, rnow(KB(i))[2]]), [['0.389 A/cm²', 'LR-SSC-13', 'The one fuel cell they share'], ['1.58 mA/cm²', 'LR-SSC-13', 'The one fuel cell they share'], ['1.861 V', 'ELX-HP6-12-02', 'The one electrolyzer they share'], ['112 mΩ·cm²', 'ELX-HP6-12-02', 'The one electrolyzer they share']]);
    s.click('key:port.save'); s.ok(toasts().some((x) => /count/.test(x)), 'saved');
    s.eq('the two it reads, each in its group', [trows().filter((r) => / on$/.test(r.cls)).map((r) => r.name.slice(7)), tab().nowLabel], [['LR-SSC-13', 'ELX-HP6-12-02'], 'Reads one of each type']);
    const m2 = (name, item) => { s.click('key:port.menu', { within: 'ps:' + name }); s.click(item, { within: 'ps:' + name }); }, onNow = () => trows().filter((r) => / on$/.test(r.cls)).map((r) => r.name.slice(7)), R1x = () => s.ns.RD.portal.pins(doc().portal[OB]);
    m2('261009_LR-SSC-10', 'Read the fuel cell KPIs from this one'); s.eq('pinning a fuel cell leaves the electrolyzer', onNow(), ['LR-SSC-10', 'ELX-HP6-12-02']); said('The fuel cell KPIs read 261009_LR-SSC-10, the electrolyzer ones 261009_ELX-HP6-12-02.');
    m2('261007_ELX-HP6-12-01', 'Read the electrolyzer KPIs from this one'); s.eq('one pinned of each', [onNow(), doc().portal[OB].pin], [['LR-SSC-10', 'ELX-HP6-12-01'], ['261007_ELX-HP6-12-01', '261009_LR-SSC-10']]);
    s.eq('the best of each type is marked', trows().filter((r) => r.tags.some((t) => /^Best/.test(t.t))).map((r) => [r.name.slice(7), r.tags.find((t) => /^Best/.test(t.t)).t]), [['LR-SSC-13', 'Best fuel cell'], ['ELX-HP6-12-02', 'Best electrolyzer']]);
    s.click('key:port.menu', { within: 'ps:261009_LR-SSC-10' }); s.click('Leave it out, with a reason', { within: 'ps:261009_LR-SSC-10' }); s.type('Why', 'Its gasket leaked'); outNow(); s.eq('the pinned fuel cell left out: the electrolyzer stays pinned', [R1x(), onNow()], [['261007_ELX-HP6-12-01'], ['LR-SSC-13', 'ELX-HP6-12-01']]);
    s.click('Count it again', { within: 'ps:261009_LR-SSC-10' }); m2('261009_LR-SSC-10', 'Read the fuel cell KPIs from this one');
    m2('261009_LR-SSC-10', 'Back to the best overall'); s.eq('unpinned: that type’s best again', onNow(), ['LR-SSC-13', 'ELX-HP6-12-01']);
    s.eq('one that lacks a value: how many of its own type’s it has', [row('LR-SSC-08').score, row('LR-SSC-08').scoreT], ['1 of 2', 'Only 1 of 2 fuel cell KPIs was measured on it']);
    s.click('Key results'); s.ok(s.see('the fuel cell ones 261012_LR-SSC-13 and the electrolyzer ones 261007_ELX-HP6-12-01'), 'the line on the key results'); s.clean('both, key results');
  });
  /* ---- the corners of it, each planted as a fault once and not noticed (December 27) */
  s.step('A line keeps a unit for each type; the note names the line it was changed on; another value starts from the KPI’s own unit', () => {
    open({ elx: true }); s.click('Change what counts'); const us = () => [J1, G1, G2J, G3J].map((id) => ln(id).u.v + (ln(id).tgIn ? ', to check' : ''));
    s.type('Unit for ' + HN, 'Ω·cm²', at1(HFR)); s.eq('a resistance in the other unit', [ln(HFR).u.v, ln(HFR).target], ['Ω·cm²', '≤ 0.075 Ω·cm²']);
    s.click('Electrolyzer', at1(HFR)); s.eq('the other type’s value, in the unit the KPI has', [ln(HFR).src, ln(HFR).u.v, ln(HFR).target, R1().hasUNotes], ['elx_eis|HFR', 'mΩ·cm²', '≤ 75 mΩ·cm²', false]);
    s.type('Portal value for ' + HN, '', at1(HFR)); s.eq('typed by hand: still an electrolyzer’s line, with its values to pick from', [ln(HFR).on, kindIs(ln(HFR)), ln(HFR).srcGroups.some((g) => g.opts.some((o) => o.v === 'elx_eis|HFR'))], [false, 'Electrolyzer', true]); s.type('Portal value for ' + HN, 'elx_eis|HFR', at1(HFR));
    s.click('Electrolyzer', at1(J1)); s.eq('two lines set one by one: it doesn’t offer to set the rest', R1().kNote, null); s.click('Fuel cell', at1(J1));
    s.click('Fuel cell', at1(HFR)); s.eq('and back, with the unit it had there', [ln(HFR).src, ln(HFR).u.v, ln(HFR).target], ['eis|HFR', 'Ω·cm²', '≤ 0.075 Ω·cm²']); s.click('Change back');
    s.type('Unit for ' + JN, 'mA/cm²', at1(G1)); s.eq('changed on a gate’s line: that one is named', R1().uNotes[0].label, 'Only SG-A1'); s.click('Only SG-A1'); s.eq('and is left on its own', us(), ['A/cm²', 'mA/cm²', 'A/cm²', 'A/cm²']);
    s.click('Keep the target of ' + JN + ' at 0.38 mA/cm²', at1(G1)); s.eq('its number kept, the others not touched, and nothing more to keep', [us(), ln(G1).hasKeep], [['A/cm²', 'mA/cm², to check', 'A/cm²', 'A/cm²'], false]); s.click('Change back');
    s.type('Unit for ' + JN, 'mA/cm²', at1(J1)); s.click('Only KR1'); s.type('Portal value for ' + JN, 'polcurve|j @ 0.7 V', at1(J1)); s.eq('another value: in the KPI’s own unit again', [ln(J1).src, ln(J1).u.v, R1().hasUNotes], ['polcurve|j @ 0.7 V', 'A/cm²', false]);
    s.clean('a unit for each type');
  });
  s.step('A KPI with no unit takes the portal’s; one in Ω·cm² shows all its figures; a target only some days off isn’t taken for another unit', () => {
    open({ follow: false, tab: 'krs', data: unitOf('') }); s.click('Follow the portal'); s.eq('proposed in the portal’s unit, and nothing said of it', [ln(HFR).src, ln(HFR).u.v, ln(HFR).u.hasPu, ln(HFR).target, R1().hasUNotes], ['eis|HFR', 'mΩ·cm²', true, '≤ 75 mΩ·cm²', false]);
    s.ok(s.see('Portal: mΩ·cm²'), 'the portal’s unit is under it'); s.click('key:port.save'); s.eq('and kept', [kpi(HFR).unit, kpi(HFR).target, mA(HFR)], ['mΩ·cm²', 75, [61]]);
    const HT = 'KPI-HT';
    open({ data: (D) => { const k = D.docs[FC].kpis.find((y) => y.id === HFR); k.unit = 'Ω·cm²'; k.target = 0.075; D.docs[FC].kpis.push({ id: HT, objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[0][0], name: 'Hours tested', unit: 'h', direction: 'up', target: 10, targetType: 'demonstration', order: 9, follow: { a: 'fc_durability', key: 'Hours tested', cond: { T_C: 90, RH_pct: 30 }, step: 'best', way: 'best', stat: 'average', n: 3, of: 'new' } }); } });
    s.eq('its column', [tab().cols.find((c) => c.k === HFR).now, row('LR-SSC-09').cells.find((c) => c.k === HFR).v], ['0.0610', '0.0862']);
    s.click('Change what counts'); s.eq('its line', [rnow(HFR)[0], ln(HFR).off], ['0.0610 Ω·cm²', null]); s.eq('232 h against 10 h: 23 times, so no word of days', [rnow(HT)[0], ln(HT).off], ['232 h', null]); s.clean('small and large');
  });
  s.step('What a line starts as: what its name says, else its division’s, else most of the quarter’s samples', () => {
    open({ elx: true }); const PT = s.ns.PORT, EL1 = 'OBJ-EL-2026Q4-01', dv = (id) => s.c.D.portfolio.divisions.find((d) => d.id === id), by = () => { bump(); return [OBJ, EL1].map((o) => PT.baseType(s.c, o)); };
    s.eq('a name', ['HFR, electrolyzer', 'PEMWE voltage', 'ELX short stack', 'Fuel cell power', 'PEMFC life', 'Relaxed seal'].map(PT.saysType), ['elx', 'elx', 'elx', 'fc', 'fc', '']);
    s.eq('a division', by(), ['fc', 'elx']); dv('DIV-EL').name = 'Stacks'; dv('DIV-FC').name = 'Membranes'; s.eq('one that says neither: more fuel cells this quarter', by(), ['fc', 'fc']);
    s.c.D.analysis = Object.assign({}, s.c.D.analysis, { runs: s.c.D.analysis.runs.filter((r) => /ELX|TS10/.test(r.sample_name)) }); s.eq('...or more electrolyzers', by(), ['elx', 'elx']);
  });
  s.step('An electrolyzer’s crossover is a fuel cell analysis: proposed once the owners’ own cells have it, in a unit it converts to, unless the name says otherwise', () => {
    const EL1 = 'OBJ-EL-2026Q4-01', KX = (i) => 'KPI-T-' + i, C1 = '261005_TS10-B2-C01';
    const go = (has) => {
      open({ elx: true, follow: false, data: (D) => {
        const d = D.docs['EXEC-DIV-EL'], h = d.keyResults.find((r) => r.objectiveId === EL1).id;
        [['H₂ crossover, corrected', 'mA/cm²'], ['Electrolyzer H₂ crossover, corrected', 'mA/cm²'], ['H₂ crossover, corrected', 'mV']].forEach((x, i) => d.kpis.push({ id: KX(i), objectiveId: EL1, hostType: 'keyResult', hostId: h, name: x[0], unit: x[1], direction: 'down', target: 2, targetType: 'demonstration', order: 90 + i }));
        if (has) D.analysis.runs.find((r) => r.sample_name === C1).Data.push(CELLS.unit('crossover', 'c02', CELLS.N2, { 'j_xover corrected': 1.21 }));
      } });
      s.c.setViewer(CELLS.T); s.c.setState({ divId: 'DIV-EL', objId: EL1, tab: 'krs' }); s.render(); s.click('Follow the portal'); return [0, 1, 2].map((i) => [ln(KX(i)).src, kindIs(ln(KX(i)))]);
    };
    s.eq('others’ cells have it, theirs don’t: typed by hand', go(false), [['', 'Electrolyzer'], ['', 'Electrolyzer'], ['', 'Electrolyzer']]);
    s.eq('one of theirs has: read, as a fuel cell value; not where the name says electrolyzer, nor in a unit it isn’t in', go(true), [['crossover|j_xover corrected', 'Fuel cell'], ['', 'Electrolyzer'], ['', 'Electrolyzer']]);
    s.eq('and its reading', rnow(KX(0)), ['1.21 mA/cm²', '100', 'Best of 1 sample']); s.clean('an electrolyzer objective');
  });
  s.step('Nothing read yet, and why; a spread in the KPI’s own unit', () => {
    open({ data: (D) => { D.docs[FC].kpis.find((k) => k.id === J1).follow.cond = { T_C: 95, RH_pct: 20, P_value: 150, P_unit: 'kPa' }; } }); s.click('Change what counts');
    s.eq('measured at other conditions only', rnow(J1), 'Nothing yet: ' + CELLS.LR.filter((r) => r[2] !== CELLS.P).length + ' samples have it, but at other conditions');
    const five = newest('j', 5), SD = 'KPI-SD';
    open({ tab: 'krs', data: (D) => D.docs[FC].kpis.push({ id: SD, objectiveId: OBJ, hostType: 'keyResult', hostId: CELLS.KRS[0][0], name: 'Scatter of the current density', unit: 'mA/cm²', direction: 'down', target: 20, targetType: 'demonstration', order: 9, follow: { a: 'polcurve', key: 'j @ 0.6 V', cond: CELLS.DRY, step: 'best', way: 'stat', stat: 'stddev', n: 5, of: 'new' } }) });
    const r = krRows().find((x) => x.id === SD); s.eq('its samples are in the KPI’s unit, and it says so', [r.valText, r.reads.chips.map((x) => x.v), /measured in A\/cm², shown in mA\/cm²/.test(r.reads.what)], [f3(sd(five) * 1000) + ' mA/cm²', five.map((v) => String(Math.round(v * 1000))), true]);
  });
  s.step('On a locked plan a new unit is a revision, with its reason; one a lock kept out comes back in the sheet', () => {
    const linked = (D) => { [['KPI-LK', 'keyResult', CELLS.KRS[2][0]], ['KPI-LG', 'stageGate', 'SG-FC-2026Q4-03-3']].forEach((x) => D.docs[FC].kpis.push({ id: x[0], objectiveId: OBJ, hostType: x[1], hostId: x[2], name: '', linkParent: J1, linkType: 'contribute', direction: 'up', target: 0.4, targetType: 'demonstration', order: 9 })); };
    open({ lock: true, data: linked }); s.click('Change what counts'); s.type('Unit for ' + JN, 'mA/cm²', at1(J1)); s.click('Save the revision'); s.eq('a reason', err(), 'The plan is locked: say why this changes. The reason is kept in Plan history.');
    s.type('Why it changes', 'The customer reads mA/cm²'); s.click('Save the revision'); const vs = doc().planVersions.filter((v) => v.objectiveId === OBJ);
    s.eq('kept, with the plan before it', [vs.map((v) => [v.v, v.kind]), kpi(J1).unit, kpi(J1).target, kpi(G2J).target], [[[1, 'lock'], [2, 'samples']], 'mA/cm²', 420, 380]);
    const PK = s.ns.PLK, who = PK.kpiOf(s.c, s.c.ctx), told = (a, b) => PK.krDiff(a.snapshot, b.snapshot, who).lines.map((l) => l.t).concat(PK.detailLines(a.snapshot, b.snapshot, null, who).map((l) => l.t));
    s.eq('Plan history: each target in the unit it had then, a linked one too', told(vs[0], vs[1]), ['KR1 ' + JN + ': target at least 0.42 A/cm² to at least 420 mA/cm²', 'KR3 ' + JN + ': target at least 0.4 A/cm² to at least 400 mA/cm²',
      'Show 0.38 A/cm² once, ' + JN + ': at least 0.38 A/cm² to at least 380 mA/cm²', 'Repeat it on three cells, ' + JN + ': at least 0.38 A/cm² to at least 380 mA/cm²', 'Hold 0.42 A/cm² on average, ' + JN + ': at least 0.42 A/cm² to at least 420 mA/cm²', 'Hold 0.42 A/cm² on average, ' + JN + ': its own at least 0.4 A/cm² to its own at least 400 mA/cm²']);
    s.click('Change what counts'); s.type('Unit for ' + JN, 'A/cm²', at1(J1)); s.click('Only KR1'); s.click('Keep the target of ' + JN + ' at 420 A/cm²', at1(J1)); s.type('Why it changes', 'It was A after all'); s.click('Save the revision');
    const v3 = doc().planVersions.filter((v) => v.objectiveId === OBJ); s.eq('a unit that changes alone is a revision too', [v3.length, told(v3[1], v3[2])[0]], [3, 'KR1 ' + JN + ': target at least 420 mA/cm² to at least 420 A/cm²']);
    s.click('Key results'); s.click('Plan history', { within: 'Key results' }); s.click('Compare to v2'); const cmp = () => s.vals.plk.shCmp.lines.map((l) => l.t);
    s.eq('compared: the KPI whose unit it is, and not again for what is linked to it', cmp(), ['Key results', 'KR1 ' + JN + ': target at least 420 mA/cm² to at least 420 A/cm²']);
    s.click('Back'); s.click('Compare to v1'); s.ok(cmp().indexOf('KR3 ' + JN + ': target at least 0.4 A/cm² to at least 400 mA/cm²') >= 0, 'a linked KPI by the name it takes: ' + JSON.stringify(cmp()));
    s.click('Back'); s.click('View', { nth: 0 }); s.ok(cmp().indexOf(JN + ': at least 0.4 A/cm²') >= 0, 'and in one version, whole, in the unit it had: ' + JSON.stringify(cmp().slice(4, 20))); s.clean('plan history');
    open({ lock: true }); const was = copy(doc()), mine = copy(doc()); [J1, G1, G2J, G3J].forEach((id) => { const k = mine.kpis.find((y) => y.id === id); k.unit = 'mA/cm²'; k.target = k.target * 1000; }); mine.kpis.find((y) => y.id === J1).target = 400;
    s.ns.APP_REVISE(s.c, { docId: FC, objId: OBJ, samples: true, steps: [{ was: was, mine: mine }] }).fn(); s.render();
    s.eq('the sheet, with it made: converted, and the one typed again as it was typed', [sheet(), [J1, G1, G2J, G3J].map((id) => ln(id).u.v), ln(J1).tv2, ln(G1).target], ['port.rule', ['mA/cm²', 'mA/cm²', 'mA/cm²', 'mA/cm²'], '400', '≥ 380 mA/cm²']);
  });
} else {
  /* ================================================================= My Projects */
  open({}, M);
  const mine = () => s.vals.port.mine;
  s.step('Your portal samples: every one Maya analyzed this quarter, and where it went', () => {
    s.clean('my projects');
    s.eq('how many, and how many count', [mine().count, mine().sub], ['13', 'Q4 2026. 8 count toward 1 objective, 5 don’t.']);
    s.eq('the newest six', mine().rows.map((r) => r.name.slice(7)), ['LR-SSC-13', 'LR-SSC-11', 'GDL-TRIAL-A', 'LR-SSC-09', 'LR-SSC-08', 'LR-SSC-06']);
    s.eq('what each does', mine().rows.slice(0, 4).map((r) => [r.st, r.isNew]), [['Counts', true], ['Counts', true], ['Doesn’t count', false], ['Counts', false]]);
    s.click('Show all 13'); s.eq('all', mine().rows.length, 13);
    const at = (n) => mine().rows.find((r) => r.name.slice(7) === n);
    s.eq('left out, not built as asked', [at('LR-SSC-05').say, at('N211-REF-02').say, at('LR-SSC-02').st], ['Left out by Maya: the gasket leaked, so its crossover isn’t the membrane’s', 'Base membrane is N211, not HP6-12', 'Doesn’t count']);
    s.click('Show the newest 6'); s.click('key:port.mineGo', { nth: 0 });
    s.ok((s.c.state.toasts || []).some((t) => t.text === 'Opens the objective’s samples in Execution.'), 'its samples, in Execution');
  });
  s.step('Erin’s: one has no cell build', () => {
    open({}, E); const r = mine().rows.find((x) => x.name.slice(7) === 'LR-SSC-04');
    s.eq('it needs one', [r.st, r.say, r.act], ['Needs its build', 'No cell build in the portal, so it can’t count', 'Add its build']);
    s.click('Add the build of 261005_LR-SSC-04 in the portal'); s.ok((s.c.state.toasts || []).some((t) => /^Opens 261005_LR-SSC-04 in the Analysis Portal/.test(t.text)), 'opens it there');
  });
  s.step('What each does, with one KPI set apart from the toggle', () => {
    const put = (change) => open({ data: (D) => { change(D.docs[FC]); const R = s.ns.RD, em = R.withPortfolio(D.portfolio, Object.assign({ 'DIV-FC': D.docs[FC] }, D.spec)); R.portal.put(D.docs[FC], R.portal.changes(em, 'DIV-FC', OBJ, R.portal.samples(D.analysis), TODAY)); } }, M) && s.click('Show all 13');
    const at = (n) => mine().rows.find((r) => r.name.slice(7) === n).say;
    put(() => {}); s.eq('each its best', [at('LR-SSC-09'), at('LR-SSC-06')], ['The best so far: current density at 0.6 V. It passed SG-A1, “Show 0.38 A/cm² once”. SG-A3 reads it too', 'Counts for all 5 KPIs; other samples read better']);
    put((d) => { d.kpis.find((k) => k.id === J1).follow.way = 'stat'; });
    s.eq('one a statistic', [at('LR-SSC-11'), at('LR-SSC-13'), at('LR-SSC-06')], ['The best so far: high-frequency resistance; in the statistic for current density at 0.6 V. SG-A2 and SG-A3 read it too', 'In the statistic for current density at 0.6 V. SG-A2 and SG-A3 read it too', 'Counts for all 5 KPIs; other samples read better']);
    put((d) => { d.portal[OBJ].mode = 'one'; d.kpis.find((k) => k.id === J1).follow.way = 'best'; });
    s.eq('one sample for the others', [at('LR-SSC-11'), at('LR-SSC-09')], ['The sample 4 KPIs share. SG-A2 and SG-A3 read it too', 'The best so far: current density at 0.6 V. It passed SG-A1, “Show 0.38 A/cm² once”. SG-A3 reads it too']);
    put((d) => { d.portal[OBJ].mode = 'stat'; });
    s.eq('all statistics', [at('LR-SSC-13'), at('LR-SSC-01')], ['In the statistics of all 5 KPIs. SG-A2 and SG-A3 read it too', 'Counts, but newer samples took its place']);
  });
  s.step('Someone with no samples here, or an objective that doesn’t follow: no panel', () => {
    open({}, TORU); s.ok(!mine(), 'none of Toru’s'); open({ follow: false }, M); s.ok(!mine(), 'nothing follows');
  });
  s.step('Many samples behind one: ten, then all; an objective that reads electrolyzers too', () => {
    const putAll = (D, objs) => { const R = s.ns.RD; objs.forEach((id) => { const em = R.withPortfolio(D.portfolio, Object.assign({ 'DIV-FC': D.docs[FC] }, D.spec)); R.portal.put(D.docs[FC], R.portal.changes(em, 'DIV-FC', id, R.portal.samples(D.analysis), TODAY)); }); };
    open({ both: 'best', data: (D) => { D.docs[FC].portal[OBJ].mode = 'stat'; D.docs[FC].kpis.find((k) => k.id === V1).follow.of = 'all'; putAll(D, [OBJ, CELLS.OB]); } }, E);
    const r = mine().rows.find((x) => /ELX-HP6-12-01/.test(x.name)); s.eq('Erin’s electrolyzer counts where they are read', [r.st, r.obj, r.say], ['Counts', 'Publish the HP6-12 data sheet', 'Counts for 2 of 4 KPIs; other samples read better. SG-A1 reads it too']);
    s.click('Expand all'); const l = () => s.vals.sh.rows.filter((x) => x.isReads).map((x) => x.rd2).find((x) => x.hasMore);
    s.eq('ten of eleven', [l().chips.length, l().more], [10, '1 more']); s.click('1 more'); s.eq('all', [l().chips.length, l().more], [11, 'Show 10']); s.clean('all of them');
  });
  s.step('A KPI’s samples in the tree', () => {
    open({ data: (D) => { const R = s.ns.RD, em = R.withPortfolio(D.portfolio, Object.assign({ 'DIV-FC': D.docs[FC] }, D.spec)), ch = R.portal.changes(em, 'DIV-FC', OBJ, R.portal.samples(D.analysis), TODAY); R.portal.put(D.docs[FC], ch); } }, M);
    s.click('Expand all'); s.clean('the tree');
    const l = s.vals.sh.rows.filter((r) => r.isReads).map((r) => r.rd2);
    s.eq('under each KPI and gate target, the samples it reads', [l.length, l[0].chips.map((x) => x.v + ' ' + x.name), l[0].what, s.els.filter((e) => /(^| )mine-rrow( |$)/.test(e.attrs.class || '')).length], [10, ['0.391 LR-SSC-09, Oct 8'], 'Fuel cell polarization curve, j @ 0.6 V, measured in A/cm², at 80 °C, 20% RH, 150 kPa', 10]);
    const v = s.all((e) => e.on.onClick && /j|0\.391/.test(textOf(e)) && /0\.391 A\/cm²/.test(textOf(e)))[0]; s.ok(v, 'its value is in the tree');
    s.fire(v, 'onClick'); s.ok(s.see('261008_LR-SSC-09') && s.see('Read by the objective'), 'and its samples open under it'); s.clean('its samples');
    s.click('key:port.toTab'); s.ok((s.c.state.toasts || []).some((t) => t.text === 'Opens the objective’s samples in Execution.'), 'to Execution');
    s.click('key:mine.rowValue@k:' + OBJ + ':' + G2J); s.click('Pick by hand'); s.check('Read 261009_LR-SSC-11', false); s.eq('a gate’s picked from here', reads(G2J), ['LR-SSC-10', 'LR-SSC-13']);
    s.ok(!/more samples? due/.test(JSON.stringify(s.vals.sh.rows.map((r) => r.due || ''))), 'none is due for a check-in, though two of the three are in');
    const o = s.ns.PORT.readsOf(s.c, kpi(J1)); doc().objectiveState = (doc().objectiveState || []).concat([{ objectiveId: OBJ, status: 'achieved', closedAt: TODAY }]); bump();
    s.eq('once the objective has ended, its values are the ones it closed with: nothing of the portal under them', [!!o, s.ns.PORT.readsOf(s.c, kpi(J1)), s.vals.sh.rows.filter((r) => r.isReads).length], [true, null, 0]);
  });
}

/* ---- every handler of the module's templates was fired */
(() => {
  const sites = [];
  const src = require('fs').readFileSync(FILE, 'utf8').split('\n');
  src.forEach((line, i) => { if (/data-help="port\./.test(line)) { const re = /<(button|select|input)\b[^>]*data-help="(port\.[a-zA-Z]+)"[^>]*>/g; let m; while ((m = re.exec(line))) sites.push([i + 1, m[2], m[1]]); } });
  const off = (s.parsed && s.parsed.offset) || 0;
  const lines = new Set([...fired].map((x) => Number(x.split('@')[1])));
  /* the samples behind a KPI are drawn wherever a KPI table is; an initiative's own KPIs, a new gate's targets and the draft of
     Revise plan never follow the portal, so nothing opens there */
  const NEVER = (l) => { for (let i = l - 1, d = 0; i >= 0; i--) { const m = src[i].match(/<!--src:([^ >]+?)-->|<!--\/src-->/g) || []; for (let j = m.length - 1; j >= 0; j--) { if (m[j] === '<!--/src-->') d++; else if (d) d--; else if (/\/slot-/.test(m[j])) return /initm\/slot-ov-foot|gates\/slot-sheets/.test(m[j]); } } return false; };
  const missing = sites.filter((x) => !lines.has(x[0]) && !lines.has(x[0] - off));
  if (process.env.SITES) console.log(sites.length + ' handler sites, not fired: ' + JSON.stringify(missing));
  if (!process.env.RD_RULES_DIR) s.eq('every button and choice of the module was used at least once', missing.filter((x) => !NEVER(x[0])), []);
})();
done();

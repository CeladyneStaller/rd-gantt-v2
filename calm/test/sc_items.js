/* The item cards' content (December 9, 2026; kit/items.js, claude/item-hover-cards.md, the canvas "R&D suite: hover
   cards for items"). Each kind's card on the sample (Tuesday October 13, 2026), in the words and numbers the canvas
   drew and its page uses, checked against the engine where a number comes from it. Run on every board:
     node test/sc_items.js out/Main.dc.html   (and Sales-A, Mine-A, Plan-A, Orders-A, Spec-A)
   A card is read as the help module draws it (ITEMS.shape), flattened to lines of text. */
const { Sim, done } = require('./dc');

const file = process.argv[2] || 'out/Main.dc.html';
const s = new Sim(file);
const APP = s.c.APP, I = s.ns.ITEMS, RD = s.ns.RD, F = s.ns.F;
console.log('board:', file, 'app:', APP);

/* a card as lines: the first line is left to the help module (tested in test/sc_help.js) */
function text(kind, id, key) {
  const c = I.card(s.c, kind, id, { key: key || '', page: '', app: APP });
  if (!c) return null;
  const sh = I.shape(c, { kind: I.kindOf(kind).label });
  const sg = (l) => l.map((g) => g.t).join('');
  const out = [(sh.code ? sh.code + ' ' : '') + sh.name, sh.sub];
  sh.parts.forEach((p) => {
    if (p.isStatus) out.push('status: ' + (p.hasPill ? p.pill + ', ' : '') + p.items.map((x) => x.word).join(', ') + (p.tags.length ? ' [' + p.tags.map((t) => t.t).join('] [') + ']' : ''));
    if (p.isScore) out.push('score: ' + p.num + ' ' + p.word + ' | ' + p.lines.map((l) => l.t).join(' / '));
    if (p.isValue) out.push('value: ' + p.num + ' | ' + p.line1 + ' | ' + p.line2);
    if (p.isBar) out.push('bar: ' + sg(p.left) + ' | ' + p.right);
    if (p.isRows) { out.push('rows: ' + p.head + ' | ' + p.right); p.items.forEach((r) => out.push('  ' + (r.hasCode ? r.code + ' ' : '') + r.name + ' = ' + r.value + (r.hasSmall ? ' (' + r.small + ')' : ''))); }
    if (p.isGates) out.push('gates: ' + p.label + ' ' + p.tracks.map((t) => t.w + ':' + t.dots.map((d) => (d.isOk ? 'ok' : (d.cls.replace('itc-gd', '').trim() || 'n') + d.n)).join(',')).join(' '));
    if (p.isSteps) out.push('steps: ' + p.items.map((x) => (x.isDone ? 'done' : x.cls.indexOf(' on') >= 0 ? 'on' : '-') + (x.hasLabel ? ' ' + x.label : '')).join(', ') + (p.hasCap ? ' | ' + sg(p.left) + ' | ' + p.right : ''));
    if (p.isFacts) p.items.forEach((f) => out.push(f.label + ': ' + sg(f.v)));
    if (p.isQuote) out.push('quote: ' + (p.hasK ? p.qk + ' ' : '') + p.text);
    if (p.isAtt) out.push('att: ' + p.cls.replace('itc-att t-', '') + ' ' + sg(p.text));
  });
  return out.filter((x) => x !== '');
}
/* a card has these lines, in this order (other lines may come between) */
function has(label, kind, id, want, key) {
  const got = text(kind, id, key);
  if (!got) { s.ok(false, label + ': ' + kind + ':' + id + ' draws no card'); return; }
  let i = 0;
  const miss = [];
  want.forEach((w) => { const j = got.indexOf(w, i); if (j < 0) miss.push(w); else i = j + 1; });
  s.ok(!miss.length, label + (miss.length ? '\n     missing: ' + JSON.stringify(miss) + '\n     card:    ' + JSON.stringify(got) : ''));
}
const XS = APP === 'exec' || APP === 'sales' || APP === 'mine';
/* an objective's card says how its score moved since last week, in the apps that show scores over time (December 23) */
const SINCE = (t) => (s.ns.TR ? ' / ' + t : '');

/* ---------------------------------------------------------------------------------------------- shared: the kit */
s.step('every kind this app registers is named, and the kit’s two are here', () => {
  s.ok(I.kinds().indexOf('obj') >= 0 && I.kinds().indexOf('gate') >= 0, 'objective and stage-gate: ' + I.kinds().join(', '));
  s.eq('each kind has a label', I.kinds().filter((k) => !I.kindOf(k).label), []);
  s.eq('an unknown item draws nothing', [I.card(s.c, 'obj', 'OBJ-NOPE', {}), I.card(s.c, 'nope', 'x', {})], [null, null]);
  s.eq('kind:id', [I.parse('kr:KR-1'), I.parse('exp:OBJ-1|t|e'), I.parse('nope'), I.parse(':x'), I.parse('x:')], [{ kind: 'kr', id: 'KR-1' }, { kind: 'exp', id: 'OBJ-1|t|e' }, null, null, null]);
});
if (APP !== 'usage') s.step('the objective: score against time used, key results, gates by workstream, then what needs attention', () => {
  has('OBJ-EL-2026Q4-01, as on Execution’s canvas board', 'obj', 'OBJ-EL-2026Q4-01', [
    'OBJ-EL-2026Q4-01 Qualify the 10-cell short stack for durability testing',
    'Toru Hayashi · Oct 1 to Dec 18 · 66 days left',
    'score: 73 At risk | Mean of 3 key results · 91 without the partial discount' + SINCE('Up 58 since last week, from 15'),
    'bar: Today, 15% of the time used | On schedule, Dec 18',
    'rows: Key results | Score',
    '  KR1 Demonstrate cell-to-cell uniformity across the 10-cell build = 35',
    '  KR2 Validate the accelerated stress-test protocol v2 = 84',
    '  KR3 Hold H₂-in-O₂ crossover under 1% at 30 bar = 100',
    'gates: Gates 1 of 5 passed A:ok,prog2,n3 B:n1,n2',
    'att: bad 6 RAID log items need attention, of 16']);
  has('OBJ-FC-2026Q4-02: the schedule alarm comes first', 'obj', 'OBJ-FC-2026Q4-02', [
    'Maya Okafor · Oct 5 to Dec 11 · 59 days left', 'score: 45 Off track | Mean of 1 key result' + SINCE('Up 35 since last week, from 10'), 'bar: Today, 12% of the time used | Planned Dec 11',
    'gates: Gates 0 of 2 passed A:n1,n2', 'att: bad 18 days behind schedule, past the 10-day alarm']);
  has('OBJ-FC-2026Q4-01: nothing in its RAID log, so its worst open risk', 'obj', 'OBJ-FC-2026Q4-01', [
    'score: 79 At risk | Mean of 2 key results · 99 without the partial discount' + SINCE('Up 63 since last week, from 16'), 'gates: Gates 2 of 5 passed A:ok,ok,n3 B:n1,n2',
    'att: warn Medium risk open: Coating defects on the roll-to-roll line, RPN 160']);
  /* the RAID log's count is the RAID log's head fact (mods/raid RAID.sum) where that module is on the page */
  if (typeof s.ns.RAID !== 'undefined' && s.ns.RAID) {
    ['OBJ-EL-2026Q4-01', 'OBJ-BD-2026Q4-01', 'OBJ-FC-2026Q4-01'].forEach((id) => {
      const x = I.octx(s.c, id);
      const sum = s.ns.RAID.sum(s.c, { doc: x.doc, objId: id, today: x.today, docKey: x.docKey, P: x.P });
      const mine = I.raid(s.c, x);
      s.eq(id + ': the RAID log’s count, as its head counts it', [mine.total, mine.n], [sum.total, sum.n]);
    });
  }
  const x = I.octx(s.c, 'OBJ-EL-2026Q4-01');
  s.eq('its score is the engine’s', Math.round(RD.objectiveScore('OBJ-EL-2026Q4-01', x.em)), 73);
});
if (APP !== 'usage') s.step('the stage-gate: status in the Gates tab’s words, readiness, targets, a high risk on it', () => {
  has('SG-A2, as on the canvas', 'gate', 'SG-EL-2026Q4-01-2', [
    'SG-A2 Durability screen, 500 h', 'Workstream A, Durability: 2nd of 3, chained',
    'status: In progress [Partial] [Moved in v2 (+7 days)]',
    'bar: Readiness 75%: 1 of 2 targets met, 1 partial | Planned Nov 13',
    'rows: Targets | ', '  Voltage decay rate = 8.433 µV/h (≤ 10 µV/h)', '  H₂ in O₂ after 500 h = 0.71% (≤ 1%)',
    'att: bad High risk open on it: Seal creep at 80 °C lets hydrogen into the oxygen loop, RPN 216']);
  has('SG-A1: passed', 'gate', 'SG-EL-2026Q4-01-1', ['SG-A1 Build and leak-test the stack', 'status: Passed', 'bar: Passed Sep 30 | Planned Oct 2']);
});
if (XS) s.step('a key result: its status by pace on Key results, by score elsewhere (H-6)', () => {
  has('KR1 on Key results', 'kr', 'KR-EL-2026Q4-01-1', ['KR1 Demonstrate cell-to-cell uniformity across the 10-cell build', 'KPI-based · due Dec 18, in 66 days',
    'score: 35 On track | Ahead of pace · 88 without the discount', 'rows: KPIs | 0 of 2 on target, 2 partial',
    '  Cell voltage at 2 A/cm² = 1.825 V (≤ 1.85 V)', '  High-frequency resistance = 80 mΩ·cm² (≤ 60 mΩ·cm²)'], 'kr.row');
  has('KR1 on the Overview', 'kr', 'KR-EL-2026Q4-01-1', ['score: 35 Off track | 20 pts ahead of pace · 88 without the discount'], 'review.open');
  has('a % key result: what it counts for', 'kr', 'KR-EL-2026Q4-01-2', ['% completion, set by hand · due Dec 18, in 66 days', 'Counts for: 1 of the 3 key results its score is the mean of'], 'review.open');
  has('a milestone key result: its steps', 'kr', 'KR-EL-2026Q4-02-2', ['KR-M1 Qualify the second-source bipolar plate', 'Milestone steps · due Oct 30, in 17 days', 'rows: Steps | 1 of 3 done',
    '  Samples received and inspected = Done', '  Contact resistance screening = 60% (due Oct 30)'], 'kr.row');
  const st = (RD.milestoneLiveSteps(s.c.D.docs['EXEC-DIV-EL'].keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-2'), s.c.ctx.em) || [])[1];
  if (st) has('a milestone step', 'mstep', 'KR-EL-2026Q4-02-2/' + st.id, ['Step 2 of ' + (s.c.D.docs['EXEC-DIV-EL'].keyResults.find((k) => k.id === 'KR-EL-2026Q4-02-2').steps || []).length + ' ' + st.name]);
});
if (XS) s.step('a KPI and a gate target: status, value against target and how it’s taken, its readings', () => {
  has('a statistical KPI', 'kpi', 'KPI-EL-2026Q4-01-1-1', ['Cell voltage at 2 A/cm²', 'KPI of KR1 · Demonstrate cell-to-cell uniformity across the 10-cell build',
    'status: On track [Partial]', 'value: 1.825 V | Target ≤ 1.85 V | Average, 4 of 10 samples', 'rows: Latest readings | Scores 40 · 6 to go',
    '  Oct 13, 2:00 PM · Toru · Analysis = 1.84 V']);
  has('a gate target', 'kpi', 'KPI-EL-2026Q4-01-5-1', ['Voltage decay rate', 'Target of SG-A2 · Durability screen, 500 h', 'status: On track [Partial]', 'value: 8.433 µV/h | Target ≤ 10 µV/h | Average, 3 of 6 samples']);
  const c = I.card(s.c, 'kpi', 'KPI-EL-2026Q4-01-5-1', { key: 'kpi.name' });
  s.eq('a gate target says so', c && c.kindLabel, 'Gate target');
  s.eq('on a value, a statistical KPI opens its readings (H-4)', I.card(s.c, 'kpi', 'KPI-EL-2026Q4-01-1-1', { key: 'kpi.value' }).act, s.c.isRo() ? 'Click to see its readings' : 'Click to see its readings and add one');
});
if (XS) s.step('a kanban tile: its stage clock, the stages it has cleared, who has it, its swimlane', () => {
  has('a tile', 'tile', 'tile-bpp', ['Bipolar plate, second source', 'Component lock › Stack hardware' + (APP === 'exec' ? '' : ' · Lock Tera 25-30-R5 components'), 'status: At risk [1 gate passed late]',
    'bar: Samples in test: 19 of 21 days used | Was due Oct 9', 'steps: done Spec drafted, on Samples in test, - Qualified, - Released', 'Assigned to: Toru Hayashi', 'In this stage: Since Sep 24', 'Swimlane: 21 days per stage, due Nov 20']);
  has('a Sales tile', 'tile', 'tile-desert', ['High Desert Co-op', 'status: At risk', 'bar: Proposal: 12 of 14 days used | Stage due Dec 4', 'Assigned to: Corey Staller', 'In this stage: Since Oct 1']);
});
if (XS) s.step('the RAID log: a risk, an evidence experiment, an assumption, an issue and a dependency', () => {
  has('a risk', 'risk', 'r_el_seal', ['SG-A2 Seal creep at 80 °C lets hydrogen into the oxygen loop', 'On SG-A2, Durability screen, 500 h, due Nov 13', 'status: RPN 216, High, Mitigating',
    'rows: Causes, worst first | RPN', '  PTFE creeps above 70 °C under the 30 N·m clamp load = 216 (Open)'].concat(APP === 'exec' || APP === 'mine' ? ['Evidence: 3 experiments: 1 confirmed, 2 not concluded'] : []));
  has('a risk that happened', 'risk', 'r_el_cell7', ['status: RPN 105, Medium, Open', '  Membrane pinched during assembly = 108 (Resolved)', 'Happened: Oct 9: raised as I1']);
  has('an evidence experiment', 'evx', 'fx_seal01', ['EXP-1 PTFE gaskets lose compression above 70 °C; EPDM holds it', 'Evidence for cause 1 · PTFE creeps above 70 °C under the 30 N·m clamp load',
    'status: Confirmed [7 of 8 values]', 'rows: Compression set · Leak rate | ', '  PTFE-1 = 12.4% · 0.8 sccm', '  EPDM-2 = 4.6% · —', 'quote: Showed PTFE lost about 12% compression set; EPDM held under 5%. Cells 6 to 8 move to EPDM for the rebuild.']);
  if (typeof s.ns.RAID === 'undefined' || !s.ns.RAID) return;
  has('an assumption', 'asm', 'a_OBJ-EL-2026Q4-01_4', ['A4 The second PTL source ships spares within 6 weeks of an order', 'Priya Natarajan checks it', 'status: To check',
    'Rides on it: A rebuild in time for the 1,000 h hold if cell 7 has to come apart', 'How we’ll check: Get the lead time from the supplier in writing', 'Check by: Oct 9, 4 days ago', 'att: bad Its check is 4 days overdue']);
  has('an issue', 'iss', 'i_OBJ-EL-2026Q4-01_1', ['I1 Cell 7 climbed another 15 mV after the 100 h re-torque', 'From a risk that happened: “Cell 7 runs 40 mV above the stack average”',
    'status: High, In progress', 'Owner: Toru Hayashi', 'Raised: Oct 9, open 4 days', 'Fix by: Oct 16, in 3 days', 'Blocks: KR1SG-A2', 'att: info Next: Pull cell 7 and check PTL contact pressure with pressure film']);
  has('a dependency', 'dep', 'd_OBJ-EL-2026Q4-01_2', ['D2 Membrane from the 50 m run for the 1,000 h stack', 'Ten sheets, 15 × 15 cm', 'status: Late',
    'From: SG-A350 m continuous run, in Run full roll-to-roll membrane production', 'Needed by: Nov 2 · planned Nov 6', 'att: bad Arrives 4 days after you need it']);
});
if (APP === 'exec' || APP === 'mine') s.step('the logic tree: an experiment, a key read and a tree', () => {
  const T = s.c.D.docs['EXEC-DIV-EL'].etbTrees['OBJ-EL-2026Q4-01'].trees;
  const t = T.find((x) => x.tid === 't_cell7');
  const e2 = Object.keys(t.experiments).find((k) => /compress/i.test(t.experiments[k].hypothesis || '') && k !== t.root_experiment_id);
  has('an experiment', 'exp', 'OBJ-EL-2026Q4-01|t_cell7|' + e2, ['Cell 7 voltage outlier · after EXP-1 › Outlier confirmed', 'status: In progress', 'rows: Key reads | 2 of 3 measured', 'att: warn Trending toward: Compression was the cause, provisional']);
  const kr = t.experiments[e2].key_reads.find((k) => /deviation/i.test(k.name || ''));
  if (kr) has('a key read', 'kread', 'OBJ-EL-2026Q4-01|t_cell7|' + e2 + '|' + kr.id, ['Cell 7 deviation from stack mean', 'status: 1 of 3 reads', 'value: 12 mV | Passes at ≤ 15 mV | Average of the reads so far', 'rows: Readings | Conclude opens at 3 of 3', '  Entered by hand = 12 mV']);
  const t2 = T.find((x) => x.tid !== 't_cell7');
  has('a tree', 'tree', 'OBJ-EL-2026Q4-01|' + t2.tid, [t2.name, 'status: In progress [No errors]', 'att: ok Matched: Margin holds. Ready to conclude.']);
});
if (XS || APP === 'orders') s.step('an order: status, its steps with the one it’s on, who it waits on, when it ships', () => {
  has('PO-1043', 'order', 'ord-1043', ['PO-1043 Ridgeline Power', '2 × Tera 25-30-R5 · $186,000 · Built to order', 'status: At risk',
    'steps: done, on, -, -, -, -, - | Technical agreement, step 2 of 7 | Due Oct 14', 'Ship by: Dec 11, need']);
  has('PO-1041 while it ships', 'order', 'ord-1041', ['PO-1041 Tamarack Energy', 'status: On track [Step 4 of 7]', 'bar: Shipped 20 of 40 m² | The rest by Oct 16', 'Ship by: Oct 16, want']);
});
if (APP === 'plan') s.step('Planning: a milestone, an initiative, a division, a unit, a model and a product, in Planning’s words', () => {
  has('a milestone', 'ms', 'MS-FC-01-01', ['HP-01 Pilot line ready for customer audit', 'Roll-to-roll membrane scale-up, for HP membrane HP6-12', 'score: 64 Off track | Pending, in 59 days',
    'Planned: Dec 11, effective Dec 18, 7 days later', 'TRL / MRL: 5 / 4', 'rows: KPI | ', '  Continuous run length = 32 m (≥ 50 m)']);
  s.eq('for the CTO it opens in the editor; for a viewer its lineage', [I.card(s.c, 'ms', 'MS-FC-01-01', { key: 'pms.edit' }).act], [s.c.ctx.ro ? 'Click to see its lineage' : 'Click to open in the editor']);
  /* an initiative with a target read (December 15): its target score leads, by its pace; both scores; a bar to it, ticked */
  has('an initiative', 'init', 'INIT-FC-01', ['INIT-FC-01 Roll-to-roll membrane scale-up', 'Initiative in Fuel Cell, Jul 1 to Mar 31, 2027',
    'score: 58 On track | From its target: 38% of the way through, 20 points ahead of pace / Its objectives: 89, on track / Projected end Mar 31, 2027',
    'bar: Today, 38% of the time used | Planned Mar 31, 2027',
    'rows: 3 objectives, 2 milestones | ', '  Qualify HP6-12 at 80 °C = Achieved', '  Run full roll-to-roll membrane production = 79', '  Scale coated MEA to 300 cm² = Not started', '  HP-01 Pilot line ready for customer audit = 64 (+7 days)']);
  has('an initiative its target leads though its objectives are red', 'init', 'INIT-EL-01', ['INIT-EL-01 Tera component lock', 'Initiative in Electrolyzer, Jul 1 to Dec 31',
    'score: 97 On track | From its target: 57% of the way through, 41 points ahead of pace / Its objectives: 63, off track / Projected end Dec 31', 'bar: Today, 57% of the time used | Planned Dec 31']);
  const bar = (id) => { const c = I.card(s.c, 'init', id, { key: '', page: '', app: APP }); return c ? I.shape(c, { kind: 'Initiative' }).parts.find((p) => p.isBar) || null : null; };
  const tb = bar('INIT-EL-01'), ipT = RD.initiativeScoreParts('INIT-EL-01', s.c.ctx.P, s.c.ctx.em, s.c.ctx.today);
  s.eq('its bar is the target score, its tick the time used', tb && [tb.fillCls, tb.fillStyle, tb.hasTick, tb.tickStyle], ['fill t-ok', 'width:' + Math.round(ipT.target) + '%', true, 'left:calc(' + Math.round(ipT.elapsed * 10) / 10 + '% - 1px)']);
  has('an initiative with no targets: its objectives, as before', 'init', 'INIT-FC-02', ['INIT-FC-02 Low-humidity durability', 'score: 35 Off track | From its objectives: no targets / Projected end Jun 30, 2027']);
  s.eq('…and no bar', bar('INIT-FC-02'), null);
  has('a division', 'div', 'DIV-FC', ['DIV-FC Fuel Cell', 'R&D division in Technical', 'score: 62 Off track | Overall, every quarter', 'By quarter: Q3 2026 100, Q4 2026 50, Q1 2027 —', 'Holds: 2 initiatives, 5 objectives, 2 milestones']);
  has('a unit', 'unit', 'UNIT-TECHNI', ['UNIT-TECHNI Technical', 'rows: Divisions | Score']);
  has('a model', 'model', 'MDL-FC-1-1', ['MDL-FC-1-1 HP6-12', 'Model of HP membrane, Prototype', 'score: 75 At risk | Spec conformance, the mean of 5 specifications', '  S3 Low-humidity performance = 40', 'Objectives: Overall 62 · Q3 2026 100 · Q4 2026 50']);
  has('a product', 'prod', 'PRD-FC-1', ['PRD-FC-1 HP membrane', 'Product in Fuel Cell, 1 model', '  HP6-12, Prototype = 75% (conformance)', 'Spec conformance: 75%, the mean of its models']);
});
if (APP === 'spec') s.step('Product spec: a model, a product, a specification, a component and its metric, a product KPI', () => {
  has('a model', 'model', 'MDL-EL-1-1', ['MDL-EL-1-1 Tera 25-30-R5', 'Model of Tera stack · Pilot · Grid-scale PEM electrolysis, 30 bar output', 'score: 94 On track | Spec conformance, the mean of 4 specifications',
    '  S1 Rated stack power = 96', '  S4 Gas purity = 100', 'Components: 4, 3 conformant', 'Objectives: Overall 63 · Q4 2026 63']);
  has('a product', 'prod', 'PRD-EL-1', ['PRD-EL-1 Tera stack', 'Product in Electrolyzer · 1 model', '  Tera 25-30-R5 · Pilot = 94% (conformance)', 'Spec conformance: 94%, the mean of its models']);
  has('a specification', 'spec', 'KR-EL-1-1-3', ['S3 Voltage degradation', 'Specification of Tera 25-30-R5 · single metric', 'score: 81 Meets | Counts toward the model’s 94', 'rows: Metric | ', '  Decay at 2 A/cm² = 6.2 µV/h (≤ 5 µV/h)']);
  has('a component', 'comp', 'SG-EL-1-1-4', ['C4 End plates and compression', 'Component of Tera 25-30-R5', 'score: 48 Off target | Scored on its own specifications', '  Compression uniformity = 87% (≥ 90%, 2 of 4 readings)', 'Notes: Has notes']);
  const pk = (s.c.ctx.P.kpis || []).find((k) => k.hostType === 'product' && k.hostId === 'PRD-EL-1');
  if (pk) has('a product KPI', 'pkpi', pk.id, [pk.name, 'Product KPI of Tera stack']);
});
if (APP === 'mine') s.step('My Projects: the kit’s objective card, the same as Execution’s', () => {
  has('OBJ-FC-2026Q4-02, as on the canvas’ My Projects board', 'obj', 'OBJ-FC-2026Q4-02', ['score: 45 Off track | Mean of 1 key result' + SINCE('Up 35 since last week, from 10'), 'att: bad 18 days behind schedule, past the 10-day alarm']);
  has('KR1 of it, by score', 'kr', 'KR-FC-2026Q4-02-1', ['KR1 Identify the dominant degradation mechanism', '% completion, set by hand · due Dec 11, in 59 days', 'score: 45 Off track | 33 pts ahead of pace, 12% of time elapsed', 'Counts for: All of the objective’s score'], 'mine.rowValue');
});

/* December 16: a model and its product with a linked specification (26.5 kW posted in Execution reaches it), as Product
   spec's model page scores them. In Product spec, another division picked, the cards read the same */
if (APP === 'plan' || APP === 'spec') s.step('a model and its product with a linked specification, as Product spec’s model page scores them (December 16)', () => {
  const LINKED = require('./linked_kpis');
  s.c.mutate((D) => LINKED.chain.apply(D), { quiet: true });
  if (APP === 'spec') s.c.setState({ divId: 'DIV-FC', productId: '', modelId: '' });
  s.render();
  has('the model', 'model', 'MDL-EL-1-1', ['score: 95 On track | Spec conformance, the mean of 5 specifications', '  S5 Stack power at rated load = 100']);
  has('its product', 'prod', 'PRD-EL-1', ['Spec conformance: 95%, the mean of its models']);
});
/* December 16: a whole number never rounds up into a better band: a model at 79.6% conformance, a gate 79.6% ready */
if (APP === 'plan' || APP === 'spec') s.step('a model at 79.6% conformance reads 79, at risk (December 16)', () => {
  s.c.mutate((D) => {
    const sp = D.spec['SPEC-DIV-EL'], keep = sp.keyResults.find((k) => k.objectiveId === 'MDL-EL-1-1');
    sp.keyResults = sp.keyResults.filter((k) => k.objectiveId !== 'MDL-EL-1-1' || k === keep);
    Object.assign(keep, { trackingType: 'percentage', progress: 79.6 });
  }, { quiet: true });
  s.render();
  has('the model', 'model', 'MDL-EL-1-1', ['score: 79 At risk | Spec conformance, the mean of 1 specification']);
  has('its product, its one model', 'prod', 'PRD-EL-1', ['Spec conformance: 79%, the mean of its models']);
});
if (APP !== 'usage') s.step('a gate 79.6% ready reads 79% (December 16)', () => {
  s.c.mutate((D) => {
    const d = D.docs['EXEC-DIV-EL'];
    d.kpis = d.kpis.filter((k) => !(k.hostType === 'stageGate' && k.hostId === 'SG-EL-2026Q4-01-2'));
    d.kpis.push({ id: 'KPI-EDGE-1', objectiveId: 'OBJ-EL-2026Q4-01', hostType: 'stageGate', hostId: 'SG-EL-2026Q4-01-2', name: 'Edge reading', targetType: 'measured', direction: 'up', target: 100, baseline: 0, unit: '%', order: 0 });
    d.kpiUpdates.push({ id: 'U-EDGE-1', kpiId: 'KPI-EDGE-1', value: 79.6, timestamp: (D.today - 1) * 86400000, note: '' });
  }, { quiet: true });
  s.render();
  has('SG-A2', 'gate', 'SG-EL-2026Q4-01-2', ['bar: Readiness 79%: 0 of 1 target met | Planned Nov 13']);
});

done();

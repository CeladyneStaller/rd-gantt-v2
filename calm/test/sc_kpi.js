/* Scenario test for the KPI module (X-kpi): KPI tables, readings and batches, provenance,
   targets, linking, Connect data, latest readings, search, read-only, Sales differences.
     node test/sc_kpi.js out/xkpi/Main.dc.html
     node test/sc_kpi.js out/xkpi/Sales-A.dc.html
   Numbers are checked against the live engine (rdcore.js, loaded separately). */
const path = require('path');
const { Sim, done } = require('./dc');
const RD = require(require('./engine_path'));

const file = process.argv[2] || 'out/xkpi/Main.dc.html';
const SALES = /Sales/.test(file);

/* ---------------------------------------------------------------- helpers */
const doc = (s) => s.c.D.docs[s.c.ctx.docKey];
const emOf = (s) => RD.withPortfolio(s.c.D.portfolio, { [s.c.ctx.divId]: doc(s) });
const api = (s) => s.c.MODS.kpi.api;
const pool = (s) => api(s).pool(s.c, s.c.ctx);
const kpi = (s, id) => doc(s).kpis.find((k) => k.id === id);
const readsOf = (s, id) => (doc(s).kpiUpdates || []).filter((u) => u.kpiId === id);
const round = (x) => (x == null ? '—' : String(Math.round(x)));
/* the value buttons are named "Post a reading for <KPI>" / "Readings for <KPI>" ("Add readings for <KPI>" before a statistical KPI has a value) */
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const POST = (name) => new RegExp('post a reading for ' + rx(name) + '$', 'i');
const READS = (name) => new RegExp('(^|: |add )readings for ' + rx(name) + '$', 'i');
/* inside the open sheet when there is one: the Overview's review table behind the Readings sheet has the same
   value buttons since October 19 (mods/review) */
const IN = (sim) => (sim.c.sheet() ? { within: 'Editor' } : undefined);
/* the visible table row (view model) of a KPI inside the open Readings sheet */
function row(s, kpiId) {
  const all = s.vals.kpi.all;
  if (!all) return null;
  for (const g of all.groups) for (const h of g.hosts) { const r = h.kt.rows.find((x) => x.id === kpiId); if (r) return r; }
  return null;
}
function tableOf(s, type, id) {
  const all = s.vals.kpi.all;
  if (!all) return null;
  for (const g of all.groups) for (const h of g.hosts) if (h.dk === 'kpi-host:' + type + ':' + id) return h.kt;
  return null;
}
/* the shell sidebar's score for an objective */
function sideScore(s, objId) {
  const o = s.c.D.portfolio.objectives.find((x) => x.id === objId);
  for (const g of s.vals.sh.objGroups) for (const x of g.objs) if (x.name === o.statement) return x.right;
  return null;
}
function openReadings(s) {
  if (s.vals.kpi.all) return;
  if (s.c.state.tab !== 'overview') s.click('Overview');
  s.click(s.c.state.ro ? 'View readings' : 'Record readings');
}
function closeSheets(s) { s.c.closeAllSheets(); s.render(); }
function setRo(s, on) {
  s.click('Settings');
  s.check('Preview the read-only view', on);
  s.click('Close');
}

if (!SALES) {
/* ========================================================= Execution */
const s = new Sim(file);
const OBJ = 'OBJ-EL-2026Q4-01';
const KR1 = 'KR-EL-2026Q4-01-1', KR3 = 'KR-EL-2026Q4-01-3';
const CV = 'KPI-EL-2026Q4-01-1-1', HFR = 'KPI-EL-2026Q4-01-1-2', XO = 'KPI-EL-2026Q4-01-3-1';
const SGA2 = 'SG-EL-2026Q4-01-2', DEC = 'KPI-EL-2026Q4-01-5-1';
s.clean('initial');

s.step('Latest readings on the Overview', () => {
  s.expect('Latest readings');
  const L = s.vals.kpi.latest;
  s.eq('latest rows', L.rows.length, 5);
  s.eq('newest reading', [L.rows[0].name, L.rows[0].val, L.rows[0].meta, L.rows[0].progress], ['Cell voltage at 2 A/cm²', '1.84 V', 'Toru, 2 hours ago', '4 of 10 samples in']);
  s.expect('Toru, 2 hours ago');
  s.expect('4 of 10 samples in');
  s.eq('latest count text', L.count, '5 of 16');
});

s.step('A latest reading opens the Readings sheet at its KPI', () => {
  s.click('key:kpi.latestRow=~Cell voltage at 2 A/cm²');
  s.eq('readings sheet', s.c.sheet().kind, 'kpi.all');
  s.ok(row(s, CV).hl, 'the KPI is highlighted');
  s.click('Done');
  s.eq('closed', s.c.state.sheets.length, 0);
});

s.step('Readings sheet shows every KPI table with engine numbers', () => {
  s.click('Record readings');
  s.expect('Readings');
  s.clean('readings sheet');
  const P = pool(s), em = emOf(s);
  [CV, HFR, XO, DEC].forEach((id) => {
    const k = P.find((x) => x.id === id);
    const pp = RD.kpiScoreParts(k, P, em);
    s.eq('score of ' + id, row(s, id).score, round(pp.score));
  });
  const cv = row(s, CV);
  s.eq('CV current', cv.cur, '1.825 V');
  s.eq('CV target', cv.crit, '≤ 1.85 V');
  s.eq('CV sample line', cv.sub, 'Average, 4 of 10 samples');
  s.eq('CV partial math', cv.math, '100 × 4/10 samples');
  s.eq('CV status', cv.stWord, 'On track');
  s.ok(cv.partial, 'CV is a partial check-in');
  const xo = row(s, XO);
  s.eq('linked KPI badge: the path up (December 4)', xo.badges.map((b) => b.label), ['Linked → Tera 25-30-R5']);
  s.eq('override tag', xo.critTag, 'Override');
  s.expect('Partial');
  /* gate numbering follows the gate tab: SG-A1, SG-A2 … */
  s.expect('SG-A2');
  /* the value buttons keep the names other modules' tests click */
  s.ok(s.has('Post a reading for H₂ in O₂', IN(s)) && s.has('Readings for Cell voltage at 2 A/cm²', IN(s)), 'value button names');
});

s.step('Post a single reading inline; KR and objective scores follow the engine', () => {
  const before = readsOf(s, XO).length;
  s.click(POST('H₂ in O₂'), IN(s));
  s.eq('editor prefilled', s.vals.kpi.all && row(s, XO).ed.v, '0.62');
  s.type('New value for H₂ in O₂', '1.25');
  s.key('New value for H₂ in O₂', 'Enter');
  s.expect('Reading posted.');
  const rs = readsOf(s, XO);
  s.eq('one reading added', rs.length, before + 1);
  const r = rs[rs.length - 1];
  s.eq('reading fields', [r.value, r.note, r.by, typeof r.timestamp, /^UPD-KPI-EL-2026Q4-01-3-1-\d+/.test(r.id)], [1.25, '', 'corey@celadyne.com', 'number', true]);
  s.ok(r.timestamp >= s.c.D.nowMs, 'timestamp is now');
  const em = emOf(s);
  s.eq('KR3 score', RD.keyResultScore(KR3, em), 80);
  s.eq('row score', row(s, XO).score, '80');
  s.eq('row status (80 is on track)', row(s, XO).stWord, 'On track');
  s.eq('sidebar objective score', sideScore(s, OBJ), round(RD.objectiveScore(OBJ, em)));
  s.clean('after posting');
});

s.step('Invalid and unchanged values post nothing', () => {
  const n0 = readsOf(s, XO).length;
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', 'abc');
  s.key('New value for H₂ in O₂', 'Enter');
  s.expect('Use a number, like 1.85.');
  s.key('New value for H₂ in O₂', 'Escape');
  s.expectNot('Use a number, like 1.85.');
  s.ok(!s.has('New value for H₂ in O₂'), 'Escape closes the editor');
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '1.25');
  s.key('New value for H₂ in O₂', 'Enter');
  s.eq('unchanged value is not posted', readsOf(s, XO).length, n0);
  /* leaving the field commits a changed value (blur), like today */
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '0.9');
  s.fire(s.find('New value for H₂ in O₂', { handler: 'onBlur' }), 'onBlur');
  s.eq('blur posts', readsOf(s, XO).length, n0 + 1);
  s.eq('blur value', readsOf(s, XO).slice(-1)[0].value, 0.9);
});

s.step('Blank clears the KPI’s own readings (confirm when more than one)', () => {
  const n = readsOf(s, XO).length;
  s.ok(n > 1, 'several own readings');
  s.click(POST('H₂ in O₂'), IN(s));
  s.eq('placeholder says blank clears', row(s, XO).ed.ph, 'Blank clears');
  s.type('New value for H₂ in O₂', '');
  /* blur with a blank field cancels: only an explicit Enter clears */
  s.fire(s.find('New value for H₂ in O₂', { handler: 'onBlur' }), 'onBlur');
  s.eq('blur does not clear', readsOf(s, XO).length, n);
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '');
  s.key('New value for H₂ in O₂', 'Enter');
  s.expect('Clear ' + n + ' readings?');
  s.click('Cancel');
  s.eq('cancel keeps readings', readsOf(s, XO).length, n);
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '');
  s.key('New value for H₂ in O₂', 'Enter');
  s.click('Clear readings');
  s.eq('all own readings cleared', readsOf(s, XO).length, 0);
  s.expect(n + ' readings cleared from “H₂ in O₂”.');
  s.undo(); s.eq('Undo: all of them are back', readsOf(s, XO).length, n);
  s.click(POST('H₂ in O₂'), IN(s)); s.type('New value for H₂ in O₂', ''); s.key('New value for H₂ in O₂', 'Enter'); s.click('Clear readings');
  s.eq('no reading now', row(s, XO).cur, 'No reading');
  s.eq('KR3 unscored', RD.keyResultScore(KR3, emOf(s)), null);
  /* a single reading clears without asking */
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '0.5');
  s.key('New value for H₂ in O₂', 'Enter');
  s.click(POST('H₂ in O₂'), IN(s));
  s.type('New value for H₂ in O₂', '');
  s.key('New value for H₂ in O₂', 'Enter');
  s.eq('single reading cleared at once', readsOf(s, XO).length, 0);
  s.expect('Reading of 0.5% cleared.');
});

s.step('Statistical readings drawer: sample, partial block, add, remove, new batch', () => {
  s.click(READS('Cell voltage at 2 A/cm²'), IN(s));
  const d = row(s, CV).drawer;
  s.ok(!!d, 'drawer open');
  s.eq('stat line', d.statLine, 'Average = 1.825 V');
  s.eq('count', d.cnt, '4 of 10 samples');
  s.eq('target', d.tgt, 'Target ≤ 1.85 V');
  s.eq('partial block', [d.pt.score, d.pt.raw, d.pt.math, d.pt.more], ['40', '100 without discount', '100 × 4/10 samples = 40', '6 more readings to a full check-in']);
  s.eq('readings newest first', d.rows.map((r) => r.v), ['1.84 V', '1.82 V', '1.83 V', '1.81 V']);
  s.expect('Partial check-in');
  /* add: joins the current batch */
  s.type('New reading for Cell voltage at 2 A/cm²', '1.79');
  s.key('New reading for Cell voltage at 2 A/cm²', 'Enter');
  s.expect('Reading added.');
  let r = readsOf(s, CV).slice(-1)[0];
  s.eq('added reading', [r.value, r.batch, r.by], [1.79, 'b_build2', 'corey@celadyne.com']);
  s.eq('5 of 10', row(s, CV).drawer.cnt, '5 of 10 samples');
  const em = emOf(s), P = pool(s);
  s.eq('CV score = engine', row(s, CV).score, round(RD.kpiScoreParts(kpi(s, CV), P, em).score));
  s.eq('KR1 score = engine', RD.keyResultScore(KR1, em) != null, true);
  s.eq('sidebar objective score', sideScore(s, OBJ), round(RD.objectiveScore(OBJ, em)));
  /* invalid */
  s.type('New reading for Cell voltage at 2 A/cm²', 'x1');
  s.click('Add reading');
  s.expect('Use a number, like 1.85.');
  /* one press removes it, with ten seconds to take it back (N-7) */
  s.click('Remove reading 1.79');
  s.expect('Reading of 1.79 V removed.');
  s.eq('removed', readsOf(s, CV).some((u) => u.value === 1.79), false);
  s.undo(); s.eq('Undo: back in its place', [readsOf(s, CV).slice(-1)[0].value, row(s, CV).drawer.cnt], [1.79, '5 of 10 samples']); s.expect('Reading of 1.79 V is back.');
  s.click('Remove reading 1.79');
  /* new batch: the next reading starts a fresh sample, earlier ones stay but stop counting */
  s.click('Start a new batch');
  s.expect('New batch started. The next reading begins a fresh sample.');
  s.eq('nothing written yet', readsOf(s, CV).length, 4);
  s.type('New reading for Cell voltage at 2 A/cm²', '1.7');
  s.click('Add reading');
  r = readsOf(s, CV).slice(-1)[0];
  s.ok(r.batch && r.batch !== 'b_build2', 'new batch id');
  const d2 = row(s, CV).drawer;
  s.eq('statistic uses the new batch only', [d2.statLine, d2.cnt], ['Average = 1.7 V', '1 of 10 samples']);
  s.eq('earlier batch dimmed', d2.rows.filter((x) => x.stale).length, 4);
  s.expect('Earlier batch');
  s.eq('engine agrees', RD.readingCount(CV, emOf(s)), 1);
  /* a second reading joins that batch */
  s.type('New reading for Cell voltage at 2 A/cm²', '1.72');
  s.click('Add reading');
  s.eq('joins the new batch', readsOf(s, CV).slice(-1)[0].batch, r.batch);
  /* Escape closes the drawer */
  s.key('New reading for Cell voltage at 2 A/cm²', 'Escape');
  s.ok(!row(s, CV).drawer, 'Escape closes the drawer');
  s.click(READS('Cell voltage at 2 A/cm²'), IN(s));
  s.click('Close readings');
  s.ok(!row(s, CV).drawer, 'Close button closes the drawer');
  s.clean('after batches');
});

s.step('Provenance chip and source row for imported readings', () => {
  const h = row(s, HFR);
  s.ok(h.chip, 'HFR shows the analysis chip');
  s.eq('chip tooltip', h.chipTitle, 'TS10-B2-C04, 80 °C, 30 barg, 2026-10-12');
  s.click('Show where the imported readings of High-frequency resistance came from');
  const p = row(s, HFR).prov;
  s.eq('provenance title', p.title, 'Imported from analysis, 5 readings');
  s.eq('provenance sample', p.rows[0], { k: 'Sample', v: 'TS10-B2-C04' });
  s.eq('provenance analysis', p.rows[1].v, 'Electrolyzer EIS, HFR');
  s.eq('provenance scale', p.rows[p.rows.length - 1].v, '×1,000 on import (was 0.086)');
  s.expect('Imported from analysis, 5 readings');
  /* stays open across re-renders, closes on a second click */
  s.render();
  s.ok(row(s, HFR).provOpen, 'still open');
  s.click('Show where the imported readings of High-frequency resistance came from');
  s.ok(!row(s, HFR).provOpen, 'closed');
});


s.step('Add a KPI: validation, then saved exactly like today', () => {
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR1 });
  s.expect('Add KPI');
  s.click('Save KPI');
  s.expect('Give the target a name.');
  s.type('Name', 'Open-circuit voltage');
  s.click('Decrease');
  s.type('Target', 'abc');
  s.click('Save KPI');
  s.expect('Use a number for the target, like 1.85.');
  s.type('Target', '1.45');
  s.type('Unit', 'V');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Save KPI');
  s.expect('KPI saved.');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('new KPI record', k, { id: RD.allocId('kpi', OBJ, ids0), objectiveId: OBJ, hostType: 'keyResult', hostId: KR1, groupId: null, isDefiner: true, name: 'Open-circuit voltage', targetType: 'demonstration', direction: 'down', target: 1.45, unit: 'V' });
  s.eq('sheet closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  const em = emOf(s);
  s.eq('unread target counts 0 in the KR', RD.keyResultScore(KR1, em) != null, true);
  s.eq('sidebar objective score', sideScore(s, OBJ), round(RD.objectiveScore(OBJ, em)));
  s.eq('new row', [row(s, k.id).cur, row(s, k.id).crit, row(s, k.id).stWord], ['No reading', '≤ 1.45 V', 'Open']);
  global.NEWK = k.id;
});

s.step('Edit target: statistical with read count, statistic and a borrowed sample', () => {
  const id = global.NEWK;
  s.click('key:kpi.name=Open-circuit voltage');
  s.expect('Edit KPI');
  s.click('Statistical');
  s.type('Read count', '0');
  s.click('Save KPI');
  s.expect('Read count must be a whole number, 1 or more (or blank).');
  s.type('Read count', '5');
  s.type('Statistic', 'median');
  const opts = s.vals.kpi.tg.readsFromOpts;
  s.ok(opts.some((o) => o.v === CV && !o.dis), 'Cell voltage is offered as a sample');
  s.ok(opts.some((o) => o.label === 'Key results' && o.dis), 'grouped by key result');
  s.type('Readings come from', CV);
  s.click('Save KPI');
  const k = kpi(s, id);
  s.eq('statistical fields', [k.targetType, k.statistic, k.readCount, k.readsFrom, k.direction, k.target, k.unit], ['statistical', 'median', 5, CV, 'down', 1.45, 'V']);
  const P = pool(s), em = emOf(s);
  const pp = RD.kpiScoreParts(k, P, em);
  s.eq('borrowed sample feeds this statistic', row(s, id).cur, (Math.round(RD.effValue(k, P, em) * 1000) / 1000) + ' V');
  s.eq('borrowed sample count', row(s, id).sub, 'Median, ' + pp.n + ' of 5 samples');
  s.eq('score = engine', row(s, id).score, round(pp.score));
});

s.step('Edit target: binary clears direction, target, unit and statistics', () => {
  const id = global.NEWK;
  s.click('key:kpi.name=Open-circuit voltage');
  s.click('Binary (pass or fail)');
  s.expectNot('Readings come from');
  s.click('Save KPI');
  const k = kpi(s, id);
  s.eq('binary record', [k.targetType, k.direction, k.target, k.unit, 'statistic' in k, 'readCount' in k, 'readsFrom' in k], ['binary', null, null, null, false, false, false]);
  s.eq('binary target text', row(s, id).crit, 'Pass');
  s.click(POST('Open-circuit voltage'), IN(s));
  s.type('New value for Open-circuit voltage', 'pass');
  s.key('New value for Open-circuit voltage', 'Enter');
  s.expect('Use 1 for pass or 0 for fail.');
  s.type('New value for Open-circuit voltage', '1');
  s.key('New value for Open-circuit voltage', 'Enter');
  s.eq('binary pass shown', [row(s, id).cur, row(s, id).score, row(s, id).stWord], ['Pass', '100', 'Met']);
});

s.step('Stacked sheets: Back returns to Readings, Close closes the top sheet, Enter saves', () => {
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR3 });
  s.eq('stacked', s.c.state.sheets.map((x) => x.kind), ['kpi.all', 'kpi.target']);
  s.click('Back');
  s.eq('back to readings', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR3 });
  s.click('Close');
  s.eq('closed the top sheet', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR3 });
  s.type('Name', 'Crossover at 10 bar');
  s.click('Decrease');
  s.type('Target', '0.5');
  s.key('Target', 'Enter');
  s.expect('KPI saved.');
  const k = doc(s).kpis.find((x) => x.name === 'Crossover at 10 bar');
  s.eq('saved with Enter', [k.hostId, k.direction, k.target], [KR3, 'down', 0.5]);
  s.click('key:kpi.name=Crossover at 10 bar');
  s.type('Name', 'Crossover at 10 barg');
  s.key('Name', 'Enter');
  s.eq('renamed with Enter', kpi(s, k.id).name, 'Crossover at 10 barg');
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR3 });
  s.click('Back');
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR3 });
  s.click('Close');
  s.eq('link sheet closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  /* the Readings sheet can sit on top of another sheet too (KPI.openAll) */
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR3 });
  api(s).openAll(s.c, s.c.ctx);
  s.render();
  s.eq('readings on top', s.c.state.sheets.map((x) => x.kind), ['kpi.all', 'kpi.target', 'kpi.all']);
  s.click('Back');
  s.click('Close');
  s.eq('back to the first readings sheet', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
});

s.step('Gate target with a range: min / max and average ± width %', () => {
  s.click('Add target', { within: 'kpi-t:all:stageGate:' + SGA2 });
  s.expect('Add gate target');
  s.type('Name', 'Plate flatness');
  s.click('Range');
  s.expect('Enter both values.');
  s.type('Minimum', '10');
  s.click('Save target');
  s.expect('Enter both the minimum and the maximum, or leave both blank.');
  s.type('Maximum', '6');
  s.expect('Full credit from 6 to 10 (width 4); zero one width outside.');
  s.type('Unit', 'µm');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Save target');
  s.expect('Gate target saved.');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('range record', [k.hostType, k.hostId, k.direction, k.target, 'rangeSpec' in k, k.unit], ['stageGate', SGA2, 'range', { lo: 6, hi: 10 }, false, 'µm']);
  s.eq('range target text', row(s, k.id).crit, '6 to 10 µm');
  s.click('key:kpi.name=Plate flatness');
  s.click('Average ± width %');
  s.type('Average', '8');
  s.click('Save target');
  s.expect('Enter both the average and the width %, or leave both blank.');
  s.type('Width %', '50');
  s.expect('Full credit from 6 to 10 (width 4); zero one width outside.');
  s.click('Save target');
  const k2 = kpi(s, k.id);
  s.eq('pct range record', [k2.target, k2.rangeSpec], [{ lo: 6, hi: 10 }, { mode: 'pct', center: 8, pct: 50 }]);
  /* reopening keeps the entry mode */
  s.click('key:kpi.name=Plate flatness');
  s.eq('round-trips the mode', [s.vals.kpi.tg.isPct, s.vals.kpi.tg.rangeCenter, s.vals.kpi.tg.rangePct], [true, '8', '50']);
  s.click('Cancel');
  /* range scoring: 100 inside, linear to 0 one width outside */
  s.click(POST('Plate flatness'), IN(s));
  s.type('New value for Plate flatness', '12');
  s.key('New value for Plate flatness', 'Enter');
  s.eq('range score', row(s, k.id).score, '50');
  s.eq('gate readiness = engine', RD.stageGateScore(SGA2, emOf(s)) != null, true);
  global.FLAT = k.id;
});

s.step('Delete a target from its sheet (confirm says what is lost)', () => {
  const id = global.FLAT;
  s.click('key:kpi.name=Plate flatness');
  s.click('Delete target', { within: 'Editor' });
  s.expect('Delete “Plate flatness”?');
  s.expect('Its 1 reading will be deleted too. You’ll have 10 seconds to undo it.');
  s.click('Delete target', { within: 'Delete “Plate flatness”?' });
  s.expect('“Plate flatness” deleted, with its reading.');
  s.eq('KPI gone', !!kpi(s, id), false);
  s.eq('readings gone', readsOf(s, id).length, 0);
  s.eq('sheet closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
});

s.step('Link a metric: tree, defaults, priority, write like today', () => {
  s.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  s.expect('Link a metric');
  const lk = s.vals.kpi.lk;
  const heads = lk.items.filter((i) => i.isHead).map((i) => i.label);
  ['Initiative: Tera component lock', 'Product: Tera stack', 'Model: Tera 25-30-R5', 'Component: Membrane electrode assembly', 'Product: Tera system', 'Objective: Qualify the 10-cell short stack for durability testing', 'KR1 — Demonstrate cell-to-cell uniformity across the 10-cell build']
    .forEach((h) => s.ok(heads.indexOf(h) >= 0, 'tree heading ' + h));
  const opts = lk.items.filter((i) => !i.isHead);
  s.ok(opts.some((i) => i.id === 'KPI-EL-01-1'), 'initiative target offered');
  s.ok(opts.some((i) => i.id === 'KPI-EL-01-02-1'), 'milestone target offered');
  s.ok(opts.some((i) => i.id === 'KPI-EL-1-1-4-1'), 'model spec offered');
  s.ok(opts.some((i) => i.id === 'KPI-EL-1-1-C1-1'), 'component KPI offered');
  s.ok(opts.some((i) => i.id === CV), 'KR KPI offered to a gate (higher level)');
  s.ok(!opts.some((i) => i.id === DEC), 'the gate’s own target is not offered');
  s.ok(!opts.some((i) => i.id === 'KPI-FC-01-1'), 'other families are not offered');
  s.ok(opts.filter((i) => i.on).length === 1 && opts[0].on, 'first metric preselected');
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === CV, true);
  s.eq('relationship default', s.vals.kpi.lk.rels.map((r) => r.on), ['true', 'false', 'false']);
  s.expect('Contribute rolls this reading up into the target metric.');
  s.expect('This link gets priority 1: when several linked KPIs report into the same metric, the newest link wins ties.');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Link');
  s.expect('Linked to key result “Demonstrate cell-to-cell uniformity across the 10-cell build” (contribute).');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('member record', k, { id: RD.allocId('kpi', OBJ, ids0), objectiveId: OBJ, hostType: 'stageGate', hostId: SGA2, linkParent: CV, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 0 });
  const r = row(s, k.id);
  s.eq('member row', [r.name, r.badges.map((b) => b.label), r.crit, r.critTag, r.cur], ['Cell voltage at 2 A/cm²', ['Linked → KR1'], '≤ 1.85 V', 'Inherited', 'No reading']);
  s.eq('definer badge: what links to it (December 4)', row(s, CV).badges.map((b) => b.label), ['Linked from SG-A2']);
  const P = pool(s);
  s.eq('engine sees the link', [RD.linkOf(k, P).parent, RD.rootOf(k, P).id, RD.effTarget(k, P)], [CV, CV, 1.85]);
  global.MEM = k.id;
});

s.step('Override a linked KPI: local name and target', () => {
  const id = global.MEM;
  s.click('key:kpi.override=Cell voltage at 2 A/cm²');
  s.expect('Linked KPI');
  s.expect('Inherits “Cell voltage at 2 A/cm²” (decrease, V) from key result “Demonstrate cell-to-cell uniformity across the 10-cell build”. Link: contribute, priority 1.');
  s.expect('Inherited target: ≤ 1.85 V.');
  s.type('Name here', 'Gate cell voltage');
  s.type('Override target', 'x');
  s.click('Save override');
  s.expect('Use a number for the override, like 1.85, or leave it blank to inherit.');
  s.type('Override target', '1.9');
  s.click('Save override');
  s.expect('Override saved.');
  const k = kpi(s, id);
  s.eq('override record', [k.target, k.localName, k.name], [1.9, 'Gate cell voltage', null]);
  const r = row(s, id);
  s.eq('override row', [r.name, r.badges.map((b) => b.label), r.crit, r.critTag], ['Gate cell voltage', ['Linked: Cell voltage at 2 A/cm² → KR1'], '≤ 1.9 V', 'Override']);
  s.eq('engine target', RD.effTarget(k, pool(s)), 1.9);
  s.eq('source keeps its name', RD.kpiName(kpi(s, CV), pool(s)), 'Cell voltage at 2 A/cm²');
});

s.step('A definer with members cannot be deleted', () => {
  s.click('Actions for Cell voltage at 2 A/cm²');
  s.click('Delete KPI');
  s.expect('This KPI defines a linked metric — unlink its members first (1 KPI links to it).');
  s.ok(!!kpi(s, CV), 'still there');
});

s.step('Unlink keeps what the row showed', () => {
  const id = global.MEM;
  s.click('Actions for Gate cell voltage');
  s.click('Unlink');
  s.expect('“Gate cell voltage” unlinked.');
  const k = kpi(s, id);
  s.eq('unlinked record', [k.name, k.direction, k.unit, k.target, k.targetType, k.statistic, k.readCount, k.groupId, k.isDefiner, k.linkParent, 'linkType' in k, 'linkPriority' in k],
    ['Gate cell voltage', 'down', 'V', 1.9, 'statistical', 'average', 10, null, true, null, false, false]);
  s.eq('definer badge gone', row(s, CV).badges.length, 0);
  /* delete it from the row menu: it has no readings, so it goes at once */
  s.click('Actions for Gate cell voltage');
  s.click('Delete target');
  s.eq('deleted, nothing asked', [!!kpi(s, id), s.c.state.dlg], [false, null]);
  s.expect('“Gate cell voltage” deleted.');
});

s.step('Specification link to an initiative target', () => {
  s.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === 'KPI-EL-01-1', true);
  s.click('Specification');
  s.expect('Specification measures against the target metric without rolling the reading up.');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Link');
  s.expect('Linked to initiative Tera component lock (specification).');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('spec link', [k.linkParent, k.linkType, k.linkPriority], ['KPI-EL-01-1', 'specification', 1]);
  s.eq('inherits the initiative target', row(s, k.id).crit, '≥ 75%');
  /* a second link to the same metric from another host gets the next priority */
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR1 });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === 'KPI-EL-01-1', true);
  s.expect('This link gets priority 2');
  s.click('Cancel');
});

s.step('Cycle refusal (today’s message)', () => {
  /* a portfolio milestone target whose id is the id this link would allocate: linking would point the KPI at itself */
  const next = RD.allocId('kpi', OBJ, doc(s).kpis.map((k) => k.id));
  s.c.D.portfolio.kpis.push({ id: next, objectiveId: null, hostType: 'milestone', hostId: 'MS-EL-01-02', name: 'Stack leak rate', targetType: 'demonstration', direction: 'down', target: 0.1, unit: 'sccm', linkParent: null, linkType: 'contribute' });
  s.render();
  s.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === next, true);
  const n0 = doc(s).kpis.length;
  s.click('Link');
  s.expect('That link would create a cycle — choose a different target.');
  s.eq('nothing linked', doc(s).kpis.length, n0);
  s.eq('sheet stays open', s.c.sheet().kind, 'kpi.link');
  s.click('Cancel');
  s.c.D.portfolio.kpis = s.c.D.portfolio.kpis.filter((k) => k.id !== next);
  s.render();
  s.clean('after linking');
});

s.step('Override a range target on a task, unlink and delete from the override sheet', () => {
  closeSheets(s);
  s.click('~Lock Tera 25-30-R5 components');
  s.click('Overview');
  s.click('Record readings');
  const TASK = 'TSK-EL-2026Q4-02-1', ICR = 'KPI-EL-2026Q4-02-3-1';
  s.click('Link a metric', { within: 'kpi-t:all:task:' + TASK });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === ICR, true);
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Link');
  s.expect('Linked to gate “Second-source bipolar plate trial” (contribute).');
  const m = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('task member', [m.hostType, m.hostId, m.objectiveId, row(s, m.id).crit], ['task', TASK, 'OBJ-EL-2026Q4-02', '6 to 10 mΩ·cm²']);
  s.click('key:kpi.override=Interfacial contact resistance');
  s.click('Back');
  s.click('key:kpi.override=Interfacial contact resistance');
  s.click('Close');
  s.click('key:kpi.override=Interfacial contact resistance');
  s.click('Cancel');
  s.click('key:kpi.override=Interfacial contact resistance');
  s.expect('Inherited target: 6 to 10 mΩ·cm².');
  s.type('Override minimum', '7');
  s.click('Save override');
  s.expect('Enter both the minimum and the maximum, or leave both blank to inherit.');
  s.type('Override maximum', '5');
  s.click('Save override');
  s.eq('range override (normalised)', kpi(s, m.id).target, { lo: 5, hi: 7 });
  s.eq('row shows the override', [row(s, m.id).crit, row(s, m.id).critTag], ['5 to 7 mΩ·cm²', 'Override']);
  s.click(POST('Interfacial contact resistance'), IN(s));
  s.type('New value for Interfacial contact resistance', '8');
  s.key('New value for Interfacial contact resistance', 'Enter');
  s.eq('range scoring against the override = engine', row(s, m.id).score, round(RD.kpiScoreParts(kpi(s, m.id), pool(s), emOf(s)).score));
  s.click('key:kpi.override=Interfacial contact resistance');
  s.click('Unlink');
  s.expect('“Interfacial contact resistance” unlinked.');
  const u = kpi(s, m.id);
  s.eq('unlinked range KPI', [u.direction, u.target, u.unit, u.linkParent], ['range', { lo: 5, hi: 7 }, 'mΩ·cm²', null]);
  s.eq('sheet closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  /* link again and delete the member from its override sheet */
  s.click('Link a metric', { within: 'kpi-t:all:task:' + TASK });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === ICR, true);
  const ids1 = doc(s).kpis.map((k) => k.id);
  s.click('Link');
  const m2 = doc(s).kpis.find((x) => ids1.indexOf(x.id) < 0);
  s.click('key:kpi.override=Interfacial contact resistance');
  s.click('Delete KPI', { within: 'Editor' });
  s.expect('“Interfacial contact resistance” deleted.');
  s.eq('member deleted', !!kpi(s, m2.id), false);
  closeSheets(s);
  s.click('~Qualify the 10-cell short stack for durability testing');
  s.eq('back on the first objective', s.c.ctx.objId, OBJ);
});

s.step('Search finds KPIs and shows them in Readings', () => {
  closeSheets(s);
  const res = s.c.MODS.kpi.search(s.c, s.c.ctx, 'decay');
  s.eq('search hits', res.map((r) => r.label), ['Voltage decay rate', 'Voltage decay rate, 1,000 h']);
  s.type('Search', 'decay');
  s.expect('KPIs');
  s.click('~Voltage decay rate On gate');
  s.eq('went to the gate tab', [s.c.state.objId, s.c.state.tab, s.c.sheet().kind], [OBJ, 'gates', 'kpi.all']);
  s.ok(row(s, DEC).hl, 'row highlighted');
  s.click('Close');
  s.eq('readings closed', s.c.state.sheets.length, 0);
});


/* ------------------------------------------------ Connect data (fresh board). By KPI, by type of cell and with a unit since December 26
   (claude/portal-connection.md) */
const PC = ' (Electrolyzer pol curve)', EI = ' (Electrolyzer EIS)';
const cdOf = (x, id) => x.vals.kpi.cd.kpis.find((k) => k.id === id), cdRow = (x, sm, key) => [].concat(...x.vals.kpi.cd.samples.find((q) => q.name === sm).unitList.map((u) => u.rows)).find((r) => r.key === key);
const c = new Sim(file);
c.step('Connect data: loading, what each KPI reads now, the type of cell, the last 5 samples', () => {
  openReadings(c);
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.expect('Loading the analysis index…');
  c.flush();
  c.expectNot('Loading the analysis index…');
  const cd = c.vals.kpi.cd;
  c.eq('title and context', [cd.title, cd.sub, cd.kpisHead], ['Connect data', 'KR1, Demonstrate cell-to-cell uniformity across the 10-cell build', 'What these KPIs read now']);
  /* 1.81, 1.83, 1.82 and 1.84 V average 1.825; the median of 74, 81, 79 and 86 is 80, and an earlier batch isn't in it */
  c.eq('each KPI: its target, what it reads and of how many, and the portal’s unit', cd.kpis.map((k) => [k.name, k.crit, k.now, k.how, k.pu, k.score]), [
    ['Cell voltage at 2 A/cm²', '≤ 1.85 V', '1.825 V', 'Average of 4 of 10 samples', 'Portal: V', String(round(RD.kpiScoreParts(kpi(c, CV), pool(c), emOf(c)).score))],
    ['High-frequency resistance', '≤ 60 mΩ·cm²', '80 mΩ·cm²', 'Median of 4 of 10 samples', 'Portal: mΩ·cm²', String(round(RD.kpiScoreParts(kpi(c, HFR), pool(c), emOf(c)).score))]]);
  c.eq('the samples behind one, newest first, volts to three decimals', cd.kpis[0].rows.map((r) => [r.on, r.val, r.name, r.meta]), [[true, '1.840 V', 'TS10-B2-C04', 'Oct 13'], [true, '1.820 V', 'TS10-B2-C03', 'Oct 11'], [true, '1.830 V', 'TS10-B2-C02', 'Oct 10'], [true, '1.810 V', 'TS10-B2-C01', 'Oct 9']]);
  c.eq('in the KPI’s unit, whatever the portal stores; where each was measured', [cd.kpis[1].rows[0].val, cd.kpis[1].rows[0].full], ['86 mΩ·cm²', 'TS10-B2-C04, 80 °C, 30 barg']);
  c.eq('one the portal no longer has, last', [cd.kpis[1].rows.length, cd.kpis[1].rows[4].name, cd.kpis[1].rows[4].gone, cd.kpis[1].rows.filter((r) => r.hasGone).length], [5, 'TS10-B1-C01', 'No longer in the portal.', 1]);
  c.expect('No longer in the portal.');
  c.eq('and one nobody brought in', [cd.kpis[0].hasByHand, cd.kpis[1].hasByHand, cd.kpis[1].byHand], [false, true, '1 more reading was typed by hand.']);
  c.click('Hide its readings', { nth: 0 }); c.eq('folded', [cdOf(c, CV).rows.length, cdOf(c, CV).moreLabel, cdOf(c, HFR).rows.length], [0, 'Show its 4 readings', 5]); c.click('Show its 4 readings'); c.eq('and open again', cdOf(c, CV).rows.length, 4);
  /* the list is shared (other modules add runs too), so the expected lists come from the engine */
  const of = (t) => RD.analysisRecentSamples(Object.assign({}, c.c.D.analysis, { runs: c.c.D.analysis.runs.map((r) => Object.assign({}, r, { Data: r.Data.filter((u) => !t || (RD.analysisType(u.Analysis) || t) === t) })) }), 5).map((x) => x.sample);
  c.eq('what the connected ones are: electrolyzers', [cd.types.filter((t) => t.on === 'true').map((t) => t.label), cd.listLabel, cd.samples.map((x) => x.name)], [['Electrolyzer'], 'The last 5 electrolyzer samples', of('elx')]);
  c.eq('its analyses, without the type said again', cd.anOpts.slice(0, 4).map((o) => o.label), ['Any', 'Pol curve', 'EIS', 'Durability']);
  c.ok(cd.samples.some((x) => x.name === 'TS10-B2-C05'), 'the newest cells are listed');
  c.click('Fuel cell', { within: 'Type of cell' }); c.eq('or fuel cells', [c.vals.kpi.cd.listLabel, c.vals.kpi.cd.samples.map((x) => x.name), c.vals.kpi.cd.samples.some((x) => /^TS10-B2-C/.test(x.name))], ['The last 5 fuel cell samples', of('fc'), false]);
  c.click('Both', { within: 'Type of cell' }); c.eq('or both, each analysis by its whole name', [c.vals.kpi.cd.listLabel, c.vals.kpi.cd.samples.map((x) => x.name), c.vals.kpi.cd.anOpts.some((o) => o.label === 'Electrolyzer pol curve'), c.vals.kpi.cd.anOpts.some((o) => o.label === 'Polarization curve')], ['The last 5 samples', of(''), true, true]);
  c.click('Electrolyzer', { within: 'Type of cell' });
  c.eq('footer count', cd.count, '8 connected, 0 new');
  c.eq('apply disabled', [cd.applyLabel, cd.applyOff], ['Apply changes', true]);
  c.clean('connect sheet');
});

c.step('Connect data: pick, the KPI it goes to, the unit it is shown in, apply', () => {
  c.click('~TS10-B2-C05');
  c.check('Import V @ 2 A/cm² from TS10-B2-C05' + PC, true);
  const v = cdRow(c, 'TS10-B2-C05', 'V @ 2 A/cm²');
  c.eq('it goes to the KPI that means it, which says what it reads now', [v.tv, v.matched, v.into, v.shown, v.unit, v.warn], [CV, true, 'Reads 1.825 V now', '1.800', 'V', '']);
  c.check('Import HFR from TS10-B2-C05' + EI, true);
  const h = () => cdRow(c, 'TS10-B2-C05', 'HFR');
  c.eq('a resistance comes in the KPI’s unit by itself; the portal’s is written under it', [h().tv, h().shown, h().unit, h().pu, h().unitOpts.map((o) => o.v), h().warn], [HFR, '71', 'mΩ·cm²', 'Portal: mΩ·cm²', ['mΩ·cm²', 'Ω·cm²'], '']);
  c.type('Unit for HFR from TS10-B2-C05' + EI, 'Ω·cm²');
  c.eq('shown in another, it says what comes in', [h().shown, h().unit, h().warn], ['0.071', 'Ω·cm²', 'This KPI is in mΩ·cm², so it comes in as 71 mΩ·cm².']);
  c.type('Import HFR from TS10-B2-C05' + EI + ' into', CV); c.eq('into a voltage: they don’t convert, and it says so', h().warn, 'It’s in mΩ·cm², and this KPI is in V. They don’t convert.');
  c.type('Import HFR from TS10-B2-C05' + EI + ' into', HFR); c.eq('and back, in the KPI’s unit', [h().shown, h().unit, h().warn], ['71', 'mΩ·cm²', '']);
  c.type('Unit for HFR from TS10-B2-C05' + EI, 'Ω·cm²');
  c.eq('footer count', c.vals.kpi.cd.count, '8 connected, 2 new');
  const n0 = doc(c).kpiUpdates.length;
  c.click('Apply changes');
  c.expect('2 readings added.');
  const ups = doc(c).kpiUpdates.slice(n0);
  c.eq('two readings', ups.length, 2);
  const uv = ups.find((u) => u.kpiId === CV), uh = ups.find((u) => u.kpiId === HFR);
  c.eq('voltage reading', [uv.value, uv.timestamp, uv.note, uv.by, uv.src.sample, uv.src.bucket, uv.src.key, uv.src.run_t, uv.src.script, uv.src.portal],
    [1.8, Date.parse('2026-10-13T14:40:00Z'), 'analysis: elx_polcurve/V @ 2 A/cm²', 'corey@celadyne.com', 'TS10-B2-C05', 'elx_polcurve', 'V @ 2 A/cm²', '2026-10-13T14:40:00Z', 'polcurve.py', 'analysis']);
  c.eq('the resistance in the KPI’s unit, however it was shown, with what the portal stores', [uh.value, uh.src.scale, uh.src.value_raw], [71, 1000, 0.071]);
  c.ok(uv.batch && uv.batch === uh.batch && uv.batch !== 'b_build2', 'one new batch for the import');
  c.eq('sheet closed', c.c.sheet().kind, 'kpi.all');
  const P = pool(c), em = emOf(c);
  c.eq('row score = engine', row(c, CV).score, round(RD.kpiScoreParts(kpi(c, CV), P, em).score));
  c.eq('import batch is the current sample', row(c, CV).sub, 'Average, 1 of 10 samples');
  c.eq('engine agrees', RD.readingCount(CV, em), 1);
  c.eq('sidebar objective score', sideScore(c, OBJ), round(RD.objectiveScore(OBJ, em)));
});

c.step('Connect data: untick removes, re-target moves, duplicates skipped, one the portal lost removable', () => {
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.eq('now connected', c.vals.kpi.cd.kpis.map((k) => [k.now, k.how, k.rows.length]), [['1.8 V', 'Average of 1 of 10 samples', 5], ['71 mΩ·cm²', 'Median of 1 of 10 samples', 6]]);
  c.check('Keep V @ 2 A/cm² from TS10-B2-C01', false);
  c.eq('count with a removal', c.vals.kpi.cd.count, '9 connected, 0 new, 1 to remove');
  c.click('Apply changes');
  c.expect('1 removed.');
  c.eq('UPD-V-1 removed', doc(c).kpiUpdates.some((u) => u.id === 'UPD-V-1'), false);
  /* re-target: the C02 voltage moves from Cell voltage to HFR */
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.type('Read V @ 2 A/cm² from TS10-B2-C02 into', HFR); const moved = () => cdOf(c, CV).rows.find((r) => r.name === 'TS10-B2-C02');
  c.eq('a move into a unit it doesn’t convert to says so', [moved().hasWarn, moved().warn], [true, 'It’s in V, and this KPI is in mΩ·cm². They don’t convert.']);
  c.click('Apply changes');
  c.expect('1 reading added, 1 removed.');
  c.eq('moved', [doc(c).kpiUpdates.some((u) => u.id === 'UPD-V-2'), doc(c).kpiUpdates.some((u) => u.kpiId === HFR && u.value === 1.83 && u.src && u.src.sample === 'TS10-B2-C02')], [false, true]);
  /* a resistance moved to another KPI comes from what the portal stores, in that one's unit; put back, nothing changes */
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 }); c.flush();
  c.type('Read HFR from TS10-B2-C03 into', '__new__'); c.eq('moved to a new KPI', c.vals.kpi.cd.count, '9 connected, 1 new, 1 to remove'); c.type('Read HFR from TS10-B2-C03 into', HFR); c.eq('and back', c.vals.kpi.cd.count, '9 connected, 0 new');
  /* duplicate: importing a reading that is already connected is skipped */
  c.click('~TS10-B2-C04', { within: 'Find data' });
  c.check('Import V @ 2 A/cm² from TS10-B2-C04' + PC, true);
  const n0 = doc(c).kpiUpdates.length;
  c.click('Apply changes');
  c.expect('1 already connected.');
  c.eq('nothing added', doc(c).kpiUpdates.length, n0);
  /* the one the portal lost can be removed */
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.check('Keep HFR from TS10-B1-C01', false);
  c.click('Apply changes');
  c.eq('removed', doc(c).kpiUpdates.some((u) => u.id === 'UPD-H-0a'), false);
});

{ const mv = new Sim(file);
  mv.step('Connect data: a reading moved to another KPI, or a new one, brings what the portal stores, in that one’s unit', () => {
    const h = kpi(mv, HFR); doc(mv).kpis.push({ id: 'KPI-R2', objectiveId: h.objectiveId, hostType: h.hostType, hostId: h.hostId, name: 'Resistance of the last cells', unit: 'mΩ·cm²', direction: 'down', target: 70, targetType: 'demonstration', order: 9 }); mv.c.D.version++; mv.render();
    openReadings(mv); mv.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 }); mv.flush(); const had = doc(mv).kpis.map((k) => k.id);
    mv.type('Read HFR from TS10-B2-C03 into', '__new__'); mv.type('Read HFR from TS10-B2-C02 into', 'KPI-R2'); mv.click('Apply changes');
    const r2 = doc(mv).kpiUpdates.filter((x) => x.kpiId === 'KPI-R2'); mv.eq('another KPI’s', r2.map((x) => [x.value, x.src.sample, x.src.scale, x.src.value_raw]), [[81, 'TS10-B2-C02', 1000, 0.081]]);
    const k = doc(mv).kpis.find((x) => had.indexOf(x.id) < 0) || {}, u = doc(mv).kpiUpdates.find((x) => x.kpiId === k.id) || { src: {} };
    mv.eq('in mΩ·cm², from the 0.079 it stores', [k.unit, u.value, u.src.sample, u.src.scale, u.src.value_raw], ['mΩ·cm²', 79, 'TS10-B2-C03', 1000, 0.079]);
  }); }
c.step('Connect data on a gate: filters, the KPI a value means, create one new KPI per value', () => {
  c.click('Connect data', { within: 'kpi-t:all:stageGate:' + SGA2 });
  c.flush();
  c.eq('nothing of the portal’s on them yet', c.vals.kpi.cd.kpis.map((k) => [k.name, k.none, k.noneText, k.pu]), [['Voltage decay rate', true, 'Typed by hand. Tick a value below to bring one in.', ''], ['H₂ in O₂ after 500 h', true, c.vals.kpi.cd.kpis[1].noneText, '']]);
  c.eq('import button; electrolyzers to look through, as the division makes those', [c.vals.kpi.cd.applyLabel, c.vals.kpi.cd.listLabel], ['Import', 'The last 5 electrolyzer samples']);
  c.click('Both', { within: 'Type of cell' });
  c.type('Analysis', 'crossover');
  const idx = c.c.D.analysis;
  const want = (f) => RD.analysisSearch(idx, f).map((x) => x.sample);
  c.eq('analysis filter', c.vals.kpi.cd.samples.map((x) => x.name), want({ analysis: 'crossover' }));
  c.ok(c.vals.kpi.cd.samples.some((x) => x.name === 'TS10-B2-STACK'), 'stack crossover found');
  c.click('Fuel cell', { within: 'Type of cell' }); c.eq('another type starts from any analysis', [c.vals.kpi.cd.fAn, c.vals.kpi.cd.listLabel], ['', 'The last 5 fuel cell samples']); c.click('Both', { within: 'Type of cell' });
  c.type('How the sample name matches', 'starts');
  c.type('Sample name', 'HP6');
  c.eq('starts with', c.vals.kpi.cd.listLabel, want({ name: 'HP6', nameMode: 'starts' }).length + ' samples match');
  c.type('How the sample name matches', 'exact');
  c.type('Sample name', 'hp6-12-r07');
  c.eq('exact', c.vals.kpi.cd.samples.map((x) => x.name), ['HP6-12-R07']);
  c.click('Clear filters');
  c.eq('cleared', c.vals.kpi.cd.listLabel, 'The last 5 samples');
  c.type('Temp (°C)', '80');
  c.type('RH (%)', '20');
  c.eq('conditions select units', c.vals.kpi.cd.samples.map((x) => x.name), want({ T_C: 80, RH_pct: 20 }));
  c.ok(c.vals.kpi.cd.samples.some((x) => x.name === 'MEA-SSC-0413'), 'conditions: the low-RH MEA');
  c.click('~MEA-SSC-0413');
  c.eq('only the matching unit', c.vals.kpi.cd.samples[0].unitList.length, 1);
  c.click('Clear filters');
  c.type('Pressure', '150 kPa');
  c.eq('pressure with unit', c.vals.kpi.cd.samples.map((x) => x.name), want({ P_value: 150, P_unit: 'kPa' }));
  c.type('Pressure', '999 kPa');
  c.expect('No samples match those filters.');
  c.click('Clear filters');
  c.type('Sample name', 'STACK');
  c.click('~TS10-B2-STACK');
  const units = c.vals.kpi.cd.samples[0].unitList;
  c.eq('stack units', units.length, 8);
  const dr = units[0].rows.find((x) => x.key === 'Degradation rate');
  c.eq('the KPI that means a rate', [dr.matched, dr.tv, dr.unit], [true, DEC, 'µV/h']);
  c.eq('six durability segments', units.filter((u) => u.a === 'durability').length, 6);
  /* tick the rate in the 3 newest units (units are listed in run order: 4th, 5th, 6th) */
  ['400 h', '450 h', '500 h'].forEach((st) => c.check('Import Degradation rate from TS10-B2-STACK (Electrolyzer durability, ' + st + ')', true));
  /* and H2 in O2 from both crossover runs into a new KPI; the portal's table has no unit for it */
  c.check('Import H₂ in O₂ from TS10-B2-STACK (H₂ crossover)', true); c.eq('a value the suite doesn’t know', [cdRow(c, 'TS10-B2-STACK', 'H₂ in O₂').pu, cdRow(c, 'TS10-B2-STACK', 'H₂ in O₂').unit, cdRow(c, 'TS10-B2-STACK', 'H₂ in O₂').tv], ['The portal gives no unit', '—', '__new__']);
  c.check('Import H₂ in O₂ from TS10-B2-STACK (H₂ crossover, 500 h)', true);
  c.eq('count', c.vals.kpi.cd.count, '5 values selected from TS10-B2-STACK');
  const k0 = doc(c).kpis.map((k) => k.id);
  c.click('Import');
  c.expect('5 readings added.');
  const created = doc(c).kpis.filter((k) => k0.indexOf(k.id) < 0);
  c.eq('one new KPI for the value', created.map((k) => [k.name, k.targetType, k.direction, k.target, k.hostType, k.hostId, k.isDefiner]), [['H₂ in O₂', 'statistical', 'up', null, 'stageGate', SGA2, false]]);
  c.eq('it holds both readings', readsOf(c, created[0].id).map((u) => u.value).sort(), [0.62, 0.71]);
  const em = emOf(c), P = pool(c);
  c.eq('decay rate: the import is the current batch', [RD.readingCount(DEC, em), row(c, DEC).sub], [3, 'Average, 3 of 6 samples']);
  c.eq('decay statistic', row(c, DEC).cur, '8.933 µV/h');
  c.eq('gate readiness = engine', RD.stageGateScore(SGA2, em) != null, true);
  c.eq('row score = engine', row(c, DEC).score, round(RD.kpiScoreParts(kpi(c, DEC), P, em).score));
});

/* a sample analyzed again (December 23): the portal's list keeps one entry per sample, with its latest job, so its
   reading is known by the measurement (sample, analysis, value, step, conditions), never added twice */
const g = new Sim(file);
g.step('Connect data: a sample analyzed again brings its reading up to date', () => {
  const run = g.c.D.analysis.runs.find((r) => r.sample_name === 'TS10-B2-C03' && r.script === 'polcurve.py'), hfr = g.c.D.analysis.runs.find((r) => r.sample_name === 'TS10-B2-C03' && r.script === 'eis_fit.py');
  const was = doc(g).kpiUpdates.find((u) => u.id === 'UPD-V-3'), n0 = doc(g).kpiUpdates.length;
  g.eq('before: read as 1.82 V', [was.value, was.src.job_id === run.job_id], [1.82, true]);
  run.job_id = 'job-again-1'; run.timestamp = '2026-10-13T16:00:00Z'; run.Data[0].key_values['V @ 2 A/cm²'] = 1.79;
  hfr.job_id = 'job-again-2'; hfr.timestamp = '2026-10-13T16:05:00Z';                       // again, with the same result
  g.c.D.version = (g.c.D.version || 0) + 1; g.render();
  openReadings(g);
  g.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 }); g.flush();
  const rows = () => [].concat(...g.vals.kpi.cd.kpis.map((k) => k.rows)), c03 = () => rows().filter((r) => r.name === 'TS10-B2-C03');
  g.eq('its readings are still connected, none gone', [c03().length, rows().filter((r) => r.hasGone).map((r) => r.name)], [2, ['TS10-B1-C01']]);
  g.eq('the one with another result says so, the other doesn’t', c03().map((r) => [r.key, r.hasAgain]).sort(), [['HFR', false], ['V @ 2 A/cm²', true]]);
  g.expect('Analyzed again since: 1.790 V now. Import it below to bring this one up to date.');
  g.click('~TS10-B2-C03', { within: 'Find data' });
  g.check('Import V @ 2 A/cm² from TS10-B2-C03' + PC, true);
  g.check('Import HFR from TS10-B2-C03' + EI, true);
  g.click('Apply changes');
  g.expect('1 brought up to date, 1 already connected.');
  const now = doc(g).kpiUpdates.find((u) => u.id === 'UPD-V-3');
  g.eq('no second reading', doc(g).kpiUpdates.length, n0);
  g.eq('the one there reads the new result, of its new job, in its batch', [now.value, now.src.job_id, now.src.run_t, now.timestamp, now.batch, now.by], [1.79, 'job-again-1', '2026-10-13T16:00:00Z', Date.parse('2026-10-13T16:00:00Z'), was.batch, 'corey@celadyne.com']);
  g.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 }); g.flush();
  g.eq('nothing left to bring up to date', c03().some((r) => r.hasAgain), false);
  g.click('Close'); g.clean('after bringing a reading up to date');
});
g.step('Connect data: a new KPI takes the unit it was picked in, and the portal’s direction; one for each type of cell', () => {
  closeSheets(g); openReadings(g);
  const made = (fn) => { const k0 = doc(g).kpis.map((k) => k.id), n = doc(g).kpiUpdates.length; g.click('Connect data', { within: 'kpi-t:all:stageGate:' + SGA2 }); g.flush(); g.click('Both', { within: 'Type of cell' }); fn(); g.click(g.vals.kpi.cd.applyLabel); return [doc(g).kpis.filter((k) => k0.indexOf(k.id) < 0).map((k) => [k.name, k.unit, k.direction]).sort(), doc(g).kpiUpdates.slice(n).map((u) => u.value)]; };
  const pick = (key, sm, an) => g.check('Import ' + key + ' from ' + sm + ' (' + an + ')', true), show = (sm) => { g.type('Sample name', sm); g.click('~' + sm, { within: 'Find data' }); };
  g.eq('resistance and an electrolyzer’s voltage count lower as better, in the portal’s units', made(() => { show('TS10-B2-C05'); pick('HFR', 'TS10-B2-C05', 'Electrolyzer EIS'); pick('V @ 1 A/cm²', 'TS10-B2-C05', 'Electrolyzer pol curve'); }), [[['HFR', 'mΩ·cm²', 'down'], ['V @ 1 A/cm²', 'V', 'down']], [71, 1.65]]);
  g.eq('a fuel cell’s voltage higher', made(() => { show('MEA-SSC-0413'); g.vals.kpi.cd.samples[0].unitList[0].rows.find((r) => r.key === 'OCV').toggle({ target: { checked: true } }); g.flush(0); }), [[['OCV', 'V', 'up']], [0.95]]);
  g.eq('in the unit it was picked in, and the next one of it with it', made(() => { show('TS10-B2-C06'); pick('HFR', 'TS10-B2-C06', 'Electrolyzer EIS'); g.type('Import HFR from TS10-B2-C06 (Electrolyzer EIS) into', '__new__'); g.type('Unit for HFR from TS10-B2-C06 (Electrolyzer EIS)', 'Ω·cm²'); show('TS10-B2-C04'); pick('HFR', 'TS10-B2-C04', 'Electrolyzer EIS'); g.type('Import HFR from TS10-B2-C04 (Electrolyzer EIS) into', '__new__'); }), [[['HFR', 'Ω·cm²', 'down']], [0.077, 0.086]]);
  g.eq('a resistance of each type is a KPI of its own', made(() => { show('TS10-B2-C05'); pick('HFR', 'TS10-B2-C05', 'Electrolyzer EIS'); g.type('Import HFR from TS10-B2-C05 (Electrolyzer EIS) into', '__new__'); show('HP6-AST-01'); pick('HFR', 'HP6-AST-01', 'EIS, 30k'); g.type('Import HFR from HP6-AST-01 (EIS, 30k) into', '__new__'); })[0], [['HFR, electrolyzer', 'mΩ·cm²', 'down'], ['HFR, fuel cell', 'mΩ·cm²', 'down']]);
  g.clean('new KPIs');
});
const w = new Sim(file);
w.step('Connect data: where a value goes by itself: the KPI that means it, tested as its name says, on that type of cell', () => {
  w.c.mutate((D) => { const d = D.docs['EXEC-DIV-EL'], k = (id, name, unit, dir, more) => d.kpis.push(Object.assign({ id, objectiveId: OBJ, hostType: 'stageGate', hostId: SGA2, name, unit, direction: dir, target: 1, targetType: 'demonstration' }, more)); k('T-J95', 'Current density at 0.6 V, 95% RH', 'A/cm²', 'up'); k('T-J20', 'Current density at 0.6 V, 20% RH', 'mA/cm²', 'up'); k('T-BIN', 'Open-circuit voltage holds', '', 'up', { targetType: 'binary', target: null }); k('T-FC', 'Fuel cell resistance', 'Ω·cm²', 'down'); k('T-HX', 'Resistance, 20% RH', 'mΩ·cm²', 'down'); }); w.render();
  openReadings(w); w.click('Connect data', { within: 'kpi-t:all:stageGate:' + SGA2 }); w.flush(); w.click('Fuel cell', { within: 'Type of cell' }); w.type('Sample name', 'MEA-SSC-0413'); w.click('~MEA-SSC-0413', { within: 'Find data' });
  const rowsOf = (i) => w.vals.kpi.cd.samples[0].unitList[i].rows, tv = (i, key) => rowsOf(i).find((r) => r.key === key).tv;
  w.eq('at 20% RH to the one that says 20%; at 30% to none; never to a pass or fail', [0, 1].map((i) => [w.vals.kpi.cd.samples[0].unitList[i].cond, tv(i, 'j @ 0.6 V'), tv(i, 'OCV'), tv(i, 'V @ 1 A/cm²')]), [['80 °C, 20% RH, 150 kPa', 'T-J20', '__new__', '__new__'], ['80 °C, 30% RH, 150 kPa', '__new__', '__new__', '__new__']]);
  rowsOf(0).find((r) => r.key === 'j @ 0.6 V').toggle({ target: { checked: true } }); w.flush(0);
  w.eq('and in that KPI’s unit', [rowsOf(0).find((r) => r.key === 'j @ 0.6 V')].map((r) => [r.shown, r.unit, r.pu]), [['240', 'mA/cm²', 'Portal: A/cm²']]);
  w.click('Import'); w.eq('stored so', readsOf(w, 'T-J20').map((u) => [u.value, u.src.scale, u.src.value_raw]), [[240, 1000, 0.24]]);
  w.click('Connect data', { within: 'kpi-t:all:stageGate:' + SGA2 }); w.flush(); w.click('Both', { within: 'Type of cell' }); w.type('Sample name', 'TS10-B2-C05'); w.click('~TS10-B2-C05', { within: 'Find data' });
  w.eq('an electrolyzer’s resistance goes to the one that isn’t about fuel cells, whatever humidity it names', cdRow(w, 'TS10-B2-C05', 'HFR').tv, 'T-HX');
  w.type('Sample name', 'HP6-AST-01'); w.click('~HP6-AST-01', { within: 'Find data' }); w.eq('a fuel cell’s to the one about them', cdRow(w, 'HP6-AST-01', 'HFR').tv, 'T-FC'); w.click('Cancel');
  w.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 }); w.flush(); w.click('Both', { within: 'Type of cell' }); w.type('Sample name', 'HP6-AST-01'); w.click('~HP6-AST-01', { within: 'Find data' });
  w.eq('nor to one whose readings are all electrolyzers’', cdRow(w, 'HP6-AST-01', 'HFR').tv, '__new__'); w.clean('where it goes');
});

c.step('Connect data sheet: Back and Close', () => {
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.click('Back');
  c.eq('back to readings', c.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.click('Close');
  c.eq('closed', c.c.state.sheets.map((x) => x.kind), ['kpi.all']);
});

c.step('Connect data: offline and unreadable index messages', () => {
  c.c.setState({ sim: Object.assign({}, c.c.state.sim, { offline: true }) });
  c.render();
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.expect('Analysis index unavailable (offline). Connect data reads the analysis portal; try again when you’re back online.');
  c.c.setState({ sim: Object.assign({}, c.c.state.sim, { offline: false }) });
  c.click('Try again');
  c.flush();
  c.expect('What these KPIs read now');
  c.click('Cancel');
  closeSheets(c);
  c.click('Settings');
  c.check('Simulate an unreadable analysis index', true);
  c.click('Close');
  openReadings(c);
  c.click('Connect data', { within: 'kpi-t:all:keyResult:' + KR1 });
  c.flush();
  c.expect('Analysis index unreadable: unsupported schema 1. Ask whoever runs the analysis portal to republish it.');
  c.eq('import disabled', c.vals.kpi.cd.applyOff, true);
  closeSheets(c);
  c.click('Settings');
  c.check('Simulate an unreadable analysis index', false);
  c.click('Close');
});

c.step('Connect data for an experiment’s key reads (KPI.openConnect record mode)', () => {
  let local = null, after = null;
  const keyReads = [{ id: 'kr_v', name: 'V @ 2 A/cm²', unit: 'V', source_kpi_gid: CV, crit: '≤ 1.85 V' }, { id: 'kr_v1', name: 'Voltage at 1 A/cm²', unit: 'mV', statistic: 'average', readCount: 3 }];
  api(c).openConnect(c.c, c.c.ctx, {
    keyReads, getExperiment: () => ({ key_read_readings: { kr_v1: [1702, { v: 1698, src: { portal: 'analysis', sample: 'TS10-B2-C01', bucket: 'elx_polcurve', key: 'V @ 1 A/cm²', step: '', cond: {}, job_id: 'gone', bin_id: '', run_t: '2026-10-09T15:00:00Z', scale: 1000, value_raw: 1.698 } }] } }), label: 'EXP-1, key reads',
    applyLocal: (D, x) => { local = x; return { added: (x.imports.kr_v1 || []).length, removed: 0, skipped: 0 }; },
    afterApply: (C, r) => { after = r; }
  });
  c.render();
  c.flush();
  c.eq('record title', [c.vals.kpi.cd.title, c.vals.kpi.cd.sub], ['Connect data: fill key reads', 'EXP-1, key reads']);
  const kv = c.vals.kpi.cd.kpis;
  c.eq('what each key read has now: its KPI’s, or the experiment’s own', [c.vals.kpi.cd.kpisHead, kv.map((k) => [k.name, k.crit, k.how, k.hasScore, k.byHand])], ['What these key reads have now', [['V @ 2 A/cm²', '≤ 1.85 V', kv[0].how, false, ''], ['Voltage at 1 A/cm²', '', 'Average of 2 of 3 samples', false, '1 more reading was typed by hand.']]]);
  c.eq('the unlinked one, in its own unit', [kv[1].now, kv[1].pu, kv[1].rows.map((r) => [r.val, r.name])], ['1,700 mV', 'Portal: V', [['1,698 mV', 'TS10-B2-C01']]]);
  c.click('~TS10-B2-C06');
  c.check('Import V @ 2 A/cm² from TS10-B2-C06' + PC, true);
  c.check('Import V @ 1 A/cm² from TS10-B2-C06' + PC, true);
  const rows = c.vals.kpi.cd.samples[0].unitList[0].rows;
  c.eq('key reads found by name, or by what the name means', [rows.find((r) => r.key === 'V @ 1 A/cm²').tv, rows.find((r) => r.key === 'V @ 2 A/cm²').tv], ['kr_v1', 'kr_v']);
  c.ok(!rows[0].topts.some((o) => o.v === '__new__'), 'no "create a new KPI" for key reads');
  c.ok(c.vals.kpi.cd.hasConn, 'the linked key read shows its KPI’s connected readings');
  const n0 = readsOf(c, CV).length;
  c.click('Apply changes');
  c.expect('2 readings added.');
  c.eq('linked key read posts a KPI reading', readsOf(c, CV).length, n0 + 1);
  c.eq('unlinked key read handed to the experiment, in its unit', [Object.keys(local.imports), local.imports.kr_v1[0].value, local.imports.kr_v1[0].scale, local.imports.kr_v1[0].value_raw, !!local.batch, local.linkedAdded], [['kr_v1'], 1690, 1000, 1.69, true, 1]);
  c.eq('afterApply called', after, { added: 2, removed: 0, skipped: 0, updated: 0 });
});

/* ------------------------------------------------ read-only (fresh board) */
const r = new Sim(file);
r.step('Read-only: values visible, editing blocked with the read-only message', () => {
  setRo(r, true);
  r.expect('View readings');
  r.click('View readings');
  r.ok(!!row(r, CV) && !!row(r, XO), 'tables visible');
  r.eq('values shown', [row(r, XO).cur, row(r, CV).cur], ['0.62%', '1.825 V']);
  r.ok(!r.has('Add KPI') && !r.has('Link a metric') && !r.has('Connect data'), 'no add, link or connect');
  r.ok(!r.has('Actions for Cell voltage at 2 A/cm²'), 'no row menu');
  r.ok(!r.has('key:kpi.name=Cell voltage at 2 A/cm²'), 'names are not editors');
  r.ok(!r.has(POST('H₂ in O₂'), IN(r)), 'single values are not editable');
  r.click(READS('Cell voltage at 2 A/cm²'), IN(r));
  r.expect('Read-only view — editing is disabled.');
  r.ok(!r.has('Add reading') && !r.has('Start a new batch') && !r.has('Remove reading 1.84'), 'drawer is view-only');
  r.eq('readings listed', row(r, CV).drawer.rows.length, 4);
  const before = JSON.stringify(r.c.D);
  api(r).openTarget(r.c, r.c.ctx, { type: 'keyResult', id: KR1 }, null);
  r.render();
  r.expect('Read-only view — editing is disabled.');
  r.eq('no target sheet', r.c.sheet().kind, 'kpi.all');
  api(r).openConnect(r.c, r.c.ctx, { host: { type: 'keyResult', id: KR1 } });
  api(r).openLink(r.c, r.c.ctx, { type: 'keyResult', id: KR1 });
  api(r).del(r.c, r.c.ctx, CV);
  r.render();
  r.eq('still only the readings sheet', r.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  r.eq('data unchanged', JSON.stringify(r.c.D), before);
  r.clean('read-only');
});

/* ===================================================== chains of links (December 4) */
/* A gate's target links to KR3's KPI, which itself links to the model's H₂ in O₂: the Link sheet offers it with where it
   leads, says which KPIs on the way up have readings of their own (they outrank what's linked below them) and can clear
   the ones in this document; the gate's readings then reach KR3; deleting KR3 re-links the target to the model. */
{
const c = new Sim(file);
const MODEL = 'KPI-EL-1-1-4-1', MEA = 'KPI-EL-1-1-C1-3', SGA1 = 'SG-EL-2026Q4-01-1';
const KR3S = 'key result “Hold H₂-in-O₂ crossover under 1% at 30 bar”';
const pick = (id) => c.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === id, true);
const offered = () => c.vals.kpi.lk.items.filter((i) => !i.isHead).map((i) => i.id);
let made = null;
c.step('chain: the Link sheet offers KR3’s KPI, linked to the model, and says where it leads', () => {
  openReadings(c);
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  c.expect('Link a metric');
  const ids = offered();
  c.ok(ids.indexOf(XO) >= 0, 'KR3’s KPI is offered, though it links to the model');
  c.ok(ids.indexOf(MODEL) >= 0, 'the model’s KPI is still offered too');
  c.ok(ids.indexOf(MEA) >= 0, 'the MEA’s KPI that links to the model is offered');
  const opt = c.vals.kpi.lk.items.find((i) => i.id === XO);
  c.eq('it says where it leads', opt.sub, '≤ 1%, links to model Tera 25-30-R5 spec');
  c.eq('a KPI at the top says nothing more', c.vals.kpi.lk.items.find((i) => i.id === MODEL).sub, '≤ 1%');
  c.expect('≤ 1%, links to model Tera 25-30-R5 spec');
  c.expect('The metric’s target flows down to this new KPI, and its readings flow up to the metric and on to whatever it links to. Only higher levels in this objective’s family are offered.');
});
c.step('chain: picking it names the path and the readings that stop it', () => {
  pick(XO);
  const lk = c.vals.kpi.lk;
  c.eq('the path', lk.pickedText, 'Links to ' + KR3S + ', then model Tera 25-30-R5 spec.');
  c.expect('Links to ' + KR3S + ', then model Tera 25-30-R5 spec.');
  const own = 'Readings linked here stop at ' + KR3S + ': it has 1 reading of its own, and a KPI’s own readings outrank the ones linked to it. Model Tera 25-30-R5 spec has 1 reading of its own too, posted in Product spec.';
  c.eq('the note', lk.ownText, own);
  c.expect(own);
  c.expect('Clear the reading posted on ' + KR3S + ' as I link');
  c.eq('the box starts unticked', lk.clr, false);
  /* a specification link carries no readings up: nothing to say */
  c.click('Specification');
  c.eq('specification: no note, no box', [c.vals.kpi.lk.hasOwn, c.vals.kpi.lk.canClear], [false, false]);
  c.ok(!c.see('Readings linked here stop at'), 'the note is gone');
  c.click('Contribute');
  c.eq('contribute: the note again', c.vals.kpi.lk.hasOwn, true);
});
c.step('chain: Link with the box ticked clears KR3’s own reading; the target shows the whole path', () => {
  c.check('Clear the reading posted on ' + KR3S + ' as I link', true);
  c.eq('ticked', c.vals.kpi.lk.clr, true);
  const ids0 = doc(c).kpis.map((k) => k.id);
  const model0 = (c.c.D.spec['SPEC-DIV-EL'].kpiUpdates || []).filter((u) => u.kpiId === MODEL).length;
  c.click('Link');
  c.expect('Linked to ' + KR3S + ' (contribute). Cleared 1 reading posted on ' + KR3S + '.');
  made = doc(c).kpis.find((x) => ids0.indexOf(x.id) < 0);
  c.eq('the record', [made.hostType, made.hostId, made.linkParent, made.linkType, made.target], ['stageGate', SGA2, XO, 'contribute', null]);
  c.eq('KR3’s own reading gone', readsOf(c, XO).length, 0);
  c.eq('the model’s reading, in Product spec’s document, untouched', (c.c.D.spec['SPEC-DIV-EL'].kpiUpdates || []).filter((u) => u.kpiId === MODEL).length, model0);
  const r = row(c, made.id);
  c.eq('the target row', [r.name, r.badges.map((b) => b.label), r.crit, r.critTag, r.cur], ['H₂ in O₂', ['Linked → KR3 → Tera 25-30-R5'], '≤ 1%', 'Inherited', 'No reading']);
  c.eq('its badge names each host', r.badges[0].title, 'Inherits from model Tera 25-30-R5 spec (contribute). Readings go to ' + KR3S + ', then model Tera 25-30-R5 spec.');
  c.eq('KR3’s KPI: linked up, and linked from the gate', row(c, XO).badges.map((b) => b.label), ['Linked → Tera 25-30-R5', 'Linked from SG-A2']);
  c.eq('… and names it', row(c, XO).badges[1].title, 'Gate “Durability screen, 500 h” (contribute) links to this one');
  c.eq('KR3 has no reading now', row(c, XO).cur, 'No reading');
  const P = pool(c);
  c.eq('the engine walks the chain', [RD.rootOf(made, P).id, RD.effTarget(made, P), RD.kpiName(made, P)], [MODEL, 1, 'H₂ in O₂']);
});
c.step('chain: a reading on the gate reaches KR3, its score and the objective’s', () => {
  c.click(POST('H₂ in O₂'), { within: 'kpi-t:all:stageGate:' + SGA2 });
  c.type('New value for H₂ in O₂', '1.25', { within: 'kpi-t:all:stageGate:' + SGA2 });
  c.key('New value for H₂ in O₂', 'Enter', { within: 'kpi-t:all:stageGate:' + SGA2 });
  c.expect('Reading posted.');
  c.eq('posted on the gate’s target', (doc(c).kpiUpdates || []).filter((u) => u.kpiId === made.id).map((u) => u.value), [1.25]);
  const em = emOf(c), P = pool(c);
  c.eq('KR3’s KPI takes it', [row(c, XO).cur, RD.effValue(kpi(c, XO), P, em)], ['1.25%', 1.25]);
  c.eq('KR3 scores it (1 ÷ 1.25)', [RD.keyResultScore(KR3, em), row(c, XO).score], [80, '80']);
  c.eq('the objective follows', sideScore(c, OBJ), round(RD.objectiveScore(OBJ, em)));
  /* up to the model: its own reading still outranks, as the Link sheet said */
  const emAll = RD.withPortfolio(c.c.D.portfolio, Object.assign({ [c.c.ctx.divId]: doc(c) }, c.c.D.spec));
  const PA = P.concat(c.c.D.spec['SPEC-DIV-EL'].kpis.filter((k) => !P.some((x) => x.id === k.id)));
  c.eq('the model keeps its own 0.62', RD.effValue(PA.find((k) => k.id === MODEL), PA, emAll), 0.62);
  /* … and once it has none, the gate's reading reaches it through KR3 */
  const sp = c.c.D.spec['SPEC-DIV-EL'];
  const kept = sp.kpiUpdates;
  sp.kpiUpdates = (kept || []).filter((u) => u.kpiId !== MODEL);
  const e2 = RD.effValueSource(PA.find((k) => k.id === MODEL), PA, RD.withPortfolio(c.c.D.portfolio, Object.assign({ [c.c.ctx.divId]: doc(c) }, c.c.D.spec)));
  c.eq('without it, the model reads the gate’s 1.25', [e2 && e2.value, e2 && e2.src], [1.25, made.id]);
  sp.kpiUpdates = kept;
});
c.step('chain: a host never links twice into the same chain; another gate still may', () => {
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  let ids = offered();
  c.ok(ids.indexOf(XO) < 0 && ids.indexOf(MODEL) < 0 && ids.indexOf(MEA) < 0, 'SG-A2: neither KR3’s KPI, the model’s, nor the MEA’s that reaches it');
  c.ok(ids.indexOf(CV) >= 0, 'SG-A2: KR1’s KPI still');
  c.click('Cancel');
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA1 });
  ids = offered();
  c.ok(ids.indexOf(XO) >= 0 && ids.indexOf(MODEL) >= 0, 'SG-A1: both');
  c.click('Cancel');
  c.clean('after the chain');
});
c.step('chain: deleting KR3 re-links the gate’s target to the model, and says so first', () => {
  closeSheets(c);
  c.click('Key results');
  c.click('Actions for KR3');
  c.click('Delete key result');
  c.expect('Delete KR3?');
  const body = c.c.state.dlg.body;
  c.ok(body.indexOf('H₂ in O₂ on gate “Durability screen, 500 h” links to it; it will link straight to H₂ in O₂ on model Tera 25-30-R5 spec instead, so its readings still reach it.') >= 0, 'the confirm says where the target goes: ' + body);
  c.ok(body.indexOf('stand alone') < 0 && body.indexOf('stands alone') < 0, 'nothing is left standing alone');
  c.click('Delete key result', { within: 'Delete KR3?' });
  c.ok(/^“.*” deleted, with its KPI/.test(c.toasts().slice(-1)[0]), 'says what went: ' + c.toasts().slice(-1));
  const k = kpi(c, made.id);
  c.eq('the target now links to the model, keeping its reading', [k.linkParent, k.linkType, k.target, (doc(c).kpiUpdates || []).filter((u) => u.kpiId === made.id).length], [MODEL, 'contribute', null, 1]);
  c.eq('the engine', [RD.rootOf(k, pool(c)).id, RD.effTarget(k, pool(c))], [MODEL, 1]);
  c.clean('after deleting KR3');
});
}

/* … and a model's KPI that itself links to the product (December 4): the model's Stack power links to the Tera stack's
   Rated stack power. The pool now carries such a model KPI (linked model KPIs were left out before), so KR1 is offered it
   with where it leads; a gate links to KR1's new KPI; the gate's reading reaches KR1, and the product once the model's
   own readings, in Product spec's document, no longer stop it, as the sheet says. */
{
const c = new Sim(file);
const SP = 'KPI-EL-1-1-1-1', RSP = 'KPI-PRD-EL-1-1', INI = 'KPI-EL-01-1', KR1 = 'KR-EL-2026Q4-01-1', SGA1 = 'SG-EL-2026Q4-01-1';
const SGA3 = 'SG-EL-2026Q4-01-3', SGA4 = 'SG-EL-2026Q4-01-4';
const KR1S = 'key result “Demonstrate cell-to-cell uniformity across the 10-cell build”', KR3S = 'key result “Hold H₂-in-O₂ crossover under 1% at 30 bar”';
const pick = (id) => c.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === id, true);
const fresh = (ids0) => doc(c).kpis.find((x) => ids0.indexOf(x.id) < 0);
const linkFrom = (table, id, rel) => {
  c.click('Link a metric', { within: table });
  pick(id);
  if (rel) c.click(rel);
  const ids0 = doc(c).kpis.map((k) => k.id);
  c.click('Link');
  return fresh(ids0);
};
let k1 = null, g1 = null;
c.step('chain to the product: KR1 is offered the model’s Stack power, which itself links to the product', () => {
  c.ok(pool(c).some((k) => k.id === SP), 'the model’s linked KPI is in the pool');
  openReadings(c);
  c.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR1 });
  const opt = c.vals.kpi.lk.items.find((i) => i.id === SP);
  c.eq('offered, with where it leads', opt && opt.sub, '≥ 25 kW, links to product Tera stack');
  /* the initiative's KPI has a reading posted in Planning, in the portfolio: named, and not clearable from here */
  pick(INI);
  c.eq('an initiative KPI’s reading, posted in Planning', [c.vals.kpi.lk.ownText, c.vals.kpi.lk.canClear], ['Readings linked here stop at initiative Tera component lock: it has 1 reading of its own, posted in Planning, and a KPI’s own readings outrank the ones linked to it.', false]);
  pick(SP);
  c.eq('the path', c.vals.kpi.lk.pickedText, 'Links to model Tera 25-30-R5 spec, then product Tera stack.');
  c.eq('the model’s own readings, posted in Product spec, stop what comes up', c.vals.kpi.lk.ownText, 'Readings linked here stop at model Tera 25-30-R5 spec: it has 2 readings of its own, posted in Product spec, and a KPI’s own readings outrank the ones linked to it.');
  c.ok(!c.vals.kpi.lk.canClear, 'nothing to clear from here: they are in Product spec’s document');
  const ids0 = doc(c).kpis.map((k) => k.id);
  c.click('Link');
  c.expect('Linked to model Tera 25-30-R5 spec (contribute).');
  k1 = fresh(ids0);
  c.eq('the record', [k1.hostType, k1.hostId, k1.linkParent, k1.linkType], ['keyResult', KR1, SP, 'contribute']);
  c.eq('the engine', [RD.rootOf(k1, pool(c)).id, RD.effTarget(k1, pool(c))], [RSP, 25]);
});
c.step('chain to the product: a gate links to KR1’s new KPI; its reading reaches KR1, then the product', () => {
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA1 });
  const opt = c.vals.kpi.lk.items.find((i) => k1 && i.id === k1.id);
  c.eq('offered, with the whole path', opt && opt.sub, '≥ 25 kW, links to model Tera 25-30-R5 spec, then product Tera stack');
  pick(k1.id);
  const ids0 = doc(c).kpis.map((k) => k.id);
  c.click('Link');
  g1 = fresh(ids0);
  c.eq('the target names the whole path', row(c, g1.id).badges.map((b) => b.label), ['Linked → KR1 → Tera 25-30-R5 → Tera stack']);
  c.click(POST('Rated stack power'), { within: 'kpi:' + g1.id });
  c.type('New value for Rated stack power', '26.5', { within: 'kpi:' + g1.id });
  c.key('New value for Rated stack power', 'Enter', { within: 'kpi:' + g1.id });
  c.expect('Reading posted.');
  c.eq('KR1’s KPI takes it', row(c, k1.id).cur, '26.5 kW');
  const P = pool(c), prod = P.find((k) => k.id === RSP);
  const emAll = () => RD.withPortfolio(c.c.D.portfolio, Object.assign({ [c.c.ctx.divId]: doc(c) }, c.c.D.spec));
  c.eq('the product: the model’s own latest outranks', RD.effValue(prod, P, emAll()), 24.1);
  const sp = c.c.D.spec['SPEC-DIV-EL'], kept = sp.kpiUpdates;
  sp.kpiUpdates = (kept || []).filter((u) => u.kpiId !== SP);
  const e = RD.effValueSource(prod, P, emAll());
  c.eq('without them, the product reads the gate’s 26.5', [e && e.value, e && e.src], [26.5, g1.id]);
  sp.kpiUpdates = kept;
  c.clean('after the chain to the product');
});
c.step('chain to the product: a specification link stops the path shown, and the readings', () => {
  const k3 = linkFrom('kpi-t:all:keyResult:' + KR3, SP, 'Specification');
  c.expect('Linked to model Tera 25-30-R5 spec (specification).');
  c.eq('KR3’s new KPI', [k3.hostId, k3.linkParent, k3.linkType], [KR3, SP, 'specification']);
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA2 });
  const opt = c.vals.kpi.lk.items.find((i) => i.id === k3.id);
  c.eq('offered to SG-A2: the path stops at its specification link', opt && opt.sub, '≥ 25 kW, links to model Tera 25-30-R5 spec (specification: readings stop below it)');
  c.expect('≥ 25 kW, links to model Tera 25-30-R5 spec (specification: readings stop below it)');
  pick(k3.id);
  c.eq('the model’s own readings lie past it: no note', c.vals.kpi.lk.hasOwn, false);
  c.click('Cancel');
  c.clean('after the specification link');
});
c.step('chain to the product: left unticked, the box clears nothing', () => {
  const n0 = readsOf(c, XO).length;
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA4 });
  pick(XO);
  c.eq('KR3’s reading could be cleared, but the box is unticked', [c.vals.kpi.lk.canClear, c.vals.kpi.lk.clr, n0], [true, false, 1]);
  c.click('Link');
  c.expect('Linked to ' + KR3S + ' (contribute).');
  c.ok(!c.see('Cleared'), 'nothing said cleared');
  c.eq('KR3’s own reading kept', readsOf(c, XO).length, n0);
});
c.step('chain to the product: a borrowed sample is named, and isn’t this KPI’s to clear', () => {
  const cv = kpi(c, CV), n = readsOf(c, HFR).length;
  c.ok(n > 0, 'the sample it borrows has readings');
  cv.readsFrom = HFR;   // as the key result editor sets it for a statistical KPI
  c.render();
  c.click('Link a metric', { within: 'kpi-t:all:stageGate:' + SGA3 });
  pick(CV);
  c.eq('the note', c.vals.kpi.lk.ownText, 'Readings linked here stop at ' + KR1S + ': it uses another KPI’s sample (' + n + (n === 1 ? ' reading' : ' readings') + '), and a KPI’s own readings outrank the ones linked to it.');
  c.eq('no box', c.vals.kpi.lk.canClear, false);
  /* where HFR borrows in turn, the engine reads the sample where it lives: the decay KPI's */
  const m = readsOf(c, DEC).length;
  kpi(c, HFR).readsFrom = DEC;
  c.render();
  c.eq('counted where the sample lives', [m !== n, c.vals.kpi.lk.ownText], [true, 'Readings linked here stop at ' + KR1S + ': it uses another KPI’s sample (' + m + (m === 1 ? ' reading' : ' readings') + '), and a KPI’s own readings outrank the ones linked to it.']);
  c.click('Cancel');
  delete cv.readsFrom;
  delete kpi(c, HFR).readsFrom;
  c.render();
});
c.step('chain to the product: the override sheet names each KPI on the way up', () => {
  c.click('key:kpi.override=Rated stack power', { within: 'kpi:' + g1.id });
  c.expect('Inherits “Rated stack power” (increase, kW) from product Tera stack, through ' + KR1S + ' and model Tera 25-30-R5 spec. Link: contribute, priority ' + kpi(c, g1.id).linkPriority + '.');
  c.click('Cancel');
});
c.step('chain to the product: deleting KR1 re-links its gates to the model, keeping the target they showed', () => {
  /* KR1's KPI overrides the model's 25 kW: SG-A1's target shows 26 kW */
  c.click('key:kpi.override=Rated stack power', { within: 'kpi:' + k1.id });
  c.type('Override target', '26');
  c.click('Save override');
  c.expect('Override saved.');
  c.eq('SG-A1’s target shows KR1’s 26 kW', RD.effTarget(kpi(c, g1.id), pool(c)), 26);
  /* SG-A3's target links to it directly */
  const d1 = linkFrom('kpi-t:all:stageGate:' + SGA3, k1.id, 'Direct');
  c.eq('SG-A3: direct', [d1.linkParent, d1.linkType], [k1.id, 'direct']);
  /* an older document where KR1's HFR KPI links to KR1's Stack power KPI (the Link sheet never offers a KPI at the
     same level), and SG-A4's target links to HFR: both go with KR1, so it links on past them */
  const hfr = kpi(c, HFR);
  Object.assign(hfr, { linkParent: k1.id, linkType: 'contribute', linkPriority: 1 });
  c.render();
  const h1 = linkFrom('kpi-t:all:stageGate:' + SGA4, HFR);
  c.eq('SG-A4 links to HFR', h1.linkParent, HFR);
  closeSheets(c);
  c.click('Key results');
  c.click('Actions for KR1');
  c.click('Delete key result');
  c.expect('Delete KR1?');
  const body = c.c.state.dlg.body;
  c.ok(body.indexOf('Rated stack power on gate “Build and leak-test the stack” links to it; it will link straight to Rated stack power on model Tera 25-30-R5 spec instead, so its readings still reach it.') >= 0, 'the confirm says where SG-A1’s target goes: ' + body);
  c.click('Delete key result', { within: 'Delete KR1?' });
  c.ok(/^“.*” deleted, with its /.test(c.toasts().slice(-1)[0]), 'says what went: ' + c.toasts().slice(-1));
  const g = kpi(c, g1.id), d = kpi(c, d1.id), h = kpi(c, h1.id), P = pool(c);
  c.eq('SG-A1: on the model, keeping 26 kW as its own', [g.linkParent, g.linkType, g.target, RD.effTarget(g, P)], [SP, 'contribute', 26, 26]);
  c.eq('SG-A3: on the model, shown exactly (a direct link takes no target of its own)', [d.linkParent, d.linkType, d.target, RD.effTarget(d, P)], [SP, 'direct', null, 25]);
  c.eq('SG-A4: past both KPIs that went, on the model', [h.linkParent, RD.rootOf(h, P).id], [SP, RSP]);
  c.eq('SG-A1’s reading still reaches the product (once the model has none of its own)', (() => {
    const sp = c.c.D.spec['SPEC-DIV-EL'], kept = sp.kpiUpdates;
    sp.kpiUpdates = (kept || []).filter((u) => u.kpiId !== SP);
    const e = RD.effValueSource(P.find((k) => k.id === RSP), P, RD.withPortfolio(c.c.D.portfolio, Object.assign({ [c.c.ctx.divId]: doc(c) }, c.c.D.spec)));
    sp.kpiUpdates = kept;
    return [e && e.value, e && e.src];
  })(), [26.5, g1.id]);
  c.clean('after deleting KR1');
});
}

/* … and a target inherited from Product spec counts in the scores (December 8; Corey: "I have a KPI linked from SG to KR
   to Product. The KPI is scored on the SG and Product, but not the KR"). KR3's new KPI links to the model's Stack power,
   in Product spec's document, and takes its ≥ 25 kW; gates link to it. The KPI rows always scored it (the module's pool
   holds the spec's KPIs), but the key result's, the gate's and the objective's scores, and auto-pass, were worked out
   over the portfolio and this division's document alone: the inherited target looked empty there, so the KPI was left
   out (KR3 "—"). The engine map now carries the specification documents (kit/core.js engineMap), as the Hub's does. */
{
const c = new Sim(file);
const SP = 'KPI-EL-1-1-1-1', SGA4 = 'SG-EL-2026Q4-01-4', SGA5 = 'SG-EL-2026Q4-01-5', TD = 'KPI-EL-2026Q4-01-7-1';
const pick = (id) => c.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === id, true);
const fresh = (ids0) => doc(c).kpis.find((x) => ids0.indexOf(x.id) < 0);
const linkFrom = (table, id) => {
  c.click('Link a metric', { within: table });
  pick(id);
  const ids0 = doc(c).kpis.map((k) => k.id);
  c.click('Link');
  return fresh(ids0);
};
const post = (kpiId, name, v) => {
  c.click(POST(name), { within: 'kpi:' + kpiId });
  c.type('New value for ' + name, v, { within: 'kpi:' + kpiId });
  c.key('New value for ' + name, 'Enter', { within: 'kpi:' + kpiId });
};
const em = () => c.c.ctx.em;
const bare = () => RD.withPortfolio(c.c.D.portfolio, { [c.c.ctx.divId]: doc(c) });   // the map before: no spec documents
const gate = (id) => doc(c).stageGates.find((g) => g.id === id);
let k3 = null;
c.step('inherited from Product spec: the engine map carries the specification documents', () => {
  c.eq('the portfolio, this division’s document, Product spec’s documents', Object.keys(em()).sort(), ['DIV-EL', 'SPEC-DIV-EL', 'SPEC-DIV-FC', RD.PORTFOLIO_KEY].sort());
  c.eq('and the page’s pull source (what layered objectives are scored over) carries them too', Object.keys(c.c.pullSource().spec || {}).sort(), ['SPEC-DIV-EL', 'SPEC-DIV-FC']);
});
c.step('inherited from Product spec: KR3’s KPI and a gate’s target linked to it score in KR3, the gate and the objective; the gate auto-passes', () => {
  doc(c).kpiUpdates = (doc(c).kpiUpdates || []).filter((u) => u.kpiId !== XO); c.c.D.version++; c.render();   // KR3 then rests on the new KPI
  c.eq('KR3 unread', [RD.keyResultScore(KR3, em()), sideScore(c, OBJ)], [null, round(RD.objectiveScore(OBJ, em()))]);
  openReadings(c);
  k3 = linkFrom('kpi-t:all:keyResult:' + KR3, SP);
  c.eq('KR3’s new KPI takes the model’s target', [k3.linkParent, k3.target, RD.effTarget(k3, pool(c))], [SP, null, 25]);
  /* SG-A5 has no target yet: its row on the Stage-gates tab offers Add linked KPI */
  closeSheets(c);
  c.click('Stage-gates', { within: 'Objective sections' });
  c.click('Add linked KPI', { within: 'gate-' + SGA5 });
  pick(k3.id);
  const ids0 = doc(c).kpis.map((k) => k.id);
  c.click('Link');
  const g5 = fresh(ids0);
  c.eq('SG-A5’s only target links to it', [g5.linkParent, doc(c).kpis.filter((k) => k.hostType === 'stageGate' && k.hostId === SGA5).length], [k3.id, 1]);
  c.click('Overview');
  openReadings(c);
  const obj0 = RD.objectiveScore(OBJ, bare());
  post(g5.id, 'Rated stack power', '26.5');
  c.expect('Reading posted.');
  c.eq('the rows, as before', [row(c, g5.id).cur, row(c, g5.id).score, row(c, k3.id).cur, row(c, k3.id).score], ['26.5 kW', '100', '26.5 kW', '100']);
  c.eq('KR3 scores it (XO unread counts 0)', RD.keyResultScore(KR3, em()), 50);
  c.eq('the gate scores it', RD.stageGateScore(SGA5, em()), 100);
  c.eq('and passes on it, today', [gate(SGA5).actualDate, gate(SGA5).completionMethod], [c.c.D.today, 'auto']);
  c.eq('without Product spec’s documents: unscored, as KR3 showed', [RD.keyResultScore(KR3, bare()), RD.stageGateScore(SGA5, bare())], [null, null]);
  c.ok(round(RD.objectiveScore(OBJ, em())) !== round(obj0), 'the objective’s score moves with KR3');
  c.eq('the sidebar shows it', sideScore(c, OBJ), round(RD.objectiveScore(OBJ, em())));
  closeSheets(c);
  c.click('Key results');
  const r3 = c.vals.kr.rows.find((r) => r.id === KR3);
  c.eq('the Key results tab: KR3 50', [r3.score, r3.detail], ['50', '1 of 2 KPIs on target']);
  c.clean('inherited, scored');
});
c.step('inherited from Product spec: a gate doesn’t pass on its other targets while the inherited one is short', () => {
  c.click('Overview');
  openReadings(c);
  const g4 = linkFrom('kpi-t:all:stageGate:' + SGA4, k3.id);
  post(g4.id, 'Rated stack power', '20');
  c.expect('Reading posted.');
  post(TD, 'Membrane thinning', '6');
  c.expect('Reading posted.');
  c.eq('its own target met, the inherited one short (20 of 25 kW)', [RD.kpiScoreResolved(kpi(c, TD), pool(c), em()), RD.kpiScoreResolved(kpi(c, g4.id), pool(c), em())], [100, 80]);
  c.eq('the gate: 90, still open', [RD.stageGateScore(SGA4, em()), gate(SGA4).actualDate], [90, null]);
  c.eq('without Product spec’s documents it read 100: it would have passed, ignoring the short target', RD.stageGateScore(SGA4, bare()), 100);
  c.eq('on load, the same (REPAIR.autoPass with the specification documents)', [c.ns.REPAIR.autoPass(JSON.parse(JSON.stringify(doc(c))), c.c.ctx.divId, c.c.D.portfolio, c.c.D.today, c.c.D.spec), c.ns.REPAIR.autoPass(JSON.parse(JSON.stringify(doc(c))), c.c.ctx.divId, c.c.D.portfolio, c.c.D.today)], [0, 1]);
  post(g4.id, 'Rated stack power', '25.4');
  c.eq('met: it passes', [RD.stageGateScore(SGA4, em()), gate(SGA4).actualDate, gate(SGA4).completionMethod], [100, c.c.D.today, 'auto']);
  closeSheets(c);
  c.clean('inherited, short');
});
}

/* … and what Product spec reads (December 8, mods/ssrc): a product KPI or a model's specification may read a KPI
   here by naming it in its `sources`. The KPI shows "Read by Tera stack" and nothing about it changes; deleting it says
   the product stops reading it. A milestone target's sources keep Planning's own message, and no badge. */
{
const r = new Sim(file);
const PRD = 'KPI-PRD-EL-1-1', SE = 'KPI-EL-1-1-2-1';
r.step('Read by: a product KPI and a model’s specification read Cell voltage; the milestone that reads it is not listed', () => {
  openReadings(r);
  const cur0 = row(r, CV).cur, score0 = row(r, CV).score;
  r.ok(!row(r, CV).badges.some((x) => /^Read by/.test(x.label)), 'before: only a milestone target reads it, no badge');
  closeSheets(r);
  r.c.D.portfolio.kpis.find((k) => k.id === PRD).sources = [CV];
  r.c.D.spec['SPEC-DIV-EL'].kpis.find((k) => k.id === SE).sources = [CV];
  r.c.D.version++; r.render();
  openReadings(r);
  const b = row(r, CV).badges.find((x) => /^Read by/.test(x.label));
  r.eq('one badge for both', [b.label, b.title], ['Read by Tera stack and Tera 25-30-R5', 'Product spec reads its value into “Rated stack power” on product Tera stack and “Specific energy” on model Tera 25-30-R5. Its target here stays its own, and nothing about it changes here.']);
  r.expect('Read by Tera stack and Tera 25-30-R5');
  r.eq('its value and score here are unchanged', [row(r, CV).cur, row(r, CV).score], [cur0, score0]);
  r.ok(!row(r, HFR).badges.some((x) => /^Read by/.test(x.label)), 'a KPI nothing reads: no badge');
  r.c.D.portfolio.kpis.find((k) => k.id === PRD).sources = [CV, HFR];
  r.c.D.version++; r.render();
  r.eq('the product reads two: each says so', [row(r, CV).badges.find((x) => /^Read by/.test(x.label)).label, row(r, HFR).badges.find((x) => /^Read by/.test(x.label)).label], ['Read by Tera stack and Tera 25-30-R5', 'Read by Tera stack']);
  r.clean('read by');
});
r.step('deleting it says the product and the model stop reading it, beside the milestone (Cancel keeps it)', () => {
  r.click('key:kpi.name=Cell voltage at 2 A/cm²');
  r.click('Delete KPI', { within: 'Editor' });
  const body = r.c.state.dlg.body;
  r.ok(body.indexOf('The milestone target “Cell voltage at 2 A/cm²” reads its value from this KPI. ') >= 0, 'the milestone target, as before: ' + body);
  r.ok(body.indexOf('Product spec’s “Rated stack power” (product Tera stack) and “Specific energy” (model Tera 25-30-R5) read its value from this KPI and will stop. ') >= 0, 'Product spec’s readers');
  r.click('Cancel', { within: 'Delete “Cell voltage at 2 A/cm²”?' });
  r.ok(!!kpi(r, CV), 'kept');
  closeSheets(r);
  r.clean('delete');
});
r.step('read-only: the badge still shows', () => {
  setRo(r, true);
  openReadings(r);
  r.ok(row(r, CV).badges.some((x) => x.label === 'Read by Tera stack and Tera 25-30-R5'), 'shown read-only');
  closeSheets(r);
  setRo(r, false);
  r.clean('read-only');
});
}

closeSheets(s);
done();
} else {
/* ============================================================= Sales */
const s = new Sim(file);
const OBJ = 'OBJ-BD-2026Q4-01', KR2 = 'KR-BD-2026Q4-01-2', PV = 'KPI-BD-2026Q4-01-2-1';
s.clean('initial');

s.step('Latest readings on the Overview', () => {
  const L = s.vals.kpi.latest;
  s.eq('newest reading', [L.rows[0].name, L.rows[0].val, L.rows[0].meta], ['Qualified pipeline value', '3.6 $M', 'Sam, 3 days ago']);
  s.expect('Sam, 3 days ago');
});

s.step('Post a reading; KR and objective scores follow the engine', () => {
  openReadings(s);
  const r0 = row(s, PV);
  s.eq('row', [r0.cur, r0.crit, r0.score, r0.stWord], ['3.6 $M', '≥ 4.5 $M', '80', 'On track']);
  s.ok(!r0.chip, 'no analysis chip in Sales');
  s.click(POST('Qualified pipeline value'), IN(s));
  s.type('New value for Qualified pipeline value', '4');
  s.key('New value for Qualified pipeline value', 'Enter');
  s.expect('Reading posted.');
  const u = readsOf(s, PV).slice(-1)[0];
  s.eq('reading', [u.value, u.by, u.note], [4, 'corey@celadyne.com', '']);
  const em = emOf(s);
  s.eq('KR score', Math.round(RD.keyResultScore(KR2, em)), 89);
  s.eq('row score', row(s, PV).score, '89');
  s.eq('sidebar objective score', sideScore(s, OBJ), round(RD.objectiveScore(OBJ, em)));
  s.clean('after posting');
});

s.step('Sales has no Connect data or analysis provenance', () => {
  s.ok(!s.has('Connect data'), 'no Connect data button');
  api(s).openConnect(s.c, s.c.ctx, { host: { type: 'keyResult', id: KR2 } });
  s.render();
  s.expect('Connect data is part of the Execution app.');
  s.eq('no connect sheet', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  closeSheets(s);
  s.click('Settings');
  s.expectNot('Simulate an unreadable analysis index');
  s.click('Close');
});

s.step('Targets, statistical readings and links work the same in Sales', () => {
  openReadings(s);
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.type('Name', 'Pilot proposals out');
  s.click('Statistical');
  s.type('Read count', '3');
  s.type('Target', '2');
  s.type('Unit', 'proposals');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Save KPI');
  s.expect('KPI saved.');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('record', [k.id, k.objectiveId, k.hostType, k.hostId, k.targetType, k.statistic, k.readCount, k.direction, k.target, k.unit],
    [RD.allocId('kpi', OBJ, ids0), OBJ, 'keyResult', KR2, 'statistical', 'average', 3, 'up', 2, 'proposals']);
  s.ok(s.has('Add readings for Pilot proposals out', IN(s)), 'no value yet: Add readings');
  s.click(READS('Pilot proposals out'), IN(s));
  s.type('New reading for Pilot proposals out', '2');
  s.click('Add reading');
  s.eq('partial check-in', [row(s, k.id).sub, row(s, k.id).math, row(s, k.id).score], ['Average, 1 of 3 samples', '100 × 1/3 samples', '33']);
  s.eq('engine', round(RD.kpiScoreParts(kpi(s, k.id), pool(s), emOf(s)).score), '33');
  s.click('Close readings');
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.expect('Initiative: Utility pilot program');
  const ids1 = doc(s).kpis.map((x) => x.id);
  s.click('Link');
  s.expect('Linked to initiative Utility pilot program (contribute).');
  const m = doc(s).kpis.find((x) => ids1.indexOf(x.id) < 0);
  s.eq('member', [m.linkParent, m.linkType, m.linkPriority], ['KPI-BD-01-1', 'contribute', 1]);
  s.eq('member row', [row(s, m.id).name, row(s, m.id).crit, row(s, m.id).critTag], ['Signed pilot capacity', '≥ 3 MW', 'Inherited']);
});

s.step('Sales: drawer remove and new batch, edit and delete targets, override and unlink', () => {
  const k = doc(s).kpis.find((x) => x.name === 'Pilot proposals out');
  s.click(READS('Pilot proposals out'), IN(s));
  s.click('Start a new batch');
  s.type('New reading for Pilot proposals out', '3');
  s.key('New reading for Pilot proposals out', 'Enter');
  s.eq('new batch counts alone', row(s, k.id).drawer.cnt, '1 of 3 samples');
  s.click('Remove reading 3');
  s.eq('removed', readsOf(s, k.id).length, 1);
  s.key('New reading for Pilot proposals out', 'Escape');
  /* edit to a range with average ± width, then delete it from the sheet */
  s.click('key:kpi.name=Pilot proposals out');
  s.click('Range');
  s.click('Average ± width %');
  s.type('Average', '4');
  s.type('Width %', '50');
  s.expect('Full credit from 3 to 5 (width 2); zero one width outside.');
  s.key('Name', 'Enter');
  s.eq('range saved', [kpi(s, k.id).target, kpi(s, k.id).rangeSpec], [{ lo: 3, hi: 5 }, { mode: 'pct', center: 4, pct: 50 }]);
  s.click('key:kpi.name=Pilot proposals out');
  s.click('Delete KPI', { within: 'Editor' });
  s.expect('Its 1 reading will be deleted too. You’ll have 10 seconds to undo it.');
  s.click('Delete KPI', { within: 'Delete “Pilot proposals out”?' });
  s.eq('deleted with its readings', [!!kpi(s, k.id), readsOf(s, k.id).length], [false, 0]);
  /* the linked member made above: override, then unlink from the row menu */
  const m = doc(s).kpis.find((x) => x.linkParent === 'KPI-BD-01-1');
  s.click('key:kpi.override=Signed pilot capacity');
  s.type('Override target', '2');
  s.type('Name here', 'Pilot MW this quarter');
  s.click('Save override');
  s.eq('override', [kpi(s, m.id).target, kpi(s, m.id).localName, row(s, m.id).crit, row(s, m.id).critTag], [2, 'Pilot MW this quarter', '≥ 2 MW', 'Override']);
  s.click('Actions for Pilot MW this quarter');
  s.click('Unlink');
  s.eq('unlinked', [kpi(s, m.id).linkParent, kpi(s, m.id).name, kpi(s, m.id).target], [null, 'Pilot MW this quarter', 2]);
  s.click('Actions for Pilot MW this quarter');
  s.click('Delete KPI');
  s.expect('“Pilot MW this quarter” deleted.');
  s.eq('gone', !!kpi(s, m.id), false);
  s.clean('sales flows');
});

s.step('Sales: sheet navigation, statistic and sample fields, latest readings', () => {
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.click('Back');
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.type('Name', 'Proposal win rate');
  s.click('Statistical');
  s.type('Statistic', 'median');
  s.type('Readings come from', '');
  s.type('Read count', '4');
  s.click('Increase');
  s.type('Target', '40');
  s.type('Unit', '%');
  s.key('Target', 'Enter');
  const k = doc(s).kpis.find((x) => x.name === 'Proposal win rate');
  s.eq('saved', [k.statistic, k.readCount, k.target, k.unit, 'readsFrom' in k], ['median', 4, 40, '%', false]);
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.click('Direct');
  s.expect('Direct mirrors the target metric: the target is always inherited and the reading rolls up.');
  s.click('Back');
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.click('Close');
  s.click('Done');
  s.eq('all closed', s.c.state.sheets.length, 0);
  s.click('key:kpi.latestRow=~Qualified pipeline value');
  s.ok(row(s, PV).hl, 'highlighted from the Overview');
});

s.step('Sales: blank blur cancels; range by min / max; a gate links to it and overrides the range', () => {
  closeSheets(s);
  openReadings(s);
  const GATE = 'SG-BD-2026Q4-01-2';
  /* leaving a blank field cancels: only an explicit Enter clears */
  const n0 = readsOf(s, PV).length;
  s.click(POST('Qualified pipeline value'), IN(s));
  s.type('New value for Qualified pipeline value', '');
  s.fire(s.find('New value for Qualified pipeline value', { handler: 'onBlur' }), 'onBlur');
  s.eq('blank blur posts nothing', readsOf(s, PV).length, n0);
  s.ok(!s.has('New value for Qualified pipeline value'), 'editor closed');
  /* Cancel and Close leave without saving */
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.type('Name', 'Deal size band');
  s.click('Cancel');
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.click('Close');
  s.eq('nothing saved', doc(s).kpis.some((x) => x.name === 'Deal size band'), false);
  s.eq('back on Readings', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  /* the Readings sheet stacked on the target sheet: its Close and Back both return to the target sheet */
  s.click('Add KPI', { within: 'kpi-t:all:keyResult:' + KR2 });
  api(s).openAll(s.c, s.c.ctx);
  s.render();
  s.click('Close');
  s.eq('top readings closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all', 'kpi.target']);
  api(s).openAll(s.c, s.c.ctx);
  s.render();
  s.click('Back');
  s.eq('back to the target sheet', s.c.state.sheets.map((x) => x.kind), ['kpi.all', 'kpi.target']);
  /* a range entered as minimum / maximum (normalised) */
  s.type('Name', 'Deal size band');
  s.click('Range');
  s.type('Minimum', '6');
  s.type('Maximum', '2');
  s.expect('Full credit from 2 to 6 (width 4); zero one width outside.');
  s.type('Unit', '$M');
  const ids0 = doc(s).kpis.map((k) => k.id);
  s.click('Save KPI');
  s.expect('KPI saved.');
  const k = doc(s).kpis.find((x) => ids0.indexOf(x.id) < 0);
  s.eq('range record', [k.hostId, k.direction, k.target, k.unit], [KR2, 'range', { lo: 2, hi: 6 }, '$M']);
  s.eq('range target text', row(s, k.id).crit, '2 to 6 $M');
  /* the gate links to the key result's KPI (picked in the tree), then overrides the range */
  s.click('Link a metric', { within: 'kpi-t:all:stageGate:' + GATE });
  s.check((el) => el.tag === 'input' && el.scope && el.scope.kpi_i && el.scope.kpi_i.id === k.id, true);
  const ids1 = doc(s).kpis.map((x) => x.id);
  s.click('Link');
  const m = doc(s).kpis.find((x) => ids1.indexOf(x.id) < 0);
  s.eq('gate member', [m.hostType, m.hostId, m.linkParent, m.linkType, row(s, m.id).crit], ['stageGate', GATE, k.id, 'contribute', '2 to 6 $M']);
  s.click('key:kpi.override=Deal size band');
  s.click('Back');
  s.click('key:kpi.override=Deal size band');
  s.click('Close');
  s.click('key:kpi.override=Deal size band');
  s.click('Cancel');
  s.eq('override sheet closed', s.c.state.sheets.map((x) => x.kind), ['kpi.all']);
  s.click('key:kpi.override=Deal size band');
  s.expect('Inherited target: 2 to 6 $M.');
  s.type('Override minimum', '3');
  s.type('Override maximum', '5');
  s.click('Save override');
  s.expect('Override saved.');
  s.eq('range override', [kpi(s, m.id).target, row(s, m.id).crit, row(s, m.id).critTag], [{ lo: 3, hi: 5 }, '3 to 5 $M', 'Override']);
  s.click('key:kpi.override=Deal size band');
  s.click('Delete target', { within: 'Editor' });
  s.expect('“Deal size band” deleted.');
  s.eq('member deleted', !!kpi(s, m.id), false);
  s.click('Actions for Deal size band');
  s.click('Delete KPI');
  s.eq('definer deleted', !!kpi(s, k.id), false);
  s.clean('sales range override');
});

s.step('Link sheet empty state', () => {
  const saved = s.c.D.portfolio.kpis;
  s.c.D.portfolio.kpis = saved.filter((k) => k.id !== 'KPI-BD-01-1');
  s.render();
  s.click('Link a metric', { within: 'kpi-t:all:keyResult:' + KR2 });
  s.expect('No linkable metric in scope. Define a KPI here, one at the initiative or milestone level, or one on a product or model in this objective’s family.');
  s.eq('Link disabled', s.vals.kpi.lk.canLink, false);
  s.click('Cancel');
  s.c.D.portfolio.kpis = saved;
  s.render();
});

s.step('Read-only in Sales', () => {
  closeSheets(s);
  setRo(s, true);
  s.click('View readings');
  s.ok(!s.has('Add KPI') && !s.has(POST('Qualified pipeline value'), IN(s)), 'editing off');
  s.eq('values visible', row(s, PV).cur, '4 $M');
  setRo(s, false);
});
/* All divisions (December 8): another division's objectives are scored over the specification documents too, so a
   target a key result's KPI takes from Product spec counts there as on its own division's page */
s.step('All divisions: another division’s objective counts a target inherited from Product spec', () => {
  closeSheets(s);
  const HUB = 'OBJ-BD-2027Q1-01', KRH = 'KR-BD-2027Q1-01-1', SP = 'KPI-EL-1-1-1-1', PT = s.c.D.docs['BIZ-DIV-PT'];
  s.c.D.portfolio.objectives.find((o) => o.id === HUB).divisionId = 'DIV-PT';   // its key result is in Partnerships' document
  PT.kpis.push({ id: 'KPI-PT-X-1', objectiveId: HUB, hostType: 'keyResult', hostId: KRH, linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null, order: 9 });
  PT.kpiUpdates = (PT.kpiUpdates || []).concat([{ id: 'UPD-PT-X-1', kpiId: 'KPI-PT-X-1', value: 26.5, timestamp: s.c.now(), note: '' }]);
  s.c.D.version++; s.render();
  s.eq('All divisions, Business Development on screen', [s.c.ctx.all, s.c.ctx.divId], [true, 'DIV-BD']);
  const g = s.vals.sh.objGroups.find((x) => x.div === 'Partnerships');
  const em = RD.withPortfolio(s.c.D.portfolio, Object.assign({ 'DIV-PT': PT }, s.c.D.spec)), bare = RD.withPortfolio(s.c.D.portfolio, { 'DIV-PT': PT });
  s.eq('Partnerships lists it with its score', g && g.objs.map((x) => [x.name, x.right]), [['Build the Q1 hydrogen-hub pipeline', round(RD.objectiveScore(HUB, em))]]);
  s.eq('the inherited target counts: the key result reads its 26.5 kW (100) beside its other KPI', [RD.keyResultScore(KRH, em) > RD.keyResultScore(KRH, bare), round(RD.objectiveScore(HUB, em)) !== round(RD.objectiveScore(HUB, bare))], [true, true]);
});
closeSheets(s);
done();
}

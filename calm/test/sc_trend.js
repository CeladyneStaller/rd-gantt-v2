/* Scores over time, by clicking (mods/trend, December 23; N-3, claude/scores-over-time.md): Planning's company line, what
   moved, a division's and an objective's sheet; an objective's line in Execution and Sales with every change to it; the
   change under each score in My Projects; a KPI that reads other work; first nights, missing ones, none, and a broker that
   keeps none, where each page is as it was.
     node test/sc_trend.js out/Plan-A.dc.html       and Main, Sales-A, Mine-A
   The nights are the sample's (mods/trend/seed.js, made from its own documents and history by test/nights.js). The figures
   on records made by hand: test/trend.js. Asking the broker for them: test/sc_trend_live.js. */
const { Sim, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/Plan-A.dc.html';
let s = new Sim(FILE);
const APP = s.c.APP, { RD, TR, F } = s.ns, CTO = 'corey@celadyne.com', TORU = 'toru@celadyne.com', MAYA = 'maya@celadyne.com', TD = 2477;
const O1 = 'OBJ-EL-2026Q4-01', O2 = 'OBJ-EL-2026Q4-02', FC1 = 'OBJ-FC-2026Q4-01', FC3 = 'OBJ-FC-2026Q4-03', BD1 = 'OBJ-BD-2026Q4-01', EL = 'EXEC-DIV-EL';
const fresh = (who) => { s = new Sim(FILE); if (who) { s.c.setViewer(who); s.render(); } return s; };
const D = () => s.c.D, obj = (id) => D().portfolio.objectives.find((o) => o.id === id);
/* elements inside the element with this data-k */
const box = (k) => { const e = s.els.find((x) => x.attrs['data-k'] === k); if (!e) throw new Error('nothing with data-k ' + k); return e; };
const inside = (el, e) => { let p = el.parent; while (p) { if (p === e) return true; p = p.parent; } return false; };
const here = (k) => s.els.some((x) => x.attrs['data-k'] === k), said = (k) => textOf(box(k)), cls = (k, c) => s.els.filter((e) => inside(e, box(k)) && (' ' + (e.attrs.class || '') + ' ').indexOf(' ' + c + ' ') >= 0);
const texts = (k, c) => cls(k, c).map(textOf);
/* every row of an open sheet's table: name, then, now, change */
const rows = (k) => cls(k, 'tr-rr').map((r) => s.els.filter((e) => e.parent === r && e.attrs.role === 'cell').map(textOf)).map((c) => [c[0], c[2], c[3], c[4]]);
/* only some of the sample's nights: { days } or a rule on the day; o: { hand, missed } */
function nights(keep, o) {
  const r = D().scores, all = [], out = { nights: [], hand: [], taken: {}, s: {}, missed: null };
  r.nights.forEach((n) => { for (let d = n[0]; d <= n[1]; d++) if (keep(d)) all.push(d); });
  all.forEach((d) => { const l = out.nights[out.nights.length - 1]; if (l && l[1] === d - 1) l[1] = d; else out.nights.push([d, d]); });
  Object.keys(r.s).forEach((k) => { let was; all.forEach((d) => { const v = TR.val(s.c, k, d), n = v === undefined ? null : v; if (n !== (was === undefined ? null : was)) (out.s[k] = out.s[k] || []).push([d, n]); was = n; }); });
  D().scores = Object.assign(out, o || {}); D().version++; s.render();
}
const none = () => { D().scores = null; D().version++; s.render(); };

if (APP === 'plan') {
  const ov = () => { s.c.setState({ tab: 'overview' }); s.render(); }, sheet = () => (s.c.sheet() || {}).kind || '', rowsOf = () => s.vals.trend.ov.moved.rows;
  s.step('the Overview opens with the company’s score for this quarter, and its line', () => {
    ov();
    s.eq('its overall score stays the big one; this quarter’s beside it, and its change', [said('tr-company'), s.vals.trend.ov.chart.end], ['Q4 2026 56 34 since last week', '56']);
    s.eq('the whole number of the page’s own', s.vals.trend.ov.score, F.score(RD.rollupCompany(D().portfolio, s.c.ctx.em, '2026Q4')));
    s.eq('up', [s.vals.trend.ov.d.up, s.vals.trend.ov.d.title], [true, 'Up 34 since Oct 6: 22 then, 56 now']);
    s.ok(s.see('The divisions’ mean for this quarter’s objectives, each night') && s.see('Mean of division scores'), 'both said');
    s.ok(!here('tr-note'), 'nothing to explain: the record is longer than four weeks');
    s.eq('the quarter’s days along the foot', s.vals.trend.ov.chart.ticks.map((t) => t.t), ['Oct 1', 'Nov 1', 'Dec 1', 'Dec 31', 'Today']);
    const hit = s.vals.trend.ov.chart.hits;
    s.eq('a night to point at for each since Oct 1, and today', [hit.length, hit[0].title, hit[hit.length - 1].title], [13, 'Oct 1', 'Today']);
    s.eq('pointing at one: the company’s, and each division’s', [hit[8].title, hit[8].score, hit[8].rows.map((r) => r.t)], ['Oct 9', '42', ['Fuel Cell', 'Electrolyzer', 'Business Development']]);
    s.clean('the Overview');
  });
  s.step('each unit’s and each division’s, on its heading and its card', () => {
    s.eq('units', ['Technical', 'Business'].map((u) => textOf(s.els.find((e) => / tr-uq /.test(' ' + (e.attrs.class || '') + ' ') && inside(e, s.els.find((x) => x.tag === 'section' && x.attrs['aria-label'] === u))))), ['Q4 2026 55 40', 'Q4 2026 57 23']);
    s.eq('cards', ['DIV-FC', 'DIV-EL', 'DIV-BD'].map((d) => texts(d, 'tr-card')[0]), ['Q4 2026 37 since last week', 'Q4 2026 45 since last week', 'Q4 2026 23 since last week']);
    s.ok(!cls('DIV-PT', 'tr-card').length, 'none for a division with no score this quarter or before');
    s.eq('an objective’s own tile: its change under its score', [texts(O1, 'tr-sc')[0], texts(FC3, 'tr-sc')[0]], ['73 58', '26 First score']);
  });
  s.step('what moved: what fell first, then the largest rises, then first scores', () => {
    s.eq('its heading', [s.vals.trend.ov.moved.title, s.vals.trend.ov.moved.sub], ['What moved since last week', 'Oct 6 to today. 6 of 6 Q4 2026 objectives: 5 up, 1 first score']);
    s.eq('in order', rowsOf().map((r) => [r.d.text, r.was, r.score]), [['63', '16', '79'], ['58', '15', '73'], ['35', '10', '45'], ['32', '20', '52'], ['23', '34', '57'], ['First score', '', '26']]);
    s.ok(said('mv-' + O1).indexOf('58 Qualify the 10-cell short stack for durability testing Electrolyzer, Toru 15 to 73') === 0, 'a row reads: ' + said('mv-' + O1).slice(0, 120));
    s.eq('why: the two key results that moved most, with their readings; and how many more', [texts('mv-' + O1, 'tr-kr').length, /and 1 more key result$/.test(said('mv-' + O1))], [2, true]);
    s.eq('each says from what to what, and why', texts('mv-' + O1, 'tr-kr'), ['Hold H₂-in-O₂ crossover under 1% at 30 bar no score to 100 H₂ in O₂ crossover read 0.62%', 'Validate the accelerated stress-test protocol v2 40 to 84']);
    s.eq('a first score, and what it did to its division', texts('mv-' + FC3, 'tr-why')[0], 'Its first score came on Oct 12, and takes Fuel Cell down 12.');
    s.ok(!/Hayashi|Toru logged|by Toru|corey@|toru@/.test(said('tr-moved')), 'who did it is not said (T-6 A)');
    s.ok(!here('tr-still'), 'every one of them moved');
    s.click('Qualify the 10-cell short stack for durability testing', { within: 'mv-' + O1 }); s.eq('a name opens its details', [sheet(), s.c.sheet().data.id], ['pov.detail', O1]);
    s.click('Close', { tag: 'button' }); s.eq('closed', sheet(), '');
  });
  s.step('since when: one choice for every change on the page, and it’s remembered', () => {
    s.eq('a week, to begin with', s.vals.trend.ov.seg.map((x) => [x.label, x.on]), [['Last week', 'true'], ['4 weeks ago', 'false'], ['Oct 1', 'false']]);
    s.click('key:trend.since=4 weeks ago');
    s.eq('four weeks', [said('tr-company'), s.vals.trend.ov.moved.title, s.vals.trend.ov.moved.sub.indexOf('Sep 15 to today.')], ['Q4 2026 56 56 in 4 weeks', 'What moved in 4 weeks', 0]);
    s.eq('on the cards and the tiles too', [texts('DIV-EL', 'tr-card')[0], texts(O1, 'tr-sc')[0]], ['Q4 2026 63 in 4 weeks', '73 First score']);
    s.click('Qualify the 10-cell short stack for durability testing', { within: 'mv-' + O1 }); s.eq('and on a sheet', texts('tr-obj', 'tr-cur')[0].slice(0, 14), '73 First score'); s.click('Close', { tag: 'button' });
    s.click('key:trend.since=Oct 1');
    s.eq('the quarter’s first day', [said('tr-company').indexOf('Q4 2026 56'), s.vals.trend.ov.moved.title, s.vals.trend.ov.moved.sub.indexOf('Oct 1 to today.')], [0, 'What moved since Oct 1', 0]);
    s.clean('since');
    s.click('key:trend.since=Last week'); s.eq('back', s.vals.trend.ov.d.text, '34');
    const keep = global.window.localStorage, store = {}; global.window.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    s.click('key:trend.since=4 weeks ago'); s.eq('kept in this browser, by person', JSON.parse(store.rd_scores_since), { [CTO]: 'm' });
    fresh(); ov(); s.eq('the next visit opens on it', s.vals.trend.ov.moved.title, 'What moved in 4 weeks');
    s.c.setViewer(TORU); s.render(); s.eq('someone else’s is their own', s.vals.trend.ov.moved.title, 'What moved since last week');
    store.rd_scores_since = 'damaged'; fresh(CTO); ov(); s.eq('a damaged one is a week', s.vals.trend.ov.moved.title, 'What moved since last week');
    s.click('key:trend.since=Oct 1'); s.eq('and is replaced', JSON.parse(store.rd_scores_since), { [CTO]: 'q' });
    global.window.localStorage = keep; fresh(CTO); ov();
  });
  s.step('a division’s sheet: this quarter’s line, the ones before, and overall', () => {
    s.click('~Electrolyzer', { tag: 'div', within: 'Technical' }); s.eq('opened', [sheet(), s.c.sheet().data.id], ['pov.detail', 'DIV-EL']);
    s.eq('the score and its change', [texts('tr-div', 'tr-cur')[0], s.vals.trend.div.seg.map((x) => [x.label, x.on])], ['63 45 since last week', [['Q4 2026', 'true'], ['Overall', 'false']]]);
    s.eq('its objectives under it: then, now, the change', rows('tr-div'), [['Qualify the 10-cell short stack for durability testing', '15', '73', '58'], ['Lock Tera 25-30-R5 components', '20', '52', '32']]);
    s.click('Close', { tag: 'button' }); s.click('~Fuel Cell', { tag: 'div', within: 'Technical' });
    s.eq('Fuel Cell has a quarter before', s.vals.trend.div.seg.map((x) => x.label), ['Q4 2026', 'Q3 2026', 'Overall']);
    s.ok(here('tr-div') && s.see('An objective’s first score, which joins the average'), 'where a first score joined is marked');
    s.eq('one mark for each of its three', s.vals.trend.div.chart.marks.length, 3);
    s.click('key:trend.quarter=Q3 2026');
    s.eq('last quarter’s: final, with no change', [texts('tr-div', 'tr-cur')[0], rows('tr-div')], ['100 Final', [['Qualify HP6-12 at 80 °C', '', '100', '']]]);
    s.eq('its days', [s.vals.trend.div.chart.ticks[0].t, s.vals.trend.div.chart.ticks.slice(-1)[0].t], ['Jul 1', 'Sep 30']);
    s.click('key:trend.quarter=Overall');
    s.eq('overall: every objective it has, the ones with no score last', [texts('tr-div', 'tr-cur')[0], rows('tr-div').map((r) => r[0]).sort(), rows('tr-div').slice(-1)[0]], ['62 20 since last week', D().portfolio.objectives.filter((o) => o.divisionId === 'DIV-FC').map((o) => o.statement).sort(), ['Scale coated MEA to 300 cm²', '', '—', '']]);
    s.clean('overall');
    s.click('key:trend.obj@' + FC1); s.eq('one of them opens over it', [sheet(), s.c.sheet().data.id, s.has('Back', { tag: 'button' })], ['pov.detail', FC1, true]);
    s.click('Back', { tag: 'button' }); s.eq('and Back returns, still on overall', [s.c.sheet().data.id, s.vals.trend.div.seg.find((x) => x.on === 'true').label], ['DIV-FC', 'Overall']);
    const h = (() => { s.click('key:trend.quarter=Q4 2026'); return s.vals.trend.div.chart.hits; })();
    s.eq('pointing at a night: which objectives moved it, and how many have a score', [h[h.length - 2].title, h[h.length - 2].rows.map((r) => r.v), h[h.length - 2].note], ['Oct 12', ['61 to 79', 'first score, 26'], '3 of 3 objectives scored']);
    s.click('Close', { tag: 'button' }); s.clean('a division');
  });
  s.step('an objective’s sheet: its line against its time, and every change', () => {
    s.click('Qualify the 10-cell short stack for durability testing', { within: 'mv-' + O1 });
    s.eq('its score, its change, and against an even pace', texts('tr-obj', 'tr-cur')[0], '73 58 since last week 58 points ahead of pace');
    s.click('key:trend.open'); s.eq('every change opens over it', [sheet(), s.has('Score over time', { tag: 'h2' }), s.see('Even pace, from its planned start to its planned end')], ['trend.days', true, true]);
    s.eq('its key results', rows('tr-days').map((r) => r.slice(1)), [['6', '35', '29'], ['40', '84', '44'], ['', '100', 'First score']]);
    s.eq('eleven, newest first', [s.vals.trend.days.n, s.vals.trend.days.list.slice(0, 3).map((x) => x.day)[0], s.vals.trend.days.list.slice(-1)[0].d.text], ['11', 'Today', 'First score']);
    s.ok(s.vals.trend.days.list.every((x, i, l) => !l[i + 1] || x.was === l[i + 1].now), 'each starts where the one before it ended');
    s.ok(s.vals.trend.days.list.slice(0, -1).every((x) => x.krs.length > 0), 'and says which key results moved');
    s.clean('every change');
    s.click('Back', { tag: 'button' }); s.eq('back to its details', sheet(), 'pov.detail'); s.click('key:trend.open'); s.click('Close', { tag: 'button', nth: 1 }); s.eq('or closed', sheet(), '');
  });
  s.step('an open quarter’s objective that ended: its line stops there', () => {
    s.c.mutate((d) => { (d.docs[EL].objectiveState = d.docs[EL].objectiveState || []).push(Object.assign({ objectiveId: O1, status: 'achieved', endedDay: TD - 9, by: TORU }, RD.finalScore(O1, s.c.ctx.em, TD - 9))); }); s.render();
    s.click('~Qualify the 10-cell short stack', { tag: 'div', handler: 'onClick' });
    s.eq('final', [texts('tr-obj', 'tr-cur')[0], s.vals.trend.obj.chart.ticks.slice(-1)[0].t], ['73 Final', 'Ended Oct 4']); s.click('Close', { tag: 'button' }); s.clean('ended');
  });
  s.step('the first nights: from which one, and what the change is measured from', () => {
    fresh(); ov(); nights((d) => d >= TD - 4 || d === TD - 11, { hand: [TD - 11] });
    s.eq('four nights and a copy made by hand', [said('tr-company'), said('tr-note')], ['Q4 2026 56 14 since Oct 9', 'Recorded each night since Oct 9. Oct 2 comes from a backup made by hand.']);
    s.ok(s.vals.trend.ov.chart.gap !== '' && s.vals.trend.ov.chart.singles.length === 1, 'the days between are dotted, and that copy is a ring');
    s.eq('the cards say which night', texts('DIV-EL', 'tr-card')[0].slice(-11), 'since Oct 9'); s.clean('first nights');
    nights(() => false);
    s.eq('before the first: today’s score, and when it starts', [said('tr-company'), said('tr-note'), here('tr-moved'), s.has('key:trend.since')], ['Q4 2026 56', 'Recorded each night from tonight.', false, false]);
    s.ok(!s.els.some((e) => / tr-card /.test(' ' + (e.attrs.class || '') + ' ')), 'no lines on the cards'); s.clean('before the first');
    s.click('~Qualify the 10-cell short stack', { tag: 'div', handler: 'onClick' }); s.ok(!here('tr-obj') || s.vals.trend.obj, 'and its sheet opens'); s.clean('its sheet'); s.click('Close', { tag: 'button' });
  });
  s.step('missing nights, and one the broker couldn’t score', () => {
    fresh(); ov(); nights((d) => d < TD - 8 || d > TD - 7 && d < TD - 1, { missed: TD - 1 });
    s.eq('said, with the night', said('tr-note'), 'The night of Oct 12 isn’t recorded yet. The broker keeps trying.');
    s.eq('the nearest night stands in, and is named', [s.vals.trend.ov.since, s.vals.trend.ov.moved.title], ['since Oct 7', 'What moved since Oct 7']);
    s.ok((s.vals.trend.ov.chart.gap.match(/M/g) || []).length === 1, 'the days without one are dotted'); s.clean('missing');
  });
  s.step('no record: the Overview as it was', () => {
    fresh(); ov(); const other = s.vals.pov.company.score; none();
    s.ok(!here('tr-company') && !here('tr-moved') && !s.els.some((e) => /(^| )tr-/.test(e.attrs.class || '') && !/tr-sc/.test(e.attrs.class)), 'no line, no change, nowhere');
    s.ok(s.has('Company score') && s.see('Mean of division scores') && s.vals.pov.company.score === other, 'the company’s panel as before'); s.clean('no record');
    s.click('~Electrolyzer', { tag: 'div', within: 'Technical' }); s.ok(!here('tr-div'), 'a division’s sheet too'); s.click('Close', { tag: 'button' });
    s.click('~Qualify the 10-cell short stack', { tag: 'div', handler: 'onClick' }); s.ok(!here('tr-obj'), 'and an objective’s'); s.clean('its sheets');
  });
  s.step('everyone who sees the scores sees the lines (T-6 A)', () => {
    fresh(MAYA); ov(); s.eq('Maya, who leads and owns none of these', [said('tr-company'), rowsOf().length], ['Q4 2026 56 34 since last week', 6]);
    s.c.setViewer(''); s.render(); s.ok(here('tr-company') && here('tr-moved'), 'and with nobody signed in');
  });
  s.step('present mode: the lines and what moved, with nothing to press but the way out', () => {
    fresh(); s.click('key:plan.settings'); s.check('Present mode', true); s.c.closeAllSheets(); ov();
    s.eq('no choice of since, and the names are text', [s.has('key:trend.since'), s.has('key:trend.row'), here('tr-moved'), said('tr-company')], [false, false, true, 'Q4 2026 56 34 since last week']);
    s.eq('the rows read the same', said('mv-' + O1).slice(0, 58), '58 Qualify the 10-cell short stack for durability testing'.slice(0, 58) + ' ');
    s.eq('the only button on it', s.els.filter((e) => e.tag === 'button' && e.on.onClick).map(textOf), ['Exit present mode']); s.clean('present mode');
    s.click('Exit present mode'); s.eq('and back', [s.has('key:trend.since'), s.has('key:trend.row')], [true, true]);
  });
  s.step('the filters: what moved follows them, the company doesn’t', () => {
    const filter = (v) => { s.click('key:plan.tab.structure'); s.type('Division', v, { within: 'Filters and grouping' }); s.click('key:plan.tab.overview'); };
    fresh(); filter('DIV-EL');
    s.eq('one division’s', [rowsOf().map((r) => r.id), s.vals.trend.ov.moved.sub, said('tr-company')], [[O1, O2], 'Oct 6 to today. 2 of 2 Q4 2026 objectives: 2 up', 'Q4 2026 56 34 since last week']);
    filter(''); s.eq('and all of them again', rowsOf().length, 6);
  });
  s.step('an objective with no change since then, one with no score', () => {
    fresh(); ov(); D().scores.s['o:' + O2] = [[TD - 60, 20], [TD - 30, 52]]; obj(O2).plannedStart = TD - 40; D().version++; s.render();
    s.eq('stands still, since when, and marked after three weeks', said('tr-still'), 'No change Lock Tera 25-30-R5 components 52 since Sep 13 4 weeks');
    s.eq('and not among the ones that moved', [rowsOf().some((r) => r.id === O2), /5 of 6 Q4 2026/.test(s.vals.trend.ov.moved.sub)], [false, true]);
    s.click('Lock Tera 25-30-R5 components', { within: 'tr-still' }); s.eq('it opens', s.c.sheet().data.id, O2); s.click('Close', { tag: 'button' });
    fresh(); ov(); nights((d) => d < TD);
    s.c.mutate((d) => { d.docs[EL].keyResults = d.docs[EL].keyResults.filter((k) => k.objectiveId !== O2); }); s.render();
    s.eq('its key results gone: it had one, and has none', [rowsOf()[0].id, rowsOf()[0].d.text, /1 down/.test(s.vals.trend.ov.moved.sub)], [O2, 'No score', true]); s.clean('no score');
  });
}

if (APP === 'exec' || APP === 'sales') {
  const ID = APP === 'exec' ? O1 : BD1, DIV = APP === 'exec' ? 'DIV-EL' : 'DIV-BD', at = (o) => { s.c.setState(Object.assign({ divId: DIV, objId: ID, tab: 'krs', fQuarter: '' }, o || {})); s.render(); };
  const mini = () => s.els.find((e) => / tr-mini /.test(' ' + (e.attrs.class || '') + ' ')), kind = () => (s.c.sheet() || {}).kind || '';
  s.step('beside the score: its line, and the change since last week', () => {
    at(); s.eq('small', textOf(mini()), APP === 'exec' ? '58 since last week' : '23 since last week');
    s.eq('said in full to someone who can’t see it', mini().attrs['aria-label'], 'Score over time');
    s.ok(s.els.some((e) => e.attrs.role === 'img' && inside(e, mini()) && /^Score, each night: \d+ now, up \d+ since Oct 6: /.test(e.attrs['aria-label'] || '')), 'with its numbers');
    s.eq('the page’s own score', TR.num(RD.objectiveScore(ID, s.c.ctx.em)), Number(s.vals.trend.head.score)); s.clean('the header');
  });
  s.step('it opens every change to the score', () => {
    s.click('key:trend.open'); s.eq('the sheet', [kind(), s.has('Score over time', { tag: 'h2' }), s.see(obj(ID).statement)], ['trend.days', true, true]);
    const x = s.vals.trend.days;
    s.eq('newest first, down to its first score', [x.list[0].day, x.list.slice(-1)[0].d.text, String(x.list.length)], [x.list[0].day, 'First score', x.n]);
    s.ok(x.list.every((l, i) => !x.list[i + 1] || l.was === x.list[i + 1].now) && x.list[0].now === x.score, 'the numbers follow on, up to the score on the page');
    s.eq('its key results, then and now', rows('tr-days').map((r) => [r[1] !== '' || r[3] === 'First score', r[2]]), RD.isCommitted(D().portfolio, 'objective', ID) ? s.vals.trend.days.rows.map((r) => [true, r.score]) : []);
    s.eq('every key result it has, in order', x.rows.map((r) => r.name), D().docs[APP === 'exec' ? EL : 'BIZ-DIV-BD'].keyResults.filter((k) => k.objectiveId === ID).sort((a, b) => a.order - b.order).map((k) => k.statement));
    if (APP === 'exec') {
      s.eq('eleven of them', x.n, '11');
      s.ok(/Cell voltage at 2 A\/cm² read 1\.84 V/.test(said('tr-days')), 'with the readings behind them');
    }
    s.ok(!/Toru|Hayashi|Sam |sam@|toru@/.test(said('tr-days').replace(obj(ID).statement, '')), 'never who made them'); s.clean('every change');
    s.click('Close', { tag: 'button', nth: 1 }); s.eq('closed', kind(), '');
    s.click('key:trend.open'); s.click('Close', { tag: 'button', nth: 0 }); s.eq('from either button', kind(), '');
  });
  s.step('always since last week here, whatever is picked in Planning', () => { D().prefs = Object.assign({}, D().prefs, { planning: { scoresSince: 'm' } }); s.render(); s.eq('a week', s.vals.trend.head.since, 'since last week'); });
  s.step('a new reading moves today’s point at once; the nights stay', () => {
    fresh(CTO); at(); const was = s.vals.trend.head, line = was.chart.line.split('L').slice(0, -1).join('L'), d0 = APP === 'exec' ? EL : 'BIZ-DIV-BD';
    s.c.mutate((d) => { const k = d.docs[d0].keyResults.filter((x) => x.objectiveId === ID)[1]; k.trackingType = 'percentage'; k.progress = 5; }); s.render();
    const now = s.vals.trend.head;
    s.ok(Number(now.score) !== Number(was.score) && now.chart.end === now.score && now.d.now === Number(now.score), 'the last point: ' + was.score + ' to ' + now.score);
    s.eq('the rest of the line as it was kept', now.chart.line.split('L').slice(0, -1).join('L').slice(0, 60), line.slice(0, 60));
  });
  s.step('an objective that has ended: final, and read-only as it was', () => {
    fresh(CTO); at(); const v = RD.objectiveScore(ID, s.c.ctx.em);
    s.c.mutate((d) => { const k = APP === 'exec' ? EL : 'BIZ-DIV-BD'; (d.docs[k].objectiveState = d.docs[k].objectiveState || []).push(Object.assign({ objectiveId: ID, status: 'achieved', endedDay: TD - 9, by: CTO }, RD.finalScore(ID, s.c.ctx.em, TD - 9))); }); at();
    s.eq('beside its score', textOf(mini()), 'Final'); s.click('key:trend.open');
    s.eq('its line ends the day it did', [s.vals.trend.days.chart.ticks.slice(-1)[0].t, s.vals.trend.days.score, s.vals.trend.days.rowsHead], ['Ended Oct 4', F.score(v), 'Its key results']); s.clean('ended');
  });
  s.step('nothing recorded yet, or no record: the header as it was', () => {
    fresh(); at(); nights(() => false); s.ok(!mini() && !s.has('key:trend.open'), 'before the first night'); s.clean('before the first night');
    fresh(); at(); nights((d) => d === TD - 1); s.eq('after one', textOf(mini()), APP === 'exec' ? '6 since Oct 12' : 'No change since Oct 12'); s.clean('one night');
    none(); s.ok(!mini(), 'with a broker that keeps none'); s.ok(!s.els.some((e) => /(^| )tr-/.test(e.attrs.class || '')), 'nothing of it anywhere'); s.clean('no record');
  });
  if (APP === 'exec') s.step('a KPI that reads other work: its value each night, over its readings', () => {
    fresh(CTO); at();
    const id = 'KPI-T-PULL', NAME = 'Gates more than 10 days late', K0 = { objectiveId: O1, hostType: 'keyResult', hostId: 'KR-T', targetType: 'statistical', order: 0, groupId: null, isDefiner: true, unit: 'gates', direction: 'down', target: 0 };
    s.c.mutate((d) => {
      d.docs[EL].keyResults.push({ id: 'KR-T', objectiveId: O1, order: 9, statement: 'Gates on time', trackingType: 'kpi' });
      d.docs[EL].kpis.push(Object.assign({}, K0, { id: id, name: NAME, statistic: 'countAbove', threshold: 10, pull: { v: 1, each: 'gate', measure: 'daysLate', scope: { div: 'rd', quarter: 'current' }, follow: true, exclude: [], by: CTO, at: 1 } }), Object.assign({}, K0, { id: 'KPI-T-OWN', name: 'Typed by hand', statistic: 'max', order: 1 }));
      d.docs[EL].kpiUpdates.push({ id: 'U-T', kpiId: 'KPI-T-OWN', value: 3, timestamp: F.msOfDay(TD - 2), by: TORU });
    });
    const v = RD.pulledValue(D().docs[EL].kpis.find((k) => k.id === id));
    D().scores.s['v:' + id] = [[TD - 9, v + 4], [TD - 5, v + 1]]; D().version++; at(); s.click('~Gates on time');
    s.click('Readings for ' + NAME);
    s.ok(said('tr-kpi').indexOf('Each night, Q4 2026 4 gates since last week') === 0, 'headed, and its change in its own unit: ' + said('tr-kpi').slice(0, 90));
    s.eq('fewer late gates is the better way: green, pointing down', [cls('tr-kpi', 'tr-d')[0].attrs.class, cls('tr-kpi', 'tr-d')[0].attrs.title], ['tr-d up', 'Down 4 gates since Oct 6: ' + (v + 4) + ' gates then']);
    s.ok(/Target 0 gates/.test(said('tr-kpi')), 'its target where it is'); s.clean('its readings');
    s.click('Readings for ' + NAME); s.click('Readings for Typed by hand'); s.ok(!here('tr-kpi') && s.has('Readings, newest first'), 'one with readings of its own has those, as before'); s.click('Readings for Typed by hand');
    none(); s.click('Readings for ' + NAME); s.ok(!here('tr-kpi'), 'no record: as before'); s.clean('no record');
  });
}

if (APP === 'mine') {
  const chg = (id) => cls('o:' + id, 'tr-d').map(textOf), sc = (id) => cls('o:' + id, 'mine-score').map(textOf);
  s.step('the change under each score, and in the mean', () => {
    fresh(TORU);
    s.eq('Toru’s two', [O1, O2].map((id) => [sc(id)[0], chg(id)[0]]), [['73', '58'], ['52', '32']]);
    s.eq('and their key results', s.vals.sh.rows.filter((r) => /^i:.*:kr:/.test(r.k) && r.tr).slice(0, 3).map((r) => [r.score, r.tr.text]), [['35', '29'], ['84', '44'], ['100', 'First score']]);
    s.eq('the mean', said('roll-since'), '45 since last week'); s.clean('My Projects');
    s.eq('its words', cls('roll-since', 'tr-d')[0].attrs.title, 'Mean 18 on Oct 6, 63 now');
  });
  s.step('every score with a change under it is the very one the broker keeps', () => {
    /* today's numbers as the broker would work them out tonight, against each row's, for everyone who has any */
    let n = { p: 0, o: 0, k: 0 }, off = [];
    D().roster.users.filter((u) => !u.disabled).forEach((u) => {
      fresh(u.email); if (s.has('key:mine.view.team')) s.click('key:mine.view.team');
      const now = RD.nightScores(Object.assign({ portfolio: D().portfolio, orders: D().orders }, D().docs, D().spec), TD);
      s.vals.sh.rows.forEach((r) => {
        const m = /^(?:(p):(.+)|(o):(.+)|i:[^:]+:kr:(.+))$/.exec(r.k); if (!m || !r.hasScore) return;
        const t = m[1] ? 'p' : m[3] ? 'o' : 'k', key = (t === 'p' ? 'i:' : t + ':') + (m[2] || m[4] || m[5]);
        n[t]++; if (r.score !== F.score(now[key])) off.push([key, r.score, now[key]]);
      });
    });
    s.eq('none differs', off, []); s.ok(n.p >= 5 && n.o >= 8 && n.k >= 15, 'projects, objectives and key results: ' + JSON.stringify(n));
  });
  s.step('a project’s change', () => {
    fresh(TORU); D().scores.s['i:INIT-EL-01'] = [[TD - 20, 80]]; D().version++; s.render();
    const r = s.vals.sh.rows.find((x) => x.k === 'p:INIT-EL-01'); s.eq('under its score too', [r.score, r.tr.text, r.tr.title], ['97', '17', 'Up 17 since Oct 6: 80 then, 97 now']);
  });
  s.step('no change: nothing under the score; no record: as it was', () => {
    s.c.mutate((d) => { d.docs[EL].keyResults.filter((k) => k.objectiveId === O2).forEach((k) => { k.trackingType = 'percentage'; k.progress = 20; }); }); s.render();
    s.eq('level', [chg(O2), chg(O1)], [[], ['58']]);
    fresh(TORU); none(); s.ok(!here('roll-since') && !chg(O1).length, 'none'); s.eq('the score stays', sc(O1), ['73']); s.clean('no record');
    fresh(TORU); nights((d) => d >= TD - 2); s.eq('the first nights say which', said('roll-since').slice(-12), 'since Oct 11');
  });
  s.step('its timeline: “days behind” keeps clear of a gate that falls outside the bar', () => {
    fresh(MAYA); const A2 = 'OBJ-FC-2026Q4-02', row = () => s.vals.sh.roll.tl.rows.find((r) => r.k === 'tlo:' + A2), pc = (t, side) => Number((new RegExp(side + ': ([-0-9.]+)%').exec(t) || [])[1]);
    const gates = () => row().gates.map((g) => pc(g.style, 'left')), end = () => pc(row().barStyle, 'left') + pc(row().barStyle, 'width'), gate = (d) => d.docs['EXEC-DIV-FC'].stageGates.filter((g) => g.objectiveId === A2)[1];
    s.eq('beside its bar, as it was', [row().slip, Number((pc(row().slipStyle, 'left') - end()).toFixed(1))], ['18 days behind', 1]);
    s.c.mutate((d) => { const o = d.portfolio.objectives.find((x) => x.id === A2); gate(d).plannedDate = TD + 9; o.plannedStart = TD + 16; o.plannedEnd = F.qRange('2026Q4').end - 6; }); s.render();
    s.ok(end() > 84 && Math.min.apply(null, gates()) < pc(row().barStyle, 'left') && 100 - pc(row().slipStyle, 'right') < Math.min.apply(null, gates()) - 1, 'before one that comes ahead of its planned start, when it goes on that side: ' + row().slipStyle + ' for ' + gates() + ', bar ' + row().barStyle);
    s.clean('the timeline');
  });
}

if (APP !== 'usage') s.step('an objective’s hover card says it too', () => {
  fresh(); const I = s.ns.ITEMS, line = (id) => { const c = I.card(s.c, 'obj', id, { key: '', page: '', app: APP }), sh = I.shape(c, { kind: 'Objective' }), p = sh.parts.find((x) => x.isScore); return p ? p.lines.map((l) => l.t) : null; };
  s.eq('under its score', (line(O1) || []).filter((t) => /since last week/.test(t)), ['Up 58 since last week, from 15']);
  s.eq('a first score', (line(FC3) || []).filter((t) => /First score/.test(t)), ['First score, after Oct 6']);
  none(); s.eq('no record: the card as it was', (line(O1) || []).filter((t) => /since|First score/.test(t)), []);
});
done();

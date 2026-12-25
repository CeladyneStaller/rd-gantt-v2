/* The Usage page's figures (apps/usage/engine.js, November 30), headless: the days and windows, the broker's rows,
   the people counted, totals, regulars, weeks, apps, gone quiet, one person, tabs, sheets, never used, releases and
   their pickup, and the work the documents record. A small made-up month is built here with every answer worked
   out by hand; then the lists the engine keeps are checked against the code they name (each app's modules, tabs and
   sheets); then mutants: small breaks of the engine that this file must catch.

     node test/usage_engine.js
*/
process.env.TZ = 'UTC';   // local days and times as UTC, wherever this runs
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'apps', 'usage', 'engine.js'), 'utf8');
const load = (src) => new Function('var module;\n' + src + '\n;return USG;')();

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}

/* ---------------------------------------------------------------- a made-up month, to Mon Nov 30, 2026 */
const TODAY = '2026-11-30';
const USERS = [
  { email: 'Corey@celadyne.com', name: 'Corey Staller', orgRole: 'cto' },
  { email: 'toru@celadyne.com', name: 'Toru Hayashi', orgRole: 'lead', leadDivisions: ['DIV-EL'] },
  { email: 'maya@celadyne.com', name: 'Maya Okafor', orgRole: 'ic' },
  { email: 'ken@celadyne.com', name: 'Ken Albright', orgRole: 'ic' },
  { email: 'dana@celadyne.com', name: 'Dana Whitcomb', orgRole: 'ceo' },
  { email: 'lena@celadyne.com', name: 'Lena Fischer', orgRole: 'ic', disabled: true }
];
const R = [];
const add = (day, email, app, kind, key, tab, n, src, dev) => R.push([day, email, app, kind, key || '', tab || '', src || 'direct', dev || 'desktop', n]);
/* Toru: Execution most days; Orders twice, once embedded; a phone day */
['2026-11-02', '2026-11-03', '2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18'].forEach((d) => add(d, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 20));
add('2026-11-23', 'toru@celadyne.com', 'exec', 'active', '', 'gates', 30);
add('2026-11-23', 'toru@celadyne.com', 'exec', 'open', '', '', 1);
add('2026-11-23', 'toru@celadyne.com', 'exec', 'tab', 'gates', 'gates', 3);
add('2026-11-23', 'toru@celadyne.com', 'exec', 'tab', 'krs', 'krs', 1);
add('2026-11-23', 'toru@celadyne.com', 'exec', 'sheet', 'kr.edit', 'krs', 1);
add('2026-11-23', 'toru@celadyne.com', 'exec', 'save', 'exec', 'krs', 4);
add('2026-11-24', 'toru@celadyne.com', 'exec', 'active', '', 'gates', 20);
add('2026-11-24', 'toru@celadyne.com', 'orders', 'active', '', 'ship', 10, 'embed');
add('2026-11-24', 'toru@celadyne.com', 'orders', 'tab', 'ship', 'ship', 2, 'embed');
add('2026-11-24', 'toru@celadyne.com', 'exec', 'sheet', 'gates.revise', 'gates', 2);
add('2026-11-24', 'toru@celadyne.com', 'orders', 'save', 'orders', 'ship', 3, 'embed');
add('2026-11-25', 'toru@celadyne.com', 'exec', 'active', '', 'gates', 50, 'direct', 'phone');
add('2026-11-25', 'toru@celadyne.com', 'exec', 'sheet', 'probe.x', 'gates', 1, 'direct', 'phone');
add('2026-11-18', 'toru@celadyne.com', 'exec', 'sheet', 'gates.edit', 'gates', 1);
add('2026-11-20', 'toru@celadyne.com', 'orders', 'save', 'orders', 'table', 2);
add('2026-11-28', 'toru@celadyne.com', 'exec', 'active', '', 'overview', 5);   // a Saturday
/* Maya: My Projects; a week of two days, then one */
add('2026-11-17', 'maya@celadyne.com', 'mine', 'active', '', 'mine', 40);
add('2026-11-19', 'maya@celadyne.com', 'mine', 'active', '', 'mine', 12);
add('2026-11-23', 'maya@celadyne.com', 'mine', 'active', '', 'mine', 10);
add('2026-11-04', 'maya@celadyne.com', 'mine', 'active', '', 'mine', 10);
add('2026-11-05', 'maya@celadyne.com', 'mine', 'active', '', 'mine', 10);
add('2026-11-23', 'maya@celadyne.com', 'mine', 'sheet', 'kr.edit', 'mine', 1);
add('2026-11-23', 'maya@celadyne.com', 'exec', 'open', '', '', 1);            // opened Execution, never active in it
/* Ken: last active Nov 10 */
add('2026-11-10', 'ken@celadyne.com', 'exec', 'active', '', 'overview', 5);
/* Corey: left out unless included */
add('2026-11-24', 'corey@celadyne.com', 'plan', 'active', '', 'gantt', 15);
add('2026-11-24', 'corey@celadyne.com', 'exec', 'sheet', 'kb.config', 'kanban', 1);
/* no one (a Confluence embed with no sign-in), and Lena, who has left */
add('2026-11-25', '', 'exec', 'active', '', 'gates', 7, 'embed');
add('2026-11-02', 'lena@celadyne.com', 'mine', 'active', '', 'mine', 9);
const RAW = { cols: ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'], rows: R.concat([
  ['2026-11-26', 'x@celadyne.com', 'hub', 'active', '', '', 'direct', 'desktop', 3],     // an app the engine doesn't know
  ['yesterday', 'x@celadyne.com', 'exec', 'active', '', '', 'direct', 'desktop', 3],     // not a day
  ['2026-11-26', 'x@celadyne.com', 'exec', 'active', '', '', 'direct', 'desktop', 0],    // nothing
  'not a row'
]) };
const DOCS = {
  portfolio: { kpiUpdates: [{ by: 'toru@celadyne.com', timestamp: Date.UTC(2026, 10, 24, 17) }, { by: 'maya@celadyne.com', timestamp: Date.UTC(2026, 9, 1, 17) }] },
  docs: {
    'EXEC-DIV-EL': {
      kpiUpdates: [{ by: 'toru@celadyne.com', timestamp: Date.UTC(2026, 10, 25, 17) }, { by: '', timestamp: Date.UTC(2026, 10, 25, 17) }, { timestamp: Date.UTC(2026, 10, 25, 17) }],
      planVersions: [{ v: 1, committedDay: 2512 }, { v: 2, committedDay: 2525, committedBy: 'toru@celadyne.com' }, { v: 3, committedDay: 2400, committedBy: 'toru@celadyne.com' }]
    }
  },
  orders: { orders: { 'ORD-1': { history: [{ at: Date.UTC(2026, 10, 24, 18), by: 'Sam@celadyne.com', what: 'x' }, { at: Date.UTC(2026, 10, 24, 18), by: '', what: 'y' }] } } }
};

function checks(U) {
  /* ---- days and windows */
  eq('weekday: Monday is 0, Sunday 6', [U.weekday('2026-11-30'), U.weekday('2026-11-29'), U.weekday('2026-11-28')], [0, 6, 5]);
  eq('monday', [U.monday('2026-11-29'), U.monday('2026-11-30'), U.monday('2026-12-02')], ['2026-11-23', '2026-11-30', '2026-11-30']);
  eq('the documents\' day numbers', [U.isoOfDayNumber(2477), U.isoOfDayNumber(0)], ['2026-10-13', '2020-01-01']);
  eq('7 days to yesterday, and the 7 before', U.period(TODAY, 7), { from: '2026-11-23', to: '2026-11-29', prevFrom: '2026-11-16', prevTo: '2026-11-22', n: 7 });
  eq('28 days', [U.period(TODAY, 28).from, U.period(TODAY, 28).prevTo], ['2026-11-02', '2026-11-01']);
  eq('the last two complete weeks', U.weeks('2026-12-02', 2), [{ start: '2026-11-16', end: '2026-11-22' }, { start: '2026-11-23', end: '2026-11-29' }]);
  eq('span', U.span('2026-11-28', '2026-12-01'), ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);
  eq('across a month', U.addDays('2026-11-30', 1), '2026-12-01');

  /* ---- rows and people */
  const rs = U.rows(RAW);
  eq('rows: the broker\'s, malformed ones left out', rs.length, R.length);
  eq('rows: objects, emails in lower case', [rs[0].day, rs[0].email, rs[0].kind, rs[0].n], ['2026-11-02', 'toru@celadyne.com', 'active', 20]);
  eq('rows: no columns, no rows', U.rows({ rows: [['2026-11-02']] }), []);
  eq('rows: columns in another order are read by name', U.rows({ cols: ['n', 'day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev'], rows: [[2, '2026-11-02', 'A@x.com', 'exec', 'active', '', '', 'direct', 'desktop']] })
    .map((r) => [r.n, r.email]), [[2, 'a@x.com']]);
  const ps = U.people(USERS, 'corey@celadyne.com', false);
  eq('people: the roster less me', ps.map((p) => p.email), ['toru@celadyne.com', 'maya@celadyne.com', 'ken@celadyne.com', 'dana@celadyne.com', 'lena@celadyne.com']);
  eq('people: a lead, someone who left', [ps[0].lead, ps[0].leadDivisions, ps[4].left, ps[1].lead], [true, ['DIV-EL'], true, false]);
  const all = U.people(USERS, 'corey@celadyne.com', true);
  eq('people: Include me adds me (lower case)', all[0].email, 'corey@celadyne.com');

  /* ---- totals over a window */
  const w7 = U.period(TODAY, 7);
  const t = U.totals(rs, ps, w7.from, w7.to);
  eq('totals: people active, of the people still here', [t.people, t.of], [2, 4]);
  eq('totals: active days (Toru 4, Maya 1)', t.activeDays, 5);
  eq('totals: minutes', t.minutes, 30 + 20 + 10 + 50 + 5 + 10);
  eq('totals: the middle active person\'s minutes', t.medianMinutes, (115 + 10) / 2);
  eq('totals: changes saved', t.saves, 7);
  eq('totals: minutes with no one signed in, apart', t.anonMinutes, 7);
  const tp = U.totals(rs, ps, w7.prevFrom, w7.prevTo);
  eq('the 7 before: Toru twice, Maya twice', [tp.people, tp.activeDays, tp.minutes], [2, 4, 20 + 20 + 40 + 12]);
  const tm = U.totals(rs, all, w7.from, w7.to);
  eq('Include me: Corey counts', [tm.people, tm.minutes, tm.of], [3, t.minutes + 15, 5]);
  eq('an odd number of people: the middle one', U.totals(rs, all, w7.from, w7.to).medianMinutes, 15);

  /* ---- regulars: 2+ active days in 3+ of the four 7-day blocks to yesterday */
  eq('regulars: Toru (2, 2, 2 and 4 days); not Maya (1, 2, 0 and 2)', U.regulars(rs, ps, TODAY), ['toru@celadyne.com']);

  /* ---- weeks */
  const wk = U.weekly(rs, ps, TODAY, 3);
  eq('weeks: the last three complete ones', wk.map((x) => x.start), ['2026-11-09', '2026-11-16', '2026-11-23']);
  eq('weeks: people active', wk.map((x) => x.people), [2, 2, 2]);
  eq('weeks: hours (to a tenth: 45 minutes is 0.8)', wk.map((x) => x.hours), [0.8, 1.5, 2.1]);
  eq('weeks: saves', wk[2].saves, 7);

  /* ---- apps */
  const ap = U.apps(rs, ps, TODAY, w7.from, w7.to);
  const ex = ap.find((a) => a.app === 'exec'), od = ap.find((a) => a.app === 'orders'), mi = ap.find((a) => a.app === 'mine');
  eq('apps: in the order the page lists them', ap.map((a) => a.app), ['exec', 'mine', 'sales', 'orders', 'plan', 'spec', 'portal']);
  eq('apps: minutes with no one signed in, each app its own', ap.map((a) => a.app + ':' + a.anonMinutes), ['exec:7', 'mine:0', 'sales:0', 'orders:0', 'plan:0', 'spec:0', 'portal:0']);
  eq('Execution: people active in it (Maya only opened it), minutes, saves', [ex.people, ex.minutes, ex.saves], [1, 105, 4]);
  eq('Execution: phone share of its minutes, none embedded', [ex.phonePct, ex.embedPct], [Math.round(100 * 50 / 105), 0]);
  eq('Orders: all embedded, its saves', [od.people, od.embedPct, od.saves], [1, 100, 3]);
  eq('My Projects: Maya', [mi.people, mi.minutes], [1, 10]);
  eq('weekly people in an app, 12 weeks', ex.weekly.slice(-3), [2, 1, 1]);
  eq('the first day an app has rows', [od.first, ap.find((a) => a.app === 'sales').first], ['2026-11-20', null]);

  /* ---- not saved (December 21): a change someone else's stopped, a page out of date, or (December 22) one a rule turned
     down; not one refused offline or for want of a sign-in, which is saved later, nor Planning's and Orders' conflicts from before safe saving, which merged and lost nothing */
  const no = (app, key, day, n) => ({ day: day, email: 'toru@celadyne.com', app: app, kind: 'refused', key: key, tab: '', src: 'direct', dev: 'desktop', n: n });
  const lostOf = (list, from, to) => { const a = U.apps(list, ps, '2026-12-28', from, to), t = U.totals(list, ps, from, to); return [t.lost].concat(['exec', 'plan', 'orders'].map((k) => a.find((x) => x.app === k).lost), [a.find((x) => x.app === 'exec').lostBy]); };
  const L = [no('exec', 'conflict', '2026-12-24', 2), no('exec', 'outdated', '2026-12-24', 1), no('exec', 'offline', '2026-12-24', 5), no('exec', 'signin', '2026-12-24', 4), no('exec', 'rule', '2026-12-24', 3), no('plan', 'conflict', '2026-12-24', 1), no('orders', 'conflict', '2026-12-21', 4), no('plan', 'conflict', '2026-12-21', 3), no('exec', 'conflict', '2026-12-21', 6)];
  eq('not saved, in all and by app, with why', lostOf(L, '2026-12-22', '2026-12-28'), [7, 6, 1, 0, { conflict: 2, outdated: 1, rule: 3 }]);
  eq('before safe saving: Execution’s were real, Planning’s and Orders’ merged', lostOf(L, '2026-12-15', '2026-12-21').slice(0, 4), [6, 6, 0, 0]);

  /* ---- gone quiet */
  const q = U.quiet(rs, ps, TODAY);
  eq('gone quiet: Dana has nothing loaded, Ken 20 days; not Lena, who left', q.map((x) => [x.email, x.days]), [['dana@celadyne.com', null], ['ken@celadyne.com', 20]]);
  eq('last active', U.lastActive(rs, ps)['toru@celadyne.com'], '2026-11-28');

  /* ---- one person's days (the People page's strip) */
  const w28 = U.period(TODAY, 28);
  const pd = U.personDays(rs, 'toru@celadyne.com', w28.from, w28.to);
  eq('days active, minutes, saves', [pd.days, pd.minutes, pd.saves], [10, 6 * 20 + 30 + 30 + 50 + 5, 9]);
  eq('apps by active days', pd.apps.map((a) => [a.app, a.days]), [['exec', 10], ['orders', 1]]);
  eq('the strip: 28 days, a level each', [pd.strip.length, pd.strip[0].day, pd.strip[27].day], [28, '2026-11-02', '2026-11-29']);
  eq('levels: none, under 15, 15 to 44, 45 to 89, 90 or more', [U.level(0), U.level(14), U.level(15), U.level(44), U.level(45), U.level(89), U.level(90)], [0, 1, 2, 2, 3, 3, 4]);
  eq('the strip\'s levels', pd.strip.filter((x) => x.level).map((x) => x.day.slice(8) + ':' + x.level),
    ['02:2', '03:2', '09:2', '11:2', '16:2', '18:2', '23:2', '24:2', '25:3', '28:1']);
  /* Nov 24: Execution 20 minutes, Orders 10; Nov 4: nothing; Corey's Nov 24: Planning 15, and a sheet in Execution
     with no minutes there */
  eq('each day\'s apps, by active minutes', [pd.strip.find((x) => x.day === '2026-11-24').apps, pd.strip.find((x) => x.day === '2026-11-04').apps,
    U.personDays(rs, 'corey@celadyne.com', w28.from, w28.to).strip.find((x) => x.day === '2026-11-24').apps], [['exec', 'orders'], [], ['plan']]);

  /* ---- one person over twelve weeks */
  const pt = U.person(rs, 'toru@celadyne.com', TODAY, 12);
  eq('twelve weeks: from, to', [pt.from, pt.to], ['2026-09-07', '2026-11-29']);
  eq('weekday and weekend days, of the weekdays', [pt.weekdayDays, pt.weekendDays, pt.weekdays], [9, 1, 60]);
  eq('minutes, the middle day, saves', [pt.minutes, pt.medianDay, pt.saves], [235, 20, 9]);
  eq('embedded share of his minutes', pt.embedPct, Math.round(100 * 10 / 235));
  eq('the calendar: 12 weeks of 7', [pt.calendar.length, pt.calendar[11].length, pt.calendar[11][0].day, pt.calendar[11][5].level], [12, 7, '2026-11-23', 1]);
  eq('time by app, most first, the never-opened ones at 0', pt.apps.map((a) => a.app + ':' + a.minutes), ['exec:225', 'orders:10', 'mine:0', 'sales:0', 'plan:0', 'spec:0', 'portal:0']);
  eq('sheets opened, by name; one off the list by its code name', pt.sheets.map((x) => [x.name, x.uses]), [['Revise plan', 2], ['Add or edit a gate', 1], ['Add or edit a key result', 1], ['probe.x', 1]]);
  eq('the tabs of his main app', [pt.topApp, pt.tabs.map((x) => [x.name, x.visits])], ['exec', [['Stage-gates', 3], ['Key results', 1]]]);
  eq('recent days: newest first', pt.recent.map((x) => x.day), ['2026-11-28', '2026-11-25', '2026-11-24', '2026-11-23', '2026-11-18', '2026-11-16', '2026-11-11', '2026-11-09']);
  eq('a day in two apps, opened two ways', [pt.recent[2].apps, pt.recent[2].minutes, pt.recent[2].saves, pt.recent[2].src], [['exec', 'orders'], 30, 3, 'both']);
  eq('someone with nothing', [U.person(rs, 'dana@celadyne.com', TODAY).minutes, U.person(rs, 'dana@celadyne.com', TODAY).topApp], [0, null]);

  /* ---- tabs and sheets */
  eq('Execution\'s tabs: visits and people', U.tabs(rs, ps, 'exec', w28.from, w28.to), [{ key: 'gates', name: 'Stage-gates', visits: 3, people: 1 }, { key: 'krs', name: 'Key results', visits: 1, people: 1 }]);
  const sh = U.sheets(rs, ps, 'exec', w7.from, w7.to);
  const one = (k) => sh.find((x) => x.key === k);
  eq('a sheet used: people, uses, all loaded, last', one('gates.revise'), { key: 'gates.revise', name: 'Revise plan', listed: true, people: 1, uses: 2, usesAll: 2, last: '2026-11-24' });
  eq('a sheet off the list shows, by its code name', [one('probe.x').name, one('probe.x').listed], ['probe.x', false]);
  eq('a sheet used only before the window: none in it, one in all', one('gates.edit'), { key: 'gates.edit', name: 'Add or edit a gate', listed: true, people: 0, uses: 0, usesAll: 1, last: '2026-11-18' });
  eq('a listed sheet this app can open but nobody did', one('kb.config'), { key: 'kb.config', name: 'Board settings', listed: true, people: 0, uses: 0, usesAll: 0, last: null });
  eq('Corey\'s use is left out', U.sheets(rs, all, 'exec', w7.from, w7.to).find((x) => x.key === 'kb.config').uses, 1);
  eq('Orders\' own sheets only on Orders', [U.sheets(rs, ps, 'orders', w7.from, w7.to).some((x) => x.key === 'oa.cols'), sh.some((x) => x.key === 'oa.cols')], [true, false]);
  eq('used first', sh[0].key, 'gates.revise');
  eq('which apps can open a sheet', [U.sheetApps('gates.revise'), U.sheetApps('oa.cols'), U.sheetApps('ped.edit'), U.sheetApps('mine.settings')],
    [['exec', 'mine', 'sales', 'orders'], ['orders'], ['plan'], ['mine']]);
  eq('a shell\'s own sheets: the apps whose shell opens them', [U.sheetApps('shell.settings'), U.sheetApps('shell.end'), U.sheetApps('shell.model'), U.sheetApps('shell.nope')],
    [['exec', 'sales', 'plan', 'spec'], ['exec', 'sales'], ['spec'], []]);
  const nv = U.neverUsed(rs, ps);
  eq('never used: not the ones used', [nv.some((x) => x.key === 'kr.edit'), nv.some((x) => x.key === 'gates.revise'), nv.some((x) => x.key === 'kb.config')], [false, false, true]);
  eq('never used: with the apps that have it', nv.find((x) => x.key === 'oa.import').apps, ['Orders']);
  eq('names', [U.tabName('orders', 'ship'), U.tabName('exec', 'nope'), U.sheetName('ord.add'), U.sheetName('x.y')], ['Ship Out Samples', 'nope', 'Add order', 'x.y']);
  /* an app nobody counted opened says nothing about its sheets: Planning only Corey used, the portal no one */
  eq('never used: only the apps someone used', [nv.some((x) => x.key === 'ped.edit'), nv.some((x) => /^portal\./.test(x.key)), U.neverUsed(rs, all).some((x) => x.key === 'ped.edit')], [false, false, true]);

  /* ---- the Analysis Portal (December 1): Toru ran two analyses and opened a stored run on Nov 24, 25 minutes
     on Recall; Maya exported from Trends on Nov 25, 10 minutes */
  const PR = U.rows({ cols: RAW.cols, rows: RAW.rows.concat([
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'open', '', '', 'direct', 'desktop', 1],
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'tab', 'analysis', 'analysis', 'direct', 'desktop', 1],
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'tab', 'view', 'view', 'direct', 'desktop', 2],
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'active', '', 'view', 'direct', 'desktop', 25],
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'sheet', 'portal.run', 'analysis', 'direct', 'desktop', 2],
    ['2026-11-24', 'toru@celadyne.com', 'portal', 'sheet', 'portal.recall', 'view', 'direct', 'desktop', 1],
    ['2026-11-25', 'maya@celadyne.com', 'portal', 'tab', 'trends', 'trends', 'direct', 'desktop', 1],
    ['2026-11-25', 'maya@celadyne.com', 'portal', 'active', '', 'trends', 'direct', 'desktop', 10],
    ['2026-11-25', 'maya@celadyne.com', 'portal', 'sheet', 'portal.export', 'trends', 'direct', 'desktop', 1],
    /* no one: embedded, or a browser not come through the Hub's tile; one opening, and one day before the 7 */
    ['2026-11-25', '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 6],
    ['2026-11-25', '', 'portal', 'open', '', '', 'embed', 'desktop', 1],
    ['2026-11-20', '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 4]
  ]) });
  const po = U.apps(PR, ps, TODAY, w7.from, w7.to).find((a) => a.app === 'portal');
  eq('the portal: its name, people active in it, minutes, no saves', [po.name, po.people, po.minutes, po.saves], ['Analysis Portal', 2, 35, 0]);
  eq('the portal: its minutes with no name, in the 7 days, apart', po.anonMinutes, 6);
  eq('the portal\'s tabs, by visits', U.tabs(PR, ps, 'portal', w28.from, w28.to), [{ key: 'view', name: 'Recall', visits: 2, people: 1 },
    { key: 'analysis', name: 'Analysis', visits: 1, people: 1 }, { key: 'trends', name: 'Trends', visits: 1, people: 1 }]);
  const psh = U.sheets(PR, ps, 'portal', w7.from, w7.to);
  eq('the portal\'s actions: the ones used, then the rest by name', psh.map((x) => x.key), ['portal.run', 'portal.export', 'portal.recall', 'portal.admin', 'portal.overlay',
    'portal.compare', 'portal.download', 'portal.plot', 'portal.view']);
  eq('an action used', psh[0], { key: 'portal.run', name: 'Run an analysis', listed: true, people: 1, uses: 2, usesAll: 2, last: '2026-11-24' });
  eq('the portal\'s actions are its own', [U.sheetApps('portal.export'), U.sheets(PR, ps, 'exec', w7.from, w7.to).some((x) => /^portal\./.test(x.key))], [['portal'], false]);
  eq('never used, once the portal was: its actions no one took', U.neverUsed(PR, ps).filter((x) => /^portal\./.test(x.key)).map((x) => x.key + ':' + x.apps.join()),
    /* by name: Admin, Compare stored runs, Compare uploaded runs, Download results, Open a stored plot, Save a Trends view */
    ['portal.admin:Analysis Portal', 'portal.overlay:Analysis Portal', 'portal.compare:Analysis Portal', 'portal.download:Analysis Portal', 'portal.plot:Analysis Portal', 'portal.view:Analysis Portal']);
  const tpp = U.person(PR, 'toru@celadyne.com', TODAY);
  eq('Toru: time in the portal, and its actions with his sheets', [tpp.apps.find((a) => a.app === 'portal').minutes, tpp.sheets.filter((x) => /^portal\./.test(x.key)).map((x) => x.key + ':' + x.uses)],
    [25, ['portal.run:2', 'portal.recall:1']]);

  /* ---- releases and their pickup */
  eq('shipped in the last 30 days', U.recentReleases(U.RELEASES, TODAY).map((r) => r.id), ['orders-app', 'ship-out-samples', 'cells-in-place', 'revise-workstreams']);
  eq('not after 30 days, not today\'s', [U.recentReleases(U.RELEASES, '2027-02-15'), U.recentReleases([{ id: 't', day: TODAY }], TODAY)], [[], []]);
  const rel = U.RELEASES.find((r) => r.id === 'ship-out-samples');
  const pk = U.pickup(rs, ps, rel, TODAY);
  eq('Ship Out Samples: one person, two visits, first on Nov 24, in the last 7 days', [pk.people, pk.uses, pk.first.map((f) => f.day), pk.last7], [1, 2, ['2026-11-24'], 1]);
  eq('the curve: a day each from the day it shipped to yesterday', [pk.curve.length, pk.curve[0], pk.curve[6], pk.curve[11]], [12, { day: '2026-11-18', people: 0 }, { day: '2026-11-24', people: 1 }, { day: '2026-11-29', people: 1 }]);
  eq('Orders app: active in it', U.pickup(rs, ps, U.RELEASES[0], TODAY).people, 1);
  eq('cells changed in place: saves on Ship Out Samples', U.pickup(rs, ps, U.RELEASES.find((r) => r.id === 'cells-in-place'), TODAY).uses, 3);
  eq('Revise plan: the sheet, in any app', U.pickup(rs, ps, U.RELEASES.find((r) => r.id === 'revise-workstreams'), TODAY).uses, 2);
  eq('use before it shipped doesn\'t count', U.pickup(rs, ps, { id: 'x', name: 'x', day: '2026-11-25', kind: 'sheet', key: 'gates.revise' }, TODAY).people, 0);

  /* ---- work recorded, from the documents */
  const wr = U.work(DOCS, w7.from, w7.to);
  eq('readings by who posted them, in the window', wr['toru@celadyne.com'].readings, 2);
  eq('plan versions by who committed them (2525 = Nov 30 is out, 2400 too)', wr['toru@celadyne.com'].versions, 0);
  eq('order changes by who made them, in lower case', wr['sam@celadyne.com'], { readings: 0, versions: 0, orders: 1 });
  eq('none for no one', [wr[''], Object.keys(wr).sort()], [undefined, ['sam@celadyne.com', 'toru@celadyne.com']]);
  eq('a version in the window counts', U.work(DOCS, '2026-11-24', '2026-11-30')['toru@celadyne.com'].versions, 1);
  eq('Maya\'s October reading is outside the window', U.work(DOCS, w7.from, w7.to)['maya@celadyne.com'], undefined);
  resolutionChecks(U);
  freshChecks(U);
}

/* ---------------------------------------------------------------- as the counts come in (December 3, A-1 to A-4)
   The page reads the last three days again each minute (today and the two before: the broker takes no older count)
   and their quarter hours, and puts them in place of what it loaded for them. */
function freshChecks(U) {
  const C9 = ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'];
  const r = (d, e, n) => [d, e, 'exec', 'active', '', 'krs', 'direct', 'desktop', n];
  eq('three days: today and the two before', [U.FRESH_DAYS, U.freshFrom('2026-12-03'), U.freshFrom('2026-03-01')], [3, '2026-12-01', '2026-02-27']);
  const AT = Date.UTC(2026, 11, 3, 21, 28);
  eq('their quarter hours: three days of them before the one in progress', [U.freshQ(AT), Math.floor(AT / 900000) - U.freshQ(AT)], [Math.floor(AT / 900000) - 288, 288]);
  const old = { cols: C9, rows: [r('2026-11-20', 'a@x.com', 9), r('2026-11-30', 'a@x.com', 5), r('2026-12-01', 'a@x.com', 4), r('2026-12-02', 'b@x.com', 3)] };
  const same = U.freshen(old, { cols: C9, rows: [r('2026-12-02', 'b@x.com', 3), r('2026-12-01', 'a@x.com', 4)] }, 'day', '2026-12-01');
  eq('the same counts, in another order: unchanged, the older days kept', [same.changed, same.raw.rows.map((x) => x[0] + ' ' + x[8]).sort()],
    [false, ['2026-11-20 9', '2026-11-30 5', '2026-12-01 4', '2026-12-02 3']]);
  const more = U.freshen(old, { cols: C9, rows: [r('2026-12-01', 'a@x.com', 4), r('2026-12-02', 'b@x.com', 7), r('2026-12-03', 'c@x.com', 2)] }, 'day', '2026-12-01');
  eq('a count grown and a new day: changed, put in place of the three days', [more.changed, more.raw.rows.map((x) => x[0] + ' ' + x[1] + ' ' + x[8])],
    [true, ['2026-11-20 a@x.com 9', '2026-11-30 a@x.com 5', '2026-12-01 a@x.com 4', '2026-12-02 b@x.com 7', '2026-12-03 c@x.com 2']]);
  const gone = U.freshen(old, { cols: C9, rows: [r('2026-12-02', 'b@x.com', 3)] }, 'day', '2026-12-01');
  eq('a day’s counts gone from the broker (a person forgotten): gone here, changed', [gone.changed, gone.raw.rows.length], [true, 3]);
  eq('a count the broker sends from before the three days: not taken', U.freshen(old, { cols: C9, rows: [r('2026-11-30', 'z@x.com', 1), r('2026-12-01', 'a@x.com', 4), r('2026-12-02', 'b@x.com', 3)] }, 'day', '2026-12-01').raw.rows.length, 4);
  const mixed = U.freshen(old, { cols: ['n', 'dev', 'src', 'tab', 'key', 'kind', 'app', 'email', 'day'], rows: [[8, 'desktop', 'direct', 'krs', '', 'active', 'exec', 'd@x.com', '2026-12-03']] }, 'day', '2026-12-01');
  eq('fresh columns in another order: each row in the loaded order, a column it lacks empty', [mixed.raw.cols, mixed.raw.rows.slice(-1)[0], U.freshen(old, { cols: ['day', 'email', 'n'], rows: [['2026-12-03', 'e@x.com', 1]] }, 'day', '2026-12-01').raw.rows.slice(-1)[0]],
    [C9, r('2026-12-03', 'd@x.com', 8), ['2026-12-03', 'e@x.com', null, null, null, null, null, null, 1]]);
  const QC = ['q', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'], q = (k, n) => [k, 'a@x.com', 'exec', 'active', '', 'krs', 'direct', 'desktop', n];
  const qs = U.freshen({ cols: QC, rows: [q(100, 1), q(200, 2), q(300, 3)] }, { cols: QC, rows: [q(200, 2), q(300, 4), q(301, 1)] }, 'q', 200);
  eq('quarter hours: by q, the same way', [qs.changed, qs.raw.rows.map((x) => x[0] + ':' + x[8])], [true, ['100:1', '200:2', '300:4', '301:1']]);
  eq('nothing loaded of them before (a resolution just finer): the fresh ones, in their columns', U.freshen(null, { cols: QC, rows: [q(300, 4)] }, 'q', 200), { raw: { cols: QC, rows: [q(300, 4)] }, changed: true });
  eq('nothing either side: unchanged', U.freshen({ cols: C9, rows: [r('2026-11-20', 'a@x.com', 9)] }, { cols: C9, rows: [] }, 'day', '2026-12-01').changed, false);
  /* where the windows end: a quarter hour, half hour or hour closing moves them; a day or a month the day */
  const E = (id, ms, off, day) => U.edge(id, ms, off, day);
  eq('the edge: by the bucket finer than a day, on the local grid; else by the day',
    [E('15m', AT, -420, 'd') === E('15m', AT + 60000, -420, 'd'), E('15m', AT, -420, 'd') === E('15m', AT + 2 * 60000, -420, 'd'), E('1h', AT, 330, 'd') === E('1h', AT + 120000, 330, 'd'),
      E('1h', AT, -420, 'd') === E('1h', AT + 32 * 60000, -420, 'd'), E('1h', AT, -420, 'd') === E('1h', AT + 5 * 60000, -420, 'd'), E('30m', AT, -420, 'd') === E('30m', AT + 5 * 60000, -420, 'd'),
      E('day', AT, -420, '2026-12-03'), E('month', AT + 86400000, -420, '2026-12-04')],
    [true, false, false, false, true, false, '2026-12-03', '2026-12-04']);
}

/* ---------------------------------------------------------------- the time resolution (December 1), worked by hand
   At 4:20 PM in Denver on Tue Dec 1 (23:20 UTC, MST is -7 h): the quarter hour in progress is 23:15 UTC, so the last
   complete one is 23:00; the half hour in progress is 23:00 (the last complete 22:30); the hour 23:00 (the last 22:00).
   In India (+5:30) it is 4:50 AM on Dec 2: the hour in progress starts 22:30 UTC, the last complete one 21:30. */
function resolutionChecks(U) {
  const AT = Date.UTC(2026, 11, 1, 23, 20), DEN = -420, IND = 330, QA = Math.floor(AT / 900000), T = (h, m) => Date.UTC(2026, 11, 1, h, m);
  eq('the quarter hour now', QA * 900000, T(23, 15));
  eq('a bucket\'s start on the local grid', [U.slotOf(AT, 15, DEN), U.slotOf(AT, 30, DEN), U.slotOf(AT, 60, DEN), U.slotOf(AT, 60, IND), U.slotOf(T(23, 15), 15, DEN)],
    [T(23, 15), T(23, 0), T(23, 0), T(22, 30), T(23, 15)]);
  eq('the last four, oldest first, ending with the last complete one', [U.lastKeys('15m', 4, AT, DEN), U.lastKeys('30m', 2, AT, DEN), U.lastKeys('1h', 2, AT, DEN), U.lastKeys('1h', 2, AT, IND)],
    [[T(22, 15), T(22, 30), T(22, 45), T(23, 0)], [T(22, 0), T(22, 30)], [T(21, 0), T(22, 0)], [T(20, 30), T(21, 30)]]);
  eq('days end yesterday; months the month before this one', [U.lastKeys('day', 3, AT, DEN, TODAY), U.lastKeys('month', 3, AT, DEN, '2026-12-01'), U.lastKeys('month', 2, AT, DEN, '2026-01-31')],
    [['2026-11-27', '2026-11-28', '2026-11-29'], ['2026-09', '2026-10', '2026-11'], ['2025-11', '2025-12']]);
  const w7 = U.period(TODAY, 7), d7 = U.windowOf('day', 7, AT, DEN, TODAY);
  eq('a window of days is the period of before', [d7.from, d7.to, d7.prevFrom, d7.prevTo], [w7.from, w7.to, w7.prevFrom, w7.prevTo]);
  eq('a window and the one before it', [U.windowOf('15m', 4, AT, DEN), U.windowOf('month', 3, AT, DEN, '2026-12-01')],
    [{ from: T(22, 15), to: T(23, 0), prevFrom: T(21, 15), prevTo: T(22, 0), keys: [T(22, 15), T(22, 30), T(22, 45), T(23, 0)], n: 4 },
      { from: '2026-09', to: '2026-11', prevFrom: '2026-06', prevTo: '2026-08', keys: ['2026-09', '2026-10', '2026-11'], n: 3 }]);
  eq('months on and back, over the years', [U.addMonths('2026-01', -1), U.addMonths('2026-12', 1), U.addMonths('2026-03', -14), U.addMonths('2026-11', 0), U.monthOf('2026-11-30')],
    ['2025-12', '2027-01', '2025-01', '2026-11', '2026-11']);
  eq('each resolution, a day for anything else', [U.RES_IDS, U.res('15m').min, U.res('nonsense').id, U.res().id, U.RES_IDS.map((r) => U.res(r).per.map((p) => p[0]))],
    [['15m', '30m', '1h', 'day', 'month'], 15, 'day', 'day', [[4, 24, 96], [4, 24, 96], [4, 24, 96], [7, 28, 84], [1, 3, 6]]]);

  /* quarter-hour rows, as /usage/slots sends them */
  const Q = [];
  const qa = (k, email, app, kind, key, tab, n) => Q.push([QA + k, email, app, kind, key || '', tab || '', 'direct', 'desktop', n]);
  qa(-1, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 10);
  qa(-2, 'toru@celadyne.com', 'exec', 'active', '', 'gates', 15);
  qa(-1, 'toru@celadyne.com', 'exec', 'save', 'exec', 'gates', 2);
  qa(-1, 'toru@celadyne.com', 'exec', 'tab', 'gates', 'gates', 1);
  qa(-2, 'toru@celadyne.com', 'exec', 'sheet', 'gates.revise', 'gates', 1);
  qa(-5, 'toru@celadyne.com', 'exec', 'sheet', 'gates.revise', 'gates', 1);
  qa(-1, 'toru@celadyne.com', 'mine', 'active', '', 'mine', 12);
  qa(-1, 'maya@celadyne.com', 'mine', 'active', '', 'mine', 5);
  qa(0, 'maya@celadyne.com', 'mine', 'active', '', 'mine', 3);           // the quarter hour in progress
  qa(-5, 'ken@celadyne.com', 'exec', 'active', '', 'overview', 4);
  qa(-1, '', 'exec', 'active', '', 'gates', 6);
  qa(-1, 'corey@celadyne.com', 'exec', 'active', '', 'gates', 9);
  qa(-1, 'lena@celadyne.com', 'mine', 'active', '', 'mine', 2);
  qa(-1, 'dana@celadyne.com', 'exec', 'open', '', '', 1);               // opened, never active
  const QRAW = { cols: ['q', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'], rows: Q.concat([
    [QA - 1.5, 'x@celadyne.com', 'exec', 'active', '', '', 'direct', 'desktop', 3], [QA, 'X@Celadyne.com', 'hub', 'active', '', '', 'direct', 'desktop', 3],
    [QA, 'x@celadyne.com', 'exec', 'active', '', '', 'direct', 'desktop', 0], 'not a row'
  ]) };
  const qr = U.slotRows(QRAW);
  eq('the quarter-hour rows as objects: a q that isn\'t whole, an app unknown, nothing, and not a row left out', [qr.length, qr[0]],
    [Q.length, { q: QA - 1, email: 'toru@celadyne.com', app: 'exec', kind: 'active', key: '', tab: 'gates', src: 'direct', dev: 'desktop', n: 10 }]);
  eq('no columns: no rows', [U.slotRows({ cols: ['day'], rows: [[1]] }), U.slotRows(null), U.slotRows(RAW).length], [[], [], 0]);
  const ps = U.people(USERS, 'corey@celadyne.com', false);
  const r15 = U.rowsAt('15m', U.rows(RAW), qr, DEN), r30 = U.rowsAt('30m', null, qr, DEN), rh = U.rowsAt('1h', null, qr, DEN), rhi = U.rowsAt('1h', null, qr, IND);
  eq('each in its bucket', [r15[0].day, r15[0].q, r30.find((r) => r.q === QA - 2).day, rh.find((r) => r.q === QA - 2).day, rhi.find((r) => r.q === QA - 5).day, U.rowsAt('15m', null, null, DEN)],
    [T(23, 0), QA - 1, T(22, 30), T(22, 0), T(21, 30), []]);
  const w15 = U.windowOf('15m', 4, AT, DEN);
  eq('the last hour, by the quarter hour: Toru (2 quarter hours, 37 min, 2 saves), Maya and Lena (who left: active, but not in "of"); Ken before it; '
    + 'Maya\'s quarter hour in progress, Corey and no one left out', [U.totals(r15, ps, w15.from, w15.to), U.totals(r15, ps, w15.prevFrom, w15.prevTo)],
    [{ people: 3, of: 4, activeDays: 4, minutes: 44, medianMinutes: 5, saves: 2, lost: 0, anonMinutes: 6 }, { people: 1, of: 4, activeDays: 1, minutes: 4, medianMinutes: 4, saves: 0, lost: 0, anonMinutes: 0 }]);
  const w30 = U.windowOf('30m', 2, AT, DEN), wh = U.windowOf('1h', 1, AT, DEN), whi = U.windowOf('1h', 1, AT, IND);
  eq('the last hour by the half hour: 23:00 is in progress, so Toru\'s 15 min at 22:45 and Ken\'s 4 at 22:00', [U.totals(r30, ps, w30.from, w30.to).minutes, U.totals(r30, ps, w30.from, w30.to).activeDays], [19, 2]);
  eq('the last hour by the hour, in Denver and in India', [U.totals(rh, ps, wh.from, wh.to).minutes, U.totals(rhi, ps, whi.from, whi.to).minutes], [19, 4]);
  eq('each quarter hour\'s people active, minutes and saves: an opening alone isn\'t active', U.series(r15, ps, w15.keys),
    [{ key: T(22, 15), people: 0, minutes: 0, saves: 0 }, { key: T(22, 30), people: 0, minutes: 0, saves: 0 }, { key: T(22, 45), people: 1, minutes: 15, saves: 0 }, { key: T(23, 0), people: 3, minutes: 29, saves: 2 }]);
  const as = U.appSeries(r15, ps, w15.keys);
  eq('each app\'s people active in it, each quarter hour', [as.exec, as.mine, as.orders, Object.keys(as)], [[0, 0, 1, 1], [0, 0, 0, 3], [0, 0, 0, 0], U.APPS]);
  eq('shades by the quarter hour: thirds of it', [0, 1, 4, 5, 9, 10, 14, 15, 40].map((m) => U.levelAt('15m', m)), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  eq('by the half hour and the hour', [[9, 10, 19, 20, 29, 30].map((m) => U.levelAt('30m', m)), [19, 20, 39, 40, 59, 60].map((m) => U.levelAt('1h', m))], [[1, 2, 2, 3, 3, 4], [1, 2, 2, 3, 3, 4]]);
  eq('by the month, in hours; by the day as before', [[0, 119, 120, 479, 480, 1199, 1200].map((m) => U.levelAt('month', m)), [14, 15, 44, 45, 89, 90].map((m) => U.levelAt('day', m))],
    [[0, 1, 2, 2, 3, 3, 4], [1, 2, 2, 3, 3, 4]]);
  eq('Toru\'s strip: each quarter hour\'s minutes, shade and apps, most minutes first', U.strip(r15, 'toru@celadyne.com', w15.keys, '15m'),
    [{ day: T(22, 15), min: 0, level: 0, apps: [] }, { day: T(22, 30), min: 0, level: 0, apps: [] }, { day: T(22, 45), min: 15, level: 4, apps: ['exec'] },
      { day: T(23, 0), min: 22, level: 4, apps: ['mine', 'exec'] }]);
  eq('the window\'s sheet uses from the quarter hours, the twelve weeks\' from the days', (() => {
    const all = U.sheets(U.rows(RAW), ps, 'exec', '2026-09-01', '2026-11-30'), x = U.sheets(U.rows(RAW), ps, 'exec', w15.from, w15.to, r15);
    const g = (l) => l.find((y) => y.key === 'gates.revise');
    return [g(x).uses, g(x).people, g(x).usesAll, g(x).last, g(all).usesAll, x.find((y) => y.key === 'kr.edit').uses];
  })(), [1, 1, 2, '2026-11-24', 2, 0]);
  eq('the window\'s uses from those rows alone, never the days\' as well', U.sheets(U.rows(RAW), ps, 'exec', '2026-11-03', '2026-11-30', U.rows(RAW)),
    U.sheets(U.rows(RAW), ps, 'exec', '2026-11-03', '2026-11-30'));
  eq('the first day each app was used, by someone counted', (() => { const f = U.firstDays(U.rows(RAW), ps); return Object.keys(f).sort().map((k) => k + ' ' + f[k]); })(),
    ['exec 2026-11-02', 'mine 2026-11-02', 'orders 2026-11-20']);
  const rm = U.rowsAt('month', U.rows(RAW), qr, DEN), wm = U.windowOf('month', 1, AT, DEN, '2026-12-01');
  const nov = U.totals(U.rows(RAW), ps, '2026-11-01', '2026-11-30'), mon = U.totals(rm, ps, wm.from, wm.to);
  eq('by the month: November is the days of November, each person active in it one active month', [mon.minutes, mon.saves, mon.people, mon.activeDays, mon.anonMinutes, rm[0].day],
    [nov.minutes, nov.saves, nov.people, nov.people, nov.anonMinutes, '2026-11']);
  eq('work in a window of ms: from its start, to its end not included; a version by its day', [
    U.work(DOCS, Date.UTC(2026, 10, 24, 16), Date.UTC(2026, 10, 24, 18)), U.work(DOCS, Date.UTC(2026, 10, 24, 17), Date.UTC(2026, 10, 30, 0)),
    U.work(DOCS, Date.UTC(2026, 10, 24, 17), Date.UTC(2026, 10, 30, 1))['toru@celadyne.com']],
    [{ 'toru@celadyne.com': { readings: 1, versions: 0, orders: 0 } },
      { 'toru@celadyne.com': { readings: 2, versions: 0, orders: 0 }, 'sam@celadyne.com': { readings: 0, versions: 0, orders: 1 } }, { readings: 2, versions: 1, orders: 0 }]);
}

const U = load(SRC);
checks(U);

/* ---------------------------------------------------------------- the engine's lists against the code they name */
const apps = fs.readdirSync(path.join(ROOT, 'apps')).filter((a) => fs.existsSync(path.join(ROOT, 'apps', a, 'app.json')) && a !== 'usage');
/* the Analysis Portal is listed too: its page is the portal repo's (analysis-portal-lite/app/templates/index.html) */
eq('every app is listed', U.APPS.slice().sort(), apps.concat(['portal']).sort());
apps.forEach((a) => eq('modules of ' + a + ' as in its app.json', U.APP_MODS[a], JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', a, 'app.json'), 'utf8')).mods));
const shellSrc = (a) => fs.readFileSync(path.join(ROOT, 'apps', a === 'sales' ? 'exec' : a, 'shell.js'), 'utf8');
const execTabs = /const SHELL_TABS = \[([\s\S]*?)\]\.concat/.exec(shellSrc('exec'))[1].match(/\['([a-z]+)', '([^']+)'\]/g).map((x) => x.match(/'([a-z]+)', '([^']+)'/).slice(1));
eq('Execution\'s tabs as in its shell', U.TABS.exec, execTabs.concat([['exp', 'Experiments']]));
eq('Sales\' tabs: no Samples, no Experiments', U.TABS.sales, execTabs.filter((t) => t[0] !== 'samples'));
eq('Planning\'s tabs as in its shell, and Activity, which only the CTO and the CEO have', U.TABS.plan, JSON.parse(/const PLAN_TABS = (\[.*?\]);/.exec(shellSrc('plan'))[1].replace(/'/g, '"')).concat([JSON.parse(/PLAN_TABS\.concat\(\[(\[.*?\])\]\)/.exec(shellSrc('plan'))[1].replace(/'/g, '"'))]));
const kinds = JSON.parse(/const OA_KINDS = (\[.*?\]);/.exec(shellSrc('orders'))[1].replace(/'/g, '"'));
eq('Orders\' type pages are tabs', kinds.every((k) => U.TABS.orders.some((t) => t[0] === k)), true);
let code = '';
const walk = (d) => fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.js$/.test(f)) code += fs.readFileSync(p, 'utf8'); });
walk(path.join(ROOT, 'mods')); walk(path.join(ROOT, 'apps'));
Object.keys(U.SHEETS).forEach((k) => eq('the listed sheet ' + k + ' is a kind the code names', code.indexOf("'" + k + "'") >= 0, true));
/* the other way: every kind the code opens is on the list. Sheets open by openSheet / pushSheet (or the modules' own
   wrappers, pushOr and sspecOpen), and Experiments picks one of two */
const opened = {};
[/(?:openSheet|pushSheet|pushOr|sspecOpen)\((?:C,\s*)?'([a-z]+\.[a-z]+)'/g, /\]\('([a-z]+\.[a-z]+)'/g, /\? '(etb\.[a-z]+)' : '(etb\.[a-z]+)'/g].forEach((re) => {
  let m; while ((m = re.exec(code))) m.slice(1).forEach((k) => { if (k) opened[k] = 1; });
});
eq('every sheet the code opens is on the list', Object.keys(opened).filter((k) => !U.SHEETS[k]).sort(), []);
/* a release counts use of a sheet or a tab the page knows (the RAID log's item sheet, December 5) */
eq('every release names a sheet or tab on the list', U.RELEASES.filter((r) => (r.kind === 'sheet' && !U.SHEETS[r.key]) || (r.kind === 'tab' && !(U.TABS[r.app] || []).some((t) => t[0] === r.key))).map((r) => r.id), []);
/* the portal's actions are opened in its own page; the browser test checks them against PortalUsage.ACTIONS */
eq('the code opens every listed sheet', Object.keys(U.SHEETS).filter((k) => !opened[k] && !/^portal\./.test(k)).sort(), []);
/* each shell's own sheets go to its apps */
[['exec', ['exec', 'sales']], ['plan', ['plan']], ['spec', ['spec']], ['mine', ['mine']], ['orders', ['orders']]].forEach(([a, owners]) => {
  const own = (shellSrc(a).match(/(?:openSheet|pushSheet)\('(shell\.[a-z]+)'/g) || []).map((x) => /'(shell\.[a-z]+)'/.exec(x)[1]).filter((k, i, all) => all.indexOf(k) === i).sort();
  eq(a + '\'s shell sheets are its own', Object.keys(U.SHEETS).filter((k) => /^shell\./.test(k) && owners.every((o) => U.sheetApps(k).indexOf(o) >= 0)).sort(), own);
});
['exec', 'plan', 'mine', 'orders', 'spec'].forEach((a) => eq(a + ' names its tab for the counter', /function APP_USAGE_TAB\(C\)/.test(shellSrc(a)), true));

/* ---------------------------------------------------------------- mutants: each must break at least one check */
const MUTANTS = [
  ['weekday from Sunday', '.getUTCDay() + 6) % 7', '.getUTCDay() + 7) % 7'],
  ['period ends today', 'const to = addDays(today, -1), from', 'const to = addDays(today, 0), from'],
  ['period one day short', 'from = addDays(to, -(n - 1));', 'from = addDays(to, -(n - 2));'],
  ['previous period overlaps', 'prevTo: addDays(from, -1)', 'prevTo: from'],
  ['weeks include this one', 'for (let i = n; i >= 1; i--)', 'for (let i = n - 1; i >= 0; i--)'],
  ['rows keep bad apps', '&& o.n > 0 && APPS.indexOf(o.app) >= 0', '&& o.n > 0'],
  ['rows keep zeros', '&& o.n > 0 &&', '&& o.n >= 0 &&'],
  ['emails keep their case', "o.email = String(o.email || '').toLowerCase();", "o.email = String(o.email || '');"],
  ['me never left out', ".filter((p) => includeMe || p.email !== mine);", ".filter((p) => true);"],
  ['saves as minutes', "if (r.kind === 'active') { x.min += r.n; a.min += r.n; } else if (r.kind === 'save')", "if (r.kind === 'active' || r.kind === 'save') { x.min += r.n; a.min += r.n; } else if (r.kind === 'save')"],
  ['an open is activity', "if (r.kind === 'active') { x.min += r.n; a.min += r.n; }", "if (r.kind === 'active' || r.kind === 'open') { x.min += r.n; a.min += r.n; }"],
  ['median of evens: the upper', 'return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;', 'return s[h];'],
  ['left people counted in "of"', 'of: ps.filter((p) => !p.left).length', 'of: ps.length'],
  ['no one counted as someone', "rs.filter((r) => r.email === '' && r.kind === 'active'", "rs.filter((r) => r.kind === 'active'"],
  ['regulars need 2 blocks', 'if (good >= 3) out.push(p.email);', 'if (good >= 2) out.push(p.email);'],
  ['regulars need 1 day a block', ').length >= 2).length;', ').length >= 1).length;'],
  ['hours rounded down', 'hours: Math.round(min / 6) / 10', 'hours: Math.floor(min / 6) / 10'],
  ['app people from any kind', "const act = inW.filter((r) => r.kind === 'active');", 'const act = inW;'],
  ['embedded share of all minutes', "share((r) => r.src === 'embed')", "share((r) => r.src !== 'phone')"],
  ['quiet at 7 days', '.filter((x) => x.last == null || x.days >= 14)', '.filter((x) => x.last == null || x.days >= 7)'],
  ['quiet includes leavers', "return ps.filter((p) => !p.left).map((p) => ({ email: p.email, name: p.name, last:", "return ps.map((p) => ({ email: p.email, name: p.name, last:"],
  ['level 1 up to 15', 'return !min ? 0 : min < 15 ? 1', 'return !min ? 0 : min <= 15 ? 1'],
  ['level 3 from 45', 'min < 45 ? 2', 'min <= 45 ? 2'],
  ['level 4 from 90', 'min < 90 ? 3 : 4', 'min <= 90 ? 3 : 4'],
  ['weekends as weekdays', 'weekendDays: activeDays.filter((d) => weekday(d) >= 5).length', 'weekendDays: activeDays.filter((d) => weekday(d) >= 6).length'],
  ['the main app is the first app', 'const top = APPS.slice().sort((a, b) => (appMin[b] || 0) - (appMin[a] || 0))[0];', "const top = APPS[1];"],
  ['recent oldest first', 'activeDays.sort().reverse().slice(0, 8)', 'activeDays.sort().slice(0, 8)'],
  ['src never both', "src: Object.keys(srcs).length > 1 ? 'both' :", 'src:'],
  ['sheet names never looked up', 'function sheetName(key) { return SHEETS[key] || key; }', 'function sheetName(key) { return key; }'],
  ['shell sheets on every app', "if (mod === 'shell') return APPS.filter((a) => (SHELL_KINDS[key] || []).indexOf(a) >= 0);", "if (mod === 'shell') return APPS.slice();"],
  ['shell sheets on one app', "if (mod === 'shell') return APPS.filter((a) => (SHELL_KINDS[key] || []).indexOf(a) >= 0);", "if (mod === 'shell') return ['exec'];"],
  ['Orders\' own sheets everywhere', 'if (SHELL_SHEETS[mod]) return SHELL_SHEETS[mod].slice();', ''],
  ['unused listed sheets left out', "Object.keys(SHEETS).filter((k) => sheetApps(k).indexOf(app) >= 0).forEach(row);", ''],
  ['sheet uses outside the window', 'if (!winRs && between(r.day, from, to)) { x.uses += r.n; x.people[r.email] = 1; }', 'if (!winRs) { x.uses += r.n; x.people[r.email] = 1; }'],
  ['never used counts Corey', "rs.forEach((r) => { if (!w[r.email]) return; seen[r.app] = 1; if (r.kind === 'sheet') used[r.key] = 1; });", "rs.forEach((r) => { seen[r.app] = 1; if (r.kind === 'sheet') used[r.key] = 1; });"],
  ['never used in apps no one used', "!used[k] && sheetApps(k).some((a) => seen[a])", "!used[k]"],
  ['the portal\'s actions belong to no app', "const SHELL_SHEETS = { oa: ['orders'], mine: ['mine'], portal: ['portal'] };", "const SHELL_SHEETS = { oa: ['orders'], mine: ['mine'] };"],
  ['the portal\'s tabs unnamed', "portal: [['analysis', 'Analysis'], ['view', 'Recall'],", "portal: [['analysis', 'Analysis'], ['view', 'view'],"],
  ['the portal left out', "const APPS = ['exec', 'mine', 'sales', 'orders', 'plan', 'spec', 'portal'];", "const APPS = ['exec', 'mine', 'sales', 'orders', 'plan', 'spec'];"],
  ['an app\'s unnamed time from every app', "anonMinutes: rs.filter((r) => r.app === app && r.email === ''", "anonMinutes: rs.filter((r) => r.email === ''"],
  ['an app\'s named time as unnamed', "anonMinutes: rs.filter((r) => r.app === app && r.email === '' && r.kind", "anonMinutes: rs.filter((r) => r.app === app && r.kind"],
  ['an app\'s unnamed openings as minutes', "r.app === app && r.email === '' && r.kind === 'active' && between", "r.app === app && r.email === '' && between"],
  ['an app\'s unnamed time outside the window', "r.kind === 'active' && between(r.day, from, to)).reduce((a, r) => a + r.n, 0),", "r.kind === 'active').reduce((a, r) => a + r.n, 0),"],
  ['a release matches any kind', 'if (rel.kind ? r.kind !== rel.kind : r.kind !== \'active\') return false;', ''],
  ['a release ignores its tab', 'if (rel.tab && r.tab !== rel.tab) return false;', ''],
  ['use before the release counts', 'return r.day >= rel.day;', 'return true;'],
  ['releases older than 30 days', "const from = addDays(today, -(days || 30));", "const from = addDays(today, -(days || 90));"],
  ['the curve from the day after', 'const days = rel.day < today ? span(rel.day, addDays(today, -1)) : [];', 'const days = rel.day < today ? span(addDays(rel.day, 1), addDays(today, -1)) : [];'],
  ['work counts readings without a who', "if (u && u.by && u.timestamp && readIn(u))", "if (u && u.timestamp && readIn(u))"],
  ['readings outside the window', "return workBy(D, (u) => between(localIso(u.timestamp), from, to),", "return workBy(D, (u) => true,"],
  ['versions by day number off by one', 'function isoOfDayNumber(n) { return n2d(EPOCH + n); }', 'function isoOfDayNumber(n) { return n2d(EPOCH + n + 1); }'],
  ['order changes ignored', "bump(h.by, 'orders')", "bump(h.by, 'readings')"],
  ['a day\'s apps without minutes too', 'Object.keys(x.apps).filter((a) => x.apps[a].min > 0).sort(', 'Object.keys(x.apps).sort('],
  ['a day\'s apps fewest minutes first', 'sort((a, b) => x.apps[b].min - x.apps[a].min || APPS.indexOf(a) - APPS.indexOf(b));', 'sort((a, b) => x.apps[a].min - x.apps[b].min || APPS.indexOf(a) - APPS.indexOf(b));'],
  ['a day\'s apps left off the strip', 'level: level(byDay[d] || 0), apps: appsOn[d] || [] }', 'level: level(byDay[d] || 0), apps: [] }'],
  /* the time resolution (December 1) */
  ['buckets on the UTC grid', 'return Math.floor((ms + o) / u) * u - o; }', 'return Math.floor(ms / u) * u; }'],
  ['the bucket in progress counted', 'end = slotOf(at, r.min, off) - u;', 'end = slotOf(at, r.min, off);'],
  ['this month counted', 'const end = addMonths(monthOf(today), -1);', 'const end = monthOf(today);'],
  ['today counted', 'else { const end = addDays(today, -1);', 'else { const end = today;'],
  ['a window one key early', 'return { from: k[n], to: k[2 * n - 1],', 'return { from: k[n - 1], to: k[2 * n - 1],'],
  ['the window before overlaps', 'prevFrom: k[0], prevTo: k[n - 1],', 'prevFrom: k[0], prevTo: k[n],'],
  ['months past December', "return y + '-' + String(((m % 12) + 12) % 12 + 1).padStart(2, '0');", "return y + '-' + String(m % 12 + 1).padStart(2, '0');"],
  ['years rounded toward zero', 'y = Number(ym.slice(0, 4)) + Math.floor(m / 12);', 'y = Number(ym.slice(0, 4)) + Math.trunc(m / 12);'],
  ['an unknown resolution as 15 minutes', 'function res(id) { return RES[id] || RES.day; }', "function res(id) { return RES[id] || RES['15m']; }"],
  ['quarter hours as ms', '{ day: slotOf(x.q * QMS, r.min, off) }', '{ day: slotOf(x.q, r.min, off) }'],
  ['months as days', '{ day: monthOf(x.day) }', '{ day: x.day }'],
  ['a q that isn\'t whole kept', "return objects(raw, 'q', (o) => Number.isInteger(o.q)); }", "return objects(raw, 'q', (o) => o.q != null); }"],
  ['an opening is a person active in a bucket', "if (r.kind === 'active') { x.minutes += r.n; x.who[r.email] = 1; } else if (r.kind === 'save') x.saves += r.n;", "x.who[r.email] = 1; if (r.kind === 'active') { x.minutes += r.n; } else if (r.kind === 'save') x.saves += r.n;"],
  ['a bucket counts anyone', '      if (!x || !w[r.email]) return;\n      if (r.kind === \'active\') { x.minutes', '      if (!x) return;\n      if (r.kind === \'active\') { x.minutes'],
  ['an app\'s people from any kind', "if (i != null && r.kind === 'active' && w[r.email]) out[r.app][i][r.email] = 1;", "if (i != null && w[r.email]) out[r.app][i][r.email] = 1;"],
  ['shades by halves', 'min < r.min / 3 ? 1 : min < 2 * r.min / 3 ? 2', 'min < r.min / 2 ? 1 : min < 2 * r.min / 3 ? 2'],
  ['a full bucket not the darkest', ': min < r.min ? 3 : 4;', ': min <= r.min ? 3 : 4;'],
  ['a month\'s shades from 1 hour', 'return !min ? 0 : min < 120 ? 1 : min < 480 ? 2 : min < 1200 ? 3 : 4;', 'return !min ? 0 : min < 60 ? 1 : min < 480 ? 2 : min < 1200 ? 3 : 4;'],
  ['a strip\'s apps fewest first', 'apps: Object.keys(x.am).sort((a, b) => x.am[b] - x.am[a] || APPS.indexOf(a)', 'apps: Object.keys(x.am).sort((a, b) => x.am[a] - x.am[b] || APPS.indexOf(a)'],
  ['a strip counts opens', "if (x && r.email === email && r.kind === 'active') { x.min += r.n;", "if (x && r.email === email) { x.min += r.n;"],
  ['the first day the last', 'if (w[r.email] && (!out[r.app] || r.day < out[r.app])) out[r.app] = r.day;', 'if (w[r.email] && (!out[r.app] || r.day > out[r.app])) out[r.app] = r.day;'],
  ['the window\'s sheets in any bucket', "(winRs || []).forEach((r) => { if (mine(r) && between(r.day, from, to)) {", "(winRs || []).forEach((r) => { if (mine(r)) {"],
  ['the window\'s sheets from the days too', "if (!winRs && between(r.day, from, to)) { x.uses += r.n;", "if (between(r.day, from, to)) { x.uses += r.n;"],
  ['work to its end included', 'inMs = (ms) => ms >= from && ms < to;', 'inMs = (ms) => ms >= from && ms <= to;'],
  ['a version on the day the window ends', 'const f = localIso(from), t = localIso(to - 1),', 'const f = localIso(from), t = localIso(to),'],
  /* as the counts come in (December 3) */
  ['two days read again', 'const FRESH_DAYS = 3;', 'const FRESH_DAYS = 2;'],
  ['the quarter hours from today only', 'return Math.floor(at / QMS) - FRESH_DAYS * 96; }', 'return Math.floor(at / QMS) - 96; }'],
  ['an older day replaced', 'if (Array.isArray(r) && r[at] >= from) was.push(r); else keep.push(r);', 'if (Array.isArray(r) && r[at] > from) was.push(r); else keep.push(r);'],
  ['older counts from the broker taken', '.map((r) => map.map((i) => (i < 0 ? null : r[i]))).filter((r) => r[at] >= from);', '.map((r) => map.map((i) => (i < 0 ? null : r[i])));'],
  ['fresh columns taken as they come', 'map = cols.map((c) => fc.indexOf(c));', 'map = cols.map((c, i) => i);'],
  ['another order a change', "const sig = (rs) => rs.map((r) => JSON.stringify(r)).sort().join('\\n');", "const sig = (rs) => rs.map((r) => JSON.stringify(r)).join('\\n');"],
  ['never a change', "return { raw: { cols: cols, rows: keep.concat(now) }, changed: sig(was) !== sig(now) };", "return { raw: { cols: cols, rows: keep.concat(now) }, changed: false };"],
  ['the fresh ones added to the old', "return { raw: { cols: cols, rows: keep.concat(now) }, changed:", "return { raw: { cols: cols, rows: keep.concat(was, now) }, changed:"],
  ['nothing loaded: no columns', "const cols = old && Array.isArray(old.cols) && old.cols.length ? old.cols : (fresh && Array.isArray(fresh.cols) ? fresh.cols : []);", "const cols = old && Array.isArray(old.cols) ? old.cols : [];"],
  ['the edge by the quarter hour always', 'function edge(id, at, off, today) { const r = res(id); return r.min ? slotOf(at, r.min, off) : today; }', 'function edge(id, at, off, today) { const r = res(id); return r.min ? slotOf(at, 15, off) : today; }'],
  ['the edge never moving finer than a day', 'function edge(id, at, off, today) { const r = res(id); return r.min ? slotOf(at, r.min, off) : today; }', 'function edge(id, at, off, today) { return today; }']
];
let caught = 0;
MUTANTS.forEach(([name, from, to]) => {
  if (SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant anchor not found once: ' + name); return; }
  let M;
  try { M = load(SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant does not load: ' + name + ': ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) { PASS++; caught++; } else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});
console.log(PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;

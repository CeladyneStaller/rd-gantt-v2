/* The Usage board (apps/usage, November 30): every page clicked through like a person, the figures on screen checked
   against the engine (apps/usage/engine.js, tested on its own in test/usage_engine.js) over the board's sample
   (apps/usage/seed_usage.js): Overview with its periods, Include me, the weekly charts and their hover, the apps
   table, gone quiet and new since it shipped; People with its strip, filters and search; one person; Apps and
   features with its tabs, sheets, never used and the pickup curve; Settings with the key, keeping, Include me by
   default and deleting a person's history.
     node test/sc_usage.js out/Usage-A.dc.html */
const { Sim, done } = require('./dc');
const s = new Sim(process.argv[2] || 'out/Usage-A.dc.html');
const U = s.ns.USG, F = s.ns.F;
const D = s.c.D;
const TODAY = F.iso(D.today);
const ME = 'corey@celadyne.com';
const rows = () => U.rows(D.usage.raw);
const users = () => D.roster.users;
const ps = (inc) => U.people(users(), ME, !!inc);
const H = (min) => (min < 60 ? Math.round(min) + ' min' : (Math.round(min / 6) / 10).toFixed(1) + ' h');
const hov = (q) => { const el = s.find(q, { handler: 'onMouseEnter' }); s.fire(el, 'onMouseEnter'); return s; };
const unhov = (q) => { const el = s.find(q, { handler: 'onMouseLeave' }); s.fire(el, 'onMouseLeave'); return s; };
const cells = (within) => s.all((el) => el.tag === 'span' && /\bus-c\b/.test(el.attrs.class || '') && el.on && el.on.onMouseEnter, within ? { within: within } : undefined);
const tileVals = (list) => list.map((t) => t.value + (t.hasOf ? ' ' + t.of : ''));

s.step('opens on the Overview, signed in as the CTO, the key in hand (the sample\'s)', () => {
  s.eq('page, key, data', [s.c.state.us_page, s.c.state.us_key, !!(D.usage && D.usage.raw.rows.length)], ['overview', 'sample-usage-key', true]);
  s.expect('Overview');
  s.ok(!s.has('Usage needs its key'), 'no key screen');
  s.eq('nothing links here: the board is reached by its own address', s.has((el) => el.tag === 'a' && /Usage-A/.test(el.attrs.href || '')), false);
  s.clean('overview');
});

s.step('Overview: the five tiles for the last 7 days, against the 7 before', () => {
  const w = U.period(TODAY, 7);
  const T = U.totals(rows(), ps(), w.from, w.to), P = U.totals(rows(), ps(), w.prevFrom, w.prevTo);
  const tiles = s.vals.sh.ov.tiles;
  s.eq('values', tileVals(tiles), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves), U.regulars(rows(), ps(), TODAY).length + ' of ' + T.of]);
  s.eq('the week before', tiles.slice(0, 4).map((t) => t.sub.split(' the week before')[0]), [String(P.people), String(P.activeDays), H(P.minutes), String(P.saves)]);
  s.ok(tiles[2].sub.indexOf(H(T.medianMinutes) + ' each at the median') >= 0, 'the median person\'s time');
  s.eq('7 counted, Corey left out', T.of, 7);
  s.expect(s.vals.sh.ov.sub);
  s.ok(/^Also .+ from pages that couldn’t see a Hub sign-in/.test(s.vals.sh.ov.anon) && s.vals.sh.ov.anon.indexOf(H(T.anonMinutes)) > 0, 'time with no sign-in, counted toward no one');
});

s.step('Overview: the periods change the tiles and the apps; the charts stay on twelve weeks', () => {
  s.click('Last 28 days', { within: 'us-period' });
  const w = U.period(TODAY, 28);
  const T = U.totals(rows(), ps(), w.from, w.to);
  s.eq('28 days', tileVals(s.vals.sh.ov.tiles).slice(0, 4), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves)]);
  s.ok(s.vals.sh.ov.tiles[0].sub.endsWith('the 28 days before'), 'against the 28 days before');
  s.eq('apps over the same 28 days', s.vals.sh.ov.apps.map((a) => a.name + ':' + a.people), U.apps(rows(), ps(), TODAY, w.from, w.to).slice().sort((a, b) => b.people - a.people || b.minutes - a.minutes || U.APPS.indexOf(a.app) - U.APPS.indexOf(b.app)).map((a) => a.name + ':' + a.people + ' of 7'));
  s.eq('the charts: still twelve weeks', [s.vals.sh.ov.ppl.bars.length, s.vals.sh.ov.hrs.bars.length], [12, 12]);
  s.click('12 weeks', { within: 'us-period' });
  const w84 = U.period(TODAY, 84);
  s.eq('12 weeks', s.vals.sh.ov.tiles[0].value, String(U.totals(rows(), ps(), w84.from, w84.to).people));
  s.ok(s.vals.sh.ov.tiles[0].sub.endsWith('the 12 weeks before'), 'against the 12 weeks before');
  s.click('Last 7 days', { within: 'us-period' });
  s.clean('periods');
});

s.step('Overview: Include me adds the CTO everywhere, and takes him out again', () => {
  s.eq('off at first (the saved default)', s.find('Include me', { handler: 'onClick' }).attrs['aria-checked'], 'false');
  s.click('Include me');
  const w = U.period(TODAY, 7);
  s.eq('on: 8 counted', s.vals.sh.ov.tiles[0].value + ' ' + s.vals.sh.ov.tiles[0].of, U.totals(rows(), ps(true), w.from, w.to).people + ' of 8');
  s.ok(s.vals.sh.ov.sub.endsWith('you included.'), 'says so');
  s.click('Include me');
  s.ok(s.vals.sh.ov.sub.endsWith('you left out.'), 'and out again');
});

s.step('Overview: people and hours each week, the last bar labelled, a week hovered', () => {
  const wk = U.weekly(rows(), ps(), TODAY, 12);
  const ppl = s.vals.sh.ov.ppl, hrs = s.vals.sh.ov.hrs;
  s.eq('people each week', ppl.bars.map((b) => b.val), wk.map((x) => String(x.people)));
  s.eq('hours each week', hrs.bars.map((b) => b.val), wk.map((x) => String(x.hours)));
  s.eq('only the last bar carries its value', ppl.bars.map((b) => b.showVal), wk.map((x, i) => i === 11));
  s.eq('the dashed line: everyone counted', ppl.ref.label, 'Team: 7');
  s.eq('labels every four weeks and the last', ppl.labels.filter((l) => l.t).length, 4);
  const label = 'Week of ' + s.ns.F.day(F.fromIso(wk[10].start)) + ': ' + F.plural(wk[10].people, 'person', 'people') + ' active';
  hov(label);
  s.eq('hovered: a label with the week\'s figures', [s.vals.sh.ov.ppl.tip.title, s.vals.sh.ov.ppl.tip.text], ['Week of ' + s.ns.F.day(F.fromIso(wk[10].start)), F.plural(wk[10].people, 'person', 'people') + ' active, ' + H(wk[10].minutes)]);
  s.ok(s.vals.sh.ov.ppl.bars[10].cls.indexOf(' on') > 0 && !s.vals.sh.ov.ppl.bars[11].showVal, 'the bar marked; the last value steps aside');
  s.eq('the other chart is unchanged', s.vals.sh.ov.hrs.tip, null);
  unhov(label);
  s.eq('left: no label', s.vals.sh.ov.ppl.tip, null);
  s.clean('charts');
});

s.step('Overview: the apps table, each opening its page in Apps and features', () => {
  const a = s.vals.sh.ov.apps;
  s.eq('seven: the six apps and the Analysis Portal', a.length, 7);
  s.ok(a.every((x) => /^[0-9.]+( h| min)$/.test(x.time) && /^\d+$/.test(x.saves) && /^[0-9., ]+$/.test(x.pts.replace(/,/g, ' '))), 'time, saves and a sparkline each');
  s.ok(a.some((x) => x.hasSince && /^Since /.test(x.since)), 'an app that arrived later says since when');
  s.click('Open Orders in Apps and features');
  s.eq('Apps and features, on Orders', [s.c.state.us_page, s.c.state.us_app], ['apps', 'orders']);
  s.click('Overview', { within: 'us-pages' });
});

s.step('Overview: gone quiet and what shipped in the last 30 days', () => {
  const q = U.quiet(rows(), ps(), TODAY);
  s.eq('gone quiet', s.vals.sh.ov.quiet.map((x) => [x.name, x.pill]), q.map((x) => [ps().find((p) => p.email === x.email).name, x.days == null ? 'Not seen' : x.days + ' days']));
  s.ok(q.length === 1 && q[0].email === 'ken@celadyne.com', 'Ken, in the sample');
  const rel = U.recentReleases(D.usage.releases, TODAY, 30);
  s.eq('four things shipped, newest first', s.vals.sh.ov.rels.map((r) => r.name), rel.slice().reverse().map((r) => r.name));
  const pk = U.pickup(rows(), ps(), rel[0], TODAY);
  s.eq('the Orders app: people and the last 7 days', s.vals.sh.ov.rels[3].text, pk.people + ' of 7 people have used it, ' + pk.last7 + ' in the last 7 days.');
  s.click('Open Ken’s usage');
  s.eq('his page', [s.c.state.us_page, s.c.state.us_person], ['person', 'ken@celadyne.com']);
  s.click('Overview', { within: 'us-pages' });
  s.click('See who picked up Ship Out Samples');
  s.eq('the pickup, chosen', [s.c.state.us_page, s.c.state.us_rel], ['apps', 'ship-out-samples']);
  s.click('Overview', { within: 'us-pages' });
});

s.step('People: everyone counted, ordered by active days, with the strip, apps, time and readings', () => {
  s.click('People', { within: 'us-pages' });
  const w = U.period(TODAY, 28);
  const want = ps().map((p) => ({ p: p, d: U.personDays(rows(), p.email, w.from, w.to) })).sort((a, b) => b.d.days - a.d.days || b.d.minutes - a.d.minutes || a.p.name.localeCompare(b.p.name));
  const got = s.vals.sh.pp.rows;
  s.eq('rows: everyone but me, Lena (left) too', got.map((r) => r.name), want.map((x) => x.p.name));
  s.eq('days, time and changes saved', got.map((r) => [r.days, r.time, r.saves]), want.map((x) => [String(x.d.days), H(x.d.minutes), F.plural(x.d.saves, 'change') + ' saved']));
  s.eq('28 squares each, a gap between weeks', got.map((r) => r.strip.length), want.map(() => 28));
  s.eq('square levels', got[0].strip.map((c) => Number(/l(\d)/.exec(c.cls)[1])), want[0].d.strip.map((c) => c.level));
  const work = U.work(D, w.from, w.to);
  s.eq('readings posted, from the documents', got.map((r) => r.reads), want.map((x) => String((work[x.p.email] || {}).readings || 0)));
  const ken = got.find((r) => r.name === 'Ken Albright'), lena = got.find((r) => r.name === 'Lena Fischer');
  s.ok(ken.quiet && /^Quiet \d+ days$/.test(ken.quietText), 'Ken: quiet, with how long');
  s.ok(lena.left && !lena.quiet, 'Lena: left, not counted as quiet');
  s.expect('Not active');
  s.clean('people');
});

s.step('People: a day hovered says its minutes and apps', () => {
  const toru = s.vals.sh.pp.rows.find((r) => r.name === 'Toru Hayashi');
  const i = toru.strip.findIndex((c) => !/ l0/.test(c.cls));
  const el = cells('us-p-toru@celadyne.com')[i];
  s.fire(el, 'onMouseEnter');
  const r = s.vals.sh.pp.rows.find((x) => x.name === 'Toru Hayashi');
  const day = U.span(U.period(TODAY, 28).from, U.period(TODAY, 28).to)[i];
  s.ok(r.hasTip && r.tip.title.endsWith(s.ns.F.day(F.fromIso(day))) && / in /.test(r.tip.text), 'the label: ' + (r.tip && r.tip.title + ', ' + r.tip.text));
  s.ok(r.strip[i].cls.indexOf(' on') > 0, 'the square is marked');
  s.fire(cells('us-p-toru@celadyne.com')[i], 'onMouseLeave');
  s.eq('left: gone', s.vals.sh.pp.rows.find((x) => x.name === 'Toru Hayashi').hasTip, false);
});

s.step('People: filters and search', () => {
  const names = () => s.vals.sh.pp.rows.map((r) => r.name).sort();
  s.click('~Leads', { within: 'Show' });
  s.eq('leads', names(), ['Erin Walsh', 'Sam Rivera', 'Toru Hayashi']);
  s.click('~Engineers', { within: 'Show' });
  s.eq('engineers', names(), ['Ken Albright', 'Lena Fischer', 'Maya Okafor', 'Priya Natarajan']);
  s.click('~Gone quiet', { within: 'Show' });
  s.eq('gone quiet', names(), ['Ken Albright']);
  s.eq('counts on the chips', s.vals.sh.pp.chips.map((c) => c.n), ['8', '3', '4', '1']);
  s.click('~Everyone', { within: 'Show' });
  s.type('Find a person', 'pri');
  s.eq('search by name', names(), ['Priya Natarajan']);
  s.type('Find a person', 'nobody');
  s.expect('No one matches.');
  s.type('Find a person', '');
  s.click('Open Toru Hayashi’s usage');
  s.eq('a name opens the person', [s.c.state.us_page, s.c.state.us_person], ['person', 'toru@celadyne.com']);
});

s.step('One person: twelve weeks of Toru', () => {
  const p = U.person(rows(), 'toru@celadyne.com', TODAY, 12);
  const v = s.vals.sh.pr;
  s.expect('Toru Hayashi');
  s.eq('breadcrumb', s.vals.sh.crumbPerson, 'Toru Hayashi');
  s.eq('tiles', tileVals(v.tiles), [p.weekdayDays + ' of ' + p.weekdays + ' weekdays', H(p.minutes), String(p.saves), String((U.work(D, p.from, p.to)['toru@celadyne.com'] || {}).readings || 0), (100 - p.embedPct) + '% direct links']);
  s.eq('the calendar: 7 rows of 12 weeks', [v.cal.length, v.cal[0].cells.length, v.cal[3].label, v.cal[0].label], [7, 12, '', 'Mon']);
  s.eq('a level each day', v.cal[2].cells.map((c) => Number(/l(\d)/.exec(c.cls)[1])), p.calendar.map((w) => w[2].level));
  s.eq('time by app, most first; an app never opened says so', v.apps.map((a) => a.name + ':' + a.value), p.apps.map((a) => a.name + ':' + (a.minutes ? H(a.minutes) : 'Never')));
  s.eq('sheets opened', v.sheets.map((x) => x.name + ':' + x.uses), p.sheets.slice(0, 8).map((x) => x.name + ':' + x.uses));
  s.eq('his main app\'s tabs', [v.tabsTitle, v.tabs.map((t) => t.name)], ['Execution tabs', p.tabs.map((t) => t.name)]);
  s.eq('recent days', v.recent.map((r) => r.time), p.recent.map((r) => H(r.minutes)));
  s.eq('work recorded: three kinds', v.work.map((w) => w.name), ['Readings posted', 'Plan versions committed', 'Order changes']);
  const c = cells('us-cal')[30];
  s.fire(c, 'onMouseEnter');
  s.ok(s.vals.sh.pr.hasTip && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /.test(s.vals.sh.pr.tip.title), 'a day hovered: its label');
  s.fire(cells('us-cal')[30], 'onMouseLeave');
  s.clean('person');
  s.click('All people');
  s.eq('back to People', s.c.state.us_page, 'people');
  s.c.setState({ us_page: 'person', us_person: 'nobody@celadyne.com' });
  s.render();
  s.expect('No one on the roster has that email.');
  s.click('All people');
});

s.step('Apps and features: Execution\'s figures, tabs and sheets', () => {
  s.click('Apps and features', { within: 'us-pages' });
  s.click('~Execution', { within: 'us-apptabs' });
  const w = U.period(TODAY, 28);
  const a = U.apps(rows(), ps(), TODAY, w.from, w.to).find((x) => x.app === 'exec');
  s.eq('tiles', tileVals(s.vals.sh.ap.tiles).slice(0, 3), [a.people + ' of 7', H(a.minutes), String(a.saves)]);
  s.eq('tabs: visits and people', s.vals.sh.ap.tabs.map((t) => t.name + ':' + t.visits), U.tabs(rows(), ps(), 'exec', w.from, w.to).map((t) => t.name + ':' + F.plural(t.visits, 'visit')));
  const rows12 = rows().filter((r) => r.day >= U.weeks(TODAY, 12)[0].start);
  const sh = U.sheets(rows12, ps(), 'exec', w.from, w.to);
  const unopened = sh.filter((x) => !x.usesAll).length;
  s.eq('sheets opened in twelve weeks: uses in 28 days and 12 weeks', s.vals.sh.ap.sheets.map((x) => x.name + ':' + x.uses + ':' + x.usesAll), sh.filter((x) => x.usesAll).map((x) => x.name + ':' + x.uses + ':' + x.usesAll));
  s.ok(unopened > 0 && !s.has('Never'), 'the ones never opened wait behind a button');
  s.click('Show the ' + F.plural(unopened, 'sheet') + ' never opened');
  s.eq('then every sheet', s.vals.sh.ap.sheets.map((x) => x.name + ':' + x.uses + ':' + x.usesAll), sh.map((x) => x.name + ':' + x.uses + ':' + x.usesAll));
  s.ok(s.vals.sh.ap.sheets.some((x) => x.never) && s.has('Never'), 'a sheet on the list nobody opened says Never');
  s.eq('the button says it can hide them again', s.find('Hide the ' + F.plural(unopened, 'sheet') + ' never opened', { handler: 'onClick' }).attrs['aria-expanded'], 'true');
  s.click('Hide the ' + F.plural(unopened, 'sheet') + ' never opened');
  s.eq('and does', s.vals.sh.ap.sheets.length, sh.length - unopened);
  s.click('Show the ' + F.plural(unopened, 'sheet') + ' never opened');
  s.ok(s.has((el) => el.tag === 'a' && el.attrs.href === 'Main.dc.html'), 'a link to Execution');
  s.click('~Orders', { within: 'us-apptabs' });
  s.ok(s.vals.sh.ap.tabs.some((t) => t.name === 'Ship Out Samples') && s.has((el) => el.tag === 'a' && el.attrs.href === 'Orders-A.dc.html'), 'Orders: its pages as tabs, and its link');
  s.ok(s.vals.sh.ap.sheets.some((x) => x.name === 'Columns'), 'Orders\' own sheets on the list');
  s.clean('apps');
});

s.step('Apps and features: never used across the apps, and the pickup curve', () => {
  const rows12 = rows().filter((r) => r.day >= U.weeks(TODAY, 12)[0].start);
  const nv = U.neverUsed(rows12, ps());
  s.eq('never used: the first eight', s.vals.sh.ap.never.map((x) => x.name), nv.slice(0, 8).map((x) => x.name));
  s.click('Show all ' + nv.length);
  s.eq('never used: all of them', s.vals.sh.ap.never.map((x) => x.name), nv.map((x) => x.name));
  s.eq('the button says it can fold them again', s.find('Show fewer', { handler: 'onClick' }).attrs['aria-expanded'], 'true');
  s.click('Show fewer');
  s.eq('and back to eight', s.vals.sh.ap.never.length, 8);
  const rel = D.usage.releases.find((r) => r.id === 'ship-out-samples');
  s.type('What shipped', 'ship-out-samples');
  const pk = U.pickup(rows(), ps(), rel, TODAY);
  s.eq('a bar a day since it shipped', s.vals.sh.ap.pick.chart.bars.map((b) => b.val), pk.curve.map((c) => String(c.people)));
  s.eq('first uses', s.vals.sh.ap.pick.first, 'First use: ' + pk.first.map((f) => f.name + ' ' + s.ns.F.day(F.fromIso(f.day))).join('; ') + '.');
  s.clean('pickup');
});

s.step('Settings: keeping, Include me by default, the store', () => {
  s.click('Settings', { within: 'Settings' });
  s.expect('Your key');
  s.type('Keep usage for', '183');
  s.eq('kept for 6 months', D.usage.settings.keepDays, 183);
  s.ok(s.c.state.toasts.some((t) => t.text === 'Usage is kept for 6 months.'), 'and says so');
  s.click('Include me when the page opens');
  s.eq('Include me by default: on', D.usage.settings.includeMe, true);
  s.click('Overview', { within: 'us-pages' });
  s.eq('the page follows it', [s.find('Include me', { handler: 'onClick' }).attrs['aria-checked'], s.vals.sh.ov.tiles[0].of], ['true', 'of 8']);
  s.click('Settings', { within: 'Settings' });
  s.click('Include me when the page opens');
  s.type('Keep usage for', '396');
  s.ok(/^1\.2 MB, from [A-Z][a-z]{2} \d+, 20\d\d$/.test(s.vals.sh.st.store), 'the store: ' + s.vals.sh.st.store);
});

s.step('Settings: deleting a person\'s history asks first, then removes every count of theirs', () => {
  s.eq('nothing chosen: nothing to delete', s.find('Delete usage', { handler: 'onClick' }).attrs.disabled, true);
  s.type('Person', 'lena@celadyne.com');
  s.click('Delete Lena’s usage');
  s.expect('Delete Lena Fischer’s usage?');
  s.expect('Every count for Lena Fischer goes, for good. Readings and other work in the documents stay.');
  s.click('Delete usage');
  s.ok(!rows().some((r) => r.email === 'lena@celadyne.com'), 'her rows are gone');
  s.ok(rows().some((r) => r.email === 'toru@celadyne.com'), 'everyone else\'s stay');
  s.ok(s.c.state.toasts.some((t) => t.text === 'Lena Fischer’s usage is deleted.'), 'and says so');
  s.click('People', { within: 'us-pages' });
  s.eq('Lena still on the roster, with nothing', s.vals.sh.pp.rows.find((r) => r.name === 'Lena Fischer').days, '0');
});

s.step('Settings: forgetting the key shows the key screen; a wrong key loads nothing; the right one opens usage again', () => {
  s.click('Settings', { within: 'Settings' });
  s.click('Forget it here');
  s.expect('Usage needs its key');
  s.ok(!s.has('Overview', { tag: 'h1' }) && !s.vals.sh.isSettings, 'nothing behind it shows');
  s.eq('the toggles hide too', [s.vals.sh.per.show, s.vals.sh.incl.show], [false, false]);
  s.click('Open usage');
  s.expect('Paste the usage key first.');
  s.type('Usage key', 'not-the-key');
  s.click('Open usage');
  s.expect('That key didn’t open usage. Nothing was loaded.');
  s.type('Usage key', 'sample-usage-key');
  s.key('Usage key', 'Enter');
  s.ok(!s.has('Usage needs its key') && s.vals.sh.isSettings, 'open again, where it was');
  s.clean('key');
});

/* ---------------------------------------------------------------- the details, on a fresh board: wording, axes and
   labels worked out by hand from the sample (today Tue Oct 13, 2026; 7 counted, Corey left out) */
const t = new Sim(process.argv[2] || 'out/Usage-A.dc.html');
const tv = () => t.vals.sh;
const thov = (q) => { t.fire(t.find(q, { handler: 'onMouseEnter' }), 'onMouseEnter'); return t; };

t.step('details: the Overview\'s wording, its charts\' axes and labels, the apps rows, gone quiet and what shipped', () => {
  const v = tv().ov;
  t.eq('the period and who is counted', v.sub, 'Oct 6 to 12, against Sep 29 to Oct 5. 7 people counted, you left out.');
  t.eq('people each week: steps of 2 to one above the team', v.ppl.ticks.map((x) => x.label), ['0', '2', '4', '6', '8']);
  t.eq('gridlines above the baseline only', v.ppl.grid.length, 4);
  t.eq('the team line: 7 of 8 on a 150 px chart', v.ppl.ref.style, 'bottom: 131px');
  t.eq('hours each week: a round top at least 15% above the busiest week (18.8 h)', v.hrs.ticks.map((x) => x.label), ['0', '7.5', '15', '22.5', '30']);
  t.eq('a bar\'s height: 18.8 of 30', v.hrs.bars[9].style, 'height: 94px');
  t.eq('weeks labelled every four and the last', v.ppl.labels.map((l) => l.t), ['Jul 20', '', '', '', 'Aug 17', '', '', '', 'Sep 14', '', '', 'Oct 5']);
  t.eq('apps: share of the team, since when, a sparkline from its first week', v.apps.map((a) => [a.name, a.people, a.fill, a.since, a.pts.split(' ').length]), [
    ['Execution', '6 of 7', 'width: 86%', '', 12], ['My Projects', '5 of 7', 'width: 71%', 'Since Aug 25', 7], ['Orders', '4 of 7', 'width: 57%', 'Since Sep 15', 4],
    ['Planning', '4 of 7', 'width: 57%', '', 12],
    /* the portal, counted from Sep 29 (two weeks): Erin and Priya in the last 7 days, 2.7 h against Sales' 41 min */
    ['Analysis Portal', '2 of 7', 'width: 29%', 'Since Sep 29', 2], ['Sales', '2 of 7', 'width: 29%', '', 12], ['Product Designer', '1 of 7', 'width: 14%', '', 12]]);
  t.eq('gone quiet: initials, role, last day, how long', v.quiet.map((q) => [q.initials, q.sub, q.pill]), [['KA', 'Engineer. Last active Sep 23.', '20 days']]);
  t.eq('what shipped, newest first', v.rels.map((r) => [r.name, r.day, r.text]), [
    ['Revise plan: workstreams', 'Oct 7', 'Toru Hayashi, 1 use. No one else yet.'],
    ['Cells changed in place', 'Sep 19', '4 of 7 people have used it, 1 in the last 7 days.'],
    ['Ship Out Samples', 'Sep 18', '4 of 7 people have used it, 1 in the last 7 days.'],
    ['Orders app', 'Sep 15', '4 of 7 people have used it, 4 in the last 7 days.']]);
  t.expect('Also 17 min from pages that couldn’t see a Hub sign-in, mostly Confluence embeds. It counts toward no one.');
  t.eq('the period chosen is pressed', tv().per.opts.map((o) => o.pressed), ['true', 'false', 'false']);
});

t.step('details: a tab says visits, a save changes, a sheet uses; a whole app counts people', () => {
  t.c.mutate((D) => {
    D.usage.releases = [
      { id: 'r-tab', name: 'Models tab', day: '2026-10-12', app: 'spec', kind: 'tab', key: 'models' },
      { id: 'r-two', name: 'Overview tab', day: '2026-10-11', app: 'exec', kind: 'tab', key: 'overview' },
      { id: 'r-save', name: 'Sales saves', day: '2026-10-06', app: 'sales', kind: 'save' },
      { id: 'r-app', name: 'Product Designer', day: '2026-10-05', app: 'spec' }
    ];
  });
  t.render();
  t.eq('each in its words', tv().ov.rels.map((r) => [r.name, r.text]), [
    ['Models tab', 'Erin Walsh, 2 visits. No one else yet.'],
    ['Overview tab', 'Priya Natarajan and Toru Hayashi, 3 visits between them.'],
    ['Sales saves', 'Sam Rivera, 5 changes. No one else yet.'],
    ['Product Designer', '1 of 7 people have used it, 1 in the last 7 days.']]);
});

t.step('details: the pickup chart: newest first, six weeks at most, an axis above the team, and older ones say so', () => {
  t.c.mutate((D) => {
    D.usage.releases = [
      { id: 'r-old', name: 'Long ago', day: '2026-03-01', app: 'exec', kind: 'tab', key: 'gates' },
      { id: 'r-60', name: 'Two months back', day: '2026-08-14', app: 'orders', kind: 'tab', key: 'ship' },
      { id: 'r-now', name: 'Today', day: '2026-10-13', app: 'exec' }
    ];
  });
  t.render();
  t.click('Apps and features', { within: 'us-pages' });
  const pick = () => tv().ap.pick;
  t.eq('newest first; the newest chosen', [pick().opts.map((o) => o.v), pick().v], [['r-now', 'r-60', 'r-old'], 'r-now']);
  t.eq('shipped today: nothing yet, no chart', [pick().first, tv().ap.hasChart], ['No one has used it yet.', false]);
  t.type('What shipped', 'r-60');
  t.eq('two months back: the last 42 days', [pick().chart.bars.length, pick().chart.labels.filter((l) => l.t).map((l) => l.t)], [42, ['Sep 1', 'Sep 22', 'Oct 12']]);
  t.eq('the axis reaches above the team of 7', pick().chart.ticks.map((x) => x.label), ['0', '2', '4', '6', '8']);
  t.eq('not older than what is loaded', tv().ap.hasOlder, false);
  t.type('What shipped', 'r-old');
  t.eq('older: said', [tv().ap.hasOlder, pick().older], [true, 'It shipped before the 24 weeks loaded here, so its first uses may be earlier.']);
});

t.step('details: Apps and features\' wording, its tabs and sheets', () => {
  t.click('~Execution', { within: 'us-apptabs' });
  const ap = tv().ap;
  t.eq('tiles', ap.tiles.map((x) => [x.label, x.value, x.of, x.sub]), [['People', '7', 'of 7', '6 in the last 7 days'], ['Time', '28.2 h', '', 'in the last 28 days'],
    ['Changes saved', '476', '', 'in the last 28 days'], ['Opened from', '56%', 'embedded', '44% from a direct link'], ['On a phone', '0%', '', 'of its active minutes']]);
  t.eq('the chosen app\'s tab', ap.appTabs.filter((x) => x.sel === 'true').map((x) => [x.label, x.cls]), [['Execution', 'tab on']]);
  t.eq('tab bars against the most visited', ap.tabs.map((x) => x.style), ['width: 100%', 'width: 56%', 'width: 47%', 'width: 44%', 'width: 41%', 'width: 39%', 'width: 38%']);
  t.click('~never opened');
  const all = tv().ap.sheets, cmp = all.find((x) => x.name === 'Compare plan versions'), ws = all.find((x) => x.name === 'Add or edit a workstream');
  t.eq('a sheet not opened in 28 days, and one not in 12 weeks', [cmp.people, cmp.last, ws.people, ws.last, ws.never], ['None', 'Sep 9', 'None', 'Not in 12 weeks', true]);
  t.eq('every sheet here is on the list', all.filter((x) => x.hasCode).length, 0);
});

t.step('details: the Analysis Portal on Apps and features: its tabs by their names, its actions, no link on the canvas', () => {
  t.click('~Analysis Portal', { within: 'us-apptabs' });
  const ap = tv().ap, rows = U.rows(t.c.D.usage.raw), ps28 = U.people(t.c.D.roster.users, ME, false), w28 = U.period(TODAY, 28);
  t.eq('people in 28 days: Erin and Priya', [ap.tiles[0].value, ap.tiles[0].of], ['2', 'of 7']);
  t.eq('tabs by their names, by visits', ap.tabs.map((x) => x.name), U.tabs(rows, ps28, 'portal', w28.from, w28.to).map((x) => x.name));
  t.ok(ap.tabs.every((x) => ['Analysis', 'Recall', 'Comparisons', 'Trends'].indexOf(x.name) >= 0), 'Analysis, Recall, Comparisons, Trends');
  t.eq('its actions, called so', [ap.sheetsTitle, ap.sheetsSub, ap.sheets[0].name], ['Actions', 'Each action the portal counts, by uses over twelve weeks.', 'Run an analysis']);
  t.expect('Each action the portal counts, by uses over twelve weeks.');
  t.eq('its table\'s first column', [tv().ap.sheetCol, t.has('Action', { tag: 'th' }), t.has('Sheet', { tag: 'th' })], ['Action', true, false]);
  t.eq('it saves no document: its analyses run instead, in 28 days', [ap.tiles[2].label, ap.tiles[2].value, ap.tiles[2].of, ap.tiles[2].sub],
    ['Analyses run', U.sheets(rows, ps28, 'portal', w28.from, w28.to).find((x) => x.key === 'portal.run').uses + '', '', 'in the last 28 days']);
  t.ok(Number(ap.tiles[2].value) > 0, 'some analyses run in the sample');
  const NOTE = 'Named once someone has opened it from the Hub in that browser, until their Hub sign-in ends. Otherwise, as in Confluence embeds, it counts without a name';
  t.eq('a line on who it names, with no time unnamed in the sample', ap.note, NOTE + '.');
  t.eq('the actions\' section is named for them', t.find((el) => el.attrs && el.attrs['data-k'] === 'us-asheets').attrs['aria-label'], 'Actions');
  /* five weeks back (outside the 28 days, inside twelve weeks) Erin ran five analyses and exported forty times: the tile
     counts the 28 days only, and only runs */
  {
    const raw = t.c.D.usage.raw, old = U.addDays(TODAY, -35), was = ap.tiles[2].value;
    const runRow = () => tv().ap.sheets.find((x) => x.name === 'Run an analysis');
    const runs12 = Number(runRow().usesAll);
    raw.rows.push([old, 'erin@celadyne.com', 'portal', 'sheet', 'portal.run', 'analysis', 'direct', 'desktop', 5],
      [old, 'erin@celadyne.com', 'portal', 'sheet', 'portal.export', 'trends', 'direct', 'desktop', 40]);
    const redo = () => { t.c.D.usage.rows = null; t.c.setState({ us_rev: (t.c.state.us_rev || 0) + 1 }); t.render(); };
    redo();
    t.eq('older runs: in the twelve weeks, not in the tile', [tv().ap.tiles[2].value, Number(runRow().usesAll), tv().ap.sheets[0].name], [was, runs12 + 5, 'Export to Excel or PNG']);
    raw.rows.splice(raw.rows.length - 2, 2);
    redo();
    t.eq('and back as it was', [tv().ap.tiles[2].value, Number(runRow().usesAll)], [was, runs12]);
    /* three days back an embed with no one signed in, 12 minutes; five weeks back another, 30: the line says the 28 days' */
    raw.rows.push([U.addDays(TODAY, -3), '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 12], [old, '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 30]);
    redo();
    t.eq('time with no name: in the line, the 28 days only', tv().ap.note, NOTE + ': 12 min in the last 28 days.');
    t.expect(NOTE + ': 12 min in the last 28 days.');
    raw.rows.splice(raw.rows.length - 2, 2);
    redo();
    t.eq('and gone again', tv().ap.note, NOTE + '.');
  }
  t.expect(NOTE + '.');
  const open = tv().ap.sheetsMore.open === 'true';   /* as the step before left it */
  if (!open) t.click('~actions never used');
  const all = tv().ap.sheets, unused = all.filter((x) => x.never).length;
  t.eq('every one of the portal\'s actions listed, the unused ones flagged', [all.length, unused > 0], [Object.keys(U.SHEETS).filter((k) => /^portal\./.test(k)).length, true]);
  t.click('Hide the ' + F.plural(unused, 'action') + ' never used');
  t.eq('the unused ones wait behind a button that calls them actions', [tv().ap.sheets.length, tv().ap.sheetsMore.text], [all.length - unused, 'Show the ' + F.plural(unused, 'action') + ' never used']);
  if (open) t.click('Show the ' + F.plural(unused, 'action') + ' never used');
  t.eq('no link to the portal on the canvas: its page is beside the live pages only', [ap.isPortal, t.has('Open the Analysis Portal')], [false, false]);
  t.eq('Not used in twelve weeks names the portal\'s actions too', ap.neverSub, 'Sheets and portal actions on the list nobody used: worth simplifying, explaining or dropping.');
  t.click('~Execution', { within: 'us-apptabs' });
  t.eq('Execution\'s are sheets', [tv().ap.sheetsTitle, tv().ap.sheetsSub, tv().ap.sheetCol], ['Sheets', 'Each sheet the app opens, by uses over twelve weeks. A sheet not on the list shows by its code name.', 'Sheet']);
  t.eq('Execution: its saves, its sheets\' column, and no line on who is named', [tv().ap.tiles[2].label, t.has('Sheet', { tag: 'th' }), tv().ap.note, t.has('~Named once someone has opened it')], ['Changes saved', true, '', false]);
  t.c.setState({ us_page: 'person', us_person: 'erin@celadyne.com' }); t.render();
  t.eq('Erin\'s page: sheets and portal actions together', [tv().pr.sheetsTitle, tv().pr.sheets.some((x) => x.name === 'Run an analysis')], ['Sheets and portal actions', true]);
  t.c.setState({ us_person: 'maya@celadyne.com' }); t.render();
  t.eq('Maya never opened the portal: sheets only', tv().pr.sheetsTitle, 'Sheets opened');
  t.click('Overview', { within: 'us-pages' });
});

t.step('details: People\'s wording, the strip\'s days and weeks, the chips', () => {
  t.click('People', { within: 'us-pages' });
  const pp = tv().pp;
  t.eq('the window, and who was active on 14 days or more (Maya: exactly 14)', pp.sub, 'Sep 15 to Oct 12. 5 of 8 active on 14 days or more.');
  t.eq('a lead names the division', pp.rows.find((r) => r.name === 'Toru Hayashi').sub, 'Lead, Electrolyzer. Last active Oct 12.');
  t.eq('seven-day blocks in the strip', pp.rows[0].strip.map((c, i) => (/ wk/.test(c.cls) ? i : -1)).filter((i) => i >= 0), [7, 14, 21]);
  t.eq('Everyone pressed', pp.chips.map((c) => c.pressed), ['true', 'false', 'false', 'false']);
  t.click('~Leads', { within: 'Show' });
  t.eq('Leads pressed', tv().pp.chips.map((c) => c.pressed), ['false', 'true', 'false', 'false']);
  t.click('~Everyone', { within: 'Show' });
  t.expect('Not signed in: 2.4 h, mostly Confluence embeds.');
  const toru = U.personDays(U.rows(t.c.D.usage.raw), 'toru@celadyne.com', '2026-09-15', '2026-10-12');
  t.fire(t.all((el) => el.tag === 'span' && /\bus-c\b/.test(el.attrs.class || '') && el.on && el.on.onMouseEnter, { within: 'us-p-toru@celadyne.com' })[27], 'onMouseEnter');
  t.eq('Mon Oct 12: Planning before Execution, by minutes', tv().pp.rows.find((r) => r.name === 'Toru Hayashi').tip.text, H(toru.strip[27].min) + ' in Planning and Execution');
  t.fire(t.all((el) => el.tag === 'span' && /\bus-c\b/.test(el.attrs.class || '') && el.on && el.on.onMouseEnter, { within: 'us-p-maya@celadyne.com' })[2], 'onMouseEnter');
  t.eq('a day with nothing', tv().pp.rows.find((r) => r.name === 'Maya Okafor').tip.text, 'Not active');
});

t.step('details: one person\'s wording, and the work the documents record', () => {
  t.c.mutate((D) => {
    const doc = D.docs['EXEC-DIV-EL'];
    doc.planVersions = (doc.planVersions || []).concat([{ id: 'PV-USAGE-T', committedBy: 'toru@celadyne.com', committedDay: U.d2n('2026-10-01') - 18262 }]);
  });
  t.render();
  t.click('Open Toru Hayashi’s usage');
  const pr = tv().pr;
  t.eq('sub', pr.sub, 'Lead, Electrolyzer. Last active Oct 12. Jul 20 to Oct 11.');
  t.eq('tiles', pr.tiles.map((x) => [x.label, x.value, x.of, x.sub]), [['Active days', '54', 'of 60 weekdays', 'and 1 at weekends'], ['Time in the apps', '42.8 h', '', '44 min on a middle day'],
    ['Changes saved', '759', '', 'every app together'], ['Readings posted', '14', '', 'from the documents'], ['Opened from', '70%', 'direct links', '30% embedded, as in Confluence']]);
  t.eq('weeks headed every four', pr.heads.map((h) => h.t), ['Jul 20', '', '', '', 'Aug 17', '', '', '', 'Sep 14', '', '', '']);
  t.eq('days named Mon, Wed, Fri, Sun', pr.cal.map((c) => c.label), ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']);
  t.eq('apps never opened', pr.apps.map((a) => [a.name, a.value, a.never]).slice(-3), [['Planning', '1.7 h', false], ['Sales', 'Never', true], ['Analysis Portal', 'Never', true]]);
  t.eq('where each recent day was opened', pr.recent.map((r) => r.from), ['Direct link', 'Both', 'Embedded', 'Both', 'Both', 'Both', 'Both', 'Both']);
  t.eq('work: readings, the version he committed Oct 1, an order change', pr.work.map((w) => w.n), ['14', '1', '1']);
  t.eq('People is the page; the crumb says so', [tv().nav.people.cls, t.find('People', { within: 'us-pages' }).attrs['aria-current'], tv().crumb, tv().crumbPerson], ['nav on', 'page', 'People', 'Toru Hayashi']);
  t.eq('no period here', tv().per.show, false);
  t.c.setState({ us_person: 'corey@celadyne.com' }); t.render();
  t.eq('Corey, left out of the figures, still has his page', tv().pr.name, 'Corey Staller');
});

t.step('details: Settings\' wording and its choices', () => {
  t.click('Settings', { within: 'Settings' });
  const st = tv().st;
  t.eq('the person to choose; the one who left says so', st.people.map((o) => o.label).slice(-2), ['Dana Whitcomb', 'Lena Fischer (left)']);
  t.eq('the choices show what is set', [t.find('Keep usage for', { tag: 'select' }).attrs.value, t.find('Person', { tag: 'select' }).attrs.value], ['396', '']);
  t.eq('no period or Include me on Settings', [tv().per.show, tv().incl.show], [false, false]);
  t.type('Keep usage for', '0');
  t.ok(t.c.state.toasts.some((x) => x.text === 'Usage is kept for good.'), 'kept for good: said');
  t.click('Include me when the page opens');
  t.eq('on', [tv().st.incl.label, t.c.state.toasts.some((x) => x.text === 'You are included when the page opens.')], ['On when the page opens', true]);
  t.click('Include me when the page opens');
  t.eq('and off again', [t.c.D.usage.settings.includeMe, tv().st.incl.label, t.c.state.toasts.some((x) => x.text === 'You are left out when the page opens.')], [false, 'Off when the page opens', true]);
});

t.step('details: the key screen: a password field; typing clears what it said', () => {
  t.click('Forget it here');
  const input = t.find('Usage key', { tag: 'input' });
  t.eq('typed out of sight, not offered by autofill', [input.attrs.type, input.attrs.autocomplete], ['password', 'off']);
  t.click('Open usage');
  t.expect('Paste the usage key first.');
  t.type('Usage key', 's');
  t.eq('typing clears it', tv().gate.hasErr, false);
  t.type('Usage key', 'sample-usage-key');
  t.click('Open usage');
  t.ok(tv().isSettings, 'open again');
});

t.step('details: a hovered chart re-renders without working the figures out again; a page change clears it', () => {
  t.click('Overview', { within: 'us-pages' });
  const wk = U.weekly(U.rows(t.c.D.usage.raw), U.people(t.c.D.roster.users, ME, false), TODAY, 12);
  const E = t.ns.USG, was = { totals: E.totals, rows: E.rows, weekly: E.weekly };
  let n = 0;
  Object.keys(was).forEach((k) => { E[k] = function () { n++; return was[k].apply(this, arguments); }; });
  try {
    thov('Week of ' + t.ns.F.day(F.fromIso(wk[10].start)) + ': ' + F.plural(wk[10].people, 'person', 'people') + ' active');
    t.ok(tv().ov.ppl.tip, 'hovered');
    t.eq('nothing worked out again', n, 0);
  } finally { Object.assign(E, was); }
  /* touch: the page changes with the bar still marked */
  t.click('People', { within: 'us-pages' });
  t.click('Overview', { within: 'us-pages' });
  t.eq('back on the Overview: no stale label', tv().ov.ppl.tip, null);
});

s.step('dark theme: the heat ramp has its own steps', () => {
  s.c.setState({ theme: 'dark' });
  s.render();
  s.eq('theme', s.vals.theme, 'dark');
  s.clean('dark');
});

done();

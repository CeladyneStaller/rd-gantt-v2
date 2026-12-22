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
  s.eq('the sample reads nothing again: no time it was read, no Refresh (December 3: the live page only)', [s.vals.sh.upd, s.has('Refresh')], [null, false]);
  s.clean('overview');
});

const LOSTW = (T) => (T.lost ? T.lost + ' more ' + (T.lost === 1 ? 'wasn’t' : 'weren’t') + ' saved. ' : '');
s.step('Overview: the five tiles for the last 7 days, against the 7 before', () => {
  const w = U.period(TODAY, 7);
  const T = U.totals(rows(), ps(), w.from, w.to), P = U.totals(rows(), ps(), w.prevFrom, w.prevTo);
  const tiles = s.vals.sh.ov.tiles;
  s.eq('values', tileVals(tiles), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves), U.regulars(rows(), ps(), TODAY).length + ' of ' + T.of]);
  s.eq('the week before', tiles.slice(0, 4).map((t) => t.sub.split(' the week before')[0]), [String(P.people), String(P.activeDays), H(P.minutes), LOSTW(T) + P.saves]);
  /* what the pages couldn't save, by app, and why (December 21) */
  const A = U.apps(rows(), ps(), TODAY, w.from, w.to), cell = (a) => s.vals.sh.ov.apps.find((x) => x.k === 'us-app-' + a.app);
  s.eq('Not saved, each app', A.map((a) => cell(a).lost), A.map((a) => String(a.lost)));
  s.eq('it adds up to the tile', A.reduce((n, a) => n + a.lost, 0), T.lost);
  s.ok(T.lost > 0, 'the sample has some: ' + T.lost);
  s.ok(A.every((a) => cell(a).lostTitle === (a.lost ? a.lost + ': someone else had just deleted, locked or ended what was being changed' : 'Every change was saved')), 'and why');
  s.expect('Not saved');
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
  /* a quarter hour of hers from her last day (the sample's last eight days have none: she has gone quiet) */
  D.usage.slots.rows.push([Math.floor(Date.UTC(2026, 9, 1, 16) / 900000), 'lena@celadyne.com', 'exec', 'active', '', 'overview', 'direct', 'desktop', 5]);
  D.usage.qrows = null;
  s.ok(U.slotRows(D.usage.slots).some((r) => r.email === 'lena@celadyne.com'), 'she has a quarter hour too');
  s.click('Delete Lena’s usage');
  s.expect('Delete Lena Fischer’s usage?');
  s.expect('Every count for Lena Fischer goes, for good. Readings and other work in the documents stay.');
  s.click('Delete usage');
  s.ok(!rows().some((r) => r.email === 'lena@celadyne.com'), 'her rows are gone');
  s.ok(!U.slotRows(D.usage.slots).some((r) => r.email === 'lena@celadyne.com'), 'and her quarter hours (December 1)');
  s.ok(U.slotRows(D.usage.slots).some((r) => r.email === 'toru@celadyne.com'), 'everyone else\'s stay');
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
  const NOTE = 'Everyone signs in to the portal, so its counts carry a name.';
  t.eq('a line on who it names, with no time unnamed in the sample', ap.note, NOTE);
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
    /* three days back an embed with no one signed in (before the portal's sign-in), 12 minutes; five weeks back another, 30:
       the line says the 28 days' */
    raw.rows.push([U.addDays(TODAY, -3), '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 12], [old, '', 'portal', 'active', '', 'analysis', 'embed', 'desktop', 30]);
    redo();
    t.eq('time with no name: from before sign-in, in the line, the 28 days only', tv().ap.note, NOTE + ' Counts without a name are from before sign-in: 12 min in the last 28 days.');
    t.expect(NOTE + ' Counts without a name are from before sign-in: 12 min in the last 28 days.');
    raw.rows.splice(raw.rows.length - 2, 2);
    redo();
    t.eq('and gone again', tv().ap.note, NOTE);
  }
  t.expect(NOTE);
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
  t.eq('Execution: its saves, its sheets\' column, and no line on who is named', [tv().ap.tiles[2].label, t.has('Sheet', { tag: 'th' }), tv().ap.note, t.has('~Everyone signs in to the portal')], ['Changes saved', true, '', false]);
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
  t.eq('a lead names the division; active today (in Execution at the sample\'s now)', pp.rows.find((r) => r.name === 'Toru Hayashi').sub, 'Lead, Electrolyzer. Last active Oct 13.');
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
  t.eq('sub', pr.sub, 'Lead, Electrolyzer. Last active Oct 13. Jul 20 to Oct 11.');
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

/* ---- the time resolution (December 1): a board of its own, so the steps above stay by the day. The figures are the
   engine's over the resolution's rows (USG.rowsAt, tested by hand in test/usage_engine.js); the sample's own session
   (Toru in Execution from 3:30 PM, 50 minutes, still there at its now, 4:20) is worked out by hand here */
const r = new Sim(process.argv[2] || 'out/Usage-A.dc.html');
const RU = r.ns.USG, RD = r.c.D, rv = () => r.vals.sh;
const AT = RD.usage.at, OFF = -new Date(AT).getTimezoneOffset(), D0 = F.day(F.fromIso(TODAY));
const rhov = (q) => { r.fire(r.find(q, { handler: 'onMouseEnter' }), 'onMouseEnter'); return r; };
const rcells = (within) => r.all((el) => el.tag === 'span' && /\bus-c\b/.test(el.attrs.class || '') && el.on && el.on.onMouseEnter, { within: within });
const rrows = () => RU.rows(RD.usage.raw), rps = () => RU.people(RD.roster.users, ME, false);
const at = (id) => RU.rowsAt(id, rrows(), RU.slotRows(RD.usage.slots), OFF);
const plain = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'function' ? undefined : v)));
const rpage = (name) => { r.click(name, name === 'Settings' ? { within: 'Settings' } : { within: 'us-pages' }); return rv(); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], mlab = (ym) => MON[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
let OV0, PP0, AP0, PR0;
const lvl = (row) => row.strip.map((c) => Number(/l(\d)/.exec(c.cls)[1]));

r.step('time resolution: Settings offers five, Day first chosen; Day is the board as it was', () => {
  OV0 = plain(rpage('Overview').ov);
  r.eq('on the page', [r.all('People active each week', { tag: 'h2' }).length, r.all('Each week', { tag: 'th' }).length], [1, 1]);
  PP0 = plain(rpage('People').pp);
  r.eq('People\'s columns', [r.all('Active days, last 28', { tag: 'th' }).length, r.all('Apps, by days in them', { tag: 'th' }).length], [1, 1]);
  r.click('Open Toru Hayashi’s usage');
  PR0 = plain(rv().pr);
  rpage('Apps and features');
  r.click('~Execution', { within: 'us-apptabs' });
  AP0 = plain(rv().ap);
  r.eq('Day\'s Overview wording', [OV0.pplTitle, OV0.pplSub, OV0.hrsTitle, OV0.hrsSub, OV0.appsSub, OV0.eachCol, OV0.pbCls],
    ['People active each week', 'Twelve weeks. The dashed line is everyone counted.', 'Hours in the apps each week', 'Active minutes only. Hover a week for its figures.',
      'The same period. Each week is people active in the app, over twelve weeks.', 'Each week', 'us-pb']);
  r.eq('Day\'s People wording', [PP0.aria, PP0.activeCol, PP0.appsCol, PP0.legend.map((l) => l.t), PP0.legendAria],
    ['Everyone, last 28 days', 'Active days, last 28', 'Apps, by days in them', ['Not active', 'Under 15 min', '15 to 44 min', '45 to 89 min', '90 min or more'], 'Active minutes in a day']);
  r.eq('Day\'s Apps and features wording', [AP0.tabsSub, AP0.noTabsText, AP0.peopleCol, AP0.usesCol],
    ['Visits in the last 28 days, and by how many people', 'No tabs visited in the last 28 days.', 'People, 28 days', 'Uses, 28 days']);
  rpage('Settings');
  const sel = r.find('Time resolution', { tag: 'select' });
  r.eq('the choices', [sel.attrs.value, rv().st.res.opts.map((o) => o.label)], ['day', ['15 minutes', '30 minutes', 'Hour', 'Day', 'Month']]);
  r.eq('it can change', sel.attrs.disabled, false);
  r.expect('What the Overview, People, and Apps and features count in, each period ending with the last whole one. Finer than a day shows today; a person’s own page stays in days.');
  r.eq('no note by the day', rv().slots, '');
  r.clean('settings');
});

r.step('15 minutes: the last hour against the hour before, to the last whole quarter hour; the one in progress waits', () => {
  r.type('Time resolution', '15m');
  r.eq('saved', RD.usage.settings.resolution, '15m');
  r.ok(r.c.state.toasts.some((t) => t.text === 'Shown by the quarter hour now.'), 'and says so');
  const v = rpage('Overview').ov;
  /* by hand: 3:15 to 4:15 PM holds Toru's 3:30, 3:45 and 4:00, 15 minutes each, and his two saves; 4:15 isn't over */
  r.eq('the sub', v.sub, D0 + ', 3:15 PM to 4:15 PM, against ' + D0 + ', 2:15 PM to 3:15 PM. 7 people counted, you left out.');
  r.eq('the tiles, by hand', tileVals(v.tiles).slice(0, 4), ['1 of 7', '3', '45 min', '2']);
  const w = RU.windowOf('15m', 4, AT, OFF, TODAY), T = RU.totals(at('15m'), rps(), w.from, w.to), P = RU.totals(at('15m'), rps(), w.prevFrom, w.prevTo);
  r.eq('the tiles, by the engine', tileVals(v.tiles).slice(0, 4), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves)]);
  r.eq('the hour before', v.tiles.slice(0, 4).map((t) => t.sub.split(' the hour before')[0]), [String(P.people), String(P.activeDays), H(P.minutes), String(P.saves)]);
  r.eq('labels', v.tiles.map((t) => t.label), ['People active', 'Active quarter hours', 'Time in the apps', 'Changes saved', 'Regulars']);
  r.eq('one person: the median is his', v.tiles[2].sub, H(P.minutes) + ' the hour before; 45 min each at the median');
  r.eq('regulars and gone quiet: in days, as they were', [v.tiles[4], v.quiet, v.rels], [OV0.tiles[4], OV0.quiet, OV0.rels]);
  r.eq('the periods', rv().per.opts.map((o) => o.label + ':' + o.pressed), ['Last hour:true', 'Last 6 hours:false', 'Last 24 hours:false']);
  /* the charts: 96 quarter hours, the last one ending 4:15 PM */
  const ks = RU.lastKeys('15m', 96, AT, OFF, TODAY), ser = RU.series(at('15m'), rps(), ks);
  r.eq('96 bars, close together', [v.ppl.bars.length, v.hrs.bars.length, v.pbCls], [96, 96, 'us-pb us-dense']);
  r.eq('people each quarter hour', v.ppl.bars.map((b) => b.val), ser.map((x) => String(x.people)));
  r.eq('minutes each quarter hour', v.hrs.bars.map((b) => b.val), ser.map((x) => String(x.minutes)));
  r.eq('the last three, by hand', v.hrs.bars.slice(-3).map((b) => b.val), ['15', '15', '15']);
  r.eq('the last bar', v.ppl.bars[95].aria, 'Tue ' + D0 + ', 4 PM: 1 person active');
  r.eq('an axis label every four hours on the hour, midnight by its weekday', v.ppl.labels.map((l, i) => (l.t ? i + ':' + l.t : '')).filter(Boolean),
    ['15:8 PM', '31:Tue', '47:4 AM', '63:8 AM', '79:12 PM', '95:4 PM']);
  r.eq('titles', [v.pplTitle, v.pplSub, v.hrsTitle, v.hrsSub], ['People active each quarter hour', 'The last 24 hours. The dashed line is everyone counted.', 'Minutes in the apps each quarter hour', 'Active minutes only. Hover a quarter hour for its figures.']);
  r.eq('the chart\'s name', v.hrs.aria, 'Minutes in the apps each quarter hour, the last 24 hours');
  r.expect('People active each quarter hour').expect('Minutes in the apps each quarter hour').expect('The last 24 hours. The dashed line is everyone counted.');
  r.eq('both charts close together on the page', r.all((el) => /\bus-dense\b/.test(el.attrs.class || '')).length, 2);
  rhov('Tue ' + D0 + ', 4 PM: 1 person active');
  r.eq('a quarter hour hovered', [rv().ov.ppl.tip.title, rv().ov.ppl.tip.text], ['Tue ' + D0 + ', 4 PM', '1 person active, 15 min']);
  /* the apps over the hour, each one's people a quarter hour at a time */
  const apps = RU.apps(at('15m'), rps(), TODAY, w.from, w.to).slice().sort((a, b) => b.people - a.people || b.minutes - a.minutes || RU.APPS.indexOf(a.app) - RU.APPS.indexOf(b.app));
  r.eq('apps', v.apps.map((a) => a.name + ':' + a.people + ':' + a.time), apps.map((a) => a.name + ':' + a.people + ' of 7:' + H(a.minutes)));
  r.eq('Execution first, by hand', v.apps[0].name + ':' + v.apps[0].people + ':' + v.apps[0].time, 'Execution:1 of 7:45 min');
  r.eq('apps wording', [v.appsSub, v.eachCol], ['The same period. Each quarter hour is people active in the app, over the last 24 hours.', 'Each quarter hour']);
  r.eq('the column on the page', r.all('Each quarter hour', { tag: 'th' }).length, 1);
  r.clean('15m overview');
});

r.step('the sample counts nothing after its now: the quarter hour in progress holds at most the 5 minutes since 4:15', () => {
  const qAt = Math.floor(AT / 900000), qs = RU.slotRows(RD.usage.slots);
  r.eq('none later', qs.filter((x) => x.q > qAt).length, 0);
  const now = qs.filter((x) => x.q === qAt && x.kind === 'active');
  r.eq('Toru\'s hour from 3:30, counted to 4:20', now.map((x) => x.email + ':' + x.n), ['toru@celadyne.com:5']);
  /* today's day counts, as a page sends both: its quarter hours since midnight, added up */
  const q0 = Math.floor(new Date(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)) - 1, Number(TODAY.slice(8, 10))).getTime() / 900000), sum = {};
  qs.filter((x) => x.q >= q0).forEach((x) => { const k = [x.email, x.app, x.kind, x.key, x.tab, x.src, x.dev].join('|'); sum[k] = (sum[k] || 0) + x.n; });
  const day0 = {};
  rrows().filter((x) => x.day === TODAY).forEach((x) => { day0[[x.email, x.app, x.kind, x.key, x.tab, x.src, x.dev].join('|')] = x.n; });
  const sorted = (o) => Object.keys(o).sort().map((k) => k + '=' + o[k]);
  r.eq('today by the day: its quarter hours added up', sorted(day0), sorted(sum));
  r.ok(Object.keys(sum).length > 20 && qs.some((x) => x.q < q0), 'today\'s counts, and the days before by the quarter hour too');
});

r.step('15 minutes: the periods go to 6 and 24 hours', () => {
  r.click('Last 6 hours', { within: 'us-period' });
  const w = RU.windowOf('15m', 24, AT, OFF, TODAY), T = RU.totals(at('15m'), rps(), w.from, w.to);
  r.eq('6 hours', tileVals(rv().ov.tiles).slice(0, 4), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves)]);
  r.eq('against the 6 hours before', [rv().ov.sub.split('. ')[0], rv().ov.tiles[0].sub.replace(/^\d+ /, '')], [D0 + ', 10:15 AM to 4:15 PM, against ' + D0 + ', 4:15 AM to 10:15 AM', 'the 6 hours before']);
  r.click('Last 24 hours', { within: 'us-period' });
  const w2 = RU.windowOf('15m', 96, AT, OFF, TODAY);
  r.eq('24 hours', rv().ov.tiles[0].value, String(RU.totals(at('15m'), rps(), w2.from, w2.to).people));
  r.ok(rv().ov.tiles[0].sub.endsWith('the 24 hours before'), 'against the 24 hours before');
  const Dm1 = F.day(F.fromIso(RU.addDays(TODAY, -1))), Dm2 = F.day(F.fromIso(RU.addDays(TODAY, -2)));
  r.eq('a span over two days names both', rv().ov.sub.split('. ')[0], Dm1 + ', 4:15 PM to ' + D0 + ', 4:15 PM, against ' + Dm2 + ', 4:15 PM to ' + Dm1 + ', 4:15 PM');
  r.click('Last hour', { within: 'us-period' });
});

r.step('15 minutes: People over the last 6 hours, a cell a quarter hour', () => {
  const v = rpage('People').pp;
  const ks = RU.lastKeys('15m', 24, AT, OFF, TODAY), rs = at('15m');
  const want = rps().map((p) => ({ p: p, d: RU.personDays(rs, p.email, ks[0], ks[23]), st: RU.strip(rs, p.email, ks, '15m') }))
    .sort((a, b) => b.d.days - a.d.days || b.d.minutes - a.d.minutes || a.p.name.localeCompare(b.p.name));
  r.eq('everyone, by quarter hours active', v.rows.map((x) => x.name + ':' + x.days + ':' + x.time), want.map((x) => x.p.name + ':' + x.d.days + ':' + H(x.d.minutes)));
  r.eq('the strips', v.rows.map(lvl), want.map((x) => x.st.map((c) => c.level)));
  const toru = v.rows.find((x) => x.name === 'Toru Hayashi');
  r.eq('Toru\'s last three, by hand: whole quarter hours', lvl(toru).slice(-3), [4, 4, 4]);
  r.eq('a gap each hour', toru.strip.map((c, i) => (/ wk/.test(c.cls) ? i : -1)).filter((i) => i >= 0), [4, 8, 12, 16, 20]);
  r.eq('wording', [v.sub, v.aria, v.activeCol, v.appsCol, toru.stripAria],
    [D0 + ', 10:15 AM to 4:15 PM. ' + want.filter((x) => x.d.days >= 12).length + ' of ' + want.length + ' active in 12 quarter hours or more.', 'Everyone, last 6 hours', 'Active quarter hours, last 24', 'Apps, by quarter hours in them', 'Toru Hayashi, active in ' + toru.days + ' of the last 24 quarter hours']);
  r.eq('the legend in thirds of a quarter hour', [v.legend.map((l) => l.t), v.legendAria], [['Not active', 'Under 5 min', '5 to 9 min', '10 to 14 min', 'The whole quarter hour'], 'Active minutes in a quarter hour']);
  r.ok(r.has('Active quarter hours, last 24') && r.has('The whole quarter hour'), 'on the page');
  r.fire(rcells('us-p-toru@celadyne.com')[23], 'onMouseEnter');
  r.eq('his 4 PM hovered', [rv().pp.rows.find((x) => x.name === 'Toru Hayashi').tip.title, rv().pp.rows.find((x) => x.name === 'Toru Hayashi').tip.text], ['Tue ' + D0 + ', 4 PM', '15 min in Execution']);
  r.fire(rcells('us-p-toru@celadyne.com')[23], 'onMouseLeave');
  /* a reading Toru posts at 4:05 PM falls in the last quarter hour, 4 to 4:15 */
  const reads0 = toru.reads, ups = RD.portfolio.kpiUpdates;
  ups.push({ id: 'UPD-probe', kpiId: ups[0].kpiId, value: 1, timestamp: AT - 15 * 60000, note: '', by: 'toru@celadyne.com' });
  r.c.setState({ us_rev: (r.c.state.us_rev || 0) + 1 });
  r.render();
  r.eq('a reading at 4:05 counts in the 6 hours', rv().pp.rows.find((x) => x.name === 'Toru Hayashi').reads, String(Number(reads0) + 1));
  ups.pop();
  r.c.setState({ us_rev: (r.c.state.us_rev || 0) + 1 });
  r.render();
  r.clean('15m people');
});

r.step('15 minutes: one person stays twelve weeks of days', () => {
  r.click('Open Toru Hayashi’s usage');
  r.eq('Toru\'s page as it was by the day', plain(rv().pr), PR0);
  r.eq('no note there', rv().slots, '');
  r.click('All people');
});

r.step('15 minutes: Apps and features over the last 6 hours, with the last hour', () => {
  const v = rpage('Apps and features').ap;
  r.eq('Execution still chosen', v.app, 'exec');
  const rs = at('15m'), w = RU.windowOf('15m', 24, AT, OFF, TODAY), w1 = RU.windowOf('15m', 4, AT, OFF, TODAY);
  const a = RU.apps(rs, rps(), TODAY, w.from, w.to).find((x) => x.app === 'exec'), a1 = RU.apps(rs, rps(), TODAY, w1.from, w1.to).find((x) => x.app === 'exec');
  r.eq('tiles', tileVals(v.tiles).slice(0, 3), [a.people + ' of 7', H(a.minutes), String(a.saves)]);
  r.eq('subs', v.tiles.slice(0, 3).map((t) => t.sub), [a1.people + ' in the last hour', 'in the last 6 hours', 'in the last 6 hours']);
  r.eq('tabs', v.tabs.map((t) => t.name + ':' + t.visits), RU.tabs(rs, rps(), 'exec', w.from, w.to).map((t) => t.name + ':' + F.plural(t.visits, 'visit')));
  r.ok(v.tabs.some((t) => t.name === 'Stage-gates'), 'Toru\'s visit to Stage-gates at 3:30');
  const sh = RU.sheets(rrows().filter((x) => x.day >= RU.weeks(TODAY, 12)[0].start), rps(), 'exec', w.from, w.to, rs);
  r.eq('sheets: uses in the 6 hours, and twelve weeks', v.sheets.map((x) => x.name + ':' + x.uses + ':' + x.usesAll), sh.filter((x) => x.usesAll).map((x) => x.name + ':' + x.uses + ':' + x.usesAll));
  r.ok(sh.some((x) => x.key === 'gates.revise' && x.uses >= 1), 'his Revise plan at 3:30');
  r.eq('wording', [v.tabsSub, v.peopleCol, v.usesCol], ['Visits in the last 6 hours, and by how many people', 'People, last 6 hours', 'Uses, last 6 hours']);
  r.expect('Visits in the last 6 hours, and by how many people').expect('People, last 6 hours').expect('Uses, last 6 hours');
  r.eq('never used and what shipped: as they were', [v.never, v.pick && v.pick.first], [AP0.never, AP0.pick && AP0.pick.first]);
  r.clean('15m apps');
});

r.step('30 minutes: the last 2 hours to 4 PM; Toru\'s 4:00 waits for 4:30', () => {
  rpage('Settings');
  r.type('Time resolution', '30m');
  r.ok(r.c.state.toasts.some((t) => t.text === 'Shown by the half hour now.'), 'says so');
  const v = rpage('Overview').ov;
  r.eq('the sub', v.sub.split('. ')[0], D0 + ', 2 PM to 4 PM, against ' + D0 + ', 12 PM to 2 PM');
  r.eq('the tiles, by hand: his half hour from 3:30', tileVals(v.tiles).slice(0, 4), ['1 of 7', '1', '30 min', '2']);
  const w = RU.windowOf('30m', 4, AT, OFF, TODAY), T = RU.totals(at('30m'), rps(), w.from, w.to);
  r.eq('by the engine', tileVals(v.tiles).slice(0, 4), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves)]);
  r.eq('labels and periods', [v.tiles[1].label, rv().per.opts.map((o) => o.label)], ['Active half hours', ['Last 2 hours', 'Last 12 hours', 'Last 48 hours']]);
  const ser = RU.series(at('30m'), rps(), RU.lastKeys('30m', 96, AT, OFF, TODAY));
  r.eq('96 half hours', [v.ppl.bars.map((b) => b.val), v.pplSub], [ser.map((x) => String(x.people)), 'The last 48 hours. The dashed line is everyone counted.']);
  r.eq('the last bar', v.ppl.bars[95].aria, 'Tue ' + D0 + ', 3:30 PM: 1 person active');
  r.eq('a label every eight hours, midnight by its weekday', v.ppl.labels.map((l, i) => (l.t ? i + ':' + l.t : '')).filter(Boolean),
    ['0:4 PM', '16:Mon', '32:8 AM', '48:4 PM', '64:Tue', '80:8 AM']);
  const pp = rpage('People').pp;
  r.eq('People: the last 12 hours', [pp.sub.split('. ')[0], pp.activeCol, pp.legend.map((l) => l.t).slice(1)], [D0 + ', 4 AM to 4 PM', 'Active half hours, last 24', ['Under 10 min', '10 to 19 min', '20 to 29 min', 'The whole half hour']]);
  r.clean('30m');
});

r.step('Hour: the last 4 hours, hourly bars over 4 days with their weekdays', () => {
  rpage('Settings');
  r.type('Time resolution', '1h');
  r.ok(r.c.state.toasts.some((t) => t.text === 'Shown by the hour now.'), 'says so');
  const v = rpage('Overview').ov;
  r.eq('the sub', v.sub.split('. ')[0], D0 + ', 12 PM to 4 PM, against ' + D0 + ', 8 AM to 12 PM');
  const w = RU.windowOf('1h', 4, AT, OFF, TODAY), T = RU.totals(at('1h'), rps(), w.from, w.to), P = RU.totals(at('1h'), rps(), w.prevFrom, w.prevTo);
  r.eq('tiles', tileVals(v.tiles).slice(0, 4), [T.people + ' of ' + T.of, String(T.activeDays), H(T.minutes), String(T.saves)]);
  r.eq('the 4 hours before', v.tiles[0].sub, P.people + ' the 4 hours before');
  const ks = RU.lastKeys('1h', 96, AT, OFF, TODAY), ser = RU.series(at('1h'), rps(), ks);
  r.eq('96 hours', v.hrs.bars.map((b) => b.val), ser.map((x) => String(x.minutes)));
  r.eq('each midnight by its weekday', v.ppl.labels.map((l, i) => (l.t ? i + ':' + l.t : '')).filter(Boolean), ['8:Sat', '32:Sun', '56:Mon', '80:Tue']);
  r.eq('an hour', [v.hrsSub, v.pplSub, v.tiles[1].label], ['Active minutes only. Hover an hour for its figures.', 'The last 4 days. The dashed line is everyone counted.', 'Active hours']);
  r.eq('the hour of Toru\'s 3:30: half of it', ser[95].minutes >= 30, true);
  const ap = rpage('Apps and features').ap, rs1 = at('1h');
  const w4 = RU.windowOf('1h', 4, AT, OFF, TODAY), w24 = RU.windowOf('1h', 24, AT, OFF, TODAY);
  const a4 = RU.apps(rs1, rps(), TODAY, w4.from, w4.to).find((x) => x.app === 'exec'), a24 = RU.apps(rs1, rps(), TODAY, w24.from, w24.to).find((x) => x.app === 'exec');
  r.ok(a4.people !== a24.people, 'Execution: ' + a4.people + ' in 4 hours, ' + a24.people + ' in 24');
  r.eq('Apps and features: people in the last 24 hours, and in the last 4', [ap.tiles[0].value, ap.tiles[0].sub], [String(a24.people), a4.people + ' in the last 4 hours']);
  const pp = rpage('People').pp;
  r.eq('People: the last 24 hours', [pp.aria, pp.legend.map((l) => l.t).slice(1), pp.legendAria], ['Everyone, last 24 hours', ['Under 20 min', '20 to 39 min', '40 to 59 min', 'The whole hour'], 'Active minutes in an hour']);
  r.eq('from yesterday to today', pp.sub.split('. ')[0], F.day(F.fromIso(RU.addDays(TODAY, -1))) + ', 4 PM to ' + D0 + ', 4 PM');
  r.clean('hour');
});

r.step('Month: last month against the one before, to the last whole month; twelve months of bars', () => {
  rpage('Settings');
  r.type('Time resolution', 'month');
  r.ok(r.c.state.toasts.some((t) => t.text === 'Shown by the month now.'), 'says so');
  const v = rpage('Overview').ov;
  const m1 = RU.addMonths(TODAY.slice(0, 7), -1), m2 = RU.addMonths(TODAY.slice(0, 7), -2);
  r.eq('the sub', v.sub.split('. ')[0], mlab(m1) + ', against ' + mlab(m2));
  /* by the day's engine over the month's days: the same people and time */
  const last = RU.addDays(TODAY.slice(0, 7) + '-01', -1), Td = U.totals(rrows(), rps(), m1 + '-01', last);
  r.eq('the month as its days add up', tileVals(v.tiles).slice(0, 4), [Td.people + ' of ' + Td.of, String(Td.people), H(Td.minutes), String(Td.saves)]);
  r.eq('labels and periods', [v.tiles[1].label, rv().per.opts.map((o) => o.label)], ['Active months', ['Last month', 'Last 3 months', 'Last 6 months']]);
  const ks = RU.lastKeys('month', 12, AT, OFF, TODAY), ser = RU.series(at('month'), rps(), ks);
  r.eq('12 months, hours', [v.ppl.bars.length, v.hrs.bars.map((b) => b.val), v.pbCls], [12, ser.map((x) => String(Math.round(x.minutes / 6) / 10)), 'us-pb']);
  r.eq('the months by name, the last one before this month', [v.ppl.labels.map((l) => l.t)[11], ks[11]], [MON[Number(m1.slice(5, 7)) - 1], m1]);
  r.eq('titles', [v.pplTitle, v.pplSub, v.hrsTitle], ['People active each month', 'Twelve months. The dashed line is everyone counted.', 'Hours in the apps each month']);
  const first = RU.firstDays(rrows(), rps());
  r.eq('an app that began inside the twelve months says since when', v.apps.filter((a) => a.hasSince).map((a) => a.name + ':' + a.since).sort(),
    v.apps.filter((a) => { const k = RU.APPS.find((x) => RU.APP_NAME[x] === a.name); return first[k] && RU.monthOf(first[k]) > ks[0]; }).map((a) => { const k = RU.APPS.find((x) => RU.APP_NAME[x] === a.name); return a.name + ':Since ' + F.day(F.fromIso(first[k])); }).sort());
  const pp = rpage('People').pp;
  r.eq('People: twelve months', [pp.aria, pp.activeCol, pp.legend.map((l) => l.t).slice(1), pp.legendAria, pp.rows[0].strip.length], ['Everyone, last 12 months', 'Active months, last 12', ['Under 2 h', '2 to 7 h', '8 to 19 h', '20 h or more'], 'Active hours in a month', 12]);
  r.eq('a gap each quarter of the year', pp.rows[0].strip.map((c, i) => (/ wk/.test(c.cls) ? i : -1)).filter((i) => i >= 0), [3, 6, 9]);
  const mrs = at('month'), mps = rps().map((p) => ({ p: p, d: RU.personDays(mrs, p.email, ks[0], ks[11]) }));
  r.eq('People\'s sub', pp.sub, mlab(ks[0]) + ' to ' + mlab(ks[11]) + '. ' + mps.filter((x) => x.d.days >= 6).length + ' of ' + mps.length + ' active in 6 months or more.');
  const work = RU.work(RD, ks[0] + '-01', RU.addDays(RU.addMonths(ks[11], 1) + '-01', -1));
  r.eq('readings over the twelve months, from the first day of the first to the last of the last', pp.rows.map((x) => x.name + ':' + x.reads), pp.rows.map((x) => { const p = rps().find((y) => y.name === x.name); return x.name + ':' + ((work[p.email] || {}).readings || 0); }));
  r.ok(pp.rows.some((x) => Number(x.reads) > 0), 'someone posted readings');
  const ap = rpage('Apps and features').ap;
  r.eq('Apps and features: the last 12 months, with the last month', [ap.tiles[0].sub.replace(/^\d+ /, ''), ap.tiles[1].sub, ap.peopleCol], ['in the last month', 'in the last 12 months', 'People, last 12 months']);
  r.clean('month');
});

r.step('no quarter hours yet (a broker or pages from before December 1): a note, and Day and Month as they were', () => {
  const kept = RD.usage.slots;
  RD.usage.slots = { cols: kept.cols, rows: [] };
  RD.usage.qrows = null;
  r.c.setState({ us_rev: (r.c.state.us_rev || 0) + 1 });
  r.render();
  r.eq('by the month: no note', rv().slots, '');
  rpage('Settings');
  r.type('Time resolution', '15m');
  rpage('Overview');
  r.eq('the note', rv().slots, 'Nothing counted by the quarter hour yet. Pages and a broker from December 1 on count by the quarter hour; Day and Month show what came before.');
  r.expect('Nothing counted by the quarter hour yet.');
  r.eq('and nothing counted', tileVals(rv().ov.tiles).slice(0, 4), ['0 of 7', '0', '0 min', '0']);
  rpage('Apps and features');
  r.ok(!!rv().slots, 'on Apps and features too');
  rpage('People');
  r.ok(!!rv().slots, 'and People');
  r.click('Open Toru Hayashi’s usage');
  r.eq('not on a person\'s page', [rv().slots, plain(rv().pr)], ['', PR0]);
  r.click('All people');
  rpage('Overview');
  RD.usage.slots = kept;
  RD.usage.qrows = null;
  r.c.setState({ us_rev: (r.c.state.us_rev || 0) + 1 });
  r.render();
  r.eq('back, still at 15 minutes: no note, and the last hour again', [rv().slots, tileVals(rv().ov.tiles).slice(0, 4)], ['', ['1 of 7', '3', '45 min', '2']]);
});

r.step('back to Day: every page as it was', () => {
  rpage('Settings');
  r.type('Time resolution', 'day');
  r.ok(r.c.state.toasts.some((t) => t.text === 'Shown by the day now.'), 'says so');
  r.eq('Overview', plain(rpage('Overview').ov), OV0);
  r.eq('People', plain(rpage('People').pp), PP0);
  rpage('Apps and features');
  r.eq('Apps and features', plain(rv().ap), AP0);
  r.clean('day again');
});

s.step('dark theme: the heat ramp has its own steps', () => {
  s.c.setState({ theme: 'dark' });
  s.render();
  s.eq('theme', s.vals.theme, 'dark');
  s.clean('dark');
});

done();

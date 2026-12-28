/* The nightly backups on Planning's pages (December 22; mods/bak, claude/nightly-backups.md), by real clicks, on the
   sample's own nights (BAK.sim): Settings' section, the list, one backup, what would change, putting documents back and
   undoing that, Back up now, who sees any of it, and how it says that something is wrong.
     node test/sc_backups.js out/Plan-A.dc.html
   The comparison in words is test/saving.js §11; the page against a broker's answers, sc_plan_live.js; the broker,
   backup_broker.test.py at the repo's root; all of it together, live/e2e.js. */
const { Sim, done, textOf } = require('./dc');
const file = process.argv[2] || 'out/Plan-A.dc.html';
let s = new Sim(file);
const { F, BAK, MERGE } = s.ns, J = (x) => JSON.parse(JSON.stringify(x));
const CTO = 'corey@celadyne.com', CEO = 'dana@celadyne.com', LEAD = 'toru@celadyne.com', EL = 'EXEC-DIV-EL';
const K = (k) => (e) => e.attrs['data-k'] === k, one = (k) => s.all(K(k))[0] || null, T = (k) => { const e = typeof k === 'string' ? one(k) : k; return e ? textOf(e).replace(/\s+/g, ' ').trim() : null; };
const toast = () => (s.c.state.toasts || []).map((t) => t.kind + ': ' + t.text).slice(-1)[0] || '';
const rows = () => s.all((e) => / bak-r /.test(' ' + (e.attrs.class || '') + ' ')), docs = () => s.all((e) => / bak-doc /.test(' ' + (e.attrs.class || '') + ' '));
const box = (name) => s.all((e) => e.tag === 'input' && e.on.onChange, { within: 'bakd-' + name })[0];
const tick = (name) => { const e = box(name); s.fire(e, 'onChange', { target: { checked: !e.attrs.checked } }); };
const btn = (k, o) => s.all('key:' + k, o)[0] || null, off = (k, o) => { const b = btn(k, o); return !b || !!b.attrs.disabled; };
const sure = (on) => s.check((e) => e.tag === 'input' && / cb /.test(' ' + (e.attrs.class || '') + ' ') && e.parent && / bak-sure /.test(' ' + (e.parent.attrs.class || '') + ' '), on !== false);
const lines = (k) => s.all((e) => e.tag === 'li', { within: k }).map((e) => textOf(e).replace(/\s+/g, ' ').trim());
function open(o) {
  o = o || {};
  s = new Sim(file);
  if (o.me) s.c.setViewer(o.me);
  if (o.ro) s.c.setState({ ro: true });
  if (o.fix) o.fix(s.c, s.c._bakSim);
  s.render();
  s.click('Settings');
  return s;
}
function list(o) { open(o); s.click('key:bak.open', { within: 'bak-settings' }); return s; }
/* the backup from n nights ago (0 is last night's) */
function copy(n, o) { list(o); const id = F.iso(s.c.today() - n); s.click('key:bak.openCopy', { within: 'bak-' + id }); return s; }

/* ================================================================ 1. Settings */
s.step('Settings, for the CTO and the CEO', () => {
  [CTO, CEO].forEach((me) => {
    open({ me: me });
    const t = T('bak-settings');
    s.ok(/^Backups Last night’s backup is in: Oct 13, \d{1,2}:04 [AP]M\. Every document is copied each night at \d{1,2}:00 [AP]M, and kept 30 nights, then one a month for a year\. See backups Back up now Only Corey Staller and Dana Whitcomb see this\.$/.test(t), F.name(me) + ' reads how it stands: ' + t);
    s.ok(s.all((e) => / t-ok /.test(' ' + (e.attrs.class || '') + ' '), { within: 'bak-settings' }).length === 1 && !off('bak.open') && !off('bak.take'), 'in green, with both buttons');
    s.eq('and the Overview says nothing', T('bak-warn'), null);
  });
  s.clean('Settings');
});
s.step('nobody else', () => {
  [LEAD, 'maya@celadyne.com', ''].forEach((me) => {
    s = new Sim(file); if (me) s.c.setViewer(me); else s.c.setViewer('');
    s.render(); s.click('Settings');
    s.eq((me || 'signed out') + ': no Backups in Settings', [T('bak-settings'), btn('bak.open')], [null, null]);
    BAK.open(s.c); s.render();
    s.ok(!s.c.sheet() || s.c.sheet().kind !== 'bak.list', 'nor by asking for the list itself');
    s.c.setState({ sheets: [{ kind: 'bak.list', data: {}, d: {}, d0: '{}', err: '' }] }); s.render();
    s.eq('nor anything in it', [T('bak-list'), rows().length], [null, 0]);
  });
});

/* ================================================================ 2. the list */
s.step('the list', () => {
  list({ me: CTO });
  s.eq('it opens over Settings', s.c.state.sheets.map((x) => x.kind), ['shell.settings', 'bak.list']);
  s.eq('ten to start with', [rows().length, T('bak-months'), T(s.find('key:bak.all'))], [10, null, 'Show all 33']);
  const said = rows().map((e) => textOf(s.all((x) => / bak-what /.test(' ' + (x.attrs.class || '') + ' '), { within: e.attrs['data-k'] })[0]).trim());
  s.eq('what had changed in each', said.slice(0, 7), ['Changed since the one before: Electrolyzer’s Execution document and the orders.', 'Changed since the one before: the plan.', 'Changed since the one before: Electrolyzer’s Execution document.',
    'Nothing changed since the one before.', 'Changed since the one before: the plan.', 'Nothing changed since the one before.', 'Nothing changed since the one before.']);
  s.ok(/^Tue, Oct 13 \d{1,2}:04 [AP]M /.test(T(rows()[0])) && /^Mon, Oct 12 /.test(T(rows()[1])), 'newest first, by day and time');
  s.eq('each opens and downloads by its own name', s.all('key:bak.openCopy').slice(0, 2).map((e) => e.attrs['aria-label'].replace(/, \d.*$/, '')).concat(s.all('key:bak.file').slice(0, 1).map((e) => e.attrs['aria-label'].replace(/, \d.*$/, ''))), ['Open the backup from Tue, Oct 13', 'Open the backup from Mon, Oct 12', 'Download the backup from Tue, Oct 13']);
  s.click('key:bak.all');
  s.eq('all of them, in two groups', [rows().length, s.all((e) => / bak-r /.test(' ' + (e.attrs.class || '') + ' '), { within: 'bak-nights' }).length, s.all((e) => / bak-r /.test(' ' + (e.attrs.class || '') + ' '), { within: 'bak-months' }).length, btn('bak.all')], [33, 30, 3, null]);
  s.eq('the oldest says so', /The oldest there is\./.test(T(rows()[32])), true);
  s.ok(/^Tue, Sep 1 |^Sat, Aug 1 |^Wed, Jul 1 /.test(T(rows()[30])), 'a month’s is its first: ' + T(rows()[30]));
  s.click('key:bak.file', { within: rows()[0].attrs['data-k'] });
  s.eq('no file to give here', toast(), 'info: On the live page this downloads the backup, as a .zip file.');
  s.clean('the list');
  s.click('key:ui.back');
  s.eq('Back is Settings', s.c.sheet().kind, 'shell.settings');
});
s.step('a night that can’t be read', () => {
  list({ me: CTO });
  const L = BAK.s(s.c).list.d; L.copies[1] = { id: L.copies[1].id, kind: 'night', at: L.copies[1].at, broken: true };
  s.render();
  s.eq('says so, and doesn’t open', [/This one can’t be read\./.test(T(rows()[1])), s.all('key:bak.openCopy', { within: rows()[1].attrs['data-k'] }).length, s.all('key:bak.file', { within: rows()[1].attrs['data-k'] }).length], [true, 0, 0]);
  s.ok(/Changed since the one before: the plan, Electrolyzer’s Execution document and the orders\./.test(T(rows()[0])), 'and the one after it is held to the last that can: ' + T(rows()[0]));
  const how = () => textOf(s.all((e) => e.attrs.role === 'status', { within: 'bak-list' })[0]).trim();
  L.copies[0] = Object.assign({}, L.copies[1], { id: L.copies[0].id, at: L.copies[0].at }); s.render();
  s.eq('last night’s own', how(), 'Last night’s backup can’t be read. The newest that can is from Oct 11.');
  L.copies.splice(1); s.render();
  s.eq('with nothing else', how(), 'Last night’s backup can’t be read. There’s no other.');
  s.click('key:ui.close');
  s.ok(/^Last night’s backup can’t be read\. There’s no other\. See backups Dismiss$/.test(T('bak-warn')), 'and the Overview says so');
});

/* ================================================================ 3. one backup */
s.step('what has changed since', () => {
  copy(4, { me: CTO });
  s.ok(/^Backup from Fri, Oct 9, \d{1,2}:04 [AP]M$/.test(textOf(s.all('h2').concat(s.all((e) => e.tag === 'h2')).find((e) => /Backup from/.test(textOf(e)))).trim()), 'it names its night');
  s.eq('the documents that have, by the names people know', docs().map((e) => e.attrs['aria-label']), ['The plan', 'Electrolyzer in Execution', 'The orders']);
  s.eq('and the ones that haven’t', T('bak-same'), 'The same as now: Fuel Cell’s Execution document, Business Development’s Sales document, Partnerships’ Sales document, Fuel Cell’s Product spec document and Electrolyzer’s Product spec document.');
  s.ok(docs().every((e) => /As saved Oct \d+, \d{1,2}:\d\d [AP]M$/.test(T(e))), 'each with when that version was saved');
  s.eq('nothing to restore until one is ticked', [btn('bak.restore'), T('bak-together')], [null, null]);
  s.clean('a backup');

  tick('portfolio');
  s.eq('ticked, it says what would change', T('bakd-sum-portfolio'), '1 thing goes back to how it was and 1 is removed.');
  s.eq('what goes back to how it was', lines('portfolio-was'), ['“Pilot line ready for customer audit”: planned date from Dec 11 to Dec 4']);
  s.eq('what goes', lines('portfolio-gone'), ['Objective “Build the Q1 hydrogen-hub pipeline”']);
  s.eq('and nothing comes back', one('portfolio-back'), null);
  s.eq('the others changed too', T('bak-together'), 'Also changed since: Electrolyzer’s Execution document and the orders. Closing a quarter, and some order steps, save several documents at once. To undo one of those, put back every document it changed.');
  tick(EL);
  s.eq('Execution’s', [T('bakd-sum-' + EL), lines(EL + '-was'), lines(EL + '-back'), lines(EL + '-gone')], ['2 things go back to how they were, 1 comes back and 1 is removed.',
    ['KR2: progress from 84% to 71% In “Qualify the 10-cell short stack for durability testing”', '“Porous transport layer”: column from “Released” to “Spec drafted” In “Lock Tera 25-30-R5 components”'],
    ['Stage-gate “Vendor audit” In “Qualify the 10-cell short stack for durability testing”'], ['Problem “Seal creep at 80 °C lets hydrogen into the oxygen loop” In “Qualify the 10-cell short stack for durability testing”']]);
  tick('orders');
  s.eq('the orders', [T('bakd-sum-orders'), lines('orders-gone'), T('bak-together')], ['1 is removed.', ['Order PO-1043'], null]);
  s.clean('all ticked');
});
s.step('the box, and the button', () => {
  copy(4, { me: CTO }); tick('portfolio');
  s.eq('its name says what it does', [T(btn('bak.restore')), off('bak.restore'), btn('bak.restore').attrs['data-off']], ['Restore the plan', true, 'Tick the box beside it first.']);
  s.expect('Everything saved in it since then is replaced, for everyone');
  sure(); s.eq('open once the box is ticked', off('bak.restore'), false);
  tick(EL); s.eq('another document closes it again', [T(btn('bak.restore')), off('bak.restore'), s.see('Everything saved in these since then is replaced, for everyone')], ['Restore 2 documents', true, true]);
  sure(); sure(false); s.eq('and so does unticking it', off('bak.restore'), true);
  tick(EL); tick('portfolio'); s.eq('nothing ticked: no button', btn('bak.restore'), null);
  const before = JSON.stringify(s.c.D.portfolio);
  s.click('key:ui.back'); s.click('key:ui.close');
  s.eq('looking changed nothing', [JSON.stringify(s.c.D.portfolio) === before, s.c.state.sheets.length], [true, 0]);
});
s.step('more than eight things', () => {
  copy(4, { me: CTO });
  s.c.mutate((D) => { D.portfolio.milestones.forEach((m) => { m.name += ' (later)'; }); D.portfolio.objectives.forEach((o) => { o.statement += ' (later)'; }); }, { quiet: true });
  const n = s.c.D.portfolio.milestones.length + s.c.D.portfolio.objectives.length;
  s.render(); tick('portfolio');
  const shown = () => ['-was', '-back', '-gone'].reduce((k, x) => k + lines('portfolio' + x).length, 0);
  s.eq('eight, and how many more', [shown(), T(btn('bak.more')), T('bakd-sum-portfolio')], [8, 'Show ' + (n - 8) + ' more', n - 1 + ' things go back to how they were and 1 is removed.']);
  s.click('key:bak.more');
  s.eq('then all of them', [shown(), btn('bak.more')], [n, null]);
});
s.step('plan history and locks go back too, and it says so', () => {
  copy(4, { me: CTO });
  const O = 'OBJ-EL-2026Q4-01', O2 = 'OBJ-EL-2026Q4-02', act = (o, a, i) => ({ id: 'PL-' + i, objectiveId: o, act: a, day: s.c.today(), by: CTO, reason: 'x' });
  s.c.mutate((D) => { D.portfolio.planLockLog = [act(O, 'locked', 1), act(O2, 'locked', 2), act(O, 'unlocked', 3)]; const d = D.docs[EL]; d.planVersions = (d.planVersions || []).concat([1, 2].map((v) => ({ id: 'PV-new-' + v, objectiveId: O, v: 90 + v, at: 'x', by: CTO }))); }, { quiet: true });
  s.render(); tick('portfolio'); tick(EL);
  s.eq('the locks', lines('portfolio-gone').slice(0, 2), ['The locks on 2 plans', 'The unlocking of its plan Objective “Qualify the 10-cell short stack for durability testing”']);
  s.eq('the versions', lines(EL + '-gone').slice(-1), ['2 versions in its plan history Objective “Qualify the 10-cell short stack for durability testing”']);
  s.clean('plan history');
});
s.step('a backup with nothing to put back', () => {
  copy(0, { me: CTO });
  s.eq('everything is the same', [docs().length, /^Everything is the same as now: the plan, /.test(T('bak-same')), btn('bak.restore')], [0, true, null]);
});

/* ================================================================ 4. putting back, and undoing it */
s.step('the plan goes back, and comes back', () => {
  copy(5, { me: CTO });
  const C = s.c, now = J(C.D.portfolio), then = J(BAK.sim.doc(C._bakSim, C._bakSim.copies.find((x) => x.id === F.iso(C.today() - 5)), 'portfolio')), el = JSON.stringify(C.D.docs[EL]), od = JSON.stringify(C.D.orders), v = C.D.version;
  tick('portfolio');
  s.eq('an initiative deleted since comes back', lines('portfolio-back'), ['Initiative “Second-source ionomer”']);
  sure(); s.click('key:bak.restore');
  s.ok(MERGE.same(C.D.portfolio, then) && !MERGE.same(C.D.portfolio, now), 'the plan is as it was');
  s.eq('nothing else is touched', [JSON.stringify(C.D.docs[EL]) === el, JSON.stringify(C.D.orders) === od, C.D.version > v], [true, true, true]);
  s.eq('it says so', toast(), 'ok: The plan is back as of Oct 8. What was replaced is kept as a backup too.');
  s.eq('and the list is on top again', [C.sheet().kind, C.state.sheets.length, rows().length], ['bak.list', 2, 10]);
  const top = T(rows()[0]);
  s.ok(/^Tue, Oct 13 10:00 AM Before Corey Staller restored the plan Nothing changed since the one before\./.test(top.replace(/\d{1,2}:00 [AP]M/, '10:00 AM')), 'what was replaced is the newest backup: ' + top);
  s.click('key:bak.openCopy', { within: rows()[0].attrs['data-k'] });
  s.eq('it holds the plan as it stood', docs().map((e) => e.attrs['aria-label']), ['The plan']);
  s.eq('nothing carried over from the last one', [box('portfolio').attrs.checked, btn('bak.restore')], [false, null]);
  tick('portfolio'); sure(); s.click('key:bak.restore');
  s.ok(MERGE.same(C.D.portfolio, now), 'and puts it back');
  s.ok(/Before Corey Staller restored the plan Changed since the one before: the plan\./.test(T(rows()[0])), 'with a backup of its own: ' + T(rows()[0]));
  s.clean('after both');
});
s.step('several documents at once', () => {
  copy(4, { me: CEO });
  const C = s.c, at = C._bakSim.copies.find((x) => x.id === F.iso(C.today() - 4)), want = ['portfolio', EL, 'orders'].map((n) => J(BAK.sim.doc(C._bakSim, at, n)));
  tick('orders'); tick('portfolio'); tick(EL); sure();
  s.eq('by how many', T(btn('bak.restore')), 'Restore 3 documents');
  s.click('key:bak.restore');
  s.ok(MERGE.same([C.D.portfolio, C.D.docs[EL], C.D.orders], want), 'all three are as they were');
  s.eq('named in the apps’ order', toast(), 'ok: The plan, Electrolyzer’s Execution document and the orders are back as of Oct 9. What was replaced is kept as a backup too.');
  s.ok(/Before Dana Whitcomb restored the plan, Electrolyzer’s Execution document and the orders/.test(T(rows()[0])), 'and by whom: ' + T(rows()[0]));
});
s.step('someone saves it while it’s being looked at', () => {
  copy(4, { me: CTO }); tick('portfolio'); sure();
  const C = s.c; C.mutate((D) => { D.portfolio.objectives[0].statement = 'Reworded just now'; }, { quiet: true }); s.render();
  const now = JSON.stringify(C.D.portfolio), n = C._bakSim.copies.length;
  s.click('key:bak.restore');
  s.eq('nothing goes back', [JSON.stringify(C.D.portfolio) === now, C._bakSim.copies.length, C.sheet().kind], [true, n, 'bak.copy']);
  s.expect('Someone saved the plan while you were looking, so nothing was put back. What would change is worked out again.');
  s.eq('their change is in what would change now', lines('portfolio-was').filter((t) => /Reworded just now/.test(t)).length, 1);
  s.eq('and the box is to tick again', off('bak.restore'), true);
  tick('orders'); s.eq('ticking another clears the message', [s.see('while you were looking'), T(btn('bak.restore'))], [false, 'Restore 2 documents']); tick('orders');
  sure(); s.click('key:bak.restore');
  s.ok(!/Reworded/.test(JSON.stringify(C.D.portfolio)) && C.sheet().kind === 'bak.list', 'then it goes');
  s.eq('the message goes with it', s.see('while you were looking'), false);
});

/* ================================================================ 5. Back up now */
s.step('Back up now', () => {
  open({ me: CTO });
  s.click('key:bak.take', { within: 'bak-settings' });
  s.eq('nothing new: none is taken', [toast(), s.c._bakSim.copies.length], ['info: Nothing has changed since the newest backup, so there’s nothing to add.', 33]);
  s.c.mutate((D) => { D.portfolio.objectives[0].statement = 'Reworded'; }, { quiet: true }); s.render();
  s.click('key:bak.open', { within: 'bak-settings' }); s.click('key:bak.take');
  s.eq('a change since: one is', [toast(), s.c._bakSim.copies.length, rows().length], ['ok: Backed up. It’s the newest in the list.', 34, 10]);
  s.ok(/Asked for by Corey Staller Changed since the one before: the plan\./.test(T(rows()[0])), 'at the top, by whom: ' + T(rows()[0]));
  s.eq('last night’s still stands', /^Last night’s backup is in: Oct 13/.test(textOf(s.all((e) => e.attrs.role === 'status', { within: 'bak-list' })[0]).trim()), true);
  s.click('key:bak.openCopy', { within: rows()[0].attrs['data-k'] });
  s.eq('and it is as things stand', docs().length, 0);
});

/* ================================================================ 6. when something is wrong */
s.step('a night that failed', () => {
  const fix = (C, S) => { S.fail = 'JSONBin answered 500'; C._bak = null; };
  open({ me: CTO, fix: fix });
  s.ok(/^Backups Last night’s backup failed: JSONBin answered 500\. Tried 3 times\. The next try is at \d{1,2}:\d\d [AP]M\. Every document/.test(T('bak-settings')), 'Settings says why, and when it tries again: ' + T('bak-settings'));
  s.click('key:ui.close');
  s.ok(/^Last night’s backup failed: JSONBin answered 500\. Tried 3 times\. The next try is at \d{1,2}:\d\d [AP]M\. See backups Dismiss$/.test(T('bak-warn')), 'and so does the Overview: ' + T('bak-warn'));
  s.click('key:bak.open', { within: 'bak-warn' });
  s.eq('See backups opens the list', [s.c.sheet().kind, rows().length, /^Mon, Oct 12/.test(T(rows()[0]))], ['bak.list', 10, true]);
  s.click('key:ui.close'); s.click('key:ui.dismiss', { within: 'bak-warn' });
  s.eq('Dismiss hides it', T('bak-warn'), null);
  s.clean('a night that failed');
});
/* the page with the list as fix leaves it: on the Overview, or in Settings (which reads it afresh as it opens) */
const held = (fix, settings) => { s = new Sim(file); if (settings) s.click('Settings'); const d = BAK.sim.list(s.c); fix(d); s.c._bak = { list: { st: 'ok', d: d }, copy: null, docs: {}, busy: '', seq: 0 }; s.render(); return T(settings ? 'bak-settings' : 'bak-warn'); };
s.step('once isn’t worth a word on the Overview', () => {
  const tries = (n) => (d) => { d.night.kept = false; d.copies.splice(0, 1); d.failed = { tries: n, why: 'JSONBin answered 500', at: 0, again: s.c.now() / 1000 + 600 }; };
  s.eq('one try', held(tries(1)), null);
  s.ok(/Tried 2 times\./.test(held(tries(2)) || ''), 'two');
  s.ok(/Tried once\. The next try/.test(held(tries(1), true)), 'Settings says it from the first');
  s.ok(/Tried once\./.test(held((d) => { tries(1)(d); d.copies.splice(0, 1); }) || ''), 'and the Overview does too once two days have none');
});
s.step('no volume, and none that lasts', () => {
  s = new Sim(file); s.c._bakSim.off = 'off'; s.c._bak = null; const C = s.c;
  C._bak = { list: { st: '', d: null }, copy: null, docs: {}, busy: '', seq: 0 }; BAK.check(C); s.render();
  s.eq('off: the Overview says it, and what to do', T('bak-warn'), 'Backups are off: this broker has no volume to keep them on. In Railway, attach a volume to the broker with the mount path /data, then deploy it again. See backups Dismiss');
  s.click('Settings');
  s.eq('Settings too, with nothing to press', [/^Backups Backups are off: this broker has no volume to keep them on\. In Railway, attach a volume/.test(T('bak-settings')), btn('bak.take', { within: 'bak-settings' }), btn('bak.open', { within: 'bak-settings' })], [true, null, null]);
  s.click('key:ui.close'); s.click('key:bak.open', { within: 'bak-warn' });
  s.eq('and the list, empty', [rows().length, /Backups are off/.test(T('bak-list')), btn('bak.take')], [0, true, null]);
  s = new Sim(file); s.c._bakSim.off = 'volume'; s.c._bak = null; s.render();
  s.ok(/^These backups aren’t on a volume, so the broker’s next deploy deletes them\. In Railway, attach a volume/.test(T('bak-warn')), 'not on a volume: ' + T('bak-warn'));
});
s.step('late', () => {
  const late = (n) => (d) => { d.night.kept = false; d.copies.splice(0, n); };
  s.eq('a night that isn’t in yet: not on the Overview', held(late(1)), null);
  s.ok(/^Backups Last night’s backup isn’t in yet\. The newest is from Oct 12\. Every/.test(held(late(1), true)), 'in Settings: ' + T('bak-settings'));
  s.ok(/^Last night’s backup isn’t in yet\. The newest is from Oct 11\. See backups Dismiss$/.test(held(late(2)) || ''), 'two days without one is');
  s.eq('none at all yet: no alarm', held(late(99)), null);
  s.ok(/^Backups The first backup is on its way, a few minutes after the broker starts\./.test(held(late(99), true)), 'and Settings says it’s on its way');
  s.click('key:bak.open'); s.c._bak.list.d.copies = []; s.c._bak.list.d.night.kept = false; s.render();
  s.ok(rows().length === 0 && s.see('No backups yet.'), 'and the list is empty');
});
s.step('presenting, and only looking', () => {
  s = new Sim(file); s.c._bakSim.fail = 'JSONBin answered 500'; s.c._bak = null; s.c.setState({ present: true }); s.render();
  s.eq('a presentation shows no warning', T('bak-warn'), null);
  copy(4, { me: CTO, ro: true }); tick('portfolio');
  s.eq('the read-only view compares, and changes nothing', [T('bakd-sum-portfolio'), off('bak.restore'), btn('bak.restore').attrs['data-off']], ['1 thing goes back to how it was and 1 is removed.', true, 'This view is read-only.']);
  const C = s.c; C.D.portfolio.objectives[0].statement = 'Changed since'; C.D.version++; const now = JSON.stringify(C.D.portfolio); C.setState({ bak_sure: true }); s.render(); s.eq('off even with the box ticked', off('bak.restore'), true); BAK.restore(C); BAK.take(C); s.render();
  s.eq('not even when asked straight', [JSON.stringify(C.D.portfolio) === now, C._bakSim.copies.length], [true, 33]);
  s.click('key:ui.back'); s.eq('Back up now is off there', off('bak.take'), true);
});

/* ================================================================ 11. how much room the documents have (December 27; E-1) */
const sizes = () => s.all((e) => e.attrs.class === 'bak-size', { within: 'bak-sizes' }).map((e) => [e.attrs['data-k'], textOf(e).replace(/\s+/g, ' ').trim()]);
const KB = (n) => Math.ceil(n / 1000);
/* Settings with the broker's answer as fix leaves it */
const room = (fix, me) => { open({ me: me }); const d = J(s.c._bak.room.d); if (fix) fix(d); s.c._bak.room = { st: 'ok', d: d }; s.c.bump(); s.render(); return T('bak-room'); };
const at = (d, name) => d.docs.find((x) => x.name === name);
s.step('Settings’ Storage, for the CTO and the CEO', () => {
  for (const me of [CTO, CEO]) {
    open({ me: me });
    const D = s.c.D;
    s.ok(/^Storage Every document has room\. The largest, .+’s? (Execution|Sales) document, takes \d+ KB of 1,000 KB\. JSONBin takes at most 1,000 KB for each document\. One that would need 700 KB or more is stored compressed, several times smaller\. Show each document$/.test(T('bak-room')), T('bak-room'));
    s.eq('one line, in green, and each document only when asked', [s.all((e) => / bak-st /.test(' ' + (e.attrs.class || '') + ' '), { within: 'bak-room' }).map((e) => e.attrs.class), one('bak-sizes')], [['st bak-st t-ok'], null]);
    s.click('key:bak.sizes');
    const rows = sizes(), n = 2 + Object.keys(D.docs).length + Object.keys(D.spec).length;
    s.eq('every document, the largest first', [rows.length, rows.map((r) => +/([\d,]+) KB$/.exec(r[1])[1].replace(',', '')).every((v, i, a) => !i || a[i - 1] >= v)], [n, true]);
    s.eq('the plan by its size', rows.find((r) => r[0] === 'bakr-portfolio')[1], 'The plan ' + KB(JSON.stringify(D.portfolio).length) + ' KB');
    s.eq('the line names the largest', T('bak-room').indexOf(', takes ' + /([\d,]+ KB)$/.exec(rows[0][1])[1] + ' of 1,000 KB.') > 0, true);
    s.eq('and the button hides them again', [T('bak-room').indexOf('Hide each document') > 0, (s.click('key:bak.sizes'), one('bak-sizes'))], [true, null]);
  }
  for (const me of [LEAD, '']) { s = new Sim(file); s.c.setViewer(me); s.render(); s.click('Settings'); BAK.measure(s.c); s.render(); s.eq((me || 'signed out') + ': no Storage', [one('bak-room'), (s.c._bak || {}).room], [null, undefined]); }
});
s.step('a document that gets large, and one storage turned away', () => {
  const tone = () => s.all((e) => / bak-st /.test(' ' + (e.attrs.class || '') + ' '), { within: 'bak-room' })[0].attrs.class;
  const big = (n, plain) => (d) => { const x = at(d, EL); x.bytes = n; x.plain = plain || n; };
  s.ok(/^Storage Every document has room\. The largest, Electrolyzer’s Execution document, takes 700 KB of 1,000 KB\./.test(room(big(699999))), '1 byte under 70%: ' + T('bak-room'));
  s.eq('from 70%: a warning, with what to do', [room(big(700000)), tone()],
    ['Storage Electrolyzer’s Execution document takes 700 KB of the 1,000 KB storage has for each document, even compressed. Past that, no change in it could be saved. Deleting logic trees and boards nobody needs any more makes the most room. JSONBin takes at most 1,000 KB for each document. One that would need 700 KB or more is stored compressed, several times smaller. Show each document', 'st bak-st t-warn']);
  room(big(899999)); s.eq('until 90%', tone(), 'st bak-st t-warn'); room(big(900000)); s.eq('from 90%: in red', tone(), 'st bak-st t-bad');
  room((d) => { at(d, 'orders').bytes = at(d, 'orders').plain = 750000; }); s.ok(/^Storage The orders take 750 KB of the/.test(T('bak-room')), 'the orders take: ' + T('bak-room').slice(0, 60));
  /* compressed: what it takes, and what it would */
  room(big(91234, 812345)); s.click('key:bak.sizes');
  const r = sizes().find((x) => x[0] === 'bakr-' + EL);
  s.eq('compressed', r[1], 'Electrolyzer in Execution compressed from 813 KB 92 KB');
  s.eq('a bar for its share', s.all((e) => e.tag === 'span' && /^fill /.test(e.attrs.class || ''), { within: 'bakr-' + EL }).map((e) => [e.attrs.class, e.attrs.style]), [['fill t-info', 'width:9.1%']]);
  s.eq('only that one', sizes().filter((x) => /compressed from/.test(x[1])).length, 1);
  /* turned away: said first, whatever the sizes */
  const no = { at: 1, bytes: 1011200, cause: 'JSONBin HTTP 413' };
  s.ok(/^Storage Storage didn’t take the last save of Electrolyzer’s Execution document \(JSONBin HTTP 413\)\. It is as saved before that\. Deleting logic trees/.test(room((d) => { big(990000)(d); at(d, EL).refused = no; })), T('bak-room'));
  s.ok(/^Storage Storage didn’t take the last save of the plan and the orders \(JSONBin HTTP 403\)\. They are as saved before that\. JSONBin takes/.test(room((d) => { at(d, 'portfolio').refused = at(d, 'orders').refused = Object.assign({}, no, { cause: 'JSONBin HTTP 403' }); })), T('bak-room'));
  s.eq('nothing saved yet', room((d) => { d.docs = d.docs.map((x) => ({ name: x.name, bytes: 0, plain: 0, refused: null })); }), 'Storage Nothing is saved yet.');
  /* one the broker couldn't read just now isn't counted as nothing */
  room((d) => { d.docs = d.docs.map((x) => (x.name === 'portfolio' ? { name: x.name, away: true } : x)); }); s.click('key:bak.sizes');
  s.eq('one that couldn’t be read is left out', sizes().some((x) => x[0] === 'bakr-portfolio'), false);
});
s.step('a broker that hasn’t said, or can’t', () => {
  const ask = (then, kept) => { const yes = BAK.sim.yes; open({ me: CTO }); if (!kept) s.c._bak.room = null; BAK.sim.yes = () => ({ then: then }); BAK.measure(s.c); BAK.sim.yes = yes; s.c.bump(); s.render(); return T('bak-room'); };
  let late = null;
  s.eq('while it is asked', ask((ok) => { late = ok; }), 'Storage Checking how much room the documents have…');
  const d = BAK.sim.room(s.c); late(d); s.render(); s.ok(/^Storage Every document has room\./.test(T('bak-room')), 'and once it answers');
  s.eq('an older broker', ask((ok, no) => no({ status: 404 })), 'Storage The broker doesn’t say how large the documents are yet. Deploy its newest version.');
  s.eq('one that doesn’t answer', ask((ok, no) => no({ status: 0 })), 'Storage The broker didn’t say how large the documents are. Open Settings again to ask once more.');
  s.eq('nothing to press', btn('bak.sizes'), null);
  s.ok(/^Storage Every document has room\./.test(ask(() => {}, true)), 'asked again: what it said before stays until it answers');
  /* two askings: the older answer isn’t taken over the newer */
  const oks = []; ask((ok) => oks.push(ok)); const yes = BAK.sim.yes; BAK.sim.yes = () => ({ then: (ok) => oks.push(ok) }); BAK.measure(s.c); BAK.sim.yes = yes;
  oks[1](d); oks[0](Object.assign({}, d, { docs: [] })); s.render(); s.ok(/^Storage Every document has room\./.test(T('bak-room')), 'the newest answer stands: ' + T('bak-room').slice(0, 60));
});
done();

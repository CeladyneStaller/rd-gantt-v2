/* Who changed what, by clicking (mods/act, December 22; N-4): the line under a title and what it opens, one item's own
   history, the filters, putting a value back and bringing a deleted item back, the plan lock and an objective that has
   ended, Planning's list of every change with its filters, the changes the broker would refuse, the rules turned on and
   back, and who sees any of it.
     node test/sc_act.js out/Main.dc.html       (Execution)   and Sales-A, Plan-A, Mine-A, Orders-A
   The history is the sample's (mods/act/seed.js). Its words on the broker's own records: test/act.js. */
const { Sim, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/Main.dc.html';
let s = new Sim(FILE);
const APP = s.c.APP, EL = 'EXEC-DIV-EL', EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', FC1 = 'OBJ-FC-2026Q4-01', CTO = 'corey@celadyne.com', TORU = 'toru@celadyne.com', MAYA = 'maya@celadyne.com', PRIYA = 'priya@celadyne.com';
const fresh = (who) => { s = new Sim(FILE); if (who) { s.c.setViewer(who); s.render(); } return s; };
const L = () => s.vals.act.list, say = (l) => [l.what, l.text, l.val].filter(Boolean).join(' '), all = () => [].concat.apply([], L().days.map((d) => [].concat.apply([], d.saves.map((v) => v.lines))));
const find = (re) => all().find((l) => re.test(say(l))), named = (re) => { const l = find(re); if (!l) throw new Error('no line like ' + re + ' in ' + all().map(say).slice(0, 12).join(' / ')); return l; };
const press = (l, key) => s.click('key:act.back', { within: l.k }), go = (l) => s.click('key:act.backGo', { within: l.k });
const doc = (id) => (id === 'portfolio' ? s.c.D.portfolio : id === 'orders' ? s.c.D.orders : s.c.D.docs[id]), by = (l, id, k) => (l || []).find((x) => x && x[k || 'id'] === id);
const toast = () => { const t = (s.c.state.toasts || []).slice(-1)[0]; return t ? t.text : ''; };

if (APP === 'exec') {
  const at = (o) => { s.c.setState(Object.assign({ divId: 'DIV-EL', objId: EL1, tab: 'krs', fQuarter: '' }, o || {})); s.render(); };
  s.step('the line under the title opens the objective’s history', () => {
    fresh(TORU); at();
    s.eq('the line', s.vals.act.head.text, 'You changed it 18 minutes ago');
    s.ok(s.has('You changed it 18 minutes ago'), 'on the page');
    s.click('key:act.open');
    s.eq('the sheet', [L().title, L().sub, L().days[0].title, L().days[1].title], ['Activity', 'Qualify the 10-cell short stack for durability testing', 'Today', 'Yesterday']);
    s.eq('who, when, and what', [L().days[0].saves[0].name, L().days[0].saves[0].time, say(all()[0])], ['Toru Hayashi', '3:42 PM', 'KR2 progress from 71% to 84%']);
    s.eq('a reading, by its KPI and value', say(all()[1]), '“Cell voltage at 2 A/cm²” new reading, 1.84 V');
    s.ok(all().every((l) => l.text && !/undefined|\[object|NaN/.test(say(l) + l.sub)), 'every line reads');
    s.ok(/^Kept since Oct 1, 2026, /.test(L().foot), 'and how far back it goes: ' + L().foot);
    s.clean('the history');
  });
  s.step('chips keep one kind; an item’s own menu opens its own', () => {
    s.eq('the kinds, with how many of each', L().kinds.map((k) => k.label), ['Everything', 'Key results', 'Stage-gates', 'RAID log', 'Experiments', 'Orders']);
    s.click('~Stage-gates', { within: 'Show' });
    s.eq('stage-gates, their readings and the plan’s versions', all().map(say), ['“H₂ in O₂ after 500 h” new reading, 0.71%', '“Voltage decay rate” new reading, 8.2 µV/h', 'The plan revised, now version 2', '“Failure-mode review” stage-gate added', '“Durability screen, 500 h” planned date from Nov 6 to Nov 13']);
    s.click('Everything', { within: 'Show' });
    s.click('Close'); s.eq('closed', s.vals.act.list, null);
    s.click('key:kr.menu', { nth: 1 }); s.click('Activity', { tag: 'button' });
    s.eq('KR2’s own', [L().title, L().sub.indexOf('Validate') >= 0, L().hasKinds], ['Activity on KR2', true, false]);
    s.eq('told without its name', all().slice(0, 2).map(say), ['Progress from 71% to 84%', 'Progress from 55% to 71%']);
    s.click('All activity on this objective'); s.eq('and the whole objective from there', L().title, 'Activity');
    s.click('Close'); at({ tab: 'gates' });
    s.click('key:gates.menu', { nth: 0 }); s.click('Activity', { tag: 'button' });
    s.ok(/^Activity on /.test(L().title), 'a stage-gate’s own: ' + L().title); s.clean('one item');
  });
  s.step('put back: it says what goes back to what, and is saved as this person’s change', () => {
    fresh(TORU); at(); s.click('key:act.open');
    const l = named(/^KR2 progress from 71% to 84%$/);
    press(l); s.eq('asked first', [named(/71% to 84%/).say, named(/71% to 84%/).goLabel], ['Progress goes back to 71%. It’s saved as your change.', 'Put 71% back']);
    s.click('key:ui.cancel', { within: l.k }); s.ok(!named(/71% to 84%/).asking, 'or not');
    press(l); go(l);
    s.eq('done', [by(doc(EL).keyResults, 'KR-EL-2026Q4-01-2').progress, toast()], [71, 'KR2 is back to how it was.']);
    s.eq('and it’s on top of the list, as what it was', [say(all()[0]), L().days[0].saves[0].name], ['KR2 put back: progress from 84% to 71%', 'Toru Hayashi']);
    const old = named(/^KR2 progress from 40% to 55%$/); press(old);
    s.eq('one from further back: what it is now', named(/40% to 55%/).say, 'It has changed again since: it’s 71% now. Progress goes back to 40%. It’s saved as your change.');
    go(old); s.eq('back to that', by(doc(EL).keyResults, 'KR-EL-2026Q4-01-2').progress, 40);
    press(old); s.eq('twice changes nothing', [named(/40% to 55%/).say, named(/40% to 55%/).ok], ['It’s already back to how it was.', false]);
  });
  s.step('bring back: a deleted item, with what went with it', () => {
    const l = named(/^I5 issue deleted$/);
    s.eq('its button, and which it was', [l.back, l.sub], ['Bring back', '“Torque wrench is out for calibration”']); press(l); go(l);
    s.ok(!!by(doc(EL).issues, 'i_gone', 'iid'), 'the issue is back'); s.eq('and said', toast(), 'I5 is back.');
    s.eq('on top', say(all()[0]), 'I5 brought back');
    press(l); s.eq('only once', [named(/^I5 issue deleted$/).say, named(/^I5 issue deleted$/).ok], ['It’s already back.', false]);
  });
  s.step('a plan’s new version: Compare opens Plan history, with a way back', () => {
    fresh(TORU); at(); s.click('key:act.open');
    const l = named(/^The plan revised, now version 2$/); s.eq('compared, not put back', [l.can, l.hasCmp], [false, true]);
    s.click('key:act.compare', { within: l.k }); s.eq('Plan history', [s.c.sheet().kind, s.has('Plan history')], ['plk.hist', true]);
    s.click('Back'); s.eq('and back in the list', [s.c.sheet().kind, all().length > 10], ['act.list', true]); s.clean('compare');
  });
  s.step('a locked plan: what its lock covers goes through a revision; a reading’s progress doesn’t', () => {
    fresh(TORU);
    s.c.mutate((D) => { D.portfolio.planLock = Object.assign({}, D.portfolio.planLock, { on: true }); (D.portfolio.planLockLog = D.portfolio.planLockLog || []).push({ id: 'PLL-T', objectiveId: EL1, act: 'locked', day: D.today, by: CTO, reason: '' }); }, { allowRo: true }); at();
    s.eq('locked', s.ns.PLK.state(s.c, by(s.c.D.portfolio.objectives, EL1), s.c.D.today).locked, true);
    s.click('key:act.open');
    const g = find(/^“Durability screen, 500 h” planned date from/);
    if (g) { press(g); const q = named(/^“Durability screen, 500 h” planned date/); s.eq('the gate’s date', [q.say, q.ok], ['Its plan is locked, so this goes through a revision of the plan.', false]); s.click('key:ui.cancel', { within: q.k }); } else s.ok(false, 'the gate’s own line');
    const l = named(/^KR2 progress from 71% to 84%$/); press(l); s.ok(named(/71% to 84%/).ok, 'progress is still theirs to put back');
  });
  s.step('an objective that has ended: its history stays, and nothing on it is put back', () => {
    fresh(TORU); s.c.mutate((D) => { (D.docs[EL].objectiveState = D.docs[EL].objectiveState || []).push({ objectiveId: EL1, status: 'achieved', endedDay: D.today, score: 80 }); }); at();
    s.ok(!!s.vals.act.head, 'the line'); s.click('key:act.open');
    s.eq('ended, told', say(all()[0]), 'The objective ended as achieved');
    s.eq('no Put back on it', all().filter((l) => l.can).map(say), []);
    s.clean('ended');
  });
  s.step('who sees it: the owners, the division’s lead, the CTO and the CEO', () => {
    const sees = (who, obj, div) => { fresh(who); at({ divId: div || 'DIV-EL', objId: obj }); return !!s.vals.act.head; };
    s.eq('Toru leads Electrolyzer; Priya owns one of its two; Maya neither', [sees(TORU, EL1), sees(TORU, EL2), sees(PRIYA, EL2), sees(PRIYA, EL1), sees(MAYA, EL1), sees(CTO, EL1), sees('dana@celadyne.com', EL1)], [true, true, true, false, false, true, true]);
    fresh(MAYA); at(); s.click('key:kr.menu', { nth: 1 }); s.ok(!s.has('Activity'), 'nor in a key result’s menu');
    fresh(TORU); at(); s.c.setState({ present: true }); s.render(); s.eq('nor in present mode', s.vals.act.head, null);
  });
  s.step('a view-only page shows the history, with nothing to put back', () => {
    fresh(TORU); at({ ro: true }); s.click('key:act.open'); s.eq('lines, no Put back', [all().length > 10, all().filter((l) => l.can).length], [true, 0]);
  });
  s.step('a history that can’t be read says why, and Try again reads it', () => {
    fresh(TORU); at(); s.ns.seed_act.book(s.c, '/activity/last?refs=' + EL1); s.c._actBook.fail = { status: 503, reason: 'unavailable', message: 'The broker can’t read the plan right now. Try again in a minute.' };
    s.click('key:act.open'); s.eq('why', [L().err, L().errText, L().againLabel], [true, 'The broker can’t read the plan right now. Try again in a minute.', 'Try again']);
    s.c._actBook.fail = null; s.click('key:act.again'); s.eq('read', [L().err, all().length > 10], [false, true]);
    s.c._actBook.fail = { status: 503, reason: 'off' }; s.click('Close'); s.click('key:act.open'); s.eq('no volume', L().errText, 'The broker keeps no history yet: it has no volume to keep it on.');
  });
}
if (APP === 'sales') {
  s.step('Sales: an objective’s history has its orders in it, and an order’s own is on its sheet', () => {
    fresh('sam@celadyne.com'); s.c.setState({ divId: 'DIV-BD', objId: 'OBJ-BD-2026Q4-01', tab: 'krs', fQuarter: '' }); s.render();
    s.ok(!!s.vals.act.head, 'the line: ' + (s.vals.act.head || {}).text); s.click('key:act.open');
    s.ok(all().some((l) => /^PO-1043 order added$/.test(say(l))) && all().some((l) => /^KR-M1, step “.+” percent complete/.test(say(l)) || /marked done$/.test(say(l))), 'orders and key results: ' + all().map(say).join(' / '));
    s.click('Close'); s.ns.ORDERS.open(s.c, 'ord-1042'); s.render();
    s.ok(!!s.vals.act.sheet, 'the line on the order'); s.click('key:act.open', { nth: 1 });
    s.eq('its own', [L().title, /1042/.test(L().sub), L().hasKinds], ['Activity', true, false]);
    s.eq('an answer isn’t taken back from here: the order’s sheet has its own way', all().filter((l) => /agreement|answer/i.test(say(l)) && l.can), []);
    s.click('Back'); s.ok(!!s.vals.act.sheet, 'back on the order'); s.clean('orders');
  });
  s.step('an order’s field put back is in the order’s own log too', () => {
    s.c.mutate((D) => { D.orders.orders['ord-1042'].customerPo = 'SW-9'; }); s.render(); s.click('key:act.open', { nth: 1 });
    const l = named(/customer PO/); press(l); go(l);
    const o = doc('orders').orders['ord-1042']; s.ok(o.customerPo !== 'SW-9' && /^Put back: customer PO/.test(o.history.slice(-1)[0].what), 'back, and logged: ' + o.history.slice(-1)[0].what);
  });
}
if (APP === 'plan') {
  const A = () => s.vals.act.all, rows = () => [].concat.apply([], A().days.map((d) => d.rows)), text = (r) => r.lines.map(say).join(' / ');
  s.step('Planning: every change, in every app, for the CTO', () => {
    fresh(CTO); s.click('Activity', { tag: 'button' });
    s.eq('since when, and who else sees it', A().sub, 'Every saved change, in every app, since Oct 1, 2026. Only you and the CEO see this list.');
    s.eq('the last seven days', [A().days[0].title, A().days.slice(-1)[0].title], ['Today', 'Wed, Oct 7']);
    s.eq('a row', [rows()[0].name, text(rows()[0]), rows()[0].where, rows()[0].app], ['Toru Hayashi', 'KR2 progress from 71% to 84%', 'Qualify the 10-cell short stack for durability testing', 'Execution']);
    s.ok(rows().every((r) => r.lines.length && r.lines.every((l) => l.text && !/undefined|\[object|NaN/.test(say(l)))), 'every row reads'); s.clean('the list');
  });
  s.step('its filters: how long, who, where, and a search', () => {
    s.click('Today', { within: 'Period' }); s.eq('today', A().days.map((d) => d.title), ['Today']);
    s.click('All', { within: 'Period' }); const n = rows().length; s.ok(n > 25, n + ' in all');
    s.choose ? s.choose('Person', TORU) : A().onWho({ target: { value: TORU } }); s.render(); s.ok(rows().length > 3 && rows().every((r) => r.name === 'Toru Hayashi'), 'one person’s');
    A().onWho({ target: { value: '?' } }); s.render(); s.eq('those nobody was signed in for', rows().map((r) => r.name), ['Not signed in']);
    A().onWho({ target: { value: '' } }); A().onWhere({ target: { value: 'portfolio' } }); s.render(); s.ok(rows().length >= 3 && rows().every((r) => r.app === 'Planning'), 'the plan’s: ' + rows().map(text).join(' // '));
    s.vals.act.all.onWhere({ target: { value: 'people' } }); s.render(); s.eq('people and roles', rows().map(text), ['Lena Fischer can no longer sign in', 'Erin Walsh role from engineer to lead of Fuel Cell']);
    s.vals.act.all.onWhere({ target: { value: '' } }); s.render(); s.type('Search the changes', 'crossover'); s.ok(rows().length > 0 && rows().every((r) => /crossover/i.test(text(r) + r.where + r.lines.map((l) => l.sub).join(' '))), 'a word: ' + rows().map(text).join(' // '));
    s.type('Search the changes', 'zzz'); s.eq('none', [A().table, A().none, A().noneText], [false, true, 'No change matches these filters.']); s.type('Search the changes', '');
  });
  s.step('what the broker would refuse, and turning the rules on', () => {
    s.click('~Would be refused'); s.eq('two, with the rule', rows().map((r) => [r.name, r.rule]), [['Priya Natarajan', 'Order processes are for Sales leads, the CTO and the CEO.'], ['Not signed in', 'The page wasn’t signed in to the Hub.']]);
    s.click('Settings'); s.eq('Settings', [s.vals.act.settings.head, s.vals.act.settings.count], ['On trial since Oct 1', '1,204 saves checked. 2 would have been refused.']);
    s.click('key:act.rulesOpen'); s.eq('thirteen rules', s.vals.act.rules.rows.length, 13);
    s.click('key:act.rulesSee'); s.eq('to those two', [s.c.state.tab, A().ref, rows().length], ['activity', true, 2]);
    s.click('Settings'); s.click('key:act.rulesOpen'); s.click('key:act.rulesGo'); s.ok(s.has('Turn the rules on?'), 'asked first'); s.click('Turn them on');
    s.eq('on', [s.vals.act.rules.head, s.vals.act.rules.count, s.vals.act.rules.goLabel], ['On since today, turned on by Corey Staller', '0 saves checked. None was refused.', 'Back to the trial']);
    s.click('Close'); s.eq('refused, now', A().views[1].label, 'Refused'); s.click('Changes'); s.eq('and it’s in the list', text(rows()[0]), 'The rules turned on');
    s.click('Settings'); s.click('key:act.rulesOpen'); s.click('key:act.rulesGo'); s.click('Back to the trial', { within: 'Go back to the trial?' }); s.ok(/^On trial/.test(s.vals.act.rules.head), 'and back: ' + s.vals.act.rules.head); s.clean('the rules');
  });
  s.step('for the CTO and the CEO: a lead sees no tab, and no rules in Settings', () => {
    fresh(TORU); s.eq('no tab', s.vals.sh.tabs.some((t) => t.label === 'Activity'), false); s.click('Settings'); s.eq('no section', s.vals.act.settings, null);
    fresh('dana@celadyne.com'); s.click('Activity', { tag: 'button' }); s.ok(/Only you and the CTO see this list\.$/.test(A().sub), 'the CEO: ' + A().sub);
  });
  s.step('in Planning the plan’s own changes can be put back, from the item’s editor', () => {
    fresh(CTO); s.click('Milestones', { tag: 'button' }); s.click('Pilot line ready for customer audit', { nth: 0 });
    s.eq('the line on the editor', s.vals.act.sheet && s.vals.act.sheet.text, 'Dana changed it 22 hours ago');
    s.click('key:act.open'); const l = named(/^Planned date from|planned date from/), was = by(doc('portfolio').milestones, 'MS-FC-01-01').plannedDate; press(l); go(l);
    s.eq('a week earlier again, said, and the editor behind it follows', [by(doc('portfolio').milestones, 'MS-FC-01-01').plannedDate, say(all()[0]).replace(/^“Pilot line ready for customer audit” /, ''), s.vals.act.list.title], [was - 7, 'put back: planned date from Dec 11 to Dec 4', 'Activity']);
    s.click('Back'); const date = () => s.find((e) => e.tag === 'input' && e.attrs.type === 'date').attrs.value;
    s.eq('back in the editor: the date as it is now, not as someone else’s change', [s.c.sheet().kind, date(), s.vals.ui.chg.any], ['ped.edit', '2026-12-04', false]);
    s.click('key:ped.save'); s.eq('so saving it leaves that', by(doc('portfolio').milestones, 'MS-FC-01-01').plannedDate, was - 7);
  });
}
if (APP === 'mine') {
  s.step('My Projects: under each objective, who changed it last; its history opens there', () => {
    fresh(TORU); const rows = s.vals.sh.rows.filter((r) => r.hist);
    s.eq('both of Toru’s', rows.map((r) => r.hist.text), ['You changed it 18 minutes ago', 'Priya changed it 4 days ago']);
    s.click('key:act.open'); s.eq('its own', L().sub, 'Qualify the 10-cell short stack for durability testing');
    const l = named(/^KR2 progress from 71% to 84%$/); press(l); go(l); s.eq('put back from here', by(doc(EL).keyResults, 'KR-EL-2026Q4-01-2').progress, 71); s.clean('my projects');
  });
  s.step('My Projects: an ended objective’s history stays, with nothing on it to put back', () => {
    fresh(TORU); s.c.mutate((D) => { (D.docs[EL].objectiveState = D.docs[EL].objectiveState || []).push({ objectiveId: EL1, status: 'achieved', endedDay: D.today, score: 80 }); }); s.render();
    s.eq('this page itself isn’t read-only', s.c.isRo(), false); s.ns.ACT.open(s.c, EL1, null); s.render();
    s.eq('told, and no Put back', [say(all()[0]), all().length > 10, all().filter((l) => l.can).length], ['The objective ended as achieved', true, 0]);
  });
  s.step('someone else’s objectives: Maya’s own only', () => { fresh(MAYA); s.ok(s.vals.sh.rows.filter((r) => r.hist).length >= 1, 'hers'); });
}
if (APP === 'orders') {
  s.step('Orders: an order’s history, and money only to those who see it', () => {
    fresh(CTO); s.c.mutate((D) => { const o = D.orders.orders['ord-1042']; o.lines[0].unitPrice = 77777; o.customerPo = 'SW-9'; }); s.ns.ORDERS.open(s.c, 'ord-1042'); s.render();
    s.ok(!!s.vals.act.sheet, 'the line'); s.click('key:act.open'); s.ok(all().some((l) => /\$77,777/.test(say(l))), 'the CTO reads the price: ' + all().map(say).join(' / '));
    s.c.setViewer(TORU); s.render(); const seen = s.ns.ORDERS.seesMoney(s.c), t = JSON.stringify(L().days);
    s.ok(seen ? /77,777/.test(t) : !/77,777|\$/.test(t) && /unit price changed/.test(t), 'Toru ' + (seen ? 'does too' : 'reads only that it changed')); s.clean('orders');
  });
}
done();

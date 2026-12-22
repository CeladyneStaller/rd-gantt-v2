/* The RAID log (December 5): Execution's and Sales' Risks tab, now the objective's RAID log with the FMEA as its R.
   Run for both boards:
     node test/sc_raid.js out/Main.dc.html
     node test/sc_raid.js out/Sales-A.dc.html
   Clicks and types like a person, then checks what is on screen, the stored document (s.c.D) and the numbers
   against the engine (rdcore.js) and the sample (mods/raid/seed.js, Tuesday October 13, 2026). Each step starts
   from a fresh board. */
const { Sim, done, textOf, labelOf } = require('./dc');
const RD = require(require('./engine_path'));
const raidExpect = require('./raid_expect');

const file = process.argv[2] || 'out/Main.dc.html';
let s = new Sim(file);
const SALES = s.c.APP === 'sales';
const DOC = SALES ? 'BIZ-DIV-BD' : 'EXEC-DIV-EL', OBJ = SALES ? 'OBJ-BD-2026Q4-01' : 'OBJ-EL-2026Q4-01';
const OBJ_NAME = SALES ? 'Close three utility pilot agreements' : 'Qualify the 10-cell short stack for durability testing';
const ME = 'corey@celadyne.com';
console.log('board:', file, 'app:', s.c.APP);

const doc = () => s.c.D.docs[DOC];
const T = () => s.c.D.today;
const V = () => s.vals.raid;
const items = (k) => RD.raidItems(doc(), k, OBJ);
const item = (k, no) => items(k).find((x) => x.no === no);
const sheet = () => s.c.sheet();
const card = (k) => V().head.cards.find((c) => c.k === k);
const tags = (list) => list.map((r) => r.tag);
const row = (list, tag) => list.find((r) => r.tag === tag);
const fact = () => s.vals.sh.head.facts.find((f) => f.k === 'fact-risk');
const pri = (txt) => (el) => el.tag === 'button' && /\bpri\b/.test(el.attrs.class || '') && textOf(el).trim() === txt;
const cardBtn = (name) => (el) => el.tag === 'button' && el.attrs['aria-pressed'] != null && /\braid-card\b/.test(el.attrs.class || '') && textOf(el).indexOf(name) >= 0;
const mi = (label) => (el) => el.attrs.role === 'menuitem' && textOf(el).trim() === label;
const menuItems = (tag) => { s.click('More actions for ' + tag); const out = s.all((el) => el.attrs.role === 'menuitem').map((el) => textOf(el).trim()); s.c.closeMenus(); s.render(); return out; };
function menu(tag, label) { s.click('More actions for ' + tag); s.click(mi(label)); }
function goRaid() { if (s.c.state.tab !== 'risks') s.click('RAID log', { within: 'Objective sections' }); }
function fresh() { s = new Sim(file); s.c.setState({ objId: OBJ }); s.render(); goRaid(); return s; }
const day = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
/* through the shell's Settings sheet, as sc_fmea does */
function setRo(on) {
  try {
    s.click('Settings');
    s.check((el) => el.tag === 'input' && el.attrs.type === 'checkbox' && /read-only/i.test((labelOf(el) || []).join(' ')), on);
    s.c.closeAllSheets(); s.render();
  } catch (e) {
    console.log('  note: read-only toggled through state (' + e.message.split('\n')[0] + ')');
    s.c.setState({ ro: !!on, sheets: [] }); s.render();
  }
}
const keys = (x) => Object.keys(x).sort();
const IN = { within: 'raid-item' }, WR = { within: 'raid-wrong' };

/* ===================================================================== the tab */
s.step('the Risks tab is the RAID log: a summary, then Risks (the FMEA), Assumptions, Issues and Dependencies', () => {
  fresh();
  const labels = s.vals.sh.tabs.map((t) => t.label);
  s.ok(labels.indexOf('RAID log') >= 0 && labels.indexOf('Risks') < 0, 'the tab is named RAID log: ' + labels.join(', '));
  s.eq('it is the risks tab', s.c.state.tab, 'risks');
  const at = (txt, k) => s.els.findIndex((el) => el.tag === 'h2' && textOf(el).trim() === txt && (function up(p) { return !!p && (p.attrs['data-k'] === k || up(p.parent)); })(el.parent));
  const order = [at('RAID log', 'raid-log'), at('Risks', 'fmea-register'), at('Assumptions', 'raid-assumptions'), at('Issues', 'raid-issues'), at('Dependencies', 'raid-dependencies')];
  s.ok(order.every((i) => i >= 0) && order.every((i, j) => !j || i > order[j - 1]), 'summary, R, A, I, D in that order: ' + order.join(', '));
  s.ok(s.has('FMEA', { within: 'fmea-register' }), 'the risks are the FMEA');
  s.ok(!s.has('FMEA risk register'), 'its old heading is gone');
  s.expect('Needs attention: a high risk; an issue that is high or overdue; an assumption overdue for its check, or proved wrong with nothing done about it; a dependency that is late or at risk. Pick a part to show only it.');
  s.clean('the tab');
});

s.step('the summary: four cards, what needs attention, and the head counts the same', () => {
  fresh();
  const want = SALES ? {
    count: '8 items', lede: '5 of them need attention.',
    r: ['1', 'open', '1 high open, worst RPN 224', '1 needs attention', 'bad'],
    a: ['1', 'to check', '1 proved wrong and 1 holds', '', 'ok'],
    i: ['2', 'open', '1 high', '1 needs attention', 'bad'],
    d: ['6', 'we need', '1 late and 2 at risk', '3 need attention', 'bad'],
    fact: ['5', 'need attention, of 8 items', 'bad']
  } : {
    count: '16 items', lede: '6 of them need attention.',
    r: ['2', 'open', '1 high and 1 medium open, worst RPN 216', '1 needs attention', 'bad'],
    a: ['2', 'to check', '1 overdue, 1 proved wrong and 1 holds', '1 needs attention', 'warn'],
    i: ['3', 'open', '1 high and 1 overdue', '2 need attention', 'bad'],
    d: ['3', 'we need', '1 late, 1 at risk and 4 others need from us', '2 need attention', 'bad'],
    fact: ['6', 'need attention, of 16 items', 'bad']
  };
  s.eq('count and lede', [V().head.count, V().head.lede], [want.count, want.lede]);
  ['r', 'a', 'i', 'd'].forEach((k) => {
    const c = card(k);
    s.eq('card ' + k, [c.n, c.nWord, c.sub, c.hasAtt ? c.att : '', /t-(\w+)/.exec(c.cls)[1]], want[k]);
  });
  s.eq('the cards: letter and name', V().head.cards.map((c) => c.letter + ' ' + c.name), ['R Risks', 'A Assumptions', 'I Issues', 'D Dependencies']);
  s.eq('the head: RAID log where Open high risk was', [fact().label, fact().value, fact().detail, /t-(\w+)/.exec(fact().vcls)[1]], ['RAID log'].concat(want.fact));
  const ord = SALES ? { late: V().d.rows.filter((r) => /^raid-o-/.test(r.k) && /raid-att-bad/.test(r.cls)).length, risk: V().d.rows.filter((r) => /^raid-o-/.test(r.k) && /raid-att-warn/.test(r.cls)).length } : null;
  const rx = raidExpect(RD, s.c.D.docs, doc(), OBJ, T(), ord);
  s.eq('the engine\'s rules agree', [rx.value, rx.detail, rx.tone, rx.att], [want.fact[0], want.fact[1], want.fact[2], { r: Number(want.r[3][0] || 0), a: Number(want.a[3][0] || 0), i: Number(want.i[3][0] || 0), d: Number(want.d[3][0] || 0) }]);
  s.expect(want.lede);
  s.clean('summary');
});

s.step('a card shows only its part; again, or Show all four, shows all four', () => {
  fresh();
  s.click(cardBtn('Issues'));
  s.eq('issues only', [s.c.state.raid_sec, V().showR, V().showA, V().showI, V().showD], ['i', false, false, true, false]);
  s.ok(!s.has('Risks', { within: 'fmea-register' }) && !s.has('Assumptions', { within: 'raid-assumptions' }) && s.has('Issues', { within: 'raid-issues' }), 'the others leave the page');
  s.expect('Showing issues only.');
  s.eq('pressed', s.find(cardBtn('Issues')).attrs['aria-pressed'], 'true');
  s.click('Show all four');
  s.eq('all four', s.c.state.raid_sec, '');
  s.click(cardBtn('Risks'));
  s.ok(s.has('Risks', { within: 'fmea-register' }) && !s.has('Issues', { within: 'raid-issues' }), 'the FMEA alone');
  s.click(cardBtn('Risks'));
  s.eq('pressed again: all four', s.c.state.raid_sec, '');
  s.clean('cards');
});

/* ================================================================= assumptions */
s.step('assumptions: to check first, soonest; what was found and what followed; overdue marked', () => {
  fresh();
  const a = V().a;
  if (SALES) {
    s.eq('order', tags(a.rows), ['A1', 'A3', 'A2']);
    s.eq('A1', [row(a.rows, 'A1').check, row(a.rows, 'A1').checkSub, row(a.rows, 'A1').stWord, row(a.rows, 'A1').cls], ['Nov 6', 'in 24 days', 'To check', 'raid-tr']);
    s.eq('A3 proved wrong, its issue raised', [row(a.rows, 'A3').check, row(a.rows, 'A3').checkSub, row(a.rows, 'A3').outcome, row(a.rows, 'A3').followText], ['Oct 11', 'Checked', 'Their board meets on February 4; nothing signs before then', 'Raised I2: Ironwood’s pilot waits for its February board meeting']);
  } else {
    s.eq('order', tags(a.rows), ['A4', 'A1', 'A3', 'A2']);
    s.eq('A4 overdue', [row(a.rows, 'A4').check, row(a.rows, 'A4').checkSub, row(a.rows, 'A4').checkCls, row(a.rows, 'A4').cls], ['Oct 9', '4 days overdue', 'sub tx-bad strong', 'raid-tr raid-att-warn']);
    s.eq('A1', [row(a.rows, 'A1').check, row(a.rows, 'A1').checkSub, row(a.rows, 'A1').rides, row(a.rows, 'A1').how], ['Nov 13', 'in 31 days', 'Calling the stack qualified at SG-A2 instead of waiting for the 1,000 h hold', 'Compare the 500 h decay slope with the 1,000 h run on the 2025 Tera stack']);
    s.eq('A3 proved wrong, its issue raised', [row(a.rows, 'A3').stWord, row(a.rows, 'A3').check, row(a.rows, 'A3').outcome, row(a.rows, 'A3').followText, row(a.rows, 'A3').followLink], ['Proved wrong', 'Oct 12', 'Coating trials have it booked until November 16', 'Raised I2: Test stand 2 is booked by coating trials until November 16', true]);
    s.eq('A2 holds, set back', [row(a.rows, 'A2').stWord, row(a.rows, 'A2').cls, row(a.rows, 'A2').outcome], ['Holds', 'raid-tr raid-done', 'No calcium, zinc or sulfur above the blank after 200 h']);
    s.expect('Rides on it'); s.expect('How we’ll check'); s.expect('What we found'); s.expect('What followed');
  }
  s.eq('owners by first name', row(a.rows, 'A1').owner.name, SALES ? 'Sam' : 'Toru');
  s.eq('a proved-wrong one: it may hold after all, or be checked again', menuItems('A3'), ['Edit', 'It holds…', 'Check it again', 'Delete']);
  s.eq('one to check: it holds, or is proved wrong', menuItems('A1'), ['Edit', 'It holds…', 'Proved wrong…', 'Delete']);
  s.click(row(a.rows, 'A3').text);
  s.eq('its sheet says what was found', [V().item.stLine, V().item.canHold, V().item.canWrong], [SALES ? 'Proved wrong Oct 11, 2026: Their board meets on February 4; nothing signs before then.' : 'Proved wrong Oct 12, 2026: Coating trials have it booked until November 16.', true, false]);
  s.c.closeAllSheets(); s.render();
  s.click(row(a.rows, 'A3').followText);
  const sh = sheet();
  s.eq('what followed opens that issue', [sh.kind, sh.data.k, sh.data.id], ['raid.item', 'i', item('i', 2).iid]);
  s.clean('assumptions');
});

s.step('add an assumption: required statement, the fields, the next number', () => {
  fresh();
  s.click('Add assumption', { within: 'raid-assumptions' });
  s.eq('sheet', [sheet().kind, sheet().data.k, sheet().data.id, V().item.title, V().item.sub], ['raid.item', 'a', '', 'New assumption', OBJ_NAME]);
  s.eq('owner: you, to start', sheet().d.owner, ME);
  s.ok(!s.has('Delete assumption', { within: 'Editor' }), 'nothing to delete on a new one');
  const ppl = V().item.people.map((p) => p.v);
  s.ok(ppl.indexOf('lena@celadyne.com') < 0 && ['toru', 'sam', 'priya', 'corey'].every((n) => ppl.indexOf(n + '@celadyne.com') >= 0), 'who can check it: the roster, less anyone switched off');
  s.click(pri('Add assumption'));
  s.expect('Say what the plan takes as true.');
  s.type('~What the plan takes as true', '  The stack holds 30 bar at 80 °C  ', IN);
  s.type('~What rides on it', 'The leak screen', IN);
  s.type('~How we’ll check', 'Hydro test after the rebuild', IN);
  s.type('Who checks it', 'priya@celadyne.com', IN);
  s.type('Check by', '2026-10-20', IN);
  const n0 = items('a').length, next = SALES ? 4 : 5;
  s.click(pri('Add assumption'));
  s.expect('Assumption added.');
  s.eq('sheet closed', s.c.state.sheets.length, 0);
  const x = item('a', next);
  s.eq('stored', x && [x.text, x.rides, x.how, x.owner, x.checkBy, x.status, x.objectiveId, /^a_/.test(x.aid)], ['The stack holds 30 bar at 80 °C', 'The leak screen', 'Hydro test after the rebuild', 'priya@celadyne.com', day('2026-10-20'), 'check', OBJ, true]);
  s.eq('the shape', keys(x), ['aid', 'checkBy', 'how', 'no', 'objectiveId', 'owner', 'rides', 'status', 'text']);
  s.eq('one more, numbered on', [items('a').length, doc().raidSeq[OBJ].a], [n0 + 1, next]);
  s.ok(tags(V().a.rows).indexOf('A' + next) >= 0, 'in the table');
  s.clean('add assumption');
});

s.step('an assumption holds (what showed it), or is to check again', () => {
  fresh();
  const n0 = Number(card('a').n);
  menu('A1', 'It holds…');
  s.eq('asks what showed it', [s.c.state.dlg.kind, s.c.state.dlg.title], ['ask', 'A1 holds']);
  s.type('~What showed it', '  Matched the 2025 run within 6%  ', { within: 'A1 holds' });
  s.click('It holds', { within: 'A1 holds' });
  let a1 = item('a', 1);
  s.eq('holds', [a1.status, a1.outcome, a1.decided, a1.decidedBy, 'follow' in a1], ['holds', 'Matched the 2025 run within 6%', T(), ME, false]);
  s.expect('A1 holds.');
  s.eq('one fewer to check', Number(card('a').n), n0 - 1);
  s.ok(/raid-done/.test(row(V().a.rows, 'A1').cls), 'set back');
  s.ok(menuItems('A1').indexOf('It holds…') < 0, 'not offered again');
  s.eq('two hold now', card('a').sub, SALES ? '1 proved wrong and 2 hold' : '1 overdue, 1 proved wrong and 2 hold');
  menu('A1', 'Check it again');
  a1 = item('a', 1);
  s.eq('to check again: its finding cleared', [a1.status, 'decided' in a1, 'outcome' in a1, 'decidedBy' in a1], ['check', false, false, false]);
  s.expect('A1 is to check again.');
  s.ok(menuItems('A1').indexOf('Check it again') < 0, 'only once settled');
  /* from its sheet */
  s.click(row(V().a.rows, 'A1').text);
  s.eq('its sheet', [V().item.title, V().item.stLine, V().item.canHold, V().item.canWrong], ['Assumption A1', 'Not checked yet.', true, true]);
  s.click('It holds', { tag: 'button', within: 'raid-item' });
  s.click('It holds', { within: 'A1 holds' });
  s.eq('holds, no finding typed, the sheet closed', [item('a', 1).status, item('a', 1).outcome, s.c.state.sheets.length], ['holds', '', 0]);
  /* one proved wrong with its issue raised: it holds after all, and what followed is let go (the issue stays) */
  menu('A3', 'It holds…');
  s.type('~What showed it', 'The coating trials moved', { within: 'A3 holds' });
  s.click('It holds', { within: 'A3 holds' });
  let a3 = item('a', 3);
  s.eq('A3 holds', [a3.status, a3.outcome, 'follow' in a3, !!item('i', 2), row(V().a.rows, 'A3').hasFollow], ['holds', 'The coating trials moved', false, true, false]);
  menu('A3', 'Proved wrong…');
  s.check('~Nothing more', true, WR);
  s.type('What we found', 'Booked again', WR);
  s.type('Why nothing more follows', 'Covered', WR);
  s.click(pri('Mark proved wrong'));
  s.eq('proved wrong again, nothing more', item('a', 3).follow, { kind: 'none', why: 'Covered' });
  s.click(row(V().i.rows, 'I2').title);
  s.click(pri('Save'));
  s.eq('saving the issue it raised before leaves that alone', item('a', 3).follow, { kind: 'none', why: 'Covered' });
  menu('A3', 'Check it again');
  a3 = item('a', 3);
  s.eq('to check again: what followed is let go too', [a3.status, 'follow' in a3, 'outcome' in a3, 'decided' in a3], ['check', false, false, false]);
  s.clean('holds');
});

s.step('proved wrong, then an issue: the default; it needs attention until the issue is raised', () => {
  fresh();
  const att0 = card('a').hasAtt ? Number(card('a').att[0]) : 0;
  menu('A1', 'Proved wrong…');
  s.eq('sheet', [sheet().kind, V().wrong.title, V().wrong.sub, V().wrong.isIssue], ['raid.wrong', 'Proved wrong', 'A1 · ' + item('a', 1).text, true]);
  s.expect('What rides on it: ' + item('a', 1).rides + '.');
  s.click(pri('Mark proved wrong and raise the issue'));
  s.expect('Say what you found.');
  s.type('What we found', '  The 500 h slope was 18% off ', WR);
  s.click(pri('Mark proved wrong and raise the issue'));
  const a1 = item('a', 1);
  s.eq('proved wrong', [a1.status, a1.outcome, a1.decided, a1.decidedBy, 'follow' in a1], ['wrong', 'The 500 h slope was 18% off', T(), ME, false]);
  s.eq('the issue opens, from it', [sheet().kind, sheet().data.k, sheet().d.title, sheet().d.from, sheet().d.priority], ['raid.item', 'i', 'The 500 h slope was 18% off', { kind: 'assumption', aid: a1.aid }, 'med']);
  s.expect('Raised because A1 was proved wrong: “' + a1.text + '”.');
  s.eq('meanwhile it needs attention', [Number(card('a').att[0]), row(V().a.rows, 'A1').followText, row(V().a.rows, 'A1').followCls, row(V().a.rows, 'A1').cls, /t-(\w+)/.exec(card('a').cls)[1]], [att0 + 1, 'Nothing yet', 'tx-bad strong', 'raid-tr raid-att-bad', 'bad']);
  s.click(pri('Raise issue'));
  s.expect('Issue raised.');
  const it = items('i').find((x) => x.from && x.from.aid === a1.aid);
  s.eq('the issue', [it.title, it.raised, it.raisedBy, it.status, it.no], ['The 500 h slope was 18% off', T(), ME, 'open', SALES ? 3 : 5]);
  s.eq('the assumption points at it', item('a', 1).follow, { kind: 'issue', id: it.iid });
  s.eq('and needs nothing more', [card('a').hasAtt ? Number(card('a').att[0]) : 0, row(V().a.rows, 'A1').followText], [att0, 'Raised I' + it.no + ': The 500 h slope was 18% off']);
  s.eq('the issue says where it came from', row(V().i.rows, 'I' + it.no).from, 'From A1, proved wrong Oct 13');
  s.clean('wrong: issue');
});

s.step('proved wrong, then a risk: a new FMEA problem linked back; nothing more needs a reason', () => {
  fresh();
  const A = SALES ? 'A1' : 'A4', a0 = item('a', SALES ? 1 : 4);
  menu(A, 'Proved wrong…');
  s.check('~Add a risk to the FMEA', true, WR);
  s.eq('the choice', [V().wrong.isRisk, V().wrong.okLabel], [true, 'Mark proved wrong and add the risk']);
  s.type('What we found', 'Their quote came back at 9 weeks', WR);
  s.click(pri('Mark proved wrong and add the risk'));
  const sh = sheet();
  s.eq('the FMEA opens a new problem with what was found', [sh.kind, sh.data.rid, sh.d.problem, sh.d.objectiveId], ['fmea.edit', '', 'Their quote came back at 9 weeks', OBJ]);
  const a = RD.raidFind(doc(), 'a', a0.aid);
  s.eq('the assumption points at it', a.follow, { kind: 'risk', id: sh.d.rid });
  s.eq('until it is saved, nothing is done about it', RD.raidAssumptionAttention(doc(), a, T()), 'loose');
  s.click(pri('Save problem'));
  s.ok(doc().risks.some((p) => p.rid === a.follow.id), 'the problem is in the FMEA');
  s.eq('followed', [RD.raidAssumptionAttention(doc(), RD.raidFind(doc(), 'a', a0.aid), T()), row(V().a.rows, A).followText], ['', 'Added a risk: Their quote came back at 9 weeks']);
  s.click('Added a risk: Their quote came back at 9 weeks');
  s.eq('it opens the problem', [sheet().kind, sheet().data.rid], ['fmea.edit', a.follow.id]);
  s.c.closeAllSheets(); s.render();
  /* nothing more */
  const B = SALES ? 'A2' : 'A2';
  menu(B, 'Proved wrong…');
  s.check('~Nothing more', true, WR);
  s.type('What we found', 'It leached 2 ppb of zinc', WR);
  s.click(pri('Mark proved wrong'));
  s.expect('Say why nothing more follows.');
  s.type('Why nothing more follows', ' Below the protocol limit  ', WR);
  s.click(pri('Mark proved wrong'));
  const b = item('a', 2);
  s.eq('nothing more, with the reason', [b.status, b.follow, s.c.state.sheets.length], ['wrong', { kind: 'none', why: 'Below the protocol limit' }, 0]);
  s.eq('shown', row(V().a.rows, 'A2').followText, 'Nothing more: Below the protocol limit');
  s.clean('wrong: risk, nothing');
});

/* ======================================================= the FMEA: It happened */
s.step('It happened: a cause raises an issue from the FMEA, and shows it', () => {
  fresh();
  const all = [];
  doc().risks.filter((p) => p.objectiveId === OBJ).forEach((p) => p.modes.forEach((m) => m.effects.forEach((e) => e.causes.forEach((c) => all.push({ p, m, e, c })))));
  const has = (c) => items('i').some((i) => i.from && i.from.kind === 'risk' && i.from.cid === c.cid);
  const btn = (c) => s.has('It happened: raise an issue from ' + c.cause);
  all.forEach((x) => s.eq('a lightning button where the cause is unresolved and nothing was raised: ' + x.c.cid, btn(x.c), x.c.status !== 'resolved' && !has(x.c)));
  if (!SALES) {
    s.expect('I1 · happened Oct 9');
    s.click('~I1 · happened Oct 9');
    s.eq('the chip opens the issue', [sheet().kind, sheet().data.id], ['raid.item', item('i', 1).iid]);
    s.c.closeAllSheets(); s.render();
  }
  const x = all.find((y) => y.c.status !== 'resolved' && !has(y.c));
  const rpn = RD.calcRpn(x.c.severity, x.c.occurrence, x.c.detection);
  s.click('It happened: raise an issue from ' + x.c.cause);
  const d = sheet().d;
  s.eq('the issue starts from the FMEA', [sheet().data.k, d.title, d.priority, d.blocks, d.from], ['i', x.m.mode, RD.rpnBand(rpn), x.p.gateId ? [x.p.gateId] : [], { kind: 'risk', rid: x.p.rid, cid: x.c.cid }]);
  s.expect('From the risk “' + x.p.problem + '”, cause: ' + x.c.cause + ' (RPN ' + rpn + ', ' + { high: 'high', med: 'medium', low: 'low' }[RD.rpnBand(rpn)] + '). The cause stays in the FMEA, with this issue beside it.');
  s.type('What’s wrong', 'It happened on the stand', IN);
  s.click(pri('Raise issue'));
  const it = items('i').find((i) => i.from && i.from.cid === x.c.cid);
  s.eq('raised', [it.title, it.priority, it.from, it.raised], ['It happened on the stand', RD.rpnBand(rpn), { kind: 'risk', rid: x.p.rid, cid: x.c.cid }, T()]);
  s.expect('I' + it.no + ' · happened Oct 13');
  s.ok(!btn(x.c), 'no second lightning on that cause');
  s.eq('the issue says so', row(V().i.rows, 'I' + it.no).from, 'From a risk that happened: “' + x.p.problem + '”');
  /* resolved, the chip turns green */
  RD.raidFind(doc(), 'i', it.iid).status = 'resolved'; s.render();
  s.expect('I' + it.no + ' · happened Oct 13, resolved');
  s.ok(s.all('~I' + it.no + ' · happened').some((el) => /\bt-ok\b/.test(el.attrs.class || '')), 'green');
  s.clean('it happened');
});

/* ======================================================================= issues */
s.step('issues: by priority, then the fix-by day; where each came from; what it blocks; resolved ones folded', () => {
  fresh();
  const I = V().i;
  if (SALES) {
    s.eq('order', tags(I.rows), ['I1', 'I2']);
    s.eq('I1', [row(I.rows, 'I1').priWord, row(I.rows, 'I1').stWord, row(I.rows, 'I1').target, row(I.rows, 'I1').targetSub, row(I.rows, 'I1').blocks.map((b) => b.t), row(I.rows, 'I1').cls], ['High', 'In progress', 'Oct 23', 'in 10 days', ['KR-M1'], 'raid-tr raid-att-bad']);
    s.eq('I2 from A3', row(I.rows, 'I2').from, 'From A3, proved wrong Oct 11');
    s.eq('none resolved', I.hasDone, false);
  } else {
    s.eq('order', tags(I.rows), ['I1', 'I2', 'I3']);
    const i1 = row(I.rows, 'I1');
    s.eq('I1', [i1.priWord, /t-bad/.test(i1.priCls), i1.stWord, i1.raised, i1.raisedSub, i1.target, i1.targetSub, i1.blocks.map((b) => b.t), i1.next, i1.cls],
      ['High', true, 'In progress', 'Oct 9', 'Open 4 days', 'Oct 16', 'in 3 days', ['KR1', 'SG-A2'], 'Next: Pull cell 7 and check PTL contact pressure with pressure film', 'raid-tr raid-att-bad']);
    s.eq('I1 from a risk', i1.from, 'From a risk that happened: “Cell 7 runs 40 mV above the stack average”');
    s.eq('I2 from an assumption', row(I.rows, 'I2').from, 'From A3, proved wrong Oct 12');
    const i3 = row(I.rows, 'I3');
    s.eq('I3 overdue, low', [i3.from, i3.target, i3.targetSub, i3.targetCls, i3.priCls, i3.cls], ['From D3, 1% H₂-in-O₂ calibration gas', 'Oct 12', '1 day overdue', 'sub tx-bad strong', 'pill', 'raid-tr raid-att-warn']);
    s.eq('one resolved, folded', [I.hasDone, I.doneRows.length, I.doneLabel], [true, 0, 'Show 1 resolved issue']);
    s.click('Show 1 resolved issue');
    const i4 = row(V().i.doneRows, 'I4');
    s.eq('I4', [i4.stWord, i4.raisedSub, i4.next, i4.cls], ['Resolved', 'Resolved Sep 29', 'Resolved: Replaced with the stainless fixture; the stack held 30 bar on September 30', 'raid-tr raid-done']);
    s.eq('to hide', V().i.doneLabel, 'Hide 1 resolved issue');
    s.click(i1.from);
    s.eq('a risk that happened opens it in the FMEA', [s.c.state.raid_sec, s.c.state.fmea_focus], ['r', 'r_el_cell7']);
  }
  item('i', 2).target = T(); s.render();
  s.eq('due today: not overdue yet', [row(V().i.rows, 'I2').targetSub, row(V().i.rows, 'I2').targetCls, /raid-att/.test(row(V().i.rows, 'I2').cls)], ['today', 'sub', false]);
  s.clean('issues');
});

s.step('an issue moves on: in progress, resolved (how), open again', () => {
  fresh();
  s.eq('an open issue can be marked in progress; one in progress cannot', [menuItems('I2').indexOf('Mark in progress') >= 0, menuItems('I1').indexOf('Mark in progress') >= 0], [true, false]);
  menu('I2', 'Mark in progress');
  s.eq('in progress', item('i', 2).status, 'progress');
  s.expect('I2 is in progress.');
  menu('I2', 'Resolve…');
  s.eq('its sheet, Resolved chosen', [sheet().d.status, V().item.isResolved], ['resolved', true]);
  s.click(pri('Save'));
  s.expect('Say how it was resolved.');
  s.type('How it was resolved', 'Moved the coating trials to stand 3', IN);
  s.click(pri('Save'));
  let i2 = item('i', 2);
  s.eq('resolved', [i2.status, i2.resolvedOn, i2.resolution], ['resolved', T(), 'Moved the coating trials to stand 3']);
  s.ok(tags(V().i.rows).indexOf('I2') < 0, 'out of the open list');
  s.click(V().i.doneLabel);
  s.ok(tags(V().i.doneRows).indexOf('I2') >= 0, 'in the resolved list');
  item('i', 2).resolvedOn = T() - 3; s.render();
  s.click(row(V().i.doneRows, 'I2').title);
  s.click(pri('Save'));
  s.eq('saved again: it keeps the day it was resolved', [item('i', 2).status, item('i', 2).resolvedOn], ['resolved', T() - 3]);
  s.click(row(V().i.doneRows, 'I2').title);
  s.click('Open', { within: 'Status' });
  s.click(pri('Save'));
  i2 = item('i', 2);
  s.eq('open again from its sheet: the resolution goes', [i2.status, i2.resolution, 'resolvedOn' in i2], ['open', '', false]);
  menu('I2', 'Resolve…');
  s.type('How it was resolved', 'Stand 3 it is', IN);
  s.click(pri('Save'));
  menu('I2', 'Reopen');
  i2 = item('i', 2);
  s.eq('open again', [i2.status, 'resolvedOn' in i2, i2.resolution], ['open', false, '']);
  s.expect('I2 is open again.');
  s.clean('issue status');
});

s.step('raise an issue by hand: priority, owner, fix-by day, next step, what it blocks', () => {
  fresh();
  s.click('Raise an issue', { within: 'raid-issues' });
  s.eq('a new issue', [V().item.title, sheet().d.priority, sheet().d.status, sheet().d.owner], ['New issue', 'med', 'open', ME]);
  s.eq('Medium and Open chosen', [V().item.pri.map((p) => p.on), V().item.sts.map((p) => p.on)], [['false', 'true', 'false'], ['true', 'false', 'false']]);
  const open = (doc().stageGates || []).filter((g) => g.objectiveId === OBJ && RD.classifyGate(g, T()).indexOf('passed') !== 0);
  const krs = (doc().keyResults || []).filter((r) => r.objectiveId === OBJ);
  s.eq('what it can block: the stage-gates still to pass, and the key results', [V().item.blockOpts.length, V().item.blockOpts.filter((o) => /^Stage-gate, due /.test(o.sub)).length, V().item.blockOpts.filter((o) => o.sub === 'Key result').length], [open.length + krs.length, open.length, krs.length]);
  s.ok(open.length > 0 && open.length < (doc().stageGates || []).filter((g) => g.objectiveId === OBJ).length, 'one passed already, left out');
  s.click(pri('Raise issue'));
  s.expect('Say what the issue is.');
  s.type('What’s wrong', 'The stand’s chiller trips at 80 °C', IN);
  s.click('High', { within: 'Priority' });
  s.type('Owner', 'ken@celadyne.com', IN);
  s.type('Fix by', '2026-10-21', IN);
  s.type('Next step', 'Swap the chiller relay', IN);
  const opt = V().item.blockOpts[0], opt2 = V().item.blockOpts[1];
  s.check('~' + opt.label, true, IN);
  s.check('~' + opt2.label, true, IN);
  s.eq('two ticked', V().item.blockOpts.filter((o) => o.on).length, 2);
  s.check('~' + opt2.label, false, IN);
  s.click(pri('Raise issue'));
  const it = item('i', SALES ? 3 : 5);
  s.eq('stored', [it.title, it.priority, it.owner, it.target, it.next, it.status, it.raised, it.raisedBy, it.from, it.resolution], ['The stand’s chiller trips at 80 °C', 'high', 'ken@celadyne.com', day('2026-10-21'), 'Swap the chiller relay', 'open', T(), ME, null, '']);
  s.eq('blocks the first option only', it.blocks.length, 1);
  s.eq('the shape', keys(it), ['blocks', 'detail', 'from', 'iid', 'next', 'no', 'objectiveId', 'owner', 'priority', 'raised', 'raisedBy', 'resolution', 'status', 'target', 'title']);
  s.ok(row(V().i.rows, 'I' + it.no).blocks.length === 1, 'shown');
  if (!SALES) {
    /* a gate passed since stays on the list while the issue blocks it, so it can be taken off */
    s.click('Show 1 resolved issue');
    s.click(row(V().i.doneRows, 'I4').title);
    const passed = V().item.blockOpts.find((o) => o.on);
    s.eq('I4 still lists its passed gate, ticked', [passed && passed.label.slice(0, 5), passed && passed.sub], ['SG-A1', 'Stage-gate, passed']);
  }
  s.clean('raise by hand');
});

/* ================================================================= dependencies */
s.step('dependencies: most urgent first; where each comes from; what others need from us', () => {
  fresh();
  const D = V().d;
  if (SALES) {
    s.eq('order: ours and the orders together', tags(D.rows), ['D2', 'PO-1042', 'PO-1043', 'PO-1041', 'PO-1038', 'D1']);
    const d2 = row(D.rows, 'D2'), d1 = row(D.rows, 'D1');
    s.eq('D2 late', [d2.stWord, d2.why, d2.exp, d2.need, d2.srcName, d2.srcSub, d2.cls], ['Late', '6 days after you need it', 'Promised Nov 12', 'Nov 6', 'Ironwood Industrial', 'Outside the company', 'raid-tr raid-att-bad']);
    s.eq('D1 on a stage-gate in Execution', [d1.stWord, d1.why, d1.exp, d1.srcTag, d1.srcSub], ['On track', '7 days to spare', 'Planned Nov 13', 'SG-A2', 'Qualify the 10-cell short stack for durability testing · Execution']);
    const po = row(D.rows, 'PO-1042');
    s.eq('an order, read from the Orders tab', [/^For \S/.test(po.note), po.srcSub, po.more.has, po.canEdit], [true, 'Delivers it · Execution', false, false]);
    s.ok(!s.has((el) => el.attrs['aria-haspopup'] === 'menu', { within: po.k }) && s.has('PO-1042', { within: po.k }), 'no menu on an order');
    /* a cancelled order is no longer something it needs; an order past its step's day is late */
    const o42 = Object.keys(s.c.D.orders.orders).map((k) => s.c.D.orders.orders[k]).find((o) => o.no === 1042 || o.no === '1042');
    o42.cancelled = { day: T(), by: ME, why: 'The customer withdrew' }; s.c.D.version = (s.c.D.version || 0) + 1; s.render();
    s.eq('cancelled: gone', [tags(V().d.rows).indexOf('PO-1042') < 0, card('d').n, card('d').sub], [true, '5', '1 late and 1 at risk']);
    delete o42.cancelled; s.c.D.today = T() + 3; s.c.D.version += 1; s.render();
    s.eq('three days on, two orders are late', [V().d.rows.filter((r) => /^raid-o-/.test(r.k) && /raid-att-bad/.test(r.cls)).map((r) => r.tag), card('d').sub], [['PO-1042', 'PO-1043'], '3 late and 1 at risk']);
    s.eq('nobody needs anything from this one', [D.hasOthers, D.othersCount], [false, '0']);
    s.expect('No other objective has a dependency on this one.');
    s.expect('Orders show where each one is, from the Orders tab.');
  } else {
    s.eq('order', tags(D.rows), ['D2', 'D1', 'D3', 'D4']);
    const r = (t) => { const x = row(D.rows, t); return [x.stWord, x.why, x.exp, x.need, x.srcTag, x.srcName, x.srcSub, x.cls]; };
    s.eq('D2 late', r('D2'), ['Late', '4 days after you need it', 'Planned Nov 6', 'Nov 2', 'SG-A3', '50 m continuous run', 'Run full roll-to-roll membrane production · Execution', 'raid-tr raid-att-bad']);
    s.eq('D1 at risk', r('D1'), ['At risk', 'Its gate is 5 days overdue', 'Planned Oct 8', 'Oct 30', 'SG-A1', 'Second-source bipolar plate trial', 'Lock Tera 25-30-R5 components · Execution', 'raid-tr raid-att-warn']);
    s.eq('D3 on track', r('D3'), ['On track', '5 days to spare', 'Promised Oct 21', 'Oct 26', '', 'Basin Specialty Gases', 'Outside the company', 'raid-tr']);
    s.eq('D4 delivered', r('D4'), ['Delivered', 'Passed Oct 9', 'Passed Oct 9', 'Oct 15', 'SG-A2', 'PTL spec review', 'Lock Tera 25-30-R5 components · Execution', 'raid-tr raid-done']);
    s.eq('what others need from us: Sales\' dependency, then the orders this objective delivers', D.others.map((o) => [o.what, o.gateTag, o.stWord]),
      [['500 h durability data for the pilot proposals', 'SG-A2', 'On track']].concat(D.others.slice(1).map((o) => [o.what, o.gateTag, o.stWord])));
    const in1 = D.others[0];
    s.eq('Sales\' dependency', [in1.who, in1.whoSub, in1.gateName, in1.need, in1.ours, in1.why], ['Close three utility pilot agreements', 'Sales · Business Development · Sam', 'Durability screen, 500 h', 'Nov 20', 'Planned Nov 13', '7 days to spare']);
    s.eq('the orders it delivers', D.others.slice(1).map((o) => o.gateTag), ['PO-1038', 'PO-1043', 'PO-1042']);
    s.ok(D.others.slice(1).every((o) => /^Ships to /.test(o.gateName) && /^Sales · /.test(o.whoSub)), 'each to its customer, for Sales');
    s.expect('Worked out from their dependencies on this objective’s stage-gates, and from the orders it delivers.');
  }
  s.expect('Late: it comes after you need it. At risk: 3 days or less to spare, its gate is overdue, or it has no date.');
  s.clean('dependencies');
});

s.step('add a dependency on another objective\'s stage-gate: where it would stand, as you type', () => {
  fresh();
  s.click('Add dependency', { within: 'raid-dependencies' });
  s.eq('a new dependency, from another objective', [V().item.title, sheet().d.srcKind, V().item.isGate], ['New dependency', 'gate', true]);
  const left = s.c.D.portfolio.objectives.filter((o) => o.id !== OBJ && !s.ns.SAFE.endOf(s.c, o.id)).map((o) => o.id);   // not one that has ended (December 22)
  s.eq('every other objective still open offered, this one not', V().item.objOpts.map((o) => o.v).slice(1).sort(), left.sort());
  const SRC_OBJ = SALES ? 'OBJ-EL-2026Q4-01' : 'OBJ-EL-2026Q4-02', GATE = SALES ? 'SG-EL-2026Q4-01-3' : 'SG-EL-2026Q4-02-3';
  s.eq('gates wait for an objective', V().item.gateOpts.map((o) => o.label), ['Pick an objective first']);
  s.eq('nothing to preview yet', V().item.hasPreview, false);
  s.click(pri('Add dependency'));
  s.expect('Say what this objective needs.');
  s.type('What this objective needs', 'Frozen drawings for the rebuild', IN);
  s.click(pri('Add dependency'));
  s.expect('Pick the stage-gate it comes from.');
  s.type('Objective', SRC_OBJ, IN);
  s.eq('its gates, with when each is due', V().item.gateOpts.map((o) => o.label), SALES
    ? ['Pick its stage-gate', 'SG-A1 · Build and leak-test the stack, passed', 'SG-A2 · Durability screen, 500 h, due Nov 13', 'SG-B1 · Post-test teardown and SEM, due Dec 4', 'SG-B2 · Failure-mode review, due Dec 15', 'SG-A3 · 1,000 h endurance hold, due Dec 18']
    : ['Pick its stage-gate', 'SG-A1 · Second-source bipolar plate trial, due Oct 8', 'SG-A2 · PTL spec review, passed', 'SG-A3 · Design freeze sign-off, due Nov 20']);
  s.type('~The stage-gate that delivers it', GATE, IN);
  s.click(pri('Add dependency'));
  s.expect('Say when you need it.');
  s.type('We need it by', '2026-11-13', IN);
  if (!SALES) s.expect('Design freeze sign-off (SG-A3) is planned Nov 20. You need it by Nov 13: late, 7 days after you need it.');
  s.click(pri('Add dependency'));
  s.expect('Dependency added.');
  const x = item('d', SALES ? 3 : 5);
  s.eq('stored', [x.what, x.src, x.neededBy, x.owner, x.note, x.objectiveId], ['Frozen drawings for the rebuild', { kind: 'gate', id: GATE }, day('2026-11-13'), ME, '', OBJ]);
  s.eq('the shape', keys(x), ['did', 'neededBy', 'no', 'note', 'objectiveId', 'owner', 'src', 'what']);
  s.ok(tags(V().d.rows).indexOf('D' + x.no) >= 0, 'in the table');
  /* the picker leaves out what Execution and Sales don't show: tentative work */
  s.click('Add dependency', { within: 'raid-dependencies' });
  s.c.D.portfolio.commitState = (s.c.D.portfolio.commitState || []).concat([{ id: 'CS-T', kind: 'objective', itemId: SRC_OBJ, status: 'tentative', at: T() }]);
  s.render();
  s.ok(V().item.objOpts.every((o) => o.v !== SRC_OBJ), 'a tentative objective is not offered');
  s.c.closeAllSheets(); s.render();
  s.clean('add gate dependency');
});

s.step('a dependency outside the company: who, the day promised; received, or not after all', () => {
  fresh();
  s.click('Add dependency', { within: 'raid-dependencies' });
  s.click('Outside the company', { within: 'Where it comes from' });
  s.eq('outside', [sheet().d.srcKind, V().item.isOutside], ['outside', true]);
  s.type('What this objective needs', 'Gold-plated end plates', IN);
  s.type('We need it by', '2026-10-30', IN);
  s.click(pri('Add dependency'));
  s.expect('Say who it comes from.');
  s.type('Who', 'Basin Plating', IN);
  s.type('They promised it by', '2026-10-20', IN);
  s.expect('Basin Plating: promised Oct 20. You need it by Oct 30: on track, 10 days to spare.');
  s.click(pri('Add dependency'));
  const no = SALES ? 3 : 5, x = item('d', no), T0 = 'D' + no;
  s.eq('stored', [x.src, x.neededBy], [{ kind: 'outside', name: 'Basin Plating', promised: day('2026-10-20') }, day('2026-10-30')]);
  menu(T0, 'Mark received');
  s.eq('received today', [item('d', no).received, row(V().d.rows, T0).stWord, row(V().d.rows, T0).why], [T(), 'Delivered', 'Received Oct 13']);
  s.expect(T0 + ' received.');
  menu(T0, 'Not received yet');
  s.eq('not after all', ['received' in item('d', no), row(V().d.rows, T0).stWord], [false, 'On track']);
  s.ok(menuItems('D1').indexOf('Mark received') < 0, 'a dependency on a stage-gate is received when the gate passes');
  s.clean('outside dependency');
});

s.step('a late or at-risk dependency can raise an issue; one on track cannot', () => {
  fresh();
  const late = 'D2', ok = SALES ? 'D1' : 'D3';
  s.ok(menuItems(ok).indexOf('Raise an issue…') < 0, 'on track: no');
  const what = item('d', 2).what, why = row(V().d.rows, late).why;
  menu(late, 'Raise an issue…');
  s.eq('the issue starts from it', [sheet().d.title, sheet().d.priority, sheet().d.from], [what + ': ' + why.charAt(0).toLowerCase() + why.slice(1), 'high', { kind: 'dependency', did: item('d', 2).did }]);
  s.expect('Raised from D2, ' + what + '.');
  s.click(pri('Raise issue'));
  const it = items('i').find((i) => i.from && i.from.kind === 'dependency' && i.from.did === item('d', 2).did);
  s.eq('raised', row(V().i.rows, 'I' + it.no).from, 'From D2, ' + what);
  if (SALES) { item('d', 1).neededBy = day('2026-11-15'); s.render(); }
  s.eq('D1 at risk', row(V().d.rows, 'D1').stWord, 'At risk');
  menu('D1', 'Raise an issue…');
  s.eq('at risk: a medium issue', [sheet().d.priority, sheet().d.from], ['med', { kind: 'dependency', did: item('d', 1).did }]);
  s.clean('dependency issue');
});

if (!SALES) s.step('what others need from us leaves out objectives that are tentative, ended or deleted', () => {
  fresh();
  const n = () => V().d.others.filter((o) => /^raid-in-/.test(o.k)).length;
  s.eq('Sales\' needs the 500 h screen', n(), 1);
  const P = s.c.D.portfolio;
  P.commitState = (P.commitState || []).concat([{ id: 'CS-T', kind: 'objective', itemId: 'OBJ-BD-2026Q4-01', status: 'tentative', at: T() }]); s.render();
  s.eq('tentative in Planning', n(), 0);
  P.commitState = P.commitState.filter((r) => r.id !== 'CS-T'); s.render();
  s.eq('committed again', n(), 1);
  const bdd = s.c.D.docs['BIZ-DIV-BD'];
  if (!Array.isArray(bdd.objectiveState)) bdd.objectiveState = [];
  bdd.objectiveState.push({ objectiveId: 'OBJ-BD-2026Q4-01', status: 'achieved', endedDay: T() }); s.render();
  s.eq('ended', n(), 0);
  bdd.objectiveState.pop(); s.render();
  P.objectives = P.objectives.filter((o) => o.id !== 'OBJ-BD-2026Q4-01'); s.render();
  s.eq('deleted', n(), 0);
  s.clean('inbound');
});

/* ================================================================ delete */
s.step('delete: from a menu or the sheet, after asking; a number is not given out again', () => {
  fresh();
  menu('A2', 'Delete');
  s.eq('asks first', [s.c.state.dlg.kind, s.c.state.dlg.title, s.c.state.dlg.body, s.c.state.dlg.ok], ['confirm', 'Delete A2?', 'This can’t be undone. Its number isn’t given out again.', 'Delete assumption']);
  s.click('Cancel', { within: 'Delete A2?' });
  s.ok(!!item('a', 2), 'kept on Cancel');
  menu('A2', 'Delete');
  s.click('Delete assumption', { within: 'Delete A2?' });
  s.ok(!item('a', 2), 'deleted');
  s.expect('A2 deleted.');
  s.click('Add assumption', { within: 'raid-assumptions' });
  s.type('~What the plan takes as true', 'Another', IN);
  s.click(pri('Add assumption'));
  s.eq('the next number, not A2 again', items('a').map((a) => a.no).sort((a, b) => a - b), SALES ? [1, 3, 4] : [1, 3, 4, 5]);
  const an = row(V().a.rows, SALES ? 'A4' : 'A5');
  s.eq('no check-by day', [an.check, an.checkSub, an.hasRides, an.hasHow, an.owner.name], ['—', '', false, false, 'Corey']);
  s.click(row(V().i.rows, 'I1').title);
  s.click('Delete issue', { within: 'Editor' });
  s.click('Delete issue', { within: 'Delete I1?' });
  s.eq('from its sheet: gone, the sheet closed', [!!item('i', 1), s.c.state.sheets.length], [false, 0]);
  s.ok(menuItems('D1').indexOf('Delete') >= 0, 'dependencies too');
  s.clean('delete');
});

s.step('an item deleted while its sheet is open: the sheet says so', () => {
  fresh();
  s.click(row(V().a.rows, 'A1').text);
  const aid = item('a', 1).aid;
  s.c.mutate((D) => RD.raidRemove(D.docs[DOC], 'a', aid), { msg: '' });
  s.render();
  s.eq('gone', [V().item.gone, V().item.title], [true, 'Gone']);
  s.expect('This assumption was deleted.');
  s.ok(!s.has(pri('Save')), 'nothing to save');
  s.clean('gone');
});

/* ============================================================ the Add menu */
s.step('the Add menu: a problem (FMEA), an assumption, an issue, a dependency; Escape closes a menu', () => {
  fresh();
  s.click('Add', { within: 'raid-log' });
  s.eq('items', s.all((el) => el.attrs.role === 'menuitem').map((el) => textOf(el).trim()), ['Problem (risk, FMEA)', 'Assumption', 'Issue', 'Dependency']);
  s.click(mi('Problem (risk, FMEA)'));
  s.eq('the FMEA\'s own sheet', [sheet().kind, sheet().data.rid], ['fmea.edit', '']);
  s.c.closeAllSheets(); s.render();
  [['Assumption', 'a'], ['Issue', 'i'], ['Dependency', 'd']].forEach(([w, k]) => {
    s.click('Add', { within: 'raid-log' });
    s.click(mi(w));
    s.eq('new ' + w, [sheet().kind, sheet().data.k, sheet().data.id], ['raid.item', k, '']);
    s.c.closeAllSheets(); s.render();
  });
  s.click('More actions for A1');
  s.ok(!!s.c.state.menu, 'open');
  s.key((el) => !!el.on.onKeyDown && /\braid-mw\b/.test(el.attrs.class || '') && /\braid-hot\b/.test(el.attrs.class || ''), 'Escape');
  s.eq('Escape closes it', s.c.state.menu, '');
  s.clean('add menu');
});

/* ============================================================== read-only */
s.step('read-only: everything shown, nothing to change', () => {
  fresh();
  const snap = JSON.stringify([doc().assumptions, doc().issues, doc().dependencies]);
  setRo(true);
  goRaid();
  s.ok(s.c.isRo(), 'read-only');
  s.ok(!s.has('Add', { within: 'raid-log' }) && !s.has('Add assumption') && !s.has('Raise an issue') && !s.has('Add dependency'), 'nothing to add');
  s.ok(!s.has('~More actions for A') && !s.has('~More actions for I') && !s.has('~More actions for D'), 'no row menus');
  s.ok(!s.has('~It happened: raise an issue'), 'no lightning');
  s.ok(!s.has('Edit assumption') && !s.has('Edit issue') && !s.has('Edit dependency'), 'names are not buttons');
  s.ok(s.has(items('a')[0].text) && s.has(items('i')[0].title), 'the log is all there');
  s.eq('data untouched', JSON.stringify([doc().assumptions, doc().issues, doc().dependencies]), snap);
  setRo(false);
  s.clean('read-only');
});

/* ================================================================== search */
s.step('the header search finds assumptions, issues and dependencies, and highlights the one chosen', () => {
  fresh();
  const Q = SALES ? 'ironwood' : 'Calibration';
  s.c.setState({ raid_sec: 'a' }); s.render();
  s.type('Search', Q);
  const g = s.vals.sh.search.groups.find((x) => x.label === 'RAID log');
  const want = SALES ? [['Ironwood signs before its year-end spending freeze', 'Assumption A3 in ' + OBJ_NAME], ['Ironwood’s pilot waits for its February board meeting', 'Issue I2 in ' + OBJ_NAME], ['Ironwood’s feeder hosting-capacity study', 'Dependency D2 in ' + OBJ_NAME]]
    : [['The 1% H₂-in-O₂ calibration gas is back-ordered', 'Issue I3 in ' + OBJ_NAME], ['1% H₂-in-O₂ calibration gas', 'Dependency D3 in ' + OBJ_NAME]];
  s.eq('a RAID log group', g && g.items.map((r) => [r.label, r.sub]), want);
  const k = SALES ? 'i' : 'd', x = SALES ? item('i', 2) : item('d', 3);
  s.click('~' + want[1][1], { within: 'Search results' });
  s.eq('its RAID log, every part shown, the item highlighted', [s.c.state.objId, s.c.state.tab, s.c.state.raid_sec, s.c.state.raid_focus], [OBJ, 'risks', '', k + ':' + (SALES ? x.iid : x.did)]);
  const r = (SALES ? V().i.rows : V().d.rows).find((y) => y.focus);
  s.ok(r && /is-focus/.test(r.cls), 'marked and focused');
  s.advance(5000);
  s.type('Search', Q);
  s.click('~' + want[0][1], { within: 'Search results' });
  const k0 = want[0][1].split(' ')[0] === 'Assumption' ? 'a' : 'i', x0 = SALES ? item('a', 3) : item('i', 3);
  s.advance(4000);
  s.eq('a second one stays highlighted when the first one\'s time is up', s.c.state.raid_focus, k0 + ':' + (SALES ? x0.aid : x0.iid));
  s.advance(5000);
  s.eq('the highlight clears after a few seconds', s.c.state.raid_focus, '');
  if (!SALES) {
    /* from another objective in the division, and a resolved issue shows the resolved list */
    s.c.setState({ objId: 'OBJ-EL-2026Q4-02' }); s.render();
    s.type('Search', 'leak-test');
    s.click('~Issue I4 in ' + OBJ_NAME, { within: 'Search results' });
    s.eq('its objective', [s.c.state.objId, s.c.state.raid_focus], [OBJ, 'i:' + item('i', 4).iid]);
    s.ok(V().i.showDone && V().i.doneRows.some((y) => y.focus), 'the resolved list opens to show it');
  }
  /* the objective filtered out of the list: the filters clear to show it */
  s.c.setState({ fQuarter: '2027Q1' }); s.render();
  const listed = () => (s.c.ctx.objs || []).some((o) => o.id === OBJ);
  const before = listed();
  s.type('Search', SALES ? 'Tamarack' : 'calibration');
  s.click('~' + (SALES ? 'Issue I1 in ' : 'Dependency D3 in ') + OBJ_NAME, { within: 'Search results' });
  s.eq('the filters cleared, the objective listed and shown', [before, s.c.state.fQuarter, listed(), s.c.state.objId, s.c.state.tab], [false, '', true, OBJ, 'risks']);
  /* an item of an objective that isn't listed here is left out; the others are still found */
  const O3 = SALES ? 'OBJ-BD-2027Q1-01' : 'OBJ-EL-2027Q1-01';
  doc().issues.unshift({ iid: 'i_hidden_1', objectiveId: O3, no: 1, title: 'Hidden ' + Q, priority: 'low', status: 'open', blocks: [], from: null });
  s.c.D.portfolio.commitState = (s.c.D.portfolio.commitState || []).concat([{ id: 'CS-O3', kind: 'objective', itemId: O3, status: 'tentative', at: T() }]);
  s.type('Search', Q);
  const g3 = s.vals.sh.search.groups.find((x) => x.label === 'RAID log');
  s.eq('a tentative objective\'s item left out, the rest found', g3 && g3.items.map((r) => r.label), want.map((w) => w[0]));
  s.c.D.portfolio.commitState = s.c.D.portfolio.commitState.filter((r) => r.id !== 'CS-O3');
  doc().issues.shift();
  /* a tentative objective is out of Execution and Sales, and so is its log */
  s.c.D.portfolio.commitState = (s.c.D.portfolio.commitState || []).concat([{ id: 'CS-T', kind: 'objective', itemId: OBJ, status: 'tentative', at: T() }]);
  s.type('Search', Q);
  s.ok(!s.vals.sh.search.groups.some((g) => g.label === 'RAID log'), 'a tentative objective\'s log is not found');
  s.c.D.portfolio.commitState = s.c.D.portfolio.commitState.filter((r) => r.id !== 'CS-T');
  s.type('Search', 'nothing like this');
  s.ok(!s.vals.sh.search.groups.some((x) => x.label === 'RAID log'), 'no group when nothing matches');
  s.clean('search');
});

/* ============================================================ a document from before */
s.step('a division document from before the RAID log: empty parts, and the first item makes the lists', () => {
  fresh();
  ['assumptions', 'issues', 'dependencies', 'raidSeq'].forEach((k) => { delete doc()[k]; });
  s.render();
  s.eq('nothing yet', [card('a').sub, card('i').sub, V().a.has, V().i.has], ['None yet', 'None yet', false, false]);
  s.expect('No assumptions yet. Add what the plan takes as true before anyone has checked it.');
  s.expect('No issues yet. Raise one when something goes wrong, or from a risk that happened.');
  s.click('Raise an issue', { within: 'raid-issues' });
  s.type('What’s wrong', 'First', IN);
  s.click(pri('Raise issue'));
  s.eq('the list and the numbering made', [doc().issues.length, doc().issues[0].no, doc().raidSeq], [1, 1, { [OBJ]: { i: 1 } }]);
  s.clean('from before');
});

s.step('Proved wrong… from an assumption\'s sheet opens over it; Back returns to it', () => {
  fresh();
  s.click(row(V().a.rows, 'A1').text);
  s.click('Proved wrong…', { within: 'raid-item' });
  s.eq('over the assumption', s.c.state.sheets.map((x) => x.kind), ['raid.item', 'raid.wrong']);
  s.click('Back', { within: 'Editor' });
  s.eq('back on it', [s.c.state.sheets.length, sheet().kind, sheet().data.id], [1, 'raid.item', item('a', 1).aid]);
  s.clean('wrong from the sheet');
});

s.step('edit: each sheet starts from what is stored, and saves back', () => {
  fresh();
  /* an assumption */
  const a1 = JSON.parse(JSON.stringify(item('a', 1)));
  s.click(row(V().a.rows, 'A1').text);
  s.eq('as stored', [sheet().d.text, sheet().d.rides, sheet().d.how, sheet().d.owner, sheet().d.checkBy], [a1.text, a1.rides, a1.how, a1.owner, SALES ? '2026-11-06' : '2026-11-13']);
  s.type('~What the plan takes as true', a1.text + ' (at 80 °C)', IN);
  s.click(pri('Save'));
  s.expect('Saved.');
  s.eq('saved, the rest as it was', [item('a', 1).text, item('a', 1).checkBy, item('a', 1).status, item('a', 1).rides, s.c.state.sheets.length], [a1.text + ' (at 80 °C)', a1.checkBy, 'check', a1.rides, 0]);
  /* someone switched off still shows as the owner of what they own */
  item('a', 1).owner = 'lena@celadyne.com'; s.render();
  s.click(row(V().a.rows, 'A1').text);
  const ppl = V().item.people;
  s.ok(ppl.some((p) => p.v === 'lena@celadyne.com'), 'its owner is offered though switched off');
  s.eq('by name', ppl.map((p) => p.label), ppl.map((p) => p.label).slice().sort((x, y) => x.localeCompare(y)));
  s.c.closeAllSheets(); s.render();
  const ob = s.c.D.portfolio.objectives.find((o) => o.id === OBJ);
  ob.owner = (Array.isArray(ob.owner) ? ob.owner : [ob.owner]).concat(['guest@partner.com']); s.render();
  s.click('Add assumption', { within: 'raid-assumptions' });
  s.ok(V().item.people.some((p) => p.v === 'guest@partner.com') && !V().item.people.some((p) => p.v === 'lena@celadyne.com'), 'an objective\'s owner is offered, roster or not; someone switched off is not');
  s.c.closeAllSheets(); s.render();
  /* an issue */
  const i2 = JSON.parse(JSON.stringify(item('i', 2)));
  s.click(row(V().i.rows, 'I2').title);
  s.eq('as stored', [sheet().d.title, sheet().d.priority, sheet().d.status, sheet().d.target, sheet().d.next, sheet().d.blocks, sheet().d.from], [i2.title, i2.priority, i2.status, SALES ? '2026-10-30' : '2026-10-20', i2.next, i2.blocks, i2.from]);
  s.click('High', { within: 'Priority' });
  s.click(pri('Save'));
  s.eq('saved', [item('i', 2).priority, item('i', 2).from, item('i', 2).raised, 'resolvedOn' in item('i', 2)], ['high', i2.from, i2.raised, false]);
  /* a dependency outside */
  const OUT = SALES ? 'D2' : 'D3', od = JSON.parse(JSON.stringify(item('d', SALES ? 2 : 3)));
  s.click(row(V().d.rows, OUT).what);
  s.eq('outside, as stored', [sheet().d.srcKind, sheet().d.srcName, sheet().d.srcPromised, sheet().d.neededBy, V().item.isOutside, V().item.kinds.map((k) => k.on)], ['outside', od.src.name, SALES ? '2026-11-12' : '2026-10-21', SALES ? '2026-11-06' : '2026-10-26', true, ['false', 'true']]);
  s.type('They promised it by', SALES ? '2026-11-04' : '2026-10-25', IN);
  s.expect(SALES ? 'Ironwood Industrial: promised Nov 4. You need it by Nov 6: at risk, only 2 days to spare.' : 'Basin Specialty Gases: promised Oct 25. You need it by Oct 26: at risk, only 1 day to spare.');
  s.click(pri('Save'));
  s.eq('saved', [item('d', od.no).src, row(V().d.rows, OUT).why], [{ kind: 'outside', name: od.src.name, promised: day(SALES ? '2026-11-04' : '2026-10-25') }, SALES ? 'Only 2 days to spare' : 'Only 1 day to spare']);
  /* a dependency on a stage-gate: its objective found from the gate */
  s.click(row(V().d.rows, 'D1').what);
  s.eq('on a stage-gate', [sheet().d.srcKind, V().item.srcObj, sheet().d.srcGate, V().item.isGate], ['gate', SALES ? 'OBJ-EL-2026Q4-01' : 'OBJ-EL-2026Q4-02', SALES ? 'SG-EL-2026Q4-01-2' : 'SG-EL-2026Q4-02-2', true]);
  s.expect(SALES ? 'Durability screen, 500 h (SG-A2) is planned Nov 13. You need it by Nov 20: on track, 7 days to spare.' : 'Second-source bipolar plate trial (SG-A1) is planned Oct 8. You need it by Oct 30: at risk, its gate is 5 days overdue.');
  s.clean('edit');
});

s.step('every way a dependency can stand, in words', () => {
  fresh();
  const L = doc().dependencies, t = T();
  const add = (no, src, need) => L.push({ did: 'd_w' + no, objectiveId: OBJ, no: no, what: 'Thing ' + no, src: src, neededBy: need, owner: '', note: '' });
  const G = SALES ? 'SG-EL-2026Q4-01-3' : 'SG-EL-2026Q4-02-3';
  s.c.D.docs['EXEC-DIV-EL'].stageGates.find((g) => g.id === G).plannedDate = null;
  add(11, { kind: 'gate', id: 'SG-GONE' }, t + 20);
  add(12, { kind: 'gate', id: G }, t + 20);
  add(13, { kind: 'outside', name: 'Acme Seals' }, t + 20);
  add(14, { kind: 'outside', name: 'Acme Seals', promised: t - 2 }, t + 20);
  add(15, { kind: 'outside', name: 'Acme Seals', promised: t + 5 }, t - 1);
  add(16, { kind: 'outside', name: 'Acme Seals', promised: t + 8 }, t + 10);
  add(17, { kind: 'outside', name: 'Acme Seals', promised: t + 10 }, t + 10);
  add(18, { kind: 'outside', name: 'Acme Seals', promised: t + 4 }, null);
  s.render();
  const w = (tag) => { const r = row(V().d.rows, tag); return [r.stWord, r.why, r.exp, r.need]; };
  s.eq('its stage-gate deleted', w('D11').concat([row(V().d.rows, 'D11').srcName, row(V().d.rows, 'D11').srcSub, row(V().d.rows, 'D11').hasSrcTag]), ['At risk', 'Its stage-gate was deleted', '—', 'Nov 2', 'A stage-gate that was deleted', '', false]);
  s.eq('its stage-gate has no date', w('D12'), ['At risk', 'Its gate has no planned date', 'No planned date', 'Nov 2']);
  s.eq('no promise', w('D13'), ['At risk', 'No promised date', 'No promised date', 'Nov 2']);
  s.eq('the promise went by', w('D14'), ['At risk', 'Promised Oct 11, not here yet', 'Promised Oct 11', 'Nov 2']);
  s.eq('the day it was needed went by', w('D15'), ['Late', 'Needed Oct 12, not here yet', 'Promised Oct 18', 'Oct 12']);
  s.eq('two days to spare', w('D16'), ['At risk', 'Only 2 days to spare', 'Promised Oct 21', 'Oct 23']);
  s.eq('none to spare', w('D17'), ['At risk', 'No days to spare', 'Promised Oct 23', 'Oct 23']);
  s.eq('no day it is needed', w('D18'), ['On track', '', 'Promised Oct 17', '—']);
  s.click('Add dependency', { within: 'raid-dependencies' });
  s.type('Objective', SALES ? 'OBJ-EL-2026Q4-01' : 'OBJ-EL-2026Q4-02', IN);
  s.ok(/, no planned date$/.test(V().item.gateOpts.find((o) => o.v === G).label), 'the picker says it has no date');
  s.c.closeAllSheets(); s.render();
  s.eq('late first, then at risk by the day needed', tags(V().d.rows).filter((x) => /^D1\d$/.test(x)), ['D15', 'D16', 'D17', 'D11', 'D12', 'D13', 'D14', 'D18']);
  s.clean('words');
});

s.step('an objective\'s own dependency on its own stage-gate is not something others need from it', () => {
  fresh();
  const n0 = V().d.others.length;
  const own = (doc().stageGates || []).find((g) => g.objectiveId === OBJ && RD.classifyGate(g, T()).indexOf('passed') !== 0);
  doc().dependencies.push({ did: 'd_own', objectiveId: OBJ, no: 21, what: 'Its own gate', src: { kind: 'gate', id: own.id }, neededBy: T() + 60, owner: '', note: '' });
  s.render();
  s.eq('others: as before', V().d.others.length, n0);
  s.ok(tags(V().d.rows).indexOf('D21') >= 0, 'it is in We need');
  s.clean('own');
});

s.step('the cards and the head when there is nothing yet, nothing needing attention, all resolved, all delivered', () => {
  fresh();
  const O2 = SALES ? 'OBJ-BD-2027Q1-01' : 'OBJ-EL-2027Q1-01';
  s.c.setState({ objId: O2 }); s.render(); goRaid();
  s.eq('on it', s.c.state.objId, O2);
  const tone = (c) => /t-(\w+)/.exec(c)[1];
  const cs = () => V().head.cards.map((c) => [c.k, c.n, c.sub, tone(c.cls), c.hasAtt]);
  const hf = () => [fact().value, fact().detail, tone(fact().vcls)];
  s.eq('nothing logged', [V().head.count, V().head.lede], ['0 items', 'Nothing logged yet.']);
  s.eq('every card says so', cs(), [['r', '0', 'No problems yet', 'none', false], ['a', '0', 'None yet', 'none', false], ['i', '0', 'None yet', 'none', false], ['d', '0', 'None yet', 'none', false]]);
  s.eq('and the head', hf(), ['0', 'Nothing logged yet', 'none']);
  s.expect('Nothing recorded. Add what this objective needs from another objective or from outside, and when.');
  s.expect('No other objective has a dependency on this one.');
  /* an assumption to check later */
  s.click('Add assumption', { within: 'raid-assumptions' });
  s.type('~What the plan takes as true', 'The pilot site has 480 V service', IN);
  s.type('Check by', '2026-10-30', IN);
  s.click(pri('Add assumption'));
  s.eq('nothing needs attention', [V().head.count, V().head.lede, card('a').sub, tone(card('a').cls)], ['1 item', 'Nothing needs attention.', 'None overdue', 'ok']);
  s.eq('the head: none, of 1', hf(), ['0', 'need attention, of 1 item', 'ok']);
  /* an issue, low and not due yet */
  s.click('Raise an issue', { within: 'raid-issues' });
  s.type('What’s wrong', 'The site survey slipped a week', IN);
  s.click('Low', { within: 'Priority' });
  s.type('Fix by', '2026-10-27', IN);
  s.click(pri('Raise issue'));
  s.eq('open, neither high nor overdue', [card('i').n, card('i').sub, tone(card('i').cls), card('i').hasAtt], ['1', 'None high or overdue', 'warn', false]);
  /* resolved */
  menu('I1', 'Resolve…');
  s.type('How it was resolved', 'Surveyed on the 15th', IN);
  s.click(pri('Save'));
  s.eq('all resolved', [card('i').n, card('i').sub, tone(card('i').cls)], ['0', 'All resolved', 'ok']);
  s.expect('No open issues.');
  s.eq('the resolved one folded', V().i.doneLabel, 'Show 1 resolved issue');
  /* a dependency on track, then received */
  s.click('Add dependency', { within: 'raid-dependencies' });
  s.click('Outside the company', { within: 'Where it comes from' });
  s.type('What this objective needs', 'Transformer drawings', IN);
  s.type('Who', 'Idaho Power', IN);
  s.type('They promised it by', '2026-10-20', IN);
  s.type('We need it by', '2026-10-30', IN);
  s.click(pri('Add dependency'));
  s.eq('all on track', [card('d').n, card('d').sub, tone(card('d').cls)], ['1', 'All on track', 'ok']);
  RD.raidItems(doc(), 'd', O2)[0].neededBy = day('2026-10-22'); s.render();
  s.eq('two days to spare', [card('d').sub, tone(card('d').cls), V().head.lede], ['1 at risk', 'warn', '1 of them needs attention.']);
  s.eq('the head: amber', hf(), ['1', 'needs attention, of 3 items', 'warn']);
  RD.raidItems(doc(), 'd', O2)[0].neededBy = day('2026-10-30'); s.render();
  menu('D1', 'Mark received');
  s.eq('all delivered', [card('d').n, card('d').sub, tone(card('d').cls)], ['0', 'All delivered', 'ok']);
  /* the assumption's check-by day goes by */
  RD.raidItems(doc(), 'a', O2)[0].checkBy = T() - 1; s.render();
  s.eq('one needs attention', [V().head.lede, card('a').sub, tone(card('a').cls), card('a').att], ['1 of them needs attention.', '1 overdue', 'warn', '1 needs attention']);
  s.eq('the head: 1, of 3', hf(), ['1', 'needs attention, of 3 items', 'warn']);
  /* a high issue alone turns the head red; so does a late dependency alone */
  const iss = RD.raidItems(doc(), 'i', O2)[0];
  Object.assign(iss, { status: 'open', priority: 'high' }); delete iss.resolvedOn; s.render();
  s.eq('a high issue: red', hf(), ['2', 'need attention, of 3 items', 'bad']);
  Object.assign(iss, { status: 'resolved', resolvedOn: T() }); s.render();
  const dep = RD.raidItems(doc(), 'd', O2)[0];
  delete dep.received; dep.neededBy = T() - 1; s.render();
  s.eq('a late dependency: red', hf(), ['2', 'need attention, of 3 items', 'bad']);
  s.clean('settled');
});

s.step('the R card follows the FMEA: open risks by band, then nothing open', () => {
  fresh();
  const tone = (c) => /t-(\w+)/.exec(c)[1];
  const mine = doc().risks.filter((p) => p.objectiveId === OBJ);
  const worst = (p) => Math.max.apply(null, [0].concat(...p.modes.map((m) => m.effects.map((e) => e.causes.map((c) => RD.calcRpn(c.severity, c.occurrence, c.detection))))).flat(2));
  mine.filter((p) => RD.rpnBand(worst(p)) === 'high').forEach((p) => { p.status = 'resolved'; });
  s.render();
  if (!SALES) s.eq('the high one resolved: medium', [card('r').n, card('r').sub, tone(card('r').cls), card('r').hasAtt], ['1', '1 medium open, worst RPN 105', 'warn', false]);
  mine.forEach((p) => { p.status = 'resolved'; });
  s.render();
  s.eq('all resolved: nothing open', [card('r').n, card('r').sub, tone(card('r').cls), card('r').hasAtt], ['0', 'Nothing open', 'ok', false]);
  s.clean('r card');
});

s.step('a division document whose RAID lists were damaged loads with them empty, as every live load repairs it', () => {
  fresh();
  const d = { assumptions: {}, issues: null, dependencies: 'x', raidSeq: [] };
  s.ns.REPAIR.exec(d);
  s.eq('the lists and the numbering', [d.assumptions, d.issues, d.dependencies, d.raidSeq], [[], [], [], {}]);
  s.eq('the stranded scan can count it', RD.objectivePayloadCounts(d, OBJ).raid, 0);
});

if (SALES) s.step('Maintenance: an objective\'s RAID log left in another division\'s document is found and moved, its numbering with it', () => {
  fresh();
  const pt = () => s.c.D.docs['BIZ-DIV-PT'];
  pt().assumptions = (pt().assumptions || []).concat([{ aid: 'a_stray_7', objectiveId: OBJ, no: 7, text: 'Left behind', rides: '', owner: '', checkBy: null, how: '', status: 'check' }]);
  pt().raidSeq = Object.assign({}, pt().raidSeq || {}, { [OBJ]: { a: 7 } });
  s.render();
  s.click('Settings');
  s.click('Recover stranded execution data');
  s.flush(700);
  const rows = s.vals.sh.settings.recover.rows;
  s.ok(rows.some((r) => r.name === OBJ_NAME && /^1 RAID log item stranded in Partnerships/.test(r.text)), 'found, and said: ' + JSON.stringify(rows.map((r) => r.text)));
  s.click(s.has('Move it all here') ? 'Move it all here' : 'Move it all');   // one division, or All divisions
  s.flush(700);
  const a7 = item('a', 7);
  s.eq('moved here, numbered on from the higher count', [a7 && a7.text, doc().raidSeq[OBJ], (pt().assumptions || []).length, OBJ in (pt().raidSeq || {})], ['Left behind', { a: 7, i: 2, d: 2 }, 0, false]);
  s.c.closeAllSheets(); s.render();
  goRaid();
  s.ok(tags(V().a.rows).indexOf('A7') >= 0, 'in its RAID log');
  s.clean('stranded');
});

done();

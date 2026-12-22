/* Closing a quarter on the pages (December 22; claude/quarter-close-small-screens.md: C-1 B, C-2 A, C-3 B), by real clicks,
   on test/quarter.js's world: the sample with a quarter's end on top, on January 4, 2027.
     node test/sc_quarter.js out/Main.dc.html        and Sales-A, Plan-A, Mine-A, Orders-A
   Execution and Sales: the button beside what is still open from an earlier quarter, the sheet (each outcome, the key results
   that go on, what is copied, the dates), what saving it stores, the two objectives' pages, taking it back, who may do what,
   End objective once the quarter is over, two people in the sheet, and where a closed objective's copies must not turn up.
   Planning: the Overview's panel, and an objective that goes on from another. My Projects: both objectives' rows. Orders:
   who a new order is taken and delivered by.
   The engine itself is test/quarter.js; saving through the broker, live/e2e.js. */
const { Sim, done, textOf } = require('./dc');
const Q = require('./quarter.js');
const file = process.argv[2] || 'out/Main.dc.html';
let s = new Sim(file);
const APP = s.c.APP, SALES = APP === 'sales';
const J = (x) => JSON.parse(JSON.stringify(x));
const RD = s.ns.RD, F = s.ns.F;
const by = (l, id, k) => (l || []).find((x) => x && x[k || 'id'] === id);
const FC1 = 'OBJ-FC-2026Q4-01', FC2 = 'OBJ-FC-2026Q4-02', FC3 = 'OBJ-FC-2026Q4-03', EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', BD1 = 'OBJ-BD-2026Q4-01';
const CTO = 'corey@celadyne.com', CEO = 'dana@celadyne.com', ERIN = 'erin@celadyne.com', MAYA = 'maya@celadyne.com', SAM = 'sam@celadyne.com', KEN = 'ken@celadyne.com';
const Q1 = '2027Q1', Q4 = '2026Q4', DAY = (iso) => F.fromIso(iso);
const HOME = SALES ? 'DIV-BD' : 'DIV-FC', KEY = (d) => (d === 'DIV-BD' ? 'BIZ-' : 'EXEC-') + d;
const P = () => s.c.D.portfolio, obj = (id) => by(P().objectives, id), doc = (d) => s.c.D.docs[KEY(d || HOME)], end = (id) => RD.objectiveEndState(doc(obj(id).divisionId).objectiveState, id);
const say = () => (s.c.state.toasts || []).map((t) => t.text).slice(-1)[0] || '';
const sheet = () => s.c.sheet(), Sv = () => s.vals.qc.sheet;
/* by data-k: the pages' own names for their parts */
const K = (k) => (e) => e.attrs['data-k'] === k, one = (k) => s.all(K(k))[0] || null, T = (k) => { const e = typeof k === 'string' ? one(k) : k; return e ? textOf(e).replace(/\s+/g, ' ').trim() : null; };
const clickable = (q, o) => s.all(q, o).some((e) => e.on.onClick && !e.attrs.disabled);
/* the page in January, as the live one opens: today's quarter, picked by the page and not by a person (shellAutoQuarter) */
function jan(o) {
  o = o || {};
  s = new Sim(file);
  const C = s.c, D = C.D, W = Q.world(s.ns.RD);
  if (o.world) o.world(W);
  if (o.from) { W.P = J(o.from.P); W.orders = J(o.from.orders); Object.keys(W.docs).forEach((d) => { W.docs[d] = J(o.from.docs[KEY(d)] || W.docs[d]); }); }   // the same documents again, for another person: its ids are drawn anew each time
  D.portfolio = W.P; D.orders = W.orders; D.spec = W.spec; D.today = W.today; D.todayIso = F.iso(W.today); D.version = (D.version || 0) + 1;
  Object.keys(W.docs).forEach((d) => { if (D.docs[KEY(d)] || D.docs['EXEC-' + d] || APP === 'plan' || APP === 'mine' || APP === 'orders') D.docs[KEY(d)] = W.docs[d]; });
  if (APP === 'exec') W.docs['DIV-BD'] && (D.docs['BIZ-DIV-BD'] = W.docs['DIV-BD']);
  C.pullHook();
  if (o.me) C.setViewer(o.me);
  if (APP === 'exec' || APP === 'sales') C.setState({ divId: o.div || HOME, fQuarter: Q1, sh_qAuto: true, objId: o.obj || '' });
  C.bump(); return s.render();
}
const land = (fn) => { fn(s.c.D); s.c.D.version = (s.c.D.version || 0) + 1; s.c.rebaseSheets(); s.c.bump(); return s.flush(0); };
/* an objective's page, as a link to it opens it: one from an earlier quarter that has ended brings its quarter along */
const pickObj = (id) => { const past = obj(id).quarter < Q1 && !!end(id); s.c.setState({ objId: id, fQuarter: past ? obj(id).quarter : Q1, sh_qAuto: !past, sheets: [], menu: '', tab: 'overview' }); s.render(); s.eq('the page of ' + id, s.c.ctx.objId, id); return s; };
const tab = (t) => s.click(t, { within: 'Objective sections' });
const card = (id) => Sv().cards.find((c) => c.id === id);
const inC = (id) => ({ within: 'qc-' + id }), ED = { within: 'Editor' };
const outcome = (id, k) => s.click(K('qc-' + k), inC(id));
const heads = () => s.vals.sh.objGroups.map((g) => g.label);
const still = () => [].concat(...s.vals.sh.objGroups.filter((g) => /^Still open/.test(g.label)).map((g) => g.objs.map((x) => x.id)));
const state = (C) => J({ P: C.D.portfolio, docs: C.D.docs, orders: C.D.orders }), diff0 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const menuOf = () => s.vals.sh.objGroups.find((g) => g.close);

if (APP === 'exec' || SALES) {
  const NEWID = (id) => (end(id) || {}).to, A = SALES ? BD1 : FC1, LEAD = SALES ? SAM : ERIN;

  /* ======================================================== the button */
  s.step('January: Close Q4 stands beside what is still open from Q4, for whoever may close one of them', () => {
    [[CTO, true], [CEO, true], [LEAD, true], [KEN, false]].forEach((x) => {
      jan({ me: x[0] });
      s.eq(x[0] + ': the group', heads()[0], 'Still open from Q4 2026');
      s.eq(x[0] + ': the button', [clickable(K('close-q')), T('close-q')], x[1] ? [true, 'Close Q4'] : [false, null]);
      if (x[1]) s.eq('its name read out', one('close-q').attrs['aria-label'], 'Close Q4 2026');
    });
    if (!SALES) { jan({ me: MAYA }); s.ok(clickable(K('close-q')), 'an objective’s owner has it too'); jan({ me: MAYA, div: 'DIV-EL' }); s.ok(!clickable(K('close-q')), 'and not in a division where she owns none'); }
    jan({ me: CTO }); s.c.setState({ ro: true }); s.render();
    s.ok(!clickable(K('close-q')), 'read-only: no button');
    jan({ me: CTO }); s.type('Quarter', Q4);
    s.ok(!clickable(K('close-q')), 'nor when a person picked the quarter: there is no such group then');
    s.clean('the button');
  });
  s.step('before the quarter ends there is nothing to close, and End objective is as it was', () => {
    jan({ me: CTO }); s.c.D.today = DAY('2026-12-31'); s.c.setState({ fQuarter: Q4 }); s.c.bump(); s.render();
    s.ok(!clickable(K('close-q')), 'December 31: no button');
    pickObj(A); s.click('End objective');
    s.eq('its own sheet', sheet().kind, 'shell.end');
    s.c.closeAllSheets(); s.c.D.today = DAY('2027-01-01'); s.c.setState({ fQuarter: Q1, sh_qAuto: true }); s.c.bump(); s.render();
    s.ok(clickable(K('close-q')), 'January 1: it is there');
    s.clean('in the quarter');
  });

  /* ======================================================== the sheet */
  s.step('the sheet: the division’s score, a card for each open one, nothing chosen for you', () => {
    jan({ me: CTO }); s.click(K('close-q'));
    s.eq('which', [sheet().kind, sheet().data.divId, sheet().data.q], ['qc.close', HOME, Q4]);
    const open = P().objectives.filter((o) => o.divisionId === HOME && o.quarter === Q4).map((o) => o.id), em = s.ns.QC.em(s.c, HOME);
    s.eq('a card for each', Sv().cards.map((c) => c.id), open);
    s.eq('the division’s score', Sv().big, F.score(RD.score('division', HOME, P(), em, Q4)));
    open.forEach((id) => {
      s.eq(id + ': its score', card(id).score, F.score(RD.objectiveScore(id, em)));
      s.eq(id + ': its three outcomes, none picked', s.all((e) => e.attrs.role === 'radio', inC(id)).map((e) => [textOf(e).trim(), e.attrs['aria-checked']]), [['Achieved', 'false'], ['Abandoned', 'false'], ['Continue in Q1 2027', 'false']]);
    });
    s.ok(!clickable(K('qc-save')), 'nothing to save yet');
    s.eq('and it says so', [T('qc-save'), Sv().chosen], ['Close Q4 2026', '0 of ' + F.plural(open.length, 'objective') + ' chosen']);
    outcome(A, 'achieved'); s.ok(clickable(K('qc-save')), 'one chosen: it can be saved');
    outcome(A, 'achieved'); s.ok(!clickable(K('qc-save')), 'pressed again, it is undone');
    s.clean('the sheet');
  });
  s.step('Continue: what isn’t met goes on, the score starts from that alone, and what is copied is listed (C-1 B, C-2 A)', () => {
    jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'continued');
    const c = () => card(A), em = s.ns.QC.em(s.c, HOME), krs = doc().keyResults.filter((k) => k.objectiveId === A), sc = {};
    krs.forEach((k) => { sc[k.id] = RD.keyResultScore(k.id, em); });
    s.eq('ticked: each one that isn’t met', c().krs.map((k) => k.on), krs.map((k) => !(sc[k.id] != null && Math.round(sc[k.id]) >= 100)));
    const mean = (l) => { const v = l.map((id) => sc[id]).filter((x) => x != null); return v.length ? F.score(v.reduce((a, b) => a + b, 0) / v.length) : F.score(null); };
    const going = () => c().going;
    s.eq('Q1 starts at their mean', T('qc-start'), 'Q1 2027 starts at ' + mean(going()));
    const first = krs[0].id; s.check((e) => e.attrs.type === 'checkbox', false, { within: 'qck-' + first });
    s.eq('one unticked: the mean of the rest', [going().indexOf(first) < 0, T('qc-start')], [true, 'Q1 2027 starts at ' + mean(going())]);
    s.eq('and it says it stays', c().krs[0].tagText, 'Stays in Q4 2026');
    s.check((e) => e.attrs.type === 'checkbox', true, { within: 'qck-' + first });
    if (!SALES) {
      s.eq('what is copied', s.all((e) => e.tag === 'dt', inC(A)).map((e) => textOf(e)), ['Stage-gates', 'Order', 'Kanban', 'RAID log', 'Logic tree']);
      s.eq('its open orders by name, no shipped one', T('qcc-orders'), 'Order PO-1041 for Tamarack Energy');
      s.ok(/^What’s finished stays in Q4 2026: /.test(T('qc-stays')) || /stays? in Q4 2026/.test(T('qc-stays')), 'and what stays: ' + T('qc-stays'));
    }
    /* the dates: a quarter on, unless the person says otherwise; its gates move with the end */
    const o = obj(A), end0 = o.plannedEnd, wk = 91;
    s.eq('the planned end', c().to, F.iso(end0 + wk));
    const gate = doc().stageGates.find((g) => g.objectiveId === A && g.actualDate == null && g.plannedDate != null), row = () => c().moves.find((m) => m.name === gate.name);
    if (gate) s.eq('a gate moves as far', [row().was, row().now], [F.day(gate.plannedDate), F.day(gate.plannedDate + wk)]);
    s.type('New planned end', '2027-02-26', inC(A));
    if (gate) s.eq('and with the day typed', row().now, F.day(gate.plannedDate + DAY('2027-02-26') - end0));
    s.type('New planned end', '2026-12-30', inC(A)); s.click(K('qc-save'));
    s.ok(/its new planned end is before Q1 2027 starts\.$/.test(s.vals.ui.sheetErr), 'not before the quarter: ' + s.vals.ui.sheetErr);
    s.type('New planned end', '', inC(A)); s.click(K('qc-save'));
    s.ok(/its new planned end isn’t a date\.$/.test(s.vals.ui.sheetErr), 'nor no date: ' + s.vals.ui.sheetErr);
    s.eq('nothing saved', [end(A), !!sheet()], [null, true]);
    s.clean('continue');
  });

  if (!SALES) s.step('a key result that was met stays with its quarter unless you tick it, and isn’t counted in the new one (C-2 A)', () => {
    const met = (W) => { const k = by(W.fc.keyResults, 'KR-FC-2026Q4-02-1'); k.progress = 100; };
    jan({ me: CTO, world: met }); s.click(K('close-q')); outcome(FC2, 'continued');
    const row = () => by(card(FC2).krs, 'qck-KR-FC-2026Q4-02-1', 'k');
    s.eq('not ticked, and why', [row().on, row().tagText, card(FC2).krText], [false, 'Met in Q4 2026', '1 of 2 key results met']);
    s.click(K('qc-save')); const nu = end(FC2).to;
    s.eq('it stays with Q4 as it is, no copy made', doc().keyResults.filter((k) => /^KR-FC-2026Q4-02-1/.test(k.id)).map((k) => [k.id, k.objectiveId]), [['KR-FC-2026Q4-02-1', FC2]]);
    pickObj(nu); s.eq('and the new page says so', T('continued-from').replace(/ Open Q4 2026$/, ''), 'Continued from Q4 2026, which closed at ' + F.score(end(FC2).score) + '. KR1 was met then and stays there.');
    jan({ me: CTO, world: met }); s.click(K('close-q')); outcome(FC2, 'continued'); s.check((e) => e.attrs.type === 'checkbox', true, { within: 'qck-KR-FC-2026Q4-02-1' }); s.click(K('qc-save'));
    s.eq('ticked, it goes on', by(doc().keyResults, 'KR-FC-2026Q4-02-1').objectiveId, end(FC2).to);
    s.clean('a met one');
  });

  /* ======================================================== saved */
  const same = (label, got, want) => s.eq(label, JSON.stringify(got) === JSON.stringify(want) ? 'the same' : diff(got, want), 'the same');
  const diff = (a, b, at) => { if (JSON.stringify(a) === JSON.stringify(b)) return ''; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return (at || '') + ': ' + JSON.stringify(a) + ' for ' + JSON.stringify(b); const ks = Object.keys(Object.assign({}, a, b)); for (const k of ks) { const d = diff(a[k], b[k], (at || '') + '.' + k); if (d) return d; } return (at || '') + ': another order'; };
  /* a document with its lists in one order, and its logic trees in the shape every save writes */
  const sortIds = (d) => { const o = J(d); Object.keys(o.etbTrees || {}).forEach((k) => { const b = RD.etbTreesOf(o.etbTrees[k]); o.etbTrees[k] = b.trees.map((t) => t.tree_id || t.tid).sort().map((id) => { const t = J(b.trees.find((x) => (x.tree_id || x.tid) === id)); delete t.tid; return t; }); }); Object.keys(o).forEach((k) => { if (Array.isArray(o[k])) o[k].sort((a, b) => String(a && (a.id || a.rid || a.aid || a.iid || a.did || a.objectiveId || a.fromGate + a.toGate)).localeCompare(String(b && (b.id || b.rid || b.aid || b.iid || b.did || b.objectiveId || b.fromGate + b.toGate)))); }); return o; };
  s.step('Close: the closed one is Q4’s record, a new objective takes what was left, exactly as the engine does it', () => {
    jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'continued'); s.type('~Note', 'What is left', inC(A));
    const krIds = card(A).going, was = state(s.c), sc = RD.objectiveScore(A, s.ns.QC.em(s.c, HOME));
    s.click(K('qc-save'));
    const r = end(A), nu = r.to, o = obj(nu);
    s.eq('its record', [r.status, r.quarter, r.note, r.by, F.score(r.score), r.scoredDay], ['continued', Q4, 'What is left', CTO, F.score(sc), s.c.D.today]);
    s.eq('the new objective', [o.quarter, o.statement, o.continues, obj(A).continuedIn, RD.ownersOf(o), o.initiativeId, P().objectives.filter((x) => x.id === nu).length], [Q1, obj(A).statement, A, nu, RD.ownersOf(obj(A)), obj(A).initiativeId, 1]);
    /* the engine on the same documents */
    const W = J(was), key = KEY(HOME), at = s.c.now();
    s.ns.RD.setPullSource(() => ({ portfolio: W.P, docs: { [HOME]: W.docs[key] }, spec: s.c.D.spec, orders: W.orders, today: s.c.D.today, todayIso: s.c.D.todayIso }));
    const em = () => RD.withPortfolio(W.P, Object.assign({}, s.c.D.spec, { [HOME]: W.docs[key] }));
    s.ns.RD.setPullSource(null); s.c.pullHook();
    RD.continueObjective(W.P, W.docs[key], W.orders, A, { quarter: Q1, krIds: krIds, end: null, day: s.c.D.today, note: 'What is left', by: CTO, at: at, em: em() });
    const bare = (d) => { const x = J(d); ['updatedAt', 'rev', 'savedAt', 'savedBy', 'updatedBy'].forEach((k) => delete x[k]); return x; };
    same('the plan', bare(P()), bare(W.P)); same('the division’s document', bare(doc()), bare(W.docs[key])); same('the orders', bare(s.c.D.orders), bare(W.orders));
    s.eq('said', say(), (SALES ? 'Q4 2026 is closed for Business Development: ' : 'Q4 2026: ') + '1 continues in Q1 2027.');
    s.eq('the sheet has closed', sheet(), null);
    /* the sidebar: gone from what is still open, and the new one in this quarter's */
    s.eq('no longer still open', still().indexOf(A), -1);
    s.ok(s.vals.sh.objGroups.some((g) => !/^Still open/.test(g.label) && g.objs.some((x) => x.id === nu)), 'the new one is in this quarter’s list');
    s.clean('saved');
  });

  s.step('the two pages: each says where the rest is and opens it; the closed one shows what it showed, and nothing on it changes', () => {
    jan({ me: CTO }); pickObj(A);
    const before = { big: s.vals.sh.head.score.big, word: s.vals.sh.head.score.word, krs: null };
    tab('Key results'); before.krs = s.vals.kr.list ? s.vals.kr.list.length : null;
    s.click(K('close-q')); outcome(A, 'continued'); s.type('~Note', 'What is left', inC(A)); s.click(K('qc-save'));
    const nu = NEWID(A), sc = F.score(end(A).score);
    pickObj(A);
    s.eq('the closed page', [T('ended').replace(/ (Open|Take).*$/, ''), s.vals.sh.head.score.big], ['Continued in Q1 2027 What is left It closed Dec 31, 2026. This page is the record of Q4 2026, so nothing on it changes.', before.big]);
    s.ok(!s.has('Reopen') && !s.has('End objective'), 'neither ended again nor reopened: it is taken back');
    s.eq('its score is the final one', [s.vals.sh.head.score.word, s.vals.sh.head.score.sub], ['Final score', 'Recorded Jan 4']);
    s.click(K('q-next'));
    s.eq('Open Q1 2027', s.c.ctx.objId, nu);
    s.eq('the new page says where it comes from', T('continued-from'), 'Continued from Q4 2026, which closed at ' + sc + '. Every key result went on. Open Q4 2026');
    s.ok(!one('ended'), 'and it is open');
    s.click(K('q-prev'));
    s.eq('Open Q4 2026', s.c.ctx.objId, A);
    /* nothing on it changes, on any tab */
    const was = J(doc()), pw = J(P()), seen = [];
    const inPage = (e) => { let p = e.parent, main = false; while (p) { const c = ' ' + (p.attrs.class || '') + ' '; if (/ (top|side|modal|sheet) /.test(c)) return false; if (/ main /.test(c)) main = true; p = p.parent; } return main; };
    ['Key results', 'Stage-gates', 'Kanban', 'RAID log', 'Orders', 'Experiments'].filter((t) => s.has(t, { within: 'Objective sections' })).forEach((t) => {
      tab(t);
      const n = s.els.filter((e) => inPage(e) && e.on.onClick).length;
      for (let i = 0; i < n; i++) {
        const e = s.els.filter((x) => inPage(x) && x.on.onClick)[i];
        if (!e || e.attrs.disabled || s.c.ctx.objId !== A) break;
        const label = (e.attrs['aria-label'] || textOf(e)).replace(/\s+/g, ' ').trim();
        if (e.parent && e.parent.attrs['aria-label'] === 'Objective sections' || /^(Open Q1 2027|Take it back…)$/.test(label)) continue;
        seen.push(t + ': ' + label.slice(0, 40)); s.fire(e, 'onClick');
        if (sheet()) { s.c.closeAllSheets(); s.render(); }
        if (s.c.state.menu) { s.c.setState({ menu: '' }); s.render(); }
      }
    });
    s.ok(seen.length > 20, 'pressed: ' + seen.length);
    s.eq('its document is as it was, whatever is pressed', [diff(doc(), was), diff(P(), pw)], ['', '']);
    s.clean('pages');
  });

  s.step('months later the closed page reads as it did the day it closed: nothing on it turns late', () => {
    jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save'));
    const look = () => { pickObj(A); const out = {}; ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'RAID log'].forEach((t) => { tab(t); const m = s.els.find((e) => e.tag === 'main') || s.els.find((e) => / page /.test(' ' + (e.attrs.class || '') + ' ')); out[t] = textOf(m).replace(/\s+/g, ' ').trim(); }); return out; };
    const was = look(); s.ok(Object.values(was).every((t) => t.length > 200), 'five tabs of it');
    s.c.D.today = DAY('2027-03-15'); s.c.D.todayIso = '2027-03-15'; s.c.D.version++; s.c.bump(); s.render();
    const now = look(); Object.keys(was).forEach((t) => { let i = 0; while (i < was[t].length && was[t][i] === now[t][i]) i++; s.eq(t + ' on March 15', now[t] === was[t] ? '' : now[t].slice(Math.max(0, i - 40), i + 80) + ' FOR ' + was[t].slice(Math.max(0, i - 40), i + 80), ''); });
    s.clean('later');
  });
  s.step('Take it back: it asks, and then everything is as it was, with what was added since', () => {
    jan({ me: CTO }); const was = state(s.c), n = P().objectives.length;
    s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save'));
    const nu = NEWID(A);
    pickObj(A); s.click(K('q-back'));
    const ask = { within: 'Take it back to Q4 2026?' };
    s.ok(s.has('Take it back', ask), 'it asks');
    s.click('Cancel', ask); s.eq('Cancel: nothing happens', end(A).status, 'continued');
    /* a reading typed on the new objective in between comes along */
    const kr = doc().keyResults.find((k) => k.objectiveId === nu && k.trackingType === 'percentage'); if (kr) land(() => { kr.progress = 61; });
    pickObj(A); s.click(K('q-back')); s.click('Take it back', ask);
    s.eq('open again', [end(A), !!obj(nu), P().objectives.length, s.c.ctx.objId, say()], [null, false, n, A, 'Taken back: it’s open again in Q4 2026.']);
    if (kr) s.eq('with the reading', doc().keyResults.find((k) => k.id === kr.id && k.objectiveId === A).progress, 61);
    const w = J(was), g = state(s.c), key = KEY(HOME); if (kr) by(w.docs[key].keyResults, kr.id).progress = 61;
    const bare = (x) => { const y = J(x); ['updatedAt', 'rev', 'savedAt', 'savedBy', 'updatedBy', 'changeLog', 'log'].forEach((k) => delete y[k]); return y; };
    s.eq('the division’s document as it was', diff(sortIds(bare(g.docs[key])), sortIds(bare(w.docs[key]))), '');
    const auto = () => { s.c.setState({ fQuarter: Q1, sh_qAuto: true }); s.render(); };
    auto(); s.ok(still().indexOf(A) >= 0, 'and still open from Q4');
    /* not once the new one has its own plan */
    s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save')); pickObj(A);
    s.ok(clickable(K('q-back')), 'it can be taken back again');
    land((D) => { doc().objectiveState.push({ objectiveId: NEWID(A), status: 'achieved', endedDay: D.today, note: '' }); });
    pickObj(A); s.ok(!clickable(K('q-back')) && clickable(K('q-next')), 'but not once the new one has ended');
    s.clean('taken back');
  });
  s.step('who: a lead and an owner may close, only the CTO and the CEO continue (C-3 B)', () => {
    jan({ me: LEAD }); s.click(K('close-q'));
    s.eq('Continue is off, and says why', s.all(K('qc-continued'), inC(A)).map((e) => [!!e.attrs.disabled, e.attrs['data-off']]), [[true, 'Only Corey Staller and Dana Whitcomb can continue an objective in Q1 2027.']]);
    s.ok(/^Only Corey Staller and Dana Whitcomb can continue an objective in Q1 2027\. Leave (it|one that isn’t finished) open until they do\.$/.test(T('qc-who')), 'said once at the top: ' + T('qc-who'));
    outcome(A, 'achieved'); s.click(K('qc-save'));
    s.eq('Achieved: the lead’s', [end(A).status, end(A).by], ['achieved', LEAD]);
    if (!SALES) {
      jan({ me: MAYA }); s.click(K('close-q'));
      s.eq('an owner: her own objectives, and that there is another', [Sv().cards.map((c) => c.id), T('qc-others')], [[FC2, FC3], 'One more is still open. Its owners, the division’s lead, the CTO or the CEO can close it.']);
    }
    /* the CEO too; and one who had the sheet open when their role changed gets nowhere */
    jan({ me: CEO }); s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save')); s.eq('the CEO continues one', end(A).status, 'continued');
    pickObj(A); s.ok(clickable(K('q-back')), 'and can take it back');
    s.c.setViewer(LEAD); s.render(); s.ok(!clickable(K('q-back')), 'which the lead cannot');
    s.ns.QC.takeBack(s.c, A); s.render(); s.eq('nor by any other way', [!!s.c.state.dlg, say(), end(A).status], [false, 'Only the CTO and the CEO can take a continued objective back.', 'continued']);
    jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'continued'); s.c.setViewer(LEAD); s.render(); if (sheet()) s.click(K('qc-save'));
    s.eq('no longer the CTO: refused', [end(A), sheet() ? /only the CTO and the CEO can continue one\.$/.test(s.vals.ui.sheetErr) : true], [null, true]);
    s.clean('who');
  });
  s.step('Achieved and Abandoned: what End objective records, on the day given', () => {
    jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'abandoned');
    s.eq('the day: the quarter’s last', card(A).end, '2026-12-31');
    s.type('Ended on', '2026-12-18', inC(A)); s.type('~Note', '  Stopped  ', inC(A));
    const em = s.ns.QC.em(s.c, HOME), fin = RD.finalScore(A, em, s.c.D.today);
    s.type('Ended on', 'x', inC(A)); s.click(K('qc-save')); s.ok(/the day it ended isn’t a date\.$/.test(s.vals.ui.sheetErr), s.vals.ui.sheetErr);
    s.type('Ended on', '2026-12-18', inC(A)); s.click(K('qc-save'));
    const r = end(A);
    s.eq('its record', [r.status, r.endedDay, r.note, r.score, r.raw, r.scoredDay, r.krs], ['abandoned', DAY('2026-12-18'), 'Stopped', fin.score, fin.raw, fin.scoredDay, fin.krs]);
    s.eq('no new objective', P().objectives.filter((o) => o.continues).length, 0);
    /* and End objective, once the quarter is over, is the same sheet for the one */
    jan({ me: CTO }); pickObj(A); s.click('End objective');
    s.eq('End objective opens it for this one', [sheet().kind, sheet().data.only, Sv().cards.map((c) => c.id), Sv().title, T('qc-save')], ['qc.close', A, [A], 'Close this objective', 'Close it']);
    outcome(A, 'continued'); s.eq('its button', T('qc-save'), 'Close and continue'); s.click(K('qc-save'));
    s.eq('and Continue takes you to the new page', [s.c.ctx.objId, say()], [NEWID(A), 'Closed for Q4 2026. It continues in Q1 2027.']);
    jan({ me: CTO }); pickObj(A); s.click('End objective'); outcome(A, 'achieved'); s.click(K('qc-save'));
    s.eq('Achieved from there', [end(A).status, s.c.ctx.objId, say()], ['achieved', A, 'Objective ended: achieved. Final score ' + F.score(end(A).score) + '.']);
    s.clean('achieved');
  });

  if (!SALES) s.step('an objective that ends keeps what its KPIs read from orders and other work, whichever way it is ended, until it is reopened', () => {
    const k = () => by(doc().kpis, 'KPI-FC-WORK'), val = () => RD.effectiveValue(k(), doc().kpis, s.ns.QC.em(s.c, HOME));
    const pass = () => land(() => { doc().stageGates.filter((g) => g.objectiveId !== FC2 && g.actualDate == null && g.plannedDate != null).forEach((g) => { g.actualDate = g.plannedDate; }); });
    [['the quarter’s sheet', () => { s.click(K('close-q')); outcome(FC2, 'achieved'); s.click(K('qc-save')); }, DAY('2027-01-04')],
      ['End objective in its quarter', () => { pickObj(FC2); s.click('End objective'); s.click('End objective', ED); }, DAY('2026-12-20')]].forEach((c) => {
      jan({ me: CTO }); s.c.D.today = c[2]; s.c.D.todayIso = F.iso(c[2]); s.c.D.version++; s.c.bump(); s.render(); s.c.pullHook();
      const v = val(); c[1](); s.ok(end(FC2) && k().final && k().final.value === v, c[0] + ': kept, ' + v);
      pass(); s.eq(c[0] + ': and it reads that, whatever happens to the other gates', val(), v);
      pickObj(FC2); s.click('Reopen'); s.click('Reopen', { within: 'Reopen this objective?' });
      s.eq(c[0] + ': reopened, it reads them again', [end(FC2), k().final, val() !== v], [null, undefined, true]);
    });
    s.clean('kept readings');
  });

  /* ======================================================== two people */
  const theirs = (id, extra) => (D) => { doc().objectiveState.push(Object.assign({ objectiveId: id, status: 'achieved', endedDay: D.today, note: '', by: CEO, score: 50, raw: 50, krs: {}, scoredDay: D.today }, extra)); };
  s.step('someone else closes one while the sheet is open: it moves to Already closed, and what was typed for the rest stays', () => {
    jan({ me: CTO }); s.click(K('close-q')); const other = SALES ? null : FC2;
    outcome(A, 'continued'); s.type('~Note', 'Mine', inC(A)); if (other) { outcome(other, 'abandoned'); s.type('~Note', 'Also mine', inC(other)); }
    land(theirs(A));
    s.ok(!card(A) && T('qcd-' + A).indexOf('Achieved') > 0, 'no longer a card; it is among those already closed: ' + T('qcd-' + A));
    if (other) { s.eq('the other one as it was', [card(other).pick, card(other).note], ['abandoned', 'Also mine']); s.click(K('qc-save')); s.eq('saved, and theirs stands', [end(other).status, end(other).note, end(A).status, end(A).by], ['abandoned', 'Also mine', 'achieved', CEO]); }
    else s.ok(!clickable(K('qc-save')), 'nothing left to save');
    s.eq('no objective made for it', P().objectives.filter((o) => o.continues === A).length, 0);
    s.clean('someone else closed it');
  });
  /* this page's steps, from what the broker had to what it holds now, on what the others saved: document by document, in the
     order they are saved (kit/net.js) */
  const steps = (fn) => { const out = [state(s.c)], m = s.c.mutate; s.c.mutate = function (f, o) { const ok = m.call(this, f, o); if (ok) out.push(state(s.c)); return ok; }; try { fn(); } finally { s.c.mutate = m; } return out; };
  const mergeAll = (states, theirs) => {
    const key = KEY(HOME), out = {}, SF = s.ns.SAFE;
    s.c.setState({ toasts: [] }); s.c._said = []; const keep = s.c.notice; s.c.notice = (n) => s.c._said.push(n);
    [['portfolio', (x) => x.P], [key, (x) => x.docs[key]], ['orders', (x) => x.orders]].forEach((d) => { const o = SF.merge(s.c, d[0], states.map((x) => J(d[1](x))).concat([J(d[1](state(s.c)))]), J(d[1](theirs))); SF.setDoc(s.c.D, d[0], o.value); SF.tell(s.c, d[0], o); });
    s.c.notice = keep; s.c.D.version++; s.c.bump(); s.render();
    return { P: s.c.D.portfolio, doc: s.c.D.docs[key], orders: s.c.D.orders, said: [].concat(...s.c._said.map((n) => n.lines.map((l) => l.text))) };
  };
  s.step('two continue the same one at once: the first save stands, the second is told so, and nothing is doubled', () => {
    const key = KEY(HOME);
    jan({ me: CEO }); const base = state(s.c); s.click(K('close-q')); outcome(A, 'continued'); s.type('New planned end', '2027-03-12', inC(A)); s.click(K('qc-save')); const ceo = state(s.c), nu = NEWID(A);
    jan({ me: CTO, from: base }); s.click(K('close-q')); outcome(A, 'continued'); s.type('~Note', 'Mine', inC(A)); s.click(K('qc-save'));
    const r = mergeAll([base], ceo), who = (d) => { const x = J(d); Object.values(x.orders).forEach((o) => { delete o.changedBy; (o.history || []).forEach((h) => delete h.by); }); return x; };
    s.eq('the plan, the division’s document and the orders: theirs', [diff(r.P, ceo.P), diff(r.doc, ceo.docs[key]), diff(who(r.orders), who(ceo.orders))], ['', '', '']);
    s.eq('one new objective', [P().objectives.filter((o) => o.continues === A).map((o) => o.id), obj(nu).plannedEnd], [[nu], DAY('2027-03-12')]);
    s.eq('said, once', r.said, ['Someone else closed it at the same moment, and it continues in Q1 2027. That stands.']);
    /* both the same way, with the same words: nothing was lost, so nothing is said */
    jan({ me: CTO, from: base }); s.click(K('close-q')); outcome(A, 'continued'); s.type('New planned end', '2027-03-12', inC(A)); s.click(K('qc-save'));
    const r2 = mergeAll([base], ceo); s.eq('the same choices: nothing to say, one objective', [r2.said, diff(r2.P, ceo.P), P().objectives.filter((o) => o.continues === A).length], [[], '', 1]);
    s.clean('both');
  });
  s.step('someone else ends one as achieved at the same moment: that stands, the plan and the orders let go of the new one, and the rest is saved', () => {
    const key = KEY(HOME), B = SALES ? null : FC2;
    jan({ me: LEAD }); const base = state(s.c); s.click(K('close-q')); outcome(A, 'achieved'); s.click(K('qc-save')); const lead = state(s.c);
    jan({ me: CTO, from: base }); s.click(K('close-q')); outcome(A, 'continued'); if (B) { outcome(B, 'continued'); outcome(FC3, 'abandoned'); }
    const st = steps(() => s.click(K('qc-save')));
    s.eq('a step for each', st.length, B ? 4 : 2);
    const nuB = B && NEWID(B), r = mergeAll(st, lead);
    s.eq('theirs stands', [end(A).status, end(A).by], ['achieved', LEAD]);
    s.eq('no new objective for it, in the plan or named by it', [r.P.objectives.filter((o) => o.continues === A).length, obj(A).continuedIn], [0, undefined]);
    if (B) s.eq('the others are saved', [end(B).to, !!obj(nuB), end(FC3).status], [nuB, true, 'abandoned']);
    s.eq('its orders are its own again, with nothing said in them', [diff(Object.values(r.orders.orders).map((o) => [o.deliveringObjectiveId, o.salesObjectiveId, o.history]), Object.values(base.orders.orders).map((o) => [o.deliveringObjectiveId, o.salesObjectiveId, o.history])), Object.keys(r.orders.tracking || {}).filter((k) => !obj(k))], ['', []]);
    s.eq('the plan as it was but for that', diff(r.P.objectives.filter((o) => o.id === A)[0], base.P.objectives.filter((o) => o.id === A)[0]), '');
    s.eq('said', r.said, ['Someone else ended it at the same moment, as achieved on Dec 31, 2026. That stands, so it wasn’t continued.']);
    s.clean('ended otherwise');
  });
  s.step('a Continue whose save stopped after the plan: done again it is whole, ended instead it leaves nothing behind', () => {
    const half = () => { jan({ me: CTO }); const was = state(s.c), P0 = was.P; s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save')); const nP = J(P()), nu = NEWID(A); jan({ me: CTO, from: was }); s.c.D.portfolio = nP; s.c.D.version++; s.c.bump(); s.render(); return { P0: P0, nu: nu }; };
    let h = half();
    s.eq('the plan has the new one, its division’s document nothing', [!!obj(h.nu), end(A)], [true, null]);
    s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save'));
    s.eq('again: one new objective, with the work', [P().objectives.filter((o) => o.continues === A).map((o) => o.id), end(A).to, doc().keyResults.some((k) => k.objectiveId === h.nu)], [[h.nu], h.nu, true]);
    h = half(); s.click(K('close-q')); outcome(A, 'achieved'); s.click(K('qc-save'));
    s.eq('achieved instead: the plan is as it was', [end(A).status, diff(P().objectives, h.P0.objectives), diff(P().objectiveEdges, h.P0.objectiveEdges)], ['achieved', '', '']);
    s.clean('half saved');
  });
  s.step('a reading, a new date and a new entry someone else saved meanwhile go where the work went', () => {
    const key = KEY(HOME);
    jan({ me: CTO }); const base = state(s.c), d0 = base.docs[key];
    const g = d0.stageGates.find((x) => x.objectiveId === A && x.actualDate == null), k = d0.kpis.find((x) => x.objectiveId === A && !x.pull && !x.linkParent && x.hostType === 'keyResult');
    const theirs = J(base), t = theirs.docs[key];
    by(t.stageGates, g.id).name = 'Renamed by someone else'; if (k) t.kpiUpdates.push({ id: 'UPD-THEIRS', kpiId: k.id, value: 1, timestamp: s.c.now() });
    s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save')); const nu = NEWID(A);
    const r = mergeAll([base], theirs);
    s.eq('the gate that went on has the name', r.doc.stageGates.filter((x) => x.name === 'Renamed by someone else').map((x) => [x.id, x.objectiveId]), [[g.id, nu]]);
    if (k) s.eq('and the KPI the reading', r.doc.kpiUpdates.filter((u) => u.id === 'UPD-THEIRS').map((u) => by(r.doc.kpis, u.kpiId).objectiveId), [nu]);
    s.eq('the closed one keeps its score', F.score(r.doc.objectiveState.find((x) => x.objectiveId === A).score), F.score(end(A).score));
    s.eq('nothing to say', r.said, []);
    s.clean('meanwhile');
  });

  /* ======================================================== what a closed objective keeps is found there and nowhere else */
  const closeA = () => { jan({ me: CTO }); s.click(K('close-q')); outcome(A, 'continued'); s.click(K('qc-save')); return NEWID(A); };
  s.step('the header’s search finds each thing once: the one that goes on, not the copy the closed objective keeps', () => {
    const nu = closeA(), d = doc(), texts = {};
    [['keyResults', 'statement'], ['stageGates', 'name'], ['kpis', 'name'], ['risks', 'problem'], ['assumptions', 'text'], ['issues', 'title'], ['dependencies', 'what']].forEach((x) => { const r = (d[x[0]] || []).find((y) => y.objectiveId === nu && y[x[1]]); if (r) texts[x[0]] = r[x[1]]; });
    const bd = d.boards.find((b) => b.objectiveId === nu); if (bd && bd.tiles[0]) texts.tiles = bd.tiles[0].name;
    s.ok(Object.keys(texts).length === 8, 'one of each: ' + Object.keys(texts).join(', '));
    Object.keys(texts).forEach((k) => {
      s.type('Search', texts[k]);
      const hits = s.all((e) => !!e.on.onClick && textOf(e).indexOf(texts[k]) >= 0, { within: 'Search results' });
      s.eq(k + ': found once', hits.length, 1);
      if (k !== 'tiles') { s.fire(hits[0], 'onClick'); s.eq(k + ': on the new objective', s.c.ctx.objId, nu); }
    });
    s.clean('search');
  });
  s.step('no list to pick from offers a copy, nor an objective that has closed', () => {
    const nu = closeA(), copy = (l) => l.filter((v) => /~\d{4}Q[1-4]/.test(v));
    pickObj(nu); tab('Stage-gates'); const g = doc().stageGates.find((x) => x.objectiveId === nu && x.actualDate == null);
    s.click(g.name, { within: '~ws-' }); const preds = s.vals.gates.shEdit.predOpts.map((o) => o.v);
    s.eq('predecessors', [sheet().kind, preds.length > 1, copy(preds)], ['gates.edit', true, []]);
    s.c.closeAllSheets(); s.render(); tab('RAID log'); s.click('Add dependency', { within: 'raid-dependencies' });
    const objs = s.vals.raid.item.objOpts.map((o) => o.v);
    s.eq('a dependency’s objective', [objs.length > 1, objs.indexOf(A), objs.indexOf('OBJ-FC-2026Q3-01')], [true, -1, -1]);
    s.c.closeAllSheets(); s.render(); tab('Key results'); const kr = doc().keyResults.find((k) => k.objectiveId === nu && k.trackingType === 'kpi');
    if (!s.has(K('kpi-t:keyResult:' + kr.id))) s.click('~' + kr.statement);
    s.click('Link a metric', { within: 'kpi-t:keyResult:' + kr.id }); const items = s.vals.kpi.lk.items.filter((x) => !x.isHead);
    s.eq('Link a metric', [items.length > 0, copy(items.map((x) => String(x.v || x.id || x.k)))], [true, []]);
    s.c.closeAllSheets(); s.render();
    if (SALES) {
      const o = Object.values(s.c.D.orders.orders).find((x) => x.no === 1043); s.ns.ORDERS.open(s.c, o.id); s.render(); s.click('Change order');
      const ad = s.vals.ord.add, opt = (x) => (x && x.opts ? x.opts.map((y) => y.v) : []); const all = Object.keys(ad).reduce((a, k) => a.concat(opt(ad[k])), []);
      s.ok(all.indexOf(NEWID(A)) >= 0 || o.salesObjectiveId === NEWID(A), 'an order’s Sales objective is the new one'); s.eq('and the closed one isn’t offered', all.indexOf(A), -1);
      s.c.closeAllSheets(); s.render();
    }
    s.clean('pickers');
  });
  s.step('the Orders tab: the closed objective shows every order it has, and names those that went on; the new one has them', () => {
    const nu = closeA(), names = (id) => { pickObj(id); tab('Orders'); return s.vals.ord.tab.rows.map((r) => r.ref || r.name || r.k); }, open = SALES ? 4 : 1;
    const a = names(A);
    s.eq('its finished one, on All', [a, s.vals.ord.tab.filters.filter((f) => f.on === 'true').map((f) => f.label)], [['ord-1036'], ['All']]);
    s.ok(/^Still open when this one closed, and handed to its Q1 2027 objective: /.test(T('ord-went')) && s.vals.ord.tab.went.length === open, T('ord-went'));
    s.click('~PO-1041', { within: 'ord-went' }); s.eq('one of them, opened', sheet() && sheet().kind, 'ord.order'); s.c.closeAllSheets(); s.render();
    s.eq('the new one has them, on Open', [names(nu).length, s.vals.ord.tab.filters.filter((f) => f.on === 'true').map((f) => f.label)], [open, ['Open']]);
    s.clean('orders tab');
  });
  if (!SALES) s.step('a KPI that pulls this quarter’s readings goes on counting from when its key result began, until another period is picked', () => {
    jan({ me: CTO }); const at = () => { const k = doc().kpis.find((x) => x.pull && x.objectiveId === (end(FC2) || { to: FC2 }).to); return [F.score(RD.effectiveValue(k, doc().kpis, s.ns.QC.em(s.c, HOME))), k]; };
    const v0 = at()[0]; s.click(K('close-q')); outcome(FC2, 'continued'); s.click(K('qc-save')); const nu = NEWID(FC2), k = () => at()[1];
    s.eq('it counts since Q4', [k().pull.scope.since, k().pull.scope.quarter], [Q4, 'current']);
    const edit = () => { pickObj(nu); tab('Key results'); if (!s.has('Actions for Gates on time')) s.click('~Pass the gates on time'); s.click('Actions for Gates on time'); s.click('Edit KPI'); };
    edit(); const q = () => s.vals.pull.build.quarter;
    s.eq('its editor says so', [q().v, q().opts[0]], ['since', { v: 'since', label: 'Since Q4 2026, when it began' }]);
    s.type('Share passed on time, target', '80', ED); s.click('Save', ED);
    s.eq('saved with something else changed: still since Q4', [sheet(), k().target, k().pull.scope.since], [null, 80, Q4]);
    edit(); s.type((e) => e.tag === 'select' && e.attrs.value === 'since', 'current', ED); s.click('Save', ED);
    s.eq('This quarter picked: Q1 alone', [k().pull.scope.quarter, k().pull.scope.since], ['current', undefined]);
    /* and the closed one's own copy keeps what it read */
    const c = doc().kpis.find((x) => x.id === k().id + '~' + Q4); s.eq('the closed one’s copy', F.score(RD.effectiveValue(c, doc().kpis, s.ns.QC.em(s.c, HOME))), v0);
    s.clean('pulled');
  });
  s.step('an objective’s page opened as a view: the same notes, and its other quarter opens as the same view', () => {
    const nu = closeA(), view = (id) => { s.c.setState({ view: 'overview', objId: id, tab: 'overview', fQuarter: '', sheets: [] }); s.render(); };
    view(A); s.eq('the closed one', [s.c.ctx.view, s.c.ctx.objId, T('q-next')], ['overview', A, 'Open Q1 2027']);
    s.click(K('q-next')); s.eq('the next quarter, as a view', [s.c.ctx.view, s.c.ctx.objId], ['overview', nu]);
    s.click(K('q-prev')); s.eq('and back', [s.c.ctx.view, s.c.ctx.objId], ['overview', A]);
    /* on the live page a view stays with its objective: the other one is a tab of its own (apps/exec shellOpenTab) */
    const tabs = []; s.ns.MODS.qc.openTab = (C, L) => tabs.push([L.objective, L.view]); s.click(K('q-next')); delete s.ns.MODS.qc.openTab;
    s.eq('asked for as a tab, the view named', [tabs, s.c.ctx.objId], [[[nu, 'overview']], A]);
    s.click(K('q-back')); s.click('Take it back', { within: 'Take it back to Q4 2026?' }); s.eq('taken back there, the page stays', [s.c.ctx.view, s.c.ctx.objId, end(A)], ['overview', A, null]);
    /* End objective on it, once the quarter is over: the same sheet, and the page stays where it is */
    s.click('End objective'); outcome(A, 'continued'); s.click(K('qc-save')); s.eq('closed from the view', [s.c.ctx.view, s.c.ctx.objId, end(A).status], ['overview', A, 'continued']);
    s.clean('view page');
  });
}

if (APP === 'plan') {
  const rows = () => (s.vals.qc.panel ? s.vals.qc.panel.groups[0].rows : []), go = (v) => s.click(v, { within: 'Views' });
  s.step('Planning’s Overview: a quarter that is over, a line for each division, for the CTO and the CEO', () => {
    [[CTO, true], [CEO, true], [ERIN, false], [KEN, false]].forEach((x) => { jan({ me: x[0] }); s.eq(x[0], !!one('qcq-' + Q4), x[1]); });
    jan({ me: CTO });
    s.eq('its lines', rows().map((r) => [r.name, r.sub, r.scoreSub, r.label]), [['Fuel Cell', 'Led by Erin Walsh. 3 objectives still open', 'so far', 'Close Q4 2026'], ['Electrolyzer', 'Led by Toru Hayashi. 2 objectives still open', 'so far', 'Close Q4 2026'], ['Business Development', 'Led by Sam Rivera. One objective still open', 'so far', 'Close Q4 2026']]);
    s.expect('6 objectives still open in 3 divisions. Until a division closes Q4 2026, its score can still change.');
    rows().forEach((r) => { const id = r.k.slice(('qcp-' + Q4 + '-').length); s.eq(r.name + '’s score', r.score, F.score(RD.score('division', id, P(), s.ns.QC.em(s.c, id), Q4))); });
    s.c.setState({ present: true }); s.render(); s.ok(!clickable('~Close Q4 2026 for'), 'presenting: no button'); s.c.setState({ present: false, ro: true }); s.render(); s.ok(!clickable('~Close Q4 2026 for'), 'nor read-only');
    jan({ me: CTO }); s.c.D.today = DAY('2026-12-31'); s.c.bump(); s.render(); s.ok(!one('qcq-' + Q4), 'nor before the quarter ends');
    s.clean('the panel');
  });
  s.step('closed from there, division by division, until it is gone; each document is changed', () => {
    jan({ me: CTO }); const n = P().objectives.length;
    s.click('Close Q4 2026 for Fuel Cell'); s.eq('the same sheet', [sheet().kind, sheet().data.divId, Sv().cards.length], ['qc.close', 'DIV-FC', 3]);
    outcome(FC1, 'continued'); outcome(FC2, 'achieved'); outcome(FC3, 'abandoned'); s.click(K('qc-save'));
    s.eq('said', say(), 'Q4 2026 is closed for Fuel Cell: 1 achieved, 1 abandoned, 1 continues in Q1 2027.');
    s.eq('its line', [rows()[0].name, rows()[0].sub, rows()[0].scoreSub, rows()[0].closed], ['Fuel Cell', 'Closed Jan 4 by Corey Staller', 'final', true]);
    s.eq('stored', [end(FC1).status, end(FC2).status, end(FC3).status, P().objectives.length], ['continued', 'achieved', 'abandoned', n + 1]);
    s.click('Close Q4 2026 for Electrolyzer'); outcome(EL1, 'continued'); outcome(EL2, 'continued'); s.click(K('qc-save'));
    s.click('Close Q4 2026 for Business Development'); outcome(BD1, 'achieved'); s.click(K('qc-save'));
    s.ok(!one('qcq-' + Q4), 'the last one closed: the panel is gone');
    s.eq('the new ones, in this quarter, with their work', [EL1, EL2].map((id) => { const o = obj(end(id).to); return [o.quarter, o.continues, doc('DIV-EL').keyResults.some((k) => k.objectiveId === o.id)]; }), [[Q1, EL1, true], [Q1, EL2, true]]);
    ['Structure', 'Gantt', 'Milestones', 'Initiatives'].filter((v) => s.has(v, { within: 'Views' })).forEach((v) => { go(v); s.clean(v + ' draws both'); });
    s.clean('closed');
  });
  s.step('Structure and the Gantt say Continued; the closed one can’t be changed there, and deleting the new one says what it holds', () => {
    jan({ me: CTO }); const st = obj(FC1).statement; s.click('Close Q4 2026 for Fuel Cell'); outcome(FC1, 'continued'); s.click(K('qc-save')); const nu = end(FC1).to, was = J(obj(FC1));
    go('Structure');
    const row = (id) => s.all((e) => e.tag === 'tr' && textOf(e).indexOf(id) >= 0).map((e) => textOf(e).replace(/\s+/g, ' '))[0] || '';
    s.eq('Structure', [/ Continued /.test(row(FC1)), / Continued /.test(row(nu)), /Q1 2027/.test(row(nu))], [true, false, true]);
    const menuAt = (id) => { const e = s.all('More actions for ' + st).filter((x) => { let p = x.parent; while (p && p.tag !== 'tr') p = p.parent; return p && textOf(p).indexOf(id) >= 0; })[0]; s.fire(e, 'onClick'); };
    menuAt(FC1); s.click('Edit'); s.eq('the closed one: no editor, and why', [sheet(), say()], [null, 'This objective closed with Q4 2026, so nothing on it changes. What was left goes on in its Q1 2027 objective.']);
    menuAt(nu); s.click('Delete'); s.expect('It holds what was left of its Q4 2026 objective. To put that back there instead, take it back on that one’s page.');
    s.click('Cancel', { within: 'Delete ' + st + '?' }); s.eq('kept', !!obj(nu), true);
    go('Gantt'); s.eq('the Gantt draws it as closed', [s.vmErrors.length, diff0(obj(FC1), was)], [0, true]);
    s.clean('structure');
  });
  s.step('changing the quarter by hand of one that is still open says to close it instead', () => {
    jan({ me: CTO }); go('Structure'); s.click('More actions for ' + obj(FC1).statement); s.click('Edit');
    s.expect('Q4 2026 is over. Close it on the Overview tab instead: that keeps its Q4 2026 score, and what’s left continues in the current quarter.');
    s.c.closeAllSheets(); s.render(); s.click('More actions for ' + obj('OBJ-FC-2027Q1-01').statement); s.click('Edit'); s.expectNot('is over. Close it on the Overview tab');
    s.clean('by hand');
  });
}

if (APP === 'orders') s.step('Orders: a new order is taken and delivered by the objectives that go on, not by the closed ones; Order again too', () => {
  jan({ me: CTO });
  const ids = (l) => (l.opts || l).map((o) => o.v).filter((v) => /^OBJ-/.test(v)), lists = () => { s.click('Add order'); const ad = s.vals.ord.add, out = [ids(ad.takes), ids(ad.delivOpts)]; s.c.closeAllSheets(); s.render(); return out; };
  const was = lists(); s.ok(was[0].indexOf(BD1) >= 0 && was[1].indexOf(FC1) >= 0, 'open, both are offered: ' + JSON.stringify(was));
  const go = (div, id) => land((D) => { const d = doc(div); s.ns.RD.continueObjective(D.portfolio, d, D.orders, id, { quarter: Q1, krIds: d.keyResults.filter((k) => k.objectiveId === id).map((k) => k.id), day: D.today, note: '', by: CTO, at: s.c.now(), em: s.c.engineMap({ [div]: d }) }); });
  go('DIV-BD', BD1); go('DIV-FC', FC1); const nb = end(BD1).to, nf = end(FC1).to, now = lists();
  s.eq('closed: their new ones in their place', [now[0].indexOf(BD1), now[0].indexOf(nb) >= 0, now[1].indexOf(FC1), now[1].indexOf(nf) >= 0], [-1, true, -1, true]);
  /* the shipped order stayed with the closed ones: ordered again, it is for the open ones */
  const o36 = Object.values(s.c.D.orders.orders).find((x) => x.no === 1036); s.eq('PO-1036 stayed', [o36.salesObjectiveId, o36.deliveringObjectiveId], [BD1, FC1]);
  s.click('Ordered and shipped', { within: 'oa-pages' }); s.type('Period', 'all'); s.click('Actions for PO-1036'); s.click('Order again', { within: 'oa-menu' });
  s.eq('Order again: by the ones that go on from them', [sheet().kind, sheet().d.salesObjectiveId, sheet().d.deliveringObjectiveId, ids(s.vals.ord.add.takes).indexOf(BD1), ids(s.vals.ord.add.delivOpts).indexOf(FC1)], ['ord.add', nb, nf, -1, -1]);
  /* one that has ended for good delivers nothing more: the order goes to the one suggested */
  s.c.closeAllSheets(); land((D) => { const d = doc('DIV-FC'); d.objectiveState = d.objectiveState.filter((r) => r.objectiveId !== FC1).concat([{ objectiveId: FC1, status: 'achieved', endedDay: D.today, note: '' }]); delete obj(FC1).continuedIn; });
  s.click('Actions for PO-1036'); s.click('Order again', { within: 'oa-menu' }); s.eq('ended for good: not that one', [sheet().d.deliveringObjectiveId, sheet().d.delivPicked, ids(s.vals.ord.add.delivOpts).indexOf(FC1)], ['', false, -1]);
  s.clean('orders');
});

if (APP === 'mine') {
  s.step('My Projects: what is still open from Q4 is to be closed on its page; then both rows, and only the new one takes values', () => {
    jan({ me: ERIN }); s.type('Quarter', '*');
    const W = { P: P(), docs: s.c.D.docs, orders: s.c.D.orders }, nuOf = () => RD.objectiveEndState(doc('DIV-FC').objectiveState, FC1);
    s.eq('open in the world', nuOf(), null);
    const d = doc('DIV-FC'), em = () => s.c.engineMap({ 'DIV-FC': d });
    land((D) => { RD.continueObjective(D.portfolio, d, D.orders, FC1, { quarter: Q1, krIds: d.keyResults.filter((k) => k.objectiveId === FC1).map((k) => k.id), day: D.today, note: '', by: CTO, at: s.c.now(), em: em() }); });
    const nu = nuOf().to; s.ok(!!obj(nu), 'continued');
    s.click('Expand all'); s.expect('Continued');
    const upd = s.els.filter((e) => e.on.onClick && /^(Update|Post a reading for) /.test(e.attrs['aria-label'] || '')); s.ok(upd.length > 0, 'values to update: ' + upd.length);
    const before = JSON.stringify(d.kpis.filter((k) => k.objectiveId === FC1)); s.fire(upd[0], 'onClick'); if (sheet()) { s.c.closeAllSheets(); s.render(); }
    s.eq('the closed one’s stay', JSON.stringify(d.kpis.filter((k) => k.objectiveId === FC1)), before);
    s.type('Quarter', Q1); s.expect(obj(nu).statement); s.clean('mine');
  });
  s.step('the page asks for what is still open to be closed', () => { jan({ me: ERIN }); s.expect('The quarter is over. Close each one on its page.'); s.clean('still open'); });
}
module.exports = { jan: jan };
done();

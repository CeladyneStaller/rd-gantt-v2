/* ============================================================================
   RAID log (December 5, 2026): Execution's and Sales' Risks tab became the objective's RAID log.

   R  Risks         the FMEA (mods/fmea), as before. A cause that happens raises an issue linked to it (It happened,
                    the lightning button on its row) and then shows that issue beside it.
   A  Assumptions   what the plan takes as true before anyone has checked it: what rides on it, who checks it, how
                    and by when. Proved wrong, it asks what follows: an issue (the default), a new FMEA problem, or
                    nothing more (with the reason).
   I  Issues        what is going wrong now: priority, owner, fix-by date, next step, what it blocks (the objective's
                    stage-gates and key results), where it came from (a cause, an assumption, a dependency).
   D  Dependencies  what this objective needs from another objective's stage-gate or from outside, and by when; in
                    Sales also the open orders R&D delivers for it (read from the Orders tab). Below, worked out from
                    everyone else's: what others need from it (their dependencies on its stage-gates; in Execution
                    the open orders it delivers).

   The data and its rules live in the engine (rdcore.js, "RAID log"): the three lists per division document, numbers
   never used twice, where a dependency stands, what makes an item need attention. This module words them.
   Needs attention: a high risk (worst open RPN 200 or more); an issue high or overdue; an assumption overdue for its
   check, or proved wrong with nothing done about it; a dependency late or at risk (an order by its words' tone).
   The head's fact (RAID.headFact, called by the shell) counts the same.

   Sheets: raid.item (an assumption, issue or dependency, new or edited), raid.wrong (an assumption proved wrong)
   State:  raid_sec ('' all four, or 'r' | 'a' | 'i' | 'd'), raid_done (resolved issues shown), raid_focus ('i:<iid>'
           and so on: a search result, highlighted for a few seconds)
   ========================================================================== */
const RAID_A = { check: { label: 'To check', tone: 'info' }, holds: { label: 'Holds', tone: 'ok' }, wrong: { label: 'Proved wrong', tone: 'bad' } };
const RAID_I = { open: { label: 'Open', tone: 'bad' }, progress: { label: 'In progress', tone: 'warn' }, resolved: { label: 'Resolved', tone: 'ok' } };
const RAID_P = { high: { label: 'High', tone: 'bad' }, med: { label: 'Medium', tone: 'warn' }, low: { label: 'Low', tone: 'none' } };
const RAID_D = { done: { label: 'Delivered', tone: 'ok' }, late: { label: 'Late', tone: 'bad' }, risk: { label: 'At risk', tone: 'warn' }, ok: { label: 'On track', tone: 'ok' } };
const RAID_SECS = [['r', 'Risks', 'R'], ['a', 'Assumptions', 'A'], ['i', 'Issues', 'I'], ['d', 'Dependencies', 'D']];
const RAID_WORD = { a: 'assumption', i: 'issue', d: 'dependency' };
const RAID_FOCUS_MS = 8000;   // how long a search result stays highlighted

const RAID = {
  tag(k, x) { return k.toUpperCase() + x.no; },
  obj(D, id) { return ((D.portfolio && D.portfolio.objectives) || []).find((o) => o.id === id) || null; },
  div(D, objId) { const o = RAID.obj(D, objId); return o ? ((D.portfolio && D.portfolio.divisions) || []).find((x) => x.id === o.divisionId) || null : null; },
  app(D, objId) { const d = RAID.div(D, objId); return d && RD.divisionKind(d) === 'biz' ? 'Sales' : 'Execution'; },
  /* a stage-gate in whichever division's document holds it: both apps load every division's document */
  gate(D, id) {
    const docs = D.docs || {};
    for (const k of Object.keys(docs)) {
      const g = ((docs[k] || {}).stageGates || []).find((x) => x.id === id);
      if (g) return { g: g, doc: docs[k] };
    }
    return null;
  },
  /* a key result's tag as the Key results tab shows it: KR-M1 for a milestone key result, else KR1 */
  krTag(doc, kr) {
    const list = ((doc && doc.keyResults) || []).filter((x) => x.objectiveId === kr.objectiveId);
    let m = 0;
    const tags = list.map((x, j) => (x.trackingType === 'milestone' ? 'KR-M' + (++m) : 'KR' + (j + 1)));
    return tags[list.indexOf(kr)];
  },
  /* who can own an item: the roster (not disabled), every objective's owners, and whoever owns it now */
  people(C, ctx, cur) {
    const out = (((C.D.roster && C.D.roster.users) || []).filter((u) => u && u.email && !u.disabled)).map((u) => u.email);
    ((ctx.P && ctx.P.objectives) || []).forEach((o) => RD.ownersOf(o).forEach((e) => { if (out.indexOf(e) < 0) out.push(e); }));
    if (cur && out.indexOf(cur) < 0) out.push(cur);
    return out.map((e) => ({ v: e, label: F.name(e) })).sort((a, b) => a.label.localeCompare(b.label));
  },
  days(n) { return F.plural(n, 'day'); },
  /* a stage-gate's due day, for the pickers */
  due(g, today) { return RD.classifyGate(g, today).indexOf('passed') === 0 ? 'passed' : g.plannedDate == null ? 'no planned date' : 'due ' + F.dayAuto(g.plannedDate, today); },

  /* ---------------------------------------------------------- dependencies: where each stands, in words */
  depState(C, ctx, dep) {
    const D = C.D, today = ctx.today, src = dep.src || {}, isGate = src.kind === 'gate';
    const f = isGate ? RAID.gate(D, src.id) : null;
    const st = RD.raidDepState(dep, f ? f.g : null, today);
    let srcName, srcSub = '', srcTag = '';
    if (isGate && f) {
      const o = RAID.obj(D, f.g.objectiveId);
      srcName = f.g.name || f.g.id; srcTag = FMEA.gateLabel(f.doc, f.g.id);
      srcSub = (o ? o.statement : 'An objective that was deleted') + ' · ' + RAID.app(D, f.g.objectiveId);
    } else if (isGate) srcName = 'A stage-gate that was deleted';
    else { srcName = src.name || 'Someone outside'; srcSub = 'Outside the company'; }
    const exp = st.why === 'passed' ? 'Passed ' + F.dayAuto(st.doneOn, today)
      : st.why === 'received' ? 'Received ' + F.dayAuto(st.doneOn, today)
        : st.why === 'gone' ? '—'
          : st.expected == null ? (isGate ? 'No planned date' : 'No promised date')
            : (isGate ? 'Planned ' : 'Promised ') + F.dayAuto(st.expected, today);
    const why = {
      passed: exp, received: exp,
      needed: 'Needed ' + F.dayAuto(dep.neededBy, today) + ', not here yet',
      gone: 'Its stage-gate was deleted',
      overdue: isGate ? 'Its gate is ' + RAID.days(st.days) + ' overdue' : 'Promised ' + F.dayAuto(st.expected, today) + ', not here yet',
      undated: isGate ? 'Its gate has no planned date' : 'No promised date',
      after: RAID.days(st.days) + ' after you need it',
      tight: st.days === 0 ? 'No days to spare' : 'Only ' + RAID.days(st.days) + ' to spare',
      spare: st.days == null ? '' : RAID.days(st.days) + ' to spare'
    }[st.why];
    const w = RAID_D[st.key];
    return { key: st.key, word: w.label, tone: w.tone, why: why, srcName: srcName, srcSub: srcSub, srcTag: srcTag, exp: exp };
  },
  /* the open orders: in Sales the ones this objective takes, things it needs from R&D; in Execution the ones it
     delivers, things Sales needs from it. Soonest ship-by first. */
  orders(C, ctx, side) {
    const key = side === 'takes' ? 'salesObjectiveId' : 'deliveringObjectiveId';
    return ORD.orderList(C.D.orders).filter((o) => o[key] === ctx.objId && !o.cancelled).map((o) => ({ o: o, w: ORDERS.whereWords(C, o) }))
      .filter((x) => !x.w.closed).sort((a, b) => (a.o.shipBy == null ? Infinity : a.o.shipBy) - (b.o.shipBy == null ? Infinity : b.o.shipBy));
  },
  /* what other objectives need from this one: their dependencies on its stage-gates, in any division's document,
     from objectives that are still on (not deleted, not tentative in Planning, not ended) */
  inbound(C, ctx) {
    const out = [], docs = C.D.docs || {}, P = C.D.portfolio;
    Object.keys(docs).forEach((k) => ((docs[k] || {}).dependencies || []).forEach((dep) => {
      if (!dep || dep.objectiveId === ctx.objId || !dep.src) return;
      const o = RAID.obj(C.D, dep.objectiveId);
      if (!o || TENT.hidden(P, o.id) || RD.objectiveEndState((docs[k] || {}).objectiveState, o.id)) return;
      const f = RAID.gate(C.D, dep.src.id);
      if (f && f.g.objectiveId === ctx.objId) out.push({ dep: dep, f: f, o: o });
    }));
    return out;
  },

  /* ---------------------------------------------------------- what needs attention */
  sum(C, ctx) {
    const doc = ctx.doc, today = ctx.today;
    const roll = FMEA.rollup(ctx);
    const as = RD.raidItems(doc, 'a', ctx.objId), is = RD.raidItems(doc, 'i', ctx.objId), ds = RD.raidItems(doc, 'd', ctx.objId);
    const aAtt = as.map((a) => RD.raidAssumptionAttention(doc, a, today));
    const aDue = aAtt.filter((x) => x === 'overdue').length, aLoose = aAtt.filter((x) => x === 'loose').length;
    const nCheck = as.filter((a) => (a.status || 'check') === 'check').length;
    const nWrong = as.filter((a) => a.status === 'wrong').length, nHold = as.filter((a) => a.status === 'holds').length;
    const iOpen = is.filter((i) => i.status !== 'resolved');
    const iHigh = iOpen.filter((i) => i.priority === 'high').length;
    const iLate = iOpen.filter((i) => i.target != null && i.target < today).length;
    const iAtt = is.filter((i) => RD.raidIssueAttention(i, today)).length;
    const dSt = ds.map((d) => RAID.depState(C, ctx, d));
    const ordIn = RAID.orders(C, ctx, 'takes');
    const dLate = dSt.filter((s) => s.key === 'late').length + ordIn.filter((x) => x.w.tone === 'bad').length;
    const dRisk = dSt.filter((s) => s.key === 'risk').length + ordIn.filter((x) => x.w.tone === 'warn').length;
    const dWait = dSt.filter((s) => s.key !== 'done').length + ordIn.length;
    const others = RAID.inbound(C, ctx).length + RAID.orders(C, ctx, 'delivers').length;
    const nOpenR = roll.openHigh + roll.openMed + roll.openLow;
    const att = { r: roll.openHigh, a: aDue + aLoose, i: iAtt, d: dLate + dRisk };
    return {
      roll: roll, as: as, is: is, ds: ds, att: att, total: att.r + att.a + att.i + att.d, n: roll.total + as.length + is.length + ds.length,
      cards: {
        r: { n: nOpenR, nWord: 'open', tone: roll.openHigh ? 'bad' : roll.openMed ? 'warn' : roll.total ? 'ok' : 'none',
          sub: !roll.total ? 'No problems yet' : nOpenR ? F.list([roll.openHigh ? roll.openHigh + ' high' : '', roll.openMed ? roll.openMed + ' medium' : '', roll.openLow ? roll.openLow + ' low' : '']) + ' open, worst RPN ' + roll.worst : 'Nothing open' },
        a: { n: nCheck, nWord: 'to check', tone: aLoose ? 'bad' : aDue ? 'warn' : as.length ? 'ok' : 'none',
          sub: !as.length ? 'None yet' : F.list([aDue ? aDue + ' overdue' : '', nWrong ? nWrong + ' proved wrong' : '', nHold ? nHold + (nHold === 1 ? ' holds' : ' hold') : '']) || 'None overdue' },
        i: { n: iOpen.length, nWord: 'open', tone: iAtt ? 'bad' : iOpen.length ? 'warn' : is.length ? 'ok' : 'none',
          sub: !is.length ? 'None yet' : !iOpen.length ? 'All resolved' : F.list([iHigh ? iHigh + ' high' : '', iLate ? iLate + ' overdue' : '']) || 'None high or overdue' },
        d: { n: dWait, nWord: 'we need', tone: dLate ? 'bad' : dRisk ? 'warn' : dWait || others || ds.length ? 'ok' : 'none',
          sub: F.list([dLate ? dLate + ' late' : '', dRisk ? dRisk + ' at risk' : '', others ? others + ' others need from us' : '']) || (dWait ? 'All on track' : ds.length ? 'All delivered' : 'None yet') }
      }
    };
  },
  /* the head's fact, where Open high risk was */
  headFact(C, ctx, fact) {
    const s = RAID.sum(C, ctx);
    const tone = s.att.r || s.cards.i.tone === 'bad' || s.cards.d.tone === 'bad' ? 'bad' : s.total ? 'warn' : s.n ? 'ok' : 'none';
    return fact('risk', 'RAID log', String(s.total), tone, s.n ? (s.total === 1 ? 'needs' : 'need') + ' attention, of ' + F.plural(s.n, 'item') : 'Nothing logged yet');
  },

  /* ---------------------------------------------------------- the FMEA's causes: It happened */
  causeBits(C, ctx, rid, c, canEdit) {
    const i = RD.raidItems(ctx.doc, 'i', ctx.objId).filter((x) => x.from && x.from.kind === 'risk' && x.from.cid === c.cid).pop() || null;
    return {
      has: !!i, can: canEdit && !i && c.status !== 'resolved', item: i ? 'iss:' + i.iid : '',
      label: i ? RAID.tag('i', i) + ' · happened ' + F.day(i.raised) + (i.status === 'resolved' ? ', resolved' : '') : '',
      title: i ? 'Issue ' + RAID.tag('i', i) + ': ' + i.title : '',
      cls: 'raid-hap ' + (i && i.status === 'resolved' ? 't-ok' : 't-bad'),
      open: () => RAID.open(C, ctx, 'i', i.iid),
      raise: () => RAID.raiseFromRisk(C, ctx, rid, c.cid),
      raiseAria: 'It happened: raise an issue from ' + (c.cause || 'this cause')
    };
  },
  cause(p, cid) {
    let hit = null;
    ((p && p.modes) || []).forEach((m) => (m.effects || []).forEach((e) => (e.causes || []).forEach((c) => { if (c.cid === cid) hit = { m: m, e: e, c: c }; })));
    return hit;
  },
  /* the issue starts from the FMEA: the failure mode as its title, priority from the cause's RPN band, the problem's
     stage-gate as what it blocks */
  raiseFromRisk(C, ctx, rid, cid) {
    const p = (ctx.doc.risks || []).find((x) => x.rid === rid);
    const hit = RAID.cause(p, cid);
    if (!hit) return;
    const band = RD.rpnBand(RD.calcRpn(hit.c.severity, hit.c.occurrence, hit.c.detection));
    RAID.openNew(C, ctx, 'i', { title: hit.m.mode || '', priority: band, blocks: p.gateId ? [p.gateId] : [], from: { kind: 'risk', rid: rid, cid: cid } });
  },

  /* ---------------------------------------------------------- the sheets and the menus' actions */
  blank(C, k) {
    const me = (C.viewer() || {}).email || '';
    if (k === 'a') return { text: '', rides: '', owner: me, checkBy: '', how: '' };
    if (k === 'i') return { title: '', detail: '', priority: 'med', owner: me, target: '', status: 'open', next: '', blocks: [], from: null, resolution: '' };
    return { what: '', srcKind: 'gate', srcObj: '', srcGate: '', srcName: '', srcPromised: '', neededBy: '', owner: me, note: '' };
  },
  openNew(C, ctx, k, pre) {
    C.closeMenus();
    C.openSheet('raid.item', { k: k, id: '' }, Object.assign(RAID.blank(C, k), pre || {}));
  },
  open(C, ctx, k, id, pre) {
    const x = RD.raidFind(ctx.doc, k, id);
    C.closeMenus();
    if (!x && id) return;
    C.openSheet('raid.item', { k: k, id: id }, Object.assign(RAID.draftOf(k, x), pre || {}), (X, at) => RAID.open(X, at(ctx.objId), k, id));
  },
  draftOf(k, x) {
    const iso = (d) => (d == null ? '' : F.iso(d));
    if (k === 'a') return { text: x.text || '', rides: x.rides || '', owner: x.owner || '', checkBy: iso(x.checkBy), how: x.how || '' };
    if (k === 'i') return { title: x.title || '', detail: x.detail || '', priority: x.priority || 'med', owner: x.owner || '', target: iso(x.target), status: x.status || 'open', next: x.next || '', blocks: (x.blocks || []).slice(), from: x.from || null, resolution: x.resolution || '' };
    const s = x.src || {};
    return { what: x.what || '', srcKind: s.kind === 'outside' ? 'outside' : 'gate', srcObj: '', srcGate: s.kind === 'gate' ? s.id : '', srcName: s.name || '', srcPromised: iso(s.promised), neededBy: iso(x.neededBy), owner: x.owner || '', note: x.note || '' };
  },
  /* change one item where it is stored; msg as the toast says it */
  change(C, ctx, k, id, fn, msg) {
    const docKey = ctx.docKey;
    C.closeMenus();
    return C.mutate((D) => { const x = RD.raidFind(D.docs[docKey], k, id); if (!x) return false; fn(x, D.docs[docKey]); }, { msg: msg });
  },
  /* an assumption: it holds (what showed it, optional), or back to be checked again (its finding and follow-up
     cleared; anything raised from it stays) */
  holds(C, ctx, a) {
    const today = ctx.today, who = (C.viewer() || {}).email || '';
    C.closeMenus();
    C.ask({ title: RAID.tag('a', a) + ' holds', label: 'What showed it (optional)', placeholder: 'The test, quote or conversation that settled it', ok: 'It holds',
      onOk: (v) => { RAID.change(C, ctx, 'a', a.aid, (x) => { Object.assign(x, { status: 'holds', decided: today, decidedBy: who, outcome: String(v || '').trim() }); delete x.follow; }, RAID.tag('a', a) + ' holds.'); C.closeAllSheets(); } });
  },
  recheck(C, ctx, a) {
    RAID.change(C, ctx, 'a', a.aid, (x) => { x.status = 'check'; delete x.decided; delete x.decidedBy; delete x.outcome; delete x.follow; }, RAID.tag('a', a) + ' is to check again.');
  },
  wrong(C, ctx, a, push) {
    C.closeMenus();
    const x = RD.raidFind(ctx.doc, 'a', a.aid);
    if (!x) return;
    /* given: that someone else settled it while this was open (kit/safe.js) */
    const given = x.status === 'wrong' || x.status === 'holds' ? 'marked ' + (x.status === 'wrong' ? 'proved wrong' : 'as holding') + (x.decidedBy ? ' by ' + F.name(x.decidedBy) : '') + (x.outcome ? ' (“' + SAFE.clip(x.outcome, 60) + '”)' : '') : '';
    C[push ? 'pushSheet' : 'openSheet']('raid.wrong', { aid: a.aid }, { learned: '', follow: 'issue', why: '', given: given }, (X, at) => RAID.wrong(X, at(ctx.objId), a, push));
  },
  /* an issue: in progress, or open again (its resolution goes: it did not hold) */
  issueStatus(C, ctx, it, status) {
    RAID.change(C, ctx, 'i', it.iid, (x) => { x.status = status; delete x.resolvedOn; x.resolution = ''; }, RAID.tag('i', it) + (status === 'progress' ? ' is in progress.' : ' is open again.'));
  },
  /* a dependency on someone outside: here, or not after all */
  received(C, ctx, d, on) {
    const today = ctx.today;
    RAID.change(C, ctx, 'd', d.did, (x) => { if (on) x.received = today; else delete x.received; }, on ? RAID.tag('d', d) + ' received.' : RAID.tag('d', d) + ' is not received yet.');
  },
  del(C, ctx, k, x) {
    const docKey = ctx.docKey, id = x[RD.RAID_IDS[k]], tag = RAID.tag(k, x);
    C.closeMenus();
    C.confirm({
      title: 'Delete ' + tag + '?', body: 'This can’t be undone. Its number isn’t given out again.', ok: 'Delete ' + RAID_WORD[k], danger: true,
      onOk: () => { if (C.mutate((D) => RD.raidRemove(D.docs[docKey], k, id), { msg: tag + ' deleted.' })) C.closeAllSheets(); }
    });
  },
  /* a header-search result: its objective's RAID log, the item highlighted for a few seconds */
  go(C, ctx, k, x) {
    const key = k + ':' + x[RD.RAID_IDS[k]];
    const patch = { objId: x.objectiveId, tab: 'risks', menu: '', sheets: [], raid_sec: '', raid_focus: key };
    if (!(ctx.objs || []).some((o) => o.id === x.objectiveId)) Object.assign(patch, { fQuarter: '', fProduct: '', fOwner: '' });
    C.setState(patch);
    C.later(() => { if (C.state.raid_focus === key) C.setState({ raid_focus: '' }); }, RAID_FOCUS_MS);
  }
};

/* ================================================================== the tab */
/* each menu item's help key, by its words (CONTRACT §10) */
const RAID_HKEYS = {
  'Problem (risk, FMEA)': 'raid.addProblem', 'Assumption': 'raid.addAssumption', 'Issue': 'raid.addIssue', 'Dependency': 'raid.addDependency',
  'Edit': 'raid.miEdit', 'It holds…': 'raid.miHolds', 'Proved wrong…': 'raid.miWrong', 'Check it again': 'raid.miRecheck', 'Delete': 'raid.miDelete',
  'Mark in progress': 'raid.miProgress', 'Resolve…': 'raid.miResolve', 'Reopen': 'raid.miReopen',
  'Mark received': 'raid.miReceived', 'Not received yet': 'raid.miNotReceived', 'Raise an issue…': 'raid.miRaise'
};
function raidMenu(C, id, items) {
  const list = items.filter(Boolean).map((x) => ({ label: x[0], help: RAID_HKEYS[x[0]] || '', go: x[1], cls: 'mi' + (x[2] ? ' ' + x[2] : '') }));
  const open = C.isMenu(id);
  return { has: list.length > 0, open: open, cls: 'above raid-mw' + (open ? ' raid-hot' : ''), toggle: () => C.toggleMenu(id), items: list,
    key: (e) => { if (e && e.key === 'Escape' && C.state.menu) C.closeMenus(); } };
}
function raidPerson(email) { return email ? { has: true, name: F.first(email), ini: F.initials(email), full: F.name(email) } : { has: false, name: '', ini: '', full: '' }; }

function raidHeadVM(C, ctx, s) {
  const sec = C.state.raid_sec || '';
  const ro = C.isRo();
  const add = raidMenu(C, 'raid.add', [
    ['Problem (risk, FMEA)', () => { C.closeMenus(); FMEA.open(C, ctx, ''); }],
    ['Assumption', () => RAID.openNew(C, ctx, 'a')],
    ['Issue', () => RAID.openNew(C, ctx, 'i')],
    ['Dependency', () => RAID.openNew(C, ctx, 'd')]
  ]);
  return {
    canEdit: !ro, add: add,
    count: F.plural(s.n, 'item'),
    lede: s.total ? s.total + ' of them ' + (s.total === 1 ? 'needs' : 'need') + ' attention.' : s.n ? 'Nothing needs attention.' : 'Nothing logged yet.',
    rule: 'Needs attention: a high risk; an issue that is high or overdue; an assumption overdue for its check, or proved wrong with nothing done about it; a dependency that is late or at risk. Pick a part to show only it.',
    cards: RAID_SECS.map((x) => {
      const c = s.cards[x[0]], on = sec === x[0];
      return {
        k: x[0], letter: x[2], name: x[1], n: String(c.n), nWord: c.nWord, sub: c.sub,
        att: F.plural(s.att[x[0]], 'needs attention', 'need attention'), hasAtt: s.att[x[0]] > 0,
        cls: 'raid-card ' + F.tone(c.tone) + (on ? ' on' : ''), pressed: on ? 'true' : 'false',
        pick: () => C.setState({ raid_sec: on ? '' : x[0] })
      };
    }),
    filtered: !!sec,
    filterText: sec ? 'Showing ' + RAID_SECS.find((x) => x[0] === sec)[1].toLowerCase() + ' only.' : '',
    showAll: () => C.setState({ raid_sec: '' })
  };
}

function raidAssumptionsVM(C, ctx, s) {
  const today = ctx.today, ro = C.isRo(), focus = C.state.raid_focus || '';
  const order = { check: 0, wrong: 1, holds: 2 };
  const rows = s.as.slice().sort((a, b) => (order[a.status || 'check'] - order[b.status || 'check']) || ((a.checkBy == null ? Infinity : a.checkBy) - (b.checkBy == null ? Infinity : b.checkBy)) || (a.no - b.no)).map((a) => {
    const stKey = a.status || 'check', st = RAID_A[stKey];
    const att = RD.raidAssumptionAttention(ctx.doc, a, today);
    let followText = '', followGo = null, followItem = '';
    if (stKey === 'wrong' && att !== 'loose') {
      const fol = a.follow;
      if (fol.kind === 'issue') { const i = RD.raidFind(ctx.doc, 'i', fol.id); followText = 'Raised ' + RAID.tag('i', i) + ': ' + i.title; followGo = () => RAID.open(C, ctx, 'i', i.iid); followItem = 'iss:' + i.iid; }
      else if (fol.kind === 'risk') { const p = ctx.doc.risks.find((x) => x.rid === fol.id); followText = 'Added a risk: ' + p.problem; followGo = () => FMEA.open(C, ctx, p.rid); followItem = 'risk:' + p.rid; }
      else followText = 'Nothing more: ' + fol.why;
    } else if (stKey === 'wrong') followText = 'Nothing yet';
    const on = focus === 'a:' + a.aid;
    return {
      k: 'raid-a-' + a.aid, item: 'asm:' + a.aid, followItem: followItem, tag: RAID.tag('a', a), text: a.text, rides: a.rides || '', hasRides: !!a.rides,
      how: a.how || '', hasHow: !!a.how, focus: on,
      outcome: a.outcome || '', hasOutcome: !!a.outcome,
      hasFollow: !!followText, followText: followText, followGo: followGo, followLink: !!followGo, followCls: att === 'loose' ? 'tx-bad strong' : '',
      owner: raidPerson(a.owner),
      check: F.dayAuto(stKey !== 'check' ? a.decided : a.checkBy, today),
      checkSub: stKey !== 'check' ? 'Checked' : att === 'overdue' ? RAID.days(today - a.checkBy) + ' overdue' : a.checkBy != null ? F.rel(a.checkBy, today) : '',
      checkCls: att === 'overdue' ? 'sub tx-bad strong' : 'sub',
      stCls: 'st ' + F.tone(st.tone), stWord: st.label,
      cls: 'raid-tr' + (stKey === 'holds' ? ' raid-done' : '') + (att === 'loose' ? ' raid-att-bad' : att === 'overdue' ? ' raid-att-warn' : '') + (on ? ' is-focus' : ''),
      edit: () => RAID.open(C, ctx, 'a', a.aid), canEdit: !ro,
      more: raidMenu(C, 'raid.a:' + a.aid, ro ? [] : [
        ['Edit', () => RAID.open(C, ctx, 'a', a.aid)],
        stKey !== 'holds' ? ['It holds…', () => RAID.holds(C, ctx, a)] : null,
        stKey !== 'wrong' ? ['Proved wrong…', () => RAID.wrong(C, ctx, a, false)] : null,
        stKey !== 'check' ? ['Check it again', () => RAID.recheck(C, ctx, a)] : null,
        ['Delete', () => RAID.del(C, ctx, 'a', a), 'bad']
      ]),
      moreAria: 'More actions for ' + RAID.tag('a', a)
    };
  });
  return { rows: rows, has: rows.length > 0, count: F.plural(rows.length, 'assumption'), canEdit: !ro, add: () => RAID.openNew(C, ctx, 'a'),
    emptyText: 'No assumptions yet. Add what the plan takes as true before anyone has checked it.' };
}

function raidIssuesVM(C, ctx, s) {
  const today = ctx.today, ro = C.isRo(), focus = C.state.raid_focus || '';
  const pr = { high: 0, med: 1, low: 2 };
  const one = (i) => {
    const stKey = i.status || 'open', st = RAID_I[stKey], pri = RAID_P[i.priority || 'med'];
    const done = stKey === 'resolved', att = RD.raidIssueAttention(i, today);
    const late = !done && i.target != null && i.target < today;
    let from = '', fromGo = null, fromItem = '';
    const fr = i.from || {};
    if (fr.kind === 'risk') {
      const p = (ctx.doc.risks || []).find((x) => x.rid === fr.rid);
      from = p ? 'From a risk that happened: “' + p.problem + '”' : 'From a risk that happened';
      if (p) { fromGo = () => C.setState({ raid_sec: 'r', fmea_focus: p.rid }); fromItem = 'risk:' + p.rid; }
    } else if (fr.kind === 'assumption') {
      const a = RD.raidFind(ctx.doc, 'a', fr.aid);
      from = a ? 'From ' + RAID.tag('a', a) + ', proved wrong' + (a.decided != null ? ' ' + F.day(a.decided) : '') : 'From an assumption proved wrong';
      if (a) { fromGo = () => RAID.open(C, ctx, 'a', a.aid); fromItem = 'asm:' + a.aid; }
    } else if (fr.kind === 'dependency') {
      const d = RD.raidFind(ctx.doc, 'd', fr.did);
      from = d ? 'From ' + RAID.tag('d', d) + ', ' + d.what : 'From a dependency';
      if (d) { fromGo = () => RAID.open(C, ctx, 'd', d.did); fromItem = 'dep:' + d.did; }
    }
    const blocks = (i.blocks || []).map((id) => {
      const g = RAID.gate(C.D, id);
      if (g) return { t: FMEA.gateLabel(g.doc, id), title: g.g.name || id };
      const kr = ((ctx.doc && ctx.doc.keyResults) || []).find((x) => x.id === id);
      return kr ? { t: RAID.krTag(ctx.doc, kr), title: kr.statement || id } : null;
    }).filter(Boolean);
    const on = focus === 'i:' + i.iid;
    return {
      k: 'raid-i-' + i.iid, item: 'iss:' + i.iid, fromItem: fromItem, tag: RAID.tag('i', i), title: i.title, detail: i.detail || '', hasDetail: !!i.detail, focus: on,
      next: done ? 'Resolved: ' + (i.resolution || '') : 'Next: ' + (i.next || ''), hasNext: done ? !!i.resolution : !!i.next,
      hasFrom: !!from, from: from, fromGo: fromGo, fromLink: !!fromGo,
      hasBlocks: blocks.length > 0, blocks: blocks,
      priCls: 'pill' + (pri.tone === 'none' ? '' : ' ' + F.tone(pri.tone)), priWord: pri.label,
      owner: raidPerson(i.owner),
      raised: F.dayAuto(i.raised, today),
      raisedSub: done ? (i.resolvedOn != null ? 'Resolved ' + F.day(i.resolvedOn) : '') : i.raised != null ? 'Open ' + RAID.days(today - i.raised) : '',
      target: F.dayAuto(i.target, today),
      targetSub: done ? '' : late ? RAID.days(today - i.target) + ' overdue' : i.target != null ? F.rel(i.target, today) : '',
      targetCls: late ? 'sub tx-bad strong' : 'sub',
      stCls: 'st ' + F.tone(st.tone), stWord: st.label,
      cls: 'raid-tr' + (done ? ' raid-done' : '') + (att === 'high' ? ' raid-att-bad' : att === 'overdue' ? ' raid-att-warn' : '') + (on ? ' is-focus' : ''),
      edit: () => RAID.open(C, ctx, 'i', i.iid), canEdit: !ro,
      more: raidMenu(C, 'raid.i:' + i.iid, ro ? [] : [
        ['Edit', () => RAID.open(C, ctx, 'i', i.iid)],
        stKey === 'open' ? ['Mark in progress', () => RAID.issueStatus(C, ctx, i, 'progress')] : null,
        !done ? ['Resolve…', () => RAID.open(C, ctx, 'i', i.iid, { status: 'resolved' })] : ['Reopen', () => RAID.issueStatus(C, ctx, i, 'open')],
        ['Delete', () => RAID.del(C, ctx, 'i', i), 'bad']
      ]),
      moreAria: 'More actions for ' + RAID.tag('i', i)
    };
  };
  const open = s.is.filter((i) => i.status !== 'resolved').sort((a, b) => (pr[a.priority || 'med'] - pr[b.priority || 'med']) || ((a.target == null ? Infinity : a.target) - (b.target == null ? Infinity : b.target)) || (a.no - b.no));
  const done = s.is.filter((i) => i.status === 'resolved').sort((a, b) => ((b.resolvedOn || 0) - (a.resolvedOn || 0)) || (b.no - a.no));
  const showDone = !!C.state.raid_done || done.some((i) => C.state.raid_focus === 'i:' + i.iid);
  return {
    rows: open.map(one), has: open.length > 0, count: F.plural(open.length, 'open issue'), canEdit: !ro, add: () => RAID.openNew(C, ctx, 'i'),
    hasDone: done.length > 0, doneRows: showDone ? done.map(one) : [], showDone: showDone,
    doneLabel: (showDone ? 'Hide ' : 'Show ') + F.plural(done.length, 'resolved issue'), toggleDone: () => C.setState({ raid_done: !showDone }),
    emptyText: done.length ? 'No open issues.' : 'No issues yet. Raise one when something goes wrong, or from a risk that happened.'
  };
}

function raidDepsVM(C, ctx, s) {
  const today = ctx.today, ro = C.isRo(), focus = C.state.raid_focus || '';
  /* most urgent first, ours and the orders together: late, at risk, on track, delivered; then the soonest needed */
  const rank = { late: 0, risk: 1, ok: 2, done: 3 }, toneRank = { bad: 0, warn: 1 };
  const rows = s.ds.map((d) => {
    const st = RAID.depState(C, ctx, d), outside = !d.src || d.src.kind !== 'gate', on = focus === 'd:' + d.did;
    return {
      sortKey: [rank[st.key], d.neededBy == null ? Infinity : d.neededBy, 0, d.no],
      k: 'raid-d-' + d.did, item: 'dep:' + d.did, tag: RAID.tag('d', d), what: d.what, note: d.note || '', hasNote: !!d.note, focus: on,
      srcTag: st.srcTag, hasSrcTag: !!st.srcTag, srcName: st.srcName, srcSub: st.srcSub,
      need: F.dayAuto(d.neededBy, today), exp: st.exp, expSub: '',
      stCls: 'st ' + F.tone(st.tone), stWord: st.word, why: st.why,
      owner: raidPerson(d.owner),
      cls: 'raid-tr' + (st.key === 'done' ? ' raid-done' : '') + (st.key === 'late' ? ' raid-att-bad' : st.key === 'risk' ? ' raid-att-warn' : '') + (on ? ' is-focus' : ''),
      edit: () => RAID.open(C, ctx, 'd', d.did), canEdit: !ro,
      more: raidMenu(C, 'raid.d:' + d.did, ro ? [] : [
        ['Edit', () => RAID.open(C, ctx, 'd', d.did)],
        outside ? (d.received == null ? ['Mark received', () => RAID.received(C, ctx, d, true)] : ['Not received yet', () => RAID.received(C, ctx, d, false)]) : null,
        st.key === 'late' || st.key === 'risk' ? ['Raise an issue…', () => RAID.openNew(C, ctx, 'i', { title: d.what + ': ' + st.why.charAt(0).toLowerCase() + st.why.slice(1), priority: st.key === 'late' ? 'high' : 'med', from: { kind: 'dependency', did: d.did } })] : null,
        ['Delete', () => RAID.del(C, ctx, 'd', d), 'bad']
      ]),
      moreAria: 'More actions for ' + RAID.tag('d', d)
    };
  });
  /* the open orders this objective takes (a Sales objective), which R&D delivers */
  const ordRows = RAID.orders(C, ctx, 'takes').map((x) => {
    const o = x.o, w = x.w, by = RAID.obj(C.D, o.deliveringObjectiveId);
    return {
      sortKey: [w.tone in toneRank ? toneRank[w.tone] : 2, o.shipBy == null ? Infinity : o.shipBy, 1, Number(o.no) || 0],
      k: 'raid-o-' + o.id, tag: ORD.label(o), what: ORD.linesText(C.D.portfolio, o), note: 'For ' + (o.customer || 'the customer'), hasNote: true, focus: false,
      srcTag: '', hasSrcTag: false, srcName: by ? by.statement : 'No R&D objective yet', srcSub: by ? 'Delivers it · ' + RAID.app(C.D, by.id) : '',
      need: F.dayAuto(o.shipBy, today), exp: w.text, expSub: w.sub,
      stCls: w.cls, stWord: w.word, why: w.wait,
      owner: raidPerson(''), cls: 'raid-tr raid-ord' + (w.tone === 'bad' ? ' raid-att-bad' : w.tone === 'warn' ? ' raid-att-warn' : ''),
      edit: null, canEdit: false, more: raidMenu(C, 'raid.o:' + o.id, []), moreAria: ''
    };
  });
  /* what others need from this objective: their dependencies on its gates, and in Execution the orders it delivers */
  const inb = RAID.inbound(C, ctx).map((x) => {
    const dep = x.dep, st = RAID.depState(C, ctx, dep), o = x.o, dv = RAID.div(C.D, o.id);
    return {
      k: 'raid-in-' + dep.did, who: o.statement, whoSub: RAID.app(C.D, o.id) + ' · ' + (dv ? dv.name || dv.id : '') + ' · ' + F.people(RD.ownersOf(o)),
      what: dep.what, gateTag: FMEA.gateLabel(x.f.doc, x.f.g.id), gateName: x.f.g.name || x.f.g.id,
      need: F.dayAuto(dep.neededBy, today), ours: st.exp, oursSub: '',
      stCls: 'st ' + F.tone(st.tone), stWord: st.word, why: st.why
    };
  });
  const ordOut = RAID.orders(C, ctx, 'delivers').map((x) => {
    const o = x.o, w = x.w, so = RAID.obj(C.D, o.salesObjectiveId), dv = so ? RAID.div(C.D, so.id) : null;
    return {
      k: 'raid-oo-' + o.id, who: so ? so.statement : 'Sales', whoSub: so ? 'Sales · ' + (dv ? dv.name || dv.id : '') + ' · ' + F.people(RD.ownersOf(so)) : 'No Sales objective yet',
      what: ORD.linesText(C.D.portfolio, o), gateTag: ORD.label(o), gateName: 'Ships to ' + (o.customer || 'the customer'),
      need: F.dayAuto(o.shipBy, today), ours: w.text, oursSub: w.sub,
      stCls: w.cls, stWord: w.word, why: w.wait
    };
  });
  const byKey = (a, b) => { for (let j = 0; j < 4; j++) if (a.sortKey[j] !== b.sortKey[j]) return a.sortKey[j] < b.sortKey[j] ? -1 : 1; return 0; };
  const all = rows.concat(ordRows).sort(byKey), others = inb.concat(ordOut);
  return {
    rows: all, has: all.length > 0, count: F.plural(all.length, 'thing') + ' we need', canEdit: !ro, add: () => RAID.openNew(C, ctx, 'd'),
    emptyText: 'Nothing recorded. Add what this objective needs from another objective or from outside, and when.',
    others: others, hasOthers: others.length > 0, othersCount: String(others.length),
    othersEmpty: 'No other objective has a dependency on this one.',
    othersLede: APP === 'sales' ? 'Worked out from their dependencies on this objective’s stage-gates.' : 'Worked out from their dependencies on this objective’s stage-gates, and from the orders it delivers.',
    rule: 'Late: it comes after you need it. At risk: ' + RAID.days(RD.RAID_MARGIN) + ' or less to spare, its gate is overdue, or it has no date. A stage-gate’s planned date updates as its owner plans; an outside party’s promise is typed in.' + (APP === 'sales' ? ' Orders show where each one is, from the Orders tab.' : '')
  };
}

/* ================================================================== the sheets */
function raidItemVM(C, ctx, sh) {
  const k = sh.data.k, id = sh.data.id, d = sh.d, today = ctx.today, D = C.D;
  const x = id ? RD.raidFind(ctx.doc, k, id) : null;
  if (id && !x) return { gone: true, title: 'Gone', sub: 'This ' + RAID_WORD[k] + ' was deleted.' };
  if (!ctx.obj) return { gone: true, title: 'Gone', sub: 'Its objective isn’t on this page any more.' };
  const vm = { gone: false, isA: k === 'a', isI: k === 'i', isD: k === 'd', title: x ? F.cap(RAID_WORD[k]) + ' ' + RAID.tag(k, x) : 'New ' + RAID_WORD[k], sub: ctx.obj.statement,
    people: RAID.people(C, ctx, d.owner), owner: d.owner, onOwner: C.bindDraft('owner'),
    canDel: !!x, del: () => RAID.del(C, ctx, k, x), delLabel: 'Delete ' + RAID_WORD[k] };
  if (k === 'a') {
    const st = RAID_A[(x && x.status) || 'check'];
    Object.assign(vm, {
      text: d.text, onText: C.bindDraft('text'), rides: d.rides, onRides: C.bindDraft('rides'),
      checkBy: d.checkBy, onCheckBy: C.bindDraft('checkBy'), how: d.how, onHow: C.bindDraft('how'),
      isOld: !!x, stCls: 'st ' + F.tone(st.tone), stWord: st.label,
      stLine: x && x.status && x.status !== 'check' ? (x.status === 'wrong' ? 'Proved wrong ' : 'Checked ') + F.dayY(x.decided) + (x.outcome ? ': ' + x.outcome : '') + '.' : 'Not checked yet.',
      canHold: !!x && x.status !== 'holds', hold: () => RAID.holds(C, ctx, x),
      canWrong: !!x && x.status !== 'wrong', wrong: () => RAID.wrong(C, ctx, x, true),
      okLabel: x ? 'Save' : 'Add assumption'
    });
  } else if (k === 'i') {
    let fromNote = '';
    const fr = d.from || {};
    if (fr.kind === 'risk') {
      const p = (ctx.doc.risks || []).find((y) => y.rid === fr.rid), hit = RAID.cause(p, fr.cid);
      if (hit) {
        const rpn = RD.calcRpn(hit.c.severity, hit.c.occurrence, hit.c.detection);
        fromNote = 'From the risk “' + p.problem + '”, cause: ' + hit.c.cause + ' (RPN ' + rpn + ', ' + FMEA_BAND[RD.rpnBand(rpn)].word.toLowerCase() + '). The cause stays in the FMEA, with this issue beside it.';
      }
    } else if (fr.kind === 'assumption') {
      const a = RD.raidFind(ctx.doc, 'a', fr.aid);
      if (a) fromNote = 'Raised because ' + RAID.tag('a', a) + ' was proved wrong: “' + a.text + '”.';
    } else if (fr.kind === 'dependency') {
      const dp = RD.raidFind(ctx.doc, 'd', fr.did);
      if (dp) fromNote = 'Raised from ' + RAID.tag('d', dp) + ', ' + dp.what + '.';
    }
    /* what it can block: the objective's stage-gates still to pass, and its key results; anything it blocks already
       stays on the list, so it can be taken off */
    const blocks = d.blocks;
    const gates = FMEA.gatesOf(ctx.doc, ctx.objId).filter((g) => blocks.indexOf(g.id) >= 0 || RD.classifyGate(g, today).indexOf('passed') !== 0);
    const krs = ((ctx.doc && ctx.doc.keyResults) || []).filter((r) => r.objectiveId === ctx.objId);
    const opt = (bid, label, sub) => ({ label: label, sub: sub, on: blocks.indexOf(bid) >= 0, toggle: () => { const b = C.draft().blocks.slice(); const j = b.indexOf(bid); if (j >= 0) b.splice(j, 1); else b.push(bid); C.setDraft({ blocks: b }); } });
    Object.assign(vm, {
      hasFrom: !!fromNote, fromNote: fromNote,
      title2: d.title, onTitle: C.bindDraft('title'), detail: d.detail, onDetail: C.bindDraft('detail'),
      pri: ['high', 'med', 'low'].map((v) => ({ label: RAID_P[v].label, on: d.priority === v ? 'true' : 'false', pick: () => C.setDraft({ priority: v }) })),
      target: d.target, onTarget: C.bindDraft('target'), next: d.next, onNext: C.bindDraft('next'),
      sts: ['open', 'progress', 'resolved'].map((v) => ({ label: RAID_I[v].label, on: d.status === v ? 'true' : 'false', pick: () => C.setDraft({ status: v }) })),
      isResolved: d.status === 'resolved', resolution: d.resolution, onResolution: C.bindDraft('resolution'),
      blockOpts: gates.map((g) => opt(g.id, FMEA.gateLabel(ctx.doc, g.id) + ' · ' + (g.name || g.id), 'Stage-gate, ' + RAID.due(g, today)))
        .concat(krs.map((r) => opt(r.id, RAID.krTag(ctx.doc, r) + ' · ' + (r.statement || r.id), 'Key result'))),
      hasBlockOpts: gates.length + krs.length > 0,
      okLabel: x ? 'Save' : 'Raise issue'
    });
  } else {
    /* a dependency: on another objective's stage-gate, or on someone outside */
    const isGate = d.srcKind === 'gate';
    const gf = d.srcGate ? RAID.gate(D, d.srcGate) : null;
    const srcObj = d.srcObj || (gf ? gf.g.objectiveId : '');
    const objs = ((D.portfolio && D.portfolio.objectives) || []).filter((o) => o.id !== ctx.objId && !TENT.hidden(D.portfolio, o.id) && (!SAFE.endOf(C, o.id) || o.id === srcObj));   // nothing waits on one that has ended
    const objOpts = [{ v: '', label: 'Pick an objective' }].concat(objs.map((o) => { const dv = RAID.div(D, o.id); return { v: o.id, label: o.statement + (dv ? ' · ' + (dv.name || dv.id) : '') }; }));
    let gateOpts = [{ v: '', label: srcObj ? 'Pick its stage-gate' : 'Pick an objective first' }];
    if (srcObj) {
      const dk = Object.keys(D.docs || {}).find((kk) => ((D.docs[kk] || {}).stageGates || []).some((g) => g.objectiveId === srcObj));
      const doc = dk ? D.docs[dk] : null;
      gateOpts = gateOpts.concat(FMEA.gatesOf(doc, srcObj).map((g) => ({ v: g.id, label: FMEA.gateLabel(doc, g.id) + ' · ' + (g.name || g.id) + ', ' + RAID.due(g, today) })));
    }
    /* where it would stand, as you type */
    const probe = { neededBy: F.fromIso(d.neededBy), received: x ? x.received : null,
      src: isGate ? { kind: 'gate', id: d.srcGate } : { kind: 'outside', name: d.srcName, promised: F.fromIso(d.srcPromised) } };
    const ready = isGate ? !!gf : !!String(d.srcName || '').trim();
    const st = ready ? RAID.depState(C, ctx, probe) : null;
    const low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    const preview = !st ? '' : (isGate ? st.srcName + ' (' + st.srcTag + ') is ' + low(st.exp) : d.srcName.trim() + ': ' + low(st.exp)) + '. '
      + (probe.neededBy != null ? 'You need it by ' + F.dayAuto(probe.neededBy, today) + ': ' : '') + st.word.toLowerCase() + (st.why ? ', ' + low(st.why) : '') + '.';
    Object.assign(vm, {
      what: d.what, onWhat: C.bindDraft('what'),
      kinds: [['gate', 'Another objective'], ['outside', 'Outside the company']].map((v) => ({ label: v[1], on: d.srcKind === v[0] ? 'true' : 'false', pick: () => C.setDraft({ srcKind: v[0] }) })),
      isGate: isGate, isOutside: !isGate,
      srcObj: srcObj, objOpts: objOpts, onObj: (e) => C.setDraft({ srcObj: e.target.value, srcGate: '' }),
      srcGate: d.srcGate, gateOpts: gateOpts, onGate: C.bindDraft('srcGate'),
      srcName: d.srcName, onName: C.bindDraft('srcName'), srcPromised: d.srcPromised, onPromised: C.bindDraft('srcPromised'),
      neededBy: d.neededBy, onNeeded: C.bindDraft('neededBy'), note: d.note, onNote: C.bindDraft('note'),
      hasPreview: !!preview, preview: preview, previewCls: 'note ' + (st ? F.tone(st.tone) : ''),
      liveHint: isGate ? 'Its owner’s plan sets the date: when the stage-gate moves or passes, this follows.' : 'Type the date they promised; change it when they do.',
      okLabel: x ? 'Save' : 'Add dependency'
    });
  }
  vm.ok = () => raidSave(C, ctx);
  return vm;
}

function raidSave(C, ctx) {
  const sh = C.sheet();
  const k = sh.data.k, id = sh.data.id, d = sh.d, docKey = ctx.docKey, objId = ctx.objId, today = ctx.today;
  const who = (C.viewer() || {}).email || '';
  const t = (v) => String(v || '').trim();
  const err = k === 'a' ? (!t(d.text) ? 'Say what the plan takes as true.' : '')
    : k === 'i' ? (!t(d.title) ? 'Say what the issue is.' : d.status === 'resolved' && !t(d.resolution) ? 'Say how it was resolved.' : '')
      : !t(d.what) ? 'Say what this objective needs.' : d.srcKind === 'gate' && !d.srcGate ? 'Pick the stage-gate it comes from.' : d.srcKind !== 'gate' && !t(d.srcName) ? 'Say who it comes from.' : !d.neededBy ? 'Say when you need it.' : '';
  if (err) { C.sheetErr(err); return; }
  let fields;
  if (k === 'a') fields = { text: t(d.text), rides: t(d.rides), owner: d.owner || '', checkBy: F.fromIso(d.checkBy), how: t(d.how) };
  else if (k === 'i') fields = { title: t(d.title), detail: t(d.detail), priority: d.priority, owner: d.owner || '', target: F.fromIso(d.target), status: d.status, next: t(d.next), blocks: d.blocks.slice(), resolution: d.status === 'resolved' ? t(d.resolution) : '' };
  else fields = { what: t(d.what), src: d.srcKind === 'gate' ? { kind: 'gate', id: d.srcGate } : { kind: 'outside', name: t(d.srcName), promised: F.fromIso(d.srcPromised) }, neededBy: F.fromIso(d.neededBy), owner: d.owner || '', note: t(d.note) };
  const ok = C.mutate((D) => {
    const doc = D.docs[docKey];
    let x = id ? RD.raidFind(doc, k, id) : null;
    if (id && !x) return false;
    if (!x) {
      if (k === 'a') fields.status = 'check';
      if (k === 'i') Object.assign(fields, { raised: today, raisedBy: who, from: d.from || null });
      x = RD.raidAdd(doc, k, objId, fields);
    } else Object.assign(x, fields);
    if (k === 'i') {
      if (d.status === 'resolved' && x.resolvedOn == null) x.resolvedOn = today;
      if (d.status !== 'resolved') delete x.resolvedOn;
      /* raised from an assumption proved wrong: that assumption's follow-up */
      const a = x.from && x.from.kind === 'assumption' ? RD.raidFind(doc, 'a', x.from.aid) : null;
      if (a && !RD.raidFollowed(doc, a)) a.follow = { kind: 'issue', id: x.iid };
    }
  }, { msg: id ? 'Saved.' : RAID_WORD[k] === 'issue' ? 'Issue raised.' : F.cap(RAID_WORD[k]) + ' added.' });
  if (ok) C.closeAllSheets();
}

function raidWrongVM(C, ctx, sh) {
  const a = RD.raidFind(ctx.doc, 'a', sh.data.aid), d = sh.d;
  if (!a) return { gone: true, title: 'Gone', sub: 'This assumption was deleted.' };
  const f = d.follow;
  const pick = (v) => () => C.setDraft({ follow: v });
  return {
    gone: false, title: 'Proved wrong', sub: RAID.tag('a', a) + ' · ' + a.text,
    lead: a.rides ? 'What rides on it: ' + a.rides + '.' : 'Say what you found, then what follows.',
    learned: d.learned, onLearned: C.bindDraft('learned'),
    isIssue: f === 'issue', isRisk: f === 'risk', isNone: f === 'none',
    pickIssue: pick('issue'), pickRisk: pick('risk'), pickNone: pick('none'),
    why: d.why, onWhy: C.bindDraft('why'),
    okLabel: f === 'issue' ? 'Mark proved wrong and raise the issue' : f === 'risk' ? 'Mark proved wrong and add the risk' : 'Mark proved wrong',
    ok: () => raidWrongSave(C, ctx, a, d)
  };
}
function raidWrongSave(C, ctx, a, d) {
  const learned = String(d.learned || '').trim(), why = String(d.why || '').trim(), f = d.follow;
  if (!learned) { C.sheetErr('Say what you found.'); return; }
  if (f === 'none' && !why) { C.sheetErr('Say why nothing more follows.'); return; }
  const docKey = ctx.docKey, today = ctx.today, aid = a.aid;
  /* a new FMEA problem keeps the id it was opened with, so the assumption points at it from now on; until it is
     saved, the assumption still needs attention (RD.raidFollowed) */
  const blank = f === 'risk' ? Object.assign(FMEA.blank(ctx.objId), { problem: learned }) : null;
  const ok = C.mutate((D) => {
    const x = RD.raidFind(D.docs[docKey], 'a', aid);
    if (!x) return false;
    Object.assign(x, { status: 'wrong', decided: today, decidedBy: (C.viewer() || {}).email || '', outcome: learned });
    if (f === 'none') x.follow = { kind: 'none', why: why };
    else if (f === 'risk') x.follow = { kind: 'risk', id: blank.rid };
  }, { msg: RAID.tag('a', a) + ' proved wrong.' });
  if (!ok) return;
  C.closeAllSheets();
  if (f === 'issue') RAID.openNew(C, ctx, 'i', { title: learned, from: { kind: 'assumption', aid: aid } });
  if (f === 'risk') { C.openSheet('fmea.edit', { rid: '' }, blank); }
}

MODS.raid = {
  state: { raid_sec: '', raid_done: false, raid_focus: '' },
  vm(C, ctx) {
    const top = C.sheet();
    const s = RAID.sum(C, ctx), sec = C.state.raid_sec || '';
    return {
      head: raidHeadVM(C, ctx, s),
      showR: !sec || sec === 'r', showA: !sec || sec === 'a', showI: !sec || sec === 'i', showD: !sec || sec === 'd',
      a: raidAssumptionsVM(C, ctx, s), i: raidIssuesVM(C, ctx, s), d: raidDepsVM(C, ctx, s),
      item: top && top.kind === 'raid.item' ? raidItemVM(C, ctx, top) : null,
      wrong: top && top.kind === 'raid.wrong' ? raidWrongVM(C, ctx, top) : null
    };
  },
  /* the header search: assumptions, issues and dependencies of this division's objectives */
  search(C, ctx, q) {
    const t = String(q || '').trim().toLowerCase();
    if (!t) return [];
    const objs = {};
    (ctx.allObjs || []).forEach((o) => { objs[o.id] = o; });
    const out = [];
    [['a', 'text', 'Assumption'], ['i', 'title', 'Issue'], ['d', 'what', 'Dependency']].forEach(([k, field, word]) => {
      ((ctx.doc && ctx.doc[RD.RAID_LISTS[k]]) || []).forEach((x) => {
        const o = objs[x.objectiveId];
        if (!o || RD.isCopyId(x.aid || x.iid || x.did) || String(x[field] || '').toLowerCase().indexOf(t) < 0) return;
        out.push({ label: x[field], sub: word + ' ' + RAID.tag(k, x) + ' in ' + o.statement, go: () => RAID.go(C, ctx, k, x) });
      });
    });
    return out.slice(0, 8);
  }
};

/* ================================================================== the item cards (December 9; kit/items.js)
   An assumption's, an issue's and a dependency's card: what it is, where it stands in the RAID log's words, the
   facts its row shows, and what needs attention (a check overdue, the next step, a dependency arriving late). */
function raidItemOf(C, k, id) {
  const docs = C.D.docs || {};
  for (const key of Object.keys(docs)) {
    const x = RD.raidFind(docs[key], k, id);
    if (x) {
      const o = ITEMS.octx(C, x.objectiveId);
      if (o) return { x: x, o: o, ctx: { doc: o.doc, docKey: o.docKey, objId: o.objId, obj: o.o, today: o.today, P: o.P, em: o.em } };
    }
  }
  return null;
}
function raidWho(email, none) { return email ? { v: F.name(email), av: F.initials(email) } : { v: none || 'Nobody yet', av: '' }; }
function raidItemAsm(C, id) {
  const f = raidItemOf(C, 'a', id);
  if (!f) return null;
  const a = f.x, td = f.ctx.today, stKey = a.status || 'check', st = RAID_A[stKey];
  const att = RD.raidAssumptionAttention(f.ctx.doc, a, td);
  const T = ITEMS.part, who = raidWho(a.owner);
  const facts = [{ k: 'Rides on it', v: a.rides || '' }, { k: 'How we’ll check', v: a.how || '' }];
  if (stKey === 'check') facts.push({ k: 'Check by', v: a.checkBy != null ? ITEMS.when(a.checkBy, td) : 'No date yet' });
  else facts.push({ k: 'Checked', v: F.dayAuto(a.decided, td) + (a.outcome ? ': ' + a.outcome : '') });
  const parts = [T.status([{ tone: st.tone, word: st.label }]), T.facts(facts)];
  if (att === 'overdue') parts.push(T.att('bad', [{ t: 'Its check is ' }, { t: F.plural(td - a.checkBy, 'day') + ' overdue', b: true }], 'clock'));
  else if (att === 'loose') parts.push(T.att('bad', [{ t: 'Proved wrong, ', b: true }, { t: 'and nothing done about it yet' }]));
  return { kindLabel: 'Assumption', code: RAID.tag('a', a), name: a.text || 'Unnamed assumption', av: who.av, sub: a.owner ? who.v + ' checks it' : 'Nobody checks it yet', parts: parts };
}
function raidItemIss(C, id) {
  const f = raidItemOf(C, 'i', id);
  if (!f) return null;
  const i = f.x, ctx = f.ctx, td = ctx.today, stKey = i.status || 'open', st = RAID_I[stKey], pri = RAID_P[i.priority || 'med'];
  const done = stKey === 'resolved', late = !done && i.target != null && i.target < td;
  const fr = i.from || {};
  let from = '';
  if (fr.kind === 'risk') { const p = (ctx.doc.risks || []).find((x) => x.rid === fr.rid); from = p ? 'From a risk that happened: “' + p.problem + '”' : 'From a risk that happened'; }
  else if (fr.kind === 'assumption') { const a = RD.raidFind(ctx.doc, 'a', fr.aid); from = a ? 'From ' + RAID.tag('a', a) + ', proved wrong' : 'From an assumption proved wrong'; }
  else if (fr.kind === 'dependency') { const d = RD.raidFind(ctx.doc, 'd', fr.did); from = d ? 'From ' + RAID.tag('d', d) + ', ' + d.what : 'From a dependency'; }
  const blocks = [];
  (i.blocks || []).forEach((bid) => {
    const g = RAID.gate(C.D, bid);
    if (g) { blocks.push({ t: FMEA.gateLabel(g.doc, bid), tag: true }); return; }
    const kr = (ctx.doc.keyResults || []).find((x) => x.id === bid);
    if (kr) blocks.push({ t: RAID.krTag(ctx.doc, kr), tag: true });
  });
  const who = raidWho(i.owner);
  const T = ITEMS.part;
  const facts = [
    { k: 'Owner', v: who.v, av: who.av },
    { k: 'Raised', v: F.dayAuto(i.raised, td) + (done ? '' : i.raised != null ? ', open ' + F.plural(td - i.raised, 'day') : '') },
    done ? { k: 'Resolved', v: i.resolvedOn != null ? F.dayAuto(i.resolvedOn, td) : 'Yes' }
      : { k: 'Fix by', v: i.target == null ? 'No date yet' : late ? F.dayAuto(i.target, td) + ', ' + F.plural(td - i.target, 'day') + ' overdue' : ITEMS.when(i.target, td), tone: late ? 'bad' : '' },
    { k: 'Blocks', v: blocks }
  ];
  const parts = [T.status([{ tone: st.tone, word: st.label }], [], { tone: pri.tone, text: pri.label }), T.facts(facts)];
  if (done && i.resolution) parts.push(T.att('ok', [{ t: 'Resolved: ', b: true }, { t: i.resolution }], 'check'));
  else if (!done && i.next) parts.push(T.att('info', [{ t: 'Next: ', b: true }, { t: i.next }], 'arrow'));
  return { kindLabel: 'Issue', code: RAID.tag('i', i), name: i.title || 'Unnamed issue', sub: from || i.detail || '', parts: parts };
}
function raidItemDep(C, id) {
  const f = raidItemOf(C, 'd', id);
  if (!f) return null;
  const d = f.x, td = f.ctx.today;
  const st = RAID.depState(C, f.ctx, d);
  const who = raidWho(d.owner);
  const T = ITEMS.part;
  const src = (st.srcTag ? [{ t: st.srcTag, code: true }] : []).concat([{ t: st.srcName + (st.srcSub ? ', in ' + st.srcSub.split(' · ')[0] : '') }]);
  const parts = [
    T.status([{ tone: st.tone, word: st.word }]),
    T.facts([{ k: 'From', v: src }, { k: 'Needed by', v: F.dayAuto(d.neededBy, td) + (st.exp && st.exp !== '—' ? ' · ' + st.exp.charAt(0).toLowerCase() + st.exp.slice(1) : '') }, { k: 'Owner', v: who.v, av: who.av }])
  ];
  if (st.key === 'late' || st.key === 'risk') parts.push(T.att(st.key === 'late' ? 'bad' : 'warn', / after you need it$/.test(st.why) ? [{ t: 'Arrives ' }, { t: st.why, b: true }] : st.why, 'clock'));
  return { kindLabel: 'Dependency', code: RAID.tag('d', d), name: d.what || 'Unnamed dependency', sub: d.note || '', parts: parts };
}
ITEMS.kind('asm', { label: 'Assumption', build: raidItemAsm });
ITEMS.kind('iss', { label: 'Issue', build: raidItemIss });
ITEMS.kind('dep', { label: 'Dependency', build: raidItemDep });
SAFE.edit('raid.wrong', { given: SAFE.given('already settled'), learned: null, follow: null, why: null });
SAFE.edit('raid.item', (function () {   // the fields, for what someone else changes while an entry is open (kit/safe.js)
  const d = (l) => [l, SAFE.day], w = (l) => [l, SAFE.people];
  return { text: ['assumption'], rides: ['what rides on it'], owner: w('owner'), checkBy: d('check-by date'), how: ['how it will be checked'], title: ['issue'], detail: ['detail'], priority: ['priority'], target: d('target date'), status: ['status'], next: ['next step'],
    blocks: ['what it blocks', () => null], from: null, resolution: ['resolution'], what: ['dependency'], srcKind: null, srcObj: ['objective it comes from', () => null], srcGate: ['stage-gate it comes from', () => null], srcName: ['who it comes from'], srcPromised: d('promised date'), neededBy: d('needed-by date'), note: ['note'] };
})());

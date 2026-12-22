/* ============================================================================
   qc: closing a quarter (December 22; claude/quarter-close-small-screens.md, C-1 B, C-2 A, C-3 B).
   One sheet closes a division's quarter: every objective still open from it is achieved, abandoned, or continued in the
   current quarter, and its score is recorded as that quarter's result whichever it is. One that is continued closes too,
   and a new objective in the current quarter takes what is left of it (RD.continueObjective, where the rules are).
     QC.open(C, divId, quarter, only)   the sheet: a division's quarter, or one objective of it (only: its id)
     QC.over(C, divId)                  the quarters that are over with something still open from them
     QC.may(C, divId)                   is there one this person may close? (its owners, the division's lead, the CTO, the CEO: D-12)
     QC.mayContinue(C)                  the CTO and the CEO: a continued one is a new objective in the plan (C-3 B)
     QC.head(C, o, end)                 what an objective's page says of the quarter before or after it
     QC.takeBack(C, objId)              undoes a Continue, after asking
   Execution and Sales open it from "Still open from Q4 2026" and from End objective once the quarter is over; Planning from
   its Overview (part-panel.html). The sheet's drafts are keyed by objective: { pick, note, end, to, kr }.
   ========================================================================== */
const QC = {
  now(C) { return F.qOfDay(C.today()); },
  div(C, id) { return (C.D.portfolio.divisions || []).find((d) => d && d.id === id) || null; },
  key(C, divId) { return (RD.divisionKind(QC.div(C, divId)) === 'biz' ? 'BIZ-' : 'EXEC-') + divId; },
  doc(C, divId) { return (C.D.docs || {})[QC.key(C, divId)] || null; },
  em(C, divId) { return C.engineMap({ [divId]: QC.doc(C, divId) || {} }); },
  obj(C, id) { return (C.D.portfolio.objectives || []).find((o) => o && o.id === id) || null; },
  end(C, o) { const d = o ? QC.doc(C, o.divisionId) : null; return d ? RD.objectiveEndState(d.objectiveState, o.id) : null; },
  /* a division's committed objectives of a quarter: { open, closed: [{ o, rec }] } */
  list(C, divId, q) {
    const P = C.D.portfolio, out = { open: [], closed: [] };
    (P.objectives || []).filter((o) => o && o.divisionId === divId && o.quarter === q && RD.isCommitted(P, 'objective', o.id)).forEach((o) => { const r = QC.end(C, o); if (r) out.closed.push({ o: o, rec: r }); else out.open.push(o); });
    return out;
  },
  over(C, divId) {
    const now = QC.now(C), P = C.D.portfolio;
    if (!QC.doc(C, divId)) return [];
    return K.uniq((P.objectives || []).filter((o) => o && o.divisionId === divId && RD.quarterIndex(o.quarter) != null && o.quarter < now && RD.isCommitted(P, 'objective', o.id) && !QC.end(C, o)).map((o) => o.quarter)).sort();
  },
  may(C, divId) { return !C.state.ro && QC.over(C, divId).some((q) => QC.list(C, divId, q).open.some((o) => SAFE.mayEnd(C, o))); },
  mayContinue(C) { return C.canEditPlan(); },
  isOver(C, o) { return !!o && RD.quarterIndex(o.quarter) != null && o.quarter < QC.now(C); },
  open(C, divId, q, only) {
    if (C.state.ro) { C.guard(); return; }
    if (LIVE && !(C.net && C.net.loaded)) { C.guard(); return; }
    C.openSheet('qc.close', { divId: divId, q: q, only: only || '' }, { pick: {}, note: {}, end: {}, to: {}, kr: {} }, (X, at) => { if (only) at(only); QC.open(X, divId, q, only); });
  },
  krs(C, divId, objId) { const d = QC.doc(C, divId) || {}; return (d.keyResults || []).filter((k) => k && k.objectiveId === objId).map((k) => ({ k: k, tag: SAFE.tagOf(d, 'keyResults', k) })); },

  /* the current quarter as it would be with this one continued: the real thing, done on a copy. -> { start: the new
     objective's score, follows: [text] } */
  preview(C, o, krIds, end) {
    return C.keep('qc.pre:' + [o.id, end, krIds.join()].join('|'), () => {
      const D = C.D, divId = o.divisionId, to = QC.now(C), td = C.today(), P = D.portfolio, P2 = K.clone(P), d2 = K.clone(QC.doc(C, divId));
      const docs = {};
      Object.keys(D.docs || {}).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m && D.docs[k]) docs[m[1]] = D.docs[k]; });
      docs[divId] = d2;
      let od = null;
      if (D.orders && D.orders.orders) { od = Object.assign({}, D.orders, { orders: {}, tracking: Object.assign({}, D.orders.tracking) }); Object.keys(D.orders.orders).forEach((k) => { const x = D.orders.orders[k]; od.orders[k] = x && (x.deliveringObjectiveId === o.id || x.salesObjectiveId === o.id) ? K.clone(x) : x; }); }
      const em = () => RD.withPortfolio(P2, Object.assign({}, D.spec, { [divId]: d2 }));
      try {
        const r = RD.continueObjective(P2, d2, od, o.id, { quarter: to, krIds: krIds, end: end, day: td, em: em() });
        if (!r) return { start: null, follows: [] };
        RD.setPullSource(() => ({ portfolio: P2, docs: docs, spec: D.spec || {}, orders: od, today: D.today, todayIso: D.todayIso || F.iso(D.today) }));
        const nu = P2.objectives.find((x) => x.id === r.id), start = RD.objectiveScore(r.id, em());
        return { start: start, follows: qcFollows(P, P2, nu, RD.cascade(P2, RD.withPortfolio(P2, docs), td)) };
      } catch (e) { try { console.error('[calm] the preview of a continued objective failed', e); } catch (x) { /* no console */ } return { start: null, follows: [] }; } finally { C.pullHook(); }
    });
  },

  /* the notes on an objective's page: { from } on one that continues another, { to } on one that was continued */
  head(C, o, end) {
    const out = { from: null, to: null }, td = C.today();
    if (!o) return out;
    const was = o.continues ? QC.obj(C, o.continues) : null, wr = was ? QC.end(C, was) : null;
    if (was) {
      const here = {};
      QC.krs(C, o.divisionId, o.id).forEach((x) => { here[x.k.id] = 1; });
      const left = wr ? QC.krs(C, was.divisionId, was.id).filter((x) => !RD.isCopyId(x.k.id)) : [], met = left.filter((x) => { const s = (wr.krs[x.k.id] || [null])[0]; return s != null && Math.round(s) >= 100; });
      const tags = F.list(left.map((x) => x.tag)), one = left.length === 1;
      out.from = {
        text: 'Continued from ' + F.q(was.quarter) + (wr && wr.score != null ? ', which closed at ' + F.score(wr.score) + '.' : '.'),
        sub: !left.length ? 'Every key result went on.' : tags + (met.length === left.length ? (one ? ' was met then and stays there.' : ' were met then and stay there.') : (one ? ' stayed there.' : ' stayed there.')),
        label: 'Open ' + F.q(was.quarter), go: () => QC.go(C, was.id)
      };
    }
    if (end && end.status === 'continued') {
      const nu = QC.obj(C, end.to), q = nu ? F.q(nu.quarter) : '';
      out.to = {
        q: q,
        hint: 'It closed ' + F.dayY(end.endedDay) + '. This page is the record of ' + F.q(end.quarter) + ', so nothing on it changes.' + (nu ? '' : ' The objective it went on in was deleted in Planning.'),
        can: !!nu, label: 'Open ' + q, go: () => { if (nu) QC.go(C, nu.id); },
        back: !C.state.ro && QC.mayContinue(C) && RD.takeBackWhy(C.D.portfolio, QC.doc(C, o.divisionId), o.id) === '', backLabel: 'Take it back…', takeBack: () => QC.takeBack(C, o.id)
      };
    }
    return out;
  },
  /* an objective's page; on a view page (?view=), which stays with its objective, the same view of it in a new tab */
  go(C, id) {
    const x = C.ctx || {};
    if (typeof shellOpenObjective !== 'function') return;
    if (x.view) shellOpenTab(C, { objective: id, view: x.view, tab: x.view, ro: !!C.state.ro }); else shellOpenObjective(C, id);
  },

  takeBack(C, objId) {
    const o = QC.obj(C, objId), r = QC.end(C, o);
    if (C.state.ro) { C.guard(); return; }
    if (!r || r.status !== 'continued') return;
    if (!QC.mayContinue(C)) { C.toast('Only the CTO and the CEO can take a continued objective back.', 'info'); return; }
    const nu = QC.obj(C, r.to), q = F.q(r.quarter), nq = nu ? F.q(nu.quarter) : '';
    C.confirm({
      title: 'Take it back to ' + q + '?', ok: 'Take it back',
      body: 'Its ' + q + ' result is dropped and it’s open again, with whatever was added to its ' + nq + ' objective since. That objective goes. Dates nobody has changed go back to what they were.',
      onOk: () => {
        const why = RD.takeBackWhy(C.D.portfolio, QC.doc(C, o.divisionId), objId);
        if (why) { C.toast({ ended: 'Its ' + nq + ' objective has ended, so it can’t be taken back.', planned: 'Its ' + nq + ' plan has been locked or revised since, so it can’t be taken back.' }[why] || 'It can’t be taken back any more.', 'info'); return; }
        C.mutate((D) => !!RD.takeBackObjective(D.portfolio, D.docs[QC.key(C, o.divisionId)], D.orders || null, objId, { by: qcMe(C), at: C.now() }), { allowRo: true, msg: 'Taken back: it’s open again in ' + q + '.' });
        if (!(C.ctx && C.ctx.view)) QC.go(C, objId);
      }
    });
  }
};
function qcMe(C) { const v = C.viewer(); return (v && v.email) || ''; }
/* 'Oct 1 to Dec 18' this year, 'Oct 1 to Dec 18, 2026' in another */
function qcSpan(a, b, td) { return a == null || b == null ? 'No dates' : F.dateOf(a).getUTCFullYear() === F.dateOf(b).getUTCFullYear() ? F.day(a) + ' to ' + F.dayAuto(b, td) : F.dayAuto(a, td) + ' to ' + F.dayAuto(b, td); }
/* what the new objective's dates move: its milestones, its initiative and the objectives that wait on it */
function qcFollows(P, P2, nu, c) {
  const out = [];
  (nu.milestoneIds || []).forEach((id) => {
    const m = (P.milestones || []).find((x) => x && x.id === id), e = c.milestoneEffective[id];
    if (m && m.completedDate == null && e != null && m.plannedDate != null && e > m.plannedDate) out.push({ k: 'ms-' + id, t: 'Milestone “' + m.name + '” is then expected ' + F.day(e) + ', not ' + F.day(m.plannedDate) + '.' });
  });
  const I = (P.initiatives || []).find((x) => x && x.id === nu.initiativeId), ie = I ? c.initiativeProjectedEnd[I.id] : null;
  if (I && ie != null && I.plannedEnd != null && nu.plannedEnd > I.plannedEnd && ie > I.plannedEnd) out.push({ k: 'in-' + I.id, t: 'Its initiative, “' + I.name + '”, is then expected to end ' + F.day(ie) + ', not ' + F.day(I.plannedEnd) + '.' });
  (P2.objectiveEdges || []).filter((x) => x && x.fromObj === nu.id).forEach((x) => {
    const y = (P.objectives || []).find((z) => z && z.id === x.toObj), e = c.objectiveProjectedEnd[x.toObj];
    if (y && e != null && y.plannedEnd != null && e > y.plannedEnd) out.push({ k: 'ob-' + y.id, t: 'It holds up “' + y.statement + '”, which is then expected to end ' + F.day(e) + ', not ' + F.day(y.plannedEnd) + '.' });
  });
  return out;
}
/* 'PO-1041 for Tamarack Energy' */
function qcOrders(list) { const l = list.map((o) => ORD.label(o) + (o.customer ? ' for ' + o.customer : '')); return l.length > 3 ? l.slice(0, 3).join(', ') + ' and ' + (l.length - 3) + ' more' : F.list(l); }

/* one objective: what it stands at, its three outcomes, and what each asks */
function qcCardVM(C, S, o) {
  const d = S.d, id = o.id, td = C.today(), em = S.em, doc = S.doc, own = RD.ownersOf(o), q = F.q(S.q), nq = F.q(S.to);
  const sc = RD.objectiveScore(id, em), raw = RD.objectiveScore(id, em, true), band = F.band(sc), less = sc != null && raw != null && Math.round(raw) > Math.round(sc);
  const krs = QC.krs(C, S.divId, id).map((x) => { const s = RD.keyResultScore(x.k.id, em); return { id: x.k.id, tag: x.tag, name: x.k.statement || x.k.id, s: s, met: s != null && Math.round(s) >= 100 }; });
  const gates = (doc.stageGates || []).filter((g) => g && g.objectiveId === id), openG = gates.filter((g) => g.actualDate == null).length, met = krs.filter((k) => k.met).length;
  const pick = d.pick[id] || '', set = (f, k, v) => C.setDraft({ [f]: Object.assign({}, C.draft()[f], { [k]: v }) }), val = (e) => (e && e.target ? e.target.value : e);
  const on = (k) => (d.kr[k.id] != null ? d.kr[k.id] : !k.met), going = krs.filter(on), isGo = pick === 'continued', isEnd = pick === 'achieved' || pick === 'abandoned';
  const qEnd = F.qRange(S.q).end, qStart = F.qRange(S.to).start, x = {
    k: 'qc-' + id, id: id, name: o.statement || id, cls: 'qc-card' + (pick ? ' on' : ''), has: !!pick, isGo: isGo, isEnd: isEnd, pick: pick,
    owners: own.length ? F.list(own.map((e) => F.name(e))) : 'No owner', window: 'Planned ' + qcSpan(o.plannedStart, o.plannedEnd, td),
    krText: krs.length ? met + ' of ' + F.plural(krs.length, 'key result') + ' met' : 'No key results', gateText: gates.length ? (openG ? F.plural(openG, 'stage-gate') + ' not passed' : 'Every stage-gate passed') : 'No stage-gates',
    score: F.score(sc), st: 'st ' + F.tone(band), word: sc == null ? 'No score' : F.bandWord(band),
    partial: less, partialText: less ? 'Some readings are missing, so this is ' + Math.round(sc) + ', not ' + Math.round(raw) + '. Add them before you close it, if you have them.' : '',
    opts: [['achieved', 'Achieved'], ['abandoned', 'Abandoned'], ['continued', 'Continue in ' + nq]].map((y) => ({ k: 'qc-' + y[0], label: y[1], on: pick === y[0] ? 'true' : 'false', off: y[0] === 'continued' && !S.can, why: y[0] === 'continued' && !S.can ? 'Only ' + S.who + ' can continue an objective in ' + nq + '.' : '', pick: () => set('pick', id, pick === y[0] ? '' : y[0]) })),
    note: d.note[id] || '', onNote: (e) => set('note', id, val(e)), notePh: isGo ? 'What’s left, and why?' : 'How did it end?',
    end: d.end[id] != null ? d.end[id] : F.iso(qEnd), onEnd: (e) => set('end', id, val(e)),
    endHint: isEnd ? (openG ? 'Its ' + (openG === 1 ? 'unfinished stage-gate shows' : openG + ' unfinished stage-gates show') + ' as cancelled. ' : '') + 'Its page is read-only until someone reopens it.' : ''
  };
  if (!isGo) return x;
  /* ---- continued: what goes on, its dates, and what they move */
  const given = d.to[id], endDay = given != null ? F.fromIso(given) : null, dt = RD.carryDates(o, S.to, endDay), c = RD.carryOf(C.D.portfolio, doc, C.D.orders || null, id, going.map((k) => k.id), em, td);
  const pre = QC.preview(C, o, going.map((k) => k.id), dt.end), moves = dt.shift ? RD.carryDated(c) : [], nG = moves.filter((m) => m.kind === 'gate').length, nS = moves.length - nG, tag = {};
  krs.forEach((k) => { tag[k.id] = k.tag; });
  const ords = K.uniq(c.delivers.concat(c.takes)), stay = c.stays, gateN = c.gates.filter((g) => g.actualDate == null).length;
  const row = (k, label, text) => ({ k: 'qcc-' + k, label: label, text: text });
  const copied = [
    gateN ? row('gates', 'Stage-gates', gateN + ' not passed') : null,
    ords.length ? row('orders', ords.length === 1 ? 'Order' : 'Orders', qcOrders(ords)) : null,
    c.tiles ? row('tiles', 'Kanban', F.plural(c.tiles, 'unfinished tile')) : c.boards.length ? row('tiles', 'Kanban', 'its columns and swimlanes; every tile is finished') : null,
    c.raid ? row('raid', 'RAID log', F.plural(c.raid, 'open entry', 'open entries')) : null,
    c.trees.length ? row('trees', c.trees.length === 1 ? 'Logic tree' : 'Logic trees', F.list(c.trees.map((t) => '“' + (t.name || t.title || 'Main') + '”'))) : null
  ].filter(Boolean);
  const stays = [stay.gates ? F.plural(stay.gates, 'passed stage-gate') : '', stay.orders ? F.plural(stay.orders, APP === 'sales' || S.biz ? 'finished order' : 'shipped order') : '', stay.tiles ? F.plural(stay.tiles, 'finished tile') : '', stay.raid ? F.plural(stay.raid, 'closed RAID entry', 'closed RAID entries') : '', stay.trees ? F.plural(stay.trees, 'finished logic tree') : ''].filter(Boolean);
  const weeks = Math.abs(dt.shift) % 7 === 0 ? F.plural(Math.abs(dt.shift) / 7, 'week') : F.plural(Math.abs(dt.shift), 'day');
  const follows = pre.follows.slice();
  if (typeof PLK !== 'undefined' && PLK.on(C)) follows.push({ k: 'lock', t: 'Its plan locks ' + F.day(Math.max(td, PLK.qLockDay(C, S.to))) + ', as every ' + nq + ' plan does.' });
  return Object.assign(x, {
    goText: 'This one closes at ' + F.score(sc) + ' and stays as the record of ' + q + '. A new ' + nq + ' objective takes what’s left.',
    going: going.map((k) => k.id), bad: given != null && endDay == null ? 'date' : dt.end < qStart ? 'early' : '', newEnd: dt.end,
    hasKrs: krs.length > 0, krs: krs.map((k) => ({ k: 'qck-' + k.id, tag: k.tag, name: k.name, on: on(k), score: F.score(k.s), cls: 'st ' + F.tone(F.band(k.s)), hasTag: !on(k), tagText: k.met ? 'Met in ' + q : 'Stays in ' + q, rowCls: 'qc-kr' + (on(k) ? '' : ' off'), aria: 'Continue ' + k.tag + ' in ' + nq, toggle: () => set('kr', k.id, !on(k)) })),
    startText: going.length ? nq + ' starts at ' + F.score(pre.start) : nq + ' starts with no key results', startSt: 'st ' + F.tone(going.length ? F.band(pre.start) : 'none'),
    copied: copied, hasCopied: copied.length > 0, hasStays: stays.length > 0, hasCarry: copied.length > 0 || stays.length > 0, copyHead: copied.length ? 'Copied to the new objective' : 'Nothing else is left to copy', staysText: F.cap(F.list(stays)) + (stays.length === 1 && /^1 /.test(stays[0]) ? ' stays' : ' stay') + ' in ' + q + '.',
    to: given != null ? given : F.iso(dt.end), onTo: (e) => set('to', id, val(e)), by: dt.shift === 0 ? 'The planned end it has now' : weeks + (dt.shift > 0 ? ' after ' : ' before ') + F.dayAuto(dt.from, td),
    hasMoves: moves.length > 0, moves: moves.map((m) => ({ k: 'qcg-' + (m.krId || '') + m.id, name: m.name + (m.krId ? ', ' + tag[m.krId] : ''), was: F.day(m.day), now: F.day(m.day + dt.shift), cls: 'num strong' + (m.day + dt.shift < td ? ' tx-bad' : '') })),
    movesHead: 'Its ' + F.list([nG ? (nG === 1 ? 'unfinished stage-gate' : nG + ' unfinished stage-gates') : '', nS ? (nS === 1 ? 'unfinished step' : nS + ' unfinished steps') : ''].filter(Boolean)) + (moves.length === 1 ? ' moves with it' : ' move with it'),
    follows: follows, hasFollows: follows.length > 0
  });
}
function qcSheetVM(C, top) {
  const D = C.D, t = top.data, divId = t.divId, q = t.q, div = QC.div(C, divId);
  if (!div || !QC.doc(C, divId)) return null;
  const S = { d: Object.assign({ pick: {}, note: {}, end: {}, to: {}, kr: {} }, top.d), divId: divId, q: q, to: QC.now(C), doc: QC.doc(C, divId), em: QC.em(C, divId), can: QC.mayContinue(C), who: C.planEditorsText() || 'the CTO and the CEO', biz: RD.divisionKind(div) === 'biz' };
  const L = QC.list(C, divId, q), mine = L.open.filter((o) => (!t.only || o.id === t.only) && SAFE.mayEnd(C, o)), others = t.only ? 0 : L.open.length - mine.length;
  const cards = mine.map((o) => qcCardVM(C, S, o)), done = cards.filter((c) => c.has), left = cards.length - done.length, n = L.open.length + L.closed.length, name = div.name || divId, Q = F.q(q);
  const sc = RD.score('division', divId, D.portfolio, S.em, q), one = !!t.only;
  const label = one ? (done.length && done[0].isGo ? 'Close and continue' : 'Close it') : !done.length || (!left && !others) ? 'Close ' + Q : 'Close ' + F.plural(done.length, 'objective');
  return {
    title: one ? 'Close this objective' : 'Close ' + Q, sub: (one ? Q + ' is over. Its score' : name + '. Each score below') + ' is recorded as ' + (one ? 'its ' : 'the ') + Q + ' result, whichever you choose.',
    div: !one, big: F.score(sc), st: 'st ' + F.tone(F.band(sc)), word: sc == null ? 'No score yet' : F.bandWord(F.band(sc)), mean: name + ' in ' + Q + ', the mean of ' + (n === 1 ? 'its one objective' : 'its ' + n + ' objectives'),
    /* the CTO and the CEO continue one (C-3 B): said once, with what to do about one that isn't finished */
    hasWho: !S.can && mine.length > 0, whoText: 'Only ' + S.who + ' can continue an objective in ' + F.q(S.to) + '. Leave ' + (one || mine.length === 1 ? 'it' : 'one that isn’t finished') + ' open until they do.',
    chosen: done.length + ' of ' + F.plural(cards.length, 'objective') + ' chosen', cards: cards, none: !cards.length, noneText: one ? 'It isn’t open any more.' : 'Nothing is open from ' + Q + ' that you can close.',
    hasOthers: others > 0, othersText: others === 1 ? 'One more is still open. Its owners, the division’s lead, the CTO or the CEO can close it.' : others + ' more are still open. Their owners, the division’s lead, the CTO or the CEO can close them.',
    closed: L.closed.map((c) => ({ k: 'qcd-' + c.o.id, name: c.o.statement || c.o.id, how: qcHow(C, c.rec), score: F.score(c.rec.scoredDay != null ? c.rec.score : RD.objectiveScore(c.o.id, S.em)), st: 'st ' + F.tone(F.band(c.rec.scoredDay != null ? c.rec.score : null)) })), hasClosed: !one && L.closed.length > 0,
    label: label, off: !done.length, hasLeft: !one && done.length > 0 && left > 0, leftText: (left === 1 ? 'One isn’t chosen yet. It stays' : left + ' aren’t chosen yet. They stay') + ' open.',
    save: () => qcSave(C, S, cards, name, left + others, one)
  };
}
function qcHow(C, r) {
  if (r.status === 'continued') { const nu = QC.obj(C, r.to); return nu ? 'Continues in ' + F.q(nu.quarter) : 'Continued'; }
  return RD.endWord(r) + (r.endedDay != null ? ' ' + F.dayAuto(r.endedDay, C.today()) : '');
}
function qcSave(C, S, cards, name, left, one) {
  const done = cards.filter((c) => c.has), td = C.today(), by = qcMe(C), at = C.now(), Q = F.q(S.q), nq = F.q(S.to);
  if (!done.length) { C.sheetErr('Choose an outcome for at least one objective.'); return; }
  for (let i = 0; i < done.length; i++) {
    const c = done[i], o = QC.obj(C, c.id);
    if (!SAFE.mayEnd(C, o)) { C.sheetErr('“' + c.name + '”: an objective is closed by its owners, its division’s lead, the CTO or the CEO.'); return; }
    if (c.isGo && !S.can) { C.sheetErr('“' + c.name + '”: only the CTO and the CEO can continue one.'); return; }
    if (c.isGo && c.bad) { C.sheetErr('“' + c.name + '”: ' + (c.bad === 'date' ? 'its new planned end isn’t a date.' : 'its new planned end is before ' + nq + ' starts.')); return; }
    if (c.isEnd && c.end && F.fromIso(c.end) == null) { C.sheetErr('“' + c.name + '”: the day it ended isn’t a date.'); return; }
  }
  /* every score as it stands now, before anything changes */
  const key = QC.key(C, S.divId), n = { achieved: 0, abandoned: 0, continued: 0 }, fin = {}, made = {};
  done.filter((c) => c.isEnd).forEach((c) => { fin[c.id] = RD.finalScore(c.id, S.em, td); });
  const D = C.D, doc = D.docs[key], em = () => RD.withPortfolio(D.portfolio, Object.assign({}, D.spec, { [S.divId]: doc }));
  if (!doc || done.some((c) => RD.objectiveEndState(doc.objectiveState, c.id))) { C.sheetErr('Someone else has just closed one of these. Look again.'); return; }
  /* each is a step of its own, those that end first: one that someone else closes at the same moment is refused alone (kit/net.js) */
  done.filter((c) => c.isEnd).forEach((c) => {
    if (C.mutate(() => {
      const o = QC.obj(C, c.id);
      if (o.continuedIn) RD.undoContinue(D.portfolio, D.orders || null, c.id, o.continuedIn);   // a Continue whose save stopped after the plan
      RD.stampFinals(doc, c.id, em(), td);
      doc.objectiveState = (doc.objectiveState || []).filter((r) => r && r.objectiveId !== c.id);
      doc.objectiveState.push(Object.assign({ objectiveId: c.id, status: c.pick, endedDay: c.end ? F.fromIso(c.end) : td, note: String(c.note).trim(), by: by }, fin[c.id]));
    }, { allowRo: true })) n[c.pick]++;
  });
  done.filter((c) => c.isGo).forEach((c) => {
    let r = null;
    if (C.mutate(() => { r = RD.continueObjective(D.portfolio, doc, D.orders || null, c.id, { quarter: S.to, krIds: c.going, end: c.newEnd, day: td, note: c.note, by: by, at: at, em: em() }); return !!r; }, { allowRo: true })) { n.continued++; made[c.id] = r.id; }
  });
  const bits = [n.achieved ? n.achieved + ' achieved' : '', n.abandoned ? n.abandoned + ' abandoned' : '', n.continued ? n.continued + (n.continued === 1 ? ' continues' : ' continue') + ' in ' + nq : ''].filter(Boolean).join(', ');
  C.closeSheet();
  C.toast(one ? (n.continued ? 'Closed for ' + Q + '. It continues in ' + nq + '.' : 'Objective ended: ' + done[0].pick + '. Final score ' + F.score((fin[done[0].id] || {}).score) + '.') : (left ? Q + ': ' : Q + ' is closed for ' + name + ': ') + bits + '.', 'ok');
  if (one && !(C.ctx && C.ctx.view)) QC.go(C, made[done[0].id] || done[0].id);   // its new page, or its own, which is no longer among this quarter's
}

/* Planning's Overview, for the CTO and the CEO: a quarter that is over with something still open from it, a line a division */
function qcPanelVM(C) {
  if (!QC.mayContinue(C)) return null;
  const P = C.D.portfolio, td = C.today(), ds = (P.divisions || []).filter((d) => d && QC.doc(C, d.id)).slice().sort((a, b) => (a.order || 0) - (b.order || 0)), can = !C.state.ro && !C.state.present;
  const qs = K.uniq([].concat.apply([], ds.map((d) => QC.over(C, d.id)))).sort().reverse();
  if (!qs.length) return null;
  const groups = qs.map((q) => {
    const Q = F.q(q);
    const rows = ds.map((d) => {
      const L = QC.list(C, d.id, q), n = L.open.length;
      if (!n && !L.closed.length) return null;
      const sc = RD.score('division', d.id, P, QC.em(C, d.id), q), last = L.closed.map((x) => x.rec).filter((r) => r.scoredDay != null).sort((a, b) => b.scoredDay - a.scoredDay)[0];
      const lead = ((C.D.roster || {}).users || []).find((u) => u && !u.disabled && (u.leadDivisions || []).indexOf(d.id) >= 0);
      return { k: 'qcp-' + q + '-' + d.id, name: d.name || d.id, closed: !n, sub: n ? (lead ? 'Led by ' + (lead.name || lead.email) + '. ' : '') + (n === 1 ? 'One objective' : n + ' objectives') + ' still open' + (L.closed.length ? ', ' + L.closed.length + ' closed' : '') : last ? 'Closed ' + F.dayAuto(last.scoredDay, td) + (last.by ? ' by ' + F.name(last.by) : '') : 'Closed',
        score: F.score(sc), st: 'st ' + F.tone(F.band(sc)), scoreSub: n ? 'so far' : 'final', can: can && n > 0, label: 'Close ' + Q, aria: 'Close ' + Q + ' for ' + (d.name || d.id), go: () => QC.open(C, d.id, q) };
    }).filter(Boolean);
    const openN = rows.filter((r) => !r.closed).length, objs = ds.reduce((a, d) => a + QC.list(C, d.id, q).open.length, 0);
    return { k: 'qcq-' + q, title: Q + ' is over', lede: F.plural(objs, 'objective') + ' still open in ' + F.plural(openN, 'division') + '. Until a division closes ' + Q + ', its score can still change.', rows: rows };
  });
  return { groups: groups };
}
MODS.qc = {
  state: {}, wide: ['qc.close'],
  vm(C) {
    const top = C.sheet();
    return { sheet: top && top.kind === 'qc.close' ? qcSheetVM(C, top) : null, panel: APP === 'plan' ? qcPanelVM(C) : null };
  }
};
SAFE.edit('qc.close', { pick: ['outcome', () => null], note: ['note', () => null], end: ['day it ended', () => null], to: ['new planned end', () => null], kr: ['key results', () => null] });

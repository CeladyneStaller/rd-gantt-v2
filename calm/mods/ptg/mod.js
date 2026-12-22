/* ============================================================================
   Tentative goals (December 4, 2026)
   An initiative, an objective or a milestone can be tentative: an aspirational goal with real targets and dates
   that rests on a decision outside the plan (a grant award, a capacity plan, a customer's order). Planning shows
   it in every view, hatched and tagged, but it stays out of division, unit and company scores and out of slip
   alerts until it is committed, and a tentative objective stays out of Execution and Sales. It ends committed
   (a real goal) or dropped (kept on record, outside every score).

   State: portfolio.commitState, appended records; the last one per item wins (RD.commitRecord), so the
   history stays, as for paused milestones:
     { id: 'CMT-<item id>-<n>', kind: 'initiative'|'objective'|'milestone', itemId,
       status: 'tentative'|'committed'|'dropped',
       act: 'added'|'made'|'reopened'|'edited'|'kept'|'committed'|'dropped', day, by, basis, decideBy, decides, note }
   An item without a record is committed. A milestone or an objective under a tentative or dropped initiative
   is tentative or dropped with it (RD.commitOf); one can also be tentative on its own, under a committed
   initiative. `act` is only for people: the history's wording and the Overview's "This quarter" line. Ids carry
   the item's id, so two pages acting on different goals at once merge record by record (kit/merge.js), and two
   acting on the same goal clash and reload, as for any record.

   Sheets: ptg.commit (Commit as a real goal), ptg.drop (Drop), ptg.mark (Make tentative, or Reopen as
   tentative). MODS.ptg's view-model also feeds the editor's Commitment section (ped.edit) and the Overview's
   Tentative goals panel; Structure, the Gantt and Milestones call PTG directly. Only the CTO and the CEO
   change any of this, through Planning's write lock (ctx.ro and the kit's guard).
   ========================================================================== */
const PTG = {
  KINDS: ['initiative', 'objective', 'milestone'],
  basisWord(b) { return TENT.word(b); },   // the words every app shares (kit/core.js, TENT)
  basisLower(b) { return TENT.word(b).toLowerCase(); },
  of(P, kind, id) { return TENT.of(P, kind, id); },
  status(P, kind, id) { return PTG.of(P, kind, id).status; },
  committed(P, kind, id) { return PTG.status(P, kind, id) === 'committed'; },
  /* every record of one item, oldest first */
  history(P, kind, id) { return ((P && P.commitState) || []).filter((r) => r && r.kind === kind && r.itemId === id); },
  ownLast(P, kind, id) { const h = PTG.history(P, kind, id); return h.length ? h[h.length - 1] : null; },
  ownTent(P, kind, id) { const r = PTG.ownLast(P, kind, id); return !!r && r.status === 'tentative'; },
  rec(P, kind, id) { return PLAN.byId(P, kind, id); },
  nameOf(P, kind, id) { return PLAN.nameOf(PTG.rec(P, kind, id)); },
  divOf(P, kind, id) {
    const r = PTG.rec(P, kind, id);
    if (!r) return null;
    if (kind === 'initiative' || kind === 'objective') return r.divisionId || null;
    const i = PLAN.byId(P, 'initiative', r.initiativeId);
    return i ? (i.divisionId || null) : null;
  },
  divName(P, divId) { const d = PLAN.byId(P, 'division', divId); return d ? (d.name || d.id) : 'its division'; },
  /* where a division's objectives are worked on: Execution, or Sales for a business division */
  appWord(P, divId) { const d = PLAN.byId(P, 'division', divId); return d && RD.divisionKind(d) === 'biz' ? 'Sales' : 'Execution'; },
  who(C) { const v = C.viewer(); return v && v.email ? String(v.email).toLowerCase() : ''; },
  /* an achieved milestone or an ended objective is past deciding */
  done(ctx, kind, r) {
    if (!r) return false;
    try {
      if (kind === 'milestone') return r.completedDate != null || !!RD.milestoneAchieved(r, ctx.em);
      if (kind === 'objective') return !!(ctx.objEnd && ctx.objEnd(r));
    } catch (e) { return false; }
    return false;
  },
  /* "Decide by Jan 29, 2027" or "Decision 4 days overdue" (amber) */
  decision(rec, today) { const d = TENT.decision(rec, today); return Object.assign(d, { cls: d.late ? 'ptg-dec late' : 'ptg-dec' }); },
  restsOn(rec) { return TENT.restsOn(rec); },
  /* tentative goals with a record of their own (the ones decided on), soonest decision first */
  goals(P) {
    const out = [];
    PTG.KINDS.forEach((kind) => PLAN.list(P, kind).forEach((r) => {
      const c = PTG.of(P, kind, r.id);
      if (c.status === 'tentative' && !c.inherited) out.push({ kind: kind, rec: r, c: c.rec || {} });
    }));
    const at = (g) => (g.c.decideBy == null || !isFinite(g.c.decideBy) ? Infinity : g.c.decideBy);
    return out.sort((a, b) => (at(a) === at(b) ? 0 : at(a) < at(b) ? -1 : 1));
  },
  dropped(P) {
    const out = [];
    PTG.KINDS.forEach((kind) => PLAN.list(P, kind).forEach((r) => {
      const c = PTG.of(P, kind, r.id);
      if (c.status === 'dropped' && !c.inherited) out.push({ kind: kind, rec: r, c: c.rec || {} });
    }));
    return out;
  },
  /* the work that rides on an initiative: its milestones and objectives, and (layered initiatives, December 16) the
     initiatives under it, with theirs */
  under(P, initId) {
    const br = RD.initBranch(P, initId);
    return {
      inits: PLAN.byOrder((P.initiatives || []).filter((x) => br[x.id] && x.id !== initId)),
      ms: PLAN.byOrder((P.milestones || []).filter((m) => br[m.initiativeId])),
      objs: PLAN.byOrder((P.objectives || []).filter((o) => br[o.initiativeId]))
    };
  },
  underN(u) { return (u.inits ? u.inits.length : 0) + u.ms.length + u.objs.length; },
  underText(u) { return F.list([u.inits && u.inits.length ? F.plural(u.inits.length, 'initiative') : '', u.ms.length ? F.plural(u.ms.length, 'milestone') : '', u.objs.length ? F.plural(u.objs.length, 'objective') : '']); },
  span(a, b, today) { return a != null && b != null ? F.dayAuto(a, today) + ' to ' + F.dayAuto(b, today) : a != null ? F.dayAuto(a, today) : '—'; },
  monthSpan(a, b) {
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = (d) => { const x = F.dateOf(d); return { m: MON[x.getUTCMonth()], y: x.getUTCFullYear() }; };
    if (a == null) return '';
    const s = m(a), e = b != null ? m(b) : null;
    if (!e) return s.m + ' ' + s.y;
    return s.y === e.y ? s.m + ' to ' + e.m + ' ' + e.y : s.m + ' ' + s.y + ' to ' + e.m + ' ' + e.y;
  },
  /* the plan as it would be with more records (the sheets say what a change does) */
  withExtra(P, extra) { return Object.assign({}, P, { commitState: ((P && P.commitState) || []).concat(extra || []) }); },
  divScoreWith(P, em, divId, extra) { return RD.rollupDivision(divId, PTG.withExtra(P, extra), em); },
  /* a division's score in a sentence: "48", "no score"; "Fuel Cell stays at 62", "Fuel Cell still has no score" */
  scoreWord(v) { return v == null ? 'no score' : F.score(v); },
  stays(divName, v) { return v == null ? divName + ' still has no score' : divName + ' stays at ' + F.score(v); },
  /* the open orders an objective takes or delivers (they stay in the Orders app while it is out of Sales or Execution) */
  openOrders(D, objIds) {
    const seen = {};   // an order one objective takes and another delivers counts once
    objIds.forEach((id) => ORD.openOrdersOf(D.orders, id).forEach((o) => { seen[o.id] = 1; }));
    return Object.keys(seen).length;
  },
  nextId(list, itemId) {
    const base = 'CMT-' + itemId + '-';
    let max = 0;
    (list || []).forEach((r) => {
      if (!r || typeof r.id !== 'string' || r.id.indexOf(base) !== 0) return;
      const n = parseInt(r.id.slice(base.length), 10);
      if (n > max) max = n;
    });
    return base + (max + 1);
  },
  /* append records (inside C.mutate), each with its own id */
  add(D, recs) {
    const P = D.portfolio;
    if (!Array.isArray(P.commitState)) P.commitState = [];
    recs.forEach((r) => {
      const x = Object.assign({}, r);
      delete x.id;
      P.commitState.push(Object.assign({ id: PTG.nextId(P.commitState, x.itemId) }, x));
    });
  },
  /* an objective's quarter, moved with its dates (by its middle day, so a shift of about a quarter moves it one) */
  moveQ(q, shift) {
    const r = q ? F.qRange(q) : null;
    return r ? F.qOfDay(Math.round((r.start + r.end) / 2) + shift) : q;
  },

  /* ------------------------------------------------------------ opening the sheets */
  /* one of them opened afresh when the plan changes under it (kit/core.js rebaseSheets). want: the status it is about;
     someone else committed or dropped it meanwhile, so there is nothing left to do here, which it says */
  afresh(want, kind, id, open) {
    return (X, at) => {
      const ctx = at(), is = PTG.rec(ctx.P, kind, id) ? PTG.status(ctx.P, kind, id) : '';
      if (is && want.indexOf(is) < 0) { X.toast('Someone else ' + (is === 'dropped' ? 'dropped this' : is === 'tentative' ? 'made this tentative' : 'committed this as a real goal') + ' while it was open.'); return; }
      if (is) open(X, ctx);
    };
  },
  openCommit(C, ctx, kind, id, push) {
    if (!C.guard()) return;
    const r = PTG.rec(ctx.P, kind, id);
    if (!r) return;
    const d = { why: '', on: F.iso(ctx.today), dates: 'keep', start: F.iso(kind === 'milestone' ? r.plannedDate : r.plannedStart), keep: {} };
    C[push && C.sheet() ? 'pushSheet' : 'openSheet']('ptg.commit', { kind: kind, id: id }, d, PTG.afresh(['tentative'], kind, id, (X, cx) => PTG.openCommit(X, cx, kind, id, push)));
  },
  openDrop(C, ctx, kind, id, push) {
    if (!C.guard()) return;
    const d = { why: '', mv: {} };
    C[push && C.sheet() ? 'pushSheet' : 'openSheet']('ptg.drop', { kind: kind, id: id }, d, PTG.afresh(['tentative'], kind, id, (X, cx) => PTG.openDrop(X, cx, kind, id, push)));
  },
  openMark(C, ctx, kind, id, push) {
    if (!C.guard()) return;
    const P = ctx.P;
    const last = PTG.history(P, kind, id).filter((r) => r.status === 'tentative').pop() || null;
    const reopen = PTG.status(P, kind, id) === 'dropped';
    const d = {
      basis: (last && last.basis) || 'grant',
      decideBy: last && last.decideBy != null && isFinite(last.decideBy) ? F.iso(Math.max(last.decideBy, ctx.today + 30)) : F.iso(ctx.today + 60),
      decides: (last && last.decides) || '', why: ''
    };
    C[push && C.sheet() ? 'pushSheet' : 'openSheet']('ptg.mark', { kind: kind, id: id, reopen: reopen }, d, PTG.afresh(['committed', 'dropped'], kind, id, (X, cx) => PTG.openMark(X, cx, kind, id, push)));
  },
  /* the actions every view's "…" menu adds for one initiative, objective or milestone: [label, fn] */
  menuItems(C, ctx, kind, id) {
    if (ctx.ro || PTG.KINDS.indexOf(kind) < 0) return [];
    const r = PTG.rec(ctx.P, kind, id);
    if (!r || PTG.done(ctx, kind, r)) return [];
    const c = PTG.of(ctx.P, kind, id);
    if (c.inherited) return [];
    if (c.status === 'tentative') return [['Commit as a real goal…', () => PTG.openCommit(C, ctx, kind, id)], ['Drop…', () => PTG.openDrop(C, ctx, kind, id)]];
    if (c.status === 'dropped') return [['Reopen as tentative…', () => PTG.openMark(C, ctx, kind, id)]];
    return [['Make tentative…', () => PTG.openMark(C, ctx, kind, id)]];
  },

  /* ------------------------------------------------------------ the editor's Commitment section */
  edVM(C, ctx, s) {
    const vm = PTG.edVM0(C, ctx, s);
    if (vm) vm.hasHint = !!vm.hint;
    return vm;
  },
  /* what a tentative one stays out of, in a line */
  outText(P, type, divId) {
    return type === 'objective'
      ? 'Planned here like any objective, but out of ' + PTG.appWord(P, divId) + ' and outside division, unit and company scores and slip alerts until you commit it.'
      : 'Planned and tracked like any ' + type + ', but outside division, unit and company scores and slip alerts until you commit it.';
  },
  edVM0(C, ctx, s) {
    const P = ctx.P, type = s.data.type, id = s.data.id, d = s.d || {};
    if (PTG.KINDS.indexOf(type) < 0) return null;
    const today = ctx.today;
    const base = { isNew: false, isComm: false, isTent: false, isInh: false, isDrop: false, showFields: false, hasDec: false, canAct: !ctx.ro, hint: '', history: '', hasHistory: false };
    const r0 = id ? PTG.rec(P, type, id) : null;
    const divId = d.divisionId !== undefined ? d.divisionId : (r0 ? PTG.divOf(P, type, id) : null);
    /* under a tentative or dropped initiative (the one in the draft, so moving it shows at once); an initiative, under the
       initiative it sits under, of its own division (layered initiatives, December 16) */
    let iniId = type === 'initiative' ? null : (d.initiativeId !== undefined ? d.initiativeId : (r0 ? r0.initiativeId : null));
    if (type === 'initiative') {
      const upId = d.parentId !== undefined ? d.parentId : (r0 ? r0.parentId : null);
      const up = upId ? PTG.rec(P, 'initiative', upId) : null;
      iniId = up && up.divisionId === divId && !(id && RD.initWouldLoop(P, id, up.id)) ? up.id : null;
    }
    const ini = iniId ? PTG.of(P, 'initiative', iniId) : null;
    const own = id ? PTG.of(P, type, id) : null;
    const out = type === 'objective' ? ' and out of ' + PTG.appWord(P, divId) : '';
    const its = type === 'initiative' ? 'the initiative above it, ' : 'its initiative, ';
    const inhNote = (st) => (st === 'dropped' ? 'Dropped with ' : 'Tentative with ') + its + PTG.nameOf(P, 'initiative', iniId) +
      (st === 'dropped' ? '. It stays on record, outside every score' + out + '.' : '. It commits or drops with it, and stays out of every score' + out + ' until then.');
    if (ini && (ini.status === 'dropped' || (ini.status === 'tentative' && !(own && own.status === 'dropped' && !own.inherited)))) {
      const hist = id ? PTG.historyText(PTG.history(P, type, id)) : '';
      return Object.assign(base, { isInh: true, inhText: inhNote(ini.status), history: hist, hasHistory: !!hist, canAct: false });
    }
    if (!id) {
      const tent = d._tc === 'tentative';
      return Object.assign(base, {
        isNew: true,
        segs: [['committed', 'Committed'], ['tentative', 'Tentative']].map((x) => ({ label: x[1], on: (tent ? 'tentative' : 'committed') === x[0] ? 'true' : 'false', pick: () => C.setDraft({ _tc: x[0] }) })),
        showFields: tent,
        fields: PTG.fieldsVM(C, d, '_tb', '_td', '_tw'),
        hint: tent ? PTG.outText(P, type, divId) : 'A real goal: it counts toward the scores from the start.'
      });
    }
    if (PTG.done(ctx, type, r0)) return null;
    /* moving it out of a tentative initiative: as it will be once saved, by its own last record */
    let c = own;
    if (c.inherited) { const r = PTG.ownLast(P, type, id); c = { status: r && (r.status === 'tentative' || r.status === 'dropped') ? r.status : 'committed', rec: r, inherited: false, from: null }; }
    const hist = PTG.history(P, type, id);
    const histText = PTG.historyText(hist);
    Object.assign(base, { history: histText, hasHistory: !!histText });
    if (c.status === 'tentative') {
      const r = c.rec || {}, dec = PTG.decision(r, today);
      const u = type === 'initiative' ? PTG.under(P, id) : null;
      return Object.assign(base, {
        isTent: true, showFields: true,
        decText: dec.text, decCls: dec.cls, hasDec: dec.late,   // the field shows the date; only an overdue decision gets a line
        fields: PTG.fieldsVM(C, d, '_tb', '_td', '_tw', r),
        hint: PTG.outText(P, type, divId) +
          (u && PTG.underN(u) ? ' Its ' + PTG.underText(u) + (PTG.underN(u) === 1 ? ' is' : ' are') + ' tentative with it' + (u.objs.length ? ', and its objectives are out of ' + PTG.appWord(P, divId) : '') + '.' : ''),
        commit: () => PTG.openCommit(C, ctx, type, id, true),
        drop: () => PTG.openDrop(C, ctx, type, id, true)
      });
    }
    if (c.status === 'dropped') {
      const r = c.rec || {};
      return Object.assign(base, {
        isDrop: true,
        dropText: 'Dropped' + (r.day != null ? ' ' + F.dayY(r.day) : '') + (r.note ? ': ' + r.note.replace(/[.]$/, '') : '') + '. Kept on record, outside every score' + out + ' and off the Gantt.',
        reopen: () => PTG.openMark(C, ctx, type, id, true)
      });
    }
    return Object.assign(base, {
      isComm: true,
      commText: c.rec && c.rec.status === 'committed' && c.rec.day != null ? 'Committed ' + F.dayY(c.rec.day) + ': a real goal, in every score.' : 'Committed: a real goal, in every score.',
      mark: () => PTG.openMark(C, ctx, type, id, true)
    });
  },
  fieldsVM(C, d, kb, kd, kw, def) {
    def = def || {};
    const basis = d[kb] != null ? d[kb] : (def.basis || 'grant');
    return {
      basis: basis, onBasis: C.bindDraft(kb),
      bases: TENT.BASES.map((x) => ({ v: x[0], label: x[1] })),
      decideBy: d[kd] != null ? d[kd] : (def.decideBy != null && isFinite(def.decideBy) ? F.iso(def.decideBy) : ''), onDecideBy: C.bindDraft(kd),
      decides: d[kw] != null ? d[kw] : (def.decides || ''), onDecides: C.bindDraft(kw),
      decidesPh: basis === 'capacity' ? 'e.g. Q1 order book above 400 m²' : basis === 'customer' ? 'e.g. Offtake LOI signed' : basis === 'budget' ? 'e.g. Board approves the capex' : 'e.g. DOE selection notice'
    };
  },
  historyText(hist) {
    if (!hist.length) return '';
    const word = { added: 'Added as tentative', made: 'Made tentative', reopened: 'Reopened as tentative', edited: 'Details changed', kept: 'Kept tentative', committed: 'Committed', dropped: 'Dropped' };
    const fall = { tentative: 'Tentative', committed: 'Committed', dropped: 'Dropped' };
    return hist.map((r) => (word[r.act] || fall[r.status] || 'Changed') + (r.day != null ? ' ' + F.dayY(r.day) : '') + (r.by ? ', ' + F.first(r.by) : '') +
      (r.status === 'tentative' ? ' (' + PTG.basisLower(r.basis) + ')' : '') + (r.note ? ': ' + String(r.note).replace(/[.]$/, '') : '')).join('. ') + '.';
  },
  /* the editor's draft, written when the record saves (pedSave, inside its C.mutate) */
  afterAdd(D, type, id, d, by, today) {
    if (PTG.KINDS.indexOf(type) < 0 || d._tc !== 'tentative') return;
    if (PTG.of(D.portfolio, type, id).inherited) return;   // its initiative is tentative: it already is
    PTG.add(D, [{ kind: type, itemId: id, status: 'tentative', act: 'added', day: today, by: by, basis: d._tb || 'grant', decideBy: F.fromIso(d._td), decides: String(d._tw || '').trim(), note: '' }]);
  },
  afterSave(D, type, id, d, by, today) {
    if (PTG.KINDS.indexOf(type) < 0) return;
    const c = PTG.of(D.portfolio, type, id);
    if (c.status !== 'tentative' || c.inherited || !c.rec) return;
    const nb = d._tb != null ? d._tb : c.rec.basis, nd = d._td != null ? F.fromIso(d._td) : c.rec.decideBy, nw = d._tw != null ? String(d._tw).trim() : (c.rec.decides || '');
    if (nb === c.rec.basis && (nd == null ? c.rec.decideBy == null : nd === c.rec.decideBy) && nw === (c.rec.decides || '')) return;
    PTG.add(D, [Object.assign({}, c.rec, { kind: type, itemId: id, status: 'tentative', act: 'edited', day: today, by: by, basis: nb, decideBy: nd, decides: nw, note: '' })]);
  },

  /* ------------------------------------------------------------ Commit */
  /* an initiative's tentative work that commits with it unless unticked: objectives first, then milestones */
  tentWork(P, u) {
    return (u.inits || []).filter((x) => PTG.status(P, 'initiative', x.id) === 'tentative').map((x) => ({ kind: 'initiative', r: x }))
      .concat(u.objs.filter((o) => PTG.status(P, 'objective', o.id) === 'tentative').map((o) => ({ kind: 'objective', r: o })))
      .concat(u.ms.filter((m) => PTG.status(P, 'milestone', m.id) === 'tentative').map((m) => ({ kind: 'milestone', r: m })));
  },
  /* the records a commit adds: the goal's, then for each piece of its work its own committed one (ticked) or a
     kept one (unticked, resting on the same decision) where its own record doesn't already say so */
  commitRecs(P, kind, id, items, keep, basisRec, on, by, why, initName) {
    const recs = [{ kind: kind, itemId: id, status: 'committed', act: 'committed', day: on, by: by, note: why }];
    items.forEach((x) => {
      const ownTent = PTG.ownTent(P, x.kind, x.r.id);
      if (keep[x.r.id] === false) {
        if (!ownTent) recs.push(Object.assign({}, basisRec, { kind: x.kind, itemId: x.r.id, status: 'tentative', act: 'kept', day: on, by: by, note: 'When ' + initName + ' was committed' }));
      } else if (ownTent) recs.push({ kind: x.kind, itemId: x.r.id, status: 'committed', act: 'committed', day: on, by: by, note: why });
    });
    return recs;
  },
  commitVM(C, ctx, s) {
    const P = ctx.P, em = ctx.em, kind = s.data.kind, id = s.data.id, d = s.d || {}, today = ctx.today;
    const r = PTG.rec(P, kind, id);
    if (!r) return { gone: true, title: 'Commit', sub: 'This ' + kind + ' was deleted.' };
    const c = PTG.of(P, kind, id), tr = c.rec || {};
    const name = PLAN.nameOf(r), divId = PTG.divOf(P, kind, id), divName = PTG.divName(P, divId), app = PTG.appWord(P, divId);
    const isInit = kind === 'initiative', isObj = kind === 'objective', bar = isInit || isObj;
    const u = isInit ? PTG.under(P, id) : { ms: [], objs: [] };
    const items = isInit ? PTG.tentWork(P, u) : [];
    const keep = d.keep || {};
    const start0 = bar ? r.plannedStart : r.plannedDate;
    const startNew = F.fromIso(d.start);
    const shift = d.dates === 'shift' && startNew != null && start0 != null ? startNew - start0 : 0;
    const dayAt = (x) => (x == null ? null : x + shift);
    /* the plan as it would be: the division's score, and the objectives that count */
    const P2 = PTG.withExtra(P, PTG.commitRecs(P, kind, id, items, keep, tr, today, '', '', name));
    const before = RD.rollupDivision(divId, P, em), after = RD.rollupDivision(divId, P2, em);
    const objs = isObj ? [r] : u.objs.filter((o) => RD.isCommitted(P2, 'objective', o.id));
    const scored = objs.filter((o) => RD.objectiveScore(o.id, em) != null).length;
    const lines = [];
    if (bar) {
      const its = isObj ? 'it' : 'its ' + F.plural(objs.length, 'objective');
      lines.push(objs.length
        ? (scored ? divName + '’s score goes from ' + PTG.scoreWord(before) + ' to ' + PTG.scoreWord(after) + ' with ' + its + '.'
          : F.cap(its) + ' join' + (objs.length === 1 ? 's' : '') + ' ' + divName + '’s score once ' + (objs.length === 1 ? 'it is' : 'they are') + ' scored. No score yet, so ' + PTG.stays(divName, before) + '.')
        : 'It counts toward ' + divName + '’s score and the company’s once it has committed objectives.');
      if (objs.length) lines.push(F.cap(its) + ' show' + (objs.length === 1 ? 's' : '') + ' in ' + app + ', with ' + (objs.length === 1 ? 'its' : 'their') + ' key results and stage-gates.');
      lines.push('Its dates start to count: a slip shows on the Gantt and the Overview, and it joins Active this quarter when due.');
      lines.push('My Projects and the Hub count it as a committed goal.');
    } else {
      lines.push('It joins ' + divName + '’s milestone counts.');
      lines.push('Its date starts to count: the Gantt projects it, a slip shows on the Gantt and the Overview, and it joins Active this quarter when due.');
    }
    const stay = items.filter((x) => keep[x.r.id] === false);
    if (stay.length) lines.push(F.cap(F.list(stay.map((x) => PLAN.nameOf(x.r)))) + (stay.length === 1 ? ' stays' : ' stay') + ' tentative, resting on ' + (stay.every((x) => PTG.ownTent(P, x.kind, x.r.id)) ? (stay.length === 1 ? 'its' : 'their') + ' own decision.' : 'the same decision.'));
    /* the preview of a shift, with the quarters objectives move to */
    let shiftNote = '';
    if (shift) {
      const dir = (shift > 0 ? 'later' : 'earlier') + ' by ' + F.plural(Math.abs(shift), 'day');
      if (isInit) {
        const moved = u.objs.filter((o) => o.quarter && PTG.moveQ(o.quarter, shift) !== o.quarter);
        const qs = K.uniq(moved.map((o) => PTG.moveQ(o.quarter, shift)));
        shiftNote = 'Moves it' + (PTG.underN(u) ? ', its ' + PTG.underText(u) + ',' : '') + ' ' + dir + ': ' + PTG.span(dayAt(r.plannedStart), dayAt(r.plannedEnd), today) + '.' +
          (moved.length ? ' ' + (moved.length === 1 ? 'Its objective moves to ' : F.plural(moved.length, 'objective') + ' move to ') + F.list(qs.map((q) => F.q(q))) + '.' : '');
      } else if (isObj) {
        const q = r.quarter ? PTG.moveQ(r.quarter, shift) : '';
        shiftNote = 'Moves it ' + dir + ': ' + PTG.span(dayAt(r.plannedStart), dayAt(r.plannedEnd), today) + '.' + (q && q !== r.quarter ? ' Its quarter moves to ' + F.q(q) + '.' : '');
      } else shiftNote = 'Moves it ' + dir + '.';
    }
    const hasO = items.some((x) => x.kind === 'objective'), hasM = items.some((x) => x.kind === 'milestone'), hasI = items.some((x) => x.kind === 'initiative');
    return {
      gone: false,
      title: 'Commit ' + kind + ' as a real goal', sub: name,
      lead: name + ' rests on ' + (tr.basis ? 'a ' + PTG.basisLower(tr.basis) : 'a decision') + (tr.decides ? ': ' + tr.decides : '') + '.' +
        (tr.decideBy != null && isFinite(tr.decideBy) ? ' The decision was expected ' + F.dayY(tr.decideBy) + '.' : ''),
      why: d.why || '', onWhy: C.bindDraft('why'),
      whyPh: tr.basis === 'capacity' ? 'e.g. Q1 order book reached 430 m²' : tr.basis === 'customer' ? 'e.g. Offtake LOI signed' : tr.basis === 'budget' ? 'e.g. Board approved the capex' : 'e.g. Selection notice received',
      on: d.on || '', onOn: C.bindDraft('on'),
      keepOn: d.dates !== 'shift', shiftOn: d.dates === 'shift',
      pickKeep: () => C.setDraft({ dates: 'keep' }), pickShift: () => C.setDraft({ dates: 'shift' }),
      keepLabel: bar ? 'Keep the planned dates, ' + PTG.span(r.plannedStart, r.plannedEnd, today) : 'Keep the planned date, ' + (r.plannedDate != null ? F.dayY(r.plannedDate) : 'none set'),
      shiftLabel: isInit ? 'Shift the plan to start on' : isObj ? 'Shift it to start on' : 'Move it to',
      canShift: start0 != null,
      start: d.start || '', onStart: C.bindDraft('start'),
      hasShiftNote: !!shiftNote, shiftNote: shiftNote,
      hasMs: items.length > 0,
      msHead: F.cap(F.list([hasI ? 'initiatives' : '', hasO ? 'objectives' : '', hasM ? 'milestones' : ''])) + ' that commit with it',
      ms: items.map((x) => ({
        label: PLAN.nameOf(x.r),
        sub: x.kind === 'initiative' ? 'Initiative under it, ' + PTG.span(dayAt(x.r.plannedStart), dayAt(x.r.plannedEnd), today)
          : x.kind === 'objective' ? 'Objective, ' + (x.r.quarter ? F.q(shift ? PTG.moveQ(x.r.quarter, shift) : x.r.quarter) : 'no quarter') : (x.r.plannedDate != null ? F.dayY(dayAt(x.r.plannedDate)) : 'No date'),
        on: keep[x.r.id] !== false, toggle: () => C.setDraft({ keep: Object.assign({}, keep, { [x.r.id]: keep[x.r.id] === false }) })
      })),
      msHint: 'Untick one to keep it tentative: it then has a decision of its own.',
      lines: lines.map((t) => ({ t: t })),
      err: s.err || '', hasErr: !!s.err,
      okLabel: 'Commit ' + kind,
      ok: () => {
        const on = F.fromIso(d.on);
        if (d.on && on == null) { C.sheetErr('Pick the day it was decided, or leave it as today.'); return; }
        if (on != null && on > today) { C.sheetErr('The day it was decided can’t be after today.'); return; }
        if (d.dates === 'shift' && start0 != null && startNew == null) { C.sheetErr('Pick the new start date, or keep the planned dates.'); return; }
        PTG.doCommit(C, ctx, kind, id, { why: String(d.why || '').trim(), on: on != null ? on : today, shift: shift, keep: keep, items: items.map((x) => ({ kind: x.kind, id: x.r.id })), basisRec: tr });
      }
    };
  },
  doCommit(C, ctx, kind, id, o) {
    const by = PTG.who(C), name = PTG.nameOf(ctx.P, kind, id), divName = PTG.divName(ctx.P, PTG.divOf(ctx.P, kind, id));
    const ok = C.mutate((D) => {
      const P = D.portfolio, r = PLAN.byId(P, kind, id);
      if (!r) return false;
      if (o.shift) {
        const mv = (x) => (x == null ? x : x + o.shift);
        const mvObj = (x) => { x.plannedStart = mv(x.plannedStart); x.plannedEnd = mv(x.plannedEnd); if (x.quarter) x.quarter = PTG.moveQ(x.quarter, o.shift); };
        if (kind === 'initiative') {
          const br = RD.initBranch(P, id);   // the initiatives under it move with it (December 16)
          (P.initiatives || []).filter((x) => br[x.id]).forEach((x) => { x.plannedStart = mv(x.plannedStart); x.plannedEnd = mv(x.plannedEnd); });
          (P.milestones || []).filter((m) => br[m.initiativeId]).forEach((m) => { m.plannedDate = mv(m.plannedDate); });
          (P.objectives || []).filter((x) => br[x.initiativeId]).forEach(mvObj);
        } else if (kind === 'objective') mvObj(r);
        else r.plannedDate = mv(r.plannedDate);
      }
      const items = (o.items || []).map((x) => ({ kind: x.kind, r: PLAN.byId(P, x.kind, x.id) })).filter((x) => !!x.r);
      PTG.add(D, PTG.commitRecs(P, kind, id, items, o.keep, o.basisRec, o.on, by, o.why, PLAN.nameOf(r)));
    }, { msg: kind === 'milestone' ? 'Committed. ' + name + ' is a real goal now.' : 'Committed. ' + name + ' now counts toward ' + divName + '’s score.' });
    if (ok) C.closeAllSheets();
  },

  /* ------------------------------------------------------------ Drop */
  dropVM(C, ctx, s) {
    const P = ctx.P, kind = s.data.kind, id = s.data.id, d = s.d || {};
    const r = PTG.rec(P, kind, id);
    if (!r) return { gone: true, title: 'Drop', sub: 'This ' + kind + ' was deleted.' };
    const isInit = kind === 'initiative';
    const divId = PTG.divOf(P, kind, id), app = PTG.appWord(P, divId);
    const u = isInit ? PTG.under(P, id) : { ms: [], objs: [] };
    const mv = d.mv || {};
    const brD = isInit ? RD.initBranch(P, id) : {};   // never into one under it: those drop with it (December 16)
    const others = isInit ? PLAN.byOrder((P.initiatives || []).filter((i) => !brD[i.id] && i.divisionId === r.divisionId && PTG.committed(P, 'initiative', i.id))) : [];
    const lines = [
      { t: 'It leaves the Gantt and the Overview’s tentative goals. Show dropped on the Gantt brings it back.' },
      { t: 'Structure keeps it, marked dropped, with its history. Reopen it as tentative if it comes back.' }
    ];
    if (kind === 'objective') lines.push({ t: 'It stays out of ' + app + '; its key results and stage-gates stay in ' + PTG.divName(P, divId) + '’s execution document.' });
    return {
      gone: false,
      title: 'Drop ' + kind, sub: PLAN.nameOf(r),
      lead: 'For a goal that won’t go ahead: the grant wasn’t awarded, or the capacity isn’t needed.',
      why: d.why || '', onWhy: C.bindDraft('why'), whyPh: 'e.g. Not selected for award',
      hasObjs: u.objs.length > 0,
      objHead: F.cap(F.plural(u.objs.length, 'objective')) + ' under it',
      objs: u.objs.map((o) => ({
        label: o.statement || o.id, sub: (o.quarter ? F.q(o.quarter) : 'No quarter') + ', ' + F.people(RD.ownersOf(o)),
        v: mv[o.id] || '', on: (e) => C.setDraft({ mv: Object.assign({}, (C.draft() || {}).mv || {}, { [o.id]: e && e.target ? e.target.value : e }) }),
        opts: [{ v: '', label: 'Drops with it' }].concat(others.map((i) => ({ v: i.id, label: 'Move to ' + (i.name || i.id) })))
      })),
      objHint: 'An objective that drops stays on record in Planning, out of ' + app + ' and every score.' + (others.length ? ' Move one whose work goes on.' : ' ' + PTG.divName(P, r.divisionId) + ' has no committed initiative to move one to.'),
      hasMs: u.ms.length > 0,
      msText: F.cap(F.plural(u.ms.length, 'milestone')) + (u.ms.length === 1 ? ' drops' : ' drop') + ' with it: ' + F.list(u.ms.map((m) => m.name || m.id)) + '.',
      lines: lines,
      okLabel: 'Drop ' + kind,
      ok: () => PTG.doDrop(C, ctx, kind, id, String(d.why || '').trim(), mv)
    };
  },
  doDrop(C, ctx, kind, id, why, mv) {
    const P0 = C.D.portfolio, name = PTG.nameOf(P0, kind, id);
    /* the moves still possible: an objective another editor took out of the initiative meanwhile stays where they put it */
    const moves = Object.keys(mv || {}).filter((oid) => {
      const o = PLAN.byId(P0, 'objective', oid);
      return !!mv[oid] && !!o && o.initiativeId === id && !!PLAN.byId(P0, 'initiative', mv[oid]);
    });
    const ok = C.mutate((D) => {
      const P = D.portfolio;
      if (!PLAN.byId(P, kind, id)) return false;
      moves.forEach((oid) => {
        const o = PLAN.byId(P, 'objective', oid);
        o.initiativeId = mv[oid];
        pedReconcile(o, P);   // a product or model that doesn't fit the new initiative is cleared, as the editor does
      });
      PTG.add(D, [{ kind: kind, itemId: id, status: 'dropped', act: 'dropped', day: ctx.today, by: PTG.who(C), note: why }]);
    }, { msg: 'Dropped. ' + name + ' stays on record' + (moves.length ? ', and ' + F.plural(moves.length, 'objective') + ' moved.' : '.') });
    if (ok) C.closeAllSheets();
  },

  /* ------------------------------------------------------------ Make tentative / Reopen as tentative */
  markVM(C, ctx, s) {
    const P = ctx.P, em = ctx.em, kind = s.data.kind, id = s.data.id, d = s.d || {};
    const r = PTG.rec(P, kind, id);
    if (!r) return { gone: true, title: 'Make tentative', sub: 'This ' + kind + ' was deleted.' };
    const reopen = !!s.data.reopen;
    const divId = PTG.divOf(P, kind, id), divName = PTG.divName(P, divId), app = PTG.appWord(P, divId);
    const u = kind === 'initiative' ? PTG.under(P, id) : { ms: [], objs: [] };
    /* the objectives it takes out of Execution or Sales: its own, or an initiative's committed ones */
    const objs = kind === 'objective' ? [r] : u.objs.filter((o) => PTG.committed(P, 'objective', o.id));
    const lines = [];
    if (!reopen) {
      const before = RD.rollupDivision(divId, P, em), after = PTG.divScoreWith(P, em, divId, [{ kind: kind, itemId: id, status: 'tentative', day: ctx.today }]);
      const scored = objs.filter((o) => RD.objectiveScore(o.id, em) != null).length;
      const its = kind === 'objective' ? 'It' : 'Its ' + F.plural(objs.length, 'objective');
      if (scored) lines.push({ t: its + ' leave' + (objs.length === 1 ? 's' : '') + ' ' + divName + '’s score: ' + PTG.scoreWord(before) + ' now, ' + PTG.scoreWord(after) + ' without ' + (objs.length === 1 ? 'it' : 'them') + '.', warn: true });
      else if (objs.length) lines.push({ t: its + ' leave' + (objs.length === 1 ? 's' : '') + ' ' + divName + '’s score. ' + (objs.length === 1 ? 'It has no' : 'None has a') + ' score yet, so ' + PTG.stays(divName, before) + '.', warn: false });
      else lines.push({ t: 'It leaves ' + divName + '’s ' + (kind === 'milestone' ? 'milestone counts' : 'counts') + ' and slip alerts until it’s committed again.', warn: false });
      if (objs.length) lines.push({ t: its + ' leave' + (objs.length === 1 ? 's' : '') + ' ' + app + ' until it’s committed: ' + (objs.length === 1 ? 'its' : 'their') + ' key results, stage-gates and readings stay in ' + divName + '’s execution document and come back with ' + (objs.length === 1 ? 'it' : 'them') + '.', warn: false });
      const nOrd = PTG.openOrders(C.D, objs.map((o) => o.id));
      if (nOrd) lines.push({ t: F.cap(F.plural(nOrd, 'open order')) + ' stay' + (nOrd === 1 ? 's' : '') + ' in the Orders app, but ' + app + ' won’t list ' + (nOrd === 1 ? 'it' : 'them') + ' until it’s committed.', warn: true });
      if (u.ms.length) lines.push({ t: F.cap(PTG.underText({ ms: u.ms, objs: [] })) + (u.ms.length === 1 ? ' is' : ' are') + ' tentative with it.', warn: false });
      lines.push({ t: 'The Overview lists it under Tentative goals, and this change this quarter. Its history keeps it.', warn: false });
    } else {
      lines.push({ t: 'It comes back on the Gantt and the Overview’s tentative goals, outside every score' + (kind === 'objective' ? ' and out of ' + app : '') + ' until committed.', warn: false });
    }
    return {
      gone: false,
      title: reopen ? 'Reopen as tentative' : 'Make tentative', sub: PLAN.nameOf(r),
      lead: reopen ? 'The decision is open again: a resubmitted grant, a capacity plan back on the table.' : 'For a goal that now rests on a decision outside the plan.',
      fields: PTG.fieldsVM(C, d, 'basis', 'decideBy', 'decides'),
      why: d.why || '', onWhy: C.bindDraft('why'),
      whyLabel: reopen ? 'What changed' : 'Why it’s no longer committed',
      whyPh: reopen ? 'e.g. Resubmitted to the spring call' : 'e.g. Capex approval moved to the January board',
      lines: lines.map((x) => ({ t: x.t, cls: x.warn ? 'note t-warn' : 'sub' })),
      err: s.err || '', hasErr: !!s.err,
      okLabel: reopen ? 'Reopen as tentative' : 'Make tentative',
      ok: () => {
        const why = String(d.why || '').trim();
        if (!reopen && !why) { C.sheetErr('Say why it’s no longer committed: the history keeps it.'); return; }
        const decideBy = F.fromIso(d.decideBy);
        if (d.decideBy && decideBy == null) { C.sheetErr('Pick the day the decision is expected, or leave it empty.'); return; }
        const name = PLAN.nameOf(r);
        const ok = C.mutate((D) => {
          if (!PLAN.byId(D.portfolio, kind, id)) return false;
          PTG.add(D, [{ kind: kind, itemId: id, status: 'tentative', act: reopen ? 'reopened' : 'made', day: ctx.today, by: PTG.who(C), basis: d.basis || 'grant', decideBy: decideBy, decides: String(d.decides || '').trim(), note: why }]);
        }, { msg: (reopen ? 'Reopened as tentative. ' : 'Made tentative. ') + name + ' is outside every score until committed.' });
        if (ok) C.closeAllSheets();
      }
    };
  },

  /* ------------------------------------------------------------ the Overview's Tentative goals panel */
  ovVM(C, ctx) {
    const P = ctx.P, today = ctx.today;
    const WORD = { initiative: 'Initiative', objective: 'Objective', milestone: 'Milestone' };
    const ITEM_KIND = { initiative: 'init', objective: 'obj', milestone: 'ms' };
    const rows = PTG.goals(P).map((g) => {
      const r = g.rec, kind = g.kind, dec = PTG.decision(g.c, today);
      const divId = PTG.divOf(P, kind, r.id);
      let adds = '', addsSub = '';
      if (kind === 'initiative') {
        adds = PTG.underText(PTG.under(P, r.id)) || 'No milestones yet';
        addsSub = PTG.monthSpan(r.plannedStart, r.plannedEnd);
      } else if (kind === 'objective') {
        const i = PLAN.byId(P, 'initiative', r.initiativeId);
        adds = 'An objective of ' + (i ? (i.name || i.id) : PTG.divName(P, divId));
        addsSub = r.quarter ? F.q(r.quarter) : PTG.monthSpan(r.plannedStart, r.plannedEnd) || 'No quarter';
      } else {
        const i = PLAN.byId(P, 'initiative', r.initiativeId);
        adds = 'A milestone of ' + (i ? (i.name || i.id) : 'no initiative');
        addsSub = r.plannedDate != null ? F.dayAuto(r.plannedDate, today) : 'No date';
      }
      return {
        id: r.id, name: PLAN.nameOf(r), kindWord: WORD[kind], item: ctx.ro ? '' : ITEM_KIND[kind] + ':' + r.id,
        where: PTG.divName(P, divId),
        basis: PTG.basisWord(g.c.basis), decides: g.c.decides || '', hasDecides: !!g.c.decides,
        decDay: dec.has ? F.dayAuto(g.c.decideBy, today) : 'No date set',
        decRel: dec.late ? dec.text : (dec.has ? F.rel(g.c.decideBy, today) : ''), decCls: dec.late ? 'ptg-dec late' : 'sub',
        adds: adds, addsSub: addsSub,
        open: () => PED.open(C, ctx, kind, r.id),
        canAct: !ctx.ro,
        commit: () => PTG.openCommit(C, ctx, kind, r.id),
        drop: () => PTG.openDrop(C, ctx, kind, r.id),
        commitLabel: 'Commit ' + PLAN.nameOf(r) + ' as a real goal', dropLabel: 'Drop ' + PLAN.nameOf(r)
      };
    });
    /* what changed this quarter: committed, dropped, made tentative */
    const q = F.qRange(ctx.qNow);
    const recent = [];
    ((P && P.commitState) || []).forEach((rec) => {
      if (!rec || !q || rec.day == null || rec.day < q.start || rec.day > q.end) return;
      if (!PTG.rec(P, rec.kind, rec.itemId)) return;
      const nm = PTG.nameOf(P, rec.kind, rec.itemId), why = rec.note ? ' (' + String(rec.note).replace(/[.]$/, '') + ')' : '';
      if (rec.act === 'committed' || (!rec.act && rec.status === 'committed')) recent.push('Committed ' + F.day(rec.day) + ': ' + nm + why);
      else if (rec.act === 'dropped' || (!rec.act && rec.status === 'dropped')) recent.push('Dropped ' + F.day(rec.day) + ': ' + nm + why);
      else if (rec.act === 'made') recent.push('Made tentative ' + F.day(rec.day) + ': ' + nm + why);
      else if (rec.act === 'reopened') recent.push('Reopened as tentative ' + F.day(rec.day) + ': ' + nm + why);
    });
    return {
      has: rows.length > 0 || recent.length > 0, hasRows: rows.length > 0, none: rows.length === 0,
      count: String(rows.length),
      rows: rows,
      hasRecent: recent.length > 0, recent: recent.map((t) => ({ t: t })),
      recentHead: 'This quarter'
    };
  },
  /* "Not in this score: 1 tentative initiative" on a division card */
  divLine(P, divId) {
    const own = (kind, list, inDiv) => list.filter((x) => { const c = PTG.of(P, kind, x.id); return c.status === 'tentative' && !c.inherited && inDiv(x); }).length;
    const nI = own('initiative', P.initiatives || [], (i) => i.divisionId === divId);
    const nO = own('objective', P.objectives || [], (o) => o.divisionId === divId);
    const nM = own('milestone', P.milestones || [], (m) => { const i = PLAN.byId(P, 'initiative', m.initiativeId); return !!i && i.divisionId === divId; });
    const bits = [nI ? F.plural(nI, 'tentative initiative') : '', nO ? F.plural(nO, 'tentative objective') : '', nM ? F.plural(nM, 'tentative milestone') : ''].filter(Boolean);
    return bits.length ? 'Not in this score: ' + F.list(bits) : '';
  },
  /* the header note in Structure: "2 tentative goals and 1 dropped, kept out of scores and slip alerts" */
  noteText(P) {
    const nT = PTG.goals(P).length, nD = PTG.dropped(P).length;
    if (!nT && !nD) return '';
    return F.cap(F.list([nT ? F.plural(nT, 'tentative goal') : '', nD ? nD + ' dropped' : ''])) + ', kept out of scores and slip alerts';
  }
};

MODS.ptg = {
  state: {},
  vm(C, ctx) {
    const s = C.sheet();
    const kind = s ? s.kind : '';
    return {
      commit: kind === 'ptg.commit' ? PTG.commitVM(C, ctx, s) : null,
      drop: kind === 'ptg.drop' ? PTG.dropVM(C, ctx, s) : null,
      mark: kind === 'ptg.mark' ? PTG.markVM(C, ctx, s) : null,
      ed: kind === 'ped.edit' ? PTG.edVM(C, ctx, s) : null,
      ov: (C.state.tab || 'overview') === 'overview' ? PTG.ovVM(C, ctx) : null
    };
  }
};

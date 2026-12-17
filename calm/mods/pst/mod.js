/* ============================================================================
   pst: the Structure view. Hierarchy (Units, Divisions, Products with their
   models, Initiatives with their objectives and milestones) or the custom
   grouping chosen in the shared bar (objectives nested under the dimensions).
   Every add / edit / delete goes through PED; names open the lineage.
   ========================================================================== */
function pstEndBadge(ctx, o) {
  const es = ctx.objEnd(o);
  if (!es) return { hasEnd: false, endText: '', endCls: '', endTitle: '' };
  const ab = es.status === 'abandoned';
  return { hasEnd: true, endText: ab ? 'Abandoned' : 'Achieved', endCls: 'st ' + (ab ? 't-bad' : 't-ok'), endTitle: (ab ? 'Abandoned' : 'Achieved') + (es.endedDay != null ? ' ' + F.dayY(es.endedDay) : '') };
}
function pstXDiv(ctx, o) {
  const P = ctx.P;
  if (!o || !o.initiativeId || !o.divisionId) return { hasX: false, xText: '', xTitle: '' };
  const i = PLAN.byId(P, 'initiative', o.initiativeId);
  if (!i || !i.divisionId || i.divisionId === o.divisionId) return { hasX: false, xText: '', xTitle: '' };
  const dn = PLAN.nameOf(PLAN.byId(P, 'division', o.divisionId));
  const idn = PLAN.nameOf(PLAN.byId(P, 'division', i.divisionId));
  return { hasX: true, xText: 'Executed in ' + dn, xTitle: 'Executed in ' + dn + '. This objective’s key results and stage-gates live in that division’s execution bin, while its initiative sits in ' + idn + '.' };
}
/* Customer orders (November 9): "Takes orders" or "Delivers orders" beside an objective switched on for them */
function pstOrdTag(o) {
  const f = ORD.flags(o);
  const t = f.takes ? 'Takes orders' : f.delivers ? 'Delivers orders' : '';
  return { hasOrd: !!t, ordText: t };
}
/* each menu item's help key (CONTRACT.md §10), by its label: the items layered OKRs (PLYR) and tentative goals (PTG) add
   are this menu's too */
const PST_MI_HKEYS = {
  'Edit': 'pst.miEdit', 'Add objective under this one': 'pst.miAddUnder', 'Change link…': 'pst.miChangeLink',
  'Link to the objective above…': 'pst.miLinkAbove', 'Unlink from the key results above': 'pst.miUnlink', 'Move to the top level': 'pst.miToTop',
  'Put it under another objective…': 'pst.miPutUnder', 'Add initiative': 'pst.miAddInit', 'Add initiative under this one': 'pst.miAddInitUnder', 'Add product': 'pst.miAddProduct',
  'Add model': 'pst.miAddModel', 'Add objective': 'pst.miAddObj', 'Add milestone': 'pst.miAddMs', 'Resume': 'pst.miResume',
  'Pause': 'pst.miPause', 'Deprioritize': 'pst.miDeprioritize', 'Mark achieved': 'pst.miAchieved', 'Reopen milestone': 'pst.miReopen',
  'Open in Sales': 'pst.miOpenApp', 'Open in Execution': 'pst.miOpenApp', 'Open in Product spec': 'pst.miOpenSpec',
  'Commit as a real goal…': 'pst.miCommit', 'Drop…': 'pst.miDrop', 'Reopen as tentative…': 'pst.miReopenTent', 'Make tentative…': 'pst.miMakeTent',
  'Show lineage': 'pst.miLineage', 'Delete': 'pst.miDelete'
};
/* a group's Add buttons (the custom grouping) */
const PST_ADD_HKEYS = { 'Add objective': 'pst.grpAddObj', 'Add initiative': 'pst.grpAddInit', 'Add model': 'pst.grpAddModel', 'Add milestone': 'pst.grpAddMs' };
/* the "…" menu of one row */
function pstMenu(C, ctx, ent, rec, where) {
  const id = rec.id;
  const mid = 'pst:' + ent + ':' + id + (where ? ':' + where : '');   // an objective listed twice (layered OKRs) has a menu per row
  const open = C.isMenu(mid);
  const items = [];
  const btn = (label, fn, bad) => items.push({ label: label, help: PST_MI_HKEYS[label] || '', isLink: false, cls: bad ? 'mi bad' : 'mi', fn: () => { C.closeMenus(); fn(); }, href: '', go: null });
  const link = (label, href, go) => items.push({ label: label, help: PST_MI_HKEYS[label] || '', isLink: true, cls: 'mi', fn: null, href: href, go: () => { C.closeMenus(); go(); } });
  if (!ctx.ro) btn('Edit', () => PED.open(C, ctx, ent, id));
  if (ent === 'objective' && typeof PLYR !== 'undefined') PLYR.menuItems(C, ctx, rec, (label, fn) => btn(label, fn));   // layered OKRs
  if (!ctx.ro) {
    if (ent === 'division') { btn('Add initiative', () => PED.open(C, ctx, 'initiative', null, { parentId: id })); btn('Add product', () => PED.open(C, ctx, 'product', null, { parentId: id })); }
    if (ent === 'product') btn('Add model', () => PED.open(C, ctx, 'model', null, { parentId: id }));
    if (ent === 'initiative') {
      btn('Add objective', () => PED.open(C, ctx, 'objective', null, { parentId: id })); btn('Add milestone', () => PED.open(C, ctx, 'milestone', null, { parentId: id }));
      btn('Add initiative under this one', () => PED.open(C, ctx, 'initiative', null, { parentId: rec.divisionId, prefill: { divisionId: rec.divisionId, parentId: id } }));   // layered initiatives (December 16)
    }
    if (ent === 'milestone') {
      const st = PLAN.msState(ctx.P, id);
      const paused = !!(st && (st.status === 'paused' || st.status === 'deprioritized'));
      if (paused) btn('Resume', () => PED.milestoneStatus(C, ctx, id, 'active'));
      else { btn('Pause', () => PED.milestoneStatus(C, ctx, id, 'paused')); btn('Deprioritize', () => PED.milestoneStatus(C, ctx, id, 'deprioritized')); }
      if (rec.completedDate == null) btn('Mark achieved', () => PED.milestoneStatus(C, ctx, id, 'achieved'));
      else btn('Reopen milestone', () => PED.milestoneStatus(C, ctx, id, 'open'));
    }
  }
  if (ent === 'objective' && PTG.committed(ctx.P, 'objective', id)) {   // a tentative or dropped one isn't in Execution or Sales
    const app = ctx.appOf(rec.divisionId);
    link(app === 'sales' ? 'Open in Sales' : 'Open in Execution', app === 'sales' ? 'Sales-A.dc.html' : 'Main.dc.html', () => C.handoff({ app: app, objective: id }));
  }
  if (ent === 'model') link('Open in Product spec', 'Spec-A.dc.html', () => C.handoff({ app: 'spec', model: id }));
  PTG.menuItems(C, ctx, ent, id).forEach((x) => btn(x[0], x[1]));   // tentative goals (December 4)
  btn('Show lineage', () => PED.lineage(C, ctx, ent, id));
  /* a milestone in more than one initiative is listed under each ('in:<initiative>'): its Delete offers to take it out of that one */
  const at = ent === 'milestone' && where && where.indexOf('in:') === 0 ? where.slice(3) : null;
  if (!ctx.ro) btn('Delete', () => PED.del(C, ctx, ent, id, at ? { at: at } : undefined), true);
  return {
    menuOpen: open, menuExp: open ? 'true' : 'false', menuWrap: open ? 'anchor above' : 'anchor',
    menuLabel: 'More actions for ' + PLAN.nameOf(rec), toggleMenu: () => C.toggleMenu(mid), items: items
  };
}
function pstBandCell(b) { return { stCls: 'st ' + F.tone(PLAN.tone(b)), stWord: PLAN.word(b) }; }
/* tentative goals (December 4): a tentative or dropped initiative, objective or milestone shows it as its
   status; the goal with a decision of its own also gets the Tentative tag and its decision under When. Its own
   score still shows, muted (it is outside the division's); a dropped row is dimmed and says what happened. */
function pstTentNone() { return { hasTent: false, tentTag: '', hasDec: false, decText: '', decCls: '' }; }
function pstTent(C, ctx, ent, rec, base) {
  const c = PTG.of(ctx.P, ent, rec.id);
  if (c.status === 'committed') return pstTentNone();
  if (c.status === 'dropped') {
    const r = c.rec || {};
    const what = (r.day != null ? F.dayAuto(r.day, ctx.today) : '') + (r.note ? (r.day != null ? ': ' : '') + r.note : '');
    return Object.assign(pstTentNone(), { stCls: 'st t-drop', stWord: 'Dropped', hasScore: false, cls: base + ' pst-dim', dmdCls: 'ped-dmd t-none', hasDec: !c.inherited && !!what, decText: what, decCls: 'ptg-dec' });
  }
  const dec = PTG.decision(c.rec, ctx.today);
  return Object.assign(pstTentNone(), {
    stCls: 'st t-tent', stWord: 'Tentative', scoreCls: 'num strong tx-none',
    hasTent: !c.inherited, tentTag: 'Tentative',
    hasDec: !c.inherited && dec.has, decText: dec.text, decCls: dec.cls,
    dmdCls: 'ped-dmd tent'
  });
}

/* the grouped list has no initiative rows, so an objective says it is tentative or dropped, its own or its
   initiative's, and has no way into Execution or Sales */
function pstGTent(ctx, o) {
  const c = PTG.of(ctx.P, 'objective', o.id);
  if (c.status === 'committed') return { hasOpen: true, hasTent: false, tentCls: '', tentText: '', tentTitle: '' };
  const word = c.status === 'dropped' ? 'Dropped' : 'Tentative';
  return {
    hasOpen: false, hasTent: true, tentCls: c.status === 'dropped' ? 'tag dropped' : 'tag tent', tentText: word,
    tentTitle: word + (c.inherited ? ' with its initiative, ' + PTG.nameOf(ctx.P, 'initiative', o.initiativeId) : '') + ': not in ' + PTG.appWord(ctx.P, o.divisionId) + ' or any score'
  };
}

function pstHier(C, ctx) {
  const P = ctx.P, f = ctx.f, D = C.D;
  const lineage = (ent, id) => () => PED.lineage(C, ctx, ent, id);
  const col = C.state.pst_col || {};
  const tog = (key, name, kids) => {
    const open = !col[key];
    return {
      hasToggle: kids, noToggle: !kids, open: open ? 'true' : 'false',
      toggleLabel: (open ? 'Collapse ' : 'Expand ') + name,
      toggle: () => C.setState({ pst_col: Object.assign({}, C.state.pst_col, { [key]: !(C.state.pst_col || {})[key] }) }),
      isOpen: open
    };
  };
  const all = (prefix, ids, closed) => () => {
    const next = Object.assign({}, C.state.pst_col);
    ids.forEach((id) => { next[prefix + id] = closed; });
    C.setState({ pst_col: next });
  };
  /* units: not filtered */
  const units = PLAN.byOrder(P.units || []).map((u) => Object.assign({
    id: u.id, name: u.name || u.id, order: PLAN.ord(u) === 1e9 ? '—' : String(u.order),
    nDivs: String((P.divisions || []).filter((d) => (d.unitId || null) === u.id).length),
    lineage: lineage('unit', u.id)
  }, pstMenu(C, ctx, 'unit', u)));
  /* divisions: unit + division filters */
  const divs = PLAN.byOrder((P.divisions || []).filter(ctx.divShows)).map((d) => {
    const u = PLAN.byId(P, 'unit', d.unitId);
    const sc = RD.rollupDivision(d.id, P, ctx.em);
    return Object.assign({
      id: d.id, name: d.name || d.id, unit: u ? u.name : (d.unitId ? d.unitId : 'Unassigned'),
      kind: RD.divisionKind(d) === 'biz' ? 'Business' : 'R&D', order: PLAN.ord(d) === 1e9 ? '—' : String(d.order),
      score: F.score(sc), scoreCls: 'num strong tx-' + PLAN.tone(RD.band(sc)),
      lineage: lineage('division', d.id)
    }, pstMenu(C, ctx, 'division', d));
  });
  /* products and their models: unit, division and product filters */
  const prows = [];
  const prodList = PLAN.byOrder((P.products || []).filter(ctx.prodShows));
  prodList.forEach((p) => {
    const dv = PLAN.byId(P, 'division', p.divisionId);
    const models = PLAN.byOrder((P.models || []).filter((m) => m.productId === p.id));
    const t = tog('p:' + p.id, p.name || p.id, models.length > 0);
    prows.push(Object.assign({
      isProd: true, isModel: false, id: p.id, name: p.name || p.id, cls: 'pst-prow',
      div: dv ? dv.name : 'No division', code: p.code || '—', order: PLAN.ord(p) === 1e9 ? '—' : String(p.order),
      /* its type (December 7): one type, or Varies by model */
      typeText: ORD.isByModel(P, p.id) ? 'Varies by model' : ORD.productKind(P, p.id) ? ORD.KIND_WORD[ORD.productKind(P, p.id)] : 'No type yet',
      typeCls: ORD.isByModel(P, p.id) ? 'tag pst-ty by' : ORD.productKind(P, p.id) ? 'tag pst-ty' : 'sub', typeTitle: ORD.productTypeText(P, p.id),
      lineage: lineage('product', p.id), conf: '', hasConf: false, confCls: ''
    }, t, pstMenu(C, ctx, 'product', p)));
    if (!t.isOpen) return;
    models.forEach((m) => {
      const conf = pedModelConf(C, m.id);
      prows.push(Object.assign({
        isProd: false, isModel: true, id: m.id, name: m.name || m.id, cls: 'pst-crow',
        div: '', code: '', order: PLAN.ord(m) === 1e9 ? '—' : String(m.order),
        /* a model's own type under a product that varies by model; else its product's, muted */
        typeText: ORD.modelKind(P, m.id) ? ORD.KIND_WORD[ORD.modelKind(P, m.id)] : 'No type yet',
        typeCls: !ORD.modelKind(P, m.id) ? 'sub' : ORD.isByModel(P, p.id) ? 'tag pst-ty' : 'sub pst-inh',
        typeTitle: ORD.isByModel(P, p.id) ? 'Its own type' : 'From its product, ' + (p.name || p.id),
        lineage: lineage('model', m.id),
        hasConf: conf != null, conf: conf != null ? F.score(conf) + '% conformance' : '', confCls: 'sub tx-' + PLAN.tone(RD.band(conf))
      }, pstMenu(C, ctx, 'model', m)));
    });
  });
  /* initiatives with objectives (filtered) and milestones (never filtered) */
  const objsOf = (i) => {
    let os = (P.objectives || []).filter((o) => o.initiativeId === i.id);
    if (ctx.anyFilter) os = os.filter(ctx.objMatch);
    return PLAN.byOrder(os);
  };
  /* today's table rule (structInitShows), except that an initiative with no objectives falls back to
     its own classification under a product filter (initOwnMatches) instead of disappearing */
  const initShows = (i) => {
    if (f.unit && (RD.unitIdOfDivision(i.divisionId, P) || '') !== f.unit) return false;
    if (f.div && i.divisionId !== f.div) return false;
    if (f.prod || f.q || f.status) {
      const hasObjs = (P.objectives || []).some((o) => o.initiativeId === i.id);
      return hasObjs ? objsOf(i).length > 0 : ctx.initMatch(i);
    }
    return true;
  };
  /* layered initiatives (December 16): an initiative under another is nested under it, after its objectives and
     milestones, one indent a level; it shows when it, or one under it, does. One whose initiative above doesn't show
     is listed at the top. */
  const showsMemo = {};
  const showsDeep = (i) => {
    if (Object.prototype.hasOwnProperty.call(showsMemo, i.id)) return showsMemo[i.id];
    showsMemo[i.id] = false;   // a loop stops here
    return (showsMemo[i.id] = initShows(i) || RD.initChildren(P, i.id).some(showsDeep));
  };
  const irows = [];
  const initList = PLAN.byOrder((P.initiatives || []).filter((i) => showsDeep(i) && !(RD.initParentOf(P, i) && showsDeep(RD.initParentOf(P, i)))));
  const initRow = (i, lv) => {
    const dv = PLAN.byId(P, 'division', i.divisionId);
    /* its leading score (December 15, I-3 A): the target score once a target has a reading, banded by its pace; else its
       objectives' score. The other one is named under it. */
    const ip = ISCORE.of(C, i.id, P, ctx.em, ctx.today);
    const sc = ip ? ip.score : RD.rollupInitiative(i.id, P, ctx.em);
    const b = ip ? ip.band : RD.band(sc);
    const subs = PLAN.byOrder(RD.initChildren(P, i.id).filter(showsDeep));
    const kids = objsOf(i).length + (P.milestones || []).filter((m) => RD.msInInit(m, i.id)).length + subs.length;
    const t = tog('i:' + i.id, i.name || i.id, kids > 0);
    const off = lv * 30;   // its level's indent
    irows.push(Object.assign({
      isInit: true, isObj: false, isMs: false, id: i.id, name: i.name || i.id, cls: 'pst-prow',
      iNested: lv > 0, iStyle: lv > 0 ? 'padding-left: ' + off + 'px' : '', msStyle: '', hasShared: false, sharedTag: '', sharedTitle: '',
      div: dv ? dv.name : 'No division',
      when: i.plannedStart != null || i.plannedEnd != null ? F.dayAuto(i.plannedStart, ctx.today) + ' to ' + F.dayAuto(i.plannedEnd, ctx.today) : '—',
      hasScore: sc != null, score: F.score(sc), scoreCls: 'num strong tx-' + PLAN.tone(b),
      hasScoreSub: !!ip && (ISCORE.byTargets(ip) || ip.targets > 0),
      scoreSub: !ip ? '' : ISCORE.byTargets(ip) ? 'target score; objectives\u00a0' + (ip.objective == null ? 'none yet' : F.score(ip.objective)) : ip.targets ? 'objectives; no target reading yet' : '',
      lineage: lineage('initiative', i.id),
      dmdCls: '', hasEnd: false, endText: '', endCls: '', endTitle: '', hasX: false, xText: '', xTitle: ''
    }, pstBandCell(b), pstTent(C, ctx, 'initiative', i, 'pst-prow'), t, pstMenu(C, ctx, 'initiative', i)));
    if (!t.isOpen) return;
    /* layered OKRs (December 7): an objective under another is nested under it, at any depth; its own initiative
       lists it too, dimmed, as a pointer to where it sits */
    const objRow = (o, depth, upO, extra) => {
      const ob = ctx.objBand(o.id);
      const nest = typeof PLYR !== 'undefined' ? PLYR.nestCell(C, ctx, o, depth, upO, i.divisionId) : { indStyle: 'gap: 4px 10px', div: '' };
      if (off) nest.indStyle = 'gap: 4px 10px; padding-left: ' + (34 + depth * 30 + off) + 'px';   // under an initiative under another
      const cls = 'pst-crow' + (depth ? ' pst-nest' : '') + (extra ? ' ' + extra : '');
      irows.push(Object.assign({
        isInit: false, isObj: true, isMs: false, id: o.id, name: o.statement || o.id, cls: cls, iNested: false, iStyle: '', msStyle: '', hasShared: false, sharedTag: '', sharedTitle: '',
        when: o.quarter ? F.q(o.quarter) : 'No quarter', hasScore: false, score: '', scoreCls: '',
        lineage: lineage('objective', o.id), dmdCls: ''
      }, pstBandCell(ob), pstTent(C, ctx, 'objective', o, cls), pstEndBadge(ctx, o), pstXDiv(ctx, o), pstOrdTag(o), nest, pstMenu(C, ctx, 'objective', o, extra === 'pst-ptr' ? 'ptr' : depth ? 'in:' + upO.id : '')));
    };
    const nestFrom = (o, depth, upO, seen) => {
      objRow(o, depth, upO, '');
      if (typeof PLYR === 'undefined') return;
      PLYR.kidsSorted(C, P, o).forEach((c) => { if (!seen[c.id]) { seen[c.id] = 1; nestFrom(c, depth + 1, o, seen); } });
    };
    const shownIds = objsOf(i).map((o) => o.id);
    objsOf(i).forEach((o) => {
      if (typeof PLYR !== 'undefined' && PLYR.nestedHere(ctx, o, shownIds)) return;
      if (typeof PLYR !== 'undefined' && PLYR.pointer(ctx, o, shownIds)) { objRow(o, 0, null, 'pst-ptr'); return; }
      nestFrom(o, 0, null, { [o.id]: 1 });
    });
    PLAN.byOrder((P.milestones || []).filter((m) => RD.msInInit(m, i.id))).forEach((m) => {   // a milestone under each initiative it is in (S-1 A)
      const inis = RD.msInitIds(m).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean);
      const st = PLAN.msState(P, m.id);
      const done = RD.milestoneAchieved(m, ctx.em);
      const paused = !done && !!(st && (st.status === 'paused' || st.status === 'deprioritized'));
      const mb = ctx.msBand(m.id);
      const cell = done ? { stCls: 'st t-ok', stWord: 'Achieved' } : paused ? { stCls: 'st t-none', stWord: st.status === 'paused' ? 'Paused' : 'Deprioritized' } : pstBandCell(mb);
      irows.push(Object.assign({
        isInit: false, isObj: false, isMs: true, id: m.id, name: m.name || m.id, cls: 'pst-crow' + (paused ? ' pst-dim' : ''),
        iNested: false, iStyle: '', msStyle: off ? 'padding-left: ' + (34 + off) + 'px' : '',
        hasShared: inis.length > 1, sharedTag: 'In ' + inis.length + ' initiatives', sharedTitle: 'In ' + F.list(inis.map((x) => x.name || x.id)) + '. One milestone: its date and status are the same in each.',
        div: '', when: m.plannedDate != null ? F.dayAuto(m.plannedDate, ctx.today) : 'No date', hasScore: false, score: '', scoreCls: '',
        lineage: lineage('milestone', m.id), dmdCls: 'ped-dmd ' + F.tone(paused ? 'none' : PLAN.tone(mb)) + (m.external ? ' ext' : ''),
        hasExt: !!m.external,   // external milestones (December 15): tagged; the partner is in its card
        hasEnd: false, endText: '', endCls: '', endTitle: '', hasX: false, xText: '', xTitle: ''
      }, cell, done ? pstTentNone() : pstTent(C, ctx, 'milestone', m, 'pst-crow'), pstMenu(C, ctx, 'milestone', m, inis.length > 1 ? 'in:' + i.id : '')));
    });
    subs.forEach((x) => initRow(x, lv + 1));   // the initiatives under it
  };
  initList.forEach((i) => initRow(i, 0));
  const canEdit = !ctx.ro;
  const nPaused = RD.pausedMilestoneIds(P.milestoneState, P.milestones || []).length;
  const prodIds = prodList.filter((p) => (P.models || []).some((m) => m.productId === p.id)).map((p) => p.id);
  const initIds = (P.initiatives || []).filter(showsDeep).map((i) => i.id);   // every initiative shown, those under others too
  const prodAllClosed = prodIds.length > 0 && prodIds.every((id) => col['p:' + id]);
  const initAllClosed = initIds.length > 0 && initIds.every((id) => col['i:' + id]);
  return {
    canEdit: canEdit,
    hasPaused: nPaused > 0,
    pausedText: F.plural(nPaused, 'milestone') + ' paused or deprioritized, kept out of dates and scores',
    hasTentNote: !!PTG.noteText(P), tentNote: PTG.noteText(P),   // tentative goals (December 4)
    prodFold: prodAllClosed ? 'Expand all' : 'Collapse all',
    prodFoldGo: all('p:', prodIds, !prodAllClosed),
    canFoldProds: prodIds.length > 0,
    initFold: initAllClosed ? 'Expand all' : 'Collapse all',
    initFoldGo: all('i:', initIds, !initAllClosed),
    canFoldInits: initIds.length > 0,
    units: units, hasUnits: units.length > 0, noUnits: !units.length,
    addUnit: () => PED.open(C, ctx, 'unit', null),
    divs: divs, hasDivs: divs.length > 0, noDivs: !divs.length,
    divEmpty: (P.divisions || []).length ? 'No divisions match the filter.' : 'No divisions yet. Add one to start the plan.',
    addDiv: () => PED.open(C, ctx, 'division', null),
    prods: prows, hasProds: prows.length > 0, noProds: !prows.length,
    prodEmpty: ctx.anyFilter ? 'No products match the filter.' : 'No products yet. Products sit in a division and hold its models.',
    addProd: () => PED.open(C, ctx, 'product', null),
    inits: irows, hasInits: irows.length > 0, noInits: !irows.length,
    initEmpty: ctx.anyFilter ? 'No initiatives match the filter.' : 'No initiatives yet. An initiative holds a division’s objectives and milestones.',
    addInit: () => PED.open(C, ctx, 'initiative', null)
  };
}

function pstCustom(C, ctx) {
  const P = ctx.P, em = ctx.em;
  const col = C.state.pst_col || {};
  const dims = (ctx.group.dims || []).slice();
  const objs = (P.objectives || []).filter(ctx.objMatch);
  const rows = [];
  const pad = (depth) => 'padding-left: ' + (16 + depth * 22) + 'px';
  const objRow = (o, depth) => {
    const ini = PLAN.byId(P, 'initiative', o.initiativeId);
    const b = ctx.objBand(o.id);
    const owners = RD.ownersOf(o);
    const app = ctx.appOf(o.divisionId);
    rows.push(Object.assign({
      isGroup: false, isObj: true, key: o.id, pad: pad(depth), id: o.id, name: o.statement || o.id,
      dotCls: 'dot ' + F.tone(PLAN.tone(b)), word: PLAN.word(b),
      quarter: o.quarter ? F.q(o.quarter) : 'No quarter', initiative: ini ? ini.name : 'No initiative',
      owners: owners.length ? F.people(owners) : 'No owner',
      lineage: () => PED.lineage(C, ctx, 'objective', o.id),
      edit: () => PED.open(C, ctx, 'objective', o.id), editLabel: 'Edit ' + (o.statement || o.id),
      del: () => PED.del(C, ctx, 'objective', o.id), delLabel: 'Delete ' + (o.statement || o.id),
      openHref: app === 'sales' ? 'Sales-A.dc.html' : 'Main.dc.html', openLabel: app === 'sales' ? 'Open in Sales' : 'Open in Execution',
      openApp: () => C.handoff({ app: app, objective: o.id }),
      label: '', count: '', open: 'true', toggle: null, toggleLabel: '', adds: [], hasAdds: false
    }, pstEndBadge(ctx, o), pstXDiv(ctx, o), pstOrdTag(o), pstGTent(ctx, o)));
  };
  const collect = (n) => (n.objs ? n.objs : (n.children || []).reduce((a, c) => a.concat(collect(c)), []));
  const walk = (nodes, depth, path) => {
    if (nodes.length === 1 && nodes[0].dim == null) { nodes[0].objs.forEach((o) => objRow(o, depth)); return; }
    nodes.forEach((n) => {
      if (n.key === '') {
        if (n.children) walk(n.children, depth, path); else n.objs.forEach((o) => objRow(o, depth));
        return;
      }
      const np = path.concat([[n.dim, n.key]]);
      const pre = PLAN.groupPrefill(np);
      const under = collect(n);
      const gk = PLAN.pathKey(np);
      const open = !col[gk];
      const vs = under.filter((o) => PTG.committed(P, 'objective', o.id)).map((o) => RD.rollupObjective(o.id, P, em)).filter((v) => v != null);   // tentative goals stay out
      const gs = vs.length ? vs.reduce((a, c) => a + c, 0) / vs.length : null;
      const label = PLAN.dimLabel(P, n.dim, n.key);
      const adds = [];
      if (!ctx.ro) {
        adds.push({ label: 'Add objective', help: PST_ADD_HKEYS['Add objective'], aria: 'Add an objective to ' + label, go: () => PED.open(C, ctx, 'objective', null, { prefill: pre }) });
        if (n.dim === 'division') adds.push({ label: 'Add initiative', help: PST_ADD_HKEYS['Add initiative'], aria: 'Add an initiative to ' + label, go: () => PED.open(C, ctx, 'initiative', null, { prefill: pre }) });
        else if (n.dim === 'product') adds.push({ label: 'Add model', help: PST_ADD_HKEYS['Add model'], aria: 'Add a model to ' + label, go: () => PED.open(C, ctx, 'model', null, { prefill: pre }) });
        else if (n.dim === 'initiative') adds.push({ label: 'Add milestone', help: PST_ADD_HKEYS['Add milestone'], aria: 'Add a milestone to ' + label, go: () => PED.open(C, ctx, 'milestone', null, { prefill: pre }) });
      }
      rows.push({
        isGroup: true, isObj: false, key: gk, pad: pad(depth), id: gk, name: '',   // id: the group's own key (data-hid)
        label: label, dimWord: PLAN.dimWord(n.dim), count: F.plural(under.length, 'objective'),
        dotCls: 'dot ' + F.tone(PLAN.tone(RD.band(gs))), word: PLAN.word(RD.band(gs)), score: F.score(gs),
        open: open ? 'true' : 'false', toggleLabel: (open ? 'Collapse ' : 'Expand ') + label,
        toggle: () => C.setState({ pst_col: Object.assign({}, C.state.pst_col, { [gk]: !(C.state.pst_col || {})[gk] }) }),
        adds: adds, hasAdds: adds.length > 0
      });
      if (!open) return;
      if (n.children) walk(n.children, depth + 1, np); else n.objs.forEach((o) => objRow(o, depth + 1));
    });
  };
  if (objs.length) walk(RD.groupObjectives(objs, dims, P), 0, []);
  return {
    flat: !dims.length,
    showTools: !ctx.ro,
    addObj: () => PED.open(C, ctx, 'objective', null),
    addInit: () => PED.open(C, ctx, 'initiative', null),
    rows: rows, has: rows.length > 0, none: !objs.length,
    canEdit: !ctx.ro,
    title: dims.length ? 'Objectives by ' + F.list(dims.map((d) => PLAN.dimWord(d).toLowerCase())) : 'All objectives',
    count: F.plural(objs.length, 'objective')
  };
}

MODS.pst = {
  state: { pst_col: {} },
  vm(C, ctx) {
    const custom = ctx.group && ctx.group.mode === 'custom';
    return {
      hier: !custom, custom: custom,
      h: custom ? null : pstHier(C, ctx),
      g: custom ? pstCustom(C, ctx) : null
    };
  }
};

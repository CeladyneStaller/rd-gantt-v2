/* ============================================================================
   okrl: the link sheet of layered OKRs ('okrl.link'), in Planning, Execution and Sales: the objective above, how
   it counts, the key result it measures directly or the key result each of its KPIs feeds, the shares each key
   result would then have, and what changes. The reading and the rules are the kit's (kit/okr.js, OKRL); this
   module opens the sheet and draws it.
   ========================================================================== */
Object.assign(OKRL, {
  open(C, ctx, id) {
    const o = OKRL.obj(C, id);
    if (!o || !OKRL.allowed(C, ctx, o)) return;
    const d = OKRL.draftOf(o);
    if (d.parent && !OKRL.obj(C, d.parent)) { d.parent = ''; d.how = 'none'; d.kr = ''; d.feeds = {}; }   // the objective above is gone
    Object.keys(d.feeds).forEach((k) => { if (!OKRL.kpi(C, k) || !OKRL.kr(C, d.feeds[k])) delete d.feeds[k]; });   // a link to a KPI or key result that is gone
    if (d.how === 'direct' && !OKRL.kr(C, d.kr)) { d.how = 'none'; d.kr = ''; }
    if (d.how === 'feeds' && !Object.keys(d.feeds).length) d.how = 'none';
    const again = (X, at) => OKRL.open(X, at(ctx.objId), id);
    if (C.sheet()) C.pushSheet('okrl.link', { id: id }, d, again); else C.openSheet('okrl.link', { id: id }, d, again);
  },
  /* close the sheet; an editor of the same objective underneath shows the link as it is now */
  back(C, objId) {
    const st = (C.state.sheets || []).slice(0, -1);
    const i = st.length - 1, below = st[i];
    if (below && below.kind === 'ped.edit' && below.data && below.data.id === objId && typeof PLYR !== 'undefined') {
      const f = PLYR.draftFrom(OKRL.obj(C, objId));
      const re = (j) => { try { return JSON.stringify(Object.assign(JSON.parse(j || '{}'), f)); } catch (e) { return j; } };
      st[i] = Object.assign({}, below, { d: Object.assign({}, below.d, f), d0: re(below.d0), data: Object.assign({}, below.data, { d0: re(below.data.d0) }) });
    }
    C.setState({ sheets: st, menu: '' });
  },
  sheetVM(C, ctx, s) {
    const o = OKRL.obj(C, s.data.id);
    if (!o) return { gone: true, title: 'Link to the objective above', sub: 'This objective no longer exists.' };
    const d = s.d || {}, set = (p) => C.setDraft(p), up = d.parent ? OKRL.obj(C, d.parent) : null;
    const how = d.how || 'none';
    const mine = OKRL.kpisOf(C, o.id);
    const hows = [
      { v: 'none', label: 'Not linked yet', off: false, title: 'It sits under the objective and counts toward none of its key results' },
      { v: 'direct', label: 'Directly, one key result', off: false, title: 'Its score is one key result’s score' },
      { v: 'feeds', label: 'Through its KPIs', off: !mine.length, title: mine.length ? 'Its KPIs feed key results above, each weighing its target' : 'It has no KPIs yet: they are added in Execution or Sales' }
    ].map((x) => Object.assign(x, { on: how === x.v ? 'true' : 'false', pick: () => { if (!x.off) set({ how: x.v }); } }));
    const pkrs = up ? OKRL.krsOf(C, up.id) : [];
    const feedOpts = (kpiId) => [{ v: '', label: 'Nothing' }].concat(pkrs.filter((kr) => {
      const dl = OKRL.others(C, kr.id, o.id, up.id).some((x) => x.kind === 'direct');
      return !dl || (d.feeds || {})[kpiId] === kr.id;
    }).map((kr) => ({ v: kr.id, label: OKRL.krTag(C, kr) + ' ' + OKRL.cut(kr.statement, 44) })));
    const feeds = up ? mine.map((x) => ({
      k: x.kpi.id, name: OKRL.kpiName(C, x.kpi), onKr: 'On its ' + OKRL.krTag(C, x.kr) + ', “' + x.kr.statement + '”',
      facts: OKRL.reading(C, x.kpi) + ', ' + OKRL.weightText(C, x.kpi) + '.', v: (d.feeds || {})[x.kpi.id] || '', opts: feedOpts(x.kpi.id),
      label: 'Key result that ' + OKRL.kpiName(C, x.kpi) + ' feeds',
      onPick: (e) => { const v = e && e.target ? e.target.value : ''; C.setDraft({ feeds: Object.assign({}, C.draft().feeds, { [x.kpi.id]: v }) }); }
    })) : [];
    const parent = OKRL.parentOf(d);
    const then = OKRL.preview(C, o.id, parent);
    const fedKrs = how === 'feeds' ? K.uniq(Object.keys(d.feeds || {}).map((k) => d.feeds[k]).filter(Boolean)) : [];
    const shares = fedKrs.map((krId) => {
      const kr = OKRL.kr(C, krId);
      const units = K.uniq(RD.okrKrLinks(then[RD.PORTFOLIO_KEY], krId, kr ? kr.objectiveId : null).filter((x) => x.kind === 'feed').map((x) => { const k = OKRL.kpi(C, x.kpiId); return k ? OKRL.unitOf(C, k) || 'no unit' : ''; }).filter(Boolean));
      return { k: krId, head: OKRL.krTag(C, kr) + ' then', line: OKRL.sharesLine(C, krId, then) || 'its own measure alone', warn: units.length > 1,
        warnText: 'The KPIs that feed it count in different units (' + F.list(units) + '), so their weights compare plain numbers.' };
    });
    const linked = !!(parent && (parent.direct || (parent.feeds || []).length));
    const err = OKRL.problem(C, o.id, d);
    const pNow = RD.okrParentOf(o), upNow = pNow ? OKRL.obj(C, pNow.objectiveId) : null;   // as saved (an objective above that is gone: none)
    return {
      gone: false, title: upNow && RD.okrIsLinked(o) ? 'Change its link' : upNow ? 'Link it to the objective above' : 'Put it under another objective', sub: o.statement,
      parentV: d.parent || '', parents: OKRL.parentChoices(C, o.id),
      onParent: (e) => set({ parent: e && e.target ? e.target.value : '', how: 'none', kr: '', feeds: {} }),
      hasParent: !!up, howHead: up ? 'How it counts toward “' + up.statement + '”' : '',
      hows: hows, isDirect: how === 'direct', isFeeds: how === 'feeds',
      direct: up ? OKRL.directChoices(C, o.id, up.id, d.kr, (v) => set({ kr: v })) : [],
      feeds: feeds,
      directHint: 'The key result takes this objective’s score alone; its own measure is set aside, and nothing else can count toward it.',
      feedHint: 'Each KPI feeds one key result above and weighs its target: a target of 10 counts twice as much as one of 5. A pass/fail KPI weighs 1. The key result’s own measure is one more share, as big as an average KPI.',
      shares: shares, hasShares: shares.length > 0,
      lines: OKRL.changes(C, o.id, parent),
      hasErr: !!err, err: err,
      okLabel: !parent ? (upNow ? 'Move to the top level' : 'Keep it at the top level') : linked ? 'Save link' : 'Put it under, not linked yet',
      ok: () => {
        const dd = C.draft();
        if (!OKRL.allowed(C, ctx, o)) { C.toast(APP === 'plan' ? APP_LOCK_MESSAGE(C) : 'Links are set in Planning.', 'info'); return; }
        const bad = OKRL.problem(C, o.id, dd);
        if (bad) { C.sheetErr(bad); return; }
        const pp = OKRL.parentOf(dd);
        if (!pp && !RD.okrParentOf(o)) { OKRL.back(C, o.id); return; }   // Keep it at the top level: nothing to save
        const ok = C.mutate((D) => {
          const x = (D.portfolio.objectives || []).find((y) => y.id === o.id);
          if (!x) return false;
          if (pp) x.parent = pp; else delete x.parent;
        }, { msg: !pp ? 'It is a top-level objective.' : (pp.direct || (pp.feeds || []).length) ? 'Link saved.' : 'It sits under “' + ((OKRL.obj(C, pp.objectiveId) || {}).statement || 'the objective') + '”, not linked yet.' });
        if (!ok) return;
        OKRL.back(C, o.id);
      }
    };
  }
});

MODS.okrl = {
  state: {},
  vm(C, ctx) {
    const s = C.sheet();
    return { link: s && s.kind === 'okrl.link' ? OKRL.sheetVM(C, ctx, s) : null };
  }
};
SAFE.edit('okrl.link', { parent: ['objective above it', (v, C) => { const o = v ? OKRL.obj(C, v) : null; return o ? o.statement || o.id : v ? '' : 'none'; }], how: ['how it counts', () => null], kr: ['key result', () => null], feeds: ['KPIs it feeds', () => null] });   // kit/safe.js

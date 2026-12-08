/* ============================================================================
   plyr: layered OKRs in Planning (December 7).
     Structure (mods/pst calls PLYR): an objective under another is nested under it, at any depth, whatever its
       own initiative or division, the one that measures a key result directly first, then by the key result each
       feeds (the bigger share first), the ones not linked yet last. Each says how it counts: "Direct: KR1", "<KPI>
       feeds KR2, 44%", or "Not linked yet", and its own initiative (and division, in the Division column) when they
       differ from the parent's. Its own initiative still lists it, dimmed, pointing to where it sits, with a menu of
       its own. A parent says how many objectives sit under it.
     The row menu (PLYR.menuItems): Add objective under this one, Put it under another objective… or Change link…
       (the shared sheet, okrl.link), Unlink from the key results above, Move to the top level.
     The editor (PED, objectives): "Above it": Under objective; Not linked yet, Directly (one key result), or
       Through its KPIs (Choose KPIs… opens the link sheet; a new objective has no KPIs yet, they are added in
       Execution or Sales). Moving it under a different objective drops its links.
     Deleting an objective moves the ones under it to the top level (PED.delete names them).
   ========================================================================== */
const PLYR = {
  obj(P, id) { return (P.objectives || []).find((o) => o.id === id) || null; },
  parent(o) { return RD.okrParentOf(o); },
  children(P, id) { return PLAN.byOrder(RD.okrChildren(P, id)); },
  /* under an objective: direct first, then by the key result fed (bigger weight first), not linked yet last */
  kidsSorted(C, P, o) {
    const krs = OKRL.krsOf(C, o.id).map((k) => k.id);
    const pos = (krId) => { const i = krs.indexOf(krId); return i < 0 ? 900 : i; };
    const key = (c) => {
      const p = RD.okrParentOf(c);
      if (p.direct) return [pos(p.direct), 0, 0];
      if (p.feeds.length) {
        const first = p.feeds.slice().sort((a, b) => pos(a.krId) - pos(b.krId))[0];
        return [pos(first.krId), 1, -OKRL.weight(C, OKRL.kpi(C, first.kpiId))];
      }
      return [999, 2, 0];
    };
    return PLYR.children(P, o.id).map((c, i) => ({ c: c, k: key(c), i: i }))
      .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || a.i - b.i).map((x) => x.c);
  },
  /* the row menu's layered items */
  menuItems(C, ctx, o, add) {
    if (ctx.ro) return;
    const p = PLYR.parent(o);
    add('Add objective under this one', () => PLYR.addUnder(C, ctx, o));
    if (p) {
      add(RD.okrIsLinked(o) ? 'Change link…' : 'Link to the objective above…', () => OKRL.open(C, ctx, o.id));
      if (RD.okrIsLinked(o)) add('Unlink from the key results above', () => PLYR.unlink(C, ctx, o));
      add('Move to the top level', () => PLYR.toTop(C, ctx, o));
    } else add('Put it under another objective…', () => OKRL.open(C, ctx, o.id));
  },
  /* the editor for a new objective under this one, in its division, initiative and quarter (Structure's menu, the Gantt) */
  addUnder(C, ctx, o) {
    PED.open(C, ctx, 'objective', null, { prefill: { divisionId: o.divisionId, initiativeId: o.initiativeId, quarter: o.quarter, parent: { objectiveId: o.id } } });
  },
  unlink(C, ctx, o) {
    const p = PLYR.parent(o), up = p ? PLYR.obj(ctx.P, p.objectiveId) : null;
    C.mutate((D) => { const x = PLYR.obj(D.portfolio, o.id); if (!x || !x.parent) return false; x.parent = { objectiveId: x.parent.objectiveId }; },
      { msg: 'Unlinked. It stays under “' + (up ? up.statement : 'its objective') + '”.' });
  },
  toTop(C, ctx, o) {
    C.mutate((D) => { const x = PLYR.obj(D.portfolio, o.id); if (!x || !x.parent) return false; delete x.parent; }, { msg: 'It is a top-level objective.' });
  },

  /* ---------------------------------------------------------------- Structure */
  /* sits under an objective that isn't listed above it in this initiative: its own initiative shows a pointer */
  pointer(ctx, o, shownIds) {
    const p = PLYR.parent(o), up = p ? PLYR.obj(ctx.P, p.objectiveId) : null;
    return !!up && !(up.initiativeId === o.initiativeId && shownIds.indexOf(up.id) >= 0);
  },
  /* sits under an objective listed in this initiative: it is nested there instead */
  nestedHere(ctx, o, shownIds) {
    const p = PLYR.parent(o), up = p ? PLYR.obj(ctx.P, p.objectiveId) : null;
    return !!up && up.initiativeId === o.initiativeId && shownIds.indexOf(up.id) >= 0;
  },
  /* what a row adds: indentation, how it counts, its own initiative and division when they differ */
  nestCell(C, ctx, o, depth, upO, initDivId) {
    const P = ctx.P, p = PLYR.parent(o), kids = RD.okrChildren(P, o.id).length;
    const out = { nested: depth > 0, indStyle: 'gap: 4px 10px' + (depth ? '; padding-left: ' + (34 + depth * 30) + 'px' : ''), linkTags: [], hasLinkTags: false, hasHome: false, homeText: '', div: '' };
    if (depth > 0 && p) {
      if (p.direct) {
        const kr = OKRL.kr(C, p.direct);
        out.linkTags.push({ cls: 'tag okr-direct', text: 'Direct: ' + OKRL.krTag(C, kr), title: 'Measures “' + (kr ? kr.statement : '') + '” directly: its score is this objective’s.' });
      } else if (p.feeds.length) {
        p.feeds.forEach((f) => {
          const k = OKRL.kpi(C, f.kpiId), kr = OKRL.kr(C, f.krId);
          if (!k || !kr) return;
          const parts = OKRL.parts(C, f.krId), row = parts ? parts.rows.find((r) => r.kind === 'feed' && r.kpi === k) : null;
          out.linkTags.push({ cls: 'tag okr-feed', text: OKRL.kpiName(C, k) + ' feeds ' + OKRL.krTag(C, kr) + (row ? ', ' + row.share : ''),
            title: OKRL.kpiName(C, k) + ' feeds “' + kr.statement + '”, ' + OKRL.weightText(C, k) + (row ? ': ' + row.share + ' of it.' : '.') });
        });
      }
      if (!out.linkTags.length) out.linkTags.push({ cls: 'tag okr-none', text: 'Not linked yet', title: 'It sits under the objective above and counts toward none of its key results yet.' });
      if (upO && o.initiativeId !== upO.initiativeId) {
        const ini = PLAN.byId(P, 'initiative', o.initiativeId);
        out.hasHome = true;
        out.homeText = 'Initiative: ' + (ini ? ini.name : 'none');
      }
      if (o.divisionId !== initDivId) out.div = OKRL.divName(C, o.divisionId);
    }
    if (depth === 0 && p) {
      const up = PLYR.obj(P, p.objectiveId), ini = up ? PLAN.byId(P, 'initiative', up.initiativeId) : null;
      out.linkTags.push({ cls: 'pill t-info', text: 'Sits under “' + OKRL.cut(up ? up.statement : '', 34) + '”', title: 'Shown under “' + (up ? up.statement : '') + '”' + (ini ? ', in ' + ini.name : '') + '.' });
    }
    if (kids && !(depth === 0 && p)) out.linkTags.push({ cls: 'tag', text: F.plural(kids, 'objective') + ' under it', title: '' });
    out.hasLinkTags = out.linkTags.length > 0;
    return out;
  },

  /* ---------------------------------------------------------------- the editor's "Above it" */
  edVM(C, ctx, s) {
    if (!s || s.data.type !== 'objective') return null;
    const d = s.d || {}, P = ctx.P, id = s.data.id || '';
    const set = (p) => C.setDraft(p);
    const up = d.okrParent ? PLYR.obj(P, d.okrParent) : null;
    const hasKpis = !!id && OKRL.kpisOf(C, id).length > 0;
    const how = d.okrHow || 'none';
    const fed = Object.keys(d.okrFeeds || {}).filter((k) => d.okrFeeds[k]);
    return {
      parentV: d.okrParent || '', parents: OKRL.parentChoices(C, id),
      onParent: (e) => set({ okrParent: e && e.target ? e.target.value : '', okrHow: 'none', okrKr: '', okrFeeds: {} }),
      hasParent: !!up,
      hows: [
        { v: 'none', label: 'Not linked yet', off: false, title: '' },
        { v: 'direct', label: 'Directly, one key result', off: false, title: '' },
        { v: 'feeds', label: 'Through its KPIs', off: !hasKpis, title: hasKpis ? '' : id ? 'It has no KPIs yet' : 'A new objective has no KPIs yet' }
      ].map((x) => Object.assign(x, { on: how === x.v ? 'true' : 'false', pick: () => { if (!x.off) set({ okrHow: x.v }); } })),
      isDirect: how === 'direct' && !!up, krs: up ? OKRL.directChoices(C, id, up.id, d.okrKr, (v) => set({ okrKr: v })) : [],
      isFeeds: how === 'feeds' && !!up,
      feedsText: fed.length ? fed.map((k) => OKRL.kpiName(C, OKRL.kpi(C, k)) + ' feeds ' + OKRL.krTag(C, OKRL.kr(C, d.okrFeeds[k]))).join('; ') + '.' : 'No KPI feeds a key result yet.',
      chooseFeeds: () => OKRL.open(C, ctx, id),
      canChoose: !!id,
      hint: !up ? 'Optional. An objective under another can measure one of its key results directly, or feed them through its KPIs.'
        : how === 'none' ? 'It sits under “' + up.statement + '” and counts toward none of its key results until it is linked, here or later from its menu.'
          : how === 'direct' ? 'The key result takes this objective’s score alone; its own measure is set aside.'
            : 'Each KPI feeds one key result above and weighs its target. Choose them in the link sheet.',
      newHint: !id ? 'KPIs are added in Execution or Sales. Once it has some, they can feed key results above, from its menu here or in Execution and Sales.' : ''
    };
  },
  draftFrom(rec) {
    const d = OKRL.draftOf(rec);
    return { okrParent: d.parent, okrHow: d.how, okrKr: d.kr, okrFeeds: d.feeds };
  },
  /* the parent record the editor saves: Through its KPIs keeps the feeds the objective has (they are chosen in the
     link sheet); a new objective has none yet */
  parentFor(C, id, d) {
    if (!d.okrParent) return null;
    if (d.okrHow === 'feeds') {
      const cur = id ? RD.okrParentOf(OKRL.obj(C, id)) : null;
      return cur && cur.objectiveId === d.okrParent && cur.feeds.length ? { objectiveId: d.okrParent, feeds: cur.feeds.map((f) => ({ kpiId: f.kpiId, krId: f.krId })) } : { objectiveId: d.okrParent };
    }
    return OKRL.parentOf({ parent: d.okrParent, how: d.okrHow, kr: d.okrKr });
  },
  problem(C, id, d) { return OKRL.problem(C, id, { parent: d.okrParent, how: d.okrHow === 'feeds' ? 'none' : d.okrHow, kr: d.okrKr }); },
  /* deleting objectives: the ones under them that stay, which move to the top level */
  orphans(P, ids) { return (P.objectives || []).filter((o) => { const p = RD.okrParentOf(o); return p && ids.indexOf(p.objectiveId) >= 0 && ids.indexOf(o.id) < 0; }); }
};

MODS.plyr = {
  state: {},
  vm(C, ctx) {
    const s = C.sheet();
    return { ed: s && s.kind === 'ped.edit' ? PLYR.edVM(C, ctx, s) : null };
  }
};

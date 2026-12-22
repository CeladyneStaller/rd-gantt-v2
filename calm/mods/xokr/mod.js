/* ============================================================================
   xokr: layered OKRs in Execution and Sales (December 7).
     Under the score panel (slot head): Above it, the objective it sits under and how it counts: directly toward
       one key result, through KPIs that feed key results (each KPI's weight and share), or not linked yet. Change
       link… for those who may (XOKR.canLink), else a note. A top-level objective, for those who may: "None: a
       top-level objective." and Put it under another objective… (December 7, Corey: the button the CTO and CEO's
       setting turns on for owners and division leads); for everyone else nothing shows. Under it, what counts toward
       each of this objective's key results, how many objectives aren't linked yet, and See key results.
     Key results tab (mods/kr calls XOKR.krRow): a key result with something linked lists every share of it: its own
       measure, the objective that measures it directly (its own measure set aside), or each KPI that feeds it, with
       share and score. A key result whose KPI feeds one above says so. The objectives under this one that aren't
       linked yet are listed under the key results.
     Settings (slot settings): "Owners may link their objectives to the key results above them", the CTO and the
       CEO's choice for Execution and Sales, kept in the plan (portfolio.okrLinks = { owners, by, at }); off by
       default, read-only for everyone else.
     Who may change a link here (XOKR.canLink): the CTO and the CEO; while the setting is on, also the objective's
       owners and its division's lead. Never on a read-only view, nor for a tentative or dropped objective. The link
       is the shared sheet (okrl.link) and saves to the plan, as Revise plan's new finish does.
   ========================================================================== */
const XOKR = {
  P(C) { return C.D.portfolio; },
  allowed(C) { const s = XOKR.P(C).okrLinks; return !!(s && s.owners); },
  /* the objective's owners and the lead of its division */
  isOwnerOrLead(C, o) {
    const v = C.viewer();
    if (!v || !o) return false;
    const me = String(v.email).toLowerCase();
    if (RD.ownersOf(o).some((e) => String(e).trim().toLowerCase() === me)) return true;
    const u = F.person(v.email);
    return !!(u && (u.leadDivisions || []).indexOf(o.divisionId) >= 0);
  },
  canLink(C, ctx, o) {
    if (!o || ctx.ro || SAFE.endOf(C, o.id) || !OKRL.committed(C, o.id)) return false;
    return C.canEditPlan() || (XOKR.allowed(C) && XOKR.isOwnerOrLead(C, o));
  },
  tone(s) { return { 'on-track': 'ok', 'at-risk': 'warn', 'off-track': 'bad' }[RD.band(s)] || 'none'; },
  /* an objective's name as a control: a button when it is in this app, else a link to the app it is in */
  nav(C, ctx, o) {
    const here = (ctx.divs || []).some((d) => d.id === o.divisionId);
    const L = OKRL.openLink(C, o);
    return { here: here, away: !here, href: L.href, go: here ? () => shellOpenObjective(C, o.id) : L.go, title: here ? 'Open “' + o.statement + '”' : 'Open “' + o.statement + '” in ' + (L.app === 'sales' ? 'Sales' : 'Execution') };
  },
  /* how this objective counts toward the one above, one line per link */
  upLines(C, o) {
    const p = RD.okrParentOf(o);
    if (!p) return [];
    const lines = [];
    if (p.direct) {
      const kr = OKRL.kr(C, p.direct);
      if (kr) lines.push({ k: 'd', tag: 'Direct', tagCls: 'tag okr-direct', krTag: OKRL.krTag(C, kr), krName: kr.statement, text: 'Measures it directly: its score is this objective’s.' });
    } else p.feeds.forEach((f) => {
      const k = OKRL.kpi(C, f.kpiId), kr = OKRL.kr(C, f.krId);
      if (!k || !kr) return;
      const parts = OKRL.parts(C, f.krId), row = parts ? parts.rows.find((r) => r.kind === 'feed' && r.kpi === k) : null;
      lines.push({ k: 'f-' + f.kpiId, tag: 'Feeds', tagCls: 'tag okr-feed', krTag: OKRL.krTag(C, kr), krName: kr.statement,
        text: OKRL.kpiName(C, k) + ' feeds it, ' + OKRL.weightText(C, k) + (row ? ': ' + row.share + ' of it.' : '.') });
    });
    if (!lines.length) lines.push({ k: 'n', tag: 'Not linked yet', tagCls: 'tag okr-none', krTag: '', krName: '', text: 'It counts toward none of the key results above yet.' });
    return lines;
  },

  /* ---------------------------------------------------------------- the strip under the score panel */
  headVM(C, ctx) {
    const o = ctx.obj;
    if (!o) return null;
    const P = XOKR.P(C), p = RD.okrParentOf(o), kids = RD.okrChildren(P, o.id);
    const up = p ? OKRL.obj(C, p.objectiveId) : null;
    const top = !up && XOKR.canLink(C, ctx, o);   // a top-level objective: put it under another
    if (!up && !kids.length && !top) return null;
    const out = { hasUp: !!up, hasTop: top, hasDown: kids.length > 0, up: null, top: null, down: null };
    if (top) out.top = { text: 'None: a top-level objective.', go: () => OKRL.open(C, ctx, o.id) };
    if (up) {
      const can = XOKR.canLink(C, ctx, o), nav = XOKR.nav(C, ctx, up);
      out.up = {
        name: up.statement, who: OKRL.owners(up) + ', ' + OKRL.divName(C, up.divisionId), here: nav.here, away: nav.away, href: nav.href, go: nav.go, navTitle: nav.title,
        lines: XOKR.upLines(C, o),
        can: can, go2: () => OKRL.open(C, ctx, o.id),
        hasNote: !can, note: !OKRL.committed(C, o.id) ? 'It counts once it is committed.' : ctx.ended ? 'This objective has ended.' : ctx.ro ? 'Read-only view.'
          : !XOKR.allowed(C) ? (XOKR.isOwnerOrLead(C, o) ? 'Links are set in Planning. The CTO and CEO can let owners and division leads change them here, in Settings.' : 'Links are set in Planning.')
            : 'Its owners and its division’s lead can change this link.'
      };
    }
    if (kids.length) {
      const chips = [];
      OKRL.krsOf(C, o.id).forEach((kr) => {
        const l = RD.okrKrLinks(P, kr.id, o.id).filter((x) => OKRL.committed(C, x.objective.id));
        if (!l.length) return;
        chips.push({ k: kr.id, t: OKRL.krTag(C, kr) + ': ' + (l[0].kind === 'direct' ? 'measured directly' : F.plural(l.length, 'KPI') + (l.length === 1 ? ' feeds' : ' feed') + ' it'), cls: 'tag okr-feed' });
      });
      const loose = kids.filter((c) => !RD.okrIsLinked(c)).length;
      if (loose) chips.push({ k: 'loose', t: F.plural(loose, 'objective') + ' not linked yet', cls: 'tag okr-none' });
      out.down = { lead: kids.length === 1 ? '1 objective sits under it.' : kids.length + ' objectives sit under it.', chips: chips, onKrs: ctx.tab !== 'krs' && !ctx.view, goKrs: () => C.setState({ tab: 'krs', menu: '', sheets: [] }) };
    }
    return out;
  },

  /* ---------------------------------------------------------------- the key results tab */
  krRow(C, ctx, kr) {
    const out = { hasParts: false, parts: [], hasAside: false, aside: '', hasFeedUp: false, feedUp: [] };
    const parts = OKRL.parts(C, kr.id);
    if (parts) {
      const nFeed = parts.rows.filter((r) => r.kind === 'feed').length, hasOwn = parts.rows.some((r) => r.kind === 'own');
      out.hasParts = true;
      out.typeLabel = 'Measured with objectives under it';
      out.detail = parts.direct ? 'One objective, directly' : (hasOwn ? 'Its own measure and ' : '') + F.plural(nFeed, 'KPI') + ' from objectives under it, by target';
      out.hasDetail = true;
      out.hasAside = !!parts.asideText;
      out.aside = parts.asideText;
      out.parts = parts.rows.map((r, i) => {
        const tone = r.noScore ? 'none' : XOKR.tone(r.s);
        const nav = r.objective ? XOKR.nav(C, ctx, r.objective) : { here: false, away: false, href: '', go: null, title: '' };
        return {
          k: 'pt-' + i, tagText: r.kind === 'own' ? 'Its own' : r.kind === 'direct' ? 'Direct' : 'Feeds', tagCls: 'tag okr-' + (r.kind === 'own' ? 'own' : r.kind),
          what: r.what, sub: r.sub, share: r.share, score: r.score, scoreCls: 'num strong tx-' + tone, dotCls: 'st ' + F.tone(tone),
          scoreTitle: r.noScore ? 'No score yet: counts as 0 while another share has one' : 'Score ' + r.score,
          plain: !r.objective || r.kind === 'feed', isObj: r.kind === 'direct', here: nav.here, away: nav.away, href: nav.href, go: nav.go, navTitle: nav.title
        };
      });
    }
    /* this key result's KPIs that feed a key result above */
    const o = ctx.obj, p = o ? RD.okrParentOf(o) : null;
    if (p && p.feeds.length) {
      const up = OKRL.obj(C, p.objectiveId), can = XOKR.canLink(C, ctx, o);
      p.feeds.forEach((f) => {
        const k = OKRL.kpi(C, f.kpiId), pkr = OKRL.kr(C, f.krId);
        if (!k || !pkr || k.hostType !== 'keyResult' || k.hostId !== kr.id) return;
        const parts2 = OKRL.parts(C, f.krId), row = parts2 ? parts2.rows.find((r) => r.kind === 'feed' && r.kpi === k) : null;
        out.feedUp.push({ k: 'fu-' + f.kpiId, can: can, go: () => OKRL.open(C, ctx, o.id),
          text: OKRL.kpiName(C, k) + ' feeds ' + OKRL.krTag(C, pkr) + ' “' + pkr.statement + '” of “' + (up ? up.statement : '') + '”, ' + OKRL.weightText(C, k) + (row ? ': ' + row.share + ' of it.' : '.') });
      });
      out.hasFeedUp = out.feedUp.length > 0;
    }
    return out;
  },
  looseVM(C, ctx) {
    const o = ctx.obj;
    if (!o) return null;
    const loose = RD.okrChildren(XOKR.P(C), o.id).filter((c) => !RD.okrIsLinked(c));
    if (!loose.length) return null;
    return {
      head: 'Under this objective, not linked to a key result yet',
      rows: loose.map((c) => Object.assign({ k: 'ls-' + c.id, name: c.statement, sub: OKRL.divName(C, c.divisionId) + ', ' + OKRL.owners(c) + ', ' + F.q(c.quarter) }, XOKR.nav(C, ctx, c))),
      hint: 'They count toward none of its key results until they are linked: in Planning, or here by the CTO and CEO, and by their owners and division leads when that is allowed.'
    };
  },

  /* ---------------------------------------------------------------- Settings (the CTO and the CEO) */
  settingsVM(C, ctx) {
    const s = XOKR.P(C).okrLinks || {}, can = C.canEditPlan() && !ctx.ro;
    const by = s.by ? F.name(s.by) + (s.at != null ? ', ' + F.dayAuto(s.at, ctx.today) : '') : '';
    return {
      on: !!s.owners, off: !can,
      toggle: (e) => {
        if (!C.canEditPlan()) { C.toast('Only the CTO and CEO can change this.', 'info'); return; }
        const v = !!(e && e.target && e.target.checked);
        const me = C.viewer();
        C.mutate((D) => { D.portfolio.okrLinks = { owners: v, by: me ? me.email : '', at: ctx.today }; },
          { msg: v ? 'Owners and division leads can now link their objectives here and in Sales.' : 'Links are now set in Planning, and here by the CTO and CEO.' });
      },
      hint: 'On: an objective’s owners and its division’s lead can put it under another objective (Put it under another objective…) and choose how it counts, directly toward one key result or through KPIs that feed key results, here and in Sales. Off: that is done in Planning. The CTO and CEO can always do it here.',
      who: can ? 'The CTO and CEO decide this for everyone (' + C.planEditorsText() + ').' : 'Only the CTO and CEO can change this (' + C.planEditorsText() + ').',
      hasBy: !!by, byText: 'Last changed by ' + by + '.'
    };
  }
};

MODS.xokr = {
  state: {},
  vm(C, ctx) {
    const s = C.sheet();
    return {
      head: XOKR.headVM(C, ctx),
      loose: (ctx.tab || 'overview') === 'krs' ? XOKR.looseVM(C, ctx) : null,
      settings: s && s.kind === 'shell.settings' ? XOKR.settingsVM(C, ctx) : null
    };
  }
};

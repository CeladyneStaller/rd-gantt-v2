/* ============================================================================
   Calm kit: layered OKRs (December 7), what Planning, Execution, Sales and My Projects share.
   An objective can sit under another objective, in the plan (rdcore.js, "layered OKRs"):
     objective.parent = { objectiveId }                            under it, not linked to a key result yet
                      = { objectiveId, direct: krId }              it measures one of its key results directly
                      = { objectiveId, feeds: [{ kpiId, krId }] }  its KPIs feed its key results, each weighing its target
   OKRL reads key results and KPIs across every document the page loaded, describes what counts toward a key result
   (RD.okrKrParts: its own measure, the objective that measures it directly, or each KPI that feeds it, with their
   shares; OKRL.parts, sharesLine, summary), and runs the link sheet the okrl module shows ('okrl.link'):
     the objective above (never one that would make it sit under itself), how it counts (not linked yet, directly,
     or through its KPIs), the key result it measures directly or the key result each of its KPIs feeds, the shares
     each key result would then have (with a note when KPIs in different units feed one), and what changes.
   Who may change a link: Planning, the CTO and the CEO (ctx.ro); Execution and Sales, XOKR.canLink (the CTO and
   the CEO, and the objective's owners and its division's lead while the CTO and CEO allow it).
   ========================================================================== */
const OKRL = {
  P(C) { return C.D.portfolio; },
  /* every division's document, keyed by division (EXEC-DIV-EL -> DIV-EL), the shape the engine reads */
  docs(C) { return C.memo('okrl.docs', () => { const m = {}; Object.keys(C.D.docs || {}).forEach((k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = C.D.docs[k]; }); return m; }); },
  full(C) { return C.memo('okrl.full', () => C.engineMap(OKRL.docs(C))); },   // with the specification documents
  /* every KPI the engine reads them with: the documents', the portfolio's and Product spec's (a feeding KPI can take its
     name, unit and target from a product's or a model's specification, December 8) */
  kpisAll(C) { return C.memo('okrl.kpis', () => { const out = [], m = OKRL.full(C); Object.keys(m).forEach((k) => ((m[k] || {}).kpis || []).forEach((x) => out.push(x))); return out; }); },
  krsAll(C) { return C.memo('okrl.krs', () => { const out = []; Object.keys(C.D.docs || {}).forEach((k) => ((C.D.docs[k] || {}).keyResults || []).forEach((x) => { if (x) out.push(x); })); return out; }); },
  obj(C, id) { return (OKRL.P(C).objectives || []).find((o) => o.id === id) || null; },
  krsOf(C, objId) { return OKRL.krsAll(C).filter((kr) => kr.objectiveId === objId); },
  kr(C, krId) { return OKRL.krsAll(C).find((kr) => kr.id === krId) || null; },
  kpi(C, id) { return OKRL.kpisAll(C).find((k) => k.id === id) || null; },
  /* KR1, KR2… in the objective's own order; a milestone key result is KR-M1 as everywhere else */
  krTag(C, kr) {
    if (!kr) return 'KR';
    const list = OKRL.krsOf(C, kr.objectiveId);
    let m = 0;
    const tags = list.map((x, j) => ((x.trackingType || 'kpi') === 'milestone' ? 'KR-M' + (++m) : 'KR' + (j + 1)));
    return tags[list.indexOf(kr)] || 'KR';
  },
  /* the KPIs on an objective's key results, key result order then KPI order */
  kpisOf(C, objId) {
    const out = [];
    OKRL.krsOf(C, objId).forEach((kr) => OKRL.kpisAll(C).filter((k) => k.hostType === 'keyResult' && k.hostId === kr.id && k.objectiveId === objId)
      .sort((a, b) => (a.order || 0) - (b.order || 0)).forEach((k) => out.push({ kpi: k, kr: kr })));
    return out;
  },
  kpiName(C, k) { return (k && (RD.kpiName(k, OKRL.kpisAll(C)) || k.name)) || 'A KPI'; },
  weight(C, k) { return RD.okrFeedWeight(k, OKRL.kpisAll(C)); },
  /* what a KPI weighs, in words: "weighs 10 parts", or "weighs 1" and why */
  weightText(C, k) {
    const all = OKRL.kpisAll(C), def = RD.definerOf(k, all) || k, t = RD.effTarget(k, all);
    if (def.targetType === 'binary') return 'weighs 1 (pass/fail)';
    if (t != null && typeof t === 'object') return 'weighs 1 (a range)';
    const w = OKRL.weight(C, k);
    const unit = RD.kpiUnit ? RD.kpiUnit(k, all) : k.unit;
    return t == null || !(Math.abs(Number(t)) > 0) ? 'weighs 1 (no number target)' : 'weighs ' + F.n(w) + (unit ? ' ' + unit : '');
  },
  unitOf(C, k) { const all = OKRL.kpisAll(C); return (RD.kpiUnit ? RD.kpiUnit(k, all) : k.unit) || ''; },
  reading(C, k, em) {
    const all = OKRL.kpisAll(C);
    const v = RD.effValue(k, all, em || OKRL.full(C)), t = RD.effTarget(k, all), def = RD.definerOf(k, all) || k;
    if (v == null) return 'No reading yet';
    if (def.targetType === 'binary') return v >= 1 ? 'Passed' : 'Not passed yet';
    const unit = OKRL.unitOf(C, k), dir = RD.kpiDirection(k, all);
    if (t != null && typeof t === 'object') return F.u(v, unit) + ', target ' + F.n(t.lo) + ' to ' + F.u(t.hi, unit);
    if (t == null) return F.u(v, unit);
    return dir === 'down' ? F.u(v, unit) + ', at most ' + F.u(t, unit) : F.n(v) + ' of ' + F.u(t, unit);   // "6 of 10 parts"; "1.467 µm, at most 1.5 µm"
  },
  num(x) { return x == null ? '' : String(Math.round(x)); },
  pct(x) { return Math.round(x * 100) + '%'; },
  divName(C, id) { const d = (OKRL.P(C).divisions || []).find((x) => x.id === id); return d ? d.name : 'No division'; },
  divKind(C, id) { const d = (OKRL.P(C).divisions || []).find((x) => x.id === id); return d && d.kind === 'biz' ? 'biz' : 'rd'; },
  owners(o) { const l = RD.ownersOf(o).map((e) => F.name(e)); return l.length ? F.list(l) : 'No owner'; },
  cut(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/[\s,;:]+$/, '') + '…' : t; },
  committed(C, id) { return RD.isCommitted(OKRL.P(C), 'objective', id); },
  /* objectives in Planning's order where the app has it, else as stored */
  byOrder(list) { return typeof PLAN !== 'undefined' && PLAN.byOrder ? PLAN.byOrder(list) : list; },
  /* the board an objective opens on, and the hand-off that takes it there */
  openLink(C, o) {
    const app = OKRL.divKind(C, o.divisionId) === 'biz' ? 'sales' : 'exec';
    return { href: app === 'sales' ? 'Sales-A.dc.html' : 'Main.dc.html', go: () => C.handoff({ app: app, objective: o.id }), app: app };
  },

  /* ---------------------------------------------------------------- what counts toward a key result */
  /* -> null when nothing counted is linked to it, else { score, direct, asideText, rows: [...] } in this order: its own
     measure, the objective that measures it directly, the KPIs that feed it (its own objective's division first, the
     bigger weight first) */
  parts(C, krId, em) {
    const r = RD.okrKrParts(krId, em || OKRL.full(C));
    if (!r) return null;
    const kr = OKRL.kr(C, krId), up = kr ? OKRL.obj(C, kr.objectiveId) : null, home = up ? up.divisionId : '';
    const rank = (x) => (x.kind === 'own' ? 0 : x.kind === 'direct' ? 1 : x.objective.divisionId === home ? 2 : 3);
    const parts = r.parts.slice().sort((a, b) => rank(a) - rank(b) || (b.w - a.w));
    return {
      score: r.score, direct: r.direct,
      asideText: r.direct ? 'Its own measure (' + OKRL.ownText(C, kr) + ') is set aside while “' + parts[0].objective.statement + '” measures it directly.' : '',
      rows: parts.map((x) => {
        const o = x.objective;
        const where = o ? OKRL.owners(o) + (o.divisionId !== home ? ', ' + OKRL.divName(C, o.divisionId) : '') : '';
        return {
          kind: x.kind, objective: o, kpi: x.kpi, w: x.w,
          what: x.kind === 'own' ? OKRL.ownText(C, kr) : x.kind === 'direct' ? o.statement : OKRL.kpiName(C, x.kpi),
          sub: x.kind === 'own' ? 'This key result’s own measure, one share as big as an average KPI.'
            : x.kind === 'direct' ? 'The whole objective, directly (' + where + ').'
              : OKRL.reading(C, x.kpi, em) + ', ' + OKRL.weightText(C, x.kpi) + '. From “' + o.statement + '” (' + where + ').',
          share: OKRL.pct(x.share), score: x.s == null ? '—' : OKRL.num(x.s), noScore: x.s == null, s: x.s
        };
      })
    };
  },
  ownText(C, kr) {
    const tt = (kr && kr.trackingType) || 'kpi';
    if (tt === 'percentage') return '% completion, ' + (kr.progress == null ? 'not set' : Math.round(Number(kr.progress)) + '%');
    if (tt === 'milestone') return 'its milestone steps';
    if (tt === 'subkr') return 'its sub-key results';
    return 'its own KPIs';
  },
  /* "its own 33%, Hardware parts released 44%, MEAs released 22%" */
  sharesLine(C, krId, em) {
    const p = OKRL.parts(C, krId, em);
    if (!p) return '';
    if (p.direct) return '“' + OKRL.cut(p.rows[0].what, 40) + '” alone, its own measure set aside';
    return p.rows.map((r) => (r.kind === 'own' ? 'its own measure' : r.what) + ' ' + r.share).join(', ');
  },

  /* one sentence for the review table and My Projects: "Shares: its own measure 33%, …" or who measures it directly */
  summary(C, krId) {
    const p = OKRL.parts(C, krId);
    if (!p) return '';
    if (p.direct) return 'Measured directly by “' + p.rows[0].what + '”; its own measure is set aside.';
    return 'Shares: ' + p.rows.map((r) => (r.kind === 'own' ? 'its own measure' : r.what) + ' ' + r.share).join(', ') + '.';
  },

  /* ---------------------------------------------------------------- the draft of a link */
  draftOf(o) {
    const p = RD.okrParentOf(o);
    const feeds = {};
    if (p) p.feeds.forEach((f) => { feeds[f.kpiId] = f.krId; });
    return { parent: p ? p.objectiveId : '', how: !p ? 'none' : p.direct ? 'direct' : p.feeds.length ? 'feeds' : 'none', kr: p && p.direct ? p.direct : '', feeds: feeds };
  },
  /* the parent record a draft stands for (null: a top-level objective) */
  parentOf(d) {
    if (!d || !d.parent) return null;
    if (d.how === 'direct' && d.kr) return { objectiveId: d.parent, direct: d.kr };
    if (d.how === 'feeds') {
      const feeds = Object.keys(d.feeds || {}).filter((k) => d.feeds[k]).map((k) => ({ kpiId: k, krId: d.feeds[k] }));
      if (feeds.length) return { objectiveId: d.parent, feeds: feeds };
    }
    return { objectiveId: d.parent };
  },
  /* a draft that can't be saved as it stands, in words */
  problem(C, childId, d) {
    if (!d || !d.parent) return '';
    if (RD.okrWouldLoop(OKRL.P(C), childId, d.parent)) return 'It can’t sit under itself or an objective below it.';
    if (d.how === 'direct' && !d.kr) return 'Pick the key result it measures directly, or choose Not linked yet.';
    if (d.how === 'direct') {
      const oth = OKRL.others(C, d.kr, childId, d.parent);
      if (oth.length) return 'Other objectives already count toward that key result, so it can’t be measured directly.';
    }
    if (d.how === 'feeds') {
      const bad = Object.keys(d.feeds || {}).filter((k) => d.feeds[k]).find((k) => OKRL.others(C, d.feeds[k], childId, d.parent).some((x) => x.kind === 'direct'));
      if (bad) return 'An objective measures that key result directly, so nothing else can count toward it.';
    }
    return '';
  },
  /* the objective with childId's link changed, on a copy */
  preview(C, childId, parent) {
    const P = OKRL.P(C);
    const objs = (P.objectives || []).map((o) => { if (o.id !== childId) return o; const x = Object.assign({}, o); if (parent) x.parent = parent; else delete x.parent; return x; });
    return RD.withPortfolio(Object.assign({}, P, { objectives: objs }), Object.assign({}, OKRL.docs(C), C.D.spec || {}));
  },
  /* who else counts toward key result krId of upId, this objective left out */
  others(C, krId, childId, upId) { return RD.okrKrLinks(OKRL.P(C), krId, upId).filter((x) => x.objective.id !== childId); },
  /* what changes: each key result it joins or leaves, now and then, with its shares then; the objective above */
  changes(C, childId, parent) {
    const lines = [], now = OKRL.full(C), then = OKRL.preview(C, childId, parent);
    const say = (x) => (x == null ? 'no score' : OKRL.num(x));
    const was = RD.okrParentOf(OKRL.obj(C, childId));
    const p2 = parent ? RD.okrParentOf({ parent: parent }) : null;
    const ids = (p) => (p ? [p.direct].concat(p.feeds.map((f) => f.krId)).filter(Boolean) : []);
    const krs = K.uniq(ids(p2).concat(ids(was)));
    const ups = [];
    krs.forEach((krId) => {
      const kr = OKRL.kr(C, krId);
      if (!kr) return;
      const sh = OKRL.sharesLine(C, krId, then);
      lines.push({ t: OKRL.krTag(C, kr) + ' “' + kr.statement + '”: ' + say(RD.keyResultScore(krId, now)) + ' now, ' + say(RD.keyResultScore(krId, then)) + ' then (' + (sh || 'its own measure alone') + ').' });
      if (ups.indexOf(kr.objectiveId) < 0) ups.push(kr.objectiveId);
    });
    ups.forEach((id) => {
      const up = OKRL.obj(C, id), a = RD.objectiveScore(id, now), b = RD.objectiveScore(id, then);
      if (up && say(a) !== say(b)) lines.push({ t: '“' + up.statement + '”: ' + say(a) + ' now, ' + say(b) + ' then.' });
    });
    if (parent && !(p2 && (p2.direct || p2.feeds.length))) lines.push({ t: 'It sits under “' + ((OKRL.obj(C, parent.objectiveId) || {}).statement || '') + '” and counts toward none of its key results until it is linked.' });
    if (!parent && was) lines.push({ t: 'It becomes a top-level objective again.' });
    if (parent && !OKRL.committed(C, childId)) lines.push({ t: 'It is tentative, so it counts once it is committed.' });
    if (!lines.length) lines.push({ t: 'Nothing changes.' });
    return lines;
  },

  /* ---------------------------------------------------------------- the link sheet (opened by mods/okrl) */
  allowed(C, ctx, o) {
    if (o && SAFE.endOf(C, o.id)) return false;   // it has ended: read-only until it's reopened (December 21)
    if (APP === 'plan') return !ctx.ro;
    return typeof XOKR !== 'undefined' && XOKR.canLink(C, ctx, o);
  },
  parentChoices(C, childId) {
    const P = OKRL.P(C);
    const up = RD.okrParentOf((P.objectives || []).find((o) => o.id === childId));
    const ok = OKRL.byOrder((P.objectives || []).filter((o) => o.id !== childId && (!o.continuedIn || (up && up.objectiveId === o.id)) && !RD.okrWouldLoop(P, childId, o.id)));   // not one that closed with its quarter
    return [{ v: '', label: 'None: a top-level objective' }].concat(ok.map((o) => ({ v: o.id, label: o.statement + ' (' + OKRL.divName(C, o.divisionId) + ', ' + F.q(o.quarter) + ')' })));
  },
  /* the key results above, for a direct link: one another objective counts toward can't take it */
  directChoices(C, childId, upId, cur, pick) {
    return OKRL.krsOf(C, upId).map((kr) => {
      const oth = OKRL.others(C, kr.id, childId, upId);
      const why = oth.length ? (oth[0].kind === 'direct' ? 'Measured directly by “' + oth[0].objective.statement + '”' : F.plural(oth.length, 'KPI') + ' of other objectives feed it') : '';
      return { v: kr.id, tag: OKRL.krTag(C, kr), label: kr.statement, on: cur === kr.id, off: !!oth.length,
        sub: why ? why + ', so it can’t be measured directly.' : 'Now ' + OKRL.ownText(C, kr) + '. Its score would be this objective’s alone.', pick: () => pick(kr.id) };
    });
  }
};

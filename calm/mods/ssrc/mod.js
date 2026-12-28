/* ============================================================================
   ssrc: product KPIs and model specifications that READ objective KPIs (December 8, Corey: "I also want to fix the
   links for products to objective KPIs … The product KPI just needs the ability to read the KPI value from the
   objective KPI when done this way. The top-down only approach right now means if I add a new product, I need
   recreate all KPIs downstream to be linked."). Built from the canvas "Product spec & Execution: product KPIs read
   objective KPIs", with the decisions of December 8:
     D-1  A, B and C (D, an existing KPI reporting up from Execution, later)
     D-2  several sources: the newest reading counts                          (rdcore effectiveValueEntry)
     D-3  the key-result and stage-gate KPIs of any Execution objective; the list opens on this product (A) or on
          the product's division (C), this quarter and later
     D-4  each gives its own value and sample, as Execution shows it           (rdcore)
     D-5  a different unit is allowed, with a warning; one that converts is read in the reader's own unit (rdcore sourceFactor, December 26)
     D-6  a model's specifications and its components' metrics read the same way
     D-7  Sales objectives are not offered: Product spec loads Execution's documents only
   Stored on the reading KPI as `sources` (a product KPI's in the portfolio, a model metric's in its SPEC document),
   the way a milestone target names its sources in Planning. Nothing is written to Execution's documents.
     A  Read from objective KPIs… (a KPI's menu, and its editor)       sheet ssrc.pick
     B  suggestions on the Product KPIs panel: same name and unit      SSRC.suggestions
     C  Add from objectives…: product KPIs made from objective KPIs    sheet ssrc.add
   Both sheets share one filtered list (December 8, 16:51: "We have 30 objectives. That list will get extremely
   difficult to navigate. Add filtering options."): SSRC.groupsVM. The filters and the folded objectives live in the
   sheet's data, not its draft, so filtering never counts as an unsaved change; the ticks and targets are the draft.
   ========================================================================== */
const SSRC = {
  /* cut long text at a word, with an ellipsis */
  clip(t, n) {
    t = String(t || '');
    if (t.length <= n) return t;
    let cut = t.slice(0, n - 1);
    const sp = cut.lastIndexOf(' ');
    if (sp > n * 0.6) cut = cut.slice(0, sp);
    return cut.replace(/[\s,;:]+$/, '') + '…';
  },
  dayOf(ts) { return Math.floor(((Number(ts) || 0) - Date.UTC(2020, 0, 1)) / 86400000); },
  same(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); },
  /* a unit read as another: the same words, or one that converts (A/cm² in mA/cm²) */
  fits(a, b) { return SSRC.same(a, b) || RD.portal.factor(a, b) != null; },
  execDocs(C) { const out = {}; Object.keys(C.D.docs || {}).forEach((id) => { if (/^EXEC-/.test(id) && C.D.docs[id]) out[id] = C.D.docs[id]; }); return out; },
  /* "SG-A1": a gate's tag, as Execution shows it (workstream letter, then its place by planned date) */
  gateTag(doc, g) {
    const sets = (doc.stageGateSets || []).filter((s) => s.objectiveId === g.objectiveId).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const si = Math.max(0, sets.findIndex((s) => s.id === g.setId));
    const mates = (doc.stageGates || []).filter((x) => x.objectiveId === g.objectiveId && x.setId === g.setId).slice()
      .sort((a, b) => ((a.plannedDate == null ? 1e9 : a.plannedDate) - (b.plannedDate == null ? 1e9 : b.plannedDate)) || String(a.name).localeCompare(String(b.name)));
    return 'SG-' + 'ABCDEFGH'.charAt(si) + (mates.findIndex((x) => x.id === g.id) + 1);
  },
  /* "KR1", "KR-M1": a key result's tag, as Execution shows it */
  krTag(doc, kr) {
    const krs = (doc.keyResults || []).filter((r) => r.objectiveId === kr.objectiveId);
    let n = 0, m = 0, tag = '';
    krs.forEach((r) => { if ((r.trackingType || 'kpi') === 'milestone') { m++; if (r.id === kr.id) tag = 'KR-M' + m; } else { n++; if (r.id === kr.id) tag = 'KR' + n; } });
    return tag || 'KR';
  },
  /* the newest reading posted to a KPI in Execution's documents */
  newest(C, kpiId) {
    let u = null;
    const ex = SSRC.execDocs(C);
    Object.keys(ex).forEach((id) => (ex[id].kpiUpdates || []).forEach((x) => { if (x && x.kpiId === kpiId && x.value != null && (!u || (x.timestamp || 0) > (u.timestamp || 0))) u = x; }));
    return u;
  },
  /* where an objective KPI lives: { k, doc, o, tag, host } (null when it is gone, or is not an objective's) */
  where(C, ctx, kpiId) {
    const ex = SSRC.execDocs(C);
    for (const id of Object.keys(ex)) {
      const doc = ex[id], k = (doc.kpis || []).find((x) => x.id === kpiId);
      if (!k) continue;
      const o = ((ctx.P && ctx.P.objectives) || []).find((x) => x.id === k.objectiveId) || null;
      if (k.hostType === 'keyResult') { const kr = (doc.keyResults || []).find((r) => r.id === k.hostId); return kr ? { k, doc, o, tag: SSRC.krTag(doc, kr), host: kr.statement || kr.id } : null; }
      if (k.hostType === 'stageGate') { const g = (doc.stageGates || []).find((x) => x.id === k.hostId); return g ? { k, doc, o, tag: SSRC.gateTag(doc, g), host: g.name || g.id } : null; }
      return null;
    }
    return null;
  },
  /* the KPI that reads: a product KPI (portfolio) or a metric of this division's models (SPEC document) */
  reader(C, ctx, kpiId) {
    const pk = ((ctx.P && ctx.P.kpis) || []).find((x) => x.id === kpiId);
    if (pk) return { k: pk, isProd: true, pid: pk.hostId, where: 'product ' + ctx.productName(pk.hostId) };
    const sk = ((ctx.doc && ctx.doc.kpis) || []).find((x) => x.id === kpiId);
    if (!sk) return null;
    const m = ctx.modelById(sk.objectiveId);
    return { k: sk, isProd: false, pid: m ? m.productId : '', where: 'model ' + (m ? m.name : sk.objectiveId) };
  },
  /* may this KPI read objective KPIs? A product KPI, or a model's own metric (not one linked up to another) */
  canRead(k, AK) { return !!k && k.hostType !== 'milestone' && !(k.linkParent != null || (k.groupId && !k.isDefiner)) && !k.refModel && (!AK || RD.linkOf(k, AK).parent == null); },
  /* the objective KPIs this product's own KPIs read already, each with the names of those that read it: C won't add a second */
  readHere(ctx, pid) {
    const out = {};
    (ctx.P.kpis || []).forEach((k) => { if (k.hostId === pid) (k.sources || []).forEach((id) => { (out[id] = out[id] || []).push(k.name); }); });
    return out;
  },
  /* every objective KPI Product spec can read, by objective:
     [{ o, here, div, divId, q, qk, owners, ownText, prodId, prodName, rows: [{ k, kind, tag, host, name, unit, dir, target, bin, hasRead, lastText }] }] */
  objRows(C, ctx, pid) {
    return C.memo('ssrc.rows:' + pid, () => {
      const P = ctx.P, AK = ctx.AK, D = C.D, out = [];
      (P.objectives || []).forEach((o) => {
        if (typeof RD.isCommitted === 'function' && !RD.isCommitted(P, 'objective', o.id)) return;
        const doc = (D.docs || {})['EXEC-' + o.divisionId];
        if (!doc) return;
        const rows = [];
        const add = (k, tag, host) => {
          if (RD.isCopyId(k.id)) return;   // a closed objective's copy: what a product reads follows the work (December 22)
          const unit = RD.kpiUnit(k, AK) || '', dir = RD.kpiDirection(k, AK);
          const bin = (RD.definerOf(k, AK) || k).targetType === 'binary';
          const u = SSRC.newest(C, RD.readingSourceId ? RD.readingSourceId(k, AK) : k.id);
          const cv = RD.effValue(k, AK, ctx.em);   // the value Execution shows (its own statistic, what links to it)
          const e = cv != null ? RD.effValueSource(k, AK, ctx.em) : null;
          const lu = e && e.src ? SSRC.newest(C, e.src) || u : u;
          const val = cv == null ? '' : bin ? (Number(cv) >= 1 ? 'Passed' : 'Not passed') : F.u(F.stat(cv), unit);
          rows.push({ k: k, kind: k.hostType, tag: tag, host: host, name: RD.kpiName(k, AK) || k.name || k.id, unit: unit, dir: dir, target: RD.effTarget(k, AK), bin: bin,
            hasRead: cv != null, lastText: cv == null ? 'No reading yet' : val + (lu ? ', ' + F.dayAuto(SSRC.dayOf(lu.timestamp), D.today) : '') });
        };
        (doc.keyResults || []).filter((r) => r.objectiveId === o.id).forEach((kr) => (doc.kpis || []).filter((k) => k.hostType === 'keyResult' && k.hostId === kr.id).forEach((k) => add(k, SSRC.krTag(doc, kr), kr.statement || kr.id)));
        (doc.stageGates || []).filter((g) => g.objectiveId === o.id).forEach((g) => (doc.kpis || []).filter((k) => k.hostType === 'stageGate' && k.hostId === g.id).forEach((k) => add(k, SSRC.gateTag(doc, g), g.name || g.id)));
        if (!rows.length) return;
        const dv = (P.divisions || []).find((x) => x.id === o.divisionId);
        const prodId = RD.effProduct(o, P) || '', prod = prodId ? (P.products || []).find((x) => x.id === prodId) : null;
        const owners = Array.isArray(o.owner) ? o.owner : o.owner ? [o.owner] : [];
        out.push({ o: o, here: !!pid && prodId === pid, div: dv ? dv.name : '', divId: o.divisionId, q: o.quarter ? F.q(o.quarter) : '', qk: o.quarter || '',
          owners: owners, ownText: F.list(owners.map(F.name)), prodId: prodId, prodName: prod ? prod.name : '', rows: rows });
      });
      return out;
    });
  },
  /* A on a KPI's row: what it reads, and where its value came from ("From SG-A1, Oct 9") */
  rowInfo(C, ctx, k) {
    const ids = (k && k.sources) || [];
    if (!ids.length) return null;
    const found = ids.map((id) => SSRC.where(C, ctx, id)).filter(Boolean), gone = ids.length - found.length;
    if (!found.length) return { badge: { text: 'Reads nothing now', title: (ids.length === 1 ? 'The objective KPI it read is' : 'The objective KPIs it read are') + ' gone from Execution. Change what it reads, or post its readings here.' }, from: '' };
    const e = RD.effValueSource(k, ctx.AK, ctx.em);
    const win = e && !e.own ? found.find((r) => r.k.id === e.via) : null;
    const u = win ? SSRC.newest(C, e.src) : null;
    const one = found.length === 1 ? found[0] : null;
    return {
      badge: { text: one ? 'Reads ' + one.tag + ' of “' + SSRC.clip(one.o ? one.o.statement : '', 28) + '”' : 'Reads ' + F.plural(found.length, 'objective KPI'),
        title: 'Its value comes from ' + F.list(found.map((r) => (RD.kpiName(r.k, ctx.AK) || r.k.id) + ' on ' + r.tag + ' of “' + (r.o ? r.o.statement : r.k.objectiveId) + '”')) +
          (found.length > 1 ? '; the newest reading counts' : '') + '. ' + (found.length > 1 ? 'Their targets stay their own.' : 'Its target there stays its own.') +
          (gone ? ' ' + (gone === 1 ? 'One it read is' : gone + ' it read are') + ' gone from Execution.' : '') },
      from: win ? 'From ' + win.tag + (u ? ', ' + F.dayAuto(SSRC.dayOf(u.timestamp), C.D.today) : '') : ''
    };
  },
  /* B: a product's KPIs that read nothing and have nothing linked to them, each with the objective KPI of the same
     name and unit (this product's objectives first, then the newest reading) */
  suggestions(C, ctx, pid) {
    const P = ctx.P, AK = ctx.AK, groups = SSRC.objRows(C, ctx, pid), out = [];
    (P.kpis || []).filter((k) => k.hostType === 'product' && k.hostId === pid && !(k.sources || []).length && SSRC.canRead(k, AK) && !RD.childrenOf(k.id, AK).length).forEach((k) => {
      const hits = [];
      groups.forEach((g) => g.rows.forEach((r) => { if (SSRC.same(r.name, k.name) && SSRC.fits(r.unit, k.unit)) hits.push({ g: g, r: r, ts: (SSRC.newest(C, r.k.id) || {}).timestamp || 0 }); }));
      if (!hits.length) return;
      hits.sort((a, b) => (b.g.here - a.g.here) || (b.ts - a.ts));
      const h = hits[0];
      out.push({ key: 'sg-' + k.id, kpiId: k.id, srcId: h.r.k.id, name: k.name,
        from: h.r.name + ' on ' + h.r.tag + ' of “' + SSRC.clip(h.g.o.statement, 64) + '”' + (h.g.here ? '' : ' (' + (h.g.prodName || h.g.div) + ')') + ', ' + h.r.lastText,
        readLabel: 'Read ' + h.r.tag + ' for ' + k.name,
        read: () => SSRC.setSources(C, ctx, k.id, [h.r.k.id], '“' + k.name + '” reads ' + h.r.tag + '’s ' + h.r.name + '.') });
    });
    return out;
  },
  /* write a reading KPI's sources: a product KPI through the portfolio, a model's metric in its SPEC document */
  setSources(C, ctx, kpiId, ids, msg) {
    if (!C.guard()) return false;
    const rd = SSRC.reader(C, ctx, kpiId);
    if (!rd) { C.toast('That KPI was deleted.', 'info'); return false; }
    const put = (k) => { if (ids.length) k.sources = ids.slice(); else delete k.sources; };
    if (rd.isProd) return sspecPortfolioWrite(C, ctx, (D) => { const k = (D.portfolio.kpis || []).find((x) => x.id === kpiId); if (!k) return false; put(k); }, msg || 'Saved.');
    return C.mutate((D) => { const doc = D.spec[ctx.docKey], k = doc ? (doc.kpis || []).find((x) => x.id === kpiId) : null; if (!k) return false; put(k); }, { msg: msg || 'Saved.' });
  },
  openPick(C, ctx, kpiId) {
    if (!C.guard()) return;
    const rd = SSRC.reader(C, ctx, kpiId);
    if (!rd) return;
    C.closeMenus();
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    C[fn]('ssrc.pick', { kpiId: kpiId, f: null, open: {} }, { sources: ((rd.k.sources || []).filter((id) => SSRC.where(C, ctx, id))).slice() }, (X, at) => SSRC.openPick(X, at(), kpiId));
  },
  openAdd(C, ctx, pid) {
    if (!C.guard()) return;
    C.closeMenus();
    C.openSheet('ssrc.add', { pid: pid, f: null, open: {} }, { picks: [], tg: {} });
  },
  /* "KR1’s Cell voltage at 2 A/cm² of “Qualify …”" for an editor's Reads line */
  readsText(C, ctx, k) {
    const found = ((k && k.sources) || []).map((id) => SSRC.where(C, ctx, id)).filter(Boolean);
    if (!found.length) return 'Nothing yet. Its value comes from its own readings and the KPIs linked to it.';
    return F.cap(F.list(found.map((r) => r.tag + '’s ' + (RD.kpiName(r.k, ctx.AK) || r.k.id) + ' of “' + SSRC.clip(r.o ? r.o.statement : '', 64) + '”'))) + (found.length > 1 ? '. The newest reading counts.' : '.');
  },
  /* the quarter today falls in, as "2026Q4" */
  qNow(C) { const t = new Date(Date.UTC(2020, 0, 1) + (C.D.today || 0) * 86400000); return t.getUTCFullYear() + 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1); },
  /* the filters a sheet opens with: the product's division, this quarter and later, and in A this product */
  fDefaults(ctx, pid, here) {
    const pr = ((ctx.P && ctx.P.products) || []).find((x) => x.id === pid);
    return { q: '', qtr: 'from', div: pr ? pr.divisionId : 'all', prod: here && pid ? pid : '', own: '', unit: '', kr: true, sg: true, rd: false, only: false };
  },
  /* the filter bar and the folding list of objectives, shared by A and C. Objective filters: quarter, division,
     product (classed to it or one of its models), owner. KPI filters: unit, key results, stage-gates, with readings,
     and the search (KPI, key result, gate, tag or objective). Ticks stay whatever the filters show; Ticked only lists
     them all. */
  groupsVM(C, ctx, sh, pid, rowFn, opts) {
    const P = ctx.P, all = SSRC.objRows(C, ctx, pid), def = SSRC.fDefaults(ctx, pid, opts.here), ticked = opts.ticked || [];
    const data = sh.data || {}, f = Object.assign({}, def, data.f || {}), openMap = data.open || {};
    const setF = (patch) => C.setSheetData({ f: Object.assign({}, (C.sheet().data || {}).f || {}, patch) });
    const qNow = SSRC.qNow(C), q = String(f.q || '').trim().toLowerCase(), val = (e) => (e && e.target ? e.target.value : '');
    const okQtr = (g) => f.qtr === 'all' || (f.qtr === 'from' ? String(g.qk) >= qNow : g.qk === f.qtr);
    const okDiv = (g) => f.div === 'all' || g.divId === f.div;
    const okProd = (g) => !f.prod || (f.prod === 'none' ? !g.prodId : g.prodId === f.prod);
    const okOwn = (g) => !f.own || g.owners.indexOf(f.own) >= 0;
    const okQ = (g, r) => !q || [r.name, r.host, r.tag, g.o.statement].some((t) => String(t || '').toLowerCase().indexOf(q) >= 0);
    /* the rows of g that pass every filter but `skip` (for the counts beside each choice) */
    const rowsOf = (g, skip) => {
      if ((skip !== 'qtr' && !okQtr(g)) || (skip !== 'div' && !okDiv(g)) || (skip !== 'prod' && !okProd(g)) || (skip !== 'own' && !okOwn(g))) return [];
      return g.rows.filter((r) => (r.kind === 'keyResult' ? f.kr : f.sg) && (!f.rd || r.hasRead) && (skip === 'unit' || !f.unit || SSRC.same(r.unit, f.unit)) && okQ(g, r));
    };
    const isOn = (r) => ticked.indexOf(r.k.id) >= 0;
    const vis = (f.only ? all.map((g) => ({ g: g, rows: g.rows.filter(isOn) })) : all.map((g) => ({ g: g, rows: rowsOf(g) }))).filter((x) => x.rows.length);
    /* this quarter first, then the coming ones, then the past, newest first; this product's objectives first within a quarter */
    const qRank = (qk) => (qk === qNow ? 0 : qk > qNow ? 1 : 2);
    vis.sort((a, b) => (qRank(a.g.qk) - qRank(b.g.qk)) || (qRank(a.g.qk) === 2 ? String(b.g.qk).localeCompare(a.g.qk) : String(a.g.qk).localeCompare(b.g.qk))
      || (b.g.here - a.g.here) || String(a.g.divId).localeCompare(b.g.divId) || ((a.g.o.order || 0) - (b.g.o.order || 0)));
    /* the choices: products and owners count objectives, units count KPIs, each under the other filters; a choice with
       nothing under them is left out, unless it is the one picked */
    const nObjBy = (skip, test) => all.filter((g) => test(g) && rowsOf(g, skip).length).length;
    const keep = (xs, cur, nameOf, nOf) => {
      if (cur && !xs.some((x) => x.v === cur)) xs = xs.concat([{ v: cur, n: nOf(cur), name: nameOf(cur) }]);   // the one picked stays a choice
      return xs.filter((x) => x.n > 0 || x.v === cur).map((x) => ({ v: x.v, label: x.name + ' (' + x.n + ')' }));
    };
    const prodName = (v) => (v === 'none' ? 'No product' : ((P.products || []).find((p) => p.id === v) || {}).name || v);
    const divs = (P.divisions || []).filter((x) => all.some((g) => g.divId === x.id)).sort((a, b) => (a.order || 0) - (b.order || 0));
    const inDiv = (g) => f.div === 'all' || g.divId === f.div;
    const quarters = Array.from(new Set(all.map((g) => g.qk).filter(Boolean))).sort();
    const prods = (P.products || []).filter((p) => all.some((g) => inDiv(g) && g.prodId === p.id));
    const owners = Array.from(new Set([].concat(...all.filter(inDiv).map((g) => g.owners)))).sort((a, b) => F.name(a).localeCompare(F.name(b)));
    const units = Array.from(new Set([].concat(...all.filter((g) => okQtr(g) && okDiv(g) && okProd(g) && okOwn(g)).map((g) => g.rows.map((r) => r.unit))).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    const nUnit = (u) => all.reduce((n, g) => n + rowsOf(g, 'unit').filter((r) => SSRC.same(r.unit, u)).length, 0);
    const sels = [
      { key: 'qtr', label: 'Quarter', v: f.qtr, on: (e) => setF({ qtr: val(e) }),
        opts: [{ v: 'from', label: F.q(qNow) + ' and later' }, { v: 'all', label: 'All quarters' }].concat(quarters.map((x) => ({ v: x, label: F.q(x) }))) },
      { key: 'div', label: 'Division', v: f.div,
        on: (e) => { const v = val(e), p = (P.products || []).find((x) => x.id === f.prod); setF({ div: v, prod: !p || v === 'all' || p.divisionId === v ? f.prod : '', own: '' }); },
        opts: divs.map((x) => ({ v: x.id, label: x.name })).concat([{ v: 'all', label: 'All divisions' }]) },
      { key: 'prod', label: 'Product', v: f.prod, on: (e) => setF({ prod: val(e) }),
        opts: [{ v: '', label: 'All products' }].concat(keep(prods.map((p) => ({ v: p.id, n: nObjBy('prod', (g) => g.prodId === p.id), name: p.name })).concat(
          all.some((g) => inDiv(g) && !g.prodId) ? [{ v: 'none', n: nObjBy('prod', (g) => !g.prodId), name: 'No product' }] : []), f.prod, prodName,
          (v) => nObjBy('prod', (g) => (v === 'none' ? !g.prodId : g.prodId === v)))) },
      { key: 'own', label: 'Owner', v: f.own, on: (e) => setF({ own: val(e) }),
        opts: [{ v: '', label: 'Anyone' }].concat(keep(owners.map((em) => ({ v: em, n: nObjBy('own', (g) => g.owners.indexOf(em) >= 0), name: F.name(em) })), f.own, F.name, (v) => nObjBy('own', (g) => g.owners.indexOf(v) >= 0))) },
      { key: 'unit', label: 'Unit', v: f.unit, on: (e) => setF({ unit: val(e) }),
        opts: [{ v: '', label: 'Any unit' }].concat(keep(units.map((u) => ({ v: u, n: nUnit(u), name: u })), f.unit, (v) => v, nUnit)) }
    ];
    const chip = (key, label) => ({ key: key, label: label, pressed: !!f[key], cls: 'chip' + (f[key] ? ' on' : ''), pick: () => setF({ [key]: !f[key] }) });
    const nTick = ticked.length;
    const shownTicks = vis.reduce((n, x) => n + x.rows.filter(isOn).length, 0);
    const openOf = (key, hasTick) => (openMap[key] !== undefined ? !!openMap[key] : (f.only || !!q || hasTick || vis.length <= 3));
    const groups = vis.map((x) => {
      const g = x.g, key = 'g-' + g.o.id, nt = g.rows.filter(isOn).length, open = openOf(key, nt > 0);
      return { key: key, head: g.o.statement, sub: [g.div, g.q, g.ownText, g.prodName || 'No product'].filter(Boolean).join(', '),
        open: open, chev: 'ssrc-chev' + (open ? ' open' : ''), toggle: () => C.setSheetData({ open: Object.assign({}, (C.sheet().data || {}).open || {}, { [key]: !open }) }),
        count: x.rows.length === g.rows.length || f.only ? F.plural(g.rows.length, 'KPI') : x.rows.length + ' of ' + g.rows.length + ' KPIs',
        hasTick: nt > 0, tickText: nt + ' ticked', rows: x.rows.map((r) => rowFn(r, g)) };
    });
    const changed = ['q', 'qtr', 'div', 'prod', 'own', 'unit', 'kr', 'sg', 'rd'].some((k) => f[k] !== def[k]);
    const allOpen = groups.length > 0 && groups.every((x) => x.open);
    return {
      f: {
        q: f.q, onQ: (e) => setF({ q: val(e) }), sels: sels,
        chips: [chip('kr', 'Key results'), chip('sg', 'Stage-gates'), chip('rd', 'With readings')],
        only: { label: 'Ticked only' + (nTick ? ' (' + nTick + ')' : ''), pressed: !!f.only, cls: 'chip' + (f.only ? ' on' : ''), pick: () => setF({ only: !f.only }), dis: !nTick && !f.only },
        summary: f.only ? F.plural(nTick, 'ticked KPI') + ' in ' + F.plural(vis.length, 'objective') : vis.length + ' of ' + all.length + ' objectives, ' + F.plural(vis.reduce((n, x) => n + x.rows.length, 0), 'KPI'),
        canReset: changed && !f.only, reset: () => C.setSheetData({ f: Object.assign({}, def), open: {} }),
        tickNote: (nTick - shownTicks) + ' ticked not shown', hasTickNote: !!(nTick && !f.only && shownTicks < nTick),
        canFold: groups.length > 1, foldLabel: allOpen ? 'Fold all' : 'Open all',
        fold: () => { const m = {}; groups.forEach((x) => { m[x.key] = !allOpen; }); C.setSheetData({ open: m }); }
      },
      groups: groups, hasGroups: groups.length > 0, none: !groups.length,
      noneText: f.only ? 'Nothing ticked yet.' : 'No objective KPI matches these filters.'
    };
  },
  /* A: Read from objective KPIs… for one product KPI or model metric */
  pickVM(C, ctx, sh) {
    const d = sh.d || {}, rd = SSRC.reader(C, ctx, sh.data.kpiId);
    if (!rd) return { gone: true, live: false, title: 'Read from objective KPIs', sub: '', goneText: 'This KPI was deleted.', save: () => C.closeSheet(), saveLabel: 'Close', rule: '' };
    const k = rd.k, AK = ctx.AK, pid = rd.pid, cur = d.sources || [];
    const unit = RD.kpiUnit(k, AK) || '', name = RD.kpiName(k, AK) || k.name || k.id;
    const bin = (RD.definerOf(k, AK) || k).targetType === 'binary', t = RD.effTarget(k, AK), dir = RD.kpiDirection(k, AK);
    const tgt = bin ? 'pass or fail' : t == null ? 'no target yet' : dir === 'range' && typeof t === 'object' ? 'in range ' + F.u(t.lo, '') + '–' + F.u(t.hi, unit) : (dir === 'down' ? '≤ ' : '≥ ') + F.u(t, unit);
    const row = (r) => {
      const on = cur.indexOf(r.k.id) >= 0, other = on && r.unit && unit && !SSRC.same(r.unit, unit), q = other ? RD.portal.factor(r.unit, unit) : null, warn = !other || q === 1 ? '' : 'In ' + r.unit + (q == null ? ', not ' + unit : ', read here in ' + unit);
      return { key: 'r-' + r.k.id, tag: r.tag, host: SSRC.clip(r.host, 58), name: r.name, last: r.lastText, on: on, warn: warn, hasWarn: !!warn, warnCls: 'tag' + (q == null ? ' ssrc-warn' : ''), cls: 'ssrc-row' + (on ? ' on' : ''),
        aria: r.name + ', ' + r.tag,
        toggle: (e) => { const want = !!(e && e.target ? e.target.checked : !on); const now = (C.draft().sources || []).filter((x) => x !== r.k.id); if (want) now.push(r.k.id); C.setDraft({ sources: now }); } };
    };
    const sugg = [];
    SSRC.objRows(C, ctx, pid).forEach((g) => g.rows.forEach((r) => { if (SSRC.same(r.name, name) && SSRC.fits(r.unit, unit)) sugg.push(Object.assign(row(r), { key: 's-' + r.k.id, head: g.o.statement })); }));
    const own = ((rd.isProd ? ctx.P.kpiUpdates : ctx.doc.kpiUpdates) || []).filter((u) => u.kpiId === k.id).length;
    const kids = RD.childrenOf(k.id, AK).length;
    const notes = [];
    if (own) notes.push('“' + name + '” has ' + F.plural(own, 'reading') + ' of its own, posted here in Product spec. A KPI’s own readings outrank what it reads.');
    if (kids) notes.push(F.plural(kids, 'KPI') + ' in Execution ' + (kids === 1 ? 'links' : 'link') + ' to it as well; with what it reads, the newest reading counts.');
    const n = cur.length, saved = k.sources || [];
    return Object.assign({
      gone: false, live: true, goneText: '',
      saveOff: saved.length === n && saved.every((x) => cur.indexOf(x) >= 0),   // nothing to change: what it reads now is what is ticked
      title: 'Read from objective KPIs', sub: '“' + name + '”, ' + rd.where + ', ' + tgt,
      lead: '“' + name + '” reads its value from the objective KPIs you tick: each one’s value and sample as Execution shows it, scored against this target. They keep their own targets and nothing changes in Execution.',
      notes: notes.map((x, i) => ({ key: 'n' + i, text: x })), hasNotes: notes.length > 0,
      sugg: sugg, hasSugg: sugg.length > 0, suggHead: 'Same name and unit',
      rule: n > 1 ? 'With ' + n + ' ticked, the newest reading counts.' : 'Tick more than one and the newest reading counts.',
      saveLabel: n ? 'Read from ' + F.plural(n, 'objective KPI') : 'Read from none', n: n,
      save: () => {
        const ids = (C.draft().sources || []).slice();
        const msg = ids.length ? '“' + name + '” reads ' + F.plural(ids.length, 'objective KPI') + '.' : '“' + name + '” reads nothing now.';
        if (SSRC.setSources(C, ctx, k.id, ids, msg)) C.closeSheet();
      }
    }, SSRC.groupsVM(C, ctx, sh, pid, row, { here: true, ticked: cur }));
  },
  /* C: Add from objectives… — each ticked objective KPI becomes a product KPI of this product that reads it */
  addVM(C, ctx, sh) {
    const P = ctx.P, AK = ctx.AK, d = sh.d || {}, pid = sh.data.pid, prod = (P.products || []).find((x) => x.id === pid);
    const here = SSRC.readHere(ctx, pid), picks = (d.picks || []).filter((id) => !here[id]), tg = d.tg || {};   // one read already is not added again
    const tgtText = (r) => (r.target == null || typeof r.target === 'object' ? '' : String(r.target));
    const row = (r) => {
      const by = here[r.k.id], on = picks.indexOf(r.k.id) >= 0, range = r.dir === 'range';
      return { key: 'a-' + r.k.id, tag: r.tag, host: SSRC.clip(r.host, 58), name: r.name, last: r.lastText, on: on, cls: 'ssrc-row' + (on ? ' on' : '') + (by ? ' has' : ''),
        has: !!by, hasText: by ? 'Already read by ' + F.list(by.map((x) => '“' + x + '”')) : '',
        aria: r.name + ', ' + r.tag,
        showTgt: on && !r.bin && !range, fixedTgt: on && (r.bin || range), fixedText: r.bin ? 'Pass or fail' : range && r.target ? 'In range ' + F.u(r.target.lo, '') + '–' + F.u(r.target.hi, r.unit) : 'In range',
        dirWord: r.dir === 'down' ? 'At most' : 'At least', unit: r.unit, tgt: tg[r.k.id] != null ? tg[r.k.id] : tgtText(r),
        tgtLabel: 'Product target for ' + r.name, onTgt: (e) => C.setDraftPath('tg.' + r.k.id, e && e.target ? e.target.value : ''),
        toggle: (e) => { const want = !!(e && e.target ? e.target.checked : !on); const now = (C.draft().picks || []).filter((x) => x !== r.k.id); if (want) now.push(r.k.id); C.setDraft({ picks: now }); } };
    };
    const n = picks.length;
    return Object.assign({
      title: 'Add product KPIs from objective KPIs', sub: 'Product ' + (prod ? prod.name : pid),
      lead: 'Each KPI you tick becomes a product KPI of ' + (prod ? prod.name : 'this product') + ' with its name, unit and direction, reading its value from now on. Type the product’s own target; the objective KPI keeps its own.',
      saveLabel: n ? 'Add ' + F.plural(n, 'product KPI') : 'Add product KPIs', canSave: n > 0,
      save: () => SSRC.saveAdd(C, ctx, pid)
    }, SSRC.groupsVM(C, ctx, sh, pid, row, { here: false, ticked: picks }));
  },
  saveAdd(C, ctx, pid) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'ssrc.add') return;
    const d = sh.d || {}, here = SSRC.readHere(ctx, pid), picks = (d.picks || []).filter((id) => !here[id]), tg = d.tg || {};
    if (!picks.length) return;
    if (!C.guard()) return;
    const rows = picks.map((id) => { let r = null; SSRC.objRows(C, ctx, pid).forEach((g) => g.rows.forEach((x) => { if (x.k.id === id) r = x; })); return r; });
    if (rows.some((r) => !r)) { C.sheetErr('An objective KPI you ticked is gone. Untick it and try again.'); return; }
    const made = [];
    for (const r of rows) {
      if (r.bin || r.dir === 'range') { made.push({ r: r, target: r.bin ? null : r.target }); continue; }
      const raw = tg[r.k.id] != null ? tg[r.k.id] : (r.target == null || typeof r.target === 'object' ? '' : String(r.target));
      const s = String(raw).trim().replace(',', '.');
      if (s !== '' && !isFinite(Number(s))) { C.sheetErr('Use a number for the target of ' + r.name + ', like 1.8.'); return; }
      made.push({ r: r, target: s === '' ? null : Number(s) });
    }
    const n = made.length;
    const ok = sspecPortfolioWrite(C, ctx, (D) => {
      const PP = D.portfolio;
      PP.kpis = PP.kpis || [];
      made.forEach((x) => {
        const id = RD.allocId('kpi', pid, sspecAllK(D, ctx.docKey).map((k) => k.id));
        const r = x.r, rec = { id: id, objectiveId: null, hostType: 'product', hostId: pid, linkParent: null, name: r.name, targetType: r.bin ? 'binary' : 'demonstration' };
        if (r.bin) { rec.direction = null; rec.target = null; rec.unit = null; }
        else { rec.direction = r.dir === 'down' ? 'down' : r.dir === 'range' ? 'range' : 'up'; rec.target = x.target == null ? null : typeof x.target === 'object' ? { lo: x.target.lo, hi: x.target.hi } : x.target; rec.unit = r.unit || null; }
        rec.sources = [r.k.id];
        PP.kpis.push(rec);
      });
    }, F.plural(n, 'product KPI') + ' added, each reading its objective KPI.');
    if (ok) C.closeSheet();
  }
};

MODS.ssrc = {
  state: {},
  wide: ['ssrc.pick', 'ssrc.add'],
  vm(C, ctx) {
    const s = C.sheet(), kind = s && s.kind;
    return {
      pick: kind === 'ssrc.pick' ? SSRC.pickVM(C, ctx, s) : null,
      add: kind === 'ssrc.add' ? SSRC.addVM(C, ctx, s) : null
    };
  }
};
SAFE.edit('ssrc.pick', { sources: ['what it reads', () => null] });   // what someone else changes while it's open (kit/safe.js)

/* ============================================================================
   KPI module (X-kpi). KPI tables, readings and batches, provenance, KPI
   targets, linking across levels, Connect data (analysis-portal import),
   the Overview's "Latest readings", and KPI search.

   PUBLIC API (other modules call these; names and signatures are stable)
   -----------------------------------------------------------------------
   KPI.table(C, ctx, host, opts) -> view model for one KPI table. Render it with the include directive
       "@include mods/kpi/part-table.html KT=path.to.vm" (in an HTML comment; see CONTRACT.md).
       Loop names used inside the partial: kpi_r, kpi_b, kpi_m, kpi_d, kpi_p (avoid them around the include).
     host = { type: 'keyResult' | 'stageGate' | 'task' | 'initiative' | 'milestone', id }
     opts = {
       key?        string   unique key when the same host's table shows twice at once (default type:id)
       canAdd?     bool     show "Add KPI / Add target" and "Link a metric" (default: editable host and not read-only)
       readOnly?   bool     values only: no posting, no row menu, no add (initiative / milestone tables default to this)
       connect?    bool     also show "Connect data" in the footer (Execution only; default false)
       addLabel?, linkLabel?, emptyText?   wording overrides
       objScope?   string|null  objective the rows belong to (default ctx.objId; null for initiative / milestone hosts)
       pending?    [target]  draft gate targets while a gate is being added: host.id must be '__pending__'
       onPending?  fn(list)  called with the new draft list after add / edit / remove (e.g. (l) => C.setDraft({ targets: l }))
     }
     returns { key, rows, has, empty, emptyText, canAdd, add, addLabel, canLink, link, linkLabel, hasFoot,
               count, met, partialCount, summary ("2 of 3 on target, 1 partial" / "1 of 2 met"), hasHl, ... }
   KPI.post(C, ctx, kpi, key) -> one KPI's reading controls for rows another module draws (the Overview's
       review table): { btn, text, aria, title, expanded, cls, click, canPost, editing, ed, drawer, cur }, the
       table row's own value button, inline editor and readings drawer on the same state, keyed by `key` + the
       KPI. Draw the editor with "@include mods/kpi/part-post.html KE=path.to.ed" and the drawer with
       "@include mods/kpi/part-drawer.html KD=path.to.drawer" (the KPI table draws both the same way).
   KPI.openTarget(C, ctx, host, kpiId, opts?)   target sheet ('kpi.target'); new KPI when kpiId is falsy.
       Pushes onto the sheet stack when another sheet is open (so a gate or KR editor keeps its typing).
       opts.onSave(target)  draft mode (host.id '__pending__'): the sheet closes, then onSave gets the target
                            { name, targetType, direction, target, rangeSpec?, unit, statistic?, readCount?, readsFrom? }
       opts.value           the draft target being edited (draft mode)
   KPI.openEdit(C, ctx, kpiId)      the right editor for a KPI: target sheet, or the override sheet for a linked KPI
   KPI.openLink(C, ctx, host)       "Link a metric" sheet ('kpi.link'); use after "save, then link" flows
   KPI.openOverride(C, ctx, kpiId)  override sheet for a linked KPI ('kpi.override')
   KPI.openConnect(C, ctx, opts)    Connect data sheet ('kpi.connect', Execution only). opts:
       host        { type: 'keyResult' | 'stageGate' | 'task', id }   import into that host's KPIs, or
       keyReads    [{ id, name, unit, source_kpi_gid? }]             an experiment's key reads ("record" mode)
       getExperiment(D) -> the experiment object (its key_read_readings hold unlinked imports)
       title?, label?   sheet title ("Connect data: fill key reads") and context pill ("key reads")
       applyLocal(D, { removals, imports, batch, linkedAdded }) -> { added, removed, skipped }
                   runs inside the same C.mutate for UNLINKED key reads: removals = connected rows to drop
                   ({ krId, src, value, _localIdx }), imports = { keyReadId: [pick] } (value already scaled; pick has
                   sample, key, analysis, step, cond, job_id, bin_id, script, timestamp, scale?, value_raw?)
       afterApply(C, result)  after saving (result = { added, removed, skipped })
       Linked key reads are written here as kpiUpdates on their KPI (one batch per import), exactly as today.
   KPI.openAll(C, ctx, kpiId?)      "Readings" sheet: every KPI table of the objective (kpiId is highlighted)
   KPI.del(C, ctx, kpiId)           confirm, then delete a KPI and its readings (refused for a definer with members)
   KPI.unlink(C, ctx, kpiId)        detach a linked KPI, keeping what it showed
   KPI.commitPending(doc, objId, gateId, list)   inside a C.mutate: turn draft gate targets into KPIs on a new gate
   KPI.removeHost(doc, hostType, hostId)         inside a C.mutate: delete a host's KPIs and their readings
   KPI.pool(C, ctx)                 resolution pool: this doc's KPIs + portfolio KPIs + in-scope spec targets (as today)
   KPI.parts(C, ctx, k)             RD.kpiScoreParts(k, pool, ctx.em)
   KPI.describe(C, ctx, k)          { name, crit, current, unit, score, partial } for compact views
   KPI.summary(C, ctx, host)        { count, met, partialCount, text }
   KPI.hostLabel(C, ctx, k)         "key result “…”", "gate “…”", "initiative …", "model … spec", …
   MODS.kpi.search(C, ctx, q)       KPIs by name
   Pulled KPIs (k.pull, October 19; mods/pull): rowVM hands their rows to PULL.row (the value is a dropdown of what
   was pulled, a leader's menu edits or deletes); openEdit / openTarget open PULL's sheet; the target sheet offers
   "Pulled from other work" to leaders (tg.pulledSeg). They take no readings, lend no sample and are no link target.
   ========================================================================== */
const KPI = (function () {
  const STAT_OPTS = [['average', 'Average'], ['median', 'Median'], ['stddev', 'Standard deviation'], ['cv', 'Coefficient of variation (CV)'], ['range', 'Range'], ['max', 'Max'], ['min', 'Min']];
  const STAT_WORD = { average: 'Average', median: 'Median', stddev: 'Std dev', cv: 'CV', range: 'Range', max: 'Max', min: 'Min' };
  const LINK_DEFAULTS = {
    'product>keyResult': 'contribute', 'product>stageGate': 'contribute', 'product>task': 'contribute', 'product>initiative': 'direct',
    'model>keyResult': 'contribute', 'model>stageGate': 'contribute', 'model>task': 'contribute', 'model>initiative': 'direct'
  };
  const REL_HINT = {
    contribute: 'Contribute rolls this reading up into the target metric.',
    direct: 'Direct mirrors the target metric: the target is always inherited and the reading rolls up.',
    specification: 'Specification measures against the target metric without rolling the reading up.'
  };

  /* ------------------------------------------------------------ formatting */
  function fmtNum(v) {
    if (v == null || v === '') return '—';
    const x = Number(v);
    if (!isFinite(x)) return String(v);
    const a = Math.abs(x);
    if (a !== 0 && (a < 0.0001 || a >= 1e12)) return String(x);        // keep tiny / huge values exact
    return x.toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  /* a statistic is shown to three decimals, a small one to three figures (F.stat); a single reading as entered */
  function fmtVal(v, isStat) {
    if (v == null || v === '') return '—';
    const x = Number(v);
    if (!isFinite(x)) return String(v);
    return fmtNum(isStat ? F.stat(x) : x);
  }
  function withUnit(s, unit) {
    if (!unit || s === '—' || s === '') return s;
    return /^(%|°)/.test(unit) ? s + unit : s + ' ' + unit;
  }
  function critText(dir, tgt, unit, isBin) {
    if (isBin) return 'Pass';
    if (tgt == null) return 'No target yet';
    if (typeof tgt === 'object') return fmtNum(tgt.lo) + ' to ' + withUnit(fmtNum(tgt.hi), unit);
    const v = withUnit(fmtNum(tgt), unit);
    return dir === 'up' ? '≥ ' + v : dir === 'down' ? '≤ ' + v : v;
  }
  function dirWord(dir) { return dir === 'up' ? 'increase' : dir === 'down' ? 'decrease' : dir === 'range' ? 'range' : 'no direction'; }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function isoDay(iso) { const t = Date.parse(iso || ''); return isFinite(t) ? F.dayY(F.dayOfMs(t)) : '—'; }
  function isoStamp(iso) { const t = Date.parse(iso || ''); return isFinite(t) ? F.dayY(F.dayOfMs(t)) + ', ' + F.time(t) : '—'; }
  /* compact value for imported readings (exponent for very small / large), as today's __erFmt */
  function compact(v) {
    if (v == null) return '—';
    const n = Number(v);
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    const s = (a !== 0 && (a < 0.001 || a >= 100000)) ? n.toExponential(2) : n.toFixed(a < 1 ? 4 : 3);
    return String(parseFloat(s));
  }
  function condText(c) {
    const p = [];
    c = c || {};
    if (c.T_C != null) p.push(c.T_C + ' °C');
    if (c.RH_pct != null) p.push(c.RH_pct + '% RH');
    if (c.P_value != null) p.push(c.P_value + ' ' + (c.P_unit || ''));
    if (c.step) p.push('step ' + c.step);
    return p.join(', ');
  }

  /* ------------------------------------------------------ data and scope */
  function docOf(C, ctx) { return (ctx && ctx.docKey && C.D.docs[ctx.docKey]) || (ctx && ctx.doc) || { kpis: [], kpiUpdates: [] }; }
  function pf(C) { return C.D.portfolio || {}; }
  function modelById(P, id) { return id ? (P.models || []).find((m) => m.id === id) || null : null; }
  function productById(P, id) { return id ? (P.products || []).find((p) => p.id === id) || null : null; }
  function objById(P, id) { return id ? (P.objectives || []).find((o) => o.id === id) || null : null; }
  function ancestorModels(P, mid) {
    const comp = P.composition || [], out = {}, stack = [mid];
    while (stack.length) {
      const ps = RD.compositionParents(stack.pop(), comp);
      for (let i = 0; i < ps.length; i++) if (!out[ps[i]]) { out[ps[i]] = 1; stack.push(ps[i]); }
    }
    return Object.keys(out);
  }
  /* the products / models this division's objectives are classified to, plus their sub- and super-products (as today) */
  function targetsInScope(C, ctx) {
    const P = pf(C);
    const base = RD.classifiedTargets(P, P.composition || [], ctx.divId);
    const models = new Set(base.models), products = new Set(base.products);
    base.models.forEach((mid) => ancestorModels(P, mid).forEach((a) => {
      models.add(a);
      const m = modelById(P, a);
      if (m && m.productId) products.add(m.productId);
    }));
    return { products: Array.from(products), models: Array.from(models) };
  }
  function divOfProduct(P, pid) { const p = productById(P, pid); return p ? p.divisionId : null; }
  function divOfModel(P, mid) { const m = modelById(P, mid); return m ? divOfProduct(P, m.productId) : null; }
  /* SPEC-<div> documents that hold this division's link targets (today they are fetched from the broker) */
  function refKpis(C, ctx, t) {
    const P = pf(C), divs = new Set();
    t.products.forEach((p) => { const d = divOfProduct(P, p); if (d) divs.add(d); });
    t.models.forEach((m) => { const d = divOfModel(P, m); if (d) divs.add(d); });
    let out = [];
    divs.forEach((d) => { const doc = (C.D.spec || {})['SPEC-' + d]; if (doc && doc.kpis) out = out.concat(doc.kpis); });
    return out;
  }
  function linkTargetKpis(C, ctx) {
    const t = targetsInScope(C, ctx);
    const ref = refKpis(C, ctx, t);
    const base = RD.targetKpisInScope(t, ref);
    const seen = new Set(base.map((k) => k.id));
    const ms = new Set(t.models);
    /* the components' KPIs, and (December 4) the models' specification KPIs that themselves link to a product KPI:
       a key result or a gate may link to them, and its readings go on up to the product */
    return base.concat(ref.filter((k) => k && (k.hostType === 'component' || k.hostType === 'keyResult') && ms.has(k.objectiveId) && !seen.has(k.id)));
  }
  /* resolution pool: this division's KPIs + the portfolio's KPIs + in-scope product / model targets (allKpisPool) */
  function buildPool(C, ctx) {
    const doc = docOf(C, ctx), P = pf(C);
    const pool = (P.kpis && P.kpis.length) ? (doc.kpis || []).concat(P.kpis) : (doc.kpis || []).slice();
    const have = new Set(pool.map((k) => k.id));
    linkTargetKpis(C, ctx).forEach((k) => { if (!have.has(k.id)) { have.add(k.id); pool.push(k); } });
    return pool;
  }
  /* render-time pool, per document and division (My Projects draws objectives of several divisions in one render),
     kept while the data is unchanged (C.keep, December 9): the engine memo knows a KPI's score by this list, so the
     next drawing finds it. Handlers always call buildPool: a change makes a new data stamp anyway. */
  function pool(C, ctx) {
    const key = 'kpi.pool:' + ((ctx && ctx.docKey) || '') + ':' + ((ctx && ctx.divId) || '');
    return typeof C.keep === 'function' ? C.keep(key, () => buildPool(C, ctx)) : C.memo(key, () => buildPool(C, ctx));
  }

  function isMember(k) { return (!!k.groupId && !k.isDefiner) || (k.linkParent != null); }
  function ownReadings(doc, kpiId) { return (doc.kpiUpdates || []).filter((u) => u.kpiId === kpiId); }
  function krsOf(doc, objId) { return (doc.keyResults || []).filter((r) => r.objectiveId === objId); }
  function sortByDue(list) {
    return list.slice().sort((a, b) => {
      const pa = a.plannedDate == null ? Infinity : a.plannedDate, pb = b.plannedDate == null ? Infinity : b.plannedDate;
      return (pa - pb) || String(a.name || '').localeCompare(String(b.name || '')) || String(a.id).localeCompare(String(b.id));
    });
  }
  function setsOf(doc, objId) {
    return (doc.stageGateSets || []).filter((s) => s.objectiveId === objId).slice()
      .sort((a, b) => ((a.order || 0) - (b.order || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
  }
  /* "SG-A1": workstream letter + position by due date (the gate tab's numbering, used everywhere here) */
  function gateLabel(doc, g) {
    if (!g) return '';
    const peers = sortByDue((doc.stageGates || []).filter((x) => x.objectiveId === g.objectiveId && x.setId === g.setId));
    const n = peers.findIndex((x) => x.id === g.id) + 1;
    if (n < 1) return String(g.id);
    const si = setsOf(doc, g.objectiveId).findIndex((s) => s.id === g.setId);
    return 'SG-' + (si >= 0 ? String.fromCharCode(65 + si) : '') + n;
  }
  /* the same label the Key results tab shows: KR<position>, or KR-M<n> for milestone key results */
  function krLabel(doc, kr) {
    const list = krsOf(doc, kr.objectiveId);
    const i = list.findIndex((x) => x.id === kr.id);
    if (i >= 0 && kr.trackingType === 'milestone') return 'KR-M' + list.slice(0, i + 1).filter((x) => x.trackingType === 'milestone').length;
    return 'KR' + (i >= 0 ? i + 1 : '');
  }
  function componentLabel(C, k) {
    const P = pf(C);
    let nm = null;
    Object.keys(C.D.spec || {}).forEach((id) => {
      const sgs = (C.D.spec[id] || {}).stageGates || [];
      const c = sgs.find((g) => g.id === k.hostId);
      if (c && nm == null) nm = c.name || c.id;
    });
    const m = modelById(P, k.objectiveId);
    if (nm != null) return nm + (m ? ', ' + m.name : '');
    return m ? m.name : (k.objectiveId || k.hostId || '');
  }
  function hostLabel(C, ctx, k) {
    if (!k) return '';
    const P = pf(C), doc = docOf(C, ctx);
    const nm = (arr, id, f) => { const x = (arr || []).find((r) => r.id === id); return x ? (x[f] || x.id) : id; };
    if (k.hostType === 'product') { const p = productById(P, k.hostId); return 'product ' + (p ? p.name : k.hostId); }
    if (k.hostType === 'model') { const m = modelById(P, k.hostId); return 'model ' + (m ? m.name : k.hostId); }
    if (k.hostType === 'keyResult' && modelById(P, k.objectiveId)) return 'model ' + modelById(P, k.objectiveId).name + ' spec';
    if (k.hostType === 'initiative') return 'initiative ' + nm(P.initiatives, k.hostId, 'name');
    if (k.hostType === 'milestone') return 'milestone ' + nm(P.milestones, k.hostId, 'name');
    if (k.hostType === 'keyResult') return 'key result “' + clip(nm(doc.keyResults, k.hostId, 'statement'), 60) + '”';
    if (k.hostType === 'stageGate') return 'gate “' + nm(doc.stageGates, k.hostId, 'name') + '”';
    if (k.hostType === 'component') return 'component ' + componentLabel(C, k);
    return 'task “' + nm(doc.tasks, k.hostId, 'name') + '”';
  }
  /* the host a table belongs to, for sheet subtitles */
  function hostTitle(C, ctx, host) {
    const doc = docOf(C, ctx), P = pf(C);
    if (!host) return '';
    if (host.title) return host.title;   // a gate in Revise plan's draft names itself (December 21)
    if (host.id === '__pending__') return 'New stage-gate';
    if (host.type === 'keyResult') { const kr = (doc.keyResults || []).find((x) => x.id === host.id); return kr ? krLabel(doc, kr) + ', ' + clip(kr.statement || kr.id, 80) : host.id; }
    if (host.type === 'stageGate') { const g = (doc.stageGates || []).find((x) => x.id === host.id); return g ? gateLabel(doc, g) + ', ' + (g.name || g.id) : host.id; }
    if (host.type === 'task') { const t = (doc.tasks || []).find((x) => x.id === host.id); return t ? 'Task, ' + (t.name || t.id) : host.id; }
    if (host.type === 'initiative') { const i = (P.initiatives || []).find((x) => x.id === host.id); return i ? 'Initiative, ' + i.name : host.id; }
    if (host.type === 'milestone') { const m = (P.milestones || []).find((x) => x.id === host.id); return m ? 'Milestone, ' + m.name : host.id; }
    return host.id;
  }
  function rankOf(P, hostType, objectiveId) {
    if (hostType === 'initiative' || hostType === 'milestone') return 5;
    if (hostType === 'product') return 4;
    if (hostType === 'keyResult' && modelById(P, objectiveId)) return 4;
    if (hostType === 'component') return 3;
    if (hostType === 'keyResult') return 2;
    if (hostType === 'stageGate') return 1;
    return 0;
  }
  function parentLevelOf(P, k) { return k.hostType === 'product' ? 'product' : (modelById(P, k.objectiveId) ? 'model' : k.hostType); }
  function defaultLinkType(parentType, childType) { return LINK_DEFAULTS[parentType + '>' + childType] || 'contribute'; }
  function nextLinkPriority(doc, P, parentId) {
    const parent = P.find((k) => k.id === parentId);
    let mx = 0;
    (doc.kpis || []).forEach((k) => {
      if (k.id === parentId) return;
      const isChild = (k.linkParent === parentId) || (parent && parent.groupId && k.groupId === parent.groupId && !k.isDefiner);
      if (isChild) mx = Math.max(mx, k.linkPriority || 0);
    });
    return mx + 1;
  }
  function familyOf(C, objId) {
    const P = pf(C), models = new Set(), products = new Set();
    const o = objById(P, objId);
    if (!o) return { models, products };
    const c = RD.effClass(o, P);
    let seeds = [];
    if (c.kind === 'model') seeds = [c.modelId];
    else if (c.kind === 'product') { products.add(c.productId); seeds = (P.models || []).filter((m) => m.productId === c.productId).map((m) => m.id); }
    seeds.forEach((mid) => {
      models.add(mid);
      ancestorModels(P, mid).forEach((m) => models.add(m));
      RD.descendantModels(mid, P.composition || []).forEach((m) => models.add(m));
    });
    models.forEach((mid) => { const m = modelById(P, mid); if (m && m.productId) products.add(m.productId); });
    return { models, products };
  }
  function isFamilial(C, k, fam) {
    if (k.hostType === 'product') return fam.products.has(k.hostId);
    if (k.hostType === 'keyResult' && modelById(pf(C), k.objectiveId)) return fam.models.has(k.objectiveId);
    if (k.hostType === 'component') return fam.models.has(k.objectiveId);
    return false;
  }
  /* a KPI and the KPIs it links up to, nearest first (a cycle or a missing parent ends it) */
  function chainUp(k, P) {
    const out = [], seen = new Set();
    let cur = k;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      out.push(cur);
      const lk = RD.linkOf(cur, P);
      cur = lk.parent != null ? P.find((x) => x.id === lk.parent) : null;
    }
    return out;
  }
  /* metrics this host may link to: higher levels only, this objective's family, never a pulled KPI, and never into a
     chain the host already links into. A KPI that itself links higher up is offered too (December 4): a gate's target
     linked to a key result's KPI that links to a product reports to both. */
  function linkCandidates(C, ctx, host, objId, P, skip) {
    const Pf = pf(C), doc = docOf(C, ctx);
    const O = host.type === 'initiative' ? null : objId;
    const o = objById(Pf, O);
    const initId = o ? o.initiativeId : null;
    const upSet = new Set(initId ? [initId].concat(RD.initAncestors(Pf, initId)) : []);   // its initiative and every one above it (December 17, E-1 A)
    const msIds = new Set((Pf.milestones || []).filter((m) => RD.msInitIds(m).some((x) => upSet.has(x))).map((m) => m.id));
    const srcRank = rankOf(Pf, host.type, O);
    const fam = familyOf(C, O);
    const taken = new Set();
    (doc.kpis || []).filter((k) => k.hostType === host.type && k.hostId === host.id).forEach((k) => chainUp(k, P).forEach((x) => taken.add(x.id)));
    const seen = new Set(), out = [];
    P.forEach((k) => {
      if (seen.has(k.id)) return;
      seen.add(k.id);
      if (RD.definerOf(k, P).pull) return;                            // a pulled KPI is not a metric to link to
      const inScope = (k.objectiveId === O) || (k.hostType === 'initiative' && upSet.has(k.hostId)) ||
        (k.hostType === 'milestone' && msIds.has(k.hostId)) || isFamilial(C, k, fam);
      if (!inScope) return;
      if (rankOf(Pf, k.hostType, k.objectiveId) <= srcRank) return;
      if (chainUp(k, P).some((x) => taken.has(x.id))) return;
      if (skip && skip.indexOf(k.id) >= 0) return;   // a metric the draft already links (December 21)
      out.push(k);
    });
    return out;
  }
  /* where a KPI's readings go from here: the hosts of the KPIs above it, while its links carry readings up
     ("model Tera 25-30-R5 spec, then product Tera stack"), and where a specification link stops them */
  function chainText(C, ctx, k, P) {
    const up = chainUp(k, P).slice(1);
    if (!up.length) return '';
    const parts = [];
    let cur = k;
    for (const x of up) {
      const stop = RD.linkOf(cur, P).type === 'specification';
      parts.push(hostLabel(C, ctx, x) + (stop ? ' (specification: readings stop below it)' : ''));
      if (stop) break;
      cur = x;
    }
    return parts.join(', then ');
  }
  /* short names for a KPI's host, for badges: KR3, SG-A2, the model, product, initiative, milestone or component */
  function shortHost(C, ctx, k) {
    const P = pf(C), doc = docOf(C, ctx);
    const nm = (arr, id, f) => { const x = (arr || []).find((r) => r.id === id); return x ? (x[f] || x.id) : id; };
    if (k.hostType === 'keyResult' && modelById(P, k.objectiveId)) return clip(modelById(P, k.objectiveId).name, 28);
    if (k.hostType === 'keyResult') { const kr = (doc.keyResults || []).find((x) => x.id === k.hostId); return kr ? krLabel(doc, kr) : 'KR'; }
    if (k.hostType === 'stageGate') { const g = (doc.stageGates || []).find((x) => x.id === k.hostId); return g ? gateLabel(doc, g) : 'gate'; }
    if (k.hostType === 'product') { const p = productById(P, k.hostId); return clip(p ? p.name : k.hostId, 28); }
    if (k.hostType === 'initiative') return clip(nm(P.initiatives, k.hostId, 'name'), 28);
    if (k.hostType === 'milestone') return clip(nm(P.milestones, k.hostId, 'name'), 28);
    if (k.hostType === 'component') { const c = componentLabel(C, k); return clip(c.split(', ')[0], 28); }
    return clip(nm(doc.tasks, k.hostId, 'name'), 28);
  }
  /* readings posted on a KPI, in whichever loaded document keeps them */
  function readingsAnywhere(C, kpiId) {
    const D = C.D || {};
    let n = 0;
    const count = (d) => { (d && d.kpiUpdates || []).forEach((u) => { if (u.kpiId === kpiId) n++; }); };
    Object.keys(D.docs || {}).forEach((id) => count(D.docs[id]));
    Object.keys(D.spec || {}).forEach((id) => count(D.spec[id]));
    count(D.portfolio);
    return n;
  }
  /* the KPIs a new link's readings would pass through (the one picked, then up while each link carries readings) that
     have readings of their own. Those outrank what is linked below them, so the new link's readings stop at the first.
     `here`: the ones in this page's document, which the Link sheet can clear as it links. */
  function ownAbove(C, ctx, picked, rel, P) {
    const out = { list: [], here: [] };
    if (rel === 'specification') return out;
    const doc = docOf(C, ctx);
    const path = [];
    let cur = picked;
    for (const x of chainUp(picked, P)) {
      if (x !== picked && RD.linkOf(cur, P).type === 'specification') break;
      path.push(x);
      cur = x;
    }
    path.forEach((x) => {
      const src = RD.readingSourceId(x, P), borrowed = src !== x.id;   // a borrowed sample counts where it lives
      const n = readingsAnywhere(C, src);
      if (!n) return;
      const inDoc = (doc.kpis || []).some((k) => k.id === x.id);
      const P0 = pf(C);
      const app = inDoc ? '' : (x.hostType === 'initiative' || x.hostType === 'milestone') ? 'in Planning'
        : (x.hostType === 'product' || x.hostType === 'component' || (x.hostType === 'keyResult' && modelById(P0, x.objectiveId))) ? 'in Product spec' : 'in its own division';
      const item = { id: x.id, n, borrowed, here: inDoc && !borrowed, app, where: hostLabel(C, ctx, x) };
      out.list.push(item);
      if (item.here) out.here.push(item);
    });
    return out;
  }
  /* "Readings linked here stop at key result “…”: it has 1 reading of its own, and … . Model … spec has 1 reading of its
     own too, posted in Product spec." (Product spec and Planning can't take a reading back, so it is only named there.) */
  function ownAboveText(own) {
    if (!own.list.length) return '';
    const said = (x) => (x.borrowed ? ' uses another KPI’s sample (' + plural(x.n, 'reading') + ')' : ' has ' + plural(x.n, 'reading') + ' of its own');
    const where = (x) => (x.here || !x.app ? '' : ', posted ' + x.app);
    const f = own.list[0];
    let t = 'Readings linked here stop at ' + f.where + ': it' + said(f) + where(f) + ', and a KPI’s own readings outrank the ones linked to it.';
    own.list.slice(1).forEach((x) => { t += ' ' + F.cap(x.where) + said(x) + ' too' + where(x) + '.'; });
    return t;
  }
  /* newest provenance-carrying reading of a KPI (Execution only) */
  function latestImported(doc, kpiId) {
    let best = null;
    ownReadings(doc, kpiId).forEach((u) => {
      if (!u || !u.src || u.src.portal !== 'analysis') return;
      if (!best || (u.timestamp || 0) > (best.timestamp || 0)) best = u;
    });
    return best;
  }
  function uniqueReadingId(doc, base) {
    const ids = new Set((doc.kpiUpdates || []).map((u) => u.id));
    if (!ids.has(base)) return base;
    let i = 2;
    while (ids.has(base + '-' + i)) i++;
    return base + '-' + i;
  }
  /* readings posted here are strictly newer than the KPI's newest, so "latest" never ties */
  function nextStamp(C, doc, kpiId) {
    let ts = C.now();
    ownReadings(doc, kpiId).forEach((u) => { if ((u.timestamp || 0) >= ts) ts = (u.timestamp || 0) + 1; });
    return ts;
  }
  function me(C) { const v = C.viewer ? C.viewer() : null; return v ? v.email : ''; }

  /* ========================================================= KPI table */
  function table(C, ctx, host, opts) {
    opts = opts || {};
    host = host || {};
    try {
      return host.id === '__pending__' ? pendingTable(C, ctx, host, opts) : tableVM(C, ctx, host, opts);
    } catch (e) {
      console.error('[kpi] table failed', e);
      (C._vmErrors || (C._vmErrors = [])).push('kpi.table: ' + (e && e.message ? e.message : e));
      return emptyTable(host, opts, 'This table could not be drawn.');
    }
  }
  function emptyTable(host, opts, text) {
    return {
      key: (opts && opts.key) || ((host.type || '') + ':' + (host.id || '')), head: { name: 'KPI', target: 'Target' },
      rows: [], has: false, empty: true, emptyText: text || 'No KPIs yet.', cols: 6, showActs: false,
      canAdd: false, add: null, addLabel: '', canLink: false, link: null, linkLabel: '', canConnect: false, connect: null, hasFoot: false,
      count: 0, met: 0, partialCount: 0, summary: '', hasHl: false, isGate: false
    };
  }
  /* plan lock (December 8, mods/plk): a key result's or a gate's KPIs on a locked objective change through a revision */
  function planRefuse(C, hostType, objId) {
    if (typeof PLK === 'undefined' || (hostType !== 'keyResult' && hostType !== 'stageGate')) return false;
    return PLK.refuse(C, objId, hostType === 'stageGate' ? 'gates' : 'okr');
  }
  function tableVM(C, ctx, host, opts) {
    const isGate = host.type === 'stageGate';
    const portfolioHost = host.type === 'initiative' || host.type === 'milestone';
    const key = opts.key || (host.type + ':' + host.id);
    const ro = C.isRo();
    const editable = !ro && !opts.readOnly && !portfolioHost;
    const objScope = opts.objScope !== undefined ? opts.objScope : (portfolioHost ? null : ctx.objId);
    const P = pool(C, ctx), em = ctx.em, doc = docOf(C, ctx);
    const T = { C, ctx, host, key, isGate, editable, ro, P, em, doc, portfolioHost, readOnly: !!opts.readOnly || portfolioHost, planLocked: !!opts.planLocked };
    const list = P.filter((k) => k.objectiveId === objScope && k.hostType === host.type && k.hostId === host.id);
    const rows = list.map((k) => rowVM(T, k));
    const met = rows.filter((r) => r._s != null && r._s >= 100).length;
    let partialCount = 0;
    try { partialCount = RD.hostSample(host.type, host.id, em).partialCount; } catch (e) { partialCount = 0; }
    const canAdd = editable && !opts.planLocked && (opts.canAdd == null || !!opts.canAdd);
    const summary = rows.length ? (isGate ? met + ' of ' + rows.length + ' met' : met + ' of ' + rows.length + ' on target') + (partialCount ? ', ' + partialCount + ' partial' : '') : '';
    const showActs = editable;
    const canConnect = !!opts.connect && APP !== 'sales' && editable && (host.type === 'keyResult' || host.type === 'stageGate' || host.type === 'task');
    return {
      key, isGate, head: { name: isGate ? 'Target' : 'KPI', target: isGate ? 'Pass criterion' : 'Target' },
      rows, has: rows.length > 0, empty: !rows.length,
      emptyText: opts.emptyText || (T.readOnly || !editable ? (isGate ? 'No targets.' : 'No KPIs.') : (isGate ? 'No targets yet. Add one, or link a measurement from another level.' : 'No KPIs yet. Add one, or link a measurement from another level.')),
      cols: showActs ? 6 : 5, showActs,
      canAdd, addLabel: opts.addLabel || (isGate ? 'Add target' : 'Add KPI'),
      add: () => openTarget(C, ctx, host, null),
      canLink: canAdd, linkLabel: opts.linkLabel || 'Link a metric',
      link: () => openLink(C, ctx, host),
      canConnect, connect: () => openConnect(C, ctx, { host }),
      hasFoot: canAdd || canConnect,
      count: rows.length, met, partialCount, summary,
      hasHl: rows.some((r) => r.hl)
    };
  }
  function rowVM(T, k) {
    const { C, ctx, P, em, doc, key, editable, isGate } = T;
    const name = RD.kpiName(k, P) || '(unnamed)';
    const dir = RD.kpiDirection(k, P), unit = RD.kpiUnit(k, P) || '';
    const def = RD.definerOf(k, P) || k;
    const isStat = def.targetType === 'statistical', isBin = def.targetType === 'binary';
    const pp = RD.kpiScoreParts(k, P, em);
    const tgt = RD.effTarget(k, P), cv = RD.effValue(k, P, em);
    const member = isMember(k);
    const kidList = RD.childrenOf(k.id, P), kids = kidList.length;
    const lk = member ? RD.linkOf(k, P) : null;
    const srcNm = member ? RD.kpiSourceName(k, P) : '';
    const renamed = member && k.localName != null && String(k.localName).trim() !== '' && k.localName !== srcNm;
    const badges = [];
    /* the whole path up (December 4): "Linked → KR3 → Tera 25-30-R5"; the title names each host and where readings stop */
    const up = member ? chainUp(k, P).slice(1) : [];
    if (member) {
      badges.push({ label: (renamed ? 'Linked: ' + clip(srcNm, 28) : 'Linked') + (up.length ? ' → ' + up.map((x) => shortHost(C, ctx, x)).join(' → ') : ''),
        title: 'Inherits from ' + hostLabel(C, ctx, def) + (lk ? ' (' + lk.type + ')' : '') + (renamed ? ', ' + srcNm : '') + (up.length > 1 ? '. Readings go to ' + chainText(C, ctx, k, P) + '.' : '') });
    }
    /* what links here, by name: "Linked from SG-A2" */
    if (kids) {
      badges.push({ label: 'Linked from ' + (kids === 1 ? shortHost(C, ctx, kidList[0]) : kids),
        title: F.cap(F.list(kidList.map((x) => hostLabel(C, ctx, x) + ' (' + RD.linkOf(x, P).type + ')'))) + (kids === 1 ? ' links' : ' link') + ' to this one' });
    }
    /* December 8: a product KPI or a model's specification in Product spec reads its value; nothing about it changes here */
    const readers = typeof C.srcReaders === 'function' ? (C.srcReaders()[k.id] || []) : [];
    if (readers.length) {
      const names = readers.map((r) => r.where.replace(/^(product|model) /, '')).filter((v, i, a) => a.indexOf(v) === i);
      badges.push({ label: 'Read by ' + (names.length <= 2 ? F.list(names) : names.length + ' products and models'),
        title: 'Product spec reads its value into ' + F.list(readers.map((r) => '“' + (r.k.name || r.k.id) + '” on ' + r.where)) + '. Its target here stays its own, and nothing about it changes here.' });
    }
    if (T.portfolioHost && doc.kpis && doc.kpis.indexOf(k) >= 0) badges.push({ label: 'Local', title: 'Defined locally in this division; move it to the portfolio from the Planning app' });
    if (isCalc(k)) badges.push({ label: 'Worked out', title: calcNote(k) });
    const crit = critText(dir, tgt, unit, isBin);
    let critTag = '';
    if (member) critTag = (lk && lk.type === 'direct') ? 'Inherited' : (k.target != null ? 'Override' : 'Inherited');
    const exp = pp.expected || 0, n = pp.n || 0, complete = !exp || n >= exp;
    const rawTone = F.band(pp.raw);
    let cur = 'No reading', curTitle = '';
    if (cv != null) {
      if (isBin) { cur = Number(cv) >= 1 ? 'Pass' : 'Fail'; curTitle = 'Reading ' + fmtNum(cv) + ' (1 or more passes)'; }
      else cur = withUnit(fmtVal(cv, isStat), unit);
    }
    let sub = '', subCls = 'kpi-sub';
    if (isStat) {
      const sw = STAT_WORD[def.statistic || 'average'] || 'Average';
      if (exp) { sub = sw + ', ' + n + ' of ' + exp + ' samples'; subCls += complete ? ' tx-ok' : ' tx-warn'; }
      else if (cv != null) { const cnt = RD.readingCount(RD.readingSourceId(k, P), em); sub = sw + ' of ' + plural(cnt, 'reading'); }
    }
    const st = statusOf(pp, complete);
    const s = pp.score;
    const scoreTone = F.band(s);
    const hatchW = (pp.partial && pp.raw != null && s != null) ? Math.max(0, Math.min(100, pp.raw) - Math.max(0, Math.min(100, s))) : 0;
    /* editing state */
    const edKey = key + '|' + k.id;
    const ed = C.state.kpi_ed && C.state.kpi_ed.k === edKey ? C.state.kpi_ed : null;
    const rdOpen = C.state.kpi_rd && C.state.kpi_rd.k === edKey;
    const canPost = editable && !isCalc(k);
    const viewOnly = isStat && ((T.ro && !T.readOnly) || isCalc(k));   // an area or volume: its readings to look at
    const menuId = 'kpi.m:' + edKey;
    const menuOpen = C.isMenu(menuId);
    const imp = APP !== 'sales' ? latestImported(doc, k.id) : null;
    const provOpen = !!(imp && C.state.kpi_prov && C.state.kpi_prov[edKey]);
    const hasOwn = ownReadings(doc, k.id).length > 0;
    const menuItems = [];
    if (editable && !T.planLocked) {
      if (member) {
        menuItems.push({ label: 'Edit override', help: 'kpi.miOverride', cls: 'mi', fn: () => { C.closeMenus(); openOverride(C, ctx, k.id); } });
        menuItems.push({ label: 'Unlink', help: 'kpi.miUnlink', cls: 'mi', fn: () => { C.closeMenus(); unlink(C, ctx, k.id); } });
      } else {
        menuItems.push({ label: isGate ? 'Edit target' : 'Edit KPI', help: isGate ? 'kpi.miEditTarget' : 'kpi.miEdit', cls: 'mi', fn: () => { C.closeMenus(); openTarget(C, ctx, { type: k.hostType, id: k.hostId }, k.id); } });
      }
      if (isStat) menuItems.push({ label: 'Readings', help: 'kpi.miReadings', cls: 'mi', fn: () => { C.closeMenus(); toggleDrawer(C, edKey, k.id, true); } });
      menuItems.push({ label: isGate ? 'Delete target' : 'Delete KPI', help: isGate ? 'kpi.miDelTarget' : 'kpi.miDel', cls: 'mi bad', fn: () => { C.closeMenus(); del(C, ctx, k.id); } });
    } else if (editable && isStat) menuItems.push({ label: 'Readings', help: 'kpi.miReadings', cls: 'mi', fn: () => { C.closeMenus(); toggleDrawer(C, edKey, k.id, true); } });   // locked: readings stay open
    const row = {
      id: k.id, _s: s, item: 'kpi:' + k.id,
      dk: 'kpi:' + k.id,
      hl: !!(C.state.kpi_hl && C.state.kpi_hl === k.id),
      rowCls: 'kpi-row' + ((C.state.kpi_hl && C.state.kpi_hl === k.id) ? ' hl' : '') + (rdOpen ? ' open' : ''),
      name, nameBtn: editable && !T.planLocked, nameHelp: member ? 'kpi.override' : 'kpi.name', openTitle: member ? 'Edit the override for ' + name : (isGate ? 'Edit target ' : 'Edit KPI ') + name,
      open: () => openEdit(C, ctx, k.id),
      badges, hasBadges: badges.length > 0,
      crit, critTag, hasCritTag: !!critTag,
      cur, curTitle, noRead: cv == null, curCls: 'kpi-val' + (cv == null ? ' none' : rawTone === 'ok' ? ' tx-ok' : rawTone === 'warn' ? ' tx-warn' : rawTone === 'bad' ? ' tx-bad' : ''),
      canPost: canPost && !ed, showStatic: !ed && !(canPost || viewOnly),
      /* one value button: post / readings when editable; in the read-only preview a statistical KPI still shows its
         sample (view only). Tables a host marks readOnly (initiative metrics) stay values only, as today. */
      valBtn: (canPost || viewOnly) && !ed,
      valClick: canPost ? () => openPost(C, ctx, key, k.id) : () => toggleDrawer(C, edKey, k.id, !rdOpen),
      /* "Post a reading for NAME" / "Readings for NAME" are the names other modules' tests click; a statistical KPI with no value yet says "Add readings" */
      valAria: isStat ? ((canPost && cv == null) ? 'Add readings for ' : 'Readings for ') + name : 'Post a reading for ' + name,
      valTitle: canPost ? (isStat ? 'Show the sample and add readings' : 'Click to post a reading') : 'Show the sample',
      valExpanded: isStat ? (rdOpen ? 'true' : 'false') : null,
      valText: canPost && cv == null ? (isStat ? 'Add readings' : 'Post a reading') : cur,
      editing: !!ed,
      ed: ed ? {
        v: ed.v == null ? '' : String(ed.v),
        aria: 'New value for ' + name,
        ph: isBin ? '1 = pass, 0 = fail' : (hasOwn ? 'Blank clears' : 'Value'),
        unit: isBin ? '' : unit, hasUnit: !isBin && !!unit,
        err: ed.err || '', hasErr: !!ed.err,
        onChange: (e) => { const cur2 = C.state.kpi_ed; if (cur2 && cur2.k === edKey) C.setState({ kpi_ed: Object.assign({}, cur2, { v: e.target.value, err: '' }) }); },
        onKey: (e) => {
          if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); commitPost(C, ctx, edKey, k.id, 'enter'); }
          else if (e.key === 'Escape') { if (e.preventDefault) e.preventDefault(); C.setState({ kpi_ed: null }); }
        },
        onBlur: () => commitPost(C, ctx, edKey, k.id, 'blur'),
        save: () => commitPost(C, ctx, edKey, k.id, 'enter'),
        cancel: () => C.setState({ kpi_ed: null })
      } : null,
      sub, subCls, hasSub: !!sub,
      chip: !!imp, chipTitle: imp ? [imp.src.sample || '', condText(imp.src.cond), (imp.src.run_t || '').slice(0, 10)].filter(Boolean).join(', ') : '',
      chipOpen: provOpen ? 'true' : 'false',
      chipAria: 'Show where the imported readings of ' + name + ' came from',
      toggleProv: () => { const o = Object.assign({}, C.state.kpi_prov || {}); if (o[edKey]) delete o[edKey]; else o[edKey] = true; C.setState({ kpi_prov: o }); },
      score: F.score(s), hasScore: s != null, scoreCls: 'kpi-score-v ' + 'tx-' + scoreTone,
      barFill: 'width: ' + (s == null ? 0 : Math.max(0, Math.min(100, s))) + '%', barCls: 'fill ' + F.tone(scoreTone),
      hasHatch: hatchW > 0, hatchStyle: 'left: ' + Math.max(0, Math.min(100, s || 0)) + '%; width: ' + hatchW + '%',
      partial: !!pp.partial,
      math: pp.partial ? Math.round(pp.raw) + ' × ' + n + '/' + exp + ' samples' : '',
      mathTitle: pp.partial ? Math.round(pp.raw) + ' on the samples so far, discounted to ' + n + ' of ' + exp : '',
      stWord: st.word, stCls: 'st ' + F.tone(st.tone),
      hasMenu: menuItems.length > 0, menuId, menuOpen, menuAria: 'Actions for ' + name,
      toggleMenu: () => C.toggleMenu(menuId),
      menu: menuItems,
      drawer: rdOpen ? drawerVM(T, k, edKey, { name, unit, isStat, def, pp }) : null,
      provOpen,
      prov: provOpen ? provVM(doc, k.id, imp) : null
    };
    if (k.pull) pulledRow(T, k, row, name, edKey);
    if (follows(k)) PORT.kpiRow(C, ctx, T, k, row, { name: name, edKey: edKey });
    return row;
  }
  /* a KPI whose readings come from the Analysis Portal (December 23, mods/port): one for each sample that counts, put in by the broker,
     so nobody types or removes them. The port module draws its row */
  const follows = (k) => !!(k && k.follow && !k.final && typeof PORT !== 'undefined');
  /* a pulled KPI (mods/pull): its value is pulled from other work, so it takes no readings. The pull module
     draws the row; without it the row shows its value only. */
  function pulledRow(T, k, row, name, edKey) {
    if (typeof PULL !== 'undefined') { PULL.row(T.C, T.ctx, T, k, row, { name: name, edKey: edKey }); return; }
    Object.assign(row, { canPost: false, valBtn: false, showStatic: true, editing: false, ed: null, drawer: null, nameBtn: false,
      sub: 'Pulled from other work', subCls: 'kpi-sub', hasSub: true, menu: [], hasMenu: false });
  }
  function statusOf(pp, complete) {
    const s = pp.score, rs = pp.raw;
    const rb = F.band(rs);
    const rawWord = rs == null ? 'Open' : rs >= 100 ? 'On track' : rb === 'ok' ? 'On track' : rb === 'warn' ? 'Near' : 'Below';
    const metOk = s != null && s >= 100 && complete;
    const word = s == null ? 'Open' : pp.partial ? rawWord : metOk ? 'Met' : rawWord;
    return { word, tone: rs == null ? 'none' : rb };
  }
  function provVM(doc, kpiId, u) {
    const s = u.src || {};
    const n = ownReadings(doc, kpiId).filter((x) => x && x.src && x.src.portal === 'analysis').length;
    const rows = [
      { k: 'Sample', v: s.sample || '—' },
      { k: 'Analysis', v: ((RD.ANALYSIS_METRICS[s.bucket] || [])[0] || s.bucket || '—') + ', ' + (s.key || '—') },
      { k: 'Condition', v: condText(s.cond) || 'None recorded' },
      { k: 'Run', v: (s.run_t ? isoStamp(s.run_t) : '—') + (s.script ? ', ' + s.script : '') },
      { k: 'Job', v: (s.job_id || '—') + (s.bin_id ? ', bin ' + s.bin_id : '') },
      { k: 'Imported', v: s.imported_t ? isoStamp(s.imported_t) : '—' }
    ];
    if (s.scale && Number(s.scale) !== 1) rows.push({ k: 'Scaled', v: '×' + fmtNum(s.scale) + ' on import (was ' + fmtNum(s.value_raw) + ')' });
    return { title: n > 1 ? 'Imported from analysis, ' + n + ' readings' : 'Imported from analysis', rows };
  }

  /* an order's area or volume (November 12): its readings are each unit's sizes multiplied (kit/orders.js keeps
     them in step), so nobody posts or removes them here */
  function isCalc(k) { return !!(k && Array.isArray(k.calc) && k.calc.length); }
  const CALC_SIZE = { L: 'length', W: 'width', T: 'thickness' };
  function calcNote(k) { return 'Worked out: each unit’s ' + k.calc.map((x) => CALC_SIZE[x] || x).join(' × ') + ', from their readings. Post those instead.'; }
  /* ---- readings drawer (statistical KPIs): the sample, its batches, add / remove / new batch ---- */
  /* every reading posted to the sample, from every document in the map (a portfolio target's readings live in the portfolio) */
  function sampleReads(em, src) {
    return RD.readingsFor(src, em).filter((u) => !isNaN(Number(u.value)));
  }
  function readSig(u) { return (u.id || '') + '@' + (u.timestamp || 0) + '#' + u.value; }
  function drawerVM(T, k, edKey, info) {
    const { C, ctx, P, em, doc } = T;
    const def = info.def;
    const src = RD.readingSourceId(k, P), fromPortal = !!(P.find((x) => x.id === src) || {}).follow;   // it borrows samples that come from the portal
    const editable = T.editable && !isCalc(k) && !fromPortal;
    const stat = def.statistic || 'average';
    const statLbl = STAT_WORD[stat] || stat;
    const unit = stat === 'cv' ? '%' : info.unit;
    const dir = RD.kpiDirection(k, P), tgt = RD.effTarget(k, P);
    const reads = sampleReads(em, src);
    const curReads = RD.currentBatchReadings(reads), xs = curReads.map((u) => Number(u.value));
    const computed = xs.length ? RD.computeStat(stat, xs) : null;
    const exp = Number(def.readCount) > 0 ? Number(def.readCount) : 0, n = xs.length, complete = !exp || n >= exp;
    const batches = [];
    reads.forEach((u) => { const b = u.batch != null ? String(u.batch) : ''; if (batches.indexOf(b) < 0) batches.push(b); });
    const curBatch = RD.latestBatchId(reads);
    const pp = info.pp;
    const owed = pp.partial ? (pp.expected - pp.n) : 0;
    const pend = C.state.kpi_rdBatch && C.state.kpi_rdFor === edKey ? C.state.kpi_rdBatch : '';
    const borrowed = src !== k.id;
    const srcK = borrowed ? P.find((x) => x.id === src) : null;
    const s = pp.score;
    const hatchW = pp.partial && pp.raw != null && s != null ? Math.max(0, Math.min(100, pp.raw) - Math.max(0, Math.min(100, s))) : 0;
    return {
      title: 'Readings for ' + info.name,
      close: () => closeDrawer(C),
      statLine: statLbl + ' = ' + (computed == null ? '—' : withUnit(fmtNum(F.stat(computed)), unit)),
      cnt: exp ? n + ' of ' + exp + ' samples' : plural(n, 'reading'),
      cntCls: 'st ' + (complete ? 't-ok' : 't-warn'),
      tgt: 'Target ' + critText(dir, tgt, unit, false), tr: null,   // tr: its value each night, for one that reads other work (mods/pull)
      borrowed, borrowText: borrowed ? 'This KPI borrows the sample of “' + (srcK ? RD.kpiName(srcK, P) : src) + '”. ' + (fromPortal ? 'They come from the Analysis Portal by themselves.' : 'Readings added here go to that sample.') : '',
      partial: !!pp.partial,
      pt: pp.partial ? {
        score: F.score(s), scoreCls: 'strong tx-' + F.band(s),
        raw: Math.round(pp.raw) + ' without discount',
        fill: 'width: ' + Math.max(0, Math.min(100, s)) + '%', fillCls: 'fill ' + F.tone(F.band(s)),
        hatch: 'left: ' + Math.max(0, Math.min(100, s)) + '%; width: ' + hatchW + '%',
        math: Math.round(pp.raw) + ' × ' + pp.n + '/' + pp.expected + ' samples = ' + Math.round(s),
        more: plural(owed, 'more reading') + ' to a full check-in'
      } : null,
      rows: reads.map((u) => {
        const sig = readSig(u);
        const stale = (u.batch != null ? String(u.batch) : '') !== curBatch;
        const v = fmtNum(u.value);
        return {
          v: withUnit(v, info.unit), when: F.stamp(u.timestamp), note: u.note || '', hasNote: !!u.note,
          by: u.by ? F.first(u.by) : '', hasBy: !!u.by,
          stale, cls: 'kpi-ditem' + (stale ? ' stale' : ''),
          imported: !!(u.src && u.src.portal === 'analysis' && APP !== 'sales'),
          canRm: editable,
          rmAria: 'Remove reading ' + v,
          rm: () => removeReading(C, ctx, edKey, sig)
        };
      }),
      none: !reads.length,
      noneText: editable ? 'No readings yet. Add the first measurement below.' : 'No readings yet.',
      canEdit: editable,
      roNote: T.ro ? C.roWhy() || 'Read-only view — editing is disabled.' : isCalc(k) ? calcNote(k) : fromPortal ? 'Nobody types these: which samples count is set under Samples.' : (T.portfolioHost ? 'Readings for this target are posted in the Planning app.' : 'Readings can’t be added here.'),
      hasRoNote: !editable,
      v: C.state.kpi_rdFor === edKey ? (C.state.kpi_rdv || '') : '',
      vAria: 'New reading for ' + info.name,
      onV: (e) => C.setState({ kpi_rdv: e.target.value, kpi_rdFor: edKey, kpi_rdErr: '' }),
      onKey: (e) => {
        if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); addReading(C, ctx, edKey, k.id); }
        else if (e.key === 'Escape') { if (e.preventDefault) e.preventDefault(); closeDrawer(C); }
      },
      add: () => addReading(C, ctx, edKey, k.id),
      err: C.state.kpi_rdFor === edKey ? (C.state.kpi_rdErr || '') : '',
      hasErr: !!(C.state.kpi_rdFor === edKey && C.state.kpi_rdErr),
      newBatch: () => {
        C.setState({ kpi_rdBatch: RD.newBatchId(), kpi_rdFor: edKey });
        C.toast('New batch started. The next reading begins a fresh sample.', 'ok');
      },
      pending: !!pend,
      hint: (pend ? 'New batch started: the next reading begins it. ' : '') + 'Each entry is one measurement; the ' + statLbl.toLowerCase() + ' above uses the current batch' + (batches.length > 1 ? ' (' + batches.length + ' batches recorded).' : '.')
    };
  }
  function toggleDrawer(C, edKey, kpiId, open) {
    C.setState({ kpi_rd: open ? { k: edKey, id: kpiId } : null, kpi_rdv: '', kpi_rdBatch: '', kpi_rdErr: '', kpi_rdFor: open ? edKey : '', kpi_ed: null, menu: '' });
  }
  function closeDrawer(C) { C.setState({ kpi_rd: null, kpi_rdv: '', kpi_rdBatch: '', kpi_rdErr: '', kpi_rdFor: '' }); }
  function addReading(C, ctx, edKey, kpiId) {
    if (!C.guard()) return;
    const v = String(C.state.kpi_rdFor === edKey ? (C.state.kpi_rdv || '') : '').trim();
    const num = K.num(v);
    if (num == null) { C.setState({ kpi_rdErr: v ? 'Use a number, like 1.85.' : 'Type a value first.', kpi_rdFor: edKey }); return; }
    const P = buildPool(C, ctx);
    const k = P.find((x) => x.id === kpiId);
    if (!k || k.pull || k.follow || isCalc(k)) return;                // a pulled KPI takes no readings, nor a worked-out one, nor one that follows the portal
    const src = RD.readingSourceId(k, P);
    if (src !== k.id && (P.find((x) => x.id === src) || {}).follow) return;
    const pend = C.state.kpi_rdFor === edKey ? (C.state.kpi_rdBatch || '') : '';
    C.mutate((D) => {
      const doc = D.docs[ctx.docKey] || docOf(C, ctx);
      if (!Array.isArray(doc.kpiUpdates)) doc.kpiUpdates = [];
      /* a new reading joins the CURRENT batch, so adding one never silently starts a new sample */
      const b = pend || RD.latestBatchId(sampleReads(ctx.em, src));
      const ts = nextStamp(C, doc, src);
      const row = { id: uniqueReadingId(doc, 'UPD-' + src + '-' + ts), kpiId: src, value: num, timestamp: ts, note: '' };
      if (b) row.batch = b;
      if (me(C)) row.by = me(C);
      doc.kpiUpdates.push(row);
    }, { msg: 'Reading added.' });
    C.setState({ kpi_rdv: '', kpi_rdBatch: '', kpi_rdErr: '', kpi_rdFor: edKey });
  }
  function removeReading(C, ctx, edKey, sig) {
    if (!C.guard()) return;
    const u0 = (docOf(C, ctx).kpiUpdates || []).find((u) => readSig(u) === sig);
    C.mutate((D) => {
      const doc = D.docs[ctx.docKey] || docOf(C, ctx);
      const i = (doc.kpiUpdates || []).findIndex((u) => readSig(u) === sig);
      if (i < 0 || doc.kpiUpdates[i].calc || (doc.kpiUpdates[i].src && doc.kpiUpdates[i].src.follow)) return false;   // a worked-out reading follows its sizes, a sample's follows the portal
      doc.kpiUpdates.splice(i, 1);
    }, UNDO.gone(u0 ? readName(C, ctx, u0) : 'Reading', '', u0 ? 'kpi:' + u0.kpiId : '', 'removed'));
  }
  /* a reading by what it says: "Reading of 1.82 V"; a pass or fail one by its KPI */
  function readName(C, ctx, u) {
    const P = buildPool(C, ctx), k = P.find((x) => x.id === u.kpiId);
    return k && (RD.definerOf(k, P) || k).targetType === 'binary' ? 'The reading of ' + UNDO.q(RD.kpiName(k, P) || k.id) : 'Reading of ' + withUnit(fmtNum(u.value), k ? RD.kpiUnit(k, P) : '');
  }

  /* ---- posting a single reading inline (non-statistical KPIs) ---- */
  function openPost(C, ctx, key, kpiId) {
    const edKey = key + '|' + kpiId;
    const P = buildPool(C, ctx);
    const k = P.find((x) => x.id === kpiId);
    if (!k) return;
    const def = RD.definerOf(k, P) || k;
    if (def.targetType === 'statistical' || k.pull || k.follow) {     // a pulled KPI's value shows what it pulled, one that follows the portal its samples
      const open = !(C.state.kpi_rd && C.state.kpi_rd.k === edKey);
      toggleDrawer(C, edKey, kpiId, open);
      return;
    }
    if (!C.guard()) return;
    const cur = RD.effValue(k, P, ctx.em);
    C.setState({ kpi_ed: { k: edKey, id: kpiId, v: cur == null ? '' : String(cur), err: '' }, kpi_rd: null, menu: '' });
  }
  /* BLANK = CLEAR: a KPI's own readings outrank its links, so all of them go for the link to take over again */
  function clearOwn(C, ctx, kpiId) {
    const own = ownReadings(docOf(C, ctx), kpiId), n = own.length, k0 = buildPool(C, ctx).find((x) => x.id === kpiId);
    if (!n) return;
    const on = UNDO.q(k0 ? RD.kpiName(k0, buildPool(C, ctx)) || kpiId : kpiId), one = n === 1 ? readName(C, ctx, own[0]) : '';
    const links = () => { try { const P = buildPool(C, ctx), k = P.find((x) => x.id === kpiId); return k && RD.effValue(k, P, ctx.em) != null ? ' It reads its linked KPIs again.' : ''; } catch (e) { return ''; } };
    C.mutate((D) => {
      const doc = D.docs[ctx.docKey] || docOf(C, ctx);
      const before = (doc.kpiUpdates || []).length;
      doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => u.kpiId !== kpiId);
      if (doc.kpiUpdates.length === before) return false;
    }, { msg: () => (one ? one + ' cleared.' : UNDO.n1(n, 'reading') + ' cleared from ' + on + '.') + links(), undo: { back: one ? one + ' is back.' : UNDO.n1(n, 'reading') + ' are back on ' + on + '.', item: 'kpi:' + kpiId } });
  }
  function commitPost(C, ctx, edKey, kpiId, how) {
    const ed = C.state.kpi_ed;
    if (!ed || ed.k !== edKey) return;
    const v = String(ed.v == null ? '' : ed.v).trim();
    const P = buildPool(C, ctx);
    const k = P.find((x) => x.id === kpiId);
    if (!k || k.pull || k.follow) { C.setState({ kpi_ed: null }); return; }
    const doc = docOf(C, ctx);
    if (v === '') {
      /* BLANK = CLEAR this KPI's own readings, so a linked KPI reads its link again (explicit Enter only) */
      const own = ownReadings(doc, kpiId);
      C.setState({ kpi_ed: null });
      if (!own.length || how === 'blur') return;
      if (own.length === 1) { clearOwn(C, ctx, kpiId); return; }
      const linksIn = RD.childrenOf(kpiId, P).length + RD.sourcesOf(k, P).length;
      C.confirm({
        title: 'Clear ' + own.length + ' readings?',
        body: 'This removes all ' + own.length + ' of this KPI’s own readings' + (linksIn ? ', so it reads its linked KPIs again' : '') + '. ' + UNDO.SAY,
        ok: 'Clear readings', danger: true,
        onOk: () => clearOwn(C, ctx, kpiId)
      });
      return;
    }
    const num = K.num(v);
    const isBin = (RD.definerOf(k, P) || k).targetType === 'binary';
    if (num == null) {
      if (how === 'blur') { C.setState({ kpi_ed: null }); return; }
      C.setState({ kpi_ed: Object.assign({}, ed, { err: isBin ? 'Use 1 for pass or 0 for fail.' : 'Use a number, like 1.85.' }) });
      return;
    }
    const cur = RD.effValue(k, P, ctx.em);
    C.setState({ kpi_ed: null });
    if (cur != null && num === Number(cur)) return;                 // unchanged: nothing to post
    C.mutate((D) => {
      const d2 = D.docs[ctx.docKey] || doc;
      if (!Array.isArray(d2.kpiUpdates)) d2.kpiUpdates = [];
      const ts = nextStamp(C, d2, kpiId);
      const row = { id: uniqueReadingId(d2, 'UPD-' + kpiId + '-' + ts), kpiId, value: num, timestamp: ts, note: '' };
      if (me(C)) row.by = me(C);
      d2.kpiUpdates.push(row);
    }, { msg: 'Reading posted.' });
  }

  /* ---- the same controls for rows another module draws (the Overview's review table, October 19) ---- */
  /* One KPI's reading controls exactly as its row in the KPI table has them (rowVM): the value button (post a
     reading; a statistical KPI's readings), the inline editor while posting, and the readings drawer, on the
     same state (kpi_ed / kpi_rd, keyed by `key` and the KPI), so a reading posted there is posted, checked and
     saved as on its tab. `key` names the caller's own copy of the controls (the review: 'review:keyResult:KR-…'),
     so the tab's table and the caller never open each other's editor. */
  function post(C, ctx, k, key) {
    if (!k || !k.id) return null;
    const host = { type: k.hostType, id: k.hostId };
    const portfolioHost = host.type === 'initiative' || host.type === 'milestone';
    const ro = C.isRo();
    const T = {
      C, ctx, host, key: key || ('post:' + host.type + ':' + host.id), isGate: host.type === 'stageGate',
      editable: !ro && !portfolioHost, ro, P: pool(C, ctx), em: ctx.em, doc: docOf(C, ctx), portfolioHost, readOnly: portfolioHost
    };
    const r = rowVM(T, k);
    return {
      btn: !!r.valBtn, text: r.valText, aria: r.valAria, title: r.valTitle, expanded: r.valExpanded, cls: r.curCls,
      click: r.valClick, canPost: !!r.canPost || !!r.editing, editing: !!r.editing, ed: r.ed, drawer: r.drawer, cur: r.cur
    };
  }

  /* ---- draft gate targets (a gate that is still being added) ---- */
  function pendingTable(C, ctx, host, opts) {
    const list = Array.isArray(opts.pending) ? opts.pending : [];
    const ro = C.isRo();
    const editable = !ro && !opts.readOnly;
    const key = opts.key || 'stageGate:__pending__';
    const set = (l) => { if (typeof opts.onPending === 'function') opts.onPending(l); };
    const rows = list.map((t, i) => {
      const isBin = t.targetType === 'binary', isStat = t.targetType === 'statistical';
      const menuId = 'kpi.m:' + key + '|' + i;
      const nm = t.name || '(unnamed)';
      return {
        id: 'draft-' + i, _s: null, item: '', dk: 'kpi-draft:' + i, hl: false, rowCls: 'kpi-row draft',
        name: nm, nameBtn: editable, nameHelp: 'kpi.name', openTitle: 'Edit target ' + nm,
        open: () => openTarget(C, ctx, host, null, { value: t, onSave: (nt) => { const l = list.slice(); l[i] = nt; set(l); } }),
        badges: [], hasBadges: false,
        crit: critText(t.direction, t.target, t.unit || '', isBin), critTag: '', hasCritTag: false,
        cur: 'Not measured yet', curTitle: '', noRead: true, curCls: 'kpi-val none',
        canPost: false, showStatic: true,
        valBtn: false, valClick: null, valAria: '', valTitle: '', valExpanded: null, valText: '',
        editing: false, ed: null,
        sub: isStat ? (STAT_WORD[t.statistic || 'average'] || 'Average') + (t.readCount ? ', ' + t.readCount + ' samples expected' : '') : '', subCls: 'kpi-sub', hasSub: isStat,
        chip: false, chipTitle: '', chipOpen: 'false', chipAria: '', toggleProv: null,
        score: '—', hasScore: false, scoreCls: 'kpi-score-v', barFill: 'width: 0%', barCls: 'fill', hasHatch: false, hatchStyle: '',
        partial: false, math: '', mathTitle: '', stWord: 'Draft', stCls: 'st t-none',
        hasMenu: editable, menuId, menuOpen: C.isMenu(menuId), menuAria: 'Actions for ' + nm,
        toggleMenu: () => C.toggleMenu(menuId),
        menu: editable ? [
          { label: 'Edit target', help: 'kpi.miEditTarget', cls: 'mi', fn: () => { C.closeMenus(); openTarget(C, ctx, host, null, { value: t, onSave: (nt) => { const l = list.slice(); l[i] = nt; set(l); } }); } },
          { label: 'Remove target', help: 'kpi.miDelTarget', cls: 'mi bad', fn: () => { C.closeMenus(); const l = list.slice(); l.splice(i, 1); set(l); C.toast('Target removed.', 'ok'); } }
        ] : [],
        drawer: null, provOpen: false, prov: null
      };
    });
    return {
      key, isGate: true, head: { name: 'Target', target: 'Pass criterion' },
      rows, has: rows.length > 0, empty: !rows.length,
      emptyText: opts.emptyText || 'No targets yet. Add measurable pass criteria; they are saved with the gate.',
      cols: editable ? 6 : 5, showActs: editable,
      canAdd: editable, addLabel: opts.addLabel || 'Add target',
      add: () => openTarget(C, ctx, host, null, { onSave: (t) => set(list.concat([t])) }),
      canLink: false, link: null, linkLabel: '',
      canConnect: false, connect: null, hasFoot: editable,
      count: rows.length, met: 0, partialCount: 0, summary: rows.length ? plural(rows.length, 'draft target') : '', hasHl: false
    };
  }
  function commitPending(doc, objId, gateId, list) {
    if (!Array.isArray(doc.kpis)) doc.kpis = [];
    (list || []).forEach((t) => {
      const kid = RD.allocId('kpi', objId, (doc.kpis || []).map((x) => x.id));
      doc.kpis.push(Object.assign({ id: kid, objectiveId: objId, hostType: 'stageGate', hostId: gateId, groupId: null, isDefiner: true }, K.clone(t)));
    });
  }
  /* moved from mods/kr (December 21): Revise OKR and Revise plan detach the same way */
  /* the first KPI above a removed one that stays: a KPI linked to the removed one reports there instead (December 4) */
  function nextUp(id, pool, gone) {
    let cur = pool.find((x) => x.id === id);
    const seen = new Set();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      const lk = RD.linkOf(cur, pool);
      if (lk.parent == null) return null;
      const p = pool.find((x) => x.id === lk.parent);
      if (!p) return null;
      if (!gone.has(p.id)) return p;
      cur = p;
    }
    return null;
  }
  const sameTgt = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  /* KPIs elsewhere that inherit from KPIs being removed: one whose removed KPI links higher up reports to the next KPI up
     instead, keeping the target it showed (December 4: a gate's target linked to a key result's KPI keeps reporting to
     the product); otherwise it keeps what it inherits and stands alone (the same result as today's "unlink", L4344).
     KPIs that borrow a removed sample go back to their own readings. */
  function detach(doc, pool, goneIds) {
    const gone = new Set(goneIds);
    const goneGroups = new Set((doc.kpis || []).filter((k) => gone.has(k.id) && k.groupId && k.isDefiner).map((k) => k.groupId));
    const fix = [];
    (doc.kpis || []).forEach((m) => {
      if (gone.has(m.id)) return;
      const viaParent = m.linkParent != null && gone.has(m.linkParent);
      const viaGroup = !viaParent && !!m.groupId && !m.isDefiner && goneGroups.has(m.groupId);
      if (viaParent || viaGroup) fix.push(m);
    });
    /* resolve everything first (the pool still holds the KPIs being removed), then write */
    const vals = fix.map((m) => {
      const root = RD.rootOf(m, pool);
      const shown = RD.effTarget(m, pool);
      const next = m.linkParent != null && gone.has(m.linkParent) ? nextUp(m.linkParent, pool, gone) : null;
      return { m: m, root: root, shown: shown, next: next, inherits: next ? RD.effTarget(next, pool) : null, name: RD.kpiName(m, pool), direction: RD.kpiDirection(m, pool), unit: RD.kpiUnit(m, pool) };
    });
    vals.forEach((v) => {
      const m = v.m, root = v.root;
      if (v.next) {
        m.linkParent = v.next.id;
        if (m.target == null && m.linkType !== 'direct' && !sameTgt(v.inherits, v.shown)) m.target = v.shown != null && typeof v.shown === 'object' ? K.clone(v.shown) : v.shown;
        return;
      }
      m.name = v.name; m.direction = v.direction; m.unit = v.unit;
      m.target = v.shown != null && typeof v.shown === 'object' ? K.clone(v.shown) : v.shown;
      if (root && root !== m) {
        if (root.targetType) m.targetType = root.targetType;
        if (root.targetType === 'statistical') { m.statistic = root.statistic || 'average'; m.readCount = root.readCount == null ? '' : root.readCount; }
        if (m.direction === 'range' && root.rangeSpec && root.target === v.shown) m.rangeSpec = K.clone(root.rangeSpec);
      }
      m.groupId = null; m.isDefiner = true;
      if (m.linkParent != null) { m.linkParent = null; delete m.linkType; delete m.linkPriority; }
    });
    let borrowers = 0;
    (doc.kpis || []).forEach((k) => { if (!gone.has(k.id) && k.readsFrom && gone.has(k.readsFrom)) { delete k.readsFrom; borrowers++; } });
    return { members: fix.length, relinked: vals.filter((v) => v.next).length, borrowers: borrowers };
  }
  /* =================================================== draft targets (December 21, Revise plan)
     A gate's targets as a draft while Revise plan is open: each existing target and each one added, linked,
     changed, unlinked or removed in the draft. Nothing is saved until the revision commits; GATES applies the draft
     with applyDraft inside its commit. An item: { key, id (the KPI's id; '' for a new one), isNew, del, unlink,
     kind: 'own' | 'link' | 'order' | 'pull', rec (the draft's fields), orig (as the draft opened; null for a new one),
     clear (a new link: the KPIs whose readings it clears as it links) }. A target from an order follows the order and
     one pulled from other work follows its source: both stay as they are, saying why. */
  const DRAFT_OWN = ['name', 'targetType', 'direction', 'target', 'rangeSpec', 'unit', 'statistic', 'readCount', 'readsFrom'];
  const DRAFT_LINK = ['linkParent', 'linkType', 'linkPriority', 'target', 'localName'];
  /* the same value however it was stored: blank is none, and a min/max range's spec is the plain range */
  const draftNorm = (v) => (v === undefined || v === '' ? null : v && typeof v === 'object' && v.mode === 'minmax' && Object.keys(v).length === 1 ? null : v);
  function draftSame(a, b) { return JSON.stringify(draftNorm(a)) === JSON.stringify(draftNorm(b)); }
  function draftFields(kind) { return kind === 'link' ? DRAFT_LINK : DRAFT_OWN; }
  function draftItemOf(k) {
    const kind = k.pull ? 'pull' : k.orderId ? 'order' : isMember(k) ? 'link' : 'own';
    const rec = {};
    draftFields(kind).forEach((f) => { if (k[f] !== undefined) rec[f] = K.clone(k[f]); });
    return { key: 'k:' + k.id, id: k.id, isNew: false, del: false, unlink: false, kind: kind, rec: rec, orig: K.clone(rec), clear: [] };
  }
  /* the draft of a gate's targets, as it stands */
  function draftItems(doc, gateId) {
    return (doc.kpis || []).filter((k) => k && k.hostType === 'stageGate' && k.hostId === gateId).map(draftItemOf);
  }
  function draftChanged(it) {
    if (!it || it.isNew || it.del) return false;
    if (it.unlink) return true;
    return draftFields(it.kind).some((f) => !draftSame(it.rec[f], it.orig && it.orig[f]));
  }
  /* what a draft holds, in counts: { added, removed, changed, linked } */
  function draftCounts(items) {
    const c = { added: 0, removed: 0, changed: 0, linked: 0 };
    (items || []).forEach((it) => {
      if (it.isNew) { if (!it.del) { c.added++; if (it.kind === 'link') c.linked++; } return; }
      if (it.del) { c.removed++; return; }
      if (draftChanged(it)) c.changed++;
    });
    return c;
  }
  /* a draft item as a record the engine can resolve: the live KPI with the draft's fields over it */
  function draftRec(C, ctx, it, host, objId, P) {
    const live = it.id ? P.find((k) => k.id === it.id) : null;
    const base = live ? Object.assign({}, live) : { id: '__draft__' + it.key, objectiveId: objId, hostType: 'stageGate', hostId: host.id, groupId: null, isDefiner: it.kind !== 'link' };
    const r = Object.assign(base, K.clone(it.rec));
    draftFields(it.kind).forEach((f) => { if (!(f in it.rec)) delete r[f]; });
    if (it.unlink && live) unlinkRec(r, P);
    return r;
  }
  /* what removing a target takes: its readings, and the KPIs that inherit from it (they keep what they showed) */
  function draftLoss(C, ctx, it, P) {
    if (!it.id) return '';
    const doc = docOf(C, ctx);
    const n = ownReadings(doc, it.id).length;
    const kids = RD.childrenOf(it.id, P);
    const borrow = (doc.kpis || []).filter((x) => x.readsFrom === it.id);
    const feeds = P.filter((x) => x.hostType === 'milestone' && (x.sources || []).indexOf(it.id) >= 0);
    let s = n ? 'Will be removed with its ' + plural(n, 'reading') + '.' : 'Will be removed.';
    if (kids.length) {
      const hl = (x) => { const h = hostLabel(C, ctx, x); return h.charAt(0).toLowerCase() + h.slice(1); };
      /* a removed target that links higher up hands its inheritors to the next KPI up (detach) */
      const up = it.kind === 'link' ? nextUp(it.id, P, new Set([it.id])) : null;
      s += ' Inherited by ' + F.list(kids.map((x) => '“' + (RD.kpiName(x, P) || 'a KPI') + '” on ' + hl(x))) + (up
        ? (kids.length === 1 ? ', which then inherits from “' : ', which then inherit from “') + (RD.kpiName(up, P) || 'a KPI') + '” on ' + hl(up) + '.'
        : (kids.length === 1 ? ', which keeps what it shows on its own.' : ', which keep what they show on their own.'));
    }
    if (borrow.length) s += ' ' + (borrow.length === 1 ? '1 KPI borrows its sample and goes' : borrow.length + ' KPIs borrow its sample and go') + ' back to ' + (borrow.length === 1 ? 'its' : 'their') + ' own readings.';
    if (feeds.length) s += ' The milestone target ' + F.list(feeds.map((x) => '“' + (RD.kpiName(x, P) || x.id) + '”')) + ' reads its value and will stop.';
    return s;
  }
  /* the table of a draft: the KPI table's rows, every change marked, nothing saved */
  function draftTable(C, ctx, host, opts) {
    const items = Array.isArray(opts.items) ? opts.items : [];
    const ro = C.isRo() || !!opts.readOnly;
    const editable = !ro;
    const key = opts.key || ('draft:' + host.id);
    const objId = opts.objId || ctx.objId;
    const P = pool(C, ctx), em = ctx.em;
    const set = (l) => { if (typeof opts.onItems === 'function') opts.onItems(l); };
    const upd = (k, fn) => set(items.map((x) => (x.key === k ? fn(Object.assign({}, x)) : x)));
    const hint = opts.hint || 'Saved with the revision when you commit it.';
    const rows = items.map((it) => {
      const r = draftRec(C, ctx, it, host, objId, P);
      const live = it.id ? P.find((k) => k.id === it.id) : null;
      const nm = RD.kpiName(r, P) || r.name || '(unnamed)';
      const dir = RD.kpiDirection(r, P), unit = RD.kpiUnit(r, P) || '';
      const def = RD.definerOf(r, P) || r;
      const isBin = def.targetType === 'binary', isStat = def.targetType === 'statistical';
      const changed = draftChanged(it);
      let was = '';
      if (changed && it.orig) {
        const r0 = Object.assign({}, live || {}, K.clone(it.orig));
        const d0 = RD.kpiDirection(r0, P), u0 = RD.kpiUnit(r0, P) || '', b0 = ((RD.definerOf(r0, P) || r0).targetType) === 'binary';
        was = 'was ' + critText(d0, RD.effTarget(r0, P), u0, b0).replace(/^./, (c) => c.toLowerCase());
        if (it.unlink) was = 'Unlinks: keeps what it shows, standing alone';
      }
      const cv = live ? RD.effValue(live, P, em) : null;
      let cur = 'Not measured yet';
      if (cv != null) cur = isBin ? (Number(cv) >= 1 ? 'Pass' : 'Fail') : withUnit(fmtVal(cv, isStat), unit);
      const pp = live && !changed && !it.del ? RD.kpiScoreParts(live, P, em) : null;
      const s = pp ? pp.score : null;
      const locked = it.kind === 'order' || it.kind === 'pull';
      let note = '', noteCls = 'kpi-drn';
      if (it.del) { note = draftLoss(C, ctx, it, P); noteCls += ' tx-bad'; }
      else if (it.kind === 'order') note = (typeof ORDERS !== 'undefined' && ORDERS.targetLock && live ? ORDERS.targetLock(C, live) : '') || 'This target comes from an order’s requirements: it changes on the order, in Sales.';
      else if (it.kind === 'pull') note = 'Pulled from other work: it changes where its readings come from, in its own sheet.';
      const badges = [];
      if (it.kind === 'link') {
        const up = chainUp(r, P).slice(1);
        badges.push({ label: 'Linked' + (up.length ? ' → ' + up.map((x) => shortHost(C, ctx, x)).join(' → ') : ''), title: 'Inherits from ' + hostLabel(C, ctx, def) });
      }
      const so = pp ? statusOf(pp, !pp.expected || (pp.n || 0) >= pp.expected) : null;
      const st = it.del ? ['Will be removed', 'st t-bad'] : it.isNew ? ['New', 'st t-info'] : changed ? ['Changed', 'st t-warn'] : (so ? [so.word, 'st ' + F.tone(so.tone)] : ['Unchanged', 'st t-none']);
      const menuId = 'kpi.m:' + key + '|' + it.key;
      const edit = () => {
        C.closeMenus();
        if (it.kind === 'link') { openOverride(C, ctx, it.id || null, { draft: { rec: it.rec, id: it.id, host: host, objId: objId, hint: hint, onSave: (p) => upd(it.key, (x) => Object.assign(x, { rec: Object.assign({}, x.rec, p) })), onUnlink: () => upd(it.key, (x) => Object.assign(x, { unlink: true })), onRemove: () => remove() } }); return; }
        openTarget(C, ctx, host, null, { value: Object.assign({}, it.rec), selfId: it.id || '', follow: live && live.follow ? live.follow : null, hint: hint, onSave: (t) => upd(it.key, (x) => Object.assign(x, { rec: t })) });
      };
      const remove = () => { C.closeMenus(); if (it.isNew) set(items.filter((x) => x.key !== it.key)); else upd(it.key, (x) => Object.assign(x, { del: true })); };
      const menu = [];
      if (editable && !it.del && !locked) {
        if (it.kind === 'link') {
          menu.push({ label: 'Edit override', help: 'kpi.dOverride', cls: 'mi', fn: edit });
          if (!it.isNew) menu.push(it.unlink ? { label: 'Keep it linked', help: 'kpi.dKeep', cls: 'mi', fn: () => { C.closeMenus(); upd(it.key, (x) => Object.assign(x, { unlink: false })); } }
            : { label: 'Unlink', help: 'kpi.dUnlink', cls: 'mi', fn: () => { C.closeMenus(); upd(it.key, (x) => Object.assign(x, { unlink: true })); } });
        } else menu.push({ label: 'Edit target', help: 'kpi.dEdit', cls: 'mi', fn: edit });
        menu.push({ label: 'Remove target', help: 'kpi.dRemove', cls: 'mi bad', fn: remove });
      }
      return {
        id: it.id || it.key, _s: s, item: '', dk: 'kpi-draft:' + it.key, hl: false,
        rowCls: 'kpi-row draft' + (it.del ? ' del' : changed ? ' chg' : it.isNew ? ' new' : ''),
        name: nm, nameBtn: editable && !it.del && !locked, nameHelp: it.kind === 'link' ? 'kpi.override' : 'kpi.name', openTitle: 'Edit target ' + nm,
        open: edit,
        badges: badges, hasBadges: badges.length > 0,
        crit: isBin ? 'Pass' : critText(dir, RD.effTarget(r, P), unit, isBin), critTag: it.kind === 'link' ? (r.target != null && (r.linkType || '') !== 'direct' ? 'Override' : 'Inherited') : '', hasCritTag: it.kind === 'link',
        was: was, hasWas: !!was,
        note: note, hasNote: !!note, noteCls: noteCls,
        cur: cur, curTitle: '', noRead: cv == null, curCls: 'kpi-val' + (cv == null ? ' none' : ''),
        canPost: false, showStatic: true, valBtn: false, valClick: null, valAria: '', valTitle: '', valExpanded: null, valText: '',
        editing: false, ed: null,
        sub: live && live.follow ? F.cap(RD.portal.howText(live.follow, host.type === 'stageGate')) + ', from the portal' : isStat ? (STAT_WORD[def.statistic || 'average'] || 'Average') + (def.readCount ? ', ' + def.readCount + ' samples expected' : '') : '', subCls: 'kpi-sub', hasSub: isStat || !!(live && live.follow),
        chip: false, chipTitle: '', chipOpen: 'false', chipAria: '', toggleProv: null,
        score: s == null ? '—' : F.score(s), hasScore: s != null, scoreCls: 'kpi-score-v', barFill: 'width: ' + Math.max(0, Math.min(100, s || 0)) + '%', barCls: 'fill ' + F.band(s), hasHatch: false, hatchStyle: '',
        partial: false, math: '', mathTitle: '', stWord: st[0], stCls: st[1],
        hasMenu: menu.length > 0, menuId: menuId, menuOpen: C.isMenu(menuId), menuAria: 'Actions for ' + nm,
        toggleMenu: () => C.toggleMenu(menuId), menu: menu,
        canUndo: editable && !!it.del, undo: () => upd(it.key, (x) => Object.assign(x, { del: false })), undoLabel: 'Keep ' + nm,
        drawer: null, provOpen: false, prov: null
      };
    });
    const c = draftCounts(items);
    const parts = [];
    if (c.changed) parts.push(c.changed + ' changed');
    if (c.added) parts.push(c.added + ' added');
    if (c.removed) parts.push(c.removed + ' to remove');
    return {
      key: key, isGate: true, head: { name: 'Target', target: 'Pass criterion' },
      rows: rows, has: rows.length > 0, empty: !rows.length,
      emptyText: opts.emptyText || 'No targets yet. Add one, or link a measurement from another level.',
      cols: editable ? 6 : 5, showActs: editable,
      canAdd: editable, addLabel: 'Add target',
      add: () => openTarget(C, ctx, host, null, { hint: hint, onSave: (t) => set(items.concat([{ key: 'n:' + Date.now().toString(36) + ':' + items.length, id: '', isNew: true, del: false, unlink: false, kind: 'own', rec: t, orig: null, clear: [] }])) }),
      canLink: editable, linkLabel: 'Link a metric',
      link: () => openLink(C, ctx, host, { draft: { objId: objId, hint: hint, skip: items.filter((x) => x.kind === 'link' && !x.del && x.isNew).map((x) => x.rec.linkParent), onSave: (l) => set(items.concat([{ key: 'n:' + Date.now().toString(36) + ':' + items.length, id: '', isNew: true, del: false, unlink: false, kind: 'link', rec: { linkParent: l.linkParent, linkType: l.linkType, linkPriority: l.linkPriority, target: null }, orig: null, clear: l.clear || [] }])) } }),
      canConnect: false, connect: null, hasFoot: editable,
      count: rows.length, met: 0, partialCount: 0, summary: parts.join(', '), hasHl: false
    };
  }
  /* a linked KPI made to stand alone, keeping what it showed: its name, direction, unit, target and the metric's type */
  function unlinkRec(m, P) {
    const root = RD.rootOf(m, P);
    const shown = RD.effTarget(m, P);
    m.name = RD.kpiName(m, P);
    m.direction = RD.kpiDirection(m, P);
    m.unit = RD.kpiUnit(m, P);
    m.target = shown != null && typeof shown === 'object' ? K.clone(shown) : shown;
    if (root && root !== m) {
      if (root.targetType) m.targetType = root.targetType;
      if (root.targetType === 'statistical') { m.statistic = root.statistic || 'average'; m.readCount = root.readCount == null ? '' : root.readCount; }
      if (m.direction === 'range' && root.rangeSpec && root.target === shown) m.rangeSpec = K.clone(root.rangeSpec);
    }
    m.groupId = null;
    m.isDefiner = true;
    if (m.linkParent != null) { m.linkParent = null; delete m.linkType; delete m.linkPriority; }
    return m;
  }
  /* inside the revision's C.mutate: a gate's draft into its document. Only what the draft changed is written, so a
     change made elsewhere meanwhile to another field stays. A target removed in the draft is NOT removed here: the
     caller detaches the KPIs that inherit from it first, then removes it. -> { gone: [ids], added, changed } */
  function applyDraft(doc, objId, gateId, items, P, newId) {
    if (!Array.isArray(doc.kpis)) doc.kpis = [];
    const out = { gone: [], added: 0, changed: 0 };
    (items || []).forEach((it) => {
      if (it.kind === 'order' || it.kind === 'pull') return;
      if (it.isNew) {
        if (it.del) return;
        const id = newId();
        if (it.kind === 'link') {
          const rec = { id: id, objectiveId: objId, hostType: 'stageGate', hostId: gateId, linkParent: it.rec.linkParent, linkType: it.rec.linkType || 'contribute', linkPriority: it.rec.linkPriority || 0, name: null, direction: null, unit: null, target: it.rec.target == null ? null : K.clone(it.rec.target), order: 0 };
          if (it.rec.localName) rec.localName = it.rec.localName;
          doc.kpis.push(rec);
          const clr = new Set(it.clear || []);
          if (clr.size) doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => !clr.has(u.kpiId));
        } else doc.kpis.push(Object.assign({ id: id, objectiveId: objId, hostType: 'stageGate', hostId: gateId, groupId: null, isDefiner: true }, K.clone(it.rec)));
        out.added++;
        return;
      }
      const k = doc.kpis.find((x) => x && x.id === it.id);
      if (!k) return;   // removed elsewhere meanwhile
      if (it.del) { out.gone.push(k.id); return; }
      let n = 0;
      if (it.unlink && isMember(k)) { unlinkRec(k, P); n++; }
      draftFields(it.kind).forEach((f) => {
        if (draftSame(it.rec[f], it.orig && it.orig[f])) return;
        if (it.kind === 'link' && f !== 'target' && f !== 'localName') return;
        const v = it.rec[f];
        if (v === undefined || (f === 'localName' && !String(v || '').trim())) delete k[f]; else k[f] = K.clone(v);
        n++;
      });
      if (n) out.changed++;
    });
    return out;
  }
  function removeHost(doc, hostType, hostId) {
    const kids = (doc.kpis || []).filter((k) => k.hostType === hostType && k.hostId === hostId).map((k) => k.id);
    doc.kpis = (doc.kpis || []).filter((k) => !(k.hostType === hostType && k.hostId === hostId));
    doc.kpiUpdates = (doc.kpiUpdates || []).filter((u) => kids.indexOf(u.kpiId) === -1);
    return kids.length;
  }

  /* ======================================================= row actions */
  function openEdit(C, ctx, kpiId) {
    const doc = docOf(C, ctx);
    const k = (doc.kpis || []).find((x) => x.id === kpiId);
    if (!k) return;
    if (k.pull && typeof PULL !== 'undefined') { PULL.openEdit(C, ctx, k); return; }
    if (isMember(k)) openOverride(C, ctx, kpiId);
    else openTarget(C, ctx, { type: k.hostType, id: k.hostId }, kpiId);
  }
  function del(C, ctx, kpiId) {
    if (!C.guard()) return;
    const doc = docOf(C, ctx), P = buildPool(C, ctx);
    const k = (doc.kpis || []).find((x) => x.id === kpiId);
    if (!k) return;
    if (k.orderId && typeof ORDERS !== 'undefined' && ORDERS.targetLock(C, k)) { C.toast(ORDERS.targetLock(C, k), 'info'); return; }
    if (planRefuse(C, k.hostType, k.objectiveId || ctx.objId)) return;
    const kids = RD.childrenOf(kpiId, P).length;
    if (kids) { C.toast('This KPI defines a linked metric — unlink its members first (' + plural(kids, 'KPI links', 'KPIs link') + ' to it).', 'err'); return; }
    const nm = RD.kpiName(k, P) || 'this KPI';
    const isGate = k.hostType === 'stageGate';
    const nRead = ownReadings(doc, kpiId).length;
    const borrowers = (doc.kpis || []).filter((x) => x.readsFrom === kpiId).length;
    const feeds = P.filter((x) => x.hostType === 'milestone' && (x.sources || []).indexOf(kpiId) >= 0).map((x) => '“' + (RD.kpiName(x, P) || x.id) + '”');
    const rdr = typeof C.srcReadersText === 'function' ? C.srcReadersText([kpiId]) : { text: '', n: 0 };   // December 8: Product spec reads it
    const docKey = ctx.docKey;
    const okr = kpiOkrFeed(C, k);   // layered OKRs: a KPI that feeds a key result above stops feeding it
    UNDO.ask(C, !nRead && !borrowers && !feeds.length && !rdr.n && !okr, {
      title: 'Delete “' + nm + '”?',
      body: (nRead ? 'Its ' + plural(nRead, 'reading') + ' will be deleted too. ' : 'It has no readings. ') +
        (borrowers ? plural(borrowers, 'other KPI borrows', 'other KPIs borrow') + ' its sample and will have no readings. ' : '') +
        (feeds.length ? 'The milestone target ' + F.list(feeds) + ' reads its value from this KPI. ' : '') + (rdr.n ? rdr.text + (rdr.n === 1 ? ' reads' : ' read') + ' its value from this KPI and will stop. ' : '') + (okr ? okr.text + ' ' : '') + UNDO.SAY,
      ok: isGate ? 'Delete target' : 'Delete KPI', danger: true,
      onOk: () => {
        const ok = C.mutate((D) => {
          const d2 = D.docs[docKey] || doc;
          const i = (d2.kpis || []).findIndex((x) => x.id === kpiId);
          if (i < 0) return false;
          d2.kpis.splice(i, 1);
          d2.kpiUpdates = (d2.kpiUpdates || []).filter((u) => u.kpiId !== kpiId);
          if (okr) RD.okrDropLinks(D.portfolio, [], [kpiId]);
        }, UNDO.gone(UNDO.q(nm), UNDO.its([[nRead, 'reading']]), 'kpi:' + kpiId));
        if (ok) {
          const top = C.sheet();
          if (top && (top.kind === 'kpi.target' || top.kind === 'kpi.override') && top.data && top.data.kpiId === kpiId) C.closeSheet();
          if (C.state.kpi_rd && C.state.kpi_rd.id === kpiId) closeDrawer(C);
        }
      }
    });
  }
  /* layered OKRs (December 7): the key result above this KPI feeds, if any (My Projects never writes the plan) */
  function kpiOkrFeed(C, k) {
    if (typeof OKRL === 'undefined' || APP === 'mine' || !k || k.hostType !== 'keyResult') return null;
    const o = OKRL.obj(C, k.objectiveId), p = o ? RD.okrParentOf(o) : null;
    const f = p ? p.feeds.find((x) => x.kpiId === k.id) : null;
    if (!f) return null;
    const pkr = OKRL.kr(C, f.krId), top = OKRL.obj(C, p.objectiveId);
    return { text: 'It feeds ' + OKRL.krTag(C, pkr) + ' “' + (pkr ? pkr.statement : '') + '” of “' + (top ? top.statement : '') + '”; that link goes too.' };
  }
  function unlink(C, ctx, kpiId) {
    if (!C.guard()) return;
    const m0 = (docOf(C, ctx).kpis || []).find((k) => k.id === kpiId);
    if (m0 && planRefuse(C, m0.hostType, m0.objectiveId || ctx.objId)) return;
    const q = UNDO.q(m0 ? RD.kpiName(m0, buildPool(C, ctx)) || kpiId : kpiId);
    const ok = C.mutate((D) => {
      const doc = D.docs[ctx.docKey] || docOf(C, ctx);
      const m = (doc.kpis || []).find((k) => k.id === kpiId);
      if (!m || !isMember(m)) return false;
      /* keep what the row showed: name, direction, unit, the target it scored against, and the metric's type */
      unlinkRec(m, buildPool(C, ctx));
    }, { msg: q + ' unlinked.', undo: { back: q + ' is linked again.', item: 'kpi:' + kpiId } });
    if (ok) {
      const top = C.sheet();
      if (top && top.kind === 'kpi.override' && top.data && top.data.kpiId === kpiId) C.closeSheet();
    }
  }

  /* ========================================================= target sheet */
  function draftFrom(pk) {
    const obj = pk && pk.target != null && typeof pk.target === 'object' ? pk.target : null;
    return {
      name: pk ? (pk.name || '') : '',
      type: pk ? (pk.targetType || 'demonstration') : 'demonstration',
      dir: (pk && pk.direction === 'range') ? 'range' : (pk && pk.direction === 'down') ? 'decrease' : 'increase',
      target: (pk && pk.target != null && typeof pk.target !== 'object') ? String(pk.target) : '',
      rangeLo: obj && obj.lo != null ? String(obj.lo) : '',
      rangeHi: obj && obj.hi != null ? String(obj.hi) : '',
      rangeMode: (pk && pk.rangeSpec && pk.rangeSpec.mode === 'pct') ? 'pct' : 'minmax',
      rangeCenter: (pk && pk.rangeSpec && pk.rangeSpec.center != null) ? String(pk.rangeSpec.center) : '',
      rangePct: (pk && pk.rangeSpec && pk.rangeSpec.pct != null) ? String(pk.rangeSpec.pct) : '',
      unit: (pk && pk.unit) ? pk.unit : '',
      statistic: (pk && pk.statistic) ? pk.statistic : 'average',
      readCount: (pk && pk.readCount != null && pk.readCount !== '') ? String(pk.readCount) : '',
      readsFrom: (pk && pk.readsFrom) ? pk.readsFrom : ''
    };
  }
  function openTarget(C, ctx, host, kpiId, opts) {
    opts = opts || {};
    host = host || {};
    const doc = docOf(C, ctx);
    const pending = host.id === '__pending__' || typeof opts.onSave === 'function';   // also a draft in Revise plan (December 21)
    if (!pending && !C.guard()) return;
    const pk = kpiId ? (doc.kpis || []).find((k) => k.id === kpiId) : null;
    if (pk && pk.pull && typeof PULL !== 'undefined') { PULL.openEdit(C, ctx, pk); return; }   // a pulled KPI has its own sheet
    if (pk && pk.orderId && typeof ORDERS !== 'undefined' && ORDERS.targetLock(C, pk)) { C.toast(ORDERS.targetLock(C, pk), 'info'); return; }   // from an order's requirements (mods/ord)
    if (!pending && planRefuse(C, host.type, (pk && pk.objectiveId) || ctx.objId)) return;
    if (pk && isMember(pk)) { openOverride(C, ctx, pk.id); return; }   // a linked KPI's target is edited as an override
    const d = draftFrom(pk || opts.value || null);
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    C[fn]('kpi.target', {
      host: { type: host.type, id: host.id }, kpiId: pk ? pk.id : '', objId: ctx.objId, docKey: ctx.docKey,
      pending, onSave: typeof opts.onSave === 'function' ? opts.onSave : null, editing: !!(pk || opts.value),
      hint: opts.hint || '', selfId: opts.selfId || '', follow: pk ? pk.follow || null : opts.follow || null
    }, d, pk && !pending ? (X, at) => openTarget(X, at(ctx.objId), host, pk.id, opts) : null);
  }
  function parseCount(v) { const s = String(v == null ? '' : v).trim(); if (s === '') return ''; return K.num(s); }
  function validateTarget(d) {
    if (!String(d.name || '').trim()) return 'Give the target a name.';
    if (d.type === 'statistical') {
      const rc = parseCount(d.readCount);
      if (rc !== '' && (rc == null || rc < 1 || Math.floor(rc) !== rc)) return 'Read count must be a whole number, 1 or more (or blank).';
    }
    if (d.type !== 'binary') {
      const t = (x) => String(x == null ? '' : x).trim();
      if (d.dir === 'range') {
        if (d.rangeMode === 'pct') {
          const c = t(d.rangeCenter), p = t(d.rangePct);
          if ((c === '') !== (p === '')) return 'Enter both the average and the width %, or leave both blank.';
          if (c !== '' && (K.num(c) == null || K.num(p) == null)) return 'Use numbers for the average and the width %, like 8 and 50.';
        } else {
          const lo = t(d.rangeLo), hi = t(d.rangeHi);
          if ((lo === '') !== (hi === '')) return 'Enter both the minimum and the maximum, or leave both blank.';
          if (lo !== '' && (K.num(lo) == null || K.num(hi) == null)) return 'Use numbers for the minimum and the maximum, like 6 and 10.';
        }
      } else if (t(d.target) !== '' && K.num(d.target) == null) return 'Use a number for the target, like 1.85.';
    }
    return '';
  }
  function rangeFromDraft(d) {
    if (d.rangeMode === 'pct') {
      const c = K.num(d.rangeCenter), p = K.num(d.rangePct);
      if (c == null || p == null) return null;
      const half = Math.abs(c * p / 100) / 2;                       // width = pct% OF the average; the band straddles it
      return { lo: c - half, hi: c + half, spec: { mode: 'pct', center: c, pct: p } };
    }
    const lo = K.num(d.rangeLo), hi = K.num(d.rangeHi);
    if (lo == null || hi == null) return null;
    return { lo: Math.min(lo, hi), hi: Math.max(lo, hi), spec: null };
  }
  function rangePreview(d) {
    const r = rangeFromDraft(d);
    if (!r) return 'Enter both values.';
    const w = r.hi - r.lo;
    return 'Full credit from ' + fmtNum(r.lo) + ' to ' + fmtNum(r.hi) + (w ? ' (width ' + fmtNum(w) + ')' : '') + '; zero one width outside.';
  }
  /* direction / target / rangeSpec onto a KPI or draft target, as today's applyDirTarget */
  function applyDirTarget(k, d) {
    if (d.dir === 'range') {
      const r = rangeFromDraft(d);
      k.direction = 'range';
      k.target = r ? { lo: r.lo, hi: r.hi } : null;
      if (r && r.spec) k.rangeSpec = r.spec; else delete k.rangeSpec;
      return;
    }
    k.direction = d.dir === 'decrease' ? 'down' : 'up';
    const t = String(d.target == null ? '' : d.target).trim();
    k.target = t === '' ? null : K.num(t);
    delete k.rangeSpec;
  }
  function applyTarget(pk, d) {
    pk.name = String(d.name).trim();
    if (pk.follow) { applyDirTarget(pk, d); pk.unit = String(d.unit || '').trim() || null; return pk; }   // how it reads its samples is set under Samples (mods/port)
    pk.targetType = d.type;
    if (d.type === 'binary') {
      pk.direction = null; pk.target = null; pk.unit = null;
      delete pk.statistic; delete pk.readCount; delete pk.readsFrom; delete pk.rangeSpec;
      return pk;
    }
    applyDirTarget(pk, d);
    pk.unit = String(d.unit || '').trim() || null;
    if (d.type === 'statistical') {
      pk.statistic = d.statistic || 'average';
      pk.readCount = parseCount(d.readCount);
      if (d.readsFrom) pk.readsFrom = d.readsFrom; else delete pk.readsFrom;
    } else { delete pk.statistic; delete pk.readCount; delete pk.readsFrom; }
    return pk;
  }
  function saveTarget(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.target') return;
    const d = sh.d || {}, data = sh.data || {}, host = data.host || {};
    const err = validateTarget(d);
    if (err) { C.sheetErr(err); return; }
    const isGate = host.type === 'stageGate';
    if (data.pending) {
      const t = applyTarget({}, d);
      const cb = data.onSave;
      C.closeSheet();
      if (cb) cb(t);
      C.toast(data.hint ? (data.editing ? 'Target changed in the draft.' : 'Target added to the draft.') : data.editing ? 'Target updated.' : 'Target added. It’s saved with the gate.', 'ok');
      return;
    }
    if (planRefuse(C, host.type, data.objId || ctx.objId)) return;   // locked while the sheet was open
    let gone = false;
    const ok = C.mutate((D) => {
      const doc = D.docs[data.docKey] || docOf(C, ctx);
      if (!Array.isArray(doc.kpis)) doc.kpis = [];
      let pk = data.kpiId ? doc.kpis.find((k) => k.id === data.kpiId) : null;
      if (data.kpiId && !pk) { gone = true; return false; }
      if (!pk) {
        const id = RD.allocId('kpi', data.objId, doc.kpis.map((x) => x.id));
        pk = { id, objectiveId: data.objId, hostType: host.type, hostId: host.id, groupId: null, isDefiner: true };
        doc.kpis.push(pk);
      }
      applyTarget(pk, d);
    }, { msg: isGate ? 'Gate target saved.' : 'KPI saved.' });
    if (gone) { C.sheetErr('This KPI was deleted in the meantime. Close this panel.'); return; }
    if (ok) C.closeSheet();
  }
  function readsFromOptions(C, ctx, objId, selfId, cur) {
    const doc = docOf(C, ctx), P = pool(C, ctx);
    const holders = (doc.kpis || []).filter((k) => k.id !== selfId && !k.readsFrom && !k.pull &&   // a pulled KPI has no sample to borrow
      (k.targetType === 'statistical' || ((RD.definerOf(k, P) || {}).targetType === 'statistical')));
    const nm = (k) => RD.kpiName(k, P) || k.id;
    const out = [{ v: '', label: 'Own readings', dis: false }];
    const IND = '    ';
    const krG = [];
    krsOf(doc, objId).forEach((kr) => {
      const ks = holders.filter((k) => k.hostType === 'keyResult' && k.hostId === kr.id);
      if (ks.length) krG.push({ label: krLabel(doc, kr) + ' — ' + clip(kr.statement || kr.id, 40), kpis: ks });
    });
    if (krG.length) {
      out.push({ v: '__sec_kr', label: 'Key results', dis: true });
      krG.forEach((g, i) => { out.push({ v: '__kr_' + i, label: IND + g.label, dis: true }); g.kpis.forEach((k) => out.push({ v: k.id, label: IND + IND + nm(k), dis: false })); });
    }
    const sgG = [];
    sortByDue((doc.stageGates || []).filter((g) => g.objectiveId === objId)).forEach((g) => {
      const ks = holders.filter((k) => k.hostType === 'stageGate' && k.hostId === g.id);
      if (ks.length) sgG.push({ label: gateLabel(doc, g) + ' — ' + (g.name || g.id), kpis: ks });
    });
    if (sgG.length) {
      out.push({ v: '__sec_sg', label: 'Stage-gates', dis: true });
      sgG.forEach((g, i) => { out.push({ v: '__sg_' + i, label: IND + g.label, dis: true }); g.kpis.forEach((k) => out.push({ v: k.id, label: IND + IND + nm(k), dis: false })); });
    }
    if (cur && !out.some((o) => o.v === cur)) out.push({ v: cur, label: 'Another sample (' + cur + ')', dis: false });
    return out;
  }
  function targetVM(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.target') return null;
    const d = sh.d || {}, data = sh.data || {}, host = data.host || {};
    const isGate = host.type === 'stageGate';
    const isStat = d.type === 'statistical', isBin = d.type === 'binary', isRange = d.dir === 'range';
    const isPct = d.rangeMode === 'pct';
    const set = (f) => (e) => C.setDraft({ [f]: e && e.target ? e.target.value : e });
    const seg = (opts, cur, field) => opts.map((o) => ({ label: o[1], on: cur === o[0] ? 'true' : 'false', pick: () => C.setDraft({ [field]: o[0] }) }));
    const ro = C.isRo() && !data.pending;
    const editingExisting = !!data.kpiId;
    const noun = isGate ? 'target' : 'KPI';
    return {
      title: data.editing ? (isGate ? 'Edit gate target' : 'Edit KPI') : (isGate ? 'Add gate target' : 'Add KPI'),
      sub: hostTitle(C, ctx, host),
      /* leads, the CTO and the CEO: "Readings: Posted here | Pulled from other work" on a new KPI or target (mods/pull) */
      pulledSeg: typeof PULL !== 'undefined' ? PULL.tgSeg(C, ctx, sh) : null,
      ro,
      name: d.name || '', onName: set('name'),
      types: seg([['demonstration', 'Demonstration'], ['statistical', 'Statistical'], ['binary', 'Binary (pass or fail)']], d.type, 'type'),
      follow: data.follow ? 'Reads ' + RD.portal.whatText(data.follow) + ' from the Analysis Portal, ' + RD.portal.howText(data.follow, isGate) + '. That is set under Samples.' : '', typed: !data.follow,
      typeHint: isBin ? 'A reading of 1 or more passes; 0 fails.' : isStat ? 'Scores a statistic over a sample of readings.' : 'Scores the latest reading against the target.',
      isStat: isStat && !data.follow, isBin, notBin: !isBin, isRange, showTarget: !isBin && !isRange, isPct, isMinMax: !isPct,
      readCount: d.readCount == null ? '' : String(d.readCount), onReadCount: set('readCount'),
      statistic: d.statistic || 'average', onStatistic: set('statistic'),
      statOpts: STAT_OPTS.map((o) => ({ v: o[0], label: o[1] })),
      readsFrom: d.readsFrom || '', onReadsFrom: (e) => { const v = e && e.target ? e.target.value : ''; if (String(v).indexOf('__') === 0) return; C.setDraft({ readsFrom: v }); },
      readsFromOpts: readsFromOptions(C, ctx, data.objId, data.kpiId || data.selfId || '', d.readsFrom),
      dirs: seg([['increase', 'Increase'], ['decrease', 'Decrease'], ['range', 'Range']], d.dir, 'dir'),
      dirHint: isRange ? 'Full credit inside the band, falling to zero one band-width outside.' : d.dir === 'decrease' ? 'Lower is better: at or below the target scores 100.' : 'Higher is better: the score is the reading as a share of the target.',
      target: d.target == null ? '' : String(d.target), onTarget: set('target'),
      rangeModes: seg([['minmax', 'Min / max'], ['pct', 'Average ± width %']], d.rangeMode || 'minmax', 'rangeMode'),
      rangeLo: d.rangeLo || '', onRangeLo: set('rangeLo'), rangeHi: d.rangeHi || '', onRangeHi: set('rangeHi'),
      rangeCenter: d.rangeCenter || '', onRangeCenter: set('rangeCenter'), rangePct: d.rangePct || '', onRangePct: set('rangePct'),
      preview: rangePreview(d),
      unit: d.unit || '', onUnit: set('unit'),
      hint: data.hint ? data.hint : data.follow ? '' : data.pending ? 'This target is saved when you add the gate.' : 'Readings are posted from ' + (isGate ? 'the gate’s target table' : host.type === 'task' ? 'Record readings on the Overview' : 'this key result’s KPI table') + '; statistical targets aggregate the current batch.',
      saveLabel: 'Save ' + noun,
      save: () => saveTarget(C, ctx),
      canDelete: editingExisting && !ro,
      delLabel: 'Delete ' + noun,
      del: () => del(C, ctx, data.kpiId),
      onKey: (e) => { if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); saveTarget(C, ctx); } }
    };
  }

  /* ========================================================= link sheet */
  function openLink(C, ctx, host, opts) {
    const dr = opts && opts.draft ? opts.draft : null;   // Revise plan's draft (December 21): linked with the revision
    if (!dr && !C.guard()) return;
    host = host || {};
    if (!dr && planRefuse(C, host.type, ctx.objId)) return;
    const P = buildPool(C, ctx);
    const cands = linkCandidates(C, ctx, host, ctx.objId, P, dr ? dr.skip : null);
    const ordered = linkTree(C, ctx, host, ctx.objId, cands, P).filter((x) => !x.isHead);
    const first = ordered.length ? P.find((k) => k.id === ordered[0].id) : null;
    const rel = first ? defaultLinkType(parentLevelOf(pf(C), first), host.type) : 'contribute';
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    C[fn]('kpi.link', { host: { type: host.type, id: host.id }, objId: dr && dr.objId ? dr.objId : ctx.objId, docKey: ctx.docKey, draft: dr }, { pick: first ? first.id : '', rel });
  }
  function linkTree(C, ctx, host, objId, cands, P) {
    const Pf = pf(C), doc = docOf(C, ctx);
    /* where a milestone sits for this objective: its own initiative when the milestone is in it, else the nearest one
       above it that it is in (December 17) */
    const oo = objById(Pf, host.type === 'initiative' ? null : objId), myInit = oo ? oo.initiativeId : null;
    const chain = myInit ? [myInit].concat(RD.initAncestors(Pf, myInit)) : [];
    const msHome = (m) => { if (!m) return null; const ids = RD.msInitIds(m); return chain.find((x) => ids.indexOf(x) >= 0) || ids[0]; };
    const items = [];
    const pad = (n) => 'padding-left: ' + (10 + n * 18) + 'px';
    const hdr = (depth, label) => items.push({ isHead: true, label, pad: pad(depth), id: '', sub: '', on: false, pick: null, cls: 'kpi-th' });
    const opt = (k, depth) => {
      const u = RD.kpiUnit(k, P);
      const def = RD.definerOf(k, P) || k;
      const isBin = def.targetType === 'binary';
      const ms = k.hostType === 'milestone' ? (Pf.milestones || []).find((m) => m.id === k.hostId) : null;
      const up = chainText(C, ctx, k, P);
      const also = ms && RD.msInitIds(ms).length > 1 ? RD.msInitIds(ms).filter((x) => x !== msHome(ms)).map((x) => { const ii = (Pf.initiatives || []).find((i) => i.id === x); return ii ? ii.name : x; }) : [];
      const sub = critText(RD.kpiDirection(k, P), RD.effTarget(k, P), u, isBin) + (k.hostType === 'milestone' ? ', milestone ' + (ms ? ms.name : k.hostId) + (also.length ? ', also in ' + F.list(also) : '') : '') +
        (up ? ', links to ' + up : '');
      items.push({ isHead: false, id: k.id, label: (RD.kpiName(k, P) || k.id) + (u ? ' (' + u + ')' : ''), sub, pad: pad(depth), on: false, pick: null, cls: 'kpi-opt' });
    };
    const byInit = [], byProd = {}, byModel = {}, byComp = {}, byKr = {}, bySg = {};
    cands.forEach((d) => {
      if (d.hostType === 'initiative' || d.hostType === 'milestone') byInit.push(d);
      else if (d.hostType === 'product') (byProd[d.hostId] = byProd[d.hostId] || []).push(d);
      else if (d.hostType === 'keyResult' && modelById(Pf, d.objectiveId)) (byModel[d.objectiveId] = byModel[d.objectiveId] || []).push(d);
      else if (d.hostType === 'component') { const m = d.objectiveId; byComp[m] = byComp[m] || {}; (byComp[m][d.hostId] = byComp[m][d.hostId] || []).push(d); }
      else if (d.hostType === 'keyResult') (byKr[d.hostId] = byKr[d.hostId] || []).push(d);
      else if (d.hostType === 'stageGate') (bySg[d.hostId] = bySg[d.hostId] || []).push(d);
    });
    const modelIds = Array.from(new Set(Object.keys(byModel).concat(Object.keys(byComp))));
    const prodModels = {}, looseModels = [];
    modelIds.forEach((mid) => { const m = modelById(Pf, mid), p = m && m.productId; if (p) (prodModels[p] = prodModels[p] || []).push(mid); else looseModels.push(mid); });
    const productIds = Array.from(new Set(Object.keys(byProd).concat(Object.keys(prodModels))));
    const compName = (cid) => { let nm = cid; Object.keys(C.D.spec || {}).forEach((id) => { const c = ((C.D.spec[id] || {}).stageGates || []).find((g) => g.id === cid); if (c) nm = c.name || c.id; }); return nm; };
    const renderModel = (mid, depth) => {
      const m = modelById(Pf, mid);
      hdr(depth, 'Model: ' + (m ? m.name : mid));
      (byModel[mid] || []).forEach((d) => opt(d, depth + 1));
      const comps = byComp[mid] || {};
      Object.keys(comps).forEach((cid) => { hdr(depth + 1, 'Component: ' + compName(cid)); comps[cid].forEach((d) => opt(d, depth + 2)); });
    };
    const O = host.type === 'initiative' ? null : objId;
    const o = objById(Pf, O);
    const initId = o ? o.initiativeId : null;
    const ini = initId ? (Pf.initiatives || []).find((i) => i.id === initId) : null;
    const hasAny = byInit.length || productIds.length || looseModels.length || Object.keys(byKr).length || Object.keys(bySg).length;
    let base = 0;
    if (initId && hasAny) { hdr(0, 'Initiative: ' + (ini ? ini.name : initId)); base = 1; }
    /* its initiative's, then each initiative's above it, under a heading of its own (December 17, E-1 A) */
    const ups = initId ? RD.initAncestors(Pf, initId) : [];
    const whose = (d) => d.hostType === 'initiative' ? d.hostId : msHome((Pf.milestones || []).find((m) => m.id === d.hostId));
    byInit.filter((d) => ups.indexOf(whose(d)) < 0).forEach((d) => opt(d, base));
    ups.forEach((uid, n) => {
      const list = byInit.filter((d) => whose(d) === uid);
      if (!list.length) return;
      const u = (Pf.initiatives || []).find((i) => i.id === uid);
      hdr(base, (n === 0 ? 'Initiative above it: ' : 'Initiative above that: ') + (u ? u.name : uid));
      list.forEach((d) => opt(d, base + 1));
    });
    productIds.forEach((pid) => {
      const p = productById(Pf, pid);
      hdr(base, 'Product: ' + (p ? p.name : pid));
      (byProd[pid] || []).forEach((d) => opt(d, base + 1));
      (prodModels[pid] || []).forEach((mid) => renderModel(mid, base + 1));
    });
    looseModels.forEach((mid) => renderModel(mid, base));
    if (Object.keys(byKr).length || Object.keys(bySg).length) {
      hdr(base, 'Objective: ' + (o ? clip(o.statement || O, 90) : (O || '—')));
      Object.keys(byKr).forEach((krId) => {
        const kr = (doc.keyResults || []).find((x) => x.id === krId);
        hdr(base + 1, kr ? krLabel(doc, kr) + ' — ' + clip(kr.statement || kr.id, 90) : krId);
        byKr[krId].forEach((d) => opt(d, base + 2));
      });
      Object.keys(bySg).forEach((gid) => {
        const g = (doc.stageGates || []).find((x) => x.id === gid);
        hdr(base + 1, g ? gateLabel(doc, g) + ' — ' + clip(g.name || g.id, 90) : gid);
        bySg[gid].forEach((d) => opt(d, base + 2));
      });
    }
    return items;
  }
  /* the kinds of metric the sheet offers, each a filter chip when two or more are offered (December 17, K-1 A) */
  const LINK_KINDS = [{ k: 'initiative', label: 'Initiatives' }, { k: 'milestone', label: 'Milestones' }, { k: 'product', label: 'Products' },
    { k: 'model', label: 'Models' }, { k: 'keyResult', label: 'Key results' }, { k: 'stageGate', label: 'Stage-gates' }];
  function linkKind(Pf, d) {
    if (d.hostType === 'component' || (d.hostType === 'keyResult' && modelById(Pf, d.objectiveId))) return 'model';   // a model's specifications and its components
    return d.hostType;
  }
  function linkVM(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.link') return null;
    const data = sh.data || {}, d = sh.d || {}, host = data.host || {};
    const P = pool(C, ctx), Pf = pf(C), doc = docOf(C, ctx);
    const cands = linkCandidates(C, ctx, host, data.objId, P, data.draft ? data.draft.skip : null);
    /* one kind at a time; the lit chip again, or All, shows every one (K-1 A) */
    const kinds = LINK_KINDS.map((x) => Object.assign({ n: cands.filter((c) => linkKind(Pf, c) === x.k).length }, x)).filter((x) => x.n);
    const kf = kinds.length > 1 && kinds.some((x) => x.k === data.kf) ? data.kf : '';
    /* a chip that hides the pick clears it: Link waits for a pick in view */
    const chip = (k, label, n) => ({ label: label, n: String(n), on: kf === k ? 'true' : 'false', cls: 'chip' + (kf === k ? ' on' : ''),
      pick: () => { const nk = kf === k ? '' : k, pk = d.pick; C.setSheetData({ kf: nk }); if (nk && pk && !cands.some((c) => c.id === pk && linkKind(Pf, c) === nk)) C.setDraft({ pick: '' }); } });
    const chips = kinds.length > 1 ? [chip('', 'All', cands.length)].concat(kinds.map((x) => chip(x.k, x.label, x.n))) : [];
    const items = linkTree(C, ctx, host, data.objId, kf ? cands.filter((c) => linkKind(Pf, c) === kf) : cands, P).map((it) => {
      if (it.isHead) return it;
      const on = d.pick === it.id;
      return Object.assign({}, it, {
        on, cls: 'kpi-opt' + (on ? ' on' : ''),
        pick: () => {
          const def = P.find((k) => k.id === it.id);
          C.setDraft({ pick: it.id, rel: def ? defaultLinkType(parentLevelOf(Pf, def), host.type) : 'contribute' });
        }
      });
    });
    const picked = d.pick ? P.find((k) => k.id === d.pick) : null;
    const rel = d.rel || 'contribute';
    const prio = picked ? nextLinkPriority(doc, P, picked.id) : 0;
    const up = picked ? chainText(C, ctx, picked, P) : '';
    const own = picked ? ownAbove(C, ctx, picked, rel, P) : { list: [], here: [] };
    return {
      title: 'Link a metric',
      sub: hostTitle(C, ctx, host),
      items, none: !cands.length, has: cands.length > 0, chips, hasChips: chips.length > 0,
      rels: ['contribute', 'direct', 'specification'].map((t) => ({ label: F.cap(t), on: rel === t ? 'true' : 'false', pick: () => C.setDraft({ rel: t }) })),
      relHint: REL_HINT[rel] || '',
      prio: picked ? 'This link gets priority ' + prio + ': when several linked KPIs report into the same metric, the newest link wins ties.' : '',
      hasPrio: !!picked,
      pickedText: picked ? 'Links to ' + hostLabel(C, ctx, picked) + (up ? ', then ' + up : '') + '.' : '',
      hasOwn: own.list.length > 0, ownText: ownAboveText(own),
      canClear: own.here.length > 0, clr: !!d.clr, onClr: (e) => C.setDraft({ clr: !!(e && e.target ? e.target.checked : !d.clr) }),
      clrLabel: own.here.length ? 'Clear ' + F.list(own.here.map((x) => (x.n === 1 ? 'the reading' : 'the ' + x.n + ' readings') + ' posted on ' + x.where)) + (data.draft ? ' when the revision commits' : ' as I link') : '',
      canLink: !!picked && !C.isRo(),
      linkLabel: data.draft ? 'Link in the draft' : 'Link',
      isDraft: !!data.draft, draftHint: data.draft ? data.draft.hint || '' : '',
      link: () => doLink(C, ctx)
    };
  }
  function doLink(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.link') return;
    const data = sh.data || {}, d = sh.d || {}, host = data.host || {};
    if (!data.draft && !C.guard()) return;
    const P = buildPool(C, ctx);
    const def = d.pick ? P.find((k) => k.id === d.pick) : null;
    if (!def) { C.sheetErr('Pick a metric to link to.'); return; }
    const type = d.rel || defaultLinkType(parentLevelOf(pf(C), def), host.type);
    const doc = C.D.docs[data.docKey] || docOf(C, ctx);
    const objScope = host.type === 'initiative' ? null : data.objId;
    const id = RD.allocId('kpi', objScope || host.id, (doc.kpis || []).map((x) => x.id));
    if (RD.wouldCreateCycle(id, def.id, P)) { C.sheetErr('That link would create a cycle — choose a different target.'); return; }
    const prio = nextLinkPriority(doc, P, def.id);
    const label = hostLabel(C, ctx, def);
    const clear = d.clr ? ownAbove(C, ctx, def, type, P).here : [];
    const clearIds = new Set(clear.map((x) => x.id));
    const nClear = clear.reduce((a, x) => a + x.n, 0);
    if (data.draft) {
      C.closeSheet();
      if (data.draft.onSave) data.draft.onSave({ linkParent: def.id, linkType: type, linkPriority: prio, clear: Array.from(clearIds) });
      C.toast('Linked to ' + label + ' (' + type + ') in the draft.' + (nClear ? ' ' + plural(nClear, 'reading') + ' posted on ' + F.list(clear.map((x) => x.where)) + ' will be cleared with it.' : ''), 'ok');
      return;
    }
    if (planRefuse(C, host.type, data.objId)) return;
    const ok = C.mutate((D) => {
      const d2 = D.docs[data.docKey] || doc;
      if (!Array.isArray(d2.kpis)) d2.kpis = [];
      d2.kpis.push({ id, objectiveId: objScope, hostType: host.type, hostId: host.id, linkParent: def.id, linkType: type, linkPriority: prio, name: null, direction: null, unit: null, target: null, order: 0 });
      if (clearIds.size) d2.kpiUpdates = (d2.kpiUpdates || []).filter((u) => !clearIds.has(u.kpiId));
    }, nClear ? { msg: 'Linked to ' + label + ' (' + type + '). Cleared ' + plural(nClear, 'reading') + ' posted on ' + F.list(clear.map((x) => x.where)) + '.', undo: { back: 'Not linked any more. ' + UNDO.n1(nClear, 'reading') + (nClear === 1 ? ' is' : ' are') + ' back.' } }
      : { msg: 'Linked to ' + label + ' (' + type + ').' });
    if (ok) C.closeSheet();
  }

  /* ======================================================= override sheet */
  function openOverride(C, ctx, kpiId, opts) {
    const dr = opts && opts.draft ? opts.draft : null;   // Revise plan's draft (December 21): saved with the revision
    if (!dr && !C.guard()) return;
    const doc = docOf(C, ctx);
    const rec = dr ? Object.assign({}, dr.rec) : (doc.kpis || []).find((k) => k.id === kpiId);
    if (!rec) return;
    if (!dr && planRefuse(C, rec.hostType, rec.objectiveId || ctx.objId)) return;
    const own = rec.target;
    if (dr) {
      const fn0 = C.sheet() ? 'pushSheet' : 'openSheet';
      C[fn0]('kpi.override', { kpiId: dr.id || '', docKey: ctx.docKey, draft: dr }, {
        name: rec.localName != null ? String(rec.localName) : '',
        target: (own != null && typeof own !== 'object') ? String(own) : '',
        lo: (own && typeof own === 'object' && own.lo != null) ? String(own.lo) : '',
        hi: (own && typeof own === 'object' && own.hi != null) ? String(own.hi) : ''
      });
      return;
    }
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    C[fn]('kpi.override', { kpiId, docKey: ctx.docKey }, {
      name: rec.localName != null ? String(rec.localName) : '',
      target: (own != null && typeof own !== 'object') ? String(own) : '',
      lo: (own && typeof own === 'object' && own.lo != null) ? String(own.lo) : '',
      hi: (own && typeof own === 'object' && own.hi != null) ? String(own.hi) : ''
    }, (X, at) => openOverride(X, at(ctx.objId), kpiId));
  }
  function overrideVM(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.override') return null;
    const data = sh.data || {}, d = sh.d || {};
    const doc = docOf(C, ctx), P = pool(C, ctx);
    const dr = data.draft || null;
    const live0 = (doc.kpis || []).find((k) => k.id === data.kpiId);
    const rec = dr ? Object.assign(live0 ? Object.assign({}, live0) : { id: '__draft__', objectiveId: dr.objId, hostType: dr.host.type, hostId: dr.host.id }, K.clone(dr.rec)) : live0;
    if (!rec) return { title: 'Linked KPI', sub: 'This KPI no longer exists.', gone: true, live: false, info: '', name: '', onName: null, ph: '', isRange: false, notRange: false, target: '', onTarget: null, lo: '', hi: '', onLo: null, onHi: null, isDirect: false, directNote: '', save: null, unlink: null, del: null, delLabel: 'Delete KPI', inhText: '', ro: true, showTarget: false, showRange: false, canEdit: false };
    const dir = RD.kpiDirection(rec, P), unit = RD.kpiUnit(rec, P) || '';
    const lk = RD.linkOf(rec, P);
    const parent = lk.parent ? P.find((k) => k.id === lk.parent) : null;
    const def = RD.definerOf(rec, P);
    const inhT = parent ? RD.effTarget(parent, P) : null;
    const isBin = (def || {}).targetType === 'binary';
    const srcName = RD.kpiSourceName(rec, P) || '';
    const isDirect = lk.type === 'direct';
    const set = (f) => (e) => C.setDraft({ [f]: e && e.target ? e.target.value : e });
    return {
      title: 'Linked KPI', sub: RD.kpiName(rec, P) || srcName, gone: false, live: true,
      info: 'Inherits “' + srcName + '” (' + dirWord(dir) + (unit ? ', ' + unit : '') + ') from ' + hostLabel(C, ctx, def) +
        (parent && def && parent.id !== def.id ? ', through ' + F.list(chainUp(parent, P).filter((x) => x.id !== def.id).map((x) => hostLabel(C, ctx, x))) : '') +
        '. Link: ' + lk.type + ', priority ' + (lk.priority || 0) + '.',
      inhText: 'Inherited target: ' + critText(dir, inhT, unit, isBin) + '.',
      name: d.name || '', onName: set('name'), ph: srcName,
      isRange: dir === 'range', notRange: dir !== 'range',
      target: d.target || '', onTarget: set('target'), lo: d.lo || '', hi: d.hi || '', onLo: set('lo'), onHi: set('hi'),
      isDirect, directNote: 'A direct link always shows the parent’s target, so an override has no effect here.',
      ro: C.isRo(),
      noTarget: isBin,
      showTarget: !isDirect && !isBin && dir !== 'range',
      showRange: !isDirect && !isBin && dir === 'range',
      canEdit: !C.isRo(),
      isDraft: !!dr, draftHint: dr ? dr.hint || '' : '',
      canUnlink: !C.isRo() && !(dr && !dr.id),
      save: () => saveOverride(C, ctx),
      unlink: () => { if (dr) { C.closeSheet(); if (dr.onUnlink) dr.onUnlink(); return; } unlink(C, ctx, rec.id); },
      del: () => { if (dr) { C.closeSheet(); if (dr.onRemove) dr.onRemove(); return; } del(C, ctx, rec.id); },
      delLabel: dr ? 'Remove target' : rec.hostType === 'stageGate' ? 'Delete target' : 'Delete KPI'
    };
  }
  function saveOverride(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.override') return;
    const data0 = sh.data || {};
    if (!data0.draft && !C.guard()) return;
    const data = data0, d = sh.d || {};
    const P = buildPool(C, ctx);
    const doc = C.D.docs[data.docKey] || docOf(C, ctx);
    const dr = data.draft || null;
    const live0 = (doc.kpis || []).find((k) => k.id === data.kpiId);
    const rec = dr ? Object.assign(live0 ? Object.assign({}, live0) : { id: '__draft__', objectiveId: dr.objId, hostType: dr.host.type, hostId: dr.host.id }, K.clone(dr.rec)) : live0;
    if (!rec) { C.sheetErr('This KPI was deleted in the meantime. Close this panel.'); return; }
    if (!dr && planRefuse(C, rec.hostType, rec.objectiveId || ctx.objId)) return;
    const dir = RD.kpiDirection(rec, P);
    const t = (x) => String(x == null ? '' : x).trim();
    let target = null;
    if (dir === 'range') {
      const lo = t(d.lo), hi = t(d.hi);
      if ((lo === '') !== (hi === '')) { C.sheetErr('Enter both the minimum and the maximum, or leave both blank to inherit.'); return; }
      if (lo !== '') {
        const a = K.num(lo), b = K.num(hi);
        if (a == null || b == null) { C.sheetErr('Use numbers for the minimum and the maximum, like 6 and 10.'); return; }
        target = { lo: Math.min(a, b), hi: Math.max(a, b) };
      }
    } else if (t(d.target) !== '') {
      target = K.num(d.target);
      if (target == null) { C.sheetErr('Use a number for the override, like 1.85, or leave it blank to inherit.'); return; }
    }
    const nm = t(d.name);
    const inherited = RD.kpiSourceName(rec, P);
    if (dr) {
      C.closeSheet();
      if (dr.onSave) dr.onSave({ target: target, localName: !nm || nm === inherited ? null : nm });
      C.toast('Override changed in the draft.', 'ok');
      return;
    }
    const ok = C.mutate((D) => {
      const d2 = D.docs[data.docKey] || doc;
      const r2 = (d2.kpis || []).find((k) => k.id === data.kpiId);
      if (!r2) return false;
      r2.target = target;
      if (!nm || nm === inherited) delete r2.localName; else r2.localName = nm;
    }, { msg: 'Override saved.' });
    if (ok) C.closeSheet();
  }

  /* ===================================================== Connect data */
  function analysisIndex(C) {
    const raw = C.D.analysis || {};
    if (C.state.kpi_badIdx) return { schema: 1, runs: raw.runs || [] };
    return raw;
  }
  function openConnect(C, ctx, opts) {
    opts = opts || {};
    if (APP === 'sales') { C.toast('Connect data is part of the Execution app.', 'info'); return; }
    if (!C.guard()) return;
    const record = !opts.host && Array.isArray(opts.keyReads);
    const host = record ? null : (opts.host || {});
    const tok = 'cd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    const data = {
      tok, record, host, objId: ctx.objId, docKey: ctx.docKey,
      keyReads: record ? opts.keyReads : null,
      getExperiment: typeof opts.getExperiment === 'function' ? opts.getExperiment : null,
      applyLocal: typeof opts.applyLocal === 'function' ? opts.applyLocal : null,
      afterApply: typeof opts.afterApply === 'function' ? opts.afterApply : null,
      title: opts.title || (record ? 'Connect data: fill key reads' : 'Connect data'),
      label: opts.label || '',
      ready: false, err: '', conn: { samples: [], orphans: [], byKeyRead: {} }
    };
    C[fn]('kpi.connect', data, { sel: {}, open: '', f: { an: '', mode: 'contains', name: '', T: '', RH: '', P: '' } });
    const finish = () => cdFinishLoad(C, ctx, tok);
    if (LIVE) {   /* the broker's GET /analysis, read again each time this opens, so a run uploaded since is offered (December 21; once a page before) */
      NET.analysis(C).then(() => { C.setState({ kpi_idxErr: '' }); finish(); }, (e) => {
        /* not now: the runs read the last time are still offered */
        C.setState({ kpi_idxErr: C.D.analysis ? '' : e && e.offline ? 'Analysis index unavailable (offline). Connect data reads the analysis portal; try again when you’re back online.' : 'Analysis index unavailable (' + ((e && e.status) || 'error') + '). Try again in a minute.' });
        finish();
      });
    } else if (C.state.kpi_idxReady) finish();
    else C.later(finish, 450);
  }
  function patchSheet(C, tok, fn) {
    const s = (C.state.sheets || []).slice();
    const i = s.findIndex((x) => x && x.data && x.data.tok === tok);
    if (i < 0) return false;
    s[i] = fn(s[i]);
    C.setState({ sheets: s });
    return true;
  }
  function cdHostKeyReads(C, ctx, data) {
    if (data.record) return data.keyReads || [];
    const doc = C.D.docs[data.docKey] || docOf(C, ctx);
    return (doc.kpis || []).filter((k) => k.hostType === data.host.type && k.hostId === data.host.id).map((k) => ({ id: k.id, source_kpi_gid: k.id }));
  }
  function cdExperiment(C, data) { try { return data.getExperiment ? data.getExperiment(C.D) : null; } catch (e) { return null; } }
  function cdReconstruct(C, ctx, data) {
    try {
      return RD.reconstructConnected(cdHostKeyReads(C, ctx, data), { index: analysisIndex(C), kpis: buildPool(C, ctx), execDocs: ctx.em, experiment: cdExperiment(C, data) });
    } catch (e) { return { samples: [], orphans: [], byKeyRead: {} }; }
  }
  function connKey(r) { return (r.target || r.krId || '') + '#' + RD.connSrcKey(r.src || {}); }
  function selFromConn(r) {
    const s = r.src || {};
    return {
      sample: s.sample || r.sample || '', key: s.key || r.key || '', value: r.value, unit: r.unit || '',
      analysis: s.bucket || r.analysis || '', step: s.step || '', cond: s.cond || {}, job_id: s.job_id || '',
      bin_id: s.bin_id || '', script: s.script || '', timestamp: s.run_t || '', target: r.target || r.krId,
      __connected: true, __upId: r._upId, __localIdx: r._localIdx, __krId: r.krId, __orphan: !r.matched
    };
  }
  function cdFinishLoad(C, ctx, tok) {
    const s0 = (C.state.sheets || []).find((x) => x && x.data && x.data.tok === tok);
    if (!s0) return;
    let err = '';
    if (LIVE && C.state.kpi_idxErr) err = C.state.kpi_idxErr;
    else if (C.state.sim && C.state.sim.offline) err = 'Analysis index unavailable (offline). Connect data reads the analysis portal; try again when you’re back online.';
    else {
      const v = RD.validateAnalysisIndex(analysisIndex(C));
      if (!v.ok) err = 'Analysis index unreadable: ' + v.reason + '. Ask whoever runs the analysis portal to republish it.';
    }
    if (!err) C.setState({ kpi_idxReady: true });
    const conn = err ? { samples: [], orphans: [], byKeyRead: {} } : cdReconstruct(C, ctx, s0.data);
    const sel = {};
    (conn.samples || []).forEach((g) => g.readings.forEach((r) => { sel[connKey(r)] = selFromConn(r); }));
    (conn.orphans || []).forEach((r) => { sel[connKey(r)] = selFromConn(r); });
    patchSheet(C, tok, (sh) => Object.assign({}, sh, { data: Object.assign({}, sh.data, { ready: !err, err, conn }), d: Object.assign({}, sh.d, { sel }) }));
  }
  /* the type of cell a target is about: what its name says, else what the readings connected to it are from; '' when nothing tells */
  function cdOf(data, id, name) {
    const said = typeof PORT === 'undefined' ? '' : PORT.saysType(name); if (said) return said;
    const c = data.conn || {}, l = [].concat(...(c.samples || []).map((s) => s.readings), c.orphans || []).filter((r) => (r.target || r.krId) === id), t = K.uniq(l.map((r) => RD.analysisType((r.src || {}).bucket || r.analysis)).filter(Boolean));
    return t.length === 1 ? t[0] : '';
  }
  function cdTargets(C, ctx, data) {
    if (data.record) return (data.keyReads || []).map((k) => ({ id: k.id, name: k.name || k.id, unit: k.unit || '', crit: k.crit || '', kind: cdOf(data, k.id, k.name) }));
    const doc = C.D.docs[data.docKey] || docOf(C, ctx);
    const P = pool(C, ctx);
    return (doc.kpis || []).filter((k) => k.hostType === data.host.type && k.hostId === data.host.id && !k.pull && !isCalc(k) && !k.follow)   // a pulled KPI takes no readings, nor a worked-out one, nor one that follows the portal
      .map((k) => { const unit = RD.kpiUnit(k, P) || '', dir = RD.kpiDirection(k, P), bin = (RD.definerOf(k, P) || k).targetType === 'binary'; return { id: k.id, name: RD.kpiName(k, P) || k.name || k.id, unit, dir, bin, crit: critText(dir, RD.effTarget(k, P), unit, bin), kind: cdOf(data, k.id, RD.kpiName(k, P) || k.name) }; });
  }
  function cdFilters(f) {
    f = f || {};
    const p = String(f.P || '').trim();
    let P_value = null, P_unit = '';
    if (p) { const m = /^\s*([\d.]+)\s*(\w+)?/.exec(p); if (m) { P_value = Number(m[1]); P_unit = m[2] || ''; } }
    const num = (x) => { const s = String(x == null ? '' : x).trim(); return s === '' ? null : K.num(s); };
    return { analysis: f.an || '', name: String(f.name || '').trim(), nameMode: f.mode || 'contains', T_C: num(f.T), RH_pct: num(f.RH), P_value, P_unit };
  }
  function cdScaleOf(sel) { const s = sel && Number(sel.scale); return (isFinite(s) && s > 0) ? s : 1; }
  function cdScaled(v, scale) {
    const n = Number(v);
    if (!isFinite(n)) return v;
    const out = n * scale;
    return Math.abs(out) >= 1e-9 ? Number(out.toPrecision(12)) : out;   // 0.671*1000 = 670.9999…; keep a sane precision
  }
  function cdImportPick(sel) {
    const sc = cdScaleOf(sel);
    if (sc === 1) return sel;
    const c = Object.assign({}, sel);
    c.value = cdScaled(sel.value, sc); c.scale = sc; c.value_raw = sel.value;
    return c;
  }
  /* what Apply commits: new imports, unticked connected readings (removals), kept ones, re-targets */
  function cdApplyDiff(conn, sel) {
    const connKeys = {}, connByKey = {};
    (conn.samples || []).forEach((s) => s.readings.forEach((r) => { const k = connKey(r); connKeys[k] = 1; connByKey[k] = r; }));
    (conn.orphans || []).forEach((r) => { const k = connKey(r); connKeys[k] = 1; connByKey[k] = r; });
    const imports = [];
    let newCount = 0, keepConnected = 0;
    Object.keys(sel).forEach((k) => {
      const s = sel[k];
      if (connKeys[k]) { keepConnected++; if (s.__orphan) keepConnected--; }
      else { imports.push(cdImportPick(s)); newCount++; }
    });
    let removeCount = 0;
    const removals = [];
    Object.keys(connKeys).forEach((k) => { if (!sel[k]) { removeCount++; removals.push(connByKey[k]); } });
    Object.keys(sel).forEach((k) => {
      if (connKeys[k]) {
        const r = connByKey[k], s = sel[k];
        if (s.target && r && s.target !== (r.target || r.krId)) { imports.push(cdImportPick(s)); newCount++; removals.push(r); removeCount++; keepConnected--; }
      }
    });
    return { imports, newCount, removeCount, removals, keepConnected };
  }
  /* ---- the types of cell, and the units (December 26, claude/portal-connection.md) ---- */
  /* the type the sheet looks for samples of: as picked, else what the connected readings are from, else what the objective's division makes,
     while the portal has any of those. 'both' is no filter */
  const cdKind = (C, data, d) => {
    if (d.type) return d.type;
    const t = K.uniq(((data.conn || {}).samples || []).reduce((l, s) => l.concat(s.readings), []).map((r) => RD.analysisType((r.src || {}).bucket || r.analysis)).filter(Boolean));
    if (t.length) return t.length === 1 ? t[0] : 'both';
    const own = typeof PORT === 'undefined' ? '' : PORT.baseType(C, data.objId), l = (x) => (Array.isArray(x) ? x : []);
    return own && C.keep('kpi.cdOwn|' + own + '|' + ((C.net && C.net.analysisAt) || ''), () => l(analysisIndex(C).runs).some((r) => r && l(r.Data).some((u) => u && RD.analysisType(u.Analysis) === own))) ? own : 'both';
  };
  /* the portal's list as one type of cell has it. A run's other analyses are blanked where they stand: a value is known by its place in the run */
  function cdOfType(C, index, type) {
    if (type === 'both' || !index || !Array.isArray(index.runs)) return index;
    return C.keep('kpi.cdOf|' + type + '|' + ((C.net && C.net.analysisAt) || ''), () => Object.assign({}, index, { runs: index.runs.map((r) => (r && Array.isArray(r.Data) ? Object.assign({}, r, { Data: r.Data.map((u) => (u && (RD.analysisType(u.Analysis) || type) === type ? u : null)) }) : r)) }));
  }
  /* an analysis by its name: its whole one, or the short one without the type of cell, where that is picked already */
  const cdName = (a, type) => { const t = RD.ANALYSIS_METRICS[a]; return !t ? a || '—' : type === 'both' || typeof PORT === 'undefined' ? t[0] : PORT.bare(t[1]); };
  /* where a value goes unless somebody says otherwise: the KPI of that name, or the one whose name, unit and direction mean it in the portal
     and which names no other test conditions (an electrolyzer has no humidity). Never one about the other type of cell */
  function cdInto(targets, record, a, key, cond) {
    const R = RD.portal, ty = RD.analysisType(a), l = targets.filter((x) => !x.kind || !ty || x.kind === ty), asks = (x) => { const c = R.namedCond(x.name); if (ty === 'elx') delete c.RH_pct; return c; };
    const t = l.find((x) => String(x.name).toLowerCase() === String(key).toLowerCase()) || l.find((x) => !x.bin && R.means(x.name, x.unit, x.dir).some((y) => y[0] === a && y[1] === key) && R.condFits(asks(x), cond || {}));
    return t ? t.id : record ? (targets.length ? targets[0].id : '') : '__new__';
  }
  /* the unit a value of the portal's is shown in, and what it is multiplied by to come into a target: the target's own unit where it
     converts, else the one picked (which a new KPI takes) */
  function cdUnits(met, t, picked) {
    const R = RD.portal, opts = met ? R.units({ a: met.a, key: met.key }) : [], own = met && t && t.unit && R.factor(met.stored, t.unit) != null ? opts.find((u) => R.factor(u, t.unit) === 1) || t.unit : '', un = picked || own || (met ? met.unit : '');
    const x = met ? R.factor(met.stored, un) : null, into = met && t && t.unit ? R.factor(met.stored, t.unit) : null;
    return { opts: opts, un: un, x: x == null ? 1 : x, scale: into != null ? into : x == null ? 1 : x, known: !!met };
  }
  const CD_STAT = { average: 'Average', median: 'Median', max: 'Highest', min: 'Lowest', stddev: 'Std deviation', cv: 'CV', range: 'Range' };
  function connectVM(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.connect') return null;
    const data = sh.data || {}, d = sh.d || {};
    const sel = d.sel || {}, type = cdKind(C, data, d);
    const targets = data.ready ? cdTargets(C, ctx, data) : [], targetOf = (id) => targets.find((x) => x.id === id) || null;
    const setD = (patch) => C.setDraft(patch);
    const setSel = (fn) => { const cur = (C.sheet() && C.sheet().d && C.sheet().d.sel) || {}; const nx = Object.assign({}, cur); fn(nx); C.setDraft({ sel: nx }); };
    const conn = data.conn || { samples: [], orphans: [] };
    const hasConn = !!((conn.samples || []).length || (conn.orphans || []).length);
    const index = cdOfType(C, analysisIndex(C), type);
    const f = cdFilters(d.f);
    const active = data.ready ? RD.analysisFiltersActive(f) : false;
    const list = data.ready ? (active ? RD.analysisSearch(index, f) : RD.analysisRecentSamples(index, 5)) : [];
    const targetOpts = targets.map((x) => ({ v: x.id, label: x.name + (x.unit ? ' (' + x.unit + ')' : '') })).concat(data.record ? [] : [{ v: '__new__', label: '+ Create a new KPI' }]);
    const setF = (field) => (e) => { const v = e && e.target ? e.target.value : ''; const ff = Object.assign({}, (C.sheet() && C.sheet().d && C.sheet().d.f) || {}); ff[field] = v; setD({ f: ff }); };
    const P = pool(C, ctx), doc = C.D.docs[data.docKey] || docOf(C, ctx), em = ctx.em, exp = data.record ? cdExperiment(C, data) : null;
    const short = (n) => String(n || '').replace(/^\d{6}[_-]/, '') || String(n || ''), num = (v, unit) => (v == null || !isFinite(Number(v)) ? '—' : unit === 'V' ? F.n(v, 3) : fmtNum(Number(compact(v))));
    /* the day a sample was tested, by the date its name starts with, else the day it was analyzed */
    const dayIn = (n, ts) => { const m = /^(\d\d)(\d\d)(\d\d)[_-]/.exec(n || ''), t = Date.parse(ts || ''), x = m ? F.fromIso('20' + m[1] + '-' + m[2] + '-' + m[3]) : isFinite(t) ? F.dayOfMs(t) : null; return x == null ? '' : F.dayAuto(x, C.D.today); };
    /* ---- what each KPI (or key read) here reads now, and the readings brought in from the portal behind it */
    const connRow = (r, lost) => {
      const k = connKey(r), on = !!sel[k], src = r.src || {}, sc = Number(src.scale) || 1, t = targetOf(r.target || r.krId), u = (t && t.unit) || (sc === 1 ? r.unit || '' : ''), cur = (sel[k] && sel[k].target) || r.target || r.krId;
      const met0 = RD.analysisMetric(src.bucket || r.analysis, src.key || r.key), to = cur === (r.target || r.krId) ? null : targetOf(cur), off = on && !!to && !!to.unit && !!met0 && RD.portal.factor(met0.stored, to.unit) == null;
      return {
        k: 'cr:' + k, on: on, key: r.key || '', val: withUnit(num(r.value, u), u), name: r.sample ? short(r.sample) : '(unknown sample)', full: [r.sample, condText(src.cond)].filter(Boolean).join(', '), warn: off ? 'It’s in ' + met0.unit + ', and this KPI is in ' + to.unit + '. They don’t convert.' : '', hasWarn: off,
        meta: [r.sample ? dayIn(r.sample, src.run_t) : '', src.step ? 'step ' + src.step : ''].filter(Boolean).join(', '), aria: 'Keep ' + (r.key || 'reading') + ' from ' + (r.sample || 'this sample'),
        again: r.now == null ? '' : 'Analyzed again since: ' + withUnit(num(cdScaled(r.now, sc), u), u) + ' now. Import it below to bring this one up to date.', hasAgain: r.now != null, gone: lost ? 'No longer in the portal.' : '', hasGone: !!lost,
        toggle: (e) => { const want = !!(e && e.target ? e.target.checked : !on); setSel((nx) => { if (want) { if (!nx[k]) nx[k] = selFromConn(r); } else delete nx[k]; }); },
        tv: cur, topts: targetOpts, taria: 'Read ' + (r.key || 'this') + ' from ' + (r.sample || 'this sample') + ' into', canMove: on && targets.length + (data.record ? 0 : 1) > 1,
        /* into another KPI: from what the portal stores, in that one's unit */
        retarget: (e) => {
          const v = e && e.target ? e.target.value : '', met = RD.analysisMetric(src.bucket || r.analysis, src.key || r.key), raw = src.value_raw != null ? src.value_raw : r.value, y = cdUnits(met, targetOf(v), '');
          setSel((nx) => { if (nx[k]) nx[k] = Object.assign({}, nx[k], { target: v, value: raw, scale: met ? y.scale : sc, un: met ? y.un : '' }); });      // back on its own, nothing of it is read (cdApplyDiff)
        }
      };
    };
    const reads = (conn.samples || []).reduce((l, s) => l.concat(s.readings), []), lost = conn.orphans || [], of = (l, id) => l.filter((r) => (r.target || r.krId) === id);
    /* how many of its readings nobody brought in: typed */
    const typedOn = (k) => { const id = RD.readingSourceId(k, P); return (doc.kpiUpdates || []).filter((u) => u && u.kpiId === id && !(u.src && u.src.portal === 'analysis')).length; };
    const kpis = targets.map((t) => {
      const k = data.record ? null : (doc.kpis || []).find((x) => x && x.id === t.id), mine = of(reads, t.id), gone = of(lost, t.id), n0 = mine.length + gone.length, kr = data.record ? (data.keyReads || []).find((x) => x.id === t.id) : null;
      let v = null, how = '', p = {}, share = false, byHand = 0, stat = '';
      if (k) {
        const def = RD.definerOf(k, P);
        stat = def.targetType === 'statistical' ? def.statistic || 'average' : ''; v = RD.effectiveValue(k, P, em); p = RD.kpiScoreParts(k, P, em); share = stat === 'cv'; byHand = typedOn(k);
        how = v == null ? '' : stat ? (CD_STAT[stat] || 'Average') + ' of ' + (p.expected ? p.n + ' of ' + p.expected + ' samples' : plural(RD.readingCount(RD.readingSourceId(k, P), em), 'sample')) : 'Its latest reading';
      } else if (kr) {
        const c = RD.keyReadCurrent(kr, { kpis: P, execDocs: em, experiment: exp }), k1 = kr.source_kpi_gid && P.find((x) => x.id === kr.source_kpi_gid), own = ((exp || {}).key_read_readings || {})[kr.id];
        stat = c.stat && c.stat.statistical ? c.stat.statistic || 'average' : ''; v = c.value; share = stat === 'cv'; byHand = k1 ? typedOn(k1) : (Array.isArray(own) ? own : []).filter((e) => e != null && !(e.src && e.src.portal === 'analysis')).length; how = v == null ? '' : stat ? (CD_STAT[stat] || 'Average') + ' of ' + (c.sample && c.sample.expected ? c.n + ' of ' + c.sample.expected + ' samples' : plural(c.n, 'sample')) : 'Its latest reading';
      }
      const pus = K.uniq(mine.concat(gone).map((r) => (RD.analysisMetric((r.src || {}).bucket || r.analysis, (r.src || {}).key || r.key) || {}).unit).filter(Boolean)), open = !(d.shut || {})[t.id];
      return { k: 'ck:' + t.id, id: t.id, name: t.name, crit: t.crit || '', now: v == null ? 'Not measured' : withUnit(fmtVal(v, !!stat), share ? '%' : t.unit), nowCls: 'cd-now' + (v == null ? ' none' : ''), how: how, score: p.score == null ? '' : F.score(p.score), hasScore: p.score != null, scoreCls: 'pt-rs bg-' + F.band(p.score),
        pu: pus.length ? 'Portal: ' + F.list(pus) : '', hasPu: pus.length > 0, rows: open ? mine.map((r) => connRow(r, false)).concat(gone.map((r) => connRow(r, true))) : [], none: !n0, noneText: byHand ? 'Typed by hand. Tick a value below to bring one in.' : 'Nothing connected yet. Tick a value below to bring it in.',
        byHand: n0 && byHand ? plural(byHand, 'more reading') + (byHand === 1 ? ' was' : ' were') + ' typed by hand.' : '', hasByHand: !!n0 && byHand > 0, toggle: () => setD({ shut: Object.assign({}, d.shut, { [t.id]: open }) }), openAttr: open ? 'true' : 'false', moreLabel: open ? 'Hide its readings' : 'Show its ' + plural(n0, 'reading') };
    });
    /* ---- the samples to pick from */
    const samples = list.map((sm) => {
      const open = d.open === sm.sample;
      return {
        name: sm.sample, tags: K.uniq(sm.units.map((u) => cdName(u.Analysis, type))).map((t) => ({ t: t })), when: dayIn(sm.sample, sm.last), units: plural(sm.units.reduce((a, u) => a + Object.keys(u.key_values).length, 0), 'value'),
        open, openAttr: open ? 'true' : 'false', dk: 'cd-sample:' + sm.sample, toggle: () => setD({ open: open ? '' : sm.sample }),
        unitList: open ? sm.units.map((u) => ({
          analysis: cdName(u.Analysis, type), a: u.Analysis, cond: condText(u.Conditions) || 'No conditions recorded', run: u.step ? 'Step ' + u.step : '',
          rows: Object.keys(u.key_values).map((key) => {
            const selId = u.uid + '|' + key, on = !!sel[selId], met = RD.analysisMetric(u.Analysis, key), raw = u.key_values[key], into = cdInto(targets, data.record, u.Analysis, key, u.Conditions);
            const cur = on ? sel[selId].target : into, t = targetOf(cur), y = cdUnits(met, t, on ? sel[selId].picked : ''), desc = key + ' from ' + sm.sample + ' (' + cdName(u.Analysis, 'both') + (u.step ? ', ' + u.step : '') + ')', pu = met ? met.unit : '';
            /* picked: the unit chosen by hand; without one it is the target's own */
            const pick = (to, picked) => { const z = cdUnits(met, targetOf(to), picked); return { sample: sm.sample, key, value: raw, unit: met ? met.stored : '', analysis: u.Analysis, step: u.step, cond: u.Conditions, job_id: u.job_id, bin_id: u.bin_id, script: u.script, timestamp: u.timestamp, target: to, scale: z.scale, un: z.un, picked: picked || '' }; };
            const same = !t || !t.unit || !met ? null : RD.portal.factor(met.unit, t.unit), other = same != null && y.un !== t.unit && RD.portal.factor(y.un, t.unit) !== 1;
            const warn = on && t && t.unit && met && same == null ? 'It’s in ' + pu + ', and this KPI is in ' + t.unit + '. They don’t convert.' : on && other ? 'This KPI is in ' + t.unit + ', so it comes in as ' + withUnit(num(cdScaled(raw, y.scale), t.unit), t.unit) + '.' : '';
            return {
              key, selId, on, matched: into !== '__new__' && !data.record, aria: 'Import ' + desc,
              toggle: (e) => { const want = !!(e && e.target ? e.target.checked : !on); setSel((nx) => { if (want) nx[selId] = pick(into, ''); else delete nx[selId]; }); },
              shown: y.un === 'V' ? F.n(cdScaled(raw, y.x), 3) : fmtNum(cdScaled(raw, y.x)), unit: y.un || '—', unitOpts: y.opts.map((o) => ({ v: o, label: o })), hasUnits: on && y.opts.length > 1 && y.opts.indexOf(y.un) >= 0, unitAria: 'Unit for ' + desc, onUnit: (e) => { const w = e.target.value; setSel((nx) => { nx[selId] = pick(cur, w); }); },
              pu: pu ? 'Portal: ' + pu : 'The portal gives no unit', tv: cur, topts: targetOpts, taria: 'Import ' + desc + ' into', onTarget: (e) => { const w = e && e.target ? e.target.value : ''; setSel((nx) => { nx[selId] = pick(w, ''); }); },
              into: on && t ? 'Reads ' + ((kpis.find((q) => q.id === t.id) || {}).now || 'nothing').replace(/^Not measured$/, 'nothing') + ' now' : '', hasInto: on && !!t, warn, hasWarn: !!warn
            };
          })
        })) : []
      };
    });
    const diff = cdApplyDiff(conn, sel);
    let count;
    if (hasConn) {
      const kept = diff.imports.filter((p) => p.__connected).length + diff.keepConnected;
      count = kept + ' connected, ' + diff.newCount + ' new' + (diff.removeCount ? ', ' + diff.removeCount + ' to remove' : '');
    } else {
      const names = K.uniq(diff.imports.map((x) => x.sample).filter(Boolean));
      count = diff.newCount ? plural(diff.newCount, 'value') + ' selected from ' + F.list(names) : 'Nothing selected';
    }
    const canApply = data.ready && !C.isRo() && (hasConn ? (diff.newCount > 0 || diff.removeCount > 0) : diff.newCount > 0);
    const host = data.host;
    let ctxLabel = data.label || '';
    if (!ctxLabel) {
      if (data.record) ctxLabel = 'Key reads';
      else if (host && host.type === 'keyResult') { const kr = (doc.keyResults || []).find((x) => x.id === host.id); ctxLabel = kr ? krLabel(doc, kr) + ', ' + clip(kr.statement || kr.id, 60) : host.id; }
      else if (host) { const g = (doc.stageGates || []).find((x) => x.id === host.id); const t = (doc.tasks || []).find((x) => x.id === host.id); ctxLabel = g ? gateLabel(doc, g) + ', ' + (g.name || g.id) : t ? 'Task, ' + t.name : String(host.id || ''); }
    }
    /* the analyses this type of cell has in the list: those the suite knows first, in the portal's order */
    const has = data.ready ? K.uniq(RD.analysisIndexSamples(index).reduce((a, s) => a.concat(s.units.map((u) => u.Analysis)), [])).filter(Boolean) : [], known = Object.keys(RD.ANALYSIS_METRICS);
    const ans = known.filter((a) => has.indexOf(a) >= 0).concat(has.filter((a) => known.indexOf(a) < 0).sort()), types = Object.keys(RD.ANALYSIS_TYPES).map((t) => [t, RD.ANALYSIS_TYPES[t]]).concat([['both', 'Both']]);
    return {
      title: data.title, sub: ctxLabel,
      loading: !data.ready && !data.err, failed: !!data.err, err: data.err || '', ready: !!data.ready,
      hasConn, kpis, hasKpis: kpis.length > 0, kpisHead: data.record ? 'What these key reads have now' : kpis.length === 1 ? 'What this KPI reads now' : 'What these KPIs read now',
      types: types.map((t) => ({ k: 'cy-' + t[0], label: t[1], on: type === t[0] ? 'true' : 'false', pick: () => setD({ type: t[0], open: '', f: Object.assign({}, d.f, { an: '' }) }) })),
      fAn: (d.f && d.f.an) || '', anOpts: [{ v: '', label: 'Any' }].concat(ans.map((b) => ({ v: b, label: cdName(b, type) }))), onAn: setF('an'),
      fMode: (d.f && d.f.mode) || 'contains', modeOpts: [{ v: 'contains', label: 'contains' }, { v: 'exact', label: 'is exactly' }, { v: 'starts', label: 'starts with' }], onMode: setF('mode'),
      fName: (d.f && d.f.name) || '', onName: setF('name'),
      fT: (d.f && d.f.T) || '', onT: setF('T'), fRH: (d.f && d.f.RH) || '', onRH: setF('RH'), fP: (d.f && d.f.P) || '', onP: setF('P'),
      clear: () => setD({ f: { an: '', mode: 'contains', name: '', T: '', RH: '', P: '' } }), canClear: active,
      listLabel: active ? plural(list.length, 'sample') + (list.length === 1 ? ' matches' : ' match') : 'The last 5 ' + (type === 'both' ? '' : RD.ANALYSIS_TYPES[type].toLowerCase() + ' ') + 'samples',
      samples, noSamples: data.ready && !list.length, noText: active ? 'No samples match those filters.' : type === 'both' ? 'The portal has no samples yet.' : 'The portal has no ' + RD.ANALYSIS_TYPES[type].toLowerCase() + ' samples yet.',
      count, applyLabel: hasConn ? 'Apply changes' : 'Import', canApply, applyOff: !canApply,
      apply: () => cdDoImport(C, ctx),
      retry: () => { const tok = data.tok; patchSheet(C, tok, (s) => Object.assign({}, s, { data: Object.assign({}, s.data, { err: '', ready: false }) })); C.later(() => cdFinishLoad(C, ctx, tok), 450); }
    };
  }
  function cdDoImport(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.connect') return;
    if (!C.guard()) return;
    const data = sh.data || {}, d = sh.d || {};
    if (!data.ready) return;
    const diff = cdApplyDiff(data.conn || {}, d.sel || {});
    const iso = new Date(C.now()).toISOString();
    const batch = diff.imports.length ? RD.newBatchId() : null;   // one import = one batch (replaces the statistic)
    const who = me(C);
    let added = 0, removed = 0, skipped = 0, updated = 0;
    const P = buildPool(C, ctx), index = analysisIndex(C);
    const buildFor = (doc, picks) => {
      /* per pick, so each update carries its own scale and script; duplicates are checked across the whole import */
      const out = [];
      picks.forEach((p) => {
        const res = RD.buildImportUpdates([p], (doc.kpiUpdates || []).concat(out), iso, index);
        const how = (u) => { if (p.scale && p.scale !== 1) { u.src.scale = p.scale; u.src.value_raw = p.value_raw; } if (p.script) u.src.script = p.script; };
        skipped += res.duplicates.length;
        /* the same measurement, analyzed again since: the reading already here takes the new result, and keeps its place in its batch */
        res.changed.forEach((x) => { const u = (doc.kpiUpdates || []).concat(out).find((y) => y.id === x.id); if (!u) return; how(x); u.value = x.value; u.timestamp = x.timestamp; u.src = x.src; if (who) u.by = who; updated++; });
        res.updates.forEach((u) => {
          if (batch) u.batch = batch;
          how(u);
          if (who) u.by = who;
          u.id = uniqueReadingId({ kpiUpdates: (doc.kpiUpdates || []).concat(out) }, u.id);
          out.push(u);
        });
      });
      return out;
    };
    let result = null;
    const ok = C.mutate((D) => {
      const doc = D.docs[data.docKey] || docOf(C, ctx);
      if (!Array.isArray(doc.kpiUpdates)) doc.kpiUpdates = [];
      if (data.record) {
        const krs = data.keyReads || [];
        const krOf = (id) => krs.find((k) => k.id === id) || null;
        const localRemovals = [], localImports = {};
        (diff.removals || []).forEach((r) => {
          const kr = krOf(r.target || r.krId);
          if (!kr) return;
          const wantKey = RD.connSrcKey(r.src || {});
          if (kr.source_kpi_gid) {
            const k = P.find((x) => x.id === kr.source_kpi_gid);
            const srcId = k ? RD.readingSourceId(k, P) : kr.source_kpi_gid;
            const before = doc.kpiUpdates.length;
            doc.kpiUpdates = doc.kpiUpdates.filter((u) => !((u.kpiId === kr.source_kpi_gid || u.kpiId === srcId) && u.src && RD.connSrcKey(u.src) === wantKey));
            removed += before - doc.kpiUpdates.length;
          } else localRemovals.push(r);
        });
        const byTarget = {};
        (diff.imports || []).forEach((p) => { if (p.target) (byTarget[p.target] = byTarget[p.target] || []).push(p); });
        let linkedAdded = 0;
        Object.keys(byTarget).forEach((tid) => {
          const kr = krOf(tid);
          if (!kr) return;
          if (kr.source_kpi_gid) {
            const ups = buildFor(doc, byTarget[tid].map((g) => Object.assign({}, g, { kpiId: kr.source_kpi_gid })));
            doc.kpiUpdates = doc.kpiUpdates.concat(ups);
            added += ups.length; linkedAdded += ups.length;
          } else localImports[tid] = byTarget[tid];
        });
        if (data.applyLocal && (localRemovals.length || Object.keys(localImports).length || linkedAdded)) {
          const r = data.applyLocal(D, { removals: localRemovals, imports: localImports, batch, linkedAdded, index }) || {};
          added += Number(r.added) || 0; removed += Number(r.removed) || 0; skipped += Number(r.skipped) || 0; updated += Number(r.updated) || 0;
        }
      } else {
        (diff.removals || []).forEach((r) => {
          const kpiId = r.target || r.krId, wantKey = RD.connSrcKey(r.src || {});
          const before = doc.kpiUpdates.length;
          doc.kpiUpdates = doc.kpiUpdates.filter((u) => !(u.kpiId === kpiId && u.src && RD.connSrcKey(u.src) === wantKey));
          removed += before - doc.kpiUpdates.length;
        });
        /* "+ Create a new KPI": one statistical KPI per value in this import, holding all its picks as the sample. A value both types of
           cell have (HFR) is a KPI for each */
        const created = {}, units = {}, news = (diff.imports || []).filter((p) => p.target === '__new__'), kind = (p) => p.key + '|' + RD.analysisType(p.analysis);
        const resolved = (diff.imports || []).map((p) => {
          let kpiId = p.target;
          if (kpiId === '__new__') {
            const m = RD.analysisMetric(p.analysis, p.key), w = kind(p), twice = news.some((q) => q.key === p.key && kind(q) !== w), tw = RD.ANALYSIS_TYPES[RD.analysisType(p.analysis)] || '';
            if (!created[w]) {
              const id = RD.allocId('kpi', data.objId, (doc.kpis || []).map((x) => x.id));
              /* which way is better as the portal's own table has it (December 23: resistance and crossover count lower as better), in the unit picked */
              units[w] = p.un || (m ? m.unit : p.unit);
              doc.kpis.push({ id, objectiveId: data.objId, hostType: data.host.type, hostId: data.host.id, groupId: null, isDefiner: false, name: p.key + (twice && tw ? ', ' + tw.toLowerCase() : ''), unit: units[w] || null, targetType: 'statistical', direction: m && m.better < 0 ? 'down' : 'up', target: null });
              created[w] = id;
            }
            kpiId = created[w];
            /* ticked in another unit than the first one: it comes in the KPI's */
            const x = m ? RD.portal.factor(m.stored, units[w]) : null, raw = p.value_raw != null ? p.value_raw : p.value;
            if (x != null && x !== cdScaleOf(p)) return Object.assign({}, p, { kpiId, scale: x, value: cdScaled(raw, x), value_raw: raw });
          }
          return Object.assign({}, p, { kpiId });
        });
        const ups = buildFor(doc, resolved);
        doc.kpiUpdates = doc.kpiUpdates.concat(ups);
        added += ups.length;
        /* a new KPI that ended up with no reading (every value unusable) is not kept */
        Object.keys(created).forEach((key) => { const id = created[key]; if (!ups.some((u) => u.kpiId === id)) doc.kpis = doc.kpis.filter((k) => k.id !== id); });
      }
      result = { added, removed, skipped, updated };
      if (!added && !removed && !updated) return false;
    }, { msg: null });
    const parts = [];
    if (added) parts.push(plural(added, 'reading') + ' added');
    if (removed) parts.push(removed + ' removed');
    if (updated) parts.push(updated + ' brought up to date');
    if (skipped) parts.push(skipped + ' already connected');
    const msg = parts.length ? F.cap(parts.join(', ')) + '.' : 'No changes.';
    C.closeSheet();
    C.toast(msg, ok ? 'ok' : 'info');
    if (data.afterApply) { try { data.afterApply(C, result || { added, removed, skipped, updated }); } catch (e) { console.error(e); } }
  }

  /* ===================================================== readings sheet */
  function openAll(C, ctx, kpiId) {
    const fn = C.sheet() ? 'pushSheet' : 'openSheet';
    C[fn]('kpi.all', { objId: ctx.objId }, {});
    if (kpiId) {
      C.setState({ kpi_hl: kpiId });
      C.later(() => { if (C.state.kpi_hl === kpiId) C.setState({ kpi_hl: '' }); }, 6000);
    }
  }
  function allVM(C, ctx) {
    const sh = C.sheet();
    if (!sh || sh.kind !== 'kpi.all') return null;
    const doc = docOf(C, ctx), objId = ctx.objId;
    const o = objById(pf(C), objId);
    const krs = krsOf(doc, objId);
    const hasK = (type, id) => (doc.kpis || []).some((k) => k.hostType === type && k.hostId === id && k.objectiveId === objId);
    const mk = (type, id, label, name, extra) => ({ dk: 'kpi-host:' + type + ':' + id, label, name, kt: table(C, ctx, { type, id }, Object.assign({ key: 'all:' + type + ':' + id, connect: true }, extra || {})) });
    const groups = [];
    const kh = krs.filter((kr) => (kr.trackingType || 'kpi') === 'kpi' || hasK('keyResult', kr.id)).map((kr) => mk('keyResult', kr.id, krLabel(doc, kr), kr.statement || kr.id));
    if (kh.length) groups.push({ label: 'Key results', hosts: kh });
    const gh = [];
    setsOf(doc, objId).forEach((s) => sortByDue((doc.stageGates || []).filter((g) => g.objectiveId === objId && g.setId === s.id)).forEach((g) => { if (hasK('stageGate', g.id)) gh.push(mk('stageGate', g.id, gateLabel(doc, g), g.name || g.id)); }));
    (doc.stageGates || []).filter((g) => g.objectiveId === objId && !setsOf(doc, objId).some((s) => s.id === g.setId)).forEach((g) => { if (hasK('stageGate', g.id)) gh.push(mk('stageGate', g.id, gateLabel(doc, g), g.name || g.id)); });
    if (gh.length) groups.push({ label: 'Stage-gates', hosts: gh });
    const th = (doc.tasks || []).filter((t) => t.objectiveId === objId && hasK('task', t.id)).map((t) => mk('task', t.id, 'Task', t.name || t.id));
    if (th.length) groups.push({ label: 'Tasks', hosts: th });
    return {
      title: 'Readings',
      sub: o ? o.statement : '',
      groups, none: !groups.length,
      roNote: C.roWhy(), hasRoNote: C.isRo()
    };
  }

  /* ===================================================== latest readings */
  function latestVM(C, ctx) {
    const doc = docOf(C, ctx), objId = ctx.objId;
    if (!objId) return { has: false, none: true, rows: [], count: '', open: () => {}, openLabel: 'Record readings', canOpen: false, emptyText: '' };
    const P = pool(C, ctx), em = ctx.em;
    const mine = new Set((doc.kpis || []).filter((k) => k.objectiveId === objId).map((k) => k.id)), portal = new Set((doc.kpis || []).filter((k) => k.follow && !k.final).map((k) => k.id));
    const all = (doc.kpiUpdates || []).filter((u) => mine.has(u.kpiId) && u.value != null && !isNaN(Number(u.value)) && (!portal.has(u.kpiId) || !!(u.src && u.src.follow)))   // one typed on a KPI that follows the portal waits, unread
      .slice().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const rows = all.slice(0, 5).map((u) => {
      const k = (doc.kpis || []).find((x) => x.id === u.kpiId) || P.find((x) => x.id === u.kpiId);
      const def = k ? (RD.definerOf(k, P) || k) : {};
      const isBin = def.targetType === 'binary', isStat = def.targetType === 'statistical';
      const unit = k ? (RD.kpiUnit(k, P) || '') : '';
      let progress = '';
      if (k && isStat) {
        const pp = RD.kpiScoreParts(k, P, em);
        if (pp.expected) progress = Math.min(pp.n || 0, pp.expected) + ' of ' + pp.expected + ' samples in';
      }
      const who = u.by ? F.first(u.by) : (u.src && u.src.portal === 'analysis' ? 'Analysis import' : '');
      return {
        val: isBin ? (Number(u.value) >= 1 ? 'Pass' : 'Fail') : withUnit(fmtNum(u.value), unit),
        name: k ? (RD.kpiName(k, P) || k.id) : u.kpiId,
        meta: [who, F.ago(u.timestamp, C.now())].filter(Boolean).join(', '),
        progress, hasProgress: !!progress,
        imported: !!(u.src && u.src.portal === 'analysis' && APP !== 'sales'),
        aria: 'Show ' + (k ? (RD.kpiName(k, P) || '') : '') + ' in the readings panel',
        item: k ? 'kpi:' + k.id : '',
        go: () => openAll(C, ctx, u.kpiId)
      };
    });
    const nK = mine.size, byHand = [...mine].some((id) => !portal.has(id));          // every one of them follows the portal: nothing to type
    return {
      has: rows.length > 0, none: !rows.length, rows,
      count: all.length > rows.length ? rows.length + ' of ' + all.length : '',
      canOpen: nK > 0,
      openLabel: C.isRo() || (nK && !byHand) ? 'View readings' : 'Record readings',
      open: () => openAll(C, ctx, null),
      emptyText: nK && !byHand ? 'No sample has given a value yet. They come in from the portal by themselves.' : nK ? 'No readings on this objective yet. Post the first one from a KPI table.' : 'No KPIs on this objective yet. Add one to a key result or a stage-gate, and its readings show here.'
    };
  }

  /* ===================================================== small exports */
  function parts(C, ctx, k) { return RD.kpiScoreParts(k, pool(C, ctx), ctx.em); }
  function describe(C, ctx, k) {
    const P = pool(C, ctx);
    const def = RD.definerOf(k, P) || k;
    const isBin = def.targetType === 'binary', isStat = def.targetType === 'statistical';
    const unit = RD.kpiUnit(k, P) || '';
    const pp = RD.kpiScoreParts(k, P, ctx.em);
    const cv = RD.effValue(k, P, ctx.em);
    return {
      id: k.id, name: RD.kpiName(k, P) || '(unnamed)', unit,
      crit: critText(RD.kpiDirection(k, P), RD.effTarget(k, P), unit, isBin),
      current: cv == null ? 'No reading' : isBin ? (Number(cv) >= 1 ? 'Pass' : 'Fail') : withUnit(fmtVal(cv, isStat), unit),
      score: F.score(pp.score), partial: !!pp.partial, n: pp.n, expected: pp.expected,
      partialText: pp.partial ? 'Partial ' + pp.n + '/' + pp.expected : ''
    };
  }
  function summary(C, ctx, host) {
    const P = pool(C, ctx);
    const ks = P.filter((k) => k.objectiveId === ctx.objId && k.hostType === host.type && k.hostId === host.id);
    const met = ks.filter((k) => { const s = RD.kpiScoreResolved(k, P, ctx.em); return s != null && s >= 100; }).length;
    let partialCount = 0;
    try { partialCount = RD.hostSample(host.type, host.id, ctx.em).partialCount; } catch (e) { partialCount = 0; }
    const isGate = host.type === 'stageGate';
    return { count: ks.length, met, partialCount, text: ks.length ? (isGate ? met + ' of ' + ks.length + ' met' : met + ' of ' + ks.length + ' on target') + (partialCount ? ', ' + partialCount + ' partial' : '') : '' };
  }

  /* ===================================================== the item card (December 9; kit/items.js)
     A KPI's card, or a gate target's: its status in the table's words, its value against its target and how it is
     taken, then its last readings (a statistical one) or its last reading and what it links to. On a value you click
     to post, the first line says what that click does (H-4). The KPI is found in its division's document, read
     through its objective (ITEMS.octx), so it reads the same wherever it shows; a milestone's or an initiative's,
     in the portfolio, reads through the page's engine map. */
  function itemOf(C, id) {
    const f = ITEMS.find(C, 'kpis', id);
    const x = f && f.x.objectiveId ? ITEMS.octx(C, f.x.objectiveId) : null;
    if (x && x.doc === f.doc) return { k: f.x, ctx: { doc: x.doc, docKey: x.docKey, divId: x.divId, objId: x.objId, obj: x.o, em: x.em, today: x.today, P: x.P } };
    const P = pf(C), pk = (P.kpis || []).find((k) => k && k.id === id);
    if (!pk) return null;
    const em = (C.ctx && C.ctx.em) || C.engineMap({});
    return { k: pk, ctx: { doc: { kpis: [], kpiUpdates: [], keyResults: [], stageGates: [] }, docKey: '', divId: '', objId: '', em: em, today: C.D.today, P: P } };
  }
  function itemCard(C, id, at) {
    const it = itemOf(C, id);
    if (!it) return null;
    const k = it.k, ctx = it.ctx, em = ctx.em, td = ctx.today, doc = ctx.doc;
    const P = ctx.docKey ? pool(C, ctx) : ITEMS.pool(C, em);
    const b = ITEMS.kpiBrief(k, P, em);
    const def = RD.definerOf(k, P) || k;
    const member = isMember(k), lk = member ? RD.linkOf(k, P) : null, calc = isCalc(k);
    const isGate = k.hostType === 'stageGate';
    let sub;
    if (k.hostType === 'keyResult' && !modelById(pf(C), k.objectiveId)) { const kr = (doc.keyResults || []).find((r) => r.id === k.hostId); sub = 'KPI of ' + (kr ? krLabel(doc, kr) + ' · ' + (kr.statement || kr.id) : 'a key result'); }
    else if (isGate) { const g = (doc.stageGates || []).find((r) => r.id === k.hostId); sub = 'Target of ' + (g ? gateLabel(doc, g) + ' · ' + (g.name || g.id) : 'a stage-gate'); }
    else sub = 'KPI of the ' + hostLabel(C, ctx, k);
    const tags = [];
    if (b.partial) tags.push('Partial');
    if (member) {
      const up = chainUp(k, P).slice(1);
      tags.push('Linked' + (up.length ? ' → ' + up.map((y) => shortHost(C, ctx, y)).join(' → ') : ''));
      tags.push(lk && lk.type === 'direct' ? 'Inherited' : k.target != null ? 'Override' : 'Inherited');
    }
    if (calc) tags.push('Worked out');
    const pt = follows(k) ? PORT.brief(C, k) : null;                      // one that follows the portal says its samples (mods/port)
    if (pt) tags.push.apply(tags, pt.tags);
    const own = member && !(lk && lk.type === 'direct') && k.target != null;
    const how = pt ? pt.how : b.isStat ? (STAT_WORD[def.statistic || 'average'] || 'Average') + (b.expected ? ', ' + Math.min(b.n, b.expected) + ' of ' + b.expected + ' samples' : ' of its readings')
      : b.isBin ? 'Pass or fail' : calc ? 'Worked out from other readings' : 'One reading at a time';
    const T = ITEMS.part;
    const parts = [
      T.status([{ tone: b.tone, word: b.word }], tags),
      T.value(b.value, b.isBin ? 'Passes when a reading passes' : 'Target ' + b.target + (own ? ', this objective’s own' : ''), how)
    ];
    const rs = RD.readingsFor(RD.readingSourceId(k, P), em);
    const val = (u) => (b.isBin ? (Number(u.value) >= 1 ? 'Pass' : 'Fail') : withUnit(fmtNum(u.value), b.unit));
    const who = (u) => (u.by ? F.first(u.by) : '');
    if (pt) {
      if (pt.rows.length) parts.push(T.rows(pt.stat ? 'Samples it reads' : 'Its sample', pt.rows.slice(0, 3).map((y) => ({ name: [y.name, F.dayAuto(y.day, td), y.by ? F.first(y.by) : ''].filter(Boolean).join(' · '), value: y.v })),
        pt.rows.length > 3 ? 'And ' + (pt.rows.length - 3) + ' more' : ''));
      parts.push(T.facts([{ k: 'Reads', v: pt.reads }]));
    } else if (b.isStat) {
      parts.push(rs.length ? T.rows('Latest readings', rs.slice(0, 3).map((u) => ({ name: [F.stamp(u.timestamp), who(u), u.src && u.src.portal === 'analysis' ? 'Analysis' : ''].filter(Boolean).join(' · '), value: val(u) })),
        'Scores ' + F.score(b.score) + (b.expected > b.n ? ' · ' + (b.expected - b.n) + ' to go' : ''))
        : T.facts([{ k: 'Readings', v: 'None yet' }]));
    } else {
      const u = rs[0];
      const facts = [{ k: 'Last reading', v: u ? [F.dayAuto(F.dayOfMs(u.timestamp), td), val(u), who(u)].filter(Boolean).join(', ') : 'None yet' }];
      if (member) { const ct = chainText(C, ctx, k, P); if (ct) facts.push({ k: 'Linked to', v: F.cap(ct) + (lk && lk.type === 'specification' ? '' : '. A reading here reaches it too.') }); }
      if (calc) facts.push({ k: 'Worked out', v: calcNote(k).replace(/^Worked out: /, '') });
      parts.push(T.facts(facts));
    }
    /* a value you click: a statistical KPI opens its readings rather than taking one in place (H-4) */
    let act = '';
    if (at.key === 'kpi.value' || at.key === 'review.value') act = pt ? 'Click to see its samples' : calc ? 'Click to see its readings' : b.isStat ? (C.isRo() ? 'Click to see its readings' : 'Click to see its readings and add one') : C.isRo() ? 'Click to see its readings' : '';
    return { kindLabel: isGate ? 'Gate target' : 'KPI', act: act, name: b.name, sub: sub, parts: parts };
  }
  ITEMS.kind('kpi', { label: 'KPI', build: itemCard });

  return {
    table, post, openTarget, openEdit, openLink, openOverride, openConnect, openAll, del, unlink,
    commitPending, removeHost,
    draftItems, draftTable, draftCounts, draftChanged, applyDraft, unlinkRec, detach, nextUp,
    pool: (C, ctx) => pool(C, ctx), parts, describe, summary,
    hostLabel: (C, ctx, k) => hostLabel(C, ctx, k),
    /* module-internal (used by MODS.kpi) */
    _vm: { targetVM, linkVM, overrideVM, connectVM, allVM, latestVM },
    _util: { fmtNum, withUnit, clip, hostTitle, docOf, gateLabel, krLabel }
  };
})();

MODS.kpi = {
  state: {
    kpi_ed: null,          // inline value editor { k: tableKey|kpiId, id, v, err }
    kpi_rd: null,          // open readings drawer { k, id }
    kpi_rdv: '', kpi_rdFor: '', kpi_rdBatch: '', kpi_rdErr: '',
    kpi_prov: {},          // provenance rows open, by tableKey|kpiId
    kpi_hl: '',            // KPI highlighted after a search or a "Latest readings" click
    kpi_idxReady: false,   // the analysis index has been loaded once this session
    kpi_badIdx: false      // Settings simulation: the portal publishes an unreadable index
  },
  wide: ['kpi.connect', 'kpi.all'],
  vm(C, ctx) {
    const V = KPI._vm;
    /* parts are computed lazily (only what the template reads) and never throw into the render */
    const safe = (name, fn) => C.memo('kpi.vm.' + name, () => {
      try { return fn(); } catch (e) {
        console.error('[kpi] ' + name + ' failed', e);
        (C._vmErrors || (C._vmErrors = [])).push('kpi.' + name + ': ' + (e && e.message ? e.message : e));
        return null;
      }
    });
    return {
      get tg() { return safe('tg', () => V.targetVM(C, ctx)); },
      get lk() { return safe('lk', () => V.linkVM(C, ctx)); },
      get ov() { return safe('ov', () => V.overrideVM(C, ctx)); },
      get cd() { return safe('cd', () => V.connectVM(C, ctx)); },
      get all() { return safe('all', () => V.allVM(C, ctx)); },
      get latest() { return safe('latest', () => V.latestVM(C, ctx)); },
      get settings() {
        return safe('set', () => ({
          badIdx: !!C.state.kpi_badIdx,
          toggleBadIdx: (e) => C.setState({ kpi_badIdx: !!(e && e.target ? e.target.checked : !C.state.kpi_badIdx), kpi_idxReady: false })
        }));
      }
    };
  },
  searchLabel: 'KPIs',
  /* KPIs of this division by name; picking one opens its objective on the right tab and shows it in "Readings" */
  search(C, ctx, q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    const doc = KPI._util.docOf(C, ctx);
    const P = KPI.pool(C, ctx);
    const out = [];
    (doc.kpis || []).forEach((k) => {
      const nm = RD.kpiName(k, P) || '';
      if (!nm || nm.toLowerCase().indexOf(q) < 0 || !k.objectiveId || RD.isCopyId(k.id)) return;
      const o = (C.D.portfolio.objectives || []).find((x) => x.id === k.objectiveId);
      if (!o || TENT.hidden(C.D.portfolio, o.id)) return;   // tentative or dropped in Planning: not here
      out.push({
        label: nm,
        sub: 'On ' + KPI.hostLabel(C, ctx, k) + ', ' + o.statement,
        go: () => {
          const tab = k.hostType === 'stageGate' ? 'gates' : k.hostType === 'task' ? 'overview' : 'krs';   // no Tasks tab: a stored task KPI is shown in Readings only
          if (typeof shellOpenObjective === 'function') shellOpenObjective(C, o.id);
          else C.setState({ objId: o.id, menu: '', sheets: [] });
          C.setState({ tab, menu: '' });
          const ctx2 = typeof APP_CTX === 'function' ? APP_CTX(C) : ctx;
          KPI.openAll(C, ctx2, k.id);
        }
      });
    });
    return out.slice(0, 8);
  },
  /* the module's public namespace, for scenario tests (C.MODS.kpi.api) */
  api: KPI
};
/* the target editors' fields, for what someone else changes while they're open (kit/safe.js) */
SAFE.edit('kpi.target', { name: ['name'], type: ['target type'], dir: ['direction', (v) => ({ decrease: 'at most', down: 'at most', range: 'between' }[v] || 'at least')], target: ['target'], rangeLo: ['low end'], rangeHi: ['high end'], rangeMode: ['range', (v) => (v === 'pct' ? 'average ± width %' : 'low to high')],
  rangeCenter: ['average'], rangePct: ['width'], unit: ['unit'], statistic: ['statistic'], readCount: ['read count'], readsFrom: ['sample', () => null] });
SAFE.edit('kpi.override', { name: ['name'], target: ['target'], lo: ['low end'], hi: ['high end'] });

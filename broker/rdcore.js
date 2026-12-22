/* ============================================================================
   Unified R&D Suite — Shared Core (frozen spec v1.3)
   Pure logic only. No DOM, no network. Runs headless in Node and injects into
   the browser shells via build.py (between the CORE markers).

   Conventions (spec v1.3)
   -----------------------
   - Dates are integer day-counts (days since an arbitrary epoch). Shells convert
     ISO <-> day-count; the core only does max / +lag arithmetic.
   - percentComplete is an integer 0..100.
   - A KPI is the measurement atom, hosted by exactly one Key Result or one
     stage-gate (kpi.hostType / kpi.hostId). A value enters ONLY via kpiUpdates
     (in an exec doc), keyed by kpiId; a KPI's current value = the latest update
     by timestamp.
   - Scoring rolls up: KPI score -> Key Result score (mean of its KPIs) ->
     Objective score (mean of its Key Results). Stage-gate KPIs are gating only
     and never feed the objective OKR score (spec v1.3 §A, decision #1).
   - Unscored (g1'): a KPI with NO target is excluded from its KR's mean entirely
     — it is not a target. A KPI that HAS a target but no read counts as 0, so a
     group cannot score on the strength of the one member somebody measured. If
     NOTHING in the group has been read the group is unscored (null), because
     "not measured" is absence of information, not failure. A KR with no scorable
     KPIs is unscored; an objective with no scorable KRs has no band, not zero.
     No synthesized KRs (decision #3).
   - For direction 'range', score is 100 inside [lo,hi] and falls off linearly to
     0 at one full band-width outside the band.
   ============================================================================ */

(function (root) {
  'use strict';

  // ---- small helpers --------------------------------------------------------
  function mean(arr) {
    if (!arr.length) return null;
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  // ---- IDs ------------------------------------------------------------------
  // Type-prefixed, parent-scoped, monotonic counter. The counter is an
  // ALLOCATION number, never a position: reordering existing ids never changes
  // the next id. Display order lives in the separate `order` field.
  var ID_PREFIX = {
    unit: 'UNIT', division: 'DIV', initiative: 'INIT', milestone: 'MS', objective: 'OBJ',
    keyResult: 'KR', stageGate: 'SG', task: 'TSK', kpi: 'KPI', kpiGroup: 'KPG',
    product: 'PRD', model: 'MDL', stageGateSet: 'SGSET'
  };
  // Structural levels pad to 2 digits; leaf metrics use plain integers.
  var ID_PAD = { initiative: 2, milestone: 2, objective: 2 };

  function stemFromParent(type, parentId, opts) {
    if (type === 'division' || type === 'unit') return opts.code;   // explicit short code, e.g. "FC" / "BIZ"
    var parentStem = parentId.substring(parentId.indexOf('-') + 1); // "DIV-FC"->"FC", "INIT-FC-01"->"FC-01"
    if (type === 'objective') return parentStem + '-' + opts.quarter; // parent is the division
    return parentStem;
  }

  // allocId(type, parentId, existingIds, opts?)
  //   division:  opts.code required (parentId may be null)
  //   objective: opts.quarter required, parentId = division id
  //   others:    parentId = immediate logical parent (initiative / objective / host)
  function allocId(type, parentId, existingIds, opts) {
    opts = opts || {};
    var prefix = ID_PREFIX[type];
    if (!prefix) throw new Error('allocId: unknown type ' + type);
    var stem = stemFromParent(type, parentId, opts);
    if (type === 'division' || type === 'unit') {
      var did = prefix + '-' + stem;
      if (existingIds.indexOf(did) !== -1) throw new Error('allocId: duplicate ' + type + ' code ' + stem);
      return did;
    }
    var base = prefix + '-' + stem + '-';
    var max = 0;
    for (var i = 0; i < existingIds.length; i++) {
      var id = existingIds[i];
      if (id.indexOf(base) === 0) {
        var n = parseInt(id.slice(base.length), 10);
        if (!isNaN(n) && n > max) max = n;
      }
    }
    var next = max + 1;
    var pad = ID_PAD[type] || 0;
    var num = pad ? String(next).padStart(pad, '0') : String(next);
    return base + num;
  }

  // ---- KPI levels + typed-link resolution (Unified KPI Model) --------------
  // A KPI is the measurement atom, hosted at a level (hostType). Levels rank the
  // hierarchy for link-direction validation + default-type lookup ONLY; they do
  // NOT drive resolution. Resolution follows explicit typed parent links (see the
  // typed-link block below). Legacy groupId/isDefiner data is normalized on the
  // fly (linkOf) and scores identically.
  var KPI_LEVEL = { product: 5, component: 4, initiative: 3, milestone: 3, keyResult: 2, stageGate: 1, task: 0 };
  var PORTFOLIO_KEY = '__portfolio__';   // reserved docs-map key: portfolio KPIs join resolution, skipped by structural iteration

  function progressLinear(value, target, direction) {
    if (direction === 'up')   return target === 0 ? 0 : 100 * value / target;
    if (direction === 'down') {
      // 'down' is scored by the ratio target/value, which needs a guard at zero because it divides by
      // the measurement. That guard used to return 0 for a measured zero — the WORST score for the BEST
      // possible result. It bit hardest on spread statistics, where zero is the ideal: three identical
      // samples give CV = 0, i.e. perfect repeatability, and scored 0. Stating the rule directly instead
      // of patching the singularity also fixes the sign cases the ratio never handled.
      if (value <= target) return 100;      // met or beaten (covers zero, and negatives on both sides)
      if (value <= 0) return 0;             // worse than target and non-positive: the ratio is meaningless
      return 100 * target / value;          // worse than target: partial credit by ratio
    }
    return 0;
  }
  function progressRange(value, lo, hi) {
    if (value >= lo && value <= hi) return 100;
    var width = (hi - lo) || 1;
    var d = value < lo ? (lo - value) : (value - hi);
    return 100 * Math.max(0, 1 - d / width);
  }

  // ---- statistics (for statistical KPI targets) ----------------------------
  function statSum(xs){ var s=0; for(var i=0;i<xs.length;i++) s+=xs[i]; return s; }
  function statAverage(xs){ return xs.length ? statSum(xs)/xs.length : null; }
  function statMedian(xs){ if(!xs.length) return null; var a=xs.slice().sort(function(p,q){return p-q;}); var m=Math.floor(a.length/2); return a.length%2 ? a[m] : (a[m-1]+a[m])/2; }
  function statMax(xs){ if(!xs.length) return null; var m=xs[0]; for(var i=1;i<xs.length;i++) if(xs[i]>m) m=xs[i]; return m; }
  function statMin(xs){ if(!xs.length) return null; var m=xs[0]; for(var i=1;i<xs.length;i++) if(xs[i]<m) m=xs[i]; return m; }
  function statStdDev(xs){ if(xs.length<2) return xs.length?0:null; var mu=statAverage(xs),s=0; for(var i=0;i<xs.length;i++){ var d=xs[i]-mu; s+=d*d; } return Math.sqrt(s/(xs.length-1)); }
  function statCV(xs){ var mu=statAverage(xs); if(mu==null||mu===0) return null; var sd=statStdDev(xs); return sd==null?null:(sd/Math.abs(mu))*100; }
  function statRange(xs){ if(!xs.length) return null; return statMax(xs)-statMin(xs); }
  function computeStat(name, xs){
    switch(name){
      case 'average': return statAverage(xs);
      case 'median':  return statMedian(xs);
      case 'stddev':  return statStdDev(xs);
      case 'cv':      return statCV(xs);
      case 'range':   return statRange(xs);
      case 'max':     return statMax(xs);
      case 'min':     return statMin(xs);
      case 'sum':     return statSum(xs);
    }
    return statAverage(xs);
  }
  // A KPI may BORROW another KPI's readings (kpi.readsFrom) so that one sample feeds several statistics —
  // e.g. an average target and a CoV target over the same 10 points, entered once. The statistic still comes
  // from each KPI's own definer, so only the data is shared. Follows the chain to whoever actually holds the
  // readings; cycle-safe, and a KPI without readsFrom resolves to itself (unchanged).
  // NOTE: this is a deliberate stopgap for a first-class sample entity — the data still lives on a privileged
  // KPI rather than on the sample it belongs to.
  // ---- the engine memo (December 9; claude/performance-audit.md) -------------------------------------------------
  // A page turns it on while it draws (cacheOn(stamp) ... cacheOff()), when nothing changes the documents. Then the
  // lookups below are built once per object (KPIs by id, children by parent, legacy groups, readings by KPI, KPIs by
  // host, key results by id and by objective, objective quarters) and KPI, key result and objective scores are kept,
  // each hanging off the object it was worked out from (a WeakMap). A new stamp drops all of it. The rule it rests on:
  // every change to a document comes with a new stamp (Calm: C.mutate and every document NET installs bump D.version,
  // and the stamp carries it and today). Off, which is how the Hub, the broker and anything that never turns it on
  // run, every function below computes exactly as before.
  var MEMO = null;
  function cacheOn(stamp) {
    if (!MEMO || MEMO.stamp !== stamp) MEMO = { stamp: stamp, bags: new WeakMap(), live: true, n: { bags: 0, hits: 0, misses: 0 } };
    else MEMO.live = true;
  }
  function cacheOff() { if (MEMO) MEMO.live = false; }
  // for tests: is it on, for which stamp, how many objects carry a memo, and how many scores came from it or were worked out
  function cacheStats() {
    return MEMO ? { stamp: MEMO.stamp, live: MEMO.live, bags: MEMO.n.bags, hits: MEMO.n.hits, misses: MEMO.n.misses }
                : { stamp: null, live: false, bags: 0, hits: 0, misses: 0 };
  }
  // the memo kept on one object (a documents map, a KPI list, the portfolio), or null while the memo is off
  function bagOf(o) {
    if (!MEMO || !MEMO.live || !o || typeof o !== 'object') return null;
    var b = MEMO.bags.get(o);
    if (!b) { b = {}; MEMO.bags.set(o, b); MEMO.n.bags++; }
    return b;
  }
  function readingSourceId(kpi, kpis){
    if(!kpi) return null;
    var seen={}, cur=kpi;
    while(cur && cur.readsFrom && !seen[cur.id]){
      seen[cur.id]=1;
      var nx=kpiById(cur.readsFrom, kpis||[]);
      if(!nx || nx.id===cur.id) break;
      cur=nx;
    }
    return cur.id;
  }
  // all readings posted to a kpi id, newest first
  function readingsFor(kpiId, execDocs){
    var bg=bagOf(execDocs);
    if(bg){                                    // memo: every KPI's readings, newest first, sorted once (a copy each time)
      var ri=bg.reads;
      if(!ri){ ri=bg.reads=new Map();
        for(var dv in execDocs){ if(!execDocs.hasOwnProperty(dv)) continue;
          var us=execDocs[dv].kpiUpdates||[];
          for(var j=0;j<us.length;j++){ var ra=ri.get(us[j].kpiId); if(!ra) ri.set(us[j].kpiId, ra=[]); ra.push(us[j]); } }
        ri.forEach(function(ra){ ra.sort(function(a,b){ return (b.timestamp||0)-(a.timestamp||0); }); }); }
      var hr=ri.get(kpiId); return hr?hr.slice():[];
    }
    var out=[];
    for(var div in execDocs){ if(!execDocs.hasOwnProperty(div)) continue;
      var ups=execDocs[div].kpiUpdates||[];
      for(var i=0;i<ups.length;i++) if(ups[i].kpiId===kpiId) out.push(ups[i]);
    }
    out.sort(function(a,b){ return (b.timestamp||0)-(a.timestamp||0); });
    return out;
  }
  // resolved value for a member id honoring the definer's targetType:
  // 'statistical' aggregates the latest readCount readings; else the newest reading.
  function resolvedReadingValue(kpiId, defn, execDocs){
    var ups=readingsFor(kpiId, execDocs);
    if(!ups.length) return null;
    if(defn && defn.targetType==='statistical'){
      // aggregate the CURRENT BATCH; readCount is the expected sample size (completeness), not a window.
      // With no batches present this is every reading, exactly as before.
      var cur=currentBatchReadings(ups);
      var xs=[]; for(var i=0;i<cur.length;i++){ var v=Number(cur[i].value); if(!isNaN(v)) xs.push(v); }
      if(!xs.length) return null;
      return computeStat(defn.statistic||'average', xs);
    }
    return ups[0].value;
  }
  // count of numeric readings posted to a kpi id — for statistical-target completeness (N / expected)
  // ONE reading list per key read, whatever its source. A linked key read reads through the KPI's
  // posted readings (following readsFrom, so a borrowed sample is counted where it lives — same
  // resolution the KPI table uses); an unlinked one reads its own store on the experiment. The cell,
  // the completeness badge and the matcher must all consume THIS and never count for themselves,
  // or the table and the verdict can disagree about how much data exists.
  // Always oldest-first, so values[values.length-1] is the most recent reading for both sources.
  function keyReadReadings(keyRead, ctx) {
    ctx = ctx || {};
    var kr = keyRead || {};
    if (kr.source_kpi_gid) {
      var kpis = ctx.kpis || [];
      var kpi = kpiById(kr.source_kpi_gid, kpis);
      var srcId = kpi ? readingSourceId(kpi, kpis) : kr.source_kpi_gid;
      var ups = readingsFor(srcId, ctx.execDocs || {}), xs = [];
      // readingsFor is newest-first and stable, so ties keep document order. Reverse-iterating would
      // flip them — and a batch import gives every row the same timestamp. Sort ascending instead:
      // a stable sort leaves equal timestamps in the order they were posted.
      ups = ups.slice().sort(function (a, b) { return (a.timestamp || 0) - (b.timestamp || 0); });
      for (var i = 0; i < ups.length; i++) {
        var v = Number(ups[i].value);
        if (isFinite(v)) xs.push(v);
      }
      return { values: xs, n: xs.length, source: 'kpi', kpiId: srcId };
    }
    var store = (ctx.experiment && ctx.experiment.key_read_readings) || {};
    var raw = store[kr.id];
    /* Unlinked readings honour batches the same way linked ones do: the statistic is the CURRENT batch,
       earlier ones stay stored but stop counting. An entry may be a bare number (legacy, hand-entered),
       {v,src} (imported), or {v,batch} — all three are one implicit batch unless a batch is stamped. */
    var entries = readingEntries(raw);
    var cur = latestEntryBatch(entries);
    var vals = [];
    for (var i = 0; i < entries.length; i++) {
      if (entryBatchOf(entries[i]) === cur) vals.push(entries[i].v);
    }
    return { values: vals, n: vals.length, source: 'local', kpiId: null };
  }

  // A stored unlinked reading is EITHER a bare number (hand-entered, legacy) OR {v, src} (imported,
  // carries per-reading provenance). readingValues pulls the numbers from either shape so every caller
  // that only wants values keeps working across the migration; readingEntries keeps v alongside src.
  function readingValue(entry) {
    if (entry && typeof entry === 'object') return _finiteNum(entry.v);
    return _finiteNum(entry);
  }
  function readingValues(raw) {
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) { var v = readingValue(raw[i]); if (v !== null) out.push(v); }
      return out;
    }
    return parseReads(raw);                       // a string or scalar still parses (legacy safety)
  }
  function readingEntries(raw) {
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var e = raw[i], v = readingValue(e);
        if (v === null) continue;
        var ent = { v: v, src: (e && typeof e === 'object' && e.src) ? e.src : null };
        /* carry the batch through: dropping it here made every entry read as unbatched and the
           scoping silently did nothing */
        if (e && typeof e === 'object' && e.batch != null) ent.batch = e.batch;
        out.push(ent);
      }
      return out;
    }
    var xs = parseReads(raw);
    for (var j = 0; j < xs.length; j++) out.push({ v: xs[j], src: null });
    return out;
  }

  // Everything the current-step cell and the matcher need about one key read, from ONE reading list.
  // readsComplete already treats a null readCount as "complete once there is any read", so a
  // single-valued key read and a statistical one answer completeness through the same call.
  function keyReadCurrent(keyRead, ctx) {
    ctx = ctx || {};
    var kr = keyRead || {};
    var kpi = kr.source_kpi_gid ? kpiById(kr.source_kpi_gid, ctx.kpis || []) : null;
    var st = keyReadStat(kr, kpi);
    var r = keyReadReadings(kr, ctx);
    var summary = null, value = null;
    if (st.statistical) { summary = statSummary(r.values, st.statistic); value = summary.value; }
    else if (r.n) { value = r.values[r.n - 1]; }
    var sample = readsComplete(r.n, st.readCount);
    return {
      value: value, n: r.n, values: r.values, source: r.source,
      stat: st, summary: summary, sample: sample, complete: !!sample.complete
    };
  }

  // Is there enough measured data to conclude? An experiment with no key reads has nothing to
  // measure, so it is trivially complete — the conclusion is a pure judgement call.
  function experimentDataComplete(exp, ctx) {
    var krs = (exp && exp.key_reads) || [];
    if (!krs.length) return { complete: true, missing: [], short: [], noKeyReads: true };
    var missing = [], short = [];
    for (var i = 0; i < krs.length; i++) {
      var c = keyReadCurrent(krs[i], ctx);
      if (!c.n) missing.push(krs[i].id);
      else if (!c.complete) short.push(krs[i].id);
    }
    return { complete: !missing.length && !short.length, missing: missing, short: short, noKeyReads: false };
  }

  /* ---- Reading batches ---------------------------------------------------------------------------
     A statistical KPI aggregates every reading posted to it — readCount is the expected sample size,
     not a window. So re-measuring used to mean the new numbers were diluted by the old ones, and the
     only way to refresh a statistic was to delete every prior reading.
     A reading may now carry a `batch` id. The statistic is computed over the LATEST batch only; earlier
     batches stay in the document as history and stay visible, they simply stop counting. Readings with
     no batch (everything posted before this existed) are treated as one implicit original batch, so
     nothing changes for a KPI that has never been re-batched. */
  /* An unlinked entry carries its batch on the entry itself. There are no timestamps here — the array
     IS the order things were recorded in — so the current batch is the one the LAST entry belongs to. */
  function entryBatchOf(e){ return (e && e.batch != null) ? String(e.batch) : ''; }
  function latestEntryBatch(entries){
    if (!entries || !entries.length) return '';
    return entryBatchOf(entries[entries.length - 1]);
  }
  function batchIdOf(u){ return (u && u.batch != null) ? String(u.batch) : ''; }
  function latestBatchId(ups){
    /* The batch of the most recent reading is current. Using a max over ids would depend on how they are
       generated; recency matches what the user actually did last.
       This picks the newest by TIMESTAMP rather than trusting array order: inside cascade the list comes
       from readingsFor and is already sorted, but this is exported, and a caller handing over a raw
       kpiUpdates slice would otherwise get a silently wrong answer. */
    if (!ups || !ups.length) return '';
    var best = null;
    for (var i = 0; i < ups.length; i++) {
      var r = ups[i];
      if (!r || isNaN(Number(r.value))) continue;
      if (best === null || (r.timestamp || 0) > (best.timestamp || 0)) best = r;
    }
    return best ? batchIdOf(best) : '';
  }
  function currentBatchReadings(ups){
    if (!ups || !ups.length) return [];
    var cur = latestBatchId(ups);
    var out = [];
    for (var i = 0; i < ups.length; i++) { if (batchIdOf(ups[i]) === cur) out.push(ups[i]); }
    return out;
  }
  // every batch on a KPI, newest first: [{ batch, readings, n, current }]
  function readingBatches(kpiId, execDocs){
    var ups = readingsFor(kpiId, execDocs), order = [], by = {};
    ups.forEach(function(u){
      var b = batchIdOf(u);
      if (!by[b]) { by[b] = { batch: b, readings: [], n: 0, current: false }; order.push(b); }
      by[b].readings.push(u);
      if (!isNaN(Number(u.value))) by[b].n++;
    });
    var cur = latestBatchId(ups);
    order.forEach(function(b){ by[b].current = (b === cur); });
    return order.map(function(b){ return by[b]; });
  }
  function newBatchId(){ return 'b_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function readingCount(kpiId, execDocs){
    /* the CURRENT batch only: n/readCount asks "is this sample complete", and a finished older batch
       must not make a half-measured new one read as done. */
    var ups=currentBatchReadings(readingsFor(kpiId, execDocs)), n=0;
    for(var i=0;i<ups.length;i++){ if(!isNaN(Number(ups[i].value))) n++; }
    return n;
  }

  // latest reading posted to a specific KPI id (the host where it was entered)
  function kpiCurrentValue(kpiId, execDocs) {
    var latest = null;
    for (var div in execDocs) {
      if (!execDocs.hasOwnProperty(div)) continue;
      var ups = execDocs[div].kpiUpdates || [];
      for (var i = 0; i < ups.length; i++) {
        if (ups[i].kpiId === kpiId) {
          if (!latest || ups[i].timestamp > latest.timestamp) latest = ups[i];
        }
      }
    }
    return latest ? latest.value : null;
  }

  function allKpis(execDocs) {
    var bg = bagOf(execDocs);
    if (bg && bg.allKpis) return bg.allKpis;   // memo: one list per documents map (read only, as every caller treats it)
    var out = [];
    for (var div in execDocs) {
      if (!execDocs.hasOwnProperty(div)) continue;
      var ks = execDocs[div].kpis || [];
      for (var i = 0; i < ks.length; i++) out.push(ks[i]);
    }
    if (bg) bg.allKpis = out;
    return out;
  }
  // ---- typed-link resolution (Unified KPI Model, Phase B) ------------------
  // Each KPI optionally points at ONE parent via linkParent + linkType
  // (direct|contribute|specification) + optional linkPriority; the tree IS the
  // group and its root (linkParent==null) owns identity + authors the target.
  //   direct        : child shows the parent's target exactly (no override); value flows up
  //   contribute    : child may override the target (else inherit); value flows up
  //   specification : child may override the target (else inherit); value does NOT flow up (firewall)
  // Legacy groupId/isDefiner is normalized on the fly by linkOf (definer/standalone
  // -> root, every member -> contribute-child of its definer), so existing data
  // resolves identically. Precedence among contributors to a parent (§7): the
  // node's OWN reading (manual) ALWAYS ranks above its children; among children the
  // latest link wins (higher linkPriority), then direct outranks contribute, then
  // quarter (nulls last), then reading recency.
  var LINK_OWN_RANK = 3;                    // a node's own directly-posted reading
  function relationRank(type){ return type==='direct'?2 : type==='contribute'?1 : 0; }
  function kpiById(id, kpis){
    var bg=bagOf(kpis);
    if(bg){ var ix=bg.byId;                    // memo: the first KPI with each id
      if(!ix){ ix=bg.byId=new Map(); for(var j=0;j<kpis.length;j++) if(!ix.has(kpis[j].id)) ix.set(kpis[j].id, kpis[j]); }
      var hk=ix.get(id); return hk===undefined?null:hk; }
    for(var i=0;i<kpis.length;i++) if(kpis[i].id===id) return kpis[i]; return null; }
  function legacyDefinerId(kpi, kpis){
    var g=kpi.groupId; if(!g) return null; var first=null;
    var bg=bagOf(kpis);
    if(bg){ var gi=bg.groups;                  // memo: each group's first definer, else its first member
      if(!gi){ gi=bg.groups=new Map();
        for(var j=0;j<kpis.length;j++){ var gg=kpis[j].groupId; if(!gg) continue;
          var ge=gi.get(gg); if(!ge) gi.set(gg, ge={ first:null, def:null, hasDef:false });
          if(ge.first==null) ge.first=kpis[j].id;
          if(kpis[j].isDefiner && !ge.hasDef){ ge.def=kpis[j].id; ge.hasDef=true; } } }
      var gh=gi.get(g); return gh ? (gh.hasDef ? gh.def : gh.first) : null; }
    for(var i=0;i<kpis.length;i++){ if(kpis[i].groupId===g){ if(first==null) first=kpis[i].id; if(kpis[i].isDefiner) return kpis[i].id; } }
    return first;
  }
  // normalized link for either model: {parent, type, priority}
  function linkOf(kpi, kpis){
    if(kpi.linkParent !== undefined) return { parent:kpi.linkParent, type:kpi.linkType||'contribute', priority:kpi.linkPriority||0 };
    if(!kpi.groupId || kpi.isDefiner) return { parent:null, type:'contribute', priority:0 };
    var def=legacyDefinerId(kpi, kpis); return { parent:(def===kpi.id?null:def), type:'contribute', priority:(kpi.linkPriority||0) };
  }
  function rootOf(kpi, kpis){ var seen={}, cur=kpi;
    while(cur){ if(seen[cur.id]) return cur; seen[cur.id]=1; var lk=linkOf(cur,kpis);
      if(lk.parent==null) return cur; var p=kpiById(lk.parent,kpis); if(!p) return cur; cur=p; }
    return kpi; }
  function childrenOf(kpiId, kpis){
    var bg=bagOf(kpis);
    if(bg){ var ci=bg.kids;                    // memo: each parent's children, in list order (a copy each time: callers add to it)
      if(!ci){ ci=bg.kids=new Map(); for(var j=0;j<kpis.length;j++){ var pp=linkOf(kpis[j],kpis).parent; var ca=ci.get(pp); if(!ca) ci.set(pp, ca=[]); ca.push(kpis[j]); } }
      var hc=ci.get(kpiId); return hc?hc.slice():[]; }
    var out=[]; for(var i=0;i<kpis.length;i++) if(linkOf(kpis[i],kpis).parent===kpiId) out.push(kpis[i]); return out; }
  // wouldCreateCycle: true if pointing childId's parent at parentId would form a cycle — i.e. childId === parentId,
  // or childId already sits on parentId's ancestor chain. (A pre-existing upstream cycle is not attributed to this edit.)
  function wouldCreateCycle(childId, parentId, kpis){
    if(childId===parentId) return true;
    var seen={}, cur=kpiById(parentId,kpis);
    while(cur){ if(cur.id===childId) return true; if(seen[cur.id]) return false; seen[cur.id]=1;
      var lk=linkOf(cur,kpis); cur=(lk.parent!=null)?kpiById(lk.parent,kpis):null; }
    return false;
  }
  // ── product composition (model-to-model): edges are { id, parent, child }, meaning parent-model CONTAINS child-model.
  // A child model plugged into a parent model is a "sub-product". This edge list is the canonical graph (planning reads
  // it directly; the designer hosts the imported specs on a refModel-marked component). All four helpers are pure over
  // the edge array — no portfolio, no DOM.
  function compositionChildren(modelId, composition){ var out=[]; composition=composition||[]; for(var i=0;i<composition.length;i++) if(composition[i].parent===modelId) out.push(composition[i].child); return out; }
  function compositionParents(modelId, composition){ var out=[]; composition=composition||[]; for(var i=0;i<composition.length;i++) if(composition[i].child===modelId) out.push(composition[i].parent); return out; }
  function descendantModels(modelId, composition){ composition=composition||[]; var out={}, stack=[modelId];
    while(stack.length){ var kids=compositionChildren(stack.pop(), composition);
      for(var i=0;i<kids.length;i++) if(!out[kids[i]]){ out[kids[i]]=1; stack.push(kids[i]); } }
    var arr=[]; for(var k in out) arr.push(k); return arr; }
  // true if making parentModel contain childModel would form a composition cycle — i.e. same model, or childModel
  // already (transitively) contains parentModel. (A duplicate direct edge is the caller's check, not a cycle.)
  function wouldComposeCycle(parentModel, childModel, composition){
    if(parentModel===childModel) return true;
    return descendantModels(childModel, composition).indexOf(parentModel)!==-1;
  }
  // model N's importable specs: the keyResult-hosted DEFINER kpis scoped to that model (its headline specifications).
  // A parent system references these when N is plugged in as a sub-product; component-level internals are excluded.
  function importableModelKpis(modelId, kpis){
    var out=[]; kpis=kpis||[]; for(var i=0;i<kpis.length;i++){ var k=kpis[i];
      if(k.objectiveId===modelId && k.hostType==='keyResult' && linkOf(k,kpis).parent==null) out.push(k); }
    return out;
  }
  // score a bare value against a bare target (number, or {lo,hi} for range) given direction — 0..100 or null.
  // used for imported sub-product specs, where the value comes from the child doc and the target may be an override.
  function rawScore(value, target, dir){
    if(value==null || target==null) return null;
    var raw = (dir==='range' && target && typeof target==='object')
      ? progressRange(value, target.lo, target.hi)
      : progressLinear(value, target, dir);
    return clamp(raw, 0, 100);
  }
  // group = every KPI sharing a root (retained name/semantics for shells)
  function groupMembers(kpi, kpis){ var r=rootOf(kpi,kpis), out=[]; for(var i=0;i<kpis.length;i++) if(rootOf(kpis[i],kpis)===r) out.push(kpis[i]); return out; }
  // identity lives on the root (a lone KPI is its own root)
  function definerOf(kpi, kpis){ return rootOf(kpi, kpis); }
  function kpiDirection(kpi, kpis){
    var r = rootOf(kpi, kpis);
    if (pullTargetBlank(r)) { var at = pulledTarget(r); if (at) return at.direction; }   // with its target from the orders
    return r.direction;
  }
  function kpiUnit(kpi, kpis){ return rootOf(kpi, kpis).unit; }
  /* A linked target shows the metric it inherits from, EXCEPT where this copy has been given its own
     label. `localName` is that label: it belongs to this gate's row and is never followed up the link, so
     renaming a target here cannot rename the metric every other host reads. Everything else — direction,
     unit, target, value — still resolves through the definer; only the wording is local. */
  function kpiName(kpi, kpis){
    if (kpi && kpi.localName != null && String(kpi.localName).trim() !== '') return String(kpi.localName);
    return rootOf(kpi, kpis).name;
  }
  // the name this KPI inherits, ignoring any local label — for showing what it is really linked to
  function kpiSourceName(kpi, kpis){ return rootOf(kpi, kpis).name; }

  function objectiveQuarter(objId, execDocs){
    if(objId==null || !execDocs) return null; var pf=execDocs[PORTFOLIO_KEY]; if(!pf) return null;
    var bg=bagOf(pf);
    if(bg){ var qi=bg.objQ;                    // memo: each objective's quarter
      if(!qi){ qi=bg.objQ=new Map(); var os=pf.objectives||[]; for(var j=0;j<os.length;j++) if(!qi.has(os[j].id)) qi.set(os[j].id, os[j].quarter||null); }
      var hq=qi.get(objId); return hq===undefined?null:hq; }
    var objs=pf.objectives||[]; for(var i=0;i<objs.length;i++) if(objs[i].id===objId) return objs[i].quarter||null; return null;
  }
  function precKey(kpi, reading, rank, execDocs){
    return { priority:(kpi.linkPriority||0), rank:rank, quarter:objectiveQuarter(kpi.objectiveId, execDocs), ts:(reading?(reading.timestamp||0):0) };
  }
  function precCmp(x, y){                    // sort comparator: negative => x wins (ranks first)
    var xo=(x.rank===LINK_OWN_RANK)?1:0, yo=(y.rank===LINK_OWN_RANK)?1:0;
    if(xo!==yo) return yo-xo;                 // a node's OWN reading (manual) always beats linked children
    if(x.priority!==y.priority) return y.priority-x.priority;  // among children: higher linkPriority = latest link wins
    if(x.rank!==y.rank) return y.rank-x.rank;
    if(x.quarter!==y.quarter){ if(x.quarter==null) return 1; if(y.quarter==null) return -1; return x.quarter<y.quarter?1:-1; }
    return (y.ts||0)-(x.ts||0);
  }
  function latestReadingObj(kpiId, execDocs){ var ups=readingsFor(kpiId, execDocs); return ups.length?ups[0]:null; }

  // effective TARGET — walk UP the parent chain (§6)
  function effectiveTarget(kpi, kpis, seen){
    if (pullTargetBlank(kpi)) { var at = pulledTarget(kpi); return at ? at.target : null; }   // none typed: the orders' (November 13)
    seen=seen||{}; if(seen[kpi.id]) return null; seen[kpi.id]=1;
    var lk=linkOf(kpi,kpis);
    if(lk.parent==null) return kpi.target!=null?kpi.target:null;
    var P=kpiById(lk.parent,kpis); if(!P) return kpi.target!=null?kpi.target:null;
    if(lk.type==='direct') return effectiveTarget(P, kpis, seen);
    return kpi.target!=null ? kpi.target : effectiveTarget(P, kpis, seen);
  }
  // effective VALUE — own reading + direct/contribute children, precedence winner (§6/§7)
  // A parent may name its value sources EXPLICITLY (kpi.sources = [kpiId,...]) instead of each child
  // carrying linkParent. This exists because a milestone KPI lives in the portfolio doc while the KR KPIs
  // that feed it live in EXEC-<div> docs, which the planning app cannot write — so the link has to be stored
  // on the parent. sourcesOf is additive: a kpi with no `sources` behaves exactly as before.
  function sourcesOf(kpi, kpis){
    var out=[], ids=kpi.sources||[];
    for(var i=0;i<ids.length;i++){ var k=kpiById(ids[i], kpis); if(k) out.push(k); }
    return out;
  }
  // A product KPI or a model's specification may READ objective KPIs (December 8, Corey: "The product KPI just
  // needs the ability to read the KPI value from the objective KPI"). It names them in kpi.sources, as a milestone
  // target does, because Product spec cannot write Execution's documents. Unlike a milestone's sources:
  //   - each gives its OWN value: its own statistic over its own sample, as the objective's pages show it, and its
  //     sample completeness travels with it (entry.sample, which sampleOfEntry takes), so the product scores that
  //     value against its own target with the same discount;
  //   - its own link elsewhere (a specification link up to a model, say) is no firewall here: the product names it;
  //   - among everything that reaches the KPI, sources and KPIs linked to it alike, the NEWEST reading counts. A
  //     reading posted on the KPI itself still outranks them all, as everywhere.
  // A milestone target keeps its rules (best score, the milestone's statistic).
  function readsObjectives(kpi, ex){ return ex.length>0 && kpi.hostType!=='milestone'; }
  function newestReadingTs(kpiId, kpis, execDocs){
    var k=kpiById(kpiId, kpis), r=latestReadingObj(k ? readingSourceId(k, kpis) : kpiId, execDocs);
    return r ? (r.timestamp||0) : 0;
  }
  // effectiveValueEntry: like effectiveValue but reports WHICH contributor won, so callers can name the
  // source of a value. { value, src, own }, and for a KPI that reads objective KPIs also via (the source or
  // linked KPI it came through), ts (its newest reading) and, from a source, sample (that source's own).
  function effectiveValueEntry(kpi, kpis, execDocs, root, seen){
    seen=seen||{}; if(seen[kpi.id]) return null; seen[kpi.id]=1;
    if(kpi.final && typeof kpi.final==='object' && (isCopyId(kpi.id) || finalOf(kpi.objectiveId, execDocs))){   // its objective closed with this value (December 22, stampFinals)
      return kpi.final.value==null?null:{ value:kpi.final.value, src:kpi.id, own:true, sample:kpi.final.sample||null, key:precKey(kpi, null, LINK_OWN_RANK, execDocs) }; }
    if(kpi.pull){ var pv=pulledEntryValue(kpi, execDocs); return pv==null?null:{ value:pv, src:kpi.id, own:true, key:precKey(kpi, null, LINK_OWN_RANK, execDocs) }; }   // a pulled KPI: its statistic over what it pulls (see pulled KPIs)
    root = root || rootOf(kpi, kpis);
    var pool=[];
    var ownV=resolvedReadingValue(readingSourceId(kpi, kpis), root, execDocs);   // borrowed sample, own statistic
    if(ownV!=null) pool.push({ value:ownV, src:kpi.id, own:true, key:precKey(kpi, latestReadingObj(kpi.id, execDocs), LINK_OWN_RANK, execDocs) });
    var kids=childrenOf(kpi.id, kpis);
    var ex=sourcesOf(kpi, kpis);
    for(var j=0;j<ex.length;j++) if(kids.indexOf(ex[j])===-1) kids.push(ex[j]);   // explicit sources join the children
    var reads=readsObjectives(kpi, ex), above=null;
    if(reads){ above={}; for(var sk in seen) if(seen.hasOwnProperty(sk)) above[sk]=1; }   // each source walks on its own: only what is above it is off limits
    for(var i=0;i<kids.length;i++){ var lk=linkOf(kids[i],kpis);
      var isSrc=reads && ex.indexOf(kids[i])!==-1;
      if(!isSrc && lk.type==='specification') continue;                // firewall: value does not flow up
      var e, smp=null;
      if(isSrc){
        var mine={}; for(var ak in above) mine[ak]=1;
        e=effectiveValueEntry(kids[i], kpis, execDocs, null, mine);   // its own root: its own statistic
        if(e!=null && e.value!=null) smp=sampleOfEntry(kids[i], kpis, execDocs, e);
      } else e=effectiveValueEntry(kids[i], kpis, execDocs, root, seen);
      if(e!=null && e.value!=null){
        var ent={ value:e.value, src:e.src, own:false, key:precKey(kids[i], latestReadingObj(kids[i].id, execDocs), relationRank(lk.type), execDocs) };
        if(reads){ ent.via=kids[i].id; ent.ts=newestReadingTs(e.src, kpis, execDocs); if(smp) ent.sample=smp; }
        pool.push(ent);
      }
    }
    if(!pool.length) return null;
    if(reads){
      pool.sort(function(a,b){
        if(a.own!==b.own) return a.own?-1:1;                         // a reading posted on it outranks what it reads
        if((a.ts||0)!==(b.ts||0)) return (b.ts||0)-(a.ts||0);         // the newest reading counts
        return precCmp(a.key, b.key);
      });
      return pool[0];
    }
    // A milestone KPI draws from several sources at once and asks "did ANY of them meet the milestone?", so
    // the BEST-SCORING source wins — each contributor's value scored against THIS kpi's own target, not the
    // contributor's. (Pressure >= 40 bar fed by a 10 bar KR and a 40 bar KR -> the 40 bar KR wins.) A value
    // posted directly on the milestone KPI still overrides every source (LINK_OWN_RANK).
    var hasOwn=false; for(var p=0;p<pool.length;p++) if(pool[p].own) hasOwn=true;
    if(kpi.hostType==='milestone' && !hasOwn && pool.length>1){
      var tgt=effectiveTarget(kpi, kpis);
      var scored=kpi.targetType==='binary' || tgt!=null;
      if(scored){
        var probe={ targetType:kpi.targetType, target:tgt, direction:kpiDirection(kpi, kpis) };
        pool.sort(function(a,b){
          var sa=kpiScore(probe, a.value), sb=kpiScore(probe, b.value);
          if(sa==null) sa=-1; if(sb==null) sb=-1;
          if(sa!==sb) return sb-sa;                                     // best score first
          return precCmp(a.key, b.key);                                 // tie -> the existing precedence
        });
        return pool[0];
      }
    }
    pool.sort(function(a,b){ return precCmp(a.key, b.key); });
    return pool[0];                                                     // highest precedence contributor that has a value
  }
  function effectiveValue(kpi, kpis, execDocs, root, seen){
    var e=effectiveValueEntry(kpi, kpis, execDocs, root, seen);
    return e?e.value:null;
  }
  // public 2/3-arg aliases (harness + shells call these)
  function effTarget(kpi, kpis){ return effectiveTarget(kpi, kpis); }
  function effValue(kpi, kpis, execDocs){ return effectiveValue(kpi, kpis, execDocs); }
  // materialize legacy groupId/isDefiner into explicit link fields (apps: on load, write back on save)
  function migrateKpiLinks(kpis){ var changed=false;
    for(var i=0;i<kpis.length;i++){ var k=kpis[i]; if(k.linkParent!==undefined) continue;
      var lk=linkOf(k, kpis); k.linkParent=lk.parent; k.linkType=lk.type; if(lk.priority) k.linkPriority=lk.priority; changed=true; }
    return changed;
  }

  // kpiScore(kpi, currentValue) -> 0..100 or null. Pure formula against the
  // kpi's own direction/target (used for standalone KPIs and unit tests).
  function kpiScore(kpi, currentValue) {
    if (kpi.targetType === 'binary') {
      if (currentValue == null) return null;
      return currentValue >= 1 ? 100 : 0;
    }
    if (kpi.target == null) return null;
    if (currentValue == null) return null;
    var raw;
    if (kpi.direction === 'range') {
      raw = progressRange(currentValue, kpi.target.lo, kpi.target.hi);
    } else {
      raw = progressLinear(currentValue, kpi.target, kpi.direction);
    }
    return clamp(raw, 0, 100);
  }

  // group/level-aware score of a resolved value: resolved target (down) vs the value (up), direction
  // from the definer. This is the UNDISCOUNTED score — what the samples measured so far are worth.
  function scoreOfValue(kpi, kpis, value) {
    var defn = definerOf(kpi, kpis);
    if (defn.targetType === 'binary') {
      if (value == null) return null;
      return value >= 1 ? 100 : 0;
    }
    var target = effTarget(kpi, kpis);
    if (target == null) return null;
    if (value == null) return null;
    var dir = kpiDirection(kpi, kpis);
    var raw = (dir === 'range') ? progressRange(value, target.lo, target.hi)
                                : progressLinear(value, target, dir);
    return clamp(raw, 0, 100);
  }

  // ---- partial check-in: the sample-completeness discount ------------------------------------------
  // A statistical KPI with an expected sample size (readCount) is scored on what has been measured, then
  // DISCOUNTED by how much of the sample is in:   score = raw x min(n, readCount) / readCount.
  // Before this, two readings of twenty at target scored 100, and since gateAtTarget is score === 100 a
  // gate could AUTO-PASS on a tenth of its data. The discount closes that without a separate rule: a short
  // sample cannot reach 100. `raw` travels alongside so a screen can say what was withheld ("92 without
  // discount"); every number that is discounted must be shown with it, or a sampling gap reads as poor
  // performance. A KPI with no readCount, a non-statistical KPI and a binary KPI are never discounted.
  //
  // WHICH readings are counted matters. A linked member can be scored on readings posted elsewhere in its
  // group (effectiveValueEntry picks a winner from the pool), so n comes from the KPI whose readings WON,
  // read at that KPI's reading source (a borrowed sample counts where it lives). The expected size comes
  // from the root definer — the same record resolvedReadingValue takes the statistic from — so the
  // statistic and its completeness can never be measured over different data.
  function sampleOfEntry(kpi, kpis, execDocs, entry) {
    if (entry && entry.sample) return entry.sample;   // read from an objective KPI: that KPI's own sample (December 8)
    var root = rootOf(kpi, kpis);
    var stat = !!root && root.targetType === 'statistical';
    var want = stat && !root.pull ? Number(root.readCount) : NaN;      // a pulled KPI's sample is what it pulls: never discounted
    if (!stat || !isFinite(want) || !(want > 0)) {
      return { statistical: stat, expected: null, n: null, factor: 1, partial: false };
    }
    if (!entry || entry.value == null) return { statistical: true, expected: want, n: 0, factor: 1, partial: false };
    var src = kpiById(entry.src, kpis) || kpi;
    var n = readingCount(readingSourceId(src, kpis), execDocs);
    return { statistical: true, expected: want, n: n, factor: Math.min(n, want) / want, partial: n < want };
  }
  function kpiSample(kpi, kpis, execDocs) {
    return sampleOfEntry(kpi, kpis, execDocs, effectiveValueEntry(kpi, kpis, execDocs));
  }
  // kpiScoreParts -> { score, raw, n, expected, factor, partial }: the score that counts, the score on the
  // samples so far, and how far in. One pool resolution feeds both, so they always describe the same value.
  function copyParts(p) { return { score: p.score, raw: p.raw, n: p.n, expected: p.expected, factor: p.factor, partial: p.partial }; }
  function kpiScoreParts(kpi, kpis, execDocs) {
    var bg = bagOf(execDocs), pm = null;
    if (bg && kpi && typeof kpi === 'object' && kpis && typeof kpis === 'object') {   // memo: by documents map, KPI list and KPI
      var byList = bg.parts || (bg.parts = new WeakMap());
      pm = byList.get(kpis);
      if (!pm) byList.set(kpis, pm = new WeakMap());
      var hp = pm.get(kpi);
      if (hp) { MEMO.n.hits++; return copyParts(hp); }
      MEMO.n.misses++;
    }
    var out = kpiScorePartsNow(kpi, kpis, execDocs);
    if (pm) { pm.set(kpi, out); return copyParts(out); }
    return out;
  }
  function kpiScorePartsNow(kpi, kpis, execDocs) {
    var entry = effectiveValueEntry(kpi, kpis, execDocs);
    var raw = scoreOfValue(kpi, kpis, entry ? entry.value : null);
    var smp = sampleOfEntry(kpi, kpis, execDocs, entry);
    return {
      score: raw == null ? null : raw * smp.factor,
      raw: raw, n: smp.n, expected: smp.expected, factor: smp.factor,
      partial: raw != null && smp.partial
    };
  }
  // The score every rollup, band, gate check and app consumes: DISCOUNTED.
  function kpiScoreResolved(kpi, kpis, execDocs) { return kpiScoreParts(kpi, kpis, execDocs).score; }
  // What the same KPI scores on its samples so far, ignoring how many are missing.
  function kpiScoreRaw(kpi, kpis, execDocs) { return kpiScoreParts(kpi, kpis, execDocs).raw; }

  // all KPIs hosted by (hostType, hostId), scanned across exec docs
  function kpisFor(hostType, hostId, execDocs) {
    var bg = bagOf(execDocs);
    if (bg) {                                  // memo: KPIs by host type, then host id, in document order (a copy each time)
      var hi = bg.hosts;
      if (!hi) {
        hi = bg.hosts = new Map();
        for (var dv in execDocs) {
          if (!execDocs.hasOwnProperty(dv)) continue;
          var kk = execDocs[dv].kpis || [];
          for (var j = 0; j < kk.length; j++) {
            var ht = hi.get(kk[j].hostType); if (!ht) hi.set(kk[j].hostType, ht = new Map());
            var ha = ht.get(kk[j].hostId); if (!ha) ht.set(kk[j].hostId, ha = []);
            ha.push(kk[j]);
          }
        }
      }
      var hb = hi.get(hostType), hh = hb ? hb.get(hostId) : null;
      return hh ? hh.slice() : [];
    }
    var out = [];
    for (var div in execDocs) {
      if (!execDocs.hasOwnProperty(div)) continue;
      var ks = execDocs[div].kpis || [];
      for (var i = 0; i < ks.length; i++) {
        if (ks[i].hostType === hostType && ks[i].hostId === hostId) out.push(ks[i]);
      }
    }
    return out;
  }

  // hasTarget -> is this KPI actually a target at all? Binary KPIs carry an implicit target; otherwise a
  // target must be defined, either its own or inherited through a link. A KPI with NO target is not a target
  // and must stay out of BOTH the numerator and the denominator — otherwise adding an unconfigured KPI would
  // drag the score down.
  function hasTarget(kpi, kpis) {
    if (definerOf(kpi, kpis).targetType === 'binary') return true;
    return effTarget(kpi, kpis) != null;
  }

  // meanScorable -> mean over every TARGET, counting an unread target as 0. (g1', supersedes g1.)
  //
  // This used to push only non-null scores, i.e. it silently dropped targets nobody had read. A stage-gate
  // with three targets and one reading of 100 scored mean([100]) = 100, so gateAtTarget() called it complete
  // while two of its three targets had never been measured. Same for a KR. The old comment on gateAtTarget
  // already claimed "ALL at/above target" — the code only ever checked the ones that had been read.
  //
  // But "nobody has read ANY of these yet" is not failure, it is absence of information: scoring it 0 would
  // paint every fresh KR red on day one and make "not measured" indistinguishable from "measured and missing".
  // That distinction is what g1 protected and it is kept. So:
  //     no targets at all        -> null (unscored, no band)
  //     targets, none read       -> null (unscored, no band)  <- g1's intent, preserved
  //     targets, >=1 read        -> mean over ALL targets, unread ones counting 0
  // `raw` (optional) averages the UNDISCOUNTED KPI scores instead — the "without discount" figure a screen
  // shows beside a partial check-in. Everything that decides anything (bands, rollups, gate passes) uses
  // the default, discounted path; raw is for display only.
  function meanScorable(kpis, execDocs, raw) {
    var all = allKpis(execDocs);
    var scores = [], anyRead = false;
    for (var i = 0; i < kpis.length; i++) {
      if (!hasTarget(kpis[i], all)) continue;
      var p = kpiScoreParts(kpis[i], all, execDocs);
      var s = raw ? p.raw : p.score;
      if (s != null) anyRead = true;
      scores.push(s == null ? 0 : s);
    }
    if (!anyRead) return null;
    return mean(scores);
  }
  // hostSample(hostType, hostId, execDocs) -> { partial, partialCount, n, expected }
  // Totals for a caption like "8 of 20 samples": every statistical KPI on the host that HAS an expected
  // size, n capped at that size so an over-sampled KPI cannot mask a short one. `partial` is true only when
  // some KPI has been read but is still short — an unread KPI is "no read", not a partial check-in.
  function hostSample(hostType, hostId, execDocs) {
    var all = allKpis(execDocs), ks = kpisFor(hostType, hostId, execDocs);
    var n = 0, want = 0, partialCount = 0;
    for (var i = 0; i < ks.length; i++) {
      if (!hasTarget(ks[i], all)) continue;
      var p = kpiScoreParts(ks[i], all, execDocs);
      if (p.expected == null) continue;
      n += Math.min(p.n || 0, p.expected); want += p.expected;
      if (p.partial) partialCount++;
    }
    return { partial: partialCount > 0, partialCount: partialCount, n: n, expected: want };
  }

  // find a KR object across exec docs
  function findKr(krId, execDocs) {
    var bg = bagOf(execDocs);
    if (bg) {                                  // memo: the first key result with each id
      var ki = bg.krs;
      if (!ki) {
        ki = bg.krs = new Map();
        for (var dv in execDocs) { if (!execDocs.hasOwnProperty(dv) || dv === PORTFOLIO_KEY) continue;
          var k0 = execDocs[dv].keyResults || [];
          for (var j = 0; j < k0.length; j++) if (!ki.has(k0[j].id)) ki.set(k0[j].id, k0[j]); }
      }
      var hk = ki.get(krId); return hk === undefined ? null : hk;
    }
    for (var div in execDocs) { if (!execDocs.hasOwnProperty(div) || div === PORTFOLIO_KEY) continue;
      var krs = execDocs[div].keyResults || [];
      for (var i = 0; i < krs.length; i++) if (krs[i].id === krId) return krs[i];
    }
    return null;
  }
  // score one embedded KPI (sub-KR tracker) from its stored `current`
  function scoreEmbeddedKpi(k) {
    var tt = k.targetType || k.type || 'demonstration';
    if (tt === 'binary') {
      if (k.current == null) return null;
      return Number(k.current) >= 1 ? 100 : 0;
    }
    if (k.current == null) return null;
    var cur = Number(k.current); if (isNaN(cur)) return null;
    if (k.target == null || k.target === '') return null;
    var tgt = Number(k.target); if (isNaN(tgt)) return null;
    var dir = (k.direction === 'down' || k.direction === 'decrease') ? 'down' : 'up';
    return clamp(progressLinear(cur, tgt, dir), 0, 100);
  }
  function meanEmbedded(kpis) {
    var scores = [];
    for (var i = 0; i < (kpis || []).length; i++) { var s = scoreEmbeddedKpi(kpis[i]); if (s != null) scores.push(s); }
    return mean(scores);
  }
  // weighted mean of sub-KR scores (percentage -> progress, kpi -> embedded KPI mean)
  function subKrScore(subKrs) {
    var totalW = 0, sum = 0, any = false;
    for (var i = 0; i < (subKrs || []).length; i++) {
      var skr = subKrs[i], pct;
      if ((skr.trackingType || 'percentage') === 'kpi') pct = meanEmbedded(skr.kpis || []);
      else pct = (skr.progress == null) ? null : clamp(Number(skr.progress), 0, 100);
      if (pct == null) continue;
      var w = Number(skr.weight) || 1;
      totalW += w; sum += w * pct; any = true;
    }
    return (any && totalW > 0) ? sum / totalW : null;
  }
  // keyResultScore: percentage -> manual %, subkr -> weighted sub-KR mean,
  // else (kpi / absent) -> mean of the KR's KPIs' resolved scores
  // ---- Milestone KR tracking (embedded steps) ------------------------------
  // A milestone KR is a weighted checklist of dated steps. Weights are forced to
  // total 100: explicit weights are kept, blank weights split the remainder evenly.
  // creditMode is KR-level: 'binary' gives a step its full weight only when it is
  // 100% complete (strict); 'partial' scales weight by the step's completion.
  function milestoneEffectiveWeights(steps) {
    steps = steps || [];
    var explicit = 0, blanks = 0;
    for (var i = 0; i < steps.length; i++) {
      var w = steps[i].weight;
      if (w == null || w === '') blanks++; else explicit += Number(w);
    }
    var share = blanks ? Math.max(0, 100 - explicit) / blanks : 0;
    return steps.map(function (s) {
      var isBlank = (s.weight == null || s.weight === '');
      return { id: s.id, w: isBlank ? share : Number(s.weight), auto: isBlank };
    });
  }
  function milestoneStepContribution(step, w, mode) {
    var c = Math.max(0, Math.min(100, Number(step.completion) || 0));
    return mode === 'binary' ? (c >= 100 ? w : 0) : w * c / 100;
  }
  // 0..100, or null when the KR has no steps (so it drops out of the objective mean,
  // exactly like a KPI KR with nothing measured). A step bound to an order (November 10) follows the order when the
  // page has the Orders document (milestoneLiveSteps); without it, the completion last saved counts.
  function milestoneKrScore(kr, execDocs) {
    if (!kr) return null;
    var steps = milestoneLiveSteps(kr, execDocs);
    if (!steps.length) return null;
    var eff = milestoneEffectiveWeights(steps);
    var wOf = {};
    for (var i = 0; i < eff.length; i++) wOf[eff[i].id] = eff[i].w;
    var mode = kr.creditMode || 'binary';
    var total = 0;
    for (var j = 0; j < steps.length; j++) total += milestoneStepContribution(steps[j], wOf[steps[j].id] || 0, mode);
    return total;
  }

  // ---- Kanban stage-gating (board = one gate sequence, tiles = parallel workstreams) --------
  // A board's columns are an ordered stage-gate sequence; each tile is one workstream (a "driver")
  // moving through them. Swimlanes carry the rules (max days per column, a deadline) that drive both
  // tile health and — via gateDueDates — where the gates land on a timeline. Gates are binary; no score.
  function _kIsoDay(iso) { if (!iso) return null; var t = Date.parse(iso + 'T00:00:00Z'); return isNaN(t) ? null : Math.round(t / 86400000); }
  function _kDayIso(d) { return d == null ? '' : new Date(d * 86400000).toISOString().slice(0, 10); }

  // Health of a NON-closed tile from its swimlane's rules. (A tile in the last column is "closed" — the
  // caller buckets that separately; health here is purely days-in-column + deadline proximity.)
  function tileHealth(tile, swimlane, todayIso) {
    var today = _kIsoDay(todayIso);
    var entered = _kIsoDay(tile && tile.enteredCol);
    var days = (today != null && entered != null) ? Math.max(0, today - entered) : 0;
    var status = 'on-track', notes = [];
    var max = swimlane ? (Number(swimlane.maxDaysPerCol) || 0) : 0;
    if (max) {
      if (days > max) { status = 'breached'; notes.push('over ' + max + 'd in column'); }
      else if (days >= Math.ceil(max * 0.8)) { status = 'at-risk'; notes.push(days + '/' + max + 'd'); }
    }
    if (swimlane && swimlane.deadline && today != null) {
      var left = _kIsoDay(swimlane.deadline) - today;
      if (left < 0) { status = 'breached'; notes.push('past deadline'); }
      else if (left <= 7 && status !== 'breached') { status = 'at-risk'; notes.push(left + 'd to deadline'); }
    }
    return { status: status, daysInCol: days, note: notes.join(' \u00b7 ') };
  }

  // Roll-up a board into the metrics a KPI/KR can read. A tile in the last column counts as "closed"
  // (not on/at-risk/breached). Also returns per-column tile counts.
  /* A backlog tile is parked: no stage clock applies to it. Two ways a tile qualifies, and both are the
     absence of something the clock needs rather than a flag:
       - no column, so there is no stage to be timed in;
       - no swimlane, so there is no day limit to measure against. The limit lives on the lane, so a
         lane-less tile in a column would be timed against nothing and read on-track forever however long
         it sat there. Keeping it in the backlog says plainly that it is not being measured.
     There is deliberately no "exempt from the clock" flag: a tile cannot be both in a timed column and
     outside the timing. */
  function tileInBacklog(tile) {
    if (!tile) return true;
    if (tile.col == null || tile.col === '') return true;
    if (tile.lane == null || tile.lane === '') return true;
    return false;
  }
  function backlogTiles(board) {
    return ((board && board.tiles) || []).filter(tileInBacklog);
  }
  function activeTiles(board) {
    return ((board && board.tiles) || []).filter(function (t) { return !tileInBacklog(t); });
  }

  /* The backlog grouped by lane, for the parking area. A parked tile may carry a lane (so you can see
     which rules it will take when started) or carry none at all — "unassigned" is the ABSENCE of a lane,
     not a placeholder lane id. A placeholder would need removing later and would surface anywhere lanes
     are enumerated; storing nothing means assigning one is a plain write with nothing to undo.
     Every lane is returned even when empty, so there is somewhere to drag a tile to assign it, and the
     unassigned group always comes last. */
  function backlogByLane(board) {
    var lanes = (board && board.swimlanes) || [];
    var parked = backlogTiles(board);
    var byLane = {};
    parked.forEach(function (t) {
      var key = (t.lane == null || t.lane === '') ? '' : t.lane;
      (byLane[key] = byLane[key] || []).push(t);
    });
    var groups = lanes.map(function (l) {
      return { laneId: l.id, lane: l, name: l.name || l.id, tiles: byLane[l.id] || [], unassigned: false };
    });
    groups.push({ laneId: null, lane: null, name: 'Unassigned', tiles: byLane[''] || [], unassigned: true });
    return groups;
  }

  /* ---- Done-column window: a per-viewer DISPLAY filter --------------------------------------------------
     A finished tile's age runs from enteredCol, which dropTile stamps every time a tile changes column — so a
     tile already carries the day it reached the last column, and nothing new has to be recorded. The window
     only decides what is DRAWN: boardSummary below still counts every closed tile, and gate dates and
     metrics read the board itself, never this. */
  function normDoneWindow(w) {
    if (w === 'all' || w === 'none') return w;
    var n = Number(w);
    return (w !== null && w !== '' && isFinite(n) && n > 0) ? Math.floor(n) : 'all';
  }
  function doneTileAge(tile, todayIso) {
    var t = _kIsoDay(todayIso), e = _kIsoDay(tile && tile.enteredCol);
    if (t == null || e == null) return null;
    return Math.max(0, t - e);
  }
  /* doneSplit(board, window, todayIso) -> { total, shown, byLane: { laneId: { shown:[], older:[] } } }
     "Last 14 days" keeps a tile finished 14 days ago and drops one finished 15 days ago. A tile that cannot be
     dated is always shown under a day window: hiding something whose age is unknown would make it vanish for
     a reason nobody could see. 'none' is the count-only setting, so it shows nothing at all. Parked tiles are
     excluded exactly as boardSummary excludes them. */
  function doneSplit(board, win, todayIso) {
    win = normDoneWindow(win);
    var cols = (board && board.columns) || [];
    var lastId = cols.length ? cols[cols.length - 1].id : null;
    var out = { total: 0, shown: 0, byLane: {} };
    if (lastId == null) return out;
    var tiles = (board && board.tiles) || [];
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (t.col !== lastId || tileInBacklog(t)) continue;
      var lane = out.byLane[t.lane] || (out.byLane[t.lane] = { shown: [], older: [] });
      out.total++;
      var age = doneTileAge(t, todayIso);
      var show = (win === 'all') || (win !== 'none' && (age == null || age <= win));
      if (show) { lane.shown.push(t); out.shown++; } else lane.older.push(t);
    }
    return out;
  }
  /* newest-finished first; undated tiles last; otherwise the board's own order (a stable sort) */
  function doneByRecency(tiles, todayIso) {
    return (tiles || []).map(function (t, i) { return { t: t, i: i, a: doneTileAge(t, todayIso) }; })
      .sort(function (x, y) {
        if (x.a == null && y.a == null) return x.i - y.i;
        if (x.a == null) return 1;
        if (y.a == null) return -1;
        return (x.a - y.a) || (x.i - y.i);
      }).map(function (r) { return r.t; });
  }

  /* ---- The Done-column choice follows the PERSON: who is viewing, and squaring this device with the broker --
     The apps share an origin with the Hub, so the Hub's sign-in (localStorage 'hub_session_v1') names the
     viewer. hubSessionEmail applies the Hub's own test — it parses, carries an email, and has not expired —
     and anything else means nobody is signed in, never a guess. Lower-cased: the broker keys people by
     lower-cased email, and a capital letter must not split one person into two. */
  function hubSessionEmail(raw, nowMs) {
    var s;
    try { s = (typeof raw === 'string') ? JSON.parse(raw) : raw; } catch (e) { return null; }
    if (!s || typeof s !== 'object' || typeof s.email !== 'string') return null;
    var em = s.email.trim().toLowerCase();
    if (em.indexOf('@') < 1) return null;
    if (typeof s.expiresAt !== 'number' || !(s.expiresAt > nowMs)) return null;
    return em;
  }
  /* doneVal(p) -> one board's choice as it is STORED, or null for the default (all · cards). The default is
     never stored — the "empty == default" rule the Hub's boardPrefs follows — so a board someone reset reads
     exactly like a board nobody touched, on every device. */
  function doneVal(p) {
    var win = normDoneWindow(p && p.win), style = (p && p.style === 'compact') ? 'compact' : 'cards';
    return (win === 'all' && style === 'cards') ? null : { win: win, style: style };
  }
  /* reconcileDone(server, account, anon) -> { prefs, push }
       server  : this person's choices as the broker holds them, { boardId: {win, style} } ({} when none)
       account : this device's copy for this person, { prefs, pending: [boardId] }. Null — or marked
                 { first: true } when the person changed something before the broker ever answered — the
                 FIRST time the person is seen signed in on this device.
       anon    : this browser's signed-out choices. Read only that first time, so choices made here before
                 sync existed are carried up to the person — for boards the broker has nothing for.
       prefs   : what this device now shows for the person (defaults absent)
       push    : what still has to be sent, { boardId: value | null } — null puts the board back to the default
     The broker wins, except for boards this device changed and has not yet delivered (pending): those win
     and go again. A reset is pending-null, so it is deleted rather than resurrected by a stale copy. */
  function reconcileDone(server, account, anon) {
    var has = Object.prototype.hasOwnProperty, prefs = {}, push = {}, k, v;
    server = (server && typeof server === 'object') ? server : {};
    for (k in server) if (has.call(server, k)) { v = doneVal(server[k]); if (v) prefs[k] = v; }
    if (!account || account.first) {
      anon = (anon && typeof anon === 'object') ? anon : {};
      for (k in anon) if (has.call(anon, k) && !has.call(prefs, k)) {
        v = doneVal(anon[k]); if (v) { prefs[k] = v; push[k] = v; }
      }
    }
    if (account) {
      var mine = (account.prefs && typeof account.prefs === 'object') ? account.prefs : {};
      var pend = Array.isArray(account.pending) ? account.pending : [];
      for (var i = 0; i < pend.length; i++) {
        k = String(pend[i]); v = doneVal(mine[k]);
        if (v) prefs[k] = v; else delete prefs[k];
        push[k] = v;
      }
    }
    return { prefs: prefs, push: push };
  }

  function boardSummary(board, todayIso) {
    board = board || {};
    var cols = board.columns || [], tiles = board.tiles || [], lanes = board.swimlanes || [];
    var lastColId = cols.length ? cols[cols.length - 1].id : null;
    var laneById = {}; for (var i = 0; i < lanes.length; i++) laneById[lanes[i].id] = lanes[i];
    var perColumn = {}; for (var c = 0; c < cols.length; c++) perColumn[cols[c].id] = 0;
    var sum = { onTrack: 0, atRisk: 0, breached: 0, closed: 0, backlog: 0, total: tiles.length };
    for (var t = 0; t < tiles.length; t++) {
      var tile = tiles[t];
      /* Parked tiles are counted separately and never health-checked. Without this they fall through to
         tileHealth, which reads a column deadline they do not have, and every one of them reports
         on-track — a board could show "5 on track" with nothing actually started. */
      if (tileInBacklog(tile)) { sum.backlog++; continue; }
      if (perColumn.hasOwnProperty(tile.col)) perColumn[tile.col]++;
      if (tile.col === lastColId) { sum.closed++; continue; }
      var h = tileHealth(tile, laneById[tile.lane], todayIso);
      if (h.status === 'breached') sum.breached++;
      else if (h.status === 'at-risk') sum.atRisk++;
      else sum.onTrack++;
    }
    return { perColumn: perColumn, onTrack: sum.onTrack, atRisk: sum.atRisk, breached: sum.breached, closed: sum.closed, backlog: sum.backlog, total: sum.total };
  }

  // Pure transition: move a tile. Advancing to a new column resets days-in-column (enteredCol = today);
  // changing swimlane re-parents its rules. Returns a NEW board (original untouched).
  function dropTile(board, tileId, toCol, toLane, todayIso) {
    var nb = JSON.parse(JSON.stringify(board || {}));
    var tiles = nb.tiles || [], cols = nb.columns || [];
    var colIndex = {}; for (var ci = 0; ci < cols.length; ci++) colIndex[cols[ci].id] = ci;
    for (var i = 0; i < tiles.length; i++) {
      if (tiles[i].id === tileId) {
        if (toCol != null && tiles[i].col !== toCol) { tiles[i].col = toCol; tiles[i].enteredCol = todayIso || tiles[i].enteredCol; }
        if (toLane != null) tiles[i].lane = toLane;
        // reconcile gate-crossing stamps against the tile's (possibly new) position
        var cur = colIndex[tiles[i].col];
        if (cur != null) {
          var gp = tiles[i].gatePassed || {};
          for (var k = 0; k < cols.length; k++) {
            var cid = cols[k].id;
            if (k < cur) { if (!gp[cid]) gp[cid] = todayIso || ''; }   // newly cleared -> stamp today
            else if (gp[cid]) { delete gp[cid]; }                       // retreated past -> un-stamp
          }
          tiles[i].gatePassed = gp;
        }
        break;
      }
    }
    return nb;
  }

  // ---- Kanban gate status for the Gantt ----------------------------------------------------
  // Per (tile, gate-column-index): has the tile cleared this gate, and on time or late? or is it overdue/pending?
  //   'passed-ontime' | 'passed-late' | 'overdue' | 'pending'
  function gateTileState(board, tile, colIndex, todayIso) {
    var cols = (board && board.columns) || [];
    if (colIndex < 0 || colIndex >= cols.length) return 'pending';
    var laneById = {}; ((board && board.swimlanes) || []).forEach(function (l) { laneById[l.id] = l; });
    var lane = laneById[tile.lane];
    var due = gateDueDates(cols, lane, tile).due[colIndex];   // iso or ''
    var curIdx = -1; for (var i = 0; i < cols.length; i++) if (cols[i].id === tile.col) { curIdx = i; break; }
    var col = cols[colIndex];
    if (curIdx > colIndex) {                                  // cleared this gate
      var crossed = (tile.gatePassed || {})[col.id];
      if (crossed && due && crossed > due) return 'passed-late';
      return 'passed-ontime';
    }
    // not cleared
    if (due && todayIso && todayIso > due) return 'overdue';
    return 'pending';
  }

  // Aggregate a gate column across all tiles for the collapsed board row: how many passed, and the WORST state
  // (red = any overdue > orange = any late > green = all passed > none = some pending, none late/overdue).
  function boardGateSummary(board, colIndex, todayIso) {
    var tiles = (board && board.tiles) || [];
    var passed = 0, anyOverdue = false, anyLate = false, allPassed = tiles.length > 0;
    for (var i = 0; i < tiles.length; i++) {
      var st = gateTileState(board, tiles[i], colIndex, todayIso);
      if (st === 'passed-ontime' || st === 'passed-late') passed++; else allPassed = false;
      if (st === 'overdue') anyOverdue = true;
      if (st === 'passed-late') anyLate = true;
    }
    var worst = anyOverdue ? 'red' : (anyLate ? 'orange' : (allPassed ? 'green' : 'none'));
    return { passed: passed, total: tiles.length, worst: worst };
  }

  // Dated milestone-KR steps for the Gantt: only steps WITH a due date, each with a completion-derived status.
  //   'done' (100%) | 'overdue' (<100 & past due) | 'pending'
  function milestoneGanttSteps(kr, todayIso) {
    var steps = (kr && kr.steps) || [];
    var out = [];
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i];
      if (!s.due) continue;                                   // undated steps don't go on the timeline
      var c = Math.max(0, Math.min(100, Number(s.completion) || 0));
      var status = c >= 100 ? 'done' : ((todayIso && todayIso > s.due) ? 'overdue' : 'pending');
      out.push({ id: s.id, name: s.name, due: s.due, completion: c, status: status });
    }
    return out;
  }

  // Where each gate (column) lands on a timeline for a given tile, from its swimlane's rules.
  // due[i] = the date the tile should have CLEARED column i.
  //   no deadline  -> forward:  due[i] = start + (i+1)*maxDaysPerCol
  //   deadline set -> backward: due[last] = deadline; due[i] = deadline - (N-1-i)*maxDaysPerCol
  //                   feasible iff (deadline - start) >= N*maxDaysPerCol
  function gateDueDates(columns, swimlane, tile) {
    var N = (columns || []).length;
    var M = swimlane ? (Number(swimlane.maxDaysPerCol) || 0) : 0;
    var S = _kIsoDay(tile && tile.startDate);
    var due = [], feasible = true;
    if (swimlane && swimlane.deadline) {
      var D = _kIsoDay(swimlane.deadline);
      for (var i = 0; i < N; i++) due.push(D == null ? '' : _kDayIso(D - (N - 1 - i) * M));
      feasible = (D != null && S != null) ? (D - S) >= N * M : true;
    } else {
      for (var j = 0; j < N; j++) due.push(S == null ? '' : _kDayIso(S + (j + 1) * M));
      feasible = true;
    }
    return { due: due, feasible: feasible };
  }

  // `raw` (optional): the undiscounted score, for display beside a partial check-in. Only a KPI-tracked KR
  // can be partial — percentage, sub-KR and milestone tracking have no readings to be short of.
  // memo: never while a layered score is being worked out (OKR_BUSY), whose answers depend on what is busy
  function okrIdle() { for (var k in OKR_BUSY) if (OKR_BUSY.hasOwnProperty(k)) return false; return true; }
  function keyResultScore(krId, execDocs, raw) {
    var bg = okrIdle() ? bagOf(execDocs) : null, mk = (raw ? 'r:' : 's:') + krId;
    if (bg) {
      var mm = bg.krScore || (bg.krScore = new Map());
      if (mm.has(mk)) { MEMO.n.hits++; return mm.get(mk); }
      MEMO.n.misses++;
    }
    var out = keyResultScoreNow(krId, execDocs, raw);
    if (bg) bg.krScore.set(mk, out);
    return out;
  }
  function keyResultScoreNow(krId, execDocs, raw) {
    var kr0 = findKr(krId, execDocs), fin = kr0 ? finalOf(kr0.objectiveId, execDocs) : null;
    if (fin && fin.krs && Object.prototype.hasOwnProperty.call(fin.krs, krId)) return finalPart(fin.krs[krId], raw);   // its objective closed with this score (December 21)
    var lk = okrKrParts(krId, execDocs, raw);           // layered OKRs: what the objectives under it count (December 7)
    if (lk) return lk.score;
    return keyResultOwnScore(krId, execDocs, raw);
  }
  // a key result's own measure: % completion, sub-key results, milestone steps or its KPIs
  function keyResultOwnScore(krId, execDocs, raw) {
    var kr = findKr(krId, execDocs);
    var tt = kr ? (kr.trackingType || 'kpi') : 'kpi';
    if (tt === 'percentage') {
      if (!kr || kr.progress == null) return null;
      return clamp(Number(kr.progress), 0, 100);
    }
    if (tt === 'subkr') return subKrScore(kr.subKrs || []);
    if (tt === 'milestone') return milestoneKrScore(kr, execDocs);
    return meanScorable(kpisFor('keyResult', krId, execDocs), execDocs, raw);
  }
  function keyResultSample(krId, execDocs) {
    var kr = findKr(krId, execDocs);
    if (kr && (kr.trackingType || 'kpi') !== 'kpi') return { partial: false, partialCount: 0, n: 0, expected: 0 };
    return hostSample('keyResult', krId, execDocs);
  }
  // Pace-aware KR status: attainment vs how far the parent objective's timeline has elapsed.
  function keyResultPaceBand(attainment, plannedStart, plannedEnd, today) {
    if (attainment == null) return 'no-band';
    if (attainment >= 100) return 'on-track';                                                        // target met
    if (plannedStart == null || plannedEnd == null || plannedEnd <= plannedStart) return band(attainment); // no dates -> score band
    var elapsed = Math.max(0, Math.min(1, (today - plannedStart) / (plannedEnd - plannedStart))) * 100;
    if (elapsed >= 100) return 'off-track';                                                          // past plannedEnd, unmet
    var gap = elapsed - attainment;                                                                  // pts behind the linear pace
    if (gap <= 10) return 'on-track';
    if (gap <= 30) return 'at-risk';
    return 'off-track';
  }
  function keyResultPace(krId, obj, execDocs, today) {
    var att = keyResultScore(krId, execDocs);
    var ps = obj ? obj.plannedStart : null, pe = obj ? obj.plannedEnd : null;
    var elapsed = (ps != null && pe != null && pe > ps) ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null;
    return { attainment: att, elapsed: elapsed, gap: (att != null && elapsed != null) ? (elapsed - att) : null, band: keyResultPaceBand(att, ps, pe, today) };
  }
  // stageGateScore -> mean of the gate's KPIs (gating/readiness; NOT in OKR score)
  function stageGateScore(sgId, execDocs, raw) { return meanScorable(kpisFor('stageGate', sgId, execDocs), execDocs, raw); }
  // gateAtTarget -> true iff EVERY target on the gate has been read and is at/above target. Unread targets
  // score 0 (see meanScorable), so a gate cannot pass on the strength of the one target somebody measured.
  // A gate with NO scorable KPIs scores null (not 100), so this is the built-in 0/0 auto-complete guard.
  function gateAtTarget(sgId, execDocs) { return stageGateScore(sgId, execDocs) === 100; }

  // ---- stage-gate SETS (parallel workstreams within an objective) -----------
  // A gate carries setId; sets are declared in execDoc.stageGateSets [{id,objectiveId,name,order,chained}].
  function gatesForSet(setId, execDocs){ var out=[]; for(var d in execDocs){ if(!execDocs.hasOwnProperty(d)||d===PORTFOLIO_KEY) continue; var gs=execDocs[d].stageGates||[]; for(var i=0;i<gs.length;i++) if(gs[i].setId===setId) out.push(gs[i]); } return out; }
  function setsForObjective(objId, execDocs){ var out=[]; for(var d in execDocs){ if(!execDocs.hasOwnProperty(d)||d===PORTFOLIO_KEY) continue; var ss=execDocs[d].stageGateSets||[]; for(var i=0;i<ss.length;i++) if(ss[i].objectiveId===objId) out.push(ss[i]); } return out; }
  // set score = % of the set's gates that are passed (date-based classifyGate). null when the set has no gates.
  function setScore(setId, execDocs, today){ var gs=gatesForSet(setId, execDocs); if(!gs.length) return null; var p=0; for(var i=0;i<gs.length;i++){ var st=classifyGate(gs[i], today); if(st==='passed'||st==='passed-late') p++; } return 100*p/gs.length; }
  // objective gate readiness = MIN over the objective's sets of setScore (weakest workstream wins). null if no scorable sets.
  function objectiveGateReadiness(objId, execDocs, today){ var ss=setsForObjective(objId, execDocs), m=null; for(var i=0;i<ss.length;i++){ var sc=setScore(ss[i].id, execDocs, today); if(sc==null) continue; if(m==null||sc<m) m=sc; } return m; }
  // generic: mean resolved score of every KPI hosted at (hostType, hostId) — used for product/component levels
  function hostScore(hostType, hostId, execDocs) { return meanScorable(kpisFor(hostType, hostId, execDocs), execDocs); }
  // milestoneScore -> mean of the milestone's KPIs (peer of initiative in the KPI tree; a standalone
  // gating/readiness signal, NOT folded into the OKR score — same stance as stageGateScore).
  function milestoneScore(msId, execDocs, raw) { return meanScorable(kpisFor('milestone', msId, execDocs), execDocs, raw); }
  // milestoneAchieved -> manual completion mark (ms.completedDate) OR KPI score at 100.
  // A milestone with no scorable KPIs is achieved only by the manual mark.
  function milestoneAchieved(ms, execDocs) {
    if (ms && ms.completedDate) return true;
    var s = milestoneScore(ms && ms.id, execDocs);
    return s != null && s >= 100;
  }

  // ---- objective & tier scores ---------------------------------------------
  function krsForObjective(objId, execDocs) {
    var bg = bagOf(execDocs);
    if (bg) {                                  // memo: each objective's key results, in document order (a copy each time)
      var oi = bg.objKrs;
      if (!oi) {
        oi = bg.objKrs = new Map();
        for (var dv in execDocs) { if (!execDocs.hasOwnProperty(dv) || dv === PORTFOLIO_KEY) continue;
          var k0 = execDocs[dv].keyResults || [];
          for (var j = 0; j < k0.length; j++) { var oa = oi.get(k0[j].objectiveId); if (!oa) oi.set(k0[j].objectiveId, oa = []); oa.push(k0[j]); } }
      }
      var ho = oi.get(objId); return ho ? ho.slice() : [];
    }
    var out = [];
    for (var div in execDocs) {
      if (!execDocs.hasOwnProperty(div) || div === PORTFOLIO_KEY) continue;
      var krs = execDocs[div].keyResults || [];
      for (var i = 0; i < krs.length; i++) if (krs[i].objectiveId === objId) out.push(krs[i]);
    }
    return out;
  }

  // objectiveScore -> mean of scorable Key Result scores; null when none are
  // scorable (an objective with no Key Result is unscored -> no band, decision #3).
  // An unscored Key Result counts as ZERO, not as absent — the same stance meanScorable takes for an
  // unread KPI, and for the same reason: an objective must not read well because most of its Key
  // Results have nothing behind them yet. Only when NOTHING is scorable is the objective unscored,
  // which keeps "an objective with no Key Result has no band" intact.
  function objectiveScore(objId, execDocs, raw) {
    var bg = okrIdle() ? bagOf(execDocs) : null, mk = (raw ? 'r:' : 's:') + objId;
    if (bg) {
      var mm = bg.objScore || (bg.objScore = new Map());
      if (mm.has(mk)) { MEMO.n.hits++; return mm.get(mk); }
      MEMO.n.misses++;
    }
    var out = objectiveScoreNow(objId, execDocs, raw);
    if (bg) bg.objScore.set(mk, out);
    return out;
  }
  function objectiveScoreNow(objId, execDocs, raw) {
    var fin = finalOf(objId, execDocs);
    if (fin) return finalPart([fin.score, fin.raw], raw);   // closed: the score recorded when it ended (December 21)
    var krs = krsForObjective(objId, execDocs);
    var scores = [], anyScored = false;
    for (var i = 0; i < krs.length; i++) {
      var s = keyResultScore(krs[i].id, execDocs, raw);
      if (s != null) anyScored = true;
      scores.push(s == null ? 0 : s);
    }
    if (!anyScored) return null;
    return mean(scores);
  }
  // ---- layered OKRs (December 7) ----------------------------------------------------------------------------
  // An objective can sit under another objective, in the plan:
  //   objective.parent = { objectiveId }                            under it, counting toward none of its key results yet
  //                    = { objectiveId, direct: krId }              it measures one of that objective's key results directly
  //                    = { objectiveId, feeds: [{ kpiId, krId }] }  its KPIs feed that objective's key results
  // A key result measured directly takes the objective's score alone (its own measure is set aside) and nothing else
  // counts toward it. Fed through KPIs, each KPI is a share weighted by its target (a plain number; a pass/fail KPI, a
  // range, a zero or a missing target weighs 1), and the key result's own measure is one more share, as big as an
  // average KPI, once it has one (a % set, a reading, a step). A share with no score yet counts as 0 once another has
  // one; none scored -> no score. An objective's score stays the mean of its key results, so this reaches every layer
  // above. Tentative and dropped objectives count nowhere. A KPI feeds one key result, and only its own objective's
  // KPIs count. The objectives under are scored on every document the page loaded (the pull source), whatever their
  // division. Division, unit and company rollups are unchanged.
  function okrParentOf(o) {
    var p = o && o.parent;
    if (!p || typeof p !== 'object' || !p.objectiveId) return null;
    var feeds = [], seen = {};
    if (!p.direct && Array.isArray(p.feeds)) for (var i = 0; i < p.feeds.length; i++) {
      var f = p.feeds[i];
      if (f && f.kpiId && f.krId && !seen[f.kpiId]) { seen[f.kpiId] = 1; feeds.push({ kpiId: f.kpiId, krId: f.krId }); }
    }
    return { objectiveId: p.objectiveId, direct: p.direct || null, feeds: feeds };
  }
  function okrIsLinked(o) { var p = okrParentOf(o); return !!(p && (p.direct || p.feeds.length)); }
  // what counts toward key result krId of objective upId: [{ objective, kind: 'direct' }] alone, or [{ objective, kind: 'feed', kpiId }]
  function okrKrLinks(portfolio, krId, upId) {
    var out = [], objs = (portfolio && portfolio.objectives) || [];
    for (var i = 0; i < objs.length; i++) {
      var p = okrParentOf(objs[i]);
      if (!p || (upId != null && p.objectiveId !== upId)) continue;
      if (p.direct === krId) return [{ objective: objs[i], kind: 'direct' }];
      for (var j = 0; j < p.feeds.length; j++) if (p.feeds[j].krId === krId) out.push({ objective: objs[i], kind: 'feed', kpiId: p.feeds[j].kpiId });
    }
    return out;
  }
  function okrChildren(portfolio, objId) {
    var out = [], objs = (portfolio && portfolio.objectives) || [];
    for (var i = 0; i < objs.length; i++) { var p = okrParentOf(objs[i]); if (p && p.objectiveId === objId) out.push(objs[i]); }
    return out;
  }
  // the objectives above, nearest first (stops at a loop)
  function okrAncestors(portfolio, objId) {
    var out = [], seen = {}, objs = (portfolio && portfolio.objectives) || [], cur = objId;
    var byId = function (id) { for (var i = 0; i < objs.length; i++) if (objs[i].id === id) return objs[i]; return null; };
    while (cur && !seen[cur]) { seen[cur] = 1; var p = okrParentOf(byId(cur)); if (!p) break; out.push(p.objectiveId); cur = p.objectiveId; }
    return out;
  }
  // putting childId under parentId would make it sit under itself
  function okrWouldLoop(portfolio, childId, parentId) { return !!parentId && (parentId === childId || okrAncestors(portfolio, parentId).indexOf(childId) >= 0); }

  // ---- layered initiatives (December 16) ------------------------------------
  // An initiative can sit under another initiative of its own division: initiative.parentId (I-1 A). One whose
  // parentId names itself, no initiative, or an initiative of another division sits directly under its division, and
  // so does every initiative on a loop (data no editor makes), so the initiatives always form trees.
  //   I-2 A: an initiative's projected end takes in the initiatives under it as the Gantt draws them (cascade, Stage 5).
  //   I-3 A: its objective score takes in their objectives (objectivesInScope); its target score stays its own.
  // An initiative under a tentative or dropped one is tentative or dropped with it (commitOf), as its objectives are.
  function initByIdScan(portfolio, id) {
    var inits = (portfolio && portfolio.initiatives) || [];
    for (var i = 0; i < inits.length; i++) if (inits[i] && inits[i].id === id) return inits[i];
    return null;
  }
  function initRawParent(portfolio, init, byId) {
    if (!init || !init.parentId) return null;   // one under itself is on a loop of one (initParentScan)
    var up = byId ? byId(init.parentId) : initByIdScan(portfolio, init.parentId);
    return up && up.divisionId === init.divisionId ? up : null;
  }
  function initParentScan(portfolio, init, byId) {
    var up = initRawParent(portfolio, init, byId);
    if (!up) return null;
    var seen = {}, cur = up;
    while (cur && !seen[cur.id]) { if (cur.id === init.id) return null; seen[cur.id] = 1; cur = initRawParent(portfolio, cur, byId); }
    return up;
  }
  // while a page draws (the engine memo), each initiative's parent is worked out once per list of initiatives
  function initIndex(portfolio) {
    var inits = (portfolio && portfolio.initiatives) || [], bg = bagOf(inits);
    if (!bg) return null;
    if (bg.initIdx) return bg.initIdx;
    var ix = { byId: {}, par: {} }, byId = function (id) { return ix.byId[id] || null; };
    for (var i = 0; i < inits.length; i++) if (inits[i] && inits[i].id != null && !ix.byId[inits[i].id]) ix.byId[inits[i].id] = inits[i];
    for (var j = 0; j < inits.length; j++) { var x = inits[j]; if (x && x.id != null) { var up = initParentScan(portfolio, x, byId); ix.par[x.id] = up ? up.id : null; } }
    return (bg.initIdx = ix);
  }
  function initById(portfolio, id) {
    if (id == null || id === '') return null;
    var ix = initIndex(portfolio);
    return ix ? ix.byId[id] || null : initByIdScan(portfolio, id);
  }
  // the initiative it sits under, or null (directly under its division)
  function initParentOf(portfolio, init) {
    if (!init) return null;
    var ix = initIndex(portfolio);
    if (ix && ix.byId[init.id] === init) { var pid = ix.par[init.id]; return pid ? ix.byId[pid] : null; }
    return initParentScan(portfolio, init);
  }
  // the ids of the initiatives above it, nearest first
  function initAncestors(portfolio, id) {
    var out = [], seen = {}, cur = initById(portfolio, id);
    if (cur) seen[cur.id] = 1;
    while (cur) { var up = initParentOf(portfolio, cur); if (!up || seen[up.id]) break; seen[up.id] = 1; out.push(up.id); cur = up; }   // parents never loop: the guard only keeps it safe
    return out;
  }
  // 1 directly under its division, 2 under an initiative, 3 under one under an initiative, …
  function initLevel(portfolio, id) { return initById(portfolio, id) ? initAncestors(portfolio, id).length + 1 : 0; }
  // the initiatives directly under it, in the plan's own order
  function initChildren(portfolio, id) {
    var out = [], inits = (portfolio && portfolio.initiatives) || [];
    for (var i = 0; i < inits.length; i++) { var up = initParentOf(portfolio, inits[i]); if (up && up.id === id && inits[i].id !== id) out.push(inits[i]); }
    return out;
  }
  // it and every initiative under it, at any depth: { id: true }. keep(initiative) false leaves one out with all under it.
  function initBranch(portfolio, id, keep) {
    var out = {}, stack = [id];
    if (id == null || id === '') return out;
    out[id] = true;
    while (stack.length) {
      var kids = initChildren(portfolio, stack.pop());
      for (var i = 0; i < kids.length; i++) { var k = kids[i]; if (!out[k.id] && (!keep || keep(k))) { out[k.id] = true; stack.push(k.id); } }
    }
    return out;
  }
  // putting childId under parentId would make it sit under itself
  function initWouldLoop(portfolio, childId, parentId) { return !!parentId && (parentId === childId || initAncestors(portfolio, parentId).indexOf(childId) >= 0); }

  // ---- a milestone in more than one initiative (December 16, S-1 A) -----------
  // milestone.initiativeId is its home, the initiative it was made in (its number, its place in the Milestones tab);
  // milestone.alsoIn lists the others it is in, of any division (S-4 A). It counts in each one's projected end (S-2 A).
  function msInitIds(m) {
    var out = [];
    if (!m) return out;
    if (m.initiativeId) out.push(m.initiativeId);
    var a = Array.isArray(m.alsoIn) ? m.alsoIn : [];
    for (var i = 0; i < a.length; i++) if (a[i] && typeof a[i] === 'string' && out.indexOf(a[i]) < 0) out.push(a[i]);
    return out;
  }
  function msInInit(m, initId) { return !!m && !!initId && (m.initiativeId === initId || (Array.isArray(m.alsoIn) && m.alsoIn.indexOf(initId) >= 0)); }
  // a feeding KPI's weight: its target when that is a non-zero number, else 1
  function okrFeedWeight(kpi, kpis) {
    if (!kpi) return 1;
    var defn = definerOf(kpi, kpis || []) || kpi;
    if (defn.targetType === 'binary') return 1;
    var t = effectiveTarget(kpi, kpis || []);
    if (t == null || typeof t === 'object') return 1;
    var n = Math.abs(Number(t));
    return isFinite(n) && n > 0 ? n : 1;
  }
  function okrFullMap(execDocs) {
    var src = pullSourceFor(execDocs);
    if (!src.__okrEm) {
      /* with the specification documents (December 8): a KPI of an objective under can take its target from a model's
         or a product's specification in Product spec. The page's pull source carries them (Calm: spec); the Hub's
         doesn't, but its map does, under their SPEC- keys */
      var m = {}, k, sp = src.spec || execDocs || {};
      for (k in src.docs) if (src.docs.hasOwnProperty(k)) m[k] = src.docs[k];
      for (k in sp) if (sp.hasOwnProperty(k) && /^SPEC-/.test(k)) m[k] = sp[k];
      pullHide(src, '__okrEm', withPortfolio(src.portfolio, m));
    }
    return src.__okrEm;
  }
  var OKR_BUSY = {};   // objectives being scored right now: a loop in the stored links counts as no score, never forever
  // okrKrParts(krId, execDocs, raw) -> null when nothing counted is linked to it, else
  //   { score, direct, aside, parts: [{ kind: 'own'|'direct'|'feed', objective, kpi, w, s, share }] }
  //   aside: the key result's own score while an objective measures it directly (set aside, not counted)
  function okrKrParts(krId, execDocs, raw) {
    var P = execDocs && execDocs[PORTFOLIO_KEY];
    if (!P || !P.objectives || !P.objectives.length) return null;
    var kr = findKr(krId, execDocs);
    if (!kr) return null;
    var links = okrKrLinks(P, krId, kr.objectiveId), counted = [];
    for (var i = 0; i < links.length; i++) if (isCommitted(P, 'objective', links[i].objective.id)) counted.push(links[i]);
    if (!counted.length) return null;
    var full = okrFullMap(execDocs), kpis = allKpis(full), parts = [], weights = [];
    var scoreOf = function (o) {
      if (OKR_BUSY[o.id]) return null;
      OKR_BUSY[o.id] = 1;
      try { return objectiveScore(o.id, full, raw); } finally { delete OKR_BUSY[o.id]; }
    };
    for (var j = 0; j < counted.length; j++) {
      var L = counted[j], o = L.objective;
      if (L.kind === 'direct') { parts.push({ kind: 'direct', objective: o, kpi: null, w: 1, s: scoreOf(o) }); continue; }
      var k = kpiById(L.kpiId, kpis);
      if (!k || k.objectiveId !== o.id) continue;   // only the objective's own KPIs feed
      var w = okrFeedWeight(k, kpis);
      parts.push({ kind: 'feed', objective: o, kpi: k, w: w, s: raw ? kpiScoreRaw(k, kpis, full) : kpiScoreResolved(k, kpis, full) });
      weights.push(w);
    }
    if (!parts.length) return null;
    var own = keyResultOwnScore(krId, execDocs, raw), direct = parts[0].kind === 'direct';
    if (!direct && own != null) parts.unshift({ kind: 'own', objective: null, kpi: null, w: mean(weights), s: own });
    var sw = 0, sum = 0, any = false;
    for (var m = 0; m < parts.length; m++) { sw += parts[m].w; if (parts[m].s != null) any = true; sum += parts[m].w * (parts[m].s == null ? 0 : parts[m].s); }
    for (var n = 0; n < parts.length; n++) parts[n].share = sw ? parts[n].w / sw : 0;
    return { score: any && sw ? sum / sw : null, direct: direct, aside: direct ? own : null, parts: parts };
  }
  // the links a deletion leaves behind: key results krIds and KPIs kpiIds are gone. Returns the objectives it unlinked.
  function okrDropLinks(portfolio, krIds, kpiIds) {
    var gk = {}, gp = {}, out = [], objs = (portfolio && portfolio.objectives) || [];
    (krIds || []).forEach(function (x) { gk[x] = 1; });
    (kpiIds || []).forEach(function (x) { gp[x] = 1; });
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], p = o.parent;
      if (!p || typeof p !== 'object') continue;
      var hit = false;
      if (p.direct && gk[p.direct]) { delete p.direct; hit = true; }
      if (Array.isArray(p.feeds)) {
        var keep = p.feeds.filter(function (f) { return f && !gk[f.krId] && !gp[f.kpiId]; });
        if (keep.length !== p.feeds.length) { hit = true; if (keep.length) p.feeds = keep; else delete p.feeds; }
      }
      if (hit) out.push(o);
    }
    return out;
  }

  // How many of an objective's KRs are partial check-ins — 0 means its score carries no discount.
  function objectivePartialCount(objId, execDocs) {
    var krs = krsForObjective(objId, execDocs), c = 0;
    for (var i = 0; i < krs.length; i++) if (keyResultSample(krs[i].id, execDocs).partial) c++;
    return c;
  }

  // ---- hierarchy lookups (Phase 1) -----------------------------------------
  // A division carries unitId (which unit it sits under) and kind ('rd' | 'biz', absent-means-'rd').
  function _divRow(divId, portfolio) {
    var ds = (portfolio && portfolio.divisions) || [];
    for (var i = 0; i < ds.length; i++) if (ds[i].id === divId) return ds[i];
    return null;
  }
  function unitIdOfDivision(divId, portfolio) {
    var d = _divRow(divId, portfolio);
    return (d && d.unitId) || null;      // null -> Unassigned
  }
  function divisionKind(div) { return (div && div.kind) || 'rd'; }   // absent -> rd
  function divisionsInUnit(unitId, portfolio) {
    var ds = (portfolio && portfolio.divisions) || [], out = [];
    for (var i = 0; i < ds.length; i++) if ((ds[i].unitId || null) === unitId) out.push(ds[i]);
    return out;
  }

  /* ---- Tentative goals (December 4) ----------------------------------------------------------------------
     An initiative, an objective or a milestone can be tentative: real targets and dates that rest on a decision
     outside the plan (a grant award, a capacity plan, a customer's order). Recorded like paused milestones, as
     appended records in portfolio.commitState:
       { id, kind: 'initiative'|'objective'|'milestone', itemId, status: 'tentative'|'committed'|'dropped',
         day, by, basis, decideBy, decides, note }
     The last record for an item wins, so its history stays; an item with none is committed, as everything was
     before. A milestone or an objective under a tentative or dropped initiative is tentative or dropped with
     it (one dropped by a record of its own stays dropped). Division, unit, company, product and model scores and
     pulled KPIs count committed objectives only; an initiative's score leaves out the objectives with a decision
     of their own (ownOut), and an objective's own score is unchanged. */
  function commitRecord(portfolio, kind, itemId) {
    var arr = (portfolio && portfolio.commitState) || [], hit = null;
    for (var i = 0; i < arr.length; i++) { var r = arr[i]; if (r && r.kind === kind && r.itemId === itemId) hit = r; }
    return hit;
  }
  function commitOf(portfolio, kind, itemId) {
    var own = commitRecord(portfolio, kind, itemId);
    var st = own && (own.status === 'tentative' || own.status === 'dropped') ? own.status : 'committed';
    if (kind === 'initiative') {
      /* layered initiatives (December 16): under a tentative or dropped initiative, with it, as its objectives are */
      var up = initParentOf(portfolio, initById(portfolio, itemId));
      if (up) {
        var pu = commitOf(portfolio, 'initiative', up.id);
        if (pu.status === 'dropped' || (pu.status === 'tentative' && st !== 'dropped')) return { status: pu.status, rec: pu.rec, inherited: true, from: up.id };
      }
    } else {
      var list = (portfolio && (kind === 'milestone' ? portfolio.milestones : portfolio.objectives)) || [], parent = null;
      for (var j = 0; j < list.length; j++) if (list[j] && list[j].id === itemId) { parent = list[j].initiativeId || null; break; }
      if (parent) {
        var p = commitOf(portfolio, 'initiative', parent);
        if (p.status === 'dropped' || (p.status === 'tentative' && st !== 'dropped')) return { status: p.status, rec: p.rec, inherited: true, from: parent };
      }
    }
    return { status: st, rec: own, inherited: false, from: null };
  }
  function isCommitted(portfolio, kind, itemId) { return commitOf(portfolio, kind, itemId).status === 'committed'; }
  /* tentative or dropped by a record of its own, whatever its initiative is */
  function ownOut(portfolio, kind, itemId) {
    var r = commitRecord(portfolio, kind, itemId);
    return !!r && (r.status === 'tentative' || r.status === 'dropped');
  }

  function objectivesInScope(entityType, entityId, portfolio) {
    var objs = portfolio.objectives || [];
    var real = function (o) { return isCommitted(portfolio, 'objective', o.id); };   // tentative goals stay out (December 4)
    switch (entityType) {
      case 'objective':  return objs.filter(function (o) { return o.id === entityId; });
      case 'initiative': {
        /* with every initiative under it (I-3 A); one tentative or dropped by a record of its own stays out, with all under it */
        var br = initBranch(portfolio, entityId, function (x) { return !ownOut(portfolio, 'initiative', x.id); });
        return objs.filter(function (o) { return !!br[o.initiativeId] && !ownOut(portfolio, 'objective', o.id); });
      }
      case 'division':   return objs.filter(function (o) { return o.divisionId === entityId && real(o); });
      case 'unit':       return objs.filter(function (o) { return unitIdOfDivision(o.divisionId, portfolio) === entityId && real(o); });
      case 'company':    return objs.filter(real);
      default: return [];
    }
  }

  // score(entityType, entityId, portfolio, execDocs, quarter?)
  //   quarter omitted -> OVERALL (grand mean of the entity's objectives)
  //   quarter given   -> QUARTERLY (objectives stamped that quarter)
  // Returns 0..100 or null (no scorable objectives in the bound -> no band).
  function score(entityType, entityId, portfolio, execDocs, quarter) {
    var objs = objectivesInScope(entityType, entityId, portfolio);
    if (quarter != null) objs = objs.filter(function (o) { return o.quarter === quarter; });
    // ended objectives (abandoned AND achieved) count in every rollup, quarterly and overall alike —
    // an abandoned objective's score is part of the record, not something the aggregate forgets.
    var scores = [];
    for (var i = 0; i < objs.length; i++) {
      var s = objectiveScore(objs[i].id, execDocs);
      if (s != null) scores.push(s);
    }
    return mean(scores);
  }

  // boundsOf -> sorted distinct quarters in scope. length 1 => caller collapses
  // quarterly and overall into a single number.
  function boundsOf(entityType, entityId, portfolio) {
    var objs = objectivesInScope(entityType, entityId, portfolio);
    var seen = {}, out = [];
    for (var i = 0; i < objs.length; i++) {
      var q = objs[i].quarter;
      if (q && !seen[q]) { seen[q] = 1; out.push(q); }
    }
    out.sort();
    return out;
  }

  function rollupObjective(id, portfolio, execDocs) { return score('objective', id, portfolio, execDocs); }
  function rollupInitiative(id, portfolio, execDocs) { return score('initiative', id, portfolio, execDocs); }
  function rollupDivision(id, portfolio, execDocs) { return score('division', id, portfolio, execDocs); }
  // initiativeScoreParts(initId, portfolio, execDocs, today) -> an initiative's two scores, which one leads, and its band
  // (December 15). Its targets are the KPIs hosted on it that have a target. Once one of them has a reading, the
  // initiative is scored by them, as a key result is by its KPIs (meanScorable: the mean over every target, an unread
  // one counting 0), and banded by its pace through its own planned dates (keyResultPaceBand: met is on track; no dates,
  // the score bands; at or past its planned end unmet, off track; else how far the score trails the time used). Until
  // then, or with no targets, it is scored and banded by its objectives, as rollupInitiative always was. Both scores
  // are kept for the screens that show both. Rollups above it (division, unit, company) still read its objectives.
  //   { targets, target, objective, lead: 'targets' | 'objectives', score, band, dated, elapsed, gap, past }
  //   targets   how many of its KPIs are targets; target: their score, or null until one has a reading
  //   objective rollupInitiative; score and band: the leading one's
  //   dated     it has planned dates (start before end); elapsed: the share of them used by today, 0 to 100, else null
  //   gap       points the target score trails that share (negative: ahead), when it leads and is dated
  //   past      dated, and today is at or past its planned end
  function initiativeScoreParts(initId, portfolio, execDocs, today) {
    var inits = (portfolio && portfolio.initiatives) || [], init = null;
    for (var i = 0; i < inits.length; i++) if (inits[i] && inits[i].id === initId) { init = inits[i]; break; }
    var all = allKpis(execDocs), ks = kpisFor('initiative', initId, execDocs), n = 0;
    for (var j = 0; j < ks.length; j++) if (hasTarget(ks[j], all)) n++;
    var ts = n ? meanScorable(ks, execDocs) : null;
    var os = rollupInitiative(initId, portfolio, execDocs);
    var ps = init ? init.plannedStart : null, pe = init ? init.plannedEnd : null;
    var dated = ps != null && pe != null && isFinite(ps) && isFinite(pe) && pe > ps;
    var paced = dated && today != null && isFinite(today);
    var elapsed = paced ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null;
    var by = ts != null;
    return {
      targets: n, target: ts, objective: os, lead: by ? 'targets' : 'objectives', score: by ? ts : os,
      band: by ? keyResultPaceBand(ts, paced ? ps : null, paced ? pe : null, today) : band(os),
      dated: dated, elapsed: elapsed, gap: by && elapsed != null ? elapsed - ts : null, past: elapsed != null && elapsed >= 100
    };
  }
  // Unit score: FLAT mean of every objective in the unit — "how is the work going in general". A larger
  // division therefore weighs more in its unit's score. Reuses the score() primitive via the 'unit' scope.
  function rollupUnit(id, portfolio, execDocs, quarter) { return score('unit', id, portfolio, execDocs, quarter); }
  // Company score: NESTED — the mean of the DIVISION scores, so every division counts equally regardless of
  // how many objectives it holds ("how are my divisions doing"). This is deliberately NOT the flat mean of all
  // objectives (the old behaviour) and NOT the mean of unit scores; a note in the UI reads "Mean of division
  // scores". A division with no scorable objectives drops out (null), exactly as an objective does in a lower mean.
  function rollupCompany(portfolio, execDocs, quarter) {
    var ds = (portfolio && portfolio.divisions) || [];
    var scores = [];
    for (var i = 0; i < ds.length; i++) {
      var sc = score('division', ds[i].id, portfolio, execDocs, quarter);
      if (sc != null) scores.push(sc);
    }
    return mean(scores);
  }

  // Combine the portfolio doc into a docs map for cross-document KPI resolution.
  // Portfolio KPIs join the resolution pool (their targets/identity cascade down
  // to linked exec members; values cascade up from exec readings). The reserved
  // key is skipped by structural iteration, so KRs/gates/objectives never double.
  function withPortfolio(portfolio, execDocs) {
    var m = {}; m[PORTFOLIO_KEY] = portfolio || {};
    for (var k in execDocs) { if (execDocs.hasOwnProperty(k)) m[k] = execDocs[k]; }
    return m;
  }

  // Band thresholds. Half-open from the top: on-track is 80 and up, at-risk is 65 up to (not including)
  // 80, off-track is everything below 65. Changing these numbers re-bands every score in every app, so
  // the boundaries are pinned by assertion in core.test.js rather than left to interior sample values.
  function band(s) {
    if (s == null) return 'no-band';
    if (s >= 80) return 'on-track';
    if (s >= 65) return 'at-risk';
    return 'off-track';
  }

  // ---- product / model classification (§5) ---------------------------------
  function ownClass(node) {
    if (node.modelId) return { kind: 'model', modelId: node.modelId };
    if (node.productId) return { kind: 'product', productId: node.productId };
    return { kind: 'agnostic' };
  }
  function parentProductOf(modelId, portfolio) {
    var ms = portfolio.models || [];
    for (var i = 0; i < ms.length; i++) if (ms[i].id === modelId) return ms[i].productId;
    return null;
  }
  function initiativeOf(obj, portfolio) {
    var inits = portfolio.initiatives || [];
    for (var i = 0; i < inits.length; i++) if (inits[i].id === obj.initiativeId) return inits[i];
    return null;
  }
  /* December 17 (P-1 A): an initiative with no product or model of its own takes the nearest one above it, and what is
     in it (an objective, a milestone) takes its initiative's, so a class reaches down through the layers */
  function initClassOf(portfolio, init) {
    var c = ownClass(init), up = init, n = 0;
    while (c.kind === 'agnostic' && up && n++ < 64) { up = initParentOf(portfolio, up); if (up) c = ownClass(up); }
    return c;
  }
  function initClassFrom(portfolio, init) {   // the initiative whose class it is: itself, or the one above it it takes it from
    var up = init, n = 0;
    while (up && ownClass(up).kind === 'agnostic' && n++ < 64) up = initParentOf(portfolio, up);
    return up || null;
  }
  function effClass(obj, portfolio) {
    var c = ownClass(obj);
    if (c.kind !== 'agnostic') return c;
    if (obj && obj.initiativeId == null && obj.parentId) return initClassOf(portfolio, obj);   // an initiative under another
    var init = initiativeOf(obj, portfolio);
    return init ? initClassOf(portfolio, init) : c;
  }
  function effProduct(obj, portfolio) {
    var c = effClass(obj, portfolio);
    if (c.kind === 'model') return parentProductOf(c.modelId, portfolio);
    if (c.kind === 'product') return c.productId;
    return null;
  }
  function effModel(obj, portfolio) {
    var c = effClass(obj, portfolio);
    return c.kind === 'model' ? c.modelId : null;
  }

  // ---- quarter helpers (calendar quarters, matching YYYY"Q"N) ----
  /* ---- Gantt timeframe: a set of selected quarters -------------------------------------------------
     The selector is a grid of years x quarters and clicking TOGGLES a cell, so the selection can end up
     non-contiguous: 2026Q1 and 2026Q4 with nothing between. A Gantt axis has to be one continuous span,
     so the window is earliest-selected to latest-selected and the quarters in between are IMPLIED — the
     UI shades them differently so the grid never claims a gap it cannot honour.
     An empty selection is not an error state: it falls back to the current quarter. */
  function qKey(y, n){ return String(y) + 'Q' + String(n); }
  function qParse(q){
    var m = /^(\d{4})Q([1-4])$/.exec(String(q == null ? '' : q).trim());
    return m ? { y: +m[1], n: +m[2] } : null;
  }
  function qIndex(q){ var p = qParse(q); return p ? (p.y * 4 + (p.n - 1)) : null; }
  function qFromIndex(i){ return qKey(Math.floor(i / 4), (i % 4) + 1); }

  // the full inclusive run between the earliest and latest selected quarter
  function quarterSpan(sel){
    var idx = (sel || []).map(qIndex).filter(function (i) { return i != null; });
    if (!idx.length) return [];
    var lo = Math.min.apply(null, idx), hi = Math.max.apply(null, idx), out = [];
    for (var i = lo; i <= hi; i++) out.push(qFromIndex(i));
    return out;
  }
  // which of those the user did NOT click — the implied middle
  function quarterSpanImplied(sel){
    var have = {}; (sel || []).forEach(function (q) { if (qIndex(q) != null) have[q] = 1; });
    return quarterSpan(sel).filter(function (q) { return !have[q]; });
  }
  // the day window the axis should show, or null when nothing is selected
  function quarterSpanRange(sel){
    var span = quarterSpan(sel);
    if (!span.length) return null;
    var a = quarterRange(span[0]), b = quarterRange(span[span.length - 1]);
    if (!a || !b) return null;
    return { from: span[0], to: span[span.length - 1], start: a.start, end: b.end };
  }
  /* Toggle: clicking a selected quarter removes it, clicking an unselected one adds it. An IMPLIED
     quarter is not in the set, so clicking it adds it — the window does not move, which is the point. */
  function toggleQuarter(sel, q){
    if (qIndex(q) == null) return (sel || []).slice();
    var out = [], hit = false;
    (sel || []).forEach(function (x) { if (x === q) hit = true; else out.push(x); });
    if (!hit) out.push(q);
    return out.sort(function (a, b) { return qIndex(a) - qIndex(b); });
  }
  // every quarter of a year, for the year button
  function yearQuarters(y){ return [1, 2, 3, 4].map(function (n) { return qKey(y, n); }); }
  /* A year click is the same toggle applied to four cells at once: if the year is ALREADY fully
     selected it clears, otherwise it fills. Anything else would make the year button's effect depend on
     which quarters happened to be on, which is unpredictable to use. */
  function toggleYear(sel, y){
    var qs = yearQuarters(y), have = {};
    (sel || []).forEach(function (x) { have[x] = 1; });
    var full = qs.every(function (q) { return have[q]; });
    var out = (sel || []).filter(function (x) { return qs.indexOf(x) < 0; });
    if (!full) out = out.concat(qs);
    return out.sort(function (a, b) { return qIndex(a) - qIndex(b); });
  }

  /* ---- the years the timeframe grid offers (December 7) --------------------------------------------
     Four by default: last year, this year and the next two. A person may choose their own in Planning's
     Settings (kept on their account): a first and a last year, each counted from this one, so the choice
     moves on with the calendar each January. At most four years, and always this one, so the current
     quarter (what an empty selection shows) is always on the grid. */
  var GANTT_YEARS_MAX = 4;
  var GANTT_YEARS_DEFAULT = { from: -1, to: 2 };
  /* a stored choice as the grid reads it, { from, to }, or null for the default: anything that doesn't
     read, and the default itself, which is never stored */
  function ganttYearsPref(v){
    if (!v) return null;
    var f = v.from, t = v.to;
    if (f !== Math.floor(f) || t !== Math.floor(t)) return null;   // whole numbers only: text, missing and NaN all fail
    if (f > 0 || t < 0 || t - f >= GANTT_YEARS_MAX) return null;
    if (f === GANTT_YEARS_DEFAULT.from && t === GANTT_YEARS_DEFAULT.to) return null;
    return { from: f, to: t };
  }
  /* the years on the grid, oldest first */
  function ganttGridYears(nowYear, pref){
    var p = ganttYearsPref(pref) || GANTT_YEARS_DEFAULT, out = [];
    for (var y = nowYear + p.from; y <= nowYear + p.to; y++) out.push(y);
    return out;
  }
  /* one end of the choice moved (which: 'from' or 'to', the years from this one): it stays on its side of
     this year, and the other end gives way to keep at most four years. Returns the new choice (null: the
     default) */
  function ganttYearsSet(pref, which, value){
    var p = ganttYearsPref(pref) || GANTT_YEARS_DEFAULT, f = p.from, t = p.to, v = Number(value);
    if (value === '' || value == null || !isFinite(v)) return ganttYearsPref(p);
    v = Math.round(v);
    if (which === 'from') {
      f = Math.min(0, Math.max(1 - GANTT_YEARS_MAX, v));
      if (t - f >= GANTT_YEARS_MAX) t = f + GANTT_YEARS_MAX - 1;
    } else if (which === 'to') {
      t = Math.max(0, Math.min(GANTT_YEARS_MAX - 1, v));
      if (t - f >= GANTT_YEARS_MAX) f = t - GANTT_YEARS_MAX + 1;
    }
    return ganttYearsPref({ from: f, to: t });
  }

  function quarterRange(q) {                          // 'YYYYQN' -> { start:'YYYY-MM-DD', end:'YYYY-MM-DD' } | null
    var m = /^(\d{4})Q([1-4])$/.exec(String(q == null ? '' : q).trim());
    if (!m) return null;
    var y = +m[1], sm = (+m[2] - 1) * 3, pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var ey = y, em = sm + 3; if (em >= 12) { ey = y + 1; em = 0; }
    var last = new Date(Date.UTC(ey, em, 1) - 86400000);
    return { start: y + '-' + pad(sm + 1) + '-01',
             end: last.getUTCFullYear() + '-' + pad(last.getUTCMonth() + 1) + '-' + pad(last.getUTCDate()) };
  }
  function quarterList(used, refYear, back, fwd) {    // rolling window ∪ used, sorted; caller adds the blank option
    back = back == null ? 1 : back; fwd = fwd == null ? 2 : fwd;
    var set = {};
    for (var y = refYear - back; y <= refYear + fwd; y++) for (var q = 1; q <= 4; q++) set[y + 'Q' + q] = 1;
    (used || []).forEach(function (u) { if (/^\d{4}Q[1-4]$/.test(u)) set[u] = 1; });
    return Object.keys(set).sort();
  }

  // ---- layered grouping of objectives by an ordered list of dimensions ----
  // dims ⊂ ['division','product','model','quarter','owner','initiative']; product/model resolve
  // through the initiative (effProduct/effModel), so a blank objective inherits its initiative.
  // returns a nested tree: [{ key, dim, objs? , children? }] with '' (none) buckets ordered last.
  // owner was free text and is now a list of roster emails. Read BOTH shapes: a legacy string is a
  // one-element list, so nothing needs migrating and old data keeps grouping exactly as it did.
  /* Who can be assigned a kanban tile, and who is worth offering FIRST.
     The narrow set is the people who own an active objective in this division: they are the ones who
     would plausibly pick the work up, so that is the useful default rather than a restriction. The wide
     set is everyone known, for the deliberate case of assigning outside it.
     The current assignee is ALWAYS included, marked, whatever the filter says. Someone whose objective
     has since closed would otherwise vanish from the picker that shows their own assignment — the list
     would quietly disagree with the tile. */
  function divisionOwnerEmails(portfolio, divisionId, todayDay, objectiveState) {
    var objs = (portfolio && portfolio.objectives) || [], seen = {}, out = [];
    objs.forEach(function (o) {
      if (!o || o.divisionId !== divisionId) return;
      var ended = objectiveEndState(objectiveState, o.id);
      if (ended) return;                                   // achieved or abandoned is not active work
      if (todayDay != null && o.plannedEnd != null && o.plannedEnd < todayDay) return;
      ownersOf(o).forEach(function (e) {
        var k = String(e).trim().toLowerCase();
        if (!k || seen[k]) return;
        seen[k] = 1; out.push(String(e).trim());
      });
    });
    return out;
  }
  function objectivesOwnedIn(portfolio, divisionId, email, todayDay, objectiveState) {
    var k = String(email == null ? '' : email).trim().toLowerCase();
    if (!k) return 0;
    return ((portfolio && portfolio.objectives) || []).filter(function (o) {
      if (!o || o.divisionId !== divisionId) return false;
      if (objectiveEndState(objectiveState, o.id)) return false;
      if (todayDay != null && o.plannedEnd != null && o.plannedEnd < todayDay) return false;
      return ownersOf(o).some(function (e) { return String(e).trim().toLowerCase() === k; });
    }).length;
  }
  /* The picker's rows. `narrow` true keeps the division owners; the current assignee is appended
     whichever way, flagged so the UI can say why it is there. */
  function assigneeOptions(opts) {
    opts = opts || {};
    var all = (opts.allEmails || []).map(function (e) { return String(e).trim(); }).filter(Boolean);
    var owners = divisionOwnerEmails(opts.portfolio, opts.divisionId, opts.todayDay, opts.objectiveState);
    var ownerSet = {}; owners.forEach(function (e) { ownerSet[e.toLowerCase()] = 1; });
    var base = opts.narrow ? owners.slice() : all.slice();
    var seen = {}; var rows = [];
    base.forEach(function (e) {
      var k = e.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      rows.push({ email: e, owns: objectivesOwnedIn(opts.portfolio, opts.divisionId, e, opts.todayDay, opts.objectiveState),
                  isOwner: !!ownerSet[k], current: false, offRoster: all.indexOf(e) < 0 });
    });
    var cur = opts.current == null ? '' : String(opts.current).trim();
    if (cur) {
      var ck = cur.toLowerCase();
      var hit = rows.filter(function (r) { return r.email.toLowerCase() === ck; })[0];
      if (hit) hit.current = true;
      else rows.unshift({ email: cur, owns: objectivesOwnedIn(opts.portfolio, opts.divisionId, cur, opts.todayDay, opts.objectiveState),
                          isOwner: !!ownerSet[ck], current: true, offRoster: all.indexOf(cur) < 0 });
    }
    return rows;
  }
  function initialsOf(email) {
    var s = String(email == null ? '' : email).trim();
    if (!s) return '';
    var local = s.split('@')[0].replace(/[._-]+/g, ' ').trim();
    var parts = local.split(/\s+/).filter(Boolean);
    if (!parts.length) return s.slice(0, 2).toUpperCase();
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function ownersOf(rec) {
    if (!rec) return [];
    var v = rec.owner;
    if (v == null || v === '') return [];
    if (Array.isArray(v)) return v.filter(function (x) { return x != null && x !== ''; });
    return [v];
  }
  function _dimKey(o, dim, portfolio) {
    if (dim === 'division') return o.divisionId || '';
    if (dim === 'product') return effProduct(o, portfolio) || '';
    if (dim === 'model') return effModel(o, portfolio) || '';
    if (dim === 'quarter') return o.quarter || '';
    if (dim === 'owner') { var ow = ownersOf(o); return ow.length ? ow : ''; }   // array = fan out (see _groupBy)
    if (dim === 'initiative') return o.initiativeId || '';
    if (dim === 'unit') return unitIdOfDivision(o.divisionId, portfolio) || '';
    return '';
  }
  function _dimOrder(dim, keys, portfolio) {
    var none = keys.indexOf('') >= 0, rest = keys.filter(function (k) { return k !== ''; });
    var src = dim === 'unit' ? portfolio.units : dim === 'division' ? portfolio.divisions : dim === 'product' ? portfolio.products
            : dim === 'model' ? portfolio.models : dim === 'initiative' ? portfolio.initiatives : null;
    if (src) { var idx = {}; src.forEach(function (r, i) { idx[r.id] = i; });
      rest.sort(function (a, b) { var ia = idx[a] == null ? 1e9 : idx[a], ib = idx[b] == null ? 1e9 : idx[b];
        return ia - ib || (a < b ? -1 : a > b ? 1 : 0); });
    } else { rest.sort(); }
    if (none) rest.unshift('');   // no value for this dimension -> reads first
    return rest;
  }
  // A milestone carries no divisionId/quarter/owner of its own — only initiativeId. Division comes from its
  // initiative; product/model fall out of effProduct/effModel, which already inherit the initiative's class
  // because a milestone is always class-agnostic. Dimensions a milestone simply doesn't have return '' and the
  // renderers then skip that level entirely.
  function _msDimKey(m, dim, portfolio) {
    if (dim === 'initiative') return m.initiativeId || '';
    if (dim === 'division') { var i = initiativeOf(m, portfolio); return (i && i.divisionId) || ''; }
    if (dim === 'unit') { var iu = initiativeOf(m, portfolio); return (iu && unitIdOfDivision(iu.divisionId, portfolio)) || ''; }
    if (dim === 'product') return effProduct(m, portfolio) || '';
    if (dim === 'model') return effModel(m, portfolio) || '';
    return '';
  }
  function _groupBy(items, dims, portfolio, keyFn) {
    if (!dims || !dims.length) return [{ key: '__all__', dim: null, objs: (items || []).slice() }];
    var dim = dims[0], rest = dims.slice(1), buckets = {}, seen = [];
    // A key function may return an ARRAY to FAN OUT: the item lands in every one of those buckets. Owner does
    // this, so an objective owned by two people appears under both. Consequence, by design: groups overlap, so
    // each group's own score is right but a total ACROSS groups counts a shared objective once per owner.
    (items || []).forEach(function (o) {
      var k = keyFn(o, dim, portfolio);
      var ks = Array.isArray(k) ? (k.length ? k : ['']) : [k];
      ks.forEach(function (key) {
        if (!buckets[key]) { buckets[key] = []; seen.push(key); }
        if (buckets[key].indexOf(o) < 0) buckets[key].push(o);   // a dupe key must not double-list the item
      });
    });
    return _dimOrder(dim, seen, portfolio).map(function (k) {
      var node = { key: k, dim: dim };
      if (rest.length) node.children = _groupBy(buckets[k], rest, portfolio, keyFn);
      else node.objs = buckets[k];
      return node;
    });
  }
  function groupObjectives(objs, dims, portfolio) { return _groupBy(objs, dims, portfolio, _dimKey); }
  function groupMilestones(ms, dims, portfolio) { return _groupBy(ms, dims, portfolio, _msDimKey); }

  // validateClassification(obj, portfolio) -> {ok:true} | {ok:false, reason}
  // Enforces the node invariant (at most one of productId/modelId) and the
  // §5.3 no-broadening / same-branch rule relative to the objective's initiative.
  function validateClassification(obj, portfolio) {
    if (obj.productId && obj.modelId) return { ok: false, reason: 'objective sets both productId and modelId' };
    var init = initiativeOf(obj, portfolio);
    if (!init) return { ok: false, reason: 'objective has no initiative' };
    if (init.productId && init.modelId) return { ok: false, reason: 'initiative sets both productId and modelId' };

    var io = initClassOf(portfolio, init);   // what its initiative is for, its own or from above (December 17, P-1 A)
    var oo = ownClass(obj);
    if (oo.kind === 'agnostic') return { ok: true };           // inherits; always valid
    if (io.kind === 'agnostic') return { ok: true };           // anything allowed below agnostic

    if (io.kind === 'product') {
      if (oo.kind === 'product') {
        return oo.productId === io.productId
          ? { ok: true }
          : { ok: false, reason: 'objective pins a different product than its initiative' };
      }
      // oo is model -> must be under the initiative's product
      return parentProductOf(oo.modelId, portfolio) === io.productId
        ? { ok: true }
        : { ok: false, reason: 'objective model belongs to a different product than its initiative' };
    }

    if (io.kind === 'model') {
      // Initiative is at the finest grain. The objective must match that model, or narrow into one of its
      // SUB-PRODUCTS — a composition descendant (portfolio.composition: parent model CONTAINS child model,
      // e.g. a System model containing a Stack model). Narrowing is allowed; broadening or diverging is not.
      // This is how the rest of the system already reasons: the in-scope-target resolver expands a classified
      // model to its descendants too ("+ sub-products, transitively"). Product-pinned initiatives deliberately
      // do NOT get this reach — they stay narrow, so initiatives point at specific models.
      if (oo.kind === 'model') {
        if (oo.modelId === io.modelId) return { ok: true };
        return descendantModels(io.modelId, portfolio.composition).indexOf(oo.modelId) !== -1
          ? { ok: true }
          : { ok: false, reason: 'objective model is neither the initiative model nor one of its sub-products' };
      }
      return { ok: false, reason: 'initiative is model-specific; objective must match that model or one of its sub-products' };
    }
    return { ok: true };
  }

  // sliceScore(axis, id, portfolio, execDocs, quarter?) -> 0..100 or null
  function sliceScore(axis, id, portfolio, execDocs, quarter) {
    var objs = (portfolio.objectives || []).filter(function (o) {
      var match = axis === 'product' ? (effProduct(o, portfolio) === id)
                                     : (effModel(o, portfolio) === id);
      if (!match) return false;
      if (quarter != null && o.quarter !== quarter) return false;
      return isCommitted(portfolio, 'objective', o.id);   // a product's or model's score counts committed work only (December 4)
    });
    var scores = [];
    for (var i = 0; i < objs.length; i++) {
      var s = objectiveScore(objs[i].id, execDocs);
      if (s != null) scores.push(s);
    }
    return mean(scores);
  }

  // ---- stage-gate state classifier (pure; baseline-aware) ------------------
  // passed-late compares the actual finish to the COMMITTED reference
  // (baselineDate if set, else plannedDate); overdue is about the current plan.
  function classifyGate(g, today) {
    if (!g) return 'pending';
    var ref = (g.baselineDate != null) ? g.baselineDate : g.plannedDate;
    if (g.actualDate != null) {
      return (ref != null && g.actualDate > ref) ? 'passed-late' : 'passed';
    }
    if (g.plannedDate != null && g.plannedDate < today) return 'overdue';
    return 'pending';
  }

  // ---- schedule cascade (§6) -----------------------------------------------
  // cascade(portfolio, execDocs, today) ->
  //   { objectiveProjectedEnd, milestoneEffective, initiativeProjectedEnd,
  //     longTermSlip, gateEffective, gateSlipped, objectiveRevisionDay, cycles }
  // A plan revision (planRevision: Execution's Revise plan, Sales' Build revised plan) takes in every delay
  // known the day it was committed: from then on a gate is pushed only by what slips after it, and the
  // schedule is measured over the work that was not yet done (October 20).
  function cascade(portfolio, execDocs, today) {
    var objs = portfolio.objectives || [];
    var inits = portfolio.initiatives || [];
    var miles = portfolio.milestones || [];
    var objById = {}; objs.forEach(function (o) { objById[o.id] = o; });
    var cycles = [];

    function execFor(divId) { return execDocs[divId] || {}; }
    function childrenOf(obj) {
      var ex = execFor(obj.divisionId);
      var sgs = (ex.stageGates || []).filter(function (s) { return s.objectiveId === obj.id; });
      var tasks = (ex.tasks || []).filter(function (t) { return t.objectiveId === obj.id; });
      return { sgs: sgs, tasks: tasks };
    }

    function pfTask(t) {
      if (t.actualEnd != null) return t.actualEnd;
      var started = (t.actualStart != null) || (t.percentComplete && t.percentComplete > 0);
      if (started) {
        var frac = clamp((t.percentComplete || 0) / 100, 0, 1);
        return Math.max(t.plannedEnd, today + Math.ceil((1 - frac) * (t.plannedEnd - t.plannedStart)));
      }
      return t.plannedEnd; // not started
    }
    // A stage-gate is a checkpoint: done -> actualDate; otherwise it cannot have
    // finished before now, so it projects to max(plannedDate, today).
    function pfGate(s) {
      if (s.actualDate != null) return s.actualDate;
      if (isCopyId(s.id) && s.plannedDate != null) return s.plannedDate;   // it went on with another objective when its quarter closed (December 22): this one's date is history
      return Math.max(s.plannedDate, today);
    }

    // Stage 1a: gather children once; index every gate globally
    var childCache = {}, gateById = {}, gateObjOf = {};
    objs.forEach(function (o) {
      var c = childrenOf(o);
      childCache[o.id] = c;
      c.sgs.forEach(function (s) { gateById[s.id] = s; gateObjOf[s.id] = o; });
    });

    /* Each objective's latest plan revision (planRevision): the day its plan last took in every delay known
       then. A revision re-dates the remaining gates with what had happened by that day in mind (a passed gate's
       3 days over, an overdue gate still open), or keeps their dates as a plan to make the time up. Either way
       that delay is in the plan now, so it must not push the revised gates a second time; only what slips after
       the revision does. (Until October 20 Sales' re-committed gates ignored every upstream push, later ones
       too, and Execution's plan versions took nothing in: a passed gate's overrun pushed the revised dates
       again on top of themselves.) */
    var revDay = {};
    objs.forEach(function (o) { revDay[o.id] = planRevisionDay(execFor(o.divisionId), o.id); });
    // what a revision on day R knew of a gate: its actual date when it had passed by then, otherwise its
    // planned date, or R itself when that date was already behind it
    function knownAt(p, R) {
      if (p.actualDate != null && p.actualDate <= R) return p.actualDate;
      return p.plannedDate != null ? Math.max(p.plannedDate, R) : R;
    }
    // the push along one edge that the revision of the gate's objective already took in: how far the
    // predecessor, as the revision knew it, had pushed this gate past the date the revision gave it
    function takenIn(g, fromId, lag) {
      var o = gateObjOf[g.id], R = o ? revDay[o.id] : null, p = gateById[fromId];
      if (R == null || !p || g.plannedDate == null) return 0;
      return Math.max(0, knownAt(p, R) + lag - g.plannedDate);
    }

    // gate predecessors: explicit stageGateEdges + opt-in per-objective date-chain.
    // Edges and the chain flag may live on the portfolio (cross-division) OR in an
    // execDoc (per-division, authored in the execution app). Both are merged here.
    // With none of them, a gate has no preds and gateEff == pfGate.
    var gatePreds = {};
    Object.keys(gateById).forEach(function (gid) { gatePreds[gid] = []; });
    function addGateEdge(e) { if (e && gatePreds[e.toGate]) gatePreds[e.toGate].push({ from: e.fromGate, lag: e.lagDays || 0 }); }
    (portfolio.stageGateEdges || []).forEach(addGateEdge);
    for (var dk in execDocs) {
      if (!execDocs.hasOwnProperty(dk) || dk === PORTFOLIO_KEY) continue;
      (execDocs[dk].stageGateEdges || []).forEach(addGateEdge);
    }
    objs.forEach(function (o) {
      var exf = execFor(o.divisionId);
      var sets = (exf.stageGateSets || []).filter(function (st) { return st.objectiveId === o.id; });
      var gs = childCache[o.id].sgs;
      function chainSeq(list) {
        var seq = list.filter(function (s) { return s.plannedDate != null; }).slice().sort(function (a, b) { return a.plannedDate - b.plannedDate; });
        for (var i = 1; i < seq.length; i++) gatePreds[seq[i].id].push({ from: seq[i - 1].id, lag: seq[i].plannedDate - seq[i - 1].plannedDate });
      }
      if (sets.length) {                                   // per-set date-chain: parallel sets chain independently; cross-set links are explicit edges
        sets.forEach(function (st) { if (st.chained === false) return; chainSeq(gs.filter(function (s) { return s.setId === st.id; })); });
      } else {                                             // legacy per-objective chain (pre-sets docs)
        var exChain = (exf.chainGatesByDate || {})[o.id];
        if (!o.chainGatesByDate && !exChain) return;
        chainSeq(gs);
      }
    });

    // Stage 1b: gate->gate forward pass, seeded from pfGate (cycle-guarded, lagged).
    // A locked gate is exempt from INHERITED push (committed date holds), but it
    // still seeds its successors at pfGate. Lock never lets an overdue, undone gate
    // read as on-time: the seed still floors at today via pfGate.
    var gateEff = {}, gateStack = {};
    /* After a plan revision a predecessor pushes a gate only by what it slipped since (takenIn): a date the
       revision set holds against the delays it was set with, and a later overrun pushes it as usual. The seed
       still floors at today via pfGate, so a revised date already in the past cannot read as on time. */
    function computeGateEff(gid) {
      if (gateEff[gid] != null) return gateEff[gid];
      var g = gateById[gid];
      if (!g) return 0;
      var seed = pfGate(g);
      if (g.locked || isCopyId(gid)) { gateEff[gid] = seed; return seed; }
      if (g.actualDate != null) { gateEff[gid] = seed; return seed; }   // a finished gate anchors at its actual; a late predecessor can't inflate it, and a recovered gate re-anchors its successors
      if (gateStack[gid]) { cycles.push('GATE:' + gid); return seed; }
      gateStack[gid] = true;
      var res = seed, preds = gatePreds[gid];
      for (var i = 0; i < preds.length; i++) {
        if (gateStack[preds[i].from]) { cycles.push('GATE:' + preds[i].from); continue; }
        res = Math.max(res, computeGateEff(preds[i].from) + preds[i].lag - takenIn(g, preds[i].from, preds[i].lag));
      }
      gateStack[gid] = false;
      gateEff[gid] = res;
      return res;
    }
    Object.keys(gateById).forEach(function (gid) { computeGateEff(gid); });

    // Optimistic ("earliest") gate forecast: same chain, but an undone gate floats down to today, so early
    // upstream finishes DO pull successors in. gateEff (committed) floors undone gates at plannedDate (fork B:
    // delays-only), so gateEff - gateEarliest is the acceleration opportunity we surface without moving the plan.
    var gateEarliest = {}, gateEStack = {};
    function computeGateEarliest(gid) {
      if (gateEarliest[gid] != null) return gateEarliest[gid];
      var g = gateById[gid];
      if (!g) return 0;
      if (g.locked) { gateEarliest[gid] = pfGate(g); return gateEarliest[gid]; }   // locked holds its committed date both ways
      if (g.actualDate != null) { gateEarliest[gid] = g.actualDate; return g.actualDate; }
      var plannedFloor = (g.plannedDate != null) ? Math.max(today, g.plannedDate) : today;
      if (gateEStack[gid]) { gateEarliest[gid] = plannedFloor; return plannedFloor; }
      gateEStack[gid] = true;
      var preds = gatePreds[gid], chain = null;
      for (var i = 0; i < preds.length; i++) {
        if (gateEStack[preds[i].from]) continue;
        var c = computeGateEarliest(preds[i].from) + preds[i].lag - takenIn(g, preds[i].from, preds[i].lag);
        chain = (chain == null) ? c : Math.max(chain, c);
      }
      // No binding predecessor -> a gate's earliest is its OWN planned date; it is not accelerated by nothing.
      // (Fixes phantom acceleration on the first gate and on any gate merely planned in the future.) With a
      // predecessor it follows by the planned gap, so only an EARLY upstream actual pulls it below its plan.
      var res = (chain == null) ? plannedFloor : Math.max(today, chain);
      gateEStack[gid] = false;
      gateEarliest[gid] = res;
      return res;
    }
    Object.keys(gateById).forEach(function (gid) { computeGateEarliest(gid); });
    var gateAcceleration = {};
    Object.keys(gateById).forEach(function (gid) { gateAcceleration[gid] = Math.max(0, gateEff[gid] - gateEarliest[gid]); });

    // baseline-aware slip per gate: slipped iff committed and now forecast past it.
    var gateSlipped = {};
    Object.keys(gateById).forEach(function (gid) {
      var g = gateById[gid];
      gateSlipped[gid] = (g.baselineDate != null) && (gateEff[gid] > g.baselineDate);
    });

    // Stage 1c: intrinsic projected end per objective (tasks + chained gate ends) — committed + optimistic
    var intrinsic = {}, intrinsicEarliest = {};
    objs.forEach(function (o) {
      var c = childCache[o.id], vals = [], valsE = [];
      c.tasks.forEach(function (t) { var pt = pfTask(t); vals.push(pt); valsE.push(pt); });
      c.sgs.forEach(function (s) { vals.push(gateEff[s.id]); valsE.push(gateEarliest[s.id]); });
      intrinsic[o.id] = vals.length ? Math.max.apply(null, vals) : o.plannedEnd;
      intrinsicEarliest[o.id] = valsE.length ? Math.max.apply(null, valsE) : o.plannedEnd;
    });

    // Stage 2: lateral OBJ->OBJ forward pass (topological, cycle-guarded)
    var objPreds = {}; objs.forEach(function (o) { objPreds[o.id] = []; });
    (portfolio.objectiveEdges || []).forEach(function (e) {
      if (objPreds[e.toObj]) objPreds[e.toObj].push({ from: e.fromObj, lag: e.lagDays || 0 });
    });
    var projEnd = {}, objStack = {};
    /* An objective can start after milestones (objective.waitsFor, December 15: external milestones, E-4 A): its
       start is the latest of its planned start, its objective predecessors' ends and the days those milestones are
       in hand. A milestone is in hand on its completed date; until then on its planned date, lifted as Stages 3
       and 4 lift it (by the objectives that link it and by its milestone predecessors), worked out here because
       the objectives come first. A milestone left out of the cascade (paused, tentative) holds nothing up. */
    var waitMs = {}, waitStack = {};
    miles.forEach(function (m) { waitMs[m.id] = m; });
    function waitDay(mid) {
      var m = waitMs[mid];
      if (!m) return null;
      if (m.completedDate != null) return m.completedDate;
      if (waitStack[mid]) { cycles.push('MS:' + mid); return m.plannedDate; }
      waitStack[mid] = true;
      var d = m.plannedDate;
      objs.forEach(function (o) {
        if ((o.milestoneIds || []).indexOf(mid) < 0) return;
        if (objStack[o.id]) { cycles.push('OBJ:' + o.id); return; }
        var e = computeProjEnd(o.id);
        d = d == null ? e : Math.max(d, e);
      });
      (portfolio.milestoneEdges || []).forEach(function (e) {
        if (e.toMs !== mid) return;
        var f = waitDay(e.fromMs);
        if (f != null) d = d == null ? f + (e.lagDays || 0) : Math.max(d, f + (e.lagDays || 0));
      });
      waitStack[mid] = false;
      return d;
    }
    function waitStart(o, cs) {
      (o.waitsFor || []).forEach(function (mid) { var w = waitDay(mid); if (w != null && isFinite(w)) cs = Math.max(cs, w); });
      return cs;
    }
    /* an objective that has ended is done with, whatever its gates still say: what waits on it, and its milestones, count
       from the day it ended (December 22: closing a quarter ends many at once, and until then a gate left unpassed on one
       moved its milestones and its initiative a day further every day) */
    var endedOn = {};
    objs.forEach(function (o) { var e = objectiveEndState(execFor(o.divisionId).objectiveState, o.id); if (e) endedOn[o.id] = e.endedDay != null && isFinite(e.endedDay) ? Number(e.endedDay) : o.plannedEnd; });
    function computeProjEnd(id) {
      if (projEnd[id] != null) return projEnd[id];
      var o = objById[id];
      if (!o) return 0;
      if (endedOn[id] != null) return (projEnd[id] = endedOn[id]);
      if (objStack[id]) { cycles.push('OBJ:' + id); return intrinsic[id]; } // break cycle
      objStack[id] = true;
      var cs = o.plannedStart;
      var preds = objPreds[id];
      for (var i = 0; i < preds.length; i++) {
        if (objStack[preds[i].from]) { cycles.push('OBJ:' + preds[i].from); continue; }
        cs = Math.max(cs, computeProjEnd(preds[i].from) + preds[i].lag);
      }
      cs = waitStart(o, cs);   // the milestones it starts after
      var dur = o.plannedEnd - o.plannedStart;
      var res = Math.max(intrinsic[id], cs + dur);
      objStack[id] = false;
      projEnd[id] = res;
      return res;
    }
    objs.forEach(function (o) { computeProjEnd(o.id); });

    // Work-basis schedule slip (execution Schedule card): how late the objective's OWN gates/tasks are vs their
    // PLANNED dates, independent of the objective's plannedEnd buffer. objectiveProjectedEnd is left untouched.
    // forecast = latest gate/task forecast (intrinsic); baseline = latest gate/task PLANNED date. A childless
    // objective falls back to projEnd vs plannedEnd so a predecessor push still surfaces.
    var objectiveWorkForecast = {}, objectiveScheduleSlip = {};
    objs.forEach(function (o) {
      var c = childCache[o.id], hasWork = (c.sgs.length + c.tasks.length) > 0, fEnd, pEnd, pd = [];
      /* After a plan revision the schedule is measured against the revised plan: work already done the day
         it was committed is history (a gate's overrun, or its early finish, is in the plan now and cannot be
         recovered; the revision never moves a passed gate's planned date), and everything else counts
         against its planned date, including a gate that passes late after the revision. Otherwise a past
         overrun is permanent and the schedule reports the same lateness forever, whatever the team commits
         to. Without a revision every gate counts. */
      var R = revDay[o.id], revised = R != null;
      var sgsForSlip = revised ? c.sgs.filter(function (s) { return !(s.actualDate != null && s.actualDate <= R); }) : c.sgs;
      var tasksForSlip = revised ? c.tasks.filter(function (t) { return !(t.actualEnd != null && t.actualEnd <= R); }) : c.tasks;
      if (hasWork) {
        tasksForSlip.forEach(function (t) { if (t.plannedEnd != null) pd.push(t.plannedEnd); });
        sgsForSlip.forEach(function (s) { if (s.plannedDate != null) pd.push(s.plannedDate); });
        if (revised) {
          /* Recomputed from the work the revision did not take in. pfTask returns an unstarted task's PLANNED
             end, so it must be floored at today here: intrinsic normally gets that floor from the gates beside
             it, and dropping the passed ones would otherwise let the forecast run backwards and an overdue
             task read as on time. */
          var fv = [];
          tasksForSlip.forEach(function (t) { fv.push(t.actualEnd != null ? pfTask(t) : Math.max(pfTask(t), today)); });
          sgsForSlip.forEach(function (s) { fv.push(gateEff[s.id]); });
          fEnd = fv.length ? Math.max.apply(null, fv) : o.plannedEnd;
        } else {
          fEnd = intrinsic[o.id];
        }
        pEnd = pd.length ? Math.max.apply(null, pd) : o.plannedEnd;
      } else {
        fEnd = projEnd[o.id];
        pEnd = o.plannedEnd;
      }
      var endSt = objectiveEndState(execFor(o.divisionId).objectiveState, o.id);
      if (endSt) {                                                    // ended objective: freeze the schedule, no ongoing slip
        objectiveWorkForecast[o.id] = (endSt.endedDay != null) ? endSt.endedDay : fEnd;
        objectiveScheduleSlip[o.id] = null;
      } else {
        objectiveWorkForecast[o.id] = fEnd;
        objectiveScheduleSlip[o.id] = (pEnd != null && fEnd != null) ? Math.max(0, fEnd - pEnd) : null;
      }
    });

    // objective earliest end: same OBJ->OBJ topology on the optimistic intrinsic, for the acceleration flag
    var projEndEarliest = {}, objEStack = {};
    function computeProjEndEarliest(id) {
      if (projEndEarliest[id] != null) return projEndEarliest[id];
      var o = objById[id];
      if (!o) return 0;
      if (endedOn[id] != null) return (projEndEarliest[id] = endedOn[id]);
      if (objEStack[id]) return intrinsicEarliest[id];
      objEStack[id] = true;
      var cs = o.plannedStart, preds = objPreds[id];
      for (var i = 0; i < preds.length; i++) {
        if (objEStack[preds[i].from]) continue;
        cs = Math.max(cs, computeProjEndEarliest(preds[i].from) + preds[i].lag);
      }
      cs = waitStart(o, cs);   // waiting on a milestone is no room to finish early
      // Mirror the committed projEnd floor EXACTLY (line above uses cs + dur): an objective occupies its full
      // planned duration regardless of how early its gates could finish, so acceleration reflects ONLY genuine
      // early upstream work (a gate/task or predecessor ahead of plan), never the objective's own span slack.
      var res = Math.max(intrinsicEarliest[id], cs + (o.plannedEnd - o.plannedStart));
      objEStack[id] = false;
      projEndEarliest[id] = res;
      return res;
    }
    objs.forEach(function (o) { computeProjEndEarliest(o.id); });
    var objectiveAcceleration = {};
    objs.forEach(function (o) { objectiveAcceleration[o.id] = Math.max(0, projEnd[o.id] - projEndEarliest[o.id]); });

    // Stage 3: vertical lift into milestones
    var effective = {};
    miles.forEach(function (m) { effective[m.id] = m.plannedDate; });
    objs.forEach(function (o) {
      (o.milestoneIds || []).forEach(function (mid) {
        if (effective[mid] != null) effective[mid] = Math.max(effective[mid], projEnd[o.id]);
      });
    });

    // Stage 4: lateral MS->MS forward pass (topological, cycle-guarded)
    var msById = {}; miles.forEach(function (m) { msById[m.id] = m; });
    var msPreds = {}; miles.forEach(function (m) { msPreds[m.id] = []; });
    (portfolio.milestoneEdges || []).forEach(function (e) {
      if (msPreds[e.toMs]) msPreds[e.toMs].push({ from: e.fromMs, lag: e.lagDays || 0 });
    });
    var msDone = {}, msStack = {};
    function liftMilestone(id) {
      if (msDone[id]) return effective[id];
      if (!msById[id]) return effective[id] || 0;
      if (msStack[id]) { cycles.push('MS:' + id); return effective[id]; }
      msStack[id] = true;
      var preds = msPreds[id];
      for (var i = 0; i < preds.length; i++) {
        if (msStack[preds[i].from]) { cycles.push('MS:' + preds[i].from); continue; }
        effective[id] = Math.max(effective[id], liftMilestone(preds[i].from) + preds[i].lag);
      }
      msStack[id] = false;
      msDone[id] = true;
      return effective[id];
    }
    miles.forEach(function (m) { liftMilestone(m.id); });

    // Stage 5: initiative projected end + headline slip
    var initProjEnd = {}, slip = {}, ownWork = {}, ownObj = {};
    inits.forEach(function (I) {
      var vals = [I.plannedEnd], work = -Infinity;
      var add = function (v) { vals.push(v); if (isFinite(v) && v > work) work = v; };
      miles.forEach(function (m) { if (msInInit(m, I.id)) add(effective[m.id]); });   // every initiative it is in (S-2 A)
      objs.forEach(function (o) {
        if (o.initiativeId !== I.id) return;
        ownObj[I.id] = true;
        if (!o.milestoneIds || o.milestoneIds.length === 0) add(projEnd[o.id]);
      });
      var pe = Math.max.apply(null, vals);
      initProjEnd[I.id] = pe;
      slip[I.id] = pe - I.plannedEnd;
      ownWork[I.id] = work;   // the end of its own work, its planned end left out
    });
    /* layered initiatives (December 16, I-2 A): an initiative ends no sooner than the initiatives under it, as the Gantt
       draws their bars. One with objectives under it and no KPIs of its own ends with its work, however far its planned
       end runs; one with KPIs of its own, or no objectives under it, keeps its planned end too. */
    var hostsKpi = {};
    ((portfolio && portfolio.kpis) || []).forEach(function (k) { if (k && k.hostType === 'initiative' && k.hostId != null) hostsKpi[k.hostId] = 1; });
    var drawn = {};
    function drawnEnd(I, depth) {   // [the day its bar is drawn to, whether an objective is under it]
      if (drawn[I.id]) return drawn[I.id];
      var r = drawn[I.id] = [ownWork[I.id] != null ? ownWork[I.id] : -Infinity, !!ownObj[I.id], I.id, 'work'];
      var kids = depth < 64 ? initChildren(portfolio, I.id) : [];
      for (var k = 0; k < kids.length; k++) {
        var x = drawnEnd(kids[k], depth + 1);
        if (x[0] > r[0]) { r[0] = x[0]; r[2] = x[2]; r[3] = x[3]; }
        if (x[1]) r[1] = true;
      }
      if ((hostsKpi[I.id] || !r[1]) && isFinite(I.plannedEnd) && !(r[0] >= I.plannedEnd)) { r[0] = I.plannedEnd; r[2] = I.id; r[3] = 'plan'; }
      return r;
    }
    var endFrom = {};   // December 17 (O-2 A): { id: the initiative under it whose work or planned end set it, by: 'work' | 'plan' }
    inits.forEach(function (I) {
      var pe = initProjEnd[I.id], kids = initChildren(portfolio, I.id), via = null;
      for (var k = 0; k < kids.length; k++) {
        var dx = drawnEnd(kids[k], 1), e = dx[0];
        if (isFinite(e) && (!isFinite(pe) || e > pe)) { pe = e; via = { id: dx[2], by: dx[3] }; }
      }
      if (pe !== initProjEnd[I.id]) { initProjEnd[I.id] = pe; slip[I.id] = pe - I.plannedEnd; if (via) endFrom[I.id] = via; }
    });

    return {
      objectiveProjectedEnd: projEnd,
      objectiveEarliestEnd: projEndEarliest,
      objectiveAcceleration: objectiveAcceleration,
      objectiveWorkForecast: objectiveWorkForecast,
      objectiveScheduleSlip: objectiveScheduleSlip,
      milestoneEffective: effective,
      initiativeProjectedEnd: initProjEnd,
      initiativeEndFrom: endFrom,
      longTermSlip: slip,
      gateEffective: gateEff,
      gateForecastEarliest: gateEarliest,
      gateAcceleration: gateAcceleration,
      gateSlipped: gateSlipped,
      objectiveRevisionDay: revDay,
      cycles: cycles
    };
  }

  // ---- cross-doc linkage scope (execution → product/model KPIs) -----------
  // The product/model KPI targets a division's execution can report against: the products/models its objectives
  // are classified to (own or inherited from their initiative), the models under any classified product, and
  // every sub-product reachable by composition (transitive). Pure over the portfolio + the composition edges.
  // Returns { products:[ids], models:[ids] } (deduped; order not significant).
  function classifiedTargets(portfolio, composition, divisionId) {
    var models = (portfolio && portfolio.models) || [];
    var objs = ((portfolio && portfolio.objectives) || []).filter(function (o) { return o.divisionId === divisionId; });
    var prod = {}, mod = {};
    objs.forEach(function (o) {
      var c = effClass(o, portfolio);
      if (c.kind === 'model') mod[c.modelId] = 1;
      else if (c.kind === 'product') prod[c.productId] = 1;
    });
    for (var i = 0; i < models.length; i++) if (prod[models[i].productId]) mod[models[i].id] = 1;   // a classified product → its models are seeds
    Object.keys(mod).forEach(function (mid) {                                                        // + sub-products, transitively
      var d = descendantModels(mid, composition); for (var j = 0; j < d.length; j++) mod[d[j]] = 1;
    });
    for (var k = 0; k < models.length; k++) if (mod[models[k].id] && models[k].productId) prod[models[k].productId] = 1;   // product-level targets of every in-scope model
    return { products: Object.keys(prod), models: Object.keys(mod) };
  }
  // The linkable DEFINER kpis for a set of in-scope targets, over a pool of spec-doc kpis: each in-scope model's
  // headline specs (keyResult-hosted definers) + each in-scope product's product-level definer kpis.
  function targetKpisInScope(targets, kpis) {
    var pset = {}, out = [], seen = {};
    (targets.products || []).forEach(function (p) { pset[p] = 1; });
    kpis = kpis || [];
    (targets.models || []).forEach(function (m) {
      var mk = importableModelKpis(m, kpis);
      for (var i = 0; i < mk.length; i++) if (!seen[mk[i].id]) { seen[mk[i].id] = 1; out.push(mk[i]); }
    });
    for (var j = 0; j < kpis.length; j++) {
      var k = kpis[j];
      if (k.hostType === 'product' && pset[k.hostId] && linkOf(k, kpis).parent == null && !seen[k.id]) { seen[k.id] = 1; out.push(k); }
    }
    return out;
  }

  // ---- FMEA / risk register (pure) -----------------------------------------
  // A problem is a modes → effects → causes tree; RPN = severity × occurrence ×
  // detection (each 1–10). "Unresolved" RPN skips resolved nodes and is zeroed
  // once the problem is resolved or its linked stage-gate has passed. Scoped to
  // an objective via objectiveId; optional gateId links to a stage-gate.
  var FMEA_SCALES = {
    severity:   ['None','Very minor','Minor','Low','Moderate','Significant','High','Very high','Hazardous','Critical'],
    occurrence: ['Unlikely','Remote','Very low','Low','Moderate','Medium-high','High','Very high','Very high+','Almost certain'],
    detection:  ['Almost certain','Very high','High','Moderately high','Moderate','Low','Very low','Remote','Very remote','Undetectable']
  };
  function calcRpn(s, o, d) { return (parseInt(s, 10) || 1) * (parseInt(o, 10) || 1) * (parseInt(d, 10) || 1); }

  // ---- FMEA evidence -------------------------------------------------------------------------
  // An experiment attached to a failure mode, effect or cause. It carries the same four fields an ETB
  // experiment does (hypothesis, toggle, test, key reads) but lives ON the FMEA node rather than in the
  // experiment tree, so recording evidence against a cause never creates a Gantt bar or a gate
  // dependency. Values are sample -> keyReadId -> number.
  function fmeaNodeExperiments(node) { return (node && Array.isArray(node.experiments)) ? node.experiments : []; }

  // How much of the results grid is filled: samples x key reads.
  function fmeaExpProgress(x) {
    x = x || {};
    var samples = Array.isArray(x.samples) ? x.samples : [];
    var krs = Array.isArray(x.key_reads) ? x.key_reads : [];
    var vals = x.values || {};
    var total = samples.length * krs.length, filled = 0;
    samples.forEach(function (s) {
      var row = vals[s] || {};
      krs.forEach(function (k) {
        var v = row[k.krid];
        if (v !== '' && v != null && isFinite(Number(v))) filled++;
      });
    });
    return { filled: filled, total: total, complete: total > 0 && filled === total };
  }

  // Every experiment on a problem, tagged with the node it hangs off, so the section view can place a
  // chip in the right cell and the rollup can count evidence without walking the tree again.
  function fmeaAllExperiments(problem) {
    var out = [];
    ((problem && problem.modes) || []).forEach(function (m) {
      fmeaNodeExperiments(m).forEach(function (x) { out.push({ x: x, level: 'mode', mid: m.mid }); });
      (m.effects || []).forEach(function (e) {
        fmeaNodeExperiments(e).forEach(function (x) { out.push({ x: x, level: 'effect', mid: m.mid, eid: e.eid }); });
        (e.causes || []).forEach(function (c) {
          fmeaNodeExperiments(c).forEach(function (x) { out.push({ x: x, level: 'cause', mid: m.mid, eid: e.eid, cid: c.cid }); });
        });
      });
    });
    return out;
  }

  // Codes are unique within a problem and stable once assigned, so deleting one never renumbers the
  // others out from under a reader who wrote "see EXP-4" in a note.
  // ---- Multiple logic trees ---------------------------------------------------------------------
  // An objective used to hold exactly one experiment tree. It now holds several INDEPENDENT trees:
  // each owns its own `experiments` map, so an id in one tree is invisible to another and
  // reachability physically cannot cross between them. Schema 1 (a bare tree object) is wrapped as a
  // single tree named "Main" on read, so old documents keep working and are rewritten on next save.
  //
  // Unknown fields are carried through untouched. migrateProblem's field whitelist silently discarded
  // FMEA evidence on every load and cost several sessions to find; this normaliser must never repeat it.
  function etbTreesOf(bag) {
    if (!bag || typeof bag !== 'object') return { trees: [], activeTid: null, schema: 2 };
    if (Array.isArray(bag.trees)) {
      var ts = bag.trees.filter(function (t) { return t && typeof t === 'object'; });
      var active = bag.activeTid && ts.some(function (t) { return t.tid === bag.activeTid; })
        ? bag.activeTid : (ts.length ? ts[0].tid : null);
      return { trees: ts, activeTid: active, schema: 2 };
    }
    // schema 1: the bag IS the tree. Preserve every field; only add the wrapper.
    var one = Object.assign({}, bag);
    if (!one.tid) one.tid = 't_main';
    if (!one.name) one.name = 'Main';
    return { trees: [one], activeTid: one.tid, schema: 1 };
  }
  function etbTreeById(bag, tid) {
    var w = etbTreesOf(bag);
    for (var i = 0; i < w.trees.length; i++) if (w.trees[i].tid === tid) return w.trees[i];
    return null;
  }
  function etbActiveTree(bag) {
    var w = etbTreesOf(bag);
    return etbTreeById(bag, w.activeTid) || w.trees[0] || null;
  }

  // How many experiments still lie ahead of `expId`, shortest and longest path to termination.
  //   - a result whose branch ends in a terminal (FMEA, halt, target achieved) contributes 0
  //   - a result targeting experiment E contributes 1 + depth(E)
  //   - max is the longest such path, min the shortest
  // `unplanned` flags a result with neither a target nor a terminal: it counts as 0, but it means
  // "not thought through yet" rather than "ends here", and the UI should say so.
  // Cycles are possible via repeat_of, so the walk is depth-capped and reports `capped`.
  var ETB_DEPTH_CAP = 8;
  function nextStepRange(tree, expId) {
    var exps = (tree && tree.experiments) || {};
    var capped = false, sawUnplanned = false;
    function walk(id, depth, seen) {
      var e = exps[id];
      if (!e) return { min: 0, max: 0 };
      if (depth >= ETB_DEPTH_CAP || seen[id]) { capped = true; return { min: 0, max: 0 }; }
      var next = {}; next[id] = 1;
      for (var k in seen) if (seen.hasOwnProperty(k)) next[k] = 1;
      var results = e.possible_results || [];
      if (!results.length) return { min: 0, max: 0 };          // nothing planned after this one
      var mins = [], maxs = [];
      for (var i = 0; i < results.length; i++) {
        var r = results[i] || {};
        var targets = (r.next_experiment_ids || []).filter(function (t) { return !!exps[t]; });
        if (!targets.length) {
          // terminal, or an unplanned branch: this path ends here
          if (!r.terminal) sawUnplanned = true;
          mins.push(0); maxs.push(0);
          continue;
        }
        var bMin = null, bMax = 0;
        for (var j = 0; j < targets.length; j++) {
          var sub = walk(targets[j], depth + 1, next);
          var mv = 1 + sub.min, xv = 1 + sub.max;
          if (bMin === null || mv < bMin) bMin = mv;
          if (xv > bMax) bMax = xv;
        }
        mins.push(bMin === null ? 0 : bMin); maxs.push(bMax);
      }
      var mn = mins[0], mx = maxs[0];
      for (var q = 1; q < mins.length; q++) { if (mins[q] < mn) mn = mins[q]; if (maxs[q] > mx) mx = maxs[q]; }
      return { min: mn, max: mx };
    }
    var r0 = walk(expId, 0, {});
    return { min: r0.min, max: r0.max, unplanned: sawUnplanned, capped: capped };
  }

  function fmeaNextExpCode(problem) {
    var used = {};
    fmeaAllExperiments(problem).forEach(function (r) { used[String((r.x && r.x.code) || '')] = 1; });
    var i = 1;
    while (used['EXP-' + i]) i++;
    return 'EXP-' + i;
  }

  function fmeaEvidenceRollup(problem) {
    var all = fmeaAllExperiments(problem), t = { total: all.length, confirmed: 0, refuted: 0, inconclusive: 0, open: 0 };
    all.forEach(function (r) {
      var v = (r.x && r.x.verdict) || '';
      if (v === 'confirmed') t.confirmed++;
      else if (v === 'refuted') t.refuted++;
      else if (v === 'inconclusive') t.inconclusive++;
      else t.open++;
    });
    return t;
  }

  function rpnBand(r) { return r >= 200 ? 'high' : r >= 100 ? 'med' : 'low'; }
  function fmeaScaleLabel(kind, v) { var a = FMEA_SCALES[kind]; if (!a) return ''; return a[(parseInt(v, 10) || 1) - 1] || ''; }
  function worstRpn(prob) {
    var max = 0, modes = (prob && prob.modes) || [];
    for (var i = 0; i < modes.length; i++) { var effs = modes[i].effects || [];
      for (var j = 0; j < effs.length; j++) { var cs = effs[j].causes || [];
        for (var k = 0; k < cs.length; k++) { var r = calcRpn(cs[k].severity, cs[k].occurrence, cs[k].detection); if (r > max) max = r; } } }
    return max;
  }
  function worstUnresolvedRpn(prob, gatePassed) {
    if (gatePassed) return 0;
    if (!prob || prob.status === 'resolved') return 0;
    var max = 0, modes = prob.modes || [];
    for (var i = 0; i < modes.length; i++) { if (modes[i].status === 'resolved') continue; var effs = modes[i].effects || [];
      for (var j = 0; j < effs.length; j++) { if (effs[j].status === 'resolved') continue; var cs = effs[j].causes || [];
        for (var k = 0; k < cs.length; k++) { if (cs[k].status === 'resolved') continue;
          var r = calcRpn(cs[k].severity, cs[k].occurrence, cs[k].detection); if (r > max) max = r; } } }
    return max;
  }
  function fmeaProblemsFor(exec, objectiveId) {
    var out = [], risks = (exec && exec.risks) || [];
    for (var i = 0; i < risks.length; i++) if (risks[i].objectiveId === objectiveId) out.push(risks[i]);
    return out;
  }
  // rollup over a set of problems. gatePassed is a fn(gateId)->bool (defaults to none passed).
  function fmeaRollup(problems, gatePassed) {
    var gp = gatePassed || function () { return false; };
    var out = { total: problems.length, openHigh: 0, openMed: 0, openLow: 0, clear: 0, worst: 0 };
    for (var i = 0; i < problems.length; i++) {
      var u = worstUnresolvedRpn(problems[i], gp(problems[i].gateId));
      if (u > out.worst) out.worst = u;
      if (u >= 200) out.openHigh++; else if (u >= 100) out.openMed++; else if (u > 0) out.openLow++; else out.clear++;
    }
    return out;
  }
  var _fmeaSeq = 0;
  function fmeaId(prefix) { _fmeaSeq++; return (prefix || 'x') + '_' + Date.now().toString(36) + '_' + _fmeaSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function blankCause() { return { cid: fmeaId('c'), cause: '', severity: 1, occurrence: 1, detection: 1, mitigation: '', status: 'open' }; }
  function blankEffect() { return { eid: fmeaId('e'), effect: '', status: 'open', causes: [blankCause()] }; }
  function blankMode() { return { mid: fmeaId('m'), mode: '', status: 'open', effects: [blankEffect()] }; }
  function blankProblem(objectiveId) { return { rid: fmeaId('r'), problem: '', objectiveId: objectiveId || null, gateId: null, status: 'open', knowns: [], modes: [blankMode()] }; }
  // shape-normalize a stored/imported problem (schema-safe; fills missing arrays/fields, preserves ids)
  /* This rebuilds every problem from an explicit field list, which means ANY field not named here is
     silently discarded on load — the doc saves correctly and comes back missing pieces. That cost a
     long hunt when FMEA evidence was added: the write was fine, the read threw it away. Anything
     added to a mode, effect or cause must be carried through here too. */
  function keepExperiments(src, out) {
    if (src && Array.isArray(src.experiments) && src.experiments.length) out.experiments = src.experiments;
    return out;
  }
  function migrateProblem(r) {
    r = r || {};
    return {
      rid: r.rid || r.id || fmeaId('r'),
      problem: r.problem || '',
      objectiveId: (r.objectiveId != null) ? r.objectiveId : null,
      gateId: r.gateId || null,
      status: r.status || 'open',
      knowns: (r.knowns || []).map(function (k) { return (typeof k === 'string') ? { kid: fmeaId('k'), text: k } : { kid: (k && k.kid) || fmeaId('k'), text: (k && k.text) || '' }; }),
      modes: (r.modes || []).map(function (m) { m = m || {};
        return keepExperiments(m, { mid: m.mid || fmeaId('m'), mode: m.mode || '', status: m.status || 'open',
          effects: (m.effects || []).map(function (e) { e = e || {};
            return keepExperiments(e, { eid: e.eid || fmeaId('e'), effect: e.effect || '', status: e.status || 'open',
              causes: (e.causes || []).map(function (c) { c = c || {};
                return keepExperiments(c, { cid: c.cid || fmeaId('c'), cause: c.cause || '',
                  severity: c.severity || 1, occurrence: c.occurrence || 1, detection: c.detection || 1,
                  mitigation: c.mitigation || '', status: c.status || 'open' });
              }) });
          }) });
      })
    };
  }

  // ---- RAID log (December 5, 2026): assumptions, issues and dependencies beside the FMEA's risks -------------
  // Execution's and Sales' Risks tab became the RAID log; the FMEA is its R. Each division document keeps three
  // more lists beside `risks` (additive: a document from before has none):
  //   assumptions[]  { aid, objectiveId, no, text, rides, owner, checkBy, how, status 'check'|'holds'|'wrong',
  //                    decided, decidedBy, outcome, follow { kind 'issue'|'risk'|'none', id, why } }
  //   issues[]       { iid, objectiveId, no, title, detail, priority 'high'|'med'|'low', owner, raised, raisedBy,
  //                    target, status 'open'|'progress'|'resolved', next, blocks [stage-gate or key result ids],
  //                    from { kind 'risk', rid, cid } | { kind 'assumption', aid } | { kind 'dependency', did } | null,
  //                    resolvedOn, resolution }
  //   dependencies[] { did, objectiveId, no, what, src { kind 'gate', id } | { kind 'outside', name, promised },
  //                    neededBy, owner, received, note }
  // and raidSeq { objectiveId: { a, i, d } }, the last number each kind gave out, so a number is never used twice
  // (A1, I1, D1 per objective) even after its item is deleted. Days are day numbers.
  var RAID_LISTS = { a: 'assumptions', i: 'issues', d: 'dependencies' };
  var RAID_IDS = { a: 'aid', i: 'iid', d: 'did' };
  var RAID_MARGIN = 3;   // a dependency expected this many days or fewer before it is needed is at risk
  function raidItems(doc, k, objId) {
    var list = (doc && doc[RAID_LISTS[k]]) || [], out = [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].objectiveId === objId) out.push(list[i]);
    return out;
  }
  function raidFind(doc, k, id) {
    var list = (doc && doc[RAID_LISTS[k]]) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i][RAID_IDS[k]] === id) return list[i];
    return null;
  }
  function raidNextNo(doc, k, objId) {
    var seq = doc && doc.raidSeq && doc.raidSeq[objId];
    var top = (seq && Number(seq[k])) || 0;
    raidItems(doc, k, objId).forEach(function (x) { var n = Number(x.no) || 0; if (n > top) top = n; });
    return top + 1;
  }
  // add an item (changes doc): a new id, the objective and the next number, then the fields as given
  function raidAdd(doc, k, objId, fields) {
    var key = RAID_LISTS[k], no = raidNextNo(doc, k, objId);
    if (!Array.isArray(doc[key])) doc[key] = [];
    if (!doc.raidSeq || typeof doc.raidSeq !== 'object' || Array.isArray(doc.raidSeq)) doc.raidSeq = {};
    var x = {}; x[RAID_IDS[k]] = fmeaId(k); x.objectiveId = objId; x.no = no;
    Object.keys(fields || {}).forEach(function (f) { if (!(f in x)) x[f] = fields[f]; });
    doc[key].push(x);
    var seq = doc.raidSeq[objId];
    if (!seq || typeof seq !== 'object') seq = doc.raidSeq[objId] = {};
    seq[k] = no;
    return x;
  }
  // delete an item (changes doc); true when it was there
  function raidRemove(doc, k, id) {
    var key = RAID_LISTS[k], list = (doc && doc[key]) || [];
    var keep = list.filter(function (x) { return !(x && x[RAID_IDS[k]] === id); });
    if (keep.length === list.length) return false;
    doc[key] = keep;
    return true;
  }
  // an assumption proved wrong is dealt with once its issue or FMEA problem exists, or once someone said why
  // nothing more follows
  function raidFollowed(doc, a) {
    var f = a && a.follow;
    if (!f) return false;
    if (f.kind === 'issue') return !!raidFind(doc, 'i', f.id);
    if (f.kind === 'risk') return ((doc && doc.risks) || []).some(function (p) { return p && p.rid === f.id; });
    return f.kind === 'none' && !!String(f.why || '').trim();
  }
  // what makes an assumption need attention: 'overdue' (still to check after its check-by day) or 'loose'
  // (proved wrong with nothing done about it yet); '' when nothing does
  function raidAssumptionAttention(doc, a, today) {
    var st = (a && a.status) || 'check';
    if (st === 'check') return a.checkBy != null && a.checkBy < today ? 'overdue' : '';
    return st === 'wrong' && !raidFollowed(doc, a) ? 'loose' : '';
  }
  // what makes an issue need attention: 'high' (open, high priority) or 'overdue' (open after its fix-by day)
  function raidIssueAttention(it, today) {
    if (!it || it.status === 'resolved') return '';
    if (it.priority === 'high') return 'high';
    return it.target != null && it.target < today ? 'overdue' : '';
  }
  // where a dependency stands. gate: the stage-gate it waits on (null for someone outside, or a gate deleted since).
  //   { key 'done'|'late'|'risk'|'ok', why, expected, doneOn, days }
  //   why: done 'passed' (its gate) | 'received' (marked received); late 'needed' (its needed-by day went by: days
  //   since) | 'after' (it comes after it is needed: days after); at risk 'gone' (its gate was deleted) | 'overdue'
  //   (its gate is overdue, or the day promised went by: days since) | 'undated' | 'tight' (RAID_MARGIN days to
  //   spare or fewer: days); on track 'spare' (days to spare; null with no needed-by day)
  function raidDepState(dep, gate, today) {
    var src = (dep && dep.src) || {}, need = dep && dep.neededBy != null ? dep.neededBy : null;
    var expected, overdue;
    if (src.kind === 'gate') {
      if (!gate) return { key: 'risk', why: 'gone', expected: null, doneOn: null, days: 0 };
      var st = classifyGate(gate, today);
      if (st === 'passed' || st === 'passed-late') return { key: 'done', why: 'passed', expected: null, doneOn: gate.actualDate, days: 0 };
      expected = gate.plannedDate != null ? gate.plannedDate : null;
      overdue = st === 'overdue';
    } else {
      if (dep.received != null) return { key: 'done', why: 'received', expected: null, doneOn: dep.received, days: 0 };
      expected = src.promised != null ? src.promised : null;
      overdue = expected != null && expected < today;
    }
    var r = function (key, why, days) { return { key: key, why: why, expected: expected, doneOn: null, days: days }; };
    if (need != null && need < today) return r('late', 'needed', today - need);
    if (overdue) return r('risk', 'overdue', today - expected);
    if (expected == null) return r('risk', 'undated', 0);
    if (need == null) return r('ok', 'spare', null);
    if (expected > need) return r('late', 'after', expected - need);
    if (need - expected <= RAID_MARGIN) return r('risk', 'tight', need - expected);
    return r('ok', 'spare', need - expected);
  }

  // ---- exports --------------------------------------------------------------
  /* ---- Milestone pause / deprioritise ---------------------------------------------------------------
     Modelled the way objectives already end: a separate state record rather than a field on the
     milestone. The milestone itself is untouched, so everything that reads one keeps working, and the
     history of pausing survives instead of a field being overwritten and lost.
     'paused' means the date is suspect but the work is still intended; 'deprioritized' means it is not,
     but the record is worth keeping. They behave identically on the chart — the difference is for the
     person reading a review, not for the renderer.
     The LAST matching record wins, so resuming is appending {status:'active'} rather than hunting down
     and deleting the original: the pause stays in the history. */
  var MS_PAUSED = { paused: 1, deprioritized: 1 };
  function milestoneState(milestoneState_, msId){
    var arr = milestoneState_ || [], hit = null;
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i];
      if (r && r.milestoneId === msId) hit = r;
    }
    return hit;
  }
  function milestonePaused(milestoneState_, msId){
    var r = milestoneState(milestoneState_, msId);
    return !!(r && MS_PAUSED[r.status]);
  }
  // every paused milestone id, for a count the UI can show without re-walking the list
  function pausedMilestoneIds(milestoneState_, milestones){
    var out = [];
    (milestones || []).forEach(function (m) {
      if (m && milestonePaused(milestoneState_, m.id)) out.push(m.id);
    });
    return out;
  }
  /* Appending rather than mutating: a resume is a new record, so the pause it supersedes is still on
     file. Callers pass the existing array and get a new one — no in-place edit of shared state. */
  function setMilestoneState(milestoneState_, msId, status, day, note){
    var arr = (milestoneState_ || []).slice();
    arr.push({ milestoneId: msId, status: status, day: (day == null ? null : day),
               note: (note == null ? '' : String(note)) });
    return arr;
  }

  /* ---- Plan versions -------------------------------------------------------------------------------
     A revision snapshots the WHOLE objective plan: its workstreams, its gates with dates, ordering and
     targets, and the KPIs hosted on those gates. Per objective, so a version can honestly claim what the
     committed finish was at the time.
     Versions are READ-ONLY history. There is deliberately no restore: a plan that has moved on cannot be
     rewound without deciding what happens to gates passed since, and guessing that is worse than keeping
     the record and letting someone rebuild deliberately. */
  function planVersionsOf(exec, objId){
    return ((exec && exec.planVersions) || [])
      .filter(function (r) { return r && r.objectiveId === objId; })
      .slice().sort(function (a, b) { return (a.v || 0) - (b.v || 0); });
  }
  function latestPlanVersion(exec, objId){
    var vs = planVersionsOf(exec, objId);
    return vs.length ? vs[vs.length - 1] : null;
  }
  function nextPlanVersionNumber(exec, objId){
    var last = latestPlanVersion(exec, objId);
    return last ? (last.v || 0) + 1 : 1;
  }
  /* The snapshot. Everything the diff needs and nothing derived: a stored forecast would be wrong the
     moment anything else moved. */
  function capturePlanSnapshot(exec, portfolio, objId){
    var sets = ((exec && exec.stageGateSets) || [])
      .filter(function (s) { return s && s.objectiveId === objId; })
      .map(function (s) { var x = { id: s.id, name: s.name || '', order: s.order || 0 }; if (s.orderId) x.orderId = s.orderId; return x; })
      .sort(function (a, b) { return a.order - b.order; });
    var kpis = ((exec && exec.kpis) || []).filter(function (k) { return k && k.hostType === 'stageGate'; });
    var edges = ((exec && exec.stageGateEdges) || []).filter(function (e) { return !!e; });
    var gates = ((exec && exec.stageGates) || [])
      .filter(function (g) { return g && g.objectiveId === objId; })
      .map(function (g, i) {
        /* a target's own fields, and since December 21 its type and link (Plan history tells a changed range, unit or
           type, and a linked target's override, from an unchanged one) */
        var links = kpis.filter(function (k) { return k.hostId === g.id; })
          .map(function (k) {
            var y = { kpiId: k.id, name: k.name || '', direction: k.direction || '',
                      target: (k.target == null ? null : k.target), unit: k.unit || '', type: k.targetType || '' };
            y.linked = k.linkParent != null || (!!k.groupId && !k.isDefiner);   // a member of a group reads its definer's
            if (k.linkParent != null) y.parent = k.linkParent;
            if (k.localName != null && String(k.localName).trim() !== '') y.local = String(k.localName);
            if (k.orderId) y.orderId = k.orderId;
            return y;
          });
        var x = { id: g.id, setId: g.setId || null, name: g.name || '',
                 plannedDate: (g.plannedDate == null ? null : g.plannedDate),
                 actualDate: (g.actualDate == null ? null : g.actualDate),
                 order: (g.order == null ? i : g.order), kpis: links,
                 /* December 21: the rest of a gate's plan, which Revise plan now revises: its intention, gate id,
                    committed date and predecessors (with lag) */
                 intention: g.intention || '', gid: g.gate_id || '',
                 committed: (g.baselineDate == null ? null : g.baselineDate),
                 preds: edges.filter(function (e) { return e.toGate === g.id; })
                   .map(function (e) { return { from: e.fromGate, lag: Number(e.lagDays) || 0 }; })
                   .sort(function (p, q) { return String(p.from).localeCompare(String(q.from)); }) };
        if (g.orderId) x.orderId = g.orderId;   // a gate an order made: Plan history names the order (plan lock, December 8)
        return x;
      })
      .sort(function (a, b) { return a.order - b.order; });
    var obj = ((portfolio && portfolio.objectives) || []).filter(function (o) { return o && o.id === objId; })[0];
    /* the key results and the objective's own fields too (plan lock, December 8): a version records the whole plan, so
       Plan history can say what a key result, a target or the objective's dates were at any version. A KPI keeps its
       own fields (a linked one's inherited target isn't this objective's plan); a step keeps its order, if it follows one. */
    var krKpis = ((exec && exec.kpis) || []).filter(function (k) { return k && k.hostType === 'keyResult'; });
    var krs = ((exec && exec.keyResults) || [])
      .filter(function (r) { return r && r.objectiveId === objId; })
      .map(function (r) {
        return { id: r.id, statement: r.statement || '', type: r.trackingType || 'kpi',
                 kpis: krKpis.filter(function (k) { return k.hostId === r.id; }).map(function (k) {
                   var y = { id: k.id, name: k.name || '', direction: k.direction || '', target: (k.target == null ? null : k.target),
                            unit: k.unit || '', type: k.targetType || '', linked: k.linkParent != null || (!!k.groupId && !k.isDefiner) };
                   if (k.orderId) y.orderId = k.orderId;
                   return y;
                 }),
                 steps: (r.steps || []).filter(function (x) { return !!x; }).map(function (x) {
                   return { id: x.id, name: x.name || '', due: x.due || '', weight: (x.weight == null || x.weight === '' ? null : x.weight), orderId: x.orderId || null };
                 }) };
      });
    return { sets: sets, gates: gates, finishDay: (obj && obj.plannedEnd != null) ? obj.plannedEnd : null, krs: krs,
             obj: obj ? { statement: obj.statement || '', quarter: obj.quarter || '', plannedStart: (obj.plannedStart == null ? null : obj.plannedStart),
                          plannedEnd: (obj.plannedEnd == null ? null : obj.plannedEnd), owners: ownersOf(obj).slice() } : null };
  }
  function gatesById(snap){
    var m = {}; ((snap && snap.gates) || []).forEach(function (g) { m[g.id] = g; }); return m;
  }
  /* a gate's targets as one comparable key: each target by value (a range {lo, hi} too, December 21: it read
     "[object Object]" before, so a changed range never counted), its direction and unit, and its type when the
     snapshot holds it (snapshots from before December 21 don't) */
  function kpiKeyOf(g){
    return (g.kpis || []).map(function (k) {
      return k.kpiId + '@' + JSON.stringify(k.target == null ? null : k.target) + '|' + (k.direction || '') + '|' + (k.unit || '') +
        (k.type != null ? '|' + k.type : '');
    }).sort().join(',');
  }
  /* did a kept gate's targets change? Types compare only when both snapshots record them */
  function sameTargetsOf(o, g){
    var typed = function (x) { return (x.kpis || []).every(function (k) { return k.type != null; }); };
    if (typed(o) && typed(g)) return kpiKeyOf(o) === kpiKeyOf(g);
    var bare = function (x) { return { kpis: (x.kpis || []).map(function (k) { return { kpiId: k.kpiId, target: k.target, direction: k.direction, unit: k.unit }; }) }; };
    return kpiKeyOf(bare(o)) === kpiKeyOf(bare(g));
  }
  /* What changed between two snapshots. A gate counts once, under the most significant thing that
     happened to it: removed > added > moved > retargeted > renamed.
     Workstreams too (November 24), when both snapshots list them: wsAdded and wsRemoved each with the gates that
     came or went with it, wsRenamed, and wsMoved, a gate kept in the plan that changed workstream (also counted
     under its own change above, if it had one). */
  /* December 21: what changed on each gate kept in the plan, in full, for Plan history's Compare and its chips:
     every target (added, removed, changed: its value, direction, unit, type or a linked target's override and link;
     unlinked; renamed), the committed date, predecessors and their lag, the intention and the gate id. Types, links,
     and the gate's other fields count only when both snapshots record them (snapshots from before December 21
     don't). Gates with none of these changes are left out; a moved or renamed gate is diffPlanSnapshots'. */
  function diffGateDetails(from, to){
    var a = gatesById(from), b = gatesById(to), out = [];
    var has = function (x, f) { return !!x && Object.prototype.hasOwnProperty.call(x, f); };
    var nameOf = function (k) { return (k && (k.local || k.name)) || ''; };
    /* the name a target compares by: its local name only when both snapshots can hold one */
    var cmpName = function (k, full) { return (k && ((full && k.local) || k.name)) || ''; };
    /* what a target asks for; with full (both snapshots record types and links) its type and what it links to too */
    var ask = function (k, full) {
      return JSON.stringify([k.target == null ? null : k.target, k.direction || '', k.unit || '',
        full ? (k.type || '') : '', full ? (k.linked ? 'L' + (k.parent == null ? '' : String(k.parent)) : '-') : '']);
    };
    ((to && to.gates) || []).forEach(function (g) {
      var o = a[g.id];
      if (!o) return;
      var d = { id: g.id, name: g.name || '', targets: [], committed: null, preds: null, intention: null, gid: null };
      var was = {}; (o.kpis || []).forEach(function (k) { was[k.kpiId] = k; });
      var now = {}; (g.kpis || []).forEach(function (k) { now[k.kpiId] = k; });
      (g.kpis || []).forEach(function (k) {
        var p = was[k.kpiId];
        if (!p) { d.targets.push({ kpiId: k.kpiId, name: nameOf(k), kind: 'added', to: k }); return; }
        var full = has(p, 'type') && has(k, 'type');
        if (full && p.linked && !k.linked) d.targets.push({ kpiId: k.kpiId, name: nameOf(k) || nameOf(p), kind: 'unlinked', from: p, to: k });
        else if (ask(p, full) !== ask(k, full)) d.targets.push({ kpiId: k.kpiId, name: nameOf(k) || nameOf(p), kind: 'changed', from: p, to: k });
        else if (cmpName(p, full) !== cmpName(k, full)) d.targets.push({ kpiId: k.kpiId, name: nameOf(k), kind: 'renamed', from: p, to: k });
      });
      (o.kpis || []).forEach(function (k) { if (!now[k.kpiId]) d.targets.push({ kpiId: k.kpiId, name: nameOf(k), kind: 'removed', from: k }); });
      if (has(o, 'committed') && has(g, 'committed') && (o.committed == null ? null : o.committed) !== (g.committed == null ? null : g.committed)) {
        d.committed = { from: o.committed == null ? null : o.committed, to: g.committed == null ? null : g.committed };
      }
      if (has(o, 'preds') && has(g, 'preds')) {
        var pa = {}, pb = {};
        (o.preds || []).forEach(function (e) { pa[e.from] = Number(e.lag) || 0; });
        (g.preds || []).forEach(function (e) { pb[e.from] = Number(e.lag) || 0; });
        var added = Object.keys(pb).filter(function (f) { return !has(pa, f); }).map(function (f) { return { from: f, lag: pb[f] }; });
        var removed = Object.keys(pa).filter(function (f) { return !has(pb, f); }).map(function (f) { return { from: f, lag: pa[f] }; });
        var lag = Object.keys(pb).filter(function (f) { return has(pa, f) && pa[f] !== pb[f]; }).map(function (f) { return { from: f, lagFrom: pa[f], lagTo: pb[f] }; });
        if (added.length || removed.length || lag.length) d.preds = { added: added, removed: removed, lag: lag };
      }
      if (has(o, 'intention') && has(g, 'intention') && (o.intention || '') !== (g.intention || '')) d.intention = { from: o.intention || '', to: g.intention || '' };
      if (has(o, 'gid') && has(g, 'gid') && (o.gid || '') !== (g.gid || '')) d.gid = { from: o.gid || '', to: g.gid || '' };
      if (d.targets.length || d.committed || d.preds || d.intention || d.gid) out.push(d);
    });
    return out;
  }
  function diffPlanSnapshots(from, to){
    var a = gatesById(from), b = gatesById(to);
    var out = { added: [], removed: [], moved: [], retargeted: [], renamed: [], reordered: false,
                finishChanged: false, fromFinish: (from && from.finishDay), toFinish: (to && to.finishDay),
                wsAdded: [], wsRemoved: [], wsRenamed: [], wsMoved: [] };
    if (from && to && Array.isArray(from.sets) && Array.isArray(to.sets)) {
      var sa = {}, sb = {};
      from.sets.forEach(function (s) { if (s) sa[s.id] = s; });
      to.sets.forEach(function (s) { if (s) sb[s.id] = s; });
      from.sets.forEach(function (s) {
        if (s && !sb[s.id]) out.wsRemoved.push({ id: s.id, name: s.name || '',
          gates: (from.gates || []).filter(function (g) { return g && g.setId === s.id && !b[g.id]; }) });
      });
      to.sets.forEach(function (s) {
        if (!s) return;
        if (!sa[s.id]) {
          out.wsAdded.push({ id: s.id, name: s.name || '',
            gates: (to.gates || []).filter(function (g) { return g && g.setId === s.id && !a[g.id]; }) });
          return;
        }
        if ((sa[s.id].name || '') !== (s.name || '')) out.wsRenamed.push({ id: s.id, from: sa[s.id].name || '', to: s.name || '' });
      });
      Object.keys(b).forEach(function (id) {
        var g = b[id], o = a[id];
        if (o && o.setId != null && g.setId != null && o.setId !== g.setId) {
          out.wsMoved.push({ id: id, name: g.name, from: o.setId, to: g.setId,
                             fromName: sa[o.setId] ? (sa[o.setId].name || '') : '', toName: sb[g.setId] ? (sb[g.setId].name || '') : '' });
        }
      });
    }
    Object.keys(a).forEach(function (id) { if (!b[id]) out.removed.push(a[id]); });
    Object.keys(b).forEach(function (id) {
      var g = b[id], o = a[id];
      if (!o) { out.added.push(g); return; }
      if ((o.plannedDate || null) !== (g.plannedDate || null)) {
        out.moved.push({ id: id, name: g.name, from: o.plannedDate, to: g.plannedDate,
                         deltaDays: (o.plannedDate != null && g.plannedDate != null) ? (g.plannedDate - o.plannedDate) : null });
        return;
      }
      if (!sameTargetsOf(o, g)) { out.retargeted.push({ id: id, name: g.name }); return; }
      if ((o.name || '') !== (g.name || '')) out.renamed.push({ id: id, from: o.name, to: g.name });
    });
    var ao = ((from && from.gates) || []).map(function (g) { return g.id; }).filter(function (id) { return !!b[id]; });
    var bo = ((to && to.gates) || []).map(function (g) { return g.id; }).filter(function (id) { return !!a[id]; });
    out.reordered = ao.join(',') !== bo.join(',');
    out.finishChanged = (from && to) ? ((from.finishDay || null) !== (to.finishDay || null)) : false;
    return out;
  }
  /* Per-gate mark for the table: which version last touched this gate, and how. Walks forward so the
     LAST change wins — a gate moved in v2 and again in v3 reads v3. */
  function gateVersionMarks(exec, objId){
    var vs = planVersionsOf(exec, objId), marks = {};
    for (var i = 1; i < vs.length; i++) {
      var d = diffPlanSnapshots(vs[i - 1].snapshot, vs[i].snapshot), v = vs[i].v;
      d.added.forEach(function (g) { marks[g.id] = { v: v, kind: 'added' }; });
      d.moved.forEach(function (m) { marks[m.id] = { v: v, kind: 'moved', deltaDays: m.deltaDays }; });
      d.retargeted.forEach(function (m) { marks[m.id] = { v: v, kind: 'retargeted' }; });
      d.renamed.forEach(function (m) { marks[m.id] = { v: v, kind: 'renamed' }; });
    }
    return marks;
  }
  // a one-line summary per version, for the history list
  function planVersionSummary(exec, objId, v){
    var vs = planVersionsOf(exec, objId);
    for (var i = 0; i < vs.length; i++) {
      if (vs[i].v !== v) continue;
      if (i === 0) return { v: v, first: true, counts: {} };
      var d = diffPlanSnapshots(vs[i - 1].snapshot, vs[i].snapshot);
      return { v: v, first: false, counts: {
        added: d.added.length, removed: d.removed.length, moved: d.moved.length,
        retargeted: d.retargeted.length, renamed: d.renamed.length,
        wsAdded: d.wsAdded.length, wsRemoved: d.wsRemoved.length, wsRenamed: d.wsRenamed.length, wsMoved: d.wsMoved.length },
        reordered: d.reordered, finishChanged: d.finishChanged };
    }
    return null;
  }

  /* ---- a closed objective's final score (December 21; D-3, D-9) ----
     Ending an objective records its score in its objectiveState record, beside the outcome, the day and the note:
       score, raw      the objective's score, and without the partial check-in discount (null: it had none)
       krs             { krId: [score, raw] }, each key result's
       scoredDay       the day they were recorded; a record without it was written before final scores were kept
     From then on every score of the objective and its key results is the recorded one, in every rollup, so an order that
     ships or a KPI linked from elsewhere can't move a closed quarter's results. Reopening drops the record. */
  function finalOf(objId, execDocs) {
    if (!objId || !execDocs || typeof execDocs !== 'object') return null;
    var bg = bagOf(execDocs), idx = bg && bg.finals;
    if (!idx) {
      idx = {};
      for (var dv in execDocs) { if (!execDocs.hasOwnProperty(dv) || dv === PORTFOLIO_KEY) continue;
        var st = (execDocs[dv] && execDocs[dv].objectiveState) || [];
        for (var i = 0; i < st.length; i++) { var r = st[i]; if (isEnd(r) && r.scoredDay != null) idx[r.objectiveId] = r; }
      }
      if (bg) bg.finals = idx;
    }
    return Object.prototype.hasOwnProperty.call(idx, objId) ? idx[objId] : null;
  }
  function finalPart(pair, raw) {
    var a = pair ? pair[0] : null, b = pair ? pair[1] : null, v = raw && b != null ? b : a;
    return v == null || !isFinite(v) ? null : Number(v);
  }
  /* what ending the objective records, from its scores as they stand */
  function finalScore(objId, execDocs, day) {
    var out = { score: objectiveScore(objId, execDocs), raw: objectiveScore(objId, execDocs, true), krs: {}, scoredDay: day };
    krsForObjective(objId, execDocs).forEach(function (k) { out.krs[k.id] = [keyResultScore(k.id, execDocs), keyResultScore(k.id, execDocs, true)]; });
    return out;
  }
  /* the objectives a division's document has closed: { objectiveId: its end record } */
  function closedIn(doc) {
    var out = {};
    ((doc && doc.objectiveState) || []).forEach(function (r) { if (isEnd(r)) out[r.objectiveId] = r; });
    return out;
  }
  /* everything a division's document holds for one objective, its end record left out: what reading "read-only" covers
     (moveObjectivePayload's reach, December 21) */
  function objectiveData(doc, objId) {
    doc = doc || {};
    var out = {}, mine = function (x) { return !!x && x.objectiveId === objId; };
    ['keyResults', 'kpis', 'stageGates', 'tasks', 'boards', 'risks', 'catchupPlans', 'stageGateSets', 'assumptions', 'issues', 'dependencies', 'planVersions'].forEach(function (k) { out[k] = (doc[k] || []).filter(mine); });
    var kp = {}, sg = {};
    out.kpis.forEach(function (k) { kp[k.id] = 1; }); out.stageGates.forEach(function (g) { sg[g.id] = 1; });
    out.kpiUpdates = (doc.kpiUpdates || []).filter(function (u) { return u && kp[u.kpiId]; });
    out.stageGateEdges = (doc.stageGateEdges || []).filter(function (e) { return e && (sg[e.fromGate] || sg[e.toGate]); });
    ['gateMode', 'etbTrees', 'raidSeq'].forEach(function (k) { out[k] = doc[k] && Object.prototype.hasOwnProperty.call(doc[k], objId) ? doc[k][objId] : null; });
    out.chainGatesByDate = {};
    Object.keys(doc.chainGatesByDate || {}).forEach(function (g) { if (sg[g]) out.chainGatesByDate[g] = doc.chainGatesByDate[g]; });
    return out;
  }
  /* doc with one objective's records as another copy has them, in their places among the rest (changes doc) */
  function withObjectiveData(doc, from, objId) {
    var was = objectiveData(doc, objId), is = objectiveData(from, objId);
    Object.keys(is).forEach(function (k) {
      if (Array.isArray(is[k])) {
        var cur = doc[k] || [], mine = was[k], at = -1, out = [];
        cur.forEach(function (x) { if (mine.indexOf(x) >= 0) { if (at < 0) at = out.length; } else out.push(x); });
        Array.prototype.splice.apply(out, [at < 0 ? out.length : at, 0].concat(JSON.parse(JSON.stringify(is[k]))));
        if (doc[k] || is[k].length) doc[k] = out;
        return;
      }
      if (k === 'chainGatesByDate') {
        if (!doc[k] && !Object.keys(is[k]).length) return;
        doc[k] = doc[k] || {};
        Object.keys(was[k]).forEach(function (g) { delete doc[k][g]; });
        Object.keys(is[k]).forEach(function (g) { doc[k][g] = is[k][g]; });
        return;
      }
      if (is[k] == null) { if (doc[k]) delete doc[k][objId]; return; }
      doc[k] = doc[k] || {};
      doc[k][objId] = JSON.parse(JSON.stringify(is[k]));
    });
    return doc;
  }
  function objectiveEndState(objectiveState, objId){
    var arr = objectiveState || [];
    for (var i=0;i<arr.length;i++){ var r=arr[i]; if(isEnd(r) && r.objectiveId===objId) return r; }
    return null;
  }
  /* An objective's latest plan revision: Execution's newest plan version (v2 and up; v1 is the plan as first
     committed, written with the first revision) or Sales' revised plan (re-committed gates), whichever was
     committed later. -> { day, v (Execution's version number, else null), kind: 'version' | 'recommit' }, or
     null when the plan was never revised. A revision takes in every delay known that day (cascade). */
  function planRevision(exec, objId){
    /* only a version that re-plans the stage-gates moves the schedule's baseline (plan lock, December 8): a Locked, Key
       results, Objective or From orders version doesn't take in the delays known that day. Versions from before the
       lock have no kind and are stage-gate revisions. */
    var sched = planVersionsOf(exec, objId).filter(function (r) { return !r.kind || r.kind === 'gates' || r.kind === 'replan'; });
    var best = null, last = sched.length ? sched[sched.length - 1] : null;
    if (last && (last.v || 0) >= 2 && last.committedDay != null && isFinite(last.committedDay)) best = { day: Number(last.committedDay), v: last.v, kind: 'version' };
    var cu = activeCatchupPlan(exec && exec.catchupPlans, objId);
    if (cu && cu.enactedDay != null && isFinite(cu.enactedDay) && (!best || Number(cu.enactedDay) > best.day)) best = { day: Number(cu.enactedDay), v: null, kind: 'recommit' };
    return best;
  }
  function planRevisionDay(exec, objId){ var r = planRevision(exec, objId); return r ? r.day : null; }
  function activeCatchupPlan(catchupPlans, objId){
    var plans=(catchupPlans||[]).filter(function(p){return p&&p.objectiveId===objId;});
    if(!plans.length) return null;
    return plans.reduce(function(a,b){ return (b.enactedDay||0)>=(a.enactedDay||0)?b:a; });
  }
  function catchupEntry(catchupPlans, objId, gateId){
    var p=activeCatchupPlan(catchupPlans, objId); if(!p) return null;
    var gs=p.gates||[]; for(var i=0;i<gs.length;i++) if(gs[i].gateId===gateId) return gs[i];
    return null;
  }
  /* ---- closing a quarter (December 22; claude/quarter-close-small-screens.md, C-1 B, C-2 A, C-3 B) ----
     An objective still open when its quarter ends is achieved, abandoned, or continued in the current quarter. Continued,
     it closes with its score as the other two do, and a new objective in the current quarter takes what is left of it:
       - the key results picked, with their KPIs, readings and steps
       - its stage-gates not passed yet, with their targets, and the workstreams they are in
       - its open orders, each whole (its gates, tile and targets), and the way they are tracked
       - its Kanban boards, with the tiles not finished
       - the RAID log's open entries, and the logic trees that haven't ended
     What is finished stays with the quarter it was finished in.
     What goes on keeps its id and becomes the new objective's, so everything that points at it follows the work: a KPI
     linked to one of its KPIs, a product's specification that reads it, a dependency on one of its gates, an order's
     tracking, in any document. The objective that closes keeps a copy of each as it stood, in the same place, under the
     same id with its quarter after it (KR-FC-2026Q4-01-1~2026Q4). A copied KPI keeps the value and the target it had
     (kpi.final), so nothing that happens later changes what the closed page shows.
       objectiveState: { objectiveId, status: 'continued', to: the new objective's id, quarter: the one closed, endedDay,
                         note, by, score, raw, krs, scoredDay, orders: the ids of those handed over,
                         was: what takeBackObjective needs to put it back }
       portfolio: the new objective's `continues` names the old one, the old one's `continuedIn` the new one */
  var END_WORD = { achieved: 'Achieved', abandoned: 'Abandoned', continued: 'Continued' };
  function isEnd(r) { return !!r && Object.prototype.hasOwnProperty.call(END_WORD, r.status); }
  function endWord(r) { return isEnd(r) ? END_WORD[r.status] : ''; }
  function copyIdOf(id, quarter) { return id + '~' + quarter; }
  function isCopyId(id) { return typeof id === 'string' && /~\d{4}Q[1-4]$/.test(id); }
  function liveIdOf(id) { return isCopyId(id) ? id.slice(0, id.lastIndexOf('~')) : id; }
  function quarterIndex(q) { var m = /^(\d{4})Q([1-4])$/.exec(q || ''); return m ? +m[1] * 4 + (+m[2]) - 1 : null; }
  /* the id of the objective that continues another: in the new quarter, with where it began. OBJ-FC-2026Q4-01 goes on as
     OBJ-FC-2027Q1-C26Q4-01, and that one as OBJ-FC-2027Q2-C26Q4-01. It follows from the old id alone, so two people who
     continue the same one at the same moment name the same objective, and one somebody adds meanwhile never has its name */
  function continuedId(id, quarter) {
    var m = /^(.*-)(\d{4}Q[1-4])-(.+)$/.exec(id);
    if (m) return m[1] + quarter + '-' + (/^C\d\dQ[1-4]-/.test(m[3]) ? m[3] : 'C' + m[2].slice(2) + '-' + m[3]);
    return id.replace(/-C\d{4}Q[1-4]$/, '') + '-C' + quarter;
  }
  /* a KPI as it stood: its own name, unit, direction and target, and the value it had, whatever that came from */
  function finalKpi(k, em, day) {
    var all = allKpis(em), dfn = definerOf(k, all), e = effectiveValueEntry(k, all, em), y = JSON.parse(JSON.stringify(k));
    var s = sampleOfEntry(k, all, em, e), lk = linkOf(k, all), t = effectiveTarget(k, all);
    y.name = kpiName(k, all); y.direction = kpiDirection(k, all); y.unit = kpiUnit(k, all);
    ['targetType', 'statistic', 'readCount', 'threshold', 'rangeSpec'].forEach(function (f) { if (dfn[f] !== undefined) y[f] = JSON.parse(JSON.stringify(dfn[f])); });
    y.target = t == null ? null : JSON.parse(JSON.stringify(t));
    y.final = { value: e && e.value != null ? e.value : null, day: day, sample: { statistical: s.statistical, expected: s.expected, n: s.n, factor: s.factor, partial: s.partial } };
    var of = k.pull ? (PULL_ORDER_EACH[k.pull.each] ? 'orders' : 'work') : e && !e.own ? 'link' : '';
    if (of) y.final.of = of;
    y.linkParent = null;
    ['linkType', 'linkPriority', 'groupId', 'isDefiner', 'localName', 'pull', 'sources', 'readsFrom', 'orderId', 'orderReqId', 'orderPart'].forEach(function (f) { delete y[f]; });
    if (lk.parent != null) y.final.linked = lk.parent;
    return y;
  }
  /* the KPIs of an objective that closes keep the value they had, when it came from anywhere but their own readings: from
     orders or other work, or from a KPI linked to them. It counts while the objective is closed (effectiveValueEntry);
     reopened, they read again. but: { id: 1 }, those left alone. Changes doc */
  function stampFinals(doc, objId, em, day, but) {
    var all = allKpis(em);
    (doc.kpis || []).forEach(function (k) {
      if (!k || k.objectiveId !== objId || isCopyId(k.id) || (but && but[k.id])) return;
      var e = effectiveValueEntry(k, all, em);
      if (!k.pull && !(e && !e.own)) return;
      var s = sampleOfEntry(k, all, em, e);
      k.final = { value: e && e.value != null ? e.value : null, day: day, sample: { statistical: s.statistical, expected: s.expected, n: s.n, factor: s.factor, partial: s.partial } };
    });
  }
  function clearFinals(doc, objId) { (doc.kpis || []).forEach(function (k) { if (k && k.objectiveId === objId && k.final && !isCopyId(k.id)) delete k.final; }); }
  /* is an order still open for the side of it an objective has: delivering it, until every step of technical's is done;
     taking it, until every step is */
  function orderOpenFor(o, side) {
    if (!o || o.cancelled || typeof o !== 'object') return false;
    var list = (o.steps || []).filter(function (s) { return s && (side === 'takes' || s.team === 'tech'); });
    if (!list.length) return side === 'takes' ? true : ordCompleteOn(o) == null;
    return list.some(function (s) { return !ordStepDone(o, s); });
  }
  function tileFinished(b, t) { var cols = (b && b.columns) || [], last = cols.length ? cols[cols.length - 1].id : null; return !tileInBacklog(t) && last != null && t.col === last; }
  /* what goes on from an objective and what stays, by its records (nothing is changed): the lists the sheet shows and
     continueObjective moves. krIds: the key results picked */
  function carryOf(P, doc, orders, objId, krIds, em, day) {
    doc = doc || {};
    var mine = function (x) { return !!x && x.objectiveId === objId; }, out = { stays: {} }, pick = {}, od = (orders && orders.orders) || {}, ords = {};
    (krIds || []).forEach(function (id) { pick[id] = 1; });
    out.krs = (doc.keyResults || []).filter(function (k) { return mine(k) && pick[k.id]; });
    out.delivers = []; out.takes = []; out.stays.orders = 0;
    Object.keys(od).forEach(function (id) {
      var o = od[id];
      if (!o || typeof o !== 'object') return;
      var dl = o.deliveringObjectiveId === objId, tk = o.salesObjectiveId === objId;
      if (dl && orderOpenFor(o, 'delivers')) { out.delivers.push(o); ords[o.id || id] = 1; }
      if (tk && orderOpenFor(o, 'takes')) { out.takes.push(o); ords[o.id || id] = 1; }
      if ((dl && !orderOpenFor(o, 'delivers') && !o.cancelled) || (tk && !orderOpenFor(o, 'takes') && !o.cancelled)) out.stays.orders++;
    });
    /* an order's own records go with it, passed or not; anyone else's when they aren't finished */
    var known = function (x) { return x.orderId != null && Object.prototype.hasOwnProperty.call(od, x.orderId); };
    out.gates = (doc.stageGates || []).filter(function (g) { return mine(g) && (known(g) ? ords[g.orderId] : g.actualDate == null); });
    out.stays.gates = (doc.stageGates || []).filter(mine).length - out.gates.length;
    var gone = {}, held = {};
    out.gates.forEach(function (g) { gone[g.setId] = 1; });
    (doc.stageGates || []).forEach(function (g) { if (mine(g)) held[g.setId] = 1; });
    out.sets = (doc.stageGateSets || []).filter(function (s) { return mine(s) && (gone[s.id] || (known(s) ? ords[s.orderId] : !held[s.id])); });
    var kr = {}, gt = {};
    out.krs.forEach(function (k) { kr[k.id] = 1; }); out.gates.forEach(function (g) { gt[g.id] = 1; });
    out.kpis = (doc.kpis || []).filter(function (k) { return mine(k) && ((k.hostType === 'keyResult' && kr[k.hostId]) || (k.hostType === 'stageGate' && gt[k.hostId])); });
    out.boards = (doc.boards || []).filter(mine).map(function (b) {
      return { board: b, tiles: (b.tiles || []).filter(function (t) { return !!t && (known(t) ? ords[t.orderId] : !tileFinished(b, t)); }) };
    });
    out.tiles = out.boards.reduce(function (n, b) { return n + b.tiles.length; }, 0);
    out.stays.tiles = out.boards.reduce(function (n, b) { return n + (b.board.tiles || []).length - b.tiles.length; }, 0);
    /* the RAID log: what is still open. A risk is closed when it's resolved or its gate has passed */
    var gateById = {};
    for (var dv in em || {}) if (em.hasOwnProperty(dv) && dv !== PORTFOLIO_KEY) ((em[dv] && em[dv].stageGates) || []).forEach(function (g) { if (g) gateById[g.id] = g; });
    (doc.stageGates || []).forEach(function (g) { if (g) gateById[g.id] = g; });
    out.risks = (doc.risks || []).filter(function (r) { return mine(r) && r.status !== 'resolved' && !(r.gateId && gateById[r.gateId] && gateById[r.gateId].actualDate != null); });
    out.assumptions = (doc.assumptions || []).filter(function (a) { return mine(a) && ((a.status || 'check') === 'check' || raidAssumptionAttention(doc, a, 0) === 'loose'); });
    out.issues = (doc.issues || []).filter(function (x) { return mine(x) && x.status !== 'resolved'; });
    out.dependencies = (doc.dependencies || []).filter(function (d) { return mine(d) && raidDepState(d, d.src && d.src.kind === 'gate' ? gateById[d.src.id] || null : null, day || 0).key !== 'done'; });
    out.raid = out.risks.length + out.assumptions.length + out.issues.length + out.dependencies.length;
    out.stays.raid = ['risks', 'assumptions', 'issues', 'dependencies'].reduce(function (n, l) { return n + (doc[l] || []).filter(mine).length; }, 0) - out.raid;
    var bag = (doc.etbTrees || {})[objId], trees = bag ? etbTreesOf(bag).trees : [];
    out.trees = trees.filter(function (t) { return Object.keys(t.experiments || {}).length > 0 && !pullTreeEnd(t); });
    out.stays.trees = trees.filter(function (t) { return Object.keys(t.experiments || {}).length > 0; }).length - out.trees.length;
    return out;
  }
  /* by how many days its dates move: as far as its planned end does, which is 13 weeks for each quarter between it and the
     current one unless another end is given. One already planned into the current quarter or later keeps its dates.
     -> { from, end, shift } */
  function carryDates(o, quarter, end) {
    var qr = quarterRange(o && o.quarter);
    if (!qr || quarterIndex(quarter) == null) return null;
    var was = o.plannedEnd != null ? o.plannedEnd : pullDayOfIso(qr.end);
    var to = end != null ? end : was + 91 * Math.max(0, quarterIndex(quarter) - quarterIndex(pullQuarterOf(pullIsoOfDay(was))));
    return { from: was, end: to, shift: to - was };
  }
  /* the dated work that moves by that many days: gates that follow no order, and a key result's unfinished steps that
     follow none: [{ kind: 'gate' | 'step', id, krId, name, day }] by date */
  function carryDated(c) {
    var out = [];
    c.gates.forEach(function (g) { if (g.actualDate == null && !g.orderId && g.plannedDate != null) out.push({ kind: 'gate', id: g.id, name: g.name || g.id, day: g.plannedDate }); });
    c.krs.forEach(function (k) {
      if (k.trackingType !== 'milestone') return;
      (k.steps || []).forEach(function (s) { var d = s && s.due && !s.orderId && (Number(s.completion) || 0) < 100 ? pullDayOfIso(s.due) : null; if (d != null) out.push({ kind: 'step', id: s.id, krId: k.id, name: s.name || s.id, day: d }); });
    });
    return out.sort(function (a, b) { return a.day - b.day; });
  }
  /* a KPI that pulls its readings goes on counting from the quarter it began in (scope.since: "this quarter" reads since
     Q4 2026), the orders its objective took or delivered in it among them (pullOrderKeeps) */
  function carryPull(k, from) {
    var sc = k.pull && k.pull.scope;
    if (!sc || typeof sc !== 'object') return;
    if (sc.quarter === 'next') sc.quarter = pullNextQuarter(from);   // the quarter it meant
    else if (sc.quarter === from) sc.quarter = 'current';
    if (!sc.since) sc.since = from;
  }
  /* continueObjective(P, doc, orders, objId, opt) changes the portfolio, the division's document and the Orders document
     (null when the page has none) and returns { id: the new objective's id, rec: the end record, carry }, or null.
       opt: { quarter: the current one, krIds, end: its planned end (a day; carryDates' when null), endedDay, day: today,
              note, by, at: now (ms), em: the engine's map of the documents, read before anything changes } */
  function continueObjective(P, doc, orders, objId, opt) {
    var objs = (P && P.objectives) || [], o = null, i;
    for (i = 0; i < objs.length; i++) if (objs[i] && objs[i].id === objId) o = objs[i];
    if (!o || !doc || !o.quarter || quarterIndex(opt.quarter) == null || !(quarterIndex(opt.quarter) > quarterIndex(o.quarter)) || objectiveEndState(doc.objectiveState, objId)) return null;
    var q = o.quarter, em = opt.em, dt = carryDates(o, opt.quarter, opt.end), start = pullDayOfIso(quarterRange(opt.quarter).start);
    /* continued before, but only the plan was saved: the plan is as it was before that, and this one counts */
    if (o.continuedIn) objs.forEach(function (x) { if (x && x.id === o.continuedIn && x.continues === objId) planBack(P, o, x, null); });
    var id = continuedId(objId, opt.quarter);
    if (objs.some(function (x) { return x && x.id === id; })) { for (i = 2; objs.some(function (x) { return x && x.id === id + '.' + i; }); i++) { /* the next free one */ } id += '.' + i; }
    var fin = finalScore(objId, em, opt.day), c = carryOf(P, doc, orders, objId, opt.krIds, em, opt.day), was = { gates: {}, steps: {}, pulls: {}, tiles: {} };
    /* ---- the copies' ids, and what each KPI and each step that follows an order stood at, before anything changes */
    var ids = {}, kpiCopy = {}, live = {};
    [[c.krs, 'id'], [c.kpis, 'id'], [c.gates, 'id'], [c.sets, 'id'], [c.risks, 'rid'], [c.assumptions, 'aid'], [c.issues, 'iid'], [c.dependencies, 'did'], [c.boards.map(function (b) { return b.board; }), 'id']]
      .forEach(function (l) { l[0].forEach(function (x) { ids[x[l[1]]] = copyIdOf(x[l[1]], q); }); });
    c.kpis.forEach(function (k) { kpiCopy[k.id] = finalKpi(k, em, opt.day); });
    stampFinals(doc, objId, em, opt.day, kpiCopy);
    c.krs.forEach(function (k) { live[k.id] = k.trackingType === 'milestone' ? milestoneLiveSteps(k, em) : null; });
    /* a copy: the records it names are the closed objective's copies too. A board's columns are named board/column */
    var remap = function (v) {
      if (typeof v === 'string') {
        if (Object.prototype.hasOwnProperty.call(ids, v)) return ids[v];
        var at = v.indexOf('/');
        return at > 0 && Object.prototype.hasOwnProperty.call(ids, v.slice(0, at)) ? ids[v.slice(0, at)] + v.slice(at) : v;
      }
      if (Array.isArray(v)) return v.map(remap);
      if (v && typeof v === 'object') { var y = {}; Object.keys(v).forEach(function (f) { y[remap(f)] = remap(v[f]); }); return y; }
      return v;
    };
    /* what goes on names the new objective where it named the old one (a logic tree's project, a KPI's 'objective:tree') */
    var rename = function (v) {
      if (typeof v === 'string') return v === objId ? id : v.indexOf(objId + ':') === 0 ? id + v.slice(objId.length) : v;
      if (Array.isArray(v)) return v.map(rename);
      if (v && typeof v === 'object') { Object.keys(v).forEach(function (f) { v[f] = rename(v[f]); }); }
      return v;
    };
    var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
    /* each record that goes on becomes the new objective's; its copy goes in just before it, in the closed one's order */
    var move = function (name, recs, copyOf, fix) {
      if (!recs.length) return;
      var out = [];
      doc[name].forEach(function (x) {
        if (recs.indexOf(x) >= 0) { out.push(copyOf ? copyOf(x) : remap(clone(x))); if (fix) fix(x); x.objectiveId = id; }
        out.push(x);
      });
      doc[name] = out;
    };
    /* ---- key results, their KPIs and readings */
    move('keyResults', c.krs, function (k) {
      var y = remap(clone(k));
      if (live[k.id]) y.steps = live[k.id].map(function (s) { var z = clone(s); delete z.orderId; delete z.orderAt; return z; });
      return y;
    });
    move('kpis', c.kpis, function (k) { return remap(kpiCopy[k.id]); }, function (k) { if (k.pull) { was.pulls[k.id] = clone(k.pull.scope || {}); carryPull(k, q); rename(k.pull); } });
    var ups = [];
    (doc.kpiUpdates || []).forEach(function (u) { if (u && kpiCopy[u.kpiId]) { var y = clone(u); if (y.id != null) y.id = copyIdOf(y.id, q); y.kpiId = ids[u.kpiId]; ups.push(y); } ups.push(u); });
    doc.kpiUpdates = ups;
    /* ---- workstreams and stage-gates: the gates that stay are in the closed objective's copy of their workstream */
    var bare = function (x) { var y = remap(clone(x)); ['orderId', 'orderStepId', 'orderPasses', 'orderTargets', 'orderStepSet', 'orderShared', 'orderStages'].forEach(function (f) { delete y[f]; }); return y; };
    move('stageGateSets', c.sets, bare);
    (doc.stageGates || []).forEach(function (g) { if (g && g.objectiveId === objId && c.gates.indexOf(g) < 0 && ids[g.setId]) g.setId = ids[g.setId]; });
    move('stageGates', c.gates, bare);
    var edges = [];
    (doc.stageGateEdges || []).forEach(function (e) {
      edges.push(e);
      if (!e || !(ids[e.fromGate] || ids[e.toGate])) return;
      var own = function (g) { return ids[g] || (doc.stageGates.some(function (x) { return x && x.id === g && x.objectiveId === objId; }) ? g : null); };
      var a = own(e.fromGate), z = own(e.toGate);
      if (a && z) { var y = clone(e); y.fromGate = a; y.toGate = z; if (y.id != null) y.id = copyIdOf(y.id, q); edges.push(y); }
    });
    doc.stageGateEdges = edges;
    /* ---- the Kanban: the closed objective keeps the whole board as it stood; the new one's has what isn't finished */
    c.boards.forEach(function (b) { was.tiles[b.board.id] = (b.board.tiles || []).filter(function (t) { return t && b.tiles.indexOf(t) < 0; }).map(function (t) { return t.id; }); });
    move('boards', c.boards.map(function (b) { return b.board; }), function (b) {
      var y = remap(clone(b)), stay = was.tiles[b.id];
      (y.tiles || []).forEach(function (t) { if (!t || stay.indexOf(t.id) >= 0) return; t.went = true; delete t.orderId; delete t.orderStages; });
      return y;
    });
    c.boards.forEach(function (b) { b.board.tiles = b.tiles.slice(); });
    /* ---- the RAID log, its numbers going on from where they were, and the logic trees */
    move('risks', c.risks); move('assumptions', c.assumptions); move('issues', c.issues); move('dependencies', c.dependencies);
    if (doc.raidSeq && doc.raidSeq[objId]) doc.raidSeq[id] = clone(doc.raidSeq[objId]);
    if (c.trees.length) {
      var bag = etbTreesOf(doc.etbTrees[objId]), going = c.trees.map(function (t) { return t.tid; });
      doc.etbTrees[id] = rename({ schema: 2, trees: c.trees.map(clone), activeTid: going.indexOf(bag.activeTid) >= 0 ? bag.activeTid : going[0] });
      doc.etbTrees[objId] = { schema: 2, trees: bag.trees.map(function (t) { var y = going.indexOf(t.tid) >= 0 ? remap(clone(t)) : t; if (y !== t) y.went = true; return y; }), activeTid: bag.activeTid };
      was.trees = going;
    }
    ['gateMode', 'chainGatesByDate'].forEach(function (f) { if (doc[f] && Object.prototype.hasOwnProperty.call(doc[f], objId)) doc[f][id] = clone(doc[f][objId]); });
    /* ---- Plan history and a revised plan stay with the closed one, about its copies */
    (doc.planVersions || []).forEach(function (v) { if (v && v.objectiveId === objId && v.snapshot) v.snapshot = remap(v.snapshot); });
    (doc.catchupPlans || []).forEach(function (v) { if (v && v.objectiveId === objId && v.gates) v.gates = remap(v.gates); });
    /* ---- the dates of what goes on: unfinished gates and steps that follow no order move with its planned end */
    var shift = dt ? dt.shift : 0;
    c.gates.forEach(function (g) {
      if (g.actualDate != null || g.orderId) return;
      var w = { from: g.plannedDate == null ? null : g.plannedDate, base: g.baselineDate == null ? null : g.baselineDate };
      if (g.plannedDate != null) g.plannedDate += shift;
      if (g.baselineDate != null) { if (g.locked && g.plannedDate != null) g.baselineDate = g.plannedDate; else delete g.baselineDate; }   // a commitment moves with its gate; any other committed date was the closed plan's
      w.to = g.plannedDate == null ? null : g.plannedDate;
      was.gates[g.id] = w;
    });
    if (shift) carryDated(c).forEach(function (x) {
      if (x.kind !== 'step') return;
      c.krs.forEach(function (k) { if (k.id === x.krId) (k.steps || []).forEach(function (s) { if (s && s.id === x.id) { var to = pullIsoOfDay(x.day + shift); (was.steps[k.id] = was.steps[k.id] || {})[s.id] = [s.due, to]; s.due = to; } }); });
    });
    /* ---- the end record: its key results' scores under the copies' ids */
    var krs = {};
    Object.keys(fin.krs).forEach(function (k) { krs[ids[k] || k] = fin.krs[k]; });
    var rec = { objectiveId: objId, status: 'continued', to: id, quarter: q, endedDay: opt.endedDay != null ? opt.endedDay : pullDayOfIso(quarterRange(q).end), note: String(opt.note || '').trim(), by: opt.by || '', score: fin.score, raw: fin.raw, krs: krs, scoredDay: fin.scoredDay, was: was };
    var handed = [];
    c.delivers.concat(c.takes).forEach(function (x) { if (handed.indexOf(x.id) < 0) handed.push(x.id); });
    if (handed.length) rec.orders = handed;   // an order has one delivering objective: its page names those that went on
    doc.objectiveState = (doc.objectiveState || []).concat([rec]);
    /* ---- the plan: the new objective beside the old one, with its place in it */
    var nu = clone(o);
    nu.id = id; nu.quarter = opt.quarter; nu.plannedStart = start; nu.plannedEnd = dt ? dt.end : pullDayOfIso(quarterRange(opt.quarter).end); nu.continues = objId;
    delete nu.continuedIn;
    var done = {};
    (P.milestones || []).forEach(function (m) { if (m && m.completedDate != null) done[m.id] = 1; });
    if (Array.isArray(nu.milestoneIds)) nu.milestoneIds = nu.milestoneIds.filter(function (m) { return !done[m]; });
    if (Array.isArray(nu.waitsFor)) { nu.waitsFor = nu.waitsFor.filter(function (m) { return !done[m]; }); if (!nu.waitsFor.length) delete nu.waitsFor; }
    objs.splice(objs.indexOf(o) + 1, 0, nu);
    o.continuedIn = id;
    /* ---- layered OKRs. The objective above it, while it is still open in the same quarter, goes on counting the one that
       closes, with its final score, so that quarter's result stands; the new one sits under it, counting once the one above
       goes on too. Above it in any other quarter: the new one counts in its place */
    var up = okrParentOf(o), kMoved = {}, rMoved = {}, upObj = null, copied = function (f) { return { kpiId: ids[f.kpiId] || f.kpiId, krId: f.krId }; };
    c.kpis.forEach(function (k) { kMoved[k.id] = 1; }); c.krs.forEach(function (k) { rMoved[k.id] = 1; });
    if (up) {
      objs.forEach(function (x) { if (x && x.id === up.objectiveId) upObj = x; });
      was.parent = [clone(o.parent)];
      nu.parent = { objectiveId: up.objectiveId };
      if (upObj && upObj.quarter === q && !endedAnywhere(upObj, em, doc)) { if (!up.direct && up.feeds.length) o.parent = { objectiveId: up.objectiveId, feeds: up.feeds.map(copied) }; }
      else {
        var goes = up.feeds.filter(function (f) { return kMoved[f.kpiId]; }), stays = up.feeds.filter(function (f) { return !kMoved[f.kpiId]; });
        if (up.direct) nu.parent.direct = up.direct; else if (goes.length) nu.parent.feeds = goes;
        o.parent = { objectiveId: up.objectiveId };
        if (!up.direct && stays.length) o.parent.feeds = stays;
      }
      was.parent.push(clone(nu.parent));
    }
    /* the objectives under it follow the key results they count toward; one that counts toward none follows unless it has
       ended. One that closed before and went on: the closed one stays in this quarter's record, and its new one counts */
    was.under = {};
    var under = function (y, par) { was.under[y.id] = [was.under[y.id] ? was.under[y.id][0] : y.parent ? clone(y.parent) : null, clone(par)]; y.parent = par; };
    objs.slice().forEach(function (y) {
      var p = y === nu ? null : okrParentOf(y);
      if (!p || p.objectiveId !== objId) return;
      var link = p.direct ? (rMoved[p.direct] ? { direct: p.direct } : null) : null, fs = p.feeds.filter(function (f) { return rMoved[f.krId]; });
      if (!p.direct && fs.length) link = { feeds: fs };
      if (!link) { if (!p.direct && !p.feeds.length && !endedAnywhere(y, em, doc)) under(y, { objectiveId: id }); return; }
      var next = null;
      if (y.continuedIn) objs.forEach(function (x) { if (x && x.id === y.continuedIn) next = x; });
      if (!next) { under(y, link.direct ? { objectiveId: id, direct: link.direct } : { objectiveId: id, feeds: link.feeds }); return; }
      under(y, p.direct ? { objectiveId: objId, direct: ids[p.direct] } : { objectiveId: objId, feeds: p.feeds.map(function (f) { return { kpiId: f.kpiId, krId: ids[f.krId] || f.krId }; }) });
      var np = okrParentOf(next);
      if (np && np.objectiveId !== objId && np.objectiveId !== id) return;   // put under another since
      var par = { objectiveId: id };
      if (link.direct) par.direct = link.direct;
      else {   // the KPIs that went on with it; one left behind counts in this quarter only
        var on = link.feeds.map(function (f) { return { kpiId: liveIdOf(f.kpiId), krId: f.krId }; }).filter(function (f) { var k = kpiById(f.kpiId, allKpis(em)); return !!k && k.objectiveId === next.id; });
        if (on.length) par.feeds = on;
      }
      under(next, par);
    });
    /* what waits on it waits on the new one; what it waited on, the new one waits on too */
    (P.objectiveEdges || []).slice().forEach(function (e) {
      if (!e) return;
      if (e.fromObj === objId) e.fromObj = id;
      else if (e.toObj === objId) { var y = clone(e); y.toObj = id; if (y.id != null) y.id = copyIdOf(y.id, opt.quarter); P.objectiveEdges.push(y); }
    });
    /* ---- the orders that go on, and how this objective tracks them */
    c.delivers.forEach(function (x) { orderGoes(x, 'deliveringObjectiveId', id, 'Its delivering objective closed for ' + quarterWords(q) + ' and goes on in ' + quarterWords(opt.quarter), opt); });
    c.takes.forEach(function (x) { orderGoes(x, 'salesObjectiveId', id, 'Its Sales objective closed for ' + quarterWords(q) + ' and goes on in ' + quarterWords(opt.quarter), opt); });
    if (orders && orders.tracking && orders.tracking[objId]) orders.tracking[id] = clone(orders.tracking[objId]);
    return { id: id, rec: rec, carry: c };
  }
  function quarterWords(q) { return String(q || '').replace(/^(\d{4})Q([1-4])$/, 'Q$2 $1'); }
  /* an order handed from one of the two objectives to the other, with a line in its history. The line's id follows from
     where the order goes, as the new objective's does, so two people who continue one at once write one line */
  function orderLine(field, id) { return (field === 'salesObjectiveId' ? 'h-sales-' : 'h-deliver-') + id; }
  function orderGoes(x, field, id, what, opt) {
    x[field] = id;
    var hs = x.history || [], n = 1, taken = {}, k = orderLine(field, id), hid = k;
    hs.forEach(function (h) { if (h) taken[h.id] = 1; });
    while (taken[hid]) hid = k + '#' + (++n);
    x.history = hs.concat([{ id: hid, at: opt.at == null ? null : opt.at, by: opt.by || '', what: what }]);
    if (opt.at != null) { x.changedAt = opt.at; x.changedBy = opt.by || ''; }
  }
  /* undoContinue(P, orders, objId, id): a Continue that never reached its division's document, because someone had ended the
     objective another way at that moment (kit/safe.js), or because the save stopped after the plan and it was then ended
     instead. The plan and the orders let go of the new objective, which has nothing in it. Returns true when there was one */
  function undoContinue(P, orders, objId, id) {
    var o = null, nu = null;
    ((P && P.objectives) || []).forEach(function (x) { if (x && x.id === objId) o = x; if (x && x.id === id) nu = x; });
    if (!o || !nu || nu.continues !== objId || o.continuedIn !== id) return false;
    planBack(P, o, nu, null);
    var os = (orders && orders.orders) || {};
    Object.keys(os).forEach(function (k) {
      var x = os[k];
      ['deliveringObjectiveId', 'salesObjectiveId'].forEach(function (f) {
        if (!x || x[f] !== id) return;
        x[f] = objId;
        if (x.history) x.history = x.history.filter(function (h) { return !(h && String(h.id).split('#')[0] === orderLine(f, id)); });
      });
    });
    if (orders && orders.tracking) delete orders.tracking[id];
    return true;
  }
  /* has an objective ended, by any document the page has? doc: its division's as it stands now, else em's */
  function endedAnywhere(o, em, doc) {
    if (objectiveEndState(doc && doc.objectiveState, o.id)) return true;
    var d = em && em[o.divisionId];
    return !!objectiveEndState(d && d.objectiveState, o.id);
  }
  /* what stops a Continue being taken back: '' nothing; 'none' it wasn't continued; 'gone' the new objective was deleted;
     'ended' it has ended too; 'planned' its plan has been locked or revised, so it is a plan of its own now */
  function takeBackWhy(P, doc, objId) {
    var r = objectiveEndState(doc && doc.objectiveState, objId);
    if (!r || r.status !== 'continued') return 'none';
    if (!((P && P.objectives) || []).some(function (o) { return o && o.id === r.to; })) return 'gone';
    if (objectiveEndState(doc.objectiveState, r.to)) return 'ended';
    return planVersionsOf(doc, r.to).length || (doc.catchupPlans || []).some(function (p) { return p && p.objectiveId === r.to; }) ? 'planned' : '';
  }
  /* the plan as it was before o went on as nu: nu goes, and what named it names o. was: the end record's; null when only the
     plan was saved, so there is no record: its links are then its own again, or the ones that went on */
  function planBack(P, o, nu, was) {
    var objs = P.objectives, id = nu.id, same = function (x, y) { return JSON.stringify(x || null) === JSON.stringify(y || null); };
    if (!was) {
      var a = okrParentOf(o), z = okrParentOf(nu), live = function (f) { return { kpiId: liveIdOf(f.kpiId), krId: liveIdOf(f.krId) }; };
      if (!a) { if (z) o.parent = nu.parent; }
      else if (a.feeds.length) o.parent = { objectiveId: a.objectiveId, feeds: a.feeds.map(live) };
      else if (!a.direct && z && z.objectiveId === a.objectiveId) o.parent = nu.parent;
      was = {};
    } else if (was.parent && same(nu.parent, was.parent[1])) o.parent = was.parent[0];
    else if (nu.parent) o.parent = nu.parent;        // linked elsewhere since: as it is now
    else if (was.parent) delete o.parent;            // taken out from under it since
    Object.keys(was.under || {}).forEach(function (k) {
      var y = null, w = was.under[k];
      objs.forEach(function (x) { if (x && x.id === k) y = x; });
      if (y && same(y.parent, w[1])) { if (w[0]) y.parent = w[0]; else delete y.parent; }
    });
    objs.splice(objs.indexOf(nu), 1);
    delete o.continuedIn;
    objs.forEach(function (y) { if (y && y.parent && typeof y.parent === 'object' && y.parent.objectiveId === id) y.parent.objectiveId = o.id; });
    var has = {};
    (P.objectiveEdges || []).forEach(function (e) { if (e && e.toObj === o.id) has[e.fromObj] = 1; });
    if (P.objectiveEdges) P.objectiveEdges = P.objectiveEdges.filter(function (e) { return !(e && e.toObj === id && has[e.fromObj]); });
    (P.objectiveEdges || []).forEach(function (e) { if (!e) return; if (e.fromObj === id) e.fromObj = o.id; if (e.toObj === id) e.toObj = o.id; });
  }
  /* takeBackObjective(P, doc, orders, objId, opt) undoes a Continue: the new objective's records become the old one's
     again, its copies go, and what was added or changed in the new quarter comes along. Dates that weren't changed since go
     back to what they were. opt: { by, at }. Returns the id of the objective that is gone, or null */
  function takeBackObjective(P, doc, orders, objId, opt) {
    if (takeBackWhy(P, doc, objId)) return null;
    opt = opt || {};
    var r = objectiveEndState(doc.objectiveState, objId), id = r.to, q = r.quarter, was = r.was || {}, objs = P.objectives, o = null, nu = null;
    objs.forEach(function (x) { if (x && x.id === objId) o = x; if (x && x.id === id) nu = x; });
    if (!o) return null;
    var tail = '~' + q, isC = function (x) { return typeof x === 'string' && x.slice(-tail.length) === tail; };
    /* a copy's id, wherever it is named, is the live one's again */
    var back = function (v) {
      if (typeof v === 'string') { if (isC(v)) return v.slice(0, -tail.length); var at = v.indexOf(tail + '/'); return at > 0 ? v.slice(0, at) + v.slice(at + tail.length) : v; }
      if (Array.isArray(v)) return v.map(back);
      if (v && typeof v === 'object') { var y = {}; Object.keys(v).forEach(function (f) { y[back(f)] = back(v[f]); }); return y; }
      return v;
    };
    var rename = function (v) {
      if (typeof v === 'string') return v === id ? objId : v.indexOf(id + ':') === 0 ? objId + v.slice(id.length) : v;
      if (Array.isArray(v)) return v.map(rename);
      if (v && typeof v === 'object') Object.keys(v).forEach(function (f) { v[f] = rename(v[f]); });
      return v;
    };
    var boards = {}, sets = {}, dead = {};
    (doc.boards || []).forEach(function (b) { if (b && b.objectiveId === objId && isC(b.id)) boards[b.id.slice(0, -tail.length)] = b; });
    (doc.stageGateSets || []).forEach(function (s) { if (s && s.objectiveId === objId && isC(s.id)) sets[s.id.slice(0, -tail.length)] = s; });
    (doc.kpis || []).forEach(function (k) { if (k && k.objectiveId === objId && isC(k.id)) dead[k.id] = 1; });
    [['keyResults', 'id'], ['kpis', 'id'], ['stageGateSets', 'id'], ['stageGates', 'id'], ['boards', 'id'], ['risks', 'rid'], ['assumptions', 'aid'], ['issues', 'iid'], ['dependencies', 'did'], ['tasks', 'id']].forEach(function (l) {
      var list = doc[l[0]];
      if (!Array.isArray(list)) return;
      var liveIds = {};
      list.forEach(function (x) { if (x && x.objectiveId === id) liveIds[x[l[1]]] = 1; });
      doc[l[0]] = list.filter(function (x) {
        if (!x || x.objectiveId !== objId || !isC(x[l[1]])) return true;
        /* a workstream or a board deleted since still holds what stayed */
        var own = x[l[1]].slice(0, -tail.length);
        if (l[0] === 'stageGateSets' && !liveIds[own] && doc.stageGates.some(function (g) { return g && g.objectiveId === objId && g.setId === x.id && !isC(g.id); })) { x.id = own; return true; }
        if (l[0] === 'boards' && !liveIds[own] && ((was.tiles || {})[own] || []).length) { x.id = own; x.columns = back(x.columns); x.tiles = x.tiles.filter(function (t) { return t && !t.went; }); return true; }
        return false;
      });
      doc[l[0]].forEach(function (x) { if (x && x.objectiveId === id) x.objectiveId = objId; });
    });
    doc.kpiUpdates = (doc.kpiUpdates || []).filter(function (u) { return !(u && dead[u.kpiId]); });
    doc.stageGateEdges = (doc.stageGateEdges || []).filter(function (e) { return !(e && (isC(e.fromGate) || isC(e.toGate))); });
    (doc.stageGates || []).forEach(function (g) {
      if (!g || g.objectiveId !== objId) return;
      if (isC(g.setId)) g.setId = g.setId.slice(0, -tail.length);
      var w = (was.gates || {})[g.id];
      if (!w || g.actualDate != null) return;
      if (w.to != null && g.plannedDate !== w.to) return;   // moved since
      if (w.base != null && (g.baselineDate == null || g.baselineDate === g.plannedDate)) g.baselineDate = w.base;
      g.plannedDate = w.from;
    });
    /* a board's finished tiles come back to their places in it */
    (doc.boards || []).forEach(function (b) {
      var c = b && b.objectiveId === objId ? boards[b.id] : null;
      if (!c || c === b) return;
      var now = {}, had = {}, stay = (was.tiles || {})[b.id] || [];
      (b.tiles || []).forEach(function (t) { if (t) now[t.id] = t; });
      b.tiles = (c.tiles || []).map(function (t) { had[t.id] = 1; return now[t.id] || (stay.indexOf(t.id) >= 0 ? t : null); }).filter(Boolean).concat((b.tiles || []).filter(function (t) { return t && !had[t.id]; }));
    });
    (doc.keyResults || []).forEach(function (k) {
      var w = k && k.objectiveId === objId ? (was.steps || {})[k.id] : null;
      if (w) (k.steps || []).forEach(function (s) { if (s && w[s.id] && s.due === w[s.id][1]) s.due = w[s.id][0]; });
    });
    (doc.kpis || []).forEach(function (k) {
      var w = k && k.objectiveId === objId && k.pull ? (was.pulls || {})[k.id] : null;
      if (!w) return;
      rename(k.pull);
      var t = { pull: { scope: JSON.parse(JSON.stringify(w)) } };
      carryPull(t, q);
      if (JSON.stringify(t.pull.scope) === JSON.stringify(k.pull.scope)) k.pull.scope = w; else if (k.pull.scope && k.pull.scope.since === q) delete k.pull.scope.since;   // changed since: as it is
    });
    /* the logic trees: each back in its place, new ones after them */
    var na = doc.etbTrees && doc.etbTrees[id];
    if (na) {
      var ts = etbTreesOf(rename(na)), bag = etbTreesOf((doc.etbTrees || {})[objId]), by = {}, seen = {}, mv = was.trees || [];
      ts.trees.forEach(function (t) { by[t.tid] = t; });
      var out = bag.trees.map(function (t) { seen[t.tid] = 1; return t.went ? (mv.indexOf(t.tid) >= 0 ? by[t.tid] || null : null) : t; }).filter(Boolean);
      ts.trees.forEach(function (t) { if (mv.indexOf(t.tid) >= 0) return; var n = 2, tid = t.tid; while (seen[tid]) tid = 't_' + (n++); t.tid = tid; seen[tid] = 1; out.push(t); });
      if (out.length) doc.etbTrees[objId] = { schema: 2, trees: out, activeTid: ts.activeTid && out.some(function (t) { return t.tid === ts.activeTid; }) ? ts.activeTid : out[0].tid }; else delete doc.etbTrees[objId];
      delete doc.etbTrees[id];
    }
    if (doc.raidSeq && doc.raidSeq[id]) {
      var a = doc.raidSeq[objId] || {}, z = doc.raidSeq[id], m = {};
      ['a', 'i', 'd'].forEach(function (k) { var n = Math.max(Number(a[k]) || 0, Number(z[k]) || 0); if (n) m[k] = n; });
      doc.raidSeq[objId] = m; delete doc.raidSeq[id];
    }
    ['gateMode', 'chainGatesByDate'].forEach(function (f) { if (doc[f] && Object.prototype.hasOwnProperty.call(doc[f], id)) { doc[f][objId] = doc[f][id]; delete doc[f][id]; } });
    (doc.planVersions || []).forEach(function (v) { if (v && v.objectiveId === objId && v.snapshot) v.snapshot = back(v.snapshot); });
    (doc.catchupPlans || []).forEach(function (v) { if (v && v.objectiveId === objId && v.gates) v.gates = back(v.gates); });
    clearFinals(doc, objId);
    doc.objectiveState = doc.objectiveState.filter(function (x) { return x !== r; });
    if (nu) planBack(P, o, nu, was);
    /* ---- the orders */
    var od = (orders && orders.orders) || {};
    Object.keys(od).forEach(function (k) {
      var x = od[k];
      if (!x || typeof x !== 'object') return;
      if (x.deliveringObjectiveId === id) orderGoes(x, 'deliveringObjectiveId', objId, 'Back with its ' + quarterWords(q) + ' delivering objective, which is open again', opt);
      if (x.salesObjectiveId === id) orderGoes(x, 'salesObjectiveId', objId, 'Back with its ' + quarterWords(q) + ' Sales objective, which is open again', opt);
    });
    if (orders && orders.tracking && orders.tracking[id]) { orders.tracking[objId] = orders.tracking[id]; delete orders.tracking[id]; }
    return id;
  }
  // ---- Move an objective's entire execution payload between two exec docs -------------------
  // Used by the sales app's "recover stranded data" (an objective moved divisions, but its execution
  // artifacts stayed in the OLD division's bin). Pure: returns fresh {fromDoc, toDoc}. Moves every
  // objective-scoped artifact — direct (by objectiveId), indirect (kpiUpdates by kpiId, gate edges by
  // endpoint), and map-keyed (gateMode/etbTrees by objId, chainGatesByDate by moved gate). Additive and
  // de-duplicating: an id already present in toDoc is not added twice. Later reused by Option A.
  function moveObjectivePayload(fromDoc, toDoc, objId) {
    var from = JSON.parse(JSON.stringify(fromDoc || {}));
    var to = JSON.parse(JSON.stringify(toDoc || {}));
    // ensure the collections exist on both
    var ARR = ['keyResults','kpis','stageGates','tasks','boards','risks','catchupPlans','objectiveState','stageGateSets','kpiUpdates','stageGateEdges','assumptions','issues','dependencies'];
    for (var i = 0; i < ARR.length; i++) { if (!Array.isArray(from[ARR[i]])) from[ARR[i]] = []; if (!Array.isArray(to[ARR[i]])) to[ARR[i]] = []; }
    if (!from.gateMode) from.gateMode = {}; if (!to.gateMode) to.gateMode = {};
    if (!from.etbTrees) from.etbTrees = {}; if (!to.etbTrees) to.etbTrees = {};
    if (!from.chainGatesByDate) from.chainGatesByDate = {}; if (!to.chainGatesByDate) to.chainGatesByDate = {};
    if (!from.raidSeq) from.raidSeq = {}; if (!to.raidSeq) to.raidSeq = {};

    var moved = { keyResults:0, kpis:0, stageGates:0, tasks:0, boards:0, risks:0, catchupPlans:0, objectiveState:0, stageGateSets:0, kpiUpdates:0, stageGateEdges:0, gateMode:0, etbTree:0, chainGates:0, assumptions:0, issues:0, dependencies:0, raidSeq:0 };

    // partition an array on `pred`: kept stay in `from`, matched move to `to` (de-duped by id, or by `key`)
    function move(name, pred, key) {
      var keep = [], has = {}, k = key || 'id';
      to[name].forEach(function (x) { if (x && x[k] != null) has[x[k]] = 1; });
      from[name].forEach(function (x) {
        if (pred(x)) { if (!(x && x[k] != null && has[x[k]])) { to[name].push(x); moved[name]++; } }
        else keep.push(x);
      });
      from[name] = keep;
    }

    // 1) direct by objectiveId
    move('keyResults',    function (x) { return x.objectiveId === objId; });
    move('kpis',          function (x) { return x.objectiveId === objId; });
    move('stageGates',    function (x) { return x.objectiveId === objId; });
    move('tasks',         function (x) { return x.objectiveId === objId; });
    move('boards',        function (x) { return x.objectiveId === objId; });
    move('risks',         function (x) { return x.objectiveId === objId; });
    move('catchupPlans',  function (x) { return x.objectiveId === objId; });
    move('objectiveState',function (x) { return x.objectiveId === objId; });
    move('stageGateSets', function (x) { return x.objectiveId === objId; });
    move('assumptions',   function (x) { return x.objectiveId === objId; }, 'aid');   // the RAID log (December 5), by its own ids
    move('issues',        function (x) { return x.objectiveId === objId; }, 'iid');
    move('dependencies',  function (x) { return x.objectiveId === objId; }, 'did');

    // 2) indirect: KPI updates whose kpiId is one of the moved KPIs; gate edges touching a moved gate
    var movedKpiIds = {}; to.kpis.forEach(function (k) { if (k.objectiveId === objId && k.id != null) movedKpiIds[k.id] = 1; });
    move('kpiUpdates', function (u) { return u && movedKpiIds[u.kpiId]; });
    var movedGateIds = {}; to.stageGates.forEach(function (g) { if (g.objectiveId === objId && g.id != null) movedGateIds[g.id] = 1; });
    move('stageGateEdges', function (e) { return e && (movedGateIds[e.fromGate] || movedGateIds[e.toGate]); });

    // 3) map-keyed: per-objective gateMode + ETB tree
    if (Object.prototype.hasOwnProperty.call(from.gateMode, objId)) { if (!Object.prototype.hasOwnProperty.call(to.gateMode, objId)) { to.gateMode[objId] = from.gateMode[objId]; moved.gateMode = 1; } delete from.gateMode[objId]; }
    if (Object.prototype.hasOwnProperty.call(from.etbTrees, objId)) { if (!Object.prototype.hasOwnProperty.call(to.etbTrees, objId)) { to.etbTrees[objId] = from.etbTrees[objId]; moved.etbTree = 1; } delete from.etbTrees[objId]; }
    // the RAID log's numbering: the higher count of the two, so no number the objective gave out is used again
    if (Object.prototype.hasOwnProperty.call(from.raidSeq, objId)) {
      var fseq = from.raidSeq[objId] || {}, tseq = to.raidSeq[objId] || {}, mseq = {};
      ['a', 'i', 'd'].forEach(function (k) { var n = Math.max(Number(fseq[k]) || 0, Number(tseq[k]) || 0); if (n) mseq[k] = n; });
      to.raidSeq[objId] = mseq; moved.raidSeq = 1; delete from.raidSeq[objId];
    }
    // chainGatesByDate: entries keyed by a moved gate id
    Object.keys(from.chainGatesByDate).forEach(function (gid) {
      if (movedGateIds[gid]) { if (!Object.prototype.hasOwnProperty.call(to.chainGatesByDate, gid)) { to.chainGatesByDate[gid] = from.chainGatesByDate[gid]; moved.chainGates++; } delete from.chainGatesByDate[gid]; }
    });

    return { fromDoc: from, toDoc: to, moved: moved };
  }

  // Count what an objective has in a doc (for the recovery preview). Mirrors moveObjectivePayload's reach.
  function objectivePayloadCounts(doc, objId) {
    doc = doc || {};
    var g = (doc.stageGates || []).filter(function (x) { return x.objectiveId === objId; });
    return {
      keyResults: (doc.keyResults || []).filter(function (x) { return x.objectiveId === objId; }).length,
      kpis: (doc.kpis || []).filter(function (x) { return x.objectiveId === objId; }).length,
      stageGates: g.length,
      tasks: (doc.tasks || []).filter(function (x) { return x.objectiveId === objId; }).length,
      boards: (doc.boards || []).filter(function (x) { return x.objectiveId === objId; }).length,
      risks: (doc.risks || []).filter(function (x) { return x.objectiveId === objId; }).length,
      raid: ['assumptions', 'issues', 'dependencies'].reduce(function (n, key) { return n + (doc[key] || []).filter(function (x) { return x && x.objectiveId === objId; }).length; }, 0)
    };
  }

  // ---- Analysis-portal index: sample grouping, search, import ------------------------------
  // The portal (record.py / jsonbin.py) publishes an index bin { schema:2, runs:[ entry ] } where
  // each entry is ONE JOB: { job_id, sample_name, script, timestamp, bin_id, Data:[unit] } and each
  // unit is { Analysis, step, Conditions, key_values }. Values are already promoted through the
  // portal's KEY_VALUES allowlist, so a metric is addressed by (Analysis bucket, canonical key) and
  // is immune to filename/annotation churn.
  //
  // v1 is a ONE-SHOT IMPORT, not a binding: the user picks a sample, ticks values, they become
  // ordinary kpiUpdates carrying provenance. Nothing here re-reads later.

  var ANALYSIS_SCHEMA = 2;

  // Units implied per canonical key (mirrors the portal's KEY_VALUE_UNITS).
  var ANALYSIS_KEY_UNITS = {
    'OCV': 'V',
    'V @ 1 A/cm\u00b2': 'V',
    'HFR': '\u03a9\u00b7cm\u00b2',
    '|j_xover|': 'mA/cm\u00b2',
    'Average ECSA': 'm\u00b2/g'
  };
  function analysisKeyUnit(key) { return ANALYSIS_KEY_UNITS[key] || ''; }

  // Guard the index shape so a malformed/rotated bin degrades to a visible state, never a throw.
  function validateAnalysisIndex(raw) {
    if (!raw || typeof raw !== 'object') return { ok: false, schema: null, runs: [], reason: 'not an object' };
    var schema = raw.schema == null ? null : raw.schema;
    if (!Array.isArray(raw.runs)) return { ok: false, schema: schema, runs: [], reason: 'runs is not an array' };
    if (schema !== ANALYSIS_SCHEMA) return { ok: false, schema: schema, runs: raw.runs, reason: 'unsupported schema ' + String(schema) };
    return { ok: true, schema: schema, runs: raw.runs, reason: null };
  }

  function _finiteNum(v) {
    if (typeof v === 'boolean' || v == null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  // Group index runs into SAMPLES. A sample spans several runs — a polcurve job and an H2-crossover
  // job on the same MEA are separate entries sharing sample_name — so the units are unioned and each
  // keeps its own run identity. Units with no numeric promoted values are dropped (aggregate plots).
  function analysisIndexSamples(index) {
    var v = validateAnalysisIndex(index);
    var runs = v.ok ? v.runs : [];
    var by = {}, order = [];
    runs.forEach(function (run) {
      if (!run || typeof run !== 'object') return;
      var name = run.sample_name || '';
      if (!name) return;
      var s = by[name];
      if (!s) { s = by[name] = { sample: name, last: '', units: [] }; order.push(name); }
      var ts = run.timestamp || '';
      if (ts > s.last) s.last = ts;
      var data = Array.isArray(run.Data) ? run.Data : [];
      data.forEach(function (u, i) {
        if (!u || typeof u !== 'object') return;
        var kv = u.key_values || {};
        var vals = {};
        Object.keys(kv).forEach(function (k) {
          var n = _finiteNum(kv[k]);
          if (n !== null) vals[k] = n;
        });
        if (!Object.keys(vals).length) return;   // nothing selectable here
        s.units.push({
          uid: String(run.job_id || '') + ':' + i,
          Analysis: u.Analysis || '',
          step: u.step || '',
          Conditions: u.Conditions || {},
          key_values: vals,
          job_id: run.job_id || '',
          bin_id: run.bin_id || '',
          script: run.script || '',
          timestamp: ts
        });
      });
    });
    var out = order.map(function (n) { return by[n]; }).filter(function (s) { return s.units.length; });
    out.sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : (a.sample < b.sample ? -1 : 1); });
    return out;
  }

  // The default modal view: the N most recent DISTINCT samples (not the N most recent runs).
  function analysisRecentSamples(index, n) {
    var lim = (n == null) ? 5 : n;
    return analysisIndexSamples(index).slice(0, lim);
  }

  // Filters: { analysis, name, nameMode:'contains'|'exact'|'starts', T_C, RH_pct, P_value, P_unit, step }
  // Conditions live per unit, so a condition filter selects UNITS; a sample matches when any of its
  // units match, and only the matching units are returned. Pressure carries a unit (kPa/barg/psi/bar):
  // the number must match, and the unit too when the caller supplies one.
  function analysisFiltersActive(f) {
    f = f || {};
    return !!(f.analysis || (f.name && String(f.name).trim()) ||
      _finiteNum(f.T_C) !== null || _finiteNum(f.RH_pct) !== null ||
      _finiteNum(f.P_value) !== null || (f.step && String(f.step).trim()));
  }

  function _unitMatches(u, f) {
    if (f.analysis && u.Analysis !== f.analysis) return false;
    var c = u.Conditions || {};
    var t = _finiteNum(f.T_C); if (t !== null && _finiteNum(c.T_C) !== t) return false;
    var rh = _finiteNum(f.RH_pct); if (rh !== null && _finiteNum(c.RH_pct) !== rh) return false;
    var p = _finiteNum(f.P_value);
    if (p !== null) {
      if (_finiteNum(c.P_value) !== p) return false;
      if (f.P_unit && String(c.P_unit || '').toLowerCase() !== String(f.P_unit).toLowerCase()) return false;
    }
    if (f.step && String(f.step).trim()) {
      if (String(c.step || '').toLowerCase() !== String(f.step).trim().toLowerCase()) return false;
    }
    return true;
  }

  function _nameMatches(sample, f) {
    var q = (f.name == null ? '' : String(f.name)).trim();
    if (!q) return true;
    var a = String(sample).toLowerCase(), b = q.toLowerCase();
    var mode = f.nameMode || 'contains';
    if (mode === 'exact') return a === b;
    if (mode === 'starts') return a.indexOf(b) === 0;
    return a.indexOf(b) >= 0;
  }

  function analysisSearch(index, filters) {
    var f = filters || {};
    var all = analysisIndexSamples(index);
    if (!analysisFiltersActive(f)) return all;
    var out = [];
    all.forEach(function (s) {
      if (!_nameMatches(s.sample, f)) return;
      var units = s.units.filter(function (u) { return _unitMatches(u, f); });
      if (units.length) out.push({ sample: s.sample, last: s.last, units: units });
    });
    return out;
  }

  // Flatten a sample's units into pickable values, for the selection list.
  function analysisSampleValues(sample) {
    var out = [];
    ((sample && sample.units) || []).forEach(function (u) {
      Object.keys(u.key_values).forEach(function (k) {
        out.push({
          selId: u.uid + '|' + k,
          sample: sample.sample, key: k, value: u.key_values[k], unit: analysisKeyUnit(k),
          analysis: u.Analysis, step: u.step, cond: u.Conditions,
          job_id: u.job_id, bin_id: u.bin_id, script: u.script, timestamp: u.timestamp
        });
      });
    });
    return out;
  }

  // Identity of an imported reading, for duplicate detection across repeat imports.
  function analysisSrcKey(src) {
    if (!src) return '';
    var c = src.cond || {};
    var ck = Object.keys(c).sort().map(function (k) { return k + '=' + c[k]; }).join(',');
    return [src.job_id || '', src.bucket || '', src.key || '', src.step || '', ck].join('|');
  }

  // The join key that ties an imported reading's provenance (src) back to a live index unit's value.
  // A reading is uniquely a (job, analysis, key) within a sample; step + conditions disambiguate the
  // rare multi-condition run. Both sides build the SAME key so a match is exact.
  function connSrcKey(o) {
    o = o || {};
    var c = o.cond || o.Conditions || {};
    var ck = Object.keys(c).sort().map(function (k) { return k + '=' + c[k]; }).join(',');
    return [o.job_id || '', (o.bucket || o.analysis || o.Analysis || ''), (o.key || ''), (o.step || ''), ck].join('|');
  }

  // Reconstruct what a host has CONNECTED, grouped by sample, from the readings themselves — never a
  // stored selection. Each connected reading is joined back to a live index unit by connSrcKey; a
  // reading whose source is gone from the index is returned as an orphan (untickable-to-remove, but
  // not re-targetable). This is the source of truth for the "Currently connected" section AND for the
  // per-key-read sample chip.
  //   connectedReadings: [{ krId, target, src, value, matched, unit, analysis, sample }]
  //     - linked reads come from kpiUpdates carrying src (one per reading)
  //     - unlinked reads come from key_read_readings entries carrying {v, src}
  // Returns { samples:[{sample, readings:[...]}], orphans:[...], byKeyRead:{krId:[sampleNames]} }.
  function reconstructConnected(keyReads, ctx) {
    ctx = ctx || {};
    var index = ctx.index, kpis = ctx.kpis || [], docs = ctx.execDocs || {};
    var exp = ctx.experiment || {};
    var idxByKey = {};                                   // connSrcKey -> {unit, sample, value}
    analysisIndexSamples(index).forEach(function (s) {
      s.units.forEach(function (u) {
        Object.keys(u.key_values).forEach(function (k) {
          idxByKey[connSrcKey({ job_id: u.job_id, analysis: u.Analysis, key: k, step: u.step, cond: u.Conditions })] =
            { unit: u, sample: s.sample, key: k, value: u.key_values[k] };
        });
      });
    });
    var reads = [];
    (keyReads || []).forEach(function (kr) {
      if (kr.source_kpi_gid) {
        var kpi = kpiById(kr.source_kpi_gid, kpis);
        var srcId = kpi ? readingSourceId(kpi, kpis) : kr.source_kpi_gid;
        readingsFor(srcId, docs).forEach(function (u) {
          if (!u || !u.src) return;                      // hand-posted readings have no analysis origin
          reads.push({ krId: kr.id, target: kr.id, src: u.src, value: _finiteNum(u.value), _upId: u.id });
        });
      } else {
        var raw = (exp.key_read_readings || {})[kr.id];
        readingEntries(raw).forEach(function (e, i) {
          if (!e.src) return;                            // hand-entered value, not from the portal
          reads.push({ krId: kr.id, target: kr.id, src: e.src, value: e.v, _localIdx: i });
        });
      }
    });
    var byName = {}, order = [], orphans = [], byKeyRead = {};
    reads.forEach(function (r) {
      var hit = idxByKey[connSrcKey(r.src)];
      var sample = (r.src && r.src.sample) || (hit && hit.sample) || '';
      var row = {
        krId: r.krId, target: r.target, src: r.src, value: r.value,
        matched: !!hit, sample: sample,
        analysis: (r.src && (r.src.bucket || r.src.analysis)) || (hit && hit.unit.Analysis) || '',
        key: (r.src && r.src.key) || (hit && hit.key) || '',
        unit: analysisKeyUnit((r.src && r.src.key) || (hit && hit.key) || ''),
        _upId: r._upId, _localIdx: r._localIdx
      };
      if (!byKeyRead[r.krId]) byKeyRead[r.krId] = [];
      if (sample && byKeyRead[r.krId].indexOf(sample) < 0) byKeyRead[r.krId].push(sample);
      if (!hit) { orphans.push(row); return; }
      if (!byName[sample]) { byName[sample] = { sample: sample, readings: [] }; order.push(sample); }
      byName[sample].readings.push(row);
    });
    return { samples: order.map(function (n) { return byName[n]; }), orphans: orphans, byKeyRead: byKeyRead };
  }

  // Every individual reading on ONE key read, newest-first, each with what's needed to render and to
  // delete it. Powers the ETB statistical popover (same list-with-delete the KR/SG cells have), across
  // both backends: a LINKED key read's reads are kpiUpdates (delete by upId); an UNLINKED key read's
  // are {v,src} entries (delete imported by srcKey, hand-entered by index). Each row's `sample` is the
  // originating sample for an imported reading, or '' for a hand-entered one.
  //   row = { value, ts, sample, kind:'linked'|'unlinked', upId, srcKey, localIdx, imported }
  function keyReadReadingRows(keyRead, ctx) {
    ctx = ctx || {};
    var kr = keyRead || {}, rows = [];
    if (kr.source_kpi_gid) {
      var kpi = kpiById(kr.source_kpi_gid, ctx.kpis || []);
      var srcId = kpi ? readingSourceId(kpi, ctx.kpis || []) : kr.source_kpi_gid;
      readingsFor(srcId, ctx.execDocs || {}).forEach(function (u) {
        var v = _finiteNum(u.value); if (v === null) return;
        rows.push({ value: v, ts: u.timestamp || 0, sample: (u.src && u.src.sample) || '',
          kind: 'linked', upId: u.id || null, srcKey: (u.src ? connSrcKey(u.src) : null),
          localIdx: null, imported: !!u.src, batch: batchIdOf(u) });
      });
    } else {
      var raw = (ctx.experiment && ctx.experiment.key_read_readings || {})[kr.id];
      readingEntries(raw).forEach(function (e, i) {
        rows.push({ value: e.v, ts: (e.src && e.src.imported_t) ? Date.parse(e.src.imported_t) : 0,
          sample: (e.src && e.src.sample) || '', kind: 'unlinked', upId: null,
          srcKey: (e.src ? connSrcKey(e.src) : null), localIdx: i, imported: !!e.src,
          batch: entryBatchOf(e) });
      });
    }
    rows.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return rows;
  }


  // Materialise picks as ordinary kpiUpdates. Each pick must carry a RESOLVED kpiId — creating a new
  // KPI needs id allocation, which is the app layer's job; picks without one are reported, not dropped
  // silently. The reading's `timestamp` is the RUN's time, not the import time, so an imported value
  // slots into KPI history where the measurement actually happened; `src.imported_t` records the pull.
  function buildImportUpdates(picks, existingUpdates, importedIso) {
    var now = importedIso || new Date().toISOString();
    var seen = {};
    (existingUpdates || []).forEach(function (u) {
      if (u && u.src) seen[(u.kpiId || '') + '#' + analysisSrcKey(u.src)] = true;
    });
    var updates = [], duplicates = [], unresolved = [];
    (picks || []).forEach(function (p) {
      if (!p) return;
      if (!p.kpiId) { unresolved.push(p); return; }
      var val = _finiteNum(p.value);
      if (val === null) { unresolved.push(p); return; }
      var src = {
        portal: 'analysis', job_id: p.job_id || '', bin_id: p.bin_id || '',
        sample: p.sample || '', bucket: p.analysis || '', key: p.key || '',
        step: p.step || '', cond: p.cond || {},
        run_t: p.timestamp || '', imported_t: now
      };
      var dupKey = p.kpiId + '#' + analysisSrcKey(src);
      if (seen[dupKey]) { duplicates.push({ kpiId: p.kpiId, key: p.key, sample: p.sample, job_id: p.job_id }); return; }
      seen[dupKey] = true;
      var runMs = Date.parse(p.timestamp || '');
      if (!isFinite(runMs)) runMs = Date.parse(now);
      updates.push({
        id: 'UPD-' + p.kpiId + '-' + runMs + '-' + String(p.key || '').replace(/[^A-Za-z0-9]+/g, '').slice(0, 8),
        kpiId: p.kpiId,
        value: val,
        timestamp: runMs,
        note: 'analysis: ' + (p.analysis || '?') + '/' + (p.key || '?'),
        src: src
      });
    });
    return { updates: updates, duplicates: duplicates, unresolved: unresolved };
  }

  // ---- Statistical key reads (ETB) ---------------------------------------------------------
  // A key read may be a STATISTIC over several measurements rather than one number.
  //
  // Single source of truth: when a key read is linked to a KPI (source_kpi_gid) and that KPI is
  // statistical, the statistic and expected sample size come from the KPI. A key read never
  // overrides a linked KPI — otherwise "median of 5" on one side and "average of 3" on the other
  // would silently disagree. A key read with no link may carry its own config.
  //
  // The recorder writes the RAW reads (N kpiUpdate rows), never a pre-computed statistic: the KPI
  // layer reduces readings itself, so writing a mean would double-reduce. Everything below derives;
  // nothing derived is stored.

  // Read a recorded key_read_value in EITHER shape. The ETB tree historically stored one number per
  // key read; a statistical entry stores the array of raw reads. Existing scalars keep working and are
  // read as n = 1, so no migration pass is needed and old trees stay valid.
  function keyReadValueList(v) {
    if (v == null) return [];
    if (Array.isArray(v)) { var a=[]; for (var i=0;i<v.length;i++){ var n=Number(v[i]); if(isFinite(n)) a.push(n); } return a; }
    var s = Number(v);
    return isFinite(s) ? [s] : [];
  }

  function parseReads(input) {
    if (Array.isArray(input)) {
      var a = [];
      for (var i = 0; i < input.length; i++) { var n = Number(input[i]); if (isFinite(n)) a.push(n); }
      return a;
    }
    if (input == null) return [];
    var s = String(input).trim();
    if (!s) return [];
    var parts = s.split(/[\s,;]+/), out = [];
    for (var j = 0; j < parts.length; j++) {
      if (parts[j] === '') continue;
      var v = Number(parts[j]);
      if (isFinite(v)) out.push(v);
    }
    return out;
  }

  // {n, value, sd, min, max, values}. value is the chosen statistic; sd travels alongside it so the
  // spread is visible without a second call. n===0 -> value null (never 0, which reads as a result).
  function statSummary(input, statistic) {
    var xs = parseReads(input);
    var stat = statistic || 'average';
    if (!xs.length) return { n: 0, value: null, sd: null, min: null, max: null, values: [] };
    return {
      n: xs.length,
      value: computeStat(stat, xs),
      sd: xs.length > 1 ? computeStat('stddev', xs) : 0,
      min: computeStat('min', xs),
      max: computeStat('max', xs),
      values: xs
    };
  }

  // Resolve which statistic a key read uses, and where that came from.
  // source: 'kpi' (linked statistical KPI) | 'local' (unlinked key read's own config) | 'none' (single-valued)
  function keyReadStat(keyRead, kpi) {
    var kr = keyRead || {};
    if (kpi && kpi.targetType === 'statistical') {
      return {
        statistical: true,
        statistic: kpi.statistic || 'average',
        readCount: (kpi.readCount === '' || kpi.readCount == null) ? null : Number(kpi.readCount),
        source: 'kpi',
        overriddenLocal: !!kr.statistic          // surfaced, not silently dropped
      };
    }
    if (kr.statistic) {
      return {
        statistical: true,
        statistic: kr.statistic,
        readCount: (kr.readCount === '' || kr.readCount == null) ? null : Number(kr.readCount),
        source: 'local',
        overriddenLocal: false
      };
    }
    return { statistical: false, statistic: null, readCount: null, source: 'none', overriddenLocal: false };
  }

  // Completeness of ONE entry against the expected sample size. Deliberately separate from the KPI's
  // pooled reading count: a 5-read experiment run twice is entry-complete (5 of 5) while the KPI sits
  // at n=10. Conflating the two makes pooling look like a bug.
  function readsComplete(n, readCount) {
    var have = Number(n) || 0;
    if (readCount == null || !isFinite(Number(readCount)) || Number(readCount) <= 0) {
      return { complete: have > 0, have: have, expected: null, short: 0, over: 0 };
    }
    var want = Number(readCount);
    return {
      complete: have >= want,
      have: have, expected: want,
      short: have < want ? (want - have) : 0,
      over: have > want ? (have - want) : 0
    };
  }

  // The number a criterion should be tested against, given an acceptance mode.
  // 'statistic' (default) tests the summary value; 'all'/'any' are per-read claims and return the
  // worst/best read for the comparison direction, so the caller's existing scalar comparison still works.
  function keyReadTestValue(summary, mode, direction) {
    if (!summary || !summary.n) return null;
    var m = mode || 'statistic';
    if (m === 'statistic') return summary.value;
    var down = (direction === 'down' || direction === 'decrease');
    if (m === 'all') return down ? summary.max : summary.min;   // the hardest read must still pass
    if (m === 'any') return down ? summary.min : summary.max;   // the easiest read may pass
    return summary.value;
  }

  // Materialise one entry as RAW readings for a KPI — N rows, not a reduced value.
  function buildStatReadings(kpiId, values, meta) {
    var xs = parseReads(values);
    var m = meta || {};
    var ts = m.timestamp != null ? m.timestamp : Date.now();
    var out = [];
    for (var i = 0; i < xs.length; i++) {
      var row = { id: 'UPD-' + kpiId + '-' + ts + '-' + i, kpiId: kpiId, value: xs[i], timestamp: ts, note: m.note || '' };
      if (m.src) row.src = m.src;
      out.push(row);
    }
    return out;
  }

  // ---- pulled KPIs (October 2026) -----------------------------------------------------------------
  // A pulled KPI is a statistical KPI whose readings are PULLED from other work instead of posted. Every
  // matching objective, key result, stage-gate, workstream, kanban tile, experiment or logic tree gives
  // one reading (its score, its days behind schedule, its state, a dated happening) and the KPI's
  // statistic runs over them. It then scores like any statistical KPI against its own target, so key
  // result and objective scores, gate readiness and auto-pass take it unchanged.
  //
  //   kpi.pull = { v: 1, each, measure, states: [], window, scope: { div, quarter, proj, owner, narrow },
  //                follow, items?: [itemId], exclude: [itemId], by, at }
  //   kpi.statistic   a number:  average | median | min | max | sum | stddev | cv | range,
  //                              countAbove | countBelow | shareAbove | shareBelow (against kpi.threshold)
  //                   a status:  share | count (of the items whose state is in pull.states)
  //                   dated:     count | perWeek (happenings within pull.window)
  //   scope.div       'all' (every division, any kind or unit: the default) | 'rd' | 'biz' (every division of
  //                   that kind) | 'unit:<unitId>' (every division in that unit) | one division id
  //   scope.quarter   'current' | 'next' (from today) | 'YYYYQn' | '' (any quarter)
  //   scope.proj / scope.owner   an initiative id / an owner's email ('' = any; any case, against one email or a list)
  //   scope.narrow    a workstream id (gates, workstreams), a board id (tiles), 'objId:tid' (experiments, trees)
  //   pull.window     'd7' | 'd30' | 'd90' | 'quarter' (so far): dated readings and days to finish
  //   pull.follow     false: only the items in pull.items count (the ones picked when it was saved)
  //
  // Never pulled: the KPI's own host (a key result's KPI never reads its own objective or key result, a
  // gate's target never reads its gate), so a KPI cannot read itself; a longer loop reads null. Waiting,
  // not zero: an item without a reading (no score yet, a gate not due, a parked tile, an experiment not
  // concluded…) is listed with the reason and left out, like an item left out by hand. A statistic over
  // nothing has no value, except a count of dated happenings, which is 0.
  //
  // A value needs every document the KPI reads, and today: the apps load every division's document (each
  // edits only its own kind), so a KPI anywhere can pull from any division. A page registers
  // setPullSource(fn), fn() -> { portfolio, docs: { divisionId: doc }, today (day count), todayIso }, and
  // every call reads it, whatever map it was handed. Without one, the map handed in is used, with today's
  // date. Results are kept on that source object: a page hands out a new one per render and after every change.
  var PULL_EPOCH = Date.UTC(2020, 0, 1);          // documents count days from 2020-01-01 (UTC)
  var PULL_SOURCE = null;
  var PULL_MEASURES = {                            // measure -> [the item it reads, the kind of reading]
    score: ['objective', 'number'], slip: ['objective', 'number'], health: ['objective', 'number'], status: ['objective', 'state'],
    krScore: ['keyResult', 'number'], krPace: ['keyResult', 'state'],
    daysLate: ['gate', 'number'], onTime: ['gate', 'state'], gateScore: ['gate', 'number'],
    wsShare: ['workstream', 'number'],
    finished: ['tile', 'state'], stageHealth: ['tile', 'state'], daysInStage: ['tile', 'number'],
    finishedIn: ['tile', 'event'], daysToFinish: ['tile', 'number'],
    concluded: ['experiment', 'event'], hypothesis: ['experiment', 'state'], expStatus: ['experiment', 'state'],
    daysRunning: ['experiment', 'number'],
    treeOutcome: ['tree', 'state'],
    // customer orders (November 9): see "orders as a source" below
    booked: ['order', 'number'], agreedIn: ['order', 'state'], paidInTerms: ['order', 'state'],
    shipOnTime: ['shipment', 'state'], unitsShipped: ['shipment', 'number'], cash: ['payment', 'number'],
    // more readings over orders (November 10, row 4 of the canvas): money, delivery and delays, requirements, volume
    valueShipped: ['shipment', 'number'], invoiced: ['order', 'number'], backlog: ['order', 'number'], owed: ['order', 'number'],
    overdue: ['order', 'number'], daysToPaid: ['order', 'number'], completeOnTime: ['order', 'state'], wdLate: ['order', 'number'],
    forecastSlip: ['order', 'number'], leadTime: ['order', 'number'], daysToAgree: ['order', 'number'],
    reqReading: ['order', 'number'], reqMet: ['order', 'state'], received: ['order', 'event'],
    // the product-type spec (November 14): a line's spec value, or one worked out from it
    spec: ['order', 'number'], specCalc: ['order', 'number'],
    // the two kinds (November 14, row 7): units on the POs; value, units and spec amounts made, shipped, delivered
    unitsOrdered: ['order', 'number'], valueMade: ['order', 'number'], unitsMade: ['order', 'number'], valueDelivered: ['order', 'number'],
    unitsDelivered: ['order', 'number'], specMade: ['order', 'number'], specShipped: ['order', 'number'], specDelivered: ['order', 'number']
  };
  var PULL_STATES = {                              // each status reading's states, and the default pick
    status: [['on-track', 'at-risk', 'off-track'], ['on-track']],
    krPace: [['on-track', 'at-risk', 'off-track'], ['on-track']],
    onTime: [['ontime', 'late', 'overdue'], ['ontime']],
    finished: [['finished', 'open'], ['finished']],
    stageHealth: [['on-track', 'at-risk', 'breached'], ['on-track']],
    hypothesis: [['confirmed', 'refuted', 'none'], ['confirmed']],
    expStatus: [['planned', 'in_progress', 'complete'], ['in_progress']],
    treeOutcome: [['success', 'pause', 'stop', 'open'], ['success']],
    agreedIn: [['within', 'late'], ['within']],
    paidInTerms: [['interms', 'late'], ['interms']],
    shipOnTime: [['ontime', 'late'], ['ontime']],
    completeOnTime: [['ontime', 'late'], ['ontime']],
    reqMet: [['met', 'missed'], ['met']]
  };
  var PULL_STATS = {
    number: ['average', 'median', 'min', 'max', 'sum', 'stddev', 'cv', 'range', 'countAbove', 'countBelow', 'shareAbove', 'shareBelow', 'count'],
    state: ['share', 'count', 'shareByValue'],
    event: ['count', 'perWeek']
  };
  var PULL_WINDOWS = { d7: 7, d30: 30, d90: 90 };

  function setPullSource(fn) { PULL_SOURCE = (typeof fn === 'function') ? fn : null; }
  function pullDayOfIso(iso) { if (!iso) return null; var t = Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? null : Math.round((t - PULL_EPOCH) / 86400000); }
  function pullIsoOfDay(d) { return d == null || !isFinite(d) ? '' : new Date(PULL_EPOCH + d * 86400000).toISOString().slice(0, 10); }
  function pullTodayNow() { var n = new Date(); return Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - PULL_EPOCH) / 86400000); }
  function pullHide(obj, key, val) {
    try { Object.defineProperty(obj, key, { value: val, enumerable: false, configurable: true, writable: true }); } catch (e) { obj[key] = val; }
  }
  // the source a value is read against: the page's, else the map handed in (and today)
  function pullSourceFor(execDocs) {
    if (PULL_SOURCE) {
      var s = null;
      try { s = PULL_SOURCE(); } catch (e) { s = null; }
      if (s && s.docs) return s;
    }
    if (execDocs && execDocs.__pullSrc) return execDocs.__pullSrc;
    var docs = {}, pf = execDocs ? execDocs[PORTFOLIO_KEY] : null;
    for (var k in execDocs) { if (execDocs.hasOwnProperty(k) && k !== PORTFOLIO_KEY) docs[k] = execDocs[k]; }
    var t = pullTodayNow();
    var src = { portfolio: pf || {}, docs: docs, today: t, todayIso: pullIsoOfDay(t) };
    if (execDocs) pullHide(execDocs, '__pullSrc', src);
    return src;
  }
  function pullCache(src) {
    if (!src.__pullCache) pullHide(src, '__pullCache', { em: null, casc: undefined, vals: {}, tgts: {}, busy: {}, depth: 0, cycle: false });
    return src.__pullCache;
  }
  // the map a pulled reading is worked out over: the portfolio, every document of the source and the specification
  // documents (December 9). A key result's or a gate's KPI can take its target from a model's or a product's
  // specification in Product spec; the page's source carries those apart (Calm: spec), and without them such a KPI
  // looked targetless, so an objective scored only through KPIs like that read as "no score" to a KPI pulling
  // objective scores, while its own pages scored it (okrFullMap and the pages' engine maps add them the same way).
  function pullEm(src, c) {
    if (!c.em) {
      var m = {}, k, sp = src.spec || {}, ds = src.docs || {};
      for (k in ds) if (ds.hasOwnProperty(k)) m[k] = ds[k];
      for (k in sp) if (sp.hasOwnProperty(k) && /^SPEC-/.test(k) && !m.hasOwnProperty(k)) m[k] = sp[k];
      c.em = withPortfolio(src.portfolio || {}, m); pullHide(c.em, '__pullSrc', src);
    }
    return c.em;
  }
  function pullCascade(src, c) {
    if (c.casc === undefined) { try { c.casc = cascade(src.portfolio || {}, pullEm(src, c), src.today); } catch (e) { c.casc = null; } }
    return c.casc;
  }
  function pullToday(src) { return (src.today != null && isFinite(src.today)) ? src.today : pullTodayNow(); }
  function pullTodayIso(src) { return src.todayIso || pullIsoOfDay(pullToday(src)); }

  // quarters, from an ISO date
  function pullQuarterOf(iso) {
    var y = +String(iso || '').slice(0, 4), m = +String(iso || '').slice(5, 7);
    return (y && m) ? y + 'Q' + (Math.floor((m - 1) / 3) + 1) : '';
  }
  function pullNextQuarter(q) {
    var m = /^(\d{4})Q([1-4])$/.exec(q || '');
    if (!m) return '';
    var y = +m[1], n = +m[2];
    return n === 4 ? (y + 1) + 'Q1' : y + 'Q' + (n + 1);
  }
  /* the quarters a KPI reads, { from, to } ('' both: any). "This quarter" is today's; on an objective whose quarter is
     over it is that quarter, so a Q4 key result still open in January doesn't start over with Q1's orders (December 22).
     scope.since: the quarter its key result began in, when it went on with a new objective (carryPull); "this quarter" is
     then everything since */
  function pullSpan(kpi, src) {
    var sc = (kpi && kpi.pull && kpi.pull.scope) || {}, now = pullQuarterOf(pullTodayIso(src)), own = pullObjQuarter(kpi, src);
    if (own && own < now) now = own;
    if (sc.quarter === 'next') { var nx = pullNextQuarter(now); return { from: nx, to: nx, now: now }; }
    if (sc.quarter !== 'current') return { from: sc.quarter || '', to: sc.quarter || '', now: now };
    return { from: sc.since && sc.since < now ? sc.since : now, to: now, now: now };
  }
  function pullObjQuarter(kpi, src) {
    if (!kpi || !kpi.objectiveId) return '';
    var c = pullCache(src), os = ((src.portfolio || {}).objectives) || [];
    if (!c.objQ) { c.objQ = {}; for (var i = 0; i < os.length; i++) if (os[i] && os[i].id) c.objQ[os[i].id] = os[i].quarter || ''; }
    var q = Object.prototype.hasOwnProperty.call(c.objQ, kpi.objectiveId) ? c.objQ[kpi.objectiveId] : '';
    return quarterIndex(q) == null ? '' : q;
  }
  function pullSpanDays(sp) {
    var a = sp.to ? quarterRange(sp.from) : null, z = sp.to ? quarterRange(sp.to) : null;
    return { start: a ? pullDayOfIso(a.start) : null, end: z ? pullDayOfIso(z.end) : null };
  }
  function pullInSpan(sp, q) { return !sp.to || (!!q && q >= sp.from && q <= sp.to); }
  // the window, as day counts: from (exclusive) to today (inclusive), and its length in weeks. The quarter so far: up to
  // its last day once it is over, and from where the key result began when it went on (pullSpan)
  function pullWindow(w, src, kpi) {
    var today = pullToday(src);
    if (w === 'quarter') {
      var sc = (kpi && kpi.pull && kpi.pull.scope) || {}, now = pullSpan(kpi, src).now;
      var d = pullSpanDays({ from: sc.since && sc.since < now ? sc.since : now, to: now }), start = d.start != null ? d.start : today, end = d.end != null ? Math.min(today, d.end) : today;
      return { key: 'quarter', from: start - 1, to: end, days: end - start + 1, weeks: (end - start + 1) / 7, quarter: now, since: sc.since && sc.since < now ? sc.since : '', over: now < pullQuarterOf(pullTodayIso(src)) };
    }
    var n = PULL_WINDOWS[w] || 30;
    return { key: PULL_WINDOWS[w] ? w : 'd30', from: today - n, to: today, days: n, weeks: n / 7 };
  }
  function pullInWindow(win, d) { return d != null && d > win.from && d <= win.to; }

  // which objectives the KPI reads, in unit order, then division order, then objective order
  function pullObjectives(kpi, src) {
    var P = src.portfolio || {}, pull = kpi.pull || {}, sc = pull.scope || {}, docs = src.docs || {};
    var units = P.units || [], uRank = {};
    for (var u = 0; u < units.length; u++) if (units[u] && units[u].id) uRank[units[u].id] = (units[u].order != null && isFinite(units[u].order)) ? Number(units[u].order) : u;
    var divs = P.divisions || [], kindOf = {}, unitOf = {}, rank = {};
    for (var i = 0; i < divs.length; i++) {
      var d = divs[i];
      if (!d || !d.id) continue;
      kindOf[d.id] = divisionKind(d);
      unitOf[d.id] = d.unitId || '';
      rank[d.id] = [d.unitId && uRank[d.unitId] != null ? uRank[d.unitId] : 1e6, (d.order != null && isFinite(d.order)) ? Number(d.order) : i];
    }
    var objs = P.objectives || [];
    var dv = String(sc.div || 'all');                                 // 'all': every division, of every kind and unit
    var unit = dv.indexOf('unit:') === 0 ? dv.slice(5) : null;
    var want = pullSpan(kpi, src);
    var owner = String(sc.owner || '').trim().toLowerCase();
    var out = [], projBr = null;
    for (var j = 0; j < objs.length; j++) {
      var o = objs[j];
      if (!o || !o.id || !docs[o.divisionId]) continue;            // a division whose document this page doesn't have
      if (unit != null) { if (unitOf[o.divisionId] !== unit) continue; }
      else if (dv === 'rd' || dv === 'biz') { if ((kindOf[o.divisionId] || 'rd') !== dv) continue; }
      else if (dv !== 'all' && o.divisionId !== dv) continue;
      if (!pullInSpan(want, o.quarter)) continue;
      /* the project and every project under it, as its objective score reads them (December 17, E-2 A): one tentative or
         dropped by a record of its own stays out, with all under it */
      if (sc.proj && !(projBr || (projBr = initBranch(P, sc.proj, function (x) { return !ownOut(P, 'initiative', x.id); })))[o.initiativeId]) continue;
      if (sc.proj ? ownOut(P, 'objective', o.id) : !isCommitted(P, 'objective', o.id)) continue;   // tentative goals stay out; a project's own, with it
      if (owner) {
        var own = ownersOf(o), hit = false;                            // one email (older records) or a list
        for (var q = 0; q < own.length; q++) if (String(own[q]).trim().toLowerCase() === owner) hit = true;
        if (!hit) continue;
      }
      out.push(o);
    }
    out.sort(function (a, b) {                                        // unit order, then division order, as the apps list them
      var ra = rank[a.divisionId] || [1e9, 1e9], rb = rank[b.divisionId] || [1e9, 1e9];
      return (ra[0] - rb[0]) || (ra[1] - rb[1]) || ((a.order || 0) - (b.order || 0));
    });
    return out;
  }
  function pullByOrder(a, b) { return (a.order || 0) - (b.order || 0); }

  // a logic tree's ending: the recorded outcomes followed from its root to a terminal (as the Experiments tab)
  function pullIsSentinel(rid) { return rid === 'other' || rid === 'inconclusive'; }
  function pullTreeEnd(tree) {
    var exps = (tree && tree.experiments) || {}, ids = Object.keys(exps), hasParent = {};
    for (var i = 0; i < ids.length; i++) {
      var e = exps[ids[i]] || {}, rs = e.possible_results || [];
      for (var j = 0; j < rs.length; j++) { var nx = rs[j].next_experiment_ids || []; for (var k = 0; k < nx.length; k++) hasParent[nx[k]] = 1; }
      var ao0 = e.actual_outcome;
      if (ao0 && pullIsSentinel(ao0.result_id)) { var sx = ao0.next_experiment_ids || []; for (var m = 0; m < sx.length; m++) hasParent[sx[m]] = 1; }
    }
    var roots = ids.filter(function (id) { return !hasParent[id]; });
    var root = roots.length === 1 ? roots[0] : (tree.root_experiment_id && exps[tree.root_experiment_id] ? tree.root_experiment_id : (roots[0] || null));
    var seen = {}, cur = root;
    while (cur && !seen[cur]) {
      seen[cur] = 1;
      var x = exps[cur];
      if (!x || !x.actual_outcome) return null;
      var ao = x.actual_outcome, term = null, next = null;
      if (pullIsSentinel(ao.result_id)) { term = ao.terminal || null; next = (ao.next_experiment_ids || [])[0] || null; }
      else {
        var r = null, prs = x.possible_results || [];
        for (var p = 0; p < prs.length; p++) if (prs[p].id === ao.result_id) r = prs[p];
        term = r ? r.terminal || null : null;
        next = r ? (r.next_experiment_ids || [])[0] || null : null;
      }
      if (term && term.type) {
        var tt = (tree.terminal_types || {})[term.type] || {};
        var kind = tt.kind || (term.type === 'target_achieved' ? 'success' : term.type === 'conduct_fmea' ? 'pause' : 'stop');
        return { kind: kind, type: term.type, label: tt.label || term.label || term.type, at: x.code || cur };
      }
      cur = next;
    }
    return null;
  }

  // every item the KPI's scope matches: { id, kind, name, divId, objId, objName, quarter, host }
  function pullItems(kpi, src, objs) {
    var pull = kpi.pull || {}, each = pull.each, narrow = (pull.scope && pull.scope.narrow) || '', docs = src.docs || {};
    var out = [];
    function add(o, x) {
      x.divId = o.divisionId; x.objId = o.id; x.objName = o.statement || o.id; x.quarter = o.quarter || '';
      x.host = (x.id === kpi.hostId) || (kpi.hostType === 'keyResult' && x.kind === 'objective' && x.id === kpi.objectiveId);
      out.push(x);
    }
    /* an objective closed at its quarter's end keeps copies of the work that went on (continueObjective). Work counts once:
       finished, in the quarter it was finished in; unfinished, where it goes on, or as it stood when only the closed one is
       read (so one objective closing moves no other's result for that quarter) */
    var read = {};
    for (var r = 0; r < objs.length; r++) read[objs[r].id] = 1;
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], doc = docs[o.divisionId] || {}, on = !!(o.continuedIn && read[o.continuedIn]);
      if (each === 'objective') add(o, { id: o.id, kind: 'objective', name: o.statement || o.id });
      else if (each === 'keyResult') {
        (doc.keyResults || []).forEach(function (kr) { if (kr && kr.objectiveId === o.id) add(o, { id: kr.id, kind: 'keyResult', name: kr.statement || kr.id }); });
      } else if (each === 'gate') {
        (doc.stageGates || []).filter(function (g) { return g && g.objectiveId === o.id && (!narrow || liveIdOf(g.setId) === narrow) && !(isCopyId(g.id) ? on && g.actualDate == null : o.continues && g.actualDate != null && passedBefore(doc, g.id)); })
          .sort(function (a, b) { var pa = a.plannedDate == null ? 1e9 : a.plannedDate, pb = b.plannedDate == null ? 1e9 : b.plannedDate; return (pa - pb) || pullByOrder(a, b); })
          .forEach(function (g) { add(o, { id: g.id, kind: 'gate', name: g.name || g.id }); });
      } else if (each === 'workstream') {
        (doc.stageGateSets || []).filter(function (s) { return s && s.objectiveId === o.id && (!narrow || liveIdOf(s.id) === narrow); }).sort(pullByOrder)
          .forEach(function (s) { add(o, { id: s.id, kind: 'workstream', name: s.name || s.id }); });
      } else if (each === 'tile') {
        (doc.boards || []).filter(function (b) { return b && b.objectiveId === o.id && (!narrow || liveIdOf(b.id) === narrow); }).forEach(function (b) {
          (b.tiles || []).forEach(function (t) { if (t && !(t.went && on)) add(o, { id: liveIdOf(b.id) + '/' + t.id, kind: 'tile', name: t.name || t.id, boardId: b.id, tileId: t.id, boardName: b.name || b.id }); });
        });
      } else if (each === 'experiment' || each === 'tree') {
        var bag = (doc.etbTrees || {})[o.id];
        if (!bag) continue;
        etbTreesOf(bag).trees.forEach(function (t) {
          var tk = (t.went && o.continuedIn ? o.continuedIn : o.id) + ':' + (t.tid || 't_main');
          if (narrow && tk !== narrow) return;
          var tname = t.name || t.title || 'Logic tree', exps = t.experiments || {};
          if (each === 'tree') { if (!(t.went && on)) add(o, { id: tk, kind: 'tree', name: tname }); return; }
          var old = o.continues ? treeBefore(doc, o.continues, t.tid) : null;
          Object.keys(exps).forEach(function (eid) {
            var e = exps[eid] || {}, was = old ? old[eid] : null;
            if (t.went ? on && e.status !== 'complete' : was && was.status === 'complete') return;
            add(o, { id: tk + ':' + eid, kind: 'experiment', name: ((e.code ? e.code + ' ' : '') + (e.name || '')).trim() || eid, treeName: tname });
          });
        });
      }
    }
    return out;
  }
  // had this gate passed when the objective before closed? (its copy there had)
  function passedBefore(doc, id) {
    var gs = doc.stageGates || [];
    for (var i = 0; i < gs.length; i++) if (gs[i] && gs[i].actualDate != null && isCopyId(gs[i].id) && liveIdOf(gs[i].id) === id) return true;
    return false;
  }
  // the experiments of a logic tree as they stood when the objective before closed, or null
  function treeBefore(doc, objId, tid) {
    var bag = (doc.etbTrees || {})[objId], t = bag ? etbTreeById(bag, tid) : null;
    return t && t.went ? t.experiments || {} : null;
  }
  // find what an item points at again (items carry ids only, never live records)
  function pullRecord(it, src) {
    var doc = (src.docs || {})[it.divId] || {}, i;
    if (it.kind === 'objective') { var os = (src.portfolio || {}).objectives || []; for (i = 0; i < os.length; i++) if (os[i].id === it.id) return os[i]; return null; }
    if (it.kind === 'keyResult') { var krs = doc.keyResults || []; for (i = 0; i < krs.length; i++) if (krs[i].id === it.id) return krs[i]; return null; }
    if (it.kind === 'gate') { var gs = doc.stageGates || []; for (i = 0; i < gs.length; i++) if (gs[i].id === it.id) return gs[i]; return null; }
    if (it.kind === 'workstream') { var ss = doc.stageGateSets || []; for (i = 0; i < ss.length; i++) if (ss[i].id === it.id) return ss[i]; return null; }
    if (it.kind === 'tile') {
      var bs = doc.boards || [], tid = it.tileId != null ? it.tileId : it.id.slice(it.boardId.length + 1);
      for (i = 0; i < bs.length; i++) if (bs[i].id === it.boardId) {
        var ts = bs[i].tiles || [];
        for (var j = 0; j < ts.length; j++) if (ts[j].id === tid) return { tile: ts[j], board: bs[i] };
      }
      return null;
    }
    if (it.kind === 'experiment' || it.kind === 'tree') {
      var parts = it.id.split(':'), bag = (doc.etbTrees || {})[it.objId];
      if (!bag) return null;
      var tree = etbTreeById(bag, parts[1]) || (parts[1] === 't_main' ? etbActiveTree(bag) : null);
      if (!tree) return null;
      if (it.kind === 'tree') return tree;
      return (tree.experiments || {})[parts.slice(2).join(':')] || null;
    }
    return null;
  }
  function pullBandState(s) { var b = band(s); return b === 'no-band' ? null : b; }

  // one item's reading: { counts, num | state, why (when it waits), det (what the screens show) }
  function pullEval(it, measure, src, c, win) {
    var no = function (why, det) { return { counts: false, why: why, det: det || {} }; };
    if (it.ord) return pullOrderEval(it, measure, src, c);
    var rec = pullRecord(it, src);
    if (!rec) return no('missing');
    var em = pullEm(src, c), today = pullToday(src), todayIso = pullTodayIso(src);
    switch (measure) {
      case 'score': case 'status': {
        var s = objectiveScore(rec.id, em);
        if (s == null) return no('noScore');
        return measure === 'score' ? { counts: true, num: s, det: { score: s } } : { counts: true, state: pullBandState(s), det: { score: s } };
      }
      case 'slip': {
        var casc = pullCascade(src, c);
        var sl = casc && casc.objectiveScheduleSlip ? casc.objectiveScheduleSlip[rec.id] : null;
        if (sl == null) return no(objectiveEndState(((src.docs || {})[rec.divisionId] || {}).objectiveState, rec.id) ? 'ended' : 'noDates');
        return { counts: true, num: sl, det: { slip: sl } };
      }
      case 'health': {
        var hv = objectiveGateReadiness(rec.id, em, today);
        return hv == null ? no('noWorkstreams') : { counts: true, num: hv, det: { health: hv } };
      }
      case 'krScore': {
        var ks = keyResultScore(rec.id, em);
        return ks == null ? no('noScore') : { counts: true, num: ks, det: { score: ks } };
      }
      case 'krPace': {
        var obj = null, os = (src.portfolio || {}).objectives || [];
        for (var oi = 0; oi < os.length; oi++) if (os[oi].id === rec.objectiveId) obj = os[oi];
        var p = keyResultPace(rec.id, obj, em, today);
        if (!p || p.band === 'no-band') return no('noScore');
        return { counts: true, state: p.band, det: { score: p.attainment } };
      }
      case 'daysLate': case 'onTime': {
        var cls = classifyGate(rec, today), ref = rec.baselineDate != null ? rec.baselineDate : rec.plannedDate;
        var det = { cls: cls, planned: rec.plannedDate, actual: rec.actualDate, ref: ref };
        if (cls === 'pending') return no(rec.plannedDate != null ? 'notDue' : 'noDate', det);
        var late = cls === 'passed-late' ? rec.actualDate - ref : cls === 'overdue' ? today - rec.plannedDate : 0;
        det.late = late;
        if (measure === 'daysLate') return { counts: true, num: late, det: det };
        return { counts: true, state: cls === 'passed' ? 'ontime' : cls === 'passed-late' ? 'late' : 'overdue', det: det };
      }
      case 'gateScore': {
        var gsv = stageGateScore(rec.id, em);
        return gsv == null ? no('noTargets') : { counts: true, num: gsv, det: { score: gsv } };
      }
      case 'wsShare': {
        var ws = setScore(rec.id, em, today);
        return ws == null ? no('noGates') : { counts: true, num: ws, det: { share: ws } };
      }
      case 'finished': case 'stageHealth': case 'daysInStage': case 'finishedIn': case 'daysToFinish': {
        var t = rec.tile, b = rec.board, cols = b.columns || [], last = cols.length ? cols[cols.length - 1].id : null;
        var colName = null;
        for (var ci = 0; ci < cols.length; ci++) if (cols[ci].id === t.col) colName = cols[ci].name || cols[ci].id;
        var tdet = { col: colName, colId: t.col || null };
        if (tileInBacklog(t)) return no('parked', tdet);
        var fin = last != null && t.col === last;
        var finDay = fin ? pullDayOfIso(t.enteredCol) : null;
        tdet.fin = fin; tdet.finDay = finDay;
        if (measure === 'finished') return { counts: true, state: fin ? 'finished' : 'open', det: tdet };
        if (measure === 'finishedIn' || measure === 'daysToFinish') {
          if (!fin) return no('notFinished', tdet);
          if (finDay == null) return no('noFinishDate', tdet);         // finished, but when isn't recorded
          if (!pullInWindow(win, finDay)) return no('beforeWindow', tdet);
          if (measure === 'finishedIn') return { counts: true, det: tdet };
          var st = pullDayOfIso(t.startDate);
          tdet.startDay = st;
          if (st == null) return no('noStart', tdet);
          return { counts: true, num: finDay - st, det: tdet };
        }
        if (fin) return no('finished', tdet);
        var lane = null, lanes = b.swimlanes || [];
        for (var li = 0; li < lanes.length; li++) if (lanes[li].id === t.lane) lane = lanes[li];
        var hh = tileHealth(t, lane, todayIso);
        tdet.daysInCol = hh.daysInCol;
        if (measure === 'daysInStage') return { counts: true, num: hh.daysInCol, det: tdet };
        return { counts: true, state: hh.status, det: tdet };
      }
      case 'expStatus': case 'concluded': case 'hypothesis': case 'daysRunning': {
        var e = rec, est = e.status || 'planned';
        var cd = pullDayOfIso(e.completed_date), pd = pullDayOfIso(e.planned_date);
        var edet = { status: est, completedDay: cd, plannedDay: pd };
        if (measure === 'expStatus') return { counts: true, state: est === 'in_progress' || est === 'complete' ? est : 'planned', det: edet };
        if (measure === 'daysRunning') {
          if (est !== 'in_progress') return no('notRunning', edet);
          if (pd == null) return no('noPlannedStart', edet);
          if (pd > today) return no('notStarted', edet);               // in progress ahead of its planned start
          return { counts: true, num: today - pd, det: edet };
        }
        if (est !== 'complete') return no('notConcluded', edet);
        if (measure === 'hypothesis') {
          var v = e.hypothesis_verdict === 'confirmed' || e.hypothesis_verdict === 'refuted' ? e.hypothesis_verdict : 'none';
          edet.inconclusive = !!(e.actual_outcome && e.actual_outcome.result_id === 'inconclusive');
          return { counts: true, state: v, det: edet };
        }
        if (cd == null) return no('noCompletion', edet);
        return pullInWindow(win, cd) ? { counts: true, det: edet } : no('beforeWindow', edet);
      }
      case 'treeOutcome': {
        var end = pullTreeEnd(rec);
        return end ? { counts: true, state: end.kind, det: { end: end } } : { counts: true, state: 'open', det: { end: null } };
      }
    }
    return no('unknown');
  }

  // the statistic over the counted readings
  // w (state readings): { k, n } the weights of the items picked and of all counted; shareByValue is k over n
  function pullStatistic(kind, stat, xs, k, n, win, w) {
    if (kind === 'event') return stat === 'perWeek' ? (win.weeks > 0 ? k / win.weeks : null) : k;
    if (kind === 'state') {
      if (!n) return null;
      if (stat === 'count') return k;
      if (stat === 'shareByValue') return w && w.n > 0 ? 100 * w.k / w.n : null;
      return 100 * k / n;
    }
    if (!xs.length) return null;
    switch (stat) {
      case 'countAbove': case 'countBelow': return k;
      case 'shareAbove': case 'shareBelow': return 100 * k / xs.length;
      case 'sum': return statSum(xs);
      case 'count': return xs.length;
    }
    return computeStat(stat, xs);
  }

  // pulledResult(kpi, src?, opts?) -> { value, n, k, kind, measure, stat, thr, states, win, items } | null
  //   items: [{ id, kind, name, divId, objId, objName, quarter, counts, num?, state?, hit, why?, det, host, hand }]
  //   opts.fresh: compute without the cache (a draft being edited)
  // ---- orders as a source (November 9, "Sales & Execution: linking orders", Patch 3) -------------------------
  // A key result can read the customer orders themselves, so nobody posts readings for it. The page hands in the
  // Orders document as src.orders (Calm's C.pullSource); without it (the Hub, the broker) these read no value.
  // Calm's kit/orders.js is the reference these rules mirror, and its tests compare the two.
  //   each 'order'     booked (its value, dated when the PO arrived; summed), agreedIn (Technical agreement done,
  //                    approval included, within pull.n working days of the PO, 2 by default: within | late; the
  //                    first agreement counts, so a change that reopens it later doesn't; not agreed yet, late once
  //                    past them and waiting before), paidInTerms (the invoice paid in full by its due date: interms |
  //                    late; unpaid, late once due and waiting before; dated by the due date)
  //   each 'shipment'  shipOnTime (on or before the agreed ship date, else the date asked: ontime | late),
  //                    unitsShipped (units in it, catalog products and custom items; summed)
  //   each 'payment'   cash (its amount; summed)
  //   scope.orders     'taken' (the KPI's objective takes them) | 'delivered' (it delivers them) | 'all' (default)
  //   scope.product    a product id: orders with a line of it ('' any)
  //   scope.quarter    as for work ('current' | 'next' | 'YYYYQn' | ''), against each item's date
  //   scope.type       a product type (membrane | ccm | uccm | mea | stack | system): orders with a line of it ('' any)
  //   scope.spec       { kind, key, axis?, v, def?, opts? }: orders with a line of that type whose spec value is v (a
  //                    size's number on its axis, V for one; a choice's value, def when unset or not in opts; a flag's
  //                    true or false), as kit/orders.js specFilters gives it
  // The product-type spec (November 14): each order line has a type (line.kind, else its product's kind in Planning)
  // and that type's spec (line.spec: sizes as { V } or { L, W, H, T, M } with tol, a choice as its value, a flag).
  //   each 'order'     spec (each line of a type picked, its spec value: { kind, key, axis }), specCalc (each line of
  //                    a type picked, a value worked out from its spec, as the order sheet works it out: m², areas,
  //                    metal, rated current, hydrogen, water: { kind, calc }); pull.fields, a value per type (several
  //                    types read as one, as membrane m² on membrane and CCM orders; pull.field, one, before them);
  //                    dated by the PO, a line without the value waits ("noSpec"); no target from the orders. A Total
  //                    counts every unit: one unit's value × the units on its line (its rolls for roll goods, else its
  //                    quantity; none, it waits, "noQty"); a value for the line in all (m² for the order, test cells)
  //                    counts once, and every other statistic reads one value a line
  // The two kinds (November 14, row 7): on the POs (what the POs ask for, when each arrives: booked, received,
  // unitsOrdered, spec) or delivering them (how much of it has reached a stage, against what the POs received in the
  // period ask for: the figure on the POs gives, November 18):
  //   each 'order'     unitsOrdered (the units on its PO, dated by the PO); valueMade, unitsMade, valueDelivered,
  //                    unitsDelivered (each order: its value or units made or delivered in the period); specMade,
  //                    specShipped, specDelivered (each line of the types picked, as spec: its amount made, shipped
  //                    or delivered in the period). Made: technical's count in each update, kept with its date
  //                    (line.made.log [{ on, count }]; before it, the count as of its update), never less than what
  //                    has shipped; shipped: each shipment; delivered: the shipped units once the delivery is accepted;
  //                    each at most the line's quantity. An order (or line) is listed when its PO arrived in the
  //                    period (any time: every PO, dated or not) or it reached the stage in it; its target, left
  //                    blank, is what those POs ask for, as on the POs counts it (Corey, November 18: "These numbers
  //                    should be the same")
  // Cancelled orders never count.
  var PULL_ORDER_EACH = { order: 1, shipment: 1, payment: 1 };
  var ORD_SPEC_MS = { spec: 1, specCalc: 1, specMade: 1, specShipped: 1, specDelivered: 1 };
  // delivering them: [amount, stage] (November 14, row 7)
  var ORD_PROG = { valueMade: ['value', 'made'], unitsMade: ['units', 'made'], valueDelivered: ['value', 'delivered'], unitsDelivered: ['units', 'delivered'],
    specMade: ['spec', 'made'], specShipped: ['spec', 'shipped'], specDelivered: ['spec', 'delivered'] };
  var ORD_KINDS = { membrane: 1, ccm: 1, uccm: 1, mea: 1, stack: 1, system: 1 };
  var ORD_F = 96485.33212, ORD_MH2 = 2.01588, ORD_MH2O = 18.01528;   // kit/orders.js FARADAY, M_H2, M_H2O
  // values for the line in all, not one unit's (kit/orders.js specNumFields and calcFields, per 'line')
  var ORD_LINE_SPEC = { rolls: 1, testCells: 1 }, ORD_LINE_CALC = { m2: 1, memM2: 1, anG: 1, caG: 1, powerOrder: 1, h2Order: 1 };
  var ORD_EPOCH_DOW = 3;                                       // day 0, 2020-01-01, was a Wednesday
  function ordNum(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  /* delivered: received and not rejected (November 13: a rejection leaves Delivered open), as kit/orders.js */
  function ordDelivered(o) { return !!(o && o.acceptance && ordNum(o.acceptance.on) != null && o.acceptance.verdict !== 'rejects'); }
  function ordIsWd(d) { var w = (((d % 7) + 7) % 7 + ORD_EPOCH_DOW) % 7; return w !== 0 && w !== 6; }
  // working days from a to b: b counted, a not; negative when b is earlier (kit/orders.js wdBetween)
  function ordWdBetween(a, b) {
    if (ordNum(a) == null || ordNum(b) == null) return null;
    if (a === b) return 0;
    var s = b > a ? 1 : -1, n = 0, d = a, g = 0;
    while (d !== b && g < 20000) { d += s; g++; if (ordIsWd(d)) n += s; }
    return n;
  }
  function ordAnswered(o) { var a = o && o.agreement; return !!(a && (a.answer === 'agree' || a.answer === 'deviate')); }
  // the ship date the order is held to: the agreed one once it holds (no later than asked, a tentative date, or the
  // customer accepted it), else the date asked (kit/orders.js committedShip)
  function ordCommittedShip(o) {
    var asked = ordNum(o && o.shipBy), a = ordAnswered(o) ? o.agreement : null, agreed = a ? ordNum(a.shipOn) : null;
    if (agreed == null) return asked;
    if (asked == null || agreed <= asked || o.firmness === 'tentative' || a.customer === 'accepted') return agreed;
    return asked;
  }
  /* the PO number (TAM-MEM-1052 once given, November 13), as kit/orders.js labels it */
  function ordLabel(o) { return (typeof o.ref === 'string' && o.ref ? o.ref : ordNum(o.no) != null ? 'PO-' + o.no : 'New order') + (o.customer ? ' · ' + o.customer : ''); }
  function ordValue(o) {
    var v = 0;
    (o.lines || []).forEach(function (l) { var q = ordNum(l && l.qty), p = ordNum(l && l.unitPrice); if (q != null && p != null) v += Math.round(q * p * 100) / 100; });
    return Math.round(v * 100) / 100;
  }
  // units in a shipment: its lines of a catalog product or a custom item (kit/orders.js isUnitLine), or everything
  // when the order has none
  function ordUnitLine(l) { return !!(l && (l.productId || l.modelId || l.custom === true)); }
  function ordShipUnits(o, s) {
    var byId = {}, units = 0, all = 0, prod = false;
    (o.lines || []).forEach(function (l) { if (l && l.id) { byId[l.id] = l; if (ordUnitLine(l)) prod = true; } });
    (s.lines || []).forEach(function (x) { var q = ordNum(x && x.qty) || 0, l = byId[x && x.lineId]; all += q; if (ordUnitLine(l)) units += q; });
    return prod ? units : all;
  }
  // a total of an area or volume (November 14): the units a shipment carries on the requirement's lines (those it
  // names, else every line; product lines, else every line, as its targets count readings), the lines' unit when
  // they share one, and the area (or volume) of one unit: the average of the readings its target has now
  function ordReqLineMap(o, q) {
    var ids = q && Array.isArray(q.lineIds) ? q.lineIds : null, by = {}, prod = false;
    (o.lines || []).forEach(function (l) { if (l && l.id && (!ids || ids.indexOf(l.id) >= 0)) { by[l.id] = l; if (ordUnitLine(l)) prod = true; } });
    return { by: by, prod: prod };
  }
  function ordShipReqUnits(o, s, q) {
    var lm = ordReqLineMap(o, q), units = 0, all = 0;
    (s && s.lines || []).forEach(function (x) { var l = x && lm.by[x.lineId]; if (!l) return; var n = ordNum(x.qty) || 0; all += n; if (ordUnitLine(l)) units += n; });
    return lm.prod ? units : all;
  }
  function ordReqUnitWord(o, q) {
    var lm = ordReqLineMap(o, q), us = [];
    for (var id in lm.by) if (lm.by.hasOwnProperty(id) && (!lm.prod || ordUnitLine(lm.by[id]))) { var u = String(lm.by[id].unit || ''); if (us.indexOf(u) < 0) us.push(u); }
    return us.length === 1 ? us[0] : '';
  }
  // does a KPI total an area or volume: a requirement reading of a dimension's area or volume, its statistic Total?
  function ordAreaTotal(kpi) {
    var p = kpi && kpi.pull, r = p && p.req;
    if (!p || p.measure !== 'reqReading' || p.each !== 'order' || !r || typeof r !== 'object' || r.all || (r.part !== 'A' && r.part !== 'V')) return false;
    return (PULL_STATS.number.indexOf(kpi.statistic) >= 0 ? kpi.statistic : PULL_STATS.number[0]) === 'sum';
  }
  function ordUnitMean(k, kAll, em) {
    var ups = currentBatchReadings(readingsFor(readingSourceId(k, kAll), em)), s = 0, n = 0;
    for (var i = 0; i < ups.length; i++) {
      var r = ups[i];
      if (!r || r.value == null || r.value === '' || !isFinite(Number(r.value))) continue;
      s += Number(r.value); n++;
    }
    return n ? s / n : null;
  }
  // the day payments first covered the invoice
  function ordPaidOn(o) {
    var amt = o.invoice ? ordNum(o.invoice.amount) : null;
    if (amt == null) return null;
    var ps = (o.payments || []).filter(function (p) { return p && ordNum(p.on) != null; }).slice().sort(function (a, b) { return a.on - b.on; });
    for (var i = 0, sum = 0; i < ps.length; i++) { sum += ordNum(ps[i].amount) || 0; if (sum >= amt - 0.005) return ps[i].on; }
    return null;
  }
  function ordAgreeStep(o) { return (o.steps || []).filter(function (s) { return s && s.done === 'answer'; })[0] || null; }
  // the agreement step skipped by hand, or on its own for catalog items with no requirements (kit/orders.js stepState)
  /* skipped by hand, or a From stock order with nothing asked beyond the catalog: no requirement typed in (checks made
     from the spec are the type's own, November 13) and no spec value off the catalog, as kit/orders.js needsAgreement */
  function ordAgreeSkipped(o, st) { return !!(st.skipped && typeof st.skipped === 'object') || !!(st.skipCatalog && !(o.requirements || []).some(function (q) { return q && !q.fromSpec; }) && !o.offCatalog && !o.agreement); }
  // the day the order was first agreed: an answer of agree or agree with deviations, once approved when its step
  // names an approver (then the day of the approval); answers a change reopened since are in pastAgreements
  function ordAgreedOn(o, st) {
    var appr = !!(st && st.approver && typeof st.approver === 'object' && st.approver.kind);
    var all = (Array.isArray(o.pastAgreements) ? o.pastAgreements : []).concat(o.agreement ? [o.agreement] : []);
    for (var i = 0; i < all.length; i++) {
      var a = all[i];
      if (!a || typeof a !== 'object' || (a.answer !== 'agree' && a.answer !== 'deviate')) continue;
      if (!appr) { if (ordNum(a.on) != null) return a.on; continue; }
      if (a.approval && typeof a.approval === 'object' && a.approval.state === 'approved' && ordNum(a.approval.on) != null) return a.approval.on;
    }
    return null;
  }
  /* ---- more readings over orders (November 10): money, delivery and delays, requirements, volume ---- */
  // the units shipped of each line, by line id (kit/orders.js shippedOf)
  function ordShippedOf(o) {
    var got = {};
    (o.shipments || []).forEach(function (s) { ((s && s.lines) || []).forEach(function (x) { if (x && x.lineId) got[x.lineId] = (got[x.lineId] || 0) + (ordNum(x.qty) || 0); }); });
    return got;
  }
  // the day the order shipped complete, every line in full: its latest shipment (kit/orders.js shipInfo all, last)
  function ordCompleteOn(o) {
    var got = ordShippedOf(o), ls = (o.lines || []).filter(function (l) { return l && (ordNum(l.qty) || 0) > 0; });
    if (!ls.length || !ls.every(function (l) { return (got[l.id] || 0) >= l.qty - 1e-9; })) return null;
    var last = null;
    (o.shipments || []).forEach(function (s) { if (s && ordNum(s.on) != null && (last == null || s.on > last)) last = s.on; });
    return last;
  }
  function ordLineTotal(q, p) { return q != null && p != null ? Math.round(q * p * 100) / 100 : 0; }
  // a shipment's lines at the order's prices
  function ordShipValue(o, s) {
    var byId = {}, v = 0;
    (o.lines || []).forEach(function (l) { if (l && l.id) byId[l.id] = l; });
    ((s && s.lines) || []).forEach(function (x) { var l = byId[x && x.lineId]; if (l) v += ordLineTotal(ordNum(x.qty), ordNum(l.unitPrice)); });
    return Math.round(v * 100) / 100;
  }
  // the order's value shipped so far, no line past its quantity
  function ordShippedValue(o) {
    var got = ordShippedOf(o), v = 0;
    (o.lines || []).forEach(function (l) { var q = ordNum(l && l.qty); if (q != null) v += ordLineTotal(Math.min(q, got[l.id] || 0), ordNum(l.unitPrice)); });
    return Math.round(v * 100) / 100;
  }
  function ordPaidSum(o) { return (o.payments || []).reduce(function (a, p) { return a + ((p && ordNum(p.amount)) || 0); }, 0); }
  // what is still owed on the invoices sent (kit/orders.js balance); null with none sent
  function ordBalance(o) {
    if (ordHasPlan(o)) {
      var amts = ordMsAmounts(o), al = ordAllocate(o), sent = false, b = 0;
      ordPlanOf(o).forEach(function (m) { if (ordSent(m)) { sent = true; b += amts[m.id] - (al.paid[m.id] || 0); } });
      return sent ? ordR2(b) : null;
    }
    return o.invoice && ordNum(o.invoice.amount) != null ? Math.round((o.invoice.amount - ordPaidSum(o)) * 100) / 100 : null;
  }
  // ---- payment schedules (November 13, Patch 3, board 5.6): o.payPlan [{ id, share (percent), at (the step that sends
  // its invoice), invoice? }], each milestone its own invoice, its share of the order's value (the last one not sent
  // takes what is left); a payment names the invoice it pays (invoiceId). kit/orders.js is the reference (planOf,
  // msAmounts, allocate, invoices) and its tests compare the two.
  function ordIsRec(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function ordR2(x) { return Math.round(x * 100) / 100; }
  function ordPlanOf(o) { return o && Array.isArray(o.payPlan) ? o.payPlan.filter(ordIsRec) : []; }
  function ordHasPlan(o) { return ordPlanOf(o).length > 0; }
  function ordSent(m) { return ordIsRec(m) && ordIsRec(m.invoice) && ordNum(m.invoice.on) != null ? m.invoice : null; }
  function ordMsAmounts(o) {
    var ms = ordPlanOf(o), V = ordR2(ordValue(o)), out = {}, lastOpen = -1;
    ms.forEach(function (m, k) { var inv = ordSent(m); out[m.id] = inv && ordNum(inv.amount) != null ? inv.amount : ordR2(V * (ordNum(m.share) || 0) / 100); if (!inv) lastOpen = k; });
    if (lastOpen >= 0 && Math.abs(ms.reduce(function (a, m) { return a + (ordNum(m.share) || 0); }, 0) - 100) <= 0.01) {
      var others = ms.reduce(function (a, m, k) { return a + (k === lastOpen ? 0 : out[m.id]); }, 0);
      out[ms[lastOpen].id] = Math.max(0, ordR2(V - others));
    }
    return out;
  }
  // the payments against the invoices sent: each pays the one it names first, then (as does one naming none) the
  // oldest still open; undated payments wait. before: only payments dated before that day (null: all)
  function ordAllocate(o, before) {
    var sent = [], left = {}, paid = {}, paidOn = {}, ps = [];
    ordPlanOf(o).forEach(function (m, k) { var inv = ordSent(m); if (inv) sent.push({ m: m, k: k, inv: inv }); });
    sent.sort(function (a, b) { return a.inv.on - b.inv.on || a.k - b.k; });
    sent.forEach(function (x) { left[x.m.id] = Math.max(0, ordNum(x.inv.amount) || 0); paid[x.m.id] = 0; });
    (o.payments || []).forEach(function (p, k) { if (ordIsRec(p) && ordNum(p.on) != null && (ordNum(p.amount) || 0) > 0 && (before == null || p.on < before)) ps.push({ p: p, k: k }); });
    ps.sort(function (a, b) { return a.p.on - b.p.on || a.k - b.k; });
    ps.forEach(function (x) {
      var a = x.p.amount, own = x.p.invoiceId && Object.prototype.hasOwnProperty.call(left, x.p.invoiceId) ? [x.p.invoiceId] : [];
      own.concat(sent.map(function (y) { return y.m.id; }).filter(function (id) { return own.indexOf(id) < 0; })).forEach(function (id) {
        if (a <= 0.005 || left[id] <= 0.005) return;
        var take = Math.min(a, left[id]);
        left[id] = ordR2(left[id] - take); paid[id] = ordR2(paid[id] + take); a = ordR2(a - take);
        if (left[id] <= 0.005 && paidOn[id] == null) paidOn[id] = x.p.on;
      });
    });
    return { paid: paid, paidOn: paidOn };
  }
  // a milestone in words, from its step (kit/orders.js msName)
  function ordMsName(o, at) {
    var list = o.steps || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (ordIsRec(s) && s.id === at) return s.done === 'added' ? 'With the order' : s.done === 'shipped' ? 'On shipping' : s.done === 'accepted' ? 'On delivery' : s.name || 'Step';
    }
    return 'A step no longer in the process';
  }
  function ordStepById(o, id) { var list = o.steps || []; for (var i = 0; i < list.length; i++) if (ordIsRec(list[i]) && list[i].id === id) return list[i]; return null; }
  // the day a step was done (kit/orders.js stepState on); null while open
  function ordStepOn(o, s) {
    if (!s || !ordStepDone(o, s)) return null;
    if (s.skipped && typeof s.skipped === 'object') return ordNum(s.skipped.on);
    if (s.done === 'answer' && ordAgreeSkipped(o, s)) return ordNum(o.receivedOn);
    switch (s.done) {
      case 'added': return ordNum(o.receivedOn);
      case 'answer': return s.approver && typeof s.approver === 'object' && s.approver.kind ? ordNum(o.agreement.approval.on) : ordNum(o.agreement.on);
      case 'manual': return ordNum(s.doneOn);
      case 'shipped': return ordCompleteOn(o);
      case 'accepted': return o.acceptance.on;
    }
    return null;
  }
  // a schedule's last invoice day (sent, else its step's date) and, once all are sent, the last due date
  function ordPlanDays(o, dueOf) {
    var last = null, lastDue = null, all = true;
    ordPlanOf(o).forEach(function (m) {
      var inv = ordSent(m), d = null;
      if (inv) { d = inv.on; if (ordNum(inv.dueOn) != null && (lastDue == null || inv.dueOn > lastDue)) lastDue = inv.dueOn; }
      else { all = false; var st = ordStepById(o, m.at); d = !st ? null : ordStepDone(o, st) ? ordStepOn(o, st) : dueOf(st); }
      if (d != null && (last == null || d > last)) last = d;
    });
    return { last: last, lastDue: all ? lastDue : null };
  }
  // the invoices of a schedule, one per milestone: its amount, when it is (or is planned to be) sent and due, what is
  // paid of it and when it was covered (kit/orders.js invoices). An order without one reads its own invoice as before.
  function ordInvoices(o) {
    if (!ordHasPlan(o)) return [];
    var amts = ordMsAmounts(o), al = ordAllocate(o), terms = ordNum(o.terms) || 0;
    return ordPlanOf(o).map(function (m) {
      var inv = ordSent(m), st = ordStepById(o, m.at);
      var plannedOn = inv ? inv.on : !st ? null : ordStepDone(o, st) ? ordStepOn(o, st) : ordStepDueOn(o, st);
      return { id: m.id, share: ordNum(m.share), at: m.at, name: ordMsName(o, m.at), sent: !!inv, number: inv ? inv.number || '' : '', amount: amts[m.id],
        on: inv ? inv.on : null, dueOn: inv ? ordNum(inv.dueOn) : null, plannedOn: plannedOn,
        plannedDue: inv && ordNum(inv.dueOn) != null ? inv.dueOn : plannedOn != null ? plannedOn + terms : null,
        paid: inv ? al.paid[m.id] || 0 : 0, balance: inv ? ordR2(amts[m.id] - (al.paid[m.id] || 0)) : null, paidOn: inv && al.paidOn[m.id] != null ? al.paidOn[m.id] : null };
    });
  }
  // the measures read invoice by invoice: an order on a schedule lists each of its invoices
  var ORD_INV_MEASURES = { paidInTerms: 1, invoiced: 1, owed: 1, overdue: 1, daysToPaid: 1 };
  // n working days after (n < 0: before) a day (kit/orders.js addWd)
  function ordAddWd(day, n) {
    if (ordNum(day) == null) return null;
    n = Math.round(Number(n) || 0);
    var d = day, left = Math.abs(n), s = n < 0 ? -1 : 1;
    while (left > 0) { d += s; if (ordIsWd(d)) left--; }
    return d;
  }
  // is a step done (kit/orders.js stepState)
  function ordStepDone(o, s) {
    if (s.skipped && typeof s.skipped === 'object') return true;
    if (s.done === 'answer' && ordAgreeSkipped(o, s)) return true;
    switch (s.done) {
      case 'added': return true;
      case 'answer': return ordAnswered(o) && (!(s.approver && typeof s.approver === 'object' && s.approver.kind) || !!(o.agreement.approval && o.agreement.approval.state === 'approved'));
      case 'manual': return ordNum(s.doneOn) != null;
      case 'shipped': return ordCompleteOn(o) != null;
      case 'accepted': return ordDelivered(o);
      case 'invoiced': return ordHasPlan(o) ? ordPlanOf(o).every(function (m) { return !!ordSent(m); }) : !!(o.invoice && ordNum(o.invoice.on) != null);
      case 'paid': {
        if (ordHasPlan(o)) { var al = ordAllocate(o); return ordPlanOf(o).every(function (m) { return !!ordSent(m) && al.paidOn[m.id] != null; }); }
        var bal = ordBalance(o); return bal != null && bal <= 0.005 && (o.payments || []).length > 0;
      }
    }
    return false;
  }
  // a step dated from the ship date, before it (kit/orders.js ruleDue with the planned ship date)
  function ordShipRuleDue(o, r) {
    var base = ordCommittedShip(o), n = ordNum(r.n) || 0;
    if (base == null) return null;
    if (r.terms) return base + (ordNum(o.terms) || 0) + n;
    return r.unit === 'd' ? base + n : ordAddWd(base, n);
  }
  // when the order is now expected to ship complete (kit/orders.js expectedShip): the date it is held to, pushed out
  // by a technical step before shipping that is late or expected later (a gate moved in Stage-gates sets its
  // expected date), and never earlier than today while it hasn't shipped
  function ordExpectedShip(o, today) {
    var done = ordCompleteOn(o);
    if (done != null) return done;
    var e = ordCommittedShip(o);
    if (e == null) return null;
    var list = o.steps || [], shipAt = -1, i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].done === 'shipped') { shipAt = i; break; }
    for (i = 0; i < list.length; i++) {
      var st = list[i];
      if (!st || ordStepDone(o, st) || (shipAt >= 0 && i > shipAt)) continue;
      var exp = ordNum(st.expectedOn);
      if (st.done === 'shipped') { if (exp != null && exp > e) e = exp; continue; }
      var r = st.due && typeof st.due === 'object' ? st.due : { from: 'po', n: 0, unit: 'wd' }, nn = ordNum(r.n) || 0;
      if (r.from !== 'ship' || !(nn < 0)) continue;
      var t = exp != null ? exp : ordShipRuleDue(o, r);
      if (t == null) continue;
      var ship = ordAddWd(today != null && today > t ? today : t, -nn);
      if (ship > e) e = ship;
    }
    if (today != null && today > e) e = today;
    return e;
  }
  // not waiting on technical agreement: agreed (its approval included), skipped, or no agreement step
  function ordCommitted(o) {
    var st = ordAgreeStep(o);
    if (!st || ordAgreeSkipped(o, st)) return true;
    return ordAgreedOn(o, st) != null;
  }
  // the order's requirement with the name picked (any case), and the targets it became on the gate carrying them
  function ordReqOf(o, req) {
    var nm = String((req && req.name) || '').trim().toLowerCase(), rs = o.requirements || [];
    if (!nm) return null;
    for (var i = 0; i < rs.length; i++) if (rs[i] && String(rs[i].name || '').trim().toLowerCase() === nm) return rs[i];
    return null;
  }
  function ordReqKpis(o, em) {
    var out = [], ks = em ? allKpis(em) : [];
    for (var i = 0; i < ks.length; i++) if (ks[i] && ks[i].orderId === o.id && ks[i].orderReqId) out.push(ks[i]);
    return out;
  }
  // the KPIs read: the one for the requirement (and size) picked, or every one for { all: true }
  function ordReqTargets(o, em, req) {
    var ks = ordReqKpis(o, em);
    if (req && req.all) return ks;
    var q = ordReqOf(o, req), part = (req && req.part) || '';
    return q ? ks.filter(function (k) { return k.orderReqId === q.id && (k.orderPart || '') === part; }) : [];
  }
  // dated by the gate carrying the targets: when it passed, else its planned date
  function ordReqDay(o, em, req) {
    var ks = em ? ordReqTargets(o, em, req) : [];
    if (!ks.length) return null;
    var gid = ks[0].hostId;
    for (var d in em) {
      if (!em.hasOwnProperty(d)) continue;
      var gs = (em[d] && em[d].stageGates) || [];
      for (var i = 0; i < gs.length; i++) if (gs[i] && gs[i].id === gid) return ordNum(gs[i].actualDate) != null ? gs[i].actualDate : ordNum(gs[i].plannedDate);
    }
    return null;
  }
  var PULL_ORDER_SNAPSHOT = { backlog: 1, owed: 1, overdue: 1, forecastSlip: 1 };   // read as of today
  // the date that puts an order in the period, for each measure over orders
  function pullOrderDay(o, measure, em, req) {
    switch (measure) {
      case 'paidInTerms': return o.invoice ? ordNum(o.invoice.dueOn) : null;
      case 'invoiced': return o.invoice ? ordNum(o.invoice.on) : null;
      case 'daysToPaid': return ordPaidOn(o);
      case 'completeOnTime': case 'wdLate': return ordCommittedShip(o);
      case 'leadTime': return ordCompleteOn(o);
      case 'reqReading': case 'reqMet': return ordReqDay(o, em, req);
    }
    return ordNum(o.receivedOn);
  }
  // a dated count over orders runs over its period so far: the quarter up to today (all of a past one), or, any
  // time, from the first order counted
  function pullOrderWindow(kpi, src, items) {
    var today = pullToday(src), sp = pullSpan(kpi, src), from = null, to = today;
    if (sp.to) {
      var sd = pullSpanDays(sp);
      if (sd.start != null) { from = sd.start; to = Math.min(today, sd.end); }
    } else items.forEach(function (x) { if (x.day != null && (from == null || x.day < from)) from = x.day; });
    var days = from == null ? 0 : Math.max(0, to - from + 1);
    return { key: 'period', from: from == null ? today : from - 1, to: to, days: days, weeks: days / 7 };
  }
  // what an item weighs in a share by value: its order's value, a shipment's lines, a payment's amount
  function pullItemWeight(it) {
    if (!it.ord) return 1;
    if (it.ship) return ordShipValue(it.ord, it.ship);
    if (it.pay) return ordNum(it.pay.amount) || 0;
    if (it.inv) return it.inv.amount || 0;                         // an invoice of a schedule: its amount
    return ordValue(it.ord);
  }
  // a milestone step bound to an order (November 10, "Use in a key result"): step.orderId, and step.orderAt, the step
  // of the order that finishes it: a kind of step ('answer' agreed, 'shipped' shipped complete, 'accepted' delivered,
  // 'invoiced', 'paid') or the id of one of the order's own steps (e.g. 'build', Built and tested). Its completion
  // follows the order: 100 once that step is done, else 0; part way (credit by units), the share of units shipped
  // (lines of a product or a custom item, when the order has any), or of the invoice paid. Short of done, never 100.
  function ordMilestoneCompletion(o, at) {
    if (!o || typeof o !== 'object') return null;
    if (at === 'shipped') {
      if (ordCompleteOn(o) != null) return 100;
      var got = ordShippedOf(o), ls = (o.lines || []).filter(function (l) { return l && (ordNum(l.qty) || 0) > 0; }), q = 0, sh = 0;
      var un = ls.filter(ordUnitLine);
      (un.length ? un : ls).forEach(function (l) { q += l.qty; sh += Math.min(l.qty, got[l.id] || 0); });
      return q > 0 ? Math.min(99, Math.round(10000 * sh / q) / 100) : 0;
    }
    if (at === 'paid' && ordHasPlan(o)) {                          // a schedule: done once every invoice is paid; part way, the share paid
      var pms = ordPlanOf(o), pal = ordAllocate(o), pam = ordMsAmounts(o), tot = 0, pd = 0;
      if (pms.every(function (m) { return !!ordSent(m) && pal.paidOn[m.id] != null; })) return 100;
      pms.forEach(function (m) { tot += pam[m.id]; pd += pal.paid[m.id] || 0; });
      return tot > 0 ? Math.max(0, Math.min(99, Math.round(10000 * pd / tot) / 100)) : 0;
    }
    if (at === 'invoiced' && ordHasPlan(o)) return ordPlanOf(o).every(function (m) { return !!ordSent(m); }) ? 100 : 0;
    if (at === 'paid') {
      var bal = ordBalance(o);
      if (bal == null) return 0;
      if (bal <= 0.005 && (o.payments || []).length) return 100;
      return o.invoice.amount > 0 ? Math.max(0, Math.min(99, Math.round(10000 * ordPaidSum(o) / o.invoice.amount) / 100)) : 0;
    }
    var kinds = { answer: 1, accepted: 1, invoiced: 1 }, steps = o.steps || [];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      if (st && (kinds[at] ? st.done === at : st.id === at)) return ordStepDone(o, st) ? 100 : 0;
    }
    return 0;
  }
  // the KR's steps as they stand: those bound to an order take its completion, and a cancelled or removed order's step
  // leaves (blank weights share again). Weighed by value (kr.orderWeight 'value'), the order steps share what they
  // would have had as blanks, in proportion to their orders' value (two decimals, the last takes what is left).
  // Without the Orders document (a page that doesn't load it), the steps as saved: the page that does keeps them.
  function milestoneLiveSteps(kr, execDocs) {
    var steps = (kr && kr.steps) || [];
    if (!steps.some(function (x) { return x && x.orderId; })) return steps;
    var src = execDocs ? pullSourceFor(execDocs) : (PULL_SOURCE ? pullSourceFor(null) : null);
    var all = src && src.orders && src.orders.orders && typeof src.orders.orders === 'object' ? src.orders.orders : null;
    if (!all) return steps;
    var out = [], bound = [];
    steps.forEach(function (x) {
      if (!x || !x.orderId) { if (x) out.push(x); return; }
      var o = all.hasOwnProperty(x.orderId) ? all[x.orderId] : null;
      if (!o || typeof o !== 'object' || o.cancelled) return;
      var y = {};
      for (var k in x) if (x.hasOwnProperty(k)) y[k] = x[k];
      y.completion = ordMilestoneCompletion(o, x.orderAt || 'shipped');
      out.push(y); bound.push([y, ordValue(o)]);
    });
    var V = bound.reduce(function (a, b) { return a + b[1]; }, 0);
    if (kr.orderWeight === 'value' && bound.length && V > 0) {
      var eff = milestoneEffectiveWeights(out.map(function (x) { return x.orderId ? { id: x.id, weight: null } : x; })), G = 0, acc = 0;
      eff.forEach(function (e, i) { if (out[i].orderId) G += e.w; });
      bound.forEach(function (b, i) {
        var w = i < bound.length - 1 ? Math.round(G * b[1] / V * 100) / 100 : Math.round((G - acc) * 100) / 100;
        acc += w; b[0].weight = w;
      });
    }
    return out;
  }
  // the orders, shipments or payments a KPI counts: { id, kind, name, day, ord, ship?, pay?, objId (the order),
  // objName (its label), quarter }
  //   scope.customer   a customer's name ('' any; any case)    scope.process   an order process id ('' any)
  //   pull.req         the requirement read: { name, part } (part '' | 'L' | 'W' | 'T'), or { all: true } for
  //                    every requirement on the order (reqMet only)
  // Each measure is dated by one date (pullOrderDay); backlog, amounts owed and overdue, and forecast slip are
  // read as of today, whatever the period.
  function pullOrderItems(kpi, src, c) {
    var pull = kpi.pull || {}, sc = pull.scope || {}, each = pull.each, measure = pull.measure;
    var doc = src.orders && typeof src.orders === 'object' && src.orders.orders && typeof src.orders.orders === 'object' ? src.orders : null;
    if (!doc || !PULL_ORDER_EACH[each]) return [];
    var want = pullSpan(kpi, src);
    var snap = !!PULL_ORDER_SNAPSHOT[measure], today = pullToday(src);
    var reqM = measure === 'reqReading' || measure === 'reqMet', req = pull.req && typeof pull.req === 'object' ? pull.req : null;
    var em = reqM && c ? pullEm(src, c) : null;
    var perShip = ordAreaTotal(kpi);   // a total of an area or volume: each shipment, its units × one unit's (November 14)
    var list = Object.keys(doc.orders).map(function (k) { return doc.orders[k]; }).filter(function (o) { return o && typeof o === 'object' && !Array.isArray(o); })
      .sort(function (a, b) { return (ordNum(a.no) || 0) - (ordNum(b.no) || 0); });
    var out = [];
    var sd = pullSpanDays(want), qStart = sd.start, qEnd = sd.end, prog = ORD_PROG[measure];
    function add(o, x) {
      if (snap) x.day = today;
      else if (want.to && !x.keep && (x.day == null || !pullInSpan(want, pullQuarterOf(pullIsoOfDay(x.day))))) return;
      x.ord = o; x.n = pull.n; x.host = false; x.divId = '';
      if (reqM) { x.req = req; x.unitK = { k: pull.k, unit: typeof pull.unit === 'string' ? pull.unit : '' }; }   // a requirement's reading in the KPI's unit (November 15)
      x.objId = o.id; x.objName = ordLabel(o);                  // grouped by order (its shipments, its payments)
      x.quarter = x.keep && want.to && want.from === want.to ? want.to : x.day != null ? pullQuarterOf(pullIsoOfDay(x.day)) : x.keep ? want.to : '';
      out.push(x);
    }
    list.forEach(function (o) {
      if (!pullOrderKeeps(kpi, o, src)) return;
      if (reqM && !(req && (req.all ? measure === 'reqMet' && (o.requirements || []).length > 0 : ordReqOf(o, req)))) return;   // an order without it isn't listed
      if (each === 'order' && ORD_INV_MEASURES[measure] && ordHasPlan(o)) ordInvoices(o).forEach(function (iv) {   // each invoice of its schedule (Patch 3)
        add(o, { id: o.id + '/' + iv.id, kind: 'order', name: ordLabel(o) + ' · ' + (iv.number ? iv.number + ', ' : '') + iv.share + '% ' + iv.name.charAt(0).toLowerCase() + iv.name.slice(1),
          day: measure === 'paidInTerms' ? iv.dueOn : measure === 'invoiced' ? iv.on : measure === 'daysToPaid' ? iv.paidOn : ordNum(o.receivedOn), inv: iv });
      });
      else if (each === 'order' && measure === 'unitsOrdered') {     // on the POs: the units on it (row 7)
        var lsU = ordLinesIn(o, sc, src), prodU = lsU.some(ordUnitLine), nU = 0;
        lsU.forEach(function (l) { if (!prodU || ordUnitLine(l)) nU += ordNum(l.qty) || 0; });
        add(o, { id: o.id, kind: 'order', name: ordLabel(o), day: ordNum(o.receivedOn), unitsIn: nU });
      }
      else if (each === 'order' && prog && prog[0] !== 'spec') {     // delivering them: the order's value or units at a stage (row 7)
        var lsP = ordLinesIn(o, sc, src), prod = prog[0] === 'units' && lsP.some(ordUnitLine), pv = { done: 0, before: 0, due: 0, ordered: 0, last: null, on: ordNum(o.receivedOn), dq: 0, bq: 0, qq: 0 };
        lsP.forEach(function (l) {
          if (prod && !ordUnitLine(l)) return;
          var g = ordLineProg(o, l, prog[1], qStart, qEnd, today), w = prog[0] === 'value' ? ordNum(l.unitPrice) || 0 : 1;
          /* what the PO asks for, line by line as on the POs prices it (to the cent) */
          var val = function (u) { return prog[0] === 'value' ? ordLineTotal(u, w) : u * w; };
          pv.done += g.done * w; pv.before += g.before * w; pv.due += val(g.due); pv.ordered += val(g.qty); pv.dq += g.done; pv.bq += g.before; pv.qq += g.qty;
          if (g.last != null && (pv.last == null || g.last > pv.last)) pv.last = g.last;
        });
        ['done', 'before', 'due', 'ordered'].forEach(function (k) { pv[k] = prog[0] === 'value' ? ordR2(pv[k]) : Number(pv[k].toPrecision(12)); });
        if (pv.due > 0.0005 || pv.done > 0.0005) add(o, { id: o.id, kind: 'order', name: ordLabel(o), day: pv.last != null ? pv.last : pv.on, keep: true, prog: pv });
      }
      else if (each === 'order' && ORD_SPEC_MS[measure]) {           // each line of the types picked (November 14)
        var fds = ordSpecFields(pull) || {}, km = ordKindsOf(src), ls = o.lines || [], sf = ordRec(sc.spec) && sc.spec.key ? sc.spec : null;
        var total = (PULL_STATS.number.indexOf(kpi.statistic) >= 0 ? kpi.statistic : PULL_STATS.number[0]) === 'sum';
        ls.forEach(function (l, li) {
          var lk = l && l.id ? ordLineKind(l, km) : '', fd = lk ? fds[lk] : null;
          if (!fd) return;
          if (sf && sf.kind === lk && !ordSpecIs(l, sf)) return;   // a spec value of a type read keeps to its lines; of another, to its orders
          var it = { id: o.id + '/' + l.id, kind: 'order', name: ordLabel(o) + (ls.length > 1 ? ' · line ' + (li + 1) : ''), day: ordNum(o.receivedOn), line: l, field: fd, lineNo: li + 1, total: total };
          if (prog) {                                              // delivering them: the line's amount at a stage (row 7)
            var g = ordLineProg(o, l, prog[1], qStart, qEnd, today);
            if (!(g.inP || g.done > 0)) return;                    // its PO arrived in the period, or it moved in it
            it.keep = true; it.prog = g; it.day = g.last != null ? g.last : g.on;
          }
          add(o, it);
        });
      }
      else if (each === 'order' && perShip) {
        var rq = ordReqOf(o, req), sent = 0;
        (o.shipments || []).forEach(function (s) {
          if (!s || !s.id) return;
          var u = ordShipReqUnits(o, s, rq);
          if (!(u > 0)) return;
          sent++;
          add(o, { id: o.id + '/' + s.id, kind: 'order', name: ordLabel(o), day: ordNum(s.on), ship: s, units: u });
        });
        if (!sent) add(o, { id: o.id, kind: 'order', name: ordLabel(o), day: null, units: 0 });   // nothing of it shipped yet: it waits
      }
      else if (each === 'order') add(o, { id: o.id, kind: 'order', name: ordLabel(o), day: pullOrderDay(o, measure, em, req) });
      else if (each === 'shipment') (o.shipments || []).forEach(function (s) { if (s && s.id) add(o, { id: s.id, kind: 'shipment', name: ordLabel(o), day: ordNum(s.on), ship: s }); });
      else (o.payments || []).forEach(function (p) { if (p && p.id) add(o, { id: p.id, kind: 'payment', name: ordLabel(o), day: ordNum(p.on), pay: p }); });
    });
    return out;
  }
  // the objectives this one continues, back to the quarter a key result of it began in: { id: 1 } (December 22)
  function pullBefore(objId, since, src) {
    var c = src ? pullCache(src) : null, k = objId + '|' + since, by, out = {}, os, i, x, n = 0;
    if (c && c.before && c.before[k]) return c.before[k];
    by = {}; os = ((src && src.portfolio) || {}).objectives || [];
    for (i = 0; i < os.length; i++) if (os[i] && os[i].id) by[os[i].id] = os[i];
    x = by[objId];
    while (x && x.continues && by[x.continues] && !out[x.continues] && n++ < 200) { x = by[x.continues]; if (!x.quarter || x.quarter < since) break; out[x.id] = 1; }
    if (c) (c.before = c.before || {})[k] = out;
    return out;
  }
  // does a KPI over orders read this one: not cancelled, taken or delivered by its objective as set, with a line of
  // the product, of the customer and on the process picked
  function pullOrderKeeps(kpi, o, src) {
    var sc = (kpi.pull && kpi.pull.scope) || {};
    if (!o || typeof o !== 'object' || o.cancelled) return false;
    var who = sc.orders === 'taken' || sc.orders === 'delivered' ? sc.orders : 'all', prod = sc.product || '';
    var cust = String(sc.customer || '').trim().toLowerCase(), proc = sc.process || '';
    if (who !== 'all') { var at = who === 'taken' ? o.salesObjectiveId : o.deliveringObjectiveId; if (at !== kpi.objectiveId && !(sc.since && pullBefore(kpi.objectiveId, sc.since, src)[at])) return false; }
    if (prod && !(o.lines || []).some(function (l) { return l && l.productId === prod; })) return false;
    if (cust && String(o.customer || '').trim().toLowerCase() !== cust) return false;
    if (proc && o.processId !== proc) return false;
    if (ordTypeScoped(sc)) { var km = src ? ordKindsOf(src) : null; if (!(o.lines || []).some(function (l) { return ordLineFits(l, sc, km); })) return false; }
    return true;
  }
  /* ---- the product-type spec (November 14) ---- */
  function ordRec(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function ordIsKind(k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ORD_KINDS, k); }
  // each product's type and each model's, from Planning (kept with what the page worked out): { p: { id: kind },
  // m: { id: kind } }. A product whose type varies by model ('bymodel', December 7) has none of its own; its models
  // carry theirs. A model of any other product has its product's
  function ordKindsOf(src) {
    var c = pullCache(src);
    if (!c.kinds) {
      var P = src.portfolio || {}, pk = {}, mk = {}, byM = {};
      (P.products || []).forEach(function (p) { if (!p || !p.id) return; if (ordIsKind(p.kind)) pk[p.id] = p.kind; else if (p.kind === 'bymodel') byM[p.id] = 1; });
      (P.models || []).forEach(function (m) { if (!m || !m.id) return; var k = byM[m.productId] ? m.kind : pk[m.productId]; if (ordIsKind(k)) mk[m.id] = k; });
      c.kinds = { p: pk, m: mk };
    }
    return c.kinds;
  }
  // a line's type: the one it was added with, else its model's, else its product's (kit/orders.js lineKind). km is
  // ordKindsOf's { p, m }, or (as before December 7) a map of products alone
  function ordLineKind(l, km) {
    if (!l) return '';
    if (ordIsKind(l.kind)) return l.kind;
    var pm = km && ordRec(km.p) ? km.p : km, mm = km && ordRec(km.m) ? km.m : null;
    var k = (l.modelId && mm ? mm[l.modelId] : '') || (l.productId && pm ? pm[l.productId] : '');
    return ordIsKind(k) ? k : '';
  }
  // a size from a line's spec: its axis (V for a single value), or null
  function ordSpecNum(l, key, axis) { var sp = l && ordRec(l.spec) ? l.spec : null, x = sp ? sp[key] : null; return ordRec(x) ? ordNum(x[axis || 'V']) : null; }
  // is a field shown for a line's values (kit/orders.js specFields: a membrane's size for samples, its rolls for roll
  // goods; diffusion layers and assembly on a MEA only)? A value kept from before a change of form doesn't count
  var ORD_MEA_ONLY = { gdlA: 1, gdlAThick: 1, gdlAPor: 1, gdlACoat: 1, gdlC: 1, gdlCThick: 1, gdlCPtfe: 1, gdlCComp: 1, contactR: 1, assembly: 1, seal: 1 };
  var ORD_ROLL_ONLY = { rollW: 1, rollL: 1, rolls: 1 };
  function ordSpecShown(kind, sp, key) {
    sp = ordRec(sp) ? sp : {};
    if (kind === 'membrane') return key === 'size' ? sp.form !== 'roll' : ORD_ROLL_ONLY[key] ? sp.form === 'roll' : true;
    if (kind === 'uccm' || kind === 'ccm') return !ORD_MEA_ONLY[key];
    return true;
  }
  // is a line's spec value the one a filter names?
  function ordSpecIs(l, f) {
    var sp = l && ordRec(l.spec) ? l.spec : {}, x = sp[f.key];
    if (!ordSpecShown(f.kind, sp, f.key)) return false;
    if (typeof f.v === 'number') { var n = ordRec(x) ? ordNum(x[f.axis || 'V']) : null; return n != null && Math.abs(n - f.v) < 1e-9; }
    if (typeof f.v === 'boolean') return (typeof x === 'boolean' ? x : !!f.def) === f.v;
    var known = typeof x === 'string' && x && (!Array.isArray(f.opts) || f.opts.indexOf(x) >= 0);   // kit/orders.js choiceOf
    return (known ? x : String(f.def || '')) === String(f.v);
  }
  function ordTypeScoped(sc) { return !!(sc && (sc.type || (ordRec(sc.spec) && sc.spec.key))); }
  // does a line fit the scope's type and spec value?
  function ordLineFits(l, sc, km) {
    var kd = ordLineKind(l, km);
    if (!kd) return false;
    if (sc.type && kd !== sc.type) return false;
    var f = ordRec(sc.spec) && sc.spec.key ? sc.spec : null;
    return !f || (kd === f.kind && ordSpecIs(l, f));
  }
  // the values a spec measure reads, a value per type: { kind: field } (pull.fields; pull.field before several types),
  // the first of a type kept; null when none is whole
  function ordSpecFields(pull) {
    var fs = pull && Array.isArray(pull.fields) ? pull.fields : pull && ordRec(pull.field) ? [pull.field] : [], out = {}, n = 0;
    fs.forEach(function (f) { if (ordRec(f) && ORD_KINDS[f.kind] && (typeof f.calc === 'string' ? f.calc : typeof f.key === 'string' && f.key) && !out[f.kind]) { out[f.kind] = f; n++; } });
    return n ? out : null;
  }
  // one unit's value ('unit') or the line's in all ('line')
  function ordSpecPer(f) { return f && f.calc ? (ORD_LINE_CALC[f.calc] ? 'line' : 'unit') : f && ORD_LINE_SPEC[f.key] ? 'line' : 'unit'; }
  // the units on a line, for a total of one unit's value: roll goods, their rolls (as their m² is worked out, at least
  // one); else its quantity, or null
  function ordSpecUnits(kind, l) {
    if (kind === 'membrane' && l && ordRec(l.spec) && l.spec.form === 'roll') { var n = ordSpecNum(l, 'rolls', 'V'); return n != null && n > 0 ? n : 1; }
    var q = ordNum(l && l.qty);
    return q != null && q > 0 ? q : null;
  }
  // ---- delivering the orders (November 14, row 7): a line's units at a stage by a day ----
  // the lines a measure added on November 14 counts: with a type or spec value picked, only the lines with it
  function ordLinesIn(o, sc, src) {
    var ls = (o.lines || []).filter(function (l) { return l && l.id; });
    if (!ordTypeScoped(sc)) return ls;
    var km = ordKindsOf(src);
    return ls.filter(function (l) { return ordLineFits(l, sc, km); });
  }
  // what technical made: each update's count with its date (line.made.log); a record from before the log counts as of
  // the order's finished date, else the day it was recorded
  function ordMadeLog(o, l) {
    var m = l && ordRec(l.made) ? l.made : null, out = [];
    if (!m) return out;
    if (Array.isArray(m.log)) m.log.forEach(function (e) { if (ordRec(e) && ordNum(e.on) != null && ordNum(e.count) != null) out.push({ on: e.on, count: e.count }); });
    if (!out.length && ordNum(m.count) != null) {
      var on = o && ordRec(o.made) && ordNum(o.made.finishedOn) != null ? o.made.finishedOn : ordNum(m.at) != null ? Math.floor((m.at - PULL_EPOCH) / 86400000) : null;
      if (on != null) out.push({ on: on, count: m.count });
    }
    return out.sort(function (a, b) { return a.on - b.on; });
  }
  function ordShippedBy(o, l, day) {
    var n = 0;
    (o.shipments || []).forEach(function (s) { if (s && ordNum(s.on) != null && s.on <= day) (s.lines || []).forEach(function (x) { if (x && x.lineId === l.id) n += ordNum(x.qty) || 0; }); });
    return n;
  }
  // a line's units made, shipped or delivered by a day (null: none yet), at most its quantity: made, the latest count by
  // then and never less than what has shipped; delivered, what had shipped when the delivery was received and accepted
  function ordLineDone(o, l, stage, day) {
    var q = ordNum(l && l.qty);
    if (q == null || !(q > 0) || day == null) return 0;
    var n = 0;
    if (stage === 'made') { ordMadeLog(o, l).forEach(function (e) { if (e.on <= day) n = e.count; }); n = Math.max(n, ordShippedBy(o, l, day)); }
    else if (stage === 'shipped') n = ordShippedBy(o, l, day);
    else if (stage === 'delivered') n = ordDelivered(o) && o.acceptance.on <= day ? ordShippedBy(o, l, o.acceptance.on) : 0;
    return Math.max(0, Math.min(q, n));
  }
  // the days a line moved at a stage, in order
  function ordLineDays(o, l, stage) {
    var ds = [];
    if (stage === 'made') ordMadeLog(o, l).forEach(function (e) { ds.push(e.on); });
    if (stage === 'made' || stage === 'shipped') (o.shipments || []).forEach(function (s) { if (s && ordNum(s.on) != null && (s.lines || []).some(function (x) { return x && x.lineId === l.id; })) ds.push(s.on); });
    if (stage === 'delivered' && ordDelivered(o)) ds.push(o.acceptance.on);
    return ds.sort(function (a, b) { return a - b; });
  }
  // did the order's PO arrive in the period (start, end: days; both null: any time, every PO, dated or not), as on the
  // POs dates it?
  function ordPoIn(o, start, end) {
    if (start == null && end == null) return true;
    var on = ordNum(o && o.receivedOn);
    return on != null && (start == null || on >= start) && (end == null || on <= end);
  }
  // a line's progress in a period (start, end: days; start null: from the first): units done in it, before it, and
  // what its PO asks for when the PO arrived in the period: its quantity, the same on the POs counts (November 18;
  // before, what it had due by the period's end less what was done before it)
  function ordLineProg(o, l, stage, start, end, today) {
    var q = ordNum(l && l.qty) || 0, upto = end == null ? today : Math.min(end, today);
    var before = start == null ? 0 : ordLineDone(o, l, stage, start - 1), now = ordLineDone(o, l, stage, upto);
    var inP = ordPoIn(o, start, end), due = inP ? q : 0;
    var last = null;
    ordLineDays(o, l, stage).forEach(function (d) { if ((start == null || d >= start) && d <= upto) last = d; });
    return { qty: q, before: before, done: Math.max(0, now - before), now: now, due: due, last: last, on: ordNum(o && o.receivedOn), inP: inP };
  }
  // a line ordered in an area unit (November 15, as kit/orders.js areaQty): its quantity in m², else null. The units and
  // the way people type them are the kit's (unitKey), for areas
  var ORD_AREA_U = { 'mm²': 1e-6, 'cm²': 1e-4, 'm²': 1, 'in²': 0.00064516, 'ft²': 0.09290304 };
  var ORD_AREA_ALIAS = { m2: 'm²', sqm: 'm²', 'sq m': 'm²', 'sq. m': 'm²', 'm^2': 'm²', 'square meter': 'm²', 'square meters': 'm²', 'square metre': 'm²', 'square metres': 'm²', 'sq meters': 'm²', 'sq metres': 'm²',
    cm2: 'cm²', 'cm^2': 'cm²', 'sq cm': 'cm²', mm2: 'mm²', 'mm^2': 'mm²', in2: 'in²', 'sq in': 'in²', ft2: 'ft²', 'sq ft': 'ft²', sqft: 'ft²', 'sq. ft': 'ft²', 'square foot': 'ft²', 'square feet': 'ft²', 'sq feet': 'ft²' };
  function ordAreaUnit(u) {
    var t = String(u == null ? '' : u).trim();
    if (!t) return '';
    if (ORD_AREA_U.hasOwnProperty(t)) return t;
    var lo = t.toLowerCase().replace(/\s+/g, ' '), a = ORD_AREA_ALIAS[lo] || ORD_AREA_ALIAS[lo.replace(/ /g, '')];
    if (a) return a;
    for (var k in ORD_AREA_U) if (ORD_AREA_U.hasOwnProperty(k) && k.toLowerCase() === lo) return k;
    return '';
  }
  function ordAreaQty(l) {
    var u = ordAreaUnit(l && l.unit), q = ordNum(l && l.qty);
    return u && q != null && q > 0 ? Number((q * ORD_AREA_U[u]).toPrecision(12)) : null;
  }
  // a KPI's values in another unit (November 15): each type's value times its field's k, a requirement's reading times
  // pull.k (what kit/orders.js unitFactor gave when the KPI was saved); 1 when none
  function ordUnitK(x) { return x && typeof x.k === 'number' && isFinite(x.k) && x.k > 0 ? x.k : 1; }
  function ordTimesK(x, k) { return k === 1 || x == null ? x : typeof x === 'number' ? Number((x * k).toPrecision(12)) : ordRec(x) && x.lo != null && x.hi != null ? { lo: Number((x.lo * k).toPrecision(12)), hi: Number((x.hi * k).toPrecision(12)) } : x; }
  // a value worked out from a line's spec, as kit/orders.js calcNum (and its specCalcs show): sizes in mm make areas in
  // cm²; a loading in mg/cm² times the active area makes mg each; current is A/cm² times cm²; hydrogen is I·N/2F
  function ordCalc(kind, l, key) {
    var sp = l && ordRec(l.spec) ? l.spec : {}, q = ordNum(l && l.qty), r = null;
    var v = function (k) { return ordSpecNum(l, k, 'V'); };
    var lw = function (k) { var x = sp[k]; return ordRec(x) && ordNum(x.L) != null && ordNum(x.W) != null ? x : null; };
    var area = function (k) { var x = lw(k); return x ? Number((x.L * x.W / 100).toPrecision(12)) : null; };   // as the kit's dimArea
    var perQ = function (x, f) { return x != null && q > 0 ? x * q / f : null; };
    if (kind === 'membrane') {
      // the membrane for the order in m²: roll goods' rolls, samples' size × their number, else (November 15) a quantity
      // ordered in an area unit; one sample's area, or one roll's, in cm²
      var each = null, m2 = null;
      if (sp.form === 'roll') { var w = v('rollW'), len = v('rollL'), n = v('rolls'); if (w != null && len != null) { each = w * len * 10; m2 = w / 1000 * len * (n || 1); } }
      else { each = area('size'); m2 = perQ(each, 10000); }
      if (m2 == null) m2 = ordAreaQty(l);
      r = key === 'areaEach' ? each : key === 'm2' ? m2 : null;
    } else if (kind === 'ccm' || kind === 'uccm' || kind === 'mea') {
      var am = area('membrane'), aa = area('active'), m = lw('membrane'), ac = lw('active');
      if (key === 'memArea') r = am;
      else if (key === 'actArea') r = aa;
      else if (key === 'actShare') r = am && aa != null ? 100 * aa / am : null;
      else if (key === 'border') r = m && ac ? ((m.L - ac.L) + (m.W - ac.W)) / 4 : null;
      else if (key === 'memM2') r = perQ(am, 10000);
      else if (key === 'anMg' || key === 'anG' || key === 'caMg' || key === 'caG') {
        var ld = v(key.charAt(0) === 'a' ? 'anLoad' : 'caLoad'), each = ld != null && aa != null ? ld * aa : null;
        r = key.slice(2) === 'Mg' ? each : perQ(each, 1000);
      }
    } else if (kind === 'stack') {
      var cells = v('cells'), act = v('active'), j = v('j'), cv = v('cellV'), I = act != null && j != null ? act * j : null;
      var h = I != null && cells != null ? I * cells / (2 * ORD_F) * ORD_MH2 * 86.4 : null;
      if (key === 'current') r = I;
      else if (key === 'h2') r = h;
      else if (key === 'h2Order') r = perQ(h, 1);
      else if (key === 'limitKw') r = I != null && cells != null && cv != null ? I * cells * cv / 1000 : null;
      else if (key === 'powerOrder') r = perQ(v('power'), 1);
    } else if (kind === 'system') {
      var pw = v('power'), sec = v('sec'), hs = pw != null && sec ? pw * 24 / sec : null;
      if (key === 'h2') r = hs;
      else if (key === 'h2Order') r = perQ(hs, 1);
      else if (key === 'water') r = hs != null ? hs * ORD_MH2O / ORD_MH2 / 1000 : null;
      else if (key === 'powerOrder') r = perQ(pw, 1);
    }
    return r == null || !isFinite(r) ? null : Number(r.toPrecision(12));
  }
  function pullOrderEval(it, measure, src, c) {
    var no = function (why, det) { return { counts: false, why: why, det: det || {} }; };
    var o = it.ord, today = pullToday(src);
    switch (measure) {
      case 'booked': return { counts: true, num: ordValue(o), det: { on: ordNum(o.receivedOn) } };
      case 'agreedIn': {
        var n = ordNum(it.n) != null && it.n >= 0 ? it.n : 2, rec = ordNum(o.receivedOn), st = ordAgreeStep(o);
        if (!st || ordAgreeSkipped(o, st)) return no('noAgreement');
        if (rec == null) return no('noDate');
        var on = ordAgreedOn(o, st);
        if (on != null) { var wd = ordWdBetween(rec, on); return { counts: true, state: wd != null && wd <= n ? 'within' : 'late', det: { wd: wd, on: on, n: n } }; }
        var age = ordWdBetween(rec, today), pend = ordAnswered(o) ? 'approval' : '';   // answered, its approval waits
        if (age != null && age > n) return { counts: true, state: 'late', det: { wd: age, open: true, n: n, pend: pend } };
        return no('notAnswered', { wd: age, n: n, pend: pend });
      }
      case 'paidInTerms': {
        if (it.inv) {
          if (!it.inv.sent) return no('notInvoiced');
          var idue = it.inv.dueOn, ipaid = it.inv.paidOn;
          if (idue == null) return no('noDate');
          if (ipaid != null) return { counts: true, state: ipaid <= idue ? 'interms' : 'late', det: { paid: ipaid, due: idue } };
          if (today > idue) return { counts: true, state: 'late', det: { open: true, due: idue } };
          return no('notDue', { planned: idue });
        }
        var due = o.invoice ? ordNum(o.invoice.dueOn) : null;
        if (due == null) return no('notInvoiced');
        var paid = ordPaidOn(o);
        if (paid != null) return { counts: true, state: paid <= due ? 'interms' : 'late', det: { paid: paid, due: due } };
        if (today > due) return { counts: true, state: 'late', det: { open: true, due: due } };
        return no('notDue', { planned: due });
      }
      case 'shipOnTime': {
        var sOn = ordNum(it.ship.on), ref = ordCommittedShip(o);
        if (sOn == null) return no('noDate');
        if (ref == null) return no('noShipDate');
        return { counts: true, state: sOn <= ref ? 'ontime' : 'late', det: { on: sOn, ref: ref, late: sOn - ref } };
      }
      case 'unitsShipped': return { counts: true, num: ordShipUnits(o, it.ship), det: { on: ordNum(it.ship.on) } };
      case 'cash': return { counts: true, num: ordNum(it.pay.amount) || 0, det: { on: ordNum(it.pay.on) } };
      case 'valueShipped': return { counts: true, num: ordShipValue(o, it.ship), det: { on: ordNum(it.ship.on) } };
      case 'invoiced': {
        if (it.inv) return it.inv.sent ? { counts: true, num: it.inv.amount, det: { on: it.inv.on, due: it.inv.dueOn } } : no('notInvoiced', { planned: it.inv.plannedOn });
        if (!o.invoice || ordNum(o.invoice.amount) == null) return no('notInvoiced');
        return { counts: true, num: o.invoice.amount, det: { on: ordNum(o.invoice.on), due: ordNum(o.invoice.dueOn) } };
      }
      case 'owed': case 'overdue': {
        var bal = it.inv ? it.inv.balance : ordBalance(o), dueOn = it.inv ? it.inv.dueOn : o.invoice ? ordNum(o.invoice.dueOn) : null;
        if (bal == null) return no('notInvoiced');
        if (bal <= 0.005) return no('paid', { due: dueOn });
        if (measure === 'overdue' && !(dueOn != null && today > dueOn)) return no('notDue', { planned: dueOn });
        return { counts: true, num: bal, det: { due: dueOn, over: dueOn != null && today > dueOn ? today - dueOn : 0 } };
      }
      case 'daysToPaid': {
        if (it.inv) {
          if (!it.inv.sent) return no('notInvoiced');
          if (it.inv.paidOn == null) return no('notPaid', { due: it.inv.dueOn });
          return { counts: true, num: it.inv.paidOn - it.inv.on, det: { on: it.inv.on, paid: it.inv.paidOn } };
        }
        if (!o.invoice || ordNum(o.invoice.amount) == null) return no('notInvoiced');
        var invOn = ordNum(o.invoice.on), paidOn = ordPaidOn(o);
        if (paidOn == null) return no('notPaid', { due: ordNum(o.invoice.dueOn) });
        if (invOn == null) return no('noDate');
        return { counts: true, num: paidOn - invOn, det: { on: invOn, paid: paidOn } };
      }
      case 'backlog': {
        if (ordCompleteOn(o) != null) return no('shippedAll');
        if (!ordCommitted(o)) return no('notAgreed');
        return { counts: true, num: Math.round((ordValue(o) - ordShippedValue(o)) * 100) / 100, det: { ref: ordCommittedShip(o) } };
      }
      case 'completeOnTime': case 'wdLate': {
        var held = ordCommittedShip(o), comp = ordCompleteOn(o);
        if (held == null) return no('noShipDate');
        if (comp == null && !(today > held)) return no('notDue', { planned: held });
        var lateBy = Math.max(0, ordWdBetween(held, comp != null ? comp : today)), cdet = { ref: held, on: comp, late: lateBy, open: comp == null };
        if (measure === 'wdLate') return { counts: true, num: lateBy, det: cdet };
        return { counts: true, state: comp != null && comp <= held ? 'ontime' : 'late', det: cdet };
      }
      case 'forecastSlip': {
        var heldTo = ordCommittedShip(o);
        if (ordCompleteOn(o) != null) return no('shippedAll');
        if (heldTo == null) return no('noShipDate');
        var expOn = ordExpectedShip(o, today);
        return { counts: true, num: Math.max(0, ordWdBetween(heldTo, expOn)), det: { ref: heldTo, exp: expOn } };
      }
      case 'leadTime': {
        var fin = ordCompleteOn(o), recd = ordNum(o.receivedOn);
        if (fin == null) return no('notShipped');
        if (recd == null) return no('noDate');
        return { counts: true, num: ordWdBetween(recd, fin), det: { on: recd, done: fin } };
      }
      case 'daysToAgree': {
        var ast = ordAgreeStep(o), r0 = ordNum(o.receivedOn);
        if (!ast || ordAgreeSkipped(o, ast)) return no('noAgreement');
        if (r0 == null) return no('noDate');
        var agOn = ordAgreedOn(o, ast);
        if (agOn == null) return no('notAnswered', { wd: ordWdBetween(r0, today), pend: ordAnswered(o) ? 'approval' : '' });
        return { counts: true, num: ordWdBetween(r0, agOn), det: { on: agOn } };
      }
      case 'reqReading': case 'reqMet': {
        var em = c ? pullEm(src, c) : null;
        var ks = em ? ordReqTargets(o, em, it.req) : [];
        if (!ks.length) return no('notTracked');
        var kAll = allKpis(em), vals = [], scores = [], readN = 0, readOf = 0, part = false;
        for (var ri = 0; ri < ks.length; ri++) {
          var v = effValue(ks[ri], kAll, em);
          if (v == null) return no('notTested', { n: ks.length });
          /* partly read, it counts what has been read so far, met or not on those readings (November 14: "the current
             values should update on any update to the order status from technical"); it no longer waits for every sample */
          var sp = kpiScoreParts(ks[ri], kAll, em);
          if (sp.expected > 0) { readN += Math.min(sp.n, sp.expected); readOf += sp.expected; if (sp.n < sp.expected) part = true; }
          vals.push(v); scores.push(sp.raw);
        }
        var met = scores.every(function (x) { return x != null && x >= 100 - 1e-9; }), nMet = scores.filter(function (x) { return x != null && x >= 100 - 1e-9; }).length;
        var rk = ordUnitK(it.unitK), rdet = { n: ks.length, met: nMet, unit: (rk !== 1 && it.unitK.unit) || ks[0].unit || '', target: ordTimesK(ks[0].target, rk), dir: ks[0].direction || null };
        if (part) rdet.part = { n: readN, of: readOf };
        if (measure === 'reqReading') {
          if (ks.length !== 1 || ks[0].targetType === 'binary') return no('notNumber', rdet);
          if (it.units != null) {                                   // a total of an area or volume (November 14)
            if (!(it.units > 0)) return no('noneShipped', rdet);
            var one = ordUnitMean(ks[0], kAll, em);
            if (one == null) return no('notTested', { n: ks.length });
            rdet.each = ordTimesK(one, rk); rdet.units = it.units; rdet.on = it.day; rdet.uw = ordReqUnitWord(o, ordReqOf(o, it.req));
            return { counts: true, num: ordTimesK(Number((one * it.units).toPrecision(12)), rk), det: rdet };
          }
          return { counts: true, num: ordTimesK(Number(vals[0]), rk), det: rdet };
        }
        return { counts: true, state: met ? 'met' : 'missed', det: rdet };
      }
      case 'received': return { counts: true, det: { on: ordNum(o.receivedOn) } };
      case 'unitsOrdered': return { counts: true, num: it.unitsIn, det: { on: ordNum(o.receivedOn) } };
      case 'valueMade': case 'unitsMade': case 'valueDelivered': case 'unitsDelivered': {
        var pv = it.prog;                                          // delivering them: worked out with the items (row 7)
        return { counts: true, num: pv.done, det: { stage: ORD_PROG[measure][1], amt: ORD_PROG[measure][0], done: pv.done, before: pv.before, due: pv.due, ordered: pv.ordered, units: pv.dq, unitsBefore: pv.bq, unitsOrdered: pv.qq, last: pv.last, on: pv.on } };
      }
      case 'specMade': case 'specShipped': case 'specDelivered': {
        var fp = it.field || {}, lp = it.line, gp = it.prog, vp = fp.calc ? ordCalc(fp.kind, lp, fp.calc) : ordSpecShown(fp.kind, lp && lp.spec, fp.key) ? ordSpecNum(lp, fp.key, fp.axis) : null;
        if (vp == null) return no('noSpec');
        vp = ordTimesK(vp, ordUnitK(fp));                          // in the KPI's unit (November 15)
        var amtAll = vp;                                           // the line's amount: one unit's × its units, or the line's
        if (ordSpecPer(fp) === 'unit') { var up = ordSpecUnits(fp.kind, lp); if (up == null) return no('noQty'); amtAll = vp * up; }
        /* what its PO asks for, the amount on the POs counts for the line (November 18) */
        var asks = gp.inP ? (ordSpecPer(fp) === 'unit' ? Number(amtAll.toPrecision(12)) : amtAll) : 0;
        if (!(gp.qty > 0)) return no('noQty', { due: asks });     // no quantity to count it made against; its PO still asks for it
        var share = function (u) { return Number((amtAll * u / gp.qty).toPrecision(12)); };
        return { counts: true, num: share(gp.done), det: { stage: ORD_PROG[measure][1], amt: 'spec', kind: fp.kind, done: share(gp.done), before: share(gp.before), due: asks, ordered: Number(amtAll.toPrecision(12)),
          units: gp.done, unitsBefore: gp.before, unitsNow: gp.now, unitsOrdered: gp.qty, uw: String(lp.unit || ''), last: gp.last, on: gp.on, line: it.lineNo } };
      }
      case 'spec': case 'specCalc': {                               // a line's spec value, or one worked out from it (November 14)
        var fl = it.field || {}, lsp = it.line && it.line.spec;
        var lv = fl.calc ? ordCalc(fl.kind, it.line, fl.calc) : ordSpecShown(fl.kind, lsp, fl.key) ? ordSpecNum(it.line, fl.key, fl.axis) : null;
        if (lv == null) return no('noSpec');
        lv = ordTimesK(lv, ordUnitK(fl));                          // in the KPI's unit (November 15)
        var sd = { on: ordNum(o.receivedOn), line: it.lineNo, kind: fl.kind };
        if (it.total && ordSpecPer(fl) === 'unit') {                 // a Total counts every unit: one unit's value × the units on the line
          var u = ordSpecUnits(fl.kind, it.line), roll = fl.kind === 'membrane' && ordRec(lsp) && lsp.form === 'roll';
          if (u == null) return no('noQty');
          sd.each = lv; sd.units = u; sd.uw = roll ? 'rolls' : String(it.line.unit || '');
          return { counts: true, num: Number((lv * u).toPrecision(12)), det: sd };
        }
        return { counts: true, num: lv, det: sd };
      }
    }
    return no('missing');
  }

  // ---- a target from the orders (November 13) ------------------------------------------------------------------
  // A KPI over the orders with no target typed takes its target from the orders it reads; typing one overrides it.
  //   Its statistic over each order's own target: for a requirement reading, the target the requirement became on
  //     the order's gate (as agreed); lead time, the working days from the PO to the date the order is held to;
  //     days to agree, those to its agreement step's due date; days to get paid, the invoice's terms; amount owed,
  //     what is owed and not yet due; working days late, forecast slip and amount overdue, 0. Every order the KPI
  //     lists counts, read yet or not, save those left out by hand.
  //   A total of what reaches a stage, delivering them (value or units made, shipped or delivered, value invoiced,
  //     cash collected, a spec amount made, shipped or delivered): what the POs received in its period ask for, the
  //     figure on the POs gives for the same orders (Corey, November 18: "These numbers should be the same"). Each
  //     order counts its value (units: its units) when its PO arrived in the period, any time every PO, dated or
  //     not; made and delivered, and a spec amount, count the lines they read. No PO in the period: no target.
  //     (Before, what the orders held to a date by the period's end had due, less what reached the stage before it.)
  //   A share or count of a status: every one in the good state (100%, or all of them) when the good state is the
  //     one counted, none (0) when only bad ones are; a count or share above or below a threshold the same way,
  //     by which side the target's direction makes the good one.
  // A count of readings, a spread (std deviation, CV, range), order value received, backlog and orders received get
  // none. It carries its direction: a requirement's own (at least, at most, within; orders whose targets point
  // different ways give none), else the measure's.
  //   -> { target: number | { lo, hi }, direction: 'up' | 'down' | 'range', how, n } | null
  //      how: 'req' | 'zero' | 'lead' | 'agree' | 'terms' | 'owedOk' | 'po' | 'all' | 'none'; n: the orders,
  //      invoices or items it came from
  var ORD_TGT = { reqReading: 'req', wdLate: 'zero', forecastSlip: 'zero', overdue: 'zero', leadTime: 'lead', daysToAgree: 'agree', daysToPaid: 'terms', owed: 'owedOk', valueShipped: 'po', unitsShipped: 'po', invoiced: 'po', cash: 'po',
    valueMade: 'prog', unitsMade: 'prog', valueDelivered: 'prog', unitsDelivered: 'prog', specMade: 'prog', specShipped: 'prog', specDelivered: 'prog' };
  var ORD_TGT_DIR = { wdLate: 'down', forecastSlip: 'down', overdue: 'down', leadTime: 'down', daysToAgree: 'down', daysToPaid: 'down', owed: 'down', valueShipped: 'up', unitsShipped: 'up', invoiced: 'up', cash: 'up',
    valueMade: 'up', unitsMade: 'up', valueDelivered: 'up', unitsDelivered: 'up', specMade: 'up', specShipped: 'up', specDelivered: 'up' };
  var ORD_GOOD = { agreedIn: 'within', paidInTerms: 'interms', shipOnTime: 'ontime', completeOnTime: 'ontime', reqMet: 'met' };
  function pullTargetBlank(kpi) { return !!(kpi && kpi.pull && typeof kpi.pull === 'object' && PULL_ORDER_EACH[kpi.pull.each] && (kpi.target == null || kpi.target === '')); }
  function ordRuleDue(r, anchors, o) {                         // kit/orders.js ruleDue
    if (r.from === 'invoice' && r.terms && anchors.invoiceDue !== undefined) { if (anchors.invoiceDue != null) return anchors.invoiceDue; }   // a schedule's last invoice
    else if (r.from === 'invoice' && r.terms && o.invoice && ordNum(o.invoice.dueOn) != null) return o.invoice.dueOn;
    var base = anchors[r.from];
    if (ordNum(base) == null) return null;
    if (r.terms) return base + (ordNum(o.terms) || 0) + (ordNum(r.n) || 0);
    return r.unit === 'd' ? base + (ordNum(r.n) || 0) : ordAddWd(base, ordNum(r.n) || 0);
  }
  // a step's planned due date (kit/orders.js steps): its rule from the PO, the date the order is held to (a step after
  // shipping, from the last shipment once it shipped complete), delivery (when accepted, else that step's due) or the
  // invoice (when sent, else that step's due)
  function ordStepDueOn(o, s) {
    var list = o.steps || [], complete = ordCompleteOn(o);
    var anchors = { po: ordNum(o.receivedOn), ship: ordCommittedShip(o), delivery: null, invoice: null };
    var dueOf = function (st) {
      var r = st && st.due && typeof st.due === 'object' ? st.due : { from: 'po', n: 0, unit: 'wd' };
      if (r.from === 'ship') { var nn = ordNum(r.n) || 0; return ordRuleDue(r, { po: anchors.po, ship: nn > 0 && complete != null ? complete : anchors.ship, delivery: anchors.delivery, invoice: anchors.invoice, invoiceDue: anchors.invoiceDue }, o); }
      return ordRuleDue(r, anchors, o);
    };
    var at = function (k) { for (var i = 0; i < list.length; i++) if (list[i] && list[i].done === k) return list[i]; return null; };
    var ds = at('accepted'), is = at('invoiced');
    if (ordDelivered(o)) anchors.delivery = o.acceptance.on; else if (ds) anchors.delivery = dueOf(ds);
    if (ordHasPlan(o)) { var pd = ordPlanDays(o, dueOf); anchors.invoice = pd.last; anchors.invoiceDue = pd.lastDue; }
    else if (o.invoice && ordNum(o.invoice.on) != null) anchors.invoice = o.invoice.on; else if (is) anchors.invoice = dueOf(is);
    return dueOf(s);
  }
  // units on an order: its lines of a catalog product or a custom item, or every line when it has none (ordShipUnits)
  function ordUnits(o) {
    var units = 0, all = 0, prod = false;
    (o.lines || []).forEach(function (l) { var q = ordNum(l && l.qty) || 0; all += q; if (ordUnitLine(l)) { prod = true; units += q; } });
    return prod ? units : all;
  }
  // picked by hand, a KPI that keeps to what was picked: the order itself, or one of its shipments, payments or
  // invoices (as the result counts an order's shipments when the order is picked)
  function ordPicked(o, only) {
    if (only.indexOf(o.id) >= 0) return true;
    var mine = function (xs) { return (xs || []).some(function (x) { return !!x && x.id != null && only.indexOf(x.id) >= 0; }); };
    return mine(o.shipments) || mine(o.payments) || only.some(function (id) { return typeof id === 'string' && id.indexOf(o.id + '/') === 0; });
  }
  // a total of value or units shipped, value invoiced or cash collected, left blank: what the POs received in its
  // period ask for, as on the POs counts them, each order's value (units shipped: its units) (November 18)
  function ordPoTarget(kpi, src, measure) {
    var pull = kpi.pull || {}, doc = src.orders && src.orders.orders && typeof src.orders.orders === 'object' ? src.orders.orders : null;
    if (!doc) return null;
    var sd = pullSpanDays(pullSpan(kpi, src)), start = sd.start, end = sd.end;
    var only = pull.follow === false && Array.isArray(pull.items) ? pull.items : null, ex = Array.isArray(pull.exclude) ? pull.exclude : [];
    var sum = 0, n = 0;
    Object.keys(doc).forEach(function (id) {
      var o = doc[id];
      if (!o || typeof o !== 'object' || Array.isArray(o) || !pullOrderKeeps(kpi, o, src)) return;
      if (only ? !ordPicked(o, only) : ex.indexOf(o.id) >= 0) return;
      if (!ordPoIn(o, start, end)) return;
      var d = measure === 'unitsShipped' ? ordUnits(o) : ordValue(o);
      if (d > 0.005) { sum += d; n++; }
    });
    return n ? { target: Math.round(sum * 100) / 100, direction: 'up', how: 'po', n: n } : null;
  }
  // one listed item's own target: { t: number | { lo, hi }, dir? } | null
  function ordItemTarget(it, mode, em, today) {
    var o = it.ord;
    if (!o) return null;
    switch (mode) {
      case 'zero': return { t: 0 };
      case 'req': {
        var ks = ordReqTargets(o, em, it.req);
        if (ks.length !== 1 || ks[0].targetType === 'binary') return null;
        var k0 = ks[0], tt = k0.target, d = k0.direction === 'down' ? 'down' : k0.direction === 'range' ? 'range' : 'up';
        if (it.units != null && !(it.units > 0)) return null;      // a total of an area: nothing shipped, nothing due from it
        var x = function (v) { return it.units != null ? Number((v * it.units).toPrecision(12)) : v; };   // one unit's, for each unit shipped
        if (d === 'range') return tt && typeof tt === 'object' && ordNum(tt.lo) != null && ordNum(tt.hi) != null ? { t: { lo: x(tt.lo), hi: x(tt.hi) }, dir: 'range' } : null;
        return ordNum(tt) != null ? { t: x(tt), dir: d } : null;
      }
      case 'lead': { var r = ordNum(o.receivedOn), h = ordCommittedShip(o); return r == null || h == null ? null : { t: ordWdBetween(r, h) }; }
      case 'agree': {
        var st = ordAgreeStep(o), r0 = ordNum(o.receivedOn);
        if (!st || ordAgreeSkipped(o, st) || r0 == null) return null;
        var due = ordStepDueOn(o, st);
        return due == null ? null : { t: ordWdBetween(r0, due) };
      }
      case 'terms': {
        var inv = it.inv ? (it.inv.sent ? it.inv : null) : o.invoice, on = inv ? ordNum(inv.on) : null, dueOn = inv ? ordNum(inv.dueOn) : null;
        if (on != null && dueOn != null) return { t: dueOn - on };
        return ordNum(o.terms) != null ? { t: o.terms } : null;
      }
      case 'owedOk': {
        if (!it.counts) return null;
        var dd = it.inv ? it.inv.dueOn : o.invoice ? ordNum(o.invoice.dueOn) : null;
        return { t: dd != null && today > dd ? 0 : it.inv ? it.inv.balance : ordBalance(o) };
      }
    }
    return null;
  }
  function pullTargetStat(stat, xs) { if (!xs.length) return null; var v = stat === 'sum' ? statSum(xs) : computeStat(stat, xs); return v == null ? null : Number(v.toPrecision(12)); }
  // the rule a blank target follows for this measure, statistic and picks: 'all' | 'none' (states), a number mode (ORD_TGT), or null: never
  function ordTargetRule(kpi, res) {
    var measure = kpi.pull.measure, stat = res.stat;
    if (res.kind === 'state') {
      var good = ORD_GOOD[measure], picks = res.states || [];
      if (!good || !picks.length) return null;
      var allGood = picks.every(function (x) { return x === good; }), noneGood = picks.indexOf(good) < 0;
      return allGood ? 'all' : noneGood ? 'none' : null;
    }
    var mode = ORD_TGT[measure];
    if (res.kind !== 'number' || !mode || stat === 'count' || stat === 'stddev' || stat === 'cv' || stat === 'range') return null;
    return (mode === 'po' || mode === 'prog') && stat !== 'sum' ? null : mode;
  }
  // delivering them (row 7): what the POs of the items listed ask for, those left out by hand or not picked apart
  function ordProgTarget(res) {
    var sum = 0, n = 0;
    (res.items || []).forEach(function (it) {
      if (it.host || it.hand || it.why === 'notPicked' || !it.det || it.det.due == null) return;
      if (it.det.due > 0) { sum += it.det.due; n++; }
    });
    return n ? { target: Number(sum.toPrecision(12)), direction: 'up', how: 'po', n: n } : null;
  }
  function pulledTargetCompute(kpi, src, c, opts) {
    var pull = kpi.pull, measure = pull.measure, ms = PULL_MEASURES[measure];
    if (!ms || ms[0] !== pull.each) return null;
    var od = src.orders && src.orders.orders;
    if (!od || typeof od !== 'object') return null;                 // no Orders document (the Hub): no target from it, as no value
    var res = pulledResult(kpi, src, opts);
    if (!res) return null;
    var stat = res.stat, kind = res.kind, mode = ordTargetRule(kpi, res);
    if (!mode) return null;
    if (kind === 'state') return { target: mode === 'all' ? (stat === 'count' ? res.n : 100) : 0, direction: mode === 'all' ? 'up' : 'down', how: mode, n: res.n };
    if (mode === 'po') return ordPoTarget(kpi, src, measure);
    if (mode === 'prog') return ordProgTarget(res);
    var em = mode === 'req' ? pullEm(src, c) : null, today = pullToday(src), ts = [], dirs = [];
    (res.items || []).forEach(function (it) {
      if (it.host || it.hand || it.why === 'notPicked') return;
      var t = ordItemTarget(it, mode, em, today);
      if (t == null) return;
      ts.push(mode === 'req' ? ordTimesK(t.t, ordUnitK(pull)) : t.t);
      var d = mode === 'req' ? t.dir : ORD_TGT_DIR[measure];
      if (dirs.indexOf(d) < 0) dirs.push(d);
    });
    var dir = mode === 'req' ? (dirs.length === 1 ? dirs[0] : null) : ORD_TGT_DIR[measure];
    if (!dir) return null;
    if (/^(count|share)(Above|Below)$/.test(stat)) {                // which side of the threshold is the good one
      if (dir === 'range') return null;
      var bad = (dir === 'down') === /Above$/.test(stat);
      return bad ? { target: 0, direction: 'down', how: 'none', n: res.n } : { target: /^count/.test(stat) ? res.n : 100, direction: 'up', how: 'all', n: res.n };
    }
    if (!ts.length) return null;
    if (dir === 'range') {
      var lo = pullTargetStat(stat, ts.map(function (x) { return x.lo; })), hi = pullTargetStat(stat, ts.map(function (x) { return x.hi; }));
      return lo == null || hi == null ? null : { target: { lo: lo, hi: hi }, direction: 'range', how: mode, n: ts.length };
    }
    var v = pullTargetStat(stat, ts);
    return v == null ? null : { target: v, direction: dir, how: mode, n: ts.length };
  }
  // pulledTarget(kpi, src?, opts?) -> the target the orders give a KPI over them with none typed (above), or null.
  //   opts.fresh: a draft being edited, worked out without the cache
  function pulledTarget(kpi, src, opts) {
    if (!pullTargetBlank(kpi)) return null;
    src = src || pullSourceFor(null);
    var c = pullCache(src), fresh = !!(opts && opts.fresh) || !kpi.id;
    if (!fresh && c.tgts.hasOwnProperty(kpi.id)) return c.tgts[kpi.id];
    var t = null;
    try { t = pulledTargetCompute(kpi, src, c, fresh ? { fresh: true } : null); } catch (e) { t = null; }
    if (!fresh) c.tgts[kpi.id] = t;
    return t;
  }
  // pulledTargetRule(kpi, src?, opts?) -> true where the orders set this KPI's target when it is left blank, though they may give
  //   none yet (pulledTarget is null until one they read does: no order shipped complete, no PO in the period); false where they never do
  function pulledTargetRule(kpi, src, opts) {
    if (!kpi || !kpi.pull || typeof kpi.pull !== 'object') return false;
    var ms = PULL_MEASURES[kpi.pull.measure];
    if (!ms || ms[0] !== kpi.pull.each) return false;
    var res = null;
    try { res = pulledResult(kpi, src || pullSourceFor(null), opts); } catch (e) { res = null; }
    return !!res && !!ordTargetRule(kpi, res);
  }

  function pulledCompute(kpi, src, c) {
    var pull = kpi.pull || {}, ms = PULL_MEASURES[pull.measure];
    var win = pullWindow(pull.window, src, kpi);
    if (!ms || ms[0] !== pull.each) return { value: null, n: 0, k: 0, kind: null, measure: pull.measure || null, stat: kpi.statistic || null, thr: null, states: [], win: win, items: [] };
    var kind = ms[1], stats = PULL_STATS[kind];
    var stat = stats.indexOf(kpi.statistic) >= 0 ? kpi.statistic : stats[0];
    var thrN = Number(kpi.threshold), thr = (kpi.threshold != null && kpi.threshold !== '' && isFinite(thrN)) ? thrN : 0;
    var st = PULL_STATES[pull.measure];
    var picks = (Array.isArray(pull.states) && pull.states.length) ? pull.states.slice() : (st ? st[1].slice() : []);
    var above = /Above$/.test(stat), thrStat = /^(count|share)(Above|Below)$/.test(stat);
    var only = (pull.follow === false && Array.isArray(pull.items)) ? pull.items : null;
    var ex = Array.isArray(pull.exclude) ? pull.exclude : [];
    var ordKind = !!PULL_ORDER_EACH[pull.each];
    var items = ordKind ? pullOrderItems(kpi, src, c) : pullItems(kpi, src, pullObjectives(kpi, src));
    if (ordKind && kind === 'event') win = pullOrderWindow(kpi, src, items);
    // picked by hand: an item, or (over orders) its order, so the shipments of an order picked count
    var picked = function (x) { return only.indexOf(x.id) >= 0 || (!!x.ord && only.indexOf(x.ord.id) >= 0); };
    var xs = [], n = 0, k = 0, wk = 0, wn = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], ev;
      if (it.host) ev = { counts: false, why: 'host', det: {} };
      else if (only && !picked(it)) ev = { counts: false, why: 'notPicked', det: {} };
      else if (!only && (ex.indexOf(it.id) >= 0 || (!!it.ord && ex.indexOf(it.ord.id) >= 0))) { ev = pullEval(it, pull.measure, src, c, win); ev = { counts: false, why: 'hand', det: ev.det || {} }; it.hand = true; }
      else ev = pullEval(it, pull.measure, src, c, win);
      it.counts = !!ev.counts; it.why = ev.counts ? null : ev.why; it.det = ev.det || {};
      it.hand = !!it.hand; it.hit = false;
      if (ev.counts) {
        n++;
        if (kind === 'number') {
          it.num = ev.num; xs.push(ev.num);
          if (thrStat && (above ? ev.num > thr : ev.num < thr)) { it.hit = true; k++; }
        } else if (kind === 'state') {
          it.state = ev.state;
          var wv = pullItemWeight(it); it.weight = wv; wn += wv;
          if (picks.indexOf(ev.state) >= 0) { it.hit = true; k++; wk += wv; }
        } else k++;
      }
    }
    return { value: pullStatistic(kind, stat, xs, k, n, win, { k: wk, n: wn }), n: n, k: k, wk: wk, wn: wn, kind: kind, measure: pull.measure, stat: stat, thr: thrStat ? thr : null, states: picks, win: win, items: items };
  }
  function pulledResult(kpi, src, opts) {
    if (!kpi || !kpi.pull || typeof kpi.pull !== 'object') return null;
    src = src || pullSourceFor(null);
    var c = pullCache(src);
    var fresh = !!(opts && opts.fresh) || !kpi.id;
    if (!fresh && c.vals.hasOwnProperty(kpi.id)) return c.vals[kpi.id];
    var key = kpi.id || '__fresh__';
    if (c.busy[key]) { c.cycle = true; return null; }             // the KPI reads itself back: no value
    c.busy[key] = 1; c.depth++;
    var before = c.cycle, res = null;
    c.cycle = false;
    try { res = pulledCompute(kpi, src, c); } catch (e) { res = null; }
    var hit = c.cycle;
    delete c.busy[key]; c.depth--;
    if (!fresh && !hit) c.vals[kpi.id] = res;                      // a value worked out across a loop is not kept
    c.cycle = (before || hit) && c.depth > 0;
    return res;
  }
  function pulledValue(kpi, src) { var r = pulledResult(kpi, src); return r ? r.value : null; }
  // the value effectiveValueEntry takes for a pulled KPI (null: nothing to pull yet)
  function pulledEntryValue(kpi, execDocs) { return pulledValue(kpi, pullSourceFor(execDocs)); }

  var API = {
    allocId: allocId,
    kpiScore: kpiScore,
    kpiScoreResolved: kpiScoreResolved,
    kpiScoreRaw: kpiScoreRaw,
    kpiScoreParts: kpiScoreParts,
    kpiSample: kpiSample,
    hostSample: hostSample,
    keyResultSample: keyResultSample,
    objectivePartialCount: objectivePartialCount,
    kpiCurrentValue: kpiCurrentValue,
    kpisFor: kpisFor,
    groupMembers: groupMembers,
    definerOf: definerOf,
    kpiDirection: kpiDirection,
    kpiUnit: kpiUnit,
    kpiName: kpiName, kpiSourceName: kpiSourceName,
    effTarget: effTarget,
    effValue: effValue,
    linkOf: linkOf,
    rootOf: rootOf,
    wouldCreateCycle: wouldCreateCycle,
    compositionChildren: compositionChildren,
    compositionParents: compositionParents,
    descendantModels: descendantModels,
    wouldComposeCycle: wouldComposeCycle,
    importableModelKpis: importableModelKpis,
    rawScore: rawScore,
    childrenOf: childrenOf,
    effectiveTarget: effectiveTarget,
    effectiveValue: effectiveValue,
    migrateKpiLinks: migrateKpiLinks,
    KPI_LEVEL: KPI_LEVEL,
    computeStat: computeStat,
    hasTarget: hasTarget,
    rollupUnit: rollupUnit,
    unitIdOfDivision: unitIdOfDivision,
    divisionsInUnit: divisionsInUnit,
    divisionKind: divisionKind,
    ownersOf: ownersOf, divisionOwnerEmails: divisionOwnerEmails,
    objectivesOwnedIn: objectivesOwnedIn, assigneeOptions: assigneeOptions, initialsOf: initialsOf,
    readingSourceId: readingSourceId,
    effValueSource: function(kpi, kpis, execDocs){ return effectiveValueEntry(kpi, kpis, execDocs); },
    sourcesOf: sourcesOf,
    readingCount: readingCount,
    scoreEmbeddedKpi: scoreEmbeddedKpi,
    subKrScore: subKrScore,
    keyResultScore: keyResultScore,
    keyResultOwnScore: keyResultOwnScore,
    okrParentOf: okrParentOf, okrIsLinked: okrIsLinked, okrKrLinks: okrKrLinks, okrKrParts: okrKrParts, okrFeedWeight: okrFeedWeight,
    okrChildren: okrChildren, okrAncestors: okrAncestors, okrWouldLoop: okrWouldLoop, okrDropLinks: okrDropLinks,
    initParentOf: initParentOf, initAncestors: initAncestors, initLevel: initLevel, initChildren: initChildren, initBranch: initBranch,
    initWouldLoop: initWouldLoop, msInitIds: msInitIds, msInInit: msInInit,
    milestoneEffectiveWeights: milestoneEffectiveWeights,
    milestoneStepContribution: milestoneStepContribution,
    milestoneKrScore: milestoneKrScore,
    milestoneLiveSteps: milestoneLiveSteps, ordMilestoneCompletion: ordMilestoneCompletion,
    tileHealth: tileHealth,
    boardSummary: boardSummary, tileInBacklog: tileInBacklog, backlogByLane: backlogByLane,
    normDoneWindow: normDoneWindow, doneTileAge: doneTileAge, doneSplit: doneSplit, doneByRecency: doneByRecency,
    hubSessionEmail: hubSessionEmail, doneVal: doneVal, reconcileDone: reconcileDone,
    backlogTiles: backlogTiles, activeTiles: activeTiles,
    dropTile: dropTile,
    gateDueDates: gateDueDates,
    parseReads: parseReads,
    keyReadValueList: keyReadValueList,
    statSummary: statSummary,
    keyReadStat: keyReadStat,
    keyReadReadings: keyReadReadings,
    readingValues: readingValues,
    readingEntries: readingEntries,
    reconstructConnected: reconstructConnected,
    keyReadReadingRows: keyReadReadingRows,
    connSrcKey: connSrcKey,
    keyReadCurrent: keyReadCurrent,
    experimentDataComplete: experimentDataComplete,
    readsComplete: readsComplete,
    keyReadTestValue: keyReadTestValue,
    buildStatReadings: buildStatReadings,
    validateAnalysisIndex: validateAnalysisIndex,
    analysisIndexSamples: analysisIndexSamples,
    analysisRecentSamples: analysisRecentSamples,
    analysisSearch: analysisSearch,
    analysisSampleValues: analysisSampleValues,
    analysisFiltersActive: analysisFiltersActive,
    analysisKeyUnit: analysisKeyUnit,
    analysisSrcKey: analysisSrcKey,
    buildImportUpdates: buildImportUpdates,
    moveObjectivePayload: moveObjectivePayload,
    objectivePayloadCounts: objectivePayloadCounts,
    gateTileState: gateTileState,
    boardGateSummary: boardGateSummary,
    milestoneGanttSteps: milestoneGanttSteps,
    keyResultPaceBand: keyResultPaceBand,
    keyResultPace: keyResultPace,
    stageGateScore: stageGateScore,
    gateAtTarget: gateAtTarget,
    setScore: setScore,
    objectiveGateReadiness: objectiveGateReadiness,
    gatesForSet: gatesForSet,
    setsForObjective: setsForObjective,
    hostScore: hostScore,
    milestoneScore: milestoneScore,
    milestoneAchieved: milestoneAchieved,
    krsForObjective: krsForObjective,
    objectiveScore: objectiveScore,
    score: score,
    boundsOf: boundsOf,
    band: band,
    rollupObjective: rollupObjective,
    rollupInitiative: rollupInitiative,
    initiativeScoreParts: initiativeScoreParts,
    rollupDivision: rollupDivision,
    rollupCompany: rollupCompany,
    withPortfolio: withPortfolio,
    PORTFOLIO_KEY: PORTFOLIO_KEY,
    ownClass: ownClass,
    initClassOf: initClassOf,
    initClassFrom: initClassFrom,
    effClass: effClass,
    effProduct: effProduct,
    effModel: effModel,
    quarterRange: quarterRange,
    quarterSpan: quarterSpan,
    quarterSpanImplied: quarterSpanImplied,
    quarterSpanRange: quarterSpanRange,
    toggleQuarter: toggleQuarter,
    toggleYear: toggleYear,
    yearQuarters: yearQuarters,
    GANTT_YEARS_MAX: GANTT_YEARS_MAX, GANTT_YEARS_DEFAULT: GANTT_YEARS_DEFAULT,
    ganttYearsPref: ganttYearsPref, ganttGridYears: ganttGridYears, ganttYearsSet: ganttYearsSet,
    quarterList: quarterList,
    groupObjectives: groupObjectives,
    groupMilestones: groupMilestones,
    validateClassification: validateClassification,
    sliceScore: sliceScore,
    cascade: cascade,
    activeCatchupPlan: activeCatchupPlan, catchupEntry: catchupEntry, objectiveEndState: objectiveEndState, finalOf: finalOf, finalScore: finalScore, closedIn: closedIn, objectiveData: objectiveData, withObjectiveData: withObjectiveData,
    isEnd: isEnd, endWord: endWord, copyIdOf: copyIdOf, isCopyId: isCopyId, liveIdOf: liveIdOf, continuedId: continuedId, quarterIndex: quarterIndex, stampFinals: stampFinals, clearFinals: clearFinals, orderOpenFor: orderOpenFor,
    carryOf: carryOf, carryDates: carryDates, carryDated: carryDated, continueObjective: continueObjective, takeBackWhy: takeBackWhy, takeBackObjective: takeBackObjective, undoContinue: undoContinue, pullSpan: pullSpan,
    planRevision: planRevision, planRevisionDay: planRevisionDay,
    planVersionsOf: planVersionsOf, latestPlanVersion: latestPlanVersion,
    nextPlanVersionNumber: nextPlanVersionNumber, capturePlanSnapshot: capturePlanSnapshot,
    diffPlanSnapshots: diffPlanSnapshots, diffGateDetails: diffGateDetails, gateVersionMarks: gateVersionMarks,
    planVersionSummary: planVersionSummary,
    milestoneState: milestoneState, milestonePaused: milestonePaused,
    commitRecord: commitRecord, commitOf: commitOf, isCommitted: isCommitted, ownOut: ownOut,
    pausedMilestoneIds: pausedMilestoneIds, setMilestoneState: setMilestoneState,
    classifyGate: classifyGate,
    classifiedTargets: classifiedTargets,
    targetKpisInScope: targetKpisInScope,
    // FMEA / risk register
    calcRpn: calcRpn,
    readingsFor: readingsFor,
    readingBatches: readingBatches,
    entryBatchOf: entryBatchOf,
    latestEntryBatch: latestEntryBatch,
    currentBatchReadings: currentBatchReadings,
    latestBatchId: latestBatchId,
    newBatchId: newBatchId,
    fmeaNodeExperiments: fmeaNodeExperiments,
    fmeaExpProgress: fmeaExpProgress,
    fmeaAllExperiments: fmeaAllExperiments,
    fmeaNextExpCode: fmeaNextExpCode,
    etbTreesOf: etbTreesOf,
    etbTreeById: etbTreeById,
    etbActiveTree: etbActiveTree,
    nextStepRange: nextStepRange,
    fmeaEvidenceRollup: fmeaEvidenceRollup,
    rpnBand: rpnBand,
    fmeaScaleLabel: fmeaScaleLabel,
    FMEA_SCALES: FMEA_SCALES,
    worstRpn: worstRpn,
    worstUnresolvedRpn: worstUnresolvedRpn,
    fmeaProblemsFor: fmeaProblemsFor,
    fmeaRollup: fmeaRollup,
    fmeaId: fmeaId,
    blankProblem: blankProblem,
    blankMode: blankMode,
    blankEffect: blankEffect,
    blankCause: blankCause,
    migrateProblem: migrateProblem,
    // the RAID log (December 5)
    RAID_LISTS: RAID_LISTS, RAID_IDS: RAID_IDS, RAID_MARGIN: RAID_MARGIN,
    raidItems: raidItems, raidFind: raidFind, raidNextNo: raidNextNo, raidAdd: raidAdd, raidRemove: raidRemove,
    raidFollowed: raidFollowed, raidAssumptionAttention: raidAssumptionAttention, raidIssueAttention: raidIssueAttention,
    raidDepState: raidDepState,
    // pulled KPIs
    cacheOn: cacheOn, cacheOff: cacheOff, cacheStats: cacheStats,
    setPullSource: setPullSource, pulledResult: pulledResult, pulledValue: pulledValue, pulledTarget: pulledTarget, pulledTargetRule: pulledTargetRule, ordStepDueOn: ordStepDueOn, ordAreaTotal: ordAreaTotal, ordAreaQty: ordAreaQty, ordAreaUnit: ordAreaUnit, ordCalc: ordCalc, ordSpecNum: ordSpecNum, ordSpecShown: ordSpecShown, ordLineKind: ordLineKind, ordSpecFields: ordSpecFields, ordSpecPer: ordSpecPer, ordSpecUnits: ordSpecUnits, ordMadeLog: ordMadeLog, ordLineDone: ordLineDone, ordLineProg: ordLineProg,
    PULL_MEASURES: PULL_MEASURES, PULL_STATES: PULL_STATES, PULL_STATS: PULL_STATS,
    pullDayOfIso: pullDayOfIso, pullIsoOfDay: pullIsoOfDay, pullTreeEnd: pullTreeEnd,
    // exposed for tests / shells
    _mean: mean, _clamp: clamp, _progressLinear: progressLinear, _progressRange: progressRange
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.RDCore = API;

})(typeof window !== 'undefined' ? window : this);
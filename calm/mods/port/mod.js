/* ============================================================================
   port: an objective that follows the Analysis Portal (December 23; N-6, K-1 to K-8 all A: claude/portal-kpis.md).
   Every sample its people analyze in its quarter gives its values to the objective's KPIs by itself.
     the rules          the engine's, RD.portal: which samples count, what each KPI and stage-gate reads of them, what is stored
                        (doc.portal[objective], kpi.follow, gate.ownSamples, gate.passedBy; rdcore.js says the shapes)
     who applies them   the broker, with that same engine, when the portal stores a sample, a moment after a page saves something
                        they rest on, and at 2 AM (broker/portal_routes.py); and this page, when someone changes the rule here. So
                        the two agree, and a page open meanwhile only draws
     what a KPI reads   ordinary readings with src.follow, one per sample. What is shown as read now is always those, the
                        document's own; the samples beside them (how many there are, how each did) come from the portal's list, read
                        when something on screen needs it. Without the list the values still stand, and no rule can be changed

   Execution: the Samples tab (samples), its sheet (port.rule), a line on the key results and the stage-gates, and the KPI rows'
   samples (KPI.row calls PORT.kpiRow). My Projects: the KPI rows, and "Your portal samples" (mine-port). Who may change what:
   the objective's owners, its division's lead, the CTO and the CEO; leaving a sample out, whoever analyzed it too. In a locked
   plan a change of the rule or of how something is read is a revision, with a reason (K-6): it opens the sheet with the change
   made and a Why to fill in. Leaving a sample out, pinning one and picking by hand aren't.

   Each line of the sheet reads fuel cells or electrolyzers, in a unit that can be changed, and shows what it reads now (December 26:
   V-1 B, V-2 A, V-3 A of claude/portal-connection.md). The type is the value's own (RD.analysisType) and isn't stored; the unit is the
   KPI's, and changing it takes every number kept in it along (RD.portal.setUnit). Under every KPI that follows, wherever it is
   listed, the samples its score rests on are named (readsOf).

     PORT.on(C, objId)       does the objective follow the portal (Execution's shell shows the tab)
     PORT.look(C, objId)     everything the page draws of one objective, or null
     PORT.kpiRow(C, ctx, T, k, row, { name, edKey })   the row of a KPI that follows, in any KPI table
     PORT.readsOf(C, k)      the line under it: every sample it reads, and what was measured there
     PORT.baseType(C, objId) the type of cell an objective's division makes: 'fc' | 'elx'; PORT.saysType(name): what a KPI's name says, or ''
     PORT.apply(C, D, objId) inside a change: the readings and gates as the rule says now
     PORT.openSet(C, ctx, fn)   the sheet; fn(rule, doc) a change made in it before it opens
     PORT.reviseWith(C, ctx, steps)   the sheet with what a lock kept out filled in (kit/safe.js; steps: [{ was, mine }])
   ========================================================================== */
const PORT = (function () {
  const R = RD.portal, W = 128, MID = 17;
  const arr = (x) => (Array.isArray(x) ? x : []), low = (v) => String(v == null ? '' : v).trim().toLowerCase(), copy = (x) => JSON.parse(JSON.stringify(x));
  const MODES = [['one', 'One sample', 'Every KPI reads the same sample, the best overall'], ['best', 'Best of each', 'Each KPI reads its own best sample'], ['stat', 'Statistics', 'Each KPI’s own statistic, over the samples it asks for']];
  const STATS = [['average', 'Average'], ['median', 'Median'], ['max', 'Maximum'], ['min', 'Minimum'], ['stddev', 'Std deviation'], ['cv', 'CV'], ['range', 'Range']];
  const SPREAD = /^(stddev|cv|range)$/, LEVELS = STATS.filter((x) => !SPREAD.test(x[0]));   // a spread needs a target of its own, so the toggle never offers one
  const WORDS = { average: 'Average', median: 'Median', max: 'Highest', min: 'Lowest', stddev: 'Std deviation', cv: 'CV', range: 'Range' };
  /* the portal's names for its values, shorter where its analysis is said beside them; and what a KPI made from one is called */
  const SHORT = { 'j_xover corrected': 'corrected', '|j_xover|': 'as measured', 'Average ECSA': 'average', 'Final ECSA': 'final', 'j_xover initial': 'crossover at the start', 'j_xover final': 'crossover at the end', 'R_short final': 'short resistance at the end', V_initial: 'voltage at the start', V_final: 'voltage at the end', HFR_initial: 'HFR at the start', HFR_final: 'HFR at the end', R_short: 'short resistance', j_max: 'peak current density', 'V @ j_max': 'voltage at the peak' };
  const NAMES = { OCV: 'Open-circuit voltage', HFR: 'High-frequency resistance', '|j_xover|': 'H₂ crossover, as measured', 'j_xover corrected': 'H₂ crossover, corrected', R_short: 'Short resistance', 'Average ECSA': 'Electrochemical surface area', 'Final ECSA': 'Electrochemical surface area after cleaning', j_max: 'Peak current density', 'V @ j_max': 'Voltage at peak current density', 'OCV initial': 'Open-circuit voltage at the start', 'j_xover initial': 'H₂ crossover at the start', 'j_xover final': 'H₂ crossover at the end', 'R_short final': 'Short resistance at the end', V_initial: 'Voltage at the start', V_final: 'Voltage at the end', HFR_initial: 'High-frequency resistance at the start', HFR_final: 'High-frequency resistance at the end', Duration: 'Test duration' };
  const METRICS = Object.keys(RD.ANALYSIS_METRICS).reduce((l, a) => l.concat(RD.ANALYSIS_METRICS[a][2].map((m) => RD.analysisMetric(a, m[0]))), []);
  const metOf = (f) => (f ? RD.analysisMetric(f.a, f.key) : null);
  const shortKey = (k) => SHORT[k] || k;
  /* the two types of cell (RD.ANALYSIS_TYPES), and the type a value is measured on: '' for one the suite's table doesn't know */
  const TYPES = Object.keys(RD.ANALYSIS_TYPES).map((t) => [t, RD.ANALYSIS_TYPES[t]]), typeOf = (f) => (f ? RD.analysisType(f.a) : '');
  const typeWord = (t) => RD.ANALYSIS_TYPES[t] || RD.ANALYSIS_TYPES.fc, typeWords = (t) => typeWord(t).toLowerCase() + 's', otherType = (t) => (t === 'elx' ? 'fc' : 'elx');
  const bare = (t) => String(t).replace(/^(Electrolyzer|Elx|FC) /, '').replace(/^./, (c) => c.toUpperCase());   // an analysis's name without its type, where that is said beside it
  const metText = (f, s, type) => { const m = metOf(f), n = m ? (s ? m.short : m.analysis) : f.a; return (type ? bare(n) : n) + ', ' + shortKey(f.key); };
  /* the type said with the analysis: "Fuel cell polarization curve, j @ 0.6 V", "Electrolyzer EIS, HFR" */
  const kindText = (f) => { const m = metOf(f), n = m ? bare(m.analysis).replace(/^Pol curve$/, 'Polarization curve') : f.a; return (m ? typeWord(typeOf(f)) + ' ' + (/^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n) : n) + ', ' + shortKey(f.key); };
  const nameOfKey = (k) => { const m = /^(ΔV|V|j) @ (.+)$/.exec(k); return NAMES[k] || (m ? { V: 'Cell voltage at ', j: 'Current density at ', 'ΔV': 'Voltage change at ' }[m[1]] + m[2] : k); };

  /* ------------------------------------------------------------ whose, and where */
  const me = (C) => { const v = C.viewer(); return v ? low(v.email) : ''; };
  const objOf = (C, id) => arr((C.D.portfolio || {}).objectives).find((o) => o && o.id === id) || null;
  const docOf = (C, objId) => { const o = objOf(C, objId); return (o && (C.D.docs || {})['EXEC-' + o.divisionId]) || null; };
  const ruleOf = (C, objId) => { const d = docOf(C, objId); return d ? R.rule(d, objId) : null; };
  const on = (C, objId) => !!objId && !!ruleOf(C, objId);
  const may = (C, objId) => !C.isRo() && !SAFE.endOf(C, objId) && SAFE.mayEnd(C, objOf(C, objId));
  const mineToo = (C, s) => !!s && !!me(C) && s.who.indexOf(me(C)) >= 0;
  const locked = (C, objId) => typeof PLK !== 'undefined' && PLK.lockedObj(C, objId);
  const emOf = (C, objId) => { const o = objOf(C, objId), d = docOf(C, objId); return C.engineMap(o && d ? { [o.divisionId]: d } : {}); };
  const gateTag = (doc, id) => R.gateLabel(doc, id);
  const krTag = (doc, id) => { const r = arr(doc.keyResults).find((x) => x && x.id === id); return r ? KPI._util.krLabel(doc, r) : ''; };
  const tagOf = (doc, k) => (k.hostType === 'stageGate' ? gateTag(doc, k.hostId) : krTag(doc, k.hostId));

  /* ------------------------------------------------------------ the portal's list */
  /* the samples in it, once for each list read; null: there is no list here, or it can't be read (why) */
  function list(C) {
    const ix = C.D.analysis, c = C._ptList || (C._ptList = { ix: undefined, n: 0, samples: null, why: '' });
    if (c.ix !== ix) {
      const v = ix ? RD.validateAnalysisIndex(ix) : null;
      Object.assign(c, { ix: ix, n: c.n + 1, samples: v && v.ok ? R.samples(ix) : null, why: v && !v.ok ? v.reason : '' });
    }
    return c;
  }
  const samples = (C) => list(C).samples;
  /* what to ask the list for: what the documents hold that it lacks, or else why it is needed */
  const asks = (l, how) => { const b = [].concat(...l.map((L) => L.behind)); return b.length ? b : how; };
  /* live: read it when something on screen needs it, again when the document holds a sample it lacks (the broker had a newer one),
     and while the Samples tab is open, a minute after the last time. The sample pages have theirs */
  function need(C, how) {
    if (!LIVE || !C.net || !C.net.loaded) return;
    const s = C._ptAsk || (C._ptAsk = { busy: false, err: null, at: 0 }), t = Date.now(), have = !!C.D.analysis, age = t - (C.net.analysisAt || 0), seen = s.seen || (s.seen = {});
    if (s.busy || C.net.offline || (s.err && t - s.at < 30000)) return;
    const lacks = Array.isArray(how) ? how : [], first = lacks.some((x) => !seen[x]), wait = !have ? 0 : (first ? 4000 : lacks.length || how === 'tab' ? 60000 : Infinity) - age;
    if (wait > 0) {
      /* one came in just after the list was read (several analyzed in a row): the list is asked for again as soon as it may be. One that
         a newer list lacked too waits its minute, and for something else to draw the page */
      if (first && !s.due) { s.due = true; C.later(() => { s.due = false; C.bump(); }, wait + 50); }
      return;
    }
    lacks.forEach((x) => { seen[x] = 1; });
    ask(C, s);
  }
  function ask(C, s) {
    s = s || C._ptAsk || (C._ptAsk = {});
    Object.assign(s, { busy: true, at: Date.now() });
    C.later(() => NET.analysis(C).then(() => { s.busy = false; s.err = null; C.bump(); }, (e) => { s.busy = false; s.err = e || {}; C.bump(); }), 0);
  }
  /* what to say while there are no samples to show: null when there are */
  function listState(C) {
    const c = list(C), s = C._ptAsk || {};
    if (c.samples) return null;
    if (c.why) return { bad: true, text: 'The portal’s list of samples can’t be read here: ' + c.why + '.', again: () => ask(C) };
    if (!LIVE) return { bad: true, text: 'The portal’s samples aren’t here.', again: null };
    if (s.err && !s.busy) return { bad: true, text: s.err.status === 503 ? 'The broker isn’t set up to read the portal’s samples yet.' : s.err.offline ? 'The portal’s samples can’t be read while you’re offline.' : 'The portal’s samples can’t be read right now.', again: () => { ask(C); C.bump(); } };
    return { bad: false, text: 'Reading the portal’s samples…', again: null };
  }

  /* ------------------------------------------------------------ one objective */
  /* what each following KPI reads now, as the document has it: { kpiId: [{ name, v, step, cond, ts, s }] }, the newest test first */
  function readNow(doc, defs, by) {
    const out = {};
    defs.forEach((d) => { out[d.id] = []; });
    arr(doc.kpiUpdates).forEach((u) => { if (u && out[u.kpiId] && u.src && u.src.follow) out[u.kpiId].push({ name: String(u.src.sample || ''), v: Number(u.value), step: u.src.step || '', cond: u.src.cond || {}, ts: u.timestamp || 0, s: by[u.src.sample] || null }); });
    Object.keys(out).forEach((id) => out[id].sort((a, b) => (a.s && b.s ? R.newest(a.s, b.s) : b.ts - a.ts)));
    return out;
  }
  /* { o, doc, rule, mode, em, view (RD.portal.view), ks, gs (its KPIs and stage-gate targets, RD.portal.def), rows, inn (the samples that
       count), now: { kpiId: what it reads }, used: { kpiId: { sample: 1 } }, sample (the one 'one' reads), ones (every one it reads),
       split ({ fc, elx }, one of each type instead, when the KPIs on the toggle read both and no sample has them all; RD.portal.split),
       kinds (the types of cell it reads), score, ready (the portal's list is here), ended, late: what the rule would change that isn't in
       yet, or null } */
  function look(C, objId) {
    const c = list(C);
    return C.keep('port.look|' + c.n + '|' + objId, () => {
      const o = objOf(C, objId), doc = docOf(C, objId), rule = doc && R.rule(doc, objId);
      if (!o || !rule) return null;
      const em = emOf(C, objId), S = c.samples, v = R.view(em, o.divisionId, objId, S || []), by = {};
      (S || []).forEach((s) => { by[s.name] = s; });
      const now = readNow(doc, v.every, by), used = {}, ended = !!SAFE.endOf(C, objId), ch = S && !ended ? R.changes(em, o.divisionId, objId, S, C.D.today) : null;
      v.every.forEach((d) => { used[d.id] = {}; now[d.id].forEach((x) => { used[d.id][x.name] = 1; }); });
      const mode = MODES.some((m) => m[0] === rule.mode) ? rule.mode : 'best', tog = v.ks.filter((d) => !d.way), ones = mode === 'one' ? K.uniq(tog.map((d) => (now[d.id][0] || {}).name).filter(Boolean)) : [];
      const split = S ? !!R.split(v, tog) : ones.length > 1, oneOf = (t) => { const d = tog.find((y) => typeOf(y.f) === t && now[y.id][0]); return d ? now[d.id][0].name : ''; };   // without the portal's list, from what the document reads
      const L = { objId: objId, o: o, doc: doc, rule: rule, mode: mode, em: em, view: v, ks: v.ks, gs: v.gs, every: v.every, rows: v.rows, inn: v.inn, now: now, used: used, by: by, ready: !!S, ended: ended,
        sample: split ? '' : ones[0] || '', ones: ones, split: split ? { fc: oneOf('fc'), elx: oneOf('elx') } : null, kinds: K.uniq(v.every.map((d) => typeOf(d.f)).filter(Boolean)), score: RD.objectiveScore(objId, em), late: ch && !ch.same ? ch : null };
      /* readings from a sample this list lacks, or from a later analysis than it has: the broker had a newer list */
      L.behind = !S ? [] : K.uniq([].concat(...v.every.map((d) => now[d.id].filter((x) => !x.s || (x.ts && Date.parse(x.s.ts) < x.ts)).map((x) => x.name + '@' + x.ts))));
      return L;
    });
  }
  /* the three ways to get a value, each with what it would read and score; the one in use scores what the objective does */
  function ways(C, L) {
    return C.keep('port.ways|' + list(C).n + '|' + L.objId, () => {
      const out = {};
      MODES.forEach((m) => { const r = R.reads(L.view, m[0], m[0] !== 'one'); out[m[0]] = { r: r, score: m[0] === L.mode ? L.score : R.score(L.view, r.by, m[0]) }; });
      return out;
    });
  }

  /* ------------------------------------------------------------ small words and numbers */
  const sc = (s) => (s == null ? '—' : F.score(s));
  const low1 = (s) => { s = String(s || '').replace(/[.\s]+$/, ''); return s && /^[A-Z][a-z ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; };
  const short = (name) => String(name || '').replace(/^\d{6}[_-]/, '') || String(name || '');
  const unitIn = (d) => (d.spread ? (d.f.stat === 'cv' ? '%' : d.unit) : d.unit);
  /* the unit its samples' values are in: the KPI's, but the portal's for a CV, which is a share of them, or a KPI with none */
  const inU = (d) => (d.spread && d.f.stat === 'cv' ? (metOf(d.f) || {}).unit : d.unit || (metOf(d.f) || {}).unit) || '';
  const val = (d, v) => (v == null ? '—' : F.u(v, unitIn(d)));
  const crit = (d) => (d.target == null ? 'No target yet' : d.dir === 'range' ? F.n(d.target.lo) + ' to ' + F.u(d.target.hi, d.unit) : (d.dir === 'down' ? '≤ ' : '≥ ') + F.u(d.target, d.unit));
  /* a column's numbers all with as many decimals: three figures of its middle one, six decimals at most. Volts have three: 10 mV between
     two electrolyzers is a lot */
  function dpOf(vs, unit) { if (unit === 'V') return 3; const l = vs.filter((v) => v != null && isFinite(v) && v !== 0).map(Math.abs).sort((a, b) => a - b); return l.length ? Math.max(0, Math.min(6, 2 - Math.floor(Math.log(l[Math.floor(l.length / 2)]) / Math.LN10 + 1e-9))) : 0; }
  const fix = (v, dp) => (v == null || !isFinite(v) ? '—' : F.n(v, dp));
  const names = (l, most) => (l.length > (most || 6) + 1 ? l.slice(0, most || 6).join(', ') + ' and ' + (l.length - (most || 6)) + ' more' : F.list(l));
  const facts = (vs) => { const n = vs.length, m = n ? vs.reduce((a, b) => a + b, 0) / n : null, sd = n > 1 ? Math.sqrt(vs.reduce((a, v) => a + (v - m) * (v - m), 0) / (n - 1)) : null; return { n: n, mean: m, sd: sd, ci: sd == null ? null : T95[Math.min(n - 1, 30)] * sd / Math.sqrt(n) }; };
  const T95 = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
  const needOf = (f) => (Number(f.n) > 0 ? Number(f.n) : 3);
  /* which samples, in words: "of the newest 3", "of all 11", "of 3 picked by hand"; n are in so far */
  function ofText(f, n) { const need = needOf(f); return f.of === 'all' ? (n < need ? 'of all ' + n + ', ' + need + ' needed' : 'of all ' + n) : f.of === 'pick' ? 'of ' + n + ' picked by hand' + (n < need ? ', ' + need + ' needed' : '') : n < need ? 'of the newest ' + need + ', ' + n + ' so far' : 'of the newest ' + need; }
  const wayText = (f, n) => WORDS[f.stat || 'average'] + ' ' + ofText(f, n);
  const statOf = (d, xs) => (xs.length ? RD.computeStat(d.f.stat || 'average', xs) : null);
  const stop1 = (s) => { s = String(s || ''); return /[.?!…]$/.test(s) ? s : s + '.'; };

  /* every sample on one line, better to the right; the tinted part meets the target. l: the samples that have the value; used: those it
     reads; stat: it reads several */
  function strip(d, l, used, stat) {
    const vs = l.map((x) => x.vals[d.id].v), T = (stat && d.spread) || d.target == null ? [] : d.dir === 'range' ? [d.target.lo, d.target.hi] : [d.target], all = vs.concat(T);
    const out = { vb: '0 0 ' + W + ' 34', dots: [], hasT: T.length > 0, hasT2: T.length > 1, tx: '0', t2: '0', gx: '0', gw: '0', line: false, mx: '0', aria: d.name + ': no sample has it yet' };
    if (!all.length) return out;
    const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.05 || 1, a = lo - pad, b = hi + pad, up = d.dir !== 'down' || !T.length;
    const X = (v) => { const t = (v - a) / (b - a); return Math.round((6 + (up ? t : 1 - t) * (W - 12)) * 10) / 10; };
    const at = [], put = (x) => { const ys = [MID, 10, 24, 4.5, 29.5], y = ys.find((q) => !at.some((u) => u.y === q && Math.abs(u.x - x) < 7)) || MID; at.push({ x: x, y: y }); return y; };
    out.dots = l.slice().sort((p, q) => (used[q.name] ? 1 : 0) - (used[p.name] ? 1 : 0)).map((x) => { const v = x.vals[d.id], cx = X(v.v), o = !!used[x.name]; return { cx: String(cx), cy: String(put(cx)), r: o && !stat ? '4.6' : o ? '4' : '3.2', cls: 'pt-dot' + (o ? stat ? ' use' : ' on' : '') + (v.far ? ' far' : ''), o: o }; }).sort((p, q) => (p.o ? 1 : 0) - (q.o ? 1 : 0));
    const us = l.filter((x) => used[x.name]).map((x) => x.vals[d.id].v), m = stat && us.length && !d.spread ? statOf(d, us) : null;
    if (T.length) { const x0 = X(T[0]), x1 = T.length > 1 ? X(T[1]) : W; Object.assign(out, { tx: String(x0), t2: String(x1), gx: String(Math.min(x0, x1)), gw: String(Math.max(0, Math.round(Math.abs(x1 - x0) * 10) / 10)) }); }
    if (m != null) Object.assign(out, { line: true, mx: String(X(m)) });
    if (vs.length) out.aria = d.name + ': ' + F.plural(l.length, 'sample') + ' from ' + F.n(Math.min.apply(null, vs)) + ' to ' + F.n(Math.max.apply(null, vs)) + (T.length ? ', target ' + crit(d) : '');
    return out;
  }

  /* ------------------------------------------------------------ changing it */
  /* inside a change: what the rule says goes into the document. false: there is no list here to say it from (the broker does it then) */
  function apply(C, D, objId) {
    const o = objOf(C, objId), doc = docOf(C, objId), S = samples(C);
    if (!o || !doc || !S) return false;
    const em = RD.withPortfolio(D.portfolio, Object.assign({ [o.divisionId]: doc }, D.spec || {})), ch = R.changes(em, o.divisionId, objId, S, D.today);
    if (ch && !ch.same) R.put(doc, ch);
    C._ptPass = ch ? ch.pass.map((x) => ({ obj: objId, id: x.id, by: x.by })) : [];
    return true;
  }
  /* would this change be one of the plan (K-6)? Tried on a copy */
  function ofPlan(C, objId, fn) {
    const doc = docOf(C, objId), P = C.D.portfolio, x = copy({ kpis: arr(doc.kpis), stageGates: arr(doc.stageGates), keyResults: arr(doc.keyResults), stageGateSets: arr(doc.stageGateSets), stageGateEdges: arr(doc.stageGateEdges), portal: doc.portal || {} }), a = RD.capturePlanSnapshot(x, P, objId);
    fn(R.rule(x, objId), x);
    return !!RD.diffPlanPortal(a, RD.capturePlanSnapshot(x, P, objId));
  }
  /* fn(rule, doc) changes it, and the readings follow. In a locked plan a change of the plan opens the sheet instead, with it made */
  function change(C, objId, fn, msg) {
    if (!C.guard()) return false;
    if (locked(C, objId) && ofPlan(C, objId, fn)) { openSet(C, ctxFor(C, objId), fn); return false; }
    return C.mutate((D) => { const doc = docOf(C, objId), r = doc && R.rule(doc, objId); if (!r || fn(r, doc) === false) return false; apply(C, D, objId); }, { msg: msg || null });
  }
  const ctxFor = (C, objId) => (C.ctx && C.ctx.objId === objId ? C.ctx : { objId: objId, doc: docOf(C, objId), em: emOf(C, objId), today: C.D.today });
  const setModeIn = (mode, pin, other) => (r) => { r.mode = mode; r.pin = pin ? (other ? [pin, other] : pin) : mode === 'one' ? r.pin || '' : ''; };
  /* pinning one of a type leaves the other type's pin as it is */
  const pinToo = (L, name) => { const t = L.split && L.by[name] ? R.kind(L.by[name]) : ''; return t ? R.pins(L.rule).find((n) => L.by[n] && R.kind(L.by[n]) !== t) || '' : ''; };
  function setMode(C, objId, mode, pin) {
    const L = look(C, objId);
    if (!L || (mode === L.rule.mode && pin == null)) return;
    const was = L.score;
    C.closeMenus();
    if (!change(C, objId, setModeIn(mode, pin, pin ? pinToo(L, pin) : ''))) return;
    const N = look(C, objId);
    C.toast((mode === 'one' ? (N.split && N.split.fc && N.split.elx ? 'The fuel cell KPIs read ' + N.split.fc + ', the electrolyzer ones ' + N.split.elx : N.sample ? 'Every KPI reads ' + N.sample : 'No sample has these values yet') : mode === 'best' ? 'Each KPI reads its best sample' : 'Each KPI reads its own statistic') + '. The objective ' + (sc(was) === sc(N.score) ? 'stays at ' + sc(N.score) : 'goes from ' + sc(was) + ' to ' + sc(N.score)) + '.', 'ok');
  }
  function leave(C, objId, name) {
    C.closeMenus();
    if (!C.guard()) return;
    C.ask({ title: 'Leave out ' + name + '?', body: 'It stops counting for every KPI and stage-gate of this objective. It stays in the list with your reason, and you can count it again.', label: 'Why', placeholder: 'A leaky gasket, a wrong area, a stopped test', ok: 'Leave it out',
      onOk: (v) => {
        v = String(v || '').trim();
        if (!v) return 'Say why, so the next person knows.';
        change(C, objId, (r) => { r.left = Object.assign({}, r.left, { [name]: { why: v, by: me(C), at: C.D.today } }); r.pin = R.pins(r).filter((n) => n !== name)[0] || ''; }, name + ' no longer counts.');
      } });
  }
  const back = (C, objId, name) => change(C, objId, (r) => { r.left = Object.assign({}, r.left); delete r.left[name]; }, name + ' counts again.');
  const addPerson = (C, objId, who) => change(C, objId, (r) => { r.people = arr(r.people).concat([who]); }, F.first(who) + '’s samples count too.');
  /* on a gate whose targets read the same samples, which ones and how many is one setting for all of its targets */
  const SHARED = ['of', 'n', 'picks', 'pickedBy', 'pickedAt'], shared = (p) => { const o = {}; SHARED.forEach((x) => { if (x in p) o[x] = p[x]; }); return copy(o); };
  const sameFor = (doc, gateId) => { const g = arr(doc.stageGates).find((x) => x && x.id === gateId); return !g || !g.ownSamples; };
  const matesOf = (C, objId, kid) => { const L = look(C, objId), d = L && L.gs.find((y) => y.id === kid); return d ? R.mates(L.view, d).map((y) => y.id) : []; };
  const setFollowIn = (kid, p, mates) => (r, doc) => {
    const k = arr(doc.kpis).find((x) => x && x.id === kid);
    if (!k || !k.follow) return false;
    k.follow = Object.assign({}, k.follow, p);
    if (k.hostType === 'stageGate' && sameFor(doc, k.hostId)) doc.kpis.forEach((y) => { if (y && y !== k && y.follow && y.hostType === 'stageGate' && y.hostId === k.hostId && arr(mates).indexOf(y.id) >= 0) y.follow = Object.assign({}, y.follow, shared(p)); });
  };
  const setFollow = (C, objId, kid, p, msg) => change(C, objId, setFollowIn(kid, p, matesOf(C, objId, kid)), msg);
  /* the portal, at a sample: Recall opens on it there (its ?sample=, December 23) */
  const PORTAL_URL = 'https://analysis-portal-production.up.railway.app/';
  function openPortal(C, name) {
    C.closeMenus();
    if (!LIVE) { C.toast('Opens ' + name + ' in the Analysis Portal, in a new tab.', 'info'); return; }
    try { window.open(PORTAL_URL + '?sample=' + encodeURIComponent(name), '_blank', 'noopener'); } catch (e) { C.toast('This page couldn’t open the portal.', 'err'); }
  }
  /* the Samples tab of an objective: here in Execution, in a new tab from My Projects */
  function goTab(C, objId, tab) {
    if (APP === 'exec') { if (typeof shellGoTab === 'function') shellGoTab(C, tab || 'samples'); return; }
    if (!LIVE) { C.handoff({ app: 'exec', objective: objId, tab: tab || 'samples' }); C.toast('Opens the objective’s samples in Execution.', 'info'); return; }
    try { window.open('Main.dc.html?objective=' + encodeURIComponent(objId) + '&tab=' + (tab || 'samples') + (C.state.ro ? '&readonly' : ''), '_blank', 'noopener'); } catch (e) { C.toast('This page couldn’t open Execution.', 'err'); }
  }

  /* ------------------------------------------------------------ the Samples tab */
  const FIRST = 40, OUTS = 12;      // rows drawn until someone asks for all of them
  function tabVM(C, ctx) {
    const objId = ctx.objId, L = look(C, objId);
    if (!L) return null;
    need(C, asks([L], 'tab'));
    const S = C.state, r = L.rule, ks = L.ks, mode = L.mode, td = C.D.today, ed = may(C, objId), doc = L.doc, st0 = listState(C);
    const chip = (t, v, n, k) => ({ k: 'pc:' + (k || t), t: t, v: v, n: n ? 'leaves out ' + n : '', hasN: !!n });
    const cut = (b) => L.rows.filter((x) => x.mine && x.state !== 'none' && x.state !== 'left' && (!b.t || b.t === R.kind(x.s)) && !!R.miss(x.s, b)).length;
    const base = {
      canEdit: ed && !st0, edit: () => openSet(C, ctx), wait: st0, ok: !st0, countWords: '',
      chips: [chip('Analyzed by', arr(r.people).length ? F.list(r.people.map((p) => F.first(p))) : 'Anyone'), chip('Tested in', L.view.win ? (L.view.win.q ? F.q(L.view.win.q) : F.day(L.view.win.from) + ' to ' + F.day(L.view.win.to)) : 'No quarter yet')].concat(arr(r.build).filter(R.asked).map((b) => chip(R.field(b.f)[1] + (b.t ? ', ' + typeWords(b.t) : ''), R.askText(b), st0 ? 0 : cut(b)))),
      hasWho: !ed && !C.isRo() && !L.ended, who: 'Its owners, its division’s lead, the CTO and the CEO set what counts. You can leave out a sample you analyzed.'
    };
    if (st0) return base;
    const M = ways(C, L), rank = M.one.r.rank, bestOf = {}, scoreBy = {}, tog = ks.filter((d) => !d.way), all = RD.allKpis(L.em), mixed = K.uniq(ks.map((d) => typeOf(d.f))).length > 1, split = L.split;
    /* the types of cell a sample was measured as, among what the toggle reads; and what it is asked for: every value the toggle reads, or
       those of its types, when each type has a sample of its own */
    const part = (x) => TYPES.map((t) => t[0]).filter((t) => tog.some((d) => (typeOf(d.f) || 'fc') === t && x.vals[d.id])), asked = (x) => { const t = split ? part(x) : null; return t ? tog.filter((d) => t.indexOf(typeOf(d.f) || 'fc') >= 0) : tog; }, had = (x) => tog.filter((d) => x.vals[d.id]).length;
    rank.forEach((x) => { const t = x.t || 'one', y = scoreBy[x.row.name] || (scoreBy[x.row.name] = { n: 0, s: 0, of: 0, full: true }); y.n += x.n; y.s += (x.score == null ? 0 : x.score) * x.n; y.of++; y.full = y.full && x.full && x.score != null; if (!bestOf[t]) bestOf[t] = x.row.name; });
    Object.keys(scoreBy).forEach((n) => { const y = scoreBy[n], row = L.inn.find((x) => x.name === n); scoreBy[n] = y.full && y.n && y.of === (split ? part(row).length : 1) ? y.s / y.n : null; });   // of a sample measured as both types, over the KPIs of both
    /* the columns, one for each of the key results' KPIs */
    const sort = S.port_sort || { k: 'date', d: 1 }, setSort = (k) => C.setState({ port_sort: { k: k, d: sort.k === k ? -sort.d : 1 } }), dps = {};
    const cols = ks.map((d) => {
      const l = L.inn.filter((x) => x.vals[d.id]), rd = L.now[d.id], w = R.way(d, mode), st = w === 'stat', vs = l.map((x) => x.vals[d.id].v), f = facts(vs), dp = dps[d.id] = dpOf(vs.concat(rd.map((x) => x.v)), inU(d)), v = st ? statOf(d, rd.map((x) => x.v)) : rd.length ? rd[0].v : null;
      const pp = RD.kpiScoreParts(d.k, all, L.em), hit = l.filter((x) => R.meets(d, x.vals[d.id].v)).length, spr = st && d.spread, met = v != null && R.meets(d, v);
      const pu = (metOf(d.f) || {}).unit || '';
      return { k: d.id, name: d.name, kind: typeWord(typeOf(d.f)), hasKind: mixed, target: crit(d), pu: 'Portal: ' + pu, hasPu: !!pu && !d.spread && !!d.unit && R.factor(pu, d.unit) !== 1, sortCls: 'pt-hb' + (sort.k === d.id ? ' on' : ''), sort: () => setSort(d.id), sortAria: 'Sort by ' + d.name + ', best first', strip: strip(d, l, L.used[d.id], st),
        now: v == null ? 'Not measured' : spr ? F.n(Number(v.toPrecision(3))) + (d.f.stat === 'cv' ? '%' : '') : fix(v, dp), nowCls: 'pt-now' + (v == null ? ' none' : met ? ' ok' : ''), score: sc(pp.score), scoreCls: 'pt-ns tx-' + F.band(pp.score),
        sub: d.badUnit ? 'Its unit, ' + d.unit + ', isn’t what the portal measures' : v == null ? (mode === 'one' && L.ones.length ? 'on this sample' : '') : st ? (d.way ? wayText(d.f, rd.length) : ofText(d.f, rd.length)) : w === 'best' ? (d.way ? 'Best, ' : '') + short(rd[0].name) : 'step ' + (rd[0].step || '—'),
        isStat: st && !d.way && ed, isWord: st && !d.way && !ed, word: WORDS[d.f.stat || 'average'], apart: !!d.way,
        stat: d.f.stat || 'average', stats: LEVELS.map((x) => ({ v: x[0], label: x[1] })), onStat: (e) => setFollow(C, objId, d.id, { stat: e.target.value }), statAria: 'Statistic for ' + d.name,
        avg: fix(f.mean, dp) + (f.sd == null ? '' : ' ± ' + fix(f.sd, dp)), ci: f.ci == null ? '—' : fix(f.mean - f.ci, dp) + ' to ' + fix(f.mean + f.ci, dp), hit: d.target == null ? '—' : hit + ' of ' + l.length };
    });
    const NIL = 1e9, order = (x) => {
      if (sort.k === 'date') return -x.s.t;
      if (sort.k === 'score') return scoreBy[x.name] == null ? NIL : -scoreBy[x.name];
      const d = ks.find((y) => y.id === sort.k), v = d && x.vals[d.id];
      return !v ? NIL : d.dir === 'range' && d.target ? (v.v < d.target.lo ? d.target.lo - v.v : v.v > d.target.hi ? v.v - d.target.hi : 0) : d.dir === 'down' ? v.v : -v.v;
    };
    const inn = L.inn.slice().sort((a, b) => { const p = order(a), q = order(b); return p === NIL || q === NIL ? p - q || R.newest(a.s, b.s) : (p - q) * sort.d || R.newest(a.s, b.s) * (sort.k === 'date' ? sort.d : 1); });
    const passed = {};
    arr(doc.stageGates).forEach((g) => { if (g && g.objectiveId === objId) arr(g.passedBy).forEach((n) => { (passed[n] = passed[n] || []).push(gateTag(doc, g.id)); }); });
    const who = (s) => F.dayAuto(s.t, td) + (s.by.length ? ', ' + F.list(s.by.slice(-2).map((w) => F.first(w))) : '');
    const rowVM = (x) => {
      const mid = 'port:' + x.name, s = scoreBy[x.name], tags = [], n = had(x), canLeave = !C.isRo() && !L.ended && (ed || mineToo(C, x.s));
      if (!L.ended && x.s.at >= td - 1) tags.push({ t: 'New', cls: 'tag pt-new' });
      ['one', 'fc', 'elx'].forEach((t) => { if (bestOf[t] === x.name) tags.push({ t: t === 'one' ? 'Best overall' : 'Best ' + low(typeWord(t)), cls: 'tag' }); });
      const pinned = mode === 'one' && R.pins(r).indexOf(x.name) >= 0;
      if (pinned) tags.push({ t: 'Pinned', cls: 'tag' });
      if (passed[x.name]) tags.push({ t: 'Passed ' + F.list(passed[x.name]), cls: 'tag' });
      return { k: 'ps:' + x.name, name: x.name, sub: who(x.s), tags: tags, hasTags: tags.length > 0, cls: 'pt-r' + (L.ones.indexOf(x.name) >= 0 ? ' on' : ''),
        cells: ks.map((d) => { const v = x.vals[d.id], u = !!v && !!L.used[d.id][x.name], st = R.way(d, mode) === 'stat'; return { k: d.id, v: v ? fix(v.v, dps[d.id]) : '—', cls: 'pt-v' + (!v ? ' none' : u ? st ? ' use' : ' read' : '') + (v && R.meets(d, v.v) ? ' ok' : '') + (v && v.far ? ' far' : ''), t: v ? d.name + ': ' + F.u(v.v, inU(d)) + (v.step ? ', step ' + v.step : '') + (v.steps > 1 ? ', the ' + (d.f.step === 'last' ? 'last' : 'best') + ' of ' + v.steps + ' steps' : '') + (R.condText(v.cond) ? ', ' + R.condText(v.cond) : '') + (u ? st ? '. In the statistic' : '. The objective reads this one' : '') : 'Not measured under these conditions' }; }),
        score: s == null ? n + ' of ' + asked(x).length : sc(s), scoreCls: 'pt-sc' + (s == null ? ' part' : ''), scoreT: s == null ? 'Only ' + n + ' of ' + F.plural(asked(x).length, (split && part(x).length === 1 ? low(typeWord(part(x)[0])) + ' ' : '') + 'KPI') + (n === 1 ? ' was' : ' were') + ' measured on it' : split ? 'The average score of its ' + F.plural(asked(x).length, (part(x).length === 1 ? low(typeWord(part(x)[0])) + ' ' : '') + 'KPI') : 'What the objective would score on this sample alone',
        menu: { open: C.isMenu(mid), exp: C.isMenu(mid) ? 'true' : 'false', cls: 'above pt-mw' + (C.isMenu(mid) ? ' hot' : ''), toggle: () => C.toggleMenu(mid), aria: 'More for ' + x.name, key: (e) => { if (e && e.key === 'Escape') C.closeMenus(); }, canPin: ed && n > 0 && !pinned, pinLabel: mixed && part(x).length === 1 ? 'Read the ' + low(typeWord(part(x)[0])) + ' KPIs from this one' : 'Read every KPI from this one', pin: () => setMode(C, objId, 'one', x.name), canUnpin: ed && pinned, unpin: () => { C.closeMenus(); change(C, objId, (y) => { y.pin = R.pins(y).filter((q) => q !== x.name)[0] || ''; }, split && part(x).length === 1 ? 'The ' + low(typeWord(part(x)[0])) + ' KPIs read their best one again.' : 'Back to the best overall.'); }, canLeave: canLeave, leave: () => leave(C, objId, x.name), go: () => openPortal(C, x.name) } };
    };
    /* an objective that reads both types, from cells of each: one group of rows for each type, a cell measured as both with the electrolyzers */
    const groupsOf = (l) => {
      const g = mixed ? ['fc', 'elx'].map((t) => [t, l.filter((x) => (R.kind(x.s) || 'fc') === t)]).filter((x) => x[1].length) : [];
      return g.length > 1 ? g.map((x) => ({ k: 'pg:' + x[0], head: F.cap(typeWords(x[0])), n: String(L.inn.filter((y) => (R.kind(y.s) || 'fc') === x[0]).length), hasHead: true, rows: x[1].map(rowVM) })) : [{ k: 'pg:all', head: '', n: '', hasHead: false, rows: l.map(rowVM) }];
    };
    const outs = L.rows.filter((x) => /^(no|blank|left)$/.test(x.state)), bare0 = L.rows.filter((x) => x.state === 'none'), kind = L.kinds.length === 1 ? L.kinds[0] : '', other2 = !kind ? [] : bare0.filter((x) => !R.types(x.s)[kind]), bare = bare0.filter((x) => other2.indexOf(x) < 0);
    const outVM = (x) => { const l = x.state === 'left'; return { k: 'ps:' + x.name, name: x.name, sub: who(x.s), why: l ? 'Left out' + (x.left.by ? ' by ' + F.first(x.left.by) : '') + (x.left.at != null ? ', ' + F.dayAuto(x.left.at, td) : '') + (x.why ? ': ' + stop1(low1(x.why)) : '.') : x.why, isBack: l && !C.isRo() && !L.ended && (ed || mineToo(C, x.s)), isBlank: x.state === 'blank', back: () => back(C, objId, x.name), go: () => openPortal(C, x.name), aria: 'Count ' + x.name + ' again', goAria: 'Add the build of ' + x.name + ' in the portal' }; };
    /* others' samples that would count: who they are, to add with one click */
    const oth = L.rows.filter((x) => x.state === 'other'), whose = {};
    oth.forEach((x) => { const w = (x.s.by.length ? x.s.by : x.s.who).slice(-1)[0]; if (w) (whose[w] = whose[w] || []).push(x.name); });
    const wl = Object.keys(whose).sort((a, b) => whose[b].length - whose[a].length);
    /* a value far from the rest is pointed out, once for each measurement */
    const far = [], seen = {}, readBy = (d, n) => L.every.some((y) => y.f.a === d.f.a && y.f.key === d.f.key && L.used[y.id][n]);
    L.every.forEach((d) => L.inn.forEach((x) => { const v = x.vals[d.id], id = d.f.a + '|' + d.f.key + '|' + x.name; if (v && v.far && !seen[id]) { seen[id] = 1; far.push({ d: d, x: x, v: v }); } }));
    const farT = (y) => { const u = inU(y.d), dp = dpOf([y.v.v].concat(y.v.rest.slice(0, 2)), u); return F.u(y.v.v, u) + ' on ' + y.x.name + ' is far from the other ' + y.v.rest[2] + ' samples (' + fix(y.v.rest[0], dp) + ' to ' + fix(y.v.rest[1], dp) + ')' + (readBy(y.d, y.x.name) ? ', and the objective reads it now.' : '. Nothing reads it now.') + ' Check it' + (ed || mineToo(C, y.x.s) ? ', or leave it out.' : '.'); };
    const news = L.ended ? [] : L.inn.filter((x) => x.s.at >= td - 1), nk = (news[0] || {}).n, evenly = news.every((x) => x.n === nk);
    const distinct = {}; tog.forEach((d) => arr(M.best.r.by[d.id]).forEach((x) => { distinct[x.name] = 1; }));
    const same = tog.length && tog.every((d) => (d.f.of || 'new') === 'new' && needOf(d.f) === needOf(tog[0].f)) ? needOf(tog[0].f) : 0, ap = ks.length - tog.length, apart = ap ? '. ' + ap + ' set apart' : '';
    /* the stage-gates that read these samples, in a line */
    const gl = [], gs = {}; L.gs.forEach((d) => { (gs[d.host] = gs[d.host] || []).push(d); });
    Object.keys(gs).forEach((id) => { const g = doc.stageGates.find((x) => x && x.id === id), l = gs[id]; if (!g) return; if (g.actualDate != null) { gl.push(gateTag(doc, id) + ' passed on ' + F.dayAuto(g.actualDate, td)); return; } const m = l.filter((d) => { const v = RD.kpiScoreResolved(d.k, all, L.em); return v != null && v >= 100; }).length; gl.push(gateTag(doc, id) + ' has ' + m + ' of ' + l.length + ' target' + (l.length === 1 ? '' : 's') + ' met'); });
    const late = L.late ? K.uniq(L.late.put.map((u) => u.src.sample).filter((n) => !L.every.some((d) => L.used[d.id][n]))) : [], showAll = !!S.port_rows, outAll = !!S.port_outs;
    return Object.assign(base, {
      countWords: L.inn.length + ' of ' + (L.inn.length + outs.length) + ' count' + (L.inn.length + outs.length === 1 && L.inn.length === 1 ? 's' : ''),
      modes: MODES.map((m) => ({ k: 'pm-' + m[0], label: m[1], on: mode === m[0] ? 'true' : 'false', cls: 'pt-m' + (mode === m[0] ? ' on' : ''), score: sc(M[m[0]].score), pick: () => setMode(C, objId, m[0]), off: !ed,
        desc: (m[0] === 'one' ? (M.one.r.split && M.one.r.split.fc && M.one.r.split.elx ? 'One of each type' + (R.pins(r).length ? '' : ', the best of each') + ': ' + short(M.one.r.split.fc.name) + ' and ' + short(M.one.r.split.elx.name) : M.one.r.sample ? 'Every KPI reads ' + M.one.r.sample.name + (R.pins(r).indexOf(M.one.r.sample.name) >= 0 ? ', pinned' : ', the best overall') : 'No sample has these values yet') : m[0] === 'best' ? 'Each KPI reads its own best sample, ' + Object.keys(distinct).length + ' of them in all' : same ? 'Each KPI’s own statistic of the newest ' + same + ' samples' : 'Each KPI’s own statistic, of the samples it asks for') + apart })),
      hasModes: ks.length > 0,
      late: L.late ? { t: (late.length ? (late.length === 1 ? late[0] + ' isn’t' : names(late, 3) + ' aren’t') + ' in the KPIs yet.' : 'The KPIs don’t show the latest of these samples yet.') + ' The broker puts ' + (late.length > 1 ? 'them' : 'it') + ' in within about a minute.', can: !C.isRo(), go: () => C.mutate((D) => { apply(C, D, objId); }, { msg: 'The KPIs read the latest samples.' }) } : null,
      hasNews: news.length > 0, news: 'New since yesterday: ' + names(news.map((x) => x.name), 4) + '. ' + (news.length === 1 ? 'It counts' : 'They count') + (!ks.length ? ' for its stage-gates' : evenly ? ' for ' + (nk === ks.length ? 'all ' + ks.length + ' KPIs' : nk + ' of ' + ks.length + ' KPIs') : '') + '.',
      far: far.slice(0, 5).map((y) => ({ k: 'pf:' + y.x.name + '|' + y.d.f.key, t: farT(y), leave: () => leave(C, objId, y.x.name), can: !C.isRo() && !L.ended && (ed || mineToo(C, y.x.s)) })), hasFar: far.length > 0,
      hasGates: gl.length > 0, gates: 'Stage-gates read these samples too, each in its own way. ' + F.list(gl) + '.', toGates: () => goTab(C, objId, 'gates'),
      hasTable: L.inn.length > 0 && ks.length > 0, noTable: !L.inn.length || !ks.length, noText: !ks.length ? 'None of the key results’ KPIs reads the portal.' : 'No sample counts yet. One comes in by itself within about a minute of its analysis.', tblStyle: '--pt-w: ' + (330 + ks.length * 124) + 'px',
      cols: cols, groups: groupsOf(showAll ? inn : inn.slice(0, FIRST)), span: String(ks.length + 3), hasMore: inn.length > FIRST, moreLabel: showAll ? 'Show the first ' + FIRST : 'Show all ' + inn.length, more: () => C.setState({ port_rows: !showAll }),
      outs: (outAll ? outs : outs.slice(0, OUTS)).map(outVM), hasOut: outs.length > 0 || bare0.length > 0, outN: String(outs.length), hasMoreOut: outs.length > OUTS, moreOut: outAll ? 'Show the first ' + OUTS : 'Show all ' + outs.length, onMoreOut: () => C.setState({ port_outs: !outAll }),
      isStat: mode === 'stat', nowLabel: mode === 'one' ? 'Reads ' + (split ? 'one of each type' : L.sample ? short(L.sample) : 'none') : mode === 'best' ? 'Reads the best' : 'Reads', total: sc(L.score), totalCls: 'pt-tot tx-' + F.band(L.score),
      allN: mixed ? 'all that have it' : L.inn.length === 1 ? 'the one' : 'all ' + L.inn.length, sortDate: () => setSort('date'), dateCls: 'pt-hb' + (sort.k === 'date' ? ' on' : ''), sortScore: () => setSort('score'), scoreHCls: 'pt-hb' + (sort.k === 'score' ? ' on' : ''),
      hasBare: bare0.length > 0, bare: (bare.length ? F.plural(bare.length, 'more sample') + ' of theirs ' + (bare.length === 1 ? 'has' : 'have') + ' none of these values: ' + names(bare.map((x) => x.name), 5) + '.' + (other2.length ? ' ' : '') : '') + (other2.length ? F.plural(other2.length, 'more sample') + ' of theirs ' + (other2.length === 1 ? 'is a' + (kind === 'fc' ? 'n electrolyzer' : ' fuel cell') : 'are ' + (kind === 'fc' ? 'electrolyzers' : 'fuel cells')) + ': ' + names(other2.map((x) => x.name), 5) + '.' : ''),
      other: oth.length ? { t: F.plural(oth.length, 'more sample fits', 'more samples fit') + ' too: ' + names(oth.map((x) => x.name), 5) + '. ' + F.list(wl.slice(0, 3).map((w) => F.first(w) + ' analyzed ' + (wl.length === 1 ? (oth.length === 1 ? 'it' : 'them') : String(whose[w].length)))) + '.', who: ed ? wl.slice(0, 3).map((w) => ({ k: 'po-' + w, add: () => addPerson(C, objId, w), label: 'Count ' + F.first(w) + '’s too' })) : [] } : null
    });
  }

  /* ------------------------------------------------------------ a KPI that follows, or a gate's target, in any KPI table */
  const ALIKE = [['membrane_lot', 'membrane lot'], ['cathode_lot', 'cathode lot'], ['anode_lot', 'anode lot']];
  /* are these samples alike? "Same membrane lot (R08) and cathode lot (C-118)." */
  function alike(l) {
    if (l.length < 2 || l.some((x) => !x)) return '';
    const same = [], diff = [];
    ALIKE.forEach((b) => { const v = l.map((s) => R.got(s, b[0])).filter(Boolean), u = K.uniq(v); if (v.length < l.length) return; if (u.length === 1) same.push(b[1] + ' (' + u[0] + ')'); else diff.push(b[1] + 's: ' + F.list(u)); });
    return (same.length ? 'Same ' + F.list(same) + '.' : '') + (diff.length ? (same.length ? ' ' : '') + 'Different ' + diff.join('; different ') + '.' : '');
  }
  /* the line under a KPI that follows: every sample its score rests on, with the value read there, and what the portal measured in what unit.
     From the document's own readings, so it stands without the portal's list */
  function readsVM(C, L, d, rd, st) {
    const f = d.f, pu = (metOf(f) || {}).unit || '', u = inU(d), dp = dpOf(rd.map((y) => y.v), u), all = !!(C.state.port_rd || {})[d.id], most = all ? rd.length : 10, cond = R.condText(f.cond);
    const farOf = (n) => { const x = L.inn.find((y) => y.name === n), v = x && x.vals[d.id]; return !!v && !!v.far; };
    return { has: rd.length > 0, none: d.badUnit ? 'Nothing: ' + d.unit + ' doesn’t convert from ' + (pu || 'it') + '.' : 'No sample has it yet.',
      chips: rd.slice(0, most).map((y) => { const far = farOf(y.name); return { k: 'pq:' + d.id + ':' + y.name, v: fix(y.v, dp), name: short(y.name) + (st || !y.s ? '' : ', ' + F.day(y.s.t)) + (far ? ', far from the rest' : ''), t: y.name + (y.step ? ', step ' + y.step : '') + ': ' + F.u(y.v, u) + (far ? '. Far from the rest' : ''), cls: 'pt-q' + (far ? ' far' : !d.spread && R.meets(d, y.v) ? ' ok' : '') }; }),
      hasMore: rd.length > 10, more: all ? 'Show 10' : (rd.length - 10) + ' more', onMore: () => C.setState({ port_rd: Object.assign({}, C.state.port_rd, { [d.id]: !all }) }),
      wCls: 'pt-rdw' + (rd.length > 3 ? ' own' : ''), what: kindText(f) + (pu ? ', measured in ' + pu : '') + (u && pu && R.factor(u, pu) !== 1 ? ', shown in ' + u : '') + (cond ? ', at ' + cond : '') };
  }
  function readsOf(C, k) { const L = look(C, k.objectiveId), d = L && !L.ended && !k.final ? L.every.find((y) => y.id === k.id) : null; return d ? readsVM(C, L, d, L.now[k.id], R.way(d, L.mode) === 'stat') : null; }
  function kpiRow(C, ctx, T, k, r, x) {
    const objId = k.objectiveId, L = look(C, objId), f = k.follow;
    r.badges = (r.badges || []).concat([{ label: 'Portal', title: 'Reads ' + R.whatText(f) + ' in the Analysis Portal' }]); r.hasBadges = true;
    if (!L || L.ended || k.final) return;                        // an ended objective's values are the ones it closed with
    need(C, asks([L], 'use'));
    const d = L.every.find((y) => y.id === k.id);
    if (!d) return;
    const gate = d.gate, rd = L.now[k.id], w = R.way(d, L.mode), st = w === 'stat', open = !!(C.state.kpi_rd && C.state.kpi_rd.k === x.edKey), used = L.used[k.id], has = L.inn.filter((y) => y.vals[k.id]), n = has.length, need1 = needOf(f), ed = may(C, objId), td = C.D.today;
    if (d.way && !gate) r.badges.push({ label: 'Set apart', title: 'It’s read in its own way. The toggle in Samples doesn’t change it' });
    r.sub = d.badUnit ? 'Its unit isn’t what the portal measures' : !rd.length ? (w === 'one' && L.sample ? 'Not measured on ' + short(L.sample) : L.ready ? 'Not measured on any sample' : 'No sample yet') : w === 'one' ? 'On ' + rd[0].name : w === 'best' ? (L.ready && n ? 'Best of ' + n : 'Best') : wayText(f, rd.length);
    if (w === 'one' && rd.length) r.sub = 'The one ' + (L.split ? low(typeWord(typeOf(f))) : 'sample') + ' they share';
    r.reads = readsVM(C, L, d, rd, st);
    const canPost = r.canPost;
    Object.assign(r, { hasSub: true, subCls: 'kpi-sub', canPost: false, editing: false, ed: null, showStatic: false, valBtn: true, chip: false, prov: null, provOpen: false,
      curCls: r.curCls + ' pull-dd' + (open ? ' open' : ''), valText: r.noRead ? 'Not measured' : r.cur, valExpanded: open ? 'true' : 'false', valAria: 'Samples behind ' + x.name, valTitle: open ? 'Hide the samples' : 'Show the samples',
      valClick: () => C.setState({ kpi_rd: open ? null : { k: x.edKey, id: k.id }, kpi_ed: null, menu: '' }), rowCls: r.rowCls.replace(' open', '') + (open ? ' open' : '') });
    /* its samples take the place of its readings in the menu */
    if (r.hasMenu || canPost) {
      r.menu = [{ label: 'Samples behind it', help: 'port.row', cls: 'mi', fn: () => C.setState({ kpi_rd: { k: x.edKey, id: k.id }, menu: '' }) }].concat(arr(r.menu).filter((m) => m.help !== 'kpi.miReadings'));
      r.hasMenu = true;
    }
    if (!open) { r.drawer = null; return; }
    const spr = d.spread, one = inU(d), pick = f.of === 'pick', picks = arr(f.picks);
    const h = has.slice().sort(st ? (a, b) => R.newest(a.s, b.s) : (a, b) => (R.meets(d, b.vals[k.id].v) ? 1 : 0) - (R.meets(d, a.vals[k.id].v) ? 1 : 0) || (d.dir === 'range' ? 0 : d.dir === 'down' ? 1 : -1) * (a.vals[k.id].v - b.vals[k.id].v) || R.newest(a.s, b.s)), fx = facts(h.map((y) => y.vals[k.id].v)), dp = dpOf(h.map((y) => y.vals[k.id].v), one);
    /* a gate whose targets read the same samples: only those with every one of its values can count for it */
    const mates = gate ? R.mates(L.view, d).filter((y) => y.id !== k.id) : [], same = mates.length > 0, pool = same ? has.filter((y) => mates.every((m) => y.vals[m.id])) : has, both = mates.length > 1 ? 'all ' + (mates.length + 1) : 'both', Both = F.cap(both);
    const fits = (y) => pool.indexOf(y) >= 0, lacks = (y) => F.list(mates.filter((m) => !y.vals[m.id]).map((m) => R.shortName(m.name))), strict = [d].concat(same ? mates : []).every((m) => m.way !== 'stat' || m.f.stat === (m.dir === 'down' ? 'max' : 'min'));
    const newest = (l) => R.use(Object.assign({}, d, { f: Object.assign({}, f, { of: 'new' }) }), l), auto = pool.length >= need1 ? statOf(d, newest(pool).map((y) => y.vals[k.id].v)) : null, autoSays = auto == null ? '' : 'The newest ' + need1 + ' would read ' + val(d, F.stat(auto)) + '. ';   // as the row writes a statistic
    const setOf = (of) => setFollow(C, objId, k.id, of === 'pick' ? { of: of, picks: (pick ? picks : R.use(d, pool).map((y) => y.name)).slice(0, need1), pickedBy: me(C), pickedAt: td } : { of: of }, of === 'pick' ? 'Tick the ones to read.' : of === 'all' ? 'It reads every sample that counts.' : 'It reads the newest ' + need1 + ' by itself.');
    const tick = (y) => { if (picks.indexOf(y.name) >= 0) setFollow(C, objId, k.id, { picks: picks.filter((q) => q !== y.name), pickedBy: me(C), pickedAt: td }); else if (picks.length >= need1) C.toast(need1 + ' are picked already. Untick one first.', 'info'); else setFollow(C, objId, k.id, { picks: picks.concat([y.name]), pickedBy: me(C), pickedAt: td }); };
    const noteOf = (y) => { const v = y.vals[k.id], a = []; if (same && !fits(y)) a.push('No ' + lacks(y) + ', which this gate reads too'); if (used[y.name]) a.push(st ? (spr || d.target == null ? 'Counts' : R.meets(d, v.v) ? 'Counts, and meets it' : 'Counts, and misses it') : gate ? 'Shows it' : 'Read by the objective'); if (v.far) a.push(a.length ? 'far from the rest' : 'Far from the rest'); return a.join(', '); };
    const ticks = st && pick && ed, most = ticks ? h.length : FIRST, usedL = rd.map((y) => y.s), al = st ? alike(usedL) : '';
    /* without the portal's list: what it reads, from the document alone */
    const rows = L.ready ? h.slice(0, most).map((y) => { const nt = noteOf(y), u = !!used[y.name]; return { v: F.u(y.vals[k.id].v, one), when: y.name, by: F.dayAuto(y.s.t, td) + (y.s.by.length ? ', ' + F.first(y.s.by[y.s.by.length - 1]) : ''), note: nt, u: u, tick: ticks && fits(y) ? () => tick(y) : null, gap: ticks && !fits(y) }; })
      : rd.map((y) => ({ v: F.u(y.v, one), when: y.name, by: F.dayAuto(F.dayOfMs(y.ts), td), note: st ? 'Counts' : gate ? 'Shows it' : 'Read by the objective', u: true, tick: null, gap: false }));
    const ls = L.ready ? null : listState(C);
    r.drawer = {
      title: 'Samples behind ' + x.name, close: r.valClick, statLine: (!rd.length ? 'Not measured' : w === 'one' ? 'On ' + rd[0].name : w === 'best' ? 'Best' : wayText(f, rd.length)) + (rd.length ? ' = ' + r.valText : ''),
      cnt: L.ready ? F.plural(h.length, 'sample') + ' measured' : F.plural(rd.length, 'sample') + ' read', cntCls: 'st t-none', tgt: 'Target ' + crit(d) + (spr || h.length < 2 ? '' : '. All ' + h.length + ' average ' + fix(fx.mean, dp) + ' ± ' + fix(fx.sd, dp) + (one ? ' ' + one : '')),
      tr: null, port: { hasStrip: h.length > 0, strip: strip(d, h, used, st), legend: spr ? 'Blue are the ones it reads.' : (st ? 'Blue are the ones it reads. ' : '') + (d.dir === 'range' ? '' : 'Better to the right. ') + (d.target == null ? '' : 'Green meets the target.'), go: () => goTab(C, objId),
        which: st && ed && L.ready ? [['new', 'The newest ' + need1], ['all', 'All that count'], ['pick', 'Pick by hand']].map((y) => ({ k: 'pw-' + y[0], label: y[1], on: (f.of || 'new') === y[0] ? 'true' : 'false', pick: () => { if ((f.of || 'new') !== y[0]) setOf(y[0]); } })) : null, alike: al, hasAlike: !!al },
      borrowed: true, borrowText: 'Reads ' + metText(f) + ' from the portal' + (R.condText(f.cond) ? ', at ' + R.condText(f.cond) : '') + (f.step === 'last' ? ', the last step of each sample' : f.step && f.step !== 'best' ? ', step ' + f.step : ', the best step of each sample') + '.' + (d.badUnit ? ' It’s in ' + (metOf(f) || {}).unit + ' there, which doesn’t convert to ' + d.unit + ', so nothing is read.' : !st ? ' New samples come in by themselves.' : pick ? '' : f.of === 'all' ? ' Every new sample joins.' : ' A new sample takes the oldest one’s place.'), partial: false, pt: null,
      rows: rows.map((y) => ({ v: y.v, when: y.when, by: y.by, hasBy: !!y.by, note: y.note, hasNote: !!y.note, stale: false, cls: 'kpi-ditem pull-di pt-di' + (ticks ? (y.gap ? ' pt-gap' : '') : ' pt-nock') + (y.u ? ' pt-du' : ''), tick: y.tick, on: y.u, tickAria: 'Read ' + y.when, imported: false, canRm: false, rmAria: '', rm: () => {} })),
      none: !rows.length, noneText: ls && ls.bad ? ls.text : ls ? ls.text : 'No sample has this value yet.', canEdit: false, hasRoNote: !!ls && rows.length > 0, roNote: ls ? ls.text : '', v: '', vAria: '', onV: () => {}, onKey: () => {}, add: () => {}, newBatch: () => {}, err: '', hasErr: false, pending: false,
      hint: (pick && st ? 'Picked by ' + (f.pickedBy ? F.first(f.pickedBy) : 'hand') + (f.pickedAt != null ? ', ' + F.dayAuto(f.pickedAt, td) : '') + (same ? ', for ' + both + ' targets of this gate' : '') + '. ' + autoSays + 'New samples wait until someone ticks them.' : st && same ? Both + ' targets of this gate read the same samples' + (strict && (f.of || 'new') === 'new' ? ', so it needs ' + need1 + ' in a row that meet ' + both : '') + '.' : gate && st && strict && (f.of || 'new') === 'new' ? 'So the gate needs ' + need1 + ' in a row that meet it.' : 'Nobody types these. ' + (APP === 'exec' ? 'To change which samples count, open the Samples tab.' : 'Which samples count is set in Execution, under Samples.'))
        + (L.ready && h.length > most ? ' ' + (h.length - most) + ' more are in Samples.' : '')
    };
  }

  /* the same KPI in few words, for a card or a line of the Overview: how it is read, and from which samples.
     -> { tags, how, reads, stat, rows: [{ name, v, day, by }] }, or null for one that no longer moves */
  function brief(C, k) {
    const L = look(C, k.objectiveId), d = L && !L.ended && !k.final ? L.every.find((y) => y.id === k.id) : null;
    if (!d) return null;
    const rd = L.now[k.id], w = R.way(d, L.mode), n = L.ready ? L.inn.filter((y) => y.vals[k.id]).length : 0, f = k.follow, unit = inU(d);
    return { tags: ['Portal'].concat(d.way && !d.gate ? ['Set apart'] : []), stat: w === 'stat', reads: metText(f) + (R.condText(f.cond) ? ' at ' + R.condText(f.cond) : ''),
      how: d.badUnit ? 'Its unit isn’t what the portal measures' : !rd.length ? 'No sample has it yet' : w === 'one' ? 'The one sample every KPI reads' : w === 'best' ? (n ? 'Best of ' + F.plural(n, 'sample') : 'Its best sample') : wayText(f, rd.length),
      rows: rd.map((y) => ({ name: y.name, v: F.u(y.v, unit), day: F.dayOfMs(y.ts), by: y.s && y.s.by.length ? y.s.by[y.s.by.length - 1] : y.by || '' })) };
  }
  /* what the Overview and My Projects say beside it */
  function note(C, k) { const b = brief(C, k); return b ? (b.rows.length && !b.stat ? b.how + ': ' + b.rows[0].name : b.how) + '.' : ''; }

  /* ------------------------------------------------------------ a line on the key results and the stage-gates, and the way in */
  const ofObj = (doc, objId, host) => arr(doc.kpis).filter((k) => k && k.objectiveId === objId && k.hostType === host);
  function krLine(C, ctx) {
    const L = look(C, ctx.objId);
    if (!L || !L.ks.length) return null;
    need(C, asks([L], 'use'));
    const all = ofObj(L.doc, ctx.objId, 'keyResult').length, m = L.mode, ap = L.ks.filter((d) => d.way).length;
    return { t: (L.ks.length === all ? (all === 1 ? 'The KPI here reads' : 'All ' + all + ' KPIs here read') : L.ks.length + ' of ' + all + ' KPIs here read' + (L.ks.length === 1 ? 's' : '')) + ' samples from the portal, ' + (m === 'one' ? (L.split && L.split.fc && L.split.elx ? 'the fuel cell ones ' + L.split.fc + ' and the electrolyzer ones ' + L.split.elx : L.sample ? 'all of them ' + L.sample : 'all of them the same one') : m === 'best' ? (L.ready ? 'each its own best of ' + L.inn.length : 'each its own best') : 'each its own statistic') + (ap ? ', except ' + ap + ' set apart' : '') + '.', go: () => goTab(C, ctx.objId) };
  }
  function gateLine(C, ctx) {
    const L = look(C, ctx.objId);
    if (!L || !L.gs.length) return null;
    need(C, asks([L], 'use'));
    const all = ofObj(L.doc, ctx.objId, 'stageGate').length;
    return { t: (L.gs.length === all ? (all === 1 ? 'The target here reads' : 'All ' + all + ' targets here read') : L.gs.length + ' of ' + all + ' targets here read' + (L.gs.length === 1 ? 's' : '')) + ' samples from the portal' + (L.gs.length > 1 ? ', each in its own way' : '') + '. The toggle in Samples doesn’t change ' + (L.gs.length > 1 ? 'them' : 'it') + '.', go: () => goTab(C, ctx.objId) };
  }
  /* the way in, on the key results of an objective with something the portal could measure */
  const startOf = (C, ctx) => (!on(C, ctx.objId) && may(C, ctx.objId) && arr((ctx.doc || {}).kpis).some((k) => k && k.objectiveId === ctx.objId && R.can(k)) ? { go: () => openSet(C, ctx) } : null);

  /* ------------------------------------------------------------ the rule's sheet: whose samples, built how, how the KPIs are read, and
     what each one reads. draft: { people, anyone, build: [{ f, v } | { f, lo, hi }], reads: { kpiId: follow | null }, mode, pin, same: { gateId:
     its targets read the same samples }, adds: [a value read another way too, as a KPI of its own], more, why,
     rt: { kpiId: 'fc' | 'elx', the type of cell picked on its line }, kept: { kpiId: { fc, elx: what the line had as that type } }, sw: the line
     switched last, units, keep, tg: the units changed (units() below), by: { portal value: the line its unit was changed on }, open: { a
     line's id: all its samples are shown } } */
  const numIn = (v) => { const x = String(v == null ? '' : v).trim().replace(/,/g, ''); return x === '' || !isFinite(Number(x)) ? null : Number(x); };
  const isNum = (f) => !!R.field(f)[2];
  const inQ = (C, o) => { const w = R.window(o); return w ? (samples(C) || []).filter((s) => s.t >= w.from && s.t <= w.to) : []; };
  const hosted = (doc, objId) => arr(doc.kpis).filter((k) => k && k.objectiveId === objId && R.can(k));
  const sameNow = (doc, objId) => { const o = {}; arr(doc.stageGates).forEach((g) => { if (g && g.objectiveId === objId) o[g.id] = !g.ownSamples; }); return o; };
  function draftOf(C, objId, fn, given) {
    const o = objOf(C, objId), doc = docOf(C, objId), x = fn ? copy({ kpis: arr(doc.kpis), stageGates: arr(doc.stageGates), portal: doc.portal || {} }) : doc, old = (doc.portal || {})[objId] || {};
    if (fn) fn(R.rule(x, objId), x);
    const r = R.rule(x, objId);
    const all = RD.allKpis(emOf(C, objId)), l = r ? [] : inQ(C, o), reads = {};
    hosted(x, objId).forEach((k) => { reads[k.id] = r ? (k.follow ? copy(k.follow) : null) : given && k.id in given ? copy(given[k.id]) : k.wasFollow ? copy(k.wasFollow) : guessFor(C, objId, k, all, l); });
    const from = r || (old.mode ? old : null);          // a rule that was stopped comes back as it was
    /* what a lock kept out can hold a unit changed too: its numbers converted, kept, or the target typed again */
    const units = {}, keep = {}, tg = {};
    if (fn) hosted(x, objId).forEach((k) => {
      const k0 = arr(doc.kpis).find((y) => y && y.id === k.id), u = String(k.unit || '').trim(), u0 = String((k0 || {}).unit || '').trim(), t = k.target, t0 = (k0 || {}).target, q = R.factor(u0, u);
      if (!k0 || u === u0) return;
      units[k.id] = u;
      if (typeof t !== 'number' || typeof t0 !== 'number' || (q != null && Math.abs(t - t0 * q) <= Math.abs(t) * 1e-9)) return;
      keep[k.id] = 1;
      if (t !== t0) tg[k.id] = String(t);
    });
    return { rt: {}, kept: {}, sw: null, units: units, keep: keep, tg: tg, by: {}, open: {}, people: from ? arr(from.people).map(low) : RD.ownersOf(o).map(low), anyone: !!from && !arr(from.people).length, build: from ? copy(arr(from.build)) : [], reads: reads, mode: from && MODES.some((m) => m[0] === from.mode) ? from.mode : 'best', pin: (from && from.pin) || '', same: sameNow(x, objId), adds: [], more: false, why: '' };
  }
  /* the type of cell a line starts with: what its KPI's name says; else what its division makes, by the division's name; else what most of
     the samples of its quarter are. Nothing of it is stored: a value's analysis says which type it is of */
  const saysType = (n) => (/electroly[sz]|\belx\b|pemwe/i.test(n || '') ? 'elx' : /fuel[ -]?cells?\b|pemfc/i.test(n || '') ? 'fc' : '');
  function baseType(C, objId) {
    const o = objOf(C, objId), dv = arr((C.D.portfolio || {}).divisions).find((x) => x && x.id === (o || {}).divisionId), nm = low((dv || {}).name);
    if (/electroly/.test(nm)) return 'elx';
    if (/fuel/.test(nm)) return 'fc';
    const n = { fc: 0, elx: 0 };
    inQ(C, o).forEach((s) => { const x = R.kind(s); if (x) n[x]++; });
    return n.elx > n.fc ? 'elx' : 'fc';
  }
  /* what a line proposes: its own type's value by the KPI's name. When only the other type has one, in the KPI's unit and on a sample of its owners',
     that one: H₂ crossover, on an electrolyzer's objective, is a fuel cell analysis in the portal */
  function guessFor(C, objId, k, all, l) {
    const says = saysType(RD.kpiName(k, all) || k.name), t = says || baseType(C, objId), g = R.guess(k, all, l, t);
    if (g || says) return g;
    const who = RD.ownersOf(objOf(C, objId)).map(low), own = who.length ? l.filter((s) => s.who.some((w) => who.indexOf(w) >= 0)) : l, z = R.guess(k, all, own, otherType(t));
    return z && R.inUnit(z, RD.kpiUnit(k, all) || '') && R.conds(own, z.a, z.key).length ? z : null;
  }
  const openSet = (C, ctx, fn, given) => openFor(C, ctx.objId, fn, given);
  function openFor(C, objId, fn, given) {
    const o = objOf(C, objId), doc = docOf(C, objId);
    if (!C.guard()) return;
    if (!o || !doc) { C.toast('That objective no longer exists.', 'info'); return; }
    if (!SAFE.mayEnd(C, o)) { C.toast('What an objective takes from the portal is for its owners, its division’s lead, the CTO and the CEO.', 'info'); return; }
    const was = !!R.rule(doc, objId), d = draftOf(C, objId, fn, given);
    if (!samples(C)) need(C, 'use');
    C.closeMenus();
    /* opened again under someone else's change: this objective's, whatever the page shows by then (at() only says which it is about) */
    C.openSheet('port.rule', { objId: objId, was: was, ready: !!samples(C) }, d, (X, at) => { at(objId); openFor(X, objId, fn, given || (was ? null : d.reads)); });
    if (was) C.setSheetData({ had: true });
  }
  function reviseWith(C, ctx, steps) {
    const objId = ctx && ctx.objId, l = arr(steps), a = l.length && l[0].was, z = l.length && l[l.length - 1].mine;
    if (!z || !may(C, objId)) { C.toast('What an objective takes from the portal is for its owners, its division’s lead, the CTO and the CEO.', 'info'); return false; }
    const at = (d, list, id) => arr(d[list]).find((x) => x && x.id === id) || {}, diff = (p, q) => JSON.stringify(p === undefined ? null : p) !== JSON.stringify(q === undefined ? null : q);
    openSet(C, ctx, (r, x) => {
      const p = (a.portal || {})[objId] || {}, q = (z.portal || {})[objId] || {};
      if (!r) x.portal[objId] = copy(q); else ['on', 'mode', 'people', 'build', 'pin'].forEach((f) => { if (diff(p[f], q[f])) r[f] = copy(q[f]); });
      x.kpis.forEach((k) => {
        if (!k || k.objectiveId !== objId) return;
        const k0 = at(a, 'kpis', k.id), k1 = at(z, 'kpis', k.id), n = k1.follow;
        if (diff(k0.follow, n)) { if (n) k.follow = copy(n); else delete k.follow; }
        if (diff(k0.unit, k1.unit) && k1.unit) { k.unit = k1.unit; k.target = k1.target == null ? null : copy(k1.target); }
      });
      x.stageGates.forEach((g) => { if (g && g.objectiveId === objId && diff(at(a, 'stageGates', g.id).ownSamples, at(z, 'stageGates', g.id).ownSamples)) { if (at(z, 'stageGates', g.id).ownSamples) g.ownSamples = true; else delete g.ownSamples; } });
    });
    return true;
  }
  /* ---- the unit each KPI of a draft reads in, and the documents as they'd be with it (V-2 A). d.units: { kpiId: the unit picked };
     d.keep: { kpiId: 1 } the unit was mistyped, so its numbers stay; d.tg: { kpiId: its target typed again }. The change is the engine's
     (RD.portal.setUnit), here on copies, so the sheet shows what Save does to every KPI: one linked to another has that one's unit, and
     one that borrows its samples goes with it. A CV is in %, and a KPI keeps its unit while numbers this sheet can't reach are in it */
  const round6 = (v) => (v == null || !isFinite(v) ? v : Number(v.toPrecision(6)));
  const everyDoc = (D) => RD.withPortfolio(D.portfolio, Object.assign({}, D.docs, D.spec)), keyOf = (C, objId) => 'EXEC-' + (objOf(C, objId) || {}).divisionId;
  const stopOf = (C, objId, k) => C.keep('port.stop|' + k.id, () => R.unitStop(C.keep('port.docs', () => everyDoc(C.D)), keyOf(C, objId), k.id));
  function units(C, objId, d) {
    const o = objOf(C, objId), doc = docOf(C, objId), em = emOf(C, objId), all = RD.allKpis(em), saved = (k) => String(RD.kpiUnit(k, all) || '').trim(), mine = hosted(doc, objId);
    const cv = (k) => { const f = d.reads[k.id]; return !!f && f.way === 'stat' && f.stat === 'cv'; }, stop = (k) => stopOf(C, objId, k), own = (k) => !cv(k) && !stop(k);
    const want = (k) => (k.id in d.units ? d.units[k.id] : saved(k) || (metOf(d.reads[k.id]) || {}).unit || ''), typed = (k) => (d.tg[k.id] != null ? numIn(d.tg[k.id]) : null);
    const conv = (k) => (want(k) === saved(k) ? 1 : d.keep[k.id] ? null : R.factor(saved(k), want(k)));
    const sets = mine.filter((k) => d.reads[k.id] && own(k) && want(k) !== saved(k)).map((k) => Object.assign({ id: k.id, unit: want(k), keep: !!d.keep[k.id] }, conv(k) == null && typed(k) != null ? { target: typed(k) } : {}));
    const em2 = !sets.length ? em : C.keep('port.units|' + objId + '|' + JSON.stringify([sets, d.reads]), () => {
      const m = Object.assign({}, em, { [o.divisionId]: Object.assign({}, doc, { etbTrees: {}, kpis: doc.kpis.map((k) => (k && k.objectiveId === objId ? Object.assign({}, k, d.reads[k.id] ? { follow: d.reads[k.id] } : {}) : k)), kpiUpdates: arr(doc.kpiUpdates).map((u) => (u ? Object.assign({}, u) : u)) }) });
      sets.forEach((c) => R.setUnit(m, o.divisionId, c));
      return m;
    });
    const all2 = em2 === em ? all : RD.allKpis(em2), kpi = (k) => (em2 === em ? k : all2.find((y) => y.id === k.id) || k), rootOf = (k) => RD.definerOf(k, all);
    /* what its numbers are multiplied by: 1, unchanged; null, they stay as they are (kept, or the unit doesn't convert) */
    const x = (k) => { const c = sets.find((y) => y.id === rootOf(k).id); return !c ? 1 : c.keep ? null : R.factor(saved(k), c.unit); };
    /* the other KPIs and gate targets of this objective that read the same portal value */
    const mates = (k) => mine.filter((y) => y.id !== k.id && d.reads[y.id] && srcOf(d.reads[y.id]) === srcOf(d.reads[k.id]) && own(y));
    return { sets: sets, em: em2, all: all2, kpi: kpi, saved: saved, unit: (k) => String(RD.kpiUnit(kpi(k), all2) || '').trim(), x: x, was: (k) => RD.effTarget(k, all), target: (k) => RD.effTarget(kpi(k), all2), own: own, cv: cv, stop: stop, mates: mates };
  }
  /* the draft as a rule and its KPIs, for what it would do. un: units() of it */
  function asRule(C, objId, d, un) {
    const doc = docOf(C, objId), was = (doc.portal || {})[objId] || {}, list1 = hosted(doc, objId).filter((k) => d.reads[k.id]).map((k) => Object.assign({}, un.kpi(k), { follow: d.reads[k.id] }));
    const adds = d.adds.filter((x) => numIn(x.target) != null).map((x) => { const h = String(x.host).split('|'); return { id: 'NEW-' + x.k, after: x.after || '', objectiveId: objId, hostType: h[0], hostId: h[1], groupId: null, isDefiner: true, name: x.name, unit: x.unit, direction: x.dir, target: numIn(x.target), targetType: 'demonstration', follow: h[0] === 'stageGate' && !x.follow.way ? Object.assign({}, x.follow, { way: 'best' }) : x.follow }; });
    adds.forEach((k) => beside(list1, k));
    const by = (t) => list1.filter((k) => k.hostType === t);
    return { rule: { on: true, mode: d.mode, people: d.anyone ? [] : d.people, left: was.left || {}, pin: d.mode === 'one' ? d.pin || '' : '', build: d.build.map((b) => Object.assign(isNum(b.f) ? { f: b.f, lo: numIn(b.lo), hi: numIn(b.hi) } : { f: b.f, v: arr(b.v).map((x) => String(x).trim()).filter(Boolean) }, b.t ? { t: b.t } : {})).filter(R.asked) }, kpis: by('keyResult'), gates: by('stageGate'), same: d.same, adds: adds };
  }
  /* a value read another way goes right after the KPI it was read from, when both are on the same key result or gate */
  const beside = (l, k) => { const i = l.findIndex((x) => x && x.id === k.after && x.hostId === k.hostId); if (i < 0) l.push(k); else l.splice(i + 1, 0, k); };
  function buildRows(d, set, l0, both) {
    return d.build.map((b, i) => {
      const l = l0.filter((s) => !b.t || b.t === R.kind(s)), fd = R.field(b.f), upd = (p) => set({ build: d.build.map((x, j) => (j === i ? Object.assign({}, x, p) : x)) }), n = isNum(b.f), nm = b.f === 'name', count = {};
      l.forEach((s) => { const g = R.got(s, b.f); if (g != null && g !== '') count[g] = (count[g] || 0) + 1; });
      const seen = Object.keys(count).sort((x, y) => count[y] - count[x] || (x < y ? -1 : 1)), vals = nm || n ? [] : K.uniq(arr(b.v).filter((v) => !count[v]).concat(seen.filter((v, j) => j < 12 || arr(b.v).indexOf(v) >= 0))).map((v) => { const o = arr(b.v).indexOf(v) >= 0; return { k: 'pb-' + i + '-' + v, label: v, n: String(count[v] || 0), on: o ? 'true' : 'false', cls: 'chip pt-pick' + (o ? ' on' : ''), pick: () => upd({ v: o ? b.v.filter((x) => x !== v) : arr(b.v).concat([v]) }) }; });
      const one = n ? { f: b.f, lo: numIn(b.lo), hi: numIn(b.hi) } : { f: b.f, v: arr(b.v).filter((x) => String(x).trim()) }, empty = !R.asked(one), off = empty ? 0 : l.filter((s) => { const m = R.miss(s, one); return m !== '' && m !== null; }).length;
      return { k: 'pbr-' + b.f, f: b.f, cls: 'pt-br' + (both || b.t ? ' ty' : ''), hasOf: both || !!b.t, of: b.t || '', ofs: [{ v: '', label: 'Every cell' }].concat(TYPES.map((t) => ({ v: t[0], label: F.cap(typeWords(t[0])) }))), onOf: (e) => upd({ t: e.target.value || undefined }), ofAria: 'Which cells ' + low(fd[1]) + ' is asked of', label: fd[1], isNum: n, isName: nm, isPick: !n && !nm, noPick: !n && !nm && !vals.length, lo: b.lo == null ? '' : String(b.lo), hi: b.hi == null ? '' : String(b.hi), unit: fd[2] || '', onLo: (e) => upd({ lo: e.target.value }), onHi: (e) => upd({ hi: e.target.value }), text: arr(b.v)[0] || '', onText: (e) => upd({ v: e.target.value ? [e.target.value] : [] }), vals: vals,
        cut: empty ? 'Nothing asked yet' : off ? 'Leaves out ' + off : l.length ? 'All of them have it' : '', rm: () => set({ build: d.build.filter((x, j) => j !== i) }), rmAria: 'Remove ' + low(fd[1].replace(/ contains$/, '')), loAria: fd[1] + ', at least', hiAria: fd[1] + ', at most', tAria: fd[1] };
    });
  }
  const srcOf = (f) => (f ? f.a + '|' + f.key : '');
  /* one KPI's or gate target's line: its portal value, in what unit, at what conditions, which step, how it is read, and what it reads now */
  function readRow(C, k, f, l, put, mode, extra) {
    const e0 = extra || {}, type = e0.rowType || '', gate = k.hostType === 'stageGate', unit = k.unit || '', cs = f ? R.conds(l, f.a, f.key) : [], sel = f ? R.condKey(f.cond) : '', cv = !!f && f.way === 'stat' && f.stat === 'cv';
    const mets = METRICS.filter((m) => !type || typeOf(m) === type), holds = (m) => cv || R.inUnit(m, unit), fit = mets.filter(holds), far = mets.filter((m) => !holds(m)), mine = f && !mets.some((m) => srcOf(m) === srcOf(f)) ? [metOf(f) || { a: f.a, key: f.key, unit: '' }] : [];
    const opt = (m, u) => ({ v: srcOf(m), label: metText(m, true, type) + ((u || (m.unit !== unit && !cv && R.factor(m.unit, unit) !== 1)) && m.unit ? ' (' + m.unit + ')' : '') }), kinds = (l0, u) => l0.map((m) => opt(m, u));
    /* the values its unit can hold come first; any other changes its unit */
    const groups = (cv || !unit || !fit.length ? [{ label: 'Values in the portal', opts: kinds(mets, !cv) }] : [{ label: 'In ' + unit, opts: kinds(fit) }, { label: 'In another unit', opts: kinds(far, true) }]).concat(mine.length ? [{ label: 'Now', opts: kinds(mine, true) }] : []).filter((g) => g.opts.length);
    const eff = f ? f.way || (gate ? 'best' : mode) : '', isS = eff === 'stat', up = (p) => put(Object.assign({}, f, p)), same = cs.find((x) => R.condFits(x.cond, f.cond) && R.condFits(f.cond, x.cond));
    return Object.assign({ k: 'pr-' + k.id, name: k.name, target: e0.crit, on: !!f, src: srcOf(f), srcGroups: groups,
      onSrc: (e) => { const m = METRICS.find((x) => srcOf(x) === e.target.value); put(m ? { a: m.a, key: m.key, cond: (R.conds(l, m.a, m.key)[0] || { cond: {} }).cond, step: 'best', way: gate ? 'best' : '', stat: 'average', n: 3, of: 'new' } : null, m && !R.inUnit(m, unit) ? m.unit : ''); },
      cond: same ? same.k : sel, conds: (cs.length || sel.replace(/\|/g, '') ? [] : [{ v: sel, label: 'Any conditions' }]).concat(cs.map((x) => ({ v: x.k, label: R.condText(x.cond) || 'Any conditions' })), f && !same && sel.replace(/\|/g, '') ? [{ v: sel, label: R.condText(f.cond) }] : []), onCond: (e) => up({ cond: (cs.find((x) => x.k === e.target.value) || { cond: f.cond }).cond }),
      step: f ? f.step || 'best' : 'best', steps: [{ v: 'best', label: 'Best' }, { v: 'last', label: 'Last' }].concat(f ? K.uniq(R.steps(l, f).concat(f.step && ['best', 'last'].indexOf(f.step) < 0 ? [f.step] : [])).map((v) => ({ v: v, label: v })) : []), onStep: (e) => up({ step: e.target.value }),
      way: f ? f.way || '' : '', ways: (gate ? [] : [{ v: '', label: 'As the toggle' }]).concat([{ v: 'best', label: gate ? 'Best: shown once' : 'Best' }, { v: 'stat', label: 'Statistic' }]), onWay: (e) => up(Object.assign({ way: e.target.value }, e.target.value !== 'stat' && SPREAD.test(f.stat) ? { stat: 'average' } : {})), isStat: isS,
      stat: f ? f.stat || 'average' : 'average', stats: (f && f.way === 'stat' ? STATS : LEVELS).map((x) => ({ v: x[0], label: x[1] })), onStat: (e) => up({ stat: e.target.value }), of: f ? f.of || 'new' : 'new', ofs: [{ v: 'new', label: 'of the newest' }, { v: 'all', label: 'of all, at least' }, { v: 'pick', label: 'picked by hand' }], onOf: (e) => up(Object.assign({ of: e.target.value }, e.target.value === 'pick' && !arr(f.picks).length && e0.now ? { picks: e0.now(f), pickedBy: me(C), pickedAt: C.D.today } : {})), n: f ? String(f.n == null ? '' : f.n) : '', onN: (e) => up({ n: e.target.value === '' ? '' : numIn(e.target.value) == null ? e.target.value : Math.max(0, Math.round(numIn(e.target.value))) }),
      noMatch: '', hint: '', canDup: !!f, dupAria: 'Read ' + k.name + ' in another way too', aria: k.name, isNew: false, cls: '', tag: '', hasTag: false,
      u: { sel: false, v: unit, opts: [], on: () => {}, pu: '', hasPu: false, bad: false }, was: '', hasWas: false, keep: () => {}, keepLabel: '', hasKeep: false, tgIn: false, tv2: '', onT2: () => {}, off: null, rn: null }, e0);
  }
  /* the unit select of a line: the portal's own first, then what it converts to; and what the portal measures it in. why: what keeps it as
     it is, in place of the select */
  function unitVM(name, f, unit, on, why, cv) {
    const m = metOf(f), l = f ? R.units(f) : [], at = l.find((u) => u === unit) || l.find((u) => R.factor(unit, u) === 1) || '';
    const bad = !!f && !cv && !!unit && !R.inUnit(f, unit), opts = (at ? [] : [{ v: unit, label: unit || 'No unit' }]).concat(l.map((u) => ({ v: u, label: u })));
    return { sel: !!f && !cv && !why && opts.length > 1, v: at || unit, text: unit || '—', opts: opts, on: (e) => { if (e.target.value !== (at || unit)) on(e.target.value); }, pu: m ? m.unit : 'not given', hasPu: !!f, bad: bad, cls: 'sel sm' + (bad ? ' pt-bad' : ''), aria: 'Unit for ' + name, why: why || '', hasWhy: !!why };
  }
  /* what a KPI reads now, for the sheet: the value, its score, and the samples it comes from */
  function nowVM(d, rd, mode, p, n, same, open) {
    const f = d.f, w = R.way(d, mode), st = w === 'stat', out = open && open.out ? open.out : 0, at = open && open.at ? open.at : 0, one = inU(d), xs = rd.map((y) => y.vals[d.id].v), q = d.spread && same && same !== one ? R.factor(one, same) || 1 : 1, sh = q === 1 ? one : same, dp = dpOf(xs.map((z) => z * q), sh), pc = d.spread && f.stat === 'cv' ? '%' : d.unit, v = !rd.length ? null : st ? statOf(d, xs) : xs[0], met = v != null && R.meets(d, v), most = open && open.on ? rd.length : 5, far = rd.filter((y) => y.vals[d.id].far);
    return { has: rd.length > 0, none: d.badUnit ? 'Nothing: ' + d.unit + ' doesn’t convert from ' + ((metOf(f) || {}).unit || 'it') + '. Pick another unit.' : out ? 'Nothing yet: ' + F.plural(out, 'sample') + (out === 1 ? ' has' : ' have') + ' it, but the cell build leaves ' + (out === 1 ? 'it' : 'them') + ' out' : at ? 'Nothing yet: ' + F.plural(at, 'sample') + (at === 1 ? ' has' : ' have') + ' it, but at other conditions' : 'Nothing yet: no sample has it', noCls: 'pt-rno' + (d.badUnit ? ' bad' : ''), v: (v == null ? '' : d.spread ? F.n(Number(v.toPrecision(3))) : st ? F.n(F.stat(v)) : fix(v, dp)) + (pc === '%' ? '%' : ''), unit: pc === '%' ? '' : pc, vCls: 'pt-rvn' + (met ? ' ok' : ''), score: sc(p && p.score), scoreCls: 'pt-rs bg-' + F.band(p && p.score), hasScore: !!p && p.score != null,
      how: st ? WORDS[f.stat || 'average'] + ' ' + ofText(f, rd.length) : w === 'one' ? (open && open.split ? 'The one ' + low(typeWord(typeOf(f))) + ' they share' : 'The one sample all of them read') : 'Best of ' + F.plural(n, 'sample'),
      rows: rd.slice(0, most).map((y) => { const x = y.vals[d.id]; return { k: d.id + ':' + y.name, name: short(y.name), v: st ? fix(x.v * q, dp) : F.day(y.s.t), t: y.name + (x.step ? ', step ' + x.step : '') + ': ' + F.u(round6(x.v * q), sh), far: !!x.far, cls: 'pt-rr1' + (x.far ? ' far' : '') }; }), more: rd.length > 5 ? (rd.length > most ? (rd.length - most) + ' more' : 'Show 5') : '', hasMore: rd.length > 5 && !!open, onMore: open ? open.flip : () => {}, far: far.length > 0, farT: far.length ? (st ? F.list(far.map((y) => short(y.name))) + (far.length === 1 ? ' is' : ' are') + ' far from the rest' : 'Far from the rest') : '' };
  }
  function peopleChips(d, set, l, defs, own) {
    const n = {};
    l.forEach((s) => { if (defs.length && !defs.some((x) => R.value(s, x))) return; s.who.forEach((w) => { n[w] = (n[w] || 0) + 1; }); });
    return K.uniq(d.people.concat(own, Object.keys(n).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1)))).map((w) => { const o = !d.anyone && d.people.indexOf(w) >= 0; return { k: 'pp-' + w, label: F.name(w), n: String(n[w] || 0), on: o ? 'true' : 'false', cls: 'chip pt-pick' + (o ? ' on' : ''), pick: () => set({ anyone: false, people: o ? d.people.filter((x) => x !== w) : d.people.concat([w]) }) }; })
      .concat([{ k: 'pp-any', label: 'Anyone', n: '', on: d.anyone ? 'true' : 'false', cls: 'chip pt-pick' + (d.anyone ? ' on' : ''), pick: () => set({ anyone: !d.anyone }) }]);
  }
  function ruleVM(C, ctx, s) {
    const objId = s.data.objId, o = objOf(C, objId), doc = docOf(C, objId), d = s.d, set = (p) => C.setDraft(p), st0 = listState(C), lk = locked(C, objId);
    if (!o || !doc) return { title: 'Follow the portal', sub: '', wait: { bad: true, text: 'This objective no longer exists.', again: null }, ok: false, stopped: false, saveLabel: 'Save', noSave: true, save: () => {}, hasStop: false };
    const base = { title: 'Follow the portal', sub: o.statement, wait: st0, ok: !st0, stopped: !!s.data.had && !s.data.was };
    need(C, 'use');
    if (st0) return Object.assign(base, { saveLabel: 'Follow the portal', noSave: true, save: () => {}, hasStop: false });
    /* opened before the portal's samples were here: what each KPI reads is proposed now */
    if (!s.data.was && !s.data.ready && !C._ptFill) { C._ptFill = true; C.later(() => { C._ptFill = false; const top = C.sheet(); if (!top || top.kind !== 'port.rule' || top.data.objId !== objId || top.data.ready) return; const nd = draftOf(C, objId); C.setSheetData({ ready: true, d0: JSON.stringify(nd) }); C.setDraft({ reads: nd.reads }); }, 0); }
    const un = units(C, objId, d), ov = asRule(C, objId, d, un), em = emOf(C, objId), S = samples(C), l = inQ(C, o), ks = ov.kpis, every = ks.concat(ov.gates), all0 = RD.allKpis(em);
    const res = C.keep('port.try|' + list(C).n + '|' + objId + '|' + JSON.stringify([ov, un.sets]), () => {
      const v = R.view(un.em, o.divisionId, objId, S, { rule: ov.rule, kpis: ov.kpis, gates: ov.gates, same: ov.same }), m = {};
      MODES.forEach((x) => { const r = R.reads(v, x[0], x[0] !== 'one'); m[x[0]] = { r: r, s: ks.length ? R.score(v, r.by, x[0]) : null }; });
      return { v: v, m: m, parts: R.parts(v, m[d.mode].r.by, d.mode) };
    });
    const v = res.v, base1 = baseType(C, objId), inn = v.inn, fits = v.rows.filter((x) => x.state !== 'other' && x.state !== 'none'), blank = v.rows.filter((x) => x.state === 'blank');
    const all = hosted(doc, objId), krs = arr(doc.keyResults).filter((r) => r && r.objectiveId === objId), gts = arr(doc.stageGates).filter((g) => g && g.objectiveId === objId).sort((a, b) => { const x = gateTag(doc, a.id), y = gateTag(doc, b.id); return x.length - y.length || (x < y ? -1 : 1); });
    const hosts = krs.map((r) => ({ v: 'keyResult|' + r.id, label: krTag(doc, r.id) + ': ' + r.statement })).concat(gts.map((g) => ({ v: 'stageGate|' + g.id, label: gateTag(doc, g.id) + ': ' + g.name }))).map((x) => ({ v: x.v, label: x.label.length > 40 ? x.label.slice(0, 39) + '…' : x.label }));
    const kText = (k) => crit(R.def(Object.assign({}, k, { follow: k.follow || { a: '', key: '' } }), un.all));
    const nameOf0 = (k) => RD.kpiName(k, all0) || k.name || '(unnamed)';
    const mineOf = (x) => d.anyone || x.who.some((w) => d.people.indexOf(w) >= 0);
    /* what else these samples were measured for */
    const taken = {}, tk = (f) => srcOf(f) + '|' + R.condKey(f.cond); every.forEach((k) => { taken[tk(k.follow)] = 1; }); d.adds.forEach((x) => { taken[tk(x.follow)] = 1; });
    const innS = inn.map((x) => x.s), also = []; METRICS.forEach((m) => { if (m.better) R.conds(innS, m.a, m.key).forEach((c) => { if (!taken[srcOf(m) + '|' + c.k] && c.n >= Math.max(1, inn.length / 3) && !every.some((k) => srcOf(k.follow) === srcOf(m) && R.condFits(k.follow.cond, c.cond) && R.condFits(c.cond, k.follow.cond))) also.push({ m: m, c: c }); }); });
    const nameOf = (x) => nameOfKey(x.m.key) + (x.c.cond.RH_pct != null && !/xover|short|ECSA/i.test(x.m.key) ? ', ' + F.n(x.c.cond.RH_pct) + '% RH' : '');
    /* which samples and how many: one setting for a gate whose targets read the same ones */
    const isSame = (host) => host.indexOf('stageGate|') === 0 && d.same[host.slice(10)] !== false, hostOf = (k) => k.hostType + '|' + k.hostId;
    /* a gate that reads both types, with no sample of both: its targets share within their own type */
    const splitAt = (host) => { const g = v.gs.filter((x) => 'stageGate|' + x.host === host); return g.length > 1 && isSame(host) && R.mates(v, g[0]).length < g.length; };
    const statIn = (host, not, t) => { const ok = (f) => !!f && f.way === 'stat' && (!t || !splitAt(host) || typeOf(f) === t), a = all.find((k) => k.id !== not && hostOf(k) === host && ok(d.reads[k.id])), b = d.adds.find((x) => 'NEW-' + x.k !== not && x.host === host && ok(x.follow)); return a ? d.reads[a.id] : b ? b.follow : null; };
    /* a line's new reading: it takes over what its gate has, or hands its own change to the gate's other targets */
    const put = (id, host, was, f, own, u) => {
      let g = f;
      if (g && isSame(host)) { const x = statIn(host, id, typeOf(g)); if (x && g.way === 'stat' && (!was || was.way !== 'stat')) g = Object.assign({}, g, shared(x)); }
      const sh = g && isSame(host) && g.way === 'stat' ? shared(g) : null, to = (x) => (sh && (!splitAt(host) || typeOf(x) === typeOf(g)) ? Object.assign({}, x, copy(sh)) : x), reads = Object.assign({}, d.reads);
      if (sh) all.forEach((k) => { if (k.id !== id && hostOf(k) === host && reads[k.id]) reads[k.id] = to(reads[k.id]); });
      let adds = d.adds.map((x) => ('NEW-' + x.k !== id && x.host === host ? Object.assign({}, x, { follow: to(x.follow) }) : x));
      if (own) adds = own(adds, g); else reads[id] = g;
      /* a value in a unit of its own changes the KPI's unit; another value starts from the unit it had */
      const us = Object.assign({}, d.units), kp = Object.assign({}, d.keep), tg = Object.assign({}, d.tg);
      if (!own && (!was || !g || srcOf(was) !== srcOf(g))) { delete us[id]; delete kp[id]; delete tg[id]; if (u) us[id] = u; }
      /* typed by hand from now on: the line keeps its type, and the values it offers */
      const kd = own || g || !was ? {} : { rt: Object.assign({}, d.rt, { [id]: typeOf(was) || base1 }) };
      set(Object.assign({ reads: reads, adds: adds, units: us, keep: kp, tg: tg }, kd));
    };
    const nowIn = (id) => (f) => { const x = v.every.find((y) => y.id === id); return x ? R.use(Object.assign({}, x, { f: Object.assign({}, f, { of: 'new' }) }), res.m[d.mode].r.pool[id] || inn.filter((y) => y.vals[id])).map((y) => y.name) : []; };
    const uSet = (k, u, only, keep) => {
      const us = Object.assign({}, d.units), kp = Object.assign({}, d.keep), tg = Object.assign({}, d.tg), src = srcOf(d.reads[k.id]);
      [k].concat(only ? [] : un.mates(k)).forEach((y) => { delete kp[y.id]; delete tg[y.id]; if (un.saved(y) === u) delete us[y.id]; else us[y.id] = u; });
      if (keep) kp[k.id] = 1;
      set({ units: us, keep: kp, tg: tg, by: Object.assign({}, d.by, { [src]: k.id }) });
    };
    const lineOf = (k) => (k.hostType === 'stageGate' ? gateTag(doc, k.hostId) : tagOf(doc, k));
    /* a target tens of times off what is read, that another of the value's units would put right: most likely the unit was mistyped */
    const offBy = (k, x, rd) => {
      const f = d.reads[k.id], t = x && x.target, v = rd.length ? rd[0].vals[k.id].v : null;
      if (!x || x.spread || !un.own(k) || k.id in d.units || t == null || typeof t === 'object' || !v) return null;
      const r = Math.abs(v / t), u1 = r > 50 || r < 1 / 50 ? R.units(f).find((u) => { const q = R.factor(un.unit(k), u), z = q == null ? 0 : Math.abs(v * q / t); return q !== 1 && z > 0.2 && z < 5; }) : null;
      return u1 ? { t: F.n(t) + ' ' + un.unit(k) + ' is about ' + F.n(Number((r < 1 ? 1 / r : r).toPrecision(1))) + ' times ' + (r < 1 ? 'what it reads' : 'less than it reads') + '. Is it ' + u1 + '?', go: () => uSet(k, u1, true, true), label: 'Make it ' + u1 } : null;
    };
    /* fuel cell or electrolyzer, on each line (V-1 B): only that type's values are offered. Another type proposes its own value by the KPI's
       name, and going back brings back what the line had */
    const kindOf = (k) => d.rt[k.id] || typeOf(d.reads[k.id]) || saysType(nameOf0(k)) || base1;
    const kindStep = (st, k, t) => {
      const id = k.id, was = st.rt[id] || typeOf(st.reads[id]) || saysType(nameOf0(k)) || base1, old = st.kept[id] || {}, b = old[t], n = {};
      if (was === t) return st;
      ['reads', 'units', 'keep', 'tg', 'rt', 'kept'].forEach((x) => { n[x] = Object.assign({}, st[x]); });
      n.kept[id] = Object.assign({}, old, { [was]: { f: st.reads[id], u: st.units[id], k: st.keep[id], t: st.tg[id] } });
      ['units', 'keep', 'tg'].forEach((x) => { delete n[x][id]; });
      if (b) { if (b.u !== undefined) n.units[id] = b.u; if (b.k !== undefined) n.keep[id] = b.k; if (b.t !== undefined) n.tg[id] = b.t; }
      n.reads[id] = b ? b.f : R.guess(k, all0, l, t); n.rt[id] = t;
      return n;
    };
    const kinds = (t, pick) => TYPES.map((y) => ({ k: 'pk-' + y[0], label: y[1], on: t === y[0] ? 'true' : 'false', pick: () => { if (t !== y[0]) pick(y[0]); } }));
    const kindRow = (k) => { const t = kindOf(k); return { rowType: t, hasKinds: true, kinds: kinds(t, (y) => set(Object.assign(kindStep(d, k, y), { sw: { id: k.id, t: y } }))), noMatch: d.rt[k.id] && !d.reads[k.id] && (d.kept[k.id] || {})[otherType(t)] ? 'No ' + low(typeWord(t)) + ' value goes by its name. Pick one, or type it by hand.' : '', hint: hintOf(k, t) }; };
    /* starting out, a KPI left to type by hand because of its unit, though the portal measures what its name says: said, so it can be picked */
    const hintOf = (k, t) => { if (s.data.was || d.reads[k.id] || d.rt[k.id] || un.cv(k)) return ''; const x = R.means(nameOf0(k), null, RD.kpiDirection(k, all0)).find((y) => RD.analysisType(y[0]) === t); return x && un.saved(k) && !R.inUnit({ a: x[0], key: x[1] }, un.saved(k)) ? 'The portal measures ' + shortKey(x[1]) + ' in ' + metOf({ a: x[0], key: x[1] }).unit + '. Pick it to read it here.' : ''; };
    /* one line switched, and all the others are still the other type: the rest in one click */
    const rest = d.sw && all.some((k) => k.id === d.sw.id && kindOf(k) === d.sw.t) ? all.filter((k) => kindOf(k) !== d.sw.t) : [], swK = rest.length ? all.find((k) => k.id === d.sw.id) : null;
    const kNote = swK && rest.length === all.length - 1 ? { t: lineOf(swK) + ', ' + nameOf0(swK) + ', is set to ' + typeWord(d.sw.t) + '.', label: 'Set the other ' + (rest.length === 1 ? 'line' : rest.length + ' lines') + ' to it too', go: () => set(Object.assign(rest.reduce((st, k) => kindStep(st, k, d.sw.t), d), { sw: null })) } : null;
    const split1 = !!R.split(v, v.ks.filter((x) => !x.way)), outOf = (id) => v.rows.filter((y) => (y.state === 'no' || y.state === 'blank') && y.vals[id]).length, atOf = (id) => { const f = (v.every.find((y) => y.id === id) || {}).f; return !f ? 0 : l.filter((x) => mineOf(x) && x.units.some((q) => q.a === f.a && q.kv[f.key] != null)).length; };
    const sameUnit = (k) => { const y = un.mates(k).find((z) => un.unit(z)); return y ? un.unit(y) : ''; }, moreOf = (id) => ({ split: split1, out: outOf(id), at: atOf(id), on: !!(d.open || {})[id], flip: () => set({ open: Object.assign({}, d.open, { [id]: !(d.open || {})[id] }) }) });
    /* why a line's unit stays as it is */
    const whyOf = (k) => {
      const z = un.stop(k); if (!z) return ''; if (z.why === 'linked') return 'From the KPI it’s linked to';
      const o1 = objOf(C, z.k.objectiveId), nm = RD.kpiName(z.k, RD.allKpis(everyDoc(C.D))) || '', own = nm && nm !== nameOf0(k) ? '“' + nm + '”' : 'a KPI';      // one linked to it shows its name, so it is told by its objective
      return 'Stays: ' + own + (o1 ? ' of “' + o1.statement + '”' : '') + (z.k.linkParent == null && z.k.readsFrom ? ' reads its samples in ' : ' is linked to it, and has a number of its own in ') + un.saved(k);
    };
    const targetText = (k, t, u) => (t == null ? '' : typeof t === 'object' ? F.n(t.lo) + ' to ' + F.u(t.hi, u) : (RD.kpiDirection(k, all0) === 'down' ? '≤ ' : '≥ ') + F.u(t, u));
    const uRow = (k) => {
      const f = d.reads[k.id], u = un.unit(k), sv = un.saved(k), own = un.own(k), ch = !!sv && u !== sv && !un.cv(k), x = ch ? un.x(k) : 1, x1 = v.every.find((y) => y.id === k.id), rd = arr(res.m[d.mode].r.by[k.id]), was = un.was(k), one = was != null && typeof was !== 'object';
      return { u: unitVM(nameOf0(k), f, u, (w) => uSet(k, w), whyOf(k), un.cv(k)), was: 'was ' + targetText(k, was, sv), hasWas: ch && was != null, hasKeep: ch && own && one && x != null && x !== 1, keepLabel: 'Keep ' + F.n(one ? was : null), keep: () => uSet(k, u, true, true), keepAria: 'Keep the target of ' + nameOf0(k) + ' at ' + F.n(one ? was : null) + ' ' + u,
        tgIn: ch && own && one && x == null, sign: RD.kpiDirection(k, all0) === 'down' ? '≤' : '≥', tv2: d.tg[k.id] != null ? d.tg[k.id] : one ? String(was) : '', onT2: (e) => set({ tg: Object.assign({}, d.tg, { [k.id]: e.target.value }) }), tUnit: u, off: offBy(k, x1, rd), rn: x1 ? nowVM(x1, rd, d.mode, res.parts[k.id], inn.filter((y) => y.vals[k.id]).length, sameUnit(k), moreOf(k.id)) : null };
    };
    const addRow = (x) => {
      const id = 'NEW-' + x.k, upd = (p) => set({ adds: d.adds.map((y) => (y.k === x.k ? Object.assign({}, y, p) : y)) }), kk = { id: id, name: x.name, unit: x.unit, direction: x.dir, target: numIn(x.target), isDefiner: true, hostType: String(x.host).split('|')[0] };
      return readRow(C, kk, x.follow, l, (f, u) => (f ? put(id, x.host, x.follow, f, (adds, g) => adds.map((y) => (y.k === x.k ? Object.assign({}, y, { follow: g }, u ? { unit: u } : {}) : y))) : set({ adds: d.adds.filter((y) => y.k !== x.k) })), d.mode, { rowType: typeOf(x.follow), hasKinds: true, kinds: kinds(typeOf(x.follow), (t) => { const m = METRICS.find((y) => typeOf(y) === t && y.key === x.follow.key) || METRICS.find((y) => typeOf(y) === t), g = R.guess(kk, un.all.concat([kk]), l, t) || { a: m.a, key: m.key, cond: (R.conds(l, m.a, m.key)[0] || { cond: {} }).cond, step: 'best', way: x.follow.way, stat: x.follow.stat || 'average', n: 3, of: 'new' }, u = (metOf(g) || {}).unit || ''; upd(Object.assign({ follow: Object.assign({}, g, { way: x.follow.way, stat: x.follow.stat, n: x.follow.n, of: 'new' }) }, u && !R.inUnit(g, x.unit) ? { unit: u } : {})); }), isNew: true, cls: 'pt-new2', sign: x.dir === 'down' ? '≤' : '≥', unit: x.unit, tv: x.target,
        u: unitVM(x.name, x.follow, x.unit, (u) => { const q = R.factor(x.unit, u), t = numIn(x.target); upd({ unit: u, target: q != null && t != null ? String(round6(t * q)) : x.target }); }, false, x.follow.way === 'stat' && x.follow.stat === 'cv'), rn: (() => { const x1 = v.every.find((y) => y.id === id) || R.def(Object.assign({}, kk, { follow: x.follow, objectiveId: objId }), un.all), h = inn.filter((y) => R.value(y.s, x1)); return numIn(x.target) == null ? { has: false, noCls: 'pt-rno', none: 'Give it a target. Found in ' + F.plural(h.length, 'sample') } : nowVM(x1, arr(res.m[d.mode].r.by[id]), d.mode, res.parts[id], h.length, '', moreOf(id)); })(), onT: (e) => upd({ target: e.target.value }), host: x.host, hosts: hosts,
        onHost: (e) => { const h = e.target.value, y = isSame(h) && x.follow.way === 'stat' ? statIn(h, id, typeOf(x.follow)) : null; upd({ host: h, follow: y ? Object.assign({}, x.follow, shared(y)) : x.follow }); }, now: nowIn(id), rm: () => set({ adds: d.adds.filter((y) => y.k !== x.k) }), rmAria: 'Don’t add ' + x.name, canDup: false });
    };
    const adds = d.adds.map((x) => ({ after: x.after || '', host: x.host, row: addRow(x) })), nextK = d.adds.reduce((m, x) => Math.max(m, x.k), 0) + 1;
    const dup = (k, f) => { const e = f.way || (k.hostType === 'stageGate' ? 'best' : d.mode), far = f.way === 'stat' && SPREAD.test(f.stat), y = isSame(hostOf(k)) ? statIn(hostOf(k), '', typeOf(f)) : null, m = metOf(f) || {}; set({ adds: d.adds.concat([{ k: nextK, after: k.id, name: far ? nameOfKey(f.key) : nameOf0(k), unit: far ? m.unit : un.unit(k), dir: far ? (m.better < 0 ? 'down' : 'up') : RD.kpiDirection(k, all0) === 'down' ? 'down' : 'up', target: '', host: hostOf(k), follow: Object.assign(copy(f), e === 'stat' ? { way: 'best', stat: far ? 'average' : f.stat } : Object.assign({ way: 'stat', stat: 'average', n: 3, of: 'new' }, y ? shared(y) : {})) }]) }); };
    /* the lines, each new one under the KPI it was read from, or at the end of the key result or gate it was moved to */
    const rowsIn = (list1) => {
      const out = [];
      list1.forEach((k) => {
        const f = d.reads[k.id], gate = k.hostType === 'stageGate', kk = Object.assign({}, k, { name: nameOf0(k), unit: un.unit(k) });
        out.push(readRow(C, kk, f, l, (x, u) => put(k.id, hostOf(k), f, x, null, u), d.mode, Object.assign(kindRow(k), { crit: kText(un.kpi(k)), tag: gate ? '' : tagOf(doc, k), hasTag: !gate, now: nowIn(k.id), dup: () => dup(k, f) }, f ? uRow(k) : typedRow(k))));
        adds.filter((x) => x.after === k.id && x.host === hostOf(k)).forEach((x) => out.push(x.row));
      });
      return out;
    };
    /* typed by hand: what it reads now, all the same. One the draft no longer has following keeps the value it reads */
    const typedRow = (k) => {
      const m = k.follow ? em : un.em, k1 = k.follow ? k : un.kpi(k), a1 = k.follow ? all0 : un.all, u = k.follow ? un.saved(k) : un.unit(k), w = arr((m[o.divisionId] || {}).kpiUpdates).filter((x) => x && x.kpiId === k.id && !(x.src && x.src.follow)).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0], v0 = RD.effectiveValue(k1, a1, m), p = RD.kpiScoreParts(k1, a1, m), was = un.was(k), ch = !k.follow && !!un.saved(k) && u !== un.saved(k);
      return { u: unitVM(nameOf0(k), null, u, () => {}, '', false), was: 'was ' + targetText(k, was, un.saved(k)), hasWas: ch && was != null, rn: v0 == null ? { has: false, noCls: 'pt-rno', none: 'Nothing typed yet' } : { has: true, v: F.n(F.stat(v0)) + (u === '%' ? '%' : ''), unit: u === '%' ? '' : u, vCls: 'pt-rvn', score: sc(p.score), scoreCls: 'pt-rs bg-' + F.band(p.score), hasScore: p.score != null, how: k.follow ? 'Keeps this value, then typed by hand' : w ? 'Typed by hand, ' + F.dayAuto(F.dayOfMs(w.timestamp), C.D.today) : 'Typed by hand', rows: [], more: '', hasMore: false } };
    };
    const strays = (t, id) => adds.filter((x) => { const h = x.host.split('|'); return h[0] === t && (!id || h[1] === id) && !all.some((k) => k.id === x.after && hostOf(k) === x.host); }).map((x) => x.row);
    const kr = all.filter((k) => k.hostType === 'keyResult'), sg = all.filter((k) => k.hostType === 'stageGate'), at = (k) => krs.findIndex((h) => h.id === k.hostId);
    const splits = (id) => { const t = v.gs.filter((x) => x.host === id).map((x) => typeOf(x.f)); return ['fc', 'elx'].some((y) => t.filter((z) => z === y).length > 1); };
    const gateGroups = () => gts.map((g) => {
      const rows = rowsIn(sg.filter((k) => k.hostId === g.id)).concat(strays('stageGate', g.id)), n = rows.filter((r) => r.on).length, yes = d.same[g.id] !== false, host = 'stageGate|' + g.id;
      return { k: g.id, tag: gateTag(doc, g.id), name: g.name, rows: rows, two: n > 1 && (!splitAt(host) || splits(g.id)), apart: n > 1 && splitAt(host) ? (splits(g.id) ? '' : 'Each reads its own type’s samples') : '', same: yes, label: splitAt(host) ? 'Same samples within each type' : 'Same samples for ' + (n > 2 ? 'all ' + n : 'both'), onSame: () => { const x = !yes ? statIn(host, '') : null, sh = x ? shared(x) : {}, reads = Object.assign({}, d.reads); all.forEach((k) => { if (hostOf(k) === host && reads[k.id]) reads[k.id] = Object.assign({}, reads[k.id], copy(sh)); }); set({ same: Object.assign({}, d.same, { [g.id]: !yes }), reads: reads, adds: d.adds.map((y) => (y.host === host ? Object.assign({}, y, { follow: Object.assign({}, y.follow, copy(sh)) }) : y)) }); } };
    }).filter((g) => g.rows.length);
    const m = res.m[d.mode], before = RD.objectiveScore(objId, em), nx = fits.length, hit = all.filter((k) => d.reads[k.id]).length, w = v.win, pin = inn.some((x) => R.pins(ov.rule).indexOf(x.name) >= 0);
    /* units changed: which lines, and the way back to just the one */
    const chg = all.filter((k) => d.reads[k.id] && un.own(k) && un.saved(k) && un.unit(k) !== un.saved(k)), bySrc = {};   // one with no unit yet takes the portal's, and nothing is said of it
    chg.forEach((k) => { const q = srcOf(d.reads[k.id]) + '>' + un.unit(k); (bySrc[q] = bySrc[q] || []).push(k); });
    const put0 = (l0) => { const us = Object.assign({}, d.units), kp = Object.assign({}, d.keep), tg = Object.assign({}, d.tg); l0.forEach((k) => { delete us[k.id]; delete kp[k.id]; delete tg[k.id]; }); set({ units: us, keep: kp, tg: tg }); };   // these as they were
    const uNotes = Object.keys(bySrc).map((q) => {
      const g = bySrc[q], f = d.reads[g[0].id], u = un.unit(g[0]), first = g.find((k) => k.id === d.by[srcOf(f)]) || g[0], conv = g.every((k) => un.x(k) != null), tags = K.uniq(g.map(lineOf));
      return { k: 'pu-' + q, t: (g.length === 1 ? tags[0] + ' now reads ' : F.list(tags) + ' now read ') + shortKey(f.key) + ' in ' + u + '. ' + (conv ? (g.length > 1 ? 'Their targets convert with it, so no score changes.' : 'Its target converts with it, so its score stays the same.') : d.keep[g[0].id] ? 'Its target keeps its number, so its score can change.' : 'Check ' + (g.length > 1 ? 'their targets.' : 'its target.')), only: g.length > 1, label: 'Only ' + lineOf(first), go: () => put0(g.filter((k) => k !== first)), undo: () => put0(g) };
    });
    const readT = K.uniq(v.every.map((x) => typeOf(x.f)).filter(Boolean)), both = readT.length > 1;
    return Object.assign(base, {
      kNote: kNote,
      uNotes: uNotes, hasUNotes: uNotes.length > 0,
      saveLabel: lk ? 'Save the revision' : s.data.was ? 'Save' : 'Follow the portal', noSave: false, save: () => saveSet(C),
      people: peopleChips(d, set, l, v.every, RD.ownersOf(o).map(low)), peopleHint: d.anyone ? 'Every sample that fits counts, whoever analyzed it.' : 'Samples they analyzed, or claimed as theirs, in the portal. This objective’s owners to start with.',
      when: w ? (w.q ? F.q(w.q) : 'Its planned dates') : 'No quarter yet', range: w ? F.dayAuto(w.from, C.D.today) + ' to ' + F.dayAuto(w.to, C.D.today) : 'Give the objective a quarter in Planning, and its samples count.', whenHint: 'By the date the sample’s name starts with, else the day it was analyzed.',
      build: buildRows(d, set, fits.map((x) => x.s), both), noBuild: !d.build.length, addF: '', addOpts: [{ v: '', label: 'Add a condition' }].concat(R.FIELDS.filter((x) => !d.build.some((b) => b.f === x[0])).map((x) => ({ v: x[0], label: x[1] }))), onAdd: (e) => { const f = e.target.value; if (!f) return; const c = {}; (inn.length ? innS : l).forEach((x) => { const g = R.got(x, f); if (g != null && g !== '') c[g] = (c[g] || 0) + 1; }); const top = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; set({ build: d.build.concat([isNum(f) ? { f: f, lo: null, hi: null } : { f: f, v: f === 'name' || !top ? [] : [top] }]) }); },
      hasBlank: blank.length > 0, blank: names(blank.map((x) => x.name), 4) + (blank.length === 1 ? ' has' : ' have') + ' no cell build in the portal' + (blank.some((x) => Object.keys(x.s.build).length) ? ', or not all of it' : '') + ', so ' + (blank.length === 1 ? 'it' : 'they') + ' can’t count until someone adds it.',
      krRows: rowsIn(kr.slice().sort((a, b) => at(a) - at(b))).concat(strays('keyResult')), hasKr: kr.length > 0 || adds.some((x) => x.host.indexOf('keyResult|') === 0), sgGroups: gateGroups(), hasSg: sg.length > 0 || adds.some((x) => x.host.indexOf('stageGate|') === 0), readsHead: s.data.was ? hit + ' of ' + all.length + ' read the portal' : hit + ' of ' + all.length + ' matched by name, unit and conditions',
      also: (d.more ? also : also.slice(0, 3)).map((x) => ({ k: 'pa-' + x.m.a + x.m.key + x.c.k, name: nameOf(x), sub: (both || typeOf(x.m) !== readT[0] ? typeWord(typeOf(x.m)) + ', in ' : 'In ') + x.m.unit + (R.condText(x.c.cond) ? ', at ' + R.condText(x.c.cond) : '') + ', on ' + F.plural(x.c.n, 'sample'), aria: 'Add ' + nameOf(x) + ' as a KPI', add: () => set({ adds: d.adds.concat([{ k: nextK, after: '', name: nameOf(x), unit: x.m.unit, dir: x.m.better < 0 ? 'down' : 'up', target: '', host: (hosts[0] || {}).v, follow: { a: x.m.a, key: x.m.key, cond: x.c.cond, step: 'best', way: String((hosts[0] || {}).v).indexOf('stageGate') === 0 ? 'best' : '', stat: 'average', n: 3, of: 'new' } }]) }) })), hasAlso: also.length > 0 && hosts.length > 0, moreAlso: !d.more && also.length > 3, moreLabel: 'Show ' + (also.length - 3) + ' more', more: () => set({ more: true }),
      modes: MODES.map((x) => ({ k: 'ps-' + x[0], label: x[1], on: d.mode === x[0] ? 'true' : 'false', cls: 'pt-m' + (d.mode === x[0] ? ' on' : ''), score: sc(res.m[x[0]].s), desc: x[0] === 'one' && split1 ? 'The fuel cell KPIs read one sample, the electrolyzer ones another' : x[0] === 'one' && pin ? 'Every KPI reads ' + R.pins(ov.rule)[0] + ', which is pinned' : x[2], pick: () => set({ mode: x[0] }), off: false })), hasModes: ks.length > 0,
      count: inn.length + ' of ' + F.plural(nx, 'sample') + ' count' + (inn.length === 1 ? 's' : ''), score: sc(m.s), scoreCls: 'pt-fs tx-' + F.band(m.s), was: sc(before) === sc(m.s) ? '' : 'now ' + sc(before), hasWas: sc(before) !== sc(m.s),
      lock: lk ? { t: 'The plan is locked, so this is a revision of it. It’s kept in Plan history as v' + PLK.nextAfterBaseline(C, Object.assign({}, ctxFor(C, objId), { obj: o })) + ', with your reason.', why: d.why, onWhy: (e) => set({ why: e.target.value }) } : null,
      hasStop: s.data.was, stop: () => stopAsk(C, objId)
    });
  }
  function saveSet(C) {
    const s = C.sheet();
    if (!s || s.kind !== 'port.rule') return;
    const objId = s.data.objId, d = s.d, un = units(C, objId, d), ov = asRule(C, objId, d, un), every = ov.kpis.concat(ov.gates), lk = locked(C, objId), why = String(d.why || '').trim(), nameOf1 = (k) => RD.kpiName(k, un.all) || k.name || 'this KPI';
    if (!d.anyone && !d.people.length) return C.sheetErr('Pick whose samples count, or Anyone.');
    if (!every.length) return C.sheetErr('Give at least one KPI a value from the portal.');
    const bad = d.adds.find((x) => numIn(x.target) == null);
    if (bad) return C.sheetErr('Give the new “' + bad.name + '” a target.');
    const n0 = every.find((k) => R.way({ way: k.follow.way || (k.hostType === 'stageGate' ? 'best' : '') }, d.mode) === 'stat' && !(Number(k.follow.n) >= 1));
    if (n0) return C.sheetErr('Say how many samples “' + nameOf1(n0) + '” takes: 1 or more.');
    const u0 = every.find((k) => R.def(k, un.all).badUnit);
    if (u0) return C.sheetErr('“' + nameOf1(u0) + '” would read nothing: ' + RD.kpiUnit(u0, un.all) + ' doesn’t convert from ' + (metOf(u0.follow) || {}).unit + '. Pick another unit for it, or Typed by hand.');
    const t0 = hosted(docOf(C, objId), objId).find((k) => d.reads[k.id] && un.own(k) && un.x(k) == null && d.tg[k.id] != null && numIn(d.tg[k.id]) == null);
    if (t0) return C.sheetErr('Give “' + nameOf1(t0) + '” a target: a number, in ' + un.unit(t0) + '.');
    const nb = d.build.find((b) => isNum(b.f) && [b.lo, b.hi].some((x) => String(x == null ? '' : x).trim() !== '' && numIn(x) == null));
    if (nb) return C.sheetErr('Use numbers for the ' + low(R.field(nb.f)[1]) + '.');
    if (lk && !why) return C.sheetErr('The plan is locked: say why this changes. The reason is kept in Plan history.');
    let v = 0;
    const ok = C.mutate((D) => {
      const doc = docOf(C, objId), P = D.portfolio, o = objOf(C, objId), td = D.today;
      const st = lk ? PLK.state(C, o, td) : null, was = lk ? RD.capturePlanSnapshot(doc, P, objId) : null;
      if (lk) PLK.ensureBaseline(D, doc, P, o, st);
      if (!doc.portal || typeof doc.portal !== 'object') doc.portal = {};
      doc.portal[objId] = ov.rule;
      const stops = [];
      doc.kpis.forEach((k) => { if (!k || k.objectiveId !== objId || !(k.id in d.reads)) return; const f = d.reads[k.id]; if (f) { k.follow = Object.assign({}, f, { n: needOf(f) }); delete k.wasFollow; } else if (k.follow) stops.push(k.id); });
      if (stops.length) R.stop(doc, stops, C.now());
      un.sets.forEach((c) => R.setUnit(everyDoc(D), keyOf(C, objId), c));      // with a unit goes every number kept in it
      arr(doc.stageGates).forEach((g) => { if (g && g.objectiveId === objId && g.id in d.same) { if (d.same[g.id]) delete g.ownSamples; else g.ownSamples = true; } });
      ov.adds.forEach((k) => { const x = Object.assign({}, k, { id: RD.allocId('kpi', objId, doc.kpis.map((y) => y && y.id)) }); beside(doc.kpis, x); delete x.after; });
      apply(C, D, objId);
      if (lk && PLK.planChanged(was, RD.capturePlanSnapshot(doc, P, objId))) v = PLK.push(doc, P, objId, 'samples', td, me(C), why).v;
    }, { msg: null });
    if (!ok) return;
    C.closeSheet();
    const L = look(C, objId);
    if (APP === 'exec') C.setState({ tab: 'samples' });
    C.toast((L.inn.length === 1 ? '1 sample counts' : L.inn.length + ' samples count') + (L.score == null ? '.' : '. The objective scores ' + sc(L.score) + '.') + (v ? ' Kept in Plan history as v' + v + '.' : ''), 'ok');
  }
  function stopAsk(C, objId) {
    const s = C.sheet(), lk = locked(C, objId), why = String(((s || {}).d || {}).why || '').trim();
    if (lk && !why) return C.sheetErr('The plan is locked: say why it stops following the portal. The reason is kept in Plan history.');
    C.confirm({ title: 'Stop following the portal?', body: 'Each KPI and gate target keeps the value it reads now, and its readings are typed by hand again. The rule is kept, in case you want it back.', ok: 'Stop following', onOk: () => {
      const ok = C.mutate((D) => {
        const doc = docOf(C, objId), P = D.portfolio, o = objOf(C, objId), r = doc && R.rule(doc, objId);
        if (!r) return false;
        if (lk) PLK.ensureBaseline(D, doc, P, o, PLK.state(C, o, D.today));
        r.on = false;
        R.stop(doc, arr(doc.kpis).filter((k) => k && k.objectiveId === objId && k.follow).map((k) => k.id), C.now());
        if (lk) PLK.push(doc, P, objId, 'samples', D.today, me(C), why);
      }, { msg: 'It no longer follows the portal.' });
      if (ok) { C.closeSheet(); if (APP === 'exec') C.setState({ tab: 'krs' }); }
    } });
  }

  /* ------------------------------------------------------------ My Projects: every sample you analyzed this quarter, and where it went */
  function mineVM(C, ctx) {
    const who = me(C), td = C.D.today, qn = F.qOfDay(td), q = F.qRange(qn), P = C.D.portfolio || {};
    const objs = arr(P.objectives).filter((o) => o && on(C, o.id) && !SAFE.endOf(C, o.id) && RD.isCommitted(P, 'objective', o.id));
    if (!who || !objs.length || ctx.view === 'team') return null;   // a lead's Team Projects is about other people's work
    const list1 = objs.map((o) => look(C, o.id)).filter(Boolean);
    need(C, asks(list1, 'use'));
    if (!samples(C)) return null;
    const mine = samples(C).filter((s) => s.t >= q.start && s.t <= q.end && s.who.indexOf(who) >= 0);
    if (!mine.length) return null;
    const rows = mine.map((s) => {
      const at = []; let blank = null, no = null, oth = null;
      list1.forEach((L) => { const r = L.rows.find((y) => y.name === s.name); if (!r) return; const x = { L: L, r: r }; if (r.state === 'in') at.push(x); else if (r.state === 'blank') blank = blank || x; else if (r.state === 'no' || r.state === 'left') no = no || x; else if (r.state === 'other') oth = oth || x; });
      const x = at[0] || blank || no || oth, L = x && x.L, ks = L ? L.ks : [], kn = x ? x.r.n : 0, reads = at.length ? ks.filter((d) => L.used[d.id][s.name]) : [], gates = L ? arr(L.doc.stageGates).filter((g) => g && g.objectiveId === L.objId) : [], did = gates.filter((g) => arr(g.passedBy).indexOf(s.name) >= 0), open = at.length ? gates.filter((g) => g.actualDate == null && L.gs.some((d) => d.host === g.id && L.used[d.id][s.name])).map((g) => gateTag(L.doc, g.id)) : [];
      const all = kn === ks.length ? (kn === 1 ? 'its KPI' : 'all ' + ks.length + ' KPIs') : kn + ' of ' + ks.length + ' KPIs', mode = L ? L.mode : '';
      /* how the KPIs that read it do: the one they share, their best, a statistic; any of them can be set apart, so there can be several */
      const how = R.how(reads, mode || 'best'), apart = ks.some((d) => d.way), nm = (l) => F.list(l.map((d) => R.shortName(d.name))), uses = [];
      if (how.one.length) uses.push(apart || how.one.length < ks.length ? 'the sample ' + F.plural(how.one.length, 'KPI') + (how.one.length === 1 ? ' reads' : ' share') : 'the sample every KPI reads');
      if (how.best.length) uses.push('the best so far: ' + nm(how.best));
      if (how.stat.length) uses.push('in the statistic' + (how.stat.length === 1 ? '' : 's') + (apart ? ' for ' + nm(how.stat) : ' of ' + (how.stat.length === 1 ? '1 KPI' : how.stat.length === ks.length ? all : how.stat.length + ' KPIs')));
      const idle = () => (R.how(ks.filter((d) => x.r.vals[d.id]), mode).stat.length === kn ? 'Counts, but newer samples took its place' : mode === 'one' && ks.some((d) => !d.way) ? 'Counts; another sample reads better overall' : 'Counts for ' + all + '; other samples read better');
      const say = at.length ? (!kn ? 'Counts in its stage-gates only' : uses.length ? F.cap(uses.join('; ')) : idle()) : blank ? (Object.keys(s.build).length ? 'Part of its cell build is missing in the portal, so it can’t count' : 'No cell build in the portal, so it can’t count') : no ? (no.r.state === 'left' ? 'Left out' + (no.r.left.by ? ' by ' + F.first(no.r.left.by) : '') + (no.r.why ? ': ' + low1(no.r.why) : '') : no.r.why.replace(/\.$/, '')) : oth ? 'It fits, but only ' + F.list(arr(L.rule.people).map((p) => F.first(p))) + '’s samples count there' : 'No objective follows what it measured';
      const st = at.length ? 'ok' : blank ? 'warn' : 'none';
      return { k: 'pm:' + s.name, name: s.name, day: F.dayAuto(s.t, td), isNew: s.at >= td - 1, stCls: 'st t-' + st, st: at.length ? 'Counts' : blank ? 'Needs its build' : 'Doesn’t count', obj: L ? L.o.statement + (at.length > 1 ? ', and ' + (at.length - 1) + ' more' : '') : '', hasObj: !!L, goAria: L ? 'Open the samples of ' + L.o.statement + ' in Execution' : '', go: L ? () => goTab(C, L.objId) : () => {},
        say: say + (did.length ? '. It passed ' + F.list(did.map((g) => gateTag(L.doc, g.id) + ', “' + g.name + '”')) : '') + (open.length ? '. ' + F.list(open) + (open.length > 1 ? ' read' : ' reads') + ' it too' : ''), act: 'Add its build', hasAct: !at.length && !!blank, onAct: () => openPortal(C, s.name), actAria: 'Add the build of ' + s.name + ' in the portal', cls: 'pt-mr' + (at.length ? '' : ' off'), objs: at.map((y) => y.L.objId) };
    });
    const yes = rows.filter((r) => r.st === 'Counts'), n = yes.length, showAll = !!C.state.port_all, to = K.uniq(yes.reduce((l, r) => l.concat(r.objs), []));
    return { count: String(rows.length), sub: F.q(qn) + '. ' + (n ? n + (n === 1 ? ' counts' : ' count') + ' toward ' + F.plural(to.length, 'objective') + (rows.length > n ? ', ' + (rows.length - n) + (rows.length - n === 1 ? ' doesn’t.' : ' don’t.') : '.') : 'None counts toward an objective.'), rows: showAll ? rows : rows.slice(0, 6), hasMore: rows.length > 6, more: showAll ? 'Show the newest 6' : 'Show all ' + rows.length, toggle: () => C.setState({ port_all: !showAll }) };
  }

  /* ------------------------------------------------------------ after any other change here
     The objective on screen takes what its rule says at once: a new target can change which sample is best overall, and pass a gate.
     The broker does the same for every objective a moment after a save, so this only saves the wait; the sample has no broker.
     Something put back from the history is left to the broker, so it is kept as that and nothing else */
  function hook(C) {
    if (C.__ptHook || typeof C.mutate !== 'function') return;
    C.__ptHook = true;
    const orig = C.mutate;
    C.mutate = function (fn, opts) {
      const x = opts || {}, id = APP === 'exec' && C.ctx ? C.ctx.objId : '';
      C._ptPass = null;
      const ok = orig.call(C, (D) => { const r = fn(D); if (r !== false && id && !C._ptPass && !x.quiet && !x.back) apply(C, D, id); return r; }, opts), l = C._ptPass || [];
      C._ptPass = null;
      if (ok && l.length) { const doc = docOf(C, l[0].obj), g = arr(doc.stageGates).find((y) => y && y.id === l[0].id) || {}; C.toast(l.length === 1 ? gateTag(doc, g.id) + ' “' + (g.name || '') + '” passed' + (l[0].by.length ? ', by ' + names(l[0].by, 3) : '') + '.' : F.plural(l.length, 'gate') + ' passed: every target is met.', 'ok'); }
      return ok;
    };
  }

  const safe = (C, name, fn) => { try { return fn(); } catch (e) { console.error('[port] ' + name + ' failed', e); (C._vmErrors || (C._vmErrors = [])).push('port.' + name + ': ' + (e && e.message ? e.message : e)); return null; } };
  MODS.port = {
    state: { port_rd: {}, port_sort: null, port_all: false, port_rows: false, port_outs: false },
    wide: ['port.rule'],
    vm(C, ctx) {
      hook(C);
      const s = C.sheet(), out = { tab: null, rule: null, line: null, start: null, gline: null, mine: null };
      if (APP === 'mine') { out.mine = safe(C, 'mine', () => mineVM(C, ctx)); return out; }
      if (s && s.kind === 'port.rule') out.rule = safe(C, 'rule', () => ruleVM(C, ctx, s));
      if (!ctx.objId) return out;
      if (ctx.tab === 'samples') out.tab = safe(C, 'tab', () => tabVM(C, ctx));
      if (ctx.tab === 'gates') out.gline = safe(C, 'gline', () => gateLine(C, ctx));
      if (ctx.tab === 'krs') { out.line = safe(C, 'line', () => krLine(C, ctx)); if (!out.line) out.start = safe(C, 'start', () => startOf(C, ctx)); }
      return out;
    }
  };
  return { readsOf: readsOf, baseType: baseType, saysType: saysType, typeOf: typeOf, TYPES: TYPES, bare: bare, on: on, look: look, ways: ways, samples: samples, kpiRow: kpiRow, brief: brief, note: note, apply: apply, openSet: openSet, reviseWith: reviseWith, setMode: setMode, setFollow: setFollow, leave: leave, back: back, strip: strip, names: names, MODES: MODES };
})();
/* what someone else changes while the sheet is open (kit/safe.js) */
SAFE.edit('port.rule', { rt: null, kept: null, sw: null, units: null, keep: null, tg: null, by: null, open: null, people: ['whose samples count', (v) => F.list((v || []).map((e) => F.first(e)))], anyone: null, build: ['cell build', (v) => RD.portal.buildText(v)], reads: ['what each KPI reads', () => null], mode: ['how KPIs get their values', (v) => RD.portal.modeWord(v)], pin: ['which sample is pinned', (v) => F.list([].concat(v || [])) || 'none'], same: ['which gates read the same samples', () => null], adds: null, more: null, why: null });

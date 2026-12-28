/* ============================================================================
   ETB: the experiment logic tree (embedded editor), Calm version.
   Owner: X-exp. The Current step (mods/step) uses this module's public ETB
   namespace for tree access, matching and edits.

   Data: ctx.doc.etbTrees[objectiveId] is the multi-tree container
     { schema:2, trees:[ tree… ], activeTid }   (a bare schema-1 tree is read
   through RD.etbTreesOf and rewritten as a container on the first edit).
   Every edit goes through ETB.edit(), which changes the live tree object IN
   ITS SLOT, so the other trees on the objective are never dropped (today's
   ETB.saveActive / toolbar Save wrote the bare active tree over the container).

   The pure tree logic below is a line-by-line port of today's ETB core
   (execution_app.template.html L6340-L6723, L7604-L7671, L7879-L7908) and the
   host matcher (L1538-L1554); the 91 in-browser tests are ported verbatim.
   ========================================================================== */
const ETB = (function () {
  /* ---------------------------------------------------------- clock */
  let NOWF = function () { return Date.now(); };
  let TODAY = '2026-10-13';
  function setClock(C) {
    NOWF = function () { return C.now(); };
    TODAY = (C.D && C.D.todayIso) || F.iso(C.today());
  }
  function todayISO() { return TODAY; }
  function nowIso() { return new Date(NOWF()).toISOString(); }

  /* ================================================================
     CORE LOGIC (port of today's ETB; names kept so the tests read the same)
     ================================================================ */
  const SCHEMA_VERSION = '1.0';
  const SENTINELS = ['other', 'inconclusive'];
  const isSentinel = (rid) => SENTINELS.includes(rid);

  function enumerateEdges(tree) {
    const edges = [];
    for (const [eid, exp] of Object.entries(tree.experiments || {})) {
      for (const r of exp.possible_results || []) {
        for (const to of r.next_experiment_ids || []) edges.push({ from: eid, via: r.id, viaKind: 'result', to });
      }
      const ao = exp.actual_outcome;
      if (ao && isSentinel(ao.result_id)) {
        for (const to of ao.next_experiment_ids || []) edges.push({ from: eid, via: ao.result_id, viaKind: 'sentinel', to });
      }
    }
    return edges;
  }
  function childrenByParent(edges) { const m = {}; for (const e of edges) (m[e.from] = m[e.from] || []).push(e); return m; }
  function resolveParents(tree, edges) {
    edges = edges || enumerateEdges(tree);
    const parent = {}, counts = {};
    for (const e of edges) { counts[e.to] = (counts[e.to] || 0) + 1; parent[e.to] = { experiment_id: e.from, result_id: e.via, viaKind: e.viaKind }; }
    for (const id of Object.keys(tree.experiments || {})) if (!(id in parent)) parent[id] = null;
    const dupes = Object.keys(counts).filter((id) => counts[id] > 1);
    return { parent, dupes };
  }
  function findRoots(tree, edges) {
    edges = edges || enumerateEdges(tree);
    const hasParent = new Set(edges.map((e) => e.to));
    const roots = Object.keys(tree.experiments || {}).filter((id) => !hasParent.has(id));
    return { root: roots.length === 1 ? roots[0] : null, roots };
  }
  function effectiveRoot(tree, edges) {
    const fr = findRoots(tree, edges);
    if (fr.root) return fr.root;
    if (tree.root_experiment_id && (tree.experiments || {})[tree.root_experiment_id]) return tree.root_experiment_id;
    return fr.roots.length ? fr.roots[0] : null;
  }
  function selectedVia(exp) { const ao = exp && exp.actual_outcome; if (!ao) return null; return ao.result_id; }
  function computeReachability(tree) {
    const edges = enumerateEdges(tree);
    const kids = childrenByParent(edges);
    const root = effectiveRoot(tree, edges);
    const state = {};
    if (!root) return state;
    const queue = [[root, 'active']];
    while (queue.length) {
      const [eid, st] = queue.shift();
      if (state[eid] !== undefined) continue;
      state[eid] = st;
      const exp = tree.experiments[eid];
      const out = kids[eid] || [];
      if (st === 'not_pursued') { for (const e of out) queue.push([e.to, 'not_pursued']); }
      else if (st === 'pending') { for (const e of out) queue.push([e.to, 'pending']); }
      else {
        const sel = selectedVia(exp);
        if (sel == null) { for (const e of out) queue.push([e.to, 'pending']); }
        else { for (const e of out) queue.push([e.to, e.via === sel ? 'active' : 'not_pursued']); }
      }
    }
    return state;
  }
  function resolveOutcome(exp) {
    const ao = exp.actual_outcome;
    if (!ao) return null;
    if (isSentinel(ao.result_id)) {
      return { kind: 'sentinel', resultId: ao.result_id, label: ao.result_id, conclusion: ao.conclusion || null, terminal: ao.terminal || null, nextId: (ao.next_experiment_ids || [])[0] || null };
    }
    const r = (exp.possible_results || []).find((x) => x.id === ao.result_id);
    return { kind: 'result', resultId: ao.result_id, label: r ? r.label : ao.result_id, conclusion: r ? r.conclusion || null : null, terminal: r ? r.terminal || null : null, nextId: r ? (r.next_experiment_ids || [])[0] || null : null, missing: !r };
  }
  function traversedPath(tree) {
    const root = effectiveRoot(tree);
    const path = []; const seen = new Set(); let cur = root;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const exp = tree.experiments[cur];
      if (!exp) break;
      const out = resolveOutcome(exp);
      if (!out) { path.push({ experimentId: cur, code: exp.code, name: exp.name, pending: true }); break; }
      path.push({ experimentId: cur, code: exp.code, name: exp.name, resultId: out.resultId, resultLabel: out.label, conclusion: out.conclusion, terminal: out.terminal });
      if (out.terminal) break;
      cur = out.nextId;
    }
    return path;
  }
  function terminalReached(tree) {
    const path = traversedPath(tree); const last = path[path.length - 1];
    if (last && last.terminal) return { reached: true, type: last.terminal.type, label: last.terminal.label, atExperimentId: last.experimentId };
    return { reached: false };
  }
  function branchState(reach, parentId, parentExp, via) {
    const pr = reach[parentId];
    if (pr === 'not_pursued') return 'not_pursued';
    if (pr === 'pending' || pr === undefined) return 'pending';
    const sel = selectedVia(parentExp);
    if (sel == null) return 'pending';
    return via === sel ? 'active' : 'not_pursued';
  }
  function buildGraphElements(tree, reach) {
    const nodes = [], edges = [];
    const exps = tree.experiments || {};
    for (const [eid, exp] of Object.entries(exps)) {
      nodes.push({ data: { id: eid, kind: 'experiment', code: exp.code || eid, name: exp.name || '', status: exp.status || 'planned', reach: reach[eid] || 'pending', repeat: !!exp.repeat_of, label: (exp.repeat_of ? '↻ ' : '') + (exp.code || eid) + '\n' + (exp.name || '') } });
      const ao = exp.actual_outcome;
      for (const r of exp.possible_results || []) {
        const bs = branchState(reach, eid, exp, r.id);
        const observed = ao && !isSentinel(ao.result_id) && ao.result_id === r.id;
        const accN = (r.accomplishments || []).length; const accR = accN > 0 && !!observed;
        const nextId = (r.next_experiment_ids || [])[0];
        if (r.terminal) {
          const tid = 'term_' + eid + '_' + r.id;
          nodes.push({ data: { id: tid, kind: 'terminal', termType: r.terminal.type, label: r.terminal.label || r.terminal.type, branchState: bs } });
          edges.push({ data: { id: 'edge_' + eid + '_' + r.id + '_' + tid, source: eid, target: tid, label: r.label || '', viaKind: 'result', expId: eid, resultId: r.id, branchState: bs, observed: !!observed, acc: accN > 0, accRealized: accR } });
        } else if (nextId) {
          const lbl = (exps[nextId] && exps[nextId].repeat_of === eid) ? 'repeat' : (r.label || '');
          edges.push({ data: { id: 'edge_' + eid + '_' + r.id + '_' + nextId, source: eid, target: nextId, label: lbl, viaKind: 'result', expId: eid, resultId: r.id, branchState: bs, observed: !!observed, acc: accN > 0, accRealized: accR } });
        } else {
          const nn = 'nonext_' + eid + '_' + r.id;
          nodes.push({ data: { id: nn, kind: 'nonext', label: 'Not decided', branchState: bs, expId: eid, resultId: r.id } });
          edges.push({ data: { id: 'edge_' + eid + '_' + r.id + '_' + nn, source: eid, target: nn, label: r.label || '', viaKind: 'result', expId: eid, resultId: r.id, branchState: bs, observed: !!observed, acc: accN > 0, accRealized: accR } });
        }
      }
      if (ao && isSentinel(ao.result_id)) {
        const bs = branchState(reach, eid, exp, ao.result_id);
        const nextId = (ao.next_experiment_ids || [])[0];
        if (ao.terminal) {
          const tid = 'term_' + eid + '_' + ao.result_id;
          nodes.push({ data: { id: tid, kind: 'terminal', termType: ao.terminal.type, label: ao.terminal.label || ao.terminal.type, branchState: bs } });
          edges.push({ data: { id: 'edge_' + eid + '_' + ao.result_id + '_' + tid, source: eid, target: tid, label: ao.result_id, viaKind: 'sentinel', branchState: bs, observed: true } });
        } else if (nextId) {
          edges.push({ data: { id: 'edge_' + eid + '_' + ao.result_id + '_' + nextId, source: eid, target: nextId, label: ao.result_id, viaKind: 'sentinel', branchState: bs, observed: true } });
        } else {
          const nn = 'nonext_' + eid + '_' + ao.result_id;
          nodes.push({ data: { id: nn, kind: 'nonext', label: 'Not decided', branchState: bs, expId: eid, resultId: ao.result_id, sentinel: true } });
          edges.push({ data: { id: 'edge_' + eid + '_' + ao.result_id + '_' + nn, source: eid, target: nn, label: ao.result_id, viaKind: 'sentinel', branchState: bs, observed: true } });
        }
      }
    }
    return { nodes, edges };
  }
  function toRenderElements(nodes, edges) {
    const outNodes = nodes.slice(); const outEdges = [];
    for (const e of edges) {
      const d = e.data; const lab = (d.label == null ? '' : String(d.label)).trim();
      if (!lab) { outEdges.push({ data: Object.assign({}, d) }); continue; }
      const lid = 'lblN_' + d.id;
      outNodes.push({ data: { id: lid, kind: 'edgelabel', label: (d.acc ? '⚑ ' : '') + lab, text: lab, branchState: d.branchState, viaKind: d.viaKind, expId: d.expId, resultId: d.resultId, observed: !!d.observed, acc: !!d.acc, accRealized: !!d.accRealized }, grabbable: false, selectable: true });
      outEdges.push({ data: { id: d.id + '__in', source: d.source, target: lid, branchState: d.branchState, viaKind: d.viaKind, half: 'in', noArrow: 1 } });
      outEdges.push({ data: { id: d.id + '__out', source: lid, target: d.target, branchState: d.branchState, viaKind: d.viaKind, observed: !!d.observed, half: 'out' } });
    }
    return { nodes: outNodes, edges: outEdges };
  }

  /* ---- mutation helpers (pure: operate on the passed tree) ---- */
  function pushAudit(exp, field, from, to, action, reason, user) { (exp.audit_log || (exp.audit_log = [])).push({ timestamp: nowIso(), user: user || '', field, action: action || 'amend', from: from == null ? null : String(from), to: to == null ? null : String(to), reason: reason || null }); }
  function newExperimentId(tree) { let max = 0; for (const k of Object.keys(tree.experiments || {})) { const m = /^exp_(\d+)$/.exec(k); if (m) max = Math.max(max, parseInt(m[1], 10)); } let n = max + 1, id = 'exp_' + String(n).padStart(3, '0'); while (tree.experiments && tree.experiments[id]) { n++; id = 'exp_' + String(n).padStart(3, '0'); } return id; }
  function suggestCode(tree) { const codes = new Set(Object.values(tree.experiments || {}).map((e) => e.code)); let k = Object.keys(tree.experiments || {}).length + 1, code = 'EXP-' + k; while (codes.has(code)) { k++; code = 'EXP-' + k; } return code; }
  function newResultId(tree, expId) { const stem = String(expId || '').replace(/^exp_/, '') || 'x'; const all = new Set(); for (const e of Object.values(tree.experiments || {})) for (const r of e.possible_results || []) all.add(r.id); const letters = 'abcdefghijklmnopqrstuvwxyz'; for (let i = 0; i < letters.length; i++) { const id = 'res_' + stem + letters[i]; if (!all.has(id)) return id; } let i = 0, id; do { id = 'res_' + stem + '_' + (i++); } while (all.has(id)); return id; }
  function addExperiment(tree, fields) { fields = fields || {}; const id = newExperimentId(tree); (tree.experiments || (tree.experiments = {}))[id] = { id, code: fields.code || suggestCode(tree), name: fields.name || 'New experiment', hypothesis: '', toggle: '', hypothesis_verdict: null, test: '', status: 'planned', owner: '', planned_date: null, completed_date: null, notes: '', key_reads: [], possible_results: [], actual_outcome: null, audit_log: [] }; if (Object.keys(tree.experiments).length === 1) tree.root_experiment_id = id; return id; }
  function deleteExperiment(tree, expId) { if (!tree.experiments) return; delete tree.experiments[expId]; for (const e of Object.values(tree.experiments)) { if (e.repeat_of === expId) e.repeat_of = null; for (const r of e.possible_results || []) if ((r.next_experiment_ids || []).includes(expId)) r.next_experiment_ids = r.next_experiment_ids.filter((x) => x !== expId); const ao = e.actual_outcome; if (ao && isSentinel(ao.result_id) && (ao.next_experiment_ids || []).includes(expId)) ao.next_experiment_ids = ao.next_experiment_ids.filter((x) => x !== expId); } }
  function makeRepeat(tree, sourceId) {
    const s = tree.experiments[sourceId]; if (!s) return null;
    const id = newExperimentId(tree);
    const k = Object.values(tree.experiments).filter((e) => e.repeat_of === sourceId).length + 1;
    const clone = (x) => JSON.parse(JSON.stringify(x == null ? null : x));
    const results = (s.possible_results || []).map((sr, i) => ({ id: id + '_r' + (i + 1), source_result_id: sr.id, label: sr.label || '', criteria: clone(sr.criteria || []), conclusion: sr.conclusion || '', accomplishments: clone(sr.accomplishments || []), next_experiment_ids: [], terminal: null }));
    tree.experiments[id] = { id, code: (s.code || 'EXP') + '·R' + k, name: (s.name || 'Experiment') + ' (repeat)', hypothesis: s.hypothesis || '', toggle: s.toggle || '', hypothesis_verdict: null, test: s.test || '', status: 'planned', owner: '', planned_date: null, completed_date: null, notes: '', key_reads: clone(s.key_reads || []), possible_results: results, actual_outcome: null, audit_log: [], repeat_of: sourceId, overrides: {} };
    return id;
  }
  function relinkField(tree, expId, field) { const exp = tree.experiments[expId]; if (!exp || !exp.overrides) return; if (field === 'all') exp.overrides = {}; else delete exp.overrides[field]; }
  function syncRepeats(tree) {
    if (!tree || !tree.experiments) return tree;
    const clone = (x) => JSON.parse(JSON.stringify(x == null ? null : x));
    for (const r of Object.values(tree.experiments)) {
      if (!r.repeat_of) continue;
      const s = tree.experiments[r.repeat_of];
      if (!s) { r.repeat_of = null; continue; }
      const ov = r.overrides || (r.overrides = {});
      if (!ov.hypothesis) r.hypothesis = s.hypothesis || '';
      if (!ov.toggle) r.toggle = s.toggle || '';
      if (!ov.test) r.test = s.test || '';
      if (!ov.key_reads) r.key_reads = clone(s.key_reads || []);
      if (!ov.possible_results) {
        const src = s.possible_results || []; const old = r.possible_results || [];
        const bySource = new Map(); for (const rr of old) if (rr.source_result_id) bySource.set(rr.source_result_id, rr);
        const used = new Set(src.map((sr) => bySource.get(sr.id)).filter(Boolean).map((rr) => rr.id));
        let n = 0; const freshId = () => { let c; do { c = r.id + '_r' + (++n); } while (used.has(c)); used.add(c); return c; };
        r.possible_results = src.map((sr) => { const ex = bySource.get(sr.id); const base = { source_result_id: sr.id, label: sr.label || '', criteria: clone(sr.criteria || []), conclusion: sr.conclusion || '', accomplishments: clone(sr.accomplishments || []) }; return ex ? Object.assign({ id: ex.id, next_experiment_ids: ex.next_experiment_ids || [], terminal: ex.terminal || null }, base) : Object.assign({ id: freshId(), next_experiment_ids: [], terminal: null }, base); });
        const ids = new Set(r.possible_results.map((x) => x.id));
        if (r.actual_outcome && !isSentinel(r.actual_outcome.result_id) && !ids.has(r.actual_outcome.result_id)) r.actual_outcome = null;
      }
    }
    return tree;
  }
  function addResult(tree, expId) { const exp = tree.experiments[expId]; if (!exp) return null; const id = newResultId(tree, expId); (exp.possible_results || (exp.possible_results = [])).push({ id, label: 'New result', criteria: [], conclusion: '', next_experiment_ids: [], terminal: null }); markOverride(exp, 'possible_results'); return id; }
  function removeResult(tree, expId, resultId) { const exp = tree.experiments[expId]; if (!exp) return; exp.possible_results = (exp.possible_results || []).filter((r) => r.id !== resultId); if (exp.actual_outcome && exp.actual_outcome.result_id === resultId) exp.actual_outcome = null; markOverride(exp, 'possible_results'); }
  function setResultLink(tree, expId, resultId, link) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return; if (link.kind === 'terminal') { const tt = (tree.terminal_types || {})[link.type]; r.terminal = { type: link.type, label: (tt && tt.label) || link.type, note: null }; r.next_experiment_ids = []; } else if (link.kind === 'next') { r.next_experiment_ids = link.expId ? [link.expId] : []; r.terminal = null; } else { r.next_experiment_ids = []; r.terminal = null; } }
  function setExperimentField(tree, expId, field, value, opts) { const exp = tree.experiments[expId]; if (!exp) return; const before = exp[field]; exp[field] = value; if (field === 'hypothesis' || field === 'toggle' || field === 'test') markOverride(exp, field); if (exp.status === 'complete' && field === 'hypothesis_verdict' && before !== value) pushAudit(exp, field, before, value, 'amend', (opts && opts.reason) || null, (opts && opts.user) || ''); }
  function setResultField(tree, expId, resultId, field, value, opts) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return; const before = r[field]; r[field] = value; if (field === 'label' || field === 'conclusion') markOverride(exp, 'possible_results'); if (exp.status === 'complete' && field === 'conclusion' && before !== value) pushAudit(exp, 'possible_results.' + resultId + '.conclusion', before, value, 'amend', (opts && opts.reason) || null, (opts && opts.user) || ''); }
  function recordOutcome(tree, expId, payload, opts) { const exp = tree.experiments[expId]; if (!exp) return; const rid = payload.result_id; const sent = isSentinel(rid); const next = sent ? (payload.next_experiment_ids || (payload.next != null ? [payload.next] : [])) : []; const ao = { result_id: rid, recorded_date: payload.recorded_date || todayISO(), recorded_by: payload.recorded_by || '', note: payload.note || null, conclusion: sent ? (payload.conclusion || null) : null, next_experiment_ids: next, terminal: sent ? (payload.terminal || null) : null }; if (exp.status === 'complete') pushAudit(exp, 'actual_outcome', exp.actual_outcome ? JSON.stringify(exp.actual_outcome) : null, JSON.stringify(ao), 'amend', (opts && opts.reason) || null, (opts && opts.user) || ''); exp.actual_outcome = ao; }
  function recordOutcomePatch(tree, expId, patch) { const exp = tree.experiments[expId]; if (!exp || !exp.actual_outcome) return; Object.assign(exp.actual_outcome, patch); }
  function clearOutcome(tree, expId) { const exp = tree.experiments[expId]; if (!exp) return; if (exp.status === 'complete' && exp.actual_outcome) pushAudit(exp, 'actual_outcome', JSON.stringify(exp.actual_outcome), null, 'delete', null, ''); exp.actual_outcome = null; }

  /* ---- accomplishment flags (stage-gates) ---- */
  function isResultObserved(exp, resultId) { const ao = exp && exp.actual_outcome; return !!(ao && !isSentinel(ao.result_id) && ao.result_id === resultId); }
  function newAccId(result) { const set = new Set((result.accomplishments || []).map((a) => a.id)); let i = 1, id; do { id = 'acc_' + (i++); } while (set.has(id)); return id; }
  function addAccomplishment(tree, expId, resultId) { const exp = tree.experiments[expId]; if (!exp) return null; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return null; if (!Array.isArray(r.accomplishments)) r.accomplishments = []; const id = newAccId(r); r.accomplishments.push({ id, type: 'stage_gate', label: '', gate_id: null, note: null }); markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.accomplishments', null, 'added', 'amend', null, ''); return id; }
  function removeAccomplishment(tree, expId, resultId, accId) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r || !Array.isArray(r.accomplishments)) return; r.accomplishments = r.accomplishments.filter((a) => a.id !== accId); markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.accomplishments', null, 'removed', 'amend', null, ''); }
  function setAccomplishmentField(tree, expId, resultId, accId, field, value) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r || !Array.isArray(r.accomplishments)) return; const a = r.accomplishments.find((x) => x.id === accId); if (!a) return; a[field] = value; markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.accomplishments', null, 'edited', 'amend', null, ''); }
  function collectAccomplishments(tree) { const out = []; for (const exp of Object.values((tree && tree.experiments) || {})) { for (const r of exp.possible_results || []) { for (const a of (r.accomplishments || [])) { out.push({ exp_id: exp.id, exp_code: exp.code || exp.id, result_id: r.id, result_label: r.label || '', label: a.label || '', type: a.type || 'stage_gate', realized: isResultObserved(exp, r.id) }); } } } return out; }

  /* ---- schema normalisation + structured criteria / key reads ---- */
  function normalizeTree(tree) {
    if (!tree || typeof tree !== 'object') return tree;
    for (const exp of Object.values(tree.experiments || {})) {
      if (!exp || typeof exp !== 'object') continue;
      if (typeof exp.toggle !== 'string') exp.toggle = '';
      if (!Array.isArray(exp.key_reads)) exp.key_reads = [];
      for (const k of exp.key_reads) { if (typeof k.unit !== 'string') k.unit = ''; if (k.critical_value == null) k.critical_value = ''; if (k.critical_value_hi == null) k.critical_value_hi = ''; if (!k.direction) k.direction = '>='; }
      if (exp.repeat_of === undefined) exp.repeat_of = null;
      if (!exp.overrides || typeof exp.overrides !== 'object') exp.overrides = {};
      for (const r of exp.possible_results || []) {
        if (!Array.isArray(r.accomplishments)) r.accomplishments = [];
        if (Array.isArray(r.criteria)) continue;
        const s = (r.criteria == null ? '' : String(r.criteria)).trim();
        r.criteria = s ? [{ key_read_id: null, op: '=', value: s }] : [];
      }
    }
    return tree;
  }
  function markOverride(exp, field) { if (exp && exp.repeat_of) { (exp.overrides || (exp.overrides = {}))[field] = true; } }
  const OPS = [{ value: '<', label: '<' }, { value: '<=', label: '≤' }, { value: '=', label: '=' }, { value: '>=', label: '≥' }, { value: '>', label: '>' }];
  function opLabel(op) { const o = OPS.find((x) => x.value === op); return o ? o.label : (op || ''); }
  const DIRS = [{ value: '<=', label: '≤' }, { value: '<', label: '<' }, { value: '=', label: '=' }, { value: '>', label: '>' }, { value: '>=', label: '≥' }, { value: 'range', label: 'between' }];
  function critText(k) {
    if (!k) return ''; const u = k.unit ? (' ' + k.unit) : '';
    const cv = (k.critical_value === '' || k.critical_value == null) ? '?' : k.critical_value;
    if ((k.direction || '') === 'range') { const hi = (k.critical_value_hi === '' || k.critical_value_hi == null) ? '?' : k.critical_value_hi; return cv + ' – ' + hi + u; }
    return opLabel(k.direction) + ' ' + cv + u;
  }
  function criteriaText(res, keyReads) {
    const arr = Array.isArray(res.criteria) ? res.criteria : [];
    const krs = keyReads || [];
    return arr.map((c) => {
      const k = krs.find((x) => x.id === c.key_read_id);
      const name = k ? (k.name || k.id) : (c.key_read_id ? c.key_read_id : '(read?)');
      const unit = k && k.unit ? (' ' + k.unit) : '';
      if (typeof c.status === 'string') return (name + (c.status === 'hit' ? ' ✓' : ' ✗') + (k ? (' (' + critText(k) + ')') : '')).trim();
      return (name + ' ' + opLabel(c.op) + ' ' + (c.value == null ? '' : c.value) + unit).trim();
    }).filter(Boolean).join('  ·  ');
  }
  function newKeyReadId(tree, expId) { const stem = String(expId || '').replace(/^exp_/, '') || 'x'; const exp = (tree.experiments || {})[expId]; const all = new Set(((exp && exp.key_reads) || []).map((k) => k.id)); let i = 1, id; do { id = 'kr_' + stem + '_' + (i++); } while (all.has(id)); return id; }
  function addKeyRead(tree, expId) { const exp = tree.experiments[expId]; if (!exp) return null; const id = newKeyReadId(tree, expId); (exp.key_reads || (exp.key_reads = [])).push({ id, name: '', unit: '', critical_value: '', direction: '>=' }); markOverride(exp, 'key_reads'); return id; }
  function removeKeyRead(tree, expId, krId) { const exp = tree.experiments[expId]; if (!exp) return; exp.key_reads = (exp.key_reads || []).filter((k) => k.id !== krId); for (const r of exp.possible_results || []) for (const c of (Array.isArray(r.criteria) ? r.criteria : [])) if (c.key_read_id === krId) c.key_read_id = null; markOverride(exp, 'key_reads'); }
  function setKeyReadField(tree, expId, krId, field, value) { const exp = tree.experiments[expId]; if (!exp) return; const k = (exp.key_reads || []).find((x) => x.id === krId); if (k) k[field] = value; markOverride(exp, 'key_reads'); }
  function addCriterion(tree, expId, resultId) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return; if (!Array.isArray(r.criteria)) r.criteria = []; r.criteria.push({ key_read_id: null, op: '>', value: '' }); markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.criteria', null, 'added', 'amend', null, ''); }
  function removeCriterion(tree, expId, resultId, index) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r || !Array.isArray(r.criteria)) return; r.criteria.splice(index, 1); markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.criteria', null, 'removed', 'amend', null, ''); }
  function setCriterionField(tree, expId, resultId, index, field, value) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r || !Array.isArray(r.criteria) || !r.criteria[index]) return; const before = r.criteria[index][field]; r.criteria[index][field] = value; markOverride(exp, 'possible_results'); if (exp.status === 'complete' && before !== value) pushAudit(exp, 'possible_results.' + resultId + '.criteria', before, value, 'amend', null, ''); }
  function setKeyReadStatus(tree, expId, resultId, krId, status) { const exp = tree.experiments[expId]; if (!exp) return; const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return; if (!Array.isArray(r.criteria)) r.criteria = []; const idx = r.criteria.findIndex((c) => c.key_read_id === krId && typeof c.status === 'string'); if (!status) { if (idx >= 0) r.criteria.splice(idx, 1); } else if (idx >= 0) { r.criteria[idx].status = status; } else { r.criteria.push({ key_read_id: krId, status }); } markOverride(exp, 'possible_results'); if (exp.status === 'complete') pushAudit(exp, 'possible_results.' + resultId + '.criteria', null, 'set:' + (status || 'clear'), 'amend', null, ''); }

  /* validation rules 1-13 (same rules and levels as today; messages fall back to the
     id/label when a code or label is missing instead of printing "undefined") */
  function validateTree(tree) {
    const issues = [];
    const err = (rule, message, ref) => issues.push({ level: 'error', rule, message, ref });
    const warn = (rule, message, ref) => issues.push({ level: 'warning', rule, message, ref });
    const experiments = tree.experiments || {};
    const ids = new Set(Object.keys(experiments));
    const edges = enumerateEdges(tree);
    const termTypes = new Set(Object.keys(tree.terminal_types || {}));
    const roots = findRoots(tree, edges).roots;
    if (roots.length === 0 && ids.size > 0) err(1, 'No root: every experiment is referenced as a next step (cycle or no entry point).');
    else if (roots.length > 1) err(1, `Multiple roots: ${roots.join(', ')}. A tree has exactly one entry point.`);
    const dupes = resolveParents(tree, edges).dupes;
    for (const d of dupes) err(2, `${d} is reached from more than one result — not a tree.`, d);
    for (const e of edges) if (!ids.has(e.to)) err(5, `Edge from ${e.from} (${e.via}) points to missing experiment ${e.to}.`, e.from);
    const kids = childrenByParent(edges); const color = {};
    const dfs = (n) => { color[n] = 1; for (const e of kids[n] || []) { if (!ids.has(e.to)) continue; if (color[e.to] === 1) { err(3, `Cycle detected through ${e.to}.`, e.to); continue; } if (!color[e.to]) dfs(e.to); } color[n] = 2; };
    for (const id of ids) if (!color[id]) dfs(id);
    for (const [eid, exp] of Object.entries(experiments)) {
      const code = exp.code || eid;
      for (const r of exp.possible_results || []) {
        const rl = r.label || r.id;
        const nexts = r.next_experiment_ids || []; const hasNext = nexts.length > 0; const hasTerm = !!r.terminal;
        if (nexts.length > 1) err(4, `${code} result "${rl}" has ${nexts.length} next experiments (max 1).`, eid);
        if (hasNext && hasTerm) err(6, `${code} result "${rl}" has both a next experiment and a terminal.`, eid);
        if (!hasNext && !hasTerm) warn(6, `${code} result "${rl}" is dangling — no next step or terminal.`, eid);
        if (hasTerm && !termTypes.has(r.terminal.type)) err(7, `${code} result "${rl}" uses unknown terminal type "${r.terminal.type}".`, eid);
        for (const c of (Array.isArray(r.criteria) ? r.criteria : [])) {
          const kr = (exp.key_reads || []).find((k) => k.id === c.key_read_id);
          if (!c.key_read_id || !kr) warn(11, `${code} result "${rl}" has a criterion with no key read selected.`, eid);
          else if (typeof c.status === 'string' && (kr.critical_value === '' || kr.critical_value == null)) warn(12, `${code} result "${rl}" marks "${kr.name || kr.id}" ${c.status}, but that key read has no critical value to test against.`, eid);
          else if (typeof c.status === 'string' && (kr.direction || '') === 'range' && (kr.critical_value_hi === '' || kr.critical_value_hi == null)) warn(12, `${code} result "${rl}" tests "${kr.name || kr.id}" against a range, but only the low bound is set.`, eid);
        }
        for (const a of (Array.isArray(r.accomplishments) ? r.accomplishments : [])) {
          if (!a.label || !String(a.label).trim()) warn(13, `${code} result "${rl}" has a stage-gate flag with no label.`, eid);
        }
      }
      const ao = exp.actual_outcome;
      if (ao) {
        if (isSentinel(ao.result_id)) {
          const sNext = (ao.next_experiment_ids || []).length > 0;
          if ((ao.next_experiment_ids || []).length > 1) err(4, `${code} ${ao.result_id} outcome has ${ao.next_experiment_ids.length} next experiments (max 1).`, eid);
          if (ao.terminal && sNext) err(6, `${code} ${ao.result_id} outcome has both a next experiment and a terminal.`, eid);
          if (ao.terminal && !termTypes.has(ao.terminal.type)) err(7, `${code} ${ao.result_id} outcome uses unknown terminal type "${ao.terminal.type}".`, eid);
          if (!sNext && !ao.terminal && !(ao.conclusion || '').trim()) warn(8, `${code} recorded "${ao.result_id}" with no conclusion, next step, or terminal.`, eid);
        } else {
          const match = (exp.possible_results || []).some((r) => r.id === ao.result_id);
          if (!match) err(8, `${code} actual outcome "${ao.result_id}" matches no defined result.`, eid);
        }
        if (exp.status === 'planned') warn(10, `${code} has a recorded outcome but status is "planned".`, eid);
      } else if (exp.status === 'complete') {
        warn(10, `${code} is complete but has no recorded outcome.`, eid);
      }
      for (const a of exp.audit_log || []) {
        const isConclusion = typeof a.field === 'string' && a.field.includes('conclusion');
        if (a.action === 'amend' && isConclusion && !(a.reason || '').trim()) warn(9, `${code} conclusion amendment on ${a.timestamp || '?'} has no reason.`, eid);
      }
    }
    return issues;
  }

  /* ---- sample + empty trees (sampleTree is used by the test suite only) ---- */
  function terminalTypes() { return { target_achieved: { label: 'Target achieved', kind: 'success' }, conduct_fmea: { label: 'Conduct FMEA', kind: 'pause' }, halt: { label: 'Halt', kind: 'stop' } }; }
  function sampleTree() {
    return {
      schema_version: SCHEMA_VERSION, tree_id: 'tree_mea_opt_2026', title: 'MEA optimization plan', root_experiment_id: 'exp_001',
      terminal_types: terminalTypes(),
      metadata: { created_date: '2026-03-01', modified_date: '2026-05-02' },
      experiments: {
        exp_001: { id: 'exp_001', code: 'EXP-1', name: 'Baseline MEA characterization', hypothesis: 'Current MEA achieves >= 0.6 V at 1 A/cm2 under H2/Air, standard conditions.', toggle: 'Baseline conditions (control — nothing varied)', hypothesis_verdict: 'confirmed', test: 'Polarization sweep OCV to 1.5 A/cm2, three replicate cells.', status: 'complete', owner: 'AK', planned_date: '2026-03-10', completed_date: '2026-03-14', notes: 'Cell 2 excluded for membrane crossover.', key_reads: [{ id: 'kr_001_v', name: 'Cell voltage @ 1 A/cm²', unit: 'V', critical_value: '0.6', direction: '>=' }, { id: 'kr_001_hfr', name: 'HFR', unit: 'Ω·cm²', critical_value: '0.1', direction: '<=' }], possible_results: [
          { id: 'res_001a', label: 'Meets baseline', criteria: [{ key_read_id: 'kr_001_v', status: 'hit' }], accomplishments: [{ id: 'acc_1', type: 'stage_gate', label: 'SG-1: Baseline established', gate_id: null, note: null }], conclusion: 'Baseline confirmed, proceed to optimization.', next_experiment_ids: ['exp_002a'], terminal: null },
          { id: 'res_001b', label: 'Below baseline', criteria: [{ key_read_id: 'kr_001_v', status: 'miss' }, { key_read_id: 'kr_001_v', op: '>', value: '0.4' }], conclusion: 'Investigate degradation pathways.', next_experiment_ids: ['exp_002b'], terminal: null },
          { id: 'res_001c', label: 'Severely degraded', criteria: [{ key_read_id: 'kr_001_v', op: '<', value: '0.4' }], conclusion: 'Halt and reassess approach.', next_experiment_ids: [], terminal: { type: 'halt', label: 'Halt', note: null } }
        ], actual_outcome: { result_id: 'res_001a', recorded_date: '2026-03-14', recorded_by: 'AK', note: null, conclusion: null, next_experiment_ids: [], terminal: null }, audit_log: [] },
        exp_002a: { id: 'exp_002a', code: 'EXP-2A', name: 'Catalyst loading optimization', hypothesis: 'Reducing Pt loading 20% holds performance within 10 mV.', toggle: 'Cathode Pt loading (mg/cm²)', hypothesis_verdict: null, test: 'Polarization + EIS across a loading sweep.', status: 'in_progress', owner: 'RM', planned_date: '2026-04-01', completed_date: null, notes: '', key_reads: [{ id: 'kr_002a_dv', name: 'ΔV vs baseline @ 1 A/cm²', unit: 'mV', critical_value: '10', direction: '<=' }, { id: 'kr_002a_v', name: 'Cell voltage @ 1 A/cm²', unit: 'V', critical_value: '0.65', direction: '>=' }, { id: 'kr_002a_hfr', name: 'HFR', unit: 'Ω·cm²', critical_value: '0.1', direction: '<=' }], possible_results: [
          { id: 'res_002a_a', label: 'Performance held', criteria: [{ key_read_id: 'kr_002a_dv', status: 'hit' }], accomplishments: [{ id: 'acc_1', type: 'stage_gate', label: 'SG-2: Catalyst loading validated', gate_id: null, note: null }], conclusion: 'Loading reduction viable; verify durability.', next_experiment_ids: ['exp_003'], terminal: null },
          { id: 'res_002a_final', label: 'Meets all targets', criteria: [{ key_read_id: 'kr_002a_v', status: 'hit' }, { key_read_id: 'kr_002a_hfr', status: 'hit' }], conclusion: 'Optimization complete.', next_experiment_ids: [], terminal: { type: 'target_achieved', label: 'Target achieved', note: null } }
        ], actual_outcome: null, audit_log: [] },
        exp_002b: { id: 'exp_002b', code: 'EXP-2B', name: 'Degradation diagnosis', hypothesis: 'Loss is dominated by membrane thinning.', toggle: 'Failure mode (observed, not varied)', hypothesis_verdict: null, test: 'Post-mortem SEM + fluoride emission rate.', status: 'planned', owner: 'RM', planned_date: null, completed_date: null, notes: '', key_reads: [{ id: 'kr_002b_fer', name: 'Fluoride emission rate', unit: 'µg/cm²/h', critical_value: '5', direction: '<=' }], possible_results: [
          { id: 'res_002b_a', label: 'Membrane-dominated', criteria: [{ key_read_id: 'kr_002b_fer', status: 'miss' }], conclusion: 'Pursue reinforced membrane.', next_experiment_ids: [], terminal: { type: 'conduct_fmea', label: 'Conduct FMEA', note: null } }
        ], actual_outcome: null, audit_log: [] },
        exp_003: { id: 'exp_003', code: 'EXP-3', name: 'Durability baseline', hypothesis: 'Optimized MEA survives 500 h with < 10% loss.', toggle: 'AST cycling duration (h)', hypothesis_verdict: null, test: 'AST cycling, 500 h.', status: 'planned', owner: 'AK', planned_date: null, completed_date: null, notes: '', key_reads: [{ id: 'kr_003_loss', name: 'Performance loss @ 500 h', unit: '%', critical_value: '10', direction: '<' }], possible_results: [
          { id: 'res_003_a', label: 'Survives', criteria: [{ key_read_id: 'kr_003_loss', status: 'hit' }], conclusion: 'Durability target met.', next_experiment_ids: [], terminal: { type: 'target_achieved', label: 'Target achieved', note: null } }
        ], actual_outcome: null, audit_log: [] }
      }
    };
  }
  /* blank tree; the id is deterministic per objective so an untouched virtual tree renders the same twice */
  function emptyTree(seed) {
    return {
      schema_version: SCHEMA_VERSION,
      tree_id: 'tree_' + (seed ? String(seed).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(-10) : Math.random().toString(36).slice(2, 8)),
      title: 'Untitled logic tree',
      root_experiment_id: null,
      terminal_types: terminalTypes(),
      metadata: { created_date: todayISO(), modified_date: todayISO() },
      experiments: {}
    };
  }

  /* ---- current step and the focused subgraph (L7879-L7908) ---- */
  function lastAuditTs(exp) { const a = (exp && exp.audit_log) || []; let m = ''; for (let i = 0; i < a.length; i++) { if (a[i].timestamp && a[i].timestamp > m) m = a[i].timestamp; } return m; }
  function currentExperiments(tree, reach) {
    const exps = (tree && tree.experiments) || {}; reach = reach || {};
    const ids = Object.keys(exps);
    const active = ids.filter((id) => (reach[id] || 'pending') === 'active');
    const inProg = active.filter((id) => (exps[id].status || '') === 'in_progress');
    if (inProg.length) return inProg.sort((a, b) => lastAuditTs(exps[b]).localeCompare(lastAuditTs(exps[a])));
    const upNext = active.filter((id) => !exps[id].actual_outcome);
    if (!upNext.length) return [];
    upNext.sort((a, b) => { const ta = lastAuditTs(exps[a]) || '~', tb = lastAuditTs(exps[b]) || '~'; if (ta !== tb) return ta.localeCompare(tb); return ids.indexOf(a) - ids.indexOf(b); });
    return [upNext[0]];
  }
  function focusedSubgraph(tree, expIds) {
    const exps = (tree && tree.experiments) || {}, focus = {}; (expIds || []).forEach((id) => { if (exps[id]) focus[id] = 1; });
    const nextExps = {};
    Object.keys(focus).forEach((eid) => {
      const e = exps[eid];
      (e.possible_results || []).forEach((r) => { (r.next_experiment_ids || []).forEach((nx) => { if (exps[nx] && !focus[nx]) nextExps[nx] = 1; }); });
      const ao = e.actual_outcome; if (ao && ao.next_experiment_ids) ao.next_experiment_ids.forEach((nx) => { if (exps[nx] && !focus[nx]) nextExps[nx] = 1; });
    });
    const focusIds = Object.keys(focus), nextIds = Object.keys(nextExps), seen = {}, allIds = [];
    focusIds.concat(nextIds).forEach((id) => { if (!seen[id]) { seen[id] = 1; allIds.push(id); } });
    return { focusIds, nextIds, allIds };
  }
  function buildFocusedTree(tree, expIds) {
    const sub = focusedSubgraph(tree, expIds), exps = {};
    sub.focusIds.forEach((id) => { if (tree.experiments[id]) exps[id] = tree.experiments[id]; });
    sub.nextIds.forEach((id) => { if (!exps[id]) { const e = tree.experiments[id]; exps[id] = Object.assign({}, e, { possible_results: [], actual_outcome: null }); } });
    const out = Object.assign({}, tree); out.experiments = exps; return out;
  }

  /* ---- waterfall model (L7604-L7671); day numbers are UTC days since 1970 ---- */
  function buildWaterfallModel(tree, today, opts) {
    opts = opts || {};
    const GAP = opts.gap != null ? opts.gap : 7;
    const DUR = opts.dur != null ? opts.dur : 21;
    const exps = (tree && tree.experiments) || {};
    const ids = Object.keys(exps);
    function parseDay(s) { if (!s || typeof s !== 'string') return null; const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000; }
    let todayDay = parseDay(today); if (todayDay == null) todayDay = Math.floor(NOWF() / 86400000);
    const edges = [], terminals = [], indeg = {}, kids = {}, parents = {};
    ids.forEach((id) => { indeg[id] = 0; kids[id] = []; parents[id] = []; });
    ids.forEach((id) => { (exps[id].possible_results || []).forEach((r) => {
      (r.next_experiment_ids || []).forEach((nid) => { if (exps[nid]) { edges.push({ from: id, to: nid, label: r.label || '' }); kids[id].push(nid); indeg[nid]++; parents[nid].push(id); } });
      if (r.terminal) { terminals.push({ from: id, label: (r.terminal.label || 'Halt'), type: r.terminal.type || 'halt', result: r.label || '' }); }
    }); });
    const indeg2 = {}; ids.forEach((id) => { indeg2[id] = indeg[id]; });
    const q = ids.filter((id) => indeg2[id] === 0).sort(), topo = []; let qi = 0;
    while (qi < q.length) { const id = q[qi++]; topo.push(id); kids[id].slice().sort().forEach((c) => { if (--indeg2[c] === 0) q.push(c); }); }
    ids.forEach((id) => { if (topo.indexOf(id) < 0) topo.push(id); });
    const depth = {}; topo.forEach((id) => { depth[id] = 0; });
    topo.forEach((id) => { kids[id].forEach((c) => { if (depth[c] < depth[id] + 1) depth[c] = depth[id] + 1; }); });
    const seq = {}, seen = {}; let sidx = 0;
    function visit(id) { if (seen[id]) return; seen[id] = true; seq[id] = sidx++; kids[id].forEach(visit); }
    ids.forEach((id) => { if (indeg[id] === 0) visit(id); });
    ids.forEach((id) => { if (!seen[id]) visit(id); });
    const sched = {};
    topo.forEach((id) => {
      const e = exps[id], st = e.status || 'planned';
      const pd = parseDay(e.planned_date), cd = parseDay(e.completed_date);
      let start, end, projected = false;
      if (pd != null) { start = pd; }
      else { let pend = null; parents[id].forEach((p) => { if (sched[p] && (pend == null || sched[p].endDay > pend)) pend = sched[p].endDay; }); start = (pend != null) ? pend + GAP : todayDay; projected = true; }
      if (cd != null) { end = cd; }
      else if (st === 'in_progress') { end = Math.max(todayDay, start + 1); if (pd == null) projected = true; }
      else { end = start + DUR; if (pd == null) projected = true; }
      if (end < start) end = start + 1;
      sched[id] = { startDay: start, endDay: end, projected: projected };
    });
    const inLabel = {}; edges.forEach((e) => { if (!(e.to in inLabel)) inLabel[e.to] = e.label || ''; });
    const expOrder = ids.slice().sort((a, b) => { if (depth[a] !== depth[b]) return depth[a] - depth[b]; if (seq[a] !== seq[b]) return seq[a] - seq[b]; return a < b ? -1 : (a > b ? 1 : 0); });
    function expNode(id) { const e = exps[id]; return { id: id, kind: 'experiment', code: e.code || id, name: e.name || '', status: e.status || 'planned', startDay: sched[id].startDay, endDay: sched[id].endDay, projected: sched[id].projected, depth: depth[id], leadIn: (id in inLabel) ? inLabel[id] : null }; }
    function termNode(tm, gi) { const pe = sched[tm.from] ? sched[tm.from].endDay : todayDay; return { id: '__term_' + tm.from + '_' + gi, kind: 'terminal', from: tm.from, label: tm.label || 'Halt', type: tm.type, result: tm.result, startDay: pe, endDay: pe, projected: sched[tm.from] ? sched[tm.from].projected : false, depth: (depth[tm.from] || 0) + 1 }; }
    const rows = [];
    expOrder.forEach((id) => { rows.push(expNode(id)); terminals.forEach((tm, gi) => { if (tm.from === id) rows.push(termNode(tm, gi)); }); });
    terminals.forEach((tm, gi) => { if (!exps[tm.from]) rows.push(termNode(tm, gi)); });
    rows.forEach((n, i) => { n.row = i; });
    let minDay = null, maxDay = null;
    rows.forEach((r) => { if (r.kind !== 'experiment') return; if (minDay == null || r.startDay < minDay) minDay = r.startDay; if (maxDay == null || r.endDay > maxDay) maxDay = r.endDay; });
    if (minDay == null) { minDay = todayDay; maxDay = todayDay + DUR; }
    if (todayDay < minDay) minDay = todayDay; if (todayDay > maxDay) maxDay = todayDay;
    return { rows: rows, edges: edges, domain: { minDay: minDay, maxDay: maxDay }, todayDay: todayDay };
  }
  function wfFitLabel(len, barW, opts) {
    opts = opts || {};
    const maxF = opts.maxF || 12, minF = opts.minF || 8, pad = opts.pad != null ? opts.pad : 9, cw = opts.cw || 0.6;
    const avail = Math.max(0, barW - 2 * pad);
    const fitF = len ? avail / (len * cw) : maxF;
    const Fs = Math.min(maxF, fitF);
    return { inside: Fs >= minF, fontSize: Math.max(minF, Math.min(maxF, Math.round(Fs * 10) / 10)) };
  }
  function wfLabelLayout(len, dateW, maxExtW, opts) {
    opts = opts || {};
    const MIN = opts.minF || 8, BASE = opts.maxF || 12, CW = opts.cw || 0.6, PAD = opts.pad != null ? opts.pad : 8;
    const fit = wfFitLabel(len, dateW, { minF: MIN, maxF: BASE, cw: CW, pad: PAD });
    if (fit.inside) return { mode: 'inside', fontSize: fit.fontSize, labelW: dateW };
    const needW = Math.round(len * MIN * CW + 2 * PAD);
    if (needW <= maxExtW) return { mode: 'extend', fontSize: MIN, labelW: Math.max(dateW, needW) };
    return { mode: 'outside', fontSize: BASE, labelW: dateW };
  }

  /* ---- the host matcher (current step + recorder, L1538-L1554) ---- */
  function etbApplyOp(op, a, b, hi) {
    if (b === '' || b == null) return false; a = Number(a); b = Number(b); if (isNaN(a) || isNaN(b)) return false;
    if (op === 'range') { if (hi === '' || hi == null) return false; const h = Number(hi); if (isNaN(h)) return false; const lo = Math.min(b, h), up = Math.max(b, h); return a >= lo && a <= up; }
    switch (op) { case '<': return a < b; case '<=': return a <= b; case '>': return a > b; case '>=': return a >= b; case '=': return Math.abs(a - b) < 1e-9; case '!=': return Math.abs(a - b) >= 1e-9; default: return false; }
  }
  function etbEvalCriterion(crit, keyRead, measured) {
    if (measured == null || measured === '' || isNaN(Number(measured))) return 'pending';
    if (crit && typeof crit.status === 'string') {
      if (!keyRead || keyRead.critical_value === '' || keyRead.critical_value == null) return 'pending';
      if ((keyRead.direction || '') === 'range' && (keyRead.critical_value_hi === '' || keyRead.critical_value_hi == null)) return 'pending';
      const pc = etbApplyOp(keyRead.direction || '>=', measured, keyRead.critical_value, keyRead.critical_value_hi); return (pc === (crit.status === 'hit')) ? 'pass' : 'fail';
    }
    if (crit.value === '' || crit.value == null) return 'pending';
    return etbApplyOp(crit.op || '>', measured, crit.value) ? 'pass' : 'fail';
  }
  function etbMatchResults(exp, readings) {
    readings = readings || {}; const krById = {}; (exp.key_reads || []).forEach((k) => { krById[k.id] = k; });
    const states = {}, matched = [], provisional = [], missingBy = {}; let anyPending = false;
    (exp.possible_results || []).forEach((r) => {
      const crits = Array.isArray(r.criteria) ? r.criteria : []; if (!crits.length) { states[r.id] = 'no-criteria'; return; }
      let f = false, p = false, okN = 0; const pendKrs = [];
      crits.forEach((c) => { const meas = Object.prototype.hasOwnProperty.call(readings, c.key_read_id) ? readings[c.key_read_id] : null; const st = etbEvalCriterion(c, krById[c.key_read_id], meas); if (st === 'fail') f = true; else if (st === 'pending') { p = true; if (pendKrs.indexOf(c.key_read_id) < 0) pendKrs.push(c.key_read_id); } else okN++; });
      if (f) states[r.id] = 'fail';
      else if (p) { anyPending = true; if (okN > 0) { states[r.id] = 'provisional'; provisional.push(r.id); missingBy[r.id] = pendKrs; } else { states[r.id] = 'pending'; missingBy[r.id] = pendKrs; } }
      else { states[r.id] = 'pass'; matched.push(r.id); }
    });
    return { matched, provisional, missingBy, states, complete: !anyPending };
  }
  const etbCritText = critText;
  /* statistical values in compact notation (today's __erFmt) */
  function fmt(v) { if (v == null) return '—'; const n = Number(v); if (!isFinite(n)) return '—'; const a = Math.abs(n); const s = (a !== 0 && (a < 0.001 || a >= 100000)) ? n.toExponential(2) : n.toFixed(a < 1 ? 4 : 3); return String(parseFloat(s)); }
  const STAT_SHORT = { average: 'average', median: 'median', stddev: 'std dev', cv: 'CV', range: 'range', max: 'max', min: 'min' };

  /* ---- the 91 in-browser tests (verbatim, L7490-L7589) ---- */
  const TESTS = [];
  function test(name, fn) { TESTS.push({ name, fn }); }
  function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
  function assertEq(a, b, m) { if (a !== b) throw new Error(`${m || ''} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }
  function hasIssue(issues, rule, level) { return issues.some((i) => i.rule === rule && (!level || i.level === level)); }
  test('edges: results + sentinel nexts enumerated', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome = { result_id: 'other', recorded_date: 'x', recorded_by: 'y', note: 'n', conclusion: 'c', next_experiment_ids: ['exp_002a'], terminal: null }; assert(enumerateEdges(t).some((x) => x.viaKind === 'sentinel' && x.to === 'exp_002a'), 'sentinel edge missing'); });
  test('root: exactly one for sample', () => { assertEq(findRoots(sampleTree()).root, 'exp_001'); });
  test('root: none when all referenced', () => { const t = sampleTree(); t.experiments.exp_003.possible_results[0] = { id: 'r', label: 'l', criteria: '', conclusion: '', next_experiment_ids: ['exp_001'], terminal: null }; assertEq(findRoots(t).root, null); });
  test('parents: resolved with originating result id', () => { const p = resolveParents(sampleTree()).parent; assertEq(p.exp_002a.experiment_id, 'exp_001'); assertEq(p.exp_002a.result_id, 'res_001a'); assertEq(p.exp_001, null); });
  test('reachability: selected active, sibling not_pursued, deeper pending', () => { const r = computeReachability(sampleTree()); assertEq(r.exp_001, 'active'); assertEq(r.exp_002a, 'active'); assertEq(r.exp_002b, 'not_pursued'); assertEq(r.exp_003, 'pending'); });
  test('reachability: subtree of not_pursued stays not_pursued', () => { const t = sampleTree(); t.experiments.exp_002b.possible_results[0] = { id: 'rb', label: 'lb', criteria: '', conclusion: '', next_experiment_ids: ['exp_xx'], terminal: null }; t.experiments.exp_xx = { id: 'exp_xx', code: 'EXP-XX', name: 'x', hypothesis: '', test: '', status: 'planned', possible_results: [], actual_outcome: null, audit_log: [] }; const r = computeReachability(t); assertEq(r.exp_002b, 'not_pursued'); assertEq(r.exp_xx, 'not_pursued'); });
  test('reachability: sentinel next active, planned results not_pursued', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome = { result_id: 'inconclusive', recorded_date: 'x', recorded_by: 'y', note: 'n', conclusion: 'redo', next_experiment_ids: ['exp_003'], terminal: null }; const r = computeReachability(t); assertEq(r.exp_003, 'active'); assertEq(r.exp_002a, 'not_pursued'); assertEq(r.exp_002b, 'not_pursued'); });
  test('traversedPath: follows selected result, stops at pending', () => { const p = traversedPath(sampleTree()); assertEq(p.length, 2); assertEq(p[0].experimentId, 'exp_001'); assertEq(p[0].resultLabel, 'Meets baseline'); assertEq(p[1].experimentId, 'exp_002a'); assert(p[1].pending === true, 'exp_002a should be pending tail'); });
  test('traversedPath: stops at terminal', () => { const t = sampleTree(); t.experiments.exp_002a.actual_outcome = { result_id: 'res_002a_final', recorded_date: 'x', recorded_by: 'y', note: null, conclusion: null, next_experiment_ids: [], terminal: null }; t.experiments.exp_002a.status = 'complete'; const tr = terminalReached(t); assert(tr.reached === true, 'terminal should be reached'); assertEq(tr.type, 'target_achieved'); assertEq(tr.atExperimentId, 'exp_002a'); });
  test('resolveOutcome: real result reads conclusion from result', () => { const o = resolveOutcome(sampleTree().experiments.exp_001); assertEq(o.kind, 'result'); assertEq(o.conclusion, 'Baseline confirmed, proceed to optimization.'); assertEq(o.nextId, 'exp_002a'); });
  test('validate: clean sample has no errors', () => { assert(!validateTree(sampleTree()).some((i) => i.level === 'error')); });
  test('validate rule 1: multiple roots', () => { const t = sampleTree(); t.experiments.exp_solo = { id: 'exp_solo', code: 'X', name: 'x', hypothesis: '', test: '', status: 'planned', possible_results: [], actual_outcome: null, audit_log: [] }; assert(hasIssue(validateTree(t), 1, 'error')); });
  test('validate rule 2: two parents', () => { const t = sampleTree(); t.experiments.exp_002b.possible_results[0] = { id: 'rb', label: 'lb', criteria: '', conclusion: '', next_experiment_ids: ['exp_003'], terminal: null }; assert(hasIssue(validateTree(t), 2, 'error')); });
  test('validate rule 3: cycle', () => { const t = sampleTree(); t.experiments.exp_003.possible_results[0] = { id: 'rc', label: 'lc', criteria: '', conclusion: '', next_experiment_ids: ['exp_002a'], terminal: null }; assert(hasIssue(validateTree(t), 3, 'error')); });
  test('validate rule 4: multiple next', () => { const t = sampleTree(); t.experiments.exp_002a.possible_results[0].next_experiment_ids = ['exp_003', 'exp_002b']; assert(hasIssue(validateTree(t), 4, 'error')); });
  test('validate rule 5: broken reference', () => { const t = sampleTree(); t.experiments.exp_001.possible_results[0].next_experiment_ids = ['nope']; assert(hasIssue(validateTree(t), 5, 'error')); });
  test('validate rule 6: both next and terminal', () => { const t = sampleTree(); t.experiments.exp_001.possible_results[0].terminal = { type: 'halt', label: 'Halt' }; assert(hasIssue(validateTree(t), 6, 'error')); });
  test('validate rule 6: dangling warns', () => { const t = sampleTree(); t.experiments.exp_002a.possible_results[0].next_experiment_ids = []; assert(hasIssue(validateTree(t), 6, 'warning')); });
  test('validate rule 7: unknown terminal type', () => { const t = sampleTree(); t.experiments.exp_001.possible_results[2].terminal = { type: 'explode', label: '?' }; assert(hasIssue(validateTree(t), 7, 'error')); });
  test('validate rule 8: outcome matches no result', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome.result_id = 'res_nope'; assert(hasIssue(validateTree(t), 8, 'error')); });
  test('validate rule 8: sentinel with empty path warns', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome = { result_id: 'other', recorded_date: 'x', recorded_by: 'y', note: '', conclusion: '', next_experiment_ids: [], terminal: null }; assert(hasIssue(validateTree(t), 8, 'warning')); });
  test('validate rule 9: conclusion amend without reason warns', () => { const t = sampleTree(); t.experiments.exp_001.audit_log = [{ timestamp: 't', user: 'u', field: 'possible_results.res_001a.conclusion', action: 'amend', from: 'a', to: 'b', reason: '' }]; assert(hasIssue(validateTree(t), 9, 'warning')); });
  test('validate rule 10: complete without outcome warns', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome = null; assert(hasIssue(validateTree(t), 10, 'warning')); });
  test('validate rule 10: outcome but planned warns', () => { const t = sampleTree(); t.experiments.exp_002b.actual_outcome = { result_id: 'res_002b_a', recorded_date: 'x', recorded_by: 'y', note: null, conclusion: null, next_experiment_ids: [], terminal: null }; assert(hasIssue(validateTree(t), 10, 'warning')); });
  test('graph: node and edge counts for sample', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); assertEq(g.nodes.length, 8, 'nodes'); assertEq(g.edges.length, 7, 'edges'); });
  test('graph: a terminal node per terminal result', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); const terms = g.nodes.filter((n) => n.data.kind === 'terminal'); assertEq(terms.length, 4); assert(terms.some((n) => n.data.termType === 'conduct_fmea')); });
  test('graph: experiment-edge branchState matches target reach', () => { const t = sampleTree(); const reach = computeReachability(t); const g = buildGraphElements(t, reach); const e = g.edges.find((x) => x.data.target === 'exp_002a'); assertEq(e.data.branchState, 'active'); assertEq(e.data.branchState, reach.exp_002a); assertEq(g.edges.find((x) => x.data.target === 'exp_002b').data.branchState, 'not_pursued'); });
  test('graph: observed flag on selected result edge', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); assert(g.edges.find((x) => x.data.target === 'exp_002a').data.observed === true); assert(g.edges.find((x) => x.data.target === 'exp_002b').data.observed === false); });
  test('graph: deeper edge is pending', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); assertEq(g.edges.find((x) => x.data.target === 'exp_003').data.branchState, 'pending'); });
  test('graph: sentinel edge active when parent active', () => { const t = sampleTree(); t.experiments.exp_001.actual_outcome = { result_id: 'other', recorded_date: 'x', recorded_by: 'y', note: 'n', conclusion: 'c', next_experiment_ids: ['exp_003'], terminal: null }; const g = buildGraphElements(t, computeReachability(t)); const e = g.edges.find((x) => x.data.viaKind === 'sentinel' && x.data.target === 'exp_003'); assert(e && e.data.branchState === 'active'); });
  test('render: labeled edge becomes a pill node + paired half-edges', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); const R = toRenderElements(g.nodes, g.edges); const pills = R.nodes.filter((n) => n.data.kind === 'edgelabel'); assert(pills.length > 0, 'has pills'); assertEq(R.edges.filter((e) => e.data.half === 'in').length, pills.length); assertEq(R.edges.filter((e) => e.data.half === 'out').length, pills.length); });
  test('render: out-half keeps target+branchState; in-half has no arrow', () => { const t = sampleTree(); const reach = computeReachability(t); const g = buildGraphElements(t, reach); const R = toRenderElements(g.nodes, g.edges); const out = R.edges.find((e) => e.data.half === 'out' && e.data.target === 'exp_002a'); assert(out, 'out half to exp_002a'); assertEq(out.data.branchState, 'active'); assert(R.edges.some((e) => e.data.half === 'in' && e.data.noArrow)); });
  test('render: all element ids unique after transform', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); const R = toRenderElements(g.nodes, g.edges); const ids = R.nodes.map((n) => n.data.id).concat(R.edges.map((e) => e.data.id)); assertEq(new Set(ids).size, ids.length); });
  test('render: labelless edge passes through whole (no pill)', () => { const R = toRenderElements([{ data: { id: 'a', kind: 'experiment', label: 'A' } }, { data: { id: 'b', kind: 'experiment', label: 'B' } }], [{ data: { id: 'e1', source: 'a', target: 'b', label: '', branchState: 'active', viaKind: 'result' } }]); assertEq(R.edges.length, 1); assertEq(R.edges[0].data.target, 'b'); assert(!R.nodes.some((n) => n.data.kind === 'edgelabel')); });
  test('mut: addExperiment makes a planned node with fresh id+code', () => { const t = sampleTree(); const id = addExperiment(t, {}); assert(t.experiments[id], 'exists'); assertEq(t.experiments[id].status, 'planned'); assert(id !== 'exp_001'); assertEq(t.experiments[id].code.indexOf('EXP-'), 0); });
  test('mut: newExperimentId increments past max', () => { assertEq(newExperimentId(sampleTree()), 'exp_004'); });
  test('mut: addResult appends blank result with unique id', () => { const t = sampleTree(); const before = t.experiments.exp_002a.possible_results.length; const id = addResult(t, 'exp_002a'); assertEq(t.experiments.exp_002a.possible_results.length, before + 1); assert(t.experiments.exp_002a.possible_results.some((r) => r.id === id)); });
  test('mut: removeResult clears observed outcome', () => { const t = sampleTree(); removeResult(t, 'exp_001', 'res_001a'); assertEq(t.experiments.exp_001.actual_outcome, null); assert(!t.experiments.exp_001.possible_results.some((r) => r.id === 'res_001a')); });
  test('mut: setResultLink terminal/next are mutually exclusive', () => { const t = sampleTree(); setResultLink(t, 'exp_001', 'res_001a', { kind: 'terminal', type: 'halt' }); assertEq(t.experiments.exp_001.possible_results[0].next_experiment_ids.length, 0); assertEq(t.experiments.exp_001.possible_results[0].terminal.type, 'halt'); setResultLink(t, 'exp_001', 'res_001a', { kind: 'next', expId: 'exp_002a' }); assertEq(t.experiments.exp_001.possible_results[0].terminal, null); assertEq(t.experiments.exp_001.possible_results[0].next_experiment_ids[0], 'exp_002a'); });
  test('mut: recordOutcome real result nulls inherited fields', () => { const t = sampleTree(); recordOutcome(t, 'exp_002a', { result_id: 'res_002a_a' }, { user: 'AK' }); const ao = t.experiments.exp_002a.actual_outcome; assertEq(ao.result_id, 'res_002a_a'); assertEq(ao.conclusion, null); assertEq(ao.next_experiment_ids.length, 0); assertEq(ao.terminal, null); });
  test('mut: recordOutcome sentinel keeps own conclusion/next', () => { const t = sampleTree(); recordOutcome(t, 'exp_002a', { result_id: 'other', conclusion: 'weird', next: 'exp_003', note: 'n' }, { user: 'AK' }); const ao = t.experiments.exp_002a.actual_outcome; assertEq(ao.result_id, 'other'); assertEq(ao.conclusion, 'weird'); assertEq(ao.next_experiment_ids[0], 'exp_003'); });
  test('mut: setResultField conclusion on complete logs audit with reason', () => { const t = sampleTree(); setResultField(t, 'exp_001', 'res_001a', 'conclusion', 'new', { user: 'AK', reason: 'reviewer note' }); const log = t.experiments.exp_001.audit_log; assertEq(log.length, 1); assert(log[0].field.indexOf('conclusion') >= 0); assertEq(log[0].reason, 'reviewer note'); });
  test('mut: setResultField conclusion on non-complete does not log', () => { const t = sampleTree(); setResultField(t, 'exp_002a', 'res_002a_a', 'conclusion', 'x', { user: 'AK' }); assertEq((t.experiments.exp_002a.audit_log || []).length, 0); });
  test('mut: setExperimentField verdict on complete logs audit', () => { const t = sampleTree(); setExperimentField(t, 'exp_001', 'hypothesis_verdict', 'refuted', { user: 'AK' }); assert((t.experiments.exp_001.audit_log || []).some((a) => a.field === 'hypothesis_verdict')); });
  test('mut: deleteExperiment removes node and inbound links', () => { const t = sampleTree(); deleteExperiment(t, 'exp_002a'); assert(!t.experiments.exp_002a); assert(!(t.experiments.exp_001.possible_results.find((r) => r.id === 'res_001a').next_experiment_ids || []).includes('exp_002a')); });
  test('workflow: build a small valid tree from scratch', () => { const t = { schema_version: '1.0', tree_id: 'x', title: 'x', root_experiment_id: null, terminal_types: { target_achieved: { label: 'Target achieved', kind: 'success' }, halt: { label: 'Halt', kind: 'stop' } }, metadata: {}, experiments: {} }; const a = addExperiment(t, { name: 'A' }); const kr = addKeyRead(t, a); setKeyReadField(t, a, kr, 'name', 'Voltage'); const r1 = addResult(t, a); addCriterion(t, a, r1); setCriterionField(t, a, r1, 0, 'key_read_id', kr); setCriterionField(t, a, r1, 0, 'op', '>'); setCriterionField(t, a, r1, 0, 'value', '0.6'); const b = addExperiment(t, { name: 'B' }); setResultLink(t, a, r1, { kind: 'next', expId: b }); const r2 = addResult(t, b); setResultLink(t, b, r2, { kind: 'terminal', type: 'target_achieved' }); recordOutcome(t, a, { result_id: r1 }, { user: 'AK' }); t.experiments[a].status = 'complete'; assert(!validateTree(t).some((i) => i.level === 'error'), 'clean'); assertEq(t.experiments[a].possible_results[0].criteria.length, 1); assertEq(t.experiments[a].possible_results[0].criteria[0].value, '0.6'); const reach = computeReachability(t); assertEq(reach[a], 'active'); assertEq(reach[b], 'active'); });
  test('norm: legacy string criteria migrates to one structured row', () => { const t = { experiments: { e1: { id: 'e1', possible_results: [{ id: 'r', criteria: 'V >= 0.6' }] } } }; normalizeTree(t); const c = t.experiments.e1.possible_results[0].criteria; assert(Array.isArray(c)); assertEq(c.length, 1); assertEq(c[0].value, 'V >= 0.6'); assertEq(c[0].key_read_id, null); assertEq(t.experiments.e1.toggle, ''); assert(Array.isArray(t.experiments.e1.key_reads)); });
  test('norm: array criteria untouched; empty string -> []', () => { const t = { experiments: { e1: { id: 'e1', possible_results: [{ id: 'r1', criteria: [{ key_read_id: 'k', op: '>', value: '1' }] }, { id: 'r2', criteria: '' }] } } }; normalizeTree(t); assertEq(t.experiments.e1.possible_results[0].criteria.length, 1); assertEq(t.experiments.e1.possible_results[1].criteria.length, 0); });
  test('keyread: add/set, and remove nulls referencing criteria', () => { const t = sampleTree(); const kr = addKeyRead(t, 'exp_003'); setKeyReadField(t, 'exp_003', kr, 'name', 'Mass'); assert(t.experiments.exp_003.key_reads.some((k) => k.id === kr && k.name === 'Mass')); removeKeyRead(t, 'exp_001', 'kr_001_v'); assert(!t.experiments.exp_001.key_reads.some((k) => k.id === 'kr_001_v')); assertEq(t.experiments.exp_001.possible_results.flatMap((r) => r.criteria).filter((c) => c.key_read_id === 'kr_001_v').length, 0); });
  test('criterion: add/set/remove', () => { const t = sampleTree(); addCriterion(t, 'exp_003', 'res_003_a'); const arr = t.experiments.exp_003.possible_results[0].criteria; const n = arr.length; assert(n >= 2); setCriterionField(t, 'exp_003', 'res_003_a', n - 1, 'value', '42'); assertEq(arr[n - 1].value, '42'); removeCriterion(t, 'exp_003', 'res_003_a', n - 1); assertEq(t.experiments.exp_003.possible_results[0].criteria.length, n - 1); });
  test('criterion: edit on complete experiment logs audit', () => { const t = sampleTree(); setCriterionField(t, 'exp_001', 'res_001a', 0, 'value', '0.7'); assert((t.experiments.exp_001.audit_log || []).some((a) => a.field.indexOf('criteria') >= 0)); });
  test('criteriaText: formats name/op/value/unit and joins multiples', () => { const t = sampleTree(); const exp = t.experiments.exp_001; const txt = criteriaText(exp.possible_results[1], exp.key_reads); assert(txt.indexOf('Cell voltage') >= 0 && txt.indexOf('✗') >= 0 && txt.indexOf('>') >= 0 && txt.indexOf('·') >= 0); });
  test('validate rule 11: criterion without a key read warns', () => { const t = sampleTree(); t.experiments.exp_003.possible_results[0].criteria = [{ key_read_id: null, op: '>', value: '1' }]; assert(hasIssue(validateTree(t), 11, 'warning')); });
  test('op: labels map <=/>= to glyphs and pass others through', () => { assertEq(opLabel('<='), '≤'); assertEq(opLabel('>='), '≥'); assertEq(opLabel('<'), '<'); assertEq(opLabel('='), '='); assertEq(opLabel('>'), '>'); assertEq(opLabel('zz'), 'zz'); });
  test('criteriaText: renders ≤ for a <= criterion', () => { assertEq(criteriaText({ criteria: [{ key_read_id: 'k', op: '<=', value: '0.6' }] }, [{ id: 'k', name: 'V', unit: 'V' }]), 'V ≤ 0.6 V'); });
  test('emptyTree: no experiments, seeded terminal types, no root', () => { const t = emptyTree(); assertEq(Object.keys(t.experiments).length, 0); assertEq(t.root_experiment_id, null); assert(t.terminal_types.target_achieved && t.terminal_types.halt); assertEq(t.schema_version, SCHEMA_VERSION); });
  test('validate: empty tree has no errors (rule 1 suppressed)', () => { const issues = validateTree(emptyTree()); assertEq(issues.filter((i) => i.level === 'error').length, 0); assert(!hasIssue(issues, 1)); });
  test('validate: non-empty tree with no root still errors', () => { const t = emptyTree(); t.experiments.e1 = { id: 'e1', code: 'E1', name: 'x', possible_results: [{ id: 'r', criteria: [], conclusion: '', next_experiment_ids: ['e1'], terminal: null }], actual_outcome: null, audit_log: [] }; assert(hasIssue(validateTree(t), 1, 'error')); });
  test('reachability: falls back to declared root under multi-root', () => { const t = sampleTree(); t.experiments.exp_solo = { id: 'exp_solo', code: 'X', name: 'x', hypothesis: '', hypothesis_verdict: null, test: '', status: 'planned', owner: '', planned_date: null, completed_date: null, notes: '', possible_results: [], actual_outcome: null, audit_log: [] }; const r = computeReachability(t); assertEq(r.exp_001, 'active'); assertEq(r.exp_002a, 'active'); assert(r.exp_solo === undefined, 'separate component stays neutral'); });
  test('critText: direction glyph + critical + unit', () => { assertEq(critText({ direction: '>=', critical_value: '0.6', unit: 'V' }), '≥ 0.6 V'); assertEq(critText({ direction: '<=', critical_value: '', unit: 'Ω' }), '≤ ? Ω'); });
  test('criteriaText: hit renders ✓ with the read\'s target', () => { assertEq(criteriaText({ criteria: [{ key_read_id: 'k', status: 'hit' }] }, [{ id: 'k', name: 'V', unit: 'V', direction: '>=', critical_value: '0.6' }]), 'V ✓ (≥ 0.6 V)'); });
  test('criteriaText: miss renders ✗ with the read\'s target', () => { assertEq(criteriaText({ criteria: [{ key_read_id: 'k', status: 'miss' }] }, [{ id: 'k', name: 'V', unit: 'V', direction: '<=', critical_value: '0.1' }]), 'V ✗ (≤ 0.1 V)'); });
  test('criteriaText: mixed hit + manual on one result', () => { assertEq(criteriaText({ criteria: [{ key_read_id: 'k', status: 'miss' }, { key_read_id: 'k', op: '>', value: '0.4' }] }, [{ id: 'k', name: 'V', unit: 'V', direction: '>=', critical_value: '0.6' }]), 'V ✗ (≥ 0.6 V)  ·  V > 0.4 V'); });
  test('addKeyRead: new read carries blank critical + ≥ direction', () => { const t = sampleTree(); const id = addKeyRead(t, 'exp_003'); const k = t.experiments.exp_003.key_reads.find((x) => x.id === id); assertEq(k.critical_value, ''); assertEq(k.direction, '>='); });
  test('normalizeTree: backfills key-read target + repeat fields', () => { const t = { experiments: { e: { id: 'e', key_reads: [{ id: 'k', name: 'V' }], possible_results: [] } } }; normalizeTree(t); const k = t.experiments.e.key_reads[0]; assertEq(k.critical_value, ''); assertEq(k.direction, '>='); assertEq(t.experiments.e.repeat_of, null); assert(t.experiments.e.overrides && typeof t.experiments.e.overrides === 'object'); });
  test('setKeyReadStatus: add, toggle, and clear a hit/miss criterion', () => { const t = sampleTree(); setKeyReadStatus(t, 'exp_002b', 'res_002b_a', 'kr_002b_fer', 'hit'); let c = t.experiments.exp_002b.possible_results[0].criteria.find((x) => x.key_read_id === 'kr_002b_fer' && x.status); assertEq(c.status, 'hit'); setKeyReadStatus(t, 'exp_002b', 'res_002b_a', 'kr_002b_fer', 'miss'); c = t.experiments.exp_002b.possible_results[0].criteria.find((x) => x.key_read_id === 'kr_002b_fer' && x.status); assertEq(c.status, 'miss'); setKeyReadStatus(t, 'exp_002b', 'res_002b_a', 'kr_002b_fer', ''); c = t.experiments.exp_002b.possible_results[0].criteria.find((x) => x.key_read_id === 'kr_002b_fer' && x.status); assert(!c, 'cleared'); });
  test('validate rule 12: hit/miss criterion needs a critical value', () => { const t = sampleTree(); t.experiments.exp_002a.key_reads.find((k) => k.id === 'kr_002a_dv').critical_value = ''; assert(hasIssue(validateTree(t), 12, 'warning')); });
  test('validate: sample has no rule-11 or rule-12 warnings', () => { const issues = validateTree(sampleTree()); assert(!hasIssue(issues, 11), 'no rule 11'); assert(!hasIssue(issues, 12), 'no rule 12'); });
  test('makeRepeat: linked copy with independent identity + next-steps', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const rep = t.experiments[rid]; const src = t.experiments.exp_002a; assertEq(rep.repeat_of, 'exp_002a'); assertEq(rep.code, 'EXP-2A·R1'); assertEq(rep.name, src.name + ' (repeat)'); assertEq(rep.hypothesis, src.hypothesis); assertEq(rep.key_reads.length, src.key_reads.length); assertEq(rep.possible_results.length, src.possible_results.length); assertEq(rep.possible_results[0].source_result_id, src.possible_results[0].id); assertEq(rep.possible_results[0].next_experiment_ids.length, 0); assertEq(rep.status, 'planned'); assert(rep.actual_outcome === null); });
  test('makeRepeat: second repeat increments the suffix', () => { const t = sampleTree(); makeRepeat(t, 'exp_002a'); const r2 = makeRepeat(t, 'exp_002a'); assertEq(t.experiments[r2].code, 'EXP-2A·R2'); });
  test('syncRepeats: source hypothesis + key_reads propagate to a clean repeat', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); setExperimentField(t, 'exp_002a', 'hypothesis', 'SOURCE CHANGED'); setKeyReadField(t, 'exp_002a', 'kr_002a_dv', 'critical_value', '7'); syncRepeats(t); assertEq(t.experiments[rid].hypothesis, 'SOURCE CHANGED'); assertEq(t.experiments[rid].key_reads.find((k) => k.id === 'kr_002a_dv').critical_value, '7'); });
  test('syncRepeats: result definitions propagate but the repeat\'s next-step is preserved', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const rrid = t.experiments[rid].possible_results[0].id; setResultLink(t, rid, rrid, { kind: 'terminal', type: 'halt' }); assert(!t.experiments[rid].overrides.possible_results, 'next-step does not break link'); setResultField(t, 'exp_002a', 'res_002a_a', 'label', 'Performance held v2'); syncRepeats(t); const rr = t.experiments[rid].possible_results.find((x) => x.source_result_id === 'res_002a_a'); assertEq(rr.label, 'Performance held v2'); assert(rr.terminal && rr.terminal.type === 'halt', 'next-step preserved'); });
  test('repeat: editing hypothesis breaks only that link', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); setExperimentField(t, rid, 'hypothesis', 'Custom'); assert(t.experiments[rid].overrides.hypothesis === true); setExperimentField(t, 'exp_002a', 'hypothesis', 'SRC'); setExperimentField(t, 'exp_002a', 'toggle', 'SRC TOG'); syncRepeats(t); assertEq(t.experiments[rid].hypothesis, 'Custom'); assertEq(t.experiments[rid].toggle, 'SRC TOG'); });
  test('repeat: editing a key read breaks the key_reads link', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const kid = t.experiments[rid].key_reads[0].id; setKeyReadField(t, rid, kid, 'critical_value', '99'); assert(t.experiments[rid].overrides.key_reads === true); setKeyReadField(t, 'exp_002a', kid, 'critical_value', '5'); syncRepeats(t); assertEq(t.experiments[rid].key_reads[0].critical_value, '99'); });
  test('repeat: editing a result definition breaks the possible_results link', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const rrid = t.experiments[rid].possible_results[0].id; setResultField(t, rid, rrid, 'label', 'Repeat-specific'); assert(t.experiments[rid].overrides.possible_results === true); setResultField(t, 'exp_002a', 'res_002a_a', 'label', 'SRC LABEL'); syncRepeats(t); assertEq(t.experiments[rid].possible_results[0].label, 'Repeat-specific'); });
  test('relinkField: clears an override so the field re-syncs', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); setExperimentField(t, rid, 'hypothesis', 'Custom'); setExperimentField(t, 'exp_002a', 'hypothesis', 'SRC'); syncRepeats(t); assertEq(t.experiments[rid].hypothesis, 'Custom'); relinkField(t, rid, 'hypothesis'); syncRepeats(t); assertEq(t.experiments[rid].hypothesis, 'SRC'); });
  test('deleteExperiment: unlinks repeats of the deleted source', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); assertEq(t.experiments[rid].repeat_of, 'exp_002a'); deleteExperiment(t, 'exp_002a'); assertEq(t.experiments[rid].repeat_of, null); });
  test('syncRepeats: self-heals a dangling repeat_of', () => { const t = sampleTree(); t.experiments.exp_003.repeat_of = 'ghost'; syncRepeats(t); assertEq(t.experiments.exp_003.repeat_of, null); });
  test('buildGraphElements: repeat node is marked and its connector says \'repeat\'', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); setResultLink(t, 'exp_002a', 'res_002a_a', { kind: 'next', expId: rid }); const g = buildGraphElements(t, computeReachability(t)); const node = g.nodes.find((n) => n.data.id === rid); assert(node.data.repeat === true); assert(node.data.label.indexOf('↻ ') === 0); const edge = g.edges.find((e) => e.data.target === rid); assertEq(edge.data.label, 'repeat'); });
  test('accomplishments: normalizeTree defaults to []', () => { const t = { experiments: { e: { id: 'e', possible_results: [{ id: 'r', label: 'x' }] } } }; normalizeTree(t); assert(Array.isArray(t.experiments.e.possible_results[0].accomplishments)); assertEq(t.experiments.e.possible_results[0].accomplishments.length, 0); });
  test('addAccomplishment: stage_gate flag, blank label, reserved gate_id', () => { const t = sampleTree(); const id = addAccomplishment(t, 'exp_003', 'res_003_a'); const a = t.experiments.exp_003.possible_results[0].accomplishments.find((x) => x.id === id); assertEq(a.type, 'stage_gate'); assertEq(a.label, ''); assertEq(a.gate_id, null); });
  test('setAccomplishmentField + removeAccomplishment', () => { const t = sampleTree(); const id = addAccomplishment(t, 'exp_003', 'res_003_a'); setAccomplishmentField(t, 'exp_003', 'res_003_a', id, 'label', 'SG-9'); assertEq(t.experiments.exp_003.possible_results[0].accomplishments.find((x) => x.id === id).label, 'SG-9'); removeAccomplishment(t, 'exp_003', 'res_003_a', id); assert(!t.experiments.exp_003.possible_results[0].accomplishments.some((x) => x.id === id)); });
  test('isResultObserved: true only for the recorded result', () => { const t = sampleTree(); assert(isResultObserved(t.experiments.exp_001, 'res_001a')); assert(!isResultObserved(t.experiments.exp_001, 'res_001b')); assert(!isResultObserved(t.experiments.exp_002a, 'res_002a_a')); });
  test('collectAccomplishments: sample shows SG-1 cleared, SG-2 would-clear', () => { const all = collectAccomplishments(sampleTree()); const sg1 = all.find((a) => a.label.indexOf('SG-1') === 0); const sg2 = all.find((a) => a.label.indexOf('SG-2') === 0); assert(sg1 && sg1.realized === true, 'SG-1 realized'); assert(sg2 && sg2.realized === false, 'SG-2 potential'); });
  test('makeRepeat: clones accomplishments into the repeat\'s definitions', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const rr = t.experiments[rid].possible_results.find((x) => x.source_result_id === 'res_002a_a'); assert(rr.accomplishments && rr.accomplishments.length === 1); assertEq(rr.accomplishments[0].label, 'SG-2: Catalyst loading validated'); });
  test('syncRepeats: source accomplishment change propagates to a clean repeat', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); setAccomplishmentField(t, 'exp_002a', 'res_002a_a', t.experiments.exp_002a.possible_results[0].accomplishments[0].id, 'label', 'SG-2b'); syncRepeats(t); const rr = t.experiments[rid].possible_results.find((x) => x.source_result_id === 'res_002a_a'); assertEq(rr.accomplishments[0].label, 'SG-2b'); });
  test('repeat: editing an accomplishment breaks the possible_results link', () => { const t = sampleTree(); const rid = makeRepeat(t, 'exp_002a'); const rrid = t.experiments[rid].possible_results.find((x) => x.source_result_id === 'res_002a_a').id; const aid = t.experiments[rid].possible_results.find((x) => x.id === rrid).accomplishments[0].id; setAccomplishmentField(t, rid, rrid, aid, 'label', 'Repeat gate'); assert(t.experiments[rid].overrides.possible_results === true); setAccomplishmentField(t, 'exp_002a', 'res_002a_a', t.experiments.exp_002a.possible_results[0].accomplishments[0].id, 'label', 'SRC gate'); syncRepeats(t); assertEq(t.experiments[rid].possible_results.find((x) => x.id === rrid).accomplishments[0].label, 'Repeat gate'); });
  test('buildGraphElements: flagged result edge carries acc data', () => { const t = sampleTree(); const g = buildGraphElements(t, computeReachability(t)); const e1 = g.edges.find((e) => e.data.source === 'exp_001' && e.data.target === 'exp_002a'); assertEq(e1.data.acc, true); assertEq(e1.data.accRealized, true); const e2 = g.edges.find((e) => e.data.source === 'exp_002a' && e.data.target === 'exp_003'); assertEq(e2.data.acc, true); assertEq(e2.data.accRealized, false); });
  test('toRenderElements: flagged edge pill is prefixed with ⚑', () => { const t = sampleTree(); const ge = buildGraphElements(t, computeReachability(t)); const g = toRenderElements(ge.nodes, ge.edges); const pill = g.nodes.find((n) => n.data.kind === 'edgelabel' && n.data.acc); assert(pill && pill.data.label.indexOf('⚑') === 0); });
  test('validate rule 13: stage-gate flag needs a label', () => { const t = sampleTree(); addAccomplishment(t, 'exp_003', 'res_003_a'); assert(hasIssue(validateTree(t), 13, 'warning')); });
  test('validate: sample has no rule-13 warnings (flags labelled)', () => { assert(!hasIssue(validateTree(sampleTree()), 13)); });
  function runTests() {
    return TESTS.map((t) => { try { t.fn(); return { name: t.name, pass: true, error: '' }; } catch (e) { return { name: t.name, pass: false, error: String(e && e.message ? e.message : e) }; } });
  }

  /* ================================================================
     WRITING (December 9, the A + C build; claude/experiment-writing-proposals.md)
     An experiment's results as a table: a cell per key read, Hit, Miss, Any (no criterion on that read: today's
     Not used) or conditions on the value (today's Add criterion; "15 to 80" is two of them, > 15 and ≤ 80, since
     the engine reads a result's criteria as all-must-hold). Coverage: the outcomes no result takes (gaps) and the
     ones two results take (overlaps), worked out as etbMatchResults would match them. The writer's apply makes or
     rewrites an experiment from the guided steps in one edit.
     ================================================================ */
  const isNum = (v) => v !== '' && v != null && String(v).trim() !== '' && isFinite(Number(v));
  const fnum = (x) => String(+(+x).toFixed(6));
  const krReady = (k) => !!k && isNum(k.critical_value) && ((k.direction || '>=') !== 'range' || isNum(k.critical_value_hi));
  const krPasses = (k, x) => etbApplyOp(k.direction || '>=', x, k.critical_value, k.critical_value_hi);
  const critsOf = (r) => (r && Array.isArray(r.criteria) ? r.criteria : []);
  /* a result's cell on a key read: 'hit' | 'miss' | 'any' | { status, conds: [{ op, value }] } */
  function cellOf(res, krId) {
    const cs = critsOf(res).filter((c) => c && c.key_read_id === krId);
    if (!cs.length) return 'any';
    const st = cs.find((c) => typeof c.status === 'string');
    const conds = cs.filter((c) => typeof c.status !== 'string').map((c) => ({ op: c.op || '>', value: c.value == null ? '' : String(c.value) }));
    if (st && !conds.length) return st.status === 'miss' ? 'miss' : 'hit';
    return { status: st ? (st.status === 'miss' ? 'miss' : 'hit') : null, conds: conds };
  }
  const cellKey = (c) => (c && typeof c === 'object' ? JSON.stringify(c) : String(c || 'any'));
  function condsText(conds, unit) {
    const u = unit ? ' ' + unit : '';
    const lo = conds.find((c) => c.op === '>' || c.op === '>='), hi = conds.find((c) => c.op === '<' || c.op === '<=');
    if (conds.length === 2 && lo && hi) return lo.value + ' to ' + hi.value + u;
    return conds.map((c) => opLabel(c.op) + ' ' + c.value + u).join(', ');
  }
  function cellText(cell, unit) {
    if (cell === 'hit') return 'Hit';
    if (cell === 'miss') return 'Miss';
    if (!cell || cell === 'any') return 'Any';
    const t = condsText(cell.conds || [], unit);
    return cell.status ? (cell.status === 'hit' ? 'Hit, ' : 'Miss, ') + t : t;
  }
  /* the criteria a cell stands for */
  function cellCriteria(krId, cell) {
    const out = [];
    if (cell === 'hit' || cell === 'miss') out.push({ key_read_id: krId, status: cell });
    else if (cell && typeof cell === 'object') {
      if (cell.status === 'hit' || cell.status === 'miss') out.push({ key_read_id: krId, status: cell.status });
      (cell.conds || []).forEach((c) => out.push({ key_read_id: krId, op: c.op || '>', value: String(c.value) }));
    }
    return out;
  }
  /* rewrite one read's criteria on a result, in the place its first one had (the rest keep their order) */
  function putCell(r, krId, cell) {
    const cs = critsOf(r);
    const at = cs.findIndex((c) => c && c.key_read_id === krId);
    const keep = cs.filter((c) => !c || c.key_read_id !== krId);
    const add = cellCriteria(krId, cell);
    const pos = at < 0 ? keep.length : cs.slice(0, at).filter((c) => !c || c.key_read_id !== krId).length;
    r.criteria = keep.slice(0, pos).concat(add, keep.slice(pos));
  }
  function setCell(tree, expId, resultId, krId, cell, opts) {
    const exp = tree.experiments[expId]; if (!exp) return;
    const r = (exp.possible_results || []).find((x) => x.id === resultId); if (!r) return;
    const before = cellKey(cellOf(r, krId));
    putCell(r, krId, cell);
    markOverride(exp, 'possible_results');
    const after = cellKey(cellOf(r, krId));
    if (exp.status === 'complete' && before !== after) pushAudit(exp, 'possible_results.' + resultId + '.criteria', before, after, 'amend', (opts && opts.reason) || null, (opts && opts.user) || '');
  }
  /* why a result can never match by itself: no criteria at all (the engine's no-criteria), or a criterion with no key read */
  function neverMatches(exp, r) {
    const cs = critsOf(r);
    if (!cs.length) return 'none';
    const ids = new Set((exp.key_reads || []).map((k) => k.id));
    if (cs.some((c) => !c || !c.key_read_id || !ids.has(c.key_read_id))) return 'orphan';
    return '';
  }
  /* does a result's criteria on one read take a point (every criterion on it holds) */
  function readTakes(r, k, p) {
    return critsOf(r).filter((c) => c && c.key_read_id === k.id).every((c) => {
      if (typeof c.status === 'string') return p.x == null ? (p.hit === (c.status === 'hit')) : (krPasses(k, p.x) === (c.status === 'hit'));
      if (p.x == null || !isNum(c.value)) return false;
      return etbApplyOp(c.op || '>', p.x, c.value);
    });
  }
  /* a read's values in intervals no result can tell apart: its pass condition and the values its conditions use */
  function coverIntervals(k, rows) {
    if (!krReady(k)) return [{ hit: true, abs: true, lo: null, hi: null, pts: [{ x: null, hit: true }] }, { hit: false, abs: true, lo: null, hi: null, pts: [{ x: null, hit: false }] }];
    const ts = [Number(k.critical_value)];
    if ((k.direction || '') === 'range') ts.push(Number(k.critical_value_hi));
    rows.forEach((r) => critsOf(r).forEach((c) => { if (c && c.key_read_id === k.id && typeof c.status !== 'string' && isNum(c.value)) ts.push(Number(c.value)); }));
    const t = Array.from(new Set(ts)).sort((a, b) => a - b);
    const span = Math.max(1e-6, (t[t.length - 1] - t[0]) || Math.abs(t[0]) || 1);
    const pts = [{ x: t[0] - span, lo: -Infinity, hi: t[0], loIn: false, hiIn: false }];
    t.forEach((ti, i) => {
      pts.push({ x: ti, lo: ti, hi: ti, loIn: true, hiIn: true });
      if (i < t.length - 1) pts.push({ x: (ti + t[i + 1]) / 2, lo: ti, hi: t[i + 1], loIn: false, hiIn: false });
    });
    pts.push({ x: t[t.length - 1] + span, lo: t[t.length - 1], hi: Infinity, loIn: false, hiIn: false });
    const sig = (p) => [krPasses(k, p.x)].concat(rows.map((r) => readTakes(r, k, p))).join(',');
    const runs = [];
    pts.forEach((p) => {
      const s = sig(p), last = runs[runs.length - 1];
      if (last && last.sig === s) { last.hi = p.hi; last.hiIn = p.hiIn; last.pts.push(p); }
      else runs.push({ sig: s, hit: krPasses(k, p.x), lo: p.lo, hi: p.hi, loIn: p.loIn, hiIn: p.hiIn, pts: [p] });
    });
    /* runs no result tells apart are one outcome (a range's under and over are both its miss) */
    const out = [];
    runs.forEach((r) => { const c = out.find((x) => x.sig === r.sig); if (c) { c.parts.push(r); c.pts = c.pts.concat(r.pts); } else out.push(Object.assign({}, r, { parts: [r] })); });
    return out;
  }
  function shortRead(k) {
    const s = String((k && k.name) || '').trim();
    if (!s) return 'A key read';
    if (s.length <= 20) return s;
    const w = s.split(/\s+/).slice(0, 3);
    while (w.length > 1 && /^(at|from|of|in|on|for|to|with|after|per|by|and|the)$/i.test(w[w.length - 1])) w.pop();
    return w.join(' ');
  }
  const lowerFirst = (s) => (/^[A-Z]{2}|^[A-Z][\d-]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  function sideText(k, hit) {
    const u = k.unit ? ' ' + k.unit : '', v = k.critical_value, v2 = k.critical_value_hi, d = k.direction || '>=';
    if (!krReady(k)) return hit ? 'hits' : 'misses';
    if (d === '<=') return hit ? 'within ' + v + u : 'over ' + v + u;
    if (d === '<') return hit ? 'under ' + v + u : v + u + ' or more';
    if (d === '>=') return hit ? v + u + ' or more' : 'under ' + v + u;
    if (d === '>') return hit ? 'over ' + v + u : v + u + ' or less';
    if (d === 'range') return (hit ? 'within ' : 'outside ') + v + ' to ' + v2 + u;
    return (hit ? 'at ' : 'not ') + v + u;
  }
  function partText(k, it) {
    const u = k.unit ? ' ' + k.unit : '';
    if (it.lo === -Infinity) return 'under ' + fnum(it.hi) + u;
    if (it.hi === Infinity) return 'over ' + fnum(it.lo) + u;
    if (it.lo === it.hi) return 'at ' + fnum(it.lo) + u;
    return fnum(it.lo) + ' to ' + fnum(it.hi) + u;
  }
  function ivText(k, it, ivs) {
    if (it.abs) return it.hit ? 'hits' : 'misses';
    if (ivs.filter((x) => x.hit === it.hit).length === 1) return sideText(k, it.hit);
    return it.parts.map((x) => partText(k, x)).join(' or ');
  }
  function ivConds(it) {
    if (it.parts && it.parts.length > 1) it = it.parts[0];
    if (it.lo === it.hi) return [{ op: '=', value: fnum(it.lo) }];
    const out = [];
    if (it.lo !== -Infinity) out.push({ op: it.loIn ? '>=' : '>', value: fnum(it.lo) });
    if (it.hi !== Infinity) out.push({ op: it.hiIn ? '<=' : '<', value: fnum(it.hi) });
    return out;
  }
  /* a pattern is one index per read: an interval, '*' (every one), or 'H' / 'M' (that side, split by conditions) */
  function mergeCombos(list, iv) {
    let pats = list.map((c) => c.slice());
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < iv.length; j++) {
        const groups = {};
        pats.forEach((p) => { if (typeof p[j] !== 'number') return; const key = p.map((x, i) => (i === j ? '_' : x)).join(','); (groups[key] = groups[key] || []).push(p); });
        Object.keys(groups).forEach((key) => {
          const g = groups[key], have = new Set(g.map((p) => p[j]));
          let into = null, from = null;
          if (have.size === iv[j].length) { into = '*'; from = g; }
          else [false, true].forEach((hit) => {
            const ks = iv[j].map((x, i) => (x.hit === hit ? i : -1)).filter((i) => i >= 0);
            if (into || ks.length < 2 || !ks.every((i) => have.has(i))) return;
            into = hit ? 'H' : 'M';
            from = g.filter((p) => ks.indexOf(p[j]) >= 0);
          });
          if (!into) return;
          pats = pats.filter((p) => from.indexOf(p) < 0);
          const q = from[0].slice();
          q[j] = into;
          pats.push(q);
        });
      }
    }
    const seen = {};
    pats.forEach((p) => { seen[p.join(',')] = p; });
    return Object.keys(seen).sort().map((k) => seen[k]);
  }
  function patText(pat, rr, iv) {
    const parts = [];
    pat.forEach((x, j) => {
      if (x === '*') return;
      const t = x === 'H' || x === 'M' ? sideText(rr[j], x === 'H') : ivText(rr[j], iv[j][x], iv[j]);
      parts.push((parts.length ? lowerFirst(shortRead(rr[j])) : shortRead(rr[j])) + ' ' + t);
    });
    if (!parts.length) return 'Any outcome';
    if (parts.length === 2) return parts[0] + ' with ' + parts[1];
    return parts.length < 2 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }
  function patCells(pat, reads, rr, iv) {
    const cells = {};
    reads.forEach((k) => { cells[k.id] = 'any'; });
    pat.forEach((x, j) => {
      if (x === '*') return;
      if (x === 'H' || x === 'M') { cells[rr[j].id] = x === 'H' ? 'hit' : 'miss'; return; }
      const it = iv[j][x];
      cells[rr[j].id] = it.abs || iv[j].filter((y) => y.hit === it.hit).length === 1 ? (it.hit ? 'hit' : 'miss') : { status: null, conds: ivConds(it) };
    });
    return cells;
  }
  /* two results one result can say: one takes all the other does, or they differ on one read, a Hit against a Miss */
  function unionCells(a, b, reads) {
    const covers = (x, y) => x === 'any' || x === y;
    const ka = {}, kb = {};
    reads.forEach((k) => { ka[k.id] = cellKey(a[k.id]); kb[k.id] = cellKey(b[k.id]); });
    if (reads.every((k) => covers(ka[k.id], kb[k.id]))) return Object.assign({}, a);
    if (reads.every((k) => covers(kb[k.id], ka[k.id]))) return Object.assign({}, b);
    let diff = null;
    for (const k of reads) {
      const x = ka[k.id], y = kb[k.id];
      if (x === y) continue;
      if (diff || !((x === 'hit' && y === 'miss') || (x === 'miss' && y === 'hit'))) return null;
      diff = k.id;
    }
    const out = Object.assign({}, a);
    if (diff) out[diff] = 'any';
    return out;
  }
  const cellsOf = (exp, r) => { const o = {}; (exp.key_reads || []).forEach((k) => { o[k.id] = cellOf(r, k.id); }); return o; };
  /* an overlap's fix, where one exists: a whole side on one result against a condition inside it on the other
     narrows the side to what's left (EXP-1: Miss against "over 80" becomes 15 to 80); two rows one row can say
     become one */
  function overlapFix(exp, a, b, rr, iv) {
    for (let j = 0; j < rr.length; j++) {
      const k = rr[j], ca = cellOf(a, k.id), cb = cellOf(b, k.id);
      const narrow = (side, other) => {
        const rest = iv[j].filter((x) => !x.abs && x.hit === (side === 'hit') && !readTakes(other, k, x.pts[0]));
        return rest.length === 1 ? { status: null, conds: ivConds(rest[0]) } : null;
      };
      if ((ca === 'hit' || ca === 'miss') && cb && typeof cb === 'object' && !cb.status) { const c = narrow(ca, b); if (c) return { kind: 'narrow', resultId: a.id, krId: k.id, cell: c, label: 'Make it ' + condsText(c.conds, k.unit) }; }
      if ((cb === 'hit' || cb === 'miss') && ca && typeof ca === 'object' && !ca.status) { const c = narrow(cb, a); if (c) return { kind: 'narrow', resultId: b.id, krId: k.id, cell: c, label: 'Make it ' + condsText(c.conds, k.unit) }; }
    }
    const u = unionCells(cellsOf(exp, a), cellsOf(exp, b), exp.key_reads || []);
    if (u) return { kind: 'merge', keep: a.id, drop: b.id, cells: u, label: 'Make them one result' };
    return null;
  }
  /* what the results cover: { total, covered, gaps: [{ key, text, cells }], overlaps: [{ key, a, b, text, fix }],
     never: [{ id, label, why }] } */
  function coverage(exp) {
    const reads = exp.key_reads || [];
    const all = exp.possible_results || [];
    const never = all.map((r) => ({ r: r, why: neverMatches(exp, r) })).filter((x) => x.why).map((x) => ({ id: x.r.id, label: x.r.label || '', why: x.why }));
    const rows = all.filter((r) => !neverMatches(exp, r));
    if (!rows.length) return { total: 0, covered: 0, gaps: [], overlaps: [], never: never, empty: !all.length };
    const rr = reads.filter((k) => rows.some((r) => cellOf(r, k.id) !== 'any'));
    const iv = rr.map((k) => coverIntervals(k, rows));
    let combos = [[]];
    iv.forEach((list) => { const nx = []; combos.forEach((c) => list.forEach((_, i) => nx.push(c.concat(i)))); combos = nx; });
    if (combos.length > 4096) return { total: combos.length, covered: combos.length, gaps: [], overlaps: [], never: never, big: true };
    const takes = (r, c) => rr.every((k, j) => readTakes(r, k, iv[j][c[j]].pts[0]));
    const open = [], both = {};
    combos.forEach((c) => {
      const hit = rows.filter((r) => takes(r, c));
      if (!hit.length) { open.push(c); return; }
      for (let i = 0; i < hit.length; i++) for (let m = i + 1; m < hit.length; m++) {
        const key = hit[i].id + '|' + hit[m].id;
        (both[key] = both[key] || { a: hit[i], b: hit[m], combos: [] }).combos.push(c);
      }
    });
    const rkey = rr.map((k) => k.id).join(',');
    const gaps = mergeCombos(open, iv).map((p) => ({ key: 'g:' + rkey + ':' + p.join(','), text: patText(p, rr, iv), cells: patCells(p, reads, rr, iv) }));
    const overlaps = Object.keys(both).map((key) => {
      const o = both[key];
      return { key: 'o:' + key, a: o.a.id, b: o.b.id, aLabel: o.a.label || '', bLabel: o.b.label || '', text: mergeCombos(o.combos, iv).map((p) => patText(p, rr, iv)).join('; '), fix: overlapFix(exp, o.a, o.b, rr, iv) };
    });
    return { total: combos.length, covered: combos.length - open.length, gaps: gaps, overlaps: overlaps, never: never };
  }
  /* every mix of hits and misses on up to four reads, the all-hit one first, then by misses */
  function mixes(reads) {
    if (!reads.length || reads.length > 4) return [];
    const out = [];
    for (let b = 0; b < (1 << reads.length); b++) {
      const cells = {};
      reads.forEach((k, i) => { cells[k.id] = (b >> (reads.length - 1 - i)) & 1 ? 'miss' : 'hit'; });
      out.push({ cells: cells, n: reads.filter((k) => cells[k.id] === 'miss').length, b: b });
    }
    return out.sort((x, y) => x.n - y.n || x.b - y.b).map((x) => x.cells);
  }
  /* the writer's rows as results: a row made the same as another widens that one */
  function effectiveRows(rows, reads) {
    const out = rows.filter((r) => !r.same).map((r) => Object.assign({}, r, { cells: Object.assign({}, r.cells), members: [r.id] }));
    rows.forEach((r) => {
      if (!r.same) return;
      const t = out.find((x) => x.id === r.same);
      if (!t) return;
      const u = unionCells(t.cells, r.cells, reads);
      if (u) t.cells = u;
      t.members.push(r.id);
    });
    return out;
  }
  /* rows as results, for coverage while writing */
  function rowsAsExp(reads, rows) {
    return { key_reads: reads, possible_results: rows.map((r) => {
      const criteria = [];
      reads.forEach((k) => { cellCriteria(k.id, r.cells[k.id] == null ? 'any' : r.cells[k.id]).forEach((c) => criteria.push(c)); });
      (r.extra || []).forEach((c) => criteria.push(c));
      return { id: r.id, label: r.label || '', criteria: criteria };
    }) };
  }
  /* a fresh writer id */
  let WSEQ = 0;
  const wid = (p) => 'w_' + p + '_' + (++WSEQ);
  /* templates: they fill in the plan's shape, the key reads, the results and what each leads to */
  function templateFill(kind, tree, after) {
    const exps = (tree && tree.experiments) || {};
    const pe = after && exps[after.exp];
    const base = pe && (pe.key_reads || []).length ? pe.key_reads[0] : null;
    const copyRead = (k, name) => Object.assign(JSON.parse(JSON.stringify(k)), { id: wid('kr'), name: name == null ? k.name : name });
    const blank = (name) => ({ id: wid('kr'), name: name || '', unit: '', critical_value: '', critical_value_hi: '', direction: '<=' });
    const row = (label, concl, cells) => ({ id: wid('x'), label: label, concl: concl, cells: cells, same: null, extra: [] });
    if (kind === 'gonogo') {
      const k = base ? copyRead(base) : blank('');
      const go = row('Go', 'It passes. Carry on.', { [k.id]: 'hit' }), no = row('No-go', 'It fails. Stop here and say why.', { [k.id]: 'miss' });
      return { reads: [k], rows: [go, no], next: { [go.id]: { k: 'new', name: '' }, [no.id]: { k: 'end', t: 'halt' } } };
    }
    if (kind === 'cause') {
      const c = blank(''), s = base ? copyRead(base) : blank('');
      const gone = row('Symptom gone', 'The symptom is gone. The earlier result didn’t hold.', { [c.id]: 'any', [s.id]: 'hit' });
      const found = row('Cause found', 'This is the cause. Fix it next.', { [c.id]: 'miss', [s.id]: 'miss' });
      const not = row('Not this cause', 'Rule it out and look for the next cause.', { [c.id]: 'hit', [s.id]: 'miss' });
      return {
        reads: [c, s], rows: [gone, found, not], causeId: c.id,
        next: { [gone.id]: { k: 'end', t: 'target_achieved' }, [found.id]: { k: 'new', name: 'Fix the cause' }, [not.id]: { k: 'new', name: 'Look for the next cause' } }
      };
    }
    if (kind === 'compare') {
      const a = base ? copyRead(base, (base.name || 'Measure') + ', build A') : blank('Build A'), b = base ? copyRead(base, (base.name || 'Measure') + ', build B') : blank('Build B');
      delete a.source_kpi_gid; delete b.source_kpi_gid;
      const both = row('Both pass', 'Either build will do. Keep A, the one in use.', { [a.id]: 'hit', [b.id]: 'hit' });
      const onlyB = row('Only B passes', 'Build B fixes it. Move to B.', { [a.id]: 'miss', [b.id]: 'hit' });
      const onlyA = row('Only A passes', 'B is worse. Keep A.', { [a.id]: 'hit', [b.id]: 'miss' });
      const neither = row('Neither passes', 'Neither build is good enough.', { [a.id]: 'miss', [b.id]: 'miss' });
      return {
        reads: [a, b], rows: [both, onlyB, onlyA, neither], toggle: 'Build: A (as built) vs B',
        next: { [both.id]: { k: 'end', t: 'target_achieved' }, [onlyB.id]: { k: 'new', name: 'Move to build B' }, [onlyA.id]: { k: 'end', t: 'target_achieved' }, [neither.id]: { k: 'end', t: 'conduct_fmea' } }
      };
    }
    if (kind === 'repeat' && pe) {
      /* a linked copy (makeRepeat): the source's own key-read ids, so the repeat follows it until changed */
      const reads = JSON.parse(JSON.stringify(pe.key_reads || []));
      const rows = (pe.possible_results || []).map((r) => {
        const cells = {}; reads.forEach((k) => { cells[k.id] = cellOf(r, k.id); });
        const extra = critsOf(r).filter((c) => !c || !c.key_read_id || !reads.some((k) => k.id === c.key_read_id));
        return { id: wid('x'), src: r.id, label: r.label || '', concl: r.conclusion || '', cells: cells, same: null, extra: JSON.parse(JSON.stringify(extra)) };
      });
      const next = {}; rows.forEach((r) => { next[r.id] = { k: 'open' }; });
      return { reads: reads, rows: rows, next: next, name: (pe.name || 'Experiment').replace(/ \(repeat\)$/, '') + ' (repeat)', hypothesis: pe.hypothesis || '', toggle: pe.toggle || '', test: pe.test || '', repeatOf: pe.id };
    }
    return { reads: [], rows: [], next: {} };
  }
  /* the writer's rows from an experiment that exists (Step by step, or one with only a name) */
  function rowsFrom(exp) {
    const ids = new Set((exp.key_reads || []).map((k) => k.id));
    return (exp.possible_results || []).map((r) => {
      const cells = {}; (exp.key_reads || []).forEach((k) => { cells[k.id] = cellOf(r, k.id); });
      return { id: r.id, label: r.label || '', concl: r.conclusion || '', cells: cells, same: null, extra: JSON.parse(JSON.stringify(critsOf(r).filter((c) => !c || !c.key_read_id || !ids.has(c.key_read_id)))) };
    });
  }
  function nextFrom(r) {
    if (r.terminal) return { k: 'end', t: r.terminal.type };
    const n = (r.next_experiment_ids || [])[0];
    return n ? { k: 'exp', id: n } : { k: 'open' };
  }
  /* apply the writer in one edit: w = { mode: 'new' | 'edit', expId, after: { exp, res } | null, repeatOf, name,
     hypothesis, toggle, test, reads, rows, next: { rowId: { k: 'new', name } | { k: 'exp', id } | { k: 'end', t } |
     { k: 'open' } } }. Returns { id, code, made: [{ id, code }] }. */
  function applyWriter(tree, w, opts) {
    opts = opts || {};
    const exps = tree.experiments || (tree.experiments = {});
    const first = !Object.keys(exps).length;
    let id;
    if (w.mode === 'edit') { id = w.expId; if (!exps[id]) return null; }
    else if (w.repeatOf && exps[w.repeatOf]) id = makeRepeat(tree, w.repeatOf);
    else id = addExperiment(tree, { name: String(w.name || '').trim() || 'New experiment' });
    const exp = exps[id];
    const rep = !!(exp.repeat_of && exps[exp.repeat_of]);
    const src = rep ? exps[exp.repeat_of] : null;
    exp.name = String(w.name || '').trim() || exp.name;
    ['hypothesis', 'toggle', 'test'].forEach((f) => {
      const v = String(w[f] == null ? '' : w[f]);
      if ((exp[f] || '') !== v) { exp[f] = v; markOverride(exp, f); }
    });
    /* key reads: a writer id becomes the experiment's own */
    const idMap = {}, have = new Set();
    const stem = String(id).replace(/^exp_/, '') || 'x';
    w.reads.forEach((k) => { if (!/^w_/.test(k.id)) have.add(k.id); });
    let n = 1;
    const reads = w.reads.map((k) => {
      let rid = k.id;
      if (/^w_/.test(rid)) { do { rid = 'kr_' + stem + '_' + (n++); } while (have.has(rid)); have.add(rid); }
      idMap[k.id] = rid;
      const out = Object.assign({}, k, { id: rid });
      ['unit', 'critical_value', 'critical_value_hi'].forEach((f) => { if (out[f] == null) out[f] = ''; });
      if (!out.direction) out.direction = '>=';
      return out;
    });
    const readsKey = (ks) => JSON.stringify(ks.map((k) => [k.id, k.name, k.unit, k.direction, String(k.critical_value), String(k.critical_value_hi || ''), k.statistic || null, k.readCount || null, k.source_kpi_gid || null]));
    if (!rep || readsKey(reads) !== readsKey(src.key_reads || [])) { exp.key_reads = reads; markOverride(exp, 'key_reads'); }
    /* results: a writer row keeps its result's id when it has one */
    const eff = effectiveRows(w.rows, w.reads);
    const old = {}; (exp.possible_results || []).forEach((r) => { old[r.id] = r; });
    const bySrc = {}; (exp.possible_results || []).forEach((r) => { if (r.source_result_id) bySrc[r.source_result_id] = r; });
    const crit = (row) => { const cs = []; w.reads.forEach((k) => { cellCriteria(idMap[k.id], row.cells[k.id] == null ? 'any' : row.cells[k.id]).forEach((c) => cs.push(c)); }); (row.extra || []).forEach((c) => cs.push(c)); return cs; };
    const results = [];
    eff.forEach((row) => {
      const was = old[row.id] || (row.src ? bySrc[row.src] : null);
      const r = was ? Object.assign({}, was) : { id: null, label: '', criteria: [], conclusion: '', accomplishments: [], next_experiment_ids: [], terminal: null };
      r.label = String(row.label || '').trim();
      r.conclusion = String(row.concl || '');
      r.criteria = crit(row);
      r.rowId = row.id;
      results.push(r);
    });
    const resKey = (rs) => JSON.stringify(rs.map((r) => [r.source_result_id || r.id, r.label, r.conclusion, r.criteria]));
    const srcRes = rep ? (src.possible_results || []).map((r) => ({ source_result_id: r.id, label: r.label || '', conclusion: r.conclusion || '', criteria: r.criteria || [] })) : null;
    if (rep && resKey(results) !== resKey(srcRes)) markOverride(exp, 'possible_results');
    if (!rep) markOverride(exp, 'possible_results');
    const ao = exp.actual_outcome;
    exp.possible_results = [];
    results.forEach((r) => {
      if (!r.id) r.id = newResultId(tree, id);
      const rowId = r.rowId; delete r.rowId;
      exp.possible_results.push(r);
      r._row = rowId;
    });
    if (ao && !isSentinel(ao.result_id) && !exp.possible_results.some((r) => r.id === ao.result_id)) exp.actual_outcome = null;
    /* what each result leads to; a new experiment named in the step is made and linked */
    const made = [], rowMap = {};
    exp.possible_results.forEach((r) => {
      const nx = w.next[r._row] || { k: 'open' };
      const er = eff.find((x) => x.id === r._row);
      (er ? er.members : [r._row]).forEach((m) => { rowMap[m] = r.id; });
      delete r._row;
      if (nx.k === 'new' && String(nx.name || '').trim()) {
        const nid = addExperiment(tree, { name: String(nx.name).trim() });
        made.push({ id: nid, code: exps[nid].code });
        setResultLink(tree, id, r.id, { kind: 'next', expId: nid });
      } else if (nx.k === 'exp' && exps[nx.id] && nx.id !== id) setResultLink(tree, id, r.id, { kind: 'next', expId: nx.id });
      else if (nx.k === 'end') setResultLink(tree, id, r.id, { kind: 'terminal', type: nx.t || 'target_achieved' });
      else setResultLink(tree, id, r.id, { kind: 'none' });
    });
    /* where it starts: the result it follows leads to it now */
    if (w.mode !== 'edit' && w.after && exps[w.after.exp]) setResultLink(tree, w.after.exp, w.after.res, { kind: 'next', expId: id });
    if (first || !tree.root_experiment_id || !exps[tree.root_experiment_id]) { if (!w.after) tree.root_experiment_id = tree.root_experiment_id && exps[tree.root_experiment_id] ? tree.root_experiment_id : id; }
    return { id: id, code: exp.code, made: made, reads: idMap, rows: rowMap };
  }
  /* a key the writer made with its own ids (a gap or an overlap left as it is), in the saved experiment's ids */
  const remapKey = (key, map) => String(key).split(/([:,|])/).map((t) => (Object.prototype.hasOwnProperty.call(map, t) ? map[t] : t)).join('');

  const core = {
    SCHEMA_VERSION, SENTINELS, isSentinel, enumerateEdges, childrenByParent, resolveParents, findRoots, effectiveRoot, selectedVia,
    computeReachability, resolveOutcome, traversedPath, terminalReached, branchState, buildGraphElements, toRenderElements,
    pushAudit, newExperimentId, suggestCode, newResultId, addExperiment, deleteExperiment, makeRepeat, relinkField, syncRepeats,
    addResult, removeResult, setResultLink, setExperimentField, setResultField, recordOutcome, recordOutcomePatch, clearOutcome,
    isResultObserved, addAccomplishment, removeAccomplishment, setAccomplishmentField, collectAccomplishments, normalizeTree,
    markOverride, OPS, opLabel, DIRS, critText, criteriaText, newKeyReadId, addKeyRead, removeKeyRead, setKeyReadField,
    addCriterion, removeCriterion, setCriterionField, setKeyReadStatus, validateTree, sampleTree, emptyTree, terminalTypes,
    lastAuditTs, currentExperiments, focusedSubgraph, buildFocusedTree, buildWaterfallModel, wfFitLabel, wfLabelLayout,
    etbApplyOp, etbEvalCriterion, etbMatchResults, etbCritText, fmt, STAT_SHORT, runTests, TESTS, todayISO, nowIso,
    cellOf, cellKey, cellText, condsText, cellCriteria, setCell, neverMatches, coverage, shortRead, unionCells, mixes, effectiveRows,
    rowsAsExp, templateFill, rowsFrom, nextFrom, applyWriter, krReady, remapKey
  };
  return { core: core, setClock: setClock };
})();

/* ============================================================================
   Calm layer: tree access, edits, layout. Everything below reads C.D through
   ctx (the shell's context) and writes only through C.mutate.
   ========================================================================== */
(function (E) {
  const X = E.core;
  const EXEC = APP !== 'sales';
  E.EXEC = EXEC;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

  /* ---------------------------------------------------------- words */
  E.STATUS = { planned: 'Planned', in_progress: 'In progress', complete: 'Complete' };
  E.STATUS_TONE = { planned: 'none', in_progress: 'info', complete: 'ok' };
  E.REACH = { active: 'Active', pending: 'Pending', not_pursued: 'Not pursued' };
  E.KIND_TONE = { success: 'ok', pause: 'warn', stop: 'bad' };
  E.statusWord = (s) => E.STATUS[s] || F.cap(String(s || 'planned').replace(/_/g, ' '));
  E.statusCls = (s) => 'st ' + F.tone(E.STATUS_TONE[s] || 'none');
  E.termTone = (term, types) => { const k = (types && term && types[term.type] && types[term.type].kind) || 'stop'; return E.KIND_TONE[k] || 'bad'; };
  E.editor = (C) => String((C.state && C.state.etb_editor) || (C.D && C.D.me && C.D.me.name) || '');   // the audit name; the signed-in person until set
  /* the name is kept in this browser as today (localStorage etb_editor_v1); blocked storage keeps it for this visit (audit A2) */
  E.editorStored = () => { try { const ls = typeof window !== 'undefined' ? window.localStorage : null; return String((ls && ls.getItem('etb_editor_v1')) || ''); } catch (e) { return ''; } };
  E.setEditor = (C, name) => { const v = String(name == null ? '' : name).trim(); C.setState({ etb_editor: v }); try { const ls = typeof window !== 'undefined' ? window.localStorage : null; if (ls) { if (v) ls.setItem('etb_editor_v1', v); else ls.removeItem('etb_editor_v1'); } } catch (e) { /* this visit only */ } };
  E.time = (ms) => F.time(ms);
  E.isoTime = (iso) => { const t = Date.parse(iso || ''); return isFinite(t) ? F.stamp(t) : (iso || '—'); };

  /* ---------------------------------------------------------- trees */
  E.bagOf = (ctx) => { const d = ctx && ctx.doc; return d && d.etbTrees && ctx.objId ? d.etbTrees[ctx.objId] : null; };
  function viewOf(t) { const v = clone(t) || {}; if (!v.experiments || typeof v.experiments !== 'object') v.experiments = {}; X.normalizeTree(v); X.syncRepeats(v); return v; }
  E.viewOf = viewOf;
  /* every tree on the selected objective, normalised copies for display (memoised per render) */
  E.trees = function (C, ctx) {
    return C.memo('etb.trees:' + (ctx.docKey || '') + ':' + (ctx.objId || ''), () => {
      const bag = E.bagOf(ctx);
      const w = RD.etbTreesOf(bag);
      const list = w.trees.map((t) => ({ tid: t.tid, name: t.name || 'Tree', title: t.title || '', view: viewOf(t) }));
      let active = list.find((x) => x.tid === w.activeTid) || list[0] || null;
      const virtual = !active;
      if (!active) {
        const v = X.emptyTree(ctx.objId || 'none'); v.project_id = ctx.objId || null;
        active = { tid: 't_main', name: 'Main', title: v.title, view: viewOf(v), virtual: true };
      }
      return { bag: bag || null, schema: w.schema, list: list, activeTid: active.tid, active: active, virtual: virtual };
    });
  };
  E.entry = function (C, ctx, tid) { const T = E.trees(C, ctx); if (!tid || tid === T.activeTid) return T.active; return T.list.find((x) => x.tid === tid) || null; };

  /* the live tree inside the document; creates the container (and a 'Main' tree) when asked */
  E.live = function (D, ctx, tid, create) {
    const doc = D.docs[ctx.docKey];
    if (!doc || !ctx.objId) return null;
    if (!doc.etbTrees || typeof doc.etbTrees !== 'object') doc.etbTrees = {};
    let bag = doc.etbTrees[ctx.objId];
    if (!bag) {
      if (!create) return null;
      const t = X.emptyTree(ctx.objId); t.project_id = ctx.objId; t.tid = 't_main'; t.name = 'Main';
      doc.etbTrees[ctx.objId] = { schema: 2, trees: [t], activeTid: 't_main' };
      return (!tid || tid === 't_main') ? t : null;
    }
    if (!Array.isArray(bag.trees)) {           // schema 1: wrap once, keeping every field (RD.etbTreesOf rule)
      const w = RD.etbTreesOf(bag);
      doc.etbTrees[ctx.objId] = { schema: 2, trees: w.trees, activeTid: w.activeTid };
      bag = doc.etbTrees[ctx.objId];
    } else if (bag.schema !== 2) bag.schema = 2;
    const want = tid || RD.etbTreesOf(bag).activeTid;
    return bag.trees.find((t) => t && t.tid === want) || null;
  };

  /* KPI pool and the objective's linkable KPIs (today's allKpisPool / hubProjectKpis). allKpisPool also holds the
     in-scope spec targets, which give a spec-linked KPI its name, unit and direction ("H₂ in O₂", not the stored
     "H₂ in O₂ crossover"), so take the KPI module's copy of it; this doc + the portfolio is the fallback (audit A2) */
  E.pool = (C, ctx) => C.memo('etb.pool:' + ctx.docKey, () => {
    try { if (typeof KPI !== 'undefined' && KPI && typeof KPI.pool === 'function') { const p = KPI.pool(C, ctx); if (Array.isArray(p)) return p; } } catch (e) { /* fall back below */ }
    return ((ctx.doc && ctx.doc.kpis) || []).concat((ctx.P && ctx.P.kpis) || []);
  });
  E.kpiById = (C, ctx, id) => E.pool(C, ctx).find((k) => k.id === id) || null;
  function linkRank(k) { const h = k.hostType; if (h === 'initiative' || h === 'milestone') return 5; if (h === 'product') return 4; if (h === 'component') return 3; if (h === 'keyResult') return 2; if (h === 'stageGate') return 1; return 0; }
  const GROUP = { 5: 'Initiative', 4: 'Product', 3: 'Component', 2: 'Key results', 1: 'Stage-gates' };
  E.kpiHostLabel = function (ctx, k) {
    const doc = ctx.doc || {};
    if (k.hostType === 'keyResult') { const krs = (doc.keyResults || []).filter((x) => x.objectiveId === ctx.objId); const i = krs.findIndex((x) => x.id === k.hostId); const kr = krs[i] || (doc.keyResults || []).find((x) => x.id === k.hostId); return { short: (i >= 0 && krs[i].trackingType === 'milestone') ? 'KR-M' + krs.slice(0, i + 1).filter((x) => x.trackingType === 'milestone').length : 'KR' + (i >= 0 ? (i + 1) : ''), long: 'Key result ' + (i >= 0 ? (i + 1) : '') + (kr ? ': ' + (kr.statement || kr.id) : '') }; }
    if (k.hostType === 'stageGate') { const g = (doc.stageGates || []).find((x) => x.id === k.hostId); const nm = (g && (g.name || g.gate_id)) || k.hostId; return { short: 'gate ' + nm, long: 'Stage-gate: ' + nm }; }
    return { short: k.hostType || 'KPI', long: k.hostType || 'KPI' };
  };
  E.projectKpis = function (C, ctx) {
    return C.memo('etb.pk:' + ctx.docKey + ':' + ctx.objId, () => {
      const AK = E.pool(C, ctx), out = [], seen = {};
      AK.forEach((k) => {
        if (k.objectiveId !== ctx.objId || k.hostType === 'task' || k.pull || (Array.isArray(k.calc) && k.calc.length) || seen[k.id]) return; seen[k.id] = 1;   // a pulled KPI takes no readings (mods/pull), nor an order's area or volume (worked out)
        const dir = RD.kpiDirection(k, AK);
        const lab = E.kpiHostLabel(ctx, k);
        out.push({ gid: k.id, name: (RD.kpiName(k, AK) || k.id), unit: (RD.kpiUnit(k, AK) || ''), direction: ((dir === 'down' || dir === 'decrease') ? '<=' : '>='), label: lab.long, short: lab.short, group: GROUP[linkRank(k)] || 'Other', target: typeof RD.effTarget === 'function' ? RD.effTarget(k, AK) : (k.target == null ? null : k.target) });
      });
      return out;
    });
  };
  /* a key read linked to a KPI starts from the KPI's target: its direction and pass value (or the band, for a range) */
  E.kpiRead = function (p, id) {
    const t = p.target, num = (v) => (v == null || v === '' ? '' : String(v));
    const k = { id: id, source_kpi_gid: p.gid, name: p.name || '', unit: p.unit || '', direction: p.direction || '>=', critical_value: '', critical_value_hi: '' };
    if (t && typeof t === 'object') {
      if (t.lo != null && t.hi != null && EXEC) Object.assign(k, { direction: 'range', critical_value: num(t.lo), critical_value_hi: num(t.hi) });
      else if (t.lo != null) Object.assign(k, { direction: '>=', critical_value: num(t.lo) });
      else if (t.hi != null) Object.assign(k, { direction: '<=', critical_value: num(t.hi) });
    } else k.critical_value = num(t);
    return k;
  };
  /* linked key reads show the KPI's name and unit (today's refreshLinkedKeyRead) */
  E.linkInfo = function (C, ctx, k) {
    if (!k || !k.source_kpi_gid) return { custom: true, name: (k && k.name) || '', unit: (k && k.unit) || '' };
    const p = E.projectKpis(C, ctx).find((x) => x.gid === k.source_kpi_gid);
    if (p) return { linked: true, name: p.name, unit: p.unit, label: p.label, short: p.short };
    return { unlinked: true, name: k.name || '', unit: k.unit || '' };
  };
  E.krName = (C, ctx, k) => E.linkInfo(C, ctx, k).name || k.id;
  E.krUnit = (C, ctx, k) => E.linkInfo(C, ctx, k).unit || '';
  /* critText with the KPI-following name/unit */
  E.krCrit = (C, ctx, k) => X.critText(Object.assign({}, k, { unit: E.krUnit(C, ctx, k) }));
  E.krCtx = (C, ctx, exp) => ({ kpis: E.pool(C, ctx), execDocs: ctx.em, experiment: exp });
  E.krKpi = (C, ctx, k) => (k && k.source_kpi_gid ? E.kpiById(C, ctx, k.source_kpi_gid) : null);
  E.krStat = (C, ctx, k) => RD.keyReadStat(k || {}, E.krKpi(C, ctx, k));
  E.krCurrent = function (C, ctx, exp, k) { try { return RD.keyReadCurrent(k, E.krCtx(C, ctx, exp)); } catch (e) { return { n: 0, value: null, values: [], complete: false, stat: { statistical: false }, sample: { expected: null }, summary: null }; } };
  /* status follows the data: an outcome means complete, a hand-set status is kept, any measurement means in progress */
  E.derivedStatus = function (C, ctx, exp) {
    if (!exp) return 'planned';
    if (exp.actual_outcome) return 'complete';
    if ((exp.status || 'planned') !== 'planned') return exp.status;
    if (!EXEC) return exp.status || 'planned';
    let any = false; (exp.key_reads || []).forEach((k) => { if (E.krCurrent(C, ctx, exp, k).n) any = true; });
    return any ? 'in_progress' : 'planned';
  };
  E.current = function (entry) { if (!entry) return []; const v = entry.view; const reach = X.computeReachability(v); return X.currentExperiments(v, reach).map((id) => v.experiments[id]).filter(Boolean); };
  E.range = function (entry) {
    const exps = E.current(entry);
    if (!exps.length) return { min: 0, max: 0, unplanned: false, capped: false, text: '0–0' };
    let mn = null, mx = 0, un = false, cap = false;
    exps.forEach((e) => { let r; try { r = RD.nextStepRange(entry.view, e.id); } catch (err) { r = { min: 0, max: 0 }; } if (mn === null || r.min < mn) mn = r.min; if (r.max > mx) mx = r.max; if (r.unplanned) un = true; if (r.capped) cap = true; });
    mn = mn || 0;
    return { min: mn, max: mx, unplanned: un, capped: cap, text: mn + '–' + (cap ? mx + '+' : mx) };
  };

  /* ---------------------------------------------------------- edits */
  function refreshLinked(C, ctx, t) {
    const pk = {}; E.projectKpis(C, ctx).forEach((k) => { pk[k.gid] = k; });
    Object.values(t.experiments || {}).forEach((exp) => (exp.key_reads || []).forEach((k) => {
      const p = k && k.source_kpi_gid ? pk[k.source_kpi_gid] : null;
      if (p) { if (p.name != null && k.name !== p.name) k.name = p.name; if (p.unit != null && k.unit !== p.unit) k.unit = p.unit; }
    }));
  }
  /* ETB.edit: change ONE tree in its slot. fn(tree, D) returns false to abort. */
  E.edit = function (C, ctx, tid, fn, opts) {
    E.setClock(C);
    const ok = C.mutate((D) => {
      const t = E.live(D, ctx, tid, true);
      if (!t) return false;
      const r = fn(t, D);
      if (r === false) return false;
      X.normalizeTree(t); X.syncRepeats(t); refreshLinked(C, ctx, t);
      return r;
    }, opts);
    if (ok) E.touch(C, ctx, 'savedAt');
    return ok;
  };
  E.touch = function (C, ctx, field) {
    const io = Object.assign({}, C.state.etb_io || {});
    const cur = Object.assign({}, io[ctx.objId] || {});
    if (field === 'loadedAt') { cur.loadedAt = C.now(); cur.savedAt = null; } else cur.savedAt = C.now();
    io[ctx.objId] = cur;
    C.setState({ etb_io: io });
  };
  /* container-level edits (never replace the container with a bare tree) */
  function container(D, ctx, create) {
    const doc = D.docs[ctx.docKey]; if (!doc || !ctx.objId) return null;
    if (!doc.etbTrees || typeof doc.etbTrees !== 'object') doc.etbTrees = {};
    const bag = doc.etbTrees[ctx.objId];
    if (!bag && !create) return null;
    if (!bag) { doc.etbTrees[ctx.objId] = { schema: 2, trees: [], activeTid: null }; return doc.etbTrees[ctx.objId]; }
    if (!Array.isArray(bag.trees)) { const w = RD.etbTreesOf(bag); doc.etbTrees[ctx.objId] = { schema: 2, trees: w.trees, activeTid: w.activeTid }; }
    const b = doc.etbTrees[ctx.objId]; b.schema = 2;
    if (!b.activeTid || !b.trees.some((t) => t && t.tid === b.activeTid)) b.activeTid = b.trees[0] ? b.trees[0].tid : null;
    return b;
  }
  E.container = container;
  E.setActive = function (C, ctx, tid) {
    const ro = C.isRo();
    return C.mutate((D) => { const b = container(D, ctx, false); if (!b || !b.trees.some((t) => t.tid === tid)) return false; if (b.activeTid === tid) return false; b.activeTid = tid; }, ro ? { quiet: true, allowRo: true } : {});
  };
  E.newTid = (b) => { let i = (b && b.trees ? b.trees.length : 0) + 1, id; const have = new Set(((b && b.trees) || []).map((t) => t.tid)); do { id = 't_' + (i++).toString(36) + Math.random().toString(36).slice(2, 6); } while (have.has(id)); return id; };
  E.addTree = function (C, ctx, name) {
    E.setClock(C);
    let made = null;
    const ok = C.mutate((D) => {
      const b = container(D, ctx, true); if (!b) return false;
      const t = X.emptyTree(ctx.objId + ':' + (b.trees.length + 1)); t.project_id = ctx.objId;
      t.tid = E.newTid(b);
      const nm = String(name == null ? '' : name).trim();
      t.name = nm || ('Tree ' + (b.trees.length + 1));
      t.title = t.name;
      b.trees = b.trees.concat([t]); b.activeTid = t.tid; made = t;
    }, { msg: 'Logic tree created.' });
    return ok ? made : null;
  };
  E.renameTree = function (C, ctx, tid, name) {
    const nm = String(name == null ? '' : name).trim();
    if (!nm) return false;
    return C.mutate((D) => { const b = container(D, ctx, false); const t = b && b.trees.find((x) => x.tid === tid); if (!t || t.name === nm) return false; t.name = nm; }, { msg: 'Logic tree renamed.' });
  };
  E.reorderTrees = function (C, ctx, order) {
    if (!Array.isArray(order)) return false;
    return C.mutate((D) => {
      const b = container(D, ctx, false); if (!b) return false;
      const byId = {}; b.trees.forEach((t) => { byId[t.tid] = t; });
      const next = [];
      order.forEach((id) => { if (byId[id]) { next.push(byId[id]); delete byId[id]; } });
      b.trees.forEach((t) => { if (byId[t.tid]) next.push(t); });
      if (next.length !== b.trees.length) return false;
      b.trees = next;
    });
  };
  E.treeImpact = function (C, ctx, tid) {
    const T = E.trees(C, ctx); const e = T.list.find((x) => x.tid === tid);
    const out = { experiments: 0, linkedKpis: [], readings: 0, isLast: T.list.length <= 1, isActive: T.activeTid === tid };
    if (!e) return out;
    const exps = e.view.experiments || {}; const ids = Object.keys(exps); out.experiments = ids.length;
    const kpiIds = {}; ids.forEach((id) => ((exps[id] || {}).key_reads || []).forEach((k) => { if (k.source_kpi_gid) kpiIds[k.source_kpi_gid] = 1; }));
    out.linkedKpis = Object.keys(kpiIds);
    out.readings = ((ctx.doc && ctx.doc.kpiUpdates) || []).filter((u) => kpiIds[u.kpiId]).length;
    return out;
  };
  E.deleteTree = function (C, ctx, tid) {
    const e = E.trees(C, ctx).list.find((x) => x.tid === tid), n = E.treeImpact(C, ctx, tid).experiments;
    return C.mutate((D) => {
      const b = container(D, ctx, false); if (!b || b.trees.length <= 1) return false;
      const keep = b.trees.filter((t) => t.tid !== tid); if (keep.length === b.trees.length) return false;
      if (b.activeTid === tid) b.activeTid = keep[0].tid;
      b.trees = keep;
    }, UNDO.gone(UNDO.q((e && e.name) || 'Tree'), UNDO.its([[n, 'experiment']])));
  };

  /* open an experiment: the read-only detail view when it has an outcome, otherwise the editor */
  E.open = function (C, ctx, tid, expId, opts) {
    opts = opts || {};
    const entry = E.entry(C, ctx, tid); const exp = entry && entry.view.experiments[expId];
    if (!exp) return;
    /* an experiment with only a name opens in the writer (December 9) */
    if (!opts.edit && !exp.actual_outcome && !C.isRo() && typeof E.written === 'function' && !E.written(exp)) { E.openWriterOn(C, ctx, entry.tid, expId, { push: !!opts.push }); return; }
    const kind = (exp.actual_outcome && !opts.edit) ? 'etb.detail' : 'etb.exp';
    const fn = opts.push ? 'pushSheet' : 'openSheet';
    C[fn](kind, { tid: entry.tid, expId: expId }, { f: {} });
  };
  /* a Not decided in the graph opens the experiment's sheet at that result, its Leads to open; after an
     unanticipated outcome, the sheet, where that outcome's Leads to is */
  E.openLead = function (C, ctx, tid, expId, resultId, sentinel) {
    if (sentinel) { E.open(C, ctx, tid, expId, { edit: true }); return; }
    C.openSheet('etb.exp', { tid: tid, expId: expId }, { f: {}, hl: resultId });
    if (!C.isRo()) C.setState({ menu: 'etb.lead:' + expId + ':' + resultId });
  };
  /* a result pill in the graph opens the experiment's sheet with that result's row picked out */
  E.openResult = function (C, ctx, tid, expId, resultId) { C.openSheet('etb.exp', { tid: tid, expId: expId }, { f: {}, hl: resultId }); };

  /* ---------------------------------------------------------- inline fields (commit on blur / Enter) */
  E.fkey = (k) => String(k).replace(/[^A-Za-z0-9_-]/g, '_');
  E.field = function (C, key, current, commit, opts) {
    opts = opts || {};
    key = E.fkey(key);
    const sh = C.sheet(); const fd = (sh && sh.d && sh.d.f) || {};
    const cur = current == null ? '' : String(current);
    const has = hasOwn(fd, key);
    const v = has ? String(fd[key]) : cur;
    const drop = () => { const s = C.sheet(); if (!s) return; const f2 = Object.assign({}, (s.d && s.d.f) || {}); delete f2[key]; C.setDraft({ f: f2 }); };
    const commitNow = () => { const s = C.sheet(); const f2 = (s && s.d && s.d.f) || {}; if (!hasOwn(f2, key)) return; const nv = String(f2[key]); drop(); if (nv !== cur) commit(nv); };
    return {
      v: v,
      set: (e) => { const val = e && e.target ? e.target.value : e; const s = C.sheet(); if (!s) return; const f2 = Object.assign({}, (s.d && s.d.f) || {}); f2[key] = val == null ? '' : String(val); C.setDraft({ f: f2 }); },
      commit: commitNow,
      key: (e) => {
        if (e.key === 'Enter' && !opts.multi) { if (e.preventDefault) e.preventDefault(); commitNow(); }
        else if (e.key === 'Escape') { if (e.preventDefault) e.preventDefault(); drop(); if (opts.escClose !== false) C.dismissSheet(e); }
      }
    };
  };
  /* a change to how a sheet looks (a row picked out, a picker or a menu opened, a message): it moves the sheet's
     baseline with it, so closing doesn't ask to discard what is already saved. Typing stays a change. */
  E.viewDraft = function (C, patch) {
    const st = (C.state.sheets || []).slice(); if (!st.length) return;
    const top = st[st.length - 1];
    const nd = Object.assign({}, top.d, patch);
    let base = {}; try { base = JSON.parse(top.d0 || '{}') || {}; } catch (e) { base = {}; }
    const b = {}; Object.keys(nd).forEach((k) => { if (hasOwn(patch, k)) b[k] = patch[k]; else if (hasOwn(base, k)) b[k] = base[k]; });
    st[st.length - 1] = Object.assign({}, top, { d: nd, d0: JSON.stringify(b), err: '' });
    C.setState({ sheets: st });
  };
  E.sel = function (value, options, onPick) {
    return { v: value == null ? '' : String(value), opts: options.map((o) => ({ v: String(o.value), label: String(o.label) })), on: (e) => onPick(e && e.target ? e.target.value : e) };
  };

  /* ---------------------------------------------------------- graph layout (template-drawn) */
  function wrapLines(text, maxPx, charPx) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = []; let cur = '';
    for (const w of words) { const trial = cur ? cur + ' ' + w : w; if (!cur || trial.length * charPx <= maxPx) cur = trial; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    return lines;
  }
  function nodeDims(label, fontPx, maxTextPx, extraW) {
    const charPx = fontPx * 0.6, lineH = Math.round(fontPx * 1.36), padX = 11, padY = 7;
    let lines = []; for (const part of String(label || '').split('\n')) lines = lines.concat(wrapLines(part, maxTextPx, charPx));
    if (!lines.length) lines = [''];
    const widest = Math.max(fontPx, ...lines.map((l) => l.length * charPx));
    return { w: Math.round(Math.max(46, Math.min(maxTextPx, Math.ceil(widest)) + padX * 2 + (extraW || 0))), h: Math.round(Math.max(28, lines.length * lineH + padY * 2)) };
  }
  /* a tidy top-down layout of the render elements (the label-pill transform), like dagre TB */
  E.layout = function (R, opts) {
    opts = opts || {};
    const NODESEP = opts.nodeSep || 22, RANKSEP = opts.rankSep || 26, PAD = opts.pad || 16;
    const nodes = R.nodes.map((n) => n.data), edges = R.edges.map((e) => e.data);
    const byId = {}; nodes.forEach((n) => { byId[n.id] = n; });
    const dim = {};
    nodes.forEach((n) => {
      if (n.kind === 'experiment') dim[n.id] = nodeDims((n.code || n.id) + '\n' + (n.name || ''), 12, 150, n.repeat ? 14 : 0);
      else if (n.kind === 'edgelabel') dim[n.id] = nodeDims(n.text || n.label, 11, 150, n.acc ? 16 : 0);
      else dim[n.id] = nodeDims(n.label, 11, 120);
    });
    const kids = {}, indeg = {};
    edges.forEach((e) => { if (!byId[e.source] || !byId[e.target]) return; (kids[e.source] = kids[e.source] || []); if (kids[e.source].indexOf(e.target) < 0) kids[e.source].push(e.target); indeg[e.target] = (indeg[e.target] || 0) + 1; });
    const visited = {}, depth = {}, tk = {}, forest = [];
    function dfs(id, d) { visited[id] = 1; depth[id] = d; tk[id] = []; (kids[id] || []).forEach((c) => { if (!visited[c]) { tk[id].push(c); dfs(c, d + 1); } }); }
    nodes.forEach((n) => { if (!indeg[n.id] && !visited[n.id]) { forest.push(n.id); dfs(n.id, 0); } });
    nodes.forEach((n) => { if (!visited[n.id]) { forest.push(n.id); dfs(n.id, 0); } });
    const sw = {};
    function width(id) { let s = 0; tk[id].forEach((c, i) => { s += width(c) + (i ? NODESEP : 0); }); sw[id] = Math.max(dim[id].w, s); return sw[id]; }
    forest.forEach(width);
    const rankH = []; nodes.forEach((n) => { const d = depth[n.id]; rankH[d] = Math.max(rankH[d] || 0, dim[n.id].h); });
    const rankY = []; let y = PAD; for (let d = 0; d < rankH.length; d++) { rankY[d] = y + (rankH[d] || 0) / 2; y += (rankH[d] || 0) + RANKSEP; }
    const pos = {};
    function place(id, left) { const w = sw[id]; pos[id] = { x: left + w / 2, y: rankY[depth[id]] }; let kw = 0; tk[id].forEach((c, i) => { kw += sw[c] + (i ? NODESEP : 0); }); let cx = left + (w - kw) / 2; tk[id].forEach((c) => { place(c, cx); cx += sw[c] + NODESEP; }); }
    let x0 = PAD; forest.forEach((r) => { place(r, x0); x0 += sw[r] + NODESEP * 2; });
    const offs = opts.offsets || {};
    Object.keys(offs).forEach((id) => { if (pos[id]) { pos[id] = { x: pos[id].x + (Number(offs[id].dx) || 0), y: pos[id].y + (Number(offs[id].dy) || 0) }; } });
    let minX = Infinity, minY = Infinity, maxX = 0, maxY = 0;
    nodes.forEach((n) => { const p = pos[n.id], d = dim[n.id]; minX = Math.min(minX, p.x - d.w / 2); minY = Math.min(minY, p.y - d.h / 2); maxX = Math.max(maxX, p.x + d.w / 2); maxY = Math.max(maxY, p.y + d.h / 2); });
    if (!nodes.length) { minX = 0; minY = 0; }
    const sx = minX < PAD ? PAD - minX : 0, sy = minY < PAD ? PAD - minY : 0;
    if (sx || sy) Object.keys(pos).forEach((id) => { pos[id] = { x: pos[id].x + sx, y: pos[id].y + sy }; });
    const W = Math.max(120, Math.round(maxX + sx + PAD)), H = Math.max(60, Math.round(maxY + sy + PAD));
    const r1 = (v) => Math.round(v * 10) / 10;
    const paths = edges.filter((e) => pos[e.source] && pos[e.target]).map((e) => {
      const a = pos[e.source], b = pos[e.target], da = dim[e.source], db = dim[e.target];
      const x1 = r1(a.x), y1 = r1(a.y + da.h / 2), x2 = r1(b.x), y2 = r1(b.y - db.h / 2);
      let d;
      if (y2 > y1 + 6) { const my = r1(y1 + (y2 - y1) / 2); d = 'M' + x1 + ' ' + y1 + ' V' + my + ' H' + x2 + ' V' + y2; }
      else { const ox = r1(Math.max(a.x + da.w / 2, b.x + db.w / 2) + 16); d = 'M' + x1 + ' ' + y1 + ' V' + r1(y1 + 10) + ' H' + ox + ' V' + r1(y2 - 10) + ' H' + x2 + ' V' + y2; }
      return { id: e.id, d: d, bs: e.branchState || 'pending', arrow: !e.noArrow };
    });
    return { nodes: nodes, pos: pos, dim: dim, paths: paths, W: W, H: H };
  };
  E.fitZoom = (W, H, aw, ah, max) => K.clamp(Math.min(aw / Math.max(W, 1), ah / Math.max(H, 1)), 0.2, max || 1.25);
  /* graph model shared by the editor's Graph view and the current-step mini graphs */
  E.graphParts = function (view, expIds) {
    const reach = X.computeReachability(view);
    const src = expIds ? X.buildFocusedTree(view, expIds) : view;
    const ge = X.buildGraphElements(src, reach);
    return X.toRenderElements(ge.nodes, ge.edges);
  };
  E.nodeBox = function (n, L, types) {
    const p = L.pos[n.id], d = L.dim[n.id];
    const st = 'left:' + Math.round(p.x - d.w / 2) + 'px;top:' + Math.round(p.y - d.h / 2) + 'px;width:' + d.w + 'px;height:' + d.h + 'px';
    const o = { id: n.id, kind: n.kind, style: st, isExp: n.kind === 'experiment', isTerm: n.kind === 'terminal', isNonext: n.kind === 'nonext', isPill: n.kind === 'edgelabel', code: '', name: '', text: '', repeat: false, acc: false, aria: '' };
    if (n.kind === 'experiment') {
      o.code = n.code || n.id; o.name = n.name || ''; o.repeat = !!n.repeat;
      o.cls = 'etb-gn k-exp st-' + (n.status || 'planned') + ' r-' + (n.reach || 'pending');
      o.aria = o.code + ' ' + o.name + (o.repeat ? ', repeat run' : '') + ', ' + E.statusWord(n.status) + (n.reach ? ', ' + E.REACH[n.reach] : '');   /* the repeat icon is decorative; the name says it (audit A2) */
    } else if (n.kind === 'terminal') {
      o.text = n.label; o.cls = 'etb-gn k-term t-' + (n.termType || 'halt') + ' b-' + (n.branchState || 'pending');
      o.aria = 'Terminal: ' + n.label;
    } else if (n.kind === 'nonext') {
      o.text = 'Not decided'; o.cls = 'etb-gn k-nonext b-' + (n.branchState || 'pending');
      o.aria = 'Not decided: what happens after this result';
    } else {
      o.text = n.text || n.label; o.acc = !!n.acc; o.cls = 'etb-gn k-pill b-' + (n.branchState || 'pending') + (n.accRealized ? ' acc-done' : '') + (n.observed ? ' obs' : '');
      o.aria = 'Result ' + o.text + (n.acc ? ', clears a stage-gate' : '');
    }
    return o;
  };
})(ETB);

/* ============================================================================
   View models
   ========================================================================== */
(function (E) {
  const X = E.core;
  const EXEC = E.EXEC;
  const noop = () => {};
  const DIRS_APP = EXEC ? X.DIRS : X.DIRS.filter((d) => d.value !== 'range');   // Sales has no "between"
  const STAT_OPTS = [{ value: '', label: 'Single value' }, { value: 'average', label: 'Average' }, { value: 'median', label: 'Median' }, { value: 'stddev', label: 'Std dev' }, { value: 'cv', label: 'CV' }, { value: 'range', label: 'Range' }, { value: 'max', label: 'Max' }, { value: 'min', label: 'Min' }];
  const VIEWS = [['outline', 'Outline'], ['graph', 'Graph'], ['waterfall', 'Waterfall'], ['json', 'JSON'], ['tests', 'Tests']];
  const MON = F.MON;
  const r1 = (v) => (Math.round(v * 10) / 10);

  /* this objective's gates, numbered SG-A1 like the Stage-gates tab (today's picker used SG<n>) */
  function gateOptions(ctx) {
    const doc = ctx.doc || {};
    const chip = (g) => { try { return (typeof GATES !== 'undefined' && GATES.label) ? String(GATES.label(doc, g.id) || '') : ''; } catch (e) { return ''; } };
    const rows = (doc.stageGates || []).filter((g) => g && g.objectiveId === ctx.objId).map((g) => ({ g: g, c: chip(g) }));
    rows.sort((a, b) => a.c.localeCompare(b.c, undefined, { numeric: true }) || String(a.g.name || '').localeCompare(String(b.g.name || '')));
    return [{ value: '', label: 'Choose a stage-gate' }].concat(rows.map((r) => ({ value: r.g.id, label: (r.c && r.c !== r.g.id ? r.c + ' ' : '') + (r.g.name || r.g.id) })));
  }
  function leadOptions(view, expId, withNew) {
    const types = view.terminal_types || {};
    const o = [{ value: 'none', label: 'Not decided yet' }];
    Object.keys(types).forEach((tk) => o.push({ value: 'term:' + tk, label: 'Terminal: ' + (types[tk].label || tk) }));
    Object.keys(view.experiments).filter((id) => id !== expId).forEach((id) => o.push({ value: 'exp:' + id, label: 'Go to ' + (view.experiments[id].code || id) }));
    if (withNew) { o.push({ value: 'new', label: 'Create a new experiment as the next step' }); o.push({ value: 'repeat', label: 'Run a repeat (linked copy)' }); }
    return o;
  }
  function termPill(term, types) { return { text: (term && (term.label || term.type)) || '', cls: 'st ' + F.tone(E.termTone(term, types)) }; }
  /* criteria as plain lines ("Cell voltage: hit (≤ 1.85 V)") */
  function critLines(C, ctx, res, krs) {
    return (Array.isArray(res.criteria) ? res.criteria : []).map((c) => {
      const k = krs.find((x) => x.id === c.key_read_id);
      const name = k ? E.krName(C, ctx, k) : (c.key_read_id || 'No key read chosen');
      if (typeof c.status === 'string') return { text: name + ': ' + (c.status === 'hit' ? 'hit' : 'miss') + (k ? ' (' + E.krCrit(C, ctx, k) + ')' : '') };
      const unit = k ? E.krUnit(C, ctx, k) : '';
      return { text: name + ' ' + X.opLabel(c.op) + ' ' + (c.value == null ? '' : c.value) + (unit ? ' ' + unit : '') };
    });
  }
  function nextInfo(view, res, types) {
    const nextId = (res.next_experiment_ids || [])[0];
    if (res.terminal) { const p = termPill(res.terminal, types); return { isTerm: true, termText: p.text, termCls: p.cls, isExp: false, isNone: false, code: '', name: '' }; }
    if (nextId) { const t = view.experiments[nextId]; return { isTerm: false, termText: '', termCls: '', isExp: true, isNone: false, code: t ? (t.code || nextId) : nextId, name: t ? (t.name || '') : 'missing experiment' }; }
    return { isTerm: false, termText: '', termCls: '', isExp: false, isNone: true, code: '', name: '' };
  }

  /* ---------------------------------------------------------- status line */
  function statusVM(C, ctx, T, entry) {
    const view = entry.view;
    const reach = X.computeReachability(view);
    const counts = { active: 0, pending: 0, not_pursued: 0 };
    Object.values(reach).forEach((v) => { if (counts[v] != null) counts[v]++; });
    const issues = X.validateTree(view);
    const errs = issues.filter((i) => i.level === 'error').length, warns = issues.filter((i) => i.level === 'warning').length;
    const term = X.terminalReached(view);
    const n = Object.keys(view.experiments || {}).length;
    const io = (C.state.etb_io || {})[ctx.objId] || {};
    return {
      title: view.title || 'Untitled',
      count: F.plural(n, 'experiment'),
      reach: counts.active + ' active, ' + counts.pending + ' pending, ' + counts.not_pursued + ' not pursued',
      outcome: term.reached ? 'Outcome so far: ' + term.label : 'Plan in progress',
      hasIssues: errs + warns > 0,
      issues: (errs ? F.plural(errs, 'error') : 'No errors') + (warns ? ', ' + F.plural(warns, 'warning') : ''),
      issuesCls: errs ? 'lnk bad' : 'lnk',
      openIssues: () => C.openSheet('etb.issues', { tid: entry.tid }, {}),
      stored: 'Stored in ' + (ctx.docKey || 'the division document') + (io.savedAt ? ', saved ' + F.time(io.savedAt) : io.loadedAt ? ', loaded ' + F.time(io.loadedAt) : ''),
      errs: errs, warns: warns
    };
  }

  /* ---------------------------------------------------------- outline */
  function outlineVM(C, ctx, entry) {
    const view = entry.view, exps = view.experiments || {}, types = view.terminal_types || {};
    const ids = Object.keys(exps);
    if (!ids.length) return { empty: true, noRoot: false, hasStory: false, story: [], hasAcc: false, accOpen: false, accSum: '', acc: [], toggleAcc: noop, items: [] };
    const root = X.findRoots(view).root;
    const reach = X.computeReachability(view);
    const story = root ? X.traversedPath(view).map((s, i) => {
      const tp = s.terminal ? termPill(s.terminal, types) : null;
      return { item: 'exp:' + ctx.objId + '|' + entry.tid + '|' + s.experimentId, first: i === 0, notFirst: i > 0, code: s.code || s.experimentId, result: s.pending ? 'Awaiting result' : (s.resultLabel || ''), pending: !!s.pending, hasTerm: !!tp, term: tp ? tp.text : '', termCls: tp ? tp.cls : '', open: () => E.open(C, ctx, entry.tid, s.experimentId) };
    }) : [];
    const accAll = X.collectAccomplishments(view);
    const cleared = accAll.filter((a) => a.realized).length;
    const accOpen = !!C.state.etb_accOpen;
    const items = [];
    const visited = new Set();
    const indent = (d) => 'margin-left:' + Math.min(d, 8) * 22 + 'px';
    function node(eid, depth) {
      const exp = exps[eid];
      if (!exp) { items.push({ isNode: false, isResult: false, isNote: true, isHead: false, indent: indent(depth), note: 'Missing experiment: ' + eid }); return; }
      if (visited.has(eid)) { items.push({ isNode: false, isResult: false, isNote: true, isHead: false, indent: indent(depth), note: 'Already shown above: ' + (exp.code || eid) }); return; }
      visited.add(eid);
      const r = reach[eid];
      const ao = exp.actual_outcome; const out = X.resolveOutcome(exp);
      let outcome = '';
      if (ao) {
        if (out.kind === 'sentinel') outcome = 'Outcome: ' + (ao.result_id === 'other' ? 'unanticipated' : 'inconclusive') + (ao.note ? '. ' + ao.note : '') + (out.conclusion ? '. Conclusion: ' + out.conclusion : '');
        else outcome = 'Outcome: ' + (out.label || ao.result_id) + (ao.recorded_date ? ', recorded ' + ao.recorded_date : '') + (ao.recorded_by ? ' by ' + ao.recorded_by : '');
      }
      const src = exp.repeat_of ? exps[exp.repeat_of] : null;
      items.push({
        isNode: true, isResult: false, isNote: false, isHead: false, indent: indent(depth), key: 'ol-' + eid, item: 'exp:' + ctx.objId + '|' + entry.tid + '|' + eid,
        cls: 'etb-on r-' + (r || 'none'),
        code: exp.code || eid, name: exp.name || '', statusW: E.statusWord(exp.status || 'planned'), statusCls: E.statusCls(exp.status || 'planned'),
        hasReach: !!r, reachW: r ? E.REACH[r] : '',
        isRepeat: !!exp.repeat_of, repeatOf: 'Repeat of ' + ((src && src.code) || exp.repeat_of || ''),
        hasVerdict: !!exp.hypothesis_verdict, verdict: 'Hypothesis ' + (exp.hypothesis_verdict || ''),
        toWrite: !E.written(exp), hasCheck: E.written(exp) && E.toCheck(exp) > 0, checkText: E.toCheck(exp) + ' to check',
        hasHyp: !!exp.hypothesis, hyp: exp.hypothesis || '', hasTest: !!exp.test, test: exp.test || '',
        hasOutcome: !!ao, outcome: outcome, hasNotes: !!exp.notes, notes: exp.notes || '',
        open: () => E.open(C, ctx, entry.tid, eid)
      });
      (exp.possible_results || []).forEach((res) => {
        const observed = !!(ao && !X.isSentinel(ao.result_id) && ao.result_id === res.id);
        const nx = nextInfo(view, res, types);
        items.push({
          isNode: false, isResult: true, isNote: false, isHead: false, indent: indent(depth), key: 'olr-' + res.id,
          cls: 'etb-or' + (observed ? ' obs' : ''), label: res.label || res.id, observed: observed,
          crit: critLines(C, ctx, res, exp.key_reads || []),
          acc: (res.accomplishments || []).map((a) => ({ text: (observed ? 'Cleared: ' : 'Would clear: ') + (a.label || 'Unnamed gate'), cls: 'tag' + (observed ? ' etb-tag-ok' : '') })),
          hasAcc: (res.accomplishments || []).length > 0,
          hasConcl: !!res.conclusion, concl: res.conclusion || '', next: nx
        });
        const nextId = (res.next_experiment_ids || [])[0];
        if (nextId && exps[nextId]) node(nextId, depth + 1);
      });
      if (out && out.kind === 'sentinel' && out.nextId && exps[out.nextId]) node(out.nextId, depth + 1);
    }
    if (root) node(root, 0); else ids.forEach((id) => node(id, 0));
    const orphans = ids.filter((id) => !visited.has(id));
    if (orphans.length) {
      items.push({ isNode: false, isResult: false, isNote: false, isHead: true, indent: '', head: 'Unattached experiments', note: 'Not reachable from the root, usually a broken or missing next-step reference.' });
      orphans.forEach((id) => node(id, 0));
    }
    return {
      empty: false, noRoot: !root, hasStory: story.length > 0, story: story,
      hasAcc: accAll.length > 0, accOpen: accOpen, accSum: cleared + ' cleared, ' + (accAll.length - cleared) + ' would clear',
      toggleAcc: () => C.setState({ etb_accOpen: !accOpen }),
      acc: accAll.map((a) => ({ label: a.label || 'Unnamed gate', realized: a.realized, cls: 'st ' + (a.realized ? 't-ok' : 't-none'), meta: (a.realized ? 'Cleared by ' : 'Would be cleared by ') + a.exp_code + ', ' + a.result_label })),
      items: items
    };
  }

  /* ---------------------------------------------------------- full screen (October 22) */
  /* The logic tree can take the whole screen: the panel covers the window (etb-full: above the page, below sheets,
     dialogs and toasts, so an experiment still opens over it) and, where the browser allows it, the page goes full
     screen too. Leaving the browser's full screen (Esc) leaves this as well. The button ends it, and so does Escape
     inside the panel where the browser couldn't go full screen (a Confluence embed, a phone). Not remembered. */
  function setFull(C, on, e) {
    C.setState({ etb_full: !!on });
    const doc = e && e.currentTarget && e.currentTarget.ownerDocument;
    if (!doc) return;
    try {
      if (on) {
        const root = doc.documentElement;
        if (!doc.fullscreenEnabled || !root || typeof root.requestFullscreen !== 'function' || doc.fullscreenElement) return;
        const sync = () => {
          if (doc.fullscreenElement) { C.setState({ etb_fsAt: Date.now() }); return; }   // in: fit the graph to the screen
          doc.removeEventListener('fullscreenchange', sync);
          if (C.state.etb_full) C.setState({ etb_full: false });   // out (Esc): this goes too
        };
        doc.addEventListener('fullscreenchange', sync);
        const p = root.requestFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => doc.removeEventListener('fullscreenchange', sync));
      } else if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
        const p = doc.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (x) { /* the panel still fills the window */ }
  }
  /* the room the graph's own fit aims at: in full screen the window less the panel's bars, else the panel's */
  function fitBox(C) {
    const w = typeof window !== 'undefined' && window ? Number(window.innerWidth) || 0 : 0;
    const h = typeof window !== 'undefined' && window ? Number(window.innerHeight) || 0 : 0;
    return C.state.etb_full && w > 0 && h > 0 ? [Math.max(860, w - 64), Math.max(520, h - 250)] : [860, 520];
  }

  /* ---------------------------------------------------------- moving around the graph (October 22) */
  /* As the old Cytoscape graph did: the graph sits in a fixed area and moves inside it. The wheel (a trackpad's
     scroll or pinch too) zooms around the pointer at the old graph's speed, a sideways swipe moves it sideways,
     dragging the background (a finger too) moves it anywhere, and two fingers pinch; an experiment dragged still
     moves itself. Zoom and shift are per tree (etb_zoom, etb_pan; never saved); Fit and Re-layout go back to the fit
     at the top left, and the + and - buttons zoom around the middle of the area. C._etbG is the graph as last drawn
     ({ key, fitZ }); C._etbVp the area's size as last measured. */
  const ZMIN = 0.2, ZMAX = 2.5;
  /* zoom to z1, keeping the graph point under (cx, cy) in the area where it is */
  function zoomAt(C, g, z1, cx, cy) {
    const zs = C.state.etb_zoom || {}, ps = C.state.etb_pan || {};
    const z0 = zs[g.key] != null ? zs[g.key] : g.fitZ;
    const p0 = ps[g.key] || { x: 0, y: 0 };
    const z = K.clamp(z1, ZMIN, ZMAX);
    const gx = (cx - p0.x) / z0, gy = (cy - p0.y) / z0;
    C.setState({ etb_zoom: Object.assign({}, zs, { [g.key]: z }), etb_pan: Object.assign({}, ps, { [g.key]: { x: cx - gx * z, y: cy - gy * z } }) });
  }
  function shiftTo(C, key, x, y) {
    const ps = C.state.etb_pan || {};
    C.setState({ etb_pan: Object.assign({}, ps, { [key]: { x: x, y: y } }) });
  }
  function measure(C, el) { if (el && el.clientWidth > 0 && el.clientHeight > 0) C._etbVp = { w: el.clientWidth, h: el.clientHeight }; }
  function wheelMove(C, el, ev) {
    const g = C._etbG;
    if (!g || !el || !ev) return;
    const dy = Number(ev.deltaY) || 0, dx = Number(ev.deltaX) || 0;
    if (!dx && !dy) return;
    if (typeof ev.preventDefault === 'function') ev.preventDefault();   // over the graph the wheel is the graph's
    measure(C, el);
    const unit = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 100 : 1;   // a line as 33 px (as Cytoscape counted), a page as a notch
    if (!ev.ctrlKey && Math.abs(dx) > Math.abs(dy)) {   // a sideways swipe moves it sideways
      const p0 = (C.state.etb_pan || {})[g.key] || { x: 0, y: 0 };
      shiftTo(C, g.key, p0.x - dx * unit, p0.y - dy * unit);
      return;
    }
    const zs = C.state.etb_zoom || {};
    const z0 = zs[g.key] != null ? zs[g.key] : g.fitZ;
    const r = el.getBoundingClientRect();
    zoomAt(C, g, z0 * Math.pow(10, -dy * unit / 250), ev.clientX - r.left - (el.clientLeft || 0), ev.clientY - r.top - (el.clientTop || 0));   // Cytoscape's rate
  }
  /* the wheel needs a listener that may stop the page scrolling (React's own wheel listener can't), added the first
     time the pointer comes over the graph area (or presses or scrolls there) */
  function armWheel(C) {
    return (e) => {
      const el = e && e.currentTarget;
      measure(C, el);
      if (!el || el.__etbWheel || typeof el.addEventListener !== 'function') return;
      el.__etbWheel = true;
      el.addEventListener('wheel', (ev) => wheelMove(C, el, ev), { passive: false });
    };
  }
  /* dragging the background: one pointer moves the graph, two (fingers) pinch, zooming around the point between them
     and moving with it. C._etbPan is the gesture under way: { key, fitZ, pts: { pointerId: { x, y } }, base, moved };
     base is where it (re)started, taken again whenever a pointer comes or goes. */
  function panBase(C, p, el) {
    const ids = Object.keys(p.pts), a = p.pts[ids[0]], c = p.pts[ids[1]];
    const zs = C.state.etb_zoom || {}, p0 = (C.state.etb_pan || {})[p.key] || { x: 0, y: 0 };
    if (!c) { p.base = { x: a.x, y: a.y, px: p0.x, py: p0.y }; return; }
    const z0 = zs[p.key] != null ? zs[p.key] : p.fitZ;
    const r = el.getBoundingClientRect(), ox = r.left + (el.clientLeft || 0), oy = r.top + (el.clientTop || 0);
    const mx = (a.x + c.x) / 2 - ox, my = (a.y + c.y) / 2 - oy;
    p.base = { two: true, d: Math.max(1, Math.hypot(a.x - c.x, a.y - c.y)), z: z0, gx: (mx - p0.x) / z0, gy: (my - p0.y) / z0, ox: ox, oy: oy };
  }
  function graphPan(C, arm) {
    return {
      down: (e) => {
        arm(e);
        const el = e && e.currentTarget, g = C._etbG;
        if (!el || !g || e.button) return;
        const t = e.target;
        if (t && typeof t.closest === 'function' && t.closest('button')) return;   // an experiment or a result: its own
        let p = C._etbPan;
        if (!p || p.key !== g.key) p = C._etbPan = { key: g.key, fitZ: g.fitZ, pts: {}, moved: false };
        if (Object.keys(p.pts).length >= 2) return;   // a third finger: no part in it
        p.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (Object.keys(p.pts).length === 2) { p.moved = true; if (el.classList) el.classList.add('etb-panning'); }
        panBase(C, p, el);
        try { el.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ }
      },
      move: (e) => {
        const p = C._etbPan, el = e && e.currentTarget;
        if (!p || !el || !p.pts[e.pointerId]) return;
        p.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        const ids = Object.keys(p.pts), a = p.pts[ids[0]], c = p.pts[ids[1]], b = p.base;
        if (!b.two) {
          const dx = a.x - b.x, dy = a.y - b.y;
          if (!p.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
          if (!p.moved) { p.moved = true; if (el.classList) el.classList.add('etb-panning'); }
          shiftTo(C, p.key, b.px + dx, b.py + dy);
          return;
        }
        const z = K.clamp(b.z * Math.hypot(a.x - c.x, a.y - c.y) / b.d, ZMIN, ZMAX);
        const mx = (a.x + c.x) / 2 - b.ox, my = (a.y + c.y) / 2 - b.oy;
        C.setState({ etb_zoom: Object.assign({}, C.state.etb_zoom || {}, { [p.key]: z }), etb_pan: Object.assign({}, C.state.etb_pan || {}, { [p.key]: { x: mx - b.gx * z, y: my - b.gy * z } }) });
      },
      up: (e) => {
        const p = C._etbPan, el = e && e.currentTarget;
        if (!p || !e || !p.pts[e.pointerId]) return;   // not one of the gesture's pointers
        delete p.pts[e.pointerId];
        try { if (el) el.releasePointerCapture(e.pointerId); } catch (x) { /* already released */ }
        if (Object.keys(p.pts).length && el) { panBase(C, p, el); return; }   // one finger left: it goes on moving the graph
        C._etbPan = null;
        if (el && el.classList) el.classList.remove('etb-panning');
      }
    };
  }

  /* ---------------------------------------------------------- graph view */
  function graphVM(C, ctx, entry) {
    const view = entry.view;
    if (!Object.keys(view.experiments || {}).length) return { empty: true, nodes: [], edges: [], W: 0, H: 0, area: '', canvas: '', zoomText: '', fit: noop, zin: noop, zout: noop, relayout: noop };
    const key = ctx.objId + '|' + entry.tid;
    const R = E.graphParts(view);
    const offs = (C.state.etb_off || {})[key] || {};
    const L = E.layout(R, { offsets: offs });
    const zmap = C.state.etb_zoom || {};
    const box = fitBox(C);
    const fitZ = E.fitZoom(L.W, L.H, box[0], box[1], 1.25);
    const z = zmap[key] != null ? zmap[key] : fitZ;
    const shift = (C.state.etb_pan || {})[key] || { x: 0, y: 0 };
    /* the area: in the panel as tall as the graph at its fit (240 to 560 px), so zooming never moves the page; in full
       screen it takes the room that's left */
    const areaH = Math.round(Math.min(560, Math.max(240, L.H * fitZ + 2)));
    const types = view.terminal_types || {};
    const g = C._etbG = { key: key, fitZ: fitZ };
    const arm = armWheel(C);
    /* the middle of the area, measured from the button pressed where it can be */
    const mid = (e) => {
      const b = e && e.currentTarget, v = b && typeof b.closest === 'function' ? b.closest('.etb-gview') : null;
      measure(C, v && typeof v.querySelector === 'function' ? v.querySelector('.etb-gwrap') : null);
      const vp = C._etbVp;
      return vp ? [vp.w / 2, vp.h / 2] : [box[0] / 2, (C.state.etb_full ? box[1] : areaH) / 2];
    };
    const reset = (alsoOffsets) => {
      const zs = Object.assign({}, C.state.etb_zoom || {}), ps = Object.assign({}, C.state.etb_pan || {});
      delete zs[key]; delete ps[key];
      const patch = { etb_zoom: zs, etb_pan: ps };
      if (alsoOffsets) { patch.etb_off = Object.assign({}, C.state.etb_off || {}); delete patch.etb_off[key]; }
      C.setState(patch);
    };
    const fr = C.state.etb_fresh;
    const freshIds = fr && fr.key === key && C.now() - (fr.at || 0) < 15000 ? fr.ids || [] : [];
    const nodes = L.nodes.map((n) => {
      const b = E.nodeBox(n, L, types);
      b.isPillBtn = EXEC && b.isPill && !!(n.expId && n.resultId);
      b.isOpenBtn = EXEC && b.isNonext && !!(n.expId && n.resultId);
      b.isStatic = !b.isExp && !b.isPillBtn && !b.isOpenBtn;
      b.toWrite = false; b.hasCheck = false; b.checkText = '';
      if (b.isExp) {
        const ex = view.experiments[n.id];
        b.toWrite = !E.written(ex);
        const nc = b.toWrite ? 0 : E.toCheck(ex);
        b.hasCheck = nc > 0; b.checkText = nc + ' to check';
        if (b.toWrite) b.cls += ' to-write';
        if (freshIds.indexOf(n.id) >= 0) b.cls += ' fresh';
        b.aria += (b.toWrite ? ', to write' : '') + (nc ? ', ' + nc + ' to check' : '');
        b.item = 'exp:' + ctx.objId + '|' + entry.tid + '|' + n.id;   /* the item card (mods/help) */
        b.open = () => { if (C._etbMoved) { C._etbMoved = false; return; } E.open(C, ctx, entry.tid, n.id); };
        b.down = (e) => { if (e && e.button) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ } const o = offs[n.id] || {}; C._etbDrag = { key: key, id: n.id, x0: e.clientX, y0: e.clientY, ox: o.dx || 0, oy: o.dy || 0, z: z, moved: false }; C._etbMoved = false; };
        b.move = (e) => {
          const dg = C._etbDrag; if (!dg || dg.id !== n.id || dg.key !== key) return;
          const dx = (e.clientX - dg.x0) / dg.z, dy = (e.clientY - dg.y0) / dg.z;
          if (!dg.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
          dg.moved = true;
          const all = Object.assign({}, C.state.etb_off || {}); const m = Object.assign({}, all[key] || {});
          m[n.id] = { dx: Math.round(dg.ox + dx), dy: Math.round(dg.oy + dy) }; all[key] = m;
          C.setState({ etb_off: all });
        };
        b.up = () => { const dg = C._etbDrag; C._etbDrag = null; C._etbMoved = !!(dg && dg.moved); };
      } else if (b.isPillBtn) {
        b.open = () => E.openResult(C, ctx, entry.tid, n.expId, n.resultId);
      } else if (b.isOpenBtn) {
        b.open = () => E.openLead(C, ctx, entry.tid, n.expId, n.resultId, !!n.sentinel);
      }
      return b;
    });
    const edges = L.paths.map((p) => ({ d: p.d, cls: 'etb-e b-' + p.bs, mk: p.arrow ? 'url(#etbm-' + p.bs + ')' : 'none' }));
    return {
      empty: false, nodes: nodes, edges: edges, W: L.W, H: L.H,
      area: C.state.etb_full ? '' : 'height:' + areaH + 'px',
      canvas: 'width:' + L.W + 'px;height:' + L.H + 'px;transform:translate(' + shift.x.toFixed(1) + 'px,' + shift.y.toFixed(1) + 'px) scale(' + z.toFixed(3) + ')',
      zoomText: Math.round(z * 100) + '%',
      fit: () => reset(false),
      zin: (e) => { const m = mid(e); zoomAt(C, g, z * 1.2, m[0], m[1]); },
      zout: (e) => { const m = mid(e); zoomAt(C, g, z / 1.2, m[0], m[1]); },
      /* the wheel zooms around the pointer; dragging the background moves around; two fingers pinch */
      arm: arm,
      pan: graphPan(C, arm),
      relayout: () => reset(true)
    };
  }

  /* ---------------------------------------------------------- waterfall */
  /* The chart is drawn at its area's own width, as today's app drew it (at least 680 px), so its text keeps its
     size on any screen: drawn 920 wide and stretched to the area, its text grew half again in full screen and more
     than doubled on a large monitor (October 22). The width is measured once the chart is on screen, and again
     when the window or full screen changes it; until then it is the last one measured, or 920.
     C._etbWfW is that width. */
  function wfMeasure(C) {
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc || typeof doc.querySelector !== 'function' || C._etbWfAsk) return;
    C._etbWfAsk = true;
    const run = () => {
      C._etbWfAsk = false;
      const el = doc.querySelector('[data-k="etb"] .etb-wfwrap');
      const w = el ? Math.round(Number(el.clientWidth) || 0) : 0;
      if (w > 0 && w !== C._etbWfW) { C._etbWfW = w; C.bump(); }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
    if (!C._etbWfRs && typeof window !== 'undefined' && window && typeof window.addEventListener === 'function') {
      C._etbWfRs = () => wfMeasure(C);
      window.addEventListener('resize', C._etbWfRs);
    }
  }
  function wfVM(C, ctx, entry) {
    const model = X.buildWaterfallModel(entry.view, X.todayISO());
    if (!model.rows.length) return { empty: true };
    wfMeasure(C);
    const W = Math.max(680, C._etbWfW || 920), leftPad = 156, rightPad = 26, topPad = 64, rowH = 46, barH = 28;
    const H = topPad + model.rows.length * rowH + 78;
    const minD = model.domain.minDay; let maxD = model.domain.maxDay; if (maxD <= minD) maxD = minD + 1;
    const plotL = leftPad, plotR = W - rightPad;
    const Xd = (day) => plotL + (day - minD) / (maxD - minD) * (plotR - plotL);
    const barY = (i) => topPad + i * rowH + (rowH - barH) / 2;
    const fmtDay = (d) => { const dt = new Date(d * 86400000); return MON[dt.getUTCMonth()] + ' ' + dt.getUTCDate(); };
    const gy0 = topPad - 8, gy1 = topPad + model.rows.length * rowH + 6;
    const byId = {}; model.rows.forEach((r) => { byId[r.id] = r; });
    model.rows.forEach((r) => { if (r.kind !== 'terminal') return; const label = r.label || 'Halt'; r._cw = Math.max(40, label.length * 7 + 18); let px = Xd(r.startDay) + 6; if (px > plotR - r._cw) px = plotR - r._cw; if (px < plotL) px = plotL; r._px = px; });
    const months = [];
    const d0 = new Date(minD * 86400000);
    let cur = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1) / 86400000;
    while (cur <= maxD) {
      if (cur >= minD) { const gx = r1(Xd(cur)); const md = new Date(cur * 86400000); months.push({ x: gx, y0: gy0, y1: gy1, tx: r1(gx + 4), ty: topPad - 14, label: MON[md.getUTCMonth()] }); }
      const nd = new Date(cur * 86400000); cur = Date.UTC(nd.getUTCFullYear(), nd.getUTCMonth() + 1, 1) / 86400000;
    }
    const tx = r1(Xd(model.todayDay));
    const links = [];
    model.edges.forEach((e) => { const p = byId[e.from], c = byId[e.to]; if (!p || !c) return; const x1 = Xd(p.endDay), y1 = barY(p.row) + barH / 2, x2 = Xd(c.startDay), y2 = barY(c.row) + barH / 2, midx = Math.max(x1 + 10, x2 - 10); links.push({ cls: 'etb-wf-link', d: 'M' + r1(x1) + ' ' + r1(y1) + ' H' + r1(midx) + ' V' + r1(y2) + ' H' + r1(x2) }); });
    model.rows.forEach((r) => { if (r.kind !== 'terminal') return; const p = byId[r.from]; if (!p) return; const x1 = Xd(p.endDay), y1 = barY(p.row) + barH / 2, x2 = r._px, y2 = barY(r.row) + barH / 2, midx = Math.max(x1 + 10, x2 - 10); links.push({ cls: 'etb-wf-tlink', d: 'M' + r1(x1) + ' ' + r1(y1) + ' H' + r1(midx) + ' V' + r1(y2) + ' H' + r1(x2) }); });
    const rows = model.rows.map((r) => {
      const y = barY(r.row);
      if (r.kind === 'terminal') {
        return { isTerm: true, isExp: false, key: r.id, lx: 14, ly: r1(y + barH / 2 + 4), ltext: r.result || 'Terminal', px: r1(r._px), py: r1(y), pw: r._cw, ph: barH, cls: 'etb-wf-term t-' + (r.type || 'halt'), tx: r1(r._px + r._cw / 2), ty: r1(y + barH / 2 + 4), ttext: r.label || 'Halt' };
      }
      const x1 = Xd(r.startDay), x2 = Xd(r.endDay), w = Math.max(x2 - x1, 18), ly = y + barH / 2;
      const lead = (r.leadIn == null) ? 'Kick-off' : (r.leadIn || 'Result');
      const blabel = r.code + (r.name ? ' ' + r.name : '');
      const maxExt = Math.max(0, Math.min(plotR - x1 - 4, 240));
      const lay = X.wfLabelLayout(blabel.length, w, maxExt); const bw = (lay.mode === 'extend') ? lay.labelW : w;
      /* a name that fits neither in nor along its bar goes after the bar as drawn (a short one is drawn 18 wide), else
         before it (clear of the arrow coming in); with room for it on neither side it goes on the roomier one, cut
         short (the whole name shows on hover, and in the experiment). Before, it was drawn over its bar at the
         chart's right edge. */
      const xe = x1 + w, est = blabel.length * 6.6;
      const roomAfter = plotR - (xe + 8), roomBefore = (x1 - 14) - (plotL + 4);
      const after = est <= roomAfter || (est > roomBefore && roomAfter >= roomBefore);
      const fit = Math.floor((after ? roomAfter : roomBefore) / 6.6);
      const cut = lay.mode === 'outside' && est > (after ? roomAfter : roomBefore) && fit >= 8;
      return {
        isTerm: false, isExp: true, key: r.id,
        lead: lead, leadX: 14, leadY: r1(ly - 3), dates: r.projected ? 'Projected' : (fmtDay(r.startDay) + ' to ' + fmtDay(r.endDay)), datesY: r1(ly + 11),
        bx: r1(x1), by: r1(y), bw: r1(bw), bh: barH, barCls: 'etb-wf-bar st-' + (r.status || 'planned') + (r.projected ? ' proj' : ''),
        ext: lay.mode === 'extend', ex: r1(x1 + w), ey1: r1(y), ey2: r1(y + barH),
        inside: lay.mode !== 'outside', ix: r1(x1 + 8), iy: r1(y + barH / 2 + 4), isz: lay.fontSize, text: blabel,
        outside: lay.mode === 'outside', ox: after ? r1(xe + 8) : r1(x1 - 14), oy: r1(y + barH / 2 + 4), oanchor: after ? 'start' : 'end',
        otext: cut ? blabel.slice(0, fit - 1).replace(/\s+$/, '') + '…' : blabel, cut: cut,
        aria: 'Open ' + blabel,
        open: () => E.open(C, ctx, entry.tid, r.id, { edit: true }),
        key2: (e) => { if (e.key === 'Enter' || e.key === ' ') { if (e.preventDefault) e.preventDefault(); E.open(C, ctx, entry.tid, r.id, { edit: true }); } }
      };
    });
    const ly2 = topPad + model.rows.length * rowH + 40;
    return { empty: false, W: W, H: H, vb: '0 0 ' + W + ' ' + H, months: months, today: { x: tx, y0: gy0, y1: gy1, ty: gy1 + 14 }, links: links, rows: rows, legendY: ly2 - 10, legendTy: ly2 };
  }

  /* ---------------------------------------------------------- JSON view */
  function treeJson(entry) { const v = Object.assign({}, entry.view); return JSON.stringify(v, null, 2); }
  function jsonVM(C, ctx, entry) {
    const key = ctx.objId + '|' + entry.tid;
    const jd = C.state.etb_json && C.state.etb_json.key === key ? C.state.etb_json : null;
    const text = jd ? jd.text : treeJson(entry);
    const msg = C.state.etb_jsonMsg && C.state.etb_jsonMsg.key === key ? C.state.etb_jsonMsg : null;
    const iss = C.state.etb_jsonIssues && C.state.etb_jsonIssues.key === key ? C.state.etb_jsonIssues : null;
    const setMsg = (t, kind) => C.setState({ etb_jsonMsg: { key: key, text: t, kind: kind } });
    const setIss = (list, empty) => C.setState({ etb_jsonIssues: { key: key, list: list, empty: empty || '' } });
    const parse = () => { try { return { ok: true, v: JSON.parse(text) } ; } catch (e) { return { ok: false, err: e && e.message ? e.message : String(e) }; } };
    const checkDoc = (p) => {
      if (!p || typeof p !== 'object' || Array.isArray(p) || !p.experiments || typeof p.experiments !== 'object' || Array.isArray(p.experiments)) return 'The document must be an object with an “experiments” map.';
      const bad = Object.keys(p.experiments).find((k) => !p.experiments[k] || typeof p.experiments[k] !== 'object' || Array.isArray(p.experiments[k]));
      if (bad) return 'Experiment “' + bad + '” must be an object.';
      return '';
    };
    const issueRows = (list) => list.map((i) => ({ text: 'Rule ' + i.rule + ': ' + i.message, cls: 'etb-iss ' + i.level }));
    return {
      text: text,
      set: (e) => C.setState({ etb_json: { key: key, text: e && e.target ? e.target.value : '' }, etb_jsonMsg: null }),
      format: () => { const p = parse(); if (!p.ok) { setMsg('Invalid JSON: ' + p.err, 'err'); return; } C.setState({ etb_json: { key: key, text: JSON.stringify(p.v, null, 2) }, etb_jsonMsg: { key: key, text: 'Formatted.', kind: 'ok' } }); },
      validate: () => {
        const p = parse(); if (!p.ok) { setIss([{ text: 'JSON parse error: ' + p.err, cls: 'etb-iss error' }]); return; }
        let list; try { const t = JSON.parse(JSON.stringify(p.v)); X.normalizeTree(t); list = X.validateTree(t); } catch (e) { setIss([{ text: 'Could not validate this document: ' + (e && e.message ? e.message : e), cls: 'etb-iss error' }]); return; }
        setIss(issueRows(list), list.length ? '' : 'No validation issues.');
      },
      apply: () => {
        const p = parse(); if (!p.ok) { setIss([{ text: 'JSON parse error: ' + p.err, cls: 'etb-iss error' }]); return; }
        const bad = checkDoc(p.v); if (bad) { setIss([{ text: bad, cls: 'etb-iss error' }]); return; }
        const parsed = p.v;
        const ok = E.edit(C, ctx, entry.tid, (t) => {
          const keep = { tid: t.tid, name: parsed.name || t.name, project_id: t.project_id || ctx.objId };
          Object.keys(t).forEach((k) => { delete t[k]; });
          Object.assign(t, JSON.parse(JSON.stringify(parsed)), keep);
        }, { msg: 'Logic tree JSON applied.' });
        if (!ok) return;
        const t2 = JSON.parse(JSON.stringify(parsed)); X.normalizeTree(t2);   // the memo predates the edit: validate the applied copy
        const list = X.validateTree(t2);
        C.setState({ etb_json: null, etb_jsonMsg: null, etb_jsonIssues: { key: key, list: issueRows(list), empty: list.length ? '' : 'Applied. No validation issues.' } });
      },
      revert: () => C.setState({ etb_json: null, etb_jsonMsg: null, etb_jsonIssues: null }),
      copy: () => C.copyText(text, 'Logic tree JSON copied to the clipboard.', 'Copy didn’t work here. Select the text and copy it instead.'),
      msg: msg ? msg.text : '', hasMsg: !!msg, msgCls: msg && msg.kind === 'err' ? 'err' : 'okn',
      hasIssues: !!(iss && (iss.list.length || iss.empty)), issues: iss ? iss.list : [], issEmpty: iss ? iss.empty : '', hasEmpty: !!(iss && iss.empty)
    };
  }

  /* ---------------------------------------------------------- tests */
  function testsVM(C) {
    const t = C.state.etb_tests;
    const run = () => C.setState({ etb_tests: { results: X.runTests() } });
    if (!t) return { run: run, has: false, summary: 'Not run yet.', sumCls: 'sub', rows: [] };
    const passed = t.results.filter((r) => r.pass).length;
    return {
      run: run, has: true,
      summary: passed + ' of ' + t.results.length + ' passed', sumCls: passed === t.results.length ? 'okn' : 'err',
      rows: t.results.map((r) => ({ name: r.name, word: r.pass ? 'Pass' : 'Fail', cls: 'st ' + (r.pass ? 't-ok' : 't-bad'), hasErr: !r.pass, error: r.error }))
    };
  }

  /* ---------------------------------------------------------- the experiment's sheet (December 9: A's one screen)
     The plan in four fields; the key reads as rows; the results as a table with a cell per key read (Hit, Miss, Any
     or a condition on the value, a click for the next) and each result's Leads to as a short menu; under the table
     the outcomes no result takes and the ones two can take, with a fix where there is one. Recording leaves the
     form: Conclude… (the Current step's recorder) records the outcome and makes it complete; a first reading
     already makes it in progress. C's writer (etb.write) writes the same experiment in steps. */
  const leftOf = (exp) => { const l = {}; (Array.isArray(exp && exp.left_outcomes) ? exp.left_outcomes : []).forEach((k) => { l[k] = 1; }); return l; };
  /* the gaps and overlaps an experiment has now: a key left from before that no longer applies is dropped when one is saved */
  const liveKeys = (exp) => { const cv = X.coverage(exp), o = {}; cv.gaps.forEach((g) => { o[g.key] = 1; }); cv.overlaps.forEach((v) => { o[v.key] = 1; }); return o; };
  E.leftOf = leftOf;
  const written = (exp) => !!exp && ((exp.key_reads || []).length > 0 || (exp.possible_results || []).length > 0);
  E.written = written;
  /* what's left to check on an experiment: gaps and overlaps not left as they are, and results that never match */
  E.toCheck = function (exp) {
    if (!written(exp)) return 0;
    if (!(exp.possible_results || []).length) return 1;   // key reads, no result yet: nothing it could show has a result
    const cv = X.coverage(exp), l = leftOf(exp);
    return cv.gaps.filter((g) => !l[g.key]).length + cv.overlaps.filter((o) => !l[o.key]).length + cv.never.length;
  };
  /* a result's cells: a click goes Hit, Miss, Any, then back to a condition the cell had (remembered this visit) */
  function cellsVM(C, memoKey, reads, cells, onSet, o) {
    o = o || {};
    const memo = C._etbCellMemo || (C._etbCellMemo = {});
    return reads.map((k) => {
      const cell = cells[k.id] == null ? 'any' : cells[k.id];
      const kind = typeof cell === 'object' ? 'cond' : cell;
      const text = X.cellText(cell, o.unitOf ? o.unitOf(k) : (k.unit || ''));
      const can = !o.ro && !o.muted && !o.lock && typeof onSet === 'function';
      const mk = memoKey + '|' + k.id;
      const name = o.nameOf ? o.nameOf(k) : X.shortRead(k);
      return {
        key: 'c-' + k.id, text: text, isHit: kind === 'hit', isMiss: kind === 'miss', off: !can,
        cls: 'etb-wcell ' + kind + (o.muted ? ' muted' : '') + (o.lock ? ' lock' : ''),
        aria: name + ': ' + text + (can ? '. Click for the next: Hit, Miss, Any' + (memo[mk] || kind === 'cond' ? ', or its condition' : '') : o.lock ? '. Others count as this result: make them their own to change it' : ''),
        click: can ? () => {
          if (kind === 'cond') memo[mk] = cell;
          onSet(k.id, kind === 'hit' ? 'miss' : kind === 'miss' ? 'any' : kind === 'cond' ? 'hit' : (memo[mk] || 'hit'));
        } : null
      };
    });
  }
  /* the notes under a results table: results that never match, gaps, overlaps, and what was left as it is */
  function notesVM(cv, left, h) {
    const out = [], gone = [];
    cv.never.forEach((n) => out.push({
      key: 'nv-' + n.id, cls: 'note t-warn', warn: true, ok: false,
      b: (n.label || 'An unnamed result') + (n.why === 'none' ? ' never matches by itself.' : ' has a condition with no key read.'),
      t: n.why === 'none' ? 'It has no Hit, Miss or condition yet: click one of its cells.' : 'Its key read was removed, so the result can’t match until that condition goes.',
      acts: n.why === 'orphan' && !h.ro && h.clearOrphans ? [{ key: 'co', help: 'etb.clearOrphans', label: 'Remove the condition', cls: 'btn xs', click: () => h.clearOrphans(n.id) }] : []
    }));
    cv.gaps.filter((g) => !left[g.key]).slice(0, 3).forEach((g) => out.push({
      key: g.key, cls: 'note t-warn', warn: true, ok: false,
      b: cv.covered + ' of ' + F.plural(cv.total, 'outcome') + ' have a result.', t: g.text + ' has none, so if it happens the step can only be recorded as unanticipated.',
      acts: h.ro ? [] : [{ key: 'ga', help: 'etb.gapAdd', label: 'Add a result for it', cls: 'btn xs', click: () => h.addRow(g.cells) }, { key: 'gl', help: 'etb.gapLeave', label: 'Leave it', cls: 'btn xs q', click: () => h.leave(g.key, true) }]
    }));
    cv.overlaps.filter((o) => !left[o.key]).slice(0, 3).forEach((o) => {
      const acts = [];
      if (!h.ro && o.fix) acts.push({ key: 'of', help: 'etb.ovFix', label: o.fix.label, cls: 'btn xs', click: () => h.fix(o) });
      if (!h.ro) acts.push({ key: 'ol', help: 'etb.ovLeave', label: 'Leave it', cls: 'btn xs q', click: () => h.leave(o.key, true) });
      out.push({ key: o.key, cls: 'note t-warn', warn: true, ok: false, b: 'Two results can both match.', t: o.text + ' fits ' + (o.aLabel || 'an unnamed result') + ' and ' + (o.bLabel || 'an unnamed result') + '. At Conclude you’d pick one.', acts: acts });
    });
    cv.gaps.filter((g) => left[g.key]).forEach((g) => gone.push({ key: 'lg-' + g.key, t: 'Left as unanticipated: ' + g.text + '.', canUndo: !h.ro, undo: () => h.leave(g.key, false) }));
    cv.overlaps.filter((o) => left[o.key]).forEach((o) => gone.push({ key: 'lo-' + o.key, t: 'Left as it is: ' + (o.aLabel || 'a result') + ' and ' + (o.bLabel || 'a result') + ' can both match.', canUndo: !h.ro, undo: () => h.leave(o.key, false) }));
    if (!out.length && !gone.length && cv.total) out.push({ key: 'ok', cls: 'note t-ok', warn: false, ok: true, b: cv.total === 1 ? 'The outcome has its result.' : 'All ' + cv.total + ' outcomes have one result each.', t: '', acts: [] });
    out.forEach((n) => { n.hasT = !!n.t; n.acts.forEach((a) => { a.q = /\bq\b/.test(a.cls); }); });
    return { notes: out, left: gone, hasLeft: gone.length > 0 };
  }
  /* A's Leads to: the next experiment (a new one, made and linked, first), a repeat, an end, or not decided yet */
  function leadVM(C, ctx, entry, exp, r, edit, canEdit) {
    const view = entry.view, types = view.terminal_types || {};
    const menuId = 'etb.lead:' + exp.id + ':' + r.id;
    const open = canEdit && C.state.menu === menuId;
    const nextId = (r.next_experiment_ids || [])[0], to = nextId ? view.experiments[nextId] : null;
    const close = () => C.setState({ menu: '' });
    const pick = (link, msg) => () => { close(); edit((t) => X.setResultLink(t, exp.id, r.id, link), msg ? { msg: msg } : undefined); };
    const items = [];
    if (open) {
      const par = X.resolveParents(view).parent;
      items.push({ key: 'h1', head: true, label: 'Next' });
      items.push({ key: 'new', item: true, help: 'etb.leadNew', isNew: true, label: 'New experiment…', sub: 'made and linked', cls: 'mi', click: () => { close(); E.openWriter(C, ctx, entry.tid, { exp: exp.id, res: r.id }, { push: true }); } });
      Object.keys(view.experiments || {}).filter((id) => id !== exp.id).forEach((id) => {
        const e = view.experiments[id], p = par[id];
        const elsewhere = p && !(p.experiment_id === exp.id && p.result_id === r.id) ? view.experiments[p.experiment_id] : null;
        items.push({ key: 'x-' + id, item: true, help: 'etb.leadExp', code: e.code || id, label: e.name || 'Unnamed', sub: elsewhere ? 'after ' + (elsewhere.code || elsewhere.id) : '', cls: 'mi' + (to && to.id === id ? ' on' : ''), click: pick({ kind: 'next', expId: id }) });
      });
      items.push({
        key: 'rep', item: true, help: 'etb.leadRepeat', label: 'Repeat ' + (exp.code || exp.id) + ' (a linked copy)', cls: 'mi',
        click: () => { close(); let code = ''; const ok = edit((t) => { const nid = X.makeRepeat(t, exp.id); if (!nid) return false; X.setResultLink(t, exp.id, r.id, { kind: 'next', expId: nid }); code = t.experiments[nid].code; }); if (ok) C.toast(code + ' added after ' + (exp.code || exp.id) + ' › ' + (r.label || r.id) + ': a linked copy, its results not decided yet.', 'ok'); }
      });
      items.push({ key: 's1', sep: true });
      items.push({ key: 'h2', head: true, label: 'Or it ends' });
      Object.keys(types).forEach((tk) => items.push({ key: 't-' + tk, item: true, help: 'etb.leadEnd', dot: 'dot t-' + E.termTone({ type: tk }, types), label: types[tk].label || tk, cls: 'mi' + (r.terminal && r.terminal.type === tk ? ' on' : ''), click: pick({ kind: 'terminal', type: tk }) }));
      items.push({ key: 's2', sep: true });
      items.push({ key: 'none', item: true, help: 'etb.leadOpen', label: 'Not decided yet', muted: true, cls: 'mi' + (!to && !r.terminal ? ' on' : ''), click: pick({ kind: 'none' }) });
      items.forEach((it) => { it.head = !!it.head; it.sep = !!it.sep; it.item = !!it.item; it.isNew = !!it.isNew; it.hasCode = !!it.code; it.hasDot = !!it.dot; it.hasSub = !!it.sub; it.label = it.label || ''; it.lcls = 'ellip grow' + (it.muted ? ' muted' : ''); });
    }
    const tp = r.terminal ? termPill(r.terminal, types) : null;
    return {
      open: open, toggle: () => C.setState({ menu: open ? '' : menuId }), items: items,
      isExp: !!to, code: to ? (to.code || to.id) : '', name: to ? (to.name || 'Unnamed') : '', toWrite: !!to && !written(to),
      isEnd: !!tp, endText: tp ? tp.text : '', endCls: tp ? tp.cls.replace(/^st /, 'pill ') : '', isNone: !to && !tp,
      openNext: () => { if (to) E.open(C, ctx, entry.tid, to.id, { push: true }); },
      aria: 'Leads to: ' + (to ? (to.code || to.id) + ' ' + (to.name || '') : tp ? tp.text : 'not decided yet') + (canEdit ? '. Click to change it' : '')
    };
  }
  function editorVM(C, ctx, sh) {
    const entry = E.entry(C, ctx, sh.data.tid);
    const exp = entry && entry.view.experiments[sh.data.expId];
    if (!exp) return { missing: true, ok: false, title: 'Experiment not found', close: () => C.closeSheet() };
    const view = entry.view, tid = entry.tid, expId = exp.id;
    const ro = C.isRo(), canEdit = !ro, user = E.editor(C), types = view.terminal_types || {};
    const dd = sh.d || {};
    const complete = exp.status === 'complete';
    const ao = exp.actual_outcome;
    const ov = exp.overrides || {};
    const edit = (fn, opts) => E.edit(C, ctx, tid, (t) => { if (!t.experiments || !t.experiments[expId]) return false; return fn(t); }, opts);
    const fld = (k, cur, commit, o) => E.field(C, 'e_' + k + '_' + expId, cur, commit, o);
    const LINKED = [['hypothesis', 'Hypothesis'], ['toggle', 'What you vary'], ['test', 'How you test'], ['key_reads', 'Key reads'], ['possible_results', 'Possible results']];
    const mk = {};
    LINKED.forEach((p) => { mk[p[0]] = { show: !!exp.repeat_of, cls: ov[p[0]] ? 'tag etb-tag-warn' : 'tag', text: ov[p[0]] ? 'Overridden' : 'Linked' }; });
    const overrides = exp.repeat_of ? LINKED.filter((p) => ov[p[0]]).map((p) => ({ key: 'ov-' + p[0], label: p[1], relink: () => edit((t) => { X.relinkField(t, expId, p[0]); X.syncRepeats(t); }, { msg: p[1] + ' follows the source again.' }) })) : [];
    const src = exp.repeat_of ? view.experiments[exp.repeat_of] : null;
    const par = X.resolveParents(view).parent[expId];
    const pe = par ? view.experiments[par.experiment_id] : null;
    const pr = pe && par.viaKind === 'result' ? (pe.possible_results || []).find((x) => x.id === par.result_id) : null;
    const afterText = pe ? (pe.code || pe.id) + ' › ' + (pr ? (pr.label || pr.id) : par.result_id === 'other' ? 'Other' : par.result_id === 'inconclusive' ? 'Inconclusive' : par.result_id) : '';
    const isRoot = !pe && X.effectiveRoot(view) === expId;
    const st = E.derivedStatus(C, ctx, exp);
    const reach = X.computeReachability(view)[expId];
    const krs = exp.key_reads || [];
    const unitOf = (k) => E.krUnit(C, ctx, k), nameOf = (k) => X.shortRead({ name: E.krName(C, ctx, k) });
    /* what goes with a result, and with the experiment itself, in words; and whether a result anywhere leads to it, or another repeats it */
    const its = (l) => (l.length ? 'its ' + F.list(l) : '');
    const goesWith = (r) => { const n = ((r && r.criteria) || []).filter((c) => c && c.key_read_id).length, a = ((r && r.accomplishments) || []).length; return !r ? [] : [!n ? '' : n === 1 ? 'cell' : UNDO.n1(n, 'cell'), r.conclusion ? 'conclusion' : '', r.terminal || (r.next_experiment_ids || []).length ? 'next step' : '', !a ? '' : a === 1 ? 'stage-gate flag' : UNDO.n1(a, 'stage-gate flag')].filter(Boolean); };
    const took = UNDO.its([[krs.length, 'key read'], [(exp.possible_results || []).length, 'result']]);
    const named = Object.keys(view.experiments).some((id) => { const e = view.experiments[id]; return id !== expId && (e.repeat_of === expId || (e.possible_results || []).concat(e.actual_outcome || []).some((r) => (r.next_experiment_ids || []).indexOf(expId) >= 0)); });
    const menuMore = 'etb.more:' + expId, menuKpi = 'etb.kpi:' + expId;
    /* key reads, a row each */
    /* how many results test a key read: the cells that go with it */
    const cellsOf = (id) => (exp.possible_results || []).filter((r) => (r.criteria || []).some((c) => c && c.key_read_id === id)).length;
    const reads = krs.map((k) => {
      const li = E.linkInfo(C, ctx, k);
      const linked = !!k.source_kpi_gid;
      const ks = E.krStat(C, ctx, k);
      const unit = li.unit || '';
      const isRange = (k.direction || '') === 'range';
      const row = {
        key: 'kr-' + k.id, id: k.id, linked: linked, custom: !linked, nameText: li.name || 'KPI', unitText: unit || 'no unit',
        tag: li.linked ? 'Linked to ' + li.short : 'Unlinked: the KPI was removed', tagCls: li.linked ? 'tag' : 'tag etb-tag-bad', tagTitle: li.linked ? 'Linked to ' + li.label + '. The name and unit follow the KPI.' : 'The linked KPI was removed',
        name: fld('krn' + k.id, k.name, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'name', v))),
        unit: fld('kru' + k.id, k.unit, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'unit', v))),
        aria: 'Key read ' + (li.name || k.id), removeAria: 'Remove the key read ' + (li.name || 'without a name'),
        remove: () => UNDO.ask(C, !cellsOf(k.id), { title: 'Remove the key read “' + (li.name || k.id) + '”?', body: 'Results that test it lose that cell and are checked again. ' + UNDO.SAY, ok: 'Remove key read', danger: true,
          onOk: () => edit((t) => { const e = t.experiments[expId]; (e.possible_results || []).forEach((r) => { if (Array.isArray(r.criteria)) r.criteria = r.criteria.filter((c) => !c || c.key_read_id !== k.id); }); X.removeKeyRead(t, expId, k.id); X.markOverride(e, 'possible_results'); }, UNDO.gone(UNDO.q(li.name || k.id), UNDO.its([[cellsOf(k.id), 'cell']]), '', 'removed')) }),
        canUnlink: linked && canEdit,
        unlink: () => edit((t) => { const e = t.experiments[expId]; const kk = (e.key_reads || []).find((x) => x.id === k.id); if (!kk) return false; kk.name = li.name || kk.name || ''; kk.unit = li.unit || kk.unit || ''; delete kk.source_kpi_gid; X.markOverride(e, 'key_reads'); }, { msg: UNDO.q(li.name || k.id) + ' unlinked. It keeps its name and unit; its readings no longer come from the KPI.', undo: { back: UNDO.q(li.name || k.id) + ' reads its KPI again.' } }),
        dir: E.sel(k.direction || '>=', DIRS_APP, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'direction', v))),
        isRange: EXEC && isRange,
        crit: fld('krc' + k.id, k.critical_value, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'critical_value', v))),
        critPh: isRange ? (unit ? 'low (' + unit + ')' : 'low') : (unit ? 'value (' + unit + ')' : 'value'),
        hi: fld('krh' + k.id, k.critical_value_hi, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'critical_value_hi', v))),
        hasBadge: ks.statistical, badge: (ks.statistic || '') + (ks.readCount ? ' of ' + ks.readCount : ''), badgeTitle: ks.source === 'kpi' ? 'The statistic and sample size come from the linked KPI' + (ks.overriddenLocal ? '; this key read’s own setting is ignored' : '') : 'Statistic set on this key read',
        hiPh: unit ? 'high (' + unit + ')' : 'high',
        statRo: linked, statText: ks.statistical ? (ks.statistic + (ks.readCount ? ' of ' + ks.readCount : '')) : 'Single value', statNote: 'from the KPI',
        statSel: E.sel(k.statistic || '', STAT_OPTS, (v) => edit((t) => X.setKeyReadField(t, expId, k.id, 'statistic', v || null))),
        hasCount: !linked && !!k.statistic,
        count: fld('krn_c' + k.id, k.readCount == null ? '' : String(k.readCount), (v) => { const num = String(v).trim() === '' ? null : Number(v); edit((t) => X.setKeyReadField(t, expId, k.id, 'readCount', (num != null && isFinite(num) && num > 0) ? num : null)); })
      };
      Object.assign(row, observedRow(C, ctx, exp, k, ks, unit));
      return row;
    });
    /* the results table */
    const cv = X.coverage(exp), left = leftOf(exp);
    const hl = dd.hl || sh.data.only || null;
    const gates = (ctx.doc && ctx.doc.stageGates) || [];
    const gopts = gateOptions(ctx);
    const rows = (exp.possible_results || []).map((r) => {
      const rid = r.id;
      const observed = !!(ao && !X.isSentinel(ao.result_id) && ao.result_id === rid);
      const realized = X.isResultObserved(exp, rid);
      const amending = complete && dd.amend === rid;
      const cells = {}; krs.forEach((k) => { cells[k.id] = X.cellOf(r, k.id); });
      const orphans = (r.criteria || []).filter((c) => !c || !c.key_read_id || !krs.some((k) => k.id === c.key_read_id)).length;
      const lead = leadVM(C, ctx, entry, exp, r, edit, canEdit);
      return {
        key: 'res-' + rid, id: rid, cls: 'etb-wrow' + (hl === rid ? ' hl' : '') + (observed ? ' obs' : ''), observed: observed,
        label: fld('rl' + rid, r.label, (v) => edit((t) => X.setResultField(t, expId, rid, 'label', v, { user: user }))),
        labelAria: 'Result name' + (r.label ? ': ' + r.label : ''),
        cells: cellsVM(C, tid + '|' + expId + '|' + rid, krs, cells, (krId, cell) => edit((t) => X.setCell(t, expId, rid, krId, cell, { user: user })), { ro: ro, unitOf: unitOf, nameOf: nameOf }),
        hasOrphans: orphans > 0, orphanText: F.plural(orphans, 'condition') + ' with no key read',
        conclEdit: !complete && canEdit, conclRo: (complete && !amending) || ro, amending: complete && amending && canEdit,
        concl: fld('rc' + rid, r.conclusion, (v) => edit((t) => X.setResultField(t, expId, rid, 'conclusion', v, { user: user }))),
        conclText: r.conclusion || 'No conclusion yet', conclCls: r.conclusion ? 'etb-wconcl' : 'etb-wconcl muted',
        canAmend: complete && canEdit && !amending,
        amend: () => E.viewDraft(C, { amend: rid, amendText: r.conclusion || '', amendReason: '', amendErr: '' }),
        amendText: dd.amendText == null ? '' : String(dd.amendText), setAmendText: (e) => C.setDraft({ amendText: e && e.target ? e.target.value : '' }),
        amendReason: dd.amendReason == null ? '' : String(dd.amendReason), setAmendReason: (e) => C.setDraft({ amendReason: e && e.target ? e.target.value : '' }),
        amendErr: dd.amendErr || '', hasAmendErr: !!dd.amendErr,
        saveAmend: () => {
          const s = C.sheet(); const d2 = (s && s.d) || {}; const reason = String(d2.amendReason || '').trim();
          if (!reason) { C.setDraft({ amendErr: 'A reason is required.' }); return; }
          const txt = String(d2.amendText == null ? '' : d2.amendText);
          if (edit((t) => X.setResultField(t, expId, rid, 'conclusion', txt, { user: user, reason: reason }), { msg: 'Conclusion amended.' })) E.viewDraft(C, { amend: null, amendText: '', amendReason: '', amendErr: '' });
        },
        cancelAmend: () => E.viewDraft(C, { amend: null, amendText: '', amendReason: '', amendErr: '' }),
        acc: (r.accomplishments || []).map((a) => {
          const g = a.gate_id ? gates.find((x) => x.id === a.gate_id) : null;
          const gl = g ? (gopts.find((o) => o.value === g.id) || { label: g.name || g.id }).label : (a.label || '');
          return {
            key: rid + '-a-' + a.id, set: !!a.gate_id || !!a.label, unset: !a.gate_id && !a.label,
            text: (realized ? 'Cleared ' : 'Clears ') + (gl || 'a stage-gate'), cls: 'tag etb-wacc' + (realized ? ' etb-tag-ok' : ''),
            legacy: !a.gate_id && !!a.label, legacyTitle: 'Was “' + (a.label || '') + '”: pick the matching stage-gate to link it.',
            sel: E.sel(a.gate_id || '', gopts, (gid) => edit((t) => { const gg = gates.find((x) => x.id === gid); X.setAccomplishmentField(t, expId, rid, a.id, 'gate_id', gid || null); X.setAccomplishmentField(t, expId, rid, a.id, 'label', gg ? (gg.name || gg.id) : ''); })),
            rm: () => edit((t) => X.removeAccomplishment(t, expId, rid, a.id), gl ? { msg: UNDO.q(r.label || rid) + ' no longer clears ' + gl + '.', undo: { back: UNDO.q(r.label || rid) + ' clears ' + gl + ' again.' } } : UNDO.gone('Stage-gate flag', '', '', 'removed')), rmAria: 'Stop ' + (r.label || 'this result') + ' clearing ' + (gl || 'this stage-gate')
          };
        }),
        addAcc: () => edit((t) => X.addAccomplishment(t, expId, rid)),
        lead: lead,
        remove: () => UNDO.ask(C, !goesWith(r).length && !observed, { title: 'Remove the result “' + (r.label || rid) + '”?', body: (observed ? 'It is the recorded outcome, so that outcome is cleared too. ' : '') + 'Its cells, conclusion and next step go with it. ' + UNDO.SAY, ok: 'Remove result', danger: true, onOk: () => edit((t) => X.removeResult(t, expId, rid), UNDO.gone(UNDO.q(r.label || rid), its(goesWith(r).concat(observed ? ['recorded outcome'] : [])), '', 'removed')) }),
        removeAria: 'Remove the result ' + (r.label || 'without a name')
      };
    });
    const addRow = (cells) => {
      let nid = null;
      const ok = edit((t) => {
        nid = X.addResult(t, expId); if (!nid) return false;
        const rr = t.experiments[expId].possible_results.find((x) => x.id === nid);
        rr.label = ''; rr.criteria = [];
        Object.keys(cells || {}).forEach((krId) => X.setCell(t, expId, nid, krId, cells[krId], { user: user }));
      }, { msg: 'Result added.' });
      if (ok && nid) E.viewDraft(C, { hl: nid });
    };
    const notes = notesVM(cv, left, {
      ro: ro,
      addRow: addRow,
      leave: (key, on) => edit((t) => { const e = t.experiments[expId]; const now = liveKeys(e); const l = (Array.isArray(e.left_outcomes) ? e.left_outcomes : []).filter((k) => k !== key && now[k]); if (on) l.push(key); if (l.length) e.left_outcomes = l; else delete e.left_outcomes; }, { msg: on ? 'Left as it is.' : 'Back on the list to check.' }),
      fix: (o) => {
        if (o.fix.kind === 'narrow') { edit((t) => X.setCell(t, expId, o.fix.resultId, o.fix.krId, o.fix.cell, { user: user }), { msg: 'Narrowed, so only one result matches.' }); return; }
        const drop = (exp.possible_results || []).find((x) => x.id === o.fix.drop), keep = (exp.possible_results || []).find((x) => x.id === o.fix.keep);
        UNDO.ask(C, !goesWith(drop).filter((x) => !/cell/.test(x)).length, { title: 'Make ' + (keep && keep.label ? '“' + keep.label + '”' : 'one result') + ' take both?', body: '“' + ((drop && drop.label) || o.fix.drop) + '” goes, with its conclusion and next step. ' + UNDO.SAY, ok: 'Make them one', danger: true,
          onOk: () => edit((t) => { Object.keys(o.fix.cells).forEach((krId) => X.setCell(t, expId, o.fix.keep, krId, o.fix.cells[krId], { user: user })); X.removeResult(t, expId, o.fix.drop); }, { msg: 'Made one result.', undo: { back: 'They are two results again.' } }) });
      },
      clearOrphans: (rid) => edit((t) => { const e = t.experiments[expId]; const rr = (e.possible_results || []).find((x) => x.id === rid); if (!rr) return false; const ids = new Set((e.key_reads || []).map((k) => k.id)); rr.criteria = (rr.criteria || []).filter((c) => c && c.key_read_id && ids.has(c.key_read_id)); X.markOverride(e, 'possible_results'); }, UNDO.gone('Condition', '', '', 'removed'))
    });
    /* an unanticipated or inconclusive outcome (recorded with Conclude…): its note, conclusion and what follows */
    const sent = ao && X.isSentinel(ao.result_id) ? ao : null;
    const sentLv = sent ? (sent.terminal ? 'term:' + sent.terminal.type : (sent.next_experiment_ids || [])[0] ? 'exp:' + sent.next_experiment_ids[0] : 'none') : 'none';
    const sentVM = sent ? {
      key: 'sent-' + sent.result_id,
      word: sent.result_id === 'other' ? 'Recorded as unanticipated' : 'Recorded as inconclusive',
      when: (sent.recorded_date ? 'on ' + F.day(F.fromIso(sent.recorded_date)) : '') + (sent.recorded_by ? (sent.recorded_date ? ' ' : '') + 'by ' + sent.recorded_by : ''),
      note: fld('sn' + sent.result_id, sent.note, (v) => edit((t) => X.recordOutcomePatch(t, expId, { note: v || null })), { multi: true }),
      concl: fld('sc' + sent.result_id, sent.conclusion, (v) => edit((t) => X.recordOutcomePatch(t, expId, { conclusion: v || null })), { multi: true }),
      lead: E.sel(sentLv, leadOptions(view, expId, false), (v) => {
        let patch;
        if (v.indexOf('term:') === 0) { const tt = types[v.slice(5)]; patch = { terminal: { type: v.slice(5), label: (tt && tt.label) || v.slice(5), note: null }, next_experiment_ids: [] }; }
        else if (v.indexOf('exp:') === 0) patch = { next_experiment_ids: [v.slice(4)], terminal: null };
        else patch = { next_experiment_ids: [], terminal: null };
        edit((t) => X.recordOutcomePatch(t, expId, patch));
      })
    } : null;
    const canConclude = EXEC && canEdit && !ao && written(exp) && typeof STEP !== 'undefined' && !!STEP.openRecorder;
    const rawText = dd.json != null ? String(dd.json) : JSON.stringify(exp, null, 2);
    const moreOpen = C.state.menu === menuMore;
    return {
      missing: false, ok: true, ro: ro, roText: C.isClosed() ? C.roWhy() : 'Read-only view. Nothing here can be changed.', canEdit: canEdit,
      title: (exp.code || expId) + ' ' + (exp.name || 'Unnamed experiment'),
      statusW: E.statusWord(st), statusCls: E.statusCls(st), hasReach: !!reach, reachW: reach ? E.REACH[reach] : '',
      hasAfter: !!pe, afterText: afterText, goAfter: () => { if (pe) C.pushSheet('etb.exp', { tid: tid, expId: pe.id }, { f: {}, hl: pr ? pr.id : null }); },
      isRoot: isRoot, notLinked: !pe && !isRoot,
      isRepeat: !!exp.repeat_of, repeatText: 'A repeat of ' + ((src && src.code) || exp.repeat_of || '') + '. Linked fields follow it until you change them here.', hasSrc: !!src,
      openSrc: () => { if (src) E.open(C, ctx, tid, exp.repeat_of, { edit: true, push: true }); },
      relinkAll: () => edit((t) => { X.relinkField(t, expId, 'all'); X.syncRepeats(t); }, { msg: 'Every field follows the source again.' }),
      mk: mk, overrides: overrides, canRelinkAll: canEdit && overrides.length > 0,
      savedText: ro ? 'Read-only' : 'Saved as you go',
      menuOpen: /^etb\.(lead|more):/.test(String(C.state.menu || '')), closeMenu: () => C.setState({ menu: '' }),
      tboxCls: 'etb-wbox etb-wscroll' + (String(C.state.menu || '').indexOf('etb.lead:' + expId + ':') === 0 ? ' menu-open' : ''),
      canConclude: canConclude, conclude: () => { if (canConclude) STEP.openRecorder(C, ctx, tid, expId, true); },
      canGuide: canEdit && !complete, guide: () => E.openWriterOn(C, ctx, tid, expId, { push: true }),
      more: {
        open: moreOpen, toggle: () => C.setState({ menu: moreOpen ? '' : menuMore }),
        canClear: canEdit && !!ao,
        clear: () => { C.setState({ menu: '' }); C.confirm({ title: 'Clear the recorded outcome?', body: 'The observed result, its recorded date and the measured values stored on ' + (exp.code || expId) + ' are removed. KPI readings already posted stay on their KPIs. ' + UNDO.SAY, ok: 'Clear outcome', danger: true, onOk: () => edit((t) => { X.clearOutcome(t, expId); const e = t.experiments[expId]; if (e.status === 'complete') e.status = 'in_progress'; }, UNDO.gone((exp.code || expId) + '’s recorded outcome', '', '', 'cleared')) }); },
        rawLabel: dd.jsonOpen ? 'Hide raw JSON' : (canEdit ? 'Edit raw JSON' : 'Show raw JSON'),
        raw: () => { C.setState({ menu: '' }); E.viewDraft(C, { jsonOpen: !dd.jsonOpen, json: null, jsonMsg: '' }); },
        canDelete: canEdit,
        del: () => { C.setState({ menu: '' }); UNDO.ask(C, !took && !ao && !named, { title: 'Delete ' + (exp.code || expId) + '?', body: (pe ? 'It follows ' + afterText + ', which is left not decided. ' : '') + (took ? F.cap(took) + ' go with it. ' : '') + 'Links to it from other results are cleared. ' + UNDO.SAY, ok: 'Delete experiment', danger: true, onOk: () => { if (edit((t) => X.deleteExperiment(t, expId), UNDO.gone((exp.code || expId) + (exp.name ? ' ' + UNDO.q(exp.name) : ''), took, 'exp:' + ctx.objId + '|' + tid + '|' + expId))) C.closeSheet(); } }); }
      },
      name: fld('name', exp.name, (v) => edit((t) => X.setExperimentField(t, expId, 'name', v))),
      hyp: fld('hyp', exp.hypothesis, (v) => edit((t) => X.setExperimentField(t, expId, 'hypothesis', v)), { multi: true }),
      toggle: fld('tog', exp.toggle, (v) => edit((t) => X.setExperimentField(t, expId, 'toggle', v))),
      test: fld('test', exp.test, (v) => edit((t) => X.setExperimentField(t, expId, 'test', v)), { multi: true }),
      reads: reads, nReads: String(reads.length), noReads: !reads.length,
      addKr: () => edit((t) => X.addKeyRead(t, expId), { msg: 'Key read added.' }),
      kpiOpen: canEdit && !!dd.pick, linkKpi: () => E.viewDraft(C, { pick: !dd.pick }),
      pick: (canEdit && dd.pick) ? pickVM(C, ctx, tid, expId) : null,
      heads: krs.map((k) => ({ key: 'hd-' + k.id, name: nameOf(k), crit: E.krCrit(C, ctx, k), title: E.krName(C, ctx, k) })),
      rows: rows, nRows: String(rows.length), noResults: !rows.length, hasResults: rows.length > 0,
      addResult: () => { const g = cv.gaps.find((x) => !left[x.key]); const any = {}; krs.forEach((k) => { any[k.id] = 'any'; }); addRow(g ? g.cells : any); },
      notes: notes.notes, left: notes.left, hasLeft: notes.hasLeft,
      hasSent: !!sent, sent: sentVM,
      notesField: fld('notes', exp.notes, (v) => edit((t) => X.setExperimentField(t, expId, 'notes', v)), { multi: true }),
      audit: (exp.audit_log || []).map((a, i) => ({ key: 'au' + i, when: E.isoTime(a.timestamp), user: a.user || 'Unknown', action: a.action || '', field: a.field || '', hasReason: !!a.reason, reason: a.reason ? 'Reason: ' + a.reason : '' })),
      hasAudit: !!(exp.audit_log || []).length,
      raw: {
        open: !!dd.jsonOpen,
        text: rawText, set: (e) => C.setDraft({ json: e && e.target ? e.target.value : '', jsonMsg: '' }),
        apply: () => {
          let p; try { p = JSON.parse(rawText); } catch (e) { C.setDraft({ jsonMsg: 'Parse error: ' + (e && e.message ? e.message : e), jsonErr: true }); return; }
          if (!p || typeof p !== 'object' || Array.isArray(p)) { C.setDraft({ jsonMsg: 'Parse error: the experiment must be a JSON object.', jsonErr: true }); return; }
          if (edit((t) => { p.id = expId; t.experiments[expId] = p; }, { msg: 'Experiment JSON applied.' })) E.viewDraft(C, { json: null, jsonMsg: 'Applied.', jsonErr: false });
        },
        msg: dd.jsonMsg || '', hasMsg: !!dd.jsonMsg, msgCls: dd.jsonErr ? 'err' : 'okn'
      }
    };
  }
  /* ---------------------------------------------------------- the writer (December 9: C's guided steps)
     A dialog in four steps, with one before them when it starts from the toolbar: which result it follows. The
     experiment is written in the dialog's draft and added, linked, in one change at the end (Create or Save). The
     tables are the sheet's: the same cells, the same notes. */
  const W_STEPS = ['What you’ll try', 'What you’ll measure', 'What you could see', 'What happens next'];
  const W_TPLS = [['blank', 'Blank'], ['gonogo', 'Go/no-go'], ['cause', 'Find the cause'], ['compare', 'Compare two builds'], ['repeat', 'Repeat a run']];
  const W_WHAT = {
    blank: 'Nothing filled in. Every mix of hits and misses comes up to name in step 3.',
    gonogo: 'One key read. A hit goes on to the next experiment; a miss stops here.',
    cause: 'A suspected cause and the symptom it should explain: the cause found, ruled out, or the symptom gone.',
    compare: 'One measure taken on two builds. Which of them passes decides what comes next.',
    repeat: 'A linked copy of the experiment it follows, to run again. Its results start undecided.'
  };
  const jclone = (x) => JSON.parse(JSON.stringify(x == null ? null : x));
  let WRSEQ = 0;
  const wrid = (p) => 'w_' + p + '_v' + (++WRSEQ);
  const byCode = (exps) => Object.keys(exps || {}).sort((a, b) => String(exps[a].code || a).localeCompare(String(exps[b].code || b), undefined, { numeric: true }));
  E.openWriter = function (C, ctx, tid, after, opts) {
    opts = opts || {};
    const entry = E.entry(C, ctx, tid); if (!entry) return;
    const first = !Object.keys(entry.view.experiments || {}).length;
    const start = after ? 1 : first ? 1 : 0;
    const w = { mode: 'new', expId: null, step: start, pick: start === 0, after: after || null, tpl: 'blank', name: '', hypothesis: '', toggle: '', test: '', reads: [], rows: [], next: {}, left: {}, sig: '', err: '', repeatOf: null, filled: {}, written: false };
    C[opts.push ? 'pushSheet' : 'openSheet']('etb.write', { tid: entry.tid }, { w: w });
  };
  E.openWriterOn = function (C, ctx, tid, expId, opts) {
    opts = opts || {};
    const entry = E.entry(C, ctx, tid); const exp = entry && entry.view.experiments[expId]; if (!exp) return;
    const par = X.resolveParents(entry.view).parent[expId];
    const rows = X.rowsFrom(exp), next = {};
    rows.forEach((row, i) => { next[row.id] = X.nextFrom(exp.possible_results[i]); });
    const left = {}; Object.keys(leftOf(exp)).forEach((k) => { left[k] = true; });
    const w = {
      mode: 'edit', expId: expId, step: 1, pick: false, after: par && par.viaKind === 'result' ? { exp: par.experiment_id, res: par.result_id } : null,
      tpl: written(exp) ? null : 'blank', name: exp.name || '', hypothesis: exp.hypothesis || '', toggle: exp.toggle || '', test: exp.test || '',
      reads: jclone(exp.key_reads || []), rows: rows, next: next, left: left, sig: (exp.key_reads || []).map((k) => k.id).join(','), err: '',
      repeatOf: exp.repeat_of || null, filled: {}, written: written(exp)
    };
    C[opts.push ? 'pushSheet' : 'openSheet']('etb.write', { tid: entry.tid, expId: expId }, { w: w }, (X2, at) => E.openWriterOn(X2, at(ctx.objId), tid, expId, opts));
  };
  const wPayload = (w) => ({ mode: w.mode, expId: w.expId, after: w.after, repeatOf: w.mode === 'new' ? w.repeatOf : null, name: w.name, hypothesis: w.hypothesis, toggle: w.toggle, test: w.test, reads: w.reads, rows: w.rows, next: w.next });
  /* the branch as it will be added, drawn by the graph's own layout: the result it follows, the experiment, and
     where each of its results goes */
  function writerPreview(C, ctx, entry, w) {
    const t = jclone(entry.view);
    let res = null;
    try { res = X.applyWriter(t, wPayload(w)); X.normalizeTree(t); } catch (e) { res = null; }
    if (!res || !t.experiments[res.id]) return null;
    const me = t.experiments[res.id], exps = {};
    const pe = w.after && t.experiments[w.after.exp] && w.after.exp !== res.id ? t.experiments[w.after.exp] : null;
    if (pe) exps[pe.id] = Object.assign({}, pe, { possible_results: (pe.possible_results || []).filter((r) => r.id === w.after.res), actual_outcome: null });
    exps[me.id] = Object.assign({}, me, { actual_outcome: null });
    (me.possible_results || []).forEach((r) => (r.next_experiment_ids || []).forEach((x) => { if (!exps[x] && t.experiments[x]) exps[x] = Object.assign({}, t.experiments[x], { possible_results: [], actual_outcome: null }); }));
    const ft = Object.assign({}, t, { experiments: exps, root_experiment_id: pe ? pe.id : me.id });
    const R = E.graphParts(ft);
    const L = E.layout(R, { nodeSep: 14, rankSep: 22, pad: 10 });
    const z = E.fitZoom(L.W, L.H, 330, 320, 1);
    const fresh = {}; fresh[me.id] = 1; res.made.forEach((m) => { fresh[m.id] = 1; });
    const types = t.terminal_types || {};
    const eff = X.effectiveRows(w.rows, w.reads);
    const nOpen = eff.filter((r) => { const n = w.next[r.id]; return !n || n.k === 'open' || (n.k === 'new' && !String(n.name || '').trim()); }).length;
    return {
      sizer: 'width:' + Math.round(L.W * z) + 'px;height:' + Math.round(L.H * z) + 'px',
      canvas: 'width:' + L.W + 'px;height:' + L.H + 'px;transform:scale(' + z.toFixed(3) + ')',
      W: L.W, H: L.H,
      edges: L.paths.map((p) => ({ d: p.d, cls: 'etb-e b-' + p.bs, mk: p.arrow ? 'url(#etbw-' + p.bs + ')' : 'none' })),
      nodes: L.nodes.map((n) => { const b = E.nodeBox(n, L, types); if (b.isExp && fresh[n.id]) b.cls += ' fresh'; return b; }),
      code: res.code, made: res.made.map((m) => m.code),
      foot: (res.made.length ? 'Adds ' + F.plural(1 + res.made.length, 'experiment') + ', all linked.' : w.mode === 'edit' ? 'Its results and where each goes.' : 'Adds ' + res.code + ', linked.') + (nOpen ? ' ' + F.plural(nOpen, 'result') + ' not decided yet.' : ' No branch left open.')
    };
  }
  function writerVM(C, ctx, sh) {
    const entry = E.entry(C, ctx, sh.data.tid);
    const w = sh.d && sh.d.w;
    if (!entry || !w) return { ok: false, missing: true, title: 'New experiment', text: 'This logic tree is no longer here.' };
    const view = entry.view, tid = entry.tid, exps = view.experiments || {}, types = view.terminal_types || {};
    if (w.mode === 'edit' && !exps[w.expId]) return { ok: false, missing: true, title: 'Experiment not found', text: 'This experiment no longer exists in the logic tree.' };
    const put = (fn) => { const s = C.sheet(); if (!s || !s.d || !s.d.w) return; const x = jclone(s.d.w); x.err = ''; fn(x); C.setDraft({ w: x }); };   // a change clears the step's error; Next checks again
    const val = (e) => (e && e.target ? e.target.value : e);
    const ids = byCode(exps);
    const pe = w.after ? exps[w.after.exp] : null;
    const pr = pe ? (pe.possible_results || []).find((r) => r.id === w.after.res) : null;
    const afterText = pe ? (pe.code || pe.id) + ' › ' + (pr ? (pr.label || 'an unnamed result') : w.after.res) : '';
    const code = w.mode === 'edit' ? (exps[w.expId].code || w.expId)
      : (w.repeatOf && exps[w.repeatOf]) ? (exps[w.repeatOf].code || 'EXP') + '·R' + (Object.keys(exps).filter((id) => exps[id].repeat_of === w.repeatOf).length + 1)
      : X.suggestCode(view);
    const endOk = (t) => (types[t] ? t : Object.keys(types)[0] || t);
    const termLabel = (t) => (types[t] && types[t].label) || t;
    const readName = (k) => String((k.source_kpi_gid ? E.linkInfo(C, ctx, k).name : k.name) || '').trim();
    const unitOf = (k) => E.krUnit(C, ctx, k), nameOf = (k) => X.shortRead({ name: readName(k) || 'Key read' });
    const anyResults = ids.some((id) => (exps[id].possible_results || []).length);
    const eff = X.effectiveRows(w.rows, w.reads);
    /* what a step needs before the next one */
    const stepErr = (x) => {
      const ef = X.effectiveRows(x.rows, x.reads);
      if (x.step === 0) return x.after || !anyResults ? '' : 'Choose the result it follows.';
      if (x.step === 1) return String(x.name || '').trim() ? '' : 'Give it a name.';
      if (x.step === 2) {
        if (!x.reads.length) return 'Add a key read: what you’ll measure.';
        if (x.reads.some((k) => !readName(k))) return 'Name every key read.';
        if (x.reads.some((k) => !X.krReady(k))) return 'Give every key read its pass value.';
        return '';
      }
      if (x.step === 3) {
        if (!ef.length) return 'Add at least one result.';
        if (ef.some((r) => !String(r.label || '').trim())) return 'Name every result, or make it the same as another.';
        return '';
      }
      return '';
    };
    /* December 9 (Corey, during the build): a next step can be logged with just a name. Create now, or Create with
       something left out, first says what the experiment is missing; once that's accepted it's added as it is, to finish
       later from the tree. A key read with nothing in it is dropped, and so is an outcome without a name (the sheet then
       shows it as an outcome no result takes). */
    const blankRead = (k) => !k.source_kpi_gid && !String(k.name || '').trim() && String(k.critical_value == null ? '' : k.critical_value).trim() === '';
    const missingOf = (x) => {
      const out = [];
      const rs = x.reads.filter((k) => !blankRead(k));
      if (!rs.length) out.push('It has no key reads: what you’ll measure, and the value that makes each a hit.');
      else {
        const noName = rs.filter((k) => !readName(k)).length, noVal = rs.filter((k) => readName(k) && !X.krReady(k)).length;
        if (noName) out.push(F.plural(noName, 'key read') + (noName === 1 ? ' has' : ' have') + ' no name.');
        if (noVal) out.push(F.plural(noVal, 'key read') + (noVal === 1 ? ' has' : ' have') + ' no pass value.');
      }
      const ef = X.effectiveRows(x.rows, x.reads);
      const named = ef.filter((r) => String(r.label || '').trim());
      if (!named.length) out.push('It has no possible results: what you could see, and what each would mean.');
      else if (named.length < ef.length) out.push(F.plural(ef.length - named.length, 'outcome') + ' without a name ' + (ef.length - named.length === 1 ? 'is' : 'are') + ' left out.');
      named.forEach((r) => { const n = x.next[r.id]; if (n && n.k === 'new' && !String(n.name || '').trim()) out.push('The new experiment after ' + r.label + ' has no name, so it isn’t made: what follows ' + r.label + ' stays not decided.'); });
      return out;
    };
    const nowPayload = (x) => {
      const ef = X.effectiveRows(x.rows, x.reads), named = {};
      ef.forEach((r) => { if (String(r.label || '').trim()) named[r.id] = 1; });
      return Object.assign(wPayload(x), { reads: x.reads.filter((k) => !blankRead(k)), rows: x.rows.filter((r) => named[r.same || r.id]) });
    };
    /* entering step 3: the outcomes. Unnamed rows follow the key reads; named ones keep their cells. */
    const seedRows = (x) => {
      const sig = x.reads.map((k) => k.id).join(',');
      if (!x.rows.length || (x.sig !== sig && x.rows.every((r) => !String(r.label || '').trim()))) {
        x.rows = X.mixes(x.reads).map((cells) => ({ id: wrid('x'), label: '', concl: '', cells: cells, same: null, extra: [] }));
        x.next = {};
      } else if (x.sig !== sig) {
        const keep = x.reads.map((k) => k.id);
        x.rows.forEach((row) => {
          Object.keys(row.cells).forEach((k) => { if (keep.indexOf(k) < 0) delete row.cells[k]; });
          keep.forEach((k) => { if (!(k in row.cells)) row.cells[k] = 'any'; });
        });
      }
      x.sig = sig;
    };
    const finish = (x) => {
      let res = null;
      const ok = E.edit(C, ctx, tid, (t) => {
        res = X.applyWriter(t, nowPayload(x)); if (!res) return false;
        const e = t.experiments[res.id];
        const map = Object.assign({}, res.reads, res.rows);
        const now = liveKeys(e);
        const keys = Object.keys(x.left || {}).filter((k) => x.left[k]).map((k) => X.remapKey(k, map)).filter((k) => now[k]);
        if (keys.length) e.left_outcomes = keys; else delete e.left_outcomes;
      });
      if (!ok || !res) return;
      C.closeSheet();
      const fresh = { key: ctx.objId + '|' + tid, ids: [res.id].concat(res.made.map((m) => m.id)), at: C.now() };
      C.setState({ etb_fresh: fresh });
      C.later(() => { if (C.state.etb_fresh === fresh) C.setState({ etb_fresh: null }); }, 15000);
      const made = res.made.map((m) => m.code);
      const withMade = made.length ? ', with ' + F.list(made) + ' to write' : '';
      C.toast(x.mode === 'edit' ? res.code + ' saved' + withMade + '.' : res.code + ' added' + (afterText ? ' after ' + afterText : '') + withMade + '.', 'ok');
    };
    const create = () => {
      const s0 = C.sheet(); const x = s0 && s0.d && s0.d.w; if (!x) return;
      if (!String(x.name || '').trim()) { put((y) => { y.err = 'Give it a name.'; }); return; }
      const miss = missingOf(x);
      if (!miss.length) { finish(x); return; }
      const edit = x.mode === 'edit';
      C.confirm({
        title: (edit ? 'Save ' : 'Create ') + code + ' unfinished?', body: miss.join(' ') + ' You can finish it later: open it from the tree.',
        ok: edit ? 'Save anyway' : 'Create anyway', cancel: 'Keep writing', onOk: () => finish(x)
      });
    };
    const goNext = () => {
      const s = C.sheet(); const x0 = s && s.d && s.d.w; if (!x0) return;
      const err = stepErr(x0);
      if (err) { put((x) => { x.err = err; }); return; }
      if (x0.step >= 4) { create(); return; }
      put((x) => {
        x.err = ''; x.step += 1;
        if (x.step === 3) seedRows(x);
        if (x.step === 4) X.effectiveRows(x.rows, x.reads).forEach((r) => { if (!x.next[r.id]) x.next[r.id] = { k: 'open' }; });
      });
    };
    const steps = W_STEPS.map((name, i) => {
      const n = i + 1, done = n < w.step, on = n === w.step;
      return {
        key: 'ws' + n, name: name, n: String(n), done: done, notDone: !done, cls: 'etb-wstep' + (done ? ' done' : on ? ' on' : ''), line: n < W_STEPS.length, off: !done,
        go: () => { if (done) put((x) => { x.step = n; x.err = ''; }); }, aria: 'Step ' + n + ', ' + name + (done ? ': done, click to change it' : on ? ': now' : '')
      };
    });
    /* the answered steps, one line each */
    const sums = [];
    const sumGo = (n) => () => put((x) => { x.step = n; x.err = ''; });
    if (w.step > 1) sums.push({ key: 'su1', label: W_STEPS[0], text: code + ' ' + (w.name || 'Unnamed') + '.' + (w.hypothesis ? ' ' + w.hypothesis : ''), go: sumGo(1), aria: 'Change ' + W_STEPS[0] });
    if (w.step > 2) sums.push({ key: 'su2', label: W_STEPS[1], text: w.reads.map((k) => (readName(k) || 'Key read') + ' ' + X.critText(Object.assign({}, k, { unit: unitOf(k) }))).join('; '), go: sumGo(2), aria: 'Change ' + W_STEPS[1] });
    if (w.step > 3) sums.push({ key: 'su3', label: W_STEPS[2], text: F.plural(eff.length, 'result') + ': ' + eff.map((r) => r.label || 'Unnamed').join(', '), go: sumGo(3), aria: 'Change ' + W_STEPS[2] });
    /* step 0: which result it follows (results not decided yet first) */
    const picks = [];
    if (w.step === 0) {
      const open = ids.filter((id) => (exps[id].possible_results || []).some((r) => X.nextFrom(r).k === 'open'));
      const rest = ids.filter((id) => open.indexOf(id) < 0 && (exps[id].possible_results || []).length);
      open.concat(rest).forEach((id) => {
        const e = exps[id];
        picks.push({
          key: 'pk-' + id, code: e.code || id, name: e.name || 'Unnamed',
          res: (e.possible_results || []).map((r) => {
            const n = X.nextFrom(r), isOpen = n.k === 'open';
            const on = !!(w.after && w.after.exp === id && w.after.res === r.id);
            return {
              key: 'pr-' + r.id, label: r.label || 'Unnamed result', on: on ? 'true' : 'false', cls: 'etb-wpick' + (on ? ' on' : '') + (isOpen ? ' open' : ''),
              now: isOpen ? 'Not decided yet' : n.k === 'end' ? 'Now: ' + termLabel(n.t) : 'Now: ' + ((exps[n.id] || {}).code || n.id),
              pick: () => put((x) => { x.after = { exp: id, res: r.id }; x.err = ''; })
            };
          })
        });
      });
    }
    /* step 1: templates, then the plan */
    const applyTpl = (x, kind) => {
      const f = X.templateFill(kind, view, x.after);
      x.tpl = kind;
      ['name', 'hypothesis', 'toggle', 'test'].forEach((k) => { if (!x[k] || x.filled[k] === x[k]) { x[k] = f[k] || ''; x.filled[k] = x[k]; } });
      x.reads = f.reads; x.rows = f.rows; x.repeatOf = f.repeatOf || null;
      x.next = {}; Object.keys(f.next || {}).forEach((rid) => { const n = f.next[rid]; x.next[rid] = n.k === 'end' ? { k: 'end', t: endOk(n.t) } : n; });
      x.sig = f.rows.length ? f.reads.map((k) => k.id).join(',') : '';
      x.left = {}; x.err = '';
    };
    const tpls = W_TPLS.map((t) => ({
      key: 'tp-' + t[0], label: t[1], on: w.tpl === t[0] ? 'true' : 'false', off: t[0] === 'repeat' && (!pe || w.mode === 'edit'),
      pick: () => put((x) => applyTpl(x, t[0]))
    }));
    const setW = (f) => (e) => { const v = val(e); put((x) => { x[f] = v == null ? '' : String(v); }); };
    /* step 2: the key reads, and what one can be taken from: the experiment it follows, and the objective's KPIs */
    const readSet = (id, f) => (e) => { const v = val(e); put((x) => { const t = x.reads.find((q) => q.id === id); if (t) t[f] = v == null ? '' : String(v); }); };
    const reads = w.reads.map((k, i) => {
      const li = E.linkInfo(C, ctx, k), linked = !!k.source_kpi_gid, ks = E.krStat(C, ctx, k), isRange = (k.direction || '') === 'range';
      const unit = unitOf(k);
      return {
        key: 'wr-' + k.id, linked: linked, custom: !linked,
        name: k.name || '', setName: readSet(k.id, 'name'), nameText: li.name || 'KPI', nameAria: 'Key read ' + (i + 1) + ', its name',
        tag: li.linked ? 'Linked to ' + li.short : 'Unlinked: the KPI was removed', tagCls: li.linked ? 'tag' : 'tag etb-tag-bad', tagTitle: li.linked ? 'Linked to ' + li.label + '. The name and unit follow the KPI.' : 'The linked KPI was removed',
        unlink: () => put((x) => { const t = x.reads.find((q) => q.id === k.id); if (t) { t.name = li.name || t.name || ''; t.unit = li.unit || t.unit || ''; delete t.source_kpi_gid; } }),
        dir: E.sel(k.direction || '>=', DIRS_APP, (v) => put((x) => { const t = x.reads.find((q) => q.id === k.id); if (t) t.direction = v; })),
        v: k.critical_value == null ? '' : String(k.critical_value), setV: readSet(k.id, 'critical_value'), vPh: isRange ? 'low' : 'value',
        isRange: EXEC && isRange, hi: k.critical_value_hi == null ? '' : String(k.critical_value_hi), setHi: readSet(k.id, 'critical_value_hi'),
        unit: k.unit || '', setUnit: readSet(k.id, 'unit'), unitText: unit || 'no unit',
        statRo: linked, statText: ks.statistical ? (ks.statistic + (ks.readCount ? ' of ' + ks.readCount : '')) : 'Single value',
        stat: E.sel(k.statistic || '', STAT_OPTS, (v) => put((x) => { const t = x.reads.find((q) => q.id === k.id); if (t) { t.statistic = v || null; if (!v) t.readCount = null; } })),
        hasCount: !linked && !!k.statistic, count: k.readCount == null ? '' : String(k.readCount),
        setCount: (e) => { const s = String(val(e) == null ? '' : val(e)).trim(), num = s === '' ? null : Number(s); put((x) => { const t = x.reads.find((q) => q.id === k.id); if (t) t.readCount = (num != null && isFinite(num) && num > 0) ? num : null; }); },
        remove: () => put((x) => { x.reads = x.reads.filter((q) => q.id !== k.id); x.rows.forEach((row) => { delete row.cells[k.id]; }); }),
        removeAria: 'Remove the key read ' + (readName(k) || (i + 1))
      };
    });
    const addRead = (k) => put((x) => { x.reads.push(k); x.rows.forEach((row) => { row.cells[k.id] = 'any'; }); });
    const keyOf = (k) => (k.source_kpi_gid ? 'k:' + k.source_kpi_gid : 'n:' + readName(k).toLowerCase());
    const have = new Set(w.reads.map(keyOf));
    const sugs = [], more = [];
    if (pe && w.step === 2) (pe.key_reads || []).forEach((k) => {
      const kk = keyOf(k); if (have.has(kk) || !readName(k)) return; have.add(kk);
      sugs.push({ key: 'sg-p-' + k.id, label: readName(k) + (X.krReady(k) ? ' ' + E.krCrit(C, ctx, k) : ''), from: 'from ' + (pe.code || pe.id), add: () => addRead(Object.assign(jclone(k), { id: wrid('kr') })) });
    });
    if (w.step === 2) E.projectKpis(C, ctx).forEach((p) => {
      const kk = 'k:' + p.gid; if (have.has(kk)) return; have.add(kk);
      const kr = E.kpiRead(p, '');
      const item = { key: 'sg-k-' + p.gid, label: p.name + (X.krReady(kr) ? ' ' + X.critText(kr) : ''), from: p.short, add: () => addRead(E.kpiRead(p, wrid('kr'))) };
      if (sugs.length < 6) sugs.push(item); else more.push({ value: p.gid, label: p.name + ' (' + p.short + ')', item: item });
    });
    const moreSel = E.sel('', [{ value: '', label: 'Another KPI…' }].concat(more.map((m) => ({ value: m.value, label: m.label }))), (v) => { const m = more.find((x) => x.value === v); if (m) m.item.add(); });
    /* step 3: the outcomes, with Same as */
    const cov = X.coverage(X.rowsAsExp(w.reads, eff));
    const left = w.left || {};
    const addRow = (cells) => put((x) => { x.rows.push({ id: wrid('x'), label: '', concl: '', cells: jclone(cells), same: null, extra: [] }); });
    const notes = w.step === 3 ? notesVM(cov, left, {
      ro: false, addRow: addRow,
      leave: (key, on) => put((x) => { x.left = x.left || {}; if (on) x.left[key] = true; else delete x.left[key]; }),
      fix: (o) => put((x) => {
        if (o.fix.kind === 'narrow') { const t = x.rows.find((q) => q.id === o.fix.resultId); if (t) t.cells[o.fix.krId] = jclone(o.fix.cell); return; }
        const d = x.rows.find((q) => q.id === o.fix.drop); if (d) d.same = o.fix.keep;
      })
    }) : { notes: [], left: [], hasLeft: false };
    if (w.step === 3 && !w.rows.length) notes.notes = [{ key: 'none', cls: 'note t-warn', warn: true, ok: false, b: 'No results yet.', t: 'Add one for each outcome you could see.', hasT: true, acts: [] }];
    const rowsV = w.rows.map((r) => {
      const isTarget = w.rows.some((x) => x.same === r.id);
      const same = r.same ? w.rows.find((x) => x.id === r.same) : null;
      const cands = w.rows.filter((t) => t.id !== r.id && !t.same).filter((t) => { const te = eff.find((x) => x.id === t.id); return te && X.unionCells(te.cells, r.cells, w.reads); });
      const opts = [{ value: '', label: 'Its own result' }].concat(cands.map((t) => ({ value: t.id, label: 'Same as: ' + (t.label || 'an unnamed result') })));
      if (same && !cands.some((c) => c.id === same.id)) opts.splice(1, 0, { value: same.id, label: 'Same as: ' + (same.label || 'an unnamed result') });
      const shown = isTarget ? ((eff.find((x) => x.id === r.id) || r).cells) : r.cells;
      const rowSet = (f) => (e) => { const v = val(e); put((x) => { const t = x.rows.find((q) => q.id === r.id); if (t) t[f] = v == null ? '' : String(v); }); };
      return {
        key: 'wrow-' + r.id, own: !r.same, merged: !!r.same, cls: 'etb-wrow' + (r.same ? ' merged' : ''),
        label: r.label || '', setLabel: rowSet('label'), concl: r.concl || '', setConcl: rowSet('concl'),
        labelAria: 'Result name' + (r.label ? ': ' + r.label : ''), conclAria: 'What ' + (r.label || 'this result') + ' would mean',
        sameText: same ? 'Counted as ' + (same.label || 'the unnamed result') + '. Its mix widens that result.' : '',
        cells: cellsVM(C, 'w|' + r.id, w.reads, shown || {}, (krId, cell) => put((x) => { const t = x.rows.find((q) => q.id === r.id); if (t) t.cells[krId] = cell; }), { muted: !!r.same, lock: isTarget, unitOf: unitOf, nameOf: nameOf }),
        same: E.sel(r.same || '', opts, (v) => put((x) => { const t = x.rows.find((q) => q.id === r.id); if (t) t.same = v || null; })),
        canSame: !isTarget && opts.length > 1, noSame: isTarget, noSameText: 'Others count as this one', sameAria: 'Same as another result',
        hasExtra: (r.extra || []).length > 0, extraText: F.plural((r.extra || []).length, 'condition') + ' with no key read, kept as they are',
        remove: () => put((x) => { x.rows = x.rows.filter((q) => q.id !== r.id); x.rows.forEach((q) => { if (q.same === r.id) q.same = null; }); delete x.next[r.id]; }),
        removeAria: 'Remove ' + (r.label || 'this result')
      };
    });
    /* step 4: what happens next, and the preview */
    const par = X.resolveParents(view).parent;
    const others = ids.filter((id) => !(w.mode === 'edit' && id === w.expId));
    const nexts = w.step === 4 ? eff.map((r) => {
      const n = w.next[r.id] || { k: 'open' };
      const setN = (v) => put((x) => { const cur = x.next[r.id] || {}; x.next[r.id] = Object.assign({ name: cur.name || '' }, v); x.err = ''; });
      const elsewhere = (id) => { const p = par[id]; if (!p || (w.mode === 'edit' && p.experiment_id === w.expId && p.result_id === r.id)) return ''; const e = exps[p.experiment_id]; return e ? ' (after ' + (e.code || e.id) + ')' : ''; };
      return {
        key: 'wn-' + r.id, label: r.label || 'Unnamed result',
        segs: [['new', 'New experiment'], ['exp', 'One in the tree'], ['end', 'It ends'], ['open', 'Not decided']].map((sg) => ({
          key: 'sg-' + sg[0], label: sg[1], on: n.k === sg[0] ? 'true' : 'false', off: (sg[0] === 'exp' && !others.length) || (sg[0] === 'end' && !Object.keys(types).length),
          pick: () => setN(sg[0] === 'exp' ? { k: 'exp', id: (n.k === 'exp' && n.id) || others[0] } : sg[0] === 'end' ? { k: 'end', t: n.t || endOk('target_achieved') } : { k: sg[0] })
        })),
        isNew: n.k === 'new', isExp: n.k === 'exp', isEnd: n.k === 'end', isOpen: n.k === 'open',
        newName: n.name || '', setNewName: (e) => { const v = val(e); put((x) => { x.next[r.id] = { k: 'new', name: v == null ? '' : String(v) }; }); },
        newAria: 'The new experiment’s name, after ' + (r.label || 'this result'),
        exp: E.sel(n.id || '', others.map((id) => ({ value: id, label: (exps[id].code || id) + ' ' + (exps[id].name || 'Unnamed') + elsewhere(id) })), (v) => setN({ k: 'exp', id: v })),
        expAria: 'The experiment after ' + (r.label || 'this result'),
        end: E.sel(n.t || '', Object.keys(types).map((tk) => ({ value: tk, label: types[tk].label || tk })), (v) => setN({ k: 'end', t: v })),
        endAria: 'How it ends after ' + (r.label || 'this result')
      };
    }) : [];
    const prev = w.step === 4 ? writerPreview(C, ctx, entry, w) : null;
    const err = w.err || '';
    const doneText = w.step === 4 ? (w.mode === 'edit' ? 'Saves ' + code + (prev && prev.made.length ? ' and adds ' + F.list(prev.made) : '') : 'Creates ' + F.list([prev ? prev.code : code].concat(prev ? prev.made : []))) + (missingOf(w).length ? '. Something’s missing: you’ll see what first.' : '') : '';
    return {
      ok: true, missing: false,
      title: w.mode === 'edit' ? (w.written ? 'Write ' + code + ' step by step' : 'Write ' + code) : 'New experiment',
      sub: w.after ? 'After ' + afterText + (w.tpl && w.tpl !== 'blank' ? '. From ' + (W_TPLS.find((t) => t[0] === w.tpl) || ['', ''])[1] : '') : w.mode === 'edit' ? (code + ' ' + (exps[w.expId].name || '')) : (anyResults ? 'Choose where it starts' : 'It starts the tree'),
      steps: steps, sums: sums, hasSums: sums.length > 0,
      s0: w.step === 0, s1: w.step === 1, s2: w.step === 2, s3: w.step === 3, s4: w.step === 4,
      picks: picks, noPicks: w.step === 0 && !picks.length,
      pickNote: 'Results not decided yet come first. A result that already leads somewhere will lead to the new experiment instead.',
      tpls: tpls, tplWhat: W_WHAT[w.tpl || 'blank'] || '', showTpls: w.mode === 'new' || !w.written,
      name: w.name || '', setName: setW('name'), hyp: w.hypothesis || '', setHyp: setW('hypothesis'),
      toggle: w.toggle || '', setToggle: setW('toggle'), test: w.test || '', setTest: setW('test'), code: code,
      isRepeat: !!w.repeatOf, repeatText: w.repeatOf && exps[w.repeatOf] ? 'A linked copy of ' + (exps[w.repeatOf].code || w.repeatOf) + ': its fields follow the source until you change them.' : '',
      reads: reads, nReads: String(reads.length), noReads: !reads.length,
      addRead: () => addRead({ id: wrid('kr'), name: '', unit: '', critical_value: '', critical_value_hi: '', direction: '<=' }),
      sugs: sugs, hasSugs: sugs.length > 0 || more.length > 0, more: moreSel, hasMore: more.length > 0,
      heads: w.reads.map((k) => ({ key: 'wh-' + k.id, name: nameOf(k), crit: X.critText(Object.assign({}, k, { unit: unitOf(k) })), title: readName(k) })),
      rows: rowsV, nRows: String(eff.length),
      outcomesLine: w.reads.length > 4 ? 'More than four key reads: add the results you expect, and any mix left out is named below.' : F.plural(w.reads.length, 'key read') + ' give ' + F.plural(Math.pow(2, w.reads.length), 'outcome') + '. Name each one, or make it the same as another: each named one becomes a possible result.',
      addResult: () => { const g = cov.gaps.find((x) => !left[x.key]); const any = {}; w.reads.forEach((k) => { any[k.id] = 'any'; }); addRow(g ? g.cells : any); },
      notes: notes.notes, left: notes.left, hasLeft: notes.hasLeft,
      nexts: nexts, prev: prev, hasPrev: !!prev, prevTitle: view.title || entry.name || 'Logic tree',
      back: () => put((x) => { x.step = Math.max(x.pick ? 0 : 1, x.step - 1); x.err = ''; }), hasBack: w.step > (w.pick ? 0 : 1),
      next: goNext, nextLabel: w.step === 4 ? (w.mode === 'edit' ? 'Save' : 'Create experiment') : 'Next: ' + W_STEPS[w.step],
      canNow: w.step >= 1 && w.step <= 3, now: create, nowLabel: w.mode === 'edit' ? 'Save now' : 'Create now',
      hint: err || doneText, hintCls: err ? 'etb-werr push' : 'sub push', hasErr: !!err
    };
  }
  /* measured evidence under a key read once an outcome is recorded (today's __erObservedRow) */
  function observedRow(C, ctx, exp, k, st, unit) {
    const none = { hasObs: false, obsText: '', obsCls: '', hasChip: false, chip: '', chipTitle: '', hasVerdict: false, verdict: '', verdictCls: '' };
    const ao = exp.actual_outcome; const kv = ao && ao.key_read_values;
    if (!kv) return none;
    const xs = RD.keyReadValueList(kv[k.id]);
    if (!xs.length) return Object.assign({}, none, { hasObs: true, obsText: 'Not measured. This outcome was recorded without it.', obsCls: 'etb-obs st t-warn' });
    const sum = RD.statSummary(xs, st.statistic || 'average');
    let text = 'Measured ' + X.fmt(sum.value) + (unit ? ' ' + unit : '');
    if (st.statistical && sum.n > 1) text += ', n = ' + sum.n + (st.readCount ? ' of ' + st.readCount : '') + ', ' + (st.statistic || 'average') + (sum.sd != null ? ', sd ' + X.fmt(sum.sd) : '');
    let cls = 'etb-obs';
    if (st.statistical) { const comp = RD.readsComplete(sum.n, st.readCount); if (!comp.complete) { cls = 'etb-obs short'; text += '. Incomplete (' + comp.have + ' of ' + comp.expected + ' reads)'; } }
    let samps = ao.key_read_samples && ao.key_read_samples[k.id];
    if (!samps) { const ls = ao.key_read_sources && ao.key_read_sources[k.id]; if (ls && ls.sample) samps = [ls.sample]; }
    const hasCv = !(k.critical_value === '' || k.critical_value == null) && isFinite(Number(k.critical_value));
    const pass = hasCv && sum.value != null ? X.etbApplyOp(k.direction || '>=', sum.value, k.critical_value, k.critical_value_hi) : null;
    return {
      hasObs: true, obsText: text, obsCls: cls,
      hasChip: !!(samps && samps.length), chip: samps && samps.length ? (samps.length === 1 ? 'From ' + samps[0] : 'From ' + samps.length + ' samples') : '', chipTitle: samps ? samps.join(', ') : '',
      hasVerdict: pass != null, verdict: pass ? 'Meets target' : 'Misses target', verdictCls: 'st ' + (pass ? 't-ok' : 't-bad')
    };
  }

  /* ---------------------------------------------------------- read-only detail sheet */
  function detailVM(C, ctx, sh) {
    const entry = E.entry(C, ctx, sh.data.tid);
    const exp = entry && entry.view.experiments[sh.data.expId];
    if (!exp) return { missing: true, ok: false, title: 'Experiment not found' };
    const view = entry.view, types = view.terminal_types || {}, expId = exp.id;
    const reach = X.computeReachability(view); const rr = reach[expId];
    const out = X.resolveOutcome(exp); const ao = exp.actual_outcome;
    let lines = [];
    if (ao) {
      if (out && out.kind === 'sentinel') { lines = [{ k: 'Outcome', v: ao.result_id === 'other' ? 'Unanticipated' : 'Inconclusive' }]; if (ao.note) lines.push({ k: 'Note', v: ao.note }); if (out.conclusion) lines.push({ k: 'Conclusion', v: out.conclusion }); }
      else { lines = [{ k: 'Observed', v: out ? out.label : ao.result_id }]; if (ao.recorded_date) lines.push({ k: 'Recorded', v: ao.recorded_date + (ao.recorded_by ? ' by ' + ao.recorded_by : '') }); if (ao.note) lines.push({ k: 'Note', v: ao.note }); if (out && out.conclusion) lines.push({ k: 'Conclusion', v: out.conclusion }); }
    }
    let next = { isTerm: false, termText: '', termCls: '', isExp: false, isNone: true, code: '', name: '' };
    if (out && out.terminal) { const p = termPill(out.terminal, types); next = { isTerm: true, termText: p.text, termCls: p.cls, isExp: false, isNone: false, code: '', name: '' }; }
    else if (out && out.nextId && view.experiments[out.nextId]) { const t = view.experiments[out.nextId]; next = { isTerm: false, termText: '', termCls: '', isExp: true, isNone: false, code: t.code || out.nextId, name: t.name || '' }; }
    return {
      missing: false, ok: true,
      title: (exp.code || expId) + ' ' + (exp.name || ''),
      statusW: E.statusWord(exp.status || 'planned'), statusCls: E.statusCls(exp.status || 'planned'), hasReach: !!rr, reachW: rr ? E.REACH[rr] : '',
      hasVerdict: !!exp.hypothesis_verdict, verdict: 'Hypothesis ' + (exp.hypothesis_verdict || ''),
      hasHyp: !!exp.hypothesis, hyp: exp.hypothesis || '', hasToggle: !!exp.toggle, toggle: exp.toggle || '', hasTest: !!exp.test, test: exp.test || '',
      krs: (exp.key_reads || []).map((k) => ({ name: E.krName(C, ctx, k) || 'Unnamed', crit: E.krCrit(C, ctx, k) })), hasKrs: !!(exp.key_reads || []).length,
      hasOutcome: !!ao, lines: lines, next: next,
      results: (exp.possible_results || []).map((res) => {
        const observed = !!(ao && !X.isSentinel(ao.result_id) && ao.result_id === res.id);
        return { key: 'dr-' + res.id, label: res.label || res.id, observed: observed, cls: 'etb-res' + (observed ? ' obs' : ''), crit: critLines(C, ctx, res, exp.key_reads || []), hasConcl: !!res.conclusion, concl: res.conclusion || '', next: nextInfo(view, res, types) };
      }),
      hasResults: !!(exp.possible_results || []).length,
      editLabel: C.isRo() ? 'Open the editor' : 'Edit results',
      edit: () => E.open(C, ctx, entry.tid, expId, { edit: true })
    };
  }

  /* ---------------------------------------------------------- issues sheet */
  function issuesVM(C, ctx, sh) {
    const entry = E.entry(C, ctx, sh.data.tid) || E.trees(C, ctx).active;
    const view = entry.view;
    const issues = X.validateTree(view);
    const errs = issues.filter((i) => i.level === 'error'), warns = issues.filter((i) => i.level === 'warning');
    const row = (i, n) => { const e = i.ref && view.experiments[i.ref]; return { key: 'is' + n, cls: 'etb-irow ' + i.level, icon: i.level === 'error' ? 'Error' : 'Warning', iconCls: 'st ' + (i.level === 'error' ? 't-bad' : 't-warn'), text: i.message, rule: 'Rule ' + i.rule, hasRef: !!e, ref: e ? (e.code || i.ref) : '', open: () => { if (e) E.open(C, ctx, entry.tid, i.ref, { edit: true }); } }; };
    const groups = [];
    if (errs.length) groups.push({ key: 'g-e', title: F.plural(errs.length, 'error'), rows: errs.map(row) });
    if (warns.length) groups.push({ key: 'g-w', title: F.plural(warns.length, 'warning'), rows: warns.map((w, n) => row(w, n + 1000)) });
    return { title: issues.length ? 'Validation issues' : 'Validation issues', sub: issues.length ? (F.plural(errs.length, 'error') + (warns.length ? ', ' + F.plural(warns.length, 'warning') : '')) : 'Nothing to fix', groups: groups, empty: !issues.length };
  }

  /* ---------------------------------------------------------- KPI picker (inline in the editor; today's "Link a key read to a project KPI") */
  function pickVM(C, ctx, tid, expId) {
    const kpis = E.projectKpis(C, ctx);
    const ORDER = ['Initiative', 'Product', 'Component', 'Key results', 'Stage-gates'];
    const by = {}; kpis.forEach((k) => { (by[k.group] = by[k.group] || []).push(k); });
    const gord = ORDER.filter((g) => by[g] && by[g].length); Object.keys(by).forEach((g) => { if (gord.indexOf(g) < 0) gord.push(g); });
    return {
      empty: !kpis.length,
      groups: gord.map((g) => ({ key: 'pg-' + g, label: g, rows: by[g].map((k) => ({
        key: 'pk-' + k.gid, name: k.name, unit: k.unit ? '(' + k.unit + ')' : '', hasUnit: !!k.unit, label: k.label,
        pick: () => {
          const ok = E.edit(C, ctx, tid, (t) => {
            const exp = t.experiments && t.experiments[expId]; if (!exp) return false;
            const id = X.newKeyReadId(t, expId);
            (exp.key_reads || (exp.key_reads = [])).push(E.kpiRead(k, id));
            X.markOverride(exp, 'key_reads');
          }, { msg: 'Key read linked to ' + k.name + '.' });
          if (ok) E.viewDraft(C, { pick: false });
        }
      })) })),
      close: () => E.viewDraft(C, { pick: false })
    };
  }

  /* ---------------------------------------------------------- settings sheet */
  function settingsVM(C, ctx, sh) {
    const T = E.trees(C, ctx); const entry = T.active;
    const d = sh.d || {};
    const name = d.name != null ? String(d.name) : E.editor(C);
    const n = Object.keys(entry.view.experiments || {}).length;
    return {
      name: name, setName: (e) => C.setDraft({ name: e && e.target ? e.target.value : '' }),
      nameKey: (e) => { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); E.setEditor(C, name); C.closeSheet(); C.toast('Name saved. It is used for “recorded by” and the audit log.', 'ok'); } },
      save: () => { E.setEditor(C, name); C.closeSheet(); C.toast('Name saved. It is used for “recorded by” and the audit log.', 'ok'); },
      stored: 'Logic trees are saved with this objective in ' + (ctx.docKey || 'the division document') + ', like every other change. There is no separate storage to set up.',
      canClear: !C.isRo(),
      treeName: entry.name || 'this tree',
      clearAll: () => UNDO.ask(C, !n, {
        title: 'Clear “' + (entry.name || 'this tree') + '”?',
        body: 'All ' + F.plural(n, 'experiment') + ' in this logic tree are deleted and a blank tree is left in its place. This is saved right away. Other logic trees on this objective are kept, and KPI readings already posted stay on their KPIs. ' + UNDO.SAY,
        ok: 'Clear all data', danger: true,
        onOk: () => {
          const ok = E.edit(C, ctx, entry.virtual ? null : entry.tid, (t) => {
            const keep = { tid: t.tid, name: t.name, project_id: t.project_id || ctx.objId };
            Object.keys(t).forEach((k) => { delete t[k]; });
            Object.assign(t, X.emptyTree(ctx.objId + ':' + keep.tid), keep);
          }, n ? { msg: UNDO.q(entry.name || 'This tree') + ' cleared of its ' + UNDO.n1(n, 'experiment') + '. A blank tree is ready.', undo: { back: UNDO.q(entry.name || 'This tree') + ' is back, with its ' + UNDO.n1(n, 'experiment') + '.' } } : { msg: 'A blank tree is ready.' });
          if (ok) C.closeSheet();
        }
      })
    };
  }

  /* ---------------------------------------------------------- the module */
  MODS.etb = {
    state: () => ({ etb_view: 'graph', etb_zoom: {}, etb_off: {}, etb_json: null, etb_jsonMsg: null, etb_jsonIssues: null, etb_tests: null, etb_editor: E.editorStored(), etb_io: {}, etb_accOpen: false, etb_full: false, etb_fsAt: 0, etb_pan: {}, etb_fresh: null }),
    wide: ['etb.exp', 'etb.detail'],
    dialog: ['etb.write'],   /* the writer: a centred dialog over the page (kit/core.js sheetCls) */
    vm(C, ctx) {
      E.setClock(C);
      const T = E.trees(C, ctx);
      const entry = T.active;
      const ro = C.isRo();
      const view = C.state.etb_view || 'graph';
      const sheet = C.sheetOf('etb');
      const kind = sheet ? sheet.kind : '';
      const vm = {
        has: !!ctx.obj, ro: ro, canEdit: !ro, isExec: EXEC,
        treeLabel: T.list.length > 1 ? entry.name + (entry.title && entry.title !== entry.name ? ', ' + entry.title : '') : (entry.title || entry.name || 'Untitled logic tree'),
        vw: VIEWS.reduce((o, v) => { o[v[0]] = { label: v[1], on: view === v[0] ? 'true' : 'false', pick: () => C.setState({ etb_view: v[0] }) }; return o; }, {}),
        isOutline: view === 'outline', isGraph: view === 'graph', isWaterfall: view === 'waterfall', isJson: view === 'json', isTests: view === 'tests',
        addExp: () => E.openWriter(C, ctx, entry.tid, null),
        reload: () => { E.touch(C, ctx, 'loadedAt'); C.setState({ etb_json: null, etb_jsonMsg: null, etb_jsonIssues: null }); C.toast('Loaded at ' + F.time(C.now()) + ' for ' + ctx.objId + '.', 'ok'); },
        save: () => {
          if (!C.guard()) return;
          if (C.state.sim && C.state.sim.offline) { C.toast('You are offline. Changes stay here and save when the connection returns.', 'info'); return; }
          const nErr = X.validateTree(entry.view).filter((i) => i.level === 'error').length;
          E.edit(C, ctx, T.virtual ? null : entry.tid, () => true, { msg: 'Saved at ' + F.time(C.now()) + (nErr ? '. ' + F.plural(nErr, 'validation error') + ' remain' + (nErr === 1 ? 's' : '') + '.' : '.') });
        },
        openSettings: () => C.openSheet('etb.settings', {}, {}),
        /* full screen: an icon in the header; in full screen it says Exit full screen (one button, so the focus stays) */
        full: !!C.state.etb_full,
        panelCls: 'panel etb' + (C.state.etb_full ? ' etb-full' : ''),
        fs: {
          label: C.state.etb_full ? 'Exit full screen' : 'Full screen',
          cls: C.state.etb_full ? 'btn sm' : 'btn sm q ic',
          toggle: (e) => setFull(C, !C.state.etb_full, e),
          key: (e) => {
            if (!e || e.key !== 'Escape' || !C.state.etb_full) return;
            if (e.defaultPrevented || (typeof e.isDefaultPrevented === 'function' && e.isDefaultPrevented())) return;
            if (e.preventDefault) e.preventDefault();
            setFull(C, false, e);
          }
        },
        get st() { return C.memo('etb.st', () => statusVM(C, ctx, T, entry)); },
        get ol() { return C.memo('etb.ol', () => outlineVM(C, ctx, entry)); },
        get g() { return C.memo('etb.g', () => graphVM(C, ctx, entry)); },
        get wf() { return C.memo('etb.wf', () => wfVM(C, ctx, entry)); },
        get js() { return C.memo('etb.js', () => jsonVM(C, ctx, entry)); },
        get ts() { return C.memo('etb.ts', () => testsVM(C)); },
        get exp() { return kind === 'etb.exp' ? C.memo('etb.exp', () => editorVM(C, ctx, sheet)) : null; },
        get wr() { return kind === 'etb.write' ? C.memo('etb.wr', () => writerVM(C, ctx, sheet)) : null; },
        get det() { return kind === 'etb.detail' ? C.memo('etb.det', () => detailVM(C, ctx, sheet)) : null; },
        get iss() { return kind === 'etb.issues' ? C.memo('etb.iss', () => issuesVM(C, ctx, sheet)) : null; },
        get set() { return kind === 'etb.settings' ? C.memo('etb.set', () => settingsVM(C, ctx, sheet)) : null; }
      };
      return vm;
    },
    /* header search: experiments in every logic tree of this division's objectives */
    search(C, ctx, q) {
      const s = String(q || '').trim().toLowerCase(); if (!s) return [];
      const out = [];
      const doc = ctx.doc || {};
      Object.keys(doc.etbTrees || {}).forEach((objId) => {
        const obj = (ctx.allObjs || []).find((o) => o.id === objId); if (!obj) return;
        RD.etbTreesOf(doc.etbTrees[objId]).trees.forEach((t) => {
          if (t.went) return;
          Object.values(t.experiments || {}).forEach((e) => {
            if (!e || typeof e !== 'object') return;
            const hay = [e.code, e.name, e.hypothesis, e.test].filter(Boolean).join(' ').toLowerCase();
            if (hay.indexOf(s) < 0) return;
            out.push({
              label: (e.code || e.id) + ' ' + (e.name || ''), sub: 'Experiment in ' + (t.name || 'logic tree') + ', ' + (obj.statement || objId),
              go: () => {
                C.setState({ objId: objId, tab: 'exp', menu: '', sheets: [], q: '', searchOpen: false });
                const ctx2 = APP_CTX(C);
                const T2 = E.trees(C, ctx2);
                if (T2.activeTid !== t.tid) E.setActive(C, ctx2, t.tid);
                C.openSheet(e.actual_outcome ? 'etb.detail' : 'etb.exp', { tid: t.tid, expId: e.id }, { f: {} });
              }
            });
          });
        });
      });
      return out.slice(0, 12);
    }
  };
})(ETB);

/* ============================================================================
   The item cards (December 9; kit/items.js): a logic-tree experiment's card (what it tests, where it stands, its
   key reads and what they are trending toward) and a logic tree's (its experiments, the current step and what it
   has matched). Item ids carry the objective and the tree: 'exp:<objective>|<tree>|<experiment>',
   'tree:<objective>|<tree>'. The FMEA's evidence experiments are another kind ('evx', mods/fmea).
   ========================================================================== */
(function (E) {
  const X = E.core;
  E.itemOf = function (C, id) {
    const p = String(id).split('|');
    const x = ITEMS.octx(C, p[0]);
    if (!x) return null;
    const ctx = { doc: x.doc, docKey: x.docKey, divId: x.divId, objId: x.objId, obj: x.o, today: x.today, em: x.em, P: x.P };
    const T = E.trees(C, ctx);
    const entry = T.list.find((t) => t.tid === p[1]) || null;
    if (!entry) return null;
    return { p: p, x: x, ctx: ctx, T: T, entry: entry, exp: p[2] ? entry.view.experiments[p[2]] || null : null };
  };
  /* where the trending strip says it stands (mods/step), when the current step's module is on the page */
  function stripAtt(C, ctx, e) {
    if (typeof STEP === 'undefined' || !STEP || typeof STEP.strip !== 'function' || !E.EXEC) return null;
    let s = null;
    try { s = STEP.strip(C, ctx, e); } catch (err) { s = null; }
    if (!s || s.tone === 'none') return null;
    const m = /^(Matched|Trending toward): (.*)$/.exec(s.head);
    if (m && m[1] === 'Matched') return ITEMS.part.att('ok', [{ t: 'Matched: ' + m[2] + '.', b: true }, { t: ' Ready to conclude.' }], 'check');
    if (m) return ITEMS.part.att('warn', [{ t: 'Trending toward: ', b: true }, { t: m[2] + ', provisional' }], 'trend');
    return ITEMS.part.att(s.tone === 'warn' ? 'warn' : 'info', [{ t: s.head, b: true }].concat(s.sub ? [{ t: ' ' + s.sub }] : []), 'trend');
  }
  function outcomeAtt(e) {
    const ao = e.actual_outcome;
    if (!ao) return null;
    const r = (e.possible_results || []).find((y) => y.id === ao.result_id);
    const label = r ? r.label : ao.result_id === 'inconclusive' ? 'Inconclusive' : 'Another result';
    return ITEMS.part.att(ao.result_id === 'inconclusive' ? 'warn' : 'ok', [{ t: 'Concluded: ', b: true }, { t: label }], 'check');
  }
  function expItem(C, id) {
    const f = E.itemOf(C, id);
    if (!f || !f.exp) return null;
    const e = f.exp, ctx = f.ctx, view = f.entry.view;
    const st = E.derivedStatus(C, ctx, e);
    let parent = '';
    Object.keys(view.experiments || {}).some((k) => {
      const pe = view.experiments[k];
      const r = (pe.possible_results || []).find((y) => (y.next_experiment_ids || []).indexOf(e.id) >= 0);
      if (r) parent = 'after ' + (pe.code || pe.id) + ' › ' + (r.label || 'a result');
      return !!r;
    });
    const reach = X.computeReachability(view)[e.id];
    const T = ITEMS.part;
    const parts = [T.status([{ tone: E.STATUS_TONE[st] || 'none', word: E.statusWord(st) }], reach && reach !== 'active' ? [E.REACH[reach] || reach] : [])];
    if (e.hypothesis) parts.push(T.quote(e.hypothesis, 'Hypothesis'));
    const krs = e.key_reads || [];
    if (krs.length) {
      let measured = 0;
      parts.push(T.rows('Key reads', krs.map((k) => {
        const c = E.krCurrent(C, ctx, e, k), want = c.sample && c.sample.expected;
        if (c.n) measured++;
        return { tone: c.value == null ? 'none' : c.complete ? 'ok' : 'warn', name: E.krName(C, ctx, k), value: c.value == null ? 'No read' : X.fmt(c.value), vtone: c.value == null ? 'mut' : '', small: E.krCrit(C, ctx, k) + (want ? ' · ' + c.n + ' of ' + want : '') };
      }), measured + ' of ' + krs.length + ' measured'));
    }
    const att = outcomeAtt(e) || (st !== 'planned' ? stripAtt(C, ctx, e) : null);
    if (att) parts.push(att);
    return { kindLabel: 'Experiment', code: e.code || e.id, name: e.name || 'Untitled experiment', sub: (f.entry.name || 'Tree') + ' · ' + (parent || (e.id === view.root_experiment_id ? 'where the tree starts' : 'not reached from another experiment')), parts: parts };
  }
  function treeItem(C, id) {
    const f = E.itemOf(C, id);
    if (!f) return null;
    const view = f.entry.view, ctx = f.ctx;
    const ids = Object.keys(view.experiments || {});
    const reach = X.computeReachability(view);
    const count = { active: 0, pending: 0, not_pursued: 0 };
    ids.forEach((k) => { const r = reach[k] || 'pending'; count[r] = (count[r] || 0) + 1; });
    const sts = ids.map((k) => E.derivedStatus(C, ctx, view.experiments[k]));
    const term = X.terminalReached(view);
    const errs = X.validateTree(view).filter((i) => i.level === 'error').length;
    const word = term.reached ? 'Ended: ' + (term.label || 'a terminal') : !ids.length ? 'No experiments yet' : sts.some((s) => s !== 'planned') ? 'In progress' : 'Planned';
    const tone = term.reached ? E.termTone({ type: term.type }, view.terminal_types) : !ids.length ? 'none' : sts.some((s) => s !== 'planned') ? 'info' : 'none';
    const cur = E.current(f.entry);
    const T = ITEMS.part;
    const facts = [{ k: 'Experiments', v: ids.length ? ids.length + ': ' + F.list([count.active ? count.active + ' active' : '', count.pending ? count.pending + ' pending' : '', count.not_pursued ? count.not_pursued + ' not pursued' : '']) : 'None yet' }];
    if (cur.length) facts.push({ k: cur.length === 1 ? 'Current step' : 'Current steps', v: [].concat.apply([], cur.slice(0, 3).map((e, i) => [{ t: e.code || e.id, code: true }, { t: (e.name || 'Untitled') + (i < Math.min(cur.length, 3) - 1 ? '; ' : '') }])) });
    if (cur.length) facts.push({ k: 'Next steps', v: E.range(f.entry).text });
    const parts = [T.status([{ tone: tone, word: word }], [errs ? F.plural(errs, 'error') : 'No errors']), T.facts(facts)];
    const att = cur.length === 1 ? stripAtt(C, ctx, cur[0]) : null;
    if (att) parts.push(att);
    const active = f.T.activeTid === f.entry.tid;
    return { kindLabel: 'Logic tree', act: active ? 'Click to show it' : '', name: f.entry.name || 'Tree', sub: 'Logic tree of this objective' + (active ? ', shown now' : ''), parts: parts };
  }
  ITEMS.kind('exp', { label: 'Experiment', build: expItem });
  ITEMS.kind('tree', { label: 'Logic tree', build: treeItem });
})(ETB);
/* an open editor's fields, for what someone else changes while it's open (kit/safe.js) */
SAFE.edit('etb.write', { w: ['the experiment', () => null] });

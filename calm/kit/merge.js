/* ============================================================================
   Calm kit: three-way merge for the shared portfolio (live builds).
   When a portfolio save is refused because someone saved first (412), NET merges
     base   the portfolio as this page last loaded or saved it
     mine   the portfolio with this page's unsaved changes
     theirs the portfolio the other editor saved
   and saves the result: every field this page changed keeps its value, everything else comes from
   theirs. Lists of records with ids (objectives, milestones, KPIs…) merge record by record, so two
   people editing different objectives never touch each other's work.
   A real clash makes the merge give up (ok:false) and the caller reloads theirs:
     - one side deleted a record (or field) the other side changed
     - both sides added a record with the same id
   Both sides changing the same field is not a clash: this page's value wins, as today's Planning
   re-applies your change. A few values change as one (WHOLE): an objective's link to the objective above
   (layered OKRs, December 7) and the setting that lets owners change it. Both sides changing one keeps this
   page's, whole: merged field by field, two people's links could mix into one neither of them chose.
   Pure functions over JSON data; tested by test/merge.js.

   Safe saving (December 21, D-1 and D-5 to D-9; claude/suite-audit.md): every document merges now, a step at a time.
   MERGE.rebase replays this page's unsaved changes, oldest first, on what the others saved. Each step goes in whole or
   not at all, so a delete never leaves half of what it took with it:
     - both changed one field: this page's value goes in (it is the later save), and the other value is reported
     - one deleted what the other changed, or what the other added to: the first save stands, and the step is reported
     - both added a record under one id: this page's takes the next free one, and everything that names it follows
     - a rule of the caller's (a plan locked, an objective ended) can refuse a step
   Lists match record by record by whatever names their records (KEYS: a RAID entry's aid, a problem's rid…), records with
   no name by their places while neither side moved them, lists of plain values as sets (a value both sides replaced, such
   as an objective's one owner, is the same thing changed twice). A list keeps the order of the side that re-ordered it.
   A few fields change together (TOGETHER): a KPI's target with its direction and unit, a gate's passing. When both
   sides changed one of them, this page's go in together. What someone gives as one act (ACTS), such as an order's answer,
   is never made of two people's.
   Readings a KPI takes from the Analysis Portal's samples (December 23, SAMPLE) are worked out from the objective's rule, by
   the broker and by the page that changes the rule, so no step clashes over one: they go in after the merge.
   ========================================================================== */
const MERGE = (function () {
  /* the same data: field order doesn't matter, and a field holding undefined is one that isn't there (as in JSON) */
  function same(a, b) {
    if (a === b) return true;
    if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
    const la = Array.isArray(a);
    if (la !== Array.isArray(b)) return false;
    if (la) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
      return true;
    }
    let n = 0;
    for (const k in a) { if (a[k] === undefined) continue; n++; if (b[k] === undefined || !same(a[k], b[k])) return false; }
    for (const k in b) if (b[k] !== undefined) n--;
    return n === 0;
  }
  function rec(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* what names a record in its list, first match wins; '@edge' is a dependency's two ends */
  const KEYS = ['id', 'aid', 'iid', 'did', 'rid', 'kid', 'mid', 'eid', 'cid', 'xid', 'krid', 'tid', 'tree_id', 'key_read_id', '@edge', 'gateId', 'kpiId', 'milestoneId', 'objectiveId'];
  /* the ones the app gives out: two people can be given the same one at once */
  const MADE = { id: 1, aid: 1, iid: 1, did: 1, rid: 1, kid: 1, mid: 1, eid: 1, cid: 1, xid: 1, krid: 1, tid: 1, tree_id: 1 };
  function keyOf(x, k) {
    if (!rec(x)) return null;
    if (k === '@edge') return x.fromGate && x.toGate ? x.fromGate + '>' + x.toGate : x.fromObj && x.toObj ? x.fromObj + '>' + x.toObj : x.fromMs && x.toMs ? x.fromMs + '>' + x.toMs : null;
    const v = x[k];
    return v == null || v === '' || typeof v === 'object' ? null : String(v);
  }
  /* the key every record of every one of these lists carries, each once in its own list; null when none does */
  function keyFor(lists) {
    for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i];
      if (lists.every((a) => { const seen = {}; return a.every((x) => { const v = keyOf(x, k); if (v == null || seen['$' + v]) return false; seen['$' + v] = 1; return true; }); })) return k;
    }
    return null;
  }
  /* made from what they are about, not given out: an objective's revised plan, a reading the page works out, the objective
     that continues another, the copies the closed one keeps and the line in an order handed over (RD.continuedId,
     RD.copyIdOf, rdcore.js orderLine), a sample's reading (RD.portal). Two of one name are one thing */
  const SOLE = /^catchup:|-calc-\d+$|~\d{4}Q[1-4]$|^OBJ-.*-C\d\dQ[1-4]-|^h-(deliver|sales)-|^UPD-PORT-/;
  function given(k, id) { return !!MADE[k] && !SOLE.test(id); }
  function byKey(a, k) { const m = {}; a.forEach((x) => { m[keyOf(x, k)] = x; }); return m; }
  function keysOf() {
    const out = [], seen = {};
    for (let i = 0; i < arguments.length; i++) {
      const o = arguments[i];
      if (!rec(o)) continue;
      Object.keys(o).forEach((k) => { if (!seen[k]) { seen[k] = 1; out.push(k); } });
    }
    return out;
  }

  const WHOLE = [/^\.objectives\[[^\]]*\]\.parent$/, /^\.okrLinks$/];
  function whole(path) { return WHOLE.some((re) => re.test(path)); }
  /* an order's acts, each given whole by someone at a moment (`at`): its answer, delivery, invoice, cancelling. Given on
     both sides they are two acts, never one made of parts of both */
  const ACTS = /^\.orders\.[^.[]+\.(agreement(\.(approval|customer))?|acceptance|invoice|cancelled|sentBack)$/;
  function twoActs(b, m, t, path) { const at = rec(b) ? b.at : undefined; return ACTS.test(path) && rec(m) && rec(t) && !same(m.at, at) && !same(t.at, at); }

  const TOGETHER = [
    [/\.kpis\[[^\]]*\]$/, ['targetType', 'statistic', 'readCount', 'direction', 'target', 'unit', 'rangeSpec']],
    [/\.kpis\[[^\]]*\]$/, ['linkParent', 'linkType', 'linkPriority', 'groupId']],
    [/\.stageGates\[[^\]]*\]$/, ['actualDate', 'status', 'completionMethod', 'overrideJustification', 'passedBy', 'openSince']],
    [/\.tiles\[[^\]]*\]$/, ['lane', 'col', 'enteredCol']],
    [/\.tasks\[[^\]]*\]$/, ['percentComplete', 'actualStart', 'actualEnd']],
    [/^\.orders\.[^.[]+\.steps\[[^\]]*\]$/, ['doneOn', 'doneAt', 'doneBy', 'via']],
    [/\.(objectives|initiatives|tasks)\[[^\]]*\]$/, ['plannedStart', 'plannedEnd']]
  ];
  /* the fields of a record both sides changed that go in together with this page's: { field: true } */
  function together(b, m, t, path) {
    const out = {};
    TOGETHER.forEach((g) => {
      if (!g[0].test(path)) return;
      const mine = g[1].some((f) => !same(m[f], b[f])), theirs = g[1].some((f) => !same(t[f], b[f]) && !same(t[f], m[f]));
      if (mine && theirs) g[1].forEach((f) => { out[f] = true; });
    });
    return out;
  }

  function merge(b, m, t, cx, path) {
    if (same(m, b)) return clone(t);           // this page didn't change it: theirs
    if (same(t, b)) return clone(m);           // they didn't change it: this page's
    if (same(m, t)) return clone(m);           // both made the same change
    if (whole(path) || twoActs(b, m, t, path)) return clone(m);   // one value: this page's, whole
    if ((rec(b) || b === undefined) && rec(m) && rec(t)) return mergeRec(b || {}, m, t, cx, path);
    if (Array.isArray(m) && Array.isArray(t) && (Array.isArray(b) || b === undefined)) return mergeArr(b || [], m, t, cx, path);
    return clone(m);                           // both changed one value: this page's change wins
  }
  function mergeArr(b, m, t, cx, path) {
    const k = keyFor([b, m, t]);
    if (k) return mergeList(b, m, t, cx, path, k);
    const B = J(b), M = J(m), T = J(t), once = (a) => a.length === new Set(a).size;
    /* records with no name, as many as before and in their places: each is the one that was there */
    if (inPlace(b, m, B, M) && inPlace(b, t, B, T)) return b.map((x, i) => merge(x, m[i], t[i], cx, path + '[' + i + ']'));
    /* one that both sides replaced, such as an owner: the same thing changed twice, so this page's list */
    if (B.some((x) => M.indexOf(x) < 0 && T.indexOf(x) < 0) && M.some((x) => B.indexOf(x) < 0) && T.some((x) => B.indexOf(x) < 0)) return clone(m);
    /* plain values, or records with no name: a set. Each side's additions are in, each side's removals are out */
    if (once(B) && once(M) && once(T)) {
      const out = weave(T.filter((x) => B.indexOf(x) < 0 || M.indexOf(x) >= 0), M.filter((x) => B.indexOf(x) < 0 || T.indexOf(x) >= 0), B, moved(B, M, T));
      const val = {};
      t.forEach((x, i) => { val[T[i]] = x; }); m.forEach((x, i) => { if (!(M[i] in val)) val[M[i]] = x; });
      return out.map((x) => clone(val[x]));
    }
    /* values that can repeat, such as readings: both sides added at the end */
    const pre = (a) => a.length >= b.length && B.every((x, i) => (a === m ? M : T)[i] === x);
    if (pre(m) && pre(t)) return clone(t.concat(m.slice(b.length)));
    return clone(m);
  }
  function J(a) { return a.map((x) => (typeof x === 'string' ? 's:' + x : JSON.stringify(x))); }
  function inPlace(b, a, B, A) { B = B || J(b); A = A || J(a); return b.length === a.length && b.length > 0 && b.every(rec) && a.every(rec) && A.every((x, i) => x === B[i] || B.indexOf(x) < 0); }
  /* did only this page re-order what all three have? */
  function moved(B, M, T) {
    const all = (a) => a.filter((x) => B.indexOf(x) >= 0 && M.indexOf(x) >= 0 && T.indexOf(x) >= 0).join('\u0001');
    return all(M) !== all(B);
  }
  /* one order from two: the order of `t`, or of `m` when this page moved things; what only the other list has goes in
     after the one it followed there, and after what the first list added at that spot (theirs before this page's) */
  function weave(t, m, base, mineMoved) {
    const lead = (mineMoved ? m : t).slice(), rest = mineMoved ? t : m, inBase = new Set(base);
    rest.forEach((x, i) => {
      if (lead.indexOf(x) >= 0) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) { const p = lead.indexOf(rest[j]); if (p >= 0) { at = p + 1; break; } }
      if (!mineMoved) while (at < lead.length && !inBase.has(lead[at]) && m.indexOf(lead[at]) < 0) at++;
      lead.splice(at, 0, x);
    });
    return lead;
  }
  /* people's work, rather than a value: a record, or a list of them */
  function holds(v) { return rec(v) || (Array.isArray(v) && v.some(rec)); }
  function mergeRec(b, m, t, cx, path) {
    const out = {}, tog = together(b, m, t, path);
    keysOf(t, m, b).forEach((k) => {
      const hb = has(b, k), hm = has(m, k), ht = has(t, k);
      if (tog[k]) { if (hm) out[k] = null; return; }   // filled in below, all of them from this page
      if (hb && !hm) {                         // this page removed the field: a value is cleared, the later save's way
        if (ht && !same(t[k], b[k]) && (holds(b[k]) || holds(t[k]))) clash(cx, path + '.' + k, 'removed here, changed there');
        return;
      }
      if (hb && !ht) {                         // they removed the field
        if (same(m[k], b[k])) return;
        if (holds(b[k]) || holds(m[k])) clash(cx, path + '.' + k, 'changed here, removed there'); else out[k] = clone(m[k]);
        return;
      }
      if (!hb && hm && ht) { out[k] = merge(undefined, m[k], t[k], cx, path + '.' + k); return; }
      if (!hb) { out[k] = clone(hm ? m[k] : t[k]); return; }
      out[k] = tog[k] ? clone(m[k]) : merge(b[k], m[k], t[k], cx, path + '.' + k);
    });
    Object.keys(tog).forEach((k) => { if (has(m, k)) out[k] = clone(m[k]); else if (!has(b, k)) delete out[k]; });
    return out;
  }
  function mergeList(b, m, t, cx, path, key) {
    const B = byKey(b, key), M = byKey(m, key), T = byKey(t, key);
    const val = {}, ids = (a) => a.map((x) => keyOf(x, key));
    ids(t).forEach((id) => {
      const inB = has(B, id), inM = has(M, id), at = path + '[' + id + ']';
      if (inB && !inM) {                       // this page deleted it
        if (!same(T[id], B[id])) clash(cx, at, 'deleted here, changed there');
        return;
      }
      if (!inB && inM) {                       // both sides added this id
        if (!given(key, id)) { val[id] = merge({}, M[id], T[id], cx, at); return; }   // not given out: both wrote about one thing
        if (!same(M[id], T[id])) clash(cx, at, 'added on both sides');
        val[id] = clone(T[id]);
        return;
      }
      val[id] = inM ? merge(B[id], M[id], T[id], cx, at) : clone(T[id]);
    });
    ids(m).forEach((id) => {
      if (has(T, id)) return;
      if (!has(B, id)) val[id] = clone(M[id]);   // this page's addition
      else if (!same(M[id], B[id])) clash(cx, path + '[' + id + ']', 'changed here, deleted there');
    });
    return weave(ids(t).filter((id) => has(val, id)), ids(m).filter((id) => has(val, id)), ids(b), moved(ids(b), ids(m), ids(t))).map((id) => val[id]);
  }
  function clash(cx, where, why) { cx.ok = false; cx.clashes.push(where.replace(/^\./, '') + ': ' + why); }

  /* three(base, mine, theirs) -> { ok, value, clashes } */
  function three(base, mine, theirs) {
    const cx = { ok: true, clashes: [] };
    const value = merge(base, mine, theirs, cx, '');
    return { ok: cx.ok, value: value, clashes: cx.clashes };
  }
  /* a division's document (the plan lock, December 8): versions this page added to an objective's Plan history while
     another editor added theirs go after theirs, renumbered (v and id), so the merge keeps both and the history stays
     in order. -> mine, or a copy with its new versions renumbered */
  function versionsAfter(base, mine, theirs) {
    const had = {};
    ((base && base.planVersions) || []).forEach((v) => { if (v && v.id != null) had[v.id] = 1; });
    const theirNew = ((theirs && theirs.planVersions) || []).filter((v) => v && !had[v.id]);
    if (!theirNew.length || !mine || !Array.isArray(mine.planVersions)) return mine;
    const top = {}, hit = {};
    ((theirs && theirs.planVersions) || []).forEach((v) => { if (v) top[v.objectiveId] = Math.max(top[v.objectiveId] || 0, Number(v.v) || 0); });
    theirNew.forEach((v) => { hit[v.objectiveId] = 1; });
    const out = clone(mine);
    out.planVersions.filter((v) => v && !had[v.id] && hit[v.objectiveId]).sort((a, b) => (Number(a.v) || 0) - (Number(b.v) || 0)).forEach((v) => {
      const nv = ++top[v.objectiveId];
      v.v = nv;
      v.id = 'PV-' + v.objectiveId + '-' + nv;
    });
    return out;
  }

  /* ---------- what changed: [{ path, op: 'set' | 'add' | 'del' | 'order', from, to }] ----------
     A path is a list of steps: a field's name, or { k, v } for the record whose k is v in a list (k '#': by its place) */
  function diff(a, b, path, out) {
    path = path || []; out = out || [];
    if (same(a, b)) return out;
    if (rec(a) && rec(b)) {
      keysOf(a, b).forEach((k) => {
        const p = path.concat([k]);
        if (!has(b, k)) out.push({ path: p, op: 'del', from: a[k] });
        else if (!has(a, k)) out.push({ path: p, op: 'add', to: b[k] });
        else diff(a[k], b[k], p, out);
      });
      return out;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const k = keyFor([a, b]);
      if (k && a.length + b.length) {
        const A = byKey(a, k), B = byKey(b, k);
        a.forEach((x) => { const v = keyOf(x, k); if (!has(B, v)) out.push({ path: path.concat([{ k: k, v: v }]), op: 'del', from: x }); else diff(x, B[v], path.concat([{ k: k, v: v }]), out); });
        b.forEach((x) => { const v = keyOf(x, k); if (!has(A, v)) out.push({ path: path.concat([{ k: k, v: v }]), op: 'add', to: x }); });
        const both = (l) => l.map((x) => keyOf(x, k)).filter((v) => has(A, v) && has(B, v)).join('\u0001');
        if (both(a) !== both(b)) out.push({ path: path, op: 'order', from: null, to: null });
        return out;
      }
      if (inPlace(a, b)) { a.forEach((x, i) => diff(x, b[i], path.concat([{ k: '#', v: String(i) }]), out)); return out; }
    }
    out.push({ path: path, op: 'set', from: a, to: b });
    return out;
  }
  function step(o, s) {
    if (o == null) return undefined;
    if (typeof s === 'object') return !Array.isArray(o) ? undefined : s.k === '#' ? o[Number(s.v)] : o.find((x) => keyOf(x, s.k) === s.v);
    return typeof o === 'object' && has(o, s) ? o[s] : undefined;
  }
  function get(o, path) { return path.reduce(step, o); }
  /* put a value back where it was: false when what held it is gone */
  function put(o, path, v) {
    const up = get(o, path.slice(0, -1)), last = path[path.length - 1];
    if (up == null || typeof up !== 'object') return false;
    if (typeof last === 'object') {
      if (!Array.isArray(up)) return false;
      const i = last.k === '#' ? (Number(last.v) < up.length ? Number(last.v) : -1) : up.findIndex((x) => keyOf(x, last.k) === last.v);
      if (v === undefined) { if (i >= 0) up.splice(i, 1); } else if (i >= 0) up[i] = clone(v); else up.push(clone(v));
      return true;
    }
    if (v === undefined) delete up[last]; else up[last] = clone(v);
    return true;
  }
  function pathText(path) { return path.map((s) => (typeof s === 'object' ? '[' + s.v + ']' : '.' + s)).join('').replace(/^\./, ''); }

  /* ---------- names two people were given at once ---------- */
  /* every text in a value, and every name in a map: visit(text) */
  function texts(v, visit) {
    if (typeof v === 'string') visit(v);
    else if (Array.isArray(v)) v.forEach((x) => texts(x, visit));
    else if (rec(v)) Object.keys(v).forEach((k) => { visit(k); texts(v[k], visit); });
  }
  /* a record kept in a map under a name given out, such as a tree's exp_004 */
  const INMAP = /_\d{2,}$/;
  /* the names of the records inside a value, itself included */
  function idsIn(v, out) {
    out = out || {};
    if (Array.isArray(v)) v.forEach((x) => idsIn(x, out));
    else if (rec(v)) Object.keys(v).forEach((k) => { if (MADE[k] && typeof v[k] === 'string' && v[k]) out[v[k]] = 1; else if (typeof v[k] === 'object') { if (INMAP.test(k) && rec(v[k])) out[k] = 1; idsIn(v[k], out); } });
    return out;
  }
  /* a value with names changed: whole texts and map keys only, never part of one */
  function rename(v, map) {
    if (typeof v === 'string') return has(map, v) ? map[v] : v;
    if (Array.isArray(v)) return v.map((x) => rename(x, map));
    if (rec(v)) { const o = {}; Object.keys(v).forEach((k) => { o[has(map, k) ? map[k] : k] = rename(v[k], map); }); return o; }
    return v;
  }
  /* the next free name after one: KR-EL-2026Q4-01-4 -> -5, exp_004 -> exp_005, anything else gets -2, -3… */
  function nextName(id, taken) {
    const m = /^(.*?)(\d{1,6})$/.exec(id);
    let n = m ? Number(m[2]) : 1, out;
    do { n++; out = m ? m[1] + String(n).padStart(m[2].length, '0') : id + '-' + n; } while (has(taken, out));
    return out;
  }
  /* records this step adds under a name the others' version already gave to something else -> { all: { old: new },
     at: [{ path, map }] }. A name used in more than one place (every key result has a step ST-1, every tree an exp_001)
     changes only inside the record that holds it; plan versions are numbered by versionsAfter */
  function clashNames(b, m, t) {
    const out = { all: {}, at: [] }, inBase = idsIn(b), take = idsIn(t, idsIn(m, idsIn(b)));
    const give = (id, holder) => {
      if (SOLE.test(id)) return;
      if (!has(inBase, id)) { if (!has(out.all, id)) { out.all[id] = nextName(id, take); take[out.all[id]] = 1; } return; }
      if (!holder.length) return;              // told apart by nothing: the merge refuses the step
      let a = out.at.find((x) => pathText(x.path) === pathText(holder));
      if (!a) { a = { path: holder, map: {}, take: idsIn(get(t, holder), idsIn(get(m, holder), idsIn(get(b, holder)))) }; out.at.push(a); }
      if (!has(a.map, id)) { a.map[id] = nextName(id, a.take); a.take[a.map[id]] = 1; }
    };
    const walk = (vb, vm, vt, path, holder) => {
      if (vm == null || vt == null || typeof vm !== 'object' || typeof vt !== 'object') return;
      if (Array.isArray(vm) && Array.isArray(vt)) {
        const lb = Array.isArray(vb) ? vb : [], k = keyFor([lb, vm, vt]);
        if (!k) return;
        const B = byKey(lb, k), T = byKey(vt, k);
        vm.forEach((x) => {
          const v = keyOf(x, k), at = path.concat([{ k: k, v: v }]);
          if (!has(T, v)) return;
          if (has(B, v)) walk(B[v], x, T[v], at, at);
          else if (given(k, v) && !same(x, T[v])) { const theirs = idsIn(T[v]); give(v, holder); Object.keys(idsIn(x)).forEach((id) => { if (id !== v && has(theirs, id) && !has(inBase, id)) give(id, holder); }); }
        });
        return;
      }
      if (!rec(vm) || !rec(vt)) return;
      Object.keys(vm).forEach((k) => {
        if (!has(vt, k) || (!path.length && k === 'planVersions')) return;
        const hb = rec(vb) && has(vb, k), at = path.concat([k]);
        /* a map of records under names given out, such as a tree's experiments */
        if (!hb && rec(vm[k]) && rec(vt[k]) && (vm[k].id === k || INMAP.test(k))) { if (!same(vm[k], vt[k])) give(k, holder.length ? holder : path.slice(0, -1)); return; }
        walk(hb ? vb[k] : undefined, vm[k], vt[k], at, holder);
      });
    };
    walk(b, m, t, [], []);
    return out;
  }
  function anyNames(n) { return Object.keys(n.all).length > 0 || n.at.length > 0; }
  /* a version of the document with those names changed */
  function renamed(doc, n) {
    const out = Object.keys(n.all).length ? rename(doc, n.all) : n.at.length ? clone(doc) : doc;
    n.at.forEach((x) => { const v = get(out, x.path); if (v !== undefined) put(out, x.path, rename(v, x.map)); });
    return out;
  }
  function addNames(to, n) {
    Object.assign(to.all, n.all);
    n.at.forEach((x) => { const had = to.at.find((y) => pathText(y.path) === pathText(x.path)); if (had) Object.assign(had.map, x.map); else to.at.push({ path: x.path, map: Object.assign({}, x.map) }); });
  }

  /* ---------- a delete on one side, a use of it on the other ---------- */
  /* what isn't a use: a plan version's snapshot and a log say what was, whatever happens to it later */
  const HISTORY = /^(planVersions|planLockLog)|\.(audit_log|history)$|\.(audit_log|history)\[/;
  /* ids of the records a side removed: { id: { path of the record that went, within } }. A name that is still used
     elsewhere (an exp_001 in another tree) counts only `within` the record that held it; '' is anywhere */
  function removed(d, after) {
    const out = {}, still = idsIn(after);
    d.forEach((c) => {
      if (c.op !== 'del' || HISTORY.test(pathText(c.path))) return;
      const last = c.path[c.path.length - 1], own = typeof last === 'object' ? last.v : last;
      let n = c.path.length - 2;
      while (n >= 0 && typeof c.path[n] !== 'object') n--;
      const holder = n >= 0 ? c.path.slice(0, n + 1) : c.path.slice(0, Math.max(0, c.path.length - 2));
      const names = idsIn(c.from);
      if (typeof last === 'string' && INMAP.test(last) && rec(c.from)) names[last] = 1;
      Object.keys(names).forEach((id) => { if (!has(out, id)) out[id] = { path: c.path, within: has(still, id) ? pathText(id === own ? holder : c.path) : '' }; });
    });
    return out;
  }
  function under(p, at) { return !at || p === at || p.indexOf(at + '.') === 0 || p.indexOf(at + '[') === 0; }
  /* a side's additions and new values that name one of those: [{ gone: id, path: the change }] */
  function uses(d, ids) {
    const out = [];
    if (!Object.keys(ids).length) return out;
    d.forEach((c) => {
      const at = pathText(c.path);
      if (c.op === 'del' || c.op === 'order' || HISTORY.test(at)) return;
      let hit = null;
      texts(c.to, (x) => { if (!hit && has(ids, x) && under(at, ids[x].within)) hit = x; });
      if (hit && c.op === 'set') { let had = false; texts(c.from, (x) => { if (x === hit) had = true; }); if (had) hit = null; }
      if (hit) out.push({ gone: hit, path: c.path });
    });
    return out;
  }

  /* ---------- readings worked out from the portal's samples ---------- */
  const SAMPLE = /^UPD-PORT-/;
  const ofSample = (u) => rec(u) && SAMPLE.test(String(u.id));
  /* a document without them (itself, when it has none) */
  function bare(d) { return rec(d) && Array.isArray(d.kpiUpdates) && d.kpiUpdates.some(ofSample) ? Object.assign({}, d, { kpiUpdates: d.kpiUpdates.filter((u) => !ofSample(u)) }) : d; }
  /* put them back into a merged document: a KPI's are this page's where its step changed them, else theirs; none for a KPI
     that went. The others keep their places in the list */
  function withSamples(value, b, m, t) {
    const by = (d) => { const o = {}; ((rec(d) && Array.isArray(d.kpiUpdates) && d.kpiUpdates) || []).filter(ofSample).forEach((u) => { (o[u.kpiId] = o[u.kpiId] || []).push(u); }); return o; };
    const B = by(b), M = by(m), T = by(t), mine = {}, on = {};
    if (!rec(value) || !Array.isArray(value.kpiUpdates) || !(Object.keys(M).length + Object.keys(T).length)) return value;
    (value.kpis || []).forEach((k) => { if (k) on[k.id] = 1; });
    Object.keys(Object.assign({}, B, M)).forEach((k) => { const s = (l) => (l || []).slice().sort((x, y) => (x.id < y.id ? -1 : 1)); if (!same(s(B[k]), s(M[k]))) mine[k] = 1; });
    const list = [], left = value.kpiUpdates.slice();
    t.kpiUpdates.forEach((u) => {
      if (ofSample(u)) { if (on[u.kpiId] && !mine[u.kpiId]) list.push(clone(u)); return; }
      const i = left.findIndex((x) => x && u && x.id === u.id);
      if (i >= 0 && u.id != null) list.push(left.splice(i, 1)[0]);
    });
    value.kpiUpdates = list.concat(left);
    Object.keys(mine).forEach((k) => { if (on[k]) (M[k] || []).forEach((u) => value.kpiUpdates.push(clone(u))); });
    return value;
  }

  /* one step of this page's (before -> after) on the others' version.
     -> { ok, value, clashes: [{ path, why: 'theirs' (they changed what this step deletes) | 'gone' (they deleted what it
          changes or adds to) | 'both' }] } */
  function join(b0, m0, t0) {
    const b = bare(b0), m = bare(m0), t = bare(t0);
    const cx = { ok: true, clashes: [], at: [] };
    const value = merge(b, m, t, cx, '');
    const dm = diff(b, m), dt = diff(b, t);
    const out = [];
    const add = (path, why) => { const k = pathText(path) + why; if (!out.some((x) => pathText(x.path) + x.why === k)) out.push({ path: path, why: why }); };
    /* a record one side deleted and the other changed, wherever in it the change is */
    const across = (dels, chgs, why) => dels.forEach((d) => { if (d.op !== 'del' || (typeof d.path[d.path.length - 1] === 'string' && !holds(d.from))) return; const p = pathText(d.path); if (chgs.some((c) => { const q = pathText(c.path); return under(q, p) && !(c.op === 'del' && q === p); })) add(d.path, why); });
    across(dm, dt, 'theirs');
    across(dt, dm, 'gone');
    const mineGone = removed(dm, m), theirsGone = removed(dt, t);
    uses(dt, mineGone).forEach((u) => add(mineGone[u.gone].path, 'theirs'));
    uses(dm, theirsGone).forEach((u) => add(theirsGone[u.gone].path, 'gone'));
    if (!cx.ok && !out.length) out.push({ path: [], why: 'both' });
    return { ok: !out.length, value: withSamples(value, b0, m0, t0), clashes: out };
  }
  /* what a changed field is told as: a target's two ends are one value, and so is a value that changes whole */
  function unitOf(b, m, t, path) {
    for (let n = 1; n < path.length; n++) {
      const p = path.slice(0, n), at = '.' + pathText(p);
      if (/\.kpis\[[^\]]*\]\.target$/.test(at) || whole(at) || twoActs(get(b, p), get(m, p), get(t, p), at)) return p;
    }
    return path;
  }
  /* what this page's value took the place of: fields both sides changed, to different values */
  function tookOver(b, m, t, value) {
    b = bare(b); m = bare(m); t = bare(t);
    const list = [], out = {
      some: (fn) => list.some(fn),
      push: (x) => { const p = unitOf(b, m, t, x.path); if (p.length === x.path.length) list.push(x); else if (!list.some((y) => pathText(y.path) === pathText(p))) list.push({ path: p, theirs: clone(get(t, p)), mine: clone(get(value, p)) }); }
    };
    const mine = (c) => {
      if (c.op === 'order' || (c.op === 'del' && typeof c.path[c.path.length - 1] === 'object')) return;
      const tv = get(t, c.path), bv = get(b, c.path);
      /* a record both sides started, such as what was made on a line: field by field, as it merged */
      if (c.op === 'add' && rec(c.to) && rec(tv)) { Object.keys(c.to).forEach((k) => mine({ path: c.path.concat([k]), op: 'add', to: c.to[k] })); return; }
      if (same(tv, bv) || same(tv, c.to) || !same(get(value, c.path), c.to)) return;
      if (get(t, c.path.slice(0, -1)) === undefined) return;
      out.push({ path: c.path, theirs: clone(tv), mine: clone(c.to) });
    };
    diff(b, m).forEach(mine);
    /* fields that went in together with this page's, that only they had changed */
    diff(b, t).forEach((c) => {
      if (c.op !== 'set' || out.some((x) => pathText(x.path) === pathText(c.path))) return;
      const mv = get(m, c.path);
      if (same(mv, c.from) && !same(get(value, c.path), c.to) && same(get(value, c.path), mv)) out.push({ path: c.path, theirs: clone(c.to), mine: clone(mv) });
    });
    return list;
  }

  /* rebase(states, theirs, opt): this page's versions, from the last one the broker had to the one on screen, replayed on
     what the others saved.
       opt.before(b, m, t) -> m           this step's version adjusted first (plan versions renumbered)
       opt.join(b, m, t) -> { ok, value, clashes }   another way to merge a step (the orders)
       opt.refuse(b, m, t) -> null | { why, path? }  a rule that stops a step (a plan locked, an objective ended)
       opt.after(value, b, m) -> void     what a merged version needs (a new plan version's snapshot taken again)
     -> { value, states: the replayed versions, replaced: [{ path, theirs, mine }],
          lost: [{ why, path, before, after, there }], renamed: { old: new }, renamedAt: [{ path, map }] (names changed
          inside one record), steps, kept } */
  function rebase(states, theirs, opt) {
    opt = opt || {};
    const names = { all: {}, at: [] }, out = { value: clone(theirs), states: [], replaced: [], lost: [], renamed: names.all, renamedAt: names.at, steps: 0, kept: 0, extra: [] };
    for (let i = 1; i < states.length; i++) {
      let b = states[i - 1], m = states[i];
      if (same(b, m)) continue;
      out.steps++;
      if (anyNames(names)) { b = renamed(b, names); m = renamed(m, names); }
      const t = out.value;
      const fresh = opt.join ? { all: {}, at: [] } : clashNames(b, m, t);
      if (anyNames(fresh)) { m = renamed(m, fresh); addNames(names, fresh); }
      if (opt.before) m = opt.before(b, m, t);
      const no = opt.refuse ? opt.refuse(b, m, t) : null;
      const r = no ? { ok: false, clashes: [].concat(no) } : (opt.join || join)(b, m, t);
      if (!r.ok) {
        (r.clashes && r.clashes.length ? r.clashes : [{ path: [], why: 'both' }]).forEach((c) => out.lost.push({ why: c.why || 'both', path: c.path || [], note: c, before: b, after: m, there: t }));
        out.states.push(clone(t));
        continue;
      }
      out.kept++;
      if (r.moved || r.serials) out.extra.push({ moved: r.moved || [], serials: r.serials || [] });
      if (opt.after) opt.after(r.value, b, m);
      tookOver(b, m, t, r.value).forEach((x) => { const k = pathText(x.path), had = out.replaced.find((y) => pathText(y.path) === k); if (had) had.mine = x.mine; else out.replaced.push(x); });
      out.value = r.value;
      out.states.push(clone(r.value));
    }
    /* a later step may have changed the value again, or taken theirs after all */
    out.replaced = out.replaced.map((x) => Object.assign(x, { mine: clone(get(out.value, x.path)) })).filter((x) => get(out.value, x.path.slice(0, -1)) !== undefined && !same(x.mine, x.theirs));
    return out;
  }

  /* a step done again on purpose ("Delete it anyway"): what it removed goes, with what was added to it since */
  function redo(cur, b, m) {
    const out = clone(cur), d = diff(b, m), gone = {};
    const went = removed(d, m);
    Object.keys(went).forEach((id) => { if (!went[id].within) gone[id] = 1; });
    d.forEach((c) => { if (c.op === 'del') put(out, c.path, undefined); else if (c.op !== 'order') put(out, c.path, c.to); });
    const uses1 = (x) => { let hit = false; texts(x, (v) => { if (has(gone, v)) hit = true; }); return hit; };
    for (let n = 0; n < 8; n++) {
      let more = false;
      Object.keys(out).forEach((k) => {
        if (!Array.isArray(out[k]) || HISTORY.test(k)) return;
        const old = Array.isArray(b[k]) ? b[k] : [], key = keyFor([out[k], old]);
        if (!key) return;
        const B = byKey(old, key);
        const keep = out[k].filter((x) => { if (has(B, keyOf(x, key)) || !uses1(x)) return true; Object.keys(idsIn(x)).forEach((id) => { gone[id] = 1; }); more = true; return false; });
        out[k] = keep;
      });
      if (!more) break;
    }
    return out;
  }

  /* ---------- an open editor (F-2) ----------
     The data changed under a draft. was: the draft as the editor opened it; mine: as it is now; live: as the editor would
     open now; marks: what was already said. A field nobody touched here takes the new value; one that was touched keeps
     the person's. -> { draft, marks: { field: { was, theirs, mine: touched } }, changed } */
  function draft(was, mine, live, marks) {
    const d = Object.assign({}, mine), mk = Object.assign({}, marks || {});
    let changed = false;
    keysOf(was, live).forEach((k) => {
      if (same(was[k], live[k])) return;
      changed = true;
      const first = mk[k] && !mk[k].mine && mk[k].was !== undefined ? mk[k].was : was[k];
      if (same(mine[k], was[k])) {
        if (has(live, k)) d[k] = clone(live[k]); else delete d[k];
        if (same(first, live[k])) delete mk[k]; else mk[k] = { was: clone(first), theirs: clone(live[k]), mine: false };
        return;
      }
      if (same(mine[k], live[k])) { delete mk[k]; return; }
      if (typeof mine[k] === 'object' && typeof live[k] === 'object' && mine[k] && live[k]) {
        const cx = { ok: true, clashes: [] };
        d[k] = merge(was[k], mine[k], live[k], cx, '.' + k);
        const lost = !cx.ok || tookOver({ x: was[k] }, { x: mine[k] }, { x: live[k] }, { x: d[k] }).length > 0;
        mk[k] = { was: clone(was[k]), theirs: clone(live[k]), mine: lost, part: true };
        return;
      }
      mk[k] = { was: clone(was[k]), theirs: clone(live[k]), mine: true };
    });
    return { draft: d, marks: mk, changed: changed };
  }

  return { three: three, same: same, versionsAfter: versionsAfter, diff: diff, get: get, put: put, pathText: pathText, join: join, rebase: rebase, redo: redo, draft: draft, rename: rename, nextName: nextName, idsIn: idsIn, keyOf: keyOf, clone: clone };
})();

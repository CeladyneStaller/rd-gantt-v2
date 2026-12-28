/* ============================================================================
   trend: scores over time (December 23, 2026; N-3 of the suite audit, T-1 to T-6 all A; claude/scores-over-time.md).
   The broker works every score out as each night ends and keeps it (broker/score_*.py, with RD.nightScores); this draws
   the lines, says what moved, and why:
     Planning           the company's, each unit's and each division's score for the quarter; what moved since last week;
                        a division's and an objective's line on their sheets; the change on each objective's tile
     Execution, Sales   an objective's line beside its score, and every change to it (the sheet trend.days)
     My Projects        the change under each score, and in the mean
     all four           a KPI that reads other work: its value each night, in its readings. An objective's hover card: a line
   The record, as GET /scores answers it (broker/score_store.py):
     { nights: [[first, last], …], hand: [day, …], taken: { day: ms }, s: { key: [[day, number or null], …] }, missed }
     A number holds until the next one. Keys: o: objective, k: key result, i: initiative, d: u: c: division, unit and
     company (with @quarter that quarter's objectives, without it overall), v: the value of a KPI that reads other work.
   Live it is C.net.scores, asked for beside the documents and never waited for; the sample's own is C.D.scores (seed.js).
   With none (a broker from before, or one that keeps no nights) everything here is null, and each page draws as it did.
   A night's number is the score as that day ended, and stays as it was kept; the last point of a line is the page's own
   score now. A change is the difference of the two whole numbers shown (F.score), so it always adds up on screen. What
   moved names key results and readings, never who made them (T-6 A). Nothing here writes a document.
   ========================================================================== */
const TR = (function () {
  const HOUR = 3600000, LONG_WEEKS = 3, YOUNG_DAYS = 28;
  const rec = (C) => (LIVE ? (C.net && C.net.scores) || null : C.D.scores || null);
  /* a line and its list are worked out again when the documents, the record, the day or the choice of since changes, not on
     every drawing: Execution draws its header at every key pressed (key: what else it depends on) */
  let last = null, nth = 0;
  function held(C, key, fn) { const r = rec(C); if (r !== last) { last = r; nth++; } return C.keep(['trend', nth, C.today(), since(C), key].join('|'), fn); }
  const num = (v) => (v == null || !isFinite(v) ? null : Number(F.score(v)));   // the whole number the page shows
  const inkOf = (v) => 'num strong tx-' + F.band(v);
  const objOf = (C, id) => ((C.D.portfolio || {}).objectives || []).find((o) => o && o.id === id) || null;   // PLAN is Planning's alone
  const divName = (P, id) => PLAN.nameOf(PLAN.byId(P, 'division', id));

  /* ------------------------------------------------------------ the record */
  async function ask(C, opts) {
    const n = C.net;
    n.scoresAt = Date.now(); n.scoresDay = C.today();
    let r = null;
    try { r = await NET.call('GET', '/scores', undefined, null, opts); } catch (e) {
      if (e.aborted) return;                                                 // the load it belonged to was dropped: the next one asks
      if (e.status !== 404) { n.scoresAt -= HOUR - 60000; return; }    // no answer: what the page has stands, and in a minute it asks again
    }
    n.scores = r && r.on ? r : null;
    if (n.loaded) C.bump();   // before that nothing they'd show on is drawn
  }
  /* a night is added once a day: asked again after an hour, and as soon as the day turns */
  function again(C) { const n = C.net; if (Date.now() - (n.scoresAt || 0) > HOUR || n.scoresDay !== C.today()) return ask(C); }

  const runs = (C) => (rec(C) || {}).nights || [];
  function nights(C, from, to) { const out = []; runs(C).forEach((r) => { for (let d = Math.max(r[0], from); d <= Math.min(r[1], to); d++) out.push(d); }); return out; }
  function val(C, key, day) { const l = (rec(C) || { s: {} }).s[key]; let v = null; if (l && day != null) for (let i = 0; i < l.length && l[i][0] <= day; i++) v = l[i][1]; return v; }
  const known = (C, key) => ((rec(C) || { s: {} }).s[key] || []).some((x) => x[1] != null);
  /* when a night's copy was taken: 9:00 UTC the morning after (broker/score_store.py ends), unless the record says when */
  function ends(C, day) { const t = (rec(C) || {}).taken || {}; return t[day] != null ? t[day] : F.msOfDay(day + 1) + 9 * HOUR; }
  /* the night nearest a day, before today; of two as near, the earlier */
  function nearest(C, want) {
    let best = null;
    runs(C).forEach((r) => { const hi = Math.min(r[1], C.today() - 1); if (r[0] > hi) return; const d = K.clamp(want, r[0], hi); if (best == null || Math.abs(d - want) < Math.abs(best - want)) best = d; });
    return best;
  }
  /* the first night of those since which a number has read as it does now; null when it changed today */
  function heldFrom(C, key, now) {
    const l = (rec(C) || { s: {} }).s[key] || [], n = num(now);
    let d = null;
    for (let i = l.length - 1; i >= 0 && num(l[i][1]) === n; i--) d = l[i][0];
    return d;
  }

  /* ------------------------------------------------------------ since when (T-4 A)
     A week ago unless this person picked another in Planning, where the choice stands: kept on their account (/prefs, area
     planning, as the Gantt's years are) and in this browser for when nobody is signed in. Every other app says a week. */
  const SINCE = [['w', 'Last week'], ['m', '4 weeks ago'], ['q', '']], SINCE_LS = 'rd_scores_since';
  const pickOf = (v) => (SINCE.some((x) => x[0] === v) ? v : '');
  function kept() { try { const o = JSON.parse(window.localStorage.getItem(SINCE_LS) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  const me = (C) => { const v = C.viewer(); return v ? v.email : ''; };
  function since(C) {
    if (APP !== 'plan') return 'w';
    const p = (C.D.prefs || {}).planning || {};
    return pickOf(C.state.tr_since) || pickOf(p.scoresSince) || pickOf(kept()[me(C)]) || 'w';
  }
  function pickSince(C, v) {
    const who = me(C), o = kept();
    o[who] = v;
    try { window.localStorage.setItem(SINCE_LS, JSON.stringify(o)); } catch (e) { /* this page keeps it */ }
    if (LIVE && who) NET.pushPrefs(C, who, { scoresSince: v === 'w' ? null : v }, 'planning');
    C.setState({ tr_since: v });
  }
  /* the night a change is measured from, and how to say it. A night that isn't there gives way to the nearest one, and the
     words then name that night instead */
  function base(C, q) {
    const k = since(C), td = C.today();
    return C.memo('trend.base:' + k + q, () => {
      const r = F.qRange(q) || { start: td }, want = k === 'q' ? Math.min(r.start, td) - 1 : td - (k === 'm' ? 28 : 7), day = nearest(C, want);
      if (day == null) return null;
      const exact = day === want;
      return { day: day, since: !exact ? 'since ' + F.day(day) : k === 'w' ? 'since last week' : k === 'm' ? 'in 4 weeks' : 'since ' + F.day(r.start), from: F.day(exact && k === 'q' ? r.start : day) };
    });
  }
  /* the change of a number since that night: { up, down, same, first, gone } and its words; null when there is nothing to say */
  function delta(C, key, now, b) {
    const n = num(now), w = b ? num(val(C, key, b.day)) : null, is = { up: false, down: false, same: false, first: false, gone: false, n: 0, was: w, now: n };
    if (!b || (n == null && w == null)) return null;
    if (w == null) return Object.assign(is, { first: true, text: 'First score', cls: 'tr-d first', title: 'Its first score came after ' + b.from });
    if (n == null) return Object.assign(is, { gone: true, n: -w, text: 'No score', cls: 'tr-d', title: 'No score now, ' + w + ' on ' + b.from });
    return Object.assign(is, change(n - w), { n: n - w, title: n === w ? 'No change since ' + b.from : (n > w ? 'Up ' : 'Down ') + Math.abs(n - w) + ' since ' + b.from + ': ' + w + ' then, ' + n + ' now' });
  }
  function change(d, good) { return { up: d > 0, down: d < 0, same: !d, text: d ? String(Math.abs(d)) : 'No change', cls: 'tr-d ' + (!d ? 'same' : (good == null ? d > 0 : good) ? 'up' : 'down') }; }

  /* ------------------------------------------------------------ a line
     o: { key, now, from, to, at (the last point's day, today unless said), lo, hi, pace: [start, end], goal (a level it is
     read against), hits(day, before) }.
     Drawn in a box 1000 wide and 100 high, 0 at the bottom. A dotted piece joins what missing nights part */
  const path = (l) => l.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  function line(C, o) {
    const td = C.today(), at = o.at == null ? td : o.at, lo = o.lo || 0, hi = o.hi || 100, say = o.say || F.score, span = Math.max(1, o.to - o.from);
    const X = (d) => (d - o.from) / span * 1000, Y = (v) => 100 - (K.clamp(v, lo, hi) - lo) / (hi - lo) * 100, pct = (d) => (X(d) / 10).toFixed(2) + '%';
    const pts = nights(C, o.from, at - 1).map((d) => [d, val(C, o.key, d)]);
    if (o.now != null && at >= o.from) pts.push([at, o.now]);   // not for one that hasn't started
    const pieces = [], gaps = [];
    let run = null, prev = null;
    pts.forEach((p) => {
      if (p[1] == null) { run = null; prev = null; return; }
      if (prev && p[0] - prev[0] > (p[0] === td ? 2 : 1)) { gaps.push([[X(prev[0]), Y(prev[1])], [X(p[0]), Y(p[1])]]); run = null; }   // last night's copy is still to come just after midnight
      if (!run) pieces.push(run = []);
      run.push([X(p[0]), Y(p[1])]);
      prev = p;
    });
    const thin = (l) => l.filter((p, i) => !i || i === l.length - 1 || l[i - 1][1] !== p[1] || l[i + 1][1] !== p[1]);
    const drawn = pieces.map(thin), long = drawn.filter((l) => l.length > 1), seen = pts.filter((p) => p[1] != null), last = seen[seen.length - 1] || null;
    const out = {
      has: !!last, line: long.map(path).join(''), gap: gaps.map(path).join(''), pace: '',
      area: long.map((l) => path(l) + 'L' + l[l.length - 1][0].toFixed(1) + ' 100L' + l[0][0].toFixed(1) + ' 100Z').join(''),
      singles: drawn.filter((l) => l.length === 1 && !(last && Math.abs(l[0][0] - X(last[0])) < .01)).map((l) => ({ style: 'left:' + (l[0][0] / 10).toFixed(2) + '%;top:' + l[0][1].toFixed(1) + '%' })),
      dot: last ? 'left:' + pct(last[0]) + ';top:' + Y(last[1]).toFixed(1) + '%' : '', end: last ? say(last[1]) : '', endCls: 'tr-end' + endAt(seen, X, Y)
    };
    if (o.goal != null) {   // the level's words stand at the left, over it; at the right when the line runs through them there
      const by = (f) => Math.min.apply(null, [99].concat(seen.filter(f).map((p) => Math.abs(Y(p[1]) + 6 - Y(o.goal))))), l = by((p) => X(p[0]) < 220), r = by((p) => X(p[0]) > 780);
      out.goalAt = 'tr-ref' + (l < 9 && r > l ? ' r' : '');
      out.goalStyle = 'top:' + Y(o.goal).toFixed(1) + '%';
    }
    if (o.pace) out.pace = path([[X(o.pace[0]), 100], [X(o.pace[1]), 0]].concat(o.to > o.pace[1] ? [[1000, 0]] : []));
    if (o.hits) {
      const w = 100 / span;
      out.hits = seen.map((p, i) => {
        const x = X(p[0]) / 10, before = i ? seen[i - 1] : null, h = o.hits(p[0], before) || {};
        const note = h.note || (before && p[0] - before[0] > 1 && p[0] !== td ? 'The night before it here is ' + F.day(before[0]) : '');
        return { k: String(p[0]), style: 'left:' + (x - w / 2).toFixed(2) + '%;width:' + w.toFixed(2) + '%', dot: 'top:' + Y(p[1]).toFixed(1) + '%', cls: 'tr-hit' + (x > 50 ? ' l' : ''), title: p[0] === td ? 'Today' : F.day(p[0]), score: say(p[1]), rows: h.rows || [], note: note, hasNote: !!note };
      });
      out.weeks = seen.filter((p, i) => i === seen.length - 1 || (p[0] - o.from) % 7 === 0).map((p) => (p[0] === td ? 'today' : F.day(p[0])) + ' ' + say(p[1])).join(', ');
    }
    return out;
  }
  /* where the last point's number goes: beside it, in the empty part ahead. At the right edge there is none: over a level
     line (under it, near the top), and to its left when the line comes up or down to it */
  function endAt(seen, X, Y) {
    const last = seen[seen.length - 1];
    if (!last || X(last[0]) <= 930) return '';
    const back = seen.slice().reverse().find((p) => X(p[0]) <= X(last[0]) - 45), step = back ? Math.abs(Y(back[1]) - Y(last[1])) : 0;
    return step > 8 ? ' l l-by' : Y(last[1]) < 15 ? ' l' : ' l l-up';
  }
  const spark = (C, key, now, from, to, at) => line(C, { key: key, now: now, from: from, to: to, at: at });
  const gridOf = (lo, hi, say) => [hi, (lo + hi) / 2, lo].map((v, i) => ({ v: say(v), style: 'top:' + i * 50 + '%', cls: 'tr-gr' + (i === 2 ? ' base' : '') }));
  const GRID = gridOf(0, 100, String), ON_TRACK = 80, onTrack = (l) => ({ grid: GRID, hasRef: true, ref: { cls: l.goalAt, style: l.goalStyle, text: 'On track, ' + ON_TRACK } }), NO_REF = { hasRef: false, ref: { cls: '', style: '', text: '' } };
  const tick = (x, t, cls) => ({ t: t, style: 'left:' + x.toFixed(2) + '%', cls: 'tr-tk' + (cls || '') });
  const edge = (x) => (x < 4 ? ' a' : x > 96 ? ' z' : '');
  /* the first of each month, the quarter's ends and today. A date too near today gives way: one at an edge, which is
     written inwards from it, sooner. near: too near in a chart half as wide (a phone, the Overview in a narrower window) */
  function ticks(q, to, td) {
    const r = F.qRange(q), m = [r.start], X = (d) => (d - r.start) / (to - r.start) * 100, at = td <= to ? td : to > r.end ? to : null, out = [];
    for (let d = r.start + 1; d <= r.end; d++) if (F.dateOf(d).getUTCDate() === 1) m.push(d);
    m.push(r.end);
    m.forEach((d) => { const by = at == null ? 99 : Math.abs(X(d) - X(at)), e = edge(X(d)); if (by >= (e ? 11.5 : 8)) out.push(tick(X(d), F.day(d), e + (by < (e ? 21 : 15) ? ' near' : ''))); });
    if (at != null) out.push(tick(X(at), at === td ? 'Today' : F.day(at), (at === td ? ' now' : '') + edge(X(at))));
    return out;
  }
  /* a quarter's days. One that is over runs to its last day, or to the day its number last moved after that, so the line
     always ends on what it reads now */
  function daysOf(C, key, q, now) {
    const r = F.qRange(q), td = C.today(), held = td > r.end ? heldFrom(C, key, now) : null, at = td <= r.end || held == null ? td : Math.max(r.end, held);
    return { from: r.start, to: Math.max(r.end, at), at: at };
  }
  function quarter(C, key, q, now, o) {
    const w = daysOf(C, key, q, now);
    const l = line(C, Object.assign({ key: key, now: now, goal: ON_TRACK }, w, o));
    return Object.assign(l, onTrack(l), { ticks: ticks(q, w.to, C.today()), marks: [], from: w.from, to: w.to });
  }
  const said = (what, ch, now, d) => what + ', each night: ' + F.score(now) + ' now' + (d && !d.first && !d.gone ? ', ' + d.title.charAt(0).toLowerCase() + d.title.slice(1) : '') + (ch.weeks ? '. Week by week: ' + ch.weeks : '');
  /* the quarter a line follows: this one from its first score on; until then the last one that has a score */
  function shownQ(ctx, scoreIn) {
    if (scoreIn(ctx.qNow) != null) return ctx.qNow;
    const back = RD.boundsOf('company', null, ctx.P).filter((q) => F.qRange(q) && q < ctx.qNow).reverse();
    return back.find((q) => scoreIn(q) != null) || ctx.qNow;
  }

  /* ------------------------------------------------------------ what moved, and why */
  const docOf = (C, divId) => C.D.docs['EXEC-' + divId] || C.D.docs['BIZ-' + divId] || { keyResults: [], kpis: [], kpiUpdates: [] };
  const krsOf = (C, o) => (docOf(C, o.divisionId).keyResults || []).filter((k) => k.objectiveId === o.id).sort(K.byOrder);
  /* the readings behind a key result's change, from the documents as they are: "H₂ in O₂ crossover read 0.9%", "2 readings of
     Cell voltage"; one that reads other work by its value each night: "Median score went from 71% to 79%" */
  function reads(C, o, krId, after, to, live) {
    const d = docOf(C, o.divisionId), t0 = ends(C, after), t1 = live ? Infinity : ends(C, to), out = [];
    (d.kpis || []).filter((k) => k.hostType === 'keyResult' && k.hostId === krId).forEach((k) => {
      const name = k.name || 'KPI';
      if (k.pull) {
        const a = val(C, 'v:' + k.id, after), z = live ? RD.pulledValue(k) : val(C, 'v:' + k.id, to);
        if (a != null && z != null && F.n(a) !== F.n(z)) out.push(name + ' went from ' + F.u(a, k.unit) + ' to ' + F.u(z, k.unit));
        return;
      }
      const src = RD.readingSourceId(k, d.kpis), u = (d.kpiUpdates || []).filter((x) => x.kpiId === src && x.timestamp > t0 && x.timestamp <= t1);
      if (u.length === 1) out.push(name + (RD.definerOf(k, d.kpis).targetType === 'binary' ? (Number(u[0].value) >= 1 ? ' passed' : ' failed') : ' read ' + F.u(u[0].value, k.unit)));
      else if (u.length) out.push(u.length + ' readings of ' + name);
    });
    return F.list(K.uniq(out));
  }
  /* the key results that changed between two nights (or a night and now), the largest first */
  function krMoves(C, o, em, after, to, live) {
    const out = [];
    krsOf(C, o).forEach((k, i) => {
      const now = num(live ? RD.keyResultScore(k.id, em) : val(C, 'k:' + k.id, to)), was = num(val(C, 'k:' + k.id, after)), n = (now || 0) - (was || 0);
      if (now === was) return;
      const why = reads(C, o, k.id, after, to, live);
      out.push({ k: k.id, tag: 'KR' + (i + 1), name: k.statement || k.id, ch: was == null ? 'no score to ' + now : now == null ? was + ' to no score' : was + ' to ' + now, n: n, cls: 'num strong tx-' + (n > 0 ? 'ok' : n < 0 ? 'bad' : 'none'), why: why, hasWhy: !!why });
    });
    return out.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  }
  /* this quarter's objectives, and any other quarter's whose score changed: down first, the worst at the top, then the
     largest rises, then first scores; then the ones that haven't moved, and for how long */
  function moved(C, ctx, q) {
    const P = ctx.P, em = ctx.em, td = C.today(), b = base(C, q), r = F.qRange(q);
    if (!b) return null;
    const own = [], rows = [], still = [], none = [];
    (P.objectives || []).forEach((o) => {
      if (!RD.isCommitted(P, 'objective', o.id) || !ctx.divShows(PLAN.byId(P, 'division', o.divisionId) || {})) return;
      const here = o.quarter === q, now = RD.objectiveScore(o.id, em), d = delta(C, 'o:' + o.id, now, b);
      if (here) own.push(o); else if (!d || d.same) return;
      const div = divName(P, o.divisionId), people = F.people(RD.ownersOf(o));
      const row = { id: o.id, link: !ctx.present, name: o.statement || o.id, sub: [div, people, here ? '' : F.q(o.quarter)].filter(Boolean).join(', '), open: povOpen(C, 'objective', o.id), item: 'obj:' + o.id };
      if (!d) { none.push(row); return; }
      if (d.same) {
        const on = heldFrom(C, 'o:' + o.id, now), first = (runs(C)[0] || [])[0], es = SAFE.endOf(C, o.id);
        const wk = on == null ? 0 : Math.max(0, Math.floor((td - Math.max(on, o.plannedStart == null ? on : o.plannedStart)) / 7));   // before its planned start nothing was due to move
        const long = !es && d.now < 100 && wk >= LONG_WEEKS;
        still.push(Object.assign(row, { t: d.now + (es ? ', ' + RD.endWord(es).toLowerCase() + ' ' + F.day(es.endedDay) : on == null ? '' : ' since ' + F.day(on) + (on === first ? ' or earlier' : '')), wk: es ? -1 : wk, long: long, longText: long ? wk + ' weeks' : '' }));
        return;
      }
      const ks = d.first ? [] : krMoves(C, o, em, b.day, td, true);
      Object.assign(row, { d: d, here: here, score: F.score(now), scoreCls: inkOf(now), was: d.first ? '' : String(d.was), krs: ks.slice(0, 2), more: ks.length > 2 ? 'and ' + F.plural(ks.length - 2, 'more key result') : '', hasMore: ks.length > 2, first: d.first, why: '', sort: d.first ? 1e6 : d.n > 0 ? 1e3 - d.n : d.n,
        spark: spark(C, 'o:' + o.id, now, Math.min(r.start, td - 28), td) });
      if (d.first) {   // what joining did to its division's average, in the numbers shown
        const rest = (P.objectives || []).filter((x) => x.id !== o.id && x.divisionId === o.divisionId && x.quarter === o.quarter && RD.isCommitted(P, 'objective', x.id)).map((x) => RD.objectiveScore(x.id, em)).filter((v) => v != null);
        const by = here && rest.length ? num(K.mean(rest.concat([now]))) - num(K.mean(rest)) : 0, on = nights(C, b.day, td - 1).find((x) => val(C, 'o:' + o.id, x) != null);
        row.why = 'Its first score came ' + (on == null ? 'today' : 'on ' + F.day(on)) + (by ? ', and takes ' + div + ' ' + (by < 0 ? 'down ' : 'up ') + Math.abs(by) : '') + '.';
      }
      rows.push(row);
    });
    rows.sort((x, y) => x.sort - y.sort);
    still.sort((x, y) => y.wk - x.wk);
    const mine = rows.filter((x) => x.here), n = (f) => mine.filter(f).length, down = n((x) => x.d.down || x.d.gone), up = n((x) => x.d.up), fst = n((x) => x.first), other = rows.length - mine.length;
    const parts = [down ? down + ' down' : '', up ? up + ' up' : '', fst ? F.plural(fst, 'first score') : ''].filter(Boolean).join(', '), all = F.plural(own.length, F.q(q) + ' objective'), rest = other + ' from ' + (other === 1 ? 'another quarter' : 'other quarters');
    const level = !own.length ? 'no ' + F.q(q) + ' objectives yet' : own.length === 1 ? 'the one ' + F.q(q) + ' objective didn’t move' : 'none of the ' + all + ' moved';
    return {
      title: 'What moved ' + b.since, sub: b.from + ' to today. ' + (mine.length ? mine.length + ' of ' + all + ': ' + parts + (other ? ', and ' + rest : '') : other ? rest + ', and ' + level : F.cap(level)),
      rows: rows, none: !rows.length, noneText: 'No ' + F.q(q) + ' score has changed ' + b.since + '.',
      still: still, hasStill: still.length > 0, hasUnscored: none.length > 0, unscoredText: none.length === 1 ? 'One objective doesn’t have one yet' : none.length + ' objectives don’t have one yet'
    };
  }

  /* ------------------------------------------------------------ Planning's Overview */
  /* what the reader of a short or broken line has to know: where its first nights come from, a night that isn't there, a
     quarter that hasn't begun to score */
  function notes(C, ctx, q) {
    const R = rec(C), td = C.today(), out = [], byHand = R.hand || [], hand = byHand.filter((d) => d >= F.qRange(q).start), from = nights(C, 0, td - 1).find((d) => byHand.indexOf(d) < 0);
    if (from == null) out.push('Recorded each night from tonight.');
    else if (td - from <= YOUNG_DAYS || hand.length) out.push('Recorded each night since ' + F.day(from) + '.');
    if (nearest(C, td) != null) {
      if (hand.length) out.push(F.list(hand.map(F.day)) + (hand.length > 1 ? ' come from backups made by hand.' : ' comes from a backup made by hand.'));
      if (R.missed != null && R.missed < td) out.push('The night of ' + F.day(R.missed) + ' isn’t recorded yet. The broker keeps trying.');
    }
    if (q !== ctx.qNow) out.push(F.q(ctx.qNow) + '’s line starts with its first score.');
    return out.join(' ');
  }
  function overview(C, ctx) {
    const P = ctx.P, em = ctx.em, inC = (q) => RD.rollupCompany(P, em, q), q = shownQ(ctx, inC), cs = inC(q), td = C.today(), at = '@' + q;
    if (cs == null) return null;                                              // nothing in the plan has a score: the page as it was
    const b = base(C, q), r = F.qRange(q), divs = (P.divisions || []).filter(ctx.divShows), d = delta(C, 'c:' + at, cs, b);
    const divScore = {}, ch = quarter(C, 'c:' + at, q, cs, { hits: (day) => ({ rows: (P.divisions || []).map((x) => { const v = day === td ? (divScore[x.id] === undefined ? (divScore[x.id] = RD.score('division', x.id, P, em, q)) : divScore[x.id]) : val(C, 'd:' + x.id + at, day); return v == null ? null : { t: x.name || x.id, v: F.score(v) }; }).filter(Boolean) }) });
    ch.aria = said('Company score for ' + F.q(q), ch, cs, d);
    const part = (kind, x, scoreIn) => {                                      // a unit's or a division's own quarter, line and change
      const pq = shownQ(ctx, scoreIn), v = scoreIn(pq), key = kind + ':' + x.id + '@' + pq, pb = base(C, pq);
      if (v == null || !known(C, key)) return null;
      const w = daysOf(C, key, pq, v);
      return { q: F.q(pq), score: F.score(v), cls: inkOf(v), d: delta(C, key, v, pb), since: pb ? pb.since : '', spark: kind === 'd' ? spark(C, key, v, w.from, w.to, w.at) : null, aria: (x.name || x.id) + ', ' + F.q(pq) + ' score each night: ' + F.score(v) + ' now' };
    };
    const div = {}, unit = {}, note = notes(C, ctx, q);
    divs.forEach((x) => { div[x.id] = part('d', x, (y) => RD.score('division', x.id, P, em, y)); });
    (P.units || []).forEach((x) => { unit[x.id] = part('u', x, (y) => RD.rollupUnit(x.id, P, em, y)); });
    return {
      q: F.q(q), chart: ch, score: F.score(cs), scoreCls: inkOf(cs), d: d, since: b ? b.since : '', sub: 'The divisions’ mean for ' + (q === ctx.qNow ? 'this' : 'that') + ' quarter’s objectives, each night',
      note: note, hasNote: !!note, hasSeg: !!b && !ctx.present,   // present mode shows no control
      seg: SINCE.map((x) => ({ k: 'since-' + x[0], label: x[1] || F.day(r.start), on: String(since(C) === x[0]), pick: () => pickSince(C, x[0]) })),
      div: div, unit: unit, moved: moved(C, ctx, q)
    };
  }
  /* an objective's tile there: its change, when there is one */
  const tile = (C, o, now) => { const d = delta(C, 'o:' + o.id, now, base(C, o.quarter)); return d && !d.same ? d : null; };

  /* ------------------------------------------------------------ a division's and an objective's sheet, an objective's page */
  function rowOf(C, key, now, name, b, from, to, at, x) {
    const d = delta(C, key, now, b);
    return Object.assign({ k: key, name: name, spark: spark(C, key, now, from, to, at), d: d, was: d && d.was != null ? String(d.was) : '', score: F.score(now), cls: inkOf(now), none: now == null, tag: '', hasTag: false, link: false, open: null }, x || {});
  }
  function division(C, ctx, divId) {
    const P = ctx.P, em = ctx.em, td = C.today(), scoreIn = (x) => RD.score('division', divId, P, em, x), qs0 = shownQ(ctx, scoreIn);
    const qs = RD.boundsOf('division', divId, P).filter((x) => { const y = F.qRange(x); return y && y.start <= td && (x === qs0 || nights(C, y.start, Math.min(y.end, td)).some((d) => val(C, 'd:' + divId + '@' + x, d) != null)); }).reverse();
    const pick = C.state.tr_q, q = pick === 'all' || qs.indexOf(pick) >= 0 ? pick : qs0, all = q === 'all', cur = all || q === qs0, b = base(C, qs0), key = 'd:' + divId + (all ? '' : '@' + q), now = scoreIn(all ? null : q);
    if (scoreIn(qs0) == null && !qs.some((x) => known(C, 'd:' + divId + '@' + x))) return null;
    const objs = (P.objectives || []).filter((o) => o.divisionId === divId && RD.isCommitted(P, 'objective', o.id) && (all || o.quarter === q));
    const seen = (o, day, last) => (day === td && last ? num(RD.objectiveScore(o.id, em)) : num(val(C, 'o:' + o.id, day)));
    const hits = (day, before) => {
      const rows = [];
      if (before) objs.forEach((o) => { const a = seen(o, before[0]), z = seen(o, day, true); if (a !== z) rows.push({ t: o.statement || o.id, v: a == null ? 'first score, ' + z : z == null ? a + ' to no score' : a + ' to ' + z }); });
      return { rows: rows, note: objs.filter((o) => seen(o, day, true) != null).length + ' of ' + F.plural(objs.length, 'objective') + ' scored' };
    };
    let ch, from, to;
    if (all) {
      from = nights(C, 0, td).find((d) => val(C, key, d) != null);
      if (from == null) from = td - 30;
      to = td;
      ch = line(C, { key: key, now: now, from: from, to: to, goal: ON_TRACK, hits: hits });
      Object.assign(ch, onTrack(ch), { marks: [], ticks: [tick(0, F.day(from), ' a'), tick(100, 'Today', ' now z')] });
    } else {
      const r = F.qRange(q), marks = [];
      ch = quarter(C, key, q, now, { hits: hits });
      from = ch.from; to = ch.to;
      objs.forEach((o) => { const d = nights(C, from, Math.min(to, td - 1)).find((x) => val(C, 'o:' + o.id, x) != null); if (d != null && d > from && d > (runs(C)[0] || [0])[0] && marks.indexOf(d) < 0) marks.push(d); });
      ch.marks = marks.map((d) => ({ style: 'left:' + ((d - from) / (to - from) * 100).toFixed(2) + '%' }));
    }
    const d = cur ? delta(C, key, now, b) : null, name = divName(P, divId);
    ch.aria = said(name + ', ' + (all ? 'overall' : F.q(q)) + ' score', ch, now, d);
    return {
      chart: ch, score: F.score(now), cls: 'tr-big tx-' + F.band(now), d: d, since: d ? (d.first ? '' : b.since) : cur ? '' : 'Final',
      seg: qs.map((x) => ({ k: 'q-' + x, label: F.q(x), on: String(q === x), pick: () => C.setState({ tr_q: x }) })).concat([{ k: 'q-all', label: 'Overall', on: String(all), pick: () => C.setState({ tr_q: 'all' }) }]),
      hasMarks: ch.marks.length > 0, rowsHead: all ? 'Its objectives' : 'Its ' + F.q(q) + ' objectives',
      rows: objs.map((o) => { const at = endDay(C, o.id); return rowOf(C, 'o:' + o.id, RD.objectiveScore(o.id, em), o.statement || o.id, cur ? b : null, from, Math.min(to, td), at != null && at < td ? Math.max(from, at) : Math.min(to, td), { k: o.id, link: true, open: () => C.pushSheet('pov.detail', { type: 'objective', id: o.id }, {}) }); }).sort((x, y) => (x.none ? 1 : 0) - (y.none ? 1 : 0)),
      wasHead: b && cur ? b.from : '', nowHead: cur ? 'Now' : 'Final', chHead: b && cur ? 'Change' : ''
    };
  }
  /* the day an objective that has ended is read as of; null while it is open */
  function endDay(C, id) { const r = SAFE.endOf(C, id); return r ? SAFE.asOf(C, r) : null; }
  function objective(C, o, em) {
    const td = C.today(), q = o.quarter, at = endDay(C, o.id) == null ? td : endDay(C, o.id), over = at < td, b = base(C, F.qRange(q) ? q : F.qOfDay(td)), now = RD.objectiveScore(o.id, em), key = 'o:' + o.id, ks = krsOf(C, o), qr = F.qRange(q) || F.qRange(F.qOfDay(td));
    if (now == null && !known(C, key)) return null;
    const s = o.plannedStart != null ? o.plannedStart : qr.start, e = Math.max(s + 1, o.plannedEnd != null ? o.plannedEnd : qr.end), from = Math.min(s, at, nights(C, 0, at).find((x) => val(C, key, x) != null) || s), to = Math.max(e, at), used = K.clamp((at - s) / (e - s) * 100, 0, 100);
    const X = (d) => (d - from) / (to - from) * 100, tk = [], sayAt = over ? 'Ended ' + F.day(at) : td > e ? 'Today, ' + F.plural(td - e, 'day') + ' past its end' : td < s ? 'Today' : 'Today, ' + Math.round(used) + '% of the time used';
    if (X(at) > 9) tk.push(tick(0, F.day(from), ' a' + (X(at) < 38 ? ' near' : '')));
    if (to === e && X(at) < 91) tk.push(tick(100, F.day(e), ' z' + (X(at) > 54 ? ' near' : '')));
    if (to > e && X(at) - X(e) > 22) tk.push(tick(X(e), F.day(e), ''));
    tk.push(tick(X(at), sayAt, ' now' + (X(at) < 20 ? ' a' : X(at) > 80 ? ' z' : '')));
    const isNow = (d) => d === at && !over;
    const hits = (d, before) => { const rows = before ? krMoves(C, o, em, before[0], d, isNow(d)).map((x) => ({ t: x.tag + ' ' + x.name, v: x.ch })) : []; return { rows: rows, note: rows.length || (before && d - before[0] > 1) ? '' : 'No change' }; };
    const ch = Object.assign(line(C, { key: key, now: now, from: from, to: to, at: at, pace: [s, e], hits: hits }), NO_REF, { grid: GRID, ticks: tk, marks: [] });
    const d = over && b && at <= b.day ? null : delta(C, key, now, b), gap = now == null || over || td > e || td < s ? null : num(now) - Math.round(used);
    ch.aria = said('Score', ch, now, d) + (over ? '' : '. ' + Math.round(used) + '% of the time used');
    /* every night its number changed, newest first */
    const list = [];
    let prev = null;
    nights(C, from, at - 1).concat([at]).forEach((x) => {
      const n = num(x === at ? now : val(C, key, x));
      if (prev && n === prev[1]) { prev = [x, n]; return; }
      if (prev || n != null) {
        const far = prev && x - prev[0] > 1 && !(x === td && x - prev[0] === 2);
        list.unshift({ k: 'day-' + x, day: isNow(x) ? 'Today' : F.day(x), far: far ? 'since ' + F.day(prev[0]) : '', hasFar: !!far, was: prev && prev[1] != null ? String(prev[1]) : '', now: n == null ? 'no score' : String(n),
          d: !prev || prev[1] == null ? { up: false, down: false, first: true, text: 'First score', cls: 'tr-d first', title: 'Its first score' } : n == null ? { up: false, down: false, first: false, text: 'No score', cls: 'tr-d', title: 'No score from then on' } : Object.assign(change(n - prev[1]), { title: (n > prev[1] ? 'Up ' : 'Down ') + Math.abs(n - prev[1]) }),
          krs: prev && prev[1] != null ? krMoves(C, o, em, prev[0], x, isNow(x)) : [] });
      }
      if (n != null || prev) prev = [x, n];
    });
    return {
      name: o.statement || o.id, chart: ch, score: F.score(now), cls: 'tr-big tx-' + F.band(now), d: d, since: over && !d ? 'Final' : d && !d.first && b ? b.since : '', gap: gap == null ? '' : Math.abs(gap) + (Math.abs(gap) === 1 ? ' point ' : ' points ') + (gap >= 0 ? 'ahead of pace' : 'behind pace'),
      spark: spark(C, key, now, s, Math.max(e, at), at), nights: known(C, key), rowsHead: 'Its key results', wasHead: d && b ? b.from : '', nowHead: over ? 'Final' : 'Now', chHead: d && b ? 'Change' : '',
      rows: ks.map((k, i) => rowOf(C, 'k:' + k.id, RD.keyResultScore(k.id, em), k.statement || k.id, d ? b : null, from, at, at, { k: k.id, tag: 'KR' + (i + 1), hasTag: true })), list: list, n: String(list.length)
    };
  }

  /* ------------------------------------------------------------ My Projects, a KPI's readings, an objective's hover card */
  const small = (C, key, now) => { const d = delta(C, key, now, base(C, F.qOfDay(C.today()))); return d && !d.same ? d : null; };
  /* the mean of a list of objectives (each { o, sc }) and what it was: the ones that had a score that night */
  function mean(C, scored, mu) {
    const b = base(C, F.qOfDay(C.today())), was = b ? scored.map((e) => val(C, 'o:' + e.o.id, b.day)).filter((v) => v != null) : [], n = num(mu), w = was.length ? num(K.mean(was)) : null;
    return n == null || w == null ? { tr: null, since: '' } : { tr: Object.assign({ first: false, gone: false }, change(n - w), { title: 'Mean ' + w + ' on ' + b.from + ', ' + n + ' now' }), since: b.since };
  }
  /* a round number at or above x; for whole numbers one whose half is whole too */
  function round(x, whole) {
    const p = Math.pow(10, Math.floor(Math.log10(x)));
    return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 20].map((m) => Number((m * p).toPrecision(3))).find((v) => v >= x * (1 - 1e-9) && (!whole || Number.isInteger(v / 2)));
  }
  /* res: RD.pulledResult's; t: its target as its row reads it { target, direction } or null. A percentage is drawn on 0 to
     100, anything else from 0 to a round number above every value and the target */
  function kpi(C, k, res, t) {
    const key = 'v:' + k.id, td = C.today();
    if (!known(C, key) || res.value == null) return null;
    const own = objOf(C, k.objectiveId), oq = own && F.qRange(own.quarter) && F.qRange(own.quarter).start <= td ? own.quarter : F.qOfDay(td), r = F.qRange(oq), to = Math.max(r.end, td > r.end ? td : 0), b = base(C, oq);
    const goal = t && t.target != null && typeof t.target !== 'object' && isFinite(Number(t.target)) ? Number(t.target) : null, vals = nights(C, r.start, td - 1).map((d) => val(C, key, d)).concat([res.value, goal]).filter((v) => v != null);
    const low = Math.min.apply(null, vals.concat([0])), top = Math.max.apply(null, vals), pc = /^%/.test(k.unit || '') && low >= 0 && top <= 100, whole = vals.every((v) => Number.isInteger(v)), lo = low < 0 ? -round(-low, whole) : 0, hi = pc ? 100 : top > 0 ? round(top, whole) : whole ? 2 : 1, say = (v) => F.n(v);
    const aim = goal == null ? '' : 'Target ' + F.u(goal, k.unit), was = b ? val(C, key, b.day) : null, diff = was == null ? null : Number((res.value - was).toPrecision(6)), up = t && t.direction === 'down' ? diff < 0 : diff > 0;
    const l = line(C, { key: key, now: res.value, from: r.start, to: to, lo: lo, hi: hi, say: say, goal: goal, hits: () => ({ note: aim }) });
    return Object.assign(l, {
      grid: gridOf(lo, hi, say), hasRef: goal != null, ref: { cls: l.goalAt || '', style: l.goalStyle || '', text: aim }, ticks: ticks(oq, to, td), marks: [], head: 'Each night, ' + F.q(oq),
      d: diff == null ? null : Object.assign({ first: false, gone: false }, change(diff, t && t.direction === 'range' ? null : up), { text: diff ? F.u(Math.abs(diff), k.unit) : 'No change', title: diff ? (diff > 0 ? 'Up ' : 'Down ') + F.u(Math.abs(diff), k.unit) + ' since ' + b.from + ': ' + F.u(was, k.unit) + ' then' : 'No change since ' + b.from }, t && t.direction === 'range' && diff ? { cls: 'tr-d same' } : {}),
      since: diff == null ? '' : b.since, aria: (k.name || 'KPI') + ', each night: ' + F.u(res.value, k.unit) + ' now. Week by week: ' + l.weeks
    });
  }
  /* one line for the card: "Up 13 since last week, from 81"; '' when nothing is recorded or it hasn't been scored */
  function hover(C, o, now) {
    const b = rec(C) ? base(C, F.qOfDay(C.today())) : null, at = endDay(C, o.id), d = b && !(at != null && at <= b.day) ? delta(C, 'o:' + o.id, now, b) : null;
    if (!d) return '';
    return d.first ? 'First score, after ' + b.from : d.gone ? 'It was ' + d.was + ' on ' + b.from : d.same ? 'No change ' + b.since : (d.up ? 'Up ' : 'Down ') + Math.abs(d.n) + ' ' + b.since + ', from ' + d.was;
  }
  return { rec: rec, held: held, objOf: objOf, ask: ask, again: again, num: num, val: val, nights: nights, nearest: nearest, ends: ends, heldFrom: heldFrom, since: since, pickSince: pickSince, base: base, delta: delta, line: line, moved: moved, krMoves: krMoves,
    overview: overview, tile: tile, division: division, objective: objective, small: small, mean: mean, kpi: kpi, hover: hover };
})();

MODS.trend = {
  state: { tr_since: '', tr_q: '' },
  vm(C, ctx) {
    const out = { ov: null, div: null, obj: null, head: null, days: null }, s = C.sheet();
    if (!TR.rec(C)) return out;
    const obj = (o) => TR.held(C, 'obj|' + o.id, () => TR.objective(C, o, ctx.em));
    if (APP === 'plan') {
      if (ctx.tab === 'overview') out.ov = TR.held(C, 'ov|' + ctx.qNow + '|' + !!ctx.present + '|' + (ctx.P.divisions || []).filter(ctx.divShows).map((d) => d.id).join(), () => TR.overview(C, ctx));
      if (s && s.kind === 'pov.detail') {
        const o = s.data.type === 'objective' ? TR.objOf(C, s.data.id) : null;
        if (s.data.type === 'division' && PLAN.byId(ctx.P, 'division', s.data.id)) out.div = TR.held(C, 'div|' + s.data.id + '|' + (C.state.tr_q || ''), () => TR.division(C, ctx, s.data.id));
        if (o) { out.obj = obj(o); if (out.obj) out.obj.open = () => C.pushSheet('trend.days', { id: o.id }, {}); }
      }
      if (s && s.kind === 'trend.days') { const o = TR.objOf(C, s.data.id); if (o) out.days = obj(o); }
    } else if ((APP === 'exec' || APP === 'sales') && ctx.obj) {
      const o = obj(ctx.obj);
      if (o && o.nights) { o.open = () => C.openSheet('trend.days', { id: ctx.obj.id }, {}); out.head = o; }
      if (s && s.kind === 'trend.days') out.days = o;
    }
    return out;
  }
};

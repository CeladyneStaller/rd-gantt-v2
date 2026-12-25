/* Scores over time (December 23; N-3, claude/scores-over-time.md), headless: RD.nightScores, which works a night out for the
   broker and must give what the pages show; and mods/trend's figures on records made by hand: which night a change is
   measured from and how that is said, the line, what moved and why, a quarter that is over or hasn't begun to score, an
   objective that has ended, and a KPI's own scale. The screens: test/sc_trend.js.
     node test/trend.js out/Plan-A.dc.html */
const { Sim, done } = require('./dc');
const { scale } = require('./live/mkseed');
const s = new Sim(process.argv[2] || 'out/Plan-A.dc.html');
const { RD, TR, F, K, SAFE } = s.ns, C = s.c, D = C.D, TD = D.today, EL = 'EXEC-DIV-EL', FC = 'EXEC-DIV-FC', BD = 'BIZ-DIV-BD', BD1 = 'OBJ-BD-2026Q4-01';
const clone = (x) => JSON.parse(JSON.stringify(x)), docsOf = () => Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec);
const cut = (v) => (v == null ? undefined : Math.floor(v * 100) / 100), day = (t) => F.fromIso(t);
const HOUR = 3600000, END = (d) => F.msOfDay(d + 1) + 9 * HOUR;
const PT = 'BIZ-DIV-PT';
const abc = (o) => Object.keys(o).sort().map((k) => [k, o[k]]);   // the same numbers, whatever order they came in

/* ================================================================ RD.nightScores: what the pages show */
function want(docs, today) {
  /* the pages' own way: Planning's map, a model's as Product spec scores it (kit/core.js), the page's pull source */
  const P = docs.portfolio, m = {}, spec = {}, exec = {}, out = {}, put = (k, v) => { if (v != null) out[k] = cut(v); };
  Object.keys(docs).forEach((k) => { if (/^(EXEC|BIZ)-/.test(k)) m[k.replace(/^(EXEC|BIZ)-/, '')] = docs[k]; if (/^EXEC-/.test(k)) exec[k] = docs[k]; if (/^SPEC-/.test(k)) spec[k] = docs[k]; });
  const src = { portfolio: P, docs: m, spec: spec, orders: docs.orders || null, today: today, todayIso: F.iso(today) };
  RD.setPullSource(() => src);
  const em = RD.withPortfolio(P, Object.assign({}, m, spec));
  P.objectives.forEach((o) => put('o:' + o.id, RD.objectiveScore(o.id, em)));
  Object.keys(m).forEach((k) => { (m[k].keyResults || []).forEach((r) => put('k:' + r.id, RD.keyResultScore(r.id, em))); (m[k].kpis || []).forEach((x) => { if (x.pull) { const v = RD.pulledValue(x); if (typeof v === 'number') out['v:' + x.id] = Number(v.toPrecision(7)); } }); });
  P.initiatives.forEach((i) => put('i:' + i.id, RD.initiativeScoreParts(i.id, P, em, today).score));
  [null].concat(K.uniq(P.objectives.map((o) => o.quarter).filter(Boolean))).forEach((q) => {
    const at = q ? '@' + q : '';
    P.divisions.forEach((d) => put('d:' + d.id + at, q ? RD.score('division', d.id, P, em, q) : RD.rollupDivision(d.id, P, em)));
    P.units.forEach((u) => put('u:' + u.id + at, RD.rollupUnit(u.id, P, em, q)));
    put('c:' + at, RD.rollupCompany(P, em, q));
  });
  P.products.forEach((p) => {
    const mm = RD.withPortfolio(P, Object.assign({ DOC: spec['SPEC-' + p.divisionId] || {} }, exec)), cs = P.models.filter((x) => x.productId === p.id).map((x) => { const v = RD.objectiveScore(x.id, mm); put('m:' + x.id, v); return v; }).filter((v) => v != null);
    if (cs.length) put('p:' + p.id, K.mean(cs));
  });
  C.pullHook();
  return out;
}
const LEAD = 'OBJ-EL-2026Q4-03';
/* a leader's objective whose KPIs read other work */
function leader(docs) {
  const e = docs[EL], pull = (each, measure) => ({ v: 1, each: each, measure: measure, scope: { div: 'rd', quarter: 'current' }, follow: true, exclude: [], by: 'corey@celadyne.com', at: 1 }), kpi = (n, o) => Object.assign({ id: 'KPI-EL-2026Q4-03-' + n + '-1', objectiveId: LEAD, hostType: 'keyResult', hostId: 'KR-EL-2026Q4-03-' + n, targetType: 'statistical', order: 0, groupId: null, isDefiner: true }, o);
  docs.portfolio.objectives.push(Object.assign(clone(docs.portfolio.objectives.find((o) => o.id === 'OBJ-EL-2026Q4-02')), { id: LEAD, statement: 'Raise the standard of our technical work', owner: ['corey@celadyne.com'], plannedStart: day('2026-10-01'), plannedEnd: day('2026-12-31') }));
  e.keyResults.push({ id: 'KR-EL-2026Q4-03-1', objectiveId: LEAD, order: 1, statement: 'Technical objectives score 80 or better', trackingType: 'kpi' }, { id: 'KR-EL-2026Q4-03-2', objectiveId: LEAD, order: 2, statement: 'No gate runs late', trackingType: 'kpi' });
  e.kpis.push(kpi(1, { name: 'Median technical objective score', statistic: 'median', direction: 'up', target: 80, unit: '%', pull: pull('objective', 'score') }), kpi(2, { name: 'Stage-gates more than 10 days late', statistic: 'countAbove', threshold: 10, direction: 'down', target: 0, unit: 'gates', pull: pull('gate', 'daysLate') }));
  return docs;
}

s.step('a night’s scores are the pages’ own', () => {
  const docs = docsOf(), got = RD.nightScores(docs, TD);
  s.eq('every one of them, on the sample', abc(got), abc(want(docs, TD)));
  ['o:OBJ-EL-2026Q4-01', 'k:KR-EL-2026Q4-01-1', 'i:INIT-EL-01', 'd:DIV-FC', 'd:DIV-FC@2026Q4', 'u:UNIT-TECHNI', 'u:UNIT-TECHNI@2026Q4', 'c:', 'c:@2026Q4', 'm:MDL-EL-1-1', 'p:PRD-EL-1'].forEach((k) => s.ok(k in got, 'one of each kind: ' + k));
  s.ok(Object.keys(got).every((k) => got[k] != null && isFinite(got[k])), 'and nothing that has no score');
  const led = leader(clone(docs)), l = RD.nightScores(led, TD);
  s.eq('with KPIs that read other work', abc(l), abc(want(led, TD)));
  s.ok('v:KPI-EL-2026Q4-03-1-1' in l && 'v:KPI-EL-2026Q4-03-2-1' in l, 'whose values are kept too');
  s.ok(l['v:KPI-EL-2026Q4-03-2-1'] !== RD.nightScores(led, TD + 30)['v:KPI-EL-2026Q4-03-2-1'], 'read on that day, not today: a gate gets later');
  s.eq('another day', abc(RD.nightScores(led, TD + 30)), abc(want(led, TD + 30)));
  /* a KPI that reads the orders, and one whose value isn't a round number */
  const ord = clone(docs), more = (id, pull, o) => ord[BD].kpis.push(Object.assign({ id: id, objectiveId: BD1, hostType: 'keyResult', hostId: 'KR-BD-2026Q4-01-2', name: id, targetType: 'statistical', statistic: 'average', direction: 'up', target: 80, unit: '%', order: 9, groupId: null, isDefiner: true, pull: Object.assign({ v: 1, follow: true, exclude: [], by: 'corey@celadyne.com', at: 1 }, pull) }, o || {}));
  more('K-ORD', { each: 'order', measure: 'booked', scope: { orders: 'all', product: '', quarter: '' } }, { statistic: 'sum', unit: '$' }); more('K-AVG', { each: 'objective', measure: 'score', scope: { div: 'all', quarter: 'current' } });
  const g = RD.nightScores(ord, TD);
  s.eq('and ones that read the orders', abc(g), abc(want(ord, TD)));
  s.ok(g['v:K-ORD'] > 1000 && String(g['v:K-AVG']).replace('.', '').length > 3, 'with their values to seven digits: ' + g['v:K-ORD'] + ', ' + g['v:K-AVG']);
  s.eq('a division whose document isn’t there, and an entry with no id, are passed over', abc(RD.nightScores(Object.assign({}, docs, { 'EXEC-DIV-NEW': null, portfolio: Object.assign({}, docs.portfolio, { products: docs.portfolio.products.concat([null]), models: docs.portfolio.models.concat([{ name: 'no id' }]) }) }), TD)), abc(got));
  const big = scale(docs, 3);
  s.eq('three times the sample', abc(RD.nightScores(big, TD)), abc(want(big, TD)));
  const tent = clone(docs); tent.portfolio.commitState = [{ id: 'c1', kind: 'objective', itemId: 'OBJ-EL-2026Q4-01', status: 'tentative', day: TD }];
  s.eq('a tentative objective keeps its own score, and is out of every average', [RD.nightScores(tent, TD)['o:OBJ-EL-2026Q4-01'], RD.nightScores(tent, TD)['d:DIV-EL@2026Q4'] === got['d:DIV-EL@2026Q4']], [got['o:OBJ-EL-2026Q4-01'], false]);
});
s.step('it asks nothing and changes nothing', () => {
  const docs = docsOf(), was = JSON.stringify(docs), page = () => ({ mine: 1 });
  RD.setPullSource(page); RD.cacheOn('page'); RD.nightScores(docs, TD);
  s.eq('the page’s memo goes on as it was', [RD.cacheStats().stamp, RD.cacheStats().live], ['page', true]);
  RD.cacheOff();
  let asked = 0; RD.setPullSource(() => { asked++; return { portfolio: D.portfolio, docs: {}, today: TD }; }); RD.nightScores(docs, TD);
  s.eq('nor does it read the page’s documents', asked, 0);
  RD.pulledValue({ id: 'x', pull: { each: 'gate', measure: 'daysLate', scope: {} } }); s.ok(asked > 0, 'which the page goes on reading after');
  let bad = 0; const e = clone(docs); Object.defineProperty(e[EL], 'keyResults', { get() { throw new Error('damaged'); } });
  try { RD.nightScores(e, TD); } catch (x) { bad++; }
  const n = asked; RD.pulledValue({ id: 'y', pull: { each: 'gate', measure: 'daysLate', scope: {} } }); s.eq('nor when it stops half way', [bad, asked > n], [1, true]);
  C.pullHook();
  s.eq('the documents are as they were', JSON.stringify(docs), was);
  s.eq('no plan: no scores', [RD.nightScores({}, TD), RD.nightScores(null, TD)], [{}, {}]);
});
s.step('a number is cut, never rounded up a band', () => {
  const P = { objectives: [{ id: 'o', divisionId: 'd', quarter: '2026Q4' }], divisions: [{ id: 'd' }], units: [] }, at = (v) => RD.nightScores({ portfolio: P, 'EXEC-d': { keyResults: [{ id: 'k', objectiveId: 'o', trackingType: 'percentage', progress: v }], kpis: [], kpiUpdates: [] } }, TD)['o:o'];
  s.eq('79.996 stays under 80, 99.999 under 100', [at(79.996), at(99.999), at(80), at(100), at(0)], [79.99, 99.99, 80, 100, 0]);
  let off = 0;
  for (let i = 0; i <= 100000; i++) { const v = i / 1000 + (i % 7) * 1e-13; if (F.score(v) !== F.score(Math.floor(v * 100) / 100)) off++; }
  s.eq('the whole number shown is the same before and after, for a hundred thousand of them', off, 0);
});

/* ================================================================ records made by hand
   nights: { day: { key: number } } */
function rec(nights, o) {
  const r = Object.assign({ nights: [], hand: [], taken: {}, s: {}, missed: null }, o || {});
  let was = {};
  Object.keys(nights).map(Number).sort((a, b) => a - b).forEach((d) => {
    const l = r.nights[r.nights.length - 1], now = nights[d];
    if (l && l[1] === d - 1) l[1] = d; else r.nights.push([d, d]);
    Object.keys(now).forEach((k) => { if (was[k] !== now[k]) (r.s[k] = r.s[k] || []).push([d, now[k]]); });
    Object.keys(was).forEach((k) => { if (!(k in now)) r.s[k].push([d, null]); });
    was = now;
  });
  return r;
}
const span = (a, b, f) => { const o = {}; for (let d = a; d <= b; d++) o[d] = typeof f === 'function' ? f(d) : f; return o; };
/* the page as it is on a day, with a record; since: this person's choice */
function at(d, r, since) { D.today = d; D.todayIso = F.iso(d); D.scores = r; D.version++; C.setState({ tr_since: since || '', tr_q: '' }); s.render(); return C.ctx; }
const O1 = 'OBJ-EL-2026Q4-01', O2 = 'OBJ-EL-2026Q4-02', score = (id) => RD.objectiveScore(id, C.ctx.em);

s.step('which night a change is measured from, and how it is said', () => {
  const full = rec(span(TD - 60, TD - 1, { 'c:': 50 })), b = (k, r, d) => { at(d || TD, r || full, k); const x = TR.base(C, '2026Q4'); return x && [x.day, x.since, x.from]; };
  s.eq('a week ago', b('w'), [TD - 7, 'since last week', 'Oct 6']);
  s.eq('four weeks', b('m'), [TD - 28, 'in 4 weeks', 'Sep 15']);
  s.eq('the quarter’s first day: the night before it', b('q'), [day('2026-09-30'), 'since Oct 1', 'Oct 1']);
  s.eq('a record that starts later: its first night, by its date', b('w', rec(span(TD - 4, TD - 1, {}))), [TD - 4, 'since Oct 9', 'Oct 9']);
  s.eq('a night that is missing: the nearest one; of two as near, the earlier', [b('w', rec({ [TD - 9]: {}, [TD - 6]: {} })), b('w', rec({ [TD - 9]: {}, [TD - 5]: {} }))], [[TD - 6, 'since Oct 7', 'Oct 7'], [TD - 9, 'since Oct 4', 'Oct 4']]);
  s.eq('one older night', b('q', rec({ [TD - 40]: {} })), [TD - 40, 'since Sep 3', 'Sep 3']);
  s.eq('never tonight’s or a later one', b('w', rec(span(TD - 1, TD + 3, {}))), [TD - 1, 'since Oct 12', 'Oct 12']);
  s.eq('none yet', [b('w', rec({})), b('w', rec({ [TD]: {} }))], [null, null]);
  s.eq('on the quarter’s first day, the night before', b('q', full, day('2026-10-01')), [day('2026-09-30'), 'since Oct 1', 'Oct 1']);
  s.eq('a choice no page offers is a week, and says so', [b('zz')[0], TR.since(C)], [TD - 7, 'w']);
  at(TD, full);
  D.prefs.planning = { scoresSince: 'm' }; s.render(); s.eq('the account’s choice', TR.since(C), 'm');
  C.setState({ tr_since: 'q' }); s.render(); s.eq('this page’s comes first', TR.since(C), 'q');
  delete D.prefs.planning; C.setState({ tr_since: '' });
});
s.step('a change is the difference of the numbers shown', () => {
  at(TD, rec(span(TD - 10, TD - 1, (d) => ({ a: 79.6, b: 64.4, z: 0, e: d < TD - 3 ? 12 : undefined }))));
  const b = TR.base(C, '2026Q4'), x = (k, now) => { const r = TR.delta(C, k, now, b); return r && [r.text, r.up, r.down, r.first, r.gone, r.was, r.now]; };
  s.eq('79.6 is shown as 79, and 80.2 as 80: up 1', x('a', 80.2), ['1', true, false, false, false, 79, 80]);
  s.eq('79.6 and 79.9: no change', x('a', 79.9), ['No change', false, false, false, false, 79, 79]);
  s.eq('down', x('b', 60), ['4', false, true, false, false, 64, 60]);
  s.eq('from 0, which is a score', x('z', 3), ['3', true, false, false, false, 0, 3]);
  s.eq('none then: a first score', x('new', 40), ['First score', false, false, true, false, null, 40]);
  s.eq('none now', x('b', null), ['No score', false, false, false, true, 64, null]);
  s.eq('neither', x('new', null), null);
  s.eq('nothing to measure from', TR.delta(C, 'a', 50, null), null);
  s.eq('its words', [TR.delta(C, 'a', 85, b).title, TR.delta(C, 'a', 70, b).title, TR.delta(C, 'a', 79, b).title, TR.delta(C, 'new', 1, b).title, TR.delta(C, 'a', null, b).title],
    ['Up 6 since Oct 6: 79 then, 85 now', 'Down 9 since Oct 6: 79 then, 70 now', 'No change since Oct 6', 'Its first score came after Oct 6', 'No score now, 79 on Oct 6']);
});
s.step('how long a number has stood', () => {
  at(TD, rec(span(TD - 10, TD - 1, (d) => ({ a: d < TD - 4 ? 50 : d < TD - 2 ? 60.2 : 60.4 }))));
  s.eq('since the first night it read as it does now, whatever its decimals', TR.heldFrom(C, 'a', 60.3), TD - 4);
  s.eq('changed today', TR.heldFrom(C, 'a', 61), null);
  s.eq('a key with no nights', TR.heldFrom(C, 'b', 1), null);
});

/* ---- the line, on 0 to 100 by 100 days, so a day is 10 units */
const pts = (d) => (d.match(/[ML][-\d.]+ [-\d.]+/g) || []).map((p) => p.slice(1).split(' ').map(Number));
s.step('the line', () => {
  const from = TD - 50, to = TD + 50, L = (nights, now, o) => { at(TD, rec(nights)); return TR.line(C, Object.assign({ key: 'a', now: now, from: from, to: to }, o || {})); };
  let l = L(span(TD - 50, TD - 1, (d) => ({ a: d < TD - 20 ? 20 : 60 })), 70);
  s.eq('its corners: a level stretch is two points', pts(l.line), [[0, 80], [290, 80], [300, 40], [490, 40], [500, 30]]);
  s.eq('it ends on the page’s own score now', [l.dot, l.end, l.endCls], ['left:50.00%;top:30.0%', '70', 'tr-end']);
  s.eq('the area under it closes on 0', pts(l.area).slice(-2), [[500, 100], [0, 100]]);
  s.eq('nothing missing', [l.gap, l.singles], ['', []]);
  l = L(Object.assign(span(TD - 50, TD - 40, { a: 20 }), { [TD - 30]: { a: 30 } }, span(TD - 20, TD - 1, { a: 50 })), 50);
  s.eq('missing nights are dotted, from the last one before to the first one after', pts(l.gap), [[100, 80], [200, 70], [200, 70], [300, 50]]);
  s.eq('a night on its own is a ring', l.singles, [{ style: 'left:20.00%;top:70.0%' }]);
  s.eq('and the line is in pieces', pts(l.line), [[0, 80], [100, 80], [300, 50], [500, 50]]);
  l = L(span(TD - 50, TD - 2, { a: 20 }), 20);
  s.eq('last night’s copy is still to come just after midnight: that is no gap', [l.gap, pts(l.line).slice(-1)[0]], ['', [500, 80]]);
  l = L(span(TD - 50, TD - 3, { a: 20 }), 20);
  s.eq('two nights are', pts(l.gap), [[470, 80], [500, 80]]);
  l = L(span(TD - 50, TD - 1, (d) => ({ a: d > TD - 30 && d < TD - 20 ? undefined : 40 })), 40);
  s.eq('no score for a while: the line stops and starts, with nothing between', [l.gap, pts(l.line)], ['', [[0, 60], [200, 60], [300, 60], [500, 60]]]);
  l = L({}, 40);
  s.eq('no nights: today’s point alone', [l.line, l.has, l.dot, l.singles], ['', true, 'left:50.00%;top:60.0%', []]);
  s.eq('no score at all', [L({}, null).has, L({}, null).dot, L({}, null).end], [false, '', '']);
  l = L(span(TD - 50, TD - 1, { a: 140 }), -5); s.eq('kept inside the box', pts(l.line), [[0, 0], [490, 0], [500, 100]]);
  l = L(span(TD - 50, TD - 1, { a: 40 }), 40, { pace: [from, from + 40] }); s.eq('an even pace, from 0 at its start to 100 at its end, then level', pts(l.pace), [[0, 100], [400, 0], [1000, 0]]);
  l = L(span(TD - 50, TD - 1, { a: 40 }), 40, { hits: () => ({}) });
  s.eq('a place to point at for every night and today, a day wide', [l.hits.length, l.hits[0].style, l.hits[50].title, l.hits[49].title, l.hits.filter((h) => h.hasNote).length], [51, 'left:-0.50%;width:1.00%', 'Today', 'Oct 12', 0]);
  s.ok(/^Aug 24 40, Aug 31 40, .*Oct 12 40, today 40$/.test(l.weeks), 'and its numbers week by week, for someone who can’t see it: ' + l.weeks);
  l = L({ [TD - 9]: { a: 1 }, [TD - 3]: { a: 2 } }, 3, { hits: () => ({}) }); s.eq('a night after a gap says which one is before it', l.hits.map((h) => h.note), ['', 'The night before it here is Oct 4', '']);
});
s.step('where the last number stands', () => {
  const L = (nights, now, to) => { at(TD, rec(nights)); return TR.line(C, { key: 'a', now: now, from: TD - 50, to: to }).endCls; };
  s.eq('beside its point while there is room ahead', L(span(TD - 50, TD - 1, { a: 40 }), 40, TD + 20), 'tr-end');
  s.eq('at the right edge: over a level line, whatever it did before', [L(span(TD - 50, TD - 1, { a: 40 }), 40, TD), L(span(TD - 50, TD - 1, (d) => ({ a: d < TD - 20 ? 5 : 40 })), 40, TD)], ['tr-end l l-up', 'tr-end l l-up']);
  s.eq('under it near the top', L(span(TD - 50, TD - 1, { a: 94 }), 94, TD), 'tr-end l');
  s.eq('to its left when the line comes up to it, or down', [L(span(TD - 50, TD - 1, { a: 40 }), 70, TD), L(span(TD - 50, TD - 1, { a: 70 }), 40, TD)], ['tr-end l l-by', 'tr-end l l-by']);
});
s.step('the level it is read against', () => {
  const L = (f, goal) => { at(TD, rec(span(TD - 50, TD - 1, f))); return TR.line(C, { key: 'a', now: 50, from: TD - 50, to: TD + 50, goal: goal }); };
  s.eq('where it is, its words at the left', [L({ a: 20 }, 80).goalStyle, L({ a: 20 }, 80).goalAt], ['top:20.0%', 'tr-ref']);
  s.eq('at the right when the line runs through them', L({ a: 84 }, 80).goalAt, 'tr-ref r');
  s.eq('well above them it is out of their way', L({ a: 99 }, 80).goalAt, 'tr-ref');
  s.eq('none asked for', L({ a: 20 }).goalAt, undefined);
});

s.step('the axis of a quarter: three levels, on track, and the dates where they belong', () => {
  const ov = (d) => { at(d, rec(span(d - 40, d - 1, { 'c:@2026Q4': 50 }))); return s.vals.trend.ov.chart; }, tk = (c) => c.ticks.map((t) => [t.t, Number(/left:([-\d.]+)%/.exec(t.style)[1]), t.cls.replace('tr-tk', '').trim()]);
  let c = ov(TD);
  s.eq('0 is the floor, 80 is on track', [c.grid.map((g) => [g.v, g.style, g.cls]), c.hasRef, c.ref.text, c.ref.style], [[['100', 'top:0%', 'tr-gr'], ['50', 'top:50%', 'tr-gr'], ['0', 'top:100%', 'tr-gr base']], true, 'On track, 80', 'top:20.0%']);
  s.eq('October 13: the months’ first days and the quarter’s last, each where it is in the 91 days', tk(c), [['Oct 1', 0, 'a near'], ['Nov 1', 34.07, ''], ['Dec 1', 67.03, ''], ['Dec 31', 100, 'z'], ['Today', 13.19, 'now']]);
  s.eq('a date gives way to Today beside it', tk(ov(day('2026-11-04'))).map((t) => t[0]), ['Oct 1', 'Dec 1', 'Dec 31', 'Today']);
  s.eq('and keeps its place a little further off, but for a narrow chart', tk(ov(day('2026-11-11'))), [['Oct 1', 0, 'a'], ['Nov 1', 34.07, 'near'], ['Dec 1', 67.03, ''], ['Dec 31', 100, 'z'], ['Today', 45.05, 'now']]);
  s.eq('the first day', tk(ov(day('2026-10-01'))), [['Nov 1', 34.07, ''], ['Dec 1', 67.03, ''], ['Dec 31', 100, 'z'], ['Today', 0, 'now a']]);
  s.eq('the last', tk(ov(day('2026-12-31'))), [['Oct 1', 0, 'a'], ['Nov 1', 34.07, ''], ['Dec 1', 67.03, ''], ['Today', 100, 'now z']]);
  at(TD, rec(span(TD - 12, TD - 1, (d) => ({ 'c:@2026Q4': d < TD - 7 ? 20 : 50, 'd:DIV-FC@2026Q4': d < TD - 7 ? 11 : 44 }))));
  c = s.vals.trend.ov.chart; const nowFc = F.score(RD.score('division', 'DIV-FC', D.portfolio, C.ctx.em, '2026Q4')), v = (h) => h.rows.find((x) => x.t === 'Fuel Cell').v;
  s.eq('a night says each division’s of that night, today the page’s own', [v(c.hits[0]), v(c.hits[11]), v(c.hits[12])], ['11', '44', nowFc]);
  s.ok(/^Company score for Q4 2026, each night: \d+ now, up \d+ since Oct 6: 50 then, \d+ now\. Week by week: Oct 1 20, Oct 8 50, today \d+$/.test(c.aria), 'and in words for someone who can’t see it: ' + c.aria);
});
s.step('a division with nothing in this quarter: its last one, never one still to come', () => {
  const k = D.docs[BD].keyResults, r = rec(span(TD - 40, TD - 1, { 'd:DIV-BD@2026Q4': 30, 'd:DIV-BD@2027Q1': 40, 'c:@2026Q4': 50 }));
  D.docs[BD].keyResults = k.filter((x) => x.objectiveId !== 'OBJ-BD-2026Q4-01'); at(TD, r);
  s.eq('its next quarter has a score already, and isn’t it', [F.score(RD.score('division', 'DIV-BD', D.portfolio, C.ctx.em, '2027Q1')), s.vals.trend.ov.div['DIV-BD']], ['40', null]);
  D.docs[BD].keyResults = k; at(TD, r); s.eq('with this one back', s.vals.trend.ov.div['DIV-BD'].q, 'Q4 2026');
  C.openSheet('pov.detail', { type: 'division', id: 'DIV-BD' }, {}); s.render(); s.eq('its sheet offers no quarter that hasn’t begun', s.vals.trend.div.seg.map((x) => x.label), ['Q4 2026', 'Overall']); C.closeAllSheets();
  at(TD, rec(span(TD - 4, TD - 1, { 'd:DIV-FC@2026Q4': 40, 'd:DIV-FC': 60, 'd:DIV-FC@2026Q3': 100 }))); C.openSheet('pov.detail', { type: 'division', id: 'DIV-FC' }, {}); s.render();
  s.eq('nor one that was over before the first night', s.vals.trend.div.seg.map((x) => x.label), ['Q4 2026', 'Overall']); C.closeAllSheets(); s.render();
});

/* ================================================================ a quarter that is over, one that has just begun */
const Q4END = day('2026-12-31');
s.step('a quarter that is over ends where its number last moved', () => {
  const k = 'd:DIV-EL@2026Q4';
  at(Q4END + 20, rec(span(Q4END - 90, Q4END + 19, { [k]: 60 })));
  const ctx = C.ctx, now = () => RD.score('division', 'DIV-EL', ctx.P, C.ctx.em, '2026Q4'), v = now();
  const div = (r) => { at(Q4END + 20, r); C.openSheet('pov.detail', { type: 'division', id: 'DIV-EL' }, {}); s.render(); const x = s.vals.trend.div; C.closeAllSheets(); return x; };
  let x = div(rec(span(Q4END - 90, Q4END + 19, (d) => ({ [k]: d < Q4END - 5 ? 10 : v }))));
  s.eq('not moved since: at its last day', [x.chart.to, x.chart.ticks.slice(-1)[0].t], [Q4END, 'Dec 31']);
  x = div(rec(span(Q4END - 90, Q4END + 19, (d) => ({ [k]: d < Q4END + 9 ? 10 : v }))));
  s.eq('moved in January: at that day, which is named', [x.chart.to, x.chart.ticks.slice(-1)[0].t, x.chart.end], [Q4END + 9, 'Jan 9', F.score(v)]);
  x = div(rec(span(Q4END - 90, Q4END + 19, { [k]: 10 })));
  s.eq('moved today: to today', [x.chart.to, x.chart.ticks.slice(-1)[0].t], [Q4END + 20, 'Today']);
});
s.step('the first days of a quarter: the one before stands until something new has a score', () => {
  const keep = D.docs[PT].keyResults, r = rec(span(day('2026-10-01'), Q4END + 3, { 'c:@2026Q4': 55, 'd:DIV-EL@2026Q4': 60, 'd:DIV-BD@2026Q4': 40, 'd:DIV-BD@2027Q1': 30 }));
  at(Q4END + 4, r);
  let ov = s.vals.trend.ov;
  s.eq('the sample has a Q1 objective with a score already: Q1 it is', [ov.q, ov.note], ['Q1 2027', '']);
  s.eq('a division with none of its own shows its last quarter', [ov.div['DIV-EL'].q, ov.div['DIV-BD'].q], ['Q4 2026', 'Q1 2027']);
  at(Q4END + 4, r, 'q'); s.eq('since the quarter’s first day: each since its own quarter’s', [s.vals.trend.ov.div['DIV-EL'].since, s.vals.trend.ov.div['DIV-BD'].since, s.vals.trend.ov.since], ['since Oct 1', 'since Jan 1', 'since Jan 1']); at(Q4END + 4, r);
  D.docs[PT].keyResults = keep.filter((x) => x.objectiveId !== 'OBJ-BD-2027Q1-01');   // where the sample keeps its key result
  at(Q4END + 4, r); ov = s.vals.trend.ov;
  s.eq('without it: Q4 on, and why', [ov.q, ov.note, ov.sub], ['Q4 2026', 'Q1 2027’s line starts with its first score.', 'The divisions’ mean for that quarter’s objectives, each night']);
  s.eq('its third choice is that quarter’s first day', ov.seg.map((x) => x.label), ['Last week', '4 weeks ago', 'Oct 1']);
  D.docs[PT].keyResults = keep;
});

/* ================================================================ what moved */
/* what each objective scores today, and a night's scores made from it: over(id, number) changes one */
const now = () => { const o = {}; D.portfolio.objectives.forEach((x) => { const v = score(x.id); if (v != null) o['o:' + x.id] = cut(v); }); return o; };
const FC1 = 'OBJ-FC-2026Q4-01', FC2 = 'OBJ-FC-2026Q4-02', FC3 = 'OBJ-FC-2026Q4-03', FCQ3 = 'OBJ-FC-2026Q3-01', BDQ1 = 'OBJ-BD-2027Q1-01';
const move = (chg, o) => { at(TD, rec({})); const base = now(); return rec(span(TD - (o && o.back || 40), TD - 1, (d) => { const n = Object.assign({}, base); Object.keys(chg).forEach((id) => { const v = typeof chg[id] === 'function' ? chg[id](d) : chg[id]; if (v == null) delete n['o:' + id]; else n['o:' + id] = v; }); return n; }), o); };
s.step('what moved: down first, then the largest rises, then first scores, then what stands still', () => {
  at(TD, move({ [O1]: 90, [O2]: 95, [FC1]: 60, [FC2]: 40, [FC3]: null }));
  const m = s.vals.trend.ov.moved, n = (id) => D.portfolio.objectives.find((o) => o.id === id).statement;
  s.eq('the order', m.rows.map((r) => [r.name, r.d.text, r.d.down, r.d.up, r.first]), [[n(O2), String(95 - TR.num(score(O2))), true, false, false], [n(O1), String(90 - TR.num(score(O1))), true, false, false], [n(FC1), String(TR.num(score(FC1)) - 60), false, true, false], [n(FC2), String(TR.num(score(FC2)) - 40), false, true, false], [n(FC3), 'First score', false, false, true]]);
  s.eq('said in a sentence', [m.title, m.sub], ['What moved since last week', 'Oct 6 to today. 5 of 6 Q4 2026 objectives: 2 down, 2 up, 1 first score']);
  s.eq('and what didn’t', m.still.map((x) => [x.name, x.t, x.longText]), [[n(BD1), TR.num(score(BD1)) + ' since Sep 3 or earlier', '']]);
  s.eq('who: the division and its owners', m.rows[0].sub, 'Electrolyzer, Toru and Priya');
  s.eq('more than two key results are counted, two aren’t', m.rows.map((r) => [r.krs.length, r.hasMore]), [[2, false], [2, true], [2, false], [1, false], [0, false]]);
  const same = [FC1, FC2].map(score), a = TR.num(K.mean(same)), z = TR.num(K.mean(same.concat([score(FC3)])));
  s.eq('a first score, and what it does to its division’s average', m.rows[4].why, 'Its first score came today, and takes Fuel Cell down ' + (a - z) + '.');
  at(TD, move({ [FC3]: (d) => (d < TD - 3 ? null : 20) }));
  s.eq('on the night it came', s.vals.trend.ov.moved.rows[0].why, 'Its first score came on Oct 10, and takes Fuel Cell down ' + (a - z) + '.');
});
s.step('each one’s small line runs over four weeks at least', () => {
  at(TD, move({ [O1]: (d) => (d < TD - 3 ? 20 : 40) })); const p = pts(s.vals.trend.ov.moved.rows[0].spark.line);
  s.eq('from September 15, with the step of October 10 where it was', [p.length, p[0], p.slice(1, 3).map((x) => x[0])], [5, [0, 80], [857.1, 892.9]]);
  at(day('2026-11-20'), rec(span(day('2026-09-01'), day('2026-11-19'), { ['o:' + O1]: 20 }))); const q = s.vals.trend.ov.moved.rows.find((x) => x.id === O1);
  s.eq('from the quarter’s first day once that is longer ago', [q.spark.dot.split(';')[0], TR.nights(C, day('2026-10-01'), day('2026-11-19')).length], ['left:100.00%', 50]);
});
s.step('its sentence when there is one, or none', () => {
  const only = (f, r) => { const was = r || move({}), keep = C.state.f; C.setState({ f: Object.assign({}, keep, { div: f }) }); at(TD, was); const m = s.vals.trend.ov.moved; C.setState({ f: keep }); return m; };
  const m = only('DIV-BD');
  s.eq('one objective', [m.sub, m.still.length], ['Oct 6 to today. The one Q4 2026 objective didn’t move', 1]);
  s.eq('none', only('DIV-PT').sub, 'Oct 6 to today. No Q4 2026 objectives yet');
  const u = D.docs[EL].keyResults; D.docs[EL].keyResults = u.filter((k) => k.objectiveId !== O2); let x = only('DIV-EL', rec(span(TD - 40, TD - 1, { ['o:' + O1]: 50 })));
  s.eq('one without a score, which never had one', [x.hasUnscored, x.unscoredText], [true, 'One objective doesn’t have one yet']);
  D.docs[EL].keyResults = []; x = only('DIV-EL', rec(span(TD - 40, TD - 1, { 'c:@2026Q4': 50 }))); s.eq('two', x.unscoredText, '2 objectives don’t have one yet'); D.docs[EL].keyResults = u;
  at(TD, move({})); s.eq('all scored: nothing said', s.vals.trend.ov.moved.hasUnscored, false);
});
s.step('no change for three weeks is marked, when something was due to move', () => {
  const held = (id, days) => { at(TD, move({ [id]: (d) => (d < TD - days ? 1 : cut(score(id))) }, { back: 60 })); const x = s.vals.trend.ov.moved.still.find((y) => y.id === id); return [x.t, x.long, x.longText]; };
  const o = D.portfolio.objectives.find((x) => x.id === BD1), was = o.plannedStart, v = TR.num(score(BD1));
  o.plannedStart = TD - 50;
  s.eq('three weeks', held(BD1, 21), [v + ' since Sep 22', true, '3 weeks']);
  s.eq('a day less', held(BD1, 20), [v + ' since Sep 23', false, '']);
  o.plannedStart = TD - 5; s.eq('counted from its planned start', held(BD1, 40), [v + ' since Sep 3', false, '']);
  o.plannedStart = TD - 50; const krs = D.docs[BD].keyResults; D.docs[BD].keyResults = krs.map((k) => (k.objectiveId === BD1 ? { id: k.id, objectiveId: BD1, order: k.order, statement: k.statement, trackingType: 'percentage', progress: 100 } : k));
  s.eq('at 100 there is nothing left to move', held(BD1, 30), ['100 since Sep 13', false, '']); D.docs[BD].keyResults = krs;
  const p = D.portfolio.objectives.find((x) => x.id === FC1), ps = p.plannedStart; p.plannedStart = TD - 50; at(TD, move({ [BD1]: (d) => (d < TD - 9 ? 1 : cut(score(BD1))), [FC1]: (d) => (d < TD - 30 ? 1 : cut(score(FC1))) }, { back: 60 }));
  const two = () => s.vals.trend.ov.moved.still.map((x) => x.id).filter((x) => x === BD1 || x === FC1); s.eq('the longest first', two(), [FC1, BD1]);
  at(TD, move({ [BD1]: (d) => (d < TD - 45 ? 1 : cut(score(BD1))), [FC1]: (d) => (d < TD - 30 ? 1 : cut(score(FC1))) }, { back: 60 })); s.eq('whichever that is', two(), [BD1, FC1]); p.plannedStart = ps;
  o.plannedStart = was;
  D.docs[BD].objectiveState.push({ objectiveId: BD1, status: 'achieved', endedDay: TD - 30, scoredDay: TD - 30, score: score(BD1) });
  at(TD, move({}, { back: 60 }));
  const e = s.vals.trend.ov.moved.still.find((y) => y.id === BD1); s.eq('one that has ended says so instead', [e.t, e.long], [TR.num(score(BD1)) + ', achieved Sep 13', false]);
  D.docs[BD].objectiveState.pop();
});
s.step('other quarters, tentative goals, a score that is gone, none at all', () => {
  at(TD, move({ [FCQ3]: 80, [BDQ1]: 10 }));
  let m = s.vals.trend.ov.moved;
  s.eq('another quarter’s, with its quarter', m.rows.map((r) => r.sub), [K.uniq(['Business Development, Sam, Q1 2027'])[0], 'Fuel Cell, Erin, Q3 2026']);
  s.eq('none of this one’s', m.sub, 'Oct 6 to today. 2 from other quarters, and none of the 6 Q4 2026 objectives moved');
  D.portfolio.objectives.push(Object.assign(clone(D.portfolio.objectives.find((o) => o.id === BDQ1)), { id: 'OBJ-NEW', statement: 'New one' })); D.docs[BD].keyResults.push({ id: 'KR-NEW', objectiveId: 'OBJ-NEW', order: 1, statement: 'x', trackingType: 'percentage', progress: 90 });
  at(TD, move({ 'OBJ-NEW': null })); s.eq('a first score in another quarter: what it did to that one’s average isn’t said, as it isn’t shown', s.vals.trend.ov.moved.rows.map((r) => [r.name, r.why]), [['New one', 'Its first score came today.']]);
  D.portfolio.objectives.pop(); D.docs[BD].keyResults.pop();
  at(TD, move({ [O1]: 50, [BDQ1]: 10 })); s.eq('both', s.vals.trend.ov.moved.sub, 'Oct 6 to today. 1 of 6 Q4 2026 objectives: 1 up, and 1 from another quarter');
  at(TD, move({})); m = s.vals.trend.ov.moved; s.eq('nothing', [m.none, m.noneText, m.sub, m.rows.length], [true, 'No Q4 2026 score has changed since last week.', 'Oct 6 to today. None of the 6 Q4 2026 objectives moved', 0]);
  const cs = D.portfolio.commitState; D.portfolio.commitState = (cs || []).concat([{ id: 'c9', kind: 'objective', itemId: O1, status: 'tentative', day: TD }]);
  at(TD, move({ [O1]: 50 })); s.eq('a tentative one is left out', [s.vals.trend.ov.moved.rows.length, /5 Q4 2026/.test(s.vals.trend.ov.moved.sub)], [0, true]);
  D.portfolio.commitState = cs;
  const krs = D.docs[EL].keyResults, r = move({ [O2]: 45 });
  D.docs[EL].keyResults = krs.filter((k) => k.objectiveId !== O2);
  at(TD, Object.assign(r)); m = s.vals.trend.ov.moved;
  s.eq('no score any more: with the ones that went down', [m.rows[0].d.text, m.rows[0].was, m.rows[0].score, /1 down/.test(m.sub)], ['No score', '45', '—', true]);
  D.docs[EL].keyResults = krs;
});

/* ---- why: the key results and their readings */
s.step('why it moved: its key results, the largest change first, and the readings behind each', () => {
  const D2 = D.docs[EL], u = D2.kpiUpdates, o = D.portfolio.objectives.find((x) => x.id === O1), kpis = D2.kpis, KR = (n) => 'KR-EL-2026Q4-01-' + n, night = (d) => ({ 'k:KR-EL-2026Q4-01-1': 2, 'k:KR-EL-2026Q4-01-2': 80 });
  const put = (id, v, t) => D2.kpiUpdates.push({ id: 'U' + Math.random(), kpiId: id, value: v, timestamp: t, by: 'toru@celadyne.com' });
  const why = (r) => { at(TD, r); return TR.krMoves(C, o, C.ctx.em, TD - 7, TD, true).map((x) => [x.tag, x.ch, x.why]); };
  D2.kpiUpdates = [];
  put('KPI-EL-2026Q4-01-1-1', 1.9, END(TD - 7)); put('KPI-EL-2026Q4-01-1-1', 1.84, END(TD - 7) + 1);
  let w = why(rec(span(TD - 9, TD - 1, night)));
  s.eq('KR1: the reading after that night’s copy, not the one in it', w.find((x) => x[0] === 'KR1')[2], 'Cell voltage at 2 A/cm² read 1.84 V');
  s.ok(w.every((x, i) => !i || Math.abs(Number(w[i - 1][1].split(' to ')[1]) - (Number(w[i - 1][1].split(' to ')[0]) || 0)) >= Math.abs(Number(x[1].split(' to ')[1]) - (Number(x[1].split(' to ')[0]) || 0))), 'the largest change first');
  put('KPI-EL-2026Q4-01-1-1', 1.83, END(TD - 6)); s.eq('two', why(rec(span(TD - 9, TD - 1, night))).find((x) => x[0] === 'KR1')[2], '2 readings of Cell voltage at 2 A/cm²');
  put('KPI-EL-2026Q4-01-1-2', 78, END(TD - 6)); s.eq('of two KPIs', why(rec(span(TD - 9, TD - 1, night))).find((x) => x[0] === 'KR1')[2], '2 readings of Cell voltage at 2 A/cm² and High-frequency resistance read 78 mΩ·cm²');
  const late = rec(span(TD - 9, TD - 1, night), { taken: { [TD - 7]: END(TD - 6) + 1 } });
  s.eq('a copy taken late holds what was read by then', why(late).find((x) => x[0] === 'KR1')[2], '');
  s.eq('a copy taken early doesn’t', why(rec(span(TD - 9, TD - 1, night), { taken: { [TD - 7]: END(TD - 7) - 1 } })).find((x) => x[0] === 'KR1')[2].slice(0, 10), '3 readings');
  D2.kpiUpdates = [];
  D2.kpis = kpis.map((k) => (k.id === 'KPI-EL-2026Q4-01-3-1' ? Object.assign({}, k, { targetType: 'binary', target: 1, name: 'Holds at 30 bar' }) : k)); put('KPI-EL-2026Q4-01-3-1', 1, END(TD - 6));
  s.eq('a pass or fail', why(rec(span(TD - 9, TD - 1, night))).find((x) => x[0] === 'KR3').slice(1), ['no score to 100', 'Holds at 30 bar passed']);
  D2.kpis = kpis.concat([{ id: 'KPI-X', objectiveId: O1, hostType: 'keyResult', hostId: KR(3), name: 'Borrowed', readsFrom: 'KPI-EL-2026Q4-01-3-1', target: 2, direction: 'up', targetType: 'statistical', statistic: 'max', isDefiner: true }]);
  s.ok(/Borrowed read 1/.test(why(rec(span(TD - 9, TD - 1, night))).find((x) => x[0] === 'KR3')[2]), 'one that reads another’s sample');
  D2.kpis = kpis; D2.kpiUpdates = u;
  s.eq('between two nights: what the nights say, and the readings between their copies', (() => { at(TD, rec({ [TD - 5]: { ['k:' + KR(1)]: 10 }, [TD - 4]: { ['k:' + KR(1)]: 30, ['k:' + KR(2)]: 5 } })); return TR.krMoves(C, o, C.ctx.em, TD - 5, TD - 4, false).map((x) => [x.tag, x.ch]); })(), [['KR1', '10 to 30'], ['KR2', 'no score to 5']]);
  at(TD, rec({ [TD - 5]: { ['k:' + KR(1)]: 60.7, ['k:' + KR(2)]: 20.1, ['k:' + KR(3)]: 40.2 }, [TD - 4]: { ['k:' + KR(1)]: 20.2, ['k:' + KR(2)]: 50.9, ['k:' + KR(3)]: 40.4 } }));
  s.eq('a larger fall before a smaller rise; one that shows the same whole number isn’t a change', TR.krMoves(C, o, C.ctx.em, TD - 5, TD - 4, false).map((x) => [x.tag, x.ch, x.cls]), [['KR1', '61 to 20', 'num strong tx-bad'], ['KR2', '20 to 51', 'num strong tx-ok']]);
  D2.kpiUpdates = []; put('KPI-EL-2026Q4-01-1-1', 1.7, END(TD - 4)); put('KPI-EL-2026Q4-01-1-1', 1.6, END(TD - 4) + 1);
  s.eq('and only the readings the later copy holds', TR.krMoves(C, o, C.ctx.em, TD - 5, TD - 4, false)[0].why, 'Cell voltage at 2 A/cm² read 1.7 V'); D2.kpiUpdates = u;
  at(TD, rec({ [TD - 5]: { ['k:' + KR(1)]: 20, ['k:' + KR(2)]: 60 }, [TD - 4]: { ['k:' + KR(1)]: 50, ['k:' + KR(2)]: 20 } })); s.eq('whichever comes first in the objective', TR.krMoves(C, o, C.ctx.em, TD - 5, TD - 4, false).map((x) => x.tag), ['KR2', 'KR1']);
  at(TD, rec({ [TD - 5]: { ['k:' + KR(1)]: 5 }, [TD - 4]: { ['k:' + KR(1)]: 5, ['k:' + KR(2)]: 0 } })); s.eq('a first score of 0 is neither good nor bad', TR.krMoves(C, o, C.ctx.em, TD - 5, TD - 4, false).map((x) => [x.ch, x.cls]), [['no score to 0', 'num strong tx-none']]);
});
s.step('a KPI that reads other work is told by its value', () => {
  const keep = { P: clone(D.portfolio), e: clone(D.docs[EL]) };
  leader({ portfolio: D.portfolio, [EL]: D.docs[EL] });
  const id = 'KPI-EL-2026Q4-03-1-1', o = () => D.portfolio.objectives.find((x) => x.id === LEAD);
  at(TD, rec(span(TD - 9, TD - 1, { ['v:' + id]: 40, 'k:KR-EL-2026Q4-03-1': 50, 'v:KPI-EL-2026Q4-03-2-1': 3 })));
  const v = RD.pulledValue(D.docs[EL].kpis.find((k) => k.id === id)), mv = TR.krMoves(C, o(), C.ctx.em, TD - 7, TD, true).find((x) => x.tag === 'KR1');
  s.eq('what it was and is', mv.why, 'Median technical objective score went from 40% to ' + F.u(v, '%'));
  const two = (a, z) => { at(TD, rec({ [TD - 5]: Object.assign({ 'k:KR-EL-2026Q4-03-1': 50 }, a), [TD - 4]: Object.assign({ 'k:KR-EL-2026Q4-03-1': 60 }, z) })); return TR.krMoves(C, o(), C.ctx.em, TD - 5, TD - 4, false)[0].why; };
  s.eq('between two nights: as each had it; not when one of them had none, or both the same', [two({ ['v:' + id]: 40 }, { ['v:' + id]: 45 }), two({}, { ['v:' + id]: 45 }), two({ ['v:' + id]: 40 }, {}), two({ ['v:' + id]: 40 }, { ['v:' + id]: 40 })], ['Median technical objective score went from 40% to 45%', '', '', '']);
  at(TD, rec(span(TD - 9, TD - 1, { ['v:' + id]: 40, 'k:KR-EL-2026Q4-03-1': 50, 'v:KPI-EL-2026Q4-03-2-1': 3 })));
  /* its own chart */
  const k = (i) => D.docs[EL].kpis.find((x) => x.id === 'KPI-EL-2026Q4-03-' + i + '-1'), res = (x) => RD.pulledResult(x);
  let c = TR.kpi(C, k(1), res(k(1)), { target: 80, direction: 'up' });
  s.eq('a percentage on 0 to 100, its target where it is', [c.grid.map((g) => g.v), c.ref.style, c.ref.text, c.head], [['100', '50', '0'], 'top:20.0%', 'Target 80%', 'Each night, Q4 2026']);
  s.eq('its change in its own unit', [c.d.text, c.d.up, c.d.cls, c.since], [F.u(v - 40, '%'), true, 'tr-d up', 'since last week']);
  c = TR.kpi(C, k(2), { value: 5 }, { target: 0, direction: 'down' });
  s.eq('a count on whole numbers; more is worse where less is better', [c.grid.map((g) => g.v), c.d.text, c.d.up, c.d.cls], [['6', '3', '0'], '2 gates', true, 'tr-d down']);
  s.eq('back to what it was', TR.kpi(C, k(2), { value: 3 }, { target: 0, direction: 'down' }).d.text, 'No change');
  s.eq('a target in a range: neither good nor bad, and no level drawn', (() => { const x = TR.kpi(C, k(2), { value: 5 }, { target: { lo: 1, hi: 4 }, direction: 'range' }); return [x.hasRef, x.d.cls, x.d.up]; })(), [false, 'tr-d same', true]);
  s.eq('money, under and over', [TR.kpi(C, k(2), { value: 128400 }, { target: 250000, direction: 'up' }).grid.map((g) => g.v), TR.kpi(C, k(2), { value: -7 }, null).grid.map((g) => g.v)], [['250,000', '125,000', '0'], ['4', '-2', '-8']]);
  const T = (v0, dir, val0) => TR.kpi(C, k(2), { value: v0 }, { target: 0, direction: dir || 'down' });
  s.eq('its change in words', [T(5).d.title, T(1).d.title, T(3).d.title, T(1).d.cls], ['Up 2 gates since Oct 6: 3 gates then', 'Down 2 gates since Oct 6: 3 gates then', 'No change since Oct 6', 'tr-d up']);
  s.eq('and flagged as neither a first one nor gone', [T(5).d.first, T(5).d.gone], [false, false]);
  s.ok(/^Stage-gates more than 10 days late, each night: 5 gates now\. Week by week: .*today 5$/.test(T(5).aria), 'in words: ' + T(5).aria);
  s.eq('a percentage at 100 stays on 0 to 100', TR.kpi(C, k(1), { value: 100 }, { target: 80, direction: 'up' }).grid.map((g) => g.v), ['100', '50', '0']);
  { const q = D.portfolio.objectives.find((x) => x.id === LEAD), q0 = q.quarter, w = (z) => { q.quarter = z; const x = TR.kpi(C, k(2), { value: 5 }, null); return [x.head, x.ticks[0].t, x.ticks.slice(-1)[0].t]; };
    s.eq('over its objective’s quarter, up to today once that is over; this one for one still to come, or with none', [w('2026Q3'), w('2027Q1'), w('')], [['Each night, Q3 2026', 'Jul 1', 'Today'], ['Each night, Q4 2026', 'Oct 1', 'Today'], ['Each night, Q4 2026', 'Oct 1', 'Today']]); q.quarter = q0; }
  at(TD, rec(span(TD - 9, TD - 1, { ['v:' + id]: 0, 'v:KPI-EL-2026Q4-03-2-1': 0 }))); s.eq('all at 0: a scale to stand on', [TR.kpi(C, k(2), { value: 0 }, null).grid.map((g) => g.v), TR.kpi(C, k(2), { value: 0 }, null).dot.split('top:')[1]], [['2', '1', '0'], '100.0%']);
  at(TD, rec(span(TD - 9, TD - 1, { ['v:' + id]: 40, 'v:KPI-EL-2026Q4-03-2-1': 3 })));
  s.eq('below zero, its line runs on its own scale', TR.kpi(C, k(2), { value: -7 }, null).dot.split('top:')[1], '91.7%');
  s.eq('nothing recorded, or nothing to read', [TR.kpi(C, { id: 'zz' }, { value: 1 }, null), TR.kpi(C, k(2), { value: null }, null)], [null, null]);
  D.portfolio = keep.P; D.docs[EL] = keep.e; D.version++; s.render();
});

/* ================================================================ a division's sheet */
s.step('a division: its nights, where first scores joined, and its objectives under them', () => {
  const K4 = 'd:DIV-FC@2026Q4', FROM = day('2026-10-01'), open = (id, q) => { C.setState({ tr_q: q || '' }); C.openSheet('pov.detail', { type: 'division', id: id }, {}); s.render(); const x = s.vals.trend.div; C.closeAllSheets(); C.setState({ tr_q: '' }); s.render(); return x; };
  const st = D.docs[FC].objectiveState || (D.docs[FC].objectiveState = []), n0 = st.length, sc = (id) => TR.num(score(id)), nm = (id) => D.portfolio.objectives.find((o) => o.id === id).statement;
  const nightsOf = (a) => rec(span(a, TD - 1, (d) => ({ [K4]: d < TD - 5 ? 20 : 30, 'd:DIV-FC': 60, ['o:' + FC1]: d < TD - 5 ? 20 : 50, ['o:' + FC2]: d < TD - 5 ? undefined : 10, ['o:' + FC3]: d < TD - 5 || d === TD - 2 ? undefined : 30 })));
  at(TD, nightsOf(TD - 20));
  let x = open('DIV-FC');
  s.eq('two first scores on one night are one mark, where the night is; one from before the quarter is none', [x.chart.marks.map((m) => m.style), x.hasMarks], [['left:' + ((TD - 5 - FROM) / 91 * 100).toFixed(2) + '%'], true]);
  const h = (t) => x.chart.hits.find((y) => y.title === t);
  s.eq('a night: what changed in it, and how many have a score', [h('Oct 8').rows, h('Oct 8').note, h('Oct 7').rows, h('Oct 7').note], [[{ t: nm(FC1), v: '20 to 50' }, { t: nm(FC2), v: 'first score, 10' }, { t: nm(FC3), v: 'first score, 30' }], '3 of 3 objectives scored', [], '1 of 3 objectives scored']);
  s.eq('a score that went away, and came back', [h('Oct 11').rows, h('Oct 12').rows], [[{ t: nm(FC3), v: '30 to no score' }], [{ t: nm(FC3), v: 'first score, 30' }]]);
  s.eq('today by the page’s own scores', [h('Today').rows, h('Today').note], [[{ t: nm(FC1), v: '50 to ' + sc(FC1) }, { t: nm(FC2), v: '10 to ' + sc(FC2) }, { t: nm(FC3), v: '30 to ' + sc(FC3) }], '3 of 3 objectives scored']);
  s.eq('its columns', [x.rowsHead, x.wasHead, x.nowHead, x.chHead, x.since], ['Its Q4 2026 objectives', 'Oct 6', 'Now', 'Change', 'since last week']);
  s.eq('and rows', x.rows.map((r) => [r.name, r.was, r.score, r.d.text]), [[nm(FC1), '20', String(sc(FC1)), String(sc(FC1) - 20)], [nm(FC2), '', String(sc(FC2)), 'First score'], [nm(FC3), '', String(sc(FC3)), 'First score']]);
  at(TD, rec(span(TD - 20, TD - 1, { [K4]: 20, ['o:' + FC1]: 50, ['o:' + FC2]: 10 }))); x = open('DIV-FC'); s.eq('one that got its first score today is counted today', [h('Oct 12').note, h('Today').note], ['2 of 3 objectives scored', '3 of 3 objectives scored']);
  at(TD, nightsOf(TD - 5)); s.eq('the first night there is marks nothing: who knows when they had their first', open('DIV-FC').chart.marks, []);
  /* overall, from the first night it had a score */
  at(TD, rec(span(TD - 50, TD - 1, (d) => ({ 'd:DIV-FC': d < TD - 40 ? undefined : 60, [K4]: 20 })))); x = open('DIV-FC', 'all');
  s.eq('overall runs from its own first night to today', [x.chart.ticks.map((t) => [t.t, t.cls]), x.chart.hits.length, pts(x.chart.line)[0][0], x.rowsHead], [[['Sep 3', 'tr-tk a'], ['Today', 'tr-tk now z']], 41, 0, 'Its objectives']);
  /* one that ended stops where it did, also before the quarter it is drawn in */
  st.push({ objectiveId: FC1, status: 'achieved', endedDay: TD - 6, scoredDay: TD - 6, score: 20 }); at(TD, nightsOf(TD - 20)); x = open('DIV-FC');
  s.eq('the small lines run from the quarter’s start to today: an objective that has ended stops on that day, the others go on', x.rows.map((r) => r.spark.dot.split(';')[0]), ['left:' + ((TD - 6 - FROM) / (TD - FROM) * 100).toFixed(2) + '%', 'left:100.00%', 'left:100.00%']);
  st[st.length - 1].endedDay = st[st.length - 1].scoredDay = FROM - 9; at(TD, nightsOf(TD - 40)); s.eq('ended before the quarter began: a point at its start', open('DIV-FC').rows[0].spark.dot.split(';')[0], 'left:0.00%'); st.length = n0;
  /* last quarter's: final, and nothing measured */
  at(TD, rec(span(TD - 60, TD - 1, (d) => ({ 'd:DIV-FC@2026Q3': d < TD - 30 ? 50 : 100, [K4]: 20, ['o:' + FCQ3]: d < TD - 30 ? 50 : 100 })))); x = open('DIV-FC', '2026Q3');
  s.eq('last quarter’s: final', [x.score, x.d, x.since, x.wasHead, x.nowHead, x.chHead, x.rows.map((r) => [r.was, r.score, r.d]), x.rows[0].spark.dot.split(';')[0]], ['100', null, 'Final', '', 'Final', '', [['', '100', null]], 'left:100.00%']);
  /* none, and one that had scores and has none now */
  s.eq('a division nothing was ever scored in', open('DIV-PT'), null);
  const u = D.docs[EL].keyResults; D.docs[EL].keyResults = []; at(TD, rec(span(TD - 20, TD - 1, { 'd:DIV-EL@2026Q4': 40, ['o:' + O1]: 40 }))); x = open('DIV-EL');
  s.eq('one whose scores are gone: what it was', [x.score, x.d.text, x.rows.map((r) => [r.score, r.none, r.d && r.d.text])], ['—', 'No score', [['—', true, 'No score'], ['—', true, null]]]);
  D.docs[EL].keyResults = u.filter((k) => k.objectiveId !== O1); at(TD, rec(span(TD - 20, TD - 1, { 'd:DIV-EL@2026Q4': 40 }))); s.eq('the ones with no score come last', open('DIV-EL').rows.map((r) => [r.name, r.none]), [[nm(O2), false], [nm(O1), true]]); D.docs[EL].keyResults = u;
  at(TD, rec({})); s.eq('no nights yet: today’s score, no change', [open('DIV-FC').d, open('DIV-FC').wasHead, open('DIV-FC').chHead], [null, '', '']);
});

/* ================================================================ one objective */
s.step('an objective’s own line and every change to it', () => {
  const o = D.portfolio.objectives.find((x) => x.id === O1), v = TR.num(score(O1)), key = 'o:' + O1, S0 = o.plannedStart, E0 = o.plannedEnd;
  const ob = (r, d) => { at(d || TD, r); return TR.objective(C, o, C.ctx.em); };
  let x = ob(rec(Object.assign(span(TD - 12, TD - 9, { [key]: 10 }), span(TD - 5, TD - 3, { [key]: 30 }), { [TD - 1]: { [key]: 25 } })));
  s.eq('newest first; a change after missing nights says since when', x.list.map((l) => [l.day, l.far, l.was, l.now, l.d.text]), [['Today', '', '25', String(v), String(v - 25)], ['Oct 12', 'since Oct 10', '30', '25', '5'], ['Oct 8', 'since Oct 4', '10', '30', '20'], ['Oct 1', '', '', '10', 'First score']]);
  s.eq('each with its arrow and its words', x.list.map((l) => [l.d.up, l.d.down, l.d.first, l.d.title]), [[true, false, undefined, 'Up ' + (v - 25)], [false, true, undefined, 'Down 5'], [true, false, undefined, 'Up 20'], [false, false, true, 'Its first score']]);
  s.eq('beside its score: its planned dates, today where it is', [pts(x.spark.line).slice(-1)[0][0], x.spark.dot.split(';')[0]], [Number(((TD - S0) / (E0 - S0) * 1000).toFixed(1)), 'left:' + ((TD - S0) / (E0 - S0) * 100).toFixed(2) + '%']);
  s.ok(new RegExp('^Score, each night: ' + v + ' now, up ' + (v - 10) + ' since Oct 4: 10 then, ' + v + ' now\\. Week by week: .*today ' + v + '\\. 15% of the time used$').test(x.chart.aria), 'in words: ' + x.chart.aria);
  const nh = (t) => x.chart.hits.find((h) => h.title === t).note; s.eq('a night with no change says so; one after missing nights says which came before', [nh('Oct 2'), nh('Oct 8'), nh('Oct 9'), nh('Today')], ['No change', 'The night before it here is Oct 4', 'No change', '']);
  s.eq('no level across it: its pace is what it is read against', [x.chart.hasRef, pts(x.chart.pace)[0]], [false, [0, 100]]);
  s.eq('against the time used', [x.gap, x.d.text], [Math.abs(v - Math.round((TD - S0) / (E0 - S0) * 100)) + ' points ahead of pace', String(v - 10)]);
  s.eq('its key results under it are names, not links', x.rows.map((q) => [q.tag, q.hasTag, q.link, q.open]), [['KR1', true, false, null], ['KR2', true, false, null], ['KR3', true, false, null]]);
  const tk = (c) => c.ticks.map((t) => [t.t, Number(/left:([-\d.]+)%/.exec(t.style)[1]), t.cls.replace('tr-tk', '').trim()]), pct = (d, a, z) => Number(((d - a) / (z - a) * 100).toFixed(2));
  s.eq('their small lines end on today', x.rows.map((q) => (q.spark.has ? q.spark.dot.split(';')[0] : '')), ['left:100.00%', 'left:100.00%', 'left:100.00%']);
  s.eq('the line runs over its planned dates, today where it is', tk(x.chart), [['Oct 1', 0, 'a near'], ['Dec 18', 100, 'z'], ['Today, 15% of the time used', pct(TD, S0, E0), 'now a']]);
  const late = ob(rec(span(S0, E0 - 5, { [key]: 50 })), E0 - 4); s.eq('near its end, the end gives way', tk(late.chart), [['Oct 1', 0, 'a'], ['Today, 95% of the time used', pct(E0 - 4, S0, E0), 'now z']]);
  const mid = ob(rec(span(S0, S0 + 49, { [key]: 50 })), S0 + 50); s.eq('past the middle, the end keeps clear on a narrow chart', tk(mid.chart), [['Oct 1', 0, 'a'], ['Dec 18', 100, 'z near'], ['Today, 64% of the time used', pct(S0 + 50, S0, E0), 'now']]);
  /* just after midnight last night's copy is still to come: that is no gap */
  x = ob(rec(span(TD - 12, TD - 2, { [key]: 10 }))); s.eq('last night’s still to come', [x.list[0].day, x.list[0].far], ['Today', '']);
  x = ob(rec(span(TD - 12, TD - 3, { [key]: 10 }))); s.eq('two missing are said', x.list[0].far, 'since Oct 10');
  /* against an even pace: behind it, one point, on it */
  const u0 = D.docs[EL].keyResults, only = (n) => { D.docs[EL].keyResults = u0.filter((q) => q.objectiveId !== O1).concat([{ id: 'KR-EL-2026Q4-01-1', objectiveId: O1, order: 1, statement: 'x', trackingType: 'percentage', progress: n }]); return ob(rec(span(TD - 12, TD - 1, { [key]: 10 }))).gap; };
  s.eq('behind, a point ahead, a point behind, level', [only(5), only(16), only(16.4), only(14), only(15)], ['10 points behind pace', '1 point ahead of pace', '1 point ahead of pace', '1 point behind pace', '0 points ahead of pace']); D.docs[EL].keyResults = u0;
  x = ob(rec(Object.assign(span(TD - 12, TD - 6, { [key]: 10 }), span(TD - 5, TD - 3, {}), span(TD - 2, TD - 1, { [key]: 40 })))); s.eq('a score that went away and came back', x.list.map((l) => [l.day, l.was, l.now, l.d.text, l.d.title]), [['Today', '40', String(v), String(v - 40), 'Up ' + (v - 40)], ['Oct 11', '', '40', 'First score', 'Its first score'], ['Oct 8', '10', 'no score', 'No score', 'No score from then on'], ['Oct 1', '', '10', 'First score', 'Its first score']]);
  s.eq('gone is neither up nor down', [x.list[2].d.up, x.list[2].d.down, x.list[2].d.first], [false, false, false]);
  x = ob(rec(span(TD - 5, TD - 1, { [key]: 10 }))); s.eq('one with no score that night: first, and since when isn’t said twice', [ob(rec(Object.assign(span(TD - 12, TD - 6, {}), span(TD - 5, TD - 1, { [key]: 10 })))).d.text, x.since], ['First score', 'since Oct 8']);
  x = ob(rec(span(TD - 30, TD - 1, { [key]: 10 }))); s.eq('from its first night, when that is before its planned start', x.chart.ticks[0].t, 'Sep 13');
  x = ob(rec(span(S0, E0 + 9, { [key]: 50 })), E0 + 10); s.eq('past its planned end', [x.chart.ticks.map((t) => t.t), x.gap], [['Oct 1', 'Today, 10 days past its end'], '']);
  x = ob(rec(span(S0, E0 + 59, { [key]: 50 })), E0 + 60); s.eq('well past it, the end is named too', x.chart.ticks.map((t) => t.t), ['Oct 1', 'Dec 18', 'Today, 60 days past its end']);
  o.plannedStart = TD + 10; x = ob(rec(span(TD - 3, TD - 1, { [key]: 5 }))); s.eq('before it starts: nothing beside its score but the change', [x.chart.has, x.gap, x.chart.ticks.slice(-1)[0].t, x.spark.has], [true, '', 'Today', false]);
  o.plannedStart = TD; x = ob(rec(span(TD - 3, TD - 1, { [key]: 5 }))); s.eq('on its first day, one point', [x.spark.has, x.spark.dot.split(';')[0]], [true, 'left:0.00%']); o.plannedStart = S0;
  { const q = o.quarter; o.quarter = ''; o.plannedStart = o.plannedEnd = null; x = ob(rec(span(TD - 5, TD - 1, { [key]: 10 }))); s.eq('with no quarter and no dates: over this quarter', x.chart.ticks.map((t) => t.t), ['Oct 1', 'Dec 31', 'Today, 13% of the time used']); o.quarter = q; o.plannedStart = S0; o.plannedEnd = E0; }
  x = ob(rec({})); s.eq('no nights: the page keeps its own look', [x.nights, x.d], [false, null]);
  o.plannedEnd = S0; x = ob(rec(span(TD - 3, TD - 1, { [key]: 5 }))); s.ok(!/NaN|Infinity/.test(JSON.stringify([x.chart.line, x.chart.pace, x.chart.ticks, x.gap])), 'planned to start and end on one day: still drawn'); o.plannedEnd = E0;
  s.eq('one never scored has no line', TR.objective(C, D.portfolio.objectives.find((q) => q.id === 'OBJ-FC-2027Q1-01'), C.ctx.em), null);
  const u = D.docs[EL].keyResults; D.docs[EL].keyResults = u.filter((q) => q.objectiveId !== O1); x = ob(rec(span(TD - 12, TD - 1, { [key]: 40 }))); s.eq('one whose score is gone says what it was', [x.score, x.d.text, x.list[0].now, x.list[0].d.text, x.gap], ['—', 'No score', 'no score', 'No score', '']); D.docs[EL].keyResults = u;
  const st = D.docs[EL].objectiveState;
  st.push({ objectiveId: O1, status: 'achieved', endedDay: TD - 3, scoredDay: TD - 3, score: 88 });
  x = ob(rec(span(TD - 12, TD - 1, (d) => ({ [key]: d < TD - 3 ? 60 : 88 })))); const f = F.score(RD.objectiveScore(O1, C.ctx.em));
  s.eq('ended this week: its last change, and the line stops there', [x.score, x.d.text, x.since, x.chart.ticks.slice(-1)[0].t, x.nowHead, x.gap], [f, String(Number(f) - 60), 'since last week', 'Ended Oct 10', 'Final', '']);
  s.eq('one place to point at a day, the final one last', [x.chart.hits.length, x.chart.hits.slice(-1)[0].title, x.chart.hits.slice(-2)[0].title], [TD - 3 - (TD - 12) + 1, 'Oct 10', 'Oct 9']);
  s.ok(x.list[0].day === 'Oct 10' && /left:11\.\d+%/.test(x.chart.dot), 'the day it ended is the last on it: ' + x.list[0].day + ' ' + x.chart.dot);
  st[st.length - 1].endedDay = st[st.length - 1].scoredDay = TD - 20;
  x = ob(rec(span(TD - 40, TD - 1, (d) => ({ [key]: d < TD - 20 ? 60 : 88 })))); s.eq('ended before that: final, with no change', [x.d, x.since, x.wasHead, x.chHead], [null, 'Final', '', '']);
  st[st.length - 1].endedDay = st[st.length - 1].scoredDay = TD - 7; x = ob(rec(span(TD - 40, TD - 1, (d) => ({ [key]: d < TD - 7 ? 60 : 88 })))); s.eq('ended on the very night it is measured from: final too', [x.d, x.since], [null, 'Final']);
  st.pop(); D.version++; s.render();
});
s.step('My Projects’ mean, and the line on a hover card', () => {
  at(TD, rec(span(TD - 9, TD - 1, { ['o:' + O1]: 50, ['o:' + O2]: 40 })));
  const list = [{ o: { id: O1 }, sc: 70 }, { o: { id: O2 }, sc: 40 }, { o: { id: FC1 }, sc: 10 }], m = TR.mean(C, list, 40);
  s.eq('against the ones that had a score that night', [m.tr.text, m.tr.down, m.tr.up, m.tr.first, m.tr.gone, m.tr.title, m.since], ['5', true, false, false, false, 'Mean 45 on Oct 6, 40 now', 'since last week']);
  s.eq('none had', TR.mean(C, [{ o: { id: FC1 }, sc: 10 }], 10), { tr: null, since: '' });
  const h = (id, v) => TR.hover(C, D.portfolio.objectives.find((o) => o.id === id), v);
  s.eq('up, down, level, first, gone', [h(O1, 63), h(O1, 44), h(O1, 50), h(FC1, 9), h(O1, null)], ['Up 13 since last week, from 50', 'Down 6 since last week, from 50', 'No change since last week', 'First score, after Oct 6', 'It was 50 on Oct 6']);
  { const st = D.docs[EL].objectiveState, e = (d) => { st.push({ objectiveId: O1, status: 'achieved', endedDay: d, scoredDay: d, score: 63 }); s.render(); const t = h(O1, 63); st.pop(); return t; };
    s.eq('one that ended since then has its last change; one that had ended by then says nothing', [e(TD - 6), e(TD - 7), e(TD - 20)], ['Up 13 since last week, from 50', '', '']); }
  at(TD, null); s.eq('no record: nothing', h(O1, 63), '');
  s.eq('and nothing else either', [s.vals.trend.ov, s.vals.trend.div], [null, null]);
});
s.step('worked out once for the same documents, record, day and choice; again when one of them changes', () => {
  const r = rec(span(TD - 9, TD - 1, { ['o:' + O1]: 50, 'c:@2026Q4': 40 })); at(TD, r);
  const v = () => { s.render(); return s.vals.trend.ov; }; let a = v(), b;
  const same = (label, want) => { b = v(); s.eq(label, b === a, want); a = b; };
  same('drawn again', true);
  C.mutate((d) => { d.docs[EL].keyResults.find((k) => k.id === 'KR-EL-2026Q4-01-2').progress = 83; }, { quiet: true }); same('a document', false);
  D.scores = Object.assign({}, r); same('a record that came in', false); same('and drawn again', true);
  C.setState({ tr_since: 'm' }); same('another choice', false); C.setState({ tr_since: '' }); same('and back', false);
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) }); same('a filter', false); C.setState({ f: Object.assign({}, C.state.f, { div: '' }) }); v();
  a = v(); D.today = TD + 1; D.todayIso = F.iso(TD + 1); same('the next day', false); D.today = TD; D.todayIso = F.iso(TD);
  C.mutate((d) => { d.docs[EL].keyResults.find((k) => k.id === 'KR-EL-2026Q4-01-2').progress = 84; }, { quiet: true });
  C.openSheet('pov.detail', { type: 'division', id: 'DIV-FC' }, {}); s.render(); const d1 = s.vals.trend.div; C.setState({ tr_q: 'all' }); s.render(); s.ok(s.vals.trend.div !== d1 && s.vals.trend.div.rowsHead === 'Its objectives', 'a division’s other quarter'); C.closeAllSheets(); C.setState({ tr_q: '' });
});
s.step('what a reader of a short line is told', () => {
  const note = (r, d) => { at(d || TD, r); return s.vals.trend.ov.note; }, n = (a, b) => span(TD - a, TD - b, { 'c:@2026Q4': 50 });
  s.eq('no nights', note(rec({})), 'Recorded each night from tonight.');
  s.eq('its first weeks', note(rec(n(4, 1))), 'Recorded each night since Oct 9.');
  s.eq('after four of them, nothing', [note(rec(n(28, 1))), note(rec(n(29, 1)))], ['Recorded each night since Sep 15.', '']);
  s.eq('older nights from hand-made copies', [note(rec(Object.assign(n(4, 1), n(11, 11)), { hand: [TD - 11] })), note(rec(Object.assign(n(4, 1), n(11, 11), n(8, 8)), { hand: [TD - 11, TD - 8] }))],
    ['Recorded each night since Oct 9. Oct 2 comes from a backup made by hand.', 'Recorded each night since Oct 9. Oct 2 and Oct 5 come from backups made by hand.']);
  s.eq('those alone', note(rec(n(11, 11), { hand: [TD - 11] })), 'Recorded each night from tonight. Oct 2 comes from a backup made by hand.');
  s.eq('one on the quarter’s first day', note(rec(Object.assign(n(4, 1), n(12, 12)), { hand: [TD - 12] })), 'Recorded each night since Oct 9. Oct 1 comes from a backup made by hand.');
  s.eq('from an earlier quarter they are off the chart', note(rec(Object.assign(n(60, 60), n(29, 1)), { hand: [TD - 60] })), '');
  s.eq('a gap later on isn’t its start', note(rec(Object.assign(n(29, 6), n(3, 1)))), '');
  s.eq('a night that isn’t there', note(rec(n(40, 2), { missed: TD - 1 })), 'The night of Oct 12 isn’t recorded yet. The broker keeps trying.');
});
done();

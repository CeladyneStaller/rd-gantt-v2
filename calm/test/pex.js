/* Export image's drawings (December 11, 2026; mods/pex, claude/gantt-export.md), on Planning's sample board (Tuesday
   October 13, 2026). What the image holds is checked against the Gantt's own model (PGT.model) and the plan's data,
   where it lays things out against the boxes it reports, and its files byte by byte:
     - the options: the defaults, a person's own choices from this browser, bad values put right, `sub` never kept;
     - the general image: a lane per initiative in division order, each objective once with its status, dates and
       counts; milestones as the Gantt draws them (reached, reached by its KPIs, late, paused only when shown);
       nothing touches anything else; slip, tentative goals, filters, the Timeframe and every option;
     - sizes: a slide, Letter, A4 and the rows' own height, with the PNG's pixels and dpi and the PDF's page;
     - black and white: status by pattern, icon and word, never by color;
     - the technical image: the Gantt's rows at each detail, its columns, slips (none for a milestone its KPIs
       reached), the facts line, the exporter, and a shrunk slide that says so;
     - the words: title, the line under it, the source line, file names, escaping, a well-formed SVG with its fonts;
     - files: the PNG's pHYs chunk (dpi) on a real PNG, the print page for a PDF.
     node test/pex.js out/Plan-A.dc.html */
const zlib = require('zlib');
const { Sim, done } = require('./dc');

const file = process.argv[2] || 'out/Plan-A.dc.html';
const s = new Sim(file);
const { PEX, PGT, PTG, RD, F, K } = s.ns;
const C = s.c;
const TODAY = C.ctx.today;
console.log('board:', file, 'today:', F.dayY(TODAY));

/* ---------------------------------------------------------------- helpers */
let STORE = {};
const useStore = () => { STORE = {}; global.window.localStorage = { getItem: (k) => (k in STORE ? STORE[k] : null), setItem: (k, v) => { STORE[k] = String(v); }, removeItem: (k) => { delete STORE[k]; } }; };
const ctx = () => C.ctx;
const clone = (x) => JSON.parse(JSON.stringify(x));
/* the options with changes: { aud, general: {...}, technical: {...}, size: {...}, ... } merged one level down */
function opts(patch) {
  const o = clone(PEX.opts(C));
  Object.keys(patch || {}).forEach((k) => { o[k] = patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k]) ? Object.assign({}, o[k], patch[k]) : patch[k]; });
  return o;
}
const R = (patch) => PEX.render(C, ctx(), opts(patch));
const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const texts = (svg) => [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], a: m[3], t: unesc(m[4]) }));
const T = (out) => texts(out.svg).map((x) => x.t);
const has = (out, t) => T(out).indexOf(t) >= 0;
/* tags balanced, text between them escaped, nothing after the root */
function wellFormed(svg) {
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m, last = 0;
  while ((m = re.exec(svg))) {
    const between = svg.slice(last, m.index);
    if (/[<>]/.test(between) || /&(?!amp;|lt;|gt;|quot;|#\d+;)/.test(between)) return 'bad text: ' + between.slice(0, 60);
    last = re.lastIndex;
    if (m[1]) { const top = stack.pop(); if (top !== m[2]) return 'closes ' + m[2] + ' over ' + top; }
    else if (!m[4]) stack.push(m[2]);
  }
  if (stack.length) return 'unclosed ' + stack.join(',');
  return svg.slice(last).trim() ? 'text after the root' : '';
}
/* the Gantt's own model: each node, by key, and the objectives it shows */
function model() {
  const M = PGT.model(C, ctx());
  const nodes = [];
  (function walk(list) { list.forEach((n) => { nodes.push(n); walk(n.kids || []); }); })(M.roots);
  return { M: M, nodes: nodes, objs: nodes.filter((n) => n.entity === 'objective' && !n.synthetic && !n.ptr) };
}
const pexQ = (d) => { const t = F.dateOf(d); return 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1) + ' ' + t.getUTCFullYear(); };
const hit = (a, b, gx, gy) => a.x1 < b.x2 + gx && b.x1 < a.x2 + gx && a.y1 < b.y2 + gy && b.y1 < a.y2 + gy;
/* a bar and its words: the room one objective takes */
function footprints(out) {
  const by = {};
  out.boxes.filter((b) => b.kind === 'bar' || b.kind === 'text').forEach((b) => {
    const f = by[b.id] || (by[b.id] = { id: b.id, x1: Infinity, x2: -Infinity, y1: Infinity, y2: -Infinity });
    f.x1 = Math.min(f.x1, b.x1); f.x2 = Math.max(f.x2, b.x2); f.y1 = Math.min(f.y1, b.y1); f.y2 = Math.max(f.y2, b.y2);
  });
  return Object.keys(by).map((k) => by[k]);
}
function noOverlaps(label, out) {
  const fps = footprints(out), ms = out.boxes.filter((b) => b.kind === 'ms'), dia = out.boxes.filter((b) => b.kind === 'dia');
  const bad = [];
  for (let i = 0; i < fps.length; i++) for (let j = i + 1; j < fps.length; j++) if (hit(fps[i], fps[j], 8, 2)) bad.push('bars ' + fps[i].id + ' / ' + fps[j].id);
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) if (hit(ms[i], ms[j], 6, 0)) bad.push('milestone labels ' + ms[i].id + ' / ' + ms[j].id);
  ms.forEach((m) => dia.forEach((d) => { if (d.id !== m.id && hit(m, d, 2, 0)) bad.push('label ' + m.id + ' over the diamond of ' + d.id); }));
  ms.forEach((m) => fps.forEach((f) => { if (hit(m, f, 0, 0)) bad.push('label ' + m.id + ' over ' + f.id); }));
  out.boxes.filter((b) => b.kind === 'text').forEach((t) => {
    const b = out.boxes.find((x) => x.kind === 'bar' && x.id === t.id);
    if (t.inside && !(t.x1 >= b.x1 + 10 && t.x2 <= b.x2 - 7.5)) bad.push(t.id + '’s words leave its bar');
    if (!t.inside && !(t.x1 >= b.x2 - 0.5 || t.x2 <= b.x1 + 0.5)) bad.push(t.id + '’s words sit on its bar');
  });
  out.boxes.forEach((b) => { if (b.x1 < 72 - 0.5 || b.x2 > 1888.5 || b.y2 > out.natH - 96) bad.push(b.kind + ' ' + b.id + ' outside the drawing: ' + [b.x1, b.x2, b.y2].map(Math.round).join(',')); });
  s.eq(label, bad, []);
}
const byId = (key, id) => (ctx().P[key] || []).find((x) => x.id === id);
/* a change to the plan as one arrives (an edit, a poll): through the kit, so the data's stamp moves */
const change = (fn) => { C.mutate(fn, { quiet: true }); s.render(); };

/* ---------------------------------------------------------------- the options */
s.step('the options: the defaults, then a person’s own choices from this browser, with bad values put right', () => {
  useStore();
  const o = PEX.opts(C);
  s.eq('defaults', [o.aud, o.size, o.colors, o.fmt, o.sub, o.conf], ['general', { general: 'slide', technical: 'fit' }, 'color', 'png', null, false]);
  s.eq('general: milestones, status, late work, the As of line; owners and tentative goals left out', o.general, { ms: true, status: true, slip: true, owners: false, tent: false, today: true, title: 'R&D roadmap' });
  s.eq('technical: all work with gates, steps, columns, slip and tentative goals; boards left out', o.technical, { level: 'all', gates: true, steps: true, boards: false, cols: true, slip: true, tent: true, today: true, title: 'R&D plan, full Gantt' });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { aud: 'technical', fmt: 'gif', colors: 'neon', size: { general: 'huge', technical: 'a4' }, technical: { level: 'deep', gates: false } }, 'priya@celadyne.com': { aud: 'general', fmt: 'svg' } });
  const m = PEX.opts(C);
  s.eq('his own, with the bad ones put right and the rest the defaults', [m.aud, m.fmt, m.colors, m.size, m.technical.level, m.technical.gates, m.technical.steps, m.general.ms],
    ['technical', 'png', 'color', { general: 'slide', technical: 'a4' }, 'all', false, true, true]);
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { aud: 'board' } });
  s.eq('an audience that isn’t one: general', PEX.opts(C).aud, 'general');
  STORE.rd_gantt_export = JSON.stringify({ 'priya@celadyne.com': { aud: 'technical', fmt: 'svg' } });
  s.eq('someone else’s choices are theirs', [PEX.opts(C).aud, PEX.opts(C).fmt], ['general', 'png']);
  STORE.rd_gantt_export = '{not json';
  s.eq('a broken entry reads as nothing', PEX.opts(C).aud, 'general');
  STORE.rd_gantt_export = JSON.stringify({ 'priya@celadyne.com': { fmt: 'svg' } });
  PEX.keep(C, { aud: 'technical', sub: 'For the board, Thursday', conf: true });
  s.eq('kept under the person, without the line under the title, others kept', JSON.parse(STORE.rd_gantt_export), { 'priya@celadyne.com': { fmt: 'svg' }, 'corey@celadyne.com': { aud: 'technical', conf: true } });
  global.window.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {} };
  let threw = false;
  try { s.eq('storage refused: the defaults', PEX.opts(C).aud, 'general'); PEX.keep(C, { aud: 'technical' }); } catch (e) { threw = true; }
  s.ok(!threw, 'storage refused: nothing throws');
  useStore();
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { aud: 'general', fmt: 'svg' } });
  C.setState({ pex_o: { aud: 'technical', sub: 'Draft' } });
  s.eq('this session’s changes come first', [PEX.opts(C).aud, PEX.opts(C).sub, PEX.opts(C).fmt], ['technical', 'Draft', 'png']);
  C.setState({ pex_o: null });
  useStore();
});

/* ---------------------------------------------------------------- the general image */
s.step('general: a lane per initiative, in division order, each objective once, in date order', () => {
  const out = R();
  const P = ctx().P;
  const divOrder = P.divisions.slice().sort(K.byOrder).map((d) => d.id);
  const want = P.initiatives.filter((i) => P.objectives.some((o) => o.initiativeId === i.id))
    .sort((a, b) => (divOrder.indexOf(a.divisionId) - divOrder.indexOf(b.divisionId)) || (P.initiatives.indexOf(a) - P.initiatives.indexOf(b))).map((i) => i.id);
  s.eq('lanes', out.lanes.map((l) => l.id), want);
  s.eq('as in the sample', want, ['INIT-FC-01', 'INIT-FC-02', 'INIT-EL-01', 'INIT-EL-02', 'INIT-BD-01']);
  const md = model();
  const g = {}; md.objs.forEach((n) => { g[n.rec.id] = n.g; });
  out.lanes.forEach((l) => {
    const objs = P.objectives.filter((o) => o.initiativeId === l.id).map((o) => o.id);
    s.eq(l.id + ': its objectives, by start then end', l.objs, objs.slice().sort((a, b) => (g[a].ds - g[b].ds) || (g[a].de - g[b].de)));
    s.eq(l.id + ': its division', l.div, byId('initiatives', l.id).divisionId);
  });
  const all = [].concat.apply([], out.lanes.map((l) => l.objs));
  s.eq('every objective the Gantt shows, once', all.slice().sort(), md.objs.map((n) => n.rec.id).sort());
  s.eq('quarters from the first start to the last end', out.axis, ['Q3 2026', 'Q4 2026', 'Q1 2027']);
  s.eq('one slide', [out.w, out.h, out.notes, out.empty], [1920, 1080, [], false]);
  change((D) => { D.portfolio.initiatives.reverse(); });
  s.eq('initiatives listed in another order: still by division, then their own order', R().lanes.map((l) => l.id), ['INIT-FC-02', 'INIT-FC-01', 'INIT-EL-02', 'INIT-EL-01', 'INIT-BD-01']);
  change((D) => { D.portfolio.initiatives.reverse(); });
  s.ok(out.scale >= 0.97 && out.scale <= 1, 'the sample fits a slide (within 3%, too little to say): ' + out.scale.toFixed(3));
});

s.step('general: each objective says how it’s doing, in a word and an icon, with its dates', () => {
  const out = R();
  const md = model();
  const want = {};
  md.objs.forEach((n) => {
    const g = n.g;
    const ended = g.ended && g.ended.endedDay != null ? g.ended : null;
    const word = ended ? (ended.status === 'abandoned' ? 'Stopped' : 'Done') : { 'on-track': 'On track', 'at-risk': 'At risk', 'off-track': 'Off track', 'no-band': 'No score yet' }[PGT.band(C, ctx(), 'objective', n.rec.id)];
    want[n.rec.id] = word + ', ' + (ended ? 'closed ' + F.day(ended.endedDay) : F.day(g.ds) + ' to ' + F.day(g.de));
  });
  const got = {};
  out.boxes.filter((b) => b.kind === 'text').forEach((b) => { got[b.id] = b.line2; });
  s.eq('the second line of each', got, want);
  s.eq('as the sample has them', [got['OBJ-FC-2026Q3-01'], got['OBJ-EL-2026Q4-01'], got['OBJ-BD-2027Q1-01']], ['Done, closed Sep 25', 'At risk, Oct 1 to Dec 18', 'Off track, Jan 4 to Mar 26']);
  const names = {};
  out.boxes.filter((b) => b.kind === 'text').forEach((b) => { names[b.id] = b.lines.join(' '); });
  s.eq('their names, whole', Object.keys(names).filter((id) => names[id] !== byId('objectives', id).statement && names[id] !== (byId('objectives', id).name || '')), []);
  s.eq('a long name wraps to two even lines inside its bar', out.boxes.find((b) => b.kind === 'text' && b.id === 'OBJ-EL-2026Q4-01').lines, ['Qualify the 10-cell short', 'stack for durability testing']);
  s.eq('counted', out.counts, { ok: 0, warn: 2, bad: 5, none: 2, done: 1, tent: 0 });
  const t = T(out);
  s.eq('the count at the top right', ['10 objectives on this roadmap', '2 at risk', '5 off track', '2 not scored yet', '1 done'].filter((x) => t.indexOf(x) < 0), []);
  s.ok(t.indexOf('0 on track') < 0, 'no zero counts');
  s.eq('how to read it: the four words, done, the milestones and today', out.legend, ['On track', 'At risk', 'Off track', 'No score yet', 'Done', 'Milestone reached', 'Milestone ahead', 'As of Oct 13']);
  s.ok(t.indexOf('How to read it') >= 0 && t.indexOf('As of Oct 13') >= 0, 'the legend and the As of line are drawn');
});

s.step('general: milestones as the Gantt draws them: reached, reached by their KPIs, running late, paused only when shown', () => {
  const out = R();
  const P = ctx().P;
  const md = model();
  const eff = md.M.casc.milestoneEffective;
  const shown = [].concat.apply([], out.lanes.map((l) => l.ms));
  const paused = P.milestones.filter((m) => PGT.paused(P, m)).map((m) => m.id);
  s.eq('paused ones left out, like the Gantt', [paused, shown.filter((id) => paused.indexOf(id) >= 0)], [['MS-EL-02-01'], []]);
  s.eq('the rest, each on its initiative’s lane', shown.slice().sort(), P.milestones.filter((m) => paused.indexOf(m.id) < 0).map((m) => m.id).sort());
  out.lanes.forEach((l) => l.ms.forEach((id) => s.eq(id + ' on ' + l.id, byId('milestones', id).initiativeId, l.id)));
  const t = T(out);
  const words = P.milestones.filter((m) => paused.indexOf(m.id) < 0).map((m) => {
    if (m.completedDate != null) return 'reached ' + F.day(m.completedDate);
    if (RD.milestoneAchieved(m, ctx().em)) return 'reached early, due ' + F.day(m.plannedDate);
    if (m.plannedDate < TODAY) return 'was due ' + F.day(m.plannedDate);
    return eff[m.id] > m.plannedDate + 3 ? F.day(eff[m.id]) + ', planned ' + F.day(m.plannedDate) : F.day(eff[m.id]);
  });
  s.eq('each one’s words', words.filter((w) => t.indexOf(w) < 0), []);
  s.eq('as in the sample', ['reached Sep 30', 'reached early, due Nov 20', 'Dec 18, planned Dec 11', 'Mar 26, planned Mar 12', 'Feb 19'].filter((w) => t.indexOf(w) < 0), []);
  s.ok(t.indexOf('Tera design freeze') >= 0 && t.indexOf('Nov 20, planned') < 0, 'Tera design freeze, reached by its KPIs: no forecast, no slip');
  C.setState({ pg_showPaused: true }); s.render();
  const out2 = R();
  s.eq('Show paused: the paused one too', out2.lanes.find((l) => l.id === 'INIT-EL-02').ms, ['MS-EL-02-01']);
  C.setState({ pg_showPaused: false }); s.render();
  const off = R({ general: { ms: false } });
  s.eq('Milestones unticked: none, and not in the legend', [off.boxes.filter((b) => b.kind === 'ms' || b.kind === 'dia').length, off.legend.filter((x) => /Milestone/.test(x))], [0, []]);
  const f0 = C.state.f;
  C.setState({ f: Object.assign({}, f0, { q: PGT.curQ(ctx()) }) }); s.render();
  const q = R();
  s.eq('a quarter filter: its objectives, and only the milestones it keeps (the Gantt’s msMatch)', [q.lanes.find((l) => l.id === 'INIT-FC-01').ms, ctx().msMatch(byId('milestones', 'MS-FC-01-02'))], [['MS-FC-01-01'], false]);
  C.setState({ f: f0 }); s.render();
  change((D) => { D.portfolio.commitState = [{ id: 'CMT-MS-BD-01-01-1', kind: 'milestone', itemId: 'MS-BD-01-01', status: 'dropped', act: 'dropped', day: TODAY, by: 'corey@celadyne.com', note: 'Pilot moved to next year' }]; });
  s.eq('a dropped milestone: left out, like the Gantt', [PTG.status(ctx().P, 'milestone', 'MS-BD-01-01'), R().lanes.find((l) => l.id === 'INIT-BD-01').ms], ['dropped', []]);
  C.setState({ pg_showDropped: true }); s.render();
  s.eq('Show dropped: there', R().lanes.find((l) => l.id === 'INIT-BD-01').ms, ['MS-BD-01-01']);
  C.setState({ pg_showDropped: false });
  change((D) => { D.portfolio.commitState = []; });
  change((D) => { const m = D.portfolio.milestones.find((x) => x.id === 'MS-FC-01-01'); D.portfolio.milestones.push(Object.assign({}, m, { id: 'MS-PEX-1', name: 'Coating line handed over to production', plannedDate: m.plannedDate - 4, order: 9 })); });
  const two = R();
  s.eq('two milestones close together: a second line, so neither label covers the other', two.lanes.find((l) => l.id === 'INIT-FC-01').tracks, 2);
  noOverlaps('two milestones close together', two);
  change((D) => { D.portfolio.milestones = D.portfolio.milestones.filter((x) => x.id !== 'MS-PEX-1'); });
});

s.step('general: nothing touches anything else, on every size and with every option', () => {
  noOverlaps('slide', R());
  noOverlaps('Letter', R({ size: { general: 'letter' } }));
  noOverlaps('A4', R({ size: { general: 'a4' } }));
  noOverlaps('Fit the rows', R({ size: { general: 'fit' } }));
  noOverlaps('owners', R({ general: { owners: true } }));
  noOverlaps('no status words', R({ general: { status: false } }));
  noOverlaps('black and white', R({ colors: 'bw' }));
  const out = R();
  s.ok(out.boxes.filter((b) => b.kind === 'text' && !b.inside).length === 0, 'on the sample every objective’s words fit inside its bar');
  s.eq('milestones on one line above each lane’s bars', out.lanes.map((l) => l.tracks), [1, 0, 1, 0, 1]);
  s.eq('bars packed into rows', out.lanes.map((l) => l.rows), [1, 2, 2, 1, 1]);
});

s.step('general: owners, status words, the As of line and Confidential each do what they say', () => {
  const ow = R({ general: { owners: true } });
  const owT = T(ow);
  const want = ctx().P.objectives.map((o) => (Array.isArray(o.owner) ? o.owner : o.owner ? [o.owner] : []).map((e) => F.name(e)).join(', ')).filter(Boolean);
  s.ok(want.length > 0, 'the sample names owners');
  s.eq('owners, on their own line', want.filter((w) => owT.indexOf(w) < 0), []);
  s.ok(T(R()).every((t) => want.indexOf(t) < 0), 'not unless ticked');
  s.ok(ow.scale < 0.97 && Math.abs(ow.scale - 1080 / ow.natH) < 1e-9, 'owners make it taller than a slide: shrunk to fit');
  s.eq('and it says so', ow.notes, ['Shrunk to ' + Math.round(1080 / ow.natH * 100) + '% to fit a slide. Fit the rows keeps the full size.']);
  s.eq('Fit the rows: no shrinking', R({ general: { owners: true }, size: { general: 'fit' } }).notes, []);
  const ns = R({ general: { status: false } });
  const nsT = T(ns);
  s.ok(nsT.indexOf('10 objectives on this roadmap') < 0 && nsT.indexOf('2 at risk') < 0, 'no status: no counts');
  s.eq('no status: the legend without the words', ns.legend.filter((x) => /On track|At risk|Off track|No score yet/.test(x)), []);
  s.eq('no status: the dates alone', ns.boxes.find((b) => b.kind === 'text' && b.id === 'OBJ-EL-2026Q4-01').line2, 'Oct 1 to Dec 18');
  const nt = R({ general: { today: false } });
  s.ok(T(nt).indexOf('As of Oct 13') < 0 && nt.legend.indexOf('As of Oct 13') < 0, 'no As of line');
  s.ok(!has(R(), 'Confidential') && has(R({ conf: true }), 'Confidential'), 'Confidential only when ticked');
});

s.step('general: work running late is hatched past its planned end and says when it now ends', () => {
  change((D) => { D.docs['EXEC-DIV-FC'].tasks.push({ id: 'TSK-PEX-SOAK', objectiveId: 'OBJ-FC-2027Q1-01', name: 'Long soak test', plannedStart: TODAY - 200, plannedEnd: TODAY + 250, percentComplete: 2, actualStart: TODAY - 200, actualEnd: null }); });
  const n = model().objs.find((x) => x.rec.id === 'OBJ-FC-2027Q1-01');
  s.ok(n.g.slip > 0 && n.g.pe > n.g.de, 'the Gantt has it slipping');
  const out = R();
  const tb = out.boxes.find((b) => b.kind === 'text' && b.id === 'OBJ-FC-2027Q1-01');
  s.ok(/, now ends /.test(tb.line2) && tb.line2.endsWith('now ends ' + F.day(n.g.pe) + ', planned ' + F.day(n.g.de)), 'now ends, planned: ' + tb.line2);
  const bar = out.boxes.find((b) => b.kind === 'bar' && b.id === 'OBJ-FC-2027Q1-01');
  s.ok(bar.slipping, 'drawn slipping');
  s.ok(out.svg.indexOf('fill="url(#pxSlip)"') >= 0 && out.legend.indexOf('Running past the planned end') >= 0, 'hatched, and the legend says what the hatch means');
  noOverlaps('with the slip', out);
  s.eq('the quarters reach its new end', out.axis.slice(-1), [pexQ(n.g.pe)]);
  s.eq('by its own slip, milestones or not', R({ general: { ms: false } }).axis.slice(-1), [pexQ(n.g.pe)]);
  const off = R({ general: { slip: false } });
  s.ok(off.svg.indexOf('fill="url(#pxSlip)"') < 0 && T(off).every((t) => t.indexOf('now ends') < 0) && off.legend.indexOf('Running past the planned end') < 0, 'Work running late unticked: no hatch, no words');
  s.eq('unticked: its planned dates', off.boxes.find((b) => b.kind === 'text' && b.id === 'OBJ-FC-2027Q1-01').line2.split(', ').slice(-1)[0], F.day(n.g.ds) + ' to ' + F.day(n.g.de));
  s.eq('unticked, without milestones: the quarters end at the planned end', R({ general: { slip: false, ms: false } }).axis.slice(-1), [pexQ(n.g.de)]);
  const tech = R({ aud: 'technical' });
  const row = texts(tech.svg);
  const y = (row.find((x) => x.t === byId('objectives', 'OBJ-FC-2027Q1-01').statement) || {}).y;
  s.eq('the technical image’s Slip column', row.filter((x) => x.y === y && /^\+\d+ d$/.test(x.t)).map((x) => x.t), ['+' + n.g.slip + ' d']);
  change((D) => { D.docs['EXEC-DIV-FC'].tasks = D.docs['EXEC-DIV-FC'].tasks.filter((t) => t.id !== 'TSK-PEX-SOAK'); });
});

s.step('tentative goals: left out of a general image unless ticked, hatched on a technical one', () => {
  change((D) => { D.portfolio.commitState = [{ id: 'CMT-INIT-FC-01-1', kind: 'initiative', itemId: 'INIT-FC-01', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'budget', decideBy: TODAY + 63, decides: 'Board approves the coating line capex', note: 'Capex approval moved to the December board' }]; });
  s.eq('the engine has it tentative', PTG.status(ctx().P, 'initiative', 'INIT-FC-01'), 'tentative');
  const out = R();
  s.ok(out.lanes.every((l) => l.id !== 'INIT-FC-01'), 'left out');
  s.eq('and said so', out.notes, ['1 tentative goal left out. Tick Tentative goals to show them, hatched.']);
  s.eq('counted without it', out.counts, { ok: 0, warn: 1, bad: 5, none: 1, done: 0, tent: 0 });
  const tin = R({ general: { tent: true } });
  const lane = tin.lanes.find((l) => l.id === 'INIT-FC-01');
  s.ok(!!lane && tin.notes.length === 0, 'ticked: its lane, no note');
  const openObjs = ctx().P.objectives.filter((o) => o.initiativeId === 'INIT-FC-01' && !model().objs.find((n) => n.rec.id === o.id).g.ended);
  s.eq('its open objectives drawn tentative', tin.counts.tent, openObjs.length);
  s.eq('their words: tentative, and when it’s decided', openObjs.map((o) => tin.boxes.find((b) => b.kind === 'text' && b.id === o.id).line2), openObjs.map(() => 'Tentative, decide by ' + F.day(TODAY + 63)));
  s.ok(tin.svg.indexOf('fill="url(#pxTent)"') >= 0 && tin.legend.indexOf('Tentative: not committed yet') >= 0, 'hatched, with its legend');
  noOverlaps('with tentative goals', tin);
  const tech = R({ aud: 'technical' });
  s.ok(tech.keys.indexOf('initiative:INIT-FC-01') >= 0 && tech.legend.indexOf('Tentative') >= 0, 'technical: shown by default, with its legend');
  const tt = texts(tech.svg), ty = tt.find((x) => x.t === byId('initiatives', 'INIT-FC-01').name).y;
  s.ok(tt.some((x) => x.y === ty && x.t === 'Tentative'), 'its status column says Tentative');
  const tno = R({ aud: 'technical', technical: { tent: false } });
  s.ok(tno.keys.every((k) => k.indexOf('INIT-FC-01') < 0 && k.indexOf('OBJ-FC-2026Q4-01') < 0), 'technical, unticked: it and its work left out');
  change((D) => { D.portfolio.commitState = []; });
});

s.step('filters, the Timeframe and Active only: the image holds what the Gantt holds, and says so', () => {
  const f0 = C.state.f;
  C.setState({ f: Object.assign({}, f0, { div: 'DIV-EL' }) }); s.render();
  const el = R();
  s.eq('Electrolyzer’s lanes', el.lanes.map((l) => l.id), ['INIT-EL-01', 'INIT-EL-02']);
  s.eq('every objective the filtered Gantt shows', [].concat.apply([], el.lanes.map((l) => l.objs)).sort(), model().objs.map((n) => n.rec.id).sort());
  s.ok(has(el, 'Electrolyzer, as of October 13, 2026'), 'the line under the title names the filter');
  s.eq('the dialog’s scope', PEX.words(C, ctx(), PEX.opts(C)).scope, ['Electrolyzer']);
  const elT = R({ aud: 'technical' });
  s.ok(has(elT, 'As of October 13, 2026. Electrolyzer.'), 'technical: the same');
  C.setState({ f: Object.assign({}, f0, { div: 'DIV-PT' }) }); s.render();
  const pt = R();
  s.eq('a filter with nothing in it: an empty image', [pt.empty, pt.lanes.length], [true, 0]);
  C.setState({ f: f0, pg_timeframe: true }); s.render();
  const q4 = R();
  s.eq('the Timeframe: its quarter only', q4.axis, ['Q4 2026']);
  s.eq('what the Gantt shows in it', [].concat.apply([], q4.lanes.map((l) => l.objs)).sort(), model().objs.map((n) => n.rec.id).sort());
  s.ok(has(q4, 'Q4 2026, as of October 13, 2026'), 'and says so');
  noOverlaps('the Timeframe', q4);
  C.setState({ pg_timeframe: false, pg_active: true }); s.render();
  s.ok(has(R(), 'Active work only, as of October 13, 2026'), 'Active only, said');
  C.setState({ pg_active: false }); s.render();
  s.ok(has(R(), 'As of October 13, 2026'), 'nothing chosen: as of today');
});

/* ---------------------------------------------------------------- what it covers (X-1 to X-3, December 11) */
/* the sample's classes, by hand: Fuel Cell's five objectives are all HP6-12 (HP membrane); Electrolyzer's are two on
   Tera 25-30-R5 (Tera stack) and one on Tera stack with no model (Stack cost-down); Tera system has none; Business
   Development's two have no product. */
const FC5 = ['OBJ-FC-2026Q3-01', 'OBJ-FC-2026Q4-01', 'OBJ-FC-2026Q4-02', 'OBJ-FC-2026Q4-03', 'OBJ-FC-2027Q1-01'];
const R5 = ['OBJ-EL-2026Q4-01', 'OBJ-EL-2026Q4-02'], STACK = R5.concat(['OBJ-EL-2027Q1-01']), BD2 = ['OBJ-BD-2026Q4-01', 'OBJ-BD-2027Q1-01'];
const ALL10 = FC5.concat(STACK, BD2);
const drawn = (out) => [].concat.apply([], out.lanes.map((l) => l.objs)).sort();
const msDrawn = (out) => [].concat.apply([], out.lanes.map((l) => l.ms)).sort();
const techObjs = (out) => out.keys.map((k) => (/^objective:(OBJ-[A-Z0-9-]+)$/.exec(k) || [])[1]).filter(Boolean).sort();
const picksOn = (picks, extra) => R(Object.assign({ picks: picks }, extra || {}));

s.step('what it covers: the tree lists each division with work, its products and their models, in order', () => {
  const P = ctx().P;
  s.eq('the sample’s tree', PEX.tree(P).map((n) => n.key + '@' + n.depth), ['d:DIV-FC@0', 'p:PRD-FC-1@1', 'm:MDL-FC-1-1@2', 'd:DIV-EL@0', 'p:PRD-EL-1@1', 'm:MDL-EL-1-1@2', 'p:PRD-EL-2@1', 'm:MDL-EL-2-1@2', 'd:DIV-BD@0']);
  s.eq('their names', PEX.tree(P).map((n) => n.name), ['Fuel Cell', 'HP membrane', 'HP6-12', 'Electrolyzer', 'Tera stack', 'Tera 25-30-R5', 'Tera system', 'Tera 250 kW skid', 'Business Development']);
  s.ok(P.divisions.some((d) => d.id === 'DIV-PT') && !PEX.tree(P).some((n) => n.key === 'd:DIV-PT'), 'Partnerships, with no initiatives, isn’t listed');
  s.eq('within the Gantt’s Unit filter', PEX.tree(P, 'UNIT-BUSINE').map((n) => n.key), ['d:DIV-BD']);
  s.eq('the Technical unit', PEX.tree(P, 'UNIT-TECHNI').map((n) => n.key)[0] + ' … ' + PEX.tree(P, 'UNIT-TECHNI').length, 'd:DIV-FC … 8');
});

s.step('the most specific tick wins in its branch, and branches add up (hand-worked on the sample)', () => {
  const T0 = PEX.tree(ctx().P);
  s.eq('the ticks that count: a model narrows its division', PEX.effective(T0, ['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD']), ['m:MDL-EL-1-1', 'd:DIV-BD']);
  s.eq('a model narrows its product', PEX.effective(T0, ['p:PRD-EL-1', 'm:MDL-EL-1-1']), ['m:MDL-EL-1-1']);
  s.eq('a product its division', PEX.effective(T0, ['d:DIV-EL', 'p:PRD-EL-2']), ['p:PRD-EL-2']);
  s.eq('a tick the plan no longer has counts for nothing', PEX.effective(T0, ['p:PRD-GONE', 'd:DIV-BD']), ['d:DIV-BD']);
  const cases = [
    ['nothing ticked: everything', [], ALL10],
    ['Electrolyzer', ['d:DIV-EL'], STACK],
    ['Electrolyzer and Tera 25-30-R5: Stack cost-down (no model) drops out', ['d:DIV-EL', 'm:MDL-EL-1-1'], R5],
    ['…and Business Development, whole', ['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD'], R5.concat(BD2)],
    ['Tera stack alone: its work, with or without a model', ['p:PRD-EL-1'], STACK],
    ['Tera stack and its Tera 25-30-R5', ['p:PRD-EL-1', 'm:MDL-EL-1-1'], R5],
    ['all of Fuel Cell, plus Tera stack', ['d:DIV-FC', 'p:PRD-EL-1'], FC5.concat(STACK)],
    ['HP6-12 and Business Development', ['m:MDL-FC-1-1', 'd:DIV-BD'], FC5.concat(BD2)],
    ['a tick the plan no longer has, beside Business Development', ['p:PRD-GONE', 'd:DIV-BD'], BD2],
    ['only ticks the plan no longer has: everything', ['m:MDL-GONE'], ALL10]
  ];
  cases.forEach((c) => s.eq(c[0], drawn(picksOn(c[1])), c[2].slice().sort()));
  const empty = picksOn(['p:PRD-EL-2']);
  s.eq('Tera system, with nothing in view: an empty image', [empty.empty, empty.lanes.length], [true, 0]);
  s.eq('milestones follow: Tera 25-30-R5’s and Business Development’s', msDrawn(picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD'])), ['MS-BD-01-01', 'MS-EL-01-01', 'MS-EL-01-02']);
  s.eq('HP6-12 and Business Development’s', msDrawn(picksOn(['m:MDL-FC-1-1', 'd:DIV-BD'])), ['MS-BD-01-01', 'MS-FC-01-01', 'MS-FC-01-02']);
  s.eq('lanes: Tera component lock and Utility pilot program', picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD']).lanes.map((l) => l.id), ['INIT-EL-01', 'INIT-BD-01']);
  noOverlaps('picked', picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD']));
  /* an objective of its own model inside an initiative of a product: the lane comes for the objective; the
     initiative's milestones, of the product, stay out */
  change((D) => {
    D.portfolio.objectives.find((o) => o.id === 'OBJ-EL-2027Q1-01').modelId = 'MDL-EL-1-1';
    const m = D.portfolio.milestones.find((x) => x.id === 'MS-EL-02-01');
    D.portfolio.milestones.push(Object.assign({}, m, { id: 'MS-PEX-2', name: 'Stack cost model signed off', plannedDate: TODAY + 100, order: 2 }));
  });
  const pin = picksOn(['m:MDL-EL-1-1']);
  s.eq('Tera 25-30-R5: Stack cost-down’s lane comes with its pinned objective', [drawn(pin), pin.lanes.map((l) => l.id)], [STACK.slice().sort(), ['INIT-EL-01', 'INIT-EL-02']]);
  s.eq('but not the lane’s Tera stack milestone', pin.lanes.find((l) => l.id === 'INIT-EL-02').ms, []);
  s.eq('Tera stack ticked: it is', picksOn(['p:PRD-EL-1']).lanes.find((l) => l.id === 'INIT-EL-02').ms, ['MS-PEX-2']);
  change((D) => {
    delete D.portfolio.objectives.find((o) => o.id === 'OBJ-EL-2027Q1-01').modelId;
    D.portfolio.milestones = D.portfolio.milestones.filter((x) => x.id !== 'MS-PEX-2');
  });
});

s.step('the technical image follows the same ticks, at every detail', () => {
  s.eq('all work: Tera 25-30-R5 and Business Development', techObjs(picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD'], { aud: 'technical' })), R5.concat(BD2).sort());
  s.eq('Fuel Cell plus Tera stack', techObjs(picksOn(['d:DIV-FC', 'p:PRD-EL-1'], { aud: 'technical' })), FC5.concat(STACK).sort());
  const ob = picksOn(['d:DIV-FC', 'p:PRD-EL-1'], { aud: 'technical', technical: { level: 'objective' } });
  s.eq('at the Objectives detail too', techObjs(ob), FC5.concat(STACK).sort());
  s.ok(ob.keys.indexOf('initiative:INIT-BD-01') < 0 && ob.keys.indexOf('initiative:INIT-EL-02') >= 0, 'Business Development left out; Stack cost-down in, by its product');
  const ini = picksOn(['m:MDL-EL-1-1'], { aud: 'technical', technical: { level: 'initiative' } });
  s.eq('Initiatives: the one Tera 25-30-R5 initiative', ini.keys.filter((k) => /^initiative:/.test(k)), ['initiative:INIT-EL-01']);
  s.eq('nothing ticked: the Gantt’s rows', R({ aud: 'technical', picks: [] }).keys, R({ aud: 'technical' }).keys);
});

s.step('the ticks stand in for the Gantt’s Division and Product filters; its other filters still apply (X-1)', () => {
  const f0 = C.state.f;
  C.setState({ f: Object.assign({}, f0, { div: 'DIV-EL' }) }); s.render();
  s.eq('no ticks of its own: the Gantt’s filter', drawn(R()), STACK.slice().sort());
  s.eq('ticks of its own: Fuel Cell too, though the Gantt shows Electrolyzer', drawn(picksOn(['d:DIV-EL', 'd:DIV-FC'])), FC5.concat(STACK).sort());
  s.eq('nothing ticked: everything, filter or not', drawn(picksOn([])), ALL10.slice().sort());
  s.eq('the Gantt itself unchanged', C.state.f.div, 'DIV-EL');
  C.setState({ f: Object.assign({}, f0, { prod: 'PRD-EL-1' }) }); s.render();
  s.eq('a product filter on the Gantt, with ticks of its own: theirs', drawn(picksOn(['d:DIV-BD'])), BD2.slice().sort());
  C.setState({ f: Object.assign({}, f0, { q: '2026Q4' }) }); s.render();
  s.eq('the quarter filter still applies: Electrolyzer’s Q4 2026 objectives', drawn(picksOn(['d:DIV-EL'])), R5.slice().sort());
  C.setState({ f: Object.assign({}, f0, { unit: 'UNIT-TECHNI' }) }); s.render();
  s.eq('the Unit filter still applies: Business Development ticked counts for nothing outside it', drawn(picksOn(['d:DIV-BD'])), FC5.concat(STACK).sort());
  C.setState({ f: f0, pg_timeframe: true }); s.render();
  const q4 = picksOn(['d:DIV-EL']);
  s.eq('the Timeframe still applies', [q4.axis, drawn(q4)], [['Q4 2026'], R5.slice().sort()]);
  C.setState({ pg_timeframe: false }); s.render();
});

s.step('the words name the ticks: the line under the title, the technical line, the dialog', () => {
  const g = picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD']);
  s.ok(has(g, 'Tera 25-30-R5 and Business Development, as of October 13, 2026'), 'general');
  s.ok(has(picksOn(['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD'], { aud: 'technical' }), 'As of October 13, 2026. Tera 25-30-R5 and Business Development.'), 'technical');
  s.ok(has(picksOn(['d:DIV-FC', 'p:PRD-EL-1', 'p:PRD-EL-2', 'd:DIV-BD']), 'Fuel Cell, Tera stack, Tera system and 1 more, as of October 13, 2026'), 'past three names: and 1 more');
  s.ok(has(picksOn([]), 'As of October 13, 2026'), 'nothing ticked: the date alone');
  s.eq('the dialog’s scope', PEX.words(C, ctx(), opts({ picks: ['m:MDL-FC-1-1', 'd:DIV-BD'] })).scope, ['HP6-12 and Business Development']);
  s.eq('the file is named for the title, not the ticks', picksOn(['d:DIV-BD']).file, 'rd-roadmap-2026-10-13.png');
});

s.step('how many objectives each row holds in view: the other filters count, the Gantt’s Division filter doesn’t', () => {
  const want = { 'd:DIV-FC': 5, 'p:PRD-FC-1': 5, 'm:MDL-FC-1-1': 5, 'd:DIV-EL': 3, 'p:PRD-EL-1': 3, 'm:MDL-EL-1-1': 2, 'd:DIV-BD': 2 };
  s.eq('the sample', PEX.counts(C, ctx()), want);
  const f0 = C.state.f;
  C.setState({ f: Object.assign({}, f0, { div: 'DIV-EL' }) }); s.render();
  s.eq('the Gantt filtered to Electrolyzer: the same counts', PEX.counts(C, ctx()), want);
  C.setState({ f: Object.assign({}, f0, { q: '2026Q4' }) }); s.render();
  s.eq('a quarter filter: Q4 2026 only', PEX.counts(C, ctx()), { 'd:DIV-FC': 3, 'p:PRD-FC-1': 3, 'm:MDL-FC-1-1': 3, 'd:DIV-EL': 2, 'p:PRD-EL-1': 2, 'm:MDL-EL-1-1': 2, 'd:DIV-BD': 1 });
  C.setState({ f: f0 }); s.render();
  change((D) => { D.portfolio.objectives.find((o) => o.id === 'OBJ-BD-2027Q1-01').divisionId = 'DIV-FC'; });
  s.eq('the plan changes: the counts follow', [PEX.counts(C, ctx())['d:DIV-BD'], PEX.counts(C, ctx())['d:DIV-FC']], [1, 6]);
  change((D) => { D.portfolio.objectives.find((o) => o.id === 'OBJ-BD-2027Q1-01').divisionId = 'DIV-BD'; });
  s.eq('and back', PEX.counts(C, ctx()), want);
});

s.step('the ticks last the session: never kept in this browser, never read from it (X-3)', () => {
  useStore();
  PEX.keep(C, { aud: 'general', picks: ['d:DIV-EL'], sub: 'x' });
  s.eq('kept without them', JSON.parse(STORE.rd_gantt_export)['corey@celadyne.com'], { aud: 'general' });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { aud: 'technical', picks: ['d:DIV-EL'], picksAt: '|' } });
  s.eq('ticks found in the browser’s storage are ignored', [PEX.opts(C).aud, PEX.opts(C).picks], ['technical', null]);
  C.setState({ pex_o: { picks: ['d:DIV-EL', 'x:1', 5, 'd:', 'm:MDL-EL-1-1'], picksAt: '|' } });
  s.eq('this session’s, with bad entries dropped', PEX.opts(C).picks, ['d:DIV-EL', 'm:MDL-EL-1-1']);
  C.setState({ pex_o: { picks: 'd:DIV-EL', picksAt: '|' } });
  s.eq('not a list: follow the Gantt', PEX.opts(C).picks, null);
  PEX.setPicks(C, ['d:DIV-BD']);
  s.eq('ticked with the Gantt unfiltered', [PEX.opts(C).picks, C.state.pex_o.picksAt], [['d:DIV-BD'], '|']);
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) });
  s.eq('the Gantt’s Division filter changed: they give way to it', PEX.opts(C).picks, null);
  PEX.setPicks(C, []);
  s.eq('cleared against Electrolyzer: nothing ticked, for as long as the Gantt stays so', [PEX.opts(C).picks, C.state.pex_o.picksAt], [[], 'DIV-EL|']);
  C.setState({ f: Object.assign({}, C.state.f, { div: '', prod: 'PRD-EL-1' }) });
  s.eq('its Product filter changed: they give way again', PEX.opts(C).picks, null);
  C.setState({ f: Object.assign({}, C.state.f, { prod: '' }) });
  C.setState({ pex_o: null });
  useStore();
});

/* ---------------------------------------------------------------- sizes, colors */
s.step('sizes: a slide, Letter, A4 and the rows’ own height, with the PNG’s pixels and dpi and the PDF’s page', () => {
  const sl = R(), lt = R({ size: { general: 'letter' } }), a4 = R({ size: { general: 'a4' } }), fit = R({ size: { general: 'fit' } });
  s.eq('slide', [sl.w, sl.h, sl.outW, sl.outH, sl.dpi, sl.page], [1920, 1080, 3840, 2160, 288, '13.333in 7.5in']);
  s.eq('Letter, landscape', [lt.w, lt.h, lt.outW, lt.outH, lt.dpi, lt.page, lt.scale], [1920, Math.round(1920 * 8.5 / 11), 3300, 2550, 300, '11in 8.5in', 1]);
  s.eq('A4, landscape', [a4.w, a4.h, a4.outW, a4.outH, a4.dpi, a4.page, a4.scale], [1920, Math.round(1920 * 210 / 297), 3508, 2480, 300, '297mm 210mm', 1]);
  s.eq('the rows’ own height, twice the drawing at 192 dpi', [fit.w, fit.h, fit.outW, fit.outH, fit.dpi, fit.page], [1920, fit.natH, 3840, fit.natH * 2, 192, '10in ' + Math.round(fit.natH / 192 * 100) / 100 + 'in']);
  s.ok(3300 / 300 === 11 && 2550 / 300 === 8.5 && Math.abs(3840 / 288 - 13.333) < 0.001 && 2160 / 288 === 7.5 && Math.abs(3508 / 300 * 25.4 - 297) < 0.1 && Math.abs(2480 / 300 * 25.4 - 210) < 0.1, 'each PNG is its page at its dpi');
  const bottom = (o) => Math.max.apply(null, o.boxes.map((b) => b.y2));
  s.ok(bottom(lt) > bottom(sl) && bottom(lt) - bottom(sl) <= 48 * sl.lanes.length, 'a taller page gives the lanes more air, at most 48 each: ' + Math.round(bottom(lt) - bottom(sl)));
  s.ok(bottom(lt) <= lt.h - 96, 'and still ends above the legend');
  const legendY = (o) => texts(o.svg).find((x) => x.t === 'How to read it').y;
  s.ok(legendY(lt) > bottom(lt) && legendY(lt) - bottom(lt) < 120 && legendY(lt) < lt.h - 100, 'the legend follows the chart, not the foot of the page: ' + Math.round(legendY(lt)) + ' of ' + lt.h);
});

s.step('a slide that can’t hold it shrinks to fit, and says so; Fit the rows never shrinks', () => {
  const tsl = R({ aud: 'technical', size: { technical: 'slide' } });
  s.eq('technical on a slide', [tsl.w, tsl.h], [2400, 1350]);
  s.ok(tsl.scale < 0.97 && Math.abs(tsl.scale - 1350 / tsl.natH) < 1e-9, 'shrunk to the slide');
  s.eq('the note', tsl.notes, ['Shrunk to ' + Math.round(1350 / tsl.natH * 100) + '% to fit a slide. Fit the rows keeps the full size.']);
  s.ok(tsl.svg.indexOf('<g transform="translate(' + Math.round((2400 - 2400 * tsl.scale) / 2 * 10) / 10 + ' 0) scale(' + Math.round(tsl.scale * 10000) / 10000 + ')">') >= 0, 'the drawing scaled, centered');
  const tfit = R({ aud: 'technical' });
  s.eq('Fit the rows: full size', [tfit.scale, tfit.notes, tfit.h], [1, [], tfit.natH]);
  s.ok(tfit.outW * tfit.outH <= 16777216 && tfit.outW >= tfit.w && tfit.outH >= tfit.h, 'its PNG within 16.7 million pixels, never under the drawing: ' + tfit.outW + ' × ' + tfit.outH);
  const k = Math.sqrt(16777216 / (tfit.w * tfit.h));
  s.eq('as near twice as fits, the dpi with it', [tfit.outW, tfit.outH, tfit.dpi], [Math.floor(tfit.w * Math.min(2, k)), Math.floor(tfit.h * Math.min(2, k)), Math.round(96 * Math.min(2, k))]);
  s.eq('its page, the drawing at 192 to the inch', tfit.page, Math.round(2400 / 192 * 100) / 100 + 'in ' + Math.round(tfit.h / 192 * 100) / 100 + 'in');
});

s.step('black and white: status by pattern, icon and word, never by color', () => {
  const col = R(), bw = R({ colors: 'bw' });
  const hues = ['#12784A', '#C98A16', '#B4352A', '#2B57B5', '#D5E8DE', '#F6E9CF', '#F3DCD8'];
  s.eq('color: the status hues', hues.slice(0, 3).filter((h) => col.svg.indexOf(h) < 0), []);
  s.eq('black and white: none of them', hues.filter((h) => bw.svg.indexOf(h) >= 0), []);
  s.ok(bw.svg.indexOf('fill="url(#pxWarnBW)"') >= 0 && bw.svg.indexOf('fill="url(#pxBadBW)"') >= 0, 'at risk and off track as patterns');
  s.eq('the same words', T(bw).filter((t) => /^(On track|At risk|Off track|No score yet|Done)/.test(t)), T(col).filter((t) => /^(On track|At risk|Off track|No score yet|Done)/.test(t)));
  const tbw = R({ aud: 'technical', colors: 'bw' });
  s.eq('technical, black and white: none of them', hues.filter((h) => tbw.svg.indexOf(h) >= 0), []);
});

/* ---------------------------------------------------------------- the technical image */
s.step('technical: the Gantt’s rows at each detail, without what’s unticked', () => {
  const md = model();
  const key = {}; md.nodes.forEach((n) => { key[n.key] = n; });
  const ent = (o) => o.keys.map((k) => (key[k].synthetic ? 'group' : key[k].entity));
  const all = R({ aud: 'technical' });
  const want = [];
  (function walk(list) { list.forEach((n) => { if (n.entity === 'board') return; want.push(n.key); walk(n.kids || []); }); })(md.M.roots);
  s.eq('All work: every row the Gantt has, boards left out', all.keys, want);
  s.ok(['objective', 'milestone', 'stagegate', 'mstep'].every((e) => ent(all).indexOf(e) >= 0), 'objectives, milestones, stage-gates and key result steps');
  const bd = R({ aud: 'technical', technical: { boards: true } });
  s.ok(ent(bd).indexOf('board') >= 0 && ent(bd).indexOf('boardtile') < 0, 'Boards ticked: each board as its span, not its tiles');
  const ini = R({ aud: 'technical', technical: { level: 'initiative' } });
  s.ok(ent(ini).indexOf('initiative') >= 0 && ent(ini).indexOf('objective') < 0, 'Initiatives: no objective rows');
  const ob = R({ aud: 'technical', technical: { level: 'objective' } });
  const NOWORK = ['milestonekr', 'mstep', 'stagegate', 'stagegateset', 'board', 'boardtile'];
  s.ok(ent(ob).indexOf('objective') >= 0 && NOWORK.every((e) => ent(ob).indexOf(e) < 0), 'Objectives: no work under them');
  s.ok(ob.keys.length < all.keys.length && ini.keys.length < ob.keys.length, 'fewer rows at each level');
  const ng = R({ aud: 'technical', technical: { gates: false } });
  s.ok(ent(ng).indexOf('stagegate') < 0 && ent(ng).indexOf('stagegateset') < 0 && ng.legend.indexOf('Stage-gate passed') < 0, 'Stage-gates unticked: none, nor their legend');
  const nst = R({ aud: 'technical', technical: { steps: false } });
  s.ok(ent(nst).indexOf('mstep') < 0 && ent(nst).indexOf('milestonekr') < 0, 'Key result steps unticked: none');
  s.eq('the facts at the top right', has(all, ent(all).filter((e) => e === 'objective').length + ' objectives, ' + ent(all).filter((e) => e === 'milestone').length + ' milestones, ' + ent(all).filter((e) => e === 'stagegate').length + ' stage-gates'), true);
  s.eq('the quarters', all.axis, ['Q3 2026', 'Q4 2026', 'Q1 2027']);
  /* layered OKRs: an objective drawn under another, which then holds both work and an objective */
  change((D) => { D.portfolio.objectives.find((o) => o.id === 'OBJ-EL-2026Q4-02').parent = { objectiveId: 'OBJ-EL-2026Q4-01' }; });
  const md2 = model(), key2 = {};
  md2.nodes.forEach((n) => { key2[n.key] = n; });
  const lay = R({ aud: 'technical', technical: { level: 'objective' } });
  const layEnt = lay.keys.map((k) => (key2[k].synthetic ? 'group' : key2[k].entity));
  const under = md2.nodes.find((n) => n.entity === 'objective' && n.rec.id === 'OBJ-EL-2026Q4-02' && !n.ptr);
  s.ok(!!under && lay.keys.indexOf(under.key) >= 0, 'layered: the objective under another is a row');
  s.eq('layered: still no work under them', NOWORK.filter((e) => layEnt.indexOf(e) >= 0), []);
  change((D) => { delete D.portfolio.objectives.find((o) => o.id === 'OBJ-EL-2026Q4-02').parent; });
});

s.step('technical: its columns, slips (none for a milestone its KPIs reached), the legend and the exporter', () => {
  const out = R({ aud: 'technical' });
  const tt = texts(out.svg);
  s.eq('the column heads', ['Owner', 'Start', 'End', 'Slip', 'Score', 'Status'].filter((h) => !tt.some((x) => x.t === h)), []);
  const row = (name) => { const y = (tt.find((x) => x.t === name) || {}).y; return tt.filter((x) => x.y === y).map((x) => x.t).filter(Boolean); };
  s.eq('Pilot line ready for customer audit: due Dec 11, forecast Dec 18', row('Pilot line ready for customer audit').filter((t) => /^\+|, 20\d\d$/.test(t)), ['Dec 11, 2026', '+7 d']);
  s.eq('First 300 cm² MEA shipped: +14 d', row('First 300 cm² MEA shipped').filter((t) => /^\+/.test(t)), ['+14 d']);
  s.eq('Tera design freeze, reached by its KPIs: no slip, done', row('Tera design freeze').filter((t) => /^\+|On track|Done|%$/.test(t)), ['100%', 'On track']);
  const o = byId('objectives', 'OBJ-EL-2026Q4-01');
  s.eq('an objective’s row: owner, dates, score, status', row(o.statement).slice(1), [[].concat(o.owner || []).map((e) => F.name(e)).join(', '), 'Oct 1, 2026', 'Dec 18, 2026', String(Math.round(RD.rollupObjective(o.id, ctx().P, ctx().em))) + '%', 'At risk']);
  s.ok(has(out, 'From Celadyne Planning, exported Oct 13, 2026 by Corey Staller.'), 'the footer names who exported it');
  s.ok(has(R(), 'From Celadyne Planning, exported Oct 13, 2026.'), 'the general one doesn’t');
  const nc = R({ aud: 'technical', technical: { cols: false } });
  s.eq('Columns unticked: none', ['Owner', 'Start', 'End', 'Slip', 'Score', 'Status'].filter((h) => has(nc, h)), []);
  s.eq('the legend: what the marks mean', out.legend.slice(0, 5), ['On track', 'At risk', 'Off track', 'No score yet', 'Planned dates']);
  s.ok(out.legend.indexOf('Milestone: planned (dashed), then done or forecast') >= 0 && out.legend.indexOf('Stage-gate passed') >= 0, 'milestones and stage-gates explained');
});

/* ---------------------------------------------------------------- the words, the file */
s.step('the words: title, the line under it, file names, escaping, a well-formed SVG with its fonts', () => {
  const out = R();
  s.eq('the default title and file', [T(out)[0], out.file, out.stem], ['R&D roadmap', 'rd-roadmap-2026-10-13.png', 'rd-roadmap-2026-10-13']);
  s.ok(out.svg.indexOf('<title>R&amp;D roadmap</title>') >= 0 && out.svg.indexOf('aria-label="R&amp;D roadmap"') >= 0, 'escaped, and named for a screen reader');
  s.eq('the SVG is well formed', wellFormed(out.svg), '');
  s.eq('technical, too', wellFormed(R({ aud: 'technical', colors: 'bw', conf: true }).svg), '');
  s.ok(out.svg.indexOf('font-weight:400;src:url(data:font/woff2;base64,d09GMg') >= 0 && out.svg.indexOf('font-weight:600;src:url(data:font/woff2;base64,d09GMg') >= 0, 'both weights embedded, as woff2');
  const named = R({ general: { title: 'Q4 board update: H2 <stacks> & cells!' }, sub: 'For Thursday’s board' });
  s.eq('a title of their own', [T(named)[0], T(named)[1], named.file], ['Q4 board update: H2 <stacks> & cells!', 'For Thursday’s board', 'q4-board-update-h2-stacks-cells-2026-10-13.png']);
  s.eq('still well formed', wellFormed(named.svg), '');
  s.eq('a blank title: the default', R({ general: { title: '   ' } }).file, 'rd-roadmap-2026-10-13.png');
  s.eq('each file', ['png', 'svg', 'pdf'].map((f) => R({ fmt: f }).file), ['rd-roadmap-2026-10-13.png', 'rd-roadmap-2026-10-13.svg', 'rd-roadmap-2026-10-13.pdf']);
  s.eq('technical', R({ aud: 'technical' }).file, 'rd-plan-full-gantt-2026-10-13.png');
  const long = R({ general: { title: 'A title long enough to run under the counts at the top right of the slide, which it must not do' } });
  const tl = texts(long.svg)[0].t;
  s.ok(tl.endsWith('…') && tl.length < 60 && 'A title long enough to run under the counts'.startsWith(tl.slice(0, 20)), 'a long title is cut with an ellipsis before the counts: ' + tl);
  s.eq('the line under the title by default', T(out)[1], 'As of October 13, 2026');
  s.eq('the source line', T(out).filter((t) => /^From Celadyne/.test(t)), ['From Celadyne Planning, exported Oct 13, 2026.']);
});

/* ---------------------------------------------------------------- files */
function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let c, crc = 0xFFFFFFFF;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xFF; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function chunks(buf) {
  const out = [];
  for (let i = 8; i < buf.length;) {
    const len = buf.readUInt32BE(i), type = buf.slice(i + 4, i + 8).toString('latin1'), data = buf.slice(i + 8, i + 8 + len), crc = buf.readUInt32BE(i + 8 + len);
    out.push({ type: type, data: data, ok: crc === crc32(buf.slice(i + 4, i + 8 + len)) });
    i += 12 + len;
  }
  return out;
}
s.step('files: the PNG carries its dpi in a pHYs chunk, right after its header', () => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 200, 30, 30, 0, 30, 30, 200]))), chunk('IEND', Buffer.alloc(0))]);
  s.eq('the PNG made here', chunks(png).map((c) => c.type + (c.ok ? '' : '!')), ['IHDR', 'IDAT', 'IEND']);
  [[300, 11811], [288, 11339], [192, 7559], [177, 6969]].forEach((p) => {
    const outb = Buffer.from(PEX.withDpi(new Uint8Array(png), p[0]));
    const cs = chunks(outb);
    s.eq(p[0] + ' dpi: the chunks, each CRC good', cs.map((c) => c.type + (c.ok ? '' : '!')), ['IHDR', 'pHYs', 'IDAT', 'IEND']);
    const ph = cs[1].data;
    s.eq(p[0] + ' dpi: pixels per metre, both ways', [ph.length, ph.readUInt32BE(0), ph.readUInt32BE(4), ph[8]], [9, p[1], p[1], 1]);
    s.ok(Buffer.compare(cs[2].data, chunks(png)[1].data) === 0 && Buffer.compare(outb.slice(0, 33), png.slice(0, 33)) === 0 && outb.length === png.length + 21, p[0] + ' dpi: the image itself untouched');
  });
  const notPng = new Uint8Array([1, 2, 3, 4, 5]);
  s.ok(PEX.withDpi(notPng, 300) === notPng, 'anything that isn’t a PNG comes back as it was');
});

s.step('files: a PDF is a print page of its own, sized to the image’s page, that opens the print dialog', () => {
  const sl = R({ fmt: 'pdf' });
  const html = PEX.pdfHtml(sl);
  s.ok(html.indexOf('@page{size:13.333in 7.5in;margin:0}') >= 0, 'a 16:9 slide page, no margins');
  s.ok(html.indexOf('<title>rd-roadmap-2026-10-13</title>') >= 0, 'titled for the file it saves as');
  s.eq('one script, closed once, at the end', [html.split('</script>').length - 1, html.indexOf('</script>') > html.indexOf('window.print()')], [1, true]);
  s.ok(html.indexOf('<img src="data:image/svg+xml;charset=utf-8,') >= 0 && html.indexOf('alt="R&amp;D roadmap"') >= 0, 'the drawing itself, as an image with its name');
  s.ok(decodeURIComponent(html.split('<img src="data:image/svg+xml;charset=utf-8,')[1].split('"')[0].replace(/&amp;/g, '&')) === sl.svg, 'exactly the drawing');
  s.ok(PEX.pdfHtml(R({ fmt: 'pdf', size: { general: 'letter' } })).indexOf('@page{size:11in 8.5in;margin:0}') >= 0, 'Letter');
  s.ok(PEX.pdfHtml(R({ fmt: 'pdf', size: { general: 'a4' } })).indexOf('@page{size:297mm 210mm;margin:0}') >= 0, 'A4');
  const fit = R({ fmt: 'pdf', size: { general: 'fit' } });
  s.ok(PEX.pdfHtml(fit).indexOf('@page{size:' + fit.page + ';margin:0}') >= 0, 'Fit the rows: a page the image’s size, ' + fit.page);
  const evil = R({ fmt: 'pdf', general: { title: '</script><script>alert(1)</script>' } });
  const eh = PEX.pdfHtml(evil);
  s.eq('a title can’t end the script or start one', [eh.split('</script>').length - 1, eh.indexOf('<script>alert')], [1, -1]);
});

s.clean('export');
done();

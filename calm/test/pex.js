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
  out.boxes.forEach((b) => { if (b.x1 < 72 - 0.5 || b.x2 > out.layoutW - 31.5 || b.y2 > out.natH - 96) bad.push(b.kind + ' ' + b.id + ' outside the drawing: ' + [b.x1, b.x2, b.y2].map(Math.round).join(',')); });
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
  s.eq('general: milestones, status, late work, the As of line; owners and tentative goals left out', o.general, { ms: true, status: true, slip: true, owners: false, tent: 'out', today: true, title: 'R&D roadmap' });
  s.eq('technical: all work with gates, steps, columns, slip and tentative goals; boards left out', o.technical, { level: 'all', gates: true, steps: true, boards: false, cols: true, slip: true, tent: 'in', today: true, title: 'R&D plan, full Gantt' });
  s.eq('Custom’s shape to start: 2:3', o.ratio, { w: 2, h: 3 });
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
  /* Tentative: Leave out, Include or Only (December 11); a tick kept before then reads as Include */
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { general: { tent: true }, technical: { tent: false } } });
  s.eq('a tick kept before December 11: Include; unticked: Leave out', [PEX.opts(C).general.tent, PEX.opts(C).technical.tent], ['in', 'out']);
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { general: { tent: 'only' }, technical: { tent: 'maybe' } } });
  s.eq('Only kept; a choice that isn’t one: the default', [PEX.opts(C).general.tent, PEX.opts(C).technical.tent], ['only', 'in']);
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { general: { tent: 'in' }, technical: { tent: 'out' } } });
  s.eq('each audience its own', [PEX.opts(C).general.tent, PEX.opts(C).technical.tent], ['in', 'out']);
  /* Custom: a shape of 0.1 to 99 each way, else 2:3 */
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { size: { general: 'custom', technical: 'custom' }, ratio: { w: 21, h: '9' } } });
  s.eq('Custom and its shape kept, a number written as text read as one', [PEX.opts(C).size, PEX.opts(C).ratio], [{ general: 'custom', technical: 'custom' }, { w: 21, h: 9 }]);
  [[0, 3], [2, 0], [100, 3], [2, 99.5], ['x', 3], [null, 3], [0.05, 1], [2, -3]].forEach((r) => {
    STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { ratio: { w: r[0], h: r[1] } } });
    s.eq('a shape out of range (' + r[0] + ':' + r[1] + '): 2:3', PEX.opts(C).ratio, { w: 2, h: 3 });
  });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { ratio: { w: 0.1, h: 99 } } });
  s.eq('the ends of the range kept', PEX.opts(C).ratio, { w: 0.1, h: 99 });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { ratio: 'tall' } });
  s.eq('a shape that isn’t one: 2:3', PEX.opts(C).ratio, { w: 2, h: 3 });
  /* Scale: Fill or Fit, Fill by default (December 14) */
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { size: { general: 'letter' } } });
  s.eq('choices kept before Scale existed: Fill', PEX.opts(C).scale, 'fill');
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { scale: 'fit' } });
  s.eq('Fit kept', PEX.opts(C).scale, 'fit');
  ['stretch', '100%', '', null, true, 0].forEach((v) => { STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { scale: v } }); s.eq('a scale that isn’t one (' + JSON.stringify(v) + '): Fill', PEX.opts(C).scale, 'fill'); });
  PEX.keep(C, { ratio: { w: 16, h: 10 } });
  s.eq('kept with the other choices', [JSON.parse(STORE.rd_gantt_export)['corey@celadyne.com'].ratio, PEX.opts(C).ratio], [{ w: 16, h: 10 }, { w: 16, h: 10 }]);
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
  const ow = R({ general: { owners: true }, scale: 'fit' });
  const owT = T(ow);
  const want = ctx().P.objectives.map((o) => (Array.isArray(o.owner) ? o.owner : o.owner ? [o.owner] : []).map((e) => F.name(e)).join(', ')).filter(Boolean);
  s.ok(want.length > 0, 'the sample names owners');
  s.eq('owners, on their own line', want.filter((w) => owT.indexOf(w) < 0), []);
  s.ok(T(R()).every((t) => want.indexOf(t) < 0), 'not unless ticked');
  s.ok(ow.scale < 0.97 && Math.abs(ow.scale - 1080 / ow.natH) < 1e-9, 'owners make it taller than a slide: shrunk to fit');
  s.eq('and it says so', ow.notes, ['Shrunk to ' + Math.round(1080 / ow.natH * 100) + '% to fit a slide. Fit the rows keeps the full size.']);
  const owF = R({ general: { owners: true } });
  s.ok(owF.layoutW > 1920 && Math.abs(owF.scale - 1920 / owF.layoutW) < 1e-9 && owF.scale > ow.scale, 'Fill, the default: laid out ' + owF.layoutW + ' wide and drawn across the slide, text at ' + Math.round(owF.scale * 100) + '%, more than Fit’s ' + Math.round(ow.scale * 100) + '%');
  s.eq('owners there too', want.filter((w) => T(owF).indexOf(w) < 0), []);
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

s.step('tentative goals: left out of a general image unless included, hatched on a technical one', () => {
  change((D) => { D.portfolio.commitState = [{ id: 'CMT-INIT-FC-01-1', kind: 'initiative', itemId: 'INIT-FC-01', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'budget', decideBy: TODAY + 63, decides: 'Board approves the coating line capex', note: 'Capex approval moved to the December board' }]; });
  s.eq('the engine has it tentative', PTG.status(ctx().P, 'initiative', 'INIT-FC-01'), 'tentative');
  const out = R();
  s.ok(out.lanes.every((l) => l.id !== 'INIT-FC-01'), 'left out');
  s.eq('and said so', out.notes.filter((n) => /left out/.test(n)), ['1 tentative goal left out. Choose Include, under Tentative, to show them hatched.']);
  s.eq('counted without it', out.counts, { ok: 0, warn: 1, bad: 5, none: 1, done: 0, tent: 0 });
  const tin = R({ general: { tent: 'in' } });
  const lane = tin.lanes.find((l) => l.id === 'INIT-FC-01');
  s.ok(!!lane && tin.notes.length === 0, 'Include: its lane, no note');
  s.eq('true, as a caller may still pass: Include; false: Leave out', [R({ general: { tent: true } }).svg === tin.svg, R({ general: { tent: false } }).svg === out.svg], [true, true]);
  const openObjs = ctx().P.objectives.filter((o) => o.initiativeId === 'INIT-FC-01' && !model().objs.find((n) => n.rec.id === o.id).g.ended);
  s.eq('its open objectives drawn tentative', tin.counts.tent, openObjs.length);
  s.eq('their words: tentative, and when it’s decided', openObjs.map((o) => tin.boxes.find((b) => b.kind === 'text' && b.id === o.id).line2), openObjs.map(() => 'Tentative, decide by ' + F.day(TODAY + 63)));
  s.ok(tin.svg.indexOf('fill="url(#pxTent)"') >= 0 && tin.legend.indexOf('Tentative: not committed yet') >= 0, 'hatched, with its legend');
  noOverlaps('with tentative goals', tin);
  const tech = R({ aud: 'technical' });
  s.ok(tech.keys.indexOf('initiative:INIT-FC-01') >= 0 && tech.legend.indexOf('Tentative') >= 0, 'technical: shown by default, with its legend');
  const tt = texts(tech.svg), ty = tt.find((x) => x.t === byId('initiatives', 'INIT-FC-01').name).y;
  s.ok(tt.some((x) => x.y === ty && x.t === 'Tentative'), 'its status column says Tentative');
  const tno = R({ aud: 'technical', technical: { tent: 'out' } });
  s.ok(tno.keys.every((k) => k.indexOf('INIT-FC-01') < 0 && k.indexOf('OBJ-FC-2026Q4-01') < 0), 'technical, Leave out: it and its work left out');
  s.eq('technical: true, as a caller may still pass, is Include; false is Leave out', [R({ aud: 'technical', technical: { tent: true } }).svg === tech.svg, R({ aud: 'technical', technical: { tent: false } }).svg === tno.svg], [true, true]);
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
/* Tentative: Only (December 11, T-1 A). Three tentative goals, one of each kind: an initiative (its objective tentative
   with it), an objective under a committed initiative, a milestone under a committed initiative. */
const TENT3 = () => [
  { id: 'CMT-INIT-EL-02-1', kind: 'initiative', itemId: 'INIT-EL-02', status: 'tentative', act: 'made', day: TODAY - 20, by: 'corey@celadyne.com', basis: 'grant', decideBy: TODAY + 60, decides: 'DOE award notice' },
  { id: 'CMT-OBJ-BD-2027Q1-01-1', kind: 'objective', itemId: 'OBJ-BD-2027Q1-01', status: 'tentative', act: 'made', day: TODAY - 10, by: 'corey@celadyne.com', basis: 'customer', decideBy: TODAY + 45, decides: 'Utility RFP outcome' },
  { id: 'CMT-MS-FC-01-02-1', kind: 'milestone', itemId: 'MS-FC-01-02', status: 'tentative', act: 'made', day: TODAY - 5, by: 'corey@celadyne.com', basis: 'capacity', decideBy: TODAY + 30, decides: 'Line 2 capacity plan' }];
const rowY = (out, name) => texts(out.svg).find((x) => x.t === name).y;
const onRow = (out, name) => { const y = rowY(out, name); return texts(out.svg).filter((x) => x.y === y).map((x) => x.t); };
const barStroke = (out, name) => {
  const y = rowY(out, name) - 13;
  const m = [...out.svg.matchAll(/<path d="M([-\d.]+) ([-\d.]+)H[^"]*"([^>]*)>/g)].find((x) => Math.abs(+x[2] - y) < 0.6 && /stroke="/.test(x[3]));
  return m ? /stroke="([^"]+)"/.exec(m[3])[1] : null;
};

s.step('tentative goals only, general: each in its initiative’s lane, a committed initiative only the lane that holds them', () => {
  change((D) => { D.portfolio.commitState = TENT3(); });
  const out = R({ general: { tent: 'only' } });
  s.eq('three lanes, in division order', out.lanes.map((l) => l.id), ['INIT-FC-01', 'INIT-EL-02', 'INIT-BD-01']);
  s.eq('the tentative objectives, and no committed one', drawn(out), ['OBJ-BD-2027Q1-01', 'OBJ-EL-2027Q1-01']);
  s.eq('the tentative milestone, and no committed one', msDrawn(out), ['MS-FC-01-02']);
  s.eq('Roll-to-roll membrane scale-up: only the lane for its tentative milestone', [out.lanes[0].objs, out.lanes[0].ms], [[], ['MS-FC-01-02']]);
  s.eq('counted: two tentative', out.counts, { ok: 0, warn: 0, bad: 0, none: 0, done: 0, tent: 2 });
  s.eq('their words: tentative, and when it’s decided', ['OBJ-EL-2027Q1-01', 'OBJ-BD-2027Q1-01'].map((id) => out.boxes.find((b) => b.kind === 'text' && b.id === id).line2), ['Tentative, decide by ' + F.day(TODAY + 60), 'Tentative, decide by ' + F.day(TODAY + 45)]);
  s.eq('the key: no status to explain, so no On track', out.legend, ['Tentative: not committed yet', 'As of ' + F.day(TODAY)]);
  s.eq('the line under the title says so; nothing left out to note', [texts(out.svg)[1].t, out.notes.filter((n) => /left out/.test(n))], ['Tentative goals only, as of October 13, 2026', []]);
  s.ok(out.svg.indexOf('fill="url(#pxTent)"') >= 0, 'hatched');
  noOverlaps('tentative goals only', out);
  const inc = R({ general: { tent: 'in' } });
  s.ok(inc.lanes.length === 5 && drawn(inc).length === 10 && inc.legend.indexOf('On track') === 0, 'Include: the whole plan, tentative goals hatched, On track explained though none is');
  const lo = R();
  s.eq('Leave out: all three left out, and said so', [drawn(lo).indexOf('OBJ-BD-2027Q1-01'), msDrawn(lo).indexOf('MS-FC-01-02'), lo.lanes.some((l) => l.id === 'INIT-EL-02'), lo.notes.filter((n) => /left out/.test(n))], [-1, -1, false, ['3 tentative goals left out. Choose Include, under Tentative, to show them hatched.']]);
  /* a paused milestone stays hidden unless the Gantt shows paused ones; a dropped goal is never tentative */
  change((D) => { C.state.pg_showPaused = true; });
  s.eq('paused shown on the Gantt: Stack cost-down’s paused milestone, tentative with it', R({ general: { tent: 'only' } }).lanes.find((l) => l.id === 'INIT-EL-02').ms, ['MS-EL-02-01']);
  change((D) => { C.state.pg_showPaused = false; C.state.pg_showDropped = true; D.portfolio.commitState = TENT3().concat([{ id: 'CMT-OBJ-FC-2026Q4-02-1', kind: 'objective', itemId: 'OBJ-FC-2026Q4-02', status: 'dropped', act: 'dropped', day: TODAY, by: 'corey@celadyne.com', note: 'Folded into the AST work' }]); });
  s.ok(drawn(R({ general: { tent: 'in' } })).indexOf('OBJ-FC-2026Q4-02') >= 0, 'dropped, shown on the Gantt: Include draws it');
  s.ok(drawn(R({ general: { tent: 'only' } })).indexOf('OBJ-FC-2026Q4-02') < 0, 'Only never does');
  change((D) => { C.state.pg_showDropped = false; D.portfolio.commitState = TENT3(); D.portfolio.initiatives.push({ id: 'INIT-PEX-SOLO', divisionId: 'DIV-FC', name: 'Coating line study', plannedStart: TODAY, plannedEnd: TODAY + 60, order: 99 }); });
  s.ok(R({ general: { tent: 'in' } }).lanes.some((l) => l.id === 'INIT-PEX-SOLO' && !l.objs.length && !l.ms.length), 'an initiative with no objectives: Include draws its lane, alone');
  s.ok(!R({ general: { tent: 'only' } }).lanes.some((l) => l.id === 'INIT-PEX-SOLO'), 'Only doesn’t: it’s committed');
  change((D) => { D.portfolio.commitState = TENT3().concat([{ id: 'CMT-INIT-PEX-SOLO-1', kind: 'initiative', itemId: 'INIT-PEX-SOLO', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'budget' }]); });
  s.ok(R({ general: { tent: 'only' } }).lanes.some((l) => l.id === 'INIT-PEX-SOLO' && !l.objs.length && !l.ms.length), 'made tentative: Only draws it, alone');
  change((D) => { D.portfolio.commitState = TENT3(); D.portfolio.initiatives = D.portfolio.initiatives.filter((i) => i.id !== 'INIT-PEX-SOLO'); });
  /* the Gantt's filters and the ticks still apply */
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) }); s.render();
  s.eq('the Gantt on Electrolyzer: Stack cost-down alone', R({ general: { tent: 'only' } }).lanes.map((l) => l.id), ['INIT-EL-02']);
  C.setState({ f: Object.assign({}, C.state.f, { div: '' }) }); s.render();
  s.eq('Fuel Cell ticked: the milestone’s lane alone', picksOn(['d:DIV-FC'], { general: { tent: 'only' } }).lanes.map((l) => [l.id, l.objs.length, l.ms]), [['INIT-FC-01', 0, ['MS-FC-01-02']]]);
  const none = picksOn(['m:MDL-EL-1-1'], { general: { tent: 'only' } });
  s.ok(none.empty, 'Tera 25-30-R5 ticked: nothing tentative, nothing to draw');
  change((D) => { D.portfolio.commitState = []; });
  s.ok(R({ general: { tent: 'only' } }).empty, 'no tentative goals: nothing to draw');
});

s.step('tentative goals only, technical: their rows and everything under them; the rows above them plain', () => {
  change((D) => { D.portfolio.commitState = TENT3().concat([{ id: 'CMT-OBJ-EL-2026Q4-01-1', kind: 'objective', itemId: 'OBJ-EL-2026Q4-01', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'other' }]); });
  const full = R({ aud: 'technical' }), out = R({ aud: 'technical', technical: { tent: 'only' } });
  /* the work under Lock Tera 25-30-R5 components, as the full image draws it */
  const i0 = full.keys.indexOf('objective:OBJ-EL-2026Q4-01'), i1 = full.keys.findIndex((k, i) => i > i0 && /^(objective|initiative|division|grp|milestone):/.test(k) && !/^milestone:.*KR/.test(k));
  const under = full.keys.slice(i0 + 1, i1);
  s.ok(under.length >= 6, 'the full image draws its gates and key result steps under it: ' + under.length);
  s.eq('the rows: units, divisions and initiatives above the tentative goals; the goals; all that’s under them', out.keys,
    ['grp:unit:UNIT-TECHNI', 'division:DIV-FC', 'initiative:INIT-FC-01', 'milestone:MS-FC-01-02', 'division:DIV-EL', 'initiative:INIT-EL-01', 'objective:OBJ-EL-2026Q4-01'].concat(under,
      ['initiative:INIT-EL-02', 'objective:OBJ-EL-2027Q1-01', 'grp:unit:UNIT-BUSINE', 'division:DIV-BD', 'initiative:INIT-BD-01', 'objective:OBJ-BD-2027Q1-01']));
  const fcName = byId('divisions', 'DIV-FC').name, r2r = byId('initiatives', 'INIT-FC-01').name, tera = byId('initiatives', 'INIT-EL-01').name;
  const said = (o, n) => onRow(o, n).filter(Boolean);
  s.eq('the rows above them: names and dates only', [said(out, fcName), said(out, r2r)], [[fcName, 'Jul 1, 2026', 'Mar 31, 2027'], [r2r, 'Jul 1, 2026', 'Mar 31, 2027']]);
  s.eq('where the full image gives them a score and a status', [said(full, fcName), said(full, r2r)], [[fcName, 'Jul 1, 2026', 'Mar 31, 2027', '62%', 'Off track'], [r2r, 'Jul 1, 2026', 'Mar 31, 2027', '89%', 'On track']]);
  s.eq('their bars plain grey, where the full image colours them', [barStroke(out, r2r), barStroke(out, tera), barStroke(full, r2r) === barStroke(out, r2r)], [barStroke(full, byId('objectives', 'OBJ-FC-2027Q1-01').statement), barStroke(full, byId('objectives', 'OBJ-FC-2027Q1-01').statement), false]);
  /* a late task under Fuel Cell: Roll-to-roll slips in the full image, a row above a tentative goal in this one */
  change((D) => { D.docs['EXEC-DIV-FC'].tasks.push({ id: 'TSK-PEX-SOAK', objectiveId: 'OBJ-FC-2027Q1-01', name: 'Long soak test', plannedStart: TODAY - 200, plannedEnd: TODAY + 250, percentComplete: 2, actualStart: TODAY - 200, actualEnd: null }); });
  const slipOf = model().nodes.find((n) => n.key === 'initiative:INIT-FC-01').g.slip;
  const slipBars = (o, name) => { const y = rowY(o, name) - 13; return [...o.svg.matchAll(/<path d="M([-\d.]+) ([-\d.]+)H[^"]*"([^>]*)>/g)].filter((x) => Math.abs(+x[2] - y) < 0.6 && / opacity=".85"/.test(x[3])).length; };
  const full2 = R({ aud: 'technical' }), out2 = R({ aud: 'technical', technical: { tent: 'only' } });
  s.ok(slipOf > 0 && onRow(full2, r2r).indexOf('+' + slipOf + ' d') >= 0 && slipBars(full2, r2r) === 1, 'the full image: Roll-to-roll ' + slipOf + ' days late, with its slip bar');
  s.eq('this one: no slip on it, in words or a bar', [onRow(out2, r2r).filter((t) => /^\+\d+ d$/.test(t)), slipBars(out2, r2r), barStroke(out2, r2r)], [[], 0, barStroke(out, r2r)]);
  change((D) => { D.docs['EXEC-DIV-FC'].tasks = D.docs['EXEC-DIV-FC'].tasks.filter((t) => t.id !== 'TSK-PEX-SOAK'); });
  s.eq('the goals themselves: Tentative', ['First 300 cm² MEA shipped', byId('initiatives', 'INIT-EL-02').name, byId('objectives', 'OBJ-BD-2027Q1-01').statement].map((n) => onRow(out, n).indexOf('Tentative') >= 0), [true, true, true]);
  s.eq('the key: no status words, as nothing shows a status but Tentative', out.legend.filter((t) => ['On track', 'At risk', 'Off track', 'No score yet'].indexOf(t) >= 0), []);
  s.eq('where the full image explains all four', full.legend.filter((t) => ['On track', 'At risk', 'Off track', 'No score yet'].indexOf(t) >= 0), ['On track', 'At risk', 'Off track', 'No score yet']);
  s.ok(out.legend.indexOf('Tentative') >= 0 && out.legend.indexOf('Stage-gate passed') >= 0, 'with Tentative and the stage-gates under it');
  s.eq('the line under the title says so', texts(out.svg)[1].t, 'As of October 13, 2026. Tentative goals only.');
  s.eq('counted: the objectives and milestone in view', texts(out.svg)[2].t.split(',')[0], '3 objectives');
  change((D) => { D.portfolio.commitState = []; });
  s.ok(R({ aud: 'technical', technical: { tent: 'only' } }).empty, 'no tentative goals: nothing to draw');
});

s.step('sizes: a slide, Letter, A4 and the rows’ own height, with the PNG’s pixels and dpi and the PDF’s page', () => {
  const sl = R({ scale: 'fit' }), lt = R({ size: { general: 'letter' }, scale: 'fit' }), a4 = R({ size: { general: 'a4' }, scale: 'fit' }), fit = R({ size: { general: 'fit' } });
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
  [['slide', sl], ['letter', lt], ['a4', a4]].forEach((p) => { const f = R({ size: { general: p[0] } }); s.eq(p[0] + ', Fill: the same page, pixels, dpi and PDF page', [f.w, f.h, f.outW, f.outH, f.dpi, f.page], [p[1].w, p[1].h, p[1].outW, p[1].outH, p[1].dpi, p[1].page]); });
});

s.step('a slide that can’t hold it shrinks to fit, and says so; Fit the rows never shrinks', () => {
  const tsl = R({ aud: 'technical', size: { technical: 'slide' }, scale: 'fit' });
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

/* Custom (December 11, R-1 A): any width : height from 4:1 to 1:2. The drawing keeps a slide's area, so its text is
   the slide's; the chart is laid out for the shape, never stretched. */
const shape = (w, h, aud, scale) => R(aud === 'technical' ? { aud: 'technical', size: { technical: 'custom' }, ratio: { w: w, h: h }, scale: scale || 'fit' } : { size: { general: 'custom' }, ratio: { w: w, h: h }, scale: scale || 'fit' });
const fontSizes = (o) => [...new Set(texts(o.svg).map((x) => (/font-size="([\d.]+)"/.exec(x.a) || [])[1]))].sort();
const qLabelX = (o) => texts(o.svg).find((x) => /^Q\d \d{4}$/.test(x.t)).x;
/* the key's lines: the distinct heights of its words, from its first word down */
const keyLines = (o, first) => { const y0 = texts(o.svg).filter((x) => x.t === first).map((x) => x.y).pop(); return [...new Set(texts(o.svg).filter((x) => x.y >= y0 && o.legend.indexOf(x.t) >= 0).map((x) => x.y))].length; };

s.step('custom: the shape keeps a slide’s area, so its text keeps a slide’s size; past 4:1 or 1:2 it’s drawn at the limit', () => {
  const g23 = shape(2, 3);
  s.eq('2:3: 1176 × 1764, its PNG twice that at a slide’s 288 dpi, its page that at 288 to the inch', [g23.w, g23.h, g23.outW, g23.outH, g23.dpi, g23.page], [1176, 1764, 2352, 3528, 288, '8.17in 12.25in']);
  s.ok(Math.abs(g23.w * g23.h / (1920 * 1080) - 1) < 0.001, 'a slide’s area: ' + g23.w + ' × ' + g23.h);
  s.eq('the frame it was drawn for', [g23.frame.custom, g23.frame.name, g23.frame.clamped, g23.frame.pageWord, g23.frame.note], [true, '2:3', false, '2:3, portrait', 'a custom 2:3 shape']);
  s.eq('16:9 is the slide, drawing for drawing', [shape(16, 9).svg === R({ scale: 'fit' }).svg, shape(16, 9, null, 'fill').svg === R().svg], [true, true]);
  s.eq('a wide 21:9, a square, a landscape 3:2', [shape(21, 9).w, shape(21, 9).h, shape(1, 1).w, shape(1, 1).h, shape(3, 2).w, shape(3, 2).h], [2200, 943, 1440, 1440, 1764, 1176]);
  s.eq('their words', [shape(21, 9).frame.pageWord, shape(1, 1).frame.pageWord, shape(1.5, 1).frame.name], ['21:9, landscape', '1:1, square', '1.5:1']);
  const g81 = shape(8, 1), g41 = shape(4, 1), g15 = shape(1, 5), g12 = shape(1, 2);
  s.eq('4:1 and past it: 2880 × 720, called 4:1', [g41.w, g41.h, g81.w, g81.h, g81.frame.name, g81.frame.clamped, g41.frame.clamped], [2880, 720, 2880, 720, '4:1', true, false]);
  s.eq('1:2 and past it: 1080 × 2160 (1080 wide at least), called 1:2', [g12.w, g12.h, g15.w, g15.h, g15.frame.name, g15.frame.clamped, g12.frame.clamped], [1080, 2160, 1080, 2160, '1:2', true, false]);
  [g23, shape(21, 9), shape(1, 1), g81, g15].forEach((o) => s.eq('the slide’s type at ' + o.frame.name, fontSizes(o), fontSizes(R())));
  s.ok([g23, shape(21, 9), shape(1, 1), g81, g15].every((o) => o.svg.indexOf('<svg xmlns="http://www.w3.org/2000/svg" width="' + o.w + '" height="' + o.h + '" viewBox="0 0 ' + o.w + ' ' + o.h + '"') === 0), 'drawn to its own shape: its size and viewBox agree, nothing to stretch it');
  s.ok([g23, shape(21, 9), g81, g15].every((o) => !/scale\([-\d.]+[ ,]+[-\d.]+\)/.test(o.svg)), 'never scaled one way more than the other');
});

s.step('custom: the chart laid out for the shape: narrower columns, words wrapped to the room, counts and key on more lines', () => {
  const g23 = shape(2, 3), g12 = shape(1, 2), g11 = shape(1, 1), g219 = shape(21, 9);
  s.eq('the label column: 360 on a slide or wider, 19% of the width between, 240 at least', [qLabelX(R()), qLabelX(g219), qLabelX(g11), qLabelX(g23), qLabelX(g12)], [472, 472, 72 + 274 + 30 + 10, 352, 352]);
  [[2, 3], [1, 1], [4, 3], [3, 2], [21, 9], [9, 16], [1, 2], [4, 1], [8, 1], [1, 5]].forEach((r) => noOverlaps(r[0] + ':' + r[1], shape(r[0], r[1])));
  noOverlaps('2:3 with owners', R({ size: { general: 'custom' }, general: { owners: true } }));
  noOverlaps('1:2 in black and white', R({ size: { general: 'custom' }, ratio: { w: 1, h: 2 }, colors: 'bw' }));
  noOverlaps('1:2 without status words', R({ size: { general: 'custom' }, ratio: { w: 1, h: 2 }, general: { status: false } }));
  /* words beside a bar: 380 wide on a slide; in a narrow shape, the room beside it (160 at least) */
  const beside = (o) => o.boxes.filter((b) => b.kind === 'text' && !b.inside);
  s.ok(beside(R()).length === 0 && beside(g12).length > 0, 'at 1:2 some words go beside their bars: ' + beside(g12).map((b) => b.id).join(', '));
  s.ok(beside(g12).every((b) => b.wrapW >= 160 && b.wrapW <= 380 && b.x2 <= g12.w - 32) && beside(g12).some((b) => b.wrapW < 380), 'each wrapped to the room beside its bar (380 at most, 160 at least), inside the drawing: ' + beside(g12).map((b) => Math.round(b.wrapW)).join(', '));
  change((D) => { D.docs['EXEC-DIV-FC'].tasks.push({ id: 'TSK-PEX-SOAK', objectiveId: 'OBJ-FC-2027Q1-01', name: 'Long soak test', plannedStart: TODAY - 200, plannedEnd: TODAY + 250, percentComplete: 2, actualStart: TODAY - 200, actualEnd: null }); });
  const longer = R({ scale: 'fit' });
  s.ok(beside(longer).length >= 5 && beside(longer).every((b) => b.wrapW === 380), 'on a slide, a timeline a year long: words beside their bars, 380 wide as before (' + beside(longer).length + ')');
  noOverlaps('a year long, on a slide', longer);
  noOverlaps('a year long, on a slide, filled', R());
  noOverlaps('a year long, at 1:2', shape(1, 2));
  change((D) => { D.docs['EXEC-DIV-FC'].tasks = D.docs['EXEC-DIV-FC'].tasks.filter((t) => t.id !== 'TSK-PEX-SOAK'); });
  /* the counts: beside the title while they fit, under it when not */
  const t23 = texts(g23.svg), t12 = texts(g12.svg);
  s.ok(t23.some((x) => x.t === '10 objectives on this roadmap') && !t23.some((x) => x.t === '10 objectives:'), '2:3: the counts beside the title');
  s.ok(t12.some((x) => x.t === '10 objectives:') && !t12.some((x) => x.t === '10 objectives on this roadmap'), '1:2: under it, led by how many');
  const yOf = (tt, t) => tt.find((x) => x.t === t).y;
  s.ok(yOf(t12, '10 objectives:') > yOf(t12, 'As of October 13, 2026') && yOf(t12, '5 off track') === yOf(t12, '10 objectives:'), 'on a line of their own under the line under the title');
  s.eq('the chart moves down by that line', yOf(t12, 'Q3 2026') - yOf(t23, 'Q3 2026'), 40);
  s.ok(yOf(t12, '10 objectives:') < yOf(t12, 'Q3 2026') - 60, 'above the quarters');
  const longT = 'Membranes and stacks, the year ahead';
  s.eq('with the counts under it, the title has the whole width', texts(R({ size: { general: 'custom' }, ratio: { w: 1, h: 2 }, general: { title: longT } }).svg)[0].t, longT);
  s.eq('beside them, it’s cut to the room left', texts(R({ size: { general: 'custom' }, general: { title: longT }, scale: 'fit' }).svg)[0].t.slice(-1), '…');
  /* the key: one line on a slide; more where it doesn't fit, each item whole */
  s.eq('the key’s lines', [keyLines(R(), 'How to read it'), keyLines(g23, 'How to read it'), keyLines(g12, 'How to read it')], [1, 2, 2]);
  s.ok(g12.svg.indexOf('>How to read it<') >= 0 && texts(g12.svg).filter((x) => g12.legend.indexOf(x.t) >= 0 && x.y >= yOf(t12, 'How to read it')).every((x) => x.x >= 72 + 100 && x.x < g12.w - 72), 'its words start inside the drawing, after its heading');
  const clearOfFoot = (label, o, lines) => {
    const tt = texts(o.svg), ky = tt.find((t) => t.t === 'How to read it').y;
    const ys = [...new Set(tt.filter((t) => t.y >= ky && o.legend.indexOf(t.t) >= 0).map((t) => t.y))], last = Math.max.apply(null, ys);
    const bot = Math.max.apply(null, o.boxes.map((b) => b.y2)), foot = o.h / o.scale - 54;
    s.ok(ky - bot >= 40 && last + 4 < foot && (lines == null || ys.length === lines), label + ': the key under the chart, clear of the foot (' + Math.round(ky - bot) + ', ' + Math.round(foot - last) + ', ' + ys.length + ' lines)');
  };
  [[2, 3], [1, 1], [4, 3], [9, 16], [1, 2], [4, 1], [21, 9]].forEach((r) => [{}, { general: { owners: true } }].forEach((x) => clearOfFoot(r[0] + ':' + r[1] + (x.general ? ' with owners' : ''), R(Object.assign({ size: { general: 'custom' }, ratio: { w: r[0], h: r[1] } }, x)))));
  /* a year-long plan with a tentative goal included: too tall for 4:3 or 3:2, its key on two lines */
  change((D) => { D.docs['EXEC-DIV-FC'].tasks.push({ id: 'TSK-PEX-SOAK', objectiveId: 'OBJ-FC-2027Q1-01', name: 'Long soak test', plannedStart: TODAY - 200, plannedEnd: TODAY + 250, percentComplete: 2, actualStart: TODAY - 200, actualEnd: null }); D.portfolio.commitState = [{ id: 'CMT-INIT-EL-02-1', kind: 'initiative', itemId: 'INIT-EL-02', status: 'tentative', act: 'made', day: TODAY, by: 'corey@celadyne.com', basis: 'grant', decideBy: TODAY + 60 }]; });
  [[4, 3], [3, 2], [1, 1]].forEach((r) => {
    const o = R({ size: { general: 'custom' }, ratio: { w: r[0], h: r[1] }, general: { owners: true, tent: 'in' }, scale: 'fit' });
    s.ok(o.scale < 0.97, r[0] + ':' + r[1] + ' shrinks: ' + o.scale.toFixed(3));
    clearOfFoot(r[0] + ':' + r[1] + ', a year long, shrunk', o, 2);
  });
  change((D) => { D.docs['EXEC-DIV-FC'].tasks = D.docs['EXEC-DIV-FC'].tasks.filter((t) => t.id !== 'TSK-PEX-SOAK'); D.portfolio.commitState = []; });
  /* room to spare: white above the foot; too little: shrunk evenly, and said */
  const bottom = (o) => Math.max.apply(null, o.boxes.map((b) => b.y2));
  s.eq('1:2: nothing shrunk, nothing said', [g12.scale, g12.notes], [1, []]);
  s.ok(yOf(t12, 'How to read it') - bottom(g12) < 120 && yOf(t12, 'How to read it') < g12.h - 300, 'the key under the chart, the spare room above the foot: ' + Math.round(yOf(t12, 'How to read it')) + ' of ' + g12.h);
  s.ok(bottom(g12) - bottom(shape(9, 16)) <= 48 * g12.lanes.length && bottom(g12) >= bottom(shape(9, 16)), 'lanes get more air, 48 each at most');
  s.ok(g219.scale < 0.97 && Math.abs(g219.scale - 943 / g219.natH) < 1e-9, '21:9 shrunk to its height: ' + g219.scale.toFixed(3));
  s.eq('and said so', g219.notes, ['Shrunk to ' + Math.round(g219.scale * 100) + '% to fit a custom 21:9 shape. Fit the rows keeps the full size.']);
  s.ok(g219.svg.indexOf('<g transform="translate(' + Math.round((2200 - 2200 * g219.scale) / 2 * 10) / 10 + ' 0) scale(' + Math.round(g219.scale * 10000) / 10000 + ')">') >= 0, 'evenly, centered');
});

s.step('custom: milestones take up to four lines above their bars, so labels never touch', () => {
  const MS = byId('milestones', 'MS-BD-01-01');
  change((D) => { ['A', 'B', 'C'].forEach((k) => D.portfolio.milestones.push({ id: 'MS-PEX-T' + k, initiativeId: 'INIT-BD-01', name: 'Site ' + k + ' energized', plannedDate: MS.plannedDate, completedDate: null })); });
  const out = R();
  s.eq('four milestones on one day: four lines', out.lanes.find((l) => l.id === 'INIT-BD-01').tracks, 4);
  noOverlaps('four on one day', out);
  noOverlaps('four on one day, at 1:2', shape(1, 2));
  change((D) => { D.portfolio.milestones = D.portfolio.milestones.filter((m) => !/^MS-PEX-T/.test(m.id)); });
});

s.step('custom, technical: 1800 wide at least, for its columns; its key under its rows on every size', () => {
  const t23 = shape(2, 3, 'technical'), k = Math.sqrt(16777216 / (1800 * 2700));
  s.eq('2:3: 1800 × 2700', [t23.w, t23.h], [1800, 2700]);
  s.eq('its PNG as near twice as 16.7 megapixels allow, the dpi with it', [t23.outW, t23.outH, t23.dpi], [Math.floor(1800 * k), Math.floor(2700 * k), Math.round(144 * k)]);
  s.eq('its page: the PNG at its dpi', t23.page, Math.round(t23.outW / t23.dpi * 100) / 100 + 'in ' + Math.round(t23.outH / t23.dpi * 100) / 100 + 'in');
  s.eq('4:1: 3600 × 900; 16:9: the technical slide', [shape(4, 1, 'technical').w, shape(4, 1, 'technical').h, shape(16, 9, 'technical').svg === R({ aud: 'technical', size: { technical: 'slide' }, scale: 'fit' }).svg], [3600, 900, true]);
  s.eq('the slide’s type', fontSizes(t23), fontSizes(R({ aud: 'technical' })));
  s.eq('every row, as Fit the rows draws them', t23.keys, R({ aud: 'technical' }).keys);
  const tt = texts(t23.svg);
  s.ok(tt.every((x) => / text-anchor="end"/.test(x.a) ? x.x <= 1800 - 56 + 0.5 : x.x >= 56 - 0.5), 'every word starts or ends inside its margins');
  s.eq('its key on the same two lines as at 2400: every mark it has fits 1800 wide', [keyLines(R({ aud: 'technical' }), 'Planned dates'), keyLines(t23, 'Planned dates')], [2, 2]);
  const lastRow = (o) => { const ys = texts(o.svg).map((x) => x.y).filter((y) => y < texts(o.svg).find((x) => x.t === 'Planned dates').y); return Math.max.apply(null, ys); };
  const keyY = (o) => texts(o.svg).find((x) => x.t === 'Planned dates').y;
  s.ok(keyY(t23) - lastRow(t23) < 90 && keyY(t23) < t23.h - 300, 'the key under the rows, the spare room above the foot: ' + Math.round(keyY(t23)) + ' of ' + t23.h);
  /* on a slide with rows to spare, the same: the key follows the rows (it used to sit at the foot) */
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) }); s.render();
  const sl = R({ aud: 'technical', size: { technical: 'slide' }, scale: 'fit' }), fit = R({ aud: 'technical' });
  s.ok(sl.natH < 1350 && sl.scale === 1, 'Electrolyzer on a slide: rows to spare');
  s.eq('its key as far under its rows as in Fit the rows', keyY(sl) - lastRow(sl), keyY(fit) - lastRow(fit));
  const key2 = (o) => texts(o.svg).find((x) => x.t === 'Stage-gate passed').y;
  s.eq('its second line, the stage-gates, 32 under the first', [key2(sl) - keyY(sl), key2(fit) - keyY(fit)], [32, 32]);
  s.ok(texts(sl.svg).find((x) => x.t === 'Celadyne Technologies').y === 1350 - 24, 'its foot at the foot');
  C.setState({ f: Object.assign({}, C.state.f, { div: '' }) }); s.render();
});

/* Scale (December 14, F-1 A and F-2 A). Fill, the default: laid out at the narrowest width that gives the chart the
   page's shape (and cuts no more names short than the page's own width), drawn at the page's width. Fit: as before. */
const PEX_DEF_SCALE = () => { const keep = STORE.rd_gantt_export; delete STORE.rd_gantt_export; const v = PEX.opts(C).scale; if (keep != null) STORE.rd_gantt_export = keep; return v; };
const at = (patch, w) => PEX.drawAt(C, ctx(), opts(patch), w);
const fitsAt = (patch, w, a) => { const r = at(patch, w); return r.natH <= Math.round(w * a); };
const edge = (o) => o.svg.indexOf('<g transform="translate(0 0) scale(' + Math.round(o.scale * 10000) / 10000 + ')">') >= 0;
const fillNote = (o, page) => 'Laid out to fill ' + page + ': text at ' + Math.round(o.scale * 100) + '% of its usual size.';

s.step('scale: Fill lays the chart out to the page’s shape and draws it edge to edge; Fit keeps its size and shrinks', () => {
  s.eq('Fill by default, for both audiences', [PEX_DEF_SCALE(), opts({ aud: 'technical' }).scale], ['fill', 'fill']);
  /* the sample on a slide: a touch too tall at 1920, so Fill lays it out a little wider */
  const fit = R({ scale: 'fit' }), f = R();
  s.ok(fit.scale < 1 && Math.round(1920 * fit.scale) < 1920, 'Fit: shrunk to ' + Math.round(fit.scale * 100) + '%, white at the sides');
  s.ok(f.layoutW > 1920 && fitsAt({}, f.layoutW, 9 / 16) && !fitsAt({}, f.layoutW - 5, 9 / 16), 'Fill: laid out at the narrowest width that fits the slide, ' + f.layoutW);
  s.ok(Math.abs(f.scale - 1920 / f.layoutW) < 1e-9 && edge(f), 'drawn across the whole slide, text at ' + Math.round(f.scale * 100) + '%');
  s.eq('the same page, pixels and dpi as Fit', [f.w, f.h, f.outW, f.outH, f.dpi, f.page], [fit.w, fit.h, fit.outW, fit.outH, fit.dpi, fit.page]);
  s.eq('the same type: only the whole drawing scales', fontSizes(f), fontSizes(fit));
  s.eq('under 3% off its usual size: no note', f.notes, []);
  s.ok(f.svg.indexOf('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"') === 0 && !/scale\([-\d.]+[ ,]+[-\d.]+\)/.test(f.svg), 'drawn to the slide, never stretched');
  noOverlaps('Fill on a slide', f);
  /* Letter: room to spare, so Fill lays it out narrower and draws it larger */
  const lt = R({ size: { general: 'letter' } }), a = 8.5 / 11;
  s.ok(lt.layoutW < 1920 && fitsAt({ size: { general: 'letter' } }, lt.layoutW, a) && !fitsAt({ size: { general: 'letter' } }, lt.layoutW - 5, a), 'Letter: laid out ' + lt.layoutW + ' wide, the narrowest that fits');
  s.ok(lt.scale > 1.03 && Math.abs(lt.scale - 1920 / lt.layoutW) < 1e-9 && edge(lt), 'drawn larger, edge to edge: ' + Math.round(lt.scale * 100) + '%');
  s.eq('and the note says how much', lt.notes, [fillNote(lt, 'a Letter page')]);
  noOverlaps('Fill on Letter', lt);
  const a4 = R({ size: { general: 'a4' } });
  s.ok(a4.layoutW < 1920 && edge(a4) && a4.notes[0] === fillNote(a4, 'an A4 page'), 'A4 the same: ' + Math.round(a4.scale * 100) + '%');
  /* custom shapes */
  const g219 = shape(21, 9, null, 'fill'), g219fit = shape(21, 9);
  s.ok(g219fit.scale < 0.97 && Math.round(2200 * g219fit.scale) < 2200 - 100, '21:9, Fit: shrunk to ' + Math.round(g219fit.scale * 100) + '%, white at the sides');
  s.ok(g219.layoutW > 2200 && fitsAt({ size: { general: 'custom' }, ratio: { w: 21, h: 9 } }, g219.layoutW, 9 / 21) && edge(g219), '21:9, Fill: laid out ' + g219.layoutW + ' wide, edge to edge');
  s.ok(g219.scale > g219fit.scale, 'its text larger than Fit’s too, as the wider layout wraps less: ' + Math.round(g219.scale * 100) + '% against ' + Math.round(g219fit.scale * 100) + '%');
  s.eq('said', g219.notes, [fillNote(g219, 'a custom 21:9 shape')]);
  s.ok(edge(shape(4, 1, null, 'fill')) && shape(4, 1, null, 'fill').layoutW > 2880, '4:1: edge to edge, laid out ' + shape(4, 1, null, 'fill').layoutW + ' wide');
  [[21, 9], [4, 1], [1, 1], [2, 3], [3, 2]].forEach((r) => noOverlaps('Fill at ' + r[0] + ':' + r[1], shape(r[0], r[1], null, 'fill')));
  noOverlaps('Fill on a slide with owners, in black and white', R({ general: { owners: true }, colors: 'bw' }));
  const g12 = shape(1, 2, null, 'fill');
  s.eq('1:2: already as narrow as it goes (1080), so the same as Fit', [g12.layoutW, g12.svg === shape(1, 2).svg, g12.notes], [1080, true, []]);
  /* Fit the rows has no scale */
  s.eq('Fit the rows: the same either way', [R({ size: { general: 'fit' } }).svg === R({ size: { general: 'fit' }, scale: 'fit' }).svg, R({ aud: 'technical' }).svg === R({ aud: 'technical', scale: 'fit' }).svg], [true, true]);
});

s.step('scale, technical: its rows’ height doesn’t change with the width, so Fill goes straight to the width that fills', () => {
  const t = R({ aud: 'technical', size: { technical: 'slide' } }), tfit = R({ aud: 'technical', size: { technical: 'slide' }, scale: 'fit' });
  s.eq('the slide: laid out exactly as wide as its rows’ height over 9:16', t.layoutW, Math.ceil(tfit.natH / (9 / 16)));
  s.ok(Math.abs(t.scale - 2400 / t.layoutW) < 1e-9 && edge(t) && Math.abs(t.scale - tfit.scale) < 0.001, 'edge to edge, at the text size Fit gives it: ' + Math.round(t.scale * 100) + '%');
  s.ok(Math.round(2400 * tfit.scale) < 2400 - 600, 'where Fit leaves white at the sides: ' + Math.round(2400 * tfit.scale) + ' of 2400');
  s.eq('said', t.notes, [fillNote(t, 'a slide')]);
  s.eq('the same rows', t.keys, tfit.keys);
  const t41 = shape(4, 1, 'technical', 'fill');
  s.ok(t41.layoutW === 7200 && t41.scale < 3600 / 7200 && t41.svg.indexOf('<g transform="translate(0 0)') < 0, '4:1: past the widest layout (7200), so it shrinks to fit as well, centered');
  s.ok(Math.abs(t41.scale - 900 / t41.natH) < 1e-9, 'to the shape’s height: ' + Math.round(t41.scale * 100) + '%');
  s.eq('one note, the text size', t41.notes, [fillNote(t41, 'a custom 4:1 shape')]);
  const t23 = shape(2, 3, 'technical', 'fill');
  s.eq('2:3: as narrow as a technical image goes (1800), the same as Fit', [t23.layoutW, t23.svg === shape(2, 3, 'technical').svg], [1800, true]);
});

s.step('scale: a small plan on a slide fills it larger, never cutting more names short than the slide’s own width does', () => {
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) }); s.render();
  const f = R(), fit = R({ scale: 'fit' }), a = 9 / 16;
  s.eq('Fit: the usual size, nothing cut', [fit.scale, fit.cut], [1, 0]);
  s.ok(fitsAt({}, 1196, a) && at({}, 1196).cut === 1, 'at 1196 wide it would fill the slide by height, but cut one name short');
  s.ok(f.layoutW > 1196 && f.cut === 0 && (at({}, f.layoutW - 5).cut > 0 || !fitsAt({}, f.layoutW - 5, a)), 'so Fill lays it out ' + f.layoutW + ' wide, the narrowest that cuts none');
  s.ok(f.scale > 1.4 && Math.abs(f.scale - 1920 / f.layoutW) < 1e-9 && edge(f), 'drawn ' + Math.round(f.scale * 100) + '%, edge to edge');
  s.eq('said', f.notes, [fillNote(f, 'a slide')]);
  noOverlaps('a small plan, filled', f);
  /* on Letter, even the narrowest layout fits, cutting nothing: as large as it goes */
  const lt = R({ size: { general: 'letter' } });
  s.ok(fitsAt({ size: { general: 'letter' } }, 1080, 8.5 / 11) && at({ size: { general: 'letter' } }, 1080).cut === 0, 'on Letter it fits even at 1080 wide, nothing cut');
  s.eq('so Fill lays it out at 1080, the narrowest, and draws it 1920 / 1080 as large', [lt.layoutW, Math.round(lt.scale * 1000) / 1000, lt.notes], [1080, Math.round(1920 / 1080 * 1000) / 1000, [fillNote(lt, 'a Letter page')]]);
  noOverlaps('a small plan on Letter, filled', lt);
  C.setState({ f: Object.assign({}, C.state.f, { div: '' }) }); s.render();
});

/* Minimum text size (December 14, M-1 A to M-3 A). The image is drawn as asked; the rules measure it: its smallest type
   in points as it lands on the page, worked out here from the file itself (its pixels over the drawing's width, at its
   dpi), against a minimum for slides and shapes or one for paper; names and titles cut short; and what would help. */
const typeSizes = (svg) => [...new Set((svg.match(/font-size="[\d.]+"/g) || []).map((m) => +m.slice(11, -1)))].sort((a, b) => a - b);
const perUnit = (o) => o.outW / o.w / o.dpi * 72 * o.scale;   // points per drawing unit, from the file
const smallest = (o) => typeSizes(o.svg)[0] * perUnit(o);
const half = (v) => { const r = Math.round(v * 2) / 2; return (r % 1 ? r.toFixed(1) : String(r)) + ' pt'; };
const rulesOf = (patch, out) => PEX.rules(C, ctx(), opts(patch), out || R(patch));
const FEWER = 'Pick fewer under What it covers, or a shorter Timeframe on the Gantt, to make them larger.';

s.step('minimum: 10 pt on a slide or shape and 8 on paper by default; Off, 8, 10 or 12 kept; bad values put right', () => {
  useStore();
  s.eq('the defaults', PEX.opts(C).min, { screen: 10, paper: 8 });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { min: { screen: 12, paper: 0 } } });
  s.eq('his own: 12 on slides and shapes, none on paper', PEX.opts(C).min, { screen: 12, paper: 0 });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { min: { screen: 9, paper: '8' } } });
  s.eq('9 isn’t one of them: 10; “8” reads as 8', PEX.opts(C).min, { screen: 10, paper: 8 });
  STORE.rd_gantt_export = JSON.stringify({ 'corey@celadyne.com': { min: 12 } });
  s.eq('not a pair: the defaults', PEX.opts(C).min, { screen: 10, paper: 8 });
  useStore();
});

s.step('minimum: the smallest words in points on the page, as the file’s own pixels and dpi say; the image drawn as asked', () => {
  [['a slide', {}], ['Letter', { size: { general: 'letter' } }], ['A4', { size: { general: 'a4' } }], ['21:9', { size: { general: 'custom' }, ratio: { w: 21, h: 9 } }],
    ['a slide under Fit', { scale: 'fit' }], ['a slide with owners', { general: { owners: true } }], ['a technical slide', { aud: 'technical', size: { technical: 'slide' } }],
    ['a technical 2:3 shape', { aud: 'technical', size: { technical: 'custom' }, ratio: { w: 2, h: 3 } }], ['a technical 4:1 shape', { aud: 'technical', size: { technical: 'custom' }, ratio: { w: 4, h: 1 } }]]
    .forEach(([label, p]) => {
      const o = R(p), r = rulesOf(p, o);
      s.ok(r && Math.abs(r.small - smallest(o)) < 0.01, label + ': its smallest words ' + (r ? r.small.toFixed(2) : '?') + ' pt, as the file says ' + smallest(o).toFixed(2));
    });
  const g = R(), rg = rulesOf({}, g);
  s.eq('general: its smallest type 14, the dates and status under each bar; its names 16', [typeSizes(g.svg)[0], rg.what, Math.abs(rg.names - 16 * perUnit(g)) < 0.01], [14, 'the dates and status under each bar', true]);
  s.eq('the sample on a slide: 7 pt, its names 8 pt', [half(rg.small), half(rg.names)], ['7 pt', '8 pt']);
  s.eq('with no status words, just the dates', rulesOf({ general: { status: false } }).what, 'the dates under each bar');
  const t = R({ aud: 'technical', size: { technical: 'slide' } }), rt = rulesOf({ aud: 'technical', size: { technical: 'slide' } }, t);
  s.eq('technical: its smallest the KR and gate tags, 11.5; its row names 14.5', [typeSizes(t.svg)[0], rt.what, Math.abs(rt.names - 14.5 * perUnit(t)) < 0.01], [11.5, 'the KR and gate tags', true]);
  s.eq('Fit the rows: no page, so no minimum', [rulesOf({ size: { general: 'fit' } }), rulesOf({ aud: 'technical' })], [null, null]);
  s.eq('nothing in view: nothing to measure', rulesOf({ picks: ['d:NOPE'] }, { empty: true, svg: '' }), null);
  s.ok(R({ min: { screen: 0, paper: 0 } }).svg === R({ min: { screen: 12, paper: 12 } }).svg && R({ scale: 'fit', min: { screen: 0 } }).svg === R({ scale: 'fit', min: { screen: 12 } }).svg, 'the image the same whatever the minimum: drawn as asked');
});

s.step('minimum: under it, a flag that says how small, where, and what would help; at or over it, none', () => {
  const r = rulesOf({});
  s.eq('the sample on a slide, 10 pt: under', [r.medium, r.min, r.under, r.flags.length], ['screen', 10, true, 1]);
  s.eq('how small, and where', [r.flags[0].title, r.flags[0].line], ['Text under your 10 pt minimum', 'The smallest words, the dates and status under each bar, come out at 7 pt on the slide; the objective names at 8 pt.']);
  const alone = ['DIV-FC', 'DIV-EL', 'DIV-BD'].map((id) => byId('divisions', id).name + ' ' + half(smallest(R({ picks: ['d:' + id] }))));
  s.eq('what would help: each division alone, as its own drawing measures it', r.flags[0].more, 'Each division alone: ' + alone.join(', ') + '. ' + FEWER);
  s.eq('the sample’s divisions alone', alone, ['Fuel Cell 9.5 pt', 'Electrolyzer 10 pt', 'Business Development 11.5 pt']);
  s.eq('8 pt: still under', rulesOf({ min: { screen: 8 } }).flags.map((f) => f.title), ['Text under your 8 pt minimum']);
  const off = rulesOf({ min: { screen: 0 } });
  s.eq('Off: nothing flagged, the size still measured', [off.under, off.flags, half(off.small)], [false, [], '7 pt']);
  /* at the line: Electrolyzer alone comes out at 10.2 pt */
  const el = { picks: ['d:DIV-EL'] };
  s.ok(Math.abs(rulesOf(el).small - 10.24) < 0.01 && !rulesOf(el).under && rulesOf(el).flags.length === 0, 'Electrolyzer alone, 10.24 pt: 10 passes, nothing flagged');
  s.eq('12 doesn’t', [rulesOf(Object.assign({ min: { screen: 12 } }, el)).under, rulesOf(Object.assign({ min: { screen: 12 } }, el)).flags[0].more], [true, FEWER]);
  /* paper keeps its own */
  const lt = rulesOf({ size: { general: 'letter' } });
  s.eq('Letter: paper’s own minimum, 8 pt', [lt.medium, lt.min, lt.under, lt.flags[0].title, / on the page; /.test(lt.flags[0].line)], ['paper', 8, true, 'Text under your 8 pt minimum', true]);
  s.eq('A4 the same', rulesOf({ size: { general: 'a4' } }).medium, 'paper');
  s.eq('a custom shape: slides’ minimum, on its page', [rulesOf({ size: { general: 'custom' } }).medium, / on its page; /.test(rulesOf({ size: { general: 'custom' } }).flags[0].line)], ['screen', true]);
  s.eq('paper Off: nothing flagged on Letter; slides still 10', [rulesOf({ size: { general: 'letter' }, min: { paper: 0 } }).flags, rulesOf({ min: { paper: 0 } }).min], [[], 10]);
  /* under Fit: Fill would draw them larger, or it wouldn't */
  const fit = rulesOf({ scale: 'fit' });
  s.ok(Math.abs(fit.fill - smallest(R())) < 0.01 && fit.fill < fit.small + 0.5, 'the sample under Fit: Fill gives it no more than half a point (' + fit.fill.toFixed(2) + ' against ' + fit.small.toFixed(2) + ')');
  s.eq('so: fewer, then Fill', fit.flags[0].more, 'Pick fewer under What it covers, then Fill under Scale, to make them larger.');
  const w219 = { size: { general: 'custom' }, ratio: { w: 21, h: 9 } }, wfit = rulesOf(Object.assign({ scale: 'fit' }, w219));
  s.ok(wfit.fill > wfit.small && wfit.fill < wfit.small + 0.5, '21:9 under Fit: Fill draws them a little larger, ' + wfit.fill.toFixed(2) + ' against ' + wfit.small.toFixed(2) + ', under half a point');
  s.eq('too little to offer: fewer, then Fill', wfit.flags[0].more, 'Pick fewer under What it covers, then Fill under Scale, to make them larger.');
  const ltfit = rulesOf({ size: { general: 'letter' }, scale: 'fit' }), ltfill = smallest(R({ size: { general: 'letter' } }));
  s.ok(ltfill >= ltfit.small + 0.5, 'Letter under Fit: Fill draws them larger, ' + ltfill.toFixed(2) + ' against ' + ltfit.small.toFixed(2));
  s.eq('and says so, still under 8', ltfit.flags[0].more, 'Fill, under Scale, draws them at ' + half(ltfill) + '; picking fewer under What it covers makes them larger still.');
  s.eq('at 0 on paper… none', rulesOf({ size: { general: 'letter' }, scale: 'fit', min: { paper: 0 } }).flags, []);
  /* technical */
  const tr = rulesOf({ aud: 'technical', size: { technical: 'slide' } });
  s.eq('a technical slide: under, and Fit the rows offered', [tr.flags[0].line, tr.flags[0].more], ['The smallest words, the KR and gate tags, come out at 3 pt on the slide; the row names at 4 pt.', 'Fit the rows keeps every row at full size, for reading close up or in print.']);
  /* ticks narrowing a division: each division as far as its ticks go */
  const pk = { picks: ['d:DIV-EL', 'm:MDL-EL-1-1', 'd:DIV-BD'] }, rp = rulesOf(pk);
  s.eq('Electrolyzer narrowed to Tera 25-30-R5, plus Business Development: each as ticked', rp.flags[0].more,
    'Each division alone: Electrolyzer ' + half(smallest(R({ picks: ['d:DIV-EL', 'm:MDL-EL-1-1'] }))) + ', Business Development ' + half(smallest(R({ picks: ['d:DIV-BD'] }))) + '. ' + FEWER);
  s.eq('one division in the image: no division to name', rulesOf({ picks: ['d:DIV-FC'] }).flags[0].more, FEWER);
  /* the Gantt filtered to Electrolyzer: one division, through the Gantt's own filter */
  C.setState({ f: Object.assign({}, C.state.f, { div: 'DIV-EL' }) }); s.render();
  s.eq('the Gantt filtered to Electrolyzer: 10.24 pt, nothing flagged', [Math.abs(rulesOf({}).small - 10.24) < 0.01, rulesOf({}).flags], [true, []]);
  C.setState({ f: Object.assign({}, C.state.f, { div: '' }) }); s.render();
});

s.step('minimum: names and titles cut short are flagged; dates and owner lists trimmed to their space are not', () => {
  const longT = 'R&D roadmap for the board: membranes, stacks and the Tera skid pilot';
  const p = { general: { title: longT }, picks: ['d:DIV-EL'] }, o = R(p), r = rulesOf(p, o);
  const shown = T(o).find((t) => /…$/.test(t));
  s.ok(shown && longT.indexOf(shown.slice(0, -1)) === 0 && shown.length < longT.length, 'a long title on a small plan: drawn cut short, “' + shown + '”');
  s.eq('and flagged, though its size passes', [r.under, r.flags.map((f) => [f.title, f.line, f.more])], [false, [['The title is cut short', '“' + shown + '”.', 'Shorten it under Words, or pick a wider shape, to fit it whole.']]]);
  s.eq('beside the size flag, when both', rulesOf({ general: { title: longT } }).flags.map((f) => f.title), ['Text under your 10 pt minimum', 'The title is cut short']);
  /* an objective name too long for its two lines */
  const id = 'OBJ-EL-2026Q4-01', was = byId('objectives', id).name;
  const longN = 'Qualify the ten-cell short stack for durability testing at rated load, with the leak-test data reviewed and signed by the stack lead';
  change((D) => { D.portfolio.objectives.find((x) => x.id === id).name = longN; });
  const on = R({ picks: ['d:DIV-EL'] }), rn = rulesOf({ picks: ['d:DIV-EL'] }, on);
  const cutN = T(on).filter((t) => /…$/.test(t));
  s.ok(cutN.length === 1 && longN.indexOf(cutN[0].slice(0, -1).split(' ').pop()) >= 0, 'the name drawn cut short: “' + cutN[0] + '”');
  s.eq('flagged as an objective name', rn.flags.map((f) => [f.title, f.line, f.more]), [['An objective name is cut short', '“' + cutN[0] + '”.', 'A wider shape, or fewer divisions, gives it room.']]);
  change((D) => { D.portfolio.objectives.find((x) => x.id === id).name = was; });
  /* trimmed to fit, by design: not flagged */
  const t = R({ aud: 'technical', size: { technical: 'slide' } }), trimmed = T(t).filter((x) => /…$/.test(x));
  s.ok(trimmed.length >= 1 && trimmed.every((x) => /,/.test(x)), 'a technical slide trims owner lists to their column: ' + trimmed.map((x) => '“' + x + '”').join(', '));
  s.eq('not flagged', rulesOf({ aud: 'technical', size: { technical: 'slide' } }, t).cut, []);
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
  s.ok(PEX.pdfHtml(R({ fmt: 'pdf', size: { general: 'custom' } })).indexOf('@page{size:8.17in 12.25in;margin:0}') >= 0, 'Custom 2:3: its PNG at 288 to the inch, 8.17 × 12.25 in');
  s.ok(PEX.pdfHtml(R({ fmt: 'pdf', size: { general: 'custom' }, ratio: { w: 21, h: 9 } })).indexOf('@page{size:15.28in 6.55in;margin:0}') >= 0, 'Custom 21:9: 15.28 × 6.55 in');
  const evil = R({ fmt: 'pdf', general: { title: '</script><script>alert(1)</script>' } });
  const eh = PEX.pdfHtml(evil);
  s.eq('a title can’t end the script or start one', [eh.split('</script>').length - 1, eh.indexOf('<script>alert')], [1, -1]);
});

s.clean('export');
done();

/* ============================================================================
   P-export (mods/pex): Export image, on Planning's Gantt (December 11, 2026; claude/gantt-export.md).

   "Export image" at the right of the Gantt's toolbar opens a dialog: who the image is for, what it shows, its words,
   size, colors and file, beside a live preview of the image itself (the SVG every file is made from).

   Two layouts, by audience (decided December 11, E-1):
     general     a roadmap of lanes: one lane per initiative, grouped by division. Its objectives are bars that say
                 how they're doing in words and an icon; its milestones sit on a line above them. Type for a slide.
     technical   the full Gantt: the rows the Gantt draws at the chosen detail, with owner, start, end, slip, score and
                 status columns, in the Gantt's own marks.
   What the image holds comes from the Gantt: its filters, Timeframe, Active only, and the paused and dropped toggles
   (PGT.model). Tentative goals are the export's own choice (E-3; December 11, T-1 A): Leave out, Include (hatched) or
   Only. A general image leaves them out by default, a technical one includes them. Only keeps the tentative goals and
   what's under them: in a general image each sits in its initiative's lane, a committed initiative being only the lane
   that holds them; in a technical image the rows above them stay, plainly (names and dates, no score or status).
   What it covers (December 11, X-1 to X-3): ticks in a tree, Division › Product › Model, stand in for the Gantt's
   Division and Product filters. They start from those filters when the dialog opens and change the image only; the
   most specific tick wins in its branch, branches add up; they last the session (pex_o.picks), never kept.

   Custom size (December 11, R-1 A): any width : height from 4:1 to 1:2 (one ratio for both audiences). The drawing keeps
   a slide's area and so its text size; the chart is laid out for the shape, never stretched: a narrower timeline and
   label column, words wrapped narrower, the counts under the title, the key on more lines. If the plan needs more room
   than the shape, it shrinks evenly (a note says how much); if less, the spare room stays white above the foot.

   Scale (December 14, F-1 A and F-2 A), for a slide, a page or a custom shape: Fill, the default, lays the chart out
   at the width that gives it the page's shape and draws it at the page's own width, so it reaches both edges and its
   text grows or shrinks evenly (pexFill); Fit is the above, the text at its usual size, shrunk only if it must be.
   One choice for both audiences, kept with the others. Fit the rows has no scale: its text is always the usual size.

   Minimum text size (December 14, M-1 A to M-3 A; split slides were mocked up and not taken): Off, 8, 10 or 12 pt,
   10 on a slide or custom shape and 8 on Letter or A4 by default, each kept with the other choices. The general image
   holds it (December 14, H-1 A and H-2 A; pexHold): words under the minimum are raised to it, larger words keep their
   size, and a label too long for its bar sits beside it, the bar one line tall. If the plan then needs more room than
   the page has, the spacing tightens, then words give way, the least lost first (the lanes' spans, the milestones'
   dates, the status words and dates on the bars), and the dialog says which. A plan too big even then is drawn as large
   as it fits, and flagged. The technical image is drawn as asked and flagged when its words come out smaller. Names and
   titles cut short are flagged too, with what would help (pexRules). Download and Copy always work. Off: every word at
   its usual size. Fit the rows has no page, so no minimum.

   Files: PNG (a canvas at twice the drawing, or 300 dpi for a page, with the dpi written into the file), SVG (the
   drawing itself, fonts embedded), PDF through the browser's print dialog in a new tab, set to the page (E-2).
   Copy image puts the PNG on the clipboard. Exporting writes nothing to the plan: view-only people can export.
   The options are remembered in this browser, per person (rd_gantt_export); the line under the title is not.

   Public: PEX.open(C)  PEX.opts(C)  PEX.render(C, ctx, o) -> { svg, w, h, outW, outH, dpi, page, notes, file, ... }
           PEX.pngBlob(svg, w, h, dpi) -> Promise<Blob>  PEX.pdfHtml(out)  PEX.download(C, ctx)  PEX.copy(C, ctx)
           PEX.gctx(C, ctx, o) -> the Gantt's context the image is drawn from  PEX.counts(C, ctx) -> objectives in view per row
           PEX.rules(C, ctx, o, out) -> the text rules against a drawing: { small, names, min, under, cut, held, flags, ... }
           out.hold: how a general image held the minimum: { min, fits, tight, dropped, gave, pt, was }
   UI state: pex_o (the options as changed in this session).
   ========================================================================== */

/* PEX_MET and PEX_FONT, Instrument Sans 400 and 600 (latin): its advance widths, and the fonts themselves, embedded
   in every image so it reads the same in a preview, a download, a slide or a print. They are at the end of this file. */

/* the sizes: the drawing's shape (1920 wide, or 2400 for a technical image), the PNG's pixels and dpi, and the PDF's
   page. A slide's PNG is 3840 × 2160 at 288 dpi, 13.33 × 7.5 in, a widescreen slide; a page is 300 dpi; the rows' own
   size is twice the drawing at 192 dpi, so it opens at the drawing's size; a custom shape is twice the drawing at a
   slide's 288 dpi (less where the PNG would pass 16.7 megapixels), its PDF page that size. */
const PEX_SIZES = {
  slide: { label: 'Slide 16:9', aspect: 9 / 16, out: [3840, 2160], dpi: 288, page: '13.333in 7.5in', pageWord: 'a 16:9 slide page', note: 'a slide' },
  letter: { label: 'Letter', aspect: 8.5 / 11, out: [3300, 2550], dpi: 300, page: '11in 8.5in', pageWord: 'Letter, landscape', note: 'a Letter page' },
  a4: { label: 'A4', aspect: 210 / 297, out: [3508, 2480], dpi: 300, page: '297mm 210mm', pageWord: 'A4, landscape', note: 'an A4 page' },
  fit: { label: 'Fit the rows', aspect: null, out: null, dpi: 192, page: null, pageWord: 'one page the size of the image', note: '' },   // dpi: see PEX.render
  custom: { label: 'Custom', custom: true }   // its frame: pexCustom
};
/* Custom: any width : height from 4:1 to 1:2. The drawing keeps a slide's area (1920 × 1080 for a general image,
   2400 × 1350 for a technical one), so its text keeps the size it has on a slide; the chart is laid out for the
   shape, never stretched. A technical image keeps 1800 wide at least, for its columns. */
const PEX_RATIO = { min: 0.25, max: 2 };
function pexCustom(aud, ratio) {
  const w = +(ratio && ratio.w) || 2, h = +(ratio && ratio.h) || 3;
  const aspect = Math.min(PEX_RATIO.max, Math.max(PEX_RATIO.min, h / w));
  const base = aud === 'technical' ? { area: 2400 * 1350, min: 1800, max: 3600 } : { area: 1920 * 1080, min: 1080, max: 3200 };
  const width = Math.round(Math.min(base.max, Math.max(base.min, Math.sqrt(base.area / aspect))));
  const clamped = aspect !== h / w;
  const name = !clamped ? PX.n(w) + ':' + PX.n(h) : aspect <= PEX_RATIO.min ? '4:1' : '1:2';   // the shape it is drawn at
  return { label: 'Custom', custom: true, aspect: aspect, width: width, out: null, dpi: 288, page: null, name: name, clamped: clamped,
    pageWord: name + (aspect > 1 ? ', portrait' : aspect < 1 ? ', landscape' : ', square'), note: 'a custom ' + name + ' shape' };
}
/* Fill (December 14): the chart laid out at the width that gives it the page's shape, then drawn at the page's own
   width, so it fills the page edge to edge; its text grows or shrinks to suit, evenly, never stretched. The layout is
   1080 to 5760 wide (a technical one 1800 to 7200), and never so narrow that it cuts more words short (a title, a
   name, a label) than the page's own width does: a plan too small to fill even the narrowest comes out as large as
   that allows, one too big for the widest shrinks to fit, as Fit does. */
const PEX_FILL = { general: { min: 1080, max: 5760 }, technical: { min: 1800, max: 7200 } };
function pexFill(sz, draw, aud) {
  const WO = sz.width || (aud === 'technical' ? 2400 : 1920), lim = PEX_FILL[aud === 'technical' ? 'technical' : 'general'];
  const memo = {};
  const at = (w) => memo[w] || (memo[w] = draw(Object.assign({}, sz, { width: WO, layoutW: w })));
  const cut = at(WO).cut || 0;   // never cut more words short than at the page's own width
  const fits = (w) => at(w).natH <= Math.round(w * sz.aspect) && (at(w).cut || 0) <= cut;
  if (at(WO).empty) return at(WO);
  if (fits(lim.min)) return at(lim.min);
  if (!fits(lim.max)) return at(lim.max);
  /* the narrowest width it fits: start where its height would be the page's, then halve the gap */
  let lo = lim.min, hi = lim.max;
  const g = Math.max(lo + 1, Math.min(hi - 1, Math.ceil(at(WO).natH / sz.aspect)));
  if (fits(g)) { if (!fits(g - 1)) return at(g); hi = g; } else lo = g;
  if (fits(WO)) hi = Math.min(hi, WO); else lo = Math.max(lo, WO);
  while (hi - lo > 4) { const mid = Math.floor((lo + hi) / 2); if (fits(mid)) hi = mid; else lo = mid; }
  return at(hi);
}
/* ---------------------------------------------------------------- text rules (December 14, M-1 A to M-3 A)
   The image is drawn as asked; the rules only flag it, in the dialog, and Download and Copy still work. Every word
   counts toward the minimum: the drawing's smallest type, in points as it lands on the page (a slide 13.33 in wide,
   Letter 11 in, A4 297 mm, a custom shape its PNG's own size: its drawing at about 144 to the inch). Names and
   titles cut short with "…" are flagged too; dates and owner lists trimmed to their space are not. Fit the rows has
   no page, so no minimum. */
const PEX_MINS = [0, 8, 10, 12];   // 0: none
const PEX_ROLES = {   // the type sizes a drawing uses, smallest first, and what they set
  general: { 14: 'the dates and status under each bar', 15: 'the milestones and the key', 16: 'the objective names', 19: 'the lane names' },
  technical: { 11.5: 'the KR and gate tags', 12.5: 'the months', 13: 'the As of label', 14: 'the columns and the key', 14.5: 'the row names' }
};
const PEX_NAMED = { technical: { 14.5: 'a row name' } };   // cuts read from the drawing (a general image names its own)
function pexMedium(key) { return key === 'letter' || key === 'a4' ? 'paper' : 'screen'; }
function pexWhere(key) { return key === 'slide' ? 'on the slide' : key === 'custom' ? 'on its page' : 'on the page'; }
/* to the half point; under a minimum by more than 0.05, at most half a point under it, so it never reads as the minimum */
function pexPt(v, min) { let r = Math.round(v * 2) / 2; if (min > 0 && v < min - 0.05) r = Math.min(r, min - 0.5); return (r % 1 ? r.toFixed(1) : String(r)) + ' pt'; }
/* one drawing's smallest words, in points on its page, its names' size, and the names and titles cut short */
function pexMeasure(key, out, aud) {
  const pagePt = key === 'slide' ? 960 : key === 'letter' ? 792 : key === 'a4' ? 297 / 25.4 * 72   // a custom shape's page: its file's own size
    : out.outW && out.dpi ? out.outW / out.dpi * 72 : out.w / 2;
  const ppu = pagePt / out.w * (out.scale || 1);   // points per drawing unit, as drawn
  const seen = {};
  (out.svg.match(/font-size="[\d.]+"/g) || []).forEach((m) => { seen[m.slice(11, -1)] = 1; });
  const units = Object.keys(seen).map(Number).sort((a, b) => a - b);
  const cut = out.cutWords ? out.cutWords.slice()   // a general image names its own cuts; a technical one's are read from it
    : (out.svg.match(/font-size="[\d.]+"[^>]*>[^<>]*…<\/text>/g) || []).map((m) => ({ kind: (PEX_NAMED[aud] || {})[m.slice(11, m.indexOf('"', 11))],
      t: m.slice(m.lastIndexOf('>', m.length - 8) + 1, -7).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') })).filter((c) => c.kind);
  return { small: units.length ? units[0] * ppu : 0, what: PEX_ROLES[aud][units[0]] || 'the smallest words', names: (aud === 'technical' ? 14.5 : 16) * ppu, cut: cut };
}
/* the rules against one drawing: its sizes, what breaks a rule, and what would help */
function pexRules(C, ctx, o, out) {
  const key = out && out.size;
  if (!out || out.empty || !out.svg || !key || key === 'fit') return null;
  const aud = o.aud === 'technical' ? 'technical' : 'general';
  const r = pexMeasure(key, out, aud);
  if (aud === 'general' && !o.general.status && r.what === PEX_ROLES.general[14]) r.what = 'the dates under each bar';   // no status words
  r.medium = pexMedium(key);
  r.where = pexWhere(key);
  r.min = o.min[r.medium];
  r.under = r.min > 0 && r.small < r.min - 0.05;
  r.flags = [];
  r.held = out.hold || null;
  if (r.under && r.held) {   // a general image held as far as the page allows: what it needs, what gave way, what would help
    const h = r.held, smallOf = (o2) => { const x = PEX.render(C, ctx, o2); return x.empty ? 0 : pexMeasure(key, x, aud).small; };
    const hold = 'Pick fewer under What it covers, or a shorter Timeframe on the Gantt, to hold it.';
    let more = hold;
    {   // each division in the image on its own, as far as its ticks go (Fill and Fit hold alike, so neither is offered)
      const divs = K.uniq((out.lanes || []).map((l) => l.div));
      if (divs.length > 1) {
        const top = {};
        pexTree(ctx.P, (ctx.f || {}).unit).forEach((n) => { top[n.key] = n.parent ? top[n.parent] : n.key; });
        const picks = o.picks || [];
        r.alone = divs.map((id) => {
          const own = picks.filter((k) => top[k] === 'd:' + id), d = (ctx.P.divisions || []).find((v) => v.id === id);
          return { name: d ? d.name || id : id, small: smallOf(Object.assign({}, o, { picks: own.length ? own : ['d:' + id] })) };
        });
        more = (r.alone.every((a) => a.small >= r.min - 0.05) ? 'Each division alone holds ' + r.min + ' pt'
          : 'Each division alone: ' + r.alone.map((a) => a.name + ' ' + pexPt(Math.min(a.small, r.min), r.min)).join(', ')) + '. ' + hold;
      }
    }
    r.flags.push({ title: 'Text under your ' + r.min + ' pt minimum', more: more,
      line: 'This plan needs more room than ' + (key === 'slide' ? 'the slide' : key === 'custom' ? 'its page' : 'the page') + ' has at ' + r.min + ' pt: its words come out at ' + pexPt(r.small, r.min) + ' at the least' +
        (h.gave.length ? ', with ' + F.list(h.gave) + ' left out.' : ', every word kept.') });
  }
  if (r.under && !r.held) {   // a technical image (a general one under its minimum is held): Fit the rows offered
    r.flags.push({ title: 'Text under your ' + r.min + ' pt minimum', more: 'Fit the rows keeps every row at full size, for reading close up or in print.',
      line: 'The smallest words, ' + r.what + ', come out at ' + pexPt(r.small, r.min) + ' ' + r.where + (/names$/.test(r.what) ? '.' : '; the row names at ' + pexPt(r.names, r.min) + '.') });
  }
  if (r.cut.length) {
    const one = r.cut.length === 1, titles = r.cut.filter((c) => /^the (title|line)/.test(c.kind)).length, names = r.cut.length - titles;
    const kind = r.cut[0].kind;
    r.flags.push({
      title: one ? kind.charAt(0).toUpperCase() + kind.slice(1) + ' is cut short' : F.plural(r.cut.length, names ? 'name' : 'title') + ' cut short',
      line: r.cut.slice(0, 2).map((c) => '“' + c.t + '”').join(' and ') + (r.cut.length > 2 ? ', and ' + (r.cut.length - 2) + ' more' : '') + '.',
      more: titles && names ? 'Shorten the title under Words; a wider shape, or fewer divisions, gives the names room.'
        : titles ? 'Shorten ' + (titles > 1 ? 'them' : 'it') + ' under Words, or pick a wider shape, to fit ' + (titles > 1 ? 'them' : 'it') + ' whole.'
        : aud === 'technical' ? 'Shorter names fit their column whole.'
        : 'A wider shape, or fewer divisions, gives ' + (one ? 'it' : 'them') + ' room.'
    });
  }
  return r;
}

/* The minimum held (December 14, H-1 A and H-2 A): a general image whose words come out under the minimum is laid out
   again with those words raised to it (frame.floor: the minimum in drawing units at the page's width); larger words
   keep their size, and a label too long for its bar sits beside it. If the plan then needs more room than the page
   has, it tries in turn: the spacing tightened (the As of tag above the axis goes; the key names its line), then words
   given way, the least lost first: the lanes' spans (1), the milestones' dates (2), both, the status words and dates on
   the bars (4), then those with the spans, with the dates, all three. Under Fill each step is laid out as narrow as it
   fits, so its words come out as large as the page allows; under Fit at the page's own width. A plan too big even with
   all three left out is drawn as large as it fits, all three left out, and the rules flag it. */
const PEX_GIVE = { 1: 'the lanes’ spans', 2: 'the milestones’ dates', 4: 'the status words and dates on the bars', 8: 'the dates on the bars' };
function pexGave(dropped) { return [4, 2, 1].filter((b) => dropped & b).map((b) => PEX_GIVE[b === 4 && (dropped & 8) ? 8 : b]); }
function pexHold(key, sz, d, o, out0) {
  const m = o.min[pexMedium(key)];
  if (!m || !out0 || out0.empty || !out0.svg) return null;
  const WO = sz.width || 1920;
  const u = (key === 'slide' ? 960 : key === 'letter' ? 792 : key === 'a4' ? 297 / 25.4 * 72 : WO / 2) / WO;   // points per drawing unit on the page
  const smallest = (r) => Math.min.apply(null, (r.svg.match(/font-size="[\d.]+"/g) || ['font-size="0"']).map((x) => +x.slice(11, -1))) * (r.scale || 1) * u;
  const was = smallest(out0);
  if (was >= m - 0.05) return null;   // nothing under the minimum: the image as it is
  const floor = m / u, fill = o.scale !== 'fit';
  const steps = [{ tight: false, give: 0 }, { tight: true, give: 0 }].concat([1, 2, 3, 4, 5, 6, 7].map((g) => ({ tight: true, give: g })));
  const memo = {};
  const at = (W, st, fl) => { const k = W + '|' + st.tight + '|' + st.give + '|' + fl; return memo[k] || (memo[k] = d.draw(Object.assign({}, sz, { width: WO, layoutW: W, floor: fl, tight: st.tight, give: st.give, held: true }))); };
  /* fits the page; strict: every milestone label whole beside its diamond (loose: one with no room may be cut short) */
  const fits = (W, st, fl, loose) => { const r = at(W, st, fl); return r.natH <= Math.round(W * sz.aspect) && (loose || !r.msFell); };
  const done = (r, ok, st) => { r.hold = { min: m, fits: ok, tight: st.tight, dropped: r.dropped, gave: pexGave(r.dropped), pt: smallest(r), was: was }; return r; };
  for (const loose of [false, true]) for (const st of steps) {
    if (!fits(WO, st, floor, loose)) continue;
    let W = WO;
    if (fill) {   // as large as the page allows: the narrowest layout that fits, cutting no more words than at the page's width
      const cut0 = at(WO, st, floor).cut || 0, ok = (w) => fits(w, st, floor, loose) && (at(w, st, floor).cut || 0) <= cut0;
      let lo = PEX_FILL.general.min, hi = WO;
      if (ok(lo)) hi = lo;
      else while (hi - lo > 4) { const mid = Math.floor((lo + hi) / 2); if (ok(mid)) hi = mid; else lo = mid; }
      W = hi;
    }
    return done(at(W, st, floor), true, st);
  }
  /* too big even with all three left out: the largest words that fit, never under their usual size; past that, laid
     out wider (Fill) or shrunk (Fit), as the page needs. Never smaller than the image as it was: then that image, held
     as it is (every word kept), and flagged */
  const st = steps[steps.length - 1];
  let r;
  if (fits(WO, st, 14, true)) {
    let lo = 14, hi = floor;
    while (hi - lo > 0.05) { const mid = (lo + hi) / 2; if (fits(WO, st, mid, true)) lo = mid; else hi = mid; }
    r = at(WO, st, lo);
  } else if (!fill) r = d.draw(Object.assign({}, sz, { width: WO, tight: true, give: st.give, held: true }));
  else {
    let lo = WO, hi = PEX_FILL.general.max;
    if (fits(hi, st, 0, true)) while (hi - lo > 4) { const mid = Math.floor((lo + hi) / 2); if (fits(mid, st, 0, true)) hi = mid; else lo = mid; }
    r = at(hi, st, 0);
  }
  return smallest(r) < was - 0.005 ? done(out0, false, steps[0]) : done(r, false, st);
}
/* what a drawing needs from the options: its page, its words, the Gantt's view of the plan, and the drawing itself */
function pexDrawer(C, ctx, o) {
  const pal = PEX_PAL[o.colors === 'bw' ? 'bw' : 'color'];
  const key = o.size[o.aud];
  const sz = key === 'custom' ? pexCustom(o.aud, o.ratio) : PEX_SIZES[key] || PEX_SIZES.fit;
  const w = PEX.words(C, ctx, o);
  const oo = Object.assign({}, o, { titleText: w.title, subText: w.sub, footText: w.foot });
  const gx = PEX.gctx(C, ctx, o);
  return { key: key, sz: sz, words: w, draw: (fr) => (o.aud === 'technical' ? pexTechnical : pexGeneral)(C, gx, oo, pal, fr) };
}
const PEX_LS = 'rd_gantt_export';
const PEX_MAXPX = 16777216;
const PEX_DEF = {
  aud: 'general',
  general: { ms: true, status: true, slip: true, owners: false, tent: 'out', today: true, title: 'R&D roadmap' },
  technical: { level: 'all', gates: true, steps: true, boards: false, cols: true, slip: true, tent: 'in', today: true, title: 'R&D plan, full Gantt' },
  size: { general: 'slide', technical: 'fit' },
  ratio: { w: 2, h: 3 },   // Custom's width : height
  scale: 'fill',   // on a slide, page or custom shape: fill it edge to edge, or fit at a slide's text size (December 14)
  min: { screen: 10, paper: 8 },   // the smallest text wanted, in points: on a slide or custom shape, and on Letter or A4 (0: none)
  colors: 'color',
  fmt: 'png',
  sub: null,
  picks: null,   // what it covers: null follows the Gantt's Division and Product filters; [] everything; else its own ticks
  conf: false
};

/* the two palettes: the Calm kit's light tokens, and black and white for print (status then rides on patterns,
   icons and words, never on grey alone) */
const PEX_PAL = {
  color: {
    bg: '#FFFFFF', ink: '#17202C', ink2: '#3A4656', muted: '#5B6878', faint: '#8C97A5', line: '#DCE1E8', line2: '#E8ECF1', line3: '#F0F2F5', yr: '#C3CBD6', band: '#F7F9FB',
    ok: '#12784A', warn: '#C98A16', bad: '#B4352A', none: '#8C97A5', accent: '#2B57B5', accentInk: '#1F4590', badInk: '#9A2C22',
    okT: '#D5E8DE', warnT: '#F6E9CF', badT: '#F3DCD8', noneT: '#E8ECF1', accentT: '#DFE7F7',
    warnGlyph: '#17202C', onDark: '#FFFFFF', bw: false
  },
  bw: {
    bg: '#FFFFFF', ink: '#111111', ink2: '#333333', muted: '#555555', faint: '#7A7A7A', line: '#CFCFCF', line2: '#E2E2E2', line3: '#EFEFEF', yr: '#9A9A9A', band: '#F6F6F6',
    ok: '#1A1A1A', warn: '#1A1A1A', bad: '#1A1A1A', none: '#8A8A8A', accent: '#1A1A1A', accentInk: '#111111', badInk: '#111111',
    okT: '#E6E6E6', warnT: '#FFFFFF', badT: '#FFFFFF', noneT: '#F4F4F4', accentT: '#FFFFFF',
    warnGlyph: '#FFFFFF', onDark: '#FFFFFF', bw: true
  }
};
const PEX_WORD = { ok: 'On track', warn: 'At risk', bad: 'Off track', none: 'No score yet', done: 'Done', tent: 'Tentative' };

/* ---------------------------------------------------------------- drawing helpers (SVG as text) */
const PX = {
  esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
  n(v) { return Math.round(v * 10) / 10; },
  day(ms) { return Math.round((ms - Date.UTC(2020, 0, 1)) / 86400000); },
  tw(s, size, wt) {
    const m = PEX_MET[wt >= 600 ? 600 : 400];
    let w = 0;
    for (const ch of String(s == null ? '' : s)) w += (m[ch] != null ? m[ch] : 0.58);
    return w * size;
  },
  fit(s, size, wt, max) {
    s = String(s == null ? '' : s);
    if (PX.tw(s, size, wt) <= max) return s;
    let t = s;
    while (t.length > 1 && PX.tw(t + '…', size, wt) > max) t = t.slice(0, -1);
    return t.replace(/[\s,;:.]+$/, '') + '…';
  },
  /* two lines as even as they can be (a lone last word reads badly on a bar) */
  wrap2(s, size, wt, max) {
    const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
    if (words.length < 2 || PX.tw(s, size, wt) <= max) return [String(s)];
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const wa = PX.tw(a, size, wt), wb = PX.tw(b, size, wt);
      if (wa > max || wb > max) continue;
      const m = Math.max(wa, wb);
      if (!best || m < best.m) best = { m: m, l: [a, b] };
    }
    return best ? best.l : PX.wrap(s, size, wt, max, 2);
  },
  wrap(s, size, wt, max, lines) {
    const words = String(s == null ? '' : s).split(/\s+/).filter(Boolean);
    const out = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const t = cur ? cur + ' ' + words[i] : words[i];
      if (!cur || PX.tw(t, size, wt) <= max) { cur = t; continue; }
      out.push(cur);
      if (out.length === lines - 1) { cur = words.slice(i).join(' '); break; }
      cur = words[i];
    }
    if (cur) out.push(cur);
    return out.slice(0, lines).map((l) => PX.fit(l, size, wt, max));
  },
  text(x, y, s, size, wt, fill, anchor, extra) {
    return '<text x="' + PX.n(x) + '" y="' + PX.n(y) + '" font-size="' + size + '"' + (wt >= 600 ? ' font-weight="600"' : '') +
      ' fill="' + fill + '"' + (anchor && anchor !== 'start' ? ' text-anchor="' + anchor + '"' : '') + (extra || '') + '>' + PX.esc(s) + '</text>';
  },
  /* a run of text pieces on one baseline: [{ t, size, wt, fill, gap }] */
  run(x, y, parts, halo) {
    let out = '', cx = x;
    parts.forEach((p) => {
      if (!p || !p.t) return;
      cx += p.gap || 0;
      out += PX.text(cx, y, p.t, p.size, p.wt, p.fill, null, halo ? ' stroke="' + halo + '" stroke-width="5" stroke-linejoin="round" paint-order="stroke"' : '');
      cx += PX.tw(p.t, p.size, p.wt);
    });
    return out;
  },
  runW(parts) { return parts.filter((p) => p && p.t).reduce((a, p) => a + (p.gap || 0) + PX.tw(p.t, p.size, p.wt), 0); },
  rect(x, y, w, h, rx, fill, extra) { return '<rect x="' + PX.n(x) + '" y="' + PX.n(y) + '" width="' + PX.n(Math.max(0, w)) + '" height="' + PX.n(h) + '"' + (rx ? ' rx="' + rx + '"' : '') + ' fill="' + fill + '"' + (extra || '') + '/>'; },
  line(x1, y1, x2, y2, stroke, w, extra) { return '<line x1="' + PX.n(x1) + '" y1="' + PX.n(y1) + '" x2="' + PX.n(x2) + '" y2="' + PX.n(y2) + '" stroke="' + stroke + '" stroke-width="' + w + '"' + (extra || '') + '/>'; },
  /* a bar with a rounded end where it ends inside the chart and a square end where the chart cuts it */
  bar(x1, x2, y, h, r, fill, cutL, cutR, extra) {
    const w = Math.max(2, x2 - x1);
    const rl = cutL ? 0 : Math.min(r, w / 2), rr = cutR ? 0 : Math.min(r, w / 2);
    const X2 = x1 + w, Y2 = y + h;
    const d = 'M' + PX.n(x1 + rl) + ' ' + PX.n(y) + 'H' + PX.n(X2 - rr) + (rr ? 'Q' + PX.n(X2) + ' ' + PX.n(y) + ' ' + PX.n(X2) + ' ' + PX.n(y + rr) : '') +
      'V' + PX.n(Y2 - rr) + (rr ? 'Q' + PX.n(X2) + ' ' + PX.n(Y2) + ' ' + PX.n(X2 - rr) + ' ' + PX.n(Y2) : '') +
      'H' + PX.n(x1 + rl) + (rl ? 'Q' + PX.n(x1) + ' ' + PX.n(Y2) + ' ' + PX.n(x1) + ' ' + PX.n(Y2 - rl) : '') +
      'V' + PX.n(y + rl) + (rl ? 'Q' + PX.n(x1) + ' ' + PX.n(y) + ' ' + PX.n(x1 + rl) + ' ' + PX.n(y) : '') + 'Z';
    return '<path d="' + d + '" fill="' + fill + '"' + (extra || '') + '/>';
  },
  /* the status icon, centered: a circle with a check (on track), a triangle with ! (at risk), a circle with × (off
     track), a ring with a dash (no score yet), a dashed ring (tentative). Shape and glyph carry it without colour. */
  icon(tone, cx, cy, s, pal) {
    const r = s / 2, k = s / 16, sw = PX.n(1.9 * k);
    const c = (fill, extra) => '<circle cx="' + PX.n(cx) + '" cy="' + PX.n(cy) + '" r="' + PX.n(r) + '" fill="' + fill + '"' + (extra || '') + '/>';
    const p = (d, stroke) => '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/>';
    const P = (x, y) => PX.n(cx + x * k) + ' ' + PX.n(cy + y * k);
    if (tone === 'ok') return c(pal.ok) + p('M' + P(-3.6, 0.2) + 'L' + P(-1.1, 2.8) + 'L' + P(3.8, -2.6), pal.onDark);
    if (tone === 'done') return '<rect x="' + PX.n(cx - r + 0.6 * k) + '" y="' + PX.n(cy - r + 0.6 * k) + '" width="' + PX.n(s - 1.2 * k) + '" height="' + PX.n(s - 1.2 * k) + '" rx="' + PX.n(3.4 * k) + '" fill="' + pal.ok + '"/>' +
      p('M' + P(-4.4, -0.4) + 'L' + P(-2, 2) + 'L' + P(1.2, -1.6) + 'M' + P(-0.6, 0.6) + 'L' + P(0.8, 2) + 'L' + P(4.6, -2.2), pal.onDark);
    if (tone === 'warn') {
      return '<path d="M' + P(0, -7.6) + 'L' + P(8, 6.6) + 'L' + P(-8, 6.6) + 'Z" fill="' + pal.warn + '" stroke="' + pal.warn + '" stroke-width="' + PX.n(1.4 * k) + '" stroke-linejoin="round"/>' +
        p('M' + P(0, -2.6) + 'L' + P(0, 1.6), pal.warnGlyph) + '<circle cx="' + PX.n(cx) + '" cy="' + PX.n(cy + 4.2 * k) + '" r="' + PX.n(1.15 * k) + '" fill="' + pal.warnGlyph + '"/>';
    }
    if (tone === 'bad') return c(pal.bad) + p('M' + P(-2.9, -2.9) + 'L' + P(2.9, 2.9) + 'M' + P(2.9, -2.9) + 'L' + P(-2.9, 2.9), pal.onDark);
    if (tone === 'tent') return '<circle cx="' + PX.n(cx) + '" cy="' + PX.n(cy) + '" r="' + PX.n(r - 0.9 * k) + '" fill="' + pal.bg + '" stroke="' + pal.accent + '" stroke-width="' + PX.n(1.7 * k) + '" stroke-dasharray="' + PX.n(2.6 * k) + ' ' + PX.n(2 * k) + '"/>';
    return '<circle cx="' + PX.n(cx) + '" cy="' + PX.n(cy) + '" r="' + PX.n(r - 0.9 * k) + '" fill="' + pal.bg + '" stroke="' + pal.none + '" stroke-width="' + PX.n(1.7 * k) + '"/>' + p('M' + P(-3, 0) + 'L' + P(3, 0), pal.none);
  },
  /* a milestone diamond: done (filled, status green), ahead (open), overdue (filled red), tentative (hatched) */
  /* a milestone's diamond; an external one's inside a second outline (December 15, E-2 A) */
  diamond(state, cx, cy, s, pal, ext) { return PX.diamond0(state, cx, cy, s, pal) + (ext ? PX.ring(cx, cy, s, pal) : ''); },
  ring(cx, cy, s, pal) {
    const h = s / 2 + Math.max(3.5, s * 0.26);
    const pts = PX.n(cx) + ',' + PX.n(cy - h) + ' ' + PX.n(cx + h) + ',' + PX.n(cy) + ' ' + PX.n(cx) + ',' + PX.n(cy + h) + ' ' + PX.n(cx - h) + ',' + PX.n(cy);
    return '<polygon points="' + pts + '" fill="none" stroke="' + pal.ink + '" stroke-width="' + (s > 14 ? 1.8 : 1.5) + '" stroke-linejoin="round"/>';
  },
  diamond0(state, cx, cy, s, pal) {
    const h = s / 2;
    const pts = PX.n(cx) + ',' + PX.n(cy - h) + ' ' + PX.n(cx + h) + ',' + PX.n(cy) + ' ' + PX.n(cx) + ',' + PX.n(cy + h) + ' ' + PX.n(cx - h) + ',' + PX.n(cy);
    const poly = (fill, stroke, extra) => '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2" stroke-linejoin="round"' + (extra || '') + '/>';
    if (state === 'done') return poly(pal.ok, pal.ok);
    if (state === 'overdue') return poly(pal.bad, pal.bad) + (pal.bw ? '<circle cx="' + PX.n(cx) + '" cy="' + PX.n(cy) + '" r="2" fill="#FFFFFF"/>' : '');
    if (state === 'tent') return poly('url(#pxTent)', pal.accent, ' stroke-dasharray="3 2"');
    return poly(pal.bg, pal.ink2);
  },
  defs(pal) {
    const font = (w) => '@font-face{font-family:"PX Instrument Sans";font-weight:' + w + ';src:url(data:font/woff2;base64,' + PEX_FONT[w] + ') format("woff2")}';
    const pat = (id, bg, fg, ang, w, gap, extra) => '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="' + (w + gap) + '" height="' + (w + gap) + '" patternTransform="rotate(' + ang + ')">' +
      '<rect width="' + (w + gap) + '" height="' + (w + gap) + '" fill="' + bg + '"/><rect width="' + w + '" height="' + (w + gap) + '" fill="' + fg + '"' + (extra || '') + '/></pattern>';
    let d = '<defs><style>' + font(400) + font(600) + 'text{font-family:"PX Instrument Sans","Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;font-kerning:normal}</style>';
    d += pat('pxSlip', pal.badT, pal.bw ? '#5A5A5A' : pal.bad, 45, pal.bw ? 1.4 : 3, pal.bw ? 4 : 5, pal.bw ? '' : ' opacity=".55"');
    d += pat('pxTent', pal.accentT, pal.accent, 135, 2, 5, pal.bw ? '' : ' opacity=".5"');
    /* black and white: at risk hatched one way, off track both ways; on track solid grey */
    d += pat('pxWarnBW', '#FFFFFF', '#3A3A3A', 45, 1.6, 3.4);
    d += '<pattern id="pxBadBW" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><rect width="5" height="5" fill="#FFFFFF"/><rect width="1.6" height="5" fill="#2A2A2A"/><rect width="5" height="1.6" fill="#2A2A2A"/></pattern>';
    return d + '</defs>';
  },
  svg(w, h, body, pal, title) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(w) + '" height="' + Math.round(h) + '" viewBox="0 0 ' + Math.round(w) + ' ' + Math.round(h) + '" role="img" aria-label="' + PX.esc(title) + '">' +
      '<title>' + PX.esc(title) + '</title>' + PX.defs(pal) + '<rect width="100%" height="100%" fill="' + pal.bg + '"/>' + body + '</svg>';
  }
};

/* ---------------------------------------------------------------- the time axis (whole quarters) */
function pexQStart(d) { const t = F.dateOf(d); return PX.day(Date.UTC(t.getUTCFullYear(), Math.floor(t.getUTCMonth() / 3) * 3, 1)); }
function pexQNext(d) { const t = F.dateOf(d); return PX.day(Date.UTC(t.getUTCFullYear(), Math.floor(t.getUTCMonth() / 3) * 3 + 3, 1)); }
function pexMonthYear(d) { const t = F.dateOf(d); return F.MON[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); }
function pexSpanMY(a, b) {
  if (!PGT.fin(a) || !PGT.fin(b)) return '';
  const A = pexMonthYear(a), B = pexMonthYear(b);
  if (A === B) return A;
  const ta = F.dateOf(a), tb = F.dateOf(b);
  return ta.getUTCFullYear() === tb.getUTCFullYear() ? F.MON[ta.getUTCMonth()] + ' to ' + B : A + ' to ' + B;
}
function pexAxis(lo, hi, x0, x1) {
  const a = pexQStart(lo), b = pexQNext(hi);
  const X = (d) => x0 + (d - a) / (b - a) * (x1 - x0);
  const qs = [], ms = [];
  for (let q = a, i = 0; q < b && i < 40; i++) {
    const t = F.dateOf(q), nx = pexQNext(q);
    qs.push({ day: q, next: nx, label: 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1) + ' ' + t.getUTCFullYear(), short: 'Q' + (Math.floor(t.getUTCMonth() / 3) + 1), year: t.getUTCFullYear(), jan: t.getUTCMonth() === 0 });
    for (let m = 0; m < 3; m++) { const md = PX.day(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + m, 1)); ms.push({ day: md, label: F.MON[F.dateOf(md).getUTCMonth()], first: m === 0 }); }
    q = nx;
  }
  return { lo: a, hi: b, X: X, qs: qs, ms: ms };
}

/* ---------------------------------------------------------------- what the Gantt holds, for the image */
function pexTone(C, ctx, entity, id) { return PGT.TONE[PGT.band(C, ctx, entity, id)] || 'none'; }
function pexTent(P, entity, id) { try { return PTG.status(P, entity, id); } catch (e) { return 'committed'; } }
function pexOwners(rec) {
  const o = rec && (Array.isArray(rec.owner) ? rec.owner : rec.owner ? [rec.owner] : Array.isArray(rec.owners) ? rec.owners : []);
  return (o || []).filter(Boolean).map((e) => F.name(e));
}
function pexScopeText(C, ctx) {
  const P = ctx.P, f = ctx.f || {}, S = C.state;
  const bits = [];
  const nm = (list, id) => { const r = (list || []).find((x) => x.id === id); return r ? (r.name || id) : id; };
  if (f.init) { const i0 = (P.initiatives || []).find((x) => x.id === f.init); if (i0) bits.push(nm(P.divisions, i0.divisionId)); }   // Export timeline: its division
  if (f.unit) bits.push(nm(P.units, f.unit));
  if (f.picks && f.picks.length) bits.push(pexPicksText(P, f.picks));
  if (f.div) bits.push(nm(P.divisions, f.div));
  if (f.prod) bits.push(nm(P.products, f.prod));
  if (f.q) bits.push(F.q(f.q) + ' objectives');
  if (f.status) bits.push(F.bandWord(PGT.TONE[f.status] || 'none').toLowerCase() + ' work');
  const w = ctx.pexWhole ? null : PGT.window(C, ctx);
  if (ctx.pexWhole) bits.push('its whole timeline');   // Export timeline (X-3 A)
  else if (w) bits.push(w.from === w.to ? F.q(w.from) : F.q(w.from) + ' to ' + F.q(w.to));
  if (S.pg_active && !ctx.pexWhole) bits.push('active work only');
  return bits;   // empty: the whole plan
}

/* ---------------------------------------------------------------- what it covers (December 11, the picks)
   A tree, Division › Product › Model: the divisions with work in the plan, their products, their products' models.
   Nothing ticked: everything the Gantt shows. A tick on a product or a model narrows its branch to it (the most
   specific tick wins): Electrolyzer and Tera 25-30-R5 ticked is Electrolyzer's Tera 25-30-R5 work only. The picks
   stand in for the Gantt's Division and Product filters; its Unit, Quarter and Status filters, Timeframe and Active
   only still apply. */
function pexTree(P, unit) {
  const out = [];
  (P.divisions || []).slice().sort(K.byOrder).filter((d) => (P.initiatives || []).some((i) => i.divisionId === d.id))
    .filter((d) => !unit || RD.unitIdOfDivision(d.id, P) === unit).forEach((d) => {   // the Gantt's Unit filter still applies
    out.push({ key: 'd:' + d.id, depth: 0, name: d.name || d.id, parent: null });
    (P.products || []).filter((p) => p.divisionId === d.id).sort(K.byOrder).forEach((p) => {
      out.push({ key: 'p:' + p.id, depth: 1, name: p.name || p.id, parent: 'd:' + d.id });
      (P.models || []).filter((m) => m.productId === p.id).sort(K.byOrder).forEach((m) => {
        out.push({ key: 'm:' + m.id, depth: 2, name: m.name || m.id, parent: 'p:' + p.id });
      });
    });
  });
  return out;
}
/* the ticks that count: each one with no tick under it (a tick the plan no longer has counts for nothing) */
function pexEff(tree, picks) {
  const node = {}, on = {};
  tree.forEach((n) => { node[n.key] = n; });
  (picks || []).forEach((k) => { on[k] = 1; });
  const under = (k, anc) => { let n = node[k]; while (n && n.parent) { if (n.parent === anc) return true; n = node[n.parent]; } return false; };
  return tree.filter((n) => on[n.key] && !tree.some((x) => on[x.key] && under(x.key, n.key))).map((n) => n.key);
}
/* does a goal fall under the ticks that count: its own model, product or division (an objective's, else its
   initiative's; a milestone's is its initiative's) */
function pexIn(P, eff) {
  const set = {}; eff.forEach((k) => { set[k] = 1; });
  const ini = {}; (P.initiatives || []).forEach((i) => { ini[i.id] = i; });
  const test = (div, rec) => {
    if (!eff.length) return true;
    const m = RD.effModel(rec, P), p = RD.effProduct(rec, P);
    return !!((m && set['m:' + m]) || (p && set['p:' + p]) || (div && set['d:' + div]));
  };
  return {
    obj: (o) => test(o.divisionId, o),
    init: (i) => test(i.divisionId, i),
    ms: (m) => RD.msInitIds(m).some((iid) => { const i = ini[iid]; return test(i ? i.divisionId : null, iid === m.initiativeId ? m : Object.assign({}, m, { initiativeId: iid })); })   // in any of its initiatives (December 16)
  };
}
/* the picks' names, in the tree's order: "Tera 25-30-R5 and Business Development" */
function pexPicksText(P, eff) {
  const names = pexTree(P).filter((n) => eff.indexOf(n.key) >= 0).map((n) => n.name);
  return names.length > 3 ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more' : F.list(names);
}
/* the Gantt's filters as picks: its product, else its division; and as a key, to tell when they change */
function pexFromGantt(f) { return f && f.prod ? ['p:' + f.prod] : f && f.div ? ['d:' + f.div] : []; }
function pexGanttKey(f) { return (f && f.div ? f.div : '') + '|' + (f && f.prod ? f.prod : ''); }

/* where a bar's words go: inside it on one or two lines when they fit, else just past its end (or before its start
   near the right edge), wrapped to two lines. fp1..fp2 is the room the bar and its words take on their row. */
function pexPlace(it, x0, x1, T) {
  const kB = T.kB || 1, k2 = T.k2 || 1;   // the bar's words over their usual 16 and 14 (a held minimum raises them)
  const inner = it.bx2 - it.bx1 - 28 - it.iconW;
  const nameW = PX.tw(it.name, T.bar, 600);
  let lines = null;
  if (inner >= 90 * kB) {
    if (nameW <= inner) lines = [it.name];
    else {
      const wl = PX.wrap2(it.name, T.bar, 600, inner);
      if (wl.length === 2 && PX.tw(wl[0], T.bar, 600) <= inner && PX.tw(wl[1], T.bar, 600) <= inner && !(T.held && /…$/.test(wl[1]))) lines = wl;
    }
  }
  /* a dates line too long for the bar: the words go beside it (a held layout never trims them) */
  if (lines && it.line2 && PX.tw(it.line2, T.bar2, 400) > inner + 4 && (inner < 200 || T.held)) lines = null;
  if (lines) {
    it.inside = true; it.lines = lines; it.tx = it.bx1 + 18; it.maxText = inner;
    it.fp1 = it.bx1; it.fp2 = Math.max(it.bx2, it.sx2);
  } else {
    const after = Math.max(it.bx2, it.sx2) + 12;
    /* two lines of up to 380px, or narrower where neither side has that much room (a narrow custom shape); held, a
       third line rather than a name cut short */
    const roomR = x1 + 40 - after - it.iconW, roomL = it.bx1 - 12 - it.iconW - x0;
    const wrapW = Math.min(380 * kB, Math.max(160 * kB, roomR, roomL));
    let ln = PX.wrap2(it.name, T.bar, 600, wrapW).map((t) => PX.fit(t, T.bar, 600, wrapW));
    if (T.held && ln.some((t) => /…$/.test(t))) ln = PX.wrap(it.name, T.bar, 600, wrapW, 3);
    const tW = Math.max.apply(null, ln.map((t) => PX.tw(t, T.bar, 600)).concat([it.line2 ? Math.min(wrapW, PX.tw(it.line2, T.bar2, 400)) : 0, it.line3 ? Math.min(wrapW, PX.tw(it.line3, T.bar2, 400)) : 0]));
    it.inside = false; it.lines = ln; it.maxText = wrapW;
    if (after + it.iconW + tW <= x1 + 40 || it.bx1 - 12 - it.iconW - tW < x0) {
      it.tx = after; it.fp1 = it.bx1; it.fp2 = after + it.iconW + tW;
    } else {
      it.tx = it.bx1 - 12 - it.iconW - tW; it.fp1 = it.tx; it.fp2 = Math.max(it.bx2, it.sx2);
    }
  }
  it.h = (T.bt || 21) * kB + (it.lines.length - 1) * 18 * kB + (it.line2 ? 19 * k2 : 0) + (it.line3 ? (T.held && !it.line2 ? 19 : 18) * k2 : 0) + (T.bb || 9);   // held, owners in a given-way line's place
  return it;
}

/* milestone labels: each label right of its diamond or else left of it, on tracks, so no two touch. Up to four tracks,
   the fewest that hold them all, found by search. Past four (December 15: an initiative with many milestones close
   together, whose labels were drawn over each other on the third track), as many as it takes, each label in turn on
   the first track with room: on an empty track left of its diamond when it fits there, so the next can sit right of
   its own, else right of it; on a track in use, right of its diamond, else left. Along a track, labels keep their
   dates' order. A label with no room either side even on a track of its own falls: the caller cuts it. */
function pexMsTracks(items, xL, xR, k) {
  k = k || 1;   // the milestones' words over their usual 15
  const span = (it, side) => { const g = (it.ext ? 19 : 14) * k, p = (it.ext ? 13 : 10) * k; return side === 'R' ? [it.x - p, it.x + g + it.w] : [it.x - g - it.w, it.x + p]; };   // an external one's outline needs more room
  const room = (iv, side) => !((side === 'R' && iv[1] > xR) || (side === 'L' && iv[0] < xL));
  const clear = (track, iv) => !track.some((v) => !(iv[1] + 12 <= v[0] || iv[0] >= v[1] + 12));
  for (let maxT = 1; maxT <= 4; maxT++) {
    const tracks = [];
    for (let t = 0; t < maxT; t++) tracks.push([]);
    const asg = [];
    const ok = (function dfs(i) {
      if (i === items.length) return true;
      const it = items[i];
      for (let t = 0; t < maxT; t++) {
        for (const side of ['R', 'L']) {
          const iv = span(it, side);
          if (!room(iv, side) || !clear(tracks[t], iv)) continue;
          tracks[t].push(iv); asg[i] = { t: t, side: side };
          if (dfs(i + 1)) return true;
          tracks[t].pop();
        }
      }
      return false;
    })(0);
    if (ok) return asg;
  }
  const tracks = [], asg = [];
  items.forEach((it, i) => {
    let sides = ['R', 'L'].filter((sd) => room(span(it, sd), sd));
    if (!sides.length) { asg.fell = true; sides = ['R']; }   // no room either side: the caller cuts its name and places them again
    for (let t = 0; ; t++) {
      if (t === tracks.length) tracks.push([]);
      const order = tracks[t].length ? sides : sides.slice().reverse();
      const sd = order.find((x) => clear(tracks[t], span(it, x)));
      if (sd) { tracks[t].push(span(it, sd)); asg[i] = { t: t, side: sd }; return; }
    }
  });
  return asg;
}

/* ================================================================ the general image: a roadmap of lanes */
function pexGeneral(C, ctx, o, pal, frame) {
  const P = ctx.P, td = ctx.today, fin = PGT.fin, S = C.state;
  /* the Gantt's Milestones chip off (December 17, G-1 A): the image leaves them out too, unless ticked in this dialog */
  const G = PEX.msOff(C) ? Object.assign({}, o.general, { ms: false }) : o.general;
  const M = PEX.model(C, ctx);
  const notes = [];
  /* the objectives the Gantt shows (any grouping), each once */
  const objN = {}, initN = {};
  (function walk(list) {
    list.forEach((n) => {
      if (!n.synthetic && !n.ptr) {
        if (n.entity === 'objective' && !objN[n.rec.id]) objN[n.rec.id] = n;
        else if (n.entity === 'initiative') initN[n.rec.id] = n;
      }
      walk(n.kids || []);
    });
  })(M.roots);
  let nTentOut = 0;
  const TM = G.tent === true ? 'in' : G.tent === false ? 'out' : G.tent;   // 'out', 'in', or 'only' (December 11: tentative goals only)
  const keepTent = (entity, id) => {
    const st = pexTent(P, entity, id);
    if (st === 'dropped') return TM !== 'only' && !!S.pg_showDropped;
    if (st === 'tentative') { if (TM === 'out') { nTentOut++; return false; } return true; }
    return TM !== 'only';
  };
  const qWin = M.qWin;
  const inWin = (vals) => !qWin || vals.filter(fin).some((v) => v >= qWin.lo && v <= qWin.hi);
  /* lanes: an initiative the Gantt shows, or one whose objectives it shows */
  const laneIds = [];
  const addLane = (id) => { if (id && laneIds.indexOf(id) < 0) laneIds.push(id); };
  Object.keys(initN).forEach(addLane);
  Object.keys(objN).forEach((id) => addLane(objN[id].rec.initiativeId));
  const divOrder = (P.divisions || []).slice().sort(K.byOrder).map((d) => d.id);
  /* the plan's order, with an initiative under another right after it (layered initiatives, December 16) */
  const initIdx = {}; let nIdx = 0;
  const putIdx = (i) => { if (initIdx[i.id] != null) return; initIdx[i.id] = nIdx++; RD.initChildren(P, i.id).forEach(putIdx); };
  (P.initiatives || []).filter((i) => !RD.initParentOf(P, i)).forEach(putIdx);
  (P.initiatives || []).forEach(putIdx);
  const initById = {}; (P.initiatives || []).forEach((i) => { initById[i.id] = i; });
  const lanes = [];
  laneIds.filter((id) => initById[id]).sort((a, b) => (divOrder.indexOf(initById[a].divisionId) - divOrder.indexOf(initById[b].divisionId)) || (initIdx[a] - initIdx[b])).forEach((id) => {
    const init = initById[id];
    const initSt = pexTent(P, 'initiative', id);
    /* tentative goals only: a committed initiative stays as the lane that holds its tentative objectives or milestones */
    if (TM === 'only' ? initSt === 'dropped' : !keepTent('initiative', id)) return;
    const objs = Object.keys(objN).map((k) => objN[k]).filter((n) => n.rec.initiativeId === id && keepTent('objective', n.rec.id));
    const mss = !G.ms ? [] : (P.milestones || []).filter((m) => RD.msInInit(m, id)).filter((m) => {   // each initiative it is in (December 16, S-1 A)
      if (typeof ctx.msMatch === 'function' && ctx.anyFilter && !ctx.msMatch(m)) return false;
      if (PGT.paused(P, m) && !S.pg_showPaused) return false;
      if (!keepTent('milestone', m.id)) return false;
      return inWin([m.plannedDate, M.casc.milestoneEffective[m.id], m.completedDate]);
    });
    const node = initN[id];
    const standalone = !objs.length && node && !(P.objectives || []).some((x) => x.initiativeId === id) && (TM !== 'only' || initSt === 'tentative');
    if (!objs.length && !mss.length && !standalone) return;
    lanes.push({ init: init, divId: init.divisionId, objs: objs, mss: mss, node: node, standalone: standalone });
  });
  if (nTentOut) notes.push(F.plural(nTentOut, 'tentative goal') + ' left out. Choose Include, under Tentative, to show them hatched.');
  /* the time span: everything drawn, and today, in whole quarters (the Timeframe pins it) */
  let lo = Infinity, hi = -Infinity;
  const span = (a, b) => { if (fin(a)) lo = Math.min(lo, a); if (fin(b)) hi = Math.max(hi, b); };
  lanes.forEach((l) => {
    l.objs.forEach((n) => { span(n.g.ds, n.g.de); if (G.slip && n.g.slip > 0 && fin(n.g.pe)) span(null, n.g.pe); });
    l.mss.forEach((m) => { const e = M.casc.milestoneEffective[m.id]; [m.plannedDate, e, m.completedDate].forEach((v) => span(v, v)); });
    if (l.standalone && l.node) span(l.node.g.ds, l.node.g.de);
  });
  if (G.today) span(td, td);
  if (!isFinite(lo)) { lo = td; hi = td + 90; }
  if (qWin) { lo = qWin.qlo; hi = qWin.qhi; }

  /* ---- layout, in design units: 1920 wide, or a custom shape's width (its label column narrower, to 240) ---- */
  const W = frame.layoutW || frame.width || 1920, PADX = 72, LABW = Math.max(240, Math.min(360, Math.round(W * 0.19))), GAP = 30;   // Fill lays it out at another width
  const x0 = PADX + LABW + GAP, x1 = W - PADX;
  const ax = pexAxis(lo, hi, x0, x1);
  const X = (d) => ax.X(Math.max(ax.lo, Math.min(ax.hi, d)));
  const cut = (d, side) => side === 'l' ? d < ax.lo : d > ax.hi;
  const body = [], over = [], under = [];
  const boxes = [];   // where each bar, its words, each diamond and each milestone label are drawn (test/pex.js)
  /* the minimum held (pexHold): frame.floor is the minimum in drawing units at the page's own width; laid out at W, the
     floor is that times W over it. Words under it rise to it; larger words keep their size, and every offset tied to
     a word's size moves with it. frame.tight closes up the spacing; frame.give leaves words out: 1 the lanes' spans,
     2 the milestones' dates, 4 each bar's second line (status words and dates). Without them, as before. */
  const FL = frame.floor ? frame.floor * W / (frame.width || W) : 0, GV = frame.give || 0, TG = !!frame.tight;
  const fz = (b) => Math.max(b, FL);
  const T = { name: fz(19), sub: fz(15), bar: fz(16), bar2: fz(14), ms: fz(15), held: !!(FL || frame.held) };
  T.kB = T.bar / 16; T.k2 = T.bar2 / 14;
  T.bt = TG ? 17 : 21; T.bb = Math.max(TG ? 6 : 9, 0.3 * T.bar);   // a bar's first baseline below its top, and its foot: closer when tight, never under 0.3 of its words' size
  const kN = T.name / 19, kS = T.sub / 15, kM = T.ms / 15;
  const SUB_GAP = TG ? 4 : 8, MS_H = (TG ? 22 : 30) * kM, LANE_PAD = TG ? 6 : 20, LANE_TOP = TG ? 3 : 10;
  let dropped = 0, msFell = false;   // what giving way left out (bits as frame.give, 8: the bars' lines held dates only); a milestone label with no room
  const cutLanes = [], cutLate = [];   // names cut short, in the order they're drawn: the lanes' names, then each lane's milestones and bars
  const counts = { ok: 0, warn: 0, bad: 0, none: 0, done: 0, tent: 0 };
  const has = { slip: false, msDone: false, msAhead: false, msOver: false, tent: false, done: false };
  /* each lane's objectives as bars, packed into rows so no bar or its words touch another */
  const laneVM = lanes.map((l) => {
    const items = l.objs.slice().sort((a, b) => (a.g.ds - b.g.ds) || (a.g.de - b.g.de)).map((n) => {
      const g = n.g, rec = n.rec;
      const tst = pexTent(P, 'objective', rec.id);
      const tent = tst === 'tentative';
      const ended = g.ended && fin(g.ended.endedDay) ? g.ended : null;
      let tone = tent ? 'tent' : pexTone(C, ctx, 'objective', rec.id);
      let word = PEX_WORD[tone];
      if (ended && ended.status !== 'abandoned') { tone = 'done'; word = ended.status === 'continued' ? 'Continued' : 'Done'; }
      else if (ended) { tone = 'none'; word = 'Stopped'; }
      const slipping = G.slip && !tent && !ended && g.slip > 0 && fin(g.pe);
      const dates = ended ? 'closed ' + F.day(ended.endedDay) : slipping ? 'now ends ' + F.day(g.pe) + ', planned ' + F.day(g.de) : F.day(g.ds) + ' to ' + F.day(g.de);
      const tentRec = tent ? (PTG.of(P, 'objective', rec.id) || {}).rec : null;
      const line2w = [G.status ? word : '', tent && tentRec && fin(tentRec.decideBy) ? 'decide by ' + F.day(tentRec.decideBy) : dates].filter(Boolean).join(', ');
      if ((GV & 4) && line2w) dropped |= G.status ? 4 : 12;
      const line2 = (GV & 4) ? '' : line2w;
      const line3 = G.owners ? pexOwners(rec).join(', ') : '';   // owners stay: giving the second line way, they take its place
      if (tone === 'done') counts.done++; else counts[tone]++;
      if (slipping) has.slip = true;
      if (tent) has.tent = true;
      if (ended && tone === 'done') has.done = true;
      const bx1 = X(g.ds), bx2 = Math.max(X(g.de), bx1 + 6);
      const sx2 = slipping ? X(g.pe) : bx2;
      const name = M.nameOf(rec);
      return pexPlace({ n: n, rec: rec, g: g, tone: tone, word: word, tent: tent, slipping: slipping, name: name, line2: line2, line3: line3, bx1: bx1, bx2: bx2, sx2: sx2,
        iconW: G.status ? 26 * T.kB : 0, cutL: cut(g.ds, 'l'), cutR: cut(slipping ? g.pe : g.de, 'r') }, x0, x1, T);
    });
    /* pack the bars into rows: a bar and its words never touch another's; a row is as tall as its tallest bar */
    const rows = [];
    items.forEach((it) => {
      let r = ctx.pexInit ? -1 : rows.findIndex((rw) => rw.end + 16 <= it.fp1);   // Export timeline: one objective a row (X-4 A)
      if (r < 0) { rows.push({ end: -Infinity, h: 0 }); r = rows.length - 1; }
      rows[r].end = it.fp2; rows[r].h = Math.max(rows[r].h, it.h); it.row = r;
    });
    if (l.standalone && l.node) {
      /* an initiative with no objectives: its own span, as one bar */
      const g = l.node.g, tone = pexTone(C, ctx, 'initiative', l.init.id);
      counts[tone]++;
      const it = pexPlace({ standaloneBar: true, tone: tone, word: PEX_WORD[tone], name: F.day(g.ds) + ' to ' + F.day(g.de), line2: G.status && !(GV & 4) ? PEX_WORD[tone] : '', bx1: X(g.ds), bx2: X(g.de), sx2: X(g.de),
        iconW: G.status ? 26 * T.kB : 0, cutL: cut(g.ds, 'l'), cutR: cut(g.de, 'r') }, x0, x1, T);
      if ((GV & 4) && G.status) dropped |= 4;
      it.row = rows.length; rows.push({ end: it.fp2, h: it.h });
      items.push(it);
    }
    /* milestones on tracks above the bars: a label goes right of its diamond, else left, else on the next track */
    const msItems = l.mss.map((m) => {
      const eff = M.casc.milestoneEffective[m.id];
      const byDate = m.completedDate != null;
      const done = byDate || (typeof RD.milestoneAchieved === 'function' && RD.milestoneAchieved(m, ctx.em));
      const tent = pexTent(P, 'milestone', m.id) === 'tentative';
      const when = byDate ? m.completedDate : (done || tent || !fin(eff)) ? m.plannedDate : eff;
      const overdue = !done && !tent && fin(m.plannedDate) && m.plannedDate < td;
      const state = tent ? 'tent' : done ? 'done' : overdue ? 'overdue' : 'ahead';
      if (state === 'done') has.msDone = true; else if (state === 'overdue') has.msOver = true; else if (state === 'ahead') has.msAhead = true; else has.tent = true;
      const late = !done && !tent && fin(eff) && fin(m.plannedDate) && eff > m.plannedDate + 3;
      const dateT = byDate ? 'reached ' + F.day(when) : done ? 'reached early, due ' + F.day(m.plannedDate) : overdue ? 'was due ' + F.day(m.plannedDate) : late ? F.day(when) + ', planned ' + F.day(m.plannedDate) : F.day(when);
      if ((GV & 2) && dateT) dropped |= 2;
      if (m.external) has.msExt = true;
      const dateX = m.external ? 'by ' + (m.partner || 'a partner') + (dateT ? ', ' + dateT : '') : dateT;   // external milestones (December 15)
      const parts = [{ t: m.name || m.id, size: T.ms, wt: 600, fill: pal.ink }].concat((GV & 2) ? [] : [{ t: dateX, size: T.ms, wt: 400, fill: pal.muted, gap: 8 * kM }]);
      return { m: m, ext: !!m.external, x: X(when), state: state, parts: parts, w: PX.runW(parts), out: cut(when, 'l') || cut(when, 'r') };
    }).filter((it) => !it.out).sort((a, b) => a.x - b.x);
    let asg = pexMsTracks(msItems, x0 - 8, W - PADX + 8, kM);
    if (asg.fell) {   // a label with no room either side of its diamond, even on a track of its own: its name, cut to the wider side's room
      msFell = true;
      msItems.forEach((it) => {
        const g = (it.ext ? 19 : 14) * kM, room = Math.max(W - PADX + 8 - (it.x + g), it.x - g - (x0 - 8)) - 2;
        if (it.w <= room) return;
        it.parts = [Object.assign({}, it.parts[0], { t: PX.fit(it.parts[0].t, it.parts[0].size, 600, room) })];
        it.w = PX.runW(it.parts);
        if (/…$/.test(it.parts[0].t)) it.cutName = it.parts[0].t;
      });
      asg = pexMsTracks(msItems, x0 - 8, W - PADX + 8, kM);
    }
    asg.forEach((a, i) => { const it = msItems[i], g = (it.ext ? 19 : 14) * kM; it.track = a.t; it.lx = a.side === 'R' ? it.x + g : it.x - g - it.w; });
    const nTracks = msItems.length ? Math.max.apply(null, msItems.map((it) => it.track)) + 1 : 0;
    /* the lines 30 apart, 22 with the spacing closed up. There an external one's outline, 13 above and below its
       middle, can reach what's on the next line (December 15): a line sits lower by what keeps 2 between anything on
       it and anything on the line above that it meets across (a label 11 above its middle and 6 below, a diamond 9,
       an outline 13), and no lower; 30 apart never needs it. msX: each line's drop past the usual, in the
       milestones' units */
    const marks = (t) => [].concat.apply([], msItems.filter((it) => it.track === t).map((it) => { const h = it.ext ? 13 : 9; return [{ x1: it.lx, x2: it.lx + it.w, up: 11, down: 6 }, { x1: it.x - h * kM, x2: it.x + h * kM, up: h, down: h }]; }));
    const msX = [];
    let drop = 0;
    for (let t = 0; t < nTracks; t++) {
      if (t) marks(t - 1).forEach((a) => marks(t).forEach((b) => { if (b.x1 < a.x2 + 2 && a.x1 < b.x2 + 2) drop = Math.max(drop, msX[t - 1] + a.down + b.up + 2 - (TG ? 22 : 30)); }));
      msX.push(drop);
    }
    const msArea = nTracks * MS_H + (nTracks ? msX[nTracks - 1] : 0) * kM;   // the milestones' lines, with their drops
    const labelLines = PX.wrap(l.init.name || l.init.id, T.name, 600, LABW - 8, 2);
    labelLines.forEach((t) => { if (/…$/.test(t)) cutLanes.push({ kind: 'a lane name', t: t }); });
    const span = pexSpanMY(l.node ? l.node.g.ds : null, l.node ? (fin(l.node.g.pe) && G.slip ? Math.max(l.node.g.de, l.node.g.pe) : l.node.g.de) : null);
    if ((GV & 1) && span) dropped |= 1;
    const sub = (GV & 1) ? '' : span;
    const labelH = labelLines.length * 25 * kN + (sub ? 24 * kS : 0);
    const nRows = rows.length;
    const rowY = []; let acc = 0; rows.forEach((rw) => { rowY.push(acc); acc += rw.h + SUB_GAP; });
    const trackH = msArea + (nTracks && nRows ? 4 : 0) + (nRows ? acc - SUB_GAP : 0);
    msItems.forEach((it) => { if (it.cutName) cutLate.push({ kind: 'a milestone name', t: it.cutName }); });
    items.forEach((it) => { if (it.rec) it.lines.forEach((t) => { if (/…$/.test(t)) cutLate.push({ kind: 'an objective name', t: t }); }); });
    return { l: l, items: items, ms: msItems, nTracks: nTracks, msX: msX, msArea: msArea, nRows: nRows, rowY: rowY, labelLines: labelLines, sub: sub, h: Math.max(labelH, trackH) + LANE_PAD };
  });

  /* header: the title keeps its size; the line under it and the counts hold a minimum's floor */
  const titleT = o.titleText;
  const kC = fz(18) / 18, kO = fz(15) / 15, kSub = fz(21) / 21;
  let y = TG ? 30 : 52;
  const top = [];
  /* how the objectives stand, counted: at the right of the title, or under it when the shape is too narrow */
  const sum = [];
  if (G.status) {
    [['ok', 'on track'], ['warn', 'at risk'], ['bad', 'off track'], ['none', 'not scored yet'], ['done', 'done'], ['tent', 'tentative']].forEach((p) => { if (counts[p[0]]) sum.push({ tone: p[0], t: counts[p[0]] + ' ' + p[1] }); });
  }
  const sumW = sum.reduce((a, it) => a + PX.tw(it.t, 18 * kC, 400) + 48 * kC, 0);
  const stack = sum.length > 0 && sumW > W - 2 * PADX - 420;
  const confW = o.conf ? PX.tw('Confidential', 15 * kO, 600) + 24 * kO : 0;
  const capW = stack ? W - 2 * PADX - (confW ? confW + 16 : 0) : W - 2 * PADX - (FL ? Math.max(560, sumW + 40) : 560);
  const titleD = PX.fit(titleT, 46, 600, capW);
  top.push(PX.text(PADX, y + 42, titleD, 46, 600, pal.ink));
  const subT = o.subText;
  const subD = PX.fit(subT, 21 * kSub, 400, stack ? W - 2 * PADX : capW);
  top.push(PX.text(PADX, y + 42 + 36 * kSub, subD, 21 * kSub, 400, pal.muted));
  const cutWords = [].concat(/…$/.test(titleD) && titleD !== String(titleT) ? [{ kind: 'the title', t: titleD }] : [], /…$/.test(subD) && subD !== String(subT) ? [{ kind: 'the line under the title', t: subD }] : [], cutLanes, cutLate);
  const nObj = counts.ok + counts.warn + counts.bad + counts.none + counts.done + counts.tent;
  if (stack) {
    let cx2 = PADX;
    const cy2 = y + 42 + 36 * kSub + 40 * kC;
    const lead = F.plural(nObj, 'objective') + ':';
    top.push(PX.text(cx2, cy2, lead, 18 * kC, 400, pal.muted)); cx2 += PX.tw(lead, 18 * kC, 400) + 18 * kC;
    sum.forEach((it) => { top.push(PX.icon(it.tone, cx2 + 9 * kC, cy2 - 6 * kC, 18 * kC, pal)); cx2 += 26 * kC; top.push(PX.text(cx2, cy2, it.t, 18 * kC, 400, pal.ink2)); cx2 += PX.tw(it.t, 18 * kC, 400) + 22 * kC; });
  } else {
    let sx = W - PADX;
    const sy = y + 42 + 36 * kSub - 2;
    for (let i = sum.length - 1; i >= 0; i--) {
      const w = PX.tw(sum[i].t, 18 * kC, 400);
      sx -= w;
      top.push(PX.text(sx, sy, sum[i].t, 18 * kC, 400, pal.ink2));
      sx -= 26 * kC;
      top.push(PX.icon(sum[i].tone, sx + 9 * kC, sy - 6 * kC, 18 * kC, pal));
      sx -= 22 * kC;
    }
    if (sum.length) top.push(PX.text(W - PADX, sy - 34 * Math.max(kC, kO), F.plural(nObj, 'objective') + ' on this roadmap', 15 * kO, 400, pal.muted, 'end'));
  }
  if (o.conf) {
    const cw = confW;
    top.push(PX.rect(W - PADX - cw, 30, cw, 28 * kO, 6, pal.bg, ' stroke="' + pal.bad + '" stroke-width="1.5"') + PX.text(W - PADX - cw / 2, 30 + 19 * kO, 'Confidential', 15 * kO, 600, pal.bw ? pal.ink : pal.bad, 'middle'));
  }
  y += 42 + 36 * kSub + (TG ? 12 : 22) + (stack ? 40 * kC : 0);
  /* the axis: quarters, and months when there's room */
  const kQ = fz(19) / 19, kMo = fz(15) / 15, kA = fz(14) / 14, kD = fz(17) / 17, kK = fz(15) / 15, kF = fz(14) / 14;
  const DIV_H = TG ? 28 * kD : 40 + 24 * (kD - 1), LG_GAP = TG ? 16 : 34, FR = TG ? 38 : 44, FT = TG ? 15 : 18;
  const axTop = y + (TG ? 10 : 30 * kA), axH = 24 * kQ + 30 * kMo;   // tight: no As of tag above the axis (the key names its line)
  const qW = (x1 - x0) / Math.max(1, ax.qs.length);
  const showMonths = qW >= 150 * kMo;
  const lanesTop = axTop + axH + 6;
  /* on a slide or page with room to spare, give each lane more air (never more than 48px) */
  if (frame.aspect && laneVM.length) {
    const nDiv = K.uniq(laneVM.map((lv) => lv.l.divId)).length;
    const natural = lanesTop + laneVM.reduce((a, lv) => a + lv.h, 0) + nDiv * DIV_H + 18 + LG_GAP - 18 + 36 * kK + FR * kF;
    const room = Math.round(W * frame.aspect) - natural;
    if (room > 0) { const add = Math.min(48, Math.floor(room * 0.7 / laneVM.length)); laneVM.forEach((lv) => { lv.h += add; lv.pad = add / 2; }); }
  }
  let ly = lanesTop;
  const laneRows = [];
  let lastDiv = null;
  laneVM.forEach((lv, i) => {
    if (lv.l.divId !== lastDiv) {
      lastDiv = lv.l.divId;
      const d = (P.divisions || []).find((x) => x.id === lv.l.divId);
      laneRows.push({ div: d ? d.name : lv.l.divId, y: ly, h: DIV_H, first: i === 0 });
      ly += DIV_H;
    }
    laneRows.push({ lane: lv, y: ly, h: lv.h });
    ly += lv.h;
  });
  const lanesBottom = ly;
  /* the bottom: the legend and where the image comes from */
  const legend = [];
  if (G.status) {
    const scored = ['ok', 'warn', 'bad', 'none'].some((k) => counts[k]);   // tentative goals only: no status to explain
    ['ok', 'warn', 'bad', 'none'].forEach((t) => { if (counts[t] || (t === 'ok' && scored)) legend.push({ kind: 'icon', tone: t, t: PEX_WORD[t] }); });
    if (has.done) legend.push({ kind: 'icon', tone: 'done', t: 'Done' });
  }
  if (has.msDone) legend.push({ kind: 'dia', st: 'done', t: 'Milestone reached' });
  if (has.msAhead) legend.push({ kind: 'dia', st: 'ahead', t: 'Milestone ahead' });
  if (has.msOver) legend.push({ kind: 'dia', st: 'overdue', t: 'Milestone overdue' });
  if (has.msExt) legend.push({ kind: 'diaExt', t: 'External: a partner delivers it' });
  if (has.slip) legend.push({ kind: 'slip', t: 'Running past the planned end' });
  if (has.tent) legend.push({ kind: 'tent', t: 'Tentative: not committed yet' });
  if (G.today && td >= ax.lo && td < ax.hi) legend.push({ kind: 'today', t: 'As of ' + F.day(td) });
  /* the legend's lines: one on a slide; more in a narrow shape, each item kept whole */
  const lgW = (it) => (it.kind === 'icon' ? (pal.bw ? 41 : 26) : it.kind === 'dia' ? 24 : it.kind === 'diaExt' ? 30 : it.kind === 'slip' || it.kind === 'tent' ? 38 : it.kind === 'today' ? 18 : 0) * kK + PX.tw(it.t, 15 * kK, 400) + 26 * kK;
  const lgHead = legend.length ? PX.tw('How to read it', 15 * kK, 600) + 22 * kK : 0;
  let lgLines = legend.length ? 1 : 0;
  (function () { let lx2 = PADX + lgHead; legend.forEach((it) => { const w2 = lgW(it); if (lx2 + w2 - 26 * kK > W - PADX && lx2 > PADX + lgHead) { lgLines++; lx2 = PADX + lgHead; } it.line = lgLines - 1; it.x = lx2; lx2 += w2; }); })();
  const lgExtra = Math.max(0, lgLines - 1) * 28 * kK;
  const footH = LG_GAP - 18 + 36 * kK + FR * kF + lgExtra;
  const natH = lanesBottom + 18 + footH;
  let H = frame.aspect ? Math.round(W * frame.aspect) : natH;
  let scale = 1;
  if (frame.aspect && natH > H) { scale = H / natH; if (scale < 0.97 && !frame.layoutW) notes.push('Shrunk to ' + Math.round(scale * 100) + '% to fit ' + frame.note + '. Fit the rows keeps the full size.'); }
  const HH = frame.aspect ? H / scale : natH;   // the drawing's own height before any shrinking
  const legendY = frame.aspect ? Math.min(HH - FR * kF - 22 * kK - lgExtra, lanesBottom + LG_GAP + 10 + 14 * (kK - 1)) : HH - FR * kF - 22 * kK - lgExtra;

  /* ---- draw ---- */
  /* quarter columns: the year's first quarter a touch darker; months as hairlines */
  ax.qs.forEach((q, i) => {
    const qx = ax.X(q.day);
    if (i > 0 || true) body.push(PX.line(qx, axTop, qx, lanesBottom, q.jan && i > 0 ? pal.yr : pal.line, 1));
    const label = qW >= 110 * kQ ? q.label : q.short + " '" + String(q.year).slice(2);
    body.push(PX.text(qx + 10, axTop + 24 * kQ, label, 19 * kQ, 600, pal.ink));
    if (showMonths) ax.ms.forEach((m) => { if (m.day >= q.day && m.day < q.next) { const mx = ax.X(m.day); if (!m.first) body.push(PX.line(mx, axTop + 24 * kQ + 10, mx, lanesBottom, pal.line3, 1)); body.push(PX.text(mx + 10, axTop + 24 * kQ + 26 * kMo, m.label, 15 * kMo, 400, pal.muted)); } });
  });
  body.push(PX.line(x1, axTop, x1, lanesBottom, pal.line, 1));
  body.push(PX.line(PADX, axTop + axH, x1, axTop + axH, pal.line, 1));
  /* lanes (the As of line sits under their bars) */
  const underAt = body.length;
  laneRows.forEach((r) => {
    if (r.div != null) {
      const dt = TG ? 3 : 6;
      body.push(PX.rect(PADX, r.y + dt, x1 - PADX, r.h - dt, 0, pal.band));
      body.push(PX.text(PADX + 14, r.y + dt + (TG ? 19 * kD : 24 + 18 * (kD - 1)), r.div, 17 * kD, 600, pal.ink2));
      return;
    }
    const lv = r.lane;
    if (!laneRows[laneRows.indexOf(r) - 1] || laneRows[laneRows.indexOf(r) - 1].div == null) body.push(PX.line(PADX, r.y, x1, r.y, pal.line2, 1));
    const lt = r.y + LANE_TOP + (lv.pad || 0);
    lv.labelLines.forEach((t, k) => body.push(PX.text(PADX + 14, lt + 20 * kN + k * 25 * kN, t, T.name, 600, pal.ink)));
    if (lv.sub) body.push(PX.text(PADX + 14, lt + 20 * kN + (lv.labelLines.length - 1) * 25 * kN + 7 * kN + 20 * kS, lv.sub, T.sub, 400, pal.muted));
    const top0 = r.y + LANE_TOP + (lv.pad || 0);
    lv.ms.forEach((it) => {
      const cy = top0 + it.track * MS_H + (TG ? 11 : 13) * kM + lv.msX[it.track] * kM;
      body.push(PX.diamond(it.state, it.x, cy, 17 * kM, pal, it.ext));
      over.push(PX.run(it.lx, cy + 5.5 * kM, it.parts, pal.bg));
      const dh = (it.ext ? 13 : 9) * kM;
      boxes.push({ kind: 'dia', id: it.m.id, x1: it.x - dh, x2: it.x + dh, y1: cy - dh, y2: cy + dh });
      boxes.push({ kind: 'ms', id: it.m.id, x1: it.lx, x2: it.lx + it.w, y1: cy - 11 * kM, y2: cy + 6 * kM, track: it.track });
    });
    const barsTop = top0 + lv.msArea + (lv.nTracks ? 4 : 0);
    lv.items.forEach((it) => {
      const by = barsTop + lv.rowY[it.row];
      const BH = T.held && !it.inside ? Math.min(it.h, T.bt * T.kB + T.bb) : it.h;   // held: words beside it, the bar one line tall
      const fill = pal.bw ? (it.tone === 'tent' ? 'url(#pxTent)' : '#FFFFFF')
        : it.tone === 'tent' ? 'url(#pxTent)' : (pal[(it.tone === 'done' ? 'ok' : it.tone) + 'T'] || pal.noneT);
      if (it.slipping) body.push(PX.bar(it.bx2 - 8, it.sx2, by, BH, 7, 'url(#pxSlip)', true, it.cutR, pal.bw ? ' stroke="' + pal.ink2 + '" stroke-width="1"' : ''));
      body.push(PX.bar(it.bx1, it.bx2, by, BH, 7, fill, it.cutL, it.slipping ? true : it.cutR, pal.bw ? ' stroke="' + pal.ink2 + '" stroke-width="1.2"' + (it.tone === 'tent' ? ' stroke-dasharray="4 3"' : '') : it.tone === 'tent' ? ' stroke="' + pal.accent + '" stroke-width="1.2" stroke-dasharray="4 3"' : ''));
      if (!it.cutL && it.tone !== 'tent') {
        const capW = pal.bw ? 9 : 5;
        const capFill = pal.bw ? ({ ok: '#1A1A1A', done: '#1A1A1A', warn: 'url(#pxWarnBW)', bad: 'url(#pxBadBW)' }[it.tone] || '#FFFFFF') : it.tone === 'done' ? pal.ok : (pal[it.tone] || pal.none);
        body.push(PX.bar(it.bx1, it.bx1 + capW, by, BH, pal.bw ? 0 : 0, capFill, true, true, pal.bw ? ' stroke="' + pal.ink2 + '" stroke-width="1.2"' : ''));
      }
      let tx = it.tx;
      if (it.iconW) { over.push(PX.icon(it.tone, tx + 9 * T.kB, by + (T.bt - 5.5) * T.kB, 18 * T.kB, pal)); tx += it.iconW; }
      it.lines.forEach((t, k) => over.push(PX.text(tx, by + T.bt * T.kB + k * 18 * T.kB, t, T.bar, 600, pal.ink)));
      const y2 = by + T.bt * T.kB + (it.lines.length - 1) * 18 * T.kB + 19 * T.k2;
      if (it.line2) over.push(PX.text(tx, y2, PX.fit(it.line2, T.bar2, 400, it.maxText), T.bar2, 400, pal.ink2));
      if (it.line3) over.push(PX.text(tx, it.line2 ? y2 + 18 * T.k2 : y2, PX.fit(it.line3, T.bar2, 400, it.maxText), T.bar2, 400, pal.muted));
      const tW = Math.max.apply(null, it.lines.map((t) => PX.tw(t, T.bar, 600)).concat([it.line2 ? PX.tw(PX.fit(it.line2, T.bar2, 400, it.maxText), T.bar2, 400) : 0, it.line3 ? PX.tw(PX.fit(it.line3, T.bar2, 400, it.maxText), T.bar2, 400) : 0]));
      const id = it.rec ? it.rec.id : 'span:' + lv.l.init.id;
      boxes.push({ kind: 'bar', id: id, x1: it.bx1, x2: Math.max(it.bx2, it.sx2), y1: by, y2: by + BH, tone: it.tone, slipping: !!it.slipping });
      boxes.push({ kind: 'text', id: id, inside: !!it.inside, x1: it.tx, x2: tx + tW, y1: by + 5, y2: by + it.h - 5, lines: it.lines.slice(), line2: it.line2 || '', wrapW: it.inside ? null : it.maxText });
    });
  });
  body.push(PX.line(PADX, lanesBottom, x1, lanesBottom, pal.line, 1));
  /* as of today: a dashed line under the bars, from below the axis, with its name above the axis */
  if (G.today && td >= ax.lo && td < ax.hi) {
    const tx = ax.X(td);
    const lab = 'As of ' + F.day(td), lw = PX.tw(lab, 14 * kA, 600) + 18 * kA;
    under.push(PX.line(tx, axTop + axH, tx, lanesBottom, pal.ink2, 1.5, ' stroke-dasharray="6 4"'));
    if (!TG) over.push(PX.line(tx, axTop - 6, tx, axTop + 2, pal.ink2, 1.5) + PX.rect(tx - lw / 2, axTop - 6 - 26 * kA, lw, 26 * kA, 13 * kA, pal.bg, ' stroke="' + pal.ink2 + '" stroke-width="1.2"') + PX.text(tx, axTop - 6 - 8 * kA, lab, 14 * kA, 600, pal.ink, 'middle'));
  }
  /* the legend: its lines, as laid out above */
  let lx = PADX;
  let lgy = legendY;
  if (legend.length) over.push(PX.text(lx, lgy + 6 * kK, 'How to read it', 15 * kK, 600, pal.ink2)), lx += PX.tw('How to read it', 15 * kK, 600) + 22 * kK;
  legend.forEach((it) => {
    lx = it.x; lgy = legendY + it.line * 28 * kK;
    if (it.kind === 'icon') {
      if (pal.bw) { over.push(PX.rect(lx, lgy - 10 * kK, 9 * kK, 20 * kK, 0, ({ ok: '#1A1A1A', done: '#1A1A1A', warn: 'url(#pxWarnBW)', bad: 'url(#pxBadBW)' }[it.tone] || '#FFFFFF'), ' stroke="' + pal.ink2 + '" stroke-width="1.2"')); lx += 15 * kK; }
      over.push(PX.icon(it.tone, lx + 9 * kK, lgy, 18 * kK, pal)); lx += 26 * kK;
    }
    else if (it.kind === 'dia') { over.push(PX.diamond(it.st, lx + 8 * kK, lgy, 15 * kK, pal)); lx += 24 * kK; }
    else if (it.kind === 'diaExt') { over.push(PX.diamond('ahead', lx + 11 * kK, lgy, 12 * kK, pal, true)); lx += 30 * kK; }
    else if (it.kind === 'slip') { over.push(PX.rect(lx, lgy - 9 * kK, 30 * kK, 18 * kK, 4, 'url(#pxSlip)', pal.bw ? ' stroke="' + pal.ink2 + '" stroke-width="1"' : '')); lx += 38 * kK; }
    else if (it.kind === 'tent') { over.push(PX.rect(lx, lgy - 9 * kK, 30 * kK, 18 * kK, 4, 'url(#pxTent)', ' stroke="' + pal.accent + '" stroke-width="1.2" stroke-dasharray="3 2"')); lx += 38 * kK; }
    else if (it.kind === 'today') { over.push(PX.line(lx + 6 * kK, lgy - 11 * kK, lx + 6 * kK, lgy + 11 * kK, pal.ink2, 1.5, ' stroke-dasharray="4 3"')); lx += 18 * kK; }
    over.push(PX.text(lx, lgy + 6 * kK, it.t, 15 * kK, 400, pal.ink2));
    lx += PX.tw(it.t, 15 * kK, 400) + 26 * kK;
  });
  over.push(PX.line(PADX, HH - FR * kF, W - PADX, HH - FR * kF, pal.line2, 1));
  over.push(PX.text(PADX, HH - FT * kF, o.footText, 14 * kF, 400, pal.muted));
  over.push(PX.text(W - PADX, HH - FT * kF, 'Celadyne Technologies', 14 * kF, 600, pal.ink2, 'end'));
  body.splice(underAt, 0, under.join(''));
  const inner = top.join('') + body.join('') + over.join('');
  const fill = pexFillFrame(frame, W, H, scale, notes);
  const content = fill.s !== 1 ? '<g transform="translate(' + PX.n((fill.w - W * fill.s) / 2) + ' 0) scale(' + Math.round(fill.s * 10000) / 10000 + ')">' + inner + '</g>' : inner;
  return { svg: PX.svg(fill.w, fill.h, content, pal, titleT), w: fill.w, h: fill.h, notes: notes, rows: laneVM.length, empty: !laneVM.length,
    boxes: boxes, scale: fill.s, natH: natH, layoutW: W, counts: counts, footH: footH, cutWords: cutWords, dropped: dropped, msFell: msFell,
    held: T.held ? { floor: FL, tight: TG, give: GV, beside: laneVM.reduce((a, lv) => a + lv.items.filter((it) => !it.inside).length, 0) } : null,
    cut: (inner.match(/…<\/text>/g) || []).length,   /* words cut short to fit: titles, names, labels */
    legend: legend.map((it) => it.t), axis: ax.qs.map((q) => q.label),
    lanes: laneVM.map((lv) => ({ id: lv.l.init.id, div: lv.l.divId, objs: lv.items.filter((it) => it.rec).map((it) => it.rec.id), ms: lv.ms.map((it) => it.m.id), rows: lv.nRows, tracks: lv.nTracks, top: laneRows.find((r) => r.lane === lv).y, bottom: laneRows.find((r) => r.lane === lv).y + lv.h })) };
}

/* the frame a drawing ends in. Fit (or Fit the rows): the drawing's own width, shrunk evenly if it must be. Fill: laid
   out at layoutW and drawn at the page's width, so the text scales by the page's width over the layout's. */
function pexFillFrame(frame, W, H, scale, notes) {
  if (!frame.layoutW) return { w: W, h: H, s: scale };
  const w = frame.width || W, s = scale * w / W;
  if (Math.abs(s - 1) >= 0.03) notes.push('Laid out to fill ' + frame.note + ': text at ' + Math.round(s * 100) + '% of its usual size.');
  return { w: w, h: Math.round(w * frame.aspect), s: s };
}

/* ================================================================ the technical image: the full Gantt with columns */
function pexTechnical(C, ctx, o, pal, frame) {
  const P = ctx.P, td = ctx.today, fin = PGT.fin, S = C.state;
  const Tq = o.technical;
  const M = PEX.model(C, ctx);
  const notes = [];
  /* the rows: the chosen detail (Collapse to), without what's unticked; boards show as their span only */
  const map = Tq.level === 'all' ? PGT.collapseMap(M, null) : PGT.collapseMap(M, Tq.level);
  const TT = Tq.tent === true ? 'in' : Tq.tent === false ? 'out' : Tq.tent;   // 'out', 'in', or 'only'
  const isTent = (n) => !n.synthetic && (n.entity === 'initiative' || n.entity === 'objective' || n.entity === 'milestone') && pexTent(P, n.entity, n.rec.id) === 'tentative';
  let tentKeep = null;
  const tentSelf = {};   // tentative, or under a tentative goal; the other rows kept are context (names and dates only)
  if (TT === 'only') {
    tentKeep = {};
    const mark = (n, under) => { const t = under || isTent(n); if (t) tentSelf[n.key] = true; let any = t; (n.kids || []).forEach((k) => { if (mark(k, t)) any = true; }); if (any) tentKeep[n.key] = true; return any; };
    M.roots.forEach((n) => mark(n, false));
  }
  const skip = (n) => {
    if (tentKeep && !tentKeep[n.key]) return true;
    if (n.synthetic) return false;
    const e = n.entity;
    if (!Tq.gates && (e === 'stagegate' || e === 'stagegateset')) return true;
    if (!Tq.steps && (e === 'milestonekr' || e === 'mstep')) return true;
    if (!Tq.boards && (e === 'board' || e === 'boardtile')) return true;
    if (TT === 'out' && (e === 'initiative' || e === 'objective' || e === 'milestone') && pexTent(P, e, n.rec.id) === 'tentative') return true;
    return false;
  };
  const rows = [];
  (function go(list) {
    list.forEach((n) => {
      if (skip(n)) return;
      rows.push(n);
      const st = n.entity === 'board' ? true : Object.prototype.hasOwnProperty.call(map, n.key) ? (map[n.key] === 'work' ? 'work' : !!map[n.key]) : false;
      if (st === false) go(n.kids || []);
      else if (st === 'work') go((n.kids || []).filter((k) => k.entity === 'objective'));
    });
  })(M.roots);
  let lo = Infinity, hi = -Infinity;
  rows.forEach((n) => {
    const g = n.g || {};
    if (n.synthetic) return;
    if (g.kind === 'bar') { if (fin(g.ds)) lo = Math.min(lo, g.ds); if (fin(g.de)) hi = Math.max(hi, g.de); if (Tq.slip && g.slip > 0 && fin(g.pe)) hi = Math.max(hi, g.pe); }
    else [g.planned, g.eff, g.actual].forEach((v) => { if (fin(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
  });
  if (Tq.today) { lo = Math.min(lo, td); hi = Math.max(hi, td); }
  if (!isFinite(lo)) { lo = td; hi = td + 90; }
  if (M.qWin) { lo = M.qWin.qlo; hi = M.qWin.qhi; }
  const W = frame.layoutW || frame.width || 2400, PADX = 56;   // 2400, or a custom shape's width (1800 at least); Fill lays it out at another
  /* columns: name, owner, start, end, slip, score, status; then the chart */
  const cols = Tq.cols ? [
    { k: 'owner', t: 'Owner', w: 150 }, { k: 'start', t: 'Start', w: 112 }, { k: 'end', t: 'End', w: 112 },
    { k: 'slip', t: 'Slip', w: 64, r: true }, { k: 'score', t: 'Score', w: 60, r: true }, { k: 'status', t: 'Status', w: 120 }
  ] : [];
  const NAMEW = Tq.cols ? 480 : 620;
  let cx = PADX + NAMEW + 16;
  cols.forEach((c) => { c.x = cx; cx += c.w + 12; });
  const x0 = cx + 20, x1 = W - PADX;
  const ax = pexAxis(lo, hi, x0, x1);
  const X = (d) => ax.X(Math.max(ax.lo, Math.min(ax.hi, d)));
  const ROW = 30, GRP = 36, DIV = 34;
  const body = [], over = [], under = [];
  let y = 56;
  const titleT = o.titleText;
  const top = [];
  top.push(PX.text(PADX, y + 38, titleT, 40, 600, pal.ink));
  top.push(PX.text(PADX, y + 38 + 34, o.subText, 19, 400, pal.muted));
  const facts = [];
  const nObj = rows.filter((n) => n.entity === 'objective').length, nMs = rows.filter((n) => n.entity === 'milestone').length, nG = rows.filter((n) => n.entity === 'stagegate').length;
  if (nObj) facts.push(F.plural(nObj, 'objective'));
  if (nMs) facts.push(F.plural(nMs, 'milestone'));
  if (nG) facts.push(F.plural(nG, 'stage-gate'));
  top.push(PX.text(W - PADX, y + 38 + 34, facts.join(', '), 17, 400, pal.ink2, 'end'));
  if (o.conf) {
    const cw = PX.tw('Confidential', 15, 600) + 24;
    top.push(PX.rect(W - PADX - cw, y + 4, cw, 28, 6, pal.bg, ' stroke="' + pal.bad + '" stroke-width="1.5"') + PX.text(W - PADX - cw / 2, y + 23, 'Confidential', 15, 600, pal.bw ? pal.ink : pal.bad, 'middle'));
  }
  y += 38 + 34 + 40;
  const axTop = y, axH = 54;
  const qW = (x1 - x0) / Math.max(1, ax.qs.length);
  /* header row: column names under the axis band */
  body.push(PX.rect(PADX, axTop, W - 2 * PADX, axH, 0, pal.band));
  body.push(PX.text(PADX + 12, axTop + 34, M.custom ? 'Objectives, by ' + (M.dims || []).join(', ') : 'Plan, by unit, division and initiative', 14, 600, pal.muted));
  cols.forEach((c) => body.push(PX.text(c.r ? c.x + c.w : c.x, axTop + 34, c.t, 14, 600, pal.muted, c.r ? 'end' : null)));
  let ry = axTop + axH;
  const rowsTop = ry;
  const vm = rows.map((n) => {
    const h = n.synthetic ? GRP : n.entity === 'division' ? DIV : ROW;
    const r = { n: n, y: ry, h: h };
    ry += h;
    return r;
  });
  const rowsBottom = ry;
  const legendNeeded = { gates: rows.some((n) => n.entity === 'stagegate'), ms: rows.some((n) => n.entity === 'milestone' || n.entity === 'mstep'), slip: false, derived: false, tent: false, tfill: false };
  ax.qs.forEach((q, i) => {
    const qx = ax.X(q.day);
    body.push(PX.line(qx, axTop, qx, rowsBottom, q.jan && i > 0 ? pal.yr : pal.line, 1));
    body.push(PX.text(qx + 8, axTop + 21, qW >= 90 ? q.label : q.short, 14, 600, pal.ink));
    ax.ms.forEach((m) => { if (m.day >= q.day && m.day < q.next) { const mx = ax.X(m.day); if (!m.first) body.push(PX.line(mx, axTop + 28, mx, rowsBottom, pal.line3, 1)); if (qW >= 150) body.push(PX.text(mx + 6, axTop + 44, m.label, 12.5, 400, pal.muted)); } });
  });
  body.push(PX.line(x1, axTop, x1, rowsBottom, pal.line, 1));
  const underAt = body.length;
  const cell = (c, text, fill, wt) => { if (!c) return ''; return PX.text(c.r ? c.x + c.w : c.x, 0, PX.fit(text, 14, wt || 400, c.w), 14, wt || 400, fill || pal.ink2, c.r ? 'end' : null); };
  const colBy = {}; cols.forEach((c) => { colBy[c.k] = c; });
  vm.forEach((r, i) => {
    const n = r.n, g = n.g || {}, rec = n.rec || {};
    const midY = r.y + r.h / 2;
    const tb = midY + 5;
    if (n.synthetic) body.push(PX.rect(PADX, r.y, W - 2 * PADX, r.h, 0, pal.band));
    else if (n.entity === 'division') body.push(PX.rect(PADX, r.y, W - 2 * PADX, r.h, 0, pal.line3));
    body.push(PX.line(PADX, r.y + r.h, W - PADX, r.h + r.y, pal.line3, 1));
    const ent = n.synthetic ? 'group' : n.entity;
    const indent = PADX + 12 + n.depth * 18;
    const name = n.synthetic ? n.label : M.nameOf(rec);
    let tag = '';
    if (ent === 'stagegate') tag = M.gateLabel(rec);
    else if (ent === 'milestonekr') tag = 'KR';
    else if (ent === 'mstep') tag = 'KR-M' + rec.__krm;
    else if (ent === 'board') tag = 'Board';
    let nx = indent;
    const tent = !n.synthetic && (ent === 'initiative' || ent === 'objective' || ent === 'milestone') && pexTent(P, ent, rec.id) === 'tentative';
    const ctxRow = !!tentKeep && !n.synthetic && !tentSelf[n.key];   // tentative goals only: a row above them, for its name and dates
    let tone = 'none';
    if (!n.synthetic && (ent === 'division' || ent === 'initiative' || ent === 'objective' || ent === 'milestone')) tone = pexTone(C, ctx, ent, rec.id);
    else if (n.synthetic) tone = n.tone || 'none';
    if (ent === 'milestone' || ent === 'mstep') { const xr = ent === 'milestone' && !!rec.external; over.push(PX.diamond(tent ? 'tent' : 'ahead', nx + (xr ? 8 : 5), midY, 10, pal, xr)); nx += xr ? 22 : 16; }
    else if (ent === 'stagegate') { over.push(PX.rect(nx, midY - 5, 10, 10, 2, pal.bg, ' stroke="' + pal.ink2 + '" stroke-width="1.5"')); nx += 16; }
    if (tag) { const tw = PX.tw(tag, 11.5, 600) + 12; over.push(PX.rect(nx, midY - 9.5, tw, 19, 5, pal.line2) + PX.text(nx + 6, midY + 4, tag, 11.5, 600, pal.ink2)); nx += tw + 8; }
    const nwt = n.synthetic || ent === 'division' || ent === 'initiative' ? 600 : ent === 'objective' ? 600 : 400;
    over.push(PX.text(nx, tb, PX.fit(name, 14.5, nwt, PADX + NAMEW - nx), 14.5, nwt, ent === 'mstep' || ent === 'stagegate' || ent === 'milestonekr' || ent === 'board' ? pal.ink2 : pal.ink));
    /* the columns */
    if (cols.length && !n.synthetic) {
      const own = pexOwners(rec);
      const isBar = g.kind === 'bar';
      const start = isBar ? g.ds : null, end = isBar ? g.de : (fin(g.planned) ? g.planned : null);
      let slipD = null;
      const reachedNoDate = ent === 'milestone' && !fin(g.actual) && rec.completedDate == null && typeof RD.milestoneAchieved === 'function' && RD.milestoneAchieved(rec, ctx.em);
      if (isBar && g.slip > 0 && !tent) slipD = g.slip;
      else if (!isBar && fin(g.planned) && !reachedNoDate) { const ref = fin(g.actual) ? g.actual : g.eff; if (fin(ref) && ref - g.planned > 0) slipD = ref - g.planned; }
      let score = null;
      try {
        if (ent === 'objective') score = RD.rollupObjective(rec.id, P, ctx.em);
        else if (ent === 'initiative') { const ip = ISCORE.of(C, rec.id, P, ctx.em, ctx.today); score = ip ? ip.score : RD.rollupInitiative(rec.id, P, ctx.em); }   // its leading score (December 15)
        else if (ent === 'division') score = RD.rollupDivision(rec.id, P, ctx.em);
        else if (ent === 'milestone') score = RD.milestoneScore(rec.id, ctx.em);
      } catch (e) { score = null; }
      const put = (k, t, fill, wt) => { const c = colBy[k]; if (c) over.push(cell(c, t, fill, wt).replace(' y="0"', ' y="' + PX.n(tb) + '"')); };
      put('owner', ent === 'milestone' && rec.external ? (rec.partner || 'A partner') : own.length ? own.join(', ') : '');   // an external milestone's partner (December 15)
      put('start', fin(start) ? F.dayY(start) : '');
      put('end', fin(end) ? F.dayY(end) : '');
      put('slip', slipD && !ctxRow ? '+' + slipD + ' d' : '', pal.badInk, 600);
      put('score', fin(score) && !ctxRow ? F.score(score) + '%' : '');
      if (colBy.status && !ctxRow && (ent === 'division' || ent === 'initiative' || ent === 'objective' || ent === 'milestone')) {
        const t2 = tent ? 'tent' : tone, c = colBy.status;
        over.push(PX.icon(t2, c.x + 8, midY, 15, pal) + PX.text(c.x + 22, tb, PEX_WORD[t2], 14, 400, pal.ink2));
      }
    }
    /* the marks, in the Gantt's own grammar */
    const col = (t) => (t === 'tent' ? pal.accent : pal[t] || pal.none);
    if (n.synthetic) {
      if (fin(g.ds) && fin(g.de)) body.push(PX.bar(X(g.ds), X(g.de), midY - 4, 8, 4, 'none', false, false, ' stroke="' + pal.faint + '" stroke-width="1.5" stroke-dasharray="5 3"'));
    } else if (g.kind === 'bar') {
      const t2 = tent ? 'tent' : (ctxRow || ent === 'milestonekr' || ent === 'board' || ent === 'boardtile') ? 'none' : tone;
      const c = col(t2);
      const bh = ent === 'division' ? 16 : g.set ? 10 : 16;
      const bx1 = X(g.ds), bx2 = Math.max(X(g.de), bx1 + 3);
      if (g.slip > 0 && fin(g.pe) && !tent && !ctxRow && Tq.slip) { legendNeeded.slip = true; body.push(PX.bar(X(fin(g.slipFrom) ? g.slipFrom : g.de) - 4, X(g.pe), midY - bh / 2, bh, 4, pal.bw ? 'url(#pxBadBW)' : pal.bad, true, g.pe > ax.hi, pal.bw ? ' stroke="#333" stroke-width="1"' : ' opacity=".85"')); }
      const fill = t2 === 'tent' ? 'url(#pxTent)' : pal.bw ? ({ ok: pal.okT, warn: 'url(#pxWarnBW)', bad: 'url(#pxBadBW)' }[t2] || pal.noneT) : c;
      if (g.derived && (ent === 'objective' || ent === 'initiative')) legendNeeded.derived = true;
      if (t2 === 'tent') legendNeeded.tent = true;
      body.push(PX.bar(bx1, bx2, midY - bh / 2, bh, 4, fill, g.ds < ax.lo, g.de > ax.hi, (pal.bw || t2 === 'tent' ? '' : ' fill-opacity=".3"') + ' stroke="' + c + '" stroke-width="1.5"' + (g.derived || g.set ? ' stroke-dasharray="5 3"' : '')));
      /* an initiative scored by its targets (December 15, I-4 B): filled to its target score, with a tick at today when it
         has planned dates and today falls within them, as on the Gantt */
      const ipx = ent === 'initiative' && !tent && !ctxRow ? ISCORE.of(C, rec.id, P, ctx.em, ctx.today) : null;
      if (ISCORE.byTargets(ipx) && fin(g.ds) && fin(g.de) && g.de > g.ds) {
        legendNeeded.tfill = true;
        const fx2 = X(g.ds + (g.de - g.ds) * K.clamp(ipx.target, 0, 100) / 100);
        if (fx2 > bx1 + 1) body.push(PX.rect(bx1, midY - bh / 2, fx2 - bx1, bh, 4, pal.bw ? pal.ink2 : c, ''));
        if (ipx.dated && ctx.today >= g.ds && ctx.today <= g.de) body.push(PX.rect(X(ctx.today) - 2, midY - bh / 2 - 3, 4, bh + 6, 1.5, pal.bg, '') + PX.rect(X(ctx.today) - 1, midY - bh / 2 - 3, 2, bh + 6, 1, pal.ink, ''));
      }
      if (ent === 'objective' && g.ended && fin(g.ended.endedDay)) body.push(PX.rect(X(g.ended.endedDay) - 1.5, midY - 11, 3, 22, 1.5, g.ended.status === 'abandoned' ? pal.bad : g.ended.status === 'continued' ? pal.ink2 : pal.ok));
    } else if (fin(g.planned)) {
      const isGate = !!g.gate;
      const st = isGate ? (g.state || 'pending') : ent === 'mstep' ? (g.msStatus === 'done' ? 'passed' : g.msStatus === 'overdue' ? 'overdue' : 'pending') : PGT.msDia(ctx, rec);
      const reached = ent === 'milestone' && !fin(g.actual) && rec.completedDate == null && typeof RD.milestoneAchieved === 'function' && RD.milestoneAchieved(rec, ctx.em);
      const mark = fin(g.actual) ? g.actual : (fin(g.eff) && !reached && !tent) ? g.eff : g.planned;
      const px = X(g.planned), ex = X(mark);
      const fillOf = { passed: pal.ok, done: pal.ok, 'passed-late': pal.warn, overdue: pal.bad, pending: pal.bg };
      const s = isGate ? 11 : 13;
      const shape = (cx, fill, stroke, dash) => isGate
        ? PX.rect(cx - s / 2, midY - s / 2, s, s, 2, fill, ' stroke="' + stroke + '" stroke-width="1.6"' + (dash ? ' stroke-dasharray="3 2" fill-opacity="0"' : ''))
        : '<polygon points="' + PX.n(cx) + ',' + PX.n(midY - s / 2) + ' ' + PX.n(cx + s / 2) + ',' + PX.n(midY) + ' ' + PX.n(cx) + ',' + PX.n(midY + s / 2) + ' ' + PX.n(cx - s / 2) + ',' + PX.n(midY) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"' + (dash ? ' stroke-dasharray="3 2" fill-opacity="0"' : '') + '/>';
      if (Math.abs(ex - px) > 1) {
        body.push(PX.line(Math.min(px, ex), midY, Math.max(px, ex), midY, pal.muted, 2, ' opacity=".55"'));
        over.push(shape(px, 'none', pal.muted, true));
      }
      const fill = tent ? 'url(#pxTent)' : pal.bw ? ({ passed: '#1A1A1A', done: '#1A1A1A', 'passed-late': 'url(#pxWarnBW)', overdue: 'url(#pxBadBW)' }[st] || pal.bg) : (fillOf[st] || pal.bg);
      const stroke = tent ? pal.accent : pal.bw ? '#1A1A1A' : (st === 'pending' ? pal.ink2 : fillOf[st]);
      over.push(shape(ex, fill, stroke, false));
      if (ent === 'milestone' && rec.external) { over.push(PX.ring(ex, midY, s, pal)); legendNeeded.ext = true; }
    }
  });
  body.push(PX.line(PADX, rowsBottom, W - PADX, rowsBottom, pal.line, 1));
  if (Tq.today && td >= ax.lo && td < ax.hi) {
    const tx = ax.X(td);
    under.push(PX.line(tx, axTop + axH, tx, rowsBottom, pal.ink2, 1.5, ' stroke-dasharray="6 4"'));
    const lab = 'As of ' + F.day(td), lw = PX.tw(lab, 13, 600) + 16;
    over.push(PX.line(tx, axTop - 5, tx, axTop + 2, pal.ink2, 1.5) + PX.rect(tx - lw / 2, axTop - 28, lw, 23, 11.5, pal.bg, ' stroke="' + pal.ink2 + '" stroke-width="1.2"') + PX.text(tx, axTop - 12, lab, 13, 600, pal.ink, 'middle'));
  }
  /* the legend: two lines, the marks the image uses */
  const lg1 = [], lg2 = [];
  if (!tentKeep) ['ok', 'warn', 'bad', 'none'].forEach((t) => lg1.push({ k: 'icon', tone: t, t: PEX_WORD[t] }));   // tentative goals only: no status shown but Tentative
  lg1.push({ k: 'bar', t: 'Planned dates' });
  if (legendNeeded.derived || rows.some((n) => n.synthetic || n.entity === 'division' || n.entity === 'stagegateset' || n.entity === 'milestonekr')) lg1.push({ k: 'bar', dash: true, t: 'Dashed: dates worked out from the work under it' });
  if (legendNeeded.slip) lg1.push({ k: 'slip', t: 'Slip past the planned end' });
  if (legendNeeded.tent) lg1.push({ k: 'tent', t: 'Tentative' });
  if (Tq.today) lg1.push({ k: 'today', t: 'As of ' + F.day(td) });
  if (legendNeeded.ms) lg2.push({ k: 'mk', t: 'Milestone: planned (dashed), then done or forecast' });
  if (legendNeeded.ext) lg2.push({ k: 'ext', t: 'External milestone: a partner delivers it' });
  if (legendNeeded.tfill) lg2.push({ k: 'tfill', t: 'Initiative with targets: filled to its target score, ticked at today' });
  if (legendNeeded.gates) {
    lg2.push({ k: 'sq', st: 'passed', t: 'Stage-gate passed' }, { k: 'sq', st: 'passed-late', t: 'Passed late' }, { k: 'sq', st: 'overdue', t: 'Overdue' }, { k: 'sq', st: 'pending', t: 'Pending' });
  }
  const footH = 150;
  const natH = rowsBottom + 30 + footH;
  let H = frame.aspect ? Math.round(W * frame.aspect) : natH;
  let scale = 1;
  if (frame.aspect && natH > H) { scale = H / natH; if (scale < 0.97 && !frame.layoutW) notes.push('Shrunk to ' + Math.round(scale * 100) + '% to fit ' + frame.note + '. Fit the rows keeps the full size.'); }
  const HH = frame.aspect ? H / scale : natH;
  const drawLg = (items, ly) => {
    let lx = PADX;
    items.forEach((it) => {
      if (it.k === 'icon') { over.push(PX.icon(it.tone, lx + 8, ly, 15, pal)); lx += 22; }
      else if (it.k === 'bar') { over.push(PX.rect(lx, ly - 7, 30, 14, 4, pal.bw ? pal.noneT : pal.faint, (pal.bw ? '' : ' fill-opacity=".3"') + ' stroke="' + pal.muted + '" stroke-width="1.5"' + (it.dash ? ' stroke-dasharray="5 3"' : ''))); lx += 38; }
      else if (it.k === 'slip') { over.push(PX.rect(lx, ly - 7, 24, 14, 3, pal.bw ? 'url(#pxBadBW)' : pal.bad, pal.bw ? ' stroke="#333"' : ' opacity=".85"')); lx += 32; }
      else if (it.k === 'tent') { over.push(PX.rect(lx, ly - 7, 30, 14, 4, 'url(#pxTent)', ' stroke="' + pal.accent + '" stroke-width="1.2" stroke-dasharray="3 2"')); lx += 38; }
      else if (it.k === 'today') { over.push(PX.line(lx + 5, ly - 10, lx + 5, ly + 10, pal.ink2, 1.5, ' stroke-dasharray="4 3"')); lx += 16; }
      else if (it.k === 'tfill') { over.push(PX.rect(lx, ly - 7, 30, 14, 4, pal.bw ? pal.okT : pal.ok, (pal.bw ? '' : ' fill-opacity=".3"') + ' stroke="' + (pal.bw ? pal.ink2 : pal.ok) + '" stroke-width="1.5"') + PX.rect(lx, ly - 7, 18, 14, 4, pal.bw ? pal.ink2 : pal.ok, '') + PX.rect(lx + 10, ly - 10, 4, 20, 1.5, pal.bg, '') + PX.rect(lx + 11, ly - 10, 2, 20, 1, pal.ink, '')); lx += 38; }
      else if (it.k === 'ext') { over.push(PX.diamond('ahead', lx + 9, ly, 10, pal, true)); lx += 26; }
      else if (it.k === 'mk') { over.push('<polygon points="' + (lx + 7) + ',' + (ly - 6.5) + ' ' + (lx + 13.5) + ',' + ly + ' ' + (lx + 7) + ',' + (ly + 6.5) + ' ' + (lx + 0.5) + ',' + ly + '" fill="none" stroke="' + pal.muted + '" stroke-width="1.5" stroke-dasharray="3 2"/>' + PX.line(lx + 14, ly, lx + 34, ly, pal.muted, 2, ' opacity=".55"') + '<polygon points="' + (lx + 41) + ',' + (ly - 6.5) + ' ' + (lx + 47.5) + ',' + ly + ' ' + (lx + 41) + ',' + (ly + 6.5) + ' ' + (lx + 34.5) + ',' + ly + '" fill="' + pal.ok + '" stroke="' + pal.ok + '" stroke-width="1.5"/>'); lx += 56; }
      else if (it.k === 'sq') { const f = pal.bw ? ({ passed: '#1A1A1A', 'passed-late': 'url(#pxWarnBW)', overdue: 'url(#pxBadBW)' }[it.st] || pal.bg) : ({ passed: pal.ok, 'passed-late': pal.warn, overdue: pal.bad }[it.st] || pal.bg); over.push(PX.rect(lx, ly - 6, 12, 12, 2, f, ' stroke="' + (it.st === 'pending' || pal.bw ? pal.ink2 : f) + '" stroke-width="1.6"')); lx += 20; }
      over.push(PX.text(lx, ly + 5, it.t, 14, 400, pal.ink2));
      lx += PX.tw(it.t, 14, 400) + 24;
    });
  };
  body.splice(underAt, 0, under.join(''));
  /* the key sits under the rows, as on the general image: a tall shape's spare room stays above the foot */
  drawLg(lg1, rowsBottom + 72);
  if (lg2.length) drawLg(lg2, rowsBottom + 104);
  over.push(PX.line(PADX, HH - 54, W - PADX, HH - 54, pal.line2, 1));
  over.push(PX.text(PADX, HH - 24, o.footText, 14, 400, pal.muted));
  over.push(PX.text(W - PADX, HH - 24, 'Celadyne Technologies', 14, 600, pal.ink2, 'end'));
  const inner = top.join('') + body.join('') + over.join('');
  const fill = pexFillFrame(frame, W, H, scale, notes);
  const content = fill.s !== 1 ? '<g transform="translate(' + PX.n((fill.w - W * fill.s) / 2) + ' 0) scale(' + Math.round(fill.s * 10000) / 10000 + ')">' + inner + '</g>' : inner;
  return { svg: PX.svg(fill.w, fill.h, content, pal, titleT), w: fill.w, h: fill.h, notes: notes, rows: rows.length, empty: !rows.length,
    scale: fill.s, natH: natH, layoutW: W, cut: (inner.match(/…<\/text>/g) || []).length, keys: rows.map((n) => n.key), axis: ax.qs.map((q) => q.label), legend: lg1.concat(lg2).map((it) => it.t) };
}

/* ================================================================ files */
/* CRC-32 for the PNG chunk written below */
const PEX_CRC = (function () {
  const t = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); }
  return t;
})();
function pexCrc(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = PEX_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/* a PNG's dpi: a pHYs chunk right after IHDR (a canvas writes none), so a slide or a document places the picture at
   its size: a Letter page at 11 × 8.5 in, a slide at 13.33 × 7.5 in. Bytes in, bytes out; anything that isn't a PNG
   comes back as it was. */
function pexDpi(bytes, dpi) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!bytes || bytes.length < 33 || sig.some((b, i) => bytes[i] !== b)) return bytes;
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);   // 'pHYs'
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;   // pixels per metre, x and y
  dv.setUint32(17, pexCrc(chunk.subarray(4, 17)));
  /* the end of IHDR: 8 bytes of signature, then its length, type, 13 bytes of data and its CRC */
  const at = 8 + 12 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(8);
  const out = new Uint8Array(bytes.length + 21);
  out.set(bytes.subarray(0, at), 0); out.set(chunk, at); out.set(bytes.subarray(at), at + 21);
  return out;
}

/* ================================================================ the namespace */
/* ---------------------------------------------------------------- Export timeline (December 15)
   An initiative's own image, opened from its details on the Gantt (X-1 A): only it and what sits under it. Its
   dates: its whole timeline (X-2 A, the first choice), which lifts the Gantt's Timeframe, Quarter filter and Active
   only (X-3 A), or the Gantt's timeframe, as the Gantt shows it. The Status filter and the paused, tentative and
   dropped settings apply either way; the Unit, Division and Product filters don't (it is one initiative). For a
   general audience each objective has a row of its own (X-4 A). claude/timeline-export-external-milestones.md */
/* one initiative and every initiative under it (December 16, I-4 A): their objectives, their work and their milestones */
function pexInitCtx(C, ctx, ini) {
  const P = ctx.P, id = ini.id, whole = ini.dates === 'whole';
  const br = RD.initBranch(P, id);
  const f2 = Object.assign({}, ctx.f || {}, { unit: '', div: '', prod: '', picks: [], init: id }, whole ? { q: '' } : {});
  const base = typeof ctx.matchFor === 'function' ? ctx.matchFor(f2) : ctx;
  const objMatch = (x) => !!x && !!br[x.initiativeId] && (!base.objMatch || base.objMatch(x));
  const initMatch = (i) => !!i && !!br[i.id] && (!base.initMatch || base.initMatch(i));
  const msMatch = (m) => !!m && RD.msInitIds(m).some((x) => br[x]) && (!base.msMatch || base.msMatch(m));
  const initHasMatch = (i) => { if (!i || !br[i.id]) return false; const os = (P.objectives || []).filter((x) => x.initiativeId === i.id); return os.length ? os.some(objMatch) : initMatch(i); };
  return Object.assign({}, ctx, { f: f2, anyFilter: true, objMatch: objMatch, initMatch: initMatch, initHasMatch: initHasMatch, msMatch: msMatch, pexPicks: [], pexInit: id, pexWhole: whole });
}
function pexInitRec(P, o) { return (P.initiatives || []).find((x) => x.id === o.init.id) || { id: o.init.id, name: o.init.id }; }
/* its title until one is typed: the initiative's name (", full Gantt" for a technical audience) */
function pexInitDef(P, o) { const n = pexInitRec(P, o).name || o.init.id; return o.aud === 'technical' ? n + ', full Gantt' : n; }
function pexInitScope(P, o) {
  const nSub = Object.keys(RD.initBranch(P, o.init.id)).length - 1;   // the initiatives under it come too (December 16, I-4 A)
  return 'Only “' + (pexInitRec(P, o).name || o.init.id) + '”' + (nSub ? ' and the ' + F.plural(nSub, 'initiative') + ' under it: their objectives, their work and their milestones.' : ': its objectives, their work and its milestones.') + ' The Gantt’s Status filter and its paused and tentative settings still apply.';
}
/* what a choice of dates holds: its objectives and milestones, and the months its rows run */
function pexInitCount(C, ctx, o, dates) {
  const M = PEX.model(C, pexInitCtx(C, ctx, { id: o.init.id, dates: dates }));
  const fin = PGT.fin, seen = {};
  let no = 0, nm = 0, lo = Infinity, hi = -Infinity;
  (function walk(l) {
    l.forEach((n) => {
      if (!n.synthetic && !n.ptr && n.rec && !seen[n.key]) {
        seen[n.key] = 1;
        if (n.entity === 'objective') no++;
        else if (n.entity === 'milestone') nm++;
        if (n.entity === 'initiative' || n.entity === 'objective' || n.entity === 'milestone') {
          const g = n.g || {};
          [g.ds, g.de, g.pe, g.planned, g.eff, g.actual].forEach((v) => { if (fin(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
        }
      }
      walk(n.kids || []);
    });
  })(M.roots);
  return { no: no, nm: nm, lo: isFinite(lo) ? lo : null, hi: isFinite(hi) ? hi : null };
}
/* What it covers, for one initiative: its name, where it sits, its Dates and what each holds */
function pexInitVM(C, ctx, o) {
  const P = ctx.P, ini = pexInitRec(P, o), fin = PGT.fin;
  const div = (P.divisions || []).find((d) => d.id === ini.divisionId);
  const planned = fin(ini.plannedStart) && fin(ini.plannedEnd) ? 'planned ' + pexMonthYear(ini.plannedStart) + ' to ' + pexMonthYear(ini.plannedEnd) : 'no planned dates';
  const cw = pexInitCount(C, ctx, o, 'whole'), cg = pexInitCount(C, ctx, o, 'gantt');
  const w = PGT.window(C, ctx);
  const span = cw.lo != null ? pexMonthYear(cw.lo) + ' to ' + pexMonthYear(cw.hi) : 'Its whole timeline';
  const same = cg.no === cw.no && cg.nm === cw.nm;
  const hint = o.init.dates === 'whole'
    ? span + ': all of it, ' + F.plural(cw.no, 'objective') + ' and ' + F.plural(cw.nm, 'milestone') + '. The Gantt’s Timeframe, Quarter filter and Active only don’t apply.'
    : (w ? (w.from === w.to ? F.q(w.from) : F.q(w.from) + ' to ' + F.q(w.to)) + ', as the Gantt shows it: ' : 'As the Gantt shows it (its Timeframe is off): ') +
      (same ? 'all of it, ' + F.plural(cw.no, 'objective') + ' and ' + F.plural(cw.nm, 'milestone') + '.'
        : cg.no + ' of its ' + F.plural(cw.no, 'objective') + ' and ' + cg.nm + ' of its ' + F.plural(cw.nm, 'milestone') + '.');
  return {
    name: ini.name || ini.id,
    where: 'An initiative in ' + (div ? div.name : 'no division') + ', ' + planned + '.',
    dates: [['whole', 'Its whole timeline'], ['gantt', 'The Gantt’s timeframe']].map((p) => ({ label: p[1], on: o.init.dates === p[0] ? 'true' : 'false', pick: () => PEX.set(C, { initDates: p[0] }) })),
    hint: hint
  };
}

const PEX = {
  /* the options: the defaults, what this person chose before in this browser, then this session's changes */
  opts(C) {
    const s = C.state.pex_o || PEX.stored(C) || {};
    const o = Object.assign({}, PEX_DEF, s);
    o.general = Object.assign({}, PEX_DEF.general, s.general || {});
    o.technical = Object.assign({}, PEX_DEF.technical, s.technical || {});
    o.size = Object.assign({}, PEX_DEF.size, s.size || {});
    if (o.aud !== 'technical') o.aud = 'general';
    if (!PEX_SIZES[o.size.general]) o.size.general = PEX_DEF.size.general;
    if (!PEX_SIZES[o.size.technical]) o.size.technical = PEX_DEF.size.technical;
    if (o.colors !== 'bw') o.colors = 'color';
    if (['png', 'svg', 'pdf'].indexOf(o.fmt) < 0) o.fmt = 'png';
    if (['initiative', 'objective', 'all'].indexOf(o.technical.level) < 0) o.technical.level = 'all';
    ['general', 'technical'].forEach((a) => {   // tentative goals: leave out, include, or only them (true and false from before: in, out)
      const t = o[a].tent;
      o[a].tent = t === true ? 'in' : t === false ? 'out' : ['out', 'in', 'only'].indexOf(t) >= 0 ? t : PEX_DEF[a].tent;
    });
    const r = s.ratio || {}, rw = +r.w, rh = +r.h;
    o.ratio = rw >= 0.1 && rw <= 99 && rh >= 0.1 && rh <= 99 ? { w: rw, h: rh } : Object.assign({}, PEX_DEF.ratio);
    if (o.scale !== 'fit' && o.scale !== 'fill') o.scale = PEX_DEF.scale;
    const mn = s.min && typeof s.min === 'object' ? s.min : {};
    o.min = { screen: PEX_MINS.indexOf(+mn.screen) >= 0 ? +mn.screen : PEX_DEF.min.screen, paper: PEX_MINS.indexOf(+mn.paper) >= 0 ? +mn.paper : PEX_DEF.min.paper };
    /* what it covers is this session's alone (X-3), never read from the browser's storage; and ticks made against
       other Division and Product filters on the Gantt give way to the ones it has now (X-1: they start from them) */
    const sess = C.state.pex_o;
    o.picks = sess && Array.isArray(sess.picks) && sess.picksAt === pexGanttKey(C.state.f)
      ? sess.picks.filter((k) => typeof k === 'string' && /^[dpm]:./.test(k)) : null;
    /* Export timeline (December 15): an initiative's own image while its dialog is open. Its dates, its whole timeline
       unless changed (X-2 A), are kept with the other choices; a title typed for it lasts the session */
    const shx = typeof C.sheetOf === 'function' ? C.sheetOf('pex') : null;
    const iid = shx && shx.data ? shx.data.init : null;
    const typed = C.state.pex_it || {};
    o.init = iid ? { id: iid, dates: s.initDates === 'gantt' ? 'gantt' : 'whole', title: { general: typed[iid + ':general'] || '', technical: typed[iid + ':technical'] || '' } } : null;
    return o;
  },
  /* this browser keeps each person's choices (the line under the title stays in this session: it names a date) */
  me(C) { const v = C.viewer ? C.viewer() : null; return v && v.email ? String(v.email) : ''; },
  stored(C) {
    try {
      const all = JSON.parse(window.localStorage.getItem(PEX_LS) || 'null');
      const mine = all && typeof all === 'object' && !Array.isArray(all) ? all[PEX.me(C)] : null;
      return mine && typeof mine === 'object' && !Array.isArray(mine) ? mine : null;
    } catch (e) { return null; }
  },
  keep(C, o) {
    try {
      let all = JSON.parse(window.localStorage.getItem(PEX_LS) || 'null');
      if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
      const k = Object.assign({}, o);
      delete k.sub;
      delete k.picks; delete k.picksAt;   // what an image covers is for the moment, like the line under its title
      all[PEX.me(C)] = k;
      window.localStorage.setItem(PEX_LS, JSON.stringify(all));
    } catch (e) { /* storage refused: the choice lasts the session */ }
  },
  set(C, patch) {
    const o = Object.assign({}, C.state.pex_o || PEX.stored(C) || {}, patch);
    PEX.keep(C, o);
    C.setState({ pex_o: o });
  },
  setAud(C, aud, patch) { const o = PEX.opts(C); PEX.set(C, { [aud]: Object.assign({}, o[aud], patch) }); },
  /* what it covers: for this session only (keep() leaves it out) */
  setPicks(C, picks) { C.setState({ pex_o: Object.assign({}, C.state.pex_o || PEX.stored(C) || {}, { picks: picks, picksAt: pexGanttKey(C.state.f) }) }); },
  /* the Gantt the image is drawn from: the page's own, or with the picks in place of its Division and Product filters */
  gctx(C, ctx, o) {
    if (o.init) return pexInitCtx(C, ctx, o.init);   // Export timeline: one initiative
    if (o.picks == null) return ctx;
    const P = ctx.P, eff = pexEff(pexTree(P, (ctx.f || {}).unit), o.picks);   // the tree the dialog shows: within the Gantt's Unit filter
    const f2 = Object.assign({}, ctx.f || {}, { div: '', prod: '', picks: eff });
    const base = typeof ctx.matchFor === 'function' ? ctx.matchFor(f2) : ctx;
    const pin = pexIn(P, eff);
    const objMatch = (x) => base.objMatch(x) && pin.obj(x);
    const initMatch = (i) => base.initMatch(i) && pin.init(i);
    const msMatch = (m) => base.msMatch(m) && pin.ms(m);
    const initHasMatch = (i) => { const os = (P.objectives || []).filter((x) => x.initiativeId === i.id); return os.length ? os.some(objMatch) : initMatch(i); };
    return Object.assign({}, ctx, { f: f2, anyFilter: !!(f2.unit || f2.q || f2.status || eff.length), objMatch: objMatch, initMatch: initMatch, initHasMatch: initHasMatch, msMatch: msMatch, pexPicks: eff });
  },
  /* its model: the Gantt's own (kept for the page while it draws), or one of its own */
  model(C, gx) { return gx.pexPicks ? PGT.buildModel(C, gx) : PGT.model(C, gx); },
  /* how many objectives each division, product and model holds in view (the other filters, Timeframe, Active only) */
  counts(C, ctx) {
    const S = C.state;
    const key = JSON.stringify([ctx.f || {}, ctx.group || {}, !!S.pg_active, !!S.pg_showPaused, !!S.pg_hideTent, !!S.pg_showDropped, !!S.pg_timeframe, !!S.pg_hideMs, PGT.chosen(C, ctx), typeof C.dataStamp === 'function' ? C.dataStamp() : '']);
    if (C._pexCounts && C._pexCounts.key === key) return C._pexCounts.out;
    const P = ctx.P, gx = PEX.gctx(C, ctx, { picks: [] }), M = PEX.model(C, gx);
    const seen = {}, out = {};
    (function walk(list) { list.forEach((n) => { if (n.entity === 'objective' && !n.synthetic && !n.ptr && !seen[n.rec.id]) seen[n.rec.id] = n.rec; walk(n.kids || []); }); })(M.roots);
    Object.keys(seen).forEach((id) => {
      const o = seen[id], m = RD.effModel(o, P), p = RD.effProduct(o, P);
      ['d:' + o.divisionId, p ? 'p:' + p : '', m ? 'm:' + m : ''].forEach((k) => { if (k) out[k] = (out[k] || 0) + 1; });
    });
    C._pexCounts = { key: key, out: out };
    return out;
  },
  open(C) { C.setState({ pex_msTick: false }); C.openSheet('pex.dlg', {}, {}); },
  /* Export timeline (December 15, X-1 A): the same dialog for one initiative, from its details on the Gantt */
  openFor(C, initId) { C.setState({ pex_msTick: false }); C.openSheet('pex.dlg', { init: initId }, {}); },
  /* milestones left out because the Gantt hides them: each opening starts so; ticking the box brings them back for it */
  msOff(C) { return !!C.state.pg_hideMs && !C.state.pex_msTick; },
  /* the words the image carries: its title, the line under it, and where it came from */
  words(C, ctx, o) {
    const td = ctx.today;
    const A = o.aud;
    const title = o.init ? (o.init.title[A] || '').trim() || pexInitDef(ctx.P, o) : (o[A].title || '').trim() || PEX_DEF[A].title;
    const scope = pexScopeText(C, PEX.gctx(C, ctx, o));
    if (o[A].tent === 'only') scope.push('tentative goals only');
    const long = F.dateOf(td).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const grp = ctx.group && ctx.group.mode === 'custom' ? 'grouped by ' + ((ctx.group.dims || []).map((d) => (PGT.LEVEL_WORD[d] || d).toLowerCase()).join(', ') || 'objective') : '';
    const autoSub = A === 'general'
      ? (scope.length ? F.cap(scope.join(', ')) + ', as of ' + long : 'As of ' + long)
      : 'As of ' + long + '. ' + F.cap(scope.length ? scope.join(', ') : 'the whole plan') + (grp ? ', ' + grp : '') + '.';
    const sub = o.sub != null && String(o.sub).trim() ? String(o.sub).trim() : autoSub;
    const me = PEX.me(C);
    const who = me ? F.name(me) : '';
    const foot = 'From Celadyne Planning, exported ' + F.dayY(td) + (A === 'technical' && who ? ' by ' + who : '') + '.';
    return { title: title, sub: sub, autoSub: autoSub, foot: foot, scope: scope.length ? scope : ['the whole plan'] };
  },
  render(C, ctx, o) {
    const d = pexDrawer(C, ctx, o), key = d.key, sz = d.sz, w = d.words;
    let out = sz.aspect && o.scale === 'fill' ? pexFill(sz, d.draw, o.aud) : d.draw(sz);
    if (o.aud !== 'technical' && sz.aspect) out = pexHold(key, sz, d, o, out) || out;   // the minimum held (H-1 A, H-2 A)
    /* Fit the rows: twice the drawing, unless that passes 16.7 million pixels (the most a canvas holds on an iPad or
       iPhone), then as near twice as fits, never under the drawing's own size; the dpi follows, so it opens at the
       drawing's size */
    const k = sz.out ? 0 : Math.max(1, Math.min(2, Math.sqrt(PEX_MAXPX / (out.w * out.h))));
    out.outW = sz.out ? sz.out[0] : Math.floor(out.w * k);
    out.outH = sz.out ? sz.out[1] : Math.floor(out.h * k);
    /* Custom: a slide's dpi at twice the drawing (its page the drawing at 144 to the inch); Fit the rows: 192 */
    out.dpi = sz.out ? sz.dpi : Math.round((sz.custom ? 144 : 96) * k);
    out.page = sz.page || (sz.custom ? Math.round(out.outW / out.dpi * 100) / 100 + 'in ' + Math.round(out.outH / out.dpi * 100) / 100 + 'in'
      : Math.round(out.w / 192 * 100) / 100 + 'in ' + Math.round(out.h / 192 * 100) / 100 + 'in');
    out.frame = sz;
    const ext = o.fmt === 'svg' ? 'svg' : o.fmt === 'pdf' ? 'pdf' : 'png';
    const slug = w.title.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'plan';
    out.stem = slug + '-' + F.iso(ctx.today);
    out.file = out.stem + '.' + ext;
    out.words = w;
    out.size = key;
    return out;
  },
  /* one drawing per set of inputs: the options, the Gantt's view of the plan, the viewer and the data's stamp */
  cached(C, ctx, o) {
    const S = C.state;
    const key = JSON.stringify([o, ctx.f || {}, ctx.group || {}, !!S.pg_active, !!S.pg_showPaused, !!S.pg_hideTent, !!S.pg_showDropped, !!S.pg_timeframe, !!S.pg_hideMs, !!S.pex_msTick,
      PGT.chosen(C, ctx), PEX.me(C), typeof C.dataStamp === 'function' ? C.dataStamp() : '']);
    const hit = C._pexOut;
    if (hit && hit.key === key) return hit.out;
    const out = PEX.render(C, ctx, o);
    out.rules = pexRules(C, ctx, o, out);   // the text rules, measured with it
    C._pexOut = { key: key, out: out };
    return out;
  },
  rules(C, ctx, o, out) { return pexRules(C, ctx, o, out); },
  dataUri(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); },
  withDpi(bytes, dpi) { return pexDpi(bytes, dpi); },
  /* the drawing laid out at a given width and drawn at its page's, as Fill tries it; extra frame fields (a held
     minimum's floor, tight, give) as pexHold tries them */
  drawAt(C, ctx, o, layoutW, extra) { const d = pexDrawer(C, ctx, o); return d.draw(Object.assign({}, d.sz, { width: d.sz.width || (o.aud === 'technical' ? 2400 : 1920), layoutW: layoutW }, extra || {})); },
  tree(P, unit) { return pexTree(P, unit); },
  effective(tree, picks) { return pexEff(tree, picks); },
  msTracks(items, xL, xR, k) { return pexMsTracks(items, xL, xR, k); },   // the milestone labels' lines (December 15)
  /* the PNG: the SVG drawn on a canvas at the file's pixels, on white, with its dpi written in */
  pngBlob(svg, w, h, dpi) {
    return new Promise((resolve, reject) => {
      try {
        const img = new Image();
        /* drawn once the image is decoded and a moment later: Safari can draw an SVG before its embedded fonts are in */
        const draw = () => {
          try {
            let cv = null;
            if (typeof OffscreenCanvas !== 'undefined') cv = new OffscreenCanvas(w, h);
            else { cv = document.createElement('canvas'); cv.width = w; cv.height = h; }   // drawn on, never shown
            const g = cv.getContext('2d');
            g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h);
            g.drawImage(img, 0, 0, w, h);
            const done = (b) => {
              if (!b) { reject(new Error('the browser made no image')); return; }
              b.arrayBuffer().then((buf) => resolve(new Blob([pexDpi(new Uint8Array(buf), dpi)], { type: 'image/png' })), reject);
            };
            if (cv.convertToBlob) cv.convertToBlob({ type: 'image/png' }).then(done, reject);
            else cv.toBlob(done, 'image/png');
          } catch (e) { reject(e); }
        };
        img.onload = () => {
          const go = () => setTimeout(draw, 60);
          if (typeof img.decode === 'function') img.decode().then(go, go); else go();
        };
        img.onerror = () => reject(new Error('the drawing didn’t load'));
        img.src = PEX.dataUri(svg);
      } catch (e) { reject(e); }
    });
  },
  /* the PDF: a page of its own in a new tab, its size the image's page, that opens the print dialog */
  pdfHtml(out) {
    const end = '<' + '/script>';
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + PX.esc(out.stem) + '</title>' +
      '<style>@page{size:' + out.page + ';margin:0}html,body{margin:0;padding:0;background:#FFFFFF}img{display:block;width:100%;height:100vh;object-fit:contain}</style></head>' +
      '<body><img src="' + PX.esc(PEX.dataUri(out.svg)) + '" alt="' + PX.esc(out.words.title) + '">' +
      '<script>window.addEventListener("load",function(){setTimeout(function(){window.focus();window.print();},80);});' + end + '</body></html>';
  },
  /* Download: PNG, SVG, or the print tab for a PDF; each says what happened once it has */
  download(C, ctx) {
    const o = PEX.opts(C);
    const out = PEX.cached(C, ctx, o);
    if (!out || out.empty) return;
    if (o.fmt === 'pdf') {
      if (C.printHtml(PEX.pdfHtml(out))) C.toast('The print dialog opens in a new tab, set to ' + (out.frame && out.frame.pageWord ? out.frame.pageWord : PEX_SIZES[out.size].pageWord) + '. Choose Save as PDF.', 'info');
      else C.toast('Your browser didn’t open the print tab. Allow pop-ups for this page, or download the PNG.', 'err');
      return;
    }
    if (o.fmt === 'svg') {
      if (C.downloadBlob(new Blob([out.svg], { type: 'image/svg+xml' }), out.file)) C.toast('Downloaded ' + out.file + '.', 'ok');
      else C.toast('Your browser didn’t save the file here. Try Copy image.', 'err');
      return;
    }
    PEX.pngBlob(out.svg, out.outW, out.outH, out.dpi).then((b) => {
      if (C.downloadBlob(b, out.file)) C.toast('Downloaded ' + out.file + ', ' + out.outW + ' × ' + out.outH + '.', 'ok');
      else C.toast('Your browser didn’t save the file here. Try Copy image.', 'err');
    }, () => C.toast('The image couldn’t be made in this browser. Try SVG.', 'err'));
  },
  copy(C, ctx) {
    const o = PEX.opts(C);
    const out = PEX.cached(C, ctx, o);
    if (!out || out.empty) return;
    C.copyImage(PEX.pngBlob(out.svg, out.outW, out.outH, out.dpi), 'Copied the image, ' + out.outW + ' × ' + out.outH + '. Paste it into a slide, an email or a chat.',
      'Copying the image didn’t work here. Download it instead.');
  }
};

/* ---------------------------------------------------------------- the module */
MODS.pex = {
  state: () => ({ pex_o: null }),
  dialog: ['pex.dlg'],
  vm(C, ctx) {
    const sheet = C.sheetOf('pex');
    const vm = { open: () => PEX.open(C), dlg: null };
    if (!sheet) return vm;
    const o = PEX.opts(C);
    const A = o.aud;
    let out = null, err = '';
    try { out = PEX.cached(C, ctx, o); } catch (e) { err = String((e && e.message) || e); }
    const aud = (id, label, desc) => ({ label: label, desc: desc, on: A === id ? 'true' : 'false', cls: 'pex-aud' + (A === id ? ' on' : ''), pick: () => PEX.set(C, { aud: id }) });
    const chk = (key, label, hint) => ({ label: label, hint: hint || '', hasHint: !!hint, on: !!o[A][key], toggle: (e) => PEX.setAud(C, A, { [key]: e && e.target ? !!e.target.checked : !o[A][key] }) });
    /* Milestones follows the Gantt's chip (December 17, G-1 A): off there, it starts unticked; ticking it brings them back
       for this dialog and keeps the choice for when the Gantt shows them */
    const msChk = () => {
      const off = PEX.msOff(C), on = !off && !!o.general.ms;
      return { label: 'Milestones, with their dates', hint: off ? 'Unticked because the Gantt hides milestones. Tick to put them in this image.' : '', hasHint: off, on: on,
        toggle: (e) => { const v = e && e.target ? !!e.target.checked : !on; if (C.state.pg_hideMs) C.setState({ pex_msTick: v }); if (v || !C.state.pg_hideMs) PEX.setAud(C, 'general', { ms: v }); } };
    };
    const checks = A === 'general' ? [
      msChk(),
      chk('status', 'How each objective is doing, in words'),
      chk('slip', 'Work running late', 'The forecast past the planned end, hatched.'),
      chk('owners', 'Owners'),
      chk('today', 'An “As of” line at today')
    ] : [
      chk('gates', 'Stage-gates'),
      chk('steps', 'Key result steps'),
      chk('boards', 'Boards, as their span'),
      chk('cols', 'Columns: owner, dates, slip, score, status'),
      chk('slip', 'Slip past the planned end'),
      chk('today', 'An “As of” line at today')
    ];
    const seg = (cur, list, on) => list.map((p) => ({ label: p[1], on: cur === p[0] ? 'true' : 'false', pick: () => on(p[0]) }));
    const P = ctx.P, tree = pexTree(P, (ctx.f || {}).unit), gantt = pexFromGantt(ctx.f), picks = o.picks == null ? gantt : o.picks;
    const eff = pexEff(tree, picks), cnt = PEX.counts(C, ctx);
    const ticked = {}; picks.forEach((k) => { ticked[k] = 1; });
    const cov = {
      rows: tree.map((n) => {
        const c = cnt[n.key] || 0, on = !!ticked[n.key], narrowed = on && eff.indexOf(n.key) < 0;
        return {
          label: n.name, on: on, count: String(c), countWord: F.plural(c, 'objective') + ' in view', narrowed: narrowed,
          cls: 'check pex-node pex-d' + n.depth + (c ? '' : ' zero') + (on ? ' on' : ''),
          toggle: (e) => { const want = e && e.target ? !!e.target.checked : !on; PEX.setPicks(C, picks.filter((k) => k !== n.key).concat(want ? [n.key] : [])); }
        };
      }),
      has: tree.length > 0,
      canClear: tree.some((n) => ticked[n.key]), clear: () => PEX.setPicks(C, []),
      canMatch: o.picks != null && gantt.length > 0 && JSON.stringify(picks.slice().sort()) !== JSON.stringify(gantt),
      match: () => PEX.setPicks(C, null),
      hint: eff.length ? 'In the image: ' + pexPicksText(P, eff) + '. A tick on a product or model narrows its division to it.' : 'Nothing ticked: everything the Gantt shows. Tick to show only some divisions, products or models.'
    };
    if (o.init) cov.has = false;   // Export timeline: the initiative stands in for the picks
    const w = out ? out.words : PEX.words(C, ctx, o);
    const sizeKey = o.size[A];
    const sz = PEX_SIZES[sizeKey];
    const has = !!out && !out.empty && !err;
    const rules = has && out.rules ? out.rules : null, flagged = !!(rules && rules.flags.length), medium = pexMedium(sizeKey);
    const held = has && out.hold ? out.hold : null;   // a general image held at the minimum: its size notes give way, and what gave way is said
    const notes = (has ? out.notes : []).filter((t) => !((held || (rules && rules.under)) && /^(Laid out to fill|Shrunk to) /.test(t)))
      .concat(held && held.fits && held.gave.length ? ['To hold ' + held.min + ' pt ' + pexWhere(sizeKey) + ', ' + F.list(held.gave) + ' are left out' +
        ((held.dropped & 4) ? ((held.dropped & 8) ? ': the timeline still shows them.' : ': each bar’s icon still shows its status, and the timeline its dates.') : '.')] : []);
    const fr = has && out.frame ? out.frame : sz;
    const dims = !has ? '' : o.fmt === 'svg' ? out.w + ' × ' + out.h + ', a vector drawing: sharp at any size'
      : o.fmt === 'pdf' ? 'One page, ' + fr.pageWord
      : out.outW + ' × ' + out.outH + ' px, ' + out.dpi + ' dpi' + (fr.out ? ': ' + fr.pageWord : fr.custom ? ': ' + fr.note : ': twice the drawing');
    vm.dlg = {
      title: o.init ? 'Export timeline' : 'Export image',
      scope: o.init ? pexInitScope(ctx.P, o) : 'From the Gantt as it stands: ' + w.scope.join(', ') + '. Pick divisions, products or models below; the Gantt’s other filters and Timeframe still apply.',
      isInit: !!o.init, init: o.init ? pexInitVM(C, ctx, o) : { name: '', where: '', dates: [], hint: '' },
      auds: [aud('general', 'General audience', 'A roadmap: a lane per initiative, each objective a labeled bar that says how it’s doing.'),
        aud('technical', 'Technical audience', 'The full Gantt: every row, with owners, dates, slip, scores and stage-gates.')],
      checks: checks,
      isTech: A === 'technical',
      cov: cov,
      levels: seg(o.technical.level, [['initiative', 'Initiatives'], ['objective', 'Objectives'], ['all', 'All work']], (v) => PEX.setAud(C, 'technical', { level: v })),
      titleV: o.init ? o.init.title[A] : o[A].title, titlePh: o.init ? pexInitDef(ctx.P, o) : PEX_DEF[A].title,
      onTitle: (e) => { const v = e && e.target ? String(e.target.value) : ''; if (o.init) C.setState({ pex_it: Object.assign({}, C.state.pex_it || {}, { [o.init.id + ':' + A]: v }) }); else PEX.setAud(C, A, { title: v }); },
      subV: o.sub != null ? o.sub : '', subPh: w.autoSub,
      onSub: (e) => { const v = e && e.target ? String(e.target.value) : ''; C.setState({ pex_o: Object.assign({}, C.state.pex_o || PEX.stored(C) || {}, { sub: v.trim() ? v : null }) }); },
      conf: !!o.conf, toggleConf: (e) => PEX.set(C, { conf: e && e.target ? !!e.target.checked : !o.conf }),
      sizes: seg(sizeKey, [['slide', 'Slide 16:9'], ['letter', 'Letter'], ['a4', 'A4'], ['fit', 'Fit the rows'], ['custom', 'Custom']], (v) => PEX.set(C, { size: Object.assign({}, o.size, { [A]: v }) })),
      /* Custom: width : height, kept with the other choices */
      isCustom: sizeKey === 'custom',
      /* Scale: on a slide, a page or a custom shape (Fit the rows is always the slide's text size) */
      hasScale: sizeKey !== 'fit',
      scales: seg(o.scale, [['fill', 'Fill'], ['fit', 'Fit']], (v) => PEX.set(C, { scale: v })),
      scaleHint: o.scale === 'fill' ? 'Fills the page edge to edge: the chart is laid out wider or narrower, and its text grows or shrinks to suit, never stretched.'
        : 'Text at a slide’s size, shrunk only if the plan needs more room; any room left stays white.',
      ratioW: String(o.ratio.w), ratioH: String(o.ratio.h),
      onRatioW: (e) => { const v = e && e.target ? parseFloat(e.target.value) : NaN; if (v >= 0.1 && v <= 99) PEX.set(C, { ratio: { w: v, h: o.ratio.h } }); },
      onRatioH: (e) => { const v = e && e.target ? parseFloat(e.target.value) : NaN; if (v >= 0.1 && v <= 99) PEX.set(C, { ratio: { w: o.ratio.w, h: v } }); },
      ratioHint: (() => { const fr = pexCustom(A, o.ratio); return fr.clamped ? 'Drawn ' + fr.name + ', the ' + (fr.aspect < 1 ? 'widest' : 'tallest') + ' it goes: Custom runs from 4:1 (wide) to 1:2 (tall).' : o.scale === 'fill' ? 'The chart is laid out for the shape, never stretched.' : 'Text keeps its size: the chart is laid out for the shape, never stretched.'; })(),
      /* tentative goals: leave out, include (hatched), or only them */
      tents: seg(o[A].tent, [['out', 'Leave out'], ['in', 'Include'], ['only', 'Only']], (v) => PEX.setAud(C, A, { tent: v })),
      tentHint: { out: 'Left out: they aren’t commitments yet.', in: 'Hatched, as on the Gantt.', only: 'Only what isn’t committed yet, hatched, in its lanes.' }[o[A].tent],
      colors: seg(o.colors, [['color', 'Color'], ['bw', 'Black and white']], (v) => PEX.set(C, { colors: v })),
      fmts: seg(o.fmt, [['png', 'PNG'], ['svg', 'SVG'], ['pdf', 'PDF']], (v) => PEX.set(C, { fmt: v })),
      fmtHint: { png: 'For slides, email and chat.', svg: 'For design tools and documents: stays sharp at any size.', pdf: 'Opens the print dialog in a new tab, set to the page: choose Save as PDF.' }[o.fmt],
      src: has ? PEX.dataUri(out.svg) : '',
      hasImg: has,
      empty: !has,
      emptyText: err ? 'The preview couldn’t be drawn: ' + err : o.init && o.init.dates === 'gantt' ? 'Nothing to show: none of its work is in the Gantt’s timeframe. Choose Its whole timeline.' : o[A].tent === 'only' ? 'Nothing to show: no tentative goals in view. Choose Include, or clear a filter.' : 'Nothing to show: the Gantt has nothing in view. Clear a filter or widen the Timeframe.',
      alt: w.title + ', ' + (A === 'general' ? 'a roadmap of ' + F.plural(out ? out.rows : 0, 'initiative') : 'the Gantt, ' + F.plural(out ? out.rows : 0, 'row')),
      dims: dims,
      file: has ? out.file : '',
      notes: notes.map((t) => ({ t: t })),
      hasNotes: notes.length > 0,
      /* text rules (December 14): the minimum for this size, and what breaks a rule */
      hasMin: sizeKey !== 'fit',
      mins: seg(String(o.min[medium]), PEX_MINS.map((v) => [String(v), v ? v + ' pt' : 'Off']), (v) => PEX.set(C, { min: Object.assign({}, o.min, { [medium]: +v }) })),
      minHint: A === 'general'   // the general image holds the minimum; a technical one is flagged
        ? (o.min[medium] ? 'Words smaller than this ' + pexWhere(sizeKey) + ' are raised to it; a label too long for its bar sits beside it.' + (medium === 'paper' ? ' Letter and A4 keep their own minimum.' : '') +
            (held && held.fits ? ' Here every word is ' + held.min + ' pt or more.' : rules && !rules.under ? ' Here the smallest come out at ' + pexPt(rules.small) + ': ' + rules.what + '.' : '')
          : 'No minimum: words keep their usual sizes.' + (rules ? ' Here the smallest come out at ' + pexPt(rules.small) + ': ' + rules.what + '.' : ''))
        : (o.min[medium] ? 'Flags words smaller than this ' + pexWhere(sizeKey) + (medium === 'paper' ? '; Letter and A4 keep their own minimum' : '') + '.' : 'No minimum: nothing is flagged.') +
          (rules ? ' Here the smallest come out at ' + pexPt(rules.small, o.min[medium]) + ': ' + rules.what + '.' : ''),
      flags: flagged ? rules.flags : [],
      hasFlags: flagged,
      footFlag: flagged ? rules.flags.map((f, i) => (i ? f.title.charAt(0).toLowerCase() + f.title.slice(1) : f.title)).join('; ') : '',
      noFlag: !flagged,
      off: !has,
      offWhy: has ? '' : err ? 'The image couldn’t be drawn, so there is nothing to save.' : 'Nothing to save: the image is empty. Clear a filter or widen the Timeframe on the Gantt.',
      dlLabel: o.fmt === 'pdf' ? 'Save as PDF' : 'Download ' + o.fmt.toUpperCase(),
      copy: () => PEX.copy(C, C.ctx || ctx),
      download: () => PEX.download(C, C.ctx || ctx),
      remember: 'Your choices are remembered in this browser.'
    };
    return vm;
  }
};

/* ================================================================ Instrument Sans (SIL Open Font License 1.1), latin
   PEX_MET: each character's advance width, in ems, at 400 and 600 (fontTools, from @fontsource/instrument-sans
   5.3.1). PEX_FONT: the same two weights as woff2, base64, embedded in every image. */
const PEX_MET = {"400":{" ":0.2,"!":0.273,"\"":0.384,"#":0.716,"$":0.608,"%":0.786,"&":0.755,"'":0.232,"(":0.406,")":0.406,"*":0.408,"+":0.531,",":0.255,"-":0.506,".":0.255,"/":0.443,"0":0.666,"1":0.391,"2":0.545,"3":0.574,"4":0.6,"5":0.574,"6":0.599,"7":0.532,"8":0.582,"9":0.61,":":0.255,";":0.255,"<":0.531,"=":0.531,">":0.531,"?":0.567,"@":0.853,"A":0.728,"B":0.636,"C":0.741,"D":0.752,"E":0.638,"F":0.602,"G":0.765,"H":0.736,"I":0.254,"J":0.455,"K":0.692,"L":0.588,"M":0.906,"N":0.736,"O":0.786,"P":0.656,"Q":0.787,"R":0.656,"S":0.608,"T":0.648,"U":0.712,"V":0.728,"W":1.089,"X":0.688,"Y":0.676,"Z":0.623,"[":0.406,"\\":0.443,"]":0.406,"^":0.531,"_":0.426,"`":0.354,"a":0.533,"b":0.606,"c":0.533,"d":0.606,"e":0.564,"f":0.354,"g":0.606,"h":0.599,"i":0.24,"j":0.24,"k":0.535,"l":0.24,"m":0.922,"n":0.599,"o":0.584,"p":0.606,"q":0.606,"r":0.375,"s":0.473,"t":0.377,"u":0.589,"v":0.523,"w":0.767,"x":0.551,"y":0.523,"z":0.496,"{":0.406,"|":0.242,"}":0.406,"~":0.531,"°":0.386,"–":0.586,"—":0.886,"‘":0.255,"’":0.255,"“":0.409,"”":0.409,"…":0.655,"·":0.103,"×":0.531,"↑":0.78,"↓":0.78,"€":0.701,"é":0.564,"è":0.564,"ê":0.564,"ë":0.564,"à":0.533,"á":0.533,"â":0.533,"ä":0.533,"ç":0.533,"ñ":0.599,"ö":0.584,"ü":0.589,"É":0.638},"600":{" ":0.193,"!":0.295,"\"":0.449,"#":0.727,"$":0.637,"%":0.786,"&":0.768,"'":0.256,"(":0.439,")":0.439,"*":0.43,"+":0.544,",":0.275,"-":0.493,".":0.275,"/":0.444,"0":0.677,"1":0.387,"2":0.557,"3":0.579,"4":0.615,"5":0.581,"6":0.615,"7":0.561,"8":0.598,"9":0.619,":":0.275,";":0.275,"<":0.544,"=":0.544,">":0.544,"?":0.58,"@":0.867,"A":0.733,"B":0.645,"C":0.747,"D":0.755,"E":0.63,"F":0.594,"G":0.764,"H":0.725,"I":0.254,"J":0.427,"K":0.712,"L":0.589,"M":0.898,"N":0.725,"O":0.794,"P":0.667,"Q":0.806,"R":0.664,"S":0.637,"T":0.664,"U":0.704,"V":0.733,"W":1.087,"X":0.707,"Y":0.7,"Z":0.631,"[":0.439,"\\":0.444,"]":0.439,"^":0.544,"_":0.466,"`":0.354,"a":0.558,"b":0.621,"c":0.552,"d":0.621,"e":0.571,"f":0.37,"g":0.621,"h":0.612,"i":0.26,"j":0.26,"k":0.558,"l":0.26,"m":0.941,"n":0.612,"o":0.597,"p":0.621,"q":0.621,"r":0.39,"s":0.494,"t":0.406,"u":0.604,"v":0.536,"w":0.8,"x":0.587,"y":0.536,"z":0.513,"{":0.439,"|":0.234,"}":0.439,"~":0.544,"°":0.373,"–":0.599,"—":0.899,"‘":0.275,"’":0.275,"“":0.471,"”":0.471,"…":0.728,"·":0.144,"×":0.544,"↑":0.807,"↓":0.807,"€":0.715,"é":0.571,"è":0.571,"ê":0.571,"ë":0.571,"à":0.558,"á":0.558,"â":0.558,"ä":0.558,"ç":0.552,"ñ":0.612,"ö":0.597,"ü":0.604,"É":0.63}};
const PEX_FONT = { 400: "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", 600: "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" };

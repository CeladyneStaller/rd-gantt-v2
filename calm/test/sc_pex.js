/* Export image on Planning's Gantt (December 11, 2026; mods/pex, claude/gantt-export.md), clicking the real controls
   on the sample board (Tuesday October 13, 2026): the toolbar's button, the dialog's audience cards, its checkboxes,
   Rows, words, size, colors and file, the live preview, Copy image and Download for each file, a browser that
   refuses, an empty image, the choices kept per person in this browser, a view-only person, and present mode.
   The PNG itself is made by the browser (a canvas): here PEX.pngBlob answers with a stand-in, and test/live/e2e.js
   makes real ones. The page's anchor, clipboard and new tab are stand-ins that record what they were given.
     node test/sc_pex.js out/Plan-A.dc.html */
const { Sim, done, textOf } = require('./dc');

const file = process.argv[2] || 'out/Plan-A.dc.html';
let STORE = {};
const useStore = () => { global.window.localStorage = { getItem: (k) => (k in STORE ? STORE[k] : null), setItem: (k, v) => { STORE[k] = String(v); }, removeItem: (k) => { delete STORE[k]; } }; };
let s = new Sim(file);
useStore();
console.log('board:', file);

const D = () => s.vals.pex.dlg;
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const lastToast = () => { const t = (s.c.state.toasts || []).map((x) => x.text); return t[t.length - 1] || ''; };
const toasts = () => (s.c.state.toasts || []).length;
const svgOf = () => decodeURIComponent(String(D().src).replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
const svgText = () => [...svgOf().matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
const svgJoined = () => svgText().join(' ');   // a name wrapped onto lines reads whole
/* the image's smallest words in points on a slide: its smallest type, times the scale it's drawn at, at 0.5 pt a unit */
const smallestPt = () => { const svg = svgOf(), m = svg.match(/scale\(([\d.]+)\)/); return Math.min.apply(null, (svg.match(/font-size="[\d.]+"/g) || []).map((x) => +x.slice(11, -1))) * (m ? +m[1] : 1) * 0.5; };
const pressed = (group) => s.all((el) => el.tag === 'button' && el.attrs['aria-pressed'] === 'true', { within: group }).map((el) => textOf(el));
const stored = (who) => { try { return (JSON.parse(STORE.rd_gantt_export || '{}') || {})[who] || null; } catch (e) { return null; } };
const IN = { within: 'Editor' };
const goGantt = () => s.click('Gantt', { tag: 'button', within: 'Views' });
const open = () => { goGantt(); s.click('Export image', { tag: 'button' }); };
const close = () => s.click('key:ui.close', IN);

/* stand-ins for what only a browser does */
const made = [];   // PEX.pngBlob calls
let pngFails = false;
const sync = (v, fail) => ({ then(ok, bad) { if (fail) { if (bad) bad(new Error('no canvas')); } else if (ok) ok(v); return this; }, catch(bad) { if (fail && bad) bad(new Error('no canvas')); return this; } });
function standIns() {
  s.ns.PEX.pngBlob = (svg, w, h, dpi) => { made.push({ svg: svg, w: w, h: h, dpi: dpi }); return sync(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), pngFails); };
}
standIns();
let anchors = [];
function withDocument(fn) {
  global.document = { createElement: (tag) => { const a = { tag: tag, click() { anchors.push({ tag: a.tag, href: a.href, download: a.download, rel: a.rel }); } }; return a; } };
  try { fn(); } finally { delete global.document; }
}

/* ------------------------------------------------------------------ the button */
s.step('the Gantt’s toolbar has Export image; it opens the dialog over the Gantt, writing nothing', () => {
  goGantt();
  const btn = s.find('Export image', { tag: 'button' });
  s.eq('its key and look', [btn.attrs['data-help'], btn.attrs.class], ['pgt.export', 'btn sm push pgt-export']);
  s.ok(s.all((el) => el === btn, { within: 'Gantt' }).length === 1, 'on the Gantt');
  const v0 = s.c.D.version;
  s.click('Export image', { tag: 'button' });
  s.eq('the dialog', [sheetKind(), D().title], ['pex.dlg', 'Export image']);
  s.eq('what it holds', D().scope, 'From the Gantt as it stands: the whole plan. Pick divisions, products or models below; the Gantt’s other filters and Timeframe still apply.');
  s.eq('nothing written', [s.c.D.version, STORE.rd_gantt_export], [v0, undefined]);
  s.clean('open');
});

s.step('the dialog opens on the defaults: a general roadmap on a 16:9 slide, as a PNG, with its preview', () => {
  s.eq('audience', pressed('Who it’s for').map((t) => t.split(' A ')[0]), ['General audience']);
  s.eq('what it shows', D().checks.map((c) => c.label + (c.on ? ' ✓' : '')), ['Milestones, with their dates ✓', 'How each objective is doing, in words ✓', 'Work running late ✓', 'Owners', 'An “As of” line at today ✓']);
  s.eq('tentative goals: Leave out, Include or Only; left out', [s.all((el) => el.tag === 'button', { within: 'Tentative goals' }).map((el) => textOf(el)), pressed('Tentative goals'), D().tentHint], [['Leave out', 'Include', 'Only'], ['Leave out'], 'Left out: they aren’t commitments yet.']);
  s.eq('size, colors, file', [pressed('Size'), pressed('Colors'), pressed('File')], [['Slide 16:9'], ['Color'], ['PNG']]);
  s.eq('the words', [D().titleV, D().titlePh, D().subV, D().subPh, D().conf], ['R&D roadmap', 'R&D roadmap', '', 'As of October 13, 2026', false]);
  s.ok(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/.test(D().src), 'the preview is the drawing itself');
  s.eq('it is the image a download makes', svgOf(), s.ns.PEX.render(s.c, s.c.ctx, s.ns.PEX.opts(s.c)).svg);
  s.eq('under it', [D().file, D().dims, D().notes], ['rd-roadmap-2026-10-13.png', '3840 × 2160 px, 288 dpi: a 16:9 slide page', []]);
  s.eq('the buttons', [D().dlLabel, D().off, D().remember], ['Download PNG', false, 'Your choices are remembered in this browser.']);
  s.eq('the Rows choice is the technical image’s', s.has('All work', { tag: 'button', within: 'Rows' }), false);
  s.ok(svgText().indexOf('R&D roadmap') >= 0 && svgText().indexOf('10 objectives on this roadmap') >= 0, 'the preview reads as the roadmap');
});

s.step('the preview follows the plan: a change that arrives while the dialog is open shows at once', () => {
  const name = 'Run full roll-to-roll membrane production';
  s.ok(svgJoined().indexOf(name) >= 0, 'before');
  s.c.mutate((Dd) => { Dd.portfolio.objectives.find((o) => o.id === 'OBJ-FC-2026Q4-01').statement = 'Run roll-to-roll production at 2 m/min'; }, { quiet: true });
  s.render();
  s.ok(svgJoined().indexOf('Run roll-to-roll production at 2 m/min') >= 0 && svgJoined().indexOf(name) < 0, 'after: the new name');
  s.c.mutate((Dd) => { Dd.portfolio.objectives.find((o) => o.id === 'OBJ-FC-2026Q4-01').statement = name; }, { quiet: true });
  s.render();
  s.ok(svgJoined().indexOf(name) >= 0, 'and back');
});

/* ------------------------------------------------------------------ the choices */
s.step('Technical audience: its own options, title and size; Rows picks the detail', () => {
  const before = D().src;
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('pressed', pressed('Who it’s for').map((t) => t.split(' The ')[0]), ['Technical audience']);
  s.ok(D().src !== before && svgText().indexOf('R&D plan, full Gantt') >= 0, 'the preview is the full Gantt');
  s.eq('its checks', D().checks.map((c) => c.label + (c.on ? ' ✓' : '')), ['Stage-gates ✓', 'Key result steps ✓', 'Boards, as their span', 'Columns: owner, dates, slip, score, status ✓', 'Slip past the planned end ✓', 'An “As of” line at today ✓']);
  s.eq('its tentative goals: included', [pressed('Tentative goals'), D().tentHint], [['Include'], 'Hatched, as on the Gantt.']);
  s.eq('Rows: all work', pressed('Rows'), ['All work']);
  s.eq('its own size: the rows’ own height', [pressed('Size'), D().file, D().dims], [['Fit the rows'], 'rd-plan-full-gantt-2026-10-13.png', '4436 × 3781 px, 177 dpi: twice the drawing']);
  s.eq('kept for him', stored('corey@celadyne.com'), { aud: 'technical' });
  const rows = (t) => svgText().filter((x) => x === t).length;
  s.ok(rows('Qualify the 10-cell short stack for durability testing') === 1, 'an objective row');
  s.click('Initiatives', { tag: 'button', within: 'Rows' });
  s.eq('Initiatives', pressed('Rows'), ['Initiatives']);
  s.ok(rows('Qualify the 10-cell short stack for durability testing') === 0 && rows('Tera 25 kW stack') + rows('Electrolyzer') >= 1, 'no objective rows');
  s.click('All work', { tag: 'button', within: 'Rows' });
  s.check('Stage-gates', false, IN);
  s.eq('a box unticked', [D().checks[0].on, stored('corey@celadyne.com').technical], [false, { level: 'all', gates: false, steps: true, boards: false, cols: true, slip: true, tent: 'in', today: true, title: 'R&D plan, full Gantt' }]);
  s.ok(svgText().indexOf('Stage-gate passed') < 0, 'no stage-gates in its legend');
  s.check('Stage-gates', true, IN);
  s.click('key:pex.aud=~General audience', IN);
  s.eq('back to general: its own choices still', [pressed('Size'), D().file, D().checks[0].on], [['Slide 16:9'], 'rd-roadmap-2026-10-13.png', true]);
});

s.step('general: each box changes the picture', () => {
  s.click('Off', { tag: 'button', within: 'Minimum text size' });   // the boxes as laid out; the held minimum has a step of its own
  const t0 = svgText();
  s.check('Owners', true, IN);
  s.ok(svgText().indexOf('Toru Hayashi') >= 0 && t0.indexOf('Toru Hayashi') < 0, 'Owners: their names');
  s.ok(/^Laid out to fill a slide: text at \d+% of its usual size\.$/.test(D().notes[0].t) && !D().hasFlags, 'taller than a slide: Fill lays it out wider, and says so');
  s.check('Owners', false, IN);
  s.check('How each objective is doing, in words', false, IN);
  s.ok(svgText().indexOf('10 objectives on this roadmap') < 0 && svgText().indexOf('Oct 1 to Dec 18') >= 0, 'no status: no counts, dates kept');
  s.check('How each objective is doing, in words', true, IN);
  s.check('Milestones, with their dates', false, IN);
  s.ok(svgText().indexOf('Tera design freeze') < 0, 'no milestones');
  s.check('Milestones, with their dates', true, IN);
  s.check('An “As of” line at today', false, IN);
  s.ok(svgText().indexOf('As of Oct 13') < 0, 'no As of line');
  s.check('An “As of” line at today', true, IN);
  s.eq('back as it was', svgText(), t0);
  s.eq('every box kept', stored('corey@celadyne.com').general, { ms: true, status: true, slip: true, owners: false, tent: 'out', today: true, title: 'R&D roadmap' });
  s.click('10 pt', { tag: 'button', within: 'Minimum text size' });
});

/* Tentative: Leave out, Include or Only (December 11, T-1 A), each audience its own, by real clicks. Three tentative
   goals arrive while the dialog is open: an initiative, an objective and a milestone. */
const change = (fn) => { s.c.mutate(fn, { quiet: true }); s.render(); };
const TENT3 = (T) => [
  { id: 'CMT-INIT-EL-02-1', kind: 'initiative', itemId: 'INIT-EL-02', status: 'tentative', act: 'made', day: T - 20, by: 'corey@celadyne.com', basis: 'grant', decideBy: T + 60, decides: 'DOE award notice' },
  { id: 'CMT-OBJ-BD-2027Q1-01-1', kind: 'objective', itemId: 'OBJ-BD-2027Q1-01', status: 'tentative', act: 'made', day: T - 10, by: 'corey@celadyne.com', basis: 'customer', decideBy: T + 45, decides: 'Utility RFP outcome' },
  { id: 'CMT-MS-FC-01-02-1', kind: 'milestone', itemId: 'MS-FC-01-02', status: 'tentative', act: 'made', day: T - 5, by: 'corey@celadyne.com', basis: 'capacity', decideBy: T + 30, decides: 'Line 2 capacity plan' }];
s.step('Tentative: Leave out, Include or Only, each audience its own', () => {
  const v0 = s.c.D.version;
  s.click('Only', { tag: 'button', within: 'Tentative goals' });
  s.eq('Only, with none in the plan: nothing to save, and why', [pressed('Tentative goals'), D().empty, D().emptyText, D().off], [['Only'], true, 'Nothing to show: no tentative goals in view. Choose Include, or clear a filter.', true]);
  s.eq('its hint, and kept', [D().tentHint, stored('corey@celadyne.com').general.tent], ['Only what isn’t committed yet, hatched, in its lanes.', 'only']);
  change((Dd) => { Dd.portfolio.commitState = TENT3(Dd.today); });
  s.ok(!D().empty && !D().off, 'three tentative goals arrive: an image to save');
  const t = svgText();
  const shows = (start) => svgText().some((x) => x.indexOf(start) === 0);   // a name may wrap: its first words
  s.ok(shows('Cut stack cost 18%') && shows('Build the Q1') && shows('First 300 cm² MEA shipped'), 'the three: Cut stack cost 18%, the hydrogen-hub pipeline, the first 300 cm² MEA');
  s.ok(!shows('Lock Tera 25-30-R5') && !shows('Qualify HP6-12') && !shows('Pilot line ready for customer audit') && !shows('Root-cause AST'), 'nothing committed');
  s.eq('the words say so', [D().scope, t[1]], ['From the Gantt as it stands: tentative goals only. Pick divisions, products or models below; the Gantt’s other filters and Timeframe still apply.', 'Tentative goals only, as of October 13, 2026']);
  s.click('Include', { tag: 'button', within: 'Tentative goals' });
  s.eq('Include', [pressed('Tentative goals'), D().tentHint, D().notes.filter((n) => /tentative/.test(n.t))], [['Include'], 'Hatched, as on the Gantt.', []]);
  s.ok(shows('Lock Tera 25-30-R5') && shows('Root-cause AST') && shows('Cut stack cost 18%') && svgOf().indexOf('url(#pxTent)') >= 0, 'everything, the three hatched');
  s.click('Leave out', { tag: 'button', within: 'Tentative goals' });
  s.eq('Leave out: the note says how many, and how to show them', [D().tentHint, D().notes.map((n) => n.t).filter((t) => /left out/.test(t))], ['Left out: they aren’t commitments yet.', ['3 tentative goals left out. Choose Include, under Tentative, to show them hatched.']]);
  s.ok(!shows('Cut stack cost 18%') && !shows('Build the Q1') && !shows('First 300 cm² MEA shipped') && shows('Lock Tera 25-30-R5'), 'none of them, the rest all there');
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('technical: its own choice, Include', pressed('Tentative goals'), ['Include']);
  s.click('Only', { tag: 'button', within: 'Tentative goals' });
  s.ok(svgText().indexOf('As of October 13, 2026. Tentative goals only.') >= 0 && !shows('Lock Tera 25-30-R5') && shows('Cut stack cost 18%') && shows('Stack cost-down') && shows('Electrolyzer'), 'technical, Only: the three and the rows above them');
  s.eq('each kept for its audience', [stored('corey@celadyne.com').general.tent, stored('corey@celadyne.com').technical.tent], ['out', 'only']);
  s.click('Include', { tag: 'button', within: 'Tentative goals' });
  s.click('key:pex.aud=~General audience', IN);
  s.eq('back to general: Leave out still', pressed('Tentative goals'), ['Leave out']);
  change((Dd) => { Dd.portfolio.commitState = []; });
  s.eq('exporting wrote nothing of its own', s.c.D.version, v0 + 2);
});

s.step('the words: a title of its own names the file; the line under it lasts the session; confidential', () => {
  s.type('Title', 'Q4 board update', IN);
  s.eq('title', [D().titleV, D().file, svgText()[0]], ['Q4 board update', 'q4-board-update-2026-10-13.png', 'Q4 board update']);
  s.type('Line under the title', 'For the December board', IN);
  s.eq('the line under it', [D().subV, svgText()[1]], ['For the December board', 'For the December board']);
  s.ok(!('sub' in stored('corey@celadyne.com')), 'not kept in this browser: it names a date');
  s.eq('the title is', stored('corey@celadyne.com').general.title, 'Q4 board update');
  s.check('Mark it confidential', true, IN);
  s.ok(svgText().indexOf('Confidential') >= 0 && stored('corey@celadyne.com').conf === true, 'Confidential, kept');
  s.check('Mark it confidential', false, IN);
  s.type('Line under the title', '', IN);
  s.eq('cleared: written from the date again', [D().subV, svgText()[1]], ['', 'As of October 13, 2026']);
  s.type('Title', '', IN);
  s.eq('a blank title: the default, in the image and the file', [D().titleV, svgText()[0], D().file], ['', 'R&D roadmap', 'rd-roadmap-2026-10-13.png']);
});

s.step('size, colors and file: what the caption and the button say', () => {
  s.click('Letter', { tag: 'button', within: 'Size' });
  s.eq('Letter', [pressed('Size'), D().dims], [['Letter'], '3300 × 2550 px, 300 dpi: Letter, landscape']);
  s.click('A4', { tag: 'button', within: 'Size' });
  s.eq('A4', D().dims, '3508 × 2480 px, 300 dpi: A4, landscape');
  s.click('Fit the rows', { tag: 'button', within: 'Size' });
  const fit = s.ns.PEX.render(s.c, s.c.ctx, s.ns.PEX.opts(s.c));
  s.eq('Fit the rows', D().dims, (fit.w * 2) + ' × ' + (fit.h * 2) + ' px, 192 dpi: twice the drawing');
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.click('Black and white', { tag: 'button', within: 'Colors' });
  s.ok(svgOf().indexOf('#12784A') < 0 && svgOf().indexOf('url(#pxBadBW)') >= 0, 'black and white');
  s.click('Color', { tag: 'button', within: 'Colors' });
  s.click('SVG', { tag: 'button', within: 'File' });
  s.eq('SVG', [D().dlLabel, D().file, D().dims, D().fmtHint], ['Download SVG', 'rd-roadmap-2026-10-13.svg', '1920 × 1080, a vector drawing: sharp at any size', 'For design tools and documents: stays sharp at any size.']);
  s.click('PDF', { tag: 'button', within: 'File' });
  s.eq('PDF', [D().dlLabel, D().file, D().dims, D().fmtHint], ['Save as PDF', 'rd-roadmap-2026-10-13.pdf', 'One page, a 16:9 slide page', 'Opens the print dialog in a new tab, set to the page: choose Save as PDF.']);
  s.click('PNG', { tag: 'button', within: 'File' });
  s.eq('all kept', [stored('corey@celadyne.com').size, stored('corey@celadyne.com').colors, stored('corey@celadyne.com').fmt], [{ general: 'slide', technical: 'fit' }, 'color', 'png']);
});

/* Custom (December 11, R-1 A): a width and height of your own, typed in two boxes; the chart laid out for the shape */
/* Scale (December 14, F-1 A and F-2 A): Fill or Fit, by real clicks; Fill by default; one choice for both audiences */
const scaleButtons = () => s.all((el) => el.tag === 'button', { within: 'Scale' }).map((el) => textOf(el));
s.step('Scale: Fill by default on a slide, a page or a shape; Fit one click away, and kept', () => {
  s.click('Off', { tag: 'button', within: 'Minimum text size' });   // Fill's and Fit's notes show when no minimum is held in their place
  s.eq('on the slide: Fill and Fit, Fill pressed', [scaleButtons(), pressed('Scale')], [['Fill', 'Fit'], ['Fill']]);
  s.eq('what Fill does', D().scaleHint, 'Fills the page edge to edge: the chart is laid out wider or narrower, and its text grows or shrinks to suit, never stretched.');
  s.check('Owners', true, IN);
  const filled = svgOf();
  s.ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1920" height="1080"/.test(filled) && filled.indexOf('<g transform="translate(0 0) scale(') >= 0, 'owners on a slide, Fill: drawn from the left edge to the right');
  s.click('Fit', { tag: 'button', within: 'Scale' });
  s.eq('Fit', [pressed('Scale'), D().scaleHint], [['Fit'], 'Text at a slide’s size, shrunk only if the plan needs more room; any room left stays white.']);
  s.ok(/^Shrunk to \d+% to fit a slide\. Fit the rows keeps the full size\.$/.test(D().notes[0].t) && svgOf() !== filled && svgOf().indexOf('<g transform="translate(0 0) scale(') < 0, 'the preview shrinks to fit, centered, and says so');
  s.eq('kept for him', stored('corey@celadyne.com').scale, 'fit');
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('technical, Fit the rows: no scale to choose', scaleButtons(), []);
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.eq('technical on a slide: the same choice, Fit', pressed('Scale'), ['Fit']);
  s.click('Fit the rows', { tag: 'button', within: 'Size' });
  s.click('key:pex.aud=~General audience', IN);
  ['Letter', 'A4', 'Custom'].forEach((z) => { s.click(z, { tag: 'button', within: 'Size' }); s.eq(z + ': Scale there', pressed('Scale'), ['Fit']); });
  s.eq('Custom’s hint under Fit: its text keeps its size', D().ratioHint, 'Text keeps its size: the chart is laid out for the shape, never stretched.');
  s.click('Fill', { tag: 'button', within: 'Scale' });
  s.eq('under Fill: laid out for the shape', [pressed('Scale'), D().ratioHint, stored('corey@celadyne.com').scale], [['Fill'], 'The chart is laid out for the shape, never stretched.', 'fill']);
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.check('Owners', false, IN);
  s.eq('back on the slide: Fill', pressed('Scale'), ['Fill']);
  s.click('10 pt', { tag: 'button', within: 'Minimum text size' });
});

/* Minimum text size (December 14, M-1 A to M-3 A): Off, 8, 10 or 12 pt, 10 on a slide or shape and 8 on paper. The
   general image holds it (H-1 A and H-2 A): words under it raised to it, labels beside their bars, the spacing closed up,
   then words given way, said in a note; a plan the page can't hold even so is flagged, as a technical image is */
const minButtons = () => s.all((el) => el.tag === 'button', { within: 'Minimum text size' }).map((el) => textOf(el));
const typeRatio2 = (w, h) => { s.type('Width', w, Object.assign({ tag: 'input' }, IN)); s.type('Height', h, Object.assign({ tag: 'input' }, IN)); };
const flagged = () => D().flags.map((f) => [f.title, f.line, f.more]);
const flagEls = () => s.all((el) => /\bpex-flag\b/.test(el.attrs.class || ''), IN);
const notesNow = () => D().notes.map((n) => n.t);
const HELD = 'Words smaller than this on the slide are raised to it; a label too long for its bar sits beside it.';
const BARS = ': each bar’s icon still shows its status, and the timeline its dates.';
s.step('Minimum: held at 10 pt on a slide and 8 on paper; words given way are named; a plan too big for the page is flagged; Download always works', () => {
  s.eq('on the slide: Off to 12 pt, 10 pressed', [minButtons(), pressed('Minimum text size')], [['Off', '8 pt', '10 pt', '12 pt'], ['10 pt']]);
  s.eq('what it does: held, every word 10 pt or more', D().minHint, HELD + ' Here every word is 10 pt or more.');
  s.ok(Math.abs(smallestPt() - 10) < 0.01, 'the preview’s smallest words at 10 pt on the slide: ' + smallestPt().toFixed(3));
  s.eq('nothing left out, nothing flagged, the remembered line beside Download', [notesNow(), D().hasFlags, flagEls().length, D().noFlag, D().remember, D().off], [[], false, 0, true, 'Your choices are remembered in this browser.', false]);
  s.ok(svgJoined().indexOf('Lock Tera 25-30-R5 components') >= 0 && svgJoined().indexOf('Off track, Oct 1 to Nov 20') >= 0, 'every word kept: the label beside its bar reads whole, its dates too');
  s.click('12 pt', { tag: 'button', within: 'Minimum text size' });
  s.eq('12 pt: held, the words that gave way named under the preview', [D().minHint, notesNow(), D().hasFlags, stored('corey@celadyne.com').min],
    [HELD + ' Here every word is 12 pt or more.', ['To hold 12 pt on the slide, the status words and dates on the bars and the lanes’ spans are left out' + BARS], false, { screen: 12, paper: 8 }]);
  s.ok(Math.abs(smallestPt() - 12) < 0.01 && svgJoined().indexOf('Off track, Oct 1 to Nov 20') < 0 && svgJoined().indexOf('Jul 2026 to Mar 2027') < 0 && svgJoined().indexOf('Dec 18, planned Dec 11') >= 0,
    'the preview at 12 pt: no dates on the bars, no lane spans, the milestones’ dates kept');
  s.click('8 pt', { tag: 'button', within: 'Minimum text size' });
  s.eq('8 pt: held, nothing left out, and kept', [pressed('Minimum text size'), D().minHint, notesNow(), stored('corey@celadyne.com').min], [['8 pt'], HELD + ' Here every word is 8 pt or more.', [], { screen: 8, paper: 8 }]);
  const held8 = svgOf();
  s.click('Off', { tag: 'button', within: 'Minimum text size' });
  s.eq('Off: every word at its usual size, the size still given, nothing flagged', [D().minHint, D().hasFlags, notesNow()],
    ['No minimum: words keep their usual sizes. Here the smallest come out at 7 pt: the dates and status under each bar.', false, []]);
  s.ok(svgOf() !== held8 && Math.abs(smallestPt() - 6.93) < 0.01, 'the image as laid out: its smallest words 6.93 pt');
  /* paper keeps its own */
  s.click('Letter', { tag: 'button', within: 'Size' });
  s.eq('Letter: 8 pt, paper’s own, held', [pressed('Minimum text size'), D().minHint, notesNow(), D().hasFlags],
    [['8 pt'], 'Words smaller than this on the page are raised to it; a label too long for its bar sits beside it. Letter and A4 keep their own minimum. Here every word is 8 pt or more.', [], false]);
  s.click('12 pt', { tag: 'button', within: 'Minimum text size' });
  s.eq('12 on paper, kept apart from slides; on Letter the bars’ status words and dates give way', [stored('corey@celadyne.com').min, notesNow()],
    [{ screen: 0, paper: 12 }, ['To hold 12 pt on the page, the status words and dates on the bars are left out' + BARS]]);
  s.click('A4', { tag: 'button', within: 'Size' });
  s.eq('A4: paper’s too', pressed('Minimum text size'), ['12 pt']);
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.eq('back on the slide: Off, as he left it', [pressed('Minimum text size'), D().hasFlags, notesNow()], [['Off'], false, []]);
  s.click('10 pt', { tag: 'button', within: 'Minimum text size' });
  /* under Fit, held at the slide's own width */
  s.click('Fit', { tag: 'button', within: 'Scale' });
  s.eq('under Fit: held too', [D().minHint, D().hasFlags, svgOf().indexOf('scale(') < 0], [HELD + ' Here every word is 10 pt or more.', false, true]);
  s.ok(Math.abs(smallestPt() - 10) < 0.01, 'at the slide’s own width, its smallest words 10 pt');
  s.click('Fill', { tag: 'button', within: 'Scale' });
  /* owners, ticked: they stay; the bars’ status words and dates and the milestones’ dates make room */
  s.check('Owners', true, IN);
  s.eq('with owners: the bars’ status words and dates and the milestones’ dates left out, the owners kept', [notesNow(), svgJoined().indexOf('Toru Hayashi') >= 0, D().hasFlags],
    [['To hold 10 pt on the slide, the status words and dates on the bars and the milestones’ dates are left out' + BARS], true, false]);
  s.check('Owners', false, IN);
  /* Fit the rows: no page */
  s.click('Fit the rows', { tag: 'button', within: 'Size' });
  s.eq('Fit the rows: no minimum, nothing flagged', [minButtons(), D().hasFlags, D().noFlag], [[], false, true]);
  /* a plan the page can't hold: 21:9 at 12 pt */
  s.click('Custom', { tag: 'button', within: 'Size' });
  typeRatio2('21', '9');
  s.click('12 pt', { tag: 'button', within: 'Minimum text size' });
  s.eq('21:9 at 12 pt: more than it holds, flagged with how small, what gave way and what would help', flagged(),
    [['Text under your 12 pt minimum', 'This plan needs more room than its page has at 12 pt: its words come out at 11.5 pt at the least, with the status words and dates on the bars, the milestones’ dates and the lanes’ spans left out.',
      'Each division alone holds 12 pt. Pick fewer under What it covers, or a shorter Timeframe on the Gantt, to hold it.']]);
  s.ok(flagEls().length === 1 && flagEls()[0].attrs.role === 'status' && /^Text under your 12 pt minimum/.test(textOf(flagEls()[0]).trim()), 'drawn as a warning, read out as a status');
  s.eq('beside Download: the flag in place of the remembered line; Download and Copy still work; no note beside the flag', [D().footFlag, D().noFlag, D().off, D().dlLabel, notesNow(), D().minHint],
    ['Text under your 12 pt minimum', false, false, 'Download PNG', [], HELD.replace('the slide', 'its page')]);
  const title0 = D().titleV;
  s.type('Title', 'R&D roadmap for the board: membranes, stacks and the Tera skid pilot', IN);
  s.eq('with a title too long for it too: both flags, and both beside Download, the second after a semicolon', [D().flags.map((f) => f.title), D().footFlag],
    [['Text under your 12 pt minimum', 'The title is cut short'], 'Text under your 12 pt minimum; the title is cut short']);
  s.type('Title', title0, IN);
  s.check('~Electrolyzer', true, IN);
  s.eq('Electrolyzer alone at 21:9: held at 12, nothing flagged', [D().hasFlags, /^Words smaller than this on its page are raised to it; .* Here every word is 12 pt or more\.$/.test(D().minHint)], [false, true]);
  s.check('~Electrolyzer', false, IN);
  s.click('10 pt', { tag: 'button', within: 'Minimum text size' });
  typeRatio2('2', '3');
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  /* technical, on a slide: flagged as before */
  s.click('key:pex.aud=~Technical audience', IN);
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.eq('a technical slide: flagged, Fit the rows offered, Fill’s size note giving way to the flag', [D().minHint, flagged(), notesNow()], ['Flags words smaller than this on the slide. Here the smallest come out at 3 pt: the KR and gate tags.',
    [['Text under your 10 pt minimum', 'The smallest words, the KR and gate tags, come out at 3 pt on the slide; the row names at 4 pt.', 'Fit the rows keeps every row at full size, for reading close up or in print.']], []]);
  s.click('Off', { tag: 'button', within: 'Minimum text size' });
  s.eq('Off: nothing flagged, the size still given, Fill’s note back', [D().minHint, D().hasFlags, notesNow().length], ['No minimum: nothing is flagged. Here the smallest come out at 3 pt: the KR and gate tags.', false, 1]);
  s.click('10 pt', { tag: 'button', within: 'Minimum text size' });
  s.click('Letter', { tag: 'button', within: 'Size' });
  s.ok(/^Flags words smaller than this on the page; Letter and A4 keep their own minimum\. Here the smallest come out at [\d.]+ pt: the KR and gate tags\.$/.test(D().minHint), 'technical on Letter: paper’s own minimum, said: ' + D().minHint);
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.click('Fit the rows', { tag: 'button', within: 'Size' });
  s.click('key:pex.aud=~General audience', IN);
  /* a long title: cut short and flagged, held or not */
  const title = D().titleV, longT = 'R&D roadmap for the board: membranes, stacks and the Tera skid pilot';
  s.type('Title', longT, IN);
  s.eq('the whole plan, held: the title alone flagged, beside Download too', [D().flags.map((f) => f.title), D().footFlag], [['The title is cut short'], 'The title is cut short']);
  s.type('Title', title, IN);
  s.check('~Electrolyzer', true, IN);
  s.eq('Electrolyzer alone: 10 pt already, drawn as it is, nothing flagged', [D().hasFlags, D().minHint], [false, HELD + ' Here the smallest come out at 10 pt: the dates and status under each bar.']);
  s.type('Title', longT, IN);
  const cut = svgText()[0];
  s.ok(/^R&D roadmap for the .*…$/.test(cut), 'a title too long for the slide: drawn cut short, “' + cut + '”');
  s.eq('and flagged, with the size passing', [flagged(), D().footFlag], [[['The title is cut short', '“' + cut + '”.', 'Shorten it under Words, or pick a wider shape, to fit it whole.']], 'The title is cut short']);
  s.type('Title', title, IN);
  s.check('~Electrolyzer', false, IN);
  s.eq('back: the whole plan held at 10, nothing flagged', [D().titleV, D().flags, D().minHint], [title, [], HELD + ' Here every word is 10 pt or more.']);
});

const ratioBoxes = () => s.all((el) => el.tag === 'input' && (el.attrs['aria-label'] === 'Width' || el.attrs['aria-label'] === 'Height'), IN).map((el) => el.attrs['aria-label']);
const typeRatio = (w, h) => { if (w != null) s.type('Width', w, Object.assign({ tag: 'input' }, IN)); if (h != null) s.type('Height', h, Object.assign({ tag: 'input' }, IN)); };
s.step('Custom: a width and height of your own, 2:3 to start; the caption names the shape', () => {
  s.eq('no boxes until Custom', ratioBoxes(), []);
  s.click('Custom', { tag: 'button', within: 'Size' });
  s.eq('Custom: its two boxes, 2:3', [pressed('Size'), ratioBoxes(), D().ratioW, D().ratioH], [['Custom'], ['Width', 'Height'], '2', '3']);
  s.eq('what they do', D().ratioHint, 'The chart is laid out for the shape, never stretched.');
  s.eq('the caption: twice the drawing at 288 dpi, and the shape', [D().file, D().dims], ['rd-roadmap-2026-10-13.png', '2352 × 3528 px, 288 dpi: a custom 2:3 shape']);
  s.ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1176" height="1764" viewBox="0 0 1176 1764"/.test(svgOf()), 'the preview: the drawing laid out 1176 × 1764');
  typeRatio('21', '9');
  s.eq('21:9', [D().ratioW, D().ratioH, D().dims, D().notes.map((n) => n.t), D().flags.map((f) => f.line)],
    ['21', '9', '4400 × 1886 px, 288 dpi: a custom 21:9 shape', ['To hold 10 pt on its page, the status words and dates on the bars are left out: each bar’s icon still shows its status, and the timeline its dates.'], []]);
  s.eq('kept for him: Custom, and one shape', [stored('corey@celadyne.com').size, stored('corey@celadyne.com').ratio], [{ general: 'custom', technical: 'fit' }, { w: 21, h: 9 }]);
  ['0', '', '120', 'abc', '-4'].forEach((v) => { typeRatio(v, null); s.eq('a width of “' + v + '”: not a shape, 21:9 kept', [D().ratioW, stored('corey@celadyne.com').ratio], ['21', { w: 21, h: 9 }]); });
  typeRatio(null, '0.05');
  s.eq('a height under 0.1: kept as it was', D().ratioH, '9');
  typeRatio('8', '1');
  s.eq('8:1: drawn 4:1, and the hint says so', [D().dims, D().ratioHint], ['5760 × 1440 px, 288 dpi: a custom 4:1 shape', 'Drawn 4:1, the widest it goes: Custom runs from 4:1 (wide) to 1:2 (tall).']);
  typeRatio('1', '5');
  s.eq('1:5: drawn 1:2', [D().dims, D().ratioHint], ['2160 × 4320 px, 288 dpi: a custom 1:2 shape', 'Drawn 1:2, the tallest it goes: Custom runs from 4:1 (wide) to 1:2 (tall).']);
  typeRatio('1.5', '1');
  s.eq('1.5:1, as typed', D().dims, '3528 × 2352 px, 288 dpi: a custom 1.5:1 shape');
  typeRatio('2', '3');
  s.click('SVG', { tag: 'button', within: 'File' });
  s.eq('SVG', D().dims, '1176 × 1764, a vector drawing: sharp at any size');
  s.click('PDF', { tag: 'button', within: 'File' });
  s.eq('PDF: a page that shape', D().dims, 'One page, 2:3, portrait');
  s.click('PNG', { tag: 'button', within: 'File' });
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('technical: its own size, no boxes', [pressed('Size'), ratioBoxes()], [['Fit the rows'], []]);
  s.click('Custom', { tag: 'button', within: 'Size' });
  s.eq('technical Custom: the same shape, 1800 wide at least for its columns', [D().ratioW, D().ratioH, D().dims], ['2', '3', '3344 × 5016 px, 268 dpi: a custom 2:3 shape']);
  s.click('Fit the rows', { tag: 'button', within: 'Size' });
  s.click('key:pex.aud=~General audience', IN);
  s.eq('general: Custom still', [pressed('Size'), D().ratioW, D().ratioH], [['Custom'], '2', '3']);
});

s.step('Custom: Download PNG at its pixels and dpi; Save as PDF on a page that shape', () => {
  made.length = 0; anchors = [];
  withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' }));
  s.eq('made once, at 2352 × 3528 and 288 dpi', made.map((m) => [m.w, m.h, m.dpi]), [[2352, 3528, 288]]);
  s.eq('from the drawing in the preview', made[0].svg, svgOf());
  s.eq('said', lastToast(), 'Downloaded rd-roadmap-2026-10-13.png, 2352 × 3528.');
  s.click('PDF', { tag: 'button', within: 'File' });
  const written = [];
  const tab = { document: { open() {}, write(h) { written.push(h); }, close() {} } };
  const realOpen = global.window.open;
  global.window.open = () => tab;
  try { s.click('Save as PDF', { tag: 'button', within: 'Editor' }); } finally { global.window.open = realOpen; }
  s.ok(written[0].indexOf('@page{size:8.17in 12.25in;margin:0}') >= 0, 'the print page: 8.17 × 12.25 in');
  s.eq('said', lastToast(), 'The print dialog opens in a new tab, set to 2:3, portrait. Choose Save as PDF.');
  s.click('PNG', { tag: 'button', within: 'File' });
  s.click('Slide 16:9', { tag: 'button', within: 'Size' });
  s.eq('back to the slide: no boxes, the shape kept for next time', [ratioBoxes(), D().dims, stored('corey@celadyne.com').ratio], [[], '3840 × 2160 px, 288 dpi: a 16:9 slide page', { w: 2, h: 3 }]);
});

/* ------------------------------------------------------------------ the files */
s.step('Download PNG: the image at the slide’s pixels and dpi, saved under its name', () => {
  made.length = 0; anchors = [];
  withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' }));
  s.eq('made once, at 3840 × 2160 and 288 dpi', made.map((m) => [m.w, m.h, m.dpi]), [[3840, 2160, 288]]);
  s.eq('from the drawing in the preview', made[0].svg, svgOf());
  s.eq('saved', anchors.map((a) => [a.tag, a.download, /^blob:/.test(a.href), a.rel]), [['a', 'rd-roadmap-2026-10-13.png', true, 'noopener']]);
  s.eq('said', lastToast(), 'Downloaded rd-roadmap-2026-10-13.png, 3840 × 2160.');
  s.eq('the dialog stays open for another', sheetKind(), 'pex.dlg');
});

s.step('Download SVG: the drawing itself', () => {
  s.click('SVG', { tag: 'button', within: 'File' });
  made.length = 0; anchors = [];
  let blob = null;
  const realCreate = URL.createObjectURL;
  URL.createObjectURL = (b) => { blob = b; return realCreate.call(URL, b); };
  try { withDocument(() => s.click('Download SVG', { tag: 'button', within: 'Editor' })); } finally { URL.createObjectURL = realCreate; }
  s.eq('no canvas', made.length, 0);
  s.eq('saved', anchors.map((a) => a.download), ['rd-roadmap-2026-10-13.svg']);
  s.eq('an SVG, the drawing’s bytes', [blob && blob.type, blob && blob.size], ['image/svg+xml', Buffer.byteLength(svgOf())]);
  s.eq('said', lastToast(), 'Downloaded rd-roadmap-2026-10-13.svg.');
  s.click('PNG', { tag: 'button', within: 'File' });
});

s.step('Save as PDF: a new tab with the print page, sized to the slide; a refused tab says so', () => {
  s.click('PDF', { tag: 'button', within: 'File' });
  const written = [];
  const tab = { document: { open() { written.push('open'); }, write(h) { written.push(h); }, close() { written.push('close'); } } };
  const realOpen = global.window.open;
  global.window.open = (url, target) => { written.push('window.open ' + url + ' ' + target); return tab; };
  try { s.click('Save as PDF', { tag: 'button', within: 'Editor' }); } finally { global.window.open = realOpen; }
  s.eq('a blank tab, opened, written once, closed', [written[0], written[1], written[3], written.length], ['window.open  _blank', 'open', 'close', 4]);
  s.ok(written[2].indexOf('@page{size:13.333in 7.5in;margin:0}') >= 0 && written[2].indexOf('<title>rd-roadmap-2026-10-13</title>') >= 0 && written[2].indexOf('window.print()') >= 0, 'the print page: the slide’s size, the file’s name, the dialog');
  s.eq('said', lastToast(), 'The print dialog opens in a new tab, set to a 16:9 slide page. Choose Save as PDF.');
  global.window.open = () => null;
  try { s.click('Save as PDF', { tag: 'button', within: 'Editor' }); } finally { global.window.open = realOpen; }
  s.eq('pop-ups blocked', lastToast(), 'Your browser didn’t open the print tab. Allow pop-ups for this page, or download the PNG.');
  s.click('PNG', { tag: 'button', within: 'File' });
});

s.step('Copy image: the PNG on the clipboard, given as a promise inside the click; a refusal says so', () => {
  made.length = 0;
  const items = [];
  global.ClipboardItem = class { constructor(o) { items.push(o); } };
  const cb = global.window.navigator.clipboard;
  cb.write = (arr) => { items.push({ wrote: arr.length }); return sync(null); };
  try {
    s.click('Copy image', { tag: 'button', within: 'Editor' });
    s.eq('a PNG made at the slide’s size', made.map((m) => [m.w, m.h, m.dpi]), [[3840, 2160, 288]]);
    s.ok(items.length === 2 && items[0]['image/png'] && typeof items[0]['image/png'].then === 'function' && items[1].wrote === 1, 'one ClipboardItem, its PNG a promise');
    s.eq('said', lastToast(), 'Copied the image, 3840 × 2160. Paste it into a slide, an email or a chat.');
    cb.write = () => sync(null, true);
    s.click('Copy image', { tag: 'button', within: 'Editor' });
    s.eq('refused', lastToast(), 'Copying the image didn’t work here. Download it instead.');
    delete cb.write;
    s.click('Copy image', { tag: 'button', within: 'Editor' });
    s.eq('no image clipboard in this browser', lastToast(), 'Copying the image didn’t work here. Download it instead.');
  } finally { delete global.ClipboardItem; delete cb.write; }
});

s.step('a browser that can’t make the PNG says so, and offers SVG', () => {
  pngFails = true; anchors = [];
  try { withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' })); } finally { pngFails = false; }
  s.eq('nothing saved', anchors, []);
  s.eq('said', lastToast(), 'The image couldn’t be made in this browser. Try SVG.');
  s.clean('the files');
});

/* ------------------------------------------------------------------ an empty image, the Gantt's view */
s.step('the image follows the Gantt’s filters; nothing in view: nothing to save, and why', () => {
  close();
  s.eq('closed', sheetKind(), '');
  s.type('Division', 'DIV-EL');
  s.click('Export image', { tag: 'button' });
  s.eq('it says what it holds', [D().scope, svgText()[1]], ['From the Gantt as it stands: Electrolyzer. Pick divisions, products or models below; the Gantt’s other filters and Timeframe still apply.', 'Electrolyzer, as of October 13, 2026']);
  s.ok(svgText().indexOf('Fuel Cell') < 0 && svgText().indexOf('Electrolyzer') >= 0, 'Electrolyzer’s lanes only');
  close();
  s.type('Division', 'DIV-PT');
  s.click('Export image', { tag: 'button' });
  s.eq('empty', [D().hasImg, D().empty, D().emptyText, D().file, D().dims], [false, true, 'Nothing to show: the Gantt has nothing in view. Clear a filter or widen the Timeframe.', '', '']);
  const btns = ['Copy image', 'Download PNG'].map((t) => s.find(t, { tag: 'button', within: 'Editor' }));
  s.eq('both off, with a reason', btns.map((b) => [b.attrs.disabled, b.attrs['data-off']]), [[true, 'Nothing to save: the image is empty. Clear a filter or widen the Timeframe on the Gantt.'], [true, 'Nothing to save: the image is empty. Clear a filter or widen the Timeframe on the Gantt.']]);
  const n = toasts(); made.length = 0; anchors = [];
  withDocument(() => { s.fire(btns[1], 'onClick'); s.fire(s.find('Copy image', { tag: 'button', within: 'Editor' }), 'onClick'); });
  s.eq('a click anyway does nothing', [toasts(), made.length, anchors.length], [n, 0, 0]);
  close();
  s.type('Division', '');
  s.clean('filters');
});

/* ------------------------------------------------------------------ what it covers (X-1 to X-3) */
const rowsShown = () => s.all((el) => el.tag === 'label' && /\bpex-node\b/.test(el.attrs.class || ''), IN);
const rowOf = (name) => rowsShown().find((el) => textOf(el).indexOf(name) === 0);
const tickedNow = () => rowsShown().filter((el) => /\bon\b/.test(el.attrs.class || '')).map((el) => D().cov.rows[rowsShown().indexOf(el)].label);

s.step('What it covers: every division with work, its products and models, with the objectives each holds in view', () => {
  s.click('Export image', { tag: 'button' });
  s.eq('nine rows, in the tree’s order', rowsShown().map((el) => textOf(el)), ['Fuel Cell 5', 'HP membrane 5', 'HP6-12 5', 'Electrolyzer 3', 'Tera stack 3', 'Tera 25-30-R5 2', 'Tera system 0', 'Tera 250 kW skid 0', 'Business Development 2']);
  s.eq('indented by depth; nothing in view: greyed', rowsShown().map((el) => (el.attrs.class.match(/pex-d\d/) || [''])[0] + (/\bzero\b/.test(el.attrs.class) ? ' zero' : '')), ['pex-d0', 'pex-d1', 'pex-d2', 'pex-d0', 'pex-d1', 'pex-d2', 'pex-d1 zero', 'pex-d2 zero', 'pex-d0']);
  s.eq('each count says what it counts', D().cov.rows[0].countWord, '5 objectives in view');
  s.eq('nothing ticked', [tickedNow(), D().cov.canClear, D().cov.canMatch, s.has('Clear', { tag: 'button', within: 'What it covers' }), s.has('Match the Gantt', { tag: 'button', within: 'What it covers' })], [[], false, false, false, false]);
  s.eq('the hint', D().cov.hint, 'Nothing ticked: everything the Gantt shows. Tick to show only some divisions, products or models.');
});

s.step('ticks by real clicks: Electrolyzer, Tera 25-30-R5 and Business Development', () => {
  const v0 = s.c.D.version, f0 = JSON.stringify(s.c.state.f);
  s.check('~Electrolyzer', true, IN);
  s.ok(svgText().indexOf('Electrolyzer, as of October 13, 2026') >= 0 && svgText().indexOf('Fuel Cell') < 0, 'Electrolyzer alone');
  s.check('~Tera 25-30-R5', true, IN);
  s.check('~Business Development', true, IN);
  s.eq('ticked', tickedNow(), ['Electrolyzer', 'Tera 25-30-R5', 'Business Development']);
  s.ok(/narrowed/.test(textOf(rowOf('Electrolyzer'))) && !/narrowed/.test(textOf(rowOf('Tera 25-30-R5'))), 'Electrolyzer says narrowed: a tick under it counts instead');
  const t = svgText();
  s.eq('the line under the title', t[1], 'Tera 25-30-R5 and Business Development, as of October 13, 2026');
  s.ok(t.indexOf('Tera component lock') >= 0 && t.indexOf('Utility pilot program') >= 0 && t.indexOf('Stack cost-down') < 0 && t.indexOf('Roll-to-roll membrane scale-up') < 0, 'the image: Tera component lock and Utility pilot program only');
  s.eq('the counts at the top', t.filter((x) => /objectives on this roadmap|at risk|off track/.test(x)).sort(), ['1 at risk', '3 off track', '4 objectives on this roadmap']);
  s.eq('the hint and the subtitle', [D().cov.hint, D().scope], ['In the image: Tera 25-30-R5 and Business Development. A tick on a product or model narrows its division to it.', 'From the Gantt as it stands: Tera 25-30-R5 and Business Development. Pick divisions, products or models below; the Gantt’s other filters and Timeframe still apply.']);
  s.eq('Clear offered; Match the Gantt not (the Gantt has no division or product filter)', [s.has('Clear', { tag: 'button', within: 'What it covers' }), s.has('Match the Gantt', { tag: 'button', within: 'What it covers' })], [true, false]);
  s.eq('the Gantt, the plan and the browser untouched', [JSON.stringify(s.c.state.f), s.c.D.version, 'picks' in (stored('corey@celadyne.com') || {})], [f0, v0, false]);
  s.click('key:pex.aud=~Technical audience', IN);
  s.ok(svgText().indexOf('Tera component lock') >= 0 && svgText().indexOf('Stack cost-down') < 0 && svgText().indexOf('Roll-to-roll membrane scale-up') < 0, 'the technical image follows');
  s.eq('its line', svgText()[1], 'As of October 13, 2026. Tera 25-30-R5 and Business Development.');
  s.click('key:pex.aud=~General audience', IN);
  made.length = 0; anchors = [];
  withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' }));
  s.eq('downloaded as shown', [made.length, made[0].svg === svgOf(), anchors.map((a) => a.download)], [1, true, ['rd-roadmap-2026-10-13.png']]);
  s.check('~Tera 25-30-R5', false, IN);
  s.ok(svgText().indexOf('Stack cost-down') >= 0 && !/narrowed/.test(textOf(rowOf('Electrolyzer'))), 'unticked: all of Electrolyzer again');
  s.click('Clear', { tag: 'button', within: 'What it covers' });
  s.eq('Clear: nothing ticked, everything', [tickedNow(), svgText()[1], svgText().indexOf('10 objectives on this roadmap') >= 0], [[], 'As of October 13, 2026', true]);
  s.clean('ticks');
});

s.step('a row with nothing in view can be ticked: an empty image, nothing to save, and why', () => {
  s.check('~Tera system', true, IN);
  s.eq('empty', [D().empty, D().hasImg], [true, false]);
  s.eq('Download off, with its reason', [s.find('Download PNG', { tag: 'button', within: 'Editor' }).attrs.disabled, s.find('Download PNG', { tag: 'button', within: 'Editor' }).attrs['data-off']], [true, 'Nothing to save: the image is empty. Clear a filter or widen the Timeframe on the Gantt.']);
  s.click('Clear', { tag: 'button', within: 'What it covers' });
  s.eq('cleared', D().hasImg, true);
});

s.step('the dialog starts from the Gantt’s filters; Fuel Cell added; Match the Gantt goes back (X-1)', () => {
  close();
  s.type('Division', 'DIV-EL');
  s.click('Export image', { tag: 'button' });
  s.eq('it opens on the Gantt’s Electrolyzer, ticked', [tickedNow(), svgText()[1]], [['Electrolyzer'], 'Electrolyzer, as of October 13, 2026']);
  s.eq('nothing to match yet', s.has('Match the Gantt', { tag: 'button', within: 'What it covers' }), false);
  s.eq('the counts don’t follow the Gantt’s division filter', textOf(rowOf('Fuel Cell')), 'Fuel Cell 5');
  s.check('~Fuel Cell', true, IN);
  s.ok(svgText()[1] === 'Fuel Cell and Electrolyzer, as of October 13, 2026' && svgJoined().indexOf('Roll-to-roll membrane scale-up') >= 0, 'Fuel Cell added, though the Gantt shows Electrolyzer');
  s.eq('the Gantt still filtered to Electrolyzer', s.c.state.f.div, 'DIV-EL');
  s.click('Match the Gantt', { tag: 'button', within: 'What it covers' });
  s.eq('matched', [tickedNow(), svgText()[1], s.has('Match the Gantt', { tag: 'button', within: 'What it covers' })], [['Electrolyzer'], 'Electrolyzer, as of October 13, 2026', false]);
  s.check('~Electrolyzer', false, IN);
  s.eq('Electrolyzer unticked: everything, and Match the Gantt offered', [tickedNow(), s.has('Match the Gantt', { tag: 'button', within: 'What it covers' })], [[], true]);
  s.check('~Electrolyzer', true, IN);
  s.eq('ticked again by hand: the same as the Gantt, nothing to match', [tickedNow(), s.has('Match the Gantt', { tag: 'button', within: 'What it covers' })], [['Electrolyzer'], false]);
  s.click('Clear', { tag: 'button', within: 'What it covers' });
  s.eq('cleared: everything, though the Gantt is filtered', [tickedNow(), svgText().indexOf('10 objectives on this roadmap') >= 0], [[], true]);
  s.eq('and Match the Gantt offered', s.has('Match the Gantt', { tag: 'button', within: 'What it covers' }), true);
  s.click('Match the Gantt', { tag: 'button', within: 'What it covers' });
  close();
  s.type('Division', '');
  s.type('Product', 'PRD-EL-1');
  s.click('Export image', { tag: 'button' });
  s.eq('the Gantt’s product filter: Tera stack ticked', tickedNow(), ['Tera stack']);
  close();
  s.type('Product', '');
  s.type('Unit', 'UNIT-BUSINE');
  s.click('Export image', { tag: 'button' });
  s.eq('the Gantt’s Unit filter keeps the tree to its divisions', rowsShown().map((el) => textOf(el)), ['Business Development 2']);
  close();
  s.type('Unit', '');
  s.clean('from the Gantt');
});

s.step('the ticks last while the page is open, not on the next visit (X-3)', () => {
  s.click('Export image', { tag: 'button' });
  s.check('~Business Development', true, IN);
  close();
  s.click('Export image', { tag: 'button' });
  s.eq('reopened: still ticked', tickedNow(), ['Business Development']);
  s.ok(!('picks' in (stored('corey@celadyne.com') || {})), 'never in this browser');
  s.click('Clear', { tag: 'button', within: 'What it covers' });
  close();
});

/* ------------------------------------------------------------------ remembered, per person */
s.step('the choices come back on the next visit, his own; someone else gets the defaults', () => {
  s.click('Export image', { tag: 'button' });
  s.click('key:pex.aud=~Technical audience', IN);
  s.type('Line under the title', 'Draft for Thursday', IN);
  s.check('~Business Development', true, IN);
  close();
  s.click('Export image', { tag: 'button' });
  s.eq('reopened: as he left it, this session', [pressed('Who it’s for').length, D().isTech, D().subV], [1, true, 'Draft for Thursday']);
  close();
  s = new Sim(file);
  useStore(); standIns();
  open();
  s.eq('a new visit: his choices, not the line under the title', [D().isTech, D().subV, pressed('Size'), s.ns.PEX.opts(s.c).min], [true, '', ['Fit the rows'], { screen: 10, paper: 12 }]);
  s.eq('nor what it covered', [D().cov.rows.filter((r) => r.on).length, s.ns.PEX.opts(s.c).picks], [0, null]);
  close();
  s.click('Settings');
  s.type('Signed in as', 'priya@celadyne.com');
  s.ok(s.c.isRo(), 'Priya only views the plan');
  open();
  s.eq('view only: she can export, on the defaults', [sheetKind(), D().isTech, pressed('Size')], ['pex.dlg', false, ['Slide 16:9']]);
  s.eq('her own minimum, the default: the whole plan held, nothing flagged', [D().footFlag, D().minHint], ['', 'Words smaller than this on the slide are raised to it; a label too long for its bar sits beside it. Here every word is 10 pt or more.']);
  anchors = []; made.length = 0;
  withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' }));
  s.eq('and saved all the same', [anchors.map((a) => a.download), lastToast()], [['rd-roadmap-2026-10-13.png'], 'Downloaded rd-roadmap-2026-10-13.png, 3840 × 2160.']);
  s.ok(svgText().indexOf('From Celadyne Planning, exported Oct 13, 2026.') >= 0, 'the general image doesn’t name her');
  s.click('key:pex.aud=~Technical audience', IN);
  s.ok(svgText().indexOf('From Celadyne Planning, exported Oct 13, 2026 by ' + s.ns.F.name('priya@celadyne.com') + '.') >= 0 && s.ns.F.name('priya@celadyne.com') === 'Priya Natarajan', 'the technical one does');
  s.eq('hers kept apart from his', [stored('priya@celadyne.com').aud, stored('corey@celadyne.com').aud], ['technical', 'technical']);
  close();
  s.click('Settings');
  s.type('Signed in as', 'corey@celadyne.com');
  s.ok(!s.c.isRo(), 'Corey again');
  s.clean('people');
});

s.step('present mode hides the toolbar, the button with it', () => {
  s.click('Settings');
  s.check('Present mode', true);
  s.ok(s.has('Drag to resize the name column') && !s.has('Export image', { tag: 'button' }), 'the Gantt in present mode: no Export image');
  s.click('Exit present mode');
  goGantt();
  s.ok(s.has('Export image', { tag: 'button' }), 'back');
  s.clean('present');
});

done();

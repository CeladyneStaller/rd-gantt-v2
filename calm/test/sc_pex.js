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
  s.eq('what it holds', D().scope, 'From the Gantt as it stands: the whole plan. To change what’s in it, close this and use the filters or Timeframe.');
  s.eq('nothing written', [s.c.D.version, STORE.rd_gantt_export], [v0, undefined]);
  s.clean('open');
});

s.step('the dialog opens on the defaults: a general roadmap on a 16:9 slide, as a PNG, with its preview', () => {
  s.eq('audience', pressed('Who it’s for').map((t) => t.split(' A ')[0]), ['General audience']);
  s.eq('what it shows', D().checks.map((c) => c.label + (c.on ? ' ✓' : '')), ['Milestones, with their dates ✓', 'How each objective is doing, in words ✓', 'Work running late ✓', 'Owners', 'Tentative goals', 'An “As of” line at today ✓']);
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
  s.ok(svgText().indexOf(name) >= 0, 'before');
  s.c.mutate((Dd) => { Dd.portfolio.objectives.find((o) => o.id === 'OBJ-FC-2026Q4-01').statement = 'Run roll-to-roll production at 2 m/min'; }, { quiet: true });
  s.render();
  s.ok(svgText().indexOf('Run roll-to-roll production at 2 m/min') >= 0 && svgText().indexOf(name) < 0, 'after: the new name');
  s.c.mutate((Dd) => { Dd.portfolio.objectives.find((o) => o.id === 'OBJ-FC-2026Q4-01').statement = name; }, { quiet: true });
  s.render();
  s.ok(svgText().indexOf(name) >= 0, 'and back');
});

/* ------------------------------------------------------------------ the choices */
s.step('Technical audience: its own options, title and size; Rows picks the detail', () => {
  const before = D().src;
  s.click('key:pex.aud=~Technical audience', IN);
  s.eq('pressed', pressed('Who it’s for').map((t) => t.split(' The ')[0]), ['Technical audience']);
  s.ok(D().src !== before && svgText().indexOf('R&D plan, full Gantt') >= 0, 'the preview is the full Gantt');
  s.eq('its checks', D().checks.map((c) => c.label + (c.on ? ' ✓' : '')), ['Stage-gates ✓', 'Key result steps ✓', 'Boards, as their span', 'Columns: owner, dates, slip, score, status ✓', 'Slip past the planned end ✓', 'Tentative goals ✓', 'An “As of” line at today ✓']);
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
  s.eq('a box unticked', [D().checks[0].on, stored('corey@celadyne.com').technical], [false, { level: 'all', gates: false, steps: true, boards: false, cols: true, slip: true, tent: true, today: true, title: 'R&D plan, full Gantt' }]);
  s.ok(svgText().indexOf('Stage-gate passed') < 0, 'no stage-gates in its legend');
  s.check('Stage-gates', true, IN);
  s.click('key:pex.aud=~General audience', IN);
  s.eq('back to general: its own choices still', [pressed('Size'), D().file, D().checks[0].on], [['Slide 16:9'], 'rd-roadmap-2026-10-13.png', true]);
});

s.step('general: each box changes the picture', () => {
  const t0 = svgText();
  s.check('Owners', true, IN);
  s.ok(svgText().indexOf('Toru Hayashi') >= 0 && t0.indexOf('Toru Hayashi') < 0, 'Owners: their names');
  s.ok(D().hasNotes && /^Shrunk to \d+% to fit a slide\. Fit the rows keeps the full size\.$/.test(D().notes[0].t), 'taller than a slide: the note under the preview says so');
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
  s.eq('every box kept', stored('corey@celadyne.com').general, { ms: true, status: true, slip: true, owners: false, tent: false, today: true, title: 'R&D roadmap' });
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
  s.eq('it says what it holds', [D().scope, svgText()[1]], ['From the Gantt as it stands: Electrolyzer. To change what’s in it, close this and use the filters or Timeframe.', 'Electrolyzer, as of October 13, 2026']);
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

/* ------------------------------------------------------------------ remembered, per person */
s.step('the choices come back on the next visit, his own; someone else gets the defaults', () => {
  s.click('Export image', { tag: 'button' });
  s.click('key:pex.aud=~Technical audience', IN);
  s.type('Line under the title', 'Draft for Thursday', IN);
  close();
  s.click('Export image', { tag: 'button' });
  s.eq('reopened: as he left it, this session', [pressed('Who it’s for').length, D().isTech, D().subV], [1, true, 'Draft for Thursday']);
  close();
  s = new Sim(file);
  useStore(); standIns();
  open();
  s.eq('a new visit: his choices, not the line under the title', [D().isTech, D().subV, pressed('Size')], [true, '', ['Fit the rows']]);
  close();
  s.click('Settings');
  s.type('Signed in as', 'priya@celadyne.com');
  s.ok(s.c.isRo(), 'Priya only views the plan');
  open();
  s.eq('view only: she can export, on the defaults', [sheetKind(), D().isTech, pressed('Size')], ['pex.dlg', false, ['Slide 16:9']]);
  anchors = []; made.length = 0;
  withDocument(() => s.click('Download PNG', { tag: 'button', within: 'Editor' }));
  s.eq('and save it', [anchors.map((a) => a.download), lastToast()], [['rd-roadmap-2026-10-13.png'], 'Downloaded rd-roadmap-2026-10-13.png, 3840 × 2160.']);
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

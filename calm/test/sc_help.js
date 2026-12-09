/* Help on the boards (December 8, 2026; claude/help-rollout-plan.md, CONTRACT.md §10): the cards a button shows, ?
   and the Help sheet on every page, Show me, the guides end to end, What's new across a reload, capabilities by
   person, search answers and Do it now, read-only and direct-link views.
     node test/sc_help.js out/Main.dc.html      (and Sales-A, Mine-A; Orders-A for an app without Help yet)
   Real handlers on the real template. A browser sends the board's root (.cw) pointer, focus and key events with the
   element under the pointer as their target; here the root's own handlers get them the same way, with a stand-in for
   the DOM over the rendered tree (its elements, their attributes and a laid-out box each). Buttons are clicked. */
const { Sim, done, textOf, load } = require('./dc');

const file = process.argv[2] || 'out/Main.dc.html';
/* a browser's storage that outlives a reload, as the help module keeps its choices there (rd_help_*) */
const LS = {};
load(file);
global.window.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(LS, k) ? LS[k] : null),
  setItem: (k, v) => { LS[k] = String(v); },
  removeItem: (k) => { delete LS[k]; }
};
let s = new Sim(file);
const APP = s.c.APP;
const EXEC = APP === 'exec', SALES = APP === 'sales', MINE = APP === 'mine';
const H = s.ns.HELP, HP = s.ns.HP;
console.log('board:', file, 'app:', APP);
const T = { show: 480, quick: 90, hide: 180, key: 350, name: 700, ring: 3600, tick: 400 };

/* ------------------------------------------------------------------ a stand-in for the DOM over s.els */
const VW = 1440, VH = 1000;
global.window.innerWidth = VW; global.window.innerHeight = VH;
const BOX = new Map();   /* key (data-help) -> a box a step sets, else each element gets a place of its own */
function attrStr(el, n) { const v = el.attrs[n]; return v == null || v === false ? null : String(v); }
function simple(el, sel) {
  const parts = sel.match(/(^[a-z]+)|\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || [];
  return parts.every((p) => {
    if (p[0] === '.') return String(el.attrs.class || '').split(/\s+/).indexOf(p.slice(1)) >= 0;
    if (p[0] === '[') {
      const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p);
      if (!m) return false;
      const v = attrStr(el, m[1]);
      return m[2] == null ? v != null : v === m[2];
    }
    if (p[0] === ':') return false;
    return el.tag === p;
  });
}
const matchSel = (el, sel) => sel.split(',').map((x) => x.trim()).some((x) => simple(el, x));
const under = (el, anc) => { let p = el; while (p) { if (p === anc) return true; p = p.parent; } return false; };
function boxOf(el) {
  const k = el.attrs['data-help'];
  if (k && BOX.has(k)) return BOX.get(k);
  const i = Math.max(0, s.els.indexOf(el));
  return { left: 24 + (i % 8) * 170, top: 70 + (Math.floor(i / 8) % 26) * 34, width: 140, height: 28 };
}
const rectFrom = (b) => Object.assign({ right: b.left + b.width, bottom: b.top + b.height, x: b.left, y: b.top }, b);
function D(el) {
  if (!el) return null;
  if (el._dom) return el._dom;
  const isRoot = /\bcw\b/.test(String(el.attrs.class || ''));
  const scope = () => (isRoot ? s.els : s.els.filter((x) => x !== el && under(x, el)));
  el._dom = {
    nodeType: 1, isConnected: true, tagName: el.tag.toUpperCase(),
    get disabled() { const d = el.attrs.disabled; return !!d && d !== 'false'; },
    get textContent() { return textOf(el); },
    getAttribute: (n) => attrStr(el, n),
    classList: { contains: (c) => String(el.attrs.class || '').split(/\s+/).indexOf(c) >= 0 },
    closest: (sel) => { let p = el; while (p && p.tag !== '#root') { if (matchSel(p, sel)) return D(p); p = p.parent; } return null; },
    matches: (sel) => (sel === ':focus-visible' ? !!s._kb : matchSel(el, sel)),
    getBoundingClientRect: () => rectFrom(boxOf(el)),
    getClientRects: () => (s.els.indexOf(el) >= 0 ? [rectFrom(boxOf(el))] : []),
    querySelector: (sel) => D(scope().find((x) => matchSel(x, sel)) || null),
    querySelectorAll: (sel) => scope().filter((x) => matchSel(x, sel)).map(D),
    click: () => { if (el.on.onClick) s.fire(el, 'onClick'); },
    scrollIntoView() {}, focus() {}, blur() {}
  };
  return el._dom;
}
const rootEl = () => s.els.find((el) => /\bcw\b/.test(String(el.attrs.class || '')));
global.document = { querySelector: (sel) => (sel === '.cw' ? D(rootEl()) : null) };
const atKey = (k, o) => s.find((el) => el.attrs['data-help'] === k && (!o || !o.hid || String(el.attrs['data-hid']) === o.hid), o && o.within ? { within: o.within } : undefined);
/* the pointer over an element (or over nothing), focus by keyboard or by mouse, a key on the page */
function hover(el) { const r = rootEl(); return s.fire(r, 'onPointerMove', { target: el ? D(el) : D(r), currentTarget: D(r) }); }
function focusOn(el, kb) { s._kb = !!kb; const r = rootEl(); return s.fire(r, 'onFocus', { target: D(el), currentTarget: D(r) }); }
function blurOff(el) { const r = rootEl(); return s.fire(r, 'onBlur', { target: D(el), currentTarget: D(r) }); }
function keyOnPage(key) { const r = rootEl(); return s.fire(r, 'onKeyDown', { key: key, target: D(r), currentTarget: D(r) }); }
function pressDown(el) { const r = rootEl(); return s.fire(r, 'onPointerDown', { target: D(el), currentTarget: D(r) }); }
const card = () => s.vals.help.card;
const ring = () => s.vals.help.ring;
const guide = () => s.vals.help.guide;
const sheetKind = () => (s.c.sheet() ? s.c.sheet().kind : '');
const helpVM = () => s.vals.help.sheet;
const parseStyle = (st) => { const o = {}; String(st || '').split(';').forEach((x) => { const m = /^\s*([\w-]+)\s*:\s*(-?[\d.]+)px/.exec(x); if (m) o[m[1]] = +m[2]; }); return o; };
const inWindow = (st, w) => { const p = parseStyle(st); return p.left >= 0 && p.top >= 0 && p.left + (p.width || w || 0) <= VW && p.top <= VH; };

function fresh(o) {
  o = o || {};
  if (o.keepStore !== true) Object.keys(LS).forEach((k) => { delete LS[k]; });   /* a new browser: who's signed in too */
  HP.st = null;   /* the module's handle on the browser's storage, as a reload makes it again */
  s = new Sim(file);
  BOX.clear();
  s._kb = false;
  if (o.seen !== false) {   /* What's new read: no banner over the page unless a step wants it */
    s.click('key:help.open'); s.click('key:help.sec.news'); s.c.closeAllSheets(); s.render();
  }
  return s;
}
/* the pages of this app, and the control that goes to each */
const PAGES = MINE ? ['mine'] : ['overview', 'krs', 'gates', 'kanban', 'orders', 'risks'].concat(EXEC ? ['exp'] : []);
function goPage(p) {
  if (MINE) return;
  const k = 'exec.tab.' + p;
  if (s.has('key:' + k)) s.click('key:' + k);
}
const pageNow = () => String(s.ns.HP.page(s.c));
const OBJ_ORDERS = EXEC ? 'OBJ-EL-2026Q4-03' : 'OBJ-BD-2026Q4-01';   /* an objective with the Orders tab on */

/* ===================================================================== 0. an app without Help yet */
/* Orders and Planning until patch 2 (claude/help-rollout-plan.md, Patch 1): the kit is in every page, so the shared
   modules' keyed buttons describe themselves there, in that app's words; no ?, Help sheet, banner or guide, and no card
   points at them. The rest of this suite is for the apps with Help. */
if (!H.on()) {
  s.step('an app without Help yet: no ?, no banner, no guide (and no top-bar search to answer from), and its own buttons keep their titles', () => {
    fresh({ seen: false });
    s.eq('no ?, banner or guide, though notes are unseen', [s.has('key:help.open'), s.vals.help.top, s.vals.help.banner, s.vals.help.guide], [false, null, null, null]);
    s.ok(s.els.some((el) => el.tag === 'button' && !el.attrs['data-help'] && el.attrs.title), 'its own buttons keep today’s tooltips until patch 2');
  });
  s.step('a shared module’s button: its card in this app’s words, with no link to Help; Stop says where the switch is', () => {
    fresh({ seen: false });
    s.click('Add order');   /* Orders' own button, keyed in patch 2; the sheet is the ord module's */
    s.eq('the ord module’s sheet', sheetKind(), 'ord.add');
    hover(atKey('ord.addProduct'));
    s.advance(T.show - 1);
    s.eq('nothing yet at 0.47 s', card(), null);
    s.advance(1);
    const c = card();
    s.eq('at 0.48 s: its words', c && [c.full, c.label, c.does], [true, 'Add product', 'Add a line for one of the products: its model, quantity and price.']);
    s.eq('no More in Help, as there is no Help here yet', [c.more, s.has('key:help.more'), s.has('key:help.stop')], [null, false, true]);
    hover(atKey('ord.addSave'));
    s.advance(T.quick);
    s.eq('Save order, as Orders says it: an order may be for no objective yet', card().does,
      'Save the order. The delivering objective’s owners are asked to answer it (the CTO, the CEO and leads while none delivers it), and each objective it’s for makes its gates and tile by its tracking rule.');
    s.ok(card().does !== H.word('ord.addSave', 'sales').does, 'not as Sales says it');
    s.click('key:help.stop');
    const o = card();
    s.eq('Stop: where to turn them back on', o && [o.offNote, o.label, o.does], [true, 'Descriptions off', 'Buttons won’t describe themselves in this browser. Settings › Appearance in Execution, Sales or My Projects turns it back on.']);
    s.eq('kept in this browser, for every app', LS.rd_help_cards, 'off');
    s.ok(inWindow(o.style, 336), 'inside the window: ' + o.style);
    s.click('key:help.undo');
    s.eq('Undo: on again, nothing kept', [s.c.state.help_cards, LS.rd_help_cards], [true, undefined]);
    hover(atKey('ord.addProduct'));
    s.advance(T.show);
    s.eq('and the card again', card() && card().label, 'Add product');
  });
  done();
  return;
}

/* ===================================================================== 1. cards by pointer */
s.step('a card after 0.48 s on a button, then 0.09 s from one to the next, and 0.18 s to close', () => {
  fresh();
  const st = atKey(MINE ? 'mine.settings' : 'exec.settings');
  hover(st);
  s.advance(T.show - 1);
  s.eq('nothing yet at 0.47 s', card(), null);
  s.advance(1);
  const c1 = card();
  s.eq('at 0.48 s: its words', c1 && [c1.full, c1.label, c1.does], [true, 'Settings', H.word(MINE ? 'mine.settings' : 'exec.settings').does]);
  s.ok(c1 && inWindow(c1.style, 336), 'inside the window: ' + (c1 && c1.style));
  const nx = atKey(MINE ? 'mine.save' : 'exec.save');
  hover(nx);
  s.advance(T.quick - 1);
  s.eq('the next button: still the first card at 0.089 s', card() && card().label, 'Settings');
  s.advance(1);
  s.eq('then the next one, 0.09 s on', card() && card().label, 'Save');
  hover(null);
  s.advance(T.hide - 1);
  s.eq('off any button: still there at 0.179 s', card() && card().label, 'Save');
  s.advance(1);
  s.eq('gone at 0.18 s', card(), null);
  s.clean('cards');
});

s.step('a page that takes a while to draw asks for its card that much sooner, at most 40 ms, so the card is on the page at 0.48 s', () => {
  fresh();
  s.c.drawMs = () => 9;   /* kit/core.js measures it in a browser (the fastest of the last nine draws); here, 9 ms */
  const st = atKey(MINE ? 'mine.settings' : 'exec.settings');
  hover(st);
  s.advance(T.show - 9 - 1);
  s.eq('not asked for yet at 0.47 s less the drawing', card(), null);
  s.advance(1);
  s.eq('asked for at 0.471 s, so drawn by 0.48 s', card() && card().label, 'Settings');
  hover(atKey(MINE ? 'mine.save' : 'exec.save'));
  s.advance(T.quick - 9 - 1);
  s.eq('the next one: not yet at 0.08 s', card() && card().label, 'Settings');
  s.advance(1);
  s.eq('then at 0.081 s', card() && card().label, 'Save');
  hover(null);
  s.advance(T.hide - 9);
  s.eq('and it closes 9 ms sooner too', card(), null);
  s.c.drawMs = () => 300;   /* a page drawing very slowly: never more than 40 ms sooner */
  hover(st);
  s.advance(T.show - 40 - 1);
  s.eq('a slow page: not before 0.44 s', card(), null);
  s.advance(1);
  s.eq('at 0.44 s', card() && card().label, 'Settings');
  s.clean('drawing');
});
s.step('the card says who can use it, why it’s off and what a title used to: who, off and data-note', () => {
  fresh();
  if (MINE) {
    s.click('key:mine.settings');
    const k = s.all((el) => el.attrs['data-help'] === 'mine.set.reset');
    s.ok(k.length > 0, 'Settings: Restore the sample data is there');
    s.c.closeAllSheets(); s.render();
    return;
  }
  /* who: Put it under another objective… is the CTO's and CEO's, and owners' or leads' when allowed */
  if (s.has('key:xokr.putUnder')) {
    hover(atKey('xokr.putUnder')); s.advance(T.show);
    s.eq('who: as the word says, in full', card() && [card().hasWho, card().who], [true, H.whoText('okr')]);
  }
  /* off: a disabled button says why (Settings › Sync: Back online after a teammate saved, before any change) */
  s.click('key:exec.settings');
  s.click('key:exec.set.goOffline');
  const off = s.find((el) => el.attrs['data-help'] === 'exec.set.conflict');
  s.eq('it is disabled', D(off).disabled, true);
  hover(off); s.advance(T.show);
  s.eq('off: its words say why', card() && [card().hasOff, card().off], [true, H.word('exec.set.conflict').off]);
  s.click('key:exec.set.goOnline');
  s.c.closeAllSheets(); s.render();
  /* a note: an objective's full statement in the sidebar */
  const o = s.find((el) => el.attrs['data-help'] === 'exec.side.objective');
  hover(o); s.advance(T.show);
  s.eq('a note carries what its title said', card() && [card().hasNote, card().note], [true, o.attrs['data-note']]);
  s.ok(!!o.attrs['data-note'] && !('title' in o.attrs), 'no title left on it');
  s.clean('who, off, note');
});

s.step('no card on a backdrop, nor on a dialog’s scrim', () => {
  fresh();
  if (MINE) { s.ok(true, 'My Projects: menus are covered by Execution’s run'); return; }
  goPage('krs');
  s.click('key:kr.menu');
  const bd = s.find((el) => el.attrs['data-help'] === 'none');
  s.eq('the backdrop says Close menu', bd.attrs['aria-label'], 'Close menu');
  hover(bd); s.advance(T.show * 2);
  s.eq('no card over it', card(), null);
  /* a menu item's card sits beside the menu */
  const mi = s.find((el) => el.attrs.role === 'menuitem' && el.attrs['data-help'] === 'kr.edit');
  BOX.set('kr.edit', { left: 300, top: 200, width: 180, height: 30 });
  const menuEl = (function up(p) { return !p ? null : /\bmenu\b/.test(String(p.attrs.class || '')) || p.attrs.role === 'menu' ? p : up(p.parent); })(mi.parent);
  if (menuEl && menuEl.attrs['data-help'] == null) BOX.set('__menu', null);
  hover(mi); s.advance(T.show);
  s.eq('a menu item has its card', card() && card().label, H.word('kr.edit').label);
  s.c.closeMenus(); s.render();
  /* the dialog's scrim is keyed (ui.cancel) but shows no card */
  s.c.confirm({ title: 'Delete it?', ok: 'Delete', danger: true, onOk: () => {} });
  s.render();
  const scrim = s.find((el) => /\bdlg-scrim\b/.test(String(el.attrs.class || '')));
  hover(scrim); s.advance(T.show * 2);
  s.eq('no card over the scrim', card(), null);
  s.click('Cancel', { within: 'Delete it?' });
  s.clean('backdrops');
});

s.step('New: a button a note shows gets New on its card for 21 days from the note', () => {
  fresh();
  const top = H.allNotes().find((n) => !n.quiet && (n.show || []).length);
  s.ok(!!top, 'a note shows something: ' + (top && top.show.join(', ')));
  const k = top.show[0];
  const was = s.c.D.today;
  const at = (iso) => { s.c.D.today = H.dayOf(iso); s.render(); hover(null); s.advance(T.hide); hover(atKey(k)); s.advance(T.show); return card() && card().isNew; };
  if (!s.has('key:' + k)) { s.ok(true, k + ' is not on this page'); return; }
  s.eq('the note’s day: New', at(top.date), true);
  const d21 = new Date(Date.parse(top.date + 'T00:00:00Z') + 21 * 86400000).toISOString().slice(0, 10);
  const d22 = new Date(Date.parse(top.date + 'T00:00:00Z') + 22 * 86400000).toISOString().slice(0, 10);
  s.eq('21 days on: still New', at(d21), true);
  s.eq('22 days on: not', at(d22), false);
  s.c.D.today = was; s.render();
  s.clean('new');
});

/* ===================================================================== 2. by keyboard */
s.step('by keyboard: a card 0.35 s after focus lands on a button; a click’s focus shows none; Escape and blur close it', () => {
  fresh();
  const k = MINE ? 'mine.settings' : 'exec.settings';
  focusOn(atKey(k), false);
  s.advance(T.show);
  s.eq('a mouse click’s focus: no card', card(), null);
  focusOn(atKey(k), true);
  s.advance(T.key - 1);
  s.eq('by keyboard: nothing at 0.349 s', card(), null);
  s.advance(1);
  s.eq('at 0.35 s', card() && card().label, 'Settings');
  keyOnPage('Escape');
  s.eq('Escape closes it', card(), null);
  focusOn(atKey(k), true); s.advance(T.key);
  blurOff(atKey(k));
  s.eq('leaving the button closes it', card(), null);
  /* a press anywhere drops a showing card */
  focusOn(atKey(k), true); s.advance(T.key);
  pressDown(atKey(MINE ? 'mine.save' : 'exec.save'));
  s.eq('a press closes it', card(), null);
  s.clean('keyboard');
});

/* ===================================================================== 3. Stop describing buttons, Undo, the switch, off mode */
s.step('Stop describing buttons, then Undo; the switch in Settings; off mode names icon buttons only', () => {
  fresh();
  const k = MINE ? 'mine.settings' : 'exec.settings';
  hover(atKey(k)); s.advance(T.show);
  s.click('key:help.stop');
  s.eq('the card says they’re off, with Undo', card() && [card().offNote, card().label], [true, 'Descriptions off']);
  s.eq('kept in this browser', LS.rd_help_cards, 'off');
  s.click('key:help.undo');
  s.eq('Undo: on again, and nothing stored', [s.c.state.help_cards, LS.rd_help_cards], [true, undefined]);
  hover(atKey(k)); s.advance(T.show);
  s.click('key:help.stop');
  hover(null); s.advance(T.hide);
  s.eq('off any button the note goes', card(), null);
  /* off: a button with words on it shows nothing; an icon-only one shows its name after 0.7 s */
  hover(atKey(k)); s.advance(T.name * 2);
  s.eq('off: no card on a button with words on it', card(), null);
  const icon = s.find((el) => el.attrs['data-help'] && el.attrs['data-help'] !== 'none' && el.on.onClick && !textOf(el).trim() && el.attrs['aria-label']);
  hover(null); s.advance(T.hide);
  hover(icon);
  s.advance(T.name - 1);
  s.eq('an icon button: nothing at 0.699 s', card(), null);
  s.advance(1);
  s.eq('then its name', card() && [card().isName, card().label], [true, icon.attrs['aria-label']]);
  /* This page says they're off, with Turn on */
  s.click('key:help.open');
  s.eq('This page says so', helpVM().page && helpVM().page.cardsOff, true);
  s.click('key:help.cardsOn');
  s.eq('Turn on', [s.c.state.help_cards, LS.rd_help_cards], [true, undefined]);
  s.c.closeAllSheets(); s.render();
  /* Settings › Appearance: the switch, both ways, kept across a reload */
  s.click('key:' + (MINE ? 'mine.settings' : 'exec.settings'));
  const sw = atKey('help.cards');
  s.eq('a switch, on', [sw.attrs.role, String(sw.attrs['aria-checked'])], ['switch', 'true']);
  s.click('key:help.cards');
  s.eq('off from Settings', LS.rd_help_cards, 'off');
  fresh({ keepStore: true });
  s.eq('a reload keeps them off', s.c.state.help_cards, false);
  s.click('key:' + (MINE ? 'mine.settings' : 'exec.settings'));
  s.click('key:help.cards');
  s.eq('and on again', [s.c.state.help_cards, LS.rd_help_cards], [true, undefined]);
  s.clean('stop and undo');
});

/* time passing, with the timers it sets running in turn (Show me's 0, 90 and 120 ms steps; a guide's 0.4 s ticks) */
const wait = (ms) => { const end = Date.now() + ms; s.flush(ms); const left = end - Date.now(); if (left > 0) s.advance(left); return s; };

/* ===================================================================== 4. ? and the Help sheet on every page */
const SECS = [['page', 'isPage'], ['guides', 'isGuides'], ['news', 'isNews'], ['caps', 'isCaps']];
/* the pages a person can reach here, and how: My Projects' Owned and Team Projects are a lead's, My Projects anyone's */
function pagesHere() {
  if (!MINE) return PAGES.map((p) => [p, () => goPage(p)]);
  return [['owned', () => { if (s.has('key:mine.view.owned')) s.click('key:mine.view.owned'); }],
    ['team', () => s.click('key:mine.view.team')],
    ['mine', () => { s.c.setViewer('maya@celadyne.com'); s.c.setState({ toasts: [] }); s.render(); }]];
}
s.step('? opens Help on the page you’re on, on every page, and each of its four sections shows', () => {
  fresh({ seen: false });
  pagesHere().forEach(([p, go]) => {
    go();
    s.eq('on ' + p, pageNow(), p);
    s.click('key:help.open');
    const vm = helpVM();
    s.eq(p + ': Help on its page', [sheetKind(), vm && vm.isPage, vm && vm.page.title], ['help.main', true, H.pageOf(p).title]);
    s.ok(vm.page.groups.length > 0 && vm.page.groups.every((g) => g.rows.length > 0), p + ': its buttons, in groups: ' + vm.page.groups.map((g) => g.name).join(', '));
    s.ok(vm.page.hasGuides, p + ': its guides: ' + vm.page.guides.map((g) => g.title).join(', '));
    SECS.forEach(([sec, flag]) => {
      s.click('key:help.sec.' + sec);
      s.eq(p + ': ' + sec, [helpVM()[flag], s.find('key:help.sec.' + sec).attrs['aria-pressed']], [true, 'true']);
    });
    s.click('key:ui.close', { within: 'help-page' === 0 ? undefined : undefined });
    s.eq(p + ': Close', sheetKind(), '');
  });
  s.clean('help on every page');
});

s.step('Help over an open sheet stacks on it; Close goes back to the sheet; a card’s Help for this page opens at the button', () => {
  fresh();
  s.click('key:' + (MINE ? 'mine.settings' : 'exec.settings'));
  const under = sheetKind();
  s.click('key:help.open');
  s.eq('Help stacks on the sheet', s.c.state.sheets.map((x) => x.kind), [under, 'help.main']);
  s.click('key:ui.close', { within: undefined, nth: 0 });
  s.eq('Close: back to the sheet under it', s.c.state.sheets.map((x) => x.kind).slice(-1), [under]);
  s.c.closeAllSheets(); s.render();
  if (!MINE) {
    goPage('gates');
    hover(atKey('gates.addWs')); s.advance(T.show);
    s.eq('on its page the card offers Help for it', card() && card().moreLabel, 'Help for Stage-gates');
    s.click('key:help.more');
    s.eq('Help opens at the button', [sheetKind(), s.c.state.help_at], ['help.main', 'gates.addWs']);
    s.ok(s.has((el) => el.attrs['data-k'] === 'help-row-gates.addWs' && /\bat\b/.test(String(el.attrs.class || ''))), 'its row is marked');
    s.c.closeAllSheets(); s.render();
    goPage('overview');
    hover(atKey('exec.settings')); s.advance(T.show);
    s.eq('a word of the Overview page shows Help for Overview', card().moreLabel, 'Help for Overview');
  }
  s.clean('stacked help');
});

/* ===================================================================== 5. Show me for every word with a page */
s.step('Show me for every word with a page: it goes to the page and rings the button for 3.6 s, or says where it is', () => {
  fresh();
  const here = pagesHere();
  let rang = 0, said = 0;
  const bad = [];
  here.forEach(([p, go]) => {
    go();
    const keys = H.rows(p).reduce((a, g) => a.concat(g.keys), []);
    keys.forEach((k) => {
      if (k.indexOf('{{') >= 0) return;
      s.c.setState({ toasts: [] }); s.render();
      const there = s.all((el) => el.attrs['data-help'] === k).length > 0;
      s.click('key:help.open');
      s.click('key:help.showMe', { within: 'help-row-' + k });
      wait(T.tick);
      const R = s.c.state.help_ring;
      const toast = (s.c.state.toasts || []).map((t) => t.text).join(' ');
      if (R && R.key === k && ring()) rang++;   /* there, or there once what it belongs to opened (its word's open) */
      else if (!there && !R && toast) said++;
      else bad.push(p + ' ' + k + (there ? ' (there, no ring)' : ' (not there: ' + (toast || 'no toast') + ')'));
      if (sheetKind()) { s.c.closeAllSheets(); s.render(); }
      wait(T.ring + T.tick);
      if (pageNow() !== p) go();
    });
  });
  s.eq('every one rang or said where', bad, []);
  s.ok(rang > 20, rang + ' rang, ' + said + ' said where');
  s.eq('a ring goes after 3.6 s', s.c.state.help_ring, null);
  /* from another page: Show me goes there first (a capability on the Stage-gates tab, from the Overview) */
  if (!MINE) {
    goPage('overview');
    s.click('key:help.open'); s.click('key:help.sec.caps');
    const cap = s.find((el) => el.attrs['data-help'] === 'help.showMe' && (function up(p) { return !!p && (/Group gates in workstreams/.test(textOf(p)) && /help-cap/.test(String(p.attrs.class || '')) || up(p.parent)); })(el.parent));
    s.fire(cap, 'onClick');
    wait(T.tick);
    s.eq('it went to Stage-gates and rang Add workstream', [pageNow(), s.c.state.help_ring && s.c.state.help_ring.key], ['gates', 'gates.addWs']);
  }
  s.clean('show me');
});

/* ===================================================================== 6. the guides, end to end, by real clicks */
const POSTABLE = (el) => el.attrs['data-help'] === 'kpi.value' && /^Post a reading for /.test(String(el.attrs['aria-label'] || ''));
function postReading(v) {
  const b = s.find(POSTABLE);
  const name = String(b.attrs['aria-label']).replace('Post a reading for ', '');
  s.fire(b, 'onClick');
  s.type('New value for ' + name, String(v));
  s.key('New value for ' + name, 'Enter');
}
const stepsDone = () => (guide() ? guide().steps.map((x) => x.done) : []);
const tick = () => wait(T.tick);
function startGuide(id) {
  s.click('key:help.open'); s.click('key:help.sec.guides');
  s.click('key:help.guideStart', { within: 'help-g-' + id });
  s.eq(id + ': Help closes and the guide shows', [sheetKind(), guide() && guide().title, guide() && guide().hasLead], ['', H.guideOf(id).title, true]);
  s.eq(id + ': kept in this browser', JSON.parse(LS.rd_help_guide || 'null') && JSON.parse(LS.rd_help_guide).id, id);
}
function finished(id) {
  tick();
  s.eq(id + ': every step ticked', stepsDone().every(Boolean), true);
  s.eq(id + ': Done', guide() && guide().count, 'Done. Every step is complete.');
  s.click('key:help.guideStop');
  s.eq(id + ': stopped, and forgotten', [guide(), LS.rd_help_guide], [null, undefined]);
}
const FLOWS = {
  post: () => {
    if (MINE) {
      if (s.has('key:mine.view.team')) s.click('key:mine.view.team');
      for (let i = 0; i < 6 && !s.has((el) => el.attrs['data-help'] === 'mine.rowValue' && el.on.onClick); i++) {
        const row = s.find((el) => el.attrs['data-help'] === 'mine.rowToggle' && String(el.attrs['aria-expanded']) === 'false');
        s.fire(row, 'onClick');
      }
      tick();
      s.eq('post: open', stepsDone()[0], true);
      const b = s.find((el) => el.attrs['data-help'] === 'mine.rowValue' && el.on.onClick);
      s.fire(b, 'onClick');
      /* a single value takes it inline; a sample opens its readings, where Add takes it */
      const input = s.find((el) => el.tag === 'input' && el.on.onChange && /^New (value|reading) for /.test(String(el.attrs['aria-label'] || '')));
      s.type(input.attrs['aria-label'], '1');
      if (s.has('key:mine.readingAdd')) s.click('key:mine.readingAdd'); else s.key(input.attrs['aria-label'], 'Enter');
      return;
    }
    s.click('key:exec.tab.krs'); tick();
    s.eq('post: step 1', stepsDone()[0], true);
    s.all((el) => el.attrs['data-help'] === 'kr.row' && String(el.attrs['aria-expanded']) === 'false').slice(0, 3).forEach(() => {
      if (!s.has(POSTABLE)) { const r = s.find((el) => el.attrs['data-help'] === 'kr.row' && String(el.attrs['aria-expanded']) === 'false'); s.fire(r, 'onClick'); }
    });
    tick();
    s.eq('post: step 2 (a KPI shows)', stepsDone()[1], true);
    postReading(1);
  },
  pass: () => {
    s.click('key:exec.tab.gates'); tick();
    if (!s.has('key:kpi.value')) s.click('key:gates.targets');
    tick();
    s.eq('pass: targets open', stepsDone().slice(0, 2), [true, true]);
    s.click('key:gates.mark');
    s.type('~Override justification', 'Passed by hand in the guide.', { within: 'Editor' });
    s.click('key:gates.doneSave');
  },
  revise: () => {
    s.click('key:exec.tab.gates'); tick();
    if (SALES) {
      s.click(s.has('key:gates.recommit') ? 'key:gates.recommit' : 'key:gates.cuRevise'); tick();
      s.eq('revise (Sales): the sheet opened', [sheetKind(), stepsDone()[1]], ['gates.recommit', true]);
      s.all((el) => el.tag === 'input' && el.attrs.type === 'date' && el.on.onChange && !el.attrs.disabled).forEach((d, i) => s.type((x) => x.tag === 'input' && x.attrs.type === 'date' && x.on.onChange && !x.attrs.disabled, '2026-12-' + String(20 + i), { nth: i }));
      s.click('key:gates.recEnact');
      return;
    }
    s.click('key:gates.hist.revise'); tick();
    s.eq('revise: the sheet opened', [sheetKind(), stepsDone()[1]], ['gates.revise', true]);
    const d = s.find((el) => el.tag === 'input' && el.attrs.type === 'date' && /^Planned date, /.test(String(el.attrs['aria-label'] || '')) && !el.attrs.disabled);
    s.type(d.attrs['aria-label'], '2026-12-30', { within: 'Editor' });
    s.type('Why this revision', 'Moved in the guide.', { within: 'Editor' });
    s.click('key:gates.revCommit');
  },
  target: () => {
    s.click('key:exec.tab.gates'); tick();
    if (!s.has('key:gates.addTarget')) s.click('key:gates.targets');
    tick();
    s.click('key:gates.addTarget');
    s.eq('target: the KPI sheet', sheetKind(), 'kpi.target');
    s.type('Name', 'Guide target', { within: 'Editor' });
    s.click('Binary (pass or fail)', { within: 'Editor' });
    s.click('key:kpi.tgSave');
  },
  addkr: () => {
    s.click('key:exec.tab.krs'); tick();
    s.click('key:kr.add'); tick();
    s.eq('addkr: the sheet', [sheetKind(), stepsDone()[1]], ['kr.edit', true]);
    s.type('Statement', 'A key result from the guide', { within: 'Editor' });
    s.click('key:kr.save');
  },
  review: () => {
    s.click('key:exec.tab.overview'); tick();
    s.click('key:review.need'); tick();
    s.eq('review: Needs attention on', stepsDone()[1], true);
    if (!s.has('key:review.value')) { s.click('key:review.all'); const x = s.find((el) => el.attrs['data-help'] === 'review.expand' && String(el.attrs['aria-expanded']) === 'false' && /^Show detail/.test(String(el.attrs['aria-label'] || '')) ); s.fire(x, 'onClick'); }
    tick();
    s.eq('review: a key result’s detail', stepsDone()[2], true);
    const kr = s.find((el) => el.attrs['data-help'] === 'review.open' && /^KR/.test(textOf(el).trim()));
    s.fire(kr, 'onClick');
  },
  share: () => { s.click('key:exec.vlink'); },
  kanban: () => {
    s.click('key:exec.tab.kanban'); tick();
    /* an objective with a board: the first in the sidebar that has tiles */
    const objs = s.all((el) => el.attrs['data-help'] === 'exec.side.objective').map((el) => String(el.attrs['data-hid']));
    for (let i = 0; i < objs.length && !s.has('key:kb.tile'); i++) { s.click('key:exec.side.objective@' + objs[i]); if (s.has('key:exec.tab.kanban')) s.click('key:exec.tab.kanban'); }
    tick();
    s.click('key:kb.tile'); tick();
    s.eq('kanban: the tile', [sheetKind(), stepsDone()[1]], ['kb.tile', true]);
    const stage = s.find((el) => el.tag === 'select' && /stage/i.test(String(el.attrs['aria-label'] || '') + ' ' + (require('./dc').labelOf(el) || []).join(' ')));
    const opts = (stage.kids || []).filter((k) => k.tag === 'option').map((k) => k.attrs.value);
    s.type((el) => el === stage, opts.find((v) => v && v !== String(stage.attrs.value)) || opts[0]);
    s.click('key:kb.tileSave');
  },
  answer: () => {
    s.c.setViewer('toru@celadyne.com'); s.c.setState({ toasts: [] }); s.render();
    s.click('key:exec.tab.orders'); tick();
    s.click('Open PO-1043, Ridgeline Power'); tick();
    s.click('key:ord.answer'); tick();
    s.eq('answer: the answer sheet', [sheetKind(), stepsDone().slice(0, 3)], ['ord.answer', [true, true, true]]);
    s.click('Agree with deviations', { within: 'Answer' });
    s.type('Deviations', 'Outlet 28 bar, not 30, as rated.', { within: 'Editor' });
    s.click('key:ord.answerSave');
  },
  order: () => {
    s.click('key:exec.tab.orders'); tick();
    s.click('key:ord.add'); tick();
    s.eq('order: the Add order sheet', [sheetKind(), stepsDone()[1]], ['ord.add', true]);
    s.type('Customer', 'Bluefin Hydrogen', { within: 'Editor' });
    s.type('~Customer’s PO number', 'BH-2207', { within: 'Editor' });
    s.type('Line 1 product', 'PRD-EL-1', { within: 'Editor' });
    s.type('Line 1 model', 'MDL-EL-1-1', { within: 'Editor' });
    s.type('Line 1 quantity', '2', { within: 'Editor' });
    s.type('Line 1 unit price', '93,000', { within: 'Editor' });
    s.click('Need', { within: 'How firm is the date' });
    s.type('~Desired ship date', '2026-12-18', { within: 'Editor' });
    s.click('key:ord.addSave');
  },
  raid: () => {
    s.click('key:exec.tab.risks'); tick();
    s.click('key:raid.add');
    s.click('key:raid.addIssue'); tick();
    s.eq('raid: the issue sheet', [sheetKind(), stepsDone()[1]], ['raid.item', true]);
    s.type('What’s wrong', 'A broken fixture, found in the guide.', { within: 'raid-item' });
    s.click('key:raid.itemOk');
  },
  exp: () => {
    s.click('key:exec.tab.exp'); tick();
    const v = s.find((el) => el.attrs['data-help'] === 'step.value' && el.on.onClick);
    s.fire(v, 'onClick');
    const input = s.find((el) => el.tag === 'input' && el.on.onChange && /readings?|value/i.test(String(el.attrs['aria-label'] || el.attrs.placeholder || '')));
    s.type((el) => el === input, '0.5');
    if (s.has('key:step.readingAdd')) s.click('key:step.readingAdd');
    else s.key((el) => el === input, 'Enter');
    tick();
    s.eq('exp: a reading in', stepsDone()[1], true);
    const c = s.find((el) => el.attrs['data-help'] === 'step.conclude' && el.on.onClick);
    s.fire(c, 'onClick'); tick();
    s.eq('exp: the recorder', [sheetKind(), stepsDone()[2]], ['step.rec', true]);
    s.click('key:step.recordOutcome', { within: 'Editor' });
  }
};
H.guidesFor().forEach((g) => {
  s.step('the guide “' + g.title + '” end to end, by real clicks', () => {
    fresh();
    startGuide(g.id);
    if (!FLOWS[g.id]) { s.ok(false, 'no flow for ' + g.id); return; }
    FLOWS[g.id]();
    finished(g.id);
    s.clean('guide ' + g.id);
  });
});

s.step('a guide survives a reload for a day; its Show me rings the step’s button; a locked plan’s step says so', () => {
  fresh();
  const g = H.guidesFor()[0];
  startGuide(g.id);
  s.click('key:help.guideShow');
  wait(T.tick);
  const k = H.guideOf(g.id).steps[0].key;
  s.eq('Show me rings the step’s button', s.c.state.help_ring && s.c.state.help_ring.key, k);
  fresh({ keepStore: true });
  s.c.componentDidMount && s.c.componentDidMount();
  s.ns.MODS.help.mount(s.c); s.render();
  s.eq('back after a reload', guide() && guide().title, g.title);
  const saved = JSON.parse(LS.rd_help_guide);
  saved.started -= 25 * 3600 * 1000; LS.rd_help_guide = JSON.stringify(saved);
  fresh({ keepStore: true });
  s.ns.MODS.help.mount(s.c); s.render();
  s.eq('after a day it’s dropped', [guide(), LS.rd_help_guide], [null, undefined]);
  s.click('key:help.open'); s.click('key:help.sec.guides');
  s.click('key:help.guideStart', { within: 'help-g-' + g.id });
  s.click('key:help.guideAll');
  s.eq('All guides: this one stops and Help opens at the guides', [guide(), sheetKind(), helpVM().isGuides], [null, 'help.main', true]);
  s.c.closeAllSheets(); s.render();
  if (!MINE && s.ns.PLK) {
    /* a locked plan: Add a key result's second step points at Revise OKR instead */
    const was = s.ns.PLK.locked;
    s.ns.PLK.locked = () => true;
    s.click('key:help.open'); s.click('key:help.sec.guides');
    s.click('key:help.guideStart', { within: 'help-g-addkr' });
    s.click('key:exec.tab.krs'); tick();
    const st = guide().steps[1];
    s.eq('the locked step', st.text, H.guideOf('addkr').steps[1].lock.say);
    s.ns.PLK.locked = was;
    s.click('key:help.guideStop');
  }
  s.clean('guide memory');
});

/* ===================================================================== 7. What's new across a reload */
s.step('What’s new: a first visit counts the newest note; the banner and the dot go once read, and stay gone after a reload', () => {
  fresh({ seen: false });
  const top = H.allNotes().find((n) => !n.quiet);
  s.eq('the banner names the update', s.vals.help.banner && s.vals.help.banner.text, 'Updated ' + H.dateLong(top.date).replace(/, \d{4}$/, '') + ': ' + top.title + '. 1 change since your last visit.');
  s.eq('the dot on ?', s.vals.help.top.dot, true);
  s.click('key:help.news');
  s.eq('See what’s new opens What’s new', [sheetKind(), helpVM().isNews, helpVM().news.items[0].title], ['help.main', true, top.title]);
  s.eq('read: no banner, no dot', [s.vals.help.banner, s.vals.help.top.dot], [null, false]);
  s.ok(JSON.parse(LS.rd_help_seen || '[]').length === H.allNotes().length, 'kept in this browser: every note read');
  fresh({ keepStore: true, seen: false });
  s.eq('after a reload: still read', [s.vals.help.banner, s.vals.help.top.dot], [null, false]);
  /* a new note since: one change; Dismiss marks it read too */
  const seen = JSON.parse(LS.rd_help_seen); LS.rd_help_seen = JSON.stringify(seen.filter((id) => id !== top.id));
  fresh({ keepStore: true, seen: false });
  s.ok(/1 change since your last visit\.$/.test(s.vals.help.banner.text), 'one note since: ' + s.vals.help.banner.text);
  s.click('key:help.newsDismiss');
  s.eq('Dismiss: read, the dot goes too', [s.vals.help.banner, s.vals.help.top.dot], [null, false]);
  /* the note's Show me */
  s.click('key:help.open'); s.click('key:help.sec.news');
  const show = s.find((el) => el.attrs['data-help'] === 'help.showMe' && el.on.onClick);
  s.fire(show, 'onClick'); wait(T.tick);
  s.ok(!!s.c.state.help_ring || (s.c.state.toasts || []).length > 0, 'a note’s Show me rings its button');
  s.clean('whats new');
});

/* ===================================================================== 8. capabilities by person */
s.step('Capabilities: how many things the app can do, and how many this person can', () => {
  fresh();
  const count = (who) => {
    if (who) { s.c.setViewer(who); s.c.setState({ toasts: [] }); s.render(); }
    s.click('key:help.open'); s.click('key:help.sec.caps');
    const c = helpVM().caps;
    const all = H.capsFor().reduce((a, g) => a + g.items.length, 0);
    const p = HP.person(s.c);
    const yours = H.capsFor().reduce((a, g) => a + g.items.filter((it) => H.can(it.who, p)).length, 0);
    s.eq((who || 'Corey') + ': the count', [c.allLabel, c.mineLabel], ['Everything (' + all + ')', 'What I can do (' + yours + ')']);
    s.click('key:help.capsMine');
    const listed = helpVM().caps.groups.reduce((a, g) => a + g.items.length, 0);
    s.eq((who || 'Corey') + ': What I can do lists them', listed, yours);
    s.click('key:help.capsAll');
    s.c.closeAllSheets(); s.render();
    return [all, yours];
  };
  const cto = count('');
  s.eq('the CTO can do everything', cto[0], cto[1]);
  const ic = count('maya@celadyne.com');
  s.ok(ic[1] < cto[1], 'someone who isn’t a lead or an owner can do less: ' + ic[1] + ' of ' + ic[0]);
  s.c.setViewer(''); s.render();
  s.click('key:help.open'); s.click('key:help.sec.caps');
  s.ok(/Sign in to the Hub/.test(helpVM().caps.lead), 'signed out: sign in to see what you can do');
  s.clean('caps');
});

/* ===================================================================== 9. search answers and Do it now */
if (!MINE) s.step('search: Help’s answers and Do it now, which presses the real button', () => {
  fresh();
  s.type('~Search, or ask how to do something', 'pass a gate');
  const groups = (s.vals.sh.search && s.vals.sh.search.groups || []).map((g) => g.label);
  s.ok(groups.indexOf('Help') >= 0, 'a Help group: ' + groups.join(', '));
  s.ok(s.has((el) => el.attrs['data-help'] === 'exec.result' && /Pass a stage-gate/.test(textOf(el))), 'the guide is an answer');
  const doIt = s.find((el) => el.attrs['data-help'] === 'exec.result' && /^Mark .* complete/.test(textOf(el).trim()));
  s.fire(doIt, 'onClick');
  wait(T.tick);
  s.eq('Do it now went to Stage-gates and pressed Mark complete', [pageNow(), sheetKind()], ['gates', 'gates.done']);
  s.c.closeAllSheets(); s.render();
  s.type('~Search, or ask how to do something', 'post a reading');
  const g2 = s.find((el) => el.attrs['data-help'] === 'exec.result' && /Post a KPI reading/.test(textOf(el)));
  s.fire(g2, 'onClick');
  s.eq('a guide answer starts it', guide() && guide().title, 'Post a KPI reading');
  s.click('key:help.guideStop');
  s.clean('search');
});

/* ===================================================================== 10. read-only and direct-link views */
s.step('read-only: disabled buttons say why; Do it now offers nothing; Help still opens', () => {
  fresh();
  s.c.setState({ ro: true }); s.render();
  if (!MINE) {
    goPage('gates');
    s.click('key:gates.name');
    const st = s.find((el) => el.attrs['data-help'] === 'gates.status');
    s.eq('disabled', D(st).disabled, true);
    hover(st); s.advance(T.show);
    s.eq('its card says why', card() && card().off, H.word('gates.status').off);
    s.c.closeAllSheets(); s.render();
    s.type('~Search, or ask how to do something', 'pass a gate');
    s.ok(!s.has((el) => el.attrs['data-help'] === 'exec.result' && /^Mark .* complete/.test(textOf(el).trim())), 'no Do it now');
  }
  s.click('key:help.open');
  s.eq('Help opens', sheetKind(), 'help.main');
  s.clean('read-only');
});
if (!MINE) s.step('a direct-link view: no ?, no banner; cards still show', () => {
  fresh({ seen: false });
  s.c.setState({ view: 'gates' }); s.render();
  s.eq('no ? and no banner', [s.vals.help.top, s.vals.help.banner], [null, null]);
  s.eq('nothing keyed help.open', s.has('key:help.open'), false);
  const b = s.find((el) => el.attrs['data-help'] && el.attrs['data-help'] !== 'none' && el.on.onClick);
  hover(b); s.advance(T.show);
  s.ok(!!card(), 'a card on ' + b.attrs['data-help']);
  s.clean('view');
});

done();

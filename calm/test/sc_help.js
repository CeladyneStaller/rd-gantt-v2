/* Help on the boards (December 8, 2026; claude/help-rollout-plan.md, CONTRACT.md §10): the cards a button shows, ?
   and the Help sheet on every page, Show me, the guides end to end, What's new across a reload, capabilities by
   person, search answers and Do it now, read-only and direct-link views.
     node test/sc_help.js out/Main.dc.html      (and Sales-A, Mine-A; from help's patch 2 Plan-A, Orders-A, Spec-A and
                                                 Usage-A, each with what it has: the Usage page no guides or capabilities)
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
const PLAN = APP === 'plan', ORDERS = APP === 'orders', SPEC = APP === 'spec', USAGE = APP === 'usage';
const XS = EXEC || SALES;   /* the Execution shell, which Sales shares */
const H = s.ns.HELP, HP = s.ns.HP;
/* each app's buttons the general steps use: Settings, a second button beside it, one with words on it (no name card when
   descriptions are off), how to reach each page, a button on a page that isn't the first (a card's Help for that page)
   and one of the first page's (help's patch 2) */
const CFG = {
  exec: { settings: 'exec.settings', next: 'exec.save', worded: 'exec.settings', pageBtn: ['gates', 'gates.addWs'], firstBtn: 'exec.settings' },
  sales: { settings: 'exec.settings', next: 'exec.save', worded: 'exec.settings', pageBtn: ['gates', 'gates.addWs'], firstBtn: 'exec.settings' },
  mine: { settings: 'mine.settings', next: 'mine.save', worded: 'mine.settings' },
  plan: { settings: 'plan.settings', next: 'plan.save', worded: 'plan.save', pageBtn: ['structure', 'pst.addUnit'], firstBtn: 'plan.settings' },
  orders: { settings: 'orders.nav.settings', next: 'orders.add', worded: 'orders.nav.settings', pageBtn: ['ship', 'orders.spCols'], firstBtn: 'orders.nav.settings' },
  spec: { settings: 'spec.settings', next: 'spec.save', worded: 'spec.save', firstBtn: 'spec.settings' },
  usage: { settings: 'usage.nav.settings', next: 'usage.nav.people', worded: 'usage.nav.settings', pageBtn: ['people', 'usage.show'], firstBtn: 'usage.nav.people' }
}[APP];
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
const ORDER_TYPES = ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system'];
const PAGES = MINE ? ['mine'] : PLAN ? ['overview', 'structure', 'gantt', 'milestones'] : ORDERS ? ['overview', 'table', 'ship'].concat(ORDER_TYPES, ['none'])
  : SPEC ? ['models'] : USAGE ? ['overview', 'people', 'apps', 'settings'] : ['overview', 'krs', 'gates', 'kanban', 'orders', 'risks'].concat(EXEC ? ['exp'] : []);
function goPage(p) {
  if (MINE || SPEC) return;
  const k = PLAN ? 'plan.tab.' + p : ORDERS ? (ORDER_TYPES.indexOf(p) >= 0 || p === 'none' ? 'orders.nav.type@' + p : 'orders.nav.' + p) : USAGE ? 'usage.nav.' + p : 'exec.tab.' + p;
  if (s.has('key:' + k)) s.click('key:' + k);
}
const pageNow = () => String(s.ns.HP.page(s.c));
const OBJ_ORDERS = EXEC ? 'OBJ-EL-2026Q4-03' : 'OBJ-BD-2026Q4-01';   /* an objective with the Orders tab on */

/* ===================================================================== 1. cards by pointer */
s.step('a card after 0.48 s on a button, then 0.09 s from one to the next, and 0.18 s to close', () => {
  fresh();
  const st = atKey(CFG.settings);
  hover(st);
  s.advance(T.show - 1);
  s.eq('nothing yet at 0.47 s', card(), null);
  s.advance(1);
  const c1 = card();
  s.eq('at 0.48 s: its words', c1 && [c1.full, c1.label, c1.does], [true, 'Settings', H.word(CFG.settings).does]);
  s.ok(c1 && inWindow(c1.style, 336), 'inside the window: ' + (c1 && c1.style));
  const nx = atKey(CFG.next);
  hover(nx);
  s.advance(T.quick - 1);
  s.eq('the next button: still the first card at 0.089 s', card() && card().label, 'Settings');
  s.advance(1);
  s.eq('then the next one, 0.09 s on', card() && card().label, H.word(CFG.next).label);
  hover(null);
  s.advance(T.hide - 1);
  s.eq('off any button: still there at 0.179 s', card() && card().label, H.word(CFG.next).label);
  s.advance(1);
  s.eq('gone at 0.18 s', card(), null);
  s.clean('cards');
});

s.step('a page that takes a while to draw asks for its card that much sooner, at most 40 ms, so the card is on the page at 0.48 s', () => {
  fresh();
  s.c.drawMs = () => 9;   /* kit/core.js measures it in a browser (the fastest of the last nine draws); here, 9 ms */
  const st = atKey(CFG.settings);
  hover(st);
  s.advance(T.show - 9 - 1);
  s.eq('not asked for yet at 0.47 s less the drawing', card(), null);
  s.advance(1);
  s.eq('asked for at 0.471 s, so drawn by 0.48 s', card() && card().label, 'Settings');
  hover(atKey(CFG.next));
  s.advance(T.quick - 9 - 1);
  s.eq('the next one: not yet at 0.08 s', card() && card().label, 'Settings');
  s.advance(1);
  s.eq('then at 0.081 s', card() && card().label, H.word(CFG.next).label);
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
  /* the patch-2 apps: who on a narrow button, off on a disabled one, a note where a title was */
  const offCard = (k) => { const el = s.find((x) => x.attrs['data-help'] === k); s.eq(k + ' is disabled', D(el).disabled, true); hover(el); s.advance(T.show);
    s.eq(k + ' off: its words say why', card() && [card().hasOff, card().off], [true, H.word(k).off]); hover(null); s.advance(T.hide); };
  /* an item's site shows its item card while the summaries are on (December 9): its help card, note and all, shows
     with them off */
  const noteCard = (k) => { const el = s.find((x) => x.attrs['data-help'] === k && x.attrs['data-note']); const it = !!el.attrs['data-item'];
    if (it) HP.setItems(s.c, false, false);
    hover(el); s.advance(T.show);
    s.eq(k + ': a note carries what its title said', card() && [card().hasNote, card().note], [true, el.attrs['data-note']]);
    s.ok(!('title' in el.attrs), k + ': no title left on it'); hover(null); s.advance(T.hide);
    if (it) HP.setItems(s.c, true, false); };
  const whoCard = (k, who) => { hover(atKey(k)); s.advance(T.show); s.eq(k + ' who: ' + who, card() && [card().hasWho, card().who], [true, H.whoText(who)]); hover(null); s.advance(T.hide); };
  if (PLAN) {
    goPage('structure'); whoCard('pst.addUnit', 'admin');
    s.click('key:plan.settings'); offCard('plan.link.openPaste'); s.c.closeAllSheets(); s.render();
    goPage('gantt'); noteCard('pgt.rowPick');
    s.clean('who, off, note'); return;
  }
  if (ORDERS) {
    goPage('table'); whoCard('orders.pickMode', 'admin');
    goPage('ship'); noteCard('orders.colSort');
    s.click('key:orders.spCols'); offCard('orders.colsReset'); s.c.closeAllSheets(); s.render();
    s.clean('who, off, note'); return;
  }
  if (SPEC) {
    hover(atKey('sspec.add')); s.advance(T.show);
    s.eq('anyone signed in may: the card says nothing of who', card() && card().hasWho, false); hover(null); s.advance(T.hide);
    noteCard('spec.modelPick');
    s.click('key:ssub.prodAddFrom'); offCard('ssrc.addSave'); s.c.closeAllSheets(); s.render();
    s.clean('who, off, note'); return;
  }
  if (USAGE) {
    goPage('settings'); whoCard('usage.del', 'admin'); offCard('usage.del');
    s.clean('who, off'); return;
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
  s.eq('an objective is an item: its item card, not its help card', [card(), !!s.vals.help.item], [null, true]);
  hover(null); s.advance(T.hide);
  HP.setItems(s.c, false, false);   /* summaries off: an item that is a button describes itself */
  hover(o); s.advance(T.show);
  s.eq('a note carries what its title said', card() && [card().hasNote, card().note], [true, o.attrs['data-note']]);
  s.ok(!!o.attrs['data-note'] && !('title' in o.attrs), 'no title left on it');
  HP.setItems(s.c, true, false);
  s.clean('who, off, note');
});

const MENU = XS ? ['krs', 'kr.menu', 'kr.edit'] : PLAN ? ['structure', 'pst.menu', 'pst.miEdit'] : ORDERS ? ['table', 'orders.rowMenu', 'orders.act.open']
  : SPEC ? ['models', 'sspec.menu', 'sspec.edit'] : null;
s.step('no card on a backdrop, nor on a dialog’s scrim', () => {
  fresh();
  if (MINE) { s.ok(true, 'My Projects: menus are covered by Execution’s run'); return; }
  if (!MENU) {   /* the Usage page has no menus: its dialog's scrim only */
    s.c.confirm({ title: 'Delete it?', ok: 'Delete', danger: true, onOk: () => {} }); s.render();
    const sc = s.find((el) => /\bdlg-scrim\b/.test(String(el.attrs.class || '')) || (el.attrs['aria-label'] === 'Cancel' && el.attrs['data-help'] === 'ui.cancel' && !textOf(el).trim()));
    hover(sc); s.advance(T.show * 2);
    s.eq('no card over the scrim', card(), null);
    s.click('Cancel', { within: 'Delete it?' });
    s.clean('backdrops'); return;
  }
  goPage(MENU[0]);
  s.click('key:' + MENU[1]);
  const bd = s.find((el) => el.attrs['data-help'] === 'none');
  s.eq('the backdrop says Close menu', bd.attrs['aria-label'], 'Close menu');
  hover(bd); s.advance(T.show * 2);
  s.eq('no card over it', card(), null);
  /* a menu item's card sits beside the menu */
  const mi = s.find((el) => el.attrs.role === 'menuitem' && el.attrs['data-help'] === MENU[2]);
  BOX.set(MENU[2], { left: 300, top: 200, width: 180, height: 30 });
  const menuEl = (function up(p) { return !p ? null : /\bmenu\b/.test(String(p.attrs.class || '')) || p.attrs.role === 'menu' ? p : up(p.parent); })(mi.parent);
  if (menuEl && menuEl.attrs['data-help'] == null) BOX.set('__menu', null);
  hover(mi); s.advance(T.show);
  s.eq('a menu item has its card', card() && card().label, H.word(MENU[2]).label);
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
  if (!s.has('key:' + k) && H.word(k) && H.word(k).page) goPage(H.word(k).page);   /* the button may be on another page (December 11: the Gantt's Export image) */
  if (!s.has('key:' + k) && /^pgt\.pop/.test(k)) {   /* or in a bar's details (December 15: an initiative's Export timeline) */
    const bar = s.all((el) => el.tag === 'button' && /\bpgt-bar\b/.test(el.attrs.class || '') && /^init:/.test(el.attrs['data-item'] || '') && !!el.on.onClick)[0];
    if (bar) s.fire(bar, 'onClick');
  }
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
  const k = CFG.settings;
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
  pressDown(atKey(CFG.next));
  s.eq('a press closes it', card(), null);
  s.clean('keyboard');
});

/* ===================================================================== 3. Stop describing buttons, Undo, the switch, off mode */
s.step('Stop describing buttons, then Undo; the switch in Settings; off mode names icon buttons only', () => {
  fresh();
  const k = CFG.settings;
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
  hover(atKey(CFG.worded)); s.advance(T.name * 2);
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
  s.click('key:' + CFG.settings);
  const sw = atKey('help.cards');
  s.eq('a switch, on', [sw.attrs.role, String(sw.attrs['aria-checked'])], ['switch', 'true']);
  s.click('key:help.cards');
  s.eq('off from Settings', LS.rd_help_cards, 'off');
  fresh({ keepStore: true });
  s.eq('a reload keeps them off', s.c.state.help_cards, false);
  s.click('key:' + CFG.settings);
  s.click('key:help.cards');
  s.eq('and on again', [s.c.state.help_cards, LS.rd_help_cards], [true, undefined]);
  s.clean('stop and undo');
});

/* ===================================================================== 3b. the item cards (December 9; kit/items.js, H-1 to H-8) */
const item = () => s.vals.help.item;
const ITEMS = s.ns.ITEMS;
/* where each app's first steps rest: the page to go to, and a site whose card has a summary */
const ITEM_CFG = { exec: { site: 'exec.side.objective' }, sales: { site: 'exec.side.objective' }, mine: { site: 'mine.rowOpen' },
  plan: { page: 'structure', site: 'pst.lineage' }, orders: { site: 'orders.ovOpen' }, spec: { site: 'spec.modelPick' } }[APP];
const itemSite = (k) => s.find((el) => el.attrs['data-help'] === k && el.attrs['data-item'] && el.attrs['data-item-first'] !== '1');
/* what the help module should draw for a site, from the kit and the words */
function expectFirst(el, kb) {
  const p = ITEMS.parse(el.attrs['data-item']), w = H.word(el.attrs['data-help'] || el.attrs['data-item-at']) || {};
  const c = ITEMS.card(s.c, p.kind, p.id, { key: el.attrs['data-help'] || el.attrs['data-item-at'], page: String(HP.page(s.c)), app: APP });
  let act = (c && c.act) || el.attrs['data-item-act'] || w.act || 'Click to open';
  let also = el.attrs['data-item-drag'] === 'false' ? '' : String((c && c.drag != null ? c.drag : w.drag) || '');
  if (kb) { act = act.replace(/^Click\b/, 'Enter'); also = ''; }
  return { act: also ? act + ',' : act, also: also, kind: (c && c.kindLabel) || el.attrs['data-item-kind'] || ITEMS.kindOf(p.kind).label, c: c };
}
if (ITEM_CFG) s.step('an item’s card after 0.48 s: what a click does there, then its summary (H-2, H-8)', () => {
  fresh();
  if (ITEM_CFG.page) goPage(ITEM_CFG.page);
  const el = itemSite(ITEM_CFG.site);
  const x = expectFirst(el, false);
  s.ok(!!x.c, 'the kit builds ' + el.attrs['data-item']);
  hover(el);
  s.advance(T.show - 1);
  s.eq('nothing yet at 0.47 s', [item(), card()], [null, null]);
  s.advance(1);
  const v = item();
  s.eq('at 0.48 s: the item card, not the help card', [!!v, card()], [true, null]);
  s.eq('the first line: what a click does here, and the kind of item', v && [v.act, v.also, v.kind, v.kb], [x.act, x.also, x.kind, false]);
  s.eq('then the item: its code, its name and where it sits', v && [v.code, v.name, v.sub], [x.c.code || '', x.c.name, x.c.sub || '']);
  s.eq('its parts, five rows at most (H-8)', v && [v.parts.length, v.parts.every((p) => !p.isRows || p.items.length <= 5)], [(x.c.parts || []).length, true]);
  const seven = ITEMS.shape({ name: 'n', parts: [ITEMS.part.rows('Rows', [1, 2, 3, 4, 5, 6, 7].map((i) => ({ name: 'r' + i, value: String(i) })))] }, {});
  s.eq('a list of seven: five shown, and the rest counted', [seven.parts[0].items.length, seven.parts[0].more], [5, 'and 2 more']);
  s.ok(v && /width:336px/.test(v.style) && inWindow(v.style, 336), '336 px wide, inside the window: ' + (v && v.style));
  s.eq('Stop showing summaries in its footer', !!s.has('key:help.itemStop'), true);
  /* the pointer onto the card keeps it; off it, gone after 0.18 s */
  const ic = s.find((e2) => e2.attrs['data-k'] === 'item-card');
  hover(ic); s.advance(T.hide * 3);
  s.ok(!!item(), 'still there while the pointer is on it');
  hover(null); s.advance(T.hide - 1);
  s.ok(!!item(), 'off it: still there at 0.179 s');
  s.advance(1);
  s.eq('gone at 0.18 s', item(), null);
  /* Escape, and a press, close it */
  hover(el); s.advance(T.show);
  keyOnPage('Escape');
  s.eq('Escape closes it', item(), null);
  hover(null); hover(el); s.advance(T.show);
  pressDown(el);
  s.eq('a press closes it', item(), null);
  s.clean('item card');
});
if (ITEM_CFG) s.step('by keyboard focus after 0.35 s: Enter, and no drag words', () => {
  fresh();
  if (ITEM_CFG.page) goPage(ITEM_CFG.page);
  const el = itemSite(ITEM_CFG.site);
  focusOn(el, true);
  s.advance(T.key - 1);
  s.eq('nothing yet at 0.349 s', item(), null);
  s.advance(1);
  const v = item(), x = expectFirst(el, true);
  s.eq('its first line, by keyboard', v && [v.kb, v.act, v.also], [true, x.act, '']);
  s.ok(/^Enter\b/.test(v && v.act) || !/^Click\b/.test(x.act), 'Enter for Click: ' + (v && v.act));
  focusOn(el, false); s.advance(T.key * 2);
  blurOff(el);
  s.eq('focus by the mouse shows nothing new, and leaving closes it', item(), null);
  s.clean('keyboard');
});
if (ITEM_CFG) s.step('Stop showing summaries, then Undo; its own switch in Settings › Appearance; buttons keep describing themselves (H-7)', () => {
  fresh();
  if (ITEM_CFG.page) goPage(ITEM_CFG.page);
  const el = itemSite(ITEM_CFG.site);
  hover(el); s.advance(T.show);
  s.click('key:help.itemStop');
  s.eq('the card says they’re off, with Undo', item() && [item().offNote, item().label], [true, 'Summaries off']);
  s.eq('kept in this browser, apart from the help cards', [LS.rd_item_cards, LS.rd_help_cards, s.c.state.help_cards], ['off', undefined, true]);
  s.click('key:help.itemUndo');
  s.eq('Undo: on again, and nothing stored', [s.c.state.help_items, LS.rd_item_cards], [true, undefined]);
  s.ok(!!item() && !item().offNote, 'its card again');
  s.click('key:help.itemStop');
  hover(null); s.advance(T.hide);
  s.eq('off it the note goes', item(), null);
  /* off: an item that is a button shows its help card instead */
  hover(el); s.advance(T.show);
  s.eq('summaries off: its button’s help card', [item(), card() && card().label], [null, H.word(el.attrs['data-help']).label]);
  hover(null); s.advance(T.hide);
  /* the switch, both ways, kept across a reload; the help cards' switch beside it stays as it was */
  s.click('key:' + CFG.settings);
  const sw = atKey('help.items');
  s.eq('a switch of its own, off', [sw.attrs.role, String(sw.attrs['aria-checked']), String(atKey('help.cards').attrs['aria-checked'])], ['switch', 'false', 'true']);
  s.click('key:help.items');
  s.eq('on from Settings', [s.c.state.help_items, LS.rd_item_cards], [true, undefined]);
  s.click('key:help.items');
  fresh({ keepStore: true });
  s.eq('a reload keeps them off', s.c.state.help_items, false);
  s.click('key:' + CFG.settings);
  s.click('key:help.items');
  s.eq('and on again', [s.c.state.help_items, LS.rd_item_cards], [true, undefined]);
  s.c.closeAllSheets(); s.render();
  /* with the help cards off, items still summarize themselves */
  HP.setCards(s.c, false, false);
  if (ITEM_CFG.page) goPage(ITEM_CFG.page);
  hover(itemSite(ITEM_CFG.site)); s.advance(T.show);
  s.ok(!!item() && item().full, 'help cards off: the item card still shows');
  HP.setCards(s.c, true, false);
  s.clean('summaries off');
});
if (ITEM_CFG) s.step('none while a menu is open, while dragging, or on a touch', () => {
  fresh();
  if (ITEM_CFG.page) goPage(ITEM_CFG.page);
  const el = itemSite(ITEM_CFG.site);
  s.c.setState({ menu: 'a-menu' }); s.render();
  hover(el); s.advance(T.show);
  s.eq('a menu open: no item card, its help card', [item(), !!card()], [null, true]);
  hover(null); s.advance(T.hide);
  s.c.setState({ menu: '' }); s.render();
  const r = rootEl();
  s.fire(r, 'onPointerMove', { target: D(el), currentTarget: D(r), buttons: 1 });
  s.advance(T.show);
  s.eq('a drag: nothing', [item(), card()], [null, null]);
  s.fire(r, 'onPointerMove', { target: D(el), currentTarget: D(r), pointerType: 'touch' });
  s.advance(T.show);
  s.eq('a touch: nothing', [item(), card()], [null, null]);
  s.clean('not shown');
});
/* every item site on this page draws a card that fits the window, and a first-line-only site its first line only */
if (ITEM_CFG) s.step('every item here draws its card: a summary, or its first line only where it is its summary (H-1, H-5)', () => {
  fresh();
  const pages = PLAN ? ['overview', 'structure', 'gantt', 'milestones'] : XS ? ['overview', 'krs', 'gates', 'kanban', 'orders', 'risks'].concat(EXEC ? ['exp'] : []) : [null];
  let n = 0, one = 0;
  const bad = [];
  pages.forEach((pg) => {
    if (pg) goPage(pg);
    const sites = s.all((e2) => !!e2.attrs['data-item'] && (e2.on.onClick || e2.attrs['data-item-at']));
    const seen = {};
    sites.forEach((e2) => {
      const k = e2.attrs['data-item'] + '|' + (e2.attrs['data-help'] || e2.attrs['data-item-at']);
      if (seen[k] || n > 60) return;
      seen[k] = 1;
      hover(null); s.advance(T.hide);
      hover(e2); s.advance(T.show);
      const v = item(), first = e2.attrs['data-item-first'] === '1';
      n++;
      if (!v) { bad.push(k + ': no card'); return; }
      if (first) { one++; if (!v.one || v.parts.length) bad.push(k + ': more than its first line'); }
      else if (!v.full || !v.name) bad.push(k + ': no summary');
      if (!inWindow(v.style, first ? 0 : 336)) bad.push(k + ': outside the window ' + v.style);
    });
  });
  s.ok(n > 0, n + ' item sites hovered, ' + one + ' first line only');
  s.eq('each one its card', bad.slice(0, 8), []);
  s.clean('every item');
});
if (EXEC || SALES) s.step('a key result’s status follows its page: by pace on Key results, by score on the Overview (H-3, H-6)', () => {
  fresh();
  const ov = s.find((e2) => e2.attrs['data-help'] === 'review.open' && /^kr:/.test(String(e2.attrs['data-item'])));
  const id = String(ov.attrs['data-item']).slice(3);
  hover(ov); s.advance(T.show);
  const onOv = item();
  s.eq('on the Overview: open it on Key results', onOv && onOv.act, 'Click to open on Key results');
  const sc = s.ns.RD.keyResultScore(id, s.c.ctx.em);
  s.eq('by score', onOv && onOv.parts[0].word, sc == null ? 'No score yet' : s.ns.F.bandWord(s.ns.F.band(sc)));
  hover(null); s.advance(T.hide);
  goPage('krs');
  const row = s.find((e2) => e2.attrs['data-help'] === 'kr.row' && e2.attrs['data-item'] === 'kr:' + id);
  hover(row); s.advance(T.show);
  const onKr = item();
  s.ok(/^Click to show its /.test(onKr && onKr.act), 'on Key results the row folds open: ' + (onKr && onKr.act));
  const pace = s.ns.RD.keyResultPace(id, s.c.ctx.obj, s.c.ctx.em, s.c.ctx.today);
  const BANDS = { 'on-track': 'On track', 'at-risk': 'At risk', 'off-track': 'Behind', 'no-band': 'No data' };
  s.eq('by pace', onKr && onKr.parts[0].word, BANDS[pace.band] || 'No data');
  s.clean('key result status');
});
if (EXEC) s.step('a value you click to post: the KPI’s card under what that click does (H-4)', () => {
  fresh();
  goPage('krs');
  const k1 = s.find((e2) => e2.attrs['data-help'] === 'kr.row');
  s.fire(k1, 'onClick');
  const vals = s.all((e2) => e2.attrs['data-help'] === 'kpi.value' && e2.attrs['data-item']);
  s.ok(vals.length > 0, vals.length + ' values to post on');
  const RD = s.ns.RD;
  vals.forEach((e2) => {
    hover(null); s.advance(T.hide);
    hover(e2); s.advance(T.show);
    const id = String(e2.attrs['data-item']).slice(4);
    const k = (s.c.ctx.doc.kpis || []).find((x) => x.id === id);
    const def = RD.definerOf(k, s.ns.KPI.pool(s.c, s.c.ctx)) || k;
    const want = def.targetType === 'statistical' ? 'Click to see its readings and add one' : 'Click to post a reading';
    s.eq(id + ': ' + want, item() && [item().act, item().kind], [want, 'KPI']);
  });
  s.clean('values');
});
if (XS) s.step('a heading that is its summary shows its first line only; a tile says Click to open, drag to move', () => {
  fresh();
  goPage('gates');
  const ws = s.find((e2) => e2.attrs['data-help'] === 'gates.ws.name');
  hover(ws); s.advance(T.show);
  s.eq('a workstream’s name: its first line only', item() && [item().one, item().act, item().kind, item().parts.length], [true, 'Click to rename it', 'Workstream', 0]);
  hover(null); s.advance(T.hide);
  const objs = s.all((e2) => e2.attrs['data-help'] === 'exec.side.objective').map((e2) => String(e2.attrs['data-hid']));
  for (let i = 0; i < objs.length && !s.has('key:kb.tile'); i++) { s.click('key:exec.side.objective@' + objs[i]); goPage('kanban'); }
  const tile = s.find((e2) => e2.attrs['data-help'] === 'kb.tile');
  hover(tile); s.advance(T.show);
  s.eq('a tile: click to open, drag to move', item() && [item().act, item().also, item().kind], ['Click to open,', 'drag to move', 'Kanban tile']);
  hover(null); s.advance(T.hide);
  const body = s.find((e2) => e2.attrs['data-item-at'] === 'kb.tile');
  hover(body); s.advance(T.show);
  s.eq('anywhere on the tile, the same card', item() && [item().name, item().act], [tile.attrs['data-item'] && ITEMS.card(s.c, 'tile', String(tile.attrs['data-item']).slice(5), {}).name, 'Click to open,']);
  s.clean('first line only');
});
/* the canvas' table: "Workstream, swimlane, board: first line only: Click to rename it, Click to fold it, Click to switch to it" */
if (XS) s.step('the Overview’s workstream and swimlane headings: Click to fold it, then to unfold it; a board to switch to', () => {
  fresh();
  const OBJ_BOARD = EXEC ? 'OBJ-EL-2026Q4-02' : 'OBJ-BD-2026Q4-01';   /* the sample's objective with a board */
  s.click('key:exec.side.objective@' + OBJ_BOARD);
  goPage('overview');
  const heads = () => s.all((e2) => e2.attrs['data-help'] === 'review.sub');
  const lane = heads().find((e2) => /^lane:/.test(String(e2.attrs['data-item'])));
  s.ok(!!lane, 'a swimlane heading on the Overview: ' + heads().map((e2) => e2.attrs['data-item']).join(', '));
  hover(lane); s.advance(T.show);
  s.eq('a swimlane: its first line only', item() && [item().one, item().act, item().kind, item().parts.length], [true, 'Click to fold it', 'Swimlane', 0]);
  const k = String(lane.attrs['data-item']);
  hover(null); s.advance(T.hide);
  s.fire(lane, 'onClick');
  const again = heads().find((e2) => String(e2.attrs['data-item']) === k);
  hover(again); s.advance(T.show);
  s.eq('folded: the click unfolds it', item() && [item().act, item().kind], ['Click to unfold it', 'Swimlane']);
  hover(null); s.advance(T.hide);
  const none = heads().filter((e2) => /No (workstream|swimlane)/.test(textOf(e2)));
  s.eq('“No workstream” and “No swimlane” are not items', none.map((e2) => e2.attrs['data-item'] || ''), none.map(() => ''));
  if (EXEC) {
    fresh();
    goPage('overview');
    const ws = heads().find((e2) => /^ws:/.test(String(e2.attrs['data-item'])));
    hover(ws); s.advance(T.show);
    s.eq('a workstream on the Overview: its first line only', item() && [item().one, item().act, item().kind], [true, 'Click to fold it', 'Workstream']);
    hover(null); s.advance(T.hide);
  }
  /* a second board, then the switcher: the board shown keeps its help card, the other says what a click does */
  fresh();
  s.click('key:exec.side.objective@' + OBJ_BOARD);
  const doc = s.c.ctx.doc, b0 = doc.boards.find((b) => b.objectiveId === OBJ_BOARD);
  doc.boards.push(Object.assign(JSON.parse(JSON.stringify(b0)), { id: b0.id + '-2', name: 'Second board', tiles: [] }));
  s.c.bump(); s.render();
  goPage('kanban');
  const bs = s.all((e2) => e2.attrs['data-help'] === 'kb.board');
  s.eq('two boards in the switcher; the one shown is no item', bs.map((e2) => [textOf(e2), e2.attrs['data-item'] || '']), [[textOf(bs[0]), ''], ['Second board', 'board:' + b0.id + '-2']]);
  hover(bs[1]); s.advance(T.show);
  s.eq('a board to switch to: its first line only', item() && [item().one, item().act, item().kind], [true, 'Click to switch to it', 'Board']);
  hover(null); s.advance(T.hide);
  hover(bs[0]); s.advance(T.show);
  s.eq('the board shown: its help card', [item(), card() && card().label], [null, 'A board']);
  s.clean('headings and boards');
});
if (PLAN) s.step('a tentative goal: its own card under Click to edit it, for the CTO and CEO; a viewer gets the help card', () => {
  fresh();
  const TD = s.c.ctx.today;
  s.c.mutate((D) => { s.ns.PTG.add(D, [{ kind: 'initiative', itemId: 'INIT-FC-01', status: 'tentative', act: 'made', day: TD, by: 'corey@celadyne.com', basis: 'budget', decideBy: TD + 60, decides: 'Board approves the coating line capex', note: 'Capex approval moved' }]); }, { msg: 'made tentative' });
  goPage('overview');
  const g = s.find((e2) => e2.attrs['data-help'] === 'pov.goalOpen');
  s.eq('its site is the initiative', g.attrs['data-item'], 'init:INIT-FC-01');
  hover(g); s.advance(T.show);
  const want = ITEMS.card(s.c, 'init', 'INIT-FC-01', {});
  s.eq('the initiative’s own card, marked Tentative, under Click to edit it', item() && [item().full, item().act, item().kind, item().name, item().parts[0].isStatus && item().parts[0].tags.map((t) => t.t)],
    [true, 'Click to edit it', 'Initiative', want.name, ['Tentative']]);
  hover(null); s.advance(T.hide);
  s.c.setState({ ro: true }); s.render();
  const g2 = s.find((e2) => e2.attrs['data-help'] === 'pov.goalOpen');
  s.eq('a viewer: no item there', g2.attrs['data-item'] || '', '');
  hover(g2); s.advance(T.show);
  s.eq('a viewer: its help card', [item(), card() && card().label], [null, 'A tentative goal']);
  s.clean('tentative goal');
});
if (PLAN) s.step('Planning: a tile is its summary (H-5); a bar wider than 360 px puts its card under the pointer', () => {
  fresh();
  goPage('overview');
  const tile = s.find((e2) => e2.attrs['data-item-at'] === 'pov.objTile');
  hover(tile); s.advance(T.show);
  s.eq('an objective’s tile: its first line only', item() && [item().one, item().act, item().kind], [true, 'Click to open details', 'Objective']);
  hover(null); s.advance(T.hide);
  goPage('gantt');
  BOX.set('pgt.bar', { left: 300, top: 300, width: 900, height: 18 });
  const bar = s.find((e2) => e2.attrs['data-help'] === 'pgt.bar' && /^obj:/.test(String(e2.attrs['data-item'])));
  const r = rootEl();
  s.fire(r, 'onPointerMove', { target: D(bar), currentTarget: D(r), clientX: 1000 });
  s.advance(T.show);
  const p = parseStyle(item() && item().style);
  s.ok(p.left > 800 && p.left < 1000, 'centred under the pointer at x 1000, not the bar’s middle: left ' + p.left);
  s.eq('a Gantt bar: click for details, and the CTO drags it', item() && [item().act, item().also], ['Click for details,', 'or drag to move its dates']);
  s.clean('planning');
});

/* time passing, with the timers it sets running in turn (Show me's 0, 90 and 120 ms steps; a guide's 0.4 s ticks) */
const wait = (ms) => { const end = Date.now() + ms; s.flush(ms); const left = end - Date.now(); if (left > 0) s.advance(left); return s; };

/* ===================================================================== 4. ? and the Help sheet on every page */
const SECS = USAGE ? [['page', 'isPage'], ['news', 'isNews']] : [['page', 'isPage'], ['guides', 'isGuides'], ['news', 'isNews'], ['caps', 'isCaps']];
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
    if (USAGE) s.eq(p + ': the Usage page has no guides, and no Guides or Capabilities sections', [vm.page.hasGuides, s.has('key:help.sec.guides'), s.has('key:help.sec.caps')], [false, false, false]);
    else s.ok(vm.page.hasGuides, p + ': its guides: ' + vm.page.guides.map((g) => g.title).join(', '));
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
  /* a sheet to stack on: Settings (the Usage page's Settings is a page, so the Help sheet stands alone there) */
  s.click('key:' + CFG.settings);
  const under = sheetKind();
  s.click('key:help.open');
  s.eq('Help stacks on what’s open', s.c.state.sheets.map((x) => x.kind), (under ? [under] : []).concat(['help.main']));
  s.click('key:ui.close', { within: undefined, nth: 0 });
  s.eq('Close: back to what was under it', s.c.state.sheets.map((x) => x.kind).slice(-1), under ? [under] : []);
  s.c.closeAllSheets(); s.render();
  if (CFG.pageBtn) {
    const [pg, k] = CFG.pageBtn;
    goPage(pg);
    hover(atKey(k)); s.advance(T.show);
    s.eq('on its page the card offers Help for it', card() && card().moreLabel, 'Help for ' + H.pageOf(pg).title);
    s.click('key:help.more');
    s.eq('Help opens at the button', [sheetKind(), s.c.state.help_at], ['help.main', k]);
    s.ok(s.has((el) => el.attrs['data-k'] === 'help-row-' + k && /\bat\b/.test(String(el.attrs.class || ''))), 'its row is marked');
    s.c.closeAllSheets(); s.render();
  }
  if (CFG.firstBtn) {
    goPage(PAGES[0]);
    hover(atKey(CFG.firstBtn)); s.advance(T.show);
    s.eq('a word of the first page shows Help for it', card() && card().moreLabel, 'Help for ' + H.pageOf(PAGES[0]).title);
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
  s.ok(rang > (USAGE ? 10 : 20), rang + ' rang, ' + said + ' said where');
  s.eq('a ring goes after 3.6 s', s.c.state.help_ring, null);
  /* from another page: Show me goes there first (a capability on another page, from the first) */
  const CAP = XS ? [/Group gates in workstreams/, 'gates', 'gates.addWs'] : PLAN ? [/Move planned dates by dragging/, 'gantt', 'pgt.bar']
    : ORDERS ? [/Change a line’s cells in place/, 'ship', 'orders.spCellEdit'] : null;
  if (CAP) {
    goPage(PAGES[0]);
    s.click('key:help.open'); s.click('key:help.sec.caps');
    const cap = s.find((el) => el.attrs['data-help'] === 'help.showMe' && (function up(p) { return !!p && (CAP[0].test(textOf(p)) && /help-cap/.test(String(p.attrs.class || '')) || up(p.parent)); })(el.parent));
    s.fire(cap, 'onClick');
    wait(T.tick);
    s.eq('it went to ' + CAP[1] + ' and rang ' + CAP[2], [pageNow(), s.c.state.help_ring && s.c.state.help_ring.key], [CAP[1], CAP[2]]);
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
      s.click(s.has('key:gates.recommit') ? 'key:gates.recommit' : 'key:gates.cuRecommit'); tick();   // the banner's, with a plan active (December 21)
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
  /* Record a shipment: Ordered and shipped in Orders (PO-1041 has 20 m² left), the Orders tab of its objective in Execution */
  ship: () => {
    if (ORDERS) {
      s.click('key:orders.nav.table'); tick();
      s.eq('ship: Ordered and shipped', stepsDone()[0], true);
      s.click('key:orders.rowMenu@ord-1041');
      s.click('key:orders.act.ship'); tick();
      s.eq('ship: the shipment sheet', [sheetKind(), stepsDone()[1]], ['ord.ship', true]);
      s.click('key:ord.recordShipment');
      return;
    }
    s.click('key:exec.side.division');
    s.click('key:exec.side.div=~Fuel Cell');
    s.click('key:exec.side.objective@OBJ-FC-2026Q4-01');
    s.click('key:exec.tab.orders'); tick();
    s.click('key:ord.open@ord-1041'); tick();
    s.eq('ship: the order', [sheetKind(), stepsDone().slice(0, 2)], ['ord.order', [true, true]]);
    s.click('key:ord.stepAct=~Record shipment'); tick();
    s.eq('ship: the shipment sheet', [sheetKind(), stepsDone()[2]], ['ord.ship', true]);
    s.click('key:ord.recordShipment');
  },
  /* Orders */
  'orders-late': () => {
    s.click('key:orders.nav.overview'); tick();
    s.click('key:orders.ovOpen');
  },
  'orders-add': () => {
    s.click('key:orders.add'); tick();
    s.eq('add: the Add order sheet, who takes and delivers it already picked', [sheetKind(), stepsDone()[0]], ['ord.add', true]);
    ordersAddForm();
  },
  'orders-addtype': () => {
    s.click('key:orders.nav.type@stack');
    s.click('key:orders.typeAdd'); tick();
    s.eq('addtype: the Add order sheet', [sheetKind(), stepsDone()[0]], ['ord.add', true]);
    ordersAddForm();
  },
  'orders-cell': () => {
    s.click('key:orders.nav.ship'); tick();
    s.eq('cell: Ship Out Samples', stepsDone()[0], true);
    s.click('key:orders.spCellEdit');
    s.type('Customer: PO-1041, line 1', 'Tamarack Energy Inc.');
    s.key('Customer: PO-1041, line 1', 'Enter');
  },
  /* Planning (the default person is Corey, the CTO, who may change the plan) */
  'plan-tentative': () => {
    s.click('key:plan.tab.overview'); tick();
    s.click('key:pov.commit@OBJ-EL-2026Q4-02'); tick();
    s.eq('tentative: the commit sheet', [sheetKind(), stepsDone().slice(0, 2)], ['ptg.commit', [true, true]]);
    s.type('~What decided it', 'Selection notice received.');
    s.click('key:ptg.commitOk');
  },
  'plan-addobj': () => {
    s.click('key:plan.tab.structure'); tick();
    s.click('key:pst.menu@INIT-EL-02');
    s.click('key:pst.miAddObj'); tick();
    s.eq('addobj: the editor', [sheetKind(), stepsDone()[1]], ['ped.edit', true]);
    s.type('Statement', 'Halve the stack bill of materials');
    s.click('key:ped.save');
  },
  'plan-lineage': () => {
    s.click('key:plan.tab.structure'); tick();
    s.click('key:pst.lineage@OBJ-EL-2026Q4-01');
  },
  'plan-move': () => {
    s.click('key:plan.tab.gantt'); tick();
    s.click('key:pgt.bar@OBJ-EL-2026Q4-02'); tick();
    s.eq('move: its details, with Week later', stepsDone().slice(0, 2), [true, true]);
    s.click('key:pgt.popLater');
  },
  'plan-quarter': () => {
    s.click('key:plan.tab.gantt'); tick();
    s.click('key:pgt.timeframe'); tick();
    s.eq('quarter: the quarters to pick', stepsDone().slice(0, 2), [true, true]);
    s.click('key:pgt.tfQuarter@2027Q1');
  },
  'plan-addms': () => {
    s.click('key:plan.tab.milestones'); tick();
    s.click('key:pms.add'); tick();
    s.eq('addms: the editor', [sheetKind(), stepsDone()[1]], ['ped.edit', true]);
    s.type('Name', 'Stack bill of materials review');
    s.type('Planned date', '2027-01-15');
    s.click('key:ped.save');
  },
  'plan-report': () => {
    s.click('key:plan.tab.milestones'); tick();
    s.click('key:pms.report@MS-EL-01-01');
  },
  /* Product spec */
  'spec-add': () => {
    s.click('key:sspec.add'); tick();
    s.eq('spec: the specification sheet', [sheetKind(), stepsDone()[0]], ['sspec.spec', true]);
    s.type('Specification', 'Stack efficiency above 70% at rated load');
    s.click('key:sspec.save');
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
  },
  /* Add an experiment with key reads and possible results (December 9): the writer, step by step, after a result
     not decided yet; it's added, linked, in one change at the end */
  'exp-add': () => {
    const W = () => s.vals.etb.wr;
    s.click('key:exec.tab.exp'); tick();
    s.eq('exp-add: the Experiments tab', stepsDone(), [true, false, false, false]);
    s.click('key:etb.add'); tick();
    s.eq('exp-add: the writer opens at the result it follows', [sheetKind(), W().s0, stepsDone()], ['etb.write', true, [true, true, false, false]]);
    s.click('key:etb.wPick'); s.click('key:etb.wNext'); tick();
    s.type('Name', 'Ionomer ratio screen');
    s.type('~Hypothesis', 'An ionomer-to-carbon ratio of 0.9 holds cell voltage at 2 A/cm² with less loading.');
    s.click('key:etb.wNext'); tick();
    s.eq('exp-add: named, measuring next', [W().s2, stepsDone()[2]], [true, false]);
    s.click('key:etb.wAddRead');
    s.type('~Key read 1, its name', 'Cell voltage at 2 A/cm²'); s.type('Unit', 'V');
    s.type('Pass when', '<='); s.type('Pass value', '1.85');
    s.click('key:etb.wNext'); tick();
    s.eq('exp-add: what you could see', [W().s3, W().rows.length, stepsDone()], [true, 2, [true, true, true, false]]);
    s.type(/^Result name/, 'Holds 1.85 V', { nth: 0 }); s.type(/^Result name/, 'Above 1.85 V', { nth: 1 });
    s.click('key:etb.wNext'); tick();
    s.click('It ends', { within: 'wn-' + s.c.sheet().d.w.rows[0].id });
    s.eq('exp-add: what happens next, not saved yet', [W().s4, stepsDone()[3]], [true, false]);
    s.click('key:etb.wNext'); tick();
    s.eq('exp-add: created, linked, the writer closed', [sheetKind(), s.see('Ionomer ratio screen'), stepsDone().every(Boolean)], ['', true, true]);
  }
};
/* closing a quarter (December 22): what the sample's day, mid-quarter, has nothing for; its flows start in January */
const january = () => { s.c.D.today = Math.round(Date.parse('2027-01-05T00:00:00Z') / 86400000) - 18262; s.c.D.version++; if (APP !== 'plan') s.c.setState({ fQuarter: '2027Q1', sh_qAuto: true, objId: '' }); s.c.bump(); s.render(); };
const closeQuarter = (id) => {
  if (APP === 'plan') { s.click('key:plan.tab.overview'); tick(); s.click('key:qc.panelClose'); } else s.click('key:exec.closeQuarter');
  tick(); s.eq(id + ': the sheet, and its step ticked', [sheetKind(), stepsDone()[APP === 'plan' ? 1 : 0], stepsDone().slice(-1)[0]], ['qc.close', true, false]);
  s.click('key:qc.outcome=Achieved'); tick(); s.eq(id + ': an outcome picked, not saved yet', stepsDone().slice(-1)[0], false);
  s.click('key:qc.save');
};
FLOWS['close-quarter'] = () => closeQuarter('close-quarter');
FLOWS['plan-close-quarter'] = () => closeQuarter('plan-close-quarter');
/* a backup (December 22): five nights ago the plan still had an initiative deleted since */
FLOWS['plan-restore'] = () => {
  s.click('key:plan.settings'); tick(); s.eq('restore: Settings', stepsDone(), [true, false, false, false]);
  s.click('key:bak.open'); tick(); s.eq('restore: the list', [sheetKind(), stepsDone()], ['bak.list', [true, true, false, false]]);
  s.click('key:bak.openCopy', { within: 'bak-' + s.ns.F.iso(s.c.today() - 5) }); tick(); s.eq('restore: one of them', [sheetKind(), stepsDone()], ['bak.copy', [true, true, true, false]]);
  const e = s.find((x) => x.tag === 'input' && x.on.onChange, { within: 'bakd-portfolio' }); s.fire(e, 'onChange', { target: { checked: true } }); tick();
  s.eq('restore: what comes back, by name; ticking alone doesn’t end it', [s.see('Initiative “Second-source ionomer”'), stepsDone()[3]], [true, false]);
  s.check((x) => x.tag === 'input' && x.parent && / bak-sure /.test(' ' + (x.parent.attrs.class || '') + ' '), true); s.click('key:bak.restore');
};
/* who changed what (December 22): the sample's own two weeks */
FLOWS.undo = () => {
  s.click('key:act.open'); tick(); s.eq('undo: its history', [sheetKind(), stepsDone()], ['act.list', [true, false, false]]);
  s.click('key:act.back', { nth: 0 }); tick(); s.eq('undo: asked first, nothing saved yet', stepsDone(), [true, true, false]);
  s.click('key:act.backGo');
};
FLOWS['plan-activity'] = () => {
  s.click('key:plan.tab.activity'); tick(); s.eq('activity: the tab', stepsDone(), [true, false]);
  s.type('Search the changes', 'planned date'); tick();
  s.click('key:plan.tab.milestones'); tick(); s.eq('activity: nothing opened yet', stepsDone(), [true, false]);
  s.click('Pilot line ready for customer audit', { nth: 0 }); tick(); s.eq('activity: its editor', sheetKind(), 'ped.edit');
  s.click('key:act.open');
};
/* KPIs that follow the Analysis Portal (December 23), on the made-up cells the sample doesn't have */
const CELLS = require('./portal_cells'), cells = (o) => () => { CELLS.carry(s.c.D, o); s.c.D.version++; s.c.setState({ divId: 'DIV-FC', objId: CELLS.OBJ, tab: 'overview', fQuarter: '', fProduct: '', fOwner: '' }); s.render(); };
FLOWS.follow = () => {
  s.click('key:exec.tab.krs'); tick(); s.eq('follow: the tab', stepsDone(), [true, false, false, false]);
  s.click('key:port.start'); tick(); s.eq('follow: the sheet, with whose samples and how they were built on it', [sheetKind(), stepsDone()], ['port.rule', [true, true, true, false]]);
  s.click('key:port.save');
};
FLOWS.samples = () => {
  s.click('key:exec.tab.samples'); tick(); s.eq('samples: the tab', stepsDone(), [true, false, false]);
  s.click('key:port.menu', { nth: 1 }); tick(); s.eq('samples: its menu', stepsDone(), [true, true, false]);
  s.click('key:port.leave'); tick(); s.eq('samples: asked why, nothing saved yet', stepsDone()[2], false);
  s.type('Why', 'The gasket leaked'); s.click('Leave it out', { within: '~Leave out ' });
};
/* scores over time (December 23) */
FLOWS.trend = () => { s.click('key:trend.open'); };
FLOWS['plan-moved'] = () => {
  s.click('key:plan.tab.overview'); tick(); s.eq('moved: the tab', stepsDone(), [true, false, false]);
  s.click('key:trend.since=4 weeks ago'); s.click('key:trend.since=Last week'); tick(); s.eq('moved: choosing how far back ends nothing', stepsDone(), [true, false, false]);
  s.click('key:trend.row', { nth: 1 }); tick(); s.eq('moved: an objective’s details', [sheetKind(), stepsDone()], ['pov.detail', [true, true, false]]);
  s.click('key:trend.open');
};
/* what a guide needs before it starts: a tentative goal to commit (the sample has none), and a quarter that is over */
const PREP = {
  follow: cells({ follow: false }),
  samples: cells({}),
  'close-quarter': january,
  'plan-close-quarter': january,
  'plan-tentative': () => {
    s.click('key:plan.tab.structure');
    s.click('key:pst.menu@OBJ-EL-2026Q4-02');
    s.click('key:pst.miMakeTent');
    s.type('~What decides it', 'DOE selection notice');
    s.type('~Why it’s no longer committed', 'Capex moved to the January board.');
    s.click('key:ptg.markOk');
    s.eq('a tentative goal to commit', s.has('key:pov.commit@OBJ-EL-2026Q4-02') || (s.click('key:plan.tab.overview'), s.has('key:pov.commit@OBJ-EL-2026Q4-02')), true);
  }
};
/* the Add order sheet: a customer, their PO and a line (who takes and delivers it come picked) */
function ordersAddForm() {
  s.type('Customer', 'Bluefin Hydrogen', { within: 'Editor' });
  s.type('~Customer’s PO number', 'BH-2207', { within: 'Editor' });
  s.type('Line 1 product', 'PRD-EL-1', { within: 'Editor' });
  s.type('Line 1 quantity', '2', { within: 'Editor' });
  s.type('Line 1 unit price', '93,000', { within: 'Editor' });
  s.type('~Desired ship date', '2026-12-18', { within: 'Editor' });
  s.click('key:ord.addSave');
}
H.guidesFor().forEach((g) => {
  s.step('the guide “' + g.title + '” end to end, by real clicks', () => {
    fresh();
    if (PREP[g.id]) PREP[g.id]();
    startGuide(g.id);
    if (!FLOWS[g.id]) { s.ok(false, 'no flow for ' + g.id); return; }
    FLOWS[g.id]();
    finished(g.id);
    s.clean('guide ' + g.id);
  });
});

if (!USAGE) s.step('a guide survives a reload for a day; its Show me rings the step’s button; a locked plan’s step says so', () => {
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
  if (PLAN) {
    /* a locked objective's bar doesn't drag: Move planned dates' steps point at Edit objective instead */
    const was = s.ns.PLK.lockedObj, wasState = s.ns.PLK.state;
    const LOCKED = 'OBJ-EL-2026Q4-02';
    s.ns.PLK.lockedObj = (C, id) => id === LOCKED || was(C, id);
    s.ns.PLK.state = (C, o, td) => (o && o.id === LOCKED ? Object.assign({}, wasState(C, o, td), { locked: true }) : wasState(C, o, td));
    s.click('key:help.open'); s.click('key:help.sec.guides');
    s.click('key:help.guideStart', { within: 'help-g-plan-move' });
    s.click('key:plan.tab.gantt'); tick();
    s.click('key:pgt.bar@OBJ-EL-2026Q4-02'); tick();
    const st = guide().steps[1];
    s.eq('the locked bar has no Week earlier or later', s.has('key:pgt.popLater'), false);
    s.eq('the locked step says where the change goes', [st.text, guide().canShow], [H.guideOf('plan-move').steps[1].lock.say, true]);
    s.click('key:help.guideShow'); wait(T.tick);
    s.eq('and Show me rings Edit objective', s.c.state.help_ring && s.c.state.help_ring.key, 'pgt.popEdit');
    s.ns.PLK.lockedObj = was; s.ns.PLK.state = wasState;
    s.click('key:help.guideStop');
  }
  if (XS && s.ns.PLK) {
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
  /* the list starts at the newest note, a quiet one (a fix) included; the banner names the newest that isn't quiet */
  s.eq('See what’s new opens What’s new', [sheetKind(), helpVM().isNews, helpVM().news.items[0].title, helpVM().news.items.some((x) => x.title === top.title)], ['help.main', true, H.allNotes()[0].title, true]);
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
if (USAGE) s.step('the Usage page lists no capabilities, and has no guides or practice copy', () => {
  fresh();
  s.eq('none', [H.capsFor().length, H.guidesFor().length, H.exercisesFor().length, H.practiceHref('usage')], [0, 0, 0, '']);
  s.click('key:help.open');
  s.eq('Help has This page and What’s new only', helpVM().nav.map((x) => x.label), ['This page', 'What’s new']);
  s.clean('usage help');
});
if (!USAGE) s.step('Capabilities: how many things the app can do, and how many this person can', () => {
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
  const narrow = H.capsFor().some((g) => g.items.some((it) => H.narrow(it.who)));
  if (narrow) s.ok(ic[1] < cto[1], 'someone who isn’t a lead or an owner can do less: ' + ic[1] + ' of ' + ic[0]);
  else s.eq('everything here is anyone’s who is signed in', ic[1], cto[1]);
  s.c.setViewer(''); s.render();
  s.click('key:help.open'); s.click('key:help.sec.caps');
  s.ok(/Sign in to the Hub/.test(helpVM().caps.lead), 'signed out: sign in to see what you can do');
  s.clean('caps');
});

/* ===================================================================== 9. search answers and Do it now */
if (XS) s.step('search: Help’s answers and Do it now, which presses the real button', () => {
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

/* Planning, Orders, Product spec and the Usage page answer from Help's own search (no top-bar search answers there) */
const ASK = PLAN ? ['milestone report', 'Open a milestone report'] : ORDERS ? ['record a shipment', 'Record a shipment'] : SPEC ? ['add a specification', 'Add a specification to a model'] : USAGE ? ['people', ''] : null;
if (ASK) s.step('Help’s search: what’s asked finds its guide and its buttons', () => {
  fresh();
  s.click('key:help.open');
  s.type('~Search help', ASK[0]);
  const vm = helpVM();
  s.eq('a search', vm.isSearch, true);
  if (ASK[1]) s.ok(vm.found.guides.some((g) => g.title === ASK[1]), 'its guide is an answer: ' + vm.found.guides.map((g) => g.title).join(', '));
  s.ok(vm.found.words.length > 0, 'and buttons: ' + vm.found.words.map((w) => w.label).join(', '));
  s.c.closeAllSheets(); s.render();
  s.clean('help search');
});

/* ===================================================================== 10. read-only and direct-link views */
s.step('read-only: disabled buttons say why; Do it now offers nothing; Help still opens', () => {
  fresh();
  s.c.setState({ ro: true }); s.render();
  if (XS) {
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
if (XS) s.step('a direct-link view: no ?, no banner; cards still show', () => {
  fresh({ seen: false });
  s.c.setState({ view: 'gates' }); s.render();
  s.eq('no ? and no banner', [s.vals.help.top, s.vals.help.banner], [null, null]);
  s.eq('nothing keyed help.open', s.has('key:help.open'), false);
  const b = s.find((el) => el.attrs['data-help'] && el.attrs['data-help'] !== 'none' && el.on.onClick);
  hover(b); s.advance(T.show);
  s.ok(!!card(), 'a card on ' + b.attrs['data-help']);
  s.clean('view');
});
if (APP === 'plan') s.step('present mode: no ?, no banner (nothing to act on but Exit present mode); cards still show', () => {
  fresh({ seen: false });
  s.eq('a first visit: the banner', !!s.vals.help.banner, true);
  s.c.setState({ present: true, ro: true }); s.render();
  s.eq('no ? and no banner', [s.vals.help.top, s.vals.help.banner], [null, null]);
  s.eq('nothing keyed help.open, help.news or help.newsDismiss', ['help.open', 'help.news', 'help.newsDismiss'].filter((k) => s.has('key:' + k)), []);
  const b = s.find('key:plan.exitPresent');
  hover(b); s.advance(T.show);
  s.eq('a card on Exit present mode', card() && card().label, H.word('plan.exitPresent').label);
  s.c.setState({ present: false, ro: false }); s.render();
  s.eq('out of present mode: ? and the banner again', [!!s.vals.help.top, !!s.vals.help.banner], [true, true]);
  s.clean('present');
});

done();

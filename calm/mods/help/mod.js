/* ============================================================================
   mods/help: hover help, the Help sheet, guides and capabilities (December 8, 2026; claude/help-rollout-plan.md,
   the canvas "R&D suite: help, tooltips and tutorials", boards T3, T3 turning it off, H1, H2, W2, C1, C2 and F).
   In every app's manifest; the engine is kit/help.js (HELP), and the words are each folder's help.js.

     the card (T3)          rest the pointer on a button or link: after 0.48 s its name (New for 21 days after a note
                            shows it), what it does, who can (when narrower than anyone signed in), why it's off and
                            its note; 0.09 s from one card to the next, gone 0.18 s after the pointer leaves; by
                            keyboard focus after 0.35 s; Escape closes it. 336 px wide, below the button or above it,
                            beside a menu, inside the window, above sheets. Footer: Help for <page>, Stop describing
                            buttons (then Descriptions off, with Undo).
     descriptions off (R-1) icon-only buttons still show their name after 0.7 s; the rest nothing
     ? and Help (H1)        beside Settings, a dot while a note is unseen; the sheet help.main: This page, Guides,
                            What's new, Capabilities, and search over them all
     search (H2, R-3)       two groups in the Execution shell's search: Help, and Do it now (the real button)
     guides (W2)            the guide card, docked bottom right (left while a sheet is open), ringing each step's
                            button and ticking each step as it happens; kept in this browser for a day
     What's new (C2)        the banner once per update, the dot, the notes; seen notes kept by note in this browser
     the switch             Settings › Appearance › Describe buttons on hover (rd_help_cards, like rd_theme)
     practice copies (W3)   patch 2: a build with the practice flag (PRACTICE) shows the practice banner (Start over,
                            Open the real <app>, Practice as…, R-2) and the exercise card, docked as a guide is; each
                            exercise ticks itself by its rule. The live Help › Guides links them (Practice this).
                            Their storage is the runtime's, prefixed calm-practice: (standalone.py --practice).
     the item card          (December 9; claude/item-hover-cards.md, the canvas "R&D suite: hover cards for items",
                            H-1 to H-8) rest the pointer on an item, where its site has data-item="kind:id": after
                            the same 0.48 s, a card says what a click does there (its key's act words; drag words
                            beside), the kind of item, then a summary of it (kit/items.js: its kind's builder).
                            data-item-first="1": the first line only (an item drawn as its summary, a heading).
                            data-item-at="key": the words' key on a site with no data-help (a tile's body).
                            data-item-act="Click to …": the first line where the site knows it best (the
                            Overview's rows: which tab a click opens). data-item-kind="Project": the kind's
                            name where the site knows it better (a heading drawn as its first line only).
                            data-item-drag="false": no drag words where this item can't be dragged (a
                            viewer's Gantt bar).
                            Not inside a sheet, a dialog or a menu, nor while a menu is open, a drag, or a touch.
                            Beside the sidebar (data-item-side on it); under the pointer on a wide item. Footer: Stop
                            showing summaries (then Summaries off, with Undo); its own switch, Settings › Appearance
                            › Show a summary when resting on an item (rd_item_cards). With it off, an item that is a
                            button shows its help card.
   Root handlers sit on each shell's .cw element (no window listener). Timers run only while a card, a ring or a
   guide shows. Help writes nothing but browser storage: no document, no /prefs, no broker.
   ========================================================================== */
const HP_T = { show: 480, quick: 90, hide: 180, key: 350, name: 700, ring: 3600, tick: 400 };
const HP_W = 336;
const HP_WIDE = 360;   /* an item wider than this (a Gantt bar, a table row): its card goes under the pointer */
/* the tabs and views an app reports (APP_USAGE_TAB), and the key of the control that goes there */
const HP_GO = {
  exec: { overview: 'exec.tab.overview', krs: 'exec.tab.krs', samples: 'exec.tab.samples', gates: 'exec.tab.gates', kanban: 'exec.tab.kanban', orders: 'exec.tab.orders', risks: 'exec.tab.risks', exp: 'exec.tab.exp' },
  sales: { overview: 'exec.tab.overview', krs: 'exec.tab.krs', gates: 'exec.tab.gates', kanban: 'exec.tab.kanban', orders: 'exec.tab.orders', risks: 'exec.tab.risks' },
  mine: { owned: 'mine.view.owned', team: 'mine.view.team' },
  plan: { overview: 'plan.tab.overview', structure: 'plan.tab.structure', gantt: 'plan.tab.gantt', milestones: 'plan.tab.milestones', activity: 'plan.tab.activity' },
  orders: { overview: 'orders.nav.overview', table: 'orders.nav.table', ship: 'orders.nav.ship', membrane: 'orders.nav.type@membrane', ccm: 'orders.nav.type@ccm',
    uccm: 'orders.nav.type@uccm', mea: 'orders.nav.type@mea', stack: 'orders.nav.type@stack', system: 'orders.nav.type@system', none: 'orders.nav.type@none' },
  usage: { overview: 'usage.nav.overview', people: 'usage.nav.people', apps: 'usage.nav.apps', settings: 'usage.nav.settings' }
};
/* a practice copy (help's patch 2): built with the practice flag */
function hpPractice() { return typeof PRACTICE !== 'undefined' && !!PRACTICE; }
/* a live page (help's practice links go beside it) */
function hpLive() { return typeof LIVE !== 'undefined' && !!LIVE; }
/* 'key@id' -> [key, id] */
function hpAt(t) { const s = String(t || ''), i = s.indexOf('@'); return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : [s, '']; }
const HP_SECS = [['page', 'This page'], ['guides', 'Guides'], ['news', 'What’s new'], ['caps', 'Capabilities']];
const HP_SEC_HKEYS = { page: 'help.sec.page', guides: 'help.sec.guides', news: 'help.sec.news', caps: 'help.sec.caps' };
const HP_APP_NAME = { planning: 'Planning', execution: 'Execution', sales: 'Sales', 'my projects': 'My Projects', orders: 'Orders', 'product spec': 'Product spec', usage: 'Usage', all: 'Every app' };
/* closing Help (and nothing under it) */
function hpNoHelp(S) { return (S.sheets || []).filter((s) => s.kind !== 'help.main'); }

const HP = {
  /* ------------------------------------------------------------------ where things are */
  st: null,
  /* the page's own storage: on a practice copy the runtime prefixes every key with calm-practice: (standalone.py) */
  store() { return HP.st || (HP.st = HELP.store('')); },
  app() { return typeof APP !== 'undefined' ? APP : ''; },
  appTitle() { return HELP.APP_TITLE[HP.app()] || 'this app'; },
  /* the page the app is on: the tab it reports to the Usage page */
  page(C) {
    try {
      if (typeof APP_HELP_PAGE === 'function') return String(APP_HELP_PAGE(C));   /* the Usage page, which counts no tab */
      return typeof APP_USAGE_TAB === 'function' ? String(APP_USAGE_TAB(C)) : '';
    } catch (e) { return ''; }
  },
  pageTitle(id) { const p = HELP.pageOf(id); return p ? p.title : ''; },
  /* the help-on app's page a word is listed on: the one you're on when it's there, else its first in this app */
  pageFor(C, w) {
    const ids = HELP.pageIds();
    const here = HP.page(C);
    const ps = HELP.pagesOf(w).filter((p) => ids.indexOf(p) >= 0);
    return ps.indexOf(here) >= 0 ? here : ps[0] || '';
  },
  /* a direct-link view of one objective (Execution's and Sales' ?view=; My Projects' ctx.view is its own page choice),
     or Planning's present mode (the plan on a screen, nothing to act on but Exit present mode): no ?, no banner */
  view(C) { const a = HP.app(); return ((a === 'exec' || a === 'sales') && !!(C.ctx && C.ctx.view)) || (a === 'plan' && !!C.state.present); },
  root(C) {
    if (C._helpRoot && C._helpRoot.isConnected !== false) return C._helpRoot;
    try { return (typeof document !== 'undefined' && document.querySelector('.cw')) || null; } catch (e) { return null; }
  },
  esc(s) { return String(s).replace(/["\\]/g, '\\$&'); },
  /* the first control with this key (and item) that can be used: enabled and showing; else the first */
  find(C, key, id) {
    const root = HP.root(C);
    if (!root || !key) return null;
    try {
      if (key[0] === '@') return root.querySelector('[data-k="' + HP.esc(key.slice(1)) + '"]');
      const all = root.querySelectorAll('[data-help="' + HP.esc(key) + '"]' + (id ? '[data-hid="' + HP.esc(id) + '"]' : ''));
      /* one on screen before one in a small screen's sidebar while that is away (Settings is in both) */
      const live = Array.from(all).filter((x) => !x.disabled && x.getClientRects().length);
      return live.find((x) => !HP.away(x)) || live[0] || all[0] || null;
    } catch (e) { return null; }
  },
  /* is it in a small screen's sidebar that is closed (December 22)? */
  away(el) { try { return getComputedStyle(el).visibility === 'hidden' && !!el.closest('.side'); } catch (e) { return false; } },
  shows(el) { try { return !!el && el.getClientRects().length > 0; } catch (e) { return false; } },
  rect(el) {
    if (!el || !el.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440, vh = typeof window !== 'undefined' ? window.innerHeight || 1000 : 1000;
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: vw, vh: vh };
  },
  same(a, b) { if (!a || !b) return a === b; return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.vw === b.vw && a.vh === b.vh; },
  box(r, pad) { return 'top:' + (r.y - pad) + 'px;left:' + (r.x - pad) + 'px;width:' + (r.w + 2 * pad) + 'px;height:' + (r.h + 2 * pad) + 'px'; },
  scrollTo(el) { try { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) { /* an old browser */ } },
  /* the name a button shows when descriptions are off: only an icon-only one has one */
  iconName(el) {
    try {
      if ((el.textContent || '').replace(/\s+/g, ' ').trim()) return '';
      return el.getAttribute('aria-label') || ((HELP.word(el.getAttribute('data-help')) || {}).label || '');
    } catch (e) { return ''; }
  },
  /* the card's facts about the control under the pointer, the menu it sits in */
  tipOf(el, key, r, name) {
    let m = null;
    try { const menu = el.closest('.menu, [role="menu"]'); m = menu && menu !== el ? HP.rect(menu) : null; } catch (e) { m = null; }
    return { key: key, r: r, m: m, off: !!el.disabled, note: el.getAttribute('data-note') || '', why: el.getAttribute('data-off') || '', name: name || '' };
  },
  keyOf(el) {
    if (!el) return '';
    const k = el.getAttribute('data-help') || '';
    if (k === 'none') return '';
    try { if (el.classList && el.classList.contains('dlg-scrim')) return ''; } catch (e) { /* ignore */ }
    return k;
  },

  /* ------------------------------------------------------------------ the card */
  clearShow(C) { if (C._helpShow) { clearTimeout(C._helpShow); C._helpShow = null; } },
  /* a wait, less the time the page takes to draw the change (kit/core.js drawMs; 40 ms at most), so the card is on
     the page when the wait ends: 0.48 s after the pointer rests, not 0.48 s and a page's drawing */
  wait(C, ms) { const d = typeof C.drawMs === 'function' ? Math.min(40, Math.max(0, C.drawMs() || 0)) : 0; return Math.max(0, ms - d); },
  clearHide(C) { if (C._helpHide) { clearTimeout(C._helpHide); C._helpHide = null; } },
  close(C) { C._helpKey = ''; HP.clearShow(C); HP.clearHide(C); if (C.state.help_tip || C.state.help_offNote) C.setState({ help_tip: null, help_offNote: false }); },
  move(C, e) {
    if (!e || !e.target || !e.target.closest) return;
    if (e.currentTarget && e.currentTarget.nodeType === 1) C._helpRoot = e.currentTarget;
    const S = C.state;
    const inCard = e.target.closest('.help-card, .itc');
    if (inCard) { HP.clearHide(C); C._helpOver = true; return; }
    C._helpOver = false;
    if (S.help_offNote) {
      if (!C._helpHide) C._helpHide = C.later(() => { C._helpHide = null; if (!C._helpOver && C.state.help_offNote) C.setState({ help_tip: null, help_offNote: false }); }, HP.wait(C, HP_T.hide));
      return;
    }
    /* a touch shows no card (a tap is a click); a drag (a tile being moved) shows no item card */
    if (e.pointerType === 'touch') return;
    const t = e.target.closest('[data-help],[data-item]');
    let site = HP.siteOf(C, t);
    if (site && site.item && e.buttons) site = null;
    const key = site ? site.key : '';
    if (key && key === C._helpKey) return;
    C._helpKey = key;
    HP.clearShow(C);
    if (!key) {
      if (S.help_tip && !C._helpHide) C._helpHide = C.later(() => { C._helpHide = null; if (!C._helpKey && !C._helpOver && C.state.help_tip) C.setState({ help_tip: null }); }, HP.wait(C, HP_T.hide));
      return;
    }
    HP.clearHide(C);
    if (site.item) {
      const px = e.clientX;
      C._helpShow = C.later(() => {
        C._helpShow = null;
        if (C._helpKey !== key) return;
        const r = HP.rect(t);
        if (r) C.setState({ help_tip: HP.itemTip(t, site, r, px, false) });
      }, HP.wait(C, S.help_tip ? HP_T.quick : HP_T.show));
      return;
    }
    const off = S.help_cards === false;
    const name = off ? HP.iconName(t) : '';
    if (off && !name) { if (S.help_tip) C.setState({ help_tip: null }); return; }
    const wait = HP.wait(C, off ? HP_T.name : S.help_tip ? HP_T.quick : HP_T.show);
    C._helpShow = C.later(() => {
      C._helpShow = null;
      if (C._helpKey !== key) return;
      const r = HP.rect(t);
      if (r) C.setState({ help_tip: HP.tipOf(t, key, r, name) });
    }, wait);
  },
  leave(C) { C._helpOver = false; HP.close(C); },
  down(C, e) {
    if (e && e.target) HP.pressed(C, e.target);
    if (e && e.target && e.target.closest && e.target.closest('.help-card, .itc, .help-guide')) return;
    C._helpKey = '__down';
    HP.clearShow(C);
    if (C.state.help_tip && !C.state.help_offNote) C.setState({ help_tip: null });
  },
  focus(C, e) {
    if (!e || !e.target || !e.target.closest) return;
    const t = e.target.closest('[data-help],[data-item]');
    let kb = false;
    try { kb = !!(t && t.matches && t.matches(':focus-visible')); } catch (x) { kb = false; }
    if (!t || !kb || t.closest('.help-card, .itc, .help-guide')) return;
    const site = HP.siteOf(C, t);
    if (!site || (!site.item && C.state.help_cards === false)) return;
    const key = site.key;
    C._helpKey = key;
    HP.clearShow(C);
    C._helpShow = C.later(() => {
      C._helpShow = null;
      if (C._helpKey !== key) return;
      const r = HP.rect(t);
      if (r) C.setState({ help_tip: site.item ? HP.itemTip(t, site, r, null, true) : HP.tipOf(t, key, r, '') });
    }, HP.wait(C, HP_T.key));
  },
  blur(C, e) {
    const t = e && e.target && e.target.closest ? e.target.closest('[data-help],[data-item]') : null;
    const site = t ? HP.siteOf(C, t) : null;
    if (site && C.state.help_tip && C.state.help_tip.key === site.key && C._helpKey === site.key) HP.close(C);
  },
  key(C, e) {
    if (e && (e.key === 'Enter' || e.key === ' ') && e.target) HP.pressed(C, e.target);
    if (e && e.key === 'Escape' && (C.state.help_tip || C._helpShow)) HP.close(C);
  },
  /* the control pressed last, by pointer or by Enter or Space (help's patch 2): a practice exercise whose change saves
     in place, with no sheet to name, ticks on a change saved after pressing its button. A press on nothing keyed (the
     editor's own field) leaves it as it was */
  pressed(C, t) {
    const b = t && t.closest ? t.closest('[data-help]') : null;
    const k = HP.keyOf(b);
    if (k && !b.closest('.help-card, .help-guide, .help-pbanner')) C._helpPress = { key: k, id: b.getAttribute('data-hid') || '' };
  },
  /* Stop describing buttons, and Undo (both kept in this browser, as the theme is) */
  setCards(C, on, note) {
    HELP.setCards(HP.store(), on);
    C.setState({ help_cards: on, help_offNote: !!note });
  },
  cardVM(C) {
    const S = C.state, tip = S.help_tip;
    if (!tip || !tip.r || S.help_offNote === 'items' || tip.item) return null;
    const blank = { full: false, isName: false, offNote: false, label: '', does: '', isNew: false, newText: '', hasOff: false, off: '', hasWho: false, who: '', hasNote: false, note: '', more: null, moreLabel: '', stop: null, undo: null };
    if (S.help_offNote) {
      /* an app without Help yet (Orders and Planning until patch 2) has no switch of its own: it says where one is */
      const does = 'Buttons won’t describe themselves in this browser. Settings › Appearance' + (HELP.on() ? '' : ' in Execution, Sales or My Projects') + ' turns it back on.';
      const h = 22 + 20 + 7 + 19 * Math.max(3, HELP.lines(does, HP_W - 28)) + 38;
      return Object.assign(blank, { offNote: true, cls: 'help-card', label: 'Descriptions off', does: does, undo: () => HP.setCards(C, true, false), style: HELP.style(HELP.place(tip.r, HP_W, h, tip.m)) });
    }
    if (tip.name) {
      const w = Math.min(260, 28 + Math.round(String(tip.name).length * 6.9));
      return Object.assign(blank, { isName: true, cls: 'help-card help-name', label: tip.name, style: HELP.style(HELP.place(tip.r, w, 32, tip.m)) });
    }
    const w = HELP.word(tip.key);
    if (!w) return null;
    const today = C.D.today;
    const narrow = HELP.narrow(w.who);
    const who = narrow ? HELP.whoText(w.who) : '';
    const offText = tip.off ? (tip.why || w.off || '') : '';
    const pg = HP.pageFor(C, w);
    const here = pg && pg === HP.page(C);
    const inner = HP_W - 28;
    const h = 22 + 20 + 7 + 19 * HELP.lines(w.does, inner) + (narrow ? 7 + 18 * HELP.lines(who, inner - 22) : 0) + (offText ? 21 + 18 * HELP.lines(offText, inner - 32) : 0) + (tip.note ? 7 + 18 * HELP.lines(tip.note, inner - 12) : 0) + 38;
    const isNew = HELP.isNew(tip.key, today);
    return Object.assign(blank, {
      full: true, cls: 'help-card', style: HELP.style(HELP.place(tip.r, HP_W, h, tip.m)),
      label: w.label, does: w.does, isNew: isNew, newText: 'New',
      hasWho: narrow, who: who, hasOff: !!offText, off: offText, hasNote: !!tip.note, note: tip.note,
      moreLabel: here ? 'Help for ' + HP.pageTitle(pg) : 'More in Help',
      /* no Help sheet in an app without Help yet: no link to it */
      more: HELP.on() ? () => { const k = tip.key; HP.close(C); HP.open(C, 'page', here ? { at: k } : { q: w.label }); } : null,
      stop: () => HP.setCards(C, false, true)
    });
  },

  /* ------------------------------------------------------------------ the item card (December 9) */
  /* what a pointer or focus on el shows: its item's card ({ key, help, item, first }), else its button's help card
     ({ key, help }), else nothing */
  siteOf(C, el) {
    if (!el || !el.getAttribute) return null;
    const help = HP.keyOf(el);
    const item = el.getAttribute('data-item') || '';
    if (item && C.state.help_items !== false && HP.itemsHere(C, el)) {
      const wk = help || el.getAttribute('data-item-at') || '';
      return { key: 'item ' + item + ' ' + wk, help: wk, item: item, first: el.getAttribute('data-item-first') === '1', act: el.getAttribute('data-item-act') || '', kind: el.getAttribute('data-item-kind') || '', noDrag: el.getAttribute('data-item-drag') === 'false' };
    }
    return help ? { key: help, help: help } : null;
  },
  /* no item card inside a sheet, a dialog or a menu, nor while a menu is open: they sit above the items */
  itemsHere(C, el) {
    if (C.state.menu) return false;
    try { if (el.closest('[role="dialog"], .menu, [role="menu"], .help-card, .itc')) return false; } catch (e) { return false; }
    const p = ITEMS.parse(el.getAttribute('data-item'));
    return !!p && !!ITEMS.kindOf(p.kind);
  },
  /* the facts the card is drawn from: the item, its words' key, its box, the sidebar beside it, the pointer's x */
  itemTip(el, site, r, px, kb) {
    let m = null;
    try { const side = el.closest('[data-item-side]'); m = side ? HP.rect(side) : null; } catch (e) { m = null; }
    return { key: site.key, help: site.help, item: site.item, first: !!site.first, act: site.act || '', kind: site.kind || '', noDrag: !!site.noDrag, r: r, m: m, px: px == null || !isFinite(px) ? null : Math.round(px), kb: !!kb };
  },
  /* the first line (H-2): what a click does there: the builder's own for this item, else the site's (data-item-act),
     else its key's words (act; drag beside it); by keyboard, Enter for Click and no drag */
  firstLine(w, c, kb, label, siteAct, noDrag) {
    let act = String((c && c.act) || siteAct || (w && w.act) || 'Click to open');
    let also = noDrag ? '' : String((c && c.drag != null ? c.drag : w && w.drag) || '');
    if (kb) { if (/^Click\b/.test(act)) act = 'Enter' + act.slice(5); also = ''; }
    return { act: also ? act + ',' : act, also: also, kb: !!kb, kind: (c && c.kindLabel) || label || '' };
  },
  /* below the item or above it; beside the sidebar it sits in; under the pointer on a wide item */
  itemPlace(tip, w, h) {
    if (tip.m) return HELP.style(HELP.place(tip.r, w, h, tip.m));
    const r = tip.r.w > HP_WIDE && tip.px != null ? Object.assign({}, tip.r, { x: tip.px - 1, w: 2 }) : tip.r;
    return HELP.style(HELP.place(r, w, h));
  },
  itemErr(C, item, e) {
    try { console.error('[calm] help: item ' + item, e); } catch (x) { /* no console */ }
    (C._vmErrors || (C._vmErrors = [])).push('help: item ' + item + ': ' + (e && e.message ? e.message : e));
  },
  /* Stop showing summaries, and Undo (kept in this browser, as the help cards' switch is) */
  setItems(C, on, note) {
    HELP.setItems(HP.store(), on);
    C.setState({ help_items: on, help_offNote: note ? 'items' : false });
  },
  itemVM(C) {
    const S = C.state, tip = S.help_tip;
    if (!tip || !tip.r) return null;
    const blank = { one: false, full: false, offNote: false, cls: 'itc', style: '', label: '', does: '', act: '', also: '', hasAlso: false, kb: false, kind: '',
      code: '', hasCode: false, name: '', sub: '', hasSub: false, av: '', hasAv: false, parts: [], stop: null, undo: null };
    if (S.help_offNote === 'items') {
      const does = 'Items won’t show a summary in this browser. Settings › Appearance turns them back on.';
      const h = 22 + 20 + 7 + 19 * Math.max(2, HELP.lines(does, HP_W - 28)) + 38;
      return Object.assign(blank, { offNote: true, label: 'Summaries off', does: does, undo: () => HP.setItems(C, true, false), style: HP.itemPlace(tip, HP_W, h) });
    }
    if (!tip.item || S.help_items === false) return null;
    const p = ITEMS.parse(tip.item);
    const kd = p ? ITEMS.kindOf(p.kind) : null;
    if (!kd) return null;
    let c = null;
    if (!tip.first && typeof kd.build === 'function') {
      try { c = ITEMS.card(C, p.kind, p.id, { page: HP.page(C), key: tip.help, app: HP.app() }); } catch (e) { HP.itemErr(C, tip.item, e); c = null; }
    }
    const first = HP.firstLine(HELP.word(tip.help), c, tip.kb, tip.kind || kd.label, tip.act, tip.noDrag);
    if (!c) {
      /* the first line only: an item drawn as its summary (H-5), a heading, or one gone since */
      const w = Math.min(320, 48 + Math.round((first.act.length + first.also.length + first.kind.length) * 6.7));
      return Object.assign(blank, { one: true, cls: 'itc one', act: first.act, also: first.also, hasAlso: !!first.also, kb: first.kb, kind: first.kind, style: HP.itemPlace(tip, w, 32) });
    }
    const sh = ITEMS.shape(c, first);
    return Object.assign(blank, sh, { full: true, cls: 'itc', style: HP.itemPlace(tip, HP_W, ITEMS.height(sh)), stop: () => HP.setItems(C, false, true) });
  },

  /* ------------------------------------------------------------------ the Help sheet */
  open(C, sec, o) {
    o = o || {};
    if (!HELP.on()) return;
    const patch = { help_sec: sec || 'page', help_q: o.q || '', help_at: o.at || '', help_tip: null, help_offNote: false };
    C.setState(patch);
    if (C.sheet() && C.sheet().kind === 'help.main') return;
    if (C.sheet()) C.pushSheet('help.main', {}, {}); else C.openSheet('help.main', {}, {});
    if (sec === 'news') HP.markSeen(C);
    if (o.at) C.later(() => HP.scrollTo(HP.root(C) && HP.root(C).querySelector('[data-k="help-row-' + HP.esc(o.at) + '"]')), 60);
  },
  /* every note of this app read: the dot and the banner go, in every app that shows them */
  markSeen(C) {
    const ids = HELP.allNotes().map((n) => n.id);
    const seen = HELP.markSeen(HP.store(), ids);
    C.setState({ help_seen: seen, help_bannerGone: true });
  },
  unseen(C) { return HELP.unseen(C.state.help_seen); },
  /* Help's sections: the Usage page has This page and What's new only (no guides, practice copy or capabilities) */
  secs() { return HP.app() === 'usage' ? HP_SECS.filter((x) => x[0] === 'page' || x[0] === 'news') : HP_SECS; },
  /* what a person is, for who can (the Hub's role, ownership of the objective on screen, the OKR rule) */
  person(C) {
    const v = C.viewer();
    const o = C.ctx && C.ctx.obj;
    const me = v ? String(v.email).toLowerCase() : '';
    const owns = !!(v && o && (RD.ownersOf ? RD.ownersOf(o) : []).some((e) => String(e).trim().toLowerCase() === me));
    const u = v ? F.person(v.email) : null;
    /* a lead of the objective's division; with no objective on screen (Orders, Planning, Product spec), a lead of any */
    const leads = !!(u && (o ? (u.leadDivisions || []).indexOf(o.divisionId) >= 0 : (u.leadDivisions || []).length > 0 || String(u.orgRole || '').toLowerCase() === 'lead'));
    const okrOpen = typeof XOKR !== 'undefined' && typeof XOKR.allowed === 'function' ? !!XOKR.allowed(C) : false;
    return { signedIn: !!v, ro: C.isRo(), role: v ? v.orgRole : '', owns: owns, leads: leads, okrOpen: okrOpen, name: v ? v.name : '', roleWord: v ? v.role : '' };
  },
  row(C, key) {
    const w = HELP.word(key) || { label: key, does: '' };
    const today = C.D.today;
    return {
      k: 'help-row-' + key, label: w.label, does: w.does, who: HELP.narrow(w.who) ? HELP.whoText(w.who) : '', hasWho: HELP.narrow(w.who),
      isNew: HELP.isNew(key, today), newText: 'New', cls: 'help-row' + (C.state.help_at === key ? ' at' : ''),
      show: () => HP.show(C, key)
    };
  },
  sheetVM(C) {
    const S = C.state;
    const sec = S.help_sec || 'page', q = S.help_q || '';
    const pageId = HP.page(C);
    const page = HELP.pageOf(pageId) || { title: HP.appTitle(), intro: '', guides: [] };
    const unseen = HP.unseen(C);
    const vm = {
      crumb: HP.appTitle() + ', ' + page.title,
      q: q, onQ: (e) => C.setState({ help_q: e && e.target ? e.target.value : '' }),
      qKey: (e) => { if (e && e.key === 'Escape' && C.state.help_q) { if (e.preventDefault) e.preventDefault(); C.setState({ help_q: '' }); } },
      clearQ: () => C.setState({ help_q: '' }),
      nav: HP.secs().map((x) => ({ label: x[1], on: !q.trim() && sec === x[0] ? 'true' : 'false', dot: x[0] === 'news' && unseen.length > 0, help: HP_SEC_HKEYS[x[0]], pick: () => { C.setState({ help_sec: x[0], help_q: '', help_at: '' }); if (x[0] === 'news') HP.markSeen(C); } })),
      isPage: !q.trim() && sec === 'page', isGuides: !q.trim() && sec === 'guides', isNews: !q.trim() && sec === 'news', isCaps: !q.trim() && sec === 'caps', isSearch: !!q.trim()
    };
    const start = (g) => () => HP.startGuide(C, g.id);
    const guideItem = (g) => ({ title: g.title, meta: F.plural((g.steps || []).length, 'step'), start: start(g) });
    /* the live pages link their practice copies (help's patch 2): beside them in practice/, opened in a new tab */
    const practice = hpLive() ? HELP.practiceHref(HP.app()) : '';
    if (vm.isPage) {
      vm.page = {
        title: page.title, intro: page.intro || '',
        cardsOff: S.help_cards === false, cardsOn: () => HP.setCards(C, true, false),
        guides: (page.guides || []).map((id) => HELP.guideOf(id)).filter((g) => g && HP.may(C, g)).map(guideItem),
        groups: HELP.rows(pageId).map((g) => ({ name: g.name, rows: g.keys.map((k) => HP.row(C, k)) }))
      };
      vm.page.hasGuides = vm.page.guides.length > 0;
    }
    if (vm.isGuides) {
      vm.guides = HP.guides(C).map((g, i) => ({
        k: 'help-g-' + g.id, title: g.title, meta: F.plural((g.steps || []).length, 'step') + ', about ' + F.plural(g.mins || 1, 'minute'),
        steps: (g.steps || []).map((st, j) => ({ n: String(j + 1), text: st.say })), start: start(g), cls: 'help-gcard' + (i === 0 ? ' first' : ''),
        hasPractice: !!practice, practice: practice ? HELP.practiceHref(HP.app(), g.id) : ''
      }));
      vm.practice = practice ? { href: practice, text: 'Want to try things without touching real data? The practice copy of ' + HP.appTitle() + ' runs on the sample data and saves nothing.' } : null;
      vm.intro = hpPractice()
        ? 'Short walk-throughs of real jobs. Start one and it points at each button in turn, and ticks each step as you do it. This is the practice copy, so nothing you change is saved.'
        : 'Short walk-throughs of real jobs. Start one and it points at each button in turn, and ticks each step as you do it. Guides work on your real data, so what you change is saved.';
    }
    if (vm.isNews) {
      const fresh = new Set(unseen.map((n) => n.id));
      vm.news = {
        lead: unseen.length ? F.plural(unseen.length, 'change') + ' since your last visit.' : 'Every patch adds a note here, newest first.',
        items: HELP.allNotes().map((n) => ({
          date: HELP.dateShort(n.date), title: n.title, text: n.text, fresh: fresh.has(n.id), cls: 'help-news' + (fresh.has(n.id) ? ' fresh' : ''),
          apps: n.apps.map((a) => ({ t: HP_APP_NAME[a] || a })),
          canShow: (n.show || []).some((k) => HELP.has(k)), show: () => { const k = (n.show || []).find((x) => HELP.has(x)); if (k) HP.show(C, k); }
        }))
      };
    }
    if (vm.isCaps) {
      const p = HP.person(C);
      const mine = !!S.help_capsMine;
      let total = 0, yours = 0;
      const groups = HELP.capsFor().map((g) => {
        const items = g.items.filter((it) => { total++; const ok = HELP.can(it.who, p); if (ok) yours++; return !mine || ok; }).map((it) => {
          const since = HELP.sinceText(it.since, C.D.today);
          return { text: it.text, where: it.where || '', hasWhere: !!it.where, who: HELP.whoShort(it.who), whoCls: 'help-who w-' + it.who, isNew: since.isNew, since: since.text, show: () => HP.show(C, it.key) };
        });
        return { area: g.area, items: items };
      }).filter((g) => g.items.length);
      vm.caps = {
        lead: HP.appTitle() + ' can do ' + total + ' things here.' + (p.signedIn ? ' As ' + p.name + (p.roleWord ? ' (' + p.roleWord + ')' : '') + ' you can do ' + (yours === total ? 'all ' + total : yours) + '.' : ' Sign in to the Hub to see what you can do.'),
        allOn: mine ? 'false' : 'true', mineOn: mine ? 'true' : 'false',
        pickAll: () => C.setState({ help_capsMine: false }), pickMine: () => C.setState({ help_capsMine: true }),
        allLabel: 'Everything (' + total + ')', mineLabel: 'What I can do (' + yours + ')', groups: groups
      };
    }
    if (vm.isSearch) {
      const words = HELP.find(q).slice(0, 8).map((k) => HP.row(C, k));
      const guides = HELP.findGuides(q).filter((g) => HP.may(C, g)).map(guideItem);
      const caps = HELP.findCaps(q).slice(0, 6).map((c) => ({ text: c.text, where: c.where || c.area, show: () => HP.show(C, c.key) }));
      const notes = HELP.findNotes(q).slice(0, 4).map((n) => ({ title: n.title, date: HELP.dateShort(n.date), text: n.text }));
      vm.found = {
        words: words, hasWords: words.length > 0, guides: guides, hasGuides: guides.length > 0, caps: caps, hasCaps: caps.length > 0, notes: notes, hasNotes: notes.length > 0,
        none: !words.length && !guides.length && !caps.length && !notes.length,
        noneText: 'Nothing in Help matches “' + q.trim() + '”. Try a button’s name, like Mark complete, or what you want to do.'
      };
    }
    return vm;
  },

  /* ------------------------------------------------------------------ Show me */
  /* go to the button's page, open what it needs first, then ring the first one you can use for 3.6 s */
  show(C, target, o) {
    o = o || {};
    const at = String(target || '').indexOf('@');
    const key = at > 0 ? target.slice(0, at) : target;
    const id = at > 0 ? target.slice(at + 1) : '';
    const w = HELP.word(key) || {};
    /* a button already on screen keeps the menu or popover it's in (a guide's step in a bar's details) */
    const here = HP.find(C, key, id);
    C.setState({ sheets: hpNoHelp(C.state), menu: here && HP.shows(here) ? C.state.menu : '', help_tip: null, help_offNote: false, help_ring: null });
    const goPage = () => {
      const pg = HP.pageFor(C, w);
      if (!pg || pg === HP.page(C)) return false;
      const go = hpAt((HP_GO[HP.app()] || {})[pg]);
      const el = go[0] ? HP.find(C, go[0], go[1]) : null;
      if (el && !el.disabled) { el.click(); return true; }
      return false;
    };
    const ring = (el) => {
      if (HP.away(el)) { C.setSide(true, true); C.later(() => ring(el), 320); return; }   // the menu slides in first
      HP.scrollTo(el);
      C.later(() => { C.setState({ help_ring: { target: target, key: key, id: id, r: HP.rect(el), until: Date.now() + HP_T.ring } }); HP.tick(C); }, 120);
    };
    const missing = () => C.toast(w.where || (w.label ? w.label + ' shows once you open what it belongs to.' : 'That button isn’t on this page right now.'), 'info');
    C.later(() => {
      if (!HP.find(C, key, id) || !HP.shows(HP.find(C, key, id))) goPage();
      C.later(() => {
        let el = HP.find(C, key, id);
        const op = hpAt(o.open || w.open);
        if ((!el || !HP.shows(el)) && op[0]) {
          const first = HP.find(C, op[0], op[1]);
          if (first && !first.disabled) first.click();
          C.later(() => { el = HP.find(C, key, id); if (el && HP.shows(el)) ring(el); else missing(); }, 90);
          return;
        }
        if (el && HP.shows(el)) ring(el); else missing();
      }, 90);
    }, 0);
  },

  /* ------------------------------------------------------------------ guides */
  now(C) {
    const S = C.state;
    return {
      tab: HP.page(C), log: HELP.log(C),
      sheets: (S.sheets || []).map((s) => ({ kind: s.kind, id: HELP.idOf(s.data) })),
      seen: (k, id) => { const el = HP.find(C, k, id); return HP.shows(el); }
    };
  },
  startGuide(C, id) {
    const g = HELP.guideOf(id);
    if (!g || !HP.may(C, g)) return;
    const started = Date.now();
    HELP.saveGuide(HP.store(), { id: id, step: 0, started: started });
    C.setState({ sheets: hpNoHelp(C.state), menu: '', help_tip: null, help_ring: null, help_guide: { id: id, done: g.steps.map(() => false), base: HELP.snapLog(HELP.log(C)), started: started, r: null } });
    HP.tick(C);
    C.later(() => HP.measure(C), 60);
  },
  stopGuide(C) { HELP.saveGuide(HP.store(), null); C.setState({ help_guide: null }); },

  /* ------------------------------------------------------------------ who a guide or an exercise is for (R-5): in
     Planning, those that change the plan are the CTO's and CEO's */
  may(C, x) { return !x || !x.who || HELP.can(x.who, HP.person(C)); },
  guides(C) { return HELP.guidesFor().filter((g) => HP.may(C, g)); },
  exercises(C) { return HELP.exercisesFor().filter((x) => HP.may(C, x)); },

  /* ------------------------------------------------------------------ the practice copy (W3, help's patch 2) */
  /* an exercise is done by its rule; one whose change saves in place (done: 'saved') by a change saved after pressing its
     button, or the one its Show me opens first (open) */
  exMet(C, x, now) {
    if (x.done !== 'saved') return HELP.met(x.done, now, C._helpExBase);
    const hit = (p, t) => { if (!t) return false; const a = hpAt(t); return p.key === a[0] && (!a[1] || p.id === a[1]); };
    return (C._helpSavedBy || []).some((p) => hit(p, x.key) || hit(p, x.open));
  },
  /* a practice copy watches its exercises while some are left to do, folded or not */
  exWatch(C) {
    const X = C.state.help_ex;
    return hpPractice() && !!X && !!C._helpExBase && HP.exercises(C).some((x) => (X.done || []).indexOf(x.id) < 0);
  },
  /* Start over: the sample data as it was, every exercise to do again, and the page as it opened (each module's view:
     a filter left on, a popover left open, would tick its exercise again) */
  startOver(C) {
    if (C.state.help_guide) HP.stopGuide(C);
    HELP.saveEx(HP.store(), null, []);
    C.resetData();
    const st = {};
    MOD_ORDER.forEach((n) => { const m = MODS[n]; if (n !== 'help' && m && m.state) Object.assign(st, typeof m.state === 'function' ? m.state(C) : K.clone(m.state)); });
    C.setState(st);
    C._helpExBase = HELP.snapLog(HELP.log(C));
    C._helpSavedBy = [];
    C.setState({ help_ex: { done: [], folded: false }, help_tip: null, help_ring: null });
    HP.tick(C);
  },
  practiceVM(C) {
    const a = HP.app(), title = HP.appTitle(), v = C.viewer();
    const people = ((C.D.roster && C.D.roster.users) || []).filter((u) => u.email && !u.disabled);
    return {
      lead: 'Practice copy of ' + title + ',', text: 'on the sample data. Nothing here is saved, so try anything.',
      real: HELP.realHref(a), realLabel: 'Open the real ' + title,
      startOver: () => HP.startOver(C),
      as: v ? v.email : '', asOpts: people.map((u) => ({ v: u.email, label: u.name + (u.orgRole ? ', ' + F.roleLabel(u.orgRole) : '') })),
      pickAs: (e) => { const em = e && e.target ? e.target.value : e; if (em) C.setViewer(em); }
    };
  },
  exVM(C) {
    const X = C.state.help_ex;
    const xs = X ? HP.exercises(C) : [];
    if (!xs.length) return null;
    const done = X.done || [];
    const n = xs.filter((x) => done.indexOf(x.id) >= 0).length;
    return {
      cls: 'help-guide help-ex' + (C.sheet() ? ' left' : ''), count: n + ' of ' + xs.length + ' done',
      pct: 'width:' + Math.round(100 * n / xs.length) + '%',
      open: !X.folded, foldLabel: X.folded ? 'Show the list' : 'Fold',
      fold: () => C.setState({ help_ex: Object.assign({}, C.state.help_ex, { folded: !C.state.help_ex.folded }) }),
      allDone: n === xs.length, doneText: 'All done. Start over to try them again, or open the real ' + HP.appTitle() + '.',
      items: xs.map((x) => {
        const d = done.indexOf(x.id) >= 0;
        return { k: 'help-x-' + x.id, text: x.text, done: d, cls: 'help-xi' + (d ? ' done' : ''), canShow: !d && !!x.key, show: () => HP.show(C, x.key, { open: x.open }) };
      })
    };
  },
  /* is the objective on screen locked (plan lock)? A guide step that changes a plan says where the change goes */
  locked(C) {
    try {
      if (typeof APP_HELP_LOCKED === 'function') return !!APP_HELP_LOCKED(C);   // Planning: the objective whose bar is picked on the Gantt
      return typeof PLK !== 'undefined' && !!PLK.locked(C, C.ctx);
    } catch (e) { return false; }
  },
  stepOf(C, g, i) {
    const st = (g.steps || [])[i];
    if (!st) return null;
    return st.lock && HP.locked(C) ? Object.assign({}, st, st.lock, { isLock: true }) : st;
  },
  /* follow what the guide points at, and tick what happened; ring Show me's control */
  measure(C) {
    const S = C.state, patch = {};
    if (S.help_guide) {
      const G = S.help_guide, g = HELP.guideOf(G.id);
      if (!g) patch.help_guide = null;
      else {
        const done = HELP.progress(g, G.done, HP.now(C), G.base);
        const cur = HELP.current(done);
        const st = cur >= 0 ? HP.stepOf(C, g, cur) : null;
        const el = st && st.key ? HP.find(C, st.key) : null;
        const r = el && HP.shows(el) ? HP.rect(el) : null;
        const changed = done.some((x, i) => x !== !!G.done[i]);
        if (changed) HELP.saveGuide(HP.store(), cur < 0 ? null : { id: G.id, step: cur, started: G.started });
        if (changed || !HP.same(r, G.r)) patch.help_guide = Object.assign({}, G, { done: done, r: r });
      }
    }
    if (S.help_ex && C._helpExBase) {
      const now = HP.now(C), done = (S.help_ex.done || []).slice();
      let more = false;
      HP.exercises(C).forEach((x) => { if (done.indexOf(x.id) < 0 && HP.exMet(C, x, now)) { done.push(x.id); more = true; } });
      if (more) { HELP.saveEx(HP.store(), null, done); patch.help_ex = Object.assign({}, S.help_ex, { done: done }); }
    }
    if (S.help_ring) {
      if (Date.now() > S.help_ring.until) patch.help_ring = null;
      else { const r = HP.rect(HP.find(C, S.help_ring.key, S.help_ring.id)); if (!HP.same(r, S.help_ring.r)) patch.help_ring = Object.assign({}, S.help_ring, { r: r }); }
    }
    if (Object.keys(patch).length) C.setState(patch);
  },
  /* the timer runs only while a guide or a ring shows */
  tick(C) {
    if (C._helpTick) return;
    const loop = () => {
      C._helpTick = C.later(() => {
        C._helpTick = null;
        try { HP.measure(C); } catch (e) { /* keep going */ }
        if (C.state.help_guide || C.state.help_ring || HP.exWatch(C)) loop();
      }, HP_T.tick);
    };
    loop();
  },
  guideVM(C) {
    const G = C.state.help_guide;
    if (!G) return null;
    const g = HELP.guideOf(G.id);
    if (!g) return null;
    const cur = HELP.current(G.done);
    const st = cur >= 0 ? HP.stepOf(C, g, cur) : null;
    const el = st && st.key && typeof document !== 'undefined' ? HP.find(C, st.key) : null;
    const offText = el && el.disabled ? (el.getAttribute('data-off') || (HELP.word(st.key) || {}).off || '') : '';
    return {
      cls: 'help-guide' + (C.sheet() ? ' left' : ''), title: g.title,
      steps: g.steps.map((s0, i) => {
        const s = i === cur ? st : s0;
        return { n: String(i + 1), text: s.say, done: !!G.done[i], cls: 'help-step' + (G.done[i] ? ' done' : i === cur ? ' cur' : '') };
      }),
      count: cur < 0 ? 'Done. Every step is complete.' : 'Step ' + (cur + 1) + ' of ' + g.steps.length,
      lead: cur !== 0 ? '' : hpPractice() ? 'This is the practice copy: try anything, nothing here is saved.' : 'This works on your real data: what you change here is saved.', hasLead: cur === 0,
      hasOff: !!offText, off: offText,
      hasRing: cur >= 0 && !!G.r, ring: cur >= 0 && G.r ? HP.box(G.r, 5) : '',
      canShow: cur >= 0 && !!(st && st.key), showMe: () => { if (st && st.key) HP.show(C, st.key); },
      stop: () => HP.stopGuide(C),
      others: () => { HP.stopGuide(C); HP.open(C, 'guides'); }
    };
  },

  /* ------------------------------------------------------------------ search (the Execution shell's top bar) */
  searchHelp(C, q) {
    const out = [];
    HELP.findGuides(q).filter((g) => HP.may(C, g)).slice(0, 1).forEach((g) => {
      const s = g.steps || [];
      const lc = (t) => t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
      out.push({ label: g.title, sub: 'Guide, ' + F.plural(s.length, 'step') + (s[0] ? ': ' + s[0].say + (s[1] ? ' Then ' + lc(s[1].say) : '') : ''), go: () => HP.startGuide(C, g.id) });
    });
    HELP.find(q).slice(0, 3).forEach((k) => {
      const w = HELP.word(k);
      const pg = HP.pageFor(C, w);
      /* where it is: its page, or for what's around every page (the tabs, the top bar) that group */
      const grp = HELP.groupOf(w, pg);
      const where = /^(Tabs|Around the page)$/.test(grp) ? grp : HP.pageTitle(pg) || HP.appTitle();
      out.push({ label: w.label, sub: where + ': ' + w.does, go: () => HP.open(C, 'page', pg === HP.page(C) ? { at: k } : { q: w.label }) });
    });
    return out;
  },
  /* Do it now (R-3): the real button, so rights and disabled states hold; a disabled one shows its card */
  press(C, tab, key, id, before) {
    const go = (HP_GO[HP.app()] || {})[tab];
    if (tab && HP.page(C) !== tab) { const t = go ? HP.find(C, go) : null; if (t) t.click(); }
    C.later(() => {
      if (before) before();
      C.later(() => {
        const el = HP.find(C, key, id);
        if (!el || !HP.shows(el)) { const w = HELP.word(key) || {}; C.toast(w.where || 'That button isn’t on this page right now.', 'info'); return; }
        HP.scrollTo(el);
        if (el.disabled) { const r = HP.rect(el); if (r) C.setState({ help_tip: HP.tipOf(el, key, r, '') }); return; }
        el.click();
      }, 90);
    }, 120);
  },
  searchDo(C, ctx, q) {
    if (!ctx || !ctx.obj || !ctx.doc || C.isRo()) return [];
    const ql = String(q || '').toLowerCase();
    const out = [];
    const objId = ctx.objId || ctx.obj.id;
    if (/(pass|mark|complete|finish)/.test(ql) && /(gate|\bsg)/.test(ql)) {
      (ctx.doc.stageGates || []).filter((g) => g.objectiveId === objId && g.actualDate == null).slice(0, 3).forEach((g) => {
        const tag = typeof GATES !== 'undefined' && GATES.label ? GATES.label(ctx.doc, g.id) + ' ' : '';
        out.push({ label: 'Mark ' + tag + (g.name || g.id) + ' complete', sub: 'Opens Mark complete for this gate, on the Stage-gates tab', go: () => HP.press(C, 'gates', 'gates.mark', g.id) });
      });
    }
    if (/(post|record|enter|log|add|type)\b/.test(ql) && /(reading|value|measurement|result)/.test(ql)) {
      const words = ql.split(/[^a-z0-9₂%]+/).filter((x) => x.length > 2 && ['post', 'record', 'enter', 'reading', 'readings', 'value', 'for', 'the', 'add', 'type', 'measurement', 'result'].indexOf(x) < 0);
      const kpis = (ctx.doc.kpis || []).filter((k) => k.objectiveId === objId && k.hostType === 'keyResult');
      const named = kpis.filter((k) => words.length && words.every((x) => String(RD.kpiName ? RD.kpiName(k, ctx.doc.kpis) || k.name || '' : k.name || '').toLowerCase().indexOf(x.replace(/s$/, '')) >= 0));
      (named.length ? named : kpis).slice(0, 3).forEach((k) => {
        const name = (RD.kpiName ? RD.kpiName(k, ctx.doc.kpis) : '') || k.name || k.id;
        out.push({ label: 'Post a reading for ' + name, sub: 'On the Key results tab', go: () => HP.press(C, 'krs', 'kpi.value', k.id, () => { if (!HP.shows(HP.find(C, 'kpi.value', k.id))) { const row = HP.find(C, 'kr.row', k.hostId); if (row) row.click(); } }) });
      });
    }
    if (/(add|new|create)\b/.test(ql) && /(key result|\bkr\b)/.test(ql)) {
      const name = String(ctx.obj.statement || ctx.obj.id);
      out.push({ label: 'Add a key result to ' + (name.length > 48 ? name.slice(0, 47) + '…' : name), sub: 'On the Key results tab', go: () => HP.press(C, 'krs', 'kr.add', '') });
    }
    if (/(link|share|url)/.test(ql)) out.push({ label: 'Link to this view', sub: 'A link to this objective’s tab, editable or read-only', go: () => HP.press(C, '', 'exec.vlink', '') });
    return out.slice(0, 4);
  }
};

MODS.help = {
  state(C) {
    const st = HP.store();
    return {
      help_tip: null, help_offNote: false, help_cards: HELP.cardsOn(st), help_items: HELP.itemsOn(st), help_seen: HELP.seenIds(st), help_bannerGone: false,
      help_sec: 'page', help_q: '', help_at: '', help_capsMine: false, help_guide: null, help_ring: null,
      help_ex: hpPractice() ? { done: HELP.exDone(st), folded: false } : null
    };
  },
  wide: ['help.main'],
  /* the Execution shell's search: Help, and Do it now */
  searchGroups(C, ctx, q) {
    if (!HELP.on()) return [];
    const groups = [{ label: 'Help', items: HP.searchHelp(C, q) }];
    if (APP === 'exec' || APP === 'sales') groups.push({ label: 'Do it now', items: HP.searchDo(C, ctx, q) });
    return groups.filter((g) => g.items.length);
  },
  /* kit/core.js tells HELP what happened (a sheet opened, a change saved): a guide or the exercises look again */
  saw(C, what) {
    /* a change saved in a practice copy: what was pressed for it (the exercises that save in place tick by it) */
    if (what === 'save' && hpPractice() && C._helpPress) { const L = C._helpSavedBy || (C._helpSavedBy = []); L.push(C._helpPress); if (L.length > 50) L.shift(); }
    if (C.state && (C.state.help_guide || C.state.help_ex)) C.later(() => HP.measure(C), 0);
  },
  /* on load: a guide in progress (kept for a day) carries on, or ?guide=<id> starts one (Practice this); a practice
     copy starts watching its exercises */
  mount(C) {
    const g = HELP.on() ? HELP.guideSaved(HP.store(), Date.now()) : null;
    const gd = g ? HELP.guideOf(g.id) : null;
    if (gd) {
      C.setState({ help_guide: { id: g.id, done: gd.steps.map((s, i) => i < g.step), base: HELP.snapLog(HELP.log(C)), started: g.started, r: null } });
      HP.tick(C);
    } else if (HELP.on()) {
      let q = '';
      try { q = typeof window !== 'undefined' && window.location ? String(window.location.search || '') : ''; } catch (e) { q = ''; }
      const id = HELP.guideParam(q);
      if (id) HP.startGuide(C, id);
    }
    if (hpPractice()) {
      C._helpExBase = HELP.snapLog(HELP.log(C));
      C._helpSavedBy = [];
      HP.tick(C);
    }
  },
  vm(C, ctx) {
    const S = C.state;
    const on = HELP.on();
    const view = HP.view(C);
    const unseen = on ? HP.unseen(C) : [];
    const top = C.sheet();
    return {
      root: { move: (e) => HP.move(C, e), leave: () => HP.leave(C), down: (e) => HP.down(C, e), focus: (e) => HP.focus(C, e), blur: (e) => HP.blur(C, e), key: (e) => HP.key(C, e) },
      top: on && !view ? { open: () => HP.open(C, 'page'), dot: unseen.length > 0 } : null,
      banner: on && !view && unseen.length && !S.help_bannerGone ? { text: HELP.bannerText(unseen), see: () => HP.open(C, 'news'), dismiss: () => HP.markSeen(C) } : null,
      card: HP.cardVM(C),
      item: HP.itemVM(C),
      ring: S.help_ring && S.help_ring.r ? { style: HP.box(S.help_ring.r, 5) } : null,
      guide: on ? HP.guideVM(C) : null,
      /* the practice copy: its banner, and the exercise card (out of the way while a guide runs) */
      practice: hpPractice() ? HP.practiceVM(C) : null,
      ex: hpPractice() && !S.help_guide ? HP.exVM(C) : null,
      sheet: top && top.kind === 'help.main' ? HP.sheetVM(C) : null,
      appear: on ? {
        on: S.help_cards === false ? 'false' : 'true',
        hint: 'A card after half a second with what a button does, who can use it and why it’s off. When it’s off, icon buttons still show their name. Saved in this browser and shared across the R&D suite.',
        toggle: () => { HP.setCards(C, S.help_cards === false, false); C.setState({ help_tip: null }); },
        items: S.help_items === false ? 'false' : 'true',
        itemsHint: 'A card after half a second with what a click on an item does and a short summary of it: an objective’s score and key results, a gate’s readiness, a tile’s stage. Saved in this browser and shared across the R&D suite.',
        itemsToggle: () => { HP.setItems(C, S.help_items === false, false); C.setState({ help_tip: null }); }
      } : null
    };
  }
};

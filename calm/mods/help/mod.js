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
   Root handlers sit on each shell's .cw element (no window listener). Timers run only while a card, a ring or a
   guide shows. Help writes nothing but browser storage: no document, no /prefs, no broker.
   ========================================================================== */
const HP_T = { show: 480, quick: 90, hide: 180, key: 350, name: 700, ring: 3600, tick: 400 };
const HP_W = 336;
/* the tabs and views an app reports (APP_USAGE_TAB), and the key of the control that goes there */
const HP_GO = {
  exec: { overview: 'exec.tab.overview', krs: 'exec.tab.krs', gates: 'exec.tab.gates', kanban: 'exec.tab.kanban', orders: 'exec.tab.orders', risks: 'exec.tab.risks', exp: 'exec.tab.exp' },
  sales: { overview: 'exec.tab.overview', krs: 'exec.tab.krs', gates: 'exec.tab.gates', kanban: 'exec.tab.kanban', orders: 'exec.tab.orders', risks: 'exec.tab.risks' },
  mine: { owned: 'mine.view.owned', team: 'mine.view.team' }
};
const HP_SECS = [['page', 'This page'], ['guides', 'Guides'], ['news', 'What’s new'], ['caps', 'Capabilities']];
const HP_SEC_HKEYS = { page: 'help.sec.page', guides: 'help.sec.guides', news: 'help.sec.news', caps: 'help.sec.caps' };
const HP_APP_NAME = { planning: 'Planning', execution: 'Execution', sales: 'Sales', 'my projects': 'My Projects', orders: 'Orders', 'product spec': 'Product spec', usage: 'Usage', all: 'Every app' };
/* closing Help (and nothing under it) */
function hpNoHelp(S) { return (S.sheets || []).filter((s) => s.kind !== 'help.main'); }

const HP = {
  /* ------------------------------------------------------------------ where things are */
  st: null,
  store() { return HP.st || (HP.st = HELP.store(typeof HELP_PRACTICE !== 'undefined' && HELP_PRACTICE ? 'calm-practice:' : '')); },
  app() { return typeof APP !== 'undefined' ? APP : ''; },
  appTitle() { return HELP.APP_TITLE[HP.app()] || 'this app'; },
  /* the page the app is on: the tab it reports to the Usage page */
  page(C) { try { return typeof APP_USAGE_TAB === 'function' ? String(APP_USAGE_TAB(C)) : ''; } catch (e) { return ''; } },
  pageTitle(id) { const p = HELP.pageOf(id); return p ? p.title : ''; },
  /* the help-on app's page a word is listed on: the one you're on when it's there, else its first in this app */
  pageFor(C, w) {
    const ids = HELP.pageIds();
    const here = HP.page(C);
    const ps = HELP.pagesOf(w).filter((p) => ids.indexOf(p) >= 0);
    return ps.indexOf(here) >= 0 ? here : ps[0] || '';
  },
  /* a direct-link view of one objective (Execution's and Sales' ?view=); My Projects' ctx.view is its own page choice */
  view(C) { const a = HP.app(); return (a === 'exec' || a === 'sales') && !!(C.ctx && C.ctx.view); },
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
      for (let i = 0; i < all.length; i++) if (!all[i].disabled && all[i].getClientRects().length) return all[i];
      return all[0] || null;
    } catch (e) { return null; }
  },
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
    const inCard = e.target.closest('.help-card');
    if (inCard) { HP.clearHide(C); C._helpOver = true; return; }
    C._helpOver = false;
    if (S.help_offNote) {
      if (!C._helpHide) C._helpHide = C.later(() => { C._helpHide = null; if (!C._helpOver && C.state.help_offNote) C.setState({ help_tip: null, help_offNote: false }); }, HP.wait(C, HP_T.hide));
      return;
    }
    const t = e.target.closest('[data-help]');
    const key = HP.keyOf(t);
    if (key && key === C._helpKey) return;
    C._helpKey = key;
    HP.clearShow(C);
    if (!key) {
      if (S.help_tip && !C._helpHide) C._helpHide = C.later(() => { C._helpHide = null; if (!C._helpKey && !C._helpOver && C.state.help_tip) C.setState({ help_tip: null }); }, HP.wait(C, HP_T.hide));
      return;
    }
    HP.clearHide(C);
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
    if (e && e.target && e.target.closest && e.target.closest('.help-card, .help-guide')) return;
    C._helpKey = '__down';
    HP.clearShow(C);
    if (C.state.help_tip && !C.state.help_offNote) C.setState({ help_tip: null });
  },
  focus(C, e) {
    if (!e || !e.target || !e.target.closest || C.state.help_cards === false) return;
    const t = e.target.closest('[data-help]');
    let kb = false;
    try { kb = !!(t && t.matches && t.matches(':focus-visible')); } catch (x) { kb = false; }
    const key = HP.keyOf(t);
    if (!key || !kb || t.closest('.help-card, .help-guide')) return;
    C._helpKey = key;
    HP.clearShow(C);
    C._helpShow = C.later(() => { C._helpShow = null; if (C._helpKey === key) { const r = HP.rect(t); if (r) C.setState({ help_tip: HP.tipOf(t, key, r, '') }); } }, HP.wait(C, HP_T.key));
  },
  blur(C, e) {
    const t = e && e.target && e.target.closest ? e.target.closest('[data-help]') : null;
    if (t && C.state.help_tip && C.state.help_tip.key === t.getAttribute('data-help') && C._helpKey === C.state.help_tip.key) HP.close(C);
  },
  key(C, e) { if (e && e.key === 'Escape' && (C.state.help_tip || C._helpShow)) HP.close(C); },
  /* Stop describing buttons, and Undo (both kept in this browser, as the theme is) */
  setCards(C, on, note) {
    HELP.setCards(HP.store(), on);
    C.setState({ help_cards: on, help_offNote: !!note });
  },
  cardVM(C) {
    const S = C.state, tip = S.help_tip;
    if (!tip || !tip.r) return null;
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
  /* what a person is, for who can (the Hub's role, ownership of the objective on screen, the OKR rule) */
  person(C) {
    const v = C.viewer();
    const o = C.ctx && C.ctx.obj;
    const me = v ? String(v.email).toLowerCase() : '';
    const owns = !!(v && o && (RD.ownersOf ? RD.ownersOf(o) : []).some((e) => String(e).trim().toLowerCase() === me));
    const u = v ? F.person(v.email) : null;
    const leads = !!(u && o && (u.leadDivisions || []).indexOf(o.divisionId) >= 0);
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
      nav: HP_SECS.map((x) => ({ label: x[1], on: !q.trim() && sec === x[0] ? 'true' : 'false', dot: x[0] === 'news' && unseen.length > 0, help: HP_SEC_HKEYS[x[0]], pick: () => { C.setState({ help_sec: x[0], help_q: '', help_at: '' }); if (x[0] === 'news') HP.markSeen(C); } })),
      isPage: !q.trim() && sec === 'page', isGuides: !q.trim() && sec === 'guides', isNews: !q.trim() && sec === 'news', isCaps: !q.trim() && sec === 'caps', isSearch: !!q.trim()
    };
    const start = (g) => () => HP.startGuide(C, g.id);
    const guideItem = (g) => ({ title: g.title, meta: F.plural((g.steps || []).length, 'step'), start: start(g) });
    if (vm.isPage) {
      vm.page = {
        title: page.title, intro: page.intro || '',
        cardsOff: S.help_cards === false, cardsOn: () => HP.setCards(C, true, false),
        guides: (page.guides || []).map((id) => HELP.guideOf(id)).filter(Boolean).map(guideItem),
        groups: HELP.rows(pageId).map((g) => ({ name: g.name, rows: g.keys.map((k) => HP.row(C, k)) }))
      };
      vm.page.hasGuides = vm.page.guides.length > 0;
    }
    if (vm.isGuides) {
      vm.guides = HELP.guidesFor().map((g, i) => ({
        k: 'help-g-' + g.id, title: g.title, meta: F.plural((g.steps || []).length, 'step') + ', about ' + F.plural(g.mins || 1, 'minute'),
        steps: (g.steps || []).map((st, j) => ({ n: String(j + 1), text: st.say })), start: start(g), cls: 'help-gcard' + (i === 0 ? ' first' : '')
      }));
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
      const guides = HELP.findGuides(q).map(guideItem);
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
    C.setState({ sheets: hpNoHelp(C.state), menu: '', help_tip: null, help_offNote: false, help_ring: null });
    const goPage = () => {
      const pg = HP.pageFor(C, w);
      if (!pg || pg === HP.page(C)) return false;
      const go = (HP_GO[HP.app()] || {})[pg];
      const el = go ? HP.find(C, go) : null;
      if (el && !el.disabled) { el.click(); return true; }
      return false;
    };
    const ring = (el) => {
      HP.scrollTo(el);
      C.later(() => { C.setState({ help_ring: { target: target, key: key, id: id, r: HP.rect(el), until: Date.now() + HP_T.ring } }); HP.tick(C); }, 120);
    };
    const missing = () => C.toast(w.where || (w.label ? w.label + ' shows once you open what it belongs to.' : 'That button isn’t on this page right now.'), 'info');
    C.later(() => {
      if (!HP.find(C, key, id) || !HP.shows(HP.find(C, key, id))) goPage();
      C.later(() => {
        let el = HP.find(C, key, id);
        if ((!el || !HP.shows(el)) && w.open) {
          const first = HP.find(C, w.open);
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
    if (!g) return;
    const started = Date.now();
    HELP.saveGuide(HP.store(), { id: id, step: 0, started: started });
    C.setState({ sheets: hpNoHelp(C.state), menu: '', help_tip: null, help_ring: null, help_guide: { id: id, done: g.steps.map(() => false), base: HELP.snapLog(HELP.log(C)), started: started, r: null } });
    HP.tick(C);
    C.later(() => HP.measure(C), 60);
  },
  stopGuide(C) { HELP.saveGuide(HP.store(), null); C.setState({ help_guide: null }); },
  /* is the objective on screen locked (plan lock)? A guide step that changes a plan says where the change goes */
  locked(C) { try { return typeof PLK !== 'undefined' && !!PLK.locked(C, C.ctx); } catch (e) { return false; } },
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
        if (C.state.help_guide || C.state.help_ring) loop();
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
      lead: cur === 0 ? 'This works on your real data: what you change here is saved.' : '', hasLead: cur === 0,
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
    HELP.findGuides(q).slice(0, 1).forEach((g) => {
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
      help_tip: null, help_offNote: false, help_cards: HELP.cardsOn(st), help_seen: HELP.seenIds(st), help_bannerGone: false,
      help_sec: 'page', help_q: '', help_at: '', help_capsMine: false, help_guide: null, help_ring: null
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
  /* kit/core.js tells HELP what happened (a sheet opened, a change saved): a guide looks again */
  saw(C) { if (C.state && C.state.help_guide) C.later(() => HP.measure(C), 0); },
  /* on load: a guide in progress (kept for a day) carries on */
  mount(C) {
    const g = HELP.on() ? HELP.guideSaved(HP.store(), Date.now()) : null;
    const gd = g ? HELP.guideOf(g.id) : null;
    if (gd) {
      C.setState({ help_guide: { id: g.id, done: gd.steps.map((s, i) => i < g.step), base: HELP.snapLog(HELP.log(C)), started: g.started, r: null } });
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
      ring: S.help_ring && S.help_ring.r ? { style: HP.box(S.help_ring.r, 5) } : null,
      guide: on ? HP.guideVM(C) : null,
      sheet: top && top.kind === 'help.main' ? HP.sheetVM(C) : null,
      appear: on ? {
        on: S.help_cards === false ? 'false' : 'true',
        hint: 'A card after half a second with what a button does, who can use it and why it’s off. When it’s off, icon buttons still show their name. Saved in this browser and shared across the R&D suite.',
        toggle: () => { HP.setCards(C, S.help_cards === false, false); C.setState({ help_tip: null }); }
      } : null
    };
  }
};

/* ============================================================================
   Calm kit: HELP, the help engine (December 8, 2026; claude/help-rollout-plan.md). No DOM: the help module
   (mods/help) draws the card, the Help sheet, the guide card and the banner from what this works out, and the
   suites test it headless (test/help.js).

   What it holds, filled at load by the help.js files calm/build.py inlines after this one (the help module's,
   then the shell's, then each module's in manifest order; HELP.from() names the folder each comes from):
     HELP.words({ key: { label, does, who, off, page, group, find, open, where, <app>: {…} | 'does' } })
     HELP.page(id, { title, intro, guides: [ids], groups: [names], same: <page whose buttons it lists>, <app>: {…} })
     HELP.guide(id, { title, apps: [build names], mins, who, steps: [{ say, key, done, open, lock }], <app>: {…} })
     HELP.caps(area, [{ text, where, who, since, key, apps }])
     HELP.exercise(id, { text, key, done, apps, open, who })   a practice copy's exercise (patch 2): it ticks itself by its
                     rule; one that saves in place (done: 'saved') by a change saved after pressing its key's button
                     (or open's). who, on a guide or an exercise: shown only to those who can (Planning's for the CTO and
                     CEO, R-5)
     HELP.notes(HELP_NOTES)   the app's notes from calm/RELEASES.md, newest first (the build writes them)
   and answers: a key's words in this app (its line for the app wins), who can use it, the page's rows, guides
   and their rules, capabilities and who can do them, which notes are unseen and what is New, search, where a
   card goes, and the browser storage the help settings live in (which does nothing when the browser blocks it).
   ========================================================================== */
const HELP = (function () {
  const APPS = ['plan', 'exec', 'sales', 'mine', 'orders', 'spec', 'usage'];
  /* the names RELEASES.md uses for the build names */
  const APP_WORD = { plan: 'planning', exec: 'execution', sales: 'sales', mine: 'my projects', orders: 'orders', spec: 'product spec', usage: 'usage' };
  const APP_TITLE = { plan: 'Planning', exec: 'Execution', sales: 'Sales', mine: 'My Projects', orders: 'Orders', spec: 'Product spec', usage: 'Usage' };
  const WHO = ['all', 'edit', 'owner', 'okr', 'lead', 'admin'];
  const WHO_TEXT = {
    edit: 'Anyone signed in, unless the view is read-only',
    owner: 'The objective’s owners, its division’s lead, the CTO and the CEO',
    okr: 'The CTO and the CEO, and owners and leads when they allow it',
    lead: 'The division’s leads, the CTO and the CEO',
    admin: 'The CTO and the CEO'
  };
  const WHO_SHORT = { all: 'Everyone', edit: 'Signed in', owner: 'Owners, leads, CTO, CEO', okr: 'CTO, CEO, or when allowed', lead: 'Leads, CTO, CEO', admin: 'CTO, CEO' };
  /* act and drag (December 9): an item's first line, what a click does there ('Click to open') and what a drag does
     ('drag to move'); mods/help's item card reads them (kit/items.js) */
  const FIELDS = ['label', 'does', 'who', 'off', 'page', 'group', 'find', 'open', 'where', 'act', 'drag'];
  const NEW_DAYS = 21;
  const GUIDE_MS = 24 * 3600 * 1000;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DONE = /^(tab|open|saved|seen):([^@\s]+)(?:@(\S+))?$/;
  /* the live pages; their practice copies have the same names in practice/ beside them (patch 2). The Usage page
     has none. */
  const PAGE = { plan: 'planning_app.html', exec: 'execution_app.html', sales: 'sales_app.html', spec: 'product_designer.html', mine: 'my_projects.html', orders: 'orders_app.html', usage: 'usage_app.html' };
  const PRACTICE = ['plan', 'exec', 'sales', 'spec', 'mine', 'orders'];
  /* R-2: who you practice as, from the role your Hub sign-in carries: the CTO and CEO as Corey, a lead as Toru (Sam in
     Sales and Orders), an engineer as Maya, and Maya when you're signed out */
  const AS = { top: 'corey@celadyne.com', lead: 'toru@celadyne.com', bizLead: 'sam@celadyne.com', rest: 'maya@celadyne.com' };

  let W = {}, PAGES = {}, GUIDES = {}, GORDER = [], CAPS = [], EXS = [], NOTES = [], SRC = '', PROBLEMS = [];

  function app() { return typeof APP !== 'undefined' ? APP : ''; }
  function plain(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  /* an entry as one app sees it: its line for the app (an object of fields, or a string for `does`) on top */
  function lined(base, a) {
    if (!base) return null;
    const line = a ? base[a] : null;
    if (line == null) return base;
    return Object.assign({}, base, typeof line === 'string' ? { does: line } : line);
  }
  function add(list, x) { if (list.indexOf(x) < 0) list.push(x); return list; }
  /* ISO day -> days since 2020-01-01 (the apps' D.today) */
  function dayOf(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(2020, 0, 1)) / 86400000) : NaN;
  }
  function dateShort(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? MON[+m[2] - 1] + ' ' + (+m[3]) : ''; }
  function dateLong(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? MONTH[+m[2] - 1] + ' ' + (+m[3]) : ''; }
  function asList(v) { return v == null || v === '' ? [] : Array.isArray(v) ? v.slice() : [v]; }

  const H = {
    APPS: APPS, APP_WORD: APP_WORD, APP_TITLE: APP_TITLE, WHO: WHO, NEW_DAYS: NEW_DAYS,

    /* ------------------------------------------------------------------ filling it (help.js files) */
    /* the folder the next registrations come from ('mods/gates'); the build writes this before each help.js */
    from(folder) { SRC = String(folder || ''); },
    words(map) {
      Object.keys(map || {}).forEach((k) => {
        const v = map[k];
        if (!plain(v)) { PROBLEMS.push(SRC + ': ' + k + ' is not an object of words'); return; }
        if (W[k]) { PROBLEMS.push(SRC + ': ' + k + ' has words already, in ' + W[k].src); return; }
        W[k] = Object.assign({}, v, { key: k, src: SRC });
      });
    },
    page(id, p) {
      if (PAGES[id]) { PROBLEMS.push(SRC + ': page ' + id + ' is defined twice'); return; }
      PAGES[id] = Object.assign({ guides: [], groups: [] }, p, { id: id, src: SRC });
    },
    guide(id, g) {
      if (GUIDES[id]) { PROBLEMS.push(SRC + ': guide ' + id + ' is defined twice'); return; }
      GUIDES[id] = Object.assign({ apps: [], steps: [], mins: 1 }, g, { id: id, src: SRC });
      GORDER.push(id);
    },
    caps(area, items) {
      let g = CAPS.find((x) => x.area === area);
      if (!g) { g = { area: area, items: [] }; CAPS.push(g); }
      (items || []).forEach((it) => g.items.push(Object.assign({}, it, { src: SRC })));
    },
    exercise(id, x) {
      if (EXS.some((e) => e.id === id)) { PROBLEMS.push(SRC + ': exercise ' + id + ' is defined twice'); return; }
      EXS.push(Object.assign({ apps: [] }, x, { id: id, src: SRC }));
    },
    notes(list) { NOTES = (list || []).slice(); },
    problems() { return PROBLEMS.slice(); },
    /* start over (the suites load the engine more than once) */
    reset() { W = {}; PAGES = {}; GUIDES = {}; GORDER = []; CAPS = []; EXS = []; NOTES = []; SRC = ''; PROBLEMS = []; },

    /* ------------------------------------------------------------------ words */
    on() { return typeof HELP_ON !== 'undefined' && !!HELP_ON; },
    has(key) { return !!W[key]; },
    raw(key) { return W[key] || null; },
    keys() { return Object.keys(W); },
    /* a key's words as this app shows them (null when it has none) */
    word(key, a) {
      const w = W[key];
      if (!w) return null;
      const x = lined(w, a == null ? app() : a);
      const out = { key: key };
      FIELDS.forEach((f) => { if (x[f] != null) out[f] = x[f]; });
      return out;
    },
    /* the pages a word is listed on, and its group on one of them */
    pagesOf(w) { return asList(w && w.page); },
    groupOf(w, page) { const g = w && w.group; return plain(g) ? g[page] || '' : g || ''; },

    /* ------------------------------------------------------------------ who */
    whoValid(who) { return typeof who === 'string' && (WHO.indexOf(who) >= 0 || /\s/.test(who.trim())); },
    /* narrower than anyone signed in: the card says who */
    narrow(who) { return !!who && who !== 'all' && who !== 'edit'; },
    whoText(who, a) {
      if (!who) return '';
      if (who === 'all') return 'Everyone who can open ' + (APP_TITLE[a == null ? app() : a] || 'this app');
      return WHO_TEXT[who] || String(who);
    },
    whoShort(who) { return WHO_SHORT[who] || 'Some people'; },
    /* may this person do it? p: { signedIn, ro, role, owns, leads, okrOpen } (role: the Hub's orgRole, lower case) */
    can(who, p) {
      p = p || {};
      const top = p.role === 'cto' || p.role === 'ceo';
      const writes = !!p.signedIn && !p.ro;
      switch (who) {
        case 'all': return true;
        case 'edit': return writes;
        case 'owner': return writes && (top || !!p.owns || !!p.leads);
        case 'okr': return writes && (top || (!!p.okrOpen && (!!p.owns || !!p.leads)));
        case 'lead': return writes && (top || !!p.leads);
        case 'admin': return writes && top;
        default: return writes;
      }
    },

    /* ------------------------------------------------------------------ pages */
    pageIds() { return Object.keys(PAGES); },
    pageOf(id, a) { return lined(PAGES[id] || null, a == null ? app() : a); },
    /* a page's buttons: its words in groups, the page's own group order first (a page with `same` lists another's) */
    rows(id, a) {
      a = a == null ? app() : a;
      const p = H.pageOf(id, a);
      if (p && p.same && p.same !== id) return H.rows(p.same, a);
      const groups = [];
      const by = {};
      Object.keys(W).forEach((k) => {
        const w = H.word(k, a);
        if (H.pagesOf(w).indexOf(id) < 0) return;
        const g = H.groupOf(w, id) || 'More';
        if (!by[g]) { by[g] = []; groups.push(g); }
        by[g].push(k);
      });
      const order = ((p && p.groups) || []).filter((g) => by[g]).concat(groups.filter((g) => !p || (p.groups || []).indexOf(g) < 0));
      return order.map((g) => ({ name: g, keys: by[g] }));
    },

    /* ------------------------------------------------------------------ guides */
    guideIds() { return GORDER.slice(); },
    guideOf(id, a) {
      a = a == null ? app() : a;
      const g = lined(GUIDES[id] || null, a);
      return g && g.apps.indexOf(a) >= 0 ? g : null;
    },
    guidesFor(a) { a = a == null ? app() : a; return GORDER.map((id) => H.guideOf(id, a)).filter(Boolean); },
    /* a done rule: tab:<page>, open:<sheet kind>, saved:<sheet kind>, saved, seen:<key>, each with @<id> if need be */
    rule(s) {
      s = String(s || '').trim();
      if (s === 'saved') return { kind: 'saved', arg: '', id: '' };
      const m = DONE.exec(s);
      return m ? { kind: m[1], arg: m[2], id: m[3] || '' } : null;
    },
    /* what the suite of rules counts from: opened and saved sheets so far, by kind (and by the item they were for) */
    log(C) { return (C && C._helpLog) || { opened: {}, saved: {}, saves: 0 }; },
    snapLog(L) {
      L = L || { opened: {}, saved: {}, saves: 0 };
      return { opened: Object.assign({}, L.opened), saved: Object.assign({}, L.saved), saves: L.saves || 0 };
    },
    /* the item a sheet was opened for, from its data */
    idOf(data) {
      if (!data || typeof data !== 'object') return '';
      const k = ['id', 'gateId', 'krId', 'kpiId', 'orderId', 'objId', 'tileId', 'riskId', 'issueId', 'msId'].find((x) => data[x] != null && data[x] !== '');
      return k ? String(data[k]) : '';
    },
    /* kit/core.js tells the engine what happened: a sheet opened (with its data) or a change saved */
    saw(C, what, kind, data) {
      if (!C) return;
      const L = C._helpLog || (C._helpLog = { opened: {}, saved: {}, saves: 0 });
      if (what === 'sheet') {
        const id = H.idOf(data);
        L.opened[kind] = (L.opened[kind] || 0) + 1;
        if (id) L.opened[kind + '@' + id] = (L.opened[kind + '@' + id] || 0) + 1;
      } else if (what === 'save') {
        L.saves = (L.saves || 0) + 1;
        const top = typeof C.sheet === 'function' ? C.sheet() : null;
        if (top) {
          L.saved[top.kind] = (L.saved[top.kind] || 0) + 1;
          const id = H.idOf(top.data);
          if (id) L.saved[top.kind + '@' + id] = (L.saved[top.kind + '@' + id] || 0) + 1;
        }
      }
      if (typeof MODS !== 'undefined' && MODS.help && typeof MODS.help.saw === 'function') MODS.help.saw(C, what, kind);
    },
    /* is a rule met? now: { tab, sheets: [{ kind, id }], log, seen(key) }; base: the log when the step started */
    met(s, now, base) {
      const r = typeof s === 'string' ? H.rule(s) : s;
      if (!r || !now) return false;
      const L = now.log || { opened: {}, saved: {}, saves: 0 };
      const B = base || { opened: {}, saved: {}, saves: 0 };
      const k = r.id ? r.arg + '@' + r.id : r.arg;
      switch (r.kind) {
        case 'tab': return now.tab === r.arg;
        case 'open': return (now.sheets || []).some((x) => x.kind === r.arg && (!r.id || x.id === r.id)) || (L.opened[k] || 0) > (B.opened[k] || 0);
        case 'saved': return r.arg ? (L.saved[k] || 0) > (B.saved[k] || 0) : (L.saves || 0) > (B.saves || 0);
        case 'seen': return typeof now.seen === 'function' && !!now.seen(r.arg, r.id);
        default: return false;
      }
    },
    /* the steps done after this look: once a step is met, every step before it counts as done too */
    progress(g, done, now, base) {
      const out = (done || []).slice();
      (g.steps || []).forEach((st, i) => {
        if (out[i] || !H.met(st.done, now, base)) return;
        for (let j = 0; j <= i; j++) out[j] = true;
      });
      for (let i = 0; i < (g.steps || []).length; i++) out[i] = !!out[i];
      return out;
    },
    current(done) { const i = (done || []).indexOf(false); return i; },

    /* ------------------------------------------------------------------ capabilities */
    capsFor(a) {
      a = a == null ? app() : a;
      return CAPS.map((g) => ({ area: g.area, items: g.items.filter((it) => !it.apps || it.apps.indexOf(a) >= 0) })).filter((g) => g.items.length);
    },
    /* "New" for a capability added in the last 21 days, else its date */
    sinceText(iso, today) {
      const d = dayOf(iso);
      if (!isFinite(d)) return { isNew: false, text: '' };
      const n = today - d;
      return n >= 0 && n <= NEW_DAYS ? { isNew: true, text: 'New ' + dateShort(iso) } : { isNew: false, text: dateShort(iso) };
    },

    /* ------------------------------------------------------------------ notes */
    allNotes() { return NOTES.slice(); },
    /* the notes that light the dot and the banner: unseen and not quiet. seen: ids already read in this browser,
       or null on a first visit (then only the newest counts) */
    unseen(seen) {
      const loud = NOTES.filter((n) => !n.quiet);
      if (!Array.isArray(seen)) return loud.slice(0, 1);
      return loud.filter((n) => seen.indexOf(n.id) < 0);
    },
    /* New for 21 days from the date of a note that shows this key */
    isNew(key, today) {
      return NOTES.some((n) => {
        if (n.quiet || (n.show || []).indexOf(key) < 0) return false;
        const d = today - dayOf(n.date);
        return d >= 0 && d <= NEW_DAYS;
      });
    },
    newSince(key, today) {
      const n = NOTES.find((x) => !x.quiet && (x.show || []).indexOf(key) >= 0 && today - dayOf(x.date) >= 0 && today - dayOf(x.date) <= NEW_DAYS);
      return n ? n.date : '';
    },
    bannerText(unseen) {
      const n = (unseen || [])[0];
      if (!n) return '';
      const c = unseen.length;
      return 'Updated ' + dateLong(n.date) + ': ' + n.title + '. ' + c + ' change' + (c === 1 ? '' : 's') + ' since your last visit.';
    },
    noteId(date, title) { return String(date) + ':' + String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); },
    dateShort: dateShort, dateLong: dateLong, dayOf: dayOf,

    /* ------------------------------------------------------------------ search */
    match(q, text) {
      const stop = { a: 1, an: 1, the: 1, to: 1, how: 1, do: 1, i: 1, my: 1, of: 1, on: 1, in: 1, can: 1, is: 1, it: 1 };
      const words = String(q || '').toLowerCase().split(/[^a-z0-9₂%]+/).filter((x) => x && !stop[x]);
      if (!words.length) return false;
      const t = String(text || '').toLowerCase();
      return words.every((x) => t.indexOf(x.replace(/s$/, '')) >= 0);
    },
    /* the question's words (three letters or more) that are whole words of the text, a plural s aside */
    wordsIn(q, text) {
      const st = (x) => x.replace(/s$/, '');
      const t = String(text || '').toLowerCase().split(/[^a-z0-9₂%]+/).filter(Boolean).map(st);
      return String(q || '').toLowerCase().split(/[^a-z0-9₂%]+/).filter((x) => x.length > 2 && t.indexOf(st(x)) >= 0).length;
    },
    /* a phrase people use wins (typed whole, or a question of several words inside one); else every word of the
       question in the words, the name counting most */
    score(q, w) {
      const ql = String(q || '').trim().toLowerCase();
      if (!ql || !w) return 0;
      const several = /\s/.test(ql);
      if (w.find && String(w.find).toLowerCase().split(/\s*,\s*/).some((f) => f && (ql.indexOf(f) >= 0 || (several && f.indexOf(ql) >= 0)))) return 10 + 3 * H.wordsIn(q, w.label);
      if (!H.match(q, [w.label, w.does, w.find].join(' '))) return 0;
      return 1 + 3 * H.wordsIn(q, w.label);
    },
    /* every key with words in this app that answers q, best first */
    find(q, a) {
      a = a == null ? app() : a;
      const hits = [];
      Object.keys(W).forEach((k) => { const s = H.score(q, H.word(k, a)); if (s > 0) hits.push([k, s]); });
      hits.sort((x, y) => y[1] - x[1]);
      return hits.map((x) => x[0]);
    },
    findGuides(q, a) { return H.guidesFor(a).filter((g) => H.match(q, g.title + ' ' + (g.steps || []).map((s) => s.say).join(' '))); },
    findCaps(q, a) {
      const out = [];
      H.capsFor(a).forEach((g) => g.items.forEach((it) => { if (H.match(q, it.text + ' ' + (it.where || '') + ' ' + g.area)) out.push(Object.assign({ area: g.area }, it)); }));
      return out;
    },
    findNotes(q) { return NOTES.filter((n) => H.match(q, n.title + ' ' + n.text)); },

    /* ------------------------------------------------------------------ where a card goes */
    /* lines a text takes in a box this wide (13 px type) */
    lines(text, px) { const cpl = Math.max(10, Math.floor(px / 6.6)); return Math.max(1, Math.ceil(String(text || '').length / cpl)); },
    /* a box w wide and about h tall for a control at r ({ x, y, w, h, vw, vh }): below it, or above when there's no
       room, always inside the window. Beside a menu (m: the menu's box), never over its items. */
    place(r, w, h, m) {
      const gap = 10, pad = 12;
      w = Math.min(w, Math.max(120, r.vw - 2 * pad));
      if (m) {
        const right = m.x + m.w + gap, left = m.x - gap - w;
        const x = right + w <= r.vw - pad ? right : left >= pad ? left : Math.max(pad, Math.min(r.x, r.vw - w - pad));
        const y = Math.max(8, Math.min(r.y, r.vh - h - 8));
        return { top: y, left: x, width: w, above: false, beside: true };
      }
      const left = Math.max(pad, Math.min(Math.round(r.x + r.w / 2 - w / 2), r.vw - w - pad));
      const below = r.y + r.h + gap;
      if (below + h <= r.vh - 8 || r.y - gap - h < 8) return { top: Math.max(8, Math.min(below, r.vh - h - 8)), left: left, width: w, above: false, beside: false };
      return { top: r.y - gap - h, left: left, width: w, above: true, beside: false };
    },
    style(p) { return 'top:' + Math.round(p.top) + 'px;left:' + Math.round(p.left) + 'px;width:' + Math.round(p.width) + 'px'; },
    /* after each drawing (kit/core.js, componentDidUpdate; December 15): an item card is placed by a guess at its height
       (ITEMS.height), so one that comes out taller and runs past the window's bottom moves up into the window, as a card
       with room on neither side is placed (8 px from the edge). It is the card's own drawn height that counts. */
    fitDrawn(doc) {
      try {
        if (!doc || typeof window === 'undefined' || !window.innerHeight) return;
        const el = doc.querySelector('.itc');
        if (!el || !el.style || !el.style.top) return;
        const r = el.getBoundingClientRect(), vh = window.innerHeight;
        if (r.height > 0 && r.bottom > vh - 8) el.style.top = Math.max(8, Math.round(vh - r.height - 8)) + 'px';
      } catch (e) { /* no layout here (the boards' harness) */ }
    },

    /* ------------------------------------------------------------------ the practice copies (patch 2) */
    PAGE: PAGE, PRACTICE: PRACTICE,
    exerciseIds() { return EXS.map((x) => x.id); },
    exerciseOf(id) { return EXS.find((x) => x.id === id) || null; },
    /* an app's exercises, in the order they came */
    exercisesFor(a) { a = a == null ? app() : a; return EXS.filter((x) => (x.apps || []).indexOf(a) >= 0); },
    /* the sample person you practice as, from your Hub role (R-2) */
    practiceAs(role, a) {
      const r = String(role || '').trim().toLowerCase();
      a = a == null ? app() : a;
      if (r === 'cto' || r === 'ceo') return AS.top;
      if (r === 'lead') return a === 'sales' || a === 'orders' ? AS.bizLead : AS.lead;
      return AS.rest;
    },
    /* a live page's link to its practice copy, with a guide to start there; '' for the Usage page */
    practiceHref(a, guide) {
      a = a == null ? app() : a;
      if (PRACTICE.indexOf(a) < 0) return '';
      return 'practice/' + PAGE[a] + (guide ? '?guide=' + encodeURIComponent(guide) : '');
    },
    /* a practice copy's link back to the real app */
    realHref(a) { a = a == null ? app() : a; return PAGE[a] ? '../' + PAGE[a] : ''; },
    /* ?guide=<id> on a page's address: a guide this app has, or '' */
    guideParam(search, a) {
      const m = /[?&]guide=([^&#]*)/.exec(String(search || ''));
      if (!m) return '';
      let id = '';
      try { id = decodeURIComponent(m[1]); } catch (e) { return ''; }
      return H.guideOf(id, a) ? id : '';
    },

    /* ------------------------------------------------------------------ browser storage */
    /* prefix '' on the live pages, 'calm-practice:' on the practice copies (patch 2) */
    store(prefix, ls) {
      prefix = prefix || '';
      const get = () => { try { return ls !== undefined ? ls : (typeof window !== 'undefined' && window.localStorage) || null; } catch (e) { return null; } };
      return {
        get(k) { try { const s = get(); return s ? s.getItem(prefix + k) : null; } catch (e) { return null; } },
        set(k, v) { try { const s = get(); if (s) s.setItem(prefix + k, String(v)); } catch (e) { /* blocked: this visit only */ } },
        del(k) { try { const s = get(); if (s) s.removeItem(prefix + k); } catch (e) { /* blocked */ } }
      };
    },
    cardsOn(st) { return st.get('rd_help_cards') !== 'off'; },
    setCards(st, on) { if (on) st.del('rd_help_cards'); else st.set('rd_help_cards', 'off'); },
    /* the item cards' own switch (December 9, H-7): Settings › Appearance › Show a summary when resting on an item */
    itemsOn(st) { return st.get('rd_item_cards') !== 'off'; },
    setItems(st, on) { if (on) st.del('rd_item_cards'); else st.set('rd_item_cards', 'off'); },
    seenIds(st) {
      const raw = st.get('rd_help_seen');
      if (raw == null) return null;
      try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; }
    },
    markSeen(st, ids) {
      const now = H.seenIds(st) || [];
      (ids || []).forEach((id) => add(now, id));
      st.set('rd_help_seen', JSON.stringify(now));
      return now;
    },
    /* a guide in progress: { id, step, started }, kept for a day */
    guideSaved(st, nowMs) {
      const raw = st.get('rd_help_guide');
      if (raw == null) return null;
      let g = null;
      try { g = JSON.parse(raw); } catch (e) { g = null; }
      if (!g || typeof g.id !== 'string' || !isFinite(g.started) || nowMs - g.started > GUIDE_MS || nowMs < g.started) { st.del('rd_help_guide'); return null; }
      return { id: g.id, step: Math.max(0, Math.floor(Number(g.step) || 0)), started: g.started };
    },
    saveGuide(st, g) { if (g) st.set('rd_help_guide', JSON.stringify({ id: g.id, step: g.step, started: g.started })); else st.del('rd_help_guide'); },
    /* the exercises done on a practice copy, per app: rd_help_practice { <app>: [ids] } (the practice store) */
    exDone(st, a) {
      a = a == null ? app() : a;
      let v = null;
      try { v = JSON.parse(st.get('rd_help_practice') || 'null'); } catch (e) { v = null; }
      const ids = plain(v) && Array.isArray(v[a]) ? v[a] : [];
      return ids.filter((id) => typeof id === 'string' && !!H.exerciseOf(id));
    },
    saveEx(st, a, ids) {
      a = a == null ? app() : a;
      let v = null;
      try { v = JSON.parse(st.get('rd_help_practice') || 'null'); } catch (e) { v = null; }
      if (!plain(v)) v = {};
      if (ids && ids.length) v[a] = ids.slice(); else delete v[a];
      if (Object.keys(v).length) st.set('rd_help_practice', JSON.stringify(v)); else st.del('rd_help_practice');
    },

    /* ------------------------------------------------------------------ the page's hooks (kit/core.js) */
    mount(C) { if (typeof MODS !== 'undefined' && MODS.help && typeof MODS.help.mount === 'function') MODS.help.mount(C); }
  };
  return H;
})();

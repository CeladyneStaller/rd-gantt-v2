/* ============================================================================
   Calm kit: a newer version of the page (December 21: F-3, D-2 and D-7, claude/suite-audit.md).

   The live build puts version.json beside the pages (standalone.py): for each page its version, a hash of what the page is
   made of, and the day of its newest release note. A live page reads that file 20 seconds after it opens, every five
   minutes and when its tab comes back. When its own entry isn't its own version, the top bar shows New version
   (kit/part-newver.html), and the page loads the new one by itself once its tab has been in the background for 5 seconds,
   or hasn't been touched for 10 minutes (no click, key, scroll or pointer), and never
     - with something unsaved, open or being typed, or a message waiting to be read (busy)
     - while presenting, with the logic tree full screen, or in a guide
   It then opens where the person was: KEEP is what says where that is, kept in the tab's session storage (keep, back).
   No version file, or one without this page, changes nothing. The new page is fetched past the browser's cache first, and
   the reload waits until the server has it, so a page can't go round in circles while a publish is on its way; by itself it
   asks for the page once in five minutes.

     VER.start(C) / stop(C)   NET's boot and stop (live pages); the sample boards and the practice copies never start it
     VER.back(C)              after a page's first load: where the person was before a reload (NET)
     VER.vm(C)                the New version button (ui.nv), null when there is none
     VER.line(C)              which version this page is, for Settings and What's new (ui.ver); '' off the live pages
   Tested by test/version.js, and on the real pages by live/e2e.js.
   ========================================================================== */
const VER = (function () {
  const BUILD = '@@BUILD@@';             // standalone.py writes a live page's version here
  const FILE = 'version.json', KEY = 'rd_comeback';
  const FIRST_MS = 20000, EVERY_MS = 300000, TICK_MS = 15000, HIDDEN_MS = 5000, IDLE_MS = 600000, BACK_MS = 300000;
  const PAGES = { plan: 'planning_app.html', exec: 'execution_app.html', sales: 'sales_app.html', spec: 'product_designer.html', mine: 'my_projects.html', orders: 'orders_app.html', usage: 'usage_app.html' };
  let own = /^@@/.test(BUILD) ? '' : BUILD;

  /* where someone is in a page: what they picked, opened, filtered and sorted */
  const KEEP = ['divAll', 'divId', 'objId', 'fQuarter', 'fProduct', 'fOwner', 'sh_qAuto', 'tab', 'productId', 'modelId',
    'kr_open', 'gates_open', 'kb_sel', 'kb_bl', 'kb_narrow', 'kb_older', 'ord_filter', 'ord_kind', 'fmea_col', 'raid_sec', 'raid_done', 'step_graph', 'etb_view', 'etb_zoom', 'etb_off', 'etb_pan',
    'initm_open', 'review_sel', 'review_q', 'review_gb', 'review_open', 'review_gc',
    'f', 'group', 'focus', 'pst_col', 'ped_lncol', 'pg_active', 'pg_timeframe', 'pg_quarters', 'pg_showPaused', 'pg_showDropped', 'pg_hideTent', 'pg_hideMs', 'pg_labelw', 'pg_col', 'pg_level', 'pg_sel', 'pm_col',
    'mine_view', 'mine_q', 'mine_due', 'mine_text', 'mine_open', 'mine_depth', 'mine_tl', 'mine_team', 'mine_gb', 'mine_sort',
    'oa_page', 'oa_per', 'oa_show', 'oa_tkind', 'oa_cust', 'oa_text', 'oa_all', 'oa_stext', 'oa_sall', 'oa_open',
    'sspec_open', 'scomp_closed', 'ssub_closed', 'ssub_ownOpen', 'ssub_ownClosed', 'ssub_depClosed', 'ssub_prodClosed', 'sh_open',
    'us_page', 'us_person', 'us_app', 'us_per', 'us_filter', 'us_q', 'us_allSheets', 'us_allNever'];
  /* a value being typed in place, wherever it is */
  const TYPING = ['kpi_ed', 'kr_cell', 'mine_edit', 'oa_cell', 'ped_rec', 'gates_ren', 'ssub_edit', 'step_edit'];
  /* panels whose draft lives in the page, not in the sheet, so sheetDirty can't see it */
  const DRAFTS = { 'gates.revise': 1, 'plk.rv': 1, 'gates.rtgt': 1, 'gates.rdet': 1 };

  function now() { return Date.now(); }
  function hidden() { try { return document.visibilityState === 'hidden'; } catch (e) { return false; } }

  /* ------------------------------------------------------------ is there a newer one? */
  async function check(C) {
    const v = C.ver;
    if (!v || v.asking || !own) return;
    v.asking = true;
    v.asked = now();
    try {
      const r = await window.fetch(FILE + '?t=' + v.asked, { cache: 'no-store' });
      const d = r && r.ok ? await r.json() : null, x = d && typeof d === 'object' ? d[PAGES[APP]] : null;
      if (!x || !x.v || C.ver !== v) return;
      v.ok = true;
      if (x.v === own) { if (C.state.nv) C.setState({ nv: null }); return; }
      if (C.state.nv && C.state.nv.v === x.v) return;
      let at = null;
      try { const t = Date.parse(r.headers.get('last-modified') || ''); at = isFinite(t) ? t : null; } catch (e) { at = null; }
      C.setState({ nv: { v: String(x.v), day: String(x.day || ''), at: at } });
      v.tried = 0;
      settle(C);
    } catch (e) { /* offline, or no such file: nothing changes */ } finally { v.asking = false; }
  }

  /* ------------------------------------------------------------ may it load now? */
  /* what would be lost: in words, '' when nothing would. The button waits for it too */
  function unsaved(C) {
    const S = C.state, sv = S.save || {};
    if (!S.ro && LIVE && NET.unsaved(C)) return sv.state === 'offline' || sv.state === 'error' ? 'Some of your changes aren’t saved yet. It can load once they are.' : 'Your latest change is still being saved. It can load in a moment.';
    if ((S.sheets || []).some((s) => DRAFTS[s.kind] || C.sheetDirty(s))) return 'The open panel has changes that aren’t saved. Save or close it first.';
    if (TYPING.some((k) => !!S[k])) return 'You’re changing a value. Finish it first.';
    return '';
  }
  /* what stops it loading by itself: anything unsaved, open, typed or unread */
  function busy(C) {
    const S = C.state;
    if (unsaved(C) || (S.sheets || []).length || S.dlg || S.pex_o || (S.menu && S.menu !== 'ui.nv') || (S.notices || []).length || S.present || S.etb_full || S.help_guide || S.help_ex || S.q || (S.cl && S.cl.on)) return true;
    let el = null;
    try { el = document.activeElement; } catch (e) { el = null; }
    return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '') || !!el.isContentEditable) && !(el.tagName === 'INPUT' && /^(checkbox|radio|button)$/.test(el.type || '')) && !(el.tagName === 'SELECT' && hidden());
  }
  function settle(C) {
    const v = C.ver;
    if (!v || !C.state.nv || v.going) return;
    const away = hidden() && v.hid > 0 && now() - v.hid >= HIDDEN_MS, idle = now() - v.seen >= IDLE_MS;
    /* asked for once in EVERY_MS: it is the whole page, and the file can be out before the page it names is */
    if ((away || idle) && !busy(C) && now() - (v.tried || 0) >= EVERY_MS) { v.tried = now(); return go(C, false); }
  }

  /* ------------------------------------------------------------ loading it */
  function path() { return window.location.pathname + window.location.search; }
  async function go(C, asked) {
    const v = C.ver, nv = C.state.nv;
    if (!v || !nv || v.going) return false;
    if (asked && unsaved(C)) { C.toast(unsaved(C), 'info'); return false; }
    v.going = true;
    if (asked) C.setState({ nv: Object.assign({}, nv, { going: true }) });
    let left = false;
    try {
      const r = await window.fetch(path(), { cache: 'reload' }), text = r && r.ok ? await r.text() : '';
      if (text.indexOf("'" + nv.v + "'") < 0) { if (asked) C.toast(text ? 'The new version isn’t on the server yet. Try again in a minute.' : 'The new version couldn’t be loaded. Try again in a minute.', 'info'); return false; }
      if (asked ? unsaved(C) : busy(C)) return false;      // something was changed or opened meanwhile
      keep(C);
      left = true;
      window.location.reload();
      return true;
    } catch (e) {
      if (asked) C.toast('The new version couldn’t be loaded. Check the connection and try again.', 'err');
      return false;
    } finally {
      v.going = left;
      if (asked && !left && C.state.nv) C.setState({ nv: Object.assign({}, C.state.nv, { going: false }) });
    }
  }
  function keep(C) {
    const s = {};
    KEEP.forEach((k) => { if (C.state[k] !== undefined) s[k] = C.state[k]; });
    let y = 0;
    try { y = Math.round(window.scrollY || 0); } catch (e) { y = 0; }
    try { window.sessionStorage.setItem(KEY, JSON.stringify({ app: APP, at: now(), y: y, s: s })); } catch (e) { /* no storage: it opens as a fresh page does */ }
  }
  /* after a reload of this page's own: the view the person had. true when there was one */
  function back(C) {
    let b = null;
    try { b = JSON.parse(window.sessionStorage.getItem(KEY) || 'null'); window.sessionStorage.removeItem(KEY); } catch (e) { b = null; }
    if (!b || b.app !== APP || !b.s || !(now() - b.at < BACK_MS)) return false;
    const s = {};
    KEEP.forEach((k) => { if (Object.prototype.hasOwnProperty.call(b.s, k)) s[k] = b.s[k]; });
    C.setState(s);
    if (b.y) [80, 400, 1200].forEach((ms) => setTimeout(() => { try { if (Math.abs((window.scrollY || 0) - b.y) > 2 && (ms === 80 || (window.scrollY || 0) < 2)) window.scrollTo(0, b.y); } catch (e) { /* stays at the top */ } }, ms));
    return true;
  }

  /* ------------------------------------------------------------ the page's clock */
  function start(C) {
    if (C.ver || !own || typeof window.fetch !== 'function') return;
    const v = C.ver = { seen: now(), hid: hidden() ? now() : 0, asked: 0, ok: false, going: false, asking: false, first: null, tick: null, on: null, acts: ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] };
    const touch = () => { v.seen = now(); };
    const vis = () => {
      if (hidden()) { v.hid = now(); setTimeout(() => settle(C), HIDDEN_MS + 200); return; }
      v.hid = 0;
      v.seen = now();
      check(C);
    };
    v.on = { touch: touch, vis: vis };
    v.acts.forEach((k) => window.addEventListener(k, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', vis);
    v.first = setTimeout(() => check(C), FIRST_MS);
    v.tick = setInterval(() => { if (now() - (v.asked || v.seen) >= EVERY_MS) check(C); settle(C); }, TICK_MS);
  }
  function stop(C) {
    const v = C.ver;
    if (!v) return;
    clearTimeout(v.first);
    clearInterval(v.tick);
    v.acts.forEach((k) => window.removeEventListener(k, v.on.touch, { capture: true }));
    document.removeEventListener('visibilitychange', v.on.vis);
    C.ver = null;
  }

  /* ------------------------------------------------------------ words */
  function today(t) { const a = new Date(t), b = new Date(now()); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function dayOf(iso) { const d = F.fromIso(iso); return d == null ? '' : F.dayAuto(d, F.fromIso(isoOf(now()))); }
  function isoOf(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ownDay() { const n = typeof HELP_NOTES !== 'undefined' && Array.isArray(HELP_NOTES) && HELP_NOTES[0]; return n ? String(n.id || '').slice(0, 10) : ''; }
  function published(nv) {
    if (nv.at) return 'Published ' + (today(nv.at) ? 'today' : dayOf(isoOf(nv.at))) + ' at ' + new Date(nv.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ');
    return nv.day && nv.day !== ownDay() && dayOf(nv.day) ? 'From ' + dayOf(nv.day) : 'Published since this page was opened';
  }
  function vm(C) {
    const nv = C.state.nv;
    if (!nv) return null;
    const open = C.isMenu('ui.nv'), wait = open ? unsaved(C) : '', mine = dayOf(ownDay());
    return {
      open: open, cls: 'btn sm nv-btn' + (open ? ' on' : ''), toggle: () => C.toggleMenu('ui.nv'),
      out: published(nv) + (mine ? '. This page is from ' + mine + '.' : '.'),
      hasWait: !!wait, wait: wait, off: !!wait || !!nv.going, label: nv.going ? 'Loading…' : 'Load it now', load: () => go(C, true)
    };
  }
  function line(C) {
    if (!own) return '';
    const mine = dayOf(ownDay());
    return 'This page is the version ' + (mine ? 'from ' + mine + ' (' + own + ')' : own) + (C.state.nv ? '. A newer one is out: New version, at the top, loads it.' : C.ver && C.ver.ok ? ', the newest.' : '.');
  }

  return { start: start, stop: stop, check: check, settle: settle, go: go, keep: keep, back: back, busy: busy, unsaved: unsaved, vm: vm, line: line, KEEP: KEEP, PAGES: PAGES,
    own: (x) => { if (x !== undefined) own = x; return own; } };
})();

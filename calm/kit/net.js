/* ============================================================================
   Calm kit: the broker connection (live builds only; LIVE is false on the canvas and in the tests).

   Today's apps' contract, unchanged:
     GET  /state/{id}            -> { doc, etag, version }          404: no document yet
     GET  /state/{id}/version    -> { version, etag }               polled every 25 s
     PUT  /state/{id}  { doc, client }   If-Match: <etag> ("0" for a new document); 412 if someone saved first
     GET  /roster   GET /analysis   GET|PATCH /prefs/{email}
     /backups/…     the nightly copies, for the CTO and the CEO (mods/bak)
     GET  /who     /activity/…     who is signed in, whether the rules are on, and the history (December 22; kit/who.js)
     GET  /scores                  every score as each night ended (December 23; mods/trend)
   A save also carries the person's Hub sign-in and which page it is (WHO.head, WHO.body), once /who has answered. The broker
   can refuse it for want of a sign-in (401 signin) or for a change this person may not make (403 rule: WHO.undo).
   Every call sends Authorization: Bearer <rd_broker_token>. `client` names this build so the broker can
   turn away pages that predate it (an old tab still open after the update).

   What an app loads and may save comes from its shell's APP_LIVE_PLAN(C). Modules never talk to the
   broker: they change C.D through C.mutate, and NET saves every writable document whose content changed
   (a whole-document PUT, like today) 0.7 s after the last change and within 2.5 s while editing.
   A refused save (412), since December 21 (safe saving, D-1 and D-5): whatever the document, this page's unsaved
   changes are replayed on what the others saved, a step at a time, and saved again (SAFE.merge). Nothing is dropped
   without a word: what couldn't go in, and what replaced someone else's value, is told once the save has landed
   (SAFE.tell). The steps come from mark(), which C.mutate calls before each change: the versions between the last one
   the broker had and the one on screen (reg[id].log). Before this, only the portfolio and the orders merged, and any
   other document reloaded and dropped what wasn't saved (the October 14 rule).
   A dropped connection keeps unsaved changes in the page and retries; closing the page with unsaved
   changes asks first. A load that fails for a passing reason (offline, a 5xx) tries again by itself.
   A save the broker got and its storage (JSONBin) didn't take is said for what it is, not as being offline (December 27:
   storage()); it stays in the page and is tried again at every poll.
   The first load asks for the documents this app read last time in this browser at the same time as the plan that lists
   them (December 27), and for the person's own settings: nearly always the same ones, and one round trip less.

   Shell hooks (all optional):
     APP_LIVE_PLAN(C) -> { roster, prefs, autoPass, createPortfolio, docs(P) -> [ids], writable(id) -> bool,
                           quiet(id) -> bool }
                                createPortfolio: with no portfolio on the broker, load a blank one (Planning)
                                quiet: a document whose changes the poll takes in without "Updated from another editor."
     APP_LIVE_READY(C, url)     after a load; `url` (the page's parameters, lower-case keys) on the first
                                successful load only, null after that
     APP_LIVE_STATUS(C, s)      s = { phase, status } with phase 'loading' | 'ok' | 'notoken' | 'badtoken' |
                                'noportfolio' | 'fail' | 'offline' | 'outdated'
     APP_LIVE_NOTICE(C, tone, text)   conflicts and other editors' changes (default: a toast)
     APP_PREFS_READY(C)         after /prefs answers for the signed-in person (plan.prefs): C.D.prefs holds every
                                area the broker keeps for them (November 18: Orders' saved views, area ordersApp;
                                December 7: the years Planning's Gantt grid offers, area planning)
   ========================================================================== */
const NET = (function () {
  const BROKER = 'https://web-production-b17a2.up.railway.app';
  const CLIENT = 'calm-2';   // December 21 (safe saving): the broker turns the pages before it away, once, so no old tab writes over the new records
  const TOKEN_KEY = 'rd_broker_token';
  const POLL_MS = 25000, DEBOUNCE_MS = 700, MAXWAIT_MS = 2500;
  const STEP_MS = 120;     // changes closer together than this are one step (a slider being dragged)
  const LOG_MAX = 40;      // unsaved versions kept for one document; past it, every other one of the older half goes
  const TURNS = 6;         // how many times in a row a save merges with ones that keep getting in first
  /* a read the broker hasn't answered in 20 s is given up as a dropped connection (December 17, W-5 A: before this a
     stuck request waited on the browser for good), so the page's own retries and the load card's Try again can go on.
     Writes keep waiting: a save given up on could still land, and its retry would then meet its own change */
  const TIMEOUT_MS = 20000;
  const warned = {};

  function warnOnce(t) { if (warned[t]) return; warned[t] = 1; try { console.warn('[calm] ' + t); } catch (e) { /* no console */ } }
  function token() { try { return String(window.localStorage.getItem(TOKEN_KEY) || '').trim(); } catch (e) { return ''; } }
  function storeToken(t) {
    try { if (t) window.localStorage.setItem(TOKEN_KEY, t); else window.localStorage.removeItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
  }
  function enc(id) { return encodeURIComponent(id); }
  function kindOf(id) { return id === 'portfolio' ? 'portfolio' : id === 'orders' ? 'orders' : /^SPEC-/.test(id) ? 'spec' : 'exec'; }
  function divOf(id) { return String(id).replace(/^(EXEC|BIZ|SPEC)-/, ''); }
  function getObj(C, id) { const D = C.D; return id === 'portfolio' ? D.portfolio : id === 'orders' ? D.orders : kindOf(id) === 'spec' ? (D.spec || {})[id] : (D.docs || {})[id]; }
  function setObj(C, id, o) {
    const D = C.D;
    if (id === 'portfolio') D.portfolio = o;
    else if (id === 'orders') D.orders = o;
    else if (kindOf(id) === 'spec') { D.spec = D.spec || {}; D.spec[id] = o; }
    else { D.docs = D.docs || {}; D.docs[id] = o; }
    D.version = (D.version || 0) + 1;
  }
  function plan(C) {
    const p = typeof APP_LIVE_PLAN === 'function' ? APP_LIVE_PLAN(C) : null;
    return Object.assign({ roster: true, prefs: false, autoPass: false, createPortfolio: false, docs: () => [], writable: () => false }, p || {});
  }
  function now() { return Date.now(); }

  /* ------------------------------------------------------------ the wire */
  /* every failure names its request (err.method, err.path: the load card's Details). opts.watch: the load this request
     belongs to, whose requests NET.restart drops (err.aborted); a read with no answer in TIMEOUT_MS counts as a
     dropped connection (err.offline, err.timeout) */
  async function call(method, path, body, ifMatch, opts) {
    const headers = { Authorization: 'Bearer ' + token() };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (ifMatch != null) headers['If-Match'] = String(ifMatch);
    if (opts && opts.headers) Object.assign(headers, opts.headers);
    const named = (err) => { err.method = method; err.path = path; return err; };
    let ctl = null;
    try { ctl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { ctl = null; }
    let cut = null;
    const stopped = new Promise((ok, no) => { cut = no; });
    stopped.catch(() => {});
    const stop = (why) => {
      try { if (ctl) ctl.abort(); } catch (e) { /* already done */ }
      const err = named(new Error(why));
      if (why === 'timeout') { err.offline = true; err.timeout = true; } else err.aborted = true;
      cut(err);
    };
    const timer = method === 'GET' ? setTimeout(() => stop('timeout'), TIMEOUT_MS) : null;
    const watch = opts && opts.watch;
    if (watch) watch.stops.add(stop);
    const work = (async () => {
      let res;
      try {
        res = await fetch(BROKER + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', keepalive: !!(opts && opts.keepalive), signal: ctl ? ctl.signal : undefined });
      } catch (e) {
        const err = named(new Error('offline'));
        err.offline = true;
        throw err;
      }
      if (res.status === 404 && method === 'GET' && /^\/state\/[^/]+$/.test(path)) return null;
      if (opts && opts.file && res.ok) return res.blob();
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) {
        const err = named(new Error('HTTP ' + res.status));
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    })();
    work.catch(() => {});
    try { return await Promise.race([work, stopped]); } finally {
      if (timer) clearTimeout(timer);
      if (watch) watch.stops.delete(stop);
    }
  }
  function transient(e) { return !!(e && (e.offline || !e.status || e.status >= 500)); }

  /* ------------------------------------------------------------ status and notices */
  function status(C, phase, code, extra) {
    const s = Object.assign({ phase: phase, status: code || null }, extra || {});
    C.net.phase = phase;
    if (typeof APP_LIVE_STATUS === 'function') APP_LIVE_STATUS(C, s);
    else if (phase === 'notoken') C.toast('No broker token in this browser yet. Open this app from the Hub, or add the token in Settings.', 'info');
    else if (phase === 'badtoken') C.toast('The broker didn’t accept the token. Check it in Settings.', 'err');
    else if (phase === 'fail') C.toast('Load failed (' + (code || 'error') + ').', 'err');
    else if (phase === 'offline') C.toast('Couldn’t reach the broker. Check your connection; this page keeps trying.', 'err');
    else if (phase === 'outdated') C.toast('This page is out of date. Reload it to keep working.', 'err');
  }
  function notice(C, tone, text) {
    if (typeof APP_LIVE_NOTICE === 'function') APP_LIVE_NOTICE(C, tone, text);
    else C.toast(text, tone === 'bad' ? 'err' : tone === 'ok' ? 'ok' : 'info');
  }
  function setSave(C, state, extra) {
    C.setState({ save: Object.assign({ state: state, at: now() }, extra || {}) });
  }

  /* ------------------------------------------------------------ documents */
  function repair(C, id, doc) {
    const kind = kindOf(id);
    if (kind === 'portfolio') REPAIR.portfolio(doc);
    else if (kind === 'orders') REPAIR.orders(doc);
    else if (kind === 'spec') REPAIR.spec(doc);
    else REPAIR.exec(doc);
  }
  /* put a document read from the broker into C.D and the registry. Gates at target are passed here
     (Execution and Sales, writable documents), and that counts as a change to save. A full load passes
     them once every document is in (passOnLoad), since a pulled target reads the other documents. */
  function install(C, id, resp, p, reg, passLater) {
    const kind = kindOf(id);
    const doc = resp && resp.doc && typeof resp.doc === 'object' && !Array.isArray(resp.doc) ? resp.doc : REPAIR.blank(kind);
    repair(C, id, doc);
    const base = JSON.stringify(doc);
    const writable = !!p.writable(id);
    if (!passLater && kind === 'exec' && p.autoPass && writable && !C.state.ro && REPAIR.autoPass(doc, divOf(id), C.D.portfolio, C.D.today, C.D.spec) && C.net) C.net.sinceSave = true;
    setObj(C, id, doc);
    reg[id] = { id: id, kind: kind, writable: writable, etag: resp ? String(resp.etag) : '0', version: resp ? Number(resp.version) || 0 : 0, base: base, log: [], missing: !resp };
    return doc;
  }
  function passOnLoad(C, id, p) {
    const doc = getObj(C, id);
    if (!doc || kindOf(id) !== 'exec' || !p.autoPass || !p.writable(id) || C.state.ro) return;
    if (REPAIR.autoPass(doc, divOf(id), C.D.portfolio, C.D.today, C.D.spec)) {
      C.D.version = (C.D.version || 0) + 1;      // a passed gate changes what other documents' pulled targets read
      if (C.net) C.net.sinceSave = true;
    }
  }
  function adopt(C, id, resp) {
    const n = C.net;
    install(C, id, resp, n.plan, n.reg);
  }
  /* every writable document whose content differs from what the broker has */
  function dirty(C) {
    const n = C.net;
    if (!n || !n.loaded) return [];
    const p = n.plan;
    const D = C.D;
    /* a document a module created after the load (a new division's first document): saved from its next change */
    [['docs', D.docs || {}], ['spec', D.spec || {}]].forEach((pair) => {
      Object.keys(pair[1]).forEach((id) => {
        if (n.reg[id] || !pair[1][id]) return;
        n.reg[id] = { id: id, kind: kindOf(id), writable: !!p.writable(id), etag: '0', version: 0, base: JSON.stringify(pair[1][id]), log: [], missing: true };
      });
    });
    const out = [];
    Object.keys(n.reg).forEach((id) => {
      const r = n.reg[id];
      const o = getObj(C, id);
      if (!o) return;
      const s = JSON.stringify(o);
      if (s === r.base) return;
      if (!r.writable) { warnOnce('a change to ' + id + ' was not saved: this app does not write that document'); return; }
      out.push({ id: id, json: s });
    });
    return out;
  }

  /* ------------------------------------------------------------ loading */
  function urlParams() {
    const out = {};
    try { new URLSearchParams(window.location.search || '').forEach((v, k) => { out[String(k).toLowerCase()] = v; }); } catch (e) { /* no URL */ }
    return out;
  }
  /* ?token= is saved in this browser and removed from the address bar, as today */
  function takeUrlToken() {
    try {
      const u = new URL(window.location.href);
      let t = null;
      const drop = [];
      u.searchParams.forEach((v, k) => { if (String(k).toLowerCase() === 'token') { t = v; drop.push(k); } });
      if (t == null) return;
      storeToken(String(t).trim());
      drop.forEach((k) => u.searchParams.delete(k));
      const q = u.searchParams.toString();
      window.history.replaceState(window.history.state, '', u.pathname + (q ? '?' + q : '') + u.hash);
    } catch (e) { /* no history API */ }
  }
  async function loadRoster(C, watch) {
    try {
      const r = await call('GET', '/roster', undefined, null, { watch: watch });
      const users = ((r && r.users) || []).filter((u) => u && typeof u.email === 'string').map((u) => {
        const email = u.email.trim().toLowerCase();
        return {
          email: email,
          disabled: !!u.disabled,
          name: typeof u.name === 'string' && u.name.trim() ? u.name.trim() : '',
          orgRole: typeof u.orgRole === 'string' ? u.orgRole.trim().toLowerCase() : '',
          leadOf: Array.isArray(u.leadOf) ? u.leadOf : [],
          leadUnits: Array.isArray(u.leadUnits) ? u.leadUnits : [],
          leadDivisions: Array.isArray(u.leadDivisions) ? u.leadDivisions : []
        };
      });
      C.D.roster = { users: users };
    } catch (e) {
      if (e.status === 401 || e.aborted) throw e;
      warnOnce('the roster could not be read (' + (e.status || 'offline') + '); names and roles fall back to the Hub sign-in');
    }
  }
  /* one load at a time; a load asked for meanwhile (a new token, say) runs right after */
  async function load(C) {
    const n = C.net;
    if (n.loading) { n.again = true; return; }
    n.loading = true;
    clearTimeout(n.retry);
    n.retry = null;
    try { await loadOnce(C); } finally { n.loading = false; }
    if (n.again) { n.again = false; return load(C); }
  }
  /* a load that failed for a passing reason (offline, a 5xx) tries again: 5 s, 10 s, 20 s … up to a minute */
  function retryLoad(C) {
    const n = C.net;
    n.retryMs = Math.min(60000, n.retryMs ? n.retryMs * 2 : 5000);
    n.retryAt = now() + n.retryMs;   // the load card counts down to it
    n.retry = setTimeout(() => { n.retry = null; n.retryAt = 0; if (!n.loaded) load(C); }, n.retryMs);
  }
  /* the logo at the top left builds while a load runs on a page that has data (W-3 B), and while an offline page
     checks the broker; a load someone asked for also says so in the top bar ("Updating the plan") */
  function busy(C, p) {
    const cur = C.state.netBusy || {};
    const next = Object.assign({}, cur, p);
    if (!!cur.load === !!next.load && !!cur.asked === !!next.asked && !!cur.check === !!next.check) return;
    C.setState({ netBusy: { load: !!next.load, asked: !!next.asked, check: !!next.check } });
  }
  /* a document's division, for the card's "Loading divisions · 2 of 3": EXEC-, BIZ- and SPEC- documents */
  function divKey(id) { return /^(EXEC|BIZ|SPEC)-/.test(String(id)) ? divOf(id) : ''; }
  async function loadOnce(C) {
    const n = C.net;
    n.plan = plan(C);
    stopPoll(C);
    const first = !n.loaded;   // nothing loaded yet: the load card shows it; on a page with data, the top-left logo
    const asked = !!n.asked;
    n.asked = false;
    const watch = n.watch = { stops: new Set() };
    if (!token()) { n.loaded = false; status(C, 'notoken'); LOAD.fail(C, 'notoken'); C.bump(); return; }
    WHO.ask(C, { watch: watch });   // beside the load, never in its way: the page takes the answer in when it comes
    if (first) LOAD.starting(C); else busy(C, { load: true, asked: asked });
    status(C, 'loading');
    try {
      /* the roster and the portfolio at the same time (December 9, claude/performance-audit.md): one round trip, not
         two. The roster still lands first and decides first: a 401 there stops the load as before */
      const read = (id) => { const p = call('GET', '/state/' + enc(id), undefined, null, { watch: watch }); p.catch(() => {}); return p; };   // awaited below; the catch only keeps a failure from showing as unhandled meanwhile
      const rosterP = n.plan.roster ? loadRoster(C, watch) : Promise.resolve();
      const portfolioP = read('portfolio');
      const early = {};
      if (first) lastIds().forEach((id) => { early[id] = read(id); });
      /* the person's own settings beside them: in time for the first drawing when they are in before the documents, and never waited for */
      const me = first && n.plan.prefs ? viewerEmail(C) : '';
      const mine = me ? call('GET', '/prefs/' + enc(me), undefined, null, { watch: watch }) : null;
      if (mine) mine.catch(() => {});   // pullPrefs awaits it below
      if (typeof TR !== 'undefined') TR.ask(C, { watch: watch });   // the scores of the nights before (mods/trend, December 23): after those two, never waited for, usually in with the documents
      await rosterP;
      if (first) LOAD.step(C, 'plan');
      const pr = await portfolioP;
      /* no portfolio yet: only Planning starts one (a blank plan, created by its first save with If-Match "0") */
      if (!pr && !n.plan.createPortfolio) { n.loaded = false; status(C, 'noportfolio'); LOAD.fail(C, 'noportfolio', 404); busy(C, { load: false }); C.bump(); return; }
      /* read everything first, then swap it in: a load that fails halfway leaves the page as it was */
      const view = pr && pr.doc && typeof pr.doc === 'object' && !Array.isArray(pr.doc) ? JSON.parse(JSON.stringify(pr.doc)) : REPAIR.blank('portfolio');
      REPAIR.portfolio(view);
      const ids = K.uniq((n.plan.docs(view) || []).filter((id) => id && id !== 'portfolio'));
      /* the card counts the documents in, and the divisions that have all of theirs */
      const divs = K.uniq(ids.map(divKey).filter(Boolean));
      const left = {};
      ids.forEach((id) => { const d = divKey(id); if (d) left[d] = (left[d] || 0) + 1; });
      let docsIn = 0;
      const tally = (id) => {
        if (!first) return;
        docsIn++;
        const d = divKey(id);
        if (d) left[d]--;
        LOAD.progress(C, docsIn, ids.length, divs.filter((x) => !left[x]).length, divs.length);
      };
      if (first) LOAD.progress(C, 0, ids.length, 0, divs.length);
      const got = await Promise.all(ids.map((id) => (early[id] || read(id)).then((r) => { tally(id); return { id: id, r: r }; })));
      keepIds(ids);
      const reg = {};
      install(C, 'portfolio', pr, n.plan, reg);
      got.forEach((x) => install(C, x.id, x.r, n.plan, reg, true));
      got.forEach((x) => passOnLoad(C, x.id, n.plan));
      n.reg = reg;
      n.loaded = true;
      n.lastLoad = now();
      n.offline = false;
      if (typeof C.liveRoster === 'function') C.liveRoster();
      n.retryMs = 0;
      if (typeof APP_LIVE_READY === 'function') APP_LIVE_READY(C, n.urlUsed ? null : n.url);   // the page's parameters apply once
      USAGE.opened();   // once a page: the first load that worked (kit/usage.js)
      n.urlUsed = true;
      n.retryAt = 0;
      C.setState({ sim: Object.assign({}, C.state.sim, { offline: false }), save: { state: 'saved', at: now() }, rev: (C.state.rev || 0) + 1 });
      /* the page says it is loaded (a first load's words wait for the card to leave: LOAD.hold), then the card goes */
      status(C, pr ? 'ok' : 'noportfolio', null, { first: first });
      if (first) VER.back(C);   // reloaded for a newer version: the view the person had (kit/version.js)
      if (first) LOAD.done(C); else busy(C, { load: false, asked: false });
      if (dirty(C).length && !C.state.ro) schedule(C);
      startPoll(C);
      if (n.plan.prefs) pullPrefs(C, viewerEmail(C) === me ? mine : null);
    } catch (e) {
      /* Try again dropped this load's requests (NET.restart): the next load is already on its way */
      if (e && e.aborted) return;
      /* a reload that fails keeps what the page had, unsaved changes included, and goes on polling and saving */
      const had = n.loaded;
      const phase = e.status === 401 ? 'badtoken' : transient(e) && !e.status ? 'offline' : 'fail';
      /* the page's own next try first, so the card can count down to it */
      if (!had && e.status !== 401 && transient(e)) retryLoad(C);
      status(C, phase, phase === 'badtoken' ? 401 : phase === 'fail' ? e.status || null : null);
      if (had) {
        busy(C, { load: false, asked: false });
        if (transient(e) && !e.status) goOffline(C);
        startPoll(C);
        if (dirty(C).length && !C.state.ro) schedule(C);
      } else {
        n.loaded = false;
        LOAD.fail(C, phase, e.status || null, e);
      }
      C.bump();
    }
  }
  /* the documents this app loaded last time in this browser, but the plan, which every load asks for: their names only */
  const IDS_KEY = 'rd_docs_' + (typeof APP !== 'undefined' ? APP : 'exec'), IDS_MAX = 40;
  function lastIds() {
    try { return K.uniq(JSON.parse(window.localStorage.getItem(IDS_KEY)).filter((x) => typeof x === 'string' && x && x !== 'portfolio')).slice(0, IDS_MAX); } catch (e) { return []; }   // none kept, not a list, storage blocked
  }
  function keepIds(ids) { try { window.localStorage.setItem(IDS_KEY, JSON.stringify(ids)); } catch (e) { /* storage blocked: the next load asks after the plan, as before */ } }
  /* documents the plan lists that the page doesn't have: a division added in Planning since the load, or one
     whose read failed. Asked on every poll; returns how many it loaded. */
  async function loadNew(C) {
    const n = C.net;
    const ids = K.uniq((n.plan.docs(C.D.portfolio) || []).filter((id) => id && id !== 'portfolio' && !n.reg[id]));
    let added = 0;
    for (let i = 0; i < ids.length; i++) {
      try { const r = await call('GET', '/state/' + enc(ids[i])); install(C, ids[i], r, n.plan, n.reg); added++; } catch (e) { if (transient(e)) break; }
    }
    return added;
  }

  /* ------------------------------------------------------------ saving */
  function schedule(C) {
    const n = C.net;
    if (!n || !n.loaded) return;
    clearTimeout(n.debounce);
    n.debounce = setTimeout(() => flush(C), DEBOUNCE_MS);
    if (!n.maxWait) n.maxWait = setTimeout(() => flush(C), MAXWAIT_MS);
  }
  /* the steps between saves: C.mutate calls this before each change, so what was done just before it is a version of its
     own. With nothing unsaved there is nothing to keep, which is most of the time */
  function mark(C) {
    const n = C.net;
    if (!n || !n.loaded || !n.sinceSave) return;
    const at = now();
    if (at - (n.stepAt || 0) < STEP_MS) { n.stepAt = at; return; }
    n.stepAt = at;
    dirty(C).forEach((x) => keep(n.reg[x.id], x.json));
  }
  function keep(r, json) {
    r.log = r.log || [];
    if (json === (r.log.length ? r.log[r.log.length - 1] : r.base)) return;
    r.log.push(json);
    if (r.log.length > LOG_MAX) { const h = LOG_MAX / 2; r.log = r.log.filter((x, i) => i >= h || i % 2 === 1); }
  }
  /* the broker has this version now: the steps up to it are done with */
  function landed(r, json) {
    const i = (r.log || []).lastIndexOf(json);
    r.log = i >= 0 ? r.log.slice(i + 1) : [];
    r.base = json;
  }
  function changed(C) {
    const n = C.net;
    if (!n || !n.loaded || C.state.ro) return;
    n.back = C.backAt === C.D.version && (n.back || !n.sinceSave);   // nothing in this save but what was put back from the history
    n.sinceSave = true;
    if (n.offline) setSave(C, 'offline', { pending: true });
    else setSave(C, 'saving');
    schedule(C);
  }
  function flush(C) {
    const n = C.net;
    if (!n) return Promise.resolve(true);
    clearTimeout(n.debounce);
    clearTimeout(n.maxWait);
    n.debounce = n.maxWait = null;
    n.queue = n.queue.then(() => saveAll(C)).catch((e) => { try { console.error('[calm] save failed', e); } catch (x) { /* no console */ } return false; });
    return n.queue;
  }
  async function saveAll(C) {
    const n = C.net;
    /* a read-only page writes nothing, but changes made before the person turned it read-only (Settings' preview,
       Planning's present mode) still save: sinceSave is only ever set while the page was editable (December 8: the
       random walk left one "Saving…" for good) */
    if (!n.loaded || (C.state.ro && !n.sinceSave)) return true;
    let list = dirty(C);
    /* a closed objective's records never change under it, whatever tried (safe saving, D-3): put back before saving */
    if (list.length && SAFE.hold(C, list.filter((x) => kindOf(x.id) === 'exec').map((x) => ({ id: x.id, base: n.reg[x.id].base, steps: n.reg[x.id].log })))) { C.bump(); list = dirty(C); }
    if (!list.length) { if (!n.offline) setSave(C, 'saved'); n.sinceSave = false; return true; }
    /* every change should come through C.mutate; a document that changed without one is a bug to find
       (a view sorting a stored list in place, say). It is still saved: data is never dropped silently. */
    if (!n.sinceSave) warnOnce('saving ' + list.map((x) => x.id).join(', ') + ' although nothing called C.mutate since the last save');
    setSave(C, 'saving');
    for (let i = 0; i < list.length; i++) {
      const r = await saveOne(C, list[i]);
      if (r === 'stop') return false;
    }
    WHO.tell(C);   // what a rule turned down in this round, whatever document it was in, in one message
    if (dirty(C).length) { schedule(C); return false; }
    n.sinceSave = n.back = false;
    setSave(C, 'saved');
    return true;
  }
  /* the one PUT every save goes through: the document, this build, the page, and the person's sign-in */
  function send(C, id, json, etag) { return call('PUT', '/state/' + enc(id), Object.assign({ doc: JSON.parse(json), client: CLIENT }, WHO.body(C)), etag || '0', { headers: WHO.head(C) }); }
  async function saveOne(C, item) {
    const n = C.net;
    const r = n.reg[item.id];
    if (!r) return true;
    keep(r, item.json);
    try {
      const res = await send(C, item.id, item.json, r.etag);
      r.etag = String(res.etag);
      r.version = Number(res.version) || 0;
      landed(r, item.json);
      r.missing = false;
      r.turned = 0;
      WHO.heard(C, res);
      USAGE.save(kindOf(item.id));
      unstuck(C, item.id);
      if (n.offline) backOnline(C, true);
      told(C, item.id);
      return true;
    } catch (e) {
      if (e.status === 412) return await conflict(C, item.id);
      if (byRule(e)) return await without(C, item.id, e);
      return refused(C, item.id, e);
    }
  }
  /* a rule turned this save down (December 22, N-4): what this person may not change goes back, and the rest is saved */
  function byRule(e) { return e.status === 403 && why(e) === 'rule'; }
  function why(e) { const d = e && e.data && e.data.detail; return d && typeof d === 'object' ? d.reason || '' : ''; }
  async function without(C, id, e) {
    USAGE.refused('rule');
    const json = WHO.undo(C, id, e.data.detail);
    if (json === C.net.reg[id].base) { C.net.reg[id].turned = 0; told(C, id); return true; }   // nothing else of this page's is left to save
    return await saveOne(C, { id: id, json: json });
  }
  /* a save the broker refused for good, or couldn't be asked */
  function refused(C, id, e) {
    /* no sign-in, or one that has ended, while the rules are on: the change stays here, and the page asks for the PIN */
    if (e.status === 401 && why(e) === 'signin') { USAGE.refused('signin'); setSave(C, 'error', { why: C._hub ? 'Not saved: your sign-in has ended' : 'Not saved: this page isn’t signed in' }); WHO.stopped(C); return 'stop'; }
    if (e.status === 401) { status(C, 'badtoken', 401); setSave(C, 'error', { why: 'Not saved: the broker refused the token.' }); return 'stop'; }
    if (e.status === 426) { USAGE.refused('outdated'); status(C, 'outdated', 426); setSave(C, 'error', { why: 'Not saved: reload this page.' }); return 'stop'; }
    /* the broker deployed before its ORDERS_BIN was set: say so instead of going offline */
    if (e.status === 500 && id === 'orders' && /ORDERS_BIN/.test(String((e.data && e.data.detail) || ''))) { setSave(C, 'error', { why: 'Orders not saved: the broker has no ORDERS_BIN yet.' }); return 'stop'; }
    const kept = storage(e);
    if (kept) { USAGE.refused('offline'); stuck(C, id, kept); return 'stop'; }
    if (transient(e)) { USAGE.refused('offline'); goOffline(C); return 'stop'; }
    setSave(C, 'error', { why: 'Not saved (' + e.status + ').' });
    return 'stop';
  }
  /* the broker answered, and its storage is what failed (broker_patch.py: "storage unavailable", "storage write failed"):
     what it said, or null for anything else. This page isn't offline then */
  function storage(e) { const d = e && e.status === 502 && e.data && e.data.detail; return d && typeof d === 'object' && /^storage /.test(d.reason || '') ? d : null; }
  /* a save storage didn't take (December 27, E-1): the change stays here and every poll tries it again. Said beside Save
     each time, and in a message that stays: at once when storage turned it away for what it is, from the second try in a
     row when it only didn't answer, which mostly passes */
  function stuck(C, id, d) {
    const n = C.net, s = n.stuck && n.stuck.id === id ? n.stuck : (unstuck(C), n.stuck = { id: id, tries: 0, note: 0 });
    s.tries++;
    setSave(C, 'error', { why: d.refused ? 'Not saved: storage refused it' : 'Not saved yet: storage didn’t answer' });
    if (s.note && s.refused !== !!d.refused) { C.dropNotice(s.note); s.note = 0; }   // now for another reason: said again
    s.refused = !!d.refused;
    if (s.note || (!d.refused && s.tries < 2)) return;
    const kb = (b) => F.n(Math.ceil(b / 1000)), full = d.bytes > d.limit;
    C.notice({ tone: d.refused ? 'bad' : 'warn', title: 'Your last change isn’t saved yet', foot: 'It’s still on this page, so keep it open. The page tries again every ' + POLL_MS / 1000 + ' seconds.',
      lines: [{ where: docWords(C, id), label: 'Try now', fn: () => { flush(C); },
        text: full ? 'It’s too large for the broker’s storage: ' + kb(d.bytes) + ' KB, and storage takes ' + kb(d.limit) + '. Deleting what it no longer needs makes room.'
          : d.refused ? 'The broker’s storage (JSONBin) turned the save away. The broker’s log on Railway says why.'
            : 'The broker is up, but its storage (JSONBin) isn’t answering.' }] });
    s.note = C.state.nseq;
  }
  /* it is saved now (id), or something else is what doesn't go in: the message about it goes */
  function unstuck(C, id) { const s = C.net.stuck; if (!s || (id && s.id !== id)) return; C.net.stuck = null; if (s.note) C.dropNotice(s.note); }
  /* a document as a message names it */
  function docWords(C, id) {
    if (id === 'portfolio') return 'The plan';
    if (id === 'orders') return 'The orders';
    const d = ((C.D.portfolio && C.D.portfolio.divisions) || []).find((x) => x && x.id === divOf(id)), name = (d && d.name) || divOf(id);
    return kindOf(id) === 'spec' ? name + ' in Product spec' : name;
  }
  function fixDoc(id, doc) { const k = kindOf(id); (k === 'orders' ? REPAIR.orders : k === 'portfolio' ? REPAIR.portfolio : k === 'spec' ? REPAIR.spec : REPAIR.exec)(doc); }
  /* someone else saved this document first: replay this page's unsaved steps on theirs and save that. A page that keeps
     losing the race tries TURNS times, then waits for its next save; what it holds is never thrown away */
  async function conflict(C, id) {
    const n = C.net;
    const r = n.reg[id];
    for (let turn = 0; turn < TURNS; turn++) {
      let fresh;
      try { fresh = await call('GET', '/state/' + enc(id)); } catch (e) { return refused(C, id, e); }
      const theirs = fresh && fresh.doc && typeof fresh.doc === 'object' && !Array.isArray(fresh.doc) ? fresh.doc : REPAIR.blank(r.kind);
      fixDoc(id, theirs);
      const states = [r.base].concat(r.log || []).map((j) => JSON.parse(j)).concat([MERGE.clone(getObj(C, id))]);
      const was = JSON.stringify(theirs);
      let out;
      try { out = SAFE.merge(C, id, states, theirs); } catch (e) {
        /* a document the merge can't read: theirs is loaded and the page says so, as before December 21 */
        try { console.error('[calm] merging ' + id + ' failed', e); } catch (x) { /* no console */ }
        USAGE.refused('conflict');
        adopt(C, id, fresh);
        notice(C, 'bad', 'Another editor saved first, and your last change couldn’t be merged with theirs. Their version is loaded; make your change again.');
        after(C);
        return true;
      }
      fixDoc(id, out.value);
      setObj(C, id, out.value);
      UNDO.stood(C, id, out);   // a delete that didn't go in: its message goes now, before its Undo can be pressed
      r.etag = fresh ? String(fresh.etag) : '0';
      r.version = fresh ? Number(fresh.version) || 0 : 0;
      r.base = was;
      r.log = [];
      out.states.slice(0, -1).forEach((x) => keep(r, JSON.stringify(x)));
      r.told = (r.told || []).concat([out]);
      if (out.lost.length) USAGE.refused('conflict');   // counted only when something of this page's didn't go in
      after(C);
      const json = JSON.stringify(out.value);
      if (json === was) { told(C, id); return true; }   // nothing of this page's is left to save
      keep(r, json);
      try {
        const res = await send(C, id, json, r.etag);
        r.etag = String(res.etag);
        r.version = Number(res.version) || 0;
        landed(r, json);
        r.missing = false;
        r.turned = 0;
        WHO.heard(C, res);
        USAGE.save(kindOf(id));
        unstuck(C, id);
        told(C, id);
        return true;
      } catch (e) {
        if (byRule(e)) return await without(C, id, e);
        if (e.status !== 412) return refused(C, id, e);
      }
    }
    return true;   // still unsaved: saveAll schedules the next try
  }
  /* what the merges since the last save did, once it is true for everyone */
  function told(C, id) {
    const r = C.net.reg[id], list = (r && r.told) || [];
    if (!list.length) return;
    r.told = [];
    list.forEach((out) => { try { SAFE.tell(C, id, Object.assign({}, out, { value: getObj(C, id) || out.value })); } catch (e) { try { console.error('[calm] merge message failed', e); } catch (x) { /* no console */ } } });
  }
  /* the data changed under the page: open editors take in what nobody touched here */
  function after(C) { if (typeof C.rebaseSheets === 'function') C.rebaseSheets(); C.bump(); }

  /* ------------------------------------------------------------ connection */
  function goOffline(C) {
    const n = C.net;
    const was = n.offline;
    n.offline = true;
    C.setState({ sim: Object.assign({}, C.state.sim, { offline: true }), save: { state: 'offline', at: now(), pending: dirty(C).length > 0 } });
    if (!was) offlineTick(C);
  }
  /* while offline, the banner counts down to the next check ("Checking again in 18 s"): a redraw a second, where
     someone sees it (the words come from the clock at each drawing) */
  function offlineTick(C) {
    if (typeof document === 'undefined' || !document || typeof document.querySelector !== 'function') return;
    const n = C.net;
    const k = (n.tickSeq || 0) + 1;
    n.tickSeq = k;
    const go = () => setTimeout(() => {
      if (n.tickSeq !== k || !n.offline) return;
      C.setState({ netTick: now() });
      go();
    }, 1000);
    go();
  }
  function backOnline(C, fromSave) {
    const n = C.net;
    n.offline = false;
    C.setState({ sim: Object.assign({}, C.state.sim, { offline: false }) });
    if (!fromSave) { if (dirty(C).length && !C.state.ro) flush(C); else setSave(C, 'saved'); }
    if (n.plan && n.plan.prefs) pullPrefs(C);
  }
  async function pollOnce(C) {
    const n = C.net;
    if (!n || !n.loaded || n.polling) return;
    n.polling = true;
    n.pollAt = now() + POLL_MS;   // the next check, whether this one came from the clock or from Try now
    const checking = !!n.offline;   // an offline page checking the broker: the top-left logo builds meanwhile
    if (checking) busy(C, { check: true });
    try {
      if (!C.state.ro && dirty(C).length) await flush(C);
      WHO.again(C);
      if (typeof TR !== 'undefined') TR.again(C);
      const changedIds = [];
      const ids = Object.keys(n.reg);
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const r = n.reg[id];
        if (!r) continue;
        let v;
        try { v = await call('GET', '/state/' + enc(id) + '/version'); } catch (e) {
          if (storage(e)) continue;   // the broker is there: this one is asked again at the next check
          if (transient(e)) { goOffline(C); return; }
          if (e.status === 401) { status(C, 'badtoken', 401); return; }
          continue;
        }
        if (n.offline) backOnline(C, false);
        if (!v || Number(v.version) === r.version) continue;
        const o = getObj(C, id);
        if (o && r.writable && !C.state.ro && JSON.stringify(o) !== r.base) { await flush(C); continue; }   // your change goes first; a 412 settles it
        let fresh;
        try { fresh = await call('GET', '/state/' + enc(id)); } catch (e) { if (transient(e) && !storage(e)) { goOffline(C); return; } continue; }
        adopt(C, id, fresh);
        changedIds.push(id);
      }
      const added = await loadNew(C);
      if (changedIds.length || added) {
        /* a document the plan reads quietly (Execution and Sales: the other app's, read for pulled KPIs) updates without a word */
        if (changedIds.some((id) => !(n.plan.quiet && n.plan.quiet(id)))) notice(C, 'info', 'Updated from another editor.');
        after(C);
        if (!C.state.ro && dirty(C).length) schedule(C);   // gates that reached their targets in the update
      }
    } finally {
      n.polling = false;
      if (checking) busy(C, { check: false });
    }
  }
  function startPoll(C) {
    const n = C.net;
    stopPoll(C);
    n.pollAt = now() + POLL_MS;
    n.poll = setInterval(() => pollOnce(C), POLL_MS);
  }
  function stopPoll(C) { const n = C.net; if (n && n.poll) { clearInterval(n.poll); n.poll = null; } }
  function listen(C) {
    const n = C.net;
    /* back online or back to the tab: a page that never finished loading tries again, a loaded one polls */
    const wake = () => { if (!n.loaded && (n.phase === 'offline' || n.phase === 'fail')) load(C); else pollOnce(C); };
    n.on = {
      online: wake,
      vis: () => {
        if (document.visibilityState === 'hidden') { if (!C.state.ro && dirty(C).length) flush(C); }
        else wake();
      },
      focus: () => { WHO.look(C); if (n.plan && n.plan.prefs) pullPrefs(C); },
      leave: (e) => {
        if (!n.loaded || C.state.ro || !dirty(C).length) return;
        flush(C);
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('online', n.on.online);
    document.addEventListener('visibilitychange', n.on.vis);
    window.addEventListener('focus', n.on.focus);
    window.addEventListener('beforeunload', n.on.leave);
  }

  /* ------------------------------------------------------------ per-person view settings (/prefs)
     kbDone: the kanban's Done-column choices; ordersApp (November 18): Orders' saved views; planning (December 7):
     the Gantt grid's years. Every area the broker keeps comes back, kbDone always there. */
  function viewerEmail(C) { const v = typeof C.viewer === 'function' ? C.viewer() : null; return v && v.email ? String(v.email).toLowerCase() : ''; }
  function prefsOf(r) {
    const p = r && r.prefs && typeof r.prefs === 'object' && !Array.isArray(r.prefs) ? r.prefs : {};
    return Object.assign({}, p, { kbDone: p.kbDone || {} });
  }
  /* asked: the request already on its way (the first load's). The page is drawn again only for something new in them:
     every return to the tab asks */
  async function pullPrefs(C, asked) {
    const n = C.net;
    const me = viewerEmail(C);
    if (!n || !n.loaded || !me) return;
    try {
      const p = prefsOf(await (asked || call('GET', '/prefs/' + enc(me))));
      const news = !n.prefsReady || JSON.stringify(p) !== JSON.stringify(C.D.prefs);
      C.D.prefs = p;
      n.prefsReady = true;
      if (news) C.bump();
      /* they are in: what this browser still held of them goes to the broker */
      if (typeof KB !== 'undefined' && KB && typeof KB.liveSettle === 'function') KB.liveSettle(C);
      if (typeof APP_PREFS_READY === 'function') APP_PREFS_READY(C);
    } catch (e) { if (transient(e) && !e.status) goOffline(C); }
  }
  /* send this person's changes to one area (the Done column's when none is named); resolves true once the broker
     has them */
  function pushPrefs(C, email, push, area) {
    const body = {};
    body[area || 'kbDone'] = push;
    return call('PATCH', '/prefs/' + enc(email), body, null, { keepalive: true }).then((r) => {
      if (r && r.prefs) C.D.prefs = prefsOf(r);
      return true;
    }, (e) => { if (transient(e) && !e.status) goOffline(C); return false; });
  }

  /* ------------------------------------------------------------ analysis portal index (Connect data) */
  function analysis(C) {
    const n = C.net;
    if (!n) return Promise.reject(new Error('not connected'));
    if (n.analysisP) return n.analysisP;             // one read at a time
    n.analysisP = call('GET', '/analysis').then((idx) => {
      n.analysisP = null;
      C.D.analysis = idx && typeof idx === 'object' ? idx : { schema: 2, runs: [] };
      n.analysisAt = Date.now();                     // when it was read, for whoever keeps something worked out from it (mods/port, mods/kpi)
      C.bump();
      return C.D.analysis;
    }, (e) => { n.analysisP = null; throw e; });
    return n.analysisP;
  }

  /* ------------------------------------------------------------ public */
  function boot(C) {
    if (C.net) return;
    C.net = { reg: {}, plan: plan(C), loaded: false, phase: '', queue: Promise.resolve(), debounce: null, maxWait: null, poll: null, offline: false, polling: false, lastLoad: 0, url: urlParams(), urlUsed: false, loading: false, again: false, retry: null, retryMs: 0, retryAt: 0, prefsReady: false, analysisP: null, on: null,
      asked: false, watch: null, pollAt: 0, tickSeq: 0 };
    takeUrlToken();
    if (Object.prototype.hasOwnProperty.call(C.net.url, 'readonly')) C.setState({ ro: true });
    listen(C);
    VER.start(C);
    load(C);
  }
  function stop(C) {
    const n = C.net;
    VER.stop(C);
    if (!n) return;
    stopPoll(C);
    clearTimeout(n.debounce);
    clearTimeout(n.maxWait);
    clearTimeout(n.retry);
    if (n.on) {
      window.removeEventListener('online', n.on.online);
      document.removeEventListener('visibilitychange', n.on.vis);
      window.removeEventListener('focus', n.on.focus);
      window.removeEventListener('beforeunload', n.on.leave);
    }
  }
  /* load everything again; unsaved changes are saved first, and if they can't be, the page doesn't reload */
  async function reload(C) {
    const n = C.net;
    if (!n) return;
    await flush(C);
    if (n.loaded && !C.state.ro && dirty(C).length) {
      notice(C, 'bad', 'Your latest changes aren’t saved yet, so the page didn’t reload. It keeps trying to save them.');
      return false;
    }
    n.asked = true;   // someone asked for it: "Updating …" in the top bar while it runs (W-3 B)
    return load(C);
  }
  /* the offline banner's countdown (December 17, W-4: a problem once the page has data stays a banner) */
  function offlineNext(C) {
    const n = C.net;
    if (!n || !n.offline) return '';
    if (n.polling) return 'Checking now…';
    const at = n.poll ? n.pollAt || 0 : 0;
    return at ? 'Checking again in ' + Math.max(1, Math.ceil((at - now()) / 1000)) + ' s' : '';
  }
  /* the banner's Try now: check now, and count the next check from now */
  function checkNow(C) {
    const n = C.net;
    if (!n || n.polling) return;
    if (n.poll) startPoll(C);
    return pollOnce(C);
  }
  /* the load card's Try again (December 17, W-5 A, W-4 A): drop the requests of a load that is stuck and start over,
     or try a failed load now instead of at the page's next try. Only while nothing is loaded: the card's case */
  function restart(C) {
    const n = C.net;
    if (!n || n.loaded) return;
    clearTimeout(n.retry);
    n.retry = null;
    n.retryAt = 0;
    if (n.loading) {
      n.again = true;
      if (n.watch) Array.from(n.watch.stops).forEach((stop) => stop('aborted'));
      return;
    }
    return load(C);
  }
  function saveToken(C, t) {
    storeToken(String(t || '').trim());
    return reload(C);
  }
  /* something of this page's that the broker doesn't have yet: a change waiting, a save on its way or failed */
  function unsaved(C) { const n = C.net; return !!(n && n.loaded && ((C.state.save || {}).state === 'saving' || dirty(C).length)); }
  function info(C) {
    const n = C.net || {};
    return { loaded: !!n.loaded, phase: n.phase || '', lastLoad: n.lastLoad || 0, offline: !!n.offline, hasToken: !!token(), pending: n.loaded ? dirty(C).length : 0, docs: Object.keys(n.reg || {}),
      retryAt: n.retry ? n.retryAt || 0 : 0, nextCheck: n.poll ? n.pollAt || 0 : 0, checking: !!(n.polling && n.offline) };
  }
  /* the versions the broker holds of what this page loaded, in one number: another one once a save is in (kit/core.js pageKey) */
  function versions(C) { const reg = (C.net && C.net.reg) || {}; return Object.keys(reg).reduce((a, k) => a + (reg[k].version || 0), 0); }
  /* primitives for flows that must order their writes (Sales: recover stranded data) */
  function get(C, id) { return call('GET', '/state/' + enc(id)); }
  async function put(C, id, doc) {
    const n = C.net;
    const r = n.reg[id] || (n.reg[id] = { id: id, kind: kindOf(id), writable: true, etag: '0', version: 0, base: '', missing: true });
    const json = JSON.stringify(doc);
    const res = await send(C, id, json, r.etag);
    r.etag = String(res.etag);
    r.version = Number(res.version) || 0;
    r.base = json;
    r.missing = false;
    setObj(C, id, JSON.parse(json));
    return res;
  }
  function putAs(C, id, doc, etag) {
    return send(C, id, JSON.stringify(doc), etag);
  }
  /* the nightly backups (December 22, mods/bak), for the CTO and the CEO. The request carries the person's Hub sign-in,
     when the Hub gave one (hub_session_v1's token, since December 3): once the broker signs people in, that is how it
     knows who is asking. file: the answer is a file, given as a Blob */
  function backups(method, path, body, file) {
    const hub = WHO.token();
    return call(method, '/backups' + path, body, null, { headers: hub ? { 'X-Hub-Session': hub } : {}, file: !!file });
  }
  /* POST /usage: a page's usage counts (kit/usage.js). Fire and forget: no retry, no toast, and the page's
     connection state is never touched, so a broker without /usage (404) or a dropped batch changes nothing */
  function usage(body, keepalive) {
    const t = token();
    if (!t) return Promise.resolve(false);
    return Promise.resolve(fetch(BROKER + '/usage', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store', keepalive: !!keepalive })).then((r) => !!(r && r.ok), () => false);
  }
  return {
    BROKER: BROKER, CLIENT: CLIENT, TOKEN_KEY: TOKEN_KEY,
    boot: boot, stop: stop, reload: reload, restart: restart, changed: changed, mark: mark, flush: flush, poll: checkNow, offlineNext: offlineNext, TIMEOUT_MS: TIMEOUT_MS,
    token: token, saveToken: saveToken, info: info, dirty: dirty, unsaved: unsaved,
    pushPrefs: pushPrefs, pullPrefs: pullPrefs, analysis: analysis, usage: usage, backups: backups,
    get: get, put: put, putAs: putAs, adopt: adopt, transient: transient, call: call, keep: keep, versions: versions
  };
})();

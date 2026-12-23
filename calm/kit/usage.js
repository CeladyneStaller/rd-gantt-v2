/* ============================================================================
   Calm kit: usage counts for the CTO's Usage page (apps/usage), November 30, 2026. Live builds only: LIVE is
   false on the canvas and in the sample suites, and the Usage page does not count itself.

   Counted per local day, with the tab the page was on, where it was opened and the device:
     open      the page loaded its documents (once)                         NET, first load
     tab       a tab or sidebar page was chosen: APP_USAGE_TAB(C) changed    core.js, every render
     sheet     a sheet opened, by its kind ('gates.revise')                  core.js openSheet / pushSheet
     save      a document saved, by its kind (exec, portfolio, orders, spec) NET
     refused   a save refused: conflict (412), offline, outdated (426), and  NET
               since December 22 rule (403) and signin (401)
     active    a minute with a click, key, scroll or touch while the page shows
   Never what anyone typed, what documents say, or the names of objectives, orders, customers or files: keys
   are names from the code. Who: the Hub sign-in (C._hub), '' when the page can't see one (a Confluence embed).
   Where: 'embed' inside a frame, else 'direct'. Device: 'phone' for a coarse pointer on a small screen.

   Each count is kept by its quarter hour too (December 1), for the Usage page's finer resolutions: q, the quarter
   hours since 1970-01-01 00:00 UTC. A batch carries the day counts as before (counts) and the same by the quarter
   hour (slots); a broker from before keeps the day counts and leaves the rest.
   Sent as POST /usage (broker/usage_routes.py) a minute after the first count, at 200 counts, and when the
   page is hidden: fetch with keepalive (sendBeacon can't carry the Authorization header). Nothing waits on it,
   and a batch that fails is dropped; the page's connection state is never touched.
   The page-wide listeners are passive and change nothing on the page (the kit's one exception to "no global
   listeners": counting a minute of activity needs the whole page).
   ========================================================================== */
const USAGE = (function () {
  const FLUSH_MS = 60000, MAX = 200, SEP = '\u0001', Q_MS = 900000;
  const ACTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
  let C = null, q = {}, n = 0, tab = '', lastMin = -1, timer = null, opened = false, hooks = false;

  function pad(x) { return (x < 10 ? '0' : '') + x; }
  function day() { const d = new Date(Date.now()); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function doc() { return typeof document !== 'undefined' ? document : null; }
  function showing() { const d = doc(); return !d || d.visibilityState !== 'hidden'; }
  function where() { try { return window.self && window.top && window.self !== window.top ? 'embed' : 'direct'; } catch (e) { return 'embed'; } }
  function device() {
    try {
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const s = window.screen || {};
      return coarse && Math.min(s.width || 9999, s.height || 9999) < 768 ? 'phone' : 'desktop';
    } catch (e) { return 'desktop'; }
  }

  function add(kind, key) {
    if (!C) return;
    const k = day() + SEP + Math.floor(Date.now() / Q_MS) + SEP + kind + SEP + key + SEP + tab;
    if (!(k in q)) n++;
    q[k] = (q[k] || 0) + 1;
    if (n >= MAX) send(false);
    else if (timer == null) timer = setTimeout(() => { timer = null; send(false); }, FLUSH_MS);
  }

  /* the queue summed by the day (at 0) or by the quarter hour (at 1), each with its kind, key and tab and the count */
  function sums(at) {
    const m = {}, out = [];
    Object.keys(q).forEach((k) => {
      const p = k.split(SEP), g = [at ? Number(p[1]) : p[0], p[2], p[3], p[4]], gk = g.join(SEP);
      if (!m[gk]) out.push(m[gk] = g.concat([0]));
      m[gk][4] += q[k];
    });
    return out;
  }
  /* everything counted so far as one request's body; the queue starts again */
  function take() {
    const counts = sums(0), slots = sums(1);
    q = {}; n = 0;
    return { client: NET.CLIENT, email: (C && C._hub && C._hub.email) || '', app: APP, src: where(), dev: device(), counts: counts, slots: slots };
  }
  function send(keepalive) {
    if (!C || !n) return null;
    if (timer != null) { clearTimeout(timer); timer = null; }
    return NET.usage(take(), keepalive);   // never rejects: a batch that fails is dropped
  }

  function act() {
    if (!showing()) return;
    const m = Math.floor(Date.now() / 60000);
    if (m === lastMin) return;
    lastMin = m;
    add('active', '');
  }
  function hidden() { if (!showing()) send(true); }

  function pageHide() { send(true); }
  function unbind() {
    const d = doc();
    if (d && hooks) { ACTS.forEach((t) => d.removeEventListener(t, act, { capture: true })); d.removeEventListener('visibilitychange', hidden); }
    if (hooks && typeof window.removeEventListener === 'function') window.removeEventListener('pagehide', pageHide);
    hooks = false;
  }

  return {
    /* live pages only (core.js): a page has one component; a second one (the suites build many pages on one
       script) takes over */
    start(c) {
      if (APP === 'usage') return;
      if (C) { send(false); unbind(); }
      C = c; tab = ''; opened = false;
      const d = doc();
      if (d && typeof d.addEventListener === 'function') {
        hooks = true;
        ACTS.forEach((t) => d.addEventListener(t, act, { capture: true, passive: true }));
        d.addEventListener('visibilitychange', hidden);
        if (typeof window.addEventListener === 'function') window.addEventListener('pagehide', pageHide);
      }
    },
    stop(c) {
      if (!C || (c && c !== C)) return;
      unbind();
      send(true);
      C = null;
    },
    /* every render: count a tab when the page's tab changes (the first one too) */
    tab(c) {
      if (!C) return;
      const t = String(APP_USAGE_TAB(c));   // every app that counts names its tab (test/usage_engine.js)
      if (t === tab) return;
      tab = t;
      add('tab', t);
    },
    sheet(kind) { add('sheet', kind); },
    save(kind) { add('save', kind); },
    refused(why) { add('refused', why); },
    opened() { if (opened) return; opened = true; add('open', ''); },
    active: act,
    send: send,
    /* for the suites: what is waiting to be sent */
    peek() { return { counts: sums(0), slots: sums(1), n: n, tab: tab, on: !!C }; }
  };
})();

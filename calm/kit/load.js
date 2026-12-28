/* ============================================================================
   kit/load.js: the loading card (December 17, 2026; claude/loading-display.md, the canvas "Loading, the Hub's way,
   in every app"). The Hub's own loading card, in each app's colours (Corey's picks W-1 A, W-2 A, W-4 A, W-5 A, W-6 B).
   While a live page has nothing loaded, one card sits over the frosted page:
     loading  the logo's four blocks light in turn (Build), one line names the step, a bar fills and never goes back
     slow     8 s in: "Still loading <app>", what it is still waiting on and the seconds, the bar stalled, and Try
              again, which drops the stuck requests and starts the load over (NET.restart)
     failed   the logo stops and takes a badge in the colour of what to do; the title says what happened, one line
              what to do, and the button does it. A passing failure counts down to the page's own next try, and the
              logo builds during the try. Details folds open on what the broker said and the usual reason (the Hub
              shows that to admins only; the apps have no admin role)
   As soon as the page is drawn behind it, the card leaves, in 0.2 s, and the page rises into place; "Loaded X." is
   said where the first-load toast was (Corey, December 27, C-1 A; until then it stayed at least 0.6 s once shown and
   took 0.48 s to go, as the Hub's does).
   NET drives it (kit/net.js). A live page's HTML carries a copy from the first paint (standalone.py --live), which
   LOAD.boot takes over when the app mounts. A load once the page has data never brings the card back (W-3 B: the
   logo at the top left builds instead).
   C.state.cl: { on, mode: 'loading' | 'slow' | 'failed', step: 'access' | 'plan' | 'docs' | 'last', docs, total,
                 got, of, bar, prob, code, line, hint, trying, det, leaving, intro, at, said }
   ========================================================================== */
const LOAD = (function () {
  const SHOW_MS = 300;    // the card fades in this long after it starts, so a quick load never shows it (kit.css)
  const SLOW_MS = 8000;   // then it says the broker is slow
  const LEAVE_MS = 200;   // the veil and the card fade out as the page rises (kit.css, both as long)
  /* each app's words; the rest follow from its name */
  const WORDS = {
    exec: { app: 'Execution', updating: 'Updating the objectives' },
    sales: { app: 'Sales', updating: 'Updating the objectives' },
    plan: { app: 'Planning', updating: 'Updating the plan', last: 'Laying out the plan' },
    mine: { app: 'My Projects', title: 'Getting your projects ready', slow: 'Still loading your projects', fail: 'Your projects couldn’t load', updating: 'Updating your projects', last: 'Finding your projects' },
    orders: { app: 'Orders', updating: 'Updating the orders', last: 'Sorting the orders', docs: 'Loading the orders' },
    spec: { app: 'Product spec', updating: 'Updating the products', last: 'Scoring the models' },
    usage: { app: 'Usage', updating: 'Updating the page', last: 'Adding it up' }
  };
  const STEPS = { access: ['Checking your access', 0.12], plan: ['Loading the plan', 0.3], docs: ['', 0.3], last: ['', 0.94] };
  /* where Open settings goes in each app (Usage has none: its token comes from the Hub) */
  const SETTINGS = { exec: 'shell.settings', sales: 'shell.settings', plan: 'shell.settings', spec: 'shell.settings', mine: 'mine.settings', orders: 'oa.settings' };
  const CODES = { 401: 'unauthorized', 403: 'forbidden', 404: 'not found', 408: 'timed out', 429: 'too many requests', 500: 'server error', 502: 'bad gateway', 503: 'unavailable', 504: 'timed out' };

  function app() { return typeof APP !== 'undefined' && WORDS[APP] ? APP : 'exec'; }
  function words() {
    const w = WORDS[app()];
    return Object.assign({ title: 'Getting ' + w.app + ' ready', slow: 'Still loading ' + w.app, fail: w.app + ' couldn’t load', reach: w.app + ' couldn’t reach the broker', last: 'Opening ' + w.app }, w);
  }
  function now() { return Date.now(); }
  /* the card's state as of now: React draws updates later, so each change builds on the last one asked for, not on
     the last one drawn (C._clNow), and every update carries the whole state */
  function st(C) { return C._clNow || C.state.cl || {}; }
  function set(C, p, drawn) { C._clNow = Object.assign({}, st(C), p); C.setState({ cl: C._clNow }, drawn); }
  /* every new turn of the card (begin, done, fail, dismiss) gets a number; a timer of an older turn does nothing.
     clearTimeout is not trusted (the test clock has none) */
  function turn(C) { C._clTurn = (C._clTurn || 0) + 1; return C._clTurn; }
  function later(C, n, ms, fn) { C.later(() => { if (C._clTurn === n) fn(); }, Math.max(0, ms)); }
  function hasDoc() { return typeof document !== 'undefined' && document && typeof document.getElementById === 'function'; }
  /* a redraw a second only where someone sees it (the browser): the words come from the clock at each drawing */
  function canPaint() { return hasDoc() && typeof document.querySelector === 'function'; }

  /* the state a live page starts in (Component's first frame): the card is up before anything else draws */
  function initial(live) {
    const t = now();
    return live ? { on: true, mode: 'loading', step: 'access', docs: 0, total: 0, got: 0, of: 0, bar: STEPS.access[1], prob: '', code: null, line: '', hint: '', trying: false, det: false, leaving: false, intro: true, at: t, shown: t + SHOW_MS }
      : { on: false };
  }
  /* the app mounted: take over the page's own copy of the card (standalone.py --live) and start the clock */
  function boot(C) {
    let at = now(), intro = true;
    if (hasDoc()) {
      try {
        const el = document.getElementById('calm-load-static');
        if (el) {
          /* the copy is on screen already: the card stays put (no second fade-in) and keeps the copy's clock, the
             page's own start, for its 8 s */
          const card = el.querySelector('.cl-card');
          const shown = !!(card && window.getComputedStyle && parseFloat(window.getComputedStyle(card).opacity) > 0.02);
          if (shown) {
            intro = false;
            if (typeof performance !== 'undefined' && performance.timeOrigin) at = Math.min(now(), Math.round(performance.timeOrigin));
          }
          if (el.parentNode) el.parentNode.removeChild(el);
        }
      } catch (e) { /* no layout here */ }
    }
    begin(C, { at: at, intro: intro });
  }
  /* a load starts while nothing is loaded: the first, one after a token was saved, or Try again on the slow card */
  function begin(C, o) {
    o = o || {};
    const c = st(C);
    const n = turn(C);
    const up = !!c.on && !c.leaving;
    const at = o.at != null ? o.at : now();
    const intro = o.intro != null ? !!o.intro : !up;
    /* at: when this load started (its 8 s); shown: when the card came on screen, kept while it stays up */
    const shown = up && c.shown != null && c.shown <= now() ? c.shown : at + (intro ? SHOW_MS : 0);
    if (C.state.cl_rise) C.setState({ cl_rise: false });   // the card before this one was on its way out
    set(C, { on: true, mode: 'loading', step: 'access', docs: 0, total: 0, got: 0, of: 0, bar: STEPS.access[1], prob: '', code: null, line: '', hint: '', trying: false,
      det: false, leaving: false, intro: intro, at: at, shown: shown });
    later(C, n, at + SLOW_MS - now(), () => slow(C, n));
  }
  /* NET starts a load: a fresh card when none is up, "trying again" on the failure card */
  function starting(C) {
    const c = st(C);
    if (c.on && c.mode === 'failed' && !c.leaving) { set(C, { trying: true }); return; }
    if (!c.on || c.leaving) begin(C);
  }
  function step(C, key) {
    const c = st(C);
    if (!c.on || c.mode === 'failed' || c.leaving) return;
    set(C, { step: key, bar: Math.max(c.bar || 0, STEPS[key][1]) });
  }
  /* the documents: how many are in of how many, and how many divisions have all of theirs */
  function progress(C, docs, total, got, of) {
    const c = st(C);
    if (!c.on || c.mode === 'failed' || c.leaving) return;
    const bar = total ? 0.3 + 0.6 * (docs / total) : 0.3;
    set(C, { step: 'docs', docs: docs, total: total, got: got, of: of, bar: Math.max(c.bar || 0, bar) });
  }
  function slow(C, n) {
    const c = st(C);
    if (!c.on || c.mode !== 'loading' || c.leaving) return;
    set(C, { mode: 'slow' });
    focus('.cl-go');
    tick(C, n);
  }
  /* the seconds on the slow card, and the countdown on the failure card */
  function tick(C, n) {
    if (!canPaint()) return;
    later(C, n, 1000, () => {
      const c = st(C);
      if (!c.on || c.leaving || (c.mode !== 'slow' && c.mode !== 'failed')) return;
      set(C, {});
      tick(C, n);
    });
  }
  /* the data is in: the page is drawn with the card already leaving. Its 0.2 s count from that drawing, which can take
     longer than that itself */
  function done(C) {
    const c = st(C);
    if (!c.on) return;
    const n = turn(C);
    const shownAt = c.shown != null ? c.shown : (c.at || now()) + (c.intro ? SHOW_MS : 0);
    if (now() < shownAt) { off(C); return; }   // it never showed: nothing to see go
    fromHere();
    C.setState({ cl_rise: true });
    set(C, { mode: 'loading', step: 'last', bar: 1, trying: false, prob: '', leaving: true }, () => later(C, n, LEAVE_MS, () => off(C)));
    flushSaid(C);
  }
  function off(C) {
    if (C.state.cl_rise) C.setState({ cl_rise: false });
    set(C, { on: false, leaving: false });
    flushSaid(C);
  }
  /* a card still fading in goes from the strength it has, not from full (kit.css, cl-out) */
  function fromHere() {
    if (!canPaint()) return;
    try { const el = document.querySelector('[data-k="load"] .cl-card'); if (el) el.style.setProperty('--cl-o', window.getComputedStyle(el).opacity); } catch (e) { /* from full */ }
  }
  /* "Loaded X." waits until the card leaves, so the words come as the page does */
  function hold(C, text) {
    const c = st(C);
    if (!c.on || c.leaving) return false;
    C._clSaid = String(text || '');
    return true;
  }
  function flushSaid(C) {
    const t = C._clSaid;
    if (!t) return;
    C._clSaid = '';
    C.say(t);
  }
  /* a load that can't finish: the failure card (only while the card is up: a page with data shows a banner instead) */
  function fail(C, phase, code, err) {
    const c = st(C);
    if (!c.on) return;
    const n = turn(C);
    const d = detail(phase, code, err);
    set(C, { mode: 'failed', prob: phase, code: code || null, line: d.line, hint: d.hint, trying: false, leaving: false });
    focus('.cl-actions .btn.pri');
    if (C.net && C.net.retry) tick(C, n);
  }
  /* what the broker said, and the usual reason (the Hub's hlErrorDetail) */
  function detail(phase, code, err) {
    const req = err && err.path ? (err.method || 'GET') + ' ' + err.path : 'GET /state/portfolio';
    if (phase === 'notoken') return { line: '', hint: '' };
    if (phase === 'noportfolio') return { line: 'GET /state/portfolio → 404 not found', hint: 'The broker has no portfolio document yet.' };
    if (phase === 'offline') return { line: req + (err && err.timeout ? ' → no answer in 20 s' : ' → no answer'), hint: 'The broker didn’t answer. It may be restarting, or this device may be offline.' };
    const c = Number(code) || 0;
    const line = req + ' → ' + (c ? c + (CODES[c] ? ' ' + CODES[c] : '') : 'error');
    if (c === 401 || c === 403) return { line: line, hint: 'Usually a broker token mismatch. The token has to match on the broker and in the Hub settings.' };
    if (c === 502 && err && err.data && err.data.detail && err.data.detail.reason === 'storage unavailable') return { line: line, hint: 'The broker is up, but its storage (JSONBin) didn’t answer.' };
    if (c >= 500) return { line: line, hint: 'The broker answered with an error. Its log on Railway says why.' };
    return { line: line, hint: '' };
  }
  /* Open settings: the card steps aside for the page's own settings, where the token goes */
  function dismiss(C) {
    turn(C);
    set(C, { on: false, leaving: false });
  }
  function focus(sel) {
    if (!hasDoc()) return;
    setTimeout(() => { try { const el = document.querySelector('[data-k="load"] ' + sel); if (el && el.focus) el.focus(); } catch (e) { /* no focus */ } }, 30);
  }
  /* the slow card's Try again: a fresh load from the start; the failure card's: try again now, on the same card */
  function restart(C) { begin(C, { intro: false }); if (typeof NET !== 'undefined') NET.restart(C); }
  function retry(C) { set(C, { trying: true }); if (typeof NET !== 'undefined') NET.restart(C); }

  /* ------------------------------------------------------------ view model */
  function lastWords(C) {
    if (typeof APP_LOAD_LAST === 'function') { try { const t = APP_LOAD_LAST(C); if (t) return t; } catch (e) { /* the default */ } }
    return words().last;
  }
  function say(C, c) {
    const w = words();
    if (c.step === 'last') return lastWords(C);
    if (c.step === 'docs') {
      if (w.docs) return w.docs;
      return c.of ? 'Loading divisions · ' + c.got + ' of ' + c.of : STEPS.plan[0];
    }
    return STEPS[c.step] ? STEPS[c.step][0] : STEPS.access[0];
  }
  /* the failure card's words for each reason a load stops */
  function problem(c) {
    const w = words();
    const settings = !!SETTINGS[app()];
    const code = Number(c.code) || 0;
    switch (c.prob) {
      case 'notoken': return { tone: 'info', badge: 'info', title: 'No broker token in this browser yet',
        body: settings ? 'Open ' + w.app + ' from the Hub once, or paste the token in Settings.' : 'Open ' + w.app + ' from the Hub once, and it brings the token.', hub: true, settings: settings };
      case 'badtoken': return { tone: 'bad', badge: 'bang', title: 'The broker didn’t accept the token',
        body: settings ? 'The token saved in this browser is wrong or was replaced. Paste the current one in Settings.' : 'The token saved in this browser is wrong or was replaced. Open ' + w.app + ' from the Hub again.', hub: !settings, settings: settings };
      case 'noportfolio': return { tone: 'info', badge: 'info', title: 'There’s no plan on the broker yet', body: 'Planning starts it. Make the plan there first, then come back.', planning: true };
      case 'offline': return { tone: 'warn', badge: 'bang', title: w.reach, body: 'Check your connection.', retry: true, passing: true };
      default:
        if (code >= 500 || !code) return { tone: 'bad', badge: 'bang', title: w.fail, body: 'The broker answered with an error.', retry: true, passing: true };
        /* Settings is where to look, so it is the main button; Try again beside it (Usage has no Settings: Try again alone) */
        return { tone: 'bad', badge: 'bang', title: w.fail, body: 'The broker turned the request away (' + code + ').' + (settings ? ' Check the token in Settings.' : ''), retry2: settings, settings: settings, retry: !settings };
    }
  }
  function vm(C) {
    const c = st(C);
    if (!c.on) return { on: false };
    const w = words();
    const failed = c.mode === 'failed', slowS = c.mode === 'slow', trying = failed && !!c.trying;
    const P = failed ? problem(c) : null;
    const secs = Math.max(1, Math.floor((now() - (c.at || now())) / 1000));
    let body = '';
    if (P) {
      body = P.body;
      if (P.passing) {
        const at = C.net && C.net.retry ? C.net.retryAt || 0 : 0;
        if (trying) body += ' Trying again now…';
        else if (at) body += ' This page tries again in ' + Math.max(1, Math.ceil((at - now()) / 1000)) + ' s.';
      }
    } else if (slowS) body = 'The broker is slower than usual today. The page opens by itself when the data arrives.';
    const left = Math.max(1, (c.of || 0) - (c.got || 0));
    const wait = slowS ? (c.step === 'docs' && c.of && !w.docs ? 'Waiting on ' + left + ' of ' + c.of + ' division' + (c.of === 1 ? '' : 's') : w.docs && c.step === 'docs' ? 'Waiting on the orders' : 'Waiting on the broker') + ' · ' + secs + ' s' : '';
    const settingsKind = SETTINGS[app()];
    return {
      on: true,
      cls: 'cl' + (c.leaving ? ' is-leaving' : '') + (failed ? ' is-failed' : slowS ? ' is-slow' : '') + (c.intro ? '' : ' no-intro'),
      role: failed ? 'alertdialog' : slowS ? 'dialog' : 'status',
      modal: failed || slowS ? 'true' : 'false',
      busy: failed ? 'false' : 'true',
      markCls: 'cl-mark' + (failed && !trying ? ' is-stopped' : ' is-building') + (slowS ? ' is-slow' : ''),
      hasBadge: !!P, badgeCls: 'cl-badge t-' + (P ? P.tone : 'bad'), bBang: !!P && P.badge === 'bang', bInfo: !!P && P.badge === 'info',
      title: P ? P.title : slowS ? w.slow : w.title,
      isLoading: !P && !slowS,
      say: say(C, c),
      hasBody: !!body, body: body,
      hasWait: slowS, wait: wait,
      hasMore: !!(P && c.line), moreLabel: c.det ? 'Hide details' : 'Details', detOpen: c.det ? 'true' : 'false',
      toggleMore: () => set(C, { det: !st(C).det }),
      hasDetail: !!(P && c.line && c.det), line: c.line || '', hint: c.hint || '', hasHint: !!c.hint,
      hasBar: !P, barCls: 'cl-bar' + (slowS ? ' is-stalled' : ''), barStyle: 'transform: scaleX(' + Math.max(0.06, Math.min(1, c.bar || 0)).toFixed(3) + ')',
      hasGo: slowS, restart: () => restart(C),
      hasActs: !!P,
      showHub: !!(P && P.hub), hubPri: !!(P && P.hub && !P.settings), hubSec: !!(P && P.hub && P.settings),
      showRetry2: !!(P && P.retry2),
      showSettings: !!(P && P.settings && settingsKind), settings: () => { dismiss(C); if (settingsKind) C.openSheet(settingsKind, {}, {}); },
      showRetry: !!(P && P.retry), retry: () => retry(C), trying: trying,
      showPlanning: !!(P && P.planning)
    };
  }
  /* what the app shell shows while a load runs on a page that already has data (W-3 B) */
  function updating() { return words().updating; }

  return {
    SHOW_MS: SHOW_MS, SLOW_MS: SLOW_MS, LEAVE_MS: LEAVE_MS,
    initial: initial, boot: boot, begin: begin, starting: starting, step: step, progress: progress, done: done, fail: fail,
    dismiss: dismiss, hold: hold, restart: restart, retry: retry, vm: vm, updating: updating, words: words, detail: detail
  };
})();

/* ============================================================================
   Usage (APP = 'usage'), November 30, 2026: the CTO's page of how the six apps are used. Drawn on the "App usage:
   adoption and use" canvas (boards 1 to 5) and built with Corey's answers to U-1 to U-8: every default, except U-4 (the
   team is not told: no line in the other apps). The figures are apps/usage/engine.js (USG); the counts come from every
   app (kit/usage.js) through the broker (broker/usage_routes.py).

   Who can see it: anyone may open the page, but usage loads only with the usage key (USAGE_KEY on Railway), kept in
   this browser (rd_usage_key) once it has opened usage. The broker checks the key; the page only carries it. Nothing
   links here: not the Hub, not another app.
   What it reads: the roster and every EXEC-, BIZ- document and the Orders document (NET, with the broker token, for
   names and the work the documents record), and GET /usage/settings and /usage/days (24 weeks) with the key. It writes
   no document; Settings changes the usage settings (PATCH /usage/settings) and forgets a person (POST /usage/forget).
   Pages (state us_page): overview, people, person (us_person), apps (us_app), settings. Links: ?page=, ?person=, ?app=.
   The time resolution (December 1, Settings, kept on the broker): the Overview, People, and Apps and features count in
   quarter hours, half hours, hours, days or months (USG.RES). Finer than a day loads GET /usage/slots too, the counts
   by the quarter hour; a month loads twelve months of days. Each window ends with the last complete unit as the page
   loaded (U.at), on the local clock then.
   As the counts come in (December 3, A-1 to A-4, Corey: "Defaults are good"): every minute while the page shows, at
   once when it shows again, and from Refresh, the live page reads the settings and the last three days again (and,
   finer than a day, their quarter hours), quietly: see usRefresh.
   The sample board reads C.D.usage from apps/usage/seed_usage.js; its key is US_SAMPLE_KEY, and Settings can forget it
   to show the key screen.
   ========================================================================== */
const US_KEY_LS = 'rd_usage_key';
const US_SAMPLE_KEY = 'sample-usage-key';
const US_DAYS = 168;   // 24 weeks loaded: 12 weeks, and the 12 before them for the comparison
const US_PERIODS = [[7, 'Last 7 days', 'the week before'], [28, 'Last 28 days', 'the 28 days before'], [84, '12 weeks', 'the 12 weeks before']];
const US_PAGE_WORD = { overview: 'Overview', people: 'People', person: 'People', apps: 'Apps and features', settings: 'Settings' };
const US_KEEP = [[396, '13 months'], [183, '6 months'], [0, 'For good']];
const US_NEVER_SHOWN = 8;   // Not used in twelve weeks: the first few, then Show all
const US_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const US_WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function usLs(k, v) {
  try {
    if (v === undefined) return window.localStorage ? window.localStorage.getItem(k) : null;
    if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v);
  } catch (e) { /* storage blocked: this visit only */ }
  return null;
}
function usVal(e) { return e && e.target && e.target.value != null ? String(e.target.value) : ''; }
function usDay(iso) { if (!iso) return ''; const p = iso.split('-'); return US_MON[Number(p[1]) - 1] + ' ' + Number(p[2]); }
function usDayW(iso) { return US_WD[USG.weekday(iso)] + ' ' + usDay(iso); }
function usSpan(a, b) { return a.slice(0, 7) === b.slice(0, 7) ? usDay(a) + ' to ' + Number(b.slice(8)) : usDay(a) + ' to ' + usDay(b); }
function usH(min) { return min < 60 ? Math.round(min) + ' min' : (Math.round(min / 6) / 10).toFixed(1) + ' h'; }
function usPct(n) { return n + '%'; }
/* the time resolution's words (December 1): a clock time, a moment, a bucket, a window */
const US_PER_N = [7, 28, 84];   // us_per keeps Day's days; any resolution reads it as its first, second or third period
function usPerIdx(S) { return Math.max(0, US_PER_N.indexOf(S.us_per)); }
/* the header's time: always with its minutes */
function usHm(ms) { const d = new Date(ms), h = d.getHours(); return (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }
function usClock(ms) { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM'); }
function usDate(ms) { return USG.localIso(ms); }
function usAt(ms) { return usDay(usDate(ms)) + ', ' + usClock(ms); }
function usMonth(ym) { return US_MON[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }
/* a bucket in a tooltip and on a chart's axis */
function usKeyTitle(R, k) { return R.min ? US_WD[USG.weekday(usDate(k))] + ' ' + usAt(k) : R.id === 'month' ? usMonth(k) : usDayW(k); }
/* finer than a day, only the clock's round hours: every 4 by the quarter hour, 8 by the half hour, each midnight by the
   hour; a midnight by its weekday */
function usKeyLabel(R, k) {
  if (!R.min) return R.id === 'month' ? US_MON[Number(k.slice(5, 7)) - 1] : usDay(k);
  const d = new Date(k), h = d.getHours();
  if (d.getMinutes() || h % (R.min === 15 ? 4 : R.min === 30 ? 8 : 24)) return '';
  return h ? usClock(k) : US_WD[USG.weekday(usDate(k))];
}
/* a window of keys in words: finer than a day from its first bucket's start to its last one's end */
function usKeySpan(R, from, to) {
  if (R.min) {
    const end = to + R.min * 60000;
    return usDate(from) === usDate(end - 1) ? usAt(from) + ' to ' + usClock(end) : usAt(from) + ' to ' + usAt(end);
  }
  if (R.id === 'month') return from === to ? usMonth(from) : from.slice(0, 4) === to.slice(0, 4) ? US_MON[Number(from.slice(5, 7)) - 1] + ' to ' + usMonth(to) : usMonth(from) + ' to ' + usMonth(to);
  return usSpan(from, to);
}

/* ------------------------------------------------------------- state */
function APP_INIT(C, st) {
  C.MODS = MODS;
  st.us_page = 'overview';
  st.us_person = '';
  st.us_app = 'exec';
  st.us_per = 7;
  st.us_filter = 'all';
  st.us_q = '';
  st.us_rel = '';
  st.us_hov = null;              // { c: chart, i: index } or { c: 'strip' | 'cal', email, day }
  st.us_me = null;               // Include me: null follows the saved default (Settings)
  st.us_key = LIVE ? (usLs(US_KEY_LS) || '') : US_SAMPLE_KEY;
  st.us_keyDraft = '';
  st.us_keyErr = '';
  st.us_busy = false;
  st.us_banner = null;
  st.us_retry = false;           // the usage of a kept key didn't load: Try again
  st.us_forget = '';
  st.us_allSheets = false;       // Apps and features: the sheets never opened, shown too
  st.us_allNever = false;        // Apps and features: all of Not used in twelve weeks
  st.us_rev = 0;
  st.us_stale = false;           // the last refresh failed: the figures are as of U.at (December 3)
  st.us_fresh = false;           // a refresh under way
  st.us_upd = 0;                 // when the last refresh ended (it re-renders the header's time)
  const th = usLs('rd_theme');
  st.theme = th === 'light' || th === 'dark' || th === 'system' ? th : 'light';
}
function APP_RESET(C) { const st = {}; APP_INIT(C, st); C.setState(st); }
/* no APP_USAGE_TAB: the Usage page doesn't count itself (kit/usage.js stays off here) */
/* the page Help's This page opens on (mods/help, help's patch 2): a person's page is People's */
function APP_HELP_PAGE(C) { const p = C.state.us_page; return p === 'person' ? 'people' : p || 'overview'; }

/* ------------------------------------------------------------- live builds (LIVE.md) */
function APP_LIVE_PLAN(C) {
  return {
    roster: true, prefs: false, autoPass: false,
    /* names and work recorded: every division's document of both apps, and the Orders document */
    docs(P) {
      const ds = ((P && P.divisions) || []).filter((d) => d && d.id);
      return ds.map((d) => (RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + d.id).concat(['orders']);
    },
    writable() { return false; },
    quiet() { return true; }
  };
}
function APP_LIVE_READY(C, url) {
  if (url) {
    const patch = {};
    if (['overview', 'people', 'apps', 'settings'].indexOf(String(url.page || '')) >= 0) patch.us_page = String(url.page);
    if (url.person) { patch.us_page = 'person'; patch.us_person = String(url.person).toLowerCase(); }
    if (USG.APPS.indexOf(String(url.app || '')) >= 0) { patch.us_app = String(url.app); if (!url.page && !url.person) patch.us_page = 'apps'; }
    C.setState(patch);
  }
  if (C.state.us_key) usLoad(C, C.state.us_key);
}
const US_LIVE_LOAD = {
  notoken: 'No broker token in this browser yet. Open the Hub or another app first, then come back.',
  badtoken: 'The broker didn’t accept the token (401). Open the Hub or another app to refresh it.',
  noportfolio: 'No portfolio on the broker yet.',
  offline: 'Couldn’t reach the broker. Check your connection; this page keeps trying.',
  outdated: 'This page is out of date. Reload it.'
};
/* the documents' load: a trouble banner, gone once the load works (it comes before usage loads) */
function APP_LIVE_STATUS(C, s) {
  const phase = (s && s.phase) || '';
  if (phase === 'ok') { C.setState({ us_banner: null }); return; }
  const text = phase === 'fail' ? 'Load failed (' + (s.status || 'error') + '). This page keeps trying.' : US_LIVE_LOAD[phase];
  if (text) C.setState({ us_banner: { tone: 'warn', text: text } });
}

/* the usage routes, with the usage key (never the broker token) */
function usCall(method, path, key, body) {
  return Promise.resolve(fetch(NET.BROKER + path, {
    method: method, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  })).then((r) => Promise.resolve(r.json ? r.json() : null).then((j) => ({ status: r.status, ok: !!r.ok, data: j }), () => ({ status: r.status, ok: !!r.ok, data: null })),
    () => ({ status: 0, ok: false }));
}
const US_KEY_BAD = 'That key didn’t open usage. Nothing was loaded.';
function usTrouble(r) {
  const why = String((r && r.data && r.data.detail) || '');
  if (r.status === 503 && /USAGE_DB/.test(why)) return 'Usage isn’t kept on this broker yet: add a volume to the broker on Railway and set USAGE_DB.';
  if (r.status === 503) return 'The broker has no usage key yet: set USAGE_KEY on Railway.';
  if (!r.status) return 'Couldn’t reach the broker. Check your connection and try again.';
  return 'Usage didn’t load (' + r.status + '). Try again.';
}
/* open usage with a key: its settings, then 24 weeks of counts; the key is kept in this browser once it works */
async function usLoad(C, key) {
  key = String(key || '').trim();
  if (!key) { C.setState({ us_keyErr: 'Paste the usage key first.' }); return false; }
  /* a key is plain characters: a curly quote or a dash from a document can't be sent (fetch throws), and isn't the key */
  if (/[^\x20-\x7e]/.test(key)) { C.setState({ us_keyErr: US_KEY_BAD }); return false; }
  if (!LIVE) {
    if (key !== US_SAMPLE_KEY) { C.setState({ us_keyErr: US_KEY_BAD }); return false; }
    C.setState({ us_key: key, us_keyDraft: '', us_keyErr: '', us_page: C.state.us_page });
    return true;
  }
  C.setState({ us_busy: true, us_keyErr: '' });
  const s = await usCall('GET', '/usage/settings', key);
  if (s.status === 401) { usLs(US_KEY_LS, null); C.setState({ us_busy: false, us_key: '', us_keyErr: US_KEY_BAD }); return false; }
  /* trouble with a key kept from before: a banner and Try again; with a key just typed: said under the key */
  const kept = !!C.state.us_key;
  const trouble = (r) => { C.setState({ us_busy: false, us_retry: kept, us_keyErr: usTrouble(r), us_banner: kept ? { tone: 'warn', text: usTrouble(r) } : null }); return false; };
  if (!s.ok) return trouble(s);
  const today = F.iso(C.D.today), R = USG.res(s.data && s.data.resolution), at = Date.now();
  /* a month reads twelve months of days; finer than a day, the quarter hours of its longest period and the one
     before, with an hour to spare, to the quarter hour in progress */
  const from = R.id === 'month' ? USG.addMonths(USG.monthOf(today), -12) + '-01' : USG.addDays(today, -US_DAYS);
  const d = await usCall('GET', '/usage/days?from=' + from + '&to=' + today, key);
  if (!d.ok) return trouble(d);
  let q = null;
  if (R.min) {
    const q1 = Math.floor(at / USG.QMS);
    q = await usCall('GET', '/usage/slots?from=' + (q1 - 2 * R.per[2][0] * R.min / 15 - 4) + '&to=' + q1, key);
    if (!q.ok) return trouble(q);
  }
  usLs(US_KEY_LS, key);
  C.D.usage = { raw: d.data, slots: q ? q.data : null, settings: s.data, at: at, day: today, span: R.id === 'month' ? '12 months' : '24 weeks' };
  C.setState({ us_key: key, us_busy: false, us_keyDraft: '', us_keyErr: '', us_banner: null, us_stale: false, us_rev: (C.state.us_rev || 0) + 1 });
  usAuto(C);
  return true;
}

/* ------------------------------------------------------------- as the counts come in (December 3, A-1 to A-4)
   Every minute while the page shows (A-1), at once when it shows again (A-2), and from Refresh: the settings, the
   last three days (USG.freshFrom) and, finer than a day, their quarter hours (USG.freshQ), read again with the key and
   put in place of what was loaded for them (USG.freshen). Quiet: the figures change only when the counts or the
   settings did, or a unit closed and the windows moved on (USG.edge); the header says when (A-3). A refresh that
   fails keeps the figures and says since when, trying again a minute later; a key that stops working goes back to the
   key screen, as on loading. Nothing to turn off (A-4). */
const US_FRESH_MS = 60000;
function usAuto(C) {
  if (!LIVE || C._usAuto) return;
  C._usAuto = true;
  const showing = () => !(typeof document !== 'undefined' && document.visibilityState === 'hidden');
  setInterval(() => { if (showing()) usRefresh(C); }, US_FRESH_MS);
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (showing()) usRefresh(C); });
}
async function usRefresh(C) {
  const U = C.D.usage, key = C.state.us_key;
  if (!LIVE || !U || !U.raw || !key || C._usFresh || C.state.us_busy) return false;
  C._usFresh = true;
  C.setState({ us_fresh: true });
  const at = Date.now(), today = F.iso(liveToday());
  const gone = () => C.D.usage !== U || C.state.us_key !== key;   // the key forgotten, or usage loaded again, meanwhile
  const fail = (r) => {
    if (gone()) return false;
    if (r.status === 401) { usLs(US_KEY_LS, null); C.setState({ us_key: '', us_keyErr: US_KEY_BAD, us_stale: false }); }
    else C.setState({ us_stale: true });
    return false;
  };
  try {
    const s = await usCall('GET', '/usage/settings', key);
    if (!s.ok) return fail(s);
    const R = USG.res(s.data && s.data.resolution), from = USG.freshFrom(today), fromQ = USG.freshQ(at);
    /* a resolution changed elsewhere reads what it reads, all at once */
    if (R.id !== USG.res(U.settings && U.settings.resolution).id) { C._usFresh = false; return gone() ? false : usLoad(C, key); }
    const d = await usCall('GET', '/usage/days?from=' + from + '&to=' + today, key);
    if (!d.ok) return fail(d);
    const q = R.min ? await usCall('GET', '/usage/slots?from=' + fromQ + '&to=' + Math.floor(at / USG.QMS), key) : null;
    if (q && !q.ok) return fail(q);
    if (gone()) return false;
    const nd = USG.freshen(U.raw, d.data, 'day', from), nq = q ? USG.freshen(U.slots, q.data, 'q', fromQ) : null;
    const was = U.at != null ? U.at : at;
    const moved = USG.edge(R.id, at, -new Date(at).getTimezoneOffset(), today) !== USG.edge(R.id, was, -new Date(was).getTimezoneOffset(), U.day || today);
    const changed = nd.changed || (nq && nq.changed) || moved || JSON.stringify(s.data) !== JSON.stringify(U.settings);
    U.at = at;
    U.day = today;
    if (changed) { U.raw = nd.raw; if (nq) U.slots = nq.raw; U.settings = s.data; U.rows = null; U.qrows = null; }
    C.setState(Object.assign({ us_stale: false, us_upd: at }, changed ? { us_rev: (C.state.us_rev || 0) + 1 } : {}));
    return true;
  } finally {
    C._usFresh = false;
    C.setState({ us_fresh: false });
  }
}
function usForgetKey(C) {
  usLs(US_KEY_LS, null);
  if (LIVE) C.D.usage = null;
  C.setState({ us_key: '', us_keyDraft: '', us_keyErr: '' });
  C.toast('The usage key is forgotten in this browser.', 'ok');
}
/* Settings' changes: the broker's, or the sample's */
async function usSettings(C, patch, msg) {
  const U = C.D.usage;
  if (!U) return;
  /* a new Include me default applies now too */
  const now = 'includeMe' in patch ? { us_me: null } : {};
  if (!LIVE) { U.settings = Object.assign({}, U.settings, patch); C.setState(Object.assign({ us_rev: (C.state.us_rev || 0) + 1 }, now)); C.toast(msg, 'ok'); return; }
  const r = await usCall('PATCH', '/usage/settings', C.state.us_key, patch);
  if (!r.ok) { C.toast(r.status === 401 ? US_KEY_BAD : usTrouble(r), 'err'); return; }
  /* a new resolution loads what it reads (quarter hours, or twelve months of days) with the settings, all at once */
  if ('resolution' in patch) { if (await usLoad(C, C.state.us_key)) C.toast(msg, 'ok'); return; }
  U.settings = r.data;
  C.setState(Object.assign({ us_rev: (C.state.us_rev || 0) + 1 }, now));
  C.toast(msg, 'ok');
}
/* from Settings' Delete, with a person chosen, on a page that has its counts */
async function usForgetPerson(C, email) {
  const U = C.D.usage;
  const name = F.name(email);
  if (!LIVE) {
    const at = (U.raw.cols || []).indexOf('email');
    U.raw = { cols: U.raw.cols, rows: U.raw.rows.filter((r) => String(r[at]).toLowerCase() !== email) };
  } else {
    const r = await usCall('POST', '/usage/forget', C.state.us_key, { email: email });
    if (!r.ok) { C.toast(r.status === 401 ? US_KEY_BAD : usTrouble(r), 'err'); return; }
    U.raw = { cols: U.raw.cols, rows: U.raw.rows.filter((x) => String(x[(U.raw.cols || []).indexOf('email')]).toLowerCase() !== email) };
  }
  /* their quarter hours too (December 1) */
  if (U.slots) U.slots = { cols: U.slots.cols, rows: U.slots.rows.filter((x) => String(x[(U.slots.cols || []).indexOf('email')]).toLowerCase() !== email) };
  U.rows = null;
  U.qrows = null;
  C.setState({ us_forget: '', us_rev: (C.state.us_rev || 0) + 1 });
  C.toast(name + '’s usage is deleted.', 'ok');
}

/* ------------------------------------------------------------- context */
function APP_CTX(C) {
  const D = C.D, S = C.state;
  const U = D.usage && D.usage.raw ? D.usage : null;
  const me = (C.viewer() || {}).email || '';
  const settings = Object.assign({ keepDays: 396, includeMe: false, resolution: 'day', firstDay: null, bytes: null }, (U && U.settings) || {});
  const includeMe = S.us_me == null ? !!settings.includeMe : !!S.us_me;
  if (U && !U.rows) U.rows = USG.rows(U.raw);
  /* the resolution's rows: finer than a day the quarter hours, a month the days by their month (December 1) */
  const R = USG.res(settings.resolution), at = U && U.at != null ? U.at : Date.now(), off = -new Date(at).getTimezoneOffset();
  if (U && !U.qrows) U.qrows = USG.slotRows(U.slots);
  if (U && (!U.srows || U.srows.id !== R.id || U.srows.d !== U.rows || U.srows.q !== U.qrows)) U.srows = { id: R.id, d: U.rows, q: U.qrows, rows: USG.rowsAt(R.id, U.rows, U.qrows, off) };
  const users = (D.roster && D.roster.users) || [];
  const page = S.us_page;   // only ever one of US_PAGE_WORD's (links are checked in APP_LIVE_READY)
  return {
    today: F.iso(D.today), me: me, rows: U ? U.rows : [], settings: settings, includeMe: includeMe,
    res: R, at: at, off: off, srows: U ? U.srows.rows : [], noSlots: !!U && !!R.min && !U.qrows.length, loaded: (U && U.span) || '24 weeks',
    ps: USG.people(users, me, includeMe), users: users, P: D.portfolio || {}, page: page,
    keyed: !!S.us_key, ready: !!S.us_key && !!U,
    releases: (U && U.releases) || USG.RELEASES,
    /* what the figures depend on: the usage loaded or changed (us_rev), Include me and the documents (the roster and
       the day are in before usage loads) */
    stamp: [S.us_rev || 0, includeMe ? 1 : 0, D.version || 0].join('|')
  };
}
/* the figures, worked out once for the data in hand (hovering re-renders, it doesn't recount) */
function usCache(C, ctx, key, fn) {
  const c = C._usc && C._usc.stamp === ctx.stamp ? C._usc : (C._usc = { stamp: ctx.stamp, v: {} });
  if (!(key in c.v)) c.v[key] = fn();
  return c.v[key];
}
function usHover(C, c, i) { return () => { const h = C.state.us_hov; if (!h || h.c !== c || h.i !== i) C.setState({ us_hov: { c: c, i: i } }); }; }
function usLeave(C) { return () => { if (C.state.us_hov) C.setState({ us_hov: null }); }; }
function usGo(C, page, extra) { C.setState(Object.assign({ us_page: page, us_hov: null, menu: '' }, extra || {})); }
function usRole(ctx, p) {
  if (p.orgRole === 'lead') {
    const names = (p.leadDivisions || []).map((id) => ((ctx.P.divisions || []).find((d) => d.id === id) || {}).name).filter(Boolean);
    return names.length ? 'Lead, ' + F.list(names) : 'Lead';
  }
  return F.roleLabel(p.orgRole);
}
function usInitials(p) { const w = String(p.name || p.email).split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }

/* a bar chart: one series, baseline-anchored bars, a hover label; `max` is the axis top */
function usBars(C, id, vals, max, ticks, labels, aria, tipOf, ref) {
  const H = 150;
  const hov = C.state.us_hov && C.state.us_hov.c === id ? C.state.us_hov.i : null;
  const n = vals.length;
  return {
    ticks: ticks.map((t) => ({ label: String(t), style: 'bottom: ' + Math.round(H * t / max) + 'px' })),
    grid: ticks.filter((t) => t).map((t) => ({ style: 'bottom: ' + Math.round(H * t / max) + 'px' })),
    ref: ref ? { style: 'bottom: ' + Math.round(H * ref.v / max) + 'px', label: ref.label } : null,
    bars: vals.map((v, i) => ({
      k: id + '-' + i, cls: 'us-bar' + (hov === i ? ' on' : ''), style: 'height: ' + Math.max(v ? 2 : 0, Math.round(H * v / max)) + 'px',
      aria: aria(i), showVal: i === n - 1 && hov == null, val: String(vals[i]), hover: usHover(C, id, i), leave: usLeave(C)
    })),
    labels: labels.map((t, i) => ({ k: id + '-x' + i, t: t })),
    tip: hov == null ? null : Object.assign({ style: 'left: ' + Math.min(78, Math.max(0, Math.round(100 * (hov + 0.5) / n) - 11)) + '%' }, tipOf(hov)),
    aria: aria(-1)
  };
}
/* the changes the pages couldn't save (December 21): in the tile, and why in the table's cell */
function usLostTile(T) { return T.lost ? T.lost + ' more ' + (T.lost === 1 ? 'wasn’t' : 'weren’t') + ' saved. ' : ''; }
function usLostWhy(a) {
  const by = a.lostBy || {}, out = [];
  if (by.conflict) out.push(by.conflict + ': someone else had just deleted, locked or ended what was being changed');
  if (by.outdated) out.push(by.outdated + ': the page was out of date');
  if (by.rule) out.push(by.rule + ': the person may not make that change');
  return out.length ? out.join('. ') : 'Every change was saved';
}
function usNiceMax(m) { const steps = [4, 8, 10, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000]; return steps.find((s) => s >= m * 1.15) || Math.ceil(m * 1.2); }
function usTicks(max) { return [0, max / 4, max / 2, 3 * max / 4, max].map((x) => Math.round(x * 10) / 10); }
function usSpark(vals) {
  const W = 132, H = 30, n = vals.length, max = Math.max(4, ...vals);
  const first = vals.findIndex((v) => v > 0);
  const from = first < 0 ? n - 1 : first;
  const pts = [];
  for (let i = from; i < n; i++) pts.push([Math.round((4 + (W - 8) * i / (n - 1)) * 10) / 10, Math.round((H - 4 - (H - 8) * vals[i] / max) * 10) / 10]);
  return { pts: pts.map((p) => p.join(',')).join(' '), ex: pts[pts.length - 1][0], ey: pts[pts.length - 1][1] };
}

/* ------------------------------------------------------------- Overview (board 1) */
function usPeopleTicks(max) { const step = Math.max(1, Math.ceil(max / 4)); const out = []; for (let t = 0; t <= max; t += step) out.push(t); return out; }
function usPickupText(pk, rel, of) {
  const noun = rel.kind === 'tab' ? 'visit' : rel.kind === 'save' ? 'change' : 'use';
  if (!pk.people) return 'No one has used it yet.';
  if (!rel.kind || pk.people > 2) return pk.people + ' of ' + of + ' people have used it, ' + pk.last7 + ' in the last 7 days.';
  if (pk.people === 1) return pk.first[0].name + ', ' + F.plural(pk.uses, noun) + '. No one else yet.';
  return pk.first[0].name + ' and ' + pk.first[1].name + ', ' + F.plural(pk.uses, noun) + ' between them.';
}
function usOverviewVM(C, ctx) {
  if (ctx.res.id !== 'day') return usOverviewAt(C, ctx);
  const n = C.state.us_per;
  const per = US_PERIODS.find((p) => p[0] === n) || US_PERIODS[0];
  const w = USG.period(ctx.today, per[0]);
  const fig = usCache(C, ctx, 'ov:' + per[0], () => ({
    T: USG.totals(ctx.rows, ctx.ps, w.from, w.to), Pv: USG.totals(ctx.rows, ctx.ps, w.prevFrom, w.prevTo), regs: USG.regulars(ctx.rows, ctx.ps, ctx.today),
    weeks: USG.weekly(ctx.rows, ctx.ps, ctx.today, 12), apps: USG.apps(ctx.rows, ctx.ps, ctx.today, w.from, w.to), quiet: USG.quiet(ctx.rows, ctx.ps, ctx.today)
  }));
  const T = fig.T, Pv = fig.Pv, before = per[2], wk = fig.weeks;
  const tiles = [
    ['us-t-people', 'People active', String(T.people), 'of ' + T.of, Pv.people + ' ' + before],
    ['us-t-days', 'Active days', String(T.activeDays), '', Pv.activeDays + ' ' + before],
    ['us-t-time', 'Time in the apps', usH(T.minutes), '', usH(Pv.minutes) + ' ' + before + (T.people ? '; ' + usH(T.medianMinutes) + ' each at the median' : '')],
    ['us-t-saves', 'Changes saved', String(T.saves), '', usLostTile(T) + Pv.saves + ' ' + before],
    ['us-t-regs', 'Regulars', String(fig.regs.length), 'of ' + T.of, '2 or more days in 3 of the last 4 weeks']
  ].map((t) => ({ k: t[0], label: t[1], value: t[2], of: t[3], hasOf: !!t[3], sub: t[4] }));
  const lab = wk.map((x, i) => (i % 4 === 0 || i === wk.length - 1 ? usDay(x.start) : ''));
  const team = T.of;
  const pmax = Math.max(team, ...wk.map((x) => x.people)) + 1;
  const wkTip = (i) => ({ title: 'Week of ' + usDay(wk[i].start), text: F.plural(wk[i].people, 'person', 'people') + ' active, ' + usH(wk[i].minutes) });
  const ppl = usBars(C, 'ppl', wk.map((x) => x.people), pmax, usPeopleTicks(pmax), lab,
    (i) => (i < 0 ? 'People active each week, twelve weeks' : 'Week of ' + usDay(wk[i].start) + ': ' + F.plural(wk[i].people, 'person', 'people') + ' active'), wkTip, { v: team, label: 'Team: ' + team });
  const hmax = usNiceMax(Math.max(1, ...wk.map((x) => x.hours)));
  const hrs = usBars(C, 'hrs', wk.map((x) => x.hours), hmax, usTicks(hmax), lab,
    (i) => (i < 0 ? 'Hours in the apps each week, twelve weeks' : 'Week of ' + usDay(wk[i].start) + ': ' + usH(wk[i].minutes)), wkTip, null);
  const apps = fig.apps.slice().sort((a, b) => b.people - a.people || b.minutes - a.minutes || USG.APPS.indexOf(a.app) - USG.APPS.indexOf(b.app)).map((a) => {
    const sp = usSpark(a.weekly);
    const since = a.first && a.first > wk[0].start ? 'Since ' + usDay(a.first) : '';
    return { k: 'us-app-' + a.app, name: a.name, since: since, hasSince: !!since, fill: 'width: ' + (team ? Math.round(100 * a.people / team) : 0) + '%', people: a.people + ' of ' + team,
      pts: sp.pts, ex: sp.ex, ey: sp.ey, sparkAria: a.name + ', people active each week: ' + a.weekly.join(', '), time: usH(a.minutes), saves: String(a.saves), lost: String(a.lost), lostCls: 'r num ' + (a.lost ? 'us-lost' : 'muted'), lostTitle: usLostWhy(a),
      open: () => usGo(C, 'apps', { us_app: a.app }), openAria: 'Open ' + a.name + ' in Apps and features' };
  });
  const quiet = fig.quiet.map((q) => {
    const p = ctx.ps.find((x) => x.email === q.email);
    return { k: 'us-q-' + q.email, initials: usInitials(p), name: p.name, sub: usRole(ctx, p) + '. ' + (q.last ? 'Last active ' + usDay(q.last) + '.' : 'Nothing in the last 24 weeks.'),
      pill: q.days == null ? 'Not seen' : q.days + ' days', open: () => usGo(C, 'person', { us_person: q.email }), openLabel: 'Open ' + p.name.split(' ')[0] + '’s usage' };
  });
  const rels = USG.recentReleases(ctx.releases, ctx.today, 30).slice().reverse().map((r) => {
    const pk = usCache(C, ctx, 'pk:' + r.id, () => USG.pickup(ctx.rows, ctx.ps, r, ctx.today));
    return { k: 'us-rel-' + r.id, name: r.name, day: usDay(r.day), text: usPickupText(pk, r, team), open: () => usGo(C, 'apps', { us_rel: r.id }), openAria: 'See who picked up ' + r.name };
  });
  return {
    sub: usSpan(w.from, w.to) + ', against ' + usSpan(w.prevFrom, w.prevTo) + '. ' + F.plural(team, 'person', 'people') + ' counted, ' + (ctx.includeMe ? 'you included.' : 'you left out.'),
    tiles: tiles, anon: T.anonMinutes ? 'Also ' + usH(T.anonMinutes) + ' from pages that couldn’t see a Hub sign-in, mostly Confluence embeds. It counts toward no one.' : '',
    ppl: ppl, hrs: hrs, apps: apps, quiet: quiet, hasQuiet: quiet.length > 0, quietN: String(quiet.length), rels: rels, hasRels: rels.length > 0,
    pplTitle: 'People active each week', pplSub: 'Twelve weeks. The dashed line is everyone counted.', hrsTitle: 'Hours in the apps each week',
    hrsSub: 'Active minutes only. Hover a week for its figures.', appsSub: 'The same period. Each week is people active in the app, over twelve weeks.', eachCol: 'Each week', pbCls: 'us-pb'
  };
}
/* the Overview finer than a day, or by the month (December 1): the same parts, in the resolution's units. Its charts
   show the longest period, a bar each unit; gone quiet, regulars and what shipped stay in days */
function usOverviewAt(C, ctx) {
  const R = ctx.res, per = R.per[usPerIdx(C.state)];
  const w = USG.windowOf(R.id, per[0], ctx.at, ctx.off, ctx.today), ks = USG.lastKeys(R.id, R.chart, ctx.at, ctx.off, ctx.today);
  const fig = usCache(C, ctx, 'ov:' + R.id + ':' + per[0], () => ({
    T: USG.totals(ctx.srows, ctx.ps, w.from, w.to), Pv: USG.totals(ctx.srows, ctx.ps, w.prevFrom, w.prevTo), regs: USG.regulars(ctx.rows, ctx.ps, ctx.today),
    ser: USG.series(ctx.srows, ctx.ps, ks), appSer: USG.appSeries(ctx.srows, ctx.ps, ks), apps: USG.apps(ctx.srows, ctx.ps, ctx.today, w.from, w.to),
    first: USG.firstDays(ctx.rows, ctx.ps), quiet: USG.quiet(ctx.rows, ctx.ps, ctx.today)
  }));
  const T = fig.T, Pv = fig.Pv, before = per[2], ser = fig.ser, unit = R.unit;
  const tiles = [
    ['us-t-people', 'People active', String(T.people), 'of ' + T.of, Pv.people + ' ' + before],
    ['us-t-days', 'Active ' + R.units, String(T.activeDays), '', Pv.activeDays + ' ' + before],
    ['us-t-time', 'Time in the apps', usH(T.minutes), '', usH(Pv.minutes) + ' ' + before + (T.people ? '; ' + usH(T.medianMinutes) + ' each at the median' : '')],
    ['us-t-saves', 'Changes saved', String(T.saves), '', usLostTile(T) + Pv.saves + ' ' + before],
    ['us-t-regs', 'Regulars', String(fig.regs.length), 'of ' + T.of, '2 or more days in 3 of the last 4 weeks']
  ].map((t) => ({ k: t[0], label: t[1], value: t[2], of: t[3], hasOf: !!t[3], sub: t[4] }));
  const lab = ser.map((x) => usKeyLabel(R, x.key));
  const team = T.of;
  const pmax = Math.max(team, ...ser.map((x) => x.people)) + 1;
  const tip = (i) => ({ title: usKeyTitle(R, ser[i].key), text: F.plural(ser[i].people, 'person', 'people') + ' active, ' + usH(ser[i].minutes) });
  const ppl = usBars(C, 'ppl', ser.map((x) => x.people), pmax, usPeopleTicks(pmax), lab,
    (i) => (i < 0 ? 'People active each ' + unit + ', the last ' + R.chartWords.replace('twelve', '12') : usKeyTitle(R, ser[i].key) + ': ' + F.plural(ser[i].people, 'person', 'people') + ' active'), tip, { v: team, label: 'Team: ' + team });
  /* the time: minutes finer than a day, hours by the month */
  const tv = ser.map((x) => (R.min ? x.minutes : Math.round(x.minutes / 6) / 10)), tmax = usNiceMax(Math.max(1, ...tv));
  const hrs = usBars(C, 'hrs', tv, tmax, usTicks(tmax), lab,
    (i) => (i < 0 ? (R.min ? 'Minutes' : 'Hours') + ' in the apps each ' + unit + ', the last ' + R.chartWords.replace('twelve', '12') : usKeyTitle(R, ser[i].key) + ': ' + usH(ser[i].minutes)), tip, null);
  const apps = fig.apps.slice().sort((a, b) => b.people - a.people || b.minutes - a.minutes || USG.APPS.indexOf(a.app) - USG.APPS.indexOf(b.app)).map((a) => {
    const vals = fig.appSer[a.app], sp = usSpark(vals);
    /* by the month, an app that began inside the twelve months says since when */
    const since = R.id === 'month' && fig.first[a.app] && USG.monthOf(fig.first[a.app]) > ks[0] ? 'Since ' + usDay(fig.first[a.app]) : '';
    return { k: 'us-app-' + a.app, name: a.name, since: since, hasSince: !!since, fill: 'width: ' + (team ? Math.round(100 * a.people / team) : 0) + '%', people: a.people + ' of ' + team,
      pts: sp.pts, ex: sp.ex, ey: sp.ey, sparkAria: a.name + ', people active each ' + unit + ': ' + vals.join(', '), time: usH(a.minutes), saves: String(a.saves), lost: String(a.lost), lostCls: 'r num ' + (a.lost ? 'us-lost' : 'muted'), lostTitle: usLostWhy(a),
      open: () => usGo(C, 'apps', { us_app: a.app }), openAria: 'Open ' + a.name + ' in Apps and features' };
  });
  const quiet = fig.quiet.map((q) => {
    const p = ctx.ps.find((x) => x.email === q.email);
    return { k: 'us-q-' + q.email, initials: usInitials(p), name: p.name, sub: usRole(ctx, p) + '. ' + (q.last ? 'Last active ' + usDay(q.last) + '.' : 'Nothing in the last ' + ctx.loaded + '.'),
      pill: q.days == null ? 'Not seen' : q.days + ' days', open: () => usGo(C, 'person', { us_person: q.email }), openLabel: 'Open ' + p.name.split(' ')[0] + '’s usage' };
  });
  const rels = USG.recentReleases(ctx.releases, ctx.today, 30).slice().reverse().map((r) => {
    const pk = usCache(C, ctx, 'pk:' + r.id, () => USG.pickup(ctx.rows, ctx.ps, r, ctx.today));
    return { k: 'us-rel-' + r.id, name: r.name, day: usDay(r.day), text: usPickupText(pk, r, team), open: () => usGo(C, 'apps', { us_rel: r.id }), openAria: 'See who picked up ' + r.name };
  });
  const span = R.chartWords[0].toUpperCase() + R.chartWords.slice(1);
  return {
    sub: usKeySpan(R, w.from, w.to) + ', against ' + usKeySpan(R, w.prevFrom, w.prevTo) + '. ' + F.plural(team, 'person', 'people') + ' counted, ' + (ctx.includeMe ? 'you included.' : 'you left out.'),
    tiles: tiles, anon: T.anonMinutes ? 'Also ' + usH(T.anonMinutes) + ' from pages that couldn’t see a Hub sign-in, mostly Confluence embeds. It counts toward no one.' : '',
    ppl: ppl, hrs: hrs, apps: apps, quiet: quiet, hasQuiet: quiet.length > 0, quietN: String(quiet.length), rels: rels, hasRels: rels.length > 0,
    pplTitle: 'People active each ' + unit, pplSub: (R.min ? 'The last ' + R.chartWords : span) + '. The dashed line is everyone counted.',
    hrsTitle: (R.min ? 'Minutes' : 'Hours') + ' in the apps each ' + unit, hrsSub: 'Active minutes only. Hover ' + (unit === 'hour' ? 'an ' : 'a ') + unit + ' for its figures.',
    appsSub: 'The same period. Each ' + unit + ' is people active in the app, over ' + (R.min ? 'the last ' : '') + R.chartWords + '.', eachCol: 'Each ' + unit, pbCls: R.chart > 24 ? 'us-pb us-dense' : 'us-pb'
  };
}

/* ------------------------------------------------------------- People (board 2) */
const US_LEGEND = { day: ['Under 15 min', '15 to 44 min', '45 to 89 min', '90 min or more'], month: ['Under 2 h', '2 to 7 h', '8 to 19 h', '20 h or more'] };
/* the strip's legend: a day's (as part-legend.html), a month's in hours, finer than a day in thirds of the unit */
function usLegend(R) {
  const t = R.min ? ['Under ' + R.min / 3 + ' min', R.min / 3 + ' to ' + (2 * R.min / 3 - 1) + ' min', 2 * R.min / 3 + ' to ' + (R.min - 1) + ' min', 'The whole ' + R.unit] : US_LEGEND[R.id];
  return [{ k: 'l0', cls: 'us-c l0', t: 'Not active' }].concat(t.map((x, i) => ({ k: 'l' + (i + 1), cls: 'us-c l' + (i + 1), t: x })));
}
function usPeopleVM(C, ctx) {
  if (ctx.res.id !== 'day') return usPeopleAt(C, ctx);
  const w = USG.period(ctx.today, 28);
  const fig = usCache(C, ctx, 'pp', () => {
    const work = USG.work(C.D, w.from, w.to), last = USG.lastActive(ctx.rows, ctx.ps), quiet = {};
    USG.quiet(ctx.rows, ctx.ps, ctx.today).forEach((q) => { quiet[q.email] = q; });
    return ctx.ps.map((p) => ({ p: p, d: USG.personDays(ctx.rows, p.email, w.from, w.to), last: last[p.email] || null, quiet: quiet[p.email] || null, reads: (work[p.email] || {}).readings || 0 }));
  });
  const quietOf = (x) => !!x.quiet;
  const F_ = C.state.us_filter, q = String(C.state.us_q || '').trim().toLowerCase();
  const pass = (x) => (F_ === 'leads' ? x.p.orgRole === 'lead' : F_ === 'ics' ? x.p.orgRole === 'ic' : F_ === 'quiet' ? quietOf(x) : true) && (!q || x.p.name.toLowerCase().indexOf(q) >= 0);
  const hov = C.state.us_hov && C.state.us_hov.c === 'strip' ? String(C.state.us_hov.i) : '';
  const rows = fig.filter(pass).slice().sort((a, b) => b.d.days - a.d.days || b.d.minutes - a.d.minutes || a.p.name.localeCompare(b.p.name)).map((x) => {
    const p = x.p;
    let tip = null;
    const strip = x.d.strip.map((c, i) => {
      const id = p.email + '|' + c.day;
      if (hov === id) {
        tip = { title: usDayW(c.day), text: c.min ? usH(c.min) + ' in ' + F.list(c.apps.map((a) => USG.APP_NAME[a])) : 'Not active', style: 'left: ' + Math.min(70, Math.max(0, Math.round(100 * i / 28) - 10)) + '%' };
      }
      return { k: 'c' + i, cls: 'us-c l' + c.level + (i === 7 || i === 14 || i === 21 ? ' wk' : '') + (hov === id ? ' on' : ''), hover: usHover(C, 'strip', id), leave: usLeave(C) };
    });
    return {
      k: 'us-p-' + p.email, initials: usInitials(p), name: p.name, open: () => usGo(C, 'person', { us_person: p.email }), openAria: 'Open ' + p.name + '’s usage',
      sub: usRole(ctx, p) + '. ' + (x.last ? 'Last active ' + usDay(x.last) + '.' : 'Nothing in the last ' + ctx.loaded + '.'),
      quiet: quietOf(x), quietText: !x.quiet ? '' : x.quiet.days == null ? 'Not seen in ' + ctx.loaded : 'Quiet ' + x.quiet.days + ' days', left: p.left,
      strip: strip, stripAria: p.name + ', active on ' + x.d.days + ' of the last 28 days', days: String(x.d.days), tip: tip, hasTip: !!tip,
      chips: x.d.apps.map((a) => ({ k: 'a-' + a.app, name: a.name, days: String(a.days) })), noChips: !x.d.apps.length,
      time: usH(x.d.minutes), saves: F.plural(x.d.saves, 'change') + ' saved', reads: String(x.reads)
    };
  });
  const count = (f) => String(fig.filter((x) => (f === 'leads' ? x.p.orgRole === 'lead' : f === 'ics' ? x.p.orgRole === 'ic' : f === 'quiet' ? quietOf(x) : true)).length);
  const chips = [['all', 'Everyone'], ['leads', 'Leads'], ['ics', 'Engineers'], ['quiet', 'Gone quiet']].map((c) => ({
    k: 'us-f-' + c[0], label: c[1], n: count(c[0]), cls: F_ === c[0] ? 'chip on' : 'chip', pressed: F_ === c[0] ? 'true' : 'false', pick: () => C.setState({ us_filter: c[0] })
  }));
  const half = fig.filter((x) => x.d.days >= 14).length;
  const anon = USG.totals(ctx.rows, ctx.ps, w.from, w.to).anonMinutes;
  return {
    sub: usSpan(w.from, w.to) + '. ' + half + ' of ' + fig.length + ' active on 14 days or more.',
    q: C.state.us_q, onQ: (e) => C.setState({ us_q: usVal(e) }), chips: chips, rows: rows, empty: rows.length ? '' : 'No one matches.', hasEmpty: !rows.length,
    anon: anon ? 'Not signed in: ' + usH(anon) + ', mostly Confluence embeds.' : '',
    aria: 'Everyone, last 28 days', activeCol: 'Active days, last 28', appsCol: 'Apps, by days in them', legend: usLegend(ctx.res), legendAria: 'Active minutes in a day'
  };
}
/* People finer than a day, or by the month (December 1): each person's strip a cell a unit over People's window
   (24 units, or 12 months), their active units, apps, time and readings in it; last active and gone quiet in days */
function usPeopleAt(C, ctx) {
  const R = ctx.res, ks = USG.lastKeys(R.id, R.span, ctx.at, ctx.off, ctx.today), from = ks[0], to = ks[ks.length - 1];
  const fig = usCache(C, ctx, 'pp:' + R.id, () => {
    /* the readings in the window: finer than a day by the ms, by the month from its first day to its last */
    const work = R.min ? USG.work(C.D, from, to + R.min * 60000) : USG.work(C.D, from + '-01', USG.addDays(USG.addMonths(to, 1) + '-01', -1));
    const last = USG.lastActive(ctx.rows, ctx.ps), quiet = {};
    USG.quiet(ctx.rows, ctx.ps, ctx.today).forEach((q) => { quiet[q.email] = q; });
    return ctx.ps.map((p) => ({ p: p, d: USG.personDays(ctx.srows, p.email, from, to), strip: USG.strip(ctx.srows, p.email, ks, R.id), last: last[p.email] || null, quiet: quiet[p.email] || null, reads: (work[p.email] || {}).readings || 0 }));
  });
  const quietOf = (x) => !!x.quiet;
  const F_ = C.state.us_filter, q = String(C.state.us_q || '').trim().toLowerCase();
  const pass = (x) => (F_ === 'leads' ? x.p.orgRole === 'lead' : F_ === 'ics' ? x.p.orgRole === 'ic' : F_ === 'quiet' ? quietOf(x) : true) && (!q || x.p.name.toLowerCase().indexOf(q) >= 0);
  const hov = C.state.us_hov && C.state.us_hov.c === 'strip' ? String(C.state.us_hov.i) : '';
  const grp = R.min ? 4 : 3;   // a gap each hour (or two, or four), each quarter of the year
  const rows = fig.filter(pass).slice().sort((a, b) => b.d.days - a.d.days || b.d.minutes - a.d.minutes || a.p.name.localeCompare(b.p.name)).map((x) => {
    const p = x.p;
    let tip = null;
    const strip = x.strip.map((c, i) => {
      const id = p.email + '|' + c.day;
      if (hov === id) {
        tip = { title: usKeyTitle(R, c.day), text: c.min ? usH(c.min) + ' in ' + F.list(c.apps.map((a) => USG.APP_NAME[a])) : 'Not active', style: 'left: ' + Math.min(70, Math.max(0, Math.round(100 * i / ks.length) - 10)) + '%' };
      }
      return { k: 'c' + i, cls: 'us-c l' + c.level + (i && i % grp === 0 ? ' wk' : '') + (hov === id ? ' on' : ''), hover: usHover(C, 'strip', id), leave: usLeave(C) };
    });
    return {
      k: 'us-p-' + p.email, initials: usInitials(p), name: p.name, open: () => usGo(C, 'person', { us_person: p.email }), openAria: 'Open ' + p.name + '’s usage',
      sub: usRole(ctx, p) + '. ' + (x.last ? 'Last active ' + usDay(x.last) + '.' : 'Nothing in the last ' + ctx.loaded + '.'),
      quiet: quietOf(x), quietText: !x.quiet ? '' : x.quiet.days == null ? 'Not seen in ' + ctx.loaded : 'Quiet ' + x.quiet.days + ' days', left: p.left,
      strip: strip, stripAria: p.name + ', active in ' + x.d.days + ' of the last ' + ks.length + ' ' + R.units, days: String(x.d.days), tip: tip, hasTip: !!tip,
      chips: x.d.apps.map((a) => ({ k: 'a-' + a.app, name: a.name, days: String(a.days) })), noChips: !x.d.apps.length,
      time: usH(x.d.minutes), saves: F.plural(x.d.saves, 'change') + ' saved', reads: String(x.reads)
    };
  });
  const count = (f) => String(fig.filter((x) => (f === 'leads' ? x.p.orgRole === 'lead' : f === 'ics' ? x.p.orgRole === 'ic' : f === 'quiet' ? quietOf(x) : true)).length);
  const chips = [['all', 'Everyone'], ['leads', 'Leads'], ['ics', 'Engineers'], ['quiet', 'Gone quiet']].map((c) => ({
    k: 'us-f-' + c[0], label: c[1], n: count(c[0]), cls: F_ === c[0] ? 'chip on' : 'chip', pressed: F_ === c[0] ? 'true' : 'false', pick: () => C.setState({ us_filter: c[0] })
  }));
  const half = fig.filter((x) => x.d.days >= ks.length / 2).length;
  const anon = USG.totals(ctx.srows, ctx.ps, from, to).anonMinutes;
  return {
    sub: usKeySpan(R, from, to) + '. ' + half + ' of ' + fig.length + ' active in ' + ks.length / 2 + ' ' + R.units + ' or more.',
    q: C.state.us_q, onQ: (e) => C.setState({ us_q: usVal(e) }), chips: chips, rows: rows, empty: rows.length ? '' : 'No one matches.', hasEmpty: !rows.length,
    anon: anon ? 'Not signed in: ' + usH(anon) + ', mostly Confluence embeds.' : '',
    aria: 'Everyone, last ' + R.spanWords, activeCol: 'Active ' + R.units + ', last ' + ks.length, appsCol: 'Apps, by ' + R.units + ' in them', legend: usLegend(R),
    legendAria: R.min ? 'Active minutes in ' + (R.unit === 'hour' ? 'an ' : 'a ') + R.unit : 'Active hours in a month'
  };
}

/* ------------------------------------------------------------- one person (board 3) */
function usPersonVM(C, ctx) {
  const email = C.state.us_person;
  const p = ctx.ps.find((x) => x.email === email) || USG.people(ctx.users, '', true).find((x) => x.email === email);
  const back = () => usGo(C, 'people');
  if (!p) return { missing: true, text: 'No one on the roster has that email.', back: back, name: '', initials: '' };
  const fig = usCache(C, ctx, 'pr:' + email, () => USG.person(ctx.rows, email, ctx.today, 12));
  const work = usCache(C, ctx, 'wk12', () => USG.work(C.D, fig.from, fig.to))[email] || { readings: 0, versions: 0, orders: 0 };
  const last = USG.lastActive(ctx.rows, [p])[email];
  const tiles = [
    ['us-pt-days', 'Active days', String(fig.weekdayDays), 'of ' + fig.weekdays + ' weekdays', 'and ' + fig.weekendDays + ' at weekends'],
    ['us-pt-time', 'Time in the apps', usH(fig.minutes), '', usH(fig.medianDay) + ' on a middle day'],
    ['us-pt-saves', 'Changes saved', String(fig.saves), '', 'every app together'],
    ['us-pt-reads', 'Readings posted', String(work.readings), '', 'from the documents'],
    ['us-pt-from', 'Opened from', usPct(100 - fig.embedPct), 'direct links', usPct(fig.embedPct) + ' embedded, as in Confluence']
  ].map((t) => ({ k: t[0], label: t[1], value: t[2], of: t[3], hasOf: !!t[3], sub: t[4] }));
  const hov = C.state.us_hov && C.state.us_hov.c === 'cal' ? String(C.state.us_hov.i) : '';
  let tip = null;
  const cal = [0, 1, 2, 3, 4, 5, 6].map((wd) => ({
    k: 'r' + wd, label: ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'][wd],
    cells: fig.calendar.map((week, wi) => {
      const c = week[wd];
      if (hov === c.day) tip = { title: usDayW(c.day), text: c.min ? usH(c.min) : 'Not active', style: 'left: ' + Math.min(80, Math.round(100 * wi / 12)) + '%; top: ' + (wd * 19 + 8) + 'px' };
      return { k: 'c' + wi, cls: 'us-c l' + c.level + (hov === c.day ? ' on' : ''), hover: usHover(C, 'cal', c.day), leave: usLeave(C) };
    })
  }));
  const heads = fig.weeks.map((wk, i) => ({ k: 'h' + i, t: i % 4 === 0 ? usDay(wk.start) : '' }));
  const amax = Math.max(1, ...fig.apps.map((a) => a.minutes));
  const apps = fig.apps.map((a) => ({ k: 'a-' + a.app, name: a.name, style: 'width: ' + Math.round(100 * a.minutes / amax) + '%', value: a.minutes ? usH(a.minutes) : 'Never', never: !a.minutes }));
  const shown = fig.sheets.slice(0, 8);   /* the sheets the page lists, and its title says what they are */
  const recent = fig.recent.map((r) => ({ k: 'd-' + r.day, day: usDayW(r.day), apps: r.apps.map((a) => USG.APP_NAME[a]).join(', '), time: usH(r.minutes), saves: String(r.saves),
    from: r.src === 'both' ? 'Both' : r.src === 'embed' ? 'Embedded' : 'Direct link' }));
  return {
    missing: false, name: p.name, initials: usInitials(p), back: back,
    sub: usRole(ctx, p) + '. ' + (last ? 'Last active ' + usDay(last) + '. ' : '') + usSpan(fig.from, fig.to) + '.',
    left: p.left, tiles: tiles, heads: heads, cal: cal, tip: tip, hasTip: !!tip, apps: apps,
    sheets: shown.map((s) => ({ k: 's-' + s.key, name: s.name, uses: String(s.uses) })), noSheets: !fig.sheets.length,
    sheetsTitle: shown.some((s) => /^portal\./.test(s.key)) ? 'Sheets and portal actions' : 'Sheets opened',
    tabsTitle: fig.topApp ? USG.APP_NAME[fig.topApp] + ' tabs' : 'Tabs', tabs: fig.tabs.map((t) => ({ k: 't-' + t.key, name: t.name, visits: String(t.visits) })), noTabs: !fig.tabs.length,
    work: [['Readings posted', work.readings, 'who and when, on each reading'], ['Plan versions committed', work.versions, 'from November 30, who committed each'], ['Order changes', work.orders, 'each order’s history']]
      .map((x, i) => ({ k: 'w' + i, name: x[0], n: String(x[1]), sub: x[2] })),
    recent: recent, noRecent: !recent.length
  };
}

/* ------------------------------------------------------------- Apps and features (board 4) */
function usAppsVM(C, ctx) {
  const app = C.state.us_app;   // only ever one of USG.APPS (links are checked in APP_LIVE_READY)
  /* its window and short period in the resolution (December 1): Day's 28 and 7 days, else People's window and the
     Overview's first period; its sheets' twelve weeks, never used and what shipped stay in days */
  const R = ctx.res, day = R.id === 'day', wks = USG.weeks(ctx.today, 12);
  const w = day ? USG.period(ctx.today, 28) : USG.windowOf(R.id, R.span, ctx.at, ctx.off, ctx.today), w7 = day ? USG.period(ctx.today, 7) : USG.windowOf(R.id, R.per[0][0], ctx.at, ctx.off, ctx.today);
  const inW = 'in the last ' + R.spanWords, inS = 'in the last ' + R.shortWords;
  const fig = usCache(C, ctx, 'ap:' + R.id, () => ({ apps: USG.apps(ctx.srows, ctx.ps, ctx.today, w.from, w.to), apps7: USG.apps(ctx.srows, ctx.ps, ctx.today, w7.from, w7.to),
    rows12: ctx.rows.filter((r) => r.day >= wks[0].start) }));
  const a = fig.apps.find((x) => x.app === app), a7 = fig.apps7.find((x) => x.app === app);
  const of = ctx.ps.filter((x) => !x.left).length;
  const tabsApps = fig.apps.slice().sort((x, y) => y.people - x.people || y.minutes - x.minutes || USG.APPS.indexOf(x.app) - USG.APPS.indexOf(y.app)).map((x) => ({
    k: 'us-at-' + x.app, label: x.name, n: String(x.people), cls: x.app === app ? 'tab on' : 'tab', sel: x.app === app ? 'true' : 'false', pick: () => C.setState({ us_app: x.app, us_hov: null })
  }));
  const sheets = usCache(C, ctx, 'sheets:' + R.id + ':' + app, () => USG.sheets(fig.rows12, ctx.ps, app, w.from, w.to, day ? undefined : ctx.srows));
  /* the portal saves no document: its analyses run stand in for its saves */
  const runs = sheets.find((s) => s.key === 'portal.run');
  const tiles = [
    ['us-at-people', 'People', String(a.people), 'of ' + of, a7.people + ' ' + inS],
    ['us-at-time', 'Time', usH(a.minutes), '', inW],
    app === 'portal' ? ['us-at-runs', 'Analyses run', String(runs ? runs.uses : 0), '', inW] : ['us-at-saves', 'Changes saved', String(a.saves), '', inW],
    ['us-at-from', 'Opened from', usPct(a.embedPct), 'embedded', usPct(a.minutes ? 100 - a.embedPct : 0) + ' from a direct link'],
    ['us-at-phone', 'On a phone', usPct(a.phonePct), '', 'of its active minutes']
  ].map((t) => ({ k: t[0], label: t[1], value: t[2], of: t[3], hasOf: !!t[3], sub: t[4] }));
  const tabs = usCache(C, ctx, 'tabs:' + R.id + ':' + app, () => USG.tabs(ctx.srows, ctx.ps, app, w.from, w.to));
  const tmax = Math.max(1, ...tabs.map((t) => t.visits));
  const never = usCache(C, ctx, 'never', () => USG.neverUsed(fig.rows12, ctx.ps));
  /* long lists stay short: the sheets nobody opened in twelve weeks, and Not used past the first few, on request */
  const allSheets = !!C.state.us_allSheets, allNever = !!C.state.us_allNever;
  const unopened = sheets.filter((s) => !s.usesAll).length;
  const rels = ctx.releases.slice().sort((x, y) => (x.day < y.day ? 1 : x.day > y.day ? -1 : 0));
  const rel = rels.find((r) => r.id === C.state.us_rel) || rels[0] || null;
  let pick = null;
  if (rel) {
    const pk = usCache(C, ctx, 'pk:' + rel.id, () => USG.pickup(ctx.rows, ctx.ps, rel, ctx.today));
    const curve = pk.curve.slice(-42);
    const cmax = Math.max(of, ...curve.map((c) => c.people)) + 1;
    pick = {
      opts: rels.map((r) => ({ v: r.id, label: r.name + ', ' + usDay(r.day) })), v: rel.id, on: (e) => C.setState({ us_rel: usVal(e), us_hov: null }),
      sub: 'People who had used it, by each day since ' + usDay(rel.day),
      chart: curve.length ? usBars(C, 'pick', curve.map((c) => c.people), cmax, usPeopleTicks(cmax), curve.map((c, i) => (i === 0 || i === curve.length - 1 || i === Math.floor(curve.length / 2) ? usDay(c.day) : '')),
        (i) => (i < 0 ? 'People who had used ' + rel.name + ', by day' : usDay(curve[i].day) + ': ' + F.plural(curve[i].people, 'person', 'people')),
        (i) => ({ title: usDayW(curve[i].day), text: F.plural(curve[i].people, 'person', 'people') + ' so far' }), { v: of, label: 'Team: ' + of }) : null,
      first: pk.first.length ? 'First use: ' + pk.first.map((f) => f.name + ' ' + usDay(f.day)).join('; ') + '.' : 'No one has used it yet.',
      older: rel.day < USG.addDays(ctx.today, -US_DAYS) ? 'It shipped before the ' + ctx.loaded + ' loaded here, so its first uses may be earlier.' : ''
    };
  }
  return {
    app: app, name: a.name, appTabs: tabsApps, tiles: tiles,
    isExec: app === 'exec', isSales: app === 'sales', isPlan: app === 'plan', isSpec: app === 'spec', isMine: app === 'mine', isOrders: app === 'orders',
    isPortal: LIVE && app === 'portal',   // a link to the portal at its own address, on the live page only
    sheetsTitle: app === 'portal' ? 'Actions' : 'Sheets', sheetCol: app === 'portal' ? 'Action' : 'Sheet',
    /* everyone signs in to the portal (December 3), so its counts carry a name; any without one are from before */
    note: app === 'portal' ? 'Everyone signs in to the portal, so its counts carry a name.'
      + (a.anonMinutes ? ' Counts without a name are from before sign-in: ' + usH(a.anonMinutes) + ' ' + inW + '.' : '') : '',
    tabsSub: 'Visits ' + inW + ', and by how many people', noTabsText: 'No tabs visited ' + inW + '.',
    peopleCol: 'People, ' + (day ? '28 days' : 'last ' + R.spanWords), usesCol: 'Uses, ' + (day ? '28 days' : 'last ' + R.spanWords),
    sheetsSub: app === 'portal' ? 'Each action the portal counts, by uses over twelve weeks.' : 'Each sheet the app opens, by uses over twelve weeks. A sheet not on the list shows by its code name.',
    neverSub: never.some((x) => /^portal\./.test(x.key)) ? 'Sheets and portal actions on the list nobody used: worth simplifying, explaining or dropping.' : 'Sheets on the list nobody opened: worth simplifying, explaining or dropping.',
    tabs: tabs.map((t) => ({ k: 'us-tab-' + t.key, name: t.name, style: 'width: ' + Math.round(100 * t.visits / tmax) + '%', visits: F.plural(t.visits, 'visit'), people: F.plural(t.people, 'person', 'people') })),
    noTabs: !tabs.length,
    sheets: (allSheets ? sheets : sheets.filter((s) => s.usesAll)).map((s) => ({ k: 'us-sh-' + s.key, name: s.name, code: s.listed ? '' : 'Not on the list', hasCode: !s.listed, never: !s.usesAll,
      people: s.people ? s.people + ' of ' + a.people : 'None', uses: String(s.uses), usesAll: String(s.usesAll), last: s.last ? usDay(s.last) : 'Not in 12 weeks' })),
    noSheets: !sheets.length,
    sheetsMore: unopened ? { open: allSheets ? 'true' : 'false', text: (allSheets ? 'Hide the ' : 'Show the ') + (app === 'portal' ? F.plural(unopened, 'action') + ' never used' : F.plural(unopened, 'sheet') + ' never opened'),
      toggle: () => C.setState({ us_allSheets: !allSheets }) } : null,
    never: (allNever ? never : never.slice(0, US_NEVER_SHOWN)).map((x) => ({ k: 'us-nv-' + x.key, name: x.name, apps: x.apps.join(', ') })), neverN: String(never.length), hasNever: never.length > 0,
    neverMore: never.length > US_NEVER_SHOWN ? { open: allNever ? 'true' : 'false', text: allNever ? 'Show fewer' : 'Show all ' + never.length,
      toggle: () => C.setState({ us_allNever: !allNever }) } : null,
    pick: pick, hasPick: !!pick, hasChart: !!(pick && pick.chart), hasOlder: !!(pick && pick.older)
  };
}

/* ------------------------------------------------------------- Settings (board 5) */
function usBytes(b) { return b == null ? 'size unknown' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (Math.round(b / 104857.6) / 10).toFixed(1) + ' MB'; }
function usSettingsVM(C, ctx) {
  const s = ctx.settings;
  const opts = ctx.users.filter((u) => u && u.email).map((u) => ({ v: String(u.email).toLowerCase(), label: (u.name || u.email) + (u.disabled ? ' (left)' : '') }));
  const pick = C.state.us_forget || '';
  const name = pick ? F.name(pick) : '';
  return {
    keyText: 'Saved in this browser',
    forgetKey: () => usForgetKey(C),
    keep: { v: String(s.keepDays), opts: US_KEEP.map((k) => ({ v: String(k[0]), label: k[1] })),
      on: (e) => { const v = Number(usVal(e)); const k = US_KEEP.find((x) => x[0] === v); if (k) usSettings(C, { keepDays: v }, k[0] ? 'Usage is kept for ' + k[1] + '.' : 'Usage is kept for good.'); } },
    /* the time resolution (December 1): what the Overview, People, and Apps and features count in. A broker from
       before doesn't keep one (and says no to it): Day, and the choice waits for its update */
    res: { v: ctx.res.id, opts: USG.RES_IDS.map((id) => ({ v: id, label: USG.res(id).label })), old: !('resolution' in ((C.D.usage && C.D.usage.settings) || {})),
      hint: !('resolution' in ((C.D.usage && C.D.usage.settings) || {})) ? 'The broker needs its December 1 update before this can change. Until then, everything counts by the day.'
        : 'What the Overview, People, and Apps and features count in, each period ending with the last whole one. Finer than a day shows today; a person’s own page stays in days.',
      on: (e) => { const v = usVal(e); if (USG.RES[v]) usSettings(C, { resolution: v }, 'Shown by the ' + USG.res(v).unit + ' now.'); } },
    incl: { on: s.includeMe ? 'true' : 'false', aria: 'Include me when the page opens', label: s.includeMe ? 'On when the page opens' : 'Off when the page opens',
      toggle: () => usSettings(C, { includeMe: !s.includeMe }, s.includeMe ? 'You are left out when the page opens.' : 'You are included when the page opens.') },
    store: usBytes(s.bytes) + (s.firstDay ? ', from ' + usDay(s.firstDay) + ', ' + s.firstDay.slice(0, 4) : ', nothing kept yet'),
    people: [{ v: '', label: 'Choose a person' }].concat(opts), who: pick, onWho: (e) => C.setState({ us_forget: usVal(e) }),
    del: () => {
      C.confirm({ title: 'Delete ' + name + '’s usage?', body: 'Every count for ' + name + ' goes, for good. Readings and other work in the documents stay.',
        ok: 'Delete usage', danger: true, onOk: () => { usForgetPerson(C, pick); } });
    },
    delLabel: pick ? 'Delete ' + name.split(' ')[0] + '’s usage' : 'Delete usage', noDel: !pick
  };
}

/* ------------------------------------------------------------- the shell */
function APP_SHELL(C, ctx) {
  const S = C.state, v = C.viewer();
  const page = ctx.page;
  const on = (k) => page === k || (k === 'people' && page === 'person');
  const nav = (k) => ({ cls: on(k) ? 'nav on' : 'nav', cur: on(k) ? 'page' : undefined, go: () => usGo(C, k) });
  const ready = ctx.ready;
  return {
    me: v ? { initials: F.initials(v.email), name: F.first(v.email), role: v.role } : { initials: '?', name: 'Not signed in', role: 'Hub sign-in' },
    nav: { overview: nav('overview'), people: nav('people'), apps: nav('apps'), settings: nav('settings') },
    crumb: US_PAGE_WORD[page], hasPerson: page === 'person' && ready,
    crumbPerson: page === 'person' ? (F.person(S.us_person) || {}).name || S.us_person : '',
    per: { show: ready && page === 'overview', opts: ctx.res.per.map((p, i) => ({ k: 'per-' + US_PER_N[i], label: p[1], pressed: usPerIdx(S) === i ? 'true' : 'false', pick: () => C.setState({ us_per: US_PER_N[i], us_hov: null }) })) },
    /* finer than a day with nothing counted by the quarter hour yet (December 1) */
    slots: ready && ctx.noSlots && (page === 'overview' || page === 'people' || page === 'apps') ? 'Nothing counted by the quarter hour yet. Pages and a broker from December 1 on count by the quarter hour; Day and Month show what came before.' : '',
    incl: { show: ready && page !== 'settings', on: ctx.includeMe ? 'true' : 'false', toggle: () => C.setState({ us_me: !ctx.includeMe, us_hov: null }) },
    /* when the figures were last read (December 3, A-3): live only */
    upd: LIVE && ready && page !== 'settings' ? { text: (S.us_stale ? 'Not updated since ' : 'Updated ') + usHm(ctx.at), cls: S.us_stale ? 'us-upd stale' : 'us-upd',
      busy: !!S.us_fresh, go: () => { usRefresh(C); } } : null,
    banner: S.us_banner ? { text: S.us_banner.text, dismiss: () => C.setState({ us_banner: null }) } : null,
    gate: !ctx.keyed ? {
      draft: S.us_keyDraft, onDraft: (e) => C.setState({ us_keyDraft: usVal(e), us_keyErr: '' }), open: () => { usLoad(C, S.us_keyDraft); },
      onKey: (e) => { if (e && e.key === 'Enter') usLoad(C, S.us_keyDraft); }, busy: !!S.us_busy, err: S.us_keyErr, hasErr: !!S.us_keyErr,
      hint: LIVE ? 'Paste USAGE_KEY from the broker’s settings on Railway. It stays in this browser, and nothing loads without it.' : 'This sample’s key is ' + US_SAMPLE_KEY + '.'
    } : null,
    loading: ctx.keyed && !ready ? { text: S.us_retry && !S.us_busy ? 'Usage didn’t load.' : 'Loading usage…', retry: S.us_retry && !S.us_busy ? () => { usLoad(C, S.us_key); } : null } : null,
    isOverview: ready && page === 'overview', isPeople: ready && page === 'people', isPerson: ready && page === 'person', isApps: ready && page === 'apps', isSettings: ready && page === 'settings',
    ov: ready && page === 'overview' ? usOverviewVM(C, ctx) : null,
    pp: ready && page === 'people' ? usPeopleVM(C, ctx) : null,
    pr: ready && page === 'person' ? usPersonVM(C, ctx) : null,
    ap: ready && page === 'apps' ? usAppsVM(C, ctx) : null,
    st: ready && page === 'settings' ? usSettingsVM(C, ctx) : null
  };
}

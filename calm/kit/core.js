/* ============================================================================
   Calm kit: core runtime shared by all four apps.
   Built into each .dc.html by build.py, AFTER the engine (RD), the sample data
   (calmSample) and the seeds (SEEDS), and BEFORE the module files and the app
   file. Read CONTRACT.md before changing anything here.

   Globals available to every module (all live inside the one DC script scope):
     APP          'exec' | 'sales' | 'plan' | 'spec'
     RD           the real rdcore engine (same API the live apps use)
     MODS         module registry (modules add themselves: MODS.kr = {...})
     F            formatting helpers (below)
     K            small pure utilities (below)
     calmDay(iso) calmTs(iso)   day-number and timestamp helpers from the sample
   ========================================================================== */
const MODS = {};
/* Suite rule: only these roster roles (orgRole) may change the plan in Planning.
   Execution, Sales and Product spec stay open to everyone signed in, as today. */
const PLAN_EDITOR_ROLES = ['cto', 'ceo'];
/* today as the live apps compute it: the LOCAL calendar date's day number (todayDay) */
function liveToday() { const n = new Date(); return Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(2020, 0, 1)) / 86400000); }
/* inside an iframe (a Confluence embed): the browser keeps the Hub sign-in from the page */
function inEmbed() { try { return window.self !== window.top; } catch (e) { return true; } }
/* a clock for how long the page takes to draw (Component.drawMs) */
function clockNow() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
/* the engine memo's stamps (December 9, claude/performance-audit.md): each data object a page holds gets a number of its
   own, so two pages in one process (a test's) never share a stamp */
const DATA_IDS = new WeakMap();
let DATA_SEQ = 0;

/* ------------------------------------------------------------------ K: utils */
const K = {
  clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); },
  byOrder(a, b) { return (a.order == null ? 1e9 : a.order) - (b.order == null ? 1e9 : b.order); },
  uniq(arr) { const out = []; arr.forEach((x) => { if (out.indexOf(x) < 0) out.push(x); }); return out; },
  sum(arr) { return arr.reduce((a, b) => a + (Number(b) || 0), 0); },
  mean(arr) { const v = arr.filter((x) => x != null && isFinite(x)); return v.length ? K.sum(v) / v.length : null; },
  clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); },
  idx(arr, pred) { for (let i = 0; i < arr.length; i++) if (pred(arr[i], i)) return i; return -1; },
  move(arr, from, to) { const a = arr.slice(); const [x] = a.splice(from, 1); a.splice(to, 0, x); return a; },
  /* parse a typed number: accepts "1,234.5", " 12 ", "-3"; returns null when not a number */
  num(s) {
    if (s == null) return null;
    if (typeof s === 'number') return isFinite(s) ? s : null;
    const t = String(s).trim().replace(/,/g, '');
    if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
    const v = Number(t);
    return isFinite(v) ? v : null;
  },
  /* set a value at a dotted path inside a cloned object: setPath({a:{b:[1,2]}}, 'a.b.1', 5) */
  setPath(obj, path, value) {
    const parts = String(path).split('.');
    const root = Array.isArray(obj) ? obj.slice() : Object.assign({}, obj);
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      const nxt = cur[k];
      cur[k] = Array.isArray(nxt) ? nxt.slice() : Object.assign({}, nxt || {});
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = value;
    return root;
  },
  getPath(obj, path) { return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
};

/* ---------------------------------------------------------- F: formatting */
const F = (function () {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const EPOCH = Date.UTC(2020, 0, 1);
  const DAY = 86400000;
  const NUM_FMT = {};   // F.digits: its formatters, by how many digits
  let ROSTER = [];
  const F = {
    MON: MON,
    setRoster(users) { ROSTER = users || []; },
    /* ---- dates: day numbers since 2020-01-01 UTC ---- */
    dateOf(day) { return new Date(EPOCH + day * DAY); },
    iso(day) { if (day == null || !isFinite(day)) return ''; const d = F.dateOf(day); return d.toISOString().slice(0, 10); },
    fromIso(s) { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim())) return null; const t = Date.parse(String(s).trim() + 'T00:00:00Z'); return isFinite(t) ? Math.round((t - EPOCH) / DAY) : null; },
    day(day) { if (day == null || !isFinite(day)) return '—'; const d = F.dateOf(day); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); },
    dayY(day) { if (day == null || !isFinite(day)) return '—'; const d = F.dateOf(day); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); },
    /* "Oct 13" when in the same year as `ref` (a day number), otherwise "Oct 13, 2027" */
    dayAuto(day, ref) { if (day == null || !isFinite(day)) return '—'; const y = F.dateOf(day).getUTCFullYear(); return ref != null && F.dateOf(ref).getUTCFullYear() === y ? F.day(day) : F.dayY(day); },
    weekday(day) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][F.dateOf(day).getUTCDay()]; },
    /* relative to today (day numbers): "today", "tomorrow", "in 3 days", "yesterday", "5 days ago" */
    rel(day, today) {
      if (day == null) return '';
      const n = day - today;
      if (n === 0) return 'today';
      if (n === 1) return 'tomorrow';
      if (n === -1) return 'yesterday';
      return n > 0 ? 'in ' + n + ' days' : -n + ' days ago';
    },
    dayOfMs(ms) { return Math.floor((ms - EPOCH) / DAY); },
    msOfDay(day) { return EPOCH + day * DAY; },
    /* timestamps (ms) */
    time(ms) { const d = new Date(ms); let h = d.getUTCHours(); const m = d.getUTCMinutes(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap; },
    stamp(ms) { if (!ms) return '—'; return F.day(F.dayOfMs(ms)) + ', ' + F.time(ms); },
    ago(ms, now) {
      if (!ms) return '';
      const s = Math.max(0, Math.round((now - ms) / 1000));
      if (s < 60) return 'just now';
      const m = Math.round(s / 60);
      if (m < 60) return m + (m === 1 ? ' minute ago' : ' minutes ago');
      const h = Math.round(m / 60);
      if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
      const d = Math.round(h / 24);
      if (d === 1) return 'yesterday';
      if (d < 14) return d + ' days ago';
      return F.day(F.dayOfMs(ms));
    },
    /* quarters: '2026Q4' -> 'Q4 2026' */
    q(q) { const m = /^(\d{4})Q([1-4])$/.exec(q || ''); return m ? 'Q' + m[2] + ' ' + m[1] : (q || 'No quarter'); },
    /* how an objective ended: its color (stopped: what the page draws an abandoned one in), and a line with its day.
       RD.endWord(r) is the word alone */
    endTone(r, stopped) { return { achieved: 'ok', continued: 'info' }[r && r.status] || stopped || 'none'; },
    endLine(r, day) { return r.status === 'continued' ? 'Continued, closed ' + day : RD.endWord(r) + ' ' + day; },
    qOfDay(day) { const d = F.dateOf(day); return d.getUTCFullYear() + 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1); },
    qRange(q) { const m = /^(\d{4})Q([1-4])$/.exec(q || ''); if (!m) return null; const y = +m[1], i = +m[2] - 1; const s = Math.round((Date.UTC(y, i * 3, 1) - EPOCH) / DAY); const e = Math.round((Date.UTC(y, i * 3 + 3, 1) - EPOCH) / DAY) - 1; return { start: s, end: e }; },
    /* ---- numbers ---- */
    /* a number to at most `max` digits after its point and at least `min`: 1,250.5. The formatter for each is kept
       (December 27): toLocaleString makes a new one for every number, over a quarter of what a big view's code took */
    digits(x, max, min) { const k = max + '|' + (min || 0); return (NUM_FMT[k] || (NUM_FMT[k] = new Intl.NumberFormat('en-US', { maximumFractionDigits: max, minimumFractionDigits: min || 0 }))).format(x); },
    n(v, dp) {
      if (v == null || v === '' || !isFinite(v)) return '—';
      const x = Number(v);
      if (dp != null) return F.digits(x, dp, dp);
      const a = Math.abs(x);
      const d = a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : a >= 1 ? 3 : a >= 0.01 || a < 1e-7 ? 4 : 2 - Math.floor(Math.log10(a) + 1e-9);   // three figures of one under 0.01
      return F.digits(Number(x.toFixed(d)), d);
    },
    /* a statistic's number as it is shown: three decimals, or three figures when it is small (December 26): 0.0769, not 0.077 */
    stat(v) { const x = Number(v); return v == null || v === '' || !isFinite(x) ? v : Math.abs(x) < 0.1 ? Number(x.toPrecision(3)) : Math.round(x * 1000) / 1000; },
    /* value with unit: 1.84 'V' -> '1.84 V'; '%' and '°C' attach without a space */
    u(v, unit) { const s = F.n(v); if (s === '—') return s; if (!unit) return s; return /^(%|°)/.test(unit) ? s + unit : s + ' ' + unit; },
    /* a score as a whole number (December 16): never rounded up into a better band or to 100, so the number agrees with
       its band and with "met". 79.8 reads 79 (at risk), 64.6 reads 64 (off track), 99.7 reads 99 */
    score(s) {
      if (s == null || !isFinite(s)) return '—';
      const r = Math.round(s);
      return String(r > s && (r >= 100 || RD.band(r) !== RD.band(s)) ? r - 1 : r);
    },
    pct(x) { return x == null || !isFinite(x) ? '—' : Math.round(x) + '%'; },
    plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); },
    list(items) { const a = items.filter(Boolean); if (a.length < 2) return a.join(''); return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; },
    cap(s) { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; },
    /* ---- people (emails are the stored identity) ---- */
    person(email) { const e = String(email || '').toLowerCase(); return ROSTER.find((u) => String(u.email).toLowerCase() === e) || null; },
    /* the roster's name, else the email before the @ in words ("toru.hatsukade@…" -> "Toru Hatsukade") */
    name(email) {
      const u = F.person(email);
      if (u && u.name) return u.name;
      const local = String(email || '').split('@')[0];
      if (!LIVE) return local || '—';   // the sample's people are all on its roster
      const words = local.split(/[._-]+/).filter(Boolean);
      return words.length ? words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') : (local || '—');
    },
    first(email) { return F.name(email).split(' ')[0]; },
    initials(email) { const n = F.name(email); const p = n.split(/\s+/).filter(Boolean); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); },
    people(emails) { return F.list((emails || []).map(F.first)); },
    /* the roster's orgRole as a job title: cto -> CTO, ceo -> CEO, lead -> Lead, ic -> Engineer */
    roleLabel(orgRole) { const r = String(orgRole || '').toLowerCase(); return { cto: 'CTO', ceo: 'CEO', lead: 'Lead', ic: 'Engineer' }[r] || (r ? F.cap(r) : ''); },
    roleOf(email) { const u = F.person(email); return u && u.orgRole ? String(u.orgRole).toLowerCase() : ''; },
    /* ---- score bands (the engine's thresholds: 80+ on track, 65 to 79 at risk, below 65 off track) ---- */
    band(score) { if (score == null || !isFinite(score)) return 'none'; const b = RD.band(score); return b === 'on-track' ? 'ok' : b === 'at-risk' ? 'warn' : b === 'off-track' ? 'bad' : 'none'; },
    bandWord(tone) { return { ok: 'On track', warn: 'At risk', bad: 'Off track', none: 'No score yet' }[tone] || ''; },
    tone(t) { return 't-' + (t || 'none'); }
  };
  return F;
})();

/* --------------------------------------------------------------- tentative goals (December 4) */
/* Planning marks an initiative or a milestone tentative: a real target that rests on a decision outside the plan.
   rdcore.js says what is tentative (RD.commitOf: a milestone or an objective follows its initiative) and keeps it
   out of division, unit and company scores; this says it in words, the same way in every app. */
const TENT = {
  BASES: [['grant', 'Grant application'], ['capacity', 'Capacity plan'], ['customer', 'Customer demand'], ['budget', 'Budget approval'], ['other', 'Other']],
  word(b) { const x = TENT.BASES.find((r) => r[0] === b); return x ? x[1] : 'Other'; },
  /* "Grant application: DOE selection notice" */
  restsOn(rec) { return rec ? TENT.word(rec.basis) + (rec.decides ? ': ' + rec.decides : '') : ''; },
  /* "Decide by Jan 29, 2027", or "Decision 4 days overdue" once the day has passed */
  decision(rec, today) {
    if (!rec || rec.decideBy == null || !isFinite(rec.decideBy)) return { has: false, text: '', late: false };
    const n = rec.decideBy - today;
    if (n < 0) return { has: true, text: 'Decision ' + F.plural(-n, 'day') + ' overdue', late: true };
    return { has: true, text: 'Decide by ' + F.dayAuto(rec.decideBy, today), late: false };
  },
  of(P, kind, id) {
    try { return RD.commitOf(P, kind, id); } catch (e) { return { status: 'committed', rec: null, inherited: false, from: null }; }
  },
  /* an objective that Execution and Sales leave out: tentative or dropped in Planning, on its own or with its
     initiative (Planning and My Projects show it, tagged) */
  hidden(P, objId) { return (APP === 'exec' || APP === 'sales') && TENT.of(P, 'objective', objId).status !== 'committed'; }
};

/* --------------------------------------------------------------- initiative scores (December 15) */
/* An initiative with targets is scored by them once one has a reading, and its status is its pace through its own
   planned dates (the key result's rule); until then, or with none, by its objectives (rdcore.js,
   RD.initiativeScoreParts). Both scores are kept. Planning (the Gantt, its details and card, Structure, the lineage,
   the technical export) and My Projects show them; this works them out once per drawing and says them the same way. */
const ISCORE = {
  /* an initiative's parts, once per drawing: a page reads every initiative against one documents map in a drawing
     (Planning's ctx.em; My Projects' every division's documents). null if the engine can't say. */
  of(C, id, P, em, today) {
    const work = () => { try { return typeof RD.initiativeScoreParts === 'function' ? RD.initiativeScoreParts(id, P, em, today) : null; } catch (e) { return null; } };
    return C && typeof C.memo === 'function' ? C.memo('iscore:' + id, work) : work();
  },
  /* scored by its targets */
  byTargets(ip) { return !!ip && ip.lead === 'targets'; },
  tone(band) { return { 'on-track': 'ok', 'at-risk': 'warn', 'off-track': 'bad' }[band] || 'none'; },
  word(band) { return F.bandWord(ISCORE.tone(band)); },
  /* how it stands against its planned dates: "57% of the way through, 41 points ahead of pace" */
  pace(ip) {
    if (!ISCORE.byTargets(ip)) return '';
    if (ip.target >= 100) return ip.targets === 1 ? 'its target met' : 'its targets met';
    if (!ip.dated) return 'no planned dates, so by its score alone';
    if (ip.elapsed == null) return '';
    if (ip.past) return 'its planned end reached, not met';
    const g = Math.round(ip.gap);
    return Math.round(ip.elapsed) + '% of the way through, ' + (g < 0 ? F.plural(-g, 'point') + ' ahead of pace' : g === 0 ? 'on pace' : F.plural(g, 'point') + ' behind pace');
  },
  /* its targets when they don't lead: "No targets", "1 target, no reading yet" */
  unread(ip) { return !ip || !ip.targets ? 'No targets' : F.plural(ip.targets, 'target') + ', no reading yet'; },
  /* what colors it: "Its target, against its planned dates" */
  basis(ip) {
    if (!ip) return '';
    if (ISCORE.byTargets(ip)) return (ip.targets === 1 ? 'Its target' : 'Its ' + ip.targets + ' targets') + (ip.dated ? ', against its planned dates' : ': no planned dates, so by its score alone');
    if (ip.targets) return 'Its objectives, until ' + (ip.targets === 1 ? 'its target has' : 'a target has') + ' a reading';
    return 'Its objectives: no targets';
  }
};

/* The engine memo (December 9): on while a page draws, off otherwise. An engine without it (calm/engine's copy, if older)
   simply works everything out. */
function memoOn(stamp) { if (typeof RD !== 'undefined' && typeof RD.cacheOn === 'function') RD.cacheOn(stamp); }
function memoOff() { if (typeof RD !== 'undefined' && typeof RD.cacheOff === 'function') RD.cacheOff(); }

/* What of the state shows only around the page: the messages, the tips, a question, the loading card, and the words and
   marks of the top bar. A change of these alone, or of what is typed in an open panel, leaves the page itself (<main>)
   as it was drawn (December 27, claude/efficiency-audit.md E-3; test/dc.js compares every such drawing). Anything not
   named here draws all of it again, as before: something new in the page needs nothing, and only what never shows in it
   may be added */
const AROUND = { toasts: 1, tseq: 1, notices: 1, nseq: 1, help_tip: 1, help_q: 1, help_sec: 1, dlg: 1, save: 1, netTick: 1, netBusy: 1, cl: 1, cl_rise: 1, said: 1 };
function aroundOnly(was, p) {
  const ks = p && typeof p === 'object' ? Object.keys(p) : [];
  return ks.length > 0 && ks.every((k) => AROUND[k] === 1 || (k === 'sheets' && sameSheets(was.sheets, p.sheets)));
}
/* the same panels, on the same things: only their drafts and errors differ */
function sameSheets(a, b) { a = a || []; b = b || []; return a.length === b.length && a.every((s, i) => s.kind === b[i].kind && s.data === b[i].data); }

/* --------------------------------------------------------------- Component */
class Component extends DCLogic {
  constructor(props) {
    super(props);
    this._t0 = Date.now();
    this._timers = [];
    this.APP = APP;
    this._hub = this.hubSession();   // the real Hub sign-in, when this page shares the Hub's origin (deployed copies)
    /* a practice copy (help's patch 2, R-2) reads the Hub's role to pick who you practice as, but signs nobody in */
    this._practiceRole = PRACTICE && this._hub ? this._hub.orgRole : '';
    if (PRACTICE) this._hub = null;
    this.D = this.freshData();
    this.pullHook();
    const st = {
      rev: 0,                 // bumped after every data mutation
      menu: '',               // id of the one open menu or popover ('' = none)
      sheets: [],             // right-hand editor stack: [{ kind:'mod.name', data:{}, d:{draft}, err:'' }]
      dlg: null,              // confirm / ask dialog
      toasts: [], tseq: 0, nv: null,
      notices: [], nseq: 0,        // messages that stay until closed (C.notice)
      save: { state: 'saved', at: this.D.nowMs },
      sim: { offline: false, hub: true },
      ro: false,              // read-only preview
      roWho: false, signin: null,   // read-only because nobody is signed in here; the sign-in being typed (kit/who.js)
      theme: 'light',         // 'light' | 'dark' | 'system'; light until a choice is saved (decided October 14; 'Match system' follows the OS)
      q: '', searchOpen: false,
      settings: false,
      /* the loading card (December 17, kit/load.js): up from the first frame of a live page until its data is drawn;
         netBusy: a load or a check on a page that has data (the top-left logo builds); said: "Loaded X." for screen
         readers, where the first-load toast was */
      cl: LOAD.initial(LIVE), netBusy: {}, said: '', cl_rise: false
    };
    MOD_ORDER.forEach((n) => {
      const m = MODS[n];
      if (m && m.state) Object.assign(st, typeof m.state === 'function' ? m.state(this) : K.clone(m.state));
    });
    if (typeof APP_INIT === 'function') APP_INIT(this, st);
    /* who is viewing: the Hub's own sign-in when there is one; otherwise the simulated sign-in, shared by all
       four boards like the real Hub session (the canvas, a file opened locally, a Confluence embed) */
    const vp = this._hub ? { email: this._hub.email, signedIn: true } : LIVE ? { email: '', signedIn: false } : PRACTICE ? this.practiceViewer() : this.storedViewer();
    st.viewer = vp.email;
    st.sim = Object.assign({}, st.sim || {}, { hub: vp.signedIn });
    this.state = st;
    this.applyViewer(st.viewer);
    UNDO.hook(this);   // after the modules' own (their state(C), above): what a delete sets off is part of it (kit/undo.js)
  }

  freshData() {
    if (LIVE) return this.liveData();
    const S = calmSample();
    SEEDS.forEach((f) => f(S));
    if (this._hub) this.addHubPerson(S, this._hub);
    F.setRoster((S.roster && S.roster.users) || []);
    S.prefsByEmail = {};
    if (S.me && S.me.email) S.prefsByEmail[S.me.email] = S.prefs || { kbDone: {} };
    return S;
  }

  /* live builds start empty; NET fills the documents from the broker (kit/net.js) */
  liveData() {
    const t = liveToday();
    const S = {
      today: t, todayIso: F.iso(t), nowMs: Date.now(),
      me: { email: '', name: '', role: '' }, hubSignedIn: !!this._hub,
      roster: { users: [] }, portfolio: REPAIR.blank('portfolio'), docs: {}, spec: {},
      ganttView: { overrides: {} }, analysis: null, prefs: { kbDone: {} }, version: 1, prefsByEmail: {}
    };
    if (this._hub) this.addHubPerson(S, this._hub);
    F.setRoster(S.roster.users);
    return S;
  }
  /* live: after the broker's roster loads, the Hub person keeps the roster's name and role */
  liveRoster() {
    const D = this.D;
    if (!D.roster || !Array.isArray(D.roster.users)) D.roster = { users: [] };
    if (this._hub) this.addHubPerson(D, this._hub);
    F.setRoster(D.roster.users);
    if (this._hub) this.applyViewer(this._hub.email);
    this.setState({ viewer: this._hub ? this._hub.email : '', sim: Object.assign({}, this.state.sim, { hub: !!this._hub }), rev: (this.state.rev || 0) + 1 });
  }

  /* ------------------------------------------------ who is viewing (the Hub sign-in) */
  /* The Hub's sign-in (localStorage 'hub_session_v1'), read the way the live apps read it: RD.hubSessionEmail
     accepts it only if it parses, carries an email and has not expired. The role is the orgRole the Hub
     stored with it. Null when there is none: the canvas, a file opened locally, a Confluence embed where
     the Hub's storage is not visible. The expiry is real time, so this uses the clock, not the sample's today. */
  hubSession() {
    let raw = null;
    try { raw = WHO.raw(); } catch (e) { return null; }   // signed in here, in a browser that keeps nothing: held for this page (kit/who.js)
    if (!raw || typeof RD.hubSessionEmail !== 'function') return null;
    const email = RD.hubSessionEmail(raw, Date.now());
    if (!email) return null;
    let s = null;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    return { email: email, orgRole: s && typeof s.orgRole === 'string' ? s.orgRole.trim().toLowerCase() : '' };
  }
  /* the signed-in Hub person joins the sample roster (or updates their entry), with the role the Hub gave them */
  addHubPerson(S, hub) {
    if (!S.roster) S.roster = { users: [] };
    if (!Array.isArray(S.roster.users)) S.roster.users = [];
    const known = S.roster.users.find((u) => String(u.email).toLowerCase() === hub.email);
    if (known) {
      known.disabled = false;
      if (!LIVE || !known.orgRole) known.orgRole = hub.orgRole;   // live: the broker's roster is the authority on roles
      known.hub = true;
      return;
    }
    const local = hub.email.split('@')[0];
    const words = local.split(/[._-]+/).filter(Boolean);
    const name = words.length ? words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') : hub.email;
    S.roster.users.push({ email: hub.email, disabled: false, name: name, orgRole: hub.orgRole, leadDivisions: [], hub: true });
  }
  storedViewer() {
    const dflt = { email: (this.D.me && this.D.me.email) || '', signedIn: true };
    try {
      const raw = window.localStorage && window.localStorage.getItem('calm_viewer');
      if (!raw) return dflt;
      const v = JSON.parse(raw);
      const u = v && F.person(v.email);
      if (!u || u.disabled) return dflt;
      return { email: u.email, signedIn: v.signedIn !== false };
    } catch (e) { return dflt; }
  }
  /* a practice copy: the person picked with Practice as… (kept in the practice copies' own storage), else the sample
     person for your Hub role (R-2: the CTO and CEO as Corey, a lead as Toru, or Sam in Sales and Orders, an engineer
     and anyone signed out as Maya) */
  practiceViewer() {
    const kept = this.storedViewer();
    let raw = null;
    try { raw = window.localStorage && window.localStorage.getItem('calm_viewer'); } catch (e) { raw = null; }
    if (raw && kept.email && kept.signedIn) return kept;
    const email = typeof HELP !== 'undefined' && HELP.practiceAs ? HELP.practiceAs(this._practiceRole, APP) : 'maya@celadyne.com';
    return F.person(email) ? { email: email, signedIn: true } : kept;
  }
  /* make the data's "me" (sidebar, posted-by, prefs) the given roster person */
  applyViewer(email) {
    const u = F.person(email);
    if (!u) return;
    const D = this.D;
    D.me = { email: u.email, name: F.first(u.email), role: F.roleLabel(u.orgRole) };
    if (!D.prefsByEmail) D.prefsByEmail = {};
    if (!D.prefsByEmail[u.email]) D.prefsByEmail[u.email] = { kbDone: {} };
    D.prefs = D.prefsByEmail[u.email];
  }
  /* sign in as a roster person, or pass '' to sign out (the person is remembered for signing back in) */
  setViewer(email) {
    if (this._hub) return;   // the Hub decides who is signed in; sign in as someone else there
    const signedIn = !!email;
    const target = signedIn ? email : this.state.viewer;
    const u = F.person(target);
    if (signedIn && (!u || u.disabled)) return;
    try { window.localStorage && window.localStorage.setItem('calm_viewer', JSON.stringify({ email: target, signedIn: signedIn })); } catch (e) { /* storage blocked: this board only */ }
    this.applyViewer(target);
    UNDO.clear(this);   // what the one before deleted isn't this one's to take back
    this.setState({ viewer: target, sim: Object.assign({}, this.state.sim, { hub: signedIn }), rev: (this.state.rev || 0) + 1 });
    if (typeof APP_VIEWER_CHANGED === 'function') APP_VIEWER_CHANGED(this);
    this.toast(signedIn ? 'Signed in as ' + F.name(target) + (u && u.orgRole ? ' (' + F.roleLabel(u.orgRole) + ')' : '') + '.' : 'Signed out of the Hub.', 'info');
  }
  /* the signed-in person, or null when signed out */
  viewer() {
    if (!(this.state.sim && this.state.sim.hub)) return null;
    const u = F.person(this.state.viewer);
    return u && !u.disabled ? { email: u.email, name: u.name, orgRole: String(u.orgRole || '').toLowerCase(), role: F.roleLabel(u.orgRole) } : null;
  }
  hasRole(roles) { const v = this.viewer(); return !!v && roles.indexOf(v.orgRole) >= 0; }
  canEditPlan() { return this.hasRole(PLAN_EDITOR_ROLES); }
  /* "Corey Staller and Dana Whitcomb": the people who may change the plan */
  planEditorsText() {
    const names = ((this.D.roster && this.D.roster.users) || [])
      .filter((u) => u.email && !u.disabled && PLAN_EDITOR_ROLES.indexOf(String(u.orgRole || '').toLowerCase()) >= 0)
      .map((u) => u.name || u.email);
    return F.list(names);
  }
  /* the sidebar's person block */
  meVM() {
    const v = this.viewer();
    if (!v) return { name: 'Signed out', role: 'Not signed in to the Hub', initials: '–', signedIn: false };
    return { name: F.first(v.email), role: v.role || 'Signed in', initials: F.initials(v.email), signedIn: true };
  }
  /* the "Signed in as" picker every board's Settings shows (fixed to the Hub person when the Hub signed them in) */
  viewerVM() {
    const S = this.state;
    if (LIVE && !this._hub) {
      return {
        fixed: true, value: '', opts: [{ v: '', label: 'Not signed in to the Hub' }], pick: () => {},
        hint: WHO.out(this) ? 'Sign in with the button at the top of this page.' : inEmbed()
          ? 'Inside a Confluence page the browser hides your Hub sign-in. Open the full page to sign in and edit.'
          : 'Sign in to the Hub, then reload this page.'
      };
    }
    if (this._hub) {
      const v = this.viewer();
      return {
        fixed: true,
        value: this._hub.email,
        opts: [{ v: this._hub.email, label: v ? v.name + (v.role ? ', ' + v.role : '') : this._hub.email }],
        pick: () => {},
        hint: 'From your Hub sign-in (' + this._hub.email + '). To see someone else’s view, sign in as them in the Hub.'
      };
    }
    const signedIn = !!(S.sim && S.sim.hub);
    const opts = ((this.D.roster && this.D.roster.users) || []).filter((u) => u.email && !u.disabled)
      .map((u) => ({ v: u.email, label: u.name + (u.orgRole ? ', ' + F.roleLabel(u.orgRole) : '') }));
    opts.push({ v: '', label: 'Signed out' });
    return {
      fixed: false,
      value: signedIn ? S.viewer : '',
      opts: opts,
      pick: (e) => this.setViewer(e && e.target ? e.target.value : e),
      hint: signedIn
        ? 'The prototype stands in for the Hub sign-in. Every board uses the same person.'
        : 'Signed out, or inside a Confluence embed where the Hub sign-in is not visible.'
    };
  }

  /* HELP (kit/help.js, December 8): the help module starts on every page (a guide in progress carries on) */
  componentDidMount() { memoOff(); if (LIVE) { LOAD.boot(this); NET.boot(this); USAGE.start(this); } if (typeof HELP !== 'undefined') HELP.mount(this); UNDO.mount(this); }
  /* how long this page takes to draw a change, from renderVals to the update that follows (December 8): the fastest
     of the last nine, as a card's own drawing is one of the light ones. Help asks for a card that much before its
     delay ends, so the card is on the page when the delay is (mods/help). Never measured on the boards' harness. */
  componentDidUpdate() {
    memoOff();   // the drawing is done: event handlers work everything out, as before
    if (typeof HELP !== 'undefined' && HELP.fitDrawn && typeof document !== 'undefined') HELP.fitDrawn(document);   // an item card taller than guessed stays in the window
    if (!this._drawFrom) return;
    const ms = clockNow() - this._drawFrom;
    this._drawFrom = 0;
    const d = this._draws || (this._draws = []);
    if (ms >= 0 && ms < 1000) { d.push(ms); if (d.length > 9) d.shift(); }
  }
  /* the sidebar over the page, on a small screen. Opened, focus goes to its Close; closed by hand, back to Menu */
  setSide(on, went) { this.setState({ sideOn: !!on, menu: '' }); if (!went) this.focusOn(on ? '.side .side-x' : '[data-k="menu"]'); }
  focusOn(q) { setTimeout(() => { try { const el = document.querySelector(q); if (el && el.focus) el.focus({ preventScroll: true }); } catch (e) { /* nothing to focus */ } }, 30); }
  drawMs() { return this._draws && this._draws.length ? Math.min.apply(null, this._draws) : 0; }
  componentWillUnmount() { this._timers.forEach((t) => clearTimeout(t)); UNDO.stop(this); if (LIVE) { NET.stop(this); USAGE.stop(this); } }

  /* ---------------------------------------------------------------- time */
  now() { return this.D.nowMs + Math.max(0, Date.now() - this._t0); }
  today() { return this.D.today; }
  later(fn, ms) { const t = setTimeout(fn, ms); this._timers.push(t); return t; }

  /* --------------------------------------------------------------- state */
  setState(p, cb) { this._asked = (this._asked || 0) + 1; if (!aroundOnly(this.state, p)) this._page = (this._page || 0) + 1; super.setState(p, cb); }
  /* what the page itself rests on, for its <main data-keep>: every change of state but those around it, the data, the day,
     the minute, for words such as "4 minutes ago", and the broker's versions: once a save is in, the page asks who changed
     what last (mods/act) as it is drawn */
  pageKey() { return (this._page || 0) + '|' + this.dataStamp() + '|' + Math.floor(this.now() / 60000) + (LIVE ? '|' + NET.versions(this) : ''); }
  set(patch) { this.setState(patch); }
  bump() { this.setState({ rev: (this.state.rev || 0) + 1 }); }
  /* per-render cache: C.memo('kr.rows', () => expensive()) */
  memo(key, fn) { const m = this._memo || (this._memo = {}); if (!(key in m)) m[key] = fn(); return m[key]; }
  /* a memo that lasts while the data is unchanged (December 9): for what is worked out from the documents alone, never from
     the view's state (a KPI list for a division, say). The engine memo knows a score by the KPI list it was read
     against, so the same list on the next drawing finds it again. A new data stamp drops all of it. */
  keep(key, fn) {
    const st = this.dataStamp();
    if (this._keepStamp !== st) { this._keepStamp = st; this._keep = {}; }
    const m = this._keep;
    if (!(key in m)) m[key] = fn();
    return m[key];
  }
  /* another module's view model (computed once per render) */
  vmOf(name) { return this.memo('vm:' + name, () => this.computeVM(name)); }
  /* December 8 (mods/ssrc): the KPIs in Product spec that READ an objective KPI (a product KPI's or a model metric's
     `sources`), by the KPI they read: { [kpiId]: [{ k, where: 'product Tera stack' | 'model Tera 25-30-R5' }] }. A
     milestone target's sources are Planning's and are not listed here. Execution, Sales and My Projects name them on a
     KPI ("Read by Tera stack") and when deleting what they read. */
  srcReaders() {
    return this.memo('srcReaders', () => {
      const P = (this.D && this.D.portfolio) || {}, idx = {};
      const add = (k, where) => (k.sources || []).forEach((id) => { (idx[id] = idx[id] || []).push({ k: k, where: where }); });
      (P.kpis || []).forEach((k) => { if (k && k.hostType === 'product' && (k.sources || []).length) { const p = (P.products || []).find((x) => x.id === k.hostId); add(k, 'product ' + (p ? p.name : k.hostId)); } });
      Object.keys((this.D && this.D.spec) || {}).forEach((key) => (((this.D.spec[key] || {}).kpis) || []).forEach((k) => {
        if (k && k.hostType !== 'milestone' && (k.sources || []).length) { const m = (P.models || []).find((x) => x.id === k.objectiveId); add(k, 'model ' + (m ? m.name : k.objectiveId)); }
      }));
      return idx;
    });
  }
  /* "Product spec’s “Rated stack power” (product Tera stack)" for the readers of any of these KPIs, or '' */
  srcReadersText(ids) {
    const idx = this.srcReaders(), seen = new Set(), rs = [];
    (ids || []).forEach((id) => (idx[id] || []).forEach((r) => { if (!seen.has(r.k.id)) { seen.add(r.k.id); rs.push(r); } }));
    return rs.length ? { text: 'Product spec’s ' + F.list(rs.map((r) => '“' + (r.k.name || r.k.id) + '” (' + r.where + ')')), n: rs.length } : { text: '', n: 0 };
  }

  /* -------------------------------------------- data changes (simulated save) */
  /* read-only: the preview / link flag, or an app rule about who may edit (APP_LOCKED) */
  isRo() { return !!this.state.ro || this.isLocked() || !!this.isClosed(); }
  /* the objective this page (or the sheet on top) is about, when it has ended: it is read-only until reopened
     (December 21, D-3 and D-10). APP_CLOSED(C) -> its id, '' when there is none */
  isClosed() { return typeof APP_CLOSED === 'function' ? APP_CLOSED(this) || '' : ''; }
  /* why nothing can be changed here, in a sentence; '' when it can */
  roWhy() {
    if (this.state.roWho) return 'This page isn’t signed in to the Hub. Sign in to make changes.';
    if (this.state.ro) return 'Read-only view — editing is disabled.';
    if (this.isLocked()) return (typeof APP_LOCK_MESSAGE === 'function' && APP_LOCK_MESSAGE(this)) || 'You can view this, but not change it.';
    const id = this.isClosed();
    return id ? SAFE.endedText(this, id) : '';
  }
  isLocked() { return typeof APP_LOCKED === 'function' && !!APP_LOCKED(this); }
  guard() {
    if (this.state.roWho) { WHO.open(this, 'none'); return false; }   // view only until someone signs in: ask for it (kit/who.js)
    if (this.state.ro) { this.toast('Read-only view — editing is disabled.', 'info'); return false; }
    if (LIVE && !(this.net && this.net.loaded)) { this.toast('Nothing is loaded from the broker yet, so nothing can be changed.', 'info'); return false; }
    if (this.isRo()) { this.toast(this.roWhy(), 'info'); return false; }
    return true;
  }
  /* Pulled KPIs read other documents (RD.pulledResult): the engine asks the page for every document it has
     and today. pullSource() hands out one object per version of the data, so what the engine works out is
     kept until the next change (C.mutate and every document NET installs bump D.version). pullHook() makes
     this page the one the engine asks (a test may hold several pages of one board in one process). */
  pullHook() {
    if (typeof RD === 'undefined' || typeof RD.setPullSource !== 'function') return;
    if (!this._pullFn) this._pullFn = () => this.pullSource();
    RD.setPullSource(this._pullFn);
  }
  pullSource() {
    const D = this.D, s = this._pullSrc;
    if (s && s._D === D && s._v === D.version && s._docs === D.docs && s._p === D.portfolio && s._o === D.orders && s._s === D.spec && s.today === D.today) return s;
    const docs = {};
    Object.keys(D.docs || {}).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m && D.docs[k]) docs[m[1]] = D.docs[k]; });
    /* the Orders document too (November 9): key results can read customer orders (RD's "orders as a source") */
    /* the specification documents too (December 8): an objective's KPI can take its target from Product spec, and the
       objectives under another (layered OKRs) are scored over this source */
    this._pullSrc = { portfolio: D.portfolio || {}, docs: docs, spec: D.spec || {}, orders: D.orders || null, today: D.today, todayIso: D.todayIso || F.iso(D.today), _D: D, _v: D.version, _docs: D.docs, _p: D.portfolio, _o: D.orders, _s: D.spec };
    return this._pullSrc;
  }
  /* The map the engine works every score out over: the portfolio, these division documents (keyed by division) and
     every specification document loaded (SPEC-<div>, Product spec's). A key result's or a gate's KPI can link up to a
     model's or a product's specification KPI and inherit its target; without the specification documents the engine
     can't see that target, so it left the KPI out of the key result's, the gate's and the objective's scores (and out
     of auto-pass) while the KPI's own row showed a score (December 8). The Hub builds the same map. */
  /* The same map object while the documents are unchanged (December 9): the engine's memo keeps a drawing's lookups and
     scores on it, so the next drawing, after a menu, a keystroke or a tab that changed no data, works nothing out
     again. Reused when the portfolio and the spec documents are the same objects, the same documents sit under the same
     keys, and the stamp (D.version and today) hasn't moved; any change makes a new map. */
  engineMap(docs) {
    const stamp = this.dataStamp(), P = this.D.portfolio, spec = this.D.spec || {}, d = docs || {}, ks = Object.keys(d);
    if (this._emStamp !== stamp) { this._emStamp = stamp; this._ems = []; }
    for (let i = 0; i < this._ems.length; i++) {
      const e = this._ems[i];
      if (e.P !== P || e.spec !== spec || e.ks.length !== ks.length) continue;
      let same = true;
      for (let j = 0; j < ks.length && same; j++) same = Object.prototype.hasOwnProperty.call(e.docs, ks[j]) && e.docs[ks[j]] === d[ks[j]];
      if (same) return e.em;
    }
    const em = RD.withPortfolio(P, Object.assign({}, d, spec));
    this._ems.push({ P: P, spec: spec, ks: ks, docs: Object.assign({}, d), em: em });
    if (this._ems.length > 8) this._ems.shift();
    return em;
  }
  /* Execution's documents (EXEC-…, by id) and their KPIs, as Product spec reads them (December 4): read only, kept while
     the data is unchanged. Sales' documents are not among them: Product spec reads none. */
  execDocs() {
    return this.keep('kit.execDocs', () => {
      const D = this.D, out = {};
      Object.keys(D.docs || {}).forEach((id) => { if (/^EXEC-/.test(id) && D.docs[id]) out[id] = D.docs[id]; });
      return out;
    });
  }
  execKpis() { return this.keep('kit.execKpis', () => { const ex = this.execDocs(); return [].concat.apply([], Object.keys(ex).map((id) => ex[id].kpis || [])); }); }
  /* The map a model of division divId is scored over, in Planning and Product spec alike (December 16): the portfolio,
     that division's Product spec document and Execution's documents, as Product spec's model page reads them. A
     specification's target, unit and direction from a product KPI, and the readings that reach it from key results,
     gates and objective KPIs, all count. Planning used the Product spec documents alone, which saw none of them. */
  modelMap(divId) {
    return this.keep('kit.modelMap:' + (divId || ''), () => {
      const D = this.D, doc = (D.spec || {})['SPEC-' + divId] || { keyResults: [], stageGates: [], kpis: [], kpiUpdates: [] };
      return RD.withPortfolio(D.portfolio, Object.assign({ DOC: doc }, this.execDocs()));
    });
  }
  /* The engine memo's stamp: this data object, its version (every change bumps it: C.mutate, every document NET
     installs, a gate passed) and today. A new stamp drops everything the memo kept. */
  dataStamp() {
    const D = this.D;
    let id = DATA_IDS.get(D);
    if (!id) { id = ++DATA_SEQ; DATA_IDS.set(D, id); }
    return id + ':' + (D.version || 0) + ':' + D.today;
  }
  /* Run fn(D) to change the data. Returns false (and changes nothing) in read-only
     mode or when fn returns false. Pass { quiet:true } to skip the save indicator
     (view-only state that the real app also does not save). A delete, a removal and a drag pass UNDO.gone(…) or
     UNDO.moved(…): the message, and what its Undo says (kit/undo.js). */
  mutate(fn, opts) {
    opts = opts || {};
    this.pullHook();
    if (!opts.allowRo && !this.guard()) return false;
    const top = opts.quiet || opts.anyway ? null : this.sheet();
    if (top && top.gone) { this.sheetErr(top.gone); return false; }   // what the open editor was about went while it was open (rebaseSheets): there is nothing to save it to
    if (LIVE) NET.mark(this);   // the version just before this change: a step of its own, should the save have to merge
    else if (typeof seed_act !== 'undefined' && !this._actBook) seed_act.look(this);   // the sample's own broker (mods/act): what stood before the first change
    let r;
    try { r = fn(this.D); } catch (e) {
      console.error(e);
      this.toast('That change could not be applied (' + (e && e.message ? e.message : e) + ').', 'err');
      return false;
    }
    if (r === false) return false;
    this.D.version = (this.D.version || 0) + 1;
    this.backAt = opts.back ? this.D.version : 0;   // something put back from the history (mods/act): it is kept as that
    if (!opts.quiet && typeof HELP !== 'undefined') HELP.saw(this, 'save');   // a guide's saved rule: a change that saves
    if (opts.quiet) this.bump(); else this.markDirty(opts.msg);
    return true;
  }
  /* today's autosave: write 700 ms after the last change, but never later than 2.5 s after the first unsaved one */
  markDirty(msg) {
    if (LIVE) {
      this.setState({ rev: (this.state.rev || 0) + 1 });
      NET.changed(this);
      if (msg) this.toast(msg, 'ok');
      return;
    }
    const seq = (this._saveSeq = (this._saveSeq || 0) + 1);
    const patch = { rev: (this.state.rev || 0) + 1 };
    const now = this.now();
    if (this.state.sim && this.state.sim.offline) patch.save = { state: 'offline', at: now, pending: true };
    else {
      if (!this._dirtySince) this._dirtySince = now;
      const wait = Math.max(0, Math.min(700, 2500 - (now - this._dirtySince)));
      patch.save = { state: 'saving', at: now };
      this.later(() => {
        if (this.state.sim && this.state.sim.offline) return;
        const sv = this.state.save || {};
        if (seq === this._saveSeq || (sv.state === 'saving' && this.now() - this._dirtySince >= 2500)) {
          this._dirtySince = 0;
          if (typeof seed_act !== 'undefined') seed_act.look(this);
          this.setState({ save: { state: 'saved', at: this.now() } });
        }
      }, wait);
    }
    this.setState(patch);
    if (msg) this.toast(msg, 'ok');
  }
  /* the "Save" button: flush now */
  saveNow() {
    if (!this.guard()) return;
    if (LIVE) {
      NET.flush(this).then((ok) => {
        const sv = this.state.save || {};
        if (ok && sv.state === 'saved') this.toast('Saved.', 'ok');
        else if (sv.state === 'offline') this.toast('You are offline. Changes stay here and save when the connection returns.', 'info');
      });
      return;
    }
    if (this.state.sim.offline) { this.toast('You are offline. Changes stay here and save when the connection returns.', 'info'); return; }
    this._saveSeq = (this._saveSeq || 0) + 1;
    this._dirtySince = 0;
    this.setState({ save: { state: 'saved', at: this.now() } });
    this.toast('Saved.', 'ok');
  }
  resetData() {
    if (LIVE) { NET.reload(this); return; }
    const keep = { viewer: this.state.viewer, hub: !!(this.state.sim && this.state.sim.hub) };
    this.D = this.freshData();
    this.applyViewer(keep.viewer);
    UNDO.clear(this);
    this.setState({ rev: (this.state.rev || 0) + 1, sheets: [], dlg: null, menu: '', save: { state: 'saved', at: this.now() } });
    if (typeof APP_RESET === 'function') APP_RESET(this);
    this.setState({ viewer: keep.viewer, sim: Object.assign({}, this.state.sim, { hub: keep.hub }) });   // restoring data never changes who is signed in
    this.toast('Sample data restored.', 'ok');
  }

  /* -------------------------------------------------------------- toasts */
  toast(text, kind) {
    const id = (this.state.tseq || 0) + 1;
    const list = UNDO.fit((this.state.toasts || []).concat([{ id: id, text: String(text), kind: kind || 'ok' }]));   // one with Undo keeps its place
    this.setState({ toasts: list, tseq: id });
    this.later(() => this.setState({ toasts: (this.state.toasts || []).filter((t) => t.id !== id) }), kind === 'err' ? 9000 : 4200);
  }
  /* a message that stays until it's closed (December 21, D-6): what a merge replaced or couldn't save, a line each, with
     what the person can do about it. n: { title, tone, lines: [{ where, text, label?, fn? }], foot? }; fn() does it and
     may return what to say. A line acted on leaves; the message goes with its last line */
  notice(n) {
    const id = (this.state.nseq || 0) + 1;
    this.setState({ nseq: id, notices: (this.state.notices || []).concat([Object.assign({ id: id }, n)]).slice(-4) });
  }
  dropNotice(id) { this.setState({ notices: (this.state.notices || []).filter((x) => x.id !== id) }); }
  noticeAct(id, i) {
    const n = (this.state.notices || []).find((x) => x.id === id), l = n && n.lines[i];
    if (!l || !l.fn) return;
    const said = l.fn();
    if (said === false) return;   // refused: the line stays
    this.setState({ notices: (this.state.notices || []).map((x) => (x.id === id ? Object.assign({}, x, { lines: x.lines.filter((y) => y !== l && !(l.g && y.g === l.g)) }) : x)).filter((x) => x.lines.length) });
    if (said) this.toast(said, 'ok');
  }
  dropToast(id) { UNDO.put(this, (this.state.toasts || []).filter((t) => t.id !== id)); }
  /* a first load's "Loaded X." (December 17): the loading card says the page is ready, so no toast pops over it; the
     words go to the toasts' live region for screen readers, once the card starts to leave (LOAD.hold) */
  announce(text) {
    if (LOAD.hold(this, text)) return;
    this.say(text);
  }
  say(text) {
    const id = (this._saidSeq || 0) + 1;
    this._saidSeq = id;
    this.setState({ said: String(text || '') });
    this.later(() => { if (this._saidSeq === id) this.setState({ said: '' }); }, 4200);
  }
  /* copy text to the clipboard and say so only once it worked: the browser can refuse (no permission, an
     embed without clipboard access), and a refusal arrives later, as a rejected promise */
  copyText(text, okMsg, failMsg) {
    const fail = () => this.toast(failMsg || 'Copy didn’t work here. Select the text and copy it instead.', 'err');
    let p = null;
    try {
      const cb = window.navigator && window.navigator.clipboard;
      p = cb && typeof cb.writeText === 'function' ? cb.writeText(String(text)) : null;
    } catch (e) { p = null; }
    if (p && typeof p.then === 'function') p.then(() => this.toast(okMsg || 'Copied.', 'ok'), fail);
    else fail();
  }
  /* files the page hands over (December 11, the Gantt's Export image): a download, an image on the clipboard, a page
     in a new tab. Each answers whether the browser took it; none touches the page's own UI. */
  downloadBlob(blob, name) {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');   // never shown: only clicked
      a.href = url; a.download = String(name || 'download'); a.rel = 'noopener';
      a.click();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* already gone */ } }, 60000);
      return true;
    } catch (e) { return false; }
  }
  /* an image on the clipboard, given the promise of its PNG (passed at once, inside the click, as Safari requires) */
  copyImage(pngPromise, okMsg, failMsg) {
    const fail = () => this.toast(failMsg || 'Copying the image didn’t work here.', 'err');
    let p = null;
    try {
      const cb = window.navigator && window.navigator.clipboard;
      if (cb && typeof cb.write === 'function' && typeof ClipboardItem !== 'undefined') p = cb.write([new ClipboardItem({ 'image/png': pngPromise })]);
    } catch (e) { p = null; }
    if (p && typeof p.then === 'function') p.then(() => this.toast(okMsg || 'Copied.', 'ok'), fail);
    else { if (pngPromise && typeof pngPromise.catch === 'function') pngPromise.catch(() => {}); fail(); }
  }
  /* a page of our own in a new tab (a print or a PDF): false when the browser refused the tab */
  printHtml(html) {
    let w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    if (!w || !w.document) return false;
    try { w.document.open(); w.document.write(String(html)); w.document.close(); return true; } catch (e) { return false; }
  }

  /* --------------------------------------------------------------- menus */
  isMenu(id) { return this.state.menu === id; }
  toggleMenu(id) { this.setState({ menu: this.state.menu === id ? '' : id }); }
  openMenu(id) { this.setState({ menu: id }); }
  closeMenus() { this.setState({ menu: '' }); }

  /* -------------------------------------------------------------- sheets */
  sheet() { const s = this.state.sheets || []; return s.length ? s[s.length - 1] : null; }
  sheetOf(prefix) { const s = this.sheet(); return s && s.kind.indexOf(prefix + '.') === 0 ? s : null; }
  /* HELP.saw: guides tick on what happens (a sheet opened, with the item it is for; a change saved) */
  /* again (December 21, F-2): how to open this editor afresh, for one that edits something the documents hold. It gets a
     stand-in for C, whose openSheet hands back the draft the editor would open with now: again: (X, at) => openTile(X, …),
     where at(objId) is the context now for an objective */
  openSheet(kind, data, draft, again) { USAGE.sheet(kind); if (typeof HELP !== 'undefined') HELP.saw(this, 'sheet', kind, data); this.setState({ sheets: [this.newSheet(kind, data, draft, again)], menu: '' }); }
  pushSheet(kind, data, draft, again) { USAGE.sheet(kind); if (typeof HELP !== 'undefined') HELP.saw(this, 'sheet', kind, data); this.setState({ sheets: (this.state.sheets || []).concat([this.newSheet(kind, data, draft, again)]), menu: '' }); }
  newSheet(kind, data, draft, again) { const x = { kind: kind, data: data || {}, d: draft || {}, d0: JSON.stringify(draft || {}), err: '' }; if (again) { x.again = again; x.data0 = JSON.stringify(x.data); x.ended = SAFE.endedNow(this); } return x; }
  /* The documents changed under the open editors (another person's save came in, or a merge): each takes in what changed
     and nobody touched here, so saving it can't put old values back; a field the person did change keeps theirs. What
     changed is kept on the sheet (marks) and shown in it (chgVM). An editor whose record is gone says so */
  rebaseSheets() {
    const list = this.state.sheets || [];
    if (!list.some((s) => s.again)) return;
    const memo = this._memo;
    this._memo = {};   // the last drawing's answers are about the data as it was
    try { this.rebaseSheetsNow(list); } finally { this._memo = memo; }
  }
  rebaseSheetsNow(list) {
    const ctx = typeof APP_CTX === 'function' ? APP_CTX(this) : this.ctx;
    /* the context for an objective: this page's, or in My Projects that objective's own */
    let asked = '';
    const at = (objId) => { asked = objId || asked; return (objId && typeof APP_CTX_FOR === 'function' && APP_CTX_FOR(this, ctx, objId)) || ctx; };
    let any = false;
    const next = list.map((s) => {
      if (!s.again) return s;
      let now = null, why = '', other = false;
      asked = '';
      const X = Object.create(this, { ctx: { value: ctx, writable: true } });
      X.openSheet = X.pushSheet = (kind, data, draft) => { if (kind === s.kind) now = { data: data || {}, d: draft || {} }; else other = true; };
      X.guard = () => true; X.setState = X.setDraft = X.closeSheet = X.closeMenus = () => {}; X.sheet = () => s;
      X.toast = X.sheetErr = (t) => { why = String(t || ''); };
      try { s.again(X, at); } catch (e) { try { console.error('[calm] reopening ' + s.kind + ' failed', e); } catch (x) { /* no console */ } return s; }
      /* an editor that opens blank when it can't find its record would add a new one: what it was about is gone */
      if (now && Object.keys(s.data || {}).some((k) => /(^i|I)d$/.test(k) && s.data[k] && !now.data[k])) now = null;
      if (now && asked && !(s.ended && s.ended[asked]) && SAFE.endOf(this, asked)) { now = null; other = false; why = SAFE.endedText(this, asked); }   // its objective was ended meanwhile: all of it is read-only (D-10)
      if (!now) {
        /* it wouldn't open now: its record is gone or became another kind of thing, or something else stops it (a plan locked meanwhile), which it says */
        const err = other ? 'Someone else changed what this is while it was open, so it can’t be saved here. Close it and open it again.' : !why || /no longer exists/.test(why) ? 'Someone else deleted this while it was open, so it can’t be saved.' : why;
        if (s.gone === err) return s;
        any = true;
        return Object.assign({}, s, { gone: err, err: err });
      }
      const r = MERGE.draft(JSON.parse(s.d0), JSON.parse(JSON.stringify(s.d || {})), JSON.parse(JSON.stringify(now.d)), s.marks);
      /* what it is about, where that moved (a step's place in its order); what the person opened or filtered in it stays */
      const was = JSON.parse(s.data0 || '{}'), data = {};
      Object.keys(now.data).forEach((k) => { if (JSON.stringify(now.data[k]) !== JSON.stringify(was[k])) data[k] = now.data[k]; });
      if (!r.changed && !s.gone && !Object.keys(data).length) return s;
      any = true;
      return Object.assign({}, s, { data: Object.assign({}, s.data, data), data0: JSON.stringify(now.data), d: r.draft, d0: JSON.stringify(now.d), marks: r.marks, gone: '', err: s.gone ? '' : s.err });
    });
    if (any) this.setState({ sheets: next });
  }
  /* the same after this person's own doing, such as something put back from the history or by Undo: the open editors take it in,
     and don't say that someone else changed it */
  followSheets() {
    const had = (this.state.sheets || []).map((s) => Object.keys(s.marks || {}));
    this.rebaseSheets();
    this.setState({ sheets: (this.state.sheets || []).map((s, i) => { const mk = {}; Object.keys(s.marks || {}).forEach((k) => { if (s.marks[k].mine || had[i].indexOf(k) >= 0) mk[k] = s.marks[k]; }); return s.marks ? Object.assign({}, s, { marks: mk }) : s; }) });
  }
  /* what changed under the top editor, by its draft's field: { field: { on, mine, cls, text, use } }, and `list` for the
     block at its top (kit/part-changed.html). words: { field: [label, value => text, mark => the whole line] } of the editor; without them the
     field's own name and a plain value. drawn: the fields the editor marks in place */
  chgVM(words, drawn) {
    const s = this.sheet(), mk = (s && s.marks) || {}, out = { list: [], any: false };
    (drawn || []).forEach((k) => { out[k] = null; });
    if (s && s.gone) return out;   // it can't be saved any more, which its foot says: nothing to choose
    Object.keys(mk).forEach((k) => {
      const m = mk[k], w = (words && words[k]) || null;
      if ((words && words[k] === null) || (m.mine && MERGE.same(s.d[k], m.theirs))) return;   // not a field people see, or the same value after all
      const say = (v) => { try { const t = w && w[1] ? w[1](v, this, s) : typeof v === 'string' && v.trim() !== '' && isFinite(v) ? v : SAFE.valueText(this, k, v, null, null); return t === '' ? 'blank' : t == null ? '' : t; } catch (e) { return ''; } };
      const label = F.cap((w && w[0]) || SAFE.LABEL[k] || k.replace(/([A-Z])/g, ' $1').toLowerCase());
      const a = say(m.was), b = say(m.theirs), own = w && w[2] ? w[2](m, this, s) : null;
      if (own === '') return;
      const text = own || (m.mine ? 'Someone else changed this while you were editing' + (b ? ': ' + b : '') + '. Saving replaces it.'
        : m.part ? 'Someone else changed part of this while it was open. Your changes are still in it.'
          : 'Changed by someone else while this was open.' + (a ? ' It was ' + a + '.' : ''));
      const x = { k: 'chg-' + k, on: true, mine: !!m.mine, cls: m.mine ? 'chg w' : 'chg', label: label, text: text,
        use: () => { const top = this.sheet(); if (!top) return; const mm = Object.assign({}, top.marks); delete mm[k]; const l = this.state.sheets.slice(); l[l.length - 1] = Object.assign({}, top, { d: Object.assign({}, top.d, { [k]: JSON.parse(JSON.stringify(m.theirs === undefined ? null : m.theirs)) }), marks: mm }); this.setState({ sheets: l }); },
        useLabel: b && b.length <= 12 && b.charAt(0) !== '“' ? 'Use ' + b : 'Use theirs' };
      out[k] = x;
      if (!(drawn || []).some((d) => d === k)) out.list.push(x);
    });
    out.any = out.list.length > 0;
    return out;
  }
  /* has this sheet's draft changed since it opened? (a module may move the baseline with setSheetData({ d0: JSON.stringify(d) }) after a save) */
  sheetDirty(s) {
    if (!s) return false;
    const base = s.data && typeof s.data.d0 === 'string' ? s.data.d0 : s.d0;
    return typeof base === 'string' && JSON.stringify(s.d || {}) !== base;
  }
  /* close the top sheet, asking first when it has unsaved edits (Escape, back) */
  dismissSheet(e) {
    if (e && e.preventDefault) e.preventDefault();
    const top = this.sheet();
    if (!top) return;
    if (this.sheetDirty(top)) { this.confirm({ title: 'Discard your changes?', body: 'Your edits in this panel are not saved yet.', ok: 'Discard changes', danger: true, onOk: () => this.closeSheet() }); return; }
    this.closeSheet();
  }
  /* close every sheet, asking first when any has unsaved edits (clicking the dimmed page) */
  dismissAll() {
    if ((this.state.sheets || []).some((s) => this.sheetDirty(s))) { this.confirm({ title: 'Discard your changes?', body: 'Your edits in this panel are not saved yet.', ok: 'Discard changes', danger: true, onOk: () => this.closeAllSheets() }); return; }
    this.closeAllSheets();
  }
  closeSheet() { this.setState({ sheets: (this.state.sheets || []).slice(0, -1), menu: '' }); }
  closeAllSheets() { this.setState({ sheets: [], menu: '' }); }
  draft() { const s = this.sheet(); return s ? s.d : {}; }
  /* merge fields into the top sheet's draft */
  setDraft(patch) {
    const s = (this.state.sheets || []).slice();
    if (!s.length) return;
    const top = s[s.length - 1];
    s[s.length - 1] = Object.assign({}, top, { d: Object.assign({}, top.d, patch), err: '' });
    this.setState({ sheets: s });
  }
  /* set one nested field: setDraftPath('steps.2.name', 'Soak test') */
  setDraftPath(path, value) {
    const s = (this.state.sheets || []).slice();
    if (!s.length) return;
    const top = s[s.length - 1];
    s[s.length - 1] = Object.assign({}, top, { d: K.setPath(top.d || {}, path, value), err: '' });
    this.setState({ sheets: s });
  }
  /* a part of the draft read only once the person gets to it: where they start from, not a change of theirs */
  draftMore(path, value) {
    const s = (this.state.sheets || []).slice();
    if (!s.length) return;
    const top = s[s.length - 1];
    s[s.length - 1] = Object.assign({}, top, { d: K.setPath(top.d || {}, path, value), d0: JSON.stringify(K.setPath(JSON.parse(top.d0 || '{}'), path, K.clone(value))) });
    this.setState({ sheets: s });
  }
  /* replace the top sheet's data payload (rarely needed) */
  setSheetData(patch) {
    const s = (this.state.sheets || []).slice();
    if (!s.length) return;
    const top = s[s.length - 1];
    s[s.length - 1] = Object.assign({}, top, { data: Object.assign({}, top.data, patch) });
    this.setState({ sheets: s });
  }
  sheetErr(msg) {
    const s = (this.state.sheets || []).slice();
    if (!s.length) return;
    s[s.length - 1] = Object.assign({}, s[s.length - 1], { err: msg || '' });
    this.setState({ sheets: s });
  }
  /* onChange handler factories for draft fields */
  bindDraft(field) { return (e) => this.setDraft({ [field]: e && e.target ? e.target.value : e }); }
  bindDraftCheck(field) { return (e) => this.setDraft({ [field]: !!(e && e.target && e.target.checked) }); }
  bindDraftPath(path) { return (e) => this.setDraftPath(path, e && e.target ? e.target.value : e); }

  /* ------------------------------------------------- confirm / ask dialogs */
  /* C.confirm({ title, body, ok:'Delete', danger:true, onOk(){...} }) */
  confirm(o) { this._dlgOk = o.onOk || null; this._question({ kind: 'confirm', title: o.title || 'Are you sure?', body: o.body || '', ok: o.ok || 'Confirm', cancel: o.cancel || 'Cancel', danger: !!o.danger }); }
  /* C.ask({ title, label, value, placeholder, ok:'Create', onOk(value){ return 'error text' or nothing } }) */
  ask(o) { this._dlgOk = o.onOk || null; this._question({ kind: 'ask', title: o.title || '', body: o.body || '', label: o.label || '', value: o.value || '', placeholder: o.placeholder || '', ok: o.ok || 'Save', cancel: o.cancel || 'Cancel', danger: false, err: '' }); }
  /* an open menu closes first; with none, only the question is drawn, not the page behind it (AROUND) */
  _question(d) { this.setState(this.state.menu ? { dlg: d, menu: '' } : { dlg: d }); }
  dlgOk() {
    const d = this.state.dlg;
    if (!d) return;
    const fn = this._dlgOk;
    if (d.kind === 'ask') {
      const r = fn ? fn(d.value) : null;
      if (typeof r === 'string' && r) { this.setState({ dlg: Object.assign({}, d, { err: r }) }); return; }
    }
    this._dlgOk = null;
    this.setState({ dlg: null });
    if (d.kind !== 'ask' && fn) fn();
  }
  dlgCancel() { this._dlgOk = null; this.setState({ dlg: null }); }

  /* ------------------------------------------------------- app hand-off */
  handoff(payload) { try { window.sessionStorage.setItem('celadyne-calm-open', JSON.stringify(payload)); } catch (e) { /* storage blocked */ } }
  takeHandoff(app) {
    try {
      const raw = window.sessionStorage.getItem('celadyne-calm-open');
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (!p || p.app !== app) return null;
      window.sessionStorage.removeItem('celadyne-calm-open');
      return p;
    } catch (e) { return null; }
  }

  /* --------------------------------------------------------------- theme */
  themeNow() {
    const t = this.state.theme;
    if (t === 'dark' || t === 'light') return t;
    try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }

  /* ------------------------------------------------------- view models */
  computeVM(name) {
    const m = MODS[name];
    if (!m || !m.vm) return {};
    try { return m.vm(this, this.ctx) || {}; } catch (e) {
      console.error('[calm] ' + name + ' view failed', e);
      (this._vmErrors || (this._vmErrors = [])).push(name + ': ' + (e && e.message ? e.message : e));
      return { __err: String(e && e.message ? e.message : e) };
    }
  }
  lazy(name) {
    const C = this;
    return new Proxy({}, {
      get(_, k) {
        if (typeof k === 'symbol' || k === 'toJSON' || k === '$$typeof' || k === 'then') return undefined;
        return C.vmOf(name)[k];
      }
    });
  }
  uiVM() {
    const S = this.state;
    const busy = S.netBusy || {};
    const top = this.sheet();
    const sv = S.save || {};
    const saveText = sv.state === 'saving' ? 'Saving…' : sv.state === 'offline' ? 'Offline, changes kept here' : sv.state === 'error' ? (sv.why || 'Not saved') : 'Saved ' + F.ago(sv.at, this.now());
    const d = S.dlg;
    return {
      page: this.pageKey(),
      anyMenu: !!S.menu,
      closeMenus: () => this.closeMenus(),
      sheetOpen: !!top,
      sheetKind: top ? top.kind : '',
      sheetDepth: (S.sheets || []).length,
      sheetBack: (S.sheets || []).length > 1,
      sheetErr: top ? top.err || '' : '',
      hasSheetErr: !!(top && top.err),
      sheetCls: 'sheet' + (top && ((MODS[top.kind.split('.')[0]] || {}).wide || []).indexOf(top.kind) >= 0 ? ' wide' : '') + (top && ((MODS[top.kind.split('.')[0]] || {}).dialog || []).indexOf(top.kind) >= 0 ? ' dlgsheet' : ''),
      chg: this.chgVM(top ? SAFE.words(top.kind) : null, top ? SAFE.drawn(top.kind) : null),   // what someone else changed under the open editor
      closeSheet: () => this.closeSheet(),
      closeAllSheets: () => this.closeAllSheets(),
      dismissSheet: (e) => this.dismissSheet(e),
      dismissAll: () => this.dismissAll(),
      sheetKey: (e) => { if (!e || e.key !== 'Escape') return; if (e.defaultPrevented || (typeof e.isDefaultPrevented === 'function' && e.isDefaultPrevented())) return; this.dismissSheet(e); },
      notices: (S.notices || []).map((n) => ({
        k: 'notice-' + n.id, title: n.title, st: 'st ' + F.tone(n.tone || 'warn'), foot: n.foot || '', hasFoot: !!n.foot, drop: () => this.dropNotice(n.id),
        lines: n.lines.map((l, i) => ({ k: 'nl-' + i, where: l.where, text: l.text, hasAct: !!l.label, label: l.label || '', act: () => this.noticeAct(n.id, i) }))
      })),
      out: LIVE ? WHO.outVM(this) : null, sign: LIVE ? WHO.signVM(this) : null,   // nobody signed in here, and signing in where you are (kit/who.js)
      nv: VER.vm(this), hasVer: !!VER.own(), ver: VER.line(this),   // a newer version of the page (kit/version.js)
      undos: UNDO.vm(this),   // the messages with Undo, under the others (kit/part-toasts.html)
      toasts: (S.toasts || []).filter((t) => !t.undo).map((t) => ({ text: t.text, cls: 'toast ' + (t.kind === 'err' ? 'err' : t.kind === 'info' ? 'info' : ''), drop: () => this.dropToast(t.id) })),
      saving: sv.state === 'saving',
      saveText: saveText,
      saveTone: sv.state === 'error' ? 't-bad' : sv.state === 'offline' ? 't-warn' : sv.state === 'saving' ? 't-info' : 't-ok',
      saveNow: () => this.saveNow(),
      dlg: d ? {
        title: d.title, body: d.body, hasBody: !!d.body, ok: d.ok, cancel: d.cancel,
        okCls: d.danger ? 'btn danger solid' : 'btn pri',
        isAsk: d.kind === 'ask', label: d.label, value: d.value, placeholder: d.placeholder, err: d.err || '', hasErr: !!d.err,
        onValue: (e) => this.setState({ dlg: Object.assign({}, this.state.dlg, { value: e.target.value, err: '' }) }),
        onKey: (e) => { if (e.key === 'Enter') { e.preventDefault(); this.dlgOk(); } else if (e.key === 'Escape') this.dlgCancel(); },
        okFn: () => this.dlgOk(), cancelFn: () => this.dlgCancel()
      } : null,
      hasDlg: !!d,
      errors: (this._vmErrors || []).slice(),
      hasErrors: !!(this._vmErrors && this._vmErrors.length),
      /* loading (December 17, kit/load.js): the card; the logo at the top left, which builds while a load or a
         check runs on a page that has data (W-3 B); "Updating …" in the top bar while a load someone asked for runs */
      load: LOAD.vm(this),
      said: S.said || '',
      rootCls: 'cw' + (S.cl_rise ? ' cl-rise' : '') + (S.sideOn ? ' side-on' : '') + (S.findOn ? ' find-on' : ''),
      /* small screens (December 22, S-1 A): at 900 px or less Menu slides the app's own sidebar over the page, and on a
         phone Search opens its row under the bar. Which of these show is kit.css's to say; here is only what is open.
         Picking an objective, a page or an app closes the menu; its division and filters don't */
      side: {
        on: !!S.sideOn, exp: S.sideOn ? 'true' : 'false',
        toggle: () => this.setSide(!this.state.sideOn), close: () => this.setSide(false),
        click: (e) => { const t = this.state.sideOn && e && e.target && e.target.closest ? e.target.closest('a.nav,button.nav,button.obj,[data-side-close]') : null; if (t) this.setSide(false, true); },
        key: (e) => { if (e && e.key === 'Escape' && this.state.sideOn && !this.state.menu) this.setSide(false); }
      },
      find: { exp: S.findOn ? 'true' : 'false', toggle: () => { const on = !this.state.findOn; this.setState({ findOn: on }); if (on) this.focusOn('header.top .search input'); },
        click: (e) => { if (this.state.findOn && e && e.target && e.target.closest && e.target.closest('.mi')) this.setState({ findOn: false }); } },
      logoCls: 'brand-mark logo' + (busy.load || busy.check ? ' is-building' : ''),
      updating: LOAD.updating(),
      isUpdating: !!(busy.load && busy.asked),
      notUpdating: !(busy.load && busy.asked),
      offlineNext: LIVE && this.net && this.net.offline ? NET.offlineNext(this) : ''
    };
  }

  renderVals() {
    this._drawFrom = clockNow();
    if (LIVE) { const t = liveToday(); if (t !== this.D.today) { this.D.today = t; this.D.todayIso = F.iso(t); } }
    this.pullHook();
    memoOn(this.dataStamp());   // the engine memo, while the page draws (off again in componentDidUpdate)
    this._memo = {};
    this._vmErrors = [];
    const ctx = APP_CTX(this);
    this.ctx = ctx;
    USAGE.tab(this);   // counts a tab when it changes (kit/usage.js: nothing unless a live page started it)
    const vals = { ro: this.isRo(), theme: this.themeNow() };
    MOD_ORDER.forEach((n) => { vals[n] = this.lazy(n); });
    vals.sh = APP_SHELL(this, ctx);
    vals.ui = this.uiVM();
    return vals;
  }
}

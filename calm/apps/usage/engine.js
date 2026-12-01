/* ============================================================================
   The Usage page's figures (APP = 'usage'), November 30, 2026. Pure functions over the broker's rows
   (GET /usage/days: { cols, rows }, broker/usage_store.py) and the documents; no state, no DOM. Tested
   headless in test/usage_engine.js before any screen used them.

   Days are local 'YYYY-MM-DD' strings, as the pages count them (kit/usage.js). Definitions (the plan board):
     active day    at least one active minute that day, in any app
     active        one active day or more in the window
     regular       two or more active days in at least three of the last four weeks (7-day blocks to yesterday)
     gone quiet    no active day for 14 days (or none in what was loaded)
     time          active minutes only; a page left open counts nothing
     adoption      people active in an app in the window, of the people counted
   Windows end yesterday: today is still being counted. Weeks are Monday to Sunday, the last complete ones.
   A person is counted only when they are on the roster, and the viewer only when Include me is on; rows
   with no one ('' : a page that couldn't see the Hub's sign-in) count toward no one, and are reported apart.
   ========================================================================== */
const USG = (function () {
  const DAYMS = 86400000;
  const EPOCH = 18262;   // 2020-01-01 as days since 1970-01-01: the documents' day numbers count from it
  /* the six apps, and the Analysis Portal (December 1): its own page (the portal repo's app/templates/index.html)
     counts as 'portal' through its server, its tabs and actions named below */
  const APPS = ['exec', 'mine', 'sales', 'orders', 'plan', 'spec', 'portal'];
  const APP_NAME = { exec: 'Execution', mine: 'My Projects', sales: 'Sales', orders: 'Orders', plan: 'Planning', spec: 'Product Designer', portal: 'Analysis Portal' };
  /* the modules each app is built with (apps/<app>/app.json; test/usage_engine.js checks they agree). The portal
     is no calm app: its own repo, no modules */
  const APP_MODS = {
    exec: ['kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'step', 'etb', 'initm', 'review'],
    sales: ['kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'initm', 'review'],
    plan: ['pov', 'pst', 'ped', 'pgt', 'pms'],
    spec: ['sspec', 'scomp', 'ssub'],
    mine: ['kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'step', 'etb', 'review'],
    orders: ['gates', 'ord'],
    portal: []
  };
  /* tab code names (APP_USAGE_TAB in each shell) */
  const TABS = {
    exec: [['overview', 'Overview'], ['krs', 'Key results'], ['gates', 'Stage-gates'], ['kanban', 'Kanban'], ['orders', 'Orders'], ['risks', 'Risks'], ['exp', 'Experiments']],
    sales: [['overview', 'Overview'], ['krs', 'Key results'], ['gates', 'Stage-gates'], ['kanban', 'Kanban'], ['orders', 'Orders'], ['risks', 'Risks']],
    plan: [['overview', 'Overview'], ['structure', 'Structure'], ['gantt', 'Gantt'], ['milestones', 'Milestones']],
    mine: [['mine', 'My Projects'], ['owned', 'Owned Projects'], ['team', 'Team Projects']],
    orders: [['overview', 'Overview'], ['table', 'Ordered and shipped'], ['ship', 'Ship Out Samples'], ['membrane', 'Membrane'], ['ccm', 'CCM'],
      ['uccm', 'Unitized CCM'], ['mea', 'MEA'], ['stack', 'Stack'], ['system', 'System'], ['settings', 'Settings']],
    spec: [['models', 'Products and models']],
    portal: [['analysis', 'Analysis'], ['view', 'Recall'], ['compare', 'Comparisons'], ['trends', 'Trends']]
  };
  /* every sheet the apps open, by its kind (test/usage_engine.js checks the code opens no other): the ones "Not used
     in twelve weeks" looks for. A kind not here still counts, under its code name. The module (the part before the
     dot) says which apps can open it; the shells' own sheets go to the apps whose shell opens them (SHELL_KINDS). */
  const SHEETS = {
    'kr.edit': 'Add or edit a key result', 'kr.sub': 'Sub-key result', 'pull.build': 'Pulled KPI',
    'kpi.target': 'KPI target', 'kpi.override': 'Linked KPI', 'kpi.link': 'Link a metric', 'kpi.connect': 'Connect data', 'kpi.all': 'Readings',
    'gates.edit': 'Add or edit a gate', 'gates.done': 'Mark a gate complete', 'gates.comp': 'Gate completion', 'gates.dup': 'Duplicate a gate',
    'gates.rtgt': 'Gate targets', 'gates.ws': 'Add or edit a workstream', 'gates.wsdel': 'Delete a workstream',
    'gates.revise': 'Revise plan', 'gates.cmp': 'Compare plan versions', 'gates.recommit': 'Re-commit dates',
    'kb.tile': 'Kanban tile', 'kb.config': 'Board settings',
    'fmea.edit': 'Add or edit a problem (FMEA)', 'fmea.exp': 'Evidence experiment (FMEA)', 'step.trees': 'Logic trees', 'step.rec': 'Record the outcome',
    'etb.exp': 'Experiment', 'etb.detail': 'Experiment result', 'etb.issues': 'Validation issues', 'etb.settings': 'Logic tree settings',
    'ord.add': 'Add order', 'ord.order': 'Open an order', 'ord.procs': 'Order processes', 'ord.renum': 'Renumber by customer', 'ord.snolder': 'Name older orders’ units', 'ord.delete': 'Delete orders',
    'ord.answer': 'Answer technical agreement', 'ord.approve': 'Approve technical agreement', 'ord.update': 'Technical update',
    'ord.mark': 'Mark a step', 'ord.ship': 'Record shipment', 'ord.po': 'PO numbers', 'ord.usekr': 'Use in a key result',
    'ord.rule': 'Order tracking', 'ord.custom': 'Custom tracking', 'ord.align': 'Bring orders in line with the rule',
    'oa.cols': 'Columns', 'oa.export': 'Export CSV', 'oa.import': 'Import CSV', 'oa.fix': 'Correct completed orders', 'oa.settings': 'Orders settings',
    'mine.settings': 'My Projects settings', 'pms.report': 'Milestone report', 'ped.edit': 'Edit in Structure', 'ped.lineage': 'Lineage',
    'ped.delete': 'Delete in Structure', 'ped.target': 'Edit a target', 'pov.detail': 'Details',
    'sspec.spec': 'Specification', 'sspec.sub': 'Sub-specification', 'sspec.metric': 'Specification metric', 'sspec.link': 'Link a specification metric',
    'sspec.override': 'Linked specification metric', 'scomp.comp': 'Component', 'ssub.add': 'Add a sub-product',
    'shell.settings': 'Settings', 'shell.link': 'Link to a view', 'shell.end': 'End objective',
    'shell.model': 'Add or edit a model', 'shell.export': 'Export specifications', 'shell.import': 'Import specifications',
    /* the Analysis Portal's actions (its PortalUsage.ACTIONS; the browser test checks they agree) */
    'portal.run': 'Run an analysis', 'portal.compare': 'Compare uploaded runs', 'portal.recall': 'Open a stored run',
    'portal.plot': 'Open a stored plot', 'portal.overlay': 'Compare stored runs', 'portal.export': 'Export to Excel or PNG',
    'portal.download': 'Download results', 'portal.view': 'Save a Trends view', 'portal.admin': 'Admin'
  };
  const SHELL_SHEETS = { oa: ['orders'], mine: ['mine'], portal: ['portal'] };
  /* the shells' own sheets, by the apps whose shell opens them (Execution's shell is Sales' too) */
  const SHELL_KINDS = { 'shell.settings': ['exec', 'sales', 'plan', 'spec'], 'shell.link': ['exec', 'sales'], 'shell.end': ['exec', 'sales'],
    'shell.model': ['spec'], 'shell.export': ['spec'], 'shell.import': ['spec'] };
  /* what shipped, for "New since it shipped" and the pickup curve: a name, a day, and what counts as using it */
  const RELEASES = [
    { id: 'orders-app', name: 'Orders app', day: '2026-11-15', app: 'orders' },
    { id: 'ship-out-samples', name: 'Ship Out Samples', day: '2026-11-18', app: 'orders', kind: 'tab', key: 'ship' },
    { id: 'cells-in-place', name: 'Cells changed in place', day: '2026-11-19', app: 'orders', kind: 'save', tab: 'ship' },
    { id: 'revise-workstreams', name: 'Revise plan: workstreams', day: '2026-11-24', kind: 'sheet', key: 'gates.revise' }
  ];

  /* ---------------------------------------------------------------- days */
  function d2n(iso) { return Math.round(Date.parse(String(iso) + 'T00:00:00Z') / DAYMS); }
  function n2d(n) { return new Date(n * DAYMS).toISOString().slice(0, 10); }
  function addDays(iso, k) { return n2d(d2n(iso) + k); }
  function weekday(iso) { return (new Date(d2n(iso) * DAYMS).getUTCDay() + 6) % 7; }   // 0 Monday … 6 Sunday
  function monday(iso) { return addDays(iso, -weekday(iso)); }
  function span(from, to) { const out = []; for (let n = d2n(from); n <= d2n(to); n++) out.push(n2d(n)); return out; }
  function between(d, from, to) { return d >= from && d <= to; }
  function isoOfDayNumber(n) { return n2d(EPOCH + n); }
  function localIso(ms) { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* the last `n` days to yesterday, and the n before them */
  function period(today, n) {
    const to = addDays(today, -1), from = addDays(to, -(n - 1));
    return { from: from, to: to, prevFrom: addDays(from, -n), prevTo: addDays(from, -1), n: n };
  }
  /* the last n complete Monday-to-Sunday weeks, oldest first */
  function weeks(today, n) {
    const m = monday(today), out = [];
    for (let i = n; i >= 1; i--) { const s = addDays(m, -7 * i); out.push({ start: s, end: addDays(s, 6) }); }
    return out;
  }

  /* ---------------------------------------------------------------- rows */
  /* the broker's { cols, rows } as objects; anything malformed is left out */
  function rows(raw) {
    const cols = (raw && Array.isArray(raw.cols)) ? raw.cols : [];
    const at = {};
    cols.forEach((c, i) => { at[c] = i; });
    const need = ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'];
    if (need.some((c) => !(c in at))) return [];
    return ((raw && raw.rows) || []).filter((r) => Array.isArray(r)).map((r) => {
      const o = {};
      need.forEach((c) => { o[c] = r[at[c]]; });
      o.email = String(o.email || '').toLowerCase();
      o.n = Number(o.n) || 0;
      return o;
    }).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(String(o.day)) && o.n > 0 && APPS.indexOf(o.app) >= 0);
  }
  /* the people counted: the roster's (left ones too), the viewer only when included */
  function people(users, me, includeMe) {
    const mine = String(me || '').toLowerCase();
    return (users || []).filter((u) => u && u.email).map((u) => ({
      email: String(u.email).toLowerCase(), name: u.name || String(u.email).split('@')[0], orgRole: String(u.orgRole || '').toLowerCase(),
      left: !!u.disabled, lead: String(u.orgRole || '').toLowerCase() === 'lead', leadDivisions: (u.leadDivisions || u.leadOf || []).slice()
    })).filter((p) => includeMe || p.email !== mine);
  }

  /* per person and day: active minutes, saves, opens, and the same per app */
  function daily(rs, who) {
    const m = {};
    rs.forEach((r) => {
      if (who && !who[r.email]) return;
      const k = r.email + '|' + r.day;
      const x = m[k] || (m[k] = { email: r.email, day: r.day, min: 0, saves: 0, apps: {} });
      const a = x.apps[r.app] || (x.apps[r.app] = { min: 0, saves: 0 });
      if (r.kind === 'active') { x.min += r.n; a.min += r.n; } else if (r.kind === 'save') { x.saves += r.n; a.saves += r.n; }
    });
    return m;
  }
  function whoMap(ps) { const w = {}; ps.forEach((p) => { w[p.email] = p; }); return w; }
  function median(a) {
    if (!a.length) return 0;
    const s = a.slice().sort((x, y) => x - y), h = Math.floor(s.length / 2);
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }

  /* ---------------------------------------------------------------- the figures */
  /* one window: people active, active days, minutes (and the middle active person's), saves, minutes with no one */
  function totals(rs, ps, from, to) {
    const w = whoMap(ps), D = daily(rs.filter((r) => between(r.day, from, to)), w);
    const act = {}, mins = {};
    let days = 0, minutes = 0, saves = 0;
    Object.keys(D).forEach((k) => {
      const x = D[k];
      saves += x.saves;
      if (x.min < 1) return;
      days++; minutes += x.min; act[x.email] = 1; mins[x.email] = (mins[x.email] || 0) + x.min;
    });
    const anon = rs.filter((r) => r.email === '' && r.kind === 'active' && between(r.day, from, to)).reduce((a, r) => a + r.n, 0);
    return { people: Object.keys(act).length, of: ps.filter((p) => !p.left).length, activeDays: days, minutes: minutes,
      medianMinutes: median(Object.keys(mins).map((e) => mins[e])), saves: saves, anonMinutes: anon };
  }
  /* active days per person in each of the last four 7-day blocks to yesterday; a regular has 2+ in 3+ of them */
  function regulars(rs, ps, today) {
    const w = whoMap(ps), out = [];
    const blocks = [0, 1, 2, 3].map((i) => { const to = addDays(today, -1 - 7 * i); return [addDays(to, -6), to]; });
    const D = daily(rs, w);
    ps.forEach((p) => {
      const good = blocks.filter((b) => Object.keys(D).filter((k) => { const x = D[k]; return x.email === p.email && x.min >= 1 && between(x.day, b[0], b[1]); }).length >= 2).length;
      if (good >= 3) out.push(p.email);
    });
    return out;
  }
  /* each of the last n weeks: people active, hours, saves */
  function weekly(rs, ps, today, n) {
    const w = whoMap(ps), D = daily(rs, w);
    return weeks(today, n || 12).map((wk) => {
      const act = {};
      let min = 0, saves = 0;
      Object.keys(D).forEach((k) => {
        const x = D[k];
        if (!between(x.day, wk.start, wk.end)) return;
        saves += x.saves;
        if (x.min >= 1) { act[x.email] = 1; min += x.min; }
      });
      return { start: wk.start, end: wk.end, people: Object.keys(act).length, minutes: min, hours: Math.round(min / 6) / 10, saves: saves };
    });
  }
  /* each app in a window: people active in it, minutes, saves, embedded and phone shares (of its active
     minutes), and people active in it each of the last 12 weeks */
  function apps(rs, ps, today, from, to) {
    const w = whoMap(ps);
    const wks = weeks(today, 12);
    return APPS.map((app) => {
      const ar = rs.filter((r) => r.app === app && w[r.email]);
      const inW = ar.filter((r) => between(r.day, from, to));
      const act = inW.filter((r) => r.kind === 'active');
      const ppl = {};
      act.forEach((r) => { ppl[r.email] = 1; });
      const minutes = act.reduce((a, r) => a + r.n, 0);
      const share = (f) => (minutes ? Math.round(100 * act.filter(f).reduce((a, r) => a + r.n, 0) / minutes) : 0);
      return {
        app: app, name: APP_NAME[app], people: Object.keys(ppl).length, minutes: minutes,
        saves: inW.filter((r) => r.kind === 'save').reduce((a, r) => a + r.n, 0),
        embedPct: share((r) => r.src === 'embed'), phonePct: share((r) => r.dev === 'phone'),
        /* its active minutes with no one signed in (a Confluence embed; the portal in a browser not come through the tile) */
        anonMinutes: rs.filter((r) => r.app === app && r.email === '' && r.kind === 'active' && between(r.day, from, to)).reduce((a, r) => a + r.n, 0),
        weekly: wks.map((wk) => { const s = {}; ar.forEach((r) => { if (r.kind === 'active' && between(r.day, wk.start, wk.end)) s[r.email] = 1; }); return Object.keys(s).length; }),
        first: ar.length ? ar.reduce((a, r) => (r.day < a ? r.day : a), ar[0].day) : null
      };
    });
  }
  /* each person's last active day in what was loaded; gone quiet at 14 days (or nothing loaded) */
  function lastActive(rs, ps) {
    const w = whoMap(ps), out = {};
    rs.forEach((r) => { if (r.kind === 'active' && w[r.email] && (!out[r.email] || r.day > out[r.email])) out[r.email] = r.day; });
    return out;
  }
  function quiet(rs, ps, today) {
    const last = lastActive(rs, ps);
    return ps.filter((p) => !p.left).map((p) => ({ email: p.email, name: p.name, last: last[p.email] || null,
      days: last[p.email] ? d2n(today) - d2n(last[p.email]) : null }))
      .filter((x) => x.last == null || x.days >= 14)
      .sort((a, b) => (b.days == null ? 1e9 : b.days) - (a.days == null ? 1e9 : a.days) || a.name.localeCompare(b.name));
  }
  /* one person's days in a window: minutes each day, active days, apps by active days, minutes, saves */
  function personDays(rs, email, from, to) {
    const mine = rs.filter((r) => r.email === email && between(r.day, from, to));
    const D = daily(mine, null);
    const byDay = {}, appDays = {}, appsOn = {};
    let min = 0, saves = 0, days = 0;
    Object.keys(D).forEach((k) => {
      const x = D[k];
      byDay[x.day] = x.min;
      /* the day's apps by its active minutes, most first (a sheet opened or a save alone isn't time in an app) */
      appsOn[x.day] = Object.keys(x.apps).filter((a) => x.apps[a].min > 0).sort((a, b) => x.apps[b].min - x.apps[a].min || APPS.indexOf(a) - APPS.indexOf(b));
      saves += x.saves;
      if (x.min >= 1) { days++; min += x.min; Object.keys(x.apps).forEach((a) => { if (x.apps[a].min >= 1) appDays[a] = (appDays[a] || 0) + 1; }); }
    });
    return { days: days, minutes: min, saves: saves, byDay: byDay,
      apps: Object.keys(appDays).map((a) => ({ app: a, name: APP_NAME[a], days: appDays[a] })).sort((x, y) => y.days - x.days || APPS.indexOf(x.app) - APPS.indexOf(y.app)),
      strip: span(from, to).map((d) => ({ day: d, min: byDay[d] || 0, level: level(byDay[d] || 0), apps: appsOn[d] || [] })) };
  }
  function level(min) { return !min ? 0 : min < 15 ? 1 : min < 45 ? 2 : min < 90 ? 3 : 4; }
  /* one person over twelve weeks */
  function person(rs, email, today, n) {
    const wks = weeks(today, n || 12);
    const from = wks[0].start, to = wks[wks.length - 1].end;
    const pd = personDays(rs, email, from, to);
    const mine = rs.filter((r) => r.email === email && between(r.day, from, to));
    const activeDays = Object.keys(pd.byDay).filter((d) => pd.byDay[d] >= 1);
    const weekdays = span(from, to).filter((d) => weekday(d) < 5).length;
    const act = mine.filter((r) => r.kind === 'active');
    const minutes = act.reduce((a, r) => a + r.n, 0);
    const appMin = {};
    act.forEach((r) => { appMin[r.app] = (appMin[r.app] || 0) + r.n; });
    const sum = (kind) => { const o = {}; mine.filter((r) => r.kind === kind).forEach((r) => { o[r.key] = (o[r.key] || 0) + r.n; }); return o; };
    const sheets = sum('sheet');
    const top = APPS.slice().sort((a, b) => (appMin[b] || 0) - (appMin[a] || 0))[0];
    const tabs = {};
    mine.filter((r) => r.kind === 'tab' && r.app === top).forEach((r) => { tabs[r.key] = (tabs[r.key] || 0) + r.n; });
    const recent = activeDays.sort().reverse().slice(0, 8).map((d) => {
      const dr = mine.filter((r) => r.day === d);
      const am = {};
      dr.filter((r) => r.kind === 'active').forEach((r) => { am[r.app] = (am[r.app] || 0) + r.n; });
      const srcs = {};
      dr.filter((r) => r.kind === 'active').forEach((r) => { srcs[r.src] = 1; });
      return { day: d, apps: Object.keys(am).sort((a, b) => am[b] - am[a] || APPS.indexOf(a) - APPS.indexOf(b)), minutes: pd.byDay[d],
        saves: dr.filter((r) => r.kind === 'save').reduce((a, r) => a + r.n, 0), src: Object.keys(srcs).length > 1 ? 'both' : (Object.keys(srcs)[0] || 'direct') };
    });
    return {
      from: from, to: to, weeks: wks,
      weekdayDays: activeDays.filter((d) => weekday(d) < 5).length, weekendDays: activeDays.filter((d) => weekday(d) >= 5).length, weekdays: weekdays,
      minutes: minutes, medianDay: median(activeDays.map((d) => pd.byDay[d])), saves: pd.saves,
      embedPct: minutes ? Math.round(100 * act.filter((r) => r.src === 'embed').reduce((a, r) => a + r.n, 0) / minutes) : 0,
      calendar: wks.map((wk) => span(wk.start, wk.end).map((d) => ({ day: d, min: pd.byDay[d] || 0, level: level(pd.byDay[d] || 0) }))),
      apps: APPS.map((a) => ({ app: a, name: APP_NAME[a], minutes: appMin[a] || 0 })).sort((x, y) => y.minutes - x.minutes || APPS.indexOf(x.app) - APPS.indexOf(y.app)),
      sheets: Object.keys(sheets).map((k) => ({ key: k, name: sheetName(k), uses: sheets[k] })).sort((x, y) => y.uses - x.uses || x.key.localeCompare(y.key)),
      topApp: appMin[top] ? top : null,
      tabs: Object.keys(tabs).map((k) => ({ key: k, name: tabName(top, k), visits: tabs[k] })).sort((x, y) => y.visits - x.visits || x.key.localeCompare(y.key)),
      recent: recent
    };
  }

  /* ---------------------------------------------------------------- apps and features */
  function tabName(app, key) { const t = (TABS[app] || []).find((x) => x[0] === key); return t ? t[1] : key; }
  function sheetName(key) { return SHEETS[key] || key; }
  function sheetApps(key) {
    const mod = String(key).split('.')[0];
    if (SHELL_SHEETS[mod]) return SHELL_SHEETS[mod].slice();
    if (mod === 'shell') return APPS.filter((a) => (SHELL_KINDS[key] || []).indexOf(a) >= 0);
    return APPS.filter((a) => APP_MODS[a].indexOf(mod) >= 0);
  }
  /* one app's tabs in a window: visits and people, in the shell's order, then any other */
  function tabs(rs, ps, app, from, to) {
    const w = whoMap(ps), m = {};
    rs.forEach((r) => {
      if (r.app !== app || r.kind !== 'tab' || !w[r.email] || !between(r.day, from, to)) return;
      const x = m[r.key] || (m[r.key] = { key: r.key, name: tabName(app, r.key), visits: 0, who: {} });
      x.visits += r.n; x.who[r.email] = 1;
    });
    return Object.keys(m).map((k) => ({ key: k, name: m[k].name, visits: m[k].visits, people: Object.keys(m[k].who).length }))
      .sort((a, b) => b.visits - a.visits || a.key.localeCompare(b.key));
  }
  /* one app's sheets: people and uses in the window, uses over everything loaded, the last day used; the
     sheets on the list this app can open come too, with nothing, so the ones never used show */
  function sheets(rs, ps, app, from, to) {
    const w = whoMap(ps), m = {};
    const row = (k) => m[k] || (m[k] = { key: k, name: sheetName(k), listed: !!SHEETS[k], people: {}, uses: 0, usesAll: 0, last: null });
    Object.keys(SHEETS).filter((k) => sheetApps(k).indexOf(app) >= 0).forEach(row);
    rs.forEach((r) => {
      if (r.app !== app || r.kind !== 'sheet' || !w[r.email]) return;
      const x = row(r.key);
      x.usesAll += r.n;
      if (!x.last || r.day > x.last) x.last = r.day;
      if (between(r.day, from, to)) { x.uses += r.n; x.people[r.email] = 1; }
    });
    return Object.keys(m).map((k) => { const x = m[k]; return { key: k, name: x.name, listed: x.listed, people: Object.keys(x.people).length, uses: x.uses, usesAll: x.usesAll, last: x.last }; })
      .sort((a, b) => b.usesAll - a.usesAll || b.uses - a.uses || a.name.localeCompare(b.name));
  }
  /* sheets on the list nobody opened, in any app that can open them, in everything loaded */
  function neverUsed(rs, ps) {
    const w = whoMap(ps), used = {}, seen = {};
    rs.forEach((r) => { if (!w[r.email]) return; seen[r.app] = 1; if (r.kind === 'sheet') used[r.key] = 1; });
    /* only sheets of apps someone used: an app nobody opened (the portal before its counts began) says nothing */
    return Object.keys(SHEETS).filter((k) => !used[k] && sheetApps(k).some((a) => seen[a])).map((k) => ({ key: k, name: SHEETS[k], apps: sheetApps(k).map((a) => APP_NAME[a]) }))
      .sort((a, b) => a.apps[0].localeCompare(b.apps[0]) || a.name.localeCompare(b.name));
  }
  /* releases, and who picked each up */
  function releaseHit(rel, r) {
    if (rel.app && r.app !== rel.app) return false;
    if (rel.kind ? r.kind !== rel.kind : r.kind !== 'active') return false;
    if (rel.key && r.key !== rel.key) return false;
    if (rel.tab && r.tab !== rel.tab) return false;
    return r.day >= rel.day;
  }
  function recentReleases(list, today, days) {
    const from = addDays(today, -(days || 30));
    return (list || RELEASES).filter((r) => r.day >= from && r.day < today).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }
  function pickup(rs, ps, rel, today) {
    const w = whoMap(ps), first = {};
    let uses = 0;
    rs.forEach((r) => {
      if (!w[r.email] || !releaseHit(rel, r) || r.day >= today) return;
      uses += r.n;
      if (!first[r.email] || r.day < first[r.email]) first[r.email] = r.day;
    });
    const last7 = {};
    const from7 = addDays(today, -7);
    rs.forEach((r) => { if (w[r.email] && releaseHit(rel, r) && r.day >= from7 && r.day < today) last7[r.email] = 1; });
    const days = rel.day < today ? span(rel.day, addDays(today, -1)) : [];
    return {
      id: rel.id, name: rel.name, day: rel.day, uses: uses, people: Object.keys(first).length, last7: Object.keys(last7).length,
      first: Object.keys(first).map((e) => ({ email: e, name: w[e].name, day: first[e] })).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.name.localeCompare(b.name))),
      curve: days.map((d) => ({ day: d, people: Object.keys(first).filter((e) => first[e] <= d).length }))
    };
  }

  /* ---------------------------------------------------------------- work recorded, from the documents */
  /* readings posted (each reading's by and timestamp), plan versions committed (committedBy, from November 30)
     and order changes (each order's history: by and at), by person, in a window of local days */
  function work(D, from, to) {
    const out = {};
    const bump = (email, what) => {   // callers pass only a who that is there
      const e = String(email).toLowerCase();
      const x = out[e] || (out[e] = { readings: 0, versions: 0, orders: 0 });
      x[what]++;
    };
    const docs = [D && D.portfolio].concat(Object.keys((D && D.docs) || {}).map((k) => D.docs[k]));
    docs.forEach((doc) => {
      ((doc && doc.kpiUpdates) || []).forEach((u) => { if (u && u.by && u.timestamp && between(localIso(u.timestamp), from, to)) bump(u.by, 'readings'); });
      ((doc && doc.planVersions) || []).forEach((v) => { if (v && v.committedBy && v.committedDay != null && between(isoOfDayNumber(v.committedDay), from, to)) bump(v.committedBy, 'versions'); });
    });
    const os = (D && D.orders && D.orders.orders) || {};
    Object.keys(os).forEach((id) => {
      ((os[id] && os[id].history) || []).forEach((h) => { if (h && h.by && h.at && between(localIso(h.at), from, to)) bump(h.by, 'orders'); });
    });
    return out;
  }

  return {
    APPS: APPS, APP_NAME: APP_NAME, APP_MODS: APP_MODS, TABS: TABS, SHEETS: SHEETS, RELEASES: RELEASES,
    d2n: d2n, n2d: n2d, addDays: addDays, weekday: weekday, monday: monday, span: span, isoOfDayNumber: isoOfDayNumber, localIso: localIso,
    period: period, weeks: weeks, rows: rows, people: people, totals: totals, regulars: regulars, weekly: weekly, apps: apps,
    lastActive: lastActive, quiet: quiet, personDays: personDays, level: level, person: person,
    tabName: tabName, sheetName: sheetName, sheetApps: sheetApps, tabs: tabs, sheets: sheets, neverUsed: neverUsed,
    recentReleases: recentReleases, pickup: pickup, work: work
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = USG;

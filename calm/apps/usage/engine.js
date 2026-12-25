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
   The time resolution (December 1, Settings): the Overview, People, and Apps and features count in quarter hours,
   half hours, hours, days (as above) or months, each window ending with the last complete one. Finer than a day
   reads the broker's quarter-hour rows (q: quarter hours since 1970-01-01 00:00 UTC, GET /usage/slots), each in its
   bucket: the bucket's start in ms, on the local grid (off: minutes east of UTC when the page loaded). A month reads
   the day rows by their month ('YYYY-MM'). Regulars, gone quiet, releases and one person stay in days.
   As the counts come in (December 3): the page reads the last three days again every minute (FRESH_DAYS, freshen),
   and the figures move on when a new unit closes their windows (edge).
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
    exec: ['help', 'kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'raid', 'step', 'etb', 'initm', 'review', 'okrl', 'xokr', 'plk', 'port', 'qc', 'act', 'trend'],
    sales: ['help', 'kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'raid', 'initm', 'review', 'okrl', 'xokr', 'plk', 'qc', 'act', 'trend'],
    plan: ['help', 'pov', 'pst', 'ped', 'pgt', 'pex', 'pms', 'ptg', 'plk', 'okrl', 'plyr', 'qc', 'bak', 'act', 'trend'],
    spec: ['help', 'sspec', 'scomp', 'ssub', 'ssrc'],
    mine: ['help', 'kpi', 'pull', 'kr', 'gates', 'kb', 'ord', 'fmea', 'step', 'etb', 'review', 'plk', 'port', 'act', 'trend'],
    orders: ['help', 'gates', 'ord', 'plk', 'act'],
    portal: []
  };
  /* tab code names (APP_USAGE_TAB in each shell) */
  const TABS = {
    exec: [['overview', 'Overview'], ['krs', 'Key results'], ['samples', 'Samples'], ['gates', 'Stage-gates'], ['kanban', 'Kanban'], ['orders', 'Orders'], ['risks', 'RAID log'], ['exp', 'Experiments']],
    sales: [['overview', 'Overview'], ['krs', 'Key results'], ['gates', 'Stage-gates'], ['kanban', 'Kanban'], ['orders', 'Orders'], ['risks', 'RAID log']],
    plan: [['overview', 'Overview'], ['structure', 'Structure'], ['gantt', 'Gantt'], ['milestones', 'Milestones'], ['activity', 'Activity']],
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
    'gates.rtgt': 'Gate targets', 'gates.rdet': 'Gate details in Revise plan', 'gates.ws': 'Add or edit a workstream', 'gates.wsdel': 'Delete a workstream',
    'gates.revise': 'Revise plan', 'gates.cmp': 'Compare plan versions', 'gates.recommit': 'Re-commit dates',
    'kb.tile': 'Kanban tile', 'kb.config': 'Board settings',
    'fmea.edit': 'Add or edit a problem (FMEA)', 'fmea.exp': 'Evidence experiment (FMEA)', 'step.trees': 'Logic trees', 'step.rec': 'Record the outcome',
    'raid.item': 'Add or edit an assumption, issue or dependency', 'raid.wrong': 'An assumption proved wrong',
    'etb.exp': 'Experiment', 'etb.write': 'Write an experiment', 'etb.detail': 'Experiment result', 'etb.issues': 'Validation issues', 'etb.settings': 'Logic tree settings',
    'ord.add': 'Add order', 'ord.order': 'Open an order', 'ord.procs': 'Order processes', 'ord.renum': 'Renumber by customer', 'ord.snolder': 'Name older orders’ units', 'ord.delete': 'Delete orders',
    'ord.answer': 'Answer technical agreement', 'ord.approve': 'Approve technical agreement', 'ord.update': 'Technical update',
    'ord.mark': 'Mark a step', 'ord.ship': 'Record shipment', 'ord.po': 'PO numbers', 'ord.usekr': 'Use in a key result',
    'ord.rule': 'Order tracking', 'ord.custom': 'Custom tracking', 'ord.align': 'Bring orders in line with the rule',
    'oa.cols': 'Columns', 'oa.export': 'Export CSV', 'oa.import': 'Import CSV', 'oa.fix': 'Correct completed orders', 'oa.settings': 'Orders settings',
    'mine.settings': 'My Projects settings', 'pms.report': 'Milestone report', 'pex.dlg': 'Export image', 'ped.edit': 'Edit in Structure', 'ped.lineage': 'Lineage',
    'ped.delete': 'Delete in Structure', 'ped.target': 'Edit a target', 'pov.detail': 'Details',
    'ptg.commit': 'Commit a tentative goal', 'ptg.drop': 'Drop a tentative goal', 'ptg.mark': 'Make tentative or reopen',
    'okrl.link': 'Link to the objective above', 'qc.close': 'Close a quarter', 'bak.list': 'Backups', 'bak.copy': 'Open a backup', 'act.list': 'Who changed what', 'act.rules': 'Who may change what', 'trend.days': 'Score over time', 'port.rule': 'Follow the portal',
    'plk.rv': 'Revise OKR', 'plk.hist': 'Plan history', 'plk.cmp': 'A plan version, or two compared', 'plk.lock': 'Lock or unlock a plan',
    'help.main': 'Help',
    'sspec.spec': 'Specification', 'sspec.sub': 'Sub-specification', 'sspec.metric': 'Specification metric', 'sspec.link': 'Link a specification metric',
    'sspec.override': 'Linked specification metric', 'scomp.comp': 'Component', 'ssub.add': 'Add a sub-product',
    'ssrc.pick': 'Read from objective KPIs', 'ssrc.add': 'Add product KPIs from objective KPIs',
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
    { id: 'revise-workstreams', name: 'Revise plan: workstreams', day: '2026-11-24', kind: 'sheet', key: 'gates.revise' },
    { id: 'raid-log', name: 'RAID log', day: '2026-12-05', kind: 'sheet', key: 'raid.item' },
    { id: 'layered-okrs', name: 'Layered OKRs', day: '2026-12-07', kind: 'sheet', key: 'okrl.link' },
    { id: 'plan-lock', name: 'Plan lock', day: '2026-12-08', kind: 'sheet', key: 'plk.hist' },
    { id: 'product-reads-objectives', name: 'Product KPIs read objective KPIs', day: '2026-12-08', kind: 'sheet', key: 'ssrc.pick' },
    { id: 'experiment-writer', name: 'Writing experiments', day: '2026-12-09', kind: 'sheet', key: 'etb.write' },
    { id: 'gantt-export', name: 'Export image (Gantt)', day: '2026-12-11', kind: 'sheet', key: 'pex.dlg' },
    { id: 'close-quarter', name: 'Close a quarter', day: '2026-12-22', kind: 'sheet', key: 'qc.close' },
    { id: 'scores-over-time', name: 'Scores over time', day: '2026-12-23', kind: 'sheet', key: 'trend.days' },
    { id: 'portal-samples', name: 'KPIs that follow the portal', day: '2026-12-24', app: 'exec', kind: 'tab', key: 'samples' }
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

  /* ---------------------------------------------------------------- the time resolution (December 1) */
  const QMS = 900000;   // a quarter hour in ms: the broker's q counts them since 1970-01-01 00:00 UTC
  /* each: its name in Settings; finer than a day, its minutes; its unit; the Overview's three periods ([n units, the
     period, the one before]); People's and Apps and features' window (span, in units, and in words); the short period
     in words; the charts' bars and what they cover (Day's charts are weekly, as before) */
  const RES = {
    '15m': { id: '15m', label: '15 minutes', min: 15, unit: 'quarter hour', units: 'quarter hours',
      per: [[4, 'Last hour', 'the hour before'], [24, 'Last 6 hours', 'the 6 hours before'], [96, 'Last 24 hours', 'the 24 hours before']],
      span: 24, spanWords: '6 hours', shortWords: 'hour', chart: 96, chartWords: '24 hours' },
    '30m': { id: '30m', label: '30 minutes', min: 30, unit: 'half hour', units: 'half hours',
      per: [[4, 'Last 2 hours', 'the 2 hours before'], [24, 'Last 12 hours', 'the 12 hours before'], [96, 'Last 48 hours', 'the 48 hours before']],
      span: 24, spanWords: '12 hours', shortWords: '2 hours', chart: 96, chartWords: '48 hours' },
    '1h': { id: '1h', label: 'Hour', min: 60, unit: 'hour', units: 'hours',
      per: [[4, 'Last 4 hours', 'the 4 hours before'], [24, 'Last 24 hours', 'the 24 hours before'], [96, 'Last 4 days', 'the 4 days before']],
      span: 24, spanWords: '24 hours', shortWords: '4 hours', chart: 96, chartWords: '4 days' },
    day: { id: 'day', label: 'Day', min: 0, unit: 'day', units: 'days',
      per: [[7, 'Last 7 days', 'the week before'], [28, 'Last 28 days', 'the 28 days before'], [84, '12 weeks', 'the 12 weeks before']],
      span: 28, spanWords: '28 days', shortWords: '7 days', chart: 12, chartWords: 'twelve weeks' },
    month: { id: 'month', label: 'Month', min: 0, unit: 'month', units: 'months',
      per: [[1, 'Last month', 'the month before'], [3, 'Last 3 months', 'the 3 months before'], [6, 'Last 6 months', 'the 6 months before']],
      span: 12, spanWords: '12 months', shortWords: 'month', chart: 12, chartWords: 'twelve months' }
  };
  const RES_IDS = ['15m', '30m', '1h', 'day', 'month'];
  function res(id) { return RES[id] || RES.day; }
  /* finer than a day: the start of the bucket an instant falls in, on the local grid */
  function slotOf(ms, min, off) { const u = min * 60000, o = off * 60000; return Math.floor((ms + o) / u) * u - o; }
  function monthOf(iso) { return String(iso).slice(0, 7); }
  function addMonths(ym, k) {
    const m = Number(ym.slice(5, 7)) - 1 + k, y = Number(ym.slice(0, 4)) + Math.floor(m / 12);
    return y + '-' + String(((m % 12) + 12) % 12 + 1).padStart(2, '0');
  }
  /* a resolution's last n keys, oldest first, ending with the last complete one: finer than a day the bucket before
     the one `at` is in; a month the one before today's; a day yesterday */
  function lastKeys(id, n, at, off, today) {
    const r = res(id), out = [];
    if (r.min) { const u = r.min * 60000, end = slotOf(at, r.min, off) - u; for (let i = n - 1; i >= 0; i--) out.push(end - i * u); }
    else if (r.id === 'month') { const end = addMonths(monthOf(today), -1); for (let i = n - 1; i >= 0; i--) out.push(addMonths(end, -i)); }
    else { const end = addDays(today, -1); for (let i = n - 1; i >= 0; i--) out.push(addDays(end, -i)); }
    return out;
  }
  /* a window of n keys and the n before it, as period() gives for days */
  function windowOf(id, n, at, off, today) {
    const k = lastKeys(id, 2 * n, at, off, today);
    return { from: k[n], to: k[2 * n - 1], prevFrom: k[0], prevTo: k[n - 1], keys: k.slice(n), n: n };
  }
  /* ---------------------------------------------------------------- as the counts come in (December 3, A-1 to A-4) */
  /* read again each minute: the last three days, the only ones the broker still takes counts for (usage_store.py
     clean_batch: from two days before its today), and their quarter hours; the rest of what was loaded stays */
  const FRESH_DAYS = 3;
  function freshFrom(today) { return addDays(today, -(FRESH_DAYS - 1)); }
  function freshQ(at) { return Math.floor(at / QMS) - FRESH_DAYS * 96; }
  /* what was loaded ({ cols, rows }) with its rows from `from` on (first: 'day' or 'q') replaced by the fresh ones, each
     in the loaded columns' order; changed: whether those differ from the rows they replace, in any order */
  function freshen(old, fresh, first, from) {
    const cols = old && Array.isArray(old.cols) && old.cols.length ? old.cols : (fresh && Array.isArray(fresh.cols) ? fresh.cols : []);
    const fc = fresh && Array.isArray(fresh.cols) ? fresh.cols : [], at = cols.indexOf(first), map = cols.map((c) => fc.indexOf(c));
    const keep = [], was = [];
    ((old && old.rows) || []).forEach((r) => { if (Array.isArray(r) && r[at] >= from) was.push(r); else keep.push(r); });
    const now = ((fresh && fresh.rows) || []).filter((r) => Array.isArray(r)).map((r) => map.map((i) => (i < 0 ? null : r[i]))).filter((r) => r[at] >= from);
    const sig = (rs) => rs.map((r) => JSON.stringify(r)).sort().join('\n');
    return { raw: { cols: cols, rows: keep.concat(now) }, changed: sig(was) !== sig(now) };
  }
  /* where a resolution's windows end (lastKeys): finer than a day the bucket `at` is in, else the day; when it moves,
     a unit has closed and the figures move on */
  function edge(id, at, off, today) { const r = res(id); return r.min ? slotOf(at, r.min, off) : today; }
  /* the broker's quarter-hour rows ({ cols, rows } of /usage/slots) as objects; anything malformed is left out */
  function slotRows(raw) { return objects(raw, 'q', (o) => Number.isInteger(o.q)); }
  /* the rows a resolution reads, each with `day` its key: finer than a day the quarter-hour rows in their buckets; a
     month the day rows by their month; a day the day rows as they are */
  function rowsAt(id, dayRows, qRows, off) {
    const r = res(id);
    if (r.min) return (qRows || []).map((x) => Object.assign({}, x, { day: slotOf(x.q * QMS, r.min, off) }));
    if (r.id === 'month') return (dayRows || []).map((x) => Object.assign({}, x, { day: monthOf(x.day) }));
    return dayRows || [];
  }
  /* each key's people active (an active minute or more), minutes and saves */
  function series(rs, ps, keys) {
    const w = whoMap(ps), at = {};
    const out = keys.map((k) => (at[k] = { key: k, who: {}, minutes: 0, saves: 0 }));
    rs.forEach((r) => {
      const x = at[r.day];
      if (!x || !w[r.email]) return;
      if (r.kind === 'active') { x.minutes += r.n; x.who[r.email] = 1; } else if (r.kind === 'save') x.saves += r.n;
    });
    return out.map((x) => ({ key: x.key, people: Object.keys(x.who).length, minutes: x.minutes, saves: x.saves }));
  }
  /* each app's people active in it, each key */
  function appSeries(rs, ps, keys) {
    const w = whoMap(ps), at = {}, out = {};
    keys.forEach((k, i) => { at[k] = i; });
    APPS.forEach((a) => { out[a] = keys.map(() => ({})); });
    rs.forEach((r) => { const i = at[r.day]; if (i != null && r.kind === 'active' && w[r.email]) out[r.app][i][r.email] = 1; });
    APPS.forEach((a) => { out[a] = out[a].map((x) => Object.keys(x).length); });
    return out;
  }
  /* a cell's shade by its active minutes: a day's as level(); finer than a day by its share of the bucket (thirds);
     a month's by hours: under 2, under 8, under 20, 20 or more */
  function levelAt(id, min) {
    const r = res(id);
    if (r.min) return !min ? 0 : min < r.min / 3 ? 1 : min < 2 * r.min / 3 ? 2 : min < r.min ? 3 : 4;
    if (r.id === 'month') return !min ? 0 : min < 120 ? 1 : min < 480 ? 2 : min < 1200 ? 3 : 4;
    return level(min);
  }
  /* one person's strip over keys: each key's minutes, shade and apps, most minutes first */
  function strip(rs, email, keys, id) {
    const at = {};
    keys.forEach((k) => { at[k] = { min: 0, am: {} }; });
    rs.forEach((r) => { const x = at[r.day]; if (x && r.email === email && r.kind === 'active') { x.min += r.n; x.am[r.app] = (x.am[r.app] || 0) + r.n; } });
    return keys.map((k) => {
      const x = at[k];
      return { day: k, min: x.min, level: levelAt(id, x.min), apps: Object.keys(x.am).sort((a, b) => x.am[b] - x.am[a] || APPS.indexOf(a) - APPS.indexOf(b)) };
    });
  }
  /* the first day each app was used by someone counted, in the day rows */
  function firstDays(rs, ps) {
    const w = whoMap(ps), out = {};
    rs.forEach((r) => { if (w[r.email] && (!out[r.app] || r.day < out[r.app])) out[r.app] = r.day; });
    return out;
  }

  /* ---------------------------------------------------------------- rows */
  /* the broker's { cols, rows } as objects; anything malformed is left out */
  function rows(raw) { return objects(raw, 'day', (o) => /^\d{4}-\d{2}-\d{2}$/.test(String(o.day))); }
  /* the day rows or the quarter-hour rows (first: 'day' or 'q'), each with what `ok` asks of its first column */
  function objects(raw, first, ok) {
    const cols = (raw && Array.isArray(raw.cols)) ? raw.cols : [];
    const at = {};
    cols.forEach((c, i) => { at[c] = i; });
    const need = [first, 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'];
    if (need.some((c) => !(c in at))) return [];
    return ((raw && raw.rows) || []).filter((r) => Array.isArray(r)).map((r) => {
      const o = {};
      need.forEach((c) => { o[c] = r[at[c]]; });
      o.email = String(o.email || '').toLowerCase();
      o.n = Number(o.n) || 0;
      return o;
    }).filter((o) => ok(o) && o.n > 0 && APPS.indexOf(o.app) >= 0);
  }
  /* the people counted: the roster's (left ones too), the viewer only when included */
  function people(users, me, includeMe) {
    const mine = String(me || '').toLowerCase();
    return (users || []).filter((u) => u && u.email).map((u) => ({
      email: String(u.email).toLowerCase(), name: u.name || String(u.email).split('@')[0], orgRole: String(u.orgRole || '').toLowerCase(),
      left: !!u.disabled, lead: String(u.orgRole || '').toLowerCase() === 'lead', leadDivisions: (u.leadDivisions || u.leadOf || []).slice()
    })).filter((p) => includeMe || p.email !== mine);
  }

  /* a change a page couldn't save (December 21): someone else had deleted, locked or ended what it changed ('conflict'), or
     the page was out of date ('outdated'), or a rule turned it down ('rule', December 22: who may change what). One refused
     while offline, or for want of a sign-in ('signin'), is saved later, so it isn't one. Until safe saving,
     Planning and Orders counted a conflict for every save that met another and merged, which lost nothing */
  const SAFE_SINCE = '2026-12-22';
  function lost(r) { return r.kind === 'refused' && (r.key === 'outdated' || r.key === 'rule' || (r.key === 'conflict' && !(r.day < SAFE_SINCE && (r.app === 'plan' || r.app === 'orders')))); }
  /* per person and day: active minutes, saves, opens, and the same per app */
  function daily(rs, who) {
    const m = {};
    rs.forEach((r) => {
      if (who && !who[r.email]) return;
      const k = r.email + '|' + r.day;
      const x = m[k] || (m[k] = { email: r.email, day: r.day, min: 0, saves: 0, lost: 0, apps: {} });
      if (lost(r)) x.lost += r.n;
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
    let days = 0, minutes = 0, saves = 0, gone = 0;
    Object.keys(D).forEach((k) => {
      const x = D[k];
      saves += x.saves; gone += x.lost;
      if (x.min < 1) return;
      days++; minutes += x.min; act[x.email] = 1; mins[x.email] = (mins[x.email] || 0) + x.min;
    });
    const anon = rs.filter((r) => r.email === '' && r.kind === 'active' && between(r.day, from, to)).reduce((a, r) => a + r.n, 0);
    return { people: Object.keys(act).length, of: ps.filter((p) => !p.left).length, activeDays: days, minutes: minutes,
      medianMinutes: median(Object.keys(mins).map((e) => mins[e])), saves: saves, lost: gone, anonMinutes: anon };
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
        /* not saved, and why: { conflict, outdated } */
        lost: inW.filter(lost).reduce((a, r) => a + r.n, 0),
        lostBy: inW.filter(lost).reduce((m, r) => { m[r.key] = (m[r.key] || 0) + r.n; return m; }, {}),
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
  function sheets(rs, ps, app, from, to, winRs) {
    const w = whoMap(ps), m = {};
    const row = (k) => m[k] || (m[k] = { key: k, name: sheetName(k), listed: !!SHEETS[k], people: {}, uses: 0, usesAll: 0, last: null });
    Object.keys(SHEETS).filter((k) => sheetApps(k).indexOf(app) >= 0).forEach(row);
    const mine = (r) => r.app === app && r.kind === 'sheet' && w[r.email];
    rs.forEach((r) => {
      if (!mine(r)) return;
      const x = row(r.key);
      x.usesAll += r.n;
      if (!x.last || r.day > x.last) x.last = r.day;
      if (!winRs && between(r.day, from, to)) { x.uses += r.n; x.people[r.email] = 1; }
    });
    /* the window in another resolution's rows (December 1): its uses and people from those */
    (winRs || []).forEach((r) => { if (mine(r) && between(r.day, from, to)) { const x = row(r.key); x.uses += r.n; x.people[r.email] = 1; } });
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
     and order changes (each order's history: by and at), by person, in a window of local days; or (December 1) of
     ms, from `from` to `to` (not included), a version by the day it was committed on */
  function work(D, from, to) {
    if (typeof from === 'number') {
      const f = localIso(from), t = localIso(to - 1), inMs = (ms) => ms >= from && ms < to;
      return workBy(D, (u) => inMs(u.timestamp), (v) => between(isoOfDayNumber(v.committedDay), f, t), (h) => inMs(h.at));
    }
    return workBy(D, (u) => between(localIso(u.timestamp), from, to), (v) => between(isoOfDayNumber(v.committedDay), from, to), (h) => between(localIso(h.at), from, to));
  }
  function workBy(D, readIn, versionIn, changeIn) {
    const out = {};
    const bump = (email, what) => {   // callers pass only a who that is there
      const e = String(email).toLowerCase();
      const x = out[e] || (out[e] = { readings: 0, versions: 0, orders: 0 });
      x[what]++;
    };
    const docs = [D && D.portfolio].concat(Object.keys((D && D.docs) || {}).map((k) => D.docs[k]));
    docs.forEach((doc) => {
      ((doc && doc.kpiUpdates) || []).forEach((u) => { if (u && u.by && u.timestamp && readIn(u)) bump(u.by, 'readings'); });
      ((doc && doc.planVersions) || []).forEach((v) => { if (v && v.committedBy && v.committedDay != null && versionIn(v)) bump(v.committedBy, 'versions'); });
    });
    const os = (D && D.orders && D.orders.orders) || {};
    Object.keys(os).forEach((id) => {
      ((os[id] && os[id].history) || []).forEach((h) => { if (h && h.by && h.at && changeIn(h)) bump(h.by, 'orders'); });
    });
    return out;
  }

  return {
    APPS: APPS, APP_NAME: APP_NAME, APP_MODS: APP_MODS, TABS: TABS, SHEETS: SHEETS, RELEASES: RELEASES,
    d2n: d2n, n2d: n2d, addDays: addDays, weekday: weekday, monday: monday, span: span, isoOfDayNumber: isoOfDayNumber, localIso: localIso,
    period: period, weeks: weeks, rows: rows, people: people, totals: totals, regulars: regulars, weekly: weekly, apps: apps,
    lastActive: lastActive, quiet: quiet, personDays: personDays, level: level, person: person,
    tabName: tabName, sheetName: sheetName, sheetApps: sheetApps, tabs: tabs, sheets: sheets, neverUsed: neverUsed,
    recentReleases: recentReleases, pickup: pickup, work: work,
    QMS: QMS, RES: RES, RES_IDS: RES_IDS, res: res, slotOf: slotOf, monthOf: monthOf, addMonths: addMonths, lastKeys: lastKeys, windowOf: windowOf,
    slotRows: slotRows, rowsAt: rowsAt, series: series, appSeries: appSeries, levelAt: levelAt, strip: strip, firstDays: firstDays,
    FRESH_DAYS: FRESH_DAYS, freshFrom: freshFrom, freshQ: freshQ, freshen: freshen, edge: edge
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = USG;

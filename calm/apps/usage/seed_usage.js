/* The Usage board's sample (November 30): 24 weeks of made-up counts for the sample roster, to the sample's today, as
   GET /usage/days returns them ({ cols, rows }), with the usage settings and four releases dated from today. One seeded
   run, so every scenario sees the same numbers. Nothing here is real use. */
function seed_usage(S) {
  let x = 20261130;
  const rnd = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = (m, sd) => { const u = 1 - rnd(), v = rnd(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const DAY = 86400000;
  const t0 = Date.parse(S.todayIso + 'T00:00:00Z');
  const iso = (k) => new Date(t0 + k * DAY).toISOString().slice(0, 10);   // k days from today
  const wd = (k) => (new Date(t0 + k * DAY).getUTCDay() + 6) % 7;
  /* person: [confluence share, phone share, { app: [weekday chance, minutes] }] */
  const P = {
    'dana@celadyne.com': [0.8, 0.15, { plan: [0.85, 18, 'mon'], sales: [0.35, 9], orders: [0.45, 8], exec: [0.08, 6], mine: [0.04, 4] }],
    'toru@celadyne.com': [0.3, 0.02, { exec: [0.88, 46], mine: [0.5, 9], plan: [0.3, 9, 'mon'], orders: [0.4, 12], spec: [0.14, 24] }],
    'erin@celadyne.com': [0.5, 0, { exec: [0.62, 34], mine: [0.35, 8], spec: [0.3, 28], plan: [0.12, 8] }],
    'sam@celadyne.com': [0.35, 0.2, { sales: [0.8, 31], orders: [0.8, 36], mine: [0.2, 6], plan: [0.08, 6], exec: [0.06, 7] }],
    'maya@celadyne.com': [0.6, 0.05, { mine: [0.72, 15], exec: [0.5, 19] }],
    'priya@celadyne.com': [0.45, 0, { exec: [0.6, 29], mine: [0.5, 12], orders: [0.22, 10], spec: [0.06, 15] }],
    'ken@celadyne.com': [0.7, 0, { mine: [0.42, 11], exec: [0.25, 16] }],
    'corey@celadyne.com': [0.2, 0.05, { exec: [0.9, 40], plan: [0.7, 22], sales: [0.5, 14], orders: [0.6, 16], mine: [0.5, 8], spec: [0.4, 20] }],
    'lena@celadyne.com': [0.5, 0, { mine: [0.5, 10], exec: [0.4, 15] }]
  };
  const SINCE = { mine: -49, orders: -28 };          // My Projects 7 weeks ago, Orders 4 weeks ago
  const TABS = { exec: ['overview', 'krs', 'gates', 'kanban', 'orders', 'risks', 'exp'], sales: ['overview', 'krs', 'gates', 'kanban', 'orders'], plan: ['overview', 'gantt', 'milestones', 'structure'],
    mine: ['owned', 'team'], orders: ['overview', 'table', 'ship', 'membrane', 'stack'], spec: ['models'] };
  const SHEETS = { exec: [['kr.edit', 0.22], ['gates.edit', 0.18], ['gates.revise', 0.035], ['gates.cmp', 0.03], ['kb.tile', 0.3], ['etb.exp', 0.12], ['fmea.edit', 0.02], ['shell.settings', 0.02]],
    sales: [['kr.edit', 0.2], ['gates.edit', 0.1], ['kb.tile', 0.2], ['ord.add', 0.15], ['ord.order', 0.4]], mine: [['kr.edit', 0.25], ['gates.done', 0.06], ['kb.tile', 0.2], ['ord.order', 0.1]],
    orders: [['ord.order', 0.7], ['ord.add', 0.3], ['oa.export', 0.1]], plan: [['ped.edit', 0.15], ['pms.report', 0.05], ['shell.link', 0.04]], spec: [['sspec.sub', 0.3]] };
  const DOC = { exec: 'exec', sales: 'exec', mine: 'exec', orders: 'orders', plan: 'portfolio', spec: 'spec' };
  const out = {};
  const put = (day, email, app, kind, key, tab, src, dev, n) => { const k = [day, email, app, kind, key, tab, src, dev].join('|'); out[k] = (out[k] || 0) + n; };
  for (let k = -168; k <= -1; k++) {
    const d = iso(k), w = wd(k), holiday = d.slice(5) === '09-07' ? 0.05 : 1;
    Object.keys(P).forEach((email) => {
      const [conf, phone, apps] = P[email];
      Object.keys(apps).forEach((app) => {
        let [p, m, when] = apps[app];
        if (when === 'mon') p = w === 0 ? p : 0.12;
        if (email === 'ken@celadyne.com' && k > -17) p = 0;
        if (email === 'ken@celadyne.com' && k > -42) p *= 0.5;
        if (email === 'lena@celadyne.com' && k > -130) p = 0;
        if (email === 'maya@celadyne.com' && app === 'exec') p *= 0.6 + 0.4 * (k + 168) / 168;
        if (w >= 5) p *= email === 'toru@celadyne.com' || email === 'corey@celadyne.com' || email === 'sam@celadyne.com' ? 0.06 : 0;
        if (SINCE[app] != null && k < SINCE[app]) p = 0;
        if (rnd() >= p * holiday) return;
        const src = rnd() < conf ? 'embed' : 'direct', dev = rnd() < phone ? 'phone' : 'desktop';
        const mins = Math.max(2, Math.round(gauss(m, m * 0.45)));
        const tabs = TABS[app].filter((t, i) => i === 0 || rnd() < (app === 'orders' && t === 'ship' && email === 'sam@celadyne.com' ? 0.8 : 0.35));
        if (app === 'orders' && k < -25) { const i = tabs.indexOf('ship'); if (i > 0) tabs.splice(i, 1); }
        put(d, email, app, 'open', '', '', src, dev, 1 + (mins > 40 && rnd() < 0.5 ? 1 : 0));
        put(d, email, app, 'active', '', tabs[tabs.length - 1], src, dev, mins);
        tabs.forEach((t) => put(d, email, app, 'tab', t, t, src, dev, 1 + Math.floor(rnd() * 3)));
        const saves = Math.max(0, Math.round(gauss(mins * (email === 'dana@celadyne.com' ? 0.04 : 0.3), 2)));
        if (saves) put(d, email, app, 'save', DOC[app], tabs[tabs.length - 1], src, dev, saves);
        if (app === 'orders' && k >= -24 && tabs.indexOf('ship') >= 0 && email === 'sam@celadyne.com') put(d, email, app, 'save', 'orders', 'ship', src, dev, 1 + Math.floor(rnd() * 3));
        if (rnd() < 0.03) put(d, email, app, 'refused', 'conflict', tabs[0], src, dev, 1);
        (SHEETS[app] || []).forEach(([key, c]) => {
          if (key === 'gates.revise' && k < -40 && email !== 'toru@celadyne.com') return;
          if (rnd() < c * (email === 'dana@celadyne.com' && key !== 'ord.order' ? 0.1 : 1)) put(d, email, app, 'sheet', key, tabs[0], src, dev, 1 + (rnd() < 0.3 ? 1 : 0));
        });
      });
    });
    if (w < 5 && rnd() < 0.6) put(d, '', rnd() < 0.7 ? 'exec' : 'mine', 'active', '', 'overview', 'embed', 'desktop', Math.round(4 + rnd() * 18));
  }
  put(iso(-6), 'toru@celadyne.com', 'exec', 'sheet', 'gates.revise', 'gates', 'direct', 'desktop', 1);   // the newest release, picked up once
  /* the Analysis Portal (December 1): counted for the last two weeks only, named through the Hub's tile. Erin and
     Priya, on days they were in the apps anyway, from a random run of its own, so the apps' sample stays as it was */
  let y = 20261201;
  const rnd2 = () => { y = (y + 0x6D2B79F5) | 0; let t = Math.imul(y ^ (y >>> 15), 1 | y); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const activeOn = {};
  Object.keys(out).forEach((k) => { const p = k.split('|'); if (p[3] === 'active' && p[1]) activeOn[p[0] + '|' + p[1]] = 1; });
  const PT = { 'erin@celadyne.com': [0.85, 34], 'priya@celadyne.com': [0.5, 18] };   // chance on a day in the apps, minutes
  for (let k = -14; k <= -1; k++) {
    const d = iso(k);
    Object.keys(PT).forEach((email) => {
      const [p, m] = PT[email];
      if (!activeOn[d + '|' + email] || rnd2() >= p) return;
      const mins = Math.max(4, Math.round(m * (0.6 + 0.8 * rnd2())));
      const tabs = ['analysis'].concat(['view', 'compare', 'trends'].filter(() => rnd2() < 0.45));
      put(d, email, 'portal', 'open', '', '', 'direct', 'desktop', 1);
      put(d, email, 'portal', 'active', '', tabs[tabs.length - 1], 'direct', 'desktop', mins);
      tabs.forEach((t) => put(d, email, 'portal', 'tab', t, t, 'direct', 'desktop', 1 + Math.floor(rnd2() * 2)));
      put(d, email, 'portal', 'sheet', 'portal.run', 'analysis', 'direct', 'desktop', 1 + Math.floor(rnd2() * 3));
      if (tabs.indexOf('view') > 0) put(d, email, 'portal', 'sheet', 'portal.recall', 'view', 'direct', 'desktop', 1 + Math.floor(rnd2() * 2));
      if (tabs.indexOf('view') > 0 && rnd2() < 0.3) put(d, email, 'portal', 'sheet', 'portal.overlay', 'view', 'direct', 'desktop', 1);
      if (tabs.indexOf('trends') > 0 && rnd2() < 0.5) put(d, email, 'portal', 'sheet', 'portal.export', 'trends', 'direct', 'desktop', 1);
      if (rnd2() < 0.4) put(d, email, 'portal', 'sheet', 'portal.download', 'analysis', 'direct', 'desktop', 1);
    });
  }
  const rows = Object.keys(out).sort().map((k) => { const p = k.split('|'); return [p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], out[k]]; });
  S.usage = {
    raw: { cols: ['day', 'email', 'app', 'kind', 'key', 'tab', 'src', 'dev', 'n'], rows: rows },
    settings: { keepDays: 396, includeMe: false, firstDay: rows.length ? rows[0][0] : null, bytes: 1300000 },
    releases: [
      { id: 'orders-app', name: 'Orders app', day: iso(-28), app: 'orders' },
      { id: 'ship-out-samples', name: 'Ship Out Samples', day: iso(-25), app: 'orders', kind: 'tab', key: 'ship' },
      { id: 'cells-in-place', name: 'Cells changed in place', day: iso(-24), app: 'orders', kind: 'save', tab: 'ship' },
      { id: 'revise-workstreams', name: 'Revise plan: workstreams', day: iso(-6), kind: 'sheet', key: 'gates.revise' }
    ]
  };
}

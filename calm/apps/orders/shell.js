/* ============================================================================
   Orders (APP = 'orders'). Every customer order in one app, beside Sales and Execution: row 6 of the "Sales &
   Execution: linking orders" canvas (boards 6.1 to 6.6), decided November 15, 2026: its own app on the Hub; money for
   Sales and leaders only; built as drawn. It opens on the last 12 months (December 22; this year before).

   Pages
     Overview          six tiles (ordered, shipped, to ship, on time, median lead time, needs attention), a row per
                       product type (orders and open, ordered on one scale, shipped of ordered, units shipped in the
                       type's own unit, on time, median lead), orders received each month stacked by type (a month
                       hovered says what it holds), lead time by type (fastest to slowest, the median), customers by
                       value ordered split by type, and the open orders that need attention.
     A type's page     the same in the type's own terms: its units (samples and m² of roll goods apart; pieces, stacks,
                       systems), each unit by month ordered beside shipped, by model and unit, what is worked out from
                       the spec (membrane m², catalyst metal, rated power, hydrogen), each order's lead time as a dot,
                       its customers, and its orders still open.
     Ordered and shipped  every order in one table (order, what's ordered, order date, value, shipped, held to, where it
                       is) with type, status, customer and period filters whose totals follow; a row that has shipped
                       opens its shipments in place; a row's menu offers only the person's own next steps; Export CSV
                       writes a row per order line. Any column sorts, and Group by puts the orders under headings
                       (November 18).
     Ship Out Samples  (November 18) everything Export CSV writes, a row per order line, its columns chosen, sorted and
                       grouped by whoever looks.
   Saved views (November 18): Ship Out Samples' columns, sorting, grouping and Show, and Ordered and shipped's sorting
   and grouping, follow the person (the broker's /prefs, area ordersApp; signed out, this browser).
   Sheets: the Orders module's (ord.*: the order, Add order with Taken by in Sales, Order again, the answer, shipment,
   delivery, invoice, payment, the technical update, and Delete for the CTO and the CEO); oa.settings; oa.export;
   oa.import (Import CSV, November 18: the CTO, the CEO and leads, who may also leave an order with no objective);
   oa.cols (Ship Out Samples' columns); oa.fix (November 19: why the CTO or the CEO corrects completed orders).
   Correcting (November 19): Correct completed orders, on Ship Out Samples, asks why once (oa_fix: { why }); then those
   orders' cells change in place for the CTO and the CEO, dates too, each change a correction (ORDERS.cellOf, setCell).
   Select (November 18): the CTO and the CEO tick orders in the table, or every one the filters show, to delete.

   The figures come from the orders engine (kit/orders.js: ORD.facts, rollup, typeRollup, csvRows; test/orders_app.js):
   orders received in the period, by order date; lines at their order prices, a part shipment its part; on time and
   lead time as key results count them; an order of two types under each, at each line's value, once in the totals;
   cancelled orders listed, never counted. Who may do what comes from mods/ord (ORDERS.rowActs, rights): what each
   person may do in Sales or Execution on the orders of their own objectives, a lead's on their division's, the CTO's
   and CEO's on any. Money (ORDERS.seesMoney): the CTO, the CEO, every lead, and the owners of an objective that takes
   orders; everyone else sees units, dates and steps.

   Live (LIVE.md): loads the roster, the portfolio, every EXEC-, BIZ- and SPEC- document and the Orders document;
   writes the Orders document and EXEC-* (an update that passes a gate saves that objective's Execution document in the
   same save, as My Projects does); never the portfolio, BIZ-* or SPEC-*. Links: ?period=year|lastYear|quarter|
   lastQuarter|last12|all, ?type=membrane …, ?view=table or ship, ?order=<PO number> opens that order. Reads and saves
   this person's views (/prefs, area ordersApp).

   State (view only, never saved): oa_page ('overview' | 'table' | 'ship' | a type), oa_per (the period), oa_show,
   oa_tkind, oa_cust, oa_text (the table's filters), oa_all (every row, not the newest 25), oa_open (rows showing
   their shipments), oa_stext and oa_sall (Ship Out Samples' Find, and every line), oa_cdrag and oa_chot (a column
   dragged in Columns, and the one under it), oa_cell (a Ship Out Samples cell being changed: its key, the order, line
   and column, the text so far and any problem), oa_xcell (a cell shown in full: its key), oa_hov (the chart column
   hovered), oa_banner, oa_load, oa_tokenDraft. The
   tables' sorting, grouping and folded groups, and Ship Out Samples' columns, are saved views (above).
   ========================================================================== */
const OA_BUILD = '2026-11-15 orders';
const OA_KINDS = ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system'];
/* the period it opens on: This year (November 15) left every order out on January 1, the open ones too */
const OA_PERIOD0 = 'last12';
/* help keys (CONTRACT.md §10): the sidebar's pages, and a row's next steps and links by their key (ORDERS.rowActs) */
const OA_NAV_HKEYS = { overview: 'orders.nav.overview', table: 'orders.nav.table', ship: 'orders.nav.ship' };
const OA_ACT_HKEYS = {
  open: 'orders.act.open', answer: 'orders.act.answer', approve: 'orders.act.approve', mark: 'orders.act.mark', ship: 'orders.act.ship',
  deliver: 'orders.act.deliver', invoice: 'orders.act.invoice', pay: 'orders.act.pay', confirm: 'orders.act.confirm', stop: 'orders.act.stop',
  update: 'orders.act.update', change: 'orders.act.change', fix: 'orders.act.fix', again: 'orders.act.again', cancel: 'orders.act.cancel',
  delete: 'orders.act.delete', 'ln-sales': 'orders.act.openSales', 'ln-exec': 'orders.act.openExec'
};
const OA_TY = { membrane: 'ty-mem', ccm: 'ty-ccm', uccm: 'ty-ucc', mea: 'ty-mea', stack: 'ty-stk', system: 'ty-sys', '': 'ty-none' };
const OA_SHOWS = [['open', 'Open'], ['shipped', 'Shipped'], ['cancelled', 'Cancelled'], ['all', 'All']];
const OA_ROWS = 25;   // the table's newest rows until Show all
const OA_FIRM = { need: 'Need', want: 'Want', tentative: 'Tentative', asap: 'ASAP' };
const OA_ONE = { samples: 'sample', pieces: 'piece', stacks: 'stack', systems: 'system', rolls: 'roll', units: 'unit', kits: 'kit' };
const OA_TYPE_SUB = { membrane: 'Samples cut to size, and roll goods by the m²', ccm: 'Catalyst-coated membrane, by the piece', uccm: 'The CCM in a frame, by the piece',
  mea: 'Framed with diffusion layers, by the piece', stack: 'Stacks, by model and cells', system: 'Systems, from the factory to site acceptance', '': 'Lines whose product has no type yet in Planning' };

/* ------------------------------------------------------------ small helpers */
function oaStore(key, val) {
  try {
    if (val === undefined) return window.localStorage ? window.localStorage.getItem(key) : null;
    if (window.localStorage) window.localStorage.setItem(key, val);
  } catch (e) { /* storage blocked: this visit only */ }
  return null;
}
function oaVal(e) { return e && e.target && e.target.value != null ? String(e.target.value) : ''; }
function oaChecked(e, dflt) { return e && e.target && typeof e.target.checked === 'boolean' ? e.target.checked : !!dflt; }
function oaN(x, dp) {
  if (x == null || !isFinite(x)) return '—';
  return Number(x).toLocaleString('en-US', { maximumFractionDigits: dp == null ? 2 : dp });
}
function oaQty(q, unit) {
  const u = q === 1 && OA_ONE[unit] ? OA_ONE[unit] : unit || '';
  return oaN(q) + (u ? ' ' + u : '');
}
function oaPct(a, b) { return b > 0 ? Math.round(100 * a / b) + '%' : '—'; }
function oaR1(x) { return Math.round(x * 10) / 10; }
function oaKindWord(k) { return k ? ORD.KIND_WORD[k] || k : 'No type yet'; }
function oaLow(s) { s = String(s || ''); return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }
/* the largest of a few round numbers at or above x: an axis's top */
function oaNiceMax(m) {
  if (!(m > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(m)));
  const f = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * p >= m - 1e-9);
  return Number(((f || 10) * p).toPrecision(6));
}
/* a bar's path, its top corners rounded (marks anchored to the baseline) */
/* an axis top for whole numbers (orders, working days): `parts` equal steps of a round whole number (1, 2, 3, 4, 5, 6,
   8, 10, 12, 15, 20, 25, 30, 40 …) that reach m */
function oaCountMax(m, parts) {
  const want = Math.max(1, m) / parts;
  for (let p = 1; p < 1e9; p *= 10) {
    const s = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8].map((f) => f * p).find((x) => Number.isInteger(x) && x >= want - 1e-9);
    if (s) return s * parts;
  }
  return Math.ceil(want) * parts;
}
/* a hover card beside the column, on the side with room: [left or right, in % of the chart's width] */
function oaTipStyle(cx, half, W) {
  const c = 100 * cx / W, h = 100 * (half + 4) / W;
  return c > 50 ? 'right: ' + oaR1(100 - c + h) + '%; top: 0px' : 'left: ' + oaR1(c + h) + '%; top: 0px';
}
function oaTopPath(x, y, w, h, r) {
  if (!(h > 0) || !(w > 0)) return '';
  r = Math.min(r, h, w / 2);
  return 'M' + oaR1(x) + ' ' + oaR1(y + h) + 'V' + oaR1(y + r) + 'Q' + oaR1(x) + ' ' + oaR1(y) + ' ' + oaR1(x + r) + ' ' + oaR1(y) + 'H' + oaR1(x + w - r) +
    'Q' + oaR1(x + w) + ' ' + oaR1(y) + ' ' + oaR1(x + w) + ' ' + oaR1(y + r) + 'V' + oaR1(y + h) + 'Z';
}
function oaBox(x, y, w, h) { return !(h > 0) || !(w > 0) ? '' : 'M' + oaR1(x) + ' ' + oaR1(y) + 'h' + oaR1(w) + 'v' + oaR1(h) + 'h' + oaR1(-w) + 'Z'; }
function oaHov(C, c) { const h = C.state.oa_hov; return h && h.c === c ? h.i : null; }
function oaSetHov(C, c, i) { const h = C.state.oa_hov; if (!h || h.c !== c || h.i !== i) C.setState({ oa_hov: { c: c, i: i } }); }

/* ------------------------------------------------------------- app hooks */
function APP_INIT(C, st) {
  C.MODS = MODS;
  st.oa_page = 'overview';
  st.oa_per = OA_PERIOD0;
  st.oa_show = 'all';
  st.oa_tkind = null;
  st.oa_cust = '';
  st.oa_text = '';
  st.oa_all = false;
  st.oa_stext = '';
  st.oa_sall = false;
  st.oa_cdrag = '';
  st.oa_chot = '';
  st.oa_cell = null;
  st.oa_xcell = '';
  st.oa_fix = null;   // correcting completed orders (November 19): { why }
  st.oa_open = {};
  st.oa_hov = null;
  st.oa_banner = null;
  st.oa_load = LIVE ? 'loading' : 'ok';
  st.oa_tokenDraft = '';
  const th = oaStore('rd_theme');
  st.theme = th === 'light' || th === 'dark' || th === 'system' ? th : 'light';   // light until a choice is saved, as across the suite
}
function APP_RESET(C) {
  const st = {};
  APP_INIT(C, st);
  C.setState(st);
}
/* the sample's Hub sign-in changed person: the rows opened by hand and the menus were the other person's */
function APP_VIEWER_CHANGED(C) { C.setState({ oa_open: {}, oa_cell: null, oa_xcell: '', oa_fix: null, menu: '' }); }

/* ------------------------------------------------------------- live builds (LIVE.md) */
function APP_LIVE_PLAN(C) {
  return {
    roster: true,
    prefs: true,   // the person's saved views (November 18)
    autoPass: true,
    /* every division's document (who owns and leads what, gates bound to orders, requirement results) and SPEC- for the
       Product spec check on Add order; "orders", the Orders document */
    docs(P) {
      const ds = ((P && P.divisions) || []).filter((d) => d && d.id);
      const exec = ds.filter((d) => RD.divisionKind(d) !== 'biz').map((d) => 'EXEC-' + d.id);
      const biz = ds.filter((d) => RD.divisionKind(d) === 'biz').map((d) => 'BIZ-' + d.id);
      const spec = ds.filter((d) => RD.divisionKind(d) !== 'biz').map((d) => 'SPEC-' + d.id);
      return exec.concat(biz, spec, ['orders']);
    },
    /* the Orders document, and Execution's documents for the gates an update passes; never the portfolio, BIZ- or SPEC- */
    writable(id) { return id === 'orders' || /^EXEC-/.test(String(id)); },
    /* only the Orders document says "Updated from another editor." */
    quiet(id) { return /^(EXEC|BIZ|SPEC)-/.test(String(id)); }
  };
}
const OA_PERIODS = ORD.PERIODS.map((x) => x[0]);
/* the first load that succeeds applies ?period=, ?type= or ?view=table or ship, and ?order= */
function APP_LIVE_READY(C, url) {
  if (!url) return;
  const patch = { oa_load: 'ok' };
  if (OA_PERIODS.indexOf(String(url.period || '')) >= 0) patch.oa_per = String(url.period);
  if (OA_KINDS.indexOf(String(url.type || '')) >= 0) patch.oa_page = String(url.type);
  else if (url.view === 'table' || url.view === 'ship') patch.oa_page = String(url.view);
  C.setState(patch);
  const want = String(url.order || '').trim().toLowerCase();
  if (want && C.D.orders) {
    const o = ORD.findRef(C.D.orders, want);   // its PO number, a number it had (November 19), or its id
    if (o) ORDERS.open(C, o.id); else C.toast('No order ' + String(url.order) + ' here.', 'info');
  }
}
const OA_LIVE_LOAD = {
  notoken: ['info', 'No broker token in this browser yet. Open this page from the Hub or another app, or add the token in Settings.'],
  badtoken: ['bad', 'The broker didn’t accept the token (401). Check it in Settings.'],
  noportfolio: ['bad', 'No portfolio doc on the broker yet — create it from the Planning app first.'],
  fail: ['bad', ''],
  offline: ['warn', 'Couldn’t reach the broker. Check your connection; this page keeps trying.'],
  outdated: ['bad', 'This page is out of date. Reload it to keep working.']
};
function APP_LIVE_STATUS(C, s) {
  const phase = (s && s.phase) || '';
  const loaded = !!(C.net && C.net.loaded);
  const cur = C.state.oa_banner;
  const keep = cur && !cur.load ? cur : null;
  if (phase === 'loading') { if (!loaded) C.setState({ oa_load: 'loading', oa_banner: keep }); return; }
  if (phase === 'ok') { C.setState({ oa_load: 'ok', oa_banner: keep }); return; }
  const m = OA_LIVE_LOAD[phase];
  if (!m) return;
  const text = phase === 'fail' ? 'Load failed (' + (s.status || 'error') + '). Check the token in Settings.' : m[1];
  C.setState({ oa_load: loaded ? 'ok' : phase, oa_banner: { tone: m[0], text: text, load: true } });
}
function APP_LIVE_NOTICE(C, tone, text) {
  if (tone === 'ok') { C.toast(text, 'ok'); return; }
  C.setState({ oa_banner: { tone: tone === 'bad' ? 'bad' : 'info', text: String(text || '') } });
}

/* ------------------------------------------------------------- context */
/* the tab the Usage page counts (kit/usage.js): a name from the code, never content */
function APP_USAGE_TAB(C) { return C.state.oa_page || 'overview'; }
function APP_CTX(C) {
  const D = C.D, S = C.state, P = D.portfolio || {};
  const loaded = !LIVE || !!(C.net && C.net.loaded);
  const doc = D.orders && typeof D.orders === 'object' && D.orders.orders ? D.orders : null;
  const per = ORD.periodOf(S.oa_per, D.today);
  const all = doc ? ORD.orderList(doc).map((o) => ORD.facts(o, P, D.today)) : [];
  const inPer = all.filter((f) => ORD.inPeriod(f.received, per));
  const page = S.oa_page === 'table' || S.oa_page === 'ship' || S.oa_page === 'none' || OA_KINDS.indexOf(S.oa_page) >= 0 ? S.oa_page : 'overview';
  return {
    today: D.today, P: P, loaded: loaded, doc: doc, per: per, all: all, inPer: inPer, page: page,
    /* adding: whoever may add for an objective that takes orders, and the CTO, the CEO and leads with none (November
       18), who also import a CSV */
    money: typeof ORDERS !== 'undefined' && ORDERS.seesMoney(C), canAdd: loaded && !!doc && typeof ORDERS !== 'undefined' && (ORDERS.takeOpts(C).length > 0 || ORDERS.freeHand(C)),
    canImport: loaded && !!doc && typeof ORDERS !== 'undefined' && ORDERS.freeHand(C),
    me: C.viewer(), ro: C.isRo()
  };
}

/* ------------------------------------------------------------- shared pieces */
function oaGo(C, page) { C.setState({ oa_page: page, oa_hov: null, oa_cell: null, oa_xcell: '', oa_fix: null, menu: '' }); }
function oaPeriodVM(C, ctx) {
  return { v: ctx.per.key, opts: ORD.PERIODS.map((x) => ({ v: x[0], label: x[0] === ctx.per.key && ctx.per.words ? ctx.per.full : x[1] })), on: (e) => C.setState({ oa_per: oaVal(e) || OA_PERIOD0, oa_hov: null, oa_all: false }) };
}
/* the unit an order's count is in, when its counted lines share one ("12 of 20 samples"); '' when they differ */
function oaUnitOf(f) {
  const ls = f.lines.some((y) => y.unitLine) ? f.lines.filter((y) => y.unitLine) : f.lines;
  const us = ls.map((y) => y.unit).filter((u, i, a) => a.indexOf(u) === i);
  return us.length === 1 ? us[0] : '';
}
/* what's ordered, in a row: the first line and how many more */
function oaWhat(P, f) {
  const ls = f.lines, l0 = ls[0];
  if (!l0) return { name: 'No lines', sub: '' };
  /* membrane by the m² (or in rolls) is roll goods, as on its type's page */
  const roll = l0.kind === 'membrane' && ((l0.l.spec && l0.l.spec.form === 'roll') || ORD.unitFactor(l0.unit, 'm²') != null);
  const more = ls.length - 1;
  return { name: ORD.lineName(P, l0.l), sub: oaQty(l0.qty, l0.unit) + (roll ? ' of roll goods' : '') + (more ? ', and ' + (more === 1 ? '1 more line' : more + ' more lines') : '') };
}
/* an order's row, in the table and on a type's page */
function oaRow(C, ctx, f, opt) {
  const S = C.state, P = ctx.P, today = ctx.today, id = f.id, o = f.o;
  const w = oaWhat(P, f), where = ORDERS.whereWords(C, o);
  const ships = (o.shipments || []).filter((s) => s && s.id);
  const open = !!(S.oa_open || {})[id] && ships.length > 0;
  const shipShare = f.units > 0 ? Math.min(100, 100 * f.unitsShipped / f.units) : 0;
  const menuId = 'oa.row:' + (opt && opt.where ? opt.where + ':' : '') + id;
  const menuOn = C.isMenu(menuId);
  const ra = menuOn ? ORDERS.rowActs(C, id) : null;
  const anyUnit = f.lines.some((y) => y.unitLine), oneUnit = oaUnitOf(f);
  const shipRows = !open ? [] : ships.slice().sort((a, b) => (a.on || 0) - (b.on || 0)).map((s) => {
    let units = 0, val = 0;
    (s.lines || []).forEach((x) => {
      const ln = f.lines.find((y) => y.id === (x && x.lineId));
      if (!ln) return;
      const q = Number(x.qty) || 0, price = Number(ln.l.unitPrice);
      if (ln.unitLine || !anyUnit) units += q;
      if (ln.l.unitPrice != null && ln.l.unitPrice !== '' && isFinite(price)) val += q * price;
    });
    return { k: 'sh-' + s.id, on: F.dayAuto(s.on, today), what: oneUnit ? oaQty(units, oneUnit) : oaN(units) + (units === 1 ? ' unit' : ' units'),
      note: [ctx.money && val > 0 ? ORD.money(val) : '', s.carrier, s.tracking].filter(Boolean).join(' · ') };
  });
  const shipHead = !open ? '' : f.complete ? 'Shipped complete ' + F.dayAuto(f.completeOn, today) + (f.held != null ? (f.onTime ? ', by the date it was held to, ' + F.dayAuto(f.held, today) : ', ' + F.plural(f.lateBy, 'working day') + ' after the date it was held to, ' + F.dayAuto(f.held, today)) : '')
    : oaN(f.unitsShipped) + ' of ' + (oneUnit ? oaQty(f.units, oneUnit) : oaN(f.units)) + ' shipped so far' + (f.held != null ? '; held to ' + F.dayAuto(f.held, today) : '');
  return {
    k: 'oa-r:' + id, detK: 'oa-d:' + id, id: id, cls: [OA_TY[f.kind], f.cancelled ? 'off' : '', open ? 'exp' : '', opt && opt.pick && opt.pick[id] ? 'pk' : ''].filter(Boolean).join(' '), detCls: 'det ' + OA_TY[f.kind],
    span: (ctx.money ? 8 : 7) + (opt && opt.pick ? 1 : 0),
    /* Select (November 18): its tick */
    pick: opt && opt.pick ? { checked: !!opt.pick[id], aria: 'Select ' + f.label + ', ' + (f.customer || 'no customer'),
      on: (e) => { const m = Object.assign({}, C.state.oa_picked || {}); if (oaChecked(e, !opt.pick[id])) m[id] = 1; else delete m[id]; C.setState({ oa_picked: m }); } } : null,
    ref: f.label, customer: f.customer || 'No customer', swCls: 'oa-sw ' + OA_TY[f.kind], kind: oaKindWord(f.kind), what: w.name, whatSub: w.sub,
    received: f.received != null ? F.dayAuto(f.received, today) : '—', value: ORD.money(f.value),
    shipped: f.cancelled ? '—' : oaN(f.unitsShipped) + ' of ' + (oneUnit ? oaQty(f.units, oneUnit) : oaN(f.units)), shipStyle: 'width: ' + oaR1(shipShare) + '%', showShip: !f.cancelled,
    shippedValue: ctx.money && f.shippedValue > 0 ? ORD.money(f.shippedValue) : '', hasShippedValue: ctx.money && f.shippedValue > 0,
    held: f.held != null ? F.dayAuto(f.held, today) : o.firmness === 'asap' ? 'ASAP' : 'No date yet', firm: OA_FIRM[o.firmness] || '',
    whereText: f.cancelled ? 'Cancelled' + (o.cancelled && o.cancelled.on != null ? ' ' + F.dayAuto(o.cancelled.on, today) : '') : where.text,
    whereSub: f.cancelled ? String((o.cancelled && o.cancelled.reason) || '') : [where.sub, where.wait].filter(Boolean).join(' · '),
    whereCls: 'st oa-stt ' + (f.cancelled ? 't-none' : F.tone(where.tone === 'done' ? 'ok' : where.tone)),
    hasShips: ships.length > 0, noShips: !ships.length, open: open, toggleAria: (open ? 'Hide' : 'Show') + ' shipments of ' + f.label, exp: open ? 'true' : 'false',
    toggle: () => C.setState({ oa_open: Object.assign({}, C.state.oa_open, { [id]: !open }) }),
    ships: shipRows, shipHead: shipHead,
    openOrder: () => { C.closeMenus(); ORDERS.open(C, id); }, openAria: 'Open ' + f.label + ', ' + (f.customer || 'no customer'),
    menu: {
      on: menuOn, exp: menuOn ? 'true' : 'false', wrapCls: menuOn ? 'above' : 'anchor', aria: 'Actions for ' + f.label, toggle: () => C.toggleMenu(menuId),
      head: f.label + (ctx.me && ctx.me.email ? ' · ' + F.first(ctx.me.email) : ''),
      acts: ra ? ra.acts.map((a) => ({ k: 'oa-a:' + a.k, help: OA_ACT_HKEYS[a.k] || '', label: a.label, sub: a.sub, hasSub: a.hasSub, cls: 'mi' + (a.k === 'cancel' || a.k === 'delete' ? ' bad' : ''), go: () => { C.closeMenus(); a.go(); } })) : [],
      links: ra ? ra.links.map((x) => ({ k: 'oa-l:' + x.k, help: OA_ACT_HKEYS[x.k] || '', label: x.label, href: x.href, go: () => { C.closeMenus(); x.go(); } })) : [],
      only: ra && !ra.mine ? (ctx.me ? 'Nothing for you to do on it now.' : 'Sign in to the Hub to act on it.') : '', hasOnly: !!(ra && !ra.mine)
    }
  };
}
/* the tile row */
function oaTile(k, label, value, sub) { return { k: k, label: label, value: value, sub: sub || '' }; }

/* ------------------------------------------------------------- the charts */
/* the months named under a chart, as many as fit side by side: the year on the first one named and on the first of each
   year after it */
function oaMonthLabels(months, slot, x0, y) {
  const n = months.length, years = n > 1 && months[0].y !== months[n - 1].y, w = (t) => 6 + 6.3 * t.length;   // a word's width at the charts' 11.5 px, and a gap
  for (let every = 1; ; every++) {
    const at = months.map((m, i) => i).filter((i) => i % every === 0);
    const words = at.map((i, j) => months[i].label.slice(0, 3) + (years && (!j || months[at[j - 1]].y !== months[i].y) ? ' ' + months[i].y : ''));
    if (words.every((t, j) => !j || every * slot >= (w(t) + w(words[j - 1])) / 2)) return at.map((i, j) => ({ k: 'l' + i, x: oaR1(x0 + slot * i + slot / 2), y: y, label: words[j] }));
  }
}
/* a month in words; one the period starts part way through, by its days: "Dec 23 to 31, 2025" */
function oaMonthLong(m, per) {
  if (!per || per.start == null || per.start <= m.start || per.start > m.end) return m.long;
  const from = per.start - m.start + 1, last = m.end - m.start + 1;
  return m.label.slice(0, 3) + ' ' + from + (from < last ? ' to ' + last : '') + ', ' + m.y;
}
/* orders received each month, stacked by type; a month hovered says what it holds */
function oaMonthsVM(C, months, kinds, per) {
  const W = 467, H = 236, L = 30, Rr = 6, T = 14, B = 24, pw = W - L - Rr, ph = H - T - B, n = Math.max(1, months.length), slot = pw / n, bw = Math.max(4, Math.min(22, slot * 0.62)), base = T + ph;
  const max = oaCountMax(Math.max(...months.map((m) => m.count)), 2), u = ph / max;
  const segs = [], labels = oaMonthLabels(months, slot, L, H - 6), hits = [];
  months.forEach((m, i) => {
    const cx = L + slot * i + slot / 2, x = cx - bw / 2, ks = kinds.filter((k) => m.byKind[k] > 0);
    let y0 = base;
    ks.forEach((k, j) => {
      const h = m.byKind[k] * u, top = y0 - h, last = j === ks.length - 1;
      segs.push({ k: 's' + i + '-' + (k || 'none'), cls: 'bar ' + OA_TY[k], d: last ? oaTopPath(x, top, bw, h, 4) : oaBox(x, top + 2, bw, h - 2) });
      y0 = top;
    });
    hits.push({ k: 'h' + i, x: oaR1(L + slot * i), y: T - 10, w: oaR1(slot), h: oaR1(ph + 10), enter: () => oaSetHov(C, 'months', i), aria: oaMonthLong(m, per) + ': ' + F.plural(m.count, 'order') });
  });
  const hi = oaHov(C, 'months'), hm = hi != null ? months[hi] : null;
  return {
    viewBox: '0 0 ' + W + ' ' + H, base: base, x1: L, x2: W - Rr,
    grid: [max / 2, max].map((v) => ({ k: 'g' + v, y: oaR1(base - v * u), ty: oaR1(base - v * u + 4), tx: L - 8, label: oaN(v), x1: L, x2: W - Rr })), zeroY: base + 4, zeroX: L - 8,
    segs: segs, labels: labels, hits: hits, leave: () => C.setState({ oa_hov: null }),
    hov: hm ? { x: oaR1(L + slot * hi + 3), y: T - 10, w: oaR1(slot - 6), h: oaR1(ph + 10) } : null,
    tip: hm ? { style: oaTipStyle(L + slot * hi + slot / 2, slot / 2, W), title: oaMonthLong(hm, per) + ' · ' + F.plural(hm.count, 'order'), rows: kinds.filter((k) => hm.byKind[k] > 0).map((k) => ({ k: 'tr-' + (k || 'none'), swCls: 'oa-sw ' + OA_TY[k], word: oaKindWord(k), n: String(hm.byKind[k]) })) } : null,
    aria: 'Orders received each month, stacked by type: ' + months.map((m) => oaMonthLong(m, per) + ' ' + m.count).join(', ') + '.'
  };
}
/* lead time by type: fastest to slowest order, and the median */
function oaLeadVM(rows) {
  const W = 467, rowH = 30, T = 12, B = 22, x0 = 112, x1 = 398, H = T + rowH * Math.max(1, rows.length) + B;
  const max = oaCountMax(Math.max(...[].concat(...rows.map((r) => r.leads))), 4), sx = (v) => x0 + (x1 - x0) * v / max;
  const ticks = [0, max / 4, max / 2, 3 * max / 4, max].map((v) => ({ k: 't' + v, x: oaR1(sx(v)), y1: T - 6, y2: T + rowH * rows.length, ty: H - 4, label: oaN(v, 0) }));
  return {
    viewBox: '0 0 ' + W + ' ' + H, ticks: ticks,
    rows: rows.map((r, i) => {
      const y = T + rowH * i + rowH / 2, lo = Math.min(...r.leads), hi = Math.max(...r.leads);
      return { k: 'lr-' + (r.k || 'none'), cls: OA_TY[r.k], swY: oaR1(y - 5), ty: oaR1(y + 4), y: oaR1(y), word: r.word, range: hi > lo, x1: oaR1(sx(lo)), x2: oaR1(sx(hi)), mx: oaR1(sx(r.lead)),
        my: oaR1(y - 10), med: oaN(r.lead, 1), nx: W, n: F.plural(r.leads.length, 'order') };
    }),
    aria: 'Lead time in working days, PO to shipped complete, by type: ' + rows.map((r) => r.word + ' ' + Math.min(...r.leads) + ' to ' + Math.max(...r.leads) + ', median ' + oaN(r.lead, 1) + ', ' + F.plural(r.leads.length, 'order')).join('; ') + '.'
  };
}
/* one unit, by month: ordered (an outline) beside shipped (solid) */
function oaPairVM(C, key, months, kind, unit, per) {
  const W = 467, H = 200, L = 36, Rr = 6, T = 12, B = 22, pw = W - L - Rr, ph = H - T - B, n = Math.max(1, months.length), slot = pw / n, bw = Math.max(3, Math.min(12, slot * 0.3)), gap = 3, base = T + ph;
  const top = Math.max(...months.map((m) => Math.max(m.ordered, m.shipped)));
  const whole = months.every((m) => Number.isInteger(m.ordered) && Number.isInteger(m.shipped));
  const max = whole ? oaCountMax(top, 2) : oaNiceMax(Math.max(top, 1e-9)), u = ph / max;
  const bars = [], labels = oaMonthLabels(months, slot, L, H - 4), hits = [];
  months.forEach((m, i) => {
    const cx = L + slot * i + slot / 2;
    if (m.ordered > 0) bars.push({ k: 'o' + i, cls: 'bo', d: oaTopPath(cx - bw - gap / 2 + 0.75, base - m.ordered * u + 0.75, bw - 1.5, m.ordered * u - 0.75, 3) });
    if (m.shipped > 0) bars.push({ k: 's' + i, cls: 'bar ' + OA_TY[kind], d: oaTopPath(cx + gap / 2, base - m.shipped * u, bw, m.shipped * u, 3) });
    hits.push({ k: 'h' + i, x: oaR1(L + slot * i), y: T - 6, w: oaR1(slot), h: oaR1(ph + 6), enter: () => oaSetHov(C, key, i), aria: oaMonthLong(m, per) + ': ' + oaQty(m.ordered, unit) + ' ordered, ' + oaN(m.shipped) + ' shipped' });
  });
  const hi = oaHov(C, key), hm = hi != null ? months[hi] : null;
  return {
    viewBox: '0 0 ' + W + ' ' + H, base: base, x1: L, x2: W - Rr, zeroY: base + 4, zeroX: L - 8,
    grid: [max / 2, max].map((v) => ({ k: 'g' + v, y: oaR1(base - v * u), ty: oaR1(base - v * u + 4), tx: L - 8, label: oaN(v), x1: L, x2: W - Rr })),
    bars: bars, labels: labels, hits: hits, leave: () => C.setState({ oa_hov: null }),
    hov: hm ? { x: oaR1(L + slot * hi + 2), y: T - 6, w: oaR1(slot - 4), h: oaR1(ph + 6) } : null,
    tip: hm ? { style: oaTipStyle(L + slot * hi + slot / 2, slot / 2, W), title: oaMonthLong(hm, per), rows: [{ k: 'o', swCls: 'oa-ko', word: 'Ordered', n: oaQty(hm.ordered, unit) }, { k: 's', swCls: 'oa-sw ' + OA_TY[kind], word: 'Shipped', n: oaQty(hm.shipped, unit) }] } : null,
    aria: oaQty(0, unit).replace(/^0 /, '') + ' by month, ordered and shipped: ' + months.filter((m) => m.ordered || m.shipped).map((m) => oaMonthLong(m, per) + ' ' + oaN(m.ordered) + ' ordered, ' + oaN(m.shipped) + ' shipped').join('; ') + '.'
  };
}
/* each order's lead time, a dot; the same lead stacks; shipped after its date, ringed */
function oaDotsVM(leads, kind, median) {
  const W = 467, x0 = 24, x1 = 452, T = 12, step = 11;
  const counts = {};
  leads.forEach((d) => { counts[d.lead] = (counts[d.lead] || 0) + 1; });
  const tall = Math.min(12, Math.max(1, ...Object.keys(counts).map((k) => counts[k])));
  const base = T + 8 + step * (tall - 1), axisY = base + 12, H = axisY + 22;
  const max = oaCountMax(Math.max(...leads.map((d) => d.lead)), 4), sx = (v) => x0 + (x1 - x0) * v / max;
  const seen = {};
  return {
    viewBox: '0 0 ' + W + ' ' + H, axisY: axisY, x1: x0 - 6, x2: x1,
    ticks: [0, max / 4, max / 2, 3 * max / 4, max].map((v) => ({ k: 't' + v, x: oaR1(sx(v)), y1: T - 4, y2: axisY, ty: H - 4, label: oaN(v, 0) })),
    dots: leads.map((d) => { const j = seen[d.lead] = (seen[d.lead] || 0) + 1; return { k: 'd-' + d.id, cx: oaR1(sx(d.lead)), cy: oaR1(base - step * Math.min(j - 1, 11)), cls: 'dt ' + OA_TY[kind], late: !!d.late, title: d.label + ': ' + F.plural(d.lead, 'working day') + (d.late ? ', shipped after its date' : '') }; }),
    median: median != null ? { x: oaR1(sx(median)), y1: T - 6, y2: axisY } : null,
    aria: 'Lead times in working days, an order a dot: ' + leads.map((d) => d.label + ' ' + d.lead + (d.late ? ' (late)' : '')).join(', ') + (median != null ? '; median ' + oaN(median, 1) : '') + '.'
  };
}

/* ------------------------------------------------------------- the overview (board 6.2) */
/* open orders late or due within 2 working days (the Orders tabs' own statuses), off track first, then by the date due */
function oaAttention(C, ctx) {
  if (!ctx.doc) return [];
  return C.memo('oa:att:' + (C.D.version || 0) + ':' + (ctx.money ? 1 : 0), () => ORD.orderList(ctx.doc).map((o) => {
    const v = ORDERS.viewOf(C, o.id);
    if (!v || v.cancelled || v.closed) return null;
    const ws = (v.why || []).filter((w) => ctx.money || !/invoice/i.test(w.text || ''));
    const tone = ws.some((w) => w.tone === 'bad') ? 'bad' : ws.some((w) => w.tone === 'warn') ? 'warn' : '';
    if (!tone) return null;
    const top = ws.find((w) => w.tone === tone);
    return { o: o, v: v, tone: tone, why: top ? top.text : '', due: v.curRow && v.curRow.target != null ? v.curRow.target : 1e9 };
  }).filter(Boolean).sort((a, b) => (a.tone === 'bad' ? 0 : 1) - (b.tone === 'bad' ? 0 : 1) || a.due - b.due || (a.o.no || 0) - (b.o.no || 0)));
}
function oaOverviewVM(C, ctx) {
  const R = ORD.rollup(ctx.inPer, ctx.per, ctx.today), T0 = R.totals, money = ctx.money, today = ctx.today;
  /* needs attention: open orders the Orders tabs call off track or at risk, whatever their period; without money, an
     invoice overdue is not a reason shown (invoices are Sales' and leaders') */
  const views = oaAttention(C, ctx);
  const nBad = views.filter((x) => x.tone === 'bad').length;
  const factOf = (o) => ctx.all.find((f) => f.id === o.id) || ORD.facts(o, ctx.P, today);
  const att = views.slice(0, 8).map((x) => {
    const f = factOf(x.o), w = ORDERS.whereWords(C, x.o), wh = oaWhat(ctx.P, f);
    const left = f.units - f.unitsShipped;
    return { k: 'att-' + x.o.id, id: x.o.id, cls: 'oa-ar ' + OA_TY[f.kind], swCls: 'oa-sw ' + OA_TY[f.kind], ref: f.label, customer: f.customer || 'No customer', open: () => ORDERS.open(C, x.o.id), openAria: 'Open ' + f.label + ', ' + (f.customer || 'no customer'),
      pillCls: 'pill ' + F.tone(x.tone), pill: x.tone === 'bad' ? 'Off track' : 'At risk', what: wh.name + (wh.sub ? ', ' + wh.sub.split(', and')[0] : ''), left: f.unitsShipped > 0 && left > 0 ? oaN(left) + ' left to ship' : '', hasLeft: f.unitsShipped > 0 && left > 0,
      status: x.why || (w.text + (w.sub ? ', ' + oaLow(w.sub) : '')), wait: w.wait };
  });
  const tiles = money ? [
    oaTile('ordered', 'Ordered', ORD.money(T0.value), F.plural(T0.orders, 'order') + (T0.cancelled ? ' · ' + T0.cancelled + ' cancelled' : '')),
    oaTile('shipped', 'Shipped', ORD.money(T0.shipped), oaPct(T0.shipped, T0.value) + ' of what was ordered'),
    oaTile('toship', 'To ship', ORD.money(T0.toShip), F.plural(T0.open, 'open order'))
  ] : [
    oaTile('orders', 'Orders', oaN(T0.orders), T0.cancelled ? T0.cancelled + ' cancelled, not counted' : 'In the period'),
    oaTile('complete', 'Shipped complete', oaN(T0.complete), oaPct(T0.complete, T0.orders) + ' of the orders'),
    oaTile('open', 'Open', oaN(T0.open), 'Not shipped complete')
  ];
  tiles.push(oaTile('ontime', 'On time', T0.onTime.due ? oaPct(T0.onTime.on, T0.onTime.due) : '—', T0.onTime.due ? T0.onTime.on + ' of ' + T0.onTime.due + ' due so far' + (T0.onTime.wait ? ' · ' + T0.onTime.wait + ' not due yet' : '') : 'None due yet'),
    oaTile('lead', 'Median lead time', T0.lead != null ? F.plural(T0.lead, 'day') : '—', 'Working days, PO to shipped complete'),
    oaTile('attention', 'Needs attention', String(views.length), views.length ? nBad + ' off track · ' + (views.length - nBad) + ' at risk' : 'Nothing late or due within 2 working days'));
  /* a row per type */
  const maxV = Math.max(1, ...R.byType.map((t) => t.value));
  const types = R.byType.filter((t) => t.k || t.orders).map((t) => ({
    k: 'tt-' + (t.k || 'none'), id: t.k || 'none', cls: [OA_TY[t.k], t.orders ? '' : 'oa-zero'].filter(Boolean).join(' '), swCls: 'oa-sw ' + OA_TY[t.k], word: t.word, go: () => oaGo(C, t.k || 'none'), goAria: 'Open ' + t.word,
    orders: String(t.orders), open: t.open ? t.open + ' open' : '', hasOpen: t.open > 0,
    value: t.orders ? ORD.money(t.value) : '—', barStyle: 'width: ' + oaR1(100 * t.value / maxV) + '%',
    shipPct: t.value > 0 ? oaPct(t.shipped, t.value) : '—', shipStyle: 'width: ' + oaR1(t.value > 0 ? 100 * t.shipped / t.value : 0) + '%', shipped: t.orders ? ORD.money(t.shipped) + ' shipped' : '',
    units: t.units.length ? t.units.map((x) => ({ k: 'u-' + x.unit, text: oaN(x.shipped) + ' of ' + oaQty(x.ordered, x.unit) })) : [{ k: 'u-none', text: '—' }],
    onTime: t.onTime.due ? t.onTime.on + ' of ' + t.onTime.due : '—', lead: t.lead != null ? oaN(t.lead, 1) : '—'
  }));
  const tot = { orders: String(T0.orders), open: T0.open ? T0.open + ' open' : '', hasOpen: T0.open > 0, value: ORD.money(T0.value), shipPct: oaPct(T0.shipped, T0.value),
    shipStyle: 'width: ' + oaR1(T0.value > 0 ? 100 * T0.shipped / T0.value : 0) + '%', shipped: ORD.money(T0.shipped) + ' shipped', onTime: T0.onTime.due ? T0.onTime.on + ' of ' + T0.onTime.due : '—', lead: T0.lead != null ? oaN(T0.lead, 1) : '—' };
  /* the charts */
  const kinds = R.kinds;
  const last = R.months[R.months.length - 1];
  const leadRows = R.byType.filter((t) => t.leads.length).map((t) => ({ k: t.k, word: t.word, leads: t.leads, lead: t.lead }));
  /* customers: by value ordered, or without money by orders (so their order says nothing of value), split by type */
  const cs = (money ? R.customers : R.customers.slice().sort((a, b) => b.orders - a.orders || (a.name < b.name ? -1 : 1))).slice(0, 8);
  const cMax = Math.max(1, ...cs.map((c) => (money ? c.value : c.orders)));
  const customers = cs.map((c) => {
    const parts = kinds.filter((k) => (money ? c.byKind[k] : c.ordersByKind[k]) > 0).map((k) => ({ k: k, v: money ? c.byKind[k] : c.ordersByKind[k] }));
    const tot0 = parts.reduce((a, x) => a + x.v, 0) || 1;
    return { k: 'cu-' + c.key, name: c.name, sub: F.plural(c.orders, 'order'), value: money ? ORD.money(c.value) : F.plural(c.orders, 'order'), style: 'width: ' + oaR1(100 * (money ? c.value : c.orders) / cMax) + '%',
      segs: parts.map((x) => ({ k: 'cs-' + (x.k || 'none'), cls: OA_TY[x.k], style: 'flex: ' + oaR1(100 * x.v / tot0) + ' 1 0' })),
      aria: c.name + ': ' + parts.map((x) => oaKindWord(x.k) + ' ' + (money ? ORD.money(x.v) : F.plural(x.v, 'order'))).join(', ') };
  });
  return {
    tiles: tiles, types: types, tot: tot, hasTypes: types.length > 0, noTypes: !types.length,
    months: R.months.length ? oaMonthsVM(C, R.months, kinds, ctx.per) : null, monthsSub: last ? F.plural(last.count, 'order') + ' in ' + last.long + (last.end >= today ? ' so far' : '') : '',
    legend: kinds.filter((k) => R.months.some((m) => m.byKind[k] > 0)).map((k) => ({ k: 'lg-' + (k || 'none'), swCls: 'oa-sw ' + OA_TY[k], word: oaKindWord(k) })),
    lead: leadRows.length ? oaLeadVM(leadRows) : null, noLead: !leadRows.length,
    customers: customers, hasCustomers: customers.length > 0, custHead: money ? 'Customers, by value ordered' : 'Customers, by orders',
    custLegend: kinds.filter((k) => cs.some((c) => (money ? c.byKind[k] : c.ordersByKind[k]) > 0)).map((k) => ({ k: 'cl-' + (k || 'none'), swCls: 'oa-sw ' + OA_TY[k], word: oaKindWord(k) })),
    att: att, hasAtt: att.length > 0, noAtt: !att.length, attMore: views.length > att.length ? F.plural(views.length - att.length, 'more order') + ' in the table' : '', hasAttMore: views.length > att.length,
    seeAll: () => C.setState({ oa_page: 'table', oa_show: 'open', oa_tkind: null, oa_cust: '', oa_text: '', menu: '' })
  };
}

/* ------------------------------------------------------------- a type's page (board 6.3) */
function oaTypeVM(C, ctx, kind) {
  const T = ORD.typeRollup(ctx.inPer, kind, ctx.P, ctx.per, ctx.today), money = ctx.money, today = ctx.today;
  const unitLabel = (u) => (kind === 'membrane' && u === 'm²' ? 'Roll goods' : F.cap(u));
  const tiles = (money ? [oaTile('ordered', 'Ordered', ORD.money(T.value), F.plural(T.orders, 'order') + ' · ' + T.open + ' open'), oaTile('shipped', 'Shipped', ORD.money(T.shipped), oaPct(T.shipped, T.value) + ' of what was ordered')]
    : [oaTile('orders', 'Orders', String(T.orders), T.open + ' open')])
    .concat(T.units.slice(0, 2).map((u) => oaTile('u-' + u.unit, unitLabel(u.unit), u.unit === 'm²' ? oaN(u.ordered) + ' m²' : oaN(u.ordered), oaN(u.shipped) + (u.unit === 'm²' ? ' m²' : '') + ' shipped · ' + oaN(Math.max(0, u.ordered - u.shipped)) + ' to ship')))
    .concat([oaTile('ontime', 'On time', T.onTime.due ? T.onTime.on + ' of ' + T.onTime.due : '—', T.late.length ? T.late.length + ' late: ' + T.late.slice(0, 3).join(', ') + (T.late.length > 3 ? ' …' : '') : T.onTime.wait ? T.onTime.wait + ' not due yet' : 'None late'),
      oaTile('lead', 'Median lead time', T.lead != null ? F.plural(T.lead, 'day') : '—', 'Working days, PO to shipped complete')]);
  const pairs = T.byUnit.map((x, i) => ({ k: 'pu-' + i, head: (x.unit === 'm²' && kind === 'membrane' ? 'Roll goods, m²' : F.cap(x.unit)) + ' by month', sub: (T.units.find((u) => u.unit === x.unit) ? oaQty(T.units.find((u) => u.unit === x.unit).ordered, x.unit) + ' ordered, ' + oaN(T.units.find((u) => u.unit === x.unit).shipped) + ' shipped' : ''),
    chart: oaPairVM(C, 'pair' + i, x.months.map((m, j) => Object.assign({}, T.months[j], m)), kind, x.unit, ctx.per), swCls: 'oa-sw ' + OA_TY[kind] }));
  /* without money, models and customers in the order of their orders, not of their value */
  const byOrders = (a, b) => b.n - a.n || (a.name < b.name ? -1 : 1);
  const models = (money ? T.byModel : T.byModel.slice().sort(byOrders)).map((x) => ({ k: 'm-' + x.key, name: x.name, unit: kind === 'membrane' ? (x.unit === 'm²' ? 'Roll goods' : x.unit === 'samples' ? 'Samples' : x.unit) : x.unit, orders: String(x.n),
    qty: oaQty(x.qty, x.unit), shipped: oaN(x.shipped), toShip: oaN(Math.max(0, x.qty - x.shipped)), value: ORD.money(x.value), customers: x.customers.map((c) => c.split(' ')[0]).join(', ') }));
  const customers = (money ? T.customers : T.customers.slice().sort((a, b) => b.orders - a.orders || (a.name < b.name ? -1 : 1))).map((c) => ({ k: 'c-' + c.key, name: c.name, orders: String(c.orders), units: c.units.map((u) => oaQty(u.ordered, u.unit)).join(', ') || '—', value: ORD.money(c.value) }));
  const open = ctx.inPer.filter((f) => !f.cancelled && f.open && f.lines.some((x) => x.kind === kind)).map((f) => oaRow(C, ctx, f, { where: 'ty' }));
  /* the products ordered as this type: one-type products, and the models of a product whose type varies by model
     (December 7): "HP membrane (HP6-12 CCM)" */
  const prods = [];
  (ctx.P.products || []).forEach((p) => {
    if (!p) return;
    if (ORD.isByModel(ctx.P, p.id)) {
      const ms = ORD.modelsOf(ctx.P, p.id).filter((m) => ORD.modelKind(ctx.P, m.id) === kind).map((m) => m.name || m.id);
      if (ms.length) prods.push((p.name || p.id) + ' (' + ms.join(', ') + ')');
    } else if (kind ? p.kind === kind : !ORD.isKind(p.kind)) prods.push(p.name || p.id);
  });
  return {
    kind: kind, word: oaKindWord(kind), icon: { mem: kind === 'membrane', ccm: kind === 'ccm', frame: kind === 'uccm' || kind === 'mea', stack: kind === 'stack', system: kind === 'system', none: !kind },
    iconCls: 'oa-ic ' + OA_TY[kind], sub: prods.length ? prods.join(', ') + ' · ' + oaLow(OA_TYPE_SUB[kind]) : OA_TYPE_SUB[kind],
    addLabel: kind ? 'Add ' + (kind === 'mea' ? 'an ' : 'a ') + oaLow(ORD.KIND_WORD[kind]) + ' order' : '',
    canAdd: ctx.canAdd && !!kind, add: () => ORDERS.openAddApp(C, kind),
    tiles: tiles, none: !T.orders, noneText: 'No ' + (kind ? oaLow(ORD.KIND_WORD[kind]) : 'untyped') + ' orders received ' + (ctx.per.start == null ? 'yet' : 'in this period') + '.',
    hasOrders: T.orders > 0, pairs: pairs, hasPairs: pairs.length > 0,
    models: models, hasModels: models.length > 0, modelsSub: 'By model, and by unit where a model is ordered two ways',
    worked: T.worked.map((w) => ({ k: 'w-' + w.key, label: w.label, value: oaN(w.ordered, 3) + ' ' + w.unit, sub: oaN(w.shipped, 3) + ' ' + w.unit + ' shipped, from ' + F.plural(w.lines, 'line') })), hasWorked: T.worked.length > 0,
    dots: T.leads.length ? oaDotsVM(T.leads, kind, T.lead) : null, noDots: !T.leads.length, leadSub: T.leads.length ? F.plural(T.leads.length, 'order') + ' shipped complete, median ' + oaN(T.lead, 1) : '',
    customers: customers, hasCustomers: customers.length > 0,
    open: open, hasOpen: open.length > 0, noOpen: !open.length,
    openSub: F.plural(open.length, 'open order') + (money ? ', ' + ORD.money(ctx.inPer.filter((f) => !f.cancelled && f.open && f.lines.some((x) => x.kind === kind)).reduce((a, f) => a + f.lines.filter((x) => x.kind === kind).reduce((b, x) => b + x.value - x.shippedValue, 0), 0)) + ' to ship' : '')
  };
}

/* ------------------------------------------------------------- saved views (November 18)
   Decided (Corey, November 18): Ship Out Samples' columns, sorting, grouping and Show, and Ordered and shipped's
   sorting and grouping, are saved to the person's account, so the page looks the same on their next visit. Live, the
   broker keeps them per signed-in person (/prefs, area ordersApp, keys 'ship', 'shipCols' and 'table'; a view back to
   its default is removed, so "reset" and "never touched" read the same); a change the broker hasn't confirmed waits
   in this browser and goes again once /prefs answers (the next visit, back online). Signed out, this browser keeps
   them. The canvas keeps them on the sample person, so whoever is signed in sees their own.
   Later on November 18 (asked: "Can we address each of those limits?"): the columns take the order they're put in,
   sorting takes up to three levels, and group headings fold; the order, the levels and the folded headings are saved
   too. A view saved before reads as it did. */
const OA_PREF_AREA = 'ordersApp';
const OA_VIEWS_LS = 'rd_orders_views';   // this browser: { anon: { key: view }, pend: { email: { key: view | null } } }
function oaViewsLs() {
  try { const v = JSON.parse(oaStore(OA_VIEWS_LS) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
}
function oaViewWho(C) { const v = C.viewer(); return v && v.email ? String(v.email).toLowerCase() : ''; }
/* the view saved under key, or null for the default */
function oaView(C, key) {
  const me = oaViewWho(C);
  if (!me) { const a = oaViewsLs().anon; return a && a[key] != null ? a[key] : null; }
  if (LIVE) { const p = (oaViewsLs().pend || {})[me]; if (p && Object.prototype.hasOwnProperty.call(p, key)) return p[key]; }
  const ap = C.D.prefs && C.D.prefs[OA_PREF_AREA];
  return ap && ap[key] != null ? ap[key] : null;
}
/* save views, { key: view | null } (null: back to the default), in one go; a view the same as saved isn't saved again */
function oaSaveViews(C, patch) {
  const ch = {};
  Object.keys(patch).forEach((k) => { const v = patch[k] == null ? null : patch[k]; if (JSON.stringify(oaView(C, k)) !== JSON.stringify(v)) ch[k] = v; });
  const keys = Object.keys(ch);
  if (!keys.length) return;
  const me = oaViewWho(C);
  const put = (m) => { const o = Object.assign({}, m || {}); keys.forEach((k) => { if (ch[k] == null) delete o[k]; else o[k] = ch[k]; }); return o; };
  if (!me) { const ls = oaViewsLs(); ls.anon = put(ls.anon); oaStore(OA_VIEWS_LS, JSON.stringify(ls)); C.bump(); return; }
  if (!LIVE) { C.mutate((D) => { D.prefs = D.prefs || {}; D.prefs[OA_PREF_AREA] = put(D.prefs[OA_PREF_AREA]); }, { quiet: true, allowRo: true }); return; }
  const ls = oaViewsLs();
  ls.pend = Object.assign({}, ls.pend || {});
  ls.pend[me] = Object.assign({}, ls.pend[me] || {}, ch);
  oaStore(OA_VIEWS_LS, JSON.stringify(ls));
  C.D.prefs = Object.assign({}, C.D.prefs || {}, { [OA_PREF_AREA]: put((C.D.prefs || {})[OA_PREF_AREA]) });
  C.bump();
  oaPushViews(C, me);
}
function oaSaveView(C, key, val) { oaSaveViews(C, { [key]: val }); }
/* send what waits for this person, one request at a time; a key the broker has as it was sent stops waiting */
function oaPushViews(C, me) {
  if (C._oaViewsBusy) { C._oaViewsAgain = true; return; }
  const p = (oaViewsLs().pend || {})[me];
  if (!p || !Object.keys(p).length || !C.net || !C.net.loaded) return;
  const sent = JSON.parse(JSON.stringify(p));
  C._oaViewsBusy = true;
  NET.pushPrefs(C, me, sent, OA_PREF_AREA).then((ok) => {
    C._oaViewsBusy = false;
    if (ok) {
      const ls = oaViewsLs(), cur = Object.assign({}, (ls.pend || {})[me] || {});
      Object.keys(sent).forEach((k) => { if (JSON.stringify(cur[k]) === JSON.stringify(sent[k])) delete cur[k]; });
      ls.pend = Object.assign({}, ls.pend || {});
      if (Object.keys(cur).length) ls.pend[me] = cur; else delete ls.pend[me];
      oaStore(OA_VIEWS_LS, JSON.stringify(ls));
      C.bump();
    }
    const again = C._oaViewsAgain;
    C._oaViewsAgain = false;
    if (ok && again) oaPushViews(C, me);
  });
}
/* /prefs answered for the signed-in person (NET): send what this browser still holds for them */
function APP_PREFS_READY(C) { const me = oaViewWho(C); if (me) oaPushViews(C, me); }

/* Sorting by levels (November 18, later): Sort by, Then by and And then by, each a column and its way, [{ k, dir }].
   A saved sort is a list of them, or (saved earlier that day) one key with its way. */
const OA_LEVELS = 3;
const OA_LEVEL_WORD = ['Sort by', 'Then by', 'And then by'];
function oaLevelsOf(v, ok, first, dflt) {
  const raw = Array.isArray(v.sort) ? v.sort : typeof v.sort === 'string' ? [{ k: v.sort, dir: v.dir }] : [];
  const out = [];
  raw.forEach((l) => {
    const k = l && typeof l.k === 'string' ? l.k : '';
    if (k && ok(k) && !out.some((x) => x.k === k) && out.length < OA_LEVELS) out.push({ k: k, dir: l.dir === 'asc' || l.dir === 'desc' ? l.dir : first(k) });
  });
  return out.length ? out : dflt.map((l) => ({ k: l.k, dir: l.dir }));
}
function oaFlip(l) { return { k: l.k, dir: l.dir === 'desc' ? 'asc' : 'desc' }; }
/* a header clicked: alone, its column sorts on its own (clicked again, the other way, any further levels kept); with
   Shift, it joins the sort as the next level, the last of three replaced (clicked again, its other way) */
function oaClickSort(levels, key, first, shift) {
  const at = levels.findIndex((l) => l.k === key);
  if (shift) return at >= 0 ? levels.map((l, i) => (i === at ? oaFlip(l) : l)) : levels.slice(0, OA_LEVELS - 1).concat([{ k: key, dir: first }]);
  return at === 0 ? [oaFlip(levels[0])].concat(levels.slice(1)) : [{ k: key, dir: first }];
}
/* the selects for the levels: one a level, and one more (None) while there are fewer than three; each level's way
   beside it, in words (words(k): [ascending, descending]) */
function oaLevelsVM(levels, opts, first, words, set, kd) {
  const out = [];
  for (let i = 0; i < OA_LEVELS && i <= levels.length; i++) {
    const l = levels[i] || null, before = levels.slice(0, i).map((x) => x.k), w = l ? words(l.k) : null;
    out.push({
      k: kd + '-lv' + i, label: OA_LEVEL_WORD[i], v: l ? l.k : '',
      opts: (i ? [{ v: '', label: 'None' }] : []).concat(opts.filter((o) => before.indexOf(o.v) < 0)),
      on: (e) => {
        const k = oaVal(e);
        if (!k) { if (i) set(levels.slice(0, i)); return; }
        if (opts.every((o) => o.v !== k)) return;
        set(levels.slice(0, i).concat([{ k: k, dir: l && l.k === k ? l.dir : first(k) }], levels.slice(i + 1).filter((x) => x.k !== k)).slice(0, OA_LEVELS));
      },
      dir: l ? { k: kd + '-dir' + i, label: w[l.dir === 'desc' ? 1 : 0], title: 'Change to ' + oaLow(w[l.dir === 'desc' ? 0 : 1]), go: () => set(levels.map((x, j) => (j === i ? oaFlip(x) : x))) } : null
    });
  }
  return out;
}
/* a sortable column's header: its button names it; an arrow says the way it sorts, a small number the level after the
   first, and aria-sort the first level's column */
function oaSortHead(key, label, levels, go, cls) {
  const at = levels.findIndex((l) => l.k === key), l = at >= 0 ? levels[at] : null, down = !!l && l.dir === 'desc';
  return { k: 'srt-' + key, label: label, cls: cls || '', btnCls: 'oa-srt' + (l ? ' on' : ''), on: at === 0, sort: at === 0 ? (down ? 'descending' : 'ascending') : 'none',
    down: down, up: !!l && !down, rank: at > 0 ? String(at + 1) : '', rankTitle: at > 0 ? (at === 1 ? 'Sorted second' : 'Sorted third') : '',
    title: 'Click to sort by it, Shift-click to add it to the sort', go: go };
}
/* Folding (November 18, later): a group's heading folds its rows away. Saved with the view as { all, x }: all, every
   group folded unless listed; else only those listed; each listed by a short hash of its group, so a long name costs
   no more than a short one. Kept below the broker's 1 KB a setting: past half the groups, the list turns around; past
   60, the oldest go. Group by another column unfolds them all. */
const OA_FOLD_MAX = 60;
function oaHash(s) {
  let h = 0x811c9dc5;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
function oaFoldOf(v) { const f = v && v.fold; return f && typeof f === 'object' ? { all: !!f.all, x: Array.isArray(f.x) ? f.x.filter((h) => typeof h === 'string') : [] } : { all: false, x: [] }; }
function oaFolded(fold, k) { const listed = fold.x.indexOf(oaHash(k)) >= 0; return fold.all ? !listed : listed; }
/* fold or unfold a group (groupKeys: the keys of the groups on the page); nothing folded saves as no setting */
function oaFoldFlip(fold, k, groupKeys) {
  const h = oaHash(k), x = fold.x.filter((y) => y !== h);
  if (x.length === fold.x.length) x.push(h);
  let next = { all: fold.all, x: x };
  const hs = groupKeys.map(oaHash);
  if (hs.length && next.x.filter((y) => hs.indexOf(y) >= 0).length * 2 > hs.length) {
    const folded = (y) => (next.all ? next.x.indexOf(y) < 0 : next.x.indexOf(y) >= 0);
    next = { all: !next.all, x: hs.filter((y) => (next.all ? folded(y) : !folded(y))) };
  }
  if (next.x.length > OA_FOLD_MAX) next.x = next.x.slice(-OA_FOLD_MAX);
  return next;
}
/* the groups on screen: each folds and unfolds; Collapse all, or Expand all once all are folded */
function oaFoldVM(groups, fold, save) {
  const keys = groups.map((g) => g.gk), anyOpen = groups.some((g) => !oaFolded(fold, g.gk));
  return {
    groups: groups.map((g) => {
      const shut = oaFolded(fold, g.gk);
      return Object.assign({}, g, { open: !shut, exp: shut ? 'false' : 'true', chevCls: 'oa-chev' + (shut ? ' shut' : ''), rows: shut ? [] : g.rows, toggle: () => save(oaFoldFlip(fold, g.gk, keys)) });
    }),
    all: groups.length ? { label: anyOpen ? 'Collapse all' : 'Expand all', go: () => save(anyOpen ? { all: true, x: [] } : null) } : null
  };
}
function oaWhereOf(C) { return (f) => (f.cancelled ? 'Cancelled' : ORDERS.whereWords(C, f.o).text); }
/* where it is without its date or count, to group by: the step it is at, or its last once done ("Paid") */
function oaStageOf(C) { return (f) => (f.cancelled ? 'Cancelled' : ORDERS.whereWords(C, f.o).stage); }
function oaObjNamer(ctx) { return (id) => { const o = (ctx.P.objectives || []).find((x) => x.id === id); return o ? o.statement || o.id : ''; }; }
function oaSavedWords(C) { return oaViewWho(C) ? 'Saved to your account, for your next visit.' : 'Saved in this browser. Sign in to the Hub to keep it on every device.'; }

/* Ordered and shipped's sorting and grouping (November 18): any column sorts, by its header or Sort by, with Then by
   for ties; Group by puts the orders under a heading per customer, type, where it is, month ordered or held to,
   firmness, or the objective that took or delivers them. [key, label, kind, first way, the footer's words, the
   button's] */
const OA_TB_SORTS = [
  ['date', 'Order date', 'date', 'desc', ['oldest first', 'newest first'], ['Oldest first', 'Newest first']],
  ['no', 'PO number', 'text', 'asc', ['by PO number, A to Z', 'by PO number, Z to A'], ['A to Z', 'Z to A']],
  ['customer', 'Customer', 'text', 'asc', ['by customer, A to Z', 'by customer, Z to A'], ['A to Z', 'Z to A']],
  ['what', 'What’s ordered', 'text', 'asc', ['by what’s ordered, A to Z', 'by what’s ordered, Z to A'], ['A to Z', 'Z to A']],
  ['value', 'Value', 'money', 'desc', ['smallest first', 'largest first'], ['Smallest first', 'Largest first']],
  ['shipped', 'Shipped', 'num', 'asc', ['least shipped first', 'most shipped first'], ['Least shipped first', 'Most shipped first']],
  ['held', 'Held to', 'date', 'asc', ['by the date held to, earliest first', 'by the date held to, latest first'], ['Earliest first', 'Latest first']],
  ['where', 'Where it is', 'text', 'asc', ['by where it is, A to Z', 'by where it is, Z to A'], ['A to Z', 'Z to A']]];
const OA_TB_GROUPS = [['', 'None'], ['customer', 'Customer'], ['kind', 'Type'], ['where', 'Where it is'], ['month', 'Month ordered'], ['heldMonth', 'Month held to'],
  ['firmness', 'Firmness'], ['takenBy', 'Taken by'], ['deliveredBy', 'Delivered by']];
const OA_TB_DEFAULT = [{ k: 'date', dir: 'desc' }];
function oaTbSort(k) { return OA_TB_SORTS.find((x) => x[0] === k) || OA_TB_SORTS[0]; }
/* a sort this person can't use (by value, without money) is left out; none left, the default, its way too */
function oaTableView(C, money) {
  const v = oaView(C, 'table') || {};
  const ok = (k) => OA_TB_SORTS.some((x) => x[0] === k && (money || k !== 'value'));
  const group = OA_TB_GROUPS.some((x) => x[0] === v.group) ? v.group : '';
  return { sort: oaLevelsOf(v, ok, (k) => oaTbSort(k)[3], OA_TB_DEFAULT), group: group, fold: group ? oaFoldOf(v) : oaFoldOf(null) };
}
function oaSaveTableView(C, v) {
  const out = {};
  if (JSON.stringify(v.sort) !== JSON.stringify(OA_TB_DEFAULT)) out.sort = v.sort;
  if (v.group) out.group = v.group;
  if (v.group && v.fold && (v.fold.all || v.fold.x.length)) out.fold = { all: v.fold.all, x: v.fold.x };
  oaSaveView(C, 'table', Object.keys(out).length ? out : null);
}
/* the orders under their headings, each heading's rows as the table sorts them; a heading by a sorted column's own
   (customer, month ordered or held to, where it is) runs that level's way, types in their usual order, the rest A
   to Z; where it is by the step an order is at ("Paid", not "Paid Apr 3") */
function oaTableGroups(C, ctx, list, rows, view) {
  const g = view.group, objName = oaObjNamer(ctx);
  const val = { customer: (f) => f.customer, kind: (f) => f.kind, where: oaStageOf(C), month: (f) => F.iso(f.received), heldMonth: (f) => F.iso(f.held),
    firmness: (f) => OA_FIRM[f.o.firmness] || '', takenBy: (f) => objName(f.o.salesObjectiveId), deliveredBy: (f) => objName(f.o.deliveringObjectiveId) }[g];
  const own = view.sort.find((l) => l.k === { customer: 'customer', month: 'date', heldMonth: 'held', where: 'where' }[g]);
  let gs = ORD.groupBy(list, val, g === 'month' || g === 'heldMonth' ? 'date' : 'text', own ? own.dir : 'asc');
  if (g === 'kind') { const at = (k) => (OA_KINDS.indexOf(k) < 0 ? OA_KINDS.length : OA_KINDS.indexOf(k)); gs = gs.slice().sort((a, b) => at(a.k) - at(b.k)); }
  const blank = { customer: 'No customer', month: 'No order date', heldMonth: 'No date yet', firmness: 'No firmness', takenBy: 'No objective', deliveredBy: 'No objective' }[g];
  const byId = {};
  rows.forEach((r) => { byId[r.id] = r; });
  return gs.map((x, i) => {
    const live = x.items.filter((f) => !f.cancelled), off = x.items.length - live.length;
    return {
      k: 'oa-g:' + i, gk: x.k, label: g === 'kind' ? oaKindWord(x.k) : x.k === '' && blank ? blank : x.label, span: rows.length ? rows[0].span : 1,
      sub: F.plural(live.length, 'order') + (off ? ', ' + off + ' cancelled' : '') + (ctx.money ? ' · ' + ORD.money(live.reduce((a, f) => a + f.value, 0)) : ''),
      rows: x.items.map((f) => byId[f.id]).filter(Boolean)
    };
  });
}
/* the footer: how many, and how they're sorted ("newest first, then by customer, A to Z") */
function oaTbFoot(total, shownN, groupsN, view) {
  const lv = view.sort, s = oaTbSort(lv[0].k), words = s[4][lv[0].dir === 'desc' ? 1 : 0];
  const more = lv.slice(1).map((l) => ', then ' + oaTbSort(l.k)[4][l.dir === 'desc' ? 1 : 0]).join('');
  if (groupsN) return F.plural(total, 'order') + ' in ' + F.plural(groupsN, 'group') + ', ' + words + more + ' in each';
  if (total > shownN) return lv.length === 1 && (s[0] === 'date' || s[0] === 'value') ? 'Showing the ' + shownN + ' ' + words.replace(/ first$/, '') + ' of ' + total : 'Showing the first ' + shownN + ' of ' + total + ', ' + words + more;
  return F.plural(total, 'order') + ', ' + words + more;
}

/* ------------------------------------------------------------- Ordered and shipped (board 6.4) */
function oaShowOf(f, show) { return show === 'open' ? !f.cancelled && f.open : show === 'shipped' ? !f.cancelled && f.complete : show === 'cancelled' ? f.cancelled : true; }
function oaFiltered(C, ctx, skip) {
  const S = C.state, txt = String(S.oa_text || '').trim().toLowerCase(), cust = String(S.oa_cust || '').toLowerCase();
  return ctx.inPer.filter((f) => {
    if (skip !== 'show' && !oaShowOf(f, S.oa_show || 'all')) return false;
    if (skip !== 'kind' && S.oa_tkind != null && !(S.oa_tkind === '' ? f.lines.some((x) => !x.kind) : f.lines.some((x) => x.kind === S.oa_tkind))) return false;
    if (cust && f.customer.toLowerCase() !== cust) return false;
    if (txt && ORD.findText(f.o).indexOf(txt) < 0 && !f.lines.some((x) => ORD.lineName(ctx.P, x.l).toLowerCase().indexOf(txt) >= 0)) return false;
    return true;
  });
}
function oaTableVM(C, ctx) {
  const S = C.state, money = ctx.money;
  const rows0 = oaFiltered(C, ctx);
  /* Select (November 18): the CTO and the CEO pick orders to delete, a row at a time or every one the filters show;
     an order picked stays picked while the filters change, and one gone drops out */
  const admin = typeof ORDERS !== 'undefined' && ORDERS.canDelete(C) && !ctx.ro, picking = admin && !!S.oa_pick;
  const pk = {};
  if (picking) Object.keys(S.oa_picked || {}).forEach((id) => { if (S.oa_picked[id] && ctx.doc && ctx.doc.orders && ctx.doc.orders[id]) pk[id] = 1; });
  const pickedIds = Object.keys(pk), inView = rows0.filter((f) => pk[f.id]).length, allIn = rows0.length > 0 && inView === rows0.length;
  /* sorting, by up to three levels, and grouping (November 18), saved to the person's account; ties by PO number, the
     first level's way */
  const view = oaTableView(C, money), whereOf = oaWhereOf(C);
  const sval = { date: (f) => F.iso(f.received), no: (f) => f.label, customer: (f) => f.customer, what: (f) => oaWhat(ctx.P, f).name, value: (f) => f.value,
    shipped: (f) => (f.cancelled || !(f.units > 0) ? '' : f.unitsShipped / f.units), held: (f) => F.iso(f.held), where: whereOf };
  const sorted = ORD.sortByAll(rows0.slice().sort((a, b) => (a.no || 0) - (b.no || 0)), view.sort.map((l) => ({ val: sval[l.k], kind: oaTbSort(l.k)[2], dir: l.dir })));
  const grouped = !!view.group;
  const shown = grouped || S.oa_all ? sorted : sorted.slice(0, OA_ROWS);
  const forShow = oaFiltered(C, ctx, 'show'), forKind = oaFiltered(C, ctx, 'kind');
  const live = rows0.filter((f) => !f.cancelled), value = live.reduce((a, f) => a + f.value, 0), shipped = live.reduce((a, f) => a + f.shippedValue, 0);
  const kinds = OA_KINDS.concat(ctx.inPer.some((f) => f.lines.some((x) => !x.kind)) ? [''] : []);
  const custs = [];
  ctx.inPer.forEach((f) => { if (f.customer && !custs.some((c) => c.toLowerCase() === f.customer.toLowerCase())) custs.push(f.customer); });
  custs.sort((a, b) => a.localeCompare(b));
  const setView = (patch) => oaSaveTableView(C, Object.assign({}, view, patch));
  const sortBtn = (key, label, cls) => oaSortHead(key, label, view.sort, (e) => setView({ sort: oaClickSort(view.sort, key, oaTbSort(key)[3], !!(e && e.shiftKey)) }), cls);
  const rowVMs = shown.map((f) => oaRow(C, ctx, f, { where: 'tb', pick: picking ? pk : null }));
  const fv = grouped ? oaFoldVM(oaTableGroups(C, ctx, shown, rowVMs, view), view.fold, (f) => setView({ fold: f })) : { groups: [], all: null };
  const groups = fv.groups;
  const levels = oaLevelsVM(view.sort, OA_TB_SORTS.filter((x) => money || x[0] !== 'value').map((x) => ({ v: x[0], label: x[1] })), (k) => oaTbSort(k)[3], (k) => oaTbSort(k)[5],
    (lv) => setView({ sort: lv }), 'tb');
  return {
    text: S.oa_text || '', onText: (e) => C.setState({ oa_text: oaVal(e), oa_all: false }), textKey: (e) => { if (e && e.key === 'Escape') C.setState({ oa_text: '' }); },
    shows: OA_SHOWS.map((x) => ({ k: 'sh-' + x[0], label: x[1] + ' ' + forShow.filter((f) => oaShowOf(f, x[0])).length, on: (S.oa_show || 'all') === x[0] ? 'true' : 'false', pick: () => C.setState({ oa_show: x[0], oa_all: false }) })),
    chips: [{ k: 'ch-all', label: 'All types', n: String(forKind.length), cls: 'chip' + (S.oa_tkind == null ? ' on' : ''), on: S.oa_tkind == null ? 'true' : 'false', swCls: '', hasSw: false, pick: () => C.setState({ oa_tkind: null, oa_all: false }) }]
      .concat(kinds.map((k) => ({ k: 'ch-' + (k || 'none'), label: oaKindWord(k), n: String(forKind.filter((f) => (k ? f.lines.some((x) => x.kind === k) : f.lines.some((x) => !x.kind))).length),
        cls: 'chip' + (S.oa_tkind === k ? ' on' : ''), on: S.oa_tkind === k ? 'true' : 'false', swCls: 'oa-sw ' + OA_TY[k], hasSw: true, pick: () => C.setState({ oa_tkind: S.oa_tkind === k ? null : k, oa_all: false }) }))),
    cust: { v: S.oa_cust || '', opts: [{ v: '', label: 'All customers' }].concat(custs.map((c) => ({ v: c, label: c }))), on: (e) => C.setState({ oa_cust: oaVal(e), oa_all: false }) },
    sum: [{ k: 'sm-n', a: '', b: F.plural(live.length, 'order'), c: rows0.length > live.length ? ', ' + (rows0.length - live.length) + ' cancelled and not counted' : '' }]
      .concat(money ? [{ k: 'sm-v', a: 'Ordered ', b: ORD.money(value), c: '' }, { k: 'sm-s', a: 'Shipped ', b: ORD.money(shipped), c: '' }, { k: 'sm-t', a: 'To ship ', b: ORD.money(value - shipped), c: '' }]
        : [{ k: 'sm-c', a: '', b: String(live.filter((f) => f.complete).length), c: ' shipped complete' }])
      .concat([{ k: 'sm-o', a: '', b: String(live.filter((f) => f.open).length), c: ' open' }]),
    money: money, sortDate: sortBtn('date', 'Ordered'), sortValue: sortBtn('value', 'Value', 'r'),
    heads: [sortBtn('no', 'Order'), sortBtn('what', 'What’s ordered'), sortBtn('date', 'Ordered')].concat(money ? [sortBtn('value', 'Value', 'r')] : [],
      [sortBtn('shipped', 'Shipped'), sortBtn('held', 'Held to'), sortBtn('where', 'Where it is')]),
    levels: levels, sortBy: levels[0], dir: levels[0].dir,
    groupBy: { v: view.group, opts: OA_TB_GROUPS.map((x) => ({ v: x[0], label: x[1] })), on: (e) => setView({ group: oaVal(e), fold: null }) }, foldAll: fv.all,
    rows: grouped ? groups.reduce((a, g) => a.concat(g.rows), []) : rowVMs, flat: grouped ? [] : rowVMs, groups: groups, hasRows: shown.length > 0, noRows: !shown.length,
    canPick: admin, pickLabel: picking ? 'Done' : 'Select', pickAria: picking ? 'Done selecting orders' : 'Select orders to delete', pickPressed: picking ? 'true' : 'false',
    togglePick: () => C.setState({ oa_pick: !picking, oa_picked: {} }),
    pick: picking ? {
      all: allIn, allAria: 'Select all ' + F.plural(rows0.length, 'order') + ' the filters show',
      onAll: (e) => {
        const on = oaChecked(e, !allIn), m = Object.assign({}, C.state.oa_picked || {});
        rows0.forEach((f) => { if (on) m[f.id] = 1; else delete m[f.id]; });
        C.setState({ oa_picked: m });
      },
      words: pickedIds.length ? F.plural(pickedIds.length, 'order') + ' selected' + (inView < pickedIds.length ? ', ' + (pickedIds.length - inView) + ' of them not shown by the filters' : '')
        + (money ? ' · ' + ORD.money(pickedIds.reduce((a, id) => a + ORD.value(ctx.doc.orders[id]), 0)) : '') : 'Tick the orders to delete, or the box at the top for every one the filters show.',
      has: pickedIds.length > 0, clear: () => C.setState({ oa_picked: {} }),
      delLabel: pickedIds.length === 1 ? 'Delete 1 order' : 'Delete ' + pickedIds.length + ' orders', del: () => ORDERS.openDelete(C, pickedIds)
    } : null,
    noRowsText: !ctx.inPer.length ? (ctx.per.start == null ? 'No orders yet.' : 'No orders received in this period.') : 'No order matches these filters.',
    clear: () => C.setState({ oa_show: 'all', oa_tkind: null, oa_cust: '', oa_text: '', oa_all: false }), canClear: (S.oa_show || 'all') !== 'all' || S.oa_tkind != null || !!S.oa_cust || !!String(S.oa_text || '').trim(),
    foot: oaTbFoot(sorted.length, shown.length, groups.length, view),
    more: sorted.length > shown.length ? { label: 'Show all ' + sorted.length, go: () => C.setState({ oa_all: true }) } : null,
    exportCsv: () => C.openSheet('oa.export', {}, {}), canExport: rows0.length > 0,
    importCsv: () => oaImportOpen(C), canImport: ctx.canImport && !ctx.ro
  };
}

/* ------------------------------------------------------------- Ship Out Samples (November 18)
   Decided (Corey, November 18): another page of the Orders app that holds everything Export CSV writes, a row per
   order line (ORD.gridOf), where each person picks the columns shown (Columns), sorts by any column (its header or
   Sort by) and groups by any column (a date by its month), with Show, Find and the period to pick the orders; all but
   Find and the period saved to their account (oaView 'ship', the columns 'shipCols'). The columns are every order's,
   so they stay put while the filters change the rows. The first column shown opens the line's order. Later the same
   day: the columns in the order they're put in (Columns: drag, or the arrows), up to three sort levels, and group
   headings that fold. */
const OA_SHIP_DEFAULT = { cols: ['po', 'customer', 'product', 'qty', 'unit', 'shipped', 'heldTo', 'firmness', 'where', 'shippedOn', 'carrier', 'tracking'], sort: [{ k: 'heldTo', dir: 'asc' }], show: 'open' };
const OA_SHIP_DESC = ['receivedOn', 'unitPrice', 'lineValue', 'shippedValue'];   // sorted newest or largest first when picked
const OA_SHIP_ROWS = 50;   // the lines shown until Show all, ungrouped
const OA_COLS_MAX = 1000;   // the columns' own setting, under the broker's 1 KB (every column today: about 870)
const OA_PARTS = [['order', 'The order'], ['ship', 'Shipping'], ['money', 'Money'], ['tech', 'Its technical update']];
function oaShipFirst(key) { return OA_SHIP_DESC.indexOf(key) >= 0 ? 'desc' : 'asc'; }
/* the view as saved: the columns from shipCols (the keys shown, in order, or { hide }), or, saved earlier on November
   18, from 'ship' itself (cols in the export's order, or hide) */
function oaShipView(C) {
  const v = oaView(C, 'ship') || {}, c = oaView(C, 'shipCols');
  const keys = (a) => (Array.isArray(a) ? a.filter((x, i) => typeof x === 'string' && x && a.indexOf(x) === i) : null);
  const obj = c && typeof c === 'object' && !Array.isArray(c);
  const order = c ? keys(c) : keys(v.cols), hide = order ? null : obj ? keys(c.hide) : c ? null : keys(v.hide);
  const group = typeof v.group === 'string' ? v.group : '';
  return { order: order, hide: hide, legacy: !!(v.cols || v.hide), sort: oaLevelsOf(v, () => true, oaShipFirst, OA_SHIP_DEFAULT.sort), group: group,
    fold: group ? oaFoldOf(v) : oaFoldOf(null), show: OA_SHOWS.some((x) => x[0] === v.show) ? v.show : OA_SHIP_DEFAULT.show };
}
/* the keys of the columns shown, in the order chosen (by default the export's); never none */
function oaShipShown(view, cols) {
  const keys = cols.map((c) => c.key);
  const on = view.order ? view.order.filter((k) => keys.indexOf(k) >= 0) : view.hide ? keys.filter((k) => view.hide.indexOf(k) < 0) : OA_SHIP_DEFAULT.cols.filter((k) => keys.indexOf(k) >= 0);
  return on.length ? on : keys.slice(0, 1);
}
/* the columns' setting for the keys shown: none for the default; the keys in order, a column not here now (a type no
   order has any more) kept at the end; past OA_COLS_MAX characters, the keys hidden (the export's order then) */
function oaShipColsVal(on, cur, cols) {
  const keys = cols.map((c) => c.key), dflt = OA_SHIP_DEFAULT.cols.filter((k) => keys.indexOf(k) >= 0);
  if (JSON.stringify(on) === JSON.stringify(dflt)) return null;
  const list = on.concat((cur.order || []).filter((k) => keys.indexOf(k) < 0 && on.indexOf(k) < 0));
  if (JSON.stringify(list).length <= OA_COLS_MAX) return list;
  return { hide: keys.filter((k) => on.indexOf(k) < 0).concat((cur.hide || []).filter((k) => keys.indexOf(k) < 0)) };
}
/* save the view with patch ({ on: [keys shown] } for the columns), only what differs from the default; a view saved
   earlier on November 18 moves its columns to their own setting */
function oaSaveShip(C, patch, cols) {
  const cur = oaShipView(C), v = Object.assign({}, cur, patch), out = {}, save = {};
  if (JSON.stringify(v.sort) !== JSON.stringify(OA_SHIP_DEFAULT.sort)) out.sort = v.sort;
  if (v.group) out.group = v.group;
  if (v.group && v.fold && (v.fold.all || v.fold.x.length)) out.fold = { all: v.fold.all, x: v.fold.x };
  if (v.show !== OA_SHIP_DEFAULT.show) out.show = v.show;
  save.ship = Object.keys(out).length ? out : null;
  if (patch.on || cur.legacy) save.shipCols = oaShipColsVal(patch.on || oaShipShown(cur, cols), cur, cols);
  oaSaveViews(C, save);
}
/* every order's columns, for this person (money or not) */
function oaShipCols(C, ctx) { return ORD.gridOf([], ctx.P, { money: ctx.money, colsOf: ctx.all }).cols; }
const OA_DIR_WORDS = { date: ['Earliest first', 'Latest first'], num: ['Smallest first', 'Largest first'], money: ['Smallest first', 'Largest first'], text: ['A to Z', 'Z to A'] };
function oaShipDirWords(col) { return col.key === 'receivedOn' ? ['Oldest first', 'Newest first'] : OA_DIR_WORDS[col.kind] || OA_DIR_WORDS.text; }
/* a cell as it reads: dates and amounts as the app writes them; blank stays blank */
function oaCellText(v, col, today) {
  if (v == null || String(v).trim() === '') return '';
  if (col.kind === 'date') { const d = F.fromIso(String(v)); return d == null ? String(v) : F.dayAuto(d, today); }
  if (col.kind === 'money' && isFinite(Number(v))) return ORD.money(Number(v));
  if (col.kind === 'num' && isFinite(Number(v))) return oaN(Number(v));
  if (col.kind === 'rich') return ORD.richPlain(v);   // rich notes (November 19): their words, in one line
  if (col.kind === 'names') return ORD.snShow(v);   // serial numbers (November 19): each run as CT-1 thru CT-10
  return String(v);
}
/* a box's rows, enough to show all its text (about 46 characters a row), from min to 14 */
function oaRows(v, min) {
  const n = String(v == null ? '' : v).split('\n').reduce((a, ln) => a + Math.max(1, Math.ceil(ln.length / 46)), 0);
  return Math.max(min, Math.min(14, n));
}
function oaShipVM(C, ctx) {
  const S = C.state, view = oaShipView(C), today = ctx.today;
  const txt = String(S.oa_stext || '').trim().toLowerCase();
  const found = ctx.inPer.filter((f) => !txt || ORD.findText(f.o).indexOf(txt) >= 0 || f.lines.some((x) => ORD.lineName(ctx.P, x.l).toLowerCase().indexOf(txt) >= 0));
  const fs = found.filter((f) => oaShowOf(f, view.show)).sort((a, b) => (a.no || 0) - (b.no || 0));
  const g = ORD.gridOf(fs, ctx.P, { money: ctx.money, objName: oaObjNamer(ctx), status: oaWhereOf(C), colsOf: ctx.all });
  const cols = g.cols, keys = cols.map((c) => c.key), at = (k) => keys.indexOf(k), colOf = (k) => cols[at(k)];
  const on = oaShipShown(view, cols), shownCols = on.map(colOf);
  /* the levels saved whose columns are here; none, the default's, else the first column's */
  let levels = view.sort.filter((l) => at(l.k) >= 0);
  if (!levels.length) levels = OA_SHIP_DEFAULT.sort.filter((l) => at(l.k) >= 0);
  if (!levels.length) levels = [{ k: keys[0], dir: oaShipFirst(keys[0]) }];
  const sorted = ORD.sortByAll(g.rows, levels.map((l) => ({ val: (r) => r.cells[at(l.k)], kind: colOf(l.k).kind, dir: l.dir })));
  const groupCol = view.group && at(view.group) >= 0 ? colOf(view.group) : null;
  const shown = groupCol || S.oa_sall ? sorted : sorted.slice(0, OA_SHIP_ROWS);
  const save = (patch) => oaSaveShip(C, patch, cols);
  /* cells changed in place (November 19): those the person may change, as the order's sheets would (ORDERS.cellOf) */
  let editable = 0;
  const rowVM = (r) => {
    const ln = r.f.lines[r.line] || null, lineId = ln ? ln.id : '', where = r.cells[0] + ', line ' + (r.line + 1);
    return {
      k: 'oa-s:' + r.key, id: r.id, cls: [OA_TY[(ln || {}).kind || ''], r.f.cancelled ? 'off' : ''].filter(Boolean).join(' '),
      open: () => ORDERS.open(C, r.id), openAria: 'Open ' + where,
      cells: shownCols.map((c) => {
        const raw = r.cells[at(c.key)], t = oaCellText(raw, c, today), ck = r.key + '|' + c.key;
        const long = t.length > 40 || (c.kind === 'rich' && ORD.richHas(raw));   // shown in two lines, in full when clicked (November 19)
        const ce = ORDERS.cellOf(C, r.id, lineId, c.key, S.oa_fix), cur = ce && S.oa_cell && S.oa_cell.k === ck ? S.oa_cell : null;
        const xo = !ce && long && S.oa_xcell === ck;
        if (ce) editable++;
        return {
          k: 'c-' + c.key, dk: 'oa-c:' + ck, t: t, title: long && !xo ? t : '',
          cls: (c.kind === 'num' || c.kind === 'money' ? 'num r' : c.kind === 'date' ? 'num' : '') + (long ? ' wr' : '') + (ce ? ' ed' : '') + (cur ? ' editing' : '') + (xo ? ' open' : ''),
          plain: !ce && !long, edit: ce && !cur ? { aria: 'Change ' + c.label + ': ' + where + (t ? ', now ' + t : ''), go: () => oaCellStart(C, ck, r.id, lineId, c, raw, ce) } : null,
          ed: cur ? oaCellEd(C, cur, ce, c.label + ': ' + where) : null,
          x: !ce && long && !xo ? { go: () => { C.setState({ oa_xcell: ck }); oaRefocus('[data-k="oa-c:' + ck + '"] .oa-cxl'); oaReveal('[data-k="oa-c:' + ck + '"]'); } } : null,
          xv: xo ? { rich: c.kind === 'rich' ? ORDERS.richVM(raw) : null, flat: c.kind !== 'rich', aria: 'Show less of ' + c.label + ': ' + where,
            go: () => { C.setState({ oa_xcell: '' }); oaRefocus('[data-k="oa-c:' + ck + '"] .oa-cx'); },
            key: (e) => { if (e && e.key === 'Escape') { if (e.preventDefault) e.preventDefault(); C.setState({ oa_xcell: '' }); oaRefocus('[data-k="oa-c:' + ck + '"] .oa-cx'); } } } : null
        };
      })
    };
  };
  /* where it is by the step a line's order is at; types in their usual order; the groups of a sorted column its way */
  const stage = oaStageOf(C), gval = groupCol && groupCol.key === 'where' ? (r) => stage(r.f) : (r) => r.cells[at(groupCol ? groupCol.key : '')];
  const own = groupCol ? levels.find((l) => l.k === groupCol.key) : null;
  let gs = groupCol ? ORD.groupBy(shown, gval, groupCol.kind, own ? own.dir : 'asc') : [];
  if (groupCol && groupCol.key === 'kind') { const tw = OA_KINDS.map((k) => ORD.KIND_WORD[k]), ix = (x) => (tw.indexOf(x.label) < 0 ? tw.length : tw.indexOf(x.label)); gs = gs.slice().sort((a, b) => ix(a) - ix(b)); }
  const fv = oaFoldVM(gs.map((x, i) => ({
    k: 'oa-sg:' + i, by: groupCol.key, gk: x.k, label: x.label, span: shownCols.length + 1,   // by: the column grouped by (data-hid, help's exercises)
    sub: F.plural(x.items.length, 'line') + (x.items.length > 1 ? ' in ' + F.plural(x.items.map((r) => r.id).filter((id, j, a) => a.indexOf(id) === j).length, 'order') : ''),
    rows: x.items.map(rowVM)
  })), view.fold, (f) => save({ fold: f }));
  const groups = fv.groups;
  const flat = groupCol ? [] : shown.map(rowVM);
  const canEdit = editable > 0;
  const orders = (rs) => rs.map((r) => r.id).filter((id, j, a) => a.indexOf(id) === j).length;
  const wordsOf = (l) => 'by ' + oaLow(colOf(l.k).label) + ', ' + oaShipDirWords(colOf(l.k))[l.dir === 'desc' ? 1 : 0].replace(/^[A-Z][a-z]/, (m) => m.toLowerCase());
  const words = levels.map((l, i) => (i ? 'then ' : '') + wordsOf(l)).join(', ');
  const lvs = oaLevelsVM(levels, cols.map((c) => ({ v: c.key, label: c.label })), oaShipFirst, (k) => oaShipDirWords(colOf(k)), (lv) => save({ sort: lv }), 'sp');
  return {
    text: S.oa_stext || '', onText: (e) => C.setState({ oa_stext: oaVal(e), oa_sall: false }), textKey: (e) => { if (e && e.key === 'Escape') C.setState({ oa_stext: '' }); },
    shows: OA_SHOWS.map((x) => ({ k: 'ss-' + x[0], label: x[1] + ' ' + found.filter((f) => oaShowOf(f, x[0])).length, on: view.show === x[0] ? 'true' : 'false', pick: () => { C.setState({ oa_sall: false }); save({ show: x[0] }); } })),
    lines: F.plural(sorted.length, 'line'), linesSub: sorted.length ? ' in ' + F.plural(orders(sorted), 'order') : '',
    head: shownCols.map((c) => oaSortHead(c.key, c.label, levels, (e) => save({ sort: oaClickSort(levels, c.key, oaShipFirst(c.key), !!(e && e.shiftKey)) }), c.kind === 'num' || c.kind === 'money' ? 'r' : '')),
    levels: lvs, sortBy: lvs[0], dir: lvs[0].dir,
    groupBy: { v: groupCol ? groupCol.key : '', opts: [{ v: '', label: 'None' }].concat(cols.map((c) => ({ v: c.key, label: c.label }))), on: (e) => save({ group: oaVal(e), fold: null }) },
    foldAll: groupCol ? fv.all : null,
    openCols: () => C.openSheet('oa.cols', {}, {}), colsLabel: 'Columns', colsCount: on.length + ' of ' + cols.length + ' columns shown',
    editHint: canEdit && !S.oa_fix ? 'Click a cell to change it, where you may.' : '',
    /* correcting completed orders (November 19): the CTO and the CEO, the reason asked once */
    fixBtn: ORDERS.canDelete(C) && !S.oa_fix ? { label: 'Correct completed orders', go: () => C.openSheet('oa.fix', {}, { why: '' }) } : null,
    fixing: S.oa_fix && ORDERS.canDelete(C) ? { why: 'Why: ' + S.oa_fix.why, text: 'Correcting completed orders: their cells change in place, dates too. Each change goes in the order’s history with why, and in Settings › Corrections.',
      change: () => C.openSheet('oa.fix', {}, { why: S.oa_fix.why }), done: () => C.setState({ oa_fix: null, oa_cell: null }) } : null,
    flat: flat, groups: groups, rows: groupCol ? groups.reduce((a, x) => a.concat(x.rows), []) : flat, hasRows: shown.length > 0, noRows: !shown.length,
    noRowsText: !ctx.inPer.length ? (ctx.per.start == null ? 'No orders yet.' : 'No orders received in this period.') : 'No order line matches these filters.',
    foot: groupCol ? F.plural(sorted.length, 'line') + ' in ' + F.plural(groups.length, 'group') + ', ' + words + ' in each'
      : sorted.length > shown.length ? 'Showing the first ' + shown.length + ' of ' + sorted.length + ' lines, ' + words : F.plural(sorted.length, 'line') + ', ' + words,
    more: !groupCol && sorted.length > shown.length ? { label: 'Show all ' + sorted.length, go: () => C.setState({ oa_sall: true }) } : null,
    saved: oaSavedWords(C)
  };
}
/* a cell changed in place (November 19): click it for an input (a list for firmness, a date picker for dates); Enter or
   leaving it saves, Escape puts it back; a change the order's rules refuse is said beside it and nothing is saved */
function oaRefocus(sel) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  setTimeout(() => { try { const el = document.querySelector(sel); if (el && typeof el.focus === 'function') el.focus(); } catch (e) { /* nothing to focus */ } }, 0);
}
// A cell grown wider or taller than the table's edge or the window's is scrolled into sight; focus alone shows only the caret.
function oaReveal(sel) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  setTimeout(() => { try { const el = document.querySelector(sel); if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* nothing to show */ } }, 0);
}
function oaCellStart(C, ck, id, lineId, col, raw, ce) {
  const v = ce.type === 'choice' ? String(raw || '').toLowerCase() : col.kind === 'names' ? ORD.snShow(raw) : raw == null ? '' : String(raw);   // Need, Want, Tentative, ASAP: their keys; names as shown
  if (C._richSel) delete C._richSel['oa-cell'];   // a new box: nowhere selected in it yet
  C.setState({ oa_cell: { k: ck, id: id, line: lineId, key: col.key, v: v, init: v, err: '' } });
  oaReveal('[data-k="oa-c:' + ck + '"]');
}
function oaCellSave(C, ck, blur) {
  const cur = C.state.oa_cell;
  if (!cur || cur.k !== ck) return;
  const back = () => { C.setState({ oa_cell: null }); oaRefocus('[data-k="oa-c:' + ck + '"] button'); };
  const rich = cur.key === 'techNotes', v = rich ? String(cur.v) : String(cur.v).replace(/\s*\n\s*/g, ' ');   // one line, but a note's own lines
  if (v.trim() === String(cur.init).trim()) { back(); return; }
  const err = ORDERS.setCell(C, cur.id, cur.line, cur.key, v, C.state.oa_fix);
  if (!err) { back(); return; }
  C.setState({ oa_cell: Object.assign({}, C.state.oa_cell || cur, { err: err }) });
  if (blur) C.toast('Not saved: ' + err, 'bad');
}
/* focus going to one of the box's own buttons: not leaving it */
function oaInEd(el) { return !!(el && typeof el.closest === 'function' && el.closest('.oa-ced')); }
function oaCellEd(C, cur, ce, label) {
  const ck = cur.k, set = (v) => C.setState({ oa_cell: Object.assign({}, C.state.oa_cell || cur, { v: v, err: '' }) });
  const isSel = ce.type === 'choice', isTa = ce.type === 'text', isRich = ce.type === 'rich';
  /* rich notes (November 19): Bold, Italic and the lists by buttons or keys; Enter a new line (going on with a list),
     Ctrl/Cmd+Enter or leaving the cell saves */
  const rt = isRich ? ORDERS.richEd(C, 'oa-cell', cur.v, set, (e) => { if (!oaInEd(e && e.relatedTarget)) oaCellSave(C, ck, true); }) : null;
  return {
    aria: label, v: cur.v, err: cur.err || '', bad: cur.err ? 'true' : 'false', hint: ce.hint || '', note: ce.note || '', desc: ce.note ? 'oa-cnote' : '',
    isSel: isSel, isIn: !isSel && !isTa && !isRich, isTa: isTa, isRich: isRich, rows: oaRows(cur.v, isRich ? 3 : 1), rt: rt, opts: ce.opts || [],
    inType: ce.type === 'date' ? 'date' : 'text', mode: ce.type === 'num' || ce.type === 'money' ? 'decimal' : 'text',
    on: (e) => { if (rt) rt.seen(e); set(oaVal(e)); },
    pick: (e) => { set(oaVal(e)); oaCellSave(C, ck, false); },
    key: (e) => {
      if (!e) return;
      if (e.key === 'Escape') {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        C.setState({ oa_cell: null });
        oaRefocus('[data-k="oa-c:' + ck + '"] button');
      } else if (e.key === 'Enter' && (!isRich || e.ctrlKey || e.metaKey)) { if (e.preventDefault) e.preventDefault(); oaCellSave(C, ck, false); }
      else if (rt) rt.keys(e);
    },
    saysKeys: isRich ? 'Ctrl+Enter or Cmd+Enter saves, as does leaving the cell; Esc cancels.' : '',
    done: (e) => { if (rt && oaInEd(e && e.relatedTarget)) { rt.seen(e); return; } oaCellSave(C, ck, true); }
  };
}
/* Columns: the ones shown, in their order, to move (drag, or the arrows) or hide; then every column by the part of the
   order it tells, a tick to show it (at the end) or hide it; a change applies at once and is saved */
function oaColDragEnd(C) { C._oaColDrag = ''; if (C.state.oa_cdrag || C.state.oa_chot) C.setState({ oa_cdrag: '', oa_chot: '' }); }
function oaColsVM(C, ctx) {
  const cols = oaShipCols(C, ctx), keys = cols.map((c) => c.key), on = oaShipShown(oaShipView(C), cols);
  const nameOf = (k) => (cols.find((c) => c.key === k) || { label: k }).label;
  const set = (next) => oaSaveShip(C, { on: next }, cols);
  const now = () => oaShipShown(oaShipView(C), cols);
  /* k into place i of the list without it */
  const move = (k, i) => { const a = now().filter((x) => x !== k); a.splice(Math.max(0, Math.min(a.length, i)), 0, k); set(a); };
  const dflt = keys.filter((k) => OA_SHIP_DEFAULT.cols.indexOf(k) >= 0), S = C.state;
  return {
    title: 'Columns', sub: 'Ship Out Samples · ' + on.length + ' of ' + cols.length + ' shown. ' + oaSavedWords(C),
    order: on.map((k, i) => ({
      k: 'co-' + k, n: String(i + 1), label: nameOf(k), cls: 'oa-co' + (S.oa_cdrag === k ? ' lift' : '') + (S.oa_chot === k && S.oa_cdrag && S.oa_cdrag !== k ? ' hot' : ''),
      up: () => move(k, i - 1), upOff: i === 0, upAria: 'Move ' + nameOf(k) + ' up',
      down: () => move(k, i + 1), downOff: i === on.length - 1, downAria: 'Move ' + nameOf(k) + ' down',
      hide: () => { const cur = now(); if (cur.length > 1) set(cur.filter((x) => x !== k)); }, hideOff: on.length === 1, hideAria: 'Hide ' + nameOf(k),
      start: (e) => {
        try { e.dataTransfer.setData('text/plain', k); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* not a real drag */ }
        C._oaColDrag = k;
        C.setState({ oa_cdrag: k });
      },
      over: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        try { e.dataTransfer.dropEffect = 'move'; } catch (x) { /* not a real drag */ }
        if (C.state.oa_chot !== k) C.setState({ oa_chot: k });
      },
      /* dropped on a column: the one dragged takes its place */
      drop: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        let d = C._oaColDrag || C.state.oa_cdrag || '';
        if (!d) { try { d = e && e.dataTransfer ? e.dataTransfer.getData('text/plain') : ''; } catch (x) { d = ''; } }
        oaColDragEnd(C);
        const cur = now();
        if (d && d !== k && cur.indexOf(d) >= 0 && cur.indexOf(k) >= 0) move(d, cur.indexOf(k));
      },
      end: () => oaColDragEnd(C)
    })),
    groups: OA_PARTS.map((p) => ({ k: 'cp-' + p[0], label: p[1], cols: cols.filter((c) => c.part === p[0]).map((c) => {
      const has = on.indexOf(c.key) >= 0;
      return { k: 'cc-' + c.key, label: c.label, on: has, lock: has && on.length === 1,
        flip: (e) => { const want = oaChecked(e, !has), cur = now(), nx = want ? (cur.indexOf(c.key) < 0 ? cur.concat([c.key]) : cur) : cur.filter((x) => x !== c.key); if (nx.length) set(nx); } };
    }) })).filter((x) => x.cols.length),
    all: () => { const cur = now(); set(cur.concat(keys.filter((k) => cur.indexOf(k) < 0))); }, noAll: on.length >= keys.length,
    reset: () => set(dflt), noReset: JSON.stringify(on) === JSON.stringify(dflt)
  };
}

/* ------------------------------------------------------------- Export CSV (a row per order line, decided November 14) */
function oaExportVM(C, ctx) {
  const fs = oaFiltered(C, ctx);
  const objName = (id) => { const o = (ctx.P.objectives || []).find((x) => x.id === id); return o ? o.statement || o.id : ''; };
  const rows = ORD.csvRows(fs, ctx.P, { money: ctx.money, objName: objName, status: (f) => (f.cancelled ? 'Cancelled' : ORDERS.whereWords(C, f.o).text) });
  const text = ORD.csvText(rows);
  const name = 'orders-' + ctx.per.key + '-' + F.iso(ctx.today) + '.csv';
  return {
    title: 'Export CSV', sub: F.plural(fs.length, 'order') + ', ' + F.plural(rows.length - 1, 'line') + ' · ' + ctx.per.full,
    head: rows[0].map((h, i) => ({ k: 'eh' + i, t: h })), preview: rows.slice(1, 6).map((r, j) => ({ k: 'er' + j, cells: r.map((c, i) => ({ k: 'ec' + i, t: c == null ? '' : String(c) })) })),
    more: rows.length > 6 ? F.plural(rows.length - 6, 'more line') + ' in the file' : '', hasMore: rows.length > 6,
    href: 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + text), file: name,
    copy: () => C.copyText(text, F.plural(rows.length - 1, 'line') + ' copied as CSV.', 'Couldn’t copy: use Download CSV instead.'),
    note: (ctx.money ? 'With prices and values. ' : 'Without prices or values. ') + 'The filters on Ordered and shipped pick the orders; cancelled ones say so in Where it is.'
  };
}

/* ------------------------------------------------------------- Import CSV (November 18)
   Decided (Corey, November 18): a file with a row per order line, the columns Export CSV writes read by name and any
   others matched here; each order arrives with its history (the shipped, delivered, invoiced and paid dates in the
   file mark those steps done); a PO number already here is skipped; the CTO, the CEO and leads import, and an order
   may come with no objective. The engine reads and plans it (ORD.csvParse, importMatch, importPlan, importApply). */
const OA_IMPORT_MAX = 5 * 1024 * 1024;
let OA_IMP_CACHE = null, OA_IMP_SEQ = 0;   // the plan for the draft as it stands (renders reset C.memo)
function oaImportOpen(C) { C.openSheet('oa.import', {}, { sid: ++OA_IMP_SEQ, text: '', file: '', rows: null, map: {}, close: true, rev: 0 }); }
/* a file read, or rows pasted: its rows (blank rows above the header dropped) and the columns matched by name */
function oaImportRead(C, text, file) {
  const top = C.sheet();
  if (!top || top.kind !== 'oa.import') return;
  const rows = ORD.csvParse(text).rows;
  while (rows.length && !rows[0].some((c) => String(c).trim())) rows.shift();
  C.setDraft({ text: file ? '' : String(text || ''), file: file || '', rows: rows, map: rows.length ? ORD.importMatch(rows[0]) : {}, rev: (C.draft().rev || 0) + 1 });
}
function oaImportCtx(C, ctx, d) {
  const v = C.viewer(), takes = ORDERS.takeOpts(C).map((o) => o.id);
  return { doc: ctx.doc, P: ctx.P, today: ctx.today, now: C.now(), who: String((v && v.email) || '').toLowerCase(), file: d.file || 'rows pasted in', close: d.close !== false,
    serials: d.serials !== false, takeOk: (ob) => takes.indexOf(ob.id) >= 0, deliverOk: () => true };
}
function oaImportPlan(C, ctx, d) {
  const key = [d.sid || 0, d.rev || 0, C.D.version || 0, d.close === false ? 0 : 1, d.serials === false ? 0 : 1, ((C.viewer() || {}).email) || ''].join(':');
  if (!OA_IMP_CACHE || OA_IMP_CACHE.key !== key || OA_IMP_CACHE.doc !== ctx.doc) OA_IMP_CACHE = { key: key, doc: ctx.doc, plan: ORD.importPlan(d.rows || [], d.map || {}, oaImportCtx(C, ctx, d)) };
  return OA_IMP_CACHE.plan;
}
function oaImportVM(C, ctx) {
  const top = C.sheet(), d = (top && top.d) || {}, rows = d.rows || [], head = rows.length ? rows[0] : [], map = d.map || {};
  const P = ctx.P, today = ctx.today, hasFile = rows.length > 0;
  const colOf = (k) => (map[k] != null && map[k] >= 0 ? map[k] : -1);
  /* a column of the technical update kept for some types only says which: "Transfer press (CCM)" */
  const kindsOf = (f) => (Array.isArray(f.kinds) ? ' (' + f.kinds.map((k) => (k ? (k === 'membrane' ? 'membrane' : ORD.KINDS.find((x) => x[0] === k)[4]) : 'no type')).join(', ') + ')' : '');
  const field = (f) => ({
    k: 'if-' + f.key, label: (f.key === 'where' ? 'Where it is, read for Cancelled' : f.label + kindsOf(f)) + (f.need ? ' (needed)' : ''), aria: f.label + ', its column', v: colOf(f.key) >= 0 ? String(colOf(f.key)) : '',
    opts: [{ v: '', label: f.need ? 'Pick its column' : 'Not in the file' }].concat(head.map((h, i) => ({ v: String(i), label: String(h == null ? '' : h).trim() || 'Column ' + (i + 1) }))),
    on: (e) => {
      const v = oaVal(e), m = Object.assign({}, C.draft().map || {});
      if (v === '') delete m[f.key];
      else { const i = Number(v); Object.keys(m).forEach((k) => { if (m[k] === i) delete m[k]; }); m[f.key] = i; }   // a column is read once
      C.setDraft({ map: m, rev: (C.draft().rev || 0) + 1 });
    }
  });
  const fs0 = ORD.IMPORT_FIELDS;
  const missing = ORD.IMPORT_FIELDS.filter((f) => f.need && colOf(f.key) < 0).map((f) => f.label);
  const used = {};
  Object.keys(map).forEach((k) => { if (map[k] >= 0) used[map[k]] = true; });
  const notRead = head.map((h, i) => (used[i] ? '' : String(h == null ? '' : h).trim())).filter(Boolean);
  const dataRows = Math.max(0, rows.filter((r) => r.some((c) => String(c).trim())).length - 1);
  const plan = hasFile && !missing.length ? oaImportPlan(C, ctx, d) : null;
  const env = { P: P, today: today, users: (C.D.roster && C.D.roster.users) || [] };
  const objW = (o) => {
    const nm = (id) => { const ob = (P.objectives || []).find((x) => x.id === id); return ob ? ob.statement || ob.id : ''; };
    const a = nm(o.salesObjectiveId), b = nm(o.deliveringObjectiveId);
    return !a && !b ? 'No objective' : [a ? 'Taken by ' + a : 'No Sales objective', b ? 'delivered by ' + b : 'no Execution objective'].join(', ');
  };
  const adds = plan ? plan.add.slice(0, 12).map((x, i) => {
    const v = ORD.view(x.o, env);
    return { k: 'ia-' + i, label: x.label, from: x.po && x.po.toLowerCase() !== x.label.toLowerCase() ? 'From ' + x.po : '', hasFrom: !!(x.po && x.po.toLowerCase() !== x.label.toLowerCase()),
      customer: x.o.customer, date: F.dayY(x.o.receivedOn), what: ORD.linesText(P, x.o), money: ctx.money ? ORD.money(ORD.value(x.o)) : '',
      where: v.closed ? 'Done' : (v.curRow ? v.curRow.name + ' · ' : '') + v.word, objs: objW(x.o) };
  }) : [];
  const warns = plan ? [].concat(...plan.add.map((x) => x.warnings)) : [];
  const n = plan ? plan.add.length : 0;
  const read = (text, file) => oaImportRead(C, text, file);
  return {
    sub: 'Add orders from a file, a row per order line, with their history and technical update',
    pickFile: (e) => {
      const f = e && e.target && e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > OA_IMPORT_MAX) { C.toast((f.name || 'That file') + ' is over 5 MB. Split it and import the parts.', 'info'); return; }
      const fail = () => C.toast('Couldn’t read ' + (f.name || 'the file') + '.', 'bad');
      /* UTF-8, or Windows-1252 when that doesn't read (Excel's plain "CSV (Comma delimited)" outside UTF-8) */
      const decode = (b) => { const t = new TextDecoder('utf-8').decode(b); if (t.indexOf('\uFFFD') < 0) return t; try { return new TextDecoder('windows-1252').decode(b); } catch (x) { return t; } };
      try {
        if (typeof f.arrayBuffer === 'function' && typeof TextDecoder !== 'undefined') f.arrayBuffer().then((b) => read(decode(b), f.name || 'the file'), fail);
        else if (typeof f.text === 'function') f.text().then((t) => read(String(t || ''), f.name || 'the file'), fail);
        else if (typeof FileReader !== 'undefined') { const r = new FileReader(); r.onload = () => read(String(r.result || ''), f.name || 'the file'); r.onerror = fail; r.readAsText(f); }
        else fail();
      } catch (x) { fail(); }
      try { e.target.value = ''; } catch (x) { /* a file input can be read-only */ }
    },
    text: d.text || '', onText: (e) => read(oaVal(e), ''),
    template: { href: 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + ORD.importTemplate()), file: 'orders-import-template.csv' },
    hasFile: hasFile, fileWords: hasFile ? (d.file ? d.file + ': ' : 'Pasted: ') + F.plural(dataRows, 'row') + ' under its header, ' + F.plural(head.length, 'column') : '',
    fields: fs0.filter((f) => !f.hist && !f.tech).map(field), hist: fs0.filter((f) => f.hist).map(field),
    /* the technical update's columns (November 18): those read, the rest on asking, as there are many */
    tech: fs0.filter((f) => f.tech && (d.techAll || colOf(f.key) >= 0)).map(field),
    techSum: (() => { const n = fs0.filter((f) => f.tech && colOf(f.key) >= 0).length; return n ? F.plural(n, 'column') + ' read: what was made, how, and when it was finished.' : 'None of its columns is the technical update’s.'; })(),
    techToggle: d.techAll ? 'Show only those read' : 'Pick from all ' + fs0.filter((f) => f.tech).length, onTechToggle: () => C.setDraft({ techAll: !C.draft().techAll }),
    notRead: notRead.length ? 'Not read: ' + notRead.join(', ') + '.' : '', hasNotRead: notRead.length > 0,
    missing: missing.length ? 'Pick the column' + (missing.length > 1 ? 's' : '') + ' for ' + F.list(missing) + ' to see what it adds.' : '', hasMissing: hasFile && missing.length > 0,
    plan: plan ? {
      sum: F.plural(n, 'order') + ' to add, ' + F.plural(plan.lines, 'line') + (plan.skipped.length ? ' · ' + plan.skipped.length + ' skipped' : '') + (plan.problems.length ? ' · ' + F.plural(plan.problems.length, 'order') + ' with a problem, left out' : ''),
      adds: adds, hasAdds: adds.length > 0, more: n > adds.length ? 'And ' + F.plural(n - adds.length, 'more order') + '.' : '', hasMore: n > adds.length, money: ctx.money,
      skipped: plan.skipped.slice(0, 12).map((x, i) => ({ k: 'is-' + i, po: x.po || 'Row ' + x.rows[0], why: x.why })), hasSkipped: plan.skipped.length > 0,
      skippedMore: plan.skipped.length > 12 ? 'And ' + (plan.skipped.length - 12) + ' more.' : '', hasSkippedMore: plan.skipped.length > 12,
      problems: plan.problems.map((x, i) => ({ k: 'ip-' + i, text: x.why })), hasProblems: plan.problems.length > 0,
      warns: warns.slice(0, 20).map((t, i) => ({ k: 'iw-' + i, text: t })), hasWarns: warns.length > 0, warnsMore: warns.length > 20 ? 'And ' + (warns.length - 20) + ' more.' : '', hasWarnsMore: warns.length > 20
    } : null,
    close: d.close !== false, onClose: (e) => C.setDraft({ close: oaChecked(e, d.close === false) }),   // the plan's key has it
    /* serial numbers (November 19): orders not shipped yet name their units, as an order added does */
    serials: d.serials !== false, onSerials: (e) => C.setDraft({ serials: oaChecked(e, d.serials === false) }),
    serialsHint: (() => {
      const sn = plan ? plan.add.reduce((a, x) => a + (x.sn || 0), 0) : 0, so = plan ? plan.add.filter((x) => x.sn > 0).length : 0;
      return (sn ? 'Names ' + F.plural(sn, 'unit') + ' on ' + F.plural(so, 'order') + ', ' : 'One name a unit, ') + 'each customer’s from its next CT number. Orders that shipped keep the names in the file, if any.';
    })(),
    closeHint: 'Their delivery, invoice and payment are skipped when the file has no date for them, so past orders arrive done. Untick it for orders still to invoice.',
    goLabel: n ? 'Import ' + F.plural(n, 'order') : 'Import', noGo: !n,
    go: () => {
      const d0 = C.draft();
      let added = [];
      const ok = C.mutate((D) => {
        const cx = oaImportCtx(C, ctx, d0);
        cx.doc = D.orders;
        added = ORD.importApply(D.orders, D.portfolio || ctx.P, ORD.importPlan(d0.rows || [], d0.map || {}, cx), cx);
        return added.length ? undefined : false;
      });
      if (!ok || !added.length) { C.sheetErr('Nothing to import: these orders are here already.'); return; }
      const per = ORD.periodOf(C.state.oa_per, C.D.today), outside = added.some((o) => !ORD.inPeriod(o.receivedOn, per));
      C.closeSheet();
      C.setState(Object.assign({ oa_page: 'table', oa_show: 'all', oa_tkind: null, oa_cust: '', oa_text: '', oa_all: false, oa_hov: null }, outside ? { oa_per: 'all' } : {}));
      C.toast('Imported ' + F.plural(added.length, 'order') + (outside ? '. Showing all time.' : '.'), 'ok');
    }
  };
}

/* ------------------------------------------------------------- Settings */
const OA_NET_WHY = {
  loading: 'Loading the documents from the broker…', notoken: 'No broker token in this browser yet.', badtoken: 'The broker didn’t accept the token (401).',
  noportfolio: 'No portfolio on the broker yet.', fail: 'The last load failed. Check the token, then load again.', offline: 'Couldn’t reach the broker.', outdated: 'This page is out of date. Reload it.'
};
function oaSettingsVM(C) {
  const S = C.state;
  const set = (p) => C.setState(p);
  const net = LIVE ? NET.info(C) : null;
  const roByLink = LIVE && !!(C.net && C.net.url && Object.prototype.hasOwnProperty.call(C.net.url, 'readonly'));
  const theme = S.theme || 'system';
  let netVM = null;
  if (net) {
    const pend = net.pending ? 'Unsaved changes in ' + F.plural(net.pending, 'document') + '.' : 'No unsaved changes.';
    const last = 'Last loaded ' + F.ago(net.lastLoad, C.now()) + '.';
    if (!net.loaded) netVM = { cls: 'st ' + (net.phase === 'loading' ? 't-info' : 't-warn'), word: net.phase === 'loading' ? 'Loading' : 'Not loaded', text: OA_NET_WHY[net.phase] || OA_NET_WHY.fail };
    else if (net.offline) netVM = { cls: 'st t-warn', word: 'Offline', text: last + ' ' + pend + ' Changes are kept here and save when the connection returns.' };
    else netVM = { cls: 'st t-ok', word: 'Connected', text: last + ' ' + pend + ' Changes save 0.7 seconds after your last edit, or within 2.5 seconds while you keep editing.' };
  }
  const saveToken = () => {
    const t = String(C.state.oa_tokenDraft || '').trim();
    if (!t) { C.toast('Paste the broker token first.', 'info'); return; }
    set({ oa_tokenDraft: '' });
    if (LIVE) { NET.saveToken(C, t); C.toast('Token saved in this browser. Loading…', 'ok'); }
    else C.toast('Token saved in this browser.', 'ok');
  };
  return {
    themes: [['light', 'Light'], ['dark', 'Dark'], ['system', 'Match system']].map((x) => ({ label: x[1], on: theme === x[0] ? 'true' : 'false', pick: () => { set({ theme: x[0] }); oaStore('rd_theme', x[0]); } })),
    themeHint: 'Saved in this browser and shared across the R&D suite.',
    hub: C.viewerVM(),
    moneyHint: 'Prices and values show for the CTO, the CEO, leads and the owners of objectives that take orders. Everyone else sees units, dates and steps.',
    tokenDraft: S.oa_tokenDraft || '', onToken: (e) => set({ oa_tokenDraft: oaVal(e) }),
    tokenKey: (e) => { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); saveToken(); } },
    saveToken: saveToken,
    tokenState: LIVE ? (net.hasToken ? 'A token is saved in this browser.' : 'No token saved. Nothing loads or saves until you add one.') : 'The sample saves nothing to a broker.',
    tokenCls: !LIVE || net.hasToken ? 'sub' : 'sub tx-warn',
    net: netVM, hasNet: !!netVM,
    reload: () => {
      if (!LIVE) { C.toast('The sample has nothing to load.', 'info'); return; }
      const i = NET.info(C);
      if (i.loaded && i.offline && i.pending) { C.toast('You are offline with unsaved changes in ' + F.plural(i.pending, 'document') + '. They save when the connection returns; load again after that.', 'info'); return; }
      NET.reload(C);
    },
    roOn: !!S.ro, roLocked: roByLink,
    roHint: roByLink ? 'This page was opened with ?readonly, so it stays read-only. Open it without ?readonly to edit.' : 'The view a link with ?readonly opens: nothing saves.',
    toggleRo: (e) => { if (!roByLink) set({ ro: oaChecked(e, !C.state.ro), menu: '' }); },
    build: LIVE ? VER.line(C) || 'Build: ' + NET.CLIENT + ' (Orders).' : 'Build: ' + OA_BUILD + ' (Orders board, sample data of ' + F.dayY(C.D.today) + ').',
    reset: LIVE ? null : () => C.confirm({ title: 'Restore the sample data?', body: 'Every change you made in this prototype is discarded.', ok: 'Restore', danger: true, onOk: () => C.resetData() })
  };
}

/* Correct completed orders (November 19): why, once; it goes with each change */
function oaFixVM(C) {
  const top = C.sheet(), d = (top && top.d) || {}, on = !!C.state.oa_fix;
  return {
    title: 'Correct completed orders', sub: 'For the CTO and the CEO',
    body: 'While you correct, completed orders’ cells on Ship Out Samples change in place, their dates and what was recorded included, without reopening anything. Each change goes in the order’s history, with who, when and why, and in Settings › Corrections.',
    why: d.why || '', onWhy: C.bindDraft('why'), saveLabel: on ? 'Save' : 'Start correcting',
    save: () => {
      const why = String(C.draft().why || '').trim();
      if (!why) { C.sheetErr('Say why: it goes with each change.'); return; }
      C.setState({ oa_fix: { why: why }, oa_cell: null });
      C.closeSheet();
    }
  };
}
/* ------------------------------------------------------------- the shell */
const OA_PAGE_WORD = { overview: 'Overview', table: 'Ordered and shipped', ship: 'Ship Out Samples' };
/* nothing to show yet: why, and the one thing to do about it (as My Projects) */
function oaEmptyVM(C, ctx) {
  const out = { text: '', hasAct: false, actLabel: '', act: null };
  const act = (label, fn) => { out.hasAct = true; out.actLabel = label; out.act = fn; };
  const settings = () => C.openSheet('oa.settings', {}, {});
  if (ctx.loaded) { out.text = 'There is no Orders document yet. It starts with the first order added in Sales or here.'; return out; }
  const st = C.state.oa_load;
  if (st === 'loading') out.text = 'Loading the orders from the broker…';
  else if (st === 'notoken') { out.text = 'Not loaded. No broker token in this browser yet. Open this page from the Hub or another app, or add the token in Settings.'; act('Open settings', settings); }
  else if (st === 'badtoken') { out.text = 'Not loaded. The broker didn’t accept the token; check it in Settings.'; act('Open settings', settings); }
  else if (st === 'noportfolio') { out.text = 'Not loaded. There is no portfolio on the broker yet; create it from the Planning app first.'; act('Try again', () => NET.reload(C)); }
  else if (st === 'offline') { out.text = 'Not loaded. Couldn’t reach the broker; this page keeps trying.'; act('Try again', () => NET.reload(C)); }
  else { out.text = 'Not loaded. The last load failed; check the token in Settings.'; act('Try again', () => (LIVE ? NET.reload(C) : null)); }
  return out;
}
function APP_SHELL(C, ctx) {
  const S = C.state;
  const loaded = ctx.loaded;
  const top = C.sheet();
  /* orders received in the period with a line of each type, cancelled ones not counted (as By product type) */
  const counts = {};
  ctx.inPer.forEach((f) => { if (f.cancelled) return; f.lines.map((x) => x.kind || '').filter((k, i, a) => a.indexOf(k) === i).forEach((k) => { counts[k] = (counts[k] || 0) + 1; }); });
  const pageWord = OA_PAGE_WORD[ctx.page] || oaKindWord(ctx.page === 'none' ? '' : ctx.page);
  const navOf = (page, label) => ({ k: 'nav-' + page, help: OA_NAV_HKEYS[page], label: label, cls: 'nav' + (ctx.page === page ? ' on' : ''), cur: ctx.page === page ? 'page' : null, go: () => oaGo(C, page) });
  const banner = S.oa_banner ? { cls: 'banner ' + F.tone(S.oa_banner.tone === 'bad' ? 'bad' : S.oa_banner.tone === 'warn' ? 'warn' : 'info'), text: S.oa_banner.text || '', dismiss: () => C.setState({ oa_banner: null }) } : null;
  const isType = OA_KINDS.indexOf(ctx.page) >= 0 || ctx.page === 'none';
  const ready = loaded && !!ctx.doc;
  return {
    me: C.meVM(),
    crumb: pageWord,
    pages: [navOf('overview', 'Overview'), navOf('table', 'Ordered and shipped'), navOf('ship', 'Ship Out Samples')],
    types: OA_KINDS.concat(counts[''] ? ['none'] : []).map((k) => {
      const kk = k === 'none' ? '' : k;
      return { k: 'nav-' + k, id: k, label: oaKindWord(kk), n: String(counts[kk] || 0), cls: 'nav oa-nav' + (ctx.page === k ? ' on' : ''), cur: ctx.page === k ? 'page' : null, swCls: 'oa-sw ' + OA_TY[kk], go: () => oaGo(C, k) };
    }),
    openSettings: () => C.openSheet('oa.settings', {}, {}),
    find: { v: S.oa_text || '', on: (e) => C.setState({ oa_text: oaVal(e), oa_page: 'table', oa_all: false, menu: '' }), key: (e) => { if (e && e.key === 'Escape') C.setState({ oa_text: '' }); } },
    canAdd: ctx.canAdd && !ctx.ro, add: () => ORDERS.openAddApp(C, ''),
    roOn: !!S.ro, showSave: loaded && !S.ro,
    banner: banner, offline: !!(S.sim && S.sim.offline) && (!LIVE || loaded),
    goOnline: () => { if (LIVE) NET.poll(C); else C.setState({ sim: Object.assign({}, C.state.sim, { offline: false }), save: { state: 'saved', at: C.now() } }); },
    checking: !!(S.netBusy && S.netBusy.check),   // live: Try now waits while the page checks the broker (December 17)
    empty: ready ? null : oaEmptyVM(C, ctx),
    period: oaPeriodVM(C, ctx),
    isOverview: ready && ctx.page === 'overview', isTable: ready && ctx.page === 'table', isShip: ready && ctx.page === 'ship', isType: ready && isType,
    ov: ready && ctx.page === 'overview' ? oaOverviewVM(C, ctx) : null,
    ty: ready && isType ? oaTypeVM(C, ctx, ctx.page === 'none' ? '' : ctx.page) : null,
    tb: ready && ctx.page === 'table' ? oaTableVM(C, ctx) : null,
    sp: ready && ctx.page === 'ship' ? oaShipVM(C, ctx) : null,
    money: ctx.money,
    sheetKey: (e) => {
      if (!e || e.key !== 'Escape') return;
      if (e.defaultPrevented || (typeof e.isDefaultPrevented === 'function' && e.isDefaultPrevented())) return;
      C.dismissSheet(e);
    },
    settings: top && top.kind === 'oa.settings' ? oaSettingsVM(C) : null,
    exp: top && top.kind === 'oa.export' && ready ? oaExportVM(C, ctx) : null,
    imp: top && top.kind === 'oa.import' && ready && ctx.canImport && !ctx.ro ? oaImportVM(C, ctx) : null,
    cols: top && top.kind === 'oa.cols' && ready ? oaColsVM(C, ctx) : null,
    fix: top && top.kind === 'oa.fix' && ready ? oaFixVM(C) : null
  };
}

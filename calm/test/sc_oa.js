/* Scenario test for Orders (apps/orders): row 6 of the orders canvas, built November 15.
     node test/sc_oa.js out/Orders-A.dc.html
   1. The sample (five orders, no product types yet): the pages, the sidebar, Add order and Settings, clean.
   2. The 55 orders behind boards 6.2 to 6.4 (test/orders_app.js builds them) on the board, today Mon Nov 16: the
      overview's tiles, a row per type, orders by month (a month hovered), lead time by type, customers and what needs
      attention, against the figures the canvas worked out and against the engine.
   3. A type's page: Membrane (samples and roll goods apart, by model, worked out from the spec, each order's lead
      time, its customers and its open orders) and Stack (a spares kit in kits).
   4. Ordered and shipped: the totals follow the filters (status, type, customer, text, period); sort by date and
      by value; the newest 25 then Show all; a row's shipments in place.
   5. Money, Sales and leaders only: the CTO, the CEO, leads and the owners of an objective that takes orders see
      prices and values; an engineer sees units, dates and steps, and no dollar anywhere (tiles, tables, charts' order,
      the order's sheet, the spreadsheet); signed out, none.
   6. A row's menu offers the person's own next steps, as Sales and Execution do: the CTO everything; the lead of the
      delivering division technical steps; the Sales owner Sales' steps, Order again and Add order; an engineer only
      opens the order; read-only nothing. Record shipment from a row saves, and the row follows.
   7. Add order and Order again: who takes it, in Sales, and who delivers it, in Execution; a copy keeps what is
      ordered and asks for the dates; the new order lands in the table and on its type's page.
   8. Export CSV: a row per line, money for those who see it; Download and Copy.
   9. Periods, the find box, and Settings.
  10. No objective (November 18): the CTO, the CEO and leads add an order with none; it shows here only, any of them
      moves it along (the CEO answers its agreement), an engineer only opens it; Change order hands it to objectives.
  11. Import CSV (November 18): pasted rows and a picked file (Windows-1252, semicolons, over 5 MB refused); its
      columns matched and changed; what it adds, skips and leaves out; Close the steps the file has no date for;
      the orders, their history and the number in the file to find them by; the same file again adds nothing; the
      CTO, the CEO and leads import, an engineer doesn't; the technical update's columns (Notes on the CCMs, CCMs
      finished …), the rest picked from the full list, landing on the order's sheet and its technical update.
  12. Deleting orders (November 18): the CTO and the CEO only; Delete order from the order's sheet, asked first (what
      goes, what stays in Execution, a caution for an open order) and only once ticked; its open gate and its target go,
      a passed gate stays; Select in the table, ticks taken back, Done forgetting them, every order the filters show,
      ticks kept while the filters change; Settings keeps a log the CTO and the CEO see.
  13. Ship Out Samples (November 18): a row per order line with every column Export CSV writes, twelve shown; Columns
      in the order put (dragged, or the arrows), a column ticked at the end, the rest by the part of the order they
      tell (never none); sort by any column, by its header or Sort by, either way, then by up to two more (Then by,
      Shift-click); group by any column, a date by its month, where it is by its step, the headings folding one at a
      time or all; the view kept for the person signed in, another person their own, signed out this browser; an
      engineer has no money columns; a view saved before these reads as it did and moves over on the next change.
  14. Ordered and shipped (November 18): every column sorts, Sort by and its way, Then by and Shift-click; Group by
      customer, type, where it is, firmness, objective or month, headings with their orders and value that fold; kept
      for the person.
  15. Ship Out Samples' cells change in place (November 19), as the person may: Sales the order's customer, its PO,
      date, quantity, unit, price and firmness, saved as Change order saves them (its checks and history; a quantity,
      unit or firmness reopens Technical agreement, said under the cell first); technical the line's update (names,
      number made, the process record, sizes as made, notes on production) read as Import CSV reads it, and the
      line's last shipment (carrier, tracking, exporter ref); Enter or leaving the cell saves, Escape doesn't, a
      refusal stays in the cell; a cancelled order nowhere, a closed one only technical's; an engineer, signed out
      and read-only none; the button before a line opens its order.
  16. PO numbers by customer (November 19): Settings offers the CTO and the CEO, once, to renumber every order by
      customer, by order date from 1001 (a sheet listing old and new, a list to download, a tick before it goes);
      each order keeps the number it had, for search and Import CSV, with a line in its history; Execution's set,
      gate and key result step named with it follow, Sales' on Sales' next change; Add order then gives the
      customer's next; leads, engineers, read-only and signed out aren't offered it.
  17. A cell in full, and rich notes (November 19): a long cell shows two lines and, clicked, all of it (Show less or
      Esc puts it back, one at a time); a cell being changed is a box showing all of its text; Production notes keep
      **bold**, *italic* and lists, typed with Bold, Italic, Bulleted list and Numbered list or Ctrl/Cmd+B and
      Ctrl/Cmd+I, Enter going on with a list and Ctrl/Cmd+Enter saving, a preview showing the marks; the technical
      update's notes the same, and the order shows them formatted.
  18. Correcting completed orders (November 19): the CTO and the CEO, from the order's sheet and in Ship Out Samples.
  19. Serial numbers (November 19): an order added names each unit CT-1, CT-2 … for its customer (a line by area none),
      said as it's added; Ship Out Samples shows each run as CT-x thru CT-y; more units take the customer's next, fewer
      drop the last ones, a new line is named, another customer gives its own next, each said in the history; technical
      renames them in the update or the cell, a typed list shown in runs, the box starting with what the cell shows;
      the update's summary shows them though nothing is recorded; an order saved before keeps what it has; Import CSV
      names the units of orders not shipped yet, unless unticked; a correction moving the order to another customer
      moves its names, said before it saves.
  20. The period it opens on (December 22): the last 12 months, so on January 1 the orders still open stay in its
      totals, Ordered and shipped and Ship Out Samples, where This year has none; the months named under a chart never
      run into each other, a new year named on its first; a month the period starts part way through named by its days.
*/
const { Sim, done } = require('./dc');
const DATA = require('./orders_app');

const file = process.argv[2] || 'out/Orders-A.dc.html';
const BD = 'OBJ-BD-2026Q4-01', FC = 'OBJ-FC-2026Q4-01', EL = 'OBJ-EL-2026Q4-01';
const ED = { within: 'Editor' };
let s;
const store = {};
const useStore = () => { global.window.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }; };
/* a fresh page signed in as `who` ('' signs out) */
const fresh = (who) => {
  Object.keys(store).forEach((k) => { delete store[k]; });
  s = new Sim(file);
  useStore();
  if (who !== undefined) s.c.setViewer(who);
  s.c.setState({ toasts: [] });
  return s.render();
};
const as = (who) => { s.c.setViewer(who); s.c.setState({ toasts: [] }); return s.render(); };
const toasts = () => (s.c.state.toasts || []).map((t) => t.text);
const sh = () => s.vals.sh;
const doc = () => s.c.D.orders;
const byNo = (no) => Object.keys(doc().orders).map((k) => doc().orders[k]).find((o) => o.no === no);
const nav = (label) => s.click(label, { within: 'oa-pages' });
const clone = (x) => JSON.parse(JSON.stringify(x));

/* the 55 orders of boards 6.2 to 6.4, as test/orders_app.js builds them, put on the sample: its catalog's products with
   their types, Business Development takes them, Fuel Cell delivers membranes, CCMs and MEAs, Electrolyzer stacks and
   systems, each on its process; agreed two days in, made before the first shipment; delivered, invoiced and paid once
   shipped complete, a system excepted; today Mon Nov 16 */
const KIND = {};
DATA.P.products.forEach((p) => { KIND[p.id] = p.kind; });
const lineKind = (l) => l.kind || KIND[l.productId] || '';
function inject() {
  const D = s.c.D, P = D.portfolio;
  DATA.P.products.forEach((p) => P.products.push(Object.assign({}, p, { divisionId: /^(stack|system)$/.test(p.kind) ? 'DIV-EL' : 'DIV-FC', order: 9,
    orderProcessId: p.kind === 'system' ? 'system' : p.kind === 'stack' ? 'built-to-order' : 'from-stock' })));
  DATA.P.models.forEach((m) => P.models.push(Object.assign({ order: 9 }, m)));
  const ob = (id) => P.objectives.find((o) => o.id === id);
  ob(FC).orders = { delivers: true, productIds: ['PRD-FC-1', 'PRD-HP', 'PRD-CCM', 'PRD-UCC', 'PRD-MEA'] };
  ob(EL).orders = { delivers: true, productIds: ['PRD-EL-1', 'PRD-EL-2', 'PRD-STK', 'PRD-SYS'] };
  const procs = D.orders.processes, today = DATA.TODAY;
  const out = {};
  DATA.build(DATA.RAW).forEach((o) => {
    const k0 = lineKind(o.lines[0]), el = k0 === 'stack' || k0 === 'system';
    const pid = k0 === 'system' ? 'system' : el ? 'built-to-order' : 'from-stock';
    const owner = el ? 'toru@celadyne.com' : 'erin@celadyne.com';
    Object.assign(o, { salesObjectiveId: BD, deliveringObjectiveId: el ? EL : FC, processId: pid, processName: procs[pid].name, steps: clone(procs[pid].steps), createdAt: 1, createdBy: 'sam@celadyne.com', history: [] });
    o.steps.forEach((st) => { st.approver = null; });
    if (o.receivedOn + 3 <= today) o.agreement = { answer: 'agree', deviations: '', reasons: '', shipOn: o.shipBy, note: '', on: o.receivedOn + 1, by: owner, at: 1, customer: null, approval: null };
    const first = o.shipments.length ? o.shipments[0].on : null;
    if (first != null) o.steps.forEach((st) => { if (st.done === 'manual' && !/install|sat/.test(st.id)) { st.doneOn = first - 1; st.doneBy = owner; st.doneAt = 1; } });
    const got = {};
    o.shipments.forEach((x) => x.lines.forEach((y) => { got[y.lineId] = (got[y.lineId] || 0) + y.qty; }));
    const all = o.lines.every((l) => (got[l.id] || 0) >= l.qty), last = o.shipments.reduce((a, x) => Math.max(a, x.on), 0);
    const value = o.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
    if (all && last && last + 12 < today && k0 !== 'system') {
      o.acceptance = { on: last + 3, name: 'Receiving', file: null, by: 'sam@celadyne.com', at: 1 };
      o.invoice = { number: 'INV-' + o.no, amount: value, on: last + 3, dueOn: last + 33, by: 'sam@celadyne.com', at: 1 };
      if (last + 25 < today) o.payments = [{ id: 'p1', on: last + 25, amount: value, ref: 'ACH', by: 'sam@celadyne.com', at: 1 }];
    }
    if (o.cancelled) o.cancelled.stoppedAt = 1;
    out[o.id] = o;
  });
  D.orders.orders = out;
  D.orders.seq = 1055;
  D.today = today;
  D.todayIso = '2026-11-16';
  D.version = (D.version || 0) + 1;
  return s.render();
}
const big = (who) => { fresh(who); return inject(); };
/* what the engine counts for the year, from the same orders */
const engine = () => {
  const ORD = s.ns.ORD, per = ORD.periodOf('year', s.c.D.today);
  const fs = ORD.orderList(doc()).map((o) => ORD.facts(o, s.c.D.portfolio, s.c.D.today)).filter((f) => ORD.inPeriod(f.received, per));
  return { ORD: ORD, per: per, fs: fs, R: ORD.rollup(fs, per, s.c.D.today) };
};
const tiles = () => (sh().ov || sh().ty).tiles.map((t) => [t.label, t.value, t.sub]);
const menuOf = (ref) => { s.click('Actions for ' + ref, { nth: 0 }); const m = s.vals.sh.tb ? s.vals.sh.tb.rows.find((r) => r.ref === ref).menu : s.vals.sh.ty.open.find((r) => r.ref === ref).menu; return m; };
const actsOf = (ref) => { const m = menuOf(ref); const out = [m.acts.map((a) => a.label + (a.sub ? ' (' + a.sub + ')' : '')), m.links.map((x) => x.label), m.only]; s.click('Close menu'); return out; };
const rowsShown = () => sh().tb.rows.map((r) => r.ref);
const showAll = () => { if (sh().tb.more) s.click(sh().tb.more.label); return s; };
const dollars = () => (s.text.match(/\$[\d,]+/g) || []);
const iso = (d) => (d == null ? null : new Date(Date.UTC(2020, 0, 1) + d * 864e5).toISOString().slice(0, 10));

/* ================================================================ 1. the sample */
fresh('corey@celadyne.com');
s.step('the sample: five orders, none with a type yet; the pages and the sidebar', () => {
  s.eq('Orders is on in the apps', s.all('Orders', { within: 'Apps' }).map((e) => e.attrs['aria-current']), ['page']);
  s.eq('the sidebar: Overview, Ordered and shipped, Ship Out Samples, then each type with its orders in the period; no type yet listed last', [sh().pages.map((p) => p.label), sh().types.map((t) => t.label + ' ' + t.n)],
    [['Overview', 'Ordered and shipped', 'Ship Out Samples'], ['Membrane 0', 'CCM 0', 'Unitized CCM 0', 'MEA 0', 'Stack 0', 'System 0', 'No type yet 5']]);
  s.eq('the overview opens on the last 12 months', [sh().crumb, sh().period.v, sh().period.opts.map((o) => o.label)],
    ['Overview', 'last12', ['This year', 'Last year', 'This quarter', 'Last quarter', 'Last 12 months, Oct 14, 2025 to Oct 13', 'All time']]);
  s.eq('its tiles', tiles(), [['Ordered', '$303,300', '5 orders'], ['Shipped', '$9,300', '3% of what was ordered'], ['To ship', '$294,000', '4 open orders'],
    ['On time', '100%', '1 of 1 due so far · 4 not due yet'], ['Median lead time', '1 day', 'Working days, PO to shipped complete'], ['Needs attention', '2', '0 off track · 2 at risk']]);
  s.eq('the lines with no type count under No type yet; the six types show none', sh().ov.types.map((t) => [t.word, t.orders, t.value]),
    [['Membrane', '0', '—'], ['CCM', '0', '—'], ['Unitized CCM', '0', '—'], ['MEA', '0', '—'], ['Stack', '0', '—'], ['System', '0', '—'], ['No type yet', '5', '$303,300']]);
  s.eq('orders by month: whole orders on the axis', [sh().ov.months.grid.map((g) => g.label), sh().ov.months.labels.map((l) => l.label).join(' ')], [['3', '6'], 'Oct 2025 Dec Feb 2026 Apr Jun Aug Oct']);
  s.eq('what needs attention: the two orders whose agreement is due', sh().ov.att.map((a) => [a.ref, a.pill, a.status, a.wait]),
    [['PO-1042', 'At risk', 'Technical agreement is due today', 'Waiting on Corey, to approve'], ['PO-1043', 'At risk', 'Technical agreement is due Oct 14', 'Waiting on technical · Toru']]);
  s.clean('overview');
  nav('No type yet 5');
  s.eq('No type yet: its page', [sh().crumb, sh().ty.word, sh().ty.canAdd, sh().ty.open.map((r) => r.ref)], ['No type yet', 'No type yet', false, ['PO-1043', 'PO-1042', 'PO-1041', 'PO-1038']]);
  s.clean('no type yet');
  nav('Membrane 0');
  s.eq('a type with none in the period', [sh().ty.none, sh().ty.noneText, sh().ty.hasOrders], [true, 'No membrane orders received in this period.', false]);
  s.expect('No membrane orders received in this period.');
  s.clean('membrane, none');
  nav('Ordered and shipped');
  s.eq('the table: every order, newest first', [rowsShown(), sh().tb.foot], [['PO-1043', 'PO-1042', 'PO-1041', 'PO-1038', 'PO-1036'], '5 orders, newest first']);
  s.clean('table');
});

/* ================================================================ 2. the overview, from the 55 orders */
big('corey@celadyne.com');
s.step('board 6.2: the tiles, against the canvas and the engine', () => {
  s.type('Period', 'year');   // as the boards are drawn
  const E = engine();
  s.eq('this year, Jan 1 to Nov 16', sh().period.opts[0].label, 'This year, Jan 1 to Nov 16');
  s.eq('six tiles', tiles(), [['Ordered', '$3,106,940', '54 orders · 1 cancelled'], ['Shipped', '$1,780,940', '57% of what was ordered'], ['To ship', '$1,326,000', '13 open orders'],
    ['On time', '79%', '33 of 42 due so far · 12 not due yet'], ['Median lead time', '23 days', 'Working days, PO to shipped complete'], ['Needs attention', '6', '2 off track · 4 at risk']]);
  s.eq('the engine agrees', [E.R.totals.value, E.R.totals.shipped, E.R.totals.toShip, E.R.totals.open, E.R.totals.lead], [3106940, 1780940, 1326000, 13, 23]);
  s.eq('the sidebar counts each type’s orders this year', sh().types.map((t) => t.label + ' ' + t.n), ['Membrane 20', 'CCM 12', 'Unitized CCM 3', 'MEA 7', 'Stack 10', 'System 2']);
  s.clean('tiles');
});
s.step('board 6.2: a row per product type, and the totals', () => {
  const row = (t) => [t.word, t.orders, t.open, t.value, t.shipPct, t.shipped, t.units.map((u) => u.text), t.onTime, t.lead];
  s.eq('orders and open, ordered on one scale, shipped of ordered, units in each type’s own unit, on time, median lead', sh().ov.types.map(row), [
    ['Membrane', '20', '3 open', '$110,260', '89%', '$98,260 shipped', ['119 of 134 samples', '250 of 280 m²'], '16 of 18', '9'],
    ['CCM', '12', '3 open', '$274,000', '76%', '$208,200 shipped', ['370 of 490 pieces'], '5 of 9', '23'],
    ['Unitized CCM', '3', '', '$58,280', '100%', '$58,280 shipped', ['62 of 62 pieces'], '3 of 3', '28'],
    ['MEA', '7', '2 open', '$146,400', '59%', '$86,200 shipped', ['40 of 68 pieces'], '4 of 5', '27'],
    ['Stack', '10', '4 open', '$1,138,000', '56%', '$640,000 shipped', ['8 of 13 stacks', '0 of 1 kit'], '4 of 6', '50.5'],
    ['System', '2', '1 open', '$1,380,000', '50%', '$690,000 shipped', ['1 of 2 systems'], '1 of 1', '128']]);
  const t = sh().ov.tot;
  s.eq('all types: an order once', [t.orders, t.open, t.value, t.shipPct, t.shipped, t.onTime, t.lead], ['54', '13 open', '$3,106,940', '57%', '$1,780,940 shipped', '33 of 42', '23']);
  s.eq('the value bars share one scale: the largest type is full', sh().ov.types.map((x) => x.barStyle), ['width: 8%', 'width: 19.9%', 'width: 4.2%', 'width: 10.6%', 'width: 82.5%', 'width: 100%']);
  s.click('Open Stack');
  s.eq('a type opens its page', [sh().crumb, sh().ty.word], ['Stack', 'Stack']);
  nav('Overview');
  s.clean('types');
});
s.step('board 6.2: orders received each month, stacked by type; a month hovered says what it holds', () => {
  const m = sh().ov.months;
  s.eq('a column per month to today, labelled; the axis in whole orders', [m.labels.map((l) => l.label), m.grid.map((g) => g.label)], [['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'], ['5', '10']]);
  s.eq('what it says to a screen reader', m.aria, 'Orders received each month, stacked by type: January 2026 4, February 2026 4, March 2026 5, April 2026 5, May 2026 5, June 2026 5, July 2026 3, August 2026 2, September 2026 2, October 2026 9, November 2026 10.');
  const E = engine();
  s.eq('a segment per type with orders that month, as the engine counts them', m.segs.length, E.R.months.reduce((a, x) => a + E.R.kinds.filter((k) => x.byKind[k] > 0).length, 0));
  s.eq('only the top of each column is rounded, so the stack reads as one bar', [m.segs.filter((g) => /Q/.test(g.d)).length, E.R.months.length], [11, 11]);
  s.eq('this month so far', sh().ov.monthsSub, '10 orders in November 2026 so far');
  s.eq('the legend names the types drawn', sh().ov.legend.map((l) => l.word), ['Membrane', 'CCM', 'Unitized CCM', 'MEA', 'Stack', 'System']);
  s.fire(s.find('October 2026: 9 orders', { handler: 'onMouseEnter' }), 'onMouseEnter');
  const tip = sh().ov.months.tip;
  s.eq('October hovered: its types, highlighted', [tip.title, tip.rows.map((r) => r.word + ' ' + r.n), !!sh().ov.months.hov], ['October 2026 · 9 orders', ['Membrane 3', 'CCM 2', 'Unitized CCM 1', 'MEA 1', 'Stack 2'], true]);
  s.ok(/^right: /.test(tip.style), 'a month on the right shows its card to its left');
  s.fire(s.find('February 2026: 4 orders', { handler: 'onMouseEnter' }), 'onMouseEnter');
  s.ok(/^left: /.test(sh().ov.months.tip.style), 'a month on the left, to its right');
  s.fire(s.find((e) => e.on.onMouseLeave && e.attrs.class === 'oa-chart'), 'onMouseLeave');
  s.eq('leaving the chart clears it', [sh().ov.months.tip, sh().ov.months.hov], [null, null]);
  s.clean('months');
});
s.step('board 6.2: lead time by type, customers, and what needs attention', () => {
  s.eq('lead time: fastest to slowest and the median, in working days', sh().ov.lead.aria,
    'Lead time in working days, PO to shipped complete, by type: Membrane 2 to 13, median 9, 17 orders; CCM 21 to 29, median 23, 9 orders; Unitized CCM 28 to 29, median 28, 3 orders; MEA 20 to 30, median 27, 5 orders; Stack 42 to 59, median 50.5, 6 orders; System 128 to 128, median 128, 1 order.');
  s.eq('its axis in round working days', sh().ov.lead.ticks.map((t) => t.label), ['0', '40', '80', '120', '160']);
  s.eq('a single order draws no range', sh().ov.lead.rows.map((r) => r.range), [true, true, true, true, true, false]);
  s.eq('customers by value ordered, split by type', sh().ov.customers.map((c) => [c.name, c.sub, c.value, c.segs.map((g) => g.cls)]), [
    ['Sawtooth H2 Hub', '5 orders', '$1,094,700', ['ty-ucc', 'ty-stk', 'ty-sys']], ['Northfork Utilities', '4 orders', '$755,400', ['ty-mem', 'ty-mea', 'ty-sys']],
    ['Ridgeline Power', '10 orders', '$469,460', ['ty-mem', 'ty-ccm', 'ty-mea', 'ty-stk']], ['Larkspur Hydrogen', '6 orders', '$269,300', ['ty-ccm', 'ty-stk']],
    ['Bluefin Hydrogen', '6 orders', '$205,160', ['ty-mem', 'ty-ccm', 'ty-stk']], ['Rockfish Hydrogen', '7 orders', '$163,400', ['ty-ccm', 'ty-ucc']],
    ['Tamarack Energy', '11 orders', '$108,500', ['ty-mem', 'ty-ccm', 'ty-mea']], ['Kestrel Fuel Systems', '5 orders', '$41,020', ['ty-mem', 'ty-ucc', 'ty-mea']]]);
  s.eq('its bars on one scale', sh().ov.customers.map((c) => c.style)[0], 'width: 100%');
  s.eq('needs attention: off track first, then by the date due; what, the reason, who it waits on', sh().ov.att.map((a) => [a.ref, a.pill, a.what + (a.hasLeft ? ' · ' + a.left : ''), a.status, a.wait]), [
    ['NOR-SYS-1019', 'Off track', 'Tera 250 kW skid, 1 system', 'Received at site was due Nov 3', 'Waiting on Sales · Sam'],
    ['TAM-MEM-1049', 'Off track', 'HP6-12, 30 m² of roll goods', 'Picked and packed was due Nov 12', 'Waiting on technical · Erin'],
    ['ROC-CCM-1039', 'At risk', 'TC-50, 60 pieces', 'Delivered is due Nov 17', 'Waiting on Sales · Sam'],
    ['TAM-MEM-1047', 'At risk', 'HP6-12, 15 samples · 5 left to ship', 'Shipped is due Nov 17', 'Waiting on technical · Erin'],
    ['KES-UCC-1040', 'At risk', 'UCC-50, 12 pieces', 'Delivered is due Nov 18', 'Waiting on Sales · Sam'],
    ['SAW-SYS-1055', 'At risk', 'Tera 250 kW skid, 1 system', 'Technical agreement is due Nov 18', 'Waiting on technical · Toru']]);
  s.click('Open TAM-MEM-1047, Tamarack Energy');
  s.eq('an order there opens its sheet', [s.c.sheet().kind, s.vals.ord.order.title], ['ord.order', 'TAM-MEM-1047 · Tamarack Energy']);
  s.click('Close', ED);
  s.clean('lead, customers, attention');
});

/* ================================================================ 3. a type's page */
s.step('board 6.3: Membrane, in its own terms', () => {
  nav('Membrane 20');
  s.eq('its head', [sh().crumb, sh().ty.word, sh().ty.sub, sh().ty.addLabel], ['Membrane', 'Membrane', 'HP membrane · samples cut to size, and roll goods by the m²', 'Add a membrane order']);
  s.eq('tiles: samples and roll goods apart', tiles(), [['Ordered', '$110,260', '20 orders · 3 open'], ['Shipped', '$98,260', '89% of what was ordered'], ['Samples', '134', '119 shipped · 15 to ship'],
    ['Roll goods', '280 m²', '250 m² shipped · 30 to ship'], ['On time', '16 of 18', '2 late: TAM-MEM-1049, BFH-MEM-1024'], ['Median lead time', '9 days', 'Working days, PO to shipped complete']]);
  s.eq('each unit by month: ordered beside shipped', sh().ty.pairs.map((p) => [p.head, p.sub, p.chart.grid.map((g) => g.label)]),
    [['Samples by month', '134 samples ordered, 119 shipped', ['20', '40']], ['Roll goods, m² by month', '280 m² ordered, 250 shipped', ['30', '60']]]);
  s.eq('a month with nothing draws nothing', sh().ty.pairs[0].chart.bars.length, 17);
  s.fire(s.find('March 2026: 20 samples ordered, 32 shipped', { handler: 'onMouseEnter' }), 'onMouseEnter');
  s.eq('a month hovered', sh().ty.pairs[0].chart.tip.rows.map((r) => r.word + ' ' + r.n), ['Ordered 20 samples', 'Shipped 32 samples']);
  s.eq('by model, a model’s samples and roll goods apart', sh().ty.models.map((m) => [m.name, m.unit, m.orders, m.qty, m.shipped, m.toShip, m.value, m.customers]), [
    ['HP6-12', 'Roll goods', '6', '180 m²', '150', '30', '$55,800', 'Tamarack, Ridgeline, Kestrel'], ['HP6-25', 'Roll goods', '2', '100 m²', '100', '0', '$31,000', 'Northfork'],
    ['HP6-12', 'Samples', '9', '101 samples', '86', '15', '$18,180', 'Tamarack, Kestrel, Bluefin, Ridgeline'], ['HP6-25', 'Samples', '3', '33 samples', '33', '0', '$5,280', 'Bluefin']]);
  s.eq('worked out from the spec: the roll goods’ area (no sizes on the samples here)', sh().ty.worked.map((w) => [w.label, w.value, w.sub]), [['Membrane', '280 m²', '250 m² shipped, from 8 lines']]);
  s.eq('each order’s lead time a dot, the late one ringed, the median marked', [sh().ty.dots.dots.length, sh().ty.dots.dots.filter((d) => d.late).map((d) => d.title), sh().ty.leadSub, sh().ty.dots.ticks.map((t) => t.label)],
    [17, ['BFH-MEM-1024: 13 working days, shipped after its date'], '17 orders shipped complete, median 9', ['0', '4', '8', '12', '16']]);
  s.eq('the same lead stacks', sh().ty.dots.dots.filter((d) => d.title.indexOf(': 8 working') > 0).map((d) => d.cy), [75, 64, 53, 42, 31]);
  s.eq('its customers', sh().ty.customers.map((c) => [c.name, c.orders, c.units, c.value]), [['Tamarack Energy', '8', '65 samples, 120 m²', '$48,900'], ['Northfork Utilities', '2', '100 m²', '$31,000'],
    ['Kestrel Fuel Systems', '3', '18 samples, 30 m²', '$12,540'], ['Ridgeline Power', '3', '12 samples, 30 m²', '$11,460'], ['Bluefin Hydrogen', '4', '39 samples', '$6,360']]);
  s.eq('its open orders, newest first', [sh().ty.open.map((r) => [r.ref, r.what, r.whatSub, r.shipped, r.whereText]), sh().ty.openSub], [[
    ['TAM-MEM-1052', 'HP6-12', '10 samples', '0 of 10 samples', 'Picked and packed'], ['TAM-MEM-1049', 'HP6-12', '30 m² of roll goods', '0 of 30 m²', 'Picked and packed, 4 days late'],
    ['TAM-MEM-1047', 'HP6-12', '15 samples', '10 of 15 samples', 'Shipped 10 of 15 samples']], '3 open orders, $12,000 to ship']);
  s.clean('membrane');
});
s.step('board 6.3: Stack, with a spares kit in kits', () => {
  nav('Stack 10');
  s.eq('stacks and kits apart', tiles().slice(2, 4), [['Stacks', '13', '8 shipped · 5 to ship'], ['Kits', '1', '0 shipped · 1 to ship']]);
  s.eq('by model: a custom stack and the kit under their own names', sh().ty.models.map((m) => [m.name, m.unit, m.orders, m.qty, m.value]),
    [['Tera 25-30-R5', 'stacks', '7', '10 stacks', '$930,000'], ['32-cell stack, custom manifold', 'stacks', '1', '1 stack', '$121,500'], ['Tera 10-30-R5', 'stacks', '2', '2 stacks', '$82,000'], ['Spares kit', 'kits', '1', '1 kit', '$4,500']]);
  s.eq('an order of a stack and a kit: counted once, its value to ship', [sh().ty.open.map((r) => r.ref), sh().ty.openSub], [['SAW-STK-1051', 'LAR-STK-1046', 'RID-STK-1043', 'SAW-STK-1042'], '4 open orders, $498,000 to ship']);
  s.eq('a stack order is added from here', [sh().ty.canAdd, sh().ty.addLabel], [true, 'Add a stack order']);
  s.click('Add a stack order');
  s.eq('Add order, the stack card picked', [s.c.sheet().kind, s.c.draft().kind, s.vals.ord.add.cards.find((c) => c.on === 'true').label], ['ord.add', 'stack', 'Stack']);
  s.click('Close', ED);
  s.clean('stack');
});

/* ================================================================ 4. Ordered and shipped */
s.step('board 6.4: the table, its totals and filters', () => {
  nav('Ordered and shipped');
  const tb = () => sh().tb;
  const sum = () => tb().sum.map((x) => x.a + x.b + x.c);
  s.eq('the totals', sum(), ['54 orders, 1 cancelled and not counted', 'Ordered $3,106,940', 'Shipped $1,780,940', 'To ship $1,326,000', '13 open']);
  s.eq('status and type, with their counts', [tb().shows.map((x) => x.label), tb().chips.map((c) => c.label + ' ' + c.n)],
    [['Open 13', 'Shipped 41', 'Cancelled 1', 'All 55'], ['All types 55', 'Membrane 21', 'CCM 12', 'Unitized CCM 3', 'MEA 7', 'Stack 10', 'System 2']]);
  s.eq('the newest 25 first', [rowsShown().length, rowsShown().slice(0, 5), tb().foot], [25, ['SAW-SYS-1055', 'RID-MEA-1054', 'ROC-CCM-1053', 'TAM-MEM-1052', 'SAW-STK-1051'], 'Showing the 25 newest of 55']);
  s.click('Show all 55');
  s.eq('then all of them', [rowsShown().length, tb().foot, tb().more], [55, '55 orders, newest first', null]);
  const r = (ref) => tb().rows.find((x) => x.ref === ref);
  s.eq('a row: what’s ordered, dates, value, shipped, where it is', ['TAM-MEM-1047', 'SAW-STK-1051', 'BFH-MEM-1037'].map((ref) => { const x = r(ref); return [x.what, x.whatSub, x.received, x.value, x.shipped, x.held, x.firm, x.whereText, x.whereSub]; }), [
    ['HP6-12', '15 samples', 'Nov 2', '$2,700', '10 of 15 samples', 'Nov 17', 'Want', 'Shipped 10 of 15 samples', 'The rest by Nov 17 · Waiting on technical · Erin'],
    ['Tera 25-30-R5', '1 stack, and 1 more line', 'Nov 5', '$97,500', '0 of 2', 'Jan 15, 2027', 'Want', 'Built and tested', 'Due Jan 8, 2027 · Waiting on technical · Toru'],
    ['HP6-12', '12 samples', 'Oct 1', '$2,160', '—', 'Oct 16', 'Want', 'Cancelled Oct 6', 'Bluefin paused the program']]);
  s.click('Open 13');
  s.eq('open: the totals follow (a part shipment counts its part)', [rowsShown().length, sum(), tb().chips.map((c) => c.n)], [13, ['13 orders', 'Ordered $1,327,800', 'Shipped $1,800', 'To ship $1,326,000', '13 open'], ['13', '3', '3', '0', '2', '4', '1']]);
  s.click('Stack 4', { within: 'Type' });
  s.eq('and a type', [rowsShown(), sum()], [['SAW-STK-1051', 'LAR-STK-1046', 'RID-STK-1043', 'SAW-STK-1042'], ['4 orders', 'Ordered $498,000', 'Shipped $0', 'To ship $498,000', '4 open']]);
  s.click('Stack 4', { within: 'Type' });
  s.eq('picked again, every type', rowsShown().length, 13);
  s.click('Clear filters');
  s.type('Customer', 'Tamarack Energy');
  s.eq('a customer', [rowsShown().length, sum()[0]], [11, '11 orders']);
  s.type('Customer', '');
  s.type('Find in the table', 'roc');
  s.eq('words: a PO number, a customer', [rowsShown().length, rowsShown()[0]], [7, 'ROC-CCM-1053']);
  s.type('Find in the table', 'tc-25');
  s.eq('or a model', rowsShown(), ['LAR-CCM-1045', 'ROC-CCM-1030', 'TAM-CCM-1017', 'ROC-CCM-1003']);
  s.key('Find in the table', 'Escape');
  s.eq('Escape clears it', [sh().tb.text, rowsShown().length], ['', 25]);
  s.click('Cancelled 1');
  s.eq('cancelled: listed, never counted', [rowsShown(), sum()[0]], [['BFH-MEM-1037'], '0 orders, 1 cancelled and not counted']);
  s.click('All 55');
  s.clean('filters');
});
s.step('board 6.4: sorting, and a row’s shipments in place', () => {
  s.click('Value');
  s.eq('by value, largest first (a tie, the newest)', [rowsShown().slice(0, 3), sh().tb.foot], [['SAW-SYS-1055', 'NOR-SYS-1019', 'RID-STK-1043'], 'Showing the 25 largest of 55']);
  s.click('Value');
  s.eq('then smallest', rowsShown().slice(0, 2), ['BFH-MEM-1018', 'BFH-MEM-1004']);
  s.click('Ordered');
  s.eq('by date again, newest first; the header says how', [rowsShown()[0], sh().tb.sortDate.sort, sh().tb.sortValue.sort], ['SAW-SYS-1055', 'descending', 'none']);
  s.click('Ordered');
  s.eq('oldest first', rowsShown()[0], 'TAM-MEM-1001');
  s.click('Ordered');
  showAll();
  const r = () => sh().tb.rows.find((x) => x.ref === 'ROC-CCM-1039');
  s.eq('a row that has shipped can show them; one that hasn’t, can’t', [r().hasShips, sh().tb.rows.find((x) => x.ref === 'SAW-STK-1051').hasShips], [true, false]);
  s.click('Show shipments of ROC-CCM-1039');
  s.eq('its shipments, in place', [r().open, r().shipHead, r().ships.map((x) => [x.on, x.what, x.note]), r().cls], [true,
    'Shipped complete Nov 12, 4 working days after the date it was held to, Nov 6', [['Nov 5', '40 pieces', '$25,600'], ['Nov 12', '20 pieces', '$12,800']], 'ty-ccm exp']);
  s.click('Hide shipments of ROC-CCM-1039');
  s.eq('and folded again', r().open, false);
  s.click('Show shipments of RID-MEM-1036');
  s.eq('on time', r && sh().tb.rows.find((x) => x.ref === 'RID-MEM-1036').shipHead, 'Shipped complete Oct 5, by the date it was held to, Oct 5');
  s.click('Open the order', { within: 'oa-ships' });
  s.eq('Open the order from there', s.vals.ord.order.title, 'RID-MEM-1036 · Ridgeline Power');
  s.click('Close', ED);
  s.clean('sort and shipments');
});

/* ================================================================ 5. money: Sales and leaders only */
s.step('money: who sees it', () => {
  const sees = {};
  ['corey', 'dana', 'toru', 'erin', 'sam', 'priya', 'maya', 'ken'].forEach((n) => { as(n + '@celadyne.com'); sees[n] = s.ns.ORDERS.seesMoney(s.c); });
  as('');
  sees.nobody = s.ns.ORDERS.seesMoney(s.c);
  s.eq('the CTO, the CEO, leads and the owner of an objective that takes orders; not an engineer; not signed out', sees,
    { corey: true, dana: true, toru: true, erin: true, sam: true, priya: false, maya: false, ken: false, nobody: false });
  as('corey@celadyne.com');
});
s.step('money: an engineer sees units, dates and steps, and no dollar anywhere', () => {
  as('priya@celadyne.com');
  nav('Overview');
  s.eq('tiles in orders', tiles().slice(0, 3), [['Orders', '54', '1 cancelled, not counted'], ['Shipped complete', '41', '76% of the orders'], ['Open', '13', 'Not shipped complete']]);
  s.eq('a row per type without value', [sh().ov.types[0].value, s.has('Shipped of ordered'), s.has('Ordered', { tag: 'th' })], ['$110,260', false, false]);
  s.eq('customers by orders, in the order of their orders', sh().ov.customers.map((c) => c.name + ' ' + c.value),
    ['Tamarack Energy 11 orders', 'Ridgeline Power 10 orders', 'Rockfish Hydrogen 7 orders', 'Bluefin Hydrogen 6 orders', 'Larkspur Hydrogen 6 orders', 'Kestrel Fuel Systems 5 orders', 'Sawtooth H2 Hub 5 orders', 'Northfork Utilities 4 orders']);
  s.eq('no dollar on the overview', dollars(), []);
  nav('Membrane 20');
  s.eq('a type’s page: no dollar; models and customers in the order of their orders', [dollars(), sh().ty.models.map((m) => m.name + ' ' + m.unit), sh().ty.customers.map((c) => c.name), sh().ty.openSub],
    [[], ['HP6-12 Samples', 'HP6-12 Roll goods', 'HP6-25 Samples', 'HP6-25 Roll goods'], ['Tamarack Energy', 'Bluefin Hydrogen', 'Kestrel Fuel Systems', 'Ridgeline Power', 'Northfork Utilities'], '3 open orders']);
  s.eq('nor an Add button', sh().ty.canAdd, false);
  nav('Ordered and shipped');
  showAll();
  s.eq('the table: no Value column, totals in orders, no sort by value', [s.has('Value', { tag: 'th' }), sh().tb.sum.map((x) => x.a + x.b + x.c), dollars()], [false, ['54 orders, 1 cancelled and not counted', '41 shipped complete', '13 open'], []]);
  s.click('Show shipments of ROC-CCM-1039');
  s.eq('shipments without their value', sh().tb.rows.find((x) => x.ref === 'ROC-CCM-1039').ships.map((x) => [x.what, x.note]), [['40 pieces', ''], ['20 pieces', '']]);
  s.click('Open ROC-CCM-1039, Rockfish Hydrogen');
  s.eq('the order’s sheet: no price, no total, no invoice; its steps as for everyone', [dollars(), s.vals.ord.order.money, s.vals.ord.order.hasInvoice, s.vals.ord.order.title], [[], false, false, 'ROC-CCM-1039 · Rockfish Hydrogen']);
  s.click('Close', ED);
  s.click('Export CSV');
  s.eq('the spreadsheet: no prices or values', [sh().exp.head.map((h) => h.t), /\$|Unit price|value/i.test(decodeURIComponent(sh().exp.href.slice(sh().exp.href.indexOf(',') + 1)))],
    [['PO number', 'Customer', 'Customer PO', 'Order date', 'Type', 'Line', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Taken by', 'Delivered by',
      'Shipped on', 'Carrier', 'Tracking', 'Exporter ref', 'Delivered on', 'Finished on', 'Installed on', 'Site acceptance on', 'Serial numbers or names', 'Number made',
      'Total blade height, mil', 'Coating', 'Transfer press', 'Anode blade height, mil', 'Cathode blade height, mil', 'Frame lamination', 'Bonding press', 'Cells per stack, as built', 'Compression',
      'Control software', 'Stacks fitted', 'Dimensions as made', 'Thickness as made', 'Membrane area as made', 'Active area as made', 'Frame as made', 'Height as built', 'Weight as built',
      'Footprint as built', 'Shipping weight as built', 'Production notes'], false]);
  s.click('Close', ED);
  s.eq('no Add order for an engineer', s.has('Add order'), false);
  s.clean('money hidden');
  as('');
  s.eq('signed out: no money either', dollars(), []);
  as('toru@celadyne.com');
  s.ok(dollars().length > 50, 'a lead sees it');
  as('corey@celadyne.com');
});
s.step('money: an invoice overdue is a reason only for those who see money', () => {
  big('corey@celadyne.com');
  const o = byNo(1055), d = (iso) => DATA.D(iso);
  Object.assign(o, { receivedOn: d('2026-10-01'), agreement: { answer: 'agree', deviations: '', reasons: '', shipOn: o.shipBy, note: '', on: d('2026-10-02'), by: 'toru@celadyne.com', at: 1, customer: null, approval: null },
    payPlan: [{ id: 'm-po', share: 30, at: 'po', invoice: { number: 'INV-1055-1', amount: 207000, on: d('2026-10-02'), dueOn: d('2026-11-01'), by: 'sam@celadyne.com', at: 1 } }, { id: 'm-ship', share: 60, at: 'ship' }, { id: 'm-sat', share: 10, at: 'sat' }] });
  s.c.D.version++;
  s.render();
  const att = () => sh().ov.att.map((a) => [a.ref, a.pill, a.status]);
  s.eq('the CTO: at risk, for its invoice', att().find((a) => a[0] === 'SAW-SYS-1055'), ['SAW-SYS-1055', 'At risk', 'Invoice INV-1055-1 was due Nov 1']);
  s.eq('counted in the tile', sh().ov.tiles[5].value, '6');
  as('priya@celadyne.com');
  s.eq('an engineer: not there, nor counted', [att().some((a) => a[0] === 'SAW-SYS-1055'), sh().ov.tiles[5].value, sh().ov.tiles[5].sub], [false, '5', '2 off track · 3 at risk']);
  s.clean('invoice reason');
  big('corey@celadyne.com');
});

/* ================================================================ 6. a row's menu: the person's own next steps */
s.step('a row’s menu, by person', () => {
  nav('Ordered and shipped');
  showAll();
  const LINKS = ['Open in Sales', 'Open in Execution'];
  s.eq('the CTO: every step of hers to take, Delete order (an admin’s), and the links', actsOf('TAM-MEM-1047'),
    [['Open the order', 'Record shipment (5 left to ship)', 'Technical update', 'Change order', 'Order again', 'Cancel order', 'Delete order'], LINKS, '']);
  as('erin@celadyne.com');
  /* a lead may add an order (with no objective, November 18), so Order again is on every order; it is no step of it */
  s.eq('the lead of the delivering division: technical steps', actsOf('TAM-MEM-1047'), [['Open the order', 'Record shipment (5 left to ship)', 'Technical update', 'Order again'], LINKS, '']);
  s.eq('not on another division’s', actsOf('SAW-STK-1051'), [['Open the order', 'Order again'], LINKS, 'Nothing for you to do on it now.']);
  as('toru@celadyne.com');
  s.eq('Toru on his division’s stack: Built and tested', actsOf('SAW-STK-1051'), [['Open the order', 'Mark Built and tested done', 'Technical update', 'Order again'], LINKS, '']);
  as('sam@celadyne.com');
  s.eq('the Sales owner: Sales’ steps', actsOf('ROC-CCM-1039'), [['Open the order', 'Record delivery', 'Change order', 'Order again', 'Cancel order'], LINKS, '']);
  s.eq('Sam sees Add order', s.has('Add order'), true);
  as('dana@celadyne.com');
  s.eq('the CEO: as the CTO', actsOf('TAM-MEM-1047')[0], ['Open the order', 'Record shipment (5 left to ship)', 'Technical update', 'Change order', 'Order again', 'Cancel order', 'Delete order']);
  as('priya@celadyne.com');
  s.eq('an engineer: open it', actsOf('TAM-MEM-1047'), [['Open the order'], LINKS, 'Nothing for you to do on it now.']);
  as('');
  s.eq('signed out', actsOf('TAM-MEM-1047'), [['Open the order'], LINKS, 'Sign in to the Hub to act on it.']);
  as('corey@celadyne.com');
  s.c.setState({ ro: true });
  s.render();
  s.eq('read-only: open it, nothing else; no Add order', [actsOf('TAM-MEM-1047')[0], s.has('Add order')], [['Open the order'], false]);
  s.c.setState({ ro: false });
  s.render();
  const m = menuOf('TAM-MEM-1047');
  s.eq('the menu says whose it is', m.head, 'TAM-MEM-1047 · Corey');
  s.click('Open in Execution', { within: 'oa-menu' });
  s.eq('a link hands the objective over', [JSON.parse(global.window.sessionStorage.getItem('celadyne-calm-open')), s.c.state.menu], [{ app: 'exec', objective: FC }, '']);
  s.clean('menus');
});
s.step('Record shipment from a row saves, and the row follows', () => {
  menuOf('TAM-MEM-1047');
  s.click('~Record shipment', { within: 'oa-menu' });
  s.eq('the shipment sheet Execution uses, the rest offered', [s.c.sheet().kind, s.vals.ord.ship.rows[0].v], ['ord.ship', '5']);
  s.type('Carrier', 'UPS', ED);
  s.click('Record shipment', { within: 'Editor', nth: 0 });
  s.ok(toasts().indexOf('Shipped. Sales is asked to confirm delivery.') >= 0, 'shipped');
  const r = sh().tb.rows.find((x) => x.ref === 'TAM-MEM-1047');
  s.eq('the row: all shipped, Sales’ step now', [r.shipped, r.whereText, r.hasShips], ['15 of 15 samples', 'Delivered', true]);
  s.eq('saved in the Orders document', byNo(1047).shipments.length, 2);
  nav('Overview');
  s.eq('it leaves Needs attention', sh().ov.att.map((a) => a.ref).indexOf('TAM-MEM-1047'), -1);
  s.clean('shipped');
});

/* ================================================================ 7. Add order and Order again */
s.step('Add order: who takes it in Sales, who delivers it in Execution', () => {
  big('sam@celadyne.com');
  s.click('Add order');
  const a = () => s.vals.ord.add;
  s.eq('the Sales objectives Sam may add for; one, so it is picked; a lead may leave it with none', [a().takes.opts.map((o) => o.label), a().takes.v, a().sub],
    [['No objective', 'Close three utility pilot agreements (Business Development, Q4 2026)'], BD, 'Close three utility pilot agreements · will be PO-1056']);
  s.clean('add, Sam');
  s.click('Close', ED);
  big('corey@celadyne.com');
  s.c.D.portfolio.objectives.find((o) => o.id === 'OBJ-BD-2027Q1-01').orders = { takes: true };
  s.c.D.version++;
  s.render();
  s.click('Add order');
  s.eq('the CTO picks among every objective that takes orders; none to start with', [a().takes.v, a().takes.opts.length > 1, a().sub, a().takes.hint],
    ['none', true, 'No Sales objective · will be PO-1056', 'No Sales objective lists it. The CTO, the CEO and leads manage it here until one takes it.']);
  s.click('~Membrane', { within: 'ord-what' });
  s.type('Customer', 'Tamarack Energy', ED);
  s.type('Line 1 product', 'PRD-HP', ED);
  s.type('Line 1 model', 'M-HP12', ED);
  s.type('Line 1 quantity', '20', ED);
  s.type('Line 1 unit price', '180', ED);
  s.type('~Desired ship date', '2026-12-04', ED);
  s.type('Taken by, in Sales', BD, ED);
  s.eq('who it is', a().takes.hint, 'Sam Rivera.');
  s.click('Add order', ED);
  s.ok(toasts().indexOf('TAM-MEM-1056 added. Serial numbers CT-1 thru CT-20.') >= 0, 'added, its samples named');
  const o = byNo(1056);
  s.eq('stored with both objectives', [o.salesObjectiveId, o.deliveringObjectiveId, o.lines[0].qty, o.receivedOn], [BD, FC, 20, s.c.D.today]);
  s.eq('its 20 samples named, Tamarack’s first; it follows them', [o.lines[0].made, o.serials, s.c.D.orders.numbering.customers['tamarack energy'].sn], [{ names: 'CT-1 thru CT-20' }, true, 20]);
  s.eq('this year’s overview counts it', [sh().ov.tiles[0].value, sh().types[0].label + ' ' + sh().types[0].n], ['$3,110,540', 'Membrane 21']);
  s.clean('added');
});
s.step('Order again: a copy, its dates asked again', () => {
  Object.assign(byNo(1040), { notes: 'Rush: their line restarts Dec 1.', customerReqs: '12 pieces, framed, 50 cm² active.', customerPo: 'KES-PO-77' });
  s.c.D.version++;
  nav('Ordered and shipped');
  menuOf('KES-UCC-1040');
  s.click('Order again', { within: 'oa-menu' });
  const a = () => s.vals.ord.add, d = () => s.c.draft();
  s.eq('what’s ordered copied with the customer’s requirements; their PO number, the ship date and the notes cleared; today’s date; the same Sales objective',
    [a().sub, d().customer, d().lines.map((l) => [l.productId, l.qty, l.unitPrice]), d().customerReqs, d().customerPo, d().shipBy || '', d().notes, d().receivedOn, a().takes.v, a().takes.hint],
    ['Copied from KES-UCC-1040 · Close three utility pilot agreements · will be KES-UCC-1057', 'Kestrel Fuel Systems', [['PRD-UCC', '12', '940']], '12 pieces, framed, 50 cm² active.', '', '', '', '2026-11-16', BD, 'Sam Rivera, as on KES-UCC-1040.']);
  s.type('~Desired ship date', '2026-12-18', ED);
  s.click('Add order', ED);
  s.ok(toasts().indexOf('KES-UCC-1057 added. Serial numbers CT-1 thru CT-12.') >= 0, 'the copy added, its own names');
  s.eq('a new order, its own number', [byNo(1057).lines[0].qty, byNo(1057).customer, rowsShown()[0]], [12, 'Kestrel Fuel Systems', 'KES-UCC-1057']);
  s.click('Open KES-UCC-1057, Kestrel Fuel Systems');
  s.eq('its sheet links to Sales and Execution, and offers Order again', [s.vals.ord.order.others.map((x) => x.label), s.vals.ord.order.canAgain],
    [['Close three utility pilot agreements, in Sales', 'Run full roll-to-roll membrane production, in Execution'], true]);
  s.click('Order again', ED);
  s.eq('from the sheet too', [s.c.sheet().kind, s.c.sheet().data.copyOf], ['ord.add', byNo(1057).id]);
  s.click('Close', ED);
  s.clean('order again');
});

/* ================================================================ 8. Export CSV */
s.step('Export CSV: a row per order line, what the filters show', () => {
  big('corey@celadyne.com');
  nav('Ordered and shipped');
  s.click('Stack 10', { within: 'Type' });
  s.click('Export CSV');
  const x = sh().exp;
  s.eq('its head, with money', [x.title, x.sub, x.file, x.head.map((h) => h.t).slice(9, 13)], ['Export CSV', '10 orders, 11 lines · Last 12 months, Nov 17, 2025 to Nov 16', 'orders-last12-2026-11-16.csv', ['Unit price', 'Line value', 'Shipped', 'Shipped value']]);
  s.eq('the first lines: an order of two lines takes two', x.preview.slice(0, 2).map((r) => r.cells.map((c) => c.t).slice(0, 11)), [
    ['SAW-STK-1051', 'Sawtooth H2 Hub', '', '2026-11-05', 'Stack', '1', 'Tera 25-30-R5', '1', 'stacks', '93000', '93000'],
    ['SAW-STK-1051', 'Sawtooth H2 Hub', '', '2026-11-05', 'Stack', '2', 'Spares kit', '1', 'kits', '4500', '4500']]);
  s.eq('a download of it all, marked as UTF-8', [/^data:text\/csv;charset=utf-8,%EF%BB%BF/.test(x.href), decodeURIComponent(x.href.split(',')[1]).split('\r\n').length], [true, 13]);
  s.click('Copy as CSV', ED);
  s.ok(toasts().indexOf('11 lines copied as CSV.') >= 0, 'copied');
  s.click('Close', ED);
  s.click('Clear filters');
  s.clean('export');
});

/* ================================================================ 9. periods, the find box, Settings */
s.step('periods', () => {
  nav('Overview');
  s.type('Period', 'quarter');
  s.eq('this quarter', [sh().period.opts[2].label, sh().ov.tiles[0].value, sh().ov.tiles[0].sub, sh().ov.months.labels.map((l) => l.label)], ['This quarter, Q4 2026', '$1,403,380', '19 orders · 1 cancelled', ['Oct', 'Nov']]);
  s.type('Period', 'lastYear');
  s.eq('last year: none', [sh().ov.tiles[0].value, sh().ov.months.labels.length, sh().ov.noLead, sh().ov.hasCustomers], ['$0', 12, true, false]);
  nav('Ordered and shipped');
  s.eq('the table says so', [sh().tb.noRows, sh().tb.noRowsText, sh().tb.canExport], [true, 'No orders received in this period.', false]);
  s.type('Period', 'all');
  s.eq('all time', [sh().tb.sum[0].b, sh().period.v], ['54 orders', 'all']);
  nav('Overview');
  s.eq('the period stays as the pages change', sh().period.v, 'all');
  s.type('Period', 'year');
  s.clean('periods');
});
s.step('the find box opens the table, filtered', () => {
  s.type('Find an order', 'larkspur');
  s.eq('to the table, Larkspur’s orders', [sh().crumb, rowsShown().length, sh().tb.text], ['Ordered and shipped', 6, 'larkspur']);
  s.key('Find an order', 'Escape');
  s.eq('Escape clears it', sh().tb.text, '');
  s.clean('find');
});
s.step('Settings: theme, sign-in, who sees money, order processes and PO numbers', () => {
  s.click('Settings', { within: 'oa-pages' });
  s.eq('its sections; the CTO also sees the orders deleted, the corrections (November 19) and the older orders’ serial numbers (December 1)', s.all((e) => e.tag === 'section' && e.parent && s.c.sheet()).map((e) => e.attrs['aria-label']).filter(Boolean).slice(0, 9),
    ['Appearance', 'Hub sign-in', 'Order processes', 'PO numbers', 'Serial numbers', 'Deleted orders', 'Corrections', 'Broker', 'Access']);
  s.expect('Prices and values show for the CTO, the CEO, leads and the owners of objectives that take orders. Everyone else sees units, dates and steps.');
  s.click('Dark');
  s.eq('the theme, kept in this browser for the suite', [s.vals.theme, store.rd_theme], ['dark', 'dark']);
  s.click('Edit order processes');
  s.eq('the processes sheet, over Settings', s.c.state.sheets.map((x) => x.kind), ['oa.settings', 'ord.procs']);
  s.c.closeAllSheets();
  s.render();
  s.clean('settings');
});
s.step('a change of person closes the menus and folds the rows', () => {
  nav('Ordered and shipped');
  s.click('Show shipments of ROC-CCM-1039');
  s.click('Actions for ROC-CCM-1039');
  as('erin@celadyne.com');
  s.eq('nothing left open', [s.c.state.menu, Object.keys(s.c.state.oa_open).length], ['', 0]);
  s.clean('viewer');
});
/* ================================================================ 10. No objective (November 18) */
s.step('No objective: the CTO, the CEO and leads add an order with none and move it along', () => {
  big('maya@celadyne.com');
  s.eq('an engineer adds nothing and imports nothing', [s.all('Add order').length, s.all('Import CSV').length], [0, 0]);
  big('corey@celadyne.com');
  s.click('Add order');
  const a = () => s.vals.ord.add;
  s.click('~Stack', { within: 'ord-what' });
  s.type('Customer', 'Juniper Labs', ED);
  s.type('Line 1 product', 'PRD-STK', ED);
  s.type('Line 1 model', 'M-T25', ED);
  s.type('Line 1 quantity', '1', ED);
  s.type('Line 1 unit price', '48000', ED);
  s.type('~Desired ship date', '2027-01-15', ED);
  s.eq('one objective takes orders, so it is picked; the one that delivers stacks suggested', [a().takes.v, a().deliv], [BD, EL]);
  s.type('Taken by, in Sales', 'none', ED);
  s.type('Delivered by, in Execution', 'none', ED);
  s.eq('none there either', [a().deliv, a().delivHint], ['none', 'No Execution objective lists it, so nothing tracks it there. The CTO, the CEO and leads move it along here.']);
  s.click('Add order', ED);
  s.eq('added; the agreement is the CTO’s, the CEO’s and leads’', toasts(), ['JUN-STK-1056 added. Serial number CT-1. The CTO, the CEO and leads are asked to agree by Nov 18.']);
  const o = byNo(1056);
  s.eq('stored with no objective', [o.salesObjectiveId, o.deliveringObjectiveId, o.customer], ['', '', 'Juniper Labs']);
  nav('Ordered and shipped');
  s.eq('in the table, the newest, waiting on those who manage it', [rowsShown()[0], sh().tb.rows[0].whereText, sh().tb.rows[0].whereSub], ['JUN-STK-1056', 'Agreement', 'Agree by Nov 18 · Waiting on technical · the CTO, the CEO and leads']);
  s.click('Open JUN-STK-1056, Juniper Labs');
  const v = () => s.vals.ord.order;
  s.eq('its sheet: no objective, who manages it, nothing tracks it in Execution, no links', [v().salesObj, v().salesOwners, v().delivObj, v().delivOwners, v().trk.ruleText, v().others.length],
    ['No objective', 'The CTO, the CEO and leads', 'No objective', 'The CTO, the CEO and leads', 'No Execution objective delivers it, so it isn’t tracked there. Pick one in Change order to hand it over.', 0]);
  s.c.closeAllSheets();
  as('maya@celadyne.com');
  s.eq('an engineer only opens it', actsOf('JUN-STK-1056'), [['Open the order'], [], 'Nothing for you to do on it now.']);
  as('toru@celadyne.com');
  s.eq('any lead moves it along', actsOf('JUN-STK-1056'), [['Open the order', 'Answer the agreement (Due Nov 18)', 'Technical update', 'Change order', 'Order again', 'Cancel order'], [], '']);
  as('dana@celadyne.com');
  s.click('Open JUN-STK-1056, Juniper Labs');
  s.click('Answer', { within: 'Technical agreement' });
  s.type('~Agreed ship date', '2027-01-15', ED);
  s.click('Record agreement');
  s.eq('the CEO answers it', [byNo(1056).agreement && byNo(1056).agreement.answer, byNo(1056).agreement && byNo(1056).agreement.by], ['agree', 'dana@celadyne.com']);
  s.c.closeAllSheets();
  s.clean('no objective');
});
s.step('No objective: picked later, Change order hands it over', () => {
  as('corey@celadyne.com');
  menuOf('JUN-STK-1056');
  s.click('Change order', { within: 'oa-menu' });
  const a = () => s.vals.ord.add;
  s.eq('both still none', [a().takes.v, a().deliv], ['none', 'none']);
  s.type('Taken by, in Sales', BD, ED);
  s.type('Delivered by, in Execution', FC, ED);
  s.click('Save changes', ED);
  const o = byNo(1056);
  s.eq('handed over to both owners', [o.salesObjectiveId, o.deliveringObjectiveId, o.history[o.history.length - 1].what], [BD, FC, 'Changed: taken by Close three utility pilot agreements, delivered by Run full roll-to-roll membrane production']);
  as('sam@celadyne.com');
  s.eq('now Sam’s, with links to Sales and Execution', actsOf('JUN-STK-1056')[1], ['Open in Sales', 'Open in Execution']);
  as('maya@celadyne.com');
  s.clean('handed over');
});

/* ================================================================ 11. Import CSV (November 18) */
const IMP = [
  'PO number,Customer,Customer PO,Order date,Product,Quantity,Unit price,Shipped,Shipped on,Delivered on,Invoice,Invoiced on,Paid on,Where it is,Region',
  '4471,Juniper Labs,JL-88,2025-03-03,HP6-12,10,180,10,2025-03-20,2025-03-24,INV-77,2025-03-24,2025-04-20,Done,West',
  '4471,Juniper Labs,JL-88,2025-03-03,Tera CCM,5,400,5,2025-03-20,,,,,Done,West',
  '4485,Juniper Labs,JL-91,2025-05-10,Tera CCM,8,400,8,2025-06-01,,,,,,West',
  '4480,Juniper Labs,JL-90,2026-10-02,HP6-12,20,175,5,,,,,,,West',
  'TAM-MEM-1047,Tamarack Energy,,2026-09-01,HP6-12,15,180,,,,,,,,West',
  '4490,Old Co,,2024-01-05,HP6-12,3,100,,,,,,,Cancelled,East',
  '4491,,,2026-01-05,HP6-12,3,100,,,,,,,,East'
].join('\n');
s.step('Import CSV: pasted rows, their columns, what it adds and skips', () => {
  big('corey@celadyne.com');
  nav('Ordered and shipped');
  s.click('Import CSV');
  const m = () => s.vals.sh.imp;
  s.eq('the sheet', [s.c.sheet().kind, m().sub, m().hasFile, m().plan, m().noGo], ['oa.import', 'Add orders from a file, a row per order line, with their history and technical update', false, null, true]);
  const tpl = decodeURIComponent(m().template.href.slice(m().template.href.indexOf(',') + 1));
  s.eq('a template: the columns Export CSV writes', [m().template.file, tpl.split('\r\n')[0].replace(/^﻿/, '').split(',').slice(0, 6)], ['orders-import-template.csv', ['PO number', 'Customer', 'Customer PO', 'Order date', 'Type', 'Line']]);
  s.type('~Or paste the rows', IMP, ED);
  s.eq('read: its rows and columns, matched by name', [m().fileWords, m().notRead, m().hasMissing, m().fields.find((f) => f.k === 'if-customer').v, m().hist.find((f) => f.k === 'if-paidOn').v],
    ['Pasted: 7 rows under its header, 15 columns', 'Not read: Region.', false, '1', '12']);
  /* a new customer's code and our next numbers; HP6-12 is two models' name here, the one with a type is taken */
  s.eq('what it adds', [m().plan.sum, m().plan.adds.map((x) => [x.label, x.from, x.customer, x.date, x.what, x.money, x.where, x.objs])], ['3 orders to add, 4 lines · 2 skipped · 1 order with a problem, left out', [
    ['JUN-MEM-1056', 'From 4471', 'Juniper Labs', 'Mar 3, 2025', 'HP6-12, 10 samples, Tera CCM, 5 pieces', '$3,800', 'Done', 'No objective'],
    ['JUN-CCM-1057', 'From 4485', 'Juniper Labs', 'May 10, 2025', 'Tera CCM, 8 pieces', '$3,200', 'Done', 'No objective'],
    ['JUN-MEM-1058', 'From 4480', 'Juniper Labs', 'Oct 2, 2026', 'HP6-12, 20 samples', '$3,500', 'Picked and packed · On track', 'No objective']]]);
  s.eq('skipped and left out', [m().plan.skipped.map((x) => x.po + ': ' + x.why), m().plan.problems.map((x) => x.text)],
    [['TAM-MEM-1047: Already here as TAM-MEM-1047', '4490: Cancelled in the file'], ['Row 8 (4491): no customer']]);
  s.eq('worth a look', m().plan.warns.map((x) => x.text), ['Row 5: 5 shipped with no date, not recorded']);
  s.check('~Close the steps the file has no date for', false, ED);
  s.eq('unticked, an order shipped complete waits for its delivery', m().plan.adds.map((x) => x.where), ['Done', 'Delivered · Off track', 'Picked and packed · On track']);
  s.check('~Close the steps the file has no date for', true, ED);
  s.type('Order notes, its column', '14', ED);
  s.eq('Region read as the notes', [m().notRead, m().hasNotRead], ['', false]);
  s.type('Customer PO, its column', '1', ED);
  s.eq('a column is read once: Customer’s taken, so a needed column is left out', [m().fields.find((f) => f.k === 'if-customer').v, m().missing, m().plan, m().noGo],
    ['', 'Pick the column for Customer to see what it adds.', null, true]);
  s.type('Customer, its column', '1', ED);
  s.type('Customer PO, its column', '2', ED);
  s.click('Import 3 orders', ED);
  s.eq('imported; outside this year, so all time', [toasts(), s.c.sheet(), sh().period.v], [['Imported 3 orders. Showing all time.'], null, 'all']);
  s.clean('imported');
});
s.step('Import CSV: the orders and their history', () => {
  const ORD = s.ns.ORD, list = ORD.orderList(doc()).filter((o) => o.importedAs || /^Imported/.test(((o.history || [])[0] || {}).text || ''));
  s.eq('three orders, the numbers in the file kept to find them by, Region as their notes, no objective', list.map((o) => [ORD.label(o), o.importedAs || '', o.customer, o.customerPo, o.notes || '', o.salesObjectiveId, o.deliveringObjectiveId]), [
    ['JUN-MEM-1058', '4480', 'Juniper Labs', 'JL-90', 'West', '', ''], ['JUN-CCM-1057', '4485', 'Juniper Labs', 'JL-91', 'West', '', ''], ['JUN-MEM-1056', '4471', 'Juniper Labs', 'JL-88', 'West', '', '']]);
  const v = (o) => ORD.view(o, { P: s.c.D.portfolio, today: s.c.D.today, users: s.c.D.roster.users });
  s.eq('their history', list.map((o) => [ORD.label(o), o.history[0].what, o.shipments.length, o.acceptance ? iso(o.acceptance.on) : null, o.invoice ? o.invoice.number + ' ' + iso(o.invoice.on) : null, (o.payments || []).length, v(o).closed]), [
    ['JUN-MEM-1058', 'Imported from rows pasted in as 4480', 0, null, null, 0, false],
    ['JUN-CCM-1057', 'Imported from rows pasted in as 4485, with a shipment', 1, null, null, 0, true],
    ['JUN-MEM-1056', 'Imported from rows pasted in as 4471, with a shipment, its delivery, its invoice and its payment', 1, '2025-03-24', 'INV-77 2025-03-24', 1, true]]);
  const c = list.find((o) => o.no === 1057);
  s.eq('what the file has no date for, closed', c.steps.filter((x) => x.skipped).map((x) => x.id + ': ' + x.skipped.reason), ['pick: Imported: no date for it in the file', 'deliver: Imported: no date for it in the file', 'invoice: Imported: no date for it in the file', 'pay: Imported: no date for it in the file']);
  s.type('Find an order', '4471');
  s.eq('found by the number in the file', rowsShown(), ['JUN-MEM-1056']);
  s.key('Find an order', 'Escape');
  s.click('Import CSV');
  s.type('~Or paste the rows', IMP, ED);
  s.eq('again: nothing new', [s.vals.sh.imp.plan.sum, s.vals.sh.imp.noGo, s.vals.sh.imp.goLabel], ['0 orders to add, 0 lines · 5 skipped · 1 order with a problem, left out', true, 'Import']);
  s.c.closeAllSheets();
  s.clean('history');
});
s.step('Import CSV: the technical update’s columns, by the names the update shows them by', () => {
  big('corey@celadyne.com');
  nav('Ordered and shipped');
  s.click('Import CSV');
  const m = () => s.vals.sh.imp;
  s.eq('none read before a file', [m().techSum, m().tech.length, m().techToggle], ['None of its columns is the technical update’s.', 0, 'Pick from all 27']);
  s.type('~Or paste the rows', ['PO number,Customer,Order date,Product,Quantity,Shipped,Shipped on,Exporter ref,CCMs finished,Number of CCMs made,CCM nomenclature,Coating,Anode blade height,Membrane area as made,Notes on the CCMs,Region',
    '4501,Juniper Labs,2026-09-01,TC-25,40,40,2026-09-20,EX-9,2026-09-18,42,JUN-CCM-01 to -42,Slot die,5.5,"100 x 100 mm",Two scrapped for streaks,West'].join('\n'), ED);
  s.eq('the columns read, each saying the types it is for, apart from the order’s', [m().techSum, m().tech.map((f) => f.label), m().hist.find((f) => f.k === 'if-exporterRef').v, m().notRead, m().fields.length],
    ['7 columns read: what was made, how, and when it was finished.', ['Finished on', 'Serial numbers or names', 'Number made', 'Coating (CCM)', 'Anode blade height, mil (CCM)', 'Membrane area as made (CCM, unitized CCM, MEA)', 'Production notes'], '7', 'Not read: Region.', 21]);
  s.click('Pick from all 27', ED);
  s.eq('all of them on asking', [m().tech.length, m().techToggle], [27, 'Show only those read']);
  s.type('Production notes, its column', '15', ED);
  s.eq('picked from the list: Region read as the notes, the update’s own notes column not', [m().tech.find((f) => f.k === 'if-techNotes').v, m().notRead], ['15', 'Not read: Notes on the CCMs.']);
  s.type('Production notes, its column', '14', ED);
  s.click('Show only those read', ED);
  s.eq('and back to those read', [m().tech.length, m().techToggle], [7, 'Pick from all 27']);
  s.eq('what it adds', [m().plan.sum, m().plan.warns.map((x) => x.text), m().plan.adds.map((x) => [x.label, x.where])], ['1 order to add, 1 line', [], [['JUN-CCM-1056', 'Done']]]);
  s.click('Import 1 order', ED);
  s.eq('imported', toasts(), ['Imported 1 order.']);
  s.click('Open JUN-CCM-1056, Juniper Labs');
  const u = () => s.vals.ord.order.upd;
  s.eq('its sheet: the update as technical would have recorded it', [u().fin, u().rows[0].items.map((x) => x.label + ': ' + x.value)],
    ['CCMs finished Sep 18, recorded by Corey Staller', ['CCM nomenclature: JUN-CCM-01 to -42', 'Number of CCMs made: 42', 'Coating: Slot die', 'Anode blade height, mil: 5.5', 'Membrane area as made: 100 × 100 mm', 'Production notes: Two scrapped for streaks']]);   // the notes' name (December 2)
  s.click(u().label, ED);
  const t = () => s.vals.ord.update.lines[0];
  s.eq('the technical update opens with it: CCM’s process record from before, read only, the rows for how they were made behind a button (December 2)',
    [t().names, t().count, t().proc.map((p) => p.label + ' ' + p.v), t().build.old.items.map((p) => p.label + ' ' + p.value), t().build.closed, t().notes, s.vals.ord.update.finished],
    ['JUN-CCM-01 to -42', '42', [], ['Coating Slot die', 'Anode blade height, mil 5.5'], true, 'Two scrapped for streaks', '2026-09-18']);
  s.c.closeAllSheets();
  s.clean('technical update');
});
s.step('Import CSV: a file, its encoding, and its size', () => {
  s.click('Import CSV');
  const m = () => s.vals.sh.imp;
  const pick = (name, buf, size) => s.fire(s.find('Choose a CSV file'), 'onChange', { target: { value: '', files: [{ name: name, size: size || buf.length, arrayBuffer: () => ({ then: (ok) => ok(buf) }) }] } });
  pick('juniper.csv', Buffer.from('\r\n;;;\r\nCustomer;Order date;Product;Quantity\r\nCafé Énergie;3/4/2026;HP6-12;4\r\n', 'latin1'));
  s.eq('a Windows-1252 file with semicolons, blank rows above its header', [m().fileWords, m().plan.sum, m().plan.adds.map((x) => x.customer + ' ' + x.date)], ['juniper.csv: 1 row under its header, 4 columns', '1 order to add, 1 line', ['Café Énergie Mar 4, 2026']]);
  pick('big.csv', Buffer.from('x'), 6 * 1024 * 1024);
  s.eq('over 5 MB: refused, the file before it kept', [toasts().slice(-1)[0], m().fileWords], ['big.csv is over 5 MB. Split it and import the parts.', 'juniper.csv: 1 row under its header, 4 columns']);
  s.c.closeAllSheets();
  as('toru@celadyne.com');
  s.eq('a lead imports too', s.all('Import CSV').length, 1);
  as('sam@celadyne.com');
  s.eq('so does the Sales lead', s.all('Import CSV').length, 1);
  as('maya@celadyne.com');
  s.eq('an engineer doesn’t', s.all('Import CSV').length, 0);
  s.clean('file');
});
/* ================================================================ 12. Deleting orders (November 18) */
s.step('Delete: the CTO and the CEO delete an order for good; its open gate in Execution goes, a passed one stays', () => {
  big('erin@celadyne.com');
  nav('Ordered and shipped');
  s.eq('a lead: no Select, no Delete order', [sh().tb.canPick, actsOf('TAM-MEM-1047')[0].indexOf('Delete order')], [false, -1]);
  as('corey@celadyne.com');
  /* TAM-MEM-1047 tracked in Fuel Cell's Execution: its agreement gate passed, its shipped gate open with a target */
  const o47 = byNo(1047), ex = s.c.D.docs['EXEC-DIV-FC'];
  ex.stageGateSets.push({ id: 'SGSET-ORD-T', objectiveId: FC, name: 'TAM-MEM-1047', orderId: o47.id, order: 9 });
  ex.stageGates.push({ id: 'SG-ORD-T1', objectiveId: FC, setId: 'SGSET-ORD-T', name: 'Technical agreement', orderId: o47.id, orderStepId: 'agree', orderPasses: 'answer', plannedDate: 2470, actualDate: 2465, order: 0 },
    { id: 'SG-ORD-T2', objectiveId: FC, setId: 'SGSET-ORD-T', name: 'Shipped', orderId: o47.id, orderStepId: 'ship', orderPasses: 'shipped', plannedDate: 2480, actualDate: null, order: 1 });
  ex.kpis.push({ id: 'KPI-ORD-T', objectiveId: FC, hostType: 'stageGate', hostId: 'SG-ORD-T2', name: 'Leak test', targetType: 'binary', orderId: o47.id });
  s.render();
  s.click('Open TAM-MEM-1047, Tamarack Energy');
  s.click('Delete order', ED);
  const d = () => s.vals.ord.del;
  s.eq('it asks first, saying what goes', [s.c.sheet().kind, d().title, d().rows.map((r) => [r.label, r.customer, r.where, r.money]), d().body, d().exec, d().care, d().noGo, d().goLabel], ['ord.delete', 'Delete TAM-MEM-1047?',
    [['TAM-MEM-1047', 'Tamarack Energy', 'Shipped 10 of 15 samples', '$2,700']],
    'Deleted for good: its lines, steps, shipments, invoices, payments and history. Key results stop counting it, and its PO number isn’t given out again.',
    'In Execution, 1 open gate with 1 target goes; 1 passed gate stays as a record.', 'It is still open. Cancel it instead to keep the record.', true, 'Delete order']);
  s.click('Delete order', ED);
  s.eq('not until ticked', [!!byNo(1047), s.c.sheet().kind], [true, 'ord.delete']);
  s.type('~Why, for the log', 'Entered twice', ED);
  s.check('~I understand it can’t be brought back', true, ED);
  s.click('Delete order', ED);
  s.eq('deleted: the order, its open gate and that gate’s target; the passed gate stays', [toasts(), s.c.sheet(), byNo(1047), ex.stageGates.filter((g) => g.orderId === o47.id).map((g) => g.id), ex.kpis.some((k) => k.id === 'KPI-ORD-T')],
    [['Deleted TAM-MEM-1047.'], null, undefined, ['SG-ORD-T1'], false]);
  s.eq('gone from the table; the counter keeps its number', [rowsShown().indexOf('TAM-MEM-1047'), doc().seq >= 1047, s.ns.ORD.nextNo(doc()) > 1055], [-1, true, true]);
  s.clean('one');
});
s.step('Delete: many at once, from Select in the table', () => {
  const p = () => sh().tb.pick;
  s.click('Select');
  s.eq('Select: a tick per row and one for every order the filters show', [p().words, p().has, sh().tb.rows[0].pick.checked, sh().tb.pickLabel, sh().tb.rows[0].span],
    ['Tick the orders to delete, or the box at the top for every one the filters show.', false, false, 'Done', 9]);
  const r0 = 'Select ' + sh().tb.rows[0].ref + ', ' + sh().tb.rows[0].customer;
  s.check(r0, true);
  s.check(r0, false);
  s.eq('a tick taken back', p().has, false);
  s.check(r0, true);
  s.click('Done');
  s.click('Select');
  s.eq('Done forgets the ticks', [p().has, sh().tb.rows[0].pick.checked], [false, false]);
  const m0 = menuOf(sh().tb.rows[0].ref);
  s.eq('Delete order on a row’s menu, in red', m0.acts.filter((a) => a.label === 'Delete order').map((a) => a.cls), ['mi bad']);
  s.click('Close menu');
  const cx = Object.keys(doc().orders).map((k) => doc().orders[k]).find((o) => o.cancelled);
  cx.cancelled.stoppedAt = 1;
  s.render();
  s.eq('on a cancelled order with work stopped, Delete is no step of it', actsOf(s.ns.ORD.label(cx)).filter((x, i) => i !== 1), [['Open the order', 'Order again', 'Delete order'], 'Nothing for you to do on it now.']);
  s.check('Select ' + sh().tb.rows[0].ref + ', ' + sh().tb.rows[0].customer, true);
  s.check('Select ' + sh().tb.rows[1].ref + ', ' + sh().tb.rows[1].customer, true);
  s.eq('two ticked', [p().words, p().delLabel], ['2 orders selected · ' + s.ns.ORD.money(sh().tb.rows.slice(0, 2).reduce((a, r) => a + s.ns.ORD.value(doc().orders[r.id]), 0)), 'Delete 2 orders']);
  s.click('Clear', { within: 'oa-pickbar' });
  const cust = sh().tb.rows[2].customer, other = sh().tb.rows.find((r) => r.customer !== cust).customer;
  s.type('Customer', cust);
  const n = rowsShown().length;
  s.check('~Select all', true);
  s.eq('every order the filters show', [p().words.split(' · ')[0], rowsShown().length > 1], [n + ' orders selected', true]);
  s.check('~Select all', false);
  s.eq('and none again', p().has, false);
  s.check('~Select all', true);
  s.type('Customer', other);
  s.eq('picked orders stay picked while the filters change', p().words.split(' · ')[0], n + ' orders selected, ' + n + ' of them not shown by the filters');
  s.type('Customer', '');
  s.click('Delete ' + n + ' orders');
  const d = () => s.vals.ord.del;
  s.eq('the sheet lists them', [d().title, d().rows.length, d().hasMore, d().goLabel], ['Delete ' + n + ' orders?', Math.min(12, n), n > 12, 'Delete ' + n + ' orders']);
  s.check('~I understand they can’t be brought back', true, ED);
  s.click('Delete ' + n + ' orders', ED);
  s.eq('deleted, the ticks gone with them', [toasts().slice(-1), Object.keys(doc().orders).map((k) => doc().orders[k]).filter((o) => o.customer === cust && s.ns.ORD.inPeriod(o.receivedOn, s.ns.ORD.periodOf('year', s.c.D.today))).length, p().has], [['Deleted ' + n + ' orders.'], 0, false]);
  s.click('Done');
  s.eq('Done ends Select', [sh().tb.pick, sh().tb.pickLabel], [null, 'Select']);
  s.clean('many');
});
s.step('Delete: Settings keeps a log, for the CTO and the CEO only', () => {
  nav('Settings');
  const g = () => s.vals.ord.settings.deleted;
  s.eq('newest first: how many, when, who, which and why', [g().rows.length, g().rows[1].head.replace(/ · .* · /, ' · … · '), g().rows[1].what, g().rows[1].why, g().rows[0].why],
    [2, '1 order · … · Corey Staller', 'TAM-MEM-1047 (Tamarack Energy)', 'Why: Entered twice', 'No reason given']);
  as('toru@celadyne.com');
  s.eq('a lead doesn’t see it', s.vals.ord.settings.deleted, null);
  as('dana@celadyne.com');
  s.eq('the CEO does', s.vals.ord.settings.deleted.rows.length, 2);
  s.clean('log');
});

/* ================================================================ 13. Ship Out Samples (November 18) */
const sp = () => sh().sp;
const cellsOf = (r) => r.cells.map((c) => c.t);
/* a folded group is saved by this short name of its key (FNV-1a, base 36), as the app makes it */
const hash = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
const gridRefs = () => sp().rows.map((r) => r.cells[0].t);
s.step('Ship Out Samples: a row per order line with Export CSV’s columns; twelve shown, the open lines by the date held to', () => {
  big('corey@celadyne.com');
  nav('Ship Out Samples');
  s.eq('the page, its lines and its columns', [sh().crumb, sp().lines + sp().linesSub, sp().colsCount, sp().shows.map((x) => x.label), sp().dir.label, sp().foot],
    ['Ship Out Samples', '14 lines in 13 orders', '12 of 52 columns shown', ['Open 13', 'Shipped 41', 'Cancelled 1', 'All 55'], 'Earliest first', '14 lines, by held to, earliest first']);
  s.eq('the columns shown', sp().head.map((h) => h.label + (h.on ? ' ' + h.sort : '')), ['PO number', 'Customer', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to ascending', 'Firmness', 'Where it is', 'Shipped on', 'Carrier', 'Tracking']);
  s.eq('a line as it reads: dates and counts as the app writes them, blank left blank', sp().rows.slice(0, 2).map(cellsOf), [
    ['TAM-MEM-1049', 'Tamarack Energy', 'HP6-12', '30', 'm²', '0', 'Nov 13', 'Want', 'Picked and packed, 4 days late', '', '', ''],
    ['TAM-MEM-1047', 'Tamarack Energy', 'HP6-12', '15', 'samples', '10', 'Nov 17', 'Want', 'Shipped 10 of 15 samples', 'Nov 13', '', '']]);
  /* against the engine: the open orders' lines, sorted by the date held to (ties by PO number) */
  const E = engine(), ORD = E.ORD, fs = E.fs.filter((f) => !f.cancelled && f.open).sort((a, b) => a.no - b.no);
  const G = ORD.gridOf(fs, s.c.D.portfolio, { money: true }), at = G.cols.findIndex((c) => c.key === 'heldTo');
  s.eq('every line, in the engine’s order', gridRefs(), ORD.sortBy(G.rows, (r) => r.cells[at], 'date', 'asc').map((r) => r.cells[0]));
  s.eq('a stack order of two lines: two rows', gridRefs().filter((x) => x === 'SAW-STK-1051').length, 2);
  s.click('Open TAM-MEM-1049, line 1');
  s.eq('the button before the line opens its order', s.vals.ord.order && s.vals.ord.order.title, 'TAM-MEM-1049 · Tamarack Energy');
  s.click('Close', ED);
  s.clean('ship out samples');
});
s.step('Columns: shown in the order you put them (drag, or the arrows), the rest by the part of the order they tell; kept for you', () => {
  s.click('Columns');
  const c = () => sh().cols, heads = () => sp().head.map((h) => h.label), order = () => c().order.map((o) => o.label);
  s.eq('the sheet: the twelve shown, in order, then every column', [c().sub, order(), c().order[0].upOff, c().order[11].downOff,
    c().groups.map((g) => g.label + ' ' + g.cols.length + ' ' + g.cols.filter((x) => x.on).length), c().noAll, c().noReset],
    ['Ship Out Samples · 12 of 52 shown. Saved to your account, for your next visit.', ['PO number', 'Customer', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Shipped on', 'Carrier', 'Tracking'],
      true, true, ['The order 14 8', 'Shipping 6 4', 'Money 6 0', 'Its technical update 26 0'], false, true]);
  s.check('Order date', true, ED);
  s.eq('a column ticked joins at the end', [heads().slice(-2), order().slice(-1)], [['Tracking', 'Order date'], ['Order date']]);
  s.drag((el) => el.attrs['data-k'] === 'co-receivedOn', (el) => el.attrs['data-k'] === 'co-product');
  s.eq('dragged onto Product, it takes its place; kept for him by key, in order', [heads().slice(0, 4), s.c.D.prefs.ordersApp],
    [['PO number', 'Customer', 'Order date', 'Product'], { shipCols: ['po', 'customer', 'receivedOn', 'product', 'qty', 'unit', 'shipped', 'heldTo', 'firmness', 'where', 'shippedOn', 'carrier', 'tracking'] }]);
  s.drag((el) => el.attrs['data-k'] === 'co-po', (el) => el.attrs['data-k'] === 'co-receivedOn');
  s.eq('dragged down onto a column, after it', heads().slice(0, 4), ['Customer', 'Order date', 'PO number', 'Product']);
  s.eq('the button before each line opens its order, whichever column is first', [sp().rows[0].cells[0].t, sp().rows[0].openAria], ['Tamarack Energy', 'Open TAM-MEM-1049, line 1']);
  s.click('Move PO number up', ED);
  s.click('Move PO number up', ED);
  s.eq('the arrows move it a place at a time', [heads().slice(0, 3), c().order[0].upOff], [['PO number', 'Customer', 'Order date'], true]);
  s.click('Move Customer down', ED);
  s.eq('and down', heads().slice(0, 3), ['PO number', 'Order date', 'Customer']);
  s.click('Hide Carrier', ED);
  s.check('Tracking', false, ED);
  s.check('Production notes', true, ED);
  s.eq('hidden from the list or by its tick; the rest keep their order', heads(), ['PO number', 'Order date', 'Customer', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Shipped on', 'Production notes']);
  s.click('Show every column', ED);
  s.eq('every column: the rest after his, in the export’s order', [sp().head.length, sp().colsCount, c().noAll, heads().slice(10, 14), heads().slice(-2)],
    [52, '52 of 52 columns shown', true, ['Shipped on', 'Production notes', 'Customer PO', 'Type'], ['Footprint as built', 'Shipping weight as built']]);
  s.eq('kept as the list shown, in order (about 870 characters at most, under the broker’s 1 KB a setting)', [s.c.D.prefs.ordersApp.shipCols.length, JSON.stringify(s.c.D.prefs.ordersApp.shipCols).length < 1000], [52, true]);
  s.click('Default columns', ED);
  s.eq('the default again, in its order: nothing kept', [heads(), s.c.D.prefs.ordersApp, c().noReset],
    [['PO number', 'Customer', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Shipped on', 'Carrier', 'Tracking'], {}, true]);
  s.click('Move Customer up', ED);
  s.eq('the same columns in another order: not the default', [heads().slice(0, 2), c().noReset], [['Customer', 'PO number'], false]);
  s.click('Default columns', ED);
  ['PO number', 'Customer', 'Product', 'Quantity', 'Unit', 'Shipped', 'Held to', 'Firmness', 'Where it is', 'Shipped on', 'Carrier'].forEach((x) => s.check(x, false, ED));
  const last = c().groups[1].cols.find((x) => x.label === 'Tracking');
  s.eq('one column left: neither its tick nor Hide takes it away, nor can it move', [heads(), last.on, last.lock, c().order[0].hideOff, c().order[0].upOff, c().order[0].downOff], [['Tracking'], true, true, true, true, true]);
  s.check('Tracking', false, ED);
  s.click('Hide Tracking', ED);
  s.eq('still there; the line still opens its order', [heads(), sp().rows[0].openAria, sp().rows[0].cells[0].t], [['Tracking'], 'Open TAM-MEM-1049, line 1', '']);
  s.click('Default columns', ED);
  s.click('Done', ED);
  s.c.D.prefs.ordersApp = { shipCols: ['nope'] };
  s.render();
  s.eq('saved columns that match none here: the first column, never none', heads(), ['PO number']);
  s.c.D.prefs.ordersApp = { shipCols: ['customer', 'po', 'proc:gone-now'] };
  s.render();
  s.click('Columns');
  s.check('Product', true, ED);
  s.eq('a column that is gone keeps its place at the end of the list', [heads(), s.c.D.prefs.ordersApp.shipCols], [['Customer', 'PO number', 'Product'], ['customer', 'po', 'product', 'proc:gone-now']]);
  s.click('Default columns', ED);
  s.click('Done', ED);
  s.clean('columns');
});
s.step('Sort by any column, by its header or Sort by, either way; group by any column, a date by its month', () => {
  s.click('Customer', { within: 'oa-grid' });
  s.eq('by customer, A to Z; the header says so', [sp().head[1].sort, sp().head[6].sort, sp().dir.label, sp().rows.slice(0, 3).map((r) => r.cells[1].t), sp().foot],
    ['ascending', 'none', 'A to Z', ['Larkspur Hydrogen', 'Larkspur Hydrogen', 'Northfork Utilities'], '14 lines, by customer, A to Z']);
  s.click('Customer', { within: 'oa-grid' });
  s.eq('again: Z to A', [sp().head[1].sort, sp().dir.label, sp().rows[0].cells[1].t], ['descending', 'Z to A', 'Tamarack Energy']);
  s.type('Sort by', 'receivedOn');
  s.eq('a column not shown: the order date, newest first', [sp().sortBy.v, sp().dir.label, gridRefs().slice(0, 3), sp().head.some((h) => h.on)], ['receivedOn', 'Newest first', ['SAW-SYS-1055', 'RID-MEA-1054', 'ROC-CCM-1053'], false]);
  s.click('Newest first');
  s.eq('the way flips', [sp().dir.label, gridRefs()[0]], ['Oldest first', 'SAW-STK-1042']);
  s.click('All 55');
  s.eq('every order: its first 50 lines, then all', [sp().lines + sp().linesSub, sp().rows.length, sp().foot, sp().more.label], ['56 lines in 55 orders', 50, 'Showing the first 50 of 56 lines, by order date, oldest first', 'Show all 56']);
  s.click('Show all 56');
  s.eq('then all', [sp().rows.length, sp().more], [56, null]);
  s.click('All 55');
  s.eq('Show picked again: the first 50', sp().rows.length, 50);
  s.type('Group by', 'shippedOn');
  s.eq('by the month shipped, the lines not shipped last', sp().groups.map((g) => g.label + ': ' + g.sub).slice(-3), ['October 2026: 6 lines in 6 orders', 'November 2026: 4 lines in 4 orders', 'No date: 14 lines in 13 orders']);
  s.eq('a heading across every column and the open button’s; every line under one', [sp().groups[0].span, sp().groups.reduce((a, g) => a + g.rows.length, 0), sp().more, sp().foot], [13, 56, null, '56 lines in 12 groups, by order date, oldest first in each']);
  s.type('Group by', 'kind');
  s.eq('by type, in the app’s order', sp().groups.map((g) => g.label + ': ' + g.sub), ['Membrane: 21 lines in 21 orders', 'CCM: 12 lines in 12 orders', 'Unitized CCM: 3 lines in 3 orders', 'MEA: 7 lines in 7 orders', 'Stack: 11 lines in 10 orders', 'System: 2 lines in 2 orders']);
  s.type('Group by', 'where');
  s.eq('by where it is: the step, not its date', sp().groups.map((g) => g.label + ' ' + g.rows.length), ['Built and tested 5', 'Cancelled 1', 'Delivered 2', 'Paid 38', 'Picked and packed 7', 'Received at site 1', 'Shipped 1', 'Technical agreement 1']);
  s.type('Group by', 'lineValue');
  s.eq('an amount: in dollars, smallest first', sp().groups.slice(0, 2).map((g) => g.label), ['$1,080', '$1,280']);
  s.type('Sort by', 'lineValue');
  s.click('Largest first');
  s.eq('grouped by the column sorted: the groups follow its way', [sp().dir.label, sp().groups.slice(0, 2).map((g) => g.label)], ['Smallest first', ['$1,080', '$1,280']]);
  s.click('Smallest first');
  s.eq('and back', sp().groups[0].label, '$690,000');
  s.type('Group by', '');
  s.eq('kept for him: only what differs from the default', s.c.D.prefs.ordersApp.ship, { sort: [{ k: 'lineValue', dir: 'desc' }], show: 'all' });
  s.clean('sort and group');
});
s.step('Then by: up to three levels, from the selects or by Shift-clicking headers; each breaks the ties of the one before', () => {
  s.click('Open 13');
  s.type('Sort by', 'customer');
  s.type('Then by', 'heldTo');
  const lv = () => sp().levels.map((l) => [l.label, l.v, l.dir ? l.dir.label : '']);
  s.eq('customer, then the date held to; a third level offered, none of those before in it', [lv(), sp().levels[2].opts.some((o) => o.v === 'customer' || o.v === 'heldTo'), sp().levels[2].opts[0].label],
    [[['Sort by', 'customer', 'A to Z'], ['Then by', 'heldTo', 'Earliest first'], ['And then by', '', '']], false, 'None']);
  /* against the engine: the open lines by customer, then held to */
  const E = engine(), ORD = E.ORD, fs = E.fs.filter((f) => !f.cancelled && f.open).sort((a, b) => a.no - b.no);
  const G = ORD.gridOf(fs, s.c.D.portfolio, { money: true }), ix = (k) => G.cols.findIndex((c) => c.key === k);
  s.eq('every line, in the engine’s order', sp().rows.map((r) => r.cells[0].t),
    ORD.sortByAll(G.rows, [{ val: (r) => r.cells[ix('customer')], kind: 'text', dir: 'asc' }, { val: (r) => r.cells[ix('heldTo')], kind: 'date', dir: 'asc' }]).map((r) => r.cells[0]));
  s.eq('the headers: the first level’s arrow and aria-sort, the second’s arrow and a 2; the footer says both',
    [sp().head.map((h) => h.label + ' ' + h.sort + (h.up ? ' up' : h.down ? ' down' : '') + (h.rank ? ' ' + h.rank : '')).filter((x) => / up| down/.test(x)), sp().foot],
    [['Customer ascending up', 'Held to none up 2'], '14 lines, by customer, A to Z, then by held to, earliest first']);
  s.click('Product', { within: 'oa-grid', event: { shiftKey: true } });
  s.eq('Shift-click: a third level', [lv().map((x) => x[1]), sp().head.find((h) => h.label === 'Product').rank], [['customer', 'heldTo', 'product'], '3']);
  s.click('Product', { within: 'oa-grid', event: { shiftKey: true } });
  s.eq('again: its other way', lv()[2], ['And then by', 'product', 'Z to A']);
  s.click('Shipped on', { within: 'oa-grid', event: { shiftKey: true } });
  s.eq('a fourth: it takes the last level', lv().map((x) => x[1]), ['customer', 'heldTo', 'shippedOn']);
  s.click('Customer', { within: 'oa-grid' });
  s.eq('the first level’s header clicked: the other way, the others kept', lv().map((x) => x[1] + ' ' + x[2]), ['customer Z to A', 'heldTo Earliest first', 'shippedOn Earliest first']);
  s.click('Earliest first', { nth: 0 });
  s.eq('each level’s way beside it', lv()[1], ['Then by', 'heldTo', 'Latest first']);
  s.eq('kept for him: the levels', s.c.D.prefs.ordersApp.ship.sort, [{ k: 'customer', dir: 'desc' }, { k: 'heldTo', dir: 'desc' }, { k: 'shippedOn', dir: 'asc' }]);
  s.type('Then by', 'shippedOn');
  s.eq('a column picked again moves up, once', [lv().map((x) => x[1]), s.c.D.prefs.ordersApp.ship.sort], [['customer', 'shippedOn', ''], [{ k: 'customer', dir: 'desc' }, { k: 'shippedOn', dir: 'asc' }]]);
  s.type('And then by', 'heldTo');
  s.type('Then by', '');
  s.eq('None: that level and those after it go', lv().map((x) => x[1]), ['customer', '']);
  s.click('Held to', { within: 'oa-grid' });
  s.eq('a header clicked alone: that column alone', [lv().map((x) => x[1]), sp().foot], [['heldTo', ''], '14 lines, by held to, earliest first']);
  s.click('All 55');
  s.eq('back to the default: no sort kept', s.c.D.prefs.ordersApp.ship, { show: 'all' });
  s.clean('levels');
});
s.step('Group headings fold: one at a time, or all; kept for him until he groups by something else', () => {
  s.click('Open 13');
  s.type('Group by', 'customer');
  const g = () => sp().groups.map((x) => x.label + (x.open ? '' : ' (folded)') + ' ' + x.rows.length);
  s.eq('every group open; Collapse all offered', [g(), sp().groups.every((x) => x.exp === 'true'), sp().foldAll.label],
    [['Larkspur Hydrogen 2', 'Northfork Utilities 1', 'Ridgeline Power 2', 'Rockfish Hydrogen 2', 'Sawtooth H2 Hub 4', 'Tamarack Energy 3'], true, 'Collapse all']);
  s.click('Tamarack Energy', { within: 'oa-grid' });
  s.eq('its heading folds its lines away and says so; the count stays', [g().slice(-1), sp().groups[5].exp, sp().groups[5].sub, sp().rows.length, sp().lines], [['Tamarack Energy (folded) 0'], 'false', '3 lines in 3 orders', 11, '14 lines']);
  s.eq('kept for him, by a short name for the group', s.c.D.prefs.ordersApp.ship.fold, { all: false, x: [hash('tamarack energy')] });
  s.click('Collapse all');
  s.eq('Collapse all: every group folded, then Expand all', [g().map((x) => /folded/.test(x)), sp().foldAll.label, s.c.D.prefs.ordersApp.ship.fold], [[true, true, true, true, true, true], 'Expand all', { all: true, x: [] }]);
  s.click('Larkspur Hydrogen', { within: 'oa-grid' });
  s.eq('one opened again: folded unless listed', [g()[0], sp().foldAll.label, s.c.D.prefs.ordersApp.ship.fold.all, s.c.D.prefs.ordersApp.ship.fold.x.length], ['Larkspur Hydrogen 2', 'Collapse all', true, 1]);
  ['Northfork Utilities', 'Ridgeline Power', 'Rockfish Hydrogen'].forEach((x) => s.click(x, { within: 'oa-grid' }));
  s.eq('past half the groups open, the list turns around: only the folded ones listed', [g().filter((x) => /folded/.test(x)), s.c.D.prefs.ordersApp.ship.fold.all, s.c.D.prefs.ordersApp.ship.fold.x.length],
    [['Sawtooth H2 Hub (folded) 0', 'Tamarack Energy (folded) 0'], false, 2]);
  s.type('Sort by', 'product');
  s.eq('a sort keeps them folded', g().filter((x) => /folded/.test(x)).length, 2);
  s.type('Group by', 'kind');
  s.eq('grouped by something else: every group open, nothing kept', [sp().groups.every((x) => x.open), s.c.D.prefs.ordersApp.ship.fold], [true, undefined]);
  s.type('Group by', 'customer');
  s.eq('and back: still open', sp().groups.every((x) => x.open), true);
  s.click('Tamarack Energy', { within: 'oa-grid' });
  s.click('Tamarack Energy', { within: 'oa-grid' });
  s.eq('folded and opened again: nothing kept', s.c.D.prefs.ordersApp.ship, { sort: [{ k: 'product', dir: 'asc' }], group: 'customer' });
  s.type('Group by', '');
  s.type('Sort by', 'heldTo');
  s.eq('no group: no Collapse all', sp().foldAll, null);
  s.click('All 55');
  s.type('Sort by', 'lineValue');
  s.click('Columns');
  s.check('Order date', true, ED);
  s.click('Done', ED);
  s.clean('folding');
});
s.step('the view is his: someone else sees their own; signed out, this browser keeps it; an engineer has no money columns', () => {
  s.type('Group by', 'customer');
  as('dana@celadyne.com');
  s.eq('the CEO: the defaults', [sp().groupBy.v, sp().sortBy.v, sp().lines, sp().head.length], ['', 'heldTo', '14 lines', 12]);
  s.type('Group by', 'carrier');
  as('corey@celadyne.com');
  s.eq('back to the CTO: his, as he left it', [sp().groupBy.v, sp().sortBy.v, sp().dir.label, sp().lines, sp().head.map((h) => h.label).slice(-1)], ['customer', 'lineValue', 'Largest first', '56 lines', ['Order date']]);
  as('dana@celadyne.com');
  s.eq('and hers', sp().groupBy.v, 'carrier');
  s.c.D.prefsByEmail['maya@celadyne.com'] = { kbDone: {}, ordersApp: { ship: { sort: 'lineValue' } } };
  as('maya@celadyne.com');
  s.eq('a sort by a money column saved for someone who sees no money: the default, its way', [sp().sortBy.v, sp().dir.label], ['heldTo', 'Earliest first']);
  s.click('Columns');
  s.eq('an engineer: no money among the columns', [sh().cols.groups.map((g) => g.label), sp().sortBy.opts.some((o) => /price|value/i.test(o.label)), dollars()], [['The order', 'Shipping', 'Its technical update'], false, []]);
  s.click('Done', ED);
  as('');
  s.type('Group by', 'customer');
  s.eq('signed out: kept in this browser', [JSON.parse(store.rd_orders_views).anon, sp().groupBy.v], [{ ship: { group: 'customer' } }, 'customer']);
  s.click('Columns');
  s.eq('and the sheet says so', sh().cols.sub, 'Ship Out Samples · 12 of 46 shown. Saved in this browser. Sign in to the Hub to keep it on every device.');
  s.click('Done', ED);
  s.clean('his view');
});
s.step('a view saved before these changes (one sort, the columns inside it) reads as it did, and moves over on the next change', () => {
  as('corey@celadyne.com');
  s.c.D.prefs.ordersApp = { ship: { cols: ['po', 'customer', 'receivedOn', 'product', 'heldTo', 'where'], sort: 'customer', dir: 'desc', group: 'kind', show: 'all' },
    table: { sort: 'held', dir: 'desc', group: 'customer' } };
  s.render();
  s.eq('Ship Out Samples: its columns, its sort and its grouping', [sp().head.map((h) => h.label), sp().levels.map((l) => l.v + ' ' + (l.dir ? l.dir.label : '')), sp().groupBy.v, sp().lines],
    [['PO number', 'Customer', 'Order date', 'Product', 'Held to', 'Where it is'], ['customer Z to A', ' '], 'kind', '56 lines']);
  s.click('Membrane', { within: 'oa-grid' });
  s.eq('the next change saves it the new way: the columns their own setting, the sort as levels', s.c.D.prefs.ordersApp,
    { ship: { sort: [{ k: 'customer', dir: 'desc' }], group: 'kind', fold: { all: false, x: [hash('membrane')] }, show: 'all' },
      table: { sort: 'held', dir: 'desc', group: 'customer' }, shipCols: ['po', 'customer', 'receivedOn', 'product', 'heldTo', 'where'] });
  nav('Ordered and shipped');
  s.eq('Ordered and shipped: its sort and grouping', [sh().tb.levels.map((l) => l.v + ' ' + (l.dir ? l.dir.label : '')), sh().tb.groupBy.v], [['held Latest first', ' '], 'customer']);
  s.type('Then by', 'no');
  s.eq('and moves over on the next change', s.c.D.prefs.ordersApp.table, { sort: [{ k: 'held', dir: 'desc' }, { k: 'no', dir: 'asc' }], group: 'customer' });
  s.c.D.prefs.ordersApp = {};
  s.render();
  s.clean('older views');
});

/* ================================================================ 14. Ordered and shipped: sorting and grouping (November 18) */
s.step('Ordered and shipped: every column sorts, by its header or Sort by; the footer says how', () => {
  big('corey@celadyne.com');
  nav('Ordered and shipped');
  const tb = () => sh().tb, sorts = () => tb().heads.map((h) => h.label + ' ' + h.sort);
  s.eq('the headers, newest first by default', [sorts(), tb().dir.label, tb().sortBy.opts.map((o) => o.label)], [
    ['Order none', 'What’s ordered none', 'Ordered descending', 'Value none', 'Shipped none', 'Held to none', 'Where it is none'], 'Newest first',
    ['Order date', 'PO number', 'Customer', 'What’s ordered', 'Value', 'Shipped', 'Held to', 'Where it is']]);
  s.click('Held to', { within: 'oa-table' });
  s.eq('held to: earliest first (a tie on the date, by PO number)', [tb().heads[5].sort, rowsShown().slice(0, 4), tb().foot],
    ['ascending', ['TAM-MEM-1001', 'BFH-MEM-1004', 'ROC-CCM-1003', 'KES-MEM-1005'], 'Showing the first 25 of 55, by the date held to, earliest first']);
  s.click('Earliest first');
  s.eq('the way flips', [tb().heads[5].sort, rowsShown()[0], tb().dir.label], ['descending', 'SAW-SYS-1055', 'Latest first']);
  s.click('Order', { within: 'oa-table' });
  s.eq('PO number', [rowsShown().slice(0, 2), tb().foot], [['BFH-CCM-1012', 'BFH-MEM-1004'], 'Showing the first 25 of 55, by PO number, A to Z']);
  s.click('Shipped', { within: 'oa-table' });
  showAll();
  s.eq('shipped: least first, the cancelled last', [rowsShown().slice(0, 2), rowsShown().slice(-1), tb().foot], [['SAW-STK-1042', 'RID-STK-1043'], ['BFH-MEM-1037'], '55 orders, least shipped first']);
  s.click('Where it is', { within: 'oa-table' });
  s.eq('where it is, A to Z', [tb().rows[0].whereText, tb().foot], ['Agreement', '55 orders, by where it is, A to Z']);
  s.type('Sort by', 'customer');
  s.eq('Sort by: customer, which has no header of its own', [tb().rows.slice(0, 2).map((r) => r.customer), tb().heads.some((h) => h.on), tb().dir.label], [['Bluefin Hydrogen', 'Bluefin Hydrogen'], false, 'A to Z']);
  s.eq('kept for him', s.c.D.prefs.ordersApp, { table: { sort: [{ k: 'customer', dir: 'asc' }] } });
  s.type('Then by', 'date');
  const E = engine();
  s.eq('Then by: customer, then newest first (ties by PO number); the footer says both', [rowsShown(), tb().foot],
    [E.fs.slice().sort((a, b) => a.customer.localeCompare(b.customer) || b.received - a.received || a.no - b.no).map((f) => f.label), '55 orders, by customer, A to Z, then newest first']);
  s.click('Value', { within: 'oa-table', event: { shiftKey: true } });
  s.eq('Shift-click a header: a third level, its number beside it', [tb().levels.map((l) => l.v), tb().heads.find((h) => h.label === 'Value').rank, tb().heads.find((h) => h.label === 'Ordered').rank], [['customer', 'date', 'value'], '3', '2']);
  s.click('Order', { within: 'oa-table' });
  s.eq('a header alone: that column alone', [tb().levels.map((l) => l.v), tb().foot], [['no', ''], '55 orders, by PO number, A to Z']);
  s.type('Sort by', 'customer');
  s.clean('table sorting');
});
s.step('Group by: a heading per customer, type, where it is, month, firmness or objective, with its orders and value', () => {
  const tb = () => sh().tb, heads = () => tb().groups.map((g) => g.label + ': ' + g.sub);
  s.type('Group by', 'kind');
  s.eq('by type, in the app’s order, every order shown', [heads(), tb().rows.length, tb().more, tb().foot], [
    ['Membrane: 20 orders, 1 cancelled · $110,260', 'CCM: 12 orders · $274,000', 'Unitized CCM: 3 orders · $58,280', 'MEA: 7 orders · $146,400', 'Stack: 10 orders · $1,138,000', 'System: 2 orders · $1,380,000'],
    55, null, '55 orders in 6 groups, by customer, A to Z in each']);
  s.eq('each heading spans the table; its rows sorted', [tb().groups[0].span, tb().groups[0].rows.slice(0, 2).map((r) => r.customer)], [8, ['Bluefin Hydrogen', 'Bluefin Hydrogen']]);
  s.type('Group by', 'customer');
  s.click('A to Z');
  s.eq('by customer, the sort’s own column: the groups follow its way', heads().slice(0, 2), ['Tamarack Energy: 11 orders · $108,500', 'Sawtooth H2 Hub: 5 orders · $1,094,700']);
  s.type('Group by', 'where');
  s.eq('by where it is: the step, not its date', tb().groups.map((g) => g.label + ' ' + g.rows.length), ['Built and tested 4', 'Cancelled 1', 'Delivered 2', 'Paid 38', 'Picked and packed 7', 'Received at site 1', 'Shipped 1', 'Technical agreement 1']);
  s.type('Group by', 'firmness');
  s.eq('by firmness', tb().groups.map((g) => g.label + ' ' + g.rows.length), ['ASAP 1', 'Need 12', 'Tentative 2', 'Want 40']);
  s.type('Group by', 'takenBy');
  s.eq('by the objective that took them', tb().groups.map((g) => g.label + ' ' + g.rows.length), [s.c.D.portfolio.objectives.find((o) => o.id === BD).statement + ' 55']);
  const nobj = byNo(1047), keepObj = nobj.salesObjectiveId, keepFirm = nobj.firmness, keepCust = nobj.customer;
  Object.assign(nobj, { salesObjectiveId: null, firmness: null, customer: '' });
  s.render();
  s.eq('an order with none: its own heading, last', tb().groups.map((g) => g.label + ' ' + g.rows.length).slice(-1), ['No objective 1']);
  s.type('Group by', 'firmness');
  s.eq('no firmness', tb().groups.map((g) => g.label + ' ' + g.rows.length).slice(-1), ['No firmness 1']);
  s.type('Group by', 'customer');
  s.eq('no customer', tb().groups.map((g) => g.label + ' ' + g.rows.length).slice(-1), ['No customer 1']);
  Object.assign(nobj, { salesObjectiveId: keepObj, firmness: keepFirm, customer: keepCust });
  s.render();
  s.type('Sort by', 'date');
  s.type('Group by', 'month');
  s.eq('by month ordered, newest first as the sort', heads().slice(0, 2), ['November 2026: 10 orders · $1,027,800', 'October 2026: 9 orders, 1 cancelled · $375,580']);
  s.type('Group by', 'heldMonth');
  s.eq('by month held to: earliest first, the sort being another column', heads().slice(0, 2), ['January 2026: 1 order · $1,800', 'February 2026: 3 orders · $23,180']);
  s.click('Select');
  s.eq('selecting: the headings span the tick column too', [tb().groups[0].span, tb().rows[0].pick.checked], [9, false]);
  s.click('Done');
  s.eq('kept for him', s.c.D.prefs.ordersApp.table, { group: 'heldMonth' });
  s.click('January 2026', { within: 'oa-table' });
  s.click('February 2026', { within: 'oa-table' });
  s.eq('a heading folds its orders away; the count stays', [tb().groups.slice(0, 3).map((x) => x.exp), tb().groups[0].sub, tb().rows.length, tb().foldAll.label],
    [['false', 'false', 'true'], '1 order · $1,800', 51, 'Collapse all']);
  s.eq('kept for him', s.c.D.prefs.ordersApp.table.fold.x.length, 2);
  s.click('Collapse all');
  s.eq('all of them', [tb().rows.length, tb().foldAll.label], [0, 'Expand all']);
  s.click('Expand all');
  s.eq('and back', [tb().rows.length, s.c.D.prefs.ordersApp.table], [55, { group: 'heldMonth' }]);
  s.click('March 2026', { within: 'oa-table' });
  s.type('Group by', 'month');
  s.type('Group by', 'heldMonth');
  s.eq('grouped by something else and back: nothing folded, nothing kept', [tb().groups.every((x) => x.open), s.c.D.prefs.ordersApp.table], [true, { group: 'heldMonth' }]);
  s.c.D.prefsByEmail['maya@celadyne.com'] = { kbDone: {}, ordersApp: { table: { sort: 'value', dir: 'asc' } } };
  as('maya@celadyne.com');
  s.eq('a sort by value saved for someone who sees no money: by date, newest first', [tb().sortBy.v, tb().dir.label], ['date', 'Newest first']);
  s.eq('an engineer: her own view, no value in the headings or the sorts', [tb().groups.length, tb().sortBy.opts.some((o) => o.v === 'value'), tb().heads.map((h) => h.label).indexOf('Value'), dollars()], [0, false, -1, []]);
  s.type('Group by', 'customer');
  s.eq('her headings: orders, no dollars', heads()[0], 'Bluefin Hydrogen: 6 orders, 1 cancelled');
  as('corey@celadyne.com');
  s.eq('his, as he left it', [tb().groupBy.v, tb().foot], ['heldMonth', '55 orders in 14 groups, newest first in each']);
  s.type('Group by', '');
  s.type('Sort by', 'date');
  s.eq('back to the default: nothing kept', [s.c.D.prefs.ordersApp, tb().foot], [{}, '55 orders, newest first']);
  s.clean('grouping');
});

/* ================================================================ 15. Ship Out Samples: a cell changed in place (November 19) */
const row = (po) => sp().rows.find((r) => r.cells[0].t === po);
const cellAt = (po, k) => row(po).cells.find((c) => c.k === 'c-' + k);
const eds = (po) => row(po).cells.filter((c) => c.edit).map((c) => c.k.slice(2));
const editing = () => sp().rows.filter((r) => r.cells.some((c) => c.edit)).map((r) => r.cells[0].t + ' ' + r.cells.filter((c) => c.edit).map((c) => c.k.slice(2)).join(','));
const lastWhat = (no, n) => byNo(no).history.slice(-(n || 1)).map((h) => h.what);
const showCols = (list) => { s.click('Columns'); list.forEach((x) => s.check(x, true, ED)); s.click('Done', ED); };
const blur = (label) => s.fire(s.find(label, { handler: 'onBlur' }), 'onBlur');
const editor = (label) => s.find(label, { handler: 'onKeyDown' });
s.step('Cells change in place, as the person may: Sales the order, technical its update and the shipment; the button before the line opens it', () => {
  big('corey@celadyne.com');
  nav('Ship Out Samples');
  s.eq('the CTO: the order’s fields and a shipped line’s shipment; the rest are the order’s to tell', [sp().editHint, eds('TAM-MEM-1047'), eds('TAM-MEM-1049')],
    ['Click a cell to change it, where you may.', ['customer', 'qty', 'unit', 'firmness', 'carrier', 'tracking'], ['customer', 'qty', 'unit', 'firmness']]);
  s.eq('a cell to change is a button saying what it changes', [s.find('Change Quantity: TAM-MEM-1047, line 1, now 15', { handler: 'onClick' }).tag, s.has('Change Product: TAM-MEM-1047, line 1, now HP6-12')], ['button', false]);
  s.click('Open TAM-MEM-1047, line 1');
  s.eq('the button before the line opens its order', s.vals.ord.order && s.vals.ord.order.title, 'TAM-MEM-1047 · Tamarack Energy');
  s.click('Close', ED);
  as('sam@celadyne.com');
  s.eq('Sales’ lead: the order’s fields', [eds('TAM-MEM-1047'), eds('TAM-MEM-1049')], [['customer', 'qty', 'unit', 'firmness'], ['customer', 'qty', 'unit', 'firmness']]);
  as('erin@celadyne.com');
  s.eq('the lead of the division that delivers it: the shipment', [eds('TAM-MEM-1047'), eds('TAM-MEM-1049')], [['carrier', 'tracking'], []]);
  as('toru@celadyne.com');
  s.eq('a lead with nothing of his in the columns shown: nothing, no hint', [sp().editHint, editing()], ['', []]);
  showCols(['Number made']);
  s.eq('shown, his own lines’ number made', [sp().editHint, editing()],
    ['Click a cell to change it, where you may.', ['SAW-STK-1042 made', 'RID-STK-1043 made', 'LAR-STK-1046 made', 'SAW-STK-1051 made', 'SAW-STK-1051 made', 'SAW-SYS-1055 made']]);
  as('maya@celadyne.com');
  s.eq('an engineer: nothing', [sp().editHint, editing()], ['', []]);
  s.eq('nor by asking: nothing saved', [s.ns.ORDERS.setCell(s.c, byNo(1047).id, byNo(1047).lines[0].id, 'customerPo', 'X-1'), byNo(1047).customerPo || ''], ['You can’t change this here.', '']);
  as('');
  s.eq('signed out: nothing', [sp().editHint, editing()], ['', []]);
  as('corey@celadyne.com');
  s.c.setState({ ro: true });
  s.render();
  s.eq('read-only: nothing', [sp().editHint, editing()], ['', []]);
  s.c.setState({ ro: false });
  s.render();
  s.click('All 55');
  s.eq('a cancelled order: nothing; a closed one only technical’s', [eds('BFH-MEM-1037'), eds('TAM-MEM-1001')], [[], ['carrier', 'tracking']]);
  s.click('Open 13');
  s.clean('who changes what');
});
s.step('Sales’ cells save as Change order saves: its checks and history; a quantity, unit or firmness reopens agreement, said under the cell first', () => {
  nav('Ordered and shipped');
  menuOf('TAM-MEM-1047');
  s.click('Change order', { within: 'oa-menu' });
  s.eq('an order saved before its spec made its checks: Change order doesn’t count them as a change', s.vals.ord.add.ask,
    'Lines, quantities, the spec, the ship date and requirements reopen Technical agreement when changed after it.');
  s.c.closeAllSheets();
  nav('Ship Out Samples');
  showCols(['Customer PO', 'Order date', 'Unit price']);
  s.click('Change Customer PO: TAM-MEM-1047, line 1');
  s.eq('one cell at a time, as words, nothing to say under it', [sp().rows.reduce((a, r) => a + r.cells.filter((c) => c.ed).length, 0), editor('Customer PO: TAM-MEM-1047, line 1').attrs.inputmode, cellAt('TAM-MEM-1047', 'customerPo').ed.note],
    [1, 'text', '']);
  s.type('Customer PO: TAM-MEM-1047, line 1', 'TE-4471');
  s.key('Customer PO: TAM-MEM-1047, line 1', 'Enter');
  s.eq('Enter saves it: the cell, the order, its history; agreement stays, nothing to say', [cellAt('TAM-MEM-1047', 'customerPo').t, byNo(1047).customerPo, lastWhat(1047), !!byNo(1047).agreement, toasts(), s.c.state.oa_cell],
    ['TE-4471', 'TE-4471', ['Changed: PO number'], true, [], null]);
  const recd = byNo(1047).receivedOn;
  s.click('Change Order date: TAM-MEM-1047, line 1, now Nov 2');
  s.eq('a date picked as a date', [editor('Order date: TAM-MEM-1047, line 1').attrs.type, cellAt('TAM-MEM-1047', 'receivedOn').ed.v], ['date', '2026-11-02']);
  s.type('Order date: TAM-MEM-1047, line 1', 'soon');
  s.key('Order date: TAM-MEM-1047, line 1', 'Enter');
  s.eq('one that isn’t: said in the cell, nothing saved', [cellAt('TAM-MEM-1047', 'receivedOn').ed.err, editor('Order date: TAM-MEM-1047, line 1').attrs['aria-invalid'], s.has('The order date must be a date.'), byNo(1047).receivedOn],
    ['The order date must be a date.', 'true', true, recd]);
  s.key('Order date: TAM-MEM-1047, line 1', 'Escape');
  s.eq('Escape leaves it as it was', [s.c.state.oa_cell, cellAt('TAM-MEM-1047', 'receivedOn').t, lastWhat(1047)], [null, 'Nov 2', ['Changed: PO number']]);
  s.click('Change Order date: TAM-MEM-1047, line 1, now Nov 2');
  s.type('Order date: TAM-MEM-1047, line 1', '2026-11-01');
  s.key('Order date: TAM-MEM-1047, line 1', 'Enter');
  s.eq('a date that is', [cellAt('TAM-MEM-1047', 'receivedOn').t, byNo(1047).receivedOn, lastWhat(1047)], ['Nov 1', recd - 1, ['Changed: order date Nov 2 to Nov 1']]);
  s.click('Change Unit price: TAM-MEM-1047, line 1, now $180');
  s.type('Unit price: TAM-MEM-1047, line 1', 'a lot');
  s.key('Unit price: TAM-MEM-1047, line 1', 'Enter');
  s.eq('a price: an amount, typed as one', [cellAt('TAM-MEM-1047', 'unitPrice').ed.err, editor('Unit price: TAM-MEM-1047, line 1').attrs.inputmode], ['The unit price must be an amount.', 'decimal']);
  s.type('Unit price: TAM-MEM-1047, line 1', '$190');
  s.key('Unit price: TAM-MEM-1047, line 1', 'Enter');
  s.eq('a price, and the value it makes', [byNo(1047).lines[0].unitPrice, cellAt('TAM-MEM-1047', 'unitPrice').t, lastWhat(1047)], [190, '$190', ['Changed: value $2,700 to $2,850']]);
  s.click('Change Customer: TAM-MEM-1047, line 1, now Tamarack Energy');
  s.type('Customer: TAM-MEM-1047, line 1', ' ');
  s.key('Customer: TAM-MEM-1047, line 1', 'Enter');
  s.eq('no customer: Change order’s own words', [cellAt('TAM-MEM-1047', 'customer').ed.err, byNo(1047).customer], ['Add the customer.', 'Tamarack Energy']);
  s.key('Customer: TAM-MEM-1047, line 1', 'Escape');
  s.click('Change Quantity: TAM-MEM-1049, line 1, now 30');
  s.eq('a quantity on an order technical agreed: said under it first', [cellAt('TAM-MEM-1049', 'qty').ed.note, editor('Quantity: TAM-MEM-1049, line 1').attrs['aria-describedby'], s.all('Changing it reopens Technical agreement.').map((e) => e.attrs.id).filter(Boolean)],
    ['Changing it reopens Technical agreement.', 'oa-cnote', ['oa-cnote']]);
  s.type('Quantity: TAM-MEM-1049, line 1', '0');
  s.key('Quantity: TAM-MEM-1049, line 1', 'Enter');
  s.eq('none: said', cellAt('TAM-MEM-1049', 'qty').ed.err, 'The quantity must be a number above 0.');
  s.type('Quantity: TAM-MEM-1049, line 1', '32');
  s.key('Quantity: TAM-MEM-1049, line 1', 'Enter');
  s.eq('saved, agreement reopened, as Change order would', [cellAt('TAM-MEM-1049', 'qty').t, lastWhat(1049), toasts(), !!byNo(1049).agreement],
    ['32', ['Changed: quantity 30 to 32, value $9,300 to $9,920. Technical agreement reopened'], ['TAM-MEM-1049 changed. Technical agreement reopened.'], false]);
  s.click('Change Quantity: TAM-MEM-1049, line 1, now 32');
  s.eq('not agreed now: nothing to say', [cellAt('TAM-MEM-1049', 'qty').ed.note, editor('Quantity: TAM-MEM-1049, line 1').attrs['aria-describedby'], s.has('Changing it reopens Technical agreement.')], ['', '', false]);
  s.key('Quantity: TAM-MEM-1049, line 1', 'Escape');
  const takes = byNo(1049).salesObjectiveId;
  byNo(1049).salesObjectiveId = '';
  s.render();
  s.click('Change Customer PO: TAM-MEM-1049, line 1');
  s.type('Customer PO: TAM-MEM-1049, line 1', 'TE-4480');
  s.key('Customer PO: TAM-MEM-1049, line 1', 'Enter');
  s.eq('an order no objective takes: saved, still none', [byNo(1049).customerPo, byNo(1049).salesObjectiveId || '', s.c.state.oa_cell], ['TE-4480', '', null]);
  byNo(1049).salesObjectiveId = takes;
  s.render();
  s.c.setState({ toasts: [] });
  s.click('Change Firmness: TAM-MEM-1047, line 1, now Want');
  s.eq('firmness: Change order’s four', [editor('Firmness: TAM-MEM-1047, line 1').tag, cellAt('TAM-MEM-1047', 'firmness').ed.opts.map((o) => o.label), cellAt('TAM-MEM-1047', 'firmness').ed.v], ['select', ['Need', 'Want', 'Tentative', 'ASAP'], 'want']);
  s.type('Firmness: TAM-MEM-1047, line 1', 'asap');
  s.eq('saved on the pick: ASAP has no date', [byNo(1047).firmness, byNo(1047).shipBy, cellAt('TAM-MEM-1047', 'firmness').t, lastWhat(1047), toasts()],
    ['asap', null, 'ASAP', ['Changed: ship by Nov 17 to none, want to ASAP. Technical agreement reopened'], ['TAM-MEM-1047 changed. Technical agreement reopened.']]);
  s.click('Change Firmness: TAM-MEM-1047, line 1, now ASAP');
  s.type('Firmness: TAM-MEM-1047, line 1', 'need');
  s.eq('a need date with no date: said, kept in the cell', [cellAt('TAM-MEM-1047', 'firmness').ed.err, byNo(1047).firmness], ['A need date needs the desired ship date.', 'asap']);
  s.type('Firmness: TAM-MEM-1047, line 1', 'firm');
  s.eq('none of the four: said', [cellAt('TAM-MEM-1047', 'firmness').ed.err, byNo(1047).firmness], ['Pick how firm the date is.', 'asap']);
  s.key('Firmness: TAM-MEM-1047, line 1', 'Escape');
  s.clean('sales cells');
});
s.step('Technical cells: the line’s update a column at a time, read as Import CSV reads it; leaving the cell saves it', () => {
  s.c.setState({ toasts: [] });
  showCols(['Serial numbers or names', 'Number made', 'Coating', 'Total blade height, mil', 'Membrane area as made', 'Production notes']);
  s.eq('a CCM line: its sizes as made, its process record from before read only (December 2); a membrane line its Total blade height, none of a CCM’s',
    [eds('LAR-CCM-1045').filter((k) => /:/.test(k)), eds('TAM-MEM-1047').filter((k) => /:/.test(k))], [['dims:membrane-area-as-made'], ['proc:total-blade-height-mil']]);
  s.click('All 55');
  s.eq('a cancelled order: none of it; a closed one all of it', [eds('BFH-MEM-1037'), eds('TAM-MEM-1001')], [[], ['carrier', 'tracking', 'names', 'made', 'proc:total-blade-height-mil', 'techNotes']]);
  s.click('Open 13');
  s.click('Change Serial numbers or names: TAM-MEM-1047, line 1');
  s.type('Serial numbers or names: TAM-MEM-1047, line 1', 'TAM-15-01 to -15');
  s.key('Serial numbers or names: TAM-MEM-1047, line 1', 'Enter');
  s.eq('names: the update, who, and its history', [byNo(1047).lines[0].made.names, byNo(1047).lines[0].made.by, byNo(1047).made.by, lastWhat(1047)],
    ['TAM-15-01 to -15', 'corey@celadyne.com', 'corey@celadyne.com', ['Changed the technical update: names']]);
  s.click('Change Number made: TAM-MEM-1047, line 1');
  s.type('Number made: TAM-MEM-1047, line 1', 'fifteen');
  blur('Number made: TAM-MEM-1047, line 1');
  s.eq('left with words: not saved, said in the cell and a note', [cellAt('TAM-MEM-1047', 'made').ed.err, toasts(), byNo(1047).lines[0].made.count],
    ['The number made must be a number.', ['Not saved: The number made must be a number.'], undefined]);
  s.type('Number made: TAM-MEM-1047, line 1', '15');
  blur('Number made: TAM-MEM-1047, line 1');
  s.eq('a number: saved, its count logged by today', [cellAt('TAM-MEM-1047', 'made').t, byNo(1047).lines[0].made.count, byNo(1047).lines[0].made.log, lastWhat(1047)],
    ['15', 15, [{ on: s.c.D.today, count: 15 }], ['Changed the technical update: number made']]);
  s.click('Change Total blade height, mil: TAM-MEM-1047, line 1');
  s.type('Total blade height, mil: TAM-MEM-1047, line 1', '12.5');
  s.key('Total blade height, mil: TAM-MEM-1047, line 1', 'Enter');
  s.click('Change Membrane area as made: LAR-CCM-1045, line 1');
  s.eq('a size: what it takes', [editor('Membrane area as made: LAR-CCM-1045, line 1').attrs.placeholder, editor('Membrane area as made: LAR-CCM-1045, line 1').attrs.type], ['Like 150 × 150 mm', 'text']);
  s.type('Membrane area as made: LAR-CCM-1045, line 1', '70 mm');
  s.key('Membrane area as made: LAR-CCM-1045, line 1', 'Enter');
  s.eq('one length: said', cellAt('LAR-CCM-1045', 'dims:membrane-area-as-made').ed.err, 'Membrane area as made must be a length × width in mm.');
  s.type('Membrane area as made: LAR-CCM-1045, line 1', '7 cm x 7 cm');
  s.key('Membrane area as made: LAR-CCM-1045, line 1', 'Enter');
  s.eq('in any unit, kept in the field’s; the process record a number', [byNo(1047).lines[0].made.proc, byNo(1045).lines[0].made.dims, cellAt('LAR-CCM-1045', 'dims:membrane-area-as-made').t, lastWhat(1045), lastWhat(1047)],
    [{ blade: 12.5 }, { membrane: { L: 70, W: 70 } }, '70 × 70 mm', ['Changed the technical update: membrane area as made'], ['Changed the technical update: total blade height, mil']]);
  s.click('Change Production notes: TAM-MEM-1047, line 1');
  s.type('Production notes: TAM-MEM-1047, line 1', 'Cut from roll R9');
  blur('Production notes: TAM-MEM-1047, line 1');
  s.eq('notes on production, saved on leaving the cell', [byNo(1047).lines[0].made.notes, s.c.state.oa_cell, lastWhat(1047)], ['Cut from roll R9', null, ['Changed the technical update: notes on production']]);
  s.click('Change Serial numbers or names: SAW-STK-1051, line 2');
  s.type('Serial numbers or names: SAW-STK-1051, line 2', 'S-77');
  s.key('Serial numbers or names: SAW-STK-1051, line 2', 'Enter');
  s.eq('on an order of two lines: which', [byNo(1051).lines.map((l) => (l.made && l.made.names) || ''), lastWhat(1051)], [['', 'S-77'], ['Changed the technical update: names on line 2']]);
  const n = byNo(1047).history.length;
  s.click('Change Production notes: TAM-MEM-1047, line 1, now Cut from roll R9');
  blur('Production notes: TAM-MEM-1047, line 1');
  s.eq('left unchanged: nothing saved', [s.c.state.oa_cell, byNo(1047).history.length], [null, n]);
  s.clean('technical cells');
});
s.step('A shipped line’s carrier, tracking and exporter ref: its last shipment’s; none before it ships', () => {
  showCols(['Exporter ref']);
  s.click('Change Tracking: TAM-MEM-1047, line 1');
  s.type('Tracking: TAM-MEM-1047, line 1', '1Z999AA10123456784');
  s.key('Tracking: TAM-MEM-1047, line 1', 'Enter');
  s.click('Change Exporter ref: TAM-MEM-1047, line 1');
  s.type('Exporter ref: TAM-MEM-1047, line 1', 'EX-77');
  s.key('Exporter ref: TAM-MEM-1047, line 1', 'Enter');
  const shp = byNo(1047).shipments.slice(-1)[0];
  s.eq('the shipment, the cells and the history', [shp.tracking, shp.exporterRef, cellAt('TAM-MEM-1047', 'tracking').t, cellAt('TAM-MEM-1047', 'exporterRef').t, lastWhat(1047, 2)],
    ['1Z999AA10123456784', 'EX-77', '1Z999AA10123456784', 'EX-77', ['Changed the shipment of Nov 13: tracking', 'Changed the shipment of Nov 13: exporter ref']]);
  s.eq('a line not shipped: none', eds('TAM-MEM-1049').filter((k) => /carrier|tracking|exporterRef/.test(k)), []);
  s.click('Change Carrier: TAM-MEM-1047, line 1');
  nav('Ordered and shipped');
  nav('Ship Out Samples');
  s.eq('another page and back: the cell left as it was', [s.c.state.oa_cell, cellAt('TAM-MEM-1047', 'carrier').t, !!cellAt('TAM-MEM-1047', 'carrier').edit], [null, '', true]);
  s.click('Change Carrier: TAM-MEM-1047, line 1');
  as('erin@celadyne.com');
  s.eq('someone else signed in: left too', s.c.state.oa_cell, null);
  as('corey@celadyne.com');
  s.clean('shipment cells');
});

/* ================================================================ 16. PO numbers by customer (November 19) */
s.step('PO numbers by customer: the CTO renumbers the orders from Settings, by order date; each keeps the number it had, and names in Execution follow', () => {
  big('corey@celadyne.com');
  const o47 = byNo(1047), ex = s.c.D.docs['EXEC-DIV-FC'], bz = s.c.D.docs['BIZ-DIV-BD'];
  ex.stageGateSets.push({ id: 'SGSET-ORD-R', objectiveId: FC, name: 'TAM-MEM-1047', orderId: o47.id, order: 9 });
  ex.stageGates.push({ id: 'SG-ORD-R1', objectiveId: FC, setId: 'SGSET-ORD-R', name: 'TAM-MEM-1047 · Shipped', orderId: o47.id, orderStepId: 'ship', orderPasses: 'shipped', plannedDate: 2480, actualDate: null, order: 0 });
  const msKr = (id, obj) => ({ id: id, objectiveId: obj, name: 'Ship Tamarack’s samples', trackingType: 'milestone', steps: [{ id: id + '-1', name: 'TAM-MEM-1047 · Tamarack Energy', orderId: o47.id, orderAt: 'shipped', completion: 0, weight: null, due: '' }] });
  ex.keyResults.push(msKr('KR-ORD-R', FC));
  bz.keyResults = (bz.keyResults || []).concat([msKr('KR-ORD-S', BD)]);
  s.c.D.version++;
  s.render();
  nav('Settings');
  const po = () => s.vals.ord.settings.po, rv = () => s.vals.ord.renum;
  s.eq('Settings says how numbers count, and offers the CTO the change', [po().text, po().renum.text], ['Made from the customer’s code, what’s ordered and the next number: TAM-MEM-1056.',
    'Numbers count across all customers. Renumbering counts each customer’s orders from 1001 instead (TAM-MEM-1001, TAM-CCM-1002 …), oldest order date first; each order keeps its former number for search, links and Import CSV. Only the CTO and the CEO can do this, once.']);
  s.click('Renumber by customer…');
  const csv = decodeURIComponent(rv().href.slice(rv().href.indexOf(',') + 1)).replace(/^﻿/, '').split('\r\n');
  s.eq('the sheet: what changes, the first orders, every one in the list', [s.c.sheet().kind, rv().sum, rv().rows.length, rv().rows.slice(0, 2).map((r) => [r.customer, r.on, r.from, r.to]), rv().more, rv().file,
    csv[0], csv[2], csv.length, rv().goLabel], ['ord.renum', '54 orders get new numbers; 1 order keeps its own.', 40, [['Tamarack Energy', 'Feb 17', 'TAM-MEA-1007', 'TAM-MEA-1002'], ['Tamarack Energy', 'Mar 9', 'TAM-MEM-1010', 'TAM-MEM-1003']],
    'And 14 more orders; the list has them all.', 'po-numbers-by-customer.csv', 'Customer,Order date,PO number now,New PO number', 'Tamarack Energy,2026-02-17,TAM-MEA-1007,TAM-MEA-1002', 57, 'Renumber 54 orders']);
  s.eq('what it does, and what it can’t change', [rv().body, rv().care], ['Each customer’s orders are numbered from 1001 by order date, oldest first, across their types. Each order keeps its former number: search, links and Import CSV still find it, and its history says so. Tiles, gates and key result steps named with it follow. New orders then take their customer’s next number.',
    'Numbers already on packing lists, invoices and emails don’t change. The list matches them up.']);
  s.click('Renumber 54 orders');
  s.eq('not until it’s ticked', [rv().noGo, byNo(1047).ref, s.c.sheet().kind], [true, 'TAM-MEM-1047', 'ord.renum']);
  s.check('I understand the new numbers replace the current ones', true);
  s.click('Renumber 54 orders');
  s.eq('renumbered: back in Settings, which says so; the example is the customer’s next', [toasts(), s.c.sheet().kind, po().text, po().renum.text, po().renum.open],
    [['Renumbered 54 orders by customer.'], 'oa.settings', 'Made from the customer’s code, what’s ordered and the customer’s next number: TAM-MEM-1012. Each customer counts from 1001.',
      'Each customer counts its own orders since Oct 13, 4:00 PM, when Corey Staller renumbered 54 orders. Their former numbers still find them.', null]);
  s.eq('each order: its new number, the one it had, its history; one right already kept', [byNo(1047).ref, byNo(1047).cno, byNo(1047).formerRefs, byNo(1047).history.slice(-1)[0].what, byNo(1001).ref, byNo(1001).formerRefs],
    ['TAM-MEM-1009', 1009, ['TAM-MEM-1047'], 'Renumbered by customer: it was TAM-MEM-1047', 'TAM-MEM-1001', undefined]);
  s.eq('in Execution, the set, its gate and the key result’s step follow; Sales’ step on Sales’ next change', [ex.stageGateSets.find((x) => x.id === 'SGSET-ORD-R').name, ex.stageGates.find((g) => g.id === 'SG-ORD-R1').name,
    ex.keyResults.find((k) => k.id === 'KR-ORD-R').steps[0].name, bz.keyResults.find((k) => k.id === 'KR-ORD-S').steps[0].name], ['TAM-MEM-1009', 'TAM-MEM-1009 · Shipped', 'TAM-MEM-1009 · Tamarack Energy', 'TAM-MEM-1047 · Tamarack Energy']);
  s.ns.ORDERS.openRenum(s.c);
  s.eq('once: not offered again', s.c.sheet().kind, 'oa.settings');
  s.click('Edit PO numbers');
  s.eq('PO numbers: the example, and what changed', [s.vals.ord.po.looks, s.vals.ord.po.old], ['TAM-MEM-1012', 'Each customer counts its own orders: RID-STK-1002 became RID-STK-1001, and searching RID-STK-1002 still finds it.']);
  s.c.closeAllSheets();
  const oz = Object.assign(JSON.parse(JSON.stringify(byNo(1001))), { id: 'o-wait', no: 1099, cno: undefined, formerRefs: undefined, lines: [{ id: 'l1', productId: 'PRD-NONE', qty: 1 }] });
  delete oz.ref;
  s.c.D.orders.orders['o-wait'] = oz;
  s.c.D.version++;
  nav('Settings');
  s.click('Edit PO numbers');
  s.eq('one waiting for a type: its customer’s next once it has one', s.vals.ord.po.old.replace(/^.*still finds it\. /, ''),
    '1 order (PO-1099) waits for a type: set each product’s type in Planning, Edit product. It takes its customer’s next number once it has one.');
  delete s.c.D.orders.orders['o-wait'];
  s.c.D.version++;
  s.c.closeAllSheets();
  s.clean('renumbered');
});
s.step('After it: the number an order had still finds it; a new order takes its customer’s next; a file from before reads as the same orders', () => {
  nav('Ordered and shipped');
  s.type('Find in the table', 'TAM-MEM-1047');
  s.eq('search: the number it had', rowsShown(), ['TAM-MEM-1009']);
  s.key('Find in the table', 'Escape');
  s.click('Add order');
  const a = () => s.vals.ord.add, toks = () => a().poToks.map((t) => t.t).join('');
  s.eq('no customer yet: no number to say', toks(), '···-···-···');
  s.type('Customer', 'Zephyr Labs', ED);
  s.eq('a new customer: from 1001; with no type yet, PO-1056 until it has one', [toks(), a().sub.replace(/^.* · /, '')], ['ZEP-···-1001', 'will be PO-1056']);
  s.click('~Membrane', { within: 'ord-what' });
  s.eq('typed', a().sub.replace(/^.* · /, ''), 'will be ZEP-MEM-1001');
  s.type('Customer', 'Tamarack Energy', ED);
  s.eq('a customer with orders: its next, whatever their types', [a().sub.replace(/^.* · /, ''), a().poToks.map((t) => t.t).join('')], ['will be TAM-MEM-1012', 'TAM-MEM-1012']);
  s.type('Line 1 product', 'PRD-HP', ED);
  s.type('Line 1 model', 'M-HP12', ED);
  s.type('Line 1 quantity', '20', ED);
  s.type('Line 1 unit price', '180', ED);
  s.type('~Desired ship date', '2026-12-04', ED);
  s.type('Taken by, in Sales', BD, ED);
  s.click('Add order', ED);
  s.eq('added as TAM-MEM-1012', [toasts().slice(-1), s.ns.ORD.label(byNo(1056)), byNo(1056).cno, s.c.D.orders.numbering.customers['tamarack energy'].seq], [['TAM-MEM-1012 added. Serial numbers CT-1 thru CT-20.'], 'TAM-MEM-1012', 1012, 1012]);
  s.click('Import CSV');
  const m = () => s.vals.sh.imp;
  s.type('~Or paste the rows', 'PO number,Customer,Order date,Product,Quantity\nTAM-MEM-1047,Tamarack Energy,2026-11-02,HP6-12,15\nTAM-MEM-1030,Tamarack Energy,2026-11-03,HP6-12,5\nTAM-CCM-1003,Tamarack Energy,2026-11-04,HP6-12,5', ED);
  s.eq('Import CSV: a file from before reads the order as here; ours keeps its number if the customer hasn’t used it, else the next', [m().plan.skipped.map((x) => x.po + ': ' + x.why), m().plan.adds.map((x) => x.label)],
    [['TAM-MEM-1047: Already here as TAM-MEM-1009'], ['TAM-MEM-1030', 'TAM-MEM-1031']]);
  s.c.closeAllSheets();
  s.clean('after renumbering');
});
s.step('Only the CTO and the CEO renumber, once; leads, engineers, read-only and signed out aren’t offered it', () => {
  big('dana@celadyne.com');
  nav('Settings');
  const po = () => s.vals.ord.settings.po;
  s.eq('the CEO', !!(po().renum && po().renum.open), true);
  s.click('Renumber by customer…');
  as('sam@celadyne.com');
  s.eq('someone else signed in with the sheet open: not theirs to do', [s.vals.ord.renum.gone, s.vals.ord.renum.sub], [true, 'Only the CTO and the CEO renumber.']);
  s.c.closeAllSheets();
  nav('Settings');
  s.eq('a lead', po().renum, null);
  as('maya@celadyne.com');
  s.eq('an engineer', po().renum, null);
  as('');
  s.eq('signed out', po().renum, null);
  as('corey@celadyne.com');
  s.c.setState({ ro: true });
  s.render();
  s.eq('read-only', po().renum, null);
  s.ns.ORDERS.openRenum(s.c);
  s.eq('nor by asking', s.c.sheet().kind, 'oa.settings');
  s.c.setState({ ro: false });
  s.render();
  s.c.closeAllSheets();
  s.clean('who renumbers');
});

/* ================================================================ 17. A cell in full, and rich notes (November 19) */
s.step('A long cell shows two lines, all of it when clicked; Show less or Esc puts it back; one at a time', () => {
  big('corey@celadyne.com');
  const o47 = byNo(1047), full = 'TAM-MEM-1047-01 to -15, cut from roll R9 and R10, edge trimmed 5 mm';
  o47.lines[0].made = { names: full, notes: 'Pressed at **140 °C**\n- Roll R9\n- *Edge* trimmed 5 mm', at: 1, by: 'toru@celadyne.com' };
  byNo(1049).lines[0].made = { notes: '**Dry** run', at: 1, by: 'toru@celadyne.com' };
  s.c.D.version++;
  as('maya@celadyne.com');
  nav('Ship Out Samples');
  showCols(['Serial numbers or names', 'Production notes']);
  const nm = () => cellAt('TAM-MEM-1047', 'names'), pn = () => cellAt('TAM-MEM-1047', 'techNotes');
  s.eq('long: two lines, its words to hover; notes in one line; a short cell as it was', [nm().cls, !!nm().x, nm().plain, nm().title, pn().t, pn().cls, !!pn().x, cellAt('TAM-MEM-1047', 'customer').plain],
    [' wr', true, false, full, 'Pressed at 140 °C · Roll R9 · Edge trimmed 5 mm', ' wr', true, true]);
  const dry = cellAt('TAM-MEM-1049', 'techNotes');
  s.eq('short notes with marks: in full when clicked, to see them', [dry.t, dry.cls, !!dry.x, dry.plain], ['Dry run', ' wr', true, false]);
  s.click('key:orders.spCellAll', { within: nm().dk });
  s.eq('clicked: all of it, wider, Show less to put it back', [nm().cls, nm().xv.flat, nm().xv.rich, nm().title, nm().xv.aria, s.c.state.oa_xcell.endsWith('|names'), s.has(full)],
    [' wr open', true, null, '', 'Show less of Serial numbers or names: TAM-MEM-1047, line 1', true, true]);
  s.click('key:orders.spCellAll', { within: pn().dk });
  const bl = pn().xv.rich.blocks;
  s.eq('one at a time: the notes now, formatted', [!!nm().x, pn().cls, pn().xv.flat, bl.map((b) => [b.isP, b.isUl, b.isOl]), bl.map((b) => b.rows.map((r) => r.runs.map((x) => x.cls + ':' + x.t)))],
    [true, ' wr open', false, [[true, false, false], [false, true, false]], [[['rt-r:Pressed at ', 'rt-r rt-b:140 °C']], [['rt-r:Roll R9'], ['rt-r rt-i:Edge', 'rt-r: trimmed 5 mm']]]]);
  s.ok(s.has('140 °C'), 'drawn: its marks shown, not its words in one line');
  s.key('Show less of Production notes: TAM-MEM-1047, line 1', 'Escape');
  s.eq('Esc: back to two lines', [s.c.state.oa_xcell, !!pn().x], ['', true]);
  s.click('key:orders.spCellAll', { within: pn().dk });
  s.click('Show less of Production notes: TAM-MEM-1047, line 1');
  s.eq('Show less: the same', [s.c.state.oa_xcell, !!pn().x], ['', true]);
  s.click('key:orders.spCellAll', { within: nm().dk });
  nav('Ordered and shipped');
  nav('Ship Out Samples');
  s.eq('another page and back: as it was', [s.c.state.oa_xcell, !!nm().x], ['', true]);
  s.click('key:orders.spCellAll', { within: nm().dk });
  as('corey@celadyne.com');
  s.eq('someone else signed in: as it was', s.c.state.oa_xcell, '');
  showCols(['Serial numbers or names', 'Production notes']);
  s.eq('a cell they may change opens to change it instead', [nm().x, !!nm().edit, nm().cls], [null, true, ' wr ed']);
  const o51 = Object.keys(doc().orders).map((k) => doc().orders[k]).find((o) => o.cancelled);
  o51.lines[0].made = { names: full, at: 1, by: 'toru@celadyne.com' };
  s.c.D.version++;
  s.click('All 55');
  const cn = () => sp().rows.filter((r) => r.id === o51.id).map((r) => r.cells.find((c) => c.k === 'c-names')).find((c) => c.t === full);
  s.eq('a cancelled order’s: in full when clicked, not to change', [!!cn().x, cn().edit], [true, null]);
  s.click('key:orders.spCellAll', { within: cn().dk });
  s.eq('open', [!!cn().xv, cn().cls], [true, ' wr open']);
  const was = o51.cancelled;
  o51.cancelled = null;
  s.c.D.version++;
  s.render();
  s.eq('back on, so theirs to change: the box’s button, not shown in full as well', [cn().xv, cn().x, !!cn().edit, cn().cls], [null, null, true, ' wr ed']);
  o51.cancelled = was;
  s.c.D.version++;
  s.render();
  s.clean('cells in full');
});
s.step('The box: three rows for notes, fourteen at most; where the box was seen, kept or dropped; keys it leaves alone; Cmd+Enter saves', () => {
  const L = 'Production notes: TAM-MEM-1049, line 1', box = () => editor(L), cur = () => s.c.state.oa_cell.v;
  const ev = (v, a, b, more) => Object.assign({ target: { value: v, selectionStart: a, selectionEnd: b == null ? a : b } }, more || {});
  s.click('~Change Production notes: TAM-MEM-1049, line 1');
  s.eq('a note of one line: three rows to write in', box().attrs.rows, 3);
  s.type(L, Array(20).fill('Rolled').join('\n'));
  s.eq('twenty: fourteen, then it scrolls', box().attrs.rows, 14);
  s.type(L, 'Dry run, then wet');
  s.fire(box(), 'onChange', ev(cur(), 0, 3));
  s.click('Bold');
  s.eq('where a change saw it: Bold on that', cur(), '**Dry** run, then wet');
  s.click('Italic');
  s.eq('its buttons one after another: on what the last selected', cur(), '***Dry*** run, then wet');
  s.fire(box(), 'onBlur', ev(cur(), 15, 19, { relatedTarget: { closest: (q) => (q === '.oa-ced' ? {} : null) } }));
  s.click('Bold');
  s.eq('where it was on going to a button', cur(), '***Dry*** run, **then** wet');
  s.fire(s.find('Bold', { handler: 'onBlur' }), 'onBlur', { relatedTarget: { closest: (q) => (q === '.oa-ced' ? {} : null) } });
  s.eq('from a button back to the box: still changing it', [!!s.c.state.oa_cell, byNo(1049).lines[0].made.notes], [true, '**Dry** run']);
  const v0 = cur();
  [{ key: 'b', ctrlKey: true, altKey: true }, { key: 'i', ctrlKey: true, shiftKey: true }].forEach((k) => s.fire(box(), 'onKeyDown', ev(cur(), 0, 9, k)));
  s.eq('Ctrl+Alt (AltGr) and Ctrl+Shift with B or I: left to the keyboard', cur(), v0);
  s.type(L, '- Wet run');
  let stopped = 0;
  const stop = () => { stopped++; };
  [{ key: 'Enter', shiftKey: true }, { key: 'Enter', altKey: true }].forEach((k) => s.fire(box(), 'onKeyDown', ev(cur(), cur().length, null, Object.assign({ preventDefault: stop }, k))));
  s.eq('Shift+Enter and Alt+Enter in a list: a line as the box makes it, not the next item', [cur(), stopped], ['- Wet run', 0]);
  s.fire(box(), 'onKeyDown', ev(cur(), cur().length, null, { key: 'Enter', preventDefault: stop }));
  s.eq('Enter: the next item, instead of the box’s own new line', [cur(), stopped], ['- Wet run\n- ', 1]);
  s.type(L, 'Wet run');
  s.fire(box(), 'onPointerUp', ev(cur(), 0, 3));
  s.type(L, 'Wet run twice');
  s.click('Bold');
  s.eq('seen in other words: Bold at the end', cur(), 'Wet run twice****');
  s.type(L, 'Wet run');
  s.fire(box(), 'onPointerUp', ev(cur(), 0, 3));
  s.fire(box(), 'onChange', { target: { value: cur() } });
  s.click('Bold');
  s.eq('an event that doesn’t say where: the place seen before kept', cur(), '**Wet** run');
  s.fire(box(), 'onKeyDown', ev(cur(), 0, null, { key: 'Enter', metaKey: true }));
  s.eq('Cmd+Enter saves', [byNo(1049).lines[0].made.notes, s.c.state.oa_cell], ['**Wet** run', null]);
  s.clean('the box');
});
s.step('Changing a cell: a box showing all of its text; rich notes with Bold, Italic and the lists, by buttons or keys; Enter goes on with a list, Ctrl/Cmd+Enter saves', () => {
  showCols(['Customer PO']);
  const L = 'Production notes: TAM-MEM-1047, line 1', box = () => editor(L), cur = () => s.c.state.oa_cell.v;
  const ev = (v, a, b, more) => Object.assign({ target: { value: v, selectionStart: a, selectionEnd: b == null ? a : b } }, more || {});
  s.click('Change Customer PO: TAM-MEM-1047, line 1');
  s.eq('words in a box that grows to show them', [editor('Customer PO: TAM-MEM-1047, line 1').tag, editor('Customer PO: TAM-MEM-1047, line 1').attrs.rows], ['textarea', 1]);
  s.type('Customer PO: TAM-MEM-1047, line 1', 'TE-4471 for the Q1 pilot line, per the call with Dana on Nov 12 and the revised quote of Nov 14');
  s.eq('longer: more rows', editor('Customer PO: TAM-MEM-1047, line 1').attrs.rows, 3);
  s.type('Customer PO: TAM-MEM-1047, line 1', 'TE-4471\nQ1 pilot');
  s.key('Customer PO: TAM-MEM-1047, line 1', 'Enter');
  s.eq('Enter saves it; a line pasted in becomes a space', byNo(1047).customerPo, 'TE-4471 Q1 pilot');
  s.click('~Change Production notes: TAM-MEM-1047, line 1');
  s.eq('notes: their marks in a box of three rows or more, Bold, Italic and the lists above it, the keys said', [box().tag, box().attrs.rows, box().attrs['data-rt'], ['Bold', 'Italic', 'Bulleted list', 'Numbered list'].map((x) => s.has(x)),
    cellAt('TAM-MEM-1047', 'techNotes').ed.saysKeys], ['textarea', 3, 'oa-cell', [true, true, true, true], 'Ctrl+Enter or Cmd+Enter saves, as does leaving the cell; Esc cancels.']);
  s.type(L, 'Cut from roll R9 at 140 C');
  s.fire(box(), 'onKeyDown', ev(cur(), 20, 25, { key: 'b', ctrlKey: true }));
  s.fire(box(), 'onKeyDown', ev(cur(), 14, 16, { key: 'I', metaKey: true }));
  s.eq('Ctrl+B and Cmd+I on what’s selected', cur(), 'Cut from roll *R9* at **140 C**');
  s.fire(box(), 'onPointerUp', ev(cur(), cur().length));
  s.click('Bulleted list');
  s.eq('a list by its button, where the box last had its caret', cur(), '- Cut from roll *R9* at **140 C**');
  s.fire(box(), 'onKeyDown', ev(cur(), cur().length, null, { key: 'Enter' }));
  s.eq('Enter in an item: the next', cur(), '- Cut from roll *R9* at **140 C**\n- ');
  s.fire(box(), 'onKeyDown', ev(cur(), cur().length, null, { key: 'Enter' }));
  s.eq('again, on an empty one: the list ends', cur(), '- Cut from roll *R9* at **140 C**\n');
  s.type(L, cur() + 'Trimmed 5 mm');
  const pv = cellAt('TAM-MEM-1047', 'techNotes').ed.rt.preview.blocks;
  s.eq('a preview of what the marks do', [pv.map((b) => [b.isP, b.isUl]), pv[0].rows[0].runs.map((x) => x.cls + ':' + x.t), s.has('Shows as')],
    [[[false, true], [true, false]], ['rt-r:Cut from roll ', 'rt-r rt-i:R9', 'rt-r: at ', 'rt-r rt-b:140 C'], true]);
  s.fire(box(), 'onBlur', { relatedTarget: { closest: (q) => (q === '.oa-ced' ? {} : null) }, target: { value: cur(), selectionStart: 3, selectionEnd: 3 } });
  s.eq('focus to one of its buttons: still changing it', [!!s.c.state.oa_cell, byNo(1047).lines[0].made.notes], [true, 'Pressed at **140 °C**\n- Roll R9\n- *Edge* trimmed 5 mm']);
  s.fire(box(), 'onKeyDown', ev(cur(), 0, null, { key: 'Enter' }));
  s.eq('plain Enter before an item’s words: a new line as usual, not saved', [s.c.state.oa_cell && s.c.state.oa_cell.v.slice(0, 2), byNo(1047).lines[0].made.notes.slice(0, 7)], ['- ', 'Pressed']);
  s.fire(box(), 'onKeyDown', ev(cur(), cur().length, null, { key: 'Enter', ctrlKey: true }));
  s.eq('Ctrl+Enter saves: the note with its marks; the cell its words in one line', [byNo(1047).lines[0].made.notes, s.c.state.oa_cell, cellAt('TAM-MEM-1047', 'techNotes').t, lastWhat(1047)],
    ['- Cut from roll *R9* at **140 C**\nTrimmed 5 mm', null, 'Cut from roll R9 at 140 C · Trimmed 5 mm', ['Changed the technical update: notes on production']]);
  s.click('~Change Production notes: TAM-MEM-1047, line 1');
  s.click('Numbered list');
  s.eq('nowhere seen yet: the list on the last line', cur(), '- Cut from roll *R9* at **140 C**\n1. Trimmed 5 mm');
  s.key(L, 'Escape');
  s.eq('Esc: not saved', byNo(1047).lines[0].made.notes, '- Cut from roll *R9* at **140 C**\nTrimmed 5 mm');
  s.click('~Change Production notes: TAM-MEM-1047, line 1');
  s.click('Italic');
  s.fire(s.find('Italic', { handler: 'onBlur' }), 'onBlur', { relatedTarget: null });
  s.eq('focus leaving its buttons for elsewhere: saved', [byNo(1047).lines[0].made.notes, s.c.state.oa_cell], ['- Cut from roll *R9* at **140 C**\nTrimmed 5 mm**', null]);
  s.clean('rich in a cell');
});
s.step('Rich notes in the technical update, and on the order', () => {
  s.click('Open TAM-MEM-1047, line 1');
  s.click('Change the update', { within: 'Technical update' });
  const l = () => s.vals.ord.update.lines[0], box = () => s.find('Production notes', { handler: 'onKeyDown' });
  s.eq('the notes: their box with Bold, Italic and the lists, a preview of the marks', [box().tag, box().attrs['data-rt'], l().notes, !!l().rt.preview, s.has('Shows as')],
    ['textarea', 'rt-upd-l1', '- Cut from roll *R9* at **140 C**\nTrimmed 5 mm**', true, true]);
  s.eq('the box as tall as its text, three rows at least, twelve at most', [box().attrs.rows, l().notesRows], [3, 3]);
  s.type('Production notes', ['Pressed at 140 C', 'Roll R9', 'Roll R10', 'x'.repeat(150), 'End'].join('\n'));
  s.eq('four lines and one wrapping to three rows', [box().attrs.rows, l().notesRows], [7, 7]);
  s.type('Production notes', Array(20).fill('line').join('\n'));
  s.eq('twelve at most; it scrolls past that', l().notesRows, 12);
  s.type('Production notes', 'Edge trim 5 mm');
  s.eq('plain words: no preview; its buttons say where focus goes', [l().rt.preview, s.has('Shows as'), typeof l().rt.leave], [null, false, 'function']);
  s.fire(box(), 'onChange', { target: { value: l().notes, selectionStart: 0, selectionEnd: 4 } });
  s.click('Bold');
  s.fire(box(), 'onBlur', { target: { value: l().notes, selectionStart: 14, selectionEnd: 18 } });
  s.click('Italic');
  s.eq('where a change and leaving the box saw it', l().notes, '**Edge** trim *5 mm*');
  s.type('Production notes', '- Edge trim');
  s.fire(box(), 'onKeyDown', { key: 'Enter', ctrlKey: true, target: { value: l().notes, selectionStart: 11, selectionEnd: 11 } });
  s.eq('Ctrl+Enter in a list: not the next item', l().notes, '- Edge trim');
  s.eq('a list numbered from where it starts', s.ns.ORDERS.richVM('3. Trim\n4. Cut').blocks.map((b) => [b.isOl, b.start]), [[true, 3]]);
  s.type('Production notes', 'Edge trim 5 mm\nCut from R9');
  s.fire(box(), 'onPointerUp', { target: { value: l().notes, selectionStart: 0, selectionEnd: l().notes.length } });
  s.click('Numbered list');
  s.fire(box(), 'onKeyDown', { key: 'b', ctrlKey: true, target: { value: l().notes, selectionStart: 3, selectionEnd: 7 } });
  s.eq('a numbered list by its button, Ctrl+B in it', l().notes, '1. **Edge** trim 5 mm\n2. Cut from R9');
  s.click('Save update', ED);
  s.click('Open TAM-MEM-1047, line 1');
  const it = s.vals.ord.order.upd.rows[0].items.find((x) => x.k === 'notes');
  s.eq('saved; the order shows it formatted', [byNo(1047).lines[0].made.notes, it.rich.blocks.map((b) => [b.isOl, b.start, b.rows.map((r) => r.runs.map((x) => x.cls + ':' + x.t))])],
    ['1. **Edge** trim 5 mm\n2. Cut from R9', [[true, 1, [['rt-r rt-b:Edge', 'rt-r: trim 5 mm'], ['rt-r:Cut from R9']]]]]);
  s.c.closeAllSheets();
  s.clean('rich in the update');
});

/* ================================================================ 18. Correcting a completed order (November 19) */
s.step('Correct order: the CTO and the CEO, on a completed order, from its sheet and its row; not a lead, not an open order', () => {
  big('corey@celadyne.com');
  const id = byNo(1001).id, openIt = () => { s.ns.ORDERS.open(s.c, id); s.render(); };
  nav('Ordered and shipped');
  s.click('Shipped 41');
  showAll();
  const has = (ref) => actsOf(ref)[0].indexOf('Correct order') >= 0;
  s.eq('on a completed order’s menu, for the CTO; the CEO too; not a lead', [has('TAM-MEM-1001'), (as('dana@celadyne.com'), has('TAM-MEM-1001')), (as('sam@celadyne.com'), has('TAM-MEM-1001'))], [true, true, false]);
  as('corey@celadyne.com');
  s.click('All 55');
  showAll();
  s.eq('not on an open order', has('TAM-MEM-1047'), false);
  openIt();
  s.eq('on its sheet, where Change order isn’t', [s.vals.ord.order.canFix, s.vals.ord.order.canChange, s.has('Correct order')], [true, false, true]);
  s.c.closeAllSheets();
  s.ns.ORDERS.open(s.c, byNo(1047).id); s.render();
  s.eq('an open order: Change order, not this', [s.vals.ord.order.canFix, s.vals.ord.order.canChange], [false, true]);
  s.c.closeAllSheets();
  as('toru@celadyne.com');
  openIt();
  s.eq('not a lead, on its sheet either', s.vals.ord.order.canFix, false);
  s.c.closeAllSheets();
  as('corey@celadyne.com');
  s.c.setState({ ro: true });
  s.render();
  openIt();
  s.eq('not read-only', s.vals.ord.order.canFix, false);
  s.c.setState({ ro: false });
  s.c.closeAllSheets();
  openIt();
  s.click('Correct order');
  s.type('Order date', '2026-01-04', ED);
  s.type('~Why it’s corrected', 'x', ED);
  as('sam@celadyne.com');
  s.click('Save correction');
  s.eq('someone else signed in with it open: not saved, and said', [s.c.sheet().err, iso(byNo(1001).receivedOn)], ['Only the CTO and the CEO correct a completed order.', '2026-01-06']);
  as('corey@celadyne.com');
  s.c.closeAllSheets();
  s.clean('who corrects');
});
s.step('Correcting it: Change order’s fields and what was recorded, said before and after; a step it would leave open, refused; why asked; nothing reopened', () => {
  const ORD = s.ns.ORD, o = () => byNo(1001), id = o().id, a = () => s.vals.ord.add;
  s.ns.ORDERS.open(s.c, id); s.render();
  s.click('Correct order');
  s.eq('Change order’s sheet, as a correction: its process kept, its steps below with their dates', [a().title, a().okLabel, a().ask, a().procLocked, a().procHint, a().hasSteps, a().fix.note],
    ['Correct TAM-MEM-1001', 'Save correction', 'A correction reopens nothing: every step stays done.', true, 'Kept: a correction doesn’t change its steps.', false,
      'TAM-MEM-1001 is complete. A correction reopens nothing: every step stays done. It goes in the order’s history, with who, when and why, and in Settings › Corrections.']);
  s.eq('a date box for each step’s own date, the date as it is for the rest', a().fix.steps.map((x) => [x.own, x.ro]), [[false, true], [true, false], [true, false], [false, true], [false, true], [false, true], [false, true]]);
  s.eq('each step’s date: its own to correct, or where it comes from', a().fix.steps.map((x) => [x.name, x.own, x.own ? x.on : x.text, x.from]),
    [['PO received', false, 'Jan 6', 'From the order date'], ['Technical agreement', true, '2026-01-07', 'Technical’s answer'], ['Picked and packed', true, '2026-01-20', 'Done by hand'],
      ['Shipped', false, 'Jan 21', 'From its shipments'], ['Delivered', false, 'Jan 24', 'From the delivery'], ['Invoiced', false, 'Jan 24', 'From its invoice'], ['Paid', false, 'Feb 15', 'From its payments']]);
  s.eq('what was recorded: its shipment, delivery, invoice and payment', [a().fix.ships.map((x) => [x.title, x.on, x.qtys.map((q) => q.label + ' ' + q.v), x.carrier, x.tracking]), a().fix.acc.on,
    a().fix.invs.map((v) => [v.title, v.number, v.amount, v.on, v.dueOn]), a().fix.pays.map((p) => [p.title, p.on, p.amount, p.ref]), [a().fix.fin.on, a().fix.fin.hint], a().fix.noWords, s.has('Nothing changed yet.')],
    [[['Shipment of Jan 21', '2026-01-21', ['samples 10'], '', '']], '2026-01-24', [['Invoice', 'INV-1001', '1800', '2026-01-24', '2026-02-23']], [['Payment of Feb 15', '2026-02-15', '1800', 'ACH']], ['', 'The technical update’s; moving it moves the steps it dated.'], true, true]);
  s.click('Save correction');
  s.eq('nothing changed: nothing saved', s.c.sheet().err, 'Nothing to correct: it’s as recorded.');
  s.type('Customer', '', ED);
  s.eq('Change order’s own checks, said before saving', a().fix.problem, 'Add the customer.');
  s.type('Customer', 'Tamarack Energy', ED);
  s.type('Shipped on', '', ED);
  s.eq('a record’s, too', a().fix.problem, 'The shipment of Jan 21 needs its date.');
  s.type('Shipped on', '2026-01-21', ED);
  s.click('Add a shipment');
  s.eq('a new shipment’s quantity left empty: nothing on it', a().fix.problem, 'The new shipment ships nothing: remove it instead.');
  s.type('New shipment, quantity', '1', ED);
  s.type('New shipment, quantity', '', ED);
  s.eq('a quantity typed, then cleared: none', a().fix.problem, 'The new shipment ships nothing: remove it instead.');
  s.click('Remove the new shipment');
  s.type('Order date', '2026-01-05', ED);
  s.type('Shipped on', '2026-01-22', ED);
  s.type('Tracking', 'FX-77', ED);
  s.type('Number', 'INV-1001-A', { within: 'Invoice' });
  s.type('Amount', '1900', { within: 'Invoice' });
  s.eq('a step it would leave open, said before saving', a().fix.problem, 'Paid wouldn’t be done: $100 left to pay. A correction leaves every step done.');
  s.click('Save correction');
  s.eq('and refused', s.c.sheet().err, 'Paid wouldn’t be done: $100 left to pay. A correction leaves every step done.');
  s.type('Amount', '1900', { within: 'Payment of Feb 15' });
  s.type('Picked and packed, its date', '2026-01-19', ED);
  s.eq('each change, before and after', a().fix.words.map((w) => w.t), ['order date Jan 6 to Jan 5', 'Picked and packed Jan 20 to Jan 19', 'shipment of Jan 21 dated Jan 22', 'shipment of Jan 21 tracking none to FX-77',
    'invoice number INV-1001 to INV-1001-A', 'invoice INV-1001 amount $1,800 to $1,900', 'payment of Feb 15 amount $1,800 to $1,900']);
  s.click('Save correction');
  s.eq('why, asked', s.c.sheet().err, 'Say why it’s corrected: it goes in the order’s history and in Settings › Corrections.');
  s.type('~Why it’s corrected', ' The import read dates day first ', ED);
  const ag = JSON.stringify(o().agreement), n0 = o().history.length;
  s.click('Save correction');
  s.ok(toasts().indexOf('TAM-MEM-1001 corrected.') >= 0, 'saved, and said');
  s.eq('saved: still complete, its agreement as it was, its PO number kept', [s.c.sheet(), iso(o().receivedOn), iso(o().steps[2].doneOn), iso(o().shipments[0].on), o().shipments[0].tracking, o().invoice.number, o().invoice.amount, o().payments[0].amount,
    ORD.isClosed(o()), JSON.stringify(o().agreement) === ag, ORD.label(o()), o().changedBy],
    [null, '2026-01-05', '2026-01-19', '2026-01-22', 'FX-77', 'INV-1001-A', 1900, 1900, true, true, 'TAM-MEM-1001', 'corey@celadyne.com']);
  s.eq('its history: one line, each change before and after, and why', [o().history.length - n0, lastWhat(1001)],
    [1, ['Corrected: order date Jan 6 to Jan 5; Picked and packed Jan 20 to Jan 19; shipment of Jan 21 dated Jan 22; shipment of Jan 21 tracking none to FX-77; invoice number INV-1001 to INV-1001-A; invoice INV-1001 amount $1,800 to $1,900; payment of Feb 15 amount $1,800 to $1,900. Why: The import read dates day first']]);
  const lg = ORD.fixLog(doc())[0];
  s.eq('the log of corrections', [lg.by, lg.reason, lg.order, lg.what.length], ['corey@celadyne.com', 'The import read dates day first', { id: id, label: 'TAM-MEM-1001', customer: 'Tamarack Energy' }, 7]);
  s.ns.ORDERS.open(s.c, id); s.render();
  s.eq('its sheet’s history says it', s.vals.ord.order.history[0].what.slice(0, 44), 'Corrected: order date Jan 6 to Jan 5; Picked');
  s.c.closeAllSheets();
  s.ns.ORDERS.open(s.c, id); s.render();
  s.click('Correct order');
  s.type('Reference', 'ACH 0412', { within: 'Payment of Feb 15' });
  s.type('~Why it’s corrected', 'The bank’s reference', ED);
  s.click('Save correction');
  s.eq('a payment’s reference corrected', lastWhat(1001), ['Corrected: payment of Feb 15 reference ACH to ACH 0412. Why: The bank’s reference']);
  as('maya@celadyne.com');
  s.ns.ORDERS.open(s.c, id); s.render();
  s.eq('for someone who doesn’t see money: without the amounts and the invoice; one all about money not there', s.vals.ord.order.history[0].what,
    'Corrected: order date Jan 6 to Jan 5; Picked and packed Jan 20 to Jan 19; shipment of Jan 21 dated Jan 22; shipment of Jan 21 tracking none to FX-77. Why: The import read dates day first');
  s.c.closeAllSheets();
  s.clean('a correction');
});
s.step('Correcting: shipments and payments added and removed, a customer and its PO number, a customer new here and its code; the Execution step named with its number follows', () => {
  as('corey@celadyne.com');
  const ORD = s.ns.ORD, o = () => byNo(1002), id = o().id, a = () => s.vals.ord.add, ex = s.c.D.docs['EXEC-DIV-FC'];
  ex.keyResults.push({ id: 'KR-FIX', objectiveId: FC, name: 'Ship Ridgeline’s stack', trackingType: 'milestone', steps: [{ id: 'KR-FIX-1', name: 'RID-STK-1002 · Ridgeline Power', orderId: id, orderAt: 'shipped', completion: 100, weight: null, due: '' }] });
  o().agreement = null;   // skipped, as an import skips it
  o().steps[1].skipped = { on: o().receivedOn, by: 'corey@celadyne.com', reason: 'Imported' };
  s.c.D.version++;
  s.ns.ORDERS.open(s.c, id); s.render();
  s.click('Correct order');
  s.eq('its agreement skipped, its process is still kept', [ORD.isClosed(o()), a().procLocked, a().fix.steps[1].from], [true, true, 'Skipped']);
  s.click('Add a shipment');
  s.eq('a new shipment, dated today', [a().fix.ships.length, a().fix.ships[1].title, a().fix.ships[1].on], [2, 'New shipment', iso(s.c.D.today)]);
  s.type('Shipment of ' + a().fix.ships[0].title.replace('Shipment of ', '') + ', quantity', '0.5', ED);
  s.type('New shipment, quantity', '0.5', ED);
  s.type('Shipped on', '2026-02-02', { within: 'New shipment' });
  s.click('Add a payment');
  s.type('Amount', '1', { within: 'New payment' });
  s.type('Amount', String(o().payments[0].amount - 1), { within: a().fix.pays[0].aria });
  const s0 = a().fix.ships[0].title.replace('Shipment of ', ''), p0 = a().fix.pays[0].title.replace('Payment of ', ''), amt = ORD.fixMoney(o().payments[0].amount), amt1 = ORD.fixMoney(o().payments[0].amount - 1);
  s.eq('split in two, a payment added', a().fix.words.map((w) => w.t), ['shipment of ' + s0 + ' 1 to 0.5 stacks', 'shipment added: Feb 2, 0.5 stacks', 'payment of ' + p0 + ' amount ' + amt + ' to ' + amt1, 'payment added: $1 on ' + ORD.dayWords(s.c.D.today)]);
  s.click('Remove the new payment');
  s.click('Remove the new shipment');
  s.eq('removed again; half of it shipped would leave Shipped open', [a().fix.ships.length, a().fix.pays.length, a().fix.problem], [1, 1, 'Shipped wouldn’t be done: 0.5 of 1 shipped. A correction leaves every step done.']);
  s.type('Shipment of ' + s0 + ', quantity', '1', ED);
  s.type('Amount', String(o().payments[0].amount), { within: a().fix.pays[0].aria });
  s.eq('as it was', [a().fix.problem, a().fix.noWords], ['', true]);
  s.type('Customer', 'Tamarack Energy', ED);
  s.eq('said with the rest', a().fix.words.map((w) => w.t), ['customer Ridgeline Power to Tamarack Energy', 'PO number RID-STK-1002 to TAM-STK-1002']);
  s.eq('another customer, its code for the PO number, its number kept while one count serves every customer; the old one still finds it', [a().poToks.map((t) => t.t), a().poHint, a().fix.po, a().askCode],
    [['TAM-STK-1002'], 'Follows its corrected customer or type; RID-STK-1002 still finds it.', 'Its PO number becomes TAM-STK-1002, for its customer and type; RID-STK-1002 still finds it.', false]);
  s.type('Customer', 'Ridge Hydrogen', ED);
  s.eq('a customer new here: its code asked, as Add order asks it', [a().askCode, a().custCode, a().fix.po], [true, 'RDG', 'Its PO number becomes RDG-STK-1002, for its customer and type; RID-STK-1002 still finds it.']);
  s.type('~Customer code', 'RGH', ED);
  s.type('~Why it’s corrected', 'Imported under the wrong customer', ED);
  s.click('Save correction');
  s.eq('saved: its number for its customer, the one it had kept', [ORD.label(o()), o().formerRefs.slice(-1)[0], ORD.codes(doc())['ridge hydrogen'].code, ORD.findRef(doc(), 'RID-STK-1002') === o(), toasts().slice(-1)[0], lastWhat(1002)[0]],
    ['RGH-STK-1002', 'RID-STK-1002', 'RGH', true, 'RID-STK-1002 corrected. Its PO number is RGH-STK-1002 now; RID-STK-1002 still finds it.',
      'Corrected: customer Ridgeline Power to Ridge Hydrogen; PO number RID-STK-1002 to RGH-STK-1002. Why: Imported under the wrong customer']);
  s.eq('a key result step in Execution named with its old number takes the new one', ex.keyResults.find((k) => k.id === 'KR-FIX').steps[0].name, 'RGH-STK-1002 · Ridgeline Power');
  s.clean('a customer corrected');
});
s.step('Settings › Corrections: newest first, each change and why, the whole list as a CSV; the CTO and the CEO only', () => {
  as('corey@celadyne.com');
  nav('Settings');
  const g = () => s.vals.ord.settings.fixes;
  s.eq('newest first', [g().rows.length, g().rows.map((r) => r.head.replace(/ · .* · /, ' · … · ')), g().rows.map((r) => r.why), g().rows[0].what, g().has, g().file, g().none],
    [3, ['RGH-STK-1002 (Ridge Hydrogen) · … · Corey Staller', 'TAM-MEM-1001 (Tamarack Energy) · … · Corey Staller', 'TAM-MEM-1001 (Tamarack Energy) · … · Corey Staller'],
      ['Why: Imported under the wrong customer', 'Why: The bank’s reference', 'Why: The import read dates day first'],
      'customer Ridgeline Power to Ridge Hydrogen; PO number RID-STK-1002 to RGH-STK-1002', true, 'order-corrections.csv', false]);
  const csv = decodeURIComponent(g().href.replace(/^data:text\/csv;charset=utf-8,/, ''));
  s.eq('the CSV: when, who, which, what and why', csv.split('\r\n')[0], '\ufeffWhen,Who,PO number,Customer,What changed,Why');
  s.ok(/RGH-STK-1002,Ridge Hydrogen,customer Ridgeline Power to Ridge Hydrogen; PO number RID-STK-1002 to RGH-STK-1002,Imported under the wrong customer/.test(csv), 'a row per correction');
  as('sam@celadyne.com');
  s.eq('not a lead', s.vals.ord.settings.fixes, null);
  as('dana@celadyne.com');
  s.eq('the CEO', s.vals.ord.settings.fixes.rows.length, 3);
  s.clean('the log of corrections');
});

s.step('Correct completed orders, in Ship Out Samples: why asked once; then their cells change in place, dates too, each a correction; a step left open refused in the cell', () => {
  big('corey@celadyne.com');
  const ORD = s.ns.ORD, sp = () => s.vals.sh.sp, o = () => byNo(1001), why = 'The November 18 import read dates day first';
  o().made = { finishedOn: o().steps[2].doneOn, at: 1, by: 'toru@celadyne.com' };
  s.c.D.version++;
  nav('Ship Out Samples');
  s.click('Shipped 41');
  showCols(['Delivered on', 'Invoice', 'Invoiced on', 'Paid on', 'Finished on', 'Customer PO']);
  const cell = (k) => cellAt('TAM-MEM-1001', k);
  s.eq('before: a completed order’s Sales cells and its dates aren’t to change; the CTO is offered to correct them', [!!cell('customerPo').edit, !!cell('deliveredOn').edit, sp().fixBtn.label, sp().fixing],
    [false, false, 'Correct completed orders', null]);
  s.click('Correct completed orders');
  s.eq('why, asked first', [s.c.sheet().kind, s.vals.sh.fix.title, s.vals.sh.fix.saveLabel], ['oa.fix', 'Correct completed orders', 'Start correcting']);
  s.click('Start correcting');
  s.eq('not without why', [s.c.sheet().err, s.c.state.oa_fix], ['Say why: it goes with each change.', null]);
  s.type('~Why you’re correcting them', ' ' + why + ' ', ED);
  s.click('Start correcting');
  s.eq('correcting: a bar says so, and why; the button and the hint go', [s.c.sheet(), sp().fixing.why, sp().fixing.text, sp().fixBtn, sp().editHint, s.has('Done correcting')],
    [null, 'Why: ' + why, 'Correcting completed orders: their cells change in place, dates too. Each change goes in the order’s history with why, and in Settings › Corrections.', null, '', true]);
  s.click(cell('deliveredOn').edit.aria);
  s.eq('a completed order’s date to change, in a date box, said to be a correction', [cell('deliveredOn').ed.inType, cell('deliveredOn').ed.note], ['date', 'A correction: kept in its history, with why.']);
  const edit = (k, v) => { s.click(cell(k).edit.aria); const L = cell(k).ed.aria; s.type(L, v); s.key(L, 'Enter'); return cell(k); };
  s.type('Delivered on: TAM-MEM-1001, line 1', '2026-01-25');
  s.key('Delivered on: TAM-MEM-1001, line 1', 'Enter');
  s.eq('saved as a correction, with why; the log too', [iso(o().acceptance.on), lastWhat(1001), ORD.fixLog(doc())[0].what, ORD.fixLog(doc())[0].reason, cell('deliveredOn').t, toasts()],
    ['2026-01-25', ['Corrected: delivered Jan 24 to Jan 25. Why: ' + why], ['delivered Jan 24 to Jan 25'], why, 'Jan 25', []]);
  const po0 = o().customerPo || 'none';
  edit('invoice', 'INV-1001-B');
  edit('invoicedOn', '2026-01-26');
  edit('paidOn', '2026-02-16');
  edit('finishedOn', '2026-01-19');
  edit('customerPo', 'TE-4400');
  s.eq('each a correction: the invoice, its date (its due date with it), the payment, the finished date (the step it dated with it), a Sales field', lastWhat(1001, 5), [
    'Corrected: invoice number INV-1001 to INV-1001-B. Why: ' + why,
    'Corrected: invoice INV-1001-B invoiced Jan 24 to Jan 26; invoice INV-1001-B due Feb 23 to Feb 25. Why: ' + why,
    'Corrected: payment of Feb 15 dated Feb 16. Why: ' + why,
    'Corrected: finished date Jan 20 to Jan 19; Picked and packed Jan 20 to Jan 19. Why: ' + why,
    'Corrected: customer PO ' + po0 + ' to TE-4400. Why: ' + why]);
  s.eq('still complete; a correction each in the log', [ORD.isClosed(o()), ORD.fixLog(doc()).length, iso(o().steps[2].doneOn)], [true, 6, '2026-01-19']);
  showCols(['Serial numbers or names']);
  const nm0 = ORD.techText(null, o(), o().lines[0].id, 'names');
  edit('names', 'TAM-MEM-1001-01 to -10');
  s.eq('technical’s cells too, a correction while correcting', lastWhat(1001), ['Corrected: serial numbers or names ' + ORD.fixTxt(nm0) + ' to TAM-MEM-1001-01 to -10. Why: ' + why]);
  showCols(['Tracking', 'Number made']);
  const trk0 = o().shipments[0].tracking || '';
  edit('tracking', 'FX-1001');
  s.eq('the shipment’s words, a correction too', lastWhat(1001), ['Corrected: shipment of Jan 21 tracking ' + ORD.fixTxt(trk0) + ' to FX-1001. Why: ' + why]);
  const bad = edit('deliveredOn', 'soon');
  s.eq('a date that isn’t one: said in the cell', [bad.ed && bad.ed.err, iso(o().acceptance.on)], ['The delivery date must be a date.', '2026-01-25']);
  s.key('Delivered on: TAM-MEM-1001, line 1', 'Escape');
  o().lines[0].made = Object.assign({}, o().lines[0].made, { count: 10 });
  s.c.D.version++;
  const mm = edit('made', '10.0');
  s.eq('the update read as it was: nothing to correct, said in the cell', [mm.ed && mm.ed.err, lastWhat(1001)[0].slice(0, 30)], ['Nothing to correct: it’s as recorded.', 'Corrected: shipment of Jan 21 ']);
  s.key('Number made: TAM-MEM-1001, line 1', 'Escape');
  const q = edit('qty', '12');
  s.eq('one that would leave a step open: refused in the cell, nothing saved', [q.ed && q.ed.err, o().lines[0].qty], ['Shipped wouldn’t be done: 10 of 12 shipped. A correction leaves every step done.', 10]);
  s.key('Quantity: TAM-MEM-1001, line 1', 'Escape');
  s.click('All 55');
  s.eq('an open order’s cells as ever: not a correction', [cellAt('TAM-MEM-1047', 'customerPo').edit ? 'edit' : '', (s.click(cellAt('TAM-MEM-1047', 'customerPo').edit.aria), cellAt('TAM-MEM-1047', 'customerPo').ed.note)], ['edit', '']);
  s.key('Customer PO: TAM-MEM-1047, line 1', 'Escape');
  s.click('Change why');
  s.eq('why, changed', [s.vals.sh.fix.why, s.vals.sh.fix.saveLabel], [why, 'Save']);
  s.type('~Why you’re correcting them', 'Fixing the PO numbers sent', ED);
  s.click('Save');
  edit('customerPo', 'TE-4401');
  s.eq('the next with the new why', [sp().fixing.why, lastWhat(1001)], ['Why: Fixing the PO numbers sent', ['Corrected: customer PO TE-4400 to TE-4401. Why: Fixing the PO numbers sent']]);
  s.click('Shipped 41');
  showCols(['Customer']);
  s.click(cell('customer').edit.aria);
  s.type('Customer: TAM-MEM-1001, line 1', 'Ridgeline Power');
  s.key('Customer: TAM-MEM-1001, line 1', 'Enter');
  s.eq('another customer in a cell: its PO number follows, said', [ORD.label(o()), toasts().slice(-1)[0]], ['RID-MEM-1001', 'TAM-MEM-1001 corrected. Its PO number is RID-MEM-1001 now; TAM-MEM-1001 still finds it.']);
  s.click('Done correcting');
  s.eq('done: its cells as before', [s.c.state.oa_fix, !!cellAt('RID-MEM-1001', 'customerPo').edit, sp().fixBtn.label], [null, false, 'Correct completed orders']);
  s.clean('correcting in the table');
});
s.step('Correcting ends with another page or someone else signing in; a lead isn’t offered it', () => {
  const sp = () => s.vals.sh.sp;
  s.click('Correct completed orders');
  s.type('~Why you’re correcting them', 'x', ED);
  s.click('Start correcting');
  nav('Overview');
  nav('Ship Out Samples');
  s.eq('another page and back: ended', [s.c.state.oa_fix, !!sp().fixBtn], [null, true]);
  s.click('Correct completed orders');
  s.type('~Why you’re correcting them', 'x', ED);
  s.click('Start correcting');
  as('dana@celadyne.com');
  s.eq('someone else signed in: ended', s.c.state.oa_fix, null);
  as('sam@celadyne.com');
  nav('Ship Out Samples');
  s.click('Shipped 41');
  showCols(['Delivered on']);
  s.eq('a lead isn’t offered it', sp().fixBtn, null);
  s.c.setState({ oa_fix: { why: 'x' } });
  s.render();
  s.eq('nor its cells, whatever the state says', [sp().fixing, !!cellAt('RID-MEM-1001', 'deliveredOn') && !!cellAt('RID-MEM-1001', 'deliveredOn').edit], [null, false]);
  s.c.setState({ oa_fix: null });
  s.clean('when correcting ends');
});

s.step('Which of a completed order’s cells are offered to correct: a line with nothing to ship, a payment schedule, no step done by hand before shipping; Paid on is the payment that paid it', () => {
  big('corey@celadyne.com');
  const ORD = s.ns.ORD, sp = () => s.vals.sh.sp, o3 = byNo(1003), o4 = byNo(1004), o5 = byNo(1005), p = clone(o5.payments[0]);
  o3.lines.push({ id: 'l0', productId: o3.lines[0].productId, qty: 0, unit: o3.lines[0].unit, unitPrice: 0 });
  o4.payPlan = [{ id: 'm1', share: 100, at: o4.steps.find((x) => x.done === 'shipped').id, invoice: clone(o4.invoice) }];
  o4.invoice = null;
  o5.steps = o5.steps.filter((x) => x.done !== 'manual');
  o5.payments = [Object.assign({}, p, { id: 'pa', amount: p.amount / 2, on: p.on - 10 }), Object.assign({}, p, { id: 'pb', amount: p.amount / 2 })];
  s.c.D.version++;
  s.eq('each still complete', [o3, o4, o5].map((o) => ORD.isClosed(o)), [true, true, true]);
  nav('Ship Out Samples');
  s.click('Shipped 41');
  showCols(['Shipped on', 'Invoice', 'Invoiced on', 'Paid on', 'Finished on']);
  s.click('Correct completed orders');
  s.type('~Why you’re correcting them', 'Checking the import', ED);
  s.click('Start correcting');
  const rows = (po) => sp().rows.filter((r) => r.cells[0].t === po), ed = (po, k, n) => !!rows(po)[n || 0].cells.find((c) => c.k === 'c-' + k).edit;
  s.eq('a line with nothing to ship has no date shipped to correct; its other line has', [ed('ROC-CCM-1003', 'shippedOn', 0), ed('ROC-CCM-1003', 'shippedOn', 1)], [true, false]);
  s.eq('a payment schedule’s invoices are corrected on the order, not here; its payment is', [ed('BFH-MEM-1004', 'invoice'), ed('BFH-MEM-1004', 'invoicedOn'), ed('BFH-MEM-1004', 'paidOn')], [false, false, true]);
  s.eq('no step done by hand before shipping and no finished date: no finished date to correct', [ed('KES-MEM-1005', 'finishedOn'), ed('BFH-MEM-1004', 'finishedOn')], [false, true]);
  s.click(rows('KES-MEM-1005')[0].cells.find((c) => c.k === 'c-paidOn').edit.aria);
  s.type('Paid on: KES-MEM-1005, line 1', iso(p.on + 1));
  s.key('Paid on: KES-MEM-1005, line 1', 'Enter');
  s.eq('Paid on: the payment that paid it in full, the last', byNo(1005).payments.map((x) => [x.id, x.on - p.on]), [['pa', -10], ['pb', 1]]);
  s.click('Done correcting');
  s.clean('which cells');
});

/* ---------------------------------------------------------- 19. serial numbers (November 19) */
const snNames = (no) => byNo(no).lines.map((l) => (l.made ? l.made.names || null : null));
const ORD_LIST = () => s.ns.ORD.orderList(doc());
const snCells = (po) => sp().rows.filter((r) => r.cells[0].t === po).map((r) => r.cells.find((c) => c.k === 'c-names').t);
const snAdd = (cust, lines) => {
  s.click('Add order');
  s.click('~Membrane', { within: 'ord-what' });
  s.type('Customer', cust, ED);
  lines.forEach((l, i) => {
    if (i) s.click('Add product', ED);
    s.type('Line ' + (i + 1) + ' product', 'PRD-HP', ED);
    s.type('Line ' + (i + 1) + ' quantity', String(l[0]), ED);
    if (l[1]) s.type('Line ' + (i + 1) + ' unit', l[1], ED);
    s.type('Line ' + (i + 1) + ' unit price', '180', ED);
  });
  s.type('~Desired ship date', '2026-12-04', ED);
  s.type('Taken by, in Sales', BD, ED);
  s.click('Add order', ED);
};
s.step('Serial numbers: an order added names each unit, CT-1 up for its customer; Ship Out Samples shows each run as CT-x thru CT-y', () => {
  big('corey@celadyne.com');
  snAdd('Tamarack Energy', [[12], [40, 'm²'], [3]]);
  s.eq('said as it’s added; a name a unit, the line by area none; the order follows them; Tamarack counts from them',
    [toasts().slice(-1), snNames(1056), byNo(1056).serials, doc().numbering.customers['tamarack energy'].sn], [['TAM-MEM-1056 added. Serial numbers CT-1 thru CT-15.'], ['CT-1 thru CT-12', null, 'CT-13 thru CT-15'], true, 15]);
  snAdd('Tamarack Energy', [[2]]);
  snAdd('Juniper Labs', [[1]]);
  s.eq('Tamarack’s next goes on; a customer new here starts at CT-1', [snNames(1057), snNames(1058), toasts().slice(-1)], [['CT-16 thru CT-17'], ['CT-1'], ['JUN-MEM-1058 added. Serial number CT-1.']]);
  nav('Ship Out Samples');
  showCols(['Serial numbers or names']);
  s.eq('Ship Out Samples: each run as CT-x thru CT-y', ['TAM-MEM-1056', 'TAM-MEM-1057', 'JUN-MEM-1058'].map(snCells), [['CT-1 thru CT-12', '', 'CT-13 thru CT-15'], ['CT-16 thru CT-17'], ['CT-1']]);
  s.eq('the order’s sheet: the names under the technical update, nothing recorded yet; its menu the same', (() => {
    s.click('Open TAM-MEM-1056, line 1');
    const u = s.vals.ord.order.upd, out = [u.rows.map((r) => r.items.map((x) => x.label + ': ' + x.value)), u.none, u.label];
    s.c.closeAllSheets(); s.render();
    return out;
  })(), [[['Sample nomenclature: CT-1 thru CT-12'], ['Sample nomenclature: CT-13 thru CT-15']], true, 'Technical update']);
  nav('Ordered and shipped');
  showAll();
  s.eq('… and on its row’s menu', actsOf('TAM-MEM-1056')[0].filter((a) => /update/.test(a)), ['Technical update']);
  const o47 = byNo(1047);
  o47.made = { finishedOn: s.c.D.today - 1, at: 1, by: 'erin@celadyne.com' };
  o47.lines.forEach((l) => { delete l.made; });
  s.c.D.version++;
  s.render();
  showAll();
  s.eq('an order technical gave only its finished date: an update to change', actsOf('TAM-MEM-1047')[0].filter((a) => /update/.test(a)), ['Change the technical update']);
  s.clean('named');
});
s.step('They follow the order: more units take the customer’s next, fewer drop the last ones, a new line is named, another customer gives its next; each said in the history', () => {
  nav('Ship Out Samples');
  const qty = (po, n, v) => { const w = po + ', line ' + n; s.click('Change Quantity: ' + w + ', now ' + byNo(Number(po.slice(-4))).lines[n - 1].qty); s.type('Quantity: ' + w, v); s.key('Quantity: ' + w, 'Enter'); };
  qty('TAM-MEM-1056', 1, '14');
  s.eq('more: Tamarack’s next; said in its history', [snNames(1056)[0], snCells('TAM-MEM-1056')[0], lastWhat(1056), doc().numbering.customers['tamarack energy'].sn],
    ['CT-1 thru CT-12, CT-18 thru CT-19', 'CT-1 thru CT-12, CT-18 thru CT-19', ['Changed: quantity 12,40,3 to 14,40,3, value $9,900 to $10,260; line 1 serial numbers CT-1 thru CT-12 to CT-1 thru CT-12, CT-18 thru CT-19'], 19]);
  qty('TAM-MEM-1056', 3, '1');
  s.eq('fewer: the last ones dropped, not given again', [snNames(1056)[2], lastWhat(1056), doc().numbering.customers['tamarack energy'].sn],
    ['CT-13', ['Changed: quantity 14,40,3 to 14,40,1, value $10,260 to $9,900; line 3 serial numbers CT-13 thru CT-15 to CT-13'], 19]);
  s.click('Open TAM-MEM-1057, line 1');
  s.click('Change order');
  s.click('Add product', ED);
  s.type('Line 2 product', 'PRD-HP', ED);
  s.type('Line 2 quantity', '2', ED);
  s.type('Line 2 unit price', '180', ED);
  s.click('Save changes', ED);
  s.eq('a new line: named', [snNames(1057), lastWhat(1057)], [['CT-16 thru CT-17', 'CT-20 thru CT-21'], ['Changed: lines, line notes, value $360 to $720, type or spec, how it ships, checks from the spec; line 2 serial numbers none to CT-20 thru CT-21']]);
  s.c.closeAllSheets(); s.render();
  s.click('Change Customer: JUN-MEM-1058, line 1, now Juniper Labs');
  s.type('Customer: JUN-MEM-1058, line 1', 'Tamarack Energy');
  s.key('Customer: JUN-MEM-1058, line 1', 'Enter');
  s.eq('another customer: its names that customer’s next', [snNames(1058), lastWhat(1058), doc().numbering.customers['tamarack energy'].sn, doc().numbering.customers['juniper labs'].sn],
    [['CT-22'], ['Changed: customer; serial numbers CT-1 to CT-22'], 22, 1]);
  s.eq('an order saved before keeps what it has: none given, nothing said', (() => { qty('TAM-MEM-1047', 1, '16'); return [snNames(1047), byNo(1047).serials, lastWhat(1047)[0].indexOf('serial') < 0]; })(), [[null], undefined, true]);
  s.clean('followed');
});
s.step('Technical renames them, in the update or the cell; a typed list shows in runs; the box starts with what the cell shows', () => {
  s.click('Open TAM-MEM-1056, line 1');
  s.click('Technical update');
  const U = () => s.vals.ord.update.lines;
  s.eq('the update: the names given, and how they came', [U().map((l) => l.names), U()[0].namesHint],
    [['CT-1 thru CT-12, CT-18 thru CT-19', '', 'CT-13'], 'One name a unit, counting on for each customer. Rename any; “CT-1 thru CT-10” reads as each of the ten.']);
  s.type('Line 1 sample nomenclature', 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-12, CT-18 thru CT-19', ED);
  s.click('Save update');
  s.eq('renamed as typed; the update recorded now', [snNames(1056)[0], s.vals.ord.order.upd.label, s.vals.ord.order.upd.none], ['CT-1 thru CT-4, CT-5R, CT-6 thru CT-12, CT-18 thru CT-19', 'Change the update', false]);
  s.c.closeAllSheets(); s.render();
  nav('Ship Out Samples');
  const cell = (n) => 'Serial numbers or names: TAM-MEM-1056, line ' + n;
  s.click('Change ' + cell(3) + ', now CT-13');
  s.eq('the box starts with what the cell shows', s.c.state.oa_cell.v, 'CT-13');
  s.type(cell(3), 'CT-13, CT-14');
  s.key(cell(3), 'Enter');
  s.eq('a list typed: kept as typed, shown in runs', [snNames(1056)[2], snCells('TAM-MEM-1056')[2], lastWhat(1056)], ['CT-13, CT-14', 'CT-13 thru CT-14', ['Changed the technical update: names on line 3']]);
  const h0 = byNo(1056).history.length;
  s.click('Change ' + cell(3) + ', now CT-13 thru CT-14');
  s.eq('… and the box shows it so', s.c.state.oa_cell.v, 'CT-13 thru CT-14');
  s.key(cell(3), 'Enter');
  s.eq('saved unchanged: nothing written', [byNo(1056).history.length, snNames(1056)[2]], [h0, 'CT-13, CT-14']);
  s.click('Open TAM-MEM-1056, line 3');
  s.eq('the order’s sheet shows them in runs too', s.vals.ord.order.upd.rows.map((r) => r.items[0].label + ': ' + r.items[0].value).slice(-1), ['Sample nomenclature: CT-13 thru CT-14']);
  s.c.closeAllSheets(); s.render();
  const o39 = byNo(1039);
  o39.lines[0].made = { names: 'CT-1, CT-2, CT-3' };
  s.c.D.version++;
  nav('Ordered and shipped');
  menuOf('ROC-CCM-1039');
  s.click('Record delivery', { within: 'oa-menu' });
  s.eq('Record delivery says what shipped, the names in runs', s.vals.ord.mark.shippedText, 'Shipped Thu Nov 12 (2 shipments) · CT-1 thru CT-3');
  s.c.closeAllSheets(); s.render();
  s.clean('renamed');
});
s.step('Import CSV names the units of orders not shipped yet, from each customer’s next, unless unticked', () => {
  nav('Ordered and shipped');
  const TXT = ['PO number,Customer,Order date,Product,Quantity,Unit price,Shipped,Shipped on,Serial numbers or names',
    'S-1,Tamarack Energy,2026-11-10,HP6-12,3,180,,,',
    'S-2,Tamarack Energy,2026-11-02,HP6-12,2,180,,,',
    'S-3,Tamarack Energy,2026-10-01,HP6-12,4,180,4,2026-10-09,',
    'S-4,Basin Hydrogen,2026-11-03,HP6-12,2,180,,,"B-7, B-8"'].join('\n');
  s.click('Import CSV');
  const m = () => s.vals.sh.imp;
  s.type('~Or paste the rows', TXT, ED);
  s.eq('ticked to start: what it names', [m().serials, m().serialsHint], [true, 'Names 5 units on 2 orders, each customer’s from its next CT number. Orders that shipped keep the names in the file, if any.']);
  s.expect('Names 5 units on 2 orders, each customer’s from its next CT number.');
  s.check('~Name the units of orders not shipped yet', false, ED);
  s.eq('unticked: none', [m().serials, m().serialsHint, !!s.find('~Name the units of orders not shipped yet', { within: 'Editor', tag: 'input' }).attrs.checked], [false, 'One name a unit, each customer’s from its next CT number. Orders that shipped keep the names in the file, if any.', false]);
  s.check('~Name the units of orders not shipped yet', true, ED);
  s.eq('ticked again', !!s.find('~Name the units of orders not shipped yet', { within: 'Editor', tag: 'input' }).attrs.checked, true);
  s.click('Import 4 orders', ED);
  const by = (po) => ORD_LIST().find((o) => o.importedAs === po);
  s.eq('named oldest first, Tamarack from its next; the shipped one and the file’s own names kept; those not shipped follow',
    [['S-2', 'S-1', 'S-3', 'S-4'].map((po) => by(po).lines[0].made ? by(po).lines[0].made.names : null), ['S-2', 'S-1', 'S-3', 'S-4'].map((po) => !!by(po).serials)],
    [['CT-23 thru CT-24', 'CT-25 thru CT-27', null, 'B-7, B-8'], [true, true, false, true]]);
  s.click('Import CSV');
  s.type('~Or paste the rows', TXT.replace(/S-/g, 'U-'), ED);
  s.check('~Name the units of orders not shipped yet', false, ED);
  s.click('Import 4 orders', ED);
  s.eq('unticked: none named, none follow', ['U-2', 'U-1'].map((po) => [by(po).lines[0].made || null, !!by(po).serials]), [[null, false], [null, false]]);
  s.clean('imported');
});
s.step('A correction moving a completed order to another customer moves its names to that customer’s next, said before it saves', () => {
  big('corey@celadyne.com');
  const o = byNo(1001), q = o.lines[0].qty, was = 'CT-1 thru CT-' + q, now = 'CT-6 thru CT-' + (5 + q);
  o.serials = true;
  o.lines[0].made = Object.assign({ names: was }, o.lines[0].made || {});
  if (!doc().numbering) doc().numbering = { customers: {}, types: {} };
  doc().numbering.customers['kestrel fuel systems'] = Object.assign({ name: 'Kestrel Fuel Systems' }, doc().numbering.customers['kestrel fuel systems'] || {}, { sn: 5 });
  s.c.D.version++;
  s.render();
  s.eq('a completed order that names its units', [s.ns.ORD.isClosed(o), q > 1], [true, true]);
  s.ns.ORDERS.open(s.c, o.id); s.render();
  s.click('Correct order');
  s.type('Customer', 'Kestrel Fuel Systems', ED);
  s.eq('said before it saves', s.vals.ord.add.fix.words.map((w) => w.t).filter((t) => /serial/.test(t)), ['serial numbers ' + was + ' to ' + now]);
  s.type('~Why it’s corrected', 'Entered under the wrong customer', ED);
  s.click('Save correction');
  s.eq('moved, in its history, Kestrel counting from them', [snNames(1001), lastWhat(1001), doc().numbering.customers['kestrel fuel systems'].sn],
    [[now], ['Corrected: customer Tamarack Energy to Kestrel Fuel Systems; serial numbers ' + was + ' to ' + now + '; PO number TAM-MEM-1001 to KES-MEM-1001. Why: Entered under the wrong customer'], 5 + q]);
  s.clean('corrected');
});

/* ---------------------------------------------------------- 20. serial numbers for older orders (December 1) */
const NEXT_HINT = 'Its customer’s next serial numbers, one per unit, given when you save. Rename any; “CT-1 thru CT-10” reads as each of the ten.';
const openOrder = (no) => { s.ns.ORDERS.open(s.c, byNo(no).id); s.render(); };
const updLines = () => s.vals.ord.update.lines;
s.step('An older order not shipped: the technical update offers each line its customer’s next CT names, given when it’s saved; a line typed keeps its own; one that shipped keeps the PO number’s', () => {
  big('corey@celadyne.com');
  openOrder(1052);
  s.click('Technical update');
  s.eq('offered: Tamarack’s next, one a unit, given when saved', updLines().map((l) => [l.names, l.namesHint]), [['CT-1 thru CT-10', NEXT_HINT]]);
  if (!doc().numbering) doc().numbering = { customers: {}, types: {} };
  doc().numbering.customers['tamarack energy'] = Object.assign({ name: 'Tamarack Energy' }, doc().numbering.customers['tamarack energy'] || {}, { sn: 3 });   // given meanwhile, on another page
  s.click('Save update');
  s.eq('saved: given from the orders as they are then, so two at once never share one; said, in its history; it follows them; Tamarack counts from them',
    [toasts().slice(-1), snNames(1052), byNo(1052).serials, lastWhat(1052), doc().numbering.customers['tamarack energy'].sn],
    [['Technical update saved. Serial numbers CT-4 thru CT-13.'], ['CT-4 thru CT-13'], true, ['Recorded the technical update: serial numbers CT-4 thru CT-13'], 13]);
  s.c.closeAllSheets(); s.render();
  openOrder(1051);
  s.click('Technical update');
  s.eq('two lines: each its own', updLines().map((l) => [l.names, l.namesHint]), [['CT-1', NEXT_HINT], ['CT-2', NEXT_HINT]]);
  s.type('Line 2 stack serial numbers', 'KIT-A', ED);
  s.click('Save update');
  s.eq('the line left as it was takes the next; the one typed keeps its name', [toasts().slice(-1), snNames(1051), byNo(1051).serials, doc().numbering.customers['sawtooth h2 hub'].sn],
    [['Technical update saved. Serial number CT-1.'], ['CT-1', 'KIT-A'], true, 1]);
  s.c.closeAllSheets(); s.render();
  openOrder(1039);
  s.click('~Technical update');
  s.eq('an order that shipped: the PO number’s, as on its labels and certificate', updLines().map((l) => [l.names, l.namesHint]),
    [['ROC-CCM-1039-01 to -60', 'Shipped before serial numbers, named from the PO number and a count: its labels and certificate keep these.']]);
  s.c.closeAllSheets(); s.render();
  openOrder(1049);
  s.click('Technical update');
  s.eq('one sold by area: nothing offered', updLines().map((l) => [l.names, l.namesHint]), [['', 'One name a unit, counting on for each customer. Rename any; “CT-1 thru CT-10” reads as each of the ten.']]);
  s.c.closeAllSheets(); s.render();
  s.clean('offered');
});
s.step('Settings names the units of older orders not shipped yet, each customer’s from its next, oldest first; listed before it saves; once', () => {
  nav('Settings');
  const sn = () => s.vals.ord.settings.sn, so = () => s.vals.ord.snolder;
  s.eq('Settings says how many, and offers the CTO the list', [sn().text, !!sn().open],
    ['9 orders not shipped yet have no serial numbers on 153 units: they were added before serial numbers, or imported without them. Naming them gives each its customer’s next CT numbers, oldest order first.', true]);
  s.expect('9 orders not shipped yet have no serial numbers on 153 units');
  s.click('Name their units…');
  s.expect('9 orders get serial numbers for 153 units.');
  s.expect('CT-31 thru CT-70');
  s.expect('Each customer’s orders take its next CT numbers, oldest order first');
  const dl = s.find('Download the list', { tag: 'a' });
  s.eq('the file, from the page', [dl.attrs.href === so().href, dl.attrs.download], [true, 'serial-numbers-for-older-orders.csv']);
  const csv = decodeURIComponent(so().href.slice(so().href.indexOf(',') + 1)).replace(/^﻿/, '').split('\r\n');
  s.eq('the list: each order, its date, PO number and the names it gets, oldest first; a tie by number; Sawtooth after the CT-1 just given; every line in the file',
    [s.c.sheet().kind, so().title, so().sum, so().rows.map((r) => [r.customer, r.on, r.ref, r.names]), so().more, so().file, csv[0], csv[1], csv.length, so().goLabel],
    ['ord.snolder', 'Name the units of older orders?', '9 orders get serial numbers for 153 units.',
      [['Sawtooth H2 Hub', 'Oct 9', 'SAW-STK-1042', 'CT-2'], ['Ridgeline Power', 'Oct 12', 'RID-STK-1043', 'CT-1 thru CT-2'], ['Larkspur Hydrogen', 'Oct 26', 'LAR-CCM-1045', 'CT-1 thru CT-50'],
        ['Larkspur Hydrogen', 'Nov 2', 'LAR-STK-1046', 'CT-51'], ['Northfork Utilities', 'Nov 3', 'NOR-MEA-1048', 'CT-1 thru CT-16'], ['Rockfish Hydrogen', 'Nov 4', 'ROC-CCM-1050', 'CT-1 thru CT-30'],
        ['Rockfish Hydrogen', 'Nov 16', 'ROC-CCM-1053', 'CT-31 thru CT-70'], ['Ridgeline Power', 'Nov 16', 'RID-MEA-1054', 'CT-3 thru CT-14'], ['Sawtooth H2 Hub', 'Nov 16', 'SAW-SYS-1055', 'CT-3']],
      '', 'serial-numbers-for-older-orders.csv', 'Customer,Order date,PO number,Line,Serial numbers', 'Sawtooth H2 Hub,2026-10-09,SAW-STK-1042,1,CT-2', 11, 'Name the units of 9 orders']);
  s.eq('what it does, and what it leaves', so().body, 'Each customer’s orders take its next CT numbers, oldest order first, so CT names already given don’t change. Lines technical has named keep their names, and orders that shipped keep the names on their labels and certificates. Each order’s history says what it was given, and from then on its names follow its quantity, as an order added since November 19 does.');
  s.click('Name the units of 9 orders');
  s.eq('named: back in Settings, which says when, by whom and how many', [toasts().slice(-1), s.c.sheet().kind, sn().text, sn().open],
    [['Named the units of 9 orders: 153 serial numbers.'], 'oa.settings', 'Corey Staller named the units of 9 older orders on Oct 13, 4:00 PM: 153 serial numbers. Orders added since are named when they’re added.', null]);
  s.expect('Corey Staller named the units of 9 older orders');
  s.ok(!s.has('Name their units…'), 'and offers it no more');
  s.eq('each order its names and a line in its history; it follows them from now on; each customer counts from them',
    [snNames(1042), snNames(1053), snNames(1055), byNo(1053).serials, lastWhat(1053), ['sawtooth h2 hub', 'rockfish hydrogen', 'larkspur hydrogen', 'tamarack energy'].map((k) => doc().numbering.customers[k].sn)],
    [['CT-2'], ['CT-31 thru CT-70'], ['CT-3'], true, ['Serial numbers given from Settings: CT-31 thru CT-70'], [3, 70, 51, 13]]);
  s.eq('those named before keep theirs; one that shipped keeps what it has', [snNames(1052), snNames(1051), snNames(1039), byNo(1039).serials], [['CT-4 thru CT-13'], ['CT-1', 'KIT-A'], [null], undefined]);
  s.ns.ORDERS.openSnOlder(s.c);
  s.eq('once: not offered again', s.c.sheet().kind, 'oa.settings');
  s.c.closeAllSheets(); s.render();
  nav('Ship Out Samples');
  s.click('Change Quantity: ROC-CCM-1053, line 1, now 40');
  s.type('Quantity: ROC-CCM-1053, line 1', '42');
  s.key('Quantity: ROC-CCM-1053, line 1', 'Enter');
  s.eq('from now on its names follow its quantity, from Rockfish’s next', [snNames(1053), doc().numbering.customers['rockfish hydrogen'].sn], [['CT-31 thru CT-72'], 72]);
  s.clean('named older');
});
s.step('Only the CTO and the CEO name them; someone else signed in with the list open isn’t offered it; once named elsewhere, the list says so', () => {
  big('dana@celadyne.com');
  nav('Settings');
  const sn = () => s.vals.ord.settings.sn, so = () => s.vals.ord.snolder;
  s.eq('the CEO', !!(sn() && sn().open), true);
  s.click('Name their units…');
  as('sam@celadyne.com');
  s.eq('someone else signed in with the list open: not theirs to do', [so().gone, so().sub], [true, 'Only the CTO and the CEO name them.']);
  s.c.closeAllSheets();
  nav('Settings');
  s.eq('a lead', sn(), null);
  as('maya@celadyne.com');
  s.eq('an engineer', sn(), null);
  as('');
  s.eq('signed out', sn(), null);
  as('corey@celadyne.com');
  s.c.setState({ ro: true });
  s.render();
  s.eq('read-only', sn(), null);
  s.ns.ORDERS.openSnOlder(s.c);
  s.eq('nor by asking', s.c.sheet().kind, 'oa.settings');
  s.c.setState({ ro: false });
  s.render();
  s.click('Name their units…');
  const csv = decodeURIComponent(so().href.slice(so().href.indexOf(',') + 1)).replace(/^\ufeff/, '').split('\r\n');
  s.eq('an order of two lines: a row each in the file, in words in the list', [csv.filter((r) => /SAW-STK-1051/.test(r)), so().rows.find((r) => r.ref === 'SAW-STK-1051').names],
    [['Sawtooth H2 Hub,2026-11-05,SAW-STK-1051,1,CT-2', 'Sawtooth H2 Hub,2026-11-05,SAW-STK-1051,2,CT-3'], 'line 1 CT-2; line 2 CT-3']);
  s.expect('line 1 CT-2; line 2 CT-3');
  s.ns.ORD.snOlder(doc(), s.c.D.portfolio, { now: s.c.now(), who: 'dana@celadyne.com' });   // on another page, come in as this one saves
  s.click('Name the units of 11 orders');
  s.eq('named on another page as it saves: nothing named twice, and it says so', [toasts(), s.c.sheet().kind, doc().numbering.snOlder.by], [['Nothing named: they were named on another page.'], 'ord.snolder', 'dana@celadyne.com']);
  s.eq('… and the list says it’s done', [so().gone, so().sub], [true, 'Done: every order not shipped yet has its serial numbers.']);
  s.expect('Done: every order not shipped yet has its serial numbers.');
  s.c.closeAllSheets(); s.render();
  as('sam@celadyne.com');
  nav('Settings');
  s.eq('then everyone sees when, by whom and how many', [sn().text, sn().open], ['Dana Whitcomb named the units of 11 older orders on Oct 13, 4:00 PM: 165 serial numbers. Orders added since are named when they’re added.', null]);
  s.expect('Dana Whitcomb named the units of 11 older orders');
  s.clean('who names them');
});

s.step('More than forty orders to name: the first forty listed, the rest said; the file has them all', () => {
  big('corey@celadyne.com');
  const o = byNo(1053);
  for (let i = 0; i < 31; i++) { const c = clone(o); c.id = 'o-more-' + i; c.no = 1100 + i; c.ref = 'ROC-CCM-' + (1100 + i); c.history = []; doc().orders[c.id] = c; }
  s.c.D.version++;
  nav('Settings');
  s.click('Name their units…');
  const so = () => s.vals.ord.snolder, csv = decodeURIComponent(so().href.slice(so().href.indexOf(',') + 1)).replace(/^﻿/, '').split('\r\n');
  s.eq('forty, the rest said; every one in the file', [so().sum, so().rows.length, so().more, csv.length, csv[csv.length - 2]],
    ['42 orders get serial numbers for 1,405 units.', 40, 'And 2 more orders; the list has them all.', 45, 'Rockfish Hydrogen,2026-11-16,ROC-CCM-1130,1,CT-1271 thru CT-1310']);
  s.expect('And 2 more orders; the list has them all.');
  s.c.closeAllSheets();
  s.clean('more than forty');
});

s.step('An update open while its order is named or shipped elsewhere: names given since are kept, none given twice, none to an order that shipped', () => {
  big('corey@celadyne.com');
  const P = s.c.D.portfolio, ORD = s.ns.ORD;
  if (!doc().numbering) doc().numbering = { customers: {}, types: {} };
  const asItSaves = (fn) => { const m0 = s.c.mutate; s.c.mutate = function () { s.c.mutate = m0; fn(); return m0.apply(this, arguments); }; };   // another page's change, pulled in as this one saves
  openOrder(1043);
  s.click('Technical update');
  s.eq('offered Ridgeline’s next', updLines().map((l) => l.names), ['CT-1 thru CT-2']);
  asItSaves(() => { doc().numbering.customers['ridgeline power'] = { name: 'Ridgeline Power', sn: 5 }; ORD.snGive(doc(), P, byNo(1043)); });
  s.click('Save update');
  s.eq('named as it saved: those names kept, none given again', [toasts().slice(-1), snNames(1043), doc().numbering.customers['ridgeline power'].sn, lastWhat(1043)],
    [['Technical update saved.'], ['CT-6 thru CT-7'], 7, ['Recorded the technical update']]);
  s.c.closeAllSheets(); s.render();
  openOrder(1054);
  s.click('Technical update');
  s.eq('the next order offered past them', updLines().map((l) => l.names), ['CT-8 thru CT-19']);
  ORD.snGive(doc(), P, byNo(1054));
  s.c.D.version++;
  s.render();
  s.eq('named before it saves: the box shows them', [updLines()[0].names, updLines()[0].namesHint], ['CT-8 thru CT-19', 'One name a unit, counting on for each customer. Rename any; “CT-1 thru CT-10” reads as each of the ten.']);
  s.click('Save update');
  s.eq('… and keeps them', [toasts().slice(-1), snNames(1054), doc().numbering.customers['ridgeline power'].sn], [['Technical update saved.'], ['CT-8 thru CT-19'], 19]);
  s.c.closeAllSheets(); s.render();
  openOrder(1050);
  s.click('Technical update');
  s.eq('offered Rockfish’s next', updLines().map((l) => l.names), ['CT-1 thru CT-30']);
  asItSaves(() => { const o = byNo(1050); o.shipments = (o.shipments || []).concat([{ id: 'sh-meanwhile', on: s.c.D.today, lines: [{ lineId: o.lines[0].id, qty: o.lines[0].qty }], files: [], by: 'sam@celadyne.com', at: 1 }]); });
  s.click('Save update');
  s.eq('shipped as it saved: none given', [toasts().slice(-1), snNames(1050), byNo(1050).serials, (doc().numbering.customers['rockfish hydrogen'] || {}).sn], [['Technical update saved.'], [null], undefined, undefined]);
  s.c.closeAllSheets(); s.render();
  openOrder(1051);
  s.click('Technical update');
  s.type('Line 1 stack serial numbers', '', ED);
  s.click('Save update');
  s.eq('a line cleared: none for it; the other the next', [toasts().slice(-1), snNames(1051)], [['Technical update saved. Serial number CT-1.'], [null, 'CT-1']]);
  s.c.closeAllSheets(); s.render();
  s.clean('named elsewhere');
});

/* ---------------------------------------------------------- 21. how a line was made (December 2, canvas row 8): the technical
   update's rows in the order asked, each CCM's tapes, decal % and loadings, written into the line's Production notes as
   they're typed; Ship Out Samples shows the note and edits it as rich text; an input changed after follows into its line
   while lines typed by hand stay, a line changed both ways asks (N-1); by type (N-2); a membrane's Total blade height and
   CCM's process record from before (N-3) */
const U8 = () => s.vals.ord.update.lines[0];
const T8 = (label, v) => s.type(label, v, ED);
const LD8 = (i, side) => { const x = U8().build.units.rows[i][side].load; return [x.v, x.fx, x.entered]; };
const NOTE8 = ['**Base membrane:** BF-12, lot L2611-04, order #4471-12', '**sPPSU:** 18 wt%, batch SP-1126-02', '**Blade height:** 10 mil', '**Crosslinker:** XL-2, 0.10 per RU',
  '**Solvent type:** NMP', '**Crosslinking conditions:** 120 °C, 4 h, under vacuum', '**Glue layer:** 5 wt%, 2 layers, 4 mil blade height',
  '**Decal conditions:** 500 psi(g), 3 min, 140 °C; anode decal 70.7 × 70.7 mm, cathode decal 70.7 × 70.7 mm', '', '**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm²',
  '**Cathode catalyst tape:** Pt/C C-1119, Pt/C, 0.32 mg/cm²', '**Sample catalyst loading:**', '- CT-1: anode decal 93%, 0.41 mg/cm²; cathode decal 95%, 0.30 mg/cm²',
  '- CT-2: anode decal 92%, 0.40 mg/cm²; cathode decal 96%, 0.31 mg/cm²', '- CT-3: anode decal 88%, 0.38 mg/cm²; cathode decal 94%, 0.30 mg/cm². *Anode edge lifted on transfer; trimmed 2 mm.*',
  '- CT-4: anode decal 94%, 0.41 mg/cm²; cathode decal 95%, 0.30 mg/cm²', '- CT-5: anode decal 93%, 0.41 mg/cm²; cathode decal 97%, 0.31 mg/cm²', '- CT-6: anode decal 92%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²'].join('\n');
const six8 = () => { byNo(1045).lines[0].qty = 6; s.c.D.version++; return s.render(); };   // Larkspur's CCMs, six of them for the story
s.step('The technical update: how a line was made, each CCM’s tapes and loadings, and the note they write; Ship Out Samples shows it (December 2)', () => {
  big('erin@celadyne.com');
  six8();
  openOrder(1045);
  s.click('Technical update');
  s.eq('a wider sheet; a CCM line: the rows for how they were made in the order asked, a row per CCM, no process record of its own, the Production notes box',
    [s.vals.ui.sheetCls, U8().build.rows.map((r) => r.label), U8().build.closed, U8().build.units.title, U8().build.units.rows.map((u) => u.name), U8().proc, U8().notesLabel, U8().nt.tag],
    ['sheet wide', ['Base membrane', 'sPPSU', 'Blade height', 'Crosslinker', 'Solvent type', 'Crosslinking conditions', 'Glue layer', 'Decal conditions'], false, 'Each CCM',
      ['CT-1', 'CT-2', 'CT-3', 'CT-4', 'CT-5', 'CT-6'], [], 'Production notes', '']);
  T8('Base membrane name', 'BF-12'); T8('Base membrane lot', 'L2611-04'); T8('Base membrane order #', '4471-12');
  T8('sPPSU solution, wt%', '18'); T8('sPPSU batch #', 'SP-1126-02'); T8('Blade height, mil', '10');
  T8('Crosslinker type', 'XL-2'); T8('Crosslinker amount per RU', '0.10'); T8('Solvent type', 'NMP'); T8('Crosslinking conditions', '120 °C, 4 h, under vacuum');
  s.eq('the glue layer’s boxes once ticked', [U8().build.rows[6].fields.length, U8().build.rows[6].none], [0, 'Ticked, its solution, layers and blade height show.']);
  s.check('Has a glue layer', true, ED);
  s.eq('…ticked', U8().build.rows[6].fields.map((f) => f.aria), ['Glue layer solution, wt%', 'Glue layers', 'Glue layer blade height, mil']);
  T8('Glue layer solution, wt%', '5'); T8('Glue layers', '2'); T8('Glue layer blade height, mil', '4');
  s.eq('the decal row: a unit picked beside the pressure and each size, ft-lb and cm until changed (December 2, canvas row 9: D-1, D-2)',
    U8().build.rows[7].fields.map((f) => (f.units ? f.units.aria + ' ' + f.units.v + ' ' + f.units.opts.map((o) => o.label).join('/') : f.aria)),
    ['Decal pressure units ft-lb psi(g)/ft-lb', 'Decal time, min', 'Decal temperature, °C', 'Anode decal units cm in/cm/mm', 'Cathode decal units cm in/cm/mm']);
  T8('Decal pressure', '500'); T8('Decal pressure units', 'psi(g)'); T8('Decal time, min', '3'); T8('Decal temperature, °C', '140');
  T8('Anode decal length', '70.7'); T8('Anode decal width', '70.7'); T8('Anode decal units', 'mm'); T8('Cathode decal length', '70.7'); T8('Cathode decal width', '70.7'); T8('Cathode decal units', 'mm');
  T8('Anode tape name', 'IrOx A-1126'); T8('Anode tape catalyst species', 'IrO₂'); T8('Anode tape catalyst loading, mg/cm²', '0.44');
  T8('Cathode tape name', 'Pt/C C-1119'); T8('Cathode tape catalyst species', 'Pt/C'); T8('Cathode tape catalyst loading, mg/cm²', '0.32');
  [['CT-1', 93, 95], ['CT-2', 92, 96], ['CT-3', 88, 94], ['CT-4', 94, 95], ['CT-5', 93, 97], ['CT-6', 92, 95]].forEach(([n, a, c]) => { T8(n + ' anode decal, %', String(a)); T8(n + ' cathode decal, %', String(c)); });
  s.eq('each loading worked out: the tape’s × the decal %, saying how (N-5)', [LD8(0, 'a'), LD8(2, 'a'), LD8(1, 'c'), U8().build.units.rows[0].a.load.cls], [['0.41', '0.44 × 93%', false], ['0.39', '0.44 × 88%', false], ['0.31', '0.32 × 96%', false], 'in num ord-bn ord-ucalc']);
  T8('CT-3 anode catalyst loading, mg/cm²', '0.38');
  s.eq('typed over: entered, with the way back', [LD8(2, 'a'), U8().build.units.rows[2].a.load.reset.aria, U8().build.units.rows[2].a.load.cls], [['0.38', 'Entered', true], 'CT-3: use the worked-out 0.39', 'in num ord-bn ord-uent']);
  s.click('CT-3: use the worked-out 0.39', ED);
  s.eq('back to the worked-out one', LD8(2, 'a'), ['0.39', '0.44 × 88%', false]);
  T8('CT-3 anode catalyst loading, mg/cm²', '0.38');
  T8('CT-3 notes', 'Anode edge lifted on transfer; trimmed 2 mm.');
  s.eq('the Production notes box: written as Erin types, in the order asked (N-6); said; nothing typed by hand', [U8().nt.tag, U8().nt.said, U8().nt.sub, U8().notes, U8().problem],
    ['Follows the inputs', 'Wrote 17 lines from the inputs.', '', NOTE8, '']);
  s.eq('…shown formatted: the line’s rows, the tapes, a bullet per CCM', U8().rt.preview.blocks.map((b) => (b.isUl ? 'list ' : 'lines ') + b.rows.length), ['lines 8', 'lines 3', 'list 6']);
  s.clean('filled in');
  s.click('Save update');
  const m = byNo(1045).lines[0].made;
  s.eq('saved: the names given, the inputs as typed, the note, what the inputs wrote', [toasts().slice(-1), m.names, m.build.glue, m.tapes.a.map((t) => t.load), m.units['CT-3'], m.notes === NOTE8, Object.keys(m.noteFrom).length, m.proc],
    [['Technical update saved. Serial numbers CT-1 thru CT-6.'], 'CT-1 thru CT-6', { wt: '5', layers: '2', blade: '4', on: true }, ['0.44'], { a: '88', aL: '0.38', c: '94', note: 'Anode edge lifted on transfer; trimmed 2 mm.' }, true, 17, undefined]);
  s.eq('…the decal conditions with the units picked', m.build.decal, { pres: '500', min: '3', temp: '140', aL: '70.7', aW: '70.7', cL: '70.7', cW: '70.7', presU: 'psi(g)', aU: 'mm', cU: 'mm' });
  s.eq('the order’s sheet: the note under Production notes, formatted', [s.vals.ord.order.upd.rows[0].items.map((x) => x.label).slice(-1), !!s.vals.ord.order.upd.rows[0].items.slice(-1)[0].rich], [['Production notes'], true]);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('opened again: as saved, nothing rewritten, nothing asked', [U8().notes === NOTE8, U8().nt.said, U8().nt.both, LD8(2, 'a'), U8().build.units.rows[2].note.v], [true, '', [], ['0.38', 'Entered', true], 'Anode edge lifted on transfer; trimmed 2 mm.']);
  s.c.closeAllSheets(); s.render();
  nav('Ship Out Samples');
  showCols(['Production notes']);
  const pn = () => cellAt('LAR-CCM-1045', 'techNotes');
  s.eq('Ship Out Samples: the note in two lines, its lines between dots, for Erin to change (N-7: the one column)', [pn().t, pn().cls, !!pn().edit, sp().cols ? sp().cols.filter((c) => /notes/i.test(c.label)).length : 1],
    [s.ns.ORD.richPlain(NOTE8), ' wr ed', true, 1]);
  as('sam@celadyne.com');
  showCols(['Production notes']);
  s.eq('Sam reads it: two lines, not his to change', [!!pn().edit, !!pn().x], [false, true]);
  s.click('key:orders.spCellAll', { within: pn().dk });
  s.eq('clicked: the whole note, formatted as saved', pn().xv.rich.blocks.map((b) => (b.isUl ? 'list ' : 'lines ') + b.rows.length + ' ' + b.rows[0].runs[0].cls + ':' + b.rows[0].runs[0].t),
    ['lines 8 rt-r rt-b:Base membrane:', 'lines 3 rt-r rt-b:Anode catalyst tape:', 'list 6 rt-r:CT-1: anode decal 93%, 0.41 mg/cm²; cathode decal 95%, 0.30 mg/cm²']);
  s.clean('Ship Out Samples');
});
s.step('Editing the note in Ship Out Samples, then an input changed: its line follows, the line typed by hand stays; a line changed both ways asks (December 2, N-1)', () => {
  as('erin@celadyne.com');
  const L8 = 'Production notes: LAR-CCM-1045, line 1';
  s.click('~Change ' + L8);
  s.type(L8, NOTE8 + '\n\nPacked with desiccant, two to a box.');
  blur(L8);
  const m = () => byNo(1045).lines[0].made;
  s.eq('saved as typed; the inputs and what they wrote as they were: editing the note never changes them', [m().notes.split('\n').slice(-1)[0], m().units['CT-4'].a, Object.keys(m().noteFrom).length],
    ['Packed with desiccant, two to a box.', '94', 17]);
  openOrder(1045);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('opened: it follows the inputs, a line typed by hand, nothing rewritten yet', [U8().nt.tag, U8().nt.sub, U8().nt.said, U8().nt.both], ['Follows the inputs', '1 line typed by hand', '', []]);
  s.check('Has a glue layer', false, ED);
  s.eq('the glue layer unticked: its line taken out, said', [U8().notes.indexOf('Glue layer'), U8().nt.said], [-1, 'Took out the Glue layer line: its input is blank now. Kept the line typed by hand.']);
  s.check('Has a glue layer', true, ED);
  s.eq('ticked again: its line back as it was, nothing to say', [U8().notes === m().notes, U8().nt.said], [true, '']);
  T8('CT-4 anode decal, %', '90');
  s.eq('CT-4 corrected: its loading worked out again, its line rewritten, the typed line kept; said',
    [LD8(3, 'a'), U8().notes.split('\n')[15], U8().notes.split('\n').slice(-1)[0], U8().nt.said],
    [['0.40', '0.44 × 90%', false], '- CT-4: anode decal 90%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²', 'Packed with desiccant, two to a box.', 'Rewrote CT-4’s line from the inputs. Kept the line typed by hand.']);
  T8('Production notes', U8().notes.replace('- CT-5: anode decal 93%, 0.41 mg/cm²', '- CT-5: anode decal 93%, 0.41 mg/cm², re-pressed'));
  T8('CT-4 anode decal, %', '89');
  s.eq('CT-4 changed again after typing in the box: its line still the inputs’, not asked', [U8().nt.both, U8().notes.split('\n')[15]], [[], '- CT-4: anode decal 89%, 0.39 mg/cm²; cathode decal 95%, 0.30 mg/cm²']);
  T8('CT-4 anode decal, %', '90');
  T8('CT-5 cathode decal, %', '96');
  s.eq('CT-5’s line edited by hand and its input changed since: asked, both shown, the edited line kept meanwhile',
    [U8().nt.both.map((c) => [c.words, c.mine, c.theirs, c.use.label, c.keep.label]), U8().notes.indexOf('re-pressed') > 0],
    [[['CT-5’s line was edited by hand, and its inputs changed since.', '- CT-5: anode decal 93%, 0.41 mg/cm², re-pressed; cathode decal 97%, 0.31 mg/cm²',
      '- CT-5: anode decal 93%, 0.41 mg/cm²; cathode decal 96%, 0.31 mg/cm²', 'Use the inputs’ line', 'Keep the edited line']], true]);
  s.click('CT-5’s line: use the inputs’ line', ED);
  s.eq('the inputs’ line used; asked no more', [U8().nt.both, U8().notes.indexOf('re-pressed'), U8().notes.split('\n')[16]], [[], -1, '- CT-5: anode decal 93%, 0.41 mg/cm²; cathode decal 96%, 0.31 mg/cm²']);
  T8('Production notes', U8().notes.replace('- CT-6: anode decal 92%', '- CT-6: anode decal 92% (edge)'));
  T8('CT-6 cathode decal, %', '94');
  s.click('CT-6’s line: keep the edited line', ED);
  s.eq('the edited line kept; asked no more', [U8().nt.both, U8().notes.indexOf('92% (edge)') > 0], [[], true]);
  T8('Production notes', U8().notes.replace('- CT-1: anode decal 93%', '- CT-1: anode decal 93% (scrap)'));
  T8('CT-1 cathode decal, %', '96');
  s.eq('one more asked, then saved without an answer', U8().nt.both.length, 1);
  s.click('Save update');
  s.eq('saved: each edited line kept, the inputs as corrected, the typed line last', [m().notes.indexOf('93% (scrap)') > 0, m().notes.indexOf('92% (edge)') > 0, m().units['CT-4'].a, m().units['CT-1'].c, m().notes.split('\n').slice(-1)[0]],
    [true, true, '90', '96', 'Packed with desiccant, two to a box.']);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('opened again: nothing asked, nothing rewritten (saving kept the edited line)', [U8().nt.both, U8().nt.said], [[], '']);
  s.c.closeAllSheets(); s.render();
  s.clean('following');
});
s.step('Other lines: a membrane’s rows and its Total blade height (N-2, N-3); a CCM line recorded before, read only; a second tape; a CCM renamed; the checks; an MEA; a stack', () => {
  big('erin@celadyne.com');
  openOrder(1047);
  s.click('~Technical update', { within: 'Technical update' });
  s.eq('a membrane line: the rows through the glue layer, its blade row the Total blade height, no decal, no rows per sample',
    [U8().build.rows.map((r) => r.label), U8().build.units, U8().proc, U8().notesLabel], [['Base membrane', 'sPPSU', 'Total blade height', 'Crosslinker', 'Solvent type', 'Crosslinking conditions', 'Glue layer'], null, [], 'Production notes']);
  T8('Base membrane name', 'BF-12'); T8('Total blade height, mil', '12'); T8('Solvent type', 'NMP');
  s.eq('its note', U8().notes, '**Base membrane:** BF-12\n**Total blade height:** 12 mil\n**Solvent type:** NMP');
  s.click('Save update');
  s.eq('saved: the Total blade height the process record’s, as before; the rest as typed', [byNo(1047).lines[0].made.proc, byNo(1047).lines[0].made.build], [{ blade: 12 }, { base: { name: 'BF-12' }, solvent: 'NMP' }]);
  s.c.closeAllSheets(); s.render();
  const o39 = byNo(1039);
  o39.lines[0].made = { names: 'ROC-CCM-1039-01 to -60', count: 60, proc: { coating: 'Decal, blade coated', press: '130 °C, 3 MPa, 5 min', bladeA: 4, bladeC: 6 }, notes: 'Two scrapped for streaks.', at: 1, by: 'erin@celadyne.com' };
  s.c.D.version++; s.render();
  nav('Ship Out Samples');
  showCols(['Total blade height, mil', 'Coating', 'Production notes']);
  s.click('~All', { within: 'Show' });
  s.eq('Ship Out Samples: a membrane’s Total blade height in its column as before; CCM’s process record from before shown, not changed here (N-3)',
    [cellAt('TAM-MEM-1047', 'proc:total-blade-height-mil').t, cellAt('TAM-MEM-1047', 'techNotes').t, cellAt('ROC-CCM-1039', 'proc:coating').t, eds('ROC-CCM-1039').indexOf('proc:coating')],
    ['12', 'Base membrane: BF-12 · Total blade height: 12 mil · Solvent type: NMP', 'Decal, blade coated', -1]);
  openOrder(1039);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('a CCM line recorded before: its process record read only, the rows behind a button, the note as typed',
    [U8().build.old.items.map((x) => x.label + ': ' + x.value), U8().build.closed, U8().nt.tag, U8().notes],
    [['Coating: Decal, blade coated', 'Transfer press: 130 °C, 3 MPa, 5 min', 'Anode blade height, mil: 4', 'Cathode blade height, mil: 6'], true, 'Typed by hand', 'Two scrapped for streaks.']);
  s.click('Record how they were made', ED);
  s.eq('opened: the rows, a row per CCM by its PO-numbered names', [U8().build.closed, U8().build.units.rows.length, U8().build.units.rows[59].name], [false, 60, 'ROC-CCM-1039-60']);
  T8('Solvent type', 'NMP');
  s.eq('the inputs’ lines above the note typed before; said', [U8().notes, U8().nt.tag, U8().nt.said], ['**Solvent type:** NMP\n\nTwo scrapped for streaks.', 'Follows the inputs', 'Wrote 1 line from the inputs. Kept the line typed by hand.']);
  s.click('Save update');
  s.eq('saved: the process record from before kept as it was', byNo(1039).lines[0].made.proc, { coating: 'Decal, blade coated', press: '130 °C, 3 MPa, 5 min', bladeA: 4, bladeC: 6 });
  s.c.closeAllSheets(); s.render();
  six8();
  openOrder(1045);
  s.click('Technical update');
  T8('Anode tape catalyst loading, mg/cm²', '0.44'); T8('CT-5 anode decal, %', '93'); T8('CT-6 anode decal, %', '92');
  s.click('Add an anode tape', ED);
  s.eq('a second anode tape: its row, and a column for each CCM to pick its tape',
    [U8().build.units.tapes.map((t) => t.label + (t.sub ? ' (' + t.sub + ')' : '')), U8().build.units.colA, U8().build.units.colC, U8().build.units.hint],
    [['Anode catalyst tape (First)', 'Anode catalyst tape (Second)', 'Cathode catalyst tape'], true, false, 'With two tapes for an electrode, each CCM picks its own.']);
  T8('Second anode tape name', 'IrOx A-1201'); T8('Second anode tape catalyst loading, mg/cm²', '0.47');
  const tb = U8().build.units.rows[0].a.tape.opts[1].v;
  T8('CT-5 anode tape', tb); T8('CT-6 anode tape', tb);
  s.eq('CT-5 and CT-6 on it: worked out from its loading; the note says each tape once, with its CCMs',
    [LD8(4, 'a')[0], LD8(5, 'a')[0], U8().notes.split('\n').find((t) => /Anode catalyst tape/.test(t))],
    ['0.44', '0.43', '**Anode catalyst tape:** 0.44 mg/cm² (CT-1 thru CT-4); IrOx A-1201, 0.47 mg/cm² (CT-5 thru CT-6)']);
  s.click('Remove the second anode tape', ED);
  s.eq('taken out: one tape again, every CCM on it', [U8().build.units.colA, LD8(4, 'a')[0]], [false, '0.41']);
  T8('CT-6 notes', 'Kept for tests');
  T8('CCM nomenclature', 'CT-1 thru CT-5, CT-6A');
  s.eq('a CCM renamed: its row, and what’s in it, renamed too', [U8().build.units.rows.map((u) => u.name).slice(-1)[0], U8().build.units.rows[5].note.v, U8().build.units.rows[5].a.pct.v], ['CT-6A', 'Kept for tests', '92']);
  T8('CCM nomenclature', 'CT-1 thru CT-600');
  s.eq('at most 500 rows, and said', [U8().build.units.rows.length, U8().build.units.capped], [500, 'The first 500 are listed.']);
  T8('CCM nomenclature', 'CT-1 thru CT-5, CT-6A');
  T8('CT-2 cathode decal, %', '196');
  s.eq('a decal % out of range: said under the rows', U8().problem, 'CT-2’s cathode decal is 196%. A decal % runs from 0 to 100.');
  s.click('Save update');
  s.eq('…and on saving; nothing saved', [s.c.sheet().err, byNo(1045).lines[0].made], ['CT-2’s cathode decal is 196%. A decal % runs from 0 to 100.', undefined]);
  T8('CT-2 cathode decal, %', '96');
  s.eq('put right: nothing said', U8().problem, '');
  s.c.closeAllSheets(); s.render();
  openOrder(1048);
  s.click('Technical update');
  s.eq('an MEA line: all of it, with Frame lamination and Bonding press as before (N-2, N-3)',
    [U8().build.rows.length, U8().build.units.title, U8().build.units.col, U8().build.units.rows.length, U8().proc.map((p) => p.label)], [8, 'Each MEA', 'MEA', 16, ['Frame lamination', 'Bonding press']]);
  s.c.closeAllSheets(); as('toru@celadyne.com');
  openOrder(1051);
  s.click('Technical update');
  s.eq('a stack: as before', [U8().build, U8().nt, U8().notesLabel, U8().proc.map((p) => p.label)], [null, null, 'Notes on the build', ['Cells per stack, as built', 'Compression']]);
  s.c.closeAllSheets(); s.render();
  s.clean('other lines');
});

/* ---------------------------------------------------------- 22. the decal's units and presses (December 2, after the build;
   canvas row 9): the pressure in psi(g) or ft-lb (D-1), each size in in, cm or mm (D-2), Add a decal press for a protocol
   that presses every unit again (D-3), a line per press in the note (D-5); a line saved before units could be picked */
const DEC8 = () => U8().build.rows.filter((r) => /^Decal/.test(r.label));
const UN8 = (r) => r.fields.filter((f) => f.units).map((f) => f.units.aria + ' ' + f.units.v);
const DL8 = () => U8().notes.split('\n').filter((t) => /^\*\*Decal/.test(t));
s.step('The decal’s units and a second press: psi(g) or ft-lb, in, cm or mm, Add a decal press, a line per press (December 2, canvas row 9)', () => {
  as('erin@celadyne.com');
  openOrder(1048);
  s.click('Technical update');
  s.eq('one press: Decal conditions, ft-lb and cm until changed, nothing to take out; Add a decal press under it, for an MEA',
    [DEC8().map((r) => r.label), UN8(DEC8()[0]), !!DEC8()[0].rm, U8().build.press.hint], [['Decal conditions'], ['Decal pressure units ft-lb', 'Anode decal units cm', 'Cathode decal units cm'], false,
      'Add one when the protocol presses each MEA again.']);
  T8('Decal pressure', '25'); T8('Decal time, min', '10'); T8('Anode decal length', '2.78'); T8('Anode decal width', '2.78'); T8('Anode decal units', 'in');
  s.eq('the note says each value in the unit picked, nothing converted', DL8(), ['**Decal conditions:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in']);
  s.click('Add a decal press', ED);
  s.eq('a second press: a row each, named by press, with all the same boxes; the second can be taken out; every MEA goes through each',
    [DEC8().map((r) => r.label + (r.rm ? ' (' + r.rm.aria + ')' : '')), DEC8()[1].fields.map((f) => f.aria || f.a.aria), UN8(DEC8()[1]), U8().build.press.hint],
    [['Decal press 1', 'Decal press 2 (Remove decal press 2)'], ['Decal press 2 pressure', 'Decal press 2 time, min', 'Decal press 2 temperature, °C', 'Decal press 2 anode decal length',
      'Decal press 2 cathode decal length'], ['Decal press 2 pressure units ft-lb', 'Decal press 2 anode decal units cm', 'Decal press 2 cathode decal units cm'],
    'Every MEA goes through each press, in this order.']);
  T8('Decal press 2 pressure', '500'); T8('Decal press 2 pressure units', 'psi(g)'); T8('Decal press 2 temperature, °C', '140');
  T8('Decal press 2 cathode decal length', '7.07'); T8('Decal press 2 cathode decal width', '7.07');
  s.eq('the note: a line per press where Decal conditions was, the first renamed (D-5)', [DL8(), U8().nt.said],
    [['**Decal press 1:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in', '**Decal press 2:** 500 psi(g), 140 °C; cathode decal 7.07 × 7.07 cm'], 'Wrote 2 lines from the inputs.']);
  T8('Decal press 2 temperature, °C', 'hot');
  s.eq('a check names the press', U8().problem, 'Decal press 2 temperature, °C must be a number.');
  T8('Decal press 2 temperature, °C', '140');
  s.click('Add a decal press', ED);
  T8('Decal press 3 time, min', '2');
  s.click('Remove decal press 2', ED);
  s.eq('the second taken out: the third moves up with what was typed in it', [DEC8().map((r) => r.label), DEC8()[1].fields[1].v, DL8()],
    [['Decal press 1', 'Decal press 2'], '2', ['**Decal press 1:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in', '**Decal press 2:** 2 min']]);
  s.click('Add a decal press', ED);
  s.clean('two presses and a blank one');
  s.click('Save update');
  const m = () => byNo(1048).lines[0].made;
  s.eq('saved: each press as typed, a unit beside each value, the blank third left out', [m().build.decal, m().build.decal2, m().build.decal3, m().notes.split('\n').filter((t) => /Decal/.test(t))],
    [{ pres: '25', min: '10', aL: '2.78', aW: '2.78', presU: 'ft-lb', aU: 'in' }, { min: '2' }, undefined, ['**Decal press 1:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in', '**Decal press 2:** 2 min']]);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('opened again: two presses as saved, the units as picked, nothing rewritten', [DEC8().map((r) => r.label), UN8(DEC8()[0]), U8().nt.said],
    [['Decal press 1', 'Decal press 2'], ['Decal press 1 pressure units ft-lb', 'Decal press 1 anode decal units in', 'Decal press 1 cathode decal units cm'], '']);
  T8('Decal press 1 pressure', '30');
  s.eq('press 1 changed: its line rewritten, named by its press', [DL8()[0], U8().nt.said], ['**Decal press 1:** 30 ft-lb, 10 min; anode decal 2.78 × 2.78 in', 'Rewrote the Decal press 1 line from the inputs.']);
  T8('Decal press 1 pressure', '25');
  T8('Production notes', U8().notes.replace('**Decal press 1:** 25 ft-lb', '**Decal press 1:** 25 ft-lb (re-torqued)'));
  T8('Decal press 1 pressure', '28');
  s.eq('press 1’s line edited by hand, then its pressure changed: asked, by its press', U8().nt.both.map((c) => [c.words, c.use.aria]),
    [['The Decal press 1 line was edited by hand, and its inputs changed since.', 'The Decal press 1 line: use the inputs’ line']]);
  s.click('The Decal press 1 line: use the inputs’ line', ED);
  T8('Decal press 1 pressure', '25');
  s.click('Add a decal press', ED);
  T8('Decal press 3 time, min', '4');
  s.click('Save update');
  s.click('Change the update', { within: 'Technical update' });
  s.click('Remove decal press 3', ED);
  s.eq('a third saved, then taken out: its line out, said', [DL8(), U8().nt.said],
    [['**Decal press 1:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in', '**Decal press 2:** 2 min'], 'Took out the Decal press 3 line: its input is blank now.']);
  s.click('Remove decal press 2', ED);
  s.eq('back to one press: Decal conditions again, its line renamed, the others’ out', [DEC8().map((r) => r.label), DL8(), U8().nt.said],
    [['Decal conditions'], ['**Decal conditions:** 25 ft-lb, 10 min; anode decal 2.78 × 2.78 in'], 'The inputs changed 3 lines.']);
  s.c.closeAllSheets(); s.render();
  openOrder(1047);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('a membrane line: no decal conditions, no press to add', [U8().build.rows.some((r) => /^Decal/.test(r.label)), U8().build.press], [false, null]);
  s.c.closeAllSheets(); s.render();
  /* saved before units could be picked: decal.psi, sizes with no unit */
  const old = '**Decal conditions:** 500 psi, 3 min; anode decal 70.7 × 70.7 mm';
  byNo(1048).lines[0].made = { names: m().names, build: { decal: { psi: '500', min: '3', aL: '70.7', aW: '70.7' } }, notes: old + '\n\nCut in the old frame.', noteFrom: { decal: old }, at: 1, by: 'erin@celadyne.com' };
  s.c.D.version++; s.render();
  openOrder(1048);
  s.click('Change the update', { within: 'Technical update' });
  s.eq('a line saved before units: its pressure shown in psi(g) and its sizes in mm, the note’s line rewritten so, what was typed kept',
    [DEC8()[0].fields[0].v, UN8(DEC8()[0]), U8().notes.split('\n'), U8().nt.said],
    ['500', ['Decal pressure units psi(g)', 'Anode decal units mm', 'Cathode decal units cm'], ['**Decal conditions:** 500 psi(g), 3 min; anode decal 70.7 × 70.7 mm', '', 'Cut in the old frame.'],
      'Rewrote the Decal conditions line from the inputs. Kept the line typed by hand.']);
  s.click('Save update');
  s.eq('…saved with its units, the psi gone', m().build.decal, { pres: '500', min: '3', aL: '70.7', aW: '70.7', presU: 'psi(g)', aU: 'mm' });
  s.c.closeAllSheets(); s.render();
  s.clean('decal presses');
});

/* ================================================================ 20. the period it opens on (December 22) */
big('corey@celadyne.com');
const dayIs = (iso) => { s.c.D.today = DATA.D(iso); s.c.D.todayIso = iso; s.c.D.version++; s.render(); };
const under = (c) => c.labels.map((l) => l.label).join(' ');
s.step('January 4: it opens on the last 12 months, so the orders still open stay in its totals and lists', () => {
  dayIs('2027-01-04');
  const toShip = () => { nav('Overview'); return tiles().find((t) => t[0] === 'To ship').slice(1); };
  const listed = () => { nav('Ordered and shipped'); s.click('~Open', { within: 'Show' }); const n = rowsShown().length; s.click('~All', { within: 'Show' }); nav('Ship Out Samples'); return [n, sp().rows.length]; };
  s.eq('the period', sh().period.opts.filter((o) => o.v === sh().period.v).map((o) => o.label), ['Last 12 months, Jan 5, 2026 to Jan 4']);
  s.eq('what is left to ship', toShip(), ['$1,326,000', '13 open orders']);
  const open = Object.keys(doc().orders).map((k) => s.ns.ORD.facts(doc().orders[k], s.c.D.portfolio, s.c.D.today)).filter((f) => f.open);
  s.eq('every open order in the table, and each of its lines in Ship Out Samples', listed(), [open.length, open.reduce((n, f) => n + f.lines.length, 0)]);
  s.clean('January');
  nav('Overview');
  s.type('Period', 'year');
  s.eq('This year has none of them', [toShip(), listed(), sp().noRowsText], [['$0', '0 open orders'], [0, 0], 'No orders received in this period.']);
  sh().period.on({ target: { value: '' } }); s.render();
  s.eq('no period: the one it opens on', sh().period.v, 'last12');
  nav('Overview');
});
s.step('the months under a chart: never into each other, a new year named, a part of a month by its days', () => {
  const m = () => sh().ov.months;
  s.eq('January 4', under(m()), 'Jan 2026 Mar May Jul Sep Nov Jan 2027');
  dayIs('2026-12-22');
  s.eq('December 22: the new year on the first month named in it', under(m()), 'Dec 2025 Feb 2026 Apr Jun Aug Oct Dec');
  s.ok(/^Orders received each month, stacked by type: Dec 23 to 31, 2025 0, January 2026 4, /.test(m().aria), 'its first column is nine days of December, and says so: ' + m().aria.slice(0, 110));
  s.fire(s.find('Dec 23 to 31, 2025: 0 orders', { handler: 'onMouseEnter' }), 'onMouseEnter');
  s.eq('hovered too', m().tip.title, 'Dec 23 to 31, 2025 · 0 orders');
  s.fire(s.find('December 2026: 0 orders', { handler: 'onMouseEnter' }), 'onMouseEnter');
  s.eq('a whole month, or this one so far, by its name', m().tip.title, 'December 2026 · 0 orders');
  s.fire(s.find((e) => e.on.onMouseLeave && e.attrs.class === 'oa-chart'), 'onMouseLeave');
  s.type('Period', 'year');
  s.eq('this year: every month', under(m()), 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec');
  s.type('Period', 'last12');
  dayIs('2026-11-30');
  s.eq('November 30: twelve months from December, not two years side by side', [m().hits.length, under(m())], [12, 'Dec 2025 Feb 2026 Apr Jun Aug Oct']);
  dayIs('2026-12-30');
  s.ok(/: Dec 31, 2025 0, /.test(m().aria), 'one day of a month: ' + m().aria.slice(0, 80));
  dayIs('2026-12-22');
  nav('Membrane 20');
  const c = () => sh().ty.pairs[0].chart;
  s.eq('a type’s page: the same', [sh().ty.pairs.map((p) => under(p.chart)), c().hits[0].aria], [['Dec 2025 Feb 2026 Apr Jun Aug Oct Dec', 'Dec 2025 Feb 2026 Apr Jun Aug Oct Dec'], 'Dec 23 to 31, 2025: 0 samples ordered, 0 shipped']);
  c().hits[0].enter(); s.render();
  s.eq('hovered', c().tip.title, 'Dec 23 to 31, 2025');
  s.clean('months, the turn of the year');
});

done();

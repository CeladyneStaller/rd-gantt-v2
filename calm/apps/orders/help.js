/* apps/orders: the words of the Orders app's own buttons (its pages, tables, Ship Out Samples, columns, CSV export and
   import, Settings), its pages, guides, capabilities and its practice copy's exercises (CONTRACT.md §10; help's patch 2).
   An order's sheets are mods/ord's, with `orders:` lines where the Orders app says it differently. */
HELP.words({
  /* around the page */
  'orders.home': { label: 'Back to all apps', does: 'Open the Celadyne Hub, where every app and your sign-in live. Opens in a new tab.' },
  'orders.nav.mine': { label: 'My Projects', does: 'Everything you own or work on, across every division of both apps, in one tree.' },
  'orders.nav.plan': { label: 'Planning', does: 'The portfolio: initiatives, objectives, milestones and the Gantt. Only the CTO and CEO change it.' },
  'orders.nav.exec': { label: 'Execution', does: 'R&D objectives, run day to day: key results, stage-gates, kanban, RAID log and experiments.' },
  'orders.nav.sales': { label: 'Sales', does: 'Business objectives, run the same way as R&D ones, with the orders they take.' },
  'orders.nav.here': { label: 'Orders', does: 'You’re here: every customer order, by product type, ordered and shipped, and what needs attention.' },
  'orders.nav.spec': { label: 'Product spec', does: 'Products and models, their specifications and the KPIs that roll up to them.' },
  'orders.nav.overview': { label: 'Overview', does: 'Orders at a glance: ordered and shipped, on time, lead time, by product type and by month, and what needs attention.',
    page: 'overview', group: 'The pages' },
  'orders.nav.table': { label: 'Ordered and shipped', does: 'Every order of every objective in one table: where each one is and what it waits on, with its shipments.', page: 'overview', group: 'The pages' },
  'orders.nav.ship': { label: 'Ship Out Samples', does: 'A row per order line, with every column Export CSV writes, arranged your way. Cells you may change, change in place.', page: 'overview', group: 'The pages' },
  'orders.nav.type': { label: 'A product type', does: 'This type’s page: its orders, models, customers and lead times. The number is how many orders it has.', page: 'overview', group: 'The pages' },
  'orders.nav.settings': { label: 'Settings', does: 'Light or dark theme, the broker token, and order processes and numbering.', page: 'overview', group: 'Around the page' },
  'orders.settings': { label: 'Settings', does: 'Light or dark theme, the broker token, and order processes and numbering.' },
  'orders.add': { label: 'Add order', does: 'Add a customer’s order: who takes it and who delivers it, the customer and their PO, what they ordered, its dates and requirements.', who: 'edit',
    find: 'new order, enter an order, PO', page: 'overview', group: 'Around the page' },
  'orders.online': { label: 'Try again', does: 'Try the broker again now. This page keeps trying on its own too.' },
  'orders.tryNow': { label: 'Try now', does: 'Check the broker now instead of at the next check. Changes made while offline save as soon as it answers.', off: 'The page is checking the broker right now.' },
  'orders.emptyAct': { label: 'Open settings', does: 'Do what the message says, such as adding the broker token in Settings.' },

  /* Overview */
  'orders.ovType': { label: 'A product type', does: 'Open this type’s page: its orders, models, customers and lead times.', page: 'overview', group: 'By product type' },
  'orders.ovOpen': { act: 'Click to open', label: 'An order', does: 'Open the order: its lines, requirements, steps and their dates, and what it’s waiting on.', page: 'overview', group: 'Needs attention' },
  'orders.ovSeeAll': { label: 'More orders in the table', does: 'Open Ordered and shipped, filtered to the open orders that are late or at risk.', page: 'overview', group: 'Needs attention' },

  /* a product type's page */
  'orders.typeAdd': { label: 'Add an order of this type', does: 'Add an order with this product type already on its first line.', who: 'edit', page: 'membrane', group: 'The page' },

  /* Ordered and shipped */
  'orders.exportCsv': { label: 'Export CSV', does: 'Download every order line as a CSV, or copy it, with the columns Ship Out Samples shows.', page: 'table', group: 'The table' },
  'orders.importCsv': { label: 'Import CSV', does: 'Bring orders in from a CSV: pick the file, check what each column fills, then import. A template shows the columns.', who: 'lead',
    page: 'table', group: 'The table' },
  'orders.pickMode': { label: 'Select', does: 'Tick orders to delete them together. Done stops selecting.', who: 'admin', page: 'table', group: 'The table' },
  'orders.tbShow': { label: 'Open, Shipped, Cancelled or All', does: 'Show the orders still open, those shipped in full, the cancelled ones, or all of them. Each says how many.', page: 'table', group: 'Filters' },
  'orders.clearFilters': { label: 'Clear filters', does: 'Clear the search, the customer, the type and Show, so the table lists every order again.', page: ['table', 'ship'], group: 'Filters' },
  'orders.tbType': { label: 'A type', does: 'Show only this product type’s orders. Click again for every type.', page: 'table', group: 'Filters' },
  'orders.tbFoldAll': { label: 'Collapse or expand all', does: 'Fold every group to its header, or open them all.', page: 'table', group: 'Arranging' },
  'orders.tbSortDir': { label: 'Sort direction', does: 'Sort this level up or down.', page: 'table', group: 'Arranging' },
  'orders.tbGroup': { label: 'A group', does: 'Fold or open this group’s orders.', page: 'table', group: 'Arranging' },
  'orders.tbMore': { label: 'Show all', does: 'List every order the filters find, not just the newest 25.', page: 'table', group: 'The table' },
  'orders.pickClear': { label: 'Clear', does: 'Untick every order selected.', who: 'admin' },
  'orders.pickDel': { label: 'Delete orders', does: 'Delete the orders ticked, after you confirm. Their gates and tiles go with them.', who: 'admin' },
  'orders.rowToggle': { label: 'Shipments', does: 'Show or hide this order’s shipments: what went, when, how and its tracking number.', page: 'table', group: 'An order' },
  'orders.rowOpen': { act: 'Click to open', label: 'An order', does: 'Open the order: its lines, requirements, steps and their dates, files and history.', page: 'table', group: 'An order' },
  'orders.rowMenu': { label: 'Actions', does: 'What you can do on this order now: its next step, such as Record shipment, and opening it in Sales or Execution.',
    page: 'table', group: 'An order' },
  'orders.rowOpenOrder': { label: 'Open the order', does: 'Open the order these shipments belong to.' },
  'orders.act.open': { label: 'Open the order', does: 'Open the order: its lines, requirements, steps, files and history.' },
  'orders.act.answer': { label: 'Answer the agreement', does: 'Answer the order’s technical agreement: agree, agree with deviations, or push back, with the ship date.', who: 'Its delivering objective’s owners and leads, the CTO and the CEO' },
  'orders.act.approve': { label: 'Approve the agreement', does: 'Approve technical’s answer, deviations and all, or send it back.', who: 'Its approvers' },
  'orders.act.mark': { label: 'Mark done', does: 'Record that the order’s current step is done, with the date.', who: 'The side whose step it is' },
  'orders.act.ship': { label: 'Record shipment', does: 'Record what shipped and when, with the carrier, tracking number and serial numbers. Part shipments count toward the rest.',
    who: 'Its delivering objective’s owners and leads, the CTO and the CEO', find: 'ship, shipment, tracking', page: 'table', group: 'An order' },
  'orders.act.deliver': { label: 'Record delivery', does: 'Record that the customer received it, and who accepted it.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.invoice': { label: 'Record invoice', does: 'Record the invoice: its number, amount and due date.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.pay': { label: 'Record payment', does: 'Record a payment against the invoice.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.confirm': { label: 'Confirm the deviation', does: 'Open the order to confirm technical’s deviations with the customer.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.stop': { label: 'Confirm work stopped', does: 'Record that work on this cancelled order has stopped.', who: 'Its delivering objective’s owners and leads, the CTO and the CEO' },
  'orders.act.update': { label: 'Technical update', does: 'Record building, testing and packing: what was made, how, and when it was finished.', who: 'Its delivering objective’s owners and leads, the CTO and the CEO' },
  'orders.act.change': { label: 'Change order', does: 'Change the order: its lines, dates and requirements. Technical is asked again if what it agreed to changes.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.fix': { label: 'Correct order', does: 'Correct a completed order’s record, with a reason that stays in its history.', who: 'admin' },
  'orders.act.again': { label: 'Order again', does: 'Start a new order with this one’s customer and lines.', who: 'edit' },
  'orders.act.cancel': { label: 'Cancel order', does: 'Cancel the order, with the reason. It’s listed, never counted; technical confirms work stopped.', who: 'Its taking objective’s owners and leads, the CTO and the CEO' },
  'orders.act.delete': { label: 'Delete order', does: 'Delete the order, after you confirm. Its gates and tiles go with it.', who: 'admin' },
  'orders.act.openSales': { label: 'Open in Sales', does: 'Open the objective that takes this order, in Sales.' },
  'orders.act.openExec': { label: 'Open in Execution', does: 'Open the objective that delivers this order, in Execution.' },

  /* Ship Out Samples */
  'orders.spFix': { label: 'Correct completed orders', does: 'Change cells of orders already closed, with a reason that stays in each one’s history.', who: 'admin', page: 'ship', group: 'The grid' },
  'orders.spCols': { label: 'Columns', does: 'Pick the columns and their order. Saved in this browser.', page: 'ship', group: 'The grid' },
  'orders.spShow': { label: 'Open, Shipped, Cancelled or All', does: 'Show the lines of open orders, of those shipped in full, the cancelled ones, or all.', page: 'ship', group: 'Filters' },
  'orders.spFixWhy': { label: 'Change why', does: 'Change the reason the corrections are recorded with.', who: 'admin' },
  'orders.spFixDone': { label: 'Done correcting', does: 'Stop correcting: closed orders’ cells are read-only again.', who: 'admin' },
  'orders.spFoldAll': { label: 'Collapse or expand all', does: 'Fold every group to its header, or open them all.', page: 'ship', group: 'Arranging' },
  'orders.spSortDir': { label: 'Sort direction', does: 'Sort this level up or down.', page: 'ship', group: 'Arranging' },
  'orders.spGroup': { label: 'A group', does: 'Fold or open this group’s lines.', page: 'ship', group: 'Arranging' },
  'orders.spMore': { label: 'Show all', does: 'List every line the filters find.', page: 'ship', group: 'The grid' },
  'orders.spOpen': { act: 'Click to open its order', label: 'Open', does: 'Open the order this line belongs to.', page: 'ship', group: 'A line' },
  'orders.spCellAll': { label: 'Show all', does: 'Show this long cell in full.', page: 'ship', group: 'A line' },
  'orders.spCellLess': { label: 'Show less', does: 'Fold the cell back to two lines.' },
  'orders.spCellEdit': { label: 'A cell you can change', does: 'Change it in place: pick or type the new value, then Enter. It saves to the order at once, as its sheet would.', who: 'edit',
    find: 'edit a cell, change a line, fix a value', page: 'ship', group: 'A line' },
  'orders.colSort': { label: 'A column', does: 'Sort by this column. Click again to sort the other way.', page: 'ship', group: 'Arranging' },
  'orders.fixSave': { label: 'Start correcting', does: 'Start correcting closed orders, with the reason given. Their cells can then change in place.', who: 'admin' },

  /* the columns */
  'orders.colHide': { label: 'Hide column', does: 'Take this column out of the grid.', off: 'One column always stays.' },
  'orders.colsAll': { label: 'Show every column', does: 'Show every column there is.', off: 'Every column shows already.' },
  'orders.colsReset': { label: 'Default columns', does: 'Go back to the usual columns, in their usual order.', off: 'These are the default columns.' },

  /* Export and import */
  'orders.expDownload': { label: 'Download CSV', does: 'Save the CSV as a file, ready for Excel.' },
  'orders.expCopy': { label: 'Copy as CSV', does: 'Copy the CSV to the clipboard, to paste into a sheet.' },
  'orders.impTemplate': { label: 'Download a template', does: 'A CSV with the columns import reads, to fill in.' },
  'orders.impTech': { label: 'Technical update columns', does: 'Show every technical update column to pick from, or only those the file has.', who: 'admin' },
  'orders.impGo': { label: 'Import', does: 'Add the orders the file holds, as shown above.', who: 'admin', off: 'Nothing to import yet: pick a file, or fix what’s missing above.' },

  /* Settings */
  'orders.set.theme': { label: 'Theme', does: 'Light, dark, or the system’s. Saved in this browser and shared across the R&D suite.' },
  'orders.set.saveToken': { label: 'Save token', does: 'Keep the broker token in this browser only, so Orders can load and save. It never goes in a file or a link.' },
  'orders.set.reload': { label: 'Load from the broker', does: 'Load every order again from the broker, now.' },
  'orders.set.reset': { label: 'Restore the sample data', does: 'Sample only: put the sample orders back as they were. Every change made here is discarded.' },
  'orders.dlgOk': { label: 'Confirm', does: 'Go ahead with what the message above describes.' }
});

/* ------------------------------------------------------------------ This page. A product type's pages share one layout
   (Membrane's lists its buttons), and so does the page of orders with no type. */
HELP.page('overview', {
  title: 'Overview',
  intro: 'Orders of the last 12 months, or of another period you pick: the tiles count what was ordered and shipped, what’s on time and the median lead time. Below: value by product type, orders received each month, lead time from PO to shipped, the top customers, and the open orders that need attention.',
  guides: ['orders-late', 'orders-add'],
  groups: ['Needs attention', 'By product type', 'The pages', 'Around the page']
});
HELP.page('table', {
  title: 'Ordered and shipped',
  intro: 'Every order of every objective. A row says where the order is and what it waits on; its arrow shows its shipments. Filter by customer, type or what’s open, group and sort your way, and act on an order from its row. Totals count whatever the filters show.',
  guides: ['ship', 'orders-add'],
  groups: ['The table', 'Filters', 'Arranging', 'An order']
});
HELP.page('ship', {
  title: 'Ship Out Samples',
  intro: 'A row per order line, with every column Export CSV writes. Pick your columns, group and sort them; it’s kept in this browser. A cell you may change, you change right there, and it saves to its order as the order’s own sheet would.',
  guides: ['orders-cell'],
  groups: ['The grid', 'Filters', 'Arranging', 'A line']
});
HELP.page('membrane', { title: 'Membrane', intro: 'Membrane orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add a membrane order from the button at the top.', guides: ['orders-addtype'], groups: ['The page'] });
HELP.page('ccm', { title: 'CCM', same: 'membrane', intro: 'CCM orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add a CCM order from the button at the top.', guides: ['orders-addtype'] });
HELP.page('uccm', { title: 'Unitized CCM', same: 'membrane', intro: 'Unitized CCM orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add an unitized CCM order from the button at the top.', guides: ['orders-addtype'] });
HELP.page('mea', { title: 'MEA', same: 'membrane', intro: 'MEA orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add an MEA order from the button at the top.', guides: ['orders-addtype'] });
HELP.page('stack', { title: 'Stack', same: 'membrane', intro: 'Stack orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add a stack order from the button at the top.', guides: ['orders-addtype'] });
HELP.page('system', { title: 'System', same: 'membrane', intro: 'System orders for the period picked: their tiles, ordered and shipped by model, the customers, lead time order by order, and the open ones. Add a system order from the button at the top.', guides: ['orders-addtype'] });
HELP.page('none', { title: 'No type yet', same: 'membrane',
  intro: 'Orders with a line whose product has no type yet. Give the product its type in Planning (Edit product), and its orders move to that type’s page.', guides: ['orders-add'] });

/* ------------------------------------------------------------------ guides (Record a shipment is mods/ord's: it runs in
   Execution's Orders tab too) */
HELP.guide('orders-late', {
  title: 'Find what’s late or due soon', apps: ['orders'], mins: 1,
  steps: [
    { say: 'Open the Overview.', key: 'orders.nav.overview', done: 'tab:overview' },
    { say: 'Needs attention lists the open orders that are late or due within 2 working days. Open one to see its steps, their dates and what it’s waiting on.', key: 'orders.ovOpen', done: 'open:ord.order' }
  ]
});
HELP.guide('orders-add', {
  title: 'Add an order', apps: ['orders'], mins: 2,
  steps: [
    { say: 'Click Add order.', key: 'orders.add', done: 'open:ord.add' },
    { say: 'Pick the objective that takes it and the one that delivers it, name the customer and their PO, add what they ordered with its dates, then save. The delivering side answers it next.', key: 'ord.addSave', done: 'saved:ord.add' }
  ]
});
HELP.guide('orders-addtype', {
  title: 'Add an order of this type', apps: ['orders'], mins: 2,
  steps: [
    { say: 'On the type’s page, click Add a … order at the top.', key: 'orders.typeAdd', done: 'open:ord.add' },
    { say: 'Its first line has this type. Pick who takes and delivers it, name the customer and their PO, then save.', key: 'ord.addSave', done: 'saved:ord.add' }
  ]
});
HELP.guide('orders-cell', {
  title: 'Change a line in place', apps: ['orders'], mins: 1,
  steps: [
    { say: 'Open Ship Out Samples.', key: 'orders.nav.ship', done: 'tab:ship' },
    { say: 'Click a cell you may change, set the new value and press Enter. It saves to the order at once; Escape leaves it as it was.', key: 'orders.spCellEdit', done: 'saved' }
  ]
});

/* ------------------------------------------------------------------ what Orders can do, by area */
HELP.caps('Orders', [
  { text: 'See every order of every objective in one table, where each one is and what it waits on', where: 'Ordered and shipped', who: 'all', since: '2026-11-15', key: 'orders.nav.table' },
  { text: 'Add an order with who takes it and who delivers it', where: 'Add order', who: 'edit', since: '2026-11-15', key: 'orders.add' },
  { text: 'Act on an order from its row: record a shipment, a delivery, an invoice or a payment', where: 'A row’s actions', who: 'edit', since: '2026-11-15', key: 'orders.rowMenu' },
  { text: 'See who changed an order, and when', where: 'An order › under its name', who: 'owner', since: '2026-12-22', key: 'ord.open' },
  { text: 'Delete orders together, or correct completed ones with a reason', where: 'Select · Correct completed orders', who: 'admin', since: '2026-11-18', key: 'orders.pickMode' }
]);
HELP.caps('The numbers', [
  { text: 'See ordered and shipped, on time and lead time for any period', where: 'Overview', who: 'all', since: '2026-11-15', key: 'orders.nav.overview' },
  { text: 'See what’s late or due within 2 working days', where: 'Overview › Needs attention', who: 'all', since: '2026-11-15', key: 'orders.ovOpen' },
  { text: 'See each product type’s orders, models, customers and lead times', where: 'A product type’s page', who: 'all', since: '2026-11-15', key: 'orders.nav.type' }
]);
HELP.caps('Ship Out Samples', [
  { text: 'List every order line with the columns you pick, grouped and sorted your way', where: 'Ship Out Samples › Columns', who: 'all', since: '2026-11-19', key: 'orders.spCols' },
  { text: 'Change a line’s cells in place, as the order’s sheets would', where: 'Ship Out Samples › a cell', who: 'edit', since: '2026-11-19', key: 'orders.spCellEdit' },
  { text: 'Export every order line as a CSV, or import orders from one', where: 'Export CSV · Import CSV', who: 'all', since: '2026-11-18', key: 'orders.exportCsv' }
]);
HELP.caps('Finding', [
  { text: 'See what any button does, with step-by-step guides and what’s new', where: 'Help', who: 'all', since: '2026-12-08', key: 'help.open' }
]);

/* ------------------------------------------------------------------ the practice copy's exercises */
HELP.exercise('o-late', { text: 'Open an order that needs attention, and see what it’s waiting on.', key: 'orders.ovOpen', done: 'open:ord.order', apps: ['orders'] });
HELP.exercise('o-cust', { text: 'In Ordered and shipped, show only Ridgeline Power’s orders.', key: '@oa-filters', done: 'seen:orders.clearFilters', apps: ['orders'] });
HELP.exercise('o-group', { text: 'Group Ship Out Samples by customer.', key: '@sp-arr', done: 'seen:orders.spGroup@customer', apps: ['orders'] });
/* acting on orders: the CTO and CEO on any order; a lead adds them (practice as Corey or Sam to try these) */
HELP.exercise('o-add', { text: 'Add an order, with the objective that takes it and the one that delivers it.', key: 'orders.add', done: 'saved:ord.add', apps: ['orders'], who: 'lead' });
HELP.exercise('o-ship', { text: 'Record a shipment from a row: the 20 m² still owed to Tamarack Energy on PO-1041.', key: 'orders.rowMenu@ord-1041',
  done: 'saved:ord.ship@ord-1041', apps: ['orders'], who: 'admin' });

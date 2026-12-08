/* Customer orders on the sample boards (November 9, Patch 1 of "Sales & Execution: linking orders"):
   Sales takes and closes orders, Execution answers, builds and ships them, My Projects asks each person for
   their steps, Planning switches objectives on and names each product's order process. Driven by clicks on
   what a person sees (test/dc.js); the engine itself is test/orders.js.

     node test/sc_ord.js out/Sales-A.dc.html      (also Main, Mine-A, Plan-A)
*/
const { Sim, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/Sales-A.dc.html';
let s = new Sim(FILE);
const APP = s.c.APP;
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const fresh = (viewer) => { s = new Sim(FILE); if (viewer) { s.c.setViewer(viewer); s.c.setState({ toasts: [] }); s.render(); } return s; };
const doc = () => s.c.D.orders;
const byNo = (no) => Object.values(doc().orders).find((o) => o.no === no);
const sheetKind = () => (s.c.sheet() ? s.c.sheet().kind : '');
const kinds = () => (s.c.state.sheets || []).map((x) => x.kind);
const toasts = () => (s.c.state.toasts || []).map((t) => t.text);
const hasToast = (t) => toasts().some((x) => x.indexOf(t) >= 0);
const ED = { within: 'Editor' };
const tab = () => s.click('Orders', { within: 'Objective sections' });
const rows = () => (s.vals.ord.tab ? s.vals.ord.tab.rows : []);
const rowOf = (no) => rows().find((r) => r.title.indexOf('PO-' + no + ' ') === 0);
const openRow = (no, customer) => s.click('Open PO-' + no + ', ' + customer);
const answerDlg = (value, ok) => { s.type(s.c.state.dlg.label, value); s.click(ok || s.c.state.dlg.ok, { within: s.c.state.dlg.title }); };
const ZONE = (name) => ({ within: name });

/* ====================================================================== shared: the kit and the sample */
s.step('the Orders document: loaded with the sample, repairs leave it as it is', () => {
  const o = doc();
  s.ok(!!o && !!o.orders && !!o.processes, 'C.D.orders is there on every board');
  s.eq('five sample orders, PO-1036 to PO-1043', Object.values(o.orders).map((x) => x.no).sort(), [1036, 1038, 1041, 1042, 1043]);
  const before = JSON.stringify(o);
  s.ns.REPAIR.orders(o);
  s.eq('REPAIR.orders changes nothing in the sample', JSON.stringify(o), before);
  s.eq('REPAIR.blank("orders") starts with the three processes at PO-1001', [Object.keys(s.ns.REPAIR.blank('orders').processes).sort(), s.ns.ORD.nextNo(s.ns.REPAIR.blank('orders'))], [['built-to-order', 'from-stock', 'system'], 1001]);
  s.eq('the sample’s System process is the one kit/orders.js seeds (Patch 3)', JSON.stringify(Object.assign({}, o.processes.system, { changedAt: null })), JSON.stringify(s.ns.ORD.defaultProcesses().system));
  s.clean('initial');
});

/* ====================================================================== SALES */
if (APP === 'sales') {
  s.step('Sales: the Orders tab only on an objective that takes orders', () => {
    fresh();
    s.eq('Close three utility pilot agreements takes orders', s.c.ctx.objId, 'OBJ-BD-2026Q4-01');
    s.eq('Orders sits between Kanban and the RAID log', s.vals.sh.tabs.map((t) => t.label), ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'Orders', 'RAID log']);
    tab();
    s.eq('the tab', [s.c.ctx.tab, !!s.vals.ord.tab], ['orders', true]);
    s.click('~Build the Q1 hydrogen-hub pipeline');
    s.eq('an objective without the box: no Orders tab, the Overview instead', [s.vals.sh.tabs.some((t) => t.id === 'orders'), s.c.ctx.tab, s.vals.ord.tab], [false, 'overview', null]);
    s.clean('no orders');
  });

  s.step('Sales: what each order is at, value, step and next', () => {
    fresh(); tab();
    s.eq('open orders, the ones at risk first', rows().map((r) => r.title), ['PO-1042 · Sawtooth H2 Hub', 'PO-1043 · Ridgeline Power', 'PO-1041 · Tamarack Energy', 'PO-1038 · Ridgeline Power']);
    s.eq('the head counts open orders', s.vals.ord.tab.count, '4');
    const r42 = rowOf(1042), r43 = rowOf(1043), r41 = rowOf(1041), r38 = rowOf(1038);
    s.eq('PO-1042: the agreement waits for the CTO\'s approval, due today', [r42.value, r42.step, r42.stWord, r42.next, r42.nextSub], ['$93,000', 'Agreement, approval', 'At risk', 'Approval, Oct 13', 'Corey Staller']);
    s.eq('PO-1043: waiting on technical, agree by tomorrow', [r43.value, r43.step, r43.stepSub, r43.stWord, r43.next], ['$186,000', 'Waiting on technical', 'Agree by Oct 14', 'At risk', 'Technical, Oct 14']);
    s.eq('PO-1041: half shipped, the rest by Friday', [r41.sub, r41.step, r41.stepSub, r41.stWord], ['HP membrane, 40 m²', 'Shipped 20 of 40 m²', 'The rest by Oct 16', 'On track']);
    s.eq('PO-1038: being built and tested', [r38.step, r38.stepSub, r38.next], ['Built and tested', 'Due Oct 23', 'Technical, Oct 23']);
    s.click('~Waiting on us', ZONE('Which orders'));
    s.eq('nothing waits on Sales yet', [rows().length, s.vals.ord.tab.emptyText], [0, 'Nothing is waiting on Sales.']);
    s.click('~All', ZONE('Which orders'));
    s.eq('All adds the paid one', rows().map((r) => r.title).slice(-1), ['PO-1036 · Ridgeline Power']);
    s.eq('closed: Paid and Done', [rowOf(1036).step, rowOf(1036).next, rowOf(1036).stWord], ['Paid Oct 9', 'Done', 'Done']);
    s.clean('the tab');
  });

  s.step('Sales adds an order: lines, terms, the firmness, typed requirements, who delivers it, dated steps', () => {
    fresh(); tab();
    s.click('Add order');
    s.eq('the Add order sheet', [sheetKind(), s.vals.ord.add.title, s.vals.ord.add.sub], ['ord.add', 'Add order', 'Close three utility pilot agreements · will be PO-1044']);
    s.click('Add order', { within: 'Editor' });
    s.eq('a customer is needed', s.c.sheet().err, 'Add the customer.');
    s.type('Customer', 'Bluefin Hydrogen', ED);
    s.type('~Customer’s PO number', 'BH-2207', ED);
    s.type('PO file a name', 'BH-2207.pdf', ED);
    s.type('Link', 'https://example.com/BH-2207.pdf', { within: 'Order' });
    s.click('Attach a file link');
    s.eq('the PO file is listed', s.vals.ord.add.files.map((f) => f.name), ['BH-2207.pdf']);
    s.type('Line 1 product', 'PRD-EL-1', ED);
    s.eq('the product picks its process and suggests who delivers it', [s.c.draft().processId, s.vals.ord.add.deliv], ['built-to-order', 'OBJ-EL-2026Q4-01']);
    s.type('Line 1 model', 'MDL-EL-1-1', ED);
    s.type('Line 1 quantity', '2', ED);
    s.type('Line 1 unit price', '93,000', ED);
    s.eq('line total and order total', [s.vals.ord.add.lines[0].total, s.vals.ord.add.total], ['$186,000', '$186,000']);
    s.click('Add order', { within: 'Editor' });
    s.eq('a need date needs the date', s.c.sheet().err, 'A need date needs the desired ship date.');
    s.click('Want', ZONE('How firm is the date'));
    s.ok(/^Want: technical can agree a later date/.test(s.vals.ord.add.firmWords), 'Want explains itself');
    s.click('Need', ZONE('How firm is the date'));
    s.type('~Desired ship date', '2026-12-18', ED);
    s.eq('dated steps from the process', s.vals.ord.add.steps.map((x) => x.date), ['Tue Oct 13', 'Thu Oct 15', 'Fri Dec 11', 'Fri Dec 18', 'Wed Dec 23', 'Wed Dec 23', 'Fri Jan 22, 2027']);
    s.eq('who is asked, and by when', s.vals.ord.add.ask, 'Toru is asked to agree by Thursday.');
    /* typed requirements */
    s.click('Add requirement');
    s.eq('five kinds', s.vals.ord.add.reqKinds.map((k) => k.label), ['KPI', 'Dimension', 'Sample count', 'Pass or fail', 'Document']);
    s.click('~KPI A measured value');
    s.type('Name', 'Stack power at rated current', { within: 'Requirement 1: KPI' });
    s.click('Statistical', { within: 'Requirement 1: Stack power at rated current' });
    s.type('Target', '25', { within: 'Requirement 1: Stack power at rated current' });
    s.type('Unit', 'kW', { within: 'Requirement 1: Stack power at rated current' });
    s.type('Statistic', 'min', { within: 'Requirement 1: Stack power at rated current' });
    s.click('Add requirement');
    s.click('~Sample count How many');
    s.type('Name', 'Factory test runs', { within: 'Requirement 2: Sample count' });
    s.type('Count', '3', { within: 'Requirement 2: Factory test runs' });
    s.check('Supplied to the customer too', true, { within: 'Requirement 2: Factory test runs' });
    s.click('Add requirement');
    s.click('~Dimension A size');
    s.type('Name', 'Stack height', { within: 'Requirement 3: Dimension' });
    s.type('Nominal', '820', { within: 'Requirement 3: Stack height' });
    s.type('Tolerance, ±', '3', { within: 'Requirement 3: Stack height' });
    s.type('Unit', 'mm', { within: 'Requirement 3: Stack height' });
    s.expect('Becomes one KPI on Built and tested: the average reading within 817 to 823 mm.');
    s.eq('Dimensions: a single size, picked by default', s.vals.ord.add.reqs[2].shapeSegs.map((x) => [x.label, x.on]), [['Single dimension', 'true'], ['Length / width', 'false'], ['Length / width / thickness', 'false']]);
    s.click('Edit Stack power at rated current');
    s.type('Checked on', s.c.draft().requirements[1].id, { within: 'Requirement 1: Stack power at rated current' });
    s.eq('the table of requirements', s.vals.ord.add.reqs.map((q) => [q.kind, q.name, q.target, q.on, q.spec]), [
      ['KPI', 'Stack power at rated current', '≥ 25 kW, min', 'Factory test runs, 6', '25 kW'],
      ['Sample count', 'Factory test runs', '3 per stack', '3 per stack, 6 in all, shipped', '—'],
      ['Dimension', 'Stack height', '820 ± 3 mm', 'Every stack, 2', 'No value']]);
    s.eq('the Product spec check', s.vals.ord.add.specWords, 'Product spec: 1 of the 2 measured requirements is within the Tera 25-30-R5’s spec. 1 has no spec value to check against.');
    s.clean('the add sheet, filled in');
    s.click('Add order', { within: 'Editor' });
    s.ok(hasToast('PO-1044 added. Serial numbers CT-1 thru CT-2. Toru is asked to agree by Oct 15.'), 'added, its stacks named (November 19), and says who answers');
    const o = byNo(1044);
    s.eq('stored', [o.customer, o.customerPo, o.lines[0].qty, o.lines[0].unitPrice, o.shipBy, o.firmness, o.terms, o.salesObjectiveId, o.deliveringObjectiveId, o.processId, o.steps.length, o.createdBy], ['Bluefin Hydrogen', 'BH-2207', 2, 93000, D('2026-12-18'), 'need', 30, 'OBJ-BD-2026Q4-01', 'OBJ-EL-2026Q4-01', 'built-to-order', 7, 'corey@celadyne.com']);
    s.eq('requirements stored as typed records', o.requirements.map((q) => [q.type, q.name]), [['kpi', 'Stack power at rated current'], ['samples', 'Factory test runs'], ['dim', 'Stack height']]);
    s.eq('the sample count and the dimension', [o.requirements[1].count, o.requirements[1].shipped, o.requirements[2].nominal, o.requirements[2].tol, o.requirements[0].sampleId === o.requirements[1].id], [3, true, 820, 3, true]);
    s.eq('the steps carry the CTO as approver, copied from the process', o.steps[1].approver, { kind: 'cto' });
    s.eq('the counter moved', doc().seq, 1044);
    s.eq('history', o.history.map((h) => h.what), ['Added the order']);
    s.ok(!!rowOf(1044), 'the new order is in the tab');
    s.clean('after adding');
  });

  s.step('Sales: a want or tentative date may be blank; nothing skips without a reason', () => {
    fresh(); tab();
    s.click('Add order');
    s.type('Customer', 'Juniper Grid', ED);
    s.type('Line 1 product', 'PRD-FC-1', ED);
    s.type('Line 1 quantity', '25', ED);
    s.type('Line 1 unit', 'm²', ED);
    s.type('Line 1 unit price', '310', ED);
    s.click('Tentative', ZONE('How firm is the date'));
    s.eq('From stock, delivered by the membrane objective', [s.c.draft().processId, s.vals.ord.add.deliv], ['from-stock', 'OBJ-FC-2026Q4-01']);
    s.eq('no requirements: agreement is skipped', s.vals.ord.add.ask, 'Technical agreement is skipped: catalog items with no added requirements.');
    s.click('Add order', { within: 'Editor' });
    const o = byNo(1044);
    s.eq('saved without a date', [o.shipBy, o.firmness, ORDv(o).curRow.name], [null, 'tentative', 'Picked and packed']);
  });
  function ORDv(o) { return s.ns.ORD.view(o, { today: s.c.D.today, P: s.c.D.portfolio, users: s.c.D.roster.users }); }

  s.step('Sales: the order sheet; the approver (here the CTO) approves from Sales too', () => {
    fresh(); tab();
    openRow(1042, 'Sawtooth H2 Hub');
    const v = s.vals.ord.order;
    s.eq('head', [v.title, v.sub, v.stWord, v.why], ['PO-1042 · Sawtooth H2 Hub', 'Step 2 of 7: Technical agreement · Built to order', 'At risk', 'Technical agreement is due today.']);
    s.eq('facts', v.facts.map((f) => f.value + ' / ' + f.sub), ['Sawtooth H2 Hub / PO SH-PO-118', '$93,000 / Net 30', 'Dec 11 / Need', 'Oct 9 / Added by Sam']);
    s.eq('both objectives', [v.salesObj, v.delivObj, v.delivOwners], ['Close three utility pilot agreements', 'Qualify the 10-cell short stack for durability testing', 'Toru Hayashi']);
    s.eq('the agreement', [v.agree.text, v.agree.canAnswer, v.agree.canApprove], ['Agreed with deviations by Toru Hayashi on Oct 12, ship Dec 11.', false, true]);
    s.ok(/Waiting for Corey Staller, CTO to approve\.$/.test(v.agree.detail), 'names the approver');
    s.eq('step 2 waits on the CTO', v.steps[1].stand, 'Toru answered Oct 12; waiting on Corey Staller, CTO, due Oct 13');
    s.eq('the requirements with the spec column', v.reqs.map((q) => q.spec), ['25 kW', 'No value', 'No value', 'No value', '—', '—', '—']);
    s.eq('Sales\' actions sit on Sales\' steps only, once the order gets there', v.steps.map((x) => x.acts.map((a) => a.k).join('+')), ['', '', '', '', 'skip', 'skip', 'skip']);
    s.click('Review and approve');
    s.eq('the approve sheet on top', kinds(), ['ord.order', 'ord.approve']);
    s.click('Approve agreement');
    s.ok(hasToast('Approved. Technical agreement passes.'), 'approved');
    const o = byNo(1042);
    s.eq('stored', [o.agreement.approval.state, o.agreement.approval.by], ['approved', 'corey@celadyne.com']);
    /* now the deviation goes to Sales */
    s.eq('the deviation waits for the customer', [s.vals.ord.order.agree.canConfirm, s.vals.ord.order.stWord], [true, 'At risk']);
    s.type('What the customer said optional, a file name', 'Sawtooth-accepts-28-bar.eml');
    s.click('Customer accepted');
    s.eq('accepted, with the file', [o.agreement.customer, o.files.slice(-1)[0].name], ['accepted', 'Sawtooth-accepts-28-bar.eml']);
    s.eq('on track, at Built and tested', [s.vals.ord.order.stWord, s.vals.ord.order.sub], ['On track', 'Step 3 of 7: Built and tested · Built to order']);
    s.ok(o.history.some((h) => h.what === 'Sawtooth H2 Hub accepted the deviation'), 'history');
    s.clean('after the approval');
  });

  s.step('Sales: a declined deviation reopens agreement; a change after agreement reopens it too', () => {
    fresh('sam@celadyne.com'); tab();
    const o = byNo(1042);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].agreement.approval = { state: 'approved', on: Dd.today, by: 'corey@celadyne.com' }; }); s.render();
    openRow(1042, 'Sawtooth H2 Hub');
    s.click('Customer declined');
    s.click('Record and reopen agreement');
    s.eq('reopened: the answer moves to the history', [o.agreement, o.pastAgreements.length, o.pastAgreements[0].customer], [null, 1, 'declined']);
    s.eq('waiting on technical again', s.vals.ord.order.agree.text, 'Waiting for technical’s answer, due Oct 13.');
    s.c.closeAllSheets(); s.render();
    openRow(1038, 'Ridgeline Power');
    s.click('Change order');
    s.eq('the change sheet', [sheetKind(), s.vals.ord.add.title, s.vals.ord.add.procLocked], ['ord.add', 'Change PO-1038', true]);
    s.type('Line 1 quantity', '5', ED);
    s.eq('it says the change reopens agreement', s.vals.ord.add.ask, 'This change reopens Technical agreement: technical answers again. The earlier answer stays in the history.');
    s.click('Save changes', ED);
    const o38 = byNo(1038);
    s.ok(hasToast('PO-1038 changed. Technical agreement reopened.'), 'said so');
    s.eq('stored', [o38.lines[0].qty, o38.agreement, o38.pastAgreements.length, ORDv(o38).curRow.name], [5, null, 1, 'Technical agreement']);
    s.eq('history names the change', o38.history.slice(-1)[0].what, 'Changed: quantity 4 to 5, value $8,800 to $11,000. Technical agreement reopened');
    s.c.closeAllSheets(); s.render();
    openRow(1043, 'Ridgeline Power');
    s.click('Change order');
    s.type('~Customer’s PO number', 'RP-4471-B', ED);
    s.click('Save changes', ED);
    s.eq('a PO number change before agreement just saves', [byNo(1043).customerPo, hasToast('PO-1043 changed.')], ['RP-4471-B', true]);
    s.clean('after the changes');
  });

  s.step('Sales records delivery, the invoice and payments; partial payments leave the balance open', () => {
    fresh('sam@celadyne.com'); tab();
    const o = byNo(1041);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].shipments.push({ id: 'sh2', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 20 }], by: 'erin@celadyne.com' }); }); s.render();
    s.click('~Waiting on us', ZONE('Which orders'));
    s.eq('shipped in full: waiting on Sales to record delivery', [rows().map((r) => r.title), rowOf(1041).next], [['PO-1041 · Tamarack Energy'], 'Record delivery, Oct 18']);
    openRow(1041, 'Tamarack Energy');
    s.click('Record delivery', { within: '~st-deliver' });
    s.type('Received by', 'Ana Ruiz, Tamarack Energy', ED);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.eq('delivered', [o.acceptance.name, o.acceptance.by, kinds()], ['Ana Ruiz, Tamarack Energy', 'sam@celadyne.com', ['ord.order']]);
    s.click('Record invoice', { within: '~st-invoice' });
    s.eq('the amount starts at the order value, due Net 30', [s.vals.ord.mark.amount, s.vals.ord.mark.dueOn], ['12400', '2026-11-12']);
    s.click('Record invoice', { within: 'Editor', nth: 0 });
    s.eq('the invoice needs its number', s.c.sheet().err, 'Add the invoice number.');
    s.type('Invoice', 'INV-2026-121', ED);
    s.click('Record invoice', { within: 'Editor', nth: 0 });
    s.eq('invoiced', [o.invoice.number, o.invoice.amount, o.invoice.dueOn], ['INV-2026-121', 12400, D('2026-11-12')]);
    s.click('Record payment', { within: '~st-pay' });
    s.type('Amount', '10,000', ED);
    s.eq('a smaller amount says what is left', s.vals.ord.mark.payHint, 'A smaller amount leaves $2,400 open, and the order stays at Paid, in progress.');
    s.click('Record payment', { within: 'Editor', nth: 0 });
    s.ok(hasToast('Payment recorded. $2,400 left.'), 'part paid');
    s.eq('in part', s.vals.ord.order.steps[6].stand, 'Due Nov 12');
    s.click('Record payment', { within: '~st-pay' });
    s.eq('the rest is offered', s.vals.ord.mark.amount, '2400');
    s.eq('it covers the invoice', s.vals.ord.mark.payHint, 'This covers the invoice. Paid is marked and the order closes.');
    s.click('Record payment', { within: 'Editor', nth: 0 });
    s.ok(hasToast('Paid. The order is closed.'), 'closed');
    s.eq('Done', [s.vals.ord.order.stWord, s.vals.ord.order.canChange, s.vals.ord.order.canCancel], ['Done', false, false]);
    s.clean('closed');
  });

  s.step('Sales cancels an order with a reason; technical is asked to confirm stopping', () => {
    fresh('sam@celadyne.com'); tab();
    openRow(1043, 'Ridgeline Power');
    s.click('Cancel order');
    s.click('Cancel order', { within: 'Cancel PO-1043?' });
    s.eq('a reason is needed', s.c.state.dlg.err, 'Give a reason; technical sees it.');
    answerDlg('Ridgeline moved the project to 2027', 'Cancel order');
    const o = byNo(1043);
    s.eq('cancelled', [o.cancelled.reason, o.cancelled.by, s.vals.ord.order.stWord], ['Ridgeline moved the project to 2027', 'sam@celadyne.com', 'Cancelled']);
    s.ok(/Technical is asked to confirm stopping work\.$/.test(s.vals.ord.order.cancelled), 'says technical confirms');
    s.eq('Sales can\'t confirm technical\'s part', s.vals.ord.order.canStop, false);
    s.c.closeAllSheets(); s.render();
    s.eq('still listed until technical stops work', rowOf(1043).step, 'Cancelled');
  });

  s.step('Sales Settings: order processes, edited by Sales leads, the CTO and the CEO', () => {
    fresh();
    s.click('Settings');
    s.expect('Order processes');
    s.eq('the processes, with their products and open orders', s.vals.ord.settings.rows.map((r) => r.name + ': ' + r.sub), ['Built to order: 7 steps. Used by Tera stack and Tera system. 3 open orders.', 'From stock: 7 steps. Used by HP membrane. 1 open order.', 'System with site acceptance: 9 steps. No product uses it yet. 0 open orders.']);
    s.click('Edit order processes');
    s.eq('the wide processes sheet', [kinds(), s.vals.ui.sheetCls], [['shell.settings', 'ord.procs'], 'sheet wide']);
    s.eq('Built to order\'s steps', s.vals.ord.procs.steps.map((x) => x.name + ' | ' + x.team + ' | ' + x.due + ' | ' + x.approver), [
      'PO received | Sales | When added | None', 'Technical agreement | Technical | 2 working days after the PO | The CTO',
      'Built and tested | Technical | 5 working days before shipping | None', 'Shipped | Technical | On the agreed ship date | None',
      'Delivered | Sales | 5 days after shipping | None', 'Invoiced | Sales | On delivery | None', 'Paid | Sales | Invoice date plus terms | None']);
    s.click('Edit Technical agreement');
    s.ok(s.vals.ord.procs.steps[1].apOpts.some((o) => o.label === 'The CTO, now Corey Staller'), 'a role names who holds it now');
    s.type('~Approved by', 'lead', { within: 'Close Technical agreement' });
    s.type('Due', '3', { within: 'Close Technical agreement' });
    s.click('Save process');
    s.ok(hasToast('Process saved. New orders follow it; open orders keep their steps.'), 'saved');
    const p = doc().processes['built-to-order'];
    s.eq('stored', [p.steps[1].approver, p.steps[1].due, p.changedBy], [{ kind: 'lead' }, { from: 'po', n: 3, unit: 'wd' }, 'corey@celadyne.com']);
    s.eq('open orders keep the steps they started with', byNo(1043).steps[1].approver, { kind: 'cto' });
    s.click('New process');
    s.type('Name', 'Rush build', ED);
    s.click('Save process');
    s.eq('a new process', [Object.keys(doc().processes).sort(), doc().processes['rush-build'].steps.length, doc().processes['rush-build'].order], [['built-to-order', 'from-stock', 'rush-build', 'system'], 7, 4]);
    s.ok(s.vals.ord.procs.canDelete, 'a process nothing uses can be deleted');
    s.click('Delete process');
    s.click('Delete process', { within: 'Delete Rush build?' });
    s.eq('deleted', Object.keys(doc().processes).sort(), ['built-to-order', 'from-stock', 'system']);
    s.click('~From stock', { within: 'Processes' });
    s.ok(!s.vals.ord.procs.canDelete, 'a process in use is never deleted');
    s.ok(/never deleted/.test(s.vals.ord.procs.delHint), 'and says why');
    s.clean('processes');
    fresh('priya@celadyne.com');
    s.click('Settings');
    s.click('View order processes');
    s.eq('an engineer views them only', [s.vals.ord.procs.ed, s.vals.ord.procs.roNote, s.has('Save process')], [false, 'Sales leads, the CTO and the CEO can edit order processes; you can view them.', false]);
    fresh('sam@celadyne.com');
    s.click('Settings');
    s.eq('a Sales lead edits them', s.vals.ord.settings.label, 'Edit order processes');
  });

  s.step('Sales: read-only and signed-out pages only read', () => {
    fresh(); s.c.setState({ ro: true }); s.render(); tab();
    s.ok(!s.vals.ord.tab.canAdd && !s.has('Add order'), 'no Add order when read-only');
    openRow(1042, 'Sawtooth H2 Hub');
    s.ok(!s.vals.ord.order.canChange && !s.vals.ord.order.agree.canApprove && !s.vals.ord.order.canFile, 'no actions in the order either');
    fresh(); s.c.setViewer(''); s.render(); tab();
    s.click('Add order');
    s.ok(hasToast('Sign in to the Hub first: every order step records who marked it.'), 'signed out: asked to sign in');
    s.eq('nothing opened', sheetKind(), '');
  });

  s.step('Sales: the header search finds an order by number or customer', () => {
    fresh();
    s.click('~Build the Q1 hydrogen-hub pipeline');
    s.type('Search', '1043');
    s.ok(s.vals.sh.search.groups.some((g) => g.label === 'Orders'), 'an Orders group');
    s.click('~PO-1043 · Ridgeline Power', ZONE('Search results'));
    s.eq('its objective, the Orders tab and the order', [s.c.ctx.objId, s.c.ctx.tab, sheetKind(), s.c.sheet().data.id], ['OBJ-BD-2026Q4-01', 'orders', 'ord.order', byNo(1043).id]);
  });
}

/* ====================================================================== EXECUTION */
if (APP === 'exec') {
  s.step('Execution: the Orders tab on an objective that delivers orders', () => {
    fresh('toru@celadyne.com');
    s.eq('Qualify the 10-cell short stack delivers Tera orders', [s.c.ctx.objId, s.vals.sh.tabs.map((t) => t.label)], ['OBJ-EL-2026Q4-01', ['Overview', 'Key results', 'Stage-gates', 'Kanban', 'Orders', 'RAID log', 'Experiments']]);
    tab();
    s.eq('its orders: Order, Step, Waiting on', rows().map((r) => r.title + ' | ' + r.step + ' | ' + r.next + ' | ' + r.nextSub), [
      'PO-1042 · Sawtooth H2 Hub | Agreement, approval | Corey Staller, CTO | Approver, not an owner',
      'PO-1043 · Ridgeline Power | Agreement | Us · Toru | Owner',
      'PO-1038 · Ridgeline Power | Built and tested | Us · Toru | Owner']);
    s.eq('the line under each names the firmness', rowOf(1043).sub, '2 × Tera 25-30-R5 · need by Dec 11 · Built to order');
    s.ok(!s.vals.ord.tab.canAdd, 'Sales adds orders, not Execution');
    s.click('~Waiting on us', ZONE('Which orders'));
    s.eq('waiting on technical', rows().map((r) => r.title), ['PO-1043 · Ridgeline Power', 'PO-1038 · Ridgeline Power']);
    s.clean('the tab');
  });

  s.step('Execution answers: a later need date is a deviation; push back needs reasons; the approver is named', () => {
    fresh('toru@celadyne.com'); tab();
    openRow(1043, 'Ridgeline Power');
    s.eq('the agreement block', [s.vals.ord.order.agree.text, s.vals.ord.order.agree.canAnswer], ['Waiting for technical’s answer, due Oct 14.', true]);
    s.click('Answer', { within: 'Technical agreement' });
    const a = () => s.vals.ord.answer;
    s.eq('the answer sheet', [kinds(), a().title, a().stepOf, a().ship], [['ord.order', 'ord.answer'], 'Agree requirements: PO-1043', 'Order step 2 of 7', 'Dec 11, a need date']);
    s.ok(/^Stack power at rated current ≥ 25 kW, H₂ outlet pressure ≥ 30 bar/.test(a().reqs), 'what Sales sent');
    s.eq('the approver is named', a().approverNote, 'The order’s process names Corey Staller, CTO as approver: the step passes when they approve.');
    s.type('~Agreed ship date', '2026-12-18', ED);
    s.ok(/is after the need date Dec 11, so it goes to Ridgeline Power as a deviation they must accept\.$/.test(a().shipHint), 'a later need date is a deviation');
    s.click('Record agreement');
    s.eq('so Agree as sent is refused', s.c.sheet().err, 'A later ship date is a deviation: choose Agree with deviations.');
    s.click('Push back', ZONE('Answer'));
    s.click('Send back to Sales');
    s.eq('push back needs reasons', s.c.sheet().err, 'Say why, so Sales can change the order.');
    s.click('Agree with deviations', ZONE('Answer'));
    s.type('Deviations', 'Outlet 28 bar, not 30, as rated.', ED);
    s.type('~Agreed ship date', '2026-12-11', ED);
    s.click('Record agreement');
    s.ok(hasToast('Agreement recorded. Waiting for Corey Staller to approve.'), 'waiting for the approver');
    const o = byNo(1043);
    s.eq('stored', [o.agreement.answer, o.agreement.deviations, o.agreement.shipOn, o.agreement.by, o.agreement.approval], ['deviate', 'Outlet 28 bar, not 30, as rated.', D('2026-12-11'), 'toru@celadyne.com', { state: 'waiting' }]);
    s.eq('back on the order', [kinds(), s.vals.ord.order.steps[1].stand], [['ord.order'], 'Toru answered Oct 13; waiting on Corey Staller, CTO, due Oct 14']);
    s.c.closeAllSheets(); s.render();
    s.eq('the row names the approver', [rowOf(1043).step, rowOf(1043).next, rowOf(1043).nextSub], ['Agreement, approval', 'Corey Staller, CTO', 'Approver, not an owner']);
    s.clean('after answering');
  });

  s.step('Execution: the approver who answers approves at once', () => {
    fresh(); tab();   // Corey, the CTO, is signed in
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.eq('he is told', s.vals.ord.answer.approverNote, 'You are also its approver, so this answer approves it too.');
    s.click('Record agreement');
    const o = byNo(1043);
    s.eq('one answer does both', [o.agreement.answer, o.agreement.approval.state, s.vals.ord.order.sub], ['agree', 'approved', 'Step 3 of 7: Built and tested · Built to order']);
  });

  s.step('Execution: push back sends the order to Sales', () => {
    fresh('toru@celadyne.com'); tab();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Push back', ZONE('Answer'));
    s.type('Why, so Sales can change the order', 'We need Ridgeline’s spec rev C.', ED);
    s.click('Send back to Sales');
    s.ok(hasToast('Sent back to Sales with your reasons.'), 'sent back');
    s.eq('waiting on Sales', [byNo(1043).agreement.answer, s.vals.ord.order.agree.answerLabel], ['pushback', 'Answer again']);
    s.c.closeAllSheets(); s.render();
    s.eq('the row', [rowOf(1043).step, rowOf(1043).next], ['Pushed back', 'Sales · Sam']);
  });

  s.step('Execution marks Built and tested by hand with a report, then ships in two parts', () => {
    fresh('toru@celadyne.com'); tab();
    openRow(1038, 'Ridgeline Power');
    s.eq('Built and tested is current: mark, move its date or skip', s.vals.ord.order.steps[2].acts.map((a) => a.label), ['Mark done', 'Expect a different date', 'Skip']);
    s.click('Mark done', { within: '~st-build' });
    s.type('Test report optional, a name', 'FAT-2026-1022', ED);
    s.type('Link', 'notalink', ED);
    s.click('Mark done', { within: 'Editor', nth: 0 });
    s.eq('a link is checked', s.c.sheet().err, 'A link starts with https://');
    s.type('Link', 'https://example.com/fat-2026-1022', ED);
    s.click('Mark done', { within: 'Editor', nth: 0 });
    const o = byNo(1038);
    s.eq('done with its report', [o.steps[2].doneOn, o.steps[2].doneBy, o.steps[2].report.name], [D('2026-10-13'), 'toru@celadyne.com', 'FAT-2026-1022']);
    s.eq('Shipped is next', s.vals.ord.order.steps[3].acts.map((a) => a.label), ['Record shipment', 'Expect a different date', 'Skip']);
    s.click('Record shipment', { within: '~st-ship' });
    s.eq('the rest is offered', [s.vals.ord.ship.rows[0].v, s.vals.ord.ship.summary], ['4', 'This ships every line. Shipped is marked, and Sales is asked to confirm delivery.']);
    s.type('Ship now: Tera 25-30-R5', '6', ED);
    s.click('Record shipment', { within: 'Editor', nth: 0 });
    s.eq('no more than is left', s.c.sheet().err, 'Tera 25-30-R5: only 4 left to ship.');
    s.type('Ship now: Tera 25-30-R5', '1', ED);
    s.type('Carrier', 'FedEx Freight', ED);
    s.click('Record shipment', { within: 'Editor', nth: 0 });
    s.ok(hasToast('Shipment recorded. The rest stays open.'), 'part shipped');
    s.eq('partial', s.vals.ord.order.steps[3].stand, '1 of 4 shipped; due Oct 30');
    s.click('Record shipment', { within: '~st-ship' });
    s.click('Record shipment', { within: 'Editor', nth: 0 });
    s.ok(hasToast('Shipped. Sales is asked to confirm delivery.'), 'all shipped');
    s.eq('Sales\' step now', [s.vals.ord.order.sub, o.shipments.length, s.vals.ord.order.steps[4].acts.length], ['Step 5 of 7: Delivered · Built to order', 2, 0]);
    s.clean('after shipping');
  });

  s.step('Execution: an expected date pushes the ship date; past a want date the order is at risk', () => {
    fresh('toru@celadyne.com'); tab();
    openRow(1038, 'Ridgeline Power');
    s.click('Expect a different date', { within: '~st-build' });
    s.type('Expected on', '2026-10-30', ED);
    s.click('Save date');
    const o = byNo(1038);
    s.eq('stored', o.steps[2].expectedOn, D('2026-10-30'));
    s.eq('the order says when it will ship', [s.vals.ord.order.stWord, s.vals.ord.order.hasSlip, s.vals.ord.order.slip], ['At risk', true, 'Expected to ship Nov 6, after the want date Oct 30. Sales is told.']);
    s.eq('the step shows both dates', s.vals.ord.order.steps[2].stand, 'Expected Oct 30 (due Oct 23)');
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].firmness = 'need'; }); s.render();
    s.eq('past a need date: off track', s.vals.ord.order.stWord, 'Off track');
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].firmness = 'tentative'; }); s.render();
    s.eq('a tentative date: on track', [s.vals.ord.order.stWord, s.vals.ord.order.hasSlip], ['On track', false]);
    s.click('Change expected date', { within: '~st-build' });
    s.click('Back to planned');
    s.eq('back to the plan', o.steps[2].expectedOn, undefined);
  });

  s.step('Execution: skip a step with a reason, undo it; confirm stopping a cancelled order', () => {
    fresh('toru@celadyne.com'); tab();
    openRow(1038, 'Ridgeline Power');
    s.click('Skip', { within: '~st-build' });
    s.click('Skip step', { within: 'Skip Built and tested?' });
    s.eq('a reason is needed', s.c.state.dlg.err, 'Give a reason; it stays on the order.');
    answerDlg('Tested at the customer', 'Skip step');
    const o = byNo(1038);
    s.eq('skipped', [o.steps[2].skipped.reason, s.vals.ord.order.steps[2].stand, s.vals.ord.order.sub], ['Tested at the customer', 'Skipped Oct 13', 'Step 4 of 7: Shipped · Built to order']);
    s.click('Undo skip', { within: '~st-build' });
    s.eq('back', o.steps[2].skipped, undefined);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].cancelled = { at: 1, on: Dd.today, by: 'sam@celadyne.com', reason: 'Withdrawn' }; }); s.render();
    s.eq('technical confirms stopping', s.vals.ord.order.canStop, true);
    s.click('Confirm work stopped');
    s.eq('stopped', [o.cancelled.stoppedBy, s.vals.ord.order.canStop], ['toru@celadyne.com', false]);
    s.c.closeAllSheets(); s.render();
    s.ok(!rowOf(1038), 'a stopped order leaves the open list');
    s.clean('after stopping');
  });

  s.step('Execution: the Fuel Cell objective delivers membrane orders; a file link on the order', () => {
    fresh('erin@celadyne.com');
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render();
    s.eq('its orders', rows().map((r) => r.title), ['PO-1041 · Tamarack Energy']);
    openRow(1041, 'Tamarack Energy');
    s.eq('agreement was skipped for a catalog order', s.vals.ord.order.agree.text, 'Skipped: catalog items with no added requirements.');
    s.type('File name', 'Tamarack-packing-list.pdf', ED);
    s.click('Add file');
    s.eq('added', byNo(1041).files.map((f) => f.name), ['Tamarack-packing-list.pdf']);
    s.click('Remove Tamarack-packing-list.pdf');
    s.eq('removed', byNo(1041).files.length, 0);
  });
}

/* ====================================================================== EXECUTION: the tile and gates (Patch 2, boards 2.4, 2.5, 2.7) */
if (APP === 'exec') {
  const EL = 'EXEC-DIV-EL';
  const byK = (k) => (el) => el.attrs && el.attrs['data-k'] === k;   // a finder, as sc_kb's
  const elK = (k) => s.all(byK(k))[0];
  /* a "Stack builds" board on the delivering objective, as board 2.5 has (the sample's objective has none) */
  const addBoard = () => {
    s.c.mutate((D) => {
      D.docs[EL].boards.push({ id: 'BRD-EL-ORD', objectiveId: 'OBJ-EL-2026Q4-01', name: 'Stack builds',
        columns: [['col-rv', 'Review requirements'], ['col-ag', 'Agreed'], ['col-bd', 'Build'], ['col-ts', 'Test'], ['col-sh', 'Shipped']].map((c) => ({ id: c[0], name: c[1], gate_id: 'BRD-EL-ORD/' + c[0] })),
        swimlanes: [{ id: 'lane-co', name: 'Customer orders', maxDaysPerCol: 0, deadline: null }], tiles: [] });
    }, { quiet: true });
    s.render();
  };
  const bound = () => s.ns.ORD.bound(byNo(1043), s.c.D.docs[EL]);
  /* Corey (the CTO, also the process's approver) agrees PO-1043 with the 28 bar deviation and keeps both */
  const agreeTracked = () => {
    fresh(); addBoard(); tab();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Agree with deviations', ZONE('Answer'));
    s.type('H₂ outlet pressure: agreed target', '28', ED);
    s.click('Record agreement');
    s.c.closeAllSheets(); s.render();
  };

  s.step('Execution: agreeing tracks the order by its rule: a tile and three gates bound to it; a deviation becomes the agreed target', () => {
    fresh(); addBoard(); tab();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    const a = () => s.vals.ord.answer;
    s.eq('no rule yet: its own workstream and a tile, as before rules', [a().hasTrk, a().trk.ruleText, a().trk.tile, a().trk.custom], [true, 'No rule yet for Built to order: its own workstream and a tile on Stack builds, made when technical agrees.', 'A tile in Stack builds › Customer orders, in Agreed.', false]);
    s.eq('the three gates and their dates', a().trk.gates.map((g) => [g.n, g.name, g.says, g.date]), [['1', 'Technical agreement', 'passes with this answer', 'Oct 14'], ['2', 'Built and tested', '6 targets from the requirements', 'Dec 4'], ['3', 'Shipped', 'passes when shipments cover every line', 'Dec 11']]);
    s.eq('no agreed values unless it deviates', a().hasDevReqs, false);
    s.click('Agree with deviations', ZONE('Answer'));
    s.eq('each measured requirement, as asked', a().devReqs.map((q) => [q.name, q.asked, q.fields.map((f) => f.label + ' ' + f.v).join(', '), q.says]), [
      ['Stack power at rated current', 'Asked ≥ 25 kW', 'Agreed 25', 'As asked'], ['H₂ outlet pressure', 'Asked ≥ 30 bar', 'Agreed 30', 'As asked'],
      ['Cell voltage at 2 A/cm²', 'Asked ≤ 1.9 V', 'Agreed 1.9', 'As asked'], ['Stack height', 'Asked 820 ± 3 mm', 'Nominal 820, Tolerance, ± 3', 'As asked']]);
    s.type('H₂ outlet pressure: agreed target', '28', ED);
    s.eq('28 bar as agreed', [a().devReqs[1].says, a().trk.gates[1].says], ['Agreed ≥ 28 bar', '6 targets from the requirements, H₂ outlet pressure at 28 bar as agreed']);
    s.type('H₂ outlet pressure: agreed target', 'lots', ED);
    s.click('Record agreement');
    s.eq('a number, please', s.c.sheet().err, 'H₂ outlet pressure: the agreed value must be a number.');
    s.type('H₂ outlet pressure: agreed target', '28', ED);
    s.click('Record agreement');
    s.ok(hasToast('Agreement recorded. Sales is asked to confirm the deviation with Ridgeline Power. Made a tile and 3 gates with 6 targets in Execution.'), 'told what was made');
    const o = byNo(1043);
    s.eq('the deviation, written for Sales from the agreed value', [o.agreement.deviations, o.agreement.targets], ['H₂ outlet pressure ≥ 28 bar, not ≥ 30 bar', { '1043-r2': { target: 28 } }]);
    const b = bound();
    s.eq('in Execution: the workstream, its gates, the agreement passed at once', [b.set.name, b.gates.map((g) => [g.name, g.actualDate != null])], ['PO-1043 · Ridgeline Power', [['Technical agreement', true], ['Built and tested', false], ['Shipped', false]]]);
    s.eq('the targets on Built and tested, outlet at 28; the height one KPI, its average within 817 to 823', b.kpis.map((k) => k.name + ' ' + (k.target == null ? 'pass' : typeof k.target === 'object' ? k.target.lo + '–' + k.target.hi : k.target)), ['Stack power at rated current 25', 'H₂ outlet pressure 28', 'Cell voltage at 2 A/cm² 1.9', 'Stack height 817–823', 'Leak test at 42 bar pass', 'Factory test report pass']);
    s.eq('the height reads the average of every stack', ['statistic', 'direction', 'readCount', 'orderPart'].map((f) => b.kpis[3][f]), ['average', 'range', 2, '']);
    s.eq('the tile, in Agreed, assigned to Corey', [b.board.id, b.tile.col, b.tile.lane, b.tile.assignee], ['BRD-EL-ORD', 'col-ag', 'lane-co', 'corey@celadyne.com']);
    const T = s.vals.ord.order.trk;
    s.eq('the order says how it is tracked', [T.rows.map((r) => r.label + ': ' + r.lines.map((l) => l.text).join('; ')), T.acts.map((x) => x.label), o.tracking.madeOn],
      [['Gates: Technical agreement: passed Oct 13; Built and tested: Dec 4, 6 targets; Shipped: Dec 11', 'Tile: Stack builds › Customer orders, in Agreed', 'Made: Tue Oct 13, by Corey'], ['Open on Stage-gates', 'Open on Kanban'], s.c.D.today]);
    s.eq('Sales still sees what was asked, with what was agreed', [s.vals.ord.order.reqs[1].target, s.vals.ord.order.reqs[1].agreed], ['≥ 30 bar', 'Agreed ≥ 28 bar']);
    s.clean('after agreeing with tracking');
  });

  s.step('Execution: the bound gates and tile on their tabs; the order\'s targets are changed on the order', () => {
    agreeTracked();
    s.click('Stage-gates', { within: 'Objective sections' });
    const ws = s.vals.gates.tab.sets.find((x) => x.name === 'PO-1043 · Ridgeline Power');
    s.eq('the workstream says where it comes from', ws.passedText, 'From PO-1043, Ridgeline Power · 1 of 3 passed');
    s.eq('each gate says what passes it; the agreement and shipped gates follow the order', ws.gates.map((g) => [g.name, g.note, g.intent, g.canMark]), [
      ['Technical agreement', 'Follows PO-1043', 'From PO-1043: passes with the order’s Technical agreement.', false],
      ['Built and tested', 'From PO-1043', 'From PO-1043: its targets are the order’s requirements. Passing it marks Built and tested on the order.', true],
      ['Shipped', 'Follows PO-1043', 'From PO-1043: passes when shipments cover every line.', false]]);
    s.eq('independent: a late agreement doesn\'t push the build', ws.chained, false);
    const k = bound().kpis[1];
    s.c.state.toasts = []; s.ns.KPI.openTarget(s.c, s.c.ctx, { type: 'stageGate', id: k.hostId }, k.id); s.render();
    s.eq('its target editor sends you to the order', [s.c.sheet(), toasts()], [null, ['This target comes from PO-1043’s requirements: change its name, target or sample on the order in Sales, which reopens Technical agreement.']]);
    s.click('Kanban', { within: 'Objective sections' });
    s.c.setState({ kb_sel: 'BRD-EL-ORD' }); s.render();
    s.eq('the tile says what the order is, and when it ships', elK('kb-ord') ? textOf(elK('kb-ord')) : '', '2 × Tera 25-30-R5 · Ships Dec 11');
    s.clean('the tabs');
  });

  s.step('Execution: passing Built and tested marks the order\'s step, and un-completing it reopens the step', () => {
    agreeTracked();
    s.click('Stage-gates', { within: 'Objective sections' });
    const g = bound().gateOf.build;
    s.click('Mark ' + s.vals.gates.tab.sets.find((x) => x.name === 'PO-1043 · Ridgeline Power').gates[1].label + ' complete');
    s.click('Mark complete', ED);
    const st = () => byNo(1043).steps.find((x) => x.id === 'build');
    s.eq('the step is done on the order, by the gate', [st().doneOn, st().via, st().doneBy, g.actualDate], [s.c.D.today, 'gate', 'corey@celadyne.com', s.c.D.today]);
    s.ok(hasToast('PO-1043: Built and tested is done on the order.'), 'told');
    s.eq('the order moves on to Shipped', s.ns.ORD.view(byNo(1043), { today: s.c.D.today, P: s.c.D.portfolio, users: s.c.D.roster.users }).curRow.name, 'Shipped');
    s.c.setState({ toasts: [] }); s.render();
    s.click('View or edit the completion', { within: 'gate-' + g.id });
    s.click('Un-complete gate', ED);
    s.eq('un-completed: the step is open again', [g.actualDate, st().doneOn, hasToast('PO-1043: Built and tested is open again on the order.')], [null, undefined, true]);
    s.click('View or edit the completion', { within: 'gate-' + bound().gateOf.agree.id });
    s.eq('the agreement gate follows the order: its completion is read-only', [s.vals.gates.shComp.canEdit, s.vals.gates.shComp.savedJust], [false, 'Done on PO-1043']);
    s.c.closeAllSheets(); s.render();
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Mark done', { within: 'Steps' });
    s.eq('its targets read first: none met yet (November 10)', [s.vals.ord.mark.checkTitle, s.vals.ord.mark.short, s.vals.ord.mark.noteLabel], ['Built and tested: 0 of 6 targets met', true, 'Why']);
    s.click('Mark done', ED);
    s.eq('marked with targets not met: a note is needed', s.c.sheet().err, 'Say why it’s marked with 6 targets not met.');
    s.type('~Why', 'Signed off at the factory acceptance test', ED);
    s.click('Mark done', ED);
    s.eq('marked on the Orders tab: the gate passes, with the note', [st().doneOn, bound().gateOf.build.actualDate, bound().gateOf.build.overrideJustification], [s.c.D.today, s.c.D.today, 'Marked done on PO-1043: Signed off at the factory acceptance test']);
    s.clean('both ways');
  });

  s.step('Execution: moving Built and tested moves the expected ship date, never the agreed one', () => {
    agreeTracked();
    s.click('Stage-gates', { within: 'Objective sections' });
    s.click('Built and tested');
    s.type('Planned date', '2026-12-09', ED);
    s.click(s.vals.gates.shEdit.saveLabel, ED);
    const o = byNo(1043);
    s.eq('the step is expected Dec 9; the agreed date stays Dec 11', [o.steps.find((x) => x.id === 'build').expectedOn, o.agreement.shipOn], [D('2026-12-09'), D('2026-12-11')]);
    s.ok(hasToast('PO-1043: Built and tested moved with its gate; the agreed ship date stays.'), 'told');
    tab();
    s.eq('expected to ship Dec 16, after the need date: off track', [rowOf(1043).stWord, rowOf(1043).stTitle], ['Off track', 'Off track: Expected to ship Dec 16, after the agreed Dec 11, a need date. A deviation is waiting for the customer']);
    s.clean('a slip');
  });

  s.step('Execution: the tile dropped in Shipped opens Record shipment; one of two leaves it, both move it', () => {
    agreeTracked();
    s.click('Kanban', { within: 'Objective sections' });
    s.c.setState({ kb_sel: 'BRD-EL-ORD' }); s.render();
    const tid = bound().tile.id;
    s.click('PO-1043 · Ridgeline Power', { within: 'kb-tile:' + tid });
    s.type('Stage', 'col-sh', ED);
    s.click('Save tile', ED);
    s.eq('its editor won\'t put it in Shipped before the order ships', [s.c.sheet().err, bound().tile.col], ['This tile follows its order: drag it on the board to record the shipment, or do it on the order.', 'col-ag']);
    s.c.closeAllSheets(); s.render();
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-sh'));
    s.eq('Record shipment opens; the tile has not moved', [kinds(), bound().tile.col], [['ord.ship'], 'col-ag']);
    s.eq('opened from the tile', [s.vals.ord.ship.sub, s.vals.ord.ship.summary], ['Ridgeline Power · agreed ship date Dec 11 · opened by moving the tile to Shipped', 'This ships every line. Shipped is marked, its gate passes, the tile moves to Shipped, and Sales is asked to confirm delivery.']);
    s.type('Ship now: Tera 25-30-R5', '1', ED);
    s.eq('one of two', s.vals.ord.ship.summary, 'Ship fewer and the rest stays open: the tile stays in Agreed, marked 1 of 2 shipped.');
    s.click('Record shipment', ED);
    s.eq('the tile stays, marked', [bound().tile.col, textOf(elK('kb-ord'))], ['col-ag', '2 × Tera 25-30-R5 · Shipped 1 of 2']);
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-sh'));
    s.click('Record shipment', ED);
    const b = bound();
    s.eq('both shipped: the tile is in Shipped, its gate passed, the step done', [b.tile.col, b.gateOf.ship.actualDate, s.ns.ORD.shipInfo(byNo(1043)).all], ['col-sh', s.c.D.today, true]);
    s.ok(hasToast('Shipped. Sales is asked to confirm delivery.'), 'told');
    s.clean('shipping from the tile');
  });

  s.step('Execution: an agreed order can be tracked later; stopping a cancelled order removes what is still open', () => {
    fresh(); addBoard(); tab();
    openRow(1038, 'Ridgeline Power');
    const O = () => s.vals.ord.order;
    s.eq('PO-1038 is agreed and not tracked', [O().trk.ruleText, O().trk.state, O().trk.acts.map((x) => x.label)], ['No rule yet for Built to order: its own workstream and a tile on Stack builds, made when technical agrees.', 'Not tracked yet.', ['Track it now']]);
    s.click('Track it now');
    s.ok(hasToast('PO-1038: Made a tile and 3 gates with 2 targets in Execution.'), 'told what was made');
    const o = byNo(1038), b = s.ns.ORD.bound(o, s.c.D.docs[EL]);
    s.eq('made', [!!b.tile, b.gates.length, b.gates[0].actualDate != null, O().trk.bound, o.tracking.madeOn, o.tracking.madeBy], [true, 3, true, true, s.c.D.today, 'corey@celadyne.com']);
    /* Sales cancels it (its own steps cover that); technical confirms stopping */
    s.c.mutate((D) => { const x = Object.values(D.orders.orders).find((y) => y.no === 1038); x.cancelled = { at: 1, on: D.today, by: 'sam@celadyne.com', reason: 'Ridgeline withdrew the test articles' }; }, { quiet: true });
    s.render();
    s.click('Confirm work stopped');
    s.eq('asked first, saying what goes', [s.vals.ui.dlg.title, s.vals.ui.dlg.body], ['Stop work on PO-1038?', 'Its tile and 2 open gates with 2 targets are removed from Execution; 1 passed gate stays as a record. The order keeps its history.']);
    s.click('Stop work', { within: 'Stop work on PO-1038?' });
    const b2 = s.ns.ORD.bound(o, s.c.D.docs[EL]);
    s.eq('the tile and open gates are gone; the agreement gate stays', [!!b2.tile, b2.gates.map((g) => g.name), !!o.cancelled.stoppedAt], [false, ['Technical agreement'], true]);
    s.clean('stopped');
  });

  s.step('Execution: a From stock order skips agreement and can still be tracked; so can one waiting for its approval or skipped by hand', () => {
    /* November 10: only a fully agreed order offered "Track it in Execution", so a From stock order of catalog items,
       whose agreement skips itself (no answer sheet either), could never be tracked */
    const O = () => s.vals.ord.order;
    const labels = () => O().trk.acts.map((x) => x.label);
    const at = (label) => s.els.findIndex((el) => el.attrs && el.attrs['aria-label'] === label);
    fresh('erin@celadyne.com');
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render();
    openRow(1041, 'Tamarack Energy');
    s.eq('From stock, agreement skipped on its own: it can be tracked', [O().agree.text, O().agree.canAnswer, labels()], ['Skipped: catalog items with no added requirements.', false, ['Track it now']]);
    s.ok(at('Tracking in Execution') >= 0 && at('Tracking in Execution') < at('Steps'), 'Tracking in Execution sits under Technical agreement, above the steps');
    s.eq('no board on this objective: no tile', O().trk.ruleText, 'No rule yet for From stock: its own workstream and no tile yet (no board), made when technical agrees.');
    s.click('Track it now');
    const b = s.ns.ORD.bound(byNo(1041), s.c.D.docs['EXEC-DIV-FC']);
    s.eq('made: its two gates, as far as the order is', b.gates.map((g) => [g.name, g.actualDate != null]), [['Picked and packed', true], ['Shipped', false]]);
    s.eq('the order says so', [O().trk.bound, labels()], [true, ['Open on Stage-gates']]);
    s.clean('a From stock order tracked');
    /* answered and waiting for its approval: tracked now, the agreement gate waits for the approval */
    fresh(); tab();
    openRow(1042, 'Sawtooth H2 Hub');
    s.eq('waiting for approval: it can be tracked', labels(), ['Track it now']);
    s.click('Track it now');
    const g42 = s.ns.ORD.bound(byNo(1042), s.c.D.docs[EL]).gateOf.agree;
    s.eq('the agreement gate waits for the CTO', [g42.actualDate, g42.intention], [null, 'From PO-1042: passes with the order’s Technical agreement.']);
    s.c.closeAllSheets(); s.render();
    /* waiting on technical: the answer tracks it, not the order; skipped by hand, the order does */
    openRow(1043, 'Ridgeline Power');
    s.eq('waiting on technical: tracked with the answer, and the order says so', [O().agree.canAnswer, O().trk.ruleText, O().trk.state, labels()],
      [true, 'No rule yet for Built to order: its own workstream and no tile yet (no board), made when technical agrees.', 'Not tracked yet: it is tracked when technical agrees.', []]);
    s.click('Skip', { within: '~st-agree' });
    answerDlg('Agreed by phone with Ridgeline', 'Skip step');
    s.eq('agreement skipped by hand: it can be tracked', labels(), ['Track it now']);
    s.click('Track it now');
    s.eq('the agreement gate is passed, as skipped', s.ns.ORD.bound(byNo(1043), s.c.D.docs[EL]).gateOf.agree.overrideJustification, 'Skipped on PO-1043');
    s.clean('trackable');
  });

  s.step('Execution: what a tracked order lacks can be added: its tile once a board exists, its gates after they were deleted', () => {
    const O = () => s.vals.ord.order;
    const labels = () => O().trk.acts.map((x) => x.label);
    const bd = () => s.ns.ORD.bound(byNo(1038), s.c.D.docs[EL]);
    fresh(); tab();
    openRow(1038, 'Ridgeline Power');
    s.click('Track it now');
    s.eq('no board yet: the gates alone; nothing to add', [bd().gates.length, !!bd().tile, O().trk.bound, labels()], [3, false, true, ['Open on Stage-gates']]);
    s.c.closeAllSheets(); s.render();
    addBoard();
    openRow(1038, 'Ridgeline Power');
    s.eq('a board now: its tile can be added', labels(), ['Add its tile', 'Open on Stage-gates']);
    s.click('Add its tile');
    s.ok(hasToast('PO-1038: a tile made.'), 'told');
    s.eq('the tile added; the same three gates', [!!bd().tile, bd().tile.col, bd().gates.length, s.c.D.docs[EL].stageGateSets.filter((x) => x.orderId === byNo(1038).id).length, labels()], [true, 'col-ag', 3, 1, ['Open on Stage-gates', 'Open on Kanban']]);
    /* the gates deleted by hand on Stage-gates (their targets go with them; the workstream stays) */
    const setId = bd().set.id;
    s.c.mutate((Dd) => { const x = Dd.docs[EL]; const ids = x.stageGates.filter((g) => g.orderId === byNo(1038).id).map((g) => g.id); x.stageGates = x.stageGates.filter((g) => ids.indexOf(g.id) < 0); x.kpis = x.kpis.filter((k) => !(k.hostType === 'stageGate' && ids.indexOf(k.hostId) >= 0)); }); s.render();
    s.eq('its gates can be made again', labels(), ['Make its gates again', 'Open on Kanban']);
    s.click('Make its gates again');
    s.eq('made again in its own workstream, the tile kept', [bd().set.id, bd().gates.map((g) => g.name), bd().kpis.length, !!bd().tile], [setId, ['Technical agreement', 'Built and tested', 'Shipped'], 2, true]);
    s.clean('added later');
  });

  /* ====================================================================== tracking rules (November 10, boards 3.1 to 3.4) */
  const STG = { agree: 'col-rv', build: 'col-bd', ship: 'col-ts', deliver: 'col-sh', invoice: 'col-sh', pay: 'col-sh' };
  /* a rule saved for OBJ-EL-2026Q4-01's Built to order orders, as the rule sheet saves it */
  const setRule = (r) => { s.c.mutate((Dd) => { Dd.orders.tracking = { 'OBJ-EL-2026Q4-01': { 'built-to-order': Object.assign({ changedAt: s.c.now(), changedBy: 'toru@celadyne.com' }, r) } }; }, { quiet: true }); s.render(); };
  const setNameOf = (g) => s.c.D.docs[EL].stageGateSets.find((x) => x.id === g.setId).name;

  s.step('Execution: the objective’s rule for its orders, set on the Orders tab (board 3.2)', () => {
    fresh(); addBoard(); tab();
    const T = () => s.vals.ord.tab;
    const R = () => s.vals.ord.rule;
    s.eq('no rule yet: the strip says how orders are tracked', [T().strip.text, T().strip.editLabel, T().strip.hasTodo], ['No rule yet: each order gets its own workstream and a tile on Stack builds, made when technical agrees.', 'Set a rule', false]);
    s.eq('the Tracked column', [rowOf(1043).tracked, rowOf(1043).trackedSub, rowOf(1038).tracked, rowOf(1042).tracked], ['When agreed', '', 'Not tracked', 'Not tracked']);
    s.click('Set a rule');
    s.eq('the sheet: Built to order first, the rule as before rules', [kinds(), R().title, R().procSegs.map((x) => x.label + (x.on === 'true' ? ' *' : '')), R().o.layouts.map((x) => x.label + (x.on === 'true' ? ' *' : ''))],
      [['ord.rule'], 'Order tracking', ['Built to order · 3 open *', 'From stock · 0 open', 'System with site acceptance · 0 open'], ['Its own workstream *', 'A workstream per step', 'One shared workstream', 'No gates']]);
    s.eq('the steps: only technical ones can be gates; the requirements on Built and tested', R().o.rows.map((r) => [r.name, r.isGate, r.gateOn, r.tOn, r.isSales]), [
      ['PO received', false, false, false, true], ['Technical agreement', true, true, false, false], ['Built and tested', true, true, true, false], ['Shipped', true, true, false, false],
      ['Delivered', false, false, false, true], ['Invoiced', false, false, false, true], ['Paid', false, false, false, true]]);
    s.click('A workstream per step', ED);
    s.eq('what it makes', R().o.effect, 'Makes 3 workstreams with the first order, one for each step ticked below: Orders · Technical agreement, Orders · Built and tested and Orders · Shipped. Each order adds a gate to each.');
    Object.keys(STG).forEach((k) => s.type('Tile stage while at ' + ({ agree: 'Technical agreement', build: 'Built and tested', ship: 'Shipped', deliver: 'Delivered', invoice: 'Invoiced', pay: 'Paid' })[k], STG[k], ED));
    s.check('A gate for Shipped', false, ED);
    s.eq('Shipped unticked: two workstreams', R().o.effect, 'Makes 2 workstreams with the first order, one for each step ticked below: Orders · Technical agreement and Orders · Built and tested. Each order adds a gate to each.');
    s.check('A gate for Shipped', true, ED);
    s.click('One shared workstream', ED);
    s.type('Its name', '', ED);
    s.click('Save rule');
    s.eq('a shared workstream needs a name', s.c.sheet().err, 'Name the new workstream.');
    s.click('A workstream per step', ED);
    s.eq('open orders tracked another way: none yet', R().hasOther, false);
    s.click('Save rule');
    const saved = doc().tracking['OBJ-EL-2026Q4-01']['built-to-order'];
    s.eq('saved in the Orders document', [saved.layout, saved.tile.boardId, saved.tile.stages, saved.gates, saved.changedBy, kinds()], ['step', 'BRD-EL-ORD', STG, {}, 'corey@celadyne.com', []]);
    s.ok(hasToast('Rule saved for Built to order. New orders follow it; open ones stay as they are.'), 'told');
    s.eq('the strip', [T().strip.text, T().strip.editLabel], ['Built to order: a gate in each step’s workstream and a tile on Stack builds, made when technical agrees.', 'Edit rule']);
    s.eq('the orders waiting to be agreed now say how they will be tracked', [rowOf(1043).tracked, rowOf(1043).trackedSub], ['When agreed', 'by the rule']);
    s.c.setViewer('priya@celadyne.com'); s.render();
    s.eq('Priya, not an owner: she sees the rule and can’t change it', [T().strip.canEdit, T().strip.canSee], [false, true]);
    s.click('See the rule');
    s.eq('read-only', [R().ro, R().canEdit, R().closeLabel, R().o.ro], [true, false, 'Close', true]);
    s.c.closeAllSheets(); s.c.setViewer('corey@celadyne.com'); s.render();
    s.clean('the rule');
  });

  s.step('Execution: answered under the rule, an order gets a gate in each step’s workstream and its tile in the stage of its step', () => {
    fresh(); addBoard();
    setRule({ layout: 'step', tile: { on: true, boardId: 'BRD-EL-ORD', stages: STG } });
    tab();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    const a = () => s.vals.ord.answer;
    s.eq('by the rule', [a().trk.ruleText, a().trk.gates.map((g) => g.name), a().trk.tile], ['This objective’s rule for Built to order: a gate in each step’s workstream and a tile on Stack builds, made when technical agrees.', ['Orders · Technical agreement', 'Orders · Built and tested', 'Orders · Shipped'], 'A tile in Stack builds › Customer orders, in Build.']);
    s.click('Record agreement');
    const b = bound();
    s.eq('a gate in each step’s workstream, named for the order', b.gates.map((g) => [setNameOf(g), g.name]), [['Orders · Technical agreement', 'PO-1043 · Ridgeline Power'], ['Orders · Built and tested', 'PO-1043 · Ridgeline Power'], ['Orders · Shipped', 'PO-1043 · Ridgeline Power']]);
    s.eq('its tile in the stage of Built and tested', [b.tile.col, b.tile.orderStages.build, b.set], ['col-bd', 'col-bd', null]);
    s.c.closeAllSheets(); s.render();
    s.eq('the Tracked column', [rowOf(1043).tracked, rowOf(1043).trackedSub], ['Step workstreams · tile', 'by the rule']);
    s.click('Stage-gates', { within: 'Objective sections' });
    const ws = s.vals.gates.tab.sets.find((x) => x.name === 'Orders · Built and tested');
    s.eq('on Stage-gates: a step’s workstream, one gate per order, independent', [ws.passedText, ws.chained], ['One gate per order · 0 of 1 passed', false]);
    const health = s.vals.sh.head.facts.find((f) => f.k === 'fact-health');
    s.eq('order gates count in Gate health, like any gate (decided November 10): the three step workstreams join the objective’s two', /weakest of 5 workstreams$/.test(health.detail), true);
    s.clean('by the rule');
  });

  s.step('Execution: open orders tracked another way are brought in line from the Orders tab, never by themselves', () => {
    agreeTracked();   // PO-1043, tracked before the rule: its own workstream, its tile in Agreed
    setRule({ layout: 'step', tile: { on: true, boardId: 'BRD-EL-ORD', stages: STG } });
    tab();
    const T = () => s.vals.ord.tab;
    s.eq('saving the rule moved nothing', bound().set ? bound().set.name : '', 'PO-1043 · Ridgeline Power');
    s.eq('the Orders tab says so: PO-1043, and the two agreed orders nothing tracks', [T().strip.hasTodo, T().strip.todo, rowOf(1043).tracked, rowOf(1043).trackedSub], [true, '3 open orders aren’t tracked as the rule says.', 'Its own workstream · tile', 'from before the rule']);
    s.click('Review');
    const A = () => s.vals.ord.align;
    s.eq('what bringing each in line does', [kinds(), A().title, A().rows.map((r) => r.title + ': ' + r.words), A().okLabel], [['ord.align'], 'Bring orders in line with the rule', [
      'PO-1043 · Ridgeline Power: 3 gates move into Orders · Technical agreement, Orders · Built and tested and Orders · Shipped, with their dates, 6 targets. A workstream left empty is removed. The tile follows the rule’s stages: Stack builds › Customer orders, in Build.',
      'PO-1042 · Sawtooth H2 Hub: Makes 3 gates in Orders · Technical agreement, Orders · Built and tested and Orders · Shipped, with 6 targets on Built and tested and a tile in Stack builds › Customer orders, in Review requirements.',
      'PO-1038 · Ridgeline Power: Makes 3 gates in Orders · Technical agreement, Orders · Built and tested and Orders · Shipped, with 2 targets on Built and tested and a tile in Stack builds › Customer orders, in Build.'], 'Bring 3 orders in line']);
    s.check('Bring PO-1042 in line', false, ED);
    s.check('Bring PO-1038 in line', false, ED);
    s.eq('just PO-1043', A().okLabel, 'Bring 1 order in line');
    s.click('Bring 1 order in line');
    const b = bound();
    s.eq('moved: a gate in each step’s workstream; its own workstream gone; the tile to the stage of its step', [b.set, b.gates.map(setNameOf), b.tile.col, b.kpis.length], [null, ['Orders · Technical agreement', 'Orders · Built and tested', 'Orders · Shipped'], 'col-bd', 6]);
    s.eq('PO-1043 by the rule now; the two others still offered', [rowOf(1043).trackedSub, T().strip.todo, !!s.ns.ORD.bound(byNo(1042), s.c.D.docs[EL])], ['by the rule', '2 open orders aren’t tracked as the rule says.', false]);
    s.eq('in its history', byNo(1043).history.slice(-1)[0].what, 'Tracking brought in line with the rule. 3 gates moved.');
    s.clean('in line');
  });

  s.step('Execution: under a rule that starts on arrival, a new order from Sales is tracked at the next change made here', () => {
    fresh(); addBoard();
    setRule({ start: 'arrive', layout: 'shared', shared: { setId: null, name: 'Customer orders', per: 'order' }, tile: { on: true, boardId: 'BRD-EL-ORD', stages: STG } });
    tab();
    /* Sales adds PO-1044 (Execution's documents are not Sales' to write) */
    const o = JSON.parse(JSON.stringify(byNo(1043)));
    Object.assign(o, { id: 'ord-bluefin', no: 1044, customer: 'Bluefin Hydrogen', createdAt: s.c.now() + 60000, agreement: null, history: [] });
    s.c.D.orders.orders[o.id] = o; s.c.D.version++; s.render();
    s.eq('waiting: the Orders tab says so', [rowOf(1044).tracked, rowOf(1044).trackedSub, s.vals.ord.tab.strip.todo], ['Not yet', 'by the rule', '4 open orders aren’t tracked as the rule says.']);
    s.eq('orders from before the rule are left alone', [rowOf(1043).tracked, rowOf(1043).trackedSub], ['Not yet', 'by the rule']);
    s.c.mutate(() => {}, { quiet: true }); s.render();   // the next change made here
    s.ok(hasToast('PO-1044 is tracked in Execution now, by the rule.'), 'told');
    const b = s.ns.ORD.bound(byNo(1044), s.c.D.docs[EL]);
    s.eq('one gate in Customer orders, passing when it ships, with the requirements', [b.gates.map((g) => [setNameOf(g), g.name, g.orderPasses, g.orderTargets]), b.kpis.length, b.tile.col],
      [[['Customer orders', 'PO-1044 · Bluefin Hydrogen', 'shipped', true]], 6, 'col-rv']);
    s.eq('once only; the orders from before the rule are still offered, never made by themselves', [byNo(1044).tracking.madeOn, byNo(1044).history.slice(-1)[0].what, !!s.ns.ORD.bound(byNo(1043), s.c.D.docs[EL]), s.vals.ord.tab.strip.todo],
      [s.c.D.today, 'Made a tile and 1 gate with 6 targets in Execution, by the rule.', false, '3 open orders aren’t tracked as the rule says.']);
    s.clean('caught up');
  });

  s.step('Execution: Custom tracking for one order: its own choices, then back to the rule (board 3.1)', () => {
    fresh(); addBoard();
    setRule({ layout: 'step', tile: { on: true, boardId: 'BRD-EL-ORD', stages: STG } });
    tab();
    openRow(1043, 'Ridgeline Power');
    const O = () => s.vals.ord.order;
    const Cu = () => s.vals.ord.custom;
    s.eq('by the rule, not tracked yet', [O().trk.ruleText, O().trk.custom, O().trk.state], ['This objective’s rule for Built to order: a gate in each step’s workstream and a tile on Stack builds, made when technical agrees.', false, 'Not tracked yet: it is tracked when technical agrees.']);
    s.check('Custom tracking for this order', true);
    s.eq('its choices, starting from the rule’s', [kinds(), Cu().title, Cu().o.layouts.find((x) => x.on === 'true').label, Cu().startSegs.map((x) => x.label + (x.on === 'true' ? ' *' : ''))], [['ord.order', 'ord.custom'], 'Custom tracking: PO-1043', 'A workstream per step', ['Now', 'When technical agrees *']]);
    s.click('Its own workstream', ED);
    s.click('Now', { within: 'Start' });
    s.eq('what it does', [Cu().effect, Cu().okLabel], ['Makes 3 gates in PO-1043 · Ridgeline Power, with 6 targets on Built and tested and a tile in Stack builds › Customer orders, in Review requirements.', 'Track PO-1043 this way']);
    s.click('Track PO-1043 this way');
    const b = bound();
    s.eq('tracked its own way, before the answer', [b.set.name, b.gates.length, b.tile.col, byNo(1043).tracking.custom, byNo(1043).tracking.rule.layout], ['PO-1043 · Ridgeline Power', 3, 'col-rv', true, 'own']);
    s.eq('the order says so', [O().trk.ruleText, O().trk.custom, O().trk.acts.map((x) => x.label)], ['Custom for this order: its own workstream and a tile on Stack builds, made as soon as the order arrives.', true, ['Change the custom tracking', 'Open on Stage-gates', 'Open on Kanban']]);
    s.c.closeAllSheets(); s.render();
    s.eq('the Tracked column; custom tracking is never “not as the rule says” (the two agreed orders nothing tracks are)', [rowOf(1043).tracked, rowOf(1043).trackedSub, s.vals.ord.tab.strip.todo], ['Its own workstream · tile', 'custom', '2 open orders aren’t tracked as the rule says.']);
    /* unticked: back to the rule, asked first since its gates move */
    openRow(1043, 'Ridgeline Power');
    s.check('Custom tracking for this order', false);
    s.eq('asked first', [kinds(), s.vals.ord.align.title, s.vals.ord.align.okLabel], [['ord.order', 'ord.align'], 'Back to the rule: PO-1043', 'Follow the rule']);
    s.click('Follow the rule');
    const b2 = bound();
    s.eq('back to the rule: a gate in each step’s workstream', [b2.set, b2.gates.map(setNameOf), byNo(1043).tracking.custom, byNo(1043).tracking.rule], [null, ['Orders · Technical agreement', 'Orders · Built and tested', 'Orders · Shipped'], false, undefined]);
    s.clean('custom');
  });

  s.step('Execution: on the kanban, a tile moves as its order’s steps allow (board 3.4)', () => {
    fresh(); addBoard();
    setRule({ layout: 'own', tile: { on: true, boardId: 'BRD-EL-ORD', stages: STG } });
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Record agreement');
    s.c.closeAllSheets(); s.render();
    const tid = bound().tile.id;
    const st = () => byNo(1043).steps.find((x) => x.id === 'build');
    const M = () => s.vals.ord.mark;
    s.eq('the tile in the stage of Built and tested', bound().tile.col, 'col-bd');
    s.click('Kanban', { within: 'Objective sections' });
    s.c.setState({ kb_sel: 'BRD-EL-ORD' }); s.render();
    s.eq('each stage says which order steps it stands for', s.vals.kb.heads.map((h) => h.name + ': ' + h.step), ['Review requirements: Technical agreement', 'Agreed: No order step', 'Build: Built and tested', 'Test: Shipped', 'Shipped: Delivered, Invoiced and Paid']);
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-sh'));
    s.ok(hasToast('PO-1043: Move it one stage at a time.'), 'two stages on: refused');
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-rv'));
    s.ok(hasToast('PO-1043: Technical agreement is reopened on the order.'), 'back into the agreement’s stage: refused');
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-ag'));
    s.eq('into a stage tied to no step: it just moves', [kinds(), bound().tile.col, st().doneOn], [[], 'col-ag', undefined]);
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-ts'));
    s.eq('into Shipped’s stage: Built and tested is marked, after its targets', [kinds(), M().title, M().moveText, M().checkTitle, M().short, M().choices.map((c) => c.label + (c.on ? ' *' : ''))],
      [['ord.mark'], 'Move PO-1043 to Test?', 'Ridgeline Power · moving the tile to Test marks Built and tested done on the order.', 'Built and tested: 0 of 6 targets met', true, ['Keep it in Agreed', 'Mark Built and tested anyway *']]);
    s.click('Mark and move', ED);
    s.eq('with targets not met, a note is needed', s.c.sheet().err, 'Say why it’s marked with 6 targets not met.');
    s.type('~Why', 'Witnessed at Ridgeline on delivery', ED);
    s.click('Mark and move', ED);
    s.eq('marked: its gate passed with the note, the tile in Test', [st().doneOn, st().note, bound().gateOf.build.actualDate, bound().gateOf.build.overrideJustification, bound().tile.col, kinds()],
      [s.c.D.today, 'Witnessed at Ridgeline on delivery', s.c.D.today, 'Marked done on PO-1043: Witnessed at Ridgeline on delivery', 'col-ts', []]);
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-bd'));
    s.eq('back into Built and tested’s stage: asked to reopen it', s.vals.ui.dlg.title, 'Reopen Built and tested on PO-1043?');
    s.click('Reopen', { within: 'Reopen Built and tested on PO-1043?' });
    s.eq('reopened: its gate un-passed, the tile back in Build', [st().doneOn, bound().gateOf.build.actualDate, bound().tile.col], [undefined, null, 'col-bd']);
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-ts'));
    s.check('Keep it in Build', true, ED);
    s.click('Keep it in Build', ED);
    s.eq('kept: nothing changes', [kinds(), st().doneOn, bound().tile.col], [[], undefined, 'col-bd']);
    s.click('PO-1043 · Ridgeline Power', { within: 'kb-tile:' + tid });
    s.type('Stage', 'col-ts', ED);
    s.click('Save tile', ED);
    s.eq('its editor won’t change its stage past what the order allows', s.c.sheet().err, 'This tile follows its order: drag it on the board to mark Built and tested, or do it on the order.');
    s.c.closeAllSheets(); s.render();
    s.clean('kanban');
  });

  s.step('Execution: a step with no stage of its own leaves the tile where it was dropped', () => {
    fresh(); addBoard();
    setRule({ layout: 'own', tile: { on: true, boardId: 'BRD-EL-ORD', stages: { agree: 'col-rv', build: 'col-bd', deliver: 'col-sh' } } });
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Record agreement');
    s.c.closeAllSheets(); s.render();
    const tid = bound().tile.id;
    s.click('Kanban', { within: 'Objective sections' });
    s.c.setState({ kb_sel: 'BRD-EL-ORD' }); s.render();
    s.drag(byK('kb-tile:' + tid), byK('kb-cell:lane-co:col-sh'));
    s.eq('past Shipped, which has no stage, to Delivered’s: Built and tested is marked', [s.c.sheet().kind, s.vals.ord.mark.title], ['ord.mark', 'Move PO-1043 to Shipped?']);
    s.type('~Why', 'Customer witnessed the tests', ED);
    s.click('Mark and move', ED);
    s.eq('marked; Shipped has no stage, so the tile stays where it was dropped', [byNo(1043).steps.find((x) => x.id === 'build').doneOn, bound().tile.col], [s.c.D.today, 'col-sh']);
    s.c.mutate(() => {}, { quiet: true }); s.render();
    s.eq('and stays there at the next change', bound().tile.col, 'col-sh');
    s.clean('dropped');
  });
}

/* ====================================================================== MY PROJECTS */
if (APP === 'mine') {
  s.step('My Projects: Needs you lists the order steps waiting on the person', () => {
    fresh();
    s.eq('Corey: the CTO approves PO-1042', s.vals.ord.needs.rows.map((r) => [r.text, r.why, r.why2, r.due, r.act]), [['Approve technical agreement: PO-1042, Sawtooth H2 Hub', 'Approver in Built to order', 'Not an owner of either objective', 'Due today', 'Review']]);
    s.eq('with the context', [s.vals.ord.needs.rows[0].sub, s.vals.ord.needs.rows[0].dueSub], ['Toru Hayashi answered Oct 12: agree with deviations, ship Dec 11.', 'Oct 13, at risk']);
    /* days later: the date once, in the first line (November 9) */
    s.c.D.today += 6; s.render();
    s.eq('past due: the date once', [s.vals.ord.needs.rows[0].due, s.vals.ord.needs.rows[0].dueSub], ['Was due Oct 13', 'Off track']);
    s.c.D.today -= 6; s.render();
    s.expect('Order steps waiting on your answer, whichever objectives they belong to.');
    fresh('toru@celadyne.com');
    s.eq('Toru: agree PO-1043', s.vals.ord.needs.rows.map((r) => r.text), ['Agree requirements: PO-1043, Ridgeline Power']);
    fresh('maya@celadyne.com');
    s.eq('Maya: nothing, so no panel', [s.vals.ord.needs, s.has('Needs you')], [null, false]);
    s.clean('needs');
  });

  s.step('My Projects: the approver sends back with a note; then approves the next answer', () => {
    fresh();
    s.click('Review: Approve technical agreement: PO-1042, Sawtooth H2 Hub');
    s.eq('the approve sheet over the order', kinds(), ['ord.order', 'ord.approve']);
    s.ok(/You don’t own either objective, so this answer is the only part of the order you can change\.$/.test(s.vals.ord.approve.lede), 'says what he can change');
    s.eq('the order and the answer', [s.vals.ord.approve.lines, s.vals.ord.approve.answer, s.vals.ord.approve.deviations, s.vals.ord.approve.shipOn], ['1 × Tera 25-30-R5', 'Agree with deviations', 'Outlet 28 bar, not 30, as rated.', 'Dec 11, as asked']);
    s.click('Send back to Toru', ZONE('Your answer'));
    s.click('Send back', { within: 'Editor', nth: 0 });
    s.eq('a send-back needs a note', s.c.sheet().err, 'Say what technical should change.');
    s.type('Note optional when approving', 'Check the 30 bar option with the stack team first.', ED);
    s.click('Send back', { within: 'Editor', nth: 0 });
    const o = byNo(1042);
    s.eq('sent back: the answer is history, the order waits on technical', [o.agreement, o.pastAgreements.slice(-1)[0].approval.state, o.sentBack.note], [null, 'sentback', 'Check the 30 bar option with the stack team first.']);
    s.eq('nothing left for Corey', s.vals.ord.needs, null);
    s.c.closeAllSheets(); s.c.setViewer('toru@celadyne.com'); s.render();
    s.eq('Toru answers both again', s.vals.ord.needs.rows.map((r) => r.text).sort(), ['Agree requirements: PO-1042, Sawtooth H2 Hub', 'Agree requirements: PO-1043, Ridgeline Power']);
    s.click('Answer: Agree requirements: PO-1042, Sawtooth H2 Hub');
    s.eq('the answer sheet shows the send-back', [kinds(), s.vals.ord.answer.sentBack], [['ord.order', 'ord.answer'], 'Sent back by Corey Staller: Check the 30 bar option with the stack team first.']);
    s.click('Record agreement');
    s.ok(hasToast('Agreement recorded. Waiting for Corey Staller to approve.'), 'answered');
    s.c.closeAllSheets(); s.c.setViewer('corey@celadyne.com'); s.render();
    s.click('Review: Approve technical agreement: PO-1042, Sawtooth H2 Hub');
    s.click('Approve agreement');
    s.eq('approved', [o.agreement.approval.state, o.agreement.approval.by, s.vals.ord.needs], ['approved', 'corey@celadyne.com', null]);
    s.clean('after the approval');
  });

  s.step('My Projects: each person acts on their own side only', () => {
    fresh('sam@celadyne.com');
    const o = byNo(1041);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].shipments.push({ id: 'sh2', on: Dd.today, lines: [{ lineId: 'l1', qty: 20 }], by: 'erin@celadyne.com' }); }); s.render();
    s.eq('Sam: record delivery of PO-1041', s.vals.ord.needs.rows.map((r) => r.text), ['Record delivery: PO-1041, Tamarack Energy']);
    s.click('Record: Record delivery: PO-1041, Tamarack Energy');
    s.eq('the delivery sheet over the order', kinds(), ['ord.order', 'ord.mark']);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.eq('recorded by Sam', o.acceptance.by, 'sam@celadyne.com');
    s.eq('Sam may change the order; he is no technical owner', [s.vals.ord.order.canChange, s.vals.ord.order.steps[2].acts.length], [true, 0]);
    s.eq('Open in Sales', s.vals.ord.order.openOther.label, 'Open in Sales');
    fresh('toru@celadyne.com');
    s.click('Answer: Agree requirements: PO-1043, Ridgeline Power');
    s.c.closeSheet(); s.render();
    s.eq('Toru: no Change order, no Cancel', [s.vals.ord.order.canChange, s.vals.ord.order.canCancel, s.vals.ord.order.agree.canAnswer], [false, false, true]);
    s.clean('sides');
  });
}

/* ====================================================================== PLANNING */
/* ====================================================================== MY PROJECTS and SALES: the bound gates follow the approval (Patch 2) */
if (APP === 'mine' || APP === 'sales') {
  const EL = 'EXEC-DIV-EL';
  const gateOf = (no, step) => { const b = s.ns.ORD.bound(byNo(no), s.c.D.docs[EL]); return b ? b.gateOf[step] : null; };
  if (APP === 'mine') {
    s.step('My Projects: Toru\'s answer makes the tile and gates; Corey\'s approval there passes the agreement gate', () => {
      fresh('toru@celadyne.com');
      s.click('Answer: Agree requirements: PO-1043, Ridgeline Power');
      s.eq('the same tracking here', [s.vals.ord.answer.hasTrk, s.vals.ord.answer.trk.hasTile, s.vals.ord.answer.trk.gates.map((g) => g.name + ': ' + g.says)],
        [true, false, ['Technical agreement: passes when Corey Staller, CTO approves', 'Built and tested: 6 targets from the requirements', 'Shipped: passes when shipments cover every line']]);
      s.click('Record agreement');
      s.ok(hasToast('Agreement recorded. Waiting for Corey Staller to approve. Made 3 gates with 6 targets in Execution.'), 'made, waiting');
      s.eq('the agreement gate waits for the approval', [!!gateOf(1043, 'agree'), gateOf(1043, 'agree').actualDate], [true, null]);
      s.c.closeAllSheets(); s.c.setViewer('corey@celadyne.com'); s.render();
      s.click('Review: Approve technical agreement: PO-1043, Ridgeline Power');
      s.click('Approve agreement');
      s.eq('approved here: the gate passes at once', gateOf(1043, 'agree').actualDate, s.c.D.today);
      s.clean('approved in My Projects');
    });
  }
  if (APP === 'sales') {
    s.step('Sales: approving there leaves the gates to Execution, which can write them; the order moves on at once', () => {
      fresh();   // Corey
      s.c.mutate((D) => {   // as Execution left it: Toru answered PO-1043 and kept the gates
        const o = Object.values(D.orders.orders).find((x) => x.no === 1043);
        o.agreement = { answer: 'agree', deviations: '', reasons: '', shipOn: o.shipBy, note: '', on: D.today, at: 1, by: 'toru@celadyne.com', customer: null, approval: { state: 'waiting' }, targets: null };
        s.ns.ORD.makeTracking(o, D.docs[EL], { objectiveId: o.deliveringObjectiveId, today: D.today, todayIso: '2026-10-13', who: 'toru@celadyne.com', P: D.portfolio, users: D.roster.users, tile: null });
      }, { quiet: true });
      s.render(); tab();
      openRow(1043, 'Ridgeline Power');
      s.click('Review and approve');
      s.click('Approve agreement');
      const o = byNo(1043);
      s.eq('the order: agreed and approved, on to Built and tested', [o.agreement.approval.state, s.vals.ord.order.sub], ['approved', 'Step 3 of 7: Built and tested · Built to order']);
      s.eq('the gate in Execution\'s document waits for a change there', gateOf(1043, 'agree').actualDate, null);
      s.eq('Sales sees how it is tracked, and changes nothing', [s.vals.ord.order.trk.canCustom, s.vals.ord.order.trk.state, s.vals.ord.order.trk.hasActs], [false, 'Tracked in Execution.', false]);
      s.clean('approved in Sales');
    });
  }
}

if (APP === 'plan') {
  const field = (key) => s.vals.ped.edit.fields.find((f) => f.key === key);
  s.step('Planning: Edit objective shows the box that fits the division', () => {
    fresh();
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-BD-2026Q4-01'); s.render();
    const f = field('orders');
    s.eq('business: Takes orders, ticked', [f.label, f.ord.word, f.ord.on, f.ord.showProducts], ['Customer orders', 'Takes orders', true, false]);
    s.expect('Adds an Orders tab to this objective in Sales. Orders entered there can count toward its key results.');
    s.c.closeAllSheets(); s.render();
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-EL-2026Q4-01'); s.render();
    s.eq('R&D: Delivers orders, with the products and their processes', field('orders').ord.products.map((p) => p.label + (p.on ? ' (ticked)' : '') + ': ' + p.sub), ['HP membrane: Fuel Cell, From stock', 'Tera stack (ticked): Electrolyzer, Built to order', 'Tera system (ticked): Electrolyzer, Built to order']);
    s.expect('When Sales adds an order for one of these products shipping in Q4 2026, this objective is suggested to deliver it.');
    s.check('~Delivers orders', false, ED);
    s.click('Save objective', ED);
    s.eq('unticking waits for its open orders', s.c.sheet().err, 'Move its 3 open orders to another objective first (Change order in Sales, Delivered by).');
    s.clean('edit objective');
  });

  s.step('Planning: tick Delivers orders and a product on another objective; the record gains only that', () => {
    fresh();
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-FC-2026Q4-02'); s.render();
    s.eq('unticked to start', [field('orders').ord.on, field('orders').ord.showProducts], [false, false]);
    s.check('~Delivers orders', true, ED);
    s.check('~HP membrane', true, ED);
    s.click('Save objective', ED);
    const o = s.c.D.portfolio.objectives.find((x) => x.id === 'OBJ-FC-2026Q4-02');
    s.eq('stored', o.orders, { delivers: true, productIds: ['PRD-FC-1'] });
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-FC-2026Q4-03'); s.render();
    s.type('Statement', 'Show a 20% RH polarization-curve gain at 80 °C', ED);
    s.click('Save objective', ED);
    s.ok(!('orders' in s.c.D.portfolio.objectives.find((x) => x.id === 'OBJ-FC-2026Q4-03')), 'an objective saved without the box gets no orders field');
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-FC-2026Q4-02'); s.render();
    s.check('~Delivers orders', false, ED);
    s.click('Save objective', ED);
    s.eq('unticked with no open orders: cleared', s.c.D.portfolio.objectives.find((x) => x.id === 'OBJ-FC-2026Q4-02').orders, null);
  });

  s.step('Planning: Edit product names the order process new orders start with', () => {
    fresh();
    s.ns.PED.open(s.c, s.c.ctx, 'product', 'PRD-FC-1'); s.render();
    const f = field('orderProcessId');
    s.eq('the processes from the Orders document', [f.label, f.v, f.opts.map((o) => o.label)], ['Order process', 'from-stock', ['None', 'Built to order', 'From stock', 'System with site acceptance']]);
    s.type('Order process', 'built-to-order', ED);
    s.click('Save product', ED);
    s.eq('stored', s.c.D.portfolio.products.find((x) => x.id === 'PRD-FC-1').orderProcessId, 'built-to-order');
    s.ns.PED.open(s.c, s.c.ctx, 'product', 'PRD-EL-2'); s.render();
    s.type('Name', 'Tera system skid', ED);
    s.click('Save product', ED);
    s.eq('a product saved as it was keeps its process', s.c.D.portfolio.products.find((x) => x.id === 'PRD-EL-2').orderProcessId, 'built-to-order');
    s.clean('edit product');
  });

  s.step('Planning: Structure tags the objectives that take and deliver orders', () => {
    fresh();
    s.click('Structure');
    const tags = s.els.filter((e) => e.attrs['data-k'] === 'ord-tag').map((e) => textOf(e));
    s.eq('three tags', tags.sort(), ['Delivers orders', 'Delivers orders', 'Takes orders']);
    s.clean('structure');
  });

  s.step('Planning: only the CTO and CEO change the box', () => {
    fresh('toru@celadyne.com');
    s.ns.PED.open(s.c, s.c.ctx, 'objective', 'OBJ-EL-2026Q4-01'); s.render();
    s.eq('a lead can\'t open the editor to change it', sheetKind(), '');
  });
}

/* ====================================================================== Patch 3: Orders as a key-result source
   A key result reads the customer orders (mods/pull's orders mode, RD's orders as a source): board 2.7. "From the
   orders" sits beside "Posted here" and "Pulled from other work" for its leaders, and for the objective's owners when
   it takes or delivers orders. Values are worked out by hand from the five sample orders (today is Tue Oct 13):
     PO-1036  Ridgeline  $3,100   HP membrane  catalog (no agreement)  shipped Oct 2 (asked Oct 5)  paid Oct 9, due Nov 4
     PO-1038  Ridgeline  $8,800   Tera stack   PO Thu Oct 1, agreed Fri Oct 2 (1 working day)
     PO-1041  Tamarack   $12,400  HP membrane  catalog                  shipped 20 of 40 m² Oct 9 (asked Oct 16)
     PO-1042  Sawtooth   $93,000  Tera stack   PO Fri Oct 9, answered Oct 12, the CTO's approval waits (2 working days)
     PO-1043  Ridgeline  $186,000 Tera stack   PO Mon Oct 12, not answered (1 working day) */
const krTab = () => s.click('Key results', { within: 'Objective sections' });
const ktOf = (krId) => { const w = (s.vals.kr.rows || []).find((x) => x.kt && x.kt.key === 'keyResult:' + krId); return w ? w.kt : null; };
const openKR = (krId, label) => { if (!ktOf(krId)) s.click('~' + label); return s; };
const kRow = (krId, name) => ((ktOf(krId) || {}).rows || []).find((r) => r.name === name);
const pb = () => s.vals.pull.build;
const kpisOn = (docKey, krId) => (s.c.D.docs[docKey].kpis || []).filter((k) => k.hostType === 'keyResult' && k.hostId === krId);
/* a measure over the orders, by name, picked where the sheet lists it (November 14, row 7): its track, then its amount
   and stage, or its name in the track's list */
const measure = (label) => {
  const x = pb().measures.find((m) => m.label === label);
  s.ok(!!x, 'a measure named ' + label);
  if (!x) return;
  s.click('~' + x.track, { tag: 'button', within: 'Track' });
  if (x.amount) s.click(x.amount, { tag: 'button', within: 'Amount' });
  if (x.stage) s.click(x.stage, { tag: 'button', within: 'Stage' });
  if (!x.amount) s.click('~' + label, { tag: 'button', within: 'Measure' });
};
const items = () => [].concat(...pb().groups.map((g) => g.items));
const seg = () => s.vals.kpi.tg.pulledSeg;
const owners = (objId, list) => { s.c.mutate((Dd) => { Dd.portfolio.objectives.find((o) => o.id === objId).owner = list; }, { quiet: true }); s.render(); };
const WORK_HINT = 'Pulled readings come from other work: each matching objective, gate, tile or experiment gives one, and the statistic runs over them. Leads, the CTO and the CEO add them.';
const ORD_TAIL = ': what the POs bring in, how much of them is made, shipped and delivered, and whether they keep their dates and get paid. Nobody posts readings for it.';
const ON_TIME = 'Share of shipments on time';

if (APP === 'sales') {
  const KR = 'KR-BD-2026Q4-01-2', KRL = 'KR2 Grow qualified pipeline to $4.5 M', DK = 'BIZ-DIV-BD';
  s.step('Patch 3, Sales: Sam reads the orders on a key result: shipments on time, as board 2.7', () => {
    fresh('sam@celadyne.com'); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.eq('Readings: Posted here, Pulled from other work (he leads the division), From the orders (it takes orders)',
      [s.has('Posted here', ED), s.has('Pulled from other work', ED), s.has('From the orders', ED), seg().hint],
      [true, true, true, WORK_HINT + ' From the orders reads the customer orders this objective takes' + ORD_TAIL]);
    s.click('From the orders', ED);
    s.eq('switched in place', [s.c.state.sheets.length, s.c.sheet().kind, pb().title, pb().isOrders, pb().isWork], [1, 'pull.build', 'Add KPI', true, false]);
    s.eq('Readings: the orders now', pb().srcBtns.map((x) => x.label + ':' + x.on), ['Posted here:false', 'Pulled from other work:false', 'From the orders:true']);
    /* November 14, row 7: what to track first, the orders two ways, then how they go; every measure has its place */
    s.eq('the tracks', pb().trackGroups.map((g) => [g.name, g.items.map((x) => x.label)]), [['The orders, two ways', ['On the POs', 'Delivering them']], ['How they go', ['On time', 'Getting paid', 'Requirements']]]);
    s.eq('every measure in its place: track, amount, stage', pb().measures.map((m) => [m.label, m.track, m.amount, m.stage].filter(Boolean).join(' | ')),
      ['Order value received | On the POs | Order value', 'Orders received | On the POs | Orders', 'Units ordered | On the POs | Units', 'Spec value | On the POs | From the spec',
        'Value made | Delivering them | Order value | Made', 'Value shipped | Delivering them | Order value | Shipped', 'Value delivered | Delivering them | Order value | Delivered',
        'Value invoiced | Delivering them | Order value | Invoiced', 'Cash collected | Delivering them | Order value | Paid', 'Backlog | Delivering them | Order value | Still to ship',
        'Units made | Delivering them | Units | Made', 'Units shipped | Delivering them | Units | Shipped', 'Units delivered | Delivering them | Units | Delivered',
        'Made, from the spec | Delivering them | From the spec | Made', 'Shipped, from the spec | Delivering them | From the spec | Shipped', 'Delivered, from the spec | Delivering them | From the spec | Delivered',
        'Shipments on or before the agreed date | On time', 'Orders complete and on time | On time', 'Working days late | On time', 'Forecast slip | On time', 'Lead time | On time',
        'Orders agreed within N working days | On time', 'Days to agree | On time', 'Invoices paid within terms | Getting paid', 'Days to get paid | Getting paid', 'Amount owed | Getting paid',
        'Amount overdue | Getting paid', 'Requirement reading | Requirements', 'Requirement met | Requirements', 'Worked out from the spec | On the POs | From the spec']);
    s.eq('only the track picked says what it tracks; On time lists its measures, only the one picked says what it reads',
      [pb().trackGroups[1].items.filter((x) => x.on).map((x) => x.label), pb().hasAmount, pb().hasStage, pb().measList.map((m) => m.label), pb().measList.filter((m) => m.on).map((m) => m.label)],
      [['On time'], false, false, ['Shipments on or before the agreed date', 'Orders complete and on time', 'Working days late', 'Forecast slip', 'Lead time', 'Orders agreed within N working days', 'Days to agree'],
        ['Shipments on or before the agreed date']]);
    s.eq('defaults: shipments on time, the orders it takes, this quarter, all products', [pb().measures.filter((m) => m.on).map((m) => m.label), pb().ordCounted.v, pb().ordPeriod.v, pb().ordProduct.v],
      [['Shipments on or before the agreed date'], 'taken', 'current', '']);
    s.eq('Orders counted: what this objective does, or every order', pb().ordCounted.opts.map((x) => x.label), ['Taken by this objective', 'Every order']);
    s.eq('Period', pb().ordPeriod.opts.map((x) => x.label), ['Current (Q4 2026)', 'Next (Q1 2027)', 'Any time', 'Q4 2026 only']);
    s.ok(s.has('What to read', ED) && !s.has('What to pull', ED), 'what it reads, not what it pulls');
    s.eq('Product', pb().ordProduct.opts.map((x) => x.label), ['All products', 'HP membrane', 'Tera stack', 'Tera system']);
    s.ok(!s.has('Pull each', ED) && !s.has('Division', ED) && !s.has('New work that matches joins on its own', ED), 'no work choices');
    s.eq('Now 2 of 2 shipments on time', pb().tiles.map((t) => [t.label, t.value, t.target, t.sentence, t.stWord]), [['Share on time', '100%', '≥ 100%, from the orders', '2 of 2 shipments on time', 'Met']]);
    s.eq('No readings to post', pb().pulledLine, 'The orders this objective takes, this quarter (Q4 2026): 2 shipments counted. No readings to post: the value follows the orders.');
    s.eq('shipments under their orders', pb().groups.map((g) => [g.name, g.items.map((x) => [x.name, x.val, x.text, x.on])]),
      [['PO-1036 · Ridgeline Power', [['Shipment, Oct 2', 'On time', 'counted', true]]], ['PO-1041 · Tamarack Energy', [['Shipment, Oct 9', 'On time', 'counted', true]]]]);
    s.eq('list head', pb().listHead, '2 shipments counted, 2 on time');
    s.eq('the target: left blank, the orders’: every shipment on time (November 13)', pb().tgRows.map((r) => [r.label, r.name, r.dirAuto, r.dirWord, r.target, r.tgtPh, r.unit]), [['Share on time', ON_TIME, true, 'At least', '', '100%', '%']]);
    s.eq('said under the targets', pb().tgHints.map((h) => h.text), ['Share on time: left blank, ≥ 100% from the orders (every shipment on time).']);
    s.clean('orders mode');
    s.click('Add KPI', ED);
    s.ok(!s.c.sheet() && hasToast('KPI added.'), 'added');
    const k = kpisOn(DK, KR).find((x) => x.pull);
    s.eq('saved: what it reads', [k.name, k.statistic, k.direction, k.target, k.unit, k.objectiveId, k.pull.each, k.pull.measure, k.pull.scope, k.pull.follow, k.pull.exclude, k.pull.by, k.pull.n],
      [ON_TIME, 'share', 'up', null, '%', 'OBJ-BD-2026Q4-01', 'shipment', 'shipOnTime', { orders: 'taken', product: '', quarter: 'current', customer: '', process: '' }, true, [], 'sam@celadyne.com', undefined]);
    const r = kRow(KR, ON_TIME);
    s.eq('its row', [r.cur, r.sub, r.crit, r.badges.map((x) => x.label), r.hasMenu, r.menu.map((x) => x.label)], ['100%', '2 of 2 shipments on time', '≥ 100%, from the orders', ['Orders'], true, ['Edit KPI', 'Delete KPI']]);
    s.click('Readings for ' + ON_TIME);
    const d = kRow(KR, ON_TIME).drawer;
    s.eq('its drawer: what it read', [d.statLine, d.cnt, d.tgt, d.rows.map((x) => [x.v, x.when, x.by, x.note])],
      ['Share on time = 100%', '2 shipments counted', 'Target ≥ 100%, from the orders', [['On time', 'PO-1036 · Ridgeline Power', '', 'Shipped Oct 2, held to Oct 5, counted'], ['On time', 'PO-1041 · Tamarack Energy', '', 'Shipped Oct 9, held to Oct 16, counted']]]);
    s.eq('in words', [d.borrowText, d.roNote, d.hint],
      ['Reads whether each shipment went by its date: the orders this objective takes, this quarter (Q4 2026). Cancelled orders don’t count. Its target comes from the orders: every shipment on time.',
        'No readings to post: the value follows the orders. To change what it reads, use Edit KPI in the row’s menu.', 'Read again whenever an order changes.']);
    s.ok(!d.canEdit && !s.has('Add reading'), 'nobody posts readings to it');
    s.clean('the row');
  });

  s.step('Patch 3, Sales: the value follows the orders: a shipment on time, one a day past the agreed date', () => {
    /* Execution ships PO-1043 today (held to its need date, Dec 11), and PO-1038 a day after the Oct 12 it agreed */
    s.c.mutate((Dd) => {
      const o43 = Dd.orders.orders[byNo(1043).id], o38 = Dd.orders.orders[byNo(1038).id];
      o43.shipments.push({ id: 'sh9', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 1 }], by: 'toru@celadyne.com' });
      o38.agreement.shipOn = D('2026-10-12');
      o38.shipments.push({ id: 'sh8', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 4 }], by: 'toru@celadyne.com' });
    }); s.render();
    const r = kRow(KR, ON_TIME);
    s.eq('3 of 4 on time', [r.cur, r.sub, r.score], ['75%', '3 of 4 shipments on time', '75']);
    const d = r.drawer;
    s.eq('the late one last, not counted as on time', d.rows.map((x) => [x.v, x.when, x.note]),
      [['On time', 'PO-1036 · Ridgeline Power', 'Shipped Oct 2, held to Oct 5, counted'], ['On time', 'PO-1041 · Tamarack Energy', 'Shipped Oct 9, held to Oct 16, counted'],
        ['On time', 'PO-1043 · Ridgeline Power', 'Shipped Oct 13, held to Dec 11, counted'], ['1 day late', 'PO-1038 · Ridgeline Power', 'Shipped Oct 13, held to Oct 12']]);
    s.eq('the engine scores the KPI the same way in every app', Math.round(s.ns.RD.pulledValue(kpisOn(DK, KR).find((x) => x.pull), s.c.pullSource())), 75);
    s.click('Readings for ' + ON_TIME);
    s.clean('follows');
  });

  s.step('Patch 3, Sales: order value received, by product and period; agreed in N working days', () => {
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Order value received');
    s.eq('a total in dollars', [pb().statChips.filter((c) => c.on).map((c) => c.label), pb().tgRows.map((r) => [r.label, r.name, r.dir, r.target, r.unit])],
      [['Total'], [['Total', 'Total order value', 'up', '', '$']]]);
    s.type('Total, name', 'Tera orders booked', ED);
    s.eq('five orders this quarter', [pb().tiles[0].value, pb().tiles[0].sentence, pb().listHead], ['$303,300', 'Total of 5 orders', '5 orders counted']);
    s.eq('orders by quarter', pb().groups.map((g) => [g.name, g.items.map((x) => x.name + ' ' + x.val)]),
      [['Q4 2026', ['PO-1036 · Ridgeline Power $3,100', 'PO-1038 · Ridgeline Power $8,800', 'PO-1041 · Tamarack Energy $12,400', 'PO-1042 · Sawtooth H2 Hub $93,000', 'PO-1043 · Ridgeline Power $186,000']]]);
    s.type('Product', 'PRD-EL-1', ED);
    s.eq('Tera stacks only', [pb().tiles[0].value, pb().pulledLine], ['$287,800', 'The orders this objective takes of Tera stack, this quarter (Q4 2026): 3 orders counted. No readings to post: the value follows the orders.']);
    s.type('Period', 'next', ED);
    s.eq('next quarter: nothing yet', [pb().tiles[0].value, pb().noItems, pb().noItemsText, pb().pulledLine],
      ['—', true, 'Nothing matches. Widen the period, the product, the customer or which orders count.', 'The orders this objective takes of Tera stack, next quarter (Q1 2027): nothing matches yet. No readings to post: the value follows the orders.']);
    s.type('Period', 'current', ED);
    s.type('Total, target', '300000', ED);
    s.eq('the target in dollars', pb().tiles[0].target, '≥ $300,000');
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.name === 'Tera orders booked');
    s.eq('saved', [k.statistic, k.target, k.unit, k.pull.each, k.pull.measure, k.pull.scope], ['sum', 300000, '$', 'order', 'booked', { orders: 'taken', product: 'PRD-EL-1', quarter: 'current', customer: '', process: '' }]);
    s.eq('its row', [kRow(KR, 'Tera orders booked').cur, kRow(KR, 'Tera orders booked').crit, kRow(KR, 'Tera orders booked').sub], ['$287,800', '≥ $300,000', 'Total of 3 orders']);
    /* agreed within N working days */
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Orders agreed within N working days');
    s.eq('within 2 working days by default', [pb().hasN, pb().n, pb().nHint], [true, '2', 'From the PO’s arrival to the agreement, its approval included. Weekends don’t count.']);
    const agreed = () => pb().groups[0].items.map((x) => [x.name, x.val, x.text]);
    s.eq('one agreed in time; two still in their two days; catalog orders need none', agreed(), [
      ['PO-1036 · Ridgeline Power', '—', 'No agreement needed'], ['PO-1038 · Ridgeline Power', '1 working day', 'counted'], ['PO-1041 · Tamarack Energy', '—', 'No agreement needed'],
      ['PO-1042 · Sawtooth H2 Hub', '—', 'Answered, the approval waits, 2 working days so far'], ['PO-1043 · Ridgeline Power', '—', 'Not answered yet, 1 working day so far']]);
    s.eq('1 of 1', [pb().tiles[0].label, pb().tiles[0].value, pb().listHead, pb().tgRows[0].name], ['Share agreed in time', '100%', '1 order counted, 1 agreed in time', 'Share of orders agreed in time']);
    s.type('Agreed within working days', '1', ED);
    s.eq('within 1: the one waiting on its approval is late now', [pb().tiles[0].value, agreed()[3]], ['50%', ['PO-1042 · Sawtooth H2 Hub', '2 working days so far', '']]);
    s.type('Agreed within working days', '1.5', ED);
    s.click('Add KPI', ED);
    s.eq('a whole number', s.c.sheet().err, 'Use a whole number of working days, like 2.');
    s.type('Agreed within working days', '1', ED);
    s.check('Leave out PO-1036 · Ridgeline Power', false, ED);
    s.eq('left out by hand', [pb().handOut, items()[0].text], ['1 order left out by hand', 'Left out by hand']);
    s.click('Add KPI', ED);
    const a = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'agreedIn');
    s.eq('saved', [a.name, a.pull.n, a.pull.exclude, a.pull.states], ['Share of orders agreed in time', 1, [byNo(1036).id], ['within']]);
    s.eq('its row', [kRow(KR, a.name).cur, kRow(KR, a.name).sub], ['50%', '1 of 2 orders agreed in time']);
    s.clean('three KPIs');
  });

  s.step('Patch 3, Sales: cash collected and invoices paid within terms follow Sales\' own steps', () => {
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Cash collected');
    s.eq('$3,100 this quarter', [pb().tiles[0].value, pb().groups.map((g) => [g.name, g.items.map((x) => x.name + ' ' + x.val)])], ['$3,100', [['PO-1036 · Ridgeline Power', ['Payment, Oct 9 $3,100']]]]);
    s.click('Add KPI', ED);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Invoices paid within terms');
    s.eq('1 of 1 invoice', [pb().tiles[0].value, pb().tiles[0].sentence, pb().tgRows[0].name], ['100%', '1 of 1 invoice paid within terms', 'Share of invoices paid within terms']);
    s.type('Period', '', ED);
    s.eq('any time: the four not invoiced wait', items().map((x) => x.name + ': ' + (x.val !== '—' ? x.val : x.text)),
      ['PO-1036 · Ridgeline Power: In terms', 'PO-1038 · Ridgeline Power: Not invoiced yet', 'PO-1041 · Tamarack Energy: Not invoiced yet', 'PO-1042 · Sawtooth H2 Hub: Not invoiced yet', 'PO-1043 · Ridgeline Power: Not invoiced yet']);
    s.click('Add KPI', ED);
    /* Sales delivers, invoices and is paid for PO-1041 in the Orders tab: the value follows */
    const o = byNo(1041);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].shipments.push({ id: 'sh2', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 20 }], by: 'erin@celadyne.com' }); }); s.render();
    tab(); openRow(1041, 'Tamarack Energy');
    s.click('Record delivery', { within: '~st-deliver' });
    s.type('Received by', 'Ana Ruiz, Tamarack Energy', ED);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.click('Record invoice', { within: '~st-invoice' });
    s.type('Invoice', 'INV-2026-121', ED);
    s.click('Record invoice', { within: 'Editor', nth: 0 });
    s.click('Record payment', { within: '~st-pay' });
    s.type('Amount', '10,000', ED);
    s.click('Record payment', { within: 'Editor', nth: 0 });
    s.c.closeAllSheets(); s.render();
    krTab(); openKR(KR, KRL);
    const paidK = 'Share of invoices paid within terms';
    s.eq('cash: $13,100; paid within terms: PO-1041 is due Nov 12, so it waits', [kRow(KR, 'Total cash collected').cur, kRow(KR, paidK).cur, kRow(KR, paidK).sub], ['$13,100', '100%', '1 of 1 invoice paid within terms']);
    s.c.mutate((Dd) => { Dd.today = D('2026-11-13'); }, { quiet: true }); s.render();
    s.eq('a day past Nov 12 with $2,400 open: late', [kRow(KR, paidK).cur, kRow(KR, paidK).sub], ['50%', '1 of 2 invoices paid within terms']);
    s.clean('cash');
  });

  s.step('Patch 3, Sales: who may read the orders: an owner who is not a lead, the CTO; an engineer only sees them', () => {
    fresh('priya@celadyne.com'); owners('OBJ-BD-2026Q4-01', ['sam@celadyne.com', 'priya@celadyne.com']); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.eq('an owner, not a lead: the orders only', [s.has('Pulled from other work', ED), s.has('From the orders', ED), seg().hint],
      [false, true, 'From the orders reads the customer orders this objective takes' + ORD_TAIL]);
    s.click('From the orders', ED);
    s.eq('Readings: Posted here or the orders', pb().srcBtns.map((x) => x.label), ['Posted here', 'From the orders']);
    s.click('Posted here', ED);
    s.eq('back to posted', s.c.sheet().kind, 'kpi.target');
    s.click('From the orders', ED);
    measure('Units shipped');
    s.eq('units: 10 and 20 m² of membrane', [pb().tiles[0].value, pb().tgRows[0].name], ['30 units', 'Total units shipped']);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'unitsShipped');
    s.eq('saved by the owner', [k.pull.by, kRow(KR, 'Total units shipped').hasMenu], ['priya@celadyne.com', true]);
    s.click('Actions for Total units shipped');
    s.click('Edit KPI');
    s.eq('she edits it: no Readings choice, the orders mode', [s.c.sheet().kind, pb().title, pb().canPosted, pb().isOrders], ['pull.build', 'Edit KPI', false, true]);
    s.type('Product', 'PRD-FC-1', ED);
    s.click('Save', ED);
    s.eq('saved', kpisOn(DK, KR).find((x) => x.id === k.id).pull.scope.product, 'PRD-FC-1');
    s.clean('owner');
    /* Ken: an engineer who owns nothing here */
    s.c.setViewer('ken@celadyne.com'); s.render();
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.ok(!seg() && !s.has('From the orders', ED) && !s.has('Pulled from other work', ED), 'no Readings choice: posted only');
    s.c.closeAllSheets(); s.render();
    const r = kRow(KR, 'Total units shipped');
    s.eq('the value and what it read; no menu', [r.cur, r.hasMenu, r.nameBtn], ['30 units', false, false]);
    s.click('Readings for Total units shipped');
    s.eq('who changes it', kRow(KR, 'Total units shipped').drawer.roNote,
      'No readings to post: the value follows the orders. Its objective’s owners set what it reads, as do Sam Rivera (lead), Corey Staller (CTO) and Dana Whitcomb (CEO).');
    s.ns.MODS.pull.api.openEdit(s.c, s.c.ctx, kpisOn(DK, KR).find((x) => x.name === 'Total units shipped')); s.render();
    s.ok(hasToast('Its objective’s owners change what it reads, as do Sam Rivera (lead), Corey Staller (CTO) and Dana Whitcomb (CEO).') && !s.c.sheet(), 'and its sheet says so instead of opening');
    s.click('Actions for KR2');
    s.click('Edit key result');
    const kk = s.vals.kr.sheet.kpis.find((x) => x.name === 'Total units shipped');
    s.eq('in the key result sheet: kept, not his to remove', [kk.pulledTag, kk.pulledTitle, kk.canRemove], ['Orders', 'From the customer orders. Its objective’s owners change it, as do leads, the CTO and the CEO.', false]);
    s.clean('engineer');
  });

  s.step('Patch 3, Sales: the key result sheet tags it Orders; duplicating copies it for the owner', () => {
    fresh('priya@celadyne.com'); owners('OBJ-BD-2026Q4-01', ['sam@celadyne.com', 'priya@celadyne.com']); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    s.click('Add KPI', ED);
    s.click('Actions for KR2');
    s.click('Edit key result');
    const kk = s.vals.kr.sheet.kpis.find((x) => x.name === ON_TIME);
    s.eq('listed, tagged Orders, removable by the owner', [kk.pulled, kk.pulledTag, kk.pulledTitle, kk.canToggle, kk.canRemove],
      [true, 'Orders', 'From the customer orders. Change it with Edit KPI in the key result’s KPI table.', false, true]);
    s.c.closeAllSheets(); s.render();
    const n0 = kpisOn(DK, KR).length;
    s.click('Actions for KR2');
    s.click('Duplicate');
    const copy = s.c.D.docs[DK].keyResults.find((x) => /\(copy\)$/.test(x.statement));
    s.eq('its KPIs come too, the orders one with it', kpisOn(DK, copy.id).map((x) => x.name), kpisOn(DK, KR).slice(0, n0).map((x) => x.name));
    s.ok(hasToast('Key result duplicated.'), 'nothing left behind');
    s.clean('kr sheet');
  });

  s.step('Patch 3, Sales: the Overview says what it reads; read-only only reads', () => {
    fresh('sam@celadyne.com'); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    s.click('Add KPI', ED);
    s.click('Overview', { within: 'Objective sections' });
    if (s.has('Expand all', { within: 'review' })) s.click('Expand all', { within: 'review' });
    const it = s.ns.MODS.review.api.items(s.c, s.c.ctx).find((x) => x.id === KR);
    s.ok(!!it, 'the key result is reviewed');
    const rows2 = () => [].concat(...s.vals.review.groups.map((g) => g.rows || []));
    s.eq('its note', (rows2().find((r) => r.name === ON_TIME) || {}).note, 'From the orders: 2 of 2 shipments on time.');
    s.c.setState({ ro: true }); s.render(); krTab(); openKR(KR, KRL);
    s.eq('read-only: no menu', kRow(KR, ON_TIME).hasMenu, false);
    s.ok(!s.has('Add KPI', { within: 'kpi-t:keyResult:' + KR }), 'no Add KPI either');
    s.clean('overview');
  });
}

if (APP === 'exec') {
  const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover', DK = 'EXEC-DIV-EL', AG = 'Share of orders agreed in time';
  s.step('Patch 3, Execution: Toru reads the orders his objective delivers; the approval moves it', () => {
    fresh('toru@celadyne.com'); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.eq('a lead whose objective delivers orders', [s.has('Pulled from other work', ED), s.has('From the orders', ED), seg().hint],
      [true, true, WORK_HINT + ' From the orders reads the customer orders this objective delivers' + ORD_TAIL]);
    s.click('From the orders', ED);
    s.eq('counted: the orders it delivers', [pb().ordCounted.v, pb().ordCounted.opts.map((x) => x.label)], ['delivered', ['Delivered by this objective', 'Every order']]);
    s.eq('nothing shipped yet', [pb().tiles[0].value, pb().tiles[0].sentence, pb().tiles[0].stWord, pb().noItems], ['—', 'No shipments yet', 'Nothing to pull yet', true]);
    measure('Orders agreed within N working days');
    s.eq('PO-1038 agreed in a day; PO-1042 waits on the CTO; PO-1043 is in its two days', pb().groups[0].items.map((x) => [x.name, x.val, x.text]),
      [['PO-1038 · Ridgeline Power', '1 working day', 'counted'], ['PO-1042 · Sawtooth H2 Hub', '—', 'Answered, the approval waits, 2 working days so far'], ['PO-1043 · Ridgeline Power', '—', 'Not answered yet, 1 working day so far']]);
    s.click('Add KPI', ED);
    s.eq('its row', [kRow(KR, AG).cur, kRow(KR, AG).sub, kRow(KR, AG).badges.map((x) => x.label)], ['100%', '1 of 1 order agreed in time', ['Orders']]);
    s.click(AG, { within: 'kpi-t:keyResult:' + KR, tag: 'button' });
    s.eq('the name opens it for a lead', [pb().title, pb().isOrders, pb().ordCounted.v], ['Edit KPI', true, 'delivered']);
    s.type('Agreed within working days', '1', ED);
    s.click('Save', ED);
    s.eq('saved', kpisOn(DK, KR).find((x) => x.name === AG).pull.n, 1);
    /* the CTO approves PO-1042 today: agreed in 2 working days, one more than 1 */
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1042).id].agreement.approval = { state: 'approved', on: D('2026-10-13'), by: 'corey@celadyne.com' }; }); s.render();
    s.eq('1 of 2 now', [kRow(KR, AG).cur, kRow(KR, AG).sub], ['50%', '1 of 2 orders agreed in time']);
    s.click('Readings for ' + AG);
    s.eq('the approval dates it', kRow(KR, AG).drawer.rows.map((x) => [x.v, x.when, x.note]),
      [['1 working day', 'PO-1038 · Ridgeline Power', 'Agreed Oct 2, counted'], ['2 working days', 'PO-1042 · Sawtooth H2 Hub', 'Agreed Oct 13'], ['—', 'PO-1043 · Ridgeline Power', 'Not answered yet, 1 working day so far']]);
    s.clean('exec');
  });

  s.step('Patch 3, Execution: an owner who is not a lead reads the Fuel Cell shipments; a stage-gate target never does', () => {
    fresh('priya@celadyne.com'); owners('OBJ-FC-2026Q4-01', ['erin@celadyne.com', 'priya@celadyne.com']);
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render(); krTab();
    const KF = 'KR-FC-2026Q4-01-1';
    openKR(KF, 'KR1 Hold thickness variation');
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KF });
    s.eq('the orders only, for the orders it delivers', [s.has('Pulled from other work', ED), s.has('From the orders', ED), seg().hint],
      [false, true, 'From the orders reads the customer orders this objective delivers' + ORD_TAIL]);
    s.type('Name', 'Membrane shipments on time', ED);
    s.click('From the orders', ED);
    s.eq('2 of 2 membrane shipments on time, under the name she typed', [pb().tiles[0].value, pb().tiles[0].sentence, pb().tgRows[0].name], ['100%', '2 of 2 shipments on time', 'Membrane shipments on time']);
    s.click('Add KPI', ED);
    s.eq('added by the owner', kpisOn('EXEC-DIV-FC', KF).filter((x) => x.pull).map((x) => [x.name, x.pull.by]), [['Membrane shipments on time', 'priya@celadyne.com']]);
    s.click('Stage-gates', { within: 'Objective sections' });
    const G = 'SG-FC-2026Q4-01-3';
    s.c.setState({ gates_open: Object.assign({}, s.c.state.gates_open || {}, { [G]: true }) }); s.render();
    s.click('Add target', { within: 'gate-' + G });
    s.eq('a gate target: no orders, and she leads nothing', [s.c.sheet().kind, seg()], ['kpi.target', null]);
    s.c.closeAllSheets(); s.c.setViewer('erin@celadyne.com'); s.render();
    s.click('Add target', { within: 'gate-' + G });
    s.eq('its lead: other work only', [seg().hasWork, seg().hasOrders, s.has('From the orders', ED)], [true, false, false]);
    s.clean('fc');
  });
}

if (APP === 'mine') {
  s.step('Patch 3, My Projects: a key result reading the orders shows the same value', () => {
    fresh('sam@celadyne.com');
    s.c.mutate((Dd) => {
      Dd.docs['BIZ-DIV-BD'].kpis.push({ id: 'KPI-BD-2026Q4-01-90', objectiveId: 'OBJ-BD-2026Q4-01', hostType: 'keyResult', hostId: 'KR-BD-2026Q4-01-2', groupId: null, isDefiner: true,
        name: 'Order value received', targetType: 'statistical', statistic: 'sum', direction: 'up', target: 300000, unit: '$',
        pull: { v: 1, each: 'order', measure: 'booked', states: [], window: 'd30', scope: { orders: 'taken', product: '', quarter: 'current' }, follow: true, exclude: [], by: 'sam@celadyne.com', at: 1 } });
    }, { quiet: true }); s.render();
    const k = s.c.D.docs['BIZ-DIV-BD'].kpis.find((x) => x.id === 'KPI-BD-2026Q4-01-90');
    s.eq('$303,300 from the five orders', s.ns.PULL.result(s.c, k).value, 303300);
    s.eq('the key result scores it with the posted KPI beside it', Math.round(s.ns.RD.kpiScore(k, s.ns.RD.pulledValue(k, s.c.pullSource()))), 100);
    s.clean('mine');
  });
}

/* ====================================================================== custom items, line notes, requirements on
   chosen lines, ASAP (November 9, after Patch 3). Two membrane rolls of the same product with different compositions,
   one thickness matched on every line, and a custom stack made to order; ASAP, so no date. */
const RQ = (n, name) => ({ within: 'Requirement ' + n + ': ' + name });
function fillMixed() {
  s.click('Add order');
  s.type('Customer', 'Ridgeline Power', ED);
  s.type('Line 1 product', 'PRD-FC-1', ED); s.type('Line 1 quantity', '40', ED); s.type('Line 1 unit', 'm²', ED); s.type('Line 1 unit price', '310', ED);
  s.type('Line 1 notes', 'Composition A: 30% ionomer. Rolls of 20 m².', ED);
  s.click('Add product', ED);
  s.type('Line 2 product', 'PRD-FC-1', ED); s.type('Line 2 quantity', '25', ED); s.type('Line 2 unit', 'm²', ED); s.type('Line 2 unit price', '340', ED);
  s.type('Line 2 notes', 'Composition B: 35% ionomer.', ED);
  s.click('Add custom item', ED);
  s.type('Line 3 custom item', '32-cell stack, custom manifold', ED); s.type('Line 3 unit price', '120,000', ED);
  s.type('Line 3 notes', 'Manifold per drawing RP-M-12 rev B', ED);
  s.click('ASAP', ZONE('How firm is the date'));
  s.click('Add requirement'); s.click('~Dimension A size');
  s.type('Name', 'Thickness', RQ(1, 'Dimension'));
  s.type('Nominal', '50', RQ(1, 'Thickness')); s.type('Tolerance, ±', '2', RQ(1, 'Thickness')); s.type('Unit', 'µm', RQ(1, 'Thickness'));
  s.click('Add requirement'); s.click('~KPI A measured value');
  s.type('Name', 'Ionomer content', RQ(2, 'KPI'));
  s.type('Target', '30', RQ(2, 'Ionomer content')); s.type('Unit', '%', RQ(2, 'Ionomer content'));
  s.click('Some lines', RQ(2, 'Ionomer content'));
  s.check('~Line 1: HP membrane', true, RQ(2, 'Ionomer content'));
  s.click('Add requirement'); s.click('~KPI A measured value');
  s.type('Name', 'Ionomer content', RQ(3, 'KPI'));
  s.type('Target', '35', RQ(3, 'Ionomer content')); s.type('Unit', '%', RQ(3, 'Ionomer content'));
  s.click('Some lines', RQ(3, 'Ionomer content'));
  s.check('~Line 2: HP membrane', true, RQ(3, 'Ionomer content'));
}

if (APP === 'sales') {
  s.step('Sales: a custom item and a note on each line; ASAP; a requirement on every line or on the lines picked', () => {
    fresh('sam@celadyne.com'); tab();
    s.click('Add order');
    const L = () => s.vals.ord.add.lines;
    s.eq('a new line asks for a product; Custom item is the last choice', [L()[0].product, L()[0].prodOpts.map((x) => x.label)], ['', ['Choose a product', 'HP membrane', 'Tera stack', 'Tera system', 'Custom item']]);
    s.type('Customer', 'Ridgeline Power', ED);
    s.click('Add order', ED);
    s.eq('a line needs a product', s.c.sheet().err, 'Line 1 needs a product, or make it a custom item.');
    s.c.closeAllSheets(); s.render();
    fillMixed();
    s.eq('three numbered lines: two membranes, a custom item', [L().map((l) => [l.n, l.product, l.isItem, l.note]), s.vals.ord.add.total],
      [[['1', 'PRD-FC-1', false, 'Composition A: 30% ionomer. Rolls of 20 m².'], ['2', 'PRD-FC-1', false, 'Composition B: 35% ionomer.'], ['3', '__custom', true, 'Manifold per drawing RP-M-12 rev B']], '$140,900']);
    s.eq('a custom item is made to order: Built to order, and why', [s.c.draft().processId, s.vals.ord.add.procHint], ['built-to-order', 'Built to order: a custom item is made to order.']);
    s.eq('ASAP: no date, and what it means', [s.vals.ord.add.shipOff, s.vals.ord.add.shipBy, s.vals.ord.add.shipHint, s.vals.ord.add.firmWords],
      [true, '', 'None for ASAP: technical proposes one.', 'ASAP: Ridgeline Power wants it as soon as it can ship, with no date. Technical proposes the earliest date when they agree, and a slip past it makes the order at risk.']);
    s.eq('the requirements and their lines', s.vals.ord.add.reqs.map((q) => [q.name, q.scope, q.target, q.on]),
      [['Thickness', '', '50 ± 2 µm', 'Every unit, 66'], ['Ionomer content', 'Line 1', '≥ 30%', 'Latest reading'], ['Ionomer content', 'Line 2', '≥ 35%', 'Latest reading']]);
    s.eq('the last one added is open', s.vals.ord.add.reqs.map((q) => q.open), [false, false, true]);
    s.eq('Applies to: the lines, the second one picked', s.vals.ord.add.reqs[2].lineChoices.map((c) => [c.label, c.on]),
      [['Line 1: HP membrane, 40 m²', false], ['Line 2: HP membrane, 25 m²', true], ['Line 3: 1 × 32-cell stack, custom manifold', false]]);
    /* a line removed takes itself off the requirements that named it */
    s.click('Add product', ED);
    s.type('Line 4 product', 'PRD-FC-1', ED); s.type('Line 4 quantity', '5', ED);
    s.check('~Line 4:', true, RQ(3, 'Ionomer content'));
    s.check('~Line 2: HP membrane', false, RQ(3, 'Ionomer content'));
    s.click('Remove Line 4', ED);
    s.eq('its only line gone: it applies to no line', s.vals.ord.add.reqs[2].scope, 'No line picked yet');
    s.click('Add order', ED);
    s.eq('and says so', s.c.sheet().err, 'Requirement 3 (Ionomer content) applies to no line: pick its lines, or All lines.');
    s.check('~Line 2: HP membrane', true, RQ(3, 'Ionomer content'));
    s.clean('the mixed order');
    s.click('Add order', ED);
    s.ok(hasToast('PO-1044 added. Serial number CT-1. Erin is asked to agree by Oct 15.'), 'added: the custom stack named, the membrane by area none');
    const o = byNo(1044);
    s.eq('stored: a custom item, notes, ASAP with no date', [o.lines.map((l) => [l.productId, !!l.custom, l.desc, l.note]), o.firmness, o.shipBy, o.processId],
      [[['PRD-FC-1', false, '', 'Composition A: 30% ionomer. Rolls of 20 m².'], ['PRD-FC-1', false, '', 'Composition B: 35% ionomer.'], ['', true, '32-cell stack, custom manifold', 'Manifold per drawing RP-M-12 rev B']], 'asap', null, 'built-to-order']);
    s.eq('stored: the requirements\' lines', o.requirements.map((q) => [q.name, q.lineIds]), [['Thickness', undefined], ['Ionomer content', [o.lines[0].id]], ['Ionomer content', [o.lines[1].id]]]);
    openRow(1044, 'Ridgeline Power');
    s.eq('the order: numbered lines, the custom item, the notes', s.vals.ord.order.lines.map((l) => [l.n, l.name, l.sub, l.note]),
      [['1', 'HP membrane', '', 'Composition A: 30% ionomer. Rolls of 20 m².'], ['2', 'HP membrane', '', 'Composition B: 35% ionomer.'], ['3', '32-cell stack, custom manifold', 'Custom item', 'Manifold per drawing RP-M-12 rev B']]);
    s.eq('the order: each requirement\'s lines', s.vals.ord.order.reqs.map((q) => [q.name, q.scope]), [['Thickness', ''], ['Ionomer content', 'Line 1'], ['Ionomer content', 'Line 2']]);
    s.eq('the order: ASAP', s.vals.ord.order.facts.find((f) => f.label === 'Ship by').value, 'ASAP');
    s.clean('the order');
  });

  s.step('Sales: a note changed after agreement doesn\'t reopen it; another custom item or other lines for a requirement do', () => {
    fresh('sam@celadyne.com');
    const o = byNo(1038);
    s.c.mutate((Dd) => { const x = Dd.orders.orders[o.id]; x.lines.push({ id: 'lc', custom: true, desc: 'Spare end plate, custom', qty: 1, unitPrice: 900 }); x.requirements = [{ id: 'rq-x', type: 'passfail', name: 'Leak test', criterion: '', on: 'each', lineIds: ['l1'] }]; }); s.render();
    tab(); openRow(1038, 'Ridgeline Power');
    s.click('Change order');
    s.type('Line 2 notes', 'Ship with the stacks', ED);
    s.eq('a note alone: agreement stands', s.vals.ord.add.ask, 'Lines, quantities, the spec, the ship date and requirements reopen Technical agreement when changed after it.');
    s.click('Save changes', ED);
    s.ok(hasToast('PO-1038 changed.'), 'saved without reopening');
    s.eq('the history names the note', byNo(1038).history.slice(-1)[0].what, 'Changed: line notes');
    s.eq('still agreed', !!byNo(1038).agreement, true);
    openRow(1038, 'Ridgeline Power');
    s.click('Change order');
    s.click('Edit Leak test');
    s.check('~Line 2: 1 × Spare end plate', true, RQ(1, 'Leak test'));
    s.click('Save changes', ED);
    s.ok(hasToast('PO-1038 changed. Technical agreement reopened.'), 'other lines for a requirement reopen it');
    s.clean('change');
  });
}

if (APP === 'exec') {
  s.step('Execution: technical reads each line with its note, the custom item, ASAP, and which line each requirement is on', () => {
    fresh('toru@celadyne.com');
    const o0 = byNo(1043);
    /* Sales' order as Sales saves it, the way a poll brings it in */
    s.c.mutate((Dd) => {
      const x = Dd.orders.orders[o0.id];
      x.firmness = 'asap'; x.shipBy = null;
      x.lines = [{ id: 'l1', productId: 'PRD-EL-1', modelId: 'MDL-EL-1-1', qty: 2, unitPrice: 93000, note: 'Stack 2 with a spare MEA set' }, { id: 'l2', custom: true, desc: '32-cell stack, custom manifold', qty: 1, unitPrice: 120000, note: 'Manifold per drawing RP-M-12 rev B' }];
      x.requirements = [{ id: 'rq-h', type: 'dim', name: 'Stack height', spec: 'tol', nominal: 820, tol: 3, unit: 'mm' }, { id: 'rq-l', type: 'passfail', name: 'Leak test at 30 bar', criterion: '', on: 'each', lineIds: ['l2'] }];
    }); s.render();
    tab();
    s.eq('the Orders tab says ASAP', rowOf(1043).sub, '2 × Tera 25-30-R5, 1 × 32-cell stack, custom manifold · ASAP · Built to order');
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'ord-agree' });
    const A = () => s.vals.ord.answer;
    s.eq('each line, numbered, with its note; the custom item marked', A().lineList.map((l) => [l.n, l.text, l.custom, l.note]),
      [['1', '2 × Tera 25-30-R5', false, 'Stack 2 with a spare MEA set'], ['2', '1 × 32-cell stack, custom manifold', true, 'Manifold per drawing RP-M-12 rev B']]);
    s.eq('which line a requirement is on', A().reqs, 'Stack height 820 ± 3 mm, Leak test at 30 bar (line 2).');
    s.eq('ASAP: propose the earliest date', A().shipHint, 'ASAP: propose the earliest date you can ship. A slip past it makes the order at risk.');
    s.type('~Agreed ship date', '2026-12-11', ED);
    s.click('Record agreement', ED);
    const x = byNo(1043);
    s.eq('agreed: the date technical proposed is the one it is held to', [x.agreement.shipOn, s.ns.ORD.committedShip(x)], [D('2026-12-11'), D('2026-12-11')]);
    const doc = s.c.D.docs['EXEC-DIV-EL'];
    const tg = doc.kpis.filter((k) => k.orderId === x.id).map((k) => [k.name, k.readCount == null ? null : k.readCount]);
    s.eq('the gate\'s targets: the height on every stack, the leak test named for its line', tg, [['Stack height', 3], ['Leak test at 30 bar · line 2', null]]);
    s.clean('answer');
  });
}

/* ====================================================================== a dimension's sizes (November 10): a single
   size, length and width, or length, width and thickness. Each size becomes its own KPI on Built and tested, named
   "<requirement> - <size>": the average reading within its tolerance (at most and at least keep the largest and
   smallest reading). A membrane on the Tera stack: Product spec rates its thickness 90 µm. */
const SIZES = { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, tol: 1, unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } };
if (APP === 'sales') {
  s.step('Sales: a dimension as length / width / thickness: a row per size with its own unit, checked size by size', () => {
    fresh(); tab();
    s.click('Add order');
    s.type('Customer', 'Bluefin Hydrogen', ED);
    s.type('Line 1 product', 'PRD-EL-1', ED); s.type('Line 1 model', 'MDL-EL-1-1', ED); s.type('Line 1 quantity', '2', ED); s.type('Line 1 unit price', '93,000', ED);
    s.type('~Desired ship date', '2026-12-18', ED);
    s.click('Add requirement'); s.click('~Dimension A size');
    s.type('Name', 'Membrane', RQ(1, 'Dimension'));
    s.type('Nominal', '300', RQ(1, 'Membrane')); s.type('Tolerance, ±', '1', RQ(1, 'Membrane')); s.type('Unit', 'mm', RQ(1, 'Membrane'));
    const Q = () => s.vals.ord.add.reqs[0];
    const picked = () => Q().shapeSegs.filter((x) => x.on === 'true').map((x) => x.label);
    s.eq('a single size by default: one KPI', [picked(), Q().axes, Q().dimSays], [['Single dimension'], [], 'Becomes one KPI on Built and tested: the average reading within 299 to 301 mm.']);
    s.click('Length / width / thickness', ZONE('Dimensions'));
    s.eq('the single size becomes the length; the width and thickness to fill', [picked(), Q().axes.map((a) => [a.label, a.vNominal, a.vTol, a.vUnit, a.uHint])],
      [['Length / width / thickness'], [['Length', '300', '1', 'mm', 'mm'], ['Width', '', '', '', 'mm'], ['Thickness', '', '', '', 'µm']]]);
    s.type('Width nominal', '200', RQ(1, 'Membrane')); s.type('Width unit', 'mm', RQ(1, 'Membrane'));
    s.type('Thickness nominal', '50', RQ(1, 'Membrane')); s.type('Thickness tolerance, ±', '2', RQ(1, 'Membrane')); s.type('Thickness unit', 'µm', RQ(1, 'Membrane'));
    s.click('Add order', ED);
    s.eq('each size needs its tolerance', s.c.sheet().err, 'Requirement 1 (Membrane) needs a tolerance for its width.');
    s.type('Width tolerance, ±', '1', RQ(1, 'Membrane'));
    s.expect('Becomes 3 KPIs on Built and tested, one per size: Membrane - Length, Membrane - Width and Membrane - Thickness, each the average reading within its tolerance.');
    s.eq('the table: each size, and the spec size by size (the stack\'s membrane is 90 µm)', [Q().target, Q().spec, Q().specCls], ['L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm', 'L No value · W No value · T 90 µm', 'tx-bad']);
    s.eq('a line per size in the Target and Product spec cells, the thickness marked', [Q().targetLines.map((t) => t.text), Q().specLines.map((t) => [t.text, t.cls])],
      [['L 300 ± 1 mm', 'W 200 ± 1 mm', 'T 50 ± 2 µm'], [['L No value', 'faint'], ['W No value', 'faint'], ['T 90 µm', 'tx-bad']]]);
    s.eq('the Product spec check names the size', s.vals.ord.add.specWords, 'Product spec: 0 of the 3 measured values are within the Tera 25-30-R5’s spec. Membrane - Thickness is rated 90 µm; the order asks for 50 ± 2 µm. 2 have no spec value to check against.');
    s.click('Length / width', ZONE('Dimensions'));
    s.eq('length and width: two rows, two KPIs', [Q().axes.map((a) => a.label), Q().target, Q().dimSays],
      [['Length', 'Width'], 'L 300 ± 1 mm × W 200 ± 1 mm', 'Becomes 2 KPIs on Built and tested, one per size: Membrane - Length and Membrane - Width, each the average reading within its tolerance.']);
    s.click('Length / width / thickness', ZONE('Dimensions'));
    s.eq('the thickness kept while the sheet is open', Q().axes.map((a) => a.vNominal), ['300', '200', '50']);
    s.click('At most', RQ(1, 'Membrane'));
    s.eq('at most: a limit per size, the largest reading', [Q().axCls, Q().dimSays], ['ord-axes one', 'Becomes 3 KPIs on Built and tested, one per size: Membrane - Length, Membrane - Width and Membrane - Thickness, each the largest reading at most its limit.']);
    s.click('± tolerance', RQ(1, 'Membrane'));
    /* started as length and width, then made a single size: the length becomes it */
    s.click('Add requirement'); s.click('~Dimension A size');
    s.type('Name', 'Frame', RQ(2, 'Dimension'));
    s.click('Length / width', RQ(2, 'Frame'));
    s.type('Length nominal', '400', RQ(2, 'Frame')); s.type('Length tolerance, ±', '2', RQ(2, 'Frame')); s.type('Length unit', 'mm', RQ(2, 'Frame'));
    s.click('Single dimension', RQ(2, 'Frame'));
    s.eq('back to a single size: the length becomes it', [s.vals.ord.add.reqs[1].target, s.vals.ord.add.reqs[1].isAxes], ['400 ± 2 mm', false]);
    s.click('Remove Frame');
    s.clean('the sizes');
    s.click('Add order', ED);
    const o = byNo(1044);
    const q = o.requirements[0];
    s.eq('stored: the shape, and each size with its own unit', [q.type, q.shape, q.spec, q.axes, 'nominal' in q, 'unit' in q], ['dim', 'lwt', 'tol', SIZES, false, false]);
    openRow(1044, 'Bluefin Hydrogen');
    s.eq('the order reads each size, a line each', s.vals.ord.order.reqs.map((x) => [x.name, x.target, x.targetLines.map((t) => t.text), x.specLines.map((t) => t.text)]),
      [['Membrane', 'L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm', ['L 300 ± 1 mm', 'W 200 ± 1 mm', 'T 50 ± 2 µm'], ['L No value', 'W No value', 'T 90 µm']]]);
    /* agreed (as a poll brings it in), then a size changed: agreement reopens */
    s.c.mutate((Dd) => { const x = Dd.orders.orders[o.id]; x.agreement = { answer: 'agree', deviations: '', shipOn: x.shipBy, on: s.c.D.today, by: 'toru@celadyne.com', customer: null, approval: null, targets: null }; }); s.render();
    s.click('Change order');
    s.click('Edit Membrane');
    s.eq('reopened: the shape and each size as stored', [picked(), Q().axes.map((a) => [a.label, a.vNominal, a.vTol, a.vUnit])],
      [['Length / width / thickness'], [['Length', '300', '1', 'mm'], ['Width', '200', '1', 'mm'], ['Thickness', '50', '2', 'µm']]]);
    s.type('Thickness tolerance, ±', '3', RQ(1, 'Membrane'));
    s.eq('another thickness reopens agreement', s.vals.ord.add.ask, 'This change reopens Technical agreement: technical answers again. The earlier answer stays in the history.');
    s.click('Save changes', ED);
    s.ok(hasToast('PO-1044 changed. Technical agreement reopened.'), 'reopened');
    s.eq('stored: the thickness at ± 3', [byNo(1044).requirements[0].axes.T, byNo(1044).agreement], [{ nominal: 50, tol: 3, unit: 'µm' }, null]);
    s.clean('changed');
  });
}

if (APP === 'exec') {
  s.step('Execution: three sizes become three KPIs on Built and tested, one per size; a deviation on one size', () => {
    fresh();
    const o0 = byNo(1043);
    s.c.mutate((Dd) => { Dd.orders.orders[o0.id].requirements = [{ id: 'rq-m', type: 'dim', name: 'Membrane', shape: 'lwt', spec: 'tol', axes: JSON.parse(JSON.stringify(SIZES)) }]; }); s.render();
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    const A = () => s.vals.ord.answer;
    s.eq('three targets on Built and tested', A().trk.gates[1].says, '3 targets from the requirements');
    s.click('Agree with deviations', ZONE('Answer'));
    s.eq('each size\'s values, as asked, under the size', A().devReqs.map((q) => [q.name, q.asked, q.fields.length, q.sizes.map((z) => z.label + ': ' + z.fields.map((f) => f.label + ' ' + f.v).join(', ')).join('; '), q.says]),
      [['Membrane', 'Asked L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm', 0, 'Length: Nominal 300, Tolerance, ± 1; Width: Nominal 200, Tolerance, ± 1; Thickness: Nominal 50, Tolerance, ± 2', 'As asked']]);
    s.type('Membrane: thickness, ±', '3', ED);
    s.eq('the thickness as agreed, the rest as asked: only the size that changed is named', [A().devReqs[0].says, A().trk.gates[1].says],
      ['Agreed T 50 ± 3 µm', '3 targets from the requirements, Membrane - Thickness at 50 ± 3 µm as agreed']);
    s.click('Record agreement');
    s.ok(hasToast('Agreement recorded. Sales is asked to confirm the deviation with Ridgeline Power. Made 3 gates with 3 targets in Execution.'), 'made');
    const o = byNo(1043);
    s.eq('the deviation, for Sales; every size as agreed', [o.agreement.deviations, o.agreement.targets],
      ['Membrane - Thickness 50 ± 3 µm, not 50 ± 2 µm', { 'rq-m': { axes: { L: SIZES.L, W: SIZES.W, T: { nominal: 50, tol: 3, unit: 'µm' } } } }]);
    s.eq('the order: asked, and the size agreed', [s.vals.ord.order.reqs[0].targetLines.map((t) => t.text), s.vals.ord.order.reqs[0].agreed], [['L 300 ± 1 mm', 'W 200 ± 1 mm', 'T 50 ± 2 µm'], 'Agreed T 50 ± 3 µm']);
    const ks = () => s.c.D.docs['EXEC-DIV-EL'].kpis.filter((k) => k.orderId === o.id);
    s.eq('one KPI per size, "Membrane - Length": the average within its tolerance, the thickness as agreed', ks().map((k) => [k.name, k.statistic, k.direction, k.target, k.unit, k.readCount, k.orderPart]), [
      ['Membrane - Length', 'average', 'range', { lo: 299, hi: 301 }, 'mm', 2, 'L'], ['Membrane - Width', 'average', 'range', { lo: 199, hi: 201 }, 'mm', 2, 'W'], ['Membrane - Thickness', 'average', 'range', { lo: 47, hi: 53 }, 'µm', 2, 'T']]);
    /* Sales drops the thickness (a poll brings it in, agreement reopened); the next answer follows it */
    const ids = ks().map((k) => k.id);
    s.c.closeAllSheets();
    s.c.mutate((Dd) => { const x = Dd.orders.orders[o.id]; x.pastAgreements = (x.pastAgreements || []).concat([x.agreement]); x.agreement = null; x.requirements[0].shape = 'lw'; delete x.requirements[0].axes.T; }); s.render();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Record agreement');
    s.ok(hasToast('Agreement recorded. Its gates and targets follow this answer.'), 'the gates follow');
    s.eq('the length and width kept, the thickness gone', ks().map((k) => [k.id, k.name, k.target]), [[ids[0], 'Membrane - Length', { lo: 299, hi: 301 }], [ids[1], 'Membrane - Width', { lo: 199, hi: 201 }]]);
    s.clean('three sizes');
  });
}

/* ====================================================================== area and volume (November 12): a dimension of
   sizes can also be checked as each unit's area (L × W) and, with a thickness, its volume (L × W × T). Ticked under the
   sizes; the target is the sizes' limits multiplied (their nominals give its nominal), in the length's unit squared or
   cubed unless another is picked; each unit's readings are the nth reading of each size multiplied. Nobody posts them. */
const CALC = { A: '', V: 'cm³' };
if (APP === 'sales') {
  s.step('November 12, Sales: area and volume ticked under the sizes, worked out from them, in the unit picked', () => {
    fresh(); tab();
    s.click('Add order');
    s.type('Customer', 'Bluefin Hydrogen', ED);
    s.type('Line 1 product', 'PRD-EL-1', ED); s.type('Line 1 model', 'MDL-EL-1-1', ED); s.type('Line 1 quantity', '2', ED); s.type('Line 1 unit price', '93,000', ED);
    s.type('~Desired ship date', '2026-12-18', ED);
    s.click('Add requirement'); s.click('~Dimension A size');
    s.type('Name', 'Membrane', RQ(1, 'Dimension'));
    const Q = () => s.vals.ord.add.reqs[0];
    s.eq('a single size: nothing to multiply', [Q().hasCalcs, s.has('Area of Membrane, L × W')], [false, false]);
    s.click('Length / width', ZONE('Dimensions'));
    s.type('Length nominal', '300', RQ(1, 'Membrane')); s.type('Length tolerance, ±', '1', RQ(1, 'Membrane')); s.type('Length unit', 'mm', RQ(1, 'Membrane'));
    s.eq('length and width: the area to tick, not yet ticked', Q().calcs.map((c) => [c.label, c.on, c.hasUnits, c.says]), [['Area (L × W)', false, false, '']]);
    s.check('Area of Membrane, L × W', true, RQ(1, 'Membrane'));
    s.eq('ticked before the width is in: it waits for the sizes', Q().calcs[0].says, 'Fill in the sizes to work it out.');
    s.type('Width nominal', '200', RQ(1, 'Membrane')); s.type('Width tolerance, ±', '1', RQ(1, 'Membrane')); s.type('Width unit', 'mm', RQ(1, 'Membrane'));
    s.eq('the area: the sizes’ limits multiplied, in the length’s unit squared, or another', [Q().calcs[0].says, Q().calcs[0].unitV, Q().calcs[0].unitOpts.map((u) => u.label)],
      ['59,501 to 60,501 mm² (60,000 nominal), worked out from the sizes', 'mm²', ['mm²', 'cm²', 'm²', 'in²']]);
    s.expect('Becomes 3 KPIs on Built and tested, one per size and one for its area: Membrane - Length, Membrane - Width and Membrane - Area, each the average reading within its tolerance. The area is worked out: the sizes’ limits multiplied, and each stack’s readings multiplied.');
    s.click('Length / width / thickness', ZONE('Dimensions'));
    s.type('Thickness nominal', '50', RQ(1, 'Membrane')); s.type('Thickness tolerance, ±', '2', RQ(1, 'Membrane')); s.type('Thickness unit', 'µm', RQ(1, 'Membrane'));
    s.eq('three sizes: the volume too, not ticked', Q().calcs.map((c) => [c.label, c.on]), [['Area (L × W)', true], ['Volume (L × W × T)', false]]);
    s.check('Volume of Membrane, L × W × T', true, RQ(1, 'Membrane'));
    s.eq('the volume in mm³ first (50 µm is 0.05 mm)', Q().calcs[1].says, '2,856.05 to 3,146.05 mm³ (3,000 nominal), worked out from the sizes');
    s.type('Volume unit', 'cm³', RQ(1, 'Membrane'));
    s.eq('in cm³: each size brought into centimetres', [Q().calcs[1].says, Q().calcs[1].unitV], ['2.85605 to 3.14605 cm³ (3 nominal), worked out from the sizes', 'cm³']);
    s.eq('a line each in the Target cell, after the sizes; the area and volume wrap only before "to" and their nominal', Q().targetLines.map((t) => [t.text.replace(/\u00a0/g, '_'), t.cls]),
      [['L 300 ± 1 mm', ''], ['W 200 ± 1 mm', ''], ['T 50 ± 2 µm', ''], ['Area_59,501 to_60,501_mm² (60,000_nominal)', 'ord-calcl'], ['Volume_2.85605 to_3.14605_cm³ (3_nominal)', 'ord-calcl']]);
    s.expect('Becomes 5 KPIs on Built and tested, one per size and one for its area and volume: Membrane - Length, Membrane - Width, Membrane - Thickness, Membrane - Area and Membrane - Volume, each the average reading within its tolerance. The area and volume are worked out: the sizes’ limits multiplied, and each stack’s readings multiplied.');
    s.click('Length / width', ZONE('Dimensions'));
    s.eq('length and width: no volume to offer', Q().calcs.map((c) => [c.label, c.on]), [['Area (L × W)', true]]);
    s.click('Length / width / thickness', ZONE('Dimensions'));
    s.eq('the volume kept, in cm³, while the sheet is open', [Q().calcs[1].on, Q().calcs[1].unitV], [true, 'cm³']);
    s.clean('ticked');
    s.click('Add order', ED);
    const o = byNo(1044);
    s.eq('stored: what is ticked, and the unit picked (blank: the length’s own)', [o.requirements[0].calc, o.requirements[0].axes], [CALC, SIZES]);
    openRow(1044, 'Bluefin Hydrogen');
    s.eq('the order reads them after the sizes', s.vals.ord.order.reqs[0].targetLines.map((t) => t.text.replace(/\u00a0/g, ' ')),
      ['L 300 ± 1 mm', 'W 200 ± 1 mm', 'T 50 ± 2 µm', 'Area 59,501 to 60,501 mm² (60,000 nominal)', 'Volume 2.85605 to 3.14605 cm³ (3 nominal)']);
    /* agreed (as a poll brings it in), then the volume unticked: agreement reopens */
    s.c.mutate((Dd) => { const x = Dd.orders.orders[o.id]; x.agreement = { answer: 'agree', deviations: '', shipOn: x.shipBy, on: s.c.D.today, by: 'toru@celadyne.com', customer: null, approval: null, targets: null }; }); s.render();
    s.click('Change order');
    s.click('Edit Membrane');
    s.eq('reopened: as ticked', Q().calcs.map((c) => [c.label, c.on, c.unitV]), [['Area (L × W)', true, 'mm²'], ['Volume (L × W × T)', true, 'cm³']]);
    s.check('Volume of Membrane, L × W × T', false, RQ(1, 'Membrane'));
    s.eq('unticking the volume reopens agreement', s.vals.ord.add.ask, 'This change reopens Technical agreement: technical answers again. The earlier answer stays in the history.');
    s.click('Save changes', ED);
    s.eq('stored: the area alone', [byNo(1044).requirements[0].calc, byNo(1044).agreement], [{ A: '' }, null]);
    s.clean('unticked');
  });
}

if (APP === 'exec') {
  const DKA = 'EXEC-DIV-EL';
  s.step('November 12, Execution: the area and volume KPIs beside the sizes; each stack’s readings multiplied; nobody posts them; the gate passes on all five', () => {
    fresh('toru@celadyne.com');
    const o0 = byNo(1043);
    s.c.mutate((Dd) => { Dd.orders.orders[o0.id].requirements = [{ id: 'rq-m', type: 'dim', name: 'Membrane', shape: 'lwt', spec: 'tol', axes: JSON.parse(JSON.stringify(SIZES)), calc: Object.assign({}, CALC) }]; }); s.render();
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    const A = () => s.vals.ord.answer;
    s.eq('five targets on Built and tested', A().trk.gates[1].says, '5 targets from the requirements');
    s.click('Agree with deviations', ZONE('Answer'));
    s.eq('the sizes to agree; the area and volume follow them', A().devReqs.map((q) => [q.asked, q.sizes.map((z) => z.label)]),
      [['Asked L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm · Area 59,501 to 60,501 mm² (60,000 nominal) · Volume 2.85605 to 3.14605 cm³ (3 nominal)', ['Length', 'Width', 'Thickness']]]);
    s.type('Membrane: thickness, ±', '3', ED);
    s.eq('the thickness as agreed: the volume follows it (29.9 × 19.9 × 0.0047 cm³ at the least)', [A().devReqs[0].says, A().trk.gates[1].says],
      ['Agreed T 50 ± 3 µm · Volume 2.79655 to 3.20655 cm³ (3 nominal)', '5 targets from the requirements, Membrane - Thickness at 50 ± 3 µm and Membrane - Volume at 2.79655 to 3.20655 cm³ (3 nominal) as agreed']);
    s.click('Record agreement');
    s.ok(hasToast('Made 3 gates with 5 targets in Execution.'), 'made');
    const o = byNo(1043);
    s.eq('the deviation, for Sales: the thickness, and the volume it changes', o.agreement.deviations,
      'Membrane - Thickness 50 ± 3 µm, not 50 ± 2 µm; Membrane - Volume 2.79655 to 3.20655 cm³ (3 nominal), not 2.85605 to 3.14605 cm³ (3 nominal)');
    const ks = () => s.c.D.docs[DKA].kpis.filter((k) => k.orderId === o.id);
    const kOf = (pt) => ks().find((k) => k.orderPart === pt);
    s.eq('five KPIs: the area and volume read as the sizes are, the volume as agreed', ks().map((k) => [k.name, k.statistic, k.direction, k.target, k.unit, k.readCount, k.orderPart, k.calc || null]), [
      ['Membrane - Length', 'average', 'range', { lo: 299, hi: 301 }, 'mm', 2, 'L', null], ['Membrane - Width', 'average', 'range', { lo: 199, hi: 201 }, 'mm', 2, 'W', null],
      ['Membrane - Thickness', 'average', 'range', { lo: 47, hi: 53 }, 'µm', 2, 'T', null],
      ['Membrane - Area', 'average', 'range', { lo: 59501, hi: 60501 }, 'mm²', 2, 'A', ['L', 'W']],
      ['Membrane - Volume', 'average', 'range', { lo: 2.796547, hi: 3.206553 }, 'cm³', 2, 'V', ['L', 'W', 'T']]]);
    /* the sizes' readings, posted as a poll brings them in: the area and volume follow in the same change */
    s.c.closeAllSheets(); s.render();
    s.c.mutate((Dd) => {
      const ups = Dd.docs[DKA].kpiUpdates = Dd.docs[DKA].kpiUpdates || [];
      [['L', 300.2, 1], ['W', 200.1, 2], ['L', 299.8, 3], ['T', 50, 4], ['T', 51, 5]].forEach((x) => ups.push({ id: 'U-m-' + x[2], kpiId: kOf(x[0]).id, value: x[1], timestamp: x[2] }));
    }); s.render();
    const reads = (pt) => (s.c.D.docs[DKA].kpiUpdates || []).filter((u) => u.kpiId === kOf(pt).id).map((u) => [u.value, u.timestamp, !!u.calc]);
    s.eq('one width so far: one stack’s area and volume', [reads('A'), reads('V')], [[[60070.02, 2, true]], [[3.003501, 4, true]]]);
    const built = () => s.c.D.docs[DKA].stageGates.find((g) => g.id === kOf('L').hostId);
    s.eq('Built and tested waits', built().actualDate, null);
    /* the last width typed in Record readings: the second stack's area and volume, and the gate passes on all five */
    s.click('Overview', { within: 'Objective sections' });
    s.click('Record readings');
    const rowOfK = (id) => { for (const g of s.vals.kpi.all.groups) for (const h of g.hosts) { const r = h.kt.rows.find((x) => x.id === id); if (r) return r; } return null; };
    const ra = rowOfK(kOf('A').id);
    s.eq('the area’s row: worked out, its readings to look at', [ra.badges.map((b) => b.label), ra.canPost, ra.valBtn, ra.valAria], [['Worked out'], false, true, 'Readings for Membrane - Area']);
    s.click('Readings for Membrane - Area', ED);
    const da = rowOfK(kOf('A').id).drawer;
    s.eq('its drawer: no reading to add, and why', [da.canEdit, da.roNote, s.has('New reading for Membrane - Area')], [false, 'Worked out: each unit’s length × width, from their readings. Post those instead.', false]);
    s.click('Close readings');
    s.click('Readings for Membrane - Width', ED);
    s.type('New reading for Membrane - Width', '199.9');
    s.click('Add reading');
    s.eq('the second stack: its area and volume, worked out in the same change', [reads('A').map((x) => x[0]), reads('V').map((x) => x[0])], [[60070.02, 59930.02], [3.003501, 3.05643102]]);
    s.eq('every target met: Built and tested passed today, and marked the step', [built().actualDate, byNo(1043).steps.find((x) => x.done === 'manual').doneOn], [s.c.D.today, s.c.D.today]);
    s.clean('worked out');
  });
  s.step('November 12, Execution: a key result reads the area as it reads a size: offered under its requirement, a column of its own', () => {
    const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover';
    s.c.closeAllSheets(); s.render();
    krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement reading');
    s.eq('the sizes as before, then the area and the volume, each in its unit', pb().req.opts.map((x) => x.label).filter((l) => /^Membrane/.test(l)),
      ['Membrane, length, mm · 1 order', 'Membrane, thickness, µm · 1 order', 'Membrane, width, mm · 1 order', 'Membrane, area, mm² · 1 order', 'Membrane, volume, cm³ · 1 order']);
    s.type('Requirement', 'Membrane|A', ED);
    s.eq('PO-1043’s area, read on its gate: the average of its two stacks', [pb().tiles.map((t) => [t.label, t.value]), pb().groups[0].items.map((x) => [x.name, x.val])],
      [[['Min', '60,000.02 mm²']], [['PO-1043 · Ridgeline Power', '60,000.02 mm²']]]);
    s.click('Add KPI', ED);
    const k = kpisOn(DKA, KR).find((x) => x.pull && x.pull.measure === 'reqReading');
    s.eq('saved: the area', k.pull.req, { name: 'Membrane', part: 'A' });
    const v = s.vals.kr.rows.find((x) => x.id === KR).ov.views.find((x) => x.isReq);
    s.eq('opened: a column for the area, with its target; every target met', [v.cols.map((c) => [c.name, c.target]), v.rows.map((x) => [x.name, x.cells.map((c) => c.text), x.every])],
      [[['Membrane, area', '59,501 to 60,501 mm² (60,000 nominal)']], [['PO-1043 · Ridgeline Power', ['60,000.02 met'], '5 of 5 met']]]);
    s.clean('read by a key result');
  });
  /* Corey: "Sum of area shipped seems to sum the area of 1 sample per order. It should be total area shipped (area * sample count)." */
  s.step('November 14, Execution: a total of the area counts every stack shipped, each shipment its stacks × one stack’s area; the key result’s column stays one stack’s', () => {
    const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover';
    const o = byNo(1043);
    s.c.closeAllSheets(); s.render();
    krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement reading');
    s.type('Requirement', 'Membrane|A', ED);
    s.ok(pb().reqHint.indexOf('Total counts every unit shipped: each shipment’s units × one unit’s area (the average of the order’s readings), in the quarter it shipped.') > 0, 'the area says how a total reads it');
    s.click('Total', { tag: 'button', within: 'Statistics' });
    s.click('Min', { tag: 'button', within: 'Statistics' });
    s.eq('a total: nothing shipped yet, nothing this quarter', [pb().tiles.map((t) => [t.label, t.value]), pb().listHead], [[['Total', '—']], 'Nothing matches']);
    s.type('Period', '', ED);
    s.eq('any time: the order waits, not shipped', pb().groups.map((g) => [g.name, g.items.map((x) => [x.name, x.val, x.text])]), [['Not shipped yet', [['PO-1043 · Ridgeline Power', '—', 'Nothing shipped yet']]]]);
    s.type('Period', 'current', ED);
    /* both stacks shipped today, as a poll brings it in */
    s.c.mutate((Dd) => { const x = Dd.orders.orders[o.id]; x.shipments = [{ id: 'SH-1043-1', on: Dd.today, lines: [{ lineId: x.lines[0].id, qty: 2 }] }]; }); s.render();
    s.eq('shipped: 2 stacks × 60,000.02 mm², not one stack’s', [pb().tiles.map((t) => [t.label, t.value, t.sentence]), pb().groups.map((g) => [g.name, g.items.map((x) => [x.name, x.val])]), pb().listHead],
      [[['Total', '120,000.04 mm²', 'Total of 1 shipment']], [['Q4 2026', [['PO-1043 · Ridgeline Power, shipped Oct 13', '120,000.04 mm²']]]], '1 shipment counted']);
    s.eq('left blank, its target: one stack’s for each stack shipped', pb().tgRows.map((r) => r.hint),
      ['Total: left blank, 119,002 to 121,002 mm² from the orders (each order’s own target for one unit, times the units shipped, over 1 shipment).']);
    /* November 15: shown in cm², the reading, the shipment and the target converted; then back */
    s.eq('a total of an area can show in another unit of its kind', pb().tgRows.map((r) => [r.hasUnits, r.unitV, r.unitOpts.length]), [[true, 'mm²', 5]]);
    s.type('Total, unit', 'cm²', ED);
    s.eq('in cm²', [pb().tiles.map((t) => t.value), pb().groups.map((g) => g.items.map((x) => x.val)), pb().tgRows.map((r) => r.hint), pb().tgHints.map((x) => x.text).slice(-1)],
      [['1,200 cm²'], [['1,200 cm²']], ['Total: left blank, 1,190.02 to 1,210.02 cm² from the orders (each order’s own target for one unit, times the units shipped, over 1 shipment).'], ['Total: in cm², converted from the requirement’s mm².']]);
    s.type('Total, unit', 'mm²', ED);
    s.click('Add KPI', ED);
    const k = kpisOn(DKA, KR).find((x) => x.pull && x.pull.measure === 'reqReading' && x.statistic === 'sum');
    s.eq('saved: a total of the area', [k.pull.req, k.target, k.unit], [{ name: 'Membrane', part: 'A' }, null, 'mm²']);
    s.eq('its row', [kRow(KR, k.name).cur, kRow(KR, k.name).sub], ['120,000.04 mm²', 'Total of 1 shipment']);
    /* the Min KPI gone, the total is the key result's requirement view: its column still one stack's area */
    s.c.mutate((Dd) => { Dd.docs[DKA].kpis = Dd.docs[DKA].kpis.filter((x) => !(x.hostId === KR && x.pull && x.pull.measure === 'reqReading' && x.statistic !== 'sum')); }); s.render();
    const v = s.vals.kr.rows.find((x) => x.id === KR).ov.views.find((x) => x.isReq);
    s.eq('the view: one stack’s area, met', v.rows.map((x) => [x.name, x.cells.map((c) => c.text)]), [['PO-1043 · Ridgeline Power', ['60,000.02 met']]]);
    s.c.closeAllSheets(); s.render();
    tab(); openRow(1043, 'Ridgeline Power');
    const rd = s.vals.ord.order.readers.rows.find((x) => x.what === 'Requirement reading');
    s.eq('the order: read by the total, its stacks shipped', [rd.reading, rd.sub], ['120,000.04 mm²', 'Shipped Oct 13: 2 × 60,000.02 mm² each']);
    s.clean('a total of the area');
  });
}

if (APP === 'mine') {
  s.step('November 12, My Projects: the area and volume beside the sizes, their readings to look at, not to post', () => {
    fresh('toru@celadyne.com');
    const o0 = byNo(1043);
    s.c.mutate((Dd) => { Dd.orders.orders[o0.id].requirements = [{ id: 'rq-m', type: 'dim', name: 'Membrane', shape: 'lwt', spec: 'tol', axes: JSON.parse(JSON.stringify(SIZES)), calc: Object.assign({}, CALC) }]; }); s.render();
    s.click('Answer: Agree requirements: PO-1043, Ridgeline Power');
    s.click('Record agreement');
    s.ok(hasToast('Made 3 gates with 5 targets in Execution.'), 'made');
    s.c.closeAllSheets(); s.render();
    s.click('Expand Built and tested');
    const mrow = (name) => s.vals.sh.rows.find((r) => r.isRow && r.name === name);
    s.eq('the sizes take readings; the area and volume are there to look at', ['Membrane - Length', 'Membrane - Area', 'Membrane - Volume'].map((n) => [mrow(n).btnText, mrow(n).btnAria]),
      [['Add readings', 'Add readings for Membrane - Length'], ['No reading', 'Readings for Membrane - Area'], ['No reading', 'Readings for Membrane - Volume']]);
    s.click('Add readings for Membrane - Length');
    s.type('New reading for Membrane - Length', '300.2'); s.click('Add reading');
    s.click('Close readings');
    s.click('Add readings for Membrane - Width');
    s.type('New reading for Membrane - Width', '200.1'); s.click('Add reading');
    s.click('Close readings');
    s.eq('one stack’s length and width: its area, worked out', [mrow('Membrane - Area').btnText, mrow('Membrane - Volume').btnText], ['60,070.02 mm²', 'No reading']);
    s.click('Readings for Membrane - Area');
    const dr = s.vals.sh.rows.find((r) => r.isDrawer);
    s.eq('its readings: worked out, none to add', [dr.k, dr.drawer.roNote, s.has('New reading for Membrane - Area')], ['d:' + mrow('Membrane - Area').k, 'Worked out: each unit’s length × width, from their readings. Post those instead.', false]);
    s.click('Close readings');
    s.clean('my projects');
  });
}

/* ====================================================================== November 10: more to read from the orders
   (row 4 of "Sales & Execution: linking orders", board 4.1): money, delivery and delays, requirements and volume, in
   families; customer and process; only the orders ticked; Count and Share by value. The engine: pulled_kpis.cjs. */
if (APP === 'sales') {
  const KR = 'KR-BD-2026Q4-01-2', KRL = 'KR2 Grow qualified pipeline to $4.5 M', DK = 'BIZ-DIV-BD';
  s.step('November 10, Sales: value shipped by customer and process, Count beside Total, only the orders ticked, Share by value', () => {
    fresh('sam@celadyne.com'); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Value shipped');
    s.eq('delivering them, value, at Shipped: what it reads shows under the stage', [pb().amounts.filter((x) => x.on === 'true').map((x) => x.label), pb().stages.map((x) => x.label + ':' + x.on), pb().measDesc],
      [['Order value'], ['Made:false', 'Shipped:true', 'Delivered:false', 'Invoiced:false', 'Paid:false', 'Still to ship:false'], 'Each shipment’s lines at their order prices, in the quarter it shipped. A part shipment counts its part.']);
    s.ok(s.has('~Each shipment’s lines at their order prices', ED) && !s.has('~Each payment received, in the quarter it arrived.', ED), 'only the picked measure’s description is drawn');
    s.eq('a total in dollars: 10 m² and 20 m² of membrane', [pb().tiles.map((t) => [t.label, t.value]), pb().listHead, pb().tgRows.map((r) => [r.name, r.unit])], [[['Total', '$9,300']], '2 shipments counted', [['Total value shipped', '$']]]);
    s.eq('Customer and Process come from the orders', [pb().ordCustomer.opts.map((x) => x.label), pb().ordProcess.opts.map((x) => x.label)],
      [['All customers', 'Ridgeline Power', 'Sawtooth H2 Hub', 'Tamarack Energy'], ['Any process', 'Built to order', 'From stock', 'System with site acceptance']]);
    s.type('Customer', 'Tamarack Energy', ED);
    s.eq('Tamarack only', [pb().tiles[0].value, pb().pulledLine], ['$6,200', 'The orders this objective takes for Tamarack Energy, this quarter (Q4 2026): 1 shipment counted. No readings to post: the value follows the orders.']);
    s.type('Customer', '', ED);
    s.type('Process', 'built-to-order', ED);
    s.eq('built to order: nothing has shipped', [pb().tiles[0].value, pb().noItems], ['—', true]);
    s.type('Process', '', ED);
    s.click('Count', { tag: 'button', within: 'Statistics' });
    s.eq('Count, a new statistic: one KPI each', [pb().tiles.map((t) => [t.label, t.value]), pb().saveLabel], [[['Total', '$9,300'], ['Count', '2 shipments']], 'Add 2 KPIs']);
    s.click('Count', { tag: 'button', within: 'Statistics' });
    /* only the orders ticked: a KPI about named orders */
    measure('Order value received');
    s.check('Only the orders ticked below', true, ED);
    s.eq('every order ticked to start', [pb().ordOnly, pb().handOut, pb().ordOnlyHint], [true, '5 ticked; new orders don’t join', 'New orders don’t join. A cancelled order leaves; its history stays.']);
    s.check('Leave out PO-1043 · Ridgeline Power', false, ED);
    s.eq('four of them', [pb().tiles[0].value, pb().handOut], ['$117,300', '4 ticked; new orders don’t join']);
    s.type('Total, name', 'Orders from the first four', ED);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.name === 'Orders from the first four');
    s.eq('saved: the orders picked', [k.pull.follow, k.pull.items.map((id) => doc().orders[id].no), k.pull.exclude], [false, [1036, 1038, 1041, 1042], []]);
    s.eq('its row says so', [kRow(KR, 'Orders from the first four').cur, kRow(KR, 'Orders from the first four').badges[0].title],
      ['$117,300', 'Reads each order’s value: the orders this objective takes, this quarter (Q4 2026). Only the orders picked; new ones don’t join. Cancelled orders don’t count.']);
    /* a share by value: only over the orders */
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Invoices paid within terms');
    s.eq('a status over orders offers Share by value', pb().statChips.map((c) => c.label), ['Share', 'Count', 'Share by value']);
    s.click('Share by value', { tag: 'button', within: 'Statistics' });
    s.eq('PO-1036 paid in 4 days: all of the value', pb().tiles.map((t) => [t.label, t.value, t.sentence]), [['Share paid within terms', '100%', '1 of 1 invoice paid within terms'], ['Share by value, paid within terms', '100%', '$3,100 of $3,100 in invoices paid within terms']]);
    s.click('Pulled from other work', ED);
    s.click('~Status On track', { tag: 'button', within: 'Read its' });
    s.ok(!pb().statChips.some((c) => c.label === 'Share by value') && pb().statChips.some((c) => c.label === 'Share'), 'other work has no value to weigh');
    s.clean('november 10 sales');
  });
  /* November 13: a target left blank comes from the orders: the KPI's statistic over each order's own target, or, a
     total of what reaches a stage, what the POs received in its period ask for (November 18, the figure on the POs
     gives); typing one overrides it, clearing it takes the orders' again. The five orders Sales takes all arrived this
     quarter, $303,300 in all; $9,300 has shipped. */
  s.step('November 13, Sales: left blank, value shipped aims at what this quarter\'s POs ask for; typed, it overrides', () => {
    fresh('sam@celadyne.com'); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Value shipped');
    const R0 = () => pb().tgRows[0];
    s.eq('blank: at least what the five POs received this quarter ask for', [R0().target, R0().tgtPh, R0().dirAuto, R0().dirWord, pb().tgHints.map((h) => h.text)],
      ['', '$303,300', true, 'At least', ['Total: left blank, ≥ $303,300 from the orders (what 5 POs received this quarter ask for).']]);
    s.ok(!s.has('Total, direction', ED), 'no direction to pick: it comes with the target');
    s.eq('the preview scores against it: $9,300 of $303,300', pb().tiles.map((t) => [t.value, t.target, t.score, t.stWord]), [['$9,300', '≥ $303,300, from the orders', '3', 'Below']]);
    s.click('Average', { tag: 'button', within: 'Statistics' });
    s.eq('an average shipment: the orders give none', pb().tgHints.map((h) => h.text), ['Average: the orders give no target for this; type one to score it.', 'Total: left blank, ≥ $303,300 from the orders (what 5 POs received this quarter ask for).']);
    s.click('Average', { tag: 'button', within: 'Statistics' });
    s.type('Total, target', '9000', ED);
    s.eq('typed: it overrides, and says how to go back', [R0().dirAuto, pb().tiles[0].target, pb().tiles[0].stWord, pb().tgHints.map((h) => h.text)], [false, '≥ $9,000', 'Met', ['Total: clear the target to take the orders’, ≥ $303,300.']]);
    s.ok(s.has('Total, direction', ED), 'the direction is yours again');
    s.type('Total, target', '', ED);
    s.eq('cleared: the orders’ again', [R0().dirAuto, pb().tiles[0].target], [true, '≥ $303,300, from the orders']);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'valueShipped');
    s.eq('saved blank', [k.target, k.statistic], [null, 'sum']);
    const r = kRow(KR, k.name);
    s.eq('its row scores against the orders’ target', [r.cur, r.crit, r.score], ['$9,300', '≥ $303,300, from the orders', '3']);
    s.click('Readings for ' + k.name);
    s.eq('its drawer says where the target comes from', [kRow(KR, k.name).drawer.tgt, kRow(KR, k.name).drawer.borrowText],
      ['Target ≥ $303,300, from the orders', 'Reads the value of each shipment: the orders this objective takes, this quarter (Q4 2026). Cancelled orders don’t count. Its target comes from the orders: what 5 POs received this quarter ask for.']);
    /* PO-1043 ships its first stack: the value moves; so would the target, were an order added or left out */
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1043).id].shipments.push({ id: 'sh13', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 1 }], by: 'toru@celadyne.com' }); }); s.render();
    s.eq('a stack shipped: $102,300 of $303,300', [kRow(KR, k.name).cur, kRow(KR, k.name).score], ['$102,300', '34']);
    s.click('Edit KPI ' + k.name);
    s.type('Total, target', '150000', ED);
    s.click('Save', ED);
    s.eq('a target typed: the row says it, and scores against it', [kRow(KR, k.name).crit, kRow(KR, k.name).score, kpisOn(DK, KR).find((x) => x.id === k.id).target], ['≥ $150,000', '68', 150000]);
    s.clean('november 13 sales');
  });
}
if (APP === 'exec') {
  const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover', DK = 'EXEC-DIV-EL';
  s.step('November 10, Execution: forecast slip from a build expected later; a requirement by name, and every requirement met', () => {
    fresh('toru@celadyne.com');
    tab(); openRow(1038, 'Ridgeline Power');
    s.click('Track it now');
    const o = byNo(1038), tk = () => (s.c.D.docs[DK].kpis || []).filter((k) => k.orderId === o.id);
    const volt = tk().find((k) => /Cell voltage/.test(k.name)), rep = tk().find((k) => /report/.test(k.name));
    s.eq('its targets: the cell voltage, eight runs, and the report', [volt.readCount, volt.direction, volt.target, rep.targetType], [8, 'down', 1.9, 'binary']);
    s.c.mutate((Dd) => { Dd.docs[DK].stageGates.find((g) => g.orderId === o.id && g.orderStepId === 'build').plannedDate = D('2026-11-03'); }); s.render();   // its Built and tested gate moved to Nov 3 on Stage-gates
    s.eq('the gate moved the step: expected Nov 3', byNo(1038).steps.find((x) => x.done === 'manual').expectedOn, D('2026-11-03'));
    s.c.closeAllSheets(); s.render(); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Forecast slip');
    s.eq('Built and tested expected Nov 3: PO-1038 now ships Nov 10, 7 working days past Oct 30', [pb().tiles.map((t) => [t.label, t.value]), pb().groups.map((g) => [g.name, g.items.map((x) => [x.name, x.val])])],
      [[['Max', '7 working days']], [['As of today', [['PO-1038 · Ridgeline Power', '7 working days'], ['PO-1042 · Sawtooth H2 Hub', '0 working days'], ['PO-1043 · Ridgeline Power', '0 working days']]]]]);
    s.c.closeAllSheets(); s.render();
    /* the factory test: eight runs of cell voltage and the report; at target, so the gate passes and marks the step */
    s.c.mutate((Dd) => {
      const ups = Dd.docs[DK].kpiUpdates = Dd.docs[DK].kpiUpdates || [];
      [1.85, 1.86, 1.87, 1.86, 1.85, 1.87, 1.86, 1.86].forEach((v, i) => ups.push({ id: 'U-1038-' + i, kpiId: volt.id, value: v, timestamp: 1000 + i }));
      ups.push({ id: 'U-1038-r', kpiId: rep.id, value: 1, timestamp: 2000 });
    }); s.render();
    s.eq('Built and tested passed on its readings', byNo(1038).steps.find((x) => x.done === 'manual').doneOn, D('2026-10-13'));
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement reading');
    s.eq('a requirement by name, from the orders', [pb().hasReq, pb().req.opts.map((x) => x.label), pb().req.v],
      [true, ['Cell voltage at 2 A/cm², V · 3 orders', 'H₂ outlet pressure, bar · 2 orders', 'Stack height, mm · 2 orders', 'Stack power at rated current, kW · 2 orders'], 'Cell voltage at 2 A/cm²|']);
    s.eq('PO-1038 read on its own gate, against its own target', [pb().tiles.map((t) => [t.label, t.value]), pb().groups[0].items.map((x) => [x.name, x.val])],
      [[['Min', '1.86 V']], [['PO-1038 · Ridgeline Power', '1.86 V']]]);
    measure('Requirement met');
    s.eq('met: the requirement picked carries over; every requirement is offered first', [pb().req.v, pb().req.opts[0].label, pb().tiles.map((t) => [t.label, t.value])], ['Cell voltage at 2 A/cm²|', 'Every requirement on the order', [['Share met', '100%']]]);
    s.type('Requirement', '*all', ED);
    s.eq('every requirement: the cell voltage and the report', [pb().tiles[0].value, pb().groups[0].items.map((x) => [x.name, x.val])], ['100%', [['PO-1038 · Ridgeline Power', 'Met, 2 of 2']]]);
    s.type('Requirement', 'Stack power at rated current|', ED);
    s.eq('stack power: no stack order is on a gate yet', [pb().tiles[0].value, pb().noItems], ['—', true]);
    s.type('Requirement', '*all', ED);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'reqMet');
    s.eq('saved: every requirement', [k.pull.req, k.pull.scope.customer, k.pull.scope.process], [{ all: true }, '', '']);
    s.clean('november 10 exec');
  });
  s.step('November 10, Patch C, Execution: opened, a key result that reads requirements shows each order’s readings (board 4.3)', () => {
    const r = () => s.vals.kr.rows.find((x) => x.id === KR);
    s.ok(r().exp, 'KR3 is open');
    const v = r().ov.views;
    s.eq('one view: the requirement readings', v.map((x) => [x.label, x.isReq]), [['The requirement readings, order by order', true]]);
    s.eq('the orders the KPI counts this quarter: PO-1038, read on its gate; a column per numeric requirement, with its target', [v[0].cols.map((c) => [c.name, c.target]), v[0].rows.map((x) => [x.name, x.cells.map((c) => c.text), x.every, x.sub])],
      [[['Cell voltage at 2 A/cm²', '≤ 1.9 V']], [['PO-1038 · Ridgeline Power', ['1.86 met'], '2 of 2 met', 'Built and tested Oct 13']]]);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'reqMet');
    s.c.mutate((Dd) => { Dd.docs[DK].kpis.find((x) => x.id === k.id).pull.scope.quarter = ''; }, { quiet: true }); s.render();
    s.eq('any time: the orders not on a gate yet wait; a requirement an order lacks is a dash', [r().ov.views[0].cols.map((c) => [c.name, c.target]), r().ov.views[0].rows.map((x) => [x.name, x.cells.map((c) => c.text), x.every, x.sub])],
      [[['Cell voltage at 2 A/cm²', '≤ 1.9 V'], ['Stack power at rated current', '≥ 25 kW'], ['H₂ outlet pressure', '≥ 30 bar']],
        [['PO-1038 · Ridgeline Power', ['1.86 met', '—', '—'], '2 of 2 met', 'Built and tested Oct 13'], ['PO-1042 · Sawtooth H2 Hub', ['waits', 'waits', 'waits'], 'Not on a gate yet', ''], ['PO-1043 · Ridgeline Power', ['waits', 'waits', 'waits'], 'Not on a gate yet', '']]]);
    s.click('Open PO-1038 · Ridgeline Power', { within: 'kr-ordviews' });
    s.eq('an order opens from it', [sheetKind(), s.vals.ord.order.title], ['ord.order', 'PO-1038 · Ridgeline Power']);
    s.c.closeAllSheets(); s.render();
    s.clean('patch c exec');
  });
}

/* ====================================================================== November 10, Patch B: key results from the orders
   (board 4.2): tick orders on the Orders tab, Use in a key result: milestones that follow their orders, or a KPI on
   just these orders; every order lists the key results that read it, and each can leave it out with a reason.
   Today is Tue Oct 13: PO-1038 ($8,800) is being built and tested, held to Oct 30; PO-1043 ($186,000) waits on
   technical's answer, held to its need date Dec 11; PO-1042 ($93,000) waits on the CTO's approval. */
const UK = () => s.vals.ord.usekr;
const readers = () => (s.vals.ord.order && s.vals.ord.order.readers ? s.vals.ord.order.readers.rows : []);
const krsIn = (dk) => s.c.D.docs[dk].keyResults || [];
/* ====================================================================== November 10, Patch C: what's behind a key result
   that reads the orders (board 4.3), opened. Sam's key result reads order value received ($300,000), value shipped,
   invoices paid within terms and orders complete and on time; today is Tue Oct 13. */
if (APP === 'sales') {
  const DK = 'BIZ-DIV-BD', OBJ = 'OBJ-BD-2026Q4-01', KR = 'KR-BD-2026Q4-01-2', KRL = 'KR2 Grow qualified pipeline to $4.5 M';
  const pk = (id, name, measure, each, stat, target, unit, states) => ({ id: id, objectiveId: OBJ, hostType: 'keyResult', hostId: KR, groupId: null, isDefiner: true, name: name, targetType: 'statistical', statistic: stat, direction: 'up', target: target, unit: unit,
    pull: { v: 1, each: each, measure: measure, states: states || [], window: 'd30', scope: { orders: 'taken', product: '', quarter: 'current', customer: '', process: '' }, follow: true, exclude: [], by: 'sam@celadyne.com', at: 1 } });
  s.step('November 10, Patch C, Sales: opened, the orders behind each number: the value bar, the money, the invoices, a line per order', () => {
    fresh('sam@celadyne.com');
    s.c.mutate((Dd) => { Dd.docs[DK].kpis.push(pk('KPI-PC-1', 'Order value received', 'booked', 'order', 'sum', 300000, '$'), pk('KPI-PC-2', 'Value shipped', 'valueShipped', 'shipment', 'sum', 100000, '$'),
      pk('KPI-PC-3', 'Invoices paid within terms', 'paidInTerms', 'order', 'share', 90, '%', ['interms']), pk('KPI-PC-4', 'Orders complete and on time', 'completeOnTime', 'order', 'share', 90, '%', ['ontime'])); }, { quiet: true }); s.render();
    krTab(); openKR(KR, KRL);
    const v = () => s.vals.kr.rows.find((x) => x.id === KR).ov.views;
    s.eq('four views, one per kind of KPI', v().map((x) => x.label), ['Order by order, as the POs arrived', 'The order money, from booked to collected', 'The invoices behind it', 'Order by order, from PO to shipped complete']);
    const bar = v()[0];
    s.eq('the value bar: each order a segment as the POs arrived, past the $300,000 target', [bar.aria, bar.segs.map((x) => [x.title, x.style]), bar.labels.map((x) => [x.name, x.value, x.style]), [bar.hasPace, bar.paceText], [bar.axL, bar.axM, bar.axR]],
      ['$303,300 from 5 orders, of $300,000; today’s pace is 15%', [['PO-1036 · Ridgeline Power · $3,100', 'left: 0%; width: 1.02%'], ['PO-1038 · Ridgeline Power · $8,800', 'left: 1.02%; width: 2.9%'], ['PO-1041 · Tamarack Energy · $12,400', 'left: 3.92%; width: 4.09%'],
        ['PO-1042 · Sawtooth H2 Hub · $93,000', 'left: 8.01%; width: 30.66%'], ['PO-1043 · Ridgeline Power · $186,000', 'left: 38.67%; width: 61.33%']], [['PO-1042 · Sawtooth', '$93,000', 'left: 8.01%'], ['PO-1043 · Ridgeline', '$186,000', 'left: 38.67%']], [true, '15%'], ['$0', 'The 3 other orders come to $24,300. Target met.', '$303,300']]);
    s.eq('today’s pace sits above the bar, at 15% of the $300,000', [bar.paceStyle, bar.paceCls], ['left: 15.22%', 'pc']);
    const mf = v()[1];
    s.eq('the money: booked, shipped, invoiced, collected, and the gaps between', mf.rows.map((x) => (x.isRow ? [x.label, x.value, x.style] : [x.amount, x.words])),
      [['Booked', '$303,300', 'width: 100%'], ['$15,000', 'still to ship: PO-1038 and the rest of PO-1041 (backlog)'], ['Shipped', '$9,300', 'width: 3.07%'], ['$6,200', 'shipped, not invoiced yet: PO-1041'], ['Invoiced', '$3,100', 'width: 1.02%'], ['Collected', '$3,100', 'width: 1.02%']]);
    s.eq('the invoices: PO-1036, paid in terms', v()[2].rows.map((x) => [x.name, x.sub, x.value, x.st]), [['PO-1036 · Ridgeline Power', 'Invoiced Oct 5, due Nov 4, paid Oct 9', '$3,100', 'within terms']]);
    const tl = v()[3];
    s.eq('a line per order, by the date it is held to', tl.rows.map((x) => [x.name, x.meta, x.st, x.sub]), [
      ['PO-1036 · Ridgeline Power', '$3,100 · held to Oct 5', 'On time', 'Shipped Oct 2, 3 days early'], ['PO-1041 · Tamarack Energy', '$12,400 · held to Oct 16', 'Expected on time', '20 of 40 m² shipped; the rest due Oct 16'],
      ['PO-1038 · Ridgeline Power', '$8,800 · held to Oct 30', 'Expected on time', 'Built and tested due Oct 23'], ['PO-1042 · Sawtooth H2 Hub', '$93,000 · held to Dec 11', 'Expected on time', 'Technical agreement due Oct 13'],
      ['PO-1043 · Ridgeline Power', '$186,000 · held to Dec 11', 'Expected on time', 'Technical agreement due Oct 14']]);
    s.eq('PO-1036: PO, the date held to, shipped complete on time; PO-1041 part shipped', [tl.rows[0].marks.map((m) => m.cls), tl.rows[1].marks.map((m) => m.cls)],
      [['ov-tl-sp', 'ov-tl-m po', 'ov-tl-m due', 'ov-tl-m ok'], ['ov-tl-sp', 'ov-tl-m po', 'ov-tl-m due', 'ov-tl-m part']]);
    s.eq('months, with Today where it falls', [tl.axis.filter((x) => x.text).map((x) => x.text), tl.nowStyle], [['Nov', 'Dec'], 'left: 13.04%']);
    /* the row's label, and late orders: PO-1038 ships a day past its agreed date */
    s.eq('a key result whose KPIs all read the orders says so', s.vals.kr.rows.find((x) => x.id === KR).typeLabel, 'KPI-based');
    s.c.mutate((Dd) => { const o = Dd.orders.orders[byNo(1038).id]; o.agreement.shipOn = D('2026-10-12'); o.shipments.push({ id: 'shC1', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 4 }], by: 'toru@celadyne.com' }); }); s.render();
    s.eq('shipped a working day late', v()[3].rows.find((x) => x.name === 'PO-1038 · Ridgeline Power').st, '1 working day late');
    s.ok(v()[3].rows.find((x) => x.name === 'PO-1038 · Ridgeline Power').marks.some((m) => m.cls === 'ov-tl-late') && v()[3].rows.find((x) => x.name === 'PO-1038 · Ridgeline Power').marks.some((m) => m.cls === 'ov-tl-m bad'), 'its late span and a late mark');
    s.click('Open PO-1036 · Ridgeline Power', { within: 'kr-ordviews' });
    s.eq('an order opens from the views', sheetKind(), 'ord.order');
    s.c.closeAllSheets(); s.render();
    /* a key result whose KPIs all read the orders */
    s.c.mutate((Dd) => { Dd.docs[DK].kpis = Dd.docs[DK].kpis.filter((k) => !(k.hostId === KR && !k.pull)); }, { quiet: true }); s.render();
    s.eq('From the orders', s.vals.kr.rows.find((x) => x.id === KR).typeLabel, 'From the orders');
    s.clean('patch c sales');
  });
}
if (APP === 'exec') {
  const DK = 'EXEC-DIV-EL', OBJ = 'OBJ-EL-2026Q4-01';
  /* November 13: a requirement reading left blank aims at each order's own target on its gate, its direction with it.
     Corey tracks PO-1038 and its factory test passes (1.86 V against at most 1.9); he agrees PO-1043 at 1.95 V. */
  s.step('November 13, Execution: a requirement reading left blank aims at each order’s own target; a share met at all of them', () => {
    const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover', DK = 'EXEC-DIV-EL';
    fresh();
    tab(); openRow(1038, 'Ridgeline Power');
    s.click('Track it now');
    const o = byNo(1038), volt = (s.c.D.docs[DK].kpis || []).find((k) => k.orderId === o.id && /Cell voltage/.test(k.name)), rep = (s.c.D.docs[DK].kpis || []).find((k) => k.orderId === o.id && /report/.test(k.name));
    s.c.mutate((Dd) => {
      const ups = Dd.docs[DK].kpiUpdates = Dd.docs[DK].kpiUpdates || [];
      [1.85, 1.86, 1.87, 1.86, 1.85, 1.87, 1.86, 1.86].forEach((v, i) => ups.push({ id: 'U-1038-' + i, kpiId: volt.id, value: v, timestamp: 1000 + i }));
      ups.push({ id: 'U-1038-r', kpiId: rep.id, value: 1, timestamp: 2000 });
    }); s.render();
    s.c.closeAllSheets(); s.render();
    openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Agree with deviations', ZONE('Answer'));
    s.type('Cell voltage at 2 A/cm²: agreed target', '1.95', ED);
    s.click('Record agreement');
    s.c.closeAllSheets(); s.render(); krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement reading');
    const R0 = () => pb().tgRows[0];
    s.eq('blank: the lowest of the two orders’ own targets, at most 1.9 V; PO-1043’s counts though not tested yet', [R0().target, R0().tgtPh, R0().dirAuto, R0().dirWord, pb().tgHints.map((h) => h.text)],
      ['', '1.9 V', true, 'At most', ['Min: left blank, ≤ 1.9 V from the orders (the lowest of 2 orders’ own targets).']]);
    s.eq('PO-1038’s reading scores against it', pb().tiles.map((t) => [t.value, t.target, t.stWord]), [['1.86 V', '≤ 1.9 V, from the orders', 'Met']]);
    s.click('Max', { tag: 'button', within: 'Statistics' });
    s.eq('the highest reading against the highest target', pb().tgHints.map((h) => h.text), ['Min: left blank, ≤ 1.9 V from the orders (the lowest of 2 orders’ own targets).', 'Max: left blank, ≤ 1.95 V from the orders (the highest of 2 orders’ own targets).']);
    s.click('Max', { tag: 'button', within: 'Statistics' });
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'reqReading');
    s.eq('saved blank; the row reads the orders’ target and its direction', [k.target, kRow(KR, k.name).crit, kRow(KR, k.name).score], [null, '≤ 1.9 V, from the orders', '100']);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement met');
    s.eq('a share met: all of them, from the orders', [pb().tgRows[0].tgtPh, pb().tgRows[0].dirWord, pb().tiles.map((t) => [t.target, t.stWord])], ['100%', 'At least', [['≥ 100%, from the orders', 'Met']]]);
    measure('Lead time');
    s.eq('lead time: no order this objective delivers has shipped complete this quarter, so none gives a target yet',
      [pb().tgRows[0].label, pb().tgRows[0].tgtPh, pb().tgRows[0].dirAuto, pb().tgHints.map((h) => h.text), pb().tiles.map((t) => t.target)],
      ['Median', 'Not yet', false, ['Median: no order gives a target yet; left blank, it takes the orders’ once one does.'], ['No target yet']]);
    s.click('Add KPI', ED);
    const kl = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'leadTime');
    s.click('Readings for ' + kl.name);
    s.eq('saved blank: no target yet, and the drawer says one will come', [kl.target, kRow(KR, kl.name).crit, / Its target comes from the orders once one gives it; none does yet\.$/.test(kRow(KR, kl.name).drawer.borrowText)], [null, 'No target yet', true]);
    /* PO-1038 ships complete: its lead time is read, and its own (PO to the date it is held to) becomes the target */
    s.c.mutate((Dd) => { const x = Dd.orders.orders[byNo(1038).id]; x.shipments.push({ id: 'sh38', on: Dd.today, lines: x.lines.map((l) => ({ lineId: l.id, qty: l.qty })), by: 'toru@celadyne.com' }); }); s.render();
    const o38 = byNo(1038), want = s.ns.ORD.wdBetween(o38.receivedOn, s.ns.ORD.committedShip(o38));
    s.eq('PO-1038 shipped complete: the row aims at its own lead time, from the orders', kRow(KR, kl.name).crit, '≤ ' + want + (want === 1 ? ' working day' : ' working days') + ', from the orders');
    s.clean('november 13 exec');
  });
  /* Corey, November 14: "the current values should update on any update to the order status from technical". A
     requirement read on several samples showed nothing until every one was read, so technical's first readings didn't
     move the key result; a partly read order now counts what has been read so far, and says so */
  s.step('November 14, Execution: a key result reading a requirement moves with each reading technical posts; partly read, it says so', () => {
    const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover', DK = 'EXEC-DIV-EL';
    fresh();
    tab(); openRow(1043, 'Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.click('Record agreement');
    s.c.closeAllSheets(); s.render();
    const o = byNo(1043), volt = (s.c.D.docs[DK].kpis || []).find((k) => k.orderId === o.id && /Cell voltage/.test(k.name));
    s.eq('the agreement made the target: six readings, their average at most 1.9 V', [volt.name, volt.readCount, volt.statistic, volt.target], ['Cell voltage at 2 A/cm²', 6, 'average', 1.9]);
    krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Requirement reading');
    s.ok(pb().reqHint.indexOf('One not tested yet waits; one partly read counts its readings so far.') > 0, 'the requirement says a partly read order counts');
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'reqReading');
    const row = () => kRow(KR, k.name), seen = () => [row().crit, row().cur, row().sub];
    s.eq('agreed, not tested: its target, no value yet', seen(), ['≤ 1.9 V, from the orders', '—', 'Nothing to pull yet']);
    const post = (v) => {
      s.c.closeAllSheets(); s.render();
      s.click('Overview', { within: 'Objective sections' });
      s.click('Record readings');
      const G = { within: 'kpi-t:all:stageGate:' + volt.hostId };   // on PO-1043's own gate: the sheet lists every gate's targets
      s.click(((s.c.D.docs[DK].kpiUpdates || []).some((u) => u.kpiId === volt.id) ? 'Readings for ' : 'Add readings for ') + volt.name, G);
      s.type('New reading for ' + volt.name, v, G);
      s.click('Add reading', G);
      s.c.closeAllSheets(); s.render(); krTab(); openKR(KR, KRL);
    };
    post('1.87');
    s.eq('the first of six readings moves it at once', [seen(), row().score], [['≤ 1.9 V, from the orders', '1.87 V', 'Min of 1 order tested, 1 partly read'], '100']);
    s.click('Readings for ' + k.name);
    s.eq('its drawer says how far in', row().drawer.rows.map((x) => [x.v, x.note]), [['1.87 V', 'Target at most 1.9 V, 1 of 6 read so far, the lowest']]);
    post('1.95');
    s.eq('the second moves it again: the stacks’ average so far, 1.91 V, over the target', [seen(), Number(row().score) < 100], [['≤ 1.9 V, from the orders', '1.91 V', 'Min of 1 order tested, 1 partly read'], true]);
    const v = s.vals.kr.rows.find((x) => x.id === KR).ov.views.find((x) => x.isReq);
    s.eq('opened: the column reads it so far, missed so far', v.rows.find((x) => x.name === 'PO-1043 · Ridgeline Power').cells.map((c) => c.text), ['1.91 missed so far']);
    s.clean('read so far');
  });
  /* Corey, November 14: "The adding KPI modal in execution should incorporate the new PO type specific fields to run
     statistics on or reference." A spec value, or one worked out from it, read line by line of a type; any order
     measure kept to a type and a spec value. The stacks Electrolyzers delivers: PO-1043, 2 stacks of 22 cells, 300 cm²
     at 2 A/cm², 25 kW; PO-1042, 1 stack of 30 cells at 2.5 A/cm², 40 kW; PO-1038, typed a stack, its spec not in yet */
  s.step('November 14, Execution: Add KPI reads a spec value or one worked out from it, a type’s lines; any order measure keeps to a type and a spec value', () => {
    const KR = 'KR-EL-2026Q4-01-3', KRL = 'KR3 Hold H₂-in-O₂ crossover', DK = 'EXEC-DIV-EL';
    fresh();
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1043).lines[0], { kind: 'stack', spec: { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, cellV: { V: 2 }, power: { V: 25 }, pressure: { V: 30 } } });
      Object.assign(at(1042).lines[0], { kind: 'stack', spec: { cells: { V: 30 }, active: { V: 300 }, j: { V: 2.5 }, power: { V: 40 }, pressure: { V: 30 } } });
      at(1038).lines[0].kind = 'stack';
    }); s.render();
    krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    /* November 14, row 7: on the POs, from the spec: a value its spec asks for or one worked out, in one list */
    s.click('~On the POs', { tag: 'button', within: 'Track' });
    s.eq('on the POs: four amounts', [pb().amounts.map((x) => [x.label, x.on]), pb().hasStage], [[['Order value', 'true'], ['Orders', 'false'], ['Units', 'false'], ['From the spec', 'false']], false]);
    measure('Spec value');
    const rows = () => pb().fieldRows.map((r) => [r.label, r.on, r.on ? r.sel.v : '']);
    s.eq('from the spec: a row per type, the one the orders have ticked with its amount for the order, a Total', [pb().hasField, rows(), pb().tiles.map((t) => t.label)],
      [true, [['Membrane · no lines yet', false, ''], ['CCM · no lines yet', false, ''], ['Unitized CCM · no lines yet', false, ''], ['MEA · no lines yet', false, ''], ['Stack · 3 lines', true, 'powerOrder'], ['System · no lines yet', false, '']], ['Total']]);
    s.eq('its values: those worked out, then the spec’s', pb().fieldRows[4].sel.opts.map((x) => x.v).slice(0, 7), ['current', 'h2', 'limitKw', 'powerOrder', 'h2Order', 'cells|V', 'active|V']);
    s.type('Stack value', 'power|V', ED);
    s.eq('rated power: each stack line, one waiting for its spec; every statistic offered', [pb().tiles.map((t) => [t.label, t.value, t.sentence]), pb().groups.map((g) => [g.name, g.items.map((x) => [x.name, x.val, x.text])]),
      pb().statChips.map((c) => c.label).slice(0, 5), pb().fieldHint],
      [[['Average', '32.5 kW', 'Average of 2 order lines']], [['Q4 2026', [['RID-STK-1038 · Ridgeline Power', '—', 'Not in its spec yet'], ['SAW-STK-1042 · Sawtooth H2 Hub', '40 kW', ''], ['RID-STK-1043 · Ridgeline Power', '25 kW', '']]]],
        ['Average', 'Median', 'Min', 'Max', 'Total'], 'Several types read as one, in one unit. A Total counts every unit: one unit’s value × the units on its line. A line without it waits.']);
    s.eq('named and in its unit', [pb().tgRows.map((r) => [r.name, r.unit]), pb().hasOrdType, pb().hasOrdSpec], [[['Average stack rated power', 'kW']], false, true]);
    s.click('Total', { tag: 'button', within: 'Statistics' });
    s.eq('a Total counts every stack: 2 × 25 kW and 40 kW', [pb().tiles.map((t) => [t.label, t.value, t.sentence]), pb().tgRows.map((r) => r.name)],
      [[['Average', '32.5 kW', 'Average of 2 order lines'], ['Total', '90 kW', 'Total of 2 order lines, 3 stacks']], ['Average stack rated power', 'Total stack rated power']]);
    s.click('Total', { tag: 'button', within: 'Statistics' });
    s.type('Stack value', 'current', ED);
    s.eq('worked out: one stack’s, an average', [rows()[4], pb().tiles.map((t) => [t.label, t.value])], [['Stack · 3 lines', true, 'current'], [['Average', '675 A']]]);
    s.type('Stack value', 'h2Order', ED);
    s.eq('for the order: a total, each line its stacks', [pb().tiles.map((t) => [t.label, t.value, t.sentence]), pb().tgRows.map((r) => [r.name, r.unit]), pb().fieldHint],
      [[['Total', '44.136 kg/day', 'Total of 2 order lines']], [['Total stack hydrogen made, for the order', 'kg/day']], 'Several types read as one, in one unit. A line without it waits.']);
    s.ok(/^Each order line of the types picked: a value its spec asks for/.test(pb().measDesc), 'what each line reads, under the amount');
    s.eq('the spec values its stack lines have', pb().ordSpec.opts.map((x) => x.label),
      ['Any stack line', 'Cells: 22 · 1 order', 'Cells: 30 · 1 order', 'Active area: 300 cm² · 2 orders', 'Current density: 2 A/cm² · 1 order', 'Current density: 2.5 A/cm² · 1 order', 'Rated power: 25 kW · 1 order', 'Rated power: 40 kW · 1 order',
        'Cell voltage: 2 V · 1 order', 'H₂ outlet pressure: 30 bar · 2 orders', 'Pressure: Differential · 3 orders', 'Mounting: Upright · 3 orders', 'Witnessed: No · 3 orders']);
    s.type('Spec value', 'stack|cells|V|22', ED);
    s.eq('kept to the 22-cell stacks', [pb().tiles.map((t) => t.value), pb().pulledLine],
      [['23.828 kg/day'], 'The orders this objective delivers, Cells: 22, this quarter (Q4 2026): 1 order line counted. No readings to post: the value follows the orders.']);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'specCalc');
    s.eq('saved: what it reads, the lines it keeps to', [k.name, k.statistic, k.unit, k.pull.fields, k.pull.scope.spec, 'type' in k.pull.scope],
      ['Total stack hydrogen made, for the order', 'sum', 'kg/day', [{ kind: 'stack', calc: 'h2Order' }], { kind: 'stack', key: 'cells', v: 22, label: 'Cells: 22', axis: 'V' }, false]);
    s.eq('its row', [kRow(KR, k.name).cur, kRow(KR, k.name).sub, kRow(KR, k.name).crit], ['23.828 kg/day', 'Total of 1 order line', 'No target yet']);
    /* technical raises the current density on PO-1043: the key result moves at once */
    s.c.mutate((Dd) => { const o = Object.values(Dd.orders.orders).find((x) => x.no === 1043); o.lines[0].spec.j = { V: 2.2 }; }); s.render();
    s.eq('a spec changed, the value with it', kRow(KR, k.name).cur, '26.211 kg/day');
    s.click('Readings for ' + k.name);
    s.eq('its drawer, each line', kRow(KR, k.name).drawer.rows.map((x) => [x.v, x.when, x.note]), [['26.211 kg/day', 'RID-STK-1043 · Ridgeline Power', 'PO received Oct 12']]);
    /* any order measure: orders with a stack line of 40 kW */
    s.c.closeAllSheets(); s.render();
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    measure('Order value received');
    s.eq('which orders: a type, then its spec values', [pb().hasOrdType, pb().ordType.opts.map((x) => x.label), pb().hasOrdSpec], [true, ['Any type', 'Membrane · none yet', 'CCM · none yet', 'Unitized CCM · none yet', 'MEA · none yet', 'Stack · 3 orders', 'System · none yet'], false]);
    s.type('Type', 'stack', ED);
    s.type('Spec value', 'stack|power|V|40', ED);
    s.eq('the 40 kW stack orders', [pb().tiles.map((t) => t.value), pb().pulledLine], [['$93,000'], 'The orders this objective delivers with a stack line, Rated power: 40 kW, this quarter (Q4 2026): 1 order counted. No readings to post: the value follows the orders.']);
    s.click('Add KPI', ED);
    const kv = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'booked');
    s.eq('saved: the type and the spec value', [kv.pull.scope.type, kv.pull.scope.spec.label, 'fields' in kv.pull], ['stack', 'Rated power: 40 kW', false]);
    s.c.closeAllSheets(); s.render();
    tab(); s.click('Open RID-STK-1043, Ridgeline Power');   // typed, it takes its PO number (November 13)
    const rd = s.vals.ord.order.readers.rows.find((x) => x.what === 'Stack hydrogen made, for the order');
    s.eq('the order: read for its hydrogen, line by line', [rd.reading, rd.sub], ['26.211 kg/day', 'PO received Oct 12']);
    s.clean('spec values');
  });
  /* Corey, November 14: "Also allow spec values and derived from spec values from multiple order types. Ex: Producing a
     certain m2 of membrane is relevant to both the CCM and membrane orders so summing both membrane areas together would
     be ideal". Fuel Cell's two orders, typed: PO-1041, 2 rolls of membrane 500 mm × 40 m; PO-1036, 250 CCMs on 100 ×
     100 mm of membrane */
  s.step('November 14, Execution: a key result reads membrane m² across membrane and CCM orders, in one unit', () => {
    const KF = 'KR-FC-2026Q4-01-1';
    fresh();
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1041).lines[0], { kind: 'membrane', spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 }, thick: { V: 12 } } });
      Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 }, anLoad: { V: 0.4 }, caLoad: { V: 0.3 } } });
    }); s.render();
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render(); krTab();
    openKR(KF, 'KR1 Hold thickness variation');
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KF });
    s.click('From the orders', ED);
    measure('Worked out from the spec');
    const rows = () => pb().fieldRows.map((r) => [r.label, r.on, r.on ? r.sel.v : '']);
    s.eq('the first type the orders have, ticked, its amount for the order', rows().slice(0, 2), [['Membrane · 1 line', true, 'm2'], ['CCM · 1 line', false, '']]);
    s.eq('the membrane order’s m²: 2 rolls × 0.5 m × 40 m, a total', pb().tiles.map((t) => [t.label, t.value, t.sentence]), [['Total', '40 m²', 'Total of 1 order line']]);
    s.check('Read CCM lines', true, ED);
    s.eq('ticked, the CCMs read their membrane m², in the same unit, one total', [rows().slice(0, 2), pb().tiles.map((t) => [t.label, t.value, t.sentence]), items().map((x) => [x.name, x.val]), pb().tgRows.map((r) => [r.name, r.unit])],
      [[['Membrane · 1 line', true, 'm2'], ['CCM · 1 line', true, 'memM2']], [['Total', '42.5 m²', 'Total of 2 order lines']],
        [['RID-CCM-1036 · Ridgeline Power', '2.5 m²'], ['TAM-MEM-1041 · Tamarack Energy', '40 m²']], [['Total area for the order (membrane and CCM)', 'm²']]]);
    s.eq('which orders: the spec values of both, each with its type', pb().ordSpec.opts.slice(0, 3).map((x) => x.label), ['Any line', 'Membrane · Form: Roll goods · 1 order', 'Membrane · Roll width: 500 mm · 1 order']);
    /* November 15: values in two units of one kind add up, converted to the first type's; of two kinds they don't */
    s.type('Membrane value', 'areaEach', ED);
    s.eq('values in two units of one kind read together, in the first type’s: a roll of 200,000 cm² (an area each, so an Average) and the CCMs’ 2.5 m² as 25,000 cm²',
      [pb().fieldErr, pb().tiles.map((t) => [t.label, t.value]), items().map((x) => [x.name, x.val]), pb().tgRows.map((r) => [r.hasUnits, r.unitV, r.unitOpts.map((o) => o.v).join(' ')]), pb().tgHints.map((x) => x.text).slice(-1)],
      ['', [['Average', '112,500 cm²']], [['RID-CCM-1036 · Ridgeline Power', '25,000 cm²'], ['TAM-MEM-1041 · Tamarack Energy', '200,000 cm²']], [[true, 'cm²', 'mm² cm² m² in² ft²']], ['Average: in cm²; the CCM lines’ m² converted.']]);
    s.type('Average, unit', 'm²', ED);
    s.eq('shown in m²: the same, converted', [pb().tiles.map((t) => [t.label, t.value]), items().map((x) => x.val), pb().tgHints.map((x) => x.text).slice(-1)],
      [[['Average', '11.25 m²']], ['2.5 m²', '20 m²'], ['Average: in m²; the membrane lines’ cm² converted.']]);
    s.type('Membrane value', 'thick|V', ED);
    s.eq('values of two kinds don’t add up', pb().fieldErr, 'Membrane reads µm and CCM reads m²: values from several types add up only in units of one kind.');
    s.click('Add KPI', ED);
    s.eq('so it isn’t saved', s.c.sheet().err, 'Values from several types add up only in units of one kind: pick values that are.');
    s.type('Membrane value', 'm2', ED);
    s.click('Add KPI', ED);
    const k = kpisOn('EXEC-DIV-FC', KF).find((x) => x.pull && x.pull.measure === 'specCalc');
    s.eq('saved: a value per type', [k.name, k.statistic, k.unit, k.pull.fields], ['Total area for the order (membrane and CCM)', 'sum', 'm²', [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }]]);
    s.eq('its row', [kRow(KF, k.name).cur, kRow(KF, k.name).sub], ['42.5 m²', 'Total of 2 order lines']);
    s.c.mutate((Dd) => { const o = Object.values(Dd.orders.orders).find((x) => x.no === 1036); o.lines[0].qty = 500; }); s.render();
    s.eq('more CCMs, more membrane', kRow(KF, k.name).cur, '45 m²');
    s.clean('membrane across types');
  });
  /* Corey, November 14: "I wanted the order to set the target and the progress on delivering the order is the current
     value." Row 7: Erin's key result delivers what the POs ask for: membrane m² made, against what the POs received
     this quarter ask for (November 18: "These numbers should be the same", as on the POs counts them). PO-1036 of Oct 1,
     250 CCMs on 100 × 100 mm of membrane, 10 shipped Oct 2 and accepted Oct 5; PO-1041 of Oct 5, 2 rolls of 500 mm ×
     40 m, one shipped Oct 9. Technical's count moves it. */
  s.step('November 14, row 7, Execution: delivering them: membrane m² made against what this quarter’s POs ask for; technical’s count moves it', () => {
    const KF = 'KR-FC-2026Q4-01-1';
    fresh();
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1041).lines[0], { kind: 'membrane', qty: 2, unit: 'rolls', unitPrice: 6200, spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 }, thick: { V: 12 } } });
      at(1041).shipments[0].lines = [{ lineId: 'l1', qty: 1 }];
      Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', unitPrice: 12, spec: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 }, anLoad: { V: 0.4 }, caLoad: { V: 0.3 } } });
    }); s.render();
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render(); krTab();
    openKR(KF, 'KR1 Hold thickness variation');
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KF });
    s.click('From the orders', ED);
    s.click('~Delivering them', { tag: 'button', within: 'Track' });
    s.eq('delivering them: three amounts, the stages of the first', [pb().amounts.map((x) => x.label + ':' + x.on), pb().stages.map((x) => x.label + ':' + x.on)],
      [['Order value:true', 'Units:false', 'From the spec:false'], ['Made:true', 'Shipped:false', 'Delivered:false', 'Invoiced:false', 'Paid:false', 'Still to ship:false']]);
    s.click('From the spec', { tag: 'button', within: 'Amount' });
    s.eq('from the spec: made, shipped, delivered', pb().stages.map((x) => x.label + ':' + x.on), ['Made:true', 'Shipped:false', 'Delivered:false']);
    s.check('Read CCM lines', true, ED);
    const rows = () => pb().fieldRows.map((r) => [r.label, r.on, r.on ? r.sel.v : '']).slice(0, 2);
    s.eq('membrane m², a Total; the target from the orders', [rows(), pb().tiles.map((t) => [t.label, t.value, t.sentence, t.target]), pb().tgRows.map((r) => [r.name, r.target, r.tgtPh, r.unit]), pb().tgHints.map((x) => x.text)],
      [[['Membrane · 1 line', true, 'm2'], ['CCM · 1 line', true, 'memM2']], [['Total', '20.1 m²', 'Total made, 2 order lines', '≥ 42.5 m², from the orders']],
        [['Total area for the order (membrane and CCM), made', '', '42.5 m²', 'm²']], ['Total: left blank, ≥ 42.5 m² from the orders (what 2 order lines on the POs received this quarter ask for).']]);
    s.eq('each line: made of what its PO asks for', items().map((x) => [x.name, x.val]), [['RID-CCM-1036 · Ridgeline Power', '0.1 of 2.5 m²'], ['TAM-MEM-1041 · Tamarack Energy', '20 of 40 m²']]);
    s.click('Delivered', { tag: 'button', within: 'Stage' });
    s.eq('delivered: PO-1036’s 10 CCMs, accepted Oct 5', [pb().tiles.map((t) => [t.value, t.target]), items().map((x) => x.val), pb().measDesc.slice(0, 40)],
      [[['0.1 m²', '≥ 42.5 m², from the orders']], ['0.1 of 2.5 m²', '0 of 40 m²'], 'Each order line of the types picked: its']);
    s.click('Made', { tag: 'button', within: 'Stage' });
    s.click('Add KPI', ED);
    const k = kpisOn('EXEC-DIV-FC', KF).find((x) => x.pull && x.pull.measure === 'specMade');
    s.eq('saved: delivering them, made, from the spec; no target typed', [k.name, k.statistic, k.unit, k.target, k.pull.fields], ['Total area for the order (membrane and CCM), made', 'sum', 'm²', null, [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }]]);
    s.eq('its row: the value against the orders’ target', [kRow(KF, k.name).cur, kRow(KF, k.name).crit, kRow(KF, k.name).sub], ['20.1 m²', '≥ 42.5 m², from the orders', 'Total made, 2 order lines']);
    s.click('Readings for ' + k.name);
    s.eq('its drawer: each line, made of what its PO asks for, and how much of it', kRow(KF, k.name).drawer.rows.map((x) => [x.v, x.when, x.note]),
      [['20 of 40 m²', 'TAM-MEM-1041 · Tamarack Energy', '1 of 2 rolls made, latest Oct 9; PO received Oct 5'], ['0.1 of 2.5 m²', 'RID-CCM-1036 · Ridgeline Power', '10 of 250 pieces made, latest Oct 2; PO received Oct 1']]);
    s.eq('where its target comes from', kRow(KF, k.name).drawer.borrowText.split('. Its target')[1], ' comes from the orders: what 2 order lines on the POs received this quarter ask for.');
    s.click('Readings for ' + k.name);
    /* technical records 150 CCMs made on PO-1036 (60 on Oct 8 before it): the count kept with today's date */
    s.c.mutate((Dd) => { const o = Object.values(Dd.orders.orders).find((x) => x.no === 1036); o.lines[0].made = { count: 60, log: [{ on: D('2026-10-08'), count: 60 }], at: 1, by: 'erin@celadyne.com' }; }); s.render();
    s.eq('60 made on Oct 8: more than the 10 shipped', kRow(KF, k.name).cur, '20.6 m²');
    tab(); s.click('Open RID-CCM-1036, Ridgeline Power');
    s.click('Change the update', { within: 'Technical update' });
    const u = () => s.vals.ord.update;
    s.eq('the count, and what it was', [u().lines[0].count, u().lines[0].countHint], ['60', 'So far 60 by Oct 8. A new count is dated by the finished date, or today.']);
    s.type('Number of CCMs made', '150', ED);
    s.click('Save update');
    const o = byNo(1036);
    s.eq('kept with its date', o.lines[0].made.log, [{ on: D('2026-10-08'), count: 60 }, { on: D('2026-10-13'), count: 150 }]);
    s.eq('the order sheet: the count, each by its date', s.vals.ord.order.upd.rows[0].items.filter((x) => x.k === 'count').map((x) => x.label + ': ' + x.value), ['Number of CCMs made: 150 (60 by Oct 8, 150 by Oct 13)']);
    const rd = s.vals.ord.order.readers.rows.find((x) => x.what === 'Area for the order (membrane and CCM), made');
    s.eq('the order lists the key result that reads it, with its share', [rd.reading, rd.sub], ['1.5 of 2.5 m²', '150 of 250 pieces made, latest Oct 13; PO received Oct 1']);
    s.c.closeAllSheets(); s.render(); krTab();
    s.eq('the key result moved', kRow(KF, k.name).cur, '21.5 m²');
    s.clean('delivering them');
  });
  /* Corey, November 18: "Still have an issue with KPIs based on orders. 'On the POs' membrane area current value is
     calculated correct, but the 'delivering them' target value is incorrect. These numbers should be the same."
     PO-1036 (250 CCMs, 2.5 m²) came in September, held to Oct 5; PO-1041 (2 rolls, 40 m²) on Oct 5; PO-1042, now a
     roll of 500 mm × 20 m (10 m²), on Oct 9, held to Jan 15. Before, the target took the orders held to a date this
     quarter, PO-1036 and PO-1041: 42.5 m². On the POs counts PO-1041 and PO-1042, 50 m², and so does the target now. */
  s.step('November 18, Execution: the same numbers: membrane m² on the POs this quarter, and what made, shipped and delivered aim at', () => {
    const KF = 'KR-FC-2026Q4-01-1';
    fresh();
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1041).lines[0], { kind: 'membrane', qty: 2, unit: 'rolls', unitPrice: 6200, spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } } });
      at(1041).shipments[0].lines = [{ lineId: 'l1', qty: 1 }];
      Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', unitPrice: 12, spec: { membrane: { L: 100, W: 100 } } });
      at(1036).receivedOn = D('2026-09-28');
      Object.assign(at(1042), { deliveringObjectiveId: 'OBJ-FC-2026Q4-01', shipBy: D('2027-01-15'), agreement: null });
      Object.assign(at(1042).lines[0], { productId: 'PRD-FC-1', modelId: '', kind: 'membrane', qty: 1, unit: 'rolls', unitPrice: 3100, spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 20 }, rolls: { V: 1 } } });
    }); s.render();
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render(); krTab();
    openKR(KF, 'KR1 Hold thickness variation');
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KF });
    s.click('From the orders', ED);
    s.click('~On the POs', { tag: 'button', within: 'Track' });
    s.click('From the spec', { tag: 'button', within: 'Amount' });
    s.check('Read CCM lines', true, ED);
    s.eq('on the POs this quarter: PO-1041 and PO-1042, 50 m²; PO-1036 came in September', [pb().tiles.map((t) => [t.label, t.value]), items().map((x) => [x.name, x.val])],
      [[['Total', '50 m²']], [['TAM-MEM-1041 · Tamarack Energy', '40 m²'], ['SAW-MEM-1042 · Sawtooth H2 Hub', '10 m²']]]);
    s.click('~Delivering them', { tag: 'button', within: 'Track' });
    s.click('From the spec', { tag: 'button', within: 'Amount' });
    const tgt = () => [pb().tiles.map((t) => [t.label, t.value, t.target]), pb().tgHints.map((x) => x.text)];
    s.eq('made: the same 50 m², from the orders', tgt(), [[['Total', '20.1 m²', '≥ 50 m², from the orders']], ['Total: left blank, ≥ 50 m² from the orders (what 2 order lines on the POs received this quarter ask for).']]);
    s.eq('each line: made of what its PO asks for; PO-1036, made this quarter, no part of the target', items().map((x) => [x.name, x.val]),
      [['RID-CCM-1036 · Ridgeline Power', '0.1 m²'], ['TAM-MEM-1041 · Tamarack Energy', '20 of 40 m²'], ['SAW-MEM-1042 · Sawtooth H2 Hub', '0 of 10 m²']]);
    s.click('Shipped', { tag: 'button', within: 'Stage' });
    const shipped = tgt();
    s.click('Delivered', { tag: 'button', within: 'Stage' });
    s.eq('shipped and delivered aim at the same 50 m²', [shipped[0], tgt()[0]], [[['Total', '20.1 m²', '≥ 50 m², from the orders']], [['Total', '0.1 m²', '≥ 50 m², from the orders']]]);
    s.clean('the same numbers');
  });
  /* Corey, November 15: "1. The KPIs units should be able to be changed. Ex: Sometimes m2 makes sense and sometimes cm2
     makes sense. 2. Membrane area required with 'deliver on them' works for CCMs, but it does not recognize the membrane
     orders." PO-1041, Tamarack's 40 m² of HP membrane, ordered by the m² with no sizes (as orders were before the spec),
     20 m² shipped Oct 9, held to Oct 16; PO-1036 made a CCM order the Electrolyzer objective delivers: 100 CCMs on
     100 × 100 mm of membrane, 10 shipped Oct 2, held to Oct 5 */
  s.step('November 15, Execution: membrane ordered by area counts; a type on other objectives’ orders says so, one click counts them; shown in cm² or m²', () => {
    const KF = 'KR-FC-2026Q4-01-1';
    fresh();
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1041).lines[0], { kind: 'membrane', unit: 'sheets' });
      Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 100, unit: 'pieces', unitPrice: 40, spec: { membrane: { L: 100, W: 100 } } });
      at(1036).deliveringObjectiveId = 'OBJ-EL-2026Q4-01';
    }); s.render();
    s.c.setState({ divId: 'DIV-FC', objId: 'OBJ-FC-2026Q4-01', tab: 'orders' }); s.render(); krTab();
    openKR(KF, 'KR1 Hold thickness variation');
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KF });
    s.click('From the orders', ED);
    s.click('~Delivering them', { tag: 'button', within: 'Track' });
    s.click('From the spec', { tag: 'button', within: 'Amount' });
    s.click('Shipped', { tag: 'button', within: 'Stage' });
    const rows = () => pb().fieldRows.slice(0, 2).map((r) => [r.label, r.on, r.on ? r.sel.v : '', r.note]);
    s.eq('nothing untyped among the orders it delivers', pb().untyped, '');
    s.eq('a membrane line in neither sizes nor an area unit waits, and says why', [rows(), pb().tiles.map((t) => t.value), items().map((x) => [x.val, x.text])],
      [[['Membrane · 1 line', true, 'm2', '1 line waiting: no size or rolls in its spec, and not ordered by area (m², cm²)'], ['CCM · no lines yet', false, '', '']], ['—'], [['—', 'No size or rolls in its spec, and not ordered by area (m², cm²)']]]);
    s.c.mutate((Dd) => { Object.values(Dd.orders.orders).find((o) => o.no === 1041).lines[0].unit = 'm²'; }); s.render();
    s.eq('ordered by the m²: its quantity is its area, 20 of 40 m² shipped', [rows()[0], pb().tiles.map((t) => [t.value, t.target]), items().map((x) => [x.name, x.val])],
      [['Membrane · 1 line', true, 'm2', ''], [['20 m²', '≥ 40 m², from the orders']], [['TAM-MEM-1041 · Tamarack Energy', '20 of 40 m²']]]);
    s.check('Read CCM lines', true, ED);
    s.eq('the CCMs are on an order another objective delivers: said, with a way to count them', [rows()[1], pb().widen && pb().widen.label, pb().tiles.map((t) => t.value)],
      [['CCM · no lines yet', true, 'memM2', '1 more CCM line on orders other objectives deliver: not counted'], 'Count every objective’s orders', ['20 m²']]);
    s.click('Count every objective’s orders', ED);
    s.eq('every objective’s orders: membrane and CCM read as one, 20.1 of 41 m²', [pb().ordCounted.v, rows(), pb().widen, pb().tiles.map((t) => [t.value, t.target]), items().map((x) => x.val)],
      ['all', [['Membrane · 1 line', true, 'm2', ''], ['CCM · 1 line', true, 'memM2', '']], null, [['20.1 m²', '≥ 41 m², from the orders']], ['0.1 of 1 m²', '20 of 40 m²']]);
    s.eq('the stack orders’ lines have no type yet: said, with where to set it', pb().untyped, '3 lines on these orders have no type yet, so no type reads them: give their product a type in Planning (Edit product).');
    s.eq('a Total of an area can show in another unit of its kind', pb().tgRows.map((r) => [r.label, r.hasUnits, r.unitV, r.unitOpts.map((o) => o.v).join(' ')]), [['Total', true, 'm²', 'mm² cm² m² in² ft²']]);
    s.type('Total, unit', 'cm²', ED);
    s.eq('in cm²: every reading and the target converted', [pb().tiles.map((t) => [t.value, t.target]), items().map((x) => x.val), pb().tgHints.map((x) => x.text)],
      [[['201,000 cm²', '≥ 410,000 cm², from the orders']], ['1,000 of 10,000 cm²', '200,000 of 400,000 cm²'],
        ['Total: left blank, ≥ 410,000 cm² from the orders (what 2 order lines on the POs received this quarter ask for).', 'Total: in cm², converted from m².']]);
    s.click('Add KPI', ED);
    let k = kpisOn('EXEC-DIV-FC', KF).find((x) => x.pull && x.pull.measure === 'specShipped');
    s.eq('saved in cm²: each type’s factor, the unit named', [k.unit, k.pull.unit, k.pull.fields, k.pull.scope.orders, k.target],
      ['cm²', 'cm²', [{ kind: 'membrane', calc: 'm2', k: 10000 }, { kind: 'ccm', calc: 'memM2', k: 10000 }], 'all', null]);
    s.eq('its row', [kRow(KF, k.name).cur, kRow(KF, k.name).crit], ['201,000 cm²', '≥ 410,000 cm², from the orders']);
    s.click('Readings for ' + k.name);
    s.eq('its drawer, in cm²', kRow(KF, k.name).drawer.rows.map((x) => x.v), ['200,000 of 400,000 cm²', '1,000 of 10,000 cm²']);
    s.click('Readings for ' + k.name);
    /* back to m²: the factors go */
    s.click('Actions for ' + k.name); s.click('Edit KPI');
    s.eq('editing: the unit it was saved in', pb().tgRows.map((r) => r.unitV), ['cm²']);
    s.type('Total, unit', 'm²', ED);
    s.click('Save', ED);
    k = kpisOn('EXEC-DIV-FC', KF).find((x) => x.pull && x.pull.measure === 'specShipped');
    s.eq('saved in m²: no factors', [k.unit, k.pull.unit, k.pull.fields, kRow(KF, k.name).cur], ['m²', undefined, [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }], '20.1 m²']);
    s.clean('units and every objective’s orders');
  });
  s.step('November 10, Patch B, Execution: tick orders, Use in a key result: milestones, one per order, that follow them', () => {
    fresh('toru@celadyne.com'); tab();
    s.ok(s.vals.ord.tab.canPick && rows().every((r) => r.pickable), 'Toru owns the objective: every open order can be ticked');
    s.ok(!s.vals.ord.tab.hasPick && !s.has('Use in a key result'), 'nothing ticked, no bar');
    s.check('Tick PO-1038, Ridgeline Power', true);
    s.check('Tick PO-1043, Ridgeline Power', true);
    s.eq('the bar: two orders and their value', s.vals.ord.tab.pick.text, '2 orders ticked · $194,800');
    s.click('Use in a key result', { within: 'Orders ticked' });
    s.eq('the sheet, named after the orders', [sheetKind(), UK().title, UK().sub, UK().name], ['ord.usekr', 'Use in a key result', 'PO-1038 and PO-1043 · $194,800', 'Deliver PO-1038 and PO-1043']);
    s.eq('a new key result: no milestone key result here yet', UK().targets.map((x) => x.label + ':' + x.on), ['A new one:true']);
    s.eq('read as milestones, or a KPI on just these orders', UK().asOpts.map((x) => x.label + ':' + x.on), ['Milestones, one per order:true', 'A KPI on just these orders:false']);
    s.eq('a step is done when its order…', UK().atOpts.map((x) => x.label), ['Ships complete', 'Is agreed', 'Passes Built and tested', 'Is delivered', 'Is invoiced', 'Is paid']);
    s.eq('equal weights, credit by units shipped', [UK().weights.map((x) => x.label + ':' + x.on), UK().credits.map((x) => x.label + ':' + x.on)],
      [['Equal:true', 'By value:false'], ['When done:false', 'By units shipped:true']]);
    s.eq('a step per order, due when it is held to ship', UK().rows.map((r) => [r.name, r.due, r.now, r.weight, r.credit]),
      [['PO-1038 · Ridgeline Power', 'Oct 30', 'Built and tested next', '50%', '0%'], ['PO-1043 · Ridgeline Power', 'Dec 11', 'Technical agreement next', '50%', '0%']]);
    s.eq('progress and pace, and by value', [UK().progress, UK().pace, UK().elapsed, UK().compare], ['0%', 'At risk', '15% of time elapsed', 'By value the weights would be 5% and 95%, and progress 0%.']);
    s.eq('what the steps do', UK().note, 'Each step follows its order: done when the order ships complete, with credit by units shipped. A new agreed date moves its step; a cancelled order’s step leaves. Nobody ticks these steps by hand.');
    s.type('A step is done when its order', 'build', ED);
    s.eq('Built and tested: done or not, no credit to choose', [UK().hasCredit, UK().rows.map((r) => r.due)], [false, ['Oct 23', 'Dec 4']]);
    s.type('A step is done when its order', 'shipped', ED);
    s.type('Name', '', ED);
    s.click('Create key result', ED);
    s.eq('a name is needed', s.c.sheet().err, 'Name the key result.');
    s.type('Name', 'Deliver Ridgeline’s Q4 orders', ED);
    s.click('Create key result', ED);
    const kr = krsIn(DK).find((x) => x.statement === 'Deliver Ridgeline’s Q4 orders');
    s.eq('saved: a milestone key result, a step per order', [!!kr, kr.objectiveId, kr.trackingType, kr.creditMode, kr.orderWeight, kr.steps.map((x) => [x.name, x.orderId === byNo(1038).id || x.orderId === byNo(1043).id, x.orderAt, x.due, x.completion, x.weight])],
      [true, OBJ, 'milestone', 'partial', undefined, [['PO-1038 · Ridgeline Power', true, 'shipped', '2026-10-30', 0, null], ['PO-1043 · Ridgeline Power', true, 'shipped', '2026-12-11', 0, null]]]);
    s.ok(!s.c.sheet() && !s.c.state.ord_pick && hasToast('Key result added: 2 milestone steps, one per order.'), 'closed, the ticks cleared');
    s.clean('patch b exec use');
  });

  s.step('November 10, Patch B, Execution: the steps follow their orders; nobody ticks them; Edit key result weighs them by value', () => {
    const kr = () => krsIn(DK).find((x) => x.statement === 'Deliver Ridgeline’s Q4 orders');
    const r = () => s.vals.kr.rows.find((x) => x.id === kr().id);
    s.click('Key results', { within: 'Objective sections' });
    s.eq('its row', [r().typeLabel, r().detail, r().score, r().exp], ['Milestones from orders', '0 of 2 steps done', '0', true]);
    s.eq('opened: Step, Due, Now, Weight, Credit', [r().ms.ordersHas, r().ms.rows.map((x) => [x.name, x.due, x.now, x.weight, x.credit, x.bound]), r().ms.progress],
      [true, [['PO-1038 · Ridgeline Power', 'Oct 30', 'Built and tested next', '50.0%', '0%', true], ['PO-1043 · Ridgeline Power', 'Dec 11', 'Technical agreement next', '50.0%', '0%', true]], '0%']);
    s.ok(!s.has('Done: PO-1038 · Ridgeline Power') && !s.has('Completion of PO-1038 · Ridgeline Power, in %'), 'nothing to tick or type: the order decides');
    s.eq('in words', r().ms.ordNote, 'Each step from an order is done when its order ships complete, with credit by units shipped. These steps follow their orders and can’t be ticked by hand; on the Gantt they sit on their due dates.');
    s.ok(!r().ms.hasHint, 'nothing to update here: no hint to');
    /* PO-1038 ships two of its four test articles, then the rest */
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1038).id].shipments.push({ id: 'shB1', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 2 }], by: 'toru@celadyne.com' }); }); s.render();
    s.eq('half shipped: half the credit', [r().detail, r().ms.rows[0].now, r().ms.rows[0].credit, r().ms.progress, r().score], ['0 of 2 steps done, 1 part shipped', '2 of 4 shipped', '50%', '25%', '25']);
    s.eq('saved too, for the pages without the orders', kr().steps.map((x) => x.completion), [50, 0]);
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1038).id].shipments.push({ id: 'shB2', on: D('2026-10-13'), lines: [{ lineId: 'l1', qty: 2 }], by: 'toru@celadyne.com' }); }); s.render();
    s.eq('shipped complete: done', [r().detail, r().ms.rows[0].now, r().ms.rows[0].credit, r().ms.progress, kr().steps[0].completion], ['1 of 2 steps done', 'Done Oct 13', '100%', '50%', 100]);
    /* the editor: a step from an order keeps its name, date and completion; weighed by value */
    s.click('Edit key result', { within: kr().id });
    s.eq('the order decides its name, date and completion', s.vals.kr.sheet.steps.map((x) => [x.name, x.bound, x.nameOff, x.dueOff, x.compOff, x.weightOff, x.boundText]),
      [['PO-1038 · Ridgeline Power', true, true, true, true, false, 'Follows PO-1038: done when it ships complete'], ['PO-1043 · Ridgeline Power', true, true, true, true, false, 'Follows PO-1043: done when it ships complete']]);
    s.click('By value', { within: 'Steps from orders weigh' });
    s.eq('by value: $8,800 and $186,000', [s.c.draft().orderWeight, s.c.draft().steps.map((x) => x.weight), s.vals.kr.sheet.steps.map((x) => x.weightOff), s.vals.kr.sheet.orderWeightHint],
      ['value', ['4.52', '95.48'], [true, true], 'Each order’s step weighs its share of the orders’ value.']);
    s.click('Save key result');
    s.eq('saved by value', [kr().orderWeight, kr().steps.map((x) => [x.weight, x.orderAt, x.completion])], ['value', [[4.52, 'shipped', 100], [95.48, 'shipped', 0]]]);
    s.eq('the row: 5 of 100', [r().score, r().ms.rows.map((x) => x.weight), r().ms.ordNote.endsWith(' Weighed by the orders’ value.')], ['5', ['5%', '95%'], true]);
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1038).id].lines[0].qty = 8; }); s.render();   // a change to the order: 8 test articles, $17,600
    s.eq('its value changed: the weights follow, and 4 of 8 shipped', [kr().steps.map((x) => x.weight), r().ms.rows[0].now, r().ms.rows[0].credit], [[8.64, 91.36], '4 of 8 shipped', '50%']);
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1038).id].lines[0].qty = 4; }); s.render();
    s.click('Edit key result', { within: kr().id });
    s.click('Equal', { within: 'Steps from orders weigh' });
    s.eq('equal again: the weights go blank', s.c.draft().steps.map((x) => x.weight), ['', '']);
    s.click('Save key result');
    s.eq('saved equal', [kr().orderWeight, kr().steps.map((x) => x.weight)], [undefined, [null, null]]);
    s.clean('patch b exec follows');
  });

  s.step('November 10, Patch B, Execution: an order lists the key results that read it; leave out with a reason, read again; a cancelled order’s step leaves', () => {
    const kr = () => krsIn(DK).find((x) => x.statement === 'Deliver Ridgeline’s Q4 orders');
    s.c.closeAllSheets(); s.render(); tab();
    /* Add to an existing one: PO-1042 joins */
    s.check('Tick PO-1042, Sawtooth H2 Hub', true);
    s.click('Use in a key result', { within: 'Orders ticked' });
    s.click('Add to an existing one', ED);
    s.eq('the existing milestone key results', [UK().krOpts.map((x) => x.label), UK().saveLabel, UK().setHint], [['Deliver Ridgeline’s Q4 orders'], 'Add 1 step', 'Weight and credit are the key result’s own: they apply to every step in it.']);
    s.eq('three steps, PO-1038 done', [UK().rows.map((r) => [r.name, r.now, r.weight, r.credit]), UK().progress],
      [[['PO-1038 · Ridgeline Power', 'Done Oct 13', '33%', '100%'], ['PO-1043 · Ridgeline Power', 'Technical agreement next', '33%', '0%'], ['PO-1042 · Sawtooth H2 Hub', 'Technical agreement next', '33%', '0%']], '33%']);
    s.click('Add 1 step', ED);
    s.eq('added', [kr().steps.length, kr().steps[2].orderId === byNo(1042).id, kr().steps[2].id], [3, true, 'ST-3']);
    /* the order's own list */
    openRow(1043, 'Ridgeline Power');
    const rd = s.vals.ord.order.readers;
    s.eq('Key results that read it', [rd.n, rd.asOf, readers().map((x) => [x.app, x.kr, x.what, x.reading, x.sub, x.canLeave])],
      ['1', 'As of Oct 13', [['Execution', 'Deliver Ridgeline’s Q4 orders', 'A milestone step, 33%', '0%', 'Technical agreement next', true]]]);
    s.click('Leave it out of Deliver Ridgeline’s Q4 orders');
    s.click('Leave out', { within: s.c.state.dlg.title });
    s.eq('a reason is needed', s.c.state.dlg.err, 'Give a reason; it stays with the key result.');
    answerDlg('The customer may move it to Q1');
    s.eq('the step left; the reason stays with the key result', [kr().steps.map((x) => x.orderId === byNo(1043).id), kr().leftOut[byNo(1043).id].reason, kr().leftOut[byNo(1043).id].by],
      [[false, false], 'The customer may move it to Q1', 'toru@celadyne.com']);
    s.eq('listed as left out, to read again', readers().map((x) => [x.reading, x.sub, x.canLeave, x.canBack]), [['Left out', 'The customer may move it to Q1', false, true]]);
    s.ok(byNo(1043).history.every((h) => !/left out/i.test(h.what)), 'the order itself doesn’t change');
    s.click('Read it again in Deliver Ridgeline’s Q4 orders');
    s.eq('read again: a new step, nothing left out', [kr().steps.map((x) => x.orderId === byNo(1043).id), kr().leftOut], [[false, false, true], undefined]);
    /* Sales cancels PO-1042: at the next change here its step leaves */
    s.c.mutate((Dd) => { Dd.orders.orders[byNo(1042).id].cancelled = { at: 1, on: D('2026-10-13'), by: 'sam@celadyne.com', reason: 'Withdrawn' }; }); s.render();
    s.eq('a cancelled order’s step leaves', kr().steps.map((x) => byNo(1038).id === x.orderId ? 'PO-1038' : byNo(1043).id === x.orderId ? 'PO-1043' : 'PO-1042'), ['PO-1038', 'PO-1043']);
    s.c.closeAllSheets(); s.render();
    s.click('Key results', { within: 'Objective sections' });
    s.eq('equal weights shared again', s.vals.kr.rows.find((x) => x.id === kr().id).ms.rows.map((x) => [x.name, x.weight]), [['PO-1038 · Ridgeline Power', '50.0%'], ['PO-1043 · Ridgeline Power', '50.0%']]);
    s.clean('patch b exec readers');
  });

  s.step('November 10, Patch B, Execution: who may: an engineer who doesn’t own the objective only reads; read-only only reads', () => {
    fresh('priya@celadyne.com'); tab();
    s.ok(!s.vals.ord.tab.canPick && !s.has('Tick PO-1038, Ridgeline Power'), 'no ticks for someone who neither owns nor leads it');
    openRow(1038, 'Ridgeline Power');
    s.ok(!s.vals.ord.order.hasReaders, 'no key result reads it, and she can’t add one: no section');
    fresh('toru@celadyne.com'); s.c.setState({ ro: true }); s.render(); tab();
    s.ok(!s.vals.ord.tab.canPick, 'read-only: no ticks');
    s.clean('patch b exec who');
  });
}
if (APP === 'sales') {
  const DK = 'BIZ-DIV-BD', OBJ = 'OBJ-BD-2026Q4-01';
  s.step('November 10, Patch B, Sales: a KPI on just the orders ticked; the order lists it; leave it out, read it again', () => {
    fresh('sam@celadyne.com'); tab();
    s.click('~All', ZONE('Which orders'));
    s.check('Tick PO-1036, Ridgeline Power', true);
    s.check('Tick PO-1041, Tamarack Energy', true);
    s.eq('two orders', s.vals.ord.tab.pick.text, '2 orders ticked · $15,500');
    s.click('Clear', { within: 'Orders ticked' });
    s.ok(!s.vals.ord.tab.hasPick && !s.c.state.ord_pick, 'cleared');
    s.check('Tick PO-1036, Ridgeline Power', true);
    s.check('Tick PO-1041, Tamarack Energy', true);
    s.click('Use in a key result', { within: 'Orders ticked' });
    s.click('A KPI on just these orders', ED);
    s.eq('a KPI: no milestones to set', [UK().isKpi, UK().hasRows, UK().saveLabel, s.has('A step is done when its order', ED)], [true, false, 'Create key result and add a KPI', false]);
    s.type('Name', 'Ship the membrane orders on time', ED);
    s.click('Create key result and add a KPI', ED);
    const kr = krsIn(DK).find((x) => x.statement === 'Ship the membrane orders on time');
    s.eq('a KPI-based key result first', [kr.trackingType, kr.objectiveId], ['kpi', OBJ]);
    s.eq('then Add KPI, only these orders ticked', [sheetKind(), pb().isOrders, pb().ordOnly, pb().measures.filter((m) => m.on).map((m) => m.label), pb().ordPeriod.v, pb().handOut],
      ['pull.build', true, true, ['Orders complete and on time'], '', '2 ticked; new orders don’t join']);
    s.eq('PO-1036 shipped on time; PO-1041 isn’t due yet; the others can be ticked too', [pb().tiles.map((t) => [t.label, t.value]), items().map((x) => [x.name, x.val, x.text])],
      [[['Share complete and on time', '100%']], [['PO-1036 · Ridgeline Power', 'On time', 'counted'], ['PO-1038 · Ridgeline Power', '—', 'Not in the picked list'], ['PO-1041 · Tamarack Energy', '—', 'Not due yet, Oct 16'],
        ['PO-1042 · Sawtooth H2 Hub', '—', 'Not in the picked list'], ['PO-1043 · Ridgeline Power', '—', 'Not in the picked list']]]);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, kr.id)[0];
    s.eq('saved on just these two', [k.pull.follow, k.pull.items.map((id) => doc().orders[id].no), k.pull.measure], [false, [1036, 1041], 'completeOnTime']);
    /* PO-1036's own list */
    tab(); s.click('~All', ZONE('Which orders')); openRow(1036, 'Ridgeline Power');
    s.eq('Key results that read it', readers().map((x) => [x.app, x.kr, x.what, x.reading, x.sub, x.canLeave]),
      [['Sales', 'Ship the membrane orders on time', 'Orders complete and on time', 'On time', 'Shipped complete Oct 2, held to Oct 5', true]]);
    s.click('Leave it out of Ship the membrane orders on time');
    answerDlg('A sample order, not a sale');
    s.eq('out of the picked list, the reason kept', [k.pull.items.map((id) => doc().orders[id].no), k.pull.why[byNo(1036).id].reason], [[1041], 'A sample order, not a sale']);
    s.eq('listed as left out', readers().map((x) => [x.reading, x.sub, x.canBack]), [['Left out', 'A sample order, not a sale', true]]);
    s.click('Read it again in Ship the membrane orders on time');
    s.eq('read again', [k.pull.items.map((id) => doc().orders[id].no), k.pull.why], [[1041, 1036], undefined]);
    s.clean('patch b sales kpi');
  });

  s.step('November 10, Patch B, Sales: milestones done when paid, from one order’s sheet; a KPI following every order leaves one out by hand', () => {
    fresh('sam@celadyne.com'); tab();
    s.click('~All', ZONE('Which orders'));
    openRow(1036, 'Ridgeline Power');
    s.eq('no key result reads it yet; Sam can make one', [s.vals.ord.order.readers.none, s.vals.ord.order.readers.canUse], [true, true]);
    s.click('Use in a key result', { within: 'Key results that read it' });
    s.eq('for this one order', [UK().sub, UK().name], ['PO-1036 · $3,100', 'Deliver PO-1036']);
    s.eq('a catalog order: its own steps', UK().atOpts.map((x) => x.label), ['Ships complete', 'Is agreed', 'Passes Picked and packed', 'Is delivered', 'Is invoiced', 'Is paid']);
    s.type('A step is done when its order', 'paid', ED);
    s.eq('done when paid: credit by the amount paid', [UK().credits.map((x) => x.label), UK().rows.map((r) => [r.due, r.now, r.credit])], [['When done', 'By amount paid'], [['Nov 4', 'Done Oct 9', '100%']]]);
    s.type('Name', 'Collect the pilot orders', ED);
    s.click('Create key result', ED);
    const kr = krsIn(DK).find((x) => x.statement === 'Collect the pilot orders');
    s.eq('saved', [kr.trackingType, kr.steps.map((x) => [x.orderAt, x.due, x.completion])], ['milestone', [['paid', '2026-11-04', 100]]]);
    /* a KPI that follows every order the objective takes: leave one out by hand, on the order */
    s.c.mutate((Dd) => { Dd.docs[DK].kpis.push({ id: 'KPI-PB-1', objectiveId: OBJ, hostType: 'keyResult', hostId: kr.id, groupId: null, isDefiner: true, name: 'Order value received', targetType: 'statistical', statistic: 'sum', direction: 'up', target: 300000, unit: '$',
      pull: { v: 1, each: 'order', measure: 'booked', states: [], window: 'd30', scope: { orders: 'taken', product: '', quarter: 'current', customer: '', process: '' }, follow: true, exclude: [], by: 'sam@celadyne.com', at: 1 } }); }); s.render();
    openRow(1043, 'Ridgeline Power');
    s.eq('PO-1043 counts in the KPI', readers().map((x) => [x.kr, x.what, x.reading, x.sub]), [['Collect the pilot orders', 'Order value received', '$186,000', 'PO received Oct 12']]);
    s.click('Leave it out of Collect the pilot orders');
    answerDlg('Counted in the Q3 plan already');
    const k = s.c.D.docs[DK].kpis.find((x) => x.id === 'KPI-PB-1');
    s.eq('left out by hand', [k.pull.exclude.map((id) => doc().orders[id].no), k.pull.why[byNo(1043).id].reason, readers().map((x) => [x.reading, x.sub, x.canBack])],
      [[1043], 'Counted in the Q3 plan already', [['Left out', 'Counted in the Q3 plan already', true]]]);
    s.click('Read it again in Collect the pilot orders');
    s.eq('back in', [k.pull.exclude, k.pull.why], [[], undefined]);
    s.clean('patch b sales paid');
  });
}

/* ====================================================================== November 13: what's ordered, PO numbers and the order sheet kept
   today (canvas row 5; Patch 1 of orders by product type): the type picked on Add order, the PO number made from the customer,
   the type and the number, every field of the sheet on New order, the technical update and the delivery */
const typed = () => {
  const pr = (id) => s.c.D.portfolio.products.find((p) => p.id === id);
  pr('PRD-FC-1').kind = 'membrane'; pr('PRD-EL-1').kind = 'stack'; pr('PRD-EL-2').kind = 'system';
  s.c.__ordNumbered = null; s.c.bump(); s.render();
};
const rowRef = (ref) => rows().find((r) => r.title.indexOf(ref + ' ') === 0);
const toks = () => s.vals.ord.add.poToks.map((t) => t.t).join('');
if (APP === 'sales') {
  s.step('November 13, Sales: no type on the catalog: everything reads as before', () => {
    fresh('sam@celadyne.com'); tab();
    s.eq('no type chips, no tags, today’s numbers', [s.vals.ord.tab.hasKinds, rows().some((r) => r.hasKind), rows().map((r) => r.title)[0]], [false, false, 'PO-1042 · Sawtooth H2 Hub']);
    s.click('Add order');
    s.eq('the five cards, none picked; the PO number waits for the customer and the type', [s.vals.ord.add.cards.map((c) => c.label + (c.on === 'true' ? ' (picked)' : '')), toks()],
      [['Membrane', 'CCM', 'Unitized CCM or MEA', 'Stack', 'System'], '···-···-1044']);
    s.type('Customer', 'Ridgeline Power', ED);
    s.type('Line 1 product', 'PRD-EL-1', ED);
    s.eq('a product with no type: no type, no spec, the number as today', [toks(), s.vals.ord.add.hasSpecs, s.vals.ord.add.sub, s.c.draft().lines[0].unit], ['RID-···-1044', false, 'Close three utility pilot agreements · will be PO-1044', '']);
    s.clean('untyped');
  });

  s.step('November 13, Sales: Add order by type; the PO number builds as the sheet fills; the sheet kept today, field by field', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.eq('orders already added take the new format, their number kept, once their type is known', [1036, 1038, 1041, 1042, 1043].map((n) => byNo(n).ref), ['RID-MEM-1036', 'RID-STK-1038', 'TAM-MEM-1041', 'SAW-STK-1042', 'RID-STK-1043']);
    s.eq('their customers’ codes are kept', doc().numbering.customers, { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' }, 'tamarack energy': { name: 'Tamarack Energy', code: 'TAM' }, 'sawtooth h2 hub': { name: 'Sawtooth H2 Hub', code: 'SAW' } });
    s.eq('the tab: each names its type; chips filter by it', [rows().map((r) => r.title), rowRef('TAM-MEM-1041').kind, s.vals.ord.tab.kinds.map((x) => x.label + ' ' + x.n)],
      [['SAW-STK-1042 · Sawtooth H2 Hub', 'RID-STK-1043 · Ridgeline Power', 'TAM-MEM-1041 · Tamarack Energy', 'RID-STK-1038 · Ridgeline Power'], 'Membrane', ['All 4', 'Membrane 1', 'Stack 3']]);
    s.click('~Membrane', ZONE('ord-kinds'));
    s.eq('Membrane: one', rows().map((r) => r.title), ['TAM-MEM-1041 · Tamarack Energy']);
    s.click('~All', ZONE('ord-kinds'));
    s.eq('search finds an order by its old number', s.ns.MODS.ord.search(s.c, s.c.ctx, 'PO-1043').map((r) => r.label), ['RID-STK-1043 · Ridgeline Power']);
    s.click('Add order');
    s.click('~Membrane', ZONE('ord-what'));
    const l1 = () => s.vals.ord.add.lines[0];
    s.eq('Membrane picked: line 1 lists the membranes, counted in samples', [s.vals.ord.add.cards[0].on, l1().prodOpts.map((o) => o.label), s.c.draft().lines[0].unit, toks()],
      ['true', ['Choose a product', 'HP membrane', 'Custom item, Membrane'], 'samples', '···-MEM-1044']);
    s.type('Customer', 'Tamarack Energy', ED);
    s.eq('a customer with orders: its code', [s.vals.ord.add.askCode, toks(), s.vals.ord.add.sub], [false, 'TAM-MEM-1044', 'Close three utility pilot agreements · will be TAM-MEM-1044']);
    s.type('Customer', 'Bluefin Hydrogen', ED);
    s.eq('a new customer is asked for its code: its first three letters', [s.vals.ord.add.askCode, s.vals.ord.add.custCode, s.vals.ord.add.codeHint, toks()], [true, 'BLU', 'New: no orders yet. Its first three letters; change it before saving.', 'BLU-MEM-1044']);
    s.type('~Customer code', 'tam', ED);
    s.eq('another customer’s code is refused, with free letters offered', [s.vals.ord.add.codeHint, toks()], ['Tamarack Energy has TAM. Try BLU.', '···-MEM-1044']);
    s.type('~Customer code', 'bfh', ED);
    s.type('Point of contact', 'Dana Whitfield', ED);
    s.type('Line 1 product', 'PRD-FC-1', ED);
    s.type('Line 1 model', 'MDL-FC-1-1', ED);
    s.type('Line 1 quantity', '10', ED);
    s.type('Line 1 unit price', '120', ED);
    s.eq('the membrane’s spec is asked, its dimensions first', [s.vals.ord.add.specBlocks[0].groups.map((g) => g.title), s.vals.ord.add.specBlocks[0].groups[0].fields.filter((f) => f.isSizes).map((f) => f.label + ': ' + f.axes.map((a) => a.label).join(', ') + (f.hasTol ? ', ' + f.tolLabel : ''))],
      [['Form', 'The membrane'], ['Dimensions of each sample: Length, mm, Width, mm, Tolerance, ± mm']]);
    s.type('Line 1 dimensions of each sample length', '150', ED);
    s.type('Line 1 dimensions of each sample width', 'wide', ED);
    s.type('~Desired ship date', '2026-11-27', ED);
    s.click('Add order', { within: 'Editor' });
    s.eq('a size must be a number', s.c.sheet().err, 'Line 1: Dimensions of each sample needs its width, a number above 0.');
    s.type('Line 1 dimensions of each sample width', '150', ED);
    s.type('Line 1 dimensions of each sample tolerance', '1', ED);
    s.eq('the area worked out, each and for the order', s.vals.ord.add.specBlocks[0].calcs.map((x) => x.label + ' ' + x.text), ['Area each 225 cm²', 'Membrane for the order 0.225 m²']);
    s.type('Shipping address', 'Bluefin Hydrogen, Receiving\nAttn: Dana Whitfield', ED);
    s.type('~Country', 'Canada', ED);
    s.eq('abroad: technical will add the exporter ref', s.vals.ord.add.countryHint, 'Outside the US, so technical adds the exporter ref when it ships.');
    s.type('Order notes', 'Second round after their October screening.', ED);
    s.type('~Requirements, from the customer', '10 pieces, 150 × 150 mm, 12 µm, H⁺ form.', ED);
    s.clean('a membrane order, filled in');
    s.click('Add order', { within: 'Editor' });
    s.ok(hasToast('BFH-MEM-1044 added.'), 'added, with its PO number');
    const o = byNo(1044);
    s.eq('stored', [o.ref, o.contact, o.shipTo, o.notes, o.customerReqs, o.lines[0].kind, o.lines[0].unit, o.lines[0].spec, o.receivedOn, o.shipBy],
      ['BFH-MEM-1044', { name: 'Dana Whitfield' }, { address: 'Bluefin Hydrogen, Receiving\nAttn: Dana Whitfield', country: 'Canada' }, 'Second round after their October screening.', '10 pieces, 150 × 150 mm, 12 µm, H⁺ form.', 'membrane', 'samples', { size: { L: 150, W: 150, tol: 1 } }, D('2026-10-13'), D('2026-11-27')]);
    s.eq('its customer’s code is kept, and its count of serial numbers (November 19)', [doc().numbering.customers['bluefin hydrogen'], o.lines[0].made], [{ name: 'Bluefin Hydrogen', code: 'BFH', sn: 10 }, { names: 'CT-1 thru CT-10' }]);
    s.click('Open BFH-MEM-1044, Bluefin Hydrogen');
    const ov = () => s.vals.ord.order;
    s.eq('the order sheet: its type, who to talk to, where it ships, notes, the customer’s words', [ov().title, ov().kindTag, ov().info.map((x) => x.label + ': ' + x.value), ov().lines[0].spec, ov().facts.map((f) => f.label), ov().hasUpd],
      ['BFH-MEM-1044 · Bluefin Hydrogen', 'Membrane', ['Point of contact: Dana Whitfield', 'Ships to: Bluefin Hydrogen, Receiving, Attn: Dana Whitfield, Canada', 'Order notes: Second round after their October screening.', 'From the customer: 10 pieces, 150 × 150 mm, 12 µm, H⁺ form.'], '150 × 150 ± 1 mm', ['Customer', 'Value', 'Ship by', 'Order date'], true]);
    s.eq('its samples’ names show under the technical update, nothing recorded yet (November 19)', [ov().upd.rows.map((r) => r.items.map((x) => x.label + ': ' + x.value)), ov().upd.none, ov().upd.can], [[['Sample nomenclature: CT-1 thru CT-10']], true, false]);
    s.click('Change order');
    s.eq('changing it: the PO number is fixed; no code asked', [toks(), s.vals.ord.add.poHint, s.vals.ord.add.askCode, s.c.draft().contact], ['BFH-MEM-1044', 'Fixed once the order is added.', false, 'Dana Whitfield']);
    s.type('Line 1 dimensions of each sample length', '160', ED);
    s.type('Point of contact', '', ED);
    s.click('Save changes', { within: 'Editor' });
    s.eq('changed and named; a cleared field goes', [byNo(1044).lines[0].spec.size.L, byNo(1044).history.slice(-1)[0].what, 'contact' in byNo(1044), byNo(1044).ref], [160, 'Changed: type or spec, point of contact', false, 'BFH-MEM-1044']);
    s.clean('the order sheet');
  });

  s.step('November 13, Sales: a stack picked from the catalog sets the type; the unitized CCM or MEA card asks how it is built', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Add order');
    s.type('Line 1 product', 'PRD-EL-1', ED);
    s.eq('the stack sets the card, the unit and its spec, its dimensions among it', [s.vals.ord.add.cards.find((c) => c.on === 'true').label, s.c.draft().lines[0].unit, s.vals.ord.add.specBlocks[0].groups.map((g) => g.title), s.vals.ord.add.specBlocks[0].groups[1].fields.map((f) => f.label)],
      ['Stack', 'stacks', ['Rating', 'Dimensions', 'Built with', 'Interfaces', 'Factory test', 'Warranty'], ['Height', 'Footprint', 'Weight']]);
    s.type('Line 1 unit', 'units', ED);
    s.click('~Unitized CCM or MEA', ZONE('ord-what'));
    s.eq('another card: the stack goes from line 1; a unit typed by hand stays', [s.c.draft().kind, s.c.draft().lines[0].productId, s.c.draft().lines[0].unit, s.vals.ord.add.builds.map((b) => b.label + (b.on === 'true' ? ' (picked)' : ''))],
      ['uccm', '', 'units', ['Unitized CCM (picked)', 'MEA']]);
    s.click('MEA', ZONE('Build'));
    s.click('Add custom item');
    s.eq('an MEA: a custom item takes it; the frame, its window and thickness among its spec', [s.c.draft().kind, s.c.draft().lines[1].unit, s.vals.ord.add.specBlocks.map((g) => g.title), s.vals.ord.add.specBlocks[0].groups.find((g) => g.title === 'Frame').fields.map((f) => f.label)],
      ['mea', 'pieces', ['Line 1 · Item · MEA', 'Line 2 · Item · MEA'], ['Material', 'Frame thickness', 'Adhesive', 'Frame outer size', 'Overlap onto the catalyst', 'Frame window', 'Frame to active area offset, at most', 'Drawing']]);
    s.click('~Unitized CCM or MEA', ZONE('ord-what'));
    s.eq('picked again: no type; line 2 can pick its own', [s.c.draft().kind, s.vals.ord.add.specBlocks.map((b) => [b.canType, b.groups.length])], ['', [[true, 0]]]);
    s.clean('cards');
  });

  s.step('November 13, Sales Settings: PO numbers; customer and type codes', () => {
    fresh('sam@celadyne.com'); typed();
    s.click('Settings');
    s.eq('the format, by example', s.vals.ord.settings.po.text, 'Made from the customer’s code, what’s ordered and the next number: RID-MEM-1044.');
    s.click('Edit PO numbers');
    const po = () => s.vals.ord.po;
    s.eq('customers with their codes and orders; the type codes', [po().custRows.map((r) => r.name + ' ' + r.v + ' ' + r.n), po().typeRows.map((r) => r.name + ' ' + r.v), po().looks],
      [['Ridgeline Power RID 3', 'Sawtooth H2 Hub SAW 1', 'Tamarack Energy TAM 1'], ['Membrane MEM', 'CCM CCM', 'Unitized CCM UCC', 'MEA MEA', 'Stack STK', 'System SYS'], 'RID-MEM-1044']);
    s.type('Stack code', 'MEM', ED);
    s.eq('two types can’t share a code', po().typeRows[4].bad, 'Two types can’t share MEM.');
    s.click('Save', { within: 'Editor' });
    s.eq('refused', s.c.sheet().err, 'Stack and Membrane can’t share MEM.');
    s.type('Stack code', 'stk', ED);
    s.type('Ridgeline Power code', 'rpw', ED);
    s.click('Save', { within: 'Editor' });
    s.ok(hasToast('PO numbers saved. New orders follow the change; added orders keep theirs.'), 'saved');
    s.eq('stored; added orders keep their number', [doc().numbering.customers['ridgeline power'].code, doc().numbering.types || {}, byNo(1043).ref], ['RPW', {}, 'RID-STK-1043']);
    fresh('priya@celadyne.com'); typed();
    s.click('Settings');
    s.click('View PO numbers');
    s.eq('an engineer views them only', [s.vals.ord.po.canEdit, s.vals.ord.po.closeLabel], [false, 'Close']);
    s.clean('po numbers');
  });

  s.step('November 13, Sales: Record delivery: received by, condition, and the customer’s acceptance; a rejection leaves Delivered open', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    const o = byNo(1041);
    o.lines.forEach((l) => { o.shipments.push({ id: 'sh-rest', on: D('2026-10-12'), lines: [{ lineId: l.id, qty: 20 }], carrier: 'Courier', exporterRef: 'EXP-26-0412', by: 'priya@celadyne.com' }); });
    s.c.bump(); s.render();
    s.click('Open TAM-MEM-1041, Tamarack Energy');
    s.click('Record delivery', { within: '~st-deliver' });
    const m = () => s.vals.ord.mark;
    s.eq('the delivery sheet: what shipped, then how it arrived', [m().shippedText, m().dateLabel, m().condSegs.map((x) => x.label + (x.on === 'true' ? ' (picked)' : '')), m().hasInd, m().verdictSegs.map((x) => x.label)],
      ['Shipped Mon Oct 12, Courier (2 shipments) · Exporter ref EXP-26-0412', 'Date received by customer', ['Good (picked)', 'Damaged'], false, ['Accepts', 'Accepts with notes', 'Rejects']]);
    s.type('Received by', 'Ana Ruiz, Tamarack Energy', ED);
    s.click('Damaged', ZONE('Condition on arrival'));
    s.click('Rejects', ZONE('The customer'));
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.eq('a rejection says why', s.c.sheet().err, 'Say why the customer rejects it.');
    s.type('~Notes', 'Two of the four rolls crushed in transit.', ED);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.ok(hasToast('Delivery recorded: rejected. Delivered stays open.'), 'recorded');
    s.eq('stored', [o.acceptance.name, o.acceptance.condition, o.acceptance.verdict, o.acceptance.note], ['Ana Ruiz, Tamarack Energy', 'damaged', 'rejects', 'Two of the four rolls crushed in transit.']);
    s.eq('Delivered stays open, and the order says why', [s.vals.ord.order.steps[4].acts.map((a) => a.label)[0], s.vals.ord.order.stWord, s.vals.ord.order.why, s.vals.ord.order.acceptance],
      ['Record delivery', 'Off track', 'Tamarack Energy rejected it on Oct 13.', 'Received Oct 13 by Ana Ruiz, Tamarack Energy, damaged. Tamarack Energy rejected it: Two of the four rolls crushed in transit. Recorded by Sam Rivera.']);
    s.click('Record delivery', { within: '~st-deliver' });
    s.type('Received by', 'Ana Ruiz, Tamarack Energy', ED);
    s.click('Accepts with notes', ZONE('The customer'));
    s.type('~Notes', 'Replacement rolls arrived flat and sealed.', ED);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.eq('accepted with notes: Delivered', [o.acceptance.verdict, s.vals.ord.order.sub], ['notes', 'Step 6 of 7: Invoiced · From stock']);
    s.clean('delivery');
  });
}

if (APP === 'exec') {
  s.step('November 13, Execution: the technical update: what was made, how, as made; finished and shipped mark their steps', () => {
    fresh('toru@celadyne.com'); typed(); tab();
    s.eq('the tab reads the new numbers', rows().map((r) => r.title), ['SAW-STK-1042 · Sawtooth H2 Hub', 'RID-STK-1043 · Ridgeline Power', 'RID-STK-1038 · Ridgeline Power']);
    const o = byNo(1038);
    o.lines[0].spec = { height: { H: 820, tol: 3 } };
    o.shipTo = { address: 'Ridgeline Power, Pilot site', country: 'Canada' };
    s.c.bump(); s.render();
    s.click('Open RID-STK-1038, Ridgeline Power');
    s.eq('the order sheet offers the update', [s.vals.ord.order.upd.label, s.vals.ord.order.upd.none], ['Technical update', true]);
    s.click('Technical update', { within: 'Technical update' });
    const u = () => s.vals.ord.update;
    s.eq('from the order, then what a stack records', [u().title, u().sub, u().lines[0].qty, u().lines[0].dims, u().lines[0].what, u().lines[0].namesLabel, u().lines[0].names, u().lines[0].count, u().lines[0].proc.map((p) => p.label), u().lines[0].mdims.map((f) => f.label), u().finLabel, u().finHint],
      ['Technical update', 'Update RID-STK-1038 · Ridgeline Power · Qualify the 10-cell short stack for durability testing', '4 × Tera 25-30-R5', 'Height 820 ± 3 mm', 'Stacks built', 'Stack serial numbers', 'CT-1 thru CT-4', '4', ['Cells per stack, as built', 'Compression'], ['Height as built', 'Weight as built'], 'Factory test passed', 'Marks Built and tested.']);
    s.eq('abroad: the exporter ref is asked', u().exportHint, 'Shipping to Canada: it goes on the commercial invoice.');
    s.type('Stack serial numbers', 'T25-R5-0038 to -0041', ED);
    s.type('Cells per stack, as built', 'ten', ED);
    s.click('Save update');
    s.eq('a number is checked', s.c.sheet().err, 'Cells per stack, as built must be a number.');
    s.type('Cells per stack, as built', '10', ED);
    s.type('Compression', '1.2 MPa', ED);
    s.type('Height as built, mm', '821.2', ED);
    s.type('Weight as built, kg', '640', ED);
    s.type('Notes on the build', '0040 leak tested again after re-torquing; it passed.', ED);
    s.type('~Factory test passed', '2026-10-12', ED);
    s.type('~Ship date', '2026-10-13', ED);
    s.type('~Exporter ref', 'EXP-26-0398', ED);
    s.type('Carrier', 'Freight, crated', ED);
    s.eq('what saving marks', u().says, 'Saving marks Built and tested on Oct 12 and Shipped on Oct 13.');
    s.clean('the update, filled in');
    s.click('Save update');
    s.ok(hasToast('Technical update saved. Built and tested is done. Shipped; Sales is asked to confirm delivery.'), 'saved');
    s.eq('the count kept with the finished date (November 14, row 7)', o.lines[0].made.log, [{ on: D('2026-10-12'), count: 4 }]);
    s.eq('stored on the line', o.lines[0].made && [o.lines[0].made.names, o.lines[0].made.count, o.lines[0].made.proc, o.lines[0].made.dims, o.lines[0].made.notes, o.lines[0].made.by],
      ['T25-R5-0038 to -0041', 4, { cells: 10, compression: '1.2 MPa' }, { height: { H: 821.2 }, weight: { M: 640 } }, '0040 leak tested again after re-torquing; it passed.', 'toru@celadyne.com']);
    s.eq('the steps it marks, and the shipment', [o.made.finishedOn, o.steps[2].doneOn, o.steps[2].note, o.shipments.length, o.shipments[0].exporterRef, o.shipments[0].lines, s.vals.ord.order.sub],
      [D('2026-10-12'), D('2026-10-12'), 'From the technical update', 1, 'EXP-26-0398', [{ lineId: 'l1', qty: 4 }], 'Step 5 of 7: Delivered · Built to order']);
    s.eq('the order sheet shows it', [s.vals.ord.order.upd.fin, s.vals.ord.order.upd.rows[0].items.map((x) => x.label + ': ' + x.value), s.vals.ord.order.ships[0].carrier],
      ['Factory test passed Oct 12, recorded by Toru Hayashi', ['Stack serial numbers: T25-R5-0038 to -0041', 'Number of stacks built: 4', 'Cells per stack, as built: 10', 'Compression: 1.2 MPa', 'Height as built: 821.2 mm', 'Weight as built: 640 kg', 'Notes on the build: 0040 leak tested again after re-torquing; it passed.'], 'Freight, crated · Exporter ref EXP-26-0398']);
    s.eq('the history', o.history.slice(-1)[0].what, 'Recorded the technical update: Built and tested done, shipped Oct 13');
    s.clean('after the update');
  });

  s.step('November 13, Execution: membrane samples take their customer’s next serial numbers, given when the update is saved (December 1); a step with targets waits', () => {
    fresh('toru@celadyne.com'); typed();
    const o = byNo(1043);
    o.lines = [{ id: 'l1', productId: 'PRD-FC-1', modelId: 'MDL-FC-1-1', desc: '', qty: 10, unit: 'samples', unitPrice: 120, kind: 'membrane', spec: { size: { L: 150, W: 150, tol: 1 } } }];
    o.ref = 'RID-MEM-1043';
    s.c.bump(); s.render();
    s.ns.MODS.ord.api ? null : null;
    s.ns.ORDERS.open(s.c, o.id); s.render();
    s.click('Technical update', { within: 'Technical update' });
    const u = () => s.vals.ord.update;
    s.eq('samples: Ridgeline’s next serial numbers, one a sample; the blade height, a row of how they were made (December 2); dimensions as made', [u().lines[0].names, u().lines[0].namesHint, u().lines[0].proc.map((p) => p.label).concat(u().lines[0].build.rows.filter((r) => /blade/.test(r.label)).map((r) => r.label + ': ' + r.fields[0].aria)), u().lines[0].mdims.map((f) => f.axes.map((a) => a.label).join(', ')), u().finLabel],
      ['CT-1 thru CT-10', 'Its customer’s next serial numbers, one per unit, given when you save. Rename any; “CT-1 thru CT-10” reads as each of the ten.', ['Total blade height: Total blade height, mil'], ['Length, mm, Width, mm', 'Thickness as made, µm'], 'Samples finished']);
    s.type('Number of samples made', '12', ED);
    s.eq('one a sample ordered, whatever the count made', u().lines[0].names, 'CT-1 thru CT-10');
    s.type('~Samples finished', '2026-10-13', ED);
    s.eq('before the agreement: Technical agreement is current, so nothing is marked', [u().says, u().finHint, u().canShip, u().shipLater], ['Saving records what was made. It marks no step yet.', 'Marks Built and tested once the order reaches it.', false, 'The ship date is recorded here once the order reaches Shipped.']);
    s.type('Total blade height, mil', '12.5', ED);
    if (!doc().numbering) doc().numbering = { customers: {}, types: {} };
    doc().numbering.customers['ridgeline power'] = Object.assign({ name: 'Ridgeline Power' }, doc().numbering.customers['ridgeline power'] || {}, { sn: 4 });   // given meanwhile, on another page
    s.click('Save update');
    const o2 = byNo(1043);
    s.eq('stored: the names given as it saves, past those given meanwhile; the order follows them; Ridgeline counts from them',
      [o2.lines[0].made.names, o2.lines[0].made.count, o2.lines[0].made.proc, o2.made.finishedOn, o2.serials, doc().numbering.customers['ridgeline power'].sn],
      ['CT-5 thru CT-14', 12, { blade: 12.5 }, D('2026-10-13'), true, 14]);
    s.clean('samples');
  });
}

/* November 14, row 7: on the POs, Sam's key result tracks what the POs bring in, membrane m² from membrane and CCM
   orders, against a target he types; units of one type count that type's lines */
if (APP === 'sales') {
  s.step('November 14, row 7, Sales: on the POs: membrane m² on the POs against a target typed; CCMs ordered', () => {
    const KR = 'KR-BD-2026Q4-01-2', KRL = 'KR2 Grow qualified pipeline to $4.5 M', DK = 'BIZ-DIV-BD';
    fresh('sam@celadyne.com');
    s.c.mutate((Dd) => {
      const os = Dd.orders.orders, at = (no) => Object.keys(os).map((k) => os[k]).find((o) => o.no === no);
      Object.assign(at(1041).lines[0], { kind: 'membrane', qty: 2, unit: 'rolls', spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } } });
      Object.assign(at(1036).lines[0], { kind: 'ccm', qty: 250, unit: 'pieces', spec: { membrane: { L: 100, W: 100 } } });
      at(1036).lines.push({ id: 'l2', productId: 'PRD-FC-1', kind: 'membrane', qty: 4, unit: 'samples', unitPrice: 150, spec: { size: { L: 150, W: 150 } } });
    }); s.render();
    krTab(); openKR(KR, KRL);
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    s.click('~On the POs', { tag: 'button', within: 'Track' });
    s.click('From the spec', { tag: 'button', within: 'Amount' });
    s.check('Read CCM lines', true, ED);
    s.eq('membrane m² on the POs this quarter, membrane and CCM lines, as each PO arrived', [pb().tiles.map((t) => [t.label, t.value, t.target]), items().map((x) => [x.name, x.val]), pb().tgHints.map((x) => x.text), pb().hasStage],
      [[['Total', '42.59 m²', 'No target yet']], [['RID-CCM-1036 · Ridgeline Power · line 1', '2.5 m²'], ['RID-CCM-1036 · Ridgeline Power · line 2', '0.09 m²'], ['TAM-MEM-1041 · Tamarack Energy', '40 m²']],
        ['Total: yours to set; nothing in the orders says how much should be ordered.'], false]);
    s.type('Total, target', '50', ED);
    s.click('Add KPI', ED);
    const k = kpisOn(DK, KR).find((x) => x.pull && x.pull.measure === 'specCalc');
    s.eq('saved on the POs: the target his', [k.target, k.direction, kRow(KR, k.name).cur, kRow(KR, k.name).crit], [50, 'up', '42.59 m²', '≥ 50 m²']);
    /* units of one type: the CCMs on the POs, PO-1036's samples left out */
    s.click('Add KPI', { within: 'kpi-t:keyResult:' + KR });
    s.click('From the orders', ED);
    s.click('~On the POs', { tag: 'button', within: 'Track' });
    s.click('Units', { tag: 'button', within: 'Amount' });
    s.eq('units on the POs, every type: 2 rolls, 254 pieces and samples, 7 stacks', [pb().tiles.map((t) => [t.label, t.value]), pb().measDesc.slice(0, 22), pb().hasOrdType], [[['Total', '263 units']], 'Each order’s units, ca', true]);
    s.type('Type', 'ccm', ED);
    s.eq('a type picked: its lines only', [pb().tiles.map((t) => t.value), items().map((x) => [x.name, x.val])], [['250 units'], [['RID-CCM-1036 · Ridgeline Power', '250 units']]]);
    s.clean('on the POs');
  });
}

if (APP === 'mine') {
  s.step('November 13, My Projects: steps waiting on a person name the new PO numbers', () => {
    fresh('toru@celadyne.com'); typed();
    s.flush(0); s.render();
    s.eq('Toru: agree RID-STK-1043', s.vals.ord.needs.rows.map((r) => r.text), ['Agree requirements: RID-STK-1043, Ridgeline Power']);
    s.clean('needs');
  });
}

if (APP === 'plan') {
  s.step('November 13, Planning: Edit product sets its type', () => {
    fresh();
    s.ns.PED.open(s.c, s.c.ctx, 'product', 'PRD-EL-1'); s.render();
    const f = s.vals.ped.edit.fields.find((x) => x.key === 'kind');
    s.eq('Product type, after Code', [f.label, f.opts.map((o) => o.label), s.vals.ped.edit.fields.map((x) => x.key)], ['Product type', ['No type yet', 'Membrane', 'CCM', 'Unitized CCM', 'MEA', 'Stack', 'System', 'Varies by model'], ['name', 'divisionId', 'code', 'kind', 'orderProcessId', 'order']]);
    s.type('Product type', 'stack', ED);
    s.click('Save product', ED);
    s.eq('stored', s.c.D.portfolio.products.find((p) => p.id === 'PRD-EL-1').kind, 'stack');
    s.ns.PED.open(s.c, s.c.ctx, 'product', 'PRD-EL-2'); s.render();
    s.click('Save product', ED);
    s.ok(!('kind' in s.c.D.portfolio.products.find((p) => p.id === 'PRD-EL-2')), 'left empty, no type is stored');
    s.clean('product type');
  });
}

/* ====================================================================== November 13, Patch 2: each type's spec (boards 5.2 to 5.6), the
   values worked out from it, the checks it makes (ticked by default), how it ships; Technical agreement on a From stock order */
const blockOf = (i) => s.vals.ord.add.specBlocks[i || 0];
const groupOf = (title, i) => blockOf(i).groups.find((g) => g.title === title);
if (APP === 'sales') {
  s.step('Patch 2, Sales: a stack’s spec, what’s worked out, its checks ticked, one unticked, how it ships', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Add order');
    s.type('Customer', 'Ridgeline Power', ED);
    s.type('Line 1 product', 'PRD-EL-1', ED);
    s.type('Line 1 model', 'MDL-EL-1-1', ED);
    s.type('Line 1 quantity', '2', ED);
    s.type('Line 1 unit price', '93000', ED);
    s.eq('needed and not given yet', blockOf().missing, 'Still to give: cells, active area, current density, rated power and H₂ outlet pressure. Technical needs them to build it.');
    [['Line 1 cells', '22'], ['Line 1 active area', '300'], ['Line 1 current density', '2'], ['Line 1 rated power', '25'], ['Line 1 cell voltage', '1.9'], ['Line 1 H₂ outlet pressure', '30'],
      ['Line 1 height', '820'], ['Line 1 height tolerance', '3'], ['Line 1 runs per stack', '3'], ['Line 1 leak test at', '42'], ['Line 1 process ports', 'Per drawing ICD-T25 rev B']].forEach((x) => s.type(x[0], x[1], ED));
    s.click('Balanced', ZONE('Line 1 pressure'));
    s.check('Line 1 thermocouples at the inlet and outlet', true, ED);
    s.click('Wet, DI water', ZONE('Line 1 preserved'));
    s.eq('worked out: the current, the hydrogen (I·N/2F) and the power at the voltage limit', blockOf().calcs.map((x) => x.label + ' ' + x.text), ['Rated current 600 A', 'Hydrogen made 11.91 kg/day at rated current, all current to hydrogen', 'Power at the voltage limit 25.08 kW']);
    s.eq('nothing still to give', blockOf().hasMissing, false);
    s.eq('the checks, ticked', s.vals.ord.add.checkRows.map((c) => [c.kind, c.name, c.target, c.on]), [
      ['Sample count', 'Factory test runs', '3 per unit', true], ['KPI', 'Stack power at rated current', '≥ 25 kW', true], ['KPI', 'Cell voltage at 2 A/cm²', '≤ 1.9 V', true], ['KPI', 'H₂ outlet pressure', '≥ 30 bar', true],
      ['Dimension', 'Stack height', '820 ± 3 mm', true], ['Pass or fail', 'Leak test at 42 bar', 'Pass', true], ['Document', 'Factory test report', 'Attached', true]]);
    s.check('Check Leak test at 42 bar', false, ED);
    s.eq('unticked, it stays listed', [s.vals.ord.add.checkRows[5].on, s.vals.ord.add.checksSays], [false, '6 checks made from the spec. Each ticked one becomes a target in Execution, as the requirements typed below do.']);
    s.eq('none typed in: said so, without repeating what the checks say', [s.vals.ord.add.noChecks, s.vals.ord.add.noReqsText], [false, 'No requirements typed in. A catalog order needs none.']);
    s.type('~Desired ship date', '2026-12-18', ED);
    s.clean('a stack, its spec filled in');
    s.click('Add order', { within: 'Editor' });
    s.ok(hasToast('RID-STK-1044 added.'), 'added');
    const o = byNo(1044), l = o.lines[0];
    s.eq('stored: the spec, how it ships, the check unticked', [l.kind, l.spec.cells, l.spec.height, l.spec.pmode, l.spec.tc, l.spec.ports, l.ships, l.unchecked],
      ['stack', { V: 22 }, { H: 820, tol: 3 }, 'bal', true, 'Per drawing ICD-T25 rev B', { preserve: 'wet' }, ['leak']]);
    s.eq('its checks are requirements, each from its line’s spec', o.requirements.map((q) => [q.id.replace(l.id, 'L'), q.name, q.fromSpec.key, q.sampleId ? q.sampleId.replace(l.id, 'L') : '']), [
      ['rs-L-runs', 'Factory test runs', 'runs', ''], ['rs-L-power', 'Stack power at rated current', 'power', 'rs-L-runs'], ['rs-L-cellV', 'Cell voltage at 2 A/cm²', 'cellV', 'rs-L-runs'],
      ['rs-L-pressure', 'H₂ outlet pressure', 'pressure', ''], ['rs-L-height', 'Stack height', 'height', ''], ['rs-L-fat', 'Factory test report', 'fat', '']]);
    s.click('Open RID-STK-1044, Ridgeline Power');
    s.eq('the order sheet shows its spec, what’s worked out and how it ships', s.vals.ord.order.specs[0].rows.map((r) => r.label), ['Rating', 'Dimensions', 'Interfaces', 'Factory test', 'Worked out', 'Ships as']);
    s.eq('in words', [s.vals.ord.order.specs[0].rows[2].value, s.vals.ord.order.specs[0].rows[5].value], ['Process ports: Per drawing ICD-T25 rev B; Thermocouples at the inlet and outlet', 'Wet, DI water; Crated with shock and tilt indicators']);
    s.click('Change order');
    s.eq('changing it: the checks come from the spec, not typed in', [s.c.draft().requirements.length, s.vals.ord.add.checkRows.filter((c) => c.on).length], [0, 6]);
    s.check('Check Leak test at 42 bar', true, ED);
    s.type('Line 1 rated power', '26', ED);
    s.click('Save changes', { within: 'Editor' });
    const o2 = byNo(1044);
    s.eq('ticked again and changed: the checks follow; off the Tera 25-30-R5’s catalog 25 kW', [o2.requirements.find((q) => q.fromSpec.key === 'power').target, o2.requirements.some((q) => q.fromSpec.key === 'leak'), o2.offCatalog, o2.history.slice(-1)[0].what],
      [26, true, true, 'Changed: type or spec, checks from the spec']);
    s.clean('the stack order');
  });

  s.step('Patch 2, Sales: a From stock membrane skips Technical agreement with only the checks its spec makes; a requirement typed in asks', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Add order');
    s.click('~Membrane', ZONE('ord-what'));
    s.type('Customer', 'Tamarack Energy', ED);
    s.type('Line 1 product', 'PRD-FC-1', ED);
    s.type('Line 1 quantity', '10', ED);
    s.type('Line 1 dimensions of each sample length', '150', ED);
    s.type('Line 1 dimensions of each sample width', '150', ED);
    s.type('Line 1 dimensions of each sample tolerance', '1', ED);
    s.type('Line 1 thickness', '12', ED);
    s.type('Line 1 thickness tolerance', '0.5', ED);
    s.click('Electrolyzer', ZONE('Line 1 what it’s for'));
    s.check('Line 1 radical scavenger (cerium)', true, ED);
    s.eq('the membrane’s checks', s.vals.ord.add.checkRows.map((c) => c.name + ': ' + c.target), ['Dimensions: L 150 ± 1 mm × W 150 ± 1 mm · Area 222.01 to 228.01 cm² (225 nominal)', 'Thickness: 12 ± 0.5 µm', 'Certificate of analysis: Attached']);
    s.eq('From stock, only the checks from its spec: the agreement is skipped', s.vals.ord.add.ask, 'Technical agreement is skipped: catalog items with no added requirements.');
    s.click('Add requirement');
    s.click('~Pass or fail A check');
    s.type('Name', 'Retained sample kept', { within: 'Requirement 1: Pass or fail' });
    s.ok(!/skipped/.test(s.vals.ord.add.ask), 'one typed in: technical is asked');
    s.click('Remove Retained sample kept');
    s.click('Roll goods', ZONE('Line 1 form'));
    s.eq('roll goods ask for rolls instead, and drop the samples’ size and its check', [groupOf('Form').fields.map((f) => f.label), s.vals.ord.add.checkRows.map((c) => c.name)], [['Form', 'Roll width', 'Length per roll', 'Rolls'], ['Thickness', 'Certificate of analysis']]);
    s.click('Samples, cut to size', ZONE('Line 1 form'));
    s.type('~Desired ship date', '2026-11-27', ED);
    s.click('Add order', { within: 'Editor' });
    const o = byNo(1044);
    s.eq('stored; the agreement skipped', [o.lines[0].spec, o.requirements.map((q) => q.fromSpec.key), s.ns.ORD.steps(o, s.c.D.portfolio, []).find((r) => r.step.done === 'answer').skipped],
      [{ form: 'samples', size: { L: 150, W: 150, tol: 1 }, thick: { V: 12, tol: 0.5 }, use: 'ez', scavenger: true }, ['size', 'thick', 'coa'], true]);
    s.clean('the membrane order');
  });
}

if (APP === 'sales') {
  s.step('Patch 2, Sales: a custom CCM line: both areas and loadings, the metal worked out, test cells their own count; an MEA adds its layers', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Add order');
    s.click('CCM Catalyst-coated membrane, by the piece', ZONE('ord-what'));
    s.type('Customer', 'Rockfish Hydrogen', ED);
    s.type('Line 1 product', '__custom', ED);
    s.type('Line 1 custom item', 'TC-50 CCM', ED);
    s.type('Line 1 quantity', '40', ED);
    [['Line 1 membrane area length', '100'], ['Line 1 membrane area width', '100'], ['Line 1 membrane area tolerance', '1'], ['Line 1 active area length', '70.7'], ['Line 1 active area width', '70.7'],
      ['Line 1 active area tolerance', '0.5'], ['Line 1 registration', '0.3'], ['Line 1 anode loading', '0.4'], ['Line 1 anode loading tolerance', '0.04'], ['Line 1 cathode loading', '0.3'], ['Line 1 cathode loading tolerance', '0.03'],
      ['Line 1 test cells', '2'], ['Line 1 test-cell voltage', '1.9'], ['Line 1 test current density', '2']].forEach((x) => s.type(x[0], x[1], ED));
    s.eq('worked out from the areas and loadings', blockOf().calcs.map((x) => x.label + ' ' + x.text), ['Membrane area 100 cm²', 'Active area 49.98 cm², 50% of the membrane', 'Catalyst-free border 14.65 mm a side', 'Membrane for the order 0.4 m²', 'Anode metal 19.99 mg each, 0.8 g in all', 'Cathode metal 15 mg each, 0.6 g in all']);
    s.eq('the checks: loadings within tolerance, both areas, registration, the visual check, test cells read on their own count', s.vals.ord.add.checkRows.map((c) => c.name + ': ' + c.target), [
      'Anode loading: 0.36 to 0.44 mg/cm²', 'Cathode loading: 0.27 to 0.33 mg/cm²', 'Membrane area: L 100 ± 1 mm × W 100 ± 1 mm · Area 98.01 to 102.01 cm² (100 nominal)', 'Active area: L 70.7 ± 0.5 mm × W 70.7 ± 0.5 mm · Area 49.2804 to 50.6944 cm² (49.9849 nominal)',
      'Anode to cathode registration: ≤ 0.3 mm', 'No pinholes, cracks or bare spots: Pass', 'Test cells: 2 in all', 'Cell voltage at 2 A/cm²: ≤ 1.9 V', 'Certificate of analysis, with loading maps: Attached']);
    s.eq('a field named as its group shows no label of its own; one value still to give', [groupOf('What it’s for').fields.map((f) => f.hasLab), groupOf('Membrane area').fields[0].many, groupOf('Active area').fields[0].many, blockOf().missing],
      [[false, true, true], false, false, 'Still to give: what it’s for. Technical needs this to build it.']);
    s.click('Add custom item');
    s.type('Line 2 custom item', 'Spare MEAs', ED);
    s.type('Line 2 type', 'mea', ED);
    s.eq('line 2 picks its own type: an MEA, with its layers and assembly; in pieces', [blockOf(1).title, blockOf(1).groups.map((g) => g.title).slice(-3), s.c.draft().lines[1].unit], ['Line 2 · Spare MEAs · MEA', ['Thickness', 'Diffusion layers', 'Assembly'], 'pieces']);
    s.clean('a CCM and spare MEAs');
  });
}

if (APP === 'exec') {
  s.step('Patch 2, Execution: the answer shows each line’s spec; the technical update, each requirement’s result from its targets', () => {
    fresh('toru@celadyne.com'); typed();
    const o = byNo(1043);
    o.lines[0].spec = { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, power: { V: 25 }, pressure: { V: 30 } };
    o.lines[0].ships = { preserve: 'dry' };
    s.c.bump(); s.render();
    tab();
    s.click('Open RID-STK-1043, Ridgeline Power');
    s.click('Answer', { within: 'Technical agreement' });
    s.eq('what Sales sent: each line’s spec and how it ships', s.vals.ord.answer.lineList[0].spec.map((x) => x.text), ['Rating: 22 cells; Active area 300 cm²; Current density 2 A/cm²; Rated power 25 kW; H₂ outlet pressure 30 bar', 'Ships as: Dry, nitrogen purged; Crated with shock and tilt indicators']);
    s.click('Agree with deviations', ZONE('Answer'));
    s.type('Deviations', 'Outlet 28 bar, as rated.', ED);
    s.click('Record agreement');
    s.click('Technical update', { within: 'Technical update' });
    s.eq('each requirement with its result, read from its target: none read yet', s.vals.ord.update.results.map((r) => [r.name, r.cur, r.word]).slice(0, 2), [['Stack power at rated current', 'No reading', 'Waits'], ['H₂ outlet pressure', 'No reading', 'Waits']]);
    s.clean('results');
    fresh('toru@celadyne.com'); typed(); tab();
    s.click('Open RID-STK-1038, Ridgeline Power');
    s.click('Technical update', { within: 'Technical update' });
    s.eq('an order not tracked: its results wait for its targets', [s.vals.ord.update.hasResults, s.vals.ord.update.noResults, s.vals.ord.update.noResultsText], [false, true, 'Each requirement’s result shows here once the order is tracked in Execution: its readings go on the targets, as today.']);
  });
}

/* ====================================================================== November 13, Patch 3: a system's payment schedule (each milestone its own
   invoice: 30% with the order, 60% on shipping, 10% at site acceptance), factory acceptance, installed and site acceptance (board 5.6) */
const pay = () => s.vals.ord.add.pay;
const planRows = () => s.vals.ord.order.plan.rows.map((r) => [r.name, r.amount, r.sent, r.due, r.st]);
if (APP === 'sales') {
  s.step('Patch 3, Sales: a system on System with site acceptance pays in milestones; the schedule edited and saved', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Add order');
    s.type('Customer', 'Sawtooth H2 Hub', ED);
    s.type('Line 1 product', 'PRD-EL-2', ED);
    s.type('Line 1 quantity', '1', ED);
    s.type('Line 1 unit price', '690000', ED);
    s.eq('the Tera system follows Built to order in the sample: one invoice, as before', [s.c.draft().processId, pay().one, pay().oneText, pay().canSplit], ['built-to-order', true, 'One invoice, recorded at Invoiced, due Net 30.', true]);
    s.type('~Order process', 'system', ED);
    s.eq('System with site acceptance: its schedule, 30/60/10 of $690,000', pay().rows.map((r) => [r.at, r.share, r.amount, r.locked]), [['po', '30', '$207,000', false], ['ship', '60', '$414,000', false], ['sat', '10', '$69,000', false]]);
    s.eq('each picks its step: any but Paid', pay().rows[0].atOpts.map((o) => o.label), ['With the order', 'Technical agreement', 'Built', 'Factory acceptance', 'On shipping', 'On delivery', 'Installed', 'Site acceptance']);
    s.eq('its steps, as board 5.6', s.vals.ord.add.steps.map((x) => x.name), ['PO received', 'Technical agreement', 'Built', 'Factory acceptance', 'Shipped', 'Received at site', 'Installed', 'Site acceptance', 'Paid']);
    s.eq('in all', [pay().total, pay().canOne], ['In all 100% · $690,000', false]);
    s.type('Milestone 1 share', '20', ED);
    s.eq('a share changed: what it adds up to is said, in red', [pay().total, pay().totalCls, pay().rows[0].amount], ['In all 90% · $690,000', 'sub tx-bad', '$138,000']);
    s.type('~Desired ship date', '2027-03-12', ED);
    s.click('Tentative', { within: 'How firm is the date' });
    s.click('Add order', ED);
    s.eq('not saved until they add up to 100%', s.c.sheet().err, 'The milestones add up to 90%; they must add up to 100%.');
    s.type('Milestone 2 share', '70', ED);
    s.click('Add a milestone', ED);
    s.eq('a milestone added on a step not used yet, with nothing left to share', pay().rows.map((r) => [r.at, r.share]).slice(-1), [['agree', '']]);
    s.click('Remove milestone 4', ED);
    s.clean('the schedule');
    s.click('Add order', ED);
    s.ok(hasToast('SAW-SYS-1044 added.'), 'added');
    const o = byNo(1044);
    s.eq('stored: on System with site acceptance, its schedule', [o.processId, o.payPlan.map((m) => m.share + '@' + m.at), o.steps.length, !!o.invoice], ['system', ['20@po', '70@ship', '10@sat'], 9, false]);
    s.click('Open SAW-SYS-1044, Sawtooth H2 Hub');
    s.eq('the order sheet: each milestone, its invoice to record or when it will be', planRows(), [
      ['20% with the order', '$138,000', 'To record', 'about Nov 12', 'Not sent'], ['70% on shipping', '$483,000', 'Once Shipped is done, about Mar 12, 2027', 'about Apr 11, 2027', 'Not sent'],
      ['10% at site acceptance', '$69,000', 'Once Site acceptance is done, about Apr 2, 2027', 'about May 2, 2027', 'Not sent']]);
    s.click('Record invoice for 20% with the order');
    s.eq('the invoice sheet: the milestone, its step and its amount', [s.vals.ord.mark.title, s.vals.ord.mark.sub, s.vals.ord.mark.amount, s.vals.ord.mark.valueText],
      ['Record invoice: SAW-SYS-1044 · 20% with the order', 'Sawtooth H2 Hub · invoiced at PO received, order step 1 of 9', '138000', 'The milestone is 20% of the order’s $690,000: $138,000.']);
    s.type('Invoice', 'INV-2026-201', ED);
    s.click('Record invoice', ED);
    s.ok(hasToast('Invoice recorded.'), 'recorded');
    s.eq('stored on its milestone', [byNo(1044).payPlan[0].invoice.number, byNo(1044).payPlan[0].invoice.amount, byNo(1044).history.slice(-1)[0].what],
      ['INV-2026-201', 138000, 'Recorded invoice INV-2026-201 for 20% with the order, $138,000, due Nov 12']);
    s.click('Record payment on INV-2026-201');
    s.eq('the payment sheet: the invoice it pays, what is left on it', [s.vals.ord.mark.hasPayInv, s.vals.ord.mark.payInvOpts.map((x) => x.label), s.vals.ord.mark.amount, s.vals.ord.mark.payHint],
      [true, ['INV-2026-201 · 20% with the order · $138,000 left'], '138000', 'This covers INV-2026-201.']);
    s.type('Amount', '100000', ED);
    s.eq('part of it', s.vals.ord.mark.payHint, 'A smaller amount leaves $38,000 on INV-2026-201.');
    s.click('Record payment', ED);
    s.ok(hasToast('Payment recorded. $38,000 left on INV-2026-201.'), 'part paid');
    const o2 = byNo(1044);
    s.eq('the payment names its invoice; the order owes the rest of it', [o2.payments.map((p) => [p.amount, p.invoiceId]), s.ns.ORD.balance(o2), planRows()[0].slice(2)], [[[100000, 'm-po']], 38000, ['INV-2026-201, sent Oct 13', 'Nov 12', 'Due']]);
    s.eq('each row’s due line and what can be recorded on it', s.vals.ord.order.plan.rows.map((r) => [r.dueLine, r.hasActs]), [['Due Nov 12 · $100,000 paid', true], ['Due about Apr 11, 2027', false], ['Due about May 2, 2027', false]]);
    s.clean('invoiced and part paid');
  });

  s.step('Patch 3, Sales: any order can split its invoice; a milestone whose invoice is sent stays', () => {
    fresh('sam@celadyne.com'); typed(); tab();
    s.click('Open RID-STK-1043, Ridgeline Power');
    s.click('Change order');
    s.eq('Built to order: one invoice', [pay().one, pay().canSplit], [true, true]);
    s.click('Split into milestones', ED);
    s.eq('split: 30% with the order, 70% on shipping', pay().rows.map((r) => [r.share, r.at, r.amount]), [['30', 'po', '$55,800'], ['70', 'ship', '$130,200']]);
    s.eq('back to one invoice is offered', pay().canOne, true);
    s.click('Save changes', ED);
    const o = byNo(1043);
    s.eq('saved; the schedule is money, so agreement stands', [o.payPlan.map((m) => m.share + '@' + m.at), o.history.slice(-1)[0].what], [['30@po', '70@ship'], 'Changed: payment schedule']);
    s.click('Open RID-STK-1043, Ridgeline Power');
    s.click('Record invoice for 30% with the order');
    s.type('Invoice', 'INV-2026-190', ED);
    s.click('Record invoice', ED);
    s.click('Change order');
    s.eq('its sent milestone is fixed; one invoice isn’t offered any more', [pay().rows.map((r) => [r.locked, r.sent, r.canRemove]), pay().canOne], [[[true, 'Sent: INV-2026-190, $55,800', false], [false, '', true]], false]);
    s.click('Remove milestone 2', ED);
    s.click('Save changes', ED);
    s.eq('the rest still has to add up to 100%', s.c.sheet().err, 'The milestones add up to 30%; they must add up to 100%.');
    s.clean('split');
  });
}

/* a system on its own process, in the sample: RID-STK-1038 made a Tera system order on System with site acceptance, agreed */
const sysOrder = () => {
  const o = byNo(1038), sp = s.ns.ORD.defaultProcesses().system;
  o.lines = [{ id: o.lines[0].id, productId: 'PRD-EL-2', modelId: '', desc: '', qty: 1, unit: 'systems', unitPrice: 690000, kind: 'system' }];
  o.processId = 'system'; o.processName = sp.name; o.steps = JSON.parse(JSON.stringify(sp.steps)); o.payPlan = s.ns.ORD.planFor(sp, sp.steps);
  o.requirements = []; o.shipments = []; o.acceptance = null; o.made = null;
  s.c.__ordNumbered = null; s.c.bump(); s.render();
  return o;
};
if (APP === 'exec') {
  s.step('Patch 3, Execution: a system’s technical update marks Built and Factory acceptance, ships it; on site, Installed and Site acceptance once received', () => {
    fresh('toru@celadyne.com'); typed();
    sysOrder();
    tab();
    s.click('Open RID-SYS-1038, Ridgeline Power');
    s.click('Technical update', { within: 'Technical update' });
    s.eq('one date marks the steps before shipping, from where the order is', [s.vals.ord.update.finLabel, s.vals.ord.update.finHint], ['Factory acceptance passed', 'Marks Built and Factory acceptance.']);
    s.eq('on site: technical’s own steps after shipping, each by its date', s.vals.ord.update.site.map((x) => [x.label, x.open, x.hint]), [['Installed', true, 'Marks Installed once the order reaches it.'], ['Site acceptance passed', true, 'Marks Site acceptance once the order reaches it.']]);
    s.type('~Factory acceptance passed', '2026-10-12', ED);
    s.type('~Ship date', '2026-10-13', ED);
    s.type('Installed', '2026-10-20', ED);
    s.eq('what saving marks: not Installed, waiting on the receipt at site', s.vals.ord.update.says, 'Saving marks Built and Factory acceptance on Oct 12 and Shipped on Oct 13.');
    s.click('Save update', ED);
    s.ok(hasToast('Technical update saved. Serial number CT-1. Built and Factory acceptance are done. Shipped; Sales is asked to confirm delivery.'), 'saved, the system named before it ships (December 1)');
    s.eq('named as Ridgeline’s next before the shipment; it follows it from then on', [byNo(1038).lines[0].made.names, byNo(1038).serials, byNo(1038).history.slice(-1)[0].what],
      ['CT-1', true, 'Recorded the technical update: serial number CT-1, Built done, Factory acceptance done, shipped Oct 13']);
    const st = (id) => byNo(1038).steps.find((x) => x.id === id);
    s.eq('stored: both steps done on the date, shipped; Installed not yet', [st('build').doneOn, st('fat').doneOn, byNo(1038).shipments.length, st('install').doneOn == null], [D('2026-10-12'), D('2026-10-12'), 1, true]);
    s.eq('the shipment makes the second invoice ready; the third waits', s.ns.ORD.invoices(byNo(1038)).map((x) => x.ready), [true, true, false]);
    /* Sales records the receipt at site; technical then records installed and site acceptance */
    byNo(1038).acceptance = { on: D('2026-10-16'), name: 'Avery Chen', condition: 'good', verdict: 'accepts', by: 'sam@celadyne.com', at: 0 };
    s.c.bump(); s.render();
    s.click('Open RID-SYS-1038, Ridgeline Power');
    s.click('Change the update', { within: 'Technical update' });
    s.type('Installed', '2026-10-20', ED);
    s.type('Site acceptance passed', '2026-10-27', ED);
    s.eq('now both, in turn', s.vals.ord.update.says, 'Saving marks Installed on Oct 20 and Site acceptance on Oct 27.');
    s.click('Save update', ED);
    s.eq('stored', [st('install').doneOn, st('sat').doneOn, s.ns.ORD.invoices(byNo(1038)).map((x) => x.ready)], [D('2026-10-20'), D('2026-10-27'), [true, true, true]]);
    s.click('Open RID-SYS-1038, Ridgeline Power');
    s.click('Change the update', { within: 'Technical update' });
    s.eq('done steps read as done', s.vals.ord.update.site.map((x) => [x.open, x.doneText]), [[false, 'Done Oct 20 by Toru Hayashi'], [false, 'Done Oct 27 by Toru Hayashi']]);
    s.eq('and so do those before shipping: no date to give', [s.vals.ord.update.finOpen, s.vals.ord.update.finDone, s.vals.ord.update.finLabel, s.vals.ord.update.finDoneText], [false, true, 'Factory acceptance passed', 'Done Oct 12 by Toru Hayashi']);
    s.clean('on site');
  });
  s.step('November 19, Execution: an order renumbered by customer in the Orders app; a gate and a key result’s step named with the number it had follow on the next change', () => {
    fresh('corey@celadyne.com');
    const DK = 'EXEC-DIV-EL', o = byNo(1043), ex = s.c.D.docs[DK];
    ex.stageGateSets.push({ id: 'SGSET-RN', objectiveId: 'OBJ-EL-2026Q4-01', name: 'PO-1043', orderId: o.id, order: 9 });
    ex.stageGates.push({ id: 'SG-RN', objectiveId: 'OBJ-EL-2026Q4-01', setId: 'SGSET-RN', name: 'PO-1043 · Shipped', orderId: o.id, orderStepId: 'ship', orderPasses: 'shipped', plannedDate: 2480, actualDate: null, order: 0 });
    ex.keyResults.push({ id: 'KR-RN', objectiveId: 'OBJ-EL-2026Q4-01', statement: 'Ship Ridgeline’s stacks', trackingType: 'milestone', steps: [{ id: 'st-rn', name: 'PO-1043 · Ridgeline Power', orderId: o.id, orderAt: 'shipped', completion: 0, weight: null, due: '' }] });
    Object.assign(o, { ref: 'RID-STK-1002', cno: 1002, formerRefs: ['RID-STK-1043'] });   // as the Orders app's renumbering leaves it
    s.c.bump(); s.render();
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].notes = 'Call before shipping.'; }); s.render();
    s.eq('they follow: the set, its gate, the step', [ex.stageGateSets.find((x) => x.id === 'SGSET-RN').name, ex.stageGates.find((g) => g.id === 'SG-RN').name, krsIn(DK).find((k) => k.id === 'KR-RN').steps[0].name],
      ['RID-STK-1002', 'RID-STK-1002 · Shipped', 'RID-STK-1002 · Ridgeline Power']);
    s.clean('renumbered');
  });
  s.step('November 19, Execution: the technical update’s notes are rich, by Ctrl+B and a list’s button; the order shows them formatted', () => {
    fresh('toru@celadyne.com'); typed(); tab();
    s.click('Open RID-STK-1038, Ridgeline Power');
    s.click('Technical update', { within: 'Technical update' });
    const l = () => s.vals.ord.update.lines[0], box = () => s.find('Notes on the build', { handler: 'onKeyDown' });
    s.type('Notes on the build', 'Leak tested again\nRe-torqued to 12 Nm', ED);
    s.fire(box(), 'onKeyDown', { key: 'b', ctrlKey: true, target: { value: l().notes, selectionStart: 0, selectionEnd: 11 } });
    s.fire(box(), 'onPointerUp', { target: { value: l().notes, selectionStart: 0, selectionEnd: l().notes.length } });
    s.click('Bulleted list');
    s.eq('marked, with a preview', [l().notes, l().rt.preview.blocks.map((b) => [b.isUl, b.rows.length]), l().rt.preview.blocks[0].rows[0].runs.map((x) => x.cls + ':' + x.t)],
      ['- **Leak tested** again\n- Re-torqued to 12 Nm', [[true, 2]], ['rt-r rt-b:Leak tested', 'rt-r: again']]);
    s.click('Save update');
    s.ok(hasToast('Technical update saved.'), 'saved');
    const it = s.vals.ord.order.upd.rows[0].items.find((x) => x.k === 'notes');
    s.eq('stored with its marks; the order shows them formatted', [byNo(1038).lines[0].made.notes, it.rich.blocks.map((b) => [b.isUl, b.rows.map((r) => r.runs.map((x) => x.t).join(''))])],
      ['- **Leak tested** again\n- Re-torqued to 12 Nm', [[true, ['Leak tested again', 'Re-torqued to 12 Nm']]]]);
    s.clean('rich notes');
  });
}
if (APP === 'sales') {
  s.step('Patch 3, Sales: a system’s receipt at site; technical records the rest; each invoice once its step is done', () => {
    fresh('sam@celadyne.com'); typed();
    const o = sysOrder();
    o.agreement = { answer: 'agree', on: D('2026-10-02'), shipOn: D('2026-10-13'), by: 'toru@celadyne.com' };
    o.steps.find((x) => x.id === 'build').doneOn = D('2026-10-09');
    o.steps.find((x) => x.id === 'fat').doneOn = D('2026-10-12');
    o.shipments = [{ id: 'sh-s', on: D('2026-10-13'), lines: [{ lineId: o.lines[0].id, qty: 1 }], carrier: 'Flatbed', by: 'toru@celadyne.com' }];
    s.c.bump(); s.render(); tab();
    s.click('Open RID-SYS-1038, Ridgeline Power');
    s.click('Record delivery', { within: '~st-deliver' });
    s.eq('the receipt at site, then technical’s steps, and the invoice they send', [s.vals.ord.mark.dateLabel, s.vals.ord.mark.verdictHint, s.vals.ord.mark.siteNote],
      ['Date received at site', 'Saving marks Received at site; Installed is next.', 'Then technical records Installed and Site acceptance in the technical update; 10% of the order is invoiced at site acceptance.']);
    s.click('Record delivery', { within: 'Editor', nth: 0 });
    s.eq('the deposit and the shipping invoice are Sam’s to record now', s.ns.ORD.needs(doc(), 'sam@celadyne.com', { today: s.c.D.today, P: s.c.D.portfolio, users: s.c.D.roster.users }).filter((n) => n.order.no === 1038).map((n) => n.kind + ':' + n.mid), ['invoice:m-po', 'invoice:m-ship']);
    s.clean('received at site');
  });
}
if (APP === 'mine') {
  s.step('Patch 3, My Projects: Sam is asked for each invoice of a schedule, and records it there', () => {
    fresh('sam@celadyne.com'); typed(); s.flush(0); s.render();
    const o = byNo(1043);
    o.payPlan = [{ id: 'm1', share: 30, at: 'po' }, { id: 'm2', share: 70, at: 'ship' }];
    s.c.bump(); s.render();
    const needs = () => (s.vals.ord.needs ? s.vals.ord.needs.rows : []);
    const row = needs().find((r) => /30% with the order/.test(r.text));
    s.eq('the deposit’s invoice, with its amount', [row && row.text, row && row.sub, row && row.stepWord], ['Record the invoice: RID-STK-1043, Ridgeline Power, 30% with the order', 'PO received Oct 12. $55,800.', 'Invoice 30% with the order']);
    s.click('Record: Record the invoice: RID-STK-1043, Ridgeline Power, 30% with the order');
    s.eq('its sheet: the milestone', s.vals.ord.mark.title, 'Record invoice: RID-STK-1043 · 30% with the order');
    s.type('Invoice', 'INV-2026-177', ED);
    s.click('Record invoice', ED);
    s.eq('stored on the milestone; asked no more', [byNo(1043).payPlan[0].invoice.number, needs().some((r) => /30% with the order/.test(r.text))], ['INV-2026-177', false]);
    s.clean('needs');
  });
}

done();

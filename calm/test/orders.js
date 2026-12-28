/* ORD (kit/orders.js), headless: working days, an order's steps and dates, its status by the ship date's firmness,
   who it waits on, what My Projects asks each person, validation, the Product spec check and the merge of two
   editors' saves. Then mutants: small deliberate breaks of the engine that this file must catch. Last, the engine's
   own copy of these rules for key results that read the orders (rdcore.js, Patch 3) against ORD, with its mutants.

     node test/orders.js
*/
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'kit', 'orders.js'), 'utf8');
const MERGE = new Function(fs.readFileSync(path.join(__dirname, '..', 'kit', 'merge.js'), 'utf8') + '\n;return MERGE;')();
const load = (src) => new Function(src + '\n;return ORD;')();
const ORD = load(SRC);

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
function ok(cond, label) { eq(label, !!cond, true); }
const clone = (x) => JSON.parse(JSON.stringify(x));
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const W = (day) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(2020, 0, 1) + day * 86400000).getUTCDay()];

/* the sample story (boards 2.0 to 2.7): Sam takes orders in Business Development, Priya delivers them in
   Stack Engineering, Corey is the CTO, Dana the CEO, Toru leads Stack Engineering */
const P = {
  divisions: [{ id: 'DIV-SE', name: 'Stack Engineering', kind: 'rd', unitId: 'U-T' }, { id: 'DIV-BD', name: 'Business Development', kind: 'biz', unitId: 'U-B' }],
  products: [{ id: 'PRD-1', name: 'Tera 25 stack', orderProcessId: 'built-to-order' }, { id: 'PRD-2', name: 'CM-50 membrane', orderProcessId: 'from-stock' }],
  models: [{ id: 'MDL-1', productId: 'PRD-1', name: 'Tera 25-30-R5' }],
  objectives: [
    { id: 'OBJ-S', divisionId: 'DIV-BD', statement: 'Book and deliver Q4 stack orders', owner: ['sam@x.com'], orders: { takes: true }, plannedStart: D('2026-10-01'), plannedEnd: D('2026-12-31'), order: 1 },
    { id: 'OBJ-T', divisionId: 'DIV-SE', statement: 'Deliver Q4 customer stacks', owner: ['priya@x.com'], orders: { delivers: true, productIds: ['PRD-1', 'PRD-2'] }, plannedStart: D('2026-10-01'), plannedEnd: D('2026-12-31'), order: 2 },
    { id: 'OBJ-T2', divisionId: 'DIV-SE', statement: 'Deliver Q1 stacks', owner: ['priya@x.com'], orders: { delivers: true, productIds: ['PRD-1'] }, plannedStart: D('2027-01-04'), plannedEnd: D('2027-03-26'), order: 3 },
    { id: 'OBJ-X', divisionId: 'DIV-SE', statement: 'Something else', owner: ['ken@x.com'], order: 4 }
  ]
};
const USERS = [
  { email: 'corey@x.com', name: 'Corey Staller', orgRole: 'cto' },
  { email: 'dana@x.com', name: 'Dana Whitcomb', orgRole: 'ceo' },
  { email: 'toru@x.com', name: 'Toru Hayashi', orgRole: 'lead', leadDivisions: ['DIV-SE'] },
  { email: 'sam@x.com', name: 'Sam Rivera', orgRole: 'lead', leadDivisions: ['DIV-BD'] },
  { email: 'erin@x.com', name: 'Erin Walsh', orgRole: 'lead', leadUnits: ['U-T'] },
  { email: 'old@x.com', name: 'Old Lead', orgRole: 'lead', leadOf: ['Stack Engineering'] },
  { email: 'gone@x.com', name: 'Gone', orgRole: 'lead', leadDivisions: ['DIV-SE'], disabled: true },
  { email: 'priya@x.com', name: 'Priya Natarajan', orgRole: 'ic' }
];
const env = (today) => ({ today: today, P: P, users: USERS });
function order(extra) {
  const procs = ORD.defaultProcesses();
  const o = {
    id: 'o-1', no: 1043, customer: 'Ridgeline Power', customerPo: 'RP-4471', receivedOn: D('2026-10-27'), files: [],
    lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unitPrice: 93000 }], terms: 30,
    shipBy: D('2026-12-11'), firmness: 'need',
    requirements: [{ id: 'r1', type: 'kpi', name: 'Stack power at rated current', targetType: 'statistical', statistic: 'min', direction: 'up', target: 25, unit: 'kW' }],
    salesObjectiveId: 'OBJ-S', deliveringObjectiveId: 'OBJ-T', processId: 'built-to-order', processName: 'Built to order',
    steps: clone(procs['built-to-order'].steps), agreement: null, pastAgreements: [], shipments: [], acceptance: null, invoice: null, payments: [], cancelled: null,
    createdAt: 0, createdBy: 'sam@x.com', history: []
  };
  return Object.assign(o, extra || {});
}

function core(ORD) {
  const dueOf = (o) => ORD.steps(o, P, USERS).map((r) => r.due);   // the engine under test (a mutant, below)
  /* ---------------------------------------------------------- working days */
  eq('day 0 is a Wednesday', ORD.dow(0), 3);
  eq('Oct 27, 2026 is a Tuesday', ORD.dow(D('2026-10-27')), 2);
  eq('2 working days after Tue Oct 27 is Thu Oct 29', ORD.addWd(D('2026-10-27'), 2), D('2026-10-29'));
  eq('5 working days before Fri Dec 11 is Fri Dec 4', ORD.addWd(D('2026-12-11'), -5), D('2026-12-04'));
  eq('1 working day after a Friday is the Monday', ORD.addWd(D('2026-10-30'), 1), D('2026-11-02'));
  eq('1 working day after a Saturday is the Monday', ORD.addWd(D('2026-10-31'), 1), D('2026-11-02'));
  eq('1 working day before a Monday is the Friday', ORD.addWd(D('2026-11-02'), -1), D('2026-10-30'));
  eq('0 working days leaves the day', ORD.addWd(D('2026-10-31'), 0), D('2026-10-31'));
  eq('no day, no date', ORD.addWd(null, 3), null);
  eq('working days Mon to Fri', ORD.wdBetween(D('2026-10-26'), D('2026-10-30')), 4);
  eq('working days Fri to Mon', ORD.wdBetween(D('2026-10-30'), D('2026-11-02')), 1);
  eq('working days backwards', ORD.wdBetween(D('2026-11-02'), D('2026-10-30')), -1);
  eq('working days over two weeks', ORD.wdBetween(D('2026-10-27'), D('2026-11-10')), 10);
  ok(!ORD.isWd(D('2026-10-31')) && !ORD.isWd(D('2026-11-01')) && ORD.isWd(D('2026-11-02')), 'Saturday and Sunday are not working days, Monday is');

  /* ---------------------------------------------------------- the document */
  const b = ORD.blank();
  eq('a new document starts at 1000', [b.v, b.seq, ORD.nextNo(b)], [1, 1000, 1001]);
  eq('three processes, Built to order first; System with site acceptance third (Patch 3)', ORD.processList(b).map((p) => p.name), ['Built to order', 'From stock', 'System with site acceptance']);
  eq('System steps (board 5.6), no Invoiced step', b.processes.system.steps.map((s) => s.name), ['PO received', 'Technical agreement', 'Built', 'Factory acceptance', 'Shipped', 'Received at site', 'Installed', 'Site acceptance', 'Paid']);
  eq('System: technical marks factory acceptance, installed and site acceptance by hand; Sales the receipt and the payments', b.processes.system.steps.map((s) => s.team + ':' + s.done),
    ['sales:added', 'tech:answer', 'tech:manual', 'tech:manual', 'tech:shipped', 'sales:accepted', 'tech:manual', 'tech:manual', 'sales:paid']);
  eq('System: its schedule, 30% with the order, 60% on shipping, 10% at site acceptance', b.processes.system.pay.map((m) => m.share + '@' + m.at), ['30@po', '60@ship', '10@sat']);
  eq('System: Factory acceptance carries the requirements', ORD.defaultCarrier(b.processes.system.steps), 'fat');
  eq('Built to order steps', b.processes['built-to-order'].steps.map((s) => s.name), ['PO received', 'Technical agreement', 'Built and tested', 'Shipped', 'Delivered', 'Invoiced', 'Paid']);
  eq('From stock steps', b.processes['from-stock'].steps.map((s) => s.name), ['PO received', 'Technical agreement', 'Picked and packed', 'Shipped', 'Delivered', 'Invoiced', 'Paid']);
  eq('teams', b.processes['built-to-order'].steps.map((s) => s.team), ['sales', 'tech', 'tech', 'tech', 'sales', 'sales', 'sales']);
  ok(b.processes['from-stock'].steps[1].skipCatalog && !b.processes['built-to-order'].steps[1].skipCatalog, 'only From stock skips agreement for catalog orders');
  {
    const doc = { processes: {}, orders: { a: { no: 1050, lines: 'x', keep: 'me' } }, extra: { mine: 1 } };
    ORD.repair(doc);
    eq('an emptied process list gets the System process once (Patch 3)', [Object.keys(doc.processes), doc.seeded], [['system'], { system: true }]);
    const gone = { processes: {}, orders: {}, seeded: { system: true } };
    ORD.repair(gone);
    eq('deleted after that, it stays deleted', Object.keys(gone.processes), []);
    eq('repair fills lists and keeps unknown fields', [doc.orders.a.id, doc.orders.a.lines, doc.orders.a.steps, doc.orders.a.keep, doc.extra], ['a', [], [], 'me', { mine: 1 }]);
    eq('repair raises the counter to the highest number', doc.seq, 1050);
    eq('repair gives a dateless order a tentative firmness', doc.orders.a.firmness, 'tentative');
    const d2 = { orders: {} };
    ORD.repair(d2);
    eq('a document that never had processes gets the three', Object.keys(d2.processes).sort(), ['built-to-order', 'from-stock', 'system']);
    const d3 = { processes: { 'built-to-order': clone(b.processes['built-to-order']) }, orders: {} };
    ORD.repair(d3);
    eq('a document from before Patch 3 gains the System process, its own kept', Object.keys(d3.processes).sort(), ['built-to-order', 'system']);
  }

  /* ---------------------------------------------------------- PO-1043's dates (board 2.3) */
  const o = order();
  eq('step dates follow the process', dueOf(o), [D('2026-10-27'), D('2026-10-29'), D('2026-12-04'), D('2026-12-11'), D('2026-12-16'), D('2026-12-16'), D('2027-01-15')]);
  eq('the dates fall on the board\'s weekdays', dueOf(o).map(W), ['Tue', 'Thu', 'Fri', 'Fri', 'Wed', 'Wed', 'Fri']);
  eq('value', ORD.value(o), 186000);
  eq('money', [ORD.money(186000), ORD.money(8800.4), ORD.money(null), ORD.money(-50)], ['$186,000', '$8,800', '—', '−$50']);
  eq('lines text uses the model', ORD.linesText(P, o), '2 × Tera 25-30-R5');
  eq('a line in a unit', ORD.lineText(P, { productId: 'PRD-2', qty: 40, unit: 'm²' }), 'CM-50 membrane, 40 m²');
  eq('a described line', ORD.lineText(P, { desc: '4 test articles', qty: 1 }), '4 test articles');
  eq('three lines', ORD.linesText(P, { lines: [{ desc: 'a', qty: 1 }, { desc: 'b', qty: 2 }, { desc: 'c', qty: 3 }] }), '1 × a and 2 more');
  {
    const v = ORD.view(o, env(D('2026-10-27')));
    eq('new order: agreement is current, waiting on technical', [v.cur, v.curRow.name, v.waiting, v.waitingOn, v.agreement], [1, 'Technical agreement', 'tech', ['priya@x.com'], 'none']);
    eq('new order: due in 2 working days, at risk', [v.word, v.tone], ['At risk', 'warn']);
    eq('the reason', v.why.map((x) => x.text), ['Technical agreement is due Oct 29']);
    const v2 = ORD.view(o, env(D('2026-10-26')));
    eq('3 working days ahead: on track', v2.word, 'On track');
    eq('2 working days ahead: at risk', ORD.view(o, env(D('2026-10-27'))).word, 'At risk');
    const v3 = ORD.view(o, env(D('2026-10-30')));
    eq('the day after it was due: off track', [v3.word, v3.why[0].text], ['Off track', 'Technical agreement was due Oct 29']);
  }

  /* ---------------------------------------------------------- the answer, a deviation, the customer */
  {
    const a = order({ agreement: { answer: 'deviate', deviations: 'Outlet 28 bar, not 30', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null } });
    const v = ORD.view(a, env(D('2026-11-02')));
    eq('agreed with a deviation: step 2 done Oct 30, step 3 current', [v.rows[1].done, v.rows[1].on, v.cur], [true, D('2026-10-30'), 2]);
    eq('the deviation waits for the customer: at risk', [v.deviationPending, v.word, v.why.map((x) => x.text)], [true, 'At risk', ['A deviation is waiting for the customer']]);
    ok(ORD.waitingOnTeam(v, 'sales') && ORD.waitingOnTeam(v, 'tech'), 'both teams have something: technical builds, Sales confirms');
    a.agreement.customer = 'accepted';
    const v2 = ORD.view(a, env(D('2026-11-02')));
    eq('accepted: on track, nothing for Sales', [v2.deviationPending, v2.word, ORD.waitingOnTeam(v2, 'sales')], [false, 'On track', false]);
    const pb = order({ agreement: { answer: 'pushback', reasons: 'Need the spec rev C', on: D('2026-10-28'), by: 'priya@x.com' } });
    const vp = ORD.view(pb, env(D('2026-10-28')));
    eq('push back: still at agreement, waiting on Sales', [vp.cur, vp.agreement, vp.waiting, vp.waitingOn], [1, 'pushback', 'sales', ['sam@x.com']]);
  }

  /* ---------------------------------------------------------- an approver outside both objectives (board 2.4b) */
  {
    const o2 = order();
    o2.steps[1].approver = { kind: 'cto' };
    o2.agreement = { answer: 'agree', shipOn: D('2026-12-11'), on: D('2026-11-06'), by: 'priya@x.com', approval: { state: 'waiting' } };
    const v = ORD.view(o2, env(D('2026-11-06')));
    eq('answered but not approved: still step 2, waiting on the CTO', [v.cur, v.agreement, v.waiting, v.waitingOn], [1, 'approval', 'approver', ['corey@x.com']]);
    eq('the answer is recorded on the step', v.rows[1].answeredOn, D('2026-11-06'));
    eq('a deviation waits for approval before it goes to the customer', ORD.view(Object.assign(clone(o2), { agreement: Object.assign(clone(o2.agreement), { answer: 'deviate' }) }), env(D('2026-11-06'))).deviationPending, false);
    o2.agreement.approval = { state: 'approved', on: D('2026-11-09'), by: 'corey@x.com' };
    const v2 = ORD.view(o2, env(D('2026-11-09')));
    eq('approved: step 2 done on the approval day, by the approver', [v2.rows[1].done, v2.rows[1].on, v2.rows[1].by, v2.cur], [true, D('2026-11-09'), 'corey@x.com', 2]);
    const s = { approver: { kind: 'lead' } };
    eq('lead of the delivering division: by division, unit and legacy name, never a disabled one', ORD.approversOf(s, o2, P, USERS).sort(), ['erin@x.com', 'old@x.com', 'toru@x.com']);
    eq('the CEO', ORD.approversOf({ approver: { kind: 'ceo' } }, o2, P, USERS), ['dana@x.com']);
    eq('a named person', ORD.approversOf({ approver: { kind: 'person', email: 'Ken@X.com' } }, o2, P, USERS), ['ken@x.com']);
    eq('no approver', ORD.approversOf({ approver: null }, o2, P, USERS), []);
    eq('approver words', [ORD.approverText({ approver: { kind: 'cto' } }, o2, P, USERS), ORD.approverText({ approver: null }), ORD.approverText({ approver: { kind: 'person', email: 'ken@x.com' } }, o2, P, USERS, (e) => e.toUpperCase())], ['The CTO', 'None', 'KEN@X.COM']);
  }

  /* ---------------------------------------------------------- the ship date's firmness (boards 2.3 and 2.7) */
  {
    const base = order({ agreement: { answer: 'agree', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null } });
    const late = (firm) => {
      const x = clone(base);
      x.firmness = firm;
      x.steps[2].expectedOn = D('2026-12-09');    // Built and tested now expected Dec 9
      return ORD.view(x, env(D('2026-12-01')));
    };
    const need = late('need'), want = late('want'), tent = late('tentative');
    eq('Built and tested slips to Dec 9: expected to ship Dec 16', need.expectedShip, D('2026-12-16'));
    eq('past a need date: off track', [need.slip, need.word], [true, 'Off track']);
    eq('the reason names both dates', need.why.map((x) => x.text), ['Expected to ship Dec 16, after the agreed Dec 11, a need date']);
    eq('past a want date: at risk', [want.slip, want.word], [true, 'At risk']);
    eq('a tentative date: no change', [tent.slip, tent.word], [true, 'On track']);
    const overdue = clone(base);
    const vo = ORD.view(overdue, env(D('2026-12-09')));
    eq('Built and tested not done by Dec 9: off track, expected Dec 16', [vo.word, vo.expectedShip], ['Off track', D('2026-12-16')]);
    /* a later agreed date: a deviation for need and want; the plan keeps the asked date until the customer accepts */
    const later = clone(base);
    later.agreement.shipOn = D('2026-12-18');
    eq('a later date for a need is pending', [ORD.datePending(later), ORD.committedShip(later)], [true, D('2026-12-11')]);
    eq('steps keep the asked date meanwhile', dueOf(later)[3], D('2026-12-11'));
    later.agreement.customer = 'accepted';
    eq('accepted: the plan moves', [ORD.datePending(later), ORD.committedShip(later), dueOf(later)[3]], [false, D('2026-12-18'), D('2026-12-18')]);
    const tlater = clone(base);
    tlater.firmness = 'tentative';
    tlater.agreement.shipOn = D('2026-12-18');
    eq('a tentative date simply moves', [ORD.datePending(tlater), ORD.committedShip(tlater)], [false, D('2026-12-18')]);
    const open = order({ shipBy: null, firmness: 'want' });
    eq('a want order with no date has no ship-based dates yet', dueOf(open).slice(2, 5), [null, null, null]);
    open.agreement = { answer: 'agree', shipOn: D('2027-01-15'), on: D('2026-11-06'), by: 'priya@x.com' };
    eq('technical proposes one when agreeing', [ORD.committedShip(open), dueOf(open)[3], ORD.datePending(open)], [D('2027-01-15'), D('2027-01-15'), false]);
    /* ASAP (November 9): no date asked; technical proposes the earliest; a slip past it is at risk */
    const asap = order({ shipBy: null, firmness: 'asap' });
    eq('ASAP: valid with no date, and no ship-based dates until technical answers', [ORD.validate(asap), dueOf(asap).slice(2, 5), ORD.FIRM_WORD.asap], ['', [null, null, null], 'ASAP']);
    eq('ASAP with a date asked is refused', ORD.validate(order({ firmness: 'asap' })), 'ASAP takes no date: clear it, or pick Need, Want or Tentative.');
    asap.agreement = { answer: 'agree', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com' };
    eq('the date technical proposes is the one it is held to', [ORD.committedShip(asap), ORD.datePending(asap), ORD.deviationPending(asap)], [D('2026-12-11'), false, false]);
    asap.steps[2].expectedOn = D('2026-12-09');
    const va = ORD.view(asap, env(D('2026-12-01')));
    eq('a slip past it: at risk, and why', [va.slip, va.word, va.why.map((x) => x.text)], [true, 'At risk', ['Expected to ship Dec 16, after the Dec 11 agreed for an ASAP order']]);
    const rp = { v: 1, seq: 1, processes: {}, orders: { a: clone(asap) } };
    ORD.repair(rp);
    eq('repair keeps ASAP', rp.orders.a.firmness, 'asap');
  }

  /* ---------------------------------------------------------- build, ship, deliver, invoice, pay */
  {
    const x = order({ agreement: { answer: 'agree', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null } });
    x.steps[2].doneOn = D('2026-12-04'); x.steps[2].doneBy = 'dev@x.com'; x.steps[2].report = { name: 'FAT-2026-1204', url: 'https://example.test/fat' };
    x.shipments = [{ id: 's1', on: D('2026-12-08'), lines: [{ lineId: 'l1', qty: 1 }], by: 'dev@x.com' }];
    let v = ORD.view(x, env(D('2026-12-08')));
    eq('built: done with its report', [v.rows[2].done, v.rows[2].report.name], [true, 'FAT-2026-1204']);
    eq('one of two shipped: Shipped is current and partial', [v.cur, v.rows[3].partial, v.ship.shipped, v.ship.ordered], [3, true, 1, 2]);
    x.shipments.push({ id: 's2', on: D('2026-12-11'), lines: [{ lineId: 'l1', qty: 1 }], by: 'dev@x.com' });
    v = ORD.view(x, env(D('2026-12-11')));
    eq('both shipped: done on the last shipment', [v.rows[3].done, v.rows[3].on, v.cur, v.waiting], [true, D('2026-12-11'), 4, 'sales']);
    eq('Delivered is due 5 days after the actual shipment', v.rows[4].due, D('2026-12-16'));
    x.acceptance = { on: D('2026-12-16'), name: 'Jordan Alvarez', by: 'sam@x.com' };
    x.invoice = { number: 'INV-2026-118', amount: 186000, on: D('2026-12-16'), dueOn: D('2027-01-15'), by: 'sam@x.com' };
    x.payments = [{ id: 'p1', on: D('2027-01-10'), amount: 100000, ref: 'ACH 1' }];
    v = ORD.view(x, env(D('2027-01-10')));
    eq('part paid: Paid is current, the balance is left', [v.cur, v.balance, v.rows[6].partial, v.rows[6].due], [6, 86000, true, D('2027-01-15')]);
    x.payments.push({ id: 'p2', on: D('2027-01-15'), amount: 86000, ref: 'ACH 2', by: 'sam@x.com' });
    v = ORD.view(x, env(D('2027-01-15')));
    eq('paid in full: the order closes', [v.closed, v.word, v.cur, v.waiting, v.rows[6].on], [true, 'Done', -1, null, D('2027-01-15')]);
    ok(ORD.isClosed(x), 'isClosed agrees');
    eq('a closed order has no open orders on its objectives', ORD.openOrdersOf({ orders: { a: x } }, 'OBJ-S').length, 0);
  }

  /* ---------------------------------------------------------- From stock and skipping */
  {
    const procs = ORD.defaultProcesses();
    const fs1 = order({ processId: 'from-stock', steps: clone(procs['from-stock'].steps), requirements: [], lines: [{ id: 'l1', productId: 'PRD-2', qty: 40, unit: 'm²', unitPrice: 310 }], shipBy: D('2026-11-20'), firmness: 'want', receivedOn: D('2026-11-02') });
    let v = ORD.view(fs1, env(D('2026-11-02')));
    eq('catalog order: agreement skipped by itself, Picked and packed is current', [v.rows[1].skipped, v.rows[1].auto, v.cur, v.agreement], [true, true, 2, 'skipped']);
    eq('Picked and packed is due a working day before shipping', v.rows[2].due, D('2026-11-19'));
    fs1.requirements = [{ id: 'r', type: 'doc', name: 'Certificate of conformance' }];
    v = ORD.view(fs1, env(D('2026-11-02')));
    eq('with a requirement, agreement is needed', [v.rows[1].skipped, v.cur], [false, 1]);
    fs1.steps[1].skipped = { on: D('2026-11-03'), by: 'priya@x.com', reason: 'Standard certificate' };
    v = ORD.view(fs1, env(D('2026-11-03')));
    eq('skipped by hand, with a reason', [v.rows[1].skipped, v.rows[1].auto, v.rows[1].reason, v.cur], [true, false, 'Standard certificate', 2]);
  }

  /* ---------------------------------------------------------- cancelled */
  {
    const c = order({ cancelled: { at: 1, by: 'sam@x.com', reason: 'Withdrawn', on: D('2026-11-12') } });
    let v = ORD.view(c, env(D('2026-11-12')));
    eq('cancelled: no current step, technical confirms stopping', [v.cancelled, v.word, v.cur, v.waiting, v.waitingOn], [true, 'Cancelled', -1, 'tech', ['priya@x.com']]);
    c.cancelled.stoppedAt = 2;
    v = ORD.view(c, env(D('2026-11-12')));
    eq('stopped: nothing waits', v.waiting, null);
    ok(!ORD.isClosed(c), 'a cancelled order is not closed');
  }

  /* ---------------------------------------------------------- what My Projects asks each person */
  {
    const doc = { orders: {} };
    const add = (o) => { doc.orders[o.id] = o; return o; };
    add(order({ id: 'a', no: 1043 }));                                                              // Priya answers
    const b2 = add(order({ id: 'b', no: 1051, customer: 'Sawtooth H2 Hub', receivedOn: D('2026-11-05'), shipBy: D('2027-01-15'), firmness: 'want' }));
    b2.steps[1].approver = { kind: 'cto' };
    b2.agreement = { answer: 'agree', shipOn: D('2027-01-15'), on: D('2026-11-06'), by: 'priya@x.com', approval: { state: 'waiting' } };   // Corey approves
    add(order({ id: 'c', no: 1044, agreement: { answer: 'deviate', deviations: '28 bar', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null } }));   // Sam confirms
    const d4 = add(order({ id: 'd', no: 1045, agreement: { answer: 'pushback', reasons: 'Spec?', on: D('2026-10-30'), by: 'priya@x.com' } }));   // Sam revises
    const e5 = add(order({ id: 'e', no: 1046, agreement: { answer: 'agree', shipOn: D('2026-11-02'), on: D('2026-10-28'), by: 'priya@x.com' }, shipBy: D('2026-11-02') }));
    e5.steps[2].doneOn = D('2026-10-28');
    e5.shipments = [{ id: 's', on: D('2026-11-02'), lines: [{ lineId: 'l1', qty: 2 }] }];   // Sam confirms delivery
    add(order({ id: 'f', no: 1047, cancelled: { at: 1, by: 'sam@x.com', reason: 'Withdrawn' } }));   // Priya confirms the stop
    const kinds = (who) => ORD.needs(doc, who, env(D('2026-11-06'))).map((n) => n.kind + ':' + n.order.no).sort();
    eq('Priya: answer PO-1043, confirm stopping PO-1047', kinds('priya@x.com'), ['answer:1043', 'stop:1047']);
    eq('Corey: approve PO-1051', kinds('corey@x.com'), ['approve:1051']);
    eq('Sam: confirm the deviation, revise, record delivery', kinds('sam@x.com'), ['confirm:1044', 'deliver:1046', 'revise:1045']);
    eq('Corey is an approver outside both objectives', ORD.needs(doc, 'corey@x.com', env(D('2026-11-06')))[0].role, 'approver');
    eq('nobody else is asked', kinds('ken@x.com'), []);
    d4.agreement = null;
    eq('once Sam revises, Priya answers again', kinds('priya@x.com'), ['answer:1043', 'answer:1045', 'stop:1047']);
  }

  /* ---------------------------------------------------------- validation and what reopens agreement */
  {
    const good = order();
    eq('a complete order is valid', ORD.validate(good), '');
    const bad = (patch) => ORD.validate(Object.assign(clone(good), patch));
    eq('no customer', bad({ customer: ' ' }), 'Add the customer.');
    eq('no lines', bad({ lines: [] }), 'Add at least one line.');
    eq('a line with nothing on it', bad({ lines: [{ id: 'x', qty: 1 }] }), 'Line 1 needs a product, or make it a custom item.');
    /* custom items (November 9): made to order, not in the catalog, named in desc, with a note on any line */
    eq('a custom item needs its name', bad({ lines: [{ id: 'x', custom: true, desc: ' ', qty: 1 }] }), 'Line 1 needs the custom item’s name.');
    eq('a named custom item with a note is a line', bad({ lines: [{ id: 'x', custom: true, desc: '32-cell stack, custom manifold', qty: 1, unitPrice: 120000, note: 'Manifold per drawing RP-M-12 rev B' }] }), '');
    const cl = { id: 'c1', custom: true, desc: '32-cell stack, custom manifold', qty: 2, unitPrice: 120000, note: 'Manifold per drawing RP-M-12 rev B' };
    eq('a custom item, named and totalled as any line', [ORD.isCustom(cl), ORD.isUnitLine(cl), ORD.lineName(P, cl), ORD.lineText(P, cl), ORD.lineTotal(cl)], [true, true, '32-cell stack, custom manifold', '2 × 32-cell stack, custom manifold', 240000]);
    eq('an older line with only a description is not a custom item, nor a unit', [ORD.isCustom({ desc: 'Spares kit' }), ORD.isUnitLine({ desc: 'Spares kit' })], [false, false]);
    const mixed = Object.assign(clone(good), { lines: [good.lines[0], cl, { id: 's1', desc: 'Spares kit', qty: 5, unitPrice: 100 }] });
    eq('units: the stacks and the custom stacks, not the spares kit', ORD.units(mixed), 4);
    eq('samples per unit count the custom stacks too', ORD.sampleTotal(mixed, { type: 'samples', count: 3, per: 'unit' }), 12);
    eq('only custom items: nothing in Product spec to check', ORD.specCheck(Object.assign(clone(good), { lines: [cl] }), P, () => []).words, 'Custom items aren’t in Product spec, so there’s nothing to check against.');
    const withCustom = Object.assign(clone(good), { lines: [good.lines[0], cl] });
    ok(!ORD.reopens(withCustom, Object.assign(clone(withCustom), { lines: [good.lines[0], Object.assign({}, cl, { note: 'Manifold per drawing RP-M-12 rev C' })] })), 'a note change does not reopen agreement');
    ok(ORD.reopens(withCustom, Object.assign(clone(withCustom), { lines: [good.lines[0], Object.assign({}, cl, { desc: '40-cell stack, custom manifold' })] })), 'another custom item does');
    /* requirements on chosen lines (November 9): matched dimensions on every line, a composition per line */
    const m1 = { id: 'm1', productId: 'PRD-2', qty: 40, unit: 'm²', unitPrice: 310 }, m2 = { id: 'm2', productId: 'PRD-2', qty: 25, unit: 'm²', unitPrice: 340 };
    const thick = { id: 'qt', type: 'dim', name: 'Thickness', spec: 'tol', nominal: 50, tol: 2, unit: 'µm' };
    const compA = { id: 'qa', type: 'kpi', name: 'Ionomer content', targetType: 'demonstration', direction: 'up', target: 30, unit: '%', lineIds: ['m1'] };
    const compB = { id: 'qb', type: 'kpi', name: 'Ionomer content', targetType: 'demonstration', direction: 'up', target: 35, unit: '%', lineIds: ['m2'] };
    const runs = { id: 'qr', type: 'samples', name: 'Coupons', count: 2, per: 'unit', lineIds: ['m1', 'm2'] };
    const mem = Object.assign(clone(good), { lines: [m1, m2, cl], requirements: [thick, compA, compB, runs] });
    eq('the lines each applies to, in words', [thick, compA, compB, runs].map((q) => [ORD.reqLines(mem, q).map((l) => l.id), ORD.reqScope(mem, q)]),
      [[['m1', 'm2', 'c1'], ''], [['m1'], 'line 1'], [['m2'], 'line 2'], [['m1', 'm2'], 'lines 1 and 2']]);
    eq('a sample count per unit counts its own lines', ORD.sampleTotal(mem, runs), 130);
    eq('valid; one on no line is not', [ORD.validate(mem), ORD.validate(Object.assign(clone(mem), { requirements: [Object.assign({}, compA, { lineIds: ['gone'] })] }))], ['', 'Requirement 1 (Ionomer content) applies to no line: pick its lines, or All lines.']);
    eq('technical reads which line', ORD.reqSummary(mem), 'Thickness 50 ± 2 µm, Ionomer content ≥ 30% (line 1), Ionomer content ≥ 35% (line 2). 2 coupons per unit (lines 1 and 2).');
    eq('the targets: named for their lines; a matched dimension reads every line', ORD.reqTargets(mem).map((t) => [t.name, t.target, t.readCount == null ? null : t.readCount]),
      [['Thickness', { lo: 48, hi: 52 }, 67], ['Ionomer content · line 1', 30, null], ['Ionomer content · line 2', 35, null]]);
    eq('a dimension on one line reads that line', ORD.reqTargets(Object.assign(clone(mem), { requirements: [Object.assign({}, thick, { lineIds: ['m2'] })] })).map((t) => [t.name, t.readCount]), [['Thickness · line 2', 25]]);
    ok(ORD.reopens(mem, Object.assign(clone(mem), { requirements: [thick, Object.assign({}, compA, { lineIds: ['m1', 'm2'] }), compB, runs] })), 'moving a requirement to other lines reopens agreement');
    const twoModels = order({ lines: [{ id: 'a', productId: 'PRD-1', modelId: 'MDL-1', qty: 1, unitPrice: 1 }, { id: 'b', productId: 'PRD-1', modelId: 'MDL-2', qty: 1, unitPrice: 1 }],
      requirements: [{ id: 'p', type: 'kpi', name: 'Stack power', targetType: 'demonstration', direction: 'up', target: 25, unit: 'kW', lineIds: ['b'] }] });
    const sp2 = (m) => (m === 'MDL-1' ? [{ name: 'Stack power', target: 25, unit: 'kW' }] : []);
    eq('Product spec: a requirement is checked against the models on its own lines', [ORD.specCheck(twoModels, P, sp2).rows[0].spec, ORD.specCheck(Object.assign(clone(twoModels), { requirements: [Object.assign({}, twoModels.requirements[0], { lineIds: ['a'] })] }), P, sp2).rows[0].spec], ['No value', '25 kW']);
    eq('a requirement only on a custom item: nothing to check', ORD.specCheck(Object.assign(clone(good), { lines: [good.lines[0], cl], requirements: [Object.assign({}, compA, { lineIds: ['c1'] })] }), P, sp2).words, 'Product spec: nothing to check against. The measured requirement is on lines with no model, such as custom items.');
    eq('a line with no quantity', bad({ lines: [{ id: 'x', productId: 'PRD-1', qty: 0 }] }), 'Line 1 needs a quantity above 0.');
    eq('a need date without the date', bad({ shipBy: null }), 'A need date needs the desired ship date.');
    eq('a want date may be blank', bad({ shipBy: null, firmness: 'want' }), '');
    eq('a tentative date may be blank', bad({ shipBy: null, firmness: 'tentative' }), '');
    eq('no delivering objective', bad({ deliveringObjectiveId: '' }), 'Pick the objective that delivers it.');
    eq('no process', bad({ steps: [] }), 'Pick an order process.');
    eq('a KPI without a target', bad({ requirements: [{ id: 'q', type: 'kpi', name: 'Power', targetType: 'demonstration', direction: 'up', target: null }] }), 'Requirement 1 (Power) needs a target.');
    eq('a pass or fail KPI needs none', bad({ requirements: [{ id: 'q', type: 'kpi', name: 'Leak', targetType: 'binary' }] }), '');
    eq('a range the wrong way', bad({ requirements: [{ id: 'q', type: 'kpi', name: 'T', targetType: 'demonstration', direction: 'range', target: { lo: 5, hi: 2 } }] }), 'Requirement 1 (T) has its range the wrong way round.');
    eq('a dimension without a size', bad({ requirements: [{ id: 'q', type: 'dim', name: 'Height', spec: 'tol' }] }), 'Requirement 1 (Height) needs its size.');
    eq('a sample count of 0', bad({ requirements: [{ id: 'q', type: 'samples', name: 'Runs', count: 0 }] }), 'Requirement 1 (Runs) needs a count above 0.');
    eq('a requirement with no name', bad({ requirements: [{ id: 'q', type: 'doc', name: '' }] }), 'Requirement 1 needs a name.');
    ok(ORD.reopens(good, Object.assign(clone(good), { lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 3, unitPrice: 93000 }] })), 'a quantity change reopens agreement');
    {
      const sized = Object.assign(clone(good), { lines: [Object.assign({}, good.lines[0], { kind: 'stack', spec: { height: { H: 820, tol: 3 } } })] });
      ok(ORD.reopens(sized, Object.assign(clone(sized), { lines: [Object.assign({}, sized.lines[0], { spec: { height: { H: 830, tol: 3 } } })] })), 'a changed dimension reopens agreement (November 13)');
      ok(!ORD.reopens(sized, Object.assign(clone(sized), { lines: [Object.assign({}, sized.lines[0], { made: { count: 2 } })] })), 'what was made does not');
      ok(ORD.reopens(sized, Object.assign(clone(sized), { lines: [Object.assign({}, sized.lines[0], { ships: { preserve: 'wet' } })] })), 'how it ships reopens agreement (Patch 2)');
      ok(ORD.reopens(sized, Object.assign(clone(sized), { lines: [Object.assign({}, sized.lines[0], { spec: { height: { H: 820, tol: 3 }, cells: { V: 22 } } })] })), 'so does any other spec value');
      ok(!ORD.reopens(Object.assign(clone(sized), { lines: [Object.assign({}, sized.lines[0], { ships: {} })] }), sized), 'an empty one is the same as none');
    }
    ok(ORD.reopens(good, Object.assign(clone(good), { shipBy: D('2026-12-18') })), 'a ship date change reopens agreement');
    ok(ORD.reopens(good, Object.assign(clone(good), { requirements: [] })), 'a requirement change reopens agreement');
    ok(!ORD.reopens(good, Object.assign(clone(good), { customerPo: 'RP-4472', terms: 45 })), 'a PO number or terms change does not');
    ok(!ORD.reopens(good, Object.assign(clone(good), { lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unitPrice: 90000 }] })), 'a price change does not');
    const reread = clone(good);
    reread.requirements = [{ unit: 'kW', target: 25, direction: 'up', name: ' Stack power at rated current ', statistic: 'min', targetType: 'statistical', type: 'kpi', id: 'r1', sampleId: '', extra: 'ignored' }];
    ok(!ORD.reopens(good, reread), 'a requirement read back from the editor in another shape is the same requirement');
    reread.requirements[0].target = 26;
    ok(ORD.reopens(good, reread), 'its target changed: it reopens');
    eq('a dimension compares by its limits', [ORD.sameReqs([{ type: 'dim', name: 'H', spec: 'tol', nominal: 820, tol: 3, unit: 'mm' }], [{ type: 'dim', name: 'H', spec: 'tol', nominal: 820, tol: 3, unit: 'mm', limit: 9 }]), ORD.sameReqs([{ type: 'dim', name: 'H', spec: 'tol', nominal: 820, tol: 3 }], [{ type: 'dim', name: 'H', spec: 'tol', nominal: 820, tol: 4 }])], [true, false]);
  }

  /* ---------------------------------------------------------- requirements and the Product spec check */
  {
    const reqs = [
      { id: 'r1', type: 'kpi', name: 'Stack power at rated current', targetType: 'statistical', statistic: 'min', direction: 'up', target: 25, unit: 'kW', sampleId: 'r5' },
      { id: 'r2', type: 'kpi', name: 'H₂ outlet pressure', targetType: 'demonstration', direction: 'up', target: 30, unit: 'bar' },
      { id: 'r3', type: 'kpi', name: 'Cell voltage at 2 A/cm²', targetType: 'statistical', statistic: 'average', direction: 'down', target: 1.9, unit: 'V', sampleId: 'r5' },
      { id: 'r4', type: 'dim', name: 'Stack height', spec: 'tol', nominal: 820, tol: 3, unit: 'mm' },
      { id: 'r5', type: 'samples', name: 'Factory test runs', count: 3, per: 'unit', shipped: false },
      { id: 'r6', type: 'passfail', name: 'Leak test at 42 bar', criterion: '1.5 × the outlet pressure', on: 'each' },
      { id: 'r7', type: 'doc', name: 'Factory test report' }
    ];
    const o3 = order({ requirements: reqs });
    eq('targets in words', reqs.map((q) => ORD.reqTarget(q)), ['≥ 25 kW', '≥ 30 bar', '≤ 1.9 V', '820 ± 3 mm', '3 per unit', 'Pass', 'Attached']);
    eq('dimension words', [ORD.reqTarget({ type: 'dim', spec: 'max', limit: 823, unit: 'mm' }), ORD.reqTarget({ type: 'dim', spec: 'min', limit: 817, unit: 'mm' }), ORD.reqTarget({ type: 'dim', spec: 'minmax', lo: 817, hi: 823, unit: 'mm' })], ['≤ 823 mm', '≥ 817 mm', '817 to 823 mm']);
    eq('a range KPI', ORD.reqTarget({ type: 'kpi', direction: 'range', target: { lo: 1.5, hi: 2 }, unit: 'V' }), '1.5 to 2 V');
    eq('dimension limits', [ORD.dimLimits(reqs[3]), ORD.dimLimits({ spec: 'max', limit: 5 })], [{ lo: 817, hi: 823 }, { lo: null, hi: 5 }]);
    eq('sample count: 3 per stack is 6 in all', [ORD.units(o3), ORD.sampleTotal(o3, reqs[4]), ORD.sampleTotal(o3, { type: 'samples', count: 4, per: 'order' })], [2, 6, 4]);
    eq('the summary technical reads', ORD.reqSummary(o3), 'Stack power at rated current ≥ 25 kW, H₂ outlet pressure ≥ 30 bar, Cell voltage at 2 A/cm² ≤ 1.9 V, Stack height 820 ± 3 mm, Leak test at 42 bar, Factory test report. 3 factory test runs per unit.');
    const spec = (m) => (m === 'MDL-1' ? [{ name: 'Stack power', target: 25, unit: 'kW' }, { name: 'Outlet pressure', target: 28, unit: 'bar' }, { name: 'Cell voltage at 2 A/cm²', target: 1.85, unit: 'V' }, { name: 'Stack height', target: 820, unit: 'mm' }] : []);
    const sc = ORD.specCheck(o3, P, spec);
    eq('spec rows', sc.rows.map((r) => [r.reqId, r.spec, r.ok]), [['r1', '25 kW', true], ['r2', '28 bar', false], ['r3', '1.85 V', true], ['r4', '820 mm', true]]);
    eq('3 of the 4 measured requirements', [sc.measured, sc.within], [4, 3]);
    eq('the words Sales and technical see', sc.words, 'Product spec: 3 of the 4 measured requirements are within the Tera 25-30-R5’s spec. H₂ outlet pressure is rated 28 bar; the order asks for 30 bar.');
    eq('with one that has no spec value', ORD.specCheck(o3, P, (m) => spec(m).slice(0, 2)).words, 'Product spec: 1 of the 4 measured requirements is within the Tera 25-30-R5’s spec. H₂ outlet pressure is rated 28 bar; the order asks for 30 bar. 2 have no spec value to check against.');
    eq('no model, nothing to check', ORD.specCheck(order({ lines: [{ id: 'l', desc: 'Spares kit', qty: 1 }] }), P, spec).words, 'No model on the lines, so nothing to check against Product spec.');
    eq('a short name does not match by accident', ORD.specCheck(order({ requirements: [{ id: 'q', type: 'kpi', name: 'Po', targetType: 'demonstration', direction: 'up', target: 1, unit: 'kW' }] }), P, spec).rows[0].spec, 'No value');
    /* the words when nothing can be checked, and when everything is within (November 9) */
    const none = () => [];
    eq('nothing to check: no spec value at all', ORD.specCheck(order({ requirements: [reqs[3]] }), P, none).words, 'Product spec: nothing to check against. The Tera 25-30-R5’s spec has no value for this requirement.');
    eq('nothing to check, two requirements', ORD.specCheck(order({ requirements: [reqs[0], reqs[3]] }), P, none).words, 'Product spec: nothing to check against. The Tera 25-30-R5’s spec has no value for these 2 requirements.');
    eq('one, within', ORD.specCheck(order({ requirements: [reqs[3]] }), P, spec).words, 'Product spec: the measured requirement is within the Tera 25-30-R5’s spec.');
    eq('two, both within', ORD.specCheck(order({ requirements: [reqs[0], reqs[3]] }), P, spec).words, 'Product spec: both measured requirements are within the Tera 25-30-R5’s spec.');
    eq('three, all within', ORD.specCheck(order({ requirements: [reqs[0], reqs[2], reqs[3]] }), P, spec).words, 'Product spec: all 3 measured requirements are within the Tera 25-30-R5’s spec.');
    eq('kind words', ['kpi', 'dim', 'samples', 'passfail', 'doc', 'x'].map(ORD.reqKindWord), ['KPI', 'Dimension', 'Sample count', 'Pass or fail', 'Document', 'Requirement']);
  }

  /* ---------------------------------------------------------- who may edit processes, who delivers */
  {
    const can = (email, role) => ORD.canEditProcesses({ email: email, orgRole: role }, USERS, P);
    eq('the CTO, the CEO and a Sales lead may edit processes', [can('corey@x.com', 'cto'), can('dana@x.com', 'ceo'), can('sam@x.com', 'lead')], [true, true, true]);
    eq('a technical lead and an engineer may not', [can('toru@x.com', 'lead'), can('priya@x.com', 'ic'), ORD.canEditProcesses(null, USERS, P)], [false, false, false]);
    const dv = ORD.deliverers(P, ['PRD-1'], D('2026-12-11'));
    eq('suggested deliverer: covers the product, in the ship date\'s quarter first', dv.map((x) => [x.obj.id, x.match]), [['OBJ-T', true], ['OBJ-T2', true]]);
    eq('a Q1 ship date suggests the Q1 objective', ORD.deliverers(P, ['PRD-1'], D('2027-02-01'))[0].obj.id, 'OBJ-T2');
    eq('membrane: only the objective that delivers it matches', ORD.deliverers(P, ['PRD-2'], D('2026-12-01')).map((x) => [x.obj.id, x.match]), [['OBJ-T', true], ['OBJ-T2', false]]);
    eq('flags', [ORD.flags(P.objectives[0]), ORD.flags(P.objectives[3])], [{ takes: true, delivers: false, productIds: [] }, { takes: false, delivers: false, productIds: [] }]);
    eq('a product names its process', [ORD.processOfProduct(P, 'PRD-2'), ORD.processOfProduct(P, 'nope')], ['from-stock', '']);
  }

  /* ---------------------------------------------------------- a tile and gates bound to the order (Patch 2, boards 2.4, 2.5, 2.7) */
  {
    const reqs = [
      { id: 'r1', type: 'kpi', name: 'Stack power at rated current', targetType: 'statistical', statistic: 'min', direction: 'up', target: 25, unit: 'kW', sampleId: 'r5' },
      { id: 'r2', type: 'kpi', name: 'H₂ outlet pressure', targetType: 'demonstration', direction: 'up', target: 30, unit: 'bar' },
      { id: 'r3', type: 'kpi', name: 'Cell voltage at 2 A/cm²', targetType: 'statistical', statistic: 'average', direction: 'down', target: 1.9, unit: 'V', sampleId: 'r5' },
      { id: 'r4', type: 'dim', name: 'Stack height', spec: 'tol', nominal: 820, tol: 3, unit: 'mm' },
      { id: 'r5', type: 'samples', name: 'Factory test runs', count: 3, per: 'unit', shipped: false },
      { id: 'r6', type: 'passfail', name: 'Leak test at 42 bar', criterion: '', on: 'each' },
      { id: 'r7', type: 'doc', name: 'Factory test report' }
    ];
    const agreed = { answer: 'deviate', deviations: 'Outlet 28 bar, not 30, as rated.', shipOn: D('2026-12-11'), on: D('2026-10-30'), at: 5, by: 'priya@x.com', customer: null, approval: null, targets: { r2: { target: 28 } } };
    const o = order({ requirements: clone(reqs), agreement: clone(agreed) });
    eq('the gates an order gets: its technical steps', ORD.trackGates(o, P, USERS).map((t) => [t.stepId, t.name, t.passes, W(t.planned) + ' ' + t.planned, t.done]),
      [['agree', 'Technical agreement', 'answer', 'Thu ' + D('2026-10-29'), true], ['build', 'Built and tested', 'targets', 'Fri ' + D('2026-12-04'), false], ['ship', 'Shipped', 'shipped', 'Fri ' + D('2026-12-11'), false]]);
    eq('From stock: Picked and packed carries the requirements', ORD.trackGates(order({ steps: clone(ORD.defaultProcesses()['from-stock'].steps) }), P, USERS).map((t) => t.stepId + ':' + t.passes), ['agree:answer', 'pick:targets', 'ship:shipped']);
    eq('a catalog order skips agreement: no gate for it', ORD.trackGates(order({ requirements: [], steps: clone(ORD.defaultProcesses()['from-stock'].steps) }), P, USERS).map((t) => t.stepId), ['pick', 'ship']);
    /* requirements become targets; the agreed 28 bar replaces the asked 30 */
    eq('a deviation changes the target, not the request', [ORD.agreedReq(o, o.requirements[1]).target, o.requirements[1].target, ORD.reqDeviates(o, o.requirements[1]), ORD.reqDeviates(o, o.requirements[0])], [28, 30, true, false]);
    const specs = ORD.reqTargets(o);
    eq('six targets from seven requirements (a sample count makes none, a dimension one: its average within the tolerance)', specs.map((t) => [t.reqId, t.part, t.name, t.targetType, t.statistic || '', t.direction, t.target, t.unit, t.readCount == null ? null : t.readCount, t.rangeSpec || null]), [
      ['r1', '', 'Stack power at rated current', 'statistical', 'min', 'up', 25, 'kW', 6, null],
      ['r2', '', 'H₂ outlet pressure', 'demonstration', '', 'up', 28, 'bar', null, null],
      ['r3', '', 'Cell voltage at 2 A/cm²', 'statistical', 'average', 'down', 1.9, 'V', 6, null],
      ['r4', '', 'Stack height', 'statistical', 'average', 'range', { lo: 817, hi: 823 }, 'mm', 2, { mode: 'minmax' }],
      ['r6', '', 'Leak test at 42 bar', 'binary', '', null, null, '', null, null],
      ['r7', '', 'Factory test report', 'binary', '', null, null, '', null, null]]);
    eq('at most and at least: the largest or the smallest reading', [ORD.reqTargets(order({ requirements: [{ id: 'a', type: 'dim', name: 'Width', spec: 'max', limit: 400, unit: 'mm' }] })).map((t) => t.part + '|' + t.statistic + ' ' + t.direction + ' ' + t.target), ORD.reqTargets(order({ requirements: [{ id: 'a', type: 'dim', name: 'Width', spec: 'min', limit: 380, unit: 'mm' }] })).map((t) => t.part + '|' + t.statistic + ' ' + t.direction + ' ' + t.target)], [['|max down 400'], ['|min up 380']]);
    eq('min / max: the average within the limits', ORD.reqTargets(order({ requirements: [{ id: 'a', type: 'dim', name: 'Width', spec: 'minmax', lo: 380, hi: 400, unit: 'mm' }] })).map((t) => [t.statistic, t.direction, t.target]), [['average', 'range', { lo: 380, hi: 400 }]]);
    /* length / width / thickness (November 10): one KPI per size, "<requirement> - Length" */
    const thick0 = () => ({ id: 't0', type: 'dim', name: 'Thickness', spec: 'tol', nominal: 50, tol: 2, unit: 'µm' });
    const sheet = { id: 'sz', type: 'dim', name: 'Membrane sheet', shape: 'lwt', spec: 'tol', axes: { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, tol: 1, unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } } };
    const os = order({ requirements: [sheet] });
    eq('the shapes', [ORD.DIM_SHAPES.map((x) => x[1]), ORD.dimShape(sheet), ORD.dimShape(thick0()), ORD.dimAxes(sheet).map((x) => x.key + ':' + x.label)],
      [['Single dimension', 'Length / width', 'Length / width / thickness'], 'lwt', 'one', ['L:Length', 'W:Width', 'T:Thickness']]);
    eq('length, width and thickness: three KPIs, each its average within its tolerance, in its own unit', ORD.reqTargets(os).map((t) => [t.part, t.name, t.statistic, t.direction, t.target, t.unit, t.readCount]),
      [['L', 'Membrane sheet - Length', 'average', 'range', { lo: 299, hi: 301 }, 'mm', 2], ['W', 'Membrane sheet - Width', 'average', 'range', { lo: 199, hi: 201 }, 'mm', 2], ['T', 'Membrane sheet - Thickness', 'average', 'range', { lo: 48, hi: 52 }, 'µm', 2]]);
    eq('length and width: two', ORD.reqTargets(order({ requirements: [Object.assign(clone(sheet), { shape: 'lw' })] })).map((t) => t.name), ['Membrane sheet - Length', 'Membrane sheet - Width']);
    eq('on one line: named for it too', ORD.reqTargets(order({ lines: [{ id: 'a', productId: 'PRD-1', qty: 2, unitPrice: 1 }, { id: 'b', productId: 'PRD-2', qty: 3, unitPrice: 1 }], requirements: [Object.assign(clone(sheet), { shape: 'lw', lineIds: ['b'] })] })).map((t) => [t.name, t.readCount]),
      [['Membrane sheet - Length · line 2', 3], ['Membrane sheet - Width · line 2', 3]]);
    eq('at most for each: the largest reading of each', ORD.reqTargets(order({ requirements: [{ id: 'm', type: 'dim', name: 'Envelope', shape: 'lw', spec: 'max', axes: { L: { limit: 1200, unit: 'mm' }, W: { limit: 800, unit: 'mm' } } }] })).map((t) => [t.name, t.statistic, t.direction, t.target]),
      [['Envelope - Length', 'max', 'down', 1200], ['Envelope - Width', 'max', 'down', 800]]);
    eq('in words', [ORD.reqTarget(sheet), ORD.reqSummary(os)], ['L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm', 'Membrane sheet L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm.']);
    eq('each size needs its value, its tolerance, its limits the right way round', [
      ORD.validate(order({ requirements: [Object.assign(clone(sheet), { axes: { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } } })] })),
      ORD.validate(order({ requirements: [Object.assign(clone(sheet), { axes: { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } } })] })),
      ORD.validate(order({ requirements: [{ id: 'm', type: 'dim', name: 'Envelope', shape: 'lw', spec: 'minmax', axes: { L: { lo: 1, hi: 2 }, W: { lo: 5, hi: 3 } } }] })),
      ORD.validate(os)],
      ['Requirement 1 (Membrane sheet) needs its width.', 'Requirement 1 (Membrane sheet) needs a tolerance for its width.', 'Requirement 1 (Envelope) has its limits for its width the wrong way round.', '']);
    ok(ORD.reopens(os, order({ requirements: [Object.assign(clone(sheet), { axes: Object.assign(clone(sheet.axes), { T: { nominal: 60, tol: 2, unit: 'µm' } }) })] })), 'another thickness reopens agreement');
    ok(ORD.reopens(os, order({ requirements: [Object.assign(clone(sheet), { shape: 'lw' })] })), 'so does another shape');
    const spLw = (m) => (m === 'MDL-1' ? [{ name: 'Membrane sheet length', target: 300, unit: 'mm' }, { name: 'Thickness', target: 55, unit: 'µm' }] : []);
    const ck = ORD.specCheck(order({ requirements: [sheet] }), P, spLw);
    eq('Product spec: each size against its own spec value; one too thick', [ck.rows.map((r) => [r.part, r.spec, r.ok]), ck.words],
      [[['L', '300 mm', true], ['W', 'No value', null], ['T', '55 µm', false]], 'Product spec: 1 of the 3 measured values is within the Tera 25-30-R5’s spec. Membrane sheet - Thickness is rated 55 µm; the order asks for 50 ± 2 µm. 1 has no spec value to check against.']);
    eq('samples supplied to the customer: a count of what ships', ORD.reqTargets(order({ requirements: [{ id: 's', type: 'samples', name: 'Coupons', count: 4, per: 'unit', shipped: true }] })).map((t) => [t.name, t.targetType, t.direction, t.target, t.unit]), [['Coupons, supplied', 'demonstration', 'up', 8, 'samples']]);
    /* making them (board 2.4): a tile in Stack builds › Customer orders, starting in Agreed, and three gates */
    const exec = () => ({
      stageGateSets: [{ id: 'S1', objectiveId: 'OBJ-T', name: 'Existing', order: 0, chained: true }], stageGates: [{ id: 'G0', objectiveId: 'OBJ-T', setId: 'S1', name: 'Old gate', plannedDate: 10, actualDate: null }],
      stageGateEdges: [], kpis: [], kpiUpdates: [], tasks: [],
      boards: [{ id: 'B1', objectiveId: 'OBJ-T', name: 'Stack builds', columns: [{ id: 'c-rev', name: 'Review requirements' }, { id: 'c-agr', name: 'Agreed' }, { id: 'c-bld', name: 'Build' }, { id: 'c-tst', name: 'Test' }, { id: 'c-shp', name: 'Shipped' }], swimlanes: [{ id: 'L1', name: 'Customer orders' }], tiles: [] }]
    });
    const doc = exec();
    const made = ORD.makeTracking(o, doc, { objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', tile: { boardId: 'B1', laneId: 'L1', colId: 'c-agr' }, P: P, users: USERS });
    const b = ORD.bound(o, doc);
    eq('a new independent workstream named for the order, after the objective\'s others', [b.set.name, b.set.order, b.set.chained, made.setId === b.set.id], ['PO-1043 · Ridgeline Power', 1, false, true]);
    eq('three gates bound to their steps; the agreement passes at once', b.gates.map((g) => [g.name, g.orderStepId, g.orderPasses, g.plannedDate, g.actualDate, g.status]), [
      ['Technical agreement', 'agree', 'answer', D('2026-10-29'), D('2026-10-30'), 'hit'], ['Built and tested', 'build', 'targets', D('2026-12-04'), null, 'pending'], ['Shipped', 'ship', 'shipped', D('2026-12-11'), null, 'pending']]);
    eq('each gate says what passes it', b.gates[2].intention, 'From PO-1043: passes when shipments cover every line.');
    const built = b.gateOf.build;
    eq('the six targets sit on Built and tested, bound to their requirements', b.kpis.map((k) => [k.hostId === built.id, k.hostType, k.orderReqId + (k.orderPart ? '.' + k.orderPart : ''), k.target]), [[true, 'stageGate', 'r1', 25], [true, 'stageGate', 'r2', 28], [true, 'stageGate', 'r3', 1.9], [true, 'stageGate', 'r4', { lo: 817, hi: 823 }], [true, 'stageGate', 'r6', null], [true, 'stageGate', 'r7', null]]);
    eq('the height is one target: the average of its own readings within 817 to 823 mm', [b.kpis[3].statistic, b.kpis[3].direction, b.kpis[3].rangeSpec, b.kpis[3].readCount, b.kpis[3].readsFrom], ['average', 'range', { mode: 'minmax' }, 2, undefined]);
    eq('the tile starts in Agreed, assigned to who agreed', [b.tile.name, b.tile.col, b.tile.lane, b.tile.enteredCol, b.tile.gatePassed, b.tile.assignee, b.board.id], ['PO-1043 · Ridgeline Power', 'c-agr', 'L1', '2026-10-30', { 'c-rev': '2026-10-30' }, 'priya@x.com', 'B1']);
    eq('nothing else in the document changes', [doc.stageGateSets[0].name, doc.stageGates[0].name, doc.stageGates[0].orderId], ['Existing', 'Old gate', undefined]);
    eq('an order with nothing made has nothing bound', ORD.bound(order({ id: 'o-2' }), doc), null);
    /* made again what was deleted by hand (November 10): the gates in the order's own empty workstream; a tile alone */
    const doc2 = exec();
    const mk = (extra) => ORD.makeTracking(o, doc2, Object.assign({ objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', P: P, users: USERS }, extra));
    mk({ tile: null });
    const set2 = ORD.bound(o, doc2).set;
    doc2.stageGates = doc2.stageGates.filter((g) => g.orderId !== o.id); doc2.kpis = doc2.kpis.filter((k) => k.orderId !== o.id);
    const again = mk({ tile: null });
    const bAgain = ORD.bound(o, doc2);
    eq('gates made again go in the order\'s own workstream, with their targets', [again.setId, doc2.stageGateSets.filter((x) => x.orderId === o.id).length, bAgain.gates.length, bAgain.kpis.length, !!bAgain.tile], [set2.id, 1, 3, 6, false]);
    const tileOnly = mk({ gates: false, tile: { boardId: 'B1', laneId: 'L1', colId: 'c-agr' } });
    eq('a tile alone adds a tile and nothing else', [!!tileOnly.tileId, tileOnly.setId, tileOnly.gateIds.length, ORD.bound(o, doc2).gates.length, !!ORD.bound(o, doc2).tile], [true, null, 0, 3, true]);
    /* both ways (board 2.5): the test gate passes its step, and back */
    const keyOf = (id) => (id === 'OBJ-T' ? 'EXEC-DIV-SE' : 'x');
    const docs = { 'EXEC-DIV-SE': doc };
    const ordersDoc = { v: 1, seq: 1043, processes: ORD.defaultProcesses(), orders: { 'o-1': o } };
    const opt = (canExec) => ({ keyOf: keyOf, writable: () => canExec !== false, today: D('2026-12-04'), todayIso: '2026-12-04', now: 99, who: 'dev@x.com', P: P, users: USERS });
    const step = (id) => o.steps.find((s) => s.id === id);
    let before = ORD.snap(ordersDoc, docs, keyOf);
    built.actualDate = D('2026-12-04'); built.completionMethod = 'auto';
    eq('Built and tested passes: the order\'s step is done on its date', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), step('build').doneOn, step('build').doneBy, step('build').via], [['marked'], D('2026-12-04'), 'dev@x.com', 'gate']);
    eq('Sales reads Built and tested, Dec 4', ORD.view(o, env(D('2026-12-04'))).rows[2].on, D('2026-12-04'));
    eq('a second sync changes nothing', ORD.sync(ordersDoc, docs, ORD.snap(ordersDoc, docs, keyOf), opt()), []);
    /* found passed by an unrelated change (passed in another page): marked, with nobody named */
    delete step('build').doneOn; delete step('build').doneBy; delete step('build').via;
    eq('a gate found passed: the step is marked, by nobody in particular', [ORD.sync(ordersDoc, docs, ORD.snap(ordersDoc, docs, keyOf), opt()).map((c) => c.kind), step('build').doneOn, step('build').doneBy, o.history.slice(-1)[0].by], [['marked'], D('2026-12-04'), '', '']);
    before = ORD.snap(ordersDoc, docs, keyOf);
    built.actualDate = null; built.completionMethod = null;
    eq('the gate un-passed: the step reopens', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), step('build').doneOn], [['unmarked'], undefined]);
    before = ORD.snap(ordersDoc, docs, keyOf);
    step('build').doneOn = D('2026-12-03'); step('build').doneBy = 'priya@x.com';
    eq('the step marked by hand on the Orders tab: the gate passes', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), built.actualDate, built.overrideJustification], [['passed'], D('2026-12-03'), 'Marked done on PO-1043']);
    before = ORD.snap(ordersDoc, docs, keyOf);
    delete step('build').doneOn; delete step('build').doneBy;
    eq('un-marked on the Orders tab: the gate un-passes', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), built.actualDate], [['unpassed'], null]);
    /* dates (board 2.7): moving the gate moves the expected date, never the agreed one */
    before = ORD.snap(ordersDoc, docs, keyOf);
    built.plannedDate = D('2026-12-09');
    ORD.sync(ordersDoc, docs, before, opt());
    let v = ORD.view(o, env(D('2026-12-04')));
    eq('Built and tested slips to Dec 9: expected Dec 9, ship Dec 16, off track (a need date)', [step('build').expectedOn, o.agreement.shipOn, v.expectedShip, v.word], [D('2026-12-09'), D('2026-12-11'), D('2026-12-16'), 'Off track']);
    before = ORD.snap(ordersDoc, docs, keyOf);
    built.plannedDate = D('2026-12-04');
    ORD.sync(ordersDoc, docs, before, opt());
    eq('moved back to its due date: no expected date', step('build').expectedOn, undefined);
    before = ORD.snap(ordersDoc, docs, keyOf);
    step('build').expectedOn = D('2026-12-08');
    eq('an expected date set on the order moves the gate', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), built.plannedDate], [['planned'], D('2026-12-08')]);
    delete step('build').expectedOn; built.plannedDate = D('2026-12-04');
    /* its objective ended (December 21): the order goes on, and nothing it does reaches the objective's gates; a gate's own
       change still reaches the order, and reopened, the next change passes the gate */
    before = ORD.snap(ordersDoc, docs, keyOf);
    doc.objectiveState = [{ objectiveId: 'OBJ-T', status: 'achieved', scoredDay: 1, finalScore: 90 }];
    step('build').doneOn = D('2026-12-03'); step('build').doneBy = 'priya@x.com';
    eq('ended: a step marked done on the order leaves the gate as it was', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), built.actualDate], [[], null]);
    doc.objectiveState = [];
    eq('reopened: the next change passes it', [ORD.sync(ordersDoc, docs, null, opt()).map((c) => c.kind), built.actualDate], [['passed'], D('2026-12-03')]);
    before = ORD.snap(ordersDoc, docs, keyOf);
    delete step('build').doneOn; delete step('build').doneBy; ORD.sync(ordersDoc, docs, before, opt());
    eq('and back as it was', built.actualDate, null);
    /* the agreement gate follows its step: reopened, then answered again with an approver */
    const agr = b.gateOf.agree;
    before = ORD.snap(ordersDoc, docs, keyOf);
    o.agreement = null;
    eq('agreement reopened: its gate un-passes', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind), agr.actualDate], [['unpassed'], null]);
    step('agree').approver = { kind: 'cto' };
    o.agreement = Object.assign(clone(agreed), { approval: { state: 'waiting' } });
    eq('answered, waiting for the CTO: the gate waits too', [ORD.sync(ordersDoc, docs, null, opt()), agr.actualDate], [[], null]);
    o.agreement.approval = { state: 'approved', on: D('2026-11-02'), by: 'corey@x.com' };
    eq('approved from Sales, which can\'t write Execution: the gate waits for Execution', [ORD.sync(ordersDoc, docs, null, opt(false)), agr.actualDate], [[], null]);
    eq('the next change in Execution passes it on the approval date', [ORD.sync(ordersDoc, docs, null, opt()).map((c) => c.kind), agr.actualDate], [['passed'], D('2026-11-02')]);
    /* shipping: a partial shipment leaves the tile; every line shipped moves it to Shipped and passes the gate */
    const tileCol = () => ORD.bound(o, doc).tile.col;
    before = ORD.snap(ordersDoc, docs, keyOf);
    o.shipments = [{ id: 'sh1', on: D('2026-12-10'), lines: [{ lineId: 'l1', qty: 1 }], by: 'dev@x.com' }];
    eq('one of two stacks shipped: the gate waits, the tile stays', [ORD.sync(ordersDoc, docs, before, opt()), b.gateOf.ship.actualDate, tileCol()], [[], null, 'c-agr']);
    before = ORD.snap(ordersDoc, docs, keyOf);
    o.shipments.push({ id: 'sh2', on: D('2026-12-11'), lines: [{ lineId: 'l1', qty: 1 }], by: 'dev@x.com' });
    eq('both shipped: the Shipped gate passes and the tile is in Shipped', [ORD.sync(ordersDoc, docs, before, opt()).map((c) => c.kind).sort(), b.gateOf.ship.actualDate, tileCol(), Object.keys(ORD.bound(o, doc).tile.gatePassed)], [['passed', 'tile'], D('2026-12-11'), 'c-shp', ['c-rev', 'c-agr', 'c-bld', 'c-tst']]);
    o.shipments = [];
    eq('shipments taken back: the Shipped gate un-passes', [ORD.sync(ordersDoc, docs, null, opt()).map((c) => c.kind), b.gateOf.ship.actualDate], [['unpassed'], null]);
    /* answered again after a change: dates and targets follow, readings of a removed requirement go with it */
    const k6 = ORD.bound(o, doc).kpis.find((k) => k.orderReqId === 'r6');
    doc.kpiUpdates.push({ id: 'u1', kpiId: k6.id, value: 1, timestamp: 1 }, { id: 'u2', kpiId: ORD.bound(o, doc).kpis[0].id, value: 25.4, timestamp: 1 });
    o.requirements = o.requirements.filter((q) => q.id !== 'r6');
    o.requirements[0].target = 26;
    o.requirements.push({ id: 'r8', type: 'kpi', name: 'Weight', targetType: 'demonstration', direction: 'down', target: 900, unit: 'kg' });
    o.agreement = Object.assign(clone(agreed), { shipOn: D('2026-12-18'), customer: 'accepted' });   // a later need date, accepted by the customer
    step('agree').approver = null;
    const rf = ORD.refreshTracking(o, doc, P, USERS);
    const b2 = ORD.bound(o, doc);
    eq('refreshed: one target changed, one added, one removed with its reading', [rf.changed, rf.added, rf.removed, rf.readings, doc.kpiUpdates.map((u) => u.id)], [1, 1, 1, 1, ['u2']]);
    eq('the open gates move to the new dates', [b2.gateOf.build.plannedDate, b2.gateOf.ship.plannedDate], [ORD.addWd(D('2026-12-18'), -5), D('2026-12-18')]);
    eq('the target follows the requirement', b2.kpis.find((k) => k.orderReqId === 'r1').target, 26);
    /* a size bound before November 10 (two targets, the smallest reading the largest's sample): answered again,
       the largest becomes its one target and keeps its readings; the smallest goes */
    const k4 = b2.kpis.find((k) => k.orderReqId === 'r4');
    const hiOld = Object.assign(clone(k4), { orderPart: 'hi', name: 'Stack height, largest', statistic: 'max', direction: 'down', target: 823 });
    delete hiOld.rangeSpec;
    const loOld = Object.assign(clone(hiOld), { id: 'KPI-ORD-LO', orderPart: 'lo', name: 'Stack height, smallest', statistic: 'min', direction: 'up', target: 817, readsFrom: hiOld.id });
    doc.kpis = doc.kpis.filter((k) => k.id !== k4.id).concat([hiOld, loOld]);
    doc.kpiUpdates.push({ id: 'u3', kpiId: hiOld.id, value: 821, timestamp: 2 });
    const rf2 = ORD.refreshTracking(o, doc, P, USERS);
    const k4b = ORD.bound(o, doc).kpis.filter((k) => k.orderReqId === 'r4');
    eq('a size bound before today: one target now, its readings kept', [rf2.changed, rf2.removed, rf2.readings, k4b.map((k) => [k.id === hiOld.id, k.orderPart, k.name, k.statistic, k.direction, k.target, k.readsFrom]), doc.kpiUpdates.some((u) => u.id === 'u3')],
      [1, 1, 0, [[true, '', 'Stack height', 'average', 'range', { lo: 817, hi: 823 }, undefined]], true]);
    /* cancelled (board 2.7): technical confirms stopping; open gates and the tile go, passed ones stay */
    const doc3 = exec();
    const o3 = order({ id: 'o-3', no: 1051, customer: 'Sawtooth H2 Hub', requirements: clone(reqs), agreement: clone(agreed) });
    ORD.makeTracking(o3, doc3, { objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', tile: { boardId: 'B1', laneId: 'L1', colId: 'c-bld' }, P: P, users: USERS });
    const b3 = ORD.bound(o3, doc3);
    doc3.kpiUpdates.push({ id: 'u9', kpiId: b3.kpis[0].id, value: 24, timestamp: 1 });
    doc3.stageGateEdges.push({ fromGate: b3.gateOf.ship.id, toGate: 'G0', lagDays: 0 });
    eq('what stopping removes', ORD.stopCounts(o3, doc3), { tile: true, gates: 2, kept: 1, targets: 6, readings: 1 });
    o3.cancelled = { at: 1, by: 'sam@x.com', reason: 'Withdrawn' };
    eq('a cancelled order is left alone by sync', ORD.sync({ orders: { 'o-3': o3 } }, { 'EXEC-DIV-SE': doc3 }, null, opt()), []);
    ORD.stopTracking(o3, doc3);
    const b4 = ORD.bound(o3, doc3);
    eq('stopped: the passed agreement gate stays as a record; no tile, targets, readings or links', [b4.gates.map((g) => g.name), !!b4.tile, b4.kpis.length, doc3.kpiUpdates.length, doc3.stageGateEdges.length, !!b4.set], [['Technical agreement'], false, 0, 0, 0, true]);
    /* ---------------------------------------------------------- tracking rules (November 10, canvas row 3) */
    const bto = clone(ORD.defaultProcesses()['built-to-order'].steps);
    eq('only technical steps can be gates, never Sales\'', ORD.gateSteps(bto.concat([{ id: 'insp', name: 'Inspected', team: 'sales', done: 'manual' }])).map((s) => s.id), ['agree', 'build', 'ship']);
    eq('a rule with nothing set: when technical agrees, the order\'s own workstream, a gate per technical step, the requirements on Built and tested, a tile',
      ORD.normRule(null, bto), { start: 'agree', layout: 'own', shared: { setId: null, name: 'Customer orders', per: 'order' }, gates: { agree: true, build: true, ship: true }, targetsAt: 'build', tile: { on: true, boardId: null, lanes: 'one', laneId: null, stages: {} } });
    const odd = ORD.normRule({ start: 'arrive', layout: 'chain', shared: { name: '  ', per: 'step' }, gates: { build: false, deliver: false }, targetsAt: 'deliver', tile: { on: false, lanes: 'customer', stages: { agree: 'c-rev', build: '' } } }, bto);
    eq('a rule cleaned up: an unknown layout is the order\'s own, a blank name the default, targets only on a gate\'s step, blank stages dropped',
      [odd.start, odd.layout, odd.shared, odd.gates, odd.targetsAt, odd.tile], ['arrive', 'own', { setId: null, name: 'Customer orders', per: 'step' }, { agree: true, build: false, ship: true }, 'build', { on: false, boardId: null, lanes: 'customer', laneId: null, stages: { agree: 'c-rev' } }]);
    eq('From stock: the requirements on Picked and packed', ORD.normRule({}, ORD.defaultProcesses()['from-stock'].steps).targetsAt, 'pick');
    eq('who changes the rule: the objective\'s owners, its division\'s leaders, the CTO and the CEO', USERS.filter((u) => ORD.canEditRule(u, 'OBJ-T', USERS, P)).map((u) => u.email),
      ['corey@x.com', 'dana@x.com', 'toru@x.com', 'erin@x.com', 'old@x.com', 'priya@x.com']);
    eq('nobody signed in changes nothing', ORD.canEditRule(null, 'OBJ-T', USERS, P), false);
    const stg = { agree: 'c-rev', build: 'c-bld', ship: 'c-tst', deliver: 'c-shp', invoice: 'c-shp', pay: 'c-shp' };
    /* the rule an order follows */
    const od = { v: 1, processes: ORD.defaultProcesses(), orders: {} };
    const o1 = order({ requirements: clone(reqs), agreement: clone(agreed) });
    const src = (o) => { const r = ORD.ruleFor(od, o); return [r.source, r.layout, r.changedAt]; };
    eq('no rule saved: tracked as before November 10', src(o1), ['default', 'own', null]);
    od.tracking = { 'OBJ-T': { 'built-to-order': { layout: 'step', tile: { boardId: 'B1', stages: stg }, changedAt: 50, changedBy: 'priya@x.com' } } };
    eq('the objective\'s rule for the order\'s process', src(o1), ['rule', 'step', 50]);
    eq('From stock has its own rule, none saved here', src(order({ processId: 'from-stock', steps: clone(ORD.defaultProcesses()['from-stock'].steps) }))[0], 'default');
    eq('another objective\'s rule doesn\'t apply', src(order({ deliveringObjectiveId: 'OBJ-T2' }))[0], 'default');
    o1.tracking = { custom: true, rule: { layout: 'none' } };
    eq('Custom tracking ticked: the order\'s own', src(o1), ['custom', 'none', undefined]);
    o1.tracking.custom = false;
    eq('unticked: back to the rule', src(o1), ['rule', 'step', 50]);
    delete o1.tracking;
    /* the gates a rule makes (board 3.2) */
    const plan = (r) => ORD.trackPlan(o1, ORD.normRule(r, o1.steps), P, USERS).map((t) => [t.stepId, t.passes, t.targets]);
    eq('its own workstream: a gate per technical step, the requirements on Built and tested', plan({}), [['agree', 'answer', false], ['build', 'targets', true], ['ship', 'shipped', false]]);
    eq('a workstream per step: the same gates', plan({ layout: 'step' }), plan({}));
    eq('Built and tested unticked: no gate for it; the requirements go to Shipped', plan({ gates: { build: false } }), [['agree', 'answer', false], ['ship', 'shipped', true]]);
    eq('the requirements put on Shipped: Built and tested is marked by hand', plan({ targetsAt: 'ship' }), [['agree', 'answer', false], ['build', 'manual', false], ['ship', 'shipped', true]]);
    eq('the requirements put on the agreement', plan({ targetsAt: 'agree' }), [['agree', 'answer', true], ['build', 'manual', false], ['ship', 'shipped', false]]);
    eq('one gate per order: Shipped, dated by the ship date, with the requirements', ORD.trackPlan(o1, ORD.normRule({ layout: 'shared' }, o1.steps), P, USERS).map((t) => [t.stepId, t.passes, t.targets, t.single, t.planned]), [['ship', 'shipped', true, true, D('2026-12-11')]]);
    eq('a gate per step in a shared workstream: the same gates as its own', plan({ layout: 'shared', shared: { per: 'step' } }), plan({}));
    eq('no gates', plan({ layout: 'none' }), []);
    /* made by the rule (board 3.3): a workstream per step, each order adding a gate to each */
    const mkOpt = (extra) => Object.assign({ objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', P: P, users: USERS }, extra || {});
    const dS = exec();
    const oA = order({ requirements: clone(reqs), agreement: clone(agreed) });
    const oB = order({ id: 'o-2', no: 1044, customer: 'Bluefin Hydrogen', requirements: clone(reqs).slice(0, 1), shipBy: D('2026-12-18') });
    const stepRule = ORD.normRule({ layout: 'step', tile: { boardId: 'B1', stages: stg } }, oA.steps);
    const rA = ORD.applyTracking(oA, dS, stepRule, mkOpt());
    const rB = ORD.applyTracking(oB, dS, stepRule, mkOpt());
    const setName = (doc, g) => doc.stageGateSets.find((x) => x.id === g.setId).name;
    eq('three workstreams, made with the first order, independent, after the objective\'s others', dS.stageGateSets.filter((x) => x.orderStepSet).map((x) => [x.name, x.orderStepSet, x.order, x.chained]),
      [['Orders · Technical agreement', 'agree', 1, false], ['Orders · Built and tested', 'build', 2, false], ['Orders · Shipped', 'ship', 3, false]]);
    eq('the next order adds a gate to each, named for it, after the first', ORD.bound(oB, dS).gates.map((g) => [setName(dS, g), g.name, g.order, g.plannedDate]),
      [['Orders · Technical agreement', 'PO-1044 · Bluefin Hydrogen', 1, D('2026-10-29')], ['Orders · Built and tested', 'PO-1044 · Bluefin Hydrogen', 1, D('2026-12-11')], ['Orders · Shipped', 'PO-1044 · Bluefin Hydrogen', 1, D('2026-12-18')]]);
    eq('no workstream of its own; three gates each', [ORD.bound(oA, dS).set, rA.gateIds.length, rB.gateIds.length, rA.setId === dS.stageGateSets[1].id], [null, 3, 3, true]);
    eq('the requirements on each order\'s Built and tested gate', [ORD.bound(oA, dS).kpis.filter((k) => k.hostId === ORD.bound(oA, dS).gateOf.build.id).length, ORD.bound(oB, dS).kpis.length], [6, 1]);
    eq('tiles start in the stage of their order\'s step and keep the stages', [ORD.bound(oA, dS).tile.col, ORD.bound(oB, dS).tile.col, ORD.bound(oA, dS).tile.lane, ORD.bound(oA, dS).tile.orderStages], ['c-bld', 'c-rev', 'L1', stg]);
    eq('the stage now: the current step\'s', [ORD.stageNow(oB, stg, P, USERS), ORD.stageNow(oA, stg, P, USERS), ORD.stageNow(oA, {}, P, USERS)], ['c-rev', 'c-bld', null]);
    /* one shared workstream, one gate per order passing when it ships (decided November 10) */
    const dO = exec();
    const oA2 = clone(oA), oB2 = clone(oB);
    const shared = ORD.normRule({ layout: 'shared', tile: { on: false } }, oA.steps);
    ORD.applyTracking(oA2, dO, shared, mkOpt());
    ORD.applyTracking(oB2, dO, shared, mkOpt());
    const bA2 = ORD.bound(oA2, dO);
    eq('one gate per order in one shared workstream, named for the order, passing when it ships', [dO.stageGateSets.filter((x) => x.orderShared).map((x) => [x.name, x.chained]), bA2.gates.map((g) => [g.name, g.orderStepId, g.orderPasses, g.orderTargets, g.plannedDate, g.order]), ORD.bound(oB2, dO).gates.map((g) => [g.name, g.order])],
      [[['Customer orders', false]], [['PO-1043 · Ridgeline Power', 'ship', 'shipped', true, D('2026-12-11'), 0]], [['PO-1044 · Bluefin Hydrogen', 1]]]);
    eq('it carries the requirements, and says so', [bA2.kpis.length, bA2.kpis.every((k) => k.hostId === bA2.gates[0].id), bA2.gates[0].intention], [6, true, 'From PO-1043: passes when shipments cover every line. Its targets are the order’s requirements.']);
    eq('no tile when the rule has none', [!!bA2.tile, dO.boards[0].tiles.length], [false, 0]);
    const dP = exec();
    ORD.applyTracking(clone(oA), dP, ORD.normRule({ layout: 'shared', shared: { setId: 'S1' }, tile: { on: false } }, oA.steps), mkOpt());
    ORD.applyTracking(clone(oB), dP, ORD.normRule({ layout: 'shared', shared: { name: 'existing', per: 'step' }, tile: { on: false } }, oB.steps), mkOpt());
    eq('a workstream picked, or named as one there: the gates go after its own', dP.stageGates.filter((g) => g.orderId).map((g) => [g.setId, g.name, g.order]),
      [['S1', 'PO-1043 · Ridgeline Power', 1], ['S1', 'PO-1044 · Technical agreement', 2], ['S1', 'PO-1044 · Built and tested', 3], ['S1', 'PO-1044 · Shipped', 4]]);
    eq('no stages: a new tile starts in the first column until agreed, then in Agreed', [ORD.pickCol(exec().boards[0], oB, P, USERS), ORD.pickCol(exec().boards[0], oA, P, USERS), ORD.pickCol({ columns: [{ id: 'x' }, { id: 'y', name: 'Done' }] }, oA, P, USERS)], ['c-rev', 'c-agr', 'x']);
    eq('no gates, a tile with a lane per customer', (() => { const d = exec(); const r = ORD.makeTracking(clone(oB), d, mkOpt({ rule: { layout: 'none', tile: { boardId: 'B1', lanes: 'customer' } } })); const t = d.boards[0].tiles[0]; return [r.gateIds.length, d.stageGateSets.length, r.tileMade, d.boards[0].swimlanes.find((l) => l.id === t.lane).name, t.col]; })(),
      [0, 1, true, 'Bluefin Hydrogen', 'c-rev']);
    /* changed later (board 3.1): the gates move with their dates, targets, readings and links */
    const dM = exec();
    const oM = order({ requirements: clone(reqs), agreement: clone(agreed) });
    const withRule = (r) => ORD.applyTracking(oM, dM, ORD.normRule(r, oM.steps), mkOpt());
    withRule({ tile: { boardId: 'B1', stages: stg } });
    const bM = ORD.bound(oM, dM);
    const ids0 = { agree: bM.gateOf.agree.id, build: bM.gateOf.build.id, ship: bM.gateOf.ship.id };
    const tile0 = bM.tile.id;
    dM.kpiUpdates.push({ id: 'u1', kpiId: bM.kpis[0].id, value: 25.3, timestamp: 1 }, { id: 'u2', kpiId: bM.kpis[2].id, value: 1.93, timestamp: 1 });
    dM.stageGateEdges.push({ fromGate: ids0.build, toGate: 'G0', lagDays: 0 }, { fromGate: ids0.ship, toGate: 'G0', lagDays: 0 });
    bM.gateOf.ship.plannedDate = D('2026-12-14');   // moved in Stage-gates
    bM.gateOf.build.name = 'Built and tested, rev B';   // renamed by hand
    const toStep = withRule({ layout: 'step', tile: { boardId: 'B1', stages: stg } });
    const bM2 = ORD.bound(oM, dM);
    eq('to a workstream per step: the same three gates, moved and named for the order; its own workstream removed', [toStep.moved, toStep.removed, toStep.gateIds, toStep.emptied, bM2.gates.map((g) => [g.id === ids0[g.orderStepId], setName(dM, g), g.name]), !!bM2.set],
      [3, 0, [], 1, [[true, 'Orders · Technical agreement', 'PO-1043 · Ridgeline Power'], [true, 'Orders · Built and tested', 'PO-1043 · Ridgeline Power'], [true, 'Orders · Shipped', 'PO-1043 · Ridgeline Power']], false]);
    eq('with their dates, targets, readings and links; the tile stays where it is', [bM2.gateOf.ship.plannedDate, bM2.kpis.length, bM2.kpis.every((k) => k.hostId === ids0.build), dM.kpiUpdates.length, dM.stageGateEdges.length, toStep.tileId === tile0, toStep.tileMade, toStep.tileRemoved],
      [D('2026-12-14'), 6, true, 2, 2, true, false, false]);
    const dT = exec(), oTl = order({ requirements: clone(reqs), agreement: clone(agreed) });
    ORD.applyTracking(oTl, dT, ORD.normRule({ tile: { boardId: 'B1' } }, oTl.steps), mkOpt());
    const tl0 = ORD.bound(oTl, dT).tile.col;
    const rs = ORD.applyTracking(oTl, dT, ORD.normRule({ tile: { boardId: 'B1', stages: stg } }, oTl.steps), mkOpt());
    eq('a tile given stages goes to the stage of its order’s step', [tl0, rs.restaged, ORD.bound(oTl, dT).tile.col], ['c-agr', true, 'c-bld']);
    bM2.gateOf.agree.name = 'Agreed, PO-1043';
    eq('the same rule again changes nothing, and a gate renamed by hand keeps its name', (() => { const r = withRule({ layout: 'step', tile: { boardId: 'B1', stages: stg } }); return [r.moved, r.removed, r.rehosted, r.gateIds.length, r.kpiIds.length, ORD.bound(oM, dM).gateOf.agree.name]; })(), [0, 0, 0, 0, 0, 'Agreed, PO-1043']);
    /* a preview works on a copy: what would change, and nothing changes */
    const dM0 = JSON.stringify(dM);
    const pv = ORD.previewTracking(oM, dM, ORD.normRule({ layout: 'shared', tile: { boardId: 'B1', stages: stg } }, oM.steps), mkOpt());
    eq('a preview: what moving to one gate per order would do, with the document untouched', [pv.same, pv.moved, pv.removed, pv.rehosted, pv.readings, pv.emptied, JSON.stringify(dM) === dM0], [false, 1, 2, 6, 0, 3, true]);
    eq('a preview of the rule it follows: nothing to change', ORD.previewTracking(oM, dM, ORD.normRule({ layout: 'step', tile: { boardId: 'B1', stages: stg } }, oM.steps), mkOpt()).same, true);
    const pv2 = ORD.previewTracking(oM, dM, ORD.normRule({ layout: 'step', targetsAt: 'ship', tile: { boardId: 'B1', lanes: 'customer' } }, oM.steps), mkOpt());
    eq('the targets on Shipped instead, a lane per customer, no stages: what passes two gates, and the tile, change', [pv2.same, pv2.moved, pv2.rehosted, pv2.repassed, pv2.restaged, pv2.relaned, pv2.doc.boards[0].swimlanes.map((l) => l.name)], [false, 0, 6, 2, true, true, ['Customer orders', 'Ridgeline Power']]);
    const toOne = withRule({ layout: 'shared', tile: { boardId: 'B1', stages: stg } });
    const bM3 = ORD.bound(oM, dM);
    eq('to one gate per order: Shipped moves and carries the targets with their readings; the other two go with their links; the step workstreams left empty go',
      [toOne.moved, toOne.removed, toOne.rehosted, toOne.emptied, bM3.gates.map((g) => [g.id === ids0.ship, g.orderTargets, g.plannedDate]), bM3.kpis.every((k) => k.hostId === ids0.ship), dM.kpiUpdates.length, dM.stageGateEdges.map((e) => e.fromGate === ids0.ship), dM.stageGateSets.map((x) => x.name)],
      [1, 2, 6, 3, [[true, true, D('2026-12-14')]], true, 2, [true], ['Existing', 'Customer orders']]);
    const toNone = withRule({ layout: 'none', tile: { boardId: 'B1', stages: stg } });
    eq('to no gates: the gate goes with its targets and their readings, and the workstream; the tile stays', [toNone.removed, toNone.readings, toNone.emptied, ORD.bound(oM, dM).gates.length, dM.kpis.length, dM.kpiUpdates.length, dM.stageGateEdges.length, dM.stageGateSets.map((x) => x.name), ORD.bound(oM, dM).tile.id === tile0],
      [1, 2, 1, 0, 0, 0, 0, ['Existing'], true]);
    const back = withRule({ tile: { on: false } });
    const bM5 = ORD.bound(oM, dM);
    eq('back to its own workstream, no tile: gates made again, passed where their steps are done, and the targets', [back.gateIds.length, back.kpiIds.length, bM5.set.name, bM5.gates.map((g) => [g.name, g.actualDate != null]), back.tileRemoved, !!bM5.tile],
      [3, 6, 'PO-1043 · Ridgeline Power', [['Technical agreement', true], ['Built and tested', false], ['Shipped', false]], true, false]);
    /* one gate per order: answered again, its targets follow; it passes when every line has shipped */
    const dR = exec();
    const oR = order({ requirements: clone(reqs), agreement: clone(agreed) });
    ORD.applyTracking(oR, dR, ORD.normRule({ layout: 'shared', tile: { on: false } }, oR.steps), mkOpt());
    oR.requirements[0].target = 26;
    oR.requirements.push({ id: 'r8', type: 'kpi', name: 'Weight', targetType: 'demonstration', direction: 'down', target: 900, unit: 'kg' });
    const rfR = ORD.refreshTracking(oR, dR, P, USERS);
    const bR = ORD.bound(oR, dR);
    eq('answered again: the targets follow, on the Shipped gate', [rfR.changed, rfR.added, bR.kpis.length, bR.kpis.every((k) => k.hostId === bR.gateOf.ship.id), bR.kpis.find((k) => k.orderReqId === 'r1').target], [1, 1, 7, true, 26]);
    const kR = () => 'EXEC-DIV-SE';
    const odR = { v: 1, processes: ORD.defaultProcesses(), orders: { 'o-1': oR } };
    const optR = { keyOf: kR, writable: () => true, today: D('2026-12-11'), todayIso: '2026-12-11', now: 99, who: 'dev@x.com', P: P, users: USERS };
    let snapR = ORD.snap(odR, { 'EXEC-DIV-SE': dR }, kR);
    oR.steps.find((s) => s.id === 'build').doneOn = D('2026-12-04');
    eq('Built and tested marked: the one gate waits', [ORD.sync(odR, { 'EXEC-DIV-SE': dR }, snapR, optR), bR.gateOf.ship.actualDate], [[], null]);
    snapR = ORD.snap(odR, { 'EXEC-DIV-SE': dR }, kR);
    oR.shipments = [{ id: 'sh1', on: D('2026-12-11'), lines: [{ lineId: 'l1', qty: 2 }], by: 'dev@x.com' }];
    eq('every line shipped: it passes', [ORD.sync(odR, { 'EXEC-DIV-SE': dR }, snapR, optR).map((c) => c.kind), bR.gateOf.ship.actualDate], [['passed'], D('2026-12-11')]);
    /* tiles in the stage of their step (board 3.4) */
    const kS = () => 'EXEC-DIV-SE';
    const docsS = { 'EXEC-DIV-SE': dS };
    const odS = { v: 1, processes: ORD.defaultProcesses(), orders: { 'o-1': oA, 'o-2': oB } };
    const optS = (extra) => Object.assign({ keyOf: kS, writable: () => true, today: D('2026-12-04'), todayIso: '2026-12-04', now: 99, who: 'dev@x.com', P: P, users: USERS }, extra || {});
    const tA = () => ORD.bound(oA, dS).tile;
    let snapS = ORD.snap(odS, docsS, kS);
    Object.assign(oA.steps.find((s) => s.id === 'build'), { doneOn: D('2026-12-04'), note: 'Voltage re-run at 80 °C passed' });
    eq('Built and tested marked: its gate passes and the tile moves to the stage of Shipped', [ORD.sync(odS, docsS, snapS, optS()).map((c) => c.kind).sort(), tA().col, tA().enteredCol], [['passed', 'tile'], 'c-tst', '2026-12-04']);
    eq('marked with a note: the gate passes with it', ORD.bound(oA, dS).gateOf.build.overrideJustification, 'Marked done on PO-1043: Voltage re-run at 80 °C passed');
    ORD.moveTile(dS.boards[0], tA().id, 'c-agr', null, '2026-12-05');
    eq('in a stage tied to no step (on hold): it stays until the step changes', [ORD.sync(odS, docsS, ORD.snap(odS, docsS, kS), optS()), tA().col], [[], 'c-agr']);
    ORD.moveTile(dS.boards[0], tA().id, 'c-rev', null, '2026-12-05');
    eq('in another step\'s stage: back to the stage of its step', [ORD.sync(odS, docsS, ORD.snap(odS, docsS, kS), optS()).map((c) => c.kind), tA().col], [['tile'], 'c-tst']);
    snapS = ORD.snap(odS, docsS, kS);
    oA.shipments = [{ id: 'sh1', on: D('2026-12-11'), lines: [{ lineId: 'l1', qty: 2 }], by: 'dev@x.com' }];
    eq('shipped, seen from Sales (which can\'t write Execution): the tile waits', [ORD.sync(odS, docsS, snapS, optS({ writable: () => false })), tA().col], [[], 'c-tst']);
    eq('the next change in Execution passes Shipped and moves the tile to the stage of Delivered', [ORD.sync(odS, docsS, ORD.snap(odS, docsS, kS), optS()).map((c) => c.kind).sort(), tA().col], [['passed', 'tile'], 'c-shp']);
    eq('the other order\'s tile is left alone', ORD.bound(oB, dS).tile.col, 'c-rev');
    /* a tile moved on the kanban, as its steps see it */
    const oT = order({ requirements: clone(reqs), agreement: clone(agreed) });
    const bd = exec().boards[0];
    const tileT = { id: 't1', orderId: 'o-1', col: 'c-bld', orderStages: stg };
    const tp = (col, o, t) => { const r = ORD.tilePlan(o || oT, t || tileT, bd, col, P, USERS); return [r.kind, r.row ? r.row.id : null, r.why || '']; };
    eq('into the next step\'s stage: marks the step it leaves', tp('c-tst'), ['mark', 'build', '']);
    eq('within its stage, or into one tied to no step: nothing to mark', [tp('c-bld')[0], tp('c-agr')[0]], ['free', 'free']);
    eq('two stages on: refused', tp('c-shp'), ['refuse', null, 'Move it one stage at a time.']);
    eq('back into the agreement\'s stage: an answer is reopened on the order', tp('c-rev'), ['refuse', null, 'Technical agreement is reopened on the order.']);
    oT.steps.find((s) => s.id === 'build').doneOn = D('2026-12-04');
    tileT.col = 'c-tst';
    eq('at Shipped, on into the stage of Delivered: Record shipment', tp('c-shp'), ['ship', 'ship', '']);
    eq('back into Built and tested\'s stage: reopens it', tp('c-bld'), ['reopen', 'build', '']);
    eq('waiting on the answer, moved on: refused', tp('c-bld', order({ requirements: clone(reqs) }), Object.assign({}, tileT, { col: 'c-rev' })), ['refuse', null, 'Answer its Technical agreement on the order first.']);
    oT.shipments = [{ id: 'sh1', on: D('2026-12-11'), lines: [{ lineId: 'l1', qty: 2 }], by: 'dev@x.com' }];
    eq('at Delivered, on into another stage: Sales marks it', tp('c-agr', oT, Object.assign({}, tileT, { col: 'c-shp', orderStages: Object.assign({}, stg, { invoice: 'c-agr' }) })), ['refuse', null, 'Sales marks Delivered.']);
    eq('a cancelled order\'s tile moves freely', tp('c-shp', Object.assign(clone(oT), { cancelled: { at: 1 } }), Object.assign({}, tileT, { col: 'c-rev' }))[0], 'free');
    eq('a tile without stages (before November 10): only its last column means shipped', [tp('c-shp', order(), { id: 't2', orderId: 'o-1', col: 'c-agr' })[0], tp('c-tst', order(), { id: 't2', orderId: 'o-1', col: 'c-agr' })[0]], ['ship', 'free']);
    /* cancelled in a workstream per step: its open gates go; a step's workstream it empties goes */
    const dC = exec();
    const oC = order({ requirements: clone(reqs), agreement: clone(agreed) });
    ORD.applyTracking(oC, dC, stepRule, mkOpt());
    ORD.stopTracking(oC, dC);
    eq('stopped: Technical agreement keeps its passed gate; the two step workstreams left empty go', dC.stageGateSets.map((x) => x.name), ['Existing', 'Orders · Technical agreement']);
  }

  /* ---------------------------------------------------------- area and volume (November 12) */
  {
    const sheet = () => ({ id: 'sz', type: 'dim', name: 'Membrane sheet', shape: 'lwt', spec: 'tol', axes: { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, tol: 1, unit: 'mm' }, T: { nominal: 50, tol: 2, unit: 'µm' } }, calc: { A: '', V: 'cm³' } });
    const A = ORD.calcInfo(sheet(), 'A'), V = ORD.calcInfo(sheet(), 'V');
    eq('the area: the sizes’ limits multiplied, the nominal sizes its nominal, in the length’s unit squared', [A.lo, A.hi, A.nominal, A.unit, A.of], [299 * 199, 301 * 201, 60000, 'mm²', 'L × W']);
    eq('the volume in cm³: each size brought into centimetres first', [V.lo, V.hi, V.nominal, V.unit, V.of], [2.856048, 3.146052, 3, 'cm³', 'L × W × T']);
    eq('in words, and in the requirement’s target', [ORD.calcWords(A), ORD.calcWords(V), ORD.reqTarget(sheet())],
      ['59,501 to 60,501 mm² (60,000 nominal)', '2.85605 to 3.14605 cm³ (3 nominal)', 'L 300 ± 1 mm × W 200 ± 1 mm × T 50 ± 2 µm · Area 59,501 to 60,501 mm² (60,000 nominal) · Volume 2.85605 to 3.14605 cm³ (3 nominal)']);
    eq('the units it can be in: the length’s own, then the usual ones', [ORD.calcUnits(sheet(), 'A'), ORD.calcUnits(sheet(), 'V'), ORD.calcUnits(Object.assign(sheet(), { axes: Object.assign(sheet().axes, { L: { nominal: 300, tol: 1, unit: 'µm' } }) }), 'A')],
      [['mm²', 'cm²', 'm²', 'in²'], ['mm³', 'cm³', 'm³', 'in³'], ['µm²', 'mm²', 'cm²', 'm²', 'in²']]);
    eq('lengths as typed', ['inch', 'μm', 'MM', 'kg', 'microns', '"', ' cm '].map(ORD.lenUnit), ['in', 'µm', 'mm', null, 'µm', 'in', 'cm']);
    const env = { id: 'm', type: 'dim', name: 'Envelope', shape: 'lw', spec: 'max', axes: { L: { limit: 1200, unit: 'mm' }, W: { limit: 800, unit: 'mm' } }, calc: { A: 'm²' } };
    const pad = { id: 'n', type: 'dim', name: 'Pad', shape: 'lw', spec: 'min', axes: { L: { limit: 2, unit: 'in' }, W: { limit: 30, unit: 'mm' } }, calc: { A: 'cm²' } };
    const tray = (u) => ({ id: 'q', type: 'dim', name: 'Tray', shape: 'lw', spec: 'minmax', axes: { L: { lo: 10, hi: 12, unit: 'cells' }, W: { lo: 4, hi: 5, unit: u } }, calc: { A: '' } });
    const shim = { id: 'z', type: 'dim', name: 'Shim', shape: 'lw', spec: 'tol', axes: { L: { nominal: 1, tol: 2, unit: 'mm' }, W: { nominal: 10, tol: 1, unit: 'mm' } }, calc: { A: '' } };
    eq('at most: the largest sizes multiplied; at least: the smallest; inches convert', [ORD.calcWords(ORD.calcInfo(env, 'A')), ORD.calcWords(ORD.calcInfo(pad, 'A'))], ['≤ 0.96 m²', '≥ 15.24 cm²']);
    eq('min / max: no nominal; sizes that aren’t lengths multiply as typed', [ORD.calcWords(ORD.calcInfo(tray('cells'), 'A')), ORD.calcUnits(tray('cells'), 'A'), ORD.calcWords(ORD.calcInfo(tray('kg'), 'A'))], ['40 to 60 cells²', [], '40 to 60 cells·kg']);
    eq('a lower limit below zero counts as zero', ORD.calcWords(ORD.calcInfo(shim, 'A')), '0 to 33 mm² (10 nominal)');
    eq('only what is ticked, and only for its shape', [ORD.dimCalcs(sheet()), ORD.dimCalcs(Object.assign(sheet(), { calc: { V: '' } })), ORD.dimCalcs(Object.assign(sheet(), { shape: 'lw' })), ORD.dimCalcs({ id: 'x', type: 'dim', spec: 'tol', nominal: 1, tol: 0.1, unit: 'mm', calc: { A: '' } }), ORD.dimCalcs(Object.assign(sheet(), { calc: {} }))].map((cs) => cs.map((x) => x[0])),
      [['A', 'V'], ['V'], ['A'], [], []]);
    const plain = sheet(); delete plain.calc;
    const os = order({ requirements: [plain] });
    ok(!ORD.reopens(os, order({ requirements: [Object.assign(clone(plain), { calc: {} })] })), 'nothing ticked reads as before');
    ok(ORD.reopens(os, order({ requirements: [sheet()] })), 'ticking the area reopens agreement');
    ok(ORD.reopens(order({ requirements: [sheet()] }), order({ requirements: [Object.assign(sheet(), { calc: { A: '', V: 'mm³' } })] })), 'so does another unit');
    eq('five KPIs: the sizes, then the area and the volume, each read as the sizes are', ORD.reqTargets(order({ requirements: [sheet()] })).map((t) => [t.part, t.name, t.statistic, t.direction, t.target, t.unit, t.readCount, t.rangeSpec || null, t.calc || null]), [
      ['L', 'Membrane sheet - Length', 'average', 'range', { lo: 299, hi: 301 }, 'mm', 2, { mode: 'minmax' }, null],
      ['W', 'Membrane sheet - Width', 'average', 'range', { lo: 199, hi: 201 }, 'mm', 2, { mode: 'minmax' }, null],
      ['T', 'Membrane sheet - Thickness', 'average', 'range', { lo: 48, hi: 52 }, 'µm', 2, { mode: 'minmax' }, null],
      ['A', 'Membrane sheet - Area', 'average', 'range', { lo: 59501, hi: 60501 }, 'mm²', 2, { mode: 'minmax' }, ['L', 'W']],
      ['V', 'Membrane sheet - Volume', 'average', 'range', { lo: 2.856048, hi: 3.146052 }, 'cm³', 2, { mode: 'minmax' }, ['L', 'W', 'T']]]);
    eq('at most: the largest area; at least: the smallest', [ORD.reqTargets(order({ requirements: [env] }))[2], ORD.reqTargets(order({ requirements: [pad] }))[2]].map((t) => [t.name, t.statistic, t.direction, t.target, t.unit]),
      [['Envelope - Area', 'max', 'down', 0.96, 'm²'], ['Pad - Area', 'min', 'up', 15.24, 'cm²']]);
    const dv = { answer: 'deviate', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null, targets: { sz: { axes: { L: { nominal: 300, tol: 1, unit: 'mm' }, W: { nominal: 200, tol: 1, unit: 'mm' }, T: { nominal: 60, tol: 2, unit: 'µm' } } } } };
    eq('a deviation on the thickness: the volume follows it, the area doesn’t', ORD.reqTargets(order({ requirements: [sheet()], agreement: dv })).filter((t) => t.calc).map((t) => [t.part, t.target]),
      [['A', { lo: 59501, hi: 60501 }], ['V', { lo: 3.451058, hi: 3.751062 }]]);
    /* each unit's readings multiplied */
    const docV = { stageGateSets: [], stageGates: [], stageGateEdges: [], kpis: [], kpiUpdates: [], tasks: [], boards: [] };
    const oV = order({ requirements: [sheet()], agreement: { answer: 'agree', shipOn: D('2026-12-11'), on: D('2026-10-30'), by: 'priya@x.com', customer: null } });
    ORD.makeTracking(oV, docV, { objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', P: P, users: USERS });
    const kOf = (pt) => ORD.bound(oV, docV).kpis.find((k) => k.orderPart === pt);
    eq('the area and the volume sit with the sizes, each knowing its sizes', ORD.bound(oV, docV).kpis.map((k) => [k.orderPart, k.calc || null, k.hostId === kOf('L').hostId]), [['L', null, true], ['W', null, true], ['T', null, true], ['A', ['L', 'W'], true], ['V', ['L', 'W', 'T'], true]]);
    const post = (pt, value, ts, batch) => docV.kpiUpdates.push(Object.assign({ id: 'u-' + pt + ts, kpiId: kOf(pt).id, value: value, timestamp: ts }, batch ? { batch: batch } : {}));
    const reads = (pt) => docV.kpiUpdates.filter((u) => u.kpiId === kOf(pt).id).map((u) => [u.value, u.timestamp, !!u.calc]);
    eq('nothing read yet: nothing worked out', [ORD.calcReadings(oV, docV), reads('A'), reads('V')], [0, [], []]);
    post('L', 300.2, 1); post('W', 200.1, 2); post('L', 299.8, 3); post('T', 50, 4); post('W', 199.9, 5);
    eq('each unit: the nth length times the nth width (and thickness), dated by the last of them; as many as the fewest', [ORD.calcReadings(oV, docV), reads('A'), reads('V')],
      [2, [[60070.02, 2, true], [59930.02, 5, true]], [[3.003501, 4, true]]]);
    eq('again: nothing changes', ORD.calcReadings(oV, docV), 0);
    docV.kpiUpdates.push({ id: 'h1', kpiId: kOf('A').id, value: 1, timestamp: 9 });
    eq('a reading posted on the area by hand goes', [ORD.calcReadings(oV, docV), reads('A')], [1, [[60070.02, 2, true], [59930.02, 5, true]]]);
    post('L', 301, 10, 'run 2');
    eq('a new batch of lengths: units pair from it', [ORD.calcReadings(oV, docV), reads('A'), reads('V')], [2, [[60230.1, 10, true]], [[3.011505, 10, true]]]);
    post('W', 200, 12, 'run 2');
    const odV = { v: 1, processes: ORD.defaultProcesses(), orders: { 'o-1': oV } };
    eq('every order, but only in the documents this page writes', [ORD.calcAll(odV, { 'EXEC-DIV-SE': docV }, { keyOf: () => 'EXEC-DIV-SE', writable: () => false }), reads('A'), ORD.calcAll(odV, { 'EXEC-DIV-SE': docV }, { keyOf: () => 'EXEC-DIV-SE', writable: (k) => k === 'EXEC-DIV-SE' }), reads('A')],
      [0, [[60230.1, 10, true]], 2, [[60200, 12, true]]]);
    /* its objective ended (December 21): what was worked out stays, whatever is read after; another's end changes nothing */
    post('W', 210, 14, 'run 2'); post('L', 302, 14, 'run 2');
    const calcV = () => ORD.calcAll(odV, { 'EXEC-DIV-SE': docV }, { keyOf: () => 'EXEC-DIV-SE', writable: () => true });
    docV.objectiveState = [{ objectiveId: 'OBJ-T', status: 'achieved', scoredDay: 1, finalScore: 90 }];
    eq('an ended objective’s area and volume stay', [calcV(), reads('A')], [0, [[60200, 12, true]]]);
    docV.objectiveState = [{ objectiveId: 'OBJ-T', status: 'abandoned' }];
    eq('an abandoned one’s too', [calcV(), reads('A')], [0, [[60200, 12, true]]]);
    docV.objectiveState = [{ objectiveId: 'OBJ-T', status: 'continued', to: 'OBJ-T2' }];
    eq('and one that closed with its quarter and went on (December 22)', [calcV(), reads('A')], [0, [[60200, 12, true]]]);
    docV.objectiveState = [{ objectiveId: 'OBJ-OTHER', status: 'achieved' }];
    eq('another objective’s end changes nothing: worked out again', [calcV() > 0, reads('A').length], [true, 2]);
    docV.kpiUpdates = docV.kpiUpdates.filter((u) => u.timestamp !== 14); docV.objectiveState = []; calcV();
    docV.kpiUpdates = docV.kpiUpdates.filter((u) => u.kpiId !== kOf('T').id);
    eq('the thicknesses removed: the volumes go', [ORD.calcReadings(oV, docV), reads('V'), reads('A').length], [1, [], 1]);
    oV.requirements[0].calc = { A: '' };
    const rfV = ORD.refreshTracking(oV, docV, P, USERS);
    eq('the volume unticked and answered again: its KPI goes', [rfV.removed, ORD.bound(oV, docV).kpis.map((k) => k.orderPart)], [1, ['L', 'W', 'T', 'A']]);
  }

  /* ---------------------------------------------------------- words */
  eq('due words', [{ from: 'po', n: 0 }, { from: 'po', n: 2, unit: 'wd' }, { from: 'ship', n: -5, unit: 'wd' }, { from: 'ship', n: 0 }, { from: 'ship', n: 5, unit: 'd' }, { from: 'delivery', n: 0 }, { from: 'invoice', n: 0, terms: true }, { from: 'ship', n: -1, unit: 'wd' }].map((r) => ORD.dueWords(r, 30)),
    ['When added', '2 working days after the PO', '5 working days before shipping', 'On the agreed ship date', '5 days after shipping', 'On delivery', 'Invoice date plus Net 30', '1 working day before shipping']);
  eq('done words', [{ done: 'answer', approver: { kind: 'cto' } }, { done: 'answer', approver: null }, { done: 'manual', id: 'build' }, { done: 'paid' }].map(ORD.doneWords), ['An answer is recorded and approved', 'An answer is recorded', 'By hand with a test report', 'Payments cover the invoice']);
  eq('labels', [ORD.label({ no: 1043 }), ORD.label({})], ['PO-1043', 'New order']);
  eq('day words', [ORD.dayWords(D('2026-12-11')), ORD.dayWords(null)], ['Dec 11', '—']);
  numberingChecks(ORD);
  unitTests(ORD);
  importTests(ORD);
  fixTests(ORD);
  snTests(ORD);
  buildTests(ORD);
}

/* ---------------------------------------------------------- how a line was made (December 2, canvas row 8): the
   technical update's rows and units written into the line's Production notes in the order asked, following the
   inputs line by line (N-1), by type (N-2), CCM's process record from before kept (N-3), worked-out loadings (N-5),
   the note's layout (N-6), the checks and what's kept */
function buildTests(ORD) {
  eq('which types take the rows: CCM, unitized CCM and MEA all of it, membrane the line’s rows, stack and system none (N-2)',
    ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system', ''].map(ORD.buildKind), ['line', 'all', 'all', 'all', '', '', '']);
  eq('a membrane’s rows end at the glue layer, its blade row the Total blade height it has (N-3); a CCM’s the decal conditions too',
    [ORD.buildRows('membrane').map((r) => r.name + (r.proc ? ' (' + r.proc + ')' : '')), ORD.buildRows('ccm').map((r) => r.name), ORD.buildRows('stack')],
    [['Base membrane', 'sPPSU', 'Total blade height (blade)', 'Crosslinker', 'Solvent type', 'Crosslinking conditions', 'Glue layer'],
      ['Base membrane', 'sPPSU', 'Blade height', 'Crosslinker', 'Solvent type', 'Crosslinking conditions', 'Glue layer', 'Decal conditions'], []]);
  eq('the process record asked for now: none for a membrane (a row) or a CCM; a CCM’s from before kept, read only; unitized CCM and MEA keep theirs (N-3)',
    [ORD.procNow('membrane'), ORD.procNow('ccm'), ORD.procOld('ccm').map((p) => p[1]), ORD.procNow('mea').map((p) => p[1]), ORD.procNow('stack').map((p) => p[0]), ORD.procOld('uccm')],
    [[], [], ['Coating', 'Transfer press', 'Anode blade height, mil', 'Cathode blade height, mil'], ['Frame lamination', 'Bonding press'], ['cells', 'compression'], []]);
  const po = ORD.unitNames('ROC-CCM-1039-01 to -60');
  eq('units by name: a run, a PO’s range, a list (each once), else numbered by the number made; none for nothing',
    [ORD.unitNames('CT-1 thru CT-6'), [po.length, po[0], po[59]], ORD.unitNames('A, B; A'), ORD.unitNames('', '3'), ORD.unitNames('', 0), ORD.unitNames('CT-1 thru CT-9000').length],
    [['CT-1', 'CT-2', 'CT-3', 'CT-4', 'CT-5', 'CT-6'], [60, 'ROC-CCM-1039-01', 'ROC-CCM-1039-60'], ['A', 'B'], ['1', '2', '3'], [], ORD.UNITS_MAX]);
  eq('a loading worked out: the tape’s × the decal %, to two decimals, a half up; nothing wanting either (N-5)',
    [ORD.workedLoad('0.44', '93'), ORD.workedLoad('0.44', '88'), ORD.workedLoad('0.3', '95'), ORD.workedLoad('0.285', '100'), ORD.workedLoad(0.32, 96), ORD.workedLoad('0.44', ''), ORD.workedLoad('', '93'), ORD.workedLoad('0', '93'), ORD.workedLoad('x', '9')],
    ['0.41', '0.39', '0.29', '0.29', '0.31', '', '', '', '']);
  eq('words put in a note as they read: a star, an underscore that would start a mark, a backslash before one',
    [ORD.richEsc('IrO*2'), ORD.richEsc('L2611_04'), ORD.richEsc('_x'), ORD.richEsc('a\\*'), ORD.richPlain(ORD.richEsc('*lot* _4_ a\\*'))], ['IrO\\*2', 'L2611_04', '\\_x', 'a\\\\\\*', '*lot* _4_ a\\*']);
  const SAW = {
    build: { base: { name: 'BF-12', lot: 'L2611-04', ord: '4471-12' }, sppsu: { wt: '18', batch: 'SP-1126-02' }, blade: '10', xl: { type: 'XL-2', amt: '0.10' }, solvent: 'NMP',
      xlc: '120 °C, 4 h, under vacuum', glue: { on: true, wt: '5', layers: '2', blade: '4' }, decal: { pres: '500', presU: 'psi(g)', min: '3', temp: '140', aL: '70.7', aW: '70.7', aU: 'mm', cL: '70.7', cW: '70.7', cU: 'mm' } },
    tapes: { a: [{ id: 'ta', name: 'IrOx A-1126', sp: 'IrO₂', load: '0.44' }], c: [{ id: 'tc', name: 'Pt/C C-1119', sp: 'Pt/C', load: '0.32' }] },
    units: { 'CT-1': { a: '93', c: '95' }, 'CT-2': { a: '92', c: '96' }, 'CT-3': { a: '88', aL: '0.38', c: '94', note: 'Anode edge lifted on transfer; trimmed 2 mm.' },
      'CT-4': { a: '94', c: '95' }, 'CT-5': { a: '93', c: '97' }, 'CT-6': { a: '92', c: '95' } }
  };
  const SIX = ORD.unitNames('CT-1 thru CT-6'), NOTE = [
    '**Base membrane:** BF-12, lot L2611-04, order #4471-12', '**sPPSU:** 18 wt%, batch SP-1126-02', '**Blade height:** 10 mil', '**Crosslinker:** XL-2, 0.10 per RU', '**Solvent type:** NMP',
    '**Crosslinking conditions:** 120 °C, 4 h, under vacuum', '**Glue layer:** 5 wt%, 2 layers, 4 mil blade height',
    '**Decal conditions:** 500 psi(g), 3 min, 140 °C; anode decal 70.7 × 70.7 mm, cathode decal 70.7 × 70.7 mm', '',
    '**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm²', '**Cathode catalyst tape:** Pt/C C-1119, Pt/C, 0.32 mg/cm²', '**Sample catalyst loading:**',
    '- CT-1: anode decal 93%, 0.41 mg/cm²; cathode decal 95%, 0.30 mg/cm²', '- CT-2: anode decal 92%, 0.40 mg/cm²; cathode decal 96%, 0.31 mg/cm²',
    '- CT-3: anode decal 88%, 0.38 mg/cm²; cathode decal 94%, 0.30 mg/cm². *Anode edge lifted on transfer; trimmed 2 mm.*', '- CT-4: anode decal 94%, 0.41 mg/cm²; cathode decal 95%, 0.30 mg/cm²',
    '- CT-5: anode decal 93%, 0.41 mg/cm²; cathode decal 97%, 0.31 mg/cm²', '- CT-6: anode decal 92%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²'].join('\n');
  const L = (m, ns, kind) => ORD.buildLines(kind || 'ccm', m, ns || SIX);
  eq('the note: the line’s items a line each, names in bold, a blank line, each tape once, a bullet per CCM, its notes in italics, in the order asked (N-6)', ORD.buildText(L(SAW)), NOTE);
  eq('its keys and how each starts', L(SAW).map((x) => x.k + ' ' + x.g).slice(6, 11).concat([L(SAW)[12].h]), ['glue b', 'decal b', 'tapeA u', 'tapeC u', 'loads u', '- CT-2:']);
  eq('in a cell: the lines between dots, the marks gone', [ORD.richPlain(NOTE).split(' · ').length, ORD.richPlain(NOTE).split(' · ').slice(0, 3)],
    [17, ['Base membrane: BF-12, lot L2611-04, order #4471-12', 'sPPSU: 18 wt%, batch SP-1126-02', 'Blade height: 10 mil']]);
  const part = clone(SAW);
  part.build = { base: { lot: 'L9' }, glue: { on: true }, decal: { pres: '25', presU: 'ft-lb', aL: '2.8', aU: 'in' }, sppsu: { wt: '' } };
  part.units = { 'CT-2': { note: 'Re-pressed' }, 'CT-5': { aL: '0.38' } };
  eq('what’s blank left out: a lot alone, a glue layer ticked with nothing in it, a size wanting its width, a CCM with notes only, a loading typed with no decal %',
    L(part).map((x) => x.t), ['**Base membrane:** lot L9', '**Glue layer:** present', '**Decal conditions:** 25 ft-lb; anode decal 2.8 × ? in', '**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm²',
      '**Cathode catalyst tape:** Pt/C C-1119, Pt/C, 0.32 mg/cm²', '**Sample catalyst loading:**', '- CT-2: *Re-pressed*', '- CT-5: anode 0.38 mg/cm²']);
  const off = clone(SAW);
  off.build.glue.on = false; off.units = {};
  eq('a glue layer not ticked, and tapes with no CCM’s loadings: no glue line, no loading head', L(off).map((x) => x.k), ['base', 'sppsu', 'blade', 'xl', 'solvent', 'xlc', 'decal', 'tapeA', 'tapeC']);
  const mem = Object.assign(clone(SAW), { proc: { blade: 12 } });
  eq('a membrane: its Total blade height (the process record’s), no decal conditions, no units (N-2, N-3)', L(mem, SIX, 'membrane').map((x) => x.t),
    ['**Base membrane:** BF-12, lot L2611-04, order #4471-12', '**sPPSU:** 18 wt%, batch SP-1126-02', '**Total blade height:** 12 mil', '**Crosslinker:** XL-2, 0.10 per RU', '**Solvent type:** NMP',
      '**Crosslinking conditions:** 120 °C, 4 h, under vacuum', '**Glue layer:** 5 wt%, 2 layers, 4 mil blade height']);
  eq('a stack: none', L(SAW, SIX, 'stack'), []);
  const two = clone(SAW);
  two.tapes.a.push({ id: 'tb', name: 'IrOx A-1201', sp: 'IrO₂', load: '0.47' }, { id: 'tx', name: 'Spare' });
  two.units['CT-5'].ta = 'tb'; two.units['CT-6'].ta = 'tb';
  eq('a second tape: each tape once with the CCMs that used it, one used by none left out; a CCM’s loading from its own tape',
    L(two).filter((x) => /^(tapeA|u:CT-[56])$/.test(x.k)).map((x) => x.t),
    ['**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm² (CT-1 thru CT-4); IrOx A-1201, IrO₂, 0.47 mg/cm² (CT-5 thru CT-6)',
      '- CT-5: anode decal 93%, 0.44 mg/cm²; cathode decal 97%, 0.31 mg/cm²', '- CT-6: anode decal 92%, 0.43 mg/cm²; cathode decal 95%, 0.30 mg/cm²']);
  eq('…and with no names yet, every tape', L(two, []).filter((x) => x.k === 'tapeA').map((x) => x.t), ['**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm²; IrOx A-1201, IrO₂, 0.47 mg/cm²; Spare']);
  /* following the inputs (N-1) */
  const f0 = ORD.noteFollow('', null, L(SAW));
  eq('written the first time: every line, what each wrote kept', [f0.v, f0.wrote.length, Object.keys(f0.from).length, f0.both], [NOTE, 17, 17, []]);
  const hand = NOTE + '\n\nPacked with desiccant, two to a box.';
  const c4 = clone(SAW); c4.units['CT-4'].a = '90';
  const f1 = ORD.noteFollow(hand, f0.from, L(c4));
  eq('an input changed: its line says so, the line typed by hand stays', [f1.v.split('\n')[15], f1.v.split('\n').slice(-1)[0], f1.wrote, f1.from['u:CT-4'], f1.both],
    ['- CT-4: anode decal 90%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²', 'Packed with desiccant, two to a box.', ['u:CT-4'], '- CT-4: anode decal 90%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²', []]);
  eq('nothing changed: the note as it is', ORD.noteFollow(hand, f0.from, L(SAW)), { v: hand, from: f0.from, both: [], wrote: [] });
  const ed = hand.replace('- CT-4: anode decal 94%, 0.41 mg/cm²', '- CT-4: anode decal 94%, 0.41 mg/cm², re-pressed');
  eq('a line edited by hand stays while its input says what it said', ORD.noteFollow(ed, f0.from, L(SAW)).v, ed);
  const f2 = ORD.noteFollow(ed, f0.from, L(c4));
  eq('changed both ways: asked, the edited line kept meanwhile', [f2.both, f2.v === ed, f2.from['u:CT-4']],
    [[{ k: 'u:CT-4', mine: '- CT-4: anode decal 94%, 0.41 mg/cm², re-pressed; cathode decal 95%, 0.30 mg/cm²', theirs: '- CT-4: anode decal 90%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²' }], true, f0.from['u:CT-4']]);
  const a1 = ORD.noteAnswer(ed, f0.from, L(c4), 'u:CT-4', true), a2 = ORD.noteAnswer(ed, f0.from, L(c4), 'u:CT-4', false);
  eq('answered: the inputs’ line used, or the edited one kept; asked no more either way',
    [a1.v === f1.v, ORD.noteFollow(a1.v, a1.from, L(c4)).both, a2.v === ed, ORD.noteFollow(a2.v, a2.from, L(c4)).both, a2.from['u:CT-4']], [true, [], true, [], f1.from['u:CT-4']]);
  const st = ORD.noteSettle(ed, f0.from, L(c4));
  eq('saved without an answer: the edited line kept, the inputs’ counted as written', [st.v === ed, st.from['u:CT-4'], ORD.noteFollow(st.v, st.from, L(c4)).both], [true, f1.from['u:CT-4'], []]);
  const noGlue = clone(SAW); noGlue.build.glue.on = false;
  eq('an input cleared: its line taken out', ORD.noteFollow(hand, f0.from, L(noGlue)).v.indexOf('Glue layer'), -1);
  const gEd = hand.replace('**Glue layer:** 5 wt%', '**Glue layer:** 5 wt%, thin');
  eq('…unless edited by hand: then asked, to take it out or keep it', [ORD.noteFollow(gEd, f0.from, L(noGlue)).both.map((c) => [c.k, c.theirs]),
    ORD.noteAnswer(gEd, f0.from, L(noGlue), 'glue', true).v.indexOf('Glue'), ORD.noteAnswer(gEd, f0.from, L(noGlue), 'glue', false).from.glue], [[['glue', null]], -1, undefined]);
  const noSolv = hand.split('\n').filter((t) => !/^\*\*Solvent/.test(t)).join('\n'), dm = clone(SAW); dm.build.solvent = 'DMAc';
  eq('a line taken out by hand stays out while its input says the same; changed, asked; put back in its place',
    [ORD.noteFollow(noSolv, f0.from, L(SAW)).v === noSolv, ORD.noteFollow(noSolv, f0.from, L(dm)).both.map((c) => [c.k, c.mine, c.theirs]), ORD.noteAnswer(noSolv, f0.from, L(dm), 'solvent', true).v.split('\n')[4]],
    [true, [['solvent', null, '**Solvent type:** DMAc']], '**Solvent type:** DMAc']);
  const seven = ORD.unitNames('CT-1 thru CT-7'), s7 = clone(SAW); s7.units['CT-7'] = { a: '91', c: '95' };
  eq('a new line in its place: CT-7 after CT-6, before what was typed', ORD.noteFollow(hand, f0.from, L(s7, seven)).v.split('\n').slice(17, 21),
    ['- CT-6: anode decal 92%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²', '- CT-7: anode decal 91%, 0.40 mg/cm²; cathode decal 95%, 0.30 mg/cm²', '', 'Packed with desiccant, two to a box.']);
  const onlyU = { tapes: SAW.tapes, units: SAW.units }, fu = ORD.noteFollow('', {}, L(onlyU)), withRow = Object.assign(clone(onlyU), { build: { solvent: 'NMP' } });
  eq('a row of the line’s in its place before the units, a blank line between', ORD.noteFollow(fu.v, fu.from, L(withRow)).v.split('\n').slice(0, 3), ['**Solvent type:** NMP', '', '**Anode catalyst tape:** IrOx A-1126, IrO₂, 0.44 mg/cm²']);
  const rowsOnly = { build: SAW.build }, fr = ORD.noteFollow('', {}, L(rowsOnly));
  eq('the units in their place after the line’s rows, a blank line between', ORD.noteFollow(fr.v, fr.from, L(SAW)).v, NOTE);
  eq('an older note: the inputs’ lines on top, a blank line, then what was typed', ORD.noteFollow('Cut from roll R9.', null, L(rowsOnly)).v.split('\n').slice(-3), ['**Decal conditions:** 500 psi(g), 3 min, 140 °C; anode decal 70.7 × 70.7 mm, cathode decal 70.7 × 70.7 mm', '', 'Cut from roll R9.']);
  eq('typed before the inputs wrote it: asked, not doubled', ORD.noteFollow('**Solvent type:** NMP, dried', null, L({ build: { solvent: 'NMP' } })).both.map((c) => [c.k, c.mine, c.theirs]),
    [['solvent', '**Solvent type:** NMP, dried', '**Solvent type:** NMP']]);
  eq('the units all gone: no blank lines left over', ORD.noteFollow(hand, f0.from, L(rowsOnly)).v.split('\n').slice(-3), ['**Decal conditions:** 500 psi(g), 3 min, 140 °C; anode decal 70.7 × 70.7 mm, cathode decal 70.7 × 70.7 mm', '', 'Packed with desiccant, two to a box.']);
  /* the checks (N-4) and what's kept */
  const bad = (f) => { const m = clone(SAW); f(m); return ORD.buildProblem('ccm', m, SIX); };
  eq('the checks: a number where one goes, a % from 0 to 100, whole layers, a decal’s size with both sides, tapes and loadings above 0',
    [bad(() => {}), bad((m) => { m.build.sppsu.wt = '120'; }), bad((m) => { m.build.glue.layers = '1.5'; }), bad((m) => { m.build.glue = { on: false, layers: 'x' }; }), bad((m) => { m.build.decal.aW = ''; }),
      bad((m) => { m.build.decal.temp = 'hot'; }), bad((m) => { m.build.decal.temp = '-5'; }), bad((m) => { m.build.blade = '0'; }), bad((m) => { m.tapes.a[0].load = '0'; }),
      bad((m) => { m.tapes.c.push({ id: 'z', load: 'n/a' }); }), bad((m) => { m.units['CT-2'].c = '196'; }), bad((m) => { m.units['CT-2'].c = 'most'; }), bad((m) => { m.units['CT-3'].aL = '-1'; }),
      bad((m) => { m.units.X = { a: '500' }; })],
    ['', 'sPPSU solution, wt% must be a number from 0 to 100.', 'Glue layers must be a whole number above 0.', '', 'Anode decal size needs its length and width.', 'Decal temperature, °C must be a number.', '',
      'Blade height, mil must be a number above 0.', 'The anode catalyst tape’s loading must be a number above 0.', 'The second cathode catalyst tape’s loading must be a number above 0.',
      'CT-2’s cathode decal is 196%. A decal % runs from 0 to 100.', 'CT-2’s cathode decal % must be a number.', 'CT-3’s anode catalyst loading must be a number above 0.', '']);
  eq('a membrane’s checks: its rows only', ORD.buildProblem('membrane', { build: { decal: { aL: '1' } }, units: { 'CT-1': { a: '500' } } }, SIX), '');
  const raw = clone(SAW);
  raw.build.base.ord = '  '; raw.build.solvent = ' NMP '; raw.build.glue.on = false; raw.tapes.a.push({ id: 'te' }, { id: 'tf', load: '0.5' }); raw.tapes.c[0] = { id: 'tc' };
  raw.units['CT-2'].ta = 'tf'; raw.units['CT-1'].ta = 'ta'; raw.units['CT-4'].ta = 'te'; raw.units.OLD = { a: '1' }; raw.units['CT-6'] = { note: ' ' };
  const kp = ORD.buildKeep('ccm', raw, SIX);
  eq('kept: as typed and trimmed, blanks left out, the glue layer only when ticked, tapes with something in them, units by the names it has, a pick only of another tape still there',
    [kp.build.base, kp.build.solvent, kp.build.glue, kp.tapes.a.map((t) => t.id), kp.tapes.c, Object.keys(kp.units), kp.units['CT-1'], kp.units['CT-2'], kp.units['CT-4']],
    [{ name: 'BF-12', lot: 'L2611-04' }, 'NMP', undefined, ['ta', 'tf'], undefined, ['CT-1', 'CT-2', 'CT-3', 'CT-4', 'CT-5'], { a: '93', c: '95' }, { a: '92', c: '96', ta: 'tf' }, { a: '94', c: '95' }]);
  eq('…a membrane’s: its rows, never tapes or units', Object.keys(ORD.buildKeep('membrane', SAW, SIX)), ['build']);
  eq('the notes’ name: Production notes where the inputs write it; a stack’s as before', ['membrane', 'ccm', 'uccm', 'mea', 'stack'].map((k) => ORD.madeWords(k).notes),
    ['Production notes', 'Production notes', 'Production notes', 'Production notes', 'Notes on the build']);
  eq('Import CSV still reads the notes by their names from before', ['Notes on sample details', 'Notes on the unitized CCMs', 'Notes on the MEAs', 'Production notes'].map((h) => Object.keys(ORD.importMatch([h]))),
    [['techNotes'], ['techNotes'], ['techNotes'], ['techNotes']]);
  eq('CCM’s columns from before kept for Ship Out Samples and Export CSV (N-3, N-7)', ORD.IMPORT_FIELDS.filter((f) => /^proc:(coating|transfer|anode|cathode)/.test(f.key)).map((f) => f.kinds.join()), ['ccm', 'ccm', 'ccm', 'ccm']);
  pressTests(ORD, SAW, SIX, L);
}

/* ---------------------------------------------------------- the decal's units and presses (December 2, after the build;
   canvas row 9): the pressure in psi(g) or ft-lb (D-1), the sizes in in, cm or mm (D-2), more presses that every unit
   goes through (D-3, D-5), and what was saved before units could be picked */
function pressTests(ORD, SAW, SIX, L) {
  const decal = (m) => L(m).filter((x) => /^decal/.test(x.k)).map((x) => x.k + ' ' + x.t);
  eq('the units, what a new box starts at (ft-lb, cm), and what a value saved before they were picked was in (psi(g), mm)',
    [ORD.PRES_UNITS, ORD.SIZE_UNITS, ORD.UNIT_NEW, ORD.UNIT_OLD], [['psi(g)', 'ft-lb'], ['in', 'cm', 'mm'], { pres: 'ft-lb', a: 'cm', c: 'cm' }, { pres: 'psi(g)', a: 'mm', c: 'mm' }]);
  eq('the decal row’s boxes: the pressure and each size with a unit picked beside it, time and temperature fixed',
    ORD.buildRows('ccm').find((r) => r.k === 'decal').f.map((f) => [f.k, f.what, f.units ? f.uk + ':' + f.units.join('/') : f.unit]),
    [['pres', 'Decal pressure', 'presU:psi(g)/ft-lb'], ['min', 'Decal time, min', 'min'], ['temp', 'Decal temperature, °C', '°C'], ['a', 'Anode decal', 'aU:in/cm/mm'], ['c', 'Cathode decal', 'cU:in/cm/mm']]);
  const one = clone(SAW);
  one.build.decal = { pres: '25', presU: 'ft-lb', min: '10', temp: '150', aL: '2.78', aW: '2.78', aU: 'in', cL: '7.07', cW: '7.07', cU: 'cm' };
  eq('each value in the unit picked, nothing converted', decal(one), ['decal **Decal conditions:** 25 ft-lb, 10 min, 150 °C; anode decal 2.78 × 2.78 in, cathode decal 7.07 × 7.07 cm']);
  const two = clone(one);
  two.build.decal2 = { pres: '500', presU: 'psi(g)', min: '3', temp: '140', aL: '7.07', aW: '7.07', aU: 'cm', cL: '7.07', cW: '7.07', cU: 'cm' };
  eq('a second press: a line each where Decal conditions was, Decal press 1 then 2, before the units (D-5)',
    [decal(two), L(two).map((x) => x.k).slice(6, 10), ORD.buildText(L(two)).split('\n').slice(7, 10)],
    [['decal **Decal press 1:** 25 ft-lb, 10 min, 150 °C; anode decal 2.78 × 2.78 in, cathode decal 7.07 × 7.07 cm',
      'decal2 **Decal press 2:** 500 psi(g), 3 min, 140 °C; anode decal 7.07 × 7.07 cm, cathode decal 7.07 × 7.07 cm'],
    ['glue', 'decal', 'decal2', 'tapeA'], ['**Decal press 1:** 25 ft-lb, 10 min, 150 °C; anode decal 2.78 × 2.78 in, cathode decal 7.07 × 7.07 cm',
      '**Decal press 2:** 500 psi(g), 3 min, 140 °C; anode decal 7.07 × 7.07 cm, cathode decal 7.07 × 7.07 cm', '']]);
  eq('the presses: the first decal, then decal2, decal3 … while there are more; a row each, its boxes named by press',
    [ORD.pressKeys({}), ORD.pressKeys(null), ORD.pressKeys({ decal2: {}, decal3: {}, decal5: {} }), ORD.pressKeys({ decal3: {} }), ORD.pressKeys({ decal2: 'x' }),
      ORD.buildRows('ccm', { decal2: {} }).slice(7).map((r) => [r.k, r.name, r.n, r.f.map((f) => f.what).join(' / ')])],
    [['decal'], ['decal'], ['decal', 'decal2', 'decal3'], ['decal'], ['decal'],
      [['decal', 'Decal press 1', 1, 'Decal press 1 pressure / Decal press 1 time, min / Decal press 1 temperature, °C / Decal press 1 anode decal / Decal press 1 cathode decal'],
        ['decal2', 'Decal press 2', 2, 'Decal press 2 pressure / Decal press 2 time, min / Decal press 2 temperature, °C / Decal press 2 anode decal / Decal press 2 cathode decal']]]);
  eq('…none for a membrane, whatever its build says', ORD.buildRows('membrane', { decal2: {} }).map((r) => r.k), ['base', 'sppsu', 'blade', 'xl', 'solvent', 'xlc', 'glue']);
  eq('a press left blank: no line, the others named by where they are', decal(Object.assign(clone(two), { build: Object.assign(clone(two.build), { decal: {} }) })),
    ['decal2 **Decal press 2:** 500 psi(g), 3 min, 140 °C; anode decal 7.07 × 7.07 cm, cathode decal 7.07 × 7.07 cm']);
  const old = { build: { decal: { psi: '500', min: '3', temp: '140', aL: '70.7', aW: '70.7', cL: '70.7', cW: '70.7' } } };
  eq('saved before units were picked: a pressure in psi reads as psi(g), sizes with no unit as mm',
    decal(old), ['decal **Decal conditions:** 500 psi(g), 3 min, 140 °C; anode decal 70.7 × 70.7 mm, cathode decal 70.7 × 70.7 mm']);
  eq('…a unit not one of the list: as saved before', decal({ build: { decal: { pres: '9', presU: 'bar', aL: '1', aW: '2', aU: 'ft' } } }), ['decal **Decal conditions:** 9 psi(g); anode decal 1 × 2 mm']);
  const op = ORD.buildOpen(old.build);
  eq('opened for the update: the psi a pressure in psi(g), each value with no unit given the one it had, the saved one untouched',
    [op.decal, old.build.decal.psi, 'pres' in old.build.decal], [{ min: '3', temp: '140', aL: '70.7', aW: '70.7', cL: '70.7', cW: '70.7', pres: '500', presU: 'psi(g)', aU: 'mm', cU: 'mm' }, '500', false]);
  eq('…a unit picked kept, a size or pressure not there given none, a second press too, nothing for no build',
    [ORD.buildOpen({ decal: { pres: '5', presU: 'ft-lb', cL: '3', cU: 'in' }, decal2: { aW: '4' }, glue: { on: true } }), ORD.buildOpen(null), ORD.buildOpen({ decal: { psi: '7', pres: '8' } })],
    [{ decal: { pres: '5', presU: 'ft-lb', cL: '3', cU: 'in' }, decal2: { aW: '4', aU: 'mm' }, glue: { on: true } }, {}, { decal: { pres: '8', presU: 'psi(g)' } }]);
  const kept = ORD.buildKeep('ccm', { build: ORD.buildOpen(old.build) }, SIX).build.decal;
  eq('kept as opened: the pressure in psi(g), the sizes in mm, the psi gone', kept, { pres: '500', min: '3', temp: '140', aL: '70.7', aW: '70.7', cL: '70.7', cW: '70.7', presU: 'psi(g)', aU: 'mm', cU: 'mm' });
  const nw = ORD.buildKeep('ccm', { build: { decal: { pres: ' 30 ', aL: '7', cU: 'in' }, decal2: {}, decal3: { min: '2', aU: 'in' }, decal4: { presU: 'psi(g)' } } }, SIX).build;
  eq('kept new: a value’s unit as picked, else ft-lb or cm; a unit with no value left out; the presses in order, a blank one left out, those after it moved up',
    nw, { decal: { pres: '30', aL: '7', presU: 'ft-lb', aU: 'cm' }, decal2: { min: '2' } });
  const bad = (b) => ORD.buildProblem('ccm', { build: b }, SIX);
  eq('the checks name the press: its numbers, its sizes with both sides; a pressure in either unit above 0',
    [bad({ decal: {}, decal2: { temp: 'hot' } }), bad({ decal: { pres: '0', presU: 'psi(g)' } }), bad({ decal: { aL: '5' } }), bad({ decal: { aL: 'x', aW: '2' }, decal2: {} }),
      bad({ decal: { pres: '25' }, decal2: { pres: '-1', presU: 'ft-lb' } }), bad({ decal: { cL: '2', cW: '0', cU: 'in' } }), bad({ decal: { pres: '25' }, decal2: { cW: '3' } })],
    ['Decal press 2 temperature, °C must be a number.', 'Decal pressure must be a number above 0.', 'Anode decal size needs its length and width.',
      'Decal press 1 anode decal size must be numbers above 0.', 'Decal press 2 pressure must be a number above 0.', 'Cathode decal size must be numbers above 0.',
      'Decal press 2 cathode decal size needs its length and width.']);
  const f0 = ORD.noteFollow('', {}, L(one)), f1 = ORD.noteFollow(f0.v + '\n\nKept flat.', f0.from, L(two));
  eq('a press added: the first’s line renamed, the second’s after it, what was typed kept', [f1.v.split('\n').slice(7, 9), f1.wrote, f1.v.split('\n').slice(-1)[0]],
    [['**Decal press 1:** 25 ft-lb, 10 min, 150 °C; anode decal 2.78 × 2.78 in, cathode decal 7.07 × 7.07 cm',
      '**Decal press 2:** 500 psi(g), 3 min, 140 °C; anode decal 7.07 × 7.07 cm, cathode decal 7.07 × 7.07 cm'], ['decal', 'decal2'], 'Kept flat.']);
  const f2 = ORD.noteFollow(f1.v, f1.from, L(one));
  eq('…and taken out again: its line out, the first Decal conditions again', [f2.v.split('\n').filter((t) => /Decal/.test(t)), f2.wrote], [[decal(one)[0].slice(6)], ['decal', 'decal2']]);
}

/* ---------------------------------------------------------- serial numbers (November 19): CT-1, CT-2 … for each
   customer, given to the units of an order added from now on; read and shown in runs (CT-1 thru CT-10); following the
   order's lines, quantity and customer; two editors naming at once; Import CSV; a correction's words; the grid */
function snTests(ORD) {
  const P3 = { products: [{ id: 'S', name: 'Stack', kind: 'stack' }, { id: 'M', name: 'Membrane', kind: 'membrane' }, { id: 'X', name: 'No type' }], models: [], objectives: [], divisions: [] };
  eq('names read one per unit: commas, semicolons, lines; a run through to its end, padded or not; the older “to -10” as written; a run backwards as written',
    [ORD.snItems('CT-1  thru CT-3, CT-5R; ct-6 to CT-7\n  X  ,, '), ORD.snItems('S-08 through S-11'), ORD.snItems('CT-9 thru 11'), ORD.snItems('TAM-MEM-1052-01 to -03'), ORD.snItems('CT-5 thru CT-3'),
      ORD.snItems('Sample 1 to 3'), ORD.snItems(''), ORD.snItems(null), ORD.snItems('CT-1 thru Q-3'), ORD.snItems('CT-2 thru CT-2')],
    [['CT-1', 'CT-2', 'CT-3', 'CT-5R', 'ct-6', 'ct-7', 'X'], ['S-08', 'S-09', 'S-10', 'S-11'], ['CT-9', 'CT-10', 'CT-11'], ['TAM-MEM-1052-01 to -03'], ['CT-5 thru CT-3'],
      ['Sample 1', 'Sample 2', 'Sample 3'], [], [], ['CT-1 thru Q-3'], ['CT-2 thru CT-2']]);
  eq('past 20,000 names: none read', [ORD.snItems('CT-1 thru CT-20000').length, ORD.snItems('CT-1 thru CT-20001'), ORD.snItems('A, CT-1 thru CT-19999').length, ORD.snItems('A, CT-1 thru CT-20000'),
    ORD.snItems(Array.from({ length: 20001 }, (x, i) => 'n' + i + 'x').join(',')), ORD.snItems(Array.from({ length: 20000 }, (x, i) => 'n' + i + 'x').join(',')).length], [20000, null, 20000, null, null, 20000]);
  eq('shown in runs: two or more in a row as “thru”, the rest as they are, in their order',
    [ORD.snText(['CT-1', 'CT-2', 'CT-3', 'CT-5', 'CT-7', 'CT-8']), ORD.snText(['S-09', 'S-10', 'S-11', 'S-012']), ORD.snText(['CT-3', 'CT-1', 'CT-2']), ORD.snText(['CT-1', 'X-2', 'X-3', 'free text', ' ', 'CT-4']),
      ORD.snText(['A9', 'A10', 'A011']), ORD.snText(['1', '02', '03']), ORD.snText([]), ORD.snText(['CT-1', 'CT-1'])],
    ['CT-1 thru CT-3, CT-5, CT-7 thru CT-8', 'S-09 thru S-11, S-012', 'CT-3, CT-1 thru CT-2', 'CT-1, X-2 thru X-3, free text, CT-4', 'A9 thru A10, A011', '1, 02 thru 03', '', 'CT-1, CT-1']);
  eq('as shown: typed lists in runs; words and the older form as written; past the limit, as typed', [ORD.snShow(' CT-1, CT-2,CT-3;CT-4R '), ORD.snShow('TAM-MEM-1052-01 to -10'), ORD.snShow(''), ORD.snShow(null),
    ORD.snShow('CT-1 thru CT-20001'), ORD.snShow('Run 4, cut 2')], ['CT-1 thru CT-3, CT-4R', 'TAM-MEM-1052-01 to -10', '', '', 'CT-1 thru CT-20001', 'Run 4, cut 2']);
  eq('how many names a line takes: its count; roll goods a roll; none by area, length or weight, or for part of one',
    [{ productId: 'S', qty: 2 }, { productId: 'M', qty: 10 }, { productId: 'M', qty: 40, unit: 'm²' }, { productId: 'M', qty: 40, unit: 'm²', spec: { form: 'roll', rolls: { V: 3 } } },
      { productId: 'M', qty: 2, spec: { form: 'roll' } }, { productId: 'X', qty: 1, custom: true }, { productId: 'X', qty: 2.5, unit: 'kits' }, { productId: 'X', qty: 3, unit: 'kits' }, { productId: 'X', qty: 12, unit: 'kg' },
      { productId: 'X', qty: 0 }, null, { productId: 'X', qty: 20001 }, { productId: 'X', qty: 20000 }, { productId: 'M', qty: 4, spec: { form: 'roll', rolls: { V: 1.5 } } }, { productId: 'S', qty: 2, spec: { form: 'roll', rolls: { V: 5 } } }]
      .map((l) => ORD.snUnits(P3, l)), [2, 10, 0, 3, 2, 1, 0, 3, 0, 0, 0, 0, 20000, 4, 2]);

  /* an order added names its units, from its customer's count */
  const doc = ORD.blank();
  const add = (id, cust, lines, extra) => { const o = order(Object.assign({ id: id, no: 1100 + Object.keys(doc.orders).length, customer: cust, lines: lines }, extra || {})); doc.orders[id] = o; return o; };
  const a = add('a', 'Basin Hydrogen', [{ id: 'l1', productId: 'M', qty: 10 }, { id: 'l2', productId: 'M', qty: 40, unit: 'm²' }, { id: 'l3', productId: 'S', qty: 2 }]);
  const names = (o) => o.lines.map((l) => (l.made ? l.made.names : null));
  eq('the first order: each line with units, from CT-1; one by area none; the order follows them; its customer’s count kept',
    [ORD.snGive(doc, P3, a), names(a), a.serials, doc.numbering.customers['basin hydrogen']], ['CT-1 thru CT-12', ['CT-1 thru CT-10', null, 'CT-11 thru CT-12'], true, { name: 'Basin Hydrogen', sn: 12 }]);
  const b = add('b', 'basin hydrogen ', [{ id: 'l1', productId: 'S', qty: 1 }]);
  const c = add('c', 'Kestrel Fuel', [{ id: 'l1', productId: 'S', qty: 3, made: { names: 'K-1 thru K-3', at: 1, by: 'x' } }, { id: 'l2', productId: 'S', qty: 1 }]);
  eq('the next order of that customer goes on; one unit, one name; another customer starts at CT-1; a line named already keeps its names',
    [ORD.snGive(doc, P3, b), names(b), ORD.snGive(doc, P3, c), names(c), doc.numbering.customers['kestrel fuel'].sn], ['CT-13', ['CT-13'], 'CT-1', ['K-1 thru K-3', 'CT-1'], 1]);
  const d0 = add('d', 'Kestrel Fuel', [{ id: 'l1', productId: 'M', qty: 40, unit: 'm²' }]);
  eq('nothing to name: none given, the count kept as it was, the order follows from now on', [ORD.snGive(doc, P3, d0), names(d0), d0.serials, doc.numbering.customers['kestrel fuel'].sn], ['', [null], true, 1]);
  doc.orders.old = order({ id: 'old', no: 1000, customer: 'Kestrel Fuel', lines: [{ id: 'l1', productId: 'S', qty: 2, made: { names: 'CT-7, ct-40' } }] });
  doc.numbering.customers['kestrel fuel'].code = 'KES';
  const e = add('e', 'Kestrel Fuel', [{ id: 'l1', productId: 'S', qty: 2 }]);
  eq('past any CT name the customer’s orders hold, any case; its code kept', [ORD.snGive(doc, P3, e), names(e), doc.numbering.customers['kestrel fuel']], ['CT-41 thru CT-42', ['CT-41 thru CT-42'], { name: 'Kestrel Fuel', sn: 42, code: 'KES' }]);
  eq('the highest each customer gave, but one order’s', [ORD.snHigh(doc), ORD.snHigh(doc, 'old'), ORD.snHigh(doc, 'e')], [{ 'basin hydrogen': 13, 'kestrel fuel': 42 }, { 'basin hydrogen': 13, 'kestrel fuel': 42 }, { 'basin hydrogen': 13, 'kestrel fuel': 42 }]);
  delete doc.numbering.customers['kestrel fuel'].sn;
  eq('and with no count kept, the names its orders hold, but the order skipped', [ORD.snHigh(doc), ORD.snHigh(doc, 'e'), ORD.snHigh(doc, 'old')], [{ 'basin hydrogen': 13, 'kestrel fuel': 42 }, { 'basin hydrogen': 13, 'kestrel fuel': 40 }, { 'basin hydrogen': 13, 'kestrel fuel': 42 }]);
  doc.numbering.customers['kestrel fuel'].sn = 42;
  eq('a count kept above every name: the count', ORD.snHigh({ orders: { q: order({ id: 'q', customer: 'Q', lines: [{ id: 'l', made: { names: 'CT-1 thru CT-3' } }] }) }, numbering: { customers: { q: { name: 'Q', sn: 10 } } } }), { q: 10 });
  eq('no customer: none', [ORD.snGive(doc, P3, order({ id: 'z', customer: ' ', lines: [{ id: 'l1', productId: 'S', qty: 2 }] }))], ['']);

  /* following the order */
  const follow = (o, fn) => { const was = clone(o); fn(o); return ORD.snFollow(doc, P3, was, o); };
  eq('more units: the customer’s next; fewer: the last ones dropped, never given again', [follow(a, (o) => { o.lines[0].qty = 12; }), names(a), doc.numbering.customers['basin hydrogen'].sn,
    follow(a, (o) => { o.lines[2].qty = 1; }), names(a), doc.numbering.customers['basin hydrogen'].sn],
    [[{ lineId: 'l1', from: 'CT-1 thru CT-10', to: 'CT-1 thru CT-10, CT-14 thru CT-15' }], ['CT-1 thru CT-10, CT-14 thru CT-15', null, 'CT-11 thru CT-12'], 15,
      [{ lineId: 'l3', from: 'CT-11 thru CT-12', to: 'CT-11' }], ['CT-1 thru CT-10, CT-14 thru CT-15', null, 'CT-11'], 15]);
  a.lines[0].made = { names: 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-15', count: 12, at: 2, by: 'toru@x.com' };
  eq('renamed by hand, a name per unit: followed, what technical recorded kept', [follow(a, (o) => { o.lines[0].qty = 13; }), a.lines[0].made],
    [[{ lineId: 'l1', from: 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-15', to: 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-16' }],
      { names: 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-16', count: 12, at: 2, by: 'toru@x.com' }]);
  a.lines[2].made = { names: 'Spare set', at: 2 };
  a.lines[2].qty = 2;
  eq('names not one per unit, or cleared: left as they are', [follow(a, (o) => { o.lines[2].qty = 4; }), names(a)[2], (delete a.lines[2].made, follow(a, (o) => { o.lines[2].qty = 5; })), names(a)[2]], [[], 'Spare set', [], null]);
  eq('a new line named, one removed takes its names with it; an area line now counted is named', [follow(a, (o) => { o.lines.splice(2, 1); o.lines.push({ id: 'l4', productId: 'S', qty: 2 }); o.lines[1].unit = ''; o.lines[1].qty = 1; }), names(a)],
    [[{ lineId: 'l2', from: '', to: 'CT-17' }, { lineId: 'l4', from: '', to: 'CT-18 thru CT-19' }],
      ['CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-16', 'CT-17', 'CT-18 thru CT-19']]);
  eq('sold by area now: its names dropped, its record kept when it has more', [follow(a, (o) => { o.lines[0].unit = 'm²'; }), a.lines[0].made, follow(a, (o) => { o.lines[1].unit = 'm²'; }), a.lines[1].made],
    [[{ lineId: 'l1', from: 'CT-1 thru CT-4, CT-5R, CT-6 thru CT-10, CT-14 thru CT-16', to: '' }], { count: 12, at: 2, by: 'toru@x.com' }, [{ lineId: 'l2', from: 'CT-17', to: '' }], undefined]);
  const nb0 = clone(doc.numbering.customers);
  eq('nothing changed: nothing', [follow(a, (o) => { o.notes = 'x'; }), doc.numbering.customers], [[], nb0]);
  const k2 = add('k2', 'Kestrel Fuel', [{ id: 'l1', productId: 'S', qty: 3, made: { names: 'CT-43, CT-44R, CT-45' } }, { id: 'l2', productId: 'M', qty: 2 }], { serials: true });
  k2.lines[1].made = { names: 'CT-46 thru CT-47' };
  doc.numbering.customers['kestrel fuel'].sn = 47;
  eq('another customer: its CT names that customer’s next, renamed ones kept, in order; its count raised, the old one’s kept',
    [follow(k2, (o) => { o.customer = 'Basin Hydrogen'; }), names(k2), doc.numbering.customers['basin hydrogen'].sn, doc.numbering.customers['kestrel fuel'].sn],
    [[{ lineId: 'l1', from: 'CT-43, CT-44R, CT-45', to: 'CT-20, CT-44R, CT-21' }, { lineId: 'l2', from: 'CT-46 thru CT-47', to: 'CT-22 thru CT-23' }], ['CT-20, CT-44R, CT-21', 'CT-22 thru CT-23'], 23, 47]);
  const k3 = add('k3', 'Kestrel Fuel', [{ id: 'l1', productId: 'S', qty: 2 }]);
  ORD.snGive(doc, P3, k3);
  eq('a new customer starts at CT-1: names read the same, its count set', [follow(k3, (o) => { o.customer = 'Ridgeline Power'; o.lines[0].qty = 3; }), names(k3), doc.numbering.customers['ridgeline power']],
    [[{ lineId: 'l1', from: 'CT-48 thru CT-49', to: 'CT-1 thru CT-3' }], ['CT-1 thru CT-3'], { name: 'Ridgeline Power', sn: 3 }]);
  const k4 = add('k4', 'Fresh Cells', [{ id: 'l1', productId: 'S', qty: 2 }]);
  ORD.snGive(doc, P3, k4);
  eq('the same names after the move: no change said, the count still set', [follow(k4, (o) => { o.customer = 'Zephyr H2'; }), names(k4), doc.numbering.customers['zephyr h2']], [[], ['CT-1 thru CT-2'], { name: 'Zephyr H2', sn: 2 }]);
  const k5 = clone(k4), was5 = clone(k4), nb5 = clone(doc.numbering.customers);
  k5.customer = 'Basin Hydrogen';
  eq('a preview: what would change, the count left as it is', [ORD.snFollow(doc, P3, was5, k5, true), doc.numbering.customers], [[{ lineId: 'l1', from: 'CT-1 thru CT-2', to: 'CT-24 thru CT-25' }], nb5]);
  eq('an order saved before: never followed; no order before: nothing', [follow(doc.orders.old, (o) => { o.lines[0].qty = 5; }), names(doc.orders.old), ORD.snFollow(doc, P3, null, a)], [[], ['CT-7, ct-40'], []]);
  eq('in words: “line 2 …” when there are several', [ORD.snWords([{ lineId: 'l2', from: 'CT-1', to: 'CT-1 thru CT-2' }], a), ORD.snWords([{ lineId: 'l1', from: '', to: 'CT-1' }], b), ORD.snWords([], b)],
    [['line 2 serial numbers CT-1 to CT-1 thru CT-2'], ['serial numbers none to CT-1'], []]);
  eq('a correction says them', ORD.fixWords({ lines: [{ id: 'l1', productId: 'S', qty: 2, made: { names: 'CT-1, CT-2' } }] }, { lines: [{ id: 'l1', productId: 'S', qty: 3, made: { names: 'CT-1 thru CT-3' } }] }, P3, {}).map((w) => w.t),
    ['quantity 2 to 3', 'serial numbers CT-1 thru CT-2 to CT-1 thru CT-3']);
  eq('the older proposal from the PO number: none on an order that names its units', [ORD.madeNames(P3, { serials: true, ref: 'BAS-MEM-1001', lines: [{ id: 'l1', productId: 'M', qty: 2 }, null] }),
    ORD.madeNames(P3, { ref: 'BAS-MEM-1001', lines: [{ id: 'l1', productId: 'M', qty: 2 }] })], [{ l1: '' }, { l1: 'BAS-MEM-1001-01 to -02' }]);
  snMergeTests(ORD, P3);
  snImportTests(ORD);
  snOlderTests(ORD, P3);
  eq('the grid: the column as shown, sorted and grouped that way', [ORD.gridCol('Serial numbers or names').kind, ORD.sortBy(['CT-11, CT-12', 'CT-5 thru CT-9', 'CT-10', 'CT-5, CT-6'], (x) => x, 'names', 'asc'),
    ORD.groupBy(['CT-1, CT-2', 'CT-1 thru CT-2', 'ct-1 thru ct-2'], (x) => x, 'names', 'asc').map((g) => g.label + ' ' + g.items.length)],
    ['names', ['CT-5, CT-6', 'CT-5 thru CT-9', 'CT-10', 'CT-11, CT-12'], ['CT-1 thru CT-2 3']]);
}
/* orders not named when added that haven't shipped (December 1): their customer's next CT names, each customer's
   oldest order first; once, from Settings; until then the technical update offers them */
function snOlderTests(ORD, P3) {
  const doc = ORD.blank(), D1 = D('2026-10-01');
  doc.numbering = { customers: { 'basin hydrogen': { name: 'Basin Hydrogen', code: 'BAS', sn: 5 } }, types: {} };
  const add = (id, no, cust, on, lines, extra) => { doc.orders[id] = order(Object.assign({ id: id, no: no, customer: cust, receivedOn: on, lines: lines }, extra || {})); return doc.orders[id]; };
  const names = (o) => o.lines.map((l) => (l.made ? l.made.names : null));
  const o1 = add('o1', 1001, 'Basin Hydrogen', D1, [{ id: 'l1', productId: 'S', qty: 2 }, { id: 'l2', productId: 'M', qty: 40, unit: 'm²' }, { id: 'l3', productId: 'M', qty: 3, made: { names: 'BAS-MEM-1001-01 to -03', at: 1 } }]);
  const o3 = add('o3', 1000, 'Basin Hydrogen', D1, [{ id: 'l1', productId: 'S', qty: 1 }]);
  const o2 = add('o2', 999, 'Basin Hydrogen', D1 + 4, [{ id: 'l1', productId: 'X', qty: 1 }, { id: 'l2', productId: 'S', qty: 2 }]);
  const o4 = add('o4', 1003, 'basin  hydrogen ', null, [{ id: 'l1', productId: 'S', qty: 1 }]);
  const k1 = add('k1', 1005, 'Kestrel Fuel', D1 + 1, [{ id: 'l1', productId: 'S', qty: 2 }]);
  const shipped = add('sh', 998, 'Basin Hydrogen', D1 - 30, [{ id: 'l1', productId: 'S', qty: 2 }], { shipments: [{ id: 's1', on: D1, lines: { l1: 2 } }] });
  const gone = add('cx', 997, 'Basin Hydrogen', D1 - 20, [{ id: 'l1', productId: 'S', qty: 2 }], { cancelled: { at: 1, by: 'x', why: 'x' } });
  const named = add('sr', 1004, 'Basin Hydrogen', D1 - 10, [{ id: 'l1', productId: 'S', qty: 5, made: { names: 'CT-1 thru CT-5' } }, { id: 'l2', productId: 'S', qty: 1 }], { serials: true });
  add('ks', 990, 'Kestrel Fuel', D1 - 40, [{ id: 'l1', productId: 'S', qty: 1, made: { names: 'CT-3' } }], { shipments: [{ id: 's1', on: D1, lines: { l1: 1 } }] });
  const none = add('nc', 1006, ' ', D1 - 50, [{ id: 'l1', productId: 'S', qty: 1 }]);
  const area = add('ar', 1007, 'Kestrel Fuel', D1 - 50, [{ id: 'l1', productId: 'M', qty: 10, unit: 'm²' }]);
  eq('open: not named when added, not shipped, not cancelled', [o1, shipped, gone, named, null].map((o) => ORD.snOpen(o)), [true, false, false, false, false]);
  eq('its lines to name: units, no names yet', [ORD.snBare(P3, o1).map((l) => l.id), ORD.snBare(P3, o2).map((l) => l.id), ORD.snBare(P3, area), ORD.snBare(P3, null)], [['l1'], ['l1', 'l2'], [], []]);
  eq('offered now: its customer’s next, one name a unit; none for an order shipped, cancelled, named when added or with no customer',
    [ORD.snNext(doc, P3, o1), ORD.snNext(doc, P3, o2), ORD.snNext(doc, P3, k1), ORD.snNext(doc, P3, shipped), ORD.snNext(doc, P3, gone), ORD.snNext(doc, P3, named), ORD.snNext(doc, P3, none), ORD.snNext(doc, P3, area)],
    [{ l1: 'CT-6 thru CT-7' }, { l1: 'CT-6', l2: 'CT-7 thru CT-8' }, { l1: 'CT-4 thru CT-5' }, {}, {}, {}, {}, {}]);
  const plan = ORD.snOlderPlan(doc, P3);
  eq('the plan: oldest order first, a tie by number, no date last; each customer from its next; the names technical gave kept',
    [plan.rows.map((r) => [r.id, r.customer, r.on, r.ref, r.lines]), plan.orders, plan.units, plan.high],
    [[['o3', 'Basin Hydrogen', D1, 'PO-1000', [{ lineId: 'l1', n: 1, text: 'CT-6' }]],
      ['o1', 'Basin Hydrogen', D1, 'PO-1001', [{ lineId: 'l1', n: 2, text: 'CT-7 thru CT-8' }]],
      ['k1', 'Kestrel Fuel', D1 + 1, 'PO-1005', [{ lineId: 'l1', n: 2, text: 'CT-4 thru CT-5' }]],
      ['o2', 'Basin Hydrogen', D1 + 4, 'PO-999', [{ lineId: 'l1', n: 1, text: 'CT-9' }, { lineId: 'l2', n: 2, text: 'CT-10 thru CT-11' }]],
      ['o4', 'basin  hydrogen', null, 'PO-1003', [{ lineId: 'l1', n: 1, text: 'CT-12' }]]], 5, 9, { 'basin hydrogen': 12, 'kestrel fuel': 5 }]);
  eq('in words: “line 2 …” when there are several', plan.rows.map((r) => ORD.snOlderWords(r)), ['CT-6', 'line 1 CT-7 thru CT-8', 'CT-4 thru CT-5', 'line 1 CT-9; line 2 CT-10 thru CT-11', 'CT-12']);
  eq('a plan changes nothing', [names(o1), o1.serials, doc.numbering.customers['basin hydrogen'].sn, ORD.snOlderDone(doc)], [[null, null, 'BAS-MEM-1001-01 to -03'], undefined, 5, null]);
  const was = clone({ sh: shipped, cx: gone, sr: named, nc: none, ar: area });
  eq('named: the lines, the orders follow them, each a line in its history, each customer’s count its highest, when and who',
    [ORD.snOlder(doc, P3, { now: 7, who: 'corey@x.com' }), names(o3), names(o1), names(k1), names(o2), names(o4), [o1, o2, o3, o4, k1].map((o) => o.serials),
      o2.history.map((h) => [h.at, h.by, h.what]), o1.lines[2].made, doc.numbering.customers, doc.numbering.snOlder],
    [{ orders: 5, units: 9 }, ['CT-6'], ['CT-7 thru CT-8', null, 'BAS-MEM-1001-01 to -03'], ['CT-4 thru CT-5'], ['CT-9', 'CT-10 thru CT-11'], ['CT-12'], [true, true, true, true, true],
      [[7, 'corey@x.com', 'Serial numbers given from Settings: line 1 CT-9; line 2 CT-10 thru CT-11']], { names: 'BAS-MEM-1001-01 to -03', at: 1 },
      { 'basin hydrogen': { name: 'Basin Hydrogen', code: 'BAS', sn: 12 }, 'kestrel fuel': { name: 'Kestrel Fuel', sn: 5 } }, { at: 7, by: 'corey@x.com', orders: 5, units: 9 }]);
  eq('when, who, how many, as read back; none on a document without it', [ORD.snOlderDone(doc), ORD.snOlderDone({ numbering: { snOlder: 'x' } }), ORD.snOlderDone(null)], [{ at: 7, by: 'corey@x.com', orders: 5, units: 9 }, null, null]);
  eq('the orders shipped, cancelled, named when added, with no customer or nothing to name: as they were', clone({ sh: shipped, cx: gone, sr: named, nc: none, ar: area }), was);
  eq('again: nothing to name, the record kept', [ORD.snOlder(doc, P3, { now: 9, who: 'x' }), ORD.snOlderPlan(doc, P3).orders, doc.numbering.snOlder], [{ orders: 0, units: 0 }, 0, { at: 7, by: 'corey@x.com', orders: 5, units: 9 }]);
  eq('no orders: nothing', [ORD.snOlderPlan(null, P3), ORD.snOlderWords(null)], [{ rows: [], orders: 0, units: 0, high: {} }, '']);
  const t = add('t', 1010, 'Basin Hydrogen', D1, [{ id: 'l1', productId: 'S', qty: 2 }, { id: 'l2', productId: 'S', qty: 1 }, { id: 'l3', productId: 'S', qty: 1 }]);
  eq('the technical update gives only the lines it left as they were', [ORD.snGive(doc, P3, t, null, ['l2', 'l3']), names(t), t.serials, doc.numbering.customers['basin hydrogen'].sn], ['CT-13 thru CT-14', [null, 'CT-13', 'CT-14'], true, 14]);
}
/* two editors naming units at once */
function snMergeTests(ORD, P3) {
  const base = ORD.blank();
  base.orders.a = order({ id: 'a', no: 1001, customer: 'Basin Hydrogen', serials: true, lines: [{ id: 'l1', productId: 'S', qty: 2, made: { names: 'CT-1 thru CT-2' } }] });
  base.numbering = { customers: { 'basin hydrogen': { name: 'Basin Hydrogen', code: 'BAS', sn: 2 } }, types: {} };
  const mine = clone(base), theirs = clone(base);
  const put = (d, id, no, cust, qty) => { d.orders[id] = order({ id: id, no: no, customer: cust, lines: [{ id: 'l1', productId: 'S', qty: qty }] }); return ORD.snGive(d, P3, d.orders[id]); };
  put(theirs, 't', 1002, 'Basin Hydrogen', 3);
  put(mine, 'm', 1003, 'Basin Hydrogen', 2);
  mine.orders.a.lines[0].qty = 3;
  ORD.snFollow(mine, P3, base.orders.a, mine.orders.a);
  put(mine, 'k', 1004, 'Kestrel Fuel', 1);
  const r = ORD.merge(base, mine, theirs, MERGE.three), v = r.value;
  eq('given on both sides at once: this page’s move to the customer’s next, in its history; theirs kept; another customer’s untouched; the count the highest',
    [r.ok, v.orders.t.lines[0].made.names, v.orders.m.lines[0].made.names, v.orders.a.lines[0].made.names, v.orders.k.lines[0].made.names, v.numbering.customers['basin hydrogen'], v.numbering.customers['kestrel fuel'].sn,
      r.serials, v.orders.m.history.map((h) => h.what), v.orders.a.history.map((h) => h.what)],
    [true, 'CT-3 thru CT-5', 'CT-6 thru CT-7', 'CT-1 thru CT-2, CT-8', 'CT-1', { name: 'Basin Hydrogen', code: 'BAS', sn: 8 }, 1,
      [{ id: 'm', label: 'PO-1003', from: 'CT-3 thru CT-4', to: 'CT-6 thru CT-7' }, { id: 'a', label: 'PO-1001', from: 'CT-5', to: 'CT-8' }],
      ['Serial numbers CT-3 thru CT-4 were given to another order at the same time: now CT-6 thru CT-7'], ['Serial number CT-5 was given to another order at the same time: now CT-8']]);
  const m2 = clone(base), t2 = clone(base);
  m2.orders.a.lines[0].qty = 3; ORD.snFollow(m2, P3, base.orders.a, m2.orders.a);
  t2.orders.a.lines[0].qty = 3; ORD.snFollow(t2, P3, base.orders.a, t2.orders.a);
  const r2 = ORD.merge(base, m2, t2, MERGE.three);
  eq('the same line given the same names on both sides: nothing moves', [r2.serials, r2.value.orders.a.lines[0].made.names, r2.value.numbering.customers['basin hydrogen'].sn], [[], 'CT-1 thru CT-3', 3]);
  const m3 = clone(base), t3 = clone(base);
  t3.numbering.customers['basin hydrogen'].sn = 9;
  m3.numbering.customers['basin hydrogen'].sn = 4;
  const r3 = ORD.merge(base, m3, t3, MERGE.three);
  eq('the count: the highest either side kept, though this page’s wins the field', [r3.serials, r3.value.numbering.customers['basin hydrogen'].sn], [[], 9]);
  const r4 = ORD.merge(base, clone(base), clone(base), MERGE.three);
  eq('nothing given: nothing', [r4.serials, r4.value.numbering.customers['basin hydrogen'].sn], [[], 2]);
  const m5 = clone(base), t5 = clone(base);
  delete m5.numbering.customers['basin hydrogen'].sn; delete t5.numbering.customers['basin hydrogen'].sn; delete base.numbering.customers['basin hydrogen'].sn;
  put(m5, 'm', 1003, 'Zephyr H2', 1); put(t5, 't', 1002, 'Zephyr H2', 1);
  const r5 = ORD.merge(base, m5, t5, MERGE.three);
  const m6 = clone(base), t6 = clone(base);
  t6.orders.t = order({ id: 't', no: 1002, customer: 'Basin Hydrogen', lines: [{ id: 'l1', productId: 'S', qty: 3, made: { names: 'CT-3 thru CT-5' } }] });
  m6.orders.m = order({ id: 'm', no: 1003, customer: 'Basin Hydrogen', lines: [{ id: 'l1', productId: 'S', qty: 1, made: { names: 'CT-3' } }] });
  const r6 = ORD.merge(base, m6, t6, MERGE.three);
  eq('named by hand on both sides, no count kept: past every name the merge holds', [r6.serials.map((x) => [x.id, x.from, x.to]), r6.value.orders.m.lines[0].made.names], [[['m', 'CT-3', 'CT-6']], 'CT-6']);
  eq('a customer new on both sides: one moves on, its count kept under its name', [r5.serials.map((x) => [x.id, x.from, x.to]), r5.value.numbering.customers['zephyr h2'], r5.value.numbering.customers['basin hydrogen']],
    [[['m', 'CT-1', 'CT-2']], { name: 'Zephyr H2', sn: 2 }, { name: 'Basin Hydrogen', code: 'BAS' }]);
}
/* Import CSV: an order not shipped yet names its units, oldest first, past the file's own CT names */
function snImportTests(ORD) {
  const P4 = clone(P);
  P4.products[0].kind = 'stack'; P4.products[1].kind = 'membrane';
  const doc = ORD.blank();
  doc.seq = 1043;
  doc.orders.x = order({ id: 'x', no: 1043, customer: 'Basin Hydrogen', serials: true, lines: [{ id: 'l1', productId: 'PRD-1', qty: 2, made: { names: 'CT-1 thru CT-2' } }] });
  doc.numbering = { customers: { 'basin hydrogen': { name: 'Basin Hydrogen', code: 'BAS', sn: 2 } }, types: {} };
  const ctx = (extra) => Object.assign({ doc: doc, P: P4, today: D('2026-11-16'), now: 5, who: 'corey@x.com', file: 'new.csv', close: true, takeOk: () => true, deliverOk: () => true }, extra || {});
  const TXT = ['PO number,Customer,Order date,Line,Product,Quantity,Unit,Shipped,Shipped on,Serial numbers or names',
    'N-2,Basin Hydrogen,2026-11-10,1,CM-50 membrane,4,,,,',
    'N-2,Basin Hydrogen,2026-11-10,2,MDL-1,1,,,,CT-9',
    'N-1,Basin Hydrogen,2026-11-01,1,CM-50 membrane,3,,,,',
    'N-1,Basin Hydrogen,2026-11-01,2,CM-50 membrane,40,m²,,,',
    'S-1,Basin Hydrogen,2026-10-01,1,CM-50 membrane,5,,5,2026-10-09,',
    'K-1,Kestrel Fuel,2026-11-12,1,MDL-1,2,,,,'].join('\n');
  const rows = ORD.csvParse(TXT).rows, map = ORD.importMatch(rows[0]);
  const plan = ORD.importPlan(rows, map, ctx());
  eq('the plan: orders not shipped yet name their units, those the file names none', plan.add.map((x) => [x.po, x.snOn, x.sn]), [['N-2', true, 4], ['N-1', true, 3], ['S-1', false, 0], ['K-1', true, 2]]);
  eq('none when asked not to', ORD.importPlan(rows, map, ctx({ serials: false })).add.map((x) => [x.snOn, x.sn]), [[false, 0], [false, 0], [false, 0], [false, 0]]);
  const added = ORD.importApply(doc, P4, plan, ctx());
  const by = (po) => added.find((o) => o.importedAs === po);
  eq('added: each customer’s oldest first, past the file’s CT-9; a shipped one keeps none and doesn’t follow; the counts kept',
    [by('N-1').lines.map((l) => l.made ? l.made.names : null), by('N-2').lines.map((l) => l.made ? l.made.names : null), by('S-1').lines[0].made, [by('N-1').serials, by('N-2').serials, by('S-1').serials, by('K-1').serials],
      by('K-1').lines[0].made.names, doc.numbering.customers['basin hydrogen'].sn, doc.numbering.customers['kestrel fuel'].sn],
    [['CT-10 thru CT-12', null], ['CT-13 thru CT-16', 'CT-9'], undefined, [true, true, undefined, true], 'CT-1 thru CT-2', 16, 2]);
  const doc2 = ORD.blank();
  doc2.seq = 1043;
  const plan2 = ORD.importPlan(rows, map, Object.assign(ctx({ serials: false }), { doc: doc2 }));
  const added2 = ORD.importApply(doc2, P4, plan2, Object.assign(ctx({ serials: false }), { doc: doc2 }));
  eq('asked not to: none named, none follow, no count kept', [added2.map((o) => o.serials), added2.map((o) => o.lines.map((l) => (l.made ? l.made.names : null))), Object.keys(doc2.numbering.customers).map((k) => 'sn' in doc2.numbering.customers[k])],
    [[undefined, undefined, undefined, undefined], [[null, 'CT-9'], [null, null], [null], [null]], [false, false]]);
}

/* ---------------------------------------------------------- correcting a completed order (November 19): what was
   recorded, corrected and checked; each change in words, before → after; the PO number following a corrected customer
   or type; the log, and two editors' logs merged */
function fixTests(ORD) {
  const T = D('2026-11-19');
  const P2 = clone(P);
  P2.products[0].kind = 'stack'; P2.products[1].kind = 'membrane';
  P2.products.push({ id: 'PRD-3', name: 'Spare kit' });
  const st = clone(ORD.defaultProcesses()['built-to-order'].steps);
  Object.assign(st[2], { doneOn: D('2026-09-25'), doneBy: 'priya@x.com', doneAt: 1 });
  const done = (extra) => order(Object.assign({ id: 'o-f', no: 1050, ref: 'RID-STK-1050', receivedOn: D('2026-09-01'), steps: clone(st),
    lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unit: 'stacks', unitPrice: 93000 }],
    agreement: { answer: 'agree', on: D('2026-09-03'), by: 'priya@x.com', shipOn: D('2026-10-01') }, made: { finishedOn: D('2026-09-25'), at: 1, by: 'priya@x.com' },
    shipments: [{ id: 'sh1', on: D('2026-09-28'), lines: [{ lineId: 'l1', qty: 1 }], carrier: 'Freight', tracking: 'T1', files: [], by: 'priya@x.com', at: 1 },
      { id: 'sh2', on: D('2026-10-02'), lines: [{ lineId: 'l1', qty: 1 }], carrier: 'Freight', tracking: 'T2', exporterRef: 'EXP-1', files: [], by: 'priya@x.com', at: 2 }],
    acceptance: { on: D('2026-10-06'), name: 'Ana', condition: 'good', verdict: 'accepts', file: null, by: 'sam@x.com', at: 3 },
    invoice: { number: 'INV-77', amount: 186000, on: D('2026-10-07'), dueOn: D('2026-11-06'), by: 'sam@x.com', at: 4 },
    payments: [{ id: 'p1', on: D('2026-10-20'), amount: 100000, ref: 'W-1', by: 'sam@x.com', at: 5 }, { id: 'p2', on: D('2026-11-02'), amount: 86000, ref: 'W-2', by: 'sam@x.com', at: 6 }] }, extra || {}));
  const o = done();
  eq('a completed order: nothing open', [ORD.isClosed(o), ORD.stillOpen(o, P2)], [true, '']);
  const r0 = ORD.fixRecords(o, P2);
  eq('what it recorded: each step’s date and where it comes from; the shipments, delivery, invoice and payments',
    [r0.fin, r0.steps.map((s) => [s.name, s.from, s.own, s.on]), r0.ships, r0.acc, r0.invs, r0.pays],
    [D('2026-09-25'), [['PO received', 'order', false, D('2026-09-01')], ['Technical agreement', 'agreement', true, D('2026-09-03')], ['Built and tested', 'own', true, D('2026-09-25')],
      ['Shipped', 'ships', false, D('2026-10-02')], ['Delivered', 'delivery', false, D('2026-10-06')], ['Invoiced', 'invoice', false, D('2026-10-07')], ['Paid', 'payments', false, D('2026-11-02')]],
    [{ id: 'sh1', on: D('2026-09-28'), qty: { l1: 1 }, carrier: 'Freight', tracking: 'T1', exporterRef: '' }, { id: 'sh2', on: D('2026-10-02'), qty: { l1: 1 }, carrier: 'Freight', tracking: 'T2', exporterRef: 'EXP-1' }],
    { on: D('2026-10-06') }, [{ key: 'inv', name: 'Invoice', number: 'INV-77', amount: 186000, on: D('2026-10-07'), dueOn: D('2026-11-06') }],
    [{ id: 'p1', on: D('2026-10-20'), amount: 100000, ref: 'W-1' }, { id: 'p2', on: D('2026-11-02'), amount: 86000, ref: 'W-2' }]]);
  eq('skipped steps date themselves; one skipped for catalog items, and an approval’s, from where they come',
    [ORD.fixRecords(done({ steps: clone(st).map((s, i) => (i === 2 ? Object.assign({}, s, { doneOn: null, skipped: { on: D('2026-09-20'), by: 'x', reason: 'Imported' } }) : s)) }), P2).steps[2],
      ORD.fixFrom ? 'no' : 'ok'],
    [{ i: 2, name: 'Built and tested', on: D('2026-09-20'), from: 'skipped', own: true }, 'ok']);
  const fs0 = order({ id: 'o-s', processId: 'from-stock', processName: 'From stock', steps: clone(ORD.defaultProcesses()['from-stock'].steps), requirements: [],
    lines: [{ id: 'l1', productId: 'PRD-2', qty: 40, unit: 'm²', unitPrice: 50 }] });
  eq('a From stock order of catalog items skips its agreement on its own: dated by the order, not a correction’s', ORD.fixRecords(fs0, P2).steps[1],
    { i: 1, name: 'Technical agreement', on: D('2026-10-27'), from: 'auto', own: false });
  const dup = done();
  dup.shipments[0].lines.push({ lineId: 'l1', qty: 0.5 }, { qty: 9 }, null);
  eq('a line twice on a shipment counts both; an entry with no line, none', ORD.fixRecords(dup, P2).ships[0].qty, { l1: 1.5 });
  const ap = clone(st);
  ap[1].approver = { kind: 'cto' };
  const oa = done({ steps: ap, agreement: { answer: 'agree', on: D('2026-09-03'), by: 'priya@x.com', approval: { state: 'approved', on: D('2026-09-04'), by: 'corey@x.com' } } });
  eq('an approved agreement dates its step by the approval', ORD.fixRecords(oa, P2).steps[1], { i: 1, name: 'Technical agreement', on: D('2026-09-04'), from: 'approval', own: true });
  /* corrected: every kind of record, nothing else touched */
  const c1 = done(), keep1 = c1.shipments[1], keepP = c1.payments[0];
  const r1 = clone(ORD.fixRecords(c1, P2));
  r1.ships[0].on = D('2026-09-29'); r1.ships[0].tracking = ' T1-A '; r1.ships[0].exporterRef = 'EXP-0';
  r1.acc.on = D('2026-10-07');
  r1.invs[0].on = D('2026-10-08'); r1.invs[0].amount = 186000.456;
  r1.pays[1].on = D('2026-11-03'); r1.pays[1].ref = ' W-2b ';
  r1.steps[2].on = D('2026-09-24'); r1.steps[1].on = D('2026-09-04');
  eq('taken', ORD.fixApply(c1, P2, r1, { today: T, now: 9, who: 'corey@x.com' }), {});
  eq('each record as corrected: a shipment’s date, tracking and exporter ref; the delivery; the invoice’s date, its due date moving with it, its amount to the cent; a payment’s date and reference; two steps’ own dates',
    [c1.shipments[0].on, c1.shipments[0].tracking, c1.shipments[0].exporterRef, c1.acceptance.on, c1.invoice.on, c1.invoice.dueOn, c1.invoice.amount, c1.payments[1].on, c1.payments[1].ref, c1.steps[2].doneOn, c1.agreement.on],
    [D('2026-09-29'), 'T1-A', 'EXP-0', D('2026-10-07'), D('2026-10-08'), D('2026-11-07'), 186000.46, D('2026-11-03'), 'W-2b', D('2026-09-24'), D('2026-09-04')]);
  eq('what wasn’t corrected is left as it was, the same records; 46 cents more on the invoice leaves Paid open', [c1.shipments[1] === keep1, c1.payments[0] === keepP, c1.shipments[0].by, c1.shipments[0].files, c1.payments[1].by, ORD.stillOpen(c1, P2)],
    [true, true, 'priya@x.com', [], 'sam@x.com', 'Paid wouldn’t be done: $0.46 left to pay. A correction leaves every step done.']);
  const c1b = done();
  const r1b = clone(ORD.fixRecords(c1b, P2));
  r1b.invs[0].dueOn = D('2026-11-30'); r1b.invs[0].on = D('2026-10-09'); r1b.invs[0].number = ' INV-78 ';
  ORD.fixApply(c1b, P2, r1b, { today: T });
  eq('a due date corrected too is the one given; the number trimmed', [c1b.invoice.dueOn, c1b.invoice.number, c1b.invoice.on], [D('2026-11-30'), 'INV-78', D('2026-10-09')]);
  const c1c = done({ invoice: { number: 'INV-77', amount: 186000, on: D('2026-10-07'), by: 'sam@x.com', at: 4 } });
  const r1c = clone(ORD.fixRecords(c1c, P2));
  r1c.invs[0].on = D('2026-10-10');
  ORD.fixApply(c1c, P2, r1c, { today: T });
  eq('an invoice with no due date gets one by the terms', c1c.invoice.dueOn, D('2026-11-09'));
  const c1d = done({ lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unit: 'stacks', unitPrice: 93000 }, { id: 'l2', productId: 'PRD-3', qty: 4, unit: 'kits', unitPrice: 0 }] });
  c1d.shipments[1].lines.push({ lineId: 'l2', qty: 4 });
  const r1d = clone(ORD.fixRecords(c1d, P2));
  r1d.ships[1].qty = { l1: 1, l2: 4, gone: 2 }; r1d.ships[1].exporterRef = ' '; r1d.ships[0].on = T;
  r1d.ships[0].qty = { l1: 1, l2: 0 };
  eq('dated today is fine; a line at 0 isn’t on it, a line not on the order neither; an exporter ref cleared goes', [ORD.fixApply(c1d, P2, r1d, { today: T }), c1d.shipments[0].on, c1d.shipments[0].lines, c1d.shipments[1].lines, c1d.shipments[1].hasOwnProperty('exporterRef')],
    [{}, T, [{ lineId: 'l1', qty: 1 }], [{ lineId: 'l1', qty: 1 }, { lineId: 'l2', qty: 4 }], false]);
  /* shipments and payments added and removed; a split shipment */
  const c2 = done();
  const r2 = clone(ORD.fixRecords(c2, P2));
  r2.ships = [r2.ships[0], { on: D('2026-10-01'), qty: { l1: 0.5 }, carrier: 'Freight', tracking: 'T3' }, Object.assign({}, r2.ships[1], { qty: { l1: 0.5 } })];
  r2.pays = [r2.pays[0], { on: D('2026-11-01'), amount: 6000, ref: '' }, Object.assign({}, r2.pays[1], { amount: 80000 })];
  eq('taken', ORD.fixApply(c2, P2, r2, { today: T, now: 10, who: 'corey@x.com' }), {});
  eq('a shipment split in two, a payment added: new ones with their own ids, by who corrected them',
    [c2.shipments.map((s) => [s.on, s.lines]), c2.shipments[1].by, c2.shipments[1].at, typeof c2.shipments[1].id, c2.shipments[1].id !== 'sh1' && c2.shipments[1].id !== 'sh2', c2.shipments[1].files,
      c2.payments.map((p) => [p.on, p.amount, p.ref]), c2.payments[1].by, ORD.isClosed(c2)],
    [[[D('2026-09-28'), [{ lineId: 'l1', qty: 1 }]], [D('2026-10-01'), [{ lineId: 'l1', qty: 0.5 }]], [D('2026-10-02'), [{ lineId: 'l1', qty: 0.5 }]]], 'corey@x.com', 10, 'string', true, [],
      [[D('2026-10-20'), 100000, 'W-1'], [D('2026-11-01'), 6000, ''], [D('2026-11-02'), 80000, 'W-2']], 'corey@x.com', true]);
  const c3 = done();
  const r3 = clone(ORD.fixRecords(c3, P2));
  r3.ships = [Object.assign({}, r3.ships[0], { qty: { l1: 2 } })];
  r3.pays = [Object.assign({}, r3.pays[0], { amount: 186000 })];
  ORD.fixApply(c3, P2, r3, { today: T });
  eq('one left out: removed', [c3.shipments.map((s) => s.id), c3.payments.map((p) => p.id), ORD.isClosed(c3)], [['sh1'], ['p1'], true]);
  /* a finished date moved moves the step it dated, unless that step's own date is corrected too */
  const c4 = done();
  const r4 = clone(ORD.fixRecords(c4, P2));
  r4.fin = D('2026-09-22');
  ORD.fixApply(c4, P2, r4, { today: T });
  const c4b = done();
  const r4b = clone(ORD.fixRecords(c4b, P2));
  r4b.fin = D('2026-09-22'); r4b.steps[2].on = D('2026-09-23');
  ORD.fixApply(c4b, P2, r4b, { today: T });
  const c4c = done({ steps: clone(st).map((s, i) => (i === 2 ? Object.assign({}, s, { doneOn: D('2026-09-26') }) : s)) });
  const r4c = clone(ORD.fixRecords(c4c, P2));
  r4c.fin = D('2026-09-22');
  ORD.fixApply(c4c, P2, r4c, { today: T });
  const c4d = done();
  const r4d = clone(ORD.fixRecords(c4d, P2));
  r4d.fin = null;
  ORD.fixApply(c4d, P2, r4d, { today: T });
  eq('the finished date moves Built and tested with it; one corrected too keeps its own; one it didn’t date stays; cleared, the step stays',
    [c4.made.finishedOn, c4.steps[2].doneOn, c4b.steps[2].doneOn, c4c.steps[2].doneOn, c4d.made.finishedOn, c4d.steps[2].doneOn, c4.made.by],
    [D('2026-09-22'), D('2026-09-22'), D('2026-09-23'), D('2026-09-26'), undefined, D('2026-09-25'), 'priya@x.com']);
  const c4e = done({ made: null });
  const r4e = clone(ORD.fixRecords(c4e, P2));
  r4e.fin = D('2026-09-24');
  ORD.fixApply(c4e, P2, r4e, { today: T });
  eq('a finished date given where there was none: kept, the step’s own date as it was', [c4e.made, c4e.steps[2].doneOn], [{ finishedOn: D('2026-09-24') }, D('2026-09-25')]);
  /* a skipped step's date, an approval's */
  const c5 = done({ steps: clone(st).map((s, i) => (i === 2 ? Object.assign({}, s, { doneOn: null, skipped: { on: D('2026-09-20'), by: 'x', reason: 'Imported' } }) : s)) });
  const r5 = clone(ORD.fixRecords(c5, P2));
  r5.steps[2].on = D('2026-09-21');
  ORD.fixApply(c5, P2, r5, { today: T });
  const r5b = clone(ORD.fixRecords(oa, P2));
  r5b.steps[1].on = D('2026-09-05');
  ORD.fixApply(oa, P2, r5b, { today: T });
  eq('a skipped step’s date, and an approval’s, corrected; the answer’s own date kept', [c5.steps[2].skipped, oa.agreement.approval.on, oa.agreement.on],
    [{ on: D('2026-09-21'), by: 'x', reason: 'Imported' }, D('2026-09-05'), D('2026-09-03')]);
  const c5b = done();
  const r5c = clone(ORD.fixRecords(c5b, P2));
  r5c.steps[3].on = D('2026-09-01'); r5c.steps[0].on = D('2026-08-01');
  ORD.fixApply(c5b, P2, r5c, { today: T });
  eq('a date that comes from elsewhere isn’t set here', [c5b.receivedOn, c5b.shipments.map((s) => s.on)], [D('2026-09-01'), [D('2026-09-28'), D('2026-10-02')]]);
  /* what it refuses, and then changes nothing */
  const bad = (fn) => { const x = done(), r = clone(ORD.fixRecords(x, P2)); fn(r); const before = JSON.stringify(x); const res = ORD.fixApply(x, P2, r, { today: T }); return [res.err, JSON.stringify(x) === before]; };
  eq('refused, each saying what and why, nothing changed', [
    bad((r) => { r.ships[0].on = null; }), bad((r) => { r.ships[1].on = T + 1; }), bad((r) => { r.ships[0].qty = { l1: -1 }; }), bad((r) => { r.ships[0].qty = { l1: NaN }; }),
    bad((r) => { r.ships[0].qty = { l1: 0 }; }), bad((r) => { r.ships.push({ on: null, qty: { l1: 1 } }); }), bad((r) => { r.ships.push({ on: T, qty: { gone: 3 } }); }),
    bad((r) => { r.acc.on = null; }), bad((r) => { r.acc.on = T + 2; }),
    bad((r) => { r.invs[0].on = null; }), bad((r) => { r.invs[0].amount = NaN; }), bad((r) => { r.invs[0].amount = -1; }), bad((r) => { r.invs[0].dueOn = 0.5; }),
    bad((r) => { r.pays[0].amount = 0; }), bad((r) => { r.pays.push({ on: T + 1, amount: 5 }); }), bad((r) => { r.steps[2].on = null; }), bad((r) => { r.steps[1].on = T + 3; }), bad((r) => { r.fin = T + 1; }),
    bad((r) => { r.invs[0].number = 'X'; r.invs[0].key = 'gone'; })],
    [['The shipment of Sep 28 needs its date.', true], ['The shipment of Oct 2 can’t be after today.', true], ['The shipment of Sep 28: each quantity is a number, 0 or more.', true],
      ['The shipment of Sep 28: each quantity is a number, 0 or more.', true], ['The shipment of Sep 28 ships nothing: remove it instead.', true], ['The new shipment needs its date.', true],
      ['The new shipment ships nothing: remove it instead.', true], ['The delivery needs its date.', true], ['The delivery can’t be after today.', true],
      ['Invoice INV-77 needs its date.', true], ['Invoice INV-77: its amount must be an amount.', true], ['Invoice INV-77: its amount must be an amount.', true], ['Invoice INV-77: its due date must be a date.', true],
      ['The payment of Oct 20: its amount must be above 0.', true], ['The new payment can’t be after today.', true], ['Built and tested needs its date.', true], ['Technical agreement can’t be after today.', true],
      ['The finished date can’t be after today.', true], [undefined, true]]);
  eq('nothing given, nothing done', [ORD.fixApply(done(), P2, null, {}), JSON.stringify(ORD.fixApply(null, P2, {}, {}))], [{}, '{}']);
  /* still complete? */
  const open = (fn) => { const x = done(); fn(x); return ORD.stillOpen(x, P2); };
  eq('what a correction may not leave open, said',
    [open((x) => { x.shipments.pop(); }), open((x) => { x.payments.pop(); }), open((x) => { x.payments = []; }), open((x) => { x.invoice = null; }), open((x) => { x.acceptance = null; }),
      open((x) => { x.acceptance.verdict = 'rejects'; }), open((x) => { x.steps[2].doneOn = null; }), open((x) => { x.agreement = null; })],
    ['Shipped wouldn’t be done: 1 of 2 shipped. A correction leaves every step done.', 'Paid wouldn’t be done: $86,000 left to pay. A correction leaves every step done.',
      'Paid wouldn’t be done: $186,000 left to pay. A correction leaves every step done.', 'Invoiced wouldn’t be done: no invoice sent. A correction leaves every step done.',
      'Delivered wouldn’t be done: no delivery. A correction leaves every step done.', 'Delivered wouldn’t be done: its delivery was rejected. A correction leaves every step done.',
      'Built and tested wouldn’t be done: not done. A correction leaves every step done.', 'Technical agreement wouldn’t be done: not done. A correction leaves every step done.']);
  const pn = done();
  pn.payments = [];
  pn.invoice = null;
  eq('with no invoice, nothing paid either', ORD.stillOpen(Object.assign(pn, { steps: pn.steps.filter((s) => s.done !== 'invoiced') }), P2), 'Paid wouldn’t be done: nothing paid. A correction leaves every step done.');
  /* in words, before → after */
  eq('days and amounts', [ORD.fixDay(D('2026-11-02'), T), ORD.fixDay(D('2025-12-30'), T), ORD.fixDay(D('2025-12-30')), ORD.fixDay(null, T), ORD.fixMoney(1250), ORD.fixMoney(1250.5), ORD.fixMoney(1250.456), ORD.fixMoney(-3), ORD.fixMoney(null), ORD.fixMoney(0.05)],
    ['Nov 2', 'Dec 30, 2025', 'Dec 30', 'none', '$1,250', '$1,250.50', '$1,250.46', '−$3', 'none', '$0.05']);
  const w = (fn, opts) => { const a = done(), b = clone(a); fn(b); return ORD.fixWords(a, b, P2, Object.assign({ today: T, obj: (id) => 'the ' + id }, opts || {})).map((x) => x.t + (x.money ? ' $' : '')); };
  eq('the order’s fields', w((b) => {
    b.customer = 'Ridgeline Power Co'; b.customerPo = ''; b.receivedOn = D('2025-12-30'); b.shipBy = null; b.firmness = 'asap'; b.terms = 45; b.contact = { name: 'Lee' }; b.shipTo = { address: 'Dock 4', country: 'Canada' };
    b.notes = 'Paid by wire; the customer asked for two crates instead of one, see the email'; b.customerReqs = 'x'; b.requirements = []; b.salesObjectiveId = ''; b.deliveringObjectiveId = 'OBJ-T2';
    b.files = [{ id: 'f9', name: '', url: 'https://x/rp.pdf' }]; b.payPlan = [{ id: 'm1', share: 100, at: 'ship' }];
  }), ['customer Ridgeline Power to Ridgeline Power Co', 'customer PO RP-4471 to none', 'order date Sep 1 to Dec 30, 2025', 'desired ship date Dec 11 to none', 'firmness Need to ASAP', 'terms Net 30 to Net 45',
    'point of contact none to Lee', 'shipping address none to Dock 4', 'country none to Canada', 'order notes none to “Paid by wire; the customer asked for two…”', 'the customer’s words none to x', 'requirements',
    'taken by the OBJ-S to no objective', 'delivered by the OBJ-T to the OBJ-T2', 'file added: https://x/rp.pdf', 'payment schedule $']);
  eq('a line’s fields, and the value; its item, type, spec, how it ships, checks', w((b) => {
    Object.assign(b.lines[0], { qty: 3, unit: '', unitPrice: 90000.5, note: 'Crated with care, shipped by freight overnight', modelId: '', kind: 'stack', spec: { cells: { V: 22 } }, ships: { wet: 'dry' }, unchecked: ['leak'] });
  }), ['line 1 item Tera 25-30-R5 to Tera 25 stack', 'quantity 2 to 3', 'unit stacks to none', 'unit price $93,000 to $90,000.50 $', 'note none to “Crated with care, shipped by freight…”', 'spec', 'how it ships', 'checks from the spec',
    'value $186,000 to $270,001.50 $'].map((t) => t.replace(/^line 1 item/, 'item')));
  eq('a line’s type as it reads: a custom line’s own, given; a product’s own type, its field set to it, unchanged; set to another, changed', [(() => {
    const a = done({ lines: [{ id: 'l1', custom: true, desc: 'Spare MEAs', qty: 4, unit: 'pieces', unitPrice: 10 }] }), b = clone(a);
    b.lines[0].kind = 'mea'; return ORD.fixWords(a, b, P2, {}).map((x) => x.t); })(), w((b) => { b.lines[0].kind = 'stack'; }), w((b) => { b.lines[0].kind = 'mea'; })],
    [['type none to MEA'], [], ['type Stack to MEA']]);
  eq('lines added and removed, numbered when there are several', w((b) => { b.lines = [Object.assign({}, b.lines[0], { qty: 1 }), { id: 'l2', productId: 'PRD-3', qty: 4, unit: 'kits', unitPrice: 50 }]; }),
    ['line 1 quantity 2 to 1', 'line 2 added: Spare kit, 4 kits', 'value $186,000 to $93,200 $']);
  eq('a line removed', (() => { const a = done({ lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unit: 'stacks', unitPrice: 93000 }, { id: 'l2', productId: 'PRD-3', qty: 4, unit: 'kits', unitPrice: 50 }] }), b = clone(a);
    b.lines.pop(); return ORD.fixWords(a, b, P2, { today: T }).map((x) => x.t); })(), ['line 2 removed: Spare kit, 4 kits', 'value $186,200 to $186,000']);
  eq('a file removed; no objective named without the names', [w((b) => { b.files = []; }, null), (() => { const a = done({ files: [{ id: 'f1', name: 'RP.pdf', url: '' }] }), b = clone(a); b.files = []; b.deliveringObjectiveId = ''; return ORD.fixWords(a, b, P2, {}).map((x) => x.t); })()],
    [[], ['delivered by OBJ-T to no objective', 'file removed: RP.pdf']]);
  eq('what was recorded', w((b) => {
    b.made.finishedOn = D('2026-09-24'); b.steps[2].doneOn = D('2026-09-24'); b.agreement.on = D('2026-09-02');
    b.shipments[0].on = D('2026-09-29'); b.shipments[0].lines[0].qty = 1.5; b.shipments[0].carrier = 'UPS'; b.shipments[0].tracking = ''; b.shipments[1].exporterRef = '';
    b.shipments.push({ id: 'sh3', on: D('2026-10-03'), lines: [{ lineId: 'l1', qty: 0.5 }], carrier: '', tracking: '', files: [] });
    b.acceptance.on = D('2026-10-08');
    Object.assign(b.invoice, { number: 'INV-78', amount: 186000.5, on: D('2026-10-09'), dueOn: D('2026-11-08') });
    b.payments[0].on = D('2026-10-21'); b.payments[0].amount = 99999.5; b.payments[0].ref = '';
    b.payments.splice(1, 1, { id: 'p3', on: D('2026-11-03'), amount: 86001, ref: '' });
  }), ['finished date Sep 25 to Sep 24', 'Technical agreement Sep 3 to Sep 2', 'Built and tested Sep 25 to Sep 24', 'shipment of Sep 28 dated Sep 29', 'shipment of Sep 28 1 to 1.5 stacks',
    'shipment of Sep 28 carrier Freight to UPS', 'shipment of Sep 28 tracking T1 to none', 'shipment of Oct 2 exporter ref EXP-1 to none', 'shipment added: Oct 3, 0.5 stacks', 'delivered Oct 6 to Oct 8',
    'invoice number INV-77 to INV-78 $', 'invoice INV-77 amount $186,000 to $186,000.50 $', 'invoice INV-77 invoiced Oct 7 to Oct 9 $', 'invoice INV-77 due Nov 6 to Nov 8 $',
    'payment of Oct 20 dated Oct 21 $', 'payment of Oct 20 amount $100,000 to $99,999.50 $', 'payment of Oct 20 reference W-1 to none $', 'payment added: $86,001 on Nov 3 $', 'payment of Nov 2 removed: $86,000 $']);
  eq('a shipment removed, and a skipped step corrected', (() => {
    const a = done({ steps: clone(st).map((s, i) => (i === 2 ? Object.assign({}, s, { doneOn: null, skipped: { on: D('2026-09-20'), by: 'x', reason: 'Imported' } }) : s)) }), b = clone(a);
    b.shipments.pop(); b.steps[2].skipped.on = D('2026-09-21');
    return ORD.fixWords(a, b, P2, { today: T }).map((x) => x.t); })(), ['Built and tested (skipped) Sep 20 to Sep 21', 'shipment of Oct 2 removed: 1 stack']);
  eq('a milestone’s invoice named by its step when it has no number', (() => {
    const a = done({ invoice: null, payPlan: [{ id: 'm1', share: 30, at: 'po', invoice: { number: '', amount: 55800, on: D('2026-09-02'), dueOn: D('2026-10-02') } }, { id: 'm2', share: 70, at: 'ship', invoice: { number: 'INV-9', amount: 130200, on: D('2026-10-02'), dueOn: D('2026-11-01') } }] });
    const b = clone(a); b.payPlan[0].invoice.amount = 55801; b.payPlan[1].invoice.on = D('2026-10-03');
    return [ORD.fixRecords(a, P2).invs.map((v) => v.key + ' ' + v.name), ORD.fixWords(a, b, P2, { today: T }).map((x) => x.t)]; })(),
    [['m1 With the order', 'm2 On shipping'], ['the with the order invoice amount $55,800 to $55,801', 'invoice INV-9 invoiced Oct 2 to Oct 3']]);
  eq('nothing changed, nothing said; the PO number when it changes; no terms read as Net 30', [w(() => {}), w((b) => { b.ref = 'RIP-STK-1001'; }),
    (() => { const a = done({ terms: undefined }), b = clone(a); b.terms = 30; return ORD.fixWords(a, b, P2, {}); })()], [[], ['PO number RID-STK-1050 to RIP-STK-1001'], []]);
  eq('a shipment of two lines, each said', (() => {
    const a = done({ lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unit: 'stacks', unitPrice: 93000 }, { id: 'l2', productId: 'PRD-3', qty: 4, unit: 'kits', unitPrice: 50 }] });
    a.shipments[1].lines.push({ lineId: 'l2', qty: 4 });
    const b = clone(a); b.shipments[1].lines[1].qty = 3;
    return [ORD.fixWords(a, b, P2, { today: T }).map((x) => x.t), ORD.fixRecords(a, P2).ships[1].qty]; })(), [['shipment of Oct 2 line 2 4 to 3 kits'], { l1: 1, l2: 4 }]);
  /* a line's technical update, a column at a time, and a correction of it in words */
  const cellsKey = ORD.IMPORT_FIELDS.find((f) => f.label === 'Cells per stack, as built').key, heightKey = ORD.IMPORT_FIELDS.find((f) => f.label === 'Height as built').key, freeKey = ORD.IMPORT_FIELDS.find((f) => f.label === 'Dimensions as made').key;
  const tu = done({ lines: [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 2, unit: 'stacks', unitPrice: 93000, spec: { height: { H: 820, tol: 3 } },
    made: { names: 'T25-0038 to -0039', count: 2, proc: { cells: 10 }, dims: { height: { H: 821.2 } }, notes: '**Leak** tested\n- twice', at: 1, by: 'x' } }, { id: 'l2', productId: 'PRD-3', qty: 1, made: { dimsText: '30 × 20 cm' } }] });
  eq('each column of the update as Export CSV writes it; none, or no such line, empty', ['names', 'made', 'techNotes', cellsKey, heightKey, freeKey, 'nope'].map((k) => ORD.techText(P2, tu, 'l1', k))
    .concat([ORD.techText(P2, tu, 'l2', freeKey), ORD.techText(P2, tu, 'l2', 'names'), ORD.techText(P2, tu, 'l2', 'made'), ORD.techText(P2, tu, 'l2', cellsKey), ORD.techText(P2, tu, 'gone', 'names')]),
    ['T25-0038 to -0039', '2', 'Leak tested · twice', '10', '821.2 mm', '', '', '30 × 20 cm', '', '', '', '']);
  const tu2 = clone(tu);
  tu2.lines[0].made.names = 'T25-0038 to -0040'; tu2.lines[0].made.proc.cells = 11;
  eq('a correction of it in words, the line named when there are several; nothing when it reads the same', [ORD.techWords(P2, tu, tu2, 'l1', 'names'), ORD.techWords(P2, tu, tu2, 'l1', cellsKey), ORD.techWords(P2, tu, tu2, 'l2', freeKey),
    ORD.techWords(P2, done(), Object.assign(done(), { lines: [Object.assign({}, done().lines[0], { made: { notes: 'Re-torqued' } })] }), 'l1', 'techNotes')],
    [[{ t: 'line 1 serial numbers or names T25-0038 to -0039 to T25-0038 to -0040', money: false }], [{ t: 'line 1 cells per stack, as built 10 to 11', money: false }], [],
      [{ t: 'production notes none to Re-torqued', money: false }]]);
  /* the history line */
  eq('the history line, and the one for people who don’t see money', [ORD.fixNote([{ t: 'order date Nov 2 to Nov 1' }, { t: 'value $1 to $2', money: true }], ' The import read dates day first '),
    ORD.fixNote([{ t: 'value $1 to $2', money: true }], 'Typo'), ORD.fixNote([{ t: 'customer A to B' }], 'Typo')],
    [{ what: 'Corrected: order date Nov 2 to Nov 1; value $1 to $2. Why: The import read dates day first', fix: true, what0: 'Corrected: order date Nov 2 to Nov 1. Why: The import read dates day first' },
      { what: 'Corrected: value $1 to $2. Why: Typo', fix: true, what0: '' }, { what: 'Corrected: customer A to B. Why: Typo', fix: true }]);
  /* the PO number follows a corrected customer or type */
  const doc = { v: 1, seq: 1050, processes: ORD.defaultProcesses(), orders: {} };
  const put = (x) => { doc.orders[x.id] = x; return x; };
  put(done({ id: 'a', no: 1040, ref: 'RID-STK-1040', customer: 'Ridgeline Power' }));
  put(done({ id: 'b', no: 1041, ref: 'TAM-STK-1041', customer: 'Tamarack Energy' }));
  const z = put(done({ id: 'c', no: 1050, ref: 'TAK-STK-1050', customer: 'Tamarak Energy' }));
  ORD.storeCode(doc, 'Ridgeline Power', 'RID'); ORD.storeCode(doc, 'Tamarack Energy', 'TAM'); ORD.storeCode(doc, 'Tamarak Energy', 'TAK');
  const after = (fn, code) => { const b = clone(z); fn(b); return ORD.refAfter(doc, P2, b, z, code); };
  eq('one count for every customer: another customer’s code, the number kept; another type’s code; neither, nothing; one not ours or waiting, nothing',
    [after((b) => { b.customer = 'Tamarack Energy'; }), after((b) => { b.lines[0].productId = 'PRD-2'; b.lines[0].modelId = ''; }), after((b) => { b.customerPo = 'x'; }),
      after((b) => { b.customer = 'Ridge Hydrogen'; }), after((b) => { b.customer = 'Ridge Hydrogen'; }, 'rgh'), after((b) => { b.customer = 'Tamarack Energy'; b.ref = 'ACME-1'; }),
      after((b) => { b.customer = 'Tamarack Energy'; b.lines[0].productId = 'PRD-3'; b.lines[0].modelId = ''; }), after((b) => { b.customer = ''; }), ORD.refAfter(doc, P2, clone(z), null)],
    ['TAM-STK-1050', 'TAK-MEM-1050', '', 'RID1-STK-1050'.replace('RID1', ORD.customerCode(doc, 'Ridge Hydrogen')), 'RGH-STK-1050', '', '', '', '']);
  ORD.renumber(doc, P2, { now: 1, who: 'corey@x.com' });
  const z2 = doc.orders.c;
  const after2 = (fn, code) => { const b = clone(z2); fn(b); return ORD.refAfter(doc, P2, b, z2, code); };
  eq('counting by customer: another customer’s next number; another type, its own number kept', [z2.ref, after2((b) => { b.customer = 'Tamarack Energy'; }), after2((b) => { b.customer = 'Ridge Hydrogen'; }, 'RGH'),
    after2((b) => { b.lines[0].productId = 'PRD-2'; b.lines[0].modelId = ''; })], ['TAK-STK-1001', 'TAM-STK-1002', 'RGH-STK-1001', 'TAK-MEM-1001']);
  const z3 = doc.orders.c;
  z3.customer = 'Tamarack Energy';
  z3.cno = 1002;   // as it happens, the next of its new customer's
  const to = ORD.refAfter(doc, P2, z3, Object.assign({}, z3, { customer: 'Tamarak Energy' }), '');
  eq('in the document already, its own number doesn’t stand in its way', to, 'TAM-STK-1002');
  eq('given it: its number kept as one it had, the count raised', [ORD.reref(doc, z3, to), z3.ref, z3.cno, z3.formerRefs, doc.numbering.customers['tamarack energy'].seq, ORD.findRef(doc, 'TAK-STK-1001') === z3, ORD.reref(doc, z3, to), ORD.reref(doc, z3, 'bad')],
    [true, 'TAM-STK-1002', 1002, ['TAK-STK-1050', 'TAK-STK-1001'], 1002, true, false, false]);
  const z4 = put(done({ id: 'd', no: 1051, ref: 'TAM-STK-1003', cno: 1003, customer: 'Ridge Hydrogen' }));
  ORD.reref(doc, z4, 'RGH-STK-1001');
  eq('a new customer’s code stored as given', [ORD.codes(doc)['ridge hydrogen'], z4.formerRefs], [{ key: 'ridge hydrogen', name: 'Ridge Hydrogen', code: 'RGH', stored: true, first: 1051, n: 1 }, ['TAM-STK-1003']]);
  const old1 = { v: 1, seq: 1050, processes: ORD.defaultProcesses(), orders: { e: done({ id: 'e', no: 1050, ref: 'TAK-STK-1050', customer: 'Tamarack Energy' }) } };
  ORD.storeCode(old1, 'Tamarack Energy', 'TAM');
  eq('one count for every customer: given it, the number as it was, no count of the customer’s', [ORD.reref(old1, old1.orders.e, 'TAM-STK-1050'), old1.orders.e.cno, old1.numbering.customers['tamarack energy'].seq, old1.orders.e.formerRefs],
    [true, undefined, undefined, ['TAK-STK-1050']]);
  /* the log, newest first; two editors' corrections add up */
  const ld = { v: 1, seq: 1, processes: {}, orders: {} };
  const id1 = ORD.logFix(ld, { now: 5, who: 'corey@x.com' }, z4, [{ t: 'order date Nov 2 to Nov 1' }], ' Day first ');
  ORD.logFix(ld, { now: 7, who: 'dana@x.com' }, z3, ['customer A to B'], 'Typo');
  ORD.logFix(ld, { now: 7, who: 'dana@x.com' }, z3, ['unit to m²'], 'Typo');
  eq('logged, newest first, the later first at one time', [ld.corrections[id1], ORD.fixLog(ld).map((x) => [x.at, x.what, x.reason])],
    [{ at: 5, by: 'corey@x.com', reason: 'Day first', order: { id: 'd', label: 'RGH-STK-1001', customer: 'Ridge Hydrogen' }, what: ['order date Nov 2 to Nov 1'] },
      [[7, ['unit to m²'], 'Typo'], [7, ['customer A to B'], 'Typo'], [5, ['order date Nov 2 to Nov 1'], 'Day first']]]);
  eq('nothing to log into, or nothing logged', [ORD.logFix(null, {}, z3, [], ''), ORD.logFix(ld, {}, null, [], ''), ORD.fixLog(null), ORD.fixLog({})], ['', '', [], []]);
  const fb = { v: 1, seq: 1, processes: {}, orders: {} }, fm = clone(fb), ft = clone(fb);
  ORD.logFix(fm, { now: 1, who: 'corey@x.com' }, z3, ['a'], 'x');
  ORD.logFix(ft, { now: 2, who: 'dana@x.com' }, z3, ['b'], 'y');
  const fr = ORD.merge(fb, fm, ft, MERGE.three);
  eq('two editors’ corrections at once: both kept', [fr.ok, ORD.fixLog(fr.value).map((x) => x.what[0])], [true, ['b', 'a']]);
}

/* ---------------------------------------------------------- units a key result can show its values in, and the membrane
   ordered by area (November 15) */
function unitTests(ORD) {
  eq('a unit as written, as typed, or none', ['m²', 'M2', 'sq ft', ' cm2 ', 'um', 'Square Metres', 'mg/cm2', 'KW', 'rolls', ''].map(ORD.unitKey), ['m²', 'm²', 'ft²', 'cm²', 'µm', 'm²', 'mg/cm²', 'kW', '', '']);
  eq('the units of one kind, or none', [ORD.unitChoices('cm2'), ORD.unitChoices('kg/day'), ORD.unitChoices('pieces')], [['mm²', 'cm²', 'm²', 'in²', 'ft²'], ['g/day', 'kg/day', 'kg/h'], []]);
  eq('converting: cm² to m², m² to cm², g to mg, mg/cm² to g/m², kW to W, mil to µm; across kinds none; a unit the table doesn’t know only to itself',
    [ORD.unitFactor('cm²', 'm²'), ORD.unitFactor('m2', 'cm²'), ORD.unitFactor('g', 'mg'), ORD.unitFactor('mg/cm²', 'g/m²'), ORD.unitFactor('kW', 'W'), ORD.unitFactor('mil', 'µm'), ORD.unitFactor('kg', 'm²'), ORD.unitFactor('pieces', 'pieces'), ORD.unitFactor('pieces', 'stacks')],
    [0.0001, 10000, 1000, 10, 1000, 25.4, null, 1, null]);
  const PKm = { products: [{ id: 'H', kind: 'membrane' }] };
  eq('the membrane for the order: rolls, samples, else a quantity ordered by area; a roll’s area each, none for an area quantity; a size beats the unit',
    [ORD.calcNum(PKm, { productId: 'H', qty: 40, unit: 'm²' }, 'm2'), ORD.calcNum(PKm, { productId: 'H', qty: 2000, unit: 'cm2' }, 'm2'), ORD.calcNum(PKm, { productId: 'H', qty: 40, unit: 'm²' }, 'areaEach'),
      ORD.calcNum(PKm, { productId: 'H', qty: 2, unit: 'rolls', spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 40 }, rolls: { V: 2 } } }, 'areaEach'), ORD.calcNum(PKm, { productId: 'H', qty: 9, unit: 'm²', spec: { size: { L: 100, W: 100 } } }, 'm2'),
      ORD.calcNum(PKm, { productId: 'H', qty: 3, unit: 'samples' }, 'm2'), ORD.areaQty({ qty: 0, unit: 'm²' }), ORD.calcNum(PKm, { productId: 'H', qty: 30, unit: 'm²', spec: { form: 'roll' } }, 'm2')],
    [40, 0.2, null, 200000, 0.09, null, null, 30]);
  eq('the order sheet says it was ordered by area', ORD.specCalcs(PKm, { productId: 'H', qty: 40, unit: 'm²' }).map((x) => x.label + ': ' + x.text), ['Membrane for the order: 40 m², as ordered']);
}

/* ---------------------------------------------------------- Import CSV (November 18): the file read, its columns
   matched, its orders planned (grouped, skipped when here, problems left out, their history) and added; an export
   read back the same */
function importTests(ORD) {
  const P2 = clone(P);
  P2.products[0].kind = 'stack';
  P2.products[1].kind = 'membrane';
  P2.products.push({ id: 'PRD-3', name: 'Tera 250 skid', kind: 'system' });
  P2.models.push({ id: 'MDL-9', productId: 'PRD-2', name: 'Tera 25-30-R5' });   // a second model of that name, a membrane's
  eq('a CSV: quotes, a doubled quote, a line break in a cell, CRLF and the BOM; the delimiter the header uses',
    [ORD.csvParse('﻿a,b\r\n"x, y","say ""hi"""\r\n"two\nlines",3\r\n').rows, ORD.csvParse('a;b;c\n1;2,5;3').rows, ORD.csvParse('a\tb\tc,d\n1\t2').delim, ORD.csvParse('\r\n\r\na;b,c;d\n1;2').delim, ORD.csvParse('').rows],
    [[['a', 'b'], ['x, y', 'say "hi"'], ['two\nlines', '3']], [['a', 'b', 'c'], ['1', '2,5', '3']], '\t', ';', []]);
  eq('columns matched by name, any case or punctuation; a column read once',
    ORD.importMatch(['PO #', 'Client', 'Order Date', 'Item', 'QTY', 'Price', 'Held to', 'Status', 'status', 'Notes', 'Region']),
    { po: 0, customer: 1, receivedOn: 2, product: 3, qty: 4, unitPrice: 5, shipBy: 6, notes: 9, where: 7 });
  eq('the template: a column per field, Where it is aside', ORD.csvParse(ORD.importTemplate()).rows[0], ORD.IMPORT_FIELDS.filter((f) => f.key !== 'where').map((f) => f.label));
  eq('dates as files write them, month first',
    ['2026-11-18', '2026/11/18', '11/18/2026', '11/18/26', '11/18/2026 0:00', '11/18/2026 2:30 PM', '18-Nov-2026', '18 Nov 2026', 'Nov 18, 2026', 'November 18 2026', '2026-11-18T09:00:00Z'].map(ORD.importDay).map((d) => d === D('2026-11-18')),
    [true, true, true, true, true, true, true, true, true, true, true]);
  eq('and what isn’t one', ['', '18/11/2026', '2026-02-30', 'soon', '2/29/2026', '11/18'].map(ORD.importDay), [null, null, null, null, null, null]);
  eq('numbers as files write them: NaN when not one, null when empty', ['1,250.50', '$4,500', '€ 12', '', '  ', 'n/a', '-3', '.5'].map(ORD.importNum).map((x) => (Number.isNaN(x) ? 'NaN' : x)),
    [1250.5, 4500, 12, null, null, 'NaN', -3, 0.5]);

  const blank = () => { const d = ORD.blank(); d.seq = 1043; d.orders['o-1'] = order({ customer: 'Ridgeline Power' }); ORD.number(d, P2); return d; };
  const ctx = (doc, extra) => Object.assign({ doc: doc, P: P2, today: D('2026-11-16'), now: 5, who: 'corey@x.com', file: 'old.csv', close: true, takeOk: () => true, deliverOk: () => true }, extra || {});
  const planOf = (doc, text, extra) => { const rs = ORD.csvParse(text).rows; return ORD.importPlan(rs, ORD.importMatch(rs[0]), ctx(doc, extra)); };
  const H = 'PO number,Customer,Customer PO,Order date,Line,Product,Quantity,Unit price,Held to,Firmness,Taken by,Delivered by,Shipped,Shipped on,Carrier,Tracking,Delivered on,Invoice,Invoiced on,Invoice amount,Paid on,Amount paid,Payment terms,Where it is';
  const TXT = [H,
    'A-1,Basin Hydrogen,BH-9,2026-03-02,2,CM-50 membrane,40,25,2026-04-01,Want,Book and deliver Q4 stack orders,Deliver Q4 customer stacks,40,2026-03-30,UPS,1Z9,,,,,,,Net 45,',
    'A-1,Basin Hydrogen,BH-9,2026-03-02,1,MDL-1,2,"93,000",2026-04-01,Want,,,2,2026-03-20,Freight,,2026-04-02,INV-1,2026-04-03,,2026-04-20,,,',
    'PO-1043,Ridgeline Power,,2026-10-27,1,MDL-1,2,93000,,,,,,,,,,,,,,,,',
    ',Ridgeline Power,RP-4471,2026-10-27,1,MDL-1,2,93000,,,,,,,,,,,,,,,,',
    'C-3,Basin Hydrogen,,2026-01-05,1,CM-50 membrane,5,25,,,,,,,,,,,,,,,,Cancelled',
    'P-1,Basin Hydrogen,,2026-01-05,1,CM-50 membrane,0,25,,,,,,,,,,,,,,,,',
    'P-2,Basin Hydrogen,,someday,1,CM-50 membrane,5,25,,,,,,,,,,,,,,,,',
    'P-3,Basin Hydrogen,,2026-01-05,1,CM-50 membrane,5,25,,,,,7,2026-01-09,,,,,,,,,,',
    'P-4,Basin Hydrogen,,2026-01-05,1,CM-50 membrane,5,25,,,,,,,,,,,,,,,,',
    'P-4,Other Co,,2026-01-05,2,CM-50 membrane,5,25,,,,,,,,,,,,,,,,',
    'PO-1050,Tamarack Energy,,2026-11-02,1,Special frame,3,500,,ASAP,Something else,,1,2026-11-10,,,,,,,,,,',
    'PO-1050,Tamarack Energy,,2026-11-02,2,CM-50 membrane,10,25,2026-12-01,,,,10,2026-12-24,,,,,,,,,,',
    'KFS-SYS-1043,Kestrel Fuel Systems,,2026-06-01,1,Tera 250 skid,1,500000,,,,,1,2026-08-01,,,,,2026-06-02,,,,,',
    'B-7,Basin Hydrogen,,2026-02-01,1,CM-50 membrane,6,25,,,,,6,2026-02-10,,,,,,,2026-03-15,,,',
    'D-8,Basin Hydrogen,,2026-02-01,1,CM-50 membrane,4,25,,,,,,2026-02-12,,,,,,,,,,'
  ].join('\n');
  const doc = blank(), plan = planOf(doc, TXT);
  eq('read: its rows, the orders to add and their lines', [plan.rows, plan.add.length, plan.lines], [15, 5, 7]);
  eq('skipped: cancelled, here already by its PO number, by its customer’s PO', plan.skipped.map((x) => [x.po, x.rows, x.why]), [
    ['PO-1043', [4], 'Already here as RID-STK-1043'], ['', [5], 'Already here as RID-STK-1043, the same customer PO'], ['C-3', [6], 'Cancelled in the file']]);
  eq('left out, with why', plan.problems.map((x) => x.why), ['Row 7 (P-1): the quantity “0” isn’t a number above 0', 'Row 8 (P-2): the order date “someday” isn’t a date', 'Row 9 (P-3): shipped 7 of 5',
    'Rows 10–11 (P-4): rows for more than one customer under one PO number']);
  eq('the orders it adds', plan.add.map((x) => [x.po, x.label, x.no, x.code, x.rows]), [
    ['A-1', 'BAS-STK-1044', 1044, 'BAS', [2, 3]], ['PO-1050', 'TAM-MEM-1050', 1050, 'TAM', [12, 13]], ['KFS-SYS-1043', 'KFS-SYS-1045', 1045, 'KFS', [14]],
    ['B-7', 'BAS-MEM-1046', 1046, '', [15]], ['D-8', 'BAS-MEM-1047', 1047, '', [16]]]);
  eq('worth a look', plan.add.map((x) => x.warnings), [[],
    ['Row 13: shipped on 2026-12-24, after today, not recorded', 'Rows 12–13 (PO-1050): taken by “Something else” isn’t an objective you may add orders for, so it has none'],
    ['Row 14 (KFS-SYS-1043): it is on a payment schedule, so its invoices and payments aren’t imported; record them on the order'],
    ['Row 15 (B-7): paid with no invoice date, so it is invoiced on the day it was paid'], []]);
  const A = plan.add[0].o, T50 = plan.add[1].o, S = plan.add[2].o, B = plan.add[3].o, D8 = plan.add[4].o;
  eq('lines in the file’s line order: a model by its id, its type, its unit; prices read', A.lines.map((l) => [l.productId, l.modelId, l.kind, l.unit, l.qty, l.unitPrice]), [['PRD-1', 'MDL-1', 'stack', 'stacks', 2, 93000], ['PRD-2', '', 'membrane', 'samples', 40, 25]]);
  eq('the order: its customer PO, dates, firmness, terms, objectives, process', [A.customerPo, A.receivedOn === D('2026-03-02'), A.shipBy === D('2026-04-01'), A.firmness, A.terms, A.salesObjectiveId, A.deliveringObjectiveId, A.processId], ['BH-9', true, true, 'want', 45, 'OBJ-S', 'OBJ-T', 'built-to-order']);
  eq('its shipments, by date, with carrier and tracking', A.shipments.map((x) => [x.on === D('2026-03-20') ? 'Mar 20' : x.on === D('2026-03-30') ? 'Mar 30' : x.on, x.lines.map((y) => y.qty), x.carrier, x.tracking]), [['Mar 20', [2], 'Freight', ''], ['Mar 30', [40], 'UPS', '1Z9']]);
  eq('its delivery, invoice (the order’s value, due on its terms) and payment', [A.acceptance && A.acceptance.on === D('2026-04-02'), A.invoice && [A.invoice.number, A.invoice.amount, A.invoice.on === D('2026-04-03'), A.invoice.dueOn === D('2026-04-03') + 45], A.payments.map((x) => [x.amount, x.on === D('2026-04-20')])], [true, ['INV-1', 187000, true, true], [[187000, true]]]);
  eq('every step done or skipped as the file has it', A.steps.map((s0) => s0.id + (s0.skipped ? ': skipped' : '')), ['po', 'agree: skipped', 'build: skipped', 'ship', 'deliver', 'invoice', 'pay']);
  eq('a custom line, ASAP, an objective not allowed', [T50.lines.map((l) => [l.productId, l.desc, !!l.custom, l.kind || '']), T50.firmness, T50.shipBy, T50.salesObjectiveId], [[['', 'Special frame', true, ''], ['PRD-2', '', false, 'membrane']], 'asap', null, '']);
  eq('a system: its process’s payment schedule', [S.processId, (S.payPlan || []).map((x) => x.share), S.invoice, S.shipments.length], ['system', [30, 60, 10], null, 1]);
  eq('paid with no invoice date: invoiced that day', [B.invoice && [B.invoice.amount, B.invoice.on === D('2026-03-15')], B.payments.length], [[150, true], 1]);
  eq('paid: the steps before it are done, on the date of the next the file has', B.steps.filter((x) => x.skipped).map((x) => x.id + ' ' + (x.skipped.on === D('2026-02-10') ? 'Feb 10' : x.skipped.on === D('2026-03-15') ? 'Mar 15' : x.skipped.on)), ['pick Feb 10', 'deliver Mar 15']);
  eq('shipped on a date with no quantity: the whole line; shipped complete, no more dates: the rest closed on its last date', D8.steps.filter((x) => x.skipped).map((x) => x.id + ' ' + (x.skipped.on === D('2026-02-12') ? 'Feb 12' : x.skipped.on) + ' ' + x.skipped.reason), ['pick', 'deliver', 'invoice', 'pay'].map((k) => k + ' Feb 12 ' + ORD.IMPORT_SKIP));
  eq('unless asked not to', planOf(doc, TXT, { close: false }).add[4].o.steps.filter((x) => x.skipped).map((x) => x.id), ['pick']);
  const tie = (type) => planOf(ORD.blank(), 'Customer,Order date,' + (type ? 'Type,' : '') + 'Product,Quantity\nX,2026-01-05,' + (type ? type + ',' : '') + 'Tera 25-30-R5,3').add[0].o.lines[0].modelId;
  eq('two models of one name: the type the file gives, else the first', [tie('Membrane'), tie('Stack'), tie('')], ['MDL-9', 'MDL-1', 'MDL-1']);
  eq('an objective this person may not add for: none', planOf(doc, TXT, { takeOk: () => false }).add[0].o.salesObjectiveId, '');
  eq('no objective is fine here, not in Sales', [ORD.validate(A, { objectives: false }), ORD.validate(Object.assign(clone(A), { salesObjectiveId: '' }))], ['', 'This order needs the objective that takes it.']);

  const added = ORD.importApply(doc, P2, plan, ctx(doc));
  eq('added: their numbers, PO numbers and the numbers in the file kept', added.map((o) => [o.no, ORD.label(o), o.importedAs || '', o.createdBy]), [
    [1044, 'BAS-STK-1044', 'A-1', 'corey@x.com'], [1050, 'TAM-MEM-1050', '', 'corey@x.com'], [1045, 'KFS-SYS-1045', 'KFS-SYS-1043', 'corey@x.com'],
    [1046, 'BAS-MEM-1046', 'B-7', 'corey@x.com'], [1047, 'BAS-MEM-1047', 'D-8', 'corey@x.com']]);
  eq('a line in each one’s history', added.map((o) => o.history.map((h) => h.what)), [
    ['Imported from old.csv as A-1, with 2 shipments, its delivery, its invoice and its payment'], ['Imported from old.csv as PO-1050, with a shipment'],
    ['Imported from old.csv as KFS-SYS-1043, with a shipment'], ['Imported from old.csv as B-7, with a shipment, its invoice and its payment'], ['Imported from old.csv as D-8, with a shipment']]);
  eq('the new customers’ codes stored; numbering moves on', [Object.keys(ORD.codes(doc)).sort().map((k) => k + ' ' + ORD.codes(doc)[k].code), doc.seq], [['basin hydrogen BAS', 'kestrel fuel systems KFS', 'ridgeline power RID', 'tamarack energy TAM'], 1050]);
  eq('the same plan again adds nothing', ORD.importApply(doc, P2, plan, ctx(doc)).length, 0);
  eq('the same file again: all here', planOf(doc, TXT).skipped.map((x) => x.why), ['Already here as BAS-STK-1044', 'Already here as RID-STK-1043', 'Already here as RID-STK-1043, the same customer PO', 'Cancelled in the file',
    'Already here as TAM-MEM-1050', 'Already here as KFS-SYS-1045', 'Already here as BAS-MEM-1046', 'Already here as BAS-MEM-1047']);

  /* two new customers whose names give one code: the second gets the next; one stored meanwhile by someone else keeps it */
  const two = ORD.blank(), p2 = planOf(two, 'Customer,Order date,Product,Quantity\nBasin Hydrogen,2026-01-05,CM-50 membrane,1\nBasil Labs,2026-01-06,CM-50 membrane,1\nZephyr Gas,2026-01-07,CM-50 membrane,1');
  eq('two new customers, one code: the second gets the next', p2.add.map((x) => x.label), ['BAS-MEM-1001', 'BSL-MEM-1002', 'ZEP-MEM-1003']);
  ORD.storeCode(two, 'Zeppelin Fuel', 'ZEP');
  ORD.importApply(two, P2, p2, ctx(two));
  eq('a code someone else took meanwhile isn’t stored twice', [ORD.codes(two)['zephyr gas'].code !== 'ZEP', ORD.codes(two)['zeppelin fuel'].code], [true, 'ZEP']);

  /* an export read back: the same orders (a line shipped in two goes reads back shipped whole on its last date) */
  const d8 = ORD.orderList(doc).find((o) => o.no === 1047), l8 = d8.lines[0].id;
  d8.shipments = [Object.assign({}, d8.shipments[0], { id: 'sh-a', on: D('2026-02-05'), lines: [{ lineId: l8, qty: 2 }] }), Object.assign({}, d8.shipments[0], { lines: [{ lineId: l8, qty: 2 }] })];
  const fx = ORD.orderList(doc).map((o) => ORD.facts(o, P2, D('2026-11-16')));
  const csv = ORD.csvText(ORD.csvRows(fx, P2, { objName: (id) => (P2.objectives.find((x) => x.id === id) || {}).statement || '' }));
  const doc2 = ORD.blank(), back = planOf(doc2, csv);
  ORD.importApply(doc2, P2, back, ctx(doc2));
  const sum = (d) => ORD.orderList(d).filter((o) => !o.cancelled).map((o) => {
    const f = ORD.facts(o, P2, D('2026-11-16')), v = ORD.view(o, { P: P2, today: D('2026-11-16'), users: USERS });
    return [o.no, o.customer, f.value, f.shippedValue, f.complete, f.completeOn, o.acceptance ? o.acceptance.on : '', o.invoice ? o.invoice.amount + '@' + o.invoice.on : '', (o.payments || []).reduce((a, x) => a + x.amount, 0), v.word].join(' ');
  }).sort();
  eq('an export read back: the same orders, the same history', [back.problems.length, sum(doc2)], [0, sum(doc)]);
  /* the technical update's columns (November 18): sizes as made in any unit, the columns matched by the names the update
     shows them by, each line's update, the finished date marking the steps done by hand, a system's site dates, and an
     export read back with it */
  const F2 = { axes: ['L', 'W'], unit: 'mm' }, FT = { axes: ['V'], unit: 'µm' }, FM = { axes: ['M'], unit: 'kg' };
  eq('sizes as made, as files write them, in the field’s unit',
    [ORD.importSizes(F2, '150 × 150 mm'), ORD.importSizes(F2, '150x150'), ORD.importSizes(F2, '150 X 150 mm'), ORD.importSizes(F2, '5 cm x 5 cm'), ORD.importSizes(F2, '5 x 5 cm'),
      ORD.importSizes(F2, '5cmx4cm'), ORD.importSizes(F2, '2 by 3 in'), ORD.importSizes(F2, '150 × 150 ± 1 mm'), ORD.importSizes(FT, '18'), ORD.importSizes(FT, '0.018 mm'),
      ORD.importSizes(FT, '18 um'), ORD.importSizes(FM, '1,400 kg'), ORD.importSizes(FM, '1.4 t'), ORD.importSizes(FM, '2,000 lb')],
    [{ L: 150, W: 150 }, { L: 150, W: 150 }, { L: 150, W: 150 }, { L: 50, W: 50 }, { L: 50, W: 50 }, { L: 50, W: 40 }, { L: 50.8, W: 76.2 }, { L: 150, W: 150 }, { V: 18 }, { V: 18 },
      { V: 18 }, { M: 1400 }, { M: 1400 }, { M: 907.18474 }]);
  eq('and what isn’t one', ['150', '150 × 150 × 2', 'about 5 by 7', '0 × 5', '5 × 5 kg', '', 'abc'].map((t) => ORD.importSizes(F2, t)), [null, null, null, null, null, null, null]);
  eq('the technical update’s columns, by the names the update shows them by; Notes stays the order’s',
    ORD.importMatch(['CCMs finished', 'Number of CCMs made', 'CCM nomenclature', 'Notes on the CCMs', 'Anode blade height', 'Thickness as built', 'Exporter reference', 'Installed', 'SAT', 'Notes', 'Stack serial numbers']),
    { notes: 9, exporterRef: 6, finishedOn: 0, installedOn: 7, siteAcceptanceOn: 8, names: 2, made: 1, 'proc:anode-blade-height-mil': 4, 'dims:thickness-as-made': 5, techNotes: 3 });
  P2.products.push({ id: 'PRD-4', name: 'Tera CCM', kind: 'ccm' });
  const TH = ['PO number', 'Customer', 'Order date', 'Product', 'Quantity', 'Shipped', 'Shipped on', 'Carrier', 'Exporter reference', 'CCMs finished', 'Number of CCMs made', 'CCM nomenclature',
    'Coating', 'Transfer press', 'Anode blade height', 'Cathode blade height (mil)', 'Membrane area as made', 'Active area as made', 'Notes on the CCMs', 'Thickness as built', 'Dimensions as made',
    'Height as built', 'Weight as built', 'Process record', 'Installed', 'SAT'];
  const TT = ORD.csvText([TH].concat([
    { 'PO number': 'T-1', Customer: 'Basin Hydrogen', 'Order date': '2026-03-02', Product: 'Tera CCM', Quantity: 100, Shipped: 100, 'Shipped on': '2026-03-20', Carrier: 'UPS', 'Exporter reference': 'EX-77',
      'CCMs finished': '2026-03-18', 'Number of CCMs made': 104, 'CCM nomenclature': 'BAS-CCM-1048-001 to -104', Coating: 'Slot die', 'Transfer press': 'Press 2', 'Anode blade height': '5.5',
      'Cathode blade height (mil)': '4', 'Membrane area as made': '100 x 100 mm', 'Active area as made': '70.7 × 70.7', 'Notes on the CCMs': 'Two pieces scrapped for streaks' },
    { 'PO number': 'T-2', Customer: 'Basin Hydrogen', 'Order date': '2026-04-01', Product: 'CM-50 membrane', Quantity: 10, Shipped: 10, 'Shipped on': '2026-04-10', 'Number of CCMs made': 10,
      'Notes on the CCMs': 'Cut from roll R12', 'Thickness as built': '0.018 mm', 'Dimensions as made': '5 cm x 5 cm' },
    { 'PO number': 'T-3', Customer: 'Kestrel Fuel Systems', 'Order date': '2026-05-01', Product: 'Tera 25-30-R5', Quantity: 2, 'CCMs finished': '2026-12-01', 'Number of CCMs made': 'two',
      'CCM nomenclature': 'STK-01, STK-02', Coating: 'Wet coat', 'Height as built': '820', 'Weight as built': '1.4 t' },
    { 'PO number': 'T-4', Customer: 'Kestrel Fuel Systems', 'Order date': '2026-05-02', Product: 'Special frame', Quantity: 3, 'CCMs finished': '2026-05-20', 'Number of CCMs made': 3,
      'Notes on the CCMs': 'Laser cut', 'Dimensions as made': 'about 5 by 7 in', 'Process record': 'One pass', Installed: '2026-06-01' },
    { 'PO number': 'T-5', Customer: 'Kestrel Fuel Systems', 'Order date': '2026-01-10', Product: 'Tera 250 skid', Quantity: 1, Shipped: 1, 'Shipped on': '2026-06-01', 'CCMs finished': '2026-05-20',
      'Number of CCMs made': 1, 'CCM nomenclature': 'SN-0001', Installed: '2026-06-20', SAT: '2026-07-02' },
    { 'PO number': 'T-6', Customer: 'Kestrel Fuel Systems', 'Order date': '2026-02-10', Product: 'Tera 250 skid', Quantity: 1, 'Membrane area as made': '10 x 10', SAT: '2026-07-02' },
    { 'PO number': 'T-7', Customer: 'Basin Hydrogen', 'Order date': '2026-06-01', Product: 'Tera CCM', Quantity: 5, 'Anode blade height': 'thin' }
  ].map((x) => TH.map((h) => (x[h] == null ? '' : x[h])))));
  const doc3 = ORD.blank(), tp = planOf(doc3, TT);
  eq('every column read; seven orders, none left out', [tp.add.length, tp.problems.length, Object.keys(ORD.importMatch(ORD.csvParse(TT).rows[0])).length], [7, 0, TH.length]);
  const lm = (i) => { const m = clone(tp.add[i].o.lines[0].made || null); if (m) { delete m.at; delete m.by; } return m; };
  eq('a CCM line’s update: names, number made, process record, both areas as made, notes; the count dated by the finished date',
    [lm(0), tp.add[0].o.made.finishedOn === D('2026-03-18'), tp.add[0].o.made.by], [{ names: 'BAS-CCM-1048-001 to -104', count: 104, proc: { coating: 'Slot die', press: 'Press 2', bladeA: 5.5, bladeC: 4 },
      dims: { membrane: { L: 100, W: 100 }, active: { L: 70.7, W: 70.7 } }, notes: 'Two pieces scrapped for streaks', log: [{ on: D('2026-03-18'), count: 104 }] }, true, 'corey@x.com']);
  eq('the finished date marks the steps done by hand before shipping; the shipment keeps its carrier and exporter ref',
    [tp.add[0].o.steps.map((s) => s.id + (s.doneOn != null ? ' ' + (s.doneOn === D('2026-03-18') ? 'Mar 18' : s.doneOn) : '') + (s.skipped ? ' skipped' : '')), tp.add[0].o.shipments.map((s) => [s.carrier, s.exporterRef])],
    [['po', 'agree skipped', 'build Mar 18', 'ship', 'deliver skipped', 'invoice skipped', 'pay skipped'], [['UPS', 'EX-77']]]);
  eq('a membrane’s sizes from other units; no finished date, so the count is dated by the day it shipped', [lm(1), tp.add[1].o.made.finishedOn],
    [{ count: 10, dims: { size: { L: 50, W: 50 }, thick: { V: 18 } }, notes: 'Cut from roll R12', log: [{ on: D('2026-04-10'), count: 10 }] }, undefined]);
  eq('a stack: tonnes to kg; what it can’t keep, and a date after today, said', [lm(2), tp.add[2].o.made, tp.add[2].warnings],
    [{ names: 'STK-01, STK-02', dims: { height: { H: 820 }, weight: { M: 1400 } } }, { at: 5, by: 'corey@x.com' },
      ['Row 4: the number made “two” isn’t a number, not recorded', 'Row 4: Coating is for CCM lines, not recorded', 'Row 4 (T-3): finished on 2026-12-01, after today, not recorded']]);
  eq('a line with no type: its dimensions in words, its process record; a step it hasn’t', [lm(3), tp.add[3].warnings],
    [{ count: 3, proc: { record: 'One pass' }, dimsText: 'about 5 by 7 in', notes: 'Laser cut', log: [{ on: D('2026-05-20'), count: 3 }] },
      ['Row 5 (T-4): its process has no Installed step, so installed on isn’t recorded']]);
  eq('a system: built and factory acceptance by the finished date; installed and site acceptance by theirs',
    tp.add[4].o.steps.map((s) => s.id + (s.doneOn != null ? ' ' + new Date(Date.UTC(2020, 0, 1) + s.doneOn * 864e5).toISOString().slice(0, 10) : '') + (s.skipped ? ' skipped' : '')),
    ['po', 'agree skipped', 'build 2026-05-20', 'fat 2026-05-20', 'ship', 'deliver skipped', 'install 2026-06-20', 'sat 2026-07-02', 'pay skipped']);
  eq('sizes another type keeps, and site acceptance with nothing shipped, said', tp.add[5].warnings,
    ['Row 7: Membrane area as made “10 x 10” is for CCM, unitized CCM and MEA lines, not recorded', 'Row 7 (T-6): site acceptance on with nothing shipped, not recorded']);
  eq('a number the process record keeps, in words, said', [tp.add[6].warnings, tp.add[6].o.lines[0].made], [['Row 8: Anode blade height, mil “thin” isn’t a number, not recorded'], undefined]);
  const added3 = ORD.importApply(doc3, P2, tp, ctx(doc3));
  eq('its history says so', added3.map((o) => o.history[0].what.replace(/^Imported from old\.csv as /, '')),
    ['T-1, with its technical update and a shipment', 'T-2, with its technical update and a shipment', 'T-3, with its technical update', 'T-4, with its technical update', 'T-5, with its technical update and a shipment', 'T-6', 'T-7']);
  const fo = clone(tp.add[0].o);
  delete fo.made;
  eq('the finished date: the update’s, else the day its last step done by hand before shipping was', [ORD.finishedOf(tp.add[0].o) === D('2026-03-18'), ORD.finishedOf(fo) === D('2026-03-18'), ORD.finishedOf(tp.add[2].o)], [true, true, null]);
  const fx3 = ORD.orderList(doc3).map((o) => ORD.facts(o, P2, D('2026-11-16'))), ex3 = ORD.csvRows(fx3, P2, {});
  eq('Export CSV writes the columns of the types exported', ex3[0].slice(ex3[0].indexOf('Finished on')),
    ['Finished on', 'Installed on', 'Site acceptance on', 'Serial numbers or names', 'Number made', 'Total blade height, mil', 'Coating', 'Transfer press', 'Anode blade height, mil', 'Cathode blade height, mil',
      'Cells per stack, as built', 'Compression', 'Control software', 'Stacks fitted', 'Process record', 'Dimensions as made', 'Thickness as made', 'Membrane area as made', 'Active area as made',
      'Height as built', 'Weight as built', 'Footprint as built', 'Shipping weight as built', 'Production notes']);
  const doc4 = ORD.blank(), back3 = planOf(doc4, ORD.csvText(ex3), { serials: false });   // as it was: no serial numbers made (November 19)
  ORD.importApply(doc4, P2, back3, ctx(doc4));
  const tsum = (d) => ORD.orderList(d).map((o) => {
    const ts = ORD.techSteps(o), m = (o.lines || []).map((l) => { const x = clone(l.made || {}); delete x.at; delete x.by; return x; });
    return JSON.stringify([o.customer, ORD.finishedOf(o), ts.install ? ts.install.doneOn : null, ts.sat ? ts.sat.doneOn : null, m, (o.shipments || []).map((s) => [s.on, s.carrier, s.tracking, s.exporterRef || ''])]);
  }).sort();
  eq('an export read back: the same technical update', [back3.problems.length, tsum(doc4)], [0, tsum(doc3)]);
  /* deleting orders (November 18): gone with their history, a line in the log, the counter kept; a deletion merges */
  const dd = ORD.blank();
  ['o-a', 'o-b', 'o-c'].forEach((id, i) => { dd.orders[id] = Object.assign(order({ customer: ['Basin Hydrogen', 'Ridgeline Power', 'Kestrel Fuel Systems'][i] }), { id: id, no: 1048 + i }); });
  ORD.number(dd, P2);
  dd.seq = 1001;   // a counter behind its numbers, as a document from before it was kept
  const before = clone(dd);
  const gone = ORD.deleteOrders(dd, ['o-c', 'o-a', 'o-a', 'nope'], { who: 'corey@x.com', now: 77, reason: ' Imported twice ' });
  const log1 = ORD.deletions(dd);
  eq('deleted: the orders named, once each; the log says who, when, why and which', [gone.map((o) => o.id), Object.keys(dd.orders), log1.length, log1[0].by, log1[0].at, log1[0].reason, log1[0].orders],
    [['o-c', 'o-a'], ['o-b'], 1, 'corey@x.com', 77, 'Imported twice', [{ id: 'o-c', label: 'KES-STK-1050', customer: 'Kestrel Fuel Systems' }, { id: 'o-a', label: 'BAS-STK-1048', customer: 'Basin Hydrogen' }]]);
  eq('the counter keeps the numbers deleted; nothing named, nothing logged', [ORD.nextNo(dd), ORD.deleteOrders(dd, ['nope'], {}).length, ORD.deletions(dd).length], [1051, 0, 1]);
  ORD.deleteOrders(dd, ['o-b'], { who: 'dana@x.com', now: 77 });
  eq('the log, newest first (the later at one time)', ORD.deletions(dd).map((x) => [x.by, x.orders.length, x.reason]), [['dana@x.com', 1, ''], ['corey@x.com', 2, 'Imported twice']]);
  const three = (b, m, t) => ORD.merge(b, m, t, MERGE.three);
  const mine = clone(before), theirs = clone(before);
  ORD.deleteOrders(mine, ['o-a'], { who: 'corey@x.com', now: 5 });
  theirs.orders['o-b'].notes = 'Call first';
  ORD.deleteOrders(theirs, ['o-c'], { who: 'dana@x.com', now: 6 });
  const mg = three(before, mine, theirs);
  eq('a deletion merges with another editor’s: both orders gone, the change kept, both lines in the log', [mg.ok, Object.keys(mg.value.orders), mg.value.orders['o-b'].notes, ORD.deletions(mg.value).map((x) => x.by)],
    [true, ['o-b'], 'Call first', ['dana@x.com', 'corey@x.com']]);
  const t2 = clone(before);
  t2.orders['o-a'].notes = 'Changed meanwhile';
  eq('deleted here, changed there: a clash, so theirs is loaded', three(before, mine, t2).ok, false);
  /* Import CSV, by customer: one of ours with a customer's code keeps its number when the customer's orders don't hold
     it, else the next, as the old form does; a file from before the renumbering reads as the same orders */
  const mk2 = (id, no, customer, productId, recd, more) => Object.assign(order({ id: id, no: no, customer: customer, receivedOn: D(recd), lines: [{ id: 'l1', productId: productId, qty: 2, unitPrice: 10 }] }), more || {});
  const bcd = blank();
  ORD.renumber(bcd, P2, { now: 6, who: 'corey@x.com' });
  const TXT2 = [H,
    'RID-STK-1043,Ridgeline Power,,2026-10-27,1,MDL-1,2,93000,,,,,,,,,,,,,,,,',
    'RID-MEM-1001,Ridgeline Power,,2026-10-28,1,MDL-1,2,93000,,,,,,,,,,,,,,,,',
    'RID-STK-1050,Ridgeline Power,,2026-10-29,1,MDL-1,1,93000,,,,,,,,,,,,,,,,',
    'PO-2001,Ridgeline Power,,2026-10-30,1,MDL-1,1,93000,,,,,,,,,,,,,,,,',
    'TAM-MEM-1005,Tamarack Energy,,2026-10-30,1,CM-50 membrane,4,25,,,,,,,,,,,,,,,,'].join('\n');
  const ip = planOf(bcd, TXT2);
  eq('import by customer: the order as it was is here already; a number held takes the next; one free is kept; the old form takes the next',
    [ORD.label(bcd.orders['o-1']), ip.skipped.map((x) => x.po + ': ' + x.why), ip.add.map((x) => x.label)],
    ['RID-STK-1001', ['RID-STK-1043: Already here as RID-STK-1001'], ['RID-STK-1002', 'RID-STK-1050', 'RID-STK-1051', 'TAM-MEM-1005']]);
  const twoH = clone(bcd);
  twoH.orders.y1 = mk2('y1', 1040, 'Ridgeline Power', 'PRD-1', '2026-11-01', { cno: 1043, ref: 'RID-STK-1043' });   // listed after the one that had it
  eq('a number one order has now and another had: said as the one that has it', planOf(twoH, [H, 'RID-STK-1043,Ridgeline Power,,2026-10-27,1,MDL-1,2,93000,,,,,,,,,,,,,,,,'].join('\n')).skipped.map((x) => x.why), ['Already here as RID-STK-1043']);
  const ia = ORD.importApply(bcd, P2, ip, ctx(bcd));
  eq('added as planned, with the file’s number where it differs', [ia.map((o) => ORD.label(o) + ' ' + o.no + ' ' + (o.importedAs || '')), ORD.numbering(bcd).customers['ridgeline power'].seq, ORD.numbering(bcd).customers['tamarack energy']],
    [['RID-STK-1002 1044 RID-MEM-1001', 'RID-STK-1050 1045 ', 'RID-STK-1051 1046 PO-2001', 'TAM-MEM-1005 1047 '], 1051, { name: 'Tamarack Energy', code: 'TAM', seq: 1005, sn: 4 }]);   // its 4 samples named (November 19)
  const ip2 = planOf(bcd, TXT2);
  eq('the same file again adds nothing', [ip2.add.length, ip2.skipped.length], [0, 5]);
  const d0 = ORD.blank();
  d0.seq = 1043;
  eq('planned elsewhere: a number an order had here is here already', ORD.importApply(bcd, P2, planOf(d0, [H, 'RID-STK-1043,Ridgeline Power,,2026-10-27,1,MDL-1,2,93000,,,,,,,,,,,,,,,,'].join('\n')), ctx(bcd)).length, 0);
  const ip3 = planOf(bcd, [H, 'RID-STK-1052,Ridgeline Power,,2026-11-02,1,MDL-1,1,93000,,,,,,,,,,,,,,,,'].join('\n'));
  bcd.orders.zz = mk2('zz', 1048, 'Ridgeline Power', 'PRD-1', '2026-11-01', { cno: 1052, ref: 'RID-MEM-1052' });   // added meanwhile
  eq('a number planned, then taken meanwhile: the next', [ip3.add.map((x) => x.label), ORD.importApply(bcd, P2, ip3, ctx(bcd)).map((o) => ORD.label(o))], [['RID-STK-1052'], ['RID-STK-1053']]);
}

/* ---------------------------------------------------------- what's ordered and PO numbers (November 13, canvas row 5) */
function numberingChecks(ORD) {
  const PK = clone(P);
  PK.products[0].kind = 'stack';
  PK.products.push({ id: 'PRD-3', name: 'HP membrane', kind: 'membrane' }, { id: 'PRD-4', name: 'Tera MEA', kind: 'mea' }, { id: 'PRD-5', name: 'Odd', kind: 'bogus' });
  /* types */
  eq('a line keeps its own type, else its product’s; an unknown type is none', [ORD.lineKind(PK, { productId: 'PRD-1' }), ORD.lineKind(PK, { productId: 'PRD-1', kind: 'mea' }), ORD.lineKind(PK, { custom: true, kind: 'ccm' }), ORD.lineKind(PK, { productId: 'PRD-2' }), ORD.lineKind(PK, { kind: 'bogus' }), ORD.lineKind(PK, { productId: 'PRD-5' })],
    ['stack', 'mea', 'ccm', '', '', '']);
  eq('an order takes its first typed line’s type', ORD.orderKind(PK, { lines: [{ productId: 'PRD-2' }, { productId: 'PRD-4' }, { productId: 'PRD-1' }] }), 'mea');
  eq('its types, each once', ORD.orderKinds(PK, { lines: [{ productId: 'PRD-1' }, { productId: 'PRD-4' }, { productId: 'PRD-1' }] }), ['stack', 'mea']);
  eq('five cards: a unitized CCM and an MEA share one', [ORD.CARDS.length, ORD.cardOf('uccm'), ORD.cardOf('mea'), ORD.cardOf('stack'), ORD.cardOf('')], [5, 'framed', 'framed', 'stack', '']);
  eq('type codes and units', ORD.KINDS.map((k) => ORD.typeCode({}, k[0]) + ' ' + ORD.KIND_UNIT[k[0]]), ['MEM samples', 'CCM pieces', 'UCC pieces', 'MEA pieces', 'STK stacks', 'SYS systems']);
  eq('a type code changed in Settings', [ORD.typeCode({ numbering: { types: { stack: 'ST' } } }, 'stack'), ORD.typeCode({ numbering: { types: { stack: '' } } }, 'stack')], ['ST', 'STK']);
  /* customer codes */
  eq('a code: the first three letters; taken, the first and the next consonants', [ORD.proposeCode('Tamarack Energy', {}), ORD.proposeCode('Ridge Hydrogen', { RID: 1 }), ORD.proposeCode('Sawtooth H2 Hub', {})], ['TAM', 'RDG', 'SAW']);
  eq('then its initials, then digits', [ORD.proposeCode('Ridge Hydrogen', { RID: 1, RDG: 1 }), ORD.proposeCode('AB', { AB: 1 }), ORD.proposeCode('3M', {})], ['RHY', 'AB2', '3M']);
  const mk = (id, no, customer, productId) => order({ id: id, no: no, customer: customer, lines: [{ id: 'l1', productId: productId, qty: 2, unitPrice: 10 }] });
  const doc = { v: 1, seq: 1051, processes: ORD.defaultProcesses(), orders: {
    a: mk('a', 1036, 'Ridgeline Power', 'PRD-1'), b: mk('b', 1041, 'Tamarack Energy', 'PRD-3'), c: mk('c', 1043, 'Ridgeline Power', 'PRD-1'),
    d: mk('d', 1045, 'Ridge Hydrogen', 'PRD-2'),       // its product has no type yet
    e: mk('e', 1047, 'tamarack  energy', 'PRD-4')      // the same customer, typed another way
  } };
  const cs = ORD.codes(doc);
  eq('every customer with orders has a code, oldest first; none stored yet', Object.keys(cs).sort().map((k) => [k, cs[k].code, cs[k].stored, cs[k].first, cs[k].n]),
    [['ridge hydrogen', 'RDG', false, 1045, 1], ['ridgeline power', 'RID', false, 1036, 2], ['tamarack energy', 'TAM', false, 1041, 2]]);
  eq('labels before numbering', ['a', 'c', 'd'].map((k) => ORD.label(doc.orders[k])), ['PO-1036', 'PO-1043', 'PO-1045']);
  eq('orders already added get the new format, their number kept, once their type is known', ORD.number(doc, PK).map((o) => o.ref), ['RID-STK-1036', 'TAM-MEM-1041', 'RID-STK-1043', 'TAM-MEA-1047']);
  eq('a product with no type yet waits', [doc.orders.d.ref || '', ORD.label(doc.orders.d)], ['', 'PO-1045']);
  eq('the codes used are stored', ORD.numbering(doc).customers, { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' }, 'tamarack energy': { name: 'Tamarack Energy', code: 'TAM' } });
  eq('numbering again changes nothing', ORD.number(doc, PK).length, 0);
  eq('labels', [ORD.label(doc.orders.c), ORD.label({ no: 1052 }), ORD.label({}), ORD.label({ no: 1052, ref: '' })], ['RID-STK-1043', 'PO-1052', 'New order', 'PO-1052']);
  eq('search finds it by the new number and the old', [ORD.findText(doc.orders.c).indexOf('rid-stk-1043') >= 0, ORD.findText(doc.orders.c).indexOf('po-1043') >= 0, ORD.findText(doc.orders.c).indexOf('rp-4471') >= 0], [true, true, true]);
  eq('a new customer is offered free letters; a customer with orders, its own', [ORD.customerCode(doc, 'Riverbend Fuel Cells'), ORD.customerCode(doc, 'Ridge Hydrogen'), ORD.customerCode(doc, 'Ridgeway Labs'), ORD.customerCode(doc, ' ')], ['RIV', 'RDG', 'RLA', '']);
  eq('a code another customer has is refused, with free letters offered', [ORD.codeProblem(doc, 'Riverbend Fuel Cells', 'rid'), ORD.codeProblem(doc, 'Ridge Hydrogen', 'RDG'), ORD.codeProblem(doc, 'Riverbend Fuel Cells', 'R'), ORD.codeProblem(doc, 'Riverbend Fuel Cells', 'RIVERBEND'), ORD.codeProblem(doc, 'Riverbend Fuel Cells', 'rb2')],
    ['Ridgeline Power has RID. Try RIV.', '', 'A customer code is 2 to 6 letters or digits.', 'A customer code is 2 to 6 letters or digits.', '']);
  eq('the PO number a new order gets: the code given, or its customer’s; none without a type', [ORD.refFor(doc, PK, { no: 1052, customer: 'Riverbend Fuel Cells', lines: [{ kind: 'ccm' }] }, 'rbf'), ORD.refFor(doc, PK, { no: 1052, customer: 'Ridgeline Power', lines: [{ productId: 'PRD-2' }, { productId: 'PRD-4' }] }), ORD.refFor(doc, PK, { no: 1052, customer: 'Ridgeline Power', lines: [{ productId: 'PRD-2' }] })],
    ['RBF-CCM-1052', 'RID-MEA-1052', '']);
  PK.products[0].kind = 'system';
  doc.numbering.customers['ridgeline power'].code = 'RPW';
  ORD.number(doc, PK);
  eq('fixed once given: a later type or code is for new orders only', [doc.orders.c.ref, ORD.refFor(doc, PK, { no: 1052, customer: 'Ridgeline Power', lines: [{ productId: 'PRD-1' }] })], ['RID-STK-1043', 'RPW-SYS-1052']);
  PK.products[0].kind = 'stack';
  /* PO numbers by customer (November 19): one count per customer, across its types; the orders already saved
     renumbered by order date, oldest first (ties by their number), from 1001, each keeping the number it had */
  const mk2 = (id, no, customer, productId, recd, more) => Object.assign(order({ id: id, no: no, customer: customer, receivedOn: D(recd), lines: [{ id: 'l1', productId: productId, qty: 2, unitPrice: 10 }] }), more || {});
  const bc = { v: 1, seq: 1050, processes: ORD.defaultProcesses(), orders: {
    a: mk2('a', 1036, 'Ridgeline Power', 'PRD-1', '2026-10-20'), b: mk2('b', 1041, 'Tamarack Energy', 'PRD-3', '2026-10-01'),
    c: mk2('c', 1043, 'Ridgeline Power', 'PRD-1', '2026-10-05'),      // older than a, numbered after it
    d: mk2('d', 1045, 'Ridge Hydrogen', 'PRD-2', '2026-10-06'),        // its product has no type yet
    e: mk2('e', 1047, 'Tamarack Energy', 'PRD-4', '2026-10-01'),       // b's day: after it, by its number
    f: mk2('f', 1050, 'Ridgeline Power', 'PRD-3', '2026-11-02')        // another type, the same count
  } };
  ORD.number(bc, PK);
  const rp = ORD.renumberPlan(bc, PK);
  eq('by customer: each customer’s orders by order date, from 1001, across its types; one waits for a type', [rp.rows.map((r) => r.from + ' ' + r.to), rp.moved, rp.kept, rp.waiting, ORD.perCustomer(bc)],
    [['RID-STK-1043 RID-STK-1001', 'RID-STK-1036 RID-STK-1002', 'RID-MEM-1050 RID-MEM-1003', 'TAM-MEM-1041 TAM-MEM-1001', 'TAM-MEA-1047 TAM-MEA-1002'], 5, 0, 1, false]);
  eq('until then, a new order counts across every customer', [ORD.custNext(bc, 'Ridgeline Power'), ORD.label(Object.assign(mk2('x', 1051, 'Ridgeline Power', 'PRD-1', '2026-11-03'), { ref: ORD.refFor(bc, PK, { no: 1051, customer: 'Ridgeline Power', lines: [{ productId: 'PRD-1' }] }) }))],
    [1001, 'RID-STK-1051']);
  const rn = ORD.renumber(bc, PK, { now: 77, who: 'corey@celadyne.com' });
  eq('renumbered: the numbers, each customer’s count, and by customer from now on', [rn, ['a', 'b', 'c', 'e', 'f'].map((k) => ORD.label(bc.orders[k]) + ' ' + bc.orders[k].cno), ORD.numbering(bc).customers['ridgeline power'].seq,
    ORD.numbering(bc).customers['tamarack energy'].seq, ORD.perCustomer(bc), bc.numbering.perCustomer],
    [{ moved: 5, kept: 0 }, ['RID-STK-1002 1002', 'TAM-MEM-1001 1001', 'RID-STK-1001 1001', 'TAM-MEA-1002 1002', 'RID-MEM-1003 1003'], 1003, 1002, true, { at: 77, by: 'corey@celadyne.com', moved: 5, kept: 0 }]);
  eq('each keeps the number it had, and says so in its history', [bc.orders.c.formerRefs, bc.orders.c.history.slice(-1).map((h) => [h.at, h.by, h.what]), bc.orders.d.ref || '', bc.orders.d.cno],
    [['RID-STK-1043'], [[77, 'corey@celadyne.com', 'Renumbered by customer: it was RID-STK-1043']], '', undefined]);
  eq('found by the number it has and the one it had: search, and a link', [ORD.findText(bc.orders.c).indexOf('rid-stk-1043') >= 0, ORD.findText(bc.orders.c).indexOf('rid-stk-1001') >= 0,
    ORD.findRef(bc, 'RID-STK-1043').id, ORD.findRef(bc, ' rid-stk-1001 ').id, ORD.findRef(bc, 'PO-1045').id, ORD.findRef(bc, 'b').id, ORD.findRef(bc, 'RID-STK-1099'), ORD.findRef(bc, '')], [true, true, 'c', 'c', 'd', 'b', null, null]);
  const lg = { v: 1, seq: 1003, processes: ORD.defaultProcesses(), numbering: { customers: { 'alpha co': { name: 'Alpha Co', code: 'ALP' }, 'alpha corp': { name: 'Alpha Corp', code: 'ALP' } } }, orders: {
    p: mk2('p', 1001, 'Alpha Co', 'PRD-3', '2026-09-01', { ref: 'ALP-MEM-1001' }), q: mk2('q', 1002, 'Alpha Corp', 'PRD-3', '2026-09-02', { ref: 'ALP-MEM-1002' }) } };
  eq('two customers with one code (from before codes were checked): different numbers; one right already is kept, no history', [ORD.renumberPlan(lg, PK).rows.map((r) => r.to), ORD.renumber(lg, PK, { now: 1 }), lg.orders.p.history.length, lg.orders.p.formerRefs],
    [['ALP-MEM-1001', 'ALP-MEM-1002'], { moved: 0, kept: 2 }, 0, undefined]);
  eq('a number one order has and another had: the one that has it', ORD.findRef({ orders: { x: { id: 'x', no: 1, ref: 'A-B-1002', formerRefs: ['A-B-1009'] }, y: { id: 'y', no: 2, ref: 'A-B-1001', formerRefs: ['A-B-1002'] } } }, 'a-b-1002').id, 'x');
  eq('renumbering again does nothing', [ORD.renumber(bc, PK, { now: 78 }), bc.orders.c.ref, ORD.renumber(null, PK), ORD.renumberPlan(null, PK).rows], [null, 'RID-STK-1001', null, []]);
  /* names that had a number follow: a tile, a gate, a key result's step */
  eq('a name with a number it had takes the one it has; another order’s, or one in a longer number, doesn’t', [ORD.renamed('RID-STK-1043 · Built and tested', bc.orders.c), ORD.renamed('Ship PO-1043 now', bc.orders.c),
    ORD.renamed('XRID-STK-1043 and RID-STK-10430', bc.orders.c), ORD.renamed('RID-STK-1036 · Shipped', bc.orders.c), ORD.renamed('RID-STK-1001 · Shipped', bc.orders.c), ORD.renamed('x', {}), ORD.renamed(null, bc.orders.c)],
    ['RID-STK-1001 · Built and tested', 'Ship RID-STK-1001 now', 'XRID-STK-1043 and RID-STK-10430', 'RID-STK-1036 · Shipped', 'RID-STK-1001 · Shipped', 'x', '']);
  /* new orders: the customer's next, whatever its type; a new customer from 1001; a type arriving later, the next then */
  bc.orders.g = mk2('g', 1051, 'Ridgeline Power', 'PRD-4', '2026-11-18');
  bc.orders.h = mk2('h', 1052, 'Riverbend Fuel Cells', 'PRD-3', '2026-11-18');
  bc.seq = 1052;
  const p2k = PK.products.find((p) => p.id === 'PRD-2');
  p2k.kind = 'ccm';
  ORD.number(bc, PK);
  eq('new orders by customer: the next across types, a new customer from 1001, an order typed later the next then', [['g', 'h', 'd'].map((k) => ORD.label(bc.orders[k])), bc.orders.d.formerRefs, ORD.custNext(bc, 'Ridgeline Power'),
    ORD.custNext(bc, 'New Co'), ORD.custNext(bc, ' '), ORD.numbering(bc).customers['riverbend fuel cells']], [['RID-MEA-1004', 'RIV-MEM-1001', 'RDG-CCM-1001'], undefined, 1005, 1001, null,
    { name: 'Riverbend Fuel Cells', code: 'RIV', seq: 1001 }]);
  delete p2k.kind;
  ORD.storeCode(bc, 'Ridgeline Power', 'RPX');
  ORD.number(bc, PK);
  eq('a code changed keeps the customer’s count, and is for new orders only', [ORD.numbering(bc).customers['ridgeline power'], ORD.label(bc.orders.a), ORD.label(bc.orders.g)],
    [{ name: 'Ridgeline Power', code: 'RPX', seq: 1004 }, 'RID-STK-1002', 'RID-MEA-1004']);
  ORD.storeCode(bc, 'Ridgeline Power', 'RID');
  bc.orders.s = mk2('s', 1053, 'Tamarack Energy', 'PRD-3', '2026-11-18', { ref: 'TAM-MEM-1053' });
  bc.seq = 1053;
  ORD.number(bc, PK);
  eq('one numbered the old way meanwhile, by a page from before, is numbered again, keeping it', [ORD.label(bc.orders.s), bc.orders.s.formerRefs, bc.orders.s.history.slice(-1)[0].what],
    ['TAM-MEM-1003', ['TAM-MEM-1053'], 'Numbered TAM-MEM-1003 by customer: it was TAM-MEM-1053']);
  bc.orders.t = mk2('t', 1054, 'Tamarack Energy', 'PRD-3', '2026-11-18', { cno: 1002 });
  bc.orders.u = mk2('u', 1055, 'Tamarack Energy', 'PRD-3', '2026-11-18', { cno: 1060 });
  bc.seq = 1055;
  ORD.number(bc, PK);
  eq('a number it holds is kept when free (one kept from a file), else the next', [ORD.label(bc.orders.t), ORD.label(bc.orders.u), ORD.numbering(bc).customers['tamarack energy'].seq], ['TAM-MEM-1004', 'TAM-MEM-1060', 1060]);
  bc.orders.v1 = mk2('v1', 1056, 'Tamarack Energy', 'PRD-3', '2026-11-18');
  bc.orders.v2 = mk2('v2', 1057, 'Tamarack Energy', 'PRD-3', '2026-11-18', { cno: 1061 });
  bc.seq = 1057;
  ORD.number(bc, PK);
  eq('a number another order holds already is passed over', [ORD.label(bc.orders.v1), ORD.label(bc.orders.v2), ORD.numbering(bc).customers['tamarack energy'].seq], ['TAM-MEM-1062', 'TAM-MEM-1061', 1062]);
  ORD.deleteOrders(bc, ['v1', 'v2'], { now: 79, who: 'x' });
  bc.numbering.customers['ridgeline power'].seq = 1001;
  ORD.deleteOrders(bc, ['g'], { now: 80, who: 'x' });
  eq('a deleted order’s number isn’t given again', [ORD.custNext(bc, 'Ridgeline Power'), ORD.numbering(bc).customers['ridgeline power'].seq, ORD.deletions(bc)[0].orders[0].label], [1005, 1004, 'RID-MEA-1004']);
  const rb = clone(bc);
  rb.numbering.customers['ridgeline power'].seq = 1000;
  rb.numbering.customers['tamarack energy'].seq = 1059;
  delete rb.numbering.customers['ridge hydrogen'];
  ORD.repair(rb);
  eq('loaded with a count below its orders’ numbers: raised', [rb.numbering.customers['ridgeline power'].seq, rb.numbering.customers['tamarack energy'].seq], [1003, 1060]);
  /* two people adding orders at once */
  const addTo = (d, id, no, cust, pid) => { d.orders[id] = mk2(id, no, cust, pid, '2026-11-19'); d.seq = no; ORD.number(d, PK); };
  const mb = clone(bc), mm = clone(bc), mt = clone(bc);
  addTo(mm, 'm1', 1056, 'Ridgeline Power', 'PRD-1');
  addTo(mt, 't1', 1056, 'Ridgeline Power', 'PRD-3');
  addTo(mt, 't2', 1057, 'Ridgeline Power', 'PRD-3');
  const mr = ORD.merge(mb, mm, mt, MERGE.three);
  eq('two people adding for one customer at once: theirs keep their numbers, this page’s takes the next and says so', [mr.ok, ['m1', 't1', 't2'].map((k) => ORD.label(mr.value.orders[k])), mr.value.orders.m1.no,
    mr.moved.map((m) => m.fromRef + ' ' + m.toRef + ' ' + m.from + ' ' + m.to), mr.value.numbering.customers['ridgeline power'].seq, mr.value.orders.m1.history.slice(-1)[0].what],
    [true, ['RID-STK-1007', 'RID-MEM-1005', 'RID-MEM-1006'], 1058, ['RID-STK-1005 RID-STK-1007 1005 1007'], 1007, 'Numbered RID-STK-1007: RID-STK-1005 was taken by an order added at the same time']);
  const db = clone(bc), dm = clone(bc), dt = clone(bc);
  addTo(dm, 'm1', 1056, 'Ridgeline Power', 'PRD-1');
  addTo(dt, 't1', 1056, 'Ridgeline Power', 'PRD-3');
  addTo(dt, 't2', 1057, 'Ridgeline Power', 'PRD-3');
  ORD.deleteOrders(dt, ['t2'], { now: 81, who: 'x' });
  const dr = ORD.merge(db, dm, dt, MERGE.three);
  eq('one they added and deleted meanwhile: its number isn’t given here', [ORD.label(dr.value.orders.m1), dr.value.numbering.customers['ridgeline power'].seq], ['RID-STK-1007', 1007]);
  const nb2 = clone(bc), nm = clone(bc), nt = clone(bc);
  addTo(nm, 'm1', 1056, 'Tamarack Energy', 'PRD-3');
  addTo(nt, 't1', 1056, 'Ridgeline Power', 'PRD-1');
  const nr = ORD.merge(nb2, nm, nt, MERGE.three);
  eq('for two customers: their own numbers kept, nothing to say; the document’s own count moves inside', [nr.ok, ORD.label(nr.value.orders.m1), ORD.label(nr.value.orders.t1), nr.moved, nr.value.orders.m1.no, nr.value.seq],
    [true, 'TAM-MEM-1063', 'RID-STK-1005', [], 1057, 1057]);
  /* dimensions, by type */
  const fM = ORD.dimsOf('membrane')[0], fS = ORD.dimsOf('stack');
  eq('dimensions in words', [ORD.dimText(fM, { L: 150, W: 150, tol: 1 }), ORD.dimText(fM, { L: 150, W: 150, tol: 1 }, true), ORD.dimText(fS[2], { M: 1400 }), ORD.dimText(fM, {}), ORD.dimText(ORD.dimsOf('mea')[2], { T: 0.55, tol: 0.03 })],
    ['150 × 150 ± 1 mm', '150 × 150 mm', '1,400 kg', '', '0.55 ± 0.03 mm']);
  eq('an area each, in cm² from mm; only where the type works one out', [ORD.dimArea(fM, { L: 150, W: 150 }), ORD.dimArea(fM, { L: 150 }), ORD.dimArea(fS[1], { L: 1, W: 1 })], [225, null, null]);
  eq('each type’s dimensions', ORD.KINDS.map((k) => ORD.dimsOf(k[0]).map((f) => f.key).join(' ')), ['size', 'membrane active', 'frame window thick', 'frame window thick', 'height footprint weight', 'footprint weight']);
  eq('a line’s dimensions in words', [ORD.specWords(PK, { productId: 'PRD-3', spec: { size: { L: 150, W: 150, tol: 1 } } }), ORD.specWords(PK, { kind: 'ccm', spec: { membrane: { L: 100, W: 100, tol: 1 }, active: { L: 70.7, W: 70.7, tol: 0.5 } } }), ORD.specWords(PK, { productId: 'PRD-2', spec: { size: { L: 1, W: 1 } } })],
    ['150 × 150 ± 1 mm', 'Membrane area 100 × 100 ± 1 mm, active area 70.7 × 70.7 ± 0.5 mm', '']);
  eq('sizes checked: all or none, numbers above 0', [ORD.sizesProblem(fM, { L: 150, W: null }), ORD.sizesProblem(fM, {}), ORD.sizesProblem(fM, { L: 150, W: 150, tol: 'x' }), ORD.sizesProblem(fM, { L: 150, W: 150 }), ORD.sizesProblem(fS[2], { M: -1 })],
    ['Dimensions of each sample needs its width, a number above 0.', '', 'Dimensions of each sample’s tolerance must be a number.', '', 'Weight needs its weight, a number above 0.']);
  /* the technical update's names */
  const om = { ref: 'TAM-MEM-1052', lines: [{ id: 'x', productId: 'PRD-3', qty: 10 }, { id: 'y', kind: 'mea', qty: 3, made: { count: 4 } }, { id: 'z', productId: 'PRD-1', qty: 1 }] };
  eq('names from the PO number, counting on from line to line; stacks keep their own series', ORD.madeNames(PK, om), { x: 'TAM-MEM-1052-01 to -10', y: 'TAM-MEM-1052-11 to -14', z: '' });
  eq('none before the order has a PO number in the new format', ORD.madeNames(PK, { lines: [{ id: 'x', productId: 'PRD-3', qty: 2 }] }), { x: '' });
  /* what was made, kept with its date (November 14, row 7): each update that changes the count adds it, dated by the
     finished date or today; a record from before the log begins it, as of the order's finished date or the day recorded */
  const nx = (o, l, c, on) => ORD.madeLogNext(o, l, c, on);
  const dOct30 = D('2026-10-30'), dNov13 = D('2026-11-13'), dNov2 = D('2026-11-02');
  eq('a first count, dated', nx({}, { id: 'a', qty: 400 }, 60, dOct30), [{ on: dOct30, count: 60 }]);
  eq('a changed count added; the same count again adds none', [nx({}, { id: 'a', made: { count: 60, log: [{ on: dOct30, count: 60 }] } }, 160, dNov13), nx({}, { id: 'a', made: { count: 60, log: [{ on: dOct30, count: 60 }] } }, 60, dNov13)],
    [[{ on: dOct30, count: 60 }, { on: dNov13, count: 160 }], [{ on: dOct30, count: 60 }]]);
  eq('a record from before the log: as of the order\'s finished date, else the day it was recorded', [nx({ made: { finishedOn: dNov2 } }, { id: 'a', made: { count: 2, at: Date.UTC(2026, 10, 5, 18) } }, 3, dNov13),
    nx({}, { id: 'a', made: { count: 2, at: Date.UTC(2026, 10, 5, 18) } }, 3, dNov13)], [[{ on: dNov2, count: 2 }, { on: dNov13, count: 3 }], [{ on: D('2026-11-05'), count: 2 }, { on: dNov13, count: 3 }]]);
  eq('a count cleared logs none made; nothing to clear, nothing logged', [nx({}, { id: 'a', made: { count: 4, log: [{ on: dOct30, count: 4 }] } }, null, dNov13), nx({}, { id: 'a' }, null, dNov13)],
    [[{ on: dOct30, count: 4 }, { on: dNov13, count: 0 }], []]);
  eq('in date order: a finished date before a count posted later', ORD.madeLog({}, { made: { log: nx({}, { id: 'a', made: { count: 60, log: [{ on: dNov13, count: 60 }] } }, 400, dOct30) } }),
    [{ on: dOct30, count: 400 }, { on: dNov13, count: 60 }]);
  eq('the log read: entries without a date or count skipped', ORD.madeLog({}, { made: { count: 9, log: [{ on: dOct30 }, { count: 3 }, { on: dNov2, count: 5 }, 'x'] } }), [{ on: dNov2, count: 5 }]);
  eq('one item, and a hundred or more', [ORD.nameRange('X', 1, 1), ORD.nameRange('X', 99, 3), ORD.nameRange('', 1, 2)], ['X-01', 'X-099 to -101', '']);
  eq('the update’s words and process record follow the type', [ORD.madeWords('membrane').done, ORD.madeWords('stack').done, ORD.madeWords('').done, ORD.procOf('membrane').map((x) => x[1]), ORD.procOf('nope').map((x) => x[0])],
    ['Samples finished', 'Factory test passed', 'Finished', ['Total blade height, mil'], ['record']]);
  /* a delivery the customer rejects (Fulfillment) */
  const od = order({ shipments: [{ id: 's', on: D('2026-12-04'), lines: [{ lineId: 'l1', qty: 2 }] }], agreement: { answer: 'agree', on: D('2026-10-28'), shipOn: D('2026-12-11'), by: 'priya@x.com' } });
  od.steps.find((s) => s.done === 'manual').doneOn = D('2026-12-01');
  od.acceptance = { on: D('2026-12-07'), name: 'Ana', condition: 'damaged', verdict: 'rejects', note: 'Two crushed' };
  const dlv = ORD.steps(od, P, USERS).find((r) => r.step.done === 'accepted');
  eq('a rejected delivery leaves Delivered open', [dlv.done, dlv.rejected, ORD.delivered(od), ORD.rejected(od)], [false, true, false, true]);
  eq('and says so', ORD.view(od, env(D('2026-12-08'))).why.filter((x) => /rejected/.test(x.text)).map((x) => [x.tone, x.text]), [['bad', 'Ridgeline Power rejected it on Dec 7']]);
  eq('its invoice isn’t due from it', ORD.steps(od, P, USERS).find((r) => r.step.done === 'invoiced').due === D('2026-12-07'), false);
  od.acceptance.verdict = 'notes';
  eq('accepted with notes: delivered', [ORD.steps(od, P, USERS).find((r) => r.step.done === 'accepted').done, ORD.steps(od, P, USERS).find((r) => r.step.done === 'invoiced').due], [true, D('2026-12-07')]);
  /* names made with the old number follow the new one (the tile and the order's workstream) */
  const o9 = order({ id: 'o-9', agreement: { answer: 'agree', on: D('2026-10-29'), shipOn: D('2026-12-11'), by: 'priya@x.com' } });
  const ex = { stageGateSets: [], stageGates: [], stageGateEdges: [], kpis: [], kpiUpdates: [], tasks: [],
    boards: [{ id: 'B1', objectiveId: 'OBJ-T', name: 'Stack builds', columns: [{ id: 'c-agr', name: 'Agreed' }, { id: 'c-shp', name: 'Shipped' }], swimlanes: [{ id: 'L1', name: 'Customer orders' }], tiles: [] }] };
  ORD.makeTracking(o9, ex, { objectiveId: 'OBJ-T', today: D('2026-10-30'), todayIso: '2026-10-30', who: 'priya@x.com', tile: { boardId: 'B1', laneId: 'L1', colId: 'c-agr' }, P: P, users: USERS });
  o9.ref = 'RID-STK-1043';
  const od9 = { v: 1, seq: 1043, processes: ORD.defaultProcesses(), orders: { 'o-9': o9 } }, docs9 = { 'EXEC-DIV-SE': ex }, key9 = () => 'EXEC-DIV-SE';
  const opt9 = (w) => ({ keyOf: key9, writable: () => w, today: D('2026-10-30'), todayIso: '2026-10-30', now: 1, who: 'priya@x.com', P: P, users: USERS });
  eq('where Execution can’t be written, names stay', [ORD.sync(od9, docs9, ORD.snap(od9, docs9, key9), opt9(false)).filter((c) => c.kind === 'renamed').length, ORD.bound(o9, ex).tile.name], [0, 'PO-1043 · Ridgeline Power']);
  const ch9 = ORD.sync(od9, docs9, ORD.snap(od9, docs9, key9), opt9(true));
  eq('given its PO number in the new format: the tile and workstream named with PO-1043 follow', [ORD.bound(o9, ex).tile.name, ORD.bound(o9, ex).set.name, ch9.filter((c) => c.kind === 'renamed').length], ['RID-STK-1043 · Ridgeline Power', 'RID-STK-1043 · Ridgeline Power', 2]);
  eq('and only once', ORD.sync(od9, docs9, ORD.snap(od9, docs9, key9), opt9(true)).filter((c) => c.kind === 'renamed').length, 0);
  specTests(ORD);
}

/* ---------------------------------------------------------- each type's spec, worked out and checked (November 13, Patch 2) */
function specTests(ORD) {
  const PK = { products: [{ id: 'S', kind: 'stack' }, { id: 'C', kind: 'ccm' }, { id: 'M', kind: 'membrane' }, { id: 'Y', kind: 'system' }, { id: 'U', kind: 'uccm' }, { id: 'E', kind: 'mea' }] };
  const keys = (kind, sp) => ORD.specFields(kind, sp || {}).map((f) => f.key);
  /* what each type asks, as drawn */
  eq('a membrane: samples, or roll goods instead', [keys('membrane').slice(0, 2), keys('membrane', { form: 'roll' }).slice(0, 4)], [['form', 'size'], ['form', 'rollW', 'rollL', 'rolls']]);
  eq('an MEA adds its layers and assembly; a unitized CCM doesn’t', [keys('mea').indexOf('gdlA') >= 0, keys('mea').indexOf('assembly') >= 0, keys('uccm').indexOf('gdlA') >= 0, ORD.specGroups('uccm', {})[0].group],
    [true, true, false, 'The CCM: what it’s for']);
  eq('the dimensions of Patch 1 are among them, recorded as made', [ORD.madeOf('membrane', {}).map((f) => f.made), ORD.madeOf('stack', {}).map((f) => f.made), ORD.madeOf('ccm', {}).map((f) => f.key)],
    [['Dimensions as made', 'Thickness as made'], ['Height as built', 'Weight as built'], ['membrane', 'active']]);
  /* worked out */
  const st = { id: 'l1', productId: 'S', kind: 'stack', qty: 2, spec: { cells: { V: 22 }, active: { V: 300 }, j: { V: 2 }, power: { V: 25 }, cellV: { V: 1.9 }, pressure: { V: 30 }, h2o2: { V: 1 }, height: { H: 820, tol: 3 }, runs: { V: 3 }, leakBar: { V: 42 } } };
  eq('a stack: rated current, hydrogen at all current to hydrogen (I·N/2F), power at the voltage limit', ORD.specCalcs(PK, st).map((x) => x.label + ': ' + x.text),
    ['Rated current: 600 A', 'Hydrogen made: 11.91 kg/day at rated current, all current to hydrogen', 'Power at the voltage limit: 25.08 kW']);
  const cc = { id: 'c1', productId: 'C', kind: 'ccm', qty: 40, spec: { membrane: { L: 100, W: 100, tol: 1 }, active: { L: 70.7, W: 70.7, tol: 0.5 }, anLoad: { V: 0.4, tol: 0.04 }, caLoad: { V: 0.3, tol: 0.03 }, reg: { V: 0.3 }, testCells: { V: 2 }, testV: { V: 1.9 }, testJ: { V: 2 } } };
  eq('a CCM: both areas, the share, the border, the membrane, the metal from the active area', ORD.specCalcs(PK, cc).map((x) => x.label + ': ' + x.text),
    ['Membrane area: 100 cm²', 'Active area: 49.98 cm², 50% of the membrane', 'Catalyst-free border: 14.65 mm a side', 'Membrane for the order: 0.4 m²', 'Anode metal: 19.99 mg each, 0.8 g in all', 'Cathode metal: 15 mg each, 0.6 g in all']);
  eq('a membrane: each sample and the order; roll goods by the roll', [ORD.specCalcs(PK, { productId: 'M', qty: 10, spec: { size: { L: 150, W: 150, tol: 1 } } }).map((x) => x.text), ORD.specCalcs(PK, { productId: 'M', qty: 1, spec: { form: 'roll', rollW: { V: 300 }, rollL: { V: 50 }, rolls: { V: 3 } } }).map((x) => x.text)],
    [['225 cm²', '0.225 m²'], ['45 m², 3 × 15 m²']]);
  eq('a system: hydrogen from power and specific energy, and the water it splits (8.94 kg a kg)', ORD.specCalcs(PK, { productId: 'Y', spec: { power: { V: 250 }, sec: { V: 52 } } }).map((x) => x.text), ['115.4 kg/day at rated power', '1.03 m³/day at least, the water split']);
  eq('a framed CCM: the window, the active area less the overlap', ORD.specCalcs(PK, { productId: 'U', spec: { active: { L: 200, W: 150, tol: 0.5 }, overlap: { V: 1.5 } } }).map((x) => x.label + ': ' + x.text),
    ['Active area: 300 cm²', 'Window: 197 × 147 mm, the active area less the overlap']);
  /* checks made from the spec */
  const sr = ORD.specReqs(PK, { lines: [st] });
  eq('a stack’s checks: each a requirement on its line, named for its line and input', sr.map((q) => [q.id, q.type, q.name, q.lineIds, q.fromSpec.key]), [
    ['rs-l1-runs', 'samples', 'Factory test runs', ['l1'], 'runs'], ['rs-l1-power', 'kpi', 'Stack power at rated current', ['l1'], 'power'], ['rs-l1-cellV', 'kpi', 'Cell voltage at 2 A/cm²', ['l1'], 'cellV'],
    ['rs-l1-pressure', 'kpi', 'H₂ outlet pressure', ['l1'], 'pressure'], ['rs-l1-h2o2', 'kpi', 'H₂ in O₂ at rated current', ['l1'], 'h2o2'], ['rs-l1-height', 'dim', 'Stack height', ['l1'], 'height'],
    ['rs-l1-leak', 'passfail', 'Leak test at 42 bar', ['l1'], 'leak'], ['rs-l1-fat', 'doc', 'Factory test report', ['l1'], 'fat']]);
  eq('their targets: the least power and the most voltage over the factory test runs; the latest pressure', sr.filter((q) => q.type === 'kpi').map((q) => [q.direction, q.target, q.unit, q.targetType, q.statistic || '', q.sampleId]), [
    ['up', 25, 'kW', 'statistical', 'min', 'rs-l1-runs'], ['down', 1.9, 'V', 'statistical', 'max', 'rs-l1-runs'], ['up', 30, 'bar', 'demonstration', '', ''], ['down', 1, '%', 'statistical', 'max', 'rs-l1-runs']]);
  eq('valid as typed requirements are', ORD.validate(order({ lines: [st], requirements: sr })), '');
  const off = Object.assign({}, st, { unchecked: ['runs', 'leak'] });
  eq('unticked: left out; one read on the runs reads every stack instead', [ORD.specReqs(PK, { lines: [off] }).map((q) => q.fromSpec.key), ORD.specReqs(PK, { lines: [off] }).find((q) => q.fromSpec.key === 'power').sampleId], [['power', 'cellV', 'pressure', 'h2o2', 'height', 'fat'], '']);
  const ccr = ORD.specReqs(PK, { lines: [cc] });
  eq('a CCM: loadings within their tolerance, both areas with their area, registration at most, test cells read on their own count', ccr.map((q) => [q.name, q.type === 'kpi' ? q.target : q.type === 'dim' ? (q.calc || q.limit) : q.type === 'samples' ? q.count : '', q.sampleId || '']), [
    ['Anode loading', { lo: 0.36, hi: 0.44 }, ''], ['Cathode loading', { lo: 0.27, hi: 0.33 }, ''], ['Membrane area', { A: 'cm²' }, ''], ['Active area', { A: 'cm²' }, ''], ['Anode to cathode registration', 0.3, ''],
    ['No pinholes, cracks or bare spots', '', ''], ['Test cells', 2, ''], ['Cell voltage at 2 A/cm²', 1.9, 'rs-c1-testCells'], ['Certificate of analysis, with loading maps', '', '']]);
  eq('a loading without its tolerance: at least it', ORD.specReqs(PK, { lines: [{ id: 'x', productId: 'C', spec: { anLoad: { V: 0.4 } } }] }).filter((q) => q.name === 'Anode loading').map((q) => [q.direction, q.target]), [['up', 0.4]]);
  eq('a size needs its tolerance to be checked', ORD.specReqs(PK, { lines: [{ id: 'x', productId: 'M', spec: { thick: { V: 12 }, size: { L: 150, W: 150, tol: 1 } } }] }).map((q) => q.name), ['Dimensions', 'Certificate of analysis']);
  eq('an MEA: its frame, bonded thickness, contact resistance and drawing; a unitized CCM neither the resistance nor “bonded”', [
    ORD.specReqs(PK, { lines: [{ id: 'e', productId: 'E', spec: { frame: { L: 260, W: 210, tol: 0.3 }, thick: { T: 0.55, tol: 0.03 }, contactR: { V: 10 }, drawing: 'RP-MEA-300 rev C' } }] }).map((q) => q.name),
    ORD.specReqs(PK, { lines: [{ id: 'u', productId: 'U', spec: { thick: { T: 0.4, tol: 0.03 }, contactR: { V: 10 } } }] }).map((q) => q.name)], [
    ['No pinholes, cracks or bare spots', 'Frame outer size', 'Frame seal leak test', 'MEA thickness, bonded', 'Contact resistance, anode layer', 'Drawing RP-MEA-300 rev C, signed off', 'Certificate of analysis'],
    ['No pinholes, cracks or bare spots', 'Frame seal leak test', 'Thickness', 'Certificate of analysis']]);
  eq('a system: production at least what the power and specific energy give, purity, pressure, the codes ticked', ORD.specReqs(PK, { lines: [{ id: 'y', productId: 'Y', spec: { power: { V: 250 }, sec: { V: 51 }, purity: { V: 99.999 }, dPressure: { V: 30 }, ul: true, ce: false, nfpa2: true } }] }).map((q) => q.name + (q.target != null ? ' ' + q.target : '')),
    ['H₂ production at rated power 117', 'Specific energy at rated power 51', 'H₂ purity 99.999', 'Delivery pressure 30', 'Factory acceptance test', 'P&ID, electrical drawings and O&M manual', 'Certificates: NFPA 2, UL or CSA listing']);
  eq('with the ones typed in after them', ORD.withSpecReqs(PK, { lines: [{ id: 'm', productId: 'M', spec: {} }], requirements: [{ id: 'r9', type: 'doc', name: 'Old', fromSpec: { lineId: 'm', key: 'old' } }, { id: 'r1', type: 'doc', name: 'Typed' }] }).map((q) => q.id), ['rs-m-coa', 'r1']);
  /* a change reopens agreement by what it changes (November 19): the checks its spec makes that the stored order was
     missing (imported, or saved before the spec made them) don't */
  const imp = { lines: [{ id: 'm', productId: 'M', qty: 2, spec: {} }], requirements: [{ id: 'r1', type: 'doc', name: 'Typed' }], customerPo: '' };
  const imp2 = Object.assign(clone(imp), { customerPo: 'X-1', requirements: ORD.withSpecReqs(PK, imp) });
  eq('the checks saved with a new PO number: a change without the catalog, none with it', [ORD.reopens(imp, imp2), ORD.reopens(imp, imp2, PK)], [true, false]);
  eq('with it, a check unticked, one typed in, or a quantity still reopens', [
    ORD.reopens(imp, Object.assign(clone(imp2), { lines: [Object.assign({}, imp.lines[0], { unchecked: ['coa'] })], requirements: imp.requirements }), PK),
    ORD.reopens(imp, Object.assign(clone(imp2), { requirements: imp2.requirements.concat([{ id: 'r2', type: 'doc', name: 'More' }]) }), PK),
    ORD.reopens(imp, Object.assign(clone(imp2), { lines: [Object.assign({}, imp.lines[0], { qty: 3 })] }), PK)], [true, true, true]);
  /* Technical agreement on a From stock order: what was asked beyond the catalog */
  const fs = (extra) => { const procs = ORD.defaultProcesses(); return order(Object.assign({ processId: 'from-stock', processName: 'From stock', steps: clone(procs['from-stock'].steps), requirements: [] }, extra)); };
  const agreeSkipped = (o) => ORD.steps(o, P, USERS).find((r) => r.step.done === 'answer').skipped;
  eq('checks from the spec alone: skipped; one typed in, or a spec value off the catalog: asked', [
    agreeSkipped(fs({ requirements: sr })), agreeSkipped(fs({ requirements: sr.concat([{ id: 'r1', type: 'doc', name: 'Their report' }]) })), agreeSkipped(fs({ requirements: sr, offCatalog: true })), ORD.needsAgreement(fs({}))],
    [true, false, false, false]);
  /* words */
  eq('in words: a line per group, the Orders tab’s few words, how it ships', [ORD.specLines(PK, st).map((x) => x.group + ': ' + x.text), ORD.headline(PK, st), ORD.shipsLines(PK, Object.assign({}, st, { ships: { preserve: 'wet' } })), ORD.shipsLines(PK, Object.assign({}, st, { ships: { indicators: false } }))],
    [['Rating: 22 cells; Active area 300 cm²; Current density 2 A/cm²; Rated power 25 kW; Cell voltage at rated current at most 1.9 V; H₂ outlet pressure 30 bar; H₂ in O₂ at rated current at most 1 %', 'Dimensions: Height 820 ± 3 mm', 'Factory test: 3 runs per stack; Leak test at 42 bar'],
      '22 cells · 300 cm² · 30 bar', ['Wet, DI water', 'Crated with shock and tilt indicators'], []]);
  eq('a choice whose button won’t do alone says it in full; one that will, as its button', ['pmode', 'witness', 'mount', 'build'].map((k) => ORD.fieldText(ORD.fieldOf(k === 'build' ? 'membrane' : 'stack', k), { pmode: 'bal', witness: 'no', mount: 'side', build: 'plain' })),
    ['Balanced pressure', 'Not witnessed', 'Mounted on its side', 'Not reinforced']);
  eq('what the boards mark needed and isn’t given yet', [ORD.specMissing(PK, { productId: 'S', spec: { cells: { V: 22 } } }), ORD.specMissing(PK, { productId: 'M', spec: { form: 'roll', rollW: { V: 300 } } })],
    [['Active area', 'Current density', 'Rated power', 'H₂ outlet pressure'], ['Length per roll', 'Rolls', 'Thickness', 'What it’s for']]);
  eq('values checked: numbers above 0 (a dew point any number), choices among their own', [
    ORD.specProblem(PK, { productId: 'S', spec: { cells: { V: 0 } } }), ORD.specProblem(PK, { productId: 'S', spec: { pmode: 'odd' } }), ORD.specProblem(PK, { productId: 'Y', spec: { dew: { V: -60 } } }), ORD.specProblem(PK, { productId: 'Y', spec: { dew: { V: 'x' } } }), ORD.specProblem(PK, { productId: 'S', ships: { preserve: 'frozen' } })],
    ['Cells must be a number above 0.', 'Pressure isn’t one of its choices.', '', 'Dew point must be a number.', 'Preserved isn’t one of its choices.']);
  eq('saving checks them', ORD.validate(order({ lines: [{ id: 'l1', productId: 'PRD-1', kind: 'stack', qty: 2, unitPrice: 1, spec: { cells: { V: -1 } } }] })), 'Line 1: Cells must be a number above 0.');
  planTests(ORD);
}

/* ---------------------------------------------------------- payment schedules and a system's site steps (Patch 3, board 5.6) */
function planTests(ORD) {
  const procs = ORD.defaultProcesses();
  const sys = (extra) => order(Object.assign({ id: 'o-s', no: 1055, customer: 'Sawtooth H2 Hub', receivedOn: D('2026-11-19'), shipBy: D('2027-03-12'), firmness: 'tentative', terms: 30,
    lines: [{ id: 'ls', productId: 'PRD-3', qty: 1, unitPrice: 690000, unit: 'systems' }], requirements: [], processId: 'system', processName: 'System with site acceptance',
    steps: clone(procs.system.steps), payPlan: ORD.planFor(procs.system, procs.system.steps) }, extra || {}));
  const o = sys();
  const due = (x) => ORD.steps(x, P, USERS).map((r) => W(r.due) + ' ' + ORD.dayWords(r.due));
  eq('a system order’s dates, as board 5.6 draws them: built and factory acceptance before shipping, installed and site acceptance after receipt, paid 30 days after the last invoice',
    due(o), ['Thu Nov 19', 'Mon Nov 23', 'Fri Feb 26', 'Fri Mar 5', 'Fri Mar 12', 'Wed Mar 17', 'Fri Mar 26', 'Fri Apr 2', 'Sun May 2']);
  eq('its schedule, from the process: names from their steps, 30/60/10 of $690,000', ORD.invoices(o).map((x) => [x.id, x.name, x.share, x.amount, x.ready, x.invoiced]),
    [['m-po', 'With the order', 30, 207000, true, false], ['m-ship', 'On shipping', 60, 414000, false, false], ['m-sat', 'Site acceptance', 10, 69000, false, false]]);
  eq('each planned for its step’s date, due on its terms', ORD.invoices(o).map((x) => ORD.dayWords(x.plannedOn) + ' → ' + ORD.dayWords(x.plannedDue)), ['Nov 19 → Dec 19', 'Mar 12 → Apr 11', 'Apr 2 → May 2']);
  const odd = sys({ lines: [{ id: 'ls', qty: 1, unitPrice: 1000.01 }], payPlan: [{ id: 'a', share: 33.33, at: 'po' }, { id: 'b', share: 33.33, at: 'ship' }, { id: 'c', share: 33.34, at: 'sat' }] });
  eq('to the cent; the last takes what is left, so they add up to the value', ORD.invoices(odd).map((x) => x.amount), [333.3, 333.3, 333.41]);
  eq('a process’s schedule needs its steps and 100%', [ORD.planFor(procs.system, procs['built-to-order'].steps), ORD.planFor({ pay: [{ id: 'x', share: 50, at: 'po' }] }, procs.system.steps), ORD.planFor(procs['built-to-order'], procs['built-to-order'].steps)], [[], [], []]);
  eq('no schedule: the one invoice, as before', [ORD.hasPlan(order()), ORD.invoices(order()), ORD.invoices(order({ invoice: { number: 'INV-9', amount: 186000, on: D('2026-12-01'), dueOn: D('2026-12-31') }, payments: [{ id: 'p', on: D('2026-12-20'), amount: 186000 }] })).map((x) => [x.id, x.balance, ORD.dayWords(x.paidOn)])],
    [false, [], [['inv', 0, 'Dec 20']]]);
  /* Sam is asked for each invoice once its step is done, and for its payment once due within 2 working days */
  const sam = (x, today) => ORD.needs({ orders: { a: x } }, 'sam@x.com', env(today)).map((n) => n.kind + ':' + (n.mid || ''));
  eq('the deposit’s invoice, as soon as the order is added', sam(o, D('2026-11-20')), ['invoice:m-po']);
  const inv1 = { number: 'INV-1', amount: 207000, on: D('2026-11-19'), dueOn: D('2026-12-19'), by: 'sam@x.com' };
  const sent1 = sys();
  sent1.payPlan[0].invoice = clone(inv1);
  eq('sent: the order owes it; Paid isn’t done', [ORD.balance(sent1), ORD.steps(sent1, P, USERS).find((r) => r.id === 'pay').done, sam(sent1, D('2026-12-01'))], [207000, false, []]);
  eq('its payment, once due within 2 working days', sam(sent1, D('2026-12-17')), ['pay:m-po']);
  const v1 = ORD.view(sent1, env(D('2026-12-21')));
  ok(v1.why.some((w) => w.tone === 'warn' && w.text === 'Invoice INV-1 was due Dec 19'), 'overdue while the order is on another step: at risk, said so');
  /* payments: each pays its own invoice, then the oldest open; a payment naming none, the oldest */
  const paying = sys({ shipments: [{ id: 'sh', on: D('2027-03-12'), lines: [{ lineId: 'ls', qty: 1 }], by: 'toru@x.com' }], acceptance: { on: D('2027-03-16'), by: 'sam@x.com', verdict: 'accepts' } });
  paying.payPlan[0].invoice = clone(inv1);
  paying.payPlan[1].invoice = { number: 'INV-2', amount: 414000, on: D('2027-03-12'), dueOn: D('2027-04-11'), by: 'sam@x.com' };
  paying.payments = [{ id: 'p1', on: D('2026-12-10'), amount: 100000, invoiceId: 'm-po' }, { id: 'p2', on: D('2026-12-18'), amount: 107000 }];
  eq('the deposit paid in two: covered the day the second came', ORD.invoices(paying).map((x) => [x.id, x.paid, x.balance, x.paidOn == null ? null : ORD.dayWords(x.paidOn)]),
    [['m-po', 207000, 0, 'Dec 18'], ['m-ship', 0, 414000, null], ['m-sat', 0, null, null]]);
  {
    const named = sys();
    named.payPlan[0].invoice = clone(inv1);
    named.payPlan[1].invoice = { number: 'INV-2', amount: 414000, on: D('2027-03-12'), dueOn: D('2027-04-11') };
    named.payments = [{ id: 'q', on: D('2027-03-20'), amount: 414000, invoiceId: 'm-ship' }];
    eq('a payment naming the second invoice pays it, though the first is still open', ORD.invoices(named).map((x) => x.balance), [207000, 0, null]);
    const less = sys();
    less.payPlan[0].invoice = Object.assign(clone(inv1), { amount: 200000 });
    eq('an invoice sent for less: the last not sent takes what is left', ORD.invoices(less).map((x) => x.amount), [200000, 414000, 76000]);
  }
  eq('ready once shipped: Sam is asked for the second; the third waits for site acceptance', [ORD.invoices(paying).map((x) => x.ready), sam(sys({ shipments: paying.shipments }), D('2027-03-15'))], [[true, true, false], ['invoice:m-po', 'invoice:m-ship']]);
  paying.steps.find((s) => s.id === 'install').doneOn = D('2027-03-26');
  paying.steps.find((s) => s.id === 'sat').doneOn = D('2027-04-02');
  paying.payPlan[2].invoice = { number: 'INV-3', amount: 69000, on: D('2027-04-02'), dueOn: D('2027-05-07'), by: 'sam@x.com' };   // its own terms, Net 35
  paying.payments.push({ id: 'p3', on: D('2027-04-20'), amount: 415000, invoiceId: 'm-ship' }, { id: 'p4', on: null, amount: 68000 });
  eq('one over its own invoice pays the next open one; one without a date waits', ORD.invoices(paying).map((x) => [x.paid, x.balance, x.paidOn == null ? null : ORD.dayWords(x.paidOn)]),
    [[207000, 0, 'Dec 18'], [414000, 0, 'Apr 20'], [1000, 68000, null]]);
  const payRow = (x) => ORD.steps(x, P, USERS).find((r) => r.id === 'pay');
  eq('Paid: not until every invoice is; due on the last invoice’s due date once all are sent', [payRow(paying).done, ORD.dayWords(payRow(paying).due), ORD.balance(paying)], [false, 'May 7', 68000]);
  paying.payments[3].on = D('2027-05-01');
  eq('paid in full: done the day the last was covered', [payRow(paying).done, ORD.dayWords(payRow(paying).on), ORD.balance(paying), ORD.isClosed(paying)], [true, 'May 1', 0, false]);
  paying.agreement = { answer: 'agree', on: D('2026-11-23'), shipOn: D('2027-03-12'), by: 'priya@x.com' };
  paying.steps.find((s) => s.id === 'build').doneOn = D('2027-02-26');
  paying.steps.find((s) => s.id === 'fat').doneOn = D('2027-03-05');
  eq('every step done, the payments last: closed', [ORD.isClosed(paying), ORD.view(paying, env(D('2027-05-03'))).word], [true, 'Done']);
  /* a schedule on Built to order: its Invoiced step is done once every milestone’s invoice is */
  const bto = order({ payPlan: [{ id: 'a', share: 50, at: 'po' }, { id: 'b', share: 50, at: 'ship' }] });
  const invRow = (x) => ORD.steps(x, P, USERS).find((r) => r.step.done === 'invoiced');
  bto.payPlan[0].invoice = { number: 'A', amount: 93000, on: D('2026-10-28'), dueOn: D('2026-11-27') };
  eq('Invoiced on Built to order: one of two sent, not yet', [invRow(bto).done, invRow(bto).partial], [false, true]);
  bto.payPlan[1].invoice = { number: 'B', amount: 93000, on: D('2026-12-11'), dueOn: D('2027-01-10') };
  eq('both sent: done with the last', [invRow(bto).done, ORD.dayWords(invRow(bto).on)], [true, 'Dec 11']);
  {
    const at = order({ payPlan: [{ id: 'a', share: 50, at: 'po' }, { id: 'b', share: 50, at: 'ship' }], agreement: { answer: 'agree', on: D('2026-10-28'), shipOn: D('2026-12-11'), by: 'priya@x.com' },
      shipments: [{ id: 's', on: D('2026-12-10'), lines: [{ lineId: 'l1', qty: 2 }] }], acceptance: { on: D('2026-12-14'), verdict: 'accepts' } });
    at.steps.find((s) => s.done === 'manual').doneOn = D('2026-12-04');
    at.payPlan[0].invoice = { number: 'A', amount: 93000, on: D('2026-10-28'), dueOn: D('2026-11-27') };
    at.payments = [{ id: 'p', on: D('2026-11-20'), amount: 93000 }];
    eq('at its Invoiced step, Sam is asked for the milestone left, once', [ORD.view(at, env(D('2026-12-15'))).curRow.step.done, ORD.needs({ orders: { a: at } }, 'sam@x.com', env(D('2026-12-15'))).map((n) => n.kind + ':' + (n.mid || ''))], ['invoiced', ['invoice:b']]);
  }
  eq('no Invoiced or Paid need from a schedule’s order on Built to order beyond its milestones', ORD.needs({ orders: { a: bto } }, 'sam@x.com', env(D('2027-01-08'))).map((n) => n.kind + ':' + (n.mid || '')), ['pay:a', 'pay:b']);
  /* checked on saving */
  const plan = (ms) => ORD.planProblem(sys({ payPlan: ms }));
  eq('a schedule: shares above 0 adding up to 100%, each on its own step of the order, before Invoiced and Paid', [
    plan([{ id: 'a', share: 30, at: 'po' }, { id: 'b', share: 60, at: 'ship' }]), plan([{ id: 'a', share: 50, at: 'po' }, { id: 'b', share: 50, at: 'po' }]),
    plan([{ id: 'a', share: 100, at: 'pay' }]), plan([{ id: 'a', share: 50, at: 'po' }, { id: 'b', share: 50, at: 'zz' }]), plan([{ id: 'a', share: 0, at: 'po' }, { id: 'b', share: 100, at: 'ship' }]),
    plan([{ id: 'a', share: 100, at: 'sat' }]), ORD.validate(sys({ payPlan: [{ id: 'a', share: 90, at: 'po' }] })), plan([]), ORD.planProblem(order()),
    ORD.planProblem(order({ payPlan: [{ id: 'a', share: 100, at: 'po' }], invoice: { number: 'X', amount: 1, on: D('2026-11-01'), dueOn: D('2026-12-01') } }))],
    ['The milestones add up to 90%; they must add up to 100%.', 'Two milestones are invoiced with the order: join them into one.', 'Milestone 1: Paid can’t send an invoice; pick an earlier step.',
      'Milestone 2 needs the step that sends its invoice.', 'Milestone 1 needs a share above 0%.', '', 'The milestones add up to 90%; they must add up to 100%.',
      'Its process sends its invoices by a payment schedule: give it at least one milestone.', '', 'Its invoice is recorded already: it can’t be split into milestones now.']);
  eq('the steps a milestone can be on: all but Invoiced and Paid', [ORD.msSteps(procs.system.steps).map((s) => s.id), ORD.msSteps(procs['built-to-order'].steps).map((s) => s.id)],
    [['po', 'agree', 'build', 'fat', 'ship', 'deliver', 'install', 'sat'], ['po', 'agree', 'build', 'ship', 'deliver']]);
  /* the schedule is money, not the build: it reopens nothing; two invoices sent at once both stay */
  ok(!ORD.reopens(o, Object.assign(clone(o), { payPlan: [{ id: 'm-po', share: 50, at: 'po' }, { id: 'm-ship', share: 50, at: 'ship' }] })), 'a changed schedule doesn’t reopen agreement');
  {
    const base = { v: 1, seq: 1055, processes: procs, orders: { 'o-s': sys() } }, mine = clone(base), theirs = clone(base);
    mine.orders['o-s'].payPlan[0].invoice = clone(inv1);
    theirs.orders['o-s'].payPlan[1].invoice = { number: 'INV-2', amount: 414000, on: D('2027-03-12'), dueOn: D('2027-04-11') };
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('merged: each milestone’s invoice, from either side', [r.ok, r.value.orders['o-s'].payPlan.map((m) => m.invoice ? m.invoice.number : '')], [true, ['INV-1', 'INV-2', '']]);
  }
  /* tracked: a gate per technical step; Factory acceptance carries the requirements */
  eq('the gates: Factory acceptance carries the targets; installed and site acceptance passed by hand', ORD.trackGates(o, P, USERS).map((g) => g.stepId + ':' + g.passes),
    ['agree:answer', 'build:manual', 'fat:targets', 'ship:shipped', 'install:manual', 'sat:manual']);
  eq('without a rule saved, its targets go on Factory acceptance', ORD.normRule(null, o.steps).targetsAt, 'fat');
  eq('one of them in the singular: 1 system, 2 systems; a unit typed in stays as typed', [ORD.qtyText(1, 'systems'), ORD.qtyText(2, 'systems'), ORD.qtyText(1, 'samples'), ORD.qtyText(1, 'kg'), ORD.qtyText(1.5, 'stacks'), ORD.qtyText(1, '%'), ORD.qtyText(1, 'constructor')],
    ['1 system', '2 systems', '1 sample', '1 kg', '1.5 stacks', '1%', '1 constructor']);
  /* its targets met, Factory acceptance's gate passes: Built is done with it, as one date marks both in the technical
     update, and Built's gate follows; a step done already keeps its date; it never reaches past a step not done by hand */
  {
    const so = sys({ agreement: { answer: 'agree', on: D('2026-11-20'), shipOn: D('2027-03-12'), by: 'toru@x.com' }, deliveringObjectiveId: 'OBJ-T' });
    const sdoc = { stageGateSets: [], stageGates: [], stageGateEdges: [], kpis: [], kpiUpdates: [], tasks: [], boards: [] };
    ORD.makeTracking(so, sdoc, { objectiveId: 'OBJ-T', today: D('2026-11-20'), todayIso: '2026-11-20', who: 'toru@x.com', tile: null, P: P, users: USERS });
    const sb = ORD.bound(so, sdoc), keyOf = (id) => (id === 'OBJ-T' ? 'EXEC-DIV-SE' : 'x'), sdocs = { 'EXEC-DIV-SE': sdoc };
    const sOrders = { v: 1, seq: 1055, processes: procs, orders: { 'o-s': so } };
    const sopt = (canExec, today) => ({ keyOf: keyOf, writable: () => canExec !== false, today: today, todayIso: '', now: 77, who: 'toru@x.com', P: P, users: USERS });
    const st = (id) => so.steps.find((x) => x.id === id);
    const kinds = (ch) => ch.map((c) => c.kind + ':' + c.step);
    let before = ORD.snap(sOrders, sdocs, keyOf);
    sb.gateOf.fat.actualDate = D('2027-03-05'); sb.gateOf.fat.completionMethod = 'auto';
    eq('Factory acceptance passes its gate: Built is done with it, on its date, and Built’s gate follows', [kinds(ORD.sync(sOrders, sdocs, before, sopt(true, D('2027-03-05')))), st('build').doneOn, st('build').via, st('build').doneBy, sb.gateOf.build.actualDate, so.history.slice(-2).map((h) => h.what)],
      [['marked:Factory acceptance', 'marked:Built', 'passed:Built'], D('2027-03-05'), 'gate', 'toru@x.com', D('2027-03-05'), ['Marked Factory acceptance done: its gate passed', 'Marked Built done with Factory acceptance: its gate passed']]);
    eq('a second sync changes nothing', ORD.sync(sOrders, sdocs, ORD.snap(sOrders, sdocs, keyOf), sopt(true, D('2027-03-05'))), []);
    /* passed in a page that can't write Execution (Sales): both steps marked; Built's gate waits for Execution */
    ['build', 'fat'].forEach((id) => { ['doneOn', 'doneAt', 'doneBy', 'via'].forEach((k) => { delete st(id)[k]; }); });
    sb.gateOf.build.actualDate = null; sb.gateOf.build.status = 'pending';
    before = ORD.snap(sOrders, sdocs, keyOf);
    eq('from Sales: both marked, Built’s gate not yet', [kinds(ORD.sync(sOrders, sdocs, null, sopt(false, D('2027-03-06')))), st('build').doneOn, st('build').doneBy, sb.gateOf.build.actualDate], [['marked:Factory acceptance', 'marked:Built'], D('2027-03-05'), '', null]);
    eq('the next change in Execution passes it', kinds(ORD.sync(sOrders, sdocs, ORD.snap(sOrders, sdocs, keyOf), sopt(true, D('2027-03-06')))), ['passed:Built']);
    /* Built done already: it keeps its date */
    ['fat'].forEach((id) => { ['doneOn', 'doneAt', 'doneBy', 'via'].forEach((k) => { delete st(id)[k]; }); });
    st('build').doneOn = D('2027-02-26');
    sb.gateOf.fat.actualDate = null; sb.gateOf.fat.status = 'pending';
    ORD.sync(sOrders, sdocs, null, sopt(true, D('2027-03-06')));
    before = ORD.snap(sOrders, sdocs, keyOf);
    sb.gateOf.fat.actualDate = D('2027-03-06');
    eq('Built done Feb 26: only Factory acceptance is marked', [kinds(ORD.sync(sOrders, sdocs, before, sopt(true, D('2027-03-06')))), st('build').doneOn], [['marked:Factory acceptance'], D('2027-02-26')]);
    /* both gates passed in one change: each step on its own gate's date */
    ['build', 'fat'].forEach((id) => { ['doneOn', 'doneAt', 'doneBy', 'via'].forEach((k) => { delete st(id)[k]; }); });
    sb.gateOf.build.actualDate = null; sb.gateOf.fat.actualDate = null;
    ORD.sync(sOrders, sdocs, null, sopt(true, D('2027-03-06')));
    before = ORD.snap(sOrders, sdocs, keyOf);
    sb.gateOf.build.actualDate = D('2027-03-01'); sb.gateOf.fat.actualDate = D('2027-03-06');
    eq('both gates passed at once: each step on its own gate’s date', [kinds(ORD.sync(sOrders, sdocs, before, sopt(true, D('2027-03-06')))), st('build').doneOn, st('fat').doneOn, so.history.filter((h) => /^Marked Built/.test(h.what)).length],
      [['marked:Built', 'marked:Factory acceptance'], D('2027-03-01'), D('2027-03-06'), 3]);
    /* site acceptance passed in Stage-gates: Installed with it, never the receipt at site, which is Sales' */
    before = ORD.snap(sOrders, sdocs, keyOf);
    sb.gateOf.sat.actualDate = D('2027-04-01');
    eq('Site acceptance passes its gate: Installed with it; Received at site stays Sales’', [kinds(ORD.sync(sOrders, sdocs, before, sopt(true, D('2027-04-01')))), st('install').doneOn, st('deliver').doneOn, so.acceptance],
      [['marked:Site acceptance', 'marked:Installed', 'passed:Installed'], D('2027-04-01'), undefined, undefined]);
  }
}

/* ---------------------------------------------------------- merge: two editors save at once */
function mergeChecks() {
  const base = { v: 1, seq: 1043, processes: ORD.defaultProcesses(), orders: { a: order({ id: 'a', no: 1043 }) } };
  /* both add an order: both kept, this page's new one renumbered */
  {
    const mine = clone(base), theirs = clone(base);
    mine.orders.m = order({ id: 'm', no: 1044, customer: 'Mine Co' }); mine.seq = 1044;
    theirs.orders.t = order({ id: 't', no: 1044, customer: 'Theirs Co' }); theirs.seq = 1044;
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('both new orders kept', [r.ok, Object.keys(r.value.orders).sort()], [true, ['a', 'm', 't']]);
    eq('theirs keeps PO-1044, mine moves to PO-1045', [r.value.orders.t.no, r.value.orders.m.no, r.value.seq], [1044, 1045, 1045]);
    eq('the move is in the order\'s history', r.value.orders.m.history.slice(-1)[0].what, 'Numbered PO-1045: PO-1044 was taken by an order added at the same time');
    eq('the caller learns what moved', r.moved, [{ id: 'm', from: 1044, to: 1045, fromRef: 'PO-1044', toRef: 'PO-1045' }]);
  }
  /* Sales records the invoice while technical records a shipment on the same order */
  {
    const mine = clone(base), theirs = clone(base);
    mine.orders.a.invoice = { number: 'INV-1', amount: 186000, on: 10, by: 'sam@x.com' };
    mine.orders.a.history.push({ id: 'h-m', at: 2, by: 'sam@x.com', what: 'Recorded invoice INV-1' });
    theirs.orders.a.shipments.push({ id: 's-1', on: 9, lines: [{ lineId: 'l1', qty: 2 }], by: 'dev@x.com' });
    theirs.orders.a.history.push({ id: 'h-t', at: 1, by: 'dev@x.com', what: 'Recorded a shipment' });
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('field by field: both changes kept', [r.ok, !!r.value.orders.a.invoice, r.value.orders.a.shipments.length], [true, true, 1]);
    eq('both history lines kept', r.value.orders.a.history.map((h) => h.id), ['h-t', 'h-m']);
    eq('nothing renumbered', [r.moved, r.value.seq], [[], 1043]);
  }
  /* a process edited here, an order added there */
  {
    const mine = clone(base), theirs = clone(base);
    mine.processes['built-to-order'].steps[1].approver = { kind: 'cto' };
    theirs.orders.t = order({ id: 't', no: 1044 }); theirs.seq = 1044;
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('process change and new order both kept', [r.ok, r.value.processes['built-to-order'].steps[1].approver, !!r.value.orders.t, r.value.seq], [true, { kind: 'cto' }, true, 1044]);
  }
  /* a tracking rule saved here, an order added and another tracked there (November 10) */
  {
    const mine = clone(base), theirs = clone(base);
    mine.tracking = { 'OBJ-T': { 'built-to-order': { layout: 'step', changedAt: 5, changedBy: 'priya@x.com' } } };
    theirs.orders.t = order({ id: 't', no: 1044 }); theirs.seq = 1044;
    theirs.orders.a.tracking = { madeOn: 9, madeAt: 9, madeBy: 'dev@x.com' };
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('a rule saved here, an order added and one tracked there: all kept', [r.ok, r.value.tracking['OBJ-T']['built-to-order'].layout, !!r.value.orders.t, r.value.orders.a.tracking.madeOn], [true, 'step', true, 9]);
  }
  /* PO numbers (November 13): two new customers given one code at once; numbering started on both sides */
  numberMergeChecks(ORD);
  /* a real clash: an order deleted there, changed here */
  {
    const mine = clone(base), theirs = clone(base);
    mine.orders.a.customer = 'Changed';
    delete theirs.orders.a;
    const r = ORD.merge(base, mine, theirs, MERGE.three);
    eq('deleted there, changed here: the merge gives up', r.ok, false);
  }
}

core(ORD);
mergeChecks();

/* ---------------------------------------------------------- mutants: each break must make core() fail */
const MUTANTS = [
  ['weekends count as working days', 'return w !== 0 && w !== 6;', 'return true;'],
  ['day 0 taken as a Monday', 'const EPOCH_DOW = 3;', 'const EPOCH_DOW = 1;'],
  ['at risk window of 3 working days', 'wdBetween(today, t) <= 2', 'wdBetween(today, t) <= 3'],
  ['past a need date only at risk', "if (slip && o.firmness === 'need') worse('bad'", "if (slip && o.firmness === 'need') worse('warn'"],
  ['a want date slip ignored', "else if (slip && o.firmness === 'want') worse('warn'", "else if (false) worse('warn'"],
  ['a tentative slip counted', "if (asked == null || agreed <= asked || o.firmness === 'tentative' || a.customer === 'accepted') return agreed;", "if (asked == null || agreed <= asked || a.customer === 'accepted') return agreed;"],
  ['approval not required', "if (!(rec(a.approval) && a.approval.state === 'approved')) return { done: false, answeredOn: num(a.on) };", ''],
  ['delivery counted in working days', "return r.unit === 'd' ? base + (num(r.n) || 0) : addWd(base, num(r.n) || 0);", 'return addWd(base, num(r.n) || 0);'],
  ['terms ignored', 'if (r.terms) return base + (num(o.terms) || 0) + (num(r.n) || 0);', 'if (r.terms) return base;'],
  ['partial shipment counts as shipped', "const all = ls.length > 0 && ls.every((l) => (got[l.id] || 0) >= l.qty - 1e-9);", 'const all = ls.length > 0 && ls.some((l) => (got[l.id] || 0) > 0);'],
  ['partial payment closes the order', 'if (bal == null || bal > 0.005 || !arr(o.payments).length)', 'if (bal == null || !arr(o.payments).length)'],
  ['catalog orders never skip agreement', "if (s.done === 'answer' && s.skipCatalog && !needsAgreement(o) && !o.agreement)", 'if (false)'],
  ['a need date not required', "if (o.firmness === 'need' && num(o.shipBy) == null) return 'A need date needs the desired ship date.';", ''],
  ['merge keeps both numbers', 'o.no = top;', ''],
  ['a late pre-ship step does not push the ship date', 'const ship = addWd(ready, -rule.n);', 'const ship = e;'],
  ['deviation pending ignored', "if (devWait) worse('warn', 'A deviation is waiting for the customer');", ''],
  ['disabled leads approve', 'arr(users).filter((u) => u && !u.disabled && low(u.orgRole) === \'lead\'', 'arr(users).filter((u) => u && low(u.orgRole) === \'lead\''],
  ['a changed dimension keeps agreement', "d: arr(o && o.lines).map((l) => some(l.spec)),", "d: null,"],
  ['how it ships keeps agreement', "h: arr(o && o.lines).map((l) => some(l.ships)) });", "h: null });"],
  ['a choice in words is only its button', "return o ? o[2] || o[1] : ''; }", "return o ? o[1] : ''; }"],
  ['an empty ships reopens agreement', "const some = (x) => (rec(x) && Object.keys(x).length ? x : null);", "const some = (x) => (rec(x) ? x : null);"],
  ['price changes reopen agreement', "map((l) => [l.productId || '', l.modelId || '', l.desc || '', num(l.qty), l.unit || ''])", 'map((l) => [l.productId || \'\', l.modelId || \'\', l.desc || \'\', num(l.qty), l.unit || \'\', l.unitPrice])'],
  /* Patch 3: payment schedules and the System process */
  ['the last milestone doesn’t take what is left', "out[ms[lastOpen].id] = Math.max(0, round2(V - others));", "out[ms[lastOpen].id] = out[ms[lastOpen].id];"],
  ['a sent invoice’s own amount ignored', "out[m.id] = inv && num(inv.amount) != null ? inv.amount : round2(V * (num(m.share) || 0) / 100);", "out[m.id] = round2(V * (num(m.share) || 0) / 100);"],
  ['a payment ignores the invoice it names', "const own = x.p.invoiceId && Object.prototype.hasOwnProperty.call(left, x.p.invoiceId) ? [x.p.invoiceId] : [];", "const own = [];"],
  ['an undated payment counts', "filter((x) => rec(x.p) && num(x.p.on) != null && (num(x.p.amount) || 0) > 0);", "filter((x) => rec(x.p) && (num(x.p.amount) || 0) > 0).map((x) => Object.assign(x, { p: Object.assign({}, x.p, { on: num(x.p.on) == null ? 0 : x.p.on }) }));"],
  ['Paid with one invoice paid', "if (!ms.every((m) => sentInvoice(m) && al.paidOn[m.id] != null)) return { done: false, partial: paidSum(o) > 0 };", "if (!ms.some((m) => sentInvoice(m) && al.paidOn[m.id] != null)) return { done: false, partial: paidSum(o) > 0 };"],
  ['Invoiced with one invoice sent', "if (!sent.every(Boolean)) return { done: false, partial: sent.some(Boolean) };", "if (!sent.some(Boolean)) return { done: false, partial: sent.some(Boolean) };"],
  ['Paid not due on the last invoice’s own due date', "anchors.invoice = pd.last; anchors.invoiceDue = pd.lastDue;", "anchors.invoice = pd.last; anchors.invoiceDue = null;"],
  ['the next invoice asked for before its step', "if (!iv.invoiced && iv.ready) add('invoice'", "if (!iv.invoiced) add('invoice'"],
  ['the legacy invoice need on a schedule too', "(r.step.done === 'accepted' || (!v.plan && (r.step.done === 'invoiced'", "(r.step.done === 'accepted' || ((r.step.done === 'invoiced'"],
  ['the System process never seeded', "if (!doc.seeded.system) { if (!rec(doc.processes.system))", "if (false) { if (!rec(doc.processes.system))"],
  ['seeded again after a delete', "if (!doc.seeded.system) { if (!rec(doc.processes.system)) doc.processes.system = defaultProcesses().system; doc.seeded.system = true; }", "if (!rec(doc.processes.system)) doc.processes.system = defaultProcesses().system; doc.seeded.system = true;"],
  ['a step marked to carry the targets ignored by the rule', "all.find((x) => x.team === 'tech' && x.done === 'manual' && x.carries) || ", ""],
  ['a step marked to carry the targets ignored by the gates', "let carrier = rows.findIndex((r) => r.team === 'tech' && r.step.done === 'manual' && r.step.carries && !r.skipped);", "let carrier = -1;"],
  ['an overdue invoice unsaid', "if (late.length === 1) worse('warn'", "if (late.length === 99) worse('warn'"],
  ['shares not checked', "if (Math.abs(sum - 100) > 0.01) return 'The milestones add up to '", "if (false) return 'The milestones add up to '"],
  ['two milestones on one step', "if (seen[m.at]) return 'Two milestones", "if (false) return 'Two milestones"],
  ['a gate passed by its targets marks no step before it', 'for (let i = r.i - 1; i >= 0; i--) {', 'for (let i = -1; i >= 0; i--) {'],
  ['the steps before it read as they were before the change', "if (!q || q.skipped || num(q.step.doneOn) != null || q.team !== r.team", "if (!q || q.skipped || q.done || q.team !== r.team"],
  ['one system read as systems', "const u = n === 1 && typeof unit === 'string'", "const u = n === 0 && typeof unit === 'string'"],
  ['a milestone on Paid', "if (st.done === 'invoiced' || st.done === 'paid') return w + ': '", "if (false) return w + ': '"],
  /* Patch 2: the bound tile and gates */
  ['a tolerance reads the largest reading', "Object.assign(t, { statistic: 'average', direction: 'range'", "Object.assign(t, { statistic: 'max', direction: 'range'"],
  ['a size is not named for its dimension', "(ax.label ? ' - ' + ax.label : '') + (sc ? ' · ' + sc : '')", "(sc ? ' · ' + sc : '')"],
  ['a deviation does not change the target', 'return rec(t) ? Object.assign({}, q, clone(t)) : q;', 'return q;'],
  ['a passed gate does not mark its step', 's.doneOn = g.actualDate; s.doneAt = opt.now;', 's.doneAt = opt.now;'],
  ['a moved gate leaves the expected date', 'const want = pNow === r.due ? null : pNow;', 'const want = eNow;'],
  ['the agreement gate ignores its approval', 'if (r.done && g.actualDate == null) { passGate(g, r.on != null ? r.on : opt.today', 'if (g.actualDate == null) { passGate(g, r.on != null ? r.on : opt.today'],
  ['the tile stays when everything has shipped', 'if (last && b.tile.col !== last && moveTile(', 'if (false && moveTile('],
  ['stopping removes passed gates too', 'const open = b.gates.filter((g) => g.actualDate == null);', 'const open = b.gates.slice();'],
  /* custom items and line notes (November 9) */
  ['custom items are not units', 'l.modelId || l.custom === true)); }', 'l.modelId)); }'],
  ['a custom item needs no name', "if (isCustom(l) && !String(l.desc || '').trim()) return 'Line ' + (i + 1) + ' needs the custom item’s name.';", ''],
  ['a custom item’s count folds into its name', 'if (l && !isCustom(l) && !l.productId', 'if (l && !l.productId'],
  /* ASAP and requirements on chosen lines (November 9) */
  ['an ASAP slip ignored', "else if (slip && o.firmness === 'asap') worse('warn'", "else if (false) worse('warn'"],
  ['ASAP takes a date', "if (o.firmness === 'asap' && num(o.shipBy) != null) return", 'if (false) return'],
  ['ASAP is not a firmness', "const FIRMNESS = ['need', 'want', 'tentative', 'asap'];", "const FIRMNESS = ['need', 'want', 'tentative'];"],
  ['a requirement applies to every line', 'return Array.isArray(q && q.lineIds) ? ls.filter((l) => q.lineIds.indexOf(l.id) >= 0) : ls;', 'return ls;'],
  ['a requirement’s lines are not part of it', "lines: Array.isArray(q.lineIds) ? q.lineIds.slice().sort() : null };", "lines: null };"],
  ['a requirement on no line is saved', "if (Array.isArray(q.lineIds) && !q.lineIds.some((id) => ls.some((l) => l.id === id))) return", 'if (false) return'],
  ['targets are not named for their lines', "+ (sc ? ' · ' + sc : '')", ''],
  ['Product spec checks every model', 'const ms = K_uniq(reqLines(o, q).map((l) => l.modelId).filter(Boolean));', 'const ms = models;'],
  /* dimension shapes (November 10) */
  ['length / width / thickness is one size', "if (sh === 'one') return [{ key: '', label: ''", "if (true) return [{ key: '', label: ''"],
  ['a thickness is not part of the shape', "lwt: [['L', 'Length'], ['W', 'Width'], ['T', 'Thickness']] };", "lwt: [['L', 'Length'], ['W', 'Width']] };"],
  ['a size takes one unit for all', "{ key: a[0], label: a[1], spec: q.spec }));", "{ key: a[0], label: a[1], spec: q.spec, unit: q.unit }));"],
  ['one size missing is saved', "if (lim.lo == null && lim.hi == null) return w + ' (' + q.name + ') needs its ' + of + '.';", ''],
  ['another thickness keeps agreement', "sizes: dimAxes(q).map((x) => { const l = dimLimits(x); return [x.key, l.lo, l.hi, String(x.unit || '').trim()]; })", 'sizes: []'],
  ['Product spec checks a size against the requirement’s name only', "const names = ax && ax.key ? [q.name + ' ' + ax.label, ax.label] : [q.name];", 'const names = [q.name];'],
  ['a blank tolerance passes', '(num(ax.tol) == null || num(ax.tol) < 0)', '!(num(ax.tol) >= 0)'],
  ['Product spec counts a size as a requirement', "const nn = rows.some((r) => r.part) ? 'value' : 'requirement';", "const nn = 'requirement';"],
  ['gates made again leave an empty workstream behind', "if (rule.layout === 'own') return doc.stageGateSets.find((x) => x && x.orderId === o.id) || newSet(", "if (rule.layout === 'own') return newSet("],
  ['a size bound before today loses its readings', 'const old = have[key(spec.reqId, \'hi\')] || have[key(spec.reqId, \'lo\')];', 'const old = null;'],
  /* tracking rules (November 10) */
  ['Sales steps can be gates', "x.team === 'tech' && (x.done === 'answer' || x.done === 'manual' || x.done === 'shipped')); }", "(x.done === 'answer' || x.done === 'manual' || x.done === 'shipped')); }"],
  ['Custom tracking ignored', "if (own) return Object.assign(normRule(own, list), { source: 'custom' });", ''],
  ['a lead of another division changes the rule', 'return !!obj && leadsOf(users, P, obj.divisionId).indexOf(me) >= 0;', "return r === 'lead';"],
  ['one gate per order passes with the agreement', "const ship = tg.filter((t) => t.passes === 'shipped').pop() || tg[tg.length - 1];", 'const ship = tg[0];'],
  ['unticked steps still make gates', 'const list = tg.filter((t) => !rec(rule.gates) || rule.gates[t.stepId] !== false);', 'const list = tg;'],
  ['the step picked for the targets is ignored', 'const c = list.find((t) => t.stepId === rule.targetsAt) || ', 'const c = '],
  ['each order gets its own step workstreams', 'find((x) => x.orderStepSet === t.stepId)', 'find((x) => x.orderStepSet === t.stepId && x.orderId === o.id)'],
  ['the workstream picked is ignored', 'setsOf(doc, objId).find((x) => rule.shared.setId && x.id === rule.shared.setId) || ', ''],
  ['moved gates leave their targets behind', "if (k.hostType === 'stageGate' && k.hostId !== host.id) { k.hostId = host.id; out.rehosted++; }", ''],
  ['a removed gate keeps its links', 'doc.stageGateEdges = doc.stageGateEdges.filter((e) => !(e && (gone[e.fromGate] || gone[e.toGate])));', ''],
  ['an emptied workstream stays', 'if (parts.gates) out.emptied = dropEmptySets(doc, was);', ''],
  ['a gate renamed by hand is renamed back', "else if (g.name !== name && [t.name, orderName(o), label(o) + ' · ' + t.name].indexOf(g.name) >= 0) { g.name = name;", 'else if (g.name !== name) { g.name = name;'],
  ['a preview changes the document', 'const r = applyTracking(clone(o), copy, rule, opt);', 'const r = applyTracking(o, doc, rule, opt);'],
  ['a new carrier of the targets is not a change', "if (g.orderPasses !== t.passes || !!g.orderTargets !== !!(t.targets && t.passes !== 'targets')) out.repassed++;", ''],
  ['a lane per customer leaves a tile where it is', "if (lane && have.lane !== lane) { have.lane = lane; out.relaned = true; }", ''],
  ['a new tile forgets its stages', 'if (rec(tl.stages) && Object.keys(tl.stages).length) t.orderStages = clone(tl.stages);', ''],
  ['a tile before agreement starts in Agreed', 'const c = (a && !a.done ? null : cols.find(', 'const c = (cols.find('],
  ['tiles ignore their stages', 'const stages = b.tile && rec(b.tile.orderStages) && Object.keys(b.tile.orderStages).length ? b.tile.orderStages : null;', 'const stages = null;'],
  ['a tile found in another step’s stage stays', '(moved || (inStep && (!curRow || stages[curRow.id] !== b.tile.col)))', 'moved'],
  ['a tile skips stages', "if (between.some((r) => !r.done && stages[r.id] && stages[r.id] !== stages[cur.id])) return { kind: 'refuse', why: 'Move it one stage at a time.' };", ''],
  ['moving back reopens any step', "if (prev.team === 'tech' && prev.step.done === 'manual' && !prev.skipped) return { kind: 'reopen', row: prev };", "return { kind: 'reopen', row: prev };"],
  ['a step marked with a note passes its gate without it', "(String(s.note || '').trim() ? ': ' + String(s.note).trim() : '')", "''"],
  ['a tile given stages stays where it was', 'if (at && have.col !== at && arr(board.columns).some((c) => c && c.id === at)) moveTile(', 'if (false) moveTile('],
  ['stopping leaves a step workstream it empties', 'dropEmptySets(doc, was);\n    return c;', 'return c;'],
  /* area and volume (November 12) */
  ['an area’s lower limit goes below zero', 'lo: l.lo == null ? null : Math.max(0, l.lo) * factors[i]', 'lo: l.lo == null ? null : l.lo * factors[i]'],
  ['sizes multiply without converting', 'factors = us.map((u) => LEN_M[u] / LEN_M[base]);', 'factors = us.map(() => 1);'],
  ['the volume leaves out the thickness', "['V', 'Volume', ['L', 'W', 'T']]] };", "['V', 'Volume', ['L', 'W']]] };"],
  ['ticking the area keeps agreement', "if (cs.length) out.calc = cs.map(", 'if (false) out.calc = cs.map('],
  ['the area waits on no sample count', 'readCount: rc, calc: c.parts.slice() });', 'calc: c.parts.slice() });'],
  ['the area ignores a deviation', "const c = calcInfo(q, x[0]);\n          if (!c) return;", "const c = calcInfo(q0, x[0]);\n          if (!c) return;"],
  ['the target words leave out the area', "+ dimCalcs(q).map((x) => ' · ' + x[1] + ' ' + calcWords(calcInfo(q, x[0]))).join('')", ''],
  ['units pair newest first', "sort((a, c) => ((a.u.timestamp || 0) - (c.u.timestamp || 0)) || (a.i - c.i))", "sort((a, c) => ((c.u.timestamp || 0) - (a.u.timestamp || 0)) || (a.i - c.i))"],
  ['units pair across batches', 'return xs.filter((x) => batchOf(x.u) === b)', 'return xs.filter(() => true)'],
  ['an area is dated by its first size', 'ts = Math.max(ts, l[i].timestamp || 0);', 'ts = ts || l[i].timestamp || 0;'],
  ['a reading posted on an area by hand stays', 'if (sig(have) === sig(want) && have.every((u) => u.calc)) return;', 'if (sig(have) === sig(want) || have.some((u) => !u.calc)) return;'],
  ['area readings are written where the page can’t', 'if (!doc || !(opt.writable && opt.writable(key)) || closedFor(o, doc)) return;', 'if (!doc || closedFor(o, doc)) return;'],
  /* an ended objective is read only (December 21) */
  ['area readings are written into an ended objective', 'if (!doc || !(opt.writable && opt.writable(key)) || closedFor(o, doc)) return;', 'if (!doc || !(opt.writable && opt.writable(key))) return;'],
  ['an order passes an ended objective’s gates', 'const canExec = !!(opt.writable && opt.writable(key)) && !closedFor(o, doc);', 'const canExec = !!(opt.writable && opt.writable(key));'],
  ['any objective’s end closes the order’s', 'r.objectiveId === o.deliveringObjectiveId && ENDS[r.status] === 1', 'r.objectiveId && ENDS[r.status] === 1'],
  ['an abandoned objective still open to its orders', 'const ENDS = { achieved: 1, abandoned: 1, continued: 1 };', 'const ENDS = { achieved: 1, continued: 1 };'],
  ['a continued objective still open to its orders', 'const ENDS = { achieved: 1, abandoned: 1, continued: 1 };', 'const ENDS = { achieved: 1, abandoned: 1 };'],
  /* what's ordered and PO numbers (November 13) */
  ['a line’s own type is ignored', "return !l ? '' : isKind(l.kind) ? l.kind : (l.modelId ? modelKind(P, l.modelId) : '') || productKind(P, l.productId);", "return !l ? '' : productKind(P, l.productId);"],
  ['a mixed order takes its last typed line’s type', 'for (let i = 0; i < ls.length; i++) { const k = lineKind(P, ls[i]); if (k) return k; }', 'for (let i = ls.length - 1; i >= 0; i--) { const k = lineKind(P, ls[i]); if (k) return k; }'],
  ['a taken code is proposed again', 'for (let i = 0; i < cs.length; i++) if (!t[cs[i]]) return cs[i];', 'if (cs.length) return cs[0];'],
  ['codes are proposed newest first', 'sort((a, b) => (a.first == null ? 1e12 : a.first) - (b.first == null ? 1e12 : b.first) || (a.key < b.key ? -1 : 1))', 'sort((a, b) => (b.first == null ? 1e12 : b.first) - (a.first == null ? 1e12 : a.first) || (a.key < b.key ? -1 : 1))'],
  ['a new customer’s code ignores the others', "Object.keys(cs).forEach((x) => { taken[cs[x].code] = x; });\n    return proposeCode(name, taken);", 'return proposeCode(name, {});'],
  ['a code another customer has is accepted', 'if (!other) return \'\';', "return '';"],
  ['an order of no type is numbered', 'if (!kind) return;\n      if (!cs) cs = codes(doc);', 'if (!cs) cs = codes(doc);'],
  ['a PO number given is given again', "if ((had && (!byCust || num(o.cno) != null)) || num(o.no) == null", 'if (num(o.no) == null'],
  ['a code used is not stored', 'if (!c.stored) { storeCode(doc, c.name, c.code); c.stored = true; }', ''],
  ['the PO number leaves out the type', "o.ref = c.code + '-' + typeCode(doc, kind) + '-' + o.no;", "o.ref = c.code + '-' + o.no;"],
  ['the area each is in mm²', 'return L != null && W != null ? cleanNum(L * W / 100) : null; }', 'return L != null && W != null ? cleanNum(L * W) : null; }'],
  ['names start over on each line', "if (madeWords(lineKind(P, l)).fromRef && o.ref && n > 0) { out[l.id] = nameRange(o.ref, at, n); at += n; }", "if (madeWords(lineKind(P, l)).fromRef && o.ref && n > 0) { out[l.id] = nameRange(o.ref, 1, n); }"],
  ['a rejected delivery is delivered', "return !!(o && rec(o.acceptance) && num(o.acceptance.on) != null && o.acceptance.verdict !== 'rejects'); }", 'return !!(o && rec(o.acceptance) && num(o.acceptance.on) != null); }'],
  ['a rejection says nothing', "if (curRow.step.done === 'accepted' && rejected(o)) worse('bad'", "if (false) worse('bad'"],
  ['names made with the old number stay', 'fix(b.tile); fix(b.set); b.gates.forEach(fix);', ''],
  ['names change where Execution can’t be written', "if (canExec && typeof o.ref === 'string' && o.ref) {", "if (typeof o.ref === 'string' && o.ref) {"],
  ['merge leaves a moved order’s PO number', "if (typeof o.ref === 'string' && /-\\d+$/.test(o.ref)) o.ref = o.ref.replace(/\\d+$/, String(top));", ''],
  ['merge leaves two customers one code', 'ks.filter((k) => !was[k] && !theirC[k]).forEach(', '[].forEach('],
  /* each type's spec (November 13, Patch 2) */
  ['the rated current ignores the active area', 'const I = act != null && j != null ? act * j : null;', 'const I = j != null ? j : null;'],
  ['hydrogen counts one electron a molecule', 'I * cells / (2 * FARADAY)', 'I * cells / FARADAY'],
  ['the water split ignores the molar masses', 'h * M_H2O / M_H2 / 1000', 'h / 1000'],
  ['the metal a piece ignores the active area', 'const each = x * aa;', 'const each = x;'],
  ['the border counts both sides', '((m.L - a.L) + (m.W - a.W)) / 4', '((m.L - a.L) + (m.W - a.W)) / 2'],
  ['an unticked check stays', 'if (off.indexOf(c.key) < 0) out.push(', 'out.push('],
  ['a check read on an unticked count keeps it', "out.forEach((q) => { if (q.sampleId && !ids[q.sampleId]) q.sampleId = ''; });", ''],
  ['checks from the spec need agreement', 'some((q) => rec(q) && !q.fromSpec) || !!(o && o.offCatalog)', 'some((q) => rec(q)) || !!(o && o.offCatalog)'],
  ['a spec value off the catalog skips agreement', '|| !!(o && o.offCatalog); }', '; }'],
  ['a loading’s tolerance is ignored', "kpi(k, name, tl != null ? 'range' : 'up', tl != null ? { lo: cleanNum(x - tl), hi: cleanNum(x + tl) } : x,", "kpi(k, name, 'up', x,"],
  ['a unitized CCM asks for diffusion layers', "isMea = (sp, kind) => kind === 'mea';", 'isMea = () => true;'],
  ['roll goods ask for the sample size', 'Object.assign({}, DIMS.membrane[0], { when: notRoll, need: true })', 'Object.assign({}, DIMS.membrane[0], { need: true })'],
  ['a size is checked without its tolerance', 'if (!f || !rec(x) || !f.tol || num(x.tol) == null || f.axes.some((a) => num(x[a]) == null)) return;', 'if (!f || !rec(x) || f.axes.some((a) => num(x[a]) == null)) return;'],
  ['a spec value that isn’t a number is saved', "for (let i = 0; i < ls.length; i++) { const p = specProblem(null, ls[i]); if (p) return 'Line ' + (i + 1) + ': ' + p; }", ''],
  ['a dew point below zero is refused', "SZ('dew', 'Dew point', '°C', { any: true }),", "SZ('dew', 'Dew point', '°C'),"],
  ['a system’s production rounds up', 'h >= 10 ? Math.floor(h) : Math.floor(h * 10) / 10', 'Math.round(h)'],
  ['Patch 1’s dimensions aren’t sizes', "Object.keys(DIMS).forEach((k) => DIMS[k].forEach((f) => { f.kind = 'sizes'; }));", ''],
  /* units, and the membrane ordered by area (November 15) */
  ['roll goods have no area each', 'if (w != null && len != null) { each = w * len * 10; m2 = w / 1000 * len * (n || 1); } }\n      else { each = area', 'if (w != null && len != null) { m2 = w / 1000 * len * (n || 1); } }\n      else { each = area'],
  ['a quantity ordered by area is ignored', '      if (m2 == null) m2 = areaQty(l);\n      r = key', '      r = key'],
  ['cm² read as m²', "['cm²', 1e-4]", "['cm²', 1]"],
  ['units of two kinds convert', 'return x.set === y.set ? Number((x.f / y.f).toPrecision(12)) : null;', 'return Number((x.f / y.f).toPrecision(12));'],
  ['spellings people type aren’t read', "const a = UNIT_ALIAS[lo] || UNIT_ALIAS[lo.replace(/ /g, '')];", "const a = '';"],
  ['the sheet doesn’t say it was ordered by area', 'const aq = shown ? null : areaQty(l);', 'const aq = null;'],
  /* Import CSV (November 18) */
  ['a doubled quote not read as one', `if (c === '"' && t[i + 1] === '"') { cell += '"'; i += 2; }`, 'if (false) { i += 2; }'],
  ['the delimiter always a comma', "const delim = n['\\t'] > n[','] && n['\\t'] >= n[';'] ? '\\t' : n[';'] > n[','] ? ';' : ',';", "const delim = ',';"],
  ['the BOM kept', 'if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);', ''],
  ['day first', '{ mo = +m[1] - 1; d = +m[2]; y = +m[3]; }', '{ d = +m[1]; mo = +m[2] - 1; y = +m[3]; }'],
  ['Feb 30 taken as a date', 'return back.y === y && back.m === mo && back.d === d ? day : null;', 'return day;'],
  ['a $ makes no number', ".replace(/[$€£,\\s]/g, '')", ".replace(/[,\\s]/g, '')"],
  ['cancelled orders imported', "if (/^cancel/i.test(first('where'))) { skip('Cancelled in the file'); return; }", ''],
  ['a PO number here imported again', "if (g.po && here[low(g.po)]) { skip('Already here as ' + here[low(g.po)]); return; }", ''],
  ['the same customer PO imported again', "if (!g.po && cpo && herePo[custKey(customer) + '|' + low(cpo)])", "if (false && herePo[custKey(customer) + '|' + low(cpo)])"],
  ['the file’s number kept when taken', 'const takeNo = (want) => { if (want != null && !used[want])', 'const takeNo = (want) => { if (want != null)'],
  ['lines in the file’s row order whatever their numbers', 'const order = ln.every((v) => v != null && v === v) ?', 'const order = false ?'],
  ['more shipped than ordered', "if (sq > q) { bad = at + 'shipped ' + qtyText(sq) + ' of ' + qtyText(q); return; }", ''],
  ['a date with no quantity ships nothing', 'const shipQ = sT ? sq : q;', 'const shipQ = sq;'],
  ['the delivery date not read', 'else if (dl != null) o.acceptance = {', 'else if (false) o.acceptance = {'],
  ['paid with no invoice date: no invoice', 'const on = iv != null ? iv : pd;', 'const on = iv;'],
  ['an invoice with no amount isn’t the order’s value', 'const amount = am > 0 ? r2(am) : value(o);', 'const amount = am > 0 ? r2(am) : 0;'],
  ['Net 45 isn’t 45 days', 'tm = /^(?:net[\\s-]*)?(\\d{1,3})(?:\\s*d(?:ays?)?)?$/i.exec(tT);', 'tm = /^(\\d{1,3})$/i.exec(tT);'],
  ['the steps before a dated one left open', 'for (let j = 0; j < last; j++) {', 'for (let j = 0; j < 0; j++) {'],
  ['shipped complete, the rest left open', 'if (ctx.close && shipInfo(o).all) {', 'if (false) {'],
  ['an import needs objectives', 'const err = validate(o, { objectives: false });', 'const err = validate(o);'],
  ['no objective refused everywhere', 'if (!(opts && opts.objectives === false)) {', 'if (true) {'],
  ['the type in the file doesn’t pick between two models', '(kind && kindOf(x) === kind ? 2 : 0)', '0'],
  ['a new customer’s code not taken from the file', 'const c = codeOk(fc) && !takenBy[fc] ? fc : proposeCode(customer, takenBy);', 'const c = proposeCode(customer, takenBy);'],
  ['a new customer’s code is taken twice', 'codeOf[ck] = c;\n        takenBy[c] = ck;', 'codeOf[ck] = c;'],
  ['a code taken here stored for a new customer', "if (c && !(cs[ck] && cs[ck].stored) && codeOk(c) && !(takenBy[c] && takenBy[c] !== ck)) {", "if (c && !(cs[ck] && cs[ck].stored) && codeOk(c)) {"],
  ['the same plan added twice', 'if (!rec(x) || !rec(x.o) || (x.po && here[low(x.po)])) return;', 'if (!rec(x) || !rec(x.o)) return;'],
  ['the number in the file forgotten', "if (x.po && low(x.po) !== low(x.label) && low(x.po) !== 'po-' + no) o.importedAs = x.po;", ''],
  ['the export gives a line’s first shipment', '(!out[y.lineId] || s.on > out[y.lineId].on)', '(!out[y.lineId] || s.on < out[y.lineId].on)'],
  ['the export leaves out the delivery', 'deliveredOn: delivered(o) ? o.acceptance.on : null,', 'deliveredOn: null,'],
  ['the export takes a skipped payment as paid', "const paid = rows.find((r) => r.step.done === 'paid' && r.done && !r.skipped);", "const paid = rows.find((r) => r.step.done === 'paid' && r.done);"],
  /* the technical update's columns (November 18) */
  ['“150x150” not read', String.raw`.replace(/(\d)\s*[xX]\s*(?=[\d.])/g, '$1 × ')`, ''],
  ['“5cmx4cm” not read', String.raw`.replace(/([a-zA-Zµμ"])\s*[xX]\s*(?=[\d.])/g, '$1 × ')`, ''],
  ['“2 by 3 in” not read', String.raw`.replace(/\s+by\s+/gi, ' × ')`, ''],
  ['a tolerance breaks a size', String.raw`.replace(/\s*±\s*[\d.,]+/g, '')`, ''],
  ['the unit after the last size isn’t the others’', 'const k = sizeFactor(vals[i].u || unit, f.unit);', 'const k = sizeFactor(vals[i].u, f.unit);'],
  ['lengths not converted', 'if (a && b) return LEN_M[a] / LEN_M[b];', 'if (a && b) return 1;'],
  ['weights not converted', 'return x && y ? x / y : null;', 'return x && y ? 1 : null;'],
  ['a size of 0 taken', 'if (!(f.any ? n === n : n > 0)) return null;', 'if (!(n === n)) return null;'],
  ['a process record kept on any type', "if (f.kinds.indexOf(kind) < 0) warn(rw + f.label + ' is for ' + kindsWords(f.kinds) + ', not recorded');", "if (false) warn('');"],
  ['words kept as a number', "else if (f.num && !(v != null && v === v)) warn(rw + f.label + ' “' + t + '” isn’t a number, not recorded');", "else if (false) warn('');"],
  ['dimensions in words dropped', 'else if (f.free) lm.dimsText = t;', 'else if (false) lm.dimsText = t;'],
  ['the count not dated by the finished date', 'lm.log = [{ on: fin != null ? fin :', 'lm.log = [{ on: false ? fin :'],
  ['the count not dated by the day it shipped', 'sd != null && !(today != null && sd > today) ? sd : today != null ? today : recd, count: lm.count }];', 'false ? sd : today != null ? today : recd, count: lm.count }];'],
  ['a count in words taken', 'if (mcT && mc >= 0) lm.count = mc;', 'if (mcT) lm.count = mc;'],
  ['a finished date after today taken', 'fin = fi0 != null && !(today != null && fi0 > today) ? fi0 : null;', 'fin = fi0;'],
  ['the finished date marks nothing', 'if (fin != null) ts.pre.forEach((s) => {', 'if (false) ts.pre.forEach((s) => {'],
  ['no Installed step found', 'install: find(/install/i)', 'install: find(/installx/i)'],
  ['site acceptance with nothing shipped recorded', "else if (!o.shipments.length) warn(where + ': ' + w + ' with nothing shipped, not recorded');", "else if (false) warn('');"],
  ['the exporter ref dropped', 'if (sx.exporterRef) sh.exporterRef = sx.exporterRef;', ''],
  ['the history says nothing of the update', "rec(o.made) ? 'its technical update' : ''", "''"],
  ['the finished date only the update’s', 'return pre.length ? stepDoneOn(pre[pre.length - 1]) : null;', 'return null;'],
  ['every type’s process record exported', 'const procCols = TECH_PROC.filter((c) => c.kinds.some((k) => kinds[k]));', 'const procCols = TECH_PROC.slice();'],
  ['dimensions in words not exported', "return t || (c.free ? m.dimsText || '' : '');", 'return t;'],
  ['the exporter ref not exported', "sh ? sh.exporterRef || '' : ''", "''"],
  /* deleting orders (November 18) */
  ['a deleted order stays', 'gone.forEach((o) => { delete doc.orders[o.id]; });', ''],
  ['the counter goes back', 'gone.forEach((o) => { if (num(o.no) != null && !(num(doc.seq) >= o.no)) doc.seq = o.no; });', ''],
  ['nothing logged', "doc.deleted[newId('del', doc.deleted)] = {", 'const unused = {'],
  ['an order named twice deleted twice', 'if (rec(o) && gone.indexOf(o) < 0) gone.push(o);', 'if (rec(o)) gone.push(o);'],
  ['the log oldest first', '(num(b.at) || 0) - (num(a.at) || 0) || b.i - a.i', '(num(a.at) || 0) - (num(b.at) || 0) || b.i - a.i'],
  ['at one time, the first added first', '|| b.i - a.i', '|| a.i - b.i'],
  /* a change reopens agreement by what it changes (November 19) */
  ['the spec’s own checks reopen an imported order', 'P ? withSpecReqs(P, before) : before && before.requirements', 'before && before.requirements'],
  /* PO numbers by customer (November 19) */
  ['numbers ignore the customer once they count by it', "if (!byCust) { o.ref = c.code + '-' + typeCode(doc, kind) + '-' + o.no;", "if (true) { o.ref = c.code + '-' + typeCode(doc, kind) + '-' + o.no;"],
  ['an order numbered by customer is numbered again', "if ((had && (!byCust || num(o.cno) != null)) || num(o.no) == null", "if ((had && !byCust) || num(o.no) == null"],
  ['one numbered the old way meanwhile keeps it', "if ((had && (!byCust || num(o.cno) != null)) || num(o.no) == null", "if (had || num(o.no) == null"],
  ['a number held from a file is dropped', "const n = num(o.cno) != null && (h[o.cno] == null || h[o.cno] === o.id) ? o.cno : custNext(doc, o.customer, held);", "const n = custNext(doc, o.customer, held);"],
  ['a number held is kept though another order holds it', "const n = num(o.cno) != null && (h[o.cno] == null || h[o.cno] === o.id) ? o.cno", "const n = num(o.cno) != null ? o.cno"],
  ['a customer’s count stays behind', "      if (!(num(nb.seq) >= n)) nb.seq = n;\n", ""],
  ['numbered again, the number it had is lost', "      if (had && had !== o.ref) {", "      if (false) {"],
  ['the next passes no number held', "    do { n++; } while (h[n] != null);\n    return n;", "    n++;\n    return n;"],
  ['a link finds a number it had first', "return os.find((o) => low(label(o)) === t) || os.find((o) => arr(o.formerRefs).some((x) => low(x) === t))", "return os.find((o) => arr(o.formerRefs).some((x) => low(x) === t)) || os.find((o) => low(label(o)) === t)"],
  ['a number it had is never found', " || os.find((o) => arr(o.formerRefs).some((x) => low(x) === t))", ""],
  ['a name renamed inside a longer word', "new RegExp('(^|[^A-Za-z0-9])' + old.replace(", "new RegExp('()' + old.replace("],
  ['a name renamed inside a longer number', "+ '(?![0-9])', 'g'), (m, pre) => pre + o.ref);", ", 'g'), (m, pre) => pre + o.ref);"],
  ['names keep a number it had', "(num(o.no) != null ? ['PO-' + o.no] : []).concat(arr(o.formerRefs)).forEach((old) => {", "(num(o.no) != null ? ['PO-' + o.no] : []).forEach((old) => {"],
  ['renumbered by number, not order date', "(num(a.receivedOn) == null ? 1e12 : a.receivedOn) - (num(b.receivedOn) == null ? 1e12 : b.receivedOn) || a.no - b.no", "a.no - b.no"],
  ['one day’s orders the other way', "(num(b.receivedOn) == null ? 1e12 : b.receivedOn) || a.no - b.no", "(num(b.receivedOn) == null ? 1e12 : b.receivedOn) || b.no - a.no"],
  ['orders waiting for a type uncounted', "if (!(typeof o.ref === 'string' && o.ref)) { out.waiting++; return; }", "if (!(typeof o.ref === 'string' && o.ref)) return;"],
  ['two customers with one code given one number', "do { n++; to = code + '-' + type + '-' + n; } while (taken[to]);", "n++; to = code + '-' + type + '-' + n;"],
  ['an order right already says it was renumbered', "      if (r.to !== from) {\n        o.ref = r.to;", "      if (true) {\n        o.ref = r.to;"],
  ['renumbered, the number it had is lost', "        o.formerRefs = arr(o.formerRefs).filter((x) => x !== from && x !== r.to).concat([from]);\n", ""],
  ['renumbered, the customers’ counts stay', "      if (rec(nb) && !(num(nb.seq) >= r.cno)) nb.seq = r.cno;\n", ""],
  ['renumbered, numbers still count across customers', "    doc.numbering.perCustomer = { at: c.now, by: String(c.who || ''), moved: plan.moved, kept: plan.kept };\n", ""],
  ['renumbered twice', "if (!rec(doc) || !rec(doc.orders) || perCustomer(doc)) return null;", "if (!rec(doc) || !rec(doc.orders)) return null;"],
  ['search forgets a number it had', ".concat(arr(o && o.formerRefs), [o && o.customer,", ".concat([o && o.customer,"],
  ['loaded, a count below its orders’ numbers stays', "if (nb) Object.keys(doc.orders).forEach((id) => {", "if (false) Object.keys(doc.orders).forEach((id) => {"],
  ['a deleted order’s number given again', "    gone.forEach((o) => { const c = num(o.cno) != null ? numbering(doc).customers[custKey(o.customer)] : null; if (rec(c) && !(num(c.seq) >= o.cno)) c.seq = o.cno; });", ""],
  ['a code changed loses the customer’s count', "doc.numbering.customers[k] = Object.assign({}, rec(was) ? was : {}, { name:", "doc.numbering.customers[k] = Object.assign({}, { name:"],
  ['merged, an order by customer gets the document’s number', "      if (num(o.cno) != null) return;    // numbered by customer", "      if (false) return;    // numbered by customer"],
  ['merged, every new order here moves', "if (!k || num(o.cno) == null || theirC[k + '|' + o.cno] == null) return;", "if (!k || num(o.cno) == null) return;"],
  ['merged, moved onto a number taken', "        high[k] += 1;\n        o.cno = high[k];", "        o.cno = high[k];"],
  ['merged, the customer’s count stays behind', "if (rec(c) && !(num(c.seq) >= high[k])) v.numbering.customers[k] = Object.assign({}, c, { seq: high[k] });", "if (false) v.numbering.customers[k] = Object.assign({}, c, { seq: high[k] });"],
  ['merged, their count left out', "[numbering(mine).customers, numbering(theirs).customers, v.numbering.customers].forEach(", "[numbering(mine).customers, v.numbering.customers].forEach("],
  ['a file planned before renumbering duplicated', "    orderList(doc).forEach((o) => arr(o.formerRefs).forEach((t) => { if (typeof t === 'string' && t && !here[low(t)]) here[low(t)] = label(o); }));", ""],
  ['said as the order that had it', "if (typeof t === 'string' && t && !here[low(t)]) here[low(t)] = label(o); }));", "if (typeof t === 'string' && t) here[low(t)] = label(o); }));"],
  ['added, a number it had not here', "typeof o.importedAs === 'string' ? o.importedAs : ''].concat(arr(o.formerRefs)).forEach((t) => { if (typeof t === 'string' && t) here[low(t)] = 1; });", "typeof o.importedAs === 'string' ? o.importedAs : ''].forEach((t) => { if (typeof t === 'string' && t) here[low(t)] = 1; });"],
  ['imported by customer, the document’s number taken from the file', "const no = takeNo(mine && !byCust ? Number(mine[2]) : null);", "const no = takeNo(mine ? Number(mine[2]) : null);"],
  ['imported, a number the customer holds kept', "if (n == null || h[n] != null) { n = countOf[ck];", "if (n == null) { n = countOf[ck];"],
  ['imported, the next ignores a number kept', "      if (n > countOf[ck]) countOf[ck] = n;\n", ""],
  ['imported, labelled the old way', "const lab = kindC ? code + '-' + typeCode(doc, kindC) + '-' + cno : refFor(", "const lab = false ? '' : refFor("],
  ['imported, the number planned dropped', "      if (byCust && num(x.cno) != null) o.cno = x.cno;\n", ""],
  ['Execution’s names keep a number it had', "const fix = (x) => { if (x && typeof x.name === 'string') { const nn = renamed(x.name, o);", "const fix = (x) => { if (false) { const nn = renamed(x.name, o);"],
  ["corrected: a catalog skip corrected as its own", "if (r.skipped) return r.auto ? 'auto' : 'skipped';", "if (r.skipped) return 'skipped';"],
  ["corrected: a step done by hand not its own date", "if (k === 'manual') return 'own';", "if (k === 'manual') return 'order';"],
  ["corrected: an approval dated by the answer", "return rec(r.step.approver) && r.step.approver.kind ? 'approval' : 'agreement';", "return 'agreement';"],
  ["corrected: a skipped step's date not corrected", "const FIX_OWN = { own: 1, skipped: 1, agreement: 1, approval: 1 };", "const FIX_OWN = { own: 1, agreement: 1, approval: 1 };"],
  ["corrected: a line twice on a shipment counted once", "q[x.lineId] = (q[x.lineId] || 0) + (num(x.qty) || 0);", "q[x.lineId] = (num(x.qty) || 0);"],
  ["corrected: the delivery not among the records", "acc: rec(o && o.acceptance) ? { on: num(o.acceptance.on) } : null,", "acc: null,"],
  ["corrected: a milestone's invoice not among them", "invs: hasPlan(o) ? planOf(o).filter(sentInvoice).map((m) => inv(m.id, msName(o.steps, m.at), m.invoice)) : rec(o && o.invoice)", "invs: false ? [] : rec(o && o.invoice)"],
  ["corrected: dated today refused", "late = (d) => today != null && d > today;", "late = (d) => today != null && d >= today;"],
  ["corrected: a date not a day taken", "const dayErr = (w, d) => (!isDay(d) ? w + ' needs its date.' :", "const dayErr = (w, d) => (false ? w + ' needs its date.' :"],
  ["corrected: a quantity below 0 taken", "Object.keys(q).some((id) => num(q[id]) == null || q[id] < 0)", "Object.keys(q).some((id) => num(q[id]) == null)"],
  ["corrected: a shipment of nothing taken", "(!lineIds.some((id) => num(q[id]) > 0) ? w + ' ships nothing: remove it instead.' : '');", "'';"],
  ["corrected: the delivery's date not checked", "(rec(r.acc) && was.acc ? dayErr('The delivery', r.acc.on) : '') ||", "'' ||"],
  ["corrected: an invoice's due date not checked", "(v.dueOn != null && !isDay(v.dueOn) ? w + ': its due date must be a date.' : '')", "''"],
  ["corrected: an invoice's amount not checked", "(num(v.amount) == null || v.amount < 0 ? w + ': its amount must be an amount.' : '')", "''"],
  ["corrected: a payment of nothing taken", "(!(num(p.amount) > 0) ? w + ': its amount must be above 0.' : '');", "'';"],
  ["corrected: a step's date not checked", "return s0 && s0.own && st.on !== s0.on ? dayErr(s0.name, st.on) : ''; }) ||", "return ''; }) ||"],
  ["corrected: the finished date not checked", "(r.hasOwnProperty('fin') && r.fin != null && r.fin !== was.fin ? dayErr('The finished date', r.fin) : '');", "'';"],
  ["corrected: a new shipment's who lost", "const sh = old || { id: newId('sh'), files: [], by: String(c.who || ''), at: c.now };", "const sh = old || { id: newId('sh'), files: [] };"],
  ["corrected: a line at 0 on the shipment", "sh.lines = lineIds.filter((id) => num(q[id]) > 0).map(", "sh.lines = lineIds.filter((id) => num(q[id]) >= 0).map("],
  ["corrected: an exporter ref cleared kept", "if (t(s.exporterRef)) sh.exporterRef = t(s.exporterRef); else delete sh.exporterRef;", "sh.exporterRef = t(s.exporterRef);"],
  ["corrected: the delivery's date not corrected", "    if (rec(r.acc) && rec(o.acceptance)) o.acceptance.on = r.acc.on;\n", ""],
  ["corrected: a due date given ignored", "const due = v.dueOn != null && v.dueOn !== v0.dueOn ? v.dueOn :", "const due = false ? v.dueOn :"],
  ["corrected: a due date not moving with its invoice", "v0.dueOn != null && v0.on != null ? v0.dueOn + (v.on - v0.on) :", "v0.dueOn != null && v0.on != null ? v0.dueOn :"],
  ["corrected: no due date: none given", ": v.on + (num(o.terms) == null ? 30 : o.terms);\n      iv.number", ": null;\n      iv.number"],
  ["corrected: an invoice's amount not to the cent", "      iv.amount = round2(v.amount);", "      iv.amount = v.amount;"],
  ["corrected: a new payment's who lost", "const x = old || { id: newId('pay'), by: String(c.who || ''), at: c.now };", "const x = old || { id: newId('pay') };"],
  ["corrected: a payment's reference not trimmed", "        x.ref = String(p.ref == null ? '' : p.ref).trim();", "        x.ref = String(p.ref == null ? '' : p.ref);"],
  ["corrected: a finished date cleared kept", "if (r.fin == null) { if (rec(o.made)) delete o.made.finishedOn; }", "if (r.fin == null) { }"],
  ["corrected: a finished date given where there was none lost", "else o.made = Object.assign({}, rec(o.made) ? o.made : {}, { finishedOn: r.fin });", "else if (rec(o.made)) o.made.finishedOn = r.fin;"],
  ["corrected: the step a finished date dated left behind", "if (pre.indexOf(s) >= 0 && !s.skipped && s.doneOn === was.fin) s.doneOn = r.fin;", "if (false) s.doneOn = r.fin;"],
  ["corrected: a step it didn't date moved too", "if (pre.indexOf(s) >= 0 && !s.skipped && s.doneOn === was.fin) s.doneOn = r.fin;", "if (pre.indexOf(s) >= 0 && !s.skipped) s.doneOn = r.fin;"],
  ["corrected: a skipped step's date not set", "else if (from === 'skipped' && rec(s.skipped)) s.skipped.on = moved[k];", "else if (false) s.skipped.on = moved[k];"],
  ["corrected: an approval's date not set", "else if (from === 'approval' && rec(o.agreement) && rec(o.agreement.approval)) o.agreement.approval.on = moved[k];", "else if (false) o.agreement.approval.on = moved[k];"],
  ["corrected: an agreement's date not set", "else if (from === 'agreement' && rec(o.agreement)) o.agreement.on = moved[k];", "else if (false) o.agreement.on = moved[k];"],
  ["corrected: still open: the shipped count unsaid", "const why = si ? qtyText(si.shipped) + ' of ' + qtyText(si.ordered) + ' shipped'", "const why = si ? 'not done'"],
  ["corrected: still open: what's left to pay unsaid", "(b != null && b > 0.005 ? fixMoney(b) + ' left to pay' : 'nothing paid')", "'nothing paid'"],
  ["corrected: still open: a rejected delivery unsaid", "(rejected(o) ? 'its delivery was rejected' : 'no delivery')", "'no delivery'"],
  ["corrected: a day of another year without its year", "return num(today) == null || y(d) === y(today) ? dayWords(d) : dayWords(d) + ', ' + y(d);", "return dayWords(d);"],
  ["corrected: cents shown always", "(Math.round(a * 100) % 100 ? FMT.cents : FMT.dollars).format(a)", "FMT.cents.format(a)"],
  ["corrected: cents never shown in full", "(Math.round(a * 100) % 100 ? FMT.cents : FMT.dollars).format(a)", "FMT.dollars.format(a)"],
  ["corrected: a negative amount without its sign", "return (r < 0 ? '−$' : '$') + (Math.round(", "return String.fromCharCode(36) + (Math.round("],
  ["corrected: long words not cut", "    if (t.length <= 40) return t;\n", "    return t;\n"],
  ["corrected: cut words not at a space", "return '“' + (sp > 20 ? t.slice(0, sp) : t.slice(0, 40)) + '…”';", "return '“' + t.slice(0, 40) + '…”';"],
  ["corrected: the PO number change unsaid", "    if ((a.ref || '') !== (b.ref || '') && b.ref) add('PO number ' + label(a) + ' to ' + label(b));   // following its customer or type\n", ""],
  ["corrected: lines not numbered when several", "many = la.length > 1 || lb.length > 1;", "many = false;"],
  ["corrected: an item changed unsaid", "if (what(l0) !== what(l)) add(pre + 'item ' + lineName(P, l0) + ' to ' + lineName(P, l));", "if (false) add('');"],
  ["corrected: a unit price not money", "two(pre + 'unit price', cents(l0.unitPrice), cents(l.unitPrice), amt, true);", "two(pre + 'unit price', cents(l0.unitPrice), cents(l.unitPrice), amt);"],
  ["corrected: a line added unsaid", "if (!l0) { add('line ' + (i + 1) + ' added: ' + lineText(P, l)); return; }", "if (!l0) return;"],
  ["corrected: a line removed unsaid", "la.forEach((l, j) => { if (!lb.some((y) => y.id === l.id)) add('line ' + (j + 1) + ' removed: ' + lineText(P, l)); });", ""],
  ["corrected: the value not money", "two('value', round2(value(a)), round2(value(b)), amt, true);", "two('value', round2(value(a)), round2(value(b)), amt);"],
  ["corrected: terms of none read as none", "two('terms', a.terms == null ? 30 : a.terms, b.terms == null ? 30 : b.terms,", "two('terms', a.terms, b.terms,"],
  ["corrected: no objective named as its id", "const obj = (id) => (!id ? 'no objective' :", "const obj = (id) => (false ? 'no objective' :"],
  ["corrected: a file removed unsaid", "arr(a.files).filter(rec).forEach((f) => { if (!arr(b.files).some((y) => rec(y) && y.id === f.id)) add('file removed: ' + txt(fname(f))); });", ""],
  ["corrected: the payment schedule not money", "add('payment schedule', true);", "add('payment schedule');"],
  ["corrected: a skipped step not said so", "add(s.name + (s.from === 'skipped' ? ' (skipped)' : '') + ' '", "add(s.name + ' '"],
  ["corrected: a shipment's quantity change unsaid", "if (q0 !== q1) add(w + ' ' + (many ?", "if (false) add(w + ' ' + (many ?"],
  ["corrected: a shipment removed unsaid", "ra.ships.forEach((s0) => { if (!rb.ships.some((s) => s.id === s0.id)) add('shipment of ' + day(s0.on) + ' removed: ' + shipWhat(s0)); });", ""],
  ["corrected: an invoice number change not money", "add('invoice number ' + txt(v0.number) + ' to ' + txt(v.number), true);", "add('invoice number ' + txt(v0.number) + ' to ' + txt(v.number));"],
  ["corrected: a milestone's invoice named as the invoice", "const w = v0.number ? 'invoice ' + v0.number : v0.key === 'inv' ? 'the invoice' : 'the ' + v0.name.toLowerCase() + ' invoice';", "const w = v0.number ? 'invoice ' + v0.number : 'the invoice';"],
  ["corrected: a payment added not money", "add('payment added: ' + amt(p.amount) + ' on ' + day(p.on), true);", "add('payment added: ' + amt(p.amount) + ' on ' + day(p.on));"],
  ["corrected: a payment removed unsaid", "ra.pays.forEach((p0) => { if (!rb.pays.some((p) => p.id === p0.id)) add('payment of ' + day(p0.on) + ' removed: ' + amt(p0.amount), true); });", ""],
  ["corrected: the history line for no money shows it", "if (plain.length < all.length) out.what0 = plain.length ? t(plain) : '';", ""],
  ["corrected: a line all money shown to those who don't see it", "out.what0 = plain.length ? t(plain) : '';", "out.what0 = t(plain);"],
  ["corrected: the PO number follows a change of neither", "if (!other) return parts[2] === tc ? '' : parts[1] + '-' + tc + '-' + parts[3];", "if (!other && parts[2] === tc) return '';"],
  ["corrected: another customer's count ignored", "if (!perCustomer(doc)) return cc + '-' + tc + '-' + parts[3];", "return cc + '-' + tc + '-' + parts[3];"],
  ["corrected: its own number stands in its way", "Object.keys(mine).forEach((n) => { if (mine[n] === o.id) delete mine[n]; });", ""],
  ["corrected: a new customer's code given ignored", "cc = c && c.stored ? c.code : cleanCode(code) || (c ? c.code : customerCode(doc, o.customer));", "cc = c && c.stored ? c.code : (c ? c.code : customerCode(doc, o.customer));"],
  ["corrected: a new customer's code not stored", "    if (!(cs[k] && cs[k].stored)) storeCode(doc, o.customer, m[1]);\n", ""],
  ["corrected: the customer's count not raised", "if (rec(nb) && !(num(nb.seq) >= o.cno)) nb.seq = o.cno;\n    }\n    o.ref = to;", "\n    }\n    o.ref = to;"],
  ["corrected: the number it had lost", "if (typeof from === 'string' && from) o.formerRefs = arr(o.formerRefs).filter((x) => x !== from && x !== to).concat([from]);", ""],
  ["corrected: given its own number again: changed", "if (!rec(o) || !m || to === o.ref) return false;", "if (!rec(o) || !m) return false;"],
  ["corrected: the log's reason not trimmed", "reason: String(why == null ? '' : why).trim(),\n      order:", "reason: String(why == null ? '' : why),\n      order:"],
  ["corrected: the log not newest first", ".sort((a, b) => (num(b.at) || 0) - (num(a.at) || 0) || b.i - a.i);\n  }\n", ".sort((a, b) => (num(a.at) || 0) - (num(b.at) || 0) || b.i - a.i);\n  }\n"],
  ["corrected: the update's notes as typed, marks and all", "if (key === 'techNotes') return richPlain(m.notes || '');", "if (key === 'techNotes') return String(m.notes || '');"],
  ["corrected: the update's number made read as none", "if (key === 'made') return num(m.count) != null ? String(m.count) : '';", "if (key === 'made') return '';"],
  ["corrected: the update's process record not read", "if (f) return rec(m.proc) && m.proc[f.pk] != null ? String(m.proc[f.pk]) : '';", "if (f) return '';"],
  ["corrected: the update's sizes not read", "return (sf ? dimText(sf, rec(m.dims) ? m.dims[sf.key] : null, true) : '') || (g.free ? String(m.dimsText || '') : '');", "return g.free ? String(m.dimsText || '') : '';"],
  ["corrected: the update's words in a box of their own not read", "|| (g.free ? String(m.dimsText || '') : '');\n  }", ";\n  }"],
  ["corrected: an update the same said changed", "    if (x === y) return [];\n", ""],
  ["corrected: the update's line not named when several", "return [{ t: (arr(b.lines).length > 1 ? 'line ' + (n + 1) + ' ' : '') + w", "return [{ t: w"],
  ["corrected: the update's column by its key", "const w = TECH_WORD[key] || (f ? f.label.charAt(0).toLowerCase() + f.label.slice(1) : key);", "const w = key;"],
  ["serials: semicolons don't part names", "parts = String(text == null ? '' : text).split(/[,;\\n]/);", "parts = String(text == null ? '' : text).split(/[,\\n]/);"],
  ["serials: lines don't part names", "parts = String(text == null ? '' : text).split(/[,;\\n]/);", "parts = String(text == null ? '' : text).split(/[,;]/);"],
  ["serials: spaces inside a name kept as typed", "const t = parts[i].trim().replace(/\\s+/g, ' ');", "const t = parts[i].trim();"],
  ["serials: “through” not read", "(?:thru|through|to)", "(?:thru|to)"],
  ["serials: “to” not read", "(?:thru|through|to)", "(?:thru|through)"],
  ["serials: a run's prefix by its case", "(r[3] === '' || low(r[3]) === low(r[1]))", "(r[3] === '' || r[3] === r[1])"],
  ["serials: a run's bare end not read", "(r[3] === '' || low(r[3]) === low(r[1]))", "(low(r[3]) === low(r[1]))"],
  ["serials: any prefix at a run's end", "(r[3] === '' || low(r[3]) === low(r[1])) && b > a", "b > a"],
  ["serials: a run of one read", "&& b > a) {", "&& b >= a) {"],
  ["serials: a run past the limit by one", "if (out.length + b - a + 1 > SN_MAX) return null;", "if (out.length + b - a > SN_MAX) return null;"],
  ["serials: no limit on a run", "        if (out.length + b - a + 1 > SN_MAX) return null;\n", ""],
  ["serials: a run's padding lost", "const w = r[2].length > 1 && r[2][0] === '0' ? r[2].length : 0;", "const w = 0;"],
  ["serials: no limit on names one by one", "      if (out.length >= SN_MAX) return null;\n", ""],
  ["serials: names one by one past the limit by one", "if (out.length >= SN_MAX) return null;", "if (out.length > SN_MAX) return null;"],
  ["serials: numbers in a row not joined", "Number(m[2]) === run.b + 1 &&", "Number(m[2]) === run.b + 2 &&"],
  ["serials: a run across prefixes", "if (m && run && m[1] === run.p && Number(m[2])", "if (m && run && Number(m[2])"],
  ["serials: a run across paddings", " && snPad(Number(m[2]), run.w) === m[2]) { run.b++;", ") { run.b++;"],
  ["serials: one shown as a run", "out.push(run.n === 1 ? run.first : run.first + ' thru ' + run.last)", "out.push(run.first + ' thru ' + run.last)"],
  ["serials: blanks kept", "      if (!t) return;\n      if (m && run", "      if (m && run"],
  ["serials: shown as typed", "    return items ? snText(items) : t;\n  }", "    return t;\n  }"],
  ["serials: roll goods by their quantity", "r = lineKind(P, l) === 'membrane' && sp.form === 'roll' ? val1(sp, 'rolls') : null;", "r = null;"],
  ["serials: part of a roll count taken", "if (r != null && Number.isInteger(r) && r > 0", "if (r != null && r > 0"],
  ["serials: roll goods of any type", "r = lineKind(P, l) === 'membrane' && sp.form === 'roll' ?", "r = sp.form === 'roll' ?"],
  ["serials: sold by area counted", "    if (unitKey(lineUnit(P, l))) return 0;\n", ""],
  ["serials: part of a unit counted", "return q != null && Number.isInteger(q) && q > 0 && q <= SN_MAX ? q : 0;", "return q != null && q > 0 && q <= SN_MAX ? q : 0;"],
  ["serials: no limit on a line", "return q != null && Number.isInteger(q) && q > 0 && q <= SN_MAX ? q : 0;", "return q != null && Number.isInteger(q) && q > 0 ? q : 0;"],
  ["serials: CT names in another case not read", "const m = /^CT-(\\d{1,9})$/i.exec(", "const m = /^CT-(\\d{1,9})$/.exec("],
  ["serials: any name ending in a number read", "const m = /^CT-(\\d{1,9})$/i.exec(", "const m = /(\\d{1,9})$/i.exec("],
  ["serials: the count kept ignored", "    Object.keys(cs).forEach((k) => { if (rec(cs[k]) && num(cs[k].sn) != null) out[k] = cs[k].sn; });\n", ""],
  ["serials: the order skipped counted", "if (!k || o.id === skip) return;", "if (!k) return;"],
  ["serials: a lower name over the count", "if (n != null && !(out[k] >= n)) out[k] = n;", "if (n != null) out[k] = n;"],
  ["serials: an empty record kept", "    if (Object.keys(m).length) l.made = m; else delete l.made;\n  }", "    l.made = m;\n  }"],
  ["serials: names never cleared", "    if (t) m.names = t; else delete m.names;\n    if (Object.keys(m).length) l.made", "    if (t) m.names = t;\n    if (Object.keys(m).length) l.made"],
  ["serials: new names last", "const m = Object.assign(t ? { names: t } : {}, rec(l.made) ? l.made : {});", "const m = Object.assign({}, rec(l.made) ? l.made : {});"],
  ["serials: an added order doesn't follow", "    o.serials = true;\n", ""],
  ["serials: names given over a line's own", "if (!n || (rec(l.made) && String(l.made.names || '').trim()) || (only && only.indexOf(l.id) < 0)) return;", "if (!n || (only && only.indexOf(l.id) < 0)) return;"],
  ["serials: one unit shown as a run", "snPut(l, n === 1 ? SN_PRE + a : SN_PRE + a + ' thru ' + SN_PRE + h[k]);", "snPut(l, SN_PRE + a + ' thru ' + SN_PRE + h[k]);"],
  ["serials: the count not kept when given", "    snKeep(doc, o.customer, h[k]);\n    return h[k] === from", "    return h[k] === from"],
  ["serials: one given said as a run", "return h[k] === from ? SN_PRE + from : SN_PRE + from", "return SN_PRE + from"],
  ["serials: nothing given said as given", "    if (!(h[k] >= from)) return '';\n", ""],
  ["serials: an order saved before follows", "if (!rec(doc) || !rec(o) || !o.serials || !rec(was)) return out;", "if (!rec(doc) || !rec(o) || !rec(was)) return out;"],
  ["serials: another customer keeps the old names", "      if (moved) items = items.map((t) => (snNo(t) != null ? take() : t));\n", ""],
  ["serials: a renamed name moved too", "items.map((t) => (snNo(t) != null ? take() : t))", "items.map(() => take())"],
  ["serials: its own names counted for the new customer", "snHigh(doc, moved ? o.id : null)", "snHigh(doc, null)"],
  ["serials: followed without a name per unit", "if (u1 !== u0 && items.length === u0) items", "if (u1 !== u0) items"],
  ["serials: more units not named", "items = u1 > u0 ? items.concat(Array.from({ length: u1 - u0 }, take)) : items.slice(0, u1);", "items = items.slice(0, u1);"],
  ["serials: fewer units keep their names", "items = u1 > u0 ? items.concat(Array.from({ length: u1 - u0 }, take)) : items.slice(0, u1);", "items = u1 > u0 ? items.concat(Array.from({ length: u1 - u0 }, take)) : items;"],
  ["serials: a new line taken as it was", "const u0 = l0 ? snUnits(P, l0) : 0, u1", "const u0 = snUnits(P, l0 || l), u1"],
  ["serials: the same names said changed", "      if (t1 === s0) return;\n", ""],
  ["serials: the count not raised on a change", "    if (n > h0 && !dry) snKeep(doc, o.customer, n);\n", ""],
  ["serials: a preview keeps the count", "if (n > h0 && !dry) snKeep(", "if (n > h0) snKeep("],
  ["serials: the line not said when several", "(ls.length > 1 ? 'line ' + (ls.findIndex(", "(false ? 'line ' + (ls.findIndex("],
  ["serials: lines counted from 0", "ls.findIndex((l) => rec(l) && l.id === x.lineId) + 1)", "ls.findIndex((l) => rec(l) && l.id === x.lineId))"],
  ["serials: names given at once kept twice", "if (b[n] == null && t[n] != null && t[n] !== M[k][n])", "if (false)"],
  ["serials: the same line's names taken for a clash", "if (b[n] == null && t[n] != null && t[n] !== M[k][n])", "if (b[n] == null && t[n] != null)"],
  ["serials: the count from one side only", "high[k] = Math.max(high[k] || 0, cs[k].sn); kept[k] = 1;", "high[k] = cs[k].sn; kept[k] = 1;"],
  ["serials: the merge's names not counted", "    Object.keys(V).forEach((k) => Object.keys(V[k]).forEach((n) => { high[k] = Math.max(high[k] || 0, Number(n)); }));\n", ""],
  ["serials: a move not in the history", "        o.history = arr(o.history).concat([{ id: 'h-sn-'", "        if (0) o.history = arr(o.history).concat([{ id: 'h-sn-'"],
  ["serials: a move not said", "        out.push({ id: o.id, label: label(o), from: snText(was), to: snText(now) });\n", ""],
  ["serials: one name moved said in the plural", "(was.length > 1 ? 'Serial numbers ' + snText(was) + ' were' : 'Serial number ' + was[0] + ' was')", "('Serial numbers ' + snText(was) + ' were')"],
  ["serials: the count not raised in a merge", "    Object.keys(kept).forEach((k) => { if (high[k] > 0) snKeep(", "    Object.keys(kept).forEach((k) => { if (0) snKeep("],
  ["serials: merges not checked", "r.serials = snMerge(base, mine, theirs, v);", "r.serials = [];"],
  ["serials: the older proposal on an order that names its units", "    if (o && o.serials) { arr(o.lines).forEach((l) => { if (l) out[l.id] = ''; }); return out; }   // named when added (November 19)\n", ""],
  ["serials: a correction's names not said", "      two(pre + 'serial numbers', ts(snShow(rec(l0.made) ? l0.made.names : '')), ts(snShow(rec(l.made) ? l.made.names : '')), txt);   // following its units (November 19)\n", ""],
  ["serials: imported shipped orders named", "const snOn = ctx.serials !== false && !o.shipments.length;", "const snOn = ctx.serials !== false;"],
  ["serials: imports always named", "const snOn = ctx.serials !== false && !o.shipments.length;", "const snOn = !o.shipments.length;"],
  ["serials: the file's names counted again", "lines.reduce((a, l) => a + (rec(l.made) && String(l.made.names || '').trim() ? 0 : snUnits(P, l)), 0)", "lines.reduce((a, l) => a + snUnits(P, l), 0)"],
  ["serials: imported orders not named", "      if (x.snOn) named.push(o);\n", ""],
  ["serials: imported orders named in the file's order", "named.slice().sort((a, b) => (num(a.receivedOn) || 0) - (num(b.receivedOn) || 0) || a.no - b.no).forEach(", "named.forEach("],
  ["serials: the file's CT names not counted", "      const high = snHigh(doc);\n      named", "      const high = {};\n      named"],
  ["serials: the column as typed", "'Serial numbers or names': ['names', 'names', 'tech']", "'Serial numbers or names': ['names', 'text', 'tech']"],
  ["serials: sorted as typed", "    if (kind === 'names') return (a, b) => words(snShow(a), snShow(b));\n", ""],
  ["serials: grouped as typed", "    if (kind === 'names') { const w = snShow(t); return { k: w.toLowerCase(), label: w }; }\n", ""],
  ["serials: the technical update names lines it was given", "(only && only.indexOf(l.id) < 0)) return;", "false) return;"],
  ["older orders: named when added counted open", "function snOpen(o) { return rec(o) && !o.serials && !o.cancelled", "function snOpen(o) { return rec(o) && !o.cancelled"],
  ["older orders: cancelled counted open", "!o.serials && !o.cancelled && !arr(o.shipments).length; }", "!o.serials && !arr(o.shipments).length; }"],
  ["older orders: shipped counted open", "!o.serials && !o.cancelled && !arr(o.shipments).length; }", "!o.serials && !o.cancelled; }"],
  ["older orders: a line with no units named", "filter((l) => rec(l) && snUnits(P, l) > 0 && !(rec(l.made)", "filter((l) => rec(l) && !(rec(l.made)"],
  ["older orders: technical's names named over", "snUnits(P, l) > 0 && !(rec(l.made) && String(l.made.names || '').trim())); }", "snUnits(P, l) > 0); }"],
  ["older orders: offered to any order", "    if (!snOpen(o) || !k) return out;\n", "    if (!k) return out;\n"],
  ["older orders: offered with no customer", "    if (!snOpen(o) || !k) return out;\n", "    if (!snOpen(o)) return out;\n"],
  ["older orders: offered from CT-1", "    let n = snHigh(doc)[k] || 0;\n", "    let n = 0;\n"],
  ["older orders: one unit offered as a run", "out[l.id] = u === 1 ? SN_PRE + a : SN_PRE + a + ' thru ' + SN_PRE + n; });", "out[l.id] = SN_PRE + a + ' thru ' + SN_PRE + n; });"],
  ["older orders: by number, not date", ".sort((a, b) => (num(a.receivedOn) == null ? 1e12 : a.receivedOn) - (num(b.receivedOn) == null ? 1e12 : b.receivedOn) || (num(a.no) || 0) - (num(b.no) || 0))", ".sort((a, b) => (num(a.no) || 0) - (num(b.no) || 0))"],
  ["older orders: no date first", "(num(a.receivedOn) == null ? 1e12 : a.receivedOn) - (num(b.receivedOn) == null ? 1e12 : b.receivedOn)", "(num(a.receivedOn) == null ? -1 : a.receivedOn) - (num(b.receivedOn) == null ? -1 : b.receivedOn)"],
  ["older orders: a tie not by number", " || (num(a.no) || 0) - (num(b.no) || 0))\n      .forEach((o) => {", ")\n      .forEach((o) => {"],
  ["older orders: no customer named", "filter((o) => snOpen(o) && custKey(o.customer) && snBare(P, o).length)", "filter((o) => snOpen(o) && snBare(P, o).length)"],
  ["older orders: nothing to name listed", "filter((o) => snOpen(o) && custKey(o.customer) && snBare(P, o).length)", "filter((o) => snOpen(o) && custKey(o.customer))"],
  ["older orders: each order from the count", "          high[k] = a + u - 1;\n", ""],
  ["older orders: units not counted", "          out.units += u;\n", ""],
  ["older orders: one line said as line 1", "map((x) => (ls.length > 1 ? 'line ' + (ls.findIndex((l) => rec(l) && l.id === x.lineId) + 1) + ' ' : '') + x.text).join('; ');", "map((x) => 'line ' + (ls.findIndex((l) => rec(l) && l.id === x.lineId) + 1) + ' ' + x.text).join('; ');"],
  ["older orders: named orders not followed", "      r.o.serials = true;\n      r.o.history", "      r.o.history"],
  ["older orders: not in the history", "      r.o.history = arr(r.o.history).concat([{ id: newId('h'), at: c.now, by: String(c.who || ''), what: 'Serial numbers given from Settings: ' + snOlderWords(r) }]);\n", ""],
  ["older orders: the counts not raised", "    Object.keys(plan.high).forEach((k) => { snKeep(", "    Object.keys(plan.high).forEach((k) => { if (0) snKeep("],
  ["older orders: when and who not kept", "    doc.numbering.snOlder = { at: c.now, by: String(c.who || ''), orders: plan.orders, units: plan.units };\n", ""],
  ["older orders: nothing to name still recorded", "    if (!plan.orders) return { orders: 0, units: 0 };\n", ""],
  ["older orders: when they were named not read", "function snOlderDone(doc) { return rec(doc) && rec(doc.numbering) && rec(doc.numbering.snOlder) ? doc.numbering.snOlder : null; }", "function snOlderDone(doc) { return null; }"],
  /* how a line was made (December 2, canvas row 8) */
  ['build: a loading not rounded half up', 'return (Math.round(Number((l * p).toPrecision(12))) / 100).toFixed(2);', 'return (Math.round(l * p) / 100).toFixed(2);'],
  ['build: a blank decal % read as 0', "if (!(l > 0) || p == null || !(p >= 0)) return '';", "if (!(l > 0) || !(p >= 0)) return '';"],
  ['build: a glue layer not ticked still written', "        if (!(rec(o) && o.on)) return;\n        say(r.k", "        if (!rec(o)) return;\n        say(r.k"],
  ['build: a membrane given decal conditions', "        if (bk !== 'all') return;\n        const ks = pressKeys(b);", "        if (false) return;\n        const ks = pressKeys(b);"],
  ['build: a membrane’s blade row not its Total blade height', "const BUILD_PROC = { membrane: 'blade' };", 'const BUILD_PROC = {};'],
  ['build: one tape said with its units', 'if (!w || L.length < 2 || !ns.length) return w;', 'if (!w || L.length < 1 || !ns.length) return w;'],
  ['build: a tape used by none still said', "return who.length ? w + ' (' + e(snText(who)) + ')' : '';", "return w + (who.length ? ' (' + e(snText(who)) + ')' : '');"],
  ['build: a unit’s notes not in italics', "const all = t && nt ? t + '. *' + e(nt) + '*' : t || (nt ? '*' + e(nt) + '*' : '');", "const all = t && nt ? t + '. ' + e(nt) : t || (nt ? e(nt) : '');"],
  ['build: the loading head with no units', "    if (rows.length) out.push({ k: 'loads'", "    if (true) out.push({ k: 'loads'"],
  ['build: no blank line between the line’s rows and its units', "    L.forEach((x, i) => { if (i && x.g !== L[i - 1].g) out.push(''); out.push(x.t); });", '    L.forEach((x) => { out.push(x.t); });'],
  ['follow: a line as written not seen as theirs', 'const i = rows.findIndex((r, j) => !held[j] && r === fr[k]);', 'const i = -1;'],
  ['follow: an edit kept while its input says the same asked instead', "        if (has(k) && w === was) { nf[k] = was; return; }\n        both.push", '        both.push'],
  ['follow: a line taken out by hand put back unasked', "        if (has(k) && w === was) { nf[k] = was; return; }\n        if (has(k)) { both.push", '        if (false) { both.push'],
  ['follow: typed before the inputs wrote it doubled', 'const i = h ? rows.findIndex((r, j) => !held[j] && r.trim().indexOf(h) === 0) : -1;', 'const i = -1;'],
  ['follow: units after the rows with no blank line', "else out.splice(j + 1, 0, { t: '', k: '' }, { t: x.t, k: k });", 'else out.splice(j + 1, 0, { t: x.t, k: k });'],
  ['follow: a row before the units with no blank line', "else out.splice(j, 0, { t: x.t, k: k }, { t: '', k: '' });", 'else out.splice(j, 0, { t: x.t, k: k });'],
  ['follow: no blank line before what was typed', "out = top.concat(out.some((r) => r.t.trim()) ? [{ t: '', k: '' }] : [], out);", 'out = top.concat(out);'],
  ['follow: blank lines left over', '    if (add.length || Object.keys(drop).length) out = noteRows(out);\n', ''],
  ['answer: kept, asked again', 'if (!use) { if (c.theirs == null) delete nf[k]; else nf[k] = c.theirs; return { v: r.v, from: nf }; }', 'if (!use) return { v: r.v, from: nf };'],
  ['settle: unanswered asked again after saving', '    r.both.forEach((c) => { if (c.theirs == null) delete nf[c.k]; else nf[c.k] = c.theirs; });\n', ''],
  ['checks: a % over 100 taken', "chk === 'pct' ? !(n >= 0 && n <= 100)", "chk === 'pct' ? !(n >= 0)"],
  ['checks: a decal size wanting a side taken', "if (!x !== !y) return f.what + ' size needs its length and width.';", ''],
  ['checks: a unit’s decal % over 100 taken', 'if (p && (v < 0 || v > 100)) return', 'if (p && v < 0) return'],
  ['checks: a membrane’s units checked', "    if (buildKind(kind) !== 'all') return '';\n", ''],
  ['keep: a glue layer kept unticked', "if (r.proc || (r.k === 'glue' && !(rec(o) && o.on))) return;\n      if (r.f.length", 'if (r.proc) return;\n      if (r.f.length'],
  ['keep: units by names no longer the line’s', "    arr(names).forEach((n) => {\n      const u = rec(us[n]) ? us[n] : {}, x = {};", "    Object.keys(us).forEach((n) => {\n      const u = rec(us[n]) ? us[n] : {}, x = {};"],
  ['units: a PO’s range read as one', 'if (m && b > a && b - a < UNITS_MAX)', 'if (false)'],
  ['units: none numbered by the number made', 'if (!out.length && Number.isInteger(c) && c > 0)', 'if (false)'],
  ['esc: a star left as a mark', "m === '*' ? '\\\\*' :", "m === '*' ? '*' :"],
  ['N-3: CCM’s process record from before still asked for', 'function procNow(kind) { return procOf(kind).filter((p) => !p[3] && p[0] !== BUILD_PROC[kind]); }', 'function procNow(kind) { return procOf(kind).filter((p) => p[0] !== BUILD_PROC[kind]); }'],
  ['notes: their names from before not read', "madeAlias('notes').filter((a) => a !== 'production notes'), NOTES_WAS)", "madeAlias('notes').filter((a) => a !== 'production notes'))"],
  /* the decal's units and presses (December 2, canvas row 9) */
  ['press: a second press not a row of its own', 'if (ks.length < 2) { out.push(r); return; }', 'if (ks.length < 3) { out.push(r); return; }'],
  ['press: its boxes not named by press', "f: r.f.map((f) => Object.assign({}, f, { what: f.pair ? w + ' ' + f.what.toLowerCase() : f.what.replace(/^Decal /, w + ' ') })) }));", 'f: r.f }));'],
  ['press: a size named as the pressure is', "what: f.pair ? w + ' ' + f.what.toLowerCase() : f.what.replace(/^Decal /, w + ' ')", "what: f.what.replace(/^Decal /, w + ' ')"],
  ['press: anything there read as a press', "for (let n = 2; rec(o['decal' + n]); n++)", "for (let n = 2; o['decal' + n]; n++)"],
  ['press: the first not counted', "const o = rec(b) ? b : {}, out = ['decal'];", "const o = rec(b) ? b : {}, out = [];"],
  ['unit: one not in the list taken', 'return f.units.indexOf(u) >= 0 ? u : dflt; }', 'return u || dflt; }'],
  ['unit: a size said in mm whatever was picked', "+ ' × ' + e(v(f.pair[1]) || '?') + ' ' + unitOf(o, f, UNIT_OLD[f.k]) : '');", "+ ' × ' + e(v(f.pair[1]) || '?') + ' mm' : '');"],
  ['unit: the pressure said in psi(g) whatever was picked', "pres && e(pres) + ' ' + unitOf(o, F('pres'), UNIT_OLD.pres)", "pres && e(pres) + ' psi(g)'"],
  ['old: a pressure saved in psi not read', "const F = (k) => r.f.find((f) => f.k === k), pres = v('pres') || v('psi');", "const F = (k) => r.f.find((f) => f.k === k), pres = v('pres');"],
  ['old: a size saved with no unit read in cm', "UNIT_OLD = { pres: 'psi(g)', a: 'mm', c: 'mm' };", "UNIT_OLD = { pres: 'psi(g)', a: 'cm', c: 'cm' };"],
  ['new: a new size starting at mm', "const UNIT_NEW = { pres: 'ft-lb', a: 'cm', c: 'cm' }", "const UNIT_NEW = { pres: 'ft-lb', a: 'mm', c: 'mm' }"],
  ['new: a new pressure starting at psi(g)', "const UNIT_NEW = { pres: 'ft-lb',", "const UNIT_NEW = { pres: 'psi(g)',"],
  ['open: a pressure saved in psi left so', "if ('psi' in o) { if (!bv(o, 'pres')) o.pres = o.psi; delete o.psi; }", 'if (false) { o.pres = o.psi; }'],
  ['open: the psi over a pressure there', "if ('psi' in o) { if (!bv(o, 'pres')) o.pres = o.psi; delete o.psi; }", "if ('psi' in o) { o.pres = o.psi; delete o.psi; }"],
  ['open: the saved build changed', "const out = rec(b) ? JSON.parse(JSON.stringify(b)) : {}, row = BUILD_ROWS.find((r) => r.press);", 'const out = rec(b) ? b : {}, row = BUILD_ROWS.find((r) => r.press);'],
  ['open: a unit given to a box with nothing in it', "if (f.units && (f.pair || [f.k]).some((x) => bv(o, x)) && !unitOf(o, f, '')) o[f.uk] = UNIT_OLD[f.k];", "if (f.units && !unitOf(o, f, '')) o[f.uk] = UNIT_OLD[f.k];"],
  ['open: a unit picked replaced', "if (f.units && (f.pair || [f.k]).some((x) => bv(o, x)) && !unitOf(o, f, '')) o[f.uk] = UNIT_OLD[f.k];", 'if (f.units && (f.pair || [f.k]).some((x) => bv(o, x))) o[f.uk] = UNIT_OLD[f.k];'],
  ['keep: a value kept without its unit', "r.f.forEach((f) => { if (f.units && (f.pair || [f.k]).some((k) => x[k])) x[f.uk] = unitOf(o, f, UNIT_NEW[f.k]); });", ''],
  ['keep: a unit kept with no value', "r.f.forEach((f) => { if (f.units && (f.pair || [f.k]).some((k) => x[k])) x[f.uk] = unitOf(o, f, UNIT_NEW[f.k]); });", 'r.f.forEach((f) => { if (f.units) x[f.uk] = unitOf(o, f, UNIT_NEW[f.k]); });'],
  ['keep: a unit picked not kept', "x[f.uk] = unitOf(o, f, UNIT_NEW[f.k]); });", 'x[f.uk] = UNIT_NEW[f.k]; });'],
  ['keep: a blank press kept', "      if (!Object.keys(x).length) return;\n      if (r.press)", "      if (!Object.keys(x).length && !r.press) return;\n      if (r.press)"],
  ['keep: the presses after a blank one not moved up', "if (r.press) { nb[presses ? 'decal' + (presses + 1) : 'decal'] = x; presses += 1; } else nb[r.k] = x;", 'nb[r.k] = x;'],
  ['check: a press after the first not checked', '    for (const r of buildRows(kind, b)) {', '    for (const r of buildRows(kind)) {'],
  ['note: a press after the first not written', "    buildRows(kind, b).forEach((r) => {\n      const o = b[r.k], v = (k) => (r.proc", "    buildRows(kind).forEach((r) => {\n      const o = b[r.k], v = (k) => (r.proc"],
];
MUTANTS.forEach(([name, from, to]) => {
  if (SRC.indexOf(from) < 0) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from kit/orders.js (update the mutant)'); return; }
  let M;
  try { M = load(SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { core(M); mergeChecksWith(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});
function mergeChecksWith(M) {
  const base = { v: 1, seq: 1043, processes: M.defaultProcesses(), orders: {} };
  const mine = clone(base), theirs = clone(base);
  mine.orders.m = order({ id: 'm', no: 1044 }); mine.seq = 1044;
  theirs.orders.t = order({ id: 't', no: 1044 }); theirs.seq = 1044;
  const r = M.merge(base, mine, theirs, MERGE.three);
  eq('mutant merge', r.value.orders.m.no, 1045);
  numberMergeChecks(M);
}
function numberMergeChecks(M) {
  const base = { v: 1, seq: 1043, processes: M.defaultProcesses(), orders: { a: order({ id: 'a', no: 1043, ref: 'RID-STK-1043' }) }, numbering: { customers: { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' } }, types: {} } };
  {
    const mine = clone(base), theirs = clone(base);
    mine.orders.m = order({ id: 'm', no: 1044, customer: 'Riverbend Fuel Cells', ref: 'RIV-MEM-1044' }); mine.seq = 1044;
    mine.numbering.customers['riverbend fuel cells'] = { name: 'Riverbend Fuel Cells', code: 'RIV' };
    theirs.orders.t = order({ id: 't', no: 1044, customer: 'Rivera Labs', ref: 'RIV-CCM-1044' }); theirs.seq = 1044;
    theirs.numbering.customers['rivera labs'] = { name: 'Rivera Labs', code: 'RIV' };
    const r = M.merge(base, mine, theirs, MERGE.three);
    eq('two new customers given one code at once: theirs keeps it; this page’s takes free letters, and its PO number its next number', [r.ok, r.value.orders.t.ref, r.value.orders.m.ref, r.value.numbering.customers['riverbend fuel cells'].code, r.value.numbering.customers['rivera labs'].code],
      [true, 'RIV-CCM-1044', 'RVR-MEM-1045', 'RVR', 'RIV']);
    eq('the caller learns both moves', r.moved.map((x) => x.fromRef + ' > ' + x.toRef), ['RIV-MEM-1044 > RIV-MEM-1045', 'RIV-MEM-1045 > RVR-MEM-1045']);
    eq('both are in the order’s history', r.value.orders.m.history.slice(-2).map((h) => h.what), ['Numbered RIV-MEM-1045: RIV-MEM-1044 was taken by an order added at the same time', 'Numbered RVR-MEM-1045: RIV was given to Rivera Labs at the same time']);
  }
  {
    const b0 = clone(base); delete b0.numbering; delete b0.orders.a.ref;
    const mine = clone(b0), theirs = clone(b0);
    mine.numbering = { customers: { 'ridgeline power': { name: 'Ridgeline Power', code: 'RID' } }, types: {} }; mine.orders.a.ref = 'RID-STK-1043';
    theirs.numbering = { customers: { 'tamarack energy': { name: 'Tamarack Energy', code: 'TAM' } } };
    const r = M.merge(b0, mine, theirs, MERGE.three);
    eq('numbering started on both sides at once: both codes kept', [r.ok, Object.keys(r.value.numbering.customers).sort(), r.value.orders.a.ref], [true, ['ridgeline power', 'tamarack energy'], 'RID-STK-1043']);
  }
}

/* ---------------------------------------------------------- Orders as a key-result source (Patch 3)
   RD (rdcore.js) reads the orders for a key result on its own, since the Hub and the broker load no ORD. Its copies
   of these rules must agree with ORD's: the date an order is held to, working days, when the agreement and the
   payment are done, what a shipment and a payment count. Generated orders, compared one by one; then mutants of
   rdcore.js that the comparison must catch. (RD dates a payment in full by the payment that first covered the
   invoice, ORD by the last payment: the same day unless money arrives after it is paid, which these orders avoid.) */
const RD_SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'rdcore.js'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };
const RD_TODAY = D('2026-12-16');   // a Wednesday
/* the product-type spec (November 14): orders of every type, their spec values drawn at random (a fixed seed) from a
   few numbers, so filters repeat; some sizes kept from before a change of form, some not a number, some choices not one
   of their options; a line typed by itself, by its product in Planning, or both (its own wins) */
const SPEC_KINDS = ORD.KINDS.map((k) => k[0]);
const PK = Object.assign({}, P, { products: P.products.concat(SPEC_KINDS.map((k) => ({ id: 'PK-' + k, name: 'A ' + k, kind: k }))) });
function genSpecOrders() {
  let seed = 20261114;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const NUMS = [0, 0.3, 0.4, 2, 12, 22, 25, 50, 70.7, 100, 150, 300, 1000];
  /* a membrane line's unit, in turn (November 15): an area unit gives the membrane for the order when no size does */
  const MEM_UNITS = ['m²', 'cm2', 'samples', '', 'sq ft', 'rolls'];
  let mu = 0;
  const lineOf = (kind, j) => {
    const sp = {};
    ORD.specOf(kind).forEach((g) => g.fields.forEach((f) => {
      const r = rnd();
      if (f.kind === 'sizes' && r < 0.85) { sp[f.key] = {}; f.axes.forEach((a) => { sp[f.key][a] = rnd() < 0.05 ? '12' : pick(NUMS); }); if (f.tol && rnd() < 0.5) sp[f.key].tol = 0.5; }
      else if (f.kind === 'choice' && r < 0.7) sp[f.key] = r < 0.07 ? 'stale' : pick(f.opts)[0];
      else if (f.kind === 'flag' && r < 0.6) sp[f.key] = rnd() < 0.5;
    }));
    const l = { id: 'l' + j, qty: pick([undefined, 0, 1, 2, 6, 40]), unitPrice: 100, spec: sp };
    if (j % 3 === 0) l.kind = kind; else if (j % 3 === 1) l.productId = 'PK-' + kind; else { l.kind = kind; l.productId = 'PK-' + pick(SPEC_KINDS); }
    if (kind === 'membrane') {
      const u = MEM_UNITS[mu++ % MEM_UNITS.length];
      l.unit = u;
      if ((u === 'm²' || u === 'sq ft') && mu % 2) { delete l.spec.size; delete l.spec.form; }   // ordered by area, no sizes
    }
    return l;
  };
  const out = [];
  for (let i = 0; i < 60; i++) {
    const n = 1 + Math.floor(rnd() * 3), lines = [];
    for (let j = 0; j < n; j++) lines.push(lineOf(pick(SPEC_KINDS), j));
    const o = { id: 'k' + i, no: 4000 + i, customer: 'Customer ' + (i % 5), receivedOn: D('2026-11-02') + (i % 20), shipBy: D('2026-12-18'), lines: lines, shipments: [], payments: [], steps: [], requirements: [] };
    if (i % 9 === 4) o.cancelled = { at: 1, by: 'sam@x.com', reason: 'Withdrawn' };
    out.push(o);
  }
  return out;
}
/* what the order sheet shows of a line's spec (specCalcs) is what calcNum works out, as each item rounds it */
{
  const CALC_TEXT = { membrane: { areaEach: [['each'], 2], m2: [['order', 'roll'], 3] },
    ccm: { memArea: [['mem'], 2], actArea: [['act'], 2], actShare: [['act'], 1], border: [['border'], 2], memM2: [['memOrder'], 3], anMg: [['anMetal'], 2], anG: [['anMetal'], 3], caMg: [['caMetal'], 2], caG: [['caMetal'], 3] },
    stack: { current: [['current'], 1], h2: [['h2'], 2], limitKw: [['limit'], 2] }, system: { h2: [['h2'], 1], water: [['water'], 2] } };
  CALC_TEXT.uccm = CALC_TEXT.mea = CALC_TEXT.ccm;
  /* as the sheet rounds it, to a unit in its last place (the sheet rounds the value as worked, calcNum to 12 figures,
     so -5.175000000000001 shows -5.18 where -5.175 rounds to -5.17) */
  const shown = (x, d) => Number((Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toPrecision(6));
  const bad = [], seen = {};
  let n = 0;
  genSpecOrders().forEach((o) => o.lines.forEach((l) => {
    const kind = ORD.lineKind(PK, l), items = ORD.specCalcs(PK, l);
    ORD.calcFields(kind).forEach((c) => {
      let v = ORD.calcNum(PK, l, c.calc), t = CALC_TEXT[kind][c.calc];
      if (v == null || !t) return;
      /* a roll's area (November 15): the sheet shows it in m², beside the order's ("40 m², 2 × 20 m²") */
      if (kind === 'membrane' && c.calc === 'areaEach' && l.spec && l.spec.form === 'roll') { t = [['roll'], 3]; v = v / 10000; }
      const it = items.find((x) => t[0].indexOf(x.key) >= 0), nums = it ? (it.text.match(/-?\d[\d,]*(\.\d+)?/g) || []).map((s) => Number(s.replace(/,/g, ''))) : [];
      if (!nums.some((x) => Math.abs(x - shown(v, t[1])) <= Math.max(Math.pow(10, -t[1]), Math.abs(v) * 1e-5) * 1.0001)) bad.push(o.id + '/' + l.id + ' ' + c.calc + ' ' + v + ' "' + (it ? it.text : '(none)') + '"');
      n++; seen[kind + '.' + c.calc] = 1;
    });
  }));
  eq('calcNum works out what the order sheet shows, for every type', bad, []);
  ok(n > 150 && Object.keys(CALC_TEXT).every((k) => Object.keys(CALC_TEXT[k]).every((c) => seen[k + '.' + c])), 'every value the sheet shows, worked out at least once (' + n + ')');
  eq('the types\' sizes, an axis a value; a MEA\'s layers never a UCCM\'s', [ORD.specNumFields('membrane').map((f) => f.key + '.' + f.axis).slice(0, 5), ORD.specNumFields('uccm').some((f) => f.key === 'gdlAThick'),
    ORD.specNumFields('mea').some((f) => f.key === 'gdlAThick'), ORD.specNumFields('stack').find((f) => f.key === 'footprint').label], [['size.L', 'size.W', 'rollW.V', 'rollL.V', 'rolls.V'], false, true, 'Footprint, length']);
  const fs1 = ORD.specFilters(PK, [{ lines: [{ kind: 'membrane', spec: { thick: { V: 12 }, use: 'ez', form: 'stale', scavenger: true } }, { kind: 'membrane', spec: { thick: { V: 12 } } }] },
    { lines: [{ kind: 'membrane', spec: { form: 'roll', thick: { V: 25 }, rollW: { V: 300 }, size: { L: 1, W: 1 } } }] }, { cancelled: { at: 1 }, lines: [{ kind: 'membrane', spec: { thick: { V: 50 } } }] }], 'membrane');
  eq('the spec values a type\'s orders have, each order once: a choice not made or not one of its options its default; not the cancelled order\'s',
    fs1.map((x) => [x.label, x.n]), [['Form: Samples, cut to size', 1], ['Form: Roll goods', 1], ['Roll width: 300 mm', 1], ['Thickness: 12 µm', 1], ['Thickness: 25 µm', 1], ['What it’s for: Electrolyzer', 1], ['Radical scavenger (cerium)', 1]]);
  eq('a filter as a key result keeps it', fs1[0], { key: 'form', v: 'samples', label: 'Form: Samples, cut to size', n: 1, def: 'samples', opts: ['samples', 'roll'] });
}
function genOrders() {
  const out = [];
  const asks = [null, D('2026-12-11')];
  const answers = [null, { answer: 'agree', shipOn: D('2026-12-04') }, { answer: 'agree', shipOn: D('2026-12-18') },
    { answer: 'deviate', shipOn: D('2026-12-18'), customer: 'accepted' }, { answer: 'deviate', shipOn: D('2026-12-18') }, { answer: 'pushback' }];
  const recs = [D('2026-11-30'), D('2026-12-02'), D('2026-12-03'), D('2026-12-14'), D('2026-12-15')];
  const ships = [D('2026-12-04'), D('2026-12-11'), D('2026-12-14')];
  let i = 0;
  ['need', 'want', 'tentative'].forEach((firm) => asks.forEach((ask) => answers.forEach((a) => ['', 'waiting', 'approved'].forEach((ap) => {
    const o = order({ id: 'g' + i, no: 2000 + i, firmness: firm, shipBy: ask, receivedOn: recs[i % 5] });
    const st = o.steps.find((x) => x.done === 'answer');
    const on = Math.min(o.receivedOn + [1, 2, 4, 6][i % 4], RD_TODAY);
    if (a) o.agreement = Object.assign({ on: on, by: 'priya@x.com' }, clone(a));
    if (ap) { st.approver = { kind: 'cto' }; if (o.agreement) o.agreement.approval = ap === 'approved' ? { state: 'approved', on: Math.min(on + (i % 3), RD_TODAY), by: 'corey@x.com' } : { state: 'waiting' }; }
    if (i % 7 === 3) { st.skipCatalog = true; o.requirements = []; }
    /* November 13: only checks made from the spec, which don't need agreement on a From stock order, unless off the catalog */
    if (i % 7 === 5) { st.skipCatalog = true; o.requirements = o.requirements.map((q) => Object.assign({}, q, { fromSpec: { lineId: 'l1', key: 'k' } })); if (i % 14 === 12) o.offCatalog = true; }
    if (i % 11 === 5) st.skipped = { on: o.receivedOn, by: 'priya@x.com', reason: 'Not needed' };
    o.lines = [{ id: 'l1', productId: 'PRD-1', modelId: 'MDL-1', qty: 3, unitPrice: 1000 + i }, { id: 'l2', desc: 'Spares kit', qty: 2, unitPrice: 50 }];
    if (i % 3 === 1) o.lines.push({ id: 'l3', custom: true, desc: '32-cell stack, custom manifold', qty: 2, unitPrice: 50000, note: 'Manifold per drawing RP-M-12' });
    o.shipments = ships.slice(0, (i >> 1) % 4).map((d, j) => ({ id: o.id + 's' + j, on: d, lines: [{ lineId: 'l1', qty: 1 }].concat(j === 0 && i % 10 !== 9 ? [{ lineId: 'l2', qty: 2 }] : [], i % 3 === 1 && j === 1 ? [{ lineId: 'l3', qty: 2 }] : []), by: 'priya@x.com' }));
    if (i % 8 === 6 && o.shipments.length) o.acceptance = { on: o.shipments[o.shipments.length - 1].on + 3, by: 'sam@x.com' };
    if (i % 16 === 14 && o.acceptance) Object.assign(o.acceptance, { verdict: 'rejects', condition: 'damaged' });   // November 13: rejected on arrival
    if (i % 3 !== 0) {
      const amt = ORD.value(o), half = Math.round(amt / 2);
      o.invoice = { number: 'INV-' + i, amount: amt, on: D('2026-12-01'), dueOn: [D('2026-12-09'), D('2026-12-16'), D('2026-12-21')][(i >> 2) % 3] };
      const pays = [[], [[D('2026-12-08'), amt]], [[D('2026-12-08'), half], [D('2026-12-16'), amt - half]], [[D('2026-12-10'), 100]]][(i >> 1) % 4];
      o.payments = pays.map((x, j) => ({ id: o.id + 'p' + j, on: x[0], amount: x[1], by: 'sam@x.com' }));
    }
    /* November 13, Patch 3: a payment schedule, each milestone its own invoice (30% with the order, 50% on shipping, 20% on
       delivery), sent as its step is done, due in 10 or 30 days; paid naming the invoice, or not and spilling over */
    if (i % 6 === 2) {
      delete o.invoice;
      o.payPlan = [{ id: 'mp', share: 30, at: 'po' }, { id: 'ms', share: 50, at: 'ship' }, { id: 'md', share: 20, at: 'deliver' }];
      const amts = ORD.msAmounts(o), net = [10, 30][(i >> 3) % 2], si = ORD.shipInfo(o), k = (i >> 1) % 4, pk = (i >> 2) % 4;
      if (k >= 1) o.payPlan[0].invoice = { number: 'M' + i + 'a', amount: i % 12 === 2 ? Math.floor(amts.mp) : amts.mp, on: o.receivedOn, dueOn: o.receivedOn + net };   // some sent for whole dollars
      if (k >= 2 && si.all) o.payPlan[1].invoice = { number: 'M' + i + 'b', amount: amts.ms, on: si.last.on, dueOn: si.last.on + net };
      if (k >= 3 && ORD.delivered(o)) o.payPlan[2].invoice = { number: 'M' + i + 'c', amount: amts.md, on: o.acceptance.on, dueOn: o.acceptance.on + net };
      o.payments = pk === 1 ? [{ id: o.id + 'q0', on: D('2026-12-08'), amount: amts.mp, invoiceId: 'mp', by: 'sam@x.com' }]
        : pk === 2 ? [{ id: o.id + 'q0', on: D('2026-12-10'), amount: Math.round(ORD.value(o) * 40) / 100, by: 'sam@x.com' }, { id: o.id + 'q1', on: D('2026-12-15'), amount: 1000, invoiceId: 'ms', by: 'sam@x.com' }]
        : pk === 3 ? [{ id: o.id + 'q0', on: D('2026-12-09'), amount: Math.round(amts.mp * 50) / 100, invoiceId: 'mp', by: 'sam@x.com' }, { id: o.id + 'q1', on: D('2026-12-12'), amount: 2000, invoiceId: 'ms', by: 'sam@x.com' }, { id: o.id + 'q2', on: null, amount: 500, by: 'sam@x.com' }] : [];
    }
    if (i % 13 === 7) o.cancelled = { at: 1, by: 'sam@x.com', reason: 'Withdrawn' };
    /* November 10: the expected ship date moves with a late build, a build expected later, or the Shipped gate moved */
    const bs = o.steps.find((x) => x.done === 'manual'), ss = o.steps.find((x) => x.done === 'shipped');
    if (i % 5 === 2) bs.doneOn = Math.min(o.receivedOn + 3, RD_TODAY);
    if (i % 4 === 1) ss.expectedOn = D('2026-12-22');
    if (i % 6 === 4) bs.expectedOn = D('2026-12-17');
    if (i % 9 === 4 && ORD.committedShip(o) != null) o.shipments = [{ id: o.id + 'sx', on: ORD.committedShip(o), lines: o.lines.map((l) => ({ lineId: l.id, qty: l.qty })), by: 'priya@x.com' }];   // in full, on its date
    out.push(o); i++;
  }))));
  return out;
}
function rdChecks(RD) {
  const all = genOrders(), live = all.filter((o) => !o.cancelled);
  const src = { portfolio: P, docs: {}, today: RD_TODAY, todayIso: '2026-12-16', orders: { v: 1, seq: 3000, processes: {}, orders: {} } };
  all.forEach((o) => { src.orders.orders[o.id] = o; });
  const res = (each, measure, stat, extra) => RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat,
    pull: Object.assign({ v: 1, each: each, measure: measure, scope: { orders: 'all', product: '', quarter: '' }, follow: true, exclude: [] }, extra || {}) }, src) || { items: [], value: null };
  const states = (r) => r.items.map((x) => x.id + ':' + (x.counts ? x.state : x.why));
  const seen = (r) => Array.from(new Set(r.items.map((x) => (x.counts ? x.state : x.why)))).sort();
  /* shipments, against the date ORD holds each order to */
  const ship = res('shipment', 'shipOnTime', 'share'), wantShip = [];
  live.forEach((o) => { const ref = ORD.committedShip(o); (o.shipments || []).forEach((x) => wantShip.push(x.id + ':' + (ref == null ? 'noShipDate' : x.on <= ref ? 'ontime' : 'late'))); });
  eq('RD: each shipment on or before the date ORD holds its order to', states(ship), wantShip);
  eq('RD: the generated orders reach every shipment state', seen(ship), ['late', 'noShipDate', 'ontime']);
  /* the agreement, done as ORD marks the step (its approval included), within n working days of the PO */
  const agreeWant = (n) => live.map((o) => {
    const r = ORD.steps(o, P, USERS).find((x) => x.step.done === 'answer');
    if (r.skipped) return o.id + ':noAgreement';
    if (r.done) return o.id + ':' + (ORD.wdBetween(o.receivedOn, r.on) <= n ? 'within' : 'late');
    return o.id + ':' + (ORD.wdBetween(o.receivedOn, RD_TODAY) > n ? 'late' : 'notAnswered');
  });
  const agr = res('order', 'agreedIn', 'share');
  eq('RD: agreed within 2 working days, as ORD dates the agreement', states(agr), agreeWant(2));
  eq('RD: within 4 working days', states(res('order', 'agreedIn', 'share', { n: 4 })), agreeWant(4));
  eq('RD: the generated orders reach every agreement state', seen(agr), ['late', 'noAgreement', 'notAnswered', 'within']);
  /* invoices, paid in full by their due date as ORD marks Paid */
  const paid = res('order', 'paidInTerms', 'share');
  const ivState = (iv) => (!iv.invoiced ? 'notInvoiced' : iv.paidOn != null ? (iv.paidOn <= iv.dueOn ? 'interms' : 'late') : RD_TODAY > iv.dueOn ? 'late' : 'notDue');
  const perInv = (o, f) => ORD.invoices(o).map((iv) => o.id + '/' + iv.id + ':' + f(iv));
  const plans = live.filter(ORD.hasPlan);
  eq('RD: the generated orders on a schedule: invoices sent, paid in full, in part, over their own and none', [plans.length, plans.some((o) => ORD.invoices(o).every((iv) => iv.invoiced)),
    plans.some((o) => ORD.invoices(o).some((iv) => iv.paidOn != null)), plans.some((o) => ORD.invoices(o).some((iv) => iv.invoiced && iv.paid > 0 && iv.balance > 0)), plans.some((o) => o.payments.some((p) => !p.invoiceId))],
    [16, true, true, true, true]);
  eq('RD: a schedule\'s invoices, each paid within terms or not, as ORD allocates the payments', states(paid).filter((x) => x.indexOf('/') > 0), [].concat(...plans.map((o) => perInv(o, ivState))));
  ok(new Set([].concat(...plans.map((o) => ORD.invoices(o).map(ivState)))).size === 4, 'the schedules reach every payment state');
  eq('RD: invoices paid within terms, as ORD marks Paid', states(paid).filter((x) => x.indexOf('/') < 0), live.filter((o) => !ORD.hasPlan(o)).map((o) => {
    if (!o.invoice) return o.id + ':notInvoiced';
    const r = ORD.steps(o, P, USERS).find((x) => x.step.done === 'paid');
    if (r.done) return o.id + ':' + (r.on <= o.invoice.dueOn ? 'interms' : 'late');
    return o.id + ':' + (RD_TODAY > o.invoice.dueOn ? 'late' : 'notDue');
  }));
  eq('RD: the generated orders reach every payment state', seen(paid), ['interms', 'late', 'notDue', 'notInvoiced']);
  /* what they count */
  eq('RD: order value received, as ORD totals the lines', res('order', 'booked', 'sum').value, Math.round(live.reduce((a, o) => a + ORD.value(o), 0) * 100) / 100);
  eq('RD: units shipped, catalog products and custom items, as ORD counts units', res('shipment', 'unitsShipped', 'sum').value,
    live.reduce((a, o) => { const got = ORD.shippedOf(o); return a + o.lines.filter(ORD.isUnitLine).reduce((b, l) => b + (got[l.id] || 0), 0); }, 0));
  ok(live.some((o) => o.lines.some(ORD.isCustom) && (ORD.shippedOf(o).l3 || 0) > 0), 'the generated orders ship custom items');
  eq('RD: cash collected, as ORD adds the payments', res('payment', 'cash', 'sum').value, live.reduce((a, o) => a + ORD.paidSum(o), 0));
  eq('RD: the generated orders: 108, 8 cancelled', [all.length, all.length - live.length], [108, 8]);
  /* the readings added November 10, each against ORD */
  const doneOn = (o) => { const si = ORD.shipInfo(o); return si.all && si.last ? si.last.on : null; };
  const cents = (x) => Math.round(x * 100) / 100;
  const priced = (o, qtyOf) => cents(o.lines.reduce((a, l) => a + ORD.lineTotal(Object.assign({}, l, { qty: qtyOf(l) })), 0));
  const nums = (r) => r.items.map((x) => x.id + ':' + (x.counts ? (x.state || x.num) : x.why));
  eq('RD: value shipped, each shipment at its lines\' prices', nums(res('shipment', 'valueShipped', 'sum')),
    [].concat(...live.map((o) => (o.shipments || []).map((sh) => sh.id + ':' + priced(o, (l) => sh.lines.filter((x) => x.lineId === l.id).reduce((a, x) => a + x.qty, 0))))));
  const held = (o) => ORD.committedShip(o);
  eq('RD: complete and on time, as ORD ships an order in full', nums(res('order', 'completeOnTime', 'share')), live.map((o) => {
    const ref = held(o), comp = doneOn(o);
    if (ref == null) return o.id + ':noShipDate';
    if (comp == null && !(RD_TODAY > ref)) return o.id + ':notDue';
    return o.id + ':' + (comp != null && comp <= ref ? 'ontime' : 'late');
  }));
  const lateWant = live.map((o) => { const ref = held(o), comp = doneOn(o); if (ref == null) return o.id + ':noShipDate'; if (comp == null && !(RD_TODAY > ref)) return o.id + ':notDue'; return o.id + ':' + Math.max(0, ORD.wdBetween(ref, comp != null ? comp : RD_TODAY)); });
  eq('RD: working days late, so far for one still open', nums(res('order', 'wdLate', 'max')), lateWant);
  ok(lateWant.some((x) => /:[1-9]/.test(x)) && live.some((o) => doneOn(o) == null && held(o) != null && RD_TODAY > held(o)), 'the generated orders are late, some still open');
  const slipWant = live.map((o) => {
    if (doneOn(o) != null) return o.id + ':shippedAll';
    if (held(o) == null) return o.id + ':noShipDate';
    return o.id + ':' + Math.max(0, ORD.wdBetween(held(o), ORD.view(o, env(RD_TODAY)).expectedShip));
  });
  eq('RD: forecast slip, against ORD\'s expected ship date', nums(res('order', 'forecastSlip', 'max')), slipWant);
  ok(new Set(slipWant.map((x) => x.split(':')[1])).size >= 4, 'the generated orders slip by several amounts');
  const agreeRow = (o) => ORD.steps(o, P, USERS).find((x) => x.step.done === 'answer');
  eq('RD: backlog, the value not shipped of orders not waiting on agreement', nums(res('order', 'backlog', 'sum')), live.map((o) => {
    if (doneOn(o) != null) return o.id + ':shippedAll';
    const r = agreeRow(o);
    if (r && !r.done) return o.id + ':notAgreed';
    const got = ORD.shippedOf(o);
    return o.id + ':' + cents(ORD.value(o) - priced(o, (l) => Math.min(l.qty, got[l.id] || 0)));
  }));
  eq('RD: amount owed and overdue, as ORD keeps the balance, each invoice of a schedule on its own', [nums(res('order', 'owed', 'sum')), nums(res('order', 'overdue', 'sum'))], [[].concat(...live.map((o) => {
    if (ORD.hasPlan(o)) return perInv(o, (iv) => (iv.balance == null ? 'notInvoiced' : iv.balance <= 0.005 ? 'paid' : iv.balance));
    const b = ORD.balance(o);
    return [o.id + ':' + (b == null ? 'notInvoiced' : b <= 0.005 ? 'paid' : b)];
  })), [].concat(...live.map((o) => {
    if (ORD.hasPlan(o)) return perInv(o, (iv) => (iv.balance == null ? 'notInvoiced' : iv.balance <= 0.005 ? 'paid' : RD_TODAY > iv.dueOn ? iv.balance : 'notDue'));
    const b = ORD.balance(o);
    return [o.id + ':' + (b == null ? 'notInvoiced' : b <= 0.005 ? 'paid' : RD_TODAY > o.invoice.dueOn ? b : 'notDue')];
  }))]);
  eq('RD: value invoiced, each invoice of a schedule on its own', nums(res('order', 'invoiced', 'sum')), [].concat(...live.map((o) => (ORD.hasPlan(o) ? perInv(o, (iv) => (iv.invoiced ? iv.amount : 'notInvoiced')) : [o.id + ':' + (o.invoice ? o.invoice.amount : 'notInvoiced')]))));
  const pbv = res('order', 'paidInTerms', 'shareByValue'), pcnt = pbv.items.filter((x) => x.counts), wOf = (x) => (x.inv ? x.inv.amount : ORD.value(x.ord));
  eq('RD: share by value: an invoice of a schedule weighs its own amount', cents(pbv.value), cents(100 * pcnt.filter((x) => x.state === 'interms').reduce((a, x) => a + wOf(x), 0) / pcnt.reduce((a, x) => a + wOf(x), 0)));
  ok(live.some((o) => o.invoice && o.invoice.dueOn === RD_TODAY && ORD.balance(o) > 0), 'an invoice due today, unpaid: not overdue yet');
  eq('RD: days to get paid, as ORD marks Paid; each invoice of a schedule from its own covering payment', nums(res('order', 'daysToPaid', 'average')), [].concat(...live.map((o) => {
    if (ORD.hasPlan(o)) return perInv(o, (iv) => (!iv.invoiced ? 'notInvoiced' : iv.paidOn == null ? 'notPaid' : iv.paidOn - iv.on));
    if (!o.invoice) return [o.id + ':notInvoiced'];
    const r = ORD.steps(o, P, USERS).find((x) => x.step.done === 'paid');
    return [o.id + ':' + (r.done ? r.on - o.invoice.on : 'notPaid')];
  })));
  eq('RD: lead time, PO to shipped complete', nums(res('order', 'leadTime', 'median')), live.map((o) => { const comp = doneOn(o); return o.id + ':' + (comp == null ? 'notShipped' : ORD.wdBetween(o.receivedOn, comp)); }));
  eq('RD: days to agree, as ORD dates the agreement', nums(res('order', 'daysToAgree', 'average')), live.map((o) => {
    const r = agreeRow(o);
    if (r.skipped) return o.id + ':noAgreement';
    return o.id + ':' + (r.done ? ORD.wdBetween(o.receivedOn, r.on) : 'notAnswered');
  }));
  const byVal = res('order', 'completeOnTime', 'shareByValue'), cnt = byVal.items.filter((x) => x.counts);
  eq('RD: share by value weighs each order by its value', cents(byVal.value), cents(100 * cnt.filter((x) => x.state === 'ontime').reduce((a, x) => a + ORD.value(x.ord), 0) / cnt.reduce((a, x) => a + ORD.value(x.ord), 0)));
  eq('RD: orders received, each once', res('order', 'received', 'count').value, live.length);
  /* milestones from orders (November 10, Patch B): a key result's step done when its order reaches a step, as ORD
     marks that step; part way, the share of units shipped or of the invoice paid, never 100 short of done */
  const KINDS = { answer: 1, shipped: 1, accepted: 1, invoiced: 1, paid: 1 };
  const unitShare = (o) => {
    const got = ORD.shippedOf(o), ls = o.lines.filter((l) => l.qty > 0), un = ls.filter(ORD.isUnitLine), use = un.length ? un : ls, q = use.reduce((a, l) => a + l.qty, 0);
    return q ? Math.min(99, Math.round(10000 * use.reduce((a, l) => a + Math.min(l.qty, got[l.id] || 0), 0) / q) / 100) : 0;
  };
  const atWant = (o, at) => {
    const r = ORD.steps(o, P, USERS).find((x) => (KINDS[at] ? x.step.done === at : x.step.id === at));
    if (r && r.done) return 100;
    if (at === 'shipped') return unitShare(o);
    if (at === 'paid' && ORD.hasPlan(o)) { const ivs = ORD.invoices(o), tot = ivs.reduce((a, x) => a + x.amount, 0), pd = ivs.reduce((a, x) => a + x.paid, 0); return tot > 0 ? Math.max(0, Math.min(99, Math.round(10000 * pd / tot) / 100)) : 0; }
    if (at === 'paid') return o.invoice && o.invoice.amount > 0 ? Math.max(0, Math.min(99, Math.round(10000 * ORD.paidSum(o) / o.invoice.amount) / 100)) : 0;
    return 0;
  };
  ['answer', 'build', 'shipped', 'accepted', 'invoiced', 'paid', 'invoice', 'pay'].forEach((at) => {
    const got = live.map((o) => RD.ordMilestoneCompletion(o, at));
    eq('RD: a milestone done when its order reaches "' + at + '", as ORD marks the step', live.map((o, j) => o.id + ':' + got[j]), live.map((o) => o.id + ':' + atWant(o, at)));
    ok(got.indexOf(100) >= 0 && got.indexOf(0) >= 0, 'the generated orders reach "' + at + '" and not');
  });
  ok(live.some((o) => RD.ordMilestoneCompletion(o, 'shipped') === 99), 'every unit shipped, the spares kit not: 99');
  {
    /* a system (Patch 3): no Invoiced step; invoiced once every milestone is, paid part way by the share paid */
    const sp = ORD.defaultProcesses().system;
    const so = order({ id: 'gs', processId: 'system', steps: clone(sp.steps), payPlan: ORD.planFor(sp, sp.steps), lines: [{ id: 'l1', productId: 'PRD-1', qty: 1, unitPrice: 690000 }] });
    const pre = [RD.ordMilestoneCompletion(so, 'invoiced'), RD.ordMilestoneCompletion(so, 'paid')];
    so.payPlan.forEach((m, j) => { m.invoice = { number: 'S' + j, amount: [207000, 414000, 69000][j], on: D('2026-11-02') + j, dueOn: D('2026-12-02') + j }; });
    so.payments = [{ id: 'sp', on: D('2026-11-20'), amount: 345000 }];
    eq('RD: a system’s schedule: invoiced once all three are, paid by the share of the order paid', [pre, RD.ordMilestoneCompletion(so, 'invoiced'), RD.ordMilestoneCompletion(so, 'paid'), RD.ordStepDueOn(so, so.steps.find((s) => s.id === 'pay'))],
      [[0, 0], 100, 50, D('2026-12-04')]);
  }
  ok(live.some((o) => { const c = RD.ordMilestoneCompletion(o, 'shipped'); return c > 0 && c < 99; }) && live.some((o) => { const c = RD.ordMilestoneCompletion(o, 'paid'); return c > 0 && c < 99; }), 'part shipped; part paid');
  const msKr = (extra) => Object.assign({ id: 'KR-m', trackingType: 'milestone', creditMode: 'partial', steps: all.map((o, j) => ({ id: 's' + j, name: 'PO-' + o.no, orderId: o.id, orderAt: 'shipped', weight: null, completion: 0 })) }, extra || {});
  const docs = { __pullSrc: src };
  eq('RD: a cancelled order\'s step leaves the key result', RD.milestoneLiveSteps(msKr(), docs).map((x) => x.orderId), live.map((o) => o.id));
  const mean = live.reduce((a, o) => a + atWant(o, 'shipped'), 0) / live.length;
  ok(Math.abs(RD.milestoneKrScore(msKr(), docs) - mean) < 1e-9, 'RD: equal weights, by units: the mean of the orders\' shares shipped');
  const V = live.reduce((a, o) => a + ORD.value(o), 0), byValue = live.reduce((a, o) => a + ORD.value(o) * atWant(o, 'shipped'), 0) / V;
  ok(Math.abs(RD.milestoneKrScore(msKr({ orderWeight: 'value' }), docs) - byValue) < 0.5, 'RD: by value: each order weighs its share of the value (' + byValue.toFixed(2) + ')');
  eq('RD: by value, the weights total 100', Math.round(RD.milestoneLiveSteps(msKr({ orderWeight: 'value' }), docs).reduce((a, x) => a + x.weight, 0) * 100) / 100, 100);
  /* a target from the orders (November 13): the engine dates every step as ORD does, and works the targets out from
     those dates */
  eq('RD: every step\'s due date, as ORD dates it', live.map((o) => o.steps.map((st) => RD.ordStepDueOn(o, st))), live.map((o) => ORD.steps(o, P, USERS).map((x) => x.due)));
  ok(live.some((o) => o.acceptance) && live.some((o) => ORD.shipInfo(o).all && ORD.shipInfo(o).last.on !== ORD.committedShip(o)), 'the generated orders are accepted, and ship complete off their date');
  ok(live.some((o) => ORD.rejected(o) && !ORD.isClosed(o)), 'one is rejected on arrival');
  const tgt = (each, measure, stat, extra, sc) => RD.pulledTarget({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat, target: null,
    pull: Object.assign({ v: 1, each: each, measure: measure, scope: Object.assign({ orders: 'all', product: '', quarter: '' }, sc || {}), follow: true, exclude: [] }, extra || {}) }, src, { fresh: true });
  /* a total of value or units shipped, value invoiced or cash collected, left blank (November 18): what the POs received
     in its period ask for, the figure on the POs gives; every generated PO arrived this quarter (Q4 2026), none next */
  const val = (each, measure, sc) => { const r = RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: 'sum',
    pull: { v: 1, each: each, measure: measure, scope: Object.assign({ orders: 'all', product: '', quarter: '' }, sc || {}), follow: true, exclude: [] } }, src, { fresh: true }); return r && r.value != null ? cents(r.value) : null; };
  const QD = { '': [null, null], current: [D('2026-10-01'), D('2026-12-31')], next: [D('2027-01-01'), D('2027-03-31')], '2026Q3': [D('2026-07-01'), D('2026-09-30')] };
  const poWant = (measure, qk) => {
    const se = QD[qk], inP = (o) => se[0] == null || (o.receivedOn != null && o.receivedOn >= se[0] && o.receivedOn <= se[1]);
    let sum = 0, n = 0;
    live.forEach((o) => {
      if (!inP(o)) return;
      const ul = o.lines.filter(ORD.isUnitLine), d = measure === 'unitsShipped' ? (ul.length ? ul : o.lines).reduce((a, l) => a + (l.qty || 0), 0) : ORD.value(o);
      if (d > 0.005) { sum += d; n++; }
    });
    return n ? [cents(sum), n] : null;
  };
  const tv = (t) => (t ? [t.target, t.n] : null);
  [['shipment', 'valueShipped'], ['shipment', 'unitsShipped'], ['order', 'invoiced'], ['payment', 'cash']].forEach((x) => {
    eq('RD: ' + x[1] + ' any time: what every PO asks for, as ORD values it', tv(tgt(x[0], x[1], 'sum')), poWant(x[1], ''));
    eq('RD: ' + x[1] + ' this quarter and next: what the POs received in it ask for', [tv(tgt(x[0], x[1], 'sum', null, { quarter: 'current' })), tv(tgt(x[0], x[1], 'sum', null, { quarter: 'next' }))],
      [poWant(x[1], 'current'), poWant(x[1], 'next')]);
  });
  ok(poWant('valueShipped', 'current') && !poWant('valueShipped', 'next') && poWant('valueShipped', '')[0] === poWant('valueShipped', 'current')[0], 'every generated PO arrived this quarter, none next');
  const QKS = ['', 'current', 'next', '2026Q3'];
  eq('RD: the same numbers as on the POs, order value received and units ordered, for the same orders in every period (Corey, November 18)',
    QKS.map((qk) => [['shipment', 'valueShipped'], ['order', 'invoiced'], ['payment', 'cash'], ['shipment', 'unitsShipped']].map((x) => { const t = tgt(x[0], x[1], 'sum', null, { quarter: qk }); return t ? t.target : null; })),
    QKS.map((qk) => { const b = val('order', 'booked', { quarter: qk }), u = val('order', 'unitsOrdered', { quarter: qk }); return [b, b, b, u]; }));
  eq('RD: no PO in Q3 2026: no target', tgt('shipment', 'valueShipped', 'sum', null, { quarter: '2026Q3' }), null);
  /* left out by hand, an order takes its PO with it; picked, a shipment or payment brings its order's; a PO with no date
     counts any time, never in a quarter, as on the POs counts it */
  const shippedO = live.filter((o) => (o.shipments || []).length), paidO = live.filter((o) => (o.payments || []).length), allV = poWant('valueShipped', '');
  eq('RD: an order left out by hand takes its PO out of the target; a shipment or payment picked brings its order\'s', [tv(tgt('shipment', 'valueShipped', 'sum', { exclude: [shippedO[0].id] })),
    tv(tgt('shipment', 'valueShipped', 'sum', { follow: false, items: [shippedO[0].shipments[0].id, shippedO[1].shipments[0].id] })), tv(tgt('payment', 'cash', 'sum', { follow: false, items: [paidO[0].payments[0].id] }))],
    [[cents(allV[0] - ORD.value(shippedO[0])), allV[1] - 1], [cents(ORD.value(shippedO[0]) + ORD.value(shippedO[1])), 2], [cents(ORD.value(paidO[0])), 1]]);
  const undated = live[2], rec2 = undated.receivedOn;
  delete undated.receivedOn;
  eq('RD: a PO with no date counts any time, never in a quarter, as on the POs counts it', [tv(tgt('shipment', 'valueShipped', 'sum')), tv(tgt('shipment', 'valueShipped', 'sum', null, { quarter: 'current' })), val('order', 'booked'), val('order', 'booked', { quarter: 'current' })],
    [allV, [cents(allV[0] - ORD.value(undated)), allV[1] - 1], allV[0], cents(allV[0] - ORD.value(undated))]);
  undated.receivedOn = rec2;
  const rule = (each, measure, stat, extra, sc) => RD.pulledTargetRule({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat, target: null,
    pull: Object.assign({ v: 1, each: each, measure: measure, scope: Object.assign({ orders: 'all', product: '', quarter: '' }, sc || {}), follow: true, exclude: [] }, extra || {}) }, src, { fresh: true });
  eq('RD: a page without the Orders document gets no target from it, as no value', RD.pulledTarget({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: 'share', target: null,
    pull: { v: 1, each: 'shipment', measure: 'shipOnTime', states: ['ontime'], scope: { orders: 'all', product: '', quarter: '' }, follow: true, exclude: [] } }, Object.assign({}, src, { orders: null }), { fresh: true }), null);
  eq('RD: left blank, a target comes once the orders give one (no PO in Q3 yet); an average shipment or both picks, never',
    [rule('shipment', 'valueShipped', 'sum', null, { quarter: '2026Q3' }), rule('order', 'leadTime', 'median'), rule('shipment', 'valueShipped', 'average'), rule('shipment', 'shipOnTime', 'share', { states: ['ontime', 'late'] })], [true, true, false, false]);
  const med = (xs) => { const a = xs.slice().sort((p, q) => p - q), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const leads = live.filter((o) => ORD.committedShip(o) != null).map((o) => ORD.wdBetween(o.receivedOn, ORD.committedShip(o)));
  eq('RD: lead time\'s target: the median of each PO to the date ORD holds its order to', tv(tgt('order', 'leadTime', 'median')), [med(leads), leads.length]);
  const agrees = live.map((o) => ORD.steps(o, P, USERS).find((x) => x.step.done === 'answer') && { o: o, r: ORD.steps(o, P, USERS).find((x) => x.step.done === 'answer') }).filter((x) => x && !x.r.skipped && x.r.due != null).map((x) => ORD.wdBetween(x.o.receivedOn, x.r.due));
  eq('RD: days to agree\'s target: each PO to its agreement step\'s due date', tv(tgt('order', 'daysToAgree', 'average')), [Number((agrees.reduce((a, x) => a + x, 0) / agrees.length).toPrecision(12)), agrees.length]);
  /* a total of an area (November 14): each shipment, its units on the requirement's lines as ORD counts them; shipped in full, the units its area KPI reads */
  const AREA = { id: 'rq-a', type: 'dim', name: 'Membrane', shape: 'lw', spec: 'tol', axes: { L: { value: 150, tol: 1, unit: 'mm' }, W: { value: 150, tol: 1, unit: 'mm' } }, calc: { A: 'cm²' } };
  const oA = {};
  all.forEach((o, i) => { oA[o.id] = Object.assign({}, o, { requirements: [Object.assign({}, AREA, i % 4 === 1 ? { lineIds: ['l1', 'l2'] } : i % 4 === 2 ? { lineIds: ['l2'] } : {})] }); });
  const resA = RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: 'sum',
    pull: { v: 1, each: 'order', measure: 'reqReading', req: { name: 'Membrane', part: 'A' }, scope: { orders: 'all', product: '', quarter: '' }, follow: true, exclude: [] } },
    Object.assign({}, src, { orders: { v: 1, seq: 3000, processes: {}, orders: oA } })) || { items: [] };
  const shipUnits = (o, sh) => { const ls = ORD.reqLines(o, o.requirements[0]), prod = ls.some(ORD.isUnitLine);
    return ls.filter((l) => !prod || ORD.isUnitLine(l)).reduce((a, l) => a + sh.lines.filter((x) => x.lineId === l.id).reduce((b, x) => b + x.qty, 0), 0); };
  const wantA = [].concat(...live.map((o) => { const xs = (o.shipments || []).map((sh) => [o.id + '/' + sh.id, shipUnits(oA[o.id], sh)]).filter((x) => x[1] > 0); return xs.length ? xs.map((x) => x.join(':')) : [o.id + ':0']; }));
  eq('RD: a total of an area reads each shipment, its units on the requirement\'s lines as ORD counts them; nothing shipped, the order waits', resA.items.map((x) => x.id + ':' + x.units), wantA);
  const fullA = live.filter((o) => (o.shipments || []).length && ORD.shipInfo(o).all);
  eq('RD: shipped in full, the units it totals are the units its area KPI reads', fullA.map((o) => resA.items.filter((x) => x.ord.id === o.id).reduce((a, x) => a + x.units, 0)),
    fullA.map((o) => ORD.unitsIn(ORD.reqLines(oA[o.id], oA[o.id].requirements[0]))));
  ok(fullA.length >= 3 && wantA.some((x) => /^g\d+:0$/.test(x)) && wantA.some((x) => /s1:/.test(x)) && live.some((o, i) => (o.shipments || []).some((sh) => sh.lines.some((x) => x.lineId === 'l2')) && oA[o.id].requirements[0].lineIds == null),
    'the generated orders ship in full, in part and not at all, the spares kit beside the units');
  eq('RD: every shipment on time is the target (100%); counting the late ones, none', [tgt('shipment', 'shipOnTime', 'share', { states: ['ontime'] }), tgt('shipment', 'shipOnTime', 'share', { states: ['late'] })].map((t) => [t.target, t.direction]), [[100, 'up'], [0, 'down']]);
  /* on the POs, or delivering them (November 14, row 7): units made, shipped and delivered by a day, as ORD keeps the
     counts (madeLog) and the shipments; each order's value or units done in the period, against what its PO asks for
     when the PO arrived in the period (November 18: the figure on the POs gives; before, what the orders held to a date
     by its end had due, less what was done before it) */
  const shippedBy = (o, l, day) => { let n = 0; (o.shipments || []).forEach((s) => { if (s.on <= day) (s.lines || []).forEach((x) => { if (x.lineId === l.id) n += x.qty || 0; }); }); return n; };
  const doneBy = (o, l, stage, day) => {
    const q = typeof l.qty === 'number' ? l.qty : 0;
    if (!(q > 0)) return 0;
    let n = 0;
    if (stage === 'made') { ORD.madeLog(o, l).forEach((e) => { if (e.on <= day) n = e.count; }); n = Math.max(n, shippedBy(o, l, day)); }
    else if (stage === 'shipped') n = shippedBy(o, l, day);
    else n = ORD.delivered(o) && o.acceptance.on <= day ? shippedBy(o, l, o.acceptance.on) : 0;
    return Math.min(q, Math.max(0, n));
  };
  const QS = { current: [D('2026-10-01'), D('2026-12-31')], next: [D('2027-01-01'), D('2027-03-31')], '2026Q3': [D('2026-07-01'), D('2026-09-30')], '': [null, null] };
  const poIn = (o, qk) => { const se = QS[qk]; return se[0] == null && se[1] == null ? true : o.receivedOn != null && o.receivedOn >= se[0] && o.receivedOn <= se[1]; };
  const progLine = (o, l, stage, qk) => {
    const se = QS[qk], q = typeof l.qty === 'number' ? l.qty : 0, upto = se[1] == null ? RD_TODAY : Math.min(se[1], RD_TODAY);
    const before = se[0] == null ? 0 : doneBy(o, l, stage, se[0] - 1), inP = poIn(o, qk);
    return { q: q, before: before, done: Math.max(0, doneBy(o, l, stage, upto) - before), due: inP ? q : 0, inP: inP };
  };
  {
    const ordsP = genOrders().map((o, i) => {
      o.lines.forEach((l, j) => {
        const q = l.qty, k = (i + j) % 6;
        if (k === 0) l.made = { count: q, log: [{ on: o.receivedOn + 2, count: Math.floor(q / 2) }, { on: o.receivedOn + 9, count: q + (i % 4 === 0 ? 1 : 0) }] };   // all made, one extra on some
        else if (k === 1) { l.made = { count: q, at: Date.UTC(2026, 10, 25, 15) + i * 3600000 }; if (i % 4 === 1) o.made = { finishedOn: o.receivedOn + 5 }; }   // a record from before the log
        else if (k === 2) l.made = { count: q, log: [{ on: D('2026-09-20'), count: 1 }, { on: o.receivedOn + 4, count: q }] };   // one made to stock in September
        else if (k === 3) l.made = { count: 1, log: [{ on: D('2026-09-20'), count: 2 }, { on: o.receivedOn + 1, count: 1 }] };   // corrected down
        else if (k === 4) l.made = { count: q, log: [{ on: RD_TODAY + 3, count: q }] };   // dated after today
      });
      if (i % 8 === 4 && o.shipments.length > 1) o.acceptance = { on: o.shipments[0].on + 1, by: 'sam@x.com' };   // accepted before its last shipment
      return o;
    }), srcP = Object.assign({}, src, { orders: { v: 1, seq: 3000, processes: {}, orders: {} } });
    ordsP.forEach((o) => { srcP.orders.orders[o.id] = o; });
    const kP = (measure, stat, qk, ex) => ({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat, target: null,
      pull: { v: 1, each: 'order', measure: measure, scope: { orders: 'all', product: '', quarter: qk }, follow: true, exclude: ex || [] } });
    const runP = (measure, stat, qk, ex) => RD.pulledResult(kP(measure, stat, qk, ex), srcP, { fresh: true }) || { items: [] };
    const tgtP = (measure, stat, qk, ex) => { const t = RD.pulledTarget(kP(measure, stat, qk, ex), srcP, { fresh: true }); return t ? t.target : null; };
    const logBad = [];
    ordsP.forEach((o) => o.lines.forEach((l) => { if (JSON.stringify(RD.ordMadeLog(o, l)) !== JSON.stringify(ORD.madeLog(o, l))) logBad.push(o.id + '/' + l.id); }));
    eq('RD: each line\'s counts by date, as ORD keeps them (its log, or a record from before it)', logBad, []);
    const unitL = (l) => !!(l.productId || l.modelId || l.custom === true), r2 = (x) => Math.round(x * 100) / 100, p12 = (x) => Number(x.toPrecision(12));
    const pGot = [], pWant = [];
    [['valueMade', 'value', 'made'], ['unitsMade', 'units', 'made'], ['valueDelivered', 'value', 'delivered'], ['unitsDelivered', 'units', 'delivered']].forEach(([m, amt, stage]) => ['current', 'next', '2026Q3', ''].forEach((qk) => {
      pGot.push(m + ' ' + qk + ': ' + runP(m, 'sum', qk).items.map((x) => x.id + ':' + (x.counts ? x.num + '/' + x.det.due : x.why)).join(' ') + ' → ' + tgtP(m, 'sum', qk));
      let sum = 0;
      const want = ordsP.filter((o) => !o.cancelled).map((o) => {
        const prod = amt === 'units' && o.lines.some(unitL);
        let done = 0, due = 0;
        o.lines.forEach((l) => { if (prod && !unitL(l)) return; const g = progLine(o, l, stage, qk), w = amt === 'value' ? l.unitPrice || 0 : 1; done += g.done * w; due += amt === 'value' ? r2(g.due * w) : g.due * w; });
        done = amt === 'value' ? r2(done) : p12(done); due = amt === 'value' ? r2(due) : p12(due);
        if (!(due > 0.0005 || done > 0.0005)) return null;
        if (due > 0) sum += due;
        return o.id + ':' + done + '/' + due;
      }).filter(Boolean);
      pWant.push(m + ' ' + qk + ': ' + want.join(' ') + ' → ' + (sum > 0 ? p12(sum) : null));
    }));
    eq('RD: each order\'s value or units made or delivered in the period, against what its PO asks for when it arrived in the period', pGot, pWant);
    ok(pWant.some((x) => /^valueMade current: .*:[1-9]/.test(x)) && pWant.some((x) => /^unitsDelivered current: .*:[1-9]/.test(x)) && pWant.some((x) => /^unitsMade current: .*:0\/[1-9]/.test(x)) && pWant.some((x) => /^valueDelivered 2026Q3: +→ null/.test(x))
      && pWant.some((x) => /^unitsMade 2026Q3: .*:[1-9]\/0/.test(x)) && /^unitsMade next: +→ null/.test(pWant.find((x) => /^unitsMade next/.test(x))),
      'made and delivered this quarter, a PO of it with nothing made yet; none next; last quarter, no PO, some made to stock');
    const posP = (measure, qk) => { const v = runP(measure, 'sum', qk).value; return v ? Number(v.toPrecision(12)) : null; };
    eq('RD: left blank, made and delivered aim at what on the POs counts, order value received and units ordered, in every period (Corey, November 18)',
      ['current', 'next', '2026Q3', ''].map((qk) => [qk, tgtP('valueMade', 'sum', qk), tgtP('valueDelivered', 'sum', qk), tgtP('unitsMade', 'sum', qk), tgtP('unitsDelivered', 'sum', qk)]),
      ['current', 'next', '2026Q3', ''].map((qk) => [qk, posP('booked', qk), posP('booked', qk), posP('unitsOrdered', qk), posP('unitsOrdered', qk)]));
    const first = runP('unitsMade', 'sum', 'current').items.find((x) => x.counts && x.det.due > 0);
    eq('RD: an order left out by hand takes its target with it; other statistics take none from the orders', [tgtP('unitsMade', 'sum', 'current', [first.id]), tgtP('unitsMade', 'average', 'current'), tgtP('unitsOrdered', 'sum', 'current')],
      [Number((tgtP('unitsMade', 'sum', 'current') - first.det.due).toPrecision(12)), null, null]);
    eq('RD: the units on the POs, each order\'s units dated by its PO', runP('unitsOrdered', 'sum', 'current').items.map((x) => x.id + ':' + x.num).join(' '),
      ordsP.filter((o) => !o.cancelled).map((o) => o.id + ':' + o.lines.filter(unitL).reduce((a, l) => a + l.qty, 0)).join(' '));
  }
  /* the product-type spec (November 14): RD reads each line's spec values and works out its numbers as ORD does, a
     field shown or not as the sheet shows it; its filters keep the orders ORD's specFilters counts */
  {
    const ordsK = genSpecOrders(), liveK = ordsK.filter((o) => !o.cancelled), byK = {};
    ordsK.forEach((o) => { byK[o.id] = o; });
    const srcK = Object.assign({}, src, { portfolio: PK, orders: { v: 1, seq: 5000, processes: {}, orders: byK } });
    const runK = (measure, stat, field, scope, fields) => RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat,
      pull: { v: 1, each: 'order', measure: measure, field: field, fields: fields, scope: Object.assign({ orders: 'all', product: '', quarter: '' }, scope || {}), follow: true, exclude: [] } }, srcK, { fresh: true }) || { items: [] };
    const recK = (x) => !!x && typeof x === 'object' && !Array.isArray(x), numK = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
    const linesOf = (kind) => [].concat(...liveK.map((o) => o.lines.filter((l) => ORD.lineKind(PK, l) === kind).map((l) => ({ o: o, l: l }))));
    const shownBad = [], calcBad = [], specGot = [], specWant = [], calcGot = [], calcWant = [];
    ordsK.forEach((o) => o.lines.forEach((l) => {
      const kind = ORD.lineKind(PK, l), sp = l.spec;
      if (RD.ordLineKind(l, { 'PK-membrane': 'membrane', 'PK-ccm': 'ccm', 'PK-uccm': 'uccm', 'PK-mea': 'mea', 'PK-stack': 'stack', 'PK-system': 'system' }) !== kind) shownBad.push(o.id + '/' + l.id + ' type');
      ORD.specOf(kind).forEach((g) => g.fields.forEach((f) => { if (RD.ordSpecShown(kind, sp, f.key) !== ORD.specFields(kind, sp).some((x) => x.key === f.key)) shownBad.push(o.id + '/' + l.id + ' ' + f.key); }));
      ORD.calcFields(kind).forEach((c) => { const a = RD.ordCalc(kind, l, c.calc), b = ORD.calcNum(PK, l, c.calc); if (a !== b) calcBad.push(o.id + '/' + l.id + ' ' + c.calc + ': ' + a + ' not ' + b); });
    }));
    eq('RD: a line\'s type, and the fields shown for its values, as ORD has them', shownBad, []);
    eq('RD: every value worked out from a line\'s spec, as ORD works it out', calcBad, []);
    /* in another unit (November 15): each type's value times its factor */
    const kf1 = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }], kf = kf1.map((x) => Object.assign({ k: 10000 }, x));
    const a1 = runK('specCalc', 'sum', null, {}, kf1), a2 = runK('specCalc', 'sum', null, {}, kf);
    eq('RD: in cm², every line’s membrane ×10,000; a factor that isn’t a positive number, none', [a2.items.map((x) => x.id + ':' + (x.counts ? x.num : x.why)), runK('specCalc', 'sum', null, {}, kf1.map((x) => Object.assign({ k: -1 }, x))).value],
      [a1.items.map((x) => x.id + ':' + (x.counts ? Number((x.num * 10000).toPrecision(12)) : x.why)), a1.value]);
    ok(a1.items.filter((x) => x.counts).length >= 10 && a1.items.filter((x) => x.counts && x.line && ORD.areaQty(x.line) != null && !x.line.spec.size).length >= 2, 'membrane lines ordered by area, with no sizes, among them');
    SPEC_KINDS.forEach((kind) => {
      ORD.specNumFields(kind).forEach((f) => {
        specGot.push(kind + '.' + f.key + '.' + f.axis + ' ' + runK('spec', 'average', { kind: kind, key: f.key, axis: f.axis }).items.map((x) => x.id + ':' + (x.counts ? x.num : x.why)).join(' '));
        specWant.push(kind + '.' + f.key + '.' + f.axis + ' ' + linesOf(kind).map((x) => {
          const v = ORD.specFields(kind, x.l.spec).some((y) => y.key === f.key) && recK(x.l.spec[f.key]) ? numK(x.l.spec[f.key][f.axis]) : null;
          return x.o.id + '/' + x.l.id + ':' + (v != null ? v : 'noSpec');
        }).join(' '));
      });
      ORD.calcFields(kind).forEach((c) => {
        calcGot.push(kind + '.' + c.calc + ' ' + runK('specCalc', 'average', { kind: kind, calc: c.calc }).items.map((x) => x.id + ':' + (x.counts ? x.num : x.why)).join(' '));
        calcWant.push(kind + '.' + c.calc + ' ' + linesOf(kind).map((x) => { const v = ORD.calcNum(PK, x.l, c.calc); return x.o.id + '/' + x.l.id + ':' + (v != null ? v : 'noSpec'); }).join(' '));
      });
    });
    eq('RD: a spec value, each line of the type as the order sheet shows it (a size kept from before a change of form, or not a number, waits)', specGot, specWant);
    eq('RD: a value worked out, each line of the type as ORD works it out', calcGot, calcWant);
    const fGot = [], fWant = [];
    SPEC_KINDS.forEach((kind) => {
      fGot.push(kind + ' ' + runK('received', 'count', undefined, { type: kind }).items.filter((x) => x.counts).length);
      fWant.push(kind + ' ' + liveK.filter((o) => ORD.orderKinds(PK, o).indexOf(kind) >= 0).length);
      ORD.specFilters(PK, ordsK, kind).forEach((x) => {
        const f = Object.assign({ kind: kind }, x);
        delete f.label; delete f.n;
        fGot.push(kind + ' ' + x.label + ' ' + runK('received', 'count', undefined, { spec: f }).items.filter((y) => y.counts).length);
        fWant.push(kind + ' ' + x.label + ' ' + x.n);
      });
    });
    eq('RD: orders of a type, and with each spec value ORD lists, the orders it counts', fGot, fWant);
    /* a spec value with a filter: one of the type read keeps to its lines, one of another type to its orders; a line
       has a value when ORD lists it for that line alone */
    const has = (l, kind, f) => ORD.specFilters(PK, [{ lines: [l] }], kind).some((x) => x.key === f.key && x.v === f.v);
    const kGot = [], kWant = [];
    SPEC_KINDS.forEach((kind, i) => {
      const nf = ORD.specNumFields(kind), other = SPEC_KINDS[(i + 1) % SPEC_KINDS.length];
      ORD.specFilters(PK, ordsK, kind).slice(0, 4).concat(ORD.specFilters(PK, ordsK, other).slice(0, 2).map((x) => Object.assign({ other: true }, x))).forEach((x, j) => {
        const fk = x.other ? other : kind, f = Object.assign({ kind: fk }, x), fld = nf[j % nf.length];
        delete f.label; delete f.n; delete f.other;
        kGot.push(kind + ' ' + fld.key + ' ' + x.label + ': ' + runK('spec', 'max', { kind: kind, key: fld.key, axis: fld.axis }, { spec: f }).items.map((y) => y.id).join(' '));
        kWant.push(kind + ' ' + fld.key + ' ' + x.label + ': ' + linesOf(kind).filter((y) => (x.other ? y.o.lines.some((l2) => ORD.lineKind(PK, l2) === fk && has(l2, fk, f)) : has(y.l, kind, f)))
          .map((y) => y.o.id + '/' + y.l.id).join(' '));
      });
    });
    eq('RD: a spec value kept to a filter: its own type\'s lines with the value, or the lines of orders with another type\'s', kGot, kWant);
    /* a Total counts every unit (one unit's value × the units on its line, as ORD's specUnits counts them), a value for
       the line in all once; several types read as one */
    const perBad = [], uBad = [], tGot = [], tWant = [];
    SPEC_KINDS.forEach((kind) => {
      ORD.specNumFields(kind).forEach((f) => { if (RD.ordSpecPer({ kind: kind, key: f.key, axis: f.axis }) !== f.per) perBad.push(kind + '.' + f.key); });
      ORD.calcFields(kind).forEach((c) => { if (RD.ordSpecPer({ kind: kind, calc: c.calc }) !== c.per) perBad.push(kind + '.' + c.calc); });
    });
    ordsK.forEach((o) => o.lines.forEach((l) => { const kind = ORD.lineKind(PK, l); if (RD.ordSpecUnits(kind, l) !== ORD.specUnits(PK, l)) uBad.push(o.id + '/' + l.id); }));
    eq('RD: one unit\'s value or the line\'s, and a line\'s units, as ORD has them', [perBad, uBad], [[], []]);
    const totalOf = (v, per, l) => { if (v == null) return 'noSpec'; if (per === 'line') return v; const u = ORD.specUnits(PK, l); return u == null ? 'noQty' : Number((v * u).toPrecision(12)); };
    SPEC_KINDS.forEach((kind) => {
      ORD.specNumFields(kind).forEach((f) => {
        tGot.push(kind + '.' + f.key + '.' + f.axis + ' ' + runK('spec', 'sum', { kind: kind, key: f.key, axis: f.axis }).items.map((x) => x.id + ':' + (x.counts ? x.num : x.why)).join(' '));
        tWant.push(kind + '.' + f.key + '.' + f.axis + ' ' + linesOf(kind).map((x) => {
          const v = ORD.specFields(kind, x.l.spec).some((y) => y.key === f.key) && recK(x.l.spec[f.key]) ? numK(x.l.spec[f.key][f.axis]) : null;
          return x.o.id + '/' + x.l.id + ':' + totalOf(v, f.per, x.l);
        }).join(' '));
      });
      ORD.calcFields(kind).forEach((c) => {
        tGot.push(kind + '.' + c.calc + ' ' + runK('specCalc', 'sum', { kind: kind, calc: c.calc }).items.map((x) => x.id + ':' + (x.counts ? x.num : x.why)).join(' '));
        tWant.push(kind + '.' + c.calc + ' ' + linesOf(kind).map((x) => x.o.id + '/' + x.l.id + ':' + totalOf(ORD.calcNum(PK, x.l, c.calc), c.per, x.l)).join(' '));
      });
    });
    eq('RD: a Total, each line of the type: one unit\'s value × its units, or the line\'s once', tGot, tWant);
    ok(tWant.some((x) => /:noQty/.test(x)) && tWant.some((x) => /membrane\.rollW\.V .*:\d/.test(x)), 'totals with lines of no quantity and roll goods');
    const each1 = SPEC_KINDS.map((k) => ({ kind: k, calc: ORD.calcFields(k)[1].calc }));
    const mGot = runK('specCalc', 'average', undefined, {}, each1).items.map((x) => x.id + ':' + (x.counts ? x.num : x.why));
    const mWant = [].concat(...liveK.map((o) => o.lines.map((l) => { const kd = ORD.lineKind(PK, l), f = each1.find((y) => y.kind === kd); const v = f ? ORD.calcNum(PK, l, f.calc) : null; return o.id + '/' + l.id + ':' + (v != null ? v : 'noSpec'); })));
    eq('RD: a value from every type at once, each line as ORD works out its type\'s', mGot, mWant);
    const nAll = runK('spec', 'average', { kind: 'membrane', key: 'thick', axis: 'V' }).items.length;
    eq('RD: dated by the PO: all of them this quarter, none last', [runK('spec', 'average', { kind: 'membrane', key: 'thick', axis: 'V' }, { quarter: 'current' }).items.length, runK('spec', 'average', { kind: 'membrane', key: 'thick', axis: 'V' }, { quarter: '2026Q3' }).items.length], [nAll, 0]);
    /* on the POs, or delivering them (November 14, row 7): a spec amount made, shipped or delivered, each line of the
       types read its share of the line's amount, and its target what its PO asks for, the amount on the POs counts
       (November 18) */
    const ordsS = genSpecOrders().map((o, i) => {
      if (i % 5 === 0) o.shipBy = D('2027-01-20');
      o.lines.forEach((l, j) => {
        const q = typeof l.qty === 'number' ? l.qty : 0, k = (i + j) % 4;
        if (k === 0) l.made = { count: q, log: [{ on: D('2026-09-20'), count: Math.floor(q / 3) }, { on: o.receivedOn + 3, count: Math.floor(q / 2) }, { on: o.receivedOn + 8, count: q }] };
        else if (k === 1) l.made = { count: Math.floor(q / 2), log: [{ on: o.receivedOn + 6, count: Math.floor(q / 2) }] };
      });
      if (i % 4 === 1) o.shipments = [{ id: o.id + 's', on: o.receivedOn + 10, lines: o.lines.filter((l) => typeof l.qty === 'number' && l.qty > 0).map((l) => ({ lineId: l.id, qty: l.qty })) }];
      if (i % 8 === 1) o.acceptance = { on: o.receivedOn + 14, verdict: i % 16 === 9 ? 'rejects' : 'accepts' };
      return o;
    }), byS = {};
    ordsS.forEach((o) => { byS[o.id] = o; });
    const srcS = Object.assign({}, srcK, { orders: { v: 1, seq: 5000, processes: {}, orders: byS } });
    const runS = (measure, stat, fields, quarter) => RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat,
      pull: { v: 1, each: 'order', measure: measure, fields: fields, scope: { orders: 'all', product: '', quarter: quarter || 'current' }, follow: true, exclude: [] } }, srcS, { fresh: true }) || { items: [] };
    const tgtS = (measure, stat, fields, quarter) => { const t = RD.pulledTarget({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: stat, target: null,
      pull: { v: 1, each: 'order', measure: measure, fields: fields, scope: { orders: 'all', product: '', quarter: quarter || 'current' }, follow: true, exclude: [] } }, srcS, { fresh: true }); return t ? t.target : null; };
    const amtOf = (kind, l, f) => {
      const v = f.calc ? ORD.calcNum(PK, l, f.calc) : ORD.specFields(kind, l.spec).some((y) => y.key === f.key) && recK(l.spec[f.key]) ? numK(l.spec[f.key][f.axis]) : null;
      if (v == null) return 'noSpec';
      if (f.per === 'line') return v;
      const u = ORD.specUnits(PK, l);
      return u == null ? 'noQty' : v * u;
    };
    const sGot = [], sWant = [];
    [['specMade', 'made'], ['specShipped', 'shipped'], ['specDelivered', 'delivered']].forEach(([m, stage]) => ['current', 'next'].forEach((qk) => SPEC_KINDS.forEach((kind) => {
      const fs = ORD.calcFields(kind).map((c) => ({ kind: kind, calc: c.calc, per: c.per })).concat(ORD.specNumFields(kind).slice(0, 2).map((f) => ({ kind: kind, key: f.key, axis: f.axis, per: f.per })));
      fs.forEach((f) => {
        const fd = Object.assign({}, f);
        delete fd.per;
        sGot.push(m + ' ' + qk + ' ' + kind + '.' + (f.calc || f.key) + ': ' + runS(m, 'sum', [fd], qk).items.map((x) => x.id + ':' + (x.counts ? x.num + '/' + x.det.due : x.why)).join(' ') + ' → ' + tgtS(m, 'sum', [fd], qk));
        let sum = 0;
        const want = [].concat(...ordsS.filter((o) => !o.cancelled).map((o) => o.lines.filter((l) => ORD.lineKind(PK, l) === kind).map((l) => {
          const g = progLine(o, l, stage, qk);
          if (!(g.inP || g.done > 0)) return null;
          const a = amtOf(kind, l, f);
          if (typeof a === 'string') return o.id + '/' + l.id + ':' + a;
          const asks = g.inP ? (f.per === 'unit' ? Number(a.toPrecision(12)) : a) : 0;
          if (asks > 0) sum += asks;
          if (!(g.q > 0)) return o.id + '/' + l.id + ':noQty';     // nothing to count made against; its PO still asks for it
          return o.id + '/' + l.id + ':' + Number((a * g.done / g.q).toPrecision(12)) + '/' + asks;
        }))).filter(Boolean);
        sWant.push(m + ' ' + qk + ' ' + kind + '.' + (f.calc || f.key) + ': ' + want.join(' ') + ' → ' + (sum > 0 ? Number(sum.toPrecision(12)) : null));
      });
    })));
    eq('RD: a spec amount made, shipped or delivered in the period, each line its share of its amount, against what its PO asks for', sGot, sWant);
    ok(sWant.some((x) => /:noSpec/.test(x)) && sWant.some((x) => /:noQty/.test(x)) && sWant.some((x) => /specDelivered current .*:[1-9][\d.]*\/[\d.]+/.test(x)) && sWant.some((x) => /specMade current .*:0\/[1-9]/.test(x))
      && sWant.filter((x) => /^specMade next /.test(x)).every((x) => / → null$/.test(x)), 'spec amounts with gaps and lines of no quantity, delivered this quarter, a PO with nothing made yet; none next');
    /* the same numbers (Corey, November 18): "'On the POs' membrane area current value is calculated correct, but the
       'delivering them' target value is incorrect. These numbers should be the same." Every type's values worked out
       (a border, the one that can come out below zero, apart) */
    const posS = (fd, qk) => { const v = runS('spec', 'sum', [fd], qk).value; return v ? Number(v.toPrecision(12)) : null; };
    const sameGot = [], sameWant = [];
    ['current', 'next'].forEach((qk) => SPEC_KINDS.forEach((kind) => ORD.calcFields(kind).filter((c) => c.calc !== 'border').map((c) => ({ kind: kind, calc: c.calc })).concat(ORD.specNumFields(kind).slice(0, 2).map((f) => ({ kind: kind, key: f.key, axis: f.axis }))).forEach((fd) => {
      const pv = posS(fd, qk), nm = qk + ' ' + kind + '.' + (fd.calc || fd.key + '.' + fd.axis) + ': ';
      sameWant.push(nm + [pv, pv, pv].join(' '));
      sameGot.push(nm + ['specMade', 'specShipped', 'specDelivered'].map((m) => tgtS(m, 'sum', [fd], qk)).join(' '));
    })));
    eq('RD: left blank, a spec amount made, shipped or delivered aims at what on the POs counts, every type\'s values, this quarter and next', sameGot, sameWant);
    ok([/^current membrane\.m2: (\d*\.)?\d*[1-9]/, /^current ccm\.memM2: (\d*\.)?\d*[1-9]/, /^next membrane\.m2:  +$/].every((re) => sameWant.some((x) => re.test(x))), 'membrane m² on the POs this quarter, from membrane and CCM lines; none next');
    /* roll goods with no quantity on a PO of this quarter: their m² is on the POs, and in the target; the line waits */
    const m2f = [{ kind: 'membrane', calc: 'm2' }], was2 = [tgtS('specMade', 'sum', m2f), posS(m2f[0], 'current')];
    byS['k-roll'] = { id: 'k-roll', no: 4999, customer: 'Customer R', receivedOn: D('2026-11-20'), shipBy: D('2026-12-18'), shipments: [], payments: [], steps: [], requirements: [],
      lines: [{ id: 'l0', kind: 'membrane', unitPrice: 100, spec: { form: 'roll', rollW: { V: 500 }, rollL: { V: 50 }, rolls: { V: 2 } } }] };
    const now2 = [tgtS('specMade', 'sum', m2f), posS(m2f[0], 'current')], wait2 = runS('specMade', 'sum', m2f).items.find((x) => x.id === 'k-roll/l0');
    delete byS['k-roll'];
    eq('RD: roll goods with no quantity: their 50 m² on the POs and in the target made aims at; the line waits', [Number((now2[0] - was2[0]).toPrecision(12)), Number((now2[1] - was2[1]).toPrecision(12)), wait2 && wait2.why], [50, 50, 'noQty']);
    /* a type picked: the units ordered and made count its lines only, catalog products and custom items when it has any */
    const ul = (l) => !!(l.productId || l.modelId || l.custom === true), tyGot = [], tyWant = [];
    SPEC_KINDS.forEach((kind) => {
      const runT = (m) => (RD.pulledResult({ id: '', objectiveId: 'OBJ-S', hostType: 'keyResult', hostId: 'KR-x', targetType: 'statistical', statistic: 'sum',
        pull: { v: 1, each: 'order', measure: m, scope: { orders: 'all', product: '', quarter: 'current', type: kind }, follow: true, exclude: [] } }, srcS, { fresh: true }) || { items: [] }).items;
      tyGot.push(kind + ' ordered ' + runT('unitsOrdered').map((x) => x.id + ':' + x.num).join(' ') + '; made ' + runT('unitsMade').map((x) => x.id + ':' + x.num + '/' + x.det.due).join(' '));
      const os = ordsS.filter((o) => !o.cancelled && o.lines.some((l) => ORD.lineKind(PK, l) === kind));
      const linesK = (o) => { const ls = o.lines.filter((l) => ORD.lineKind(PK, l) === kind), p = ls.some(ul); return ls.filter((l) => !p || ul(l)); };
      tyWant.push(kind + ' ordered ' + os.map((o) => o.id + ':' + linesK(o).reduce((a, l) => a + (typeof l.qty === 'number' ? l.qty : 0), 0)).join(' ') + '; made ' + os.map((o) => {
        let done = 0, due = 0;
        linesK(o).forEach((l) => { const g = progLine(o, l, 'made', 'current'); done += g.done; due += g.due; });
        return done > 0.0005 || due > 0.0005 ? o.id + ':' + done + '/' + due : null;
      }).filter(Boolean).join(' '));
    });
    eq('RD: a type picked, the units ordered and made count only its lines', tyGot, tyWant);
    const two = [{ kind: 'membrane', calc: 'm2' }, { kind: 'ccm', calc: 'memM2' }, { kind: 'mea', calc: 'memM2' }];
    const sumOf = (fs) => Number(fs.reduce((a, f) => a + (runS('specMade', 'sum', [f]).value || 0), 0).toPrecision(12)), tOf = (fs) => Number(fs.reduce((a, f) => a + (tgtS('specMade', 'sum', [f]) || 0), 0).toPrecision(12));
    eq('RD: several types read as one: their areas made, and what the POs ask for, added', [Number(runS('specMade', 'sum', two).value.toPrecision(12)), tgtS('specMade', 'sum', two), posS(two[0], 'current') != null], [sumOf(two), tOf(two), true]);
    eq('RD: and the same as on the POs reads them as one', tgtS('specMade', 'sum', two), Number(runS('spec', 'sum', two).value.toPrecision(12)));
    ok(fWant.length > 60 && specWant.some((x) => /:noSpec/.test(x)) && specWant.some((x) => /:\d/.test(x)) && fWant.some((x) => / Form: Roll goods [1-9]/.test(x)), 'the generated spec has values, gaps, both forms and many filters (' + fWant.length + ')');
  }
}
rdChecks(loadRD(RD_SRC));
const RD_MUTANTS = [
  /* on the POs, or delivering them (November 14, row 7) */
  ['RD: made counts beyond the quantity', 'return Math.max(0, Math.min(q, n));', 'return Math.max(0, n);'],
  ['RD: a type picked counts every line of its orders', '    if (!ordTypeScoped(sc)) return ls;\n    var km = ordKindsOf(src);', '    return ls;\n    var km = ordKindsOf(src);'],
  ['RD: made ignores what has shipped', ' n = Math.max(n, ordShippedBy(o, l, day)); }', ' }'],
  ['RD: a count read before its date', 'ordMadeLog(o, l).forEach(function (e) { if (e.on <= day) n = e.count; });', 'ordMadeLog(o, l).forEach(function (e) { n = e.count; });'],
  ['RD: delivered before the delivery was accepted', 'ordDelivered(o) && o.acceptance.on <= day ? ordShippedBy(o, l, o.acceptance.on) : 0;', 'ordDelivered(o) ? ordShippedBy(o, l, day) : 0;'],
  ['RD: delivered counts what shipped after the acceptance', 'ordDelivered(o) && o.acceptance.on <= day ? ordShippedBy(o, l, o.acceptance.on) : 0;', 'ordDelivered(o) && o.acceptance.on <= day ? ordShippedBy(o, l, day) : 0;'],
  ['RD: what was done before the period counts in it', 'before = start == null ? 0 : ordLineDone(o, l, stage, start - 1)', 'before = 0'],
  /* the target, what the POs received in the period ask for (November 18). Progress is kept to its period by its PO's
     date or its last move, both in it, so the keep flag no longer stands alone: no mutant for it */
  ['RD: a PO from before the period sets its target', '(start == null || on >= start) && (end == null || on <= end);', '(end == null || on <= end);'],
  ['RD: a PO after the period sets its target', '(start == null || on >= start) && (end == null || on <= end);', '(start == null || on >= start);'],
  ['RD: any time leaves POs with no date out', '    if (start == null && end == null) return true;\n    var on = ordNum(o && o.receivedOn);', '    var on = ordNum(o && o.receivedOn);'],
  ['RD: what was done before the period lowers the target', 'var inP = ordPoIn(o, start, end), due = inP ? q : 0;', 'var inP = ordPoIn(o, start, end), due = inP ? Math.max(0, q - before) : 0;'],
  ['RD: a target for value shipped from every PO', '      if (!ordPoIn(o, start, end)) return;\n', ''],
  ['RD: units shipped aim at the POs\' value', "var d = measure === 'unitsShipped' ? ordUnits(o) : ordValue(o);", 'var d = ordValue(o);'],
  ['RD: a shipment or payment picked leaves its order\'s PO out', 'return mine(o.shipments) || mine(o.payments) || only.some(', 'return false && only.some('],
  ['RD: an order left out by hand keeps its PO in the target', 'if (only ? !ordPicked(o, only) : ex.indexOf(o.id) >= 0) return;', 'if (only ? !ordPicked(o, only) : false) return;'],
  ['RD: a line of no quantity drops what its PO asks for', "return no('noQty', { due: asks });", "return no('noQty');"],
  ['RD: the target counts lines left out', "if (it.host || it.hand || it.why === 'notPicked' || !it.det || it.det.due == null) return;", "if (!it.det || it.det.due == null) return;"],
  ['RD: a record from before the log dated when recorded', "var on = o && ordRec(o.made) && ordNum(o.made.finishedOn) != null ? o.made.finishedOn : ordNum(m.at)", "var on = ordNum(m.at)"],
  ['RD: value made at no price', "w = prog[0] === 'value' ? ordNum(l.unitPrice) || 0 : 1;", 'w = 1;'],
  ['RD: units made count the spares', '          if (prod && !ordUnitLine(l)) return;\n          var g = ordLineProg', '          var g = ordLineProg'],
  ['RD: an order listed with nothing due or done', 'if (pv.due > 0.0005 || pv.done > 0.0005) add(o,', 'if (true) add(o,'],
  ['RD: a line listed with no PO in the period, nothing done in it', '            if (!(g.inP || g.done > 0)) return;                    // its PO arrived in the period, or it moved in it\n', ''],
  ['RD: a line of no quantity on a PO of the period isn\'t listed', 'if (!(g.inP || g.done > 0)) return;', 'if (!(g.due > 0 || g.done > 0)) return;'],
  ['RD: a spec amount made counts the whole line', 'return { counts: true, num: share(gp.done), det:', 'return { counts: true, num: Number(amtAll.toPrecision(12)), det:'],
  ['RD: a spec amount made counts one unit', 'if (ordSpecPer(fp) === \'unit\') { var up = ordSpecUnits(fp.kind, lp);', 'if (false) { var up = ordSpecUnits(fp.kind, lp);'],
  ['RD: any statistic of progress has a target', "return (mode === 'po' || mode === 'prog') && stat !== 'sum' ? null : mode;", "return mode === 'po' && stat !== 'sum' ? null : mode;"],
  /* units, and the membrane ordered by area (November 15) */
  ['RD: a quantity ordered by area is ignored', '      if (m2 == null) m2 = ordAreaQty(l);\n', ''],
  ['RD: roll goods have no area each', 'if (w != null && len != null) { each = w * len * 10; m2 = w / 1000 * len * (n || 1); } }', 'if (w != null && len != null) { m2 = w / 1000 * len * (n || 1); } }'],
  ['RD: spellings of area units aren’t read', "a = ORD_AREA_ALIAS[lo] || ORD_AREA_ALIAS[lo.replace(/ /g, '')];", "a = '';"],
  ['RD: a type’s factor is ignored', '        lv = ordTimesK(lv, ordUnitK(fl));', ''],
  ['RD: a factor of no sign counts', 'return x && typeof x.k === \'number\' && isFinite(x.k) && x.k > 0 ? x.k : 1;', 'return x && typeof x.k === \'number\' && isFinite(x.k) ? x.k : 1;'],
  /* payment schedules (Patch 3) */
  ['RD: a payment ignores the invoice it names', "own = x.p.invoiceId && Object.prototype.hasOwnProperty.call(left, x.p.invoiceId) ? [x.p.invoiceId] : [];", "own = [];"],
  ['RD: the last milestone doesn’t take what is left', "out[ms[lastOpen].id] = Math.max(0, ordR2(V - others));", "out[ms[lastOpen].id] = out[ms[lastOpen].id];"],
  ['RD: an undated payment counts', "if (ordIsRec(p) && ordNum(p.on) != null && (ordNum(p.amount) || 0) > 0 && (before == null || p.on < before))", "if (ordIsRec(p) && (ordNum(p.amount) || 0) > 0 && (before == null || p.on < before))"],
  ['RD: Paid with one invoice of a schedule paid', "return ordPlanOf(o).every(function (m) { return !!ordSent(m) && al.paidOn[m.id] != null; }); }", "return ordPlanOf(o).some(function (m) { return !!ordSent(m) && al.paidOn[m.id] != null; }); }"],
  ['RD: Invoiced with one invoice of a schedule sent', "case 'invoiced': return ordHasPlan(o) ? ordPlanOf(o).every(", "case 'invoiced': return ordHasPlan(o) ? ordPlanOf(o).some("],
  ['RD: an order on a schedule read as one invoice', "if (each === 'order' && ORD_INV_MEASURES[measure] && ordHasPlan(o)) ordInvoices(o)", "if (false) ordInvoices(o)"],
  ['RD: an invoice of a schedule weighs its order’s value', "    if (it.inv) return it.inv.amount || 0;                         // an invoice of a schedule: its amount\n", ""],
  ['RD: a schedule’s last due date ignored', "anchors.invoice = pd.last; anchors.invoiceDue = pd.lastDue;", "anchors.invoice = pd.last; anchors.invoiceDue = null;"],
  ['RD: a system’s invoices read by its missing Invoiced step', "if (at === 'invoiced' && ordHasPlan(o)) return", "if (false) return"],
  ['RD: a schedule paid part way by its order’s one invoice', "if (at === 'paid' && ordHasPlan(o)) {", "if (false) {"],
  ['RD: a schedule’s invoice paid within terms from the order’s', "if (it.inv) {\n          if (!it.inv.sent) return no('notInvoiced');\n          var idue", "if (false) {\n          if (!it.inv.sent) return no('notInvoiced');\n          var idue"],
  /* a target from the orders (November 13) */
  ['RD: a step after shipping dates from the date held to', 'nn > 0 && complete != null ? complete : anchors.ship', 'anchors.ship'],
  ['RD: the delivery anchor ignores the acceptance', 'if (ordDelivered(o)) anchors.delivery = o.acceptance.on; else if (ds)', 'if (ds)'],
  ['RD: a rejected delivery is delivered', "o.acceptance.verdict !== 'rejects'); }", 'true); }'],
  ['RD: checks made from the spec need agreement', 'return q && !q.fromSpec; })', 'return q; })'],
  ['RD: a spec value off the catalog needs no agreement', '&& !o.offCatalog && !o.agreement); }', '&& !o.agreement); }'],
  ['RD: a share target counts the late ones as good', 'allGood = picks.every(function (x) { return x === good; })', 'allGood = true'],
  ['RD: lead time\'s target ignores the date held to', '{ t: ordWdBetween(r, h) }', '{ t: ordWdBetween(r, r) }'],
  ['RD: any statistic over what the POs ask for has a target', "return (mode === 'po' || mode === 'prog') && stat !== 'sum' ? null : mode;", 'return mode;'],
  ['RD: both picks have a target', "return allGood ? 'all' : noneGood ? 'none' : null;", "return allGood ? 'all' : 'none';"],
  ['RD: a target without the Orders document', "if (!od || typeof od !== 'object') return null;", 'if (false) return null;'],
  ['RD: a later agreed date holds without the customer', "|| o.firmness === 'tentative' || a.customer === 'accepted') return agreed;", '|| true) return agreed;'],
  ['RD: weekends count as working days', 'return w !== 0 && w !== 6; }', 'return true; }'],
  ['RD: a shipment on the day is late', "state: sOn <= ref ? 'ontime' : 'late'", "state: sOn < ref ? 'ontime' : 'late'"],
  ['RD: the approval is ignored', 'var appr = !!(st && st.approver', 'var appr = false && !!(st && st.approver'],
  ['RD: a pushback counts as agreed', "(a.answer !== 'agree' && a.answer !== 'deviate')) continue;", "(a.answer !== 'agree' && a.answer !== 'deviate' && a.answer !== 'pushback')) continue;"],
  ['RD: an unpaid invoice past due waits', "if (today > due) return { counts: true, state: 'late'", "if (false) return { counts: true, state: 'late'"],
  ['RD: a partial payment pays the invoice', 'if (sum >= amt - 0.005) return ps[i].on;', 'if (sum > 0) return ps[i].on;'],
  ['RD: cancelled orders count', "if (!o || typeof o !== 'object' || o.cancelled) return false;", "if (!o || typeof o !== 'object') return false;"],
  ['RD: catalog orders always need agreement', '!!(st.skipCatalog && !(o.requirements || []).some(function (q) { return q && !q.fromSpec; }) && !o.offCatalog && !o.agreement)', 'false'],
  ['RD: the spares kit counts as units', 'if (ordUnitLine(l)) units += q; });\n    return prod ? units : all;', 'if (ordUnitLine(l)) units += q; });\n    return all;'],
  ['RD: custom items are not units', 'l.modelId || l.custom === true)); }', 'l.modelId)); }'],
  ['RD: a part shipment completes the order', 'return (got[l.id] || 0) >= l.qty - 1e-9; })) return null;', 'return (got[l.id] || 0) > 0; })) return null;'],
  ['RD: an order shipped on its date is late', "state: comp != null && comp <= held ? 'ontime' : 'late'", "state: comp != null && comp < held ? 'ontime' : 'late'"],
  ['RD: an open order past its date waits', "if (comp == null && !(today > held)) return no('notDue'", "if (comp == null) return no('notDue'"],
  ['RD: lateness in calendar days', 'var lateBy = Math.max(0, ordWdBetween(held, comp != null ? comp : today))', 'var lateBy = Math.max(0, (comp != null ? comp : today) - held)'],
  ['RD: a Shipped gate moved later is ignored', "if (st.done === 'shipped') { if (exp != null && exp > e) e = exp; continue; }", "if (st.done === 'shipped') { continue; }"],
  ['RD: a late build doesn\'t push the ship date', 'if (ship > e) e = ship;', ''],
  ['RD: backlog counts orders waiting on agreement', "if (!ordCommitted(o)) return no('notAgreed');", ''],
  ['RD: backlog counts what has shipped', 'num: Math.round((ordValue(o) - ordShippedValue(o)) * 100) / 100', 'num: ordValue(o)'],
  ['RD: an invoice is overdue on its due date', "if (measure === 'overdue' && !(dueOn != null && today > dueOn))", "if (measure === 'overdue' && !(dueOn != null && today >= dueOn))"],
  ['RD: a part payment clears the invoice', "if (bal <= 0.005) return no('paid', { due: dueOn });", "if (ordPaidSum(o) > 0) return no('paid', { due: dueOn });"],
  ['RD: a shipment is priced at the first line', 'var l = byId[x && x.lineId]; if (l) v += ordLineTotal', 'var l = (o.lines || [])[0]; if (l) v += ordLineTotal'],
  ['RD: lead time from the agreement', 'num: ordWdBetween(recd, fin)', 'num: ordWdBetween(ordNum((o.agreement || {}).on) || recd, fin)'],
  ['RD: a share by value counts orders, not value', '    return ordValue(it.ord);\n  }', '    return 1;\n  }'],
  ['RD: a cancelled order\'s milestone stays', "if (!o || typeof o !== 'object' || o.cancelled) return;", "if (!o || typeof o !== 'object') return;"],
  ['RD: a milestone by units counts the spares kit', '(un.length ? un : ls).forEach', 'ls.forEach'],
  ['RD: a milestone every unit shipped is done', 'return q > 0 ? Math.min(99, Math.round(10000 * sh / q) / 100) : 0;', 'return q > 0 ? Math.round(10000 * sh / q) / 100 : 0;'],
  ['RD: a milestone is done at any step', 'return ordStepDone(o, st) ? 100 : 0;', 'return 100;'],
  ['RD: a milestone part paid gets nothing', 'return o.invoice.amount > 0 ? Math.max(0, Math.min(99, Math.round(10000 * ordPaidSum(o) / o.invoice.amount) / 100)) : 0;', 'return 0;'],
  ['RD: milestones by value weigh the same', 'Math.round(G * b[1] / V * 100) / 100', 'Math.round(G / bound.length * 100) / 100'],
  /* a total of an area (November 14) */
  ['RD: a total of an area reads one unit per order', 'var perShip = ordAreaTotal(kpi);', 'var perShip = false;'],
  ['RD: a total of an area counts every line, not the requirement\'s', '(!ids || ids.indexOf(l.id) >= 0)) { by[l.id] = l;', 'true) { by[l.id] = l;'],
  ['RD: a total of an area counts the spares kit', 'if (ordUnitLine(l)) units += n; });\n    return lm.prod ? units : all;', 'if (ordUnitLine(l)) units += n; });\n    return all;'],
  ['RD: an order with nothing shipped drops out of a total of an area', "if (!sent) add(o, { id: o.id, kind: 'order', name: ordLabel(o), day: null, units: 0 });", ''],
  /* the product-type spec (November 14) */
  ['RD: a line\'s own type ignored, its product\'s read', "    if (ordIsKind(l.kind)) return l.kind;\n    var pm = km", "    if (false) return l.kind;\n    var pm = km"],
  ['RD: a membrane\'s size read off roll goods', "return key === 'size' ? sp.form !== 'roll'", "return key === 'size' ? true"],
  ['RD: a UCCM reads a MEA\'s layers', "if (kind === 'uccm' || kind === 'ccm') return !ORD_MEA_ONLY[key];", ''],
  ['RD: hydrogen not by its molar mass', 'I * cells / (2 * ORD_F) * ORD_MH2 * 86.4', 'I * cells / (2 * ORD_F) * 2 * 86.4'],
  ['RD: metal for the order in milligrams', "r = key.slice(2) === 'Mg' ? each : perQ(each, 1000);", "r = key.slice(2) === 'Mg' ? each : perQ(each, 1);"],
  ['RD: the border a side counted once', 'r = m && ac ? ((m.L - ac.L) + (m.W - ac.W)) / 4 : null;', 'r = m && ac ? ((m.L - ac.L) + (m.W - ac.W)) / 2 : null;'],
  ['RD: a choice not made never its default', "return (known ? x : String(f.def || '')) === String(f.v);", "return (known ? x : '') === String(f.v);"],
  ['RD: a choice not one of its options read as made', '(!Array.isArray(f.opts) || f.opts.indexOf(x) >= 0);', 'true;'],
  ['RD: the type and spec filters ignored', 'if (ordTypeScoped(sc)) {', 'if (false) {'],
  ['RD: a spec filter of the type read keeps its orders, not its lines', 'if (sf && sf.kind === lk && !ordSpecIs(l, sf)) return;', ''],
  ['RD: a spec value read off a field the sheet hides', ': ordSpecShown(fl.kind, lsp, fl.key) ? ordSpecNum(it.line, fl.key, fl.axis) : null;', ': ordSpecNum(it.line, fl.key, fl.axis);'],
  ['RD: spec values not dated by the PO', "day: ordNum(o.receivedOn), line: l, field: fd", 'day: null, line: l, field: fd'],
  /* a Total counts every unit; several types read as one (November 14) */
  ['RD: a Total of one unit\'s value counts one unit', "if (it.total && ordSpecPer(fl) === 'unit') {", 'if (false) {'],
  ['RD: roll goods count their quantity, not their rolls', "if (kind === 'membrane' && l && ordRec(l.spec) && l.spec.form === 'roll') {", 'if (false) {'],
  ['RD: a value for the line in all counted per unit', 'var ORD_LINE_SPEC = { rolls: 1, testCells: 1 }, ORD_LINE_CALC = { m2: 1, memM2: 1, anG: 1, caG: 1, powerOrder: 1, h2Order: 1 };', 'var ORD_LINE_SPEC = {}, ORD_LINE_CALC = {};'],
  ['RD: a line with no quantity totalled as one', 'var q = ordNum(l && l.qty);\n    return q != null && q > 0 ? q : null;', 'var q = ordNum(l && l.qty);\n    return q != null && q > 0 ? q : 1;'],
  ['RD: several types read as the first', '!out[f.kind]) { out[f.kind] = f; n++; }', '!n) { out[f.kind] = f; n++; }']
];
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { rdChecks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(FAIL ? PASS + ' passed, ' + FAIL + ' failed' : PASS + ' passed, 0 failed');
if (FAIL) process.exitCode = 1;

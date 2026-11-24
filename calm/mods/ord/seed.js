/* ============================================================================
   Orders seed (November 9, Patch 1 of "Sales & Execution: linking orders"). Today is Tue 2026-10-13.
   - Close three utility pilot agreements (Sam, Business Development) takes orders. Qualify the 10-cell short
     stack (Toru) delivers Tera stack and Tera system orders; Run full roll-to-roll membrane production (Erin)
     delivers HP membrane. Tera stack and Tera system follow Built to order, HP membrane From stock.
   - On Oct 8 Corey made the CTO the approver of Built to order's Technical agreement, so orders added since
     (PO-1042, PO-1043) need his approval; PO-1038, added Oct 1, keeps the steps it started with.
   - PO-1036 is paid and closed; PO-1038 is being built and tested; PO-1041 has shipped 20 of 40 m²;
     PO-1042 waits on Corey's approval (Toru agreed with a deviation); PO-1043 waits on Toru's answer.
   The document is the shared "orders" document's shape (kit/orders.js), so REPAIR.orders leaves it unchanged.
   ========================================================================== */
function seed_ord(S) {
  var D = calmDay, TS = calmTs, P = S.portfolio;
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  var takes = find(P.objectives, 'OBJ-BD-2026Q4-01'), stacks = find(P.objectives, 'OBJ-EL-2026Q4-01'), membrane = find(P.objectives, 'OBJ-FC-2026Q4-01');
  if (takes) takes.orders = { takes: true };
  if (stacks) stacks.orders = { delivers: true, productIds: ['PRD-EL-1', 'PRD-EL-2'] };
  if (membrane) membrane.orders = { delivers: true, productIds: ['PRD-FC-1'] };
  [['PRD-EL-1', 'built-to-order'], ['PRD-EL-2', 'built-to-order'], ['PRD-FC-1', 'from-stock']].forEach(function (x) { var p = find(P.products, x[0]); if (p) p.orderProcessId = x[1]; });

  function due(from, n, unit, terms) { var d = { from: from, n: n, unit: unit || 'wd' }; if (terms) d.terms = true; return d; }
  function st(id, name, team, done, d, extra) { var s = { id: id, name: name, team: team, done: done, due: d, approver: null }; for (var k in (extra || {})) s[k] = extra[k]; return s; }
  function built(approver) {
    return [
      st('po', 'PO received', 'sales', 'added', due('po', 0)),
      st('agree', 'Technical agreement', 'tech', 'answer', due('po', 2), { approver: approver || null }),
      st('build', 'Built and tested', 'tech', 'manual', due('ship', -5)),
      st('ship', 'Shipped', 'tech', 'shipped', due('ship', 0)),
      st('deliver', 'Delivered', 'sales', 'accepted', due('ship', 5, 'd')),
      st('invoice', 'Invoiced', 'sales', 'invoiced', due('delivery', 0, 'd')),
      st('pay', 'Paid', 'sales', 'paid', due('invoice', 0, 'd', true))
    ];
  }
  function stock() {
    return [
      st('po', 'PO received', 'sales', 'added', due('po', 0)),
      st('agree', 'Technical agreement', 'tech', 'answer', due('po', 2), { skipCatalog: true }),
      st('pick', 'Picked and packed', 'tech', 'manual', due('ship', -1)),
      st('ship', 'Shipped', 'tech', 'shipped', due('ship', 0)),
      st('deliver', 'Delivered', 'sales', 'accepted', due('ship', 5, 'd')),
      st('invoice', 'Invoiced', 'sales', 'invoiced', due('delivery', 0, 'd')),
      st('pay', 'Paid', 'sales', 'paid', due('invoice', 0, 'd', true))
    ];
  }
  function h(id, at, by, what) { return { id: id, at: TS(at), by: by, what: what }; }
  function file(id, name) { return { id: id, name: name, url: 'https://example.com/celadyne/' + encodeURIComponent(name) }; }
  function order(o) {
    var base = { files: [], lines: [], terms: 30, shipBy: null, firmness: 'want', requirements: [], salesObjectiveId: 'OBJ-BD-2026Q4-01',
      agreement: null, pastAgreements: [], shipments: [], acceptance: null, invoice: null, payments: [], cancelled: null, history: [] };
    for (var k in o) base[k] = o[k];
    return base;
  }
  var stackReqs = function (pfx) {
    return [
      { id: pfx + '-r1', type: 'kpi', name: 'Stack power at rated current', targetType: 'statistical', statistic: 'min', direction: 'up', target: 25, unit: 'kW', sampleId: pfx + '-r5' },
      { id: pfx + '-r2', type: 'kpi', name: 'H₂ outlet pressure', targetType: 'demonstration', direction: 'up', target: 30, unit: 'bar', sampleId: '' },
      { id: pfx + '-r3', type: 'kpi', name: 'Cell voltage at 2 A/cm²', targetType: 'statistical', statistic: 'average', direction: 'down', target: 1.9, unit: 'V', sampleId: pfx + '-r5' },
      { id: pfx + '-r4', type: 'dim', name: 'Stack height', spec: 'tol', nominal: 820, tol: 3, unit: 'mm', sampleId: '' },
      { id: pfx + '-r5', type: 'samples', name: 'Factory test runs', count: 3, per: 'unit', shipped: false },
      { id: pfx + '-r6', type: 'passfail', name: 'Leak test at 42 bar', criterion: '1.5 × the outlet pressure', on: 'each' },
      { id: pfx + '-r7', type: 'doc', name: 'Factory test report' }
    ];
  };

  var orders = {};
  orders['ord-1036'] = order({
    id: 'ord-1036', no: 1036, customer: 'Ridgeline Power', customerPo: 'RP-4402', receivedOn: D('2026-10-01'),
    lines: [{ id: 'l1', productId: 'PRD-FC-1', modelId: '', desc: '', qty: 10, unit: 'm²', unitPrice: 310 }],
    shipBy: D('2026-10-05'), firmness: 'want', deliveringObjectiveId: 'OBJ-FC-2026Q4-01', processId: 'from-stock', processName: 'From stock', steps: stock(),
    shipments: [{ id: 'sh1', on: D('2026-10-02'), lines: [{ lineId: 'l1', qty: 10 }], carrier: 'UPS', tracking: '1Z 884 120', files: [], by: 'erin@celadyne.com', at: TS('2026-10-02T21:00:00Z') }],
    acceptance: { on: D('2026-10-05'), name: 'Jordan Alvarez', file: null, by: 'sam@celadyne.com', at: TS('2026-10-05T16:00:00Z') },
    invoice: { number: 'INV-2026-104', amount: 3100, on: D('2026-10-05'), dueOn: D('2026-11-04'), by: 'sam@celadyne.com', at: TS('2026-10-05T16:10:00Z') },
    payments: [{ id: 'pay1', on: D('2026-10-09'), amount: 3100, ref: 'ACH 55120', by: 'sam@celadyne.com', at: TS('2026-10-09T15:00:00Z') }],
    createdAt: TS('2026-10-01T15:00:00Z'), createdBy: 'sam@celadyne.com',
    history: [h('h1', '2026-10-01T15:00:00Z', 'sam@celadyne.com', 'Added the order'), h('h2', '2026-10-02T21:00:00Z', 'erin@celadyne.com', 'Recorded a shipment: 10 m² of 10 m²'),
      h('h3', '2026-10-05T16:00:00Z', 'sam@celadyne.com', 'Recorded delivery, accepted by Jordan Alvarez'), h('h4', '2026-10-05T16:10:00Z', 'sam@celadyne.com', 'Recorded invoice INV-2026-104, $3,100'),
      h('h5', '2026-10-09T15:00:00Z', 'sam@celadyne.com', 'Recorded a payment of $3,100')]
  });
  orders['ord-1036'].steps[2].doneOn = D('2026-10-02'); orders['ord-1036'].steps[2].doneBy = 'erin@celadyne.com'; orders['ord-1036'].steps[2].doneAt = TS('2026-10-02T18:00:00Z');

  orders['ord-1038'] = order({
    id: 'ord-1038', no: 1038, customer: 'Ridgeline Power', customerPo: 'RP-4417', receivedOn: D('2026-10-01'),
    files: [file('f1', 'RP-4417.pdf')],
    lines: [{ id: 'l1', productId: 'PRD-EL-1', modelId: 'MDL-EL-1-1', desc: '', qty: 4, unit: '', unitPrice: 2200 }],
    shipBy: D('2026-10-30'), firmness: 'want',
    requirements: [
      { id: '1038-r1', type: 'kpi', name: 'Cell voltage at 2 A/cm²', targetType: 'statistical', statistic: 'average', direction: 'down', target: 1.9, unit: 'V', sampleId: '1038-r2' },
      { id: '1038-r2', type: 'samples', name: 'Test runs', count: 2, per: 'unit', shipped: false },
      { id: '1038-r3', type: 'doc', name: 'Factory test report' }
    ],
    deliveringObjectiveId: 'OBJ-EL-2026Q4-01', processId: 'built-to-order', processName: 'Built to order', steps: built(null),
    agreement: { answer: 'agree', deviations: '', reasons: '', shipOn: D('2026-10-30'), note: 'Short stacks from the qualification build.', on: D('2026-10-02'), by: 'toru@celadyne.com', at: TS('2026-10-02T17:00:00Z'), customer: null, approval: null },
    createdAt: TS('2026-10-01T16:00:00Z'), createdBy: 'sam@celadyne.com',
    history: [h('h1', '2026-10-01T16:00:00Z', 'sam@celadyne.com', 'Added the order'), h('h2', '2026-10-02T17:00:00Z', 'toru@celadyne.com', 'Agreed as sent, ship Oct 30')]
  });

  orders['ord-1041'] = order({
    id: 'ord-1041', no: 1041, customer: 'Tamarack Energy', customerPo: 'TE-0921', receivedOn: D('2026-10-05'),
    lines: [{ id: 'l1', productId: 'PRD-FC-1', modelId: '', desc: '', qty: 40, unit: 'm²', unitPrice: 310 }],
    shipBy: D('2026-10-16'), firmness: 'want', deliveringObjectiveId: 'OBJ-FC-2026Q4-01', processId: 'from-stock', processName: 'From stock', steps: stock(),
    shipments: [{ id: 'sh1', on: D('2026-10-09'), lines: [{ lineId: 'l1', qty: 20 }], carrier: 'FedEx Freight', tracking: '7744 1020', files: [], by: 'erin@celadyne.com', at: TS('2026-10-09T20:00:00Z') }],
    createdAt: TS('2026-10-05T15:00:00Z'), createdBy: 'sam@celadyne.com',
    history: [h('h1', '2026-10-05T15:00:00Z', 'sam@celadyne.com', 'Added the order'), h('h2', '2026-10-08T19:00:00Z', 'erin@celadyne.com', 'Marked Picked and packed done'), h('h3', '2026-10-09T20:00:00Z', 'erin@celadyne.com', 'Recorded a shipment: 20 m² of 40 m²')]
  });
  orders['ord-1041'].steps[2].doneOn = D('2026-10-08'); orders['ord-1041'].steps[2].doneBy = 'erin@celadyne.com'; orders['ord-1041'].steps[2].doneAt = TS('2026-10-08T19:00:00Z');

  orders['ord-1042'] = order({
    id: 'ord-1042', no: 1042, customer: 'Sawtooth H2 Hub', customerPo: 'SH-PO-118', receivedOn: D('2026-10-09'),
    files: [file('f1', 'Sawtooth-PO-118.pdf'), file('f2', 'Sawtooth-spec-rev-A.pdf')],
    lines: [{ id: 'l1', productId: 'PRD-EL-1', modelId: 'MDL-EL-1-1', desc: '', qty: 1, unit: '', unitPrice: 93000 }],
    shipBy: D('2026-12-11'), firmness: 'need', requirements: stackReqs('1042'),
    deliveringObjectiveId: 'OBJ-EL-2026Q4-01', processId: 'built-to-order', processName: 'Built to order', steps: built({ kind: 'cto' }),
    agreement: { answer: 'deviate', deviations: 'Outlet 28 bar, not 30, as rated.', reasons: '', shipOn: D('2026-12-11'), note: 'Builds in the December slot.', on: D('2026-10-12'), by: 'toru@celadyne.com', at: TS('2026-10-12T21:20:00Z'), customer: null, approval: { state: 'waiting' } },
    createdAt: TS('2026-10-09T17:00:00Z'), createdBy: 'sam@celadyne.com',
    history: [h('h1', '2026-10-09T17:00:00Z', 'sam@celadyne.com', 'Added the order'), h('h2', '2026-10-12T21:20:00Z', 'toru@celadyne.com', 'Agreed with deviations: Outlet 28 bar, not 30, as rated. Waiting for the CTO’s approval')]
  });

  orders['ord-1043'] = order({
    id: 'ord-1043', no: 1043, customer: 'Ridgeline Power', customerPo: 'RP-4471', receivedOn: D('2026-10-12'),
    files: [file('f1', 'RP-4471.pdf'), file('f2', 'Ridgeline-spec-rev-B.pdf')],
    lines: [{ id: 'l1', productId: 'PRD-EL-1', modelId: 'MDL-EL-1-1', desc: '', qty: 2, unit: '', unitPrice: 93000 }],
    shipBy: D('2026-12-11'), firmness: 'need', requirements: stackReqs('1043'),
    deliveringObjectiveId: 'OBJ-EL-2026Q4-01', processId: 'built-to-order', processName: 'Built to order', steps: built({ kind: 'cto' }),
    createdAt: TS('2026-10-12T16:00:00Z'), createdBy: 'sam@celadyne.com',
    history: [h('h1', '2026-10-12T16:00:00Z', 'sam@celadyne.com', 'Added the order')]
  });

  /* a system's process (Patch 3, board 5.6), as kit/orders.js seeds it: factory acceptance carries the requirements,
     technical marks installed and site acceptance, and its schedule invoices 30% with the order, 60% on shipping and
     10% at site acceptance */
  function system() {
    return [
      st('po', 'PO received', 'sales', 'added', due('po', 0)),
      st('agree', 'Technical agreement', 'tech', 'answer', due('po', 2)),
      st('build', 'Built', 'tech', 'manual', due('ship', -10)),
      st('fat', 'Factory acceptance', 'tech', 'manual', due('ship', -5), { carries: true, doneLabel: 'Factory acceptance passed' }),
      st('ship', 'Shipped', 'tech', 'shipped', due('ship', 0)),
      st('deliver', 'Received at site', 'sales', 'accepted', due('ship', 5, 'd'), { doneLabel: 'Date received at site' }),
      st('install', 'Installed', 'tech', 'manual', due('delivery', 7), { doneLabel: 'Installed' }),
      st('sat', 'Site acceptance', 'tech', 'manual', due('delivery', 12), { doneLabel: 'Site acceptance passed' }),
      st('pay', 'Paid', 'sales', 'paid', due('invoice', 0, 'd', true))
    ];
  }
  var processes = {
    'built-to-order': { id: 'built-to-order', name: 'Built to order', order: 1, steps: built({ kind: 'cto' }), changedAt: TS('2026-10-08T15:00:00Z'), changedBy: 'corey@celadyne.com' },
    'from-stock': { id: 'from-stock', name: 'From stock', order: 2, steps: stock(), changedAt: null, changedBy: '' },
    'system': { id: 'system', name: 'System with site acceptance', order: 3, steps: system(), pay: [{ id: 'm-po', share: 30, at: 'po' }, { id: 'm-ship', share: 60, at: 'ship' }, { id: 'm-sat', share: 10, at: 'sat' }], changedAt: null, changedBy: '' }
  };
  S.orders = { v: 1, seq: 1043, processes: processes, orders: orders, seeded: { system: true } };
}

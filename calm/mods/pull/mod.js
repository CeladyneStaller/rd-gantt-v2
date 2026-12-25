/* ============================================================================
   Pulled KPIs (October 2026). A pulled KPI is a statistical KPI whose readings are pulled from other work
   instead of posted: each matching objective, key result, stage-gate, workstream, kanban tile, experiment or
   logic tree gives one reading (its score, its days behind schedule, its state, a dated happening), and the
   KPI's statistic runs over them: an average, a median, a count of the ones past a threshold. It sits on a
   key result or a stage-gate like any KPI, takes a target and feeds the score. The engine works the value out
   (RD.pulledResult, against every document the page has), so every app scores it the same way; this module
   draws it and lets leaders make and change it.

   Leaders: a division's lead (roster leadDivisions, leadUnits, or a legacy leadOf naming the division), the
   CTO and the CEO. They get "Readings: Posted here | Pulled from other work" at the top of a new KPI's or
   target's sheet, and Edit / Delete on a pulled row. Everyone sees the value and what it pulled.

   Orders (November 9, Patch 3 of the orders build plan): a key result can read the customer orders instead (RD's
   orders as a source): shipments on time, order value received, units shipped, orders agreed within N working days,
   invoices paid within terms, cash collected; counted for the orders its objective takes or delivers, or every
   order, by period and product. "From the orders" joins the Readings choice for its leaders, and for its owners
   when the objective takes or delivers orders; they edit and delete it too. Nobody posts readings for it.
   November 10 (row 4 of the canvas, boards 4.1 and 4.4): twenty measures over orders, in four families (money,
   delivery and delays, requirements, volume); customer and process; only the orders ticked; Count for any number and
   Share by value for a status over orders; a requirement read by name against each order's own target.
   November 14 (row 7 of the canvas, boards 7.1 to 7.5): the sheet asks what to track first. On the POs: what they ask
   for, counted when each arrives (order value, orders, units, an amount from the spec), against a target you set.
   Delivering them: how much of what they ask for has reached a stage (made, shipped, delivered; for value also
   invoiced, paid and still to ship), against what the POs received in the period ask for (November 18: the figure
   On the POs gives; before, what the orders due in the period called for). Then On time, Getting paid and
   Requirements, a measure each. Saved KPIs keep their measure and find their place.

   PUBLIC API (the KPI, key result and review modules call these when PULL is in the build)
   -----------------------------------------------------------------------------------------
   PULL.row(C, ctx, T, k, row, { name, edKey })  a pulled KPI's KPI-table row: the value as a dropdown button that
                                    shows what it pulled, a sentence, the readings drawer, Edit / Delete for leaders
   PULL.tgSeg(C, ctx, sheet)        the Readings choice for a new KPI or target ('kpi.target' sheet), or null
   PULL.openEdit(C, ctx, k)         Edit KPI on a pulled KPI: its sheet for a leader, a note for anyone else
   PULL.reviewNote(C, k)            the Overview's note ("Pulled: 1 of 5 objectives more than 10 days behind schedule.")
   PULL.isLeader(C, divId)          may this person make and change pulled KPIs in that division?
   PULL.isLeaderOfObj(C, objId)     the same, for the division an objective belongs to
   PULL.isOrders(k)                 does this KPI read the customer orders (shipments, orders or payments)?
   PULL.canOrders(C, objId)         may this person make and change one on that objective's key results: its leaders,
                                    and its owners when it takes or delivers orders (November 9, orders Patch 3)
   PULL.result(C, k)                RD.pulledResult(k) against this page's documents
   ========================================================================== */
const PULL = (function () {
  /* ------------------------------------------------------------------ words */
  const NOUN = {
    objective: ['objective', 'objectives'], keyResult: ['key result', 'key results'], gate: ['stage-gate', 'stage-gates'],
    workstream: ['workstream', 'workstreams'], tile: ['tile', 'tiles'], experiment: ['experiment', 'experiments'], tree: ['logic tree', 'logic trees'],
    order: ['order', 'orders'], shipment: ['shipment', 'shipments'], payment: ['payment', 'payments']
  };
  const noun = (each, n) => { const w = NOUN[each] || ['item', 'items']; return n === 1 ? w[0] : w[1]; };
  /* the measures read invoice by invoice: an order on a payment schedule counts each of its invoices (Patch 3) */
  const INV_MS = { paidInTerms: 1, invoiced: 1, owed: 1, overdue: 1, daysToPaid: 1 };
  const nounFor = (measure, each, n) => (INV_MS[measure] && each === 'order' ? (n === 1 ? 'invoice' : 'invoices') : SPEC_MS[measure] && each === 'order' ? (n === 1 ? 'order line' : 'order lines') : noun(each, n));
  /* a total of an area reads each shipment (November 14): "2 shipments counted"; "6 samples", "1 stack", a line without a unit "2" */
  const shipRes = (res) => !!res && (res.items || []).some((x) => x.units != null);
  const shipNoun = (res, n, other) => (shipRes(res) ? (n === 1 ? 'shipment' : 'shipments') : other(n));
  const unitsText = (n, uw) => (typeof ORD !== 'undefined' && ORD.qtyText ? ORD.qtyText(n, uw || '') : withU(String(n), uw || ''));
  const EACH = [['objective', 'Objective'], ['keyResult', 'Key result'], ['gate', 'Stage-gate'], ['workstream', 'Workstream'], ['tile', 'Kanban tile'], ['experiment', 'Experiment'], ['tree', 'Logic tree']];
  /* customer orders (November 9, Patch 3 of "Sales & Execution: linking orders"): the value follows the orders */
  /* what to track (November 14, row 7): the orders two ways, then how they go. On the POs and delivering them pick an
     amount (and a stage); the rest a measure. Each path: [track, amount, stage, each, measure] */
  const TRACKS = [
    ['pos', 'On the POs', 'What the POs ask for, counted when each one arrives. You set the target.'],
    ['dlv', 'Delivering them', 'How much of what the POs ask for has reached a stage. Left blank, the target is what the POs received in the period ask for, the figure On the POs gives.'],
    ['ontime', 'On time', 'Whether the orders keep their dates: shipments, orders complete, lateness, lead time and agreeing.'],
    ['paid', 'Getting paid', 'Whether invoices are paid on their terms: paid within terms, days to get paid, owed and overdue.'],
    ['reqs', 'Requirements', 'What technical reads against what each order asked: a requirement’s reading, or whether it’s met.']
  ];
  const AMOUNTS = { pos: [['value', 'Order value'], ['orders', 'Orders'], ['units', 'Units'], ['spec', 'From the spec']], dlv: [['value', 'Order value'], ['units', 'Units'], ['spec', 'From the spec']] };
  const STAGE3 = [['made', 'Made'], ['shipped', 'Shipped'], ['delivered', 'Delivered']];
  const STAGES = { value: STAGE3.concat([['invoiced', 'Invoiced'], ['paid', 'Paid'], ['left', 'Still to ship']]), units: STAGE3, spec: STAGE3 };
  const PATHS = [
    ['pos', 'value', '', 'order', 'booked'], ['pos', 'orders', '', 'order', 'received'], ['pos', 'units', '', 'order', 'unitsOrdered'], ['pos', 'spec', '', 'order', 'spec'],
    ['dlv', 'value', 'made', 'order', 'valueMade'], ['dlv', 'value', 'shipped', 'shipment', 'valueShipped'], ['dlv', 'value', 'delivered', 'order', 'valueDelivered'],
    ['dlv', 'value', 'invoiced', 'order', 'invoiced'], ['dlv', 'value', 'paid', 'payment', 'cash'], ['dlv', 'value', 'left', 'order', 'backlog'],
    ['dlv', 'units', 'made', 'order', 'unitsMade'], ['dlv', 'units', 'shipped', 'shipment', 'unitsShipped'], ['dlv', 'units', 'delivered', 'order', 'unitsDelivered'],
    ['dlv', 'spec', 'made', 'order', 'specMade'], ['dlv', 'spec', 'shipped', 'order', 'specShipped'], ['dlv', 'spec', 'delivered', 'order', 'specDelivered'],
    ['ontime', '', '', 'shipment', 'shipOnTime'], ['ontime', '', '', 'order', 'completeOnTime'], ['ontime', '', '', 'order', 'wdLate'], ['ontime', '', '', 'order', 'forecastSlip'],
    ['ontime', '', '', 'order', 'leadTime'], ['ontime', '', '', 'order', 'agreedIn'], ['ontime', '', '', 'order', 'daysToAgree'],
    ['paid', '', '', 'order', 'paidInTerms'], ['paid', '', '', 'order', 'daysToPaid'], ['paid', '', '', 'order', 'owed'], ['paid', '', '', 'order', 'overdue'],
    ['reqs', '', '', 'order', 'reqReading'], ['reqs', '', '', 'order', 'reqMet']
  ];
  /* a measure's place: a spec value or one worked out (saved before the tracks) is On the POs, from the spec */
  const pathOf = (each, measure) => { const mm = measure === 'specCalc' ? 'spec' : measure; const r = PATHS.find((x) => x[3] === each && x[4] === mm); return r ? { track: r[0], amount: r[1], stage: r[2] } : null; };
  const ORDER_MS = PATHS.map((r) => [r[3], r[4]]).concat([['order', 'specCalc']]);
  const ORD_SNAP = { backlog: 1, owed: 1, overdue: 1, forecastSlip: 1 };   // read as of today, whatever the period
  const isReqM = (id) => id === 'reqReading' || id === 'reqMet';
  const SPEC_MS = { spec: 1, specCalc: 1, specMade: 1, specShipped: 1, specDelivered: 1 };
  /* delivering them (row 7): each order's value or units, or each line's spec amount, at a stage */
  const PROG_MS = { valueMade: 'made', unitsMade: 'made', valueDelivered: 'delivered', unitsDelivered: 'delivered', specMade: 'made', specShipped: 'shipped', specDelivered: 'delivered' };
  const isOrderEach = (e) => e === 'order' || e === 'shipment' || e === 'payment';
  const BAND3 = [['on-track', 'on track'], ['at-risk', 'at risk'], ['off-track', 'off track']];
  /* what can be read from each item. kind: number | state | event (the engine's RD.PULL_MEASURES agrees);
     of: what a statistic is "of"; thr: the words for above / below a threshold ({t} is the threshold) */
  const MEASURES = {
    objective: [
      { id: 'score', kind: 'number', label: 'Score', desc: 'Each objective’s score, the mean of its key results.', unit: '%', of: 'objective scores', what: 'objective score', thr: ['scoring above {t}%', 'scoring below {t}%'], dir: 'up', stat: 'average', target: '80', threshold: '80' },
      { id: 'slip', kind: 'number', label: 'Days behind schedule', desc: 'How far its stage-gates and tasks forecast past their planned dates, as on the objective’s Schedule card. More than 10 trips its alarm.', unit: 'days', of: 'objective delays', what: 'days behind schedule', thr: ['more than {t} days behind schedule', 'less than {t} days behind schedule'], dir: 'down', stat: 'countAbove', target: '0', threshold: '10' },
      { id: 'health', kind: 'number', label: 'Gate health', desc: 'Share of gates passed in each objective’s weakest workstream.', unit: '%', of: 'objectives’ gate health', what: 'gate health', thr: ['with gate health above {t}%', 'with gate health below {t}%'], dir: 'up', stat: 'average', target: '80', threshold: '50' },
      { id: 'status', kind: 'state', label: 'Status', desc: 'On track (80 and up), at risk (65 to 79) or off track, by score.', base: ['objective', 'objectives'], states: BAND3, pick: ['on-track'], dir: 'up', stat: 'share', target: '80' }
    ],
    keyResult: [
      { id: 'krScore', kind: 'number', label: 'Score', desc: 'Each key result’s score.', unit: '%', of: 'key result scores', what: 'key result score', thr: ['scoring above {t}%', 'scoring below {t}%'], dir: 'up', stat: 'average', target: '80', threshold: '80' },
      { id: 'krPace', kind: 'state', label: 'Pace', desc: 'On track, at risk or off track against the time its objective has used.', base: ['key result', 'key results'], states: BAND3, pick: ['on-track'], dir: 'up', stat: 'share', target: '80' }
    ],
    gate: [
      { id: 'daysLate', kind: 'number', label: 'Days late', desc: 'Gates due so far: days past the committed date, 0 when passed on time. Gates not due yet wait.', unit: 'days', of: 'gate delays', what: 'days late', thr: ['more than {t} days late', 'less than {t} days late'], dir: 'down', stat: 'countAbove', target: '0', threshold: '5' },
      { id: 'onTime', kind: 'state', label: 'Passed on time', desc: 'Gates due so far: passed on time, passed late, or overdue.', base: ['stage-gate due so far', 'stage-gates due so far'], states: [['ontime', 'passed on time'], ['late', 'passed late'], ['overdue', 'overdue']], pick: ['ontime'], dir: 'up', stat: 'share', target: '90' },
      { id: 'gateScore', kind: 'number', label: 'Readiness', desc: 'Each gate’s score, the mean of its targets.', unit: '%', of: 'gate readiness scores', what: 'gate readiness', thr: ['more than {t}% ready', 'less than {t}% ready'], dir: 'up', stat: 'average', target: '80', threshold: '50' }
    ],
    workstream: [
      { id: 'wsShare', kind: 'number', label: 'Gates passed', desc: 'Each workstream’s share of its gates passed.', unit: '%', of: 'workstreams’ shares passed', what: 'share of gates passed', thr: ['with more than {t}% passed', 'with less than {t}% passed'], dir: 'up', stat: 'min', target: '50', threshold: '50' }
    ],
    tile: [
      { id: 'finished', kind: 'state', label: 'Finished', desc: 'Tiles that reached the board’s last stage. Parked tiles wait.', base: ['tile', 'tiles'], states: [['finished', 'finished'], ['open', 'not finished']], pick: ['finished'], dir: 'up', stat: 'share', target: '100' },
      { id: 'stageHealth', kind: 'state', label: 'Stage health', desc: 'Tiles in a stage: on track, at risk or breached against their swimlane’s limits.', base: ['tile in a stage', 'tiles in a stage'], states: [['on-track', 'on track'], ['at-risk', 'at risk'], ['breached', 'breached']], pick: ['on-track'], dir: 'up', stat: 'share', target: '80' },
      { id: 'daysInStage', kind: 'number', label: 'Days in stage', desc: 'Days each tile has spent in its current stage.', unit: 'days', of: 'tiles’ days in stage', what: 'days in stage', thr: ['more than {t} days in their stage', 'less than {t} days in their stage'], dir: 'down', stat: 'countAbove', target: '0', threshold: '14' },
      { id: 'finishedIn', kind: 'event', label: 'Finished in a window', desc: 'Tiles that reached the last stage within the window.', verb: 'finished', dir: 'up', stat: 'count', target: '' },
      { id: 'daysToFinish', kind: 'number', label: 'Days to finish', desc: 'Start to last stage, for tiles finished within the window.', unit: 'days', of: 'tiles’ days to finish', what: 'days to finish', thr: ['taking more than {t} days', 'taking less than {t} days'], dir: 'down', stat: 'median', target: '', threshold: '60', windowed: true, verb: 'finished' }
    ],
    experiment: [
      { id: 'concluded', kind: 'event', label: 'Concluded in a window', desc: 'Experiments completed within the window.', verb: 'concluded', dir: 'up', stat: 'count', target: '' },
      { id: 'hypothesis', kind: 'state', label: 'Hypothesis', desc: 'Concluded experiments: hypothesis confirmed, refuted or not called.', base: ['concluded experiment', 'concluded experiments'], states: [['confirmed', 'confirmed'], ['refuted', 'refuted'], ['none', 'not called']], pick: ['confirmed'], dir: 'up', stat: 'share', target: '50' },
      { id: 'expStatus', kind: 'state', label: 'Status', desc: 'Planned, in progress or complete.', base: ['experiment', 'experiments'], states: [['planned', 'planned'], ['in_progress', 'in progress'], ['complete', 'complete']], pick: ['in_progress'], dir: 'up', stat: 'count', target: '' },
      { id: 'daysRunning', kind: 'number', label: 'Days running', desc: 'Days since each in-progress experiment’s planned start.', unit: 'days', of: 'experiments’ days running', what: 'days running', thr: ['running more than {t} days', 'running less than {t} days'], dir: 'down', stat: 'countAbove', target: '0', threshold: '30' }
    ],
    tree: [
      { id: 'treeOutcome', kind: 'state', label: 'Outcome', desc: 'Where each logic tree ended: at its target, in an FMEA, halted, or still open.', base: ['logic tree', 'logic trees'], states: [['success', 'ended at the target'], ['pause', 'went to an FMEA'], ['stop', 'halted'], ['open', 'still open']], pick: ['success'], dir: 'up', stat: 'count', target: '' }
    ],
    shipment: [
      { id: 'valueShipped', kind: 'number', label: 'Value shipped', desc: 'Each shipment’s lines at their order prices, in the quarter it shipped. A part shipment counts its part.', unit: '$', of: 'shipments', what: 'value shipped', thr: ['worth more than {t}', 'worth less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'shipOnTime', kind: 'state', label: 'Shipments on or before the agreed date', desc: 'Each shipment against the date its order is held to: the agreed ship date once it holds, else the date asked.', base: ['shipment', 'shipments'], states: [['ontime', 'on time'], ['late', 'late']], pick: ['ontime'], dir: 'up', stat: 'share', target: '' },
      { id: 'unitsShipped', kind: 'number', label: 'Units shipped', desc: 'Units in each shipment: catalog products and custom items.', unit: 'units', of: 'shipments', what: 'units shipped', thr: ['of more than {t} units', 'of fewer than {t} units'], dir: 'up', stat: 'sum', target: '', threshold: '' }
    ],
    order: [
      { id: 'booked', kind: 'number', label: 'Order value received', desc: 'Each order’s value, counted in the quarter its PO arrived.', unit: '$', of: 'orders', what: 'order value', thr: ['worth more than {t}', 'worth less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'agreedIn', kind: 'state', label: 'Orders agreed within N working days', desc: 'Technical agreement done, its approval included, within the working days set below of the PO. The first agreement counts. One not agreed yet is late once past them, and waits before.', base: ['order', 'orders'], states: [['within', 'agreed in time'], ['late', 'agreed late or not yet']], pick: ['within'], dir: 'up', stat: 'share', target: '' },
      { id: 'invoiced', kind: 'number', lead: 'Invoices', label: 'Value invoiced', desc: 'Each invoice’s amount, in the quarter it was sent.', unit: '$', of: 'invoices', what: 'value invoiced', thr: ['worth more than {t}', 'worth less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'backlog', kind: 'number', label: 'Backlog', desc: 'Each open order’s value not shipped yet, once agreed (or needing no agreement). Read as of today.', unit: '$', of: 'open orders', what: 'backlog', thr: ['with more than {t} to ship', 'with less than {t} to ship'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'owed', kind: 'number', lead: 'Invoices', label: 'Amount owed', desc: 'What is still owed on each invoice not paid in full. Read as of today.', unit: '$', of: 'unpaid invoices', what: 'amount owed', thr: ['owing more than {t}', 'owing less than {t}'], dir: 'down', stat: 'sum', target: '', threshold: '' },
      { id: 'overdue', kind: 'number', lead: 'Invoices', label: 'Amount overdue', desc: 'What is still owed on each invoice past its due date. Read as of today.', unit: '$', of: 'overdue invoices', what: 'amount overdue', thr: ['owing more than {t}', 'owing less than {t}'], dir: 'down', stat: 'sum', target: '', threshold: '' },
      { id: 'paidInTerms', kind: 'state', lead: 'Invoices', label: 'Invoices paid within terms', desc: 'Each invoice paid in full by its due date. One unpaid is late once due, and waits before.', base: ['invoice', 'invoices'], states: [['interms', 'paid within terms'], ['late', 'paid late or overdue']], pick: ['interms'], dir: 'up', stat: 'share', target: '' },
      { id: 'daysToPaid', kind: 'number', lead: 'Invoices', label: 'Days to get paid', desc: 'Calendar days from each invoice to the payment that covers it, in the quarter it was paid.', unit: 'days', of: 'invoices paid', what: 'days to get paid', thr: ['paid after more than {t} days', 'paid within {t} days'], dir: 'down', stat: 'average', target: '', threshold: '30' },
      { id: 'completeOnTime', kind: 'state', label: 'Orders complete and on time', desc: 'Each order with every unit shipped by the date it is held to, in the quarter of that date. One still open is late once past it, and waits before.', base: ['order', 'orders'], states: [['ontime', 'complete and on time'], ['late', 'late']], pick: ['ontime'], dir: 'up', stat: 'share', target: '' },
      { id: 'wdLate', kind: 'number', label: 'Working days late', desc: 'Each order due so far: working days from the date it is held to until it shipped complete, 0 when on time; one still open counts the days so far.', unit: 'working days', of: 'orders due', what: 'working days late', thr: ['more than {t} working days late', 'less than {t} working days late'], dir: 'down', stat: 'max', target: '', threshold: '2' },
      { id: 'forecastSlip', kind: 'number', label: 'Forecast slip', desc: 'Each open order: working days its expected ship date, from its steps and gates, runs past the date it is held to; 0 when on time. Read as of today.', unit: 'working days', of: 'open orders', what: 'forecast slip', thr: ['expected more than {t} working days late', 'expected less than {t} working days late'], dir: 'down', stat: 'max', target: '', threshold: '2' },
      { id: 'leadTime', kind: 'number', label: 'Lead time', desc: 'Working days from each PO to shipping complete, in the quarter it shipped complete.', unit: 'working days', of: 'orders shipped complete', what: 'lead time', thr: ['taking more than {t} working days', 'taking less than {t} working days'], dir: 'down', stat: 'median', target: '', threshold: '20' },
      { id: 'daysToAgree', kind: 'number', label: 'Days to agree', desc: 'Working days from each PO to technical agreement, its approval included, in the quarter the PO arrived.', unit: 'working days', of: 'orders agreed', what: 'days to agree', thr: ['taking more than {t} working days', 'taking less than {t} working days'], dir: 'down', stat: 'average', target: '', threshold: '2' },
      { id: 'reqReading', kind: 'number', of1: 'order tested', label: 'Requirement reading', desc: 'Each order’s reading for the requirement picked, on the gate that carries its targets, in the quarter that gate passed (or is planned). A partly read order counts its readings so far.', unit: '', of: 'orders tested', what: 'reading', thr: ['reading above {t}', 'reading below {t}'], dir: 'up', stat: 'min', target: '', threshold: '' },
      { id: 'reqMet', kind: 'state', label: 'Requirement met', desc: 'Each order meets the requirement picked, or every one of its requirements, against its own target; a partly read one, on its readings so far.', base: ['order', 'orders'], states: [['met', 'met'], ['missed', 'missed']], pick: ['met'], dir: 'up', stat: 'share', target: '' },
      { id: 'spec', kind: 'number', lead: 'Order lines', of1: 'order line', label: 'Spec value', desc: 'Each order line of the types picked: a value its spec asks for, such as a thickness or a rated power, or one the order sheet works out from it, such as the membrane for the order or the hydrogen made, in the quarter its PO arrived.', unit: '', of: 'order lines', what: 'spec value', thr: ['above {t}', 'below {t}'], dir: 'up', stat: 'average', target: '', threshold: '' },
      { id: 'specCalc', kind: 'number', lead: 'Order lines', of1: 'order line', label: 'Worked out from the spec', desc: 'Each order line of the type picked: a value the order sheet works out from its spec, such as the membrane for the order, the catalyst metal or the hydrogen made, in the quarter its PO arrived.', unit: '', of: 'order lines', what: 'value worked out', thr: ['above {t}', 'below {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'received', kind: 'event', lead: 'Orders', label: 'Orders received', desc: 'Each order once, in the quarter its PO arrived. Per week runs over the period so far.', verb: 'received', dir: 'up', stat: 'count', target: '' },
      /* the two kinds (November 14, row 7) */
      { id: 'unitsOrdered', kind: 'number', lead: 'Orders', label: 'Units ordered', desc: 'Each order’s units, catalog products and custom items, in the quarter its PO arrived. With a type picked, its lines only.', unit: 'units', of: 'orders', what: 'units ordered', thr: ['of more than {t} units', 'of fewer than {t} units'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'valueMade', kind: 'number', lead: 'Orders', label: 'Value made', desc: 'What each order’s units made in the period are worth at its prices: technical’s count in each update, kept with its date, up to what each line ordered (never less than what shipped). An order is listed when its PO arrived in the period or it made something in it.', unit: '$', of: 'orders', what: 'value made', thr: ['worth more than {t}', 'worth less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'valueDelivered', kind: 'number', lead: 'Orders', label: 'Value delivered', desc: 'What each order’s units delivered in the period are worth at its prices: what had shipped when its delivery was received and accepted. An order is listed when its PO arrived in the period or it delivered something in it.', unit: '$', of: 'orders', what: 'value delivered', thr: ['worth more than {t}', 'worth less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'unitsMade', kind: 'number', lead: 'Orders', label: 'Units made', desc: 'Each order’s units made in the period, catalog products and custom items: technical’s count in each update, kept with its date, up to what each line ordered. With a type picked, its lines only.', unit: 'units', of: 'orders', what: 'units made', thr: ['of more than {t} units', 'of fewer than {t} units'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'unitsDelivered', kind: 'number', lead: 'Orders', label: 'Units delivered', desc: 'Each order’s units delivered in the period: what had shipped when its delivery was received and accepted. With a type picked, its lines only.', unit: 'units', of: 'orders', what: 'units delivered', thr: ['of more than {t} units', 'of fewer than {t} units'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'specMade', kind: 'number', lead: 'Order lines', of1: 'order line', label: 'Made, from the spec', desc: 'Each order line of the types picked: its share of the amount its spec gives (one unit’s × its units, or the line’s), for the units made in the period: technical’s count in each update, kept with its date, up to what it ordered.', unit: '', of: 'order lines', what: 'amount made', thr: ['above {t}', 'below {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'specShipped', kind: 'number', lead: 'Order lines', of1: 'order line', label: 'Shipped, from the spec', desc: 'Each order line of the types picked: its share of the amount its spec gives, for the units shipped in the period.', unit: '', of: 'order lines', what: 'amount shipped', thr: ['above {t}', 'below {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' },
      { id: 'specDelivered', kind: 'number', lead: 'Order lines', of1: 'order line', label: 'Delivered, from the spec', desc: 'Each order line of the types picked: its share of the amount its spec gives, for the units delivered in the period: what had shipped when its delivery was received and accepted.', unit: '', of: 'order lines', what: 'amount delivered', thr: ['above {t}', 'below {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' }
    ],
    payment: [
      { id: 'cash', kind: 'number', label: 'Cash collected', desc: 'Each payment received, in the quarter it arrived.', unit: '$', of: 'payments', what: 'cash collected', thr: ['of more than {t}', 'of less than {t}'], dir: 'up', stat: 'sum', target: '', threshold: '' }
    ]
  };
  /* the statistics: today's statistical KPI list, plus total and the threshold counts */
  const STATS = {
    number: [['average', 'Average'], ['median', 'Median'], ['min', 'Min'], ['max', 'Max'], ['sum', 'Total'], ['count', 'Count: how many are counted'], ['stddev', 'Standard deviation'], ['cv', 'Coefficient of variation (CV)'], ['range', 'Range'],
      ['countAbove', 'Count above a threshold'], ['countBelow', 'Count below a threshold'], ['shareAbove', 'Share above a threshold'], ['shareBelow', 'Share below a threshold']],
    state: [['share', 'Share in the picked states'], ['count', 'Count in the picked states'], ['shareByValue', 'Share by value: the order value in the picked states, of the value counted']],
    event: [['count', 'Count in the window'], ['perWeek', 'Per week in the window']]
  };
  const STAT_WORD = { average: 'Average', median: 'Median', min: 'Min', max: 'Max', sum: 'Total', stddev: 'Standard deviation', cv: 'CV', range: 'Range', share: 'Share', count: 'Count', perWeek: 'Per week', shareByValue: 'Share by value' };
  const CHIP = { stddev: 'Std deviation', cv: 'CV', countAbove: 'Count above', countBelow: 'Count below', shareAbove: 'Share above', shareBelow: 'Share below', share: 'Share', count: 'Count', perWeek: 'Per week', shareByValue: 'Share by value' };
  const CHIP_GAP = ['stddev', 'countAbove'];
  const WINDOWS = [['d7', 'Last 7 days'], ['d30', 'Last 30 days'], ['d90', 'Last 90 days'], ['quarter', 'This quarter so far']];
  const NARROW = { gate: ['Workstream', 'Every workstream'], workstream: ['Workstream', 'Every workstream'], tile: ['Board', 'Every board'], experiment: ['Logic tree', 'Every logic tree'], tree: ['Logic tree', 'Every logic tree'] };
  const LEAD_W = { objective: 'Objectives', keyResult: 'Key results', gate: 'Stage-gates', workstream: 'Workstreams', tile: 'Tiles', experiment: 'Experiments', tree: 'Logic trees', order: 'Orders', shipment: 'Shipments', payment: 'Payments' };
  const STAT_PRE = { average: 'Average', median: 'Median', min: 'Lowest', max: 'Highest', sum: 'Total' };
  const STAT_POST = { stddev: 'standard deviation', cv: 'coefficient of variation', range: 'range' };
  const SPREAD = ['stddev', 'cv', 'range'];
  /* what each item gives, in words ("Pulls each objective’s days behind schedule: …") */
  const READS = {
    score: 'each objective’s score', slip: 'each objective’s days behind schedule', health: 'each objective’s gate health', status: 'each objective’s status',
    krScore: 'each key result’s score', krPace: 'each key result’s pace', daysLate: 'how late each stage-gate is', onTime: 'whether each stage-gate passed on time',
    gateScore: 'each stage-gate’s readiness', wsShare: 'each workstream’s share of gates passed', finished: 'whether each tile is finished', stageHealth: 'each tile’s stage health',
    daysInStage: 'each tile’s days in its stage', finishedIn: 'when each tile finished', daysToFinish: 'each finished tile’s days to finish', concluded: 'when each experiment concluded',
    hypothesis: 'each concluded experiment’s hypothesis', expStatus: 'each experiment’s status', daysRunning: 'how long each experiment has run', treeOutcome: 'where each logic tree ended',
    booked: 'each order’s value', agreedIn: 'how soon each order was agreed', paidInTerms: 'whether each invoice was paid within terms',
    shipOnTime: 'whether each shipment went by its date', unitsShipped: 'the units in each shipment', cash: 'each payment received',
    valueShipped: 'the value of each shipment', invoiced: 'each invoice’s amount', backlog: 'each open order’s value still to ship', owed: 'what is owed on each invoice',
    overdue: 'what is overdue on each invoice', daysToPaid: 'how soon each invoice was paid', completeOnTime: 'whether each order shipped complete by its date',
    wdLate: 'how late each order shipped', forecastSlip: 'how late each open order is expected to ship', leadTime: 'each order’s lead time', daysToAgree: 'how soon each order was agreed',
    reqReading: 'each order’s reading for a requirement', reqMet: 'whether each order met its requirements', received: 'each order received',
    unitsOrdered: 'the units on each order', valueMade: 'what each order made is worth', unitsMade: 'the units each order made', valueDelivered: 'what each order delivered is worth',
    unitsDelivered: 'the units each order delivered'
  };
  const STAGE_VERB = { made: 'made', shipped: 'shipped', delivered: 'delivered' };
  const isThr = (s) => /^(count|share)(Above|Below)$/.test(s || '');
  const isAbove = (s) => /Above$/.test(s || '');
  const measureOf = (each, id) => (MEASURES[each] || []).find((m) => m.id === id) || null;
  const noop = () => {};
  /* a list field that older records may hold as one value (an owner as a string, a lead's leadOf as a name) */
  const arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);

  /* the product-type spec (November 14): what a spec measure reads, a value per type (several read as one, as membrane
     m² on membrane and CCM orders), from the kit's catalog (ORD.specNumFields for a spec value, ORD.calcFields for one
     worked out): [{ kind, label, unit, per, like, f }] in the types' order; per 'unit' (each sample, piece, stack or
     system: a Total counts every unit) or 'line' (the line in all) */
  function specInfo(f) {
    if (!f || typeof f !== 'object' || typeof ORD === 'undefined' || !ORD.specNumFields) return null;
    if (f.calc) { const x = ORD.calcFields(f.kind).find((y) => y.calc === f.calc); return x ? { kind: f.kind, label: x.label, unit: x.unit, per: x.per, like: x.like, f: { kind: f.kind, calc: f.calc } } : null; }
    const x = ORD.specNumFields(f.kind).find((y) => y.key === f.key && y.axis === (f.axis || 'V'));
    return x ? { kind: f.kind, label: x.label, unit: x.unit, per: x.per, like: x.key + '.' + x.axis, f: { kind: f.kind, key: f.key, axis: x.axis } } : null;
  }
  function specFieldsOf(p) {
    const by = p && typeof RD.ordSpecFields === 'function' ? RD.ordSpecFields(p) : null;
    if (!by || typeof ORD === 'undefined' || !ORD.KINDS) return [];
    return ORD.KINDS.map((x) => x[0]).filter((k) => by[k]).map((k) => specInfo(by[k])).filter(Boolean);
  }
  /* the units a Total counted on a line: as the line names them, roll goods' rolls, else its type's (stacks, pieces) */
  function specUw(dd) { return (dd && dd.uw) || (typeof ORD !== 'undefined' && ORD.KINDS && dd ? (ORD.KINDS.find((x) => x[0] === dd.kind) || [])[3] : '') || 'units'; }
  /* "membrane and CCM", "membrane, CCM and MEA" */
  function andList(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  function lc1(s) { s = String(s || ''); return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }
  /* "membrane", "CCM", "unitized CCM"; "a stack line", "an MEA line" */
  function kindW(k) { return lc1(typeof ORD !== 'undefined' && ORD.KIND_WORD && ORD.KIND_WORD[k] ? ORD.KIND_WORD[k] : k); }
  function kindA(k) { return (k === 'mea' ? 'an ' : 'a ') + kindW(k); }
  /* "membrane thickness", "CCM anode metal for the order"; several types, "area for the order (membrane and CCM)" */
  function specWhat(p) {
    const fs = specFieldsOf(p), st = p && PROG_MS[p.measure] ? ', ' + STAGE_VERB[PROG_MS[p.measure]] : '';   // delivering them: "…, made"
    if (!fs.length) return (p && p.measure === 'specCalc' ? 'value worked out' : p && PROG_MS[p.measure] ? 'amount from the spec' : 'spec value') + st;
    return (fs.length === 1 ? kindW(fs[0].kind) + ' ' + lc1(fs[0].label) : lc1(fs[0].label) + ' (' + andList(fs.map((x) => kindW(x.kind))) + ')') + st;
  }
  function specReads(p) {
    const fs = specFieldsOf(p), st = p && PROG_MS[p.measure] ? ', as ' + STAGE_VERB[PROG_MS[p.measure]] : '';
    return (fs.length ? andList(fs.map((x) => 'each ' + kindW(x.kind) + ' line’s ' + lc1(x.label))) : 'each order line’s spec') + st;
  }
  /* a spec value or one worked out keeps its digits, as a requirement's reading does (0.35 mg/cm², 0.225 m²) */
  const fineM = (measure) => measure === 'reqReading' || !!SPEC_MS[measure];

  /* -------------------------------------------------------------- formatting */
  function fmt1(x) { const r = Math.round(Number(x) * 10) / 10; return String(r).replace(/\.0$/, ''); }
  /* a requirement's reading keeps its digits: 1.86 V against 1.9 is the difference between met and missed */
  function fmt3(x) { return (Math.round(Number(x) * 1000) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function orList(a) { if (a.length < 2) return a.join(''); return a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1]; }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function cap(s) { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; }
  function stateWords(m, picks) { return orList((m.states || []).filter((s) => picks.indexOf(s[0]) >= 0).map((s) => s[1])); }
  function stateWord(m, st) { const x = (m.states || []).find((s) => s[0] === st); return cap(x ? x[1] : st); }
  function baseWord(m, n) { return n === 1 ? m.base[0] : m.base[1]; }
  function withU(v, unit) {
    if (unit === '%') return v + '%';
    if (unit === '$') return '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (!unit) return String(v);
    const u = (v === '1' && /s$/.test(unit) && unit !== 'a week') ? unit.slice(0, -1) : unit;
    return v + ' ' + u;
  }
  /* the unit a statistic's value is in */
  function unitFor(m, stat, each, d) {
    if (m.kind === 'state') return stat === 'count' ? nounFor(m.id, each, 2) : '%';
    if (m.id === 'reqReading' && !/^(count|share)/.test(stat) && stat !== 'cv') return (d && d.reqUnit) || '';
    if (m.kind === 'event') return stat === 'perWeek' ? 'a week' : noun(each, 2);
    if (/^count/.test(stat)) return nounFor(m.id, each, 2);
    if (/^share/.test(stat) || stat === 'cv') return '%';
    return m.unit;
  }
  function valText(kpi, v) {
    if (v == null) return '—';
    const unit = kpi.unit != null && kpi.unit !== '' ? kpi.unit : '';
    if (kpi.pull && fineM(kpi.pull.measure) && unit !== '%' && !/^(count|share)/.test(kpi.statistic || '')) return withU(fmt3(v), unit);
    return unit === '%' ? fmt1(v) + '%' : withU(fmt1(v), unit);
  }
  function itemVal(m, x) { return x == null ? '—' : m.unit === 'days' ? F.plural(Math.round(x * 10) / 10, 'day') : withU(fmt1(x), m.unit); }
  /* a KPI's target as it scores: the one typed, else, over the orders, the one they give it (November 13): the
     KPI's statistic over each order's own target, or what the POs received in its period ask for (RD.pulledTarget) */
  const ORD_TGT_MS = { reqReading: 1, reqMet: 1, wdLate: 1, forecastSlip: 1, overdue: 1, leadTime: 1, daysToAgree: 1, daysToPaid: 1, owed: 1, valueShipped: 1, unitsShipped: 1, invoiced: 1, cash: 1, agreedIn: 1, paidInTerms: 1, shipOnTime: 1, completeOnTime: 1,
    valueMade: 1, unitsMade: 1, valueDelivered: 1, unitsDelivered: 1, specMade: 1, specShipped: 1, specDelivered: 1 };
  function ordTarget(kpi, fresh) {
    if (!kpi || !kpi.pull || !isOrderEach(kpi.pull.each) || typeof RD.pulledTarget !== 'function') return null;
    try { return RD.pulledTarget(Object.assign({}, kpi, { target: null }), null, fresh ? { fresh: true } : null); } catch (e) { return null; }
  }
  function tgtOf(kpi, fresh) {
    if (kpi.target != null && kpi.target !== '') return { target: kpi.target, direction: kpi.direction, from: null };
    const at = ordTarget(kpi, fresh);
    return at ? { target: at.target, direction: at.direction, from: at } : null;
  }
  function tgtWords(kpi, t) {
    const unit = kpi.unit || '';
    const num = (x) => (kpi.pull && fineM(kpi.pull.measure) && unit !== '%' && !/^(count|share)/.test(kpi.statistic || '') ? fmt3(x) : fmt1(x));
    if (t.target != null && typeof t.target === 'object') return num(t.target.lo) + ' to ' + withU(num(t.target.hi), unit);
    return (t.direction === 'down' ? '≤ ' : '≥ ') + withU(num(Number(t.target)), unit);
  }
  /* left blank, will the orders give it a target once something they read has one? (none yet: nothing shipped complete, no PO in the period) */
  function ordWaits(kpi, fresh) {
    if (!kpi || !kpi.pull || !isOrderEach(kpi.pull.each) || typeof RD.pulledTargetRule !== 'function') return false;
    try { return RD.pulledTargetRule(kpi, null, fresh ? { fresh: true } : null); } catch (e) { return false; }
  }
  function targetText(kpi, fresh) {
    const t = tgtOf(kpi, fresh);
    return !t ? 'No target yet' : tgtWords(kpi, t) + (t.from ? ', from the orders' : '');
  }
  /* where a target from the orders comes from: "what 6 POs received this quarter ask for" */
  const STAT_OF = { average: 'the average', median: 'the median', min: 'the lowest', max: 'the highest', sum: 'the total' };
  function tgtHow(D, kpi, m, at) {
    const p = kpi.pull || {}, sc = p.scope || {}, n = at.n || 0, st = STAT_OF[kpi.statistic] || 'the average', stat = kpi.statistic;
    const sp = periodOf(D, sc, kpi.objectiveId), when = sc.quarter === 'current' ? (sp.since ? ' since ' + F.q(sp.since) : sp.over ? ' in ' + F.q(sp.now) : ' this quarter') : sc.quarter === 'next' ? (sp.over ? ' in ' + F.q(qNext(sp.now)) : ' next quarter') : sc.quarter ? ' in ' + F.q(sc.quarter) : '';
    const asks = n === 1 ? 'asks' : 'ask';
    switch (at.how) {
      case 'req': if (typeof RD.ordAreaTotal === 'function' && RD.ordAreaTotal(kpi)) return 'each order’s own target for one unit, times the units shipped, over ' + F.plural(n, 'shipment');
        return n === 1 ? 'the order’s own target' : st + ' of ' + n + ' orders’ own targets';
      case 'lead': return n === 1 ? 'the order’s promised lead time' : st + ' of ' + n + ' orders’ promised lead times';
      case 'agree': return n === 1 ? 'the time the order allows to agree' : st + ' of the time ' + n + ' orders allow to agree';
      case 'terms': return n === 1 ? 'the invoice’s terms' : st + ' of ' + n + ' invoices’ terms';
      case 'owedOk': return 'what ' + F.plural(n, 'invoice') + ' ' + (n === 1 ? 'owes' : 'owe') + ' that isn’t due yet';
      case 'zero': return p.measure === 'overdue' ? 'nothing overdue' : p.measure === 'forecastSlip' ? 'no order expected late' : 'every order on time';
      case 'po': {                                                // delivering them: the figure On the POs gives (November 18)
        const rec = sc.quarter ? ' received' + when : '';
        return SPEC_MS[p.measure] ? 'what ' + F.plural(n, 'order line') + ' on the POs' + rec + ' ' + asks + ' for' : 'what ' + F.plural(n, 'PO') + rec + ' ' + asks + ' for';
      }
    }
    const thr = m.kind === 'number' && isThr(stat);
    if (at.how === 'all') {
      const what = thr ? thrWords(m, stat, thrOf(kpi)) : stateWord(m, (m.pick || [])[0]).toLowerCase();
      if (stat === 'count' || /^count/.test(stat)) return 'all ' + (thr ? F.plural(n, noun(p.each, 1), noun(p.each, 2)) : F.plural(n, m.base[0], m.base[1])) + ' ' + what;
      return 'every ' + (thr ? noun(p.each, 1) : m.base[0]) + ' ' + what;
    }
    return 'none ' + (thr ? thrWords(m, stat, thrOf(kpi)) : stateWords(m, (p.states && p.states.length) ? p.states : m.pick || []));
  }
  function thrOf(kpi) { const n = Number(kpi.threshold); return kpi.threshold != null && kpi.threshold !== '' && isFinite(n) ? n : 0; }
  function thrWords(m, stat, t) { return (m.thr ? m.thr[isAbove(stat) ? 0 : 1] : (isAbove(stat) ? 'above {t}' : 'below {t}')).replace('{t}', m.unit === '$' ? withU(fmt1(Number(t)), '$') : SPEC_MS[m.id] ? withU(fmt3(Number(t)), m.unit || '') : fmt1(Number(t))); }
  function statLabel(kpi, m) {
    const s = kpi.statistic;
    if (m.kind === 'number' && isThr(s)) return (/^count/.test(s) ? 'Count' : 'Share') + ' ' + (isAbove(s) ? 'above ' : 'below ') + withU(fmt1(thrOf(kpi)), m.unit === '%' ? '%' : m.unit);
    if (m.kind === 'state') return (s === 'count' ? 'Count ' : s === 'shareByValue' ? 'Share by value, ' : 'Share ') + stateWords(m, (kpi.pull && kpi.pull.states && kpi.pull.states.length) ? kpi.pull.states : m.pick);
    return STAT_WORD[s] || s || 'Average';
  }
  function winWords(win) { return win && win.key === 'quarter' ? (win.since ? 'since ' + F.q(win.since) + ' began' : win.over ? 'in ' + F.q(win.quarter) : 'this quarter so far') : 'in the last ' + (win ? win.days : 30) + ' days'; }

  /* ------------------------------------------------------------ the engine */
  function src(C) { return typeof C.pullSource === 'function' ? C.pullSource() : null; }
  function result(C, k, fresh) {
    try { return RD.pulledResult(k, src(C), fresh ? { fresh: true } : null); } catch (e) { return null; }
  }
  function measureFor(k) {
    const p = (k && k.pull) || {}, m = measureOf(p.each, p.measure);
    if (!m || !SPEC_MS[m.id]) return m;
    const s = specFieldsOf(p)[0];
    return Object.assign({}, m, { unit: typeof p.unit === 'string' && p.unit ? p.unit : s ? s.unit : '' });   // in its values' unit (November 14), or the one picked (November 15)
  }
  /* what a target row's unit says (November 15): "Total: in m²; the CCM’s cm² converted"; a requirement's reading,
     "Total: in m², converted from the requirement’s cm²" */
  function unitWords(lab, U, natU, sfs) {
    if (!U) return '';
    if (sfs && sfs.length) {
      const off = sfs.filter((s) => s.unit && s.unit !== U);
      if (!off.length) return '';
      if (off.length === sfs.length && off.every((s) => s.unit === off[0].unit)) return lab + ': in ' + U + ', converted from ' + off[0].unit + '.';
      return lab + ': in ' + U + '; ' + andList(off.map((s) => 'the ' + kindW(s.kind) + ' lines’ ' + s.unit)) + ' converted.';
    }
    return natU && natU !== U ? lab + ': in ' + U + ', converted from the requirement’s ' + natU + '.' : '';
  }
  /* the unit and factors a KPI saved with the statistic's draft (November 15) */
  function unitPart(p, kp) {
    const out = Object.assign({}, p);
    delete out.k; delete out.unit;
    if (kp && Array.isArray(kp.fields)) out.fields = kp.fields.map((f) => Object.assign({}, f));
    if (kp && typeof kp.k === 'number') out.k = kp.k;
    if (kp && typeof kp.unit === 'string' && kp.unit) out.unit = kp.unit;
    return out;
  }
  /* a KPI's pull in the unit its values show in (November 15): each type's value times its factor to that unit (a type
     read in another unit of the same kind too), or a requirement's reading times the KPI's; pull.unit names it once
     anything converts. RD multiplies (rdcore.js ordUnitK); kit/orders.js gives the factors */
  function withUnit(p, sfs, U, natU, measure) {
    const out = Object.assign({}, p);
    delete out.k; delete out.unit;
    if (!U || typeof ORD === 'undefined' || !ORD.unitFactor) return out;
    if (SPEC_MS[measure] && Array.isArray(p.fields)) {
      let conv = false;
      out.fields = p.fields.map((f) => {
        const s = (sfs || []).find((x) => x.kind === f.kind), k = s ? ORD.unitFactor(s.unit, U) : null, g = Object.assign({}, f);
        delete g.k;
        if (k != null && k !== 1) { g.k = k; conv = true; }
        return g;
      });
      if (conv) out.unit = U;
    } else if (measure === 'reqReading') {
      const k = ORD.unitFactor(natU, U);
      if (k != null && k !== 1) { out.k = k; out.unit = U; }
    }
    return out;
  }

  /* --------------------------------------------------------- divisions and people */
  function divRec(D, id) { return ((D.portfolio && D.portfolio.divisions) || []).find((d) => d.id === id) || null; }
  function divName(D, id) { const d = divRec(D, id); return d ? d.name : id; }
  function unitName(D, id) { const u = ((D.portfolio && D.portfolio.units) || []).find((x) => x.id === id); return u ? u.name || id : id; }
  function docKeyOf(D, divId) { if ((D.docs || {})['EXEC-' + divId]) return 'EXEC-' + divId; if ((D.docs || {})['BIZ-' + divId]) return 'BIZ-' + divId; return ''; }
  /* every division whose document the page has (Execution and Sales load every division's, R&D and business,
     and edit only their own kind), in unit order, then division order, as the apps list them */
  function loadedDivs(D) {
    const uo = {};
    ((D.portfolio && D.portfolio.units) || []).forEach((u, i) => { uo[u.id] = u.order == null ? i : u.order; });
    const ur = (d) => (d.unitId && uo[d.unitId] != null ? uo[d.unitId] : 1e6);
    return ((D.portfolio && D.portfolio.divisions) || []).filter((d) => docKeyOf(D, d.id)).slice().sort((a, b) => (ur(a) - ur(b)) || K.byOrder(a, b));
  }
  /* "Division": every division, every R&D or business division; then Units (every division in one) and Divisions
     (one by one, in unit order). Short labels: the closed select shows only the choice, beside Quarter. */
  function divChoice(D, cur) {
    const divs = loadedDivs(D);
    const top = [{ v: 'all', label: 'Every division' }];
    if (divs.some((x) => RD.divisionKind(x) === 'rd')) top.push({ v: 'rd', label: 'Every R&D division' });
    if (divs.some((x) => RD.divisionKind(x) === 'biz')) top.push({ v: 'biz', label: 'Every business division' });
    const units = (D.portfolio && D.portfolio.units) || [], uids = [];
    divs.forEach((x) => { if (x.unitId && uids.indexOf(x.unitId) < 0 && units.some((u) => u.id === x.unitId)) uids.push(x.unitId); });   // unit order (a unit that's gone: none)
    const groups = [];
    if (uids.length) groups.push({ k: 'units', label: 'Units', opts: uids.map((id) => ({ v: 'unit:' + id, label: unitName(D, id) + ' unit' })) });
    if (divs.length) groups.push({ k: 'divs', label: 'Divisions', opts: divs.map((x) => ({ v: x.id, label: x.name || x.id })) });
    if (cur && !top.concat(...groups.map((g) => g.opts)).some((o) => o.v === cur)) top.push({ v: cur, label: scopeWords(D, cur) });   // a scope no longer listed (a division without a document here)
    return { top: top, groups: groups };
  }
  /* a project and every project under it, as the engine reads them for a pulled KPI and the project's objective score:
     one tentative or dropped by a record of its own stays out, with all under it (December 17, E-2 A) */
  function projBranch(PP, id) {
    return RD.initBranch(PP, id, (x) => { const t = TENT.of(PP, 'initiative', x.id); return !(!t.inherited && (t.status === 'tentative' || t.status === 'dropped')); });
  }
  function scopeWords(D, dv) {
    dv = String(dv || 'all');
    if (dv === 'all') return 'every division';
    if (dv === 'rd') return 'every R&D division';
    if (dv === 'biz') return 'every business division';
    if (dv.indexOf('unit:') === 0) return 'every division in the ' + unitName(D, dv.slice(5)) + ' unit';
    return divName(D, dv);
  }
  function slug(s) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  /* the CTO and the CEO anywhere; a lead in the divisions they lead (by division, by unit, or a legacy leadOf name) */
  function isLeader(C, divId) {
    const v = C.viewer ? C.viewer() : null;
    if (!v) return false;
    if (v.orgRole === 'cto' || v.orgRole === 'ceo') return true;
    if (v.orgRole !== 'lead' || !divId) return false;
    const u = F.person(v.email) || {};
    if (arr(u.leadDivisions).indexOf(divId) >= 0) return true;
    const d = divRec(C.D, divId);
    if (d && d.unitId && arr(u.leadUnits).indexOf(d.unitId) >= 0) return true;
    return !!(d && arr(u.leadOf).some((x) => x === divId || slug(x) === slug(d.name)));
  }
  function keepers(C, divId) {
    const us = ((C.D.roster && C.D.roster.users) || []).filter((u) => !u.disabled);
    const d = divRec(C.D, divId);
    const leads = divId ? us.filter((u) => String(u.orgRole || '').toLowerCase() === 'lead' &&
      (arr(u.leadDivisions).indexOf(divId) >= 0 || (d && d.unitId && arr(u.leadUnits).indexOf(d.unitId) >= 0) || (d && arr(u.leadOf).some((x) => x === divId || slug(x) === slug(d.name)))))
      .map((u) => (u.name || F.name(u.email)) + ' (lead)') : [];
    const top = us.filter((u) => ['cto', 'ceo'].indexOf(String(u.orgRole || '').toLowerCase()) >= 0).map((u) => (u.name || F.name(u.email)) + ' (' + F.roleLabel(u.orgRole) + ')');
    return F.list(leads.concat(top)) || 'Leads, the CTO and the CEO';
  }
  function objRec(D, id) { return ((D.portfolio && D.portfolio.objectives) || []).find((x) => x.id === id) || null; }
  function ordFlags(D, objId) { const o = objRec(D, objId); return o && typeof ORD !== 'undefined' ? ORD.flags(o) : { takes: false, delivers: false }; }
  function ownsObj(C, objId) {
    const v = C.viewer ? C.viewer() : null, o = objRec(C.D, objId);
    return !!(v && o && RD.ownersOf(o).some((e) => String(e).trim().toLowerCase() === String(v.email || '').trim().toLowerCase()));
  }
  function canOrders(C, objId) {
    if (C.isRo() || typeof ORD === 'undefined') return false;
    const f = ordFlags(C.D, objId);
    return isLeader(C, divOfObj(C, objId)) || ((f.takes || f.delivers) && ownsObj(C, objId));
  }
  function hasOrdersDoc(D) { return !!(D.orders && D.orders.orders && typeof D.orders.orders === 'object'); }
  /* the days orders were received, shipped, paid or fall due: the quarters the Period list offers */
  function ordDays(D) {
    const out = [], all = hasOrdersDoc(D) ? D.orders.orders : {};
    Object.keys(all).forEach((key) => {
      const o = all[key];
      if (!o || typeof o !== 'object' || o.cancelled) return;
      [o.receivedOn, o.invoice && o.invoice.dueOn].concat((o.shipments || []).map((x) => x && x.on), (o.payments || []).map((x) => x && x.on))
        .forEach((x) => { if (typeof x === 'number' && isFinite(x)) out.push(x); });
    });
    return out;
  }
  /* who changes a KPI reading the orders, in words: its objective's owners when it takes or delivers orders, and its leaders */
  function ordWho(C, ctx, k, verb) {
    const f = ordFlags(C.D, k.objectiveId), ks = keepers(C, divOfKpi(C, k) || ctx.divId);
    if (f.takes || f.delivers) return 'Its objective’s owners ' + verb + ' what it reads, as do ' + (ks === 'Leads, the CTO and the CEO' ? 'leads, the CTO and the CEO' : ks) + '.';
    return ks + ' ' + verb + ' what it reads.';
  }
  function mayEdit(C, ctx, k) { return k && k.pull && isOrderEach(k.pull.each) ? canOrders(C, k.objectiveId) : isLeader(C, divOfKpi(C, k) || ctx.divId); }
  function divOfKpi(C, k) {
    const o = ((C.D.portfolio && C.D.portfolio.objectives) || []).find((x) => x.id === k.objectiveId);
    return o ? o.divisionId : '';
  }

  /* ------------------------------------------------------------- what it pulled, in words */
  /* the quarters it reads (rdcore.js pullSpan). now: the one “this quarter” means here, which on an objective whose quarter is
     over is that quarter (over: true); since: the one its key result began in, when it went on with a new objective */
  function periodOf(D, sc, objId) {
    const x = RD.pullSpan({ objectiveId: objId || null, pull: { scope: sc || {} } }, { portfolio: D.portfolio || {}, today: D.today, todayIso: F.iso(D.today) });
    return { now: x.now, since: sc && sc.quarter === 'current' && x.from !== x.to ? x.from : '', over: x.now < qOf(D.today) };
  }
  function scopeText(D, p, objId) {
    const sc = p.scope || {}, sp = periodOf(D, sc, objId);
    const parts = [scopeWords(D, sc.div)];
    parts.push(sc.quarter === 'current' ? (sp.since ? 'everything since ' + F.q(sp.since) : sp.over ? F.q(sp.now) : 'the current quarter (' + F.q(sp.now) + ')') : sc.quarter === 'next' ? (sp.over ? F.q(qNext(sp.now)) : 'next quarter (' + F.q(qNext(sp.now)) + ')') : sc.quarter ? F.q(sc.quarter) : 'all quarters');
    if (sc.proj) { const PP = D.portfolio || {}, i = (PP.initiatives || []).find((x) => x.id === sc.proj), nS = Object.keys(projBranch(PP, sc.proj)).length - 1;   // and the projects under it (December 17, E-2 A)
      parts.push((i ? i.name : sc.proj) + (nS > 0 ? ' and the ' + (nS === 1 ? 'project' : nS + ' projects') + ' under it' : '')); }
    if (sc.owner) parts.push(F.name(sc.owner) + '’s objectives');
    if (sc.narrow) parts.push(narrowName(D, p.each, sc.narrow));
    return parts.join(', ');
  }
  function narrowName(D, each, v) {
    for (const key of Object.keys(D.docs || {})) {
      const doc = D.docs[key] || {};
      if (each === 'gate' || each === 'workstream') { const s = (doc.stageGateSets || []).find((x) => x.id === v); if (s) return s.name || v; }
      if (each === 'tile') { const b = (doc.boards || []).find((x) => x.id === v); if (b) return b.name || v; }
      if (each === 'experiment' || each === 'tree') {
        const i = v.indexOf(':'), oid = v.slice(0, i), tid = v.slice(i + 1), bag = (doc.etbTrees || {})[oid];
        if (bag) { const t = RD.etbTreeById(bag, tid); if (t) return t.name || t.title || 'Logic tree'; }
      }
    }
    return v;
  }
  function orderScopeText(D, p, objId) {
    const sc = p.scope || {}, sp = periodOf(D, sc, objId);
    const who = sc.orders === 'taken' ? 'the orders this objective takes' : sc.orders === 'delivered' ? 'the orders this objective delivers' : 'every order';
    const prod = sc.product ? ((D.portfolio && D.portfolio.products) || []).find((x) => x.id === sc.product) : null;
    const when = ORD_SNAP[p.measure] ? 'as of today' : sc.quarter === 'current' ? (sp.since ? 'since ' + F.q(sp.since) : sp.over ? F.q(sp.now) : 'this quarter (' + F.q(sp.now) + ')') : sc.quarter === 'next' ? (sp.over ? F.q(qNext(sp.now)) : 'next quarter (' + F.q(qNext(sp.now)) + ')') : sc.quarter ? F.q(sc.quarter) : 'any time';
    const typeW = !SPEC_MS[p.measure] && sc.type ? ' with ' + kindA(sc.type) + ' line' : '';
    const specW = sc.spec && typeof sc.spec === 'object' && sc.spec.key ? ', ' + (sc.spec.label || sc.spec.key) : '';   // "Thickness: 12 µm"
    return who + typeW + (prod ? ' of ' + (prod.name || prod.id) : '') + (sc.customer ? ' for ' + sc.customer : '') + specW + (sc.process ? ', ' + procName(D, sc.process) : '') + ', ' + when +
      (p.measure === 'agreedIn' ? ', within ' + F.plural(p.n == null ? 2 : p.n, 'working day') : '') + (isReqM(p.measure) ? ', ' + reqWords(p.req) : '');
  }
  function pullText(D, kpi, m) {
    const p = kpi.pull || {};
    const reads = typeof RD.ordAreaTotal === 'function' && RD.ordAreaTotal(kpi) ? 'the ' + (PART_WORD[p.req.part] || 'area') + ' each shipment carries (its units × one unit’s ' + (PART_WORD[p.req.part] || 'area') + ', the average of the order’s readings)'
      : SPEC_MS[p.measure] ? specReads(p) : READS[p.measure];
    if (isOrderEach(p.each)) return 'Reads ' + (reads || 'each order') + ': ' + orderScopeText(D, p, kpi.objectiveId) + '.' + (p.follow === false ? ' Only the orders picked; new ones don’t join.' : '') + ' Cancelled orders don’t count.';
    const head = 'Pulls ' + (READS[p.measure] || 'each ' + noun(p.each, 1)) + ': ' + scopeText(D, p, kpi.objectiveId) + '.';
    if (p.follow === false) return head + ' Only the ' + noun(p.each, 2) + ' picked when it was saved.';
    return head + ' New matches join on their own.';
  }
  function sentence(res, m, each) {
    if (!res || !m) return '';
    const stat = res.stat;
    if (m.kind === 'state') {
      if (!res.n) return 'No ' + m.base[1] + ' yet';
      const words = stateWords(m, res.states);
      if (stat === 'count') return res.k + ' ' + baseWord(m, res.k) + ' ' + words;
      if (stat === 'shareByValue') return withU(fmt1(res.wk || 0), '$') + ' of ' + withU(fmt1(res.wn || 0), '$') + ' in ' + baseWord(m, 2) + ' ' + words;
      return res.k + ' of ' + res.n + ' ' + baseWord(m, res.n) + ' ' + words;
    }
    if (m.kind === 'event') {
      const nn = noun(each, res.k);
      if (stat === 'perWeek') return res.k + ' ' + nn + ' ' + m.verb + ' in ' + fmt1(res.win.weeks) + ' weeks';
      if (isOrderEach(each)) return res.k + ' ' + nn + ' ' + m.verb;
      return res.k + ' ' + nn + ' ' + m.verb + ' ' + winWords(res.win);
    }
    if (!res.n) return 'Nothing to pull yet';
    if (isThr(stat)) return res.k + ' of ' + res.n + ' ' + noun(each, res.n) + ' ' + thrWords(m, stat, res.thr);
    if (PROG_MS[m.id]) return (STAT_WORD[stat] || stat) + ' ' + STAGE_VERB[PROG_MS[m.id]] + ', ' + res.n + ' ' + (res.n === 1 && m.of1 ? m.of1 : res.n === 1 ? 'order' : m.of);   // "Total made, 6 order lines" (row 7)
    const tail = m.windowed ? ', ' + m.verb + ' ' + winWords(res.win) : '';
    const part = m.id === 'reqReading' ? (res.items || []).filter((x) => x.counts && x.det && x.det.part).length : 0;   // partly read, counted so far (November 14)
    const partTail = part ? ', ' + part + ' partly read' : '';
    /* a Total of one unit's value counts every unit: "Total of 2 order lines, 3 stacks" */
    const su = SPEC_MS[m.id] && !PROG_MS[m.id] ? (res.items || []).filter((x) => x.counts && x.det && x.det.units != null) : [];
    if (su.length) {
      const ws = su.map((x) => specUw(x.det).toLowerCase().replace(/s$/, '')), one = ws.every((w) => w === ws[0]);
      return (STAT_WORD[stat] || stat) + ' of ' + res.n + ' ' + (res.n === 1 && m.of1 ? m.of1 : m.of) + tail + ', ' + unitsText(su.reduce((a, x) => a + x.det.units, 0), one ? specUw(su[0].det) : 'units');
    }
    if (m.id === 'reqReading' && shipRes(res)) return (STAT_WORD[stat] || stat) + ' of ' + F.plural(res.n, 'shipment') + tail + partTail;   // a total of an area: each shipment
    return (STAT_WORD[stat] || stat) + ' of ' + res.n + ' ' + (res.n === 1 && m.of1 ? m.of1 : m.of) + tail + partTail;
  }
  /* one item's reading, and what it means */
  function readingText(m, it) {
    const d = it.det || {};
    if (!it.counts) return '—';
    if (m.id === 'reqReading') return withU(fmt3(it.num), d.unit || '');
    if (PROG_MS[m.id]) {                                          // delivering them: done of what its PO asks for (row 7)
      const one = (x) => (SPEC_MS[m.id] ? fmt3(x) : m.unit === '$' ? withU(fmt1(x), '$') : fmt1(x));
      return d.due > 0 ? one(it.num) + ' of ' + (SPEC_MS[m.id] ? withU(fmt3(d.due), m.unit || '') : itemVal(m, d.due)) : SPEC_MS[m.id] ? withU(fmt3(it.num), m.unit || '') : itemVal(m, it.num);
    }
    if (SPEC_MS[m.id]) return withU(fmt3(it.num), m.unit || '');
    if (m.kind === 'number') return itemVal(m, it.num);
    if (m.kind === 'event') return m.id === 'finishedIn' ? F.day(d.finDay) : m.id === 'received' ? F.day(d.on) : F.day(d.completedDay);
    switch (m.id) {
      case 'completeOnTime': return d.late > 0 ? F.plural(d.late, 'working day') + ' late' + (d.open ? ' so far' : '') : 'On time';
      case 'reqMet': return (it.state === 'met' ? 'Met' : 'Missed') + (d.part ? ' so far' : '') + (d.n > 1 ? ', ' + d.met + ' of ' + d.n : '');
      case 'shipOnTime': return d.late > 0 ? F.plural(d.late, 'day') + ' late' : 'On time';
      case 'agreedIn': return F.plural(d.wd || 0, 'working day') + (d.open ? ' so far' : '');
      case 'paidInTerms': return d.open ? 'Overdue' : d.paid <= d.due ? 'In terms' : F.plural(d.paid - d.due, 'day') + ' late';
      case 'onTime': return d.cls === 'passed' ? 'On time' : d.cls === 'passed-late' ? F.plural(d.late, 'day') + ' late' : 'Overdue ' + F.plural(d.late, 'day');
      case 'finished': return d.fin ? 'Finished' : 'Not finished';
      case 'treeOutcome': return d.end ? d.end.label : 'Still open';
      default: return stateWord(m, it.state);
    }
  }
  function meaningText(m, it) {
    const d = it.det || {};
    switch (m.id) {
      case 'booked': return 'PO received ' + F.day(d.on);
      case 'unitsShipped': return 'Shipped ' + F.day(d.on);
      case 'cash': return 'Received ' + F.day(d.on);
      case 'shipOnTime': return 'Shipped ' + F.day(d.on) + ', held to ' + F.day(d.ref);
      case 'agreedIn': return d.open ? (d.pend === 'approval' ? 'Answered, the approval waits' : 'Not answered yet') : 'Agreed ' + F.day(d.on);
      case 'paidInTerms': return d.open ? 'Due ' + F.day(d.due) : 'Paid ' + F.day(d.paid) + ', due ' + F.day(d.due);
      case 'valueShipped': return 'Shipped ' + F.day(d.on);
      case 'invoiced': return 'Invoiced ' + F.day(d.on) + (d.due != null ? ', due ' + F.day(d.due) : '');
      case 'owed': return d.due != null ? 'Due ' + F.day(d.due) + (d.over ? ', ' + F.plural(d.over, 'day') + ' overdue' : '') : '';
      case 'overdue': return 'Due ' + F.day(d.due) + ', ' + F.plural(d.over || 0, 'day') + ' overdue';
      case 'daysToPaid': return 'Invoiced ' + F.day(d.on) + ', paid ' + F.day(d.paid);
      case 'backlog': return d.ref != null ? 'Held to ' + F.day(d.ref) : 'No ship date yet';
      case 'completeOnTime': case 'wdLate': return d.open ? 'Held to ' + F.day(d.ref) + ', still open' : 'Shipped complete ' + F.day(d.on) + ', held to ' + F.day(d.ref);
      case 'forecastSlip': return 'Held to ' + F.day(d.ref) + ', expected ' + F.day(d.exp);
      case 'leadTime': return 'PO ' + F.day(d.on) + ', shipped complete ' + F.day(d.done);
      case 'daysToAgree': return 'Agreed ' + F.day(d.on);
      case 'reqReading': return (d.units != null ? 'Shipped ' + F.day(d.on) + ': ' + unitsText(d.units, d.uw) + ' × ' + withU(fmt3(d.each), d.unit || '') + ' each' : reqTargetText(d)) + partText(d);
      case 'reqMet': return (d.n > 1 ? F.plural(d.n, 'target') + ', ' + d.met + ' met' : reqTargetText(d)) + partText(d);
      case 'received': return 'PO received';
      case 'spec': case 'specCalc': return (d.units != null ? unitsText(d.units, specUw(d)) + ' × ' + withU(fmt3(d.each), m.unit || '') + ' each, PO received ' : 'PO received ') + F.day(d.on);
      case 'unitsOrdered': return 'PO received ' + F.day(d.on);
      case 'valueMade': case 'unitsMade': case 'valueDelivered': case 'unitsDelivered':
      case 'specMade': case 'specShipped': case 'specDelivered': return progText(m, d);
      case 'score': case 'krScore': return F.bandWord(F.band(d.score));
      case 'status': case 'krPace': return d.score == null ? '' : 'Score ' + F.score(d.score);
      case 'slip': return d.slip ? 'Behind schedule' : 'On schedule';
      case 'health': return 'Weakest workstream';
      case 'gateScore': return d.score >= 100 ? 'At target' : 'Below target';
      case 'wsShare': return 'Of its gates passed';
      case 'daysLate': case 'onTime': return d.cls === 'passed' ? 'Passed on time, ' + F.day(d.actual) : d.cls === 'passed-late' ? 'Passed late, ' + F.day(d.actual) : 'Overdue, due ' + F.day(d.planned);
      case 'finished': return d.fin ? 'Finished ' + F.day(d.finDay) : 'In ' + (d.col || 'a stage');
      case 'stageHealth': return F.plural(d.daysInCol || 0, 'day') + ' in ' + (d.col || 'a stage');
      case 'daysInStage': return 'In ' + (d.col || 'a stage');
      case 'finishedIn': return 'Finished';
      case 'daysToFinish': return F.day(d.startDay) + ' to ' + F.day(d.finDay);
      case 'expStatus': return d.status === 'complete' ? (d.completedDay != null ? 'Concluded ' + F.day(d.completedDay) : '') : d.plannedDay != null ? (d.status === 'in_progress' ? 'Since ' : 'Starts ') + F.day(d.plannedDay) : '';
      case 'concluded': return 'Concluded';
      case 'hypothesis': return d.inconclusive ? 'Inconclusive' : '';
      case 'daysRunning': return 'Since ' + F.day(d.plannedDay);
      case 'treeOutcome': return d.end ? 'At ' + d.end.at : '';
    }
    return '';
  }
  function whyText(it) {
    const d = it.det || {};
    switch (it.why) {
      case 'host': return 'Holds this KPI, so it isn’t pulled';
      case 'hand': return 'Left out by hand';
      case 'notPicked': return 'Not in the picked list';
      case 'noScore': return 'No score yet';
      case 'ended': return 'Ended, schedule frozen';
      case 'noDates': return 'No planned dates';
      case 'noWorkstreams': return 'No workstreams';
      case 'notDue': return 'Not due yet, ' + F.day(d.planned);
      case 'noDate': return isOrderEach(it.kind) ? 'No date recorded' : 'No planned date';
      case 'noTargets': return 'No targets read yet';
      case 'noGates': return 'No gates';
      case 'parked': return 'Parked, no stage clock';
      case 'finished': return 'Finished';
      case 'notFinished': return 'Not finished, in ' + (d.col || 'a stage');
      case 'beforeWindow': return d.finDay != null ? 'Finished ' + F.day(d.finDay) + ', before the window' : 'Concluded ' + F.day(d.completedDay) + ', before the window';
      case 'noStart': return 'No start date';
      case 'notConcluded': case 'notRunning': return d.status === 'in_progress' ? 'In progress' : d.status === 'complete' ? 'Complete' : 'Planned';
      case 'noCompletion': return 'No completion date';
      case 'noPlannedStart': return 'No planned start';
      case 'notStarted': return 'Planned to start ' + F.day(d.plannedDay);
      case 'noFinishDate': return 'Finished, date not recorded';
      case 'noAgreement': return 'No agreement needed';
      case 'notAnswered': return (d.pend === 'approval' ? 'Answered, the approval waits, ' : 'Not answered yet, ') + F.plural(d.wd || 0, 'working day') + ' so far';
      case 'notInvoiced': return 'Not invoiced yet';
      case 'noShipDate': return 'No ship date to hold it to';
      case 'paid': return 'Paid in full';
      case 'notPaid': return 'Not paid yet' + (d.due != null ? ', due ' + F.day(d.due) : '');
      case 'shippedAll': return 'Shipped complete';
      case 'notAgreed': return 'Waiting on technical agreement';
      case 'notShipped': return 'Not shipped complete yet';
      case 'noneShipped': return 'Nothing shipped yet';
      case 'notTracked': return 'Not on a gate yet';
      case 'notTested': return 'Not tested yet';
      case 'partial': return 'Waits for every sample, ' + (d.n || 0) + ' of ' + (d.of || 0) + ' read';
      case 'notNumber': return 'A pass or fail check, not a number';
      case 'noSpec': return it.field && it.field.kind === 'membrane' && it.field.calc === 'm2' ? 'No size or rolls in its spec, and not ordered by area (m², cm²)'
        : it.field && it.field.kind === 'membrane' && it.field.calc === 'areaEach' ? 'No sample size or roll size in its spec' : it.field && it.field.calc ? 'Its spec doesn’t give what this is worked out from' : 'Not in its spec yet';
      case 'noQty': return 'No quantity on its line to total';
      case 'missing': return 'Not found';
    }
    return '';
  }

  /* delivering them (row 7): "160 of 400 pieces made, latest Fri Nov 13; PO received Tue Oct 20"; what reached the
     stage before the period, and a PO from outside it (no part of the target, November 18), say so */
  function progText(m, d) {
    const uw = SPEC_MS[m.id] ? d.uw || specUw(d) : 'units', verb = STAGE_VERB[d.stage] || d.stage;
    const now = (d.unitsBefore || 0) + (d.units || 0);
    return unitsText(now, '') + ' of ' + unitsText(d.unitsOrdered || 0, uw) + ' ' + verb + (d.last != null ? ', latest ' + F.day(d.last) : '') +
      (d.unitsBefore > 0 ? ' (' + unitsText(d.unitsBefore, uw) + ' before the period)' : '') +
      (d.due > 0 ? (d.on != null ? '; PO received ' + F.day(d.on) : '') : '; ' + (d.on != null ? 'PO received ' + F.day(d.on) : 'no PO date') + ', outside the period');
  }
  /* a requirement target in words: "at least 25 kW", "at most 1.9 V", "817 to 823 mm" */
  /* partly read (November 14): what has been read so far counts, and says so */
  function partText(d) { return d && d.part ? ', ' + d.part.n + ' of ' + d.part.of + ' read so far' : ''; }
  function reqTargetText(d) {
    const t = d.target, u = d.unit || '';
    if (t == null || t === '') return '';
    if (typeof t === 'object') return 'Target ' + fmt1(t.lo) + ' to ' + withU(fmt1(t.hi), u);
    return 'Target ' + (d.dir === 'down' ? 'at most ' : 'at least ') + withU(fmt1(Number(t)), u);
  }
  const PART_WORD = { L: 'length', W: 'width', T: 'thickness', A: 'area', V: 'volume' };
  function reqWords(req) {
    if (!req) return 'no requirement picked';
    if (req.all) return 'every requirement on the order';
    return req.name + (req.part && PART_WORD[req.part] ? ', ' + PART_WORD[req.part] : '');
  }
  /* the requirements the orders carry, by name (and a dimension's sizes): what Requirement offers */
  function reqChoices(D, reading) {
    const out = [], seen = {};
    const all = hasOrdersDoc(D) ? D.orders.orders : {};
    Object.keys(all).sort().forEach((key) => {
      const o = all[key];
      if (!o || typeof o !== 'object' || o.cancelled) return;
      (o.requirements || []).forEach((q) => {
        if (!q || !String(q.name || '').trim()) return;
        if (reading && !(q.type === 'kpi' && q.targetType !== 'binary') && q.type !== 'dim') return;   // a reading needs a number
        if (q.type === 'samples') return;
        let parts = q.type === 'dim' && (q.shape === 'lw' || q.shape === 'lwt') ? (q.shape === 'lw' ? ['L', 'W'] : ['L', 'W', 'T']) : [''];
        const calcs = q.type === 'dim' && typeof ORD !== 'undefined' && ORD.dimCalcs ? ORD.dimCalcs(q).map((c) => c[0]) : [];   // its area and volume, when ticked
        parts = parts.concat(calcs);
        parts.forEach((pt) => {
          const name = String(q.name).trim(), kk = name.toLowerCase() + '|' + pt;
          const ci = calcs.indexOf(pt) >= 0 ? ORD.calcInfo(q, pt) : null;
          const unit = calcs.indexOf(pt) >= 0 ? (ci ? ci.unit : '') : pt && q.axes && q.axes[pt] ? q.axes[pt].unit || '' : q.unit || '';
          if (!seen[kk]) { seen[kk] = { v: name + '|' + pt, name: name, part: pt, unit: unit, n: 0 }; out.push(seen[kk]); }
          seen[kk].n++;
        });
      });
    });
    const rank = (pt) => ({ '': 0, L: 1, T: 2, W: 3, A: 4, V: 5 })[pt] || 0;   // the sizes as before, then area and volume
    out.sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0) || (rank(a.part) - rank(b.part)));
    return out.map((x) => Object.assign(x, { label: reqWords(x) + (x.unit ? ', ' + x.unit : '') + ' · ' + F.plural(x.n, 'order') }));
  }
  function procName(D, id) { const p = hasOrdersDoc(D) && D.orders.processes ? D.orders.processes[id] : null; return p && p.name ? p.name : id; }

  /* ---------------------------------------------------------------- quarters */
  function qOf(day) { const s = F.iso(day); const y = +s.slice(0, 4), m = +s.slice(5, 7); return y + 'Q' + (Math.floor((m - 1) / 3) + 1); }
  function qNext(q) { const y = +q.slice(0, 4), n = +q.slice(5); return n === 4 ? (y + 1) + 'Q1' : y + 'Q' + (n + 1); }

  /* ---------------------------------------------- the KPI table row and its drawer */
  function toggleDrawer(C, edKey, kpiId, open) {
    C.setState({ kpi_rd: open ? { k: edKey, id: kpiId } : null, kpi_rdv: '', kpi_rdArm: '', kpi_rdBatch: '', kpi_rdErr: '', kpi_rdFor: open ? edKey : '', kpi_ed: null, menu: '' });
  }
  /* the KPI module's readings drawer, filled with what was pulled: one line per item (its reading, its name,
     where it sits, what it means), counted items first, largest first, so a median or a threshold reads off the list */
  function drawerVM(C, ctx, k, res, m, edKey, lead) {
    const stat = res.stat;
    const counted = res.items.filter((x) => x.counts), waiting = res.items.filter((x) => !x.counts);
    const nOut = waiting.filter((x) => !x.host).length;
    if (m.kind === 'number') counted.sort((a, b) => b.num - a.num);
    else if (m.kind === 'state') counted.sort((a, b) => (b.hit ? 1 : 0) - (a.hit ? 1 : 0));
    const mark = {};
    if (m.kind === 'number' && counted.length) {
      const n = counted.length;
      if (stat === 'median') (n % 2 ? [(n - 1) / 2] : [n / 2 - 1, n / 2]).forEach((i) => { mark[counted[i].id] = n % 2 ? 'the middle value' : 'one of the middle two'; });
      if (stat === 'max') mark[counted[0].id] = 'the highest';
      if (stat === 'min') mark[counted[n - 1].id] = 'the lowest';
    }
    const many = res.items.some((x) => x.divId !== (res.items[0] || {}).divId);
    const manyObj = res.items.some((x) => x.objId !== (res.items[0] || {}).objId);
    const against = k.direction === 'down';
    const rowOf = (it) => {
      const where = isOrderEach(it.kind) ? '' : it.kind === 'objective' ? (many ? divName(C.D, it.divId) : '') : (manyObj ? clip(it.objName, 34) : '');
      let note = whyText(it);
      if (it.counts) {
        const hitWord = !it.hit ? '' : isThr(stat) && m.kind === 'number' ? (isAbove(stat) ? 'over ' : 'under ') + itemVal(m, res.thr) + ', counted' : m.kind === 'state' ? 'counted' : '';
        note = cap([meaningText(m, it), hitWord, mark[it.id] || ''].filter(Boolean).join(', '));
      }
      return {
        v: readingText(m, it), when: it.name, by: where, hasBy: true, note: note, hasNote: true,
        stale: false, cls: 'kpi-ditem pull-di' + (it.counts ? '' : ' out') + (it.hit ? (against ? ' pull-hit bad' : ' pull-hit good') : '') + (mark[it.id] ? ' pull-mark' : ''),
        imported: false, canRm: false, rmLabel: '', rmCls: 'btn xs q', rmAria: '', rm: noop
      };
    };
    const word = k.hostType === 'stageGate' ? 'Edit target' : 'Edit KPI';
    return {
      title: 'Readings for ' + (k.name || 'this KPI'), close: () => toggleDrawer(C, edKey, k.id, false),
      statLine: statLabel(k, m) + ' = ' + valText(k, res.value),
      cnt: F.plural(res.n, shipNoun(res, 1, (n) => nounFor(k.pull.measure, k.pull.each, n)), shipNoun(res, 2, (n) => nounFor(k.pull.measure, k.pull.each, n))) + (isOrderEach(k.pull.each) ? ' counted' : ' pulled') + (nOut ? ', ' + nOut + ' waiting or left out' : ''), cntCls: 'st t-none',
      tgt: 'Target ' + targetText(k), tr: typeof TR !== 'undefined' && TR.rec(C) ? TR.kpi(C, k, res, tgtOf(k)) : null,
      borrowed: true, borrowText: pullText(C.D, k, m) + (() => { const bl = k.target == null || k.target === '', at = bl ? ordTarget(k) : null; return at ? ' Its target comes from the orders: ' + tgtHow(C.D, k, m, at) + '.' : bl && ordWaits(k) ? ' Its target comes from the orders once one gives it; none does yet.' : ''; })(),
      partial: false, pt: null,
      rows: counted.map(rowOf).concat(waiting.map(rowOf)),
      none: res.items.length === 0, noneText: 'Nothing matches what this KPI pulls yet.',
      canEdit: false, hasRoNote: true,
      roNote: isOrderEach(k.pull.each)
        ? 'No readings to post: the value follows the orders. ' + (lead ? 'To change what it reads, use ' + word + ' in the row’s menu.' : ordWho(C, ctx, k, 'set'))
        : lead ? 'Nobody posts readings here. To change what it pulls, use ' + word + ' in the row’s menu.' : 'Nobody posts readings here. ' + keepers(C, divOfKpi(C, k) || ctx.divId) + ' set what it pulls.',
      v: '', vAria: '', onV: noop, onKey: noop, add: noop, newBatch: noop, err: '', hasErr: false, pending: false,
      hint: isOrderEach(k.pull.each) ? 'Read again whenever an order changes.' : 'Pulled again whenever the work changes.'
    };
  }
  /* a pulled KPI's row in any KPI table (and the Overview's review rows, which reuse it): its value is a dropdown
     button that shows or hides what it pulled (it takes no reading); leaders edit or delete it from the row's menu,
     and with nothing else to do there, everyone else gets no menu */
  function row(C, ctx, T, k, r, x) {
    if (!k || !k.pull) return;
    const m = measureFor(k);
    const res = result(C, k);
    const name = x.name, edKey = x.edKey;
    const lead = mayEdit(C, ctx, k) && !C.isRo() && !T.readOnly;
    const open = !!(C.state.kpi_rd && C.state.kpi_rd.k === edKey);
    const fromOrders = isOrderEach(k.pull.each);
    r.badges = r.badges.filter((b) => b.label !== 'Local').concat([{ label: fromOrders ? 'Orders' : 'Pulled', title: m ? pullText(C.D, k, m) : fromOrders ? 'From the customer orders' : 'Pulled from other work' }]);
    r.hasBadges = true;
    r.crit = targetText(k); r.critTag = ''; r.hasCritTag = false;
    const v = res ? res.value : null;
    r.cur = valText(k, v); r.curTitle = m ? pullText(C.D, k, m) : ''; r.noRead = v == null;
    r.sub = m && res ? sentence(res, m, k.pull.each) : 'This app can’t read what it pulls.'; r.hasSub = !!r.sub; r.subCls = 'kpi-sub';
    r.canPost = false; r.showStatic = false; r.valBtn = true; r.editing = false; r.ed = null;
    r.curCls = r.curCls + ' pull-dd' + (open ? ' open' : '');
    r.valClick = () => toggleDrawer(C, edKey, k.id, !open);
    r.valAria = 'Readings for ' + name; r.valTitle = open ? 'Hide readings' : 'Show readings'; r.valExpanded = open ? 'true' : 'false'; r.valText = r.cur;
    r.chip = false; r.partial = false; r.math = ''; r.mathTitle = ''; r.hasHatch = false;
    r.nameBtn = lead; r.open = lead ? () => openEdit(C, ctx, k) : noop; r.openTitle = (T.isGate ? 'Edit target ' : 'Edit KPI ') + name;
    const items = !lead ? [] : [
      { label: T.isGate ? 'Edit target' : 'Edit KPI', help: 'pull.miEdit', cls: 'mi', fn: () => openEdit(C, ctx, k) },
      { label: T.isGate ? 'Delete target' : 'Delete KPI', help: 'pull.miDel', cls: 'mi bad', fn: () => { C.closeMenus(); KPI.del(C, ctx, k.id); } }
    ];
    r.menu = items; r.hasMenu = items.length > 0;
    r.drawer = open && m && res ? drawerVM(C, ctx, k, res, m, edKey, lead) : null;
    r.rowCls = r.rowCls.replace(' open', '') + (open ? ' open' : '');
  }
  /* the Overview's review rows: what a pulled KPI's note says */
  function reviewNote(C, k) {
    const m = measureFor(k), res = m ? result(C, k) : null;
    const t = res ? sentence(res, m, k.pull.each) : '';
    if (k.pull && isOrderEach(k.pull.each)) return t ? 'From the orders: ' + t.charAt(0).toLowerCase() + t.slice(1) + '.' : 'From the customer orders.';
    return t ? 'Pulled: ' + t.charAt(0).toLowerCase() + t.slice(1) + '.' : 'Pulled from other work.';
  }

  /* ---------------------------------------------------------------- the sheet */
  /* One sheet adds a pulled KPI, or edits one: what to pull, the statistics, which work, a target per statistic.
     Adding, each statistic picked becomes its own KPI (an average and a median at once); editing, there is one. */
  /* a new statistic's direction and target: a count of items on the wrong side of a threshold aims at 0 */
  function statDefaults(m, stat) {
    if (m.kind === 'number') {
      if (isThr(stat)) { const bad = (m.dir === 'down') === isAbove(stat); return { dir: bad ? 'down' : 'up', target: bad && /^count/.test(stat) && !ORD_TGT_MS[m.id] ? '0' : '' }; }
      if (SPREAD.indexOf(stat) >= 0) return { dir: 'down', target: '' };
      return { dir: m.dir, target: m.target || '' };
    }
    if (m.kind === 'state' && (stat === 'share' || stat === 'shareByValue')) return { dir: m.dir, target: m.target || '' };
    return { dir: 'up', target: '' };
  }
  /* a statistic's target row; its name follows the settings (auto) until someone types one */
  function tgRow(m, stat, over) { return Object.assign({ name: '', auto: true, unit: null }, statDefaults(m, stat), over || {}); }
  function applyMeasure(d, m) {
    const tg = {}; tg[m.stat] = tgRow(m, m.stat);
    return Object.assign(d, { measure: m.id, stats: [m.stat], tg: tg, threshold: m.threshold || '', states: (m.pick || []).slice(), exclude: [], items: null,
      quarter: isOrderEach(d.each) ? (d.quarter == null ? 'current' : d.quarter) : (m.kind === 'event' || m.windowed) ? '' : (d.quarter === '' || d.quarter == null ? 'current' : d.quarter) });
  }
  function newDraft(C, divId, seed) {
    seed = seed || {};
    const each = MEASURES[seed.each] ? seed.each : 'objective';
    const m = measureOf(each, seed.measure) || MEASURES[each][0];
    const v = C.viewer ? C.viewer() : null;
    const ownDiv = v && v.orgRole === 'lead' && divId ? divId : 'all';   // a lead starts on their own division, the CTO and the CEO on every division
    const d = applyMeasure({ each: each, window: 'd30', div: ownDiv, quarter: 'current', proj: '', owner: '', narrow: '', follow: true, orders: 'all', product: '', customer: '', process: '', req: null, n: '2', type: '', spec: null, fields: [] }, m);
    const over = seed.tg || {};
    Object.assign(d, seed);
    d.tg = {};
    (d.stats || []).forEach((s) => { d.tg[s] = tgRow(m, s, over[s]); });
    return d;
  }
  function draftFromKpi(k) {
    const p = k.pull || {}, sc = p.scope || {};
    const tg = {};
    tg[k.statistic] = { name: k.name || '', auto: false, dir: k.direction === 'down' ? 'down' : 'up', target: k.target == null || typeof k.target === 'object' ? '' : String(k.target), unit: k.unit == null ? null : k.unit };
    return {
      each: p.each, measure: p.measure, stats: [k.statistic], tg: tg, threshold: k.threshold == null ? '' : String(k.threshold), states: (p.states || []).slice(), window: p.window || 'd30',
      div: sc.div || 'all', quarter: sc.quarter == null ? 'current' : sc.quarter, since: sc.since || '', began: sc.since || '', proj: sc.proj || '', owner: sc.owner || '', narrow: sc.narrow || '',
      follow: p.follow !== false, exclude: (p.exclude || []).slice(), items: p.follow === false && Array.isArray(p.items) ? p.items.slice() : null,
      orders: sc.orders || 'all', product: sc.product || '', customer: sc.customer || '', process: sc.process || '',
      req: p.req && typeof p.req === 'object' ? Object.assign({}, p.req) : null, n: p.n == null ? '2' : String(p.n),
      type: sc.type || '', spec: sc.spec && typeof sc.spec === 'object' && sc.spec.key ? Object.assign({}, sc.spec) : null,
      fields: (Array.isArray(p.fields) ? p.fields : p.field && typeof p.field === 'object' ? [p.field] : []).filter((f) => f && typeof f === 'object').map((f) => Object.assign({}, f))
    };
  }
  function pullOf(d, prev) {
    const p = { v: 1, each: d.each, measure: d.measure, states: (d.states || []).slice(), window: d.window,
      scope: isOrderEach(d.each) ? { orders: d.orders || 'all', product: d.product || '', quarter: d.quarter == null ? 'current' : d.quarter, customer: d.customer || '', process: d.process || '' }
        : { div: d.div, quarter: d.quarter, proj: d.proj, owner: d.owner, narrow: d.narrow }, follow: d.follow !== false,
      exclude: d.follow !== false ? (d.exclude || []).slice() : [],
      by: prev && prev.by ? prev.by : '', at: prev && prev.at ? prev.at : 0 };
    if (d.since && d.quarter === 'current') p.scope.since = d.since;   // since the quarter its key result began in, until another period is picked
    if (d.follow === false) p.items = (d.items || []).slice();
    /* why each order was left out from its own list (Leave out, on the order): kept while it stays out */
    const why = prev && prev.why && typeof prev.why === 'object' ? prev.why : null;
    if (why) {
      const keep = {};
      Object.keys(why).forEach((id) => { if (d.follow !== false ? p.exclude.indexOf(id) >= 0 : p.items.indexOf(id) < 0) keep[id] = why[id]; });
      if (Object.keys(keep).length) p.why = keep;
    }
    if (isOrderEach(d.each) && d.measure === 'agreedIn') { const n = K.num(d.n); p.n = n == null || n < 0 ? 2 : Math.round(n); }
    if (isOrderEach(d.each) && isReqM(d.measure)) p.req = d.req ? (d.req.all ? { all: true } : { name: d.req.name, part: d.req.part || '' }) : null;
    /* the product-type spec (November 14): the value read, and the type and spec value the orders (or a spec value's lines) keep to */
    if (isOrderEach(d.each)) {
      const sm = !!SPEC_MS[d.measure], fs = sm ? specFieldsOf({ measure: d.measure, fields: d.fields }).map((x) => x.f) : [];
      if (sm) p.fields = fs;   // a value per type, in the types' order
      if (d.measure === 'spec' || d.measure === 'specCalc') p.measure = fs.length && fs.every((f) => f.calc) ? 'specCalc' : 'spec';   // on the POs, from the spec (row 7)
      if (!sm && d.type) p.scope.type = d.type;
      const kinds = sm ? fs.map((f) => f.kind) : d.type ? [d.type] : [];
      if (d.spec && d.spec.key && kinds.indexOf(d.spec.kind) >= 0) p.scope.spec = Object.assign({}, d.spec);
    }
    return p;
  }
  /* a draft reading the orders: shipments on time by default, counted for the objective that takes or delivers them */
  function ordersDraft(C, objId, divId) {
    const f = ordFlags(C.D, objId);
    return newDraft(C, divId, { each: 'shipment', measure: 'shipOnTime', orders: f.takes ? 'taken' : f.delivers ? 'delivered' : 'all', product: '', quarter: 'current', n: '2' });
  }
  function targetOf(r) { const t = K.num(r.target); return t == null ? null : t; }
  function suggestName(m, d, stat, res) {
    const lead = m.lead || LEAD_W[d.each] || 'Items';
    if (m.kind === 'state') return (stat === 'count' ? lead : (stat === 'shareByValue' ? 'Share by value of ' : 'Share of ') + lead.toLowerCase()) + ' ' + stateWords(m, d.states || []);
    if (stat === 'count' && m.kind === 'number') return 'Number of ' + (m.of || noun(d.each, 2));
    if (m.kind === 'event') return lead + ' ' + m.verb + (stat === 'perWeek' ? ' per week' : ' ' + winWords(res ? res.win : null));
    if (isThr(stat)) return (/^share/.test(stat) ? 'Share of ' + lead.toLowerCase() : lead) + ' ' + thrWords(m, stat, K.num(d.threshold) == null ? 0 : K.num(d.threshold));
    const what = SPEC_MS[m.id] ? specWhat({ measure: m.id, fields: d.fields }) : m.what || m.label.toLowerCase();
    return STAT_PRE[stat] ? STAT_PRE[stat] + ' ' + what : cap(what) + ', ' + (STAT_POST[stat] || stat);
  }
  function hostLabel(D, host) {
    for (const key of Object.keys(D.docs || {})) {
      const doc = D.docs[key] || {};
      if (host.type === 'keyResult') {
        const kr = (doc.keyResults || []).find((x) => x.id === host.id);
        if (kr) { const sib = (doc.keyResults || []).filter((x) => x.objectiveId === kr.objectiveId); return 'KR' + (sib.indexOf(kr) + 1) + ', ' + kr.statement; }
      }
      if (host.type === 'stageGate') { const g = (doc.stageGates || []).find((x) => x.id === host.id); if (g) return 'Stage-gate “' + (g.name || g.id) + '”'; }
    }
    return '';
  }
  /* the status words the KPI table uses, so the preview says what the row will say */
  function stWordOf(s, v) {
    if (s == null) return v == null ? 'Nothing to pull yet' : 'No target yet';
    const b = F.band(s);
    return s >= 100 ? 'Met' : b === 'ok' ? 'On track' : b === 'warn' ? 'Near' : 'Below';
  }
  function scoreOf(kpi, v, fresh) {
    const t = v == null ? null : tgtOf(kpi, fresh);
    if (!t) return null;
    return RD.kpiScore({ targetType: 'demonstration', direction: t.direction || 'up', target: t.target }, v);
  }
  function openEdit(C, ctx, k) {
    C.closeMenus();
    if (!k || !k.pull) return;
    if (!mayEdit(C, ctx, k)) { C.toast(isOrderEach(k.pull.each) ? ordWho(C, ctx, k, 'change') : 'Only ' + keepers(C, divOfKpi(C, k) || ctx.divId) + ' change a pulled KPI.', 'info'); return; }
    if (!C.guard()) return;
    const d = draftFromKpi(k), m = measureOf(d.each, d.measure), r = d.tg[k.statistic];
    if (m && r && r.name === suggestName(m, d, k.statistic, result(C, k))) r.auto = true;   // a suggested name keeps following the settings
    const docKey = docKeyOf(C.D, divOfKpi(C, k)) || ctx.docKey;
    C[C.sheet() ? 'pushSheet' : 'openSheet']('pull.build', { host: { type: k.hostType, id: k.hostId }, kpiId: k.id, divId: divOfKpi(C, k) || ctx.divId, docKey: docKey, objId: k.objectiveId }, d, (X, at) => {
      const now = ((((X.D.docs || {})[docKey]) || {}).kpis || []).concat((X.D.portfolio && X.D.portfolio.kpis) || []).find((x) => x && x.id === k.id);
      if (now) openEdit(X, at(k.objectiveId), now);
    });
  }
  /* the KPI target sheet as the KPI module opens a new one */
  function postedSheet(C, ctx, sh) {
    if (sh.data.back) return sh.data.back;
    return null;
  }
  function buildVM(C, ctx, sh) {
    const D = C.D, d = sh.d, today = D.today;
    const host = sh.data.host || { type: 'keyResult', id: '' };
    const isGate = host.type === 'stageGate';
    const editing = !!sh.data.kpiId;
    const om = isOrderEach(d.each);   // reading the customer orders, not other work
    const m0 = measureOf(d.each, d.measure) || MEASURES[d.each || 'objective'][0];
    /* the product-type spec (November 14): a spec measure reads a field of a type, in that field's unit */
    const sm = om && !!SPEC_MS[m0.id], sfs = sm ? specFieldsOf({ measure: d.measure, fields: d.fields }) : [], sf = sfs[0] || null;
    const m = sf ? Object.assign({}, m0, { unit: sf.unit }) : m0;
    const set = (patch) => C.setDraft(patch);
    const opts = STATS[m.kind].filter((x) => x[0] !== 'shareByValue' || om);   // a share by value weighs orders
    const KINDS = typeof ORD !== 'undefined' && ORD.KINDS ? ORD.KINDS.map((x) => x[0]) : [];
    /* a type's values: those worked out from its spec, then its spec values (row 7: one list, "From the spec") */
    const fieldsOf = (measure, kind) => !KINDS.length || !kind ? [] : ORD.calcFields(kind).map((x) => ({ v: x.calc, label: x.label + (x.unit ? ', ' + x.unit : ''), unit: x.unit, per: x.per, like: x.like, f: { kind: kind, calc: x.calc } }))
      .concat(ORD.specNumFields(kind).map((x) => ({ v: x.key + '|' + x.axis, label: x.label + (x.unit ? ', ' + x.unit : ''), unit: x.unit, per: x.per, like: x.key + '.' + x.axis, f: { kind: kind, key: x.key, axis: x.axis } })));
    const sameF = (a, b) => !!a && !!b && a.kind === b.kind && (a.calc || b.calc ? a.calc === b.calc : a.key === b.key && (a.axis || 'V') === (b.axis || 'V'));
    /* another type's value to read with these: the same value on that type (membrane m² on a CCM), else one in the same
       unit, one unit's or the line's as these are; else its first */
    const matchIn = (measure, kind, ref) => {
      const fs = fieldsOf(measure, kind);
      if (!ref) return fs.find((x) => x.per === 'line' && x.f.calc) || fs[0] || null;   // first, an amount for the order (m², kW, g)
      const score = (x) => (x.like === ref.like && x.unit === ref.unit ? 4 : 0) + (x.unit === ref.unit ? 2 : 0) + (x.per === ref.per ? 1 : 0);
      return fs.reduce((best, x) => (!best || score(x) > score(best) ? x : best), null);
    };
    const natStat = (s, measure) => (PROG_MS[measure] || (s && s.per === 'line') ? 'sum' : 'average');   // delivering them: a Total
    /* new values to read: the statistic follows the first (a total for the line in all, an average for one unit's)
       unless one was picked; every statistic is offered */
    const setFields = (nd, fs) => {
      const s0 = specFieldsOf({ measure: nd.measure, fields: nd.fields })[0], s1 = specFieldsOf({ measure: nd.measure, fields: fs })[0], mm = measureOf(nd.each, nd.measure) || m0;
      let st = (nd.stats || []).slice();
      if (!editing && st.length === 1 && (st[0] === natStat(s0, nd.measure) || st[0] === mm.stat)) st = [natStat(s1, nd.measure)];
      if (!st.length) st = [natStat(s1, nd.measure)];
      const tg = Object.assign({}, nd.tg || {});
      st.forEach((x) => { if (!tg[x]) tg[x] = tgRow(mm, x); });
      const kinds = fs.map((f) => f.kind);
      return Object.assign(nd, { fields: fs, stats: st, tg: tg, spec: nd.spec && kinds.indexOf(nd.spec.kind) >= 0 ? nd.spec : null, exclude: nd.follow !== false ? [] : nd.exclude });
    };
    /* picking a spec measure picks values too: the types read before, each its value of this measure (the same one, or
       one like the first); else the type the orders' filter named, or the first type the orders have */
    const withField = (nd) => {
      const was = om && !!SPEC_MS[d.measure], now = isOrderEach(nd.each) && !!SPEC_MS[nd.measure];
      if (!now) return Object.assign(nd, was ? { fields: [], type: '', spec: null } : { fields: [] });
      const prev = was ? specFieldsOf({ measure: d.measure, fields: d.fields }) : [];
      const kinds = prev.length ? prev.map((x) => x.kind) : [d.type || KINDS.find((k) => lineN[k]) || KINDS[0]].filter(Boolean);
      const picks = [];
      kinds.forEach((k) => {
        const keep = prev.find((x) => x.kind === k), same = keep ? fieldsOf(nd.measure, k).find((y) => sameF(y.f, keep.f)) : null;
        const pick = same || matchIn(nd.measure, k, picks[0] || null);
        if (pick) picks.push(pick);
      });
      return setFields(Object.assign(nd, { type: '' }), picks.map((x) => x.f));
    };
    const stats = opts.map((x) => x[0]).filter((s) => (d.stats || []).indexOf(s) >= 0);
    const rqs = om && isReqM(d.measure) ? reqChoices(D, d.measure === 'reqReading') : [];
    const rqOn = d.req ? rqs.find((x) => !d.req.all && x.name.toLowerCase() === String(d.req.name || '').toLowerCase() && x.part === (d.req.part || '')) : null;
    const dU = { reqUnit: rqOn ? rqOn.unit : '' };
    const thrStats = m.kind === 'number' ? stats.filter(isThr) : [];
    const thrNum = K.num(d.threshold);
    const pl = pullOf(d);
    /* the types the orders this KPI may count have (who counts them, the product, customer and process; any type,
       any spec value, any time): lines and orders of each, and the spec values to keep to */
    const ordList = !om || !KINDS.length ? [] : (() => {
      const k = { id: '__kinds__', objectiveId: sh.data.objId || null, hostType: host.type, hostId: host.id, targetType: 'statistical', statistic: 'count',
        pull: Object.assign({}, pl, { each: 'order', measure: 'received', follow: true, exclude: [], field: null, scope: Object.assign({}, pl.scope, { quarter: '', type: '', spec: null }) }) };
      const r = result(C, k, true);
      return r ? r.items.map((x) => x.ord).filter(Boolean) : [];
    })();
    const lineN = {}, kindN = {};
    ordList.forEach((o) => { const seen = {}; (o.lines || []).forEach((l) => { const kd = ORD.lineKind(D.portfolio || {}, l); if (!kd) return; lineN[kd] = (lineN[kd] || 0) + 1; if (!seen[kd]) { seen[kd] = 1; kindN[kd] = (kindN[kd] || 0) + 1; } }); });
    /* each type's lines on every objective's orders, and on every order (November 15): a type read with no lines here
       says where its lines are, rather than reading nothing */
    const linesIn = (scope) => {
      const k = { id: '__kinds__', objectiveId: sh.data.objId || null, hostType: host.type, hostId: host.id, targetType: 'statistical', statistic: 'count',
        pull: Object.assign({}, pl, { each: 'order', measure: 'received', follow: true, exclude: [], field: null, scope: Object.assign({}, pl.scope, scope, { quarter: '', type: '', spec: null }) }) };
      const r = result(C, k, true), n = {};
      (r ? r.items.map((x) => x.ord).filter(Boolean) : []).forEach((o) => (o.lines || []).forEach((l) => { const kd = ORD.lineKind(D.portfolio || {}, l); if (kd) n[kd] = (n[kd] || 0) + 1; }));
      return n;
    };
    const spm = om && !!SPEC_MS[d.measure] && KINDS.length > 0;
    const whoN = spm && (pl.scope || {}).orders !== 'all' ? linesIn({ orders: 'all' }) : lineN;
    /* lines with no type (their product has none in Planning, and none was picked on the line): no type reads them */
    let untyped = 0;
    if (spm) ordList.forEach((o) => (o.lines || []).forEach((l) => { if (l && l.id && !ORD.lineKind(D.portfolio || {}, l)) untyped++; }));
    const allN = spm ? linesIn({ orders: 'all', product: '', customer: '', process: '' }) : lineN;
    const rowOf = (stat) => (d.tg || {})[stat] || tgRow(m, stat);
    /* units (November 15): a number statistic of a spec value, one worked out from it or a requirement's reading can
       show in another unit of its kind, converted; types read together in units of one kind are converted to the first
       type's, or the one picked. Counts, shares and thresholds read the first type's */
    const natU = sm ? (sf ? sf.unit : '') : d.measure === 'reqReading' ? dU.reqUnit : '';
    const numStat = (stat) => m.kind === 'number' && !/^(count|share)/.test(stat) && stat !== 'cv';
    const uChoices = om && (sm || d.measure === 'reqReading') && typeof ORD !== 'undefined' && ORD.unitChoices ? ORD.unitChoices(natU) : [];
    const convOk = (stat) => numStat(stat) && uChoices.length > 1;
    const valU = (stat) => { const r = rowOf(stat); return convOk(stat) && r.unit != null && ORD.unitFactor(natU, r.unit) != null ? ORD.unitKey(r.unit) : natU; };
    const pullFor = (stat) => (om ? withUnit(pl, sfs, valU(stat), natU, d.measure) : pl);
    const kpiFor = (stat) => {
      const r = rowOf(stat);
      return { id: '__draft__', hostType: host.type, hostId: host.id, objectiveId: sh.data.objId || null, targetType: 'statistical', statistic: stat,
        threshold: thrNum == null ? 0 : thrNum, direction: r.dir === 'down' ? 'down' : 'up', target: targetOf(r), unit: convOk(stat) ? valU(stat) : r.unit == null ? unitFor(m, stat, d.each, dU) : r.unit, pull: pullFor(stat) };
    };
    const results = stats.map((stat) => { const k = kpiFor(stat); return { stat: stat, k: k, res: result(C, k, true) }; });
    const base = results.find((x) => isThr(x.stat)) || results[0] || (() => { const k = kpiFor(m.stat); return { stat: m.stat, k: k, res: result(C, k, true) }; })();
    const res = base.res, bstat = base.stat, mB = Object.assign({}, m, { unit: om && (sm || d.measure === 'reqReading') ? valU(bstat) : m.unit });
    /* the preview: one tile per statistic, as its KPI row will read */
    const tiles = results.map((x) => {
      const v = x.res ? x.res.value : null, s = scoreOf(x.k, v, true), tone = F.band(s);
      return { k: 'pv:' + x.stat, label: statLabel(x.k, m), value: valText(x.k, v), valCls: 'pull-tv tx-' + (v == null ? 'none' : tone),
        hasScore: s != null, score: F.score(s), scoreCls: 'strong tx-' + tone, stCls: 'st ' + F.tone(s == null ? 'none' : tone), stWord: stWordOf(s, v),
        target: targetText(x.k, true), sentence: x.res ? sentence(x.res, m, d.each) : '' };
    });
    const nOut = res ? res.items.filter((x) => !x.counts && !x.host).length : 0;
    const nounOf = (n) => (sm ? nounFor(d.measure, d.each, n) : noun(d.each, n));   // a spec measure reads order lines
    const pulledLine = om
      ? cap(orderScopeText(D, pl, sh.data.objId)) + ': ' + (!res || !res.items.length ? 'nothing matches yet.' : F.plural(res.n, shipNoun(res, 1, nounOf), shipNoun(res, 2, nounOf)) + ' counted' + (nOut ? ', ' + nOut + ' waiting or left out' : '') + '.') + ' No readings to post: the value follows the orders.'
      : !res || !res.items.length ? 'Nothing matches yet: ' + scopeText(D, pl, sh.data.objId) + '.'
      : F.plural(res.n, noun(d.each, 1), noun(d.each, 2)) + ' pulled from ' + scopeText(D, pl, sh.data.objId) + (nOut ? ', ' + nOut + ' waiting or left out' : '') + '.';
    /* what to pull */
    const eachSel = { v: d.each, opts: EACH.map((x) => ({ v: x[0], label: x[1] })),
      on: (e) => { const ea = e.target.value; if (ea === d.each || !MEASURES[ea]) return; set(applyMeasure(Object.assign({}, d, { each: ea, narrow: '' }), MEASURES[ea][0])); } };
    /* picking a requirement measure picks a requirement too: the first with a reading, or every one when met */
    const withReq = (nd) => {
      if (!isReqM(nd.measure)) return Object.assign(nd, { req: null });
      if (nd.req && (nd.measure === 'reqMet' || !nd.req.all)) return nd;
      const first = reqChoices(D, nd.measure === 'reqReading')[0];
      return Object.assign(nd, { req: nd.measure === 'reqMet' ? { all: true } : first ? { name: first.name, part: first.part } : null });
    };
    const ordItem = (e) => {
      const x = measureOf(e[0], e[1]), on = e[0] === d.each && e[1] === d.measure;
      return { label: x.label, desc: x.desc, on: on, cls: 'pull-ms' + (on ? ' on' : ''), pick: () => { if (on) return; set(withField(withReq(applyMeasure(Object.assign({}, d, { each: e[0] }), x)))); } };
    };
    /* what to track (November 14, row 7): a track; on the POs or delivering them, an amount and a stage; else a measure */
    const path = om ? pathOf(d.each, d.measure) : null;
    const goTo = (r) => {
      if (!r || (r[3] === d.each && r[4] === (d.measure === 'specCalc' ? 'spec' : d.measure))) return;
      const x = measureOf(r[3], r[4]);
      if (x) set(withField(withReq(applyMeasure(Object.assign({}, d, { each: r[3] }), x))));
    };
    const rowAt = (track, amount, stage) => PATHS.find((r) => r[0] === track && r[1] === amount && r[2] === stage) || PATHS.find((r) => r[0] === track && r[1] === amount) || PATHS.find((r) => r[0] === track);
    const stageFor = (amount) => ((STAGES[amount] || []).some((x) => path && x[0] === path.stage) ? path.stage : ((STAGES[amount] || [])[0] || [''])[0]);
    const pickTrack = (t) => {
      if (path && path.track === t) return;
      if (!AMOUNTS[t]) { goTo(rowAt(t, '', '')); return; }
      const a = AMOUNTS[t].some((x) => path && x[0] === path.amount) ? path.amount : AMOUNTS[t][0][0];
      goTo(rowAt(t, a, t === 'dlv' ? stageFor(a) : ''));
    };
    const pickAmount = (a) => { if (path && path.amount !== a) goTo(rowAt(path.track, a, path.track === 'dlv' ? stageFor(a) : '')); };
    const pickStage = (st) => { if (path && path.stage !== st) goTo(rowAt('dlv', path.amount, st)); };
    const trackItem = (t) => { const on = !!path && path.track === t[0]; return { k: 'tr:' + t[0], label: t[1], desc: t[2], on: on, cls: 'pull-ms' + (on ? ' on' : ''), pick: () => pickTrack(t[0]) }; };
    const trackGroups = !om ? [] : [{ k: 'tg:kinds', name: 'The orders, two ways', items: TRACKS.slice(0, 2).map(trackItem) }, { k: 'tg:how', name: 'How they go', items: TRACKS.slice(2).map(trackItem) }];
    const amounts = path && AMOUNTS[path.track] ? AMOUNTS[path.track].map((x) => ({ k: 'am:' + x[0], label: x[1], on: x[0] === path.amount ? 'true' : 'false', pick: () => pickAmount(x[0]) })) : [];
    const stages = path && path.track === 'dlv' ? (STAGES[path.amount] || []).map((x) => ({ k: 'st:' + x[0], label: x[1], on: x[0] === path.stage ? 'true' : 'false', pick: () => pickStage(x[0]) })) : [];
    const measList = path && !AMOUNTS[path.track] ? PATHS.filter((r) => r[0] === path.track).map((r) => ordItem([r[3], r[4]])) : [];
    /* every measure over the orders, with its place (Track, Amount, Stage), as the sheet lists them */
    const placeW = (pp) => {
      const tw = (TRACKS.find((x) => x[0] === pp.track) || [])[1] || '', aw = ((AMOUNTS[pp.track] || []).find((x) => x[0] === pp.amount) || [])[1] || '';
      return { track: tw, amount: aw, stage: ((STAGES[pp.amount] || []).find((x) => x[0] === pp.stage) || [])[1] || '' };
    };
    const measures = om
      ? ORDER_MS.map((e) => Object.assign(ordItem(e), placeW(pathOf(e[0], e[1]))))
      : (MEASURES[d.each] || []).map((x) => ({ label: x.label, desc: x.desc, on: x.id === d.measure, cls: 'pull-ms' + (x.id === d.measure ? ' on' : ''),
        pick: () => { if (x.id === d.measure) return; set(applyMeasure(Object.assign({}, d), x)); } }));
    const states = m.kind === 'state' ? m.states.map((x) => {
      const on = (d.states || []).indexOf(x[0]) >= 0;
      return { label: cap(x[1]), on: on, cls: 'chip' + (on ? ' on' : ''),
        toggle: () => { const cur = (d.states || []).slice(); const i = cur.indexOf(x[0]); if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); } else cur.push(x[0]); set({ states: cur }); } };
    }) : [];
    /* the statistics: adding, pick any number (one KPI each); editing, pick one */
    const toggleStat = (st) => {
      let cur = stats.slice();
      const tg = Object.assign({}, d.tg || {});
      if (editing) {
        if (cur[0] === st) return;
        const old = rowOf(cur[0]);
        tg[st] = tgRow(m, st, old.auto === false ? { name: old.name, auto: false } : {});
        cur = [st];
      } else {
        const i = cur.indexOf(st);
        if (i >= 0) { if (cur.length === 1) return; cur.splice(i, 1); } else { cur.push(st); if (!tg[st]) tg[st] = tgRow(m, st); }
      }
      const p = { stats: opts.map((x) => x[0]).filter((s) => cur.indexOf(s) >= 0), tg: tg };
      if (m.kind === 'number' && isThr(st) && (d.threshold == null || d.threshold === '')) p.threshold = m.threshold || '';
      set(p);
    };
    const statChips = opts.map((x) => {
      const on = stats.indexOf(x[0]) >= 0;
      return { label: CHIP[x[0]] || x[1], title: x[1], on: on, cls: 'chip' + (on ? ' on' : '') + (CHIP_GAP.indexOf(x[0]) >= 0 ? ' pull-gap' : ''), toggle: () => toggleStat(x[0]) };
    });
    const tNum = thrNum == null ? 0 : thrNum;
    const thrHint = !thrStats.length ? '' : thrStats.some(isAbove) && thrStats.some((s) => !isAbove(s))
      ? 'Above counts each ' + nounOf(1) + ' ' + thrWords(m, 'countAbove', tNum) + '; below, ' + thrWords(m, 'countBelow', tNum) + '.'
      : 'Counts each ' + nounOf(1) + ' ' + thrWords(m, thrStats[0], tNum) + '.';
    /* a target per statistic */
    const tgRows = results.map((x) => {
      const r = rowOf(x.stat);
      const upd = (patch) => { const tg = Object.assign({}, d.tg || {}); tg[x.stat] = Object.assign({}, rowOf(x.stat), patch); set({ tg: tg }); };
      const lab = statLabel(x.k, m), auto = unitFor(m, x.stat, d.each, dU), sug = suggestName(m, d, x.stat, x.res);
      const blank = targetOf(r) == null, at = om ? ordTarget(x.k, true) : null, dirOn = blank && !!at, waits = om && !at && ordWaits(x.k, true);
      const atWords = at ? tgtWords(x.k, { target: at.target, direction: at.direction }) : '';
      return {
        k: 'tg:' + x.stat, label: lab,
        name: r.auto !== false ? sug : (r.name || ''), namePh: sug, nameAria: lab + ', name', onName: (e) => upd({ name: e.target.value, auto: false }),
        dir: r.dir === 'down' ? 'down' : 'up', dirAria: lab + ', direction', onDir: (e) => upd({ dir: e.target.value }),
        dirAuto: dirOn, dirWord: !at ? '' : at.direction === 'range' ? 'Within' : at.direction === 'down' ? 'At most' : 'At least',
        target: r.target == null ? '' : String(r.target), tgtAria: lab + ', target', onTarget: (e) => upd({ target: e.target.value }),
        tgtPh: at ? atWords.replace(/^[≥≤] /, '') : waits ? 'Not yet' : 'None',
        hint: !om ? '' : at ? (blank ? lab + ': left blank, ' + atWords + ' from the orders (' + tgtHow(D, x.k, m, at) + ').' : lab + ': clear the target to take the orders’, ' + atWords + '.')
          : waits ? (blank ? lab + ': no order gives a target yet; left blank, it takes the orders’ once one does.' : lab + ': clear the target to take the orders’ once one gives it.')
          : blank ? (path && path.track === 'pos' ? lab + ': yours to set; nothing in the orders says how much should be ordered.' : lab + ': the orders give no target for this; type one to score it.') : '',
        unit: r.unit == null ? auto : r.unit, unitPh: auto || 'none', unitAria: lab + ', unit', onUnit: (e) => upd({ unit: e.target.value }),
        hasUnits: convOk(x.stat), unitV: valU(x.stat), unitOpts: convOk(x.stat) ? uChoices.map((u) => ({ v: u, label: u })) : [],
        onUnitPick: (e) => upd({ unit: e.target.value === natU ? null : e.target.value }),
        unitHint: !convOk(x.stat) && !(sm && sfs.some((s) => s.unit !== natU)) ? '' : unitWords(lab, valU(x.stat), natU, sm ? sfs : [])
      };
    });
    /* which work */
    const dc = divChoice(D, d.div);
    const qs = []; ((D.portfolio && D.portfolio.objectives) || []).forEach((o) => { if (o.quarter && qs.indexOf(o.quarter) < 0) qs.push(o.quarter); }); qs.sort();
    const perFirst = periodOpts(D, d, sh.data.objId);
    const qOpts = perFirst.concat([{ v: '', label: 'All quarters' }])
      .concat(qs.map((q) => ({ v: q, label: F.q(q) + ' only' })));
    /* projects and owners among the objectives this division choice reaches, in any quarter */
    const scopeKpi = { id: '__scope__', objectiveId: sh.data.objId || null, hostType: host.type, hostId: host.id, statistic: 'count',
      pull: Object.assign({}, pl, { each: 'objective', measure: 'score', follow: true, exclude: [], scope: Object.assign({}, pl.scope, { quarter: '', proj: '', owner: '', narrow: '' }) }) };
    const scopeObjs = om ? [] : (() => { const r = result(C, scopeKpi, true); const ids = r ? r.items.map((x) => x.id) : []; return ((D.portfolio && D.portfolio.objectives) || []).filter((o) => ids.indexOf(o.id) >= 0); })();
    const PP = D.portfolio || {}, has = {};   // each project with objectives here, and every project above one, as a tree (December 17, E-2 A)
    scopeObjs.forEach((o) => { if (o.initiativeId) { has[o.initiativeId] = 1; RD.initAncestors(PP, o.initiativeId).forEach((x) => { has[x] = 1; }); } });
    const inits = [];
    const putI = (i, lv) => { if (!has[i.id]) return; const up = RD.initParentOf(PP, i); inits.push({ v: i.id, label: (lv ? '\u00a0\u00a0'.repeat(lv) : '') + i.name + (up ? ', under ' + up.name : '') }); RD.initChildren(PP, i.id).forEach((c) => putI(c, lv + 1)); };
    (PP.initiatives || []).filter((i) => has[i.id] && !RD.initParentOf(PP, i)).forEach((i) => putI(i, 0));
    const projSubs = d.proj ? Object.keys(projBranch(PP, d.proj)).filter((x) => x !== d.proj).map((x) => (PP.initiatives || []).find((i) => i.id === x)).filter(Boolean) : [];
    /* an owner may be one email (older records) or a list: RD.ownersOf reads both */
    const owners = []; scopeObjs.forEach((o) => RD.ownersOf(o).forEach((e) => { const kk = String(e).trim().toLowerCase(); if (kk && !owners.some((x) => x.v === kk)) owners.push({ v: kk, label: F.name(kk) }); }));
    const nar = NARROW[d.each];
    const narOpts = nar ? [{ v: '', label: nar[1] }].concat(narrowOpts(C, d, pl, host, sh.data.objId)) : [];
    /* a new scope starts with nothing left out by hand (a picked list keeps what it picked) */
    const sel = (val, list, key) => ({ v: val, opts: list, on: (e) => { const p = {}; p[key] = e.target.value; if (key === 'quarter') { p.since = p.quarter === 'since' ? d.began : ''; if (p.since) p.quarter = 'current'; } if (key === 'div') p.narrow = ''; if (d.follow !== false) p.exclude = []; set(p); } });
    /* the pulled items: one line each, ticked to pull it */
    const follow = d.follow !== false;
    const picked = follow ? null : (d.items || []);
    const toggleItem = (id) => {
      if (follow) { const ex = (d.exclude || []).slice(); const i = ex.indexOf(id); if (i >= 0) ex.splice(i, 1); else ex.push(id); set({ exclude: ex }); }
      else { const it = (d.items || []).slice(); const i = it.indexOf(id); if (i >= 0) it.splice(i, 1); else it.push(id); set({ items: it }); }
    };
    const setFollow = (on) => {
      const all = res ? res.items.filter((x) => !x.host).map((x) => x.id) : [];
      if (on) set({ follow: true, exclude: all.filter((id) => (d.items || []).indexOf(id) < 0), items: null });
      else set({ follow: false, items: all.filter((id) => (d.exclude || []).indexOf(id) < 0), exclude: [] });
    };
    const marks = (m.kind === 'number' && isThr(bstat)) || m.kind === 'state';
    const many = res ? res.items.some((x) => x.divId !== (res.items[0] || {}).divId) : false;
    const groups = [], byG = {};
    /* orders by quarter; shipments and payments under their order; other work by objective (objectives by division) */
    const grpOf = (it) => om ? (d.each === 'order' ? (ORD_SNAP[d.measure] ? { k: 'q:now', name: 'As of today', sub: '' } : { k: 'q:' + (it.quarter || ''), name: it.quarter ? F.q(it.quarter) : (d.measure === 'paidInTerms' || d.measure === 'invoiced' ? 'Not invoiced yet' : it.units === 0 ? 'Not shipped yet' : 'No date'), sub: '' }) : { k: it.objId, name: it.objName, sub: '' })
      : it.kind === 'objective' ? { k: 'div:' + it.divId, name: divName(D, it.divId), sub: '' } : { k: it.objId, name: it.objName, sub: (many ? divName(D, it.divId) + ', ' : '') + F.q(it.quarter || '') };
    const nameOf = (it) => !om || d.each === 'order' ? it.name + (it.units > 0 && it.day != null ? ', shipped ' + F.day(it.day) : '') : (d.each === 'shipment' ? 'Shipment, ' : 'Payment, ') + (it.day != null ? F.day(it.day) : 'no date');
    (res ? res.items : []).forEach((it) => {
      const gg = grpOf(it);
      let g = byG[gg.k];
      if (!g) { g = byG[gg.k] = { name: gg.name, sub: gg.sub, items: [], key: gg.k }; groups.push(g); }
      const hitText = it.counts && marks && it.hit ? (isThr(bstat) && m.kind === 'number' ? (isAbove(bstat) ? 'over ' : 'under ') + itemVal(m, tNum) : 'counted') : '';
      const on = !it.host && (follow ? !it.hand : picked.indexOf(it.id) >= 0);
      g.items.push({
        id: it.id, name: nameOf(it), k: 'pull-it:' + it.id,
        val: it.counts ? readingText(mB, it) : '—', text: it.counts ? hitText : whyText(it), hasText: it.counts ? !!hitText : true,
        cls: 'pull-it' + (it.counts ? '' : ' out') + (it.hit && marks ? (rowOf(bstat).dir === 'down' ? ' hit bad' : ' hit good') : ''),
        on: on, toggle: () => toggleItem(it.id), canToggle: !it.host,
        cbAria: om ? (on ? 'Leave out ' : 'Count ') + (d.each === 'order' ? nameOf(it) : nameOf(it) + ', ' + it.objName) : (on ? 'Leave out ' : 'Pull ') + it.name
      });
    });
    if (om && d.each === 'order') groups.sort((a, b) => ((a.key === 'q:') - (b.key === 'q:')) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));   // undated last
    const nItems = res ? res.items.length : 0;
    const listHead = !nItems ? 'Nothing matches' : om
      ? F.plural(res.n, shipNoun(res, 1, nounOf), shipNoun(res, 2, nounOf)) + ' counted' + (marks && res ? ', ' + res.k + ' ' + (isThr(bstat) && m.kind === 'number' ? (isAbove(bstat) ? 'over ' : 'under ') + itemVal(m, tNum) : stateWords(m, d.states || [])) : '')
      : F.plural(res.n, noun(d.each, 1), noun(d.each, 2)) + ' pulled' + (marks && res ? ', ' + res.k + (isThr(bstat) && m.kind === 'number' ? (isAbove(bstat) ? ' over ' : ' under ') + itemVal(m, tNum) : ' counted') : '');
    const nHand = follow ? (d.exclude || []).length : 0;
    const word = isGate ? 'target' : 'KPI';
    /* which orders: who counts them, the period, the product */
    const fl = ordFlags(D, sh.data.objId);
    const cntOpts = [];
    if (fl.takes || d.orders === 'taken') cntOpts.push({ v: 'taken', label: 'Taken by this objective' });
    if (fl.delivers || d.orders === 'delivered') cntOpts.push({ v: 'delivered', label: 'Delivered by this objective' });
    cntOpts.push({ v: 'all', label: 'Every order' });
    const oqs = []; if (om) ordDays(D).forEach((day) => { const q = qOf(day); if (oqs.indexOf(q) < 0) oqs.push(q); }); oqs.sort();
    const perOpts = perFirst.concat([{ v: '', label: 'Any time' }])
      .concat(oqs.map((q) => ({ v: q, label: F.q(q) + ' only' })));
    if (om && d.quarter && d.quarter !== 'current' && d.quarter !== 'next' && oqs.indexOf(d.quarter) < 0) perOpts.push({ v: d.quarter, label: F.q(d.quarter) + ' only' });
    const prods = ((D.portfolio && D.portfolio.products) || []).map((x) => ({ v: x.id, label: x.name || x.id }));
    const custOpts = [], procOpts = [];
    if (om && hasOrdersDoc(D)) {
      const seenC = {};
      Object.keys(D.orders.orders).forEach((key) => { const o = D.orders.orders[key]; const c = o && !o.cancelled ? String(o.customer || '').trim() : ''; if (c && !seenC[c.toLowerCase()]) { seenC[c.toLowerCase()] = 1; custOpts.push({ v: c, label: c }); } });
      custOpts.sort((a, b) => (a.label.toLowerCase() < b.label.toLowerCase() ? -1 : 1));
      Object.keys(D.orders.processes || {}).forEach((id) => { const pr = D.orders.processes[id]; if (pr) procOpts.push({ v: id, label: pr.name || id }); });
    }
    if (d.customer && !custOpts.some((x) => x.v.toLowerCase() === String(d.customer).toLowerCase())) custOpts.push({ v: d.customer, label: d.customer });
    if (d.process && !procOpts.some((x) => x.v === d.process)) procOpts.push({ v: d.process, label: d.process });
    if (d.product && !prods.some((x) => x.v === d.product)) prods.push({ v: d.product, label: d.product });
    /* the product-type spec (November 14): a spec measure's type and value; the orders' type and spec value (for a
       spec measure, its lines' value) */
    const kindLab = (k) => (typeof ORD !== 'undefined' && ORD.KIND_WORD && ORD.KIND_WORD[k]) || k;
    /* a row per type: ticked, it is read, with its value; several types read as one, in one unit */
    const curFields = (d.fields || []).filter((f) => f && typeof f === 'object');
    const fieldRows = !sm ? [] : KINDS.map((k) => {
      const raw = curFields.find((f) => f.kind === k) || null, cur = sfs.find((x) => x.kind === k) || null, list = fieldsOf(d.measure, k);
      const onPick = cur ? list.find((x) => sameF(x.f, cur.f)) : null, opts = list.map((x) => ({ v: x.v, label: x.label }));
      if (raw && !onPick) opts.unshift({ v: '', label: (raw.key || raw.calc || 'A value') + ', not in the spec now' });
      /* why its lines don't count (November 15): on other objectives' orders, outside the product, customer or process
         picked, or without the value read */
      const here = lineN[k] || 0, who = whoN[k] || 0, all = allN[k] || 0, sc0 = pl.scope || {};
      const waits = raw && res ? res.items.filter((it) => !it.counts && !it.host && (it.why === 'noSpec' || it.why === 'noQty') && it.field && it.field.kind === k) : [];
      const note = !raw ? '' : who > here ? F.plural(who - here, 'more ' + kindW(k) + ' line', 'more ' + kindW(k) + ' lines') + ' on orders other objectives ' + (sc0.orders === 'taken' ? 'take' : 'deliver') + ': not counted'
        : all > here ? F.plural(all - here, 'more ' + kindW(k) + ' line', 'more ' + kindW(k) + ' lines') + ' outside the product, customer or process picked'
        : waits.length ? F.plural(waits.length, 'line') + ' waiting: ' + lc1(whyText(waits[0])) : '';
      return {
        key: 'pull-type:' + k, on: !!raw, label: kindLab(k) + ' · ' + (lineN[k] ? F.plural(lineN[k], 'line') : 'no lines yet'),
        note: note, hasNote: !!note, noteCls: who > here || all > here ? 'hint pull-tnote tx-warn' : 'hint pull-tnote',
        aria: 'Read ' + kindW(k) + ' lines', selAria: kindLab(k) + ' value',
        toggle: () => {
          const rest = curFields.filter((f) => f.kind !== k);
          if (raw) { set(setFields(Object.assign({}, d), rest)); return; }
          const pick = matchIn(d.measure, k, sf);
          if (!pick) return;
          set(setFields(Object.assign({}, d), KINDS.map((kk) => (kk === k ? pick.f : rest.find((f) => f.kind === kk))).filter(Boolean)));
        },
        sel: { v: onPick ? onPick.v : '', opts: opts,
          on: (e) => {
            const x = list.find((y) => y.v === e.target.value);
            if (!x || (cur && sameF(x.f, cur.f))) return;
            set(setFields(Object.assign({}, d), curFields.map((f) => (f.kind === k ? x.f : f))));
          } }
      };
    });
    /* several types in units of one kind are converted to the first's (November 15); of two kinds, they can't add up */
    const fBad = sfs.length > 1 && sfs.some((x) => typeof ORD === 'undefined' || !ORD.unitFactor || ORD.unitFactor(x.unit, sfs[0].unit) == null);
    const fieldErr = !sm ? '' : !sfs.length ? 'Tick a type to read.' : fBad ? andList(sfs.map((x) => kindLab(x.kind) + ' reads ' + (x.unit || 'a count'))) + ': values from several types add up only in units of one kind.' : '';
    /* what each line reads is said above, under the amount (row 7) */
    /* every objective's orders, when a type read has lines only there (November 15) */
    const widen = sm && (pl.scope || {}).orders !== 'all' && sfs.some((s) => (whoN[s.kind] || 0) > (lineN[s.kind] || 0))
      ? { label: 'Count every objective’s orders', go: () => set({ orders: 'all', exclude: d.follow !== false ? [] : d.exclude }) } : null;
    const fieldHint = !sm ? '' : 'Several types read as one, in one unit.' + (!PROG_MS[d.measure] && sfs.some((x) => x.per === 'unit') ? ' A Total counts every unit: one unit’s value × the units on its line.' : '') + ' A line without it waits.';
    const ordType = { v: d.type || '', opts: [{ v: '', label: 'Any type' }].concat(KINDS.map((k) => ({ v: k, label: kindLab(k) + ' · ' + (kindN[k] ? F.plural(kindN[k], 'order') : 'none yet') }))),
      on: (e) => set({ type: e.target.value, spec: null, exclude: d.follow !== false ? [] : d.exclude }) };
    if (d.type && KINDS.indexOf(d.type) < 0) ordType.opts.push({ v: d.type, label: d.type });
    const specKinds = sm ? sfs.map((x) => x.kind) : d.type ? [d.type] : [];
    const sfl = !KINDS.length || !ORD.specFilters ? [] : [].concat(...specKinds.map((k) => ORD.specFilters(D.portfolio || {}, ordList, k).map((x) => Object.assign({ kind: k }, x))));
    const fv = (x) => x.kind + '|' + x.key + '|' + (x.axis || '') + '|' + String(x.v);
    const tw = (x) => (specKinds.length > 1 ? kindLab(x.kind) + ' · ' : '') + (x.label || x.key);   // several types: "Membrane · Thickness: 12 µm"
    const spOn = d.spec && d.spec.key && specKinds.indexOf(d.spec.kind) >= 0 ? d.spec : null;
    const spOpts = [{ v: '', label: sm ? (specKinds.length === 1 ? 'Any ' + kindW(specKinds[0]) + ' line' : 'Any line') : 'Any spec value' }].concat(sfl.map((x) => ({ v: fv(x), label: tw(x) + ' · ' + F.plural(x.n, 'order') })));
    if (spOn && !sfl.some((x) => fv(x) === fv(spOn))) spOpts.push({ v: fv(spOn), label: tw(spOn) + ' · no orders now' });
    const ordSpec = { v: spOn ? fv(spOn) : '', opts: spOpts,
      on: (e) => {
        const v = e.target.value, x = sfl.find((y) => fv(y) === v), ex = d.follow !== false ? [] : d.exclude;
        if (!v) { set({ spec: null, exclude: ex }); return; }
        if (!x) return;
        const f = Object.assign({}, x);
        delete f.n;
        set({ spec: f, exclude: ex });
      } };
    /* where the readings come from, adding: posted here, pulled from other work (leaders), the orders (key results
       on objectives whose owners or leaders may read them) */
    const toPosted = () => { const back = postedSheet(C, ctx, sh); if (!back) return; const rest = (C.state.sheets || []).slice(0, -1); C.setState({ sheets: rest.concat([back]), menu: '' }); };
    const div0 = sh.data.divId || divOfObj(C, sh.data.objId);
    const mayWork = isLeader(C, div0) && !C.isRo(), mayOrd = !isGate && canOrders(C, sh.data.objId) && hasOrdersDoc(D);
    const carry = (nd) => { const r0 = rowOf(stats[0] || m.stat); if (r0.auto === false && String(r0.name || '').trim()) Object.assign(nd.tg[nd.stats[0]], { name: r0.name, auto: false }); return nd; };
    const srcBtns = [{ label: 'Posted here', on: 'false', pick: toPosted }]
      .concat(mayWork || !om ? [{ label: 'Pulled from other work', on: om ? 'false' : 'true', pick: () => { if (om) set(carry(newDraft(C, div0, isGate ? { each: 'tile', measure: 'finished' } : null))); } }] : [])
      .concat(mayOrd || om ? [{ label: 'From the orders', on: om ? 'true' : 'false', pick: () => { if (!om) set(carry(ordersDraft(C, sh.data.objId, div0))); } }] : []);
    return {
      title: editing ? 'Edit ' + word : 'Add ' + (stats.length > 1 ? word + 's' : word), sub: hostLabel(D, host),
      canPosted: !editing && !!sh.data.back, posted: toPosted, srcBtns: srcBtns,
      tiles: tiles, pulledLine: pulledLine,
      isWork: !om, isOrders: om, measLab: om ? 'Track' : 'Read its', whatHead: om ? 'What to read' : 'What to pull',
      trackGroups: trackGroups, hasAmount: amounts.length > 0, amounts: amounts, hasStage: stages.length > 0, stages: stages,
      hasMeasList: measList.length > 0, measList: measList, measDesc: path && AMOUNTS[path.track] ? m0.desc : '', hasMeasDesc: !!(path && AMOUNTS[path.track]),
      eachSel: eachSel, measures: measures, isState: m.kind === 'state', states: states, showWindow: !om && (m.kind === 'event' || !!m.windowed),
      hasN: om && d.measure === 'agreedIn', n: d.n == null ? '2' : String(d.n), onN: (e) => set({ n: e.target.value }),
      nHint: 'From the PO’s arrival to the agreement, its approval included. Weekends don’t count.',
      ordCounted: sel(d.orders || 'all', cntOpts, 'orders'), ordPeriod: sel(d.quarter == null ? 'current' : d.since && d.quarter === 'current' ? 'since' : d.quarter, perOpts, 'quarter'),
      ordProduct: sel(d.product || '', [{ v: '', label: 'All products' }].concat(prods), 'product'),
      ordCustomer: sel(d.customer || '', [{ v: '', label: 'All customers' }].concat(custOpts), 'customer'),
      ordProcess: sel(d.process || '', [{ v: '', label: 'Any process' }].concat(procOpts), 'process'),
      ordOnly: om && !follow, onOrdOnly: (e) => setFollow(!e.target.checked),
      ordOnlyHint: follow ? 'Left off, new orders that match join on their own.' : 'New orders don’t join. A cancelled order leaves; its history stays.',
      hasField: sm, fieldRows: fieldRows, fieldHint: fieldHint, fieldErr: fieldErr, hasFieldErr: !!fieldErr, widen: widen,
      untyped: untyped ? F.plural(untyped, 'line') + ' on these orders ' + (untyped === 1 ? 'has' : 'have') + ' no type yet, so no type reads ' + (untyped === 1 ? 'it' : 'them') + ': give ' + (untyped === 1 ? 'its' : 'their') + ' product a type in Planning (Edit product).' : '',
      hasOrdType: om && !sm, ordType: ordType, hasOrdSpec: om && specKinds.length > 0, ordSpec: ordSpec,
      ordSpecHint: !specKinds.length ? '' : sm ? 'Only the lines of its type with it count; the other types’, on orders with one.' : 'Only orders with ' + kindA(specKinds[0]) + ' line with it count.',
      hasReq: om && isReqM(d.measure), reqHas: rqs.length > 0 || d.measure === 'reqMet',
      req: { v: d.req ? (d.req.all ? '*all' : d.req.name + '|' + (d.req.part || '')) : '',
        opts: (d.measure === 'reqMet' ? [{ v: '*all', label: 'Every requirement on the order' }] : []).concat(rqs.map((x) => ({ v: x.v, label: x.label }))),
        on: (e) => { const v = e.target.value, i = v.indexOf('|'); set({ req: v === '*all' ? { all: true } : { name: v.slice(0, i), part: v.slice(i + 1) }, exclude: d.follow !== false ? [] : d.exclude }); } },
      reqHint: d.measure === 'reqReading' ? 'Each order is read on the gate that carries its targets, against its own target. One not tested yet waits; one partly read counts its readings so far.' +
        (d.req && (d.req.part === 'A' || d.req.part === 'V') ? ' Total counts every unit shipped: each shipment’s units × one unit’s ' + PART_WORD[d.req.part] + ' (the average of the order’s readings), in the quarter it shipped.' : '')
        : 'Met when the order’s targets for it are met; for every requirement, all of them. One not tested yet waits; one partly read is met or not on its readings so far.',
      noReqText: 'No order has a requirement with a number to read yet.',
      win: { v: d.window, opts: WINDOWS.map((x) => ({ v: x[0], label: x[1] })), on: (e) => set({ window: e.target.value }) },
      statHead: editing ? 'Statistic' : 'Statistics', statChips: statChips,
      statHint: editing ? 'Pick another to change what this ' + word + ' computes.' : 'Each statistic you pick becomes its own ' + word + (isGate ? ' on this gate.' : ' on this key result.'),
      hasThreshold: thrStats.length > 0, threshold: d.threshold == null ? '' : String(d.threshold), onThreshold: (e) => set({ threshold: e.target.value }),
      thresholdUnit: m.unit || '', hasThresholdUnit: !!m.unit, thrHint: thrHint,
      tgHead: stats.length > 1 ? 'Targets' : 'Target', tgRows: tgRows, tgHints: tgRows.filter((x) => x.hint).map((x) => ({ k: 'tgh:' + x.k, text: x.hint })).concat(tgRows.filter((x) => x.unitHint).map((x) => ({ k: 'tgu:' + x.k, text: x.unitHint }))),
      scoreHint: 'At least: the score is the value as a share of the target. At most: at or below the target scores 100; against a target of 0, anything above it scores 0.',
      div: Object.assign(sel(d.div, dc.top, 'div'), { groups: dc.groups }), quarter: sel(d.since && d.quarter === 'current' ? 'since' : d.quarter, qOpts, 'quarter'),
      proj: sel(d.proj, [{ v: '', label: 'Any project' }].concat(inits), 'proj'), owner: sel(d.owner, [{ v: '', label: 'Anyone' }].concat(owners), 'owner'),
      hasProjHint: projSubs.length > 0, projHint: projSubs.length ? 'Takes in the ' + (projSubs.length === 1 ? 'project' : projSubs.length + ' projects') + ' under it: ' + F.list(projSubs.map((i) => i.name)) + '. Its objective score counts ' + (projSubs.length === 1 ? 'it' : 'them') + ' too.' : '',
      hasNarrow: !!nar, narrowLabel: nar ? nar[0] : '', narrow: sel(d.narrow, narOpts, 'narrow'),
      follow: follow, onFollow: (e) => setFollow(!!e.target.checked),
      groups: groups, listHead: listHead, noItems: nItems === 0,
      noItemsText: om ? (sm || d.type ? 'Nothing matches. Widen the period, the product, the customer, the type, the spec value or which orders count.' : 'Nothing matches. Widen the period, the product, the customer or which orders count.') : 'Nothing matches. Widen the division, quarter or project.',
      handOut: follow ? (om ? F.plural(nHand, nounOf(1), nounOf(2)) : F.plural(nHand, 'item')) + ' left out by hand' : (picked.length + (om ? ' ticked; new orders don’t join' : ' picked; new matches wait until they are ticked')), hasHandOut: follow ? nHand > 0 : true,
      save: () => saveBuild(C, ctx, sh, results, m), saveLabel: editing ? 'Save' : 'Add ' + (stats.length > 1 ? stats.length + ' ' + word + 's' : word)
    };
  }
  /* the periods the builder offers first: since its key result began, when it went on with a new objective; the current
     quarter (the objective's own, once that is over); the next one */
  function periodOpts(D, d, objId) {
    const sp = periodOf(D, { quarter: 'current' }, objId), nx = F.q(qNext(sp.now));
    return (d.began ? [{ v: 'since', label: 'Since ' + F.q(d.began) + ', when it began' }] : []).concat([{ v: 'current', label: sp.over ? F.q(sp.now) + ', its quarter' : 'Current (' + F.q(sp.now) + ')' }, { v: 'next', label: 'Next (' + nx + ')' }]);
  }
  /* the workstreams, boards or logic trees the objectives in scope have */
  function narrowOpts(C, d, pl, host, objId) {
    const each = d.each === 'workstream' ? 'workstream' : d.each === 'gate' ? 'workstream' : d.each === 'tile' ? 'tile' : 'tree';
    const scopeKpi = { id: '__narrow__', objectiveId: objId || null, hostType: host.type, hostId: host.id, statistic: 'count',
      pull: Object.assign({}, pl, { each: 'objective', measure: 'score', follow: true, exclude: [], scope: Object.assign({}, pl.scope, { narrow: '' }) }) };
    const r = result(C, scopeKpi, true);
    const ids = r ? r.items.map((x) => x.id) : [];
    const out = [];
    ((C.D.portfolio && C.D.portfolio.objectives) || []).filter((o) => ids.indexOf(o.id) >= 0).forEach((o) => {
      const doc = (C.D.docs || {})[docKeyOf(C.D, o.divisionId)] || {};
      const tail = ', ' + clip(o.statement, 30);
      if (each === 'workstream') (doc.stageGateSets || []).filter((s) => s.objectiveId === o.id && !RD.isCopyId(s.id)).sort((a, b) => (a.order || 0) - (b.order || 0)).forEach((s) => out.push({ v: s.id, label: (s.name || s.id) + tail }));
      else if (each === 'tile') (doc.boards || []).filter((b) => b.objectiveId === o.id && !RD.isCopyId(b.id)).forEach((b) => out.push({ v: b.id, label: (b.name || b.id) + tail }));
      else { const bag = (doc.etbTrees || {})[o.id]; if (bag) RD.etbTreesOf(bag).trees.filter((t) => !t.went).forEach((t) => out.push({ v: o.id + ':' + (t.tid || 't_main'), label: (t.name || t.title || 'Logic tree') + tail })); }
    });
    if (d.narrow && !out.some((x) => x.v === d.narrow)) out.push({ v: d.narrow, label: narrowName(C.D, d.each, d.narrow) });
    return out;
  }
  function saveBuild(C, ctx, sh, results, m) {
    const d = sh.d;
    if (!results.length) { C.sheetErr('Pick a statistic.'); return; }
    for (const x of results) {
      const r = (d.tg || {})[x.stat] || {};
      if (String(r.target == null ? '' : r.target).trim() !== '' && K.num(r.target) == null) { C.sheetErr('Use a number for the ' + statLabel(x.k, m).toLowerCase() + ' target, like 80.'); return; }
    }
    if (m.kind === 'number' && results.some((x) => isThr(x.stat)) && K.num(d.threshold) == null) { C.sheetErr('Use a number for the threshold, like 10.'); return; }
    if (d.follow === false && !(d.items || []).length) { C.sheetErr('Tick at least one item, or let new work join on its own.'); return; }
    if (isOrderEach(d.each) && d.measure === 'agreedIn') { const n = K.num(d.n); if (n == null || n < 0 || Math.round(n) !== n) { C.sheetErr('Use a whole number of working days, like 2.'); return; } }
    if (isOrderEach(d.each) && isReqM(d.measure) && !(d.req && (d.req.all ? d.measure === 'reqMet' : d.req.name))) { C.sheetErr('Pick the requirement to read.'); return; }
    if (isOrderEach(d.each) && SPEC_MS[d.measure]) {
      const sfs = specFieldsOf({ measure: d.measure, fields: d.fields });
      if (!sfs.length || sfs.length !== (d.fields || []).filter((f) => f && typeof f === 'object').length) { C.sheetErr('Pick the value to read.'); return; }
      if (sfs.some((x) => ORD.unitFactor(x.unit, sfs[0].unit) == null)) { C.sheetErr('Values from several types add up only in units of one kind: pick values that are.'); return; }
    }
    const host = sh.data.host, editing = sh.data.kpiId;
    const v = C.viewer ? C.viewer() : null;
    const fieldsOf = (x) => {
      const r = (d.tg || {})[x.stat] || {};
      const name = (r.auto !== false ? '' : String(r.name || '').trim()) || suggestName(m, d, x.stat, x.res);
      return { name: name, targetType: 'statistical', statistic: x.stat, direction: r.dir === 'down' ? 'down' : 'up', target: targetOf(r), unit: x.k.unit || null };
    };
    const word = host.type === 'stageGate' ? 'Target' : 'KPI';
    let gone = false;
    const ok = C.mutate((D) => {
      const doc = D.docs[sh.data.docKey];
      if (!doc) { gone = true; return false; }
      if (!Array.isArray(doc.kpis)) doc.kpis = [];
      const thr = (k, x) => { if (m.kind === 'number' && isThr(x.stat)) k.threshold = K.num(d.threshold); else delete k.threshold; };
      if (editing) {
        const k = doc.kpis.find((x) => x.id === editing);
        if (!k) { gone = true; return false; }
        Object.assign(k, fieldsOf(results[0]), { pull: unitPart(pullOf(d, k.pull), results[0].k.pull) });
        thr(k, results[0]);
        delete k.readCount; delete k.readsFrom; delete k.rangeSpec;
        return;
      }
      results.forEach((x) => {
        const id = RD.allocId('kpi', sh.data.objId, doc.kpis.map((y) => y.id));
        const pl = unitPart(pullOf(d), x.k.pull);
        pl.by = v ? v.email : ''; pl.at = C.now();
        const k = Object.assign({ id: id, objectiveId: sh.data.objId, hostType: host.type, hostId: host.id, groupId: null, isDefiner: true }, fieldsOf(x), { pull: pl });
        thr(k, x);
        doc.kpis.push(k);
      });
    }, { msg: editing ? (host.type === 'stageGate' ? 'Target saved.' : 'KPI saved.') : (results.length > 1 ? results.length + ' ' + word + 's added.' : word + ' added.') });
    if (gone) { C.sheetErr('This ' + word.toLowerCase() + ' was deleted in the meantime. Close this panel.'); return; }
    if (ok === false) return;
    C.closeSheet();
  }

  /* ----------------------------------------------- the KPI target sheet's "Readings" choice */
  function tgSeg(C, ctx, s) {
    if (!s || s.kind !== 'kpi.target' || s.data.editing || s.data.pending || s.data.kpiId) return null;
    const host = s.data.host || {};
    if (host.type !== 'keyResult' && host.type !== 'stageGate') return null;
    const divId = divOfObj(C, s.data.objId) || ctx.divId;
    if (C.isRo()) return null;
    const lead = isLeader(C, divId);
    /* a key result can read the customer orders (Patch 3 of the orders build plan): its objective's owners when it
       takes or delivers them, and its leaders */
    const ords = host.type === 'keyResult' && canOrders(C, s.data.objId) && hasOrdersDoc(C.D);
    if (!lead && !ords) return null;
    const open = (d) => {
      const sheets = (C.state.sheets || []).slice(0, -1);
      if (s.d && String(s.d.name || '').trim()) Object.assign(d.tg[d.stats[0]], { name: s.d.name, auto: false });
      const docKey = s.data.docKey || docKeyOf(C.D, divId);
      C.setState({ sheets: sheets.concat([{ kind: 'pull.build', data: { host: host, docKey: docKey, objId: s.data.objId, divId: divId, back: s }, d: d, d0: JSON.stringify(d), err: '' }]), menu: '' });
    };
    const f = ordFlags(C.D, s.data.objId);
    const workHint = 'Pulled readings come from other work: each matching objective, gate, tile or experiment gives one, and the statistic runs over them. Leads, the CTO and the CEO add them.';
    const ordHint = 'From the orders reads ' + (f.takes ? 'the customer orders this objective takes' : f.delivers ? 'the customer orders this objective delivers' : 'every customer order') +
      ': what the POs bring in, how much of them is made, shipped and delivered, and whether they keep their dates and get paid. Nobody posts readings for it.';
    return {
      hint: lead && ords ? workHint + ' ' + ordHint : lead ? workHint : ordHint,
      hasWork: lead, pick: lead ? () => open(newDraft(C, divId, host.type === 'stageGate' ? { each: 'tile', measure: 'finished' } : null)) : noop,
      hasOrders: ords, pickOrders: ords ? () => open(ordersDraft(C, s.data.objId, divId)) : noop
    };
  }
  function divOfObj(C, objId) {
    const o = ((C.D.portfolio && C.D.portfolio.objectives) || []).find((x) => x.id === objId);
    return o ? o.divisionId : '';
  }
  /* November 10, Patch B (canvas 4.2): a KPI on just the orders ticked on the Orders tab: Add KPI with only them
     ticked, complete and on time to start, any period (the orders were picked by name) */
  function openOrders(C, host, objId, ids) {
    if (!C.guard()) return;
    const divId = divOfObj(C, objId), f = ordFlags(C.D, objId);
    const d = newDraft(C, divId, { each: 'order', measure: 'completeOnTime', orders: f.takes ? 'taken' : f.delivers ? 'delivered' : 'all', product: '', quarter: '', follow: false, items: (ids || []).slice(), exclude: [], n: '2' });
    C[C.sheet() ? 'pushSheet' : 'openSheet']('pull.build', { host: host, docKey: docKeyOf(C.D, divId), objId: objId, divId: divId }, d);
  }
  /* one order's reading in a KPI that reads the orders, for the order's own list of key results that read it */
  function orderWords(k, its) {
    const m = measureFor(k);
    if (!m || !its.length) return null;
    const why = (k.pull && k.pull.why) || {};
    const on = its.filter((it) => it.counts);
    const left = its.find((it) => it.why === 'hand');
    const reason = left ? why[left.ord ? left.ord.id : left.id] || why[left.id] : null;
    const one = on.length === 1 ? on[0] : null;
    let reading = 'Not counted', sub = whyText(its[0]);
    if (left) { reading = 'Left out'; sub = reason && reason.reason ? reason.reason : 'By hand'; }
    else if (one) { reading = readingText(m, one); sub = meaningText(m, one); }
    else if (on.length && SPEC_MS[m.id]) { reading = on.map((it) => readingText(m, it)).join(', '); sub = F.plural(on.length, 'line'); }   // each line of the type
    else if (on.length && on[0].det && on[0].det.units != null) {
      /* a total of an area: the order's shipments, every unit in them */
      const d0 = on[0].det;
      reading = withU(fmt3(on.reduce((a, it) => a + (Number(it.num) || 0), 0)), d0.unit || '');
      sub = F.plural(on.length, 'shipment') + ': ' + unitsText(on.reduce((a, it) => a + (it.det.units || 0), 0), d0.uw) + ' × ' + withU(fmt3(d0.each), d0.unit || '') + ' each';
    }
    else if (on.length) {
      /* several shipments or payments of the order */
      if (m.kind === 'number') reading = itemVal(m, on.reduce((a, it) => a + (Number(it.num) || 0), 0));
      else reading = on.filter((it) => (k.pull.states || m.pick || []).indexOf(it.state) >= 0).length + ' of ' + on.length + ' ' + stateWords(m, k.pull.states && k.pull.states.length ? k.pull.states : m.pick);
      sub = F.plural(on.length, noun(k.pull.each, 1));
    }
    return { label: SPEC_MS[m.id] ? cap(specWhat(k.pull)) : m.label, reading: reading, sub: sub, counts: on.length > 0, left: !!left, reason: reason && reason.reason ? reason.reason : '' };
  }

  return {
    row: row, tgSeg: tgSeg, openEdit: openEdit, reviewNote: reviewNote, isLeader: isLeader,
    isLeaderOfObj: (C, objId) => isLeader(C, divOfObj(C, objId)),
    isOrders: (k) => !!(k && k.pull && isOrderEach(k.pull.each)), canOrders: canOrders,
    result: (C, k) => result(C, k), MEASURES: MEASURES, openOrders: openOrders, orderWords: orderWords,
    _vm: { buildVM: buildVM }
  };
})();

MODS.pull = {
  state: {},
  wide: ['pull.build'],
  vm(C, ctx) {
    const top = C.sheet();
    let build = null, failed = null;
    if (top && top.kind === 'pull.build') {
      try { build = PULL._vm.buildVM(C, ctx, top); } catch (e) {
        console.error('[pull] build failed', e);
        (C._vmErrors || (C._vmErrors = [])).push('pull.build: ' + (e && e.message ? e.message : e));
        build = null;
        /* never a blank sheet: say what stopped it, with a way out */
        failed = { title: top.data && top.data.kpiId ? 'Edit KPI' : 'Add KPI',
          text: 'This sheet couldn’t read the work to pull from (' + String(e && e.message ? e.message : e).slice(0, 160) + '). Nothing was changed. Close it and try again; if it happens again, send this message to whoever looks after the apps.' };
      }
    }
    return { build: build, failed: failed };
  },
  /* the module's public namespace, for scenario tests (C.MODS.pull.api) */
  api: PULL
};
/* an open editor's fields, for what someone else changes while it's open (kit/safe.js) */
SAFE.edit('pull.build', (function () { const x = (l) => [l, () => null], what = x('what it pulls'); return { tg: x('name and target'), threshold: ['threshold'], each: what, measure: what, stats: what, states: what, window: what, div: what, quarter: what, since: what, began: null, proj: what, owner: what,
  narrow: what, follow: what, exclude: what, items: what, orders: what, product: what, customer: what, process: what, req: what, n: what, type: what, spec: what, fields: what }; })());

/* ============================================================================
   Calm kit: customer orders (decided November 9: "Sales & Execution: linking orders", Proposal 2, Patch 1).
   Pure functions over the shared Orders document; no C, no DOM. Every app that shows orders (Sales,
   Execution, My Projects, Planning's Customer orders box) reads the same facts from here, and
   test/orders.js checks them headless.

   The document (broker id "orders", env ORDERS_BIN; additive: repair fills, never drops a field):
     { v: 1, seq: 1043, processes: { <id>: process }, orders: { <id>: order } }
     process  { id, name, order, steps: [step], changedAt, changedBy }
     step     { id, name, team: 'sales' | 'tech', done: DONE kind, due: { from, n, unit, terms },
                approver: null | { kind: 'lead' | 'cto' | 'ceo' | 'person', email }, skipCatalog }
     order    { id, no, customer, customerPo, receivedOn, files: [file], lines: [line], terms (net days),
                shipBy (day or null), firmness: 'need' | 'want' | 'tentative' | 'asap' (as soon as possible:
                no date asked; technical proposes the earliest), requirements: [req],
                salesObjectiveId, deliveringObjectiveId, processId, processName, steps: [step + state],
                agreement, pastAgreements: [], shipments: [], acceptance, invoice, payments: [],
                cancelled, createdAt, createdBy, changedAt, changedBy, history: [] }
     req      { id, type, name, …its target fields, lineIds }: lineIds names the lines it applies to (one, several);
              without it, every line (November 9: matched dimensions on every line, a composition per line). A
              dimension (type 'dim') is one size (its values on the requirement) or, with shape 'lw' or 'lwt', a
              length and width (and thickness), each with its own values and unit in axes { L, W, T }; spec says
              how all of them are given ('tol' nominal ± tol, 'max' or 'min' a limit, 'minmax' lo and hi)
              (November 10). With sizes, calc ticks what is also checked from them, { A: unit, V: unit }: A the
              area (L × W), V the volume (L × W × T), each in a unit of length squared or cubed ('' the
              length's own), both worked out from the sizes (November 12)
     line     { id, productId, modelId, desc, qty, unit, unitPrice, custom, note }: a catalog product (and model),
              or a custom item (custom: true, named in desc), such as a made-to-order item not in the catalog
              (November 9); note is any context for that line. A line with neither, only desc, is an older
              "other item".
   What's ordered (November 13, canvas row 5; additive, nothing here is required):
     product.kind (Planning) and line.kind   'membrane' | 'ccm' | 'uccm' | 'mea' | 'stack' | 'system' (KINDS): the
              type of what a line is; a line keeps the type it was added with, else its model's, else its product's
     product.kind 'bymodel' and model.kind (December 7): a product whose type varies by model; each model carries
              one of KINDS (Planning, Edit model), read only while its product's type varies by model
     line.spec  { <DIMS key>: { L, W, H, T, M, tol } }: the dimensions it is ordered in, in the type's terms (a
              sample's size, a CCM's membrane and active areas, a frame, a stack's envelope, a system's footprint)
     line.made  { names, count, proc: { <PROC key>: value }, dims: { <DIMS key>: sizes }, notes, at, by }: the
              technical update, what was made (the order sheet kept today: nomenclature, number made, blade
              height, dimensions as made, notes on sample details); + build, tapes, units, noteFrom (December 2):
              how the line was made and each unit's tapes and loadings, written into its notes (buildLines)
     order    + ref (the PO number, TAM-MEM-1052: the customer's code, the first line's type code, the number;
              fixed once given), contact { name } (point of contact), shipTo { address, country }, notes (order
              notes), customerReqs (the customer's requirements, in their words), made { finishedOn, at, by }
     shipment + exporterRef; acceptance + condition ('good' | 'damaged'), indicators ('ok' | 'tripped'),
              verdict ('accepts' | 'notes' | 'rejects': a rejection leaves Delivered open), note; its name is
              who received it
     doc.numbering { customers: { <customer, lower case>: { name, code } }, types: { <kind>: code } }: customer
              codes, set on a customer's first numbered order; type codes when changed from MEM, CCM, UCC,
              MEA, STK, SYS. One counter (seq) numbers every order (decided November 13).
     order.serials, numbering.customers[key].sn   serial numbers (November 19): an order added from then on names
              each unit CT-1, CT-2 … from its customer's count (sn, the highest given), in line.made.names;
              numbering.snOlder { at, by, orders, units }: older orders not shipped named from Settings (December 1)
   Every list holds records with ids, so kit/merge.js merges two editors' changes record by record;
   ORD.merge adds the one rule it can't know: two orders added at once get different numbers.

   A step's state is worked out from the order wherever the order already says it (an answer, the
   shipments, the acceptance, the invoice, the payments); only a step done by hand (Built and tested,
   Picked and packed) or skipped stores it. Dates: day numbers since 2020-01-01; working days are
   Monday to Friday, no holidays.
   ========================================================================== */
const ORD = (function () {
  const FIRMNESS = ['need', 'want', 'tentative', 'asap'];
  const FIRM_WORD = { need: 'Need', want: 'Want', tentative: 'Tentative', asap: 'ASAP' };
  const TEAM_WORD = { sales: 'Sales', tech: 'Technical' };
  /* what marks a step done */
  const DONE = {
    added: 'The order is added',
    answer: 'An answer is recorded',
    manual: 'Marked by hand, with a report',
    shipped: 'Shipments cover every line',
    accepted: 'Customer acceptance is recorded',
    invoiced: 'An invoice is recorded',
    paid: 'Payments cover the invoice'
  };
  const DONE_KINDS = ['added', 'answer', 'manual', 'shipped', 'accepted', 'invoiced', 'paid'];
  /* when a step is due: counted from the PO, the ship date, the delivery or the invoice */
  const DUE_FROM = ['po', 'ship', 'delivery', 'invoice'];
  const REQ_TYPES = [
    ['kpi', 'KPI', 'A measured value with a target, like a key result’s KPI'],
    ['dim', 'Dimension', 'A size, or a length and width (and thickness), with a tolerance or a limit'],
    ['samples', 'Sample count', 'How many samples are tested, and whether they ship'],
    ['passfail', 'Pass or fail', 'A check that passes or fails, such as a leak test'],
    ['doc', 'Document', 'A file the customer needs, such as a test report']
  ];
  const APPROVERS = [
    ['', 'No separate approval', 'The owners’ answer is final'],
    ['lead', 'Lead of the delivering division', 'Whoever leads it at the time'],
    ['cto', 'The CTO', ''],
    ['ceo', 'The CEO', ''],
    ['person', 'A named person', 'Anyone in the roster']
  ];
  const EPOCH_DOW = 3;   // 2020-01-01, day 0, was a Wednesday

  function rec(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function low(s) { return String(s || '').trim().toLowerCase(); }

  /* ------------------------------------------------------------ working days */
  function dow(day) { return (((day % 7) + 7) % 7 + EPOCH_DOW) % 7; }   // 0 Sunday … 6 Saturday
  function isWd(day) { const w = dow(day); return w !== 0 && w !== 6; }
  /* n working days after (n < 0: before) a day; 0 leaves it where it is */
  function addWd(day, n) {
    if (num(day) == null) return null;
    n = Math.round(Number(n) || 0);
    let d = day, left = Math.abs(n);
    const s = n < 0 ? -1 : 1;
    while (left > 0) { d += s; if (isWd(d)) left--; }
    return d;
  }
  /* working days from a to b: positive when b is later (b counted, a not) */
  function wdBetween(a, b) {
    if (num(a) == null || num(b) == null) return null;
    if (a === b) return 0;
    const s = b > a ? 1 : -1;
    let n = 0;
    for (let d = a, guard = 0; d !== b && guard < 20000; guard++) { d += s; if (isWd(d)) n += s; }
    return n;
  }

  /* ------------------------------------------------------------ the document */
  function stepDefs() {
    const po = { id: 'po', name: 'PO received', team: 'sales', done: 'added', due: { from: 'po', n: 0, unit: 'wd' }, approver: null };
    const agree = { id: 'agree', name: 'Technical agreement', team: 'tech', done: 'answer', due: { from: 'po', n: 2, unit: 'wd' }, approver: null };
    const ship = { id: 'ship', name: 'Shipped', team: 'tech', done: 'shipped', due: { from: 'ship', n: 0, unit: 'wd' }, approver: null };
    const deliver = { id: 'deliver', name: 'Delivered', team: 'sales', done: 'accepted', due: { from: 'ship', n: 5, unit: 'd' }, approver: null };
    const invoice = { id: 'invoice', name: 'Invoiced', team: 'sales', done: 'invoiced', due: { from: 'delivery', n: 0, unit: 'd' }, approver: null };
    const pay = { id: 'pay', name: 'Paid', team: 'sales', done: 'paid', due: { from: 'invoice', n: 0, unit: 'd', terms: true }, approver: null };
    /* a system's own steps (Patch 3, board 5.6): built, factory acceptance (it carries the requirements), received at
       site, installed and site acceptance; technical marks them by hand but the receipt, Sales' delivery */
    const built = { id: 'build', name: 'Built', team: 'tech', done: 'manual', due: { from: 'ship', n: -10, unit: 'wd' }, approver: null };
    const fat = { id: 'fat', name: 'Factory acceptance', team: 'tech', done: 'manual', due: { from: 'ship', n: -5, unit: 'wd' }, approver: null, carries: true, doneLabel: 'Factory acceptance passed' };
    const site = Object.assign({}, deliver, { name: 'Received at site', doneLabel: 'Date received at site' });
    const install = { id: 'install', name: 'Installed', team: 'tech', done: 'manual', due: { from: 'delivery', n: 7, unit: 'wd' }, approver: null, doneLabel: 'Installed' };
    const sat = { id: 'sat', name: 'Site acceptance', team: 'tech', done: 'manual', due: { from: 'delivery', n: 12, unit: 'wd' }, approver: null, doneLabel: 'Site acceptance passed' };
    return { po: po, agree: agree, ship: ship, deliver: deliver, invoice: invoice, pay: pay, built: built, fat: fat, site: site, install: install, sat: sat };
  }
  /* the two processes a new document starts with (board 2.2) */
  function defaultProcesses() {
    const s = stepDefs();
    return {
      'built-to-order': { id: 'built-to-order', name: 'Built to order', order: 1, steps: clone([
        s.po, s.agree,
        { id: 'build', name: 'Built and tested', team: 'tech', done: 'manual', due: { from: 'ship', n: -5, unit: 'wd' }, approver: null },
        s.ship, s.deliver, s.invoice, s.pay]), changedAt: null, changedBy: '' },
      'from-stock': { id: 'from-stock', name: 'From stock', order: 2, steps: clone([
        s.po, Object.assign({}, s.agree, { skipCatalog: true }),
        { id: 'pick', name: 'Picked and packed', team: 'tech', done: 'manual', due: { from: 'ship', n: -1, unit: 'wd' }, approver: null },
        s.ship, s.deliver, s.invoice, s.pay]), changedAt: null, changedBy: '' },
      /* Patch 3 (board 5.6): no Invoiced step; each milestone of its payment schedule is its own invoice, and Paid is
         done once all are paid. New orders on it start with its schedule (pay) */
      'system': { id: 'system', name: 'System with site acceptance', order: 3, steps: clone([
        s.po, s.agree, s.built, s.fat, s.ship, s.site, s.install, s.sat, s.pay]),
        pay: [{ id: 'm-po', share: 30, at: 'po' }, { id: 'm-ship', share: 60, at: 'ship' }, { id: 'm-sat', share: 10, at: 'sat' }], changedAt: null, changedBy: '' }
    };
  }
  function blank() { return { v: 1, seq: 1000, processes: defaultProcesses(), orders: {}, seeded: { system: true } }; }
  /* load-time clean-up: fill what is missing, keep every field it doesn't know (never a whitelist) */
  function repair(doc) {
    if (!rec(doc)) return doc;
    if (num(doc.v) == null) doc.v = 1;
    if (!rec(doc.processes)) doc.processes = defaultProcesses();   // only a document that never had them
    /* the System process (Patch 3) joins a document that has never had it, once: deleted later, it stays deleted */
    if (!rec(doc.seeded)) doc.seeded = {};
    if (!doc.seeded.system) { if (!rec(doc.processes.system)) doc.processes.system = defaultProcesses().system; doc.seeded.system = true; }
    if (!rec(doc.orders)) doc.orders = {};
    let top = 1000;
    Object.keys(doc.processes).forEach((id) => {
      const p = doc.processes[id];
      if (!rec(p)) { delete doc.processes[id]; return; }
      if (!p.id) p.id = id;
      if (!Array.isArray(p.steps)) p.steps = [];
      p.steps = p.steps.filter(rec);
      p.steps.forEach(repairStep);
    });
    Object.keys(doc.orders).forEach((id) => {
      const o = doc.orders[id];
      if (!rec(o)) { delete doc.orders[id]; return; }
      if (!o.id) o.id = id;
      ['files', 'lines', 'requirements', 'steps', 'shipments', 'payments', 'history', 'pastAgreements'].forEach((k) => { if (!Array.isArray(o[k])) o[k] = []; });
      o.steps.forEach(repairStep);
      if (FIRMNESS.indexOf(o.firmness) < 0) o.firmness = o.shipBy != null ? 'need' : 'tentative';
      if (num(o.no) != null && o.no > top) top = o.no;
    });
    if (num(doc.seq) == null || doc.seq < top) doc.seq = top;
    /* by customer (November 19): a customer's count is at least the highest number its orders hold */
    const nb = perCustomer(doc) && rec(doc.numbering.customers) ? doc.numbering.customers : null;
    if (nb) Object.keys(doc.orders).forEach((id) => { const o = doc.orders[id], k = custKey(o.customer); if (num(o.cno) != null && rec(nb[k]) && !(num(nb[k].seq) >= o.cno)) nb[k].seq = o.cno; });
    return doc;
  }
  function repairStep(s) {
    if (TEAM_WORD[s.team] == null) s.team = 'tech';
    if (DONE_KINDS.indexOf(s.done) < 0) s.done = 'manual';
    if (!rec(s.due)) s.due = { from: 'po', n: 0, unit: 'wd' };
    if (DUE_FROM.indexOf(s.due.from) < 0) s.due.from = 'po';
    if (s.due.unit !== 'd') s.due.unit = 'wd';
    if (num(s.due.n) == null) s.due.n = 0;
    if (s.approver !== null && !rec(s.approver)) s.approver = null;
    if (s.approver === undefined) s.approver = null;
  }
  function processList(doc) {
    const ps = rec(doc) && rec(doc.processes) ? doc.processes : {};
    return Object.keys(ps).map((k) => ps[k]).filter(rec).sort((a, b) => (num(a.order) == null ? 1e9 : a.order) - (num(b.order) == null ? 1e9 : b.order) || String(a.name).localeCompare(String(b.name)));
  }
  function orderList(doc) {
    const os = rec(doc) && rec(doc.orders) ? doc.orders : {};
    return Object.keys(os).map((k) => os[k]).filter(rec).sort((a, b) => (num(b.no) || 0) - (num(a.no) || 0));
  }
  /* a fresh id that is not in use (orders, lines, history entries …) */
  let SEQ = 0;
  function newId(prefix, taken) {
    for (let i = 0; i < 50; i++) {
      SEQ = (SEQ + 1) % 1679616;
      const id = prefix + '-' + Date.now().toString(36).slice(-5) + SEQ.toString(36) + Math.floor(Math.random() * 1296).toString(36);
      if (!taken || !taken[id]) return id;
    }
    return prefix + '-' + Math.random().toString(36).slice(2, 10);
  }
  /* the PO number: TAM-MEM-1052 once given, else today's PO-1052 */
  function label(o) { return o && typeof o.ref === 'string' && o.ref ? o.ref : o && num(o.no) != null ? 'PO-' + o.no : 'New order'; }
  function nextNo(doc) { return Math.max(1000, num(doc && doc.seq) || 1000) + 1; }

  /* ------------------------------------------------------------ what's ordered and PO numbers (November 13, canvas row 5) */
  /* [kind, word, type code, unit, one item] */
  const KINDS = [
    ['membrane', 'Membrane', 'MEM', 'samples', 'sample'],
    ['ccm', 'CCM', 'CCM', 'pieces', 'CCM'],
    ['uccm', 'Unitized CCM', 'UCC', 'pieces', 'unitized CCM'],
    ['mea', 'MEA', 'MEA', 'pieces', 'MEA'],
    ['stack', 'Stack', 'STK', 'stacks', 'stack'],
    ['system', 'System', 'SYS', 'systems', 'system']
  ];
  const KIND_WORD = {}, KIND_CODE = {}, KIND_UNIT = {};
  KINDS.forEach((k) => { KIND_WORD[k[0]] = k[1]; KIND_CODE[k[0]] = k[2]; KIND_UNIT[k[0]] = k[3]; });
  /* Add order's five cards: a unitized CCM and an MEA share one, with a build choice (decided November 13) */
  const CARDS = [
    ['membrane', 'Membrane', 'Samples cut to size, or roll goods', ['membrane']],
    ['ccm', 'CCM', 'Catalyst-coated membrane, by the piece', ['ccm']],
    ['framed', 'Unitized CCM or MEA', 'The CCM in a frame, or framed with diffusion layers', ['uccm', 'mea']],
    ['stack', 'Stack', 'Rated, built and factory tested', ['stack']],
    ['system', 'System', 'A skid installed and commissioned on site', ['system']]
  ];
  function isKind(k) { return typeof k === 'string' && KIND_WORD.hasOwnProperty(k); }
  function cardOf(kind) { const c = CARDS.find((x) => x[3].indexOf(kind) >= 0); return c ? c[0] : ''; }
  function productKind(P, productId) { const p = productId ? arr(P && P.products).find((x) => x.id === productId) : null; return p && isKind(p.kind) ? p.kind : ''; }
  /* Product types by model (December 7): a product has one type, or its type varies by model (product.kind
     'bymodel') and each of its models carries one (model.kind). A model of a one-type product has its product's
     type and can't override it; its own is kept, unused, while the product has one type (and counts again if the
     product's type varies by model again). */
  const BY_MODEL = 'bymodel';
  function productRec(P, id) { return id ? arr(P && P.products).find((x) => rec(x) && x.id === id) || null : null; }
  function modelRec(P, id) { return id ? arr(P && P.models).find((x) => rec(x) && x.id === id) || null : null; }
  function isByModel(P, productId) { const p = productRec(P, productId); return !!p && p.kind === BY_MODEL; }
  /* a model's type: its own when its product's type varies by model, else its product's; '' with none */
  function modelKind(P, modelId) {
    const m = modelRec(P, modelId);
    if (!m) return '';
    return isByModel(P, m.productId) ? (isKind(m.kind) ? m.kind : '') : productKind(P, m.productId);
  }
  /* a product's models, in their order (blank last), as Structure lists them */
  function modelsOf(P, productId) {
    const o = (m) => (num(m.order) == null ? 1e9 : m.order);
    return arr(P && P.models).map((m, i) => ({ m: m, i: i })).filter((x) => rec(x.m) && x.m.productId === productId)
      .sort((a, b) => o(a.m) - o(b.m) || a.i - b.i).map((x) => x.m);
  }
  /* the types a product is ordered as: its one type, or its models' types in their order */
  function productKinds(P, productId) {
    if (!isByModel(P, productId)) { const k = productKind(P, productId); return k ? [k] : []; }
    const out = [];
    modelsOf(P, productId).forEach((m) => { if (isKind(m.kind) && out.indexOf(m.kind) < 0) out.push(m.kind); });
    return out;
  }
  /* is a product listed on a card of these types (Add order's line 1)? One of its types is on it, or it has one with
     no type yet: a product with no type, or a model with none (offered on every card, like such a product) */
  function offeredFor(P, productId, kinds) {
    const ks = arr(kinds);
    if (!isByModel(P, productId)) { const k = productKind(P, productId); return !k || ks.indexOf(k) >= 0; }
    const ms = modelsOf(P, productId);
    return !ms.length || ms.some((m) => !isKind(m.kind) || ks.indexOf(m.kind) >= 0);
  }
  /* "Membrane", "Varies by model: Membrane, CCM and MEA", "No type yet" */
  function productTypeText(P, productId) {
    if (isByModel(P, productId)) { const ks = productKinds(P, productId).map((k) => KIND_WORD[k]); return 'Varies by model' + (ks.length ? ': ' + listWords(ks) : ''); }
    const k = productKind(P, productId);
    return k ? KIND_WORD[k] : 'No type yet';
  }
  function listWords(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  /* a line's type: the one it was added with, else its model's, else its product's (an older line), else none */
  function lineKind(P, l) { return !l ? '' : isKind(l.kind) ? l.kind : (l.modelId ? modelKind(P, l.modelId) : '') || productKind(P, l.productId); }
  /* the type a line takes from what it names: its model's, else its one-type product's ('' for a product whose type
     varies by model and no model: the line keeps the type picked for it) */
  function namedKind(P, productId, modelId) { return (modelId ? modelKind(P, modelId) : '') || productKind(P, productId); }
  /* the type an order line is saved with (Add order and Change order): a custom item's own, else the one picked on
     the order (dk, the card); a product whose type varies by model: the type it was placed as, else its model's,
     else dk, so a placed line keeps its type through Change order until its model is picked again; any other
     product: its type, else the line's own, else dk */
  function draftKind(P, l, dk) {
    if (!rec(l)) return '';
    const own = isKind(l.kind) ? l.kind : '', d = isKind(dk) ? dk : '';
    if (l.custom) return own || d;
    const named = namedKind(P, l.productId, l.modelId);
    return (isByModel(P, l.productId) ? own || named : named || own) || d;
  }
  /* an order's type: its first line with one (a stack with spare MEAs is a stack order) */
  function orderKind(P, o) { const ls = arr(o && o.lines); for (let i = 0; i < ls.length; i++) { const k = lineKind(P, ls[i]); if (k) return k; } return ''; }
  function orderKinds(P, o) { const out = []; arr(o && o.lines).forEach((l) => { const k = lineKind(P, l); if (k && out.indexOf(k) < 0) out.push(k); }); return out; }

  /* the dimensions a line is ordered in, by type: the order sheet's Dimensions, in each type's terms (board 5.8);
     made: what the technical update records them as */
  const AXIS_WORD = { L: 'Length', W: 'Width', H: 'Height', T: 'Thickness', M: 'Weight' };
  const FRAMED_DIMS = [
    { key: 'frame', label: 'Frame outer size', axes: ['L', 'W'], tol: true, unit: 'mm', made: 'Frame as made' },
    { key: 'window', label: 'Frame window', axes: ['L', 'W'], unit: 'mm' },
    { key: 'thick', label: 'Thickness', axes: ['T'], tol: true, unit: 'mm', made: 'Thickness as made' }
  ];
  const DIMS = {
    membrane: [{ key: 'size', label: 'Dimensions of each sample', axes: ['L', 'W'], tol: true, unit: 'mm', area: true, made: 'Dimensions as made' }],
    ccm: [
      { key: 'membrane', label: 'Membrane area', axes: ['L', 'W'], tol: true, unit: 'mm', area: true, made: 'Membrane area as made' },
      { key: 'active', label: 'Active area', axes: ['L', 'W'], tol: true, unit: 'mm', area: true, made: 'Active area as made' }
    ],
    uccm: FRAMED_DIMS, mea: FRAMED_DIMS,
    stack: [
      { key: 'height', label: 'Height', axes: ['H'], tol: true, unit: 'mm', made: 'Height as built' },
      { key: 'footprint', label: 'Footprint', axes: ['L', 'W'], unit: 'mm' },
      { key: 'weight', label: 'Weight', axes: ['M'], unit: 'kg', made: 'Weight as built' }
    ],
    system: [
      { key: 'footprint', label: 'Footprint', axes: ['L', 'W'], unit: 'm', made: 'Footprint as built' },
      { key: 'weight', label: 'Shipping weight', axes: ['M'], unit: 't', made: 'Shipping weight as built' }
    ]
  };
  function dimsOf(kind) { return DIMS[kind] || []; }
  /* "150 × 150 ± 1 mm", "820 ± 3 mm", "1,400 kg"; '' with no size given (madeAs: without the tolerance) */
  function dimText(f, v, madeAs) {
    if (!f || !rec(v)) return '';
    const vals = f.axes.map((a) => num(v[a]));
    if (vals.every((x) => x == null)) return '';
    return vals.map((x) => (x == null ? '?' : groupNum(x))).join(' \u00d7 ') + (!madeAs && f.tol && num(v.tol) != null ? ' \u00b1 ' + groupNum(v.tol) : '') + ' ' + f.unit;
  }
  /* an area worked out from a length and width in mm: cm² each */
  function dimArea(f, v) { if (!f || !f.area || !rec(v)) return null; const L = num(v.L), W = num(v.W); return L != null && W != null ? cleanNum(L * W / 100) : null; }
  /* a line's dimensions in words: "150 × 150 ± 1 mm"; "Membrane area 100 × 100 ± 1 mm, active area 70.7 × 70.7 ± 0.5 mm" */
  function specWords(P, l) {
    const fs = dimsOf(lineKind(P, l)), sp = rec(l && l.spec) ? l.spec : {};
    const parts = fs.map((f) => { const t = dimText(f, sp[f.key]); return t ? (fs.length > 1 ? f.label + ' ' + t : t) : ''; }).filter(Boolean);
    return parts.map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t)).join(', ');
  }
  /* what a sizes record is missing or has wrong: '' when it is fine or empty */
  function sizesProblem(f, v) {
    if (!rec(v)) return '';
    const given = f.axes.filter((a) => v[a] != null && v[a] !== '');
    if (!given.length && (v.tol == null || v.tol === '')) return '';
    for (const a of f.axes) {
      if (f.any ? num(v[a]) == null : !(num(v[a]) > 0)) return a === 'V' ? f.label + ' must be a number' + (f.any ? '.' : ' above 0.') : f.label + ' needs its ' + (AXIS_WORD[a] || a).toLowerCase() + ', a number above 0.';
    }
    if (f.tol && v.tol != null && v.tol !== '' && (num(v.tol) == null || num(v.tol) < 0)) return f.label + '’s tolerance must be a number.';
    return '';
  }

  /* the technical update, by type (board 5.8): its words, and the process record kept in place of the blade height */
  const MADE = {
    membrane: { what: 'Samples made', names: 'Sample nomenclature', count: 'Number of samples made', done: 'Samples finished', notes: 'Production notes', fromRef: true },
    ccm: { what: 'CCMs made', names: 'CCM nomenclature', count: 'Number of CCMs made', done: 'CCMs finished', notes: 'Production notes', fromRef: true },
    uccm: { what: 'Unitized CCMs made', names: 'Unitized CCM serial numbers', count: 'Number of unitized CCMs made', done: 'Unitized CCMs finished', notes: 'Production notes', fromRef: true },
    mea: { what: 'MEAs made', names: 'MEA serial numbers', count: 'Number of MEAs made', done: 'MEAs finished', notes: 'Production notes', fromRef: true },
    stack: { what: 'Stacks built', names: 'Stack serial numbers', count: 'Number of stacks built', done: 'Factory test passed', notes: 'Notes on the build', fromRef: false },
    system: { what: 'Systems built', names: 'Serial numbers', count: 'Number of systems built', done: 'Factory acceptance passed', notes: 'Notes on the build', fromRef: false },
    '': { what: 'Made', names: 'Serial numbers or names', count: 'Number made', done: 'Finished', notes: 'Notes', fromRef: false }
  };
  /* the notes' names before the inputs wrote them (December 2), still read by Import CSV */
  const NOTES_WAS = ['notes on sample details', 'notes on the ccms', 'notes on the unitized ccms', 'notes on the meas'];
  const FRAMED_PROC = [['lamination', 'Frame lamination', 'text'], ['press', 'Bonding press', 'text']];
  const PROC = {
    membrane: [['blade', 'Total blade height, mil', 'num']],
    ccm: [['coating', 'Coating', 'text', 'old'], ['press', 'Transfer press', 'text', 'old'], ['bladeA', 'Anode blade height, mil', 'num', 'old'], ['bladeC', 'Cathode blade height, mil', 'num', 'old']],   // read only from December 2 (N-3)
    uccm: FRAMED_PROC, mea: FRAMED_PROC,
    stack: [['cells', 'Cells per stack, as built', 'num'], ['compression', 'Compression', 'text']],
    system: [['software', 'Control software', 'text'], ['stacks', 'Stacks fitted', 'text']],
    '': [['record', 'Process record', 'text']]
  };
  function madeWords(kind) { return MADE[kind] || MADE['']; }
  function procOf(kind) { return PROC[kind] || PROC['']; }
  /* names from the PO number, one per item: "TAM-MEM-1052-01 to -10" */
  function nameRange(base, from, n) {
    if (!base || !(n > 0)) return '';
    const w = Math.max(2, String(from + n - 1).length);
    const p = (x) => { let s = String(x); while (s.length < w) s = '0' + s; return s; };
    return n === 1 ? base + '-' + p(from) : base + '-' + p(from) + ' to -' + p(from + n - 1);
  }
  /* what was made, kept with its date (November 14, row 7): line.made.log [{ on, count }], an entry each time a technical
     update changes the count, dated by its finished date when it has one, else the day it's posted; a record from before
     the log counts as of the order's finished date, else the day it was recorded. In date order; as rdcore's ordMadeLog. */
  function madeLog(o, l) {
    const m = l && rec(l.made) ? l.made : null, out = [];
    if (!m) return out;
    if (Array.isArray(m.log)) m.log.forEach((e) => { if (rec(e) && num(e.on) != null && num(e.count) != null) out.push({ on: e.on, count: e.count }); });
    if (!out.length && num(m.count) != null) {
      const on = o && rec(o.made) && num(o.made.finishedOn) != null ? o.made.finishedOn : num(m.at) != null ? Math.floor((m.at - Date.UTC(2020, 0, 1)) / 86400000) : null;
      if (on != null) out.push({ on: on, count: m.count });
    }
    return out.sort((a, b) => a.on - b.on);
  }
  /* the log as saved: the one there (or begun from the record before it), and the new count when it changed, dated by the
     finished date or today; a count cleared logs none made */
  function madeLogNext(o, l, count, on) {
    const log = madeLog(o, l), m = l && rec(l.made) ? l.made : null;
    const was = m && num(m.count) != null ? m.count : log.length ? log[log.length - 1].count : null, now = num(count) != null ? count : was != null && was !== 0 ? 0 : null;
    if (now != null && now !== was && num(on) != null) log.push({ on: on, count: now });
    return log;
  }
  /* the names each line's items take from the PO number (samples, CCMs, MEAs), counting on from line to line; '' for
     stacks and systems (their own serial series) and before the order has a PO number in the new format */
  function madeNames(P, o) {
    const out = {};
    let at = 1;
    if (o && o.serials) { arr(o.lines).forEach((l) => { if (l) out[l.id] = ''; }); return out; }   // named when added (November 19)
    arr(o && o.lines).forEach((l) => {
      const n = Math.round(num(l && l.made && l.made.count) != null ? l.made.count : num(l && l.qty) || 0);
      if (madeWords(lineKind(P, l)).fromRef && o.ref && n > 0) { out[l.id] = nameRange(o.ref, at, n); at += n; } else out[l.id] = '';
    });
    return out;
  }

  /* ------------------------------------------------------------ serial numbers (November 19)
     Asked (Corey, November 19): "Autogenerate serial numbers or names. They should be CT-1, CT-2, CT-3, etc for each
     customer and auto generated based on quantity on the orders. I want them to be editable after generation in case
     technical has any need for renaming." and, in Ship Out Samples, "CT-x thru CT-y" for any continuous group of
     numbers. Decided: the letters CT for every customer, each counting its own (CT-1 repeats across customers; the PO
     number tells them apart); orders saved before keep what they have. An order added from then on (o.serials) names
     each unit of its lines from its customer's count, numbering.customers[key].sn: the highest given, never given out
     twice (one dropped or deleted included), and past any CT name the customer's orders hold. A line sold by area,
     length or weight takes none, roll goods one a roll. The names are line.made.names, technical's to rename: kept as
     typed, "CT-1 thru CT-10" read as each of the ten, and shown with each run that way (snShow). They follow the order
     (snFollow): a new line is named, more units take the customer's next names and fewer drop the last ones (when the
     line has a name per unit), and another customer gives its CT names that customer's next. */
  const SN_PRE = 'CT-', SN_MAX = 20000;
  function snPad(n, w) { let s = String(n); while (s.length < w) s = '0' + s; return s; }
  /* a line's names, one per unit: commas, semicolons or lines between them; a run, "CT-1 thru CT-10" (through, to,
     or "CT-1 thru 10"), read as each of it. null past SN_MAX names */
  function snItems(text) {
    const out = [], parts = String(text == null ? '' : text).split(/[,;\n]/);
    for (let i = 0; i < parts.length; i++) {
      const t = parts[i].trim().replace(/\s+/g, ' ');
      if (!t) continue;
      const r = /^(.*?)(\d{1,9}) (?:thru|through|to) (.*?)(\d{1,9})$/i.exec(t);
      const a = r ? Number(r[2]) : 0, b = r ? Number(r[4]) : 0;
      if (r && (r[3] === '' || low(r[3]) === low(r[1])) && b > a) {
        if (out.length + b - a + 1 > SN_MAX) return null;
        const w = r[2].length > 1 && r[2][0] === '0' ? r[2].length : 0;
        for (let n = a; n <= b; n++) out.push(r[1] + snPad(n, w));
        continue;
      }
      if (out.length >= SN_MAX) return null;
      out.push(t);
    }
    return out;
  }
  /* names in a line: each run of two or more numbers in a row as "CT-1 thru CT-10", the rest as they are */
  function snText(items) {
    const out = [];
    let run = null;
    const flush = () => { if (run) out.push(run.n === 1 ? run.first : run.first + ' thru ' + run.last); run = null; };
    arr(items).forEach((x) => {
      const t = String(x == null ? '' : x).trim(), m = /^(.*?)(\d{1,9})$/.exec(t);
      if (!t) return;
      if (m && run && m[1] === run.p && Number(m[2]) === run.b + 1 && snPad(Number(m[2]), run.w) === m[2]) { run.b++; run.n++; run.last = t; return; }
      flush();
      if (m) run = { p: m[1], b: Number(m[2]), w: m[2].length > 1 && m[2][0] === '0' ? m[2].length : 0, n: 1, first: t, last: t };
      else out.push(t);
    });
    flush();
    return out.join(', ');
  }
  /* names as shown: each run as CT-1 thru CT-10 ('' for none; past SN_MAX, as they are) */
  function snShow(text) {
    const t = String(text == null ? '' : text).trim(), items = t ? snItems(t) : [];
    return items ? snText(items) : t;
  }
  /* how many names a line's units take: its quantity when it counts them (samples, pieces, stacks, systems, kits …),
     roll goods one a roll, none sold by area, length or weight, or for less than a whole one */
  function snUnits(P, l) {
    if (!rec(l)) return 0;
    const sp = rec(l.spec) ? l.spec : {}, r = lineKind(P, l) === 'membrane' && sp.form === 'roll' ? val1(sp, 'rolls') : null;
    if (r != null && Number.isInteger(r) && r > 0 && r <= SN_MAX) return r;
    if (unitKey(lineUnit(P, l))) return 0;
    const q = num(l.qty);
    return q != null && Number.isInteger(q) && q > 0 && q <= SN_MAX ? q : 0;
  }
  function snNo(t) { const m = /^CT-(\d{1,9})$/i.exec(String(t == null ? '' : t).trim()); return m ? Number(m[1]) : null; }
  /* the highest CT number each customer has given: its count, and any CT name its orders hold (but order skip's) */
  function snHigh(doc, skip) {
    const out = {}, cs = numbering(doc).customers;
    Object.keys(cs).forEach((k) => { if (rec(cs[k]) && num(cs[k].sn) != null) out[k] = cs[k].sn; });
    orderList(doc).forEach((o) => {
      const k = custKey(o.customer);
      if (!k || o.id === skip) return;
      arr(o.lines).forEach((l) => { (rec(l) && rec(l.made) ? snItems(l.made.names) || [] : []).forEach((t) => { const n = snNo(t); if (n != null && !(out[k] >= n)) out[k] = n; }); });
    });
    return out;
  }
  /* the customer's count: n, the highest given (each caller's is at least the one kept) */
  function snKeep(doc, name, n) {
    if (!rec(doc.numbering)) doc.numbering = {};
    if (!rec(doc.numbering.customers)) doc.numbering.customers = {};
    const k = custKey(name), c = doc.numbering.customers[k];
    doc.numbering.customers[k] = Object.assign({}, rec(c) ? c : { name: String(name || '').trim() }, { sn: n });
  }
  /* a line's names ('' none: its record goes once nothing else is in it); new ones first, as the technical update keeps them */
  function snPut(l, t) {
    const m = Object.assign(t ? { names: t } : {}, rec(l.made) ? l.made : {});
    if (t) m.names = t; else delete m.names;
    if (Object.keys(m).length) l.made = m; else delete l.made;
  }
  /* an order added from now on names its units: each line with units and no names takes its customer's next, and the
     order follows them from then on (o.serials). high: snHigh(doc), kept up across a batch; only: the ids of the lines
     to name (December 1: the technical update names the lines left as they were), else every one. Returns the names
     given, as shown ('' none) */
  function snGive(doc, P, o, high, only) {
    if (!rec(doc) || !rec(o)) return '';
    o.serials = true;
    const k = custKey(o.customer), h = high || snHigh(doc);
    if (!k) return '';
    const from = (h[k] || 0) + 1;
    arr(o.lines).forEach((l) => {
      const n = snUnits(P, l);
      if (!n || (rec(l.made) && String(l.made.names || '').trim()) || (only && only.indexOf(l.id) < 0)) return;
      const a = (h[k] || 0) + 1;
      h[k] = a + n - 1;
      snPut(l, n === 1 ? SN_PRE + a : SN_PRE + a + ' thru ' + SN_PRE + h[k]);
    });
    if (!(h[k] >= from)) return '';
    snKeep(doc, o.customer, h[k]);
    return h[k] === from ? SN_PRE + from : SN_PRE + from + ' thru ' + SN_PRE + h[k];
  }
  /* after a change to an order that names its units (o.serials; was: the order before): another customer gives its CT
     names that customer's next (names renamed by hand kept), a new line is named, and a line with a name per unit takes
     its customer's next for more units, or drops the last ones for fewer. dry: the count left as it is (a preview).
     Returns [{ lineId, from, to }], as shown */
  function snFollow(doc, P, was, o, dry) {
    const out = [];
    if (!rec(doc) || !rec(o) || !o.serials || !rec(was)) return out;
    const k = custKey(o.customer), moved = custKey(was.customer) !== k;
    if (!k) return out;
    const h0 = snHigh(doc, moved ? o.id : null)[k] || 0;
    let n = h0;
    const take = () => SN_PRE + (++n);
    arr(o.lines).forEach((l) => {
      if (!rec(l)) return;
      const l0 = arr(was.lines).find((y) => rec(y) && y.id === l.id), t0 = rec(l.made) ? String(l.made.names || '').trim() : '';
      let items = snItems(t0);
      if (!items) return;
      if (moved) items = items.map((t) => (snNo(t) != null ? take() : t));
      const u0 = l0 ? snUnits(P, l0) : 0, u1 = snUnits(P, l);
      if (u1 !== u0 && items.length === u0) items = u1 > u0 ? items.concat(Array.from({ length: u1 - u0 }, take)) : items.slice(0, u1);
      const t1 = snText(items), s0 = snShow(t0);
      if (t1 === s0) return;
      snPut(l, t1);
      out.push({ lineId: l.id, from: s0, to: t1 });
    });
    if (n > h0 && !dry) snKeep(doc, o.customer, n);
    return out;
  }
  /* those changes as a history line says them: "serial numbers CT-1 thru CT-10 to CT-1 thru CT-12" ("line 2 …" when
     the order has several lines) */
  function snWords(list, o) {
    const ls = arr(o && o.lines);
    return arr(list).map((x) => (ls.length > 1 ? 'line ' + (ls.findIndex((l) => rec(l) && l.id === x.lineId) + 1) + ' ' : '') + 'serial numbers ' + fixTxt(x.from) + ' to ' + fixTxt(x.to));
  }
  /* ------------------------------------------------------------ serial numbers for older orders (December 1)
     Asked (Corey, December 1): "There is an error on the Orders system. Sample nomenclature should be CT-1, CT-2, CT-3,
     etc for every customer and automatically number based on the total samples to that customer. The order current show
     "The PO number and a count, one per item; labels and the certificate use it." for nomenclature. That is wrong."
     Decided (S-1 to S-3, the defaults): an order not named when it was added (saved before November 19, or imported
     without names) that hasn't shipped takes CT names on the lines technical hasn't named, from its customer's next
     numbers, each customer's oldest order first, so no CT name already given changes; once, by the CTO or the CEO from
     Settings, listed before it saves (snOlder). Orders that shipped keep the names on their labels and certificates.
     Until then, the technical update offers such an order its customer's next CT names (snNext), given when it's saved. */
  /* an order whose units may still take CT names: not named when added, not shipped, not cancelled */
  function snOpen(o) { return rec(o) && !o.serials && !o.cancelled && !arr(o.shipments).length; }
  /* its lines that would take them: units, and no names yet */
  function snBare(P, o) { return arr(o && o.lines).filter((l) => rec(l) && snUnits(P, l) > 0 && !(rec(l.made) && String(l.made.names || '').trim())); }
  /* the names an open order's bare lines would take now, a preview: { <line id>: 'CT-13 thru CT-22' } */
  function snNext(doc, P, o) {
    const out = {}, k = custKey(o && o.customer);
    if (!snOpen(o) || !k) return out;
    let n = snHigh(doc)[k] || 0;
    snBare(P, o).forEach((l) => { const u = snUnits(P, l), a = n + 1; n += u; out[l.id] = u === 1 ? SN_PRE + a : SN_PRE + a + ' thru ' + SN_PRE + n; });
    return out;
  }
  /* what naming the older orders would do: each open order with bare lines, by order date, oldest first (ties by
     number), each line from its customer's next. { rows: [{ id, o, customer, on, ref, lines: [{ lineId, n, text }] }],
     orders, units, high: { <customer key>: the highest it would give } } */
  function snOlderPlan(doc, P) {
    const out = { rows: [], orders: 0, units: 0, high: {} };
    if (!rec(doc) || !rec(doc.orders)) return out;
    const high = snHigh(doc);
    orderList(doc).filter((o) => snOpen(o) && custKey(o.customer) && snBare(P, o).length)
      .sort((a, b) => (num(a.receivedOn) == null ? 1e12 : a.receivedOn) - (num(b.receivedOn) == null ? 1e12 : b.receivedOn) || (num(a.no) || 0) - (num(b.no) || 0))
      .forEach((o) => {
        const k = custKey(o.customer), lines = [];
        snBare(P, o).forEach((l) => {
          const u = snUnits(P, l), a = (high[k] || 0) + 1;
          high[k] = a + u - 1;
          out.high[k] = high[k];
          out.units += u;
          lines.push({ lineId: l.id, n: u, text: u === 1 ? SN_PRE + a : SN_PRE + a + ' thru ' + SN_PRE + high[k] });
        });
        out.rows.push({ id: o.id, o: o, customer: String(o.customer || '').trim(), on: num(o.receivedOn), ref: label(o), lines: lines });
        out.orders++;
      });
    return out;
  }
  /* each line of a row as its history and the list say it: "CT-6 thru CT-8", or "line 2 CT-9 thru CT-12" */
  function snOlderWords(r) {
    const ls = arr(r && r.o && r.o.lines);
    return arr(r && r.lines).map((x) => (ls.length > 1 ? 'line ' + (ls.findIndex((l) => rec(l) && l.id === x.lineId) + 1) + ' ' : '') + x.text).join('; ');
  }
  /* when they were named, by whom, how many: numbering.snOlder, or null */
  function snOlderDone(doc) { return rec(doc) && rec(doc.numbering) && rec(doc.numbering.snOlder) ? doc.numbering.snOlder : null; }
  /* name them as snOlderPlan says: each bare line its names, each order follows them from then on (o.serials) with a line
     in its history, each customer's count its highest; numbering.snOlder says when, who and how many. ctx: { now, who }.
     Returns { orders, units } */
  function snOlder(doc, P, ctx) {
    const c = rec(ctx) ? ctx : {}, plan = snOlderPlan(doc, P);
    if (!plan.orders) return { orders: 0, units: 0 };
    plan.rows.forEach((r) => {
      r.lines.forEach((x) => { snPut(arr(r.o.lines).find((l) => rec(l) && l.id === x.lineId), x.text); });
      r.o.serials = true;
      r.o.history = arr(r.o.history).concat([{ id: newId('h'), at: c.now, by: String(c.who || ''), what: 'Serial numbers given from Settings: ' + snOlderWords(r) }]);
    });
    Object.keys(plan.high).forEach((k) => { snKeep(doc, plan.rows.find((r) => custKey(r.customer) === k).customer, plan.high[k]); });
    doc.numbering.snOlder = { at: c.now, by: String(c.who || ''), orders: plan.orders, units: plan.units };
    return { orders: plan.orders, units: plan.units };
  }
  /* two editors naming units at once: the merged document's CT names this page gave that the other editor also gave,
     to another line of the same customer, move to the customer's next (with a line in the order's history), and each
     customer's count is the highest either side gave. Returns [{ id, label, from, to }], as shown */
  function snMerge(base, mine, theirs, v) {
    const out = [];
    if (!rec(v) || !rec(v.orders)) return out;
    const given = (d) => {
      const m = {};
      orderList(d).forEach((o) => { const k = custKey(o.customer); if (k) arr(o.lines).forEach((l) => { (rec(l) && rec(l.made) ? snItems(l.made.names) || [] : []).forEach((t) => { const n = snNo(t); if (n != null) (m[k] = m[k] || {})[n] = o.id + '|' + l.id; }); }); });
      return m;
    };
    const B = given(base), M = given(mine), T = given(theirs), V = given(v), high = {}, kept = {};
    [mine, theirs, v].forEach((d) => { const cs = numbering(d).customers; Object.keys(cs).forEach((k) => { if (rec(cs[k]) && num(cs[k].sn) != null) { high[k] = Math.max(high[k] || 0, cs[k].sn); kept[k] = 1; } }); });
    Object.keys(V).forEach((k) => Object.keys(V[k]).forEach((n) => { high[k] = Math.max(high[k] || 0, Number(n)); }));
    Object.keys(M).forEach((k) => {
      const b = B[k] || {}, t = T[k] || {}, clash = {};
      Object.keys(M[k]).forEach((n) => { if (b[n] == null && t[n] != null && t[n] !== M[k][n]) (clash[M[k][n]] = clash[M[k][n]] || {})[n] = 1; });
      Object.keys(clash).forEach((hold) => {
        const ids = hold.split('|'), o = v.orders[ids[0]], l = rec(o) ? arr(o.lines).find((y) => rec(y) && y.id === ids[1]) : null;
        if (!l || custKey(o.customer) !== k) return;
        const was = [], now = [];
        const items = (snItems(rec(l.made) ? l.made.names : '') || []).map((x) => { const n = snNo(x); if (n == null || !clash[hold][n]) return x; high[k]++; was.push(x); now.push(SN_PRE + high[k]); return SN_PRE + high[k]; });
        if (!was.length) return;
        snPut(l, snText(items));
        o.history = arr(o.history).concat([{ id: 'h-sn-' + o.id + '-' + l.id, at: Date.now(), by: '', what: (was.length > 1 ? 'Serial numbers ' + snText(was) + ' were' : 'Serial number ' + was[0] + ' was') + ' given to another order at the same time: now ' + snText(now) }]);
        out.push({ id: o.id, label: label(o), from: snText(was), to: snText(now) });
      });
    });
    const nameOf = {};
    orderList(v).forEach((o) => { const k = custKey(o.customer); if (k && !nameOf[k]) nameOf[k] = o.customer; });
    Object.keys(kept).forEach((k) => { if (high[k] > 0) snKeep(v, (rec(numbering(v).customers[k]) && numbering(v).customers[k].name) || nameOf[k] || k, high[k]); });
    return out;
  }

  /* customer codes: one per customer, set on its first numbered order, unique */
  function custKey(name) { return low(name).replace(/\s+/g, ' '); }
  function numbering(doc) {
    const n = rec(doc) && rec(doc.numbering) ? doc.numbering : {};
    return { customers: rec(n.customers) ? n.customers : {}, types: rec(n.types) ? n.types : {} };
  }
  function typeCode(doc, kind) { const t = numbering(doc).types[kind]; return typeof t === 'string' && t ? t : KIND_CODE[kind] || ''; }
  function cleanCode(c) { return String(c == null ? '' : c).trim().toUpperCase(); }
  function codeOk(c) { return /^[A-Z0-9]{2,6}$/.test(c); }
  /* the letters a name's code could be: its first three, then the first and the next consonants (Ridge Hydrogen: RID,
     RDG), its initials, then the first with any two later letters */
  function codeCandidates(name) {
    const words = String(name || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const letters = words.join('');
    const out = [];
    const add = (c) => { if (c && c.length === 3 && out.indexOf(c) < 0) out.push(c); };
    if (letters.length < 3) return letters.length === 2 ? [letters] : [];
    add(letters.slice(0, 3));
    const cons = letters.slice(1).split('').filter((ch) => 'AEIOU'.indexOf(ch) < 0);
    if (cons.length >= 2) add(letters[0] + cons[0] + cons[1]);
    if (words.length > 1) add(words[0][0] + words[1][0] + (words[2] ? words[2][0] : words[1][1] || ''));
    for (let i = 1; i < letters.length && out.length < 60; i++) for (let j = i + 1; j < letters.length && out.length < 60; j++) add(letters[0] + letters[i] + letters[j]);
    return out;
  }
  function proposeCode(name, taken) {
    const t = taken || {};
    const cs = codeCandidates(name);
    for (let i = 0; i < cs.length; i++) if (!t[cs[i]]) return cs[i];
    const base = (cs[0] || 'CU').slice(0, 2);
    for (let n = 2; n < 1000; n++) if (!t[base + n]) return base + n;
    return base + 'X';
  }
  /* every customer with orders, or a stored code: { <key>: { key, name, code, stored, first, n } }. A customer with no
     stored code yet gets the code it would be given, oldest first, so every page proposes the same */
  function codes(doc) {
    const nb = numbering(doc).customers;
    const out = {};
    Object.keys(nb).forEach((k) => { const c = nb[k]; if (rec(c) && codeOk(cleanCode(c.code))) out[k] = { key: k, name: String(c.name || k), code: cleanCode(c.code), stored: true, first: null, n: 0 }; });
    const asc = orderList(doc).slice().sort((a, b) => (num(a.no) == null ? 1e12 : a.no) - (num(b.no) == null ? 1e12 : b.no));
    asc.forEach((o) => {
      const k = custKey(o.customer);
      if (!k) return;
      if (!out[k]) out[k] = { key: k, name: String(o.customer).trim(), code: '', stored: false, first: null, n: 0 };
      if (out[k].first == null) out[k].first = num(o.no);
      out[k].n++;
    });
    const taken = {};
    Object.keys(out).forEach((k) => { if (out[k].stored) taken[out[k].code] = k; });
    Object.keys(out).map((k) => out[k]).filter((c) => !c.stored).sort((a, b) => (a.first == null ? 1e12 : a.first) - (b.first == null ? 1e12 : b.first) || (a.key < b.key ? -1 : 1))
      .forEach((c) => { c.code = proposeCode(c.name, taken); taken[c.code] = c.key; });
    return out;
  }
  /* a customer's code: its own, or the one a new customer would be offered */
  function customerCode(doc, name) {
    const k = custKey(name);
    if (!k) return '';
    const cs = codes(doc);
    if (cs[k]) return cs[k].code;
    const taken = {};
    Object.keys(cs).forEach((x) => { taken[cs[x].code] = x; });
    return proposeCode(name, taken);
  }
  /* why a code can't be this customer's: '' when it can. Another customer's is refused with the next free letters offered */
  function codeProblem(doc, name, code) {
    const c = cleanCode(code), k = custKey(name);
    if (!codeOk(c)) return 'A customer code is 2 to 6 letters or digits.';
    const cs = codes(doc);
    const other = Object.keys(cs).find((x) => x !== k && cs[x].code === c);
    if (!other) return '';
    const taken = {};
    Object.keys(cs).forEach((x) => { if (x !== k) taken[cs[x].code] = x; });
    return cs[other].name + ' has ' + c + '. Try ' + proposeCode(name, taken) + '.';
  }
  function storeCode(doc, name, code) {
    if (!rec(doc.numbering)) doc.numbering = {};
    if (!rec(doc.numbering.customers)) doc.numbering.customers = {};
    const k = custKey(name), was = doc.numbering.customers[k];
    doc.numbering.customers[k] = Object.assign({}, rec(was) ? was : {}, { name: String(name || '').trim(), code: cleanCode(code) });   // its count kept (November 19)
  }
  /* the PO number an order gets: its customer's code, its type's code, its number; '' until both are known */
  function refFor(doc, P, o, code) {
    if (!o || num(o.no) == null) return '';
    const kind = orderKind(P, o);
    const c = cleanCode(code) || customerCode(doc, o.customer);
    return kind && c ? c + '-' + typeCode(doc, kind) + '-' + o.no : '';
  }
  /* give every order whose customer and type are known its PO number in the new format, its number kept (PO-1043 is
     RID-STK-1043), storing its customer's code. Once given it stays, whatever changes later. Once numbers count by
     customer (November 19), the number is the customer's next, or the one the order holds already (kept from a file),
     and an order numbered the old way meanwhile (a page from before) is numbered again, keeping the one it had.
     Returns the orders numbered */
  function number(doc, P) {
    if (!rec(doc) || !rec(doc.orders)) return [];
    const byCust = perCustomer(doc);
    let cs = null, held = null;
    const done = [];
    orderList(doc).slice().reverse().forEach((o) => {
      const had = typeof o.ref === 'string' && o.ref ? o.ref : '';
      if ((had && (!byCust || num(o.cno) != null)) || num(o.no) == null || !custKey(o.customer)) return;
      const kind = orderKind(P, o);
      if (!kind) return;
      if (!cs) cs = codes(doc);
      const k = custKey(o.customer), c = cs[k];
      if (!c || !c.code) return;
      if (!c.stored) { storeCode(doc, c.name, c.code); c.stored = true; }
      if (!byCust) { o.ref = c.code + '-' + typeCode(doc, kind) + '-' + o.no; done.push(o); return; }
      if (!held) held = custNos(doc);
      const h = held[k] = held[k] || {};
      const n = num(o.cno) != null && (h[o.cno] == null || h[o.cno] === o.id) ? o.cno : custNext(doc, o.customer, held);
      o.cno = n;
      o.ref = c.code + '-' + typeCode(doc, kind) + '-' + n;
      const nb = doc.numbering.customers[k];
      if (!(num(nb.seq) >= n)) nb.seq = n;
      if (had && had !== o.ref) {
        o.formerRefs = arr(o.formerRefs).filter((x) => x !== had && x !== o.ref).concat([had]);
        o.history = arr(o.history).concat([{ id: newId('h'), at: Date.now(), by: '', what: 'Numbered ' + o.ref + ' by customer: it was ' + had }]);
      }
      done.push(o);
    });
    return done;
  }

  /* ------------------------------------------------------------ PO numbers by customer (November 19)
     Asked (Corey, November 19): "How difficult is it to make the number in the PO number specific to each customer?
     Example: for a customer, ACME, ordering membrane the PO numbers would be ACM-MEM-1001, ACM-MEM-1002, etc. Ideally I
     would also like a script to change all currently saved PO numbers to follow this format." Decided: one count per
     customer, across its types (ACM-MEM-1001, ACM-CCM-1002); the orders already saved numbered by order date, oldest
     first (ties by their number now), from 1001, by an admin action in the Orders app (renumber), each keeping the
     number it had (formerRefs) for search, links and Import CSV. The count is numbering.customers[key].seq, the
     highest given (a deleted order's included); an order's own is o.cno. o.no stays the document's own count, used
     inside only. Until renumber runs (numbering.perCustomer), numbers count across every customer, as before. */
  function perCustomer(doc) { return rec(doc) && rec(doc.numbering) && rec(doc.numbering.perCustomer); }
  /* the numbers each customer's orders hold: { <customer key>: { <number>: order id } } */
  function custNos(doc) {
    const out = {};
    orderList(doc).forEach((o) => { const k = custKey(o.customer); if (k && num(o.cno) != null) (out[k] = out[k] || {})[o.cno] = o.id; });
    return out;
  }
  /* the number a customer's next order takes: above its count, past any number an order of it holds */
  function custNext(doc, name, held) {
    const k = custKey(name);
    if (!k) return null;
    const c = numbering(doc).customers[k], h = (held || custNos(doc))[k] || {};
    let n = Math.max(1000, num(rec(c) ? c.seq : null) || 1000);
    do { n++; } while (h[n] != null);
    return n;
  }
  /* an order by its PO number: the one that has it now, else one that had it (renumbered), its old form PO-1043, or its id */
  function findRef(doc, text) {
    const t = low(text), os = orderList(doc);
    if (!t) return null;
    return os.find((o) => low(label(o)) === t) || os.find((o) => arr(o.formerRefs).some((x) => low(x) === t)) || os.find((o) => num(o.no) != null && 'po-' + o.no === t) ||
      os.find((o) => low(o.id) === t) || null;
  }
  /* a name (a tile, a gate, a key result's step) with a number its order had, given the one it has now */
  function renamed(name, o) {
    let s = String(name == null ? '' : name);
    if (!o || typeof o.ref !== 'string' || !o.ref) return s;
    (num(o.no) != null ? ['PO-' + o.no] : []).concat(arr(o.formerRefs)).forEach((old) => {
      if (typeof old !== 'string' || !old) return;
      s = s.replace(new RegExp('(^|[^A-Za-z0-9])' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])', 'g'), (m, pre) => pre + o.ref);
    });
    return s;
  }
  /* what renumbering by customer would do: every order with a PO number, each customer's by order date, oldest first
     (ties by their number now), from 1001, with the customer's code and the type's code now. Orders waiting for a type
     take their customer's next number once they have one. { rows: [{ id, o, key, customer, on, from, to, cno }],
     moved, kept, waiting } */
  function renumberPlan(doc, P) {
    const out = { rows: [], moved: 0, kept: 0, waiting: 0 };
    if (!rec(doc) || !rec(doc.orders)) return out;
    const cs = codes(doc), groups = {}, keys = [];
    orderList(doc).slice().reverse().forEach((o) => {
      const k = custKey(o.customer);
      if (!k || num(o.no) == null) return;
      if (!(typeof o.ref === 'string' && o.ref)) { out.waiting++; return; }
      if (!groups[k]) { groups[k] = []; keys.push(k); }
      groups[k].push(o);
    });
    const taken = {};
    keys.forEach((k) => {
      const c = cs[k];
      let n = 1000;
      groups[k].slice().sort((a, b) => (num(a.receivedOn) == null ? 1e12 : a.receivedOn) - (num(b.receivedOn) == null ? 1e12 : b.receivedOn) || a.no - b.no).forEach((o) => {
        const kind = orderKind(P, o), parts = /^([A-Za-z0-9]+)-([A-Za-z0-9]+)-\d+$/.exec(o.ref);
        const code = c && c.code ? c.code : parts ? parts[1] : '', type = kind ? typeCode(doc, kind) : parts ? parts[2] : '';
        if (!code || !type) return;   // a PO number not of ours: kept
        let to;
        do { n++; to = code + '-' + type + '-' + n; } while (taken[to]);
        taken[to] = 1;
        out.rows.push({ id: o.id, o: o, key: k, customer: String(o.customer || '').trim(), on: num(o.receivedOn), from: o.ref, to: to, cno: n });
        if (to === o.ref) out.kept++; else out.moved++;
      });
    });
    return out;
  }
  /* renumber by customer, as renumberPlan says: each order keeps the number it had (formerRefs) and says so in its
     history, each customer's count is its highest, and from then on numbers count by customer. ctx: { now, who }.
     Returns { moved, kept } (null when they count by customer already) */
  function renumber(doc, P, ctx) {
    if (!rec(doc) || !rec(doc.orders) || perCustomer(doc)) return null;
    const c = rec(ctx) ? ctx : {}, plan = renumberPlan(doc, P), cs = codes(doc);
    plan.rows.forEach((r) => {
      const o = r.o, from = o.ref;
      if (cs[r.key] && !cs[r.key].stored) { storeCode(doc, cs[r.key].name, cs[r.key].code); cs[r.key].stored = true; }
      o.cno = r.cno;
      if (r.to !== from) {
        o.ref = r.to;
        o.formerRefs = arr(o.formerRefs).filter((x) => x !== from && x !== r.to).concat([from]);
        o.history = arr(o.history).concat([{ id: newId('h'), at: c.now, by: String(c.who || ''), what: 'Renumbered by customer: it was ' + from }]);
      }
      const nb = numbering(doc).customers[r.key];
      if (rec(nb) && !(num(nb.seq) >= r.cno)) nb.seq = r.cno;
    });
    doc.numbering.perCustomer = { at: c.now, by: String(c.who || ''), moved: plan.moved, kept: plan.kept };
    return { moved: plan.moved, kept: plan.kept };
  }
  /* what search matches an order on: its PO number, the old form of it, the numbers it had before it was renumbered
     by customer (November 19), the customer and theirs, and the PO number of the file it was imported from (November 18) */
  function findText(o) {
    return [label(o), num(o && o.no) != null ? 'PO-' + o.no : ''].concat(arr(o && o.formerRefs), [o && o.customer, o && o.customerPo, o && typeof o.importedAs === 'string' ? o.importedAs : ''])
      .filter((x) => typeof x === 'string' && x).join(' ').toLowerCase();
  }

  /* ------------------------------------------------------------ each type's build spec (November 13, Patch 2; boards 5.2 to 5.6)
     The inputs technical builds from, grouped as drawn. A field is sizes (numbers: its axes, with a tolerance when tol; a
     single value is the axis V), choice (one of opts; def is what it reads as until picked), text or flag (def ticked).
     name: its full name where the group says the rest; made: what the technical update records it as; when(sp, kind):
     shown, and checked, only then; need: the boards' "Needed to add it", flagged on the sheet, not required. The
     dimensions of Patch 1 (DIMS) are among them, under the same keys. Stored on the line: spec { key: value }, ships
     { key: value } (how it ships), unchecked [check keys] (checks made from the spec and unticked) */
  Object.keys(DIMS).forEach((k) => DIMS[k].forEach((f) => { f.kind = 'sizes'; }));   // Patch 1's dimensions are sizes fields
  const SV = ['V'];
  function SZ(key, label, unit, o) { return Object.assign({ key: key, label: label, kind: 'sizes', axes: SV, unit: unit || '' }, o || {}); }
  /* a choice: opts as [value, its button, its words in a sentence when the button alone won't do] */
  function CH(key, label, opts, def, o) { return Object.assign({ key: key, label: label, kind: 'choice', opts: opts, def: def || '' }, o || {}); }
  function TX(key, label, ph, o) { return Object.assign({ key: key, label: label, kind: 'text', ph: ph || '' }, o || {}); }
  function FL(key, label, o) { return Object.assign({ key: key, label: label, kind: 'flag' }, o || {}); }
  AXIS_WORD.V = 'Value';
  const isRoll = (sp) => sp.form === 'roll', notRoll = (sp) => sp.form !== 'roll', isMea = (sp, kind) => kind === 'mea';
  const USE = CH('use', 'What it’s for', [['ez', 'Electrolyzer'], ['fc', 'Fuel cell']], '', { hint: 'Sets the test conditions of its checks.', need: true });
  const CCM_SPEC = [
    { group: 'What it’s for', fields: [USE, TX('mem', 'Membrane', 'e.g. Tera membrane, 90 µm'), FL('custMem', 'The customer’s own membrane, shipped to us')] },
    { group: 'Membrane area', sub: 'the sheet each piece is cut to', fields: [Object.assign({}, DIMS.ccm[0], { need: true })] },
    { group: 'Active area', sub: 'the catalyst-coated part', fields: [Object.assign({}, DIMS.ccm[1], { need: true }), SZ('reg', 'Anode to cathode registration, at most', 'mm', { name: 'Registration' })] },
    { group: 'Anode, oxygen side', fields: [TX('anCat', 'Catalyst', 'e.g. Iridium oxide, IrOₓ', { name: 'Anode catalyst' }), SZ('anLoad', 'Loading', 'mg/cm²', { tol: true, name: 'Anode loading', need: true }), SZ('anIon', 'Ionomer', 'wt%', { name: 'Anode ionomer' })] },
    { group: 'Cathode, hydrogen side', fields: [TX('caCat', 'Catalyst', 'e.g. Platinum on carbon, 40%', { name: 'Cathode catalyst' }), SZ('caLoad', 'Loading', 'mg/cm²', { tol: true, name: 'Cathode loading', need: true }), SZ('caIc', 'Ionomer to carbon', '', { name: 'Cathode ionomer to carbon' })] },
    { group: 'Test cells', sub: 'built extra, not shipped', fields: [SZ('testCells', 'Test cells', ''), SZ('testV', 'Cell voltage, at most', 'V', { name: 'Test-cell voltage' }), SZ('testJ', 'At', 'A/cm²', { name: 'Test current density' })] }
  ];
  const SPEC = {
    membrane: [
      { group: 'Form', fields: [CH('form', 'Form', [['samples', 'Samples, cut to size'], ['roll', 'Roll goods']], 'samples'),
        Object.assign({}, DIMS.membrane[0], { when: notRoll, need: true }),
        SZ('rollW', 'Roll width', 'mm', { when: isRoll, need: true }), SZ('rollL', 'Length per roll', 'm', { when: isRoll, need: true }), SZ('rolls', 'Rolls', '', { when: isRoll, need: true })] },
      { group: 'The membrane', fields: [SZ('thick', 'Thickness', 'µm', { tol: true, made: 'Thickness as made', need: true }),
        CH('build', 'Construction', [['reinforced', 'Reinforced, ePTFE'], ['plain', 'Not reinforced']], ''), SZ('ew', 'Ionomer EW', 'g/eq'),
        CH('ionic', 'Ionic form', [['h', 'H⁺', 'H⁺ form'], ['na', 'Na⁺', 'Na⁺ form']], ''), USE,
        FL('scavenger', 'Radical scavenger (cerium)'), FL('recomb', 'Recombination layer (platinum)'), FL('retained', 'Keep a retained sample')] }
    ],
    ccm: CCM_SPEC,
    stack: [
      { group: 'Rating', fields: [SZ('cells', 'Cells', '', { need: true }), SZ('active', 'Active area', 'cm²', { need: true }), SZ('j', 'Current density', 'A/cm²', { need: true }), SZ('power', 'Rated power', 'kW', { need: true }),
        SZ('cellV', 'Cell voltage at rated current, at most', 'V', { name: 'Cell voltage' }), SZ('pressure', 'H₂ outlet pressure', 'bar', { need: true }), SZ('temp', 'Temperature', '°C', { any: true }),
        CH('pmode', 'Pressure', [['diff', 'Differential', 'Differential pressure'], ['bal', 'Balanced', 'Balanced pressure']], 'diff', { hint: 'Differential: oxygen at ambient.' }), SZ('h2o2', 'H₂ in O₂ at rated current, at most', '%', { name: 'H₂ in O₂' })] },
      { group: 'Dimensions', sub: 'the stack’s envelope', fields: DIMS.stack },
      { group: 'Built with', fields: [TX('mea', 'MEA', 'e.g. Tera 25 MEA, 300 cm²'), TX('cvm', 'Cell voltage monitoring', 'e.g. Every cell, one connector')] },
      { group: 'Interfaces', fields: [TX('ports', 'Process ports', 'e.g. Per drawing ICD-T25 rev B'), TX('terminals', 'Power terminals', 'e.g. Copper bus bars, top'),
        CH('mount', 'Mounting', [['upright', 'Upright', 'Mounted upright'], ['side', 'On its side', 'Mounted on its side']], 'upright'), FL('tc', 'Thermocouples at the inlet and outlet')] },
      { group: 'Factory test', fields: [TX('protocol', 'Protocol', 'e.g. Polarization to 2.5 A/cm², 4 h at rated'), SZ('runs', 'Runs per stack', ''), SZ('leakBar', 'Leak test at', 'bar'),
        CH('witness', 'Witnessed', [['no', 'No', 'Not witnessed'], ['remote', 'Remote', 'Witnessed remotely'], ['site', 'On site', 'Witnessed on site']], 'no')] },
      { group: 'Warranty', fields: [TX('warranty', 'Term', 'e.g. 2 years or 16,000 hours', { name: 'Warranty' }), SZ('decay', 'Decay at rated current, at most', 'µV/h', { name: 'Decay' })] }
    ],
    system: [
      { group: 'Capacity', fields: [SZ('power', 'Rated power', 'kW', { need: true }), SZ('turndown', 'Turndown', '%'), TX('stacks', 'Stacks', 'e.g. 10 × Tera 25-30-R5'),
        SZ('sec', 'Specific energy at rated power, at most', 'kWh/kg', { name: 'Specific energy' })] },
      { group: 'Hydrogen delivered', fields: [SZ('dPressure', 'Pressure', 'bar', { name: 'Delivery pressure', need: true }), SZ('purity', 'Purity', '%', { name: 'H₂ purity', need: true }),
        SZ('dew', 'Dew point', '°C', { any: true }), TX('outlet', 'Outlet', 'e.g. 1 in flange, skid edge')] },
      { group: 'Utilities', fields: [TX('supply', 'Power supply', 'e.g. 480 V AC, 3-phase, 60 Hz', { need: true }), TX('feed', 'Feed water', 'e.g. Potable, treated on the skid'), TX('cooling', 'Cooling', 'e.g. Dry cooler, supplied')] },
      { group: 'Site', fields: [CH('installed', 'Installed', [['out', 'Outdoors', 'Installed outdoors'], ['in', 'Indoors', 'Installed indoors']], 'out'), TX('enclosure', 'Enclosure', 'e.g. 40 ft container'), DIMS.system[0], DIMS.system[1],
        TX('ambient', 'Ambient', 'e.g. −20 to 40 °C'), SZ('altitude', 'Altitude', 'm'), TX('hazard', 'Hazardous area', 'e.g. Class I, Division 2'),
        FL('nfpa2', 'NFPA 2'), FL('iso22734', 'ISO 22734'), FL('ul', 'UL or CSA listing'), FL('asme', 'ASME B31.12 piping'), FL('ce', 'CE marking')] },
      { group: 'Controls', fields: [TX('iface', 'Plant interface', 'e.g. Modbus TCP'), FL('remote', 'Remote monitoring by us')] },
      { group: 'Scope', fields: [CH('install', 'Installation', [['cust', 'By the customer', 'Installed by the customer'], ['sup', 'Supervised by us', 'Installed under our supervision'], ['us', 'By us', 'Installed by us']], 'sup'), FL('commission', 'Commissioning and site acceptance, by us'),
        FL('training', 'Operator training on site'), FL('spares', 'Two-year spares kit'), TX('service', 'Service agreement', 'e.g. Quoted separately')] },
      { group: 'Delivery', fields: [TX('incoterms', 'Incoterms', 'e.g. DAP, to the site', { need: true }), CH('offload', 'Offloading and rigging', [['cust', 'Customer', 'The customer offloads and rigs'], ['us', 'Us', 'We offload and rig']], 'cust')] }
    ]
  };
  SPEC.uccm = SPEC.mea = CCM_SPEC.map((g) => Object.assign({}, g, { group: 'The CCM: ' + g.group.charAt(0).toLowerCase() + g.group.slice(1) })).concat([
    { group: 'Frame', fields: [TX('frameMat', 'Material', 'e.g. PEN', { name: 'Frame material' }), SZ('frameThick', 'Frame thickness', 'µm'), TX('adhesive', 'Adhesive', 'e.g. Heat-activated'),
      Object.assign({}, FRAMED_DIMS[0], { need: true }), SZ('overlap', 'Overlap onto the catalyst', 'mm'), FRAMED_DIMS[1], SZ('offset', 'Frame to active area offset, at most', 'mm', { name: 'Frame to active area offset' }),
      TX('drawing', 'Drawing', 'e.g. RP-MEA-300 rev C', { hint: 'Ports, holes and corners: the drawing in the order’s documents, needed for any framed order.', need: true })] },
    { group: 'Thickness', fields: [FRAMED_DIMS[2]] },
    { group: 'Diffusion layers', when: isMea, fields: [TX('gdlA', 'Anode layer', 'e.g. Titanium felt'), SZ('gdlAThick', 'Anode layer thickness', 'µm'), SZ('gdlAPor', 'Porosity', '%', { name: 'Anode layer porosity' }),
      TX('gdlACoat', 'Coating', 'e.g. Platinum', { name: 'Anode layer coating' }), TX('gdlC', 'Cathode layer', 'e.g. Carbon paper with MPL'), SZ('gdlCThick', 'Cathode layer thickness', 'µm'),
      SZ('gdlCPtfe', 'PTFE', '%', { name: 'Cathode layer PTFE' }), SZ('gdlCComp', 'Compressed to', 'µm', { name: 'Cathode layer compressed to' }),
      SZ('contactR', 'Contact resistance, anode layer, at most', 'mΩ·cm²', { name: 'Contact resistance, anode layer' })] },
    { group: 'Assembly', when: isMea, fields: [CH('assembly', 'Layers', [['bonded', 'Bonded', 'Layers bonded'], ['loose', 'Loose, kitted', 'Layers loose, kitted']], 'bonded'), TX('seal', 'Seal', 'e.g. Integrated FKM gasket, 0.5 mm')] }
  ]);
  /* how each type ships (Ships as) */
  const FRAMED_SHIPS = [TX('packing', 'Packing', 'e.g. Flat, interleaved, rigid packs of 6', { hint: 'Never folded or rolled.' }), TX('sealed', 'Sealed with', 'e.g. Desiccant')];
  const SHIPS = {
    membrane: [CH('carrier', 'Carrier film', [['on', 'On carrier', 'On carrier film'], ['free', 'Free-standing']], 'on'), TX('interleaf', 'Interleaf', 'e.g. PET film'),
      TX('packing', 'Packing', 'e.g. Flat, between card, sealed with desiccant', { hint: 'Ships and stores at 5 to 30 °C, out of the light.' })],
    ccm: [TX('packing', 'Packing', 'e.g. Interleaved, sealed bags, desiccant', { hint: 'Keep dry at 5 to 25 °C; open bags in a dry room.' }), SZ('perBag', 'Per bag', '')],
    uccm: FRAMED_SHIPS, mea: FRAMED_SHIPS,
    stack: [CH('preserve', 'Preserved', [['wet', 'Wet, DI water'], ['dry', 'Dry, nitrogen purged']], 'dry', { hint: 'Dry if it may see frost in transit.' }), FL('indicators', 'Crated with shock and tilt indicators', { def: true })],
    system: [TX('transport', 'Transport', 'e.g. A container to the site, on a flatbed')]
  };
  function specOf(kind) { return SPEC[kind] || []; }
  function shipsOf(kind) { return SHIPS[kind] || []; }
  /* a spec's groups and fields as shown for these values (when() applied) */
  function specGroups(kind, sp) {
    sp = rec(sp) ? sp : {};
    return specOf(kind).filter((g) => !g.when || g.when(sp, kind)).map((g) => ({ group: g.group, sub: g.sub || '', fields: g.fields.filter((f) => !f.when || f.when(sp, kind)) })).filter((g) => g.fields.length);
  }
  function specFields(kind, sp) { return [].concat.apply([], specGroups(kind, sp).map((g) => g.fields)); }
  function fieldOf(kind, key) { const gs = specOf(kind); for (let i = 0; i < gs.length; i++) { const f = gs[i].fields.find((x) => x.key === key); if (f) return f; } return null; }
  /* the sizes the technical update records as made */
  function madeOf(kind, sp) { return specFields(kind, sp).filter((f) => f.kind === 'sizes' && f.made); }
  function fieldName(f) { return f.name || f.label; }
  function val1(sp, k) { const x = rec(sp) ? sp[k] : null; return rec(x) ? num(x.V) : null; }
  function tolOf(sp, k) { const x = rec(sp) ? sp[k] : null; return rec(x) ? num(x.tol) : null; }
  function choiceOf(f, sp) { const v = rec(sp) && f ? sp[f.key] : null; return f && typeof v === 'string' && f.opts.some((o) => o[0] === v) ? v : f ? f.def || '' : ''; }
  function flagOf(f, sp) { const v = rec(sp) && f ? sp[f.key] : undefined; return typeof v === 'boolean' ? v : !!(f && f.def); }
  /* a value in words: "Thickness 12 ± 0.5 µm", "22 cells", "Reinforced, ePTFE", "Catalyst: IrOₓ", "Keep a retained sample"; '' unset */
  function fieldText(f, sp, full) {
    const nm = full ? fieldName(f) : f.label;
    if (f.kind === 'sizes') { const t = dimText(f, rec(sp) ? sp[f.key] : null); return !t ? '' : !f.unit && f.axes.length === 1 ? t.trim() + ' ' + nm.charAt(0).toLowerCase() + nm.slice(1) : nm.replace(/, at most$/, ' at most') + ' ' + t; }
    if (f.kind === 'choice') { const v = rec(sp) ? sp[f.key] : null; const o = f.opts.find((x) => x[0] === v); return o ? o[2] || o[1] : ''; }
    if (f.kind === 'text') { const v = String(rec(sp) && sp[f.key] != null ? sp[f.key] : '').trim(); return v ? nm + ': ' + v : ''; }
    return flagOf(f, sp) && (rec(sp) && sp[f.key] === true) ? f.label : '';
  }
  /* a line's spec in words, a line per group: [{ group, text }] */
  function specLines(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {};
    return specGroups(kind, sp).map((g) => ({ group: g.group, text: g.fields.map((f) => fieldText(f, sp)).filter(Boolean).join('; ') })).filter((x) => x.text);
  }
  function shipsLines(P, l) {
    const kind = lineKind(P, l), sh = rec(l && l.ships) ? l.ships : {};
    return shipsOf(kind).map((f) => (f.kind === 'flag' ? (flagOf(f, sh) ? f.label : '') : f.kind === 'choice' ? (sh[f.key] ? fieldText(f, sh) : '') : fieldText(f, sh))).filter(Boolean);
  }
  /* a line in a few words, for the Orders tab: "22 cells · 300 cm² · 30 bar" */
  const HEAD = { membrane: ['size', 'rolls', 'thick'], ccm: ['active', 'anLoad', 'caLoad'], uccm: ['frame', 'active', 'thick'], mea: ['frame', 'active', 'thick'], stack: ['cells', 'active', 'pressure'], system: ['power', 'dPressure', 'purity'] };
  function headline(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {};
    const shown = {}; specFields(kind, sp).forEach((f) => { shown[f.key] = f; });
    return (HEAD[kind] || []).map((k) => { const f = shown[k]; if (!f) return ''; const t = dimText(f, sp[k]); return !t ? '' : !f.unit && f.axes.length === 1 ? t.trim() + ' ' + f.label.toLowerCase() : t; }).filter(Boolean).join(' · ');
  }
  /* what the boards mark needed and isn't given yet: the fields' names */
  function specMissing(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {};
    return specFields(kind, sp).filter((f) => f.need && (f.kind === 'sizes' ? !(rec(sp[f.key]) && f.axes.every((a) => num(sp[f.key][a]) != null)) : f.kind === 'text' ? !String(sp[f.key] || '').trim() : f.kind === 'choice' ? !(typeof sp[f.key] === 'string' && sp[f.key]) : false)).map(fieldName);
  }

  /* values worked out from the spec, nobody types them twice: [{ key, label, text }] */
  const FARADAY = 96485.33212, M_H2 = 2.01588, M_H2O = 18.01528;
  function specCalcs(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {}, q = num(l && l.qty), out = [];
    const put = (key, label, text) => { out.push({ key: key, label: label, text: text }); };
    const rd = (x, d) => Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
    const g = (x, d) => groupNum(rd(x, d));
    const area = (k) => { const f = fieldOf(kind, k); return f ? dimArea(f, sp[k]) : null; };   // cm², from mm
    const lw = (k) => (rec(sp[k]) && num(sp[k].L) != null && num(sp[k].W) != null ? sp[k] : null);
    if (kind === 'membrane') {
      let shown = false;
      if (sp.form === 'roll') {
        const w = val1(sp, 'rollW'), len = val1(sp, 'rollL'), n = val1(sp, 'rolls');
        if (w != null && len != null) { shown = true; put('roll', 'Membrane for the order', g(w / 1000 * len * (n || 1), 3) + ' m²' + (n ? ', ' + g(n, 2) + ' × ' + g(w / 1000 * len, 3) + ' m²' : '')); }
      } else {
        const a = area('size');
        if (a != null) { put('each', 'Area each', g(a, 2) + ' cm²'); if (q > 0) { shown = true; put('order', 'Membrane for the order', g(a * q / 10000, 3) + ' m²'); } }
      }
      /* no sizes, but ordered in an area unit (November 15): its quantity is the membrane for the order */
      const aq = shown ? null : areaQty(l);
      if (aq != null) put('order', 'Membrane for the order', g(aq, 3) + ' m², as ordered');
    }
    if (kind === 'ccm' || kind === 'uccm' || kind === 'mea') {
      const am = area('membrane'), aa = area('active'), m = lw('membrane'), a = lw('active');
      if (am != null) put('mem', 'Membrane area', g(am, 2) + ' cm²');
      if (aa != null) put('act', 'Active area', g(aa, 2) + ' cm²' + (am ? ', ' + g(100 * aa / am, 1) + '% of the membrane' : ''));
      if (m && a) put('border', 'Catalyst-free border', g(((m.L - a.L) + (m.W - a.W)) / 4, 2) + ' mm a side');
      if (am != null && q > 0) put('memOrder', 'Membrane for the order', g(am * q / 10000, 3) + ' m²');
      const metal = (k, key, label) => { const x = val1(sp, k); if (x == null || aa == null) return; const each = x * aa; put(key, label, g(each, 2) + ' mg each' + (q > 0 ? ', ' + g(each * q / 1000, 3) + ' g in all' : '')); };
      metal('anLoad', 'anMetal', 'Anode metal');
      metal('caLoad', 'caMetal', 'Cathode metal');
      const ov = val1(sp, 'overlap');
      if (kind !== 'ccm' && a && ov != null) put('window', 'Window', g(a.L - 2 * ov, 2) + ' × ' + g(a.W - 2 * ov, 2) + ' mm, the active area less the overlap');
    }
    if (kind === 'stack') {
      const cells = val1(sp, 'cells'), act = val1(sp, 'active'), j = val1(sp, 'j'), v = val1(sp, 'cellV');
      const I = act != null && j != null ? act * j : null;
      if (I != null) put('current', 'Rated current', g(I, 1) + ' A');
      if (I != null && cells != null) put('h2', 'Hydrogen made', g(I * cells / (2 * FARADAY) * M_H2 * 86.4, 2) + ' kg/day at rated current, all current to hydrogen');
      if (I != null && cells != null && v != null) put('limit', 'Power at the voltage limit', g(I * cells * v / 1000, 2) + ' kW');
    }
    if (kind === 'system') {
      const pw = val1(sp, 'power'), sec = val1(sp, 'sec');
      if (pw != null && sec) { const h = pw * 24 / sec; put('h2', 'Hydrogen made', g(h, 1) + ' kg/day at rated power'); put('water', 'Water used', g(h * M_H2O / M_H2 / 1000, 2) + ' m³/day at least, the water split'); }
    }
    return out;
  }

  /* ------------------------------------------------------------ the spec as numbers, for key results (November 14)
     A key result can read a line's spec values and the values worked out from them (RD's spec and specCalc measures),
     and keep to orders of a type, or with a spec value (scope.type, scope.spec). These name them, with their units;
     rdcore reads the values by key and works out the same numbers (RD.ordCalc), and test/orders.js compares the two,
     and these with what specCalcs shows on the order. per: 'unit', each piece, stack or system; 'line', the line in all.
     like: the same value on another type, so a key result reading several types picks it (membrane m² on a membrane
     order and on a CCM order), else its own key */
  const CCM_NUMS = [['memArea', 'Membrane area', 'cm²', 'unit'], ['actArea', 'Active area', 'cm²', 'unit'], ['actShare', 'Active share', '%', 'unit'],
    ['border', 'Catalyst-free border, a side', 'mm', 'unit'], ['memM2', 'Membrane for the order', 'm²', 'line'], ['anMg', 'Anode metal, each', 'mg', 'unit'],
    ['anG', 'Anode metal for the order', 'g', 'line'], ['caMg', 'Cathode metal, each', 'mg', 'unit'], ['caG', 'Cathode metal for the order', 'g', 'line']];
  const CALC_NUMS = {
    membrane: [['areaEach', 'Area of each sample or roll', 'cm²', 'unit', 'memArea'], ['m2', 'Area for the order', 'm²', 'line', 'memM2']],
    ccm: CCM_NUMS, uccm: CCM_NUMS, mea: CCM_NUMS,
    stack: [['current', 'Rated current', 'A', 'unit'], ['h2', 'Hydrogen made', 'kg/day', 'unit'], ['limitKw', 'Power at the voltage limit', 'kW', 'unit'],
      ['powerOrder', 'Rated power for the order', 'kW', 'line'], ['h2Order', 'Hydrogen made, for the order', 'kg/day', 'line']],
    system: [['h2', 'Hydrogen made', 'kg/day', 'unit'], ['water', 'Water used', 'm³/day', 'unit'], ['powerOrder', 'Rated power for the order', 'kW', 'line'],
      ['h2Order', 'Hydrogen made, for the order', 'kg/day', 'line']]
  };
  /* could a group or field be shown for this type (a membrane's samples or rolls; a MEA's layers, never a UCCM's)? */
  const SHOWN_SP = [{}, { form: 'roll' }];
  function canShow(w, kind) { return !w || SHOWN_SP.some((sp) => w(sp, kind)); }
  /* a value for the line in all, not one unit's: the rolls of roll goods, the test cells built extra */
  const SPEC_LINE = { rolls: 1, testCells: 1 };
  /* a type's sizes, an axis at a time: [{ key, axis, label, unit, group, per }] */
  function specNumFields(kind) {
    const out = [], seen = {};
    specOf(kind).filter((g) => canShow(g.when, kind)).forEach((g) => g.fields.forEach((f) => {
      if (f.kind !== 'sizes' || !canShow(f.when, kind)) return;
      f.axes.forEach((a) => {
        if (seen[f.key + '|' + a]) return;
        seen[f.key + '|' + a] = 1;
        out.push({ key: f.key, axis: a, label: (f.name || f.label) + (f.axes.length > 1 ? ', ' + (AXIS_WORD[a] || a).toLowerCase() : ''), unit: f.unit || '', group: g.group, per: SPEC_LINE[f.key] ? 'line' : 'unit' });
      });
    }));
    return out;
  }
  /* what can be worked out from a type's spec: [{ calc, label, unit, per, like }] */
  function calcFields(kind) { return (CALC_NUMS[kind] || []).map((c) => ({ calc: c[0], label: c[1], unit: c[2], per: c[3], like: c[4] || c[0] })); }
  /* ------------------------------------------------------------ units a value can be shown in (November 15)
     "Sometimes m² makes sense and sometimes cm²": a key result reading a spec value, one worked out from it or a
     requirement's reading can show it in another unit of the same kind; the value is converted, never relabeled. Each
     family: [unit, its size in the family's base]. Types read together may come in different units of one family (cm²
     on a CCM, m² on roll goods): each is converted to the KPI's. Aliases as people type them (m2, sq ft, um) */
  const UNIT_SETS = [
    ['area', [['mm²', 1e-6], ['cm²', 1e-4], ['m²', 1], ['in²', 0.00064516], ['ft²', 0.09290304]]],
    ['length', [['µm', 1e-6], ['mil', 25.4e-6], ['mm', 1e-3], ['cm', 1e-2], ['in', 0.0254], ['m', 1]]],
    ['volume', [['mm³', 1e-9], ['cm³', 1e-6], ['mL', 1e-6], ['L', 1e-3], ['m³', 1]]],
    ['mass', [['mg', 1e-6], ['g', 1e-3], ['kg', 1], ['lb', 0.45359237]]],
    ['power', [['W', 1e-3], ['kW', 1], ['MW', 1000]]],
    ['current', [['mA', 1e-3], ['A', 1]]],
    ['voltage', [['mV', 1e-3], ['V', 1]]],
    ['current density', [['mA/cm²', 1e-3], ['A/cm²', 1]]],
    ['loading', [['mg/cm²', 1], ['g/m²', 0.1]]],
    ['pressure', [['kPa', 0.01], ['bar', 1], ['MPa', 10], ['psi', 0.0689475729]]],
    ['hydrogen', [['g/day', 1e-3], ['kg/day', 1], ['kg/h', 24]]],
    ['water', [['L/day', 1e-3], ['m³/day', 1]]]
  ];
  const UNIT_AT = {};
  UNIT_SETS.forEach((s) => s[1].forEach((u) => { UNIT_AT[u[0]] = { set: s[0], f: u[1] }; }));
  const UNIT_ALIAS = { m2: 'm²', 'sqm': 'm²', 'sq m': 'm²', 'sq. m': 'm²', 'm^2': 'm²', 'square meter': 'm²', 'square meters': 'm²', 'square metre': 'm²', 'square metres': 'm²', 'sq meters': 'm²', 'sq metres': 'm²',
    cm2: 'cm²', 'cm^2': 'cm²', 'sq cm': 'cm²', mm2: 'mm²', 'mm^2': 'mm²', in2: 'in²', 'sq in': 'in²', ft2: 'ft²', 'sq ft': 'ft²', sqft: 'ft²', 'sq. ft': 'ft²', 'square foot': 'ft²', 'square feet': 'ft²', 'sq feet': 'ft²',
    um: 'µm', 'μm': 'µm', micron: 'µm', microns: 'µm', mils: 'mil', mm3: 'mm³', cm3: 'cm³', cc: 'cm³', ml: 'mL', l: 'L', m3: 'm³', 'm^3': 'm³', lbs: 'lb', w: 'W', kw: 'kW', mw: 'MW',
    ma: 'mA', a: 'A', mv: 'mV', v: 'V', 'ma/cm2': 'mA/cm²', 'a/cm2': 'A/cm²', 'mg/cm2': 'mg/cm²', 'g/m2': 'g/m²', kpa: 'kPa', mpa: 'MPa', 'g/d': 'g/day', 'kg/d': 'kg/day', 'l/day': 'L/day', 'm3/day': 'm³/day' };
  /* a unit as the table writes it, or '' when it isn't one the table knows */
  function unitKey(u) {
    const t = String(u == null ? '' : u).trim();
    if (!t) return '';
    if (UNIT_AT[t]) return t;
    const lo = t.toLowerCase().replace(/\s+/g, ' ');
    const a = UNIT_ALIAS[lo] || UNIT_ALIAS[lo.replace(/ /g, '')];
    if (a) return a;
    const hit = Object.keys(UNIT_AT).find((k) => k.toLowerCase() === lo);
    return hit || '';
  }
  /* the units a value in this unit can be shown in, its own family's (none when the table doesn't know it) */
  function unitChoices(u) { const k = unitKey(u), at = k ? UNIT_AT[k] : null; return at ? UNIT_SETS.find((s) => s[0] === at.set)[1].map((x) => x[0]) : []; }
  /* what to multiply a value in one unit by to have it in another: 1 for the same unit, null when they aren't of one kind */
  function unitFactor(from, to) {
    const a = unitKey(from), b = unitKey(to);
    if (!a || !b) return String(from || '').trim() === String(to || '').trim() ? 1 : null;
    if (a === b) return 1;
    const x = UNIT_AT[a], y = UNIT_AT[b];
    return x.set === y.set ? Number((x.f / y.f).toPrecision(12)) : null;
  }
  /* a line ordered in an area unit (40 m², 2,000 cm², 500 ft²): its quantity in m²; null for any other unit */
  function areaQty(l) {
    const u = unitKey(l && l.unit), q = num(l && l.qty);
    return u && UNIT_AT[u].set === 'area' && q != null && q > 0 ? Number((q * UNIT_AT[u].f).toPrecision(12)) : null;
  }
  /* the units on a line, for a total of one unit's value (a key result's Total counts every unit): roll goods, their
     rolls, at least one, as their m² is worked out; else its quantity, or null */
  function specUnits(P, l) {
    const sp = rec(l && l.spec) ? l.spec : {};
    if (lineKind(P, l) === 'membrane' && sp.form === 'roll') { const n = val1(sp, 'rolls'); return n != null && n > 0 ? n : 1; }
    const q = num(l && l.qty);
    return q != null && q > 0 ? q : null;
  }
  /* one of them for a line, as a number (null when its inputs aren't given) */
  function calcNum(P, l, key) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {}, q = num(l && l.qty);
    const area = (k) => { const f = fieldOf(kind, k); return f ? dimArea(f, sp[k]) : null; };
    const lw = (k) => (rec(sp[k]) && num(sp[k].L) != null && num(sp[k].W) != null ? sp[k] : null);
    const perQ = (x, f) => (x != null && q > 0 ? x * q / f : null);
    let r = null;
    if (kind === 'membrane') {
      /* the membrane for the order, in m²: roll goods' rolls, samples' size × their number, else (November 15) a quantity
         ordered in an area unit (40 m² of HP membrane with no sizes given). One sample's area, or one roll's, in cm² */
      let each = null, m2 = null;
      if (sp.form === 'roll') { const w = val1(sp, 'rollW'), len = val1(sp, 'rollL'), n = val1(sp, 'rolls'); if (w != null && len != null) { each = w * len * 10; m2 = w / 1000 * len * (n || 1); } }
      else { each = area('size'); m2 = perQ(each, 10000); }
      if (m2 == null) m2 = areaQty(l);
      r = key === 'areaEach' ? each : key === 'm2' ? m2 : null;
    } else if (kind === 'ccm' || kind === 'uccm' || kind === 'mea') {
      const am = area('membrane'), aa = area('active'), m = lw('membrane'), a = lw('active');
      const metal = (k) => { const x = val1(sp, k); return x != null && aa != null ? x * aa : null; };
      r = { memArea: am, actArea: aa, actShare: am && aa != null ? 100 * aa / am : null, border: m && a ? ((m.L - a.L) + (m.W - a.W)) / 4 : null, memM2: perQ(am, 10000),
        anMg: metal('anLoad'), anG: perQ(metal('anLoad'), 1000), caMg: metal('caLoad'), caG: perQ(metal('caLoad'), 1000) }[key];
    } else if (kind === 'stack') {
      const cells = val1(sp, 'cells'), act = val1(sp, 'active'), j = val1(sp, 'j'), v = val1(sp, 'cellV'), I = act != null && j != null ? act * j : null;
      const h = I != null && cells != null ? I * cells / (2 * FARADAY) * M_H2 * 86.4 : null;
      r = { current: I, h2: h, h2Order: perQ(h, 1), limitKw: I != null && cells != null && v != null ? I * cells * v / 1000 : null, powerOrder: perQ(val1(sp, 'power'), 1) }[key];
    } else if (kind === 'system') {
      const pw = val1(sp, 'power'), sec = val1(sp, 'sec'), h = pw != null && sec ? pw * 24 / sec : null;
      r = { h2: h, h2Order: perQ(h, 1), water: h != null ? h * M_H2O / M_H2 / 1000 : null, powerOrder: perQ(pw, 1) }[key];
    }
    return r == null ? null : cleanNum(r);
  }
  /* the spec values a type's orders have, to keep a key result to one: [{ key, axis?, v, def?, opts?, label, n }], n
     orders each; a size of one value (its axis), a choice (unset or not one of its options, its default), a flag that
     is on. A key result keeps the filter as given but its label and count (RD's scope.spec) */
  function specFilters(P, orders, kind) {
    const fields = [], out = [], by = {};
    specOf(kind).forEach((g) => g.fields.forEach((f) => {
      const ok = f.kind === 'choice' || f.kind === 'flag' || (f.kind === 'sizes' && f.axes.length === 1);
      if (ok && !fields.some((x) => x.key === f.key)) fields.push(f);
    }));
    arr(orders).forEach((o) => {
      if (!rec(o) || o.cancelled) return;
      const mine = {};
      arr(o.lines).forEach((l) => {
        if (lineKind(P, l) !== kind) return;
        const sp = rec(l.spec) ? l.spec : {}, shown = {};
        specFields(kind, sp).forEach((f) => { shown[f.key] = 1; });
        fields.forEach((f, at) => {
          if (!shown[f.key]) return;
          let v = null, label = '', ord = 0;
          if (f.kind === 'choice') { v = choiceOf(f, sp); ord = f.opts.findIndex((x) => x[0] === v); if (ord < 0) return; label = (f.name || f.label) + ': ' + f.opts[ord][1]; }
          else if (f.kind === 'flag') { if (!flagOf(f, sp)) return; v = true; label = f.label; }
          else { v = rec(sp[f.key]) ? num(sp[f.key][f.axes[0]]) : null; if (v == null) return; ord = v; label = (f.name || f.label) + ': ' + groupNum(v) + (f.unit ? ' ' + f.unit : ''); }
          const id = f.key + '|' + String(v);
          if (!by[id]) { by[id] = { key: f.key, v: v, label: label, n: 0, at: at, ord: ord }; if (f.kind === 'sizes') by[id].axis = f.axes[0]; if ((f.kind === 'choice' || f.kind === 'flag') && f.def) by[id].def = f.def; if (f.kind === 'choice') by[id].opts = f.opts.map((x) => x[0]); out.push(by[id]); }
          if (!mine[id]) { mine[id] = 1; by[id].n++; }
        });
      });
    });
    out.sort((a, b) => a.at - b.at || a.ord - b.ord);                 // the sheet's order of fields; options in order, sizes smallest first
    return out.map((x) => { const r = { key: x.key, v: x.v, label: x.label, n: x.n }; if (x.axis) r.axis = x.axis; if (x.def != null) r.def = x.def; if (x.opts) r.opts = x.opts; return r; });
  }

  /* the checks a line's spec makes (decided November 13: ticked by default; each a requirement as if typed in, so it
     becomes a target in Execution). Each has a key, stable for its line, and is made once its inputs are given */
  function specChecks(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {}, out = [];
    if (!kind || !l) return out;
    const shown = {}; specFields(kind, sp).forEach((f) => { shown[f.key] = f; });
    const v = (k) => (shown[k] ? val1(sp, k) : null), t = (k) => (shown[k] ? tolOf(sp, k) : null);
    const sid = (key) => 'rs-' + l.id + '-' + key;
    const add = (key, req) => { out.push({ key: key, req: req }); };
    const kpi = (key, name, dir, target, unit, stat, on) => { const q = { type: 'kpi', name: name, targetType: stat ? 'statistical' : 'demonstration', direction: dir, unit: unit, sampleId: on || '', target: target }; if (stat) q.statistic = stat; add(key, q); };
    const sizes = (k, name, withArea) => {
      const f = shown[k], x = sp[k];
      if (!f || !rec(x) || !f.tol || num(x.tol) == null || f.axes.some((a) => num(x[a]) == null)) return;
      if (f.axes.length === 1) { add(k, { type: 'dim', name: name, spec: 'tol', nominal: x[f.axes[0]], tol: x.tol, unit: f.unit, sampleId: '' }); return; }
      const axes = {};
      f.axes.forEach((a) => { axes[a] = { nominal: x[a], tol: x.tol, unit: f.unit }; });
      const q = { type: 'dim', name: name, shape: f.axes.length === 3 ? 'lwt' : 'lw', spec: 'tol', axes: axes, sampleId: '' };
      if (withArea) q.calc = { A: 'cm²' };
      add(k, q);
    };
    const atMost = (k, name, unit) => { const x = v(k); if (x != null) add(k, { type: 'dim', name: name, spec: 'max', limit: x, unit: unit, sampleId: '' }); };
    const loading = (k, name) => { const x = v(k), tl = t(k); if (x != null) kpi(k, name, tl != null ? 'range' : 'up', tl != null ? { lo: cleanNum(x - tl), hi: cleanNum(x + tl) } : x, 'mg/cm²', 'average'); };
    const pf = (key, name, on) => add(key, { type: 'passfail', name: name, criterion: '', on: on || 'each' });
    if (kind === 'membrane') {
      if (sp.form !== 'roll') sizes('size', 'Dimensions', true);
      sizes('thick', 'Thickness');
      add('coa', { type: 'doc', name: 'Certificate of analysis' });
    }
    if (kind === 'ccm' || kind === 'uccm' || kind === 'mea') {
      loading('anLoad', 'Anode loading');
      loading('caLoad', 'Cathode loading');
      sizes('membrane', 'Membrane area', true);
      sizes('active', 'Active area', true);
      atMost('reg', 'Anode to cathode registration', 'mm');
      pf('visual', 'No pinholes, cracks or bare spots');
      const tc = v('testCells'), tv = v('testV');
      if (tc != null && tc > 0) add('testCells', { type: 'samples', name: 'Test cells', count: tc, per: 'order', shipped: false });
      if (tv != null) kpi('testV', 'Cell voltage' + (v('testJ') != null ? ' at ' + groupNum(v('testJ')) + ' A/cm²' : ''), 'down', tv, 'V', 'max', tc != null && tc > 0 ? sid('testCells') : '');
      if (kind !== 'ccm') {
        sizes('frame', 'Frame outer size');
        atMost('offset', 'Frame to active area offset', 'mm');
        pf('leak', 'Frame seal leak test');
        sizes('thick', kind === 'mea' ? 'MEA thickness' + (choiceOf(fieldOf(kind, 'assembly'), sp) === 'bonded' ? ', bonded' : '') : 'Thickness');
        if (kind === 'mea' && v('contactR') != null) kpi('contactR', 'Contact resistance, anode layer', 'down', v('contactR'), 'mΩ·cm²', 'max');
        if (shown.drawing && String(sp.drawing || '').trim()) add('drawing', { type: 'doc', name: 'Drawing ' + String(sp.drawing).trim() + ', signed off' });
      }
      add('coa', { type: 'doc', name: 'Certificate of analysis' + (kind === 'ccm' ? ', with loading maps' : '') });
    }
    if (kind === 'stack') {
      const runs = v('runs');
      if (runs != null && runs > 0) add('runs', { type: 'samples', name: 'Factory test runs', count: runs, per: 'unit', shipped: false });
      const on = runs != null && runs > 0 ? sid('runs') : '';
      if (v('power') != null) kpi('power', 'Stack power at rated current', 'up', v('power'), 'kW', 'min', on);
      if (v('cellV') != null) kpi('cellV', 'Cell voltage ' + (v('j') != null ? 'at ' + groupNum(v('j')) + ' A/cm²' : 'at rated current'), 'down', v('cellV'), 'V', 'max', on);
      if (v('pressure') != null) kpi('pressure', 'H₂ outlet pressure', 'up', v('pressure'), 'bar', '');
      if (v('h2o2') != null) kpi('h2o2', 'H₂ in O₂ at rated current', 'down', v('h2o2'), '%', 'max', on);
      sizes('height', 'Stack height');
      if (v('leakBar') != null) pf('leak', 'Leak test at ' + groupNum(v('leakBar')) + ' bar');
      add('fat', { type: 'doc', name: 'Factory test report' });
    }
    if (kind === 'system') {
      const pw = v('power'), sec = v('sec');
      if (pw != null && sec) { const h = pw * 24 / sec; kpi('h2', 'H₂ production at rated power', 'up', h >= 10 ? Math.floor(h) : Math.floor(h * 10) / 10, 'kg/day', ''); }
      if (sec != null) kpi('sec', 'Specific energy at rated power', 'down', sec, 'kWh/kg', '');
      if (v('purity') != null) kpi('purity', 'H₂ purity', 'up', v('purity'), '%', '');
      if (v('dPressure') != null) kpi('dPressure', 'Delivery pressure', 'up', v('dPressure'), 'bar', '');
      pf('fat', 'Factory acceptance test', 'once');
      add('docs', { type: 'doc', name: 'P&ID, electrical drawings and O&M manual' });
      const codes = ['nfpa2', 'iso22734', 'ul', 'asme', 'ce'].filter((k) => shown[k] && sp[k] === true).map((k) => shown[k].label);
      if (codes.length) add('certs', { type: 'doc', name: 'Certificates: ' + codes.join(', ') });
    }
    return out;
  }
  /* the requirements an order's lines make from their specs: id rs-<line>-<check>, on their own line, fromSpec naming
     both; a check unticked (line.unchecked) is left out, and one read on a sample count left out reads every unit */
  function specReqs(P, o) {
    const out = [];
    arr(o && o.lines).forEach((l) => {
      const off = Array.isArray(l.unchecked) ? l.unchecked : [];
      specChecks(P, l).forEach((c) => { if (off.indexOf(c.key) < 0) out.push(Object.assign({ id: 'rs-' + l.id + '-' + c.key }, c.req, { lineIds: [l.id], fromSpec: { lineId: l.id, key: c.key } })); });
    });
    const ids = {};
    out.forEach((q) => { ids[q.id] = 1; });
    out.forEach((q) => { if (q.sampleId && !ids[q.sampleId]) q.sampleId = ''; });
    return out;
  }
  /* an order's requirements: those its specs make, then those typed in */
  function withSpecReqs(P, o) { return specReqs(P, o).concat(arr(o && o.requirements).filter((q) => !(rec(q) && q.fromSpec))); }
  /* asked beyond the catalog: a requirement typed in, or a spec value off the model's catalog spec (offCatalog, set when
     the order is saved). A From stock order skips Technical agreement without either: the checks its spec makes are
     the type's own */
  function needsAgreement(o) { return arr(o && o.requirements).some((q) => rec(q) && !q.fromSpec) || !!(o && o.offCatalog); }
  /* what a line's spec has wrong: '' when it's fine */
  function specProblem(P, l) {
    const kind = lineKind(P, l), sp = rec(l && l.spec) ? l.spec : {};
    const fs = specFields(kind, sp).concat(shipsOf(kind));
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i], box = shipsOf(kind).indexOf(f) >= 0 ? (rec(l && l.ships) ? l.ships : {}) : sp;
      if (f.kind === 'sizes') { const p = sizesProblem(Object.assign({}, f, { label: fieldName(f) }), box[f.key]); if (p) return p; }
      if (f.kind === 'choice' && box[f.key] != null && box[f.key] !== '' && !f.opts.some((o2) => o2[0] === box[f.key])) return fieldName(f) + ' isn’t one of its choices.';
    }
    return '';
  }

  /* ------------------------------------------------------------ objectives and products */
  function flags(obj) {
    const f = obj && rec(obj.orders) ? obj.orders : null;
    return { takes: !!(f && f.takes), delivers: !!(f && f.delivers), productIds: f && Array.isArray(f.productIds) ? f.productIds.slice() : [] };
  }
  function processOfProduct(P, productId) {
    const p = arr(P && P.products).find((x) => x.id === productId);
    return p && typeof p.orderProcessId === 'string' ? p.orderProcessId : '';
  }
  /* the objectives that could deliver an order: R&D objectives switched on for the line's products, those whose
     quarter covers the ship date first (board 2.3: "Suggested: delivers Tera 25 stacks in Q4") */
  function deliverers(P, productIds, shipDay) {
    const want = arr(productIds).filter(Boolean);
    const biz = {};
    arr(P && P.divisions).forEach((d) => { if (d && d.kind === 'biz') biz[d.id] = 1; });
    const objs = arr(P && P.objectives).filter((o) => flags(o).delivers && !biz[o.divisionId]);   // R&D objectives deliver
    const score = (o) => {
      const f = flags(o);
      const hits = want.filter((id) => f.productIds.indexOf(id) >= 0).length;
      const inQ = num(shipDay) != null && num(o.plannedStart) != null && num(o.plannedEnd) != null && shipDay >= o.plannedStart && shipDay <= o.plannedEnd ? 1 : 0;
      return hits * 10 + inQ;
    };
    return objs.map((o) => ({ o: o, s: score(o) })).sort((a, b) => b.s - a.s || (num(a.o.order) || 0) - (num(b.o.order) || 0)).map((x) => ({ obj: x.o, match: want.length ? want.every((id) => flags(x.o).productIds.indexOf(id) >= 0) : false, score: x.s }));
  }
  function openOrdersOf(doc, objId) {
    return orderList(doc).filter((o) => (o.salesObjectiveId === objId || o.deliveringObjectiveId === objId) && !isClosed(o) && !o.cancelled);
  }

  /* ------------------------------------------------------------ money and lines */
  function lineTotal(l) { const q = num(l && l.qty), p = num(l && l.unitPrice); return q != null && p != null ? Math.round(q * p * 100) / 100 : 0; }
  /* a custom item: made to order, not in the catalog (an older line with only a description is not one) */
  function isCustom(l) { return !!(l && l.custom === true); }
  /* a line that is a unit of what ships: a catalog product or a custom item */
  function isUnitLine(l) { return !!(l && (l.productId || l.modelId || l.custom === true)); }
  /* the units among some lines: their products and custom items, or every quantity when there are none */
  function unitsIn(ls) { ls = arr(ls); return ls.filter(isUnitLine).reduce((a, l) => a + (num(l.qty) || 0), 0) || ls.reduce((a, l) => a + (num(l.qty) || 0), 0); }
  /* the lines a requirement applies to: those it names (lineIds), else every line */
  function reqLines(o, q) { const ls = arr(o && o.lines); return Array.isArray(q && q.lineIds) ? ls.filter((l) => q.lineIds.indexOf(l.id) >= 0) : ls; }
  /* "line 2", "lines 1 and 3"; '' when it applies to every line */
  function reqScope(o, q) {
    if (!Array.isArray(q && q.lineIds)) return '';
    const nos = [];
    arr(o && o.lines).forEach((l, i) => { if (q.lineIds.indexOf(l.id) >= 0) nos.push(String(i + 1)); });
    if (!nos.length) return 'no line';
    if (nos.length === arr(o.lines).length) return '';
    return (nos.length === 1 ? 'line ' : 'lines ') + F_list(nos);
  }
  function value(o) { return arr(o && o.lines).reduce((a, l) => a + lineTotal(l), 0); }
  function money(n) {
    if (num(n) == null) return '—';
    const neg = n < 0;
    const s = Math.abs(Math.round(n)).toLocaleString('en-US');
    return (neg ? '−$' : '$') + s;
  }
  function lineName(P, l) {
    if (!l) return '';
    const m = l.modelId ? arr(P && P.models).find((x) => x.id === l.modelId) : null;
    const p = l.productId ? arr(P && P.products).find((x) => x.id === l.productId) : null;
    return (m && m.name) || (p && p.name) || String(l.desc || '').trim() || 'Item';
  }
  /* one of them: "1 system", not "1 systems" (Patch 3); the units the app gives a line, and a few common ones */
  const ONE_UNIT = { samples: 'sample', pieces: 'piece', stacks: 'stack', systems: 'system', rolls: 'roll', units: 'unit', sheets: 'sheet' };
  function qtyText(q, unit) {
    const n = num(q) == null ? 0 : q;
    const s = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
    const u = n === 1 && typeof unit === 'string' && ONE_UNIT.hasOwnProperty(unit) ? ONE_UNIT[unit] : unit;
    return u ? s + (/^(%|°)/.test(u) ? '' : ' ') + u : s;
  }
  /* "2 × Tera 25-30-R5", "CM-50 membrane, 40 m²", "4 test articles" */
  function lineText(P, l) {
    const name = lineName(P, l);
    if (l && l.unit) return name + ', ' + qtyText(l.qty, l.unit);
    if (l && !isCustom(l) && !l.productId && !l.modelId && /^\d/.test(String(l.desc || ''))) return name;   // "4 test articles"; a custom "32-cell stack" keeps its count
    return qtyText(l && l.qty) + ' × ' + name;
  }
  function linesText(P, o) {
    const ls = arr(o && o.lines);
    if (!ls.length) return 'No lines';
    if (ls.length > 2) return lineText(P, ls[0]) + ' and ' + (ls.length - 1) + ' more';
    return ls.map((l) => lineText(P, l)).join(', ');
  }
  function shippedOf(o) {
    const out = {};
    arr(o && o.shipments).forEach((s) => arr(s && s.lines).forEach((x) => { if (x && x.lineId) out[x.lineId] = (out[x.lineId] || 0) + (num(x.qty) || 0); }));
    return out;
  }
  function shipInfo(o) {
    const got = shippedOf(o);
    const ls = arr(o && o.lines).filter((l) => (num(l.qty) || 0) > 0);
    const all = ls.length > 0 && ls.every((l) => (got[l.id] || 0) >= l.qty - 1e-9);
    const some = ls.some((l) => (got[l.id] || 0) > 0);
    const ships = arr(o && o.shipments).filter((s) => s && num(s.on) != null);
    const last = ships.length ? ships.reduce((a, s) => (s.on > a.on ? s : a), ships[0]) : null;
    return { got: got, all: all, some: some, last: last, ordered: ls.reduce((a, l) => a + l.qty, 0), shipped: ls.reduce((a, l) => a + Math.min(l.qty, got[l.id] || 0), 0) };
  }
  function paidSum(o) { return arr(o && o.payments).reduce((a, p) => a + (num(p && p.amount) || 0), 0); }
  /* what is still owed on the invoices sent; null before any is */
  function balance(o) {
    if (hasPlan(o)) {
      const amts = msAmounts(o), al = allocate(o);
      let sent = false, b = 0;
      planOf(o).forEach((m) => { if (sentInvoice(m)) { sent = true; b += amts[m.id] - (al.paid[m.id] || 0); } });
      return sent ? round2(b) : null;
    }
    return o && o.invoice && num(o.invoice.amount) != null ? Math.round((o.invoice.amount - paidSum(o)) * 100) / 100 : null;
  }
  function round2(x) { return Math.round(x * 100) / 100; }
  /* the day payments first covered the one invoice (rdcore ordPaidOn) */
  function paidOnOf(o) {
    const amt = o && rec(o.invoice) ? num(o.invoice.amount) : null;
    if (amt == null) return null;
    const ps = arr(o.payments).filter((p) => rec(p) && num(p.on) != null).slice().sort((a, b) => a.on - b.on);
    for (let i = 0, sum = 0; i < ps.length; i++) { sum += num(ps[i].amount) || 0; if (sum >= amt - 0.005) return ps[i].on; }
    return null;
  }

  /* ------------------------------------------------------------ payment schedules (Patch 3, board 5.6)
     o.payPlan: [{ id, share (percent), at (the id of the step whose completion invoices it), invoice?: { number,
     amount, on, dueOn, by, at } }]. Each milestone is its own invoice, its share of the order's value (the last one
     not sent takes what is left, so they add up to it); a payment names the invoice it pays (invoiceId). Without a
     schedule an order keeps its one invoice (o.invoice), as before. */
  function planOf(o) { return arr(o && o.payPlan).filter(rec); }
  function hasPlan(o) { return planOf(o).length > 0; }
  function sentInvoice(m) { return rec(m) && rec(m.invoice) && num(m.invoice.on) != null ? m.invoice : null; }
  /* a milestone in words, from its step: "With the order", "On shipping", "On delivery", else the step's name */
  function msName(stepsList, at) {
    const s = arr(stepsList).find((x) => rec(x) && x.id === at);
    if (!s) return 'A step no longer in the process';
    return s.done === 'added' ? 'With the order' : s.done === 'shipped' ? 'On shipping' : s.done === 'accepted' ? 'On delivery' : s.name || 'Step';
  }
  /* each milestone's amount: the invoice's once sent, else its share of the value; the last not sent takes what is
     left when the shares add up to 100% */
  function msAmounts(o) {
    const ms = planOf(o), V = round2(value(o)), out = {};
    let lastOpen = -1;
    ms.forEach((m, k) => { const inv = sentInvoice(m); out[m.id] = inv && num(inv.amount) != null ? inv.amount : round2(V * (num(m.share) || 0) / 100); if (!inv) lastOpen = k; });
    if (lastOpen >= 0 && Math.abs(ms.reduce((a, m) => a + (num(m.share) || 0), 0) - 100) <= 0.01) {
      const others = ms.reduce((a, m, k) => a + (k === lastOpen ? 0 : out[m.id]), 0);
      out[ms[lastOpen].id] = Math.max(0, round2(V - others));
    }
    return out;
  }
  /* the payments against the invoices sent: each pays the invoice it names first, then (as does one naming none) the
     oldest still open; payments without a date wait. { paid: { id: amount }, paidOn: { id: day it was covered } } */
  function allocate(o) {
    const sent = planOf(o).map((m, k) => ({ m: m, k: k, inv: sentInvoice(m) })).filter((x) => x.inv);
    sent.sort((a, b) => a.inv.on - b.inv.on || a.k - b.k);
    const left = {}, paid = {}, paidOn = {};
    sent.forEach((x) => { left[x.m.id] = Math.max(0, num(x.inv.amount) || 0); paid[x.m.id] = 0; });
    const ps = arr(o && o.payments).map((p, k) => ({ p: p, k: k })).filter((x) => rec(x.p) && num(x.p.on) != null && (num(x.p.amount) || 0) > 0);
    ps.sort((a, b) => a.p.on - b.p.on || a.k - b.k);
    ps.forEach((x) => {
      let a = x.p.amount;
      const own = x.p.invoiceId && Object.prototype.hasOwnProperty.call(left, x.p.invoiceId) ? [x.p.invoiceId] : [];
      own.concat(sent.map((y) => y.m.id).filter((id) => own.indexOf(id) < 0)).forEach((id) => {
        if (a <= 0.005 || left[id] <= 0.005) return;
        const take = Math.min(a, left[id]);
        left[id] = round2(left[id] - take); paid[id] = round2(paid[id] + take); a = round2(a - take);
        if (left[id] <= 0.005 && paidOn[id] == null) paidOn[id] = x.p.on;
      });
    });
    return { paid: paid, paidOn: paidOn };
  }
  /* the process's schedule for a new order on it: its milestones on steps it has, when they add up to 100% */
  function planFor(proc, list) {
    const ms = arr(proc && proc.pay).filter((m) => rec(m) && num(m.share) > 0 && arr(list).some((s) => rec(s) && s.id === m.at));
    const sum = ms.reduce((a, m) => a + m.share, 0);
    return ms.length && Math.abs(sum - 100) <= 0.01 ? ms.map((m, k) => ({ id: m.id || 'm-' + (k + 1), share: m.share, at: m.at })) : [];
  }
  /* the steps a milestone can be invoiced at: any but the Invoiced and Paid steps */
  function msSteps(list) { return arr(list).filter((s) => rec(s) && s.done !== 'invoiced' && s.done !== 'paid'); }
  /* the invoices, one per milestone (or the order's one invoice once sent): its amount, when it is (or was) sent and
     due, what is paid of it and when it was covered; ready once its step is done */
  function invoices(o, rows) {
    if (!hasPlan(o)) {
      const inv = o && rec(o.invoice) && num(o.invoice.on) != null ? o.invoice : null;
      if (!inv) return [];
      const amt = num(inv.amount), bal = balance(o);
      return [{ id: 'inv', mid: '', name: 'Invoice', share: 100, at: '', step: '', invoiced: true, ready: true, number: inv.number || '', amount: amt, on: inv.on, dueOn: num(inv.dueOn), by: inv.by || '',
        plannedOn: inv.on, plannedDue: num(inv.dueOn), paid: amt != null ? round2(Math.min(amt, paidSum(o))) : round2(paidSum(o)), balance: bal, paidOn: paidOnOf(o) }];
    }
    rows = rows || steps(o);
    const amounts = msAmounts(o), al = allocate(o), terms = num(o.terms) || 0;
    return planOf(o).map((m) => {
      const r = rows.find((x) => x.id === m.at) || null, inv = sentInvoice(m);
      const plannedOn = inv ? inv.on : r ? (r.done ? r.on : r.due) : null;
      return { id: m.id, mid: m.id, name: msName(o.steps, m.at), share: num(m.share), at: m.at, step: r ? r.name : '', invoiced: !!inv, ready: !!(r && r.done),
        number: inv ? inv.number || '' : '', amount: amounts[m.id], on: inv ? inv.on : null, dueOn: inv ? num(inv.dueOn) : null, by: inv ? inv.by || '' : '',
        plannedOn: plannedOn, plannedDue: inv && num(inv.dueOn) != null ? inv.dueOn : plannedOn != null ? plannedOn + terms : null,
        paid: inv ? al.paid[m.id] || 0 : 0, balance: inv ? round2(amounts[m.id] - (al.paid[m.id] || 0)) : null, paidOn: inv && al.paidOn[m.id] != null ? al.paidOn[m.id] : null };
    });
  }
  /* the schedule's last invoice day (sent, else its step's date) and, once all are sent, the last due date */
  function planDays(o, list, st, dueOf) {
    let last = null, lastDue = null, all = true;
    planOf(o).forEach((m) => {
      const inv = sentInvoice(m);
      let d = null;
      if (inv) { d = inv.on; if (num(inv.dueOn) != null && (lastDue == null || inv.dueOn > lastDue)) lastDue = inv.dueOn; }
      else { all = false; const j = list.findIndex((s) => rec(s) && s.id === m.at); d = j < 0 ? null : st[j].done ? st[j].on : dueOf(list[j]); }
      if (d != null && (last == null || d > last)) last = d;
    });
    return { last: last, lastDue: all ? lastDue : null };
  }

  /* ------------------------------------------------------------ people */
  function slug(s) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  /* the roster's leads of a division: by division, by unit, or a legacy leadOf name (mods/pull's rule) */
  function leadsOf(users, P, divId) {
    const d = arr(P && P.divisions).find((x) => x.id === divId);
    return arr(users).filter((u) => u && !u.disabled && low(u.orgRole) === 'lead' && (
      arr(u.leadDivisions).indexOf(divId) >= 0 ||
      (d && d.unitId && arr(u.leadUnits).indexOf(d.unitId) >= 0) ||
      (d && arr(u.leadOf).some((x) => x === divId || slug(x) === slug(d.name))))).map((u) => low(u.email));
  }
  function roleHolders(users, role) { return arr(users).filter((u) => u && !u.disabled && low(u.orgRole) === role).map((u) => low(u.email)); }
  function objOf(P, id) { return arr(P && P.objectives).find((o) => o.id === id) || null; }
  function ownersOf(P, objId) {
    const o = objOf(P, objId);
    if (!o) return [];
    const raw = Array.isArray(o.owner) ? o.owner : o.owner ? [o.owner] : [];
    return raw.map(low).filter(Boolean);
  }
  /* who approves a step: a role follows whoever holds it now */
  function approversOf(step, o, P, users) {
    const a = step && step.approver;
    if (!rec(a) || !a.kind) return [];
    if (a.kind === 'person') return a.email ? [low(a.email)] : [];
    if (a.kind === 'cto' || a.kind === 'ceo') return roleHolders(users, a.kind);
    if (a.kind === 'lead') {
      const obj = objOf(P, o && o.deliveringObjectiveId);
      return obj ? leadsOf(users, P, obj.divisionId) : [];
    }
    return [];
  }
  function approverText(step, o, P, users, name) {
    const a = step && step.approver;
    if (!rec(a) || !a.kind) return 'None';
    const who = approversOf(step, o, P, users).map((e) => (name ? name(e) : e));
    if (a.kind === 'person') return who[0] || 'A named person';
    const role = a.kind === 'cto' ? 'The CTO' : a.kind === 'ceo' ? 'The CEO' : 'Lead of the delivering division';
    return role;
  }
  /* may this person edit order processes? Sales leads (a lead of any business division), the CTO and the CEO */
  function canEditProcesses(viewer, users, P) {
    if (!viewer || !viewer.email) return false;
    const r = low(viewer.orgRole);
    if (r === 'cto' || r === 'ceo') return true;
    if (r !== 'lead') return false;
    const me = low(viewer.email);
    return arr(P && P.divisions).filter((d) => d && d.kind === 'biz').some((d) => leadsOf(users, P, d.id).indexOf(me) >= 0);
  }

  /* who changes an objective's tracking rule (November 10): its owners and its division's leaders; the CTO and CEO
     anywhere */
  function canEditRule(viewer, objId, users, P) {
    if (!viewer || !viewer.email) return false;
    const r = low(viewer.orgRole), me = low(viewer.email);
    if (r === 'cto' || r === 'ceo') return true;
    if (ownersOf(P, objId).indexOf(me) >= 0) return true;
    const obj = objOf(P, objId);
    return !!obj && leadsOf(users, P, obj.divisionId).indexOf(me) >= 0;
  }

  /* ------------------------------------------------------------ the steps of one order */
  function hasRequirements(o) { return arr(o && o.requirements).length > 0; }
  /* delivered: the customer received it and didn't reject it (a rejection leaves Delivered open, November 13) */
  function rejected(o) { return !!(o && rec(o.acceptance) && num(o.acceptance.on) != null && o.acceptance.verdict === 'rejects'); }
  function delivered(o) { return !!(o && rec(o.acceptance) && num(o.acceptance.on) != null && o.acceptance.verdict !== 'rejects'); }
  function answered(o) { const a = o && o.agreement; return !!(a && (a.answer === 'agree' || a.answer === 'deviate')); }
  function stepIndex(o, done) { return arr(o && o.steps).findIndex((s) => s && s.done === done); }
  function agreeStep(o) { const i = stepIndex(o, 'answer'); return i >= 0 ? o.steps[i] : null; }
  function needsApproval(o, P, users) {
    const s = agreeStep(o);
    return !!(s && rec(s.approver) && s.approver.kind && !(s.skipped));
  }
  function approvalState(o) { const a = o && o.agreement; return a && rec(a.approval) ? a.approval.state || '' : ''; }
  /* the ship date the plan follows: technical's agreed date once it holds (no later than asked, a tentative
     date, or the customer accepted it), else the date the customer asked for */
  function committedShip(o) {
    const asked = num(o && o.shipBy);
    const a = answered(o) ? o.agreement : null;
    const agreed = a ? num(a.shipOn) : null;
    if (agreed == null) return asked;
    if (asked == null || agreed <= asked || o.firmness === 'tentative' || a.customer === 'accepted') return agreed;
    return asked;
  }
  /* an agreed date later than a need or want date, not yet accepted by the customer */
  function datePending(o) {
    const a = answered(o) ? o.agreement : null;
    if (!a || num(a.shipOn) == null || num(o.shipBy) == null) return false;
    return a.shipOn > o.shipBy && o.firmness !== 'tentative' && a.customer !== 'accepted';
  }
  function deviationPending(o) {
    const a = answered(o) ? o.agreement : null;
    if (!a || a.customer === 'accepted' || a.customer === 'declined') return false;
    return a.answer === 'deviate' || datePending(o);
  }
  /* is a step done, and when and by whom? */
  function stepState(o, s, P, users) {
    if (s.skipped && rec(s.skipped)) return { done: true, skipped: true, on: num(s.skipped.on), by: s.skipped.by || '', reason: s.skipped.reason || '' };
    if (s.done === 'answer' && s.skipCatalog && !needsAgreement(o) && !o.agreement) return { done: true, skipped: true, auto: true, on: num(o.receivedOn), by: '', reason: 'Catalog items with no added requirements' };
    switch (s.done) {
      case 'added': return { done: true, on: num(o.receivedOn), by: o.createdBy || '' };
      case 'answer': {
        if (!answered(o)) return { done: false };
        const a = o.agreement;
        if (rec(s.approver) && s.approver.kind) {
          if (!(rec(a.approval) && a.approval.state === 'approved')) return { done: false, answeredOn: num(a.on) };
          return { done: true, on: num(a.approval.on), by: a.approval.by || '', answeredOn: num(a.on), answeredBy: a.by || '' };
        }
        return { done: true, on: num(a.on), by: a.by || '' };
      }
      case 'manual': return num(s.doneOn) != null ? { done: true, on: s.doneOn, by: s.doneBy || '', note: s.note || '', report: rec(s.report) ? s.report : null } : { done: false };
      case 'shipped': { const si = shipInfo(o); return si.all ? { done: true, on: si.last ? si.last.on : null, by: si.last ? si.last.by || '' : '' } : { done: false, partial: si.some }; }
      case 'accepted': return delivered(o) ? { done: true, on: o.acceptance.on, by: o.acceptance.by || '' } : { done: false, rejected: rejected(o) };
      case 'invoiced': {
        /* a schedule: every milestone's invoice sent, the last of them its date */
        if (hasPlan(o)) {
          const sent = planOf(o).map(sentInvoice);
          if (!sent.every(Boolean)) return { done: false, partial: sent.some(Boolean) };
          const last = sent.reduce((a, x) => (x.on > a.on ? x : a), sent[0]);
          return { done: true, on: last.on, by: last.by || '' };
        }
        return o.invoice && num(o.invoice.on) != null ? { done: true, on: o.invoice.on, by: o.invoice.by || '' } : { done: false };
      }
      case 'paid': {
        /* a schedule: every invoice sent and paid in full, on the day the last of them was covered */
        if (hasPlan(o)) {
          const ms = planOf(o), al = allocate(o);
          if (!ms.every((m) => sentInvoice(m) && al.paidOn[m.id] != null)) return { done: false, partial: paidSum(o) > 0 };
          let on = null;
          ms.forEach((m) => { if (on == null || al.paidOn[m.id] > on) on = al.paidOn[m.id]; });
          const lastP = arr(o.payments).filter((p) => rec(p) && p.on === on).pop();
          return { done: true, on: on, by: lastP ? lastP.by || '' : '' };
        }
        const bal = balance(o);
        if (bal == null || bal > 0.005 || !arr(o.payments).length) return { done: false, partial: paidSum(o) > 0 };
        const last = o.payments.reduce((a, p) => ((num(p.on) || 0) > (num(a.on) || 0) ? p : a), o.payments[0]);
        return { done: true, on: num(last.on), by: last.by || '' };
      }
      default: return { done: false };
    }
  }
  function ruleDue(rule, anchors, o) {
    const r = rec(rule) ? rule : { from: 'po', n: 0, unit: 'wd' };
    /* with a schedule, the last invoice's due date once all are sent (anchors.invoiceDue) */
    if (r.from === 'invoice' && r.terms && anchors.invoiceDue !== undefined) { if (anchors.invoiceDue != null) return anchors.invoiceDue; }
    else if (r.from === 'invoice' && r.terms && o.invoice && num(o.invoice.dueOn) != null) return o.invoice.dueOn;
    const base = anchors[r.from];
    if (num(base) == null) return null;
    if (r.terms) return base + (num(o.terms) || 0) + (num(r.n) || 0);
    return r.unit === 'd' ? base + (num(r.n) || 0) : addWd(base, num(r.n) || 0);
  }
  /* every step with its state and dates (planned due, the date technical now expects, and the date shown) */
  function steps(o, P, users) {
    const list = arr(o && o.steps);
    const st = list.map((s) => stepState(o, s, P, users));
    const si = shipInfo(o);
    const plannedShip = committedShip(o);
    const anchors = { po: num(o && o.receivedOn), ship: plannedShip, delivery: null, invoice: null };
    const shipAnchor = (n) => (n > 0 && si.all && si.last ? si.last.on : plannedShip);
    const dueOf = (s) => {
      const r = rec(s.due) ? s.due : { from: 'po', n: 0, unit: 'wd' };
      if (r.from === 'ship') return ruleDue(r, Object.assign({}, anchors, { ship: shipAnchor(num(r.n) || 0) }), o);
      return ruleDue(r, anchors, o);
    };
    /* the delivery and invoice anchors: when recorded, else their own step's due */
    const di = list.findIndex((s) => s.done === 'accepted');
    if (delivered(o)) anchors.delivery = o.acceptance.on;
    else if (di >= 0) anchors.delivery = dueOf(list[di]);
    const ii = list.findIndex((s) => s.done === 'invoiced');
    if (hasPlan(o)) { const pd = planDays(o, list, st, dueOf); anchors.invoice = pd.last; anchors.invoiceDue = pd.lastDue; }   // a schedule's last invoice (Patch 3)
    else if (o && o.invoice && num(o.invoice.on) != null) anchors.invoice = o.invoice.on;
    else if (ii >= 0) anchors.invoice = dueOf(list[ii]);
    return list.map((s, i) => {
      const x = st[i];
      const due = dueOf(s);
      const exp = !x.done && num(s.expectedOn) != null ? s.expectedOn : null;
      return { i: i, step: s, id: s.id, name: s.name || 'Step', team: s.team, done: !!x.done, skipped: !!x.skipped, auto: !!x.auto, on: x.done ? x.on : null, by: x.by || '', reason: x.reason || '', note: x.note || '', report: x.report || null, partial: !!x.partial, rejected: !!x.rejected, answeredOn: x.answeredOn != null ? x.answeredOn : null, due: due, expected: exp, target: exp != null ? exp : due, date: x.done ? x.on : (exp != null ? exp : due) };
    });
  }
  function isClosed(o) {
    if (!o || o.cancelled) return false;
    const list = arr(o.steps);
    if (!list.length) return false;
    return list.every((s) => stepState(o, s).done);
  }
  /* when the order is expected to ship: the committed date, pushed out by a pre-ship technical step that is late
     or expected later, and never earlier than today while nothing has shipped */
  function expectedShip(o, rows, today) {
    const si = shipInfo(o);
    if (si.all && si.last) return si.last.on;
    let e = committedShip(o);
    if (e == null) return null;
    const shipAt = rows.findIndex((r) => r.step.done === 'shipped');
    rows.forEach((r, i) => {
      if (r.done) return;
      const rule = r.step.due || {};
      if (shipAt >= 0 && i > shipAt) return;
      if (r.step.done === 'shipped') { if (r.expected != null && r.expected > e) e = r.expected; return; }
      if (rule.from !== 'ship' || !((num(rule.n) || 0) < 0)) return;
      const t = r.target;
      if (t == null) return;
      const ready = today != null && today > t ? today : t;
      const ship = addWd(ready, -rule.n);
      if (ship > e) e = ship;
    });
    if (today != null && today > e) e = today;
    return e;
  }

  /* ------------------------------------------------------------ status: what an order needs, from whom */
  /* env: { today, P, users }. Returns everything a row, a sheet or My Projects shows. */
  function view(o, env) {
    env = env || {};
    const P = env.P || {}, users = env.users || [], today = env.today;
    const rows = steps(o, P, users);
    const cancelled = !!(o && o.cancelled);
    const cur = cancelled ? -1 : rows.findIndex((r) => !r.done);
    const closed = !cancelled && rows.length > 0 && cur < 0;
    const curRow = cur >= 0 ? rows[cur] : null;
    const si = shipInfo(o);
    const a = o && o.agreement;
    const appr = curRow && curRow.step.done === 'answer' ? approversOf(curRow.step, o, P, users) : [];
    const invs = invoices(o, rows);
    let agreement = 'none';
    if (a && a.answer === 'pushback') agreement = 'pushback';
    else if (answered(o)) agreement = curRow && curRow.step.done === 'answer' ? 'approval' : 'agreed';   // answered, not done: its approval
    else if (rows.some((r) => r.step.done === 'answer' && r.auto)) agreement = 'skipped';
    /* a deviation goes to the customer once the agreement holds (approved, when the process names an approver) */
    const devWait = !cancelled && !closed && agreement === 'agreed' && deviationPending(o);
    /* who it waits on */
    let waiting = null;
    if (cancelled) waiting = o.cancelled.stoppedAt ? null : 'tech';
    else if (curRow) {
      if (curRow.step.done === 'answer') waiting = agreement === 'pushback' ? 'sales' : agreement === 'approval' ? 'approver' : 'tech';
      else waiting = curRow.team === 'sales' ? 'sales' : 'tech';
    }
    const salesOwners = ownersOf(P, o && o.salesObjectiveId), techOwners = ownersOf(P, o && o.deliveringObjectiveId);
    const waitingOn = waiting === 'tech' ? techOwners : waiting === 'sales' ? salesOwners : waiting === 'approver' ? appr : [];
    /* dates */
    const ref = committedShip(o);
    const exp = cancelled || closed ? null : expectedShip(o, rows, today);
    const slip = !si.all && exp != null && ref != null && exp > ref;
    /* status: the worst rule that applies */
    const why = [];
    let tone = 'ok';
    const worse = (t, text) => { if (t === 'bad' || (t === 'warn' && tone === 'ok')) tone = t; why.push({ tone: t, text: text }); };
    if (!cancelled && !closed && curRow) {
      const t = curRow.target;
      if (curRow.step.done === 'accepted' && rejected(o)) worse('bad', (o.customer || 'The customer') + ' rejected it on ' + dayWords(o.acceptance.on));
      if (t != null && today != null && today > t) worse('bad', curRow.name + ' was due ' + dayWords(t));
      else if (t != null && today != null && wdBetween(today, t) <= 2) worse('warn', curRow.name + ' is due ' + (t === today ? 'today' : dayWords(t)));
      if (slip && o.firmness === 'need') worse('bad', 'Expected to ship ' + dayWords(exp) + ', after the ' + (answered(o) ? 'agreed ' : 'need date ') + dayWords(ref) + (answered(o) ? ', a need date' : ''));
      else if (slip && o.firmness === 'want') worse('warn', 'Expected to ship ' + dayWords(exp) + ', after the want date ' + dayWords(ref));
      else if (slip && o.firmness === 'asap') worse('warn', 'Expected to ship ' + dayWords(exp) + ', after the ' + dayWords(ref) + ' agreed for an ASAP order');
      if (devWait) worse('warn', 'A deviation is waiting for the customer');
      /* a schedule's invoice overdue while the order is on another step (Patch 3) */
      if (hasPlan(o) && today != null && curRow.step.done !== 'paid') {
        const late = invs.filter((x) => x.invoiced && x.balance > 0.005 && x.dueOn != null && today > x.dueOn);
        if (late.length === 1) worse('warn', 'Invoice ' + (late[0].number || late[0].name) + ' was due ' + dayWords(late[0].dueOn));
        else if (late.length > 1) worse('warn', late.length + ' invoices are overdue');
      }
    }
    const word = cancelled ? 'Cancelled' : closed ? 'Done' : tone === 'bad' ? 'Off track' : tone === 'warn' ? 'At risk' : 'On track';
    return {
      o: o, id: o && o.id, no: o && o.no, label: label(o), customer: (o && o.customer) || '', value: value(o),
      rows: rows, cur: cur, curRow: curRow, closed: closed, cancelled: cancelled,
      agreement: agreement, approvers: appr, deviationPending: devWait, datePending: datePending(o),
      waiting: waiting, waitingOn: waitingOn, salesOwners: salesOwners, techOwners: techOwners,
      ship: si, committedShip: ref, expectedShip: exp, slip: slip,
      tone: cancelled ? 'none' : closed ? 'ok' : tone, word: word, why: why,
      balance: balance(o), paid: paidSum(o), invoices: invs, plan: hasPlan(o)
    };
  }
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayWords(day) {
    if (num(day) == null) return '—';
    const d = new Date(Date.UTC(2020, 0, 1) + day * 86400000);
    return MON[d.getUTCMonth()] + ' ' + d.getUTCDate();
  }
  /* which team acts on what an order waits for, for one app: 'sales' in Sales, 'tech' in Execution */
  function waitingOnTeam(v, team) {
    if (!v) return false;
    if (v.waiting === team) return true;
    return team === 'sales' && v.deviationPending;
  }

  /* ------------------------------------------------------------ what a person is asked to do (My Projects) */
  /* every open order step waiting on this person: an answer (an owner of the delivering objective), an approval
     (the step's approver), the Sales steps (an owner of the Sales objective), a deviation to confirm with the
     customer, a push-back to settle, a cancellation to confirm */
  function needs(doc, email, env) {
    const me = low(email);
    if (!me) return [];
    const P = (env && env.P) || {};
    const out = [];
    orderList(doc).forEach((o) => {
      const v = view(o, env);
      if (v.closed) return;
      const salesMine = v.salesOwners.indexOf(me) >= 0, techMine = v.techOwners.indexOf(me) >= 0;
      const add = (kind, extra) => out.push(Object.assign({ kind: kind, order: o, v: v }, extra || {}));
      if (v.cancelled) { if (techMine && !o.cancelled.stoppedAt) add('stop', { role: 'owner', team: 'tech' }); return; }
      const r = v.curRow;
      if (r && r.step.done === 'answer') {
        if (v.agreement === 'approval' && v.approvers.indexOf(me) >= 0) add('approve', { role: techMine ? 'both' : salesMine ? 'approver-sales' : 'approver', team: 'tech' });
        else if (v.agreement === 'pushback' && salesMine) add('revise', { role: 'owner', team: 'sales' });
        else if (v.agreement === 'none' && techMine) add('answer', { role: 'owner', team: 'tech' });
      } else if (r && r.team === 'sales' && salesMine && (r.step.done === 'accepted' || (!v.plan && (r.step.done === 'invoiced' || (r.step.done === 'paid' && r.target != null && env && env.today != null && wdBetween(env.today, r.target) <= 2))))) {
        add(r.step.done === 'accepted' ? 'deliver' : r.step.done === 'invoiced' ? 'invoice' : 'pay', { role: 'owner', team: 'sales' });
      }
      /* a schedule (Patch 3): each invoice once its step is done, and its payment once due within 2 working days */
      if (v.plan && salesMine) v.invoices.forEach((iv) => {
        if (!iv.invoiced && iv.ready) add('invoice', { role: 'owner', team: 'sales', mid: iv.id, inv: iv });
        else if (iv.invoiced && iv.balance > 0.005 && iv.dueOn != null && env && env.today != null && wdBetween(env.today, iv.dueOn) <= 2) add('pay', { role: 'owner', team: 'sales', mid: iv.id, inv: iv });
      });
      if (v.deviationPending && salesMine) add('confirm', { role: 'owner', team: 'sales' });
    });
    const rank = (x) => (x.v.tone === 'bad' ? 0 : x.v.tone === 'warn' ? 1 : 2);
    return out.sort((a, b) => rank(a) - rank(b) || ((a.v.curRow && a.v.curRow.target) || 1e9) - ((b.v.curRow && b.v.curRow.target) || 1e9));
  }

  /* ------------------------------------------------------------ requirements */
  function reqTarget(q, unitOverride) {
    if (!q) return '';
    const u = unitOverride != null ? unitOverride : q.unit;
    const w = (v) => qtyText(v, u);
    if (q.type === 'kpi') {
      if (q.targetType === 'binary') return 'Pass';
      if (q.direction === 'range' && rec(q.target)) return w(q.target.lo).replace(/\s.*$/, '') + ' to ' + w(q.target.hi);
      if (num(q.target) == null) return '—';
      return (q.direction === 'down' ? '≤ ' : '≥ ') + w(q.target);
    }
    if (q.type === 'dim') {
      if (dimShape(q) === 'one') return dimWords(q, unitOverride);
      return dimAxes(q).map((x) => x.key + ' ' + dimWords(x)).join(' × ') + dimCalcs(q).map((x) => ' · ' + x[1] + ' ' + calcWords(calcInfo(q, x[0]))).join('');   // "L 300 ± 1 mm × W 200 ± 1 mm · Area …"
    }
    if (q.type === 'samples') return (num(q.count) || 0) + (q.per === 'order' ? ' in all' : ' per unit');
    if (q.type === 'passfail') return 'Pass';
    if (q.type === 'doc') return 'Attached';
    return '';
  }
  function reqKindWord(t) { const x = REQ_TYPES.find((r) => r[0] === t); return x ? x[1] : 'Requirement'; }
  /* how many units an order covers (for "every stack" and "3 per stack") */
  function units(o) { return unitsIn(o && o.lines); }
  /* a sample count per unit counts the units of the lines it applies to */
  function sampleTotal(o, q) { if (!q || q.type !== 'samples') return null; const c = num(q.count) || 0; return q.per === 'order' ? c : c * unitsIn(reqLines(o, q)); }
  /* the summary line technical reads ("Stack power ≥ 25 kW, … 3 test runs per stack.") */
  function reqSummary(o) {
    const rs = arr(o && o.requirements);
    if (!rs.length) return 'None';
    const on = (q) => { const sc = reqScope(o, q); return sc ? ' (' + sc + ')' : ''; };
    const parts = rs.filter((q) => q.type !== 'samples').map((q) => {
      const t = reqTarget(q);
      if (q.type === 'doc') return (q.name || 'Document') + on(q);
      if (q.type === 'passfail') return (q.name || 'Pass or fail') + on(q);
      return (q.name || reqKindWord(q.type)) + (t && t !== '—' ? ' ' + t : '') + on(q);
    });
    const samples = rs.filter((q) => q.type === 'samples').map((q) => (num(q.count) || 0) + ' ' + String(q.name || 'samples').toLowerCase() + (q.per === 'order' ? ' in all' : ' per unit') + on(q));
    return (parts.length ? parts.join(', ') + '.' : '') + (samples.length ? ' ' + samples.join(', ') + '.' : '');
  }
  /* the Product spec check: each KPI and dimension against the spec KPI of the same name on the order's models.
     specKpis(modelId) -> [{ name, direction, target, unit }]. Returns { rows: [{ reqId, spec, ok, text }], measured,
     within, words } */
  function normName(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|at|of|rated|stack|h2|h₂)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  function specCheck(o, P, specKpis) {
    const models = K_uniq(arr(o && o.lines).map((l) => l.modelId).filter(Boolean));
    const specOf = {};
    const kpisOf = (m) => specOf[m] || (specOf[m] = arr(specKpis ? specKpis(m) : []).map((k) => Object.assign({ modelId: m }, k)));
    const used = [];
    const rows = [];
    let measured = 0, within = 0, unknown = 0;
    arr(o && o.requirements).forEach((q) => {
      if (q.type !== 'kpi' && q.type !== 'dim') return;
      if (q.type === 'kpi' && q.targetType === 'binary') return;
      /* the spec of the models on the lines it applies to */
      const ms = K_uniq(reqLines(o, q).map((l) => l.modelId).filter(Boolean));
      ms.forEach((m) => { if (used.indexOf(m) < 0) used.push(m); });
      const pool = [].concat(...ms.map(kpisOf));
      /* a KPI or a single size against the spec KPI of its name; a length, width or thickness against "<name>
         <length>", else the spec's own "Length" */
      (q.type === 'dim' ? dimAxes(q) : [null]).forEach((ax) => {
        measured++;
        const names = ax && ax.key ? [q.name + ' ' + ax.label, ax.label] : [q.name];
        const nq = normName(names[0]);
        const near = (x) => { const nk = normName(x.name); if (!nq || !nk) return false; const short = nk.length < nq.length ? nk : nq; return short.length >= 4 && (nk.indexOf(nq) >= 0 || nq.indexOf(nk) >= 0); };
        const k = names.map((nm) => pool.find((x) => normName(x.name) === normName(nm))).find(Boolean) || pool.find(near);
        const part = ax ? ax.key : '';
        if (!k || num(k.target) == null) { unknown++; rows.push({ reqId: q.id, part: part, spec: 'No value', ok: null }); return; }
        const sv = k.target;
        let ok = null;
        if (q.type === 'kpi' && num(q.target) != null) ok = q.direction === 'down' ? sv <= q.target + 1e-9 : q.direction === 'up' ? sv >= q.target - 1e-9 : null;
        if (q.type === 'kpi' && q.direction === 'range' && rec(q.target)) ok = sv >= q.target.lo && sv <= q.target.hi;
        if (ax) {
          const lim = dimLimits(ax);
          ok = (lim.lo == null || sv >= lim.lo - 1e-9) && (lim.hi == null || sv <= lim.hi + 1e-9);
        }
        if (ok) within++;
        rows.push({ reqId: q.id, part: part, spec: qtyText(sv, k.unit || (ax ? ax.unit : q.unit)), ok: ok, name: k.name });
      });
    });
    const modelNames = (used.length ? models.filter((m) => used.indexOf(m) >= 0) : models).map((m) => { const x = arr(P && P.models).find((y) => y.id === m); return x ? x.name : m; });
    const misses = rows.filter((r) => r.ok === false).map((r) => {
      const q = arr(o.requirements).find((x) => x.id === r.reqId);
      const ax = q && q.type === 'dim' && r.part ? dimAxes(q).find((x) => x.key === r.part) : null;
      return (q ? q.name + (ax ? ' - ' + ax.label : '') : 'One requirement') + ' is rated ' + r.spec + '; the order asks for ' + (ax ? dimWords(ax) : reqTarget(q)).replace(/^[≥≤]\s*/, '') + '.';
    });
    /* a dimension's sizes are checked one by one, so with sizes the count is of measured values, not requirements */
    const nn = rows.some((r) => r.part) ? 'value' : 'requirement';
    let words = '';
    if (!models.length) words = arr(o && o.lines).length && arr(o.lines).every(isCustom) ? 'Custom items aren’t in Product spec, so there’s nothing to check against.' : 'No model on the lines, so nothing to check against Product spec.';
    else if (!measured) words = 'No measured requirements to check against Product spec.';
    else if (unknown === measured && !used.length) words = 'Product spec: nothing to check against. ' + (measured === 1 ? 'The measured ' + nn + ' is' : 'The measured ' + nn + 's are') + ' on lines with no model, such as custom items.';
    else if (unknown === measured) words = 'Product spec: nothing to check against. The ' + F_list(modelNames) + '’s spec has no value for ' + (measured === 1 ? 'this ' + nn + '.' : 'these ' + measured + ' ' + nn + 's.');
    else words = 'Product spec: ' + (within === measured ? (measured === 1 ? 'the measured ' + nn + ' is' : (measured === 2 ? 'both' : 'all ' + measured) + ' measured ' + nn + 's are')
      : within + ' of the ' + measured + ' measured ' + nn + (measured === 1 ? '' : 's') + (within === 1 ? ' is' : ' are')) + ' within the ' + F_list(modelNames) + '’s spec.' + (misses.length ? ' ' + misses.join(' ') : '') +
      (unknown ? ' ' + unknown + (unknown === 1 ? ' has' : ' have') + ' no spec value to check against.' : '');
    return { rows: rows, measured: measured, within: within, words: words };
  }
  /* a dimension's sizes (November 10): one, or a length and width (and thickness); each a record dimLimits reads */
  const DIM_SHAPES = [['one', 'Single dimension'], ['lw', 'Length / width'], ['lwt', 'Length / width / thickness']];
  const DIM_AXES = { lw: [['L', 'Length'], ['W', 'Width']], lwt: [['L', 'Length'], ['W', 'Width'], ['T', 'Thickness']] };
  function dimShape(q) { return q && (q.shape === 'lw' || q.shape === 'lwt') ? q.shape : 'one'; }
  function dimAxes(q) {
    if (!q) return [];
    const sh = dimShape(q);
    if (sh === 'one') return [{ key: '', label: '', spec: q.spec, nominal: q.nominal, tol: q.tol, limit: q.limit, lo: q.lo, hi: q.hi, unit: q.unit }];
    return DIM_AXES[sh].map((a) => Object.assign({}, rec(q.axes) && rec(q.axes[a[0]]) ? q.axes[a[0]] : {}, { key: a[0], label: a[1], spec: q.spec }));
  }
  /* one size in words: "300 ± 1 mm", "≤ 823 mm", "299 to 301 mm" */
  function dimWords(x, unitOverride) {
    const w = (v) => qtyText(v, unitOverride != null ? unitOverride : x.unit);
    if (x.spec === 'tol') return num(x.nominal) == null ? '—' : String(x.nominal) + ' ± ' + w(x.tol);
    if (x.spec === 'max') return num(x.limit) == null ? '—' : '≤ ' + w(x.limit);
    if (x.spec === 'min') return num(x.limit) == null ? '—' : '≥ ' + w(x.limit);
    return num(x.lo) == null || num(x.hi) == null ? '—' : String(x.lo) + ' to ' + w(x.hi);
  }
  function dimLimits(q) {
    if (!q) return { lo: null, hi: null };
    if (q.spec === 'tol') return num(q.nominal) == null ? { lo: null, hi: null } : { lo: q.nominal - (num(q.tol) || 0), hi: q.nominal + (num(q.tol) || 0) };
    if (q.spec === 'max') return { lo: null, hi: num(q.limit) };
    if (q.spec === 'min') return { lo: num(q.limit), hi: null };
    return { lo: num(q.lo), hi: num(q.hi) };
  }
  /* area and volume (November 12): a dimension of sizes can also be checked as each unit's area (L × W) and, with a
     thickness, its volume (L × W × T). Both are worked out from the sizes: the target from the sizes' limits
     multiplied (the worst case, the nominal sizes multiplied as its nominal), and each unit's readings
     multiplied, the nth reading of each size being the nth unit. Lengths convert between the units below; the
     product is in a unit of length squared or cubed, the length's own unless another is picked. */
  const LEN_M = { nm: 1e-9, 'µm': 1e-6, um: 1e-6, micron: 1e-6, mm: 1e-3, cm: 1e-2, dm: 1e-1, m: 1, in: 0.0254, mil: 2.54e-5, thou: 2.54e-5, ft: 0.3048 };
  function lenUnit(u) {
    const s = String(u || '').trim().replace(/\u03bc/g, '\u00b5');   // the Greek mu typed for the micro sign
    if (LEN_M.hasOwnProperty(s)) return s;
    const l = s.toLowerCase();
    if (LEN_M.hasOwnProperty(l)) return l;
    return l === 'inch' || l === 'inches' || l === '"' ? 'in' : l === 'microns' ? 'µm' : null;
  }
  const DIM_CALCS = { lw: [['A', 'Area', ['L', 'W']]], lwt: [['A', 'Area', ['L', 'W']], ['V', 'Volume', ['L', 'W', 'T']]] };
  const POW = { 2: '\u00b2', 3: '\u00b3' };
  function calcList(q) { return q && q.type === 'dim' ? DIM_CALCS[dimShape(q)] || [] : []; }
  /* the products a requirement ticks, as [key, label, sizes], in order */
  function dimCalcs(q) { const c = rec(q && q.calc) ? q.calc : {}; return calcList(q).filter((x) => c.hasOwnProperty(x[0])); }
  function cleanNum(x) { return x == null || !isFinite(x) ? null : Number(Number(x).toPrecision(12)); }
  /* the units a product can be in: the length's own, then the usual ones; none when a size's unit isn't a length */
  function calcUnits(q, key) {
    const def = calcList(q).find((x) => x[0] === key);
    if (!def) return [];
    const us = def[2].map((k) => { const a = dimAxes(q).find((x) => x.key === k); return a ? lenUnit(a.unit) : null; });
    if (us.some((u) => !u)) return [];
    return K_uniq([us[0], 'mm', 'cm', 'm', 'in']).map((u) => u + POW[def[2].length]);
  }
  /* a product in numbers: its sizes, its unit, the factor that brings each size into it, its limits and its
     nominal; null until the sizes give it a limit */
  function calcInfo(q, key) {
    const def = calcList(q).find((x) => x[0] === key);
    if (!def) return null;
    const all = dimAxes(q), ax = def[2].map((k) => all.find((a) => a.key === k));
    if (ax.some((a) => !a)) return null;
    const p = def[2].length, us = ax.map((a) => lenUnit(a.unit)), converts = us.every(Boolean);
    let unit, factors;
    if (converts) {
      const pick = String((rec(q.calc) && q.calc[key]) || '').trim(), m = /^(.*?)[\u00b2\u00b323]$/.exec(pick);
      const base = m && lenUnit(m[1]) ? lenUnit(m[1]) : us[0];
      unit = base + POW[p];
      factors = us.map((u) => LEN_M[u] / LEN_M[base]);
    } else {
      /* a size whose unit isn't a length: the numbers multiply as they are */
      const raw = ax.map((a) => String(a.unit || '').trim());
      unit = raw.every((u) => u === raw[0]) ? (raw[0] ? raw[0] + POW[p] : '') : raw.filter(Boolean).join('\u00b7');
      factors = ax.map(() => 1);
    }
    const lims = ax.map((a, i) => { const l = dimLimits(a); return { lo: l.lo == null ? null : Math.max(0, l.lo) * factors[i], hi: l.hi == null ? null : l.hi * factors[i] }; });
    const prod = (xs) => (xs.some((x) => x == null) ? null : cleanNum(xs.reduce((a, b) => a * b, 1)));
    const lo = prod(lims.map((l) => l.lo)), hi = prod(lims.map((l) => l.hi));
    if (lo == null && hi == null) return null;
    const nominal = q.spec === 'tol' ? prod(ax.map((a, i) => (num(a.nominal) == null ? null : a.nominal * factors[i]))) : null;
    return { key: key, label: def[1], parts: def[2].slice(), of: def[2].join(' \u00d7 '), unit: unit, factors: factors, lo: lo, hi: hi, nominal: nominal, spec: q.spec, converts: converts };
  }
  function groupNum(v) { const n = num(v); return n == null ? '\u2014' : n.toLocaleString('en-US', { maximumSignificantDigits: 6 }); }
  /* a product in words: "89,401 to 90,601 mm² (90,000 nominal)", "≤ 90,601 mm²", "≥ 89,401 mm²" */
  function calcWords(c) {
    if (!c) return '\u2014';
    const u = c.unit ? ' ' + c.unit : '';
    if (c.lo != null && c.hi != null) return groupNum(c.lo) + ' to ' + groupNum(c.hi) + u + (c.nominal != null ? ' (' + groupNum(c.nominal) + ' nominal)' : '');
    if (c.hi != null) return '\u2264 ' + groupNum(c.hi) + u;
    return '\u2265 ' + groupNum(c.lo) + u;
  }
  function K_uniq(a) { const out = []; a.forEach((x) => { if (out.indexOf(x) < 0) out.push(x); }); return out; }
  function F_list(items) { const a = items.filter(Boolean); if (a.length < 2) return a.join(''); return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  /* ------------------------------------------------------------ validation */
  /* an order draft read by the Add order sheet; returns '' or a sentence that says what to fix */
  /* opts.objectives === false: the Orders app, for the CTO, the CEO and leads (November 18), takes an order with no
     objective that takes it or delivers it */
  function validate(o, opts) {
    if (!o) return 'Nothing to save.';
    if (!String(o.customer || '').trim()) return 'Add the customer.';
    if (num(o.receivedOn) == null) return 'Add the date the PO was received.';
    const ls = arr(o.lines);
    if (!ls.length) return 'Add at least one line.';
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (isCustom(l) && !String(l.desc || '').trim()) return 'Line ' + (i + 1) + ' needs the custom item’s name.';
      if (!l.productId && !l.modelId && !String(l.desc || '').trim()) return 'Line ' + (i + 1) + ' needs a product, or make it a custom item.';
      if (!(num(l.qty) > 0)) return 'Line ' + (i + 1) + ' needs a quantity above 0.';
      if (l.unitPrice != null && !(num(l.unitPrice) >= 0)) return 'Line ' + (i + 1) + '’s unit price must be a number.';
    }
    for (let i = 0; i < ls.length; i++) { const p = specProblem(null, ls[i]); if (p) return 'Line ' + (i + 1) + ': ' + p; }   // its spec (November 13)
    if (FIRMNESS.indexOf(o.firmness) < 0) return 'Pick how firm the date is.';
    if (o.firmness === 'need' && num(o.shipBy) == null) return 'A need date needs the desired ship date.';
    if (o.firmness === 'asap' && num(o.shipBy) != null) return 'ASAP takes no date: clear it, or pick Need, Want or Tentative.';
    if (o.terms != null && !(num(o.terms) >= 0)) return 'Payment terms must be a number of days.';
    if (!(opts && opts.objectives === false)) {
      if (!o.salesObjectiveId) return 'This order needs the objective that takes it.';
      if (!o.deliveringObjectiveId) return 'Pick the objective that delivers it.';
    }
    if (!arr(o.steps).length) return 'Pick an order process.';
    const rs = arr(o.requirements);
    for (let i = 0; i < rs.length; i++) {
      const q = rs[i];
      const w = 'Requirement ' + (i + 1);
      if (!String(q.name || '').trim()) return w + ' needs a name.';
      if (Array.isArray(q.lineIds) && !q.lineIds.some((id) => ls.some((l) => l.id === id))) return w + ' (' + q.name + ') applies to no line: pick its lines, or All lines.';
      if (q.type === 'kpi' && q.targetType !== 'binary') {
        if (q.direction === 'range') { if (!rec(q.target) || num(q.target.lo) == null || num(q.target.hi) == null) return w + ' (' + q.name + ') needs both ends of its range.'; if (q.target.hi < q.target.lo) return w + ' (' + q.name + ') has its range the wrong way round.'; }
        else if (num(q.target) == null) return w + ' (' + q.name + ') needs a target.';
        if (q.targetType === 'statistical' && !q.statistic) return w + ' (' + q.name + ') needs a statistic.';
      }
      if (q.type === 'dim') {
        for (const ax of dimAxes(q)) {
          const lim = dimLimits(ax), of = ax.label ? ax.label.toLowerCase() : 'size', its = ax.label ? ' for its ' + ax.label.toLowerCase() : '';
          if (lim.lo == null && lim.hi == null) return w + ' (' + q.name + ') needs its ' + of + '.';
          if (ax.spec === 'tol' && (num(ax.tol) == null || num(ax.tol) < 0)) return w + ' (' + q.name + ') needs a tolerance' + its + '.';   // num(null) >= 0 would let a blank one through
          if (ax.spec === 'minmax' && lim.hi < lim.lo) return w + ' (' + q.name + ') has its limits' + its + ' the wrong way round.';
        }
      }
      if (q.type === 'samples' && !(num(q.count) > 0)) return w + ' (' + q.name + ') needs a count above 0.';
    }
    return planProblem(o);
  }
  /* a payment schedule: shares above 0 adding up to 100%, each milestone on its own step of the order, not Invoiced
     or Paid (Patch 3) */
  function planProblem(o) {
    const ms = arr(o && o.payPlan), list = arr(o && o.steps);
    if (!ms.length) return list.some((s) => rec(s) && s.done === 'paid') && !list.some((s) => rec(s) && s.done === 'invoiced') ? 'Its process sends its invoices by a payment schedule: give it at least one milestone.' : '';
    if (rec(o.invoice) && num(o.invoice.on) != null) return 'Its invoice is recorded already: it can’t be split into milestones now.';
    if (ms.length > 8) return 'A payment schedule takes at most 8 milestones.';
    const seen = {};
    let sum = 0;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], w = 'Milestone ' + (i + 1);
      if (!rec(m)) return w + ' is empty.';
      if (!(num(m.share) > 0)) return w + ' needs a share above 0%.';
      const st = arr(o.steps).find((s) => rec(s) && s.id === m.at);
      if (!st) return w + ' needs the step that sends its invoice.';
      if (st.done === 'invoiced' || st.done === 'paid') return w + ': ' + st.name + ' can’t send an invoice; pick an earlier step.';
      if (seen[m.at]) return 'Two milestones are invoiced ' + msName(o.steps, m.at).replace(/^[A-Z]/, (c) => c.toLowerCase()) + ': join them into one.';
      seen[m.at] = 1;
      sum += m.share;
    }
    if (Math.abs(sum - 100) > 0.01) return 'The milestones add up to ' + (Math.round(sum * 100) / 100) + '%; they must add up to 100%.';
    return '';
  }
  /* a requirement as what it asks for: the fields of its type, so a record read back from an editor compares equal */
  function reqKey(q) {
    if (!rec(q)) return null;
    const out = { type: q.type, name: String(q.name || '').trim(), lines: Array.isArray(q.lineIds) ? q.lineIds.slice().sort() : null };
    const n = (v) => (num(v) == null ? null : v);
    if (q.type === 'kpi') {
      out.targetType = q.targetType || 'demonstration';
      if (out.targetType !== 'binary') {
        out.direction = q.direction || 'up';
        out.target = out.direction === 'range' ? (rec(q.target) ? { lo: n(q.target.lo), hi: n(q.target.hi) } : null) : n(q.target);
        out.unit = String(q.unit || '').trim();
        if (out.targetType === 'statistical') out.statistic = q.statistic || 'average';
        out.sampleId = q.sampleId || '';
      }
    } else if (q.type === 'dim') {
      const lim = dimLimits(q);
      if (dimShape(q) === 'one') Object.assign(out, { spec: q.spec || 'tol', lo: lim.lo, hi: lim.hi, unit: String(q.unit || '').trim(), sampleId: q.sampleId || '' });
      else {
        Object.assign(out, { spec: q.spec || 'tol', shape: dimShape(q), sizes: dimAxes(q).map((x) => { const l = dimLimits(x); return [x.key, l.lo, l.hi, String(x.unit || '').trim()]; }), sampleId: q.sampleId || '' });
        const cs = dimCalcs(q);
        if (cs.length) out.calc = cs.map((x) => [x[0], String(q.calc[x[0]] || '').trim()]);   // area and volume (November 12)
      }
    } else if (q.type === 'samples') Object.assign(out, { count: n(q.count), per: q.per === 'order' ? 'order' : 'unit', shipped: !!q.shipped });
    else if (q.type === 'passfail') Object.assign(out, { criterion: String(q.criterion || '').trim(), on: q.on === 'once' ? 'once' : 'each' });
    return out;
  }
  function sameReqs(a, b) { return JSON.stringify(arr(a).map(reqKey)) === JSON.stringify(arr(b).map(reqKey)); }
  /* a change that reopens Technical agreement: lines, quantities, a line's spec or how it ships, the ship-by date or
     requirements. Given the catalog, the checks the spec makes count as the order's already (November 19): an order
     imported, or saved before its spec made them, doesn't reopen when a change to its PO number saves them */
  function reopens(before, after, P) {
    const some = (x) => (rec(x) && Object.keys(x).length ? x : null);
    const pick = (o) => JSON.stringify({ l: arr(o && o.lines).map((l) => [l.productId || '', l.modelId || '', l.desc || '', num(l.qty), l.unit || '']), s: num(o && o.shipBy), f: o && o.firmness,
      d: arr(o && o.lines).map((l) => some(l.spec)),   // a line's dimensions (November 13), its spec (Patch 2)
      h: arr(o && o.lines).map((l) => some(l.ships)) });   // how it ships (Patch 2)
    return pick(before) !== pick(after) || !sameReqs(P ? withSpecReqs(P, before) : before && before.requirements, after && after.requirements);
  }

  /* ------------------------------------------------------------ merge (a 412 on the orders document) */
  /* kit/merge.js does the work; two orders added at once by two people get different numbers here: this page's
     new orders move to the numbers after the other editor's. Two new customers given one code at once: this page's
     moves to its next free letters (November 13), and its new orders' PO numbers follow */
  function merge(base, mine, theirs, three) {
    /* the logs of deletions (November 18) and corrections (November 19) start empty on every side, so what was done on
       both sides adds up */
    ['deleted', 'corrections'].forEach((key) => {
      if (![base, mine, theirs].some((d) => rec(d) && rec(d[key]))) return;
      const nd = (d) => (rec(d) && !rec(d[key]) ? Object.assign({}, d, { [key]: {} }) : d);
      base = nd(base); mine = nd(mine); theirs = nd(theirs);
    });
    /* the numbering settings start empty on every side, so codes added on both sides add up */
    if ([base, mine, theirs].some((d) => rec(d) && rec(d.numbering))) {
      const norm = (d) => {
        if (!rec(d)) return d;
        const n = rec(d.numbering) ? d.numbering : {};
        if (rec(n.customers) && rec(n.types) && d.numbering === n) return d;
        return Object.assign({}, d, { numbering: Object.assign({}, n, { customers: rec(n.customers) ? n.customers : {}, types: rec(n.types) ? n.types : {} }) });
      };
      base = norm(base); mine = norm(mine); theirs = norm(theirs);
    }
    const r = three(base, mine, theirs);
    if (!r.ok || !rec(r.value)) return r;
    const v = r.value;
    if (!rec(v.orders)) return r;
    const bo = rec(base && base.orders) ? base.orders : {}, mo = rec(mine && mine.orders) ? mine.orders : {}, to = rec(theirs && theirs.orders) ? theirs.orders : {};
    const theirNew = {}, used = {};
    Object.keys(to).forEach((id) => { if (!bo[id] && rec(to[id]) && num(to[id].no) != null) theirNew[to[id].no] = id; });
    Object.keys(v.orders).forEach((id) => { const o = v.orders[id]; if (rec(o) && num(o.no) != null) used[o.no] = (used[o.no] || 0) + 1; });
    let top = Math.max(num(v.seq) || 1000, num(theirs && theirs.seq) || 1000, num(mine && mine.seq) || 1000);
    Object.keys(v.orders).forEach((id) => { const o = v.orders[id]; if (rec(o) && num(o.no) != null && o.no > top) top = o.no; });
    const moved = [];
    Object.keys(mo).forEach((id) => {
      if (bo[id] || to[id] || !rec(v.orders[id])) return;     // only this page's new orders
      const o = v.orders[id];
      if (num(o.no) == null || theirNew[o.no] == null) return;
      const from = o.no, fromRef = label(o);
      top += 1;
      o.no = top;
      if (num(o.cno) != null) return;    // numbered by customer (November 19): the document's own count, used inside only
      if (typeof o.ref === 'string' && /-\d+$/.test(o.ref)) o.ref = o.ref.replace(/\d+$/, String(top));
      o.history = arr(o.history).concat([{ id: 'h-renum-' + id, at: Date.now(), by: '', what: 'Numbered ' + label(o) + ': ' + fromRef + ' was taken by an order added at the same time' }]);
      moved.push({ id: id, from: from, to: top, fromRef: fromRef, toRef: label(o) });
    });
    v.seq = top;
    /* by customer (November 19): a new order here holding the number a new order there took for the same customer
       moves to the customer's next, and each customer's count is the highest either side gave */
    if (perCustomer(v) && rec(v.numbering.customers)) {
      const theirC = {}, high = {};
      Object.keys(to).forEach((id) => { const x = to[id]; if (!bo[id] && rec(x) && num(x.cno) != null && custKey(x.customer)) theirC[custKey(x.customer) + '|' + x.cno] = id; });
      [numbering(mine).customers, numbering(theirs).customers, v.numbering.customers].forEach((cs) => Object.keys(cs).forEach((k) => { if (rec(cs[k]) && num(cs[k].seq) != null) high[k] = Math.max(high[k] || 1000, cs[k].seq); }));
      Object.keys(v.orders).forEach((id) => { const o = v.orders[id], k = rec(o) ? custKey(o.customer) : ''; if (k && num(o.cno) != null) high[k] = Math.max(high[k] || 1000, o.cno); });
      Object.keys(mo).forEach((id) => {
        if (bo[id] || to[id] || !rec(v.orders[id])) return;
        const o = v.orders[id], k = custKey(o.customer);
        if (!k || num(o.cno) == null || theirC[k + '|' + o.cno] == null) return;
        const from = o.cno, fromRef = label(o);
        high[k] += 1;
        o.cno = high[k];
        if (typeof o.ref === 'string' && /-\d+$/.test(o.ref)) o.ref = o.ref.replace(/\d+$/, String(o.cno));
        o.history = arr(o.history).concat([{ id: 'h-renum-' + id, at: Date.now(), by: '', what: 'Numbered ' + label(o) + ': ' + fromRef + ' was taken by an order added at the same time' }]);
        moved.push({ id: id, from: from, to: o.cno, fromRef: fromRef, toRef: label(o) });
      });
      Object.keys(high).forEach((k) => { const c = v.numbering.customers[k]; if (rec(c) && !(num(c.seq) >= high[k])) v.numbering.customers[k] = Object.assign({}, c, { seq: high[k] }); });
    }
    const nb = rec(v.numbering) && rec(v.numbering.customers) ? v.numbering.customers : null;
    if (nb) {
      const was = numbering(base).customers, theirC = numbering(theirs).customers;
      const holder = {};
      Object.keys(nb).forEach((k) => { const c = nb[k]; if (rec(c) && c.code) (holder[c.code] = holder[c.code] || []).push(k); });
      Object.keys(holder).forEach((code) => {
        const ks = holder[code];
        if (ks.length < 2) return;
        ks.filter((k) => !was[k] && !theirC[k]).forEach((k) => {
          const other = ks.find((x) => x !== k);
          const taken = {};
          Object.keys(nb).forEach((x) => { if (x !== k && rec(nb[x]) && nb[x].code) taken[nb[x].code] = 1; });
          const to2 = proposeCode(nb[k].name || k, taken);
          nb[k] = Object.assign({}, nb[k], { code: to2 });
          Object.keys(mo).forEach((id) => {
            const o = v.orders[id];
            if (bo[id] || to[id] || !rec(o) || custKey(o.customer) !== k || typeof o.ref !== 'string' || o.ref.indexOf(code + '-') !== 0) return;
            const fromRef = o.ref;
            o.ref = to2 + o.ref.slice(code.length);
            o.history = arr(o.history).concat([{ id: 'h-recode-' + id, at: Date.now(), by: '', what: 'Numbered ' + o.ref + ': ' + code + ' was given to ' + ((nb[other] && nb[other].name) || 'another customer') + ' at the same time' }]);
            moved.push({ id: id, from: o.no, to: o.no, fromRef: fromRef, toRef: o.ref });
          });
        });
      });
    }
    r.moved = moved;
    r.serials = snMerge(base, mine, theirs, v);   // serial numbers given on both sides at once (November 19)
    return r;
  }

  /* ------------------------------------------------------------ text */
  function dueWords(rule, terms) {
    const r = rec(rule) ? rule : {};
    const n = num(r.n) || 0;
    const days = (k) => Math.abs(k) + (r.unit === 'd' ? (Math.abs(k) === 1 ? ' day' : ' days') : (Math.abs(k) === 1 ? ' working day' : ' working days'));
    if (r.from === 'po') return n === 0 ? 'When added' : n > 0 ? days(n) + ' after the PO' : days(n) + ' before the PO';
    if (r.from === 'ship') return n === 0 ? 'On the agreed ship date' : n < 0 ? days(n) + ' before shipping' : days(n) + ' after shipping';
    if (r.from === 'delivery') return n === 0 ? 'On delivery' : days(n) + (n > 0 ? ' after delivery' : ' before delivery');
    if (r.from === 'invoice') return r.terms ? 'Invoice date plus ' + (terms != null ? 'Net ' + terms : 'terms') : n === 0 ? 'On the invoice date' : days(n) + ' after the invoice';
    return '';
  }
  function doneWords(s) {
    if (!s) return '';
    if (s.done === 'answer') return rec(s.approver) && s.approver.kind ? 'An answer is recorded and approved' : DONE.answer;
    if (s.done === 'manual') return s.id === 'build' ? 'By hand with a test report' : 'Marked by hand';
    return DONE[s.done] || '';
  }
  /* ------------------------------------------------------------ Execution tracking (Patch 2, November 9)
     On agreement, technical can make a tile and a workstream of gates for an order in the delivering objective's
     Execution document (EXEC-<division>). They are bound by fields that document keeps (additive; nothing else
     reads them):
       tile.orderId · stageGateSet.orderId · stageGate.orderId, orderStepId, orderPasses ('answer' | 'targets' |
       'manual' | 'shipped') · kpi.orderId, orderReqId, orderPart ('' | 'L' | 'W' | 'T' | 'shipped'; 'hi' and 'lo'
       were a dimension's two targets before November 10)
     The order stays the record of its steps. The agreement and shipped gates follow their steps. The gate that
     carries the requirements (and a gate on any other step marked by hand) passes its step, and marking or
     un-marking the step passes or un-passes the gate. Moving a gate's planned date moves its step's expected
     date, never the agreed one, and an expected date set on the order moves the gate. */
  function itemIds(list) { const m = {}; arr(list).forEach((x) => { if (x && x.id) m[x.id] = 1; }); return m; }
  /* the gates an order gets: its technical steps (an answer, steps marked by hand, the shipment); the first step
     marked by hand after the answer carries the requirements as targets */
  function trackGates(o, P, users) {
    const rows = steps(o, P, users);
    const ai = rows.findIndex((r) => r.step.done === 'answer');
    let carrier = rows.findIndex((r) => r.team === 'tech' && r.step.done === 'manual' && r.step.carries && !r.skipped);   // Factory acceptance (Patch 3)
    rows.forEach((r, i) => { if (carrier < 0 && r.team === 'tech' && r.step.done === 'manual' && i > ai && !r.skipped) carrier = i; });
    return rows.filter((r) => r.team === 'tech' && (r.step.done === 'answer' || r.step.done === 'manual' || r.step.done === 'shipped') && !(r.skipped && r.auto)).map((r) => ({
      stepId: r.id, i: r.i, name: r.name,
      passes: r.step.done === 'answer' ? 'answer' : r.step.done === 'shipped' ? 'shipped' : r.i === carrier ? 'targets' : 'manual',
      planned: r.due, done: r.done, on: r.on, skipped: r.skipped
    }));
  }
  /* ------------------------------------------------------------ tracking rules (November 10, canvas row 3)
     How a delivering objective tracks its orders in Execution, one rule per order process, kept in the Orders
     document: doc.tracking[objectiveId][processId]. An order with Custom tracking keeps its own in o.tracking.rule.
       rule: { start: 'agree' | 'arrive', layout: 'own' | 'step' | 'shared' | 'none',
               shared: { setId, name, per: 'order' | 'step' }, gates: { stepId: false } (a technical step makes a
               gate unless false), targetsAt: stepId, tile: { on, boardId, lanes: 'one' | 'customer', laneId,
               stages: { stepId: colId } }, changedAt, changedBy }
       o.tracking: { custom: bool, rule, madeOn, madeBy } (madeOn: when it was first tracked, so it isn't again)
     Only technical steps make gates. One gate per order, in a shared workstream, passes when the order ships and
     carries the requirements' targets. Without a saved rule an objective tracks as before November 10: each order's
     own workstream, a gate per technical step, a tile on its first board, when technical agrees. */
  const LAYOUTS = ['own', 'step', 'shared', 'none'];
  const LAYOUT_WORD = { own: 'Its own workstream', step: 'A workstream per step', shared: 'One shared workstream', none: 'No gates' };
  /* the steps that can be gates: technical ones that an answer, a mark by hand or a shipment passes */
  function gateSteps(list) { return arr(list).filter((x) => rec(x) && x.team === 'tech' && (x.done === 'answer' || x.done === 'manual' || x.done === 'shipped')); }
  /* the step whose gate carries the requirements unless the rule says: the first marked by hand after the answer */
  function defaultCarrier(list) {
    const all = arr(list).filter(rec);
    const ai = all.findIndex((x) => x.done === 'answer');
    const c = all.find((x) => x.team === 'tech' && x.done === 'manual' && x.carries) || all.find((x, i) => x.team === 'tech' && x.done === 'manual' && i > ai) || all.find((x) => x.team === 'tech' && x.done === 'manual');
    return c ? c.id : null;
  }
  function normRule(r, list) {
    r = rec(r) ? r : {};
    const ids = gateSteps(list).map((x) => x.id);
    const gates = {};
    ids.forEach((id) => { gates[id] = !(rec(r.gates) && r.gates[id] === false); });
    const sh = rec(r.shared) ? r.shared : {}, tl = rec(r.tile) ? r.tile : {};
    const stages = {};
    if (rec(tl.stages)) Object.keys(tl.stages).forEach((k) => { if (tl.stages[k]) stages[k] = String(tl.stages[k]); });
    return {
      start: r.start === 'arrive' ? 'arrive' : 'agree',
      layout: LAYOUTS.indexOf(r.layout) >= 0 ? r.layout : 'own',
      shared: { setId: sh.setId || null, name: String(sh.name || '').trim() || 'Customer orders', per: sh.per === 'step' ? 'step' : 'order' },
      gates: gates,
      targetsAt: ids.indexOf(r.targetsAt) >= 0 ? r.targetsAt : defaultCarrier(list),
      tile: { on: tl.on !== false, boardId: tl.boardId || null, lanes: tl.lanes === 'customer' ? 'customer' : 'one', laneId: tl.laneId || null, stages: stages }
    };
  }
  function savedRule(doc, objId, procId) {
    const t = rec(doc) && rec(doc.tracking) ? doc.tracking[objId] : null;
    return rec(t) && rec(t[procId]) ? t[procId] : null;
  }
  /* the rule an order follows now: its own (Custom tracking), its objective's for its process, or the one before
     November 10. source: 'custom' | 'rule' | 'default' */
  function ruleFor(doc, o) {
    const list = arr(o && o.steps);
    const own = rec(o && o.tracking) && o.tracking.custom && rec(o.tracking.rule) ? o.tracking.rule : null;
    if (own) return Object.assign(normRule(own, list), { source: 'custom' });
    const r = savedRule(doc, o && o.deliveringObjectiveId, o && o.processId);
    return Object.assign(normRule(r, list), { source: r ? 'rule' : 'default', changedAt: r ? num(r.changedAt) : null });
  }
  /* the gates a rule makes for an order, in step order: { stepId, name, passes, planned, done, on, skipped, targets } */
  function trackPlan(o, rule, P, users) {
    if (!rec(rule) || rule.layout === 'none') return [];
    const tg = trackGates(o, P, users).map((t) => Object.assign({}, t, { passes: t.passes === 'targets' ? 'manual' : t.passes, targets: false }));
    if (rule.layout === 'shared' && rule.shared.per === 'order') {
      const ship = tg.filter((t) => t.passes === 'shipped').pop() || tg[tg.length - 1];
      return ship ? [Object.assign(ship, { targets: true, single: true })] : [];
    }
    const list = tg.filter((t) => !rec(rule.gates) || rule.gates[t.stepId] !== false);
    const ai = list.findIndex((t) => t.passes === 'answer');
    const c = list.find((t) => t.stepId === rule.targetsAt) || list.find((t, i) => t.passes === 'manual' && i > ai) || list.find((t) => t.passes === 'shipped') || list[list.length - 1] || null;
    if (c) { c.targets = true; if (c.passes === 'manual') c.passes = 'targets'; }
    return list;
  }
  function orderName(o) { return label(o) + (o && o.customer ? ' · ' + o.customer : ''); }
  function gateName(o, rule, t) {
    if (rule.layout === 'own') return t.name;
    if (rule.layout === 'step' || (rule.layout === 'shared' && rule.shared.per === 'order')) return orderName(o);
    return label(o) + ' · ' + t.name;
  }
  function setsOf(doc, objId) { return arr(doc && doc.stageGateSets).filter((x) => x && x.objectiveId === objId); }
  function newSet(doc, objId, fields) {
    const sets = setsOf(doc, objId);
    const x = Object.assign({ id: newId('SGSET-ORD', itemIds(doc.stageGateSets)), objectiveId: objId, name: '', order: sets.reduce((a, y) => Math.max(a, num(y.order) == null ? 0 : y.order), -1) + 1, chained: false }, fields);
    doc.stageGateSets.push(x);
    return x;
  }
  /* the workstream a planned gate goes in: the order's own; the step's (shared by every order); the one picked */
  function setFor(doc, o, rule, t, objId) {
    if (rule.layout === 'own') return doc.stageGateSets.find((x) => x && x.orderId === o.id) || newSet(doc, objId, { name: orderName(o), orderId: o.id });
    if (rule.layout === 'step') return setsOf(doc, objId).find((x) => x.orderStepSet === t.stepId) || newSet(doc, objId, { name: 'Orders · ' + t.name, orderStepSet: t.stepId });
    return setsOf(doc, objId).find((x) => rule.shared.setId && x.id === rule.shared.setId) || setsOf(doc, objId).find((x) => low(x.name) === low(rule.shared.name)) || newSet(doc, objId, { name: rule.shared.name, orderShared: true });
  }
  function nextOrder(doc, setId) { return arr(doc.stageGates).filter((g) => g && g.setId === setId).reduce((a, g) => Math.max(a, num(g.order) == null ? 0 : g.order), -1) + 1; }
  /* workstreams tracking made (an order's own, a step's, a shared one it named) left with no gate: removed */
  function dropEmptySets(doc, ids) {
    const gone = {};
    arr(doc.stageGateSets).forEach((x) => { if (x && ids[x.id] && (x.orderId || x.orderStepSet || x.orderShared) && !arr(doc.stageGates).some((g) => g && g.setId === x.id)) gone[x.id] = 1; });
    if (Object.keys(gone).length) doc.stageGateSets = doc.stageGateSets.filter((x) => !(x && gone[x.id]));
    return Object.keys(gone).length;
  }
  /* a tile's stage while the order is at a step: its own map (copied from the rule when made), else none */
  function stageNow(o, stages, P, users) {
    if (!rec(stages) || !Object.keys(stages).length) return null;
    const rows = steps(o, P, users);
    const cur = rows.find((r) => !r.done);
    if (cur) return stages[cur.id] || null;
    for (let i = rows.length - 1; i >= 0; i--) if (stages[rows[i].id]) return stages[rows[i].id];
    return null;
  }
  /* a new tile's first column when the rule ties no stage to the order's step: an order not yet agreed starts in the
     first; an agreed one in the column named for agreeing, if there is one */
  function pickCol(board, o, P, users) {
    const cols = arr(board && board.columns);
    const a = o ? steps(o, P, users).find((r) => r.step.done === 'answer') : null;
    const c = (a && !a.done ? null : cols.find((x) => /agree/i.test(x.name || ''))) || cols[0] || null;
    return c ? c.id : null;
  }
  function laneFor(board, o, tl) {
    board.swimlanes = arr(board.swimlanes);
    if (tl.lanes === 'customer') {
      const name = String((o && o.customer) || 'No customer').trim();
      const have = board.swimlanes.find((l) => l && low(l.name) === low(name));
      if (have) return have.id;
      const l = { id: newId('lane-ord', itemIds(board.swimlanes)), name: name, maxDaysPerCol: 0, deadline: null };
      board.swimlanes.push(l);
      return l.id;
    }
    const l = board.swimlanes.find((x) => x && tl.laneId && x.id === tl.laneId) || board.swimlanes.find((x) => x && /order|customer/i.test(x.name || '')) || board.swimlanes[0] || null;
    return l ? l.id : null;
  }
  /* make, or bring in line with a rule, an order's gates and tile (November 10). Gates already there for a step move
     to where the rule puts them and keep their id, dates, targets and readings; the targets follow the gate that
     carries them; gates the rule no longer makes are removed, and the order's own workstream once it's empty.
     opt: { objectiveId, today, todayIso, who, P, users, colId (a new tile's first stage, before a rule had stages),
     parts: { gates, tile } (what to bring in line; both unless said: false leaves that part as it is) }.
     Returns { tileId, setId, gateIds (made), kpiIds (made), moved (gates to another workstream), removed, rehosted
     (targets), readings (removed with their targets), emptied (workstreams removed), tileMade, tileRemoved, tileMoved
     (to another board), renamed, repassed (what passes a gate, or which carries the targets), restaged (the tile's
     stages), relaned } */
  function applyTracking(o, doc, rule, opt) {
    opt = opt || {};
    const parts = Object.assign({ gates: true, tile: true }, opt.parts || {});
    const objId = opt.objectiveId || o.deliveringObjectiveId;
    ['stageGateSets', 'stageGates', 'kpis', 'kpiUpdates', 'stageGateEdges', 'boards'].forEach((k) => { doc[k] = arr(doc[k]); });
    const b0 = bound(o, doc);
    const was = {};
    if (b0) { b0.gates.forEach((g) => { was[g.setId] = 1; }); if (b0.set) was[b0.set.id] = 1; }
    const out = { tileId: null, setId: null, gateIds: [], kpiIds: [], moved: 0, removed: 0, rehosted: 0, readings: 0, emptied: 0, renamed: 0, repassed: 0, tileMade: false, tileRemoved: false, restaged: false, relaned: false };
    const plan = parts.gates ? trackPlan(o, rule, opt.P, opt.users) : [];
    const takenG = itemIds(doc.stageGates), takenK = itemIds(doc.kpis);
    const keep = {};
    let host = null;
    plan.forEach((t, n) => {
      const set = setFor(doc, o, rule, t, objId);
      if (!out.setId) out.setId = set.id;
      const name = gateName(o, rule, t);
      let g = b0 ? b0.gateOf[t.stepId] : null;
      if (g) {
        if (g.setId !== set.id) { const at = rule.layout === 'own' ? n : nextOrder(doc, set.id); g.setId = set.id; g.name = name; g.order = at; out.moved++; }
        else if (g.name !== name && [t.name, orderName(o), label(o) + ' · ' + t.name].indexOf(g.name) >= 0) { g.name = name; out.renamed++; }
        if (g.orderPasses !== t.passes || !!g.orderTargets !== !!(t.targets && t.passes !== 'targets')) out.repassed++;
      } else {
        g = { id: newId('SG-ORD', takenG), objectiveId: objId, setId: set.id, name: name, intention: '', gate_id: '', plannedDate: t.planned, actualDate: null, status: 'pending', order: rule.layout === 'own' ? n : nextOrder(doc, set.id), orderId: o.id, orderStepId: t.stepId, orderPasses: t.passes };
        takenG[g.id] = 1;
        if (t.done) passGate(g, t.on != null ? t.on : opt.today, t.skipped ? 'Skipped on ' + label(o) : 'Done on ' + label(o));
        doc.stageGates.push(g);
        out.gateIds.push(g.id);
      }
      g.orderPasses = t.passes;
      if (t.targets && t.passes !== 'targets') g.orderTargets = true; else delete g.orderTargets;
      g.intention = passWords(o, t);
      keep[g.id] = 1;
      if (t.targets) host = g;
    });
    /* the targets: on the gate that carries them, made the first time, moved with their readings after */
    const mine = parts.gates ? doc.kpis.filter((k) => k && k.orderId === o.id) : [];
    if (!parts.gates) { /* the gates are left as they are */ }
    else if (host) {
      if (mine.length) mine.forEach((k) => { if (k.hostType === 'stageGate' && k.hostId !== host.id) { k.hostId = host.id; out.rehosted++; } });
      else reqTargets(o).forEach((spec, i) => { const k = targetKpi(spec, o, host, i, takenK); doc.kpis.push(k); out.kpiIds.push(k.id); });
    } else if (mine.length) {
      const kid = {}; mine.forEach((k) => { kid[k.id] = 1; });
      out.readings = doc.kpiUpdates.filter((u) => u && kid[u.kpiId]).length;
      doc.kpis = doc.kpis.filter((k) => !(k && kid[k.id]));
      doc.kpiUpdates = doc.kpiUpdates.filter((u) => !(u && kid[u.kpiId]));
    }
    linkReads(doc.kpis, o);
    /* gates the rule no longer makes */
    if (b0 && parts.gates) {
      const gone = {};
      b0.gates.forEach((g) => { if (!keep[g.id]) gone[g.id] = 1; });
      out.removed = Object.keys(gone).length;
      if (out.removed) {
        doc.stageGates = doc.stageGates.filter((g) => !(g && gone[g.id]));
        doc.stageGateEdges = doc.stageGateEdges.filter((e) => !(e && (gone[e.fromGate] || gone[e.toGate])));
      }
    }
    if (parts.gates) out.emptied = dropEmptySets(doc, was);
    /* the tile: made on the rule's board (its first, unless picked), removed when the rule has none */
    if (!parts.tile) return out;
    const boards = doc.boards.filter((x) => x && x.objectiveId === objId);
    const tl = rule.tile || {};
    const board = tl.on ? boards.find((x) => x.id === tl.boardId) || boards[0] || null : null;
    const b1 = bound(o, doc);
    if (b1 && b1.tile && (!board || b1.board !== board)) {
      b1.board.tiles = arr(b1.board.tiles).filter((t) => t !== b1.tile);
      out.tileRemoved = true;
    }
    const have = b1 && b1.tile && board && b1.board === board ? b1.tile : null;
    if (have) {
      const was = JSON.stringify(have.orderStages || {});
      if (rec(tl.stages) && Object.keys(tl.stages).length) have.orderStages = clone(tl.stages); else delete have.orderStages;
      out.restaged = JSON.stringify(have.orderStages || {}) !== was;
      /* new stages: the tile goes to the one of its order's step now */
      const at = out.restaged ? stageNow(o, have.orderStages, opt.P, opt.users) : null;
      if (at && have.col !== at && arr(board.columns).some((c) => c && c.id === at)) moveTile(board, have.id, at, null, opt.todayIso);
      /* a lane per customer: the customer's; one lane: the one the rule names, if it names one */
      const lane = tl.lanes === 'customer' ? laneFor(board, o, tl) : tl.laneId && arr(board.swimlanes).some((l) => l && l.id === tl.laneId) ? tl.laneId : null;
      if (lane && have.lane !== lane) { have.lane = lane; out.relaned = true; }
      out.tileId = have.id;
    } else if (board) {
      board.tiles = arr(board.tiles);
      const t = { id: newId('tile-ord', itemIds(board.tiles)), name: orderName(o), lane: laneFor(board, o, tl), col: null, startDate: opt.todayIso || null, enteredCol: null, gatePassed: {}, assignee: opt.who || null, orderId: o.id };
      if (rec(tl.stages) && Object.keys(tl.stages).length) t.orderStages = clone(tl.stages);
      board.tiles.push(t);
      const col = stageNow(o, t.orderStages, opt.P, opt.users) || opt.colId || pickCol(board, o, opt.P, opt.users);
      if (col) moveTile(board, t.id, col, t.lane, opt.todayIso);
      out.tileId = t.id;
      out.tileMade = true;
      if (out.tileRemoved) { out.tileRemoved = false; out.tileMoved = true; }
    }
    return out;
  }
  /* what applying a rule would change, worked out on a copy (the order's targets and readings only, the rest by id):
     applyTracking's result, and same: true when nothing would */
  function previewTracking(o, doc, rule, opt) {
    const kid = {};
    arr(doc && doc.kpis).forEach((k) => { if (k && k.orderId === o.id) kid[k.id] = 1; });
    const copy = {
      stageGateSets: clone(arr(doc && doc.stageGateSets)), stageGates: clone(arr(doc && doc.stageGates)), stageGateEdges: clone(arr(doc && doc.stageGateEdges)), boards: clone(arr(doc && doc.boards)),
      kpis: arr(doc && doc.kpis).map((k) => (k && kid[k.id] ? clone(k) : { id: k && k.id })),
      kpiUpdates: arr(doc && doc.kpiUpdates).filter((u) => u && kid[u.kpiId]).map((u) => ({ id: u.id, kpiId: u.kpiId }))
    };
    const r = applyTracking(clone(o), copy, rule, opt);
    r.same = !(r.gateIds.length || r.kpiIds.length || r.moved || r.removed || r.rehosted || r.emptied || r.renamed || r.repassed || r.tileMade || r.tileRemoved || r.tileMoved || r.restaged || r.relaned);
    r.doc = copy;
    return r;
  }
  /* a kanban move of a tile bound to an order, as its steps see it (board 3.4). Returns { kind: 'free' | 'mark' |
     'ship' | 'reopen' | 'refuse', row (the step it marks or reopens), why } */
  function tilePlan(o, tile, board, toCol, P, users) {
    const cols = arr(board && board.columns);
    const lastId = cols.length ? cols[cols.length - 1].id : null;
    const rows = steps(o, P, users);
    const cur = rows.find((r) => !r.done) || null;
    const si = shipInfo(o);
    if (!o || o.cancelled) return { kind: 'free' };
    const stages = rec(tile && tile.orderStages) ? tile.orderStages : null;
    if (!stages || !Object.keys(stages).length) return toCol === lastId && !si.all ? { kind: 'ship' } : { kind: 'free' };
    const stepOfCol = (c) => { const r = rows.find((x) => stages[x.id] === c); return r || null; };
    const to = stepOfCol(toCol);
    if (!to || !cur || to.i === cur.i || stages[cur.id] === toCol) return { kind: 'free' };
    if (to.i > cur.i) {
      /* one stage on: the steps from the current one up to the target's are all in the current step's stage */
      const between = rows.filter((r) => r.i > cur.i && r.i < to.i);
      if (between.some((r) => !r.done && stages[r.id] && stages[r.id] !== stages[cur.id])) return { kind: 'refuse', why: 'Move it one stage at a time.' };
      if (cur.team !== 'tech') return { kind: 'refuse', why: 'Sales marks ' + cur.name + '.' };
      if (cur.step.done === 'answer') return { kind: 'refuse', why: 'Answer its Technical agreement on the order first.' };
      if (cur.step.done === 'shipped') return si.all ? { kind: 'free' } : { kind: 'ship', row: cur };
      if (cur.step.done === 'manual') return { kind: 'mark', row: cur };
      return { kind: 'refuse', why: cur.name + ' is marked on the order.' };
    }
    /* back: reopens the last step done before the current one, when it was marked by hand */
    const prev = rows.filter((r) => r.i < cur.i && r.done).pop() || null;
    if (!prev || stages[prev.id] !== toCol) return { kind: 'refuse', why: 'Move it back one stage at a time.' };
    if (prev.team === 'tech' && prev.step.done === 'manual' && !prev.skipped) return { kind: 'reopen', row: prev };
    return { kind: 'refuse', why: prev.name + ' is reopened on the order.' };
  }
  /* a requirement as agreed: technical's agreed values (a deviation) over what Sales asked */
  function agreedReq(o, q) {
    const a = answered(o) ? o.agreement : null;
    const t = a && rec(a.targets) ? a.targets[q && q.id] : null;
    return rec(t) ? Object.assign({}, q, clone(t)) : q;
  }
  function reqDeviates(o, q) { return agreedReq(o, q) !== q && reqKey(agreedReq(o, q)) !== reqKey(q); }
  /* the targets the requirements become on the gate that carries them */
  function reqTargets(o) {
    const rs = arr(o && o.requirements);
    const sampleOf = (id) => rs.find((x) => x.id === id && x.type === 'samples') || null;
    const out = [];
    rs.forEach((q0) => {
      const q = agreedReq(o, q0);
      const sm = q.sampleId ? sampleOf(q.sampleId) : null;
      const sc = reqScope(o, q);
      const base = { reqId: q.id, part: '', name: String(q.name || reqKindWord(q.type)) + (sc ? ' · ' + sc : ''), unit: q.unit || '' };
      if (q.type === 'kpi') {
        if (q.targetType === 'binary') { out.push(Object.assign(base, { targetType: 'binary', direction: null, target: null, unit: '' })); return; }
        const t = Object.assign(base, { targetType: q.targetType === 'statistical' ? 'statistical' : 'demonstration', direction: q.direction || 'up', target: clone(q.target) });
        if (q.direction === 'range') t.rangeSpec = { mode: 'minmax' };
        if (t.targetType === 'statistical') { t.statistic = q.statistic || 'average'; t.readCount = sm ? sampleTotal(o, sm) : null; }
        out.push(t);
      } else if (q.type === 'dim') {
        /* one KPI per size (November 10), named "<requirement> - Length": a tolerance or min/max is the average of
           its readings within the range; at most or at least, the largest or the smallest reading */
        const rc = sm ? sampleTotal(o, sm) : unitsIn(reqLines(o, q)) || null;
        dimAxes(q).forEach((ax) => {
          const lim = dimLimits(ax);
          const t = Object.assign({}, base, { part: ax.key, name: String(q.name || reqKindWord(q.type)) + (ax.label ? ' - ' + ax.label : '') + (sc ? ' · ' + sc : ''), unit: ax.unit || '', targetType: 'statistical', readCount: rc });
          if (lim.lo != null && lim.hi != null) Object.assign(t, { statistic: 'average', direction: 'range', target: { lo: lim.lo, hi: lim.hi }, rangeSpec: { mode: 'minmax' } });
          else if (lim.hi != null) Object.assign(t, { statistic: 'max', direction: 'down', target: lim.hi });
          else if (lim.lo != null) Object.assign(t, { statistic: 'min', direction: 'up', target: lim.lo });
          else return;
          out.push(t);
        });
        /* area and volume (November 12): "<requirement> - Area", read as the sizes are, its readings worked out */
        dimCalcs(q).forEach((x) => {
          const c = calcInfo(q, x[0]);
          if (!c) return;
          const t = Object.assign({}, base, { part: x[0], name: String(q.name || reqKindWord(q.type)) + ' - ' + x[1] + (sc ? ' · ' + sc : ''), unit: c.unit, targetType: 'statistical', readCount: rc, calc: c.parts.slice() });
          if (c.lo != null && c.hi != null) Object.assign(t, { statistic: 'average', direction: 'range', target: { lo: c.lo, hi: c.hi }, rangeSpec: { mode: 'minmax' } });
          else if (c.hi != null) Object.assign(t, { statistic: 'max', direction: 'down', target: c.hi });
          else Object.assign(t, { statistic: 'min', direction: 'up', target: c.lo });
          out.push(t);
        });
      } else if (q.type === 'samples') {
        if (q.shipped) out.push(Object.assign(base, { part: 'shipped', name: base.name + ', supplied', targetType: 'demonstration', direction: 'up', target: sampleTotal(o, q), unit: 'samples' }));
      } else if (q.type === 'passfail' || q.type === 'doc') out.push(Object.assign(base, { targetType: 'binary', direction: null, target: null, unit: '' }));
    });
    return out;
  }
  /* what is bound to an order in one Execution document */
  function bound(o, doc) {
    const id = o && o.id;
    if (!id || !rec(doc)) return null;
    let tile = null, board = null;
    arr(doc.boards).forEach((b) => arr(b && b.tiles).forEach((t) => { if (!tile && t && t.orderId === id) { tile = t; board = b; } }));
    const set = arr(doc.stageGateSets).find((x) => x && x.orderId === id) || null;
    const gates = arr(doc.stageGates).filter((g) => g && g.orderId === id);
    const kpis = arr(doc.kpis).filter((k) => k && k.orderId === id);
    if (!tile && !set && !gates.length) return null;
    const gateOf = {};
    gates.forEach((g) => { if (g.orderStepId && !gateOf[g.orderStepId]) gateOf[g.orderStepId] = g; });
    return { tile: tile, board: board, set: set, gates: gates, gateOf: gateOf, kpis: kpis };
  }
  /* a tile moved the way the kanban moves one (RD.dropTile): the stage clock restarts, columns passed are stamped */
  function moveTile(board, tileId, toCol, toLane, iso) {
    const cols = arr(board && board.columns), t = arr(board && board.tiles).find((x) => x && x.id === tileId);
    if (!t) return false;
    if (toCol != null && t.col !== toCol) { t.col = toCol; t.enteredCol = iso || t.enteredCol; }
    if (toLane != null) t.lane = toLane;
    const cur = cols.findIndex((c) => c.id === t.col);
    if (cur >= 0) {
      const gp = rec(t.gatePassed) ? t.gatePassed : {};
      cols.forEach((c, k) => { if (k < cur) { if (!gp[c.id]) gp[c.id] = iso || ''; } else if (gp[c.id]) delete gp[c.id]; });
      t.gatePassed = gp;
    }
    return true;
  }
  function passGate(g, on, why) { g.actualDate = on; g.status = 'hit'; g.completionMethod = 'manual'; g.overrideJustification = why; }
  function unpassGate(g) { g.actualDate = null; g.status = 'pending'; g.completionMethod = null; g.overrideJustification = null; }
  /* the targets as KPI records on a gate (new ids; a dimension's smallest reads the largest's sample) */
  function targetKpi(spec, o, gate, idx, taken) {
    const k = { id: newId('KPI-ORD', taken), objectiveId: gate.objectiveId, hostType: 'stageGate', hostId: gate.id, name: spec.name, targetType: spec.targetType, direction: spec.direction, target: clone(spec.target), unit: spec.unit, order: idx, orderId: o.id, orderReqId: spec.reqId, orderPart: spec.part };
    taken[k.id] = 1;
    applySpec(k, spec);
    return k;
  }
  function applySpec(k, spec) {
    k.name = spec.name; k.targetType = spec.targetType; k.direction = spec.direction; k.target = clone(spec.target); k.unit = spec.unit;
    if (spec.rangeSpec) k.rangeSpec = clone(spec.rangeSpec); else delete k.rangeSpec;
    if (spec.targetType === 'statistical') { k.statistic = spec.statistic; if (spec.readCount != null) k.readCount = spec.readCount; else delete k.readCount; }
    else { delete k.statistic; delete k.readCount; }
    if (spec.calc) k.calc = spec.calc.slice(); else delete k.calc;   // worked out from these sizes (November 12)
  }
  function linkReads(kpis, o) {
    const mine = kpis.filter((k) => k.orderId === o.id);
    mine.forEach((k) => { if (k.orderPart === 'lo') { const hi = mine.find((x) => x.orderReqId === k.orderReqId && x.orderPart === 'hi'); if (hi) k.readsFrom = hi.id; else delete k.readsFrom; } });
  }
  /* make the tile and the gates. opt: { objectiveId, today, todayIso, who, P, users, rule } or, as before November
     10, { gates: bool, tile: { boardId, laneId, colId } | null }: the order's own workstream with a gate per
     technical step, and a tile starting in colId. Returns as applyTracking */
  function makeTracking(o, doc, opt) {
    opt = opt || {};
    if (opt.rule) return applyTracking(o, doc, normRule(opt.rule, arr(o && o.steps)), opt);
    /* as before: only adds what is asked (gates false, or no tile, leaves that part as it is) */
    const withTile = !!(opt.tile && opt.tile.boardId);
    const legacy = normRule({ layout: 'own', tile: withTile ? { on: true, boardId: opt.tile.boardId, laneId: opt.tile.laneId || null } : { on: false } }, arr(o && o.steps));
    return applyTracking(o, doc, legacy, Object.assign({}, opt, { colId: withTile ? opt.tile.colId || null : null, parts: { gates: opt.gates !== false, tile: withTile } }));
  }
  /* what passes each gate, in words (its intention in Stage-gates) */
  function passWords(o, t) {
    if (t.passes === 'answer') return 'From ' + label(o) + ': passes with the order’s Technical agreement.' + (t.targets ? ' Its targets are the order’s requirements.' : '');
    if (t.passes === 'shipped') return 'From ' + label(o) + ': passes when shipments cover every line.' + (t.targets ? ' Its targets are the order’s requirements.' : '');
    if (t.passes === 'targets') return 'From ' + label(o) + ': its targets are the order’s requirements' + (reqTargets(o).length ? '' : ' (none)') + '. Passing it marks ' + t.name + ' on the order.';
    return 'From ' + label(o) + ': passing it marks ' + t.name + ' on the order.';
  }
  /* after technical answers again: the gates' planned dates follow the steps' new due dates, and the targets follow
     the requirements as now agreed (changed in place; new ones added; gone ones removed with their readings) */
  function refreshTracking(o, doc, P, users) {
    const b = bound(o, doc);
    const res = { planned: 0, added: 0, changed: 0, removed: 0, readings: 0 };
    if (!b) return res;
    const tg = trackGates(o, P, users);
    tg.forEach((t) => { const g = b.gateOf[t.stepId]; if (g && g.actualDate == null && t.planned != null && g.plannedDate !== t.planned) { g.plannedDate = t.planned; res.planned++; } });
    /* the gate carrying the targets: marked so when it doesn't pass by them (a shipment, one gate per order) */
    const host = b.gates.find((g) => g.orderTargets) || b.gates.find((g) => g.orderPasses === 'targets') || null;
    if (!host) return res;
    const specs = reqTargets(o);
    const key = (r, p) => r + '|' + (p || '');
    const have = {};
    b.kpis.forEach((k) => { have[key(k.orderReqId, k.orderPart)] = k; });
    const takenK = itemIds(doc.kpis);
    /* a single size bound before November 10 had two targets ('hi', 'lo'; the smallest read the largest's sample):
       the largest (else the smallest) becomes its one target, so its readings stay */
    specs.forEach((spec) => {
      if (spec.part !== '' || have[key(spec.reqId, '')]) return;
      const old = have[key(spec.reqId, 'hi')] || have[key(spec.reqId, 'lo')];
      if (!old) return;
      delete have[key(spec.reqId, old.orderPart)];
      old.orderPart = '';
      delete old.readsFrom;
      have[key(spec.reqId, '')] = old;
    });
    specs.forEach((spec, i) => {
      const k = have[key(spec.reqId, spec.part)];
      if (k) {
        const before = JSON.stringify(k);
        applySpec(k, spec);
        if (JSON.stringify(k) !== before) res.changed++;
        k.order = i;
        delete have[key(spec.reqId, spec.part)];
      } else { doc.kpis.push(targetKpi(spec, o, host, i, takenK)); res.added++; }
    });
    const gone = Object.keys(have).map((x) => have[x].id);
    if (gone.length) {
      const g = {}; gone.forEach((x) => { g[x] = 1; });
      res.readings = arr(doc.kpiUpdates).filter((u) => u && g[u.kpiId]).length;
      doc.kpis = doc.kpis.filter((k) => !g[k.id]);
      doc.kpiUpdates = arr(doc.kpiUpdates).filter((u) => !(u && g[u.kpiId]));
      res.removed = gone.length;
    }
    linkReads(doc.kpis, o);
    return res;
  }
  /* each unit's area or volume (November 12): the readings of each size's current batch, oldest first, pair in
     order (the nth length with the nth width, and thickness: one unit); their product, in the KPI's unit, is the
     nth reading of its area or volume. Kept in step inside every change, before gates are checked against their
     targets: readings that no longer pair go, and nobody posts them by hand. Returns how many KPIs changed. */
  function batchOf(u) { return u && u.batch != null ? String(u.batch) : ''; }
  function currentReads(ups) {
    const xs = ups.map((u, i) => ({ u: u, i: i })).filter((x) => x.u && isFinite(Number(x.u.value)));
    if (!xs.length) return [];
    let best = xs[0];
    xs.forEach((x) => { if ((x.u.timestamp || 0) > (best.u.timestamp || 0)) best = x; });
    const b = batchOf(best.u);
    return xs.filter((x) => batchOf(x.u) === b).sort((a, c) => ((a.u.timestamp || 0) - (c.u.timestamp || 0)) || (a.i - c.i)).map((x) => x.u);
  }
  function calcReadings(o, doc) {
    const b = bound(o, doc);
    let n = 0;
    if (!b) return 0;
    b.kpis.forEach((k) => {
      if (!(k.orderPart === 'A' || k.orderPart === 'V')) return;
      const q0 = arr(o.requirements).find((x) => x && x.id === k.orderReqId);
      const c = q0 ? calcInfo(agreedReq(o, q0), k.orderPart) : null;
      const want = [];
      if (c) {
        const srcs = c.parts.map((pt) => b.kpis.find((x) => x.orderReqId === k.orderReqId && (x.orderPart || '') === pt) || null);
        if (srcs.every(Boolean)) {
          const lists = srcs.map((sk) => currentReads(arr(doc.kpiUpdates).filter((u) => u && u.kpiId === sk.id)));
          const m = Math.min.apply(null, lists.map((l) => l.length));
          for (let i = 0; i < m; i++) {
            let v = 1, ts = 0;
            lists.forEach((l, j) => { v *= Number(l[i].value) * c.factors[j]; ts = Math.max(ts, l[i].timestamp || 0); });
            want.push({ value: cleanNum(v), timestamp: ts });
          }
        }
      }
      const have = arr(doc.kpiUpdates).filter((u) => u && u.kpiId === k.id);
      const sig = (xs) => JSON.stringify(xs.map((u) => [u.value, u.timestamp || 0]));
      if (sig(have) === sig(want) && have.every((u) => u.calc)) return;
      doc.kpiUpdates = arr(doc.kpiUpdates).filter((u) => !(u && u.kpiId === k.id)).concat(want.map((w, i) => ({ id: 'UPD-' + k.id + '-calc-' + (i + 1), kpiId: k.id, value: w.value, timestamp: w.timestamp, note: '', calc: true })));
      n++;
    });
    return n;
  }
  /* every order's area and volume, in the Execution documents this page writes */
  function calcAll(ordersDoc, docs, opt) {
    opt = opt || {};
    let n = 0;
    orderList(ordersDoc).forEach((o) => {
      if (o.cancelled) return;
      const key = opt.keyOf ? opt.keyOf(o.deliveringObjectiveId) : '';
      const doc = rec(docs) ? docs[key] : null;
      if (!doc || !(opt.writable && opt.writable(key))) return;
      n += calcReadings(o, doc);
    });
    return n;
  }
  /* the states sync compares: per order with something bound, its gates and its steps */
  function snap(ordersDoc, docs, keyOf) {
    const m = {};
    orderList(ordersDoc).forEach((o) => {
      const doc = rec(docs) ? docs[keyOf(o.deliveringObjectiveId)] : null;
      const b = doc ? bound(o, doc) : null;
      if (!b) return;
      const gs = {}, ss = {};
      b.gates.forEach((g) => { gs[g.id] = { passed: g.actualDate != null, planned: num(g.plannedDate) }; });
      arr(o.steps).forEach((s) => { ss[s.id] = { done: num(s.doneOn) != null, expected: num(s.expectedOn) }; });
      const cur = arr(o.steps).find((s) => !stepState(o, s).done);
      m[o.id] = { gates: gs, steps: ss, shipped: shipInfo(o).all, cancelled: !!o.cancelled, cur: cur ? cur.id : null };
    });
    return m;
  }
  /* keep orders and their bound items in step after any change. opt: { keyOf(objId) -> document key,
     writable(key) -> bool, today, todayIso, now, who, P, users }. Returns what changed, for the toasts:
     [{ orderId, kind: 'marked' | 'unmarked' | 'passed' | 'unpassed' | 'expected' | 'planned' | 'tile', step, gate }] */
  function sync(ordersDoc, docs, before, opt) {
    opt = opt || {};
    const out = [];
    orderList(ordersDoc).forEach((o) => {
      if (o.cancelled) return;
      const key = opt.keyOf(o.deliveringObjectiveId);
      const doc = rec(docs) ? docs[key] : null;
      const b = doc ? bound(o, doc) : null;
      if (!b) return;
      const was = (before && before[o.id]) || null;
      const canExec = !!(opt.writable && opt.writable(key));
      /* an order given its PO number in the new format (November 13), or renumbered by customer (November 19): the tile,
         gates and set named with PO-1043, or with a number it had, follow */
      if (canExec && typeof o.ref === 'string' && o.ref) {
        const fix = (x) => { if (x && typeof x.name === 'string') { const nn = renamed(x.name, o); if (nn !== x.name) { x.name = nn; out.push({ orderId: o.id, kind: 'renamed' }); } } };
        fix(b.tile); fix(b.set); b.gates.forEach(fix);
      }
      const rows = steps(o, opt.P, opt.users);
      const logIt = (what, by) => { const w = by == null ? opt.who || '' : by; o.history = arr(o.history).concat([{ id: newId('h'), at: opt.now, by: w, what: what }]); o.changedAt = opt.now; o.changedBy = w; };
      b.gates.forEach((g) => {
        const r = rows.find((x) => x.id === g.orderStepId);
        if (!r) return;
        const s = r.step;
        const passes = g.orderPasses || (s.done === 'answer' ? 'answer' : s.done === 'shipped' ? 'shipped' : 'manual');
        const gw = was && was.gates[g.id], sw = was && was.steps[s.id];
        if (passes === 'answer' || passes === 'shipped' || r.skipped) {
          if (!canExec) return;
          if (r.done && g.actualDate == null) { passGate(g, r.on != null ? r.on : opt.today, (r.skipped ? 'Skipped on ' : 'Done on ') + label(o)); out.push({ orderId: o.id, kind: 'passed', gate: g, step: r.name }); }
          else if (!r.done && g.actualDate != null) { unpassGate(g); out.push({ orderId: o.id, kind: 'unpassed', gate: g, step: r.name }); }
        } else {
          const gNow = g.actualDate != null, sNow = num(s.doneOn) != null;
          const gChanged = !!gw && gw.passed !== gNow, sChanged = !!sw && sw.done !== sNow;
          if (gNow && !sNow) {
            if (sChanged && !gChanged) { if (canExec) { unpassGate(g); out.push({ orderId: o.id, kind: 'unpassed', gate: g, step: r.name }); } }
            else {
              /* the gate passed in this change: whoever made it; found already passed (passed elsewhere): nobody named */
              const by = gChanged ? opt.who || '' : '';
              s.doneOn = g.actualDate; s.doneAt = opt.now; s.doneBy = by; s.via = 'gate'; delete s.expectedOn;
              logIt('Marked ' + s.name + ' done: its gate passed', by);
              out.push({ orderId: o.id, kind: 'marked', gate: g, step: s.name });
              /* the steps done by hand just before it, still open, are done with it, as one date marks them in the
                 technical update (Patch 3: a system's Factory acceptance carries its targets, and Built comes first);
                 their gates follow */
              for (let i = r.i - 1; i >= 0; i--) {
                const q = rows[i];
                if (!q || q.skipped || num(q.step.doneOn) != null || q.team !== r.team || q.step.done !== 'manual') break;
                q.step.doneOn = g.actualDate; q.step.doneAt = opt.now; q.step.doneBy = by; q.step.via = 'gate'; delete q.step.expectedOn;
                logIt('Marked ' + q.name + ' done with ' + s.name + ': its gate passed', by);
                const g2 = b.gates.find((x) => x.orderStepId === q.id);
                out.push({ orderId: o.id, kind: 'marked', gate: g2 || g, step: q.name });
                if (g2 && g2.actualDate == null && canExec) { passGate(g2, g.actualDate, 'Done on ' + label(o) + ' with ' + s.name); out.push({ orderId: o.id, kind: 'passed', gate: g2, step: q.name }); }
              }
            }
          } else if (!gNow && sNow) {
            if (gChanged && !sChanged) { delete s.doneOn; delete s.doneAt; delete s.doneBy; delete s.via; logIt(s.name + ' reopened: its gate is no longer passed'); out.push({ orderId: o.id, kind: 'unmarked', gate: g, step: s.name }); }
            else if (canExec) { passGate(g, s.doneOn, 'Marked done on ' + label(o) + (String(s.note || '').trim() ? ': ' + String(s.note).trim() : '')); out.push({ orderId: o.id, kind: 'passed', gate: g, step: s.name }); }
          }
        }
        /* dates: a gate moved in Stage-gates moves the step's expected date; an expected date set on the order moves the gate */
        if ((passes === 'targets' || passes === 'manual' || passes === 'shipped') && !r.done && g.actualDate == null) {
          const pNow = num(g.plannedDate), eNow = num(s.expectedOn);
          const pWas = gw ? gw.planned : pNow, eWas = sw ? sw.expected : eNow;
          if (pNow !== pWas && pNow != null) {
            const want = pNow === r.due ? null : pNow;
            if (want !== eNow) { if (want == null) delete s.expectedOn; else s.expectedOn = want; logIt(s.name + (want == null ? ' back to its planned date' : ' now expected ' + dayWords(want)) + ': its gate moved'); out.push({ orderId: o.id, kind: 'expected', gate: g, step: s.name }); }
          } else if (eNow !== eWas && canExec) {
            const want = eNow != null ? eNow : r.due;
            if (want != null && want !== pNow) { g.plannedDate = want; out.push({ orderId: o.id, kind: 'planned', gate: g, step: s.name }); }
          }
        }
      });
      /* a tile whose stages follow the steps (November 10): to the stage of the order's current step when the step
         changes, or when it sits in another step's stage; a stage tied to no step keeps it until the step changes */
      const stages = b.tile && rec(b.tile.orderStages) && Object.keys(b.tile.orderStages).length ? b.tile.orderStages : null;
      if (b.tile && b.board && canExec && stages) {
        const curRow = rows.find((r) => !r.done) || null;
        const want = stageNow(o, stages, opt.P, opt.users);
        const cols = arr(b.board.columns);
        const inStep = rows.find((r) => stages[r.id] === b.tile.col) || null;
        const moved = !was || was.cur !== (curRow ? curRow.id : null);
        if (want && b.tile.col !== want && cols.some((c) => c.id === want) && (moved || (inStep && (!curRow || stages[curRow.id] !== b.tile.col)))) {
          if (moveTile(b.board, b.tile.id, want, null, opt.todayIso)) out.push({ orderId: o.id, kind: 'tile', step: curRow ? curRow.name : 'Done' });
        }
      }
      /* every line shipped: the tile goes to the board's last column */
      else if (b.tile && b.board && canExec && shipInfo(o).all && !(was && was.shipped)) {
        const cols = arr(b.board.columns);
        const last = cols.length ? cols[cols.length - 1].id : null;
        if (last && b.tile.col !== last && moveTile(b.board, b.tile.id, last, null, opt.todayIso)) out.push({ orderId: o.id, kind: 'tile', step: 'Shipped' });
      }
    });
    return out;
  }
  /* when technical confirms stopping a cancelled order: its tile goes (unless already in the last column), and so
     do the gates not yet passed, with their targets and readings; passed gates stay as a record */
  function stopCounts(o, doc) {
    const b = bound(o, doc);
    if (!b) return null;
    const cols = arr(b.board && b.board.columns);
    const tileGoes = !!b.tile && !(cols.length && b.tile.col === cols[cols.length - 1].id);
    const open = b.gates.filter((g) => g.actualDate == null);
    const ids = {}; open.forEach((g) => { ids[g.id] = 1; });
    const ks = arr(doc.kpis).filter((k) => k && k.hostType === 'stageGate' && ids[k.hostId]);
    const kid = {}; ks.forEach((k) => { kid[k.id] = 1; });
    return { tile: tileGoes, gates: open.length, kept: b.gates.length - open.length, targets: ks.length, readings: arr(doc.kpiUpdates).filter((u) => u && kid[u.kpiId]).length };
  }
  function stopTracking(o, doc) {
    const c = stopCounts(o, doc);
    if (!c) return null;
    const b = bound(o, doc);
    if (c.tile && b.board) b.board.tiles = arr(b.board.tiles).filter((t) => t !== b.tile);
    const ids = {}; b.gates.forEach((g) => { if (g.actualDate == null) ids[g.id] = 1; });
    const kid = {}; arr(doc.kpis).forEach((k) => { if (k && k.hostType === 'stageGate' && ids[k.hostId]) kid[k.id] = 1; });
    doc.stageGates = arr(doc.stageGates).filter((g) => !(g && ids[g.id]));
    doc.kpis = arr(doc.kpis).filter((k) => !(k && kid[k.id]));
    doc.kpiUpdates = arr(doc.kpiUpdates).filter((u) => !(u && kid[u.kpiId]));
    doc.stageGateEdges = arr(doc.stageGateEdges).filter((e) => !(e && (ids[e.fromGate] || ids[e.toGate])));
    const was = {}; b.gates.forEach((g) => { was[g.setId] = 1; }); if (b.set) was[b.set.id] = 1;
    dropEmptySets(doc, was);
    return c;
  }

  /* ------------------------------------------------------------ every order together: the Orders app (row 6, November 15)
     Boards 6.2 to 6.4 of the orders canvas, as decided November 15: an app of its own on the Hub, money for Sales and
     leaders, this year by default. The period keeps the orders received in it, by order date. Money is each line at its
     order price; a part shipment counts its part. Units stay in each line's own unit (samples, m², pieces, stacks).
     On time and lead time are the key results' own (RD's completeOnTime and leadTime): shipped complete by the date
     the order is held to, an open order past it late, one not due yet waiting; working days from the PO to shipped
     complete. An order with lines of two types counts under each, at each line's value, and once in the totals.
     Cancelled orders are listed but never counted. */
  const PERIODS = [['year', 'This year'], ['lastYear', 'Last year'], ['quarter', 'This quarter'], ['lastQuarter', 'Last quarter'], ['last12', 'Last 12 months'], ['all', 'All time']];
  const OA_EPOCH = Date.UTC(2020, 0, 1), OA_DAY = 86400000;
  function dayOfYmd(y, m, d) { return Math.round((Date.UTC(y, m, d) - OA_EPOCH) / OA_DAY); }
  function ymdOf(day) { const t = new Date(OA_EPOCH + day * OA_DAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; }
  /* a period's first and last day (null, null for all time) and its words: "This year, Jan 1 to Nov 16" */
  function periodOf(key, today) {
    const k = PERIODS.some((x) => x[0] === key) ? key : 'year';
    const lab = PERIODS.find((x) => x[0] === k)[1];
    if (k === 'all' || num(today) == null) return { key: k, start: null, end: null, label: lab, words: '', full: lab };
    const t = ymdOf(today), q = Math.floor(t.m / 3);
    let start, end, words;
    if (k === 'year') { start = dayOfYmd(t.y, 0, 1); end = dayOfYmd(t.y, 11, 31); words = 'Jan 1 to ' + dayWords(today); }
    else if (k === 'lastYear') { start = dayOfYmd(t.y - 1, 0, 1); end = dayOfYmd(t.y - 1, 11, 31); words = String(t.y - 1); }
    else if (k === 'quarter') { start = dayOfYmd(t.y, q * 3, 1); end = dayOfYmd(t.y, q * 3 + 3, 0); words = 'Q' + (q + 1) + ' ' + t.y; }
    else if (k === 'lastQuarter') { const y = q ? t.y : t.y - 1, q0 = q ? q - 1 : 3; start = dayOfYmd(y, q0 * 3, 1); end = dayOfYmd(y, q0 * 3 + 3, 0); words = 'Q' + (q0 + 1) + ' ' + y; }
    else { start = dayOfYmd(t.y - 1, t.m, t.d + 1); end = today; words = dayWords(start) + ', ' + ymdOf(start).y + ' to ' + dayWords(today); }
    return { key: k, start: start, end: end, label: lab, words: words, full: lab + ', ' + words };
  }
  function inPeriod(day, per) { return !per || per.start == null ? true : num(day) != null && day >= per.start && day <= per.end; }
  /* shipped complete: every line with a quantity shipped in full, on the day of its last shipment (as RD's ordCompleteOn) */
  function completeOn(o) {
    const si = shipInfo(o);
    if (!si.all) return null;
    let last = null;
    arr(o && o.shipments).forEach((s) => { if (s && num(s.on) != null && (last == null || s.on > last)) last = s.on; });
    return last;
  }
  function lineUnit(P, l) { return String((l && l.unit) || '').trim() || KIND_UNIT[lineKind(P, l)] || 'units'; }
  function r2(x) { return Math.round(x * 100) / 100; }
  /* one order, counted: its lines in their units and at their prices, shipped, on time and lead time */
  function facts(o, P, today) {
    const got = shippedOf(o), cancelled = !!(o && o.cancelled);
    const lines = arr(o && o.lines).filter((l) => rec(l) && l.id).map((l) => {
      const q = num(l.qty) || 0, price = num(l.unitPrice), sh = Math.min(q, got[l.id] || 0);
      return { id: l.id, kind: lineKind(P, l), unit: lineUnit(P, l), qty: q, shipped: sh, value: lineTotal(l), shippedValue: price != null ? r2(sh * price) : 0, unitLine: isUnitLine(l), l: l };
    });
    const value = r2(lines.reduce((a, x) => a + x.value, 0)), shippedValue = r2(lines.reduce((a, x) => a + x.shippedValue, 0));
    const done = cancelled ? null : completeOn(o), held = committedShip(o), recd = num(o && o.receivedOn);
    let onTime = null, lateBy = 0;
    if (!cancelled && held != null) {
      if (done != null) { onTime = done <= held; lateBy = Math.max(0, wdBetween(held, done)); }
      else if (num(today) != null && today > held) { onTime = false; lateBy = Math.max(0, wdBetween(held, today)); }
    }
    const ul = lines.some((x) => x.unitLine) ? lines.filter((x) => x.unitLine) : lines;
    return {
      o: o, id: o && o.id, no: num(o && o.no), label: label(o), customer: String((o && o.customer) || '').trim(), received: recd,
      kind: orderKind(P, o), kinds: orderKinds(P, o), cancelled: cancelled, complete: done != null, completeOn: done, open: !cancelled && done == null,
      held: held, onTime: onTime, lateBy: lateBy, noDate: !cancelled && held == null, lead: done != null && recd != null ? wdBetween(recd, done) : null,
      value: value, shippedValue: shippedValue, toShip: cancelled ? 0 : r2(value - shippedValue),
      units: ul.reduce((a, x) => a + x.qty, 0), unitsShipped: ul.reduce((a, x) => a + x.shipped, 0), lines: lines
    };
  }
  function median(xs) {
    const s = arr(xs).filter((x) => num(x) != null).sort((a, b) => a - b);
    if (!s.length) return null;
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  /* on time: shipped complete by the date held to; late, past it; waiting, not due yet; no date, none to keep */
  function onTimeOf(fs) {
    const r = { on: 0, late: 0, due: 0, wait: 0, noDate: 0 };
    arr(fs).forEach((f) => { if (f.onTime === true) r.on++; else if (f.onTime === false) r.late++; else if (f.noDate) r.noDate++; else r.wait++; });
    r.due = r.on + r.late;
    return r;
  }
  /* units by unit, the type's own first, then the most ordered: [{ unit, ordered, shipped }] */
  function unitsOf(lines, kind) {
    const u = {};
    arr(lines).forEach((x) => { const k = x.unit; if (!u[k]) u[k] = { unit: k, ordered: 0, shipped: 0 }; u[k].ordered += x.qty; u[k].shipped += x.shipped; });
    const own = KIND_UNIT[kind];
    return Object.keys(u).map((k) => ({ unit: k, ordered: r2(u[k].ordered), shipped: r2(u[k].shipped) }))
      .sort((a, b) => (a.unit === own ? 0 : 1) - (b.unit === own ? 0 : 1) || b.ordered - a.ordered || (a.unit < b.unit ? -1 : 1));
  }
  /* the months a period covers, up to today ("Oct", or "Oct 2025" across years) */
  function monthsOf(per, fs, today) {
    let start = per && per.start != null ? per.start : null;
    if (start == null) arr(fs).forEach((f) => { if (num(f.received) != null && (start == null || f.received < start)) start = f.received; });
    if (start == null || num(today) == null) return [];
    const endDay = per && per.end != null ? Math.min(per.end, today) : today;
    const a = ymdOf(start), b = ymdOf(Math.max(start, endDay)), out = [];
    for (let y = a.y, m = a.m, guard = 0; (y < b.y || (y === b.y && m <= b.m)) && guard < 600; guard++) {
      out.push({ key: y + '-' + (m < 9 ? '0' : '') + (m + 1), y: y, m: m, start: dayOfYmd(y, m, 1), end: dayOfYmd(y, m + 1, 0) });
      if (++m > 11) { m = 0; y++; }
    }
    const years = out.length && out[0].y !== out[out.length - 1].y;
    out.forEach((x, i) => { x.label = MON[x.m] + (years && (i === 0 || x.m === 0) ? ' ' + x.y : ''); x.long = MONTH_NAME[x.m] + ' ' + x.y; });
    return out;
  }
  const MONTH_NAME = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const OA_KINDS = KINDS.map((k) => k[0]);
  /* everything the overview counts, from the orders received in the period (counted with facts) */
  function rollup(fs, per, today) {
    fs = arr(fs);
    const live = fs.filter((f) => !f.cancelled);
    const leads = live.filter((f) => f.lead != null).map((f) => f.lead);
    const value = r2(live.reduce((a, f) => a + f.value, 0)), shipped = r2(live.reduce((a, f) => a + f.shippedValue, 0));
    const totals = {
      orders: live.length, cancelled: fs.length - live.length, value: value, shipped: shipped, toShip: r2(value - shipped),
      open: live.filter((f) => f.open).length, complete: live.filter((f) => f.complete).length,
      onTime: onTimeOf(live), lead: median(leads), leadN: leads.length
    };
    const kinds = OA_KINDS.concat(live.some((f) => f.lines.some((x) => !x.kind)) ? [''] : []);
    const byType = kinds.map((k) => {
      const os = live.filter((f) => f.lines.some((x) => x.kind === k));
      const ls = [].concat.apply([], os.map((f) => f.lines.filter((x) => x.kind === k)));
      const ld = os.filter((f) => f.lead != null).map((f) => f.lead);
      return {
        k: k, word: KIND_WORD[k] || 'No type yet', orders: os.length, open: os.filter((f) => f.open).length,
        value: r2(ls.reduce((a, x) => a + x.value, 0)), shipped: r2(ls.reduce((a, x) => a + x.shippedValue, 0)), units: unitsOf(ls, k),
        onTime: onTimeOf(os), lead: median(ld), leads: ld, late: os.filter((f) => f.onTime === false).map((f) => f.label)
      };
    });
    const months = monthsOf(per, live, today).map((mo) => {
      const rec0 = live.filter((f) => f.received != null && f.received >= mo.start && f.received <= mo.end);
      const byKind = {}, valueByKind = {};
      kinds.forEach((k) => { byKind[k] = rec0.filter((f) => f.kind === k).length; valueByKind[k] = r2(rec0.reduce((a, f) => a + f.lines.filter((x) => x.kind === k).reduce((b, x) => b + x.value, 0), 0)); });
      let shippedV = 0;
      live.forEach((f) => arr(f.o.shipments).forEach((s) => { if (s && num(s.on) != null && s.on >= mo.start && s.on <= mo.end) arr(s.lines).forEach((x) => { const l = f.lines.find((y) => y.id === (x && x.lineId)); if (l && num(l.l.unitPrice) != null) shippedV += (num(x.qty) || 0) * l.l.unitPrice; }); }));
      return Object.assign(mo, { count: rec0.length, byKind: byKind, value: r2(rec0.reduce((a, f) => a + f.value, 0)), valueByKind: valueByKind, shipped: r2(shippedV) });
    });
    const cs = {};
    live.forEach((f) => {
      const key = f.customer.toLowerCase() || '(none)';
      const c = cs[key] || (cs[key] = { key: key, name: f.customer || 'No customer', orders: 0, open: 0, value: 0, shipped: 0, byKind: {}, ordersByKind: {} });
      c.orders++; if (f.open) c.open++;
      c.value = r2(c.value + f.value); c.shipped = r2(c.shipped + f.shippedValue);
      f.lines.forEach((x) => { c.byKind[x.kind] = r2((c.byKind[x.kind] || 0) + x.value); });
      c.ordersByKind[f.kind] = (c.ordersByKind[f.kind] || 0) + 1;
    });
    const customers = Object.keys(cs).map((k) => cs[k]).sort((a, b) => b.value - a.value || b.orders - a.orders || (a.name < b.name ? -1 : 1));
    return { totals: totals, byType: byType, months: months, customers: customers, kinds: kinds };
  }
  /* one type, in its own terms: by model (and unit), its customers, what's worked out from the spec, month by month in its
     main units, and each order's lead time */
  const OA_WORKED = { membrane: [['m2', 'Membrane', 'm²']], ccm: [['anG', 'Anode metal', 'g'], ['caG', 'Cathode metal', 'g']], uccm: [['anG', 'Anode metal', 'g'], ['caG', 'Cathode metal', 'g']],
    mea: [['anG', 'Anode metal', 'g'], ['caG', 'Cathode metal', 'g']], stack: [['powerOrder', 'Rated power', 'kW']], system: [['powerOrder', 'Rated power', 'kW'], ['h2Order', 'Hydrogen made', 'kg/day']] };
  function typeRollup(fs, kind, P, per, today) {
    const live = arr(fs).filter((f) => !f.cancelled && f.lines.some((x) => x.kind === kind));
    const ls = [].concat.apply([], live.map((f) => f.lines.filter((x) => x.kind === kind).map((x) => ({ f: f, x: x }))));
    const models = {};
    ls.forEach((e) => {
      const name = lineName(P, e.x.l), key = name + '|' + e.x.unit;
      const m = models[key] || (models[key] = { key: key, name: name, unit: e.x.unit, headline: headline(P, e.x.l), orders: [], qty: 0, shipped: 0, value: 0, customers: [] });
      if (m.orders.indexOf(e.f.id) < 0) m.orders.push(e.f.id);
      if (e.f.customer && m.customers.indexOf(e.f.customer) < 0) m.customers.push(e.f.customer);
      m.qty = r2(m.qty + e.x.qty); m.shipped = r2(m.shipped + e.x.shipped); m.value = r2(m.value + e.x.value);
    });
    const byModel = Object.keys(models).map((k) => Object.assign(models[k], { n: models[k].orders.length })).sort((a, b) => b.value - a.value || b.qty - a.qty || (a.name < b.name ? -1 : 1));
    const cs = {};
    ls.forEach((e) => {
      const key = e.f.customer.toLowerCase() || '(none)';
      const c = cs[key] || (cs[key] = { key: key, name: e.f.customer || 'No customer', ids: [], lines: [], value: 0 });
      if (c.ids.indexOf(e.f.id) < 0) c.ids.push(e.f.id);
      c.lines.push(e.x); c.value = r2(c.value + e.x.value);
    });
    const customers = Object.keys(cs).map((k) => ({ key: k, name: cs[k].name, orders: cs[k].ids.length, units: unitsOf(cs[k].lines, kind), value: cs[k].value }))
      .sort((a, b) => b.value - a.value || b.orders - a.orders || (a.name < b.name ? -1 : 1));
    const worked = (OA_WORKED[kind] || []).map((w) => {
      let ordered = 0, shipped = 0, n = 0;
      ls.forEach((e) => { const v = calcNum(P, e.x.l, w[0]); if (v == null) return; n++; ordered += v; if (e.x.qty > 0) shipped += v * e.x.shipped / e.x.qty; });
      return { key: w[0], label: w[1], unit: w[2], lines: n, ordered: Number(ordered.toPrecision(12)), shipped: Number(shipped.toPrecision(12)) };
    }).filter((w) => w.lines > 0);
    const units = unitsOf(ls.map((e) => e.x), kind);
    const months = monthsOf(per, live, today);
    const byUnit = units.slice(0, 2).map((u) => ({
      unit: u.unit,
      months: months.map((mo) => {
        let o0 = 0, s0 = 0;
        ls.forEach((e) => {
          if (e.x.unit !== u.unit) return;
          if (e.f.received != null && e.f.received >= mo.start && e.f.received <= mo.end) o0 += e.x.qty;
          arr(e.f.o.shipments).forEach((s) => { if (s && num(s.on) != null && s.on >= mo.start && s.on <= mo.end) arr(s.lines).forEach((y) => { if (y && y.lineId === e.x.id) s0 += num(y.qty) || 0; }); });
        });
        return { key: mo.key, label: mo.label, long: mo.long, ordered: r2(o0), shipped: r2(s0) };
      })
    }));
    const leads = live.filter((f) => f.lead != null).map((f) => {
      const own = f.lines.filter((x) => x.kind === kind);
      return { id: f.id, label: f.label, lead: f.lead, late: f.onTime === false, unit: own.length ? own[0].unit : '' };
    }).sort((a, b) => a.lead - b.lead);
    const ld = leads.map((x) => x.lead);
    return {
      kind: kind, word: KIND_WORD[kind] || 'No type yet', orders: live.length, open: live.filter((f) => f.open).length,
      value: r2(ls.reduce((a, e) => a + e.x.value, 0)), shipped: r2(ls.reduce((a, e) => a + e.x.shippedValue, 0)),
      units: units, onTime: onTimeOf(live), lead: median(ld), leads: leads, late: live.filter((f) => f.onTime === false).map((f) => f.label),
      byModel: byModel, customers: customers, worked: worked, byUnit: byUnit, months: months
    };
  }
  /* the table as a spreadsheet: one row per order line (decided November 14); money only for those who see it */
  function csvRows(fs, P, opts) {
    opts = opts || {};
    const money = opts.money !== false;
    /* its history at the end (November 18), so a file exported here imports back with it: each line's last shipment, the
       delivery, and for those who see money the invoice and the day it was paid in full */
    /* and its technical update (November 18), as Import CSV reads it: the line's last shipment's carrier, tracking and
       exporter ref; the finished date (a system's installed and site acceptance dates too); each line's names, number
       made, process record, dimensions as made and notes, the process record's and dimensions' columns those of the
       types exported */
    /* colsOf (Ship Out Samples): more orders whose types and site dates add their columns, so the columns stay put
       while filters change the rows */
    const kinds = {};
    let free = false, site = false;
    arr(fs).concat(arr(opts.colsOf)).forEach((f) => {
      f.lines.forEach((x) => { kinds[x.kind || ''] = 1; if (rec(x.l && x.l.made) && x.l.made.dimsText) free = true; });
      const ts = techSteps(f.o);
      if (ts.install || ts.sat) site = true;
    });
    const procCols = TECH_PROC.filter((c) => c.kinds.some((k) => kinds[k]));
    const dimCols = TECH_DIMS.filter((c) => c.kinds.some((k) => kinds[k]) || (c.free && (free || kinds[''])));
    const head = ['PO number', 'Customer', 'Customer PO', 'Order date', 'Type', 'Line', 'Product', 'Quantity', 'Unit'].concat(money ? ['Unit price', 'Line value'] : [], ['Shipped'], money ? ['Shipped value'] : [],
      ['Held to', 'Firmness', 'Where it is', 'Taken by', 'Delivered by', 'Shipped on', 'Carrier', 'Tracking', 'Exporter ref', 'Delivered on'], money ? ['Invoice', 'Invoiced on', 'Paid on'] : [],
      ['Finished on'], site ? ['Installed on', 'Site acceptance on'] : [], ['Serial numbers or names', 'Number made'], procCols.map((c) => c.label), dimCols.map((c) => c.label), ['Production notes']);
    const isoD = (d) => (num(d) == null ? '' : new Date(OA_EPOCH + d * OA_DAY).toISOString().slice(0, 10));
    const out = [head];
    arr(fs).forEach((f) => {
      const o = f.o, where = typeof opts.status === 'function' ? opts.status(f) : f.cancelled ? 'Cancelled' : f.complete ? 'Shipped complete' : 'Open';
      const obj = (id) => (typeof opts.objName === 'function' ? opts.objName(id) : id || '');
      const lastShip = lastShipOf(o), h = histOf(o, P), ts = techSteps(o);
      (f.lines.length ? f.lines : [null]).forEach((x, i) => {
        const sh = x ? lastShip[x.id] : null, m = x && rec(x.l.made) ? x.l.made : {}, mf = x ? madeOf(x.kind || '', x.l.spec) : [];
        const proc = procCols.map((c) => (x && c.kinds.indexOf(x.kind || '') >= 0 && rec(m.proc) && m.proc[c.pk] != null ? m.proc[c.pk] : ''));
        const dims = dimCols.map((c) => { const sf = mf.find((y) => y.made === c.label), t = sf ? dimText(sf, rec(m.dims) ? m.dims[sf.key] : null, true) : ''; return t || (c.free ? m.dimsText || '' : ''); });
        out.push([f.label, f.customer, String((o && o.customerPo) || ''), isoD(f.received), x ? KIND_WORD[x.kind] || '' : '', x ? String(i + 1) : '', x ? lineName(P, x.l) : '',
          x ? x.qty : '', x ? x.unit : ''].concat(money ? [x && num(x.l.unitPrice) != null ? x.l.unitPrice : '', x ? x.value : ''] : [], [x ? x.shipped : ''], money ? [x ? x.shippedValue : ''] : [],
          [isoD(f.held), o && o.firmness === 'asap' ? 'ASAP' : FIRM_WORD[o && o.firmness] || '', where, obj(o && o.salesObjectiveId), obj(o && o.deliveringObjectiveId),
            sh ? isoD(sh.on) : '', sh ? sh.carrier || '' : '', sh ? sh.tracking || '' : '', sh ? sh.exporterRef || '' : '', isoD(h.deliveredOn)], money ? [h.invoice, isoD(h.invoicedOn), isoD(h.paidOn)] : [],
          [isoD(finishedOf(o))], site ? [isoD(stepDoneOn(ts.install)), isoD(stepDoneOn(ts.sat))] : [], [m.names || '', num(m.count) != null ? m.count : ''], proc, dims, [m.notes || '']));
      });
    });
    return out;
  }
  function csvText(rows) {
    const cell = (v) => { const t = v == null ? '' : String(v); return /[",\r\n]/.test(t) || /^\s|\s$/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    return arr(rows).map((r) => arr(r).map(cell).join(',')).join('\r\n') + '\r\n';
  }

  /* ------------------------------------------------------------ rich notes (November 19)
     Asked (Corey, November 19): "Also, make the Production notes rich text." A note stays text with a few marks, so
     search, Export CSV and Import CSV read and write it as before: **bold**, *italic* (or _italic_), a line starting
     "- " (or "* ", "• ") an item of a bulleted list, "1. " an item of a numbered one, a blank line between paragraphs;
     \* is a star. richOf reads it into blocks to show; richPlain into one line (a cell, sorting, grouping); richWrap,
     richList and richEnter are what the box's buttons, Ctrl/Cmd+B and Ctrl/Cmd+I, and Enter in a list do to it */
  const RICH_UL = /^ {0,3}([-*•])[ \t]+(.*)$/, RICH_OL = /^ {0,3}(\d{1,4})([.)])[ \t]+(.*)$/;
  function richClose(s, from, m) {
    for (let j = from; j <= s.length - m.length; j++) {
      if (s[j] === '\\') { j++; continue; }
      if (!s.startsWith(m, j)) continue;
      if (m.length === 1 && s[j + 1] === m) { j++; continue; }                 // a pair: not one mark's end
      if (m[0] === '_' && /[A-Za-z0-9]/.test(s[j + m.length] || '')) continue;   // inside a word (snake_case)
      return j;
    }
    return -1;
  }
  /* a line's runs: [{ t, b, i }] */
  function richRuns(s, b, i, out) {
    let buf = '', k = 0;
    const flush = () => { if (buf) { out.push({ t: buf, b: !!b, i: !!i }); buf = ''; } };
    while (k < s.length) {
      const c = s[k];
      if (c === '\\' && '*_\\'.indexOf(s[k + 1] || '-') >= 0) { buf += s[k + 1]; k += 2; continue; }
      if ((c === '*' || c === '_') && !(c === '_' && /[A-Za-z0-9]/.test(s[k - 1] || ''))) {
        const m = s[k + 1] === c ? c + c : c, o = k + m.length, e = richClose(s, o, m);
        if (e > o && !/\s/.test(s[o]) && !/\s/.test(s[e - 1]) && !(m.length === 2 ? b : i)) {
          flush();
          richRuns(s.slice(o, e), b || m.length === 2, i || m.length === 1, out);
          k = e + m.length;
          continue;
        }
      }
      buf += c;
      k++;
    }
    flush();
    return out;
  }
  /* the note in blocks: [{ type: 'p' | 'ul' | 'ol', start (a numbered list's first number), rows: [runs] }]; a
     paragraph's rows are its lines, a list's its items (an empty item left out) */
  function richOf(text) {
    const out = [];
    let cur = null;
    String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((ln) => {
      const u = RICH_UL.exec(ln), o = u ? null : RICH_OL.exec(ln), t = u ? u[2] : o ? o[3] : ln.trim();
      const type = u ? 'ul' : o ? 'ol' : t ? 'p' : '';
      if (!type) { cur = null; return; }
      if (!t.trim()) return;
      if (!cur || cur.type !== type) { cur = { type: type, start: o ? Number(o[1]) : null, rows: [] }; out.push(cur); }
      cur.rows.push(richRuns(t.trim(), false, false, []));
    });
    return out;
  }
  /* in one line: each line and item, a numbered one with its number, between dots */
  function richPlain(text) {
    const segs = [];
    richOf(text).forEach((bl) => bl.rows.forEach((r, j) => { const t = r.map((x) => x.t).join(''); segs.push(bl.type === 'ol' ? bl.start + j + '. ' + t : t); }));
    return segs.join(' · ');
  }
  /* any mark at all: a list, or bold or italic words */
  function richHas(text) { return richOf(text).some((bl) => bl.type !== 'p' || bl.rows.some((r) => r.some((x) => x.b || x.i))); }
  function richAt(v, a, b) { v = String(v == null ? '' : v); a = Math.max(0, Math.min(num(a) == null ? v.length : a, v.length)); return [v, a, Math.max(a, Math.min(num(b) == null ? a : b, v.length))]; }
  /* Bold ('**') or Italic ('*') on what's selected, line by line: its marks put round it (the spaces and a list's
     mark at its ends left out), or taken off one line already marked; nothing selected, a pair to type into (an
     empty pair taken away). Returns { v, a, b }: the text, and what to select after */
  function richWrap(v0, a0, b0, m) {
    const [v, a, b] = richAt(v0, a0, b0), n = m.length;
    const stars = (x, d) => { let c = 0; while (v[d < 0 ? x - 1 - c : x + c] === '*') c++; return c; };
    const marked = (s, e) => { const pre = stars(s, -1), post = stars(e, 1); return n === 2 ? pre >= 2 && post >= 2 : pre % 2 === 1 && post % 2 === 1; };   // italic: an odd run of stars each side
    if (a === b) {
      if (marked(a, a)) return { v: v.slice(0, a - n) + v.slice(a + n), a: a - n, b: a - n };
      return { v: v.slice(0, a) + m + m + v.slice(a), a: a + n, b: a + n };
    }
    const ls = v.lastIndexOf('\n', a - 1) + 1, pieces = [];
    let x = a;
    v.slice(a, b).split('\n').forEach((part) => {
      let s = x, e = x + part.length;
      const lm = s === ls || v[s - 1] === '\n' ? RICH_UL.exec(v.slice(s, e)) || RICH_OL.exec(v.slice(s, e)) : null;
      if (lm) s = e - lm[lm.length - 1].length;
      while (s < e && /\s/.test(v[s])) s++;
      while (e > s && /\s/.test(v[e - 1])) e--;
      if (e > s) pieces.push([s, e]);
      x += part.length + 1;
    });
    if (!pieces.length) return { v: v, a: a, b: b };
    if (pieces.length === 1 && marked(pieces[0][0], pieces[0][1])) {
      const [s, e] = pieces[0];
      return { v: v.slice(0, s - n) + v.slice(s, e) + v.slice(e + n), a: s - n, b: e - n };
    }
    let out = '', at = 0, shift = 0;
    pieces.forEach(([s, e]) => { out += v.slice(at, s) + m + v.slice(s, e) + m; at = e; shift += 2 * n; });
    out += v.slice(at);
    return { v: out, a: pieces.length === 1 ? pieces[0][0] + n : a, b: pieces.length === 1 ? pieces[0][1] + n : b + shift };
  }
  /* a bulleted ('ul') or numbered ('ol') list on the lines selected: each made an item (a numbered one counting from
     1), or, when they are all items of it already, made lines again */
  function richList(v0, a0, b0, kind) {
    const [v, a, b] = richAt(v0, a0, b0);
    const s = v.lastIndexOf('\n', a - 1) + 1;
    let e = v.indexOf('\n', b > a && v[b - 1] === '\n' ? b - 1 : b);
    if (e < 0) e = v.length;
    const lines = v.slice(s, e).split('\n'), re = kind === 'ol' ? RICH_OL : RICH_UL;
    const strip = (ln) => { const u = RICH_UL.exec(ln), o = u ? null : RICH_OL.exec(ln); return u ? u[2] : o ? o[3] : ln; };
    const off = lines.some((ln) => ln.trim()) && lines.every((ln) => !ln.trim() || re.test(ln));
    let k = 0;
    const out = lines.map((ln) => (off ? strip(ln) : lines.length > 1 && !ln.trim() ? ln : (kind === 'ol' ? ++k + '. ' : '- ') + strip(ln)));
    const block = out.join('\n'), nv = v.slice(0, s) + block + v.slice(e);
    if (lines.length > 1 || a !== b) return { v: nv, a: s, b: s + block.length };
    const c = s + (out[0].length - strip(lines[0]).length) + Math.max(0, a - s - (lines[0].length - strip(lines[0]).length));
    return { v: nv, a: c, b: c };
  }
  /* Enter in a list's item: the next item (a numbered one counting on); in an empty one, the list ends there. null
     when it's not in an item's text: a new line, as anywhere else */
  function richEnter(v0, a0, b0) {
    const [v, a, b] = richAt(v0, a0, b0);
    if (a !== b) return null;
    const s = v.lastIndexOf('\n', a - 1) + 1;
    let e = v.indexOf('\n', a);
    if (e < 0) e = v.length;
    const ln = v.slice(s, e), u = RICH_UL.exec(ln), o = u ? null : RICH_OL.exec(ln);
    if (!u && !o) return null;
    const t = u ? u[2] : o[3], pre = ln.length - t.length;
    if (a - s < pre) return null;
    if (!t.trim()) return { v: v.slice(0, s) + v.slice(e), a: s, b: s };
    const next = u ? ln.slice(0, pre) : ln.slice(0, pre).replace(/\d+/, String(Number(o[1]) + 1));
    return { v: v.slice(0, a) + '\n' + next + v.slice(a), a: a + 1 + next.length, b: a + 1 + next.length };
  }

  /* ------------------------------------------------------------ how a line was made (December 2)
     Asked (Corey, December 2): the technical update takes, for each line, its base membrane (name, lot, order #),
     sPPSU (solution wt%, batch #), blade height, crosslinker (type, amount per RU), solvent type, crosslinking
     conditions, glue layer if present (solution wt%, layers, blade height) and decal conditions (pressure, time,
     temperature, anode and cathode decal size, L and W); for each unit (CT-1, CT-2 …) its anode and cathode catalyst
     tapes (name, catalyst species, catalyst loading), the sample's catalyst loading (anode and cathode decal %, and
     each catalyst loading, mg/cm², worked out as the tape's loading × the decal % unless typed) and notes. "The inputs
     should then be consolidated into the Production Notes cells of the Ship Out Samples view and editable as simple
     rich text", in that order. Decided (Corey, December 2; canvas row 8):
       N-1 each line the inputs write follows its input until someone edits that line by hand; lines typed by hand stay
           put; a line changed both ways asks which to keep; editing the note never changes the inputs (noteFollow)
       N-2 CCM, unitized CCM and MEA lines take all of it; membrane lines the line's rows through the glue layer, with
           no decal conditions and no rows per unit; stack and system lines as they were
       N-3 a membrane keeps its "Total blade height" (the process record's, its column too) as its blade row; CCM's
           Coating, Transfer press and anode and cathode blade heights stop for new records, read only on lines that
           have them, their columns kept; unitized CCM and MEA keep Frame lamination and Bonding press
       N-4 fixed units in the boxes: mil, wt%, per RU, psi, min, °C, mm, mg/cm², %; solvent type, crosslinking
           conditions, names and lots are words (the decal's pressure and sizes since picked: D-1, D-2)
       N-5 a loading worked out to two decimals; the note says typed and worked-out loadings alike
       N-6 the line's items one a line, their names in bold; each tape once, with the units that used it when they
           differ; a bullet per unit with its decal %, loadings and notes (in italics)
       N-7 Ship Out Samples and Export CSV keep the one Production notes column
     Asked since (Corey, December 2, after the build): the decal pressure "changeable from psi(g) to ft-lb" ("we have 2
     different methods to measure the decal pressure"); the anode and cathode decal sizes in in, cm or mm; and more
     decal presses "with all of the same inputs", for "a protocol that uses 2 different presses on the same sample".
     Decided (Corey, December 2; canvas row 9):
       D-1 the box keeps the name Pressure, its unit picked, psi(g) or ft-lb, ft-lb until changed; a pressure saved in
           psi (decal.psi, before D-1) reads as psi(g)
       D-2 each size picks in, cm or mm, cm until changed; changing it keeps the numbers as typed, nothing converted;
           sizes saved with no unit read as mm
       D-3 Add a decal press adds another press, with all the same inputs, that every unit goes through, in order;
           presses after the first can be taken out; one left blank isn't kept
       D-4 no press picked per unit
       D-5 a line per press where Decal conditions was, Decal press 1, Decal press 2 …; one press stays Decal conditions
     line.made.build { base: { name, lot, ord }, sppsu: { wt, batch }, blade, xl: { type, amt }, solvent, xlc,
     glue: { on, wt, layers, blade }, decal: { pres, presU, min, temp, aL, aW, aU, cL, cW, cU }, decal2, decal3 … (the
     presses after the first, alike) } as typed, each unit as picked; .tapes { a: [{ id, name,
     sp, load }], c: [...] }, the first of each every unit's unless it picks another; .units { <name>: { a, aL, c, cL,
     note, ta, tc } } (decal %, a loading typed, notes, a tape picked); .noteFrom { <key>: the line they last wrote } */
  const BUILD_KINDS = { membrane: 'line', ccm: 'all', uccm: 'all', mea: 'all' };
  const UNIT_WORD = { ccm: 'CCM', uccm: 'unitized CCM', mea: 'MEA' };
  /* the line's rows in their order; a field: k (its key in the row; '' the row's own value), sub (its name in the
     row), unit, chk ('n' a number above 0, 'pct' 0 to 100, 'int' a whole number above 0, 't' any number, none words),
     what (its full name: the box's label and the check's words), pair (two boxes, length × width), units (the units it
     is given in, picked beside it) and uk (the key of the one picked); press (the decal conditions: a press, D-3) */
  const PRES_UNITS = ['psi(g)', 'ft-lb'], SIZE_UNITS = ['in', 'cm', 'mm'];
  /* what a unit starts at in a new box (D-1, D-2), and what a value saved before units were picked was in */
  const UNIT_NEW = { pres: 'ft-lb', a: 'cm', c: 'cm' }, UNIT_OLD = { pres: 'psi(g)', a: 'mm', c: 'mm' };
  const BUILD_ROWS = [
    { k: 'base', name: 'Base membrane', f: [{ k: 'name', sub: 'Name', what: 'Base membrane name' }, { k: 'lot', sub: 'Lot', what: 'Base membrane lot' }, { k: 'ord', sub: 'Order #', what: 'Base membrane order #' }] },
    { k: 'sppsu', name: 'sPPSU', f: [{ k: 'wt', sub: 'Solution', unit: 'wt%', chk: 'pct', what: 'sPPSU solution, wt%' }, { k: 'batch', sub: 'Batch #', what: 'sPPSU batch #' }] },
    { k: 'blade', name: 'Blade height', f: [{ k: '', unit: 'mil', chk: 'n', what: 'Blade height, mil' }] },
    { k: 'xl', name: 'Crosslinker', f: [{ k: 'type', sub: 'Type', what: 'Crosslinker type' }, { k: 'amt', sub: 'Amount', unit: 'per RU', chk: 'n', what: 'Crosslinker amount per RU' }] },
    { k: 'solvent', name: 'Solvent type', f: [{ k: '', what: 'Solvent type', w: 'm' }] },
    { k: 'xlc', name: 'Crosslinking conditions', f: [{ k: '', what: 'Crosslinking conditions', w: 'w', ph: 'e.g. 120 °C, 4 h, under vacuum' }] },
    { k: 'glue', name: 'Glue layer', sub: 'If present', check: 'Has a glue layer', f: [{ k: 'wt', sub: 'Solution', unit: 'wt%', chk: 'pct', what: 'Glue layer solution, wt%' },
      { k: 'layers', sub: 'Layers', chk: 'int', what: 'Glue layers' }, { k: 'blade', sub: 'Blade height', unit: 'mil', chk: 'n', what: 'Glue layer blade height, mil' }] },
    { k: 'decal', name: 'Decal conditions', press: true, f: [{ k: 'pres', sub: 'Pressure', units: PRES_UNITS, uk: 'presU', chk: 'n', what: 'Decal pressure' },
      { k: 'min', sub: 'Time', unit: 'min', chk: 'n', what: 'Decal time, min' }, { k: 'temp', sub: 'Temperature', unit: '°C', chk: 't', what: 'Decal temperature, °C' },
      { k: 'a', sub: 'Anode decal, L × W', pair: ['aL', 'aW'], units: SIZE_UNITS, uk: 'aU', what: 'Anode decal' },
      { k: 'c', sub: 'Cathode decal, L × W', pair: ['cL', 'cW'], units: SIZE_UNITS, uk: 'cU', what: 'Cathode decal' }] }
  ];
  /* a membrane's blade row is its Total blade height, the process record's (N-3) */
  const BUILD_PROC = { membrane: 'blade' };
  function buildKind(kind) { return BUILD_KINDS[kind] || ''; }
  /* the line's rows; b, its build: with two presses or more (D-3), a row each, Decal press 1, Decal press 2 …, their
     boxes named by press */
  function buildRows(kind, b) {
    const bk = buildKind(kind);
    if (!bk) return [];
    const out = [];
    BUILD_ROWS.forEach((r) => {
      if (r.press) {
        if (bk !== 'all') return;
        const ks = pressKeys(b);
        if (ks.length < 2) { out.push(r); return; }
        ks.forEach((k, i) => {
          const w = 'Decal press ' + (i + 1);
          out.push(Object.assign({}, r, { k: k, name: w, n: i + 1, f: r.f.map((f) => Object.assign({}, f, { what: f.pair ? w + ' ' + f.what.toLowerCase() : f.what.replace(/^Decal /, w + ' ') })) }));
        });
        return;
      }
      out.push(r.k === 'blade' && BUILD_PROC[kind]
        ? Object.assign({}, r, { name: 'Total blade height', proc: BUILD_PROC[kind], f: [{ k: '', unit: 'mil', what: 'Total blade height, mil' }] }) : r);
    });
    return out;
  }
  /* a line's decal presses (D-3): the first's key decal, then decal2, decal3 … while there are more */
  function pressKeys(b) {
    const o = rec(b) ? b : {}, out = ['decal'];
    for (let n = 2; rec(o['decal' + n]); n++) out.push('decal' + n);
    return out;
  }
  /* the unit a press's pressure or size was given in (D-1, D-2): as picked, else dflt */
  function unitOf(o, f, dflt) { const u = bv(o, f.uk); return f.units.indexOf(u) >= 0 ? u : dflt; }
  /* a line's build as the update opens it (a copy): a pressure saved in psi, before D-1, as one in psi(g), and each value
     saved with no unit in the unit it was saved in, so a box left as it opens keeps it */
  function buildOpen(b) {
    const out = rec(b) ? JSON.parse(JSON.stringify(b)) : {}, row = BUILD_ROWS.find((r) => r.press);
    pressKeys(out).forEach((k) => {
      const o = out[k];
      if (!rec(o)) return;
      if ('psi' in o) { if (!bv(o, 'pres')) o.pres = o.psi; delete o.psi; }
      row.f.forEach((f) => { if (f.units && (f.pair || [f.k]).some((x) => bv(o, x)) && !unitOf(o, f, '')) o[f.uk] = UNIT_OLD[f.k]; });
    });
    return out;
  }
  /* the process record the update asks for now (N-3): a membrane's blade height is one of its rows, and CCM's fields
     from before (procOld) are kept, read only, on lines that have them */
  function procNow(kind) { return procOf(kind).filter((p) => !p[3] && p[0] !== BUILD_PROC[kind]); }
  function procOld(kind) { return procOf(kind).filter((p) => p[3] === 'old'); }
  /* a line's units by name: its names read as each of them (CT-1 thru CT-10; a PO's "TAM-MEM-1052-01 to -10" too), else
     as many as the number made, numbered; each once, at most UNITS_MAX */
  const UNITS_MAX = 500;
  function unitNames(text, count) {
    const out = [], one = (t) => { if (out.indexOf(t) < 0) out.push(t); };
    arr(snItems(String(text == null ? '' : text))).forEach((t) => {
      const m = /^(.*?)(\d{1,9}) to -(\d{1,9})$/.exec(t), a = m ? Number(m[2]) : 0, b = m ? Number(m[3]) : 0;
      if (m && b > a && b - a < UNITS_MAX) { for (let n = a; n <= b; n++) one(m[1] + snPad(n, m[2].length)); } else one(t);
    });
    const c = typeof count === 'number' ? count : importNum(count);
    if (!out.length && Number.isInteger(c) && c > 0) for (let n = 1; n <= Math.min(c, UNITS_MAX); n++) out.push(String(n));
    return out.slice(0, UNITS_MAX);
  }
  /* a unit's catalyst loading worked out: the tape's loading × the decal %, to two decimals (N-5); '' wanting either */
  function workedLoad(load, pct) {
    const l = importNum(load), p = importNum(pct);
    if (!(l > 0) || p == null || !(p >= 0)) return '';
    return (Math.round(Number((l * p).toPrecision(12))) / 100).toFixed(2);
  }
  /* words put in a note as they read: a star, a backslash before a mark, an underscore that would start a mark */
  function richEsc(s) {
    return String(s == null ? '' : s).replace(/\\(?=[*_\\])|\*|(^|[^A-Za-z0-9])_/g, (m, pre) => (m === '\\' ? '\\\\' : m === '*' ? '\\*' : pre + '\\_'));
  }
  function bv(o, k) { const v = k ? (rec(o) ? o[k] : null) : o; return v == null || typeof v === 'object' ? '' : String(v).trim(); }
  /* the lines a line's inputs write into its Production notes, in order (N-6): { k (its key), g ('b' the line's
     rows, 'u' its units), h (how it starts), t (the line, with its marks) }; names, the line's unit names */
  function buildLines(kind, m, names) {
    const bk = buildKind(kind), out = [];
    if (!bk) return out;
    const md = rec(m) ? m : {}, b = rec(md.build) ? md.build : {}, e = richEsc;
    const join = (bits, s) => bits.filter(Boolean).join(s || ', ');
    const say = (k, name, t, g) => { if (t) out.push({ k: k, g: g || 'b', h: '**' + name + ':**', t: '**' + name + ':** ' + t }); };
    buildRows(kind, b).forEach((r) => {
      const o = b[r.k], v = (k) => (r.proc ? bv(rec(md.proc) ? md.proc[r.proc] : null) : k ? bv(o, k) : bv(o));
      if (r.k === 'base') say(r.k, r.name, join([e(v('name')), v('lot') && 'lot ' + e(v('lot')), v('ord') && 'order #' + e(v('ord'))]));
      else if (r.k === 'sppsu') say(r.k, r.name, join([v('wt') && e(v('wt')) + ' wt%', v('batch') && 'batch ' + e(v('batch'))]));
      else if (r.k === 'blade') say(r.k, r.name, v('') && e(v('')) + ' mil');
      else if (r.k === 'xl') say(r.k, r.name, join([e(v('type')), v('amt') && e(v('amt')) + ' per RU']));
      else if (r.k === 'glue') {
        if (!(rec(o) && o.on)) return;
        say(r.k, r.name, join([v('wt') && e(v('wt')) + ' wt%', v('layers') && e(v('layers')) + (v('layers') === '1' ? ' layer' : ' layers'), v('blade') && e(v('blade')) + ' mil blade height']) || 'present');
      } else if (r.press) {   /* each in the unit it was given in; a value saved before units were picked in the one it had */
        const F = (k) => r.f.find((f) => f.k === k), pres = v('pres') || v('psi');
        const size = (w, f) => (v(f.pair[0]) || v(f.pair[1]) ? w + ' decal ' + e(v(f.pair[0]) || '?') + ' × ' + e(v(f.pair[1]) || '?') + ' ' + unitOf(o, f, UNIT_OLD[f.k]) : '');
        say(r.k, r.name, join([join([pres && e(pres) + ' ' + unitOf(o, F('pres'), UNIT_OLD.pres), v('min') && e(v('min')) + ' min', v('temp') && e(v('temp')) + ' °C']),
          join([size('anode', F('a')), size('cathode', F('c'))])], '; '));
      } else say(r.k, r.name, e(v('')));
    });
    if (bk !== 'all') return out;
    const tp = rec(md.tapes) ? md.tapes : {}, us = rec(md.units) ? md.units : {}, ns = arr(names);
    const list = (s) => arr(tp[s]).filter(rec);
    const tapeOf = (s, u) => { const L = list(s), id = bv(u, 't' + s); return L.find((t) => t.id === id) || L[0] || null; };
    [['a', 'tapeA', 'Anode catalyst tape'], ['c', 'tapeC', 'Cathode catalyst tape']].forEach(([s, k, name]) => {
      const L = list(s);
      say(k, name, join(L.map((t) => {
        const w = join([e(bv(t, 'name')), e(bv(t, 'sp')), bv(t, 'load') && e(bv(t, 'load')) + ' mg/cm²']);
        if (!w || L.length < 2 || !ns.length) return w;
        const who = ns.filter((n) => tapeOf(s, us[n]) === t);
        return who.length ? w + ' (' + e(snText(who)) + ')' : '';
      }), '; '), 'u');
    });
    const rows = [];
    ns.forEach((n) => {
      const u = rec(us[n]) ? us[n] : {};
      const side = (s, word) => {
        const pct = bv(u, s), t = tapeOf(s, u), load = bv(u, s + 'L') || workedLoad(t && t.load, pct);
        if (pct && load) return word + ' decal ' + e(pct) + '%, ' + e(load) + ' mg/cm²';
        return pct ? word + ' decal ' + e(pct) + '%' : load ? word + ' ' + e(load) + ' mg/cm²' : '';
      };
      const t = join([side('a', 'anode'), side('c', 'cathode')], '; '), nt = bv(u, 'note');
      const all = t && nt ? t + '. *' + e(nt) + '*' : t || (nt ? '*' + e(nt) + '*' : '');
      if (all) rows.push({ k: 'u:' + n, g: 'u', h: '- ' + e(n) + ':', t: '- ' + e(n) + ': ' + all });
    });
    if (rows.length) out.push({ k: 'loads', g: 'u', h: '**Sample catalyst loading:**', t: '**Sample catalyst loading:**' });
    return out.concat(rows);
  }
  /* the lines as a note: the line's rows, a blank line, then its units */
  function buildText(lines) {
    const L = arr(lines), out = [];
    L.forEach((x, i) => { if (i && x.g !== L[i - 1].g) out.push(''); out.push(x.t); });
    return out.join('\n');
  }
  function buildGroup(k) { return /^(u:|tape[AC]$|loads$)/.test(k) ? 'u' : 'b'; }
  /* how a line the inputs no longer write starts: a unit's bullet, or the name in bold */
  function lineHead(k, t) {
    if (/^u:/.test(k)) return '- ' + richEsc(k.slice(2)) + ':';
    const m = /^\*\*[^*]+:\*\*/.exec(String(t == null ? '' : t));
    return m ? m[0] : '';
  }
  function noteRows(rs) {   // blank lines: one between two blocks, none first or last
    const o = [];
    rs.forEach((r) => { if (!r.t.trim() && (!o.length || !o[o.length - 1].t.trim())) return; o.push(r); });
    while (o.length && !o[o.length - 1].t.trim()) o.pop();
    return o;
  }
  /* the note with its inputs' lines (N-1). from: what they last wrote ({ key: line }); lines: what they write now.
     A line as they last wrote it says what they say now, or goes when they say nothing; a line typed by hand stays; a
     new one goes in its place in their order (the line's rows, a blank line, then its units), or, when none of theirs
     is in the note, all of them go on top with a blank line before what was typed. A line edited by hand (it starts as
     theirs do) stays while they say what they said when they last wrote it; changed both ways, taken out by hand, or
     typed before they wrote it, it's asked: both [{ k, mine (null: taken out), theirs (null: they say nothing now) }].
     Returns { v, from (what they wrote, as it is now), both, wrote (the keys whose lines changed) } */
  function noteFollow(note, from, lines) {
    const fr = rec(from) ? from : {}, has = (k) => Object.prototype.hasOwnProperty.call(fr, k);
    const L = arr(lines).filter((x) => rec(x) && x.k), want = {};
    L.forEach((x) => { want[x.k] = x; });
    let rows = String(note == null ? '' : note).replace(/\r\n?/g, '\n').split('\n');
    if (rows.length === 1 && rows[0] === '') rows = [];
    const keys = Object.keys(fr).concat(L.map((x) => x.k).filter((k) => !has(k)));
    const at = {}, held = {};
    keys.forEach((k) => {
      if (!has(k)) return;
      const i = rows.findIndex((r, j) => !held[j] && r === fr[k]);
      if (i >= 0) { at[k] = { i: i, own: true }; held[i] = k; }
    });
    keys.forEach((k) => {
      if (at[k]) return;
      const h = want[k] ? want[k].h : lineHead(k, fr[k]);
      const i = h ? rows.findIndex((r, j) => !held[j] && r.trim().indexOf(h) === 0) : -1;
      if (i >= 0) { at[k] = { i: i, own: false }; held[i] = k; }
    });
    const nf = {}, both = [], wrote = [], put = {}, drop = {}, add = [];
    keys.forEach((k) => {
      const w = want[k] ? want[k].t : null, was = has(k) ? fr[k] : null, p = at[k];
      if (p && p.own) {
        if (w == null) { drop[p.i] = 1; wrote.push(k); return; }
        if (w !== rows[p.i]) { put[p.i] = w; wrote.push(k); }
        nf[k] = w;
      } else if (p) {
        const mine = rows[p.i];
        if (w === mine) { nf[k] = w; return; }
        if (has(k) && w === was) { nf[k] = was; return; }
        both.push({ k: k, mine: mine, theirs: w });
        if (has(k)) nf[k] = was;
      } else if (w != null) {
        if (has(k) && w === was) { nf[k] = was; return; }
        if (has(k)) { both.push({ k: k, mine: null, theirs: w }); nf[k] = was; return; }
        add.push(k); nf[k] = w; wrote.push(k);
      }
    });
    let out = [];
    rows.forEach((r, i) => { if (!drop[i]) out.push({ t: put[i] != null ? put[i] : r, k: held[i] || '' }); });
    const order = L.map((x) => x.k), pos = (k) => out.findIndex((r) => r.k === k);
    if (add.length && !out.some((r) => r.k)) {
      const top = buildText(L.filter((x) => add.indexOf(x.k) >= 0)).split('\n').map((t) => ({ t: t, k: '' }));
      L.forEach((x) => { const j = top.findIndex((r) => !r.k && r.t === x.t); if (j >= 0 && add.indexOf(x.k) >= 0) top[j].k = x.k; });
      out = top.concat(out.some((r) => r.t.trim()) ? [{ t: '', k: '' }] : [], out);
    } else {
      add.forEach((k) => {
        const n = order.indexOf(k), x = want[k];
        let j = -1;
        for (let q = n - 1; q >= 0 && j < 0; q--) j = pos(order[q]);
        if (j >= 0) {
          if (x.g === 'u' && buildGroup(out[j].k) === 'b') {
            if (out[j + 1] && !out[j + 1].t.trim()) out.splice(j + 2, 0, { t: x.t, k: k });
            else out.splice(j + 1, 0, { t: '', k: '' }, { t: x.t, k: k });
          } else out.splice(j + 1, 0, { t: x.t, k: k });
          return;
        }
        for (let q = n + 1; q < order.length && j < 0; q++) j = pos(order[q]);
        if (x.g === 'b' && j >= 0 && buildGroup(out[j].k) === 'u') {
          if (j > 0 && !out[j - 1].t.trim()) out.splice(j - 1, 0, { t: x.t, k: k });
          else out.splice(j, 0, { t: x.t, k: k }, { t: '', k: '' });
        } else out.splice(Math.max(j, 0), 0, { t: x.t, k: k });
      });
    }
    if (add.length || Object.keys(drop).length) out = noteRows(out);
    return { v: out.map((r) => r.t).join('\n'), from: nf, both: both, wrote: wrote };
  }
  /* an answer to a line changed both ways: use theirs (take it out, or put it back) or keep the note's. Either way the
     inputs count it as written, so it's asked again only when they change */
  function noteAnswer(note, from, lines, k, use) {
    const r = noteFollow(note, from, lines), c = r.both.find((x) => x.k === k), nf = Object.assign({}, r.from);
    if (!c) return { v: r.v, from: nf };
    if (!use) { if (c.theirs == null) delete nf[k]; else nf[k] = c.theirs; return { v: r.v, from: nf }; }
    if (c.mine == null) { delete nf[k]; const x = noteFollow(r.v, nf, lines); return { v: x.v, from: x.from }; }
    const rows = r.v.split('\n').map((t) => ({ t: t })), i = rows.findIndex((x) => x.t === c.mine);
    if (c.theirs == null) { rows.splice(i, 1); delete nf[k]; } else { rows[i].t = c.theirs; nf[k] = c.theirs; }
    return { v: noteRows(rows).map((x) => x.t).join('\n'), from: nf };
  }
  /* the note as saved: anything asked and not answered is kept as the note has it */
  function noteSettle(note, from, lines) {
    const r = noteFollow(note, from, lines), nf = Object.assign({}, r.from);
    r.both.forEach((c) => { if (c.theirs == null) delete nf[c.k]; else nf[c.k] = c.theirs; });
    return { v: r.v, from: nf, wrote: r.wrote };
  }
  const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  /* what's wrong with a line's inputs, in words ('' nothing): a number where one goes (N-4), a decal % from 0 to 100,
     a decal's length with its width */
  function buildProblem(kind, m, names) {
    const md = rec(m) ? m : {}, b = rec(md.build) ? md.build : {};
    const off = (t, chk) => {
      if (!t || !chk) return false;
      const n = importNum(t);
      return chk === 't' ? !(n === n && n != null) : chk === 'pct' ? !(n >= 0 && n <= 100) : chk === 'int' ? !(Number.isInteger(n) && n > 0) : !(n > 0);
    };
    const says = { n: ' must be a number above 0.', pct: ' must be a number from 0 to 100.', int: ' must be a whole number above 0.', t: ' must be a number.' };
    for (const r of buildRows(kind, b)) {
      const o = b[r.k];
      if (r.proc || (r.k === 'glue' && !(rec(o) && o.on))) continue;
      for (const f of r.f) {
        if (f.pair) {
          const x = bv(o, f.pair[0]), y = bv(o, f.pair[1]);
          if (!x !== !y) return f.what + ' size needs its length and width.';
          if (off(x, 'n') || off(y, 'n')) return f.what + ' size' + says.n.replace('a number', 'numbers');
        } else if (off(f.k ? bv(o, f.k) : bv(o), f.chk)) return f.what + says[f.chk];
      }
    }
    if (buildKind(kind) !== 'all') return '';
    const tp = rec(md.tapes) ? md.tapes : {}, us = rec(md.units) ? md.units : {};
    for (const [s, word] of [['a', 'anode'], ['c', 'cathode']]) {
      const L = arr(tp[s]).filter(rec);
      for (let i = 0; i < L.length; i++) {
        if (off(bv(L[i], 'load'), 'n')) return 'The ' + (L.length > 1 ? (ORDINAL[i] || 'next') + ' ' : '') + word + ' catalyst tape’s loading must be a number above 0.';
      }
    }
    for (const n of arr(names)) {
      const u = rec(us[n]) ? us[n] : {};
      for (const [s, word] of [['a', 'anode'], ['c', 'cathode']]) {
        const p = bv(u, s), v = importNum(p);
        if (p && !(v === v && v != null)) return n + '’s ' + word + ' decal % must be a number.';
        if (p && (v < 0 || v > 100)) return n + '’s ' + word + ' decal is ' + p + '%. A decal % runs from 0 to 100.';
        if (off(bv(u, s + 'L'), 'n')) return n + '’s ' + word + ' catalyst loading must be a number above 0.';
      }
    }
    return '';
  }
  /* a line's inputs as kept: each as typed, trimmed, what's blank left out, a unit picked beside its value; the glue
     layer only when ticked; the presses in their order, a blank one left out (D-3); tapes with
     something in them (a unit that picked one taken out uses the first); units by the names the line has now */
  function buildKeep(kind, m, names) {
    const bk = buildKind(kind), md = rec(m) ? m : {}, out = {};
    if (!bk) return out;
    const b = rec(md.build) ? md.build : {}, nb = {};
    let presses = 0;
    buildRows(kind, b).forEach((r) => {
      const o = b[r.k];
      if (r.proc || (r.k === 'glue' && !(rec(o) && o.on))) return;
      if (r.f.length === 1 && !r.f[0].k) { const t = bv(o); if (t) nb[r.k] = t; return; }
      const x = {};
      r.f.forEach((f) => (f.pair || [f.k]).forEach((k) => { const t = bv(o, k); if (t) x[k] = t; }));
      r.f.forEach((f) => { if (f.units && (f.pair || [f.k]).some((k) => x[k])) x[f.uk] = unitOf(o, f, UNIT_NEW[f.k]); });
      if (r.k === 'glue') x.on = true;
      if (!Object.keys(x).length) return;
      if (r.press) { nb[presses ? 'decal' + (presses + 1) : 'decal'] = x; presses += 1; } else nb[r.k] = x;
    });
    if (Object.keys(nb).length) out.build = nb;
    if (bk !== 'all') return out;
    const tp = rec(md.tapes) ? md.tapes : {}, us = rec(md.units) ? md.units : {}, nt = {}, nu = {};
    ['a', 'c'].forEach((s) => {
      const L = arr(tp[s]).filter(rec).map((t) => {
        const x = { id: bv(t, 'id') || newId('tp') };
        ['name', 'sp', 'load'].forEach((k) => { const v = bv(t, k); if (v) x[k] = v; });
        return x;
      }).filter((x) => Object.keys(x).length > 1);
      if (L.length) nt[s] = L;
    });
    if (Object.keys(nt).length) out.tapes = nt;
    arr(names).forEach((n) => {
      const u = rec(us[n]) ? us[n] : {}, x = {};
      ['a', 'aL', 'c', 'cL', 'note'].forEach((k) => { const v = bv(u, k); if (v) x[k] = v; });
      ['a', 'c'].forEach((s) => { const L = nt[s] || [], id = bv(u, 't' + s); if (id && L.length > 1 && L[0].id !== id && L.some((t) => t.id === id)) x['t' + s] = id; });
      if (Object.keys(x).length) nu[n] = x;
    });
    if (Object.keys(nu).length) out.units = nu;
    return out;
  }

  /* ------------------------------------------------------------ Ship Out Samples (November 18)
     Decided (Corey, November 18): a page of the Orders app that holds everything Export CSV writes, a row per order
     line, whose columns, sorting and grouping each person chooses, saved to their account. Export CSV's rows with
     each column's key (what a saved view names it by), the kind of value it holds (how it sorts, groups and reads)
     and the part of the order it tells (how the column chooser lists it); each row with the order it comes from.
     Ordered and shipped sorts and groups its orders with the same two helpers. */
  const GRID_COLS = {
    'PO number': ['po', 'text', 'order'], Customer: ['customer', 'text', 'order'], 'Customer PO': ['customerPo', 'text', 'order'], 'Order date': ['receivedOn', 'date', 'order'],
    Type: ['kind', 'text', 'order'], Line: ['line', 'num', 'order'], Product: ['product', 'text', 'order'], Quantity: ['qty', 'num', 'order'], Unit: ['unit', 'text', 'order'],
    'Unit price': ['unitPrice', 'money', 'money'], 'Line value': ['lineValue', 'money', 'money'], Shipped: ['shipped', 'num', 'ship'], 'Shipped value': ['shippedValue', 'money', 'money'],
    'Held to': ['heldTo', 'date', 'order'], Firmness: ['firmness', 'text', 'order'], 'Where it is': ['where', 'text', 'order'], 'Taken by': ['takenBy', 'text', 'order'],
    'Delivered by': ['deliveredBy', 'text', 'order'], 'Shipped on': ['shippedOn', 'date', 'ship'], Carrier: ['carrier', 'text', 'ship'], Tracking: ['tracking', 'text', 'ship'],
    'Exporter ref': ['exporterRef', 'text', 'ship'], 'Delivered on': ['deliveredOn', 'date', 'ship'], Invoice: ['invoice', 'text', 'money'], 'Invoiced on': ['invoicedOn', 'date', 'money'],
    'Paid on': ['paidOn', 'date', 'money'], 'Finished on': ['finishedOn', 'date', 'tech'], 'Installed on': ['installedOn', 'date', 'tech'],
    'Site acceptance on': ['siteAcceptanceOn', 'date', 'tech'], 'Serial numbers or names': ['names', 'names', 'tech'], 'Number made': ['made', 'num', 'tech'],
    'Production notes': ['techNotes', 'rich', 'tech']   // rich notes (November 19): sorted and grouped by their words; names (November 19) as shown, each run CT-1 thru CT-10
  };
  function gridCol(label) {
    const g = GRID_COLS[label];
    if (g) return { key: g[0], label: label, kind: g[1], part: g[2] };
    const t = TECH_PROC.find((c) => c.label === label) || TECH_DIMS.find((c) => c.label === label);
    return { key: t ? t.key : 'col:' + slug(label), label: String(label), kind: t && t.num ? 'num' : 'text', part: 'tech' };
  }
  /* { cols, rows: [{ key, id, f, line, cells }] }: a row per order line (an order with none, one row), in the orders'
     order; opts as csvRows' */
  function gridOf(fs, P, opts) {
    const rows = csvRows(fs, P, opts), out = [];
    let i = 1;
    arr(fs).forEach((f) => { for (let j = 0; j < Math.max(1, f.lines.length); j++, i++) out.push({ key: f.id + ':' + j, id: f.id, f: f, line: j, cells: rows[i] }); });
    return { cols: rows[0].map(gridCol), rows: out };
  }
  /* a list sorted by one of its values: dates as YYYY-MM-DD, amounts and counts as numbers, words in their natural
     order ("PO-9" before "PO-10"), capitals aside; a blank last whichever way; descending the exact reverse of
     ascending otherwise, ties included. sortByAll (November 18, later): by several, [{ val, kind, dir }], each
     breaking the ties of the one before, a blank last at each; what ties on all of them stays in the list's order,
     the first one's way */
  function blankCell(v) { return v == null || (typeof v === 'number' ? !isFinite(v) : String(v).trim() === ''); }
  function cellCmp(kind) {
    const words = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
    if (kind === 'rich') return (a, b) => words(richPlain(a), richPlain(b));
    if (kind === 'names') return (a, b) => words(snShow(a), snShow(b));
    if (kind !== 'num' && kind !== 'money') return words;
    return (a, b) => {
      const x = Number(a), y = Number(b), xf = isFinite(x), yf = isFinite(y);
      return xf && yf ? x - y : xf !== yf ? (xf ? -1 : 1) : words(a, b);
    };
  }
  function sortByAll(list, levels) {
    const ls = arr(levels).filter((l) => rec(l) && typeof l.val === 'function');
    if (!ls.length) return arr(list).slice();
    const cmps = ls.map((l) => cellCmp(l.kind)), ds = ls.map((l) => (l.dir === 'desc' ? -1 : 1));
    return arr(list).map((x, i) => ({ x: x, v: ls.map((l) => l.val(x)), i: i })).sort((a, b) => {
      for (let j = 0; j < ls.length; j++) {
        const ab = blankCell(a.v[j]), bb = blankCell(b.v[j]);
        if (ab !== bb) return ab ? 1 : -1;
        const c = ab ? 0 : cmps[j](a.v[j], b.v[j]);
        if (c) return ds[j] * c;
      }
      return ds[0] * (a.i - b.i);
    }).map((y) => y.x);
  }
  function sortBy(list, val, kind, dir) { return sortByAll(list, [{ val: val, kind: kind, dir: dir }]); }
  /* the group a value falls in: a date its month ("November 2026"), an amount in dollars, anything else as written,
     capitals aside; a blank its own group */
  function groupOf(v, kind) {
    if (blankCell(v)) return { k: '', label: kind === 'date' ? 'No date' : 'Blank' };
    const t = String(v).trim(), m = kind === 'date' ? /^(\d{4})-(\d{2})/.exec(t) : null;
    if (m) return { k: m[1] + '-' + m[2], label: MONTH_NAME[Number(m[2]) - 1] + ' ' + m[1] };
    if (kind === 'money' && isFinite(Number(t))) return { k: t, label: money(Number(t)) };
    if (kind === 'rich') { const w = richPlain(t); return { k: w.toLowerCase(), label: w }; }
    if (kind === 'names') { const w = snShow(t); return { k: w.toLowerCase(), label: w }; }
    return { k: t.toLowerCase(), label: t };
  }
  /* the list in groups, each keeping the list's order: [{ k, label, items }], the groups in their own order (dir),
     the blank one last */
  function groupBy(list, val, kind, dir) {
    const at = {}, out = [];
    arr(list).forEach((x) => {
      const g = groupOf(val(x), kind);
      if (!at['=' + g.k]) { at['=' + g.k] = { k: g.k, label: g.label, items: [] }; out.push(at['=' + g.k]); }
      at['=' + g.k].items.push(x);
    });
    return sortBy(out, (g) => g.k, kind === 'date' ? 'text' : kind, dir);
  }

  /* ------------------------------------------------------------ Import CSV (November 18)
     Decided (Corey, November 18): the Orders app adds orders from a file with a row per order line. The columns Export
     CSV writes are read by name, other names are matched by hand; an order arrives with its history, the shipped,
     delivered, invoiced and paid dates in the file marking those steps done; a PO number already here is skipped. The
     CTO, the CEO and leads import, and an imported order may have no objective. */
  /* each line's last shipment, by line id */
  function lastShipOf(o) {
    const out = {};
    arr(o && o.shipments).forEach((s) => {
      if (!rec(s) || num(s.on) == null) return;
      arr(s.lines).forEach((y) => { if (rec(y) && num(y.qty) > 0 && (!out[y.lineId] || s.on > out[y.lineId].on)) out[y.lineId] = s; });
    });
    return out;
  }
  /* an order's history as Export CSV writes it and Import CSV reads it: delivered, its invoice (a schedule's invoices
     sent, by number), invoiced and paid in full */
  function histOf(o, P) {
    const rows = steps(o, P, []);
    const paid = rows.find((r) => r.step.done === 'paid' && r.done && !r.skipped);
    const plan = hasPlan(o);
    const inv = plan ? planOf(o).map(sentInvoice).filter(Boolean) : o && rec(o.invoice) && num(o.invoice.on) != null ? [o.invoice] : [];
    return {
      deliveredOn: delivered(o) ? o.acceptance.on : null, invoice: inv.map((x) => String(x.number || '').trim()).filter(Boolean).join(', '),
      invoicedOn: !plan && inv.length ? inv[0].on : null, paidOn: paid ? paid.on : null
    };
  }
  /* a CSV file's rows: quoted cells ("" a quote, line breaks kept inside quotes), a byte-order mark dropped; commas,
     semicolons or tabs (rows pasted from a spreadsheet), whichever the first line has most of outside quotes */
  function csvParse(text) {
    let t = String(text == null ? '' : text);
    if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
    const n = { ',': 0, ';': 0, '\t': 0 };
    for (let i = 0, q = false, seen = false; i < t.length; i++) {   // the first line with something on it
      const c = t[i];
      if (c === '"') { q = !q; seen = true; }
      else if (!q && (c === '\n' || c === '\r')) { if (seen) break; }
      else { if (!q && n.hasOwnProperty(c)) n[c]++; if (c.trim()) seen = true; }
    }
    const delim = n['\t'] > n[','] && n['\t'] >= n[';'] ? '\t' : n[';'] > n[','] ? ';' : ',';
    const rows = [];
    let row = [], cell = '', q = false, i = 0;
    while (i < t.length) {
      const c = t[i];
      if (q) {
        if (c === '"' && t[i + 1] === '"') { cell += '"'; i += 2; }
        else if (c === '"') { q = false; i++; }
        else { cell += c; i++; }
      } else if (c === '"' && cell === '') { q = true; i++; }
      else if (c === delim) { row.push(cell); cell = ''; i++; }
      else if (c === '\r' || c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += c === '\r' && t[i + 1] === '\n' ? 2 : 1; }
      else { cell += c; i++; }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return { rows: rows, delim: delim };
  }
  /* what Import CSV reads, in the template's order: a field's names (as a header reads, lower case, words only) */
  const IMPORT_FIELDS = [
    { key: 'po', label: 'PO number', alias: ['po number', 'po', 'po no', 'po #', 'order number', 'order no', 'order #', 'order'] },
    { key: 'customer', label: 'Customer', need: true, alias: ['customer', 'customer name', 'client', 'company'] },
    { key: 'customerPo', label: 'Customer PO', alias: ['customer po', 'customer po number', 'customer po no', 'customer po #', 'their po', 'cust po'] },
    { key: 'receivedOn', label: 'Order date', need: true, alias: ['order date', 'po date', 'date ordered', 'ordered on', 'ordered', 'received on', 'date received', 'po received', 'received', 'date'] },
    { key: 'kind', label: 'Type', alias: ['type', 'product type'] },
    { key: 'line', label: 'Line', alias: ['line', 'line no', 'line #', 'line number'] },
    { key: 'product', label: 'Product', need: true, alias: ['product', 'product name', 'model', 'item', 'description', 'part', 'part number', 'sku'] },
    { key: 'qty', label: 'Quantity', need: true, alias: ['quantity', 'qty', 'count'] },
    { key: 'unit', label: 'Unit', alias: ['unit', 'uom', 'unit of measure'] },
    { key: 'unitPrice', label: 'Unit price', alias: ['unit price', 'price', 'price each', 'unit cost', 'rate'] },
    { key: 'shipBy', label: 'Desired ship date', alias: ['held to', 'desired ship date', 'ship by', 'requested ship date', 'need by', 'need date', 'required by', 'due date'] },
    { key: 'firmness', label: 'Firmness', alias: ['firmness'] },
    { key: 'takenBy', label: 'Taken by', alias: ['taken by', 'sales objective'] },
    { key: 'deliveredBy', label: 'Delivered by', alias: ['delivered by', 'execution objective', 'delivering objective'] },
    { key: 'process', label: 'Order process', alias: ['order process', 'process'] },
    { key: 'contact', label: 'Point of contact', alias: ['point of contact', 'contact', 'contact name'] },
    { key: 'shipTo', label: 'Ship to', alias: ['ship to', 'shipping address', 'ship to address', 'address'] },
    { key: 'country', label: 'Country', alias: ['country', 'ship to country'] },
    { key: 'notes', label: 'Order notes', alias: ['order notes', 'notes', 'comments'] },
    { key: 'terms', label: 'Payment terms', alias: ['payment terms', 'terms', 'net days'] },
    { key: 'shipped', label: 'Shipped', hist: true, alias: ['shipped', 'qty shipped', 'quantity shipped', 'shipped qty'] },
    { key: 'shippedOn', label: 'Shipped on', hist: true, alias: ['shipped on', 'ship date', 'date shipped', 'shipped date'] },
    { key: 'carrier', label: 'Carrier', hist: true, alias: ['carrier'] },
    { key: 'tracking', label: 'Tracking', hist: true, alias: ['tracking', 'tracking number', 'tracking #', 'tracking no'] },
    { key: 'exporterRef', label: 'Exporter ref', hist: true, alias: ['exporter ref', 'exporter reference', 'export ref', 'export reference'] },
    { key: 'deliveredOn', label: 'Delivered on', hist: true, alias: ['delivered on', 'date delivered', 'delivery date', 'received by customer', 'date received by customer'] },
    { key: 'invoice', label: 'Invoice', hist: true, alias: ['invoice', 'invoice number', 'invoice no', 'invoice #'] },
    { key: 'invoicedOn', label: 'Invoiced on', hist: true, alias: ['invoiced on', 'invoice date', 'date invoiced'] },
    { key: 'invoiceAmount', label: 'Invoice amount', hist: true, alias: ['invoice amount', 'invoice total', 'invoiced amount'] },
    { key: 'paidOn', label: 'Paid on', hist: true, alias: ['paid on', 'date paid', 'payment date', 'paid date'] },
    { key: 'paid', label: 'Amount paid', hist: true, alias: ['amount paid', 'paid', 'payment amount', 'paid amount'] },
    { key: 'where', label: 'Where it is', alias: ['where it is', 'status'] }
  ];
  function headKey(h) { return String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim(); }
  /* the technical update's columns (November 18, asked: "When importing a csv, I want columns for the technical update -
     including the notes on the production (Notes on the CCMs, etc)"): each line's names, number made, process record,
     dimensions as made and notes on production; the order's finished date; a system's installed and site acceptance
     dates. The process record
     and the dimensions as made take a column per name the update shows them by (Transfer press, Thickness as made), each
     read on the lines whose type keeps it; "Dimensions as made" is also the words kept for a line with no such sizes */
  const TECH_PROC = [], TECH_DIMS = [];
  const TECH_ALIAS = { 'Total blade height, mil': ['blade height', 'blade height mil'], 'Cells per stack, as built': ['cells as built'], 'Control software': ['software', 'software version'] };
  ['membrane', 'ccm', 'uccm', 'mea', 'stack', 'system', ''].forEach((kind) => {
    procOf(kind).forEach((p) => {
      let f = TECH_PROC.find((x) => x.label === p[1]);
      if (!f) {
        f = { key: 'proc:' + headKey(p[1]).replace(/ /g, '-'), label: p[1], tech: true, pk: p[0], num: p[2] === 'num', kinds: [],
          alias: [headKey(p[1]), headKey(p[1].replace(/, (?:mil|as built)$/, ''))].concat(TECH_ALIAS[p[1]] || []) };
        TECH_PROC.push(f);
      }
      f.kinds.push(kind);
    });
    specOf(kind).forEach((g) => g.fields.forEach((sf) => {
      if (sf.kind !== 'sizes' || !sf.made) return;
      let f = TECH_DIMS.find((x) => x.label === sf.made);
      if (!f) {
        const hk = headKey(sf.made);
        f = { key: 'dims:' + hk.replace(/ /g, '-'), label: sf.made, tech: true, kinds: [], free: sf.made === 'Dimensions as made',
          alias: [hk, / as made$/.test(hk) ? hk.replace(/ as made$/, ' as built') : hk.replace(/ as built$/, ' as made')] };
        TECH_DIMS.push(f);
      }
      if (f.kinds.indexOf(kind) < 0) f.kinds.push(kind);
    }));
  });
  const madeAlias = (k) => Object.keys(MADE).map((t) => headKey(MADE[t][k])).filter((a) => a && a !== 'notes');
  const IMPORT_TECH = [
    { key: 'finishedOn', label: 'Finished on', tech: true, alias: ['finished on', 'finished', 'date finished', 'finish date', 'made on', 'built on', 'completed on', 'completed', 'completion date'].concat(madeAlias('done')) },
    { key: 'installedOn', label: 'Installed on', tech: true, alias: ['installed on', 'installed', 'date installed', 'install date', 'installation date'] },
    { key: 'siteAcceptanceOn', label: 'Site acceptance on', tech: true, alias: ['site acceptance on', 'site acceptance passed', 'site acceptance', 'site acceptance date', 'sat', 'sat passed', 'sat date'] },
    { key: 'names', label: 'Serial numbers or names', tech: true, alias: madeAlias('names').concat(['serial numbers', 'serial number', 'serial no', 'serial #', 'serials', 'names', 'nomenclature', 'sample names', 'sample ids']) },
    { key: 'made', label: 'Number made', tech: true, alias: madeAlias('count').concat(madeAlias('what'), ['qty made', 'quantity made', 'number built', 'qty built']) }
  ].concat(TECH_PROC, TECH_DIMS, [
    { key: 'techNotes', label: 'Production notes', tech: true, alias: ['production notes', 'notes on production', 'technical notes', 'build notes', 'manufacturing notes', 'process notes'].concat(madeAlias('notes').filter((a) => a !== 'production notes'), NOTES_WAS) }
  ]);
  IMPORT_FIELDS.splice(IMPORT_FIELDS.findIndex((f) => f.key === 'where'), 0, ...IMPORT_TECH);
  /* the types a column of the technical update is for, in words: "unitized CCM and MEA lines", "lines with no type" */
  function kindsWords(kinds) {
    const w = arr(kinds).filter(Boolean).map((k) => (k === 'membrane' ? 'membrane' : (KINDS.find((x) => x[0] === k) || [])[4] || k));
    return w.length ? F_list(w) + ' lines' : 'lines with no type';
  }
  /* sizes as made, as files write them: "150 × 150 mm", "150x150", "5 cm x 5 cm", "18 µm", "1,400 kg", "12 t" (a tolerance
     after ± is dropped); in the field's unit, converted from any length or weight; null when it isn't one */
  const MASS_KG = { mg: 1e-6, g: 1e-3, kg: 1, t: 1000, tonne: 1000, tonnes: 1000, lb: 0.45359237, lbs: 0.45359237 };
  function sizeFactor(from, to) {
    if (!from || from === to) return 1;
    const a = lenUnit(from), b = lenUnit(to);
    if (a && b) return LEN_M[a] / LEN_M[b];
    const x = MASS_KG[String(from).trim().toLowerCase()], y = MASS_KG[String(to).trim().toLowerCase()];
    return x && y ? x / y : null;
  }
  function importSizes(f, text) {
    if (!f || !arr(f.axes).length) return null;
    const t = String(text == null ? '' : text).trim().replace(/\s*±\s*[\d.,]+/g, '').replace(/(\d)\s*[xX]\s*(?=[\d.])/g, '$1 × ')
      .replace(/([a-zA-Zµμ"])\s*[xX]\s*(?=[\d.])/g, '$1 × ').replace(/\s+by\s+/gi, ' × ').replace(/[*✕]/g, '×');
    const parts = t.split('×').map((s) => s.trim());
    if (parts.length !== f.axes.length) return null;
    const vals = parts.map((s) => { const m = /^([-+]?[\d.,]*\d)\s*(\S.*)?$/.exec(s); return m ? { n: importNum(m[1]), u: (m[2] || '').trim() } : null; });
    if (vals.some((v) => !v || v.n == null || v.n !== v.n)) return null;
    const out = {}, unit = vals[vals.length - 1].u;
    for (let i = 0; i < vals.length; i++) {
      const k = sizeFactor(vals[i].u || unit, f.unit);
      if (k == null) return null;
      const n = Number((vals[i].n * k).toPrecision(12));
      if (!(f.any ? n === n : n > 0)) return null;
      out[f.axes[i]] = n;
    }
    return out;
  }
  function sizesWords(f) { return (f.axes.length > 1 ? 'a ' + f.axes.map((a) => AXIS_WORD[a].toLowerCase()).join(' × ') : 'a number') + (f.unit ? ' in ' + f.unit : ''); }
  /* the steps the technical update marks: those done by hand before shipping (by the finished date), and a system's after
     it, Installed and Site acceptance, each by its own date */
  function techSteps(o) {
    const st = arr(o && o.steps), si = st.findIndex((s) => rec(s) && s.done === 'shipped');
    const manual = (s) => rec(s) && s.team === 'tech' && s.done === 'manual';
    const post = si < 0 ? [] : st.filter((s, j) => manual(s) && j > si);
    const find = (rx) => post.find((s) => rx.test([s.id, s.name, s.doneLabel].join(' '))) || null;
    return { pre: st.filter((s, j) => manual(s) && (si < 0 || j < si)), install: find(/install/i), sat: find(/\bsat\b|site acceptance/i) };
  }
  /* the day a step done by hand was done ('' skipped or open), and the order's finished date: the update's, else the day
     its last step done by hand before shipping was */
  function stepDoneOn(s) { return rec(s) && !s.skipped && num(s.doneOn) != null ? s.doneOn : null; }
  function finishedOf(o) {
    if (rec(o && o.made) && num(o.made.finishedOn) != null) return o.made.finishedOn;
    const pre = techSteps(o).pre;
    return pre.length ? stepDoneOn(pre[pre.length - 1]) : null;
  }
  /* ------------------------------------------------------------ a cell changed in place (Ship Out Samples, November 19)
     Asked (Corey, November 19): "Make cells on the "Ship Out Samples" table editable (user permissions allowing) without
     needing to open the order modal." A line's technical update, one column of it, as Import CSV reads that column
     (TECH_PROC, TECH_DIMS): names, the number made (logged as the technical update logs it: dated by the finished date,
     else ctx.today; a count cleared logs none made), the process record, dimensions as made (any length or weight
     unit; a line with no such size keeps them as words) and notes on production. { err } and nothing changed when the
     text can't be taken; else { what }, the order changed, as the technical update marks it (at, by). */
  function setTech(o, lineId, key, text, P, ctx) {
    const l = arr(o && o.lines).find((x) => rec(x) && x.id === lineId);
    if (!l) return { err: 'That line isn’t on the order any more.' };
    const c = rec(ctx) ? ctx : {}, t = String(text == null ? '' : text).trim(), kind = lineKind(P, l), m = rec(l.made) ? Object.assign({}, l.made) : {};
    let what = '';
    if (key === 'names') { if (t) m.names = t; else delete m.names; what = 'names'; }
    else if (key === 'techNotes') { if (t) m.notes = t; else delete m.notes; what = 'notes on production'; }
    else if (key === 'made') {
      const n = importNum(t);
      if (t && !(n >= 0)) return { err: 'The number made must be a number.' };
      const lg = madeLogNext(o, l, t ? n : null, rec(o.made) && num(o.made.finishedOn) != null ? o.made.finishedOn : c.today);
      if (t) m.count = n; else delete m.count;
      if (lg.length) m.log = lg; else delete m.log;
      what = 'number made';
    } else if (/^proc:/.test(key)) {
      const f = TECH_PROC.find((x) => x.key === key);
      if (!f) return { err: 'That column isn’t part of the technical update.' };
      if (f.kinds.indexOf(kind) < 0) return { err: f.label + ' is for ' + kindsWords(f.kinds) + '.' };
      const v = f.num ? importNum(t) : t;
      if (t && f.num && !(v != null && v === v)) return { err: f.label + ' must be a number.' };
      const pr = rec(m.proc) ? Object.assign({}, m.proc) : {};
      if (t) pr[f.pk] = v; else delete pr[f.pk];
      if (Object.keys(pr).length) m.proc = pr; else delete m.proc;
      what = f.label.charAt(0).toLowerCase() + f.label.slice(1);
    } else if (/^dims:/.test(key)) {
      const f = TECH_DIMS.find((x) => x.key === key), sf = f ? madeOf(kind, l.spec).find((y) => y.made === f.label) : null;
      if (!f) return { err: 'That column isn’t part of the technical update.' };
      if (sf) {
        const v = t ? importSizes(sf, t) : null;
        if (t && !v) return { err: f.label + ' must be ' + sizesWords(sf) + '.' };
        const dm = rec(m.dims) ? Object.assign({}, m.dims) : {};
        if (v) dm[sf.key] = v; else delete dm[sf.key];
        if (Object.keys(dm).length) m.dims = dm; else delete m.dims;
      } else if (f.free) { if (t) m.dimsText = t; else delete m.dimsText; }
      else return { err: f.label + ' is for ' + kindsWords(f.kinds) + '.' };
      what = f.label.charAt(0).toLowerCase() + f.label.slice(1);
    } else return { err: 'That column isn’t part of the technical update.' };
    if (Object.keys(m).some((k) => k !== 'at' && k !== 'by')) l.made = Object.assign(m, { at: c.now, by: c.who }); else delete l.made;
    o.made = Object.assign({}, rec(o.made) ? o.made : {}, { at: c.now, by: c.who });
    return { what: what };
  }
  /* the carrier, tracking or exporter ref of a line's last shipment (the shipment itself, so every line on it) */
  const SHIP_TEXT = { carrier: 'carrier', tracking: 'tracking', exporterRef: 'exporter ref' };
  function setShipText(o, lineId, key, text) {
    const sh = lastShipOf(o)[lineId], t = String(text == null ? '' : text).trim();
    if (!SHIP_TEXT[key]) return { err: 'That column isn’t part of a shipment.' };
    if (!sh) return { err: 'Nothing has shipped on this line yet: record a shipment first.' };
    if (t) sh[key] = t; else if (key === 'exporterRef') delete sh.exporterRef; else sh[key] = '';
    return { what: SHIP_TEXT[key], on: sh.on };
  }

  /* the column each field reads: the first header that is one of its names; a header is read once */
  function importMatch(head) {
    const hs = arr(head).map(headKey), used = {}, map = {};
    IMPORT_FIELDS.forEach((f) => {
      for (let a = 0; a < f.alias.length; a++) {
        const i = hs.findIndex((h, j) => h === f.alias[a] && !used[j]);
        if (i >= 0) { map[f.key] = i; used[i] = true; return; }
      }
    });
    return map;
  }
  /* the template: a header per field, "Where it is" aside (only Cancelled is read from it) */
  function importTemplate() { return csvText([IMPORT_FIELDS.filter((f) => f.key !== 'where').map((f) => f.label)]); }
  const MON3 = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  /* a date as files write it: 2026-11-18, 2026/11/18, 11/18/2026 or 11/18/26 (month first, as in the US), each with
     any time after it dropped (Excel's 11/18/2026 0:00), 18-Nov-2026, 18 Nov 2026, Nov 18, 2026. null when it isn't one */
  function importDay(s) {
    const t = String(s == null ? '' : s).trim();
    let m, y, mo, d;
    if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ][\d:.]+Z?)?$/.exec(t))) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; }
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?: \d{1,2}:\d{2}(?::\d{2})?(?: ?[ap]m)?)?$/i.exec(t))) { mo = +m[1] - 1; d = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{1,2})[- ]([A-Za-z]{3,9})\.?[- ,]+(\d{2}|\d{4})$/.exec(t))) { d = +m[1]; mo = MON3[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; }
    else if ((m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{2}|\d{4})$/.exec(t))) { mo = MON3[m[1].slice(0, 3).toLowerCase()]; d = +m[2]; y = +m[3]; }
    else return null;
    if (y < 100) y += y < 70 ? 2000 : 1900;
    if (mo == null || !(mo >= 0 && mo <= 11) || !(d >= 1 && d <= 31)) return null;
    const day = dayOfYmd(y, mo, d), back = ymdOf(day);
    return back.y === y && back.m === mo && back.d === d ? day : null;
  }
  /* a number as files write it: 1,250.5; money with its $; NaN when it isn't one, null when empty */
  function importNum(s) {
    const t = String(s == null ? '' : s).replace(/[$€£,\s]/g, '');
    if (!t) return null;
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
  }
  const IMPORT_KIND = {};
  KINDS.forEach((k) => { IMPORT_KIND[headKey(k[1])] = k[0]; IMPORT_KIND[headKey(k[1]) + 's'] = k[0]; IMPORT_KIND[k[0]] = k[0]; });
  const nameKey = (s) => low(s).replace(/\s+/g, ' ');
  /* a line's product: a model by its name or id, else a product by its name or id, else none (a custom line). Where
     two share a name: the id, then the type the file gives (kind), then one whose product has a type, then the first */
  function importProduct(P, name, kind) {
    const k = nameKey(name);
    const best = (list, kindOf) => list.map((x, i) => ({ x: x, i: i, s: (low(x.id) === k ? 4 : 0) + (kind && kindOf(x) === kind ? 2 : 0) + (kindOf(x) ? 1 : 0) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)[0].x;
    const ms = arr(P && P.models).filter((x) => rec(x) && ((x.name && nameKey(x.name) === k) || low(x.id) === k));
    if (ms.length) { const m = best(ms, (x) => modelKind(P, x.id)); return { productId: m.productId || '', modelId: m.id }; }
    const ps = arr(P && P.products).filter((x) => rec(x) && ((x.name && nameKey(x.name) === k) || low(x.id) === k));
    return ps.length ? { productId: best(ps, (x) => (isKind(x.kind) ? x.kind : '')).id, modelId: '' } : null;
  }
  /* an objective by its statement or id, among those ok() allows; the newest quarter first */
  function importObjective(P, text, ok) {
    const k = nameKey(text);
    const hits = arr(P && P.objectives).filter((ob) => rec(ob) && ok(ob) && ((ob.statement && nameKey(ob.statement) === k) || low(ob.id) === k));
    hits.sort((a, b) => String(b.quarter || '').localeCompare(String(a.quarter || '')));
    return hits.length ? hits[0].id : '';
  }
  const IMPORT_SKIP = 'Imported: no date for it in the file';
  /* "Row 4", "Rows 4–6", "Rows 4, 9 and 12" */
  function rowsWords(ns) {
    if (ns.length === 1) return 'Row ' + ns[0];
    return 'Rows ' + (ns.every((x, i) => i === 0 || x === ns[i - 1] + 1) ? ns[0] + '–' + ns[ns.length - 1] : F_list(ns.map(String)));
  }
  /* what importing would add. rows: csvParse's (the first is the header); map: { field: column } (importMatch's, or as
     matched by hand); ctx: { doc, P, today, now, who, file, close, takeOk(objective), deliverOk(objective) }.
     Rows with the same PO number make one order (without one, the same customer PO; else a row is an order). Returns
     { add: [{ key, po, rows, o, no, code, label, warnings }], skipped: [{ po, rows, why }], problems: [{ po, rows, why }],
     rows, lines } */
  function importPlan(rows, map, ctx) {
    ctx = ctx || {};
    const P = ctx.P || {}, doc = ctx.doc, today = num(ctx.today), who = ctx.who || '', now = num(ctx.now) || 0;
    const out = { add: [], skipped: [], problems: [], rows: 0, lines: 0 };
    if (!rec(doc) || !rec(doc.orders)) return out;
    const m = rec(map) ? map : {};
    const cell = (r, k) => (num(m[k]) != null && m[k] >= 0 ? String(arr(r)[m[k]] == null ? '' : arr(r)[m[k]]).trim() : '');
    /* the orders: rows grouped, in the order they first appear */
    const groups = [], byKey = {};
    arr(rows).slice(1).forEach((r, i) => {
      if (!arr(r).some((c) => String(c == null ? '' : c).trim())) return;
      out.rows++;
      const po = cell(r, 'po'), cpo = cell(r, 'customerPo');
      const key = po ? 'po:' + po.toLowerCase() : cpo ? 'cpo:' + custKey(cell(r, 'customer')) + '|' + cpo.toLowerCase() : 'row:' + (i + 2);
      if (!byKey[key]) { byKey[key] = { key: key, po: po, rows: [] }; groups.push(byKey[key]); }
      byKey[key].rows.push({ n: i + 2, r: r });
    });
    /* already here: a PO number, its old form, a number it had before it was renumbered (November 19), the file's own
       number an order was imported as; a customer's PO */
    const here = {}, herePo = {};
    orderList(doc).forEach((o) => {
      [label(o), num(o.no) != null ? 'PO-' + o.no : '', typeof o.importedAs === 'string' ? o.importedAs : ''].forEach((t) => { if (t) here[low(t)] = label(o); });
      if (o.customerPo && custKey(o.customer)) herePo[custKey(o.customer) + '|' + low(o.customerPo)] = label(o);
    });
    orderList(doc).forEach((o) => arr(o.formerRefs).forEach((t) => { if (typeof t === 'string' && t && !here[low(t)]) here[low(t)] = label(o); }));   // after every number one has now
    /* numbers: the file's own when it is one of ours (TAM-MEM-1052, PO-1052) and free, else the next */
    const used = {};
    orderList(doc).forEach((o) => { if (num(o.no) != null) used[o.no] = 1; });
    let next = Math.max(1000, num(doc.seq) || 1000);
    const takeNo = (want) => { if (want != null && !used[want]) { used[want] = 1; return want; } do { next++; } while (used[next]); used[next] = 1; return next; };
    /* by customer (November 19): one of ours with a customer's code (TAM-MEM-1052) keeps its number when that customer's
       orders don't hold it, else the customer's next */
    const byCust = perCustomer(doc), heldC = byCust ? custNos(doc) : {}, countOf = {};
    const takeC = (ck, want) => {
      const h = heldC[ck] = heldC[ck] || {};
      if (countOf[ck] == null) countOf[ck] = Math.max(1000, num((numbering(doc).customers[ck] || {}).seq) || 1000);
      let n = want;
      if (n == null || h[n] != null) { n = countOf[ck]; do { n++; } while (h[n] != null); }
      h[n] = 1;
      if (n > countOf[ck]) countOf[ck] = n;
      return n;
    };
    /* customer codes: the ones here (worked out once), then each new customer's as the file brings it, so a large
       file costs no more per order than a small one */
    const cs0 = codes(doc), codeOf = {}, takenBy = {};
    Object.keys(cs0).forEach((k) => { if (cs0[k].code) { codeOf[k] = cs0[k].code; takenBy[cs0[k].code] = k; } });
    groups.forEach((g) => {
      const rs = g.rows, ns = rs.map((x) => x.n);
      const where = rowsWords(ns) + (g.po ? ' (' + g.po + ')' : '');
      const first = (k) => { for (let j = 0; j < rs.length; j++) { const v = cell(rs[j].r, k); if (v) return v; } return ''; };
      const fail = (why) => out.problems.push({ po: g.po, rows: ns, why: where + ': ' + why });
      const skip = (why) => out.skipped.push({ po: g.po, rows: ns, why: why });
      const warnings = [];
      const warn = (text) => warnings.push(text);
      if (/^cancel/i.test(first('where'))) { skip('Cancelled in the file'); return; }
      if (g.po && here[low(g.po)]) { skip('Already here as ' + here[low(g.po)]); return; }
      const customer = first('customer');
      if (!customer) { fail('no customer'); return; }
      if (rs.some((x) => cell(x.r, 'customer') && custKey(cell(x.r, 'customer')) !== custKey(customer))) { fail('rows for more than one customer under one PO number'); return; }
      const cpo = first('customerPo');
      if (!g.po && cpo && herePo[custKey(customer) + '|' + low(cpo)]) { skip('Already here as ' + herePo[custKey(customer) + '|' + low(cpo)] + ', the same customer PO'); return; }
      const recT = first('receivedOn'), recd = importDay(recT);
      if (!recT) { fail('no order date'); return; }
      if (recd == null) { fail('the order date “' + recT + '” isn’t a date'); return; }
      if (rs.some((x) => cell(x.r, 'receivedOn') && importDay(cell(x.r, 'receivedOn')) !== recd)) { fail('two order dates under one PO number'); return; }
      /* its lines, by their line numbers when every row has one */
      const ln = rs.map((x) => importNum(cell(x.r, 'line')));
      const order = ln.every((v) => v != null && v === v) ? rs.map((x, j) => ({ x: x, k: ln[j] })).sort((a, b) => a.k - b.k).map((y) => y.x) : rs;
      /* the technical update's finished date: it dates what was made, and marks the steps done by hand before shipping */
      const fiT = first('finishedOn'), fi0 = importDay(fiT), fin = fi0 != null && !(today != null && fi0 > today) ? fi0 : null;
      const lines = [], ships = {};
      let bad = '';
      order.forEach((x) => {
        if (bad) return;
        const r = x.r, at = rs.length > 1 ? 'row ' + x.n + ': ' : '';   // the row, when the order has more than one
        const prodT = cell(r, 'product');
        if (!prodT) { bad = at + 'no product'; return; }
        const qT = cell(r, 'qty'), q = importNum(qT);
        if (!(q > 0)) { bad = at + (qT ? 'the quantity “' + qT + '” isn’t a number above 0' : 'no quantity'); return; }
        const pT = cell(r, 'unitPrice'), p = importNum(pT);
        if (pT && !(p >= 0)) { bad = at + 'the unit price “' + pT + '” isn’t a number'; return; }
        const kT = cell(r, 'kind'), kk = kT ? IMPORT_KIND[headKey(kT)] : '';
        if (kT && kk == null && headKey(kT) !== 'no type yet') warn('Row ' + x.n + ': “' + kT + '” isn’t one of the six types, so the line has none');
        const hit = importProduct(P, prodT, kk || '');
        const l = { id: newId('l'), productId: hit ? hit.productId : '', modelId: hit ? hit.modelId : '', desc: hit ? '' : prodT, qty: q, unit: cell(r, 'unit'), unitPrice: p == null ? 0 : p };
        if (!hit) l.custom = true;
        const kind = (hit ? namedKind(P, l.productId, l.modelId) : '') || kk || '';   // its model's (December 7), its product's, else the row's Type
        if (kind) l.kind = kind;
        if (!l.unit) l.unit = KIND_UNIT[kind] || '';
        lines.push(l);
        /* its technical update (November 18): names, number made, process record, dimensions as made, notes on
           production; the count dated by the finished date, else the day it shipped, else today */
        const lm = {}, rw = 'Row ' + x.n + ': ';
        const nmT = cell(r, 'names'), mcT = cell(r, 'made'), mc = importNum(mcT);
        if (nmT) lm.names = nmT;
        if (mcT && mc >= 0) lm.count = mc;
        else if (mcT) warn(rw + 'the number made “' + mcT + '” isn’t a number, not recorded');
        TECH_PROC.forEach((f) => {
          const t = cell(r, f.key), v = f.num ? importNum(t) : t;
          if (!t) return;
          if (f.kinds.indexOf(kind) < 0) warn(rw + f.label + ' is for ' + kindsWords(f.kinds) + ', not recorded');
          else if (f.num && !(v != null && v === v)) warn(rw + f.label + ' “' + t + '” isn’t a number, not recorded');
          else (lm.proc = lm.proc || {})[f.pk] = v;
        });
        const mf = madeOf(kind, l.spec);
        TECH_DIMS.forEach((f) => {
          const t = cell(r, f.key);
          if (!t) return;
          const sf = mf.find((y) => y.made === f.label), v = sf ? importSizes(sf, t) : null;
          if (v) (lm.dims = lm.dims || {})[sf.key] = v;
          else if (f.free) lm.dimsText = t;
          else warn(rw + f.label + ' “' + t + '” ' + (sf ? 'isn’t ' + sizesWords(sf) : 'is for ' + kindsWords(f.kinds)) + ', not recorded');
        });
        const tnT = cell(r, 'techNotes');
        if (tnT) lm.notes = tnT;
        if (Object.keys(lm).length) {
          const sd = importDay(cell(r, 'shippedOn'));
          if (lm.count != null) lm.log = [{ on: fin != null ? fin : sd != null && !(today != null && sd > today) ? sd : today != null ? today : recd, count: lm.count }];
          l.made = Object.assign(lm, { at: now, by: who });
        }
        /* what it shipped, and when: a date with no quantity ships the whole line */
        const sT = cell(r, 'shipped'), sq = importNum(sT), soT = cell(r, 'shippedOn'), so = importDay(soT);
        if (sT && !(sq >= 0)) { bad = at + 'shipped “' + sT + '” isn’t a number'; return; }
        if (soT && so == null) { bad = at + 'shipped on “' + soT + '” isn’t a date'; return; }
        if (sq > q) { bad = at + 'shipped ' + qtyText(sq) + ' of ' + qtyText(q); return; }
        if (so == null) { if (sq > 0) warn('Row ' + x.n + ': ' + qtyText(sq) + ' shipped with no date, not recorded'); return; }
        if (today != null && so > today) { warn('Row ' + x.n + ': shipped on ' + soT + ', after today, not recorded'); return; }
        const shipQ = sT ? sq : q;
        if (!(shipQ > 0)) return;
        if (!ships[so]) ships[so] = { lines: [], carrier: cell(r, 'carrier'), tracking: cell(r, 'tracking'), exporterRef: cell(r, 'exporterRef') };
        ships[so].lines.push({ lineId: l.id, qty: shipQ });
      });
      if (bad) { fail(bad); return; }
      /* dates, firmness and terms */
      const sbT = first('shipBy'), sb = importDay(sbT);
      if (sbT && sb == null) warn(where + ': the desired ship date “' + sbT + '” isn’t a date, so it has none');
      const fT = headKey(first('firmness'));
      let firm = FIRMNESS.indexOf(fT) >= 0 ? fT : sb != null ? 'need' : 'tentative';
      let shipBy = sb;
      if (firm === 'asap' && shipBy != null) shipBy = null;
      if (firm === 'need' && shipBy == null) firm = 'tentative';
      /* terms as written: 45, Net 45, 45 days, Due on receipt (0) */
      const tT = first('terms'), tm = /^(?:net[\s-]*)?(\d{1,3})(?:\s*d(?:ays?)?)?$/i.exec(tT);
      const tn = /^(?:due\s+)?(?:on|upon)\s+receipt$/i.test(tT) ? 0 : tm ? Number(tm[1]) : NaN;
      const terms = tn >= 0 ? tn : 30;
      if (tT && !(tn >= 0)) warn(where + ': payment terms “' + tT + '” aren’t a number of days, so 30');
      /* who takes it and delivers it: one this person may pick, else none */
      const tbT = first('takenBy'), dbT = first('deliveredBy');
      const sales = tbT ? importObjective(P, tbT, (ob) => flags(ob).takes && (!ctx.takeOk || ctx.takeOk(ob))) : '';
      const bizDiv = {};
      arr(P.divisions).forEach((dv) => { if (rec(dv) && dv.kind === 'biz') bizDiv[dv.id] = 1; });
      const deliv = dbT ? importObjective(P, dbT, (ob) => flags(ob).delivers && !bizDiv[ob.divisionId] && (!ctx.deliverOk || ctx.deliverOk(ob))) : '';
      if (tbT && !sales) warn(where + ': taken by “' + tbT + '” isn’t an objective you may add orders for, so it has none');
      if (dbT && !deliv) warn(where + ': delivered by “' + dbT + '” isn’t an objective that delivers orders, so it has none');
      /* its process: the one named, else Built to order for a custom item, else its product's, else the first */
      const prT = first('process');
      let proc = prT ? processList(doc).find((x) => nameKey(x.name) === nameKey(prT) || low(x.id) === low(prT)) : null;
      if (prT && !proc) warn(where + ': no order process called “' + prT + '”');
      if (!proc && lines.some((l) => l.custom) && doc.processes['built-to-order']) proc = doc.processes['built-to-order'];
      if (!proc) {
        const pl = lines.find((l) => l.productId), pp = pl ? processOfProduct(P, pl.productId) : '';
        proc = pp && doc.processes[pp] ? doc.processes[pp] : pl && lineKind(P, pl) === 'system' && doc.processes.system ? doc.processes.system : null;   // the site-acceptance rule follows the line's type (December 7)
      }
      if (!proc) proc = processList(doc)[0] || null;
      if (!proc) { fail('there is no order process yet'); return; }
      const o = {
        customer: customer, customerPo: cpo, receivedOn: recd, files: [], lines: lines, terms: terms, shipBy: shipBy, firmness: firm, requirements: [],
        salesObjectiveId: sales, deliveringObjectiveId: deliv, processId: proc.id, processName: proc.name, steps: clone(arr(proc.steps)),
        agreement: null, pastAgreements: [], shipments: [], acceptance: null, invoice: null, payments: [], cancelled: null
      };
      const contact = first('contact'), addr = first('shipTo'), country = first('country'), notes = first('notes');
      if (contact) o.contact = { name: contact };
      if (addr || country) o.shipTo = { address: addr, country: country };
      if (notes) o.notes = notes;
      const pay = planFor(proc, o.steps);
      if (pay.length) o.payPlan = pay;
      const err = validate(o, { objectives: false });
      if (err) { fail(err); return; }
      /* its history */
      Object.keys(ships).map(Number).sort((a, b) => a - b).forEach((day) => {
        const sx = ships[day];
        const sh = { id: newId('sh'), on: day, lines: sx.lines, carrier: sx.carrier, tracking: sx.tracking, files: [], by: who, at: now };
        if (sx.exporterRef) sh.exporterRef = sx.exporterRef;
        o.shipments.push(sh);
      });
      const dlT = first('deliveredOn'), dl = importDay(dlT);
      if (dlT && dl == null) warn(where + ': delivered on “' + dlT + '” isn’t a date, not recorded');
      else if (dl != null && !o.shipments.length) warn(where + ': delivered with nothing shipped, not recorded');
      else if (dl != null && today != null && dl > today) warn(where + ': delivered on ' + dlT + ', after today, not recorded');
      else if (dl != null) o.acceptance = { on: dl, name: '', condition: 'good', verdict: 'accepts', file: null, by: who, at: now };
      const ivT = first('invoicedOn'), pdT = first('paidOn'), iv = importDay(ivT), pd = importDay(pdT);
      if (ivT && iv == null) warn(where + ': invoiced on “' + ivT + '” isn’t a date, not recorded');
      if (pdT && pd == null) warn(where + ': paid on “' + pdT + '” isn’t a date, not recorded');
      if (pay.length && (iv != null || pd != null)) warn(where + ': it is on a payment schedule, so its invoices and payments aren’t imported; record them on the order');
      else if ((iv != null && today != null && iv > today) || (pd != null && today != null && pd > today)) warn(where + ': invoiced or paid after today, not recorded');
      else if (iv != null || pd != null) {
        const on = iv != null ? iv : pd;
        if (iv == null) warn(where + ': paid with no invoice date, so it is invoiced on the day it was paid');
        const amT = first('invoiceAmount'), am = importNum(amT);
        const amount = am > 0 ? r2(am) : value(o);
        if (!(amount > 0)) warn(where + ': invoiced with no amount and no prices, not recorded');
        else {
          o.invoice = { number: first('invoice'), amount: amount, on: on, dueOn: on + terms, by: who, at: now };
          if (pd != null) {
            const paT = first('paid'), pa = importNum(paT);
            o.payments.push({ id: newId('pay'), on: pd, amount: pa > 0 ? r2(pa) : amount, ref: '', by: who, at: now });
          }
        }
      }
      /* the technical update: the finished date marks the steps done by hand before shipping (Built and tested, Picked
         and packed; a system's Built and Factory acceptance); a system's Installed and Site acceptance take their own */
      if (fiT && fi0 == null) warn(where + ': finished on “' + fiT + '” isn’t a date, not recorded');
      else if (fi0 != null && fin == null) warn(where + ': finished on ' + fiT + ', after today, not recorded');
      const ts = techSteps(o);
      if (fin != null || lines.some((l) => l.made)) o.made = Object.assign(fin != null ? { finishedOn: fin } : {}, { at: now, by: who });
      if (fin != null) ts.pre.forEach((s) => { s.doneOn = fin; s.doneAt = now; s.doneBy = who; });
      [['installedOn', ts.install, 'Installed'], ['siteAcceptanceOn', ts.sat, 'Site acceptance']].forEach((y) => {
        const t = first(y[0]), d = importDay(t), w = y[2].toLowerCase() + ' on';
        if (!t) return;
        if (d == null) warn(where + ': ' + w + ' “' + t + '” isn’t a date, not recorded');
        else if (today != null && d > today) warn(where + ': ' + w + ' ' + t + ', after today, not recorded');
        else if (!y[1]) warn(where + ': its process has no ' + y[2] + ' step, so ' + w + ' isn’t recorded');
        else if (!o.shipments.length) warn(where + ': ' + w + ' with nothing shipped, not recorded');
        else { y[1].doneOn = d; y[1].doneAt = now; y[1].doneBy = who; }
      });
      /* the steps before its last one in the file are done: those it gives no date for are skipped, on the date of the
         next it does; once it shipped complete, ctx.close skips the rest the file leaves open too */
      const st = steps(o, P, []);
      let last = -1;
      st.forEach((r, j) => { if (r.done && r.step.done !== 'added') last = j; });
      for (let j = 0; j < last; j++) {
        if (st[j].done) continue;
        const after = st.slice(j + 1).find((r) => r.done && r.on != null);
        o.steps[j].skipped = { on: after ? after.on : recd, by: who, reason: IMPORT_SKIP };
      }
      if (ctx.close && shipInfo(o).all) {
        const st2 = steps(o, P, []);
        const lastOn = st2.reduce((a, r) => (r.done && r.on != null && r.on > a ? r.on : a), recd);
        st2.forEach((r, j) => { if (!r.done) o.steps[j].skipped = { on: lastOn, by: who, reason: IMPORT_SKIP }; });
      }
      /* its number and PO number: one of ours (TAM-MEM-1052, PO-1052) keeps its number when free, and a new customer
         takes the code it has there when no other customer has it */
      const mine = /^(?:([a-z0-9]{2,6})-[a-z0-9]{2,6}|po)-(\d{1,7})$/i.exec(g.po);
      const no = takeNo(mine && !byCust ? Number(mine[2]) : null);
      const ck = custKey(customer), newCust = codeOf[ck] == null;
      if (newCust) {
        const fc = mine && mine[1] ? cleanCode(mine[1]) : '';
        const c = codeOk(fc) && !takenBy[fc] ? fc : proposeCode(customer, takenBy);
        codeOf[ck] = c;
        takenBy[c] = ck;
      }
      const code = codeOf[ck];
      const kindC = byCust && code ? orderKind(P, o) : '', cno = kindC ? takeC(ck, mine && mine[1] ? Number(mine[2]) : null) : null;
      const lab = kindC ? code + '-' + typeCode(doc, kindC) + '-' + cno : refFor(doc, P, Object.assign({}, o, { no: no }), code) || 'PO-' + no;
      /* serial numbers (November 19): an order not shipped yet names its units once added (ctx.serials, by default),
         those the file names none; sn: how many it names */
      const snOn = ctx.serials !== false && !o.shipments.length;
      const sn = snOn ? lines.reduce((a, l) => a + (rec(l.made) && String(l.made.names || '').trim() ? 0 : snUnits(P, l)), 0) : 0;
      out.lines += lines.length;
      out.add.push({ key: g.key, po: g.po, rows: ns, o: o, no: no, cno: cno, code: newCust ? code : '', label: lab, warnings: warnings, snOn: snOn, sn: sn });
    });
    return out;
  }
  /* add what importPlan planned to the Orders document, each order once (one added meanwhile under the same PO number
     is left out), with its number, its customer's code when new, and a line in its history. Returns the orders added */
  function importApply(doc, P, plan, ctx) {
    ctx = ctx || {};
    if (!rec(doc) || !rec(doc.orders) || !rec(plan)) return [];
    const here = {};
    orderList(doc).forEach((o) => { [label(o), num(o.no) != null ? 'PO-' + o.no : '', typeof o.importedAs === 'string' ? o.importedAs : ''].concat(arr(o.formerRefs)).forEach((t) => { if (typeof t === 'string' && t) here[low(t)] = 1; }); });
    const byCust = perCustomer(doc);   // by customer (November 19): the number planned, numbered below (the next, if another order holds it)
    const used = {};
    orderList(doc).forEach((o) => { if (num(o.no) != null) used[o.no] = 1; });
    const cs = codes(doc), takenBy = {};   // once: a new customer's code is stored when no other customer has it
    Object.keys(cs).forEach((k) => { if (cs[k].code) takenBy[cs[k].code] = k; });
    const added = [], named = [];
    arr(plan.add).forEach((x) => {
      if (!rec(x) || !rec(x.o) || (x.po && here[low(x.po)])) return;
      const o = clone(x.o);
      let no = num(x.no);
      if (no == null || used[no]) { no = Math.max(1000, num(doc.seq) || 1000); do { no++; } while (used[no]); }
      used[no] = 1;
      o.id = newId('ord', doc.orders);
      o.no = no;
      delete o.ref;
      delete o.cno;
      if (byCust && num(x.cno) != null) o.cno = x.cno;
      if (x.po && low(x.po) !== low(x.label) && low(x.po) !== 'po-' + no) o.importedAs = x.po;
      o.createdAt = ctx.now || 0; o.createdBy = ctx.who || ''; o.changedAt = ctx.now || 0; o.changedBy = ctx.who || '';
      const h = [rec(o.made) ? 'its technical update' : '', o.shipments.length ? (o.shipments.length === 1 ? 'a shipment' : o.shipments.length + ' shipments') : '', delivered(o) ? 'its delivery' : '',
        o.invoice ? 'its invoice' : '', o.payments.length ? 'its payment' : ''].filter(Boolean);
      o.history = [{ id: newId('h'), at: ctx.now || 0, by: ctx.who || '', what: 'Imported from ' + (ctx.file || 'a CSV file') + (x.po ? ' as ' + x.po : '') + (h.length ? ', with ' + F_list(h) : '') }];
      const ck = custKey(o.customer), c = cleanCode(x.code);
      if (c && !(cs[ck] && cs[ck].stored) && codeOk(c) && !(takenBy[c] && takenBy[c] !== ck)) { storeCode(doc, o.customer, c); cs[ck] = { code: c, stored: true }; takenBy[c] = ck; }
      doc.orders[o.id] = o;
      doc.seq = Math.max(num(doc.seq) || 1000, no);
      here[low(x.po || '')] = 1;
      added.push(o);
      if (x.snOn) named.push(o);
    });
    number(doc, P);
    /* serial numbers (November 19): each customer's, its oldest order first, past any CT name the file gives */
    if (named.length) {
      const high = snHigh(doc);
      named.slice().sort((a, b) => (num(a.receivedOn) || 0) - (num(b.receivedOn) || 0) || a.no - b.no).forEach((o) => snGive(doc, P, o, high));
    }
    return added;
  }

  /* ------------------------------------------------------------ deleting orders (November 18)
     Asked (Corey, November 18): "Make an admin function where I can delete, not just cancel, orders. Allow me to bulk
     delete orders as well." The CTO and the CEO, in the Orders app. An order deleted goes with its lines, steps,
     shipments, invoices, payments and history; the document keeps a line in its log of deletions (who, when, why, and
     each order's PO number and customer) and its counter, so a number is never given out again. Its tile and open
     gates in Execution go as when work stops on a cancelled order (stopTracking: passed gates stay as a record). */
  function deleteOrders(doc, ids, ctx) {
    if (!rec(doc) || !rec(doc.orders)) return [];
    const c = rec(ctx) ? ctx : {}, gone = [];
    arr(ids).forEach((id) => { const o = doc.orders[id]; if (rec(o) && gone.indexOf(o) < 0) gone.push(o); });
    if (!gone.length) return [];
    gone.forEach((o) => { delete doc.orders[o.id]; });
    gone.forEach((o) => { if (num(o.no) != null && !(num(doc.seq) >= o.no)) doc.seq = o.no; });
    gone.forEach((o) => { const c = num(o.cno) != null ? numbering(doc).customers[custKey(o.customer)] : null; if (rec(c) && !(num(c.seq) >= o.cno)) c.seq = o.cno; });   // by customer (November 19)
    if (!rec(doc.deleted)) doc.deleted = {};
    doc.deleted[newId('del', doc.deleted)] = { at: c.now, by: String(c.who || ''), reason: String(c.reason || '').trim(),
      orders: gone.map((o) => ({ id: o.id, label: label(o), customer: String(o.customer || '') })) };
    return gone;
  }
  /* the log of deletions, newest first */
  function deletions(doc) {
    const d = rec(doc) && rec(doc.deleted) ? doc.deleted : {};
    return Object.keys(d).filter((k) => rec(d[k])).map((k, i) => Object.assign({ id: k, i: i }, d[k])).sort((a, b) => (num(b.at) || 0) - (num(a.at) || 0) || b.i - a.i);   // at one time, the later added first
  }

  /* ------------------------------------------------------------ correcting a completed order (November 19)
     Asked (Corey, November 19): "Allow admins to edit completed orders. I want to be able to correct import errors
     without having to reopen orders to make changes. Document the changes to keep everything above board." Decided:
     the CTO and the CEO, in the Orders app, from the order's sheet (Correct order) and in Ship Out Samples' cells
     (Correct completed orders); Change order's fields and what was recorded (a step's own date, shipments, the
     delivery, invoices, payments, the finished date); a reason each time; the order's history says each change, before
     → after, with who and when, and the document keeps a log of corrections (Settings › Corrections). A correction
     reopens nothing, and leaves every step done. */
  /* where a done step's date comes from: its own (done by hand, skipped, the agreement or its approval: a correction
     sets these), the order date, or what was recorded (shipments, the delivery, the invoices, the payments) */
  function fixFrom(r) {
    if (!r.done) return 'open';
    if (r.skipped) return r.auto ? 'auto' : 'skipped';
    const k = r.step.done;
    if (k === 'manual') return 'own';
    if (k === 'answer') return rec(r.step.approver) && r.step.approver.kind ? 'approval' : 'agreement';
    return { added: 'order', shipped: 'ships', accepted: 'delivery', invoiced: 'invoice', paid: 'payments' }[k] || 'open';
  }
  const FIX_OWN = { own: 1, skipped: 1, agreement: 1, approval: 1 };
  /* what an order recorded, as a correction edits it: { fin, steps: [{ i, name, on, from, own }], ships: [{ id, on,
     qty: { lineId: n }, carrier, tracking, exporterRef }], acc: { on } or null, invs: [{ key, name, number, amount, on,
     dueOn }] (the invoice, or each milestone's sent), pays: [{ id, on, amount, ref }] } */
  function fixRecords(o, P) {
    const s = (x) => (x == null ? '' : String(x));
    const inv = (key, name, v) => ({ key: key, name: name, number: s(v.number), amount: num(v.amount), on: num(v.on), dueOn: num(v.dueOn) });
    return {
      fin: rec(o && o.made) && num(o.made.finishedOn) != null ? o.made.finishedOn : null,
      steps: steps(o, P, []).map((r) => { const from = fixFrom(r); return { i: r.i, name: r.name, on: r.on, from: from, own: !!FIX_OWN[from] }; }),
      ships: arr(o && o.shipments).filter(rec).map((sh) => {
        const q = {};
        arr(sh.lines).forEach((x) => { if (rec(x) && x.lineId) q[x.lineId] = (q[x.lineId] || 0) + (num(x.qty) || 0); });
        return { id: sh.id, on: num(sh.on), qty: q, carrier: s(sh.carrier), tracking: s(sh.tracking), exporterRef: s(sh.exporterRef) };
      }),
      acc: rec(o && o.acceptance) ? { on: num(o.acceptance.on) } : null,
      invs: hasPlan(o) ? planOf(o).filter(sentInvoice).map((m) => inv(m.id, msName(o.steps, m.at), m.invoice)) : rec(o && o.invoice) ? [inv('inv', 'Invoice', o.invoice)] : [],
      pays: arr(o && o.payments).filter(rec).map((p) => ({ id: p.id, on: num(p.on), amount: num(p.amount), ref: s(p.ref) }))
    };
  }
  /* correct what was recorded: r as fixRecords gives it, changed (a shipment or a payment with no id is new, one left
     out is removed). { err } and nothing changed when it can't be taken: each date a day, none after ctx.today; a
     shipment ships something, its quantities 0 or more; an invoice's amount 0 or more, a payment's above 0. A finished
     date moved moves the steps done by hand before shipping that it dated, unless their own date is corrected too; an
     invoice's due date moves with its invoiced date, unless it is corrected too. Else { } */
  function fixApply(o, P, r, ctx) {
    if (!rec(o) || !rec(r)) return {};
    const c = rec(ctx) ? ctx : {}, today = num(c.today), was = fixRecords(o, P);
    const isDay = (d) => num(d) != null && Math.round(d) === d, late = (d) => today != null && d > today;
    const dayErr = (w, d) => (!isDay(d) ? w + ' needs its date.' : late(d) ? w + ' can’t be after today.' : '');
    const first = (list, fn) => { for (let i = 0; i < list.length; i++) { const e = fn(list[i]); if (e) return e; } return ''; };
    const sh0 = {}, p0 = {};
    was.ships.forEach((x) => { sh0[x.id] = x; });
    was.pays.forEach((x) => { p0[x.id] = x; });
    const ships = Array.isArray(r.ships) ? r.ships.filter(rec) : null, pays = Array.isArray(r.pays) ? r.pays.filter(rec) : null;
    const invs = arr(r.invs).filter(rec), stepsIn = arr(r.steps).filter(rec);
    const lineIds = arr(o.lines).filter(rec).map((l) => l.id);
    const err = first(ships || [], (s) => {
      const w = s.id && sh0[s.id] ? 'The shipment of ' + dayWords(sh0[s.id].on) : 'The new shipment', q = rec(s.qty) ? s.qty : {};
      return dayErr(w, s.on) || (Object.keys(q).some((id) => num(q[id]) == null || q[id] < 0) ? w + ': each quantity is a number, 0 or more.' : '') ||
        (!lineIds.some((id) => num(q[id]) > 0) ? w + ' ships nothing: remove it instead.' : '');
    }) || (rec(r.acc) && was.acc ? dayErr('The delivery', r.acc.on) : '') ||
      first(invs, (v) => {
        const v0 = was.invs.find((x) => x.key === v.key);
        if (!v0) return '';
        const w = v0.number ? 'Invoice ' + v0.number : v0.key === 'inv' ? 'The invoice' : 'The ' + v0.name.toLowerCase() + ' invoice';
        return dayErr(w, v.on) || (v.dueOn != null && !isDay(v.dueOn) ? w + ': its due date must be a date.' : '') || (num(v.amount) == null || v.amount < 0 ? w + ': its amount must be an amount.' : '');
      }) ||
      first(pays || [], (p) => {
        const w = p.id && p0[p.id] ? 'The payment of ' + dayWords(p0[p.id].on) : 'The new payment';
        return dayErr(w, p.on) || (!(num(p.amount) > 0) ? w + ': its amount must be above 0.' : '');
      }) ||
      first(stepsIn, (st) => { const s0 = was.steps.find((x) => x.i === st.i); return s0 && s0.own && st.on !== s0.on ? dayErr(s0.name, st.on) : ''; }) ||
      (r.hasOwnProperty('fin') && r.fin != null && r.fin !== was.fin ? dayErr('The finished date', r.fin) : '');
    if (err) return { err: err };
    /* shipments: each kept one as corrected, new ones added, the rest removed */
    if (ships) {
      const keep = {};
      arr(o.shipments).forEach((sh) => { if (rec(sh)) keep[sh.id] = sh; });
      o.shipments = ships.map((s) => {
        const old = s.id && keep[s.id] ? keep[s.id] : null;
        const t = (x) => String(x == null ? '' : x).trim(), q = rec(s.qty) ? s.qty : {};
        const sh = old || { id: newId('sh'), files: [], by: String(c.who || ''), at: c.now };
        sh.on = s.on;
        sh.lines = lineIds.filter((id) => num(q[id]) > 0).map((id) => ({ lineId: id, qty: q[id] }));
        sh.carrier = t(s.carrier);
        sh.tracking = t(s.tracking);
        if (t(s.exporterRef)) sh.exporterRef = t(s.exporterRef); else delete sh.exporterRef;
        return sh;
      });
    }
    if (rec(r.acc) && rec(o.acceptance)) o.acceptance.on = r.acc.on;
    invs.forEach((v) => {
      const v0 = was.invs.find((x) => x.key === v.key);
      if (!v0) return;
      const m = v.key === 'inv' ? null : planOf(o).find((x) => x.id === v.key), iv = m ? m.invoice : o.invoice;
      if (!rec(iv)) return;
      const due = v.dueOn != null && v.dueOn !== v0.dueOn ? v.dueOn : v0.dueOn != null && v0.on != null ? v0.dueOn + (v.on - v0.on) : v.on + (num(o.terms) == null ? 30 : o.terms);
      iv.number = String(v.number == null ? '' : v.number).trim();
      iv.amount = round2(v.amount);
      iv.on = v.on;
      iv.dueOn = due;
    });
    if (pays) {
      const keep = {};
      arr(o.payments).forEach((p) => { if (rec(p)) keep[p.id] = p; });
      o.payments = pays.map((p) => {
        const old = p.id && keep[p.id] ? keep[p.id] : null;
        const x = old || { id: newId('pay'), by: String(c.who || ''), at: c.now };
        x.on = p.on;
        x.amount = round2(p.amount);
        x.ref = String(p.ref == null ? '' : p.ref).trim();
        return x;
      });
    }
    /* the finished date, and the steps done by hand before shipping it dated; then each step's own date corrected */
    const moved = {};
    stepsIn.forEach((st) => { const s0 = was.steps.find((x) => x.i === st.i); if (s0 && s0.own && st.on !== s0.on) moved[st.i] = st.on; });
    if (r.hasOwnProperty('fin') && r.fin !== was.fin) {
      if (r.fin == null) { if (rec(o.made)) delete o.made.finishedOn; }
      else o.made = Object.assign({}, rec(o.made) ? o.made : {}, { finishedOn: r.fin });
      if (was.fin != null && r.fin != null) {
        const pre = techSteps(o).pre;
        arr(o.steps).forEach((s) => { if (pre.indexOf(s) >= 0 && !s.skipped && s.doneOn === was.fin) s.doneOn = r.fin; });   // a step's own date corrected too is set after
      }
    }
    Object.keys(moved).forEach((k) => {
      const i = Number(k), s = arr(o.steps)[i], from = was.steps.find((x) => x.i === i).from;
      if (!rec(s)) return;
      if (from === 'own') s.doneOn = moved[k];
      else if (from === 'skipped' && rec(s.skipped)) s.skipped.on = moved[k];
      else if (from === 'approval' && rec(o.agreement) && rec(o.agreement.approval)) o.agreement.approval.on = moved[k];
      else if (from === 'agreement' && rec(o.agreement)) o.agreement.on = moved[k];
    });
    return {};
  }
  /* '' when every step is done; else why the order wouldn't be complete any more */
  function stillOpen(o, P) {
    const r = steps(o, P, []).find((x) => !x.done);
    if (!r) return '';
    const k = r.step.done, si = k === 'shipped' ? shipInfo(o) : null, b = k === 'paid' ? balance(o) : null;
    const why = si ? qtyText(si.shipped) + ' of ' + qtyText(si.ordered) + ' shipped'
      : k === 'paid' ? (b != null && b > 0.005 ? fixMoney(b) + ' left to pay' : 'nothing paid')
      : k === 'invoiced' ? 'no invoice sent' : k === 'accepted' ? (rejected(o) ? 'its delivery was rejected' : 'no delivery') : 'not done';
    return r.name + ' wouldn’t be done: ' + why + '. A correction leaves every step done.';
  }
  /* words in a correction's words: none, as they are, or long ones cut at a space about 40 characters in */
  function fixTxt(v) {
    const t = String(v == null ? '' : v).trim().replace(/\s*\n\s*/g, ' ');
    if (!t) return 'none';
    if (t.length <= 40) return t;
    const sp = t.slice(0, 41).lastIndexOf(' ');
    return '“' + (sp > 20 ? t.slice(0, sp) : t.slice(0, 40)) + '…”';
  }
  /* a line's technical update, one column of it, as Export CSV writes it ('' when none), and a correction of it in words */
  function techText(P, o, lineId, key) {
    const l = arr(o && o.lines).find((x) => rec(x) && x.id === lineId), m = l && rec(l.made) ? l.made : {};
    if (!l) return '';
    if (key === 'names') return String(m.names || '');
    if (key === 'techNotes') return richPlain(m.notes || '');
    if (key === 'made') return num(m.count) != null ? String(m.count) : '';
    const f = TECH_PROC.find((x) => x.key === key);
    if (f) return rec(m.proc) && m.proc[f.pk] != null ? String(m.proc[f.pk]) : '';
    const g = TECH_DIMS.find((x) => x.key === key), sf = g ? madeOf(lineKind(P, l), l.spec).find((y) => y.made === g.label) : null;
    if (!g) return '';
    return (sf ? dimText(sf, rec(m.dims) ? m.dims[sf.key] : null, true) : '') || (g.free ? String(m.dimsText || '') : '');
  }
  const TECH_WORD = { names: 'serial numbers or names', made: 'number made', techNotes: 'production notes' };
  function techWords(P, a, b, lineId, key) {
    const x = techText(P, a, lineId, key), y = techText(P, b, lineId, key);
    if (x === y) return [];
    const f = TECH_PROC.find((z) => z.key === key) || TECH_DIMS.find((z) => z.key === key), n = arr(b.lines).findIndex((l) => rec(l) && l.id === lineId);
    const w = TECH_WORD[key] || (f ? f.label.charAt(0).toLowerCase() + f.label.slice(1) : key);
    return [{ t: (arr(b.lines).length > 1 ? 'line ' + (n + 1) + ' ' : '') + w + ' ' + fixTxt(x) + ' to ' + fixTxt(y), money: false }];
  }
  /* a day in a correction's words: "Nov 2", with its year when it isn't today's year */
  function fixDay(d, today) {
    if (num(d) == null) return 'none';
    const y = (n) => new Date(Date.UTC(2020, 0, 1) + n * 86400000).getUTCFullYear();
    return num(today) == null || y(d) === y(today) ? dayWords(d) : dayWords(d) + ', ' + y(d);
  }
  /* an amount to the cent: $1,250, $1,250.50 */
  function fixMoney(n) {
    if (num(n) == null) return 'none';
    const r = round2(n), a = Math.abs(r);
    return (r < 0 ? '−$' : '$') + a.toLocaleString('en-US', { minimumFractionDigits: Math.round(a * 100) % 100 ? 2 : 0, maximumFractionDigits: 2 });
  }
  /* each change a correction makes, before → after: [{ t, money }] (money: prices, values, invoices and payments, which
     only people who see money read). a and b: the order before and after; opts: { today, obj(id): an objective's name } */
  function fixWords(a, b, P, opts) {
    const x = rec(opts) ? opts : {}, out = [];
    const add = (t, money) => out.push({ t: t, money: !!money });
    const tx = (v) => String(v == null ? '' : v).trim(), txt = fixTxt;
    const day = (d) => fixDay(d, x.today), amt = (n) => fixMoney(n);
    const two = (label, va, vb, fmt, money) => { if (JSON.stringify(va == null ? null : va) !== JSON.stringify(vb == null ? null : vb)) add(label + ' ' + fmt(va) + ' to ' + fmt(vb), money); };
    const nn = (v) => (num(v) == null ? null : num(v)), ts = (v) => tx(v) || null, cents = (v) => (num(v) == null ? null : round2(v));
    const obj = (id) => (!id ? 'no objective' : typeof x.obj === 'function' ? x.obj(id) : id);
    const firm = (f) => (f ? FIRM_WORD[f] || txt(f) : 'none');
    two('customer', ts(a.customer), ts(b.customer), txt);
    two('customer PO', ts(a.customerPo), ts(b.customerPo), txt);
    two('order date', nn(a.receivedOn), nn(b.receivedOn), day);
    /* the lines, by their own ids: one changed, added or removed */
    const la = arr(a.lines).filter(rec), lb = arr(b.lines).filter(rec), many = la.length > 1 || lb.length > 1;
    const what = (l) => [l.productId || '', l.modelId || '', isCustom(l) ? 'c' : '', tx(l.desc)].join('|');
    lb.forEach((l, i) => {
      const l0 = la.find((y) => y.id === l.id), pre = many ? 'line ' + (i + 1) + ' ' : '';
      if (!l0) { add('line ' + (i + 1) + ' added: ' + lineText(P, l)); return; }
      if (what(l0) !== what(l)) add(pre + 'item ' + lineName(P, l0) + ' to ' + lineName(P, l));
      two(pre + 'quantity', nn(l0.qty), nn(l.qty), (n) => (n == null ? 'none' : qtyText(n)));
      two(pre + 'unit', ts(l0.unit), ts(l.unit), txt);
      two(pre + 'unit price', cents(l0.unitPrice), cents(l.unitPrice), amt, true);
      two(pre + 'note', ts(l0.note), ts(l.note), txt);
      two(pre + 'type', lineKind(P, l0) || null, lineKind(P, l) || null, (k) => (k ? KIND_WORD[k] : 'none'));   // as it reads: a product's own type, else the line's
      if (JSON.stringify(l0.spec || null) !== JSON.stringify(l.spec || null)) add(pre + 'spec');
      if (JSON.stringify(l0.ships || null) !== JSON.stringify(l.ships || null)) add(pre + 'how it ships');
      if (JSON.stringify(arr(l0.unchecked)) !== JSON.stringify(arr(l.unchecked))) add(pre + 'checks from the spec');
      two(pre + 'serial numbers', ts(snShow(rec(l0.made) ? l0.made.names : '')), ts(snShow(rec(l.made) ? l.made.names : '')), txt);   // following its units (November 19)
    });
    la.forEach((l, j) => { if (!lb.some((y) => y.id === l.id)) add('line ' + (j + 1) + ' removed: ' + lineText(P, l)); });
    two('value', round2(value(a)), round2(value(b)), amt, true);
    two('desired ship date', nn(a.shipBy), nn(b.shipBy), day);
    two('firmness', a.firmness || null, b.firmness || null, firm);
    two('terms', a.terms == null ? 30 : a.terms, b.terms == null ? 30 : b.terms, (n) => 'Net ' + n);
    two('point of contact', ts(a.contact && a.contact.name), ts(b.contact && b.contact.name), txt);
    two('shipping address', ts(a.shipTo && a.shipTo.address), ts(b.shipTo && b.shipTo.address), txt);
    two('country', ts(a.shipTo && a.shipTo.country), ts(b.shipTo && b.shipTo.country), txt);
    two('order notes', ts(a.notes), ts(b.notes), txt);
    two('the customer’s words', ts(a.customerReqs), ts(b.customerReqs), txt);
    const typed = (o) => arr(o.requirements).filter((q) => rec(q) && !q.fromSpec);
    if (!sameReqs(typed(a), typed(b))) add('requirements');
    two('taken by', a.salesObjectiveId || null, b.salesObjectiveId || null, obj);
    two('delivered by', a.deliveringObjectiveId || null, b.deliveringObjectiveId || null, obj);
    const fname = (f) => tx(f.name) || tx(f.url);
    arr(b.files).filter(rec).forEach((f) => { if (!arr(a.files).some((y) => rec(y) && y.id === f.id)) add('file added: ' + txt(fname(f))); });
    arr(a.files).filter(rec).forEach((f) => { if (!arr(b.files).some((y) => rec(y) && y.id === f.id)) add('file removed: ' + txt(fname(f))); });
    const plan = (o) => planOf(o).map((m) => [m.id, num(m.share), m.at || '']);
    if (JSON.stringify(plan(a)) !== JSON.stringify(plan(b))) add('payment schedule', true);
    if ((a.ref || '') !== (b.ref || '') && b.ref) add('PO number ' + label(a) + ' to ' + label(b));   // following its customer or type
    /* what was recorded */
    const ra = fixRecords(a, P), rb = fixRecords(b, P), lineNo = (id) => lb.findIndex((l) => l.id === id), unitOf = (id) => { const l = lb.find((y) => y.id === id) || la.find((y) => y.id === id); return l ? l.unit : ''; };
    two('finished date', ra.fin, rb.fin, day);
    rb.steps.forEach((s) => { const s0 = ra.steps.find((y) => y.i === s.i); if (s.own && s0 && s0.own && s0.on !== s.on) add(s.name + (s.from === 'skipped' ? ' (skipped)' : '') + ' ' + day(s0.on) + ' to ' + day(s.on)); });
    const shipWhat = (s) => Object.keys(s.qty).filter((id) => s.qty[id] > 0).map((id) => (many ? 'line ' + (lineNo(id) + 1) + ' ' : '') + qtyText(s.qty[id], unitOf(id))).join(', ');
    rb.ships.forEach((s) => {
      const s0 = ra.ships.find((y) => y.id === s.id);
      if (!s0) { add('shipment added: ' + day(s.on) + ', ' + shipWhat(s)); return; }
      const w = 'shipment of ' + day(s0.on);
      if (s0.on !== s.on) add(w + ' dated ' + day(s.on));
      Object.keys(Object.assign({}, s0.qty, s.qty)).forEach((id) => {
        const q0 = s0.qty[id] || 0, q1 = s.qty[id] || 0;
        if (q0 !== q1) add(w + ' ' + (many ? 'line ' + (lineNo(id) + 1) + ' ' : '') + qtyText(q0) + ' to ' + qtyText(q1, unitOf(id)));
      });
      two(w + ' carrier', ts(s0.carrier), ts(s.carrier), txt);
      two(w + ' tracking', ts(s0.tracking), ts(s.tracking), txt);
      two(w + ' exporter ref', ts(s0.exporterRef), ts(s.exporterRef), txt);
    });
    ra.ships.forEach((s0) => { if (!rb.ships.some((s) => s.id === s0.id)) add('shipment of ' + day(s0.on) + ' removed: ' + shipWhat(s0)); });
    two('delivered', ra.acc ? ra.acc.on : null, rb.acc ? rb.acc.on : null, day);
    rb.invs.forEach((v) => {
      const v0 = ra.invs.find((y) => y.key === v.key);
      if (!v0) return;
      const w = v0.number ? 'invoice ' + v0.number : v0.key === 'inv' ? 'the invoice' : 'the ' + v0.name.toLowerCase() + ' invoice';
      if (ts(v0.number) !== ts(v.number)) add('invoice number ' + txt(v0.number) + ' to ' + txt(v.number), true);
      two(w + ' amount', cents(v0.amount), cents(v.amount), amt, true);
      two(w + ' invoiced', v0.on, v.on, day, true);
      two(w + ' due', v0.dueOn, v.dueOn, day, true);
    });
    rb.pays.forEach((p) => {
      const p0 = ra.pays.find((y) => y.id === p.id);
      if (!p0) { add('payment added: ' + amt(p.amount) + ' on ' + day(p.on), true); return; }
      const w = 'payment of ' + day(p0.on);
      if (p0.on !== p.on) add(w + ' dated ' + day(p.on), true);
      two(w + ' amount', cents(p0.amount), cents(p.amount), amt, true);
      two(w + ' reference', ts(p0.ref), ts(p.ref), txt, true);
    });
    ra.pays.forEach((p0) => { if (!rb.pays.some((p) => p.id === p0.id)) add('payment of ' + day(p0.on) + ' removed: ' + amt(p0.amount), true); });
    return out;
  }
  /* the history line a correction leaves: { what, what0 } (what0: without money, for people who don't see it; '' when
     all of it is money, and those people don't see the line; none when nothing is money) */
  function fixNote(words, why) {
    const all = arr(words).filter(rec), plain = all.filter((w) => !w.money), y = String(why == null ? '' : why).trim();
    const t = (ws) => 'Corrected: ' + ws.map((w) => w.t).join('; ') + '. Why: ' + y;
    const out = { what: t(all), fix: true };
    if (plain.length < all.length) out.what0 = plain.length ? t(plain) : '';
    return out;
  }
  /* the PO number a corrected order should have once its customer or its type is another (was: the order before):
     another type, its type's code in place of the old; another customer, that customer's code (code: a new customer's,
     as Add order asks it) and, counting by customer, that customer's next number. '' when it keeps its own: neither
     changed, a number not of ours, or one waiting for its type */
  function refAfter(doc, P, o, was, code) {
    const had = rec(o) && typeof o.ref === 'string' ? o.ref : '', parts = /^([A-Za-z0-9]+)-([A-Za-z0-9]+)-(\d+)$/.exec(had);
    if (!parts || !rec(was)) return '';
    const kind = orderKind(P, o), k = custKey(o.customer);
    if (!kind || !k) return '';
    const other = custKey(was.customer) !== k, tc = typeCode(doc, kind);
    if (!other) return parts[2] === tc ? '' : parts[1] + '-' + tc + '-' + parts[3];
    const c = codes(doc)[k], cc = c && c.stored ? c.code : cleanCode(code) || (c ? c.code : customerCode(doc, o.customer));
    if (!cc) return '';
    if (!perCustomer(doc)) return cc + '-' + tc + '-' + parts[3];
    const held = custNos(doc), mine = held[k] || {};
    Object.keys(mine).forEach((n) => { if (mine[n] === o.id) delete mine[n]; });   // its own number never stands in its way
    return cc + '-' + tc + '-' + custNext(doc, o.customer, held);
  }
  /* give a corrected order the PO number refAfter says, keeping the one it had (formerRefs) for search and links; its
     customer's code stored, and counting by customer, its count */
  function reref(doc, o, to) {
    const m = /^([A-Za-z0-9]+)-[A-Za-z0-9]+-(\d+)$/.exec(String(to || ''));
    if (!rec(o) || !m || to === o.ref) return false;
    const from = o.ref, k = custKey(o.customer), cs = codes(doc);
    if (!(cs[k] && cs[k].stored)) storeCode(doc, o.customer, m[1]);
    if (perCustomer(doc)) {
      o.cno = Number(m[2]);
      const nb = numbering(doc).customers[k];
      if (rec(nb) && !(num(nb.seq) >= o.cno)) nb.seq = o.cno;
    }
    o.ref = to;
    if (typeof from === 'string' && from) o.formerRefs = arr(o.formerRefs).filter((x) => x !== from && x !== to).concat([from]);
    return true;
  }
  /* the log of corrections: one per correction, newest first: { id, at, by, reason, order: { id, label, customer }, what } */
  function logFix(doc, ctx, o, words, why) {
    if (!rec(doc) || !rec(o)) return '';
    if (!rec(doc.corrections)) doc.corrections = {};
    const c = rec(ctx) ? ctx : {}, id = newId('fix', doc.corrections);
    doc.corrections[id] = { at: c.now, by: String(c.who || ''), reason: String(why == null ? '' : why).trim(),
      order: { id: o.id, label: label(o), customer: String(o.customer || '') }, what: arr(words).map((w) => (rec(w) ? String(w.t) : String(w))) };
    return id;
  }
  function fixLog(doc) {
    const d = rec(doc) && rec(doc.corrections) ? doc.corrections : {};
    return Object.keys(d).filter((k) => rec(d[k])).map((k, i) => Object.assign({ id: k, i: i }, d[k])).sort((a, b) => (num(b.at) || 0) - (num(a.at) || 0) || b.i - a.i);
  }

  return {
    FIRMNESS: FIRMNESS, FIRM_WORD: FIRM_WORD, TEAM_WORD: TEAM_WORD, DONE: DONE, DONE_KINDS: DONE_KINDS, DUE_FROM: DUE_FROM, REQ_TYPES: REQ_TYPES, APPROVERS: APPROVERS,
    dow: dow, isWd: isWd, addWd: addWd, wdBetween: wdBetween,
    PERIODS: PERIODS, periodOf: periodOf, inPeriod: inPeriod, completeOn: completeOn, lineUnit: lineUnit, facts: facts, median: median, onTimeOf: onTimeOf, unitsOf: unitsOf,
    monthsOf: monthsOf, rollup: rollup, typeRollup: typeRollup, csvRows: csvRows, csvText: csvText,
    gridOf: gridOf, gridCol: gridCol, sortBy: sortBy, sortByAll: sortByAll, groupBy: groupBy, groupOf: groupOf, setTech: setTech, setShipText: setShipText, lastShipOf: lastShipOf,
    richOf: richOf, richPlain: richPlain, richHas: richHas, richWrap: richWrap, richList: richList, richEnter: richEnter,
    csvParse: csvParse, IMPORT_FIELDS: IMPORT_FIELDS, importMatch: importMatch, importTemplate: importTemplate, importDay: importDay, importNum: importNum,
    importPlan: importPlan, importApply: importApply, deleteOrders: deleteOrders, deletions: deletions, histOf: histOf,
    fixRecords: fixRecords, fixApply: fixApply, stillOpen: stillOpen, fixWords: fixWords, fixNote: fixNote, fixDay: fixDay, fixMoney: fixMoney, fixTxt: fixTxt, refAfter: refAfter, reref: reref, logFix: logFix, fixLog: fixLog,
    techText: techText, techWords: techWords, IMPORT_SKIP: IMPORT_SKIP, importSizes: importSizes, techSteps: techSteps, finishedOf: finishedOf,
    blank: blank, defaultProcesses: defaultProcesses, repair: repair, processList: processList, orderList: orderList, newId: newId, label: label, nextNo: nextNo,
    KINDS: KINDS, KIND_WORD: KIND_WORD, KIND_CODE: KIND_CODE, KIND_UNIT: KIND_UNIT, CARDS: CARDS, isKind: isKind, cardOf: cardOf, productKind: productKind, lineKind: lineKind, orderKind: orderKind, orderKinds: orderKinds,
    BY_MODEL: BY_MODEL, isByModel: isByModel, modelKind: modelKind, modelsOf: modelsOf, productKinds: productKinds, offeredFor: offeredFor, productTypeText: productTypeText, namedKind: namedKind, draftKind: draftKind,
    AXIS_WORD: AXIS_WORD, DIMS: DIMS, dimsOf: dimsOf, dimText: dimText, dimArea: dimArea, specWords: specWords, sizesProblem: sizesProblem,
    MADE: MADE, PROC: PROC, madeWords: madeWords, procOf: procOf, procNow: procNow, procOld: procOld, nameRange: nameRange,
    BUILD_ROWS: BUILD_ROWS, UNIT_WORD: UNIT_WORD, UNITS_MAX: UNITS_MAX, buildKind: buildKind, buildRows: buildRows, unitNames: unitNames, workedLoad: workedLoad, richEsc: richEsc,
    PRES_UNITS: PRES_UNITS, SIZE_UNITS: SIZE_UNITS, UNIT_NEW: UNIT_NEW, UNIT_OLD: UNIT_OLD, pressKeys: pressKeys, unitOf: unitOf, buildOpen: buildOpen,
    buildLines: buildLines, buildText: buildText, noteFollow: noteFollow, noteAnswer: noteAnswer, noteSettle: noteSettle, buildProblem: buildProblem, buildKeep: buildKeep, madeNames: madeNames, madeLog: madeLog, madeLogNext: madeLogNext, rejected: rejected, delivered: delivered,
    SN_PRE: SN_PRE, SN_MAX: SN_MAX, snItems: snItems, snText: snText, snShow: snShow, snUnits: snUnits, snHigh: snHigh, snGive: snGive, snFollow: snFollow, snWords: snWords, snMerge: snMerge,
    snOpen: snOpen, snBare: snBare, snNext: snNext, snOlderPlan: snOlderPlan, snOlderWords: snOlderWords, snOlder: snOlder, snOlderDone: snOlderDone,
    custKey: custKey, numbering: numbering, typeCode: typeCode, cleanCode: cleanCode, codeOk: codeOk, codeCandidates: codeCandidates, proposeCode: proposeCode, codes: codes,
    customerCode: customerCode, codeProblem: codeProblem, storeCode: storeCode, refFor: refFor, number: number, findText: findText,
    perCustomer: perCustomer, custNos: custNos, custNext: custNext, findRef: findRef, renamed: renamed, renumberPlan: renumberPlan, renumber: renumber,
    SPEC: SPEC, SHIPS: SHIPS, specOf: specOf, shipsOf: shipsOf, specGroups: specGroups, specFields: specFields, fieldOf: fieldOf, madeOf: madeOf, fieldName: fieldName,
    val1: val1, choiceOf: choiceOf, flagOf: flagOf, fieldText: fieldText, specLines: specLines, shipsLines: shipsLines, headline: headline, specMissing: specMissing,
    specCalcs: specCalcs, specNumFields: specNumFields, calcFields: calcFields, calcNum: calcNum, specUnits: specUnits,
    UNIT_SETS: UNIT_SETS, unitKey: unitKey, unitChoices: unitChoices, unitFactor: unitFactor, areaQty: areaQty, specFilters: specFilters, specChecks: specChecks, specReqs: specReqs, withSpecReqs: withSpecReqs, needsAgreement: needsAgreement, specProblem: specProblem,
    flags: flags, processOfProduct: processOfProduct, deliverers: deliverers, openOrdersOf: openOrdersOf,
    lineTotal: lineTotal, value: value, money: money, lineName: lineName, lineText: lineText, linesText: linesText, qtyText: qtyText, isCustom: isCustom, isUnitLine: isUnitLine,
    unitsIn: unitsIn, reqLines: reqLines, reqScope: reqScope,
    shippedOf: shippedOf, shipInfo: shipInfo, paidSum: paidSum, balance: balance, paidOnOf: paidOnOf,
    planOf: planOf, hasPlan: hasPlan, sentInvoice: sentInvoice, msName: msName, msAmounts: msAmounts, allocate: allocate, planFor: planFor, msSteps: msSteps, invoices: invoices, planProblem: planProblem,
    leadsOf: leadsOf, ownersOf: ownersOf, approversOf: approversOf, approverText: approverText, canEditProcesses: canEditProcesses,
    answered: answered, needsApproval: needsApproval, approvalState: approvalState, committedShip: committedShip, datePending: datePending, deviationPending: deviationPending,
    stepState: stepState, steps: steps, isClosed: isClosed, expectedShip: expectedShip, view: view, waitingOnTeam: waitingOnTeam, needs: needs, dayWords: dayWords,
    reqTarget: reqTarget, reqKindWord: reqKindWord, units: units, sampleTotal: sampleTotal, reqSummary: reqSummary, specCheck: specCheck, dimLimits: dimLimits,
    DIM_SHAPES: DIM_SHAPES, DIM_AXES: DIM_AXES, dimShape: dimShape, dimAxes: dimAxes, dimWords: dimWords,
    DIM_CALCS: DIM_CALCS, dimCalcs: dimCalcs, calcInfo: calcInfo, calcWords: calcWords, calcUnits: calcUnits, lenUnit: lenUnit, calcReadings: calcReadings, calcAll: calcAll,
    validate: validate, reopens: reopens, reqKey: reqKey, sameReqs: sameReqs, merge: merge, dueWords: dueWords, doneWords: doneWords,
    trackGates: trackGates, agreedReq: agreedReq, reqDeviates: reqDeviates, reqTargets: reqTargets, bound: bound, moveTile: moveTile, makeTracking: makeTracking,
    passWords: passWords, refreshTracking: refreshTracking, snap: snap, sync: sync, stopCounts: stopCounts, stopTracking: stopTracking,
    LAYOUTS: LAYOUTS, LAYOUT_WORD: LAYOUT_WORD, gateSteps: gateSteps, defaultCarrier: defaultCarrier, normRule: normRule, savedRule: savedRule, ruleFor: ruleFor,
    trackPlan: trackPlan, orderName: orderName, applyTracking: applyTracking, stageNow: stageNow, tilePlan: tilePlan, pickCol: pickCol, canEditRule: canEditRule, previewTracking: previewTracking
  };
})();

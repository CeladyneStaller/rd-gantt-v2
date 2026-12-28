/* ============================================================================
   ord: customer orders in Sales, Execution and My Projects (November 9, Patch 1 of "Sales & Execution:
   linking orders", Proposal 2; the canvas boards 2.0 to 2.7). The facts come from the kit's engine (ORD,
   kit/orders.js); this module is the screens.

   - The Orders tab, on an objective switched on in Planning: Sales on one that takes orders (Order, Value,
     Step, Next), Execution on one that delivers them (Order, Step, Waiting on). Open / Waiting on us / All.
   - Sales adds an order (ord.add): customer, PO, files as links, lines (a catalog product, or a custom item that
     isn't in the catalog, such as one made to order; a note on any line), payment terms, the desired ship date
     with its firmness (need, want, tentative, or ASAP with no date; the date is required only for a need), typed
     requirements (KPI, dimension, sample count, pass or fail, document; each on every line or on the lines picked)
     checked against Product spec, the delivering objective
     (suggested from the products) and the order process (from the product), with every step dated.
   - The order (ord.order): status and why, what was asked, the agreement, the steps with who marked each and
     when, shipments, payments, files and history. Each team marks its own steps: Sales records delivery, the
     invoice and payments, confirms a deviation with the customer, changes the order (a change to lines,
     quantities, the spec, the ship date or requirements reopens Technical agreement) and cancels it with a reason;
     technical answers (ord.answer: agree, deviate, push back, with the agreed ship date), marks Built and
     tested or Picked and packed by hand with a report link (ord.mark), records shipments, partial ones too
     (ord.ship), moves a step's expected date, and confirms stopping work on a cancelled order. Either team can
     skip its own step with a reason, and attach a file link.
   - A step's approver (the process names one: the delivering division's lead, the CTO, the CEO or a person)
     approves or sends back (ord.approve). If the approver also owns the delivering objective, one answer does
     both.
   - Order processes (ord.procs, a wide sheet from Sales Settings): steps with their team, what marks them done,
     when they are due and who approves them. Sales leads, the CTO and the CEO edit; everyone else views. New
     orders copy their process's steps, so changing a process never changes an open order.
   - My Projects: Needs you, every order step waiting on the person signed in, with the same sheets.
   - The Orders app (APP 'orders', November 15; canvas row 6): every order together, with the same sheets; Add order
     asks which Sales objective takes the order, Order again copies a past one, and a row's menu offers the person's
     own next steps (ORDERS.rowActs). Money there is for Sales and leaders only (ORDERS.seesMoney). There the CTO, the
     CEO and leads may leave an order's objectives blank (November 18, ORDERS.freeHand; validate's objectives: false):
     it shows in that app only until Change order picks them.
   Who may act: in Sales, Sales' steps; in Execution, technical's; in My Projects, the steps of the objectives
   the person owns (each side's owners) and the approvals they hold; in the Orders app, the same on the orders of
   their own objectives, a lead's on their division's objectives, the CTO's and CEO's on any order, and on a side no
   objective has, the CTO's, the CEO's and every lead's. Read-only views and signed-out pages
   only read. Every change goes through C.mutate on C.D.orders, the shared "orders" document.

   - Key results that read the orders (November 10, Patch B; canvas board 4.2): tick orders on the Orders tab, then
     Use in a key result (ord.usekr): milestones, one step per order, or a KPI on just these orders. Every order
     lists the key results that read it, and each can leave it out with a reason.
   - What's behind a key result that reads the orders (Patch C; board 4.3): ORDERS.krViews, drawn under its KPIs.
   Public: ORDERS.open(C, orderId), ORDERS.openFor(C, need) (My Projects), ORDERS.count(C, objId), ORDERS.msStep(C, step),
   ORDERS.krViews(C, ctx, kr, kpis)
   Sheet kinds: ord.order, ord.add, ord.answer, ord.approve, ord.ship, ord.mark, ord.procs (wide), ord.usekr (wide),
   ord.update (the technical update) and ord.po (Settings › PO numbers), November 13
   State: ord_filter ('open' | 'waiting' | 'all'; '' until someone picks: Open, or All on an ended objective), ord_hi (an order to highlight), ord_pick ({ objId, ids } ticked),
   ord_kind (a type card picked on the Orders tab, '' for all)
   ========================================================================== */
const ORDERS = (function () {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const STATS = [['average', 'Average'], ['median', 'Median'], ['min', 'Min'], ['max', 'Max'], ['stddev', 'Std dev'], ['cv', 'CV %'], ['range', 'Range']];

  /* ------------------------------------------------------------ data */
  function docOf(C) { const d = C.D.orders; return d && typeof d === 'object' && d.orders ? d : null; }
  function users(C) { return (C.D.roster && C.D.roster.users) || []; }
  function P(C) { return C.D.portfolio || {}; }
  function env(C) { return { today: C.D.today, P: P(C), users: users(C) }; }
  function byId(C, id) { const d = docOf(C); return d && d.orders[id] ? d.orders[id] : null; }
  function viewOf(C, o) { return C.memo('ord:v:' + o.id + ':' + (C.D.version || 0), () => ORD.view(o, env(C))); }
  function me(C) { const v = C.viewer(); return v && v.email ? String(v.email).toLowerCase() : ''; }
  function objOf(C, id) { return (P(C).objectives || []).find((o) => o.id === id) || null; }
  /* tentative goals (December 4): an objective tentative or dropped in Planning isn't in Sales or Execution, so no
     link leads there */
  function outOfApp(C, ob) { return !!ob && TENT.of(P(C), 'objective', ob.id).status !== 'committed'; }
  function objName(C, id) { const o = objOf(C, id); return o ? (o.statement || o.id) : 'No objective'; }
  function divName(C, id) { const d = (P(C).divisions || []).find((x) => x.id === id); return d ? (d.name || d.id) : ''; }
  function productName(C, id) { const p = (P(C).products || []).find((x) => x.id === id); return p ? (p.name || p.id) : ''; }
  function names(list) { return F.list((list || []).map((e) => F.name(e))); }
  function firsts(list) { return F.list((list || []).map((e) => F.first(e))); }
  function roleWord(e) { const r = F.roleOf(e); return r === 'cto' || r === 'ceo' ? F.roleLabel(r) : ''; }
  function nameRole(e) { const r = roleWord(e); return F.name(e) + (r ? ', ' + r : ''); }
  function dW(C, d) { return d == null ? '—' : F.dayAuto(d, C.D.today); }
  function wkDay(C, d) { return d == null ? '—' : F.weekday(d) + ' ' + F.dayAuto(d, C.D.today); }
  function num(s) { return K.num(s); }
  function str(v) { return v == null ? '' : String(v); }
  function iso(d) { return d == null ? '' : F.iso(d); }
  function isoDay(s) { return F.fromIso(s); }
  function taken(doc) { return doc ? doc.orders : {}; }
  function moneyIn(s) { const n = num(String(s == null ? '' : s).replace(/[$\s]/g, '')); return n; }
  function plainMoney(n) { return n == null ? '' : String(Math.round(n * 100) / 100); }
  function lateWords(n) { return n === 1 ? '1 day late' : n + ' days late'; }
  function capitalize(s) { return F.cap(s); }

  /* ------------------------------------------------------------ who may do what, here */
  function signedIn(C) { return !!C.viewer(); }
  function rights(C, v) {
    const e = me(C);
    const base = !C.isRo() && signedIn(C);
    let sales = false, tech = false;
    if (base) {
      if (APP === 'sales') sales = true;
      else if (APP === 'exec') tech = true;
      else { sales = v.salesOwners.indexOf(e) >= 0; tech = v.techOwners.indexOf(e) >= 0; }
      /* the Orders app (November 15): also a lead of the objective's division, and the CTO and CEO on any order; a side
         with no objective (November 18), the CTO, the CEO and every lead */
      if (APP === 'orders') {
        const top = topRole(C), so = v.o && v.o.salesObjectiveId, dob = v.o && v.o.deliveringObjectiveId;
        sales = sales || top || (objOf(C, so) ? leadsObj(C, so) : freeHand(C));
        tech = tech || top || (objOf(C, dob) ? leadsObj(C, dob) : freeHand(C));
      }
    }
    return { sales: sales, tech: tech, approve: base && v.agreement === 'approval' && v.approvers.indexOf(e) >= 0, any: base };
  }
  function teamHere() { return APP === 'sales' ? 'sales' : APP === 'exec' ? 'tech' : ''; }
  /* the apps that write the Orders document (Planning only reads it) */
  function writesOrders() { return APP === 'sales' || APP === 'exec' || APP === 'mine' || APP === 'orders'; }
  /* the Orders app's people (November 15): the CTO and CEO, and a lead of an objective's division */
  function topRole(C) { const v = C.viewer(); const r = v ? String(v.orgRole || '').toLowerCase() : ''; return r === 'cto' || r === 'ceo'; }
  /* deleting orders, not just cancelling them (November 18): an admin's, the CTO's and the CEO's, in the Orders app */
  function canDelete(C) { return APP === 'orders' && !C.isRo() && signedIn(C) && topRole(C); }
  /* orders with no objective (decided November 18): in the Orders app the CTO, the CEO and leads add them, import them
     and move them along; picking an objective later hands an order to its owners */
  function freeHand(C) {
    if (APP !== 'orders' || C.isRo() || !signedIn(C)) return false;
    const v = C.viewer(), r = v ? String(v.orgRole || '').toLowerCase() : '';
    return r === 'cto' || r === 'ceo' || r === 'lead';
  }
  const NONE = 'none';   // Taken by or Delivered by, picked as no objective
  function leadsObj(C, objId) { const ob = objId ? objOf(C, objId) : null; return !!ob && !!me(C) && ORD.leadsOf(users(C), P(C), ob.divisionId).indexOf(me(C)) >= 0; }
  /* money in the Orders app (decided November 15): Sales and leaders only, that is the CTO, the CEO, every lead, and the
     owners of an objective that takes orders. Sales and Execution show it as before */
  function seesMoney(C) {
    if (APP !== 'orders') return true;
    const v = C.viewer();
    if (!v || !v.email) return false;
    const r = String(v.orgRole || '').toLowerCase();
    if (r === 'cto' || r === 'ceo' || r === 'lead') return true;
    const e = me(C);
    return (P(C).objectives || []).some((ob) => ob && ORD.flags(ob).takes && ORD.ownersOf(P(C), ob.id).indexOf(e) >= 0);
  }
  function hideMoney(C) { return APP === 'orders' && !seesMoney(C); }
  /* orders already added take their PO number in the new format, their number kept, once their type is known (decided
     November 13): the first page that writes the Orders document and sees one waiting saves them, once */
  function numberSoon(C) {
    const doc = docOf(C);
    const seen = C.__ordNumbered;
    if (!doc || !writesOrders() || (seen && seen.doc === doc && seen.p === C.D.portfolio)) return;
    if (C.state.ro || !signedIn(C) || (typeof LIVE !== 'undefined' && LIVE && !(C.net && C.net.loaded)) || (C.isLocked && C.isLocked())) return;
    C.__ordNumbered = { doc: doc, p: C.D.portfolio };     // looked at once per Orders document and portfolio loaded
    const P0 = P(C);
    if (!ORD.orderList(doc).some((o) => !o.ref && num(o.no) != null && ORD.custKey(o.customer) && ORD.orderKind(P0, o))) return;
    setTimeout(() => { if (docOf(C) === doc && !C.state.ro) C.mutate((D) => (ORD.number(D.orders, P(C)).length ? undefined : false)); }, 0);
  }
  function kindWords(C, o) { return ORD.orderKinds(P(C), o).map((k) => ORD.KIND_WORD[k]).join(', '); }
  function act(C) {
    if (!C.guard()) return false;
    if (!signedIn(C)) { if (LIVE && WHO.out(C)) WHO.open(C, 'none'); else C.toast('Sign in to the Hub first: every order step records who marked it.', 'info'); return false; }
    if (!docOf(C)) { C.toast('The orders aren’t loaded yet.', 'info'); return false; }
    return true;
  }
  /* change one order; fn(o, x) with x = { who, now, today, doc }. Returns false (nothing saved) when it does */
  /* say: the message, or C.mutate's options (UNDO.gone) */
  function change(C, id, fn, say) {
    if (!act(C)) return false;
    const x = { who: me(C), now: C.now(), today: C.D.today };
    return C.mutate((D) => {
      const doc = D.orders;
      const o = doc && doc.orders && doc.orders[id];
      if (!o) return false;
      x.doc = doc;
      if (fn(o, x) === false) return false;
      o.changedAt = x.now;
      o.changedBy = x.who;
    }, say && typeof say === 'object' ? say : { msg: say });
  }
  function log(o, x, what) { o.history = (o.history || []).concat([{ id: ORD.newId('h'), at: x.now, by: x.who, what: what }]); }

  /* ------------------------------------------------------------ the tile and gates bound to an order (Patch 2, boards 2.4, 2.5, 2.7)
     Technical makes them when they agree (or later, from the order). They live in the delivering objective's
     Execution document, which Execution and My Projects write. After every change (any module's C.mutate) the hook
     keeps orders and what is bound to them in step (ORD.sync); Sales, which can't write Execution's documents,
     updates the order's side only, and the gates catch up at the next change made in Execution or My Projects. */
  function execKey(C, objId) { const ob = objOf(C, objId); return ob && ob.divisionId ? 'EXEC-' + ob.divisionId : ''; }
  function execWritable(key) { return (APP === 'exec' || APP === 'mine' || APP === 'orders') && /^EXEC-/.test(String(key || '')); }
  function execDoc(C, o) { const k = execKey(C, o && o.deliveringObjectiveId); return k && C.D.docs && C.D.docs[k] ? C.D.docs[k] : null; }
  function boundOf(C, o) { const d = execDoc(C, o); return d ? ORD.bound(o, d) : null; }
  /* the document an order's tile, gates and targets are written in: null when this page doesn't write it, and once its
     objective has ended, whose records stay as they were (December 21, D-3) */
  function openDoc(C, o, docs) {
    const k = execKey(C, o && o.deliveringObjectiveId), d = execWritable(k) ? (docs || C.D.docs || {})[k] : null;
    return d && !RD.objectiveEndState(d.objectiveState, o.deliveringObjectiveId) ? d : null;
  }
  function canTrack(C, o) { return !!openDoc(C, o); }
  /* an order can be tracked once there is no answer to wait for: technical answered (an approval may still be pending,
     and the agreement gate waits for it), or the agreement step was skipped or isn't in the process. A From stock order
     of catalog items skips it on its own; until November 10 such orders never could be tracked. */
  function trackableNow(v) {
    if (!v || v.cancelled || v.closed || v.agreement === 'pushback') return false;
    if (v.agreement === 'agreed' || v.agreement === 'approval' || v.agreement === 'skipped') return true;
    const ag = (v.rows || []).find((r) => r.step.done === 'answer');
    return !ag || !!ag.done;
  }
  function syncOpt(C) { return { keyOf: (id) => execKey(C, id), writable: execWritable, today: C.D.today, todayIso: F.iso(C.D.today), now: C.now(), who: me(C), P: P(C), users: users(C) }; }
  function hook(C) {
    if (!C || C.__ordHook || typeof C.mutate !== 'function') return;
    C.__ordHook = true;
    /* every render looks once for orders waiting for their PO number (module view models are lazy) */
    if (typeof C.renderVals === 'function') {
      const rv = C.renderVals;
      C.renderVals = function () { try { numberSoon(C); } catch (e) { /* never in the way of a render */ } return rv.apply(this, arguments); };
    }
    const orig = C.mutate;
    C.mutate = function (fn, opts) {
      if (opts && opts.asWas) return orig.call(C, fn, opts);   // Undo puts back what followed from a change with it (kit/undo.js)
      let before = null;
      try { if (docOf(C)) before = ORD.snap(C.D.orders, C.D.docs, (id) => execKey(C, id)); } catch (e) { before = null; }
      /* area and volume (November 12): their readings follow the sizes' inside the change itself, so a gate
         reaching its targets (mods/gates) counts them with the rest */
      const fn2 = typeof fn !== 'function' ? fn : function (D) {
        const r = fn(D);
        /* PO numbers in the new format (November 13): an order whose customer and type are known gets its own, its
           number kept, inside the change that makes them known (or the first change after this page loads) */
        if (r !== false && docOf(C) && writesOrders()) { try { ORD.number(C.D.orders, P(C)); } catch (e) { try { console.error('[calm] orders: PO numbers failed', e); } catch (x) { /* ignore */ } } }
        if (r !== false && docOf(C)) { try { ORD.calcAll(C.D.orders, C.D.docs, { keyOf: (id) => execKey(C, id), writable: execWritable }); } catch (e) { try { console.error('[calm] orders: area and volume readings failed', e); } catch (x) { /* ignore */ } } }
        return r;
      };
      /* plan lock (December 8, mods/plk): what orders change in a locked plan goes ahead and is recorded From orders */
      let plk0 = null, caughtNow = [];
      try { if (typeof PLK !== 'undefined' && PLK.ordersBefore) plk0 = PLK.ordersBefore(C); } catch (e) { plk0 = null; }
      const ok = orig.call(C, fn2, opts);
      if (ok && before && docOf(C)) {
        try {
          const ch = ORD.sync(C.D.orders, C.D.docs, before, syncOpt(C));
          const caught = catchUp(C);
          caughtNow = caught;
          if (syncMilestones(C)) C.D.version = (C.D.version || 0) + 1;
          if (caught.length) {
            C.D.version = (C.D.version || 0) + 1;
            C.toast(caught.length === 1 ? ORD.label(caught[0]) + ' is tracked in Execution now, by ' + (caught[0].tracking && caught[0].tracking.custom ? 'its custom tracking.' : 'the rule.') : F.plural(caught.length, 'order') + ' are tracked in Execution now, by their rules.', 'ok');
          }
          if (ch.length) {
            C.D.version = (C.D.version || 0) + 1;
            const m = ch.find((c) => c.kind === 'marked' || c.kind === 'unmarked' || c.kind === 'expected');
            const o = m ? byId(C, m.orderId) : null;
            if (o) C.toast(ORD.label(o) + ': ' + m.step + (m.kind === 'marked' ? ' is done on the order.' : m.kind === 'unmarked' ? ' is open again on the order.' : ' moved with its gate; the agreed ship date stays.'), 'ok');
          }
        } catch (e) { try { console.error('[calm] orders: keeping the bound tile and gates in step failed', e); } catch (x) { /* ignore */ } }
      }
      if (ok && plk0 && Object.keys(plk0).length) {
        try { if (PLK.ordersAfter(C, plk0, caughtNow)) C.D.version = (C.D.version || 0) + 1; } catch (e) { try { console.error('[calm] plan lock: recording what orders changed failed', e); } catch (x) { /* ignore */ } }
      }
      return ok;
    };
  }
  function madeWords(m) {
    const parts = [];
    if (m.tileId) parts.push('a tile');
    if (m.gateIds.length) parts.push(F.plural(m.gateIds.length, 'gate') + (m.kpiIds.length ? ' with ' + F.plural(m.kpiIds.length, 'target') : ''));
    return parts.length ? ' Made ' + F.list(parts) + ' in Execution.' : '';
  }
  /* what Execution's other tabs show about an order (the kanban tile, Stage-gates, the target editor) */
  function orderOfItem(C, item) { return item && item.orderId ? byId(C, item.orderId) : null; }
  function tileInfo(C, t) {
    const o = orderOfItem(C, t);
    if (!o) return null;
    const v = viewOf(C, o);
    const ship = v.ship.some && !v.ship.all ? 'Shipped ' + ORD.qtyText(v.ship.shipped) + ' of ' + ORD.qtyText(v.ship.ordered) : v.ship.all ? 'Shipped ' + dW(C, v.ship.last ? v.ship.last.on : null) : v.committedShip != null ? 'Ships ' + dW(C, v.committedShip) : 'No ship date yet';
    return { text: ORD.linesText(P(C), o) + ' · ' + ship, title: ORD.label(o) + ', ' + (o.customer || '') + ': ' + v.word.toLowerCase() };
  }
  function gateInfo(C, g) {
    const o = orderOfItem(C, g);
    if (!o) return null;
    const p = g.orderPasses;
    const follows = p === 'answer' || p === 'shipped';
    return { follows: follows, note: (follows ? 'Follows ' : 'From ') + ORD.label(o) };   /* its intention says what passes it */
  }
  function setInfo(C, set) {
    const o = orderOfItem(C, set);
    if (o) return 'From ' + ORD.label(o) + (o.customer ? ', ' + o.customer : '');
    if (!set || !(set.orderStepSet || set.orderShared)) return '';
    /* a step's workstream, or a shared one made by a rule: one gate per order, or a gate per step of each */
    const doc = Object.keys(C.D.docs || {}).map((k) => C.D.docs[k]).find((d) => d && (d.stageGateSets || []).indexOf(set) >= 0);
    const gs = doc ? (doc.stageGates || []).filter((g) => g && g.setId === set.id && g.orderId) : [];
    const n = K.uniq(gs.map((g) => g.orderId)).length;
    return set.orderStepSet || n === gs.length ? 'One gate per order' : 'A gate per step of each order';
  }
  function targetLock(C, k) {
    const o = orderOfItem(C, k);
    if (!o) return '';
    return 'This target comes from ' + ORD.label(o) + '’s requirements: change its name, target or sample on the order in Sales, which reopens Technical agreement.';
  }

  /* ------------------------------------------------------------ tracking rules (November 10, canvas row 3)
     How a delivering objective tracks its orders in Execution: a rule per order process (ORD.ruleFor), kept in the
     Orders document so it follows the objective wherever its division goes, and changed by the objective's owners
     and its division's leaders (the CTO and CEO anywhere). One order can have its own: Custom tracking. An order is
     tracked by its rule when it starts (technical agrees, or it arrives): with the answer, or at the next change made
     in Execution or My Projects. A changed rule never moves an order by itself: the Orders tab and the order offer to. */
  function canRule(C, objId) { return !C.isRo() && signedIn(C) && ORD.canEditRule(C.viewer(), objId, users(C), P(C)); }
  function lowFirst(s) { s = String(s || ''); return s ? s[0].toLowerCase() + s.slice(1) : s; }
  function procOf(C, id) { const d = docOf(C); return d && d.processes && d.processes[id] ? d.processes[id] : null; }
  function execOfObj(C, objId) { const k = execKey(C, objId); return k && C.D.docs && C.D.docs[k] ? C.D.docs[k] : null; }
  function boardsOfObj(C, objId) { const d = execOfObj(C, objId); return d ? (d.boards || []).filter((b) => b && b.objectiveId === objId) : []; }
  /* the workstreams a shared layout can use: the objective's own, never one made for a single order or a step */
  function sharedSets(C, objId) { const d = execOfObj(C, objId); return d ? (d.stageGateSets || []).filter((x) => x && x.objectiveId === objId && !x.orderId && !x.orderStepSet) : []; }
  function ruleOf(C, o) { return ORD.ruleFor(docOf(C), o); }
  function trackOpts(C, o) { return { objectiveId: o.deliveringObjectiveId, today: C.D.today, todayIso: F.iso(C.D.today), who: me(C), P: P(C), users: users(C) }; }
  /* a rule makes something: gates, or a tile */
  function makesAny(rule) { return rule.layout !== 'none' || !!rule.tile.on; }
  function startsNow(C, o, rule) { return rule.start === 'arrive' || trackableNow(viewOf(C, o)); }
  function sharedName(C, objId, rule) { const x = rule.shared.setId ? sharedSets(C, objId).find((y) => y.id === rule.shared.setId) : null; return x ? x.name || 'a workstream' : rule.shared.name; }
  function layoutWords(C, objId, rule) {
    if (rule.layout === 'own') return 'its own workstream';
    if (rule.layout === 'step') return 'a gate in each step’s workstream';
    if (rule.layout === 'none') return 'no gates';
    return (rule.shared.per === 'step' ? 'a gate per step in ' : 'one gate in ') + sharedName(C, objId, rule);
  }
  /* "A gate in each step's workstream and a tile on Stack builds, made when technical agrees" */
  function ruleWords(C, objId, rule) {
    if (!makesAny(rule)) return 'Not tracked in Execution';
    const loaded = !!execOfObj(C, objId);
    const bs = boardsOfObj(C, objId);
    const b = rule.tile.on ? bs.find((x) => x.id === rule.tile.boardId) || bs[0] || null : null;
    const tile = !rule.tile.on ? 'no tile' : !loaded ? 'a tile on the kanban' : b ? 'a tile on ' + (b.name || 'its board') + (rule.tile.lanes === 'customer' ? ', a lane per customer' : '') : 'no tile yet (no board)';
    return F.cap(layoutWords(C, objId, rule)) + ' and ' + tile + ', made ' + (rule.start === 'arrive' ? 'as soon as the order arrives' : 'when technical agrees');
  }
  function ruleLine(C, o) {
    const rule = ruleOf(C, o);
    const pname = o.processName || (procOf(C, o.processId) || {}).name || 'its process';
    const w = lowFirst(ruleWords(C, o.deliveringObjectiveId, rule));
    if (rule.source === 'custom') return 'Custom for this order: ' + w + '.';
    if (rule.source === 'rule') return 'This objective’s rule for ' + pname + ': ' + w + '.';
    return 'No rule yet for ' + pname + ': ' + w + '.';
  }
  /* how an order is tracked now: { rule, bound, made, differs (in layout, from its rule), missing (made and since
     deleted by hand), due (its rule tracks it now and nothing is made yet), pv (the preview of its rule) } */
  function trackState(C, o) {
    return C.memo('ord:ts:' + o.id + ':' + (C.D.version || 0), () => {
      const doc = execDoc(C, o);
      const rule = ruleOf(C, o);
      const bd = doc ? ORD.bound(o, doc) : null;
      const made = !!(o.tracking && o.tracking.madeOn != null);
      const st = { rule: rule, source: rule.source, bound: !!bd, bd: bd, made: made, differs: false, missing: false, due: false, pv: null, loaded: !!doc };
      const v = viewOf(C, o);
      if (!doc || o.cancelled || v.closed) return st;
      if (bd) {
        const pv = ORD.previewTracking(o, doc, rule, trackOpts(C, o));
        st.pv = pv;
        st.differs = !!(pv.moved || pv.removed || pv.rehosted || pv.repassed || pv.tileMoved || pv.tileRemoved || pv.restaged || pv.relaned || pv.emptied);
        st.missing = !pv.same && !st.differs;
      } else st.due = !made && rule.source !== 'default' && makesAny(rule) && startsNow(C, o, rule);
      return st;
    });
  }
  /* where an order's gates and tile are: "Its own workstream · tile", "Step workstreams", a shared one's name */
  function boundWords(C, o, bd) {
    if (!bd) return '';
    const doc = execDoc(C, o);
    const sets = K.uniq(bd.gates.map((g) => g.setId)).map((id) => ((doc && doc.stageGateSets) || []).find((x) => x && x.id === id)).filter(Boolean);
    let g = '';
    if (sets.length && sets.every((x) => x.orderId === o.id)) g = 'Its own workstream';
    else if (sets.length && sets.every((x) => x.orderStepSet)) g = 'Step workstreams';
    else if (sets.length) g = F.list(sets.map((x) => x.name || 'a workstream'));
    return g ? g + (bd.tile ? ' · tile' : '') : bd.tile ? 'A tile' : '';
  }
  /* the Tracked column (board 3.1): what is made, and how it came */
  function trackedCell(C, o) {
    const t = trackState(C, o);
    const v = viewOf(C, o);
    if (!t.loaded) return { text: '—', sub: '' };
    const how = t.source === 'custom' ? 'custom' : t.source === 'rule' ? (t.differs ? 'not as the rule says' : 'by the rule') : '';
    if (t.bound) {
      const r = t.rule;
      const before = t.source === 'rule' && t.differs && r.changedAt != null && ((o.tracking && o.tracking.madeAt) || o.createdAt || 0) <= r.changedAt;
      return { text: boundWords(C, o, t.bd), sub: before ? 'from before the rule' : t.missing ? 'parts deleted' : how };
    }
    if (v.cancelled || v.closed) return { text: '—', sub: '' };
    if (t.made) return { text: 'Not tracked', sub: makesAny(t.rule) ? 'deleted by hand' : how };
    if (!makesAny(t.rule)) return { text: 'Not tracked', sub: how };
    if (t.due) return { text: 'Not yet', sub: how };
    return { text: startsNow(C, o, t.rule) ? 'Not tracked' : 'When agreed', sub: how };
  }
  /* what applying a rule makes or changes for an order, from its preview (ORD.previewTracking) */
  function trackChangeWords(C, o, pv) {
    const doc = execDoc(C, o);
    const before = doc ? ORD.bound(o, doc) : null;
    const after = ORD.bound(o, pv.doc);
    const setName = (id) => { const x = (pv.doc.stageGateSets || []).find((y) => y && y.id === id); return x ? x.name || 'a workstream' : 'a workstream'; };
    const tileWhere = (t, b) => { const lane = (b.swimlanes || []).find((l) => l.id === t.lane), col = (b.columns || []).find((c) => c.id === t.col); return (b.name || 'the board') + ' › ' + (lane ? lane.name : 'no swimlane') + ', in ' + (col ? col.name : 'the backlog'); };
    const hostOf = (bd) => { const h = bd.kpis.length ? bd.gates.find((g) => g.id === bd.kpis[0].hostId) : null; return h ? (h.orderStepId ? ((o.steps || []).find((s) => s.id === h.orderStepId) || {}).name || h.name : h.name) : ''; };
    if (!before) {
      if (!after) return 'Nothing is made: no gates and no tile.';
      const parts = [];
      if (after.gates.length) parts.push(F.plural(after.gates.length, 'gate') + ' in ' + F.list(K.uniq(after.gates.map((g) => setName(g.setId)))) + (after.kpis.length ? ', with ' + F.plural(after.kpis.length, 'target') + ' on ' + hostOf(after) : ''));
      if (after.tile) parts.push('a tile in ' + tileWhere(after.tile, after.board));
      return 'Makes ' + F.list(parts) + '.';
    }
    const parts = [];
    const reads = (doc.kpiUpdates || []).filter((u) => u && before.kpis.some((k) => k.id === u.kpiId)).length;
    const was = {}; before.gates.forEach((g) => { was[g.id] = g.setId; });
    if (pv.moved) {
      const to = after ? K.uniq(after.gates.filter((g) => was[g.id] && was[g.id] !== g.setId).map((g) => setName(g.setId))) : [];
      const tk = before.kpis.length && !pv.rehosted && !pv.readings ? ', ' + F.plural(before.kpis.length, 'target') + (reads ? ' and ' + F.plural(reads, 'reading') : '') : '';
      parts.push(F.plural(pv.moved, 'gate') + (pv.moved === 1 ? ' moves' : ' move') + ' into ' + F.list(to) + ', with ' + (pv.moved === 1 ? 'its date' : 'their dates') + tk);
    }
    if (pv.rehosted && after) parts.push('its ' + F.plural(before.kpis.length, 'target') + (reads ? ' and their ' + F.plural(reads, 'reading') : '') + ' move to ' + hostOf(after));
    if (pv.removed) parts.push(F.plural(pv.removed, 'gate') + (pv.removed === 1 ? ' goes' : ' go') + (pv.readings || (!after || !after.kpis.length) && before.kpis.length ? ', with ' + F.plural(before.kpis.length, 'target') + (pv.readings ? ' and ' + F.plural(pv.readings, 'reading') : '') : ''));
    if (pv.gateIds.length) parts.push(F.plural(pv.gateIds.length, 'gate') + ' made');
    if (pv.kpiIds.length) parts.push(F.plural(pv.kpiIds.length, 'target') + ' made');
    if (pv.repassed && !pv.rehosted && !pv.moved) parts.push('what passes its gates follows the rule');
    if (pv.emptied) parts.push(pv.emptied === 1 ? 'a workstream left empty is removed' : F.plural(pv.emptied, 'workstream') + ' left empty are removed');
    if (pv.tileMade && after && after.tile) parts.push((pv.tileMoved ? 'the tile moves to ' : 'a tile is made in ') + tileWhere(after.tile, after.board));
    else if (pv.tileRemoved) parts.push('the tile is removed');
    else if ((pv.restaged || pv.relaned) && after && after.tile) parts.push('the tile follows the rule’s ' + (pv.restaged && pv.relaned ? 'stages and lanes' : pv.restaged ? 'stages' : 'lanes') + ': ' + tileWhere(after.tile, after.board));
    return parts.length ? parts.map((x) => F.cap(x) + '.').join(' ') : 'Nothing changes.';
  }

  /* -------- a rule as the sheets edit it */
  function ruleDraft(C, objId, rule, start) {
    const sets = sharedSets(C, objId);
    let setId = rule.shared.setId && sets.some((x) => x.id === rule.shared.setId) ? rule.shared.setId : '';
    if (!setId) { const x = sets.find((y) => String(y.name || '').trim().toLowerCase() === String(rule.shared.name || '').trim().toLowerCase()); setId = x ? x.id : '__new'; }
    const bs = boardsOfObj(C, objId);
    const b = bs.find((x) => x.id === rule.tile.boardId) || bs[0] || null;
    return {
      start: start || rule.start, layout: rule.layout, setId: setId, setName: setId === '__new' ? rule.shared.name : '', per: rule.shared.per,
      gates: Object.assign({}, rule.gates), targetsAt: rule.targetsAt || '',
      tileOn: !!rule.tile.on, boardId: b ? b.id : '', lanes: rule.tile.lanes, laneId: rule.tile.laneId || '', stages: Object.assign({}, rule.tile.stages)
    };
  }
  function draftRule(C, objId, d) {
    const sets = sharedSets(C, objId);
    const pick = d.setId && d.setId !== '__new' ? sets.find((x) => x.id === d.setId) : null;
    const gates = {};
    Object.keys(d.gates || {}).forEach((k) => { if (d.gates[k] === false) gates[k] = false; });
    const stages = {};
    Object.keys(d.stages || {}).forEach((k) => { if (d.stages[k]) stages[k] = d.stages[k]; });
    return {
      start: d.start === 'arrive' ? 'arrive' : 'agree', layout: ORD.LAYOUTS.indexOf(d.layout) >= 0 ? d.layout : 'own',
      shared: { setId: pick ? pick.id : null, name: pick ? pick.name || '' : String(d.setName || '').trim(), per: d.per === 'step' ? 'step' : 'order' },
      gates: gates, targetsAt: d.targetsAt || null,
      tile: { on: !!d.tileOn, boardId: d.boardId || null, lanes: d.lanes === 'customer' ? 'customer' : 'one', laneId: d.lanes === 'customer' ? null : d.laneId || null, stages: stages }
    };
  }
  function draftErr(d) {
    if (d.layout === 'shared' && (!d.setId || d.setId === '__new') && !String(d.setName || '').trim()) return 'Name the new workstream.';
    return '';
  }
  /* the step whose gate carries the requirements, as the draft stands (as ORD.trackPlan picks it) */
  function carrierOf(steps, d) {
    if (d.layout === 'none') return null;
    const one = d.layout === 'shared' && d.per !== 'step';
    const gs = ORD.gateSteps(steps).filter((s) => (one ? s.done === 'shipped' : d.gates[s.id] !== false));
    if (!gs.length) return null;
    if (one) return gs[gs.length - 1].id;
    const ai = gs.findIndex((s) => s.done === 'answer');
    const c = gs.find((s) => s.id === d.targetsAt) || gs.find((s, i) => s.done === 'manual' && i > ai) || gs.find((s) => s.done === 'shipped') || gs[gs.length - 1];
    return c.id;
  }
  /* the choices (part-rule.html): layouts, the shared workstream, the steps' gates, targets and stages, the tile.
     pre: the draft path they live under ('' for one order, 'r.<process>.' for the rule sheet) */
  function optsVM(C, objId, steps, d, pre, o) {
    const ro = !!(o ? false : !canRule(C, objId));
    const set = (k, val) => C.setDraftPath(pre + k, val);
    const val = (e) => (e && e.target ? e.target.value : e);
    const bs = boardsOfObj(C, objId);
    const b = bs.find((x) => x.id === d.boardId) || null;
    const cols = (b && b.columns) || [], lanes = (b && b.swimlanes) || [];
    const sets = sharedSets(C, objId);
    const one = d.layout === 'shared' && d.per !== 'step';
    const gsIds = ORD.gateSteps(steps).map((s) => s.id);
    const carrier = carrierOf(steps, d);
    const ticked = steps.filter((s) => gsIds.indexOf(s.id) >= 0 && d.gates[s.id] !== false);
    const shName = d.setId && d.setId !== '__new' ? ((sets.find((x) => x.id === d.setId) || {}).name || 'the workstream') : String(d.setName || '').trim() || 'a new workstream';
    const lay = (k, label, desc) => ({ k: 'lay-' + k, label: label, desc: desc, cls: 'ord-opt' + (d.layout === k ? ' on' : ''), on: d.layout === k ? 'true' : 'false', pick: () => set('layout', k) });
    const carrierName = carrier ? (steps.find((s) => s.id === carrier) || {}).name : '';
    let effect = '';
    if (d.layout === 'own') effect = (o ? 'A workstream named ' + ORD.orderName(o) : 'A workstream named for each order') + ', with ' + F.plural(ticked.length, 'gate') + (ticked.length ? ': ' + F.list(ticked.map((s) => s.name)) : '') + '.';
    else if (d.layout === 'step') {
      const have = ticked.filter((s) => (execOfObj(C, objId) ? execOfObj(C, objId).stageGateSets || [] : []).some((x) => x && x.objectiveId === objId && x.orderStepSet === s.id));
      effect = (have.length === ticked.length && ticked.length ? 'Uses ' : 'Makes ' + F.plural(ticked.length - have.length, 'workstream') + ' with the first order, one for each step ticked below: ') + F.list(ticked.map((s) => 'Orders · ' + s.name)) + '. Each order adds a gate to each.';
    } else if (one) effect = 'Each order adds one gate to ' + shName + ', named for the order and dated by its ship date. It passes when the order ships, with the requirements as its targets.';
    else if (d.layout === 'shared') effect = 'Each order adds ' + F.plural(ticked.length, 'gate') + ' to ' + shName + ', one for each step ticked below.';
    else effect = d.tileOn ? 'No gates: the order has a tile, and stays on the Orders tab.' : 'No gates and no tile: the order stays on the Orders tab.';
    const opt = (x, nm) => ({ v: x.id, label: x.name || nm });
    const rows = steps.map((s, i) => {
      const isGate = gsIds.indexOf(s.id) >= 0;
      const gateOn = isGate && d.layout !== 'none' && (one ? s.done === 'shipped' : d.gates[s.id] !== false);
      return {
        k: 'rs-' + s.id, n: String(i + 1), name: s.name, cls: 'ord-mr' + (s.team !== 'tech' ? ' off' : ''),
        isSales: s.team !== 'tech', isGate: isGate, gateOn: gateOn, gateDis: ro || d.layout === 'none' || one,
        gateAria: 'A gate for ' + s.name, onGate: (e) => set('gates.' + s.id, !!(e && e.target ? e.target.checked : d.gates[s.id] === false)),
        canTarget: isGate && gateOn, tOn: carrier === s.id, tDis: ro || one, tAria: 'The requirements as targets on ' + s.name, onTarget: () => set('targetsAt', s.id),
        tWord: carrier === s.id ? (o ? F.plural(ORD.reqTargets(o).length, 'target') : 'The requirements') : '',
        hasStage: !!b && d.tileOn, stageV: d.stages[s.id] || '', stageOpts: [{ v: '', label: '—' }].concat(cols.map((c) => opt(c, 'Stage'))), stageAria: 'Tile stage while at ' + s.name,
        onStage: (e) => set('stages.' + s.id, val(e) || ''), noStage: !b || !d.tileOn
      };
    });
    return {
      ro: ro,
      layouts: [
        lay('own', 'Its own workstream', o ? 'A workstream named for the order, with a gate for each step ticked below.' : 'A workstream named for each order, with a gate for each step ticked below. For a few large orders.'),
        lay('step', 'A workstream per step', 'One workstream for each step ticked below, and every order adds a gate to each: what is due at each step, in turn.'),
        lay('shared', 'One shared workstream', 'A workstream you pick or name. Each order adds one gate, passing when it ships, or a gate per step.'),
        lay('none', 'No gates', 'The order stays on the Orders tab, with a tile if ticked below. Key results can still read it.')
      ],
      isShared: d.layout === 'shared',
      setOpts: sets.map((x) => opt(x, 'Workstream')).concat([{ v: '__new', label: 'A new workstream…' }]), setV: d.setId || '__new', onSet: (e) => set('setId', val(e)),
      isNewSet: d.layout === 'shared' && (!d.setId || d.setId === '__new'), setName: d.setName || '', onSetName: (e) => set('setName', val(e)),
      perSegs: [['order', 'One gate per order'], ['step', 'A gate per step']].map((x) => ({ k: 'per-' + x[0], label: x[1], on: (d.per === 'step' ? 'step' : 'order') === x[0] ? 'true' : 'false', pick: () => set('per', x[0]) })),
      effect: effect,
      rows: rows,
      targetsHint: d.layout === 'none' ? 'No gates, so the requirements become no targets.' : one ? 'The one gate carries the requirements as its targets.' : carrier ? 'The requirements become targets on the gate of the step picked under Targets: here ' + carrierName + '.' : 'Tick a step to give it a gate.',
      hasBoards: bs.length > 0, noBoards: !bs.length, noBoardText: 'This objective has no kanban board yet. Add one on the Kanban tab to keep a tile for each order.',
      tileOn: !!d.tileOn && bs.length > 0, onTile: (e) => { const on = !!(e && e.target ? e.target.checked : !d.tileOn); set('tileOn', on); if (on && !d.boardId && bs[0]) set('boardId', bs[0].id); },
      boardOpts: bs.map((x) => opt(x, 'Board')), boardV: d.boardId || '', onBoard: (e) => { set('boardId', val(e)); set('laneId', ''); set('stages', {}); },
      laneSegs: [['one', 'One lane'], ['customer', 'A lane per customer']].map((x) => ({ k: 'ln-' + x[0], label: x[1], on: (d.lanes === 'customer' ? 'customer' : 'one') === x[0] ? 'true' : 'false', pick: () => set('lanes', x[0]) })),
      isOneLane: d.lanes !== 'customer', laneOpts: [{ v: '', label: 'Customer orders, or the first' }].concat(lanes.map((l) => opt(l, 'Swimlane'))), laneV: d.laneId || '', onLane: (e) => set('laneId', val(e)),
      tileHint: 'Its stage follows its step, as set above: moving the tile into the next step’s stage marks the step it leaves. A step with no stage leaves the tile where it is.'
    };
  }

  /* -------- the rule sheet (board 3.2): from the Orders tab */
  /* pids: the processes whose rule is being edited, when it opens afresh (kit/core.js rebaseSheets) */
  function openRule(C, objId, pids) {
    const doc = docOf(C);
    if (!doc) return;
    const procs = ORD.processList(doc);
    const used = procs.find((p) => ordersOf(C, objId).some((o) => o.processId === p.id && !ORD.isClosed(o) && !o.cancelled)) || procs[0];
    if (!used) { C.toast('There is no order process yet. Sales sets them in Settings.', 'info'); return; }
    const r = {};
    procs.filter((p) => p.id === used.id || (pids || []).indexOf(p.id) >= 0).forEach((p) => { r[p.id] = ruleDraft(C, objId, ORD.normRule(ORD.savedRule(doc, objId, p.id), p.steps)); });
    pushOr(C, 'ord.rule', { objId: objId }, { procId: used.id, r: r }, (X) => openRule(X, objId, Object.keys((X.sheet().d || {}).r || {})));
  }
  function ruleVM(C, s) {
    const doc = docOf(C);
    const objId = s.data.objId;
    const ob = objOf(C, objId);
    if (!doc || !ob) return { gone: true, hasBody: false, closeLabel: 'Close', title: 'Order tracking', sub: 'The orders aren’t loaded yet.' };
    const d = s.d || {};
    const procs = ORD.processList(doc);
    const p = procs.find((x) => x.id === d.procId) || procs[0];
    if (!p) return { gone: true, hasBody: false, closeLabel: 'Close', title: 'Order tracking', sub: 'There is no order process yet.' };
    const dr = (d.r && d.r[p.id]) || ruleDraft(C, objId, ORD.normRule(ORD.savedRule(doc, objId, p.id), p.steps));
    const canEdit = canRule(C, objId);
    const open = ordersOf(C, objId).filter((o) => !ORD.isClosed(o) && !o.cancelled);
    const pick = (x) => () => {
      if (!(d.r && d.r[x.id])) C.draftMore('r.' + x.id, ruleDraft(C, objId, ORD.normRule(ORD.savedRule(doc, objId, x.id), x.steps)));
      C.setDraft({ procId: x.id });
    };
    /* open orders of this process the rule, as drafted, would track another way */
    const rule = ORD.normRule(draftRule(C, objId, dr), p.steps);
    const mine = open.filter((o) => o.processId === p.id);
    const other = mine.filter((o) => { const ed = execDoc(C, o); return ed && ORD.bound(o, ed) && !(o.tracking && o.tracking.custom) && !ORD.previewTracking(o, ed, rule, trackOpts(C, o)).same; });
    const saved = ORD.savedRule(doc, objId, p.id);
    return {
      gone: false, hasBody: true, ro: !canEdit, canEdit: canEdit, closeLabel: canEdit ? 'Cancel' : 'Close',
      title: 'Order tracking', sub: (ob.statement || ob.id) + ' · how the orders it delivers are tracked in Execution. Any one order can be changed on its own.',
      procSegs: procs.map((x) => ({ k: 'rp-' + x.id, label: x.name + ' · ' + open.filter((o) => o.processId === x.id).length + ' open', on: x.id === p.id ? 'true' : 'false', pick: pick(x) })),
      startSegs: [['agree', 'When technical agrees', 'The gates and targets come from what is agreed.'], ['arrive', 'As soon as the order arrives', 'The tile shows the order while it is reviewed. Technical’s answer updates the gates and targets.']].map((x) => ({ k: 'st-' + x[0], label: x[1], on: (dr.start === 'arrive' ? 'arrive' : 'agree') === x[0] ? 'true' : 'false', pick: () => C.setDraftPath('r.' + p.id + '.start', x[0]) })),
      startHint: dr.start === 'arrive' ? 'The tile shows the order while it is reviewed. Technical’s answer updates the gates and targets.' : 'The gates and targets come from what is agreed. An order whose agreement is skipped (catalog items only, where the process allows) starts when it arrives.',
      startNote: 'Orders added in Sales are tracked the next time someone works in Execution or My Projects.',
      o: optsVM(C, objId, p.steps || [], dr, 'r.' + p.id + '.', null),
      hasOther: other.length > 0,
      other: other.length ? F.list(other.map((o) => ORD.label(o))) + (other.length === 1 ? ' is' : ' are') + ' tracked another way. Saving never moves an order by itself: the Orders tab then offers to move ' + (other.length === 1 ? 'it' : 'them') + '.' : '',
      savedText: saved ? 'Saved by ' + F.name(saved.changedBy) + (saved.changedAt != null ? ', ' + F.stamp(saved.changedAt) : '') + '.' : 'No rule saved yet: orders get their own workstream and a tile when technical agrees.',
      who: 'The objective’s owners and its division’s leaders change the rule; the CTO and CEO anywhere. Sales sees how each order is tracked.',
      save: () => saveRule(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveRule(C, s) {
    const objId = s.data.objId;
    if (!canRule(C, objId)) { C.toast('Only the objective’s owners and its division’s leaders change its rule.', 'info'); return; }
    const doc = docOf(C);
    const d = s.d || {};
    const r = d.r || {};
    const changed = [];
    for (const pid of Object.keys(r)) {
      const p = doc && doc.processes ? doc.processes[pid] : null;
      if (!p) continue;
      const e = draftErr(r[pid]);
      if (e) { C.setDraft({ procId: pid }); C.sheetErr(e); return; }
      const raw = draftRule(C, objId, r[pid]);
      const was = ORD.savedRule(doc, objId, pid);
      if (was && JSON.stringify(ORD.normRule(was, p.steps)) === JSON.stringify(ORD.normRule(raw, p.steps))) continue;
      changed.push([pid, raw, p.name]);
    }
    if (!changed.length) { C.closeSheet(); return; }
    if (!act(C)) return;
    const who = me(C), now = C.now();
    const ok = C.mutate((D) => {
      const od = D.orders;
      if (!od) return false;
      od.tracking = od.tracking && typeof od.tracking === 'object' ? od.tracking : {};
      od.tracking[objId] = od.tracking[objId] && typeof od.tracking[objId] === 'object' ? od.tracking[objId] : {};
      changed.forEach((c) => { od.tracking[objId][c[0]] = Object.assign(c[1], { changedAt: now, changedBy: who }); });
    }, { msg: 'Rule saved for ' + F.list(changed.map((c) => c[2])) + '. New orders follow it; open ones stay as they are.' });
    if (ok) C.closeSheet();
  }

  /* -------- Custom tracking, on one order (board 3.1) */
  function openCustom(C, id) {
    const o = byId(C, id);
    if (!o) return;
    const own = o.tracking && o.tracking.custom && o.tracking.rule ? Object.assign(ORD.normRule(o.tracking.rule, o.steps), { source: 'custom' }) : ruleOf(C, o);
    const bd = boundOf(C, o);
    pushOr(C, 'ord.custom', { id: id }, ruleDraft(C, o.deliveringObjectiveId, own, bd || startsNow(C, o, own) ? 'now' : 'agree'), (X) => openCustom(X, id));
  }
  function customVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, hasBody: false, title: 'Custom tracking', sub: 'This order no longer exists.' };
    const d = s.d || {};
    const objId = o.deliveringObjectiveId;
    const bd = boundOf(C, o);
    const ed = execDoc(C, o);
    const rule = ORD.normRule(draftRule(C, objId, d), o.steps);
    const now = !!bd || d.start === 'now';
    const pv = ed && now ? ORD.previewTracking(o, ed, rule, trackOpts(C, o)) : null;
    const objRule = ORD.savedRule(docOf(C), objId, o.processId);
    const pname = o.processName || (procOf(C, o.processId) || {}).name || 'its process';
    return {
      gone: false, hasBody: true,
      title: 'Custom tracking: ' + ORD.label(o), sub: (o.customer || '') + ' · ' + pname,
      ruleText: (objRule ? 'This objective’s rule for ' + pname + ': ' : 'No rule yet for ' + pname + ': ') + lowFirst(ruleWords(C, objId, ORD.normRule(objRule, o.steps))) + '. These choices are for ' + ORD.label(o) + ' only.',
      o: optsVM(C, objId, o.steps || [], d, '', o),
      hasStart: !bd, startSegs: [['now', 'Now'], ['agree', 'When technical agrees']].map((x) => ({ k: 'cs-' + x[0], label: x[1], on: (d.start === 'now' ? 'now' : 'agree') === x[0] ? 'true' : 'false', pick: () => C.setDraft({ start: x[0] }) })),
      startHint: d.start === 'now' ? (trackableNow(viewOf(C, o)) ? 'Now, from what is agreed.' : 'Now: the targets come from what Sales asked. Technical’s answer updates them to what is agreed.') : 'Saved now, made when technical agrees.',
      effect: pv ? trackChangeWords(C, o, pv) : 'Nothing is made until technical agrees.',
      foot: 'For ' + ORD.label(o) + ' only.',
      okLabel: bd ? (pv && pv.same ? 'Save' : 'Change ' + ORD.label(o) + '’s tracking') : now ? 'Track ' + ORD.label(o) + ' this way' : 'Save for ' + ORD.label(o),
      save: () => saveCustom(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveCustom(C, s) {
    const o = byId(C, s.data.id);
    if (!o || !canTrack(C, o)) return;
    const d = s.d || {};
    const e = draftErr(d);
    if (e) { C.sheetErr(e); return; }
    const objId = o.deliveringObjectiveId;
    const key = execKey(C, objId);
    const bd0 = boundOf(C, o);
    const raw = draftRule(C, objId, d);
    raw.start = !bd0 && d.start !== 'now' ? 'agree' : 'arrive';
    let made = null;
    const drops = !!bd0 && takesAway(C, o, ORD.normRule(raw, o.steps));
    const ok = change(C, o.id, (oo, x) => {
      const ed = C.D.docs[key];
      if (!ed) return false;
      oo.tracking = Object.assign({}, oo.tracking || {}, { custom: true, rule: raw });
      if (bd0 || d.start === 'now') {
        made = ORD.applyTracking(oo, ed, ORD.normRule(raw, oo.steps), trackOpts(C, oo));
        if (oo.tracking.madeOn == null) Object.assign(oo.tracking, { madeOn: x.today, madeAt: x.now, madeBy: x.who });
        log(oo, x, 'Custom tracking: ' + lowFirst(ruleWords(C, objId, ORD.normRule(raw, oo.steps))) + '. ' + (bd0 ? madeLog(made) : madeWords(made).trim() || 'Nothing made in Execution.'));
      } else log(oo, x, 'Custom tracking: ' + lowFirst(ruleWords(C, objId, ORD.normRule(raw, oo.steps))));
    }, trackSay(drops, [o], () => (made ? ORD.label(o) + ' is tracked its own way.' + (bd0 ? ' ' + madeLog(made) : madeWords(made)) : 'Saved for ' + ORD.label(o) + ': it is tracked this way when technical agrees.')));
    if (ok) C.closeSheet();
  }
  /* would this rule take gates or the tile of an order away? Then Undo brings them back, with their targets and readings */
  function takesAway(C, o, rule) { const ed = execDoc(C, o), pv = ed ? ORD.previewTracking(o, ed, rule, trackOpts(C, o)) : null; return !!pv && !!(pv.removed || pv.tileRemoved); }
  function trackSay(drops, os, msg) { return { msg: msg, undo: drops ? { back: (os.length === 1 ? ORD.label(os[0]) + ' is' : F.plural(os.length, 'order') + ' are') + ' tracked as before, with what was removed.', item: 'order:' + os[0].id } : null }; }
  function madeLog(m) {
    const parts = [];
    if (m.gateIds.length) parts.push(F.plural(m.gateIds.length, 'gate') + ' made');
    if (m.moved) parts.push(F.plural(m.moved, 'gate') + ' moved');
    if (m.removed) parts.push(F.plural(m.removed, 'gate') + ' removed');
    if (m.kpiIds.length) parts.push(F.plural(m.kpiIds.length, 'target') + ' made');
    if (m.rehosted) parts.push(F.plural(m.rehosted, 'target') + ' moved');
    if (m.tileMade && !m.tileMoved) parts.push('a tile made');
    if (m.tileMoved) parts.push('the tile moved');
    if (m.tileRemoved) parts.push('the tile removed');
    return parts.length ? F.cap(F.list(parts)) + '.' : 'Nothing changed.';
  }
  /* the tick box, on the order or the answer: ticked opens the choices; unticked goes back to the rule (asking first
     when that moves something) */
  function toggleCustom(C, id, on) {
    const o = byId(C, id);
    if (!o) return;
    if (on) { openCustom(C, id); return; }
    const ed = execDoc(C, o);
    const bd = ed ? ORD.bound(o, ed) : null;
    if (bd) {
      const rule = ORD.ruleFor(docOf(C), Object.assign({}, o, { tracking: null }));
      if (!ORD.previewTracking(o, ed, rule, trackOpts(C, o)).same) { openAlign(C, [id], true); return; }
    }
    change(C, id, (oo, x) => { if (!oo.tracking || !oo.tracking.custom) return false; oo.tracking = Object.assign({}, oo.tracking, { custom: false }); delete oo.tracking.rule; log(oo, x, 'Back to the rule for its tracking'); }, ORD.label(o) + ' follows the rule again.');
  }
  /* track it now, by its rule (or make again what was deleted by hand) */
  function trackNow(C, id) {
    const o = byId(C, id);
    if (!o || !canTrack(C, o)) return;
    const key = execKey(C, o.deliveringObjectiveId);
    let made = null, fresh = false;
    const drops = !!boundOf(C, o) && takesAway(C, o, ORD.ruleFor(docOf(C), o));
    change(C, o.id, (oo, x) => {
      const ed = C.D.docs[key];
      if (!ed) return false;
      fresh = !ORD.bound(oo, ed);
      made = ORD.applyTracking(oo, ed, ORD.ruleFor(x.doc, oo), trackOpts(C, oo));
      oo.tracking = Object.assign({}, oo.tracking || {});
      if (oo.tracking.madeOn == null) Object.assign(oo.tracking, { madeOn: x.today, madeAt: x.now, madeBy: x.who });
      log(oo, x, fresh ? (madeWords(made).trim() || 'Nothing made in Execution.') : 'Added in Execution what its tracking lacked. ' + madeLog(made));
    }, trackSay(drops, [o], () => ORD.label(o) + ':' + (fresh ? madeWords(made) || ' nothing made.' : ' ' + lowFirst(madeLog(made)))));
  }

  /* -------- bring orders in line with their rule: from the Orders tab, or one order (board 3.1) */
  function openAlign(C, ids, uncustom) { pushOr(C, 'ord.align', { ids: ids.slice(), uncustom: !!uncustom }, { pick: ids.reduce((m, id) => { m[id] = true; return m; }, {}) }); }
  function alignRule(C, o, uncustom) { return ORD.ruleFor(docOf(C), uncustom ? Object.assign({}, o, { tracking: null }) : o); }
  function alignVM(C, s) {
    const d = s.d || {};
    const uncustom = !!s.data.uncustom;
    const list = (s.data.ids || []).map((id) => byId(C, id)).filter((o) => o && execDoc(C, o));
    if (!list.length) return { gone: true, hasBody: false, title: 'Tracking', sub: 'These orders no longer need it.' };
    const one = list.length === 1;
    const o0 = list[0];
    const rows = list.map((o) => {
      const pv = ORD.previewTracking(o, execDoc(C, o), alignRule(C, o, uncustom), trackOpts(C, o));
      return { k: 'al-' + o.id, title: ORD.label(o) + ' · ' + (o.customer || 'No customer'), words: trackChangeWords(C, o, pv), on: d.pick && d.pick[o.id] === false ? false : true,
        onPick: (e) => C.setDraftPath('pick.' + o.id, !!(e && e.target ? e.target.checked : !(d.pick && d.pick[o.id] !== false))), aria: 'Bring ' + ORD.label(o) + ' in line' };
    });
    const n = rows.filter((r) => r.on).length;
    const rw = lowFirst(ruleWords(C, o0.deliveringObjectiveId, alignRule(C, o0, uncustom)));
    return {
      gone: false, hasBody: true, one: one, many: !one,
      title: uncustom ? 'Back to the rule: ' + ORD.label(o0) : one ? 'Move ' + ORD.label(o0) + ' to the rule?' : 'Bring orders in line with the rule',
      sub: 'The rule: ' + rw + '.',
      rows: rows,
      body: one ? rows[0].words : '',
      note: 'Gates keep their dates, targets and readings wherever they move. Their steps and dates on the order don’t change.',
      okLabel: one ? (uncustom ? 'Follow the rule' : 'Move the gates') : 'Bring ' + F.plural(n, 'order') + ' in line',
      save: () => saveAlign(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveAlign(C, s) {
    const d = s.d || {};
    const uncustom = !!s.data.uncustom;
    const ids = (s.data.ids || []).filter((id) => !(d.pick && d.pick[id] === false));
    if (!ids.length) { C.sheetErr('Tick an order to bring it in line.'); return; }
    if (!act(C)) return;
    const who = me(C), now = C.now(), today = C.D.today, os = ids.map((id) => byId(C, id)).filter(Boolean);
    const drops = os.some((o) => takesAway(C, o, alignRule(C, o, uncustom)));
    let n = 0;
    const ok = C.mutate((D) => {
      const od = D.orders;
      ids.forEach((id) => {
        const oo = od && od.orders ? od.orders[id] : null;
        if (!oo) return;
        const ed = openDoc(C, oo, D.docs);
        if (!ed) return;
        if (uncustom) { oo.tracking = Object.assign({}, oo.tracking || {}, { custom: false }); delete oo.tracking.rule; }
        const m = ORD.applyTracking(oo, ed, ORD.ruleFor(od, oo), trackOpts(C, oo));
        oo.tracking = Object.assign({}, oo.tracking || {});
        if (oo.tracking.madeOn == null) Object.assign(oo.tracking, { madeOn: today, madeAt: now, madeBy: who });
        oo.history = (oo.history || []).concat([{ id: ORD.newId('h'), at: now, by: who, what: (uncustom ? 'Back to the rule for its tracking. ' : 'Tracking brought in line with the rule. ') + madeLog(m) }]);
        oo.changedAt = now; oo.changedBy = who;
        n++;
      });
      if (!n) return false;
    }, trackSay(drops, os, () => (n === 1 ? (uncustom ? 'It follows the rule again.' : 'Moved to the rule.') : F.plural(n, 'order') + ' brought in line with the rule.')));
    if (ok) C.closeSheet();
  }

  /* -------- orders that start while nobody tracks them: made by their rule in the next change made here (Sales
     can't write Execution's documents). Only a saved rule or Custom tracking does this, and only once per order */
  function catchUp(C) {
    const doc = docOf(C);
    if (!doc || C.isRo()) return [];
    const out = [];
    ORD.orderList(doc).forEach((o) => {
      if (o.cancelled || (o.tracking && o.tracking.madeOn != null)) return;
      const ed = openDoc(C, o);
      if (!ed || ORD.bound(o, ed)) return;
      const rule = ORD.ruleFor(doc, o);
      if (rule.source === 'default' || !makesAny(rule)) return;
      if (rule.source === 'rule' && rule.changedAt != null && (o.createdAt || 0) < rule.changedAt) return;   // from before the rule: the Orders tab offers it
      const v = ORD.view(o, env(C));
      if (v.closed || !(rule.start === 'arrive' || trackableNow(v))) return;
      const m = ORD.applyTracking(o, ed, rule, trackOpts(C, o));
      o.tracking = Object.assign({}, o.tracking || {}, { madeOn: C.D.today, madeAt: C.now(), madeBy: me(C) });
      o.history = (o.history || []).concat([{ id: ORD.newId('h'), at: C.now(), by: me(C), what: (madeWords(m).trim() || 'Nothing made in Execution.').replace(/\.$/, '') + (rule.source === 'custom' ? ', its own way.' : ', by the rule.') }]);
      out.push(o);
    });
    return out;
  }

  /* -------- the Orders tab in Execution: how its orders are tracked, and the open ones that aren't (board 3.1) */
  function stripVM(C, objId, vs) {
    const doc = docOf(C);
    if (!doc || !execOfObj(C, objId)) return null;
    const procs = ORD.processList(doc);
    const saved = procs.filter((p) => ORD.savedRule(doc, objId, p.id));
    const used = procs.filter((p) => ORD.savedRule(doc, objId, p.id) || vs.some((v) => v.o.processId === p.id));
    const text = saved.length
      ? (used.length ? used : saved).map((p) => p.name + ': ' + lowFirst(ruleWords(C, objId, ORD.normRule(ORD.savedRule(doc, objId, p.id), p.steps))) + '.').join(' ')
      : 'No rule yet: each order gets ' + lowFirst(ruleWords(C, objId, ORD.normRule(null, []))) + '.';
    const todo = vs.filter((v) => { if (v.closed || v.cancelled) return false; const t = trackState(C, v.o); return (t.differs && t.source === 'rule') || t.due; });
    const can = canRule(C, objId);
    const w = !!openDoc(C, { deliveringObjectiveId: objId }) && !C.isRo() && signedIn(C);
    return {
      text: text,
      canEdit: can, editLabel: saved.length ? 'Edit rule' : 'Set a rule', edit: () => openRule(C, objId),
      canSee: !can && saved.length > 0, see: () => openRule(C, objId),
      hasTodo: w && todo.length > 0,
      todo: (todo.length === 1 ? ORD.label(todo[0].o) + ' isn’t' : F.plural(todo.length, 'open order') + ' aren’t') + ' tracked as the rule says.',
      review: () => openAlign(C, todo.map((v) => v.o.id))
    };
  }

  /* -------- an order's tracking, on the order (board 3.1) */
  function orderTrackVM(C, o, v, R) {
    const t = trackState(C, o);
    const exec = APP === 'exec' || APP === 'mine' || APP === 'orders';
    const can = R.tech && canTrack(C, o) && !v.cancelled && !v.closed;
    const custom = !!(o.tracking && o.tracking.custom);
    /* no objective delivers it (November 18): nothing tracks it in Execution until one does */
    if (!objOf(C, o.deliveringObjectiveId)) {
      return { ruleText: 'No Execution objective delivers it, so it isn’t tracked there.' + (R.sales && !v.cancelled && !v.closed && APP === 'orders' ? ' Pick one in Change order to hand it over.' : ''),
        canCustom: false, custom: false, onCustom: null, customHint: '', bound: false, unbound: true, rows: [], hasRows: false, state: '', hasState: false, acts: [], hasActs: false };
    }
    const out = { ruleText: ruleLine(C, o), canCustom: can, custom: custom, onCustom: (e) => toggleCustom(C, o.id, !!(e && e.target ? e.target.checked : !custom)),
      customHint: 'Ticked, the choices are for ' + ORD.label(o) + ' only, starting from the rule’s. Unticked, it follows the rule again.' };
    if (!exec || !t.loaded) {
      /* Sales (or Execution's document not loaded): what the order itself records */
      const st = o.tracking && o.tracking.madeOn != null ? 'Tracked in Execution since ' + dW(C, o.tracking.madeOn) + '.' : t.loaded && t.bound ? 'Tracked in Execution.' : t.loaded ? 'Not tracked in Execution yet.' : '';
      return Object.assign(out, { bound: !!t.bound, unbound: !t.bound, hasRows: false, rows: [], state: st, hasState: !!st, acts: [], hasActs: false });
    }
    const bd = t.bd;
    const rows = [];
    if (bd) {
      const doc = execDoc(C, o);
      const sets = (doc.stageGateSets || []);
      const kOn = (g) => bd.kpis.filter((k) => k.hostType === 'stageGate' && k.hostId === g.id).length;
      const gl = bd.gates.map((g) => {
        const set = sets.find((x) => x && x.id === g.setId) || {};
        const stepName = ((o.steps || []).find((x) => x.id === g.orderStepId) || {}).name || g.name;
        const where = set.orderId === o.id ? g.name : set.orderStepSet ? set.name : (set.name || 'A workstream') + (bd.gates.length > 1 ? ' · ' + stepName : '');
        const n = kOn(g);
        return { k: 'tkg-' + g.id, text: where + ': ' + (g.actualDate != null ? 'passed ' + dW(C, g.actualDate) : dW(C, g.plannedDate) + (n ? ', ' + F.plural(n, 'target') : '')) };
      });
      if (gl.length) rows.push({ k: 'tk-gates', label: 'Gates', lines: gl });
      if (bd.tile) {
        const lane = (bd.board.swimlanes || []).find((l) => l.id === bd.tile.lane), col = (bd.board.columns || []).find((c) => c.id === bd.tile.col);
        rows.push({ k: 'tk-tile', label: 'Tile', lines: [{ k: 'tkt', text: (bd.board.name || 'A board') + ' › ' + (lane ? lane.name : 'no swimlane') + ', ' + (col ? 'in ' + col.name : 'in the backlog') }] });
      }
    }
    if (o.tracking && o.tracking.madeOn != null) rows.push({ k: 'tk-made', label: 'Made', lines: [{ k: 'tkm', text: wkDay(C, o.tracking.madeOn) + (o.tracking.madeBy ? ', by ' + F.first(o.tracking.madeBy) : '') }] });
    const acts = [];
    const a = (k, label, fn, cls) => acts.push({ k: k, label: label, go: fn, cls: cls || 'btn xs' });
    if (can && !bd && makesAny(t.rule) && startsNow(C, o, t.rule)) a('tk-now', t.made ? 'Track it again' : 'Track it now', () => trackNow(C, o.id), 'btn xs pri');
    if (can && bd && t.differs && !custom) a('tk-move', 'Move it to the rule', () => openAlign(C, [o.id]), 'btn xs pri');
    if (can && bd && t.missing) a('tk-again', t.pv.tileMade && !t.pv.gateIds.length && !t.pv.kpiIds.length ? 'Add its tile' : !t.pv.tileMade ? 'Make its gates again' : 'Make what’s missing', () => trackNow(C, o.id));
    if (can && custom) a('tk-custom', 'Change the custom tracking', () => openCustom(C, o.id), 'btn xs q');
    if (APP === 'exec' && bd && bd.gates.length) a('tk-sg', 'Open on Stage-gates', () => C.setState({ tab: 'gates', sheets: [], menu: '' }));
    if (APP === 'exec' && bd && bd.tile) a('tk-kb', 'Open on Kanban', () => C.setState({ tab: 'kanban', kb_sel: bd.board.id, sheets: [], menu: '' }));
    let state = '';
    if (!bd) state = t.made ? 'Its tile and gates were deleted by hand.' : !makesAny(t.rule) ? 'Not tracked: no gates and no tile.' : startsNow(C, o, t.rule) ? 'Not tracked yet.' : 'Not tracked yet: it is tracked when technical agrees.';
    else if (t.differs && !custom) state = 'Tracked another way than the rule' + (t.pv ? ': moving it to the rule means ' + lowFirst(trackChangeWords(C, o, t.pv)) : '.');
    return Object.assign(out, { bound: !!bd, unbound: !bd, rows: rows, hasRows: rows.length > 0, state: state, hasState: !!state, acts: acts, hasActs: acts.length > 0 });
  }

  /* -------- the answer's tracking (board 3.1): what the rule makes with this answer, and Custom tracking */
  function answerTrackVM(C, o, pv) {
    if (!canTrack(C, o) || boundOf(C, o)) return null;
    const rule = ruleOf(C, o);
    const objId = o.deliveringObjectiveId;
    const st = (o.steps || []).find((x) => x.done === 'answer');
    const appr = st ? ORD.approversOf(st, o, P(C), users(C)) : [];
    const specs = ORD.reqTargets(pv);
    const plan = ORD.trackPlan(pv, rule, P(C), users(C));
    const shName = sharedName(C, objId, rule);
    const dev = [].concat(...(pv.requirements || []).filter((q) => ORD.reqDeviates(pv, q)).map((q) => {
      const sz = sizesAgreed(pv, q);
      return sz ? sz.map((x) => String(q.name || '') + ' - ' + x.label + ' at ' + x.words.replace(/^[≥≤]\s*/, '')) : [String(q.name || '') + ' at ' + ORD.reqTarget(ORD.agreedReq(pv, q)).replace(/^[≥≤]\s*/, '')];
    }));
    const tw = specs.length ? F.plural(specs.length, 'target') + ' from the requirements' + (dev.length ? ', ' + F.list(dev) + ' as agreed' : '') : '';
    const gates = plan.map((t, n) => ({
      k: 'tg-' + t.stepId, n: String(n + 1),
      name: rule.layout === 'own' ? t.name : rule.layout === 'step' ? 'Orders · ' + t.name : shName + (rule.shared.per === 'step' ? ' · ' + t.name : ''),
      date: dW(C, t.planned),
      says: t.passes === 'answer' ? (!(appr.length && appr.indexOf(me(C)) < 0) ? 'passes with this answer' : 'passes when ' + appr.map(nameRole).join(' or ') + ' approves') + (t.targets && tw ? ', with ' + tw : '')
        : t.done ? 'passed: ' + (t.skipped ? 'skipped' : 'done ' + dW(C, t.on))
        : t.passes === 'targets' ? tw || 'no requirements: passes when marked done'
        : (t.passes === 'shipped' ? 'passes when shipments cover every line' : 'passes when marked done') + (t.targets && tw ? ', with ' + tw : '')
    }));
    const bs = boardsOfObj(C, objId);
    const b = rule.tile.on ? bs.find((x) => x.id === rule.tile.boardId) || bs[0] || null : null;
    let tile = '';
    if (b) {
      const col = (b.columns || []).find((c) => c.id === (ORD.stageNow(pv, rule.tile.stages, P(C), users(C)) || ORD.pickCol(b, pv, P(C), users(C))));
      const lane = rule.tile.lanes === 'customer' ? (o.customer || 'No customer') : ((b.swimlanes || []).find((l) => l.id === rule.tile.laneId) || (b.swimlanes || []).find((l) => /order|customer/i.test(l.name || '')) || (b.swimlanes || [])[0] || {}).name || 'no swimlane';
      tile = 'A tile in ' + (b.name || 'the board') + ' › ' + lane + ', in ' + (col ? col.name : 'its first stage') + '.';
    }
    const custom = !!(o.tracking && o.tracking.custom);
    return {
      ruleText: ruleLine(C, o),
      gates: gates, hasGates: gates.length > 0,
      tile: tile, hasTile: !!tile,
      none: !gates.length && !tile, noneText: 'Nothing is made in Execution: no gates and no tile.',
      custom: custom, onCustom: (e) => toggleCustom(C, o.id, !!(e && e.target ? e.target.checked : !custom)),
      after: gates.length ? 'They stay bound to the order: the gates follow its steps both ways' + (tile ? ', and the tile follows its stage' : '') + '.' : ''
    };
  }

  /* -------- the kanban (board 3.4): a tile moved as its order's steps see it */
  function tileMove(C, tile, board, toCol) {
    const o = orderOfItem(C, tile);
    if (!o) return false;
    const plan = ORD.tilePlan(o, tile, board, toCol, P(C), users(C));
    if (plan.kind === 'free') return false;
    const v = viewOf(C, o);
    const cols = (board && board.columns) || [];
    const nm = (id) => { const c = cols.find((x) => x.id === id); return c ? c.name : ''; };
    if (plan.kind === 'refuse') { C.toast(ORD.label(o) + ': ' + plan.why, 'info'); return true; }
    if (!rights(C, v).tech) { C.toast('Only the delivering objective’s team moves an order’s tile on.', 'info'); return true; }
    const tl = { tileId: tile.id, from: nm(tile.col), to: nm(toCol), toCol: toCol };
    if (plan.kind === 'ship') openShip(C, o.id, tl);
    else if (plan.kind === 'mark') openMark(C, o.id, 'manual', plan.row.i, tl);
    else if (plan.kind === 'reopen') C.confirm({ title: 'Reopen ' + plan.row.name + ' on ' + ORD.label(o) + '?', body: 'Moving the tile back to ' + tl.to + ' reopens the step: its gate un-passes, wherever it is.', ok: 'Reopen', onOk: () => reopenStep(C, o.id, plan.row.i) });
    return true;
  }
  /* which order steps a kanban stage stands for (board 3.4): from the stages the tiles bound to orders carry, and
     the rules that put tiles on this board. '' on a board no order uses; 'No order step' for a stage tied to none */
  function stageCaption(C, board, colId) {
    const m = C.memo('ord:stg:' + (board && board.id) + ':' + (C.D.version || 0), () => {
      const names = {};
      let any = false;
      const add = (stages, list) => Object.keys(stages || {}).forEach((sid) => { const st = (list || []).find((x) => x && x.id === sid); if (!stages[sid] || !st) return; any = true; (names[stages[sid]] = names[stages[sid]] || {})[st.name] = 1; });
      ((board && board.tiles) || []).forEach((t) => { const o = t && t.orderId && t.orderStages ? byId(C, t.orderId) : null; if (o) add(t.orderStages, o.steps); });
      const doc = docOf(C);
      const tr = board && doc && doc.tracking ? doc.tracking[board.objectiveId] : null;
      if (tr && typeof tr === 'object') Object.keys(tr).forEach((pid) => {
        const r = tr[pid], p = procOf(C, pid);
        if (!r || !r.tile || r.tile.on === false || !p) return;
        if (r.tile.boardId ? r.tile.boardId === board.id : boardsOfObj(C, board.objectiveId)[0] === board) add(r.tile.stages, p.steps);
      });
      return { any: any, names: names };
    });
    if (!m.any) return '';
    const n = Object.keys(m.names[colId] || {});
    return n.length ? F.list(n) : 'No order step';
  }
  /* after a step done from a tile dropped on the kanban: the next sync puts the tile in its step's stage; a step with
     no stage of its own leaves it where it was dropped */
  function placeTile(C, o, tl) {
    const ed = tl && tl.toCol ? execDoc(C, o) : null;
    const bd = ed ? ORD.bound(o, ed) : null;
    if (!bd || !bd.tile || bd.tile.id !== tl.tileId || ORD.stageNow(o, bd.tile.orderStages, P(C), users(C))) return;
    ORD.moveTile(bd.board, bd.tile.id, tl.toCol, null, F.iso(C.D.today));
  }
  /* the tile editor's stage, changed by hand: '' when the order allows it, else why not */
  function tileColRefusal(C, tile, board, toCol) {
    const o = orderOfItem(C, tile);
    if (!o || !toCol || toCol === tile.col) return '';
    const plan = ORD.tilePlan(o, tile, board, toCol, P(C), users(C));
    if (plan.kind === 'free') return '';
    if (plan.kind === 'refuse') return plan.why;
    return 'This tile follows its order: drag it on the board to ' + (plan.kind === 'ship' ? 'record the shipment' : plan.kind === 'mark' ? 'mark ' + plan.row.name : 'reopen ' + plan.row.name) + ', or do it on the order.';
  }
  /* the targets of the gate a step passes, read now, for marking it by hand (board 3.4) */
  function targetCheck(C, o, stepId) {
    const doc = execDoc(C, o);
    const bd = doc ? ORD.bound(o, doc) : null;
    const g = bd ? bd.gateOf[stepId] : null;
    if (!g) return null;
    const ks = bd.kpis.filter((k) => k.hostType === 'stageGate' && k.hostId === g.id);
    if (!ks.length) return null;
    const ob = objOf(C, o.deliveringObjectiveId);
    const m = {};
    m[ob ? ob.divisionId : ''] = doc;
    const em = RD.withPortfolio(P(C), m);
    const AK = doc.kpis || [];
    const rows = ks.map((k) => {
      const unit = k.unit || '';
      const isBin = k.targetType === 'binary', isStat = k.targetType === 'statistical';
      const cv = RD.effValue(k, AK, em);
      const sc = RD.kpiScoreResolved(k, AK, em);
      const t = k.target;
      const target = isBin ? 'Pass' : t == null ? 'No target' : typeof t === 'object' ? F.n(t.lo) + ' to ' + F.u(t.hi, unit) : (k.direction === 'down' ? 'At most ' : k.direction === 'up' ? 'At least ' : '') + F.u(t, unit);
      const met = cv != null && sc != null && sc >= 100;
      return { k: 'tc-' + k.id, name: k.name || 'Target', target: target, cur: cv == null ? 'No reading' : isBin ? (Number(cv) >= 1 ? 'Met' : 'Not met') : F.u(isStat ? F.stat(cv) : cv, unit), met: met, word: cv == null ? '' : met ? 'Met' : 'Not met', hasWord: cv != null, cls: 'st ' + F.tone(met ? 'ok' : 'bad') };
    });
    const n = rows.filter((r) => r.met).length;
    return { rows: rows, met: n, total: rows.length, all: n === rows.length };
  }

  /* ------------------------------------------------------------ words */
  function firmWord(o) { return ORD.FIRM_WORD[o.firmness] || 'Tentative'; }
  function shipByWords(C, o) {
    if (o.firmness === 'asap') return 'ASAP, no date asked';
    if (o.shipBy == null) return o.firmness === 'tentative' ? 'No date yet, tentative' : 'No date yet, ' + String(o.firmness || 'want');
    return dW(C, o.shipBy) + ', a ' + (o.firmness || 'need') + ' date';
  }
  /* "Due Oct 23", "Due today", "Was due Oct 12, 1 day late", "Expected Dec 9 (due Dec 4)" */
  function dueText(C, r) {
    if (!r) return '';
    if (r.done) return r.skipped ? 'Skipped' + (r.auto ? '' : r.on != null ? ' ' + dW(C, r.on) : '') : 'Done ' + dW(C, r.on);
    const today = C.D.today;
    if (r.expected != null) return 'Expected ' + dW(C, r.expected) + (r.due != null ? ' (due ' + dW(C, r.due) + ')' : '');
    if (r.due == null) return 'No date yet';
    if (r.due === today) return 'Due today';
    if (r.due < today) return 'Was due ' + dW(C, r.due) + ', ' + lateWords(today - r.due);
    return 'Due ' + dW(C, r.due);
  }
  function toneCls(t) { return 'st ' + F.tone(t === 'done' ? 'ok' : t); }
  /* the Step cell: what the order is at, in this team's words */
  function stepWords(C, v, team) {
    const o = v.o, r = v.curRow;
    if (v.cancelled) return { text: 'Cancelled', sub: o.cancelled.stoppedAt ? 'Work stopped' : (team === 'tech' ? 'Confirm stopping work' : 'Technical asked to stop') };
    if (v.closed) { const last = v.rows[v.rows.length - 1]; return { text: (last ? last.name : 'Done') + ' ' + dW(C, last && last.on), sub: 'Done' }; }
    if (!r) return { text: 'No steps', sub: '' };
    const late = r.target != null && C.D.today > r.target ? C.D.today - r.target : 0;
    if (team === 'sales' && v.deviationPending) return { text: 'Deviation waiting', sub: 'Agreed ' + dW(C, o.agreement.on) + ' by ' + F.first(o.agreement.by) };
    if (r.step.done === 'answer') {
      if (v.agreement === 'pushback') return { text: 'Pushed back', sub: 'By ' + F.first(o.agreement.by) + ', ' + dW(C, o.agreement.on) };
      if (v.agreement === 'approval') return { text: 'Agreement, approval', sub: F.first(o.agreement.by) + ' answered ' + (o.agreement.on === C.D.today ? 'today' : dW(C, o.agreement.on)) };
      if (team === 'sales') return { text: 'Waiting on technical', sub: late ? 'Agreement ' + lateWords(late) : 'Agree by ' + dW(C, r.target) };
      return { text: late ? 'Agreement ' + lateWords(late) : 'Agreement', sub: late ? 'Was due ' + dW(C, r.target) : 'Agree by ' + dW(C, r.target) };
    }
    if (r.step.done === 'shipped' && v.ship.some) {
      const l = (o.lines || [])[0];
      const unit = l && l.unit ? ' ' + l.unit : '';
      return { text: 'Shipped ' + ORD.qtyText(v.ship.shipped) + ' of ' + ORD.qtyText(v.ship.ordered) + unit, sub: 'The rest ' + (r.target != null ? 'by ' + dW(C, r.target) : 'to come') };
    }
    if (r.step.done === 'paid' && v.paid > 0) return { text: 'Paid, in part', sub: ORD.money(v.balance) + ' left' + (r.target != null ? ', due ' + dW(C, r.target) : '') };
    return { text: r.name + (late ? ', ' + lateWords(late) : ''), sub: dueText(C, r) };
  }
  /* Sales' Next column */
  function nextWords(C, v) {
    const o = v.o, r = v.curRow;
    if (v.cancelled) return { text: 'Cancelled', sub: o.cancelled.reason || '' };
    if (v.closed) return { text: 'Done', sub: '' };
    if (v.deviationPending) return { text: 'Confirm with ' + (o.customer || 'the customer'), sub: o.agreement.deviations || (v.datePending ? 'Ship ' + dW(C, o.agreement.shipOn) + ', not ' + dW(C, o.shipBy) : '') };
    if (!r) return { text: '—', sub: '' };
    if (v.waiting === 'sales') {
      if (v.agreement === 'pushback') return { text: 'Revise the order', sub: o.agreement.reasons || '' };
      const what = { accepted: 'Record delivery', invoiced: 'Record the invoice', paid: 'Payment' }[r.step.done] || r.name;
      const openIv = v.plan ? v.invoices.find((x) => x.invoiced && x.balance > 0.005) : null;
      return { text: what + (r.target != null ? ', ' + dW(C, r.target) : ''), sub: r.step.done === 'paid' && openIv ? (openIv.number || 'Invoice') + ', ' + ORD.money(openIv.balance) + ' due' : r.step.done === 'paid' && o.invoice ? (o.invoice.number || 'Invoice') + ', ' + ORD.money(v.balance) + ' due' : '' };
    }
    if (v.waiting === 'approver') return { text: 'Approval, ' + dW(C, r.target), sub: names(v.approvers) || 'No one holds that role' };
    return { text: 'Technical' + (r.target != null ? ', ' + dW(C, r.target) : ''), sub: r.name };
  }
  /* Execution's Waiting on column */
  function waitWords(C, v) {
    const o = v.o;
    if (v.cancelled) return { text: o.cancelled.stoppedAt ? 'Stopped' : 'Us, to confirm stopping', sub: '' };
    if (v.closed) return { text: 'Done', sub: '' };
    if (v.waiting === 'tech') return { text: 'Us' + (v.waitingOn.length ? ' · ' + firsts(v.waitingOn) : ''), sub: 'Owner' + (v.waitingOn.length === 1 ? '' : 's') };
    if (v.waiting === 'sales') return { text: 'Sales' + (v.waitingOn.length ? ' · ' + firsts(v.waitingOn) : ''), sub: v.agreement === 'pushback' ? 'Revising after a push back' : '' };
    if (v.waiting === 'approver') {
      const outside = v.approvers.length && v.approvers.every((e) => v.techOwners.indexOf(e) < 0 && v.salesOwners.indexOf(e) < 0);
      return { text: v.approvers.length ? v.approvers.map(nameRole).join(', ') : 'No one holds that role', sub: outside ? 'Approver, not an owner' : 'Approver' };
    }
    return { text: '—', sub: '' };
  }

  /* ------------------------------------------------------------ the Orders tab */
  function tabOn(ctx) {
    const o = ctx && ctx.obj;
    if (!o) return false;
    const f = ORD.flags(o);
    return APP === 'sales' ? f.takes : APP === 'exec' ? f.delivers : false;
  }
  function ordersOf(C, objId) {
    const doc = docOf(C);
    const key = APP === 'sales' ? 'salesObjectiveId' : 'deliveringObjectiveId';
    return ORD.orderList(doc).filter((o) => o[key] === objId);
  }
  function rank(v) { return v.closed || (v.cancelled && v.o.cancelled.stoppedAt) ? 3 : v.tone === 'bad' ? 0 : v.tone === 'warn' ? 1 : 2; }
  function tabVM(C, ctx) {
    if (!tabOn(ctx)) return null;
    const team = teamHere();
    const sales = APP === 'sales';
    const doc = docOf(C);
    const vs = ordersOf(C, ctx.obj.id).map((o) => viewOf(C, o));
    const isOpen = (v) => !v.closed && !(v.cancelled && v.o.cancelled.stoppedAt);
    const open = vs.filter(isOpen), waiting = vs.filter((v) => isOpen(v) && ORD.waitingOnTeam(v, team));
    const f = C.state.ord_filter || (ctx.ended ? 'all' : 'open');   // an ended objective's page is a record: every order it has
    /* a closed objective (mods/qc) names the orders that were still open and went on with its next one */
    const end = ctx.end && ctx.end.status === 'continued' ? ctx.end : null, nextO = end ? objOf(C, end.to) : null, went = end ? (end.orders || []).map((id) => byId(C, id)).filter(Boolean) : [];
    const list0 = (f === 'all' ? vs : f === 'waiting' ? waiting : open).slice().sort((a, b) => rank(a) - rank(b) || ((a.curRow && a.curRow.target) || 1e9) - ((b.curRow && b.curRow.target) || 1e9) || (b.no || 0) - (a.no || 0));
    /* by what's ordered (November 13, board 5.1): a chip per type card, once an order has a type */
    const cardOfV = (v) => ORD.cardOf(ORD.orderKind(P(C), v.o));
    const typed = vs.some((v) => !!cardOfV(v));
    const kf = typed && ORD.CARDS.some((c) => c[0] === C.state.ord_kind) ? C.state.ord_kind : '';
    const list = kf ? list0.filter((v) => cardOfV(v) === kf) : list0;
    const kchip = (k, label, n) => ({ k: 'kf-' + (k || 'all'), label: label, n: String(n), on: kf === k ? 'true' : 'false', pick: () => C.setState({ ord_kind: k }) });
    const kinds = typed ? [kchip('', 'All', list0.length)].concat(ORD.CARDS.filter((c) => list0.some((v) => cardOfV(v) === c[0]) || kf === c[0]).map((c) => kchip(c[0], c[1], list0.filter((v) => cardOfV(v) === c[0]).length))) : [];
    const hi = C.state.ord_hi || '';
    /* tick orders to use them in a key result (November 10, Patch B; board 4.2) */
    const canPick = canUseKr(C, ctx.obj.id);
    const pk = C.state.ord_pick && C.state.ord_pick.objId === ctx.obj.id ? C.state.ord_pick.ids || [] : [];
    const picked = canPick ? pk.filter((id) => vs.some((v) => v.o.id === id && !v.cancelled)) : [];
    const setPick = (ids) => C.setState({ ord_pick: ids.length ? { objId: ctx.obj.id, ids: ids } : null });
    const rows = list.map((v) => {
      const o = v.o;
      const st = stepWords(C, v, team);
      const nx = sales ? nextWords(C, v) : waitWords(C, v);
      const why = v.why.map((x) => x.text).join('. ');
      const tc = sales ? null : trackedCell(C, o);
      return {
        k: 'ord-' + (o.no || o.id), id: o.id,
        tracked: tc ? tc.text : '', trackedSub: tc ? tc.sub : '', hasTrackedSub: !!(tc && tc.sub),
        title: ORD.label(o) + ' · ' + (o.customer || 'No customer'),
        sub: ORD.linesText(P(C), o) + (ORD.headline(P(C), (o.lines || [])[0]) ? ' · ' + ORD.headline(P(C), o.lines[0]) : '') + (sales ? '' : ' · ' + (o.firmness === 'asap' ? 'ASAP' : o.shipBy != null ? o.firmness + ' by ' + dW(C, o.shipBy) : 'no date yet')) + (sales ? '' : ' · ' + (o.processName || '')),
        kind: kindWords(C, o), hasKind: !!kindWords(C, o),
        value: ORD.money(v.value),
        step: st.text, stepSub: st.sub,
        stCls: toneCls(v.tone), stWord: v.word, stTitle: v.word + (why ? ': ' + why : ''),
        next: nx.text, nextSub: nx.sub, hasNextSub: !!nx.sub,
        cls: 'hov' + (hi === o.id ? ' sel' : ''),
        open: () => openOrder(C, o.id),
        aria: 'Open ' + ORD.label(o) + ', ' + (o.customer || ''),
        pickable: canPick && !v.cancelled, picked: picked.indexOf(o.id) >= 0, pickAria: 'Tick ' + ORD.label(o) + ', ' + (o.customer || ''),
        onPick: (e) => { const on = e && e.target ? !!e.target.checked : picked.indexOf(o.id) < 0; setPick(on ? picked.filter((x) => x !== o.id).concat([o.id]) : picked.filter((x) => x !== o.id)); }
      };
    });
    const pickSum = picked.reduce((a, id) => { const x = byId(C, id); return a + (x ? ORD.value(x) : 0); }, 0);
    const tab = (k, label, n) => ({ k: k, label: label, n: String(n), on: f === k ? 'true' : 'false', pick: () => C.setState({ ord_filter: k }) });
    const canAdd = sales && !C.isRo() && !!doc;
    const strip = sales ? null : stripVM(C, ctx.obj.id, vs);
    return {
      title: 'Orders',
      count: String(open.length),
      lede: sales
        ? 'Orders this objective takes. Each one follows its order process; technical answers and ships in Execution, on the objective that delivers it.'
        : 'Orders this objective delivers. Sales adds them in Sales; you answer the requirements, build, test and ship here.',
      filters: [tab('open', 'Open', open.length), tab('waiting', 'Waiting on us', waiting.length), tab('all', 'All', vs.length)],
      kinds: kinds, hasKinds: kinds.length > 0,
      canAdd: canAdd,
      add: () => openAdd(C, ctx.obj.id),
      sales: sales, tech: !sales,
      strip: strip, hasStrip: !!strip,
      canPick: canPick, hasPick: picked.length > 0,
      pick: { text: F.plural(picked.length, 'order') + ' ticked · ' + ORD.money(pickSum), clear: () => setPick([]), use: () => openUseKr(C, ctx.obj.id, picked) },
      hasWent: went.length > 0, wentText: went.length ? 'Still open when this one closed, and handed to its ' + (nextO ? F.q(nextO.quarter) : 'next') + ' objective:' : '',
      went: went.map((o) => ({ k: 'went-' + (o.no || o.id), id: o.id, name: ORD.orderName(o), open: () => openOrder(C, o.id) })),
      rows: rows,
      has: rows.length > 0,
      empty: !rows.length,
      emptyText: !doc ? 'The orders aren’t loaded yet.' : !list.length && list0.length ? 'No ' + ((ORD.CARDS.find((c) => c[0] === kf) || [])[1] || '') + ' orders here. Pick All to see the rest.' : !vs.length && ctx.ended ? (went.length ? 'No finished orders stayed with it.' : 'No orders.') : !vs.length ? (sales ? 'No orders yet. Add the first one when a PO arrives.' : 'No orders yet. They appear here when Sales adds an order this objective delivers.') : f === 'waiting' ? 'Nothing is waiting on ' + (sales ? 'Sales' : 'technical') + '.' : 'No open orders. All shows the closed ones.'
    };
  }
  function count(C, objId) { return ordersOf(C, objId).filter((o) => !ORD.isClosed(o) && !o.cancelled).length; }

  /* ------------------------------------------------------------ key results that read the orders (November 10, Patch B; canvas 4.2)
     Tick orders on the Orders tab, then Use in a key result: a key result whose milestones are the orders (a step per
     order, due when the order's step that finishes it is due, done when the order reaches it: RD.milestoneLiveSteps
     keeps every step following its order wherever the Orders document is loaded, and the hook keeps the steps saved
     in step for the pages that don't load it), or a KPI on just these orders (Add KPI with only them ticked). Every
     order lists the key results that read it, in both apps, and each can leave it out with a reason. A key result is
     changed where its document is written (Sales BIZ-, Execution EXEC-, My Projects both), by its objective's owners
     when it takes or delivers orders and by its leaders (PULL.canOrders). */
  const AT_KIND = { shipped: 'Ships complete', answer: 'Is agreed', accepted: 'Is delivered', invoiced: 'Is invoiced', paid: 'Is paid' };
  function krKey(C, objId) {
    const ob = objOf(C, objId);
    if (!ob || !ob.divisionId) return '';
    const dv = (P(C).divisions || []).find((x) => x.id === ob.divisionId);
    return (dv && RD.divisionKind(dv) === 'biz' ? 'BIZ-' : 'EXEC-') + ob.divisionId;
  }
  function krWritable(key) { key = String(key || ''); return APP === 'sales' ? /^BIZ-/.test(key) : APP === 'exec' ? /^EXEC-/.test(key) : APP === 'mine' && /^(EXEC|BIZ)-/.test(key); }
  function canUseKr(C, objId) {
    const key = krKey(C, objId);
    return !!(key && krWritable(key) && C.D.docs && C.D.docs[key] && !RD.objectiveEndState(C.D.docs[key].objectiveState, objId) && docOf(C) && signedIn(C) && !C.isRo() && typeof PULL !== 'undefined' && PULL.canOrders && PULL.canOrders(C, objId));
  }
  /* what finishes a step: a kind of step every order's process has, or a step of each by its id (Built and tested) */
  function atChoices(list) {
    const every = (pred) => list.length > 0 && list.every((o) => (o.steps || []).some((x) => x && pred(x)));
    const out = [];
    const kind = (k) => { if (every((x) => x.done === k) || (k === 'invoiced' && list.length > 0 && list.every((o) => ORD.hasPlan(o) || (o.steps || []).some((x) => x && x.done === k)))) out.push({ v: k, label: AT_KIND[k] }); };
    kind('shipped'); kind('answer');
    ((list[0] && list[0].steps) || []).forEach((x) => { if (x && x.done === 'manual' && x.id && every((y) => y.done === 'manual' && y.id === x.id)) out.push({ v: x.id, label: 'Passes ' + (x.name || 'its step') }); });
    kind('accepted'); kind('invoiced'); kind('paid');
    return out;
  }
  function atRow(rows, at) { return rows.find((r) => (AT_KIND[at] ? r.step.done === at : r.step.id === at)) || null; }
  /* as atRow; a payment schedule on a process with no Invoiced step (Patch 3) is invoiced once every milestone's
     invoice is sent, due with the last of them */
  function atRowFor(o, rows, at) {
    const r = atRow(rows, at);
    if (r || at !== 'invoiced' || !ORD.hasPlan(o)) return r;
    const ivs = ORD.invoices(o, rows), all = ivs.every((x) => x.invoiced);
    const last = (k) => ivs.reduce((a, x) => (x[k] != null && (a == null || x[k] > a) ? x[k] : a), null);
    return { done: all, on: all ? last('on') : null, due: last('plannedOn'), step: { done: 'invoiced' } };
  }
  function atWords(o, at) {
    if (AT_KIND[at]) return AT_KIND[at].toLowerCase();
    const x = ((o && o.steps) || []).find((y) => y && y.id === at);
    return 'passes ' + (x ? x.name : 'its step');
  }
  /* a milestone step bound to an order, as its key result shows it: what the order is at, the date its step is due,
     done or not; null when the order is cancelled or gone (the step leaves) */
  function msStep(C, st) {
    const o = st && st.orderId ? byId(C, st.orderId) : null;
    if (!o || o.cancelled) return null;
    const v = viewOf(C, o), at = st.orderAt || 'shipped';
    const r = atRowFor(o, v.rows, at), done = !!(r && r.done);
    let now;
    if (done) now = r.on != null ? 'Done ' + dW(C, r.on) : 'Done';
    else if (at === 'shipped' && v.ship.some) now = ORD.qtyText(v.ship.shipped) + ' of ' + ORD.qtyText(v.ship.ordered) + ' shipped';
    else if (at === 'paid' && v.paid > 0) now = ORD.money(v.paid) + ' of ' + ORD.money(o.invoice ? o.invoice.amount : v.value) + ' paid';
    else now = v.curRow ? v.curRow.name + ' next' : 'Not yet';
    const due = r ? r.due : null;
    if (!done && due != null && due === C.D.today) now += ', due today';
    return { label: ORD.label(o), name: ORD.label(o) + ' · ' + (o.customer || 'No customer'), now: now, due: due, done: done, at: at, atWords: atWords(o, at), open: () => openOrder(C, o.id, true) };
  }
  function msNewStep(C, o, at, id) {
    const r = atRowFor(o, ORD.steps(o, P(C), users(C)), at);
    return { id: id, name: ORD.label(o) + ' · ' + (o.customer || 'No customer'), weight: null, due: r && r.due != null ? F.iso(r.due) : '', completion: RD.ordMilestoneCompletion(o, at) || 0, orderId: o.id, orderAt: at };
  }
  function stepIds(steps, n) {
    const used = {};
    let max = 0;
    (steps || []).forEach((x) => { if (x && x.id) { used[x.id] = 1; const m = /(\d+)$/.exec(String(x.id)); if (m) max = Math.max(max, Number(m[1])); } });
    const out = [];
    let i = Math.max(max, (steps || []).length);
    while (out.length < n) { i++; if (!used['ST-' + i]) out.push('ST-' + i); }
    return out;
  }
  /* the key result the sheet would make: the steps it keeps, then one per order ticked */
  function useDraft(C, kr, list, at, credit, weight) {
    const keep = kr ? (kr.steps || []).filter((x) => x && !(x.orderId && list.some((o) => o.id === x.orderId))).map((x) => (x.orderId && weight === 'equal' && kr.orderWeight === 'value' ? Object.assign({}, x, { weight: null }) : x)) : [];
    const ids = stepIds(kr ? kr.steps : [], list.length);
    const out = { trackingType: 'milestone', creditMode: credit, steps: keep.concat(list.map((o, i) => msNewStep(C, o, at, ids[i]))) };
    if (weight === 'value') out.orderWeight = 'value';
    return out;
  }
  function openUseKr(C, objId, ids) {
    if (!C.guard()) return;
    if (!canUseKr(C, objId)) { C.toast('Its objective’s owners and its leaders use orders in its key results.', 'info'); return; }
    const list = (ids || []).map((id) => byId(C, id)).filter((o) => o && !o.cancelled);
    if (!list.length) { C.toast('Tick the orders to use first.', 'info'); return; }
    const ch = atChoices(list);
    const at = ch.length ? ch[0].v : 'shipped';
    const name = 'Deliver ' + F.list(list.map((o) => ORD.label(o)));
    pushOr(C, 'ord.usekr', { objId: objId, ids: list.map((o) => o.id) }, { target: 'new', krId: '', name: name, as: 'ms', at: at, weight: 'equal', credit: 'partial' });
  }
  function bandWords(b) { return b === 'on-track' ? 'On track' : b === 'at-risk' ? 'At risk' : b === 'off-track' ? 'Off track' : ''; }
  function useKrVM(C, s) {
    const d = s.d || {}, objId = s.data.objId;
    const list = (s.data.ids || []).map((id) => byId(C, id)).filter((o) => o && !o.cancelled);
    const key = krKey(C, objId), doc = C.D.docs ? C.D.docs[key] : null;
    const krs = ((doc && doc.keyResults) || []).filter((r) => r && r.objectiveId === objId);
    const asMs = d.as !== 'kpi';
    const pool = krs.filter((r) => (asMs ? r.trackingType === 'milestone' : (r.trackingType || 'kpi') === 'kpi'));
    const existing = d.target === 'existing' && pool.length > 0;
    const kr = existing ? pool.find((r) => r.id === d.krId) || pool[0] : null;
    const ch = atChoices(list);
    const at = ch.some((x) => x.v === d.at) ? d.at : ch.length ? ch[0].v : 'shipped';
    const creditOk = at === 'shipped' || at === 'paid';
    const credit = creditOk && d.credit === 'partial' ? 'partial' : 'binary';
    const weight = d.weight === 'value' ? 'value' : 'equal';
    const value = list.reduce((a, o) => a + ORD.value(o), 0);
    const set = (p) => C.setDraft(p);
    const seg = (k, opts, cur) => opts.map((x) => ({ k: k + '-' + x[0], label: x[1], on: cur === x[0] ? 'true' : 'false', pick: () => { const p = {}; p[k] = x[0]; set(p); } }));
    const ob = objOf(C, objId), today = C.D.today;
    const vm = {
      title: 'Use in a key result',
      sub: F.list(list.map((o) => ORD.label(o))) + ' · ' + ORD.money(value),
      has: list.length > 0, none: !list.length, noneText: 'Every order ticked was cancelled. Close this panel and tick others.',
      targets: seg('target', [['new', 'A new one']].concat(pool.length ? [['existing', 'Add to an existing one']] : []), existing ? 'existing' : 'new'),
      isNew: !existing, isExisting: existing,
      name: d.name || '', onName: C.bindDraft('name'),
      krOpts: pool.map((r) => ({ v: r.id, label: r.statement || r.id })), krV: kr ? kr.id : '', onKr: (e) => set({ krId: e && e.target ? e.target.value : e }),
      asOpts: [['ms', 'Milestones, one per order', 'The key result’s progress is these orders getting done. Each step is due on the date its order’s step is due.'],
        ['kpi', 'A KPI on just these orders', 'Opens Add KPI with only these orders ticked, for any measure: complete and on time, value shipped, days late.']]
        .map((x) => ({ k: 'as-' + x[0], label: x[1], desc: x[2], on: (asMs ? 'ms' : 'kpi') === x[0] ? 'true' : 'false', cls: 'ord-opt' + ((asMs ? 'ms' : 'kpi') === x[0] ? ' on' : ''), pick: () => set({ as: x[0] }) })),
      isMs: asMs, isKpi: !asMs,
      atOpts: ch.map((x) => ({ v: x.v, label: x.label })), atV: at, onAt: (e) => set({ at: e && e.target ? e.target.value : e }),   // the credit picked stays for when it applies
      weights: seg('weight', [['equal', 'Equal'], ['value', 'By value']], weight),
      hasCredit: creditOk,
      credits: seg('credit', [['binary', 'When done'], ['partial', at === 'paid' ? 'By amount paid' : 'By units shipped']], credit),
      setHint: existing ? 'Weight and credit are the key result’s own: they apply to every step in it.' : '',
      hasSetHint: existing && asMs,
      save: () => useKrSave(C, s),
      saveLabel: asMs ? (existing ? 'Add ' + F.plural(list.length, 'step') : 'Create key result') : existing ? 'Open Add KPI' : 'Create key result and add a KPI'
    };
    if (asMs && list.length) {
      const dk = useDraft(C, kr, list, at, credit, weight);
      const live = RD.milestoneLiveSteps(dk, null), eff = RD.milestoneEffectiveWeights(live), score = RD.milestoneKrScore(dk, null);
      vm.rows = live.map((x, i) => {
        const ms = x.orderId ? msStep(C, x) : null, c = Math.max(0, Math.min(100, Number(x.completion) || 0)), dd = ms ? ms.due : (x.due ? F.fromIso(String(x.due).slice(0, 10)) : null);
        return { k: 'uk-' + (x.orderId || x.id), name: ms ? ms.name : (x.name || 'Unnamed step'), due: dd != null ? dW(C, dd) : '—', now: ms ? ms.now : c >= 100 ? 'Done' : c > 0 ? Math.round(c) + '% done' : 'Not done',
          weight: Math.round(eff[i].w) + '%', credit: Math.round(credit === 'partial' ? c : c >= 100 ? 100 : 0) + '%', cls: list.some((o) => o.id === x.orderId) ? 'ord-ukn' : '' };
      });
      vm.progress = score == null ? '—' : F.score(score) + '%';
      const ps = ob ? ob.plannedStart : null, pe = ob ? ob.plannedEnd : null;
      const el = ps != null && pe != null && pe > ps ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null;
      const b = RD.keyResultPaceBand(score, ps, pe, today);
      vm.pace = bandWords(b); vm.hasPace = !!vm.pace; vm.paceCls = 'st ' + F.tone(b === 'on-track' ? 'ok' : b === 'at-risk' ? 'warn' : b === 'off-track' ? 'bad' : 'none');
      vm.elapsed = el != null ? Math.round(el) + '% of time elapsed' : '';
      /* the other weighing, for comparison */
      const other = weight === 'equal' ? 'value' : 'equal', dk2 = useDraft(C, kr, list, at, credit, other);
      const live2 = RD.milestoneLiveSteps(dk2, null), eff2 = RD.milestoneEffectiveWeights(live2), s2 = RD.milestoneKrScore(dk2, null);
      const ws = live2.map((x, i) => (list.some((o) => o.id === x.orderId) ? Math.round(eff2[i].w) + '%' : null)).filter(Boolean);
      vm.compare = (other === 'value' ? 'By value the weights would be ' : 'Weighed equally they would be ') + F.list(ws) + ', and progress ' + (s2 == null ? '—' : Math.round(s2) + '%') + '.';
      vm.note = 'Each step follows its order: done when the order ' + (AT_KIND[at] ? AT_KIND[at].toLowerCase() : atWords(list[0], at)) + (credit === 'partial' ? (at === 'paid' ? ', with credit by the share paid' : ', with credit by units shipped') : '') +
        '. A new agreed date moves its step; a cancelled order’s step leaves. Nobody ticks these steps by hand.';
    } else { vm.rows = []; vm.progress = ''; vm.hasPace = false; vm.compare = ''; vm.note = ''; }
    vm.hasRows = vm.rows.length > 0;
    return vm;
  }
  function useKrSave(C, s) {
    const d = s.d || {}, objId = s.data.objId;
    const list = (s.data.ids || []).map((id) => byId(C, id)).filter((o) => o && !o.cancelled);
    if (!canUseKr(C, objId)) { C.sheetErr('Its objective’s owners and its leaders use orders in its key results.'); return; }
    if (!list.length) { C.sheetErr('Every order ticked was cancelled. Close this panel and tick others.'); return; }
    const key = krKey(C, objId), asMs = d.as !== 'kpi';
    const doc0 = C.D.docs[key];
    const pool = ((doc0 && doc0.keyResults) || []).filter((r) => r && r.objectiveId === objId && (asMs ? r.trackingType === 'milestone' : (r.trackingType || 'kpi') === 'kpi'));
    const existing = d.target === 'existing' && pool.length > 0;
    const kr0 = existing ? pool.find((r) => r.id === d.krId) || pool[0] : null;
    const name = String(d.name || '').trim();
    if (!existing && !name) { C.sheetErr('Name the key result.'); return; }
    const ch = atChoices(list);
    const at = ch.some((x) => x.v === d.at) ? d.at : ch.length ? ch[0].v : 'shipped';
    const credit = (at === 'shipped' || at === 'paid') && d.credit === 'partial' ? 'partial' : 'binary';
    const weight = d.weight === 'value' ? 'value' : 'equal';
    const ids = list.map((o) => o.id);
    if (!asMs && existing) { C.setState({ sheets: [], ord_pick: null }); PULL.openOrders(C, { type: 'keyResult', id: kr0.id }, objId, ids); return; }
    let made = '';
    const ok = C.mutate((D) => {
      const doc = D.docs[key];
      if (!doc) return false;
      let kr = kr0 ? (doc.keyResults || []).find((r) => r.id === kr0.id) : null;
      if (kr0 && !kr) return false;
      if (!kr) {
        kr = { id: RD.allocId('keyResult', objId, (doc.keyResults || []).map((x) => x.id)), objectiveId: objId, statement: name, trackingType: asMs ? 'milestone' : 'kpi' };
        (doc.keyResults = doc.keyResults || []).push(kr);
      }
      made = kr.id;
      if (!asMs) return true;
      const dk = useDraft(C, kr, list, at, credit, weight);
      kr.steps = dk.steps.map((x) => K.clone(x));
      kr.creditMode = credit;
      if (weight === 'value') {
        kr.orderWeight = 'value';
        const w = {};
        RD.milestoneLiveSteps(kr, null).forEach((x) => { w[x.id] = x.weight; });
        kr.steps.forEach((x) => { if (x.orderId && w[x.id] != null) x.weight = w[x.id]; });
      } else delete kr.orderWeight;
      if (kr.leftOut) { list.forEach((o) => { delete kr.leftOut[o.id]; }); if (!Object.keys(kr.leftOut).length) delete kr.leftOut; }
      return true;
    }, { msg: asMs ? (existing ? F.plural(list.length, 'step') + ' from the orders in ' + (kr0.statement || kr0.id) + '.' : 'Key result added: ' + F.plural(list.length, 'milestone step') + ', one per order.') : 'Key result added. Now pick what to read from these orders.' });
    if (!ok) return;
    C.setState({ sheets: [], ord_pick: null, kr_open: Object.assign({}, C.state.kr_open, { [made]: true }) });
    if (!asMs) PULL.openOrders(C, { type: 'keyResult', id: made }, objId, ids);
  }
  /* an order's own list: the KPIs reading it and the milestone steps following it, in every document loaded */
  function readersVM(C, o) {
    const here = APP === 'sales' ? o.salesObjectiveId : APP === 'exec' ? o.deliveringObjectiveId : '';
    const canUse = !o.cancelled && !!here && canUseKr(C, here);
    const rows = [];
    const docs = C.D.docs || {};
    Object.keys(docs).sort().forEach((key) => {
      const m = /^(EXEC|BIZ)-/.exec(key), doc = docs[key];
      if (!m || !doc) return;
      const app = m[1] === 'BIZ' ? 'Sales' : 'Execution';
      const krs = doc.keyResults || [];
      const may = (kr) => krWritable(key) && canUseKr(C, kr.objectiveId);
      if (typeof PULL !== 'undefined' && PULL.isOrders && PULL.orderWords) (doc.kpis || []).forEach((k) => {
        if (!k || k.hostType !== 'keyResult' || !PULL.isOrders(k)) return;
        const kr = krs.find((r) => r && r.id === k.hostId);
        if (!kr) return;
        const res = PULL.result(C, k);
        let its = res ? res.items.filter((it) => (it.id === o.id || (it.ord && it.ord.id === o.id)) && it.why !== 'notPicked') : [];
        const why = (k.pull.why || {})[o.id];
        let w = its.length ? PULL.orderWords(k, its) : null;
        if (!w && k.pull.follow === false && why && (k.pull.items || []).indexOf(o.id) < 0) w = { label: (PULL.MEASURES[k.pull.each] || []).reduce((a, x) => (x.id === k.pull.measure ? x.label : a), 'From the orders'), reading: 'Left out', sub: why.reason || 'By hand', left: true };
        if (!w) return;
        rows.push({ k: 'rd-' + k.id, app: app, kr: kr.statement || kr.id, what: w.label, reading: w.reading, sub: w.sub, cls: 'ord-rd' + (w.left ? ' off' : ''),
          canLeave: may(kr) && !w.left, leave: () => leaveOut(C, key, { kpiId: k.id }, o), canBack: may(kr) && w.left, back: () => readAgain(C, key, { kpiId: k.id }, o) });
      });
      krs.forEach((kr) => {
        if (!kr || kr.trackingType !== 'milestone') return;
        const st = (kr.steps || []).find((x) => x && x.orderId === o.id);
        const lo = kr.leftOut && kr.leftOut[o.id];
        if (!st && !lo) return;
        if (!st) { rows.push({ k: 'rd-' + kr.id + '-out', app: app, kr: kr.statement || kr.id, what: 'A milestone step', reading: 'Left out', sub: lo.reason || 'By hand', cls: 'ord-rd off', canLeave: false, leave: noop, canBack: may(kr) && !o.cancelled, back: () => readAgain(C, key, { krId: kr.id }, o) }); return; }
        const live = RD.milestoneLiveSteps(kr, null), eff = RD.milestoneEffectiveWeights(live), i = live.findIndex((x) => x.id === st.id);
        const ms = msStep(C, st), c = i >= 0 ? Math.max(0, Math.min(100, Number(live[i].completion) || 0)) : 0;
        rows.push({ k: 'rd-' + kr.id + '-' + st.id, app: app, kr: kr.statement || kr.id, what: 'A milestone step, ' + (i >= 0 ? Math.round(eff[i].w) : 0) + '%', reading: Math.round(kr.creditMode === 'partial' ? c : c >= 100 ? 100 : 0) + '%', sub: ms ? ms.now : 'Cancelled: the step leaves', cls: 'ord-rd',
          canLeave: may(kr), leave: () => leaveOut(C, key, { krId: kr.id }, o), canBack: false, back: noop });
      });
    });
    return { rows: rows, n: String(rows.length), has: rows.length > 0, none: !rows.length, show: rows.length > 0 || canUse, canUse: canUse, use: () => openUseKr(C, here, [o.id]), asOf: 'As of ' + dW(C, C.D.today),
      noneText: 'No key result reads this order yet.', hint: 'Leave out takes the order out of that one key result, with a reason; the order itself doesn’t change.' };
  }
  function noop() { /* nothing */ }
  function leaveOut(C, key, ref, o) {
    if (!C.guard()) return;
    C.ask({
      title: 'Leave ' + ORD.label(o) + ' out of this key result?', label: 'Why', placeholder: 'e.g. A sample order, not a sale', ok: 'Leave out',
      body: 'Only this key result stops reading it. The order doesn’t change.',
      onOk: (val) => {
        const why = String(val || '').trim();
        if (!why) return 'Give a reason; it stays with the key result.';
        const rec = { reason: why, by: me(C), at: C.now() };
        C.mutate((D) => {
          const doc = D.docs[key];
          if (!doc) return false;
          if (ref.kpiId) {
            const k = (doc.kpis || []).find((x) => x.id === ref.kpiId);
            if (!k || !k.pull) return false;
            const p = k.pull;
            if (p.follow === false) { const n0 = (p.items || []).length; p.items = (p.items || []).filter((x) => x !== o.id); if (p.items.length === n0) return false; }
            else { p.exclude = (p.exclude || []).slice(); if (p.exclude.indexOf(o.id) >= 0) return false; p.exclude.push(o.id); }
            p.why = Object.assign({}, p.why, { [o.id]: rec });
            return true;
          }
          const kr = (doc.keyResults || []).find((x) => x.id === ref.krId);
          const st = kr && (kr.steps || []).find((x) => x && x.orderId === o.id);
          if (!st) return false;
          kr.steps = kr.steps.filter((x) => x !== st);
          kr.leftOut = Object.assign({}, kr.leftOut, { [o.id]: Object.assign(rec, { orderAt: st.orderAt || 'shipped' }) });
          return true;
        }, { msg: ORD.label(o) + ' left out of that key result.' });
        return '';
      }
    });
  }
  function readAgain(C, key, ref, o) {
    C.mutate((D) => {
      const doc = D.docs[key];
      if (!doc) return false;
      if (ref.kpiId) {
        const k = (doc.kpis || []).find((x) => x.id === ref.kpiId);
        if (!k || !k.pull) return false;
        const p = k.pull;
        if (p.follow === false) { if ((p.items || []).indexOf(o.id) >= 0) return false; p.items = (p.items || []).concat([o.id]); }
        else { if ((p.exclude || []).indexOf(o.id) < 0) return false; p.exclude = p.exclude.filter((x) => x !== o.id); }
        if (p.why) { delete p.why[o.id]; if (!Object.keys(p.why).length) delete p.why; }
        return true;
      }
      const kr = (doc.keyResults || []).find((x) => x.id === ref.krId);
      const lo = kr && kr.leftOut && kr.leftOut[o.id];
      if (!lo) return false;
      if (!(kr.steps || []).some((x) => x && x.orderId === o.id)) kr.steps = (kr.steps || []).concat([msNewStep(C, o, lo.orderAt || 'shipped', stepIds(kr.steps, 1)[0])]);
      delete kr.leftOut[o.id];
      if (!Object.keys(kr.leftOut).length) delete kr.leftOut;
      return true;
    }, { msg: ORD.label(o) + ' is read again.' });
  }
  /* ------------------------------------------------------------ what's behind a key result that reads the orders (November 10, Patch C; board 4.3)
     Opened, a key result whose KPIs read the orders shows the orders behind each number: the order-value bar (order value
     received, a total), the money from booked to collected (value shipped, invoiced, cash, backlog), the invoices behind
     a collection KPI, a line per order from PO to shipped complete (on time, days late, forecast slip, lead time), and
     the requirement readings per order. Each is worked out from the KPI's own reading (RD.pulledResult), so it shows the
     orders that KPI counts. */
  const KV_MONEY = { valueShipped: 1, invoiced: 1, cash: 1, backlog: 1 };
  const KV_INV = { paidInTerms: 1, owed: 1, overdue: 1, daysToPaid: 1 };
  const KV_TL = { shipOnTime: 1, completeOnTime: 1, wdLate: 1, forecastSlip: 1, leadTime: 1 };
  const KV_REQ = { reqReading: 1, reqMet: 1 };
  const KV_EACH = { booked: 'order', valueShipped: 'shipment', invoiced: 'order', cash: 'payment', backlog: 'order', owed: 'order', overdue: 'order', completeOnTime: 'order', reqReading: 'order', reqMet: 'order' };
  function kvRes(C, k, over, stat) {
    const p = Object.assign({}, k.pull, over || {});
    if (over && over.measure) { p.each = KV_EACH[over.measure] || p.each; p.states = over.states || []; }
    try { return RD.pulledResult(Object.assign({}, k, { id: '', statistic: stat || 'sum', pull: p }), typeof C.pullSource === 'function' ? C.pullSource() : null) || null; } catch (e) { return null; }
  }
  function kvShort(o) { return ORD.label(o) + (o.customer ? ' · ' + String(o.customer).split(/\s+/)[0] : ''); }
  function kvFull(o) { return ORD.label(o) + ' · ' + (o.customer || 'No customer'); }
  /* "20 of 40 m²": in the lines' unit when they share one */
  function kvQty(o, v) { const us = K.uniq((o.lines || []).filter((l) => (l.qty || 0) > 0).map((l) => l.unit || '')); return ORD.qtyText(v.ship.shipped) + ' of ' + ORD.qtyText(v.ship.ordered, us.length === 1 ? us[0] : '') + ' shipped'; }
  function kvNames(list) { const a = list.slice(0, 3); return F.list(list.length > 3 ? a.concat([F.plural(list.length - 3, 'more')]) : a); }
  function kvQuarter(day) { const iso = F.iso(day); return iso ? iso.slice(0, 4) + 'Q' + (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1) : ''; }
  function kvPeriod(C, k) { const q = ((k.pull && k.pull.scope) || {}).quarter; return q === 'current' || q == null ? kvQuarter(C.D.today) : q === 'next' ? '' : q; }
  function kvElapsed(ob, today) { const ps = ob ? ob.plannedStart : null, pe = ob ? ob.plannedEnd : null; return ps != null && pe != null && pe > ps ? Math.max(0, Math.min(1, (today - ps) / (pe - ps))) * 100 : null; }
  const pctS = (x) => Math.round(x * 100) / 100 + '%';
  /* order value received: each order a segment toward the target, as the POs arrived, and today's pace */
  function kvBar(C, ctx, k) {
    const res = PULL.result(C, k);
    if (!res) return null;
    const its = res.items.filter((it) => it.counts && it.ord && Number(it.num) > 0).slice().sort((a, b) => ((a.day || 0) - (b.day || 0)) || ((a.ord.no || 0) - (b.ord.no || 0)));
    const total = its.reduce((a, it) => a + Number(it.num), 0);
    const target = typeof k.target === 'number' && k.target > 0 && k.direction !== 'down' ? k.target : null;
    const scale = Math.max(target || 0, total) || 1;
    let at = 0;
    const segs = its.map((it, i) => { const w = 100 * Number(it.num) / scale; const x = { k: 'seg-' + it.id, cls: 'ov-seg' + (i === 0 ? ' first' : ''), left: at, width: w, style: 'left: ' + pctS(at) + '; width: ' + pctS(w), title: kvFull(it.ord) + ' · ' + ORD.money(it.num), it: it }; at += w; return x; });
    const el = target ? kvElapsed(ctx.obj, C.D.today) : null, pace = el != null ? el * target / scale : null;
    const labels = [];
    let last = -1e9;
    segs.forEach((x) => {
      if (x.width >= 6 && x.left - last >= 15 && x.left <= 82) { labels.push({ k: 'lb-' + x.it.id, style: 'left: ' + pctS(x.left), name: kvShort(x.it.ord), value: ORD.money(x.it.num) }); last = x.left; x.labeled = true; }
    });
    const small = segs.filter((x) => !x.labeled);
    const smallSum = small.reduce((a, x) => a + Number(x.it.num), 0);
    const tail = target ? (total >= target ? 'Target met.' : ORD.money(target - total) + ' to go.') : '';
    const mid = (small.length ? (labels.length ? (small.length === 1 ? 'The other order comes to ' : 'The ' + small.length + ' other orders come to ') : (small.length === 1 ? 'One order, ' : F.plural(small.length, 'order') + ', ')) + ORD.money(smallSum) + '. ' : '') + tail;
    return { k: 'ov-bar-' + k.id, isBar: true, label: 'Order by order, as the POs arrived',
      aria: ORD.money(total) + ' from ' + F.plural(its.length, 'order') + (target ? ', of ' + ORD.money(target) : '') + (pace != null ? '; today’s pace is ' + Math.round(el) + '%' : ''),
      segs: segs.map((x) => ({ k: x.k, cls: x.cls, style: x.style, title: x.title })), labels: labels,
      hasPace: pace != null, paceStyle: pace != null ? 'left: ' + pctS(pace) : '', paceText: el != null ? Math.round(el) + '%' : '', paceCls: 'pc' + (pace != null && pace > 85 ? ' r' : pace != null && pace < 12 ? ' l' : ''),
      axL: ORD.money(0), axM: mid.trim(), axR: ORD.money(scale), none: !its.length, noneText: 'No order counted yet.' };
  }
  /* the period's order money, from booked to collected, with the gaps named */
  function kvMoney(C, k) {
    const r = (m) => kvRes(C, k, { measure: m });
    const booked = r('booked'), shipped = r('valueShipped'), inv = r('invoiced'), cash = r('cash'), back = r('backlog'), owed = r('owed'), over = r('overdue');
    const v = (x) => (x && x.value != null ? Number(x.value) : 0);
    const scale = Math.max(v(booked), v(shipped), v(inv), v(cash)) || 1;
    const row = (k2, label, x, what) => ({ k: 'mf-' + k2, isRow: true, isGap: false, label: label, title: what, style: 'width: ' + pctS(100 * v(x) / scale), value: ORD.money(v(x)) });
    const gap = (k2, amount, words) => ({ k: 'mf-' + k2, isRow: false, isGap: true, amount: ORD.money(amount), words: words });
    const out = [row('booked', 'Booked', booked, 'Order value received')];
    const bl = back ? back.items.filter((it) => it.counts && Number(it.num) > 0) : [];
    if (v(back) > 0) out.push(gap('backlog', v(back), 'still to ship: ' + kvNames(bl.map((it) => (ORD.shippedOf(it.ord) && Object.keys(ORD.shippedOf(it.ord)).length ? 'the rest of ' : '') + ORD.label(it.ord))) + ' (backlog)'));
    out.push(row('shipped', 'Shipped', shipped, 'Value shipped'));
    const ni = {};
    (shipped ? shipped.items : []).forEach((it) => { if (it.counts && it.ord && !it.ord.invoice) ni[it.ord.id] = (ni[it.ord.id] || 0) + Number(it.num || 0); });
    const niIds = Object.keys(ni), niSum = niIds.reduce((a, id) => a + ni[id], 0);
    if (niSum > 0) out.push(gap('notinv', niSum, 'shipped, not invoiced yet: ' + kvNames(niIds.map((id) => ORD.label(byId(C, id) || { no: null })))));
    out.push(row('invoiced', 'Invoiced', inv, 'Value invoiced'));
    if (v(owed) > 0) {
      const od = over ? over.items.filter((it) => it.counts && Number(it.num) > 0) : [];
      out.push(gap('owed', v(owed), 'owed' + (v(over) > 0 ? ', ' + ORD.money(v(over)) + ' of it overdue: ' + kvNames(od.map((it) => ORD.label(it.ord))) : ', none of it overdue') + ' (amount owed)'));
    }
    out.push(row('collected', 'Collected', cash, 'Cash collected'));
    return { k: 'ov-money-' + k.id, isMoney: true, label: 'The order money, from booked to collected', rows: out,
      note: 'Each bar is a measure a KPI can read: order value received, value shipped, value invoiced and cash collected. The gaps between them are the backlog, what has shipped but isn’t invoiced, and the amount owed.' };
  }
  /* the invoices behind a collection KPI: invoiced in the period, or due in it */
  function kvInvoices(C, k) {
    /* each invoice sent: an order's one, or each of a payment schedule's (Patch 3) */
    const seen = {}, list = [];
    const add = (o, id) => {
      if (!o) return;
      ORD.invoices(o).filter((x) => x.invoiced && (id == null || x.id === id)).forEach((iv) => { const key = o.id + '/' + iv.id; if (!seen[key]) { seen[key] = 1; list.push({ o: o, iv: iv }); } });
    };
    const idOf = (it) => (it.inv ? it.inv.id : null);
    const own = PULL.result(C, k);
    (own ? own.items : []).forEach((it) => { if (it.why !== 'notPicked' && it.why !== 'hand') add(it.ord, idOf(it)); });
    const inv = kvRes(C, k, { measure: 'invoiced' });
    (inv ? inv.items : []).forEach((it) => { if (it.counts) add(it.ord, idOf(it)); });
    list.sort((a, b) => (a.iv.on || 0) - (b.iv.on || 0) || (a.o.no || 0) - (b.o.no || 0));
    const per = kvPeriod(C, k), today = C.D.today;
    const rows = list.map((x) => {
      const o = x.o, iv = x.iv, plan = ORD.hasPlan(o);
      const pr = plan ? null : (viewOf(C, o).rows || []).find((y) => y.step.done === 'paid');
      const due = iv.dueOn, paidOn = plan ? iv.paidOn : pr && pr.done ? pr.on : null;
      let st, cls;
      if (paidOn != null) { st = due == null || paidOn <= due ? 'within terms' : 'paid ' + F.plural(paidOn - due, 'day') + ' late'; cls = due == null || paidOn <= due ? 'tx-ok' : 'tx-bad'; }
      else if (due != null && today > due) { st = 'overdue ' + F.plural(today - due, 'day'); cls = 'tx-bad'; }
      else if (due != null && per && kvQuarter(due) > per) { st = 'due next quarter'; cls = 'sub'; }
      else { st = 'waits'; cls = 'sub'; }
      const name = kvFull(o) + (plan ? ' · ' + msWords(o.steps, iv) : '');
      return { k: 'iv-' + o.id + (plan ? '-' + iv.id : ''), name: name, sub: (plan && iv.number ? iv.number + ': i' : 'I') + 'nvoiced ' + dW(C, iv.on) + (due != null ? ', due ' + dW(C, due) : '') + (paidOn != null ? ', paid ' + dW(C, paidOn) : due != null && today > due ? ', not paid' : ''),
        value: ORD.money(iv.amount), st: st, stCls: cls, open: () => openOrder(C, o.id, true), aria: 'Open ' + name, item: 'order:' + o.id };
    });
    return { k: 'ov-inv-' + k.id, isInv: true, label: 'The invoices behind it', rows: rows, has: rows.length > 0, none: !rows.length, noneText: 'No invoice in this period yet.' };
  }
  /* a line per order from PO to shipped complete: the date it is held to, shipments, late spans, the expected date */
  function kvTimeline(C, k) {
    const today = C.D.today;
    const own = PULL.result(C, k);
    const byOrd = {}, ords = [];
    (own ? own.items : []).forEach((it) => { if (it.ord && it.why !== 'notPicked' && it.why !== 'hand' && !byOrd[it.ord.id]) { byOrd[it.ord.id] = 1; ords.push(it.ord); } });
    const later = [];
    const all = kvRes(C, k, { measure: 'completeOnTime', states: ['ontime'], scope: Object.assign({}, k.pull.scope, { quarter: '' }) });
    (all ? all.items : []).forEach((it) => { const o = it.ord; if (o && !byOrd[o.id] && it.why !== 'notPicked' && it.why !== 'hand' && !viewOf(C, o).ship.all) { byOrd[o.id] = 1; later.push(o); } });
    if (!ords.length && !later.length) return { k: 'ov-tl-' + k.id, isTl: true, label: 'Order by order, from PO to shipped complete', none: true, has: false, noneText: 'No order to show yet.', rows: [], axis: [], legend: [] };
    const info = (o) => {
      const v = viewOf(C, o), held = ORD.committedShip(o), done = v.ship.all && v.ship.last ? v.ship.last.on : null;
      const exp = done == null ? v.expectedShip : null;
      return { o: o, v: v, po: o.receivedOn, held: held, done: done, exp: exp };
    };
    const xs = ords.concat(later).map(info);
    let lo = Infinity, hi = -Infinity;
    xs.forEach((x) => [x.po, x.held, x.done, x.exp].forEach((d) => { if (d != null && isFinite(d)) { lo = Math.min(lo, d); hi = Math.max(hi, d); } }));
    lo = Math.min(lo, today); hi = Math.max(hi, today);
    const d0 = F.dateOf(lo), start = lo - (d0.getUTCDate() - 1);   // from the first of the month
    const d1 = F.dateOf(hi), end = hi + (new Date(Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth() + 1, 1)).getTime() - F.msOfDay(hi)) / 86400000;   // to the end of the month
    const pos = (d) => pctS(100 * (d - start) / Math.max(1, end - start));
    const axis = [];
    for (let m = start; m < end;) {
      const dt = F.dateOf(m), next = F.dayOfMs(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const mid = (m + Math.min(next, end)) / 2;
      if (Math.abs(mid - today) / Math.max(1, end - start) >= 0.07) axis.push({ k: 'ax-' + m, cls: 'ov-tl-ax', style: 'left: ' + pos(mid), text: F.MON[dt.getUTCMonth()] });   // Today has the axis there
      if (m > start) axis.push({ k: 'g-' + m, cls: 'ov-tl-g', style: 'left: ' + pos(m), text: '' });
      m = next;
    }
    const nowStyle = 'left: ' + pos(today);
    const row = (x) => {
      const o = x.o, v = x.v, marks = [];
      const endLine = x.done != null ? x.done : Math.max(today, x.held != null ? x.held : today, x.exp != null ? x.exp : today);
      if (x.po != null) marks.push({ k: 'sp', cls: 'ov-tl-sp', style: 'left: ' + pos(x.po) + '; width: ' + pctS(100 * (endLine - x.po) / Math.max(1, end - start)), title: '' });
      if (x.held != null && x.done != null && x.done > x.held) marks.push({ k: 'late', cls: 'ov-tl-late', style: 'left: ' + pos(x.held) + '; width: ' + pctS(100 * (x.done - x.held) / (end - start)), title: 'Late' });
      if (x.held != null && x.done == null && today > x.held) marks.push({ k: 'late', cls: 'ov-tl-late', style: 'left: ' + pos(x.held) + '; width: ' + pctS(100 * (today - x.held) / (end - start)), title: 'Late so far' });
      if (x.held != null && x.exp != null && x.exp > Math.max(x.held, today)) { const a = Math.max(x.held, today); marks.push({ k: 'fcl', cls: 'ov-tl-late fc', style: 'left: ' + pos(a) + '; width: ' + pctS(100 * (x.exp - a) / (end - start)), title: 'Expected late' }); }
      if (x.po != null) marks.push({ k: 'po', cls: 'ov-tl-m po', style: 'left: ' + pos(x.po), title: 'PO received ' + dW(C, x.po) });
      if (x.held != null) marks.push({ k: 'due', cls: 'ov-tl-m due', style: 'left: ' + pos(x.held), title: 'Held to ' + dW(C, x.held) });
      (o.shipments || []).forEach((sh, i) => { if (sh && sh.on != null && !(x.done != null && sh.on === x.done)) marks.push({ k: 'sh' + i, cls: 'ov-tl-m part', style: 'left: ' + pos(sh.on), title: 'Part shipped ' + dW(C, sh.on) }); });
      if (x.done != null) marks.push({ k: 'done', cls: 'ov-tl-m ' + (x.held == null || x.done <= x.held ? 'ok' : 'bad'), style: 'left: ' + pos(x.done), title: 'Shipped complete ' + dW(C, x.done) });
      if (x.exp != null && (x.held == null || x.exp !== x.held)) marks.push({ k: 'exp', cls: 'ov-tl-m fc', style: 'left: ' + pos(x.exp), title: 'Expected ' + dW(C, x.exp) });
      let st = '', cls = 'none', sub = '';
      const parts = (o.shipments || []).filter((sh) => sh && sh.on != null).length;
      if (x.done != null) {
        if (x.held == null || x.done <= x.held) { st = 'On time'; cls = 'ok'; sub = 'Shipped ' + dW(C, x.done) + (x.held != null && x.held > x.done ? ', ' + F.plural(x.held - x.done, 'day') + ' early' : '') + (parts > 1 ? ', in ' + parts + ' parts' : ''); }
        else { st = F.plural(ORD.wdBetween(x.held, x.done), 'working day') + ' late'; cls = 'bad'; sub = 'Shipped ' + dW(C, x.done) + (parts > 1 ? ', in ' + parts + ' parts' : ''); }
      } else if (x.held == null) { st = 'No ship date yet'; sub = v.curRow ? v.curRow.name + ' next' : ''; }
      else {
        const some = v.ship.some ? kvQty(o, v) + '; ' : '';
        const slip = x.exp != null && x.exp > x.held ? ORD.wdBetween(x.held, x.exp) : 0;
        if (today > x.held) { st = F.plural(ORD.wdBetween(x.held, today), 'working day') + ' late so far'; cls = 'bad'; sub = some + (x.exp != null ? (some ? 'the rest expected ' : 'expected ') + dW(C, x.exp) : ''); }
        else if (today === x.held) { st = 'Waits: held to today'; cls = 'warn'; sub = some + (some ? 'the rest expected ' : 'expected ') + dW(C, x.exp) + (slip ? ', ' + F.plural(slip, 'working day') + ' late' : ''); }
        else if (slip) { st = 'Expected ' + F.plural(slip, 'working day') + ' late'; cls = 'warn'; sub = some + 'expected ' + dW(C, x.exp); }
        else { st = 'Expected on time'; cls = 'ok'; sub = some ? some + 'the rest due ' + dW(C, x.held) : v.curRow ? v.curRow.name + (v.curRow.target != null ? ' due ' + dW(C, v.curRow.target) : ' next') : ''; }
      }
      return { k: 'tl-' + o.id, isRow: true, isSep: false, name: kvFull(o), meta: ORD.money(ORD.value(o)) + (x.held != null ? ' · held to ' + dW(C, x.held) : ''), marks: marks, nowStyle: nowStyle,
        st: st, stCls: 'st ' + F.tone(cls), sub: sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : '', open: () => openOrder(C, o.id, true), aria: 'Open ' + kvFull(o), item: 'order:' + o.id };
    };
    const rows = xs.slice(0, ords.length).sort((a, b) => ((a.held == null ? 1e9 : a.held) - (b.held == null ? 1e9 : b.held)) || (a.o.no - b.o.no)).map(row);
    if (later.length) {
      rows.push({ k: 'tl-sep', isRow: false, isSep: true, text: 'Held to dates after this period: not counted yet' });
      xs.slice(ords.length).sort((a, b) => ((a.held == null ? 1e9 : a.held) - (b.held == null ? 1e9 : b.held))).forEach((x) => rows.push(row(x)));
    }
    return { k: 'ov-tl-' + k.id, isTl: true, label: 'Order by order, from PO to shipped complete', has: true, none: false, axis: axis, nowStyle: nowStyle, nowText: dW(C, today), rows: rows,
      legend: [['po', 'ov-tl-m po', 'PO received'], ['due', 'ov-tl-m due', 'The date it is held to'], ['ok', 'ov-tl-m ok', 'Shipped complete, on time'], ['bad', 'ov-tl-m bad', 'Shipped complete, late'], ['part', 'ov-tl-m part', 'Part shipped'],
        ['fc', 'ov-tl-m fc', 'Expected, from its gates'], ['late', 'ov-tl-late', 'Late'], ['fcl', 'ov-tl-late fc', 'Expected late'], ['now', 'ov-tl-now', 'Today, ' + dW(C, today)]].map((x) => ({ k: 'lg-' + x[0], cls: x[1], text: x[2] })) };
  }
  /* the requirement readings per order: each requirement against the order's own target, and every requirement */
  function kvReqs(C, k) {
    const p = k.pull || {};
    const allRes = kvRes(C, k, { measure: 'reqMet', states: ['met'], req: { all: true } });
    const its = (allRes ? allRes.items : []).filter((it) => it.ord && it.why !== 'notPicked' && it.why !== 'hand');
    const cols = [];
    const seen = {};
    const addCol = (q) => { const key = String(q.name || '').trim().toLowerCase(); if (key && !seen[key]) { seen[key] = 1; cols.push(q); } };
    if (p.req && !p.req.all && p.req.name) { const o = its.map((it) => it.ord).find((x) => (x.requirements || []).some((q) => String(q.name || '').trim().toLowerCase() === String(p.req.name).trim().toLowerCase())); const q = o ? o.requirements.find((y) => String(y.name || '').trim().toLowerCase() === String(p.req.name).trim().toLowerCase()) : null; addCol(q || { name: p.req.name }); }
    else its.forEach((it) => (it.ord.requirements || []).forEach((q) => { if (q && q.type === 'kpi' && q.targetType !== 'binary') addCol(q); }));
    const pt = p.req && !p.req.all && p.req.name ? String(p.req.part || '') : '';   // a size, the area or the volume picked
    const per = cols.map((q) => ({ q: q, read: kvRes(C, k, { measure: 'reqReading', req: { name: q.name, part: pt } }, 'average'), met: kvRes(C, k, { measure: 'reqMet', states: ['met'], req: { name: q.name, part: pt } }) }));   // one unit's reading, whatever the KPI totals
    const find = (r, o) => (r ? r.items.find((it) => it.ord && it.ord.id === o.id) : null);
    const rows = its.map((it) => {
      const o = it.ord;
      const cells = per.map((c, j) => {
        const a = find(c.read, o), b = find(c.met, o);
        if (!a && !b) return { k: 'c' + j, text: '—', cls: 'faint' };
        if (a && a.counts) return { k: 'c' + j, text: (Math.round(Number(a.num) * 1000) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + (b && b.counts ? ' ' + (b.state === 'met' ? 'met' : 'missed') : '') + (a.det && a.det.part ? ' so far' : ''), cls: b && b.counts ? (b.state === 'met' ? 'tx-ok' : 'tx-bad') : '' };
        if (b && b.counts) return { k: 'c' + j, text: b.state === 'met' ? 'met' : 'missed', cls: b.state === 'met' ? 'tx-ok' : 'tx-bad' };
        return { k: 'c' + j, text: 'waits', cls: 'sub' };
      });
      const d = it.det || {};
      const every = it.counts ? (d.met != null && d.n != null ? d.met + ' of ' + d.n + ' met' : it.state === 'met' ? 'met' : 'missed') + (d.part ? ', ' + d.part.n + ' of ' + d.part.of + ' read so far' : '') : it.why === 'notTracked' ? 'Not on a gate yet' : 'Not tested yet';
      const v = viewOf(C, o), carry = (v.rows || []).find((r) => r.step.done === 'manual');
      return { k: 'rq-' + o.id, name: kvFull(o), cells: cells, every: every, everyCls: it.counts ? (it.state === 'met' ? 'tx-ok' : 'tx-bad') : 'sub',
        sub: carry && carry.done ? carry.name + ' ' + dW(C, carry.on) : '', hasSub: !!(carry && carry.done), open: () => openOrder(C, o.id, true), aria: 'Open ' + kvFull(o), item: 'order:' + o.id };
    });
    return { k: 'ov-rq-' + k.id, isReq: true, label: 'The requirement readings, order by order', cols: per.map((c, j) => ({ k: 'h' + j, name: (c.q.name || 'Requirement') + (KV_PART[pt] ? ', ' + KV_PART[pt] : ''), target: c.q.type ? kvPartTarget(c.q, pt) : '' })), rows: rows, has: rows.length > 0, none: !rows.length, noneText: 'No order with these requirements yet.' };
  }
  const KV_PART = { L: 'length', W: 'width', T: 'thickness', A: 'area', V: 'volume' };
  /* the target of the part picked: one size ("300 ± 1 mm"), the area or volume worked out, or the whole requirement */
  function kvPartTarget(q, pt) {
    if (!pt || q.type !== 'dim') return ORD.reqTarget(q);
    if (pt === 'A' || pt === 'V') return ORD.calcWords(ORD.calcInfo(q, pt));
    const ax = ORD.dimAxes(q).find((a) => a.key === pt);
    return ax ? ORD.dimWords(ax) : ORD.reqTarget(q);
  }
  function krViews(C, ctx, kr, kk) {
    if (!docOf(C) || typeof PULL === 'undefined' || !PULL.isOrders || !kr) return null;
    const ks = (kk || []).filter((k) => k && PULL.isOrders(k));
    if (!ks.length) return null;
    const first = (set) => ks.find((k) => set[k.pull.measure]);
    const out = [];
    const kb = ks.find((k) => k.pull.measure === 'booked' && k.statistic === 'sum');
    if (kb) out.push(kvBar(C, ctx, kb));
    const km = first(KV_MONEY); if (km) out.push(kvMoney(C, km));
    const ki = first(KV_INV); if (ki) out.push(kvInvoices(C, ki));
    const kt = first(KV_TL); if (kt) out.push(kvTimeline(C, kt));
    const kq = first(KV_REQ); if (kq) out.push(kvReqs(C, kq));
    const views = out.filter(Boolean).map((x) => Object.assign({ isBar: false, isMoney: false, isInv: false, isTl: false, isReq: false }, x));
    return views.length ? { views: views } : null;
  }

  /* after every change: the steps saved in each key result written here follow their orders (the completion, the
     date due, the weight by value), and a cancelled or removed order's step leaves. Pages without the Orders
     document (the Hub, the broker) read the steps as saved. */
  function syncMilestones(C) {
    const od = docOf(C);
    if (!od || !C.D.docs) return 0;
    let n = 0;
    Object.keys(C.D.docs).forEach((key) => {
      const doc = C.D.docs[key];
      if (!krWritable(key) || !doc) return;
      (doc.keyResults || []).forEach((kr) => {
        if (!kr || kr.trackingType !== 'milestone' || !(kr.steps || []).some((x) => x && x.orderId) || RD.objectiveEndState(doc.objectiveState, kr.objectiveId)) return;   // a closed objective's steps stay (December 21)
        const live = {};
        RD.milestoneLiveSteps(kr, null).forEach((x) => { live[x.id] = x; });
        let ch = false;
        const keep = kr.steps.filter((st) => {
          if (!st || !st.orderId) return true;
          const y = live[st.id], o = od.orders[st.orderId];
          if (!y || !o) { ch = true; return false; }
          const nm = ORD.renamed(st.name, o);   // renumbered (November 19), or PO-1043 given its number: the step's name follows
          if (nm !== st.name) { st.name = nm; ch = true; }
          if (st.completion !== y.completion) { st.completion = y.completion; ch = true; }
          if (kr.orderWeight === 'value' && st.weight !== y.weight) { st.weight = y.weight; ch = true; }
          const r = atRowFor(o, ORD.steps(o, P(C), users(C)), st.orderAt || 'shipped'), due = r && r.due != null ? F.iso(r.due) : '';
          if ((st.due || '') !== due) { st.due = due; ch = true; }
          return true;
        });
        if (keep.length !== kr.steps.length) kr.steps = keep;
        if (ch) n++;
      });
    });
    return n;
  }

  /* ------------------------------------------------------------ opening sheets */
  function openOrder(C, id, push) {
    const o = byId(C, id);
    if (!o) { C.toast('That order no longer exists.', 'err'); return; }
    const d = { fileName: '', fileUrl: '', expIdx: -1, expDate: '', custFileName: '', custFileUrl: '' };
    if (push && C.sheet()) C.pushSheet('ord.order', { id: id }, d); else C.openSheet('ord.order', { id: id }, d);
    C.setState({ ord_hi: id });
  }
  /* again: the same panel opened afresh, when the orders change under it (December 21, C.rebaseSheets) */
  function pushOr(C, kind, data, d, again) { if (C.sheet()) C.pushSheet(kind, data, d, again); else C.openSheet(kind, data, d, again); }
  function openAnswer(C, id) {
    const o = byId(C, id);
    if (!o) return;
    const a = o.agreement && o.agreement.answer === 'pushback' ? o.agreement : null;
    pushOr(C, 'ord.answer', { id: id }, { answer: 'agree', deviations: '', reasons: a ? a.reasons || '' : '', shipOn: iso(o.shipBy), note: '', tg: {}, given: SAFE.act(C, 'agreement', o.agreement) }, (X) => openAnswer(X, id));
  }
  function openApprove(C, id) { pushOr(C, 'ord.approve', { id: id }, { choice: 'approve', note: '' }); }
  function openShip(C, id, tile) {
    const o = byId(C, id);
    if (!o) return;
    const got = ORD.shippedOf(o), qty = {};
    (o.lines || []).forEach((l) => { const left = Math.max(0, (l.qty || 0) - (got[l.id] || 0)); qty[l.id] = left ? ORD.qtyText(left) : '0'; });
    pushOr(C, 'ord.ship', { id: id, tile: tile || null }, { qty: qty, on: F.iso(C.D.today), carrier: '', tracking: '', exporterRef: '', fileName: '', fileUrl: '' }, (X) => openShip(X, id, tile));
  }
  function openMark(C, id, what, idx, tile, mid) {
    const o = byId(C, id);
    if (!o) return;
    const today = F.iso(C.D.today);
    const v = ORD.view(o, env(C));
    const st0 = what === 'manual' && (o.steps || [])[idx], by0 = st0 && st0.doneBy ? ' by ' + F.name(st0.doneBy) : '';
    let d = { on: today, note: '', fileName: '', fileUrl: '', given: what === 'deliver' ? SAFE.act(C, 'acceptance', o.acceptance) : what === 'invoice' && !v.plan ? SAFE.act(C, 'invoice', o.invoice) : st0 && num(st0.doneOn) != null ? 'marked done on ' + F.dayAuto(st0.doneOn, C.D.today) + by0 : '' };
    if (what === 'deliver') d = Object.assign(d, { name: '', condition: 'good', indicators: '', verdict: 'accepts' });
    /* on a schedule (Patch 3): the milestone's invoice, or the payment on one invoice sent */
    const miv = what === 'invoice' && v.plan ? v.invoices.find((x) => x.id === mid && !x.invoiced) || v.invoices.find((x) => !x.invoiced && x.ready) || null : null;
    const open = what === 'pay' && v.plan ? v.invoices.filter((x) => x.invoiced && x.balance > 0.005) : [];
    const piv = open.find((x) => x.id === mid) || open[0] || null;
    if (what === 'invoice') d = Object.assign(d, { number: '', amount: plainMoney(miv ? miv.amount : v.value), dueOn: F.iso(C.D.today + (o.terms == null ? 30 : o.terms)), mid: miv ? miv.id : '' });
    if (what === 'pay') d = Object.assign(d, { amount: plainMoney(piv ? piv.balance : v.balance != null ? v.balance : v.value), ref: '', inv: piv ? piv.id : '' });
    if (what === 'manual') d = Object.assign(d, { choice: 'mark' });
    const step = idx != null && idx >= 0 ? (o.steps || [])[idx] : null;
    pushOr(C, 'ord.mark', { id: id, what: what, idx: idx == null ? -1 : idx, tile: tile || null }, d, (X) => {
      /* the step itself, wherever a change of the order's process has put it */
      const steps = (byId(X, id) || {}).steps || [], to = step ? steps.findIndex((x) => x && x.id === step.id) : idx;
      if (step && to < 0 && byId(X, id)) { X.toast('Someone else took this step out of the order while it was open.', 'info'); return; }
      /* a milestone's invoice, or the payment on one, is about that milestone and no other */
      const now = byId(X, id), nv = now && (miv || piv) ? ORD.view(now, env(X)) : null, iv = nv && (nv.invoices || []).find((x) => x.id === (miv || piv).id);
      if (nv && (!iv || (miv ? iv.invoiced : iv.balance <= 0.005))) { X.toast(!iv ? 'Someone else took this milestone out of the payment schedule while it was open.' : miv ? 'Someone else recorded this invoice while it was open.' : 'Someone else recorded the rest of this payment while it was open.', 'info'); return; }
      openMark(X, id, what, to, tile, (miv || piv || {}).id || mid);
    });
  }

  /* ------------------------------------------------------------ the order sheet */
  /* a dimension of several sizes: the sizes an agreement changed, as asked and as agreed ("T", "Thickness",
     "50 ± 3 µm", "50 ± 2 µm"); null for anything else, which is read whole */
  function sizesAgreed(o, q) {
    if (!q || q.type !== 'dim' || ORD.dimShape(q) === 'one') return null;
    const asked = ORD.dimAxes(q);
    const ag = ORD.agreedReq(o, q);
    return ORD.dimAxes(ag).map((ax) => {
      const was = asked.find((x) => x.key === ax.key);
      return { key: ax.key, label: ax.label, words: ORD.dimWords(ax), was: was ? ORD.dimWords(was) : '' };
    }).concat(ORD.dimCalcs(ag).map((x) => ({ key: x[1], label: x[1], words: ORD.calcWords(ORD.calcInfo(ag, x[0])), was: ORD.calcWords(ORD.calcInfo(q, x[0])) }))).filter((x) => x.words !== x.was);
  }
  /* the sizes agreed, then the area and volume they make: "T 50 ± 3 µm · Volume 4.15 to 4.89 cm³" */
  function szWords(sz) {
    const a = sz.filter((x) => x.key.length === 1).map((x) => x.key + ' ' + x.words).join(' × '), b = sz.filter((x) => x.key.length > 1).map((x) => x.key + ' ' + x.words).join(' · ');
    return a && b ? a + ' · ' + b : a || b;
  }
  /* a target and its spec, a line per size (the cells would not fit one). An area or volume (November 12) is longer
     than its cell: it wraps only before "to" and before its nominal ("Area 59,501 / to 60,501 mm² / (60,000 nominal)"),
     its further lines indented */
  const NB = '\u00a0';
  function calcLine(label, words) { return (label + ' ' + words).replace(/ /g, NB).replace(NB + 'to' + NB, ' to' + NB).replace(NB + '(', ' ('); }
  function targetLines(C, o, q) {
    const lines = q.type === 'dim' && ORD.dimShape(q) !== 'one' ? ORD.dimAxes(q).map((ax) => [ax.key + ' ' + ORD.dimWords(ax), '']).concat(ORD.dimCalcs(q).map((x) => [calcLine(x[1], ORD.calcWords(ORD.calcInfo(q, x[0]))), 'ord-calcl'])) : [[reqTargetWords(C, o, q), '']];
    return lines.map((t, j) => ({ k: 'tl-' + q.id + '-' + j, text: t[0], cls: t[1] }));
  }
  function specLines(q, row) {
    const cls = (r) => (r && r.ok === false ? 'tx-bad' : r && r.ok ? 'tx-ok' : 'faint');
    if (row && row.parts) return row.parts.map((r) => ({ k: 'sl-' + q.id + '-' + r.part, text: r.part + ' ' + r.spec, cls: cls(r) }));
    return [{ k: 'sl-' + q.id, text: row ? row.spec : '—', cls: cls(row) }];
  }
  /* the Product spec rows of each requirement as one: a dimension of several sizes gives one per size */
  function specByReq(rows) {
    const by = {};
    rows.forEach((r) => { (by[r.reqId] = by[r.reqId] || []).push(r); });
    const out = {};
    Object.keys(by).forEach((id) => {
      const rs = by[id];
      out[id] = rs.length === 1 && !rs[0].part ? rs[0]
        : { reqId: id, spec: rs.map((r) => (r.part ? r.part + ' ' : '') + r.spec).join(' · '), ok: rs.some((r) => r.ok === false) ? false : rs.every((r) => r.ok === true) ? true : null, parts: rs };
    });
    return out;
  }
  function reqRows(C, o) {
    const spec = specFn(C);
    const sc = ORD.specCheck(o, P(C), spec);
    const byReq = specByReq(sc.rows);
    return {
      check: sc,
      rows: (o.requirements || []).map((q) => {
        const s = byReq[q.id];
        const dev = ORD.reqDeviates(o, q);
        const sc = ORD.reqScope(o, q);
        const sz = dev ? sizesAgreed(o, q) : null;
        return { k: 'rq-' + q.id, kind: ORD.reqKindWord(q.type), name: q.name || 'Unnamed', scope: sc ? sc.charAt(0).toUpperCase() + sc.slice(1) : '', hasScope: !!sc, target: reqTargetWords(C, o, q), targetLines: targetLines(C, o, q), on: checkedOn(C, o, q), spec: s ? s.spec : '—', specCls: s && s.ok === false ? 'tx-bad' : s && s.ok ? 'tx-ok' : 'faint', specLines: specLines(q, s),
          agreed: dev ? 'Agreed ' + (sz ? szWords(sz) : reqTargetWords(C, o, ORD.agreedReq(o, q))) : '', hasAgreed: dev };
      })
    };
  }
  function statWord(s) { const x = STATS.find((y) => y[0] === s); return x ? x[1].toLowerCase() : 'average'; }
  /* a requirement's target in words; a sample count in the unit the order counts (3 per stack) */
  function reqTargetWords(C, o, q) {
    if (q.type === 'samples') return (q.count || 0) + (q.per === 'order' ? ' in all' : ' per ' + unitWord(C, o, q));
    return ORD.reqTarget(q) + (q.type === 'kpi' && q.targetType === 'statistical' ? ', ' + statWord(q.statistic) : '');
  }
  function unitWord(C, o, q) {
    const l = (q ? ORD.reqLines(o, q) : (o.lines || [])).find((x) => x.productId || x.modelId);
    const p = l ? productName(C, l.productId) || '' : '';
    return /stack/i.test(p) ? 'stack' : /system|skid/i.test(p) ? 'system' : 'unit';
  }
  function checkedOn(C, o, q) {
    const n = ORD.unitsIn(ORD.reqLines(o, q));
    const u = unitWord(C, o, q);
    if (q.type === 'samples') return (q.count || 0) + ' per ' + u + ', ' + ORD.sampleTotal(o, q) + ' in all' + (q.shipped ? ', shipped' : '');
    if (q.type === 'doc') return 'Once';
    if (q.type === 'passfail') return q.on === 'once' ? 'Once' : 'Every ' + u + ', ' + n;
    const sm = q.sampleId ? (o.requirements || []).find((x) => x.id === q.sampleId) : null;
    if (sm) return (sm.name || 'Samples') + ', ' + ORD.sampleTotal(o, sm);
    if (q.type === 'dim') return 'Every ' + u + ', ' + n;
    return q.targetType === 'statistical' ? 'All readings' : 'Latest reading';
  }
  function specFn(C) {
    return C.memo('ord:spec', () => {
      const by = {};
      Object.keys(C.D.spec || {}).forEach((k) => {
        const doc = C.D.spec[k];
        ((doc && doc.kpis) || []).forEach((x) => {
          if (!x || !x.objectiveId || x.targetType === 'binary' || x.refModel) return;
          (by[x.objectiveId] = by[x.objectiveId] || []).push({ name: x.name, target: typeof x.target === 'number' ? x.target : null, unit: x.unit || '', direction: x.direction });
        });
      });
      return (m) => by[m] || [];
    });
  }
  function fileRows(C, files, canDel, del) {
    return (files || []).filter((f) => f && (f.name || f.url)).map((f) => ({ k: 'f-' + (f.id || f.name), name: f.name || f.url, url: f.url || '', hasUrl: !!f.url, canDel: !!canDel, del: () => del(f.id) }));
  }
  function orderVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Order', sub: 'This order no longer exists.', hasBody: false };
    const v = viewOf(C, o);
    const R = rights(C, v);
    const noMoney = hideMoney(C);   // the Orders app: money for Sales and leaders only (November 15)
    const d = s.d || {};
    const pushed = (C.state.sheets || []).length > 1;
    const why = v.why.map((x) => x.text);
    const a = o.agreement;
    const lines = (o.lines || []).map((l, j) => {
      const got = v.ship.got[l.id] || 0;
      return { k: 'ln-' + l.id, n: String(j + 1), name: ORD.lineName(P(C), l), sub: l.modelId ? productName(C, l.productId) : l.productId ? '' : ORD.isCustom(l) ? 'Custom item' : 'Item',
        spec: ORD.specWords(P(C), l), hasSpec: !!ORD.specWords(P(C), l), kind: ORD.KIND_WORD[ORD.lineKind(P(C), l)] || '', hasKind: !!ORD.lineKind(P(C), l), qty: ORD.qtyText(l.qty, l.unit), price: noMoney ? '' : ORD.money(l.unitPrice), total: noMoney ? '' : ORD.money(ORD.lineTotal(l)), shipped: got ? ORD.qtyText(got) + ' shipped' : '',
        note: l.note || '', hasNote: !!String(l.note || '').trim() };
    });
    const req = reqRows(C, o);
    /* the agreement block */
    let agree = null;
    const ag = (o.steps || []).some((x) => x.done === 'answer');
    if (ag) {
      const st = v.rows.find((r) => r.step.done === 'answer');
      let text = '', detail = '', cls = 'note';
      if (st && st.auto) { text = 'Skipped: catalog items with no added requirements.'; }
      else if (st && st.skipped) { text = 'Skipped by ' + F.name(st.by) + ': ' + st.reason; }
      else if (!a) { text = 'Waiting for technical’s answer' + (st && st.target != null ? ', due ' + dW(C, st.target) : '') + '.'; detail = o.sentBack ? 'Sent back by ' + F.name(o.sentBack.by) + (o.sentBack.note ? ': ' + o.sentBack.note : '.') : ''; cls = 'note t-info'; }
      else if (a.answer === 'pushback') { text = 'Pushed back by ' + F.name(a.by) + ' on ' + dW(C, a.on) + '.'; detail = a.reasons || ''; cls = 'note t-warn'; }
      else {
        text = (a.answer === 'deviate' ? 'Agreed with deviations' : 'Agreed as sent') + ' by ' + F.name(a.by) + ' on ' + dW(C, a.on) + ', ship ' + dW(C, a.shipOn) + '.';
        detail = [a.deviations ? 'Deviations: ' + a.deviations : '', v.datePending ? 'Ship ' + dW(C, a.shipOn) + ', not the ' + o.firmness + ' date ' + dW(C, o.shipBy) + '.' : '', a.note ? 'Note: ' + a.note : ''].filter(Boolean).join(' ');
        if (v.agreement === 'approval') detail = (detail ? detail + ' ' : '') + 'Waiting for ' + (v.approvers.length ? v.approvers.map(nameRole).join(' or ') : 'its approver') + ' to approve.';
        else if (a.approval && a.approval.state === 'approved' && a.approval.by !== a.by) detail = (detail ? detail + ' ' : '') + 'Approved by ' + F.name(a.approval.by) + ' on ' + dW(C, a.approval.on) + (a.approval.note ? ': ' + a.approval.note : '.');
        if (a.customer === 'accepted') detail = (detail ? detail + ' ' : '') + (o.customer || 'The customer') + ' accepted it' + (a.customerOn != null ? ' on ' + dW(C, a.customerOn) : '') + '.';
        cls = v.agreement === 'approval' ? 'note t-info' : v.deviationPending ? 'note t-warn' : 'note t-ok';
      }
      agree = {
        text: text, detail: detail, hasDetail: !!detail, cls: cls,
        canAnswer: R.tech && (!a || a.answer === 'pushback') && !(st && st.done) && !v.cancelled,
        answerLabel: a && a.answer === 'pushback' ? 'Answer again' : 'Answer',
        answer: () => openAnswer(C, o.id),
        canApprove: R.approve && !v.cancelled,
        approve: () => openApprove(C, o.id),
        canConfirm: R.sales && v.deviationPending,
        confirmText: 'Confirm it with ' + (o.customer || 'the customer') + '. Declined: change the order, and technical answers again.',
        custName: d.custFileName || '', custUrl: d.custFileUrl || '',
        onCustName: C.bindDraft('custFileName'), onCustUrl: C.bindDraft('custFileUrl'),
        accepted: () => customer(C, o.id, true), declined: () => customer(C, o.id, false)
      };
    }
    /* the steps */
    const steps = v.rows.map((r) => {
      const mine = r.team === 'sales' ? R.sales : R.tech;
      const isCur = v.cur === r.i;
      const acts = [];
      if (!v.cancelled && !r.done && mine) {
        /* a step is marked when the order reaches it; its date can be moved, or it can be skipped, before then */
        if (isCur && r.step.done === 'manual') acts.push({ k: 'mark', label: 'Mark done', go: () => openMark(C, o.id, 'manual', r.i) });
        if (isCur && r.step.done === 'shipped') acts.push({ k: 'ship', label: 'Record shipment', go: () => openShip(C, o.id) });
        if (isCur && r.step.done === 'accepted') acts.push({ k: 'deliver', label: 'Record delivery', go: () => openMark(C, o.id, 'deliver', r.i) });
        if (isCur && r.step.done === 'invoiced' && (!v.plan || v.invoices.some((x) => !x.invoiced && x.ready))) acts.push({ k: 'invoice', label: 'Record invoice', go: () => openMark(C, o.id, 'invoice', r.i) });
        if (isCur && r.step.done === 'paid' && (o.invoice || (v.plan && v.invoices.some((x) => x.invoiced && x.balance > 0.005)))) acts.push({ k: 'pay', label: 'Record payment', go: () => openMark(C, o.id, 'pay', r.i) });
        if (r.team === 'tech' && r.step.done !== 'answer') acts.push({ k: 'exp', label: r.expected != null ? 'Change expected date' : 'Expect a different date', go: () => C.setDraft({ expIdx: r.i, expDate: iso(r.expected != null ? r.expected : r.due) }) });
        if (r.step.done !== 'added') acts.push({ k: 'skip', label: 'Skip', go: () => skipStep(C, o.id, r.i) });
      }
      if (!v.cancelled && mine && r.skipped && !r.auto) acts.push({ k: 'unskip', label: 'Undo skip', go: () => unskip(C, o.id, r.i) });
      if (!v.cancelled && mine && r.done && r.step.done === 'manual' && !r.skipped) acts.push({ k: 'reopen', label: 'Reopen', go: () => reopenStep(C, o.id, r.i) });
      const who = r.done && !r.auto ? (r.by ? F.name(r.by) : '') : '';
      const answeredBy = '';
      let stand = dueText(C, r);
      if (r.step.done === 'answer' && v.agreement === 'approval') stand = F.first(a.by) + ' answered ' + dW(C, a.on) + '; waiting on ' + (v.approvers.length ? v.approvers.map(nameRole).join(' or ') : 'its approver') + (r.target != null ? ', due ' + dW(C, r.target) : '');
      if (r.step.done === 'answer' && v.agreement === 'pushback') stand = 'Pushed back, waiting on Sales';
      if (r.step.done === 'shipped' && !r.done && v.ship.some) stand = ORD.qtyText(v.ship.shipped) + ' of ' + ORD.qtyText(v.ship.ordered) + ' shipped; ' + dueText(C, r).replace(/^Due/, 'due').replace(/^Was due/, 'was due');
      const editing = d.expIdx === r.i && !r.done;
      return {
        k: 'st-' + r.id + '-' + r.i, n: String(r.i + 1), name: r.name, team: ORD.TEAM_WORD[r.team] || r.team,
        rule: ORD.dueWords(r.step.due, o.terms) + (r.step.approver && r.step.approver.kind ? '. Approved by ' + ORD.approverText(r.step, o, P(C), users(C), F.name).replace(/^The /, 'the ') : ''),
        stand: stand, who: who || answeredBy, hasWho: !!(who || answeredBy),
        reason: r.skipped && !r.auto ? r.reason : r.note || '', hasReason: !!(r.skipped && !r.auto ? r.reason : r.note),
        report: r.report && (r.report.name || r.report.url) ? { name: r.report.name || r.report.url, url: r.report.url || '' } : null,
        cls: 'ord-st' + (isCur ? ' cur' : '') + (r.done ? ' done' : ''),
        dotCls: 'dot ' + (r.done ? (r.skipped ? 't-none' : 't-ok') : isCur ? F.tone(v.tone === 'done' ? 'ok' : v.tone) : 't-none'),
        acts: acts, hasActs: acts.length > 0,
        editing: editing, expDate: d.expDate || '', onExp: C.bindDraft('expDate'),
        saveExp: () => setExpected(C, o.id, r.i, d.expDate), clearExp: () => setExpected(C, o.id, r.i, ''), cancelExp: () => C.setDraft({ expIdx: -1, expDate: '' }),
        canClearExp: r.expected != null
      };
    });
    const ships = (o.shipments || []).map((sh) => ({
      k: 'sh-' + sh.id, on: dW(C, sh.on),
      what: (sh.lines || []).map((x) => { const l = (o.lines || []).find((y) => y.id === x.lineId); return ORD.qtyText(x.qty, l && l.unit) + (l ? (l.unit ? ' ' : ' × ') + ORD.lineName(P(C), l).replace(/^/, l.unit ? 'of ' : '') : ''); }).join(', '),
      carrier: [sh.carrier, sh.tracking, sh.exporterRef ? 'Exporter ref ' + sh.exporterRef : ''].filter(Boolean).join(' · '), hasCarrier: !!(sh.carrier || sh.tracking || sh.exporterRef), by: sh.by ? F.name(sh.by) : '',
      files: fileRows(C, sh.files, false)
    }));
    const ivName = (id) => { const iv = (v.invoices || []).find((x) => x.id === id); return iv ? 'on ' + (iv.number || 'its invoice') : ''; };
    const pays = (o.payments || []).map((p) => ({ k: 'pay-' + p.id, on: dW(C, p.on), amount: ORD.money(p.amount), ref: [p.ref || '', v.plan && p.invoiceId ? ivName(p.invoiceId) : ''].filter(Boolean).join(', '), by: p.by ? F.name(p.by) : '' }));
    const files = fileRows(C, o.files, R.sales || R.tech, (fid) => removeFile(C, o.id, fid));
    const sd = objOf(C, o.salesObjectiveId), dd = objOf(C, o.deliveringObjectiveId);
    /* a correction (November 19) says its money only to those who see it: what0 is it without, '' when all of it is */
    const history = (o.history || []).slice().reverse().filter((h) => !noMoney || (!/^Recorded (invoice|a payment)/.test(String(h.what || '')) && h.what0 !== ''))
      .map((h) => ({ k: 'h-' + h.id, at: F.stamp(h.at), by: h.by ? F.name(h.by) : '', what: noMoney && typeof h.what0 === 'string' ? h.what0 : h.what }));
    const slip = v.slip && o.firmness !== 'tentative' && !v.closed && !v.cancelled;
    /* how it is tracked in Execution (board 3.1): by its objective's rule, or its own (Custom tracking) */
    const trk = orderTrackVM(C, o, v, R);
    const rd = readersVM(C, o);
    /* the order sheet kept today (November 13): who to talk to, where it ships, notes, the customer's words */
    const info = [
      o.contact && o.contact.name ? { k: 'poc', label: 'Point of contact', value: o.contact.name } : null,
      o.shipTo && (o.shipTo.address || o.shipTo.country) ? { k: 'shipto', label: 'Ships to', value: [String(o.shipTo.address || '').replace(/\s*\n\s*/g, ', '), o.shipTo.country].filter(Boolean).join(', ') } : null,
      o.notes ? { k: 'notes', label: 'Order notes', value: o.notes } : null,
      o.customerReqs ? { k: 'creqs', label: 'From the customer', value: o.customerReqs } : null
    ].filter(Boolean);
    const upd = updateSummaryVM(C, o, v, R);
    const kw = kindWords(C, o);
    /* each line's spec, what's worked out from it and how it ships (Patch 2) */
    const specs = (o.lines || []).map((l, j) => {
      const sl = ORD.specLines(P(C), l), calcs = ORD.specCalcs(P(C), l), sh = ORD.shipsLines(P(C), l);
      if (!sl.length && !calcs.length && !sh.length) return null;
      return { k: 'os-' + l.id, title: 'Line ' + (j + 1) + ' · ' + ORD.lineName(P(C), l) + ' · ' + (ORD.KIND_WORD[ORD.lineKind(P(C), l)] || ''), showTitle: (o.lines || []).length > 1,
        rows: sl.map((x) => ({ k: 'g-' + x.group, label: x.group, value: x.text })).concat(calcs.length ? [{ k: 'calc', label: 'Worked out', value: calcs.map((x) => x.label + ' ' + x.text).join('; ') }] : [], sh.length ? [{ k: 'ships', label: 'Ships as', value: sh.join('; ') }] : []) };
    }).filter(Boolean);
    return {
      gone: false, hasBody: true,
      info: info, kindTag: kw, hasKindTag: !!kw, specs: specs, hasSpecs: specs.length > 0,
      upd: upd, hasUpd: !!upd,
      trk: trk, hasTrk: !!trk,
      readers: rd, hasReaders: rd.show,
      title: ORD.label(o) + ' · ' + (o.customer || 'No customer'),
      sub: (v.cancelled ? 'Cancelled' : v.closed ? 'Done' : v.curRow ? 'Step ' + (v.cur + 1) + ' of ' + v.rows.length + ': ' + v.curRow.name : '') + ' · ' + (o.processName || 'No process'),
      stCls: toneCls(v.tone), stWord: v.word,
      why: why.join('. ') + (why.length ? '.' : ''), hasWhy: why.length > 0,
      slip: slip ? 'Expected to ship ' + dW(C, v.expectedShip) + ', after the ' + (o.firmness === 'need' ? 'need date' : o.firmness === 'asap' ? 'date agreed for ASAP' : 'want date') + ' ' + dW(C, v.committedShip) + '. ' + (R.sales ? 'Tell ' + (o.customer || 'the customer') + ', or change the order to agree a new date.' : 'Sales is told.') : '', hasSlip: slip,
      cancelled: v.cancelled ? 'Cancelled by ' + F.name(o.cancelled.by) + (o.cancelled.on != null ? ' on ' + dW(C, o.cancelled.on) : '') + ': ' + (o.cancelled.reason || 'no reason given') + '.' + (o.cancelled.stoppedAt ? ' Technical confirmed work stopped.' : ' Technical is asked to confirm stopping work.') : '', hasCancelled: v.cancelled,
      canStop: v.cancelled && !o.cancelled.stoppedAt && R.tech, stop: () => confirmStop(C, o.id),
      facts: [
        { k: 'customer', label: 'Customer', value: o.customer || '—', sub: o.customerPo ? 'PO ' + o.customerPo : '' },
        noMoney ? null : { k: 'value', label: 'Value', value: ORD.money(v.value), sub: 'Net ' + (o.terms == null ? 30 : o.terms) },
        { k: 'ship', label: 'Ship by', value: o.shipBy != null ? dW(C, o.shipBy) : o.firmness === 'asap' ? 'ASAP' : 'No date yet',
          sub: o.firmness === 'asap' ? (a && a.shipOn != null && (a.answer === 'agree' || a.answer === 'deviate') ? 'Agreed ' + dW(C, a.shipOn) : 'No date asked')
            : firmWord(o) + (a && a.shipOn != null && a.shipOn !== o.shipBy && (a.answer === 'agree' || a.answer === 'deviate') ? '; agreed ' + dW(C, a.shipOn) : '') },
        { k: 'received', label: 'Order date', value: dW(C, o.receivedOn), sub: o.createdBy ? 'Added by ' + F.first(o.createdBy) : '' }
      ].filter(Boolean).map((x) => Object.assign(x, { hasSub: !!x.sub })),
      /* no objective, in the Orders app (November 18): the CTO, the CEO and leads manage that side */
      salesObj: sd ? (sd.statement || sd.id) : APP === 'orders' ? 'No objective' : 'Not set', salesOwners: sd ? names(v.salesOwners) || 'No owner' : APP === 'orders' ? 'The CTO, the CEO and leads' : 'No owner',
      delivObj: dd ? (dd.statement || dd.id) : APP === 'orders' ? 'No objective' : 'Not set', delivOwners: dd ? names(v.techOwners) || 'No owner' : APP === 'orders' ? 'The CTO, the CEO and leads' : 'No owner',
      lines: lines,
      hasReqs: req.rows.length > 0, reqs: req.rows, specWords: req.check.words, hasSpec: (o.requirements || []).length > 0,
      agree: agree, hasAgree: !!agree,
      steps: steps,
      ships: ships, hasShips: ships.length > 0,
      pays: noMoney ? [] : pays, hasPays: !noMoney && pays.length > 0, money: !noMoney,
      plan: v.plan && !noMoney ? planSheetVM(C, o, v, R) : null, hasPlan: v.plan && !noMoney,
      invoice: o.invoice && !noMoney ? (o.invoice.number || 'Invoice') + ', ' + ORD.money(o.invoice.amount) + ', due ' + dW(C, o.invoice.dueOn) + (v.balance > 0 && v.paid > 0 ? '. ' + ORD.money(v.balance) + ' left to pay.' : '') : '', hasInvoice: !!o.invoice && !noMoney,
      acceptance: o.acceptance ? deliveryWords(C, o) : '', hasAcceptance: !!o.acceptance, acceptCls: ORD.rejected(o) ? 'note t-bad' : 'row wrap g8',
      acceptFile: o.acceptance && o.acceptance.file && (o.acceptance.file.name || o.acceptance.file.url) ? { name: o.acceptance.file.name || o.acceptance.file.url, url: o.acceptance.file.url || '' } : null,
      files: files, hasFiles: files.length > 0, noFiles: !files.length,
      canFile: R.sales || R.tech, fileName: d.fileName || '', fileUrl: d.fileUrl || '', onFileName: C.bindDraft('fileName'), onFileUrl: C.bindDraft('fileUrl'), addFile: () => addFile(C, o.id, d.fileName, d.fileUrl),
      history: history, hasHistory: history.length > 0,
      canChange: R.sales && !v.cancelled && !v.closed, change: () => openAdd(C, o.salesObjectiveId, o.id),
      canFix: canCorrect(C, o), fix: () => openFix(C, o.id),   // correcting a completed order (November 19)
      canCancel: R.sales && !v.cancelled && !v.closed, cancel: () => cancelOrder(C, o.id),
      canDelete: canDelete(C), del: () => openDelete(C, [o.id]), delCls: 'btn danger sm' + (R.sales && !v.cancelled && !v.closed ? '' : ' push'),
      /* the Orders app (November 15): a way to each objective, in its own app */
      others: APP === 'orders' ? [sd && !outOfApp(C, sd) ? { k: 'oo-sales', label: (sd.statement || sd.id) + ', in Sales', href: 'Sales-A.dc.html', go: () => C.handoff({ app: 'sales', objective: sd.id }) } : null,
        dd && !outOfApp(C, dd) ? { k: 'oo-exec', label: (dd.statement || dd.id) + ', in Execution', href: 'Main.dc.html', go: () => C.handoff({ app: 'exec', objective: dd.id }) } : null].filter(Boolean) : [],
      hasOthers: APP === 'orders' && !!((sd && !outOfApp(C, sd)) || (dd && !outOfApp(C, dd))),
      canAgain: APP === 'orders' && (takeOpts(C).length > 0 || freeHand(C)), again: () => orderAgain(C, o.id),
      openOther: APP === 'mine' && !outOfApp(C, objOf(C, R.sales && !R.tech ? o.salesObjectiveId : o.deliveringObjectiveId)) ? { href: (sd && (P(C).divisions || []).some((x) => x.id === sd.divisionId && x.kind === 'biz')) ? 'Sales-A.dc.html' : 'Main.dc.html', label: 'Open in ' + (R.sales && !R.tech ? 'Sales' : 'Execution'), go: () => C.handoff({ app: R.sales && !R.tech ? 'sales' : 'exec', objective: R.sales && !R.tech ? o.salesObjectiveId : o.deliveringObjectiveId, tab: 'orders' }) } : null,
      hasOpenOther: APP === 'mine' && !outOfApp(C, objOf(C, R.sales && !R.tech ? o.salesObjectiveId : o.deliveringObjectiveId)),
      back: pushed, close: () => (pushed ? C.closeSheet() : C.closeAllSheets())
    };
  }

  /* ------------------------------------------------------------ the technical update (November 13, boards 5.2 to 5.6): what technical made,
     how, its dimensions as made and when it was finished; the ship date and exporter ref. Saving marks the order's
     step done by hand (Built and tested) and records the shipment of what is left (Shipped) */
  function deliveryWords(C, o) {
    const a = o.acceptance || {};
    const cond = a.condition === 'damaged' ? 'damaged' : a.condition === 'good' ? 'in good condition' : '';
    const ind = a.indicators === 'tripped' ? 'its shock or tilt indicators tripped' : a.indicators === 'ok' ? 'its indicators not tripped' : '';
    const verdict = a.verdict === 'rejects' ? (o.customer || 'The customer') + ' rejected it' : a.verdict === 'notes' ? 'Accepted with notes' : a.verdict === 'accepts' ? 'Accepted' : '';
    const end = (t) => (/[.!?]$/.test(t) ? t : t + '.');
    return 'Received ' + dW(C, a.on) + (a.name ? ' by ' + a.name : '') + (cond ? ', ' + cond : '') + (ind ? ', ' + ind : '') + '.' + (verdict ? ' ' + end(verdict + (a.note ? ': ' + a.note : '')) : a.note ? ' ' + end(a.note) : '') + (a.by ? ' Recorded by ' + F.name(a.by) + '.' : '');
  }
  /* what shipped, for the delivery sheet: "Shipped Mon Nov 23, courier · Exporter ref EXP-26-0412 · TAM-MEM-1052-01 to -10 · To Tamarack Energy, Canada" */
  function shippedWords(C, o) {
    const ships = o.shipments || [];
    if (!ships.length) return '';
    const last = ships.reduce((a, x) => ((x.on || 0) > (a.on || 0) ? x : a), ships[0]);
    const names = (o.lines || []).map((l) => l.made && ORD.snShow(l.made.names)).filter(Boolean).join(', ');
    const xr = ships.map((x) => x.exporterRef).filter(Boolean).join(', ');
    return ['Shipped ' + wkDay(C, last.on) + (last.carrier ? ', ' + last.carrier : '') + (ships.length > 1 ? ' (' + ships.length + ' shipments)' : ''), xr ? 'Exporter ref ' + xr : '', names,
      o.shipTo && (o.shipTo.country || o.shipTo.address) ? 'To ' + [o.customer, o.shipTo.country].filter(Boolean).join(', ') : ''].filter(Boolean).join(' · ');
  }
  /* ------------------------------------------------------------ rich notes (November 19)
     Asked: "Also, make the Production notes rich text." Kept as text with a few marks (ORD.richOf), so search and the
     CSV read it as before: shown formatted (richVM, part-rich.html), typed in a box with Bold, Italic, Bulleted list
     and Numbered list above it (part-rich-bar.html), Ctrl/Cmd+B and Ctrl/Cmd+I, and Enter going on with a list; a
     preview shows what the marks do. The box is a plain text box, so nothing is ever built from the note's text */
  // The box tall enough for all of its text: its lines, a long one wrapping at about `per` characters, from lo to hi rows
  function richRows(text, per, lo, hi) {
    const n = String(text || '').split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / per)), 0);
    return Math.max(lo, Math.min(hi, n));
  }
  function richVM(text) {
    const blocks = ORD.richOf(text);
    return {
      blocks: blocks.map((bl, i) => ({ k: 'rb' + i, isP: bl.type === 'p', isUl: bl.type === 'ul', isOl: bl.type === 'ol', start: bl.start || 1,
        rows: bl.rows.map((r, j) => ({ k: 'rr' + j, runs: r.map((x, n) => ({ k: 'rx' + n, t: x.t, cls: 'rt-r' + (x.b ? ' rt-b' : '') + (x.i ? ' rt-i' : '') })) })) }))
    };
  }
  /* where a box's selection is: the box itself when it has focus, else where its events last saw it */
  function richSel(C, key, v) {
    const el = typeof document !== 'undefined' && document ? document.activeElement : null;
    if (el && typeof el.getAttribute === 'function' && el.getAttribute('data-rt') === key && typeof el.selectionStart === 'number') return { a: el.selectionStart, b: el.selectionEnd };
    const s = C._richSel && C._richSel[key];
    return s && s.v === v ? s : { a: v.length, b: v.length };
  }
  function richSeen(C, key, e) {
    const t = e && e.target;
    if (t && typeof t.selectionStart === 'number') (C._richSel = C._richSel || {})[key] = { a: t.selectionStart, b: t.selectionEnd, v: String(t.value == null ? '' : t.value) };
  }
  /* after a change, the box has focus again, with what the change selects. In a microtask: React shows the new text in
     the one it queued first, so the caret is placed before the next key is read; a timer could come after that key and
     put it in the wrong place (a key typed straight after Enter or Ctrl+B) */
  function richKeep(C, key, r) {
    (C._richSel = C._richSel || {})[key] = { a: r.a, b: r.b, v: r.v };
    if (typeof document === 'undefined' || !document || typeof document.querySelector !== 'function') return;
    Promise.resolve().then(() => { try { const el = document.querySelector('[data-rt="' + key + '"]'); if (el) { el.focus(); el.setSelectionRange(r.a, r.b); } } catch (e) { /* gone */ } });
  }
  /* a box for rich notes: key names it (data-rt), v is its text, set(v) keeps a change, leave(e) runs when focus
     leaves a button for somewhere else. Its buttons, what its keys do (true when one was taken: Ctrl/Cmd+B,
     Ctrl/Cmd+I, Enter in a list), the selection it keeps (seen), and a preview once it has a mark */
  function richEd(C, key, v, set, leave) {
    v = String(v == null ? '' : v);
    const go = (k, s) => {
      const r = k === 'b' ? ORD.richWrap(v, s.a, s.b, '**') : k === 'i' ? ORD.richWrap(v, s.a, s.b, '*') : ORD.richList(v, s.a, s.b, k);
      set(r.v);
      richKeep(C, key, r);
    };
    const tool = (k) => ({ down: (e) => { if (e && e.preventDefault) e.preventDefault(); }, go: () => go(k, richSel(C, key, v)) });
    return {
      key: key, bold: tool('b'), italic: tool('i'), ul: tool('ul'), ol: tool('ol'),
      leave: typeof leave === 'function' ? leave : () => {},
      seen: (e) => richSeen(C, key, e),
      keys: (e) => {
        if (!e) return false;
        const t = e.target || {}, s = { a: t.selectionStart, b: t.selectionEnd }, k = String(e.key || '').toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (k === 'b' || k === 'i')) { if (e.preventDefault) e.preventDefault(); go(k, s); return true; }
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const r = ORD.richEnter(v, s.a, s.b);
          if (r) { if (e.preventDefault) e.preventDefault(); set(r.v); richKeep(C, key, r); return true; }
        }
        return false;
      },
      preview: ORD.richHas(v) ? richVM(v) : null
    };
  }
  /* technical has recorded an update: the finished date, or anything on a line but the names it was given when the order
     was added (November 19) */
  function updRecorded(o) { return !!(o.made && num(o.made.finishedOn) != null) || (o.lines || []).some((l) => l && l.made && Object.keys(l.made).some((k) => k !== 'names')); }
  function madeRows(C, o) {
    const Pf = P(C), many = (o.lines || []).length > 1;
    return (o.lines || []).filter((l) => l.made).map((l, j) => {
      const m = l.made, lk = ORD.lineKind(Pf, l), w = ORD.madeWords(lk);
      const items = [];
      if (m.names) items.push({ k: 'names', label: w.names, value: ORD.snShow(m.names) });   // each run CT-1 thru CT-10 (November 19)
      const log = ORD.madeLog(o, l);
      if (num(m.count) != null || log.length > 1) items.push({ k: 'count', label: w.count, value: (num(m.count) != null ? ORD.qtyText(m.count) : 'None') + (log.length > 1 ? ' (' + logWords(C, log) + ')' : '') });
      ORD.procOf(lk).forEach((p) => { const x = (m.proc || {})[p[0]]; if (x != null && x !== '') items.push({ k: 'p-' + p[0], label: p[1], value: typeof x === 'number' ? ORD.qtyText(x) : String(x) }); });
      ORD.madeOf(lk, l.spec).forEach((f) => { const t = ORD.dimText(f, (m.dims || {})[f.key], true); if (t) items.push({ k: 'd-' + f.key, label: f.made, value: t }); });
      if (m.dimsText) items.push({ k: 'dt', label: 'Dimensions as made', value: m.dimsText });
      if (m.notes) items.push({ k: 'notes', label: w.notes, value: m.notes, rich: richVM(m.notes) });   // rich notes (November 19)
      return { k: 'mr-' + l.id, title: 'Line ' + ((o.lines || []).indexOf(l) + 1) + ' · ' + ORD.lineText(Pf, l), showTitle: many, items: items };
    });
  }
  /* the counts recorded, each by its date: "60 by Fri Oct 30, 160 by Fri Nov 13" */
  function logWords(C, log) { return log.map((e) => ORD.qtyText(e.count) + ' by ' + dW(C, e.on)).join(', '); }
  /* each requirement with its result, read from the order's targets in Execution (the readings posted there) */
  function resultRows(C, o) {
    const bd = boundOf(C, o);
    if (!bd || !bd.kpis.length) return null;
    const hosts = [];
    bd.kpis.forEach((k) => { const g = bd.gates.find((x) => x.id === k.hostId); if (g && g.orderStepId && hosts.indexOf(g.orderStepId) < 0) hosts.push(g.orderStepId); });
    return [].concat.apply([], hosts.map((sid) => { const tc = targetCheck(C, o, sid); return tc ? tc.rows : []; }))
      .map((r) => ({ k: r.k, name: r.name, target: r.target, cur: r.cur, word: r.met ? 'Met' : r.cur === 'No reading' ? 'Waits' : 'Not met', cls: r.met ? 'st t-ok' : r.cur === 'No reading' ? 'st t-none' : 'st t-bad' }));
  }
  function updateSummaryVM(C, o, v, R) {
    const rows = madeRows(C, o);
    const fin = o.made && num(o.made.finishedOn) != null ? o.made.finishedOn : null;
    const can = R.tech && !v.cancelled;
    if (!rows.length && fin == null && !can) return null;
    const w = ORD.madeWords(ORD.orderKind(P(C), o));
    const recorded = updRecorded(o);   // serial numbers given when the order was added show, but aren't an update (November 19)
    return {
      rows: rows, hasRows: rows.length > 0,
      fin: fin != null ? w.done + ' ' + dW(C, fin) + (o.made.by ? ', recorded by ' + F.name(o.made.by) : '') : '', hasFin: fin != null,
      none: !recorded, noneText: 'Nothing recorded yet. Technical records what was made, how, its dimensions as made, when it was finished and when it shipped.',
      can: can, label: recorded ? 'Change the update' : 'Technical update', go: () => openUpdate(C, o.id)
    };
  }
  /* ------------------------------------------------------------ how a line was made (December 2, canvas row 8)
     The update's rows for how a line was made, a row per unit with its tapes and loadings, and the Production notes
     box the inputs write into (ORD.buildLines, noteFollow; decided N-1 to N-7 in kit/orders.js). The draft keeps them
     as typed: b (the line's rows, its decal presses decal, decal2 … as ORD.buildOpen opens them: December 2, canvas
     row 9), tapes { a: [], c: [] } (one of each at least), units { <name>: {} }, from (what the inputs last wrote; null
     until they first write), open (an older line's rows shown) */
  function buildDraft(m) {
    const cp = (x) => (x && typeof x === 'object' ? JSON.parse(JSON.stringify(x)) : null);
    const t = cp(m.tapes) || {}, one = (L) => (Array.isArray(L) && L.length ? L : [{ id: ORD.newId('tp') }]);
    return { b: ORD.buildOpen(m.build), tapes: { a: one(t.a), c: one(t.c) }, units: cp(m.units) || {}, from: cp(m.noteFrom), open: false };
  }
  /* the draft's inputs as the line would keep them, and the lines they write */
  function buildMade(lk, x, ns) { return Object.assign(ORD.buildKeep(lk, { build: x.b, tapes: x.tapes, units: x.units }, ns), { proc: x.proc || {} }); }
  function storedText(lk, l) { const m = l && l.made; return m ? ORD.buildText(ORD.buildLines(lk, m, ORD.unitNames(m.names, m.count))) : ''; }
  function keyName(k, lk, b) {
    if (/^u:/.test(k)) return k.slice(2) + '’s line';
    const r = ORD.buildRows(lk, b).find((x) => x.k === k), p = /^decal(\d+)$/.exec(k);
    return 'The ' + (r ? r.name : p ? 'Decal press ' + p[1] : k === 'tapeA' ? 'anode catalyst tape' : k === 'tapeC' ? 'cathode catalyst tape' : 'sample catalyst loading') + ' line';
  }
  function buildVM(C, l, lk, x, ns, ar, nmShown) {
    const base = 'lines.' + l.id, val = (e) => (e && e.target ? e.target.value : e);
    const cur = () => (((C.sheet() || {}).d || {}).lines || {})[l.id] || {};
    const setLine = (patch) => C.setDraftPath(base, Object.assign({}, cur(), patch));
    const bd = x.b || {}, bk = ORD.buildKind(lk), w = ORD.madeWords(lk);
    const field = (k, aria, v, on, f, num) => ({ k: k, aria: ar(aria), v: v, on: on, ph: (f && f.ph) || '', mode: num ? 'decimal' : 'text',
      cls: 'in' + (num ? ' num ord-bn' : f && f.w === 'm' ? ' ord-bm' : f && f.w === 'w' ? ' ord-bw' : ' ord-bc') });
    /* the decal presses (December 2, canvas row 9): another with all the same inputs, every unit going through each in
       order (D-3); one after the first taken out, those after it move up */
    const presses = ORD.pressKeys(bd), uw = ORD.UNIT_WORD[lk] || 'unit';
    const addPress = () => { const b = Object.assign({}, cur().b || {}); b['decal' + (ORD.pressKeys(b).length + 1)] = {}; setLine({ b: b }); };
    const removePress = (n) => {
      const b = Object.assign({}, cur().b || {}), ks = ORD.pressKeys(b);
      for (let i = n - 1; i < ks.length - 1; i++) b[ks[i]] = b[ks[i + 1]];
      delete b[ks[ks.length - 1]];
      setLine({ b: b });
    };
    const rows = ORD.buildRows(lk, bd).map((r) => {
      const o = bd[r.k], glue = r.k === 'glue', on = glue && !!(o && typeof o === 'object' && o.on);
      const get = (k) => (r.proc ? str((x.proc || {})[r.proc]) : k ? str(o && typeof o === 'object' ? o[k] : '') : str(o && typeof o === 'object' ? '' : o));
      const set = (k) => (r.proc ? (e) => C.setDraftPath(base + '.proc.' + r.proc, val(e)) : (e) => C.setDraftPath(base + '.b.' + r.k + (k ? '.' + k : ''), val(e)));
      /* a pressure's or a size's unit, picked beside it (D-1, D-2): a new box starts at ORD.UNIT_NEW's */
      const units = (f) => (f.units ? { aria: ar(f.what + ' units'), v: ORD.unitOf(o, f, ORD.UNIT_NEW[f.k]), on: set(f.uk), opts: f.units.map((u) => ({ v: u, label: u })) } : null);
      const fields = r.f.map((f) => (f.pair
        ? { k: 'bf-' + r.k + '-' + f.k, sub: f.sub, unit: f.unit || '', units: units(f), pair: true, one: false,
          a: field('a', f.what + ' length', get(f.pair[0]), set(f.pair[0]), f, true), b: field('b', f.what + ' width', get(f.pair[1]), set(f.pair[1]), f, true) }
        : Object.assign(field('bf-' + r.k + '-' + (f.k || 'v'), f.what, get(f.k), set(f.k), f, !!f.chk || !!r.proc), { sub: f.sub || '', unit: f.unit || '', units: units(f), pair: false, one: true })));
      return { k: 'br-' + l.id + '-' + r.k, label: r.name, sub: r.sub || '', fields: glue && !on ? [] : fields,
        check: r.check ? { label: r.check, aria: ar(r.check), on: on, toggle: (e) => C.setDraftPath(base + '.b.glue.on', !!(e && e.target ? e.target.checked : !on)) } : null,
        none: glue && !on ? 'Ticked, its solution, layers and blade height show.' : '',
        rm: r.n > 1 ? { aria: ar('Remove decal press ' + r.n), title: 'Remove this press', go: () => removePress(r.n) } : null };
    });
    const old = ORD.procOld(lk).map((p) => ({ k: 'bo-' + p[0], label: p[1], v: (l.made && l.made.proc || {})[p[0]] })).filter((y) => y.v != null && y.v !== '')
      .map((y) => ({ k: y.k, label: y.label, value: typeof y.v === 'number' ? ORD.qtyText(y.v) : String(y.v) }));
    const m = l.made || {}, kept = !!(m.build || m.tapes || m.units);
    const closed = old.length > 0 && !kept && !x.open;
    /* each unit: the tapes once (one of each at least), then a row per name */
    let units = null;
    if (bk === 'all') {
      const tp = x.tapes || {}, us = x.units || {}, uw = ORD.UNIT_WORD[lk] || 'unit';
      const tapes = (s) => (Array.isArray(tp[s]) && tp[s].length ? tp[s] : [{ id: s + '0' }]);
      const setTapes = (s, f) => { const c = cur(), t = Object.assign({}, c.tapes || {}); t[s] = f(Array.isArray(t[s]) && t[s].length ? t[s] : [{ id: ORD.newId('tp') }]); setLine({ tapes: t }); };
      const setU = (n, k) => (e) => { const c = cur(), U = Object.assign({}, c.units || {}); U[n] = Object.assign({}, U[n] || {}, { [k]: val(e) }); setLine({ units: U }); };
      const tapeRows = [];
      [['a', 'Anode catalyst tape', 'anode'], ['c', 'Cathode catalyst tape', 'cathode']].forEach(([s, name, word]) => {
        const L = tapes(s);
        L.forEach((t, i) => {
          const nth = L.length > 1 ? ['First', 'Second', 'Third', 'Fourth', 'Fifth'][i] || 'Next' : '', who = (nth ? nth.toLowerCase() + ' ' : '') + word + ' tape';
          const tf = (k, sub, aria, num, unit) => Object.assign(field('tf-' + k, aria, str(t[k]), (e) => setTapes(s, (A) => A.map((y, j) => (j === i ? Object.assign({}, y, { [k]: val(e) }) : y))), null, num),
            { sub: sub, unit: unit || '', pair: false, one: true });
          tapeRows.push({ k: 'bt-' + l.id + '-' + s + i, label: name, sub: nth,
            fields: [tf('name', 'Name', who.charAt(0).toUpperCase() + who.slice(1) + ' name'), tf('sp', 'Catalyst species', who.charAt(0).toUpperCase() + who.slice(1) + ' catalyst species'),
              tf('load', 'Catalyst loading', who.charAt(0).toUpperCase() + who.slice(1) + ' catalyst loading, mg/cm²', true, 'mg/cm²')],
            rm: i ? { aria: ar('Remove the ' + who), title: 'Remove this tape', go: () => setTapes(s, (A) => A.filter((y, j) => j !== i)) } : null });
        });
      });
      const tapeName = (t, j, word) => String(t.name || '').trim() || (word === 'anode' ? 'Anode' : 'Cathode') + ' tape ' + (j + 1);
      const rowsU = ns.map((n, i) => {
        const u = us[n] || {};
        const side = (s, word) => {
          const L = tapes(s), t = L.find((y) => y.id === u['t' + s]) || L[0], worked = ORD.workedLoad(t && t.load, u[s]), typed = str(u[s + 'L']);
          return {
            pct: field('up', n + ' ' + word + ' decal, %', str(u[s]), setU(n, s), null, true),
            load: Object.assign(field('ul', n + ' ' + word + ' catalyst loading, mg/cm²', typed.trim() ? typed : worked, setU(n, s + 'L'), null, true),
              typed.trim() ? { entered: true, cls: 'in num ord-bn ord-uent', fx: 'Entered', reset: { aria: ar(worked ? n + ': use the worked-out ' + worked : n + ': clear the typed ' + word + ' loading'), go: () => setU(n, s + 'L')('') } }
                : { entered: false, cls: 'in num ord-bn ord-ucalc', fx: worked ? str(t.load).trim() + ' × ' + str(u[s]).trim() + '%' : '', reset: null }),
            tape: { aria: ar(n + ' ' + word + ' tape'), v: t.id, on: setU(n, 't' + s), opts: L.map((y, j) => ({ v: y.id, label: tapeName(y, j, word) })) }   // shown with two tapes or more (colA, colC)
          };
        };
        return { k: 'uu-' + l.id + '-' + i, name: n, a: side('a', 'anode'), c: side('c', 'cathode'), note: field('un', n + ' notes', str(u.note), setU(n, 'note'), null, false) };
      });
      const two = tapes('a').length > 1 || tapes('c').length > 1;
      units = {
        k: 'uu-' + l.id, title: 'Each ' + uw, col: uw.charAt(0).toUpperCase() + uw.slice(1), sub: 'A row per name in ' + lowerFirst(w.names),
        tapes: tapeRows, colA: tapes('a').length > 1, colC: tapes('c').length > 1,
        addA: () => setTapes('a', (A) => A.concat([{ id: ORD.newId('tp') }])), addC: () => setTapes('c', (A) => A.concat([{ id: ORD.newId('tp') }])),
        hint: two ? 'With two tapes for an electrode, each ' + uw + ' picks its own.' : 'Every ' + uw + ' uses these tapes. Add one when some used another.',
        rows: rowsU, has: rowsU.length > 0, none: 'Name the ' + uw + 's above, or give the number made, for a row each.',
        loadHint: 'A dashed loading is worked out: the tape’s loading × the decal %. Type over it to enter a measured one.',
        capped: rowsU.length >= ORD.UNITS_MAX ? 'The first ' + ORD.UNITS_MAX + ' are listed.' : ''
      };
    }
    return {
      k: 'bb-' + l.id, rows: rows, old: old.length ? { k: 'bo-' + l.id, title: 'Process record, as recorded (read only)', items: old } : null,
      closed: closed, shown: !closed, open: () => setLine({ open: true }),
      openHint: 'Opens the rows' + (bk === 'all' ? ' and a row per ' + (ORD.UNIT_WORD[lk] || 'unit') : '') + '. Their lines go above the note typed before.',
      sub: 'In the order the note lists them. Leave out what doesn’t apply.', units: units,
      press: bk === 'all' ? { k: 'bp-' + l.id, add: addPress,
        hint: presses.length > 1 ? 'Every ' + uw + ' goes through each press, in this order.' : 'Add one when the protocol presses each ' + uw + ' again.' } : null
    };
  }
  /* the Production notes box: what the inputs write, followed into the note as typed (N-1), and what's asked */
  function noteVM(C, l, lk, x, ns, ar) {
    const base = 'lines.' + l.id, cur = () => (((C.sheet() || {}).d || {}).lines || {})[l.id] || {};
    const made = buildMade(lk, x, ns), lines = ORD.buildLines(lk, made, ns);
    const started = !!x.from || ORD.buildText(lines) !== storedText(lk, l);
    const r = started ? ORD.noteFollow(x.notes || '', x.from || {}, lines) : { v: x.notes || '', from: null, both: [], wrote: [] };
    const setNote = (v) => C.setDraftPath(base, Object.assign({}, cur(), { notes: v }, started ? { from: r.from } : {}));
    const answer = (k, use) => { const c = cur(), a = ORD.noteAnswer(c.notes || '', c.from || {}, lines, k, use); C.setDraftPath(base, Object.assign({}, c, { notes: a.v, from: a.from })); };
    const theirs = {};
    Object.keys(r.from || {}).forEach((k) => { theirs[r.from[k]] = 1; });
    const hand = started ? r.v.split('\n').filter((t) => t.trim() && !theirs[t]).length : 0;
    const was = x.from || {}, fresh = !Object.keys(was).length, one = r.wrote.length === 1 ? r.wrote[0] : '';
    const said = started && r.wrote.length && r.v !== String((l.made && l.made.notes) || '')
      ? (fresh ? 'Wrote ' + F.plural(r.wrote.length, 'line') + ' from the inputs.' : !one ? 'The inputs changed ' + r.wrote.length + ' lines.'
        : r.from[one] == null ? 'Took out ' + lowerFirst(keyName(one, lk)) + ': its input is blank now.'
          : (Object.prototype.hasOwnProperty.call(was, one) ? 'Rewrote ' : 'Wrote ') + lowerFirst(keyName(one, lk, made.build)) + ' from the inputs.')
        + (hand ? ' Kept ' + (hand === 1 ? 'the line' : hand + ' lines') + ' typed by hand.' : '')
      : '';
    return {
      v: r.v, set: setNote, tag: started ? 'Follows the inputs' : r.v.trim() ? 'Typed by hand' : '', sub: hand ? F.plural(hand, 'line') + ' typed by hand' : '', said: said,
      both: r.both.map((c) => {
        const nm = keyName(c.k, lk, made.build), known = Object.prototype.hasOwnProperty.call(was, c.k);
        return {
          k: 'nb-' + l.id + '-' + c.k, mine: c.mine || '', hasMine: c.mine != null, theirs: c.theirs || '', hasTheirs: c.theirs != null,
          words: c.mine == null ? nm + ' was taken out by hand, and its inputs changed since.' : c.theirs == null ? nm + ' was edited by hand, and its inputs no longer write it.'
            : known ? nm + ' was edited by hand, and its inputs changed since.' : nm + ' was typed by hand before the inputs wrote it.',
          use: { label: c.mine == null ? 'Put the line back' : c.theirs == null ? 'Take the line out' : 'Use the inputs’ line', aria: ar(nm + ': ' + (c.mine == null ? 'put it back' : c.theirs == null ? 'take it out' : 'use the inputs’ line')), go: () => answer(c.k, true) },
          keep: { label: c.mine == null ? 'Leave it out' : 'Keep the edited line', aria: ar(nm + ': ' + (c.mine == null ? 'leave it out' : 'keep the edited line')), go: () => answer(c.k, false) }
        };
      })
    };
  }
  function openUpdate(C, id) {
    const o = byId(C, id);
    if (!o) return;
    const lines = {};
    (o.lines || []).forEach((l) => {
      const m = l.made || {}, proc = {};
      Object.keys(m.proc || {}).forEach((k) => { proc[k] = str(m.proc[k]); });
      lines[l.id] = Object.assign({ names: m.names != null ? m.names : null, count: m.count != null ? str(m.count) : str(l.qty), proc: proc, dims: specDraft(m.dims), dimsText: m.dimsText || '', notes: m.notes || '' },
        ORD.buildKind(ORD.lineKind(P(C), l)) ? buildDraft(m) : {});
    });
    pushOr(C, 'ord.update', { id: id }, { lines: lines, finished: iso(o.made && o.made.finishedOn), shipOn: '', exporterRef: '', carrier: '', tracking: '', site: {} }, (X) => openUpdate(X, id));
  }
  /* the names each line's items take: an older order not shipped, its customer's next CT names, given when the update is
     saved (December 1); one that shipped, from the PO number, with the counts as typed (its labels and certificates) */
  function updNames(C, o, d) {
    if (ORD.snOpen(o)) return ORD.snNext(docOf(C), P(C), o);
    return ORD.madeNames(P(C), Object.assign({}, o, { lines: (o.lines || []).map((l) => Object.assign({}, l, { made: { count: num(((d.lines || {})[l.id] || {}).count) } })) }));
  }
  function updPlan(C, o, d) {
    const v = viewOf(C, o);
    const fin = String(d.finished || '').trim() ? isoDay(d.finished) : null;
    const shipOn = String(d.shipOn || '').trim() ? isoDay(d.shipOn) : null;
    /* a step is marked when the order reaches it, as on the order sheet: the finished date marks the steps done by hand
       before shipping, from the one the order is at (Built and Factory acceptance for a system, Patch 3), each with its
       targets met; then Shipped; then the steps after it, Installed and Site acceptance, each by its own date */
    const shipIdx = v.rows.findIndex((r) => r.step.done === 'shipped');
    const isPre = (r) => !!r && r.team === 'tech' && r.step.done === 'manual' && (shipIdx < 0 || r.i < shipIdx);
    const mrow0 = v.rows.find((r) => isPre(r) && !r.done) || null;
    const mrows = [];
    if (mrow0 && v.cur === mrow0.i) for (let i = mrow0.i; i < v.rows.length && isPre(v.rows[i]) && !v.rows[i].done; i++) mrows.push(v.rows[i]);
    const tcs = mrows.map((r) => ({ r: r, tc: targetCheck(C, o, r.id) })).filter((x) => x.tc);
    const short = tcs.find((x) => !x.tc.all) || null;
    const mrow = mrows.length ? mrows[mrows.length - 1] : null;
    const tc = short ? short.tc : null;
    const markBuild = fin != null && mrows.length > 0 && !short;
    const srow = v.rows.find((r) => r.step.done === 'shipped' && !r.done);
    const after = markBuild ? v.rows.find((r) => !r.done && r.i > mrow.i) : null;
    const shipNow = !!srow && (v.cur === srow.i || (!!after && after.i === srow.i));
    const si = ORD.shipInfo(o);
    const doShip = shipOn != null && !si.all && shipNow;
    const post = shipIdx < 0 ? [] : v.rows.filter((r) => r.team === 'tech' && r.step.done === 'manual' && r.i > shipIdx);
    const doneNow = {};
    if (markBuild) mrows.forEach((r) => { doneNow[r.i] = 1; });
    if (doShip && srow) doneNow[srow.i] = 1;
    const nextOpen = () => { for (let i = 0; i < v.rows.length; i++) if (!v.rows[i].done && !doneNow[i]) return i; return -1; };
    const site = post.map((r) => { const t = String(((d.site || {})[r.id]) || '').trim(); return { r: r, on: t ? isoDay(t) : null, bad: !!t && isoDay(t) == null, mark: false }; });
    site.forEach((x) => {
      if (x.r.done || x.on == null || x.r.i !== nextOpen()) return;
      const t2 = targetCheck(C, o, x.r.id);
      if (t2 && !t2.all) return;
      x.mark = true; doneNow[x.r.i] = 1;
    });
    return { v: v, fin: fin, shipOn: shipOn, mrow0: mrow0, mrow: mrow, mrows: mrows, tc: tc, short: short, markBuild: markBuild, si: si, srow: srow, shipSoon: !!srow && (v.cur === srow.i || !!mrow), doShip: doShip, site: site };
  }
  function updateVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Technical update', sub: 'This order no longer exists.' };
    const d = s.d || {}, Pf = P(C), dl = (id) => (d.lines || {})[id] || {};
    const kind = ORD.orderKind(Pf, o), mw = ORD.madeWords(kind);
    const many = (o.lines || []).length > 1;
    const names = updNames(C, o, d);
    const pl = updPlan(C, o, d);
    const bind = (path) => (e) => C.setDraftPath(path, e && e.target ? e.target.value : '');
    const lines = (o.lines || []).map((l, i) => {
      const lk = ORD.lineKind(Pf, l), w = ORD.madeWords(lk), x = dl(l.id), base = 'lines.' + l.id + '.';
      const pre = many ? 'Line ' + (i + 1) + ' ' : '';
      const ar = (x) => (pre ? pre + lowerFirst(x) : x);   // its name as shown; with several lines, "Line 2 …"
      const mdims = ORD.madeOf(lk, l.spec);
      const nmShown = x.names == null ? (l.made && String(l.made.names || '').trim() ? l.made.names : names[l.id] || '') : x.names;
      const bk = ORD.buildKind(lk), ns = bk ? ORD.unitNames(nmShown, x.count) : [];
      const nt = bk ? noteVM(C, l, lk, x, ns, ar) : null;
      const onNames = (e) => {   /* renaming a unit renames its row (December 2): the same number of names, each in its place */
        const v = e && e.target ? e.target.value : '', c = (((C.sheet() || {}).d || {}).lines || {})[l.id] || {};
        const was = ORD.unitNames(c.names == null ? nmShown : c.names, c.count), now = ORD.unitNames(v, c.count);
        const U = Object.assign({}, c.units || {});
        if (bk === 'all' && was.length === now.length) was.forEach((n, j) => { if (n !== now[j] && U[n]) { U[now[j]] = U[n]; delete U[n]; } });
        C.setDraftPath('lines.' + l.id, Object.assign({}, c, { names: v }, bk === 'all' ? { units: U } : {}));
      };
      return {
        build: bk ? buildVM(C, l, lk, x, ns, ar, nmShown) : null, problem: bk ? ORD.buildProblem(lk, buildMade(lk, x, ns), ns) : '',
        k: 'ul-' + l.id, title: 'Line ' + (i + 1) + ' · ' + ORD.lineText(Pf, l), showTitle: many, what: w.what, fromKey: many ? 'Line ' + (i + 1) : 'Quantity',
        qty: ORD.qtyText(l.qty, l.unit) + (l.unit ? '' : ' × ' + ORD.lineName(Pf, l)), dims: ORD.specWords(Pf, l), hasDims: !!ORD.specWords(Pf, l),
        namesLabel: w.names, names: nmShown, onNames: onNames, namesAria: ar(w.names),   // named since it opened: those
        namesHint: o.serials || (ORD.snOpen(o) && !names[l.id]) ? 'One name a unit, counting on for each customer. Rename any; “CT-1 thru CT-10” reads as each of the ten.'   // November 19
          : ORD.snOpen(o) ? 'Its customer’s next serial numbers, one per unit, given when you save. Rename any; “CT-1 thru CT-10” reads as each of the ten.'   // an older order (December 1)
          : w.fromRef && o.ref && (o.shipments || []).length ? 'Shipped before serial numbers, named from the PO number and a count: its labels and certificate keep these.'   // as it shipped (December 1)
          : w.fromRef && o.ref ? 'Named from the PO number and a count, as before serial numbers.' : w.fromRef ? 'Made from the PO number once the order has one in the new format.' : 'Their own serial series.',
        countLabel: w.count, count: str(x.count), onCount: bind(base + 'count'), countAria: ar(w.count),
        countHint: (ORD.madeLog(o, l).length ? 'So far ' + logWords(C, ORD.madeLog(o, l)) + '. ' : '') + 'A new count is dated by the finished date, or today.',
        proc: ORD.procNow(lk).map((p) => ({ k: 'up-' + l.id + '-' + p[0], label: p[1], aria: ar(p[1]), v: str((x.proc || {})[p[0]]), isNum: p[2] === 'num', on: bind(base + 'proc.' + p[0]) })),   // N-3 (December 2)
        mdims: mdims.map((f) => ({ k: 'ud-' + l.id + '-' + f.key, label: f.made, many: f.axes.length > 1,
          axes: f.axes.map((a) => ({ k: a, label: (f.axes.length > 1 ? ORD.AXIS_WORD[a] : f.made) + ', ' + f.unit, aria: ar(f.axes.length > 1 ? f.made + ', ' + ORD.AXIS_WORD[a].toLowerCase() + ', ' + f.unit : f.made + ', ' + f.unit), v: str(((x.dims || {})[f.key] || {})[a]), on: bind(base + 'dims.' + f.key + '.' + a) })) })),
        freeDims: !mdims.length, dimsText: x.dimsText || '', onDimsText: bind(base + 'dimsText'), dimsTextAria: ar('Dimensions as made'),
        notesLabel: w.notes, notes: nt ? nt.v : x.notes || '', notesAria: ar(w.notes), notesRows: richRows(nt ? nt.v : x.notes, 70, 3, 12), nt: nt,
        onNotes: (e) => { richSeen(C, 'rt-upd-' + l.id, e); if (nt) nt.set(e && e.target ? e.target.value : ''); else bind(base + 'notes')(e); },
        rt: richEd(C, 'rt-upd-' + l.id, nt ? nt.v : x.notes || '', (v) => (nt ? nt.set(v) : C.setDraftPath(base + 'notes', v)))
      };
    });
    const step = pl.mrow, marks = F.list(pl.mrows.map((r) => r.name));
    const shipI = pl.v.rows.findIndex((r) => r.step.done === 'shipped');
    const pre = pl.v.rows.filter((r) => r.team === 'tech' && r.step.done === 'manual' && (shipI < 0 || r.i < shipI));
    const preDone = !pl.mrow0 && pre.length && pre.every((r) => r.done) ? pre[pre.length - 1] : null;
    const finHint = !pl.mrow0 ? (o.steps || []).some((x) => x.done === 'manual') ? 'Its step is done.' : 'Its process has no step marked by hand.'
      : !step ? 'Marks ' + pl.mrow0.name + ' once the order reaches it.'
      : pl.short ? pl.short.r.name + ' waits: ' + pl.tc.met + ' of ' + F.plural(pl.tc.total, 'target') + ' met. Mark it from its step with a note.' : 'Marks ' + marks + '.';
    const si = pl.si;
    const says = [];
    if (pl.markBuild) says.push(marks + ' on ' + dW(C, pl.fin));
    if (pl.doShip) says.push((((pl.v.rows.find((r) => r.step.done === 'shipped') || {}).name) || 'Shipped') + ' on ' + dW(C, pl.shipOn));
    pl.site.forEach((x) => { if (x.mark) says.push(x.r.name + ' on ' + dW(C, x.on)); });
    /* on site (Patch 3): installed and site acceptance, technical's own steps after shipping */
    const site = pl.site.map((x) => ({
      k: 'us-' + x.r.id, label: x.r.step.doneLabel || x.r.name, v: (d.site || {})[x.r.id] || '', on: C.bindDraftPath('site.' + x.r.id), open: !x.r.done, done: x.r.done,
      doneText: x.r.done ? 'Done ' + dW(C, x.r.on) + (x.r.by ? ' by ' + F.name(x.r.by) : '') : '',
      hint: x.mark ? 'Marks ' + x.r.name + '.' : 'Marks ' + x.r.name + ' once the order reaches it.'
    }));
    const shipped = (o.shipments || []).map((sh) => dW(C, sh.on) + (sh.carrier ? ', ' + sh.carrier : '') + (sh.exporterRef ? ', exporter ref ' + sh.exporterRef : '')).join('; ');
    const abroad = !!(o.shipTo && String(o.shipTo.country || '').trim() && !isUs(o.shipTo.country));
    const res = resultRows(C, o);
    return {
      results: res || [], hasResults: !!(res && res.length), noResults: !(res && res.length) && (o.requirements || []).length > 0,
      noResultsText: 'Each requirement’s result shows here once the order is tracked in Execution: its readings go on the targets, as today.',
      gone: false, title: 'Technical update', sub: 'Update ' + ORD.label(o) + ' · ' + (o.customer || '') + ' · ' + objName(C, o.deliveringObjectiveId),
      reqs: o.customerReqs || '', hasReqs: !!o.customerReqs, checks: (o.requirements || []).map((q) => q.name).filter(Boolean).join(', '), hasChecks: (o.requirements || []).length > 0,
      lines: lines,
      finLabel: mw.done, finished: d.finished || '', onFinished: C.bindDraft('finished'), finHint: finHint,
      /* the steps before shipping all done (a system's Factory acceptance by its gate, Built with it): said, as on site */
      finDone: !!preDone, finOpen: !preDone, finDoneText: preDone ? (preDone.skipped ? 'Skipped' : 'Done ' + dW(C, preDone.on) + (preDone.by ? ' by ' + F.name(preDone.by) : '')) : '',
      site: site, hasSite: site.length > 0,
      canShip: !si.all && pl.shipSoon, shipped: shipped ? 'Shipped ' + shipped + '.' : '', hasShipped: !!shipped,
      shipLater: !si.all && !pl.shipSoon ? 'The ship date is recorded here once the order reaches ' + ((pl.srow && pl.srow.name) || 'Shipped') + '.' : '', hasShipLater: !si.all && !pl.shipSoon,
      shipOn: d.shipOn || '', onShipOn: C.bindDraft('shipOn'), shipHint: si.some ? 'Ships what is left; Record shipment ships part.' : 'Marks Shipped.',
      exporterRef: d.exporterRef || '', onExporterRef: C.bindDraft('exporterRef'), exportHint: abroad ? 'Shipping to ' + o.shipTo.country + ': it goes on the commercial invoice.' : 'For shipments abroad; it goes on the commercial invoice.',
      carrier: d.carrier || '', onCarrier: C.bindDraft('carrier'), tracking: d.tracking || '', onTracking: C.bindDraft('tracking'),
      says: says.length ? 'Saving marks ' + F.list(says) + '.' : 'Saving records what was made. It marks no step yet.',
      save: () => saveUpdate(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveUpdate(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return;
    const d = s.d || {}, Pf = P(C);
    const pl = updPlan(C, o, d);
    if (String(d.finished || '').trim() && pl.fin == null) { C.sheetErr('The finished date must be a date.'); return; }
    if (String(d.shipOn || '').trim() && pl.shipOn == null) { C.sheetErr('The ship date must be a date.'); return; }
    const badSite = pl.site.find((x) => x.bad);
    if (badSite) { C.sheetErr((badSite.r.step.doneLabel || badSite.r.name) + ' must be a date.'); return; }
    const names = updNames(C, o, d);
    /* an older order not shipped (December 1): the lines offered their customer's next CT names, left as they were, take
       them from the document as it is when saved, so two at once never share one; a line left as it was keeps names
       given since the update opened (from Settings, or another page) */
    const open = ORD.snOpen(o), giveTo = [], untouched = [];
    const made = {};
    for (let i = 0; i < (o.lines || []).length; i++) {
      const l = o.lines[i], x = (d.lines || {})[l.id] || {}, lk = ORD.lineKind(Pf, l), at = (o.lines.length > 1 ? 'Line ' + (i + 1) + ': ' : '');
      const m = {};
      if (x.names == null) untouched.push(l.id);
      if (open && x.names == null && names[l.id]) giveTo.push(l.id);
      const nm = x.names == null ? (open ? '' : names[l.id] || '') : String(x.names).trim();
      if (nm) m.names = nm;
      const cTxt = String(x.count == null ? '' : x.count).trim();
      if (cTxt) { const c = num(cTxt); if (c == null || c < 0) { C.sheetErr(at + 'the number made must be a number.'); return; } m.count = c; }
      const proc = {};
      for (const p of ORD.procOf(lk)) {
        const t = String((x.proc || {})[p[0]] == null ? '' : x.proc[p[0]]).trim();
        if (!t) continue;
        if (p[2] === 'num') { const n = num(t); if (n == null) { C.sheetErr(at + p[1] + ' must be a number.'); return; } proc[p[0]] = n; } else proc[p[0]] = t;
      }
      if (Object.keys(proc).length) m.proc = proc;
      const dims = fieldsRead(ORD.madeOf(lk, l.spec).map((f) => Object.assign({}, f, { tol: false })), x.dims);
      for (const f of ORD.madeOf(lk, l.spec)) { const p = ORD.sizesProblem(Object.assign({}, f, { label: f.made }), dims[f.key]); if (p) { C.sheetErr(at + p); return; } }
      if (Object.keys(dims).length) m.dims = dims;
      if (String(x.dimsText || '').trim()) m.dimsText = String(x.dimsText).trim();
      if (String(x.notes || '').trim()) m.notes = String(x.notes).trim();
      if (ORD.buildKind(lk)) {   /* how it was made and its units (December 2): checked, kept as typed, written into the note */
        const nmShown = x.names == null ? (l.made && String(l.made.names || '').trim() ? l.made.names : names[l.id] || '') : x.names;
        const ns = ORD.unitNames(nmShown, x.count), dm = buildMade(lk, x, ns);
        const pb = ORD.buildProblem(lk, dm, ns);
        if (pb) { C.sheetErr(at + pb); return; }
        ['build', 'tapes', 'units'].forEach((k) => { if (dm[k]) m[k] = dm[k]; });
        const lines = ORD.buildLines(lk, dm, ns);
        if (x.from || ORD.buildText(lines) !== storedText(lk, l)) {
          const st = ORD.noteSettle(x.notes || '', x.from || {}, lines);
          if (st.v.trim()) m.notes = st.v.trim(); else delete m.notes;
          if (Object.keys(st.from).length) m.noteFrom = st.from;
        }
      }
      made[l.id] = m;
    }
    const step = pl.mrow;
    let given = '';
    const ok = change(C, o.id, (oo, x) => {
      oo.lines.forEach((l) => {
        const m = made[l.id];
        if (!m) return;
        if (untouched.indexOf(l.id) >= 0 && l.made && String(l.made.names || '').trim()) m.names = l.made.names;   // named meanwhile: kept
        /* the count kept with its date, for key results on what's made (November 14, row 7) */
        const log = ORD.madeLogNext(oo, l, m.count, pl.fin != null ? pl.fin : x.today);
        if (log.length) m.log = log;
        if (Object.keys(m).length) l.made = Object.assign(m, { at: x.now, by: x.who }); else delete l.made;
      });
      given = giveTo.length && ORD.snOpen(oo) ? ORD.snGive(x.doc, Pf, oo, null, giveTo) : '';   // before a shipment it records
      oo.made = Object.assign({}, oo.made || {}, { at: x.now, by: x.who });
      if (pl.fin != null) oo.made.finishedOn = pl.fin; else delete oo.made.finishedOn;
      const did = given ? ['serial number' + (/,| thru /.test(given) ? 's ' : ' ') + given] : [];
      const markOne = (i, on) => {
        const st = oo.steps[i];
        st.doneOn = on; st.doneAt = x.now; st.doneBy = x.who;
        if (!String(st.note || '').trim()) st.note = 'From the technical update';
        delete st.expectedOn;
        did.push(st.name + ' done');
      };
      if (pl.markBuild) pl.mrows.forEach((r) => markOne(r.i, pl.fin));
      if (pl.doShip) {
        const got = ORD.shippedOf(oo);
        const left = oo.lines.map((l) => ({ lineId: l.id, qty: Math.max(0, (l.qty || 0) - (got[l.id] || 0)) })).filter((y) => y.qty > 0);
        if (left.length) {
          oo.shipments = (oo.shipments || []).concat([{ id: ORD.newId('sh'), on: pl.shipOn, lines: left, carrier: String(d.carrier || '').trim(), tracking: String(d.tracking || '').trim(), exporterRef: String(d.exporterRef || '').trim(), files: [], by: x.who, at: x.now }]);
          if (!oo.shipments[oo.shipments.length - 1].exporterRef) delete oo.shipments[oo.shipments.length - 1].exporterRef;
          did.push('shipped ' + dW(C, pl.shipOn));
        }
      }
      pl.site.forEach((y) => { if (y.mark) markOne(y.r.i, y.on); });
      log(oo, x, 'Recorded the technical update' + (did.length ? ': ' + did.join(', ') : ''));
    });
    if (!ok) return;
    const siteDone = pl.site.filter((y) => y.mark).map((y) => y.r.name);
    C.toast('Technical update saved.' + (given ? ' Serial number' + (/,| thru /.test(given) ? 's ' : ' ') + given + '.' : '') + (pl.markBuild ? ' ' + F.list(pl.mrows.map((r) => r.name)) + (pl.mrows.length > 1 ? ' are' : ' is') + ' done.' : '') + (pl.doShip ? ' Shipped; Sales is asked to confirm delivery.' : '') + (siteDone.length ? ' ' + F.list(siteDone) + (siteDone.length > 1 ? ' are' : ' is') + ' done.' : ''), 'ok');
    C.closeSheet();
  }

  /* ------------------------------------------------------------ order changes */
  function addFile(C, id, name, url) {
    name = String(name || '').trim(); url = String(url || '').trim();
    if (!name && !url) { C.sheetErr('Give the file a name or a link.'); return; }
    if (url && !/^https?:\/\//i.test(url)) { C.sheetErr('A link starts with https://'); return; }
    if (change(C, id, (o, x) => { o.files = (o.files || []).concat([{ id: ORD.newId('f'), name: name || url.replace(/^.*\//, ''), url: url, at: x.now, by: x.who }]); log(o, x, 'Added the file ' + (name || url)); }, 'File added.')) C.setDraft({ fileName: '', fileUrl: '' });
  }
  function removeFile(C, id, fid) {
    const o0 = byId(C, id), f0 = ((o0 && o0.files) || []).find((y) => y.id === fid) || {};
    change(C, id, (o, x) => { const f = (o.files || []).find((y) => y.id === fid); if (!f) return false; o.files = o.files.filter((y) => y.id !== fid); log(o, x, 'Removed the file ' + (f.name || f.url)); }, UNDO.gone('File ' + UNDO.q(f0.name || f0.url), '', 'order:' + id, 'removed'));
  }
  function customer(C, id, ok) {
    const s = C.sheet();
    const d = (s && s.d) || {};
    const fname = String(d.custFileName || '').trim(), furl = String(d.custFileUrl || '').trim();
    if (furl && !/^https?:\/\//i.test(furl)) { C.sheetErr('A link starts with https://'); return; }
    const file = fname || furl ? { id: ORD.newId('f'), name: fname || furl.replace(/^.*\//, ''), url: furl } : null;
    if (ok) {
      change(C, id, (o, x) => {
        if (!o.agreement) return false;
        o.agreement.customer = 'accepted'; o.agreement.customerOn = x.today; o.agreement.customerBy = x.who;
        if (file) { o.agreement.customerFile = file; o.files = (o.files || []).concat([file]); }
        log(o, x, (o.customer || 'The customer') + ' accepted the deviation');
      }, 'Recorded: the customer accepted it.');
      return;
    }
    C.confirm({
      title: 'The customer declined?', ok: 'Record and reopen agreement', danger: false,
      body: 'Technical agreement reopens: change the order to what the customer will accept, and technical answers again. The answer stays in the history.',
      onOk: () => change(C, id, (o, x) => {
        if (!o.agreement) return false;
        const past = Object.assign({}, o.agreement, { customer: 'declined', customerOn: x.today, customerBy: x.who });
        if (file) { past.customerFile = file; o.files = (o.files || []).concat([file]); }
        o.pastAgreements = (o.pastAgreements || []).concat([past]);
        o.agreement = null;
        log(o, x, (o.customer || 'The customer') + ' declined the deviation; Technical agreement reopened');
      }, 'Agreement reopened. Change the order, and technical answers again.')
    });
  }
  function skipStep(C, id, idx) {
    const o = byId(C, id);
    if (!o || !o.steps[idx]) return;
    C.ask({
      title: 'Skip ' + o.steps[idx].name + '?', label: 'Why skip it on this order', placeholder: 'e.g. Standard catalog item', ok: 'Skip step',
      onOk: (val) => {
        const why = String(val || '').trim();
        if (!why) return 'Give a reason; it stays on the order.';
        change(C, id, (oo, x) => { const st = oo.steps[idx]; if (!st) return false; st.skipped = { on: x.today, at: x.now, by: x.who, reason: why }; log(oo, x, 'Skipped ' + st.name + ': ' + why); }, o.steps[idx].name + ' skipped.');
        return '';
      }
    });
  }
  function unskip(C, id, idx) { change(C, id, (o, x) => { const st = o.steps[idx]; if (!st || !st.skipped) return false; delete st.skipped; log(o, x, 'Undid skipping ' + st.name); }, 'Step back in the plan.'); }
  function reopenStep(C, id, idx) {
    change(C, id, (o, x) => { const st = o.steps[idx]; if (!st || st.doneOn == null) return false; ['doneOn', 'doneAt', 'doneBy', 'report', 'note'].forEach((k) => { delete st[k]; }); log(o, x, 'Reopened ' + st.name); }, 'Step reopened.');
  }
  function setExpected(C, id, idx, val) {
    const day = val ? isoDay(val) : null;
    if (val && day == null) { C.sheetErr('Pick a date.'); return; }
    if (change(C, id, (o, x) => {
      const st = o.steps[idx];
      if (!st) return false;
      if (day == null) { if (st.expectedOn == null) return false; delete st.expectedOn; log(o, x, st.name + ': back to its planned date'); return; }
      st.expectedOn = day;
      log(o, x, st.name + ' now expected ' + F.day(day));
    }, day == null ? 'Back to the planned date.' : 'Expected date saved.')) C.setDraft({ expIdx: -1, expDate: '' });
  }
  function cancelOrder(C, id) {
    const o = byId(C, id);
    if (!o) return;
    C.ask({
      title: 'Cancel ' + ORD.label(o) + '?', label: 'Reason', placeholder: 'e.g. ' + (o.customer || 'The customer') + ' withdrew the PO', ok: 'Cancel order',
      body: 'Technical is asked to confirm stopping work. The order leaves the open lists; its history stays.',
      onOk: (val) => {
        const why = String(val || '').trim();
        if (!why) return 'Give a reason; technical sees it.';
        change(C, id, (oo, x) => { oo.cancelled = { at: x.now, on: x.today, by: x.who, reason: why }; log(oo, x, 'Cancelled: ' + why); }, ORD.label(o) + ' cancelled. Technical is asked to confirm stopping work.');
        return '';
      }
    });
  }
  function stopParts(c) {
    const parts = [];
    if (c.tile) parts.push('its tile');
    if (c.gates) parts.push(F.plural(c.gates, 'open gate') + (c.targets ? ' with ' + F.plural(c.targets, 'target') + (c.readings ? ' and ' + F.plural(c.readings, 'reading') : '') : ''));
    return parts;
  }
  function stopWords(c) {
    const parts = stopParts(c);
    if (!parts.length) return '';
    return capitalize(F.list(parts)) + (parts.length > 1 || c.gates > 1 ? ' are' : ' is') + ' removed from Execution' + (c.kept ? '; ' + F.plural(c.kept, 'passed gate') + (c.kept === 1 ? ' stays' : ' stay') + ' as a record' : '') + '.';
  }
  function confirmStop(C, id) {
    const o = byId(C, id);
    if (!o) return;
    const ed = openDoc(C, o);
    const c = ed ? ORD.stopCounts(o, ed) : null;
    const goes = c && (c.tile || c.gates) ? stopParts(c) : null;
    const go = () => change(C, id, (oo, x) => {
      if (!oo.cancelled || oo.cancelled.stoppedAt) return false;
      oo.cancelled.stoppedAt = x.now; oo.cancelled.stoppedBy = x.who;
      const doc = c ? openDoc(C, oo) : null, r = doc ? ORD.stopTracking(oo, doc) : null;
      const w = r ? stopWords(r) : '';
      log(oo, x, 'Confirmed work stopped' + (w ? '. ' + w : ''));
    }, goes ? { msg: 'Confirmed: work stopped. ' + stopWords(c), undo: { back: capitalize(F.list(goes)) + (goes.length > 1 || c.gates > 1 ? ' are' : ' is') + ' back in Execution. Stopping work on ' + ORD.label(o) + ' waits to be confirmed again.', item: 'order:' + id } } : 'Confirmed: work stopped.');
    if (!goes) { go(); return; }
    C.confirm({ title: 'Stop work on ' + ORD.label(o) + '?', body: stopWords(c) + ' The order keeps its history. ' + UNDO.SAY, ok: 'Stop work', danger: true, onOk: go });
  }

  /* ------------------------------------------------------------ answer (technical agreement) */
  /* agreed values for a deviation (board 2.4): the target technical can meet becomes the gate's target; Sales still
     sees what was asked */
  function devFields(q) {
    if (q.type === 'kpi' && q.targetType !== 'binary') return q.direction === 'range' ? [['lo', 'From'], ['hi', 'To']] : [['target', 'Agreed target']];
    if (q.type === 'dim') {
      const fs = q.spec === 'tol' ? [['nominal', 'Nominal'], ['tol', 'Tolerance, ±']] : q.spec === 'max' || q.spec === 'min' ? [['limit', 'Limit']] : [['lo', 'Min'], ['hi', 'Max']];
      if (ORD.dimShape(q) === 'one') return fs;
      /* each size's fields, keyed "L_nominal" (one level in the draft) */
      return [].concat(...ORD.dimAxes(q).map((ax) => fs.map((f) => [ax.key + '_' + f[0], ax.label + ', ' + (f[0] === 'tol' ? '±' : f[1].toLowerCase())])));
    }
    return [];
  }
  function askedVal(q, f) {
    if (q.type === 'kpi') return q.direction === 'range' ? (q.target && typeof q.target === 'object' ? q.target[f] : null) : q.target;
    const m = /^([LWT])_(\w+)$/.exec(f);
    if (m) { const ax = ORD.dimAxes(q).find((x) => x.key === m[1]); return ax ? ax[m[2]] : null; }
    return q[f];
  }
  function devRead(o, tg) {
    const out = {};
    for (const q of (o.requirements || [])) {
      const fs = devFields(q);
      if (!fs.length) continue;
      const vals = {};
      let changed = false;
      for (const fl of fs) {
        const f = fl[0];
        const raw = tg && tg[q.id] && tg[q.id][f] != null ? tg[q.id][f] : askedVal(q, f);
        const n = num(String(raw == null ? '' : raw).trim());
        if (n == null) return { err: (q.name || 'A requirement') + ': the agreed value must be a number.', targets: {} };
        vals[f] = n;
        if (n !== askedVal(q, f)) changed = true;
      }
      if (!changed) continue;
      if (q.type === 'dim' && ORD.dimShape(q) !== 'one') {
        /* every size as agreed, the ones left as asked included */
        const axes = JSON.parse(JSON.stringify(q.axes || {}));
        Object.keys(vals).forEach((f) => { const m = /^([LWT])_(\w+)$/.exec(f); if (m) axes[m[1]] = Object.assign({}, axes[m[1]], { [m[2]]: vals[f] }); });
        out[q.id] = { axes: axes };
      } else out[q.id] = q.type === 'kpi' ? { target: q.direction === 'range' ? { lo: vals.lo, hi: vals.hi } : vals.target } : vals;
    }
    return { err: '', targets: out };
  }
  function agreedPreview(C, o, d, targets) {
    const pv = JSON.parse(JSON.stringify(o));
    const ship = isoDay(d.shipOn);
    /* approved as saving it would be: at once when the one answering is its approver */
    const st = (o.steps || []).find((x) => x.done === 'answer');
    const needs = !!(st && st.approver && st.approver.kind);
    const mine = needs && ORD.approversOf(st, o, P(C), users(C)).indexOf(me(C)) >= 0;
    pv.agreement = { answer: d.answer === 'deviate' ? 'deviate' : 'agree', deviations: '', shipOn: ship != null ? ship : o.shipBy, on: C.D.today, by: me(C), customer: null, approval: needs ? (mine ? { state: 'approved', on: C.D.today, by: me(C) } : { state: 'waiting' }) : null, targets: d.answer === 'deviate' ? targets : null };
    return pv;
  }
  function devText(o, targets) {
    const pv = { requirements: o.requirements, agreement: { answer: 'deviate', targets: targets } };
    return (o.requirements || []).filter((q) => targets[q.id]).map((q) => {
      const sz = sizesAgreed(pv, q);
      return sz ? sz.map((x) => (q.name || 'Requirement') + ' - ' + x.label + ' ' + x.words + ', not ' + x.was).join('; ') : (q.name || 'Requirement') + ' ' + ORD.reqTarget(ORD.agreedReq(pv, q)) + ', not ' + ORD.reqTarget(q);
    }).filter(Boolean).join('; ');
  }
  /* each line as technical reads it: what, how many, custom or not, and its note */
  function lineList(C, o) {
    return (o.lines || []).map((l, j) => ({ k: 'al-' + l.id, n: String(j + 1), text: ORD.lineText(P(C), l), custom: ORD.isCustom(l), note: l.note || '', hasNote: !!String(l.note || '').trim(),
      spec: ORD.specLines(P(C), l).map((x) => ({ k: 'as-' + l.id + '-' + x.group, text: x.group + ': ' + x.text })).concat(ORD.shipsLines(P(C), l).length ? [{ k: 'as-' + l.id + '-ships', text: 'Ships as: ' + ORD.shipsLines(P(C), l).join('; ') }] : []) }));
  }
  function answerVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Answer', sub: 'This order no longer exists.' };
    const v = viewOf(C, o), d = s.d || {};
    const st = v.rows.find((r) => r.step.done === 'answer');
    const req = reqRows(C, o);
    const appr = st ? ORD.approversOf(st.step, o, P(C), users(C)) : [];
    const shipOn = isoDay(d.shipOn);
    const later = shipOn != null && o.shipBy != null && shipOn > o.shipBy && o.firmness !== 'tentative';
    let shipHint;
    if (o.firmness === 'asap') shipHint = 'ASAP: propose the earliest date you can ship. A slip past it makes the order at risk.';
    else if (o.shipBy == null) shipHint = 'No date was asked for: propose the date you can ship.';
    else if (o.firmness === 'need') shipHint = later ? dW(C, shipOn) + ' is after the need date ' + dW(C, o.shipBy) + ', so it goes to ' + (o.customer || 'the customer') + ' as a deviation they must accept.' : 'Same as asked. ' + dW(C, o.shipBy) + ' is a need date, so a later one would go to ' + (o.customer || 'the customer') + ' as a deviation.';
    else if (o.firmness === 'want') shipHint = later ? 'After the want date ' + dW(C, o.shipBy) + ': Sales confirms it with ' + (o.customer || 'the customer') + '.' : 'Same as asked, or earlier. A later date goes to Sales to confirm with the customer.';
    else shipHint = 'A tentative date: plan to it or propose another; it isn’t held to.';
    const seg = (k, label) => ({ k: k, label: label, on: d.answer === k ? 'true' : 'false', pick: () => C.setDraft({ answer: k }) });
    const dv = devRead(o, d.tg);
    const pvOrder = agreedPreview(C, o, d, dv.targets);
    const devReqs = (o.requirements || []).filter((q) => devFields(q).length).map((q) => {
      const t = dv.targets[q.id];
      const fs = devFields(q);
      const field = (fl, label) => ({ k: 'dv-' + q.id + '-' + fl[0], label: label, v: d.tg && d.tg[q.id] && d.tg[q.id][fl[0]] != null ? String(d.tg[q.id][fl[0]]) : str(askedVal(q, fl[0])), on: (e) => C.setDraftPath('tg.' + q.id + '.' + fl[0], e && e.target ? e.target.value : e), aria: (q.name || 'Requirement') + ': ' + (fl[0] === 'target' ? 'agreed target' : fl[1].toLowerCase()) });
      /* a dimension of several sizes: its fields under each size */
      const multi = q.type === 'dim' && ORD.dimShape(q) !== 'one';
      const SHORT = { nominal: 'Nominal', tol: 'Tolerance, ±', limit: 'Limit', lo: 'Min', hi: 'Max' };
      return {
        k: 'dv-' + q.id, name: (q.name || 'Unnamed') + (ORD.reqScope(o, q) ? ' · ' + ORD.reqScope(o, q) : ''), asked: 'Asked ' + ORD.reqTarget(q), cls: 'ord-dv' + (multi ? ' sz' : ''),
        fields: multi ? [] : fs.map((fl) => field(fl, fl[0] === 'target' ? 'Agreed' : fl[1])), notSizes: !multi, isSizes: multi,
        sizes: multi ? ORD.dimAxes(q).map((ax) => ({ k: 'dvz-' + q.id + '-' + ax.key, label: ax.label, aria: (q.name || 'Requirement') + ': ' + ax.label.toLowerCase(), fields: fs.filter((fl) => fl[0].indexOf(ax.key + '_') === 0).map((fl) => field(fl, SHORT[fl[0].slice(2)])) })) : [],
        says: t ? 'Agreed ' + (sizesAgreed(pvOrder, q) ? szWords(sizesAgreed(pvOrder, q)) : ORD.reqTarget(ORD.agreedReq(pvOrder, q))) : 'As asked', saysCls: t ? 'sub tx-warn' : 'sub'
      };
    });
    const tv = d.answer === 'pushback' ? null : answerTrackVM(C, o, pvOrder);
    return {
      gone: false,
      title: (d.answer === 'pushback' ? 'Push back: ' : 'Agree requirements: ') + ORD.label(o),
      sub: (o.customer || '') + ' · from ' + F.name(o.createdBy) + ', ' + dW(C, o.receivedOn) + (st && st.target != null ? ' · ' + (C.D.today > st.target ? 'was due ' : 'due ') + dW(C, st.target) : ''),
      stepOf: 'Order step ' + (st ? st.i + 1 : 2) + ' of ' + v.rows.length,
      lines: ORD.linesText(P(C), o), lineList: lineList(C, o), ship: shipByWords(C, o), reqs: ORD.reqSummary(o), files: fileRows(C, o.files, false), hasFiles: (o.files || []).length > 0,
      spec: req.check.words, sentBack: o.sentBack ? 'Sent back by ' + F.name(o.sentBack.by) + (o.sentBack.note ? ': ' + o.sentBack.note : '') : '', hasSentBack: !!o.sentBack,
      segs: [seg('agree', 'Agree as sent'), seg('deviate', 'Agree with deviations'), seg('pushback', 'Push back')],
      isDeviate: d.answer === 'deviate', isPush: d.answer === 'pushback', isAgree: d.answer !== 'pushback',
      deviations: d.deviations || '', onDeviations: C.bindDraft('deviations'),
      reasons: d.reasons || '', onReasons: C.bindDraft('reasons'),
      shipOn: d.shipOn || '', onShipOn: C.bindDraft('shipOn'), shipHint: shipHint, shipCls: later ? 'hint tx-warn' : 'hint',
      note: d.note || '', onNote: C.bindDraft('note'),
      approverNote: appr.length && d.answer !== 'pushback' ? (appr.indexOf(me(C)) >= 0 ? 'You are also its approver, so this answer approves it too.' : 'The order’s process names ' + appr.map(nameRole).join(' or ') + ' as approver: the step passes when they approve.') : '', hasApproverNote: appr.length > 0 && d.answer !== 'pushback',
      okLabel: d.answer === 'pushback' ? 'Send back to Sales' : 'Record agreement',
      devReqs: devReqs, hasDevReqs: d.answer === 'deviate' && devReqs.length > 0,
      trk: tv, hasTrk: !!tv,
      save: () => saveAnswer(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveAnswer(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return;
    const d = s.d || {};
    const ans = d.answer === 'deviate' || d.answer === 'pushback' ? d.answer : 'agree';
    const shipOn = isoDay(d.shipOn);
    let targets = {}, devAuto = '';
    if (ans === 'pushback') { if (!String(d.reasons || '').trim()) { C.sheetErr('Say why, so Sales can change the order.'); return; } }
    else {
      if (shipOn == null) { C.sheetErr(o.shipBy == null ? 'Propose a ship date.' : 'Pick the agreed ship date.'); return; }
      const later = o.shipBy != null && shipOn > o.shipBy && o.firmness !== 'tentative';
      if (ans === 'agree' && later) { C.sheetErr('A later ship date is a deviation: choose Agree with deviations.'); return; }
      if (ans === 'deviate') {
        const dv = devRead(o, d.tg);
        if (dv.err) { C.sheetErr(dv.err); return; }
        targets = dv.targets;
        devAuto = Object.keys(targets).length ? devText(o, targets) : '';
      }
      if (ans === 'deviate' && !String(d.deviations || '').trim() && !later && !devAuto) { C.sheetErr('Describe the deviations, such as a value you can’t meet.'); return; }
    }
    let made = null, refreshed = null;
    const st = (o.steps || []).find((x) => x.done === 'answer');
    const appr = st ? ORD.approversOf(st, o, P(C), users(C)) : [];
    const needsAppr = !!(st && st.approver && st.approver.kind);
    let msg = '';
    const ok = change(C, o.id, (oo, x) => {
      if (ans === 'pushback') {
        if (oo.agreement && oo.agreement.answer !== 'pushback') oo.pastAgreements = (oo.pastAgreements || []).concat([oo.agreement]);
        oo.agreement = { answer: 'pushback', reasons: String(d.reasons).trim(), on: x.today, at: x.now, by: x.who };
        log(oo, x, 'Pushed back: ' + oo.agreement.reasons);
        msg = 'Sent back to Sales with your reasons.';
        return;
      }
      if (oo.agreement && oo.agreement.answer === 'pushback') oo.pastAgreements = (oo.pastAgreements || []).concat([oo.agreement]);
      const mine = appr.indexOf(x.who) >= 0;
      oo.agreement = {
        answer: ans, deviations: ans === 'deviate' ? (String(d.deviations || '').trim() || devAuto) : '', reasons: '', shipOn: shipOn, note: String(d.note || '').trim(),
        on: x.today, at: x.now, by: x.who, customer: null,
        approval: needsAppr ? (mine ? { state: 'approved', on: x.today, at: x.now, by: x.who, note: 'Answered by the approver' } : { state: 'waiting' }) : null,
        targets: Object.keys(targets).length ? targets : null
      };
      delete oo.sentBack;
      log(oo, x, (ans === 'deviate' ? 'Agreed with deviations' + (oo.agreement.deviations ? ': ' + oo.agreement.deviations : '') : 'Agreed as sent') + ', ship ' + F.day(shipOn) + (needsAppr && !mine ? '. Waiting for approval' : ''));
      const later = oo.shipBy != null && shipOn > oo.shipBy && oo.firmness !== 'tentative';
      msg = needsAppr && !mine ? 'Agreement recorded. Waiting for ' + (appr.length ? names(appr) : 'its approver') + ' to approve.'
        : ans === 'deviate' || later ? 'Agreement recorded. Sales is asked to confirm the deviation with ' + (oo.customer || 'the customer') + '.' : 'Agreement recorded.';
      /* the tile and gates: brought in line with this answer when they exist, else made by the order's rule (its
         objective's for its process, or its own), once */
      const ed = openDoc(C, oo);
      if (ed && ORD.bound(oo, ed)) {
        refreshed = ORD.refreshTracking(oo, ed, P(C), users(C));
        if (refreshed.added || refreshed.changed || refreshed.removed || refreshed.planned) log(oo, x, 'Its gates follow the new answer' + (refreshed.removed ? '; ' + F.plural(refreshed.removed, 'target') + ' removed' + (refreshed.readings ? ' with ' + F.plural(refreshed.readings, 'reading') : '') : ''));
      } else if (ed && !(oo.tracking && oo.tracking.madeOn != null)) {
        const rule = ORD.ruleFor(x.doc, oo);
        if (makesAny(rule)) {
          made = ORD.applyTracking(oo, ed, rule, trackOpts(C, oo));
          log(oo, x, (madeWords(made).trim() || 'Nothing made in Execution.').replace(/\.$/, '') + (rule.source === 'custom' ? ', its own way.' : rule.source === 'rule' ? ', by the rule.' : '.'));
        }
        oo.tracking = Object.assign({}, oo.tracking || {}, { madeOn: x.today, madeAt: x.now, madeBy: x.who });
      }
    });
    if (!ok) return;
    C.toast(msg + (made ? madeWords(made) : refreshed && (refreshed.added || refreshed.changed || refreshed.removed || refreshed.planned) ? ' Its gates and targets follow this answer.' : ''), 'ok');
    C.closeSheet();
  }

  /* ------------------------------------------------------------ approve */
  function approveVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Approve', sub: 'This order no longer exists.' };
    const v = viewOf(C, o), d = s.d || {}, a = o.agreement || {};
    const st = v.rows.find((r) => r.step.done === 'answer');
    const owner = v.techOwners.indexOf(me(C)) >= 0 || v.salesOwners.indexOf(me(C)) >= 0;
    const req = reqRows(C, o);
    const seg = (k, label) => ({ k: k, label: label, on: d.choice === k ? 'true' : 'false', pick: () => C.setDraft({ choice: k }) });
    const sd = objOf(C, o.salesObjectiveId), dd = objOf(C, o.deliveringObjectiveId);
    return {
      gone: false,
      title: 'Approve technical agreement',
      sub: ORD.label(o) + ', ' + (o.customer || '') + '. Order step ' + (st ? st.i + 1 : 2) + ' of ' + v.rows.length + (st && st.target != null ? ', due ' + wkDay(C, st.target) : ''),
      lede: (o.processName || 'The process') + ' names ' + (st && st.step.approver && st.step.approver.kind === 'person' ? F.name(st.step.approver.email) : ORD.approverText(st && st.step, o, P(C), users(C)).replace(/^The /, 'the ')) + ' as approver for Technical agreement.' + (owner ? '' : ' You don’t own either objective, so this answer is the only part of the order you can change.'),
      from: 'From ' + F.name(o.createdBy) + ', ' + dW(C, o.receivedOn),
      customer: o.customer || '—', lines: ORD.linesText(P(C), o), value: hideMoney(C) ? '' : ORD.money(v.value), hasValue: !hideMoney(C), ship: shipByWords(C, o), reqs: ORD.reqSummary(o),
      objectives: (sd ? sd.statement + ', ' + firsts(v.salesOwners) : 'Taken by no objective') + '. Delivered by ' + (dd ? dd.statement + ', ' + firsts(v.techOwners) : 'no objective') + '.',
      files: fileRows(C, o.files, false), hasFiles: (o.files || []).length > 0,
      ansWho: F.first(a.by) + '’s answer', ansWhen: a.on === C.D.today ? 'Today, ' + F.time(a.at || C.now()) : dW(C, a.on),
      answer: a.answer === 'deviate' ? 'Agree with deviations' : 'Agree as sent', deviations: a.deviations || '', hasDeviations: !!a.deviations,
      shipOn: dW(C, a.shipOn) + (a.shipOn === o.shipBy ? ', as asked' : o.shipBy != null ? ', asked ' + dW(C, o.shipBy) : ''),
      spec: req.check.words, note: a.note || '', hasNote: !!a.note,
      segs: [seg('approve', 'Approve'), seg('back', 'Send back to ' + F.first(a.by))],
      choiceHint: d.choice === 'back' ? 'With your note. The order waits on technical again.' : 'Technical agreement passes' + (a.answer === 'deviate' ? ', the deviation goes to Sales to confirm with the customer,' : '') + ' and ' + F.first(o.createdBy) + ' and ' + F.first(a.by) + ' see it.',
      note2: d.note || '', onNote: C.bindDraft('note'),
      okLabel: d.choice === 'back' ? 'Send back' : 'Approve agreement',
      save: () => saveApprove(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveApprove(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return;
    const d = s.d || {};
    const back = d.choice === 'back';
    const note = String(d.note || '').trim();
    if (back && !note) { C.sheetErr('Say what technical should change.'); return; }
    const v = ORD.view(o, env(C));
    if (v.agreement !== 'approval' || v.approvers.indexOf(me(C)) < 0) { C.sheetErr('This agreement isn’t waiting on your approval any more.'); return; }
    const ok = change(C, o.id, (oo, x) => {
      if (!oo.agreement) return false;
      if (back) {
        oo.pastAgreements = (oo.pastAgreements || []).concat([Object.assign({}, oo.agreement, { approval: { state: 'sentback', on: x.today, at: x.now, by: x.who, note: note } })]);
        oo.agreement = null;
        oo.sentBack = { by: x.who, at: x.now, on: x.today, note: note };
        log(oo, x, 'Sent the agreement back to technical: ' + note);
        return;
      }
      oo.agreement.approval = { state: 'approved', on: x.today, at: x.now, by: x.who, note: note };
      log(oo, x, 'Approved technical agreement' + (note ? ': ' + note : ''));
    }, back ? 'Sent back to ' + F.first(o.agreement && o.agreement.by) + ' with your note.' : 'Approved. Technical agreement passes.');
    if (ok) C.closeSheet();
  }

  /* ------------------------------------------------------------ ship */
  function shipVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Record shipment', sub: 'This order no longer exists.' };
    const v = viewOf(C, o), d = s.d || {};
    const st = v.rows.find((r) => r.step.done === 'shipped');
    const tl = s.data.tile || null, bd = boundOf(C, o);
    let all = true, any = false, nowSum = 0;
    const rows = (o.lines || []).map((l) => {
      const got = v.ship.got[l.id] || 0, left = Math.max(0, (l.qty || 0) - got);
      const now = num((d.qty || {})[l.id]);
      if (now == null || now < left - 1e-9) all = false;
      if (now != null && now > 0) { any = true; nowSum += Math.min(now, left); }
      return { k: 'sl-' + l.id, name: ORD.lineName(P(C), l), ordered: ORD.qtyText(l.qty, l.unit), shipped: ORD.qtyText(got, got ? l.unit : ''), left: left, v: str((d.qty || {})[l.id]), on: (e) => C.setDraftPath('qty.' + l.id, e && e.target ? e.target.value : ''), aria: 'Ship now: ' + ORD.lineName(P(C), l) };
    });
    return {
      gone: false,
      stepOf: 'Order step ' + (st ? st.i + 1 : 4) + ' of ' + v.rows.length,
      title: 'Record shipment: ' + ORD.label(o),
      sub: (o.customer || '') + ' · ' + (o.agreement && o.agreement.shipOn != null ? 'agreed ship date ' + dW(C, o.agreement.shipOn) : o.shipBy != null ? 'ship by ' + dW(C, o.shipBy) : 'no ship date yet') + (tl ? ' · opened by moving the tile to ' + (tl.to || 'its last stage') : ''),
      rows: rows,
      on: d.on || '', onOn: C.bindDraft('on'), carrier: d.carrier || '', onCarrier: C.bindDraft('carrier'), tracking: d.tracking || '', onTracking: C.bindDraft('tracking'),
      exporterRef: d.exporterRef || '', onExporterRef: C.bindDraft('exporterRef'),
      exportHint: o.shipTo && String(o.shipTo.country || '').trim() && !isUs(o.shipTo.country) ? 'Shipping to ' + o.shipTo.country + ': it goes on the commercial invoice.' : 'For shipments abroad.',
      fileName: d.fileName || '', onFileName: C.bindDraft('fileName'), fileUrl: d.fileUrl || '', onFileUrl: C.bindDraft('fileUrl'),
      summary: !any ? 'Enter what ships now.' : all ? 'This ships every line. Shipped is marked' + (bd && bd.gateOf[st ? st.id : ''] ? ', its gate passes' : '') + (bd && bd.tile ? ', the tile moves to ' + (tl && tl.to ? tl.to : 'its last stage') : '') + ', and Sales is asked to confirm delivery.'
        : 'Ship fewer and the rest stays open' + (bd && bd.tile ? ': the tile stays in ' + (tl && tl.from ? tl.from : 'its stage') + ', marked ' + ORD.qtyText(v.ship.shipped + nowSum) + ' of ' + ORD.qtyText(v.ship.ordered) + ' shipped.' : ': Shipped stays the current step until the rest goes.'),
      save: () => saveShip(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveShip(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return;
    const d = s.d || {};
    const on = isoDay(d.on);
    if (on == null) { C.sheetErr('Pick the ship date.'); return; }
    const got = ORD.shippedOf(o);
    const lines = [];
    for (const l of (o.lines || [])) {
      const raw = String((d.qty || {})[l.id] == null ? '' : (d.qty || {})[l.id]).trim();
      if (!raw) continue;
      const n = num(raw);
      if (n == null || n < 0) { C.sheetErr(ORD.lineName(P(C), l) + ': the quantity must be a number.'); return; }
      if (n > (l.qty || 0) - (got[l.id] || 0) + 1e-9) { C.sheetErr(ORD.lineName(P(C), l) + ': only ' + ORD.qtyText((l.qty || 0) - (got[l.id] || 0), l.unit) + ' left to ship.'); return; }
      if (n > 0) lines.push({ lineId: l.id, qty: n });
    }
    if (!lines.length) { C.sheetErr('Enter what ships now.'); return; }
    const fname = String(d.fileName || '').trim(), furl = String(d.fileUrl || '').trim();
    if (furl && !/^https?:\/\//i.test(furl)) { C.sheetErr('A link starts with https://'); return; }
    let all = false;
    const ok = change(C, o.id, (oo, x) => {
      const xr = String(d.exporterRef || '').trim();
      oo.shipments = (oo.shipments || []).concat([{ id: ORD.newId('sh'), on: on, lines: lines, carrier: String(d.carrier || '').trim(), tracking: String(d.tracking || '').trim(), files: fname || furl ? [{ id: ORD.newId('f'), name: fname || furl.replace(/^.*\//, ''), url: furl }] : [], by: x.who, at: x.now }]);
      if (xr) oo.shipments[oo.shipments.length - 1].exporterRef = xr;
      const si = ORD.shipInfo(oo);
      all = si.all;
      if (si.all && s.data.tile) placeTile(C, oo, s.data.tile);
      log(oo, x, 'Recorded a shipment: ' + lines.map((y) => { const l = oo.lines.find((z) => z.id === y.lineId); return ORD.qtyText(y.qty, l && l.unit) + (l && !l.unit ? ' × ' + ORD.lineName(P(C), l) : ''); }).join(', ') + (si.all ? '; every line shipped' : ''));
    });
    if (!ok) return;
    C.toast(all ? 'Shipped. Sales is asked to confirm delivery.' : 'Shipment recorded. The rest stays open.', 'ok');
    C.closeSheet();
  }

  /* ------------------------------------------------------------ mark a step (by hand, delivery, invoice, payment) */
  function markVM(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return { gone: true, title: 'Mark', sub: 'This order no longer exists.' };
    const v = viewOf(C, o), d = s.d || {}, what = s.data.what;
    const st = s.data.idx >= 0 ? v.rows[s.data.idx] : v.rows.find((r) => r.step.done === { deliver: 'accepted', invoice: 'invoiced', pay: 'paid' }[what]);
    const t = {
      manual: { title: (st ? st.name : 'Step') + ': ' + ORD.label(o), ok: 'Mark done', date: 'Done on', file: st && /test/i.test(st.name) ? 'Test report' : 'Report or record' },
      deliver: { title: 'Record delivery: ' + ORD.label(o), ok: 'Record delivery', date: 'Date received by customer', file: 'Proof of delivery' },
      invoice: { title: 'Record invoice: ' + ORD.label(o), ok: 'Record invoice', date: 'Invoice date', file: '' },
      pay: { title: 'Record payment: ' + ORD.label(o), ok: 'Record payment', date: 'Received', file: '' }
    }[what] || { title: 'Mark', ok: 'Save', date: 'Date', file: '' };
    const amt = moneyIn(d.amount);
    const bal = v.balance != null ? v.balance : null;
    /* a schedule (Patch 3): the milestone invoiced, or the invoice a payment pays */
    const ivOf = (id) => (v.invoices || []).find((x) => x.id === id) || null;
    const miv = what === 'invoice' && v.plan ? ivOf(d.mid) : null, piv = what === 'pay' && v.plan ? ivOf(d.inv) : null;
    const mst = miv ? v.rows.find((r) => r.id === miv.at) || null : null;
    const openInvs = v.plan ? (v.invoices || []).filter((x) => x.invoiced && x.balance > 0.005) : [];
    const lastOne = !!piv && (v.invoices || []).every((x) => x.id === piv.id || (x.invoiced && x.balance <= 0.005));
    /* a step whose gate carries targets: read them first; marking it with any not met takes a note (board 3.4) */
    const tc = what === 'manual' && st ? targetCheck(C, o, st.id) : null;
    const short = !!tc && !tc.all;
    const keep = short && d.choice === 'keep';
    const tl = s.data.tile;
    return {
      gone: false, title: tl && st ? 'Move ' + ORD.label(o) + ' to ' + tl.to + '?' : miv ? t.title + ' · ' + msWords(o.steps, miv) : t.title,
      hasMove: !!(tl && st), moveText: tl && st ? (o.customer || '') + ' · moving the tile to ' + tl.to + ' marks ' + st.name + ' done on the order.' : '',
      hasCheck: !!tc, checkTitle: tc ? st.name + ': ' + tc.met + ' of ' + F.plural(tc.total, 'target') + ' met' : '', checkRows: tc ? tc.rows : [],
      short: short,
      choices: short ? [['keep', tl ? 'Keep it in ' + tl.from : 'Keep it open', st.name + ' passes on its own once its targets are met.'], ['mark', 'Mark ' + st.name + ' anyway', 'Its gate passes by hand with your note' + (tl ? ', and the tile moves to ' + tl.to : '') + '.']].map((x) => ({ k: 'mc-' + x[0], label: x[1], hint: x[2], on: (d.choice === 'keep' ? 'keep' : 'mark') === x[0], pick: () => C.setDraft({ choice: x[0] }) })) : [],
      noteLabel: short && !keep ? 'Why' : 'Note', noteHint: short && !keep ? 'required with targets not met' : 'optional', showNote: what === 'manual' && !keep, showDetails: !keep,
      sub: (o.customer || '') + (miv && mst ? ' · invoiced at ' + mst.name + ', order step ' + (mst.i + 1) + ' of ' + v.rows.length
        : st ? ' · order step ' + (st.i + 1) + ' of ' + v.rows.length + (st.target != null ? ', due ' + dW(C, st.target) : '') : ''),
      isManual: what === 'manual', isDeliver: what === 'deliver', isInvoice: what === 'invoice', isPay: what === 'pay',
      /* fulfillment (November 13): what shipped, how it arrived, and whether the customer accepts it */
      shippedText: what === 'deliver' ? shippedWords(C, o) : '', hasShipped: what === 'deliver' && (o.shipments || []).length > 0,
      condSegs: [['good', 'Good'], ['damaged', 'Damaged']].map((x) => ({ k: 'cd-' + x[0], label: x[1], on: (d.condition || 'good') === x[0] ? 'true' : 'false', pick: () => C.setDraft({ condition: x[0] }) })),
      hasInd: what === 'deliver' && ORD.orderKinds(P(C), o).some((k) => k === 'stack' || k === 'system'),
      indSegs: [['ok', 'Not tripped'], ['tripped', 'Tripped']].map((x) => ({ k: 'in-' + x[0], label: x[1], on: d.indicators === x[0] ? 'true' : 'false', pick: () => C.setDraft({ indicators: x[0] }) })),
      verdictSegs: [['accepts', 'Accepts'], ['notes', 'Accepts with notes'], ['rejects', 'Rejects']].map((x) => ({ k: 'vd-' + x[0], label: x[1], on: (d.verdict || 'accepts') === x[0] ? 'true' : 'false', pick: () => C.setDraft({ verdict: x[0] }) })),
      verdictHint: d.verdict === 'rejects' ? (st ? st.name : 'Delivered') + ' stays open: say why, then record the delivery again once it is settled.' : 'Saving marks ' + (st ? st.name : 'Delivered') + '; ' + ((st && v.rows[st.i + 1] && v.rows[st.i + 1].name) || (((v.rows.find((r) => r.step.done === 'invoiced') || {}).name) || 'Invoiced')) + ' is next.',
      siteNote: what === 'deliver' && st ? siteAfter(v, st) : '', hasSiteNote: what === 'deliver' && !!st && !!siteAfter(v, st),
      vNoteHint: d.verdict === 'rejects' ? 'required: why it is rejected' : d.verdict === 'notes' ? 'the customer’s notes' : 'optional',
      dateLabel: what === 'deliver' && st && st.step.doneLabel ? st.step.doneLabel : t.date, on: d.on || '', onOn: C.bindDraft('on'),
      hasFile: !!t.file, fileLabel: t.file, fileName: d.fileName || '', onFileName: C.bindDraft('fileName'), fileUrl: d.fileUrl || '', onFileUrl: C.bindDraft('fileUrl'),
      note: d.note || '', onNote: C.bindDraft('note'),
      name: d.name || '', onName: C.bindDraft('name'),
      vnote: d.vnote || '', onVnote: C.bindDraft('vnote'),
      number: d.number || '', onNumber: C.bindDraft('number'),
      amount: d.amount || '', onAmount: C.bindDraft('amount'), valueText: miv ? 'The milestone is ' + miv.share + '% of the order’s ' + ORD.money(v.value) + ': ' + ORD.money(miv.amount) + '.' : 'The order is worth ' + ORD.money(v.value) + '.',
      hasPayInv: what === 'pay' && v.plan, payInv: d.inv || '', payInvOpts: openInvs.map((x) => ({ v: x.id, label: (x.number || 'Invoice') + ' · ' + msWords(o.steps, x) + ' · ' + ORD.money(x.balance) + ' left' })),
      onPayInv: (e) => { const id = e && e.target ? e.target.value : ''; const x = ivOf(id); C.setDraft({ inv: id, amount: plainMoney(x ? x.balance : null) }); },
      dueOn: d.dueOn || '', onDueOn: C.bindDraft('dueOn'), dueHint: 'Net ' + (o.terms == null ? 30 : o.terms) + ' from the invoice date, unless the invoice says otherwise.',
      ref: d.ref || '', onRef: C.bindDraft('ref'),
      payHint: v.plan ? (!piv ? 'Record an invoice first.' : amt == null ? ORD.money(piv.balance) + ' left on ' + (piv.number || 'the invoice') + '.' : amt >= piv.balance - 0.005 ? 'This covers ' + (piv.number || 'the invoice') + '.' + (lastOne ? ' Paid is marked.' : '') : 'A smaller amount leaves ' + ORD.money(piv.balance - amt) + ' on ' + (piv.number || 'the invoice') + '.')
        : bal == null ? '' : amt == null ? ORD.money(bal) + ' left on ' + ((o.invoice && o.invoice.number) || 'the invoice') + '.' : amt >= bal - 0.005 ? 'This covers the invoice. Paid is marked and the order closes.' : 'A smaller amount leaves ' + ORD.money(bal - amt) + ' open, and the order stays at Paid, in progress.',
      okLabel: keep ? 'Keep it' + (tl ? ' in ' + tl.from : ' open') : tl && st ? 'Mark and move' : t.ok,
      save: () => saveMark(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function saveMark(C, s) {
    const o = byId(C, s.data.id);
    if (!o) return;
    const d = s.d || {}, what = s.data.what;
    const tc = what === 'manual' && o.steps[s.data.idx] ? targetCheck(C, o, o.steps[s.data.idx].id) : null;
    if (tc && !tc.all && d.choice === 'keep') { C.closeSheet(); return; }
    if (tc && !tc.all && !String(d.note || '').trim()) { C.sheetErr('Say why it’s marked with ' + (tc.total - tc.met === 1 ? 'a target' : F.plural(tc.total - tc.met, 'target')) + ' not met.'); return; }
    const on = isoDay(d.on);
    if (on == null) { C.sheetErr('Pick the date.'); return; }
    const fname = String(d.fileName || '').trim(), furl = String(d.fileUrl || '').trim();
    if (furl && !/^https?:\/\//i.test(furl)) { C.sheetErr('A link starts with https://'); return; }
    const file = fname || furl ? { id: ORD.newId('f'), name: fname || furl.replace(/^.*\//, ''), url: furl } : null;
    let msg = 'Saved.';
    if (what === 'invoice') {
      if (!String(d.number || '').trim()) { C.sheetErr('Add the invoice number.'); return; }
      if (!(moneyIn(d.amount) > 0)) { C.sheetErr('The amount must be a number above 0.'); return; }
      if (d.dueOn && isoDay(d.dueOn) == null) { C.sheetErr('The due date must be a date.'); return; }
    }
    if (what === 'pay' && !(moneyIn(d.amount) > 0)) { C.sheetErr('The amount must be a number above 0.'); return; }
    if (what === 'deliver' && d.verdict === 'rejects' && !String(d.vnote || '').trim()) { C.sheetErr('Say why the customer rejects it.'); return; }
    const onPlan = ORD.hasPlan(o);
    if (what === 'invoice' && onPlan && !ORD.planOf(o).some((m) => m.id === d.mid && !ORD.sentInvoice(m))) { C.sheetErr('Pick the milestone this invoice is for.'); return; }
    if (what === 'pay' && !(onPlan ? ORD.planOf(o).some(ORD.sentInvoice) : o.invoice)) { C.sheetErr('Record the invoice first.'); return; }
    if (what === 'pay' && onPlan && !d.inv) { C.sheetErr('Pick the invoice it pays.'); return; }
    const ok = change(C, o.id, (oo, x) => {
      if (what === 'manual') {
        const st = oo.steps[s.data.idx];
        if (!st) return false;
        st.doneOn = on; st.doneAt = x.now; st.doneBy = x.who; st.note = String(d.note || '').trim();
        if (file) st.report = { name: file.name, url: file.url };
        delete st.expectedOn;
        if (s.data.tile) placeTile(C, oo, s.data.tile);
        log(oo, x, 'Marked ' + st.name + ' done' + (file ? ', with ' + file.name : ''));
        msg = st.name + ' done.';
      } else if (what === 'deliver') {
        const verdict = ['accepts', 'notes', 'rejects'].indexOf(d.verdict) >= 0 ? d.verdict : 'accepts';
        oo.acceptance = { on: on, name: String(d.name || '').trim(), condition: d.condition === 'damaged' ? 'damaged' : 'good', verdict: verdict, file: file, by: x.who, at: x.now };
        if (d.indicators === 'ok' || d.indicators === 'tripped') oo.acceptance.indicators = d.indicators;
        if (String(d.vnote || '').trim()) oo.acceptance.note = String(d.vnote).trim();
        if (file) oo.files = (oo.files || []).concat([file]);
        log(oo, x, 'Recorded delivery' + (oo.acceptance.name ? ', received by ' + oo.acceptance.name : '') + (oo.acceptance.condition === 'damaged' ? ', damaged' : '') + (verdict === 'rejects' ? '; rejected' + (oo.acceptance.note ? ': ' + oo.acceptance.note : '') : verdict === 'notes' ? '; accepted with notes' : ''));
        msg = verdict === 'rejects' ? 'Delivery recorded: rejected. Delivered stays open.' : 'Delivery recorded.';
      } else if (what === 'invoice' && ORD.hasPlan(oo)) {
        const m = (oo.payPlan || []).find((y) => y && y.id === d.mid);
        if (!m || ORD.sentInvoice(m)) return false;
        const amount = Math.round(moneyIn(d.amount) * 100) / 100;
        const due = d.dueOn ? isoDay(d.dueOn) : on + (oo.terms == null ? 30 : oo.terms);
        m.invoice = { number: String(d.number).trim(), amount: amount, on: on, dueOn: due, by: x.who, at: x.now };
        log(oo, x, 'Recorded invoice ' + m.invoice.number + ' for ' + msWords(oo.steps, m) + ', ' + ORD.money(amount) + ', due ' + F.day(due));
        msg = 'Invoice recorded.';
      } else if (what === 'invoice') {
        const amount = Math.round(moneyIn(d.amount) * 100) / 100;
        const due = d.dueOn ? isoDay(d.dueOn) : on + (oo.terms == null ? 30 : oo.terms);
        oo.invoice = { number: String(d.number).trim(), amount: amount, on: on, dueOn: due, by: x.who, at: x.now };
        log(oo, x, 'Recorded invoice ' + oo.invoice.number + ', ' + ORD.money(amount) + ', due ' + F.day(due));
        msg = 'Invoice recorded.';
      } else if (what === 'pay' && ORD.hasPlan(oo)) {
        const amount = Math.round(moneyIn(d.amount) * 100) / 100;
        oo.payments = (oo.payments || []).concat([{ id: ORD.newId('pay'), on: on, amount: amount, ref: String(d.ref || '').trim(), invoiceId: d.inv, by: x.who, at: x.now }]);
        const iv = ORD.invoices(oo).find((y) => y.id === d.inv), num2 = (iv && iv.number) || 'the invoice';
        log(oo, x, 'Recorded a payment of ' + ORD.money(amount) + ' on ' + num2 + (iv && iv.balance <= 0.005 ? '; it is paid' : iv ? '; ' + ORD.money(iv.balance) + ' left on it' : ''));
        msg = ORD.isClosed(oo) ? 'Paid. The order is closed.' : iv && iv.balance <= 0.005 ? num2 + ' is paid.' : 'Payment recorded. ' + ORD.money(iv ? iv.balance : 0) + ' left on ' + num2 + '.';
      } else if (what === 'pay') {
        const amount = Math.round(moneyIn(d.amount) * 100) / 100;
        oo.payments = (oo.payments || []).concat([{ id: ORD.newId('pay'), on: on, amount: amount, ref: String(d.ref || '').trim(), by: x.who, at: x.now }]);
        const bal = ORD.balance(oo);
        log(oo, x, 'Recorded a payment of ' + ORD.money(amount) + (bal <= 0.005 ? '; the invoice is paid' : '; ' + ORD.money(bal) + ' left'));
        msg = bal <= 0.005 ? 'Paid. The order is closed.' : 'Payment recorded. ' + ORD.money(bal) + ' left.';
      } else return false;
    });
    if (!ok) return;
    C.toast(msg, 'ok');
    C.closeSheet();
  }

  /* ------------------------------------------------------------ add or change an order */
  /* a new line: a catalog product (chosen next), or a custom item (named next) */
  function blankLine(custom, unit) { return { id: ORD.newId('l'), custom: !!custom, productId: '', modelId: '', desc: '', qty: '1', unit: unit || '', unitPrice: '', note: '', kind: '', spec: {}, ships: {}, unchecked: [] }; }
  /* a line's spec, or how it ships, in the draft: sizes as strings, as typed; choices, text and ticks as they are */
  function specDraft(sp) {
    const out = {};
    if (sp && typeof sp === 'object') Object.keys(sp).forEach((k) => {
      const v = sp[k];
      if (v && typeof v === 'object') { out[k] = {}; Object.keys(v).forEach((a) => { out[k][a] = str(v[a]); }); } else if (typeof v === 'string' || typeof v === 'boolean') out[k] = v;
    });
    return out;
  }
  /* read back: sizes as numbers (NaN for text that isn't one, so it is refused), a choice picked, text trimmed, a tick
     where it differs from its default; only the fields shown for these values */
  function fieldsRead(fields, box) {
    const out = {};
    fields.forEach((f) => {
      const v = (box || {})[f.key];
      if (f.kind === 'sizes') {
        const o2 = {};
        f.axes.concat(f.tol ? ['tol'] : []).forEach((a) => { const t = String(v && v[a] != null ? v[a] : '').trim(); if (t) { const n = num(t); o2[a] = n == null ? NaN : n; } });
        if (Object.keys(o2).length) out[f.key] = o2;
      } else if (f.kind === 'choice') { if (typeof v === 'string' && v) out[f.key] = v; }
      else if (f.kind === 'text') { const t = String(v == null ? '' : v).trim(); if (t) out[f.key] = t; }
      else if (f.kind === 'flag') { if (typeof v === 'boolean' && v !== !!f.def) out[f.key] = v; }
    });
    return out;
  }
  function specRead(kind, sp) { return fieldsRead(ORD.specFields(kind, sp || {}), sp); }
  /* a spec field on the sheet: sizes (an input per size, and the tolerance), a choice (buttons), text, or a tick */
  function fieldVMOf(C, f, box, path, ln) {
    const v = (box || {})[f.key];
    const aria = ln + ' ' + lowerFirst(ORD.fieldName(f));
    const set = (k2, val) => C.setDraftPath(path + '.' + f.key + (k2 ? '.' + k2 : ''), val);
    const ev = (e) => (e && e.target ? e.target.value : '');
    const out = { k: 'sf-' + path.replace(/\W+/g, '-') + '-' + f.key, label: f.label, hasLab: true, hint: f.hint || '', hasHint: !!f.hint, isSizes: false, isChoice: false, isText: false, isFlag: false };
    if (f.kind === 'sizes') {
      const two = f.axes.length > 1, x = v && typeof v === 'object' ? v : {};
      return Object.assign(out, { isSizes: true, many: two,
        axes: f.axes.map((a) => ({ k: a, label: (two ? ORD.AXIS_WORD[a] : f.label) + (f.unit ? ', ' + f.unit : ''), aria: aria + (two ? ' ' + ORD.AXIS_WORD[a].toLowerCase() : ''), v: str(x[a]), on: (e) => set(a, ev(e)) })),
        hasTol: !!f.tol, tolLabel: 'Tolerance, ±' + (f.unit ? ' ' + f.unit : ''), tolAria: aria + ' tolerance', tol: str(x.tol), onTol: (e) => set('tol', ev(e)) });
    }
    if (f.kind === 'choice') {
      const cur = typeof v === 'string' && v ? v : f.def || '';
      return Object.assign(out, { isChoice: true, aria: aria, segs: f.opts.map((o) => ({ k: o[0], label: o[1], on: cur === o[0] ? 'true' : 'false', pick: () => set('', cur === o[0] && !f.def ? '' : o[0]) })) });
    }
    if (f.kind === 'text') return Object.assign(out, { isText: true, aria: aria, v: str(v), ph: f.ph || '', on: (e) => set('', ev(e)) });
    const now = typeof v === 'boolean' ? v : !!f.def;
    return Object.assign(out, { isFlag: true, aria: aria, checked: now, toggle: (e) => set('', e && e.target ? !!e.target.checked : !now) });
  }
  /* a line's own type (a custom item, or a product with no type, after line 1); the unit follows it */
  function setLineKind(C, i, kind) {
    const dd = C.draft(), Pf = P(C), l = (dd.lines || [])[i];
    if (!l) return;
    const dk = ORD.isKind(dd.kind) ? dd.kind : '';
    const k1 = (ORD.isKind(l.kind) ? l.kind : '') || dk, k2 = (ORD.isKind(kind) ? kind : '') || dk;
    const u = String(l.unit || '').trim();
    const patch = { kind: ORD.isKind(kind) ? kind : '' };
    if (k2 !== k1 && (!u || u === ORD.KIND_UNIT[k1])) patch.unit = ORD.KIND_UNIT[k2] || '';
    C.setDraft({ lines: dd.lines.map((x, j) => (j === i ? Object.assign({}, x, patch) : x)) });
    void Pf;
  }
  function toggleCheck(C, i, key, want) {
    const l = (C.draft().lines || [])[i];
    if (!l) return;
    const cur = (l.unchecked || []).filter((k) => k !== key);
    C.setDraftPath('lines.' + i + '.unchecked', want ? cur : cur.concat([key]));
  }
  function orderKindOf(C, rec) { return ORD.orderKind(P(C), rec); }
  /* What's ordered (board 5.1): a card picks the type for line 1; picking it again clears it. A unitized CCM and an MEA
     share a card, with a build choice */
  function pickCard(C, card) {
    const dd = C.draft();
    const l1 = (dd.lines || [])[0];
    const pk1 = l1 && !l1.custom ? ORD.namedKind(P(C), l1.productId, l1.modelId) : '';
    if (ORD.cardOf(dd.kind) === card) { setKind(C, ''); return; }
    setKind(C, card === 'framed' ? (pk1 === 'uccm' || pk1 === 'mea' ? pk1 : dd.kind === 'mea' ? 'mea' : 'uccm') : card);
  }
  function setKind(C, kind) {
    const dd = C.draft(), Pf = P(C);
    const was = ORD.isKind(dd.kind) ? dd.kind : '';
    const kinds = kind ? (ORD.CARDS.find((c) => c[3].indexOf(kind) >= 0) || [0, 0, 0, [kind]])[3] : [];
    const ls = (dd.lines || []).map((l, i) => {
      let x = l;
      /* line 1 lists only the type's products: a product of another type goes. A product whose type varies by model
         (December 7) stays while the card lists it, its model of another type goes, and it takes the card's type (its
         model's, when that is the card's: picking the card picks the model again) */
      if (i === 0 && kind && !l.custom && l.productId) {
        const pk = ORD.namedKind(Pf, l.productId, l.modelId);
        if (!ORD.isByModel(Pf, l.productId)) { if (pk && pk !== kind) x = Object.assign({}, x, { productId: '', modelId: '' }); }
        else if (!ORD.offeredFor(Pf, l.productId, kinds)) x = Object.assign({}, x, { productId: '', modelId: '', kind: '' });
        else if (pk && pk !== kind) x = Object.assign({}, x, { modelId: '', kind: '' });
        else x = Object.assign({}, x, { kind: pk });
      }
      const k1 = ORD.draftKind(Pf, l, was), k2 = ORD.draftKind(Pf, x, kind);
      const u = String(x.unit || '').trim();
      if (k2 !== k1 && (!u || u === ORD.KIND_UNIT[k1])) x = Object.assign({}, x, { unit: ORD.KIND_UNIT[k2] || '' });
      return x;
    });
    C.setDraft({ kind: kind, lines: ls });
  }
  /* "Cells" in a sentence is "cells"; "H₂ outlet pressure" and "MEA" keep their capitals */
  function lowerFirst(x) { return /^[A-Z][a-z]/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x; }
  function isUs(country) { return /^(us|usa|u\.s\.a?\.?|united states( of america)?)$/i.test(String(country || '').trim()); }
  const CUSTOM = '__custom';   // the product choice that makes the line a custom item
  function reqDraft(q) {
    const s = (v) => (v == null ? '' : String(v));
    return {
      id: q.id || ORD.newId('r'), type: q.type || 'kpi', name: s(q.name),
      targetType: q.targetType || 'demonstration', direction: q.direction || 'up', target: q.direction === 'range' ? '' : s(q.target), lo: q.direction === 'range' && q.target ? s(q.target.lo) : '', hi: q.direction === 'range' && q.target ? s(q.target.hi) : '',
      unit: s(q.unit), statistic: q.statistic || 'average', sampleId: q.sampleId || '',
      spec: q.spec || 'tol', nominal: s(q.nominal), tol: s(q.tol), limit: s(q.limit), dlo: q.type === 'dim' ? s(q.lo) : '', dhi: q.type === 'dim' ? s(q.hi) : '',
      shape: ORD.dimShape(q), axes: axesDraft(q), calc: q.calc && typeof q.calc === 'object' ? Object.assign({}, q.calc) : {},
      count: s(q.count), per: q.per || 'unit', shipped: !!q.shipped, criterion: s(q.criterion), on: q.on || 'each',
      scope: Array.isArray(q.lineIds) ? 'some' : 'all', lineIds: Array.isArray(q.lineIds) ? q.lineIds.slice() : []
    };
  }
  /* a dimension's sizes in the draft: length, width and thickness, each with its own values and unit */
  function axesDraft(q) {
    const s = (v) => (v == null ? '' : String(v));
    const out = {};
    ['L', 'W', 'T'].forEach((k) => {
      const a = q && q.axes && q.axes[k] ? q.axes[k] : {};
      out[k] = { nominal: s(a.nominal), tol: s(a.tol), limit: s(a.limit), dlo: s(a.lo), dhi: s(a.hi), unit: s(a.unit) };
    });
    return out;
  }
  function reqRead(q) {
    const n = (v) => (String(v == null ? '' : v).trim() === '' ? null : num(v));
    const base = { id: q.id, type: q.type, name: String(q.name || '').trim() };
    if (q.type === 'kpi') {
      const tt = q.targetType === 'statistical' || q.targetType === 'binary' ? q.targetType : 'demonstration';
      Object.assign(base, { targetType: tt, direction: tt === 'binary' ? null : q.direction, unit: tt === 'binary' ? '' : String(q.unit || '').trim(), sampleId: q.sampleId || '' });
      if (tt !== 'binary') base.target = q.direction === 'range' ? { lo: n(q.lo), hi: n(q.hi) } : n(q.target);
      if (tt === 'statistical') base.statistic = q.statistic || 'average';
    } else if (q.type === 'dim') {
      const vals = (x) => (q.spec === 'tol' ? { nominal: n(x.nominal), tol: n(x.tol) } : q.spec === 'max' || q.spec === 'min' ? { limit: n(x.limit) } : { lo: n(x.dlo), hi: n(x.dhi) });
      if (q.shape === 'lw' || q.shape === 'lwt') {
        /* length and width (and thickness): each size its own values and unit */
        Object.assign(base, { shape: q.shape, spec: q.spec, axes: {}, sampleId: q.sampleId || '' });
        ORD.DIM_AXES[q.shape].forEach((a) => { const x = (q.axes || {})[a[0]] || {}; base.axes[a[0]] = Object.assign(vals(x), { unit: String(x.unit || '').trim() }); });
        /* area and volume ticked (November 12), each with its unit ('' the length's own) */
        const cs = ORD.DIM_CALCS[q.shape].filter((x) => q.calc && Object.prototype.hasOwnProperty.call(q.calc, x[0]));
        if (cs.length) { base.calc = {}; cs.forEach((x) => { base.calc[x[0]] = String(q.calc[x[0]] || '').trim(); }); }
      } else Object.assign(base, { spec: q.spec, unit: String(q.unit || '').trim(), sampleId: q.sampleId || '' }, vals(q));
    } else if (q.type === 'samples') Object.assign(base, { count: n(q.count), per: q.per === 'order' ? 'order' : 'unit', shipped: !!q.shipped });
    else if (q.type === 'passfail') Object.assign(base, { criterion: String(q.criterion || '').trim(), on: q.on === 'once' ? 'once' : 'each' });
    if (q.scope === 'some') base.lineIds = (q.lineIds || []).slice();   // on the lines picked; without it, every line
    return base;
  }
  /* Change order's draft of an order as it stands (also what a cell changed in place starts from, November 19) */
  function orderDraft(C, o) {
    return {
      customer: o.customer || '', customerPo: o.customerPo || '', receivedOn: iso(o.receivedOn), files: (o.files || []).map((f) => ({ id: f.id, name: f.name || '', url: f.url || '' })),
      /* an older line with only a description opens as a custom item; a line keeps its own type unless its product has
         one (a product whose type varies by model has none: its line keeps the type it was placed as, December 7) */
      lines: (o.lines || []).map((l) => ({ id: l.id, custom: ORD.isCustom(l) || (!l.productId && !l.modelId), productId: l.productId || '', modelId: l.modelId || '', desc: l.desc || '', qty: str(l.qty), unit: l.unit || '', unitPrice: str(l.unitPrice), note: l.note || '',
        kind: ORD.isKind(l.kind) && !ORD.productKind(P(C), l.productId) ? l.kind : '', spec: specDraft(l.spec), ships: specDraft(l.ships), unchecked: Array.isArray(l.unchecked) ? l.unchecked.slice() : [] })),
      kind: ORD.orderKind(P(C), o), custCode: '',
      contact: (o.contact && o.contact.name) || '', shipAddr: (o.shipTo && o.shipTo.address) || '', shipCountry: (o.shipTo && o.shipTo.country) || '', notes: o.notes || '', customerReqs: o.customerReqs || '',
      terms: str(o.terms == null ? 30 : o.terms), shipBy: iso(o.shipBy), firmness: o.firmness || 'need',
      requirements: (o.requirements || []).filter((q) => !q.fromSpec).map(reqDraft), reqOpen: '',   // the checks made from the spec come from it
      deliveringObjectiveId: o.deliveringObjectiveId || (freeHand(C) ? NONE : ''), processId: o.processId || '', delivPicked: true, procPicked: true, fileName: '', fileUrl: '',
      planPicked: true, payPlan: ORD.planOf(o).map((m) => ({ id: m.id, share: str(m.share), at: m.at || '' }))
    };
  }
  function openAdd(C, objId, orderId, more) {
    if (!act(C)) return;
    /* Order again (the Orders app, November 15): a copy of a past order as a new one; Add a membrane order: its type */
    const src = !orderId && more && more.copyOf ? byId(C, more.copyOf) : null;
    const o = orderId ? byId(C, orderId) : src;
    const doc = docOf(C);
    const firstProc = ORD.processList(doc)[0];
    const d = o ? orderDraft(C, o) : {
      customer: '', customerPo: '', receivedOn: F.iso(C.D.today), files: [], lines: [blankLine()], terms: '30', shipBy: '', firmness: 'need',
      kind: '', custCode: '', contact: '', shipAddr: '', shipCountry: '', notes: '', customerReqs: '',
      requirements: [], reqOpen: '', deliveringObjectiveId: '', processId: firstProc ? firstProc.id : '', delivPicked: false, procPicked: false, fileName: '', fileUrl: ''
    };
    if (src) {
      /* the dates, the customer's PO number, documents and notes start empty (the customer's requirements, in their words,
         stay with the rest of the requirements); a line keeps no record of what was made */
      Object.assign(d, { customerPo: '', receivedOn: F.iso(C.D.today), files: [], shipBy: '', notes: '', fileName: '', fileUrl: '' });
      /* a copy places its lines again (December 7): a model of a product whose type varies by model gives its type now;
         Any model keeps the one it was placed as. What's ordered follows line 1 */
      d.lines.forEach((l) => { delete l.made; if (!l.custom && ORD.isByModel(P(C), l.productId) && ORD.modelKind(P(C), l.modelId)) l.kind = ''; });
      const k1 = d.lines[0] ? ORD.draftKind(P(C), d.lines[0], '') : '';
      if (k1) d.kind = k1;
      /* delivered by the same objective, or the one that goes on from it; once that has ended for good, by the one suggested */
      if (src.deliveringObjectiveId) { d.deliveringObjectiveId = goesOn(C, src.deliveringObjectiveId); d.delivPicked = !!d.deliveringObjectiveId; }
    }
    if (!src && !orderId && more && ORD.isKind(more.kind)) d.kind = more.kind;
    /* who takes it (the Orders app): a copy's, the one asked for, the person's only one; the CTO, the CEO and leads may
       leave it with none (November 18), and when changing an order they or its owners may pick another */
    if (APP === 'orders' && !orderId) {
      const opts = takeOpts(C), free = freeHand(C), same = src ? goesOn(C, src.salesObjectiveId) : '';
      d.salesObjectiveId = same && opts.some((x) => x.id === same) ? same : objId && opts.some((x) => x.id === objId) ? objId : opts.length === 1 ? opts[0].id : free ? NONE : '';
    } else if (APP === 'orders') d.salesObjectiveId = o.salesObjectiveId || (freeHand(C) ? NONE : '');
    if (orderId && more && more.fix) d.fx = fixDraft(C, o);   // correcting a completed order (November 19)
    C.openSheet('ord.add', { objId: APP === 'orders' && !orderId ? '' : objId, id: orderId || null, copyOf: src ? src.id : null, fix: !!(orderId && more && more.fix) }, d, orderId ? (X) => openAdd(X, objId, orderId, more) : null);
  }
  /* an objective while it is open; once it has closed with its quarter, the one that continues it (mods/qc); '' when it has
     ended for good (December 22) */
  function goesOn(C, id) {
    let o = id ? objOf(C, id) : null;
    for (let n = 0; o && n < 40 && SAFE.endOf(C, o.id); n++) o = o.continuedIn ? objOf(C, o.continuedIn) : null;
    return o ? o.id : '';
  }
  /* the objectives that take orders a person may add one for, in the Orders app: their own (owners), their division's
     (leads), any (the CTO and CEO); newest quarter first */
  function takeOpts(C) {
    if (APP !== 'orders' || C.isRo() || !signedIn(C)) return [];
    const top = topRole(C), e = me(C);
    return (P(C).objectives || []).filter((ob) => ob && ORD.flags(ob).takes && !SAFE.endOf(C, ob.id) && (top || ORD.ownersOf(P(C), ob.id).indexOf(e) >= 0 || leadsObj(C, ob.id)))
      .sort((a, b) => String(b.quarter || '').localeCompare(String(a.quarter || '')) || String(a.statement || a.id).localeCompare(String(b.statement || b.id)));
  }
  function openAddApp(C, kind) { openAdd(C, '', null, { kind: kind || '' }); }
  function orderAgain(C, id) { openAdd(C, '', null, { copyOf: id }); }
  /* the draft as an order record (numbers parsed, nothing validated) */
  /* Taken by, in Sales (the Orders app): the objectives that take orders this person may add for */
  function takesVM(C, d, copied, was) {
    const free = freeHand(C), v = d.salesObjectiveId || '', ob = v && v !== NONE ? objOf(C, v) : null;
    /* changing an order: its own objective stays on the list */
    const opts = takeOpts(C).concat(was && objOf(C, was.salesObjectiveId) && !takeOpts(C).some((x) => x.id === was.salesObjectiveId) ? [objOf(C, was.salesObjectiveId)] : []);
    return {
      v: v, on: (e) => C.setDraft({ salesObjectiveId: e && e.target ? e.target.value : '' }),
      opts: (free ? [{ v: NONE, label: 'No objective' }] : [{ v: '', label: opts.length ? 'Pick the objective that takes it' : 'No objective of yours takes orders' }])
        .concat(opts.map((x) => ({ v: x.id, label: (x.statement || x.id) + ' (' + divName(C, x.divisionId) + (x.quarter ? ', ' + F.q(x.quarter) : '') + ')' }))),
      hint: ob ? (names(ORD.ownersOf(P(C), ob.id)) || 'No owner') + (copied && copied.salesObjectiveId === ob.id ? ', as on ' + ORD.label(copied) : '') + '.'
        : v === NONE ? 'No Sales objective lists it. The CTO, the CEO and leads manage it here until one takes it.'
        : opts.length ? 'The Sales objective whose Orders tab lists it.' : 'In Planning, the CTO or CEO ticks Takes orders on a business objective.'
    };
  }
  function readDraft(C, s) {
    const d = s.d || {}, doc = docOf(C);
    const was = s.data.id ? byId(C, s.data.id) : null;
    const proc = doc && doc.processes[d.processId];
    const dk = ORD.isKind(d.kind) ? d.kind : '';
    const lines = (d.lines || []).map((l) => {
      const c = !!l.custom, note = String(l.note || '').trim();
      const x = { id: l.id, productId: c ? '' : l.productId || '', modelId: c ? '' : l.modelId || '', desc: c ? String(l.desc || '').trim() : '', qty: num(l.qty), unit: String(l.unit || '').trim(), unitPrice: String(l.unitPrice == null ? '' : l.unitPrice).trim() === '' ? 0 : moneyIn(l.unitPrice) };
      if (c) x.custom = true;
      if (note) x.note = note;
      /* its type (November 13): its product's, else its own (Patch 2), else the one picked under What's ordered; a
         product whose type varies by model (December 7): the type it was placed as, else its model's, else the one
         picked (ORD.draftKind); its spec, how it ships, and the checks unticked */
      const kind = ORD.draftKind(P(C), { custom: c, productId: x.productId, modelId: x.modelId, kind: l.kind }, dk);
      if (kind) x.kind = kind;
      const sp = specRead(kind, l.spec);
      if (Object.keys(sp).length) x.spec = sp;
      const sh = fieldsRead(ORD.shipsOf(kind), l.ships);
      if (Object.keys(sh).length) x.ships = sh;
      const un = (l.unchecked || []).filter((k, n, a) => typeof k === 'string' && a.indexOf(k) === n);
      if (un.length) x.unchecked = un;
      return x;
    });
    const tx = (v) => String(v || '').trim();
    const shipTo = tx(d.shipAddr) || tx(d.shipCountry) ? { address: tx(d.shipAddr), country: tx(d.shipCountry) } : null;
    const deliv = d.deliveringObjectiveId === NONE ? '' : d.deliveringObjectiveId || suggestion(C, d).id || '';
    const keepSteps = was && was.processId === d.processId;
    const out = Object.assign({}, was || {}, {
      id: was ? was.id : 'draft', no: was ? was.no : ORD.nextNo(doc),
      customer: String(d.customer || '').trim(), customerPo: String(d.customerPo || '').trim(), receivedOn: isoDay(d.receivedOn),
      contact: tx(d.contact) ? { name: tx(d.contact) } : null, shipTo: shipTo, notes: tx(d.notes), customerReqs: tx(d.customerReqs),
      files: (d.files || []).filter((f) => f.name || f.url), lines: lines,
      terms: String(d.terms == null ? '' : d.terms).trim() === '' ? 30 : num(d.terms), shipBy: d.firmness === 'asap' ? null : isoDay(d.shipBy), firmness: d.firmness || 'need',
      /* a requirement nobody edited keeps its stored record as it is */
      requirements: ORD.specReqs(P(C), { lines: lines }).concat((d.requirements || []).map((q) => { const orig = was && (was.requirements || []).find((x) => x.id === q.id); return orig && JSON.stringify(reqDraft(orig)) === JSON.stringify(q) ? K.clone(orig) : reqRead(q); })),
      salesObjectiveId: d.salesObjectiveId === NONE ? '' : d.salesObjectiveId || s.data.objId || (was && was.salesObjectiveId) || '', deliveringObjectiveId: deliv,
      processId: d.processId || '', processName: proc ? proc.name : (was ? was.processName : ''),
      steps: keepSteps ? was.steps : proc ? K.clone(proc.steps) : [],
      agreement: was ? was.agreement : null, shipments: was ? was.shipments : [], payments: was ? was.payments : [],
      createdBy: was ? was.createdBy : me(C)
    });
    /* its payment schedule (Patch 3): a milestone whose invoice is sent keeps it, as sent */
    const plan = draftPlan(C, d).map((m) => {
      const old = was ? ORD.planOf(was).find((x) => x.id === m.id) : null, sent = old ? ORD.sentInvoice(old) : null;
      return sent ? { id: m.id, share: old.share, at: old.at, invoice: K.clone(old.invoice) } : { id: m.id, share: num(m.share), at: m.at || '' };
    });
    if (plan.length) out.payPlan = plan; else delete out.payPlan;
    /* a check made from the spec that is off the model's catalog spec asks technical to agree, even From stock */
    const sc = ORD.specCheck(out, P(C), specFn(C));
    if (sc.rows.some((r) => r.ok === false && out.requirements.some((q) => q.id === r.reqId && q.fromSpec))) out.offCatalog = true; else delete out.offCatalog;
    return out;
  }
  function draftProducts(d) { return K.uniq((d.lines || []).map((l) => l.productId).filter(Boolean)); }
  /* the process an order starts with until someone picks one: Built to order when a custom item is on it (it is made
     to order), else the process of the product just chosen */
  function procFor(C, lines, pid, dk) {
    const doc = docOf(C);
    if (!doc) return '';
    if ((lines || []).some((x) => x.custom) && doc.processes['built-to-order']) return 'built-to-order';
    const pp = pid ? ORD.processOfProduct(P(C), pid) : '';
    /* a system with no process set (Patch 3): the line's type decides, so a system model gets it (December 7) */
    const l0 = (lines || []).find((x) => !x.custom && x.productId === pid);
    const lk = l0 ? ORD.draftKind(P(C), l0, dk) : ORD.productKind(P(C), pid);
    if (!pp && pid && lk === 'system' && doc.processes.system) return 'system';
    return pp && doc.processes[pp] ? pp : '';
  }
  /* the payment schedule in the draft (Patch 3): the process's own until someone edits it (planPicked) */
  function draftPlan(C, d) {
    if (d.planPicked) return (d.payPlan || []).filter((m) => m && m.id);
    const doc = docOf(C), proc = doc && doc.processes[d.processId];
    return proc ? ORD.planFor(proc, proc.steps).map((m) => ({ id: m.id, share: str(m.share), at: m.at })) : [];
  }
  function setPlan(C, rows) { C.setDraft({ planPicked: true, payPlan: rows }); }
  /* the order sheet's invoices on a schedule (Patch 3): each milestone, its invoice, due date and status; Sales records
     each invoice once its step is done, and the payments on them */
  function planSheetVM(C, o, v, R) {
    const today = C.D.today, can = !!R.sales && !v.cancelled;
    const rows = (v.invoices || []).map((iv) => {
      const late = iv.invoiced && iv.balance > 0.005 && iv.dueOn != null && today > iv.dueOn;
      const st = !iv.invoiced ? 'Not sent' : iv.balance <= 0.005 ? 'Paid' : late ? 'Overdue' : 'Due';
      const name = msWords(o.steps, iv);
      const r = {
        k: 'pi-' + iv.id, name: name, amount: ORD.money(iv.amount),
        sent: iv.invoiced ? (iv.number || 'Invoice') + ', sent ' + dW(C, iv.on) : iv.ready ? 'To record' : 'Once ' + (iv.step || 'its step') + ' is done' + (iv.plannedOn != null ? ', about ' + dW(C, iv.plannedOn) : ''),
        paid: iv.paidOn != null ? 'Paid ' + dW(C, iv.paidOn) : iv.paid > 0 ? ORD.money(iv.paid) + ' paid' : '', hasPaid: iv.paidOn != null || iv.paid > 0,
        due: iv.invoiced ? dW(C, iv.dueOn) : iv.plannedDue != null ? 'about ' + dW(C, iv.plannedDue) : '—',
        st: st, stCls: 'st ' + (st === 'Paid' ? 't-ok' : st === 'Overdue' ? 't-bad' : 't-none'),
        canInvoice: can && !iv.invoiced && iv.ready, invoice: () => openMark(C, o.id, 'invoice', -1, null, iv.id), invAria: 'Record invoice for ' + name,
        canPay: can && iv.invoiced && iv.balance > 0.005, pay: () => openMark(C, o.id, 'pay', -1, null, iv.id), payAria: 'Record payment on ' + (iv.number || name)
      };
      r.dueLine = (r.due === '—' ? 'No due date yet' : 'Due ' + r.due) + (r.hasPaid ? ' · ' + r.paid : '');
      r.hasActs = r.canInvoice || r.canPay;
      return r;
    });
    const sent = (v.invoices || []).filter((x) => x.invoiced);
    return { rows: rows, words: 'Each milestone is its own invoice, recorded once its step is done; Paid is done when all are paid.' + (sent.length && v.balance > 0.005 ? ' ' + ORD.money(v.balance) + ' owed on the invoices sent.' : '') };
  }
  /* Record delivery: the steps technical records after it (Installed, Site acceptance), and the invoices they send */
  function siteAfter(v, st) {
    const later = v.rows.filter((r) => r.i > st.i && r.team === 'tech' && r.step.done === 'manual');
    if (!later.length) return '';
    const ivs = (v.invoices || []).filter((x) => !x.invoiced && later.some((r) => r.id === x.at));
    return 'Then technical records ' + F.list(later.map((r) => r.name)) + ' in the technical update' + (ivs.length ? '; ' + F.list(ivs.map((x) => x.share + '%')) + ' of the order is invoiced ' + (ivs.length > 1 ? 'then' : 'at ' + lowerFirst(ivs[0].step)) : '') + '.';
  }
  /* a milestone in a sentence: "30% with the order", "60% on shipping", "10% at site acceptance" */
  function msWords(list, m) { const n = ORD.msName(list, m.at); return (Math.round((num(m.share) || 0) * 100) / 100) + '% ' + (/^(With|On) /.test(n) ? lowerFirst(n) : 'at ' + lowerFirst(n)); }
  /* Add order › Payment schedule (Patch 3, board 5.6): one invoice, as before, or milestones, each its own invoice
     recorded once its step is done; a milestone whose invoice is sent stays as it is */
  function payVM(C, d, rec, was) {
    const rows = draftPlan(C, d), list = rec.steps || [], V = ORD.value(rec), amts = ORD.msAmounts(rec);
    const invStep = list.find((x) => x.done === 'invoiced');
    const sentOf = (id) => { const old = was ? ORD.planOf(was).find((x) => x.id === id) : null; return old ? ORD.sentInvoice(old) : null; };
    const anySent = rows.some((m) => sentOf(m.id));
    const opts = ORD.msSteps(list).map((x) => ({ v: x.id, label: ORD.msName(list, x.id) }));
    const used = (rs) => rs.map((m) => m.at);
    const sum = rows.reduce((a, m) => a + (num(m.share) || 0), 0);
    const legacy = !!(was && was.invoice && num(was.invoice.on) != null);
    const split = () => {
      const proc = docOf(C) && docOf(C).processes[d.processId], own = proc ? ORD.planFor(proc, list) : [];
      const ship = list.find((x) => x.done === 'shipped'), first = list.find((x) => x.done === 'added');
      const two = [first ? { id: ORD.newId('m'), share: '30', at: first.id } : null, ship ? { id: ORD.newId('m'), share: '70', at: ship.id } : null].filter(Boolean);
      setPlan(C, own.length ? own.map((m) => ({ id: m.id, share: str(m.share), at: m.at })) : two.length === 2 ? two : [{ id: ORD.newId('m'), share: '100', at: (opts[0] || {}).v || '' }]);
    };
    const add = () => {
      const cur = draftPlan(C, C.draft()), free = opts.find((o) => used(cur).indexOf(o.v) < 0);
      const left = Math.round((100 - cur.reduce((a, m) => a + (num(m.share) || 0), 0)) * 100) / 100;
      setPlan(C, cur.concat([{ id: ORD.newId('m'), share: left > 0 ? str(left) : '', at: free ? free.v : '' }]));
    };
    const edit = (i, k, v) => { const cur = draftPlan(C, C.draft()).map((m) => Object.assign({}, m)); if (!cur[i]) return; cur[i][k] = v; setPlan(C, cur); };
    return {
      has: rows.length > 0, one: !rows.length,
      oneText: invStep ? 'One invoice, recorded at ' + invStep.name + ', due Net ' + (rec.terms == null ? 30 : rec.terms) + '.' : 'Its process sends its invoices by a payment schedule: give it a milestone.',
      canSplit: !rows.length && !legacy && opts.length > 0, split: split, splitHint: legacy ? 'Its invoice is recorded already, so it stays one invoice.' : '',
      rows: rows.map((m, i) => {
        const sent = sentOf(m.id), w = 'Milestone ' + (i + 1);
        return {
          k: 'pm-' + m.id, n: String(i + 1), name: ORD.msName(list, m.at), share: m.share, shareAria: w + ' share', onShare: (e) => edit(i, 'share', e && e.target ? e.target.value : ''),
          at: m.at, atAria: w + ' invoiced', atOpts: opts.length ? opts : [{ v: '', label: 'No step to pick' }], onAt: (e) => edit(i, 'at', e && e.target ? e.target.value : ''),
          amount: num(m.share) > 0 ? ORD.money(amts[m.id]) : '—', locked: !!sent, open: !sent,
          sent: sent ? 'Sent: ' + (sent.number || 'invoice') + ', ' + ORD.money(sent.amount) : '',
          canRemove: !sent && rows.length > 1, removeAria: 'Remove milestone ' + (i + 1), remove: () => setPlan(C, draftPlan(C, C.draft()).filter((x) => x.id !== m.id))
        };
      }),
      total: 'In all ' + (Math.round(sum * 100) / 100) + '% · ' + ORD.money(V), totalCls: Math.abs(sum - 100) > 0.01 ? 'sub tx-bad' : 'sub',
      canAdd: rows.length > 0 && rows.length < 8 && opts.some((o) => used(rows).indexOf(o.v) < 0), add: add,
      canOne: rows.length > 0 && !anySent && !!invStep, one1: () => setPlan(C, []),
      hint: 'Each milestone is its own invoice, recorded once its step is done; Paid is done when all are paid.'
    };
  }
  function suggestion(C, d) {
    const prods = draftProducts(d);
    const list = ORD.deliverers(P(C), prods, isoDay(d.shipBy) != null ? isoDay(d.shipBy) : C.D.today).filter((x) => !TENT.hidden(P(C), x.obj.id) && !SAFE.endOf(C, x.obj.id));   // not one tentative in Planning, nor one that has ended
    const best = list[0];
    return best && (best.match || !prods.length) ? { id: best.obj.id, obj: best.obj } : { id: '', obj: null };
  }
  function addVM(C, s) {
    const d = s.d || {}, doc = docOf(C), Pf = P(C);
    const changing = !!s.data.id;
    const fixing = changing && !!s.data.fix;   // correcting a completed order (November 19)
    const copied = s.data.copyOf ? byId(C, s.data.copyOf) : null;
    const was = changing ? byId(C, s.data.id) : null;
    const rec = readDraft(C, s);
    const v = ORD.view(Object.assign({}, rec, { agreement: was ? was.agreement : null }), env(C));
    const agreed = !!(was && ORD.answered(was));
    const prods = (Pf.products || []).slice().sort(K.byOrder);
    /* what's ordered (November 13, board 5.1): line 1 lists the type's products, and those with no type yet */
    const dk = ORD.isKind(d.kind) ? d.kind : '';
    const cardKinds = dk ? (ORD.CARDS.find((c) => c[0] === ORD.cardOf(dk)) || [0, 0, 0, [dk]])[3] : null;
    const lineVMs = (d.lines || []).map((l, i) => {
      const custom = !!l.custom;
      /* a product whose type varies by model (December 7): line 1 lists its models of the card's type, and those with
         no type yet; each model says its type */
      const byM = !custom && ORD.isByModel(Pf, l.productId);
      const onCard = (m) => { const mk = ORD.modelKind(Pf, m.id); return !mk || cardKinds.indexOf(mk) >= 0 || m.id === l.modelId; };
      const models = custom ? [] : (Pf.models || []).filter((m) => m.productId === l.productId && (!byM || !(i === 0 && cardKinds) || onCard(m))).sort(K.byOrder);
      const total = (num(l.qty) || 0) * (moneyIn(l.unitPrice) || 0);
      const lk = (rec.lines[i] && rec.lines[i].kind) || '';
      const offer = i === 0 && cardKinds ? prods.filter((p) => ORD.offeredFor(Pf, p.id, cardKinds) || p.id === l.productId) : prods;
      return {
        k: 'dl-' + l.id, n: String(i + 1),
        product: custom ? CUSTOM : l.productId || '',
        prodOpts: [{ v: '', label: 'Choose a product' }].concat(offer.map((p) => ({ v: p.id, label: (p.name || p.id) + (i === 0 && cardKinds && !ORD.productKinds(Pf, p.id).length ? ' (no type yet)' : '') })), [{ v: CUSTOM, label: 'Custom item' + (i === 0 && dk ? ', ' + ORD.KIND_WORD[dk] : '') }]),
        unitPh: ORD.KIND_UNIT[lk] || 'each',
        onProduct: (e) => {
          const v = e && e.target ? e.target.value : '';
          const pid = v === CUSTOM ? '' : v;
          /* a custom item keeps nothing of a product; a product drops the custom item's name and the type the line had
             (December 7: a product whose type varies by model takes the card's until a model is picked). A typed product
             picked on line 1 switches what's ordered to its type; the unit follows the type unless typed by hand */
          const pk = ORD.productKind(Pf, pid), dkNow = ORD.isKind(C.draft().kind) ? C.draft().kind : '';
          const cur = (C.draft().lines || []).find((x) => x.id === l.id) || l;
          const nx = Object.assign({}, cur, v === CUSTOM ? { custom: true, productId: '', modelId: '' } : { custom: false, productId: pid, modelId: '', desc: '', kind: '' });
          const kOld = ORD.draftKind(Pf, cur, dkNow), kNew = ORD.draftKind(Pf, nx, i === 0 && pk ? pk : dkNow);
          const unitNow = String(cur.unit || '').trim();
          nx.unit = kNew && (!unitNow || unitNow === ORD.KIND_UNIT[kOld]) ? ORD.KIND_UNIT[kNew] : cur.unit || '';
          const ls = (C.draft().lines || []).map((x) => (x.id === l.id ? nx : x));
          const patch = { lines: ls };
          if (i === 0 && pk && pk !== dkNow) patch.kind = pk;
          const nd = Object.assign({}, C.draft(), patch);
          if (!C.draft().procPicked && !agreed) { const pp = procFor(C, ls, pid, patch.kind || dkNow); if (pp) patch.processId = pp; }
          if (!C.draft().delivPicked) patch.deliveringObjectiveId = suggestion(C, nd).id;
          C.setDraft(patch);
        },
        model: l.modelId || '', hasModels: models.length > 0,
        modelOpts: [{ v: '', label: byM && lk ? 'Any ' + ORD.KIND_WORD[lk] + ' model' : 'Any model' }]
          .concat(models.map((m) => { const mk = ORD.modelKind(Pf, m.id); return { v: m.id, label: (m.name || m.id) + (byM ? ' (' + (mk ? ORD.KIND_WORD[mk] : 'no type yet') + ')' : '') }; })),
        onModel: (e) => {
          const mid = e && e.target ? e.target.value : '';
          if (!byM) { C.setDraftPath('lines.' + i + '.modelId', mid); return; }
          /* a product whose type varies by model: picking a model sets the line's type (line 1's sets the card too);
             Any model, or a model with no type yet, keeps the type the line has */
          const dd = C.draft(), dkNow = ORD.isKind(dd.kind) ? dd.kind : '';
          const cur = (dd.lines || [])[i] || l, mk = ORD.modelKind(Pf, mid);
          const nx = Object.assign({}, cur, { modelId: mid }, mk ? { kind: mk } : {});
          const dkNew = i === 0 && mk ? mk : dkNow;
          const kOld = ORD.draftKind(Pf, cur, dkNow), kNew = ORD.draftKind(Pf, nx, dkNew);
          const unitNow = String(cur.unit || '').trim();
          if (kNew !== kOld && (!unitNow || unitNow === ORD.KIND_UNIT[kOld])) nx.unit = ORD.KIND_UNIT[kNew] || '';
          const ls = (dd.lines || []).map((x, j) => (j === i ? nx : x));
          const patch = { lines: ls };
          if (dkNew !== dkNow) patch.kind = dkNew;
          if (!dd.procPicked && !agreed) { const pp = procFor(C, ls, cur.productId, dkNew); if (pp) patch.processId = pp; }
          C.setDraft(patch);
        },
        isItem: custom, desc: l.desc || '', onDesc: (e) => C.setDraftPath('lines.' + i + '.desc', e && e.target ? e.target.value : ''),
        note: l.note || '', onNote: (e) => C.setDraftPath('lines.' + i + '.note', e && e.target ? e.target.value : ''),
        qty: str(l.qty), onQty: (e) => C.setDraftPath('lines.' + i + '.qty', e && e.target ? e.target.value : ''),
        unit: l.unit || '', onUnit: (e) => C.setDraftPath('lines.' + i + '.unit', e && e.target ? e.target.value : ''),
        kindTag: lk && (d.lines || []).length > 1 ? ORD.KIND_WORD[lk] : '', hasKindTag: !!(lk && (d.lines || []).length > 1),
        price: str(l.unitPrice), onPrice: (e) => C.setDraftPath('lines.' + i + '.unitPrice', e && e.target ? e.target.value : ''),
        total: ORD.money(total),
        canDel: (d.lines || []).length > 1,
        del: () => C.setDraft({ lines: (C.draft().lines || []).filter((x) => x.id !== l.id), requirements: (C.draft().requirements || []).map((q) => ((q.lineIds || []).indexOf(l.id) >= 0 ? Object.assign({}, q, { lineIds: q.lineIds.filter((id) => id !== l.id) }) : q)) }),
        aria: 'Line ' + (i + 1)
      };
    });
    const totalValue = (d.lines || []).reduce((a, l) => a + (num(l.qty) || 0) * (moneyIn(l.unitPrice) || 0), 0);
    /* requirements */
    const spec = ORD.specCheck(rec, Pf, specFn(C));
    const specBy = specByReq(spec.rows);
    const samples = (d.requirements || []).filter((q) => q.type === 'samples');
    const reqVMs = (d.requirements || []).map((q, i) => reqVM(C, rec, d, q, i, samples, specBy[q.id]));
    /* who delivers it, and how */
    const sug = suggestion(C, d);
    const bizDiv = (id) => { const dv = (Pf.divisions || []).find((x) => x.id === id); return !!(dv && dv.kind === 'biz'); };
    /* in Sales, not one that is tentative or dropped in Planning; anywhere, not one that has ended. Unless the order names it already */
    const delivs = (Pf.objectives || []).filter((o) => ORD.flags(o).delivers && !bizDiv(o.divisionId) && ((!TENT.hidden(Pf, o.id) && !SAFE.endOf(C, o.id)) || o.id === d.deliveringObjectiveId));
    /* the CTO, the CEO and leads may leave it with none, in the Orders app (November 18) */
    const free = freeHand(C);
    const delivOpts = (free ? [{ v: NONE, label: 'No objective' }] : [{ v: '', label: delivs.length ? 'Pick the objective that delivers it' : 'No objective delivers orders yet' }])
      .concat(delivs.map((o) => ({ v: o.id, label: (o.statement || o.id) + ' (' + divName(C, o.divisionId) + (o.quarter ? ', ' + F.q(o.quarter) : '') + ')' })));
    const delivId = d.deliveringObjectiveId === NONE ? NONE : d.deliveringObjectiveId || sug.id || (free ? NONE : '');
    const dob = delivId === NONE ? null : objOf(C, delivId);
    const delivHint = delivId === NONE ? 'No Execution objective lists it, so nothing tracks it there. The CTO, the CEO and leads move it along here.'
      : !delivs.length ? 'In Planning, the CTO or CEO ticks Delivers orders on an R&D objective.'
      : dob && delivId === sug.id ? 'Suggested: delivers ' + F.list(draftProducts(d).map((p) => productName(C, p))) + (dob.quarter ? ' in ' + F.q(dob.quarter) : '') + '. ' + (names(ORD.ownersOf(Pf, dob.id)) || 'No owner') + '.'
      : dob ? names(ORD.ownersOf(Pf, dob.id)) || 'No owner' : 'Suggested from the products, once a line names one.';
    const procs = ORD.processList(doc);
    const fromProd = draftProducts(d).map((p) => ORD.processOfProduct(Pf, p)).find(Boolean) || '';
    const procHint = agreed ? 'Fixed once technical agreed.' : !d.procPicked && d.processId === 'built-to-order' && (d.lines || []).some((x) => x.custom) ? 'Built to order: a custom item is made to order.' : d.processId && d.processId === fromProd ? 'From the ' + productName(C, draftProducts(d).find((p) => ORD.processOfProduct(Pf, p) === fromProd)) + '’s product setting.' : 'Picked here. Each product names its process in Planning.';
    /* dated steps */
    /* the PO step is done the moment the order is added: the preview shows its date like the others */
    const added = (r) => r.step.done === 'added';
    const steps = v.rows.map((r) => ({ k: 'ds-' + r.i, n: String(r.i + 1), name: r.name, team: ORD.TEAM_WORD[r.team] || r.team, rule: ORD.dueWords(r.step.due, rec.terms), date: r.done && !added(r) ? (r.skipped ? 'Skipped' : 'Done ' + dW(C, r.on)) : (r.done ? r.on : r.due) != null ? wkDay(C, r.done ? r.on : r.due) : 'No date yet', cls: r.done && !added(r) ? 'faint' : '' }));
    const agreeRow = v.rows.find((r) => r.step.done === 'answer');
    const owners = ORD.ownersOf(Pf, delivId);
    let ask = '';
    if (agreeRow && !agreeRow.done && agreeRow.due != null && !changing) ask = (owners.length ? firsts(owners) + (owners.length === 1 ? ' is' : ' are') : 'Technical is') + ' asked to agree by ' + (agreeRow.due - C.D.today < 7 && agreeRow.due >= C.D.today ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][ORD.dow(agreeRow.due)] : dW(C, agreeRow.due)) + '.';
    if (agreeRow && agreeRow.auto && !changing) ask = 'Technical agreement is skipped: catalog items with no added requirements.';
    if (changing) ask = agreed && was && ORD.reopens(was, rec, Pf) ? 'This change reopens Technical agreement: technical answers again. The earlier answer stays in the history.' : 'Lines, quantities, the spec, the ship date and requirements reopen Technical agreement when changed after it.';
    const firm = d.firmness || 'need';
    const firmWords = {
      need: 'Need: ' + (d.customer || 'the customer') + ' needs it by ' + (isoDay(d.shipBy) != null ? dW(C, isoDay(d.shipBy)) : 'the date') + '. Technical can only agree a later date as a deviation the customer accepts, and a slip past it turns the order off track.',
      asap: 'ASAP: ' + (d.customer || 'the customer') + ' wants it as soon as it can ship, with no date. Technical proposes the earliest date when they agree, and a slip past it makes the order at risk.',
      want: 'Want: technical can agree a later date, and Sales confirms it with the customer. A slip past it makes the order at risk. With no date given, technical proposes one when they agree.',
      tentative: 'Tentative: the date may still move, or none is given yet. Technical plans to it, or proposes one, and slips don’t change the order’s status.'
    }[firm];
    const fseg = (k) => ({ k: k, label: ORD.FIRM_WORD[k], on: firm === k ? 'true' : 'false', pick: () => C.setDraft({ firmness: k }) });
    const files = (d.files || []).map((f, i) => ({ k: 'df-' + (f.id || i), name: f.name || f.url, url: f.url || '', hasUrl: !!f.url, del: () => C.setDraft({ files: (C.draft().files || []).filter((x, j) => j !== i) }) }));
    /* the PO number (board 5.9): the customer's code, what's ordered and the next number, built as the sheet fills */
    const ckey = ORD.custKey(d.customer);
    const known = ckey ? ORD.codes(doc)[ckey] : null;
    const pl = fixing ? fixPlan(C, s) : null;
    const askCode = fixing ? !!(pl && pl.askCode) : !changing && !!ckey && !known;      // a new customer: its code, asked once (a correction's too)
    const codeNow = !ckey ? '' : known ? known.code : String(d.custCode || '').trim() ? ORD.cleanCode(d.custCode) : ORD.customerCode(doc, d.customer);
    const codeBad = askCode && String(d.custCode || '').trim() ? ORD.codeProblem(doc, d.customer, d.custCode) : '';
    const okNow = orderKindOf(C, rec);
    const noNow = changing ? was.no : !ORD.perCustomer(doc) ? ORD.nextNo(doc) : ORD.custNext(doc, d.customer);   // by customer (November 19): its next, none without a customer
    const fixedRef = changing && was.ref ? was.ref : '';
    const tok = (t, cls) => ({ t: t, cls: 'ord-tok' + (cls ? ' ' + cls : '') });
    const sep = { t: '-', cls: 'ord-sep' };
    const poToks = pl && pl.to ? [tok(pl.to)] : fixedRef ? [tok(fixedRef)] : [codeNow && !codeBad ? tok(codeNow) : tok('···', 'wait'), sep, okNow ? tok(ORD.typeCode(doc, okNow)) : tok('···', 'wait'), sep, noNow != null ? tok(String(noNow), 'n') : tok('···', 'wait')];
    const refNow = fixedRef || (codeNow && !codeBad && okNow ? codeNow + '-' + ORD.typeCode(doc, okNow) + '-' + noNow : '');
    /* What's ordered: five cards; the third with a build choice */
    const cardOn = ORD.cardOf(dk);
    const cards = ORD.CARDS.map((c) => ({ k: 'oc-' + c[0], label: c[1], desc: c[2], on: cardOn === c[0] ? 'true' : 'false', cls: 'ord-tc' + (cardOn === c[0] ? ' on' : ''), pick: () => pickCard(C, c[0]),
      isMem: c[0] === 'membrane', isCcm: c[0] === 'ccm', isFramed: c[0] === 'framed', isStack: c[0] === 'stack', isSys: c[0] === 'system' }));
    const builds = [['uccm', 'Unitized CCM'], ['mea', 'MEA']].map((b) => ({ k: 'ob-' + b[0], label: b[1], on: dk === b[0] ? 'true' : 'false', pick: () => setKind(C, b[0]) }));
    /* the dimensions each typed line is ordered in (the order sheet's Dimensions) */
    /* each typed line's spec (Patch 2, boards 5.2 to 5.6): its inputs by group, what's worked out from them, how it ships;
       a custom item or a product with no type, after line 1, picks its own type */
    const many = (d.lines || []).length > 1;
    const specBlocks = (d.lines || []).map((l, i) => {
      const rl = rec.lines[i] || {};
      const kind = rl.kind || '';
      const canType = i > 0 && !(l.custom ? '' : ORD.namedKind(Pf, l.productId, l.modelId));   // its model's type, or its product's, sets it
      if (!kind && !canType) return null;
      const ln = 'Line ' + (i + 1), base = 'lines.' + i + '.';
      const sp = l.spec || {}, sh = l.ships || {};
      /* a field named as its group is (Membrane area, What it’s for) shows no label of its own */
      const asGroup = (f, g) => String(f.label).toLowerCase() === String(g.group).replace(/^The CCM: /, '').toLowerCase();
      const groups = kind ? ORD.specGroups(kind, sp).map((g) => ({ k: 'sg-' + l.id + '-' + g.group, title: g.group, sub: g.sub, hasSub: !!g.sub,
        fields: g.fields.map((f) => { const vm = fieldVMOf(C, f, sp, base + 'spec', ln); if (asGroup(f, g)) { vm.many = false; vm.hasLab = false; } return vm; }) })) : [];
      const calcs = kind ? ORD.specCalcs(Pf, rl).map((x) => ({ k: 'sc-' + l.id + '-' + x.key, label: x.label, text: x.text })) : [];
      const ships = kind ? ORD.shipsOf(kind).map((f) => fieldVMOf(C, f, sh, base + 'ships', ln)) : [];
      const missing = kind ? ORD.specMissing(Pf, rl) : [];
      return {
        k: 'sb-' + l.id, title: ln + ' · ' + ORD.lineName(Pf, rl) + (kind ? ' · ' + ORD.KIND_WORD[kind] : ''), showTitle: many,
        canType: canType, typeAria: ln + ' type', typeV: ORD.isKind(l.kind) ? l.kind : '',
        typeOpts: [{ v: '', label: dk ? 'As line 1: ' + ORD.KIND_WORD[dk] : 'No type' }].concat(ORD.KINDS.map((x) => ({ v: x[0], label: x[1] }))),
        onType: (e) => setLineKind(C, i, e && e.target ? e.target.value : ''),
        groups: groups, hasGroups: groups.length > 0, calcs: calcs, hasCalcs: calcs.length > 0, ships: ships, hasShips: ships.length > 0,
        missing: missing.length ? 'Still to give: ' + F.list(missing.map(lowerFirst)) + '. Technical needs ' + (missing.length > 1 ? 'them' : 'this') + ' to build it.' : '', hasMissing: missing.length > 0
      };
    }).filter(Boolean);
    /* checks made from the spec: ticked by default; an unticked one stays listed, to tick again */
    const checkRows = [];
    (d.lines || []).forEach((l, i) => {
      const rl = rec.lines[i];
      if (!rl) return;
      const un = l.unchecked || [];
      ORD.specChecks(Pf, rl).forEach((c) => {
        const on = un.indexOf(c.key) < 0;
        const q = (rec.requirements || []).find((x) => x.fromSpec && x.fromSpec.lineId === l.id && x.fromSpec.key === c.key) || c.req;
        checkRows.push({ k: 'ck-' + l.id + '-' + c.key, on: on, cls: 'ord-ckr' + (on ? '' : ' off'), kind: ORD.reqKindWord(c.req.type), name: c.req.name, line: many ? 'line ' + (i + 1) : '', hasLine: many,
          target: ORD.reqTarget(q), aria: 'Check ' + c.req.name + (many ? ', line ' + (i + 1) : ''), toggle: (e) => toggleCheck(C, i, c.key, e && e.target ? !!e.target.checked : !on) });
      });
    });
    return {
      title: fixing ? 'Correct ' + ORD.label(was) : changing ? 'Change ' + ORD.label(was) : 'Add order',
      sub: (copied ? 'Copied from ' + ORD.label(copied) + ' · ' : '') + (rec.salesObjectiveId ? objName(C, rec.salesObjectiveId) : d.salesObjectiveId === NONE ? 'No Sales objective' : 'No Sales objective picked yet') + (changing ? '' : ' · will be ' + (refNow || ORD.label({ no: ORD.nextNo(doc) }))),   // with no type yet, PO-1056 until it has one
      /* the Orders app (November 15, board 6.5): which Sales objective takes it, beside which Execution objective delivers it */
      takes: APP === 'orders' ? takesVM(C, d, copied, was) : null,
      cards: cards, builds: builds, isFramed: cardOn === 'framed',
      cardHint: dk ? 'Picks the type for line 1 and lists only its products, and those with no type yet. A product picked from the catalog sets it too.' : 'Picks the type for line 1. A product picked from the catalog sets it too; with none, the order reads as today.',
      poToks: poToks, poHint: fixing ? (pl && pl.to ? 'Follows its corrected customer or type; ' + ORD.label(was) + ' still finds it.' : 'Kept. It follows a corrected customer or type.') : fixedRef ? 'Fixed once the order is added.' : [d.customer ? String(d.customer).trim() : 'The customer', okNow ? ORD.KIND_WORD[okNow] : 'what’s ordered', changing ? 'its number' : 'the next number'].join(' · ') + (okNow ? '. Fixed once the order is added.' : '. With no type, it stays PO-' + noNow + ' until its product has one.'),
      askCode: askCode, custCode: askCode ? (String(d.custCode || '') || codeNow) : '', onCustCode: C.bindDraft('custCode'),
      codeHint: codeBad || 'New: no orders yet. Its first three letters; change it before saving.', codeCls: codeBad ? 'hint t-bad' : 'hint',
      contact: d.contact || '', onContact: C.bindDraft('contact'),
      shipAddr: d.shipAddr || '', onShipAddr: C.bindDraft('shipAddr'), shipCountry: d.shipCountry || '', onShipCountry: C.bindDraft('shipCountry'),
      countryHint: String(d.shipCountry || '').trim() && !isUs(d.shipCountry) ? 'Outside the US, so technical adds the exporter ref when it ships.' : 'The exporter ref is asked for shipments abroad.',
      notes: d.notes || '', onNotes: C.bindDraft('notes'),
      customerReqs: d.customerReqs || '', onCustomerReqs: C.bindDraft('customerReqs'),
      specBlocks: specBlocks, hasSpecs: specBlocks.length > 0,
      checkRows: checkRows, hasChecks: checkRows.length > 0, noChecks: !checkRows.length,
      checksSays: checkRows.length ? F.plural(checkRows.filter((r) => r.on).length, 'check') + ' made from the spec. Each ticked one becomes a target in Execution, as the requirements typed below do.' : '',
      customer: d.customer || '', onCustomer: C.bindDraft('customer'),
      customerPo: d.customerPo || '', onCustomerPo: C.bindDraft('customerPo'),
      receivedOn: d.receivedOn || '', onReceived: C.bindDraft('receivedOn'),
      files: files, hasFiles: files.length > 0, fileName: d.fileName || '', onFileName: C.bindDraft('fileName'), fileUrl: d.fileUrl || '', onFileUrl: C.bindDraft('fileUrl'),
      addFile: () => {
        const dd = C.draft();
        const nm = String(dd.fileName || '').trim(), url = String(dd.fileUrl || '').trim();
        if (!nm && !url) { C.sheetErr('Give the file a name or a link.'); return; }
        if (url && !/^https?:\/\//i.test(url)) { C.sheetErr('A link starts with https://'); return; }
        C.setDraft({ files: (dd.files || []).concat([{ id: ORD.newId('f'), name: nm || url.replace(/^.*\//, ''), url: url }]), fileName: '', fileUrl: '' });
      },
      lines: lineVMs, addLine: () => C.setDraft({ lines: (C.draft().lines || []).concat([blankLine(false)]) }), total: ORD.money(totalValue),
      addCustom: () => {
        const ls = (C.draft().lines || []).concat([blankLine(true, ORD.KIND_UNIT[C.draft().kind] || '')]);
        const patch = { lines: ls };
        if (!C.draft().procPicked && !agreed) { const pp = procFor(C, ls, ''); if (pp) patch.processId = pp; }
        C.setDraft(patch);
      },
      terms: str(d.terms), onTerms: C.bindDraft('terms'),
      shipBy: firm === 'asap' ? '' : d.shipBy || '', onShipBy: C.bindDraft('shipBy'), shipOff: firm === 'asap',
      shipHint: firm === 'need' ? 'Required for a need date.' : firm === 'asap' ? 'None for ASAP: technical proposes one.' : 'Optional for a ' + firm + ' date.',
      fsegs: [fseg('need'), fseg('want'), fseg('tentative'), fseg('asap')], firmWords: firmWords,
      pay: payVM(C, d, rec, was),
      reqs: reqVMs, hasReqs: reqVMs.length > 0, noReqs: !reqVMs.length,
      noReqsText: checkRows.length ? 'No requirements typed in. A catalog order needs none.' : 'No requirements. A catalog order needs none; From stock then skips Technical agreement.',
      reqMenuOpen: C.isMenu('ord.addreq'), toggleReqMenu: () => C.toggleMenu('ord.addreq'), reqAboveCls: C.isMenu('ord.addreq') ? 'above' : 'anchor',
      reqKinds: ORD.REQ_TYPES.map((t) => ({ k: t[0], label: t[1], desc: t[2], add: () => addReq(C, t[0]) })),
      specWords: spec.words, hasSpecWords: (d.requirements || []).some((q) => q.type === 'kpi' || q.type === 'dim'),
      delivOpts: delivOpts, deliv: delivId, onDeliv: (e) => C.setDraft({ deliveringObjectiveId: e && e.target ? e.target.value : '', delivPicked: true }), delivHint: delivHint,
      procOpts: procs.map((p) => ({ v: p.id, label: p.name || p.id })), proc: d.processId || '', procLocked: agreed || fixing, onProc: (e) => C.setDraft({ processId: e && e.target ? e.target.value : '', procPicked: true }),
      procHint: fixing ? 'Kept: a correction doesn’t change its steps.' : procHint,
      steps: steps, hasSteps: !fixing && steps.length > 0,
      stepNote: changing ? '' : 'If technical agrees a different ship date, the steps after agreement move with it. For a need date, the customer has to accept it first.',
      ask: fixing ? 'A correction reopens nothing: every step stays done.' : ask,
      okLabel: fixing ? 'Save correction' : changing ? 'Save changes' : 'Add order',
      save: () => (fixing ? saveFix(C, s) : saveAdd(C, s)),
      fix: fixing ? fixVM(C, s, rec, was, pl) : null, notFix: !fixing,
      err: s.err || '', hasErr: !!s.err
    };
  }
  function reqVM(C, rec, d, q, i, samples, specRow) {
    const open = d.reqOpen === q.id;
    const set = (k) => (e) => C.setDraftPath('requirements.' + i + '.' + k, e && e.target ? e.target.value : e);
    const pick = (k, val) => () => C.setDraftPath('requirements.' + i + '.' + k, val);
    const r = reqRead(q);
    const seg = (k, val, label) => ({ k: k + '-' + val, label: label, on: q[k] === val ? 'true' : 'false', pick: pick(k, val) });
    const uw = unitWord(C, rec, r);
    /* Applies to: every line, or the lines picked (shown once the order has two lines, or when some are picked) */
    const some = q.scope === 'some';
    const pickedIds = q.lineIds || [];
    const lineChoices = (rec.lines || []).map((l, j) => {
      const on = pickedIds.indexOf(l.id) >= 0;
      return { k: 'rql-' + q.id + '-' + l.id, label: 'Line ' + (j + 1) + ': ' + ORD.lineText(P(C), l), on: on,
        toggle: (e) => { const cur = ((C.draft().requirements || [])[i] || {}).lineIds || []; const want = e && e.target ? !!e.target.checked : !on; C.setDraftPath('requirements.' + i + '.lineIds', want ? cur.filter((x) => x !== l.id).concat([l.id]) : cur.filter((x) => x !== l.id)); } };
    });
    const sc = ORD.reqScope(rec, r);
    const sampleOpts = [{ v: '', label: q.type === 'dim' ? 'Every ' + uw : q.targetType === 'statistical' ? 'All readings' : 'Latest reading' }].concat(samples.filter((x) => x.id !== q.id).map((x) => ({ v: x.id, label: (x.name || 'Sample count') + ', ' + (ORD.sampleTotal(rec, reqRead(x)) || 0) })));
    const usedBy = (d.requirements || []).filter((x) => x.sampleId === q.id && x.id !== q.id).map((x) => x.name || 'Unnamed');
    /* what a dimension becomes: one KPI per size (November 10) */
    const multi = q.type === 'dim' && (q.shape === 'lw' || q.shape === 'lwt');
    const sizes = q.type === 'dim' ? ORD.dimAxes(r) : [];
    const how = q.spec === 'tol' || q.spec === 'minmax' ? 'the average reading within' : q.spec === 'max' ? 'the largest reading at most' : 'the smallest reading at least';
    const sizeSays = (ax) => { const l = ORD.dimLimits(ax); return l.lo == null && l.hi == null ? null : how + ' ' + (q.spec === 'tol' || q.spec === 'minmax' ? ORD.qtyText(l.lo, ax.unit).replace(/\s.*$/, '') + ' to ' + ORD.qtyText(l.hi, ax.unit) : ORD.qtyText(q.spec === 'max' ? l.hi : l.lo, ax.unit)); };
    const dimSays = q.type !== 'dim' ? ''
      : !multi ? (sizeSays(sizes[0]) ? 'Becomes one KPI on Built and tested: ' + sizeSays(sizes[0]) + '.' : 'Becomes one KPI on Built and tested when technical agrees.')
      : 'Becomes ' + (sizes.length + ORD.dimCalcs(r).length) + ' KPIs on Built and tested, one per size' + (ORD.dimCalcs(r).length ? ' and one for its ' + F.list(ORD.dimCalcs(r).map((x) => x[1].toLowerCase())) : '') + ': ' + F.list(sizes.map((ax) => (q.name || 'Dimension') + ' - ' + ax.label).concat(ORD.dimCalcs(r).map((x) => (q.name || 'Dimension') + ' - ' + x[1]))) + ', each ' + how + ' its ' + (q.spec === 'tol' || q.spec === 'minmax' ? 'tolerance' : 'limit') + '.' +
        (ORD.dimCalcs(r).length ? ' The ' + F.list(ORD.dimCalcs(r).map((x) => x[1].toLowerCase())) + (ORD.dimCalcs(r).length > 1 ? ' are' : ' is') + ' worked out: the sizes’ limits multiplied, and each ' + uw + '’s readings multiplied.' : '');
    const shapePick = (k) => () => {
      const cur = (C.draft().requirements || [])[i] || {};
      if (cur.shape === k) return;
      const patch = { shape: k };
      /* the single size becomes the length, and back, where the other is still blank */
      const F6 = ['nominal', 'tol', 'limit', 'dlo', 'dhi', 'unit'];
      const blank = (x) => !F6.some((f) => String((x || {})[f] || '').trim());
      const L = (cur.axes || {}).L || {};
      if (k !== 'one' && (cur.shape || 'one') === 'one' && blank(L)) patch.axes = Object.assign({}, cur.axes, { L: F6.reduce((a, f) => Object.assign(a, { [f]: cur[f] || '' }), {}) });
      if (k === 'one' && (cur.shape || 'one') !== 'one' && blank(cur)) F6.forEach((f) => { patch[f] = L[f] || ''; });
      C.setDraftPath('requirements.' + i, Object.assign({}, cur, patch));
    };
    const axisVMs = multi ? ORD.DIM_AXES[q.shape].map((a) => {
      const x = (q.axes || {})[a[0]] || {};
      const at = (f) => (e) => C.setDraftPath('requirements.' + i + '.axes.' + a[0] + '.' + f, e && e.target ? e.target.value : e);
      return { k: 'ax-' + q.id + '-' + a[0], label: a[1], isTol: q.spec === 'tol', isLimit: q.spec === 'max' || q.spec === 'min', isMinMax: q.spec === 'minmax',
        vNominal: x.nominal || '', onNominal: at('nominal'), vTol: x.tol || '', onTol: at('tol'), vLimit: x.limit || '', onLimit: at('limit'), vDlo: x.dlo || '', onDlo: at('dlo'), vDhi: x.dhi || '', onDhi: at('dhi'),
        vUnit: x.unit || '', onUnit: at('unit'), uHint: a[0] === 'T' ? 'µm' : 'mm' };
    }) : [];
    /* area (L × W) and volume (L × W × T), worked out from the sizes (November 12) */
    const calcVMs = multi ? ORD.DIM_CALCS[q.shape].map((x) => {
      const on = !!(q.calc && Object.prototype.hasOwnProperty.call(q.calc, x[0]));
      const r1 = Object.assign({}, r, { calc: Object.assign({}, r.calc, { [x[0]]: on ? String(q.calc[x[0]] || '').trim() : '' }) });
      const c = ORD.calcInfo(r1, x[0]), units = ORD.calcUnits(r1, x[0]);
      const toggle = (e) => { const cur = Object.assign({}, ((C.draft().requirements || [])[i] || {}).calc); const want = e && e.target ? !!e.target.checked : !on; if (want) cur[x[0]] = cur[x[0]] || ''; else delete cur[x[0]]; C.setDraftPath('requirements.' + i + '.calc', cur); };
      return { k: 'calc-' + q.id + '-' + x[0], label: x[1] + ' (' + x[2].join(' × ') + ')', on: on, toggle: toggle, aria: x[1] + ' of ' + (q.name || 'the dimension') + ', ' + x[2].join(' × '),
        hasUnits: on && units.length > 0, unitOpts: units.map((u) => ({ v: u, label: u })), unitV: c ? c.unit : units[0] || '', unitAria: x[1] + ' unit',
        onUnit: (e) => C.setDraftPath('requirements.' + i + '.calc.' + x[0], e && e.target ? e.target.value : e),
        says: !on ? '' : c ? ORD.calcWords(c) + ', worked out from the sizes' + (c.converts ? '' : ' (their units aren’t lengths, so the numbers multiply as typed)') : 'Fill in the sizes to work it out.' };
    }) : [];
    return {
      k: 'rq-' + q.id, kind: ORD.reqKindWord(q.type), name: q.name || 'Unnamed', scope: some && !pickedIds.length ? 'No line picked yet' : sc ? sc.charAt(0).toUpperCase() + sc.slice(1) : '', hasScope: some || !!sc,
      showScope: (rec.lines || []).length > 1 || some, isSome: some, lineChoices: lineChoices,
      scopeSegs: [seg('scope', 'all', 'All lines'), seg('scope', 'some', 'Some lines')],
      scopeHint: some ? 'Pick the lines it applies to. Each picked line’s units count where it is checked on every unit.' : 'Applies to every line on the order.',
      target: reqTargetWords(C, rec, r) || '—', targetLines: q.type === 'dim' && multi ? targetLines(C, rec, r) : [{ k: 'tl-' + q.id, text: reqTargetWords(C, rec, r) || '—' }],
      on: checkedOn(C, rec, r), spec: specRow ? specRow.spec : '—', specLines: specLines(q, specRow), specCls: specRow && specRow.ok === false ? 'tx-bad' : specRow && specRow.ok ? 'tx-ok' : 'faint',
      open: open, toggle: () => C.setDraft({ reqOpen: open ? '' : q.id }), toggleLabel: (open ? 'Close ' : 'Edit ') + (q.name || 'requirement'), chevCls: 'ord-chev' + (open ? ' on' : ''),
      del: () => C.setDraft({ requirements: (C.draft().requirements || []).filter((x) => x.id !== q.id).map((x) => (x.sampleId === q.id ? Object.assign({}, x, { sampleId: '' }) : x)), reqOpen: '' }), delLabel: 'Remove ' + (q.name || 'requirement'),
      vName: q.name || '', onName: set('name'),
      isKpi: q.type === 'kpi', isDim: q.type === 'dim', isSamples: q.type === 'samples', isPass: q.type === 'passfail', isDoc: q.type === 'doc',
      ttSegs: [seg('targetType', 'demonstration', 'Demonstration'), seg('targetType', 'statistical', 'Statistical'), seg('targetType', 'binary', 'Pass or fail')],
      notBinary: q.type === 'kpi' && q.targetType !== 'binary', isStat: q.type === 'kpi' && q.targetType === 'statistical',
      dirSegs: [seg('direction', 'up', 'At least'), seg('direction', 'down', 'At most'), seg('direction', 'range', 'Range')],
      isRange: q.direction === 'range', notRange: q.direction !== 'range',
      vTarget: q.target || '', onTarget: set('target'), vLo: q.lo || '', onLo: set('lo'), vHi: q.hi || '', onHi: set('hi'),
      vUnit: q.unit || '', onUnit: set('unit'),
      statOpts: STATS.map((x) => ({ v: x[0], label: x[1] })), vStat: q.statistic || 'average', onStat: set('statistic'),
      sampleOpts: sampleOpts, vSample: q.sampleId || '', onSample: set('sampleId'),
      specSegs: [seg('spec', 'tol', '± tolerance'), seg('spec', 'max', 'At most'), seg('spec', 'min', 'At least'), seg('spec', 'minmax', 'Min / max')],
      shapeSegs: ORD.DIM_SHAPES.map((x) => ({ k: x[0], label: x[1], on: (q.shape || 'one') === x[0] ? 'true' : 'false', pick: shapePick(x[0]) })),
      isOneDim: q.type === 'dim' && !multi, isAxes: multi, axes: axisVMs, axCls: 'ord-axes' + (q.spec === 'max' || q.spec === 'min' ? ' one' : ''), calcs: calcVMs, hasCalcs: calcVMs.length > 0,
      isTol: q.spec === 'tol', isLimit: q.spec === 'max' || q.spec === 'min', isMinMax: q.spec === 'minmax',
      vNominal: q.nominal || '', onNominal: set('nominal'), vTol: q.tol || '', onTol: set('tol'), vLimit: q.limit || '', onLimit: set('limit'), vDlo: q.dlo || '', onDlo: set('dlo'), vDhi: q.dhi || '', onDhi: set('dhi'),
      dimSays: dimSays,
      vCount: q.count || '', onCount: set('count'),
      perSegs: [seg('per', 'unit', 'Each ' + uw), seg('per', 'order', 'In all')],
      vShipped: !!q.shipped, onShipped: (e) => C.setDraftPath('requirements.' + i + '.shipped', !!(e && e.target && e.target.checked)),
      samplesSays: usedBy.length ? 'Used by ' + F.list(usedBy) + '. ' + (ORD.sampleTotal(rec, r) || 0) + ' in all: the targets it is used by each expect that many readings.' : 'Not used by a KPI yet. Pick it under Checked on in a KPI or a dimension.',
      vCriterion: q.criterion || '', onCriterion: set('criterion'),
      onSegs: [seg('on', 'each', 'Every ' + uw), seg('on', 'once', 'Once')],
      aria: 'Requirement ' + (i + 1) + ': ' + (q.name || ORD.reqKindWord(q.type))
    };
  }
  function addReq(C, type) {
    const d = C.draft();
    const q = reqDraft({ type: type, name: '', per: 'unit', spec: 'tol', on: type === 'doc' ? 'once' : 'each' });
    C.setDraft({ requirements: (d.requirements || []).concat([q]), reqOpen: q.id });
    C.closeMenus();
  }
  /* inline (a cell changed in place, November 19): no sheet; a problem is returned, '' once saved, and only a reopened
     agreement is said in a toast */
  function saveAdd(C, s, inline) {
    const no = (m) => { if (!inline) C.sheetErr(m); return m; };
    const doc = docOf(C);
    if (!doc) return no('The orders aren’t loaded yet.');
    const rec = readDraft(C, s);
    const err = ORD.validate(rec, freeHand(C) ? { objectives: false } : null);   // the CTO, the CEO and leads may leave them blank here
    if (err) return no(err);
    if (!(rec.terms >= 0)) return no('Payment terms must be a number of days.');
    const was = s.data.id ? byId(C, s.data.id) : null;
    const lost = was ? ORD.planOf(was).filter((m) => ORD.sentInvoice(m) && !(rec.payPlan || []).some((x) => x.id === m.id)) : [];
    if (lost.length) return no('The ' + ORD.msName(was.steps, lost[0].at).replace(/^[A-Z]/, (c) => c.toLowerCase()) + ' invoice is sent: that milestone stays.');
    /* a new customer's code (board 5.9): the one offered, or changed before saving */
    const d0 = s.d || {}, ckey = ORD.custKey(rec.customer);
    const newCust = !was && !ORD.codes(doc)[ckey];
    const code = newCust ? (String(d0.custCode || '').trim() ? ORD.cleanCode(d0.custCode) : ORD.customerCode(doc, rec.customer)) : '';
    if (newCust) { const bad = ORD.codeProblem(doc, rec.customer, code); if (bad) return no('Customer code: ' + bad); }
    if (was) {
      let reopened = false;
      const what = changeWords(C, was, rec);
      const ok = change(C, was.id, (o, x) => {
        const before = K.clone(o);
        reopened = !!(o.agreement && ORD.reopens(o, rec, P(C)));
        putOrder(o, rec);
        if (o.processId !== rec.processId && !ORD.answered(o)) {
          const proc = x.doc.processes[rec.processId];
          if (proc) { o.processId = proc.id; o.processName = proc.name; o.steps = K.clone(proc.steps); }
        }
        if (reopened) { o.pastAgreements = (o.pastAgreements || []).concat([o.agreement]); o.agreement = null; delete o.sentBack; }
        const sn = ORD.snWords(ORD.snFollow(x.doc, P(C), before, o), o).join('; ');   // serial numbers following its lines (November 19)
        log(o, x, 'Changed' + (what ? ': ' + [what, sn].filter(Boolean).join('; ') : ' the order') + (reopened ? '. Technical agreement reopened' : ''));   // whatever moves them is a change with words of its own
      });
      if (!ok) return inline ? 'Not saved.' : undefined;
      if (!inline || reopened) C.toast(reopened ? ORD.label(was) + ' changed. Technical agreement reopened.' : ORD.label(was) + ' changed.', 'ok');
      if (!inline) C.closeSheet();
      return '';
    }
    let label = '', given = '';
    const ok = act(C) && C.mutate((D) => {
      const dd = D.orders;
      const no = ORD.nextNo(dd);
      const id = ORD.newId('ord', dd.orders);
      const now = C.now(), who = me(C);
      const o = Object.assign(K.clone(rec), { id: id, no: no, agreement: null, pastAgreements: [], shipments: [], acceptance: null, invoice: null, payments: [], cancelled: null, createdAt: now, createdBy: who, changedAt: now, changedBy: who, history: [] });
      putExtra(o, rec);
      delete o.ref;
      if (newCust) ORD.storeCode(dd, rec.customer, code);
      log(o, { now: now, who: who }, 'Added the order');
      dd.orders[id] = o;
      dd.seq = no;
      ORD.number(dd, P(C));      // its PO number: TAM-MEM-1052, once its type is known (else PO-1052 until then)
      given = ORD.snGive(dd, P(C), o);   // serial numbers (November 19): its units CT-1, CT-2 … from its customer's count
      label = ORD.label(o);
    });
    if (!ok) return;
    const v = ORD.view(Object.values(docOf(C).orders).find((o) => ORD.label(o) === label), env(C));
    const ag = v.rows.find((r) => r.step.done === 'answer');
    const askd = v.techOwners.length ? firsts(v.techOwners) + (v.techOwners.length > 1 ? ' are' : ' is') : APP === 'orders' && !objOf(C, v.o.deliveringObjectiveId) ? 'The CTO, the CEO and leads are' : 'Technical is';
    C.toast(label + ' added.' + (given ? ' Serial number' + (/,| thru /.test(given) ? 's ' : ' ') + given + '.' : '') + (ag && !ag.done && ag.due != null ? ' ' + askd + ' asked to agree by ' + dW(C, ag.due) + '.' : ''), 'ok');
    C.closeSheet();
  }
  /* the fields Change order sets on an order (a correction too); an empty extra one is left off, or removed */
  const EXTRA = ['contact', 'shipTo', 'notes', 'customerReqs'];
  function putExtra(o, rec) { EXTRA.forEach((k) => { if (rec[k] == null || rec[k] === '') delete o[k]; else o[k] = K.clone(rec[k]); }); }
  function putOrder(o, rec) {
    /* a line keeps what technical recorded it made (November 13) */
    const madeOf = {};
    (o.lines || []).forEach((l) => { if (l && l.made) madeOf[l.id] = l.made; });
    ['customer', 'customerPo', 'receivedOn', 'files', 'lines', 'terms', 'shipBy', 'firmness', 'requirements', 'deliveringObjectiveId'].concat(APP === 'orders' ? ['salesObjectiveId'] : []).forEach((k) => { o[k] = K.clone(rec[k]); });
    if (rec.payPlan) o.payPlan = K.clone(rec.payPlan); else delete o.payPlan;   // its payment schedule (Patch 3)
    o.lines.forEach((l) => { if (madeOf[l.id]) l.made = madeOf[l.id]; });
    putExtra(o, rec);
    if (rec.offCatalog) o.offCatalog = true; else delete o.offCatalog;
  }
  function changeWords(C, a, b) {
    const out = [];
    if ((a.customer || '') !== (b.customer || '')) out.push('customer');
    if ((a.receivedOn == null ? null : a.receivedOn) !== (b.receivedOn == null ? null : b.receivedOn)) out.push('order date ' + (a.receivedOn == null ? 'none' : F.day(a.receivedOn)) + ' to ' + (b.receivedOn == null ? 'none' : F.day(b.receivedOn)));
    const qa = (a.lines || []).map((l) => l.qty).join(','), qb = (b.lines || []).map((l) => l.qty).join(',');
    const what = (o) => (o.lines || []).map((l) => [l.productId || '', l.modelId || '', l.custom ? 'c' : '', l.desc || ''].join('|')).join(',');
    const notes = (o) => (o.lines || []).map((l) => l.note || '').join('\n');
    if ((a.lines || []).length !== (b.lines || []).length) out.push('lines');
    else {
      if (what(a) !== what(b)) out.push('items');
      if (qa !== qb) out.push('quantity ' + qa + ' to ' + qb);
    }
    if (notes(a) !== notes(b)) out.push('line notes');
    if ((a.lines || []).map((l) => l.unit || '').join('|') !== (b.lines || []).map((l) => l.unit || '').join('|') && (a.lines || []).length === (b.lines || []).length) out.push('unit');
    if (ORD.value(a) !== ORD.value(b)) out.push('value ' + ORD.money(ORD.value(a)) + ' to ' + ORD.money(ORD.value(b)));
    if ((a.shipBy == null ? null : a.shipBy) !== (b.shipBy == null ? null : b.shipBy)) out.push('ship by ' + (a.shipBy == null ? 'none' : F.day(a.shipBy)) + ' to ' + (b.shipBy == null ? 'none' : F.day(b.shipBy)));
    const fw = (f) => (f === 'asap' ? 'ASAP' : String(f || ''));
    if (a.firmness !== b.firmness) out.push(fw(a.firmness) + ' to ' + fw(b.firmness));
    const typed = (o) => (o.requirements || []).filter((q) => !q.fromSpec);   // the checks made from the spec follow it
    if (!ORD.sameReqs(typed(a), typed(b))) out.push('requirements');
    if ((a.salesObjectiveId || '') !== (b.salesObjectiveId || '')) out.push('taken by ' + objName(C, b.salesObjectiveId));
    if ((a.deliveringObjectiveId || '') !== (b.deliveringObjectiveId || '')) out.push('delivered by ' + objName(C, b.deliveringObjectiveId));
    if ((a.terms == null ? 30 : a.terms) !== b.terms) out.push('terms Net ' + b.terms);
    if ((a.customerPo || '') !== (b.customerPo || '')) out.push('PO number');
    if (JSON.stringify(a.files || []) !== JSON.stringify(b.files || [])) out.push('files');
    const dims = (o) => JSON.stringify((o.lines || []).map((l) => [ORD.lineKind(P(C), l), l.spec || null]));
    if (dims(a) !== dims(b)) out.push('type or spec');
    const ships = (o) => JSON.stringify((o.lines || []).map((l) => l.ships || null));
    if (ships(a) !== ships(b)) out.push('how it ships');
    const plan = (o) => JSON.stringify(ORD.planOf(o).map((m) => [m.id, m.share, m.at]));
    if (plan(a) !== plan(b)) out.push(ORD.hasPlan(b) ? 'payment schedule' : 'one invoice in place of its schedule');
    const checks = (o) => JSON.stringify((o.lines || []).map((l) => (l.unchecked || []).slice().sort()));
    if (checks(a) !== checks(b)) out.push('checks from the spec');
    const said = (o, k) => JSON.stringify(o[k] == null || o[k] === '' ? null : o[k]);
    if (said(a, 'contact') !== said(b, 'contact')) out.push('point of contact');
    if (said(a, 'shipTo') !== said(b, 'shipTo')) out.push('shipping address');
    if (said(a, 'notes') !== said(b, 'notes')) out.push('order notes');
    if (said(a, 'customerReqs') !== said(b, 'customerReqs')) out.push('the customer’s requirements');
    return out.join(', ');
  }

  /* ------------------------------------------------------------ a cell changed in place (the Orders app, November 19)
     Asked (Corey, November 19): "Make cells on the "Ship Out Samples" table editable (user permissions allowing) without
     needing to open the order modal." A cell of an order line takes the change its own sheet would make, for the people
     that sheet is for: the order's fields as Change order saves them (Sales on an order not closed: the customer, its
     PO number, the order date, firmness, a line's quantity, unit and price; validated, agreement reopened when the
     change calls for it, the history naming it), the technical update's (technical: names, number made, the process
     record, dimensions as made, notes on production, as ORD.setTech), and the last shipment's carrier, tracking and
     exporter ref. Everything else (dates of steps, shipped, invoices, payments, objectives) stays with its sheet. */
  const CELL_SALES = { customer: 'text', customerPo: 'text', receivedOn: 'date', qty: 'num', unit: 'text', unitPrice: 'money', firmness: 'choice' };
  const CELL_SHIP = { carrier: 1, tracking: 1, exporterRef: 1 };
  const CELL_FIRM = [['need', 'Need'], ['want', 'Want'], ['tentative', 'Tentative'], ['asap', 'ASAP']];
  /* what a cell may take here: { type: 'text' | 'num' | 'money' | 'date' | 'choice' | 'size', opts, hint }, or null.
     fix: { why } while correcting completed orders (November 19): a completed order's cells for the CTO and the CEO */
  function cellOf(C, id, lineId, key, fix) {
    if (APP !== 'orders') return null;
    const o = byId(C, id);
    if (!o) return null;
    const l = lineId ? (o.lines || []).find((x) => x && x.id === lineId) || null : null, v = viewOf(C, o), R = rights(C, v);
    if (fix && canCorrect(C, o)) return fixCellOf(C, o, l, key);   // fix is only ever set with why
    if (CELL_SALES[key]) {
      if (!R.sales || v.cancelled || v.closed) return null;
      if (/^(qty|unit|unitPrice)$/.test(key) && !l) return null;
      if (key === 'unitPrice' && hideMoney(C)) return null;
      /* as the order's sheet says before a change that reopens agreement */
      const note = /^(qty|unit|firmness)$/.test(key) && ORD.answered(o) ? 'Changing it reopens Technical agreement.' : '';
      return Object.assign(key === 'firmness' ? { type: 'choice', opts: CELL_FIRM.map((x) => ({ v: x[0], label: x[1] })) } : { type: CELL_SALES[key] }, note ? { note: note } : {});
    }
    if (!R.tech || v.cancelled || !l) return null;
    return techCellOf(C, o, l, key);
  }
  /* technical's cells: the last shipment's words, the line's technical update */
  function techCellOf(C, o, l, key) {
    if (!l) return null;
    if (CELL_SHIP[key]) return ORD.lastShipOf(o)[l.id] ? { type: 'text' } : null;
    if (key === 'names') return { type: 'text' };
    if (key === 'techNotes') return { type: 'rich' };   // rich notes (November 19)
    if (key === 'made') return { type: 'num' };
    const f = ORD.IMPORT_FIELDS.find((x) => x.tech && x.key === key && /^(proc|dims):/.test(key));
    if (!f) return null;
    const lk = ORD.lineKind(P(C), l);
    if (/^proc:/.test(key)) return f.kinds.indexOf(lk) >= 0 && !ORD.procOld(lk).some((p) => p[1] === f.label) ? { type: f.num ? 'num' : 'text' } : null;   // CCM's from before: read only (N-3)
    const sf = ORD.madeOf(lk, l.spec).find((y) => y.made === f.label);
    return sf ? { type: 'size', hint: 'Like ' + (sf.axes.length > 1 ? sf.axes.map(() => '150').join(' × ') : '18') + (sf.unit ? ' ' + sf.unit : '') } : f.free ? { type: 'text' } : null;
  }
  /* a Sales cell into Change order's draft: '' or what stops it */
  function cellDraft(d, ln, key, t) {
    if (key === 'customer') d.customer = t;   // none: Change order's own words
    else if (key === 'customerPo') d.customerPo = t;
    else if (key === 'receivedOn') { const day = ORD.importDay(t); if (day == null) return 'The order date must be a date.'; d.receivedOn = iso(day); }
    else if (key === 'qty') { const n = ORD.importNum(t); if (!(n > 0)) return 'The quantity must be a number above 0.'; ln.qty = String(n); }
    else if (key === 'unit') ln.unit = t;
    else if (key === 'unitPrice') { const n = ORD.importNum(t); if (t && !(n >= 0)) return 'The unit price must be an amount.'; ln.unitPrice = t ? String(n) : ''; }
    else if (key === 'firmness') d.firmness = t;   // none of the four: Change order's own words
    return '';
  }
  /* change it: '' once saved, else what stops it (nothing saved) */
  function setCell(C, id, lineId, key, text, fix) {
    const ce = cellOf(C, id, lineId, key, fix);
    if (!ce) return 'You can’t change this here.';
    if (ce.fix) return setFixCell(C, id, lineId, key, text, fix.why);   // ce.fix: corrected, as canCorrect allows
    const o = byId(C, id), t = String(text == null ? '' : text).trim();
    if (CELL_SALES[key]) {
      const d = orderDraft(C, o), ln = (d.lines || []).find((x) => x.id === lineId);
      const bad = cellDraft(d, ln, key, t);
      if (bad) return bad;
      return saveAdd(C, { data: { objId: '', id: id }, d: d }, true) || '';
    }
    let res = null;
    const ok = change(C, id, (oo, x) => {
      res = CELL_SHIP[key] ? ORD.setShipText(oo, lineId, key, t) : ORD.setTech(oo, lineId, key, t, P(C), x);
      if (res.err) return false;
      const at = oo.lines.length > 1 ? ' on line ' + (oo.lines.findIndex((y) => y.id === lineId) + 1) : '';
      log(oo, x, CELL_SHIP[key] ? 'Changed the shipment of ' + dW(C, res.on) + ': ' + res.what : 'Changed the technical update: ' + res.what + at);
    });
    if (res && res.err) return res.err;
    return ok ? '' : 'Not saved.';
  }

  /* ------------------------------------------------------------ correcting a completed order (November 19)
     Asked (Corey, November 19): "Allow admins to edit completed orders. I want to be able to correct import errors
     without having to reopen orders to make changes. Document the changes to keep everything above board." The CTO and
     the CEO, in the Orders app. Correct order, on a completed order's sheet and its row's menu, opens Change order's
     sheet with what was recorded under it (ORD.fixRecords: a step's own date, the shipments, the delivery, the invoices,
     the payments, the finished date) and a reason. In Ship Out Samples, Correct completed orders asks the reason once;
     then those orders' cells change in place, dates too. Either way: Change order's fields as putOrder sets them, the
     records as ORD.fixApply takes them, nothing reopened, refused when a step would be left open (ORD.stillOpen), the
     PO number following a corrected customer or type (ORD.refAfter), each change before → after in the order's history
     (ORD.fixWords, ORD.fixNote) and in the document's log of corrections (ORD.logFix), shown in Settings › Corrections */
  function canCorrect(C, o) { return canDelete(C) && !!o && ORD.isClosed(o); }
  function openFix(C, id) { const o = byId(C, id); if (canCorrect(C, o)) openAdd(C, o.salesObjectiveId, id, { fix: true }); }
  /* what was recorded, as the sheet's boxes hold it */
  function fixDraft(C, o) {
    const r = ORD.fixRecords(o, P(C)), q = (x) => { const out = {}; Object.keys(x).forEach((k) => { out[k] = str(x[k]); }); return out; };
    return {
      fin: iso(r.fin), finOn: r.fin != null || ORD.techSteps(o).pre.length > 0,
      steps: r.steps.filter((s) => s.own).map((s) => ({ i: s.i, on: iso(s.on) })),
      ships: r.ships.map((s) => ({ id: s.id, on: iso(s.on), qty: q(s.qty), carrier: s.carrier, tracking: s.tracking, exporterRef: s.exporterRef })),
      acc: r.acc ? { on: iso(r.acc.on) } : null,
      invs: r.invs.map((v) => ({ key: v.key, number: v.number, amount: str(v.amount), on: iso(v.on), dueOn: iso(v.dueOn) })),
      pays: r.pays.map((p) => ({ id: p.id, on: iso(p.on), amount: str(p.amount), ref: p.ref }))
    };
  }
  /* the boxes read back as ORD.fixApply takes them: a date (a date box's, 2026-11-19) as a day, an empty one none; a
     quantity left empty 0; a number that isn't one none, which fixApply refuses */
  function readFix(fx) {
    const f = fx || {}, tx = (t) => String(t == null ? '' : t).trim();
    const day = (t) => (!tx(t) ? null : isoDay(tx(t)));
    const n = (t) => (!tx(t) ? null : ORD.importNum(tx(t)));
    return {
      fin: day(f.fin),
      steps: (f.steps || []).map((s) => ({ i: s.i, on: day(s.on) })),
      ships: (f.ships || []).map((s) => {
        const q = {};
        Object.keys(s.qty || {}).forEach((id) => { q[id] = !tx(s.qty[id]) ? 0 : ORD.importNum(tx(s.qty[id])); });
        return { id: s.id || '', on: day(s.on), qty: q, carrier: s.carrier || '', tracking: s.tracking || '', exporterRef: s.exporterRef || '' };
      }),
      acc: f.acc ? { on: day(f.acc.on) } : null,
      invs: (f.invs || []).map((v) => ({ key: v.key, number: v.number || '', amount: n(v.amount), on: day(v.on), dueOn: day(v.dueOn) })),
      pays: (f.pays || []).map((p) => ({ id: p.id || '', on: day(p.on), amount: n(p.amount), ref: p.ref || '' }))
    };
  }
  /* the corrected order as the sheet stands: { rec, r, after, words, to, askCode, code, open } or { err } */
  function fixPlan(C, s) {
    const doc = docOf(C), Pf = P(C), was = s && s.data ? byId(C, s.data.id) : null, d = (s && s.d) || {};
    if (!doc || !was) return { err: 'That order isn’t here any more.' };
    const rec = readDraft(C, s);
    const err = ORD.validate(rec, freeHand(C) ? { objectives: false } : null);
    if (err) return { err: err };
    if (!(rec.terms >= 0)) return { err: 'Payment terms must be a number of days.' };
    const lost = ORD.planOf(was).filter((m) => ORD.sentInvoice(m) && !(rec.payPlan || []).some((x) => x.id === m.id));
    if (lost.length) return { err: 'The ' + ORD.msName(was.steps, lost[0].at).replace(/^[A-Z]/, (c) => c.toLowerCase()) + ' invoice is sent: that milestone stays.' };
    const r = readFix(d.fx), after = K.clone(was);
    putOrder(after, rec);
    const res = ORD.fixApply(after, Pf, r, { today: C.D.today, now: C.now(), who: me(C) });
    if (res.err) return { err: res.err };
    /* a customer new to the Orders document: its code, as Add order asks it */
    const ck = ORD.custKey(after.customer), askCode = !!ck && !ORD.codes(doc)[ck];   // its own customer is always among them
    const code = askCode ? (String(d.custCode || '').trim() ? ORD.cleanCode(d.custCode) : ORD.customerCode(doc, after.customer)) : '';
    if (askCode) { const bad = ORD.codeProblem(doc, after.customer, code); if (bad) return { err: 'Customer code: ' + bad }; }
    const to = ORD.refAfter(doc, Pf, after, was, code);
    if (to) after.ref = to;
    ORD.snFollow(doc, Pf, was, after, true);   // serial numbers following its lines (November 19), said with the rest
    return { rec: rec, r: r, after: after, to: to, askCode: askCode, code: code, open: ORD.stillOpen(after, Pf), words: ORD.fixWords(was, after, Pf, { today: C.D.today, obj: (id) => objName(C, id) }) };
  }
  /* key result steps named with a number an order had, in Execution's documents this app writes (tiles and gates
     follow in sync; Sales' steps on its next change) */
  function renameSteps(D) {
    if (!D || !D.docs || !D.orders || !D.orders.orders) return;
    Object.keys(D.docs).forEach((key) => {
      if (!execWritable(key) || !D.docs[key]) return;
      (D.docs[key].keyResults || []).filter((kr) => kr && !RD.objectiveEndState(D.docs[key].objectiveState, kr.objectiveId)).forEach((kr) => (kr.steps || []).forEach((st) => {
        const o = st && st.orderId ? D.orders.orders[st.orderId] : null, nm = o ? ORD.renamed(st.name, o) : null;
        if (o && nm !== st.name) st.name = nm;
      }));
    });
  }
  /* a correction kept: the order's history (before → after, why) and the document's log */
  function noteFix(doc, o, ws, why, now, who) {
    o.history = (o.history || []).concat([Object.assign({ id: ORD.newId('h'), at: now, by: who }, ORD.fixNote(ws, why))]);
    ORD.logFix(doc, { now: now, who: who }, o, ws, why);
    o.changedAt = now;
    o.changedBy = who;
  }
  /* save it: '' once saved, else what stops it (nothing saved) */
  function saveFix(C, s, inline) {
    const no = (m) => { if (!inline) C.sheetErr(m); return m; };
    const was = byId(C, s && s.data && s.data.id);
    if (!canCorrect(C, was)) return no('Only the CTO and the CEO correct a completed order.');
    const why = String((s.d || {}).why || '').trim(), from = ORD.label(was);
    const pl = fixPlan(C, s);
    if (pl.err) return no(pl.err);
    if (pl.open) return no(pl.open);
    if (!pl.words.length) return no('Nothing to correct: it’s as recorded.');
    if (!why) return no('Say why it’s corrected: it goes in the order’s history and in Settings › Corrections.');
    const Pf = P(C), now = C.now(), who = me(C), today = C.D.today;
    let label = '', to = '';
    const ok = act(C) && C.mutate((D) => {
      const doc = D.orders, o = doc && doc.orders && doc.orders[was.id];
      if (!o) return false;
      const before = K.clone(o);
      putOrder(o, pl.rec);
      if (ORD.fixApply(o, Pf, pl.r, { today: today, now: now, who: who }).err) return false;
      if (pl.askCode) { const c = ORD.codes(doc)[ORD.custKey(o.customer)]; if (!(c && c.stored)) ORD.storeCode(doc, o.customer, pl.code); }
      to = ORD.refAfter(doc, Pf, o, before, '');
      if (to) ORD.reref(doc, o, to);
      ORD.number(doc, Pf);   // one that waited for its type, given one now
      ORD.snFollow(doc, Pf, before, o);   // serial numbers following its lines (November 19)
      if (ORD.stillOpen(o, Pf)) return false;
      const ws = ORD.fixWords(before, o, Pf, { today: today, obj: (id) => objName(C, id) });
      if (!ws.length) return false;
      noteFix(doc, o, ws, why, now, who);
      if (to) renameSteps(D);
      label = ORD.label(o);
    });
    if (!ok) return no('Not saved.');
    if (!inline || to) C.toast(to ? from + ' corrected. Its PO number is ' + to + ' now; ' + from + ' still finds it.' : label + ' corrected.', 'ok');
    if (!inline) C.closeSheet();
    return '';
  }
  /* the sheet's part for it: what was recorded, the changes it makes, why */
  function fixVM(C, s, rec, was, pl) {
    const d = s.d || {}, fx = d.fx || {}, Pf = P(C), r0 = ORD.fixRecords(was, Pf);
    const set = (path) => (e) => C.setDraftPath('fx.' + path, e && e.target ? e.target.value : '');
    const edit = (fn) => { const f = K.clone(C.draft().fx || {}); fn(f); C.setDraft({ fx: f }); };
    const lines = (rec.lines || []).map((l, i) => ({ id: l.id, n: i + 1, name: ORD.lineName(Pf, l), unit: l.unit || '' })), many = lines.length > 1;
    const FROM = { order: 'From the order date', ships: 'From its shipments', delivery: 'From the delivery', invoice: 'From its invoice', payments: 'From its payments', auto: 'Skipped: catalog items, with the order', open: 'Not done' };
    const OWN = { own: 'Done by hand', skipped: 'Skipped', agreement: 'Technical’s answer', approval: 'Its approval' };
    const shipOf = (id) => r0.ships.find((x) => x.id === id), payOf = (id) => r0.pays.find((x) => x.id === id);
    return {
      note: ORD.label(was) + ' is complete. A correction reopens nothing: every step stays done. It goes in the order’s history, with who, when and why, and in Settings › Corrections.',
      steps: r0.steps.map((st) => {
        const j = (fx.steps || []).findIndex((x) => x.i === st.i);
        return { k: 'fs-' + st.i, n: String(st.i + 1), name: st.name, own: j >= 0, ro: j < 0, aria: st.name + ', its date',   // the draft holds the dates of its own
          on: j >= 0 ? fx.steps[j].on || '' : '', onOn: j >= 0 ? set('steps.' + j + '.on') : null, text: dW(C, st.on), from: st.own ? OWN[st.from] : FROM[st.from] || '' };
      }),
      fin: fx.finOn ? { on: fx.fin || '', onOn: set('fin'), hint: 'The technical update’s; moving it moves the steps it dated.' } : null,
      ships: (fx.ships || []).map((sh, j) => {
        const s0 = sh.id ? shipOf(sh.id) : null, title = s0 ? 'Shipment of ' + dW(C, s0.on) : 'New shipment';
        return { k: 'fsh-' + (sh.id || 'n' + j), title: title, on: sh.on || '', onOn: set('ships.' + j + '.on'), aria: title,
          carrier: sh.carrier || '', onCarrier: set('ships.' + j + '.carrier'), tracking: sh.tracking || '', onTracking: set('ships.' + j + '.tracking'),
          exporterRef: sh.exporterRef || '', onExporterRef: set('ships.' + j + '.exporterRef'),
          qtys: lines.map((l) => ({ k: 'fq-' + j + '-' + l.id, label: (many ? 'Line ' + l.n + ', ' : '') + (l.unit || 'quantity'), aria: title + ', ' + (many ? 'line ' + l.n + ' ' : '') + 'quantity',
            v: str((sh.qty || {})[l.id]), on: set('ships.' + j + '.qty.' + l.id) })),
          remove: () => edit((f) => { f.ships.splice(j, 1); }), removeAria: 'Remove the ' + title.charAt(0).toLowerCase() + title.slice(1) };
      }),
      addShip: () => edit((f) => { f.ships = (f.ships || []).concat([{ id: '', on: F.iso(C.D.today), qty: {}, carrier: '', tracking: '', exporterRef: '' }]); }),
      acc: fx.acc ? { on: fx.acc.on || '', onOn: set('acc.on') } : null,
      invs: (fx.invs || []).map((v, j) => {
        const v0 = r0.invs.find((x) => x.key === v.key) || {}, title = v.key === 'inv' ? 'Invoice' : (v0.name || 'Milestone') + ', its invoice';
        return { k: 'fiv-' + v.key, title: title, number: v.number || '', onNumber: set('invs.' + j + '.number'), amount: v.amount || '', onAmount: set('invs.' + j + '.amount'),
          on: v.on || '', onOn: set('invs.' + j + '.on'), dueOn: v.dueOn || '', onDue: set('invs.' + j + '.dueOn'), aria: title };
      }),
      hasInvs: (fx.invs || []).length > 0,
      pays: (fx.pays || []).map((p, j) => {
        const p0 = p.id ? payOf(p.id) : null, title = p0 ? 'Payment of ' + dW(C, p0.on) : 'New payment';
        return { k: 'fpy-' + (p.id || 'n' + j), title: title, on: p.on || '', onOn: set('pays.' + j + '.on'), amount: p.amount || '', onAmount: set('pays.' + j + '.amount'),
          ref: p.ref || '', onRef: set('pays.' + j + '.ref'), aria: title, remove: () => edit((f) => { f.pays.splice(j, 1); }), removeAria: 'Remove the ' + title.charAt(0).toLowerCase() + title.slice(1) };
      }),
      addPay: () => edit((f) => { f.pays = (f.pays || []).concat([{ id: '', on: F.iso(C.D.today), amount: '', ref: '' }]); }),
      words: (pl.words || []).map((w, i) => ({ k: 'fw-' + i, t: w.t })), hasWords: !!(pl.words && pl.words.length), noWords: !(pl.words && pl.words.length) && !pl.err,
      po: pl.to ? 'Its PO number becomes ' + pl.to + ', for its customer and type; ' + ORD.label(was) + ' still finds it.' : '',
      problem: pl.err || pl.open || '',
      why: d.why || '', onWhy: C.bindDraft('why')
    };
  }

  /* a completed order's cell while correcting (Ship Out Samples, November 19): Sales' fields, the dates and words of
     what was recorded, and technical's cells; each change a correction, said under the box */
  const CELL_FIX = { shippedOn: 'date', deliveredOn: 'date', invoice: 'text', invoicedOn: 'date', paidOn: 'date', finishedOn: 'date', installedOn: 'date', siteAcceptanceOn: 'date' };
  const FIX_NOTE = 'A correction: kept in its history, with why.';
  function fixCellOf(C, o, l, key) {
    const out = (c) => (c ? Object.assign({}, c, { note: FIX_NOTE, fix: true }) : null);
    if (CELL_SALES[key]) {
      if (/^(qty|unit|unitPrice)$/.test(key) && !l) return null;
      return out(key === 'firmness' ? { type: 'choice', opts: CELL_FIRM.map((x) => ({ v: x[0], label: x[1] })) } : { type: CELL_SALES[key] });
    }
    if (CELL_FIX[key]) {
      const r = ORD.fixRecords(o, P(C)), ts = ORD.techSteps(o), own = (st) => !!st && r.steps.some((x) => x.i === o.steps.indexOf(st) && x.own);
      const can = key === 'shippedOn' ? !!(l && ORD.lastShipOf(o)[l.id]) : key === 'deliveredOn' ? !!r.acc : key === 'invoice' || key === 'invoicedOn' ? r.invs.length === 1 && r.invs[0].key === 'inv'
        : key === 'paidOn' ? r.pays.length > 0 : key === 'finishedOn' ? r.fin != null || ts.pre.length > 0 : own(key === 'installedOn' ? ts.install : ts.sat);
      return can ? out({ type: CELL_FIX[key] }) : null;
    }
    return out(techCellOf(C, o, l, key));
  }
  /* change it as a correction: the cell into the sheet's draft, saved as the sheet saves it */
  function setFixCell(C, id, lineId, key, text, why) {
    const o = byId(C, id), t = String(text == null ? '' : text).trim();
    if (!CELL_SALES[key] && !CELL_FIX[key] && !CELL_SHIP[key]) return setFixTech(C, o, lineId, key, t, why);
    const d = Object.assign(orderDraft(C, o), { fx: fixDraft(C, o), why: why }), fx = d.fx;
    const day = () => { const v = ORD.importDay(t); return v == null ? '' : iso(v); };
    const need = (what) => { const v = day(); if (!v) return { err: what + ' must be a date.' }; return { v: v }; };
    const stepAt = (st) => fx.steps.findIndex((x) => x.i === o.steps.indexOf(st));
    let got = { v: '' };
    if (CELL_SALES[key]) { const bad = cellDraft(d, (d.lines || []).find((x) => x.id === lineId), key, t); if (bad) return bad; }
    else if (key === 'shippedOn' || CELL_SHIP[key]) {
      const sh = ORD.lastShipOf(o)[lineId], j = fx.ships.findIndex((x) => sh && x.id === sh.id);
      if (j < 0) return 'Nothing has shipped on this line yet.';
      if (key === 'shippedOn') { got = need('The date shipped'); fx.ships[j].on = got.v; } else fx.ships[j][key] = t;
    } else if (key === 'deliveredOn') { got = need('The delivery date'); fx.acc.on = got.v; }
    else if (key === 'invoice') fx.invs[0].number = t;
    else if (key === 'invoicedOn') { got = need('The invoice date'); fx.invs[0].on = got.v; }
    else if (key === 'paidOn') {   // the payment that paid it in full: the last
      const last = fx.pays.reduce((a, p, i) => (a < 0 || String(p.on) > String(fx.pays[a].on) ? i : a), -1);
      got = need('The date paid'); fx.pays[last].on = got.v;
    } else if (key === 'finishedOn') { if (t) { got = need('The finished date'); fx.fin = got.v; } else fx.fin = ''; }
    else { const ts = ORD.techSteps(o), j = stepAt(key === 'installedOn' ? ts.install : ts.sat); got = need(key === 'installedOn' ? 'The date installed' : 'The site acceptance date'); fx.steps[j].on = got.v; }
    if (got.err) return got.err;
    return saveFix(C, { data: { objId: '', id: id, fix: true }, d: d }, true) || '';
  }
  /* technical's update, a column of it, as a correction */
  function setFixTech(C, o0, lineId, key, t, why) {
    const Pf = P(C), now = C.now(), who = me(C);
    let err = '';
    const ok = act(C) && C.mutate((D) => {
      const doc = D.orders, o = doc && doc.orders && doc.orders[o0.id];
      if (!o) return false;
      const before = K.clone(o), res = ORD.setTech(o, lineId, key, t, Pf, { now: now, who: who, today: C.D.today });
      if (res.err) { err = res.err; return false; }
      const ws = ORD.techWords(Pf, before, o, lineId, key);
      /* refused: the order as it was. setTech has stamped it (made at, by) already, and a refused change leaves no trace
         (the engine memo's guard found it, December 9) */
      if (!ws.length) { err = 'Nothing to correct: it’s as recorded.'; doc.orders[o0.id] = before; return false; }
      noteFix(doc, o, ws, why, now, who);
    });
    return err || (ok ? '' : 'Not saved.');
  }
  /* Settings › Corrections: the log, newest first, for the CTO and the CEO; the whole of it as a CSV */
  function fixLogVM(C) {
    const list = ORD.fixLog(docOf(C)), users = (C.D.roster && C.D.roster.users) || [];
    const name = (e) => { const u = users.find((x) => String(x.email || '').toLowerCase() === String(e || '').toLowerCase()); return u ? u.name || e : e || 'Someone'; };
    const csv = ORD.csvText([['When', 'Who', 'PO number', 'Customer', 'What changed', 'Why']].concat(list.map((x) => [num(x.at) != null ? new Date(x.at).toISOString() : '', name(x.by),
      (x.order && x.order.label) || '', (x.order && x.order.customer) || '', (x.what || []).join('; '), x.reason || ''])));
    return {
      rows: list.slice(0, 30).map((x) => ({ k: 'flog-' + x.id, head: ((x.order && x.order.label) || 'An order') + ((x.order && x.order.customer) ? ' (' + x.order.customer + ')' : '') + ' · ' + (num(x.at) != null ? F.stamp(x.at) : '') + ' · ' + name(x.by),
        what: (x.what || []).join('; '), why: x.reason ? 'Why: ' + x.reason : 'No reason given' })),
      none: !list.length, noneText: 'No completed order has been corrected.', more: list.length > 30 ? 'And ' + F.plural(list.length - 30, 'earlier correction') + ', in the list.' : '', hasMore: list.length > 30,
      href: 'data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + csv), file: 'order-corrections.csv', has: list.length > 0
    };
  }

  /* ------------------------------------------------------------ order processes */
  function canEditProcs(C) { return !C.isRo() && ORD.canEditProcesses(C.viewer(), users(C), P(C)); }
  function procUse(C, p) {
    const prods = (P(C).products || []).filter((x) => x.orderProcessId === p.id).map((x) => x.name || x.id);
    const open = ORD.orderList(docOf(C)).filter((o) => o.processId === p.id && !ORD.isClosed(o) && !o.cancelled).length;
    return { prods: prods, open: open, words: (prods.length ? 'Used by ' + F.list(prods) + '. ' : 'No product uses it yet. ') + F.plural(open, 'open order') + '.' };
  }
  function procDraft(p) {
    return { pid: p ? p.id : '', name: p ? p.name || '' : '', steps: p ? (p.steps || []).map((s) => Object.assign({}, K.clone(s), { n: String(s.due && s.due.n != null ? Math.abs(s.due.n) : 0), sign: s.due && s.due.n < 0 ? 'before' : 'after', apKind: s.approver && s.approver.kind ? s.approver.kind : '', apEmail: s.approver && s.approver.email ? s.approver.email : '' })) : [], open: '' };
  }
  function openProcs(C, pid) {
    const doc = docOf(C);
    if (!doc) { C.toast('The orders aren’t loaded yet.', 'info'); return; }
    const p = doc.processes[pid] || ORD.processList(doc)[0] || null;
    /* the process the panel is on now, which its list changes: it used to stay the first one, so when someone else's change came in while
       another was open, what was typed for that one was saved over the first (December 25) */
    const again = (X) => { const t = X.sheet(), id = ((t && t.d) || {}).pid; if (!id || id === '__new') X.openSheet('ord.procs', {}, JSON.parse(t.d0)); else if (docOf(X).processes[id]) openProcs(X, id); };
    if (C.sheet()) C.pushSheet('ord.procs', {}, procDraft(p), again); else C.openSheet('ord.procs', {}, procDraft(p), again);
  }
  function procsVM(C, s) {
    const doc = docOf(C);
    const d = s.d || {};
    const ed = canEditProcs(C);
    const list = ORD.processList(doc).map((p) => {
      const u = procUse(C, p);
      return { k: 'pr-' + p.id, name: p.name || p.id, sub: F.plural((p.steps || []).length, 'step') + '. ' + u.words, cls: 'ord-pli' + (p.id === d.pid ? ' on' : ''), cur: p.id === d.pid ? 'true' : 'false', pick: () => switchProc(C, p.id) };
    });
    const p = doc && d.pid ? doc.processes[d.pid] : null;
    const isNew = !p && d.pid === '__new';
    const roster = users(C).filter((u) => !u.disabled && u.email);
    const steps = (d.steps || []).map((st, i) => {
      const open = d.open === st.id;
      const set = (k) => (e) => C.setDraftPath('steps.' + i + '.' + k, e && e.target ? e.target.value : e);
      const rule = { from: st.due && st.due.from || 'po', n: (st.sign === 'before' ? -1 : 1) * (num(st.n) || 0), unit: st.due && st.due.unit === 'd' ? 'd' : 'wd', terms: !!(st.due && st.due.terms) };
      const fake = { approver: st.apKind ? { kind: st.apKind, email: st.apEmail } : null };
      const seg = (k, val, label) => ({ k: k + val, label: label, on: (k === 'team' ? st.team : '') === val ? 'true' : 'false', pick: () => C.setDraftPath('steps.' + i + '.' + k, val) });
      return {
        k: 'ps-' + st.id, n: String(i + 1), name: st.name || 'Unnamed step', team: ORD.TEAM_WORD[st.team] || st.team, done: ORD.doneWords(Object.assign({}, st, fake)), due: ORD.dueWords(rule, null), approver: ORD.approverText(fake, {}, P(C), users(C), F.name),
        open: open, toggle: () => C.setDraft({ open: open ? '' : st.id }), toggleLabel: (open ? 'Close ' : 'Edit ') + (st.name || 'step'), chevCls: 'ord-chev' + (open ? ' on' : ''),
        vName: st.name || '', onName: set('name'),
        teamSegs: [seg('team', 'sales', 'Sales'), seg('team', 'tech', 'Technical')],
        doneOpts: ORD.DONE_KINDS.map((k) => ({ v: k, label: ORD.DONE[k] })), vDone: st.done, onDone: set('done'),
        fromOpts: [['po', 'the PO'], ['ship', 'shipping'], ['delivery', 'delivery'], ['invoice', 'the invoice']].map((x) => ({ v: x[0], label: x[1] })), vFrom: (st.due && st.due.from) || 'po',
        onFrom: (e) => { const v = e && e.target ? e.target.value : 'po'; C.setDraftPath('steps.' + i + '.due', Object.assign({}, st.due || {}, { from: v, terms: v === 'invoice' ? !!(st.due && st.due.terms) : false })); },
        vN: st.n || '0', onN: set('n'),
        signOpts: [{ v: 'after', label: 'after' }, { v: 'before', label: 'before' }], vSign: st.sign || 'after', onSign: set('sign'),
        unitOpts: [{ v: 'wd', label: 'working days' }, { v: 'd', label: 'days' }], vUnit: st.due && st.due.unit === 'd' ? 'd' : 'wd', onUnit: (e) => C.setDraftPath('steps.' + i + '.due', Object.assign({}, st.due || {}, { unit: e && e.target ? e.target.value : 'wd' })),
        isInvoice: (st.due && st.due.from) === 'invoice', vTerms: !!(st.due && st.due.terms), onTerms: (e) => C.setDraftPath('steps.' + i + '.due', Object.assign({}, st.due || {}, { terms: !!(e && e.target && e.target.checked) })),
        apOpts: ORD.APPROVERS.map((x) => ({ v: x[0], label: x[1] + (x[0] === 'cto' || x[0] === 'ceo' ? (function () { const h = roster.find((u) => String(u.orgRole || '').toLowerCase() === x[0]); return h ? ', now ' + (h.name || h.email) : ''; })() : '') })), vAp: st.apKind || '', onAp: set('apKind'),
        isPerson: st.apKind === 'person', personOpts: [{ v: '', label: 'Pick a person' }].concat(roster.map((u) => ({ v: String(u.email).toLowerCase(), label: (u.name || u.email) + (u.orgRole ? ', ' + F.roleLabel(u.orgRole) : '') }))), vPerson: st.apEmail || '', onPerson: set('apEmail'),
        apHint: st.apKind ? 'The delivering objective’s owners answer first. The step passes when the approver approves, and the approver needn’t own either objective.' : 'The owners’ answer is final.',
        isAnswer: st.done === 'answer', vSkip: !!st.skipCatalog, onSkip: (e) => C.setDraftPath('steps.' + i + '.skipCatalog', !!(e && e.target && e.target.checked)),
        canUp: i > 0, up: () => C.setDraft({ steps: K.move(C.draft().steps, i, i - 1) }), canDown: i < (d.steps || []).length - 1, down: () => C.setDraft({ steps: K.move(C.draft().steps, i, i + 1) }),
        del: () => C.setDraft({ steps: (C.draft().steps || []).filter((x) => x.id !== st.id), open: '' }), delLabel: 'Remove ' + (st.name || 'step'),
        ro: !ed
      };
    });
    const u = p ? procUse(C, p) : { open: 0, prods: [] };
    return {
      ed: ed, ro: !ed,
      lede: 'Shared by every business division. Changes apply to new orders; open orders keep the steps they started with.',
      roNote: ed ? '' : 'Sales leads, the CTO and the CEO can edit order processes; you can view them.', hasRoNote: !ed,
      list: list, hasList: list.length > 0, newProc: () => switchProc(C, '__new'),
      has: !!(p || isNew), none: !(p || isNew),
      name: d.name || '', onName: C.bindDraft('name'),
      steps: steps, hasSteps: steps.length > 0,
      /* its payment schedule (Patch 3): new orders on it start with it */
      hasPay: !!(p && ORD.planOf({ payPlan: p.pay }).length),
      payWords: p && ORD.planOf({ payPlan: p.pay }).length ? (ORD.planFor(p, d.steps || []).length ? 'New orders on it start with a payment schedule: ' + F.list(ORD.planOf({ payPlan: p.pay }).map((m) => msWords(d.steps || [], m))) + '. Each is its own invoice; Sales can change it on the order.'
        : 'Its payment schedule names a step it no longer has: new orders on it start without one.') : '',
      addStep: () => { const id = 'st-' + ORD.newId('s').slice(2); C.setDraft({ steps: (C.draft().steps || []).concat([{ id: id, name: '', team: 'tech', done: 'manual', due: { from: 'ship', n: -1, unit: 'wd' }, n: '1', sign: 'before', apKind: '', apEmail: '', approver: null }]), open: id }); },
      changed: p && p.changedAt ? 'Changed ' + F.day(F.dayOfMs(p.changedAt)) + (p.changedBy ? ' by ' + F.name(p.changedBy) : '') : '', hasChanged: !!(p && p.changedAt),
      canDelete: ed && !!p && !u.open && !u.prods.length,
      delHint: p && (u.open || u.prods.length) ? 'A process with open orders, or a product that uses it, can be renamed or edited, never deleted.' : '',
      del: () => deleteProc(C, d.pid),
      save: () => saveProc(C, s),
      err: s.err || '', hasErr: !!s.err
    };
  }
  function switchProc(C, pid) {
    const s = C.sheet();
    const go = () => {
      const doc = docOf(C);
      const p = pid === '__new' ? null : doc.processes[pid];
      const d = pid === '__new' ? { pid: '__new', name: '', steps: procDraft({ steps: ORD.defaultProcesses()['built-to-order'].steps }).steps, open: '' } : procDraft(p);
      const st = (C.state.sheets || []).slice();
      st[st.length - 1] = Object.assign({}, st[st.length - 1], { d: d, d0: JSON.stringify(d), err: '' });
      C.setState({ sheets: st });
    };
    if (s && C.sheetDirty(s)) { C.confirm({ title: 'Discard your changes?', body: 'Your edits to this process are not saved yet.', ok: 'Discard changes', danger: true, onOk: go }); return; }
    go();
  }
  function saveProc(C, s) {
    if (!canEditProcs(C)) { C.sheetErr('Only Sales leads, the CTO and the CEO change order processes.'); return; }
    const d = s.d || {};
    const name = String(d.name || '').trim();
    if (!name) { C.sheetErr('Name the process.'); return; }
    const steps = [];
    for (let i = 0; i < (d.steps || []).length; i++) {
      const st = d.steps[i];
      if (!String(st.name || '').trim()) { C.sheetErr('Step ' + (i + 1) + ' needs a name.'); return; }
      const n = num(st.n);
      if (n == null || n < 0 || Math.round(n) !== n) { C.sheetErr('Step ' + (i + 1) + ' (' + st.name + '): the days must be a whole number.'); return; }
      if (st.apKind === 'person' && !st.apEmail) { C.sheetErr('Step ' + (i + 1) + ' (' + st.name + '): pick the person who approves it.'); return; }
      const due = { from: (st.due && st.due.from) || 'po', n: (st.sign === 'before' ? -1 : 1) * n, unit: st.due && st.due.unit === 'd' ? 'd' : 'wd' };
      if (due.n === 0) due.n = 0;
      if (due.from === 'invoice' && st.due && st.due.terms) due.terms = true;
      /* the step as edited, keeping what this sheet doesn't edit (Factory acceptance carries the requirements, a
         step's own date label: Patch 3); never a list of the fields kept */
      const keep = K.clone(st);
      ['n', 'sign', 'apKind', 'apEmail'].forEach((k) => { delete keep[k]; });
      const out = Object.assign(keep, { id: st.id, name: String(st.name).trim(), team: st.team === 'sales' ? 'sales' : 'tech', done: ORD.DONE_KINDS.indexOf(st.done) >= 0 ? st.done : 'manual', due: due, approver: st.apKind ? (st.apKind === 'person' ? { kind: 'person', email: String(st.apEmail).toLowerCase() } : { kind: st.apKind }) : null });
      if (st.done === 'answer' && st.skipCatalog) out.skipCatalog = true; else delete out.skipCatalog;
      steps.push(out);
    }
    if (!steps.length) { C.sheetErr('A process needs at least one step.'); return; }
    if (!steps.some((x) => x.done === 'added')) { C.sheetErr('Add a step done when the order is added, such as PO received.'); return; }
    const ids = {};
    for (const x of steps) { if (ids[x.id]) { C.sheetErr('Two steps share an id; remove one and add it again.'); return; } ids[x.id] = 1; }
    let pid = d.pid;
    const who = me(C), now = C.now();
    const ok = C.mutate((D) => {
      const doc = D.orders;
      if (!doc) return false;
      if (pid === '__new' || !doc.processes[pid]) {
        let base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'process';
        let id = base, k = 2;
        while (doc.processes[id]) id = base + '-' + (k++);
        pid = id;
        const order = ORD.processList(doc).reduce((a, p) => Math.max(a, p.order || 0), 0) + 1;
        doc.processes[id] = { id: id, name: name, order: order, steps: steps, changedAt: now, changedBy: who };
        return;
      }
      const p = doc.processes[pid];
      p.name = name; p.steps = steps; p.changedAt = now; p.changedBy = who;
    }, { msg: 'Process saved. New orders follow it; open orders keep their steps.' });
    if (!ok) return;
    const p = docOf(C).processes[pid];
    const nd = procDraft(p);
    const st = (C.state.sheets || []).slice();
    st[st.length - 1] = Object.assign({}, st[st.length - 1], { d: nd, d0: JSON.stringify(nd), err: '' });
    C.setState({ sheets: st });
  }
  /* the processes panel, on this one */
  function showProc(C, pid) {
    const st = (C.state.sheets || []).slice(), i = st.length - 1;
    if (i < 0 || st[i].kind !== 'ord.procs') return;
    const nd = procDraft(docOf(C).processes[pid] || null);
    st[i] = Object.assign({}, st[i], { d: nd, d0: JSON.stringify(nd), err: '' });
    C.setState({ sheets: st });
  }
  function deleteProc(C, pid) {
    const doc = docOf(C);
    const p = doc && doc.processes[pid];
    if (!p || !canEditProcs(C)) return;
    const u = procUse(C, p);
    if (u.open || u.prods.length) { C.sheetErr('A process with open orders, or a product that uses it, can’t be deleted.'); return; }
    /* nothing uses it (closed orders keep the steps they had), so it goes at once; Undo shows it again */
    const say = UNDO.gone('Process ' + UNDO.q(p.name || 'Unnamed'), '', '');
    say.undo.then = () => showProc(C, pid);
    if (C.mutate((D) => { if (!D.orders || !D.orders.processes[pid]) return false; delete D.orders.processes[pid]; }, say)) showProc(C, (ORD.processList(docOf(C))[0] || {}).id);
  }
  function settingsVM(C) {
    if (APP !== 'sales' && APP !== 'orders') return null;
    const doc = docOf(C);
    const ed = canEditProcs(C);
    return {
      rows: ORD.processList(doc).map((p) => ({ k: 'sp-' + p.id, name: p.name || p.id, sub: F.plural((p.steps || []).length, 'step') + '. ' + procUse(C, p).words })),
      none: !doc, noneText: 'The orders aren’t loaded yet.',
      label: ed ? 'Edit order processes' : 'View order processes',
      open: () => openProcs(C),
      hint: 'Shared by every business division, not just this browser. Sales leads, the CTO and the CEO can edit; everyone else can view.',
      po: poSummary(C),
      sn: snOlderSummary(C),   // serial numbers for older orders (December 1)
      deleted: canDelete(C) ? deletedLog(C) : null,
      fixes: canDelete(C) ? fixLogVM(C) : null   // corrections to completed orders (November 19)
    };
  }

  /* ------------------------------------------------------------ deleting orders (November 18)
     Asked: "Make an admin function where I can delete, not just cancel, orders. Allow me to bulk delete orders as
     well." The CTO and the CEO, in the Orders app: Delete order on a row's menu and the order's sheet, and many at
     once from the table (Select). The sheet says what goes and asks to be sure; the order goes with its history, its
     tile and open gates in Execution as when work stops (passed gates stay as a record), and the Orders document
     keeps a log of deletions, shown in Settings. */
  const arr = (x) => (Array.isArray(x) ? x : []);
  function openDelete(C, ids) {
    if (!canDelete(C)) return;
    const list = arr(ids).filter((id) => byId(C, id));
    if (!list.length) return;
    C.closeMenus();
    if (C.sheet()) C.pushSheet('ord.delete', { ids: list }, { reason: '', sure: false });
    else C.openSheet('ord.delete', { ids: list }, { reason: '', sure: false });
  }
  function deleteVM(C, s) {
    const d = (s && s.d) || {}, os = arr(s && s.data && s.data.ids).map((id) => byId(C, id)).filter(Boolean), n = os.length, one = n === 1;
    const money = seesMoney(C);
    const rows = os.slice(0, 12).map((o) => {
      const v = viewOf(C, o), w = whereWords(C, o);
      return { k: 'dl-' + o.id, label: ORD.label(o), customer: o.customer || 'No customer', where: v.cancelled ? 'Cancelled' : w.text, money: money ? ORD.money(ORD.value(o)) : '', hasMoney: money };
    });
    /* in Execution: what goes, as when work stops on a cancelled order */
    const t = { tile: 0, gates: 0, targets: 0, readings: 0, kept: 0 };
    os.forEach((o) => {
      const ed = openDoc(C, o), c = ed ? ORD.stopCounts(o, ed) : null;
      if (c) { t.tile += c.tile ? 1 : 0; t.gates += c.gates; t.targets += c.targets; t.readings += c.readings; t.kept += c.kept; }
    });
    const ex = [];
    if (t.tile) ex.push(F.plural(t.tile, 'tile'));
    if (t.gates) ex.push(F.plural(t.gates, 'open gate') + (t.targets ? ' with ' + F.plural(t.targets, 'target') + (t.readings ? ' and ' + F.plural(t.readings, 'reading') : '') : ''));
    const exec = (ex.length ? 'In Execution, ' + F.list(ex) + (t.tile + t.gates > 1 ? ' go' : ' goes') : '') + (t.kept ? (ex.length ? '; ' : 'In Execution, ') + F.plural(t.kept, 'passed gate') + (t.kept === 1 ? ' stays' : ' stay') + ' as a record' : '');
    const inEx = UNDO.its([[t.tile, 'tile'], [t.gates, 'open gate'], [t.targets, 'target'], [t.readings, 'reading']]), took = inEx ? (one ? inEx : inEx.replace(/^its /, 'their ')) + ' in Execution' : '';
    const open = os.filter((o) => { const v = viewOf(C, o); return !v.cancelled && !v.closed; }).length;
    const paid = os.filter((o) => o.invoice || arr(o.payments).length || (ORD.planOf(o) || []).some((m) => m && m.invoice)).length;
    const care = [open ? (one ? 'it is still open' : open + (open === 1 ? ' is' : ' are') + ' still open') : '', paid ? (one ? 'it has an invoice or payment recorded' : paid + (paid === 1 ? ' has' : ' have') + ' an invoice or payment recorded') : ''].filter(Boolean);
    return {
      title: one ? 'Delete ' + ORD.label(os[0]) + '?' : 'Delete ' + n + ' orders?', sub: one ? (os[0].customer || 'No customer') : F.plural(n, 'order'),
      rows: rows, more: n > rows.length ? 'And ' + F.plural(n - rows.length, 'more order') + '.' : '', hasMore: n > rows.length, money: money,
      body: 'Deleted with ' + (one ? 'it: its' : 'them: their') + ' lines, steps, shipments, invoices, payments and history. Key results stop counting ' + (one ? 'it' : 'them') + ', and ' + (one ? 'its PO number isn’t' : 'their PO numbers aren’t') + ' given out again. ' + UNDO.SAY,
      exec: exec ? exec + '.' : '', hasExec: !!exec,
      care: care.length ? capitalize(care.join('; ')) + '. Cancel ' + (one ? 'it' : 'them') + ' instead to keep the record.' : '', hasCare: care.length > 0,
      reason: d.reason || '', onReason: (e) => C.setDraft({ reason: e && e.target ? e.target.value : '' }),
      sure: !!d.sure, onSure: (e) => C.setDraft({ sure: e && e.target ? !!e.target.checked : !d.sure }),
      sureLabel: 'I understand ' + (one ? 'it’s' : 'they’re') + ' deleted for everyone',
      goLabel: one ? 'Delete order' : 'Delete ' + n + ' orders', noGo: !d.sure || !n, keepWord: one ? 'it' : 'them',
      go: () => {
        const d0 = C.draft() || {};
        if (!d0.sure || !act(C)) return;
        const ids = os.map((o) => o.id), who = me(C), now = C.now(), reason = String(d0.reason || '').trim();
        let gone = [];
        const ok = C.mutate((D) => {
          const doc = D.orders;
          if (!doc || !doc.orders) return false;
          ids.forEach((id) => {
            const o = doc.orders[id], ed = o ? openDoc(C, o, D.docs) : null;
            if (ed) ORD.stopTracking(o, ed);
          });
          gone = ORD.deleteOrders(doc, ids, { who: who, now: now, reason: reason });
          return gone.length ? undefined : false;
        }, UNDO.gone(one ? ORD.label(os[0]) : F.plural(n, 'order'), took, 'order:' + ids[0], 'deleted', !one));
        if (!ok || !gone.length) { C.sheetErr('Nothing to delete: ' + (one ? 'it is' : 'they are') + ' gone already.'); return; }
        C.closeAllSheets();
      }
    };
  }
  /* Settings › Deleted orders: who deleted which, when and why */
  function deletedLog(C) {
    const list = ORD.deletions(docOf(C)), users = (C.D.roster && C.D.roster.users) || [];
    const name = (e) => { const u = users.find((x) => String(x.email || '').toLowerCase() === String(e || '').toLowerCase()); return u ? u.name || e : e || 'Someone'; };
    return {
      rows: list.slice(0, 20).map((x) => {
        const os = arr(x.orders), labels = os.slice(0, 6).map((o) => o.label + (o.customer ? ' (' + o.customer + ')' : ''));
        return { k: 'dlog-' + x.id, head: F.plural(os.length, 'order') + ' · ' + (num(x.at) != null ? F.stamp(x.at) : '') + ' · ' + name(x.by),
          what: labels.join(', ') + (os.length > labels.length ? ', and ' + (os.length - labels.length) + ' more' : ''), why: x.reason ? 'Why: ' + x.reason : 'No reason given' };
      }),
      none: !list.length, noneText: 'No order has been deleted.', more: list.length > 20 ? 'And ' + F.plural(list.length - 20, 'earlier deletion') + '.' : '', hasMore: list.length > 20
    };
  }

  /* ------------------------------------------------------------ PO numbers by customer (November 19)
     Asked: "How difficult is it to make the number in the PO number specific to each customer? ... Ideally I would
     also like a script to change all currently saved PO numbers to follow this format." Decided: one count per
     customer, across its types; the orders saved so far renumbered by order date, oldest first, from 1001, by the CTO
     or the CEO in the Orders app (Settings › PO numbers), once. Each order keeps its former number for search, links
     and Import CSV, and tiles, gates and key result steps named with it follow (ORD.renamed in sync and syncMilestones) */
  function canRenumber(C) { return canDelete(C) && !!docOf(C) && !ORD.perCustomer(docOf(C)); }
  function personName(C, e) {
    const u = ((C.D.roster && C.D.roster.users) || []).find((x) => String(x.email || '').toLowerCase() === String(e || '').toLowerCase());
    return u ? u.name || e : e || 'someone';
  }
  function renumSummary(C) {
    const doc = docOf(C), pc = doc && ORD.perCustomer(doc) ? doc.numbering.perCustomer : null;
    if (pc) return { text: 'Each customer counts its own orders since ' + (num(pc.at) != null ? F.stamp(pc.at) : 'the switch') + ', when ' + personName(C, pc.by) + ' renumbered ' + F.plural(num(pc.moved) || 0, 'order') + '. Their former numbers still find them.', open: null };
    if (!canRenumber(C)) return null;
    return { text: 'Numbers count across all customers. Renumbering counts each customer’s orders from 1001 instead (TAM-MEM-1001, TAM-CCM-1002 …), oldest order date first; each order keeps its former number for search, links and Import CSV. Only the CTO and the CEO can do this, once.',
      open: () => openRenum(C) };
  }
  function openRenum(C) {
    if (!canRenumber(C)) return;
    C.closeMenus();
    if (C.sheet()) C.pushSheet('ord.renum', {}, { sure: false }); else C.openSheet('ord.renum', {}, { sure: false });
  }
  function renumVM(C, s) {
    const d = (s && s.d) || {}, doc = docOf(C);
    if (!doc || !canDelete(C)) return { gone: true, title: 'Renumber by customer', sub: doc ? 'Only the CTO and the CEO renumber.' : 'The orders aren’t loaded yet.' };
    if (ORD.perCustomer(doc)) return { gone: true, title: 'Renumber by customer', sub: 'Done: each customer counts its own orders already.' };
    const plan = ORD.renumberPlan(doc, P(C)), moved = plan.rows.filter((r) => r.to !== r.from);
    const rows = moved.slice(0, 40).map((r) => ({ k: 'rn-' + r.id, customer: r.customer, on: r.on != null ? F.dayAuto(r.on, C.D.today) : '—', from: r.from, to: r.to }));
    const csv = ORD.csvText([['Customer', 'Order date', 'PO number now', 'New PO number']].concat(plan.rows.map((r) => [r.customer, r.on != null ? F.iso(r.on) : '', r.from, r.to])));
    const pl = (n, one, many) => F.plural(n, 'order') + ' ' + (n === 1 ? one : many);
    return {
      title: 'Renumber by customer?', sub: 'PO numbers, for every order',
      sum: (plan.moved ? pl(plan.moved, 'gets a new number', 'get new numbers') : 'No order gets a new number') + (plan.kept ? '; ' + pl(plan.kept, 'keeps its own', 'keep theirs') : '') + '.' +
        (plan.waiting ? ' ' + pl(plan.waiting, 'waiting for a type takes', 'waiting for a type take') + ' the customer’s next number once ' + (plan.waiting === 1 ? 'it has' : 'they have') + ' one.' : ''),
      rows: rows, hasRows: rows.length > 0, more: moved.length > rows.length ? 'And ' + F.plural(moved.length - rows.length, 'more order') + '; the list has them all.' : '', hasMore: moved.length > rows.length,
      body: 'Each customer’s orders are numbered from 1001 by order date, oldest first, across their types. Each order keeps its former number: search, links and Import CSV still find it, and its history says so. Tiles, gates and key result steps named with it follow. New orders then take their customer’s next number.',
      care: 'Numbers already on packing lists, invoices and emails don’t change. The list matches them up.',
      href: 'data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + csv), file: 'po-numbers-by-customer.csv',
      sure: !!d.sure, onSure: (e) => C.setDraft({ sure: e && e.target ? !!e.target.checked : !d.sure }),
      sureLabel: 'I understand the new numbers replace the current ones',
      goLabel: plan.moved ? 'Renumber ' + F.plural(plan.moved, 'order') : 'Count by customer', noGo: !d.sure,
      go: () => {
        const d0 = C.draft() || {};
        if (!d0.sure || !act(C)) return;
        const who = me(C), now = C.now();
        let res = null;
        const ok = C.mutate((D) => {
          if (!D.orders || !D.orders.orders) return false;
          res = ORD.renumber(D.orders, P(C), { now: now, who: who });
          if (res) renameSteps(D);
          return res ? undefined : false;
        });
        if (!ok || !res) { C.sheetErr('Nothing renumbered: each customer counts its own orders already.'); return; }
        C.closeSheet();   // back to Settings, which says so
        C.toast(res.moved ? 'Renumbered ' + F.plural(res.moved, 'order') + ' by customer.' : 'PO numbers count by customer now.', 'ok');
      }
    };
  }

  /* ------------------------------------------------------------ serial numbers for older orders (December 1)
     Asked: "Sample nomenclature should be CT-1, CT-2, CT-3, etc for every customer and automatically number based on the
     total samples to that customer." Decided (S-1 to S-3): older orders not shipped yet take CT names on the lines
     technical hasn't named, from each customer's next numbers, oldest order first, so no CT name already given changes;
     once, by the CTO or the CEO from Settings, listed before it saves. Orders that shipped keep theirs (ORD.snOlder). */
  const snCount = (n, one) => F.n(n) + ' ' + (n === 1 ? one : one + 's');   // 1,405 units
  function snOlderSummary(C) {
    const doc = docOf(C);
    if (!doc) return null;
    const plan = canDelete(C) ? ORD.snOlderPlan(doc, P(C)) : { orders: 0 }, done = ORD.snOlderDone(doc);
    if (plan.orders) {
      const one = plan.orders === 1;
      return { text: snCount(plan.orders, 'order') + ' not shipped yet ' + (one ? 'has' : 'have') + ' no serial numbers on ' + snCount(plan.units, 'unit') + ': ' + (one ? 'it was' : 'they were') +
        ' added before serial numbers, or imported without them. Naming ' + (one ? 'it gives it its' : 'them gives each its') + ' customer’s next CT numbers, oldest order first.', open: () => openSnOlder(C) };
    }
    if (!done) return null;
    return { text: personName(C, done.by) + ' named the units of ' + snCount(num(done.orders) || 0, 'older order') + (num(done.at) != null ? ' on ' + F.stamp(done.at) : '') + ': ' +
      snCount(num(done.units) || 0, 'serial number') + '. Orders added since are named when they’re added.', open: null };
  }
  function openSnOlder(C) {
    if (!canDelete(C) || !docOf(C) || !ORD.snOlderPlan(docOf(C), P(C)).orders) return;
    C.closeMenus();
    if (C.sheet()) C.pushSheet('ord.snolder', {}, {}); else C.openSheet('ord.snolder', {}, {});
  }
  function snOlderVM(C) {
    const doc = docOf(C);
    if (!doc || !canDelete(C)) return { gone: true, title: 'Serial numbers for older orders', sub: doc ? 'Only the CTO and the CEO name them.' : 'The orders aren’t loaded yet.' };
    const plan = ORD.snOlderPlan(doc, P(C));
    if (!plan.orders) return { gone: true, title: 'Serial numbers for older orders', sub: 'Done: every order not shipped yet has its serial numbers.' };
    const rows = plan.rows.slice(0, 40).map((r) => ({ k: 'so-' + r.id, customer: r.customer, on: r.on != null ? F.dayAuto(r.on, C.D.today) : '—', ref: r.ref, names: ORD.snOlderWords(r) }));
    const csv = ORD.csvText([['Customer', 'Order date', 'PO number', 'Line', 'Serial numbers']].concat([].concat.apply([], plan.rows.map((r) => r.lines.map((x) =>
      [r.customer, r.on != null ? F.iso(r.on) : '', r.ref, String(arr(r.o.lines).findIndex((l) => l && l.id === x.lineId) + 1), x.text])))));
    return {
      title: 'Name the units of older orders?', sub: 'Serial numbers, for orders not shipped yet',
      sum: snCount(plan.orders, 'order') + ' ' + (plan.orders === 1 ? 'gets' : 'get') + ' serial numbers for ' + snCount(plan.units, 'unit') + '.',
      rows: rows, more: plan.rows.length > rows.length ? 'And ' + snCount(plan.rows.length - rows.length, 'more order') + '; the list has them all.' : '', hasMore: plan.rows.length > rows.length,
      body: 'Each customer’s orders take its next CT numbers, oldest order first, so CT names already given don’t change. Lines technical has named keep their names, and orders that shipped keep the names on their labels and certificates. Each order’s history says what it was given, and from then on its names follow its quantity, as an order added since November 19 does.',
      href: 'data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + csv), file: 'serial-numbers-for-older-orders.csv',
      goLabel: 'Name the units of ' + snCount(plan.orders, 'order'),
      go: () => {
        const who = me(C), now = C.now();
        let res = null;
        const ok = C.mutate((D) => {
          if (!D.orders || !D.orders.orders) return false;
          res = ORD.snOlder(D.orders, P(C), { now: now, who: who });
          return res.orders ? undefined : false;
        });
        if (!ok) { C.toast('Nothing named: they were named on another page.', 'info'); return; }   // the sheet then says it's done
        C.closeSheet();   // back to Settings, which says so
        C.toast('Named the units of ' + snCount(res.orders, 'order') + ': ' + snCount(res.units, 'serial number') + '.', 'ok');
      }
    };
  }

  /* ------------------------------------------------------------ Settings › PO numbers (November 13, board 5.9): the customer's code, what's
     ordered and the number, TAM-MEM-1052. One counter numbers every order; orders already added keep their number in
     the new format (decided November 13) */
  function poExample(C) {
    const doc = docOf(C);
    const cs = ORD.codes(doc), keys = Object.keys(cs).sort((a, b) => (cs[a].first == null ? 1e12 : cs[a].first) - (cs[b].first == null ? 1e12 : cs[b].first));
    return (keys.length ? cs[keys[0]].code : 'TAM') + '-' + ORD.typeCode(doc, 'membrane') + '-' + (ORD.perCustomer(doc) ? ORD.custNext(doc, keys.length ? cs[keys[0]].name : 'Tamarack') : ORD.nextNo(doc));
  }
  function poSummary(C) {
    const doc = docOf(C);
    if (!doc) return null;
    const noType = ORD.orderList(doc).filter((o) => !o.ref && !ORD.orderKind(P(C), o)).length;
    const ed = canEditProcs(C);
    const by = ORD.perCustomer(doc);
    return {
      text: 'Made from the customer’s code, what’s ordered and the ' + (by ? 'customer’s next number: ' : 'next number: ') + poExample(C) + '.' + (by ? ' Each customer counts from 1001.' : '') +
        (noType ? ' ' + F.plural(noType, 'order') + ' wait for their product’s type, set in Planning.' : ''),
      label: ed ? 'Edit PO numbers' : 'View PO numbers', open: () => openPo(C),
      renum: renumSummary(C)
    };
  }
  function openPo(C) {
    const doc = docOf(C);
    if (!doc) { C.toast('The orders aren’t loaded yet.', 'info'); return; }
    const cs = ORD.codes(doc), cust = {}, types = {};
    Object.keys(cs).forEach((k) => { cust[k] = cs[k].code; });
    ORD.KINDS.forEach((k) => { types[k[0]] = ORD.typeCode(doc, k[0]); });
    pushOr(C, 'ord.po', {}, { cust: cust, types: types }, (X) => openPo(X));
  }
  function poVM(C, s) {
    const doc = docOf(C), d = s.d || {};
    if (!doc) return { gone: true, title: 'PO numbers', sub: 'The orders aren’t loaded yet.' };
    const ed = canEditProcs(C);
    const cs = ORD.codes(doc);
    const keys = Object.keys(cs).sort((a, b) => cs[a].name.localeCompare(cs[b].name));
    const code = (k) => ORD.cleanCode((d.cust || {})[k]);
    const type = (k) => ORD.cleanCode((d.types || {})[k]);
    const dup = (list, v) => list.filter((x) => x === v).length > 1;
    const custCodes = keys.map(code), typeCodes = ORD.KINDS.map((k) => type(k[0]));
    const all = ORD.orderList(doc), waiting = all.filter((o) => !o.ref);
    const ex = all.filter((o) => o.ref && num(o.no) != null).slice(-1)[0];   // the oldest, as an example
    const by = ORD.perCustomer(doc), rx = by ? all.filter((o) => o.ref && arr(o.formerRefs).length).slice(-1)[0] : null;   // by customer (November 19): one renumbered
    const one = waiting.length === 1;
    const waitWords = F.plural(waiting.length, 'order') + ' (' + waiting.slice(0, 3).map((o) => ORD.label(o)).join(', ') + (waiting.length > 3 ? ' …' : '') + ') wait' + (one ? 's' : '') + ' for a type: set each product’s type in Planning, Edit product. ' +
      (by ? (one ? 'It takes its' : 'They take their') + ' customer’s next number once ' + (one ? 'it has' : 'they have') + ' one.' : (one ? 'It keeps its' : 'They keep their') + ' number in the new format, as the others did.');
    const firstKey = keys.slice().sort((a, b) => (cs[a].first == null ? 1e12 : cs[a].first) - (cs[b].first == null ? 1e12 : cs[b].first))[0];
    return {
      gone: false, title: 'PO numbers', sub: 'Sales, for every order',
      canEdit: ed, ro: !ed, closeLabel: ed ? 'Cancel' : 'Close',
      looks: (firstKey ? code(firstKey) || '···' : 'TAM') + '-' + (type('membrane') || '···') + '-' + (by ? ORD.custNext(doc, firstKey ? cs[firstKey].name : 'Tamarack') : ORD.nextNo(doc)),
      custRows: keys.map((k) => {
        const c = cs[k], v = code(k);
        const bad = !ORD.codeOk(v) ? 'Use 2 to 6 letters or digits.' : dup(custCodes, v) ? 'Another customer has ' + v + '.' : '';
        return { k: 'pc-' + k, name: c.name, n: String(c.n), v: (d.cust || {})[k] == null ? '' : String((d.cust || {})[k]), aria: c.name + ' code',
          on: (e) => C.setDraft({ cust: Object.assign({}, C.draft().cust, { [k]: e && e.target ? e.target.value : '' }) }),   // a name may hold a dot: no path
          sub: bad || (c.stored ? '' : 'Not used yet: set on its first order with a type.'), subCls: bad ? 'hint t-bad' : 'hint', hasSub: !!(bad || !c.stored) };
      }),
      hasCust: keys.length > 0,
      typeRows: ORD.KINDS.map((k, i) => {
        const v = typeCodes[i];
        const bad = !ORD.codeOk(v) ? 'Use 2 to 6 letters or digits.' : dup(typeCodes, v) ? 'Two types can’t share ' + v + '.' : '';
        return { k: 'pt-' + k[0], name: k[1], v: str((d.types || {})[k[0]]), aria: k[1] + ' code', on: (e) => C.setDraftPath('types.' + k[0], e && e.target ? e.target.value : ''), bad: bad, hasBad: !!bad };
      }),
      old: !all.length ? 'No orders yet.' : by ? 'Each customer counts its own orders' + (rx ? ': ' + rx.formerRefs.slice(-1)[0] + ' became ' + rx.ref + ', and searching ' + rx.formerRefs.slice(-1)[0] + ' still finds it.' : '.') + (waiting.length ? ' ' + waitWords : '')
        : !waiting.length ? 'Every order has its PO number in this format. Orders added before it kept their number: ' + (ex ? 'PO-' + ex.no + ' became ' + ex.ref + ', and searching PO-' + ex.no + ' still finds it.' : 'searching the old PO number still finds them.') : waitWords,
      save: () => savePo(C, s)
    };
  }
  function savePo(C, s) {
    const doc = docOf(C), d = s.d || {};
    if (!doc || !canEditProcs(C)) { C.closeSheet(); return; }
    const cs = ORD.codes(doc);
    const keys = Object.keys(cs);
    const seen = {};
    for (const k of keys) {
      const v = ORD.cleanCode((d.cust || {})[k]);
      if (!ORD.codeOk(v)) { C.sheetErr(cs[k].name + ': a customer code is 2 to 6 letters or digits.'); return; }
      if (seen[v]) { C.sheetErr(cs[k].name + ' and ' + cs[seen[v]].name + ' can’t share ' + v + '.'); return; }
      seen[v] = k;
    }
    const tseen = {};
    for (const k of ORD.KINDS) {
      const v = ORD.cleanCode((d.types || {})[k[0]]);
      if (!ORD.codeOk(v)) { C.sheetErr(k[1] + ': a type code is 2 to 6 letters or digits.'); return; }
      if (tseen[v]) { C.sheetErr(k[1] + ' and ' + tseen[v] + ' can’t share ' + v + '.'); return; }
      tseen[v] = k[1];
    }
    const changed = keys.filter((k) => ORD.cleanCode(d.cust[k]) !== cs[k].code).concat(ORD.KINDS.filter((k) => ORD.cleanCode(d.types[k[0]]) !== ORD.typeCode(doc, k[0])).map((k) => k[0]));
    if (!changed.length) { C.closeSheet(); return; }
    if (!act(C)) return;
    const ok = C.mutate((D) => {
      const dd = D.orders;
      keys.forEach((k) => { const v = ORD.cleanCode(d.cust[k]); if (v !== cs[k].code) ORD.storeCode(dd, cs[k].name, v); });
      ORD.KINDS.forEach((k) => {
        const v = ORD.cleanCode(d.types[k[0]]);
        if (v === ORD.typeCode(dd, k[0])) return;
        if (!dd.numbering || typeof dd.numbering !== 'object') dd.numbering = {};
        if (!dd.numbering.types || typeof dd.numbering.types !== 'object') dd.numbering.types = {};
        if (v === ORD.KIND_CODE[k[0]]) delete dd.numbering.types[k[0]]; else dd.numbering.types[k[0]] = v;
      });
    });
    if (!ok) return;
    C.toast('PO numbers saved. New orders follow the change; added orders keep theirs.', 'ok');
    C.closeSheet();
  }

  /* ------------------------------------------------------------ My Projects: Needs you */
  function needWords(C, n) {
    const o = n.order, v = n.v, a = o.agreement || {};
    const lab = ORD.label(o) + ', ' + (o.customer || '');
    switch (n.kind) {
      case 'answer': return { text: 'Agree requirements: ' + lab, sub: 'From ' + F.name(o.createdBy) + ', ' + dW(C, o.receivedOn) + '. ' + ORD.linesText(P(C), o) + ', ' + shipByWords(C, o) + '.', act: 'Answer' };
      case 'approve': return { text: 'Approve technical agreement: ' + lab, sub: F.name(a.by) + ' answered ' + (a.on === C.D.today ? 'today' : dW(C, a.on)) + ': ' + (a.answer === 'deviate' ? 'agree with deviations' : 'agree as sent') + ', ship ' + dW(C, a.shipOn) + '.', act: 'Review' };
      case 'confirm': return { text: 'Confirm the deviation with ' + (o.customer || 'the customer') + ': ' + ORD.label(o), sub: a.deviations || (v.datePending ? 'Ship ' + dW(C, a.shipOn) + ', not ' + dW(C, o.shipBy) : ''), act: 'Confirm' };
      case 'revise': return { text: 'Revise the order: ' + lab, sub: 'Pushed back by ' + F.name(a.by) + ': ' + (a.reasons || ''), act: 'Review' };
      case 'deliver': return { text: 'Record delivery: ' + lab, sub: 'Shipped ' + dW(C, v.ship.last && v.ship.last.on) + '. ' + ORD.linesText(P(C), o) + '.', act: 'Record' };
      case 'invoice': if (n.inv) return { text: 'Record the invoice: ' + lab + ', ' + msWords(o.steps, n.inv), sub: n.inv.step + ' ' + dW(C, n.inv.plannedOn) + '. ' + ORD.money(n.inv.amount) + '.', act: 'Record' };
        return { text: 'Record the invoice: ' + lab, sub: 'Delivered ' + dW(C, o.acceptance && o.acceptance.on) + '. ' + ORD.money(v.value) + '.', act: 'Record' };
      case 'pay': if (n.inv) return { text: 'Record payment: ' + lab, sub: (n.inv.number || 'Invoice') + ' (' + msWords(o.steps, n.inv) + '), ' + ORD.money(n.inv.balance) + ' due ' + dW(C, n.inv.dueOn) + '.', act: 'Record' };
        return { text: 'Record payment: ' + lab, sub: (o.invoice ? o.invoice.number + ', ' : '') + ORD.money(v.balance) + ' due ' + dW(C, o.invoice && o.invoice.dueOn) + '.', act: 'Record' };
      case 'stop': return { text: 'Confirm stopping work: ' + lab, sub: 'Cancelled by ' + F.name(o.cancelled.by) + ': ' + (o.cancelled.reason || ''), act: 'Review' };
      default: return { text: lab, sub: '', act: 'Review' };
    }
  }
  function openFor(C, n) {
    const o = n.order;
    if (n.kind === 'answer') { openOrder(C, o.id); openAnswer(C, o.id); return; }
    if (n.kind === 'approve') { openOrder(C, o.id); openApprove(C, o.id); return; }
    if (n.kind === 'deliver' || n.kind === 'invoice' || n.kind === 'pay') { openOrder(C, o.id); openMark(C, o.id, n.kind, undefined, null, n.mid); return; }
    openOrder(C, o.id);
  }
  function needsVM(C) {
    const doc = docOf(C);
    const e = me(C);
    if (!doc || !e) return null;
    const list = ORD.needs(doc, e, env(C));
    if (!list.length) return null;
    const rows = list.map((n, i) => {
      const o = n.order, v = n.v;
      const w = needWords(C, n);
      const r = v.curRow;
      const due = n.kind === 'confirm' ? null : n.inv ? (n.kind === 'pay' ? n.inv.dueOn : n.inv.plannedOn) : r ? r.target : null;
      const dueWord = due == null ? 'No date' : due === C.D.today ? 'Due today' : due < C.D.today ? 'Was due ' + dW(C, due) : due - C.D.today < 7 ? 'Due ' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][ORD.dow(due)] : 'Due ' + dW(C, due);
      const step = r && r.step;
      const why = n.kind === 'approve' ? ['Approver in ' + (o.processName || 'its process'), n.role === 'approver' ? 'Not an owner of either objective' : n.role === 'both' ? 'Also an owner of the delivering objective' : 'Also an owner of the Sales objective']
        : n.team === 'tech' ? ['Owner of the delivering objective', ''] : ['Owner of the Sales objective', ''];
      return {
        k: 'need-' + n.kind + '-' + (o.no || o.id) + (n.mid ? '-' + n.mid : ''), text: w.text, sub: w.sub, hasSub: !!w.sub,
        obj: objName(C, o.salesObjectiveId), obj2: 'Delivered by ' + objName(C, o.deliveringObjectiveId),
        why: why[0], why2: why[1], hasWhy2: !!why[1],
        due: dueWord, dueSub: due == null ? (n.kind === 'confirm' ? 'At risk until it is confirmed' : '') : due < C.D.today || due - C.D.today >= 7 ? v.word : dW(C, due) + ', ' + v.word.toLowerCase(), dueCls: toneCls(v.tone),
        act: w.act, go: () => openFor(C, n), aria: w.act + ': ' + w.text,
        stepWord: n.inv ? 'Invoice ' + msWords(o.steps, n.inv) : step ? step.name : ''
      };
    });
    return { count: String(rows.length), rows: rows, lede: 'Order steps waiting on your answer, whichever objectives they belong to.' };
  }

  /* ------------------------------------------------------------ the Orders app (November 15, boards 6.4 and 6.6)
     Where an order is, in words for everyone (its current step and status, who it waits on), and what a row's menu
     offers: only the person's own next steps, the sheets Sales and Execution use. Money only for those who see it */
  function whereWords(C, o) {
    const v = viewOf(C, o), w = stepWords(C, v, '');
    const sub = hideMoney(C) && /\$/.test(w.sub || '') ? '' : w.sub || '';
    /* a side no objective has (November 18): the CTO, the CEO and leads */
    const who = (team) => (v.waitingOn.length ? ' · ' + firsts(v.waitingOn) : APP === 'orders' && !objOf(C, team === 'tech' ? o.deliveringObjectiveId : o.salesObjectiveId) ? ' · the CTO, the CEO and leads' : '');
    const wait = v.closed || v.cancelled ? '' : v.waiting === 'tech' ? 'Waiting on technical' + who('tech')
      : v.waiting === 'sales' ? 'Waiting on Sales' + who('sales')
      : v.waiting === 'approver' ? 'Waiting on ' + (v.approvers.length ? firsts(v.approvers) : 'its approver') + ', to approve' : '';
    /* stage: the step it is at, or its last once done, with no date (the Orders app groups by it, November 18) */
    const last = v.rows[v.rows.length - 1];
    const stage = v.cancelled ? 'Cancelled' : v.closed ? (last ? last.name : 'Done') : v.curRow ? v.curRow.name : 'No steps';
    return { text: w.text, sub: sub, wait: wait, tone: v.tone, word: v.word, stage: stage, dotCls: 'dot ' + F.tone(v.tone === 'done' ? 'ok' : v.tone), cls: toneCls(v.tone), cancelled: !!v.cancelled, closed: !!v.closed };
  }
  function rowActs(C, id) {
    const o = byId(C, id);
    if (!o) return { acts: [], links: [] };
    const v = viewOf(C, o), R = rights(C, v), acts = [], links = [];
    const add = (k, label, go, sub) => acts.push({ k: k, label: label, go: go, sub: sub || '', hasSub: !!sub });
    add('open', 'Open the order', () => openOrder(C, id));
    const r = v.curRow, a = o.agreement;
    if (!v.cancelled && !v.closed && r && !r.done) {
      const mine = r.team === 'sales' ? R.sales : R.tech;
      if (r.step.done === 'answer') {
        if (R.tech && (!a || a.answer === 'pushback')) add('answer', a && a.answer === 'pushback' ? 'Answer again' : 'Answer the agreement', () => openAnswer(C, id), r.target != null ? 'Due ' + dW(C, r.target) : '');
        if (R.approve && v.agreement === 'approval') add('approve', 'Approve the agreement', () => openApprove(C, id));
      } else if (mine) {
        if (r.step.done === 'manual') add('mark', 'Mark ' + r.name + ' done', () => openMark(C, id, 'manual', r.i));
        if (r.step.done === 'shipped') { const left = Math.max(0, v.ship.ordered - v.ship.shipped); add('ship', 'Record shipment', () => openShip(C, id), left > 0 ? ORD.qtyText(left) + ' left to ship' : ''); }
        if (r.step.done === 'accepted') add('deliver', 'Record delivery', () => openMark(C, id, 'deliver', r.i));
        if (r.step.done === 'invoiced' && (!v.plan || v.invoices.some((x) => !x.invoiced && x.ready))) add('invoice', 'Record invoice', () => openMark(C, id, 'invoice', r.i));
        if (r.step.done === 'paid' && (o.invoice || (v.plan && v.invoices.some((x) => x.invoiced && x.balance > 0.005)))) add('pay', 'Record payment', () => openMark(C, id, 'pay', r.i));
      }
    }
    if (!v.cancelled && R.sales && v.deviationPending) add('confirm', 'Confirm the deviation with ' + (o.customer || 'the customer'), () => openOrder(C, id));
    if (v.cancelled && !o.cancelled.stoppedAt && R.tech) add('stop', 'Confirm work stopped', () => confirmStop(C, id));
    if (!v.cancelled && R.tech) add('update', updRecorded(o) ? 'Change the technical update' : 'Technical update', () => openUpdate(C, id));
    if (!v.cancelled && !v.closed && R.sales) add('change', 'Change order', () => openAdd(C, o.salesObjectiveId, id));
    if (canCorrect(C, o)) add('fix', 'Correct order', () => openFix(C, id));
    if (takeOpts(C).length || freeHand(C)) add('again', 'Order again', () => orderAgain(C, id));
    if (!v.cancelled && !v.closed && R.sales) add('cancel', 'Cancel order', () => cancelOrder(C, id));
    if (canDelete(C)) add('delete', 'Delete order', () => openDelete(C, [id]));
    const sd = objOf(C, o.salesObjectiveId), dd = objOf(C, o.deliveringObjectiveId);
    if (sd && !outOfApp(C, sd)) links.push({ k: 'ln-sales', label: 'Open in Sales', href: 'Sales-A.dc.html', go: () => C.handoff({ app: 'sales', objective: sd.id }) });
    if (dd && !outOfApp(C, dd)) links.push({ k: 'ln-exec', label: 'Open in Execution', href: 'Main.dc.html', go: () => C.handoff({ app: 'exec', objective: dd.id }) });
    return { acts: acts, links: links, mine: acts.some((x) => x.k !== 'open' && x.k !== 'again' && x.k !== 'delete') };   // Order again and Delete are no step of it (Correct order comes with the technical update, for who may)
  }

  /* ------------------------------------------------------------ search */
  function search(C, ctx, q) {
    const doc = docOf(C);
    const t = String(q || '').trim().toLowerCase();
    if (!doc || t.length < 2 || APP === 'mine') return [];
    const key = APP === 'sales' ? 'salesObjectiveId' : 'deliveringObjectiveId';
    return ORD.orderList(doc).filter((o) => {
      const ob = objOf(C, o[key]);
      if (!ob || TENT.hidden(P(C), ob.id) || !(APP === 'sales' ? ORD.flags(ob).takes : ORD.flags(ob).delivers)) return false;
      return ORD.findText(o).indexOf(t) >= 0;   // its PO number, the old PO-1043 form too, the customer and theirs
    }).slice(0, 8).map((o) => ({
      label: ORD.label(o) + ' · ' + (o.customer || ''),
      sub: objName(C, o[key]),
      go: () => {
        const ob = objOf(C, o[key]);
        if (ob && typeof shellOpenObjective === 'function') shellOpenObjective(C, ob.id);
        C.setState({ tab: 'orders', ord_filter: 'all', ord_hi: o.id });
        openOrder(C, o.id);
      }
    }));
  }

  /* ------------------------------------------------------------ the item card (December 9; kit/items.js)
     An order's card: its customer, PO number, what's on it, its status in the Orders tab's words, its steps with the
     one it's on, who it waits on, when it ships and the objective on the other side. The same in Execution, Sales,
     My Projects and the Orders app; money only where it's shown. */
  function orderItem(C, id) {
    const o = byId(C, id);
    if (!o) return null;
    const v = viewOf(C, o), r = v.curRow, td = C.D.today, T = ITEMS.part;
    const proc = procOf(C, o.processId);
    const sub = [ORD.linesText(P(C), o), hideMoney(C) || !v.value ? '' : ORD.money(v.value), o.processName || (proc ? proc.name : '')].filter(Boolean).join(' · ');
    const shipping = !!(r && r.step.done === 'shipped' && v.ship.some);
    const parts = [T.status([{ tone: v.cancelled ? 'none' : v.tone, word: v.word }], shipping ? ['Step ' + (v.cur + 1) + ' of ' + v.rows.length] : [])];
    if (shipping) {
      const w = stepWords(C, v, '');
      parts.push(T.bar(v.ship.ordered ? v.ship.shipped / v.ship.ordered * 100 : 0, v.tone, { left: [{ t: w.text, b: true }], right: w.sub }));
    } else if (v.rows.length) {
      const due = r && r.target != null ? (td > r.target ? 'Was due ' + dW(C, r.target) : 'Due ' + (r.target === td ? 'today' : dW(C, r.target))) : '';
      parts.push(T.steps(v.rows.map((x, i) => ({ s: x.done ? 'done' : i === v.cur ? 'on' : '', tone: i === v.cur ? v.tone : '', n: String(i + 1), label: x.name })), {
        labels: false, right: due,
        left: v.cancelled ? [{ t: 'Cancelled', b: true }] : v.closed ? [{ t: 'Done', b: true }] : r ? [{ t: r.name, b: true }, { t: ', step ' + (v.cur + 1) + ' of ' + v.rows.length }] : ''
      }));
    }
    const facts = [];
    const ppl = v.waiting === 'approver' ? v.approvers : v.waitingOn;
    if (v.waiting === 'approver') facts.push({ k: 'Waiting on', v: (ppl.length ? names(ppl) : 'No one holds that role') + ', to approve', av: ppl.length ? F.initials(ppl[0]) : '' });
    else if (v.waiting) {
      const us = (v.waiting === 'tech' && APP === 'exec') || (v.waiting === 'sales' && APP === 'sales');
      facts.push({ k: 'Waiting on', v: (us ? 'Us' : v.waiting === 'tech' ? 'Technical' : 'Sales') + (ppl.length ? ': ' + names(ppl) : ''), av: ppl.length ? F.initials(ppl[0]) : '' });
    }
    if (o.shipBy != null) facts.push({ k: 'Ship by', v: dW(C, o.shipBy) + ', ' + firmWord(o).toLowerCase() });
    if (APP !== 'exec' && APP !== 'sales' && o.receivedOn != null) facts.push({ k: 'Ordered', v: dW(C, o.receivedOn) + (o.createdBy ? ', by ' + F.name(o.createdBy) : '') });
    if (APP !== 'sales') { const so = objOf(C, o.salesObjectiveId); if (so && APP === 'exec') facts.push({ k: 'Taken by', v: so.statement || so.id }); }
    if (APP !== 'exec') { const dobj = objOf(C, o.deliveringObjectiveId); facts.push({ k: 'Delivered by', v: dobj ? dobj.statement || dobj.id : 'No R&D objective yet' }); }
    if (facts.length) parts.push(T.facts(facts));
    return { kindLabel: 'Order', code: v.label, name: o.customer || 'No customer yet', sub: sub, parts: parts };
  }
  ITEMS.kind('order', { label: 'Order', build: orderItem });

  return { numberSoon: numberSoon, tabOn: tabOn, tabVM: tabVM, count: count, open: openOrder, openFor: openFor, openProcs: openProcs, needsVM: needsVM, settingsVM: settingsVM, search: search,
    orderVM: orderVM, addVM: addVM, answerVM: answerVM, approveVM: approveVM, shipVM: shipVM, markVM: markVM, procsVM: procsVM, updateVM: updateVM, poVM: poVM, openPo: openPo, snOlderVM: snOlderVM, openSnOlder: openSnOlder,
    hook: hook, tileInfo: tileInfo, gateInfo: gateInfo, setInfo: setInfo, targetLock: targetLock, tileMove: tileMove, tileColRefusal: tileColRefusal, stageCaption: stageCaption,
    ruleVM: ruleVM, customVM: customVM, alignVM: alignVM, openRule: openRule,
    useKrVM: useKrVM, openUseKr: openUseKr, msStep: msStep, canUseKr: canUseKr, krViews: krViews,
    seesMoney: seesMoney, takeOpts: takeOpts, freeHand: freeHand, cellOf: cellOf, setCell: setCell, canCorrect: canCorrect, openFix: openFix, richVM: richVM, richEd: richEd, openAddApp: openAddApp, canDelete: canDelete, openDelete: openDelete, deleteVM: deleteVM, renumVM: renumVM, openRenum: openRenum, orderAgain: orderAgain, whereWords: whereWords, rowActs: rowActs, rights: (C, id) => { const o = byId(C, id); return o ? rights(C, viewOf(C, o)) : null; },
    viewOf: (C, id) => { const o = byId(C, id); return o ? viewOf(C, o) : null; } };
})();

MODS.ord = {
  /* after gates (app.json order): the hook wraps gates' auto-pass, so a gate passed by a reading is seen here */
  state(C) { ORDERS.hook(C); return { ord_filter: '', ord_hi: '', ord_pick: null, ord_kind: '' }; },
  wide: ['ord.procs', 'ord.add', 'ord.rule', 'ord.custom', 'ord.usekr', 'ord.update'],   // the update: a row per unit fits (December 2)
  searchLabel: 'Orders',
  vm(C, ctx) {
    const s = C.sheet();
    const kind = s ? s.kind : '';
    return {
      tab: APP === 'mine' ? null : ORDERS.tabVM(C, ctx),
      needs: APP === 'mine' ? ORDERS.needsVM(C) : null,
      settings: APP === 'sales' || APP === 'orders' ? ORDERS.settingsVM(C) : null,
      order: kind === 'ord.order' ? ORDERS.orderVM(C, s) : null,
      add: kind === 'ord.add' ? ORDERS.addVM(C, s) : null,
      answer: kind === 'ord.answer' ? ORDERS.answerVM(C, s) : null,
      approve: kind === 'ord.approve' ? ORDERS.approveVM(C, s) : null,
      ship: kind === 'ord.ship' ? ORDERS.shipVM(C, s) : null,
      mark: kind === 'ord.mark' ? ORDERS.markVM(C, s) : null,
      update: kind === 'ord.update' ? ORDERS.updateVM(C, s) : null,
      po: kind === 'ord.po' ? ORDERS.poVM(C, s) : null,
      procs: kind === 'ord.procs' ? ORDERS.procsVM(C, s) : null,
      rule: kind === 'ord.rule' ? ORDERS.ruleVM(C, s) : null,
      custom: kind === 'ord.custom' ? ORDERS.customVM(C, s) : null,
      align: kind === 'ord.align' ? ORDERS.alignVM(C, s) : null,
      usekr: kind === 'ord.usekr' ? ORDERS.useKrVM(C, s) : null,
      del: kind === 'ord.delete' ? ORDERS.deleteVM(C, s) : null,
      renum: kind === 'ord.renum' ? ORDERS.renumVM(C, s) : null,
      snolder: kind === 'ord.snolder' ? ORDERS.snOlderVM(C) : null,
      back: (C.state.sheets || []).length > 1
    };
  },
  search(C, ctx, q) { return ORDERS.search(C, ctx, q); }
};
/* the order editor's fields, for what someone else changes while it's open (kit/safe.js) */
SAFE.edit('ord.add', { customer: ['customer'], customerPo: ['customer PO'], receivedOn: ['received', SAFE.day], shipBy: ['ship-by date', SAFE.day], firmness: ['how firm the date is', () => null], terms: ['payment terms'], files: ['files', () => null], lines: ['lines', () => null], requirements: ['requirements', () => null],
  kind: ['type', () => null], custCode: ['customer code'], contact: ['contact'], shipAddr: ['ship-to address'], shipCountry: ['country'], notes: ['notes'], customerReqs: ['customer requirements'] });
SAFE.edit('ord.procs', { pid: null, name: ['name'], steps: ['steps', () => null] });
SAFE.edit('ord.update', { lines: ['what was made', () => null], finished: ['finished date', SAFE.day], site: ['site steps', () => null] });
SAFE.edit('ord.answer', { given: SAFE.given('answer'), shipOn: ['ship date', SAFE.day], reasons: ['reasons'], tg: null });
SAFE.edit('ord.mark', { given: SAFE.given('already recorded'), amount: ['amount'], dueOn: ['due date', SAFE.day], on: ['date', SAFE.day], mid: null, inv: null });
SAFE.edit('ord.ship', { qty: ['what is left to ship', () => null], on: ['date', SAFE.day] });
SAFE.edit('ord.rule', { procId: null, r: ['the rule', () => null] });
SAFE.edit('ord.custom', (function () { const x = (l) => [l, () => null]; return { start: x('when it starts'), layout: x('gates'), setId: x('workstream'), setName: x('workstream'), per: x('gates'), gates: x('gates'), targetsAt: x('where the targets go'),
  tileOn: x('Kanban tile'), boardId: x('board'), lanes: x('swimlanes'), laneId: x('swimlane'), stages: x('stages') }; })());
SAFE.edit('ord.po', { cust: ['customer codes', () => null], types: ['type codes', () => null] });

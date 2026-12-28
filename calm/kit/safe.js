/* ============================================================================
   Calm kit: safe saving (December 21; D-1 to D-12, claude/suite-audit.md).
   What a document's merge has to know about the suite, and what it says to the person whose save came second.
   MERGE (kit/merge.js) does the work; NET (kit/net.js) calls it when the broker refuses a save because someone else
   saved first, and the sample pages' simulated conflicts call it too.

     SAFE.merge(C, id, states, theirs)   this page's unsaved steps replayed on theirs, with the rules below -> MERGE.rebase's result
     SAFE.tell(C, id, out)               what that did, in one message that stays until closed (C.notice): what wasn't
                                         saved, why and the way to do it now; what replaced someone else's value, with a
                                         button that puts it back. Nothing to say: nothing is said
     APP_REVISE(C, { docId, objId, gate, samples, steps })   the app's, when it has Revise plan (Execution, Sales): { label, fn }
                                         for what a lock kept out, or null when this person can't revise the plan
     SAFE.hold(C, list)                  before a save: a closed objective's records as the broker has them
     SAFE.turnedLine(C, id, x, can, now) a step the broker turned down (kit/who.js), as a line of a message: what it was,
                                         and who can make it
     SAFE.docOf(C, id)                   a document by its id
     SAFE.asOf(C, end record)            the day an ended objective is read as of
     SAFE.endOf(C, objId)                an objective's end record, or null; SAFE.endedText(C, objId) says it is read-only
     SAFE.refuse(C, objId)               a change to a closed objective, from a page about more than one: true when refused
     SAFE.mayEnd(C, o)                   may this person end it and reopen it? (D-12)

   The rules a division's document adds to the merge:
     - an objective someone else ended meanwhile: nothing of this page's on it goes in (D-3, D-10)
     - a plan someone else locked meanwhile: this page's changes to what the lock covers don't go in without a revision;
       check-ins, readings and everything the lock leaves open do
     - two plan versions committed at once are both kept, this page's after theirs, its snapshot taken again
     - RAID entries and experiments added at once get different numbers
   ========================================================================== */
const SAFE = (function () {
  const same = MERGE.same;
  function kindOf(id) { return id === 'portfolio' ? 'portfolio' : id === 'orders' ? 'orders' : /^SPEC-/.test(id) ? 'spec' : 'exec'; }
  function docOf(C, id) { const D = C.D, k = kindOf(id); return k === 'portfolio' ? D.portfolio : k === 'orders' ? D.orders : k === 'spec' ? (D.spec || {})[id] : (D.docs || {})[id]; }
  function setDoc(D, id, doc) { const k = kindOf(id); if (k === 'portfolio') D.portfolio = doc; else if (k === 'orders') D.orders = doc; else if (k === 'spec') { D.spec = D.spec || {}; D.spec[id] = doc; } else { D.docs = D.docs || {}; D.docs[id] = doc; } }

  /* ------------------------------------------------------------ the rules */
  /* the part of an objective's plan the lock covers: its version's snapshot, without what passing a gate writes */
  function planOf(C, doc, objId) {
    const s = RD.capturePlanSnapshot(doc, C.D.portfolio, objId) || {};
    return Object.assign({}, s, { gates: (s.gates || []).map((g) => Object.assign({}, g, { actualDate: null })) });
  }
  function refuseExec(C, b, m, t) {
    const cb = RD.closedIn(b), cm = RD.closedIn(m), ct = RD.closedIn(t);
    const ended = Object.keys(ct).find((o) => !same(cb[o] || null, ct[o]) && (!same(cb[o] || null, cm[o] || null) || !same(RD.objectiveData(b, o), RD.objectiveData(m, o))));
    if (ended) {
      /* both ended it, the same way: nothing to say. Continued, its records moved on both sides, so what went on is compared */
      const x = cm[ended], y = ct[ended], twice = !cb[ended] && !!x && x.status === y.status && String(x.note || '') === String(y.note || '')
        && (x.status === 'continued' ? x.to === y.to && same(x.was, y.was) : same(RD.objectiveData(b, ended), RD.objectiveData(m, ended)));
      return { why: cb[ended] || twice ? 'same' : 'closed', obj: ended, path: [] };
    }
    const had = {}, mine = {};
    (b.planVersions || []).forEach((v) => { if (v) had[v.id] = 1; });
    (m.planVersions || []).forEach((v) => { if (v && !had[v.id]) mine[v.objectiveId] = 1; });
    const lock = (t.planVersions || []).find((v) => v && !had[v.id] && v.kind === 'lock' && !mine[v.objectiveId] && !same(planOf(C, b, v.objectiveId), planOf(C, m, v.objectiveId)));
    return lock ? { why: 'locked', obj: lock.objectiveId, path: [] } : null;
  }
  /* is a plan that is locked now another in b than in a? (a delete taken back after the lock, kit/undo.js: the lock may be in the
     portfolio's records only, with no version of it in the division's document yet) */
  function planLocked(C, id, a, b) {
    if (kindOf(id) !== 'exec' || typeof PLK === 'undefined') return false;
    return (C.D.portfolio.objectives || []).some((o) => o && PLK.lockedObj(C, o.id) && !same(planOf(C, a, o.id), planOf(C, b, o.id)));
  }
  const LOCKED = ['statement', 'quarter', 'plannedStart', 'plannedEnd', 'owner', 'owners'];
  function refusePlan(b, m, t) {
    const n = (b.planLockLog || []).length;
    const by = (d, id) => (d.objectives || []).find((o) => o && o.id === id) || null;
    /* two people continued the same objective at once (December 22): the first one's stands, in its division's document
       too, which is where this page says so */
    const twice = (t.objectives || []).find((o) => { if (!o || !o.continuedIn) return false; const ob = by(b, o.id), om = by(m, o.id); return !!ob && !!om && !ob.continuedIn && !!om.continuedIn; });
    if (twice) return { why: 'same', obj: twice.id, path: [] };
    const hit = (t.planLockLog || []).slice(n).find((x) => { if (!x || x.act !== 'locked') return false; const ob = by(b, x.objectiveId), om = by(m, x.objectiveId); return !!ob && !!om && LOCKED.some((f) => !same(ob[f], om[f])); });
    return hit ? { why: 'locked', obj: hit.objectiveId, path: [] } : null;
  }
  const RAID_KINDS = [['a', 'assumptions', 'aid', 'A'], ['i', 'issues', 'iid', 'I'], ['d', 'dependencies', 'did', 'D']];   // tagged as the RAID log does: A3
  function settleExec(C, v, b, m, said) {
    /* RAID numbers: one each, this page's after theirs */
    RAID_KINDS.forEach((k) => {
      const was = {};
      (b[k[1]] || []).forEach((x) => { if (x) was[x[k[2]]] = 1; });
      const added = {};
      (m[k[1]] || []).forEach((x) => { if (x && !was[x[k[2]]]) added[x[k[2]]] = 1; });
      (v[k[1]] || []).forEach((x) => {
        if (!x || !added[x[k[2]]] || x.no == null) return;
        if (!(v[k[1]] || []).some((y) => y && y !== x && y.objectiveId === x.objectiveId && y.no === x.no)) return;
        const from = x.no;
        x.no = RD.raidNextNo(v, k[0], x.objectiveId);
        v.raidSeq = v.raidSeq || {};
        v.raidSeq[x.objectiveId] = Object.assign({}, v.raidSeq[x.objectiveId], { [k[0]]: x.no });
        said.push({ list: k[1], from: k[3] + from, to: k[3] + x.no });
      });
    });
    /* an experiment's code (EXP-004), in its own tree */
    const trees = (d) => { const out = []; Object.keys((d && d.etbTrees) || {}).forEach((o) => { const x = d.etbTrees[o]; if (!x) return; if (x.experiments) out.push([o + '|', x]); (x.trees || []).forEach((y) => { if (y) out.push([o + '|' + (y.tid || y.tree_id || ''), y]); }); }); return out; };
    const old = {};
    trees(b).forEach((x) => { old[x[0]] = x[1].experiments || {}; });
    const ours = {};
    trees(m).forEach((x) => { ours[x[0]] = x[1].experiments || {}; });
    trees(v).forEach((x) => {
      const ex = x[1].experiments || {}, mine = ours[x[0]] || {}, was = old[x[0]] || {}, codes = {};
      Object.keys(ex).forEach((id) => { if (ex[id] && ex[id].code) codes[ex[id].code] = (codes[ex[id].code] || 0) + 1; });
      Object.keys(ex).forEach((id) => { if (!mine[id] || was[id] || !ex[id].code || codes[ex[id].code] < 2) return; const to = MERGE.nextName(ex[id].code, codes); codes[ex[id].code]--; codes[to] = 1; ex[id].code = to; });
    });
    /* a plan version this page committed: the plan as it stands now */
    const seen = {};
    (b.planVersions || []).forEach((x) => { if (x) seen[x.id] = 1; });
    const mineV = {};
    (m.planVersions || []).forEach((x) => { if (x && !seen[x.id]) mineV[x.id] = 1; });
    (v.planVersions || []).forEach((x) => { if (x && mineV[x.id] && x.snapshot) x.snapshot = RD.capturePlanSnapshot(v, C.D.portfolio, x.objectiveId); });
  }
  function joinOrders(b, m, t, old) {
    const j = MERGE.join(b, m, t, old);
    if (!j.ok) return j;
    const r = ORD.merge(b, m, t, (x, y, z) => MERGE.three(x, y, z, old));
    return r.ok ? r : { ok: false, clashes: [{ path: [], why: 'both' }] };
  }
  /* stop(b, m) -> a step's own refusal, before the document's rules: what the broker turned down (WHO.undo). old: a delete taken back,
     into the place it had (kit/undo.js) */
  function merge(C, id, states, theirs, stop, old) {
    const kind = kindOf(id), said = [];
    const opt = kind === 'exec' ? { before: MERGE.versionsAfter, refuse: (b, m, t) => refuseExec(C, b, m, t), after: (v, b, m) => settleExec(C, v, b, m, said) }
      : kind === 'portfolio' ? { refuse: refusePlan } : kind === 'orders' ? { join: joinOrders } : {};
    opt.old = !!old;
    if (stop) { const own = opt.refuse; opt.refuse = (b, m, t) => stop(b, m) || (own ? own(b, m, t) : null); }
    const out = MERGE.rebase(states, theirs, opt);
    out.lost = out.lost.filter((x) => x.why !== 'same');
    out.numbers = said;
    out.base = states[0];
    out.mine = states[states.length - 1];
    return out;
  }

  /* ---- a closed objective (D-3, D-10, D-12) ---- */
  function objById(C, id) { return ((C.D.portfolio && C.D.portfolio.objectives) || []).find((o) => o && o.id === id) || null; }
  function endOf(C, objId) {
    const o = objById(C, objId), docs = C.D.docs || {};
    const doc = o ? docs['EXEC-' + o.divisionId] || docs['BIZ-' + o.divisionId] : null;
    return doc ? RD.objectiveEndState(doc.objectiveState, objId) : null;
  }
  /* the day an ended objective's records are read as of: the day its final score was recorded, so nothing on it runs later
     or gets older after that (December 22). An open one, or one with no final score: today */
  function asOf(C, r) { const t = C.D.today; return r && r.scoredDay != null ? Math.min(t, Math.max(r.scoredDay, r.endedDay != null ? r.endedDay : r.scoredDay)) : t; }
  /* the objectives that have ended now: { id: 1 }, kept with an editor as it opens (C.newSheet), so one ended while it is open is known */
  function endedNow(C) {
    const out = {}, docs = C.D.docs || {};
    Object.keys(docs).forEach((k) => ((docs[k] && docs[k].objectiveState) || []).forEach((r) => { if (r && r.objectiveId && RD.objectiveEndState(docs[k].objectiveState, r.objectiveId)) out[r.objectiveId] = 1; }));
    return out;
  }
  /* its owners, its division's lead, the CTO and the CEO: the rule for revising a locked plan (PLK.isLead) */
  function mayEnd(C, o) { return !!o && (C.canEditPlan() || (typeof PLK !== 'undefined' && PLK.isLead(C, o))); }
  function endedText(C, objId) {
    const o = objById(C, objId), r = endOf(C, objId) || {}, d = o ? ((C.D.portfolio && C.D.portfolio.divisions) || []).find((x) => x && x.id === o.divisionId) : null;
    const here = APP === 'exec' || APP === 'sales', where = here ? '' : ' in ' + (d && RD.divisionKind(d) === 'biz' ? 'Sales' : 'Execution');
    if (r.status === 'continued') return 'This objective closed with ' + F.q(r.quarter) + ', so nothing on it changes.' + (objById(C, r.to) ? ' What was left goes on in its ' + F.q(objById(C, r.to).quarter) + ' objective.' : '');
    return 'This objective ended' + (r.endedDay != null ? ' on ' + F.dayAuto(r.endedDay, C.D.today) : '') + '. ' + (mayEnd(C, o) ? 'Reopen it' + where + ' to change it.' : 'Its owners, its division’s lead, the CTO or the CEO can reopen it' + where + '.');
  }
  function refuse(C, objId) {
    if (!objId || !endOf(C, objId)) return false;
    const t = endedText(C, objId);
    if (C.sheet && C.sheet()) C.sheetErr(t); else C.toast(t, 'info');
    return true;
  }

  /* A closed objective's records never change (D-3, D-10). The pages don't offer it, and this is the net under them: before
     a save, whatever changed on an objective that was closed and still is goes back to what the broker has.
     list: [{ id, base: the document as last saved, JSON, steps: its unsaved versions since, JSON }] -> true when something was
     put back. One reopened, changed and ended again before a save (offline) keeps its changes: a step has it open */
  function hold(C, list) {
    let any = false;
    (list || []).forEach((x) => {
      const doc = docOf(C, x.id), now = RD.closedIn(doc), ids = Object.keys(now);
      if (!ids.length) return;
      let base = null;
      ids.forEach((o) => {
        base = base || JSON.parse(x.base);
        const was = RD.closedIn(base)[o];
        if (!was || was.status !== now[o].status || was.endedDay !== now[o].endedDay || (was.scoredDay != null && was.scoredDay !== now[o].scoredDay)) return;   // ended, or ended again, just now
        const bt = base.etbTrees && base.etbTrees[o], dt = doc.etbTrees && doc.etbTrees[o];
        if (bt && dt && bt.activeTid !== dt.activeTid) { if (dt.activeTid === undefined) delete bt.activeTid; else bt.activeTid = dt.activeTid; }   // which logic tree is open: a view, not a record
        if (same(RD.objectiveData(base, o), RD.objectiveData(doc, o)) || (x.steps || []).some((j) => !RD.closedIn(JSON.parse(j))[o])) return;
        RD.withObjectiveData(doc, base, o);
        any = true;
        try { console.warn('[calm] put back a change to the closed objective ' + o); } catch (e) { /* no console */ }
      });
    });
    if (any) C.D.version = (C.D.version || 0) + 1;
    return any;
  }

  /* ------------------------------------------------------------ the words */
  /* what a record in a list (or in a map, under its id) is called, and its own name: (record, document, C, id) */
  const nm = (r) => r.name || r.label || '';
  const ONE = {
    keyResults: ['key result', (r) => r.statement], kpis: ['target', (r, d, C) => kpiName(C, r, d)], kpiUpdates: ['reading', (r, d, C) => { const k = (d.kpis || []).find((x) => x && x.id === r.kpiId); return k ? kpiName(C, k, d) : ''; }],
    stageGateSets: ['workstream', nm], stageGates: ['stage-gate', nm], tasks: ['task', nm],
    stageGateEdges: ['dependency', (r, d, C) => ends(C, d, r.fromGate, r.toGate)], objectiveEdges: ['dependency', (r, d, C) => ends(C, d, r.fromObj, r.toObj)], milestoneEdges: ['dependency', (r, d, C) => ends(C, d, r.fromMs, r.toMs)],
    boards: ['Kanban board', nm], tiles: ['Kanban tile', nm], columns: ['column', nm], swimlanes: ['swimlane', nm],
    risks: ['problem', (r) => r.problem], modes: ['failure mode', (r) => r.mode], effects: ['effect', (r) => r.effect], causes: ['cause', (r) => r.cause], knowns: ['known', (r) => r.text],
    experiments: ['experiment', (r) => r.name || r.hypothesis || r.code], key_reads: ['key read', nm], possible_results: ['result', nm], criteria: ['criterion', () => ''], accomplishments: ['accomplishment', nm], trees: ['logic tree', (r) => r.name || r.title],
    assumptions: ['assumption', (r) => r.text], issues: ['issue', (r) => r.title], dependencies: ['dependency', (r) => r.what], steps: ['step', nm], subKrs: ['sub-key result', nm],
    planVersions: ['plan version', (r) => 'v' + r.v], catchupPlans: ['revised plan', () => ''], objectiveState: ['objective', (r, d, C) => objName(C, r.objectiveId)],
    objectives: ['objective', (r) => r.statement], initiatives: ['initiative', nm], milestones: ['milestone', nm], milestoneState: ['milestone', (r, d, C) => plain(idName(C, d, r.milestoneId))], actions: ['action', (r) => r.item],
    divisions: ['division', nm], units: ['unit', nm], products: ['product', nm], models: ['model', nm], composition: ['model it is built from', (r, d, C) => plain(idName(C, d, r.child))],
    modelSpec: ['model', (r, d, C, id) => plain(idName(C, d, id))], processes: ['order process', nm], pay: ['payment milestone', () => ''],
    portal: ['samples from the portal', (r, d, C, id) => objName(C, id)],
    orders: ['order', (r) => (typeof ORD !== 'undefined' && ORD.label ? ORD.label(r) : r.ref || '')], customers: ['customer', nm],
    lines: ['line', (r, d, C) => (r.lineId ? '' : typeof ORD !== 'undefined' && ORD.lineName ? ORD.lineName(C.D.portfolio, r) : r.desc || '')], shipments: ['shipment of', (r, d, C) => F.dayAuto(r.on, C.D.today)], invoices: ['invoice', (r) => r.number], payments: ['payment of', (r, d, C) => F.dayAuto(r.on, C.D.today)], files: ['file', nm], requirements: ['requirement', nm]
  };
  /* in a specification document: its own words */
  const SPEC = { keyResults: 'specification', stageGates: 'component', kpis: 'metric' };
  /* a part, told with what it is a part of: "PO-1041, step “Built and tested”" */
  const PART = { steps: 1, subKrs: 1, key_reads: 1, possible_results: 1, criteria: 1, accomplishments: 1, actions: 1, pay: 1, lines: 1, shipments: 1, invoices: 1, payments: 1, files: 1, requirements: 1 };
  /* maps of records under their ids, and settings kept outside any record */
  const MAPS = /^(orders|processes|modelSpec|portal|numbering\.customers)\.[^.]+$|\.experiments\.[^.]+$/;
  const TOP = { planLock: 'Plan locks', okrLinks: 'Layered OKRs', tracking: 'Order tracking', numbering: 'PO numbers' };
  /* a field, by its list where that matters: 'list.field' */
  const LABEL = {
    statement: 'statement', progress: 'progress', trackingType: 'tracking type', name: 'name', target: 'target', direction: 'direction', unit: 'unit', targetType: 'target type', readCount: 'read count', statistic: 'statistic', value: 'value', sources: 'what it reads', linkParent: 'link', linkType: 'link', linkPriority: 'link priority', linkSpec: 'link',
    plannedDate: 'planned date', actualDate: 'passed date', overrideJustification: 'reason it was passed', intention: 'intention', gate_id: 'gate ID', setId: 'workstream', status: 'status', chained: 'order of its gates', lagDays: 'lag', locked: 'commitment', baselineDate: 'committed date',
    plannedStart: 'planned start', plannedEnd: 'planned end', actualStart: 'start date', actualEnd: 'finish date', percentComplete: 'percent complete', completion: 'percent complete', weight: 'weight', due: 'due date', creditMode: 'credit', orderWeight: 'step weights', enactedDay: 'date', newDate: 'new date',
    lane: 'swimlane', col: 'column', startDate: 'start date', enteredCol: 'date in this column', gatePassed: 'date it left a column', assignee: 'assignee', maxDaysPerCol: 'days per column', deadline: 'deadline',
    problem: 'wording', mode: 'wording', effect: 'wording', cause: 'wording', severity: 'severity', occurrence: 'occurrence', detection: 'detection', mitigation: 'mitigation', gateId: 'stage-gate', toggle: 'what is varied', samples: 'samples', values: 'result', key_read_readings: 'reading', key_read_values: 'result',
    text: 'wording', title: 'title', detail: 'detail', what: 'wording', owner: 'owner', owners: 'owners', checkBy: 'check-by date', neededBy: 'needed-by date', how: 'check', outcome: 'outcome', priority: 'priority', next: 'next step', note: 'note', notes: 'notes', resolution: 'resolution', rides: 'what rides on it', raised: 'date raised', raisedBy: 'who raised it',
    decided: 'date decided', decidedBy: 'who decided it', resolvedOn: 'date resolved', blocks: 'what it blocks', promised: 'promised date',
    quarter: 'quarter', desc: 'description', initiativeId: 'initiative', divisionId: 'division', productId: 'product', modelId: 'model', unitId: 'unit', parent: 'objective above it', parentId: 'initiative above it', milestoneIds: 'milestones', alsoIn: 'other initiatives', completedDate: 'completed date', partner: 'partner', external: 'external partner',
    trl: 'TRL', mrl: 'MRL', kind: 'kind', code: 'code', orderProcessId: 'order process', application: 'application', maturity: 'maturity', delivers: 'orders it delivers', takes: 'orders it takes', productIds: 'products it takes orders for',
    project: 'report', author: 'report', version: 'report', demonstrated: 'report', findings: 'report', milestoneReport: 'report', item: 'wording',
    hypothesis: 'hypothesis', test: 'test', planned_date: 'planned date', completed_date: 'completed date', actual_outcome: 'outcome', hypothesis_verdict: 'verdict', conclusion: 'conclusion', verdict: 'verdict', critical_value: 'target', critical_value_hi: 'high end', result_id: 'outcome', terminal: 'what comes next', next_experiment_ids: 'what comes next', overrides: 'link to its source',
    customer: 'customer', customerPo: 'customer PO', receivedOn: 'received date', shipBy: 'ship-by date', firmness: 'how firm the date is', terms: 'payment terms', processId: 'process', salesObjectiveId: 'Sales objective', deliveringObjectiveId: 'delivering objective', contact: 'contact', shipAddr: 'ship-to address', shipCountry: 'country', customerReqs: 'customer requirements',
    agreement: 'answer', approval: 'approval', acceptance: 'delivery', invoice: 'invoice', cancelled: 'cancellation', sentBack: 'note to technical', qty: 'quantity', unitPrice: 'unit price', made: 'what was made', count: 'number made', names: 'serial numbers', dims: 'measured sizes', dimsText: 'measured sizes', proc: 'process values', spec: 'spec',
    finishedOn: 'finished date', doneOn: 'done date', expectedOn: 'expected date', skipped: 'skipped', team: 'team', approver: 'approver', carries: 'where the targets go', doneLabel: 'wording', share: 'share', shipOn: 'agreed ship date', reasons: 'reasons', deviations: 'deviations', carrier: 'carrier', tracking: 'tracking number', exporterRef: 'exporter reference',
    'portal.on': 'following the portal', 'portal.mode': 'way to get KPI values', 'portal.people': 'choice of whose samples count', 'portal.build': 'cell build', 'portal.left': 'samples left out', 'portal.pin': 'pinned sample', ownSamples: 'choice of samples', passedBy: 'samples that passed it',
    'kpis.follow': 'portal value', 'follow.a': 'portal value', 'follow.key': 'portal value', 'follow.cond': 'test conditions', 'follow.step': 'step', 'follow.way': 'way of reading', 'follow.stat': 'statistic', 'follow.n': 'number of samples', 'follow.of': 'choice of samples', 'follow.picks': 'picked samples',
    number: 'number', amount: 'amount', dueOn: 'due date', on: 'date', ref: 'reference', criterion: 'criterion', nominal: 'nominal value', tol: 'tolerance', layout: 'gates', days: 'days before it locks',
    build: 'production notes', tapes: 'production notes', units: 'production notes', 'pay.at': 'when it’s due', 'due.from': 'due date', 'due.n': 'due date', 'due.unit': 'due date', 'due.terms': 'due date',
    'from.kind': 'what it came from', 'from.rid': 'what it came from', 'from.cid': 'what it came from', 'from.aid': 'what it came from', 'from.did': 'what it came from', 'follow.kind': 'what followed it', 'follow.id': 'what followed it',
    'src.kind': 'what it depends on', 'src.id': 'what it depends on', 'src.name': 'who it comes from', 'src.promised': 'promised date', 'customers.code': 'code', 'planLock.on': 'locking', 'milestoneReport.locked': 'report', 'composition.parent': 'model it goes in', 'composition.child': 'component', 'milestoneState.day': 'date', ctype: 'type', refModel: 'what it refers to', refProduct: 'what it refers to', refKr: 'what it refers to', 'kpis.gates': 'what it gates', source_kpi_gid: 'linked KPI', 'accomplishments.gate_id': 'stage-gate', 'agreement.customer': 'customer’s reply', 'approver.kind': 'approver', done: 'what completes it', skipCatalog: 'when it’s skipped', url: 'link',
    'acceptance.on': 'delivery date', 'acceptance.name': 'who received it', 'invoice.on': 'invoice date', 'invoice.number': 'invoice number', 'invoice.amount': 'invoice amount', 'agreement.on': 'date of the answer', 'agreement.note': 'note on the answer',
    'requirements.count': 'count', 'requirements.on': 'what it’s checked on', per: 'how often', shipped: 'when it ships', files: 'files', requirements: 'requirements', lines: 'lines', shipments: 'shipments', payments: 'payments', invoices: 'invoices'
  };
  const PLURAL = { left: 1, picks: 1, passedBy: 1, notes: 1, owners: 1, milestoneIds: 1, terms: 1, reasons: 1, deviations: 1, names: 1, samples: 1, customerReqs: 1, dims: 1, proc: 1, sources: 1, alsoIn: 1 };
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const DAYS = {};
  'plannedDate actualDate baselineDate plannedStart plannedEnd actualStart actualEnd completedDate checkBy neededBy raised decided resolvedOn endedDay enactedDay newDate promised day shipBy receivedOn finishedOn doneOn expectedOn shipOn dueOn on decideBy'.split(' ').forEach((k) => { DAYS[k] = 1; });
  const PCT = { progress: 1, completion: 1, percentComplete: 1, share: 1 };
  const WHO = { people: 1, owner: 1, owners: 1, assignee: 1, decidedBy: 1, raisedBy: 1 };
  /* fields that hold another record's id, shown by its name */
  const IDS = {};
  'objectiveId hostId kpiId linkParent linkSpec gateId setId initiativeId divisionId productId modelId unitId milestoneId milestoneIds alsoIn parentId fromGate toGate fromObj toObj fromMs toMs refModel refProduct refKr sources gates blocks productIds processId orderProcessId salesObjectiveId deliveringObjectiveId child parent source_kpi_gid accomplishments.gate_id'.split(' ').forEach((k) => { IDS[k] = 1; });
  /* what the pages call a coded value */
  const WORDS = {
    direction: { up: 'at least', down: 'at most', range: 'between', '>=': 'at least', '<=': 'at most' }, trackingType: { percentage: '% completion', kpi: 'KPI-based', milestone: 'milestone steps', subkr: 'sub-key results' },
    targetType: { binary: 'pass or fail' }, statistic: { stddev: 'standard deviation', cv: 'coefficient of variation' }, priority: { med: 'medium' }, firmness: { need: 'a need date', want: 'a want date', asap: 'as soon as possible' },
    'portal.mode': { one: 'one sample', best: 'best of each', stat: 'statistics' }, 'follow.way': { best: 'its best sample', stat: 'a statistic' }, 'follow.of': { new: 'the newest', all: 'every sample', pick: 'picked by hand' }, 'follow.step': { best: 'the best step', last: 'the last step' },
    creditMode: { partial: 'partial', binary: 'on completion' }, kind: { rd: 'R&D', biz: 'business', bymodel: 'varies by model', ccm: 'CCM', uccm: 'UCCM', mea: 'MEA' }, status: { check: 'to check', wrong: 'proved wrong', progress: 'in progress' }
  };
  /* given whole, by someone at a moment */
  const ACT = { agreement: 1, approval: 1, acceptance: 1, invoice: 1, cancelled: 1, sentBack: 1 };
  const SWITCH = { 'portal.on': ['on', 'off'], ownSamples: ['each target its own', 'the same for all'], chained: ['one after another', 'side by side'], locked: ['committed', 'not committed'], 'milestoneReport.locked': ['locked', 'open'], external: ['external', 'our own'] };
  /* never told: who and when (it goes with what they did), counters, and what the page works out or arranges */
  const QUIET = {};
  ('at by via timestamp doneAt doneBy changedAt changedBy madeAt madeBy createdAt createdBy savedAt savedBy targetsAt underAt onAt recorded_by recorded_date modified_date created_date schema schema_version completionMethod rangeSpec isDefiner groupId order no v seq sn seeded activeTid log history audit_log ' +
    'kpiUpdates.src kpiUpdates.batch columns.gate_id hostType snapshot root_experiment_id project_id terminal_types noteFrom orderStepId orderPart orderReqId pastAgreements pickedBy pickedAt wasFollow openSince').split(' ').forEach((k) => { QUIET[k] = 1; });
  const COUNTERS = /^(raidSeq|chainGatesByDate|commitState|planLockLog|planVersions|seq|seeded|v)\b|^numbering\.(customers\.[^.]+\.(sn|next|first|name)|serials)/;
  /* what goes back with a value: { field: the field it belongs to } */
  const WITH = { completionMethod: 'actualDate', status: 'actualDate', passedBy: 'actualDate', doneAt: 'doneOn', doneBy: 'doneOn', via: 'doneOn', enteredCol: 'col', gatePassed: 'col', rangeSpec: 'target' };

  function plain(t) { return String(t || '').replace(/^“|”$/g, ''); }
  function quoted(t, n) { return '“' + clip(t, n || 60) + '”'; }
  function kpiName(C, k, d) {
    if (!k) return '';
    if (k.name || k.localName) return k.localName || k.name;
    try { return RD.kpiName(k, (d.kpis || []).concat((C.D.portfolio && C.D.portfolio.kpis) || [])) || ''; } catch (e) { return ''; }
  }
  /* a record's name by its id, wherever the suite keeps it: “Durability”, PO-1043; '' when it isn't found */
  const BY = [['objectives', 'id'], ['initiatives', 'id'], ['milestones', 'id'], ['products', 'id'], ['models', 'id'], ['divisions', 'id'], ['units', 'id'], ['keyResults', 'id'], ['stageGates', 'id'], ['stageGateSets', 'id'], ['tasks', 'id'], ['kpis', 'id'], ['boards', 'id'], ['risks', 'rid'], ['assumptions', 'aid'], ['issues', 'iid'], ['dependencies', 'did']];
  function idName(C, doc, id) {
    const D = C.D, all = [doc, D.portfolio].concat(Object.keys(D.docs || {}).map((k) => D.docs[k]), Object.keys(D.spec || {}).map((k) => D.spec[k])).filter(Boolean);
    for (let i = 0; i < all.length; i++) for (let j = 0; j < BY.length; j++) {
      const l = all[i][BY[j][0]], r = Array.isArray(l) ? l.find((x) => x && x[BY[j][1]] === id) : null;
      if (r) { let t = ''; try { t = ONE[BY[j][0]][1](r, all[i], C) || ''; } catch (e) { t = ''; } return t ? quoted(t) : ''; }
    }
    const od = D.orders || {}, p = (od.processes || {})[id], o = (od.orders || {})[id];
    return p ? quoted(p.name) : o ? ONE.orders[1](o) : '';
  }
  function ends(C, d, a, z) { const x = idName(C, d, a), y = idName(C, d, z); return x && y ? plain(x) + ' before ' + plain(y) : ''; }
  /* the records along a path, outermost first: [{ list, rec, path, id }] */
  function chain(doc, path) {
    const out = [];
    for (let i = 0; i < path.length; i++) {
      const s = path[i], p = path.slice(0, i + 1);
      if (typeof s === 'object') out.push({ list: String(path[i - 1] || ''), rec: MERGE.get(doc, p), path: p, id: s.v });
      else if (i > 0 && MAPS.test(MERGE.pathText(p))) { const r = MERGE.get(doc, p); if (r && typeof r === 'object') out.push({ list: String(path[i - 1]), rec: r, path: p, id: s }); }
    }
    return out;
  }
  function isSpec(doc) { return !!doc && !!doc.modelSpec; }
  function krTag(doc, kr) {
    if (isSpec(doc)) return 'S' + ((doc.keyResults || []).filter((r) => r && r.objectiveId === kr.objectiveId).indexOf(kr) + 1);
    let m = 0, tag = '';
    (doc.keyResults || []).filter((r) => r && r.objectiveId === kr.objectiveId).forEach((r, i) => { const t = r.trackingType === 'milestone' ? 'KR-M' + (++m) : 'KR' + (i + 1); if (r.id === kr.id) tag = t; });
    return tag;
  }
  function tagOf(doc, list, r) {
    if (list === 'keyResults') return krTag(doc, r);
    if (list === 'orders') return ONE.orders[1](r);
    const k = RAID_KINDS.find((x) => x[1] === list);
    return k && r.no != null ? k[3] + r.no : '';
  }
  function objOf(doc, path) {
    const r = chain(doc, path)[0];
    if (!r || !r.rec) return (path[0] === 'etbTrees' || path[0] === 'portal') && typeof path[1] === 'string' ? path[1] : '';
    if (r.list === 'portal') return String(r.id);
    if (r.list === 'objectives') return r.rec.id;
    if (r.rec.objectiveId) return r.rec.objectiveId;
    if (path[0] === 'etbTrees') return String(path[1]);      // a tree, or an experiment in one
    if (r.list === 'kpiUpdates') { const k = (doc.kpis || []).find((x) => x && x.id === r.rec.kpiId); return (k && k.objectiveId) || ''; }
    return '';
  }
  function objName(C, objId) { const o = ((C.D.portfolio && C.D.portfolio.objectives) || []).find((x) => x && x.id === objId); return o ? o.statement || o.id : ''; }
  /* “ in <objective>” when it isn't the one on screen (in Product spec, the model) */
  function inObj(C, doc, path) {
    const o = objOf(doc, path), here = C.ctx && (isSpec(doc) ? C.ctx.modelId : C.ctx.objId);
    if (!o || !here || o === here || path[0] === 'objectives' || path[0] === 'objectiveState') return '';
    const t = isSpec(doc) ? plain(idName(C, doc, o)) : objName(C, o);
    return t ? ' in ' + quoted(t) : '';
  }
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function oneOf(doc, list) { return (isSpec(doc) && SPEC[list]) || (ONE[list] || [String(list).replace(/s$/, '').replace(/_/g, ' ')])[0]; }
  /* a record by its name: { one, name, tag, list } ('' when it has none) */
  function named(C, doc, path) {
    const c = chain(doc, path), x = c[c.length - 1];
    if (!x || !x.rec) return { one: 'item', name: '', tag: '', list: '' };
    const w = ONE[x.list] || ['', (r) => r.name || r.statement || r.title || ''];
    let t = '';
    try { t = w[1](x.rec, doc, C, x.id) || ''; } catch (e) { t = ''; }
    return { one: oneOf(doc, x.list), name: String(t), tag: tagOf(doc, x.list, x.rec), list: x.list, rec: x.rec };
  }
  /* where something is, in one line: KR2, “Durability screen, 500 h”, PO-1041, step “Built and tested” */
  function whereOf(C, doc, path) {
    const c = chain(doc, path), parts = [];
    for (let i = c.length - 1; i >= 0; i--) {
      const w = named(C, doc, c[i].path), t = w.tag || (w.name ? quoted(w.name, 70) : '');
      const part = PART[w.list] && i > 0;
      const of = / of$/.test(w.one);   // told by its day: “shipment of Oct 2”
      parts.unshift(t ? (part ? w.one + ' ' : '') + (of ? w.name : t) : w.one.replace(/ of$/, ''));
      if (t && !part) break;
    }
    return parts.length ? F.cap(parts.join(', ')) + inObj(C, doc, path) : TOP[path[0]] || (path[0] === 'etbTrees' ? 'The logic trees' + inObj(C, doc, path) : 'A setting');
  }
  /* the innermost record a path is in, as text: what a value belongs to, and what goes back with it */
  function holderOf(doc, path) { const c = chain(doc, path); return c.length ? c[c.length - 1].path : []; }
  /* is a change one nobody needs told: a stamp, a counter, an order's act given twice the same way? */
  function quiet(doc, x) {
    if (COUNTERS.test(MERGE.pathText(x.path))) return true;
    const c = chain(doc, x.path), r = c[c.length - 1], from = r ? r.path.length : 0;
    /* what an objective's rule on the Analysis Portal works out: a sample's reading, how a KPI that follows is taken */
    if (r && r.rec && ((r.list === 'kpiUpdates' && (/^UPD-PORT-/.test(String(r.rec.id)) || (r.rec.src && r.rec.src.follow))) || (r.list === 'kpis' && r.rec.follow && /^(targetType|statistic|readCount)$/.test(String(x.path[from]))))) return true;
    for (let i = from; i < x.path.length; i++) { const f = x.path[i], key = (i > from ? x.path[i - 1] : r ? r.list : '') + '.' + f; if ((QUIET[f] && !LABEL[key]) || QUIET[key]) return true; }
    if (!ACT[x.path[x.path.length - 1]] || !x.mine || !x.theirs || typeof x.mine !== 'object') return false;
    const bare = (v) => { const o = Object.assign({}, v); delete o.at; delete o.by; delete o.on; return o; };
    return same(bare(x.mine), bare(x.theirs));
  }
  /* what to tell of the values this page's took the place of, each with what goes back with it */
  function toTell(doc, list) {
    const at = (x) => MERGE.pathText(holderOf(doc, x.path)), top = (x) => x.path[holderOf(doc, x.path).length], partner = (x, l) => l.find((y) => y !== x && WITH[top(x)] === top(y) && at(y) === at(x));
    const out = list.filter((x) => !partner(x, list) && !quiet(doc, x)).map((x) => Object.assign({}, x, { also: [] }));
    list.forEach((x) => { const y = partner(x, out); if (y) y.also.push(x); });
    return out;
  }
  function people(v) { return F.list([].concat(v || []).filter(Boolean).map((e) => (/@/.test(String(e)) ? F.name(e) : String(e)))); }
  /* an order's acts, in a few words */
  function actText(C, f, v) {
    const by = v.by ? ' by ' + people(v.by) : '', on = v.on != null ? ' on ' + F.dayAuto(v.on, C.D.today) : '';
    if (f === 'agreement') return ({ agree: 'agreed', deviate: 'agreed with deviations', pushback: 'pushed back' }[v.answer] || 'answered') + by + (v.answer !== 'pushback' && v.shipOn != null ? ', shipping ' + F.dayAuto(v.shipOn, C.D.today) : '') + (v.answer === 'pushback' && v.reasons ? ', ' + quoted(v.reasons, 80) : '');
    if (f === 'approval') return (v.state === 'approved' ? 'approved' : v.state === 'waiting' ? 'waiting' : 'sent back') + by + on;
    if (f === 'acceptance') return (v.verdict === 'rejects' ? 'rejected' : 'accepted') + on + (v.name ? ' by ' + v.name : '');
    if (f === 'invoice') return [v.number ? '#' + String(v.number).replace(/^#/, '') : 'invoiced', isFinite(v.amount) && typeof ORD !== 'undefined' && ORD.money ? ORD.money(v.amount) : ''].filter(Boolean).join(', ');
    if (f === 'cancelled') return 'cancelled' + on + (v.reason ? ', ' + quoted(v.reason, 80) : '');
    if (f === 'sentBack') return quoted(v.note, 80);
    return null;
  }
  /* a KPI's unit: its own, or that of the one it is linked to, there or on the page */
  function unitIn(C, k, doc) {
    if (!k || k.unit || k.linkParent == null) return (k && k.unit) || '';
    try { return RD.kpiUnit(k, [].concat((doc && doc.kpis) || [], ...Object.keys(C.D.docs || {}).map((n) => (C.D.docs[n] || {}).kpis || []), (C.D.portfolio || {}).kpis || []).filter(Boolean)) || ''; } catch (e) { return ''; }
  }
  /* a value as the page would show it; '' when it's empty; null when it has no short form */
  function valueText(C, field, v, holder, doc, key) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (WHO[field]) return people(v);
    if (IDS[field] || IDS[key]) {
      const l = (Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' ? idName(C, doc, x) : ''));
      return l.every(Boolean) && l.length <= 3 ? F.list(l) : null;
    }
    if (key === 'kpis.follow' && v && v.key) return RD.portal.whatText(v) + ', ' + RD.portal.howText(v, holder && holder.hostType === 'stageGate');
    if (typeof v === 'object' && !Array.isArray(v)) { const t = actText(C, field, v); if (t) return t; }
    if (Array.isArray(v)) { const t = v.every((x) => typeof x === 'string' || typeof x === 'number') ? F.list(v.map(String)) : ''; return t && t.length <= 90 ? quoted(t, 90) : null; }
    if (typeof v === 'string' && ISO.test(v)) return F.dayAuto(F.fromIso(v), C.D.today);
    if (DAYS[field] && typeof v === 'number') return F.dayAuto(v, C.D.today);
    if (field === 'target' && holder && holder.iid && isFinite(v)) return F.dayAuto(Number(v), C.D.today);
    if (PCT[field] && isFinite(v)) return Math.round(Number(v)) + '%';
    if (field === 'quarter') return F.q(v);
    if (field === 'terms' && typeof v === 'number') return 'Net ' + v;
    if ((field === 'unitPrice' || field === 'amount') && isFinite(v) && typeof ORD !== 'undefined' && ORD.money) return ORD.money(Number(v));
    if (field === 'target' && typeof v === 'object') { const u = unitIn(C, holder, doc); return F.n(v.lo) + '–' + F.n(v.hi) + (u ? ' ' + u : ''); }
    if ((field === 'target' || field === 'value' || field === 'qty' || field === 'critical_value') && isFinite(v)) return F.u(Number(v), holder && (unitIn(C, holder, doc) || (holder.kpiId && unitIn(C, ((doc || {}).kpis || []).find((k) => k && k.id === holder.kpiId), doc)) || undefined));
    if (field === 'col' || field === 'lane') return null;
    if (typeof v === 'boolean') { const w = SWITCH[key] || SWITCH[field]; return w ? w[v ? 0 : 1] : v ? 'on' : 'off'; }
    if (typeof v === 'number') return F.n(v);
    if (typeof v !== 'string') return null;
    if (v.trim() !== '' && isFinite(v)) return v;
    const w = (WORDS[key] && WORDS[key][v]) || (WORDS[field] && WORDS[field][v]);
    return w ? w : /^[a-z][a-z_-]*$/.test(v) && v.length < 24 && !/^(statement|name|text|note|notes|unit|desc|title|detail)$/.test(field) ? v.replace(/[_-]/g, ' ') : quoted(v, 90);
  }
  /* a tile's swimlane and column by name */
  function placeText(doc, path, field, v) {
    const c = chain(doc, path), b = c.find((x) => x.list === 'boards');
    if (!b || !b.rec || v == null) return v == null ? 'the backlog' : null;
    const r = ((field === 'col' ? b.rec.columns : b.rec.swimlanes) || []).find((x) => x && x.id === v);
    return r ? quoted(r.name, 40) : null;
  }
  /* the field a path is about: the innermost named one inside its record; { f, label, key: the name it went by } */
  function fieldOf(doc, path) {
    const c = chain(doc, path), x = c[c.length - 1], from = x ? x.path.length : 0;
    for (let i = path.length - 1; i >= from; i--) {
      const f = path[i];
      if (typeof f !== 'string') continue;
      const key = (i > from ? path[i - 1] : x ? x.list : path[0]) + '.' + f, label = LABEL[key] || LABEL[f];
      if (label) return { f: f, label: label, key: LABEL[key] ? key : f };
    }
    return { f: '', label: '', key: '' };
  }
  function textOf(C, doc, path, v) {
    const f = path[path.length - 1];
    if (typeof f !== 'string') return null;
    const holder = MERGE.get(doc, path.slice(0, -1));
    return f === 'col' || f === 'lane' ? placeText(doc, path, f, v) : valueText(C, f, v, holder && typeof holder === 'object' ? holder : null, doc, fieldOf(doc, path).key);
  }

  /* ---- a value this page's took the place of ---- */
  function replacedLine(C, id, doc, x) {
    const fd = fieldOf(doc, x.path), lb = fd.label, act = !!ACT[fd.f];
    const a = textOf(C, doc, x.path, x.mine), b = textOf(C, doc, x.path, x.theirs);
    const long = (t) => act || (t != null && t.charAt(0) === '“'), stop = b && /[.?!…]”$/.test(b) ? '' : '.';
    let text, label = 'Put theirs back';
    if (a === '' && b) { text = act ? 'You took it back. Theirs was: ' + b + stop : 'You cleared it. They had set it to ' + b + stop; label = !act && b.length <= 14 ? 'Put ' + b + ' back' : label; }
    else if (b === '' && a) { text = (long(a) ? 'Yours went in. ' : 'Your ' + a + ' went in. ') + (act ? 'They had taken it back.' : 'They had cleared it.'); label = act ? 'Take it back' : 'Clear it'; }
    else if (a && b && !long(a) && !long(b)) { text = 'Your ' + a + ' replaced their ' + b + '.'; label = b.length <= 14 ? 'Put ' + b + ' back' : label; }
    else if (b) text = 'Yours replaced theirs: ' + b + stop;
    else text = 'Yours replaced theirs.';
    return { where: whereOf(C, doc, x.path) + (lb ? ', ' + lb : ''), text: text, label: label, fn: () => putBack(C, id, x, lb, act ? '' : b) };
  }
  /* does the lock of the plan that path is in cover what `make` does to its document? */
  function locks(C, id, path, make) {
    if (kindOf(id) !== 'exec' || typeof PLK === 'undefined') return false;
    const doc = docOf(C, id), o = objOf(doc, path) || (path[1] && MERGE.get(doc, path) === undefined ? objOf(make(MERGE.clone(doc)), path) : '');
    return !!o && PLK.lockedObj(C, o) && !same(planOf(C, doc, o), planOf(C, make(MERGE.clone(doc)), o));
  }
  /* a change from a message's button, on an objective that may not be the one on screen: refused, saying why, once the
     objective has ended, or when the plan has locked since and `make` changes what the lock covers. true when refused */
  function stopped(C, id, path, make) {
    if (kindOf(id) !== 'exec') return false;
    const o = objOf(docOf(C, id), path);
    if (!o) return false;
    if (refuse(C, o)) return true;
    return locks(C, id, path, make) && PLK.refuse(C, o, /^portal\b|\.follow\b|\.ownSamples$/.test(MERGE.pathText(path)) ? 'samples' : /^(stageGate|chainGates)/.test(MERGE.pathText(path)) ? 'gates' : 'okr');
  }
  function putBack(C, id, x, lb, b) {
    let ok = false;
    const put = (doc) => { ok = MERGE.put(doc, x.path, x.theirs); if (ok) (x.also || []).forEach((y) => MERGE.put(doc, y.path, y.theirs)); return doc; };
    if (stopped(C, id, x.path, put) || !C.guard()) return false;
    ok = false;
    C.mutate(() => { put(docOf(C, id)); return ok; }, { anyway: true });
    if (!ok) return 'What it was on isn’t there any more.';
    return b && b.length <= 40 ? F.cap(lb || 'it') + ' is back to ' + b + '.' : 'Theirs is back.';
  }

  /* ---- a step that didn't go in ---- */
  /* the record a delete was about, not what went with it: a key result, not its targets */
  function headOf(b, gone, path) {
    let cur = path;
    for (let n = 0; n < 6; n++) {
      const r = MERGE.get(b, cur);
      let up = null;
      if (r && typeof r === 'object') Object.keys(r).forEach((k) => { if (!up && k !== 'id' && typeof r[k] === 'string' && gone[r[k]] && MERGE.pathText(gone[r[k]]) !== MERGE.pathText(cur)) up = gone[r[k]]; });
      if (!up) return cur;
      cur = up;
    }
    return cur;
  }
  /* records that keep copies of others: a plan version's snapshot, a deleted plan's document, an objective's final score. The
     ids in a copy aren't the record's own, so what they name is told by itself, not as part of the version (December 22) */
  const COPIES = { planVersions: 1, planLockLog: 1, objectiveState: 1 };
  function goneIn(a, z) {
    const out = {};
    MERGE.diff(a, z).forEach((c) => { if (c.op !== 'del' || typeof c.path[c.path.length - 1] !== 'object') return; Object.keys(MERGE.idsIn(COPIES[c.path[0]] ? { id: c.from && c.from.id } : c.from)).forEach((id) => { out[id] = out[id] || c.path; }); });
    return out;
  }
  /* a step's own changes, without what the page wrote along with them */
  function changesOf(b, m) { return MERGE.diff(b, m).filter((c) => c.op !== 'order' && !quiet(MERGE.get(m, c.path) === undefined ? b : m, c)); }
  /* "Your new target, 0.8%, wasn't saved." */
  function mineText(C, b, m) {
    const d = changesOf(b, m);
    if (!d.length) return 'Your change wasn’t saved.';
    const rank = (c) => (c.op === 'set' || typeof c.path[c.path.length - 1] === 'string' ? (fieldOf(m, c.path).label && !/^(enteredCol|gatePassed|status)$/.test(fieldOf(m, c.path).f) ? 0 : 2) : 1);
    const c = d.slice().sort((p, q) => rank(p) - rank(q))[0], last = c.path[c.path.length - 1];
    if (typeof last === 'object') {
      const w = named(C, c.op === 'del' ? b : m, c.path), it = w.name ? quoted(w.name) : '';
      return c.op === 'del' ? 'Your delete of ' + (it || 'the ' + w.one) + ' wasn’t saved.' : 'Your new ' + w.one + (it ? ', ' + it + ',' : '') + ' wasn’t saved.';
    }
    const fd = fieldOf(m, c.path), v = c.op === 'del' ? '' : textOf(C, m, c.path, c.to), not = PLURAL[fd.f] ? ' weren’t saved.' : ' wasn’t saved.';
    if (!fd.label) return 'Your change to it wasn’t saved.';
    return v ? 'Your new ' + fd.label + ', ' + v + ',' + not : 'Your change to its ' + fd.label + ' wasn’t saved.';
  }
  function firstPath(b, m) { const d = changesOf(b, m); return d.length ? d[0].path : []; }
  /* a changed record's own name; a target or a reading goes by what it is on */
  function subject(C, doc, path) {
    const c = chain(doc, path), x = c[0];
    if (!x || !x.rec) return named(C, doc, path);
    if (x.list === 'kpis' && x.rec.hostId) {
      const list = { keyResult: 'keyResults', stageGate: 'stageGates', task: 'tasks', milestone: 'milestones', initiative: 'initiatives', objective: 'objectives' }[x.rec.hostType];
      const h = list && (doc[list] || []).find((y) => y && y.id === x.rec.hostId);
      if (h) return named(C, doc, [list, { k: 'id', v: h.id }]);
    }
    if (x.list === 'kpiUpdates') { const k = (doc.kpis || []).find((y) => y && y.id === x.rec.kpiId); if (k) return subject(C, doc, ['kpis', { k: 'id', v: k.id }]); }
    return named(C, doc, path);
  }
  /* is a step a lock kept out about the stage-gates (Revise plan) or the key results (Revise OKR)? */
  function aboutGates(C, x) {
    const p = firstPath(x.before, x.after), w = p.length ? subject(C, MERGE.get(x.after, p) !== undefined ? x.after : x.before, p) : {};
    return /^(stageGate|chainGates)/.test(MERGE.pathText(p)) || w.list === 'stageGates';
  }
  /* is it about what the objective takes from the Analysis Portal, and how it is read (the Samples tab)? */
  function aboutSamples(x) { return MERGE.diff(x.before, x.after).some((c) => /^portal\b|\.follow\b|\.ownSamples$/.test(MERGE.pathText(c.path))); }
  function lostLine(C, id, x, all) {
    const b = x.before, m = x.after, t = x.there;
    if (x.why === 'closed' || x.why === 'locked') {
      /* by the name it has now: the one this page gave it, if any, is what wasn't saved */
      const p = firstPath(b, m), there = p.length ? chain(t, p)[0] : null, w = p.length ? subject(C, there && there.rec ? t : MERGE.get(m, p) !== undefined ? m : b, p) : { name: '' }, o = (x.note && x.note.obj) || '';
      const base = { where: w.name || objName(C, o) || 'Your change', k: x.why + '|' + o + '|' + MERGE.pathText(p) };
      if (x.why === 'closed') {
        const mine = RD.closedIn(m)[o], theirs = RD.closedIn(t)[o];
        const next = theirs && theirs.status === 'continued' ? objById(C, theirs.to) : null, on = next ? ', and it continues in ' + F.q(next.quarter) : '';
        if (theirs && theirs.status === 'continued' && !RD.closedIn(b)[o]) return Object.assign(base, mine ? { where: objName(C, o) || base.where, text: 'Someone else closed it at the same moment' + on + '. That stands.' } : { text: 'Someone closed this objective while you were editing' + on + '. ' + mineText(C, b, m) });
        if (mine && theirs && !RD.closedIn(b)[o]) return Object.assign(base, { where: objName(C, o) || base.where, text: 'Someone else ended it at the same moment, as ' + theirs.status + (theirs.endedDay != null ? ' on ' + F.dayAuto(theirs.endedDay, C.D.today) : '') + '. That stands' + (mine.status === 'continued' ? ', so it wasn’t continued' : '') + '.' });
        return Object.assign(base, { text: 'Someone ended this objective while you were editing. ' + mineText(C, b, m) });
      }
      /* the revision opens with every change of this kind the lock kept out, so one press answers all their lines (g) */
      const of = (y) => (aboutSamples(y) ? 'samples' : aboutGates(C, y) ? 'gates' : 'okr'), about = of(x), like = (all || [x]).filter((y) => y.why === 'locked' && y.note && y.note.obj === o && of(y) === about);
      const act = typeof APP_REVISE === 'function' && kindOf(id) === 'exec' ? APP_REVISE(C, { docId: id, objId: o, gate: about === 'gates', samples: about === 'samples', steps: like.map((y) => ({ was: y.before, mine: y.after })) }) : null;
      return Object.assign(base, { text: 'The plan was locked while you were editing. ' + mineText(C, b, m) }, act ? { label: act.label, fn: act.fn, g: 'locked|' + o + '|' + about } : {});
    }
    if (!x.path.length) return { k: 'both', where: 'Your last change', text: 'Someone else changed the same thing at the same moment, so it wasn’t saved.' };
    if (x.path[0] === 'objectiveState') return { k: 'state|' + MERGE.pathText(x.path), where: objName(C, (x.path[1] && x.path[1].v) || '') || 'An objective', text: 'Someone ended or reopened it at the same moment, so your change to it wasn’t saved.' };
    if (x.why === 'theirs') {
      const p = headOf(b, goneIn(b, m), x.path), w = named(C, t, p).name ? named(C, t, p) : named(C, b, p);
      const dt = MERGE.diff(b, t).filter((c) => c.op !== 'del'), at = MERGE.pathText(p);
      const own = dt.filter((c) => MERGE.pathText(c.path).indexOf(at) === 0), f = own.length === 1 ? fieldOf(t, own[0].path).f : '';
      const how = !own.length && dt.some((c) => c.path[0] === 'kpiUpdates') ? 'posted a reading on it' : /^(statement|name|problem|text|title|what|mode|effect|cause)$/.test(f) ? 'reworded it' : 'changed it';
      return { k: 'theirs|' + at, where: w.name || F.cap(w.one), text: 'Someone ' + how + ' while you were deleting it, so it’s still here.', label: 'Delete it anyway', fn: () => redo(C, id, b, m, w, p) };
    }
    const p = headOf(b, goneIn(b, t), x.path), w = named(C, b, p);
    return { k: 'gone|' + MERGE.pathText(p), where: w.name || F.cap(w.one), text: 'Someone deleted this ' + w.one + ' while you were changing it. ' + mineText(C, b, m) };
  }
  /* a step a rule turned down (December 22, N-4): what this page had done, and who can do it. can: [who, to do what];
     now: what the Hub says this person is, when that changed since the page read it */
  function turnedLine(C, id, x, can, now) {
    const b = x.before, m = x.after, n = x.note || {}, o = n.obj || '', name = objName(C, o);
    if (n.rule === 'end') {
      const is = RD.closedIn(m)[o], was = RD.closedIn(b)[o];
      return { where: name || 'An objective', text: (is && !was ? 'You ended it as ' + is.status + '. ' : !is && was ? 'You reopened it. ' : 'You changed how it ended. ')
        + 'Only ' + can[0] + ' can ' + (is ? 'end' : 'reopen') + ' an objective' + now + '. ' + (is && !was ? 'It’s open again here.' : 'It’s back to how it was here.') };
    }
    const p = firstPath(b, m), w = p.length ? subject(C, MERGE.get(m, p) !== undefined ? m : b, p) : { name: '', tag: '' };
    const where = (w.tag && w.name ? w.tag + ', ' + w.name : w.name || w.tag) || name || (p.length ? whereOf(C, MERGE.get(m, p) !== undefined ? m : b, p) : 'Your change');
    if (n.rule === 'ended') return { where: where, text: 'Its objective has ended, so nothing on it changes until it’s reopened. ' + mineText(C, b, m) };
    return { where: where, text: mineText(C, b, m) + ' Only ' + can[0] + ' can ' + can[1] + now + '.' };
  }
  function redo(C, id, b, m, w, path) {
    if (stopped(C, id, path, (doc) => MERGE.redo(doc, b, m))) return false;
    return C.mutate((D) => { setDoc(D, id, MERGE.redo(docOf(C, id), b, m)); }, Object.assign(UNDO.gone(w.name ? UNDO.q(w.name) : F.cap(w.one), ''), { anyway: true })) ? '' : false;
  }

  /* ---- a document put back as it was (the backups, December 22, mods/bak) ----
     what `then` in the place of `now` does, in words: { back: what comes back, gone: what goes, was: what goes back to how
     it was, n: how many in all }. What is deleted or added is told once, by what it is, not by all it took with it: a key
     result, not its targets. Fields of one thing share a line. back, gone: { k, one, list, name, tag, of: the objective or
     model it is in (a reading: what it is on), n: how many readings, plan versions of an objective,
     experiments in its logic trees, or plans locked (name: locked, unlocked, deleted) }; was: { k, one, name, tag, where, of, parts:
     [{ label, from, to }] }, from and to null when a value has no short form, '' when there is none.
     For the history (December 22, mods/act) each line also says what it is about: obj, item (its key result, stage-gate,
     tile…), rec, path, where, and, of a change, paths: [{ path, from, to, also }], the values themselves */
  /* the item a change is about: a KPI, a target or a reading is its key result's or its stage-gate's */
  function itemOf(doc, path) {
    const x = chain(doc, path)[0];
    if (!x || !x.rec) return '';
    if (x.list === 'kpis') return x.rec.hostId || x.rec.id;
    if (x.list === 'kpiUpdates') { const k = (doc.kpis || []).find((y) => y && y.id === x.rec.kpiId); return k ? k.hostId || k.id : ''; }
    if (x.list === 'boards') { const y = chain(doc, path)[1]; return y ? y.id : x.id; }
    if (x.list === 'stageGateEdges') return x.rec.toGate || x.id;      // what a gate waits for is its own
    return x.id;
  }
  /* `then` with one thing it has lost put back (k, a line of swap's `gone`): the record in its place, what went with it, and
     its id where a list or a field that named it let go of it. A KPI's readings that went without it are one line, and come back
     together (December 25). now, then: the document before and after the loss */
  function withIt(now, then, k) {
    const lost = goneIn(now, then), out = MERGE.clone(then), ids = {}, all = MERGE.diff(now, then), at = (p) => MERGE.pathText(p);
    const key = (path) => { const p = headOf(now, lost, path); return p[0] === 'kpiUpdates' && p.length === 2 ? 'readings|' + (MERGE.get(now, p) || {}).kpiId : at(p); };
    all.filter((c) => c.op === 'del' && key(c.path) === k).forEach((c) => {
      const last = c.path[c.path.length - 1], up = c.path.slice(0, -1), was = MERGE.get(now, up), is = MERGE.get(out, up);
      Object.keys(MERGE.idsIn(c.from)).forEach((id) => { ids[id] = 1; });
      if (typeof last !== 'object' || !Array.isArray(was) || !Array.isArray(is)) { MERGE.put(out, c.path, c.from); return; }
      let n = 0;                                 // after the nearest one before it that is still there
      const i = was.indexOf(MERGE.get(now, c.path)), id = (x) => x && x[last.k];
      for (let j = i - 1; j >= 0; j--) { const h = is.findIndex((x) => id(x) != null && id(x) === id(was[j])); if (h >= 0) { n = h + 1; break; } }
      is.splice(n, 0, MERGE.clone(c.from));
    });
    all.forEach((c) => {
      if (c.op === 'order' || typeof c.path[c.path.length - 1] === 'object' || MERGE.get(out, c.path.slice(0, -1)) == null) return;
      const f = c.from, t = c.op === 'del' ? undefined : c.to;
      if (typeof f === 'string' && ids[f] && (t == null || t === '')) MERGE.put(out, c.path, f);
      else if (Array.isArray(f) && f.some((x) => ids[x]) && (t == null || (Array.isArray(t) && t.every((x) => f.indexOf(x) >= 0) && f.every((x) => ids[x] || t.indexOf(x) >= 0)))) MERGE.put(out, c.path, f);
    });
    return out;
  }
  /* a KPI's unit changed (mods/port, December 26), and every number kept in it converted with it in the same save: its target, the readings
     typed on it, the targets of the KPIs linked to it and what the experiments ask. From two states of a document, or the parts of them the
     history keeps -> { by(id): what the numbers of that KPI were multiplied by, or 0; is(path, from, to): one that only converted, though the
     unit itself isn't said there } */
  function converted(C, a, b) {
    const ks = (d) => (d && d.kpis) || [], q = {}, near = (x, f, t) => x !== 0 && f !== '' && t !== '' && isFinite(Number(f)) && isFinite(Number(t)) && f != null && t != null && Math.abs(Number(f) * x - Number(t)) <= Math.abs(Number(t)) * 1e-9;
    ks(b).forEach((k) => { const k0 = k && ks(a).find((y) => y && y.id === k.id), u = k0 ? String(k0.unit || '').trim() : '', w = k ? String(k.unit || '').trim() : '', x = u && w && u !== w ? RD.portal.factor(u, w) : 1; if (x != null && x !== 1) q[k.id] = x; });
    const any = Object.keys(q).length > 0, all = any ? ks(b).concat(...Object.keys(C.D.docs || {}).map((n) => ks(C.D.docs[n])), ks(C.D.portfolio)).filter(Boolean) : [];
    const by = (id) => { if (!any || !id) return 0; if (q[id]) return q[id]; const k = all.find((y) => y.id === id), r = k && RD.definerOf(k, all); return (r && q[r.id]) || 0; };
    const inIt = (path, list) => { const i = path.indexOf(list); return i >= 0 && typeof path[i + 1] === 'object' ? path.slice(0, i + 2) : null; };
    const is = (path, from, to) => {
      if (!any) return false;
      const f = path[path.length - 1];
      if (path[0] === 'kpiUpdates') return f === 'value' && near(by((MERGE.get(b, path.slice(0, -1)) || {}).kpiId), from, to);
      if (path[0] === 'kpis') return path[2] === 'target' && !q[path[1].v] && near(by(path[1].v), from, to);      // a range's two ends are told one by one
      const r = inIt(path, 'key_reads'), c = inIt(path, 'criteria'), e = r || (c && inIt(path, 'possible_results'));
      if (r) { const x = by((MERGE.get(b, r) || {}).source_kpi_gid); return f === 'unit' ? x !== 0 && RD.portal.factor(from, to) === x : /^critical_value(_hi)?$/.test(f) && near(x, from, to); }
      if (!c || !e || f !== 'value') return false;
      const x = MERGE.get(b, c) || {}, t = MERGE.get(b, e.slice(0, e.length - 2)) || {}, k = (t.key_reads || []).find((y) => y && y.id === x.key_read_id);
      return !!k && near(by(k.source_kpi_gid), from, to);
    };
    return { by: by, is: is };
  }
  function swap(C, now, then) {
    const X = Object.create(C);
    X.ctx = {};                             // no objective is on screen here: each is named
    const cv = converted(C, now, then), all = MERGE.diff(now, then).filter((c) => c.op !== 'order' && !(c.op === 'set' && cv.is(c.path, c.from, c.to))), at = (p) => MERGE.pathText(p), out = { back: [], gone: [], was: [], n: 0 };
    /* an objective's logic trees come and go as one thing; ones with nothing in them are only a page having been opened */
    const trees = (p) => p[0] === 'etbTrees' && p.length === 2, exps = (v) => RD.etbTreesOf(v).trees.reduce((k, t) => k + Object.keys((t && t.experiments) || {}).length, 0);
    const isRec = (p) => typeof p[p.length - 1] === 'object' || MAPS.test(at(p)) || trees(p), inLog = (p) => p.some((s, i) => QUIET[s] && typeof p[i + 1] === 'object');
    const inIt = (doc, p) => { const o = objOf(doc, p); return !o || /^objective(s|State)$/.test(p[0]) ? '' : isSpec(doc) ? plain(idName(X, doc, o)) : objName(X, o); };
    const list = (doc, op, lost) => {
      const seen = {}, l = [];
      all.filter((c) => c.op === op && isRec(c.path)).forEach((c) => {
        /* a merge never needs to say these, but a document put back loses what was written in them since: the versions in
           an objective's plan history, and plans locked or unlocked (name: the act) */
        const v = (op === 'del' ? c.from : c.to) || {}, hist = c.path.length === 2 && c.path[0];
        if (hist === 'planVersions' || (hist === 'planLockLog' && v.act)) {
          const lock = hist === 'planLockLog', k = lock ? 'locks|' + v.act : 'versions|' + v.objectiveId;
          if (seen[k]) { seen[k].n++; if (lock) seen[k].of = ''; } else l.push(seen[k] = { k: k, one: lock ? 'plan lock' : 'plan version', list: hist, name: lock ? v.act : '', tag: '', of: objName(X, v.objectiveId), n: 1 });
          return;
        }
        if (inLog(c.path) || quiet(doc, c)) return;
        if (trees(c.path)) { const n = exps(op === 'del' ? c.from : c.to); if (n) l.push({ k: at(c.path), one: 'logic trees', list: 'etbTrees', name: '', tag: '', of: objName(X, c.path[1]), n: n }); return; }
        const p = headOf(doc, lost, c.path), w = named(X, doc, p), reading = w.list === 'kpiUpdates', k = reading ? 'readings|' + w.rec.kpiId : at(p);
        if (seen[k]) { if (reading) seen[k].n++; return; }
        const on = reading ? subject(X, doc, p) : null;
        l.push(seen[k] = { k: k, rec: w.rec, path: p, obj: objOf(doc, p), item: itemOf(doc, p), one: w.one, list: w.list, name: w.name, tag: w.tag, where: whereOf(X, doc, p), of: on && on.name && on.name !== w.name ? on.name : inIt(doc, p), n: 1 });
      });
      return l;
    };
    out.gone = list(now, 'del', goneIn(now, then));
    out.back = list(then, 'add', goneIn(then, now));
    const held = {};
    toTell(now, all.filter((c) => c.op === 'set' || !isRec(c.path)).map((c) => ({ path: c.path, mine: c.from, theirs: c.to }))).forEach((x) => {
      const h = holderOf(now, x.path), k = at(h) || String(x.path[0]), label = fieldOf(now, x.path).label || '';
      if (!held[k]) { const w = h.length ? named(X, now, h) : {}; out.was.push(held[k] = { k: k, list: w.list || '', rec: w.rec || null, obj: objOf(now, x.path), item: itemOf(now, x.path), paths: [], one: w.one || '', name: w.name || '', tag: w.tag || '', where: whereOf(X, now, x.path), of: inIt(now, x.path), parts: [] }); }
      held[k].paths.push({ path: x.path, from: x.mine, to: x.theirs, also: x.also });
      const n = x.path.length, ends = x.path[n - 2] === 'target' && /^(lo|hi)$/.test(x.path[n - 1]), to = ends ? x.path.slice(0, -1) : x.path, p = held[k].parts.find((y) => y.label === label);      // an end of a range: the range is told, whole
      if (p) { if (!ends || !p.range) p.from = p.to = null; return; }        // two values under one name: said, not spelled out
      held[k].parts.push(Object.assign({ label: label, from: textOf(X, now, to, ends ? MERGE.get(now, to) : x.mine), to: textOf(X, then, to, ends ? MERGE.get(then, to) : x.theirs) }, ends ? { range: true } : {}));
    });
    out.n = out.back.length + out.gone.length + out.was.length;
    return out;
  }

  /* a continued objective (mods/qc) is saved in the plan first, then in its division's document, then in the orders. When
     that second save was refused, because someone had ended the objective another way at the same moment, the plan and the
     orders let go of the new one too (December 22) */
  function undoContinued(C, id, out) {
    if (kindOf(id) !== 'exec') return;
    const now = RD.closedIn(out.value), list = [];
    out.lost.forEach((x) => { const b = RD.closedIn(x.before), m = RD.closedIn(x.after); Object.keys(m).forEach((o) => { if (m[o].status === 'continued' && !b[o] && !(now[o] && now[o].to === m[o].to)) list.push([o, m[o].to]); }); });
    if (list.length) C.mutate((D) => list.map((x) => RD.undoContinue(D.portfolio, D.orders, x[0], x[1])).some(Boolean), { allowRo: true, anyway: true });
  }

  /* ---- all of it, in one message ---- */
  function tell(C, id, out) {
    UNDO.stood(C, id, out);
    undoContinued(C, id, out);
    const doc = out.value, lines = [], seen = {};
    /* one line for each thing, saying what this page had it as last */
    out.lost.forEach((x) => { const l = lostLine(C, id, x, out.lost); if (seen[l.k] != null) { lines[seen[l.k]] = l; return; } seen[l.k] = lines.length; lines.push(l); });
    const nl = lines.length;
    toTell(doc, out.replaced).forEach((x) => lines.push(replacedLine(C, id, doc, x)));
    const nr = lines.length - nl;
    if (lines.length) {
      const others = Math.max(0, out.kept - (nr ? 1 : 0));
      C.notice({ tone: 'warn', lines: lines,
        title: nl ? (nl === 1 ? 'One of your changes wasn’t saved' : nl + ' of your changes weren’t saved') : nr === 1 ? 'Your save replaced someone else’s change' : 'Your save replaced ' + nr + ' of someone else’s changes',
        foot: nl && out.kept > 0 ? (others === 1 || out.kept === 1 ? 'Your other change is saved.' : 'Your other ' + out.kept + ' changes are saved.') : '' });
    }
    numbers(C, out).forEach((t) => C.toast(t, 'info'));
  }
  /* what this page added that took the next number */
  function numbers(C, out) {
    const say = (what, to) => 'Someone else added ' + what + ' at the same moment, so yours is ' + to + '.';
    const list = (out.numbers || []).map((x) => say(x.from, x.to)), base = out.base || {}, mine = out.mine || {}, v = out.value || {};
    const had = {};
    (base.keyResults || []).forEach((r) => { if (r) had[r.id] = 1; });
    (mine.keyResults || []).forEach((r) => {
      if (!r || had[r.id]) return;
      const now = (v.keyResults || []).find((y) => y && y.id === (out.renamed[r.id] || r.id));
      if (!now) return;
      const a = krTag(mine, r), z = krTag(v, now);
      const took = (v.keyResults || []).some((y) => y && y !== now && !had[y.id] && y.objectiveId === now.objectiveId && krTag(v, y) === a && !(mine.keyResults || []).some((q) => q && (out.renamed[q.id] || q.id) === y.id));
      if (a !== z && took) list.push(say(a, z));
    });
    (out.extra || []).forEach((e) => {
      (e.moved || []).forEach((x) => list.push(x.from !== x.to ? (x.fromRef || 'PO-' + x.from) + ' is now ' + (x.toRef || 'PO-' + x.to) + ': another order took its number.' : x.fromRef + ' is now ' + x.toRef + ': another customer took its code.'));
      (e.serials || []).forEach((x) => list.push(x.label + '’s ' + x.from + (/,| thru /.test(x.from) ? ' are' : ' is') + ' now ' + x.to + ': another order was given ' + (/,| thru /.test(x.from) ? 'those serial numbers' : 'that serial number') + ' at the same time.'));
    });
    return list;
  }

  /* ---- an open editor's fields (C.chgVM) ----
     words[kind] = { draft field: [label, (value, C, sheet) => text, (mark) => the whole line] }, null for one people don't see; drawn[kind] = the fields the
     editor marks in place, which the block at its top leaves out */
  const EDIT = {}, DRAWN = {};
  function edit(kind, words, drawn) { EDIT[kind] = words; DRAWN[kind] = drawn || []; }
  const day = (v) => (v === '' || v == null ? '' : typeof v === 'number' ? F.dayY(v) : F.fromIso(v) != null ? F.dayY(F.fromIso(v)) : String(v));

  /* an editor of one item of the editor underneath, which has no id: data { idx, was: the item as it opened, JSON; '' for a
     new one }. Where it is in the list now: at its place, wherever it moved, or the one still under its name; -1 for a new
     one, -2 once it's gone */
  function itemAt(list, data) {
    const was = data && data.was, i = data && data.idx != null ? data.idx : -1;
    if (!was) return i >= 0 && i < list.length ? i : -1;
    if (JSON.stringify(list[i]) === was) return i;
    const moved = list.findIndex((x) => JSON.stringify(x) === was), name = (JSON.parse(was) || {}).name;
    if (moved >= 0) return moved;
    const named = name ? list.findIndex((x) => x && x.name === name) : -1;
    return named >= 0 ? named : -2;
  }
  /* an act's panel (an order's answer, its invoice…): what someone else recorded while it was open, by its `given` */
  const given = (label) => [label, null, (m) => (m.theirs ? F.cap(String(m.theirs)) + ', while this was open. Saving replaces it.' : 'It was taken back while this was open.')];

  return { act: (C, field, v) => (v && typeof v === 'object' ? actText(C, field, v) || '' : ''), given: given, itemAt: itemAt, edit: edit, words: (k) => EDIT[k] || null, drawn: (k) => DRAWN[k] || null, day: day, people: people, merge: merge, tell: tell, turnedLine: turnedLine, clip: clip, swap: swap, withIt: withIt, converted: converted, locks: locks, textOf: textOf, kpiName: kpiName, objName: objName, hold: hold, endOf: endOf, asOf: asOf, endedNow: endedNow, endedText: endedText, refuse: refuse, mayEnd: mayEnd, docOf: docOf, setDoc: setDoc, kindOf: kindOf, planOf: planOf, planLocked: planLocked, named: named, tagOf: tagOf, valueText: valueText, LABEL: LABEL };
})();

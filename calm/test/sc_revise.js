/* Revise plan's draft (December 21, R-1 to R-5), clicking the real controls on the sample boards:
     node test/sc_revise.js out/Main.dc.html      Execution: target edits wait in the draft and Cancel throws them
                                                 away (R-1), locked and unlocked; the draft edits, removes (with
                                                 Undo), adds and links targets, edits a linked target's override and
                                                 unlinks it, and leaves orders' and pulled targets alone (R-2); a
                                                 moved committed gate takes its commitment with it (R-4); Details
                                                 changes predecessors with lag, intention and gate ID, and a loop is
                                                 refused (R-5); Commit applies it all and the version records each
                                                 change (chips, Compare); KPIs that inherit from a removed target keep
                                                 what they show (Revise plan, and the tab's Delete gate and Delete
                                                 workstream); the version it commits as; Revise OKR keeps a ±% range;
                                                 the lock leaves the Kanban, RAID log and Experiments open
     node test/sc_revise.js out/Sales-A.dc.html   Sales: Plan history, Revise plan and Build revised plan on a locked
                                                 plan (R-3), the same draft committed with a reason and compared in
                                                 the stage-gate Compare, Build revised plan moving a commitment (R-4),
                                                 and the lock leaving its Kanban, RAID log and Experiments open
   Then: every handler site the draft added (the Details sheet, the row's Details, the draft row's Undo) was fired. */
const { Sim, done, load, textOf } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Main.dc.html';

/* every handler fired, by its template line */
const fired = new Set();
const origFire = Sim.prototype.fire;
Sim.prototype.fire = function (el, name, extra) { fired.add(name.toLowerCase() + '@' + el.line); return origFire.call(this, el, name, extra); };
['type', 'check'].forEach((m) => {
  const orig = Sim.prototype[m];
  Sim.prototype[m] = function (q, v, opts) {
    const el = this.all(q, opts).filter((e) => e.on.onChange || e.on.onInput || (m === 'check' && e.on.onClick))[(opts && opts.nth) || 0];
    if (el) fired.add((el.on.onChange ? 'onchange' : el.on.onInput ? 'oninput' : 'onclick') + '@' + el.line);
    return orig.call(this, q, v, opts);
  };
});

/* days as the documents count them (2020-01-01 is 0); the boards open on October 13, 2026 */
const D = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000) - 18262;
const EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', FC1 = 'OBJ-FC-2026Q4-01', BD = 'OBJ-BD-2026Q4-01';
const SG = (i) => 'SG-EL-2026Q4-01-' + i;
const DECAY = 'KPI-EL-2026Q4-01-5-1', H2 = 'KPI-EL-2026Q4-01-5-2', KR3K = 'KPI-EL-2026Q4-01-3-1';
const ED = { within: 'Editor' };

let s = new Sim(FILE);
const SALES = s.c.APP === 'sales';
const P = () => s.c.D.portfolio;
const objOf = (id) => P().objectives.find((o) => o.id === id);
const docOf = (id) => s.c.D.docs[s.ns.PLK.docKey(s.c, objOf(id))];
const vsOf = (id) => RD.planVersionsOf(docOf(id), id);
const kpiOf = (objId, id) => (docOf(objId).kpis || []).find((k) => k.id === id);
const gateOf = (objId, id) => (docOf(objId).stageGates || []).find((g) => g.id === id);
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const sheetErr = () => { const t = s.c.sheet(); return t ? t.err || '' : ''; };
const toasts = () => (s.c.state.toasts || []).map((x) => x.text);
const lastToast = () => { const t = toasts(); return t[t.length - 1] || ''; };
const bump = () => { s.c.D.version = (s.c.D.version || 0) + 1; return s.render(); };
const locks = () => { P().planLock = { on: true, days: 7, since: D('2026-06-01') }; return bump(); };   // Q4 plans lock Oct 8
const nav = (objId, tab) => { s.c.setState({ divId: objOf(objId).divisionId, objId: objId, tab: tab, menu: '', sheets: [] }); return s.flush(0); };
const fresh = () => { s = new Sim(FILE); return s; };
const signIn = (email) => { s.click('Settings'); s.type('Signed in as', email); s.c.closeAllSheets(); s.render(); };
const rows = () => [].concat(...s.vals.gates.shRev.blocks.map((b) => b.rows));
const row = (id) => rows().find((r) => r.id === id);
const kt = () => s.vals.gates.shRtgt.kt;
const trow = (name) => kt().rows.find((r) => r.name === name);
const tcells = () => kt().rows.map((r) => [r.name, r.crit, r.stWord, r.was]);
const dt = () => s.vals.gates.shRdet;
const cmpLines = () => s.vals.gates.shCmp.lines.map((l) => '[' + l.k + '] ' + l.t);
const chipsOf = (r) => (r.chips || []).map((c) => c.t);
const alone = (k) => ({ name: k.name, direction: k.direction, unit: k.unit, target: k.target, targetType: k.targetType, linkParent: k.linkParent, isDefiner: k.isDefiner });
/* a task KPI that inherits a gate's target (the sample has none) */
const inheritor = (id, parent, task) => ({ id: id, objectiveId: EL1, hostType: 'task', hostId: task, linkParent: parent, linkType: 'contribute', linkPriority: 1,
  groupId: null, isDefiner: false, name: null, direction: null, unit: null, target: null, order: 0 });

/* ======================================================================================== Execution */
function execution() {
  s.step('R-1, a locked plan: target edits wait in the draft, saved by nothing; Cancel throws them away', () => {
    fresh(); locks(); nav(EL1, 'gates');
    s.click('key:gates.lockRevise');
    /* the Locked version is still to be written (a time lock): the draft commits as v4, after it */
    s.eq('Revise plan, drafting v4', [sheetKind(), s.vals.gates.shRev.v, s.vals.gates.shRev.commitLabel], ['gates.revise', 'v4', 'Commit v4']);
    s.eq('every gate has its targets and Details', rows().map((r) => [r.id, r.tgtLabel, r.detLabel]),
      [[SG(1), '1 target', 'Details'], [SG(2), '2 targets', 'Details'], [SG(3), '1 target', 'Details'], [SG(4), '1 target', 'Details'], [SG(5), 'Add target', 'Details']]);
    s.click('key:gates.revTargets@' + SG(2), ED);
    s.eq('the gate’s targets, in the draft', [sheetKind(), s.vals.gates.shRtgt.sub, s.vals.gates.shRtgt.note],
      ['gates.rtgt', 'SG-A2, Durability screen, 500 h', 'Changes here are saved with the revision when you commit v4; Cancel on Revise plan throws them away.']);
    s.eq('as they stand', tcells(), [['Voltage decay rate', '≤ 10 µV/h', 'On track', ''], ['H₂ in O₂ after 500 h', '≤ 1%', 'Met', '']]);
    const v0 = s.c.D.version;
    s.click('Actions for Voltage decay rate', ED);
    s.click('Edit target', ED);
    s.eq('the target sheet, in the draft', [sheetKind(), s.vals.kpi.tg.saveLabel], ['kpi.target', 'Save target']);
    s.expect('Saved with the revision when you commit v4.');
    s.type('Target', '8', ED);
    s.click('Save target', ED);
    s.eq('back on the targets, the change in the draft', [sheetKind(), lastToast()], ['gates.rtgt', 'Target changed in the draft.']);
    s.eq('the row says what changed', tcells()[0], ['Voltage decay rate', '≤ 8 µV/h', 'Changed', 'was ≤ 10 µV/h']);
    s.eq('the note counts it', s.vals.gates.shRtgt.note, 'In this draft: 1 changed. Changes here are saved with the revision when you commit v4; Cancel on Revise plan throws them away.');
    s.eq('nothing saved: the KPI, the page', [kpiOf(EL1, DECAY).target, s.c.D.version], [10, v0]);
    s.click('Done', ED);
    s.eq('the gate’s row says it too', row(SG(2)).chg, 'Targets: 1 changed.');
    s.expect('1 target changed');
    s.click('Cancel', ED);
    s.eq('Cancel: no draft, no version, the target as it was', [s.c.state.gates_rp, vsOf(EL1).length, kpiOf(EL1, DECAY).target, s.c.D.version], [null, 2, 10, v0]);
    s.click('key:gates.lockRevise');
    s.click('key:gates.revTargets@' + SG(2), ED);
    s.eq('a new draft starts from the plan', tcells()[0], ['Voltage decay rate', '≤ 10 µV/h', 'On track', '']);
    s.c.closeAllSheets(); s.c.setState({ gates_rp: null }); s.render();
    s.clean('draft and cancel');
  });

  s.step('R-2, R-4, R-5: the draft edits, removes, adds and links targets, moves a commitment, changes Details; Commit applies them, the version records each', () => {
    fresh();
    const doc = docOf(EL1);
    /* a task KPI that inherits the 500 h gate's H2 target; a target from an order and one pulled from other work */
    doc.kpis.push(inheritor('KPI-EL-2026Q4-01-T-2', H2, 'TSK-EL-2026Q4-01-2'));
    doc.kpis.push({ id: 'KPI-EL-2026Q4-01-5-9', objectiveId: EL1, hostType: 'stageGate', hostId: SG(2), groupId: null, isDefiner: true, name: 'Customer witness of the 500 h run',
      targetType: 'binary', direction: null, target: null, unit: null, orderId: 'ORD-TEST-1', order: 9 });
    doc.kpis.push({ id: 'KPI-EL-2026Q4-01-5-8', objectiveId: EL1, hostType: 'stageGate', hostId: SG(2), groupId: null, isDefiner: true, name: 'Average decay across the rigs',
      targetType: 'statistical', direction: 'down', target: 12, unit: 'µV/h', pull: { scope: 'objective', from: [] }, order: 8 });
    const keep = JSON.stringify(doc.kpis.filter((k) => k.id === 'KPI-EL-2026Q4-01-5-9' || k.id === 'KPI-EL-2026Q4-01-5-8'));
    locks(); nav(EL1, 'gates');
    s.click('key:gates.lockRevise');
    s.click('key:gates.revTargets@' + SG(2), ED);
    const wit = trow('Customer witness of the 500 h run'), avg = trow('Average decay across the rigs');
    s.eq('an order’s target: read-only, saying where it changes', [wit.hasMenu, wit.nameBtn, wit.note], [false, false, 'This target comes from an order’s requirements: it changes on the order, in Sales.']);
    s.eq('a pulled one: read-only too', [avg.hasMenu, avg.nameBtn, avg.note], [false, false, 'Pulled from other work: it changes where its readings come from, in its own sheet.']);
    s.click('Voltage decay rate', ED);   // the name opens it too
    s.type('Target', '8', ED);
    s.click('Save target', ED);
    s.click('Actions for H₂ in O₂ after 500 h', ED);
    s.click('Remove target', ED);
    s.eq('removed: struck, what goes with it, Undo', [trow('H₂ in O₂ after 500 h').stWord, trow('H₂ in O₂ after 500 h').note, trow('H₂ in O₂ after 500 h').canUndo],
      ['Will be removed', 'Will be removed with its 1 reading. Inherited by “H₂ in O₂ after 500 h” on task “Calibrate the H₂-in-O₂ sensor”, which keeps what it shows on its own.', true]);
    s.click('Keep H₂ in O₂ after 500 h', ED);
    s.eq('Undo keeps it', [trow('H₂ in O₂ after 500 h').stWord, trow('H₂ in O₂ after 500 h').canUndo], ['Met', false]);
    s.click('Actions for H₂ in O₂ after 500 h', ED);
    s.click('Remove target', ED);
    s.click('Add target', ED);
    s.type('Name', 'Cell-to-cell voltage spread', ED);
    s.click('~Decrease', ED);
    s.type('Target', '15', ED);
    s.type('Unit', 'mV', ED);
    s.click('Save target', ED);
    s.eq('added to the draft', [lastToast(), trow('Cell-to-cell voltage spread').crit, trow('Cell-to-cell voltage spread').stWord], ['Target added to the draft.', '≤ 15 mV', 'New']);
    s.click('Link a metric', ED);
    s.eq('Link a metric, in the draft', [sheetKind(), s.vals.kpi.lk.linkLabel], ['kpi.link', 'Link in the draft']);
    s.click('key:kpi.linkFilter=~Key results', ED);
    s.check('~H₂ in O₂ (%)', true, ED);
    s.click('Link in the draft', ED);
    s.eq('linked in the draft', [sheetKind(), lastToast()], ['gates.rtgt', 'Linked to key result “Hold H₂-in-O₂ crossover under 1% at 30 bar” (contribute) in the draft.']);
    const ln = kt().rows.find((r) => r.stWord === 'New' && r.hasBadges);
    s.eq('the link’s row', [ln.name, ln.crit, ln.critTag, ln.badges.map((b) => b.label), ln.menu.map((m) => m.label)],
      ['H₂ in O₂', '≤ 1%', 'Inherited', ['Linked → KR3 → Tera 25-30-R5'], ['Edit override', 'Remove target']]);
    s.click('Link a metric', ED);
    s.click('key:kpi.linkFilter=~Key results', ED);
    s.ok(!s.vals.kpi.lk.items.some((i) => i.id === KR3K), 'a metric the draft already links isn’t offered again');
    s.click('Cancel', ED);
    s.eq('the note counts it all', s.vals.gates.shRtgt.note, 'In this draft: 1 changed, 2 added, 1 to remove. Changes here are saved with the revision when you commit v4; Cancel on Revise plan throws them away.');
    s.click('Done', ED);
    s.eq('the row', [row(SG(2)).tgtLabel, row(SG(2)).chg], ['5 targets', 'Targets: 1 changed, 2 added, 1 to remove.']);
    /* R-4: the 500 h screen is committed Nov 13; moved, its commitment moves with it */
    s.type('Planned date, Durability screen, 500 h', '2026-11-27', ED);
    s.eq('the row says the commitment moves', row(SG(2)).chg, 'Targets: 1 changed, 2 added, 1 to remove. Its commitment moves with it to Nov 27, 2026.');
    s.click('key:gates.revDetails@' + SG(2), ED);
    s.eq('Details: the commitment', [sheetKind(), dt().title, dt().sub, dt().commitText],
      ['gates.rdet', 'Gate details', 'SG-A2, Durability screen, 500 h', 'Committed to Nov 13, 2026. This revision moves the gate to Nov 27, 2026, and its commitment moves with it; v4 records both dates.']);
    s.click('Done', ED);
    /* R-5: SG-4 waits 5 days for SG-2; remove it and add it back as it was: no change */
    s.click('key:gates.revDetails@' + SG(4), ED);
    s.eq('SG-4’s predecessors', dt().preds.map((p) => [p.name, p.lag]), [['SG-A2 Durability screen, 500 h', '5']]);
    s.click('Remove predecessor SG-A2 Durability screen, 500 h', ED);
    s.eq('removed in the draft', [dt().preds.length, dt().predsNote, dt().noPreds], [0, 'Changed in this draft.', true]);
    s.click('Back', ED);
    s.eq('its row says so', row(SG(4)).chg, 'Predecessors changed.');
    s.click('key:gates.revDetails@' + SG(4), ED);
    s.type('Add a predecessor', SG(2), ED);
    s.type((el) => el.tag === 'input' && el.attrs.placeholder === '0', '5', ED);
    s.click('Add', ED);
    s.eq('added back as it was: no change', [dt().preds.map((p) => [p.name, p.lag]), dt().predsChg], [[['SG-A2 Durability screen, 500 h', '5']], false]);
    s.click('Close', ED);
    s.eq('Close leaves Revise plan open, the row unchanged', [sheetKind(), row(SG(4)).chg], ['gates.revise', '']);
    s.click('key:gates.revDetails@' + SG(5), ED);
    s.eq('SG-5: not committed', dt().commitText, 'Not committed: there is no commitment to move.');
    s.click('Add', ED);
    s.eq('Add needs a gate', sheetErr(), 'Pick a predecessor gate.');
    s.type('Add a predecessor', SG(4), ED);
    s.type((el) => el.tag === 'input' && el.attrs.placeholder === '0', 'x', ED);
    s.click('Add', ED);
    s.eq('a lag is days', sheetErr(), 'Lag is a number of days, like 5.');
    s.type((el) => el.tag === 'input' && el.attrs.placeholder === '0', '3', ED);
    s.click('Add', ED);
    s.eq('SG-5 now waits for SG-4', dt().preds.map((p) => [p.name, p.lag]), [['SG-B1 Post-test teardown and SEM', '3']]);
    s.type('Lag after SG-B1 Post-test teardown and SEM, in days', 'soon', ED);
    s.eq('its lag, refused', sheetErr(), 'Lag is a number of days, like 5.');
    s.type('Lag after SG-B1 Post-test teardown and SEM, in days', '-2', ED);
    s.eq('…and no lag before it', [sheetErr(), dt().preds.map((p) => p.lag)], ['Lag is a number of days, like 5.', ['3']]);
    s.type('Lag after SG-B1 Post-test teardown and SEM, in days', '4', ED);
    s.eq('its lag', dt().preds.map((p) => p.lag), ['4']);
    s.type('Gate ID', 'FMR-1', ED);
    s.type('Intention', 'Every failure mode seen in the teardown has an owner and a fix', ED);
    s.eq('what it was', [dt().gidWas, dt().intentionWas], ['Was: none', 'Was: Close out the FMEA with teardown evidence.']);
    s.click('Done', ED);
    s.eq('SG-5’s row', row(SG(5)).chg, 'Predecessors, intention and gate ID changed.');
    /* a gate that waits on SG-2, or on what waits on it, isn't offered as SG-2's predecessor (that would loop) */
    s.click('key:gates.revDetails@' + SG(2), ED);
    s.eq('no loop on offer', [SG(4), SG(5)].filter((id) => dt().predOpts.some((o) => o.v === id)), []);
    s.click('Done', ED);
    s.expect('1 target changed, 2 targets added, 1 target removed, 1 commitment moved, predecessors changed on 1 gate, 1 gate’s details changed');
    s.click('Commit v4', ED);
    s.eq('a reason, required', sheetErr(), 'The plan is locked: say why it changes. The reason is recorded with the revision.');
    s.type('Why this revision', 'Rig 2 is down for repair', ED);
    const readings = doc.kpiUpdates.filter((u) => u.kpiId === H2).length;
    s.click('Commit v4', ED);
    s.eq('committed as v4, after the Locked version', [lastToast(), vsOf(EL1).map((v) => [v.v, v.kind || ''])],
      ['Revised plan committed as v4.', [[1, ''], [2, ''], [3, 'lock'], [4, 'gates']]]);
    const d = docOf(EL1), g2 = gateOf(EL1, SG(2)), g5 = gateOf(EL1, SG(5));
    s.eq('R-4: the gate and its commitment moved', [g2.plannedDate, g2.baselineDate], [D('2026-11-27'), D('2026-11-27')]);
    s.eq('R-1: the edited target', [kpiOf(EL1, DECAY).target, kpiOf(EL1, DECAY).direction, kpiOf(EL1, DECAY).unit], [8, 'down', 'µV/h']);
    s.eq('the removed target, and its readings', [!!kpiOf(EL1, H2), readings > 0, d.kpiUpdates.filter((u) => u.kpiId === H2).length], [false, true, 0]);
    const own = d.kpis.find((k) => k.hostId === SG(2) && k.name === 'Cell-to-cell voltage spread');
    s.eq('the added target', own && [own.objectiveId, own.hostType, own.isDefiner, own.direction, own.target, own.unit], [EL1, 'stageGate', true, 'down', 15, 'mV']);
    const lk = d.kpis.find((k) => k.hostId === SG(2) && k.linkParent === KR3K);
    s.eq('the link, as Link a metric makes one', lk && [lk.linkType, lk.target, !!lk.isDefiner, lk.name, lk.order], ['contribute', null, false, null, 0]);
    s.eq('new ids plan history never used', [own.id, lk.id], ['KPI-EL-2026Q4-01-8', 'KPI-EL-2026Q4-01-9']);
    s.eq('the order’s and the pulled target untouched', JSON.stringify(d.kpis.filter((k) => k.id === 'KPI-EL-2026Q4-01-5-9' || k.id === 'KPI-EL-2026Q4-01-5-8')), keep);
    s.eq('the task KPI that inherited the removed target keeps what it showed', alone(kpiOf(EL1, 'KPI-EL-2026Q4-01-T-2')),
      { name: 'H₂ in O₂ after 500 h', direction: 'down', unit: '%', target: 1, targetType: 'demonstration', linkParent: null, isDefiner: true });
    s.eq('R-5: gate ID, intention, predecessors', [g5.gate_id, g5.intention, d.stageGateEdges.filter((e) => e.toGate === SG(5) || e.toGate === SG(4)).map((e) => [e.fromGate, e.toGate, e.lagDays])],
      ['FMR-1', 'Every failure mode seen in the teardown has an owner and a fix', [[SG(2), SG(4), 5], [SG(4), SG(5), 4]]]);
    s.eq('v4 holds the plan as committed', JSON.stringify(vsOf(EL1)[3].snapshot), JSON.stringify(RD.capturePlanSnapshot(d, P(), EL1)));
    s.click('Plan history', { within: 'gates-panel' });
    s.eq('its chips', chipsOf(s.vals.plk.shHist.rows[0]), ['1 moved', '1 retargeted', '1 commitment moved', 'Predecessors changed', '1 gate’s details changed']);
    s.click('Compare to v3', ED);
    s.eq('Compare: each change, each target’s old and new value', [sheetKind(), cmpLines()], ['gates.cmp', [
      '[Moved] Durability screen, 500 h: Nov 13, 2026 to Nov 27, 2026 (+14 days)',
      '[Target] Durability screen, 500 h, Voltage decay rate: at most 10 µV/h to at most 8 µV/h',
      '[Target added] Durability screen, 500 h: Cell-to-cell voltage spread, at most 15 mV',
      '[Target added] Durability screen, 500 h: H₂ in O₂, inheriting its target from key result “Hold H₂-in-O₂ crossover under 1% at 30 bar”',
      '[Target removed] Durability screen, 500 h: H₂ in O₂ after 500 h (was at most 1 %)',
      '[Commitment] Durability screen, 500 h: Nov 13, 2026 to Nov 27, 2026, with its date',
      '[Predecessors] Failure-mode review: now after Post-test teardown and SEM (+4 days)',
      '[Intention] Failure-mode review: “Close out the FMEA with teardown evidence.” to “Every failure mode seen in the teardown has an owner and a fix”',
      '[Gate ID] Failure-mode review: none to FMR-1']]);
    /* the whole plan's Compare (My Projects' and Orders' Plan history) says the same */
    s.c.closeAllSheets(); s.c.pushSheet('plk.cmp', { objId: EL1, v: 4 }, {}); s.render();
    s.eq('the whole plan’s Compare', s.vals.plk.shCmp.lines.map((l) => l.t), ['Stage-gates',
      'Durability screen, 500 h: Nov 13, 2026 to Nov 27, 2026 (+14 days)',
      'Target: Durability screen, 500 h, Voltage decay rate: at most 10 µV/h to at most 8 µV/h',
      'Target added: Durability screen, 500 h: Cell-to-cell voltage spread, at most 15 mV',
      'Target added: Durability screen, 500 h: H₂ in O₂, inheriting its target from key result “Hold H₂-in-O₂ crossover under 1% at 30 bar”',
      'Target removed: Durability screen, 500 h: H₂ in O₂ after 500 h (was at most 1 %)',
      'Commitment: Durability screen, 500 h: Nov 13, 2026 to Nov 27, 2026, with its date',
      'Predecessors: Failure-mode review: now after Post-test teardown and SEM (+4 days)',
      'Intention: Failure-mode review: “Close out the FMEA with teardown evidence.” to “Every failure mode seen in the teardown has an owner and a fix”',
      'Gate ID: Failure-mode review: none to FMR-1']);
    /* a plan changed in its details alone is a change (an order into a locked plan records From orders for it) */
    const v3s = vsOf(EL1)[2].snapshot, only = JSON.parse(JSON.stringify(v3s));
    only.gates.find((g) => g.id === SG(3)).gid = 'HOLD-1000';
    s.eq('a change in the details alone', [s.ns.PLK.planChanged(v3s, only), s.ns.PLK.planChanged(v3s, JSON.parse(JSON.stringify(v3s)))], [true, false]);
    s.c.closeAllSheets(); s.render();
    s.clean('draft committed');
  });

  s.step('R-1, an unlocked plan works the same: a range target waits for Commit', () => {
    fresh(); nav(EL2, 'gates');
    const k = () => kpiOf(EL2, 'KPI-EL-2026Q4-02-3-1');
    s.click('Revise plan', { within: 'gates-history' });
    s.click('key:gates.revTargets@SG-EL-2026Q4-02-2', ED);
    s.click('Actions for Interfacial contact resistance', ED);
    s.click('Edit target', ED);
    s.type('Minimum', '5', ED);
    s.type('Maximum', '9', ED);
    s.click('Save target', ED);
    s.eq('in the draft, by value', tcells(), [['Interfacial contact resistance', '5 to 9 mΩ·cm²', 'Changed', 'was 6 to 10 mΩ·cm²']]);
    s.eq('not saved', k().target, { lo: 6, hi: 10 });
    s.click('Done', ED);
    /* meanwhile another editor renames it: Commit writes only what the draft changed */
    k().name = 'ICR at 140 °C'; bump();
    s.click('Commit v2', ED);
    s.eq('saved at Commit, the other change kept', [lastToast(), k().target, k().rangeSpec, k().name], ['Revised plan committed as v2.', { lo: 5, hi: 9 }, { mode: 'minmax' }, 'ICR at 140 °C']);
    s.eq('the engine counts a changed range (it read “[object Object]” before)', RD.planVersionSummary(docOf(EL2), EL2, 2).counts.retargeted, 1);
    s.eq('Plan history', s.vals.gates.hist.rows.map((r) => [r.v, chipsOf(r)]), [['v2', ['1 retargeted']], ['v1', []]]);
    s.click('Compare to v1', { within: 'gates-history' });
    s.eq('Compare', cmpLines(), ['[Target] Second-source bipolar plate trial, ICR at 140 °C: between 6–10 mΩ·cm² to between 5–9 mΩ·cm²']);
    s.c.closeAllSheets(); s.render();
    s.clean('unlocked range');
  });

  s.step('R-2, a linked target: its override, then Unlink, each in the draft', () => {
    fresh();
    const k = () => kpiOf(FC1, 'KPI-FC-2026Q4-01-3-1');
    k().linkType = 'contribute'; bump();   // the sample's direct link, made one that takes an override
    nav(FC1, 'gates');
    s.click('Revise plan', { within: 'gates-history' });
    s.click('key:gates.revTargets@SG-FC-2026Q4-01-3', ED);
    s.eq('a linked target’s menu', trow('Continuous run length').menu.map((m) => m.label), ['Edit override', 'Unlink', 'Remove target']);
    s.click('Actions for Continuous run length', ED);
    s.click('Edit override', ED);
    s.eq('the override sheet, in the draft', [sheetKind(), s.vals.kpi.ov.canUnlink, s.vals.kpi.ov.delLabel], ['kpi.override', true, 'Remove target']);
    s.expect('Saved with the revision when you commit v2.');
    s.type('Override target', '55', ED);
    s.click('Save override', ED);
    s.eq('in the draft', [lastToast(), tcells(), k().target], ['Override changed in the draft.', [['Continuous run length', '≥ 55 m', 'Changed', 'was ≥ 50 m']], 50]);
    s.click('Done', ED);
    s.click('Commit v2', ED);
    s.eq('the override at Commit, still linked', [k().target, k().linkParent, k().linkType], [55, 'KPI-FC-01-01-1', 'contribute']);
    s.click('Revise plan', { within: 'gates-history' });
    s.click('key:gates.revTargets@SG-FC-2026Q4-01-3', ED);
    s.click('Actions for Continuous run length', ED);
    s.click('Unlink', ED);
    s.eq('Unlink waits in the draft', [trow('Continuous run length').stWord, trow('Continuous run length').was, trow('Continuous run length').menu.map((m) => m.label)],
      ['Changed', 'Unlinks: keeps what it shows, standing alone', ['Edit override', 'Keep it linked', 'Remove target']]);
    s.click('Actions for Continuous run length', ED);
    s.click('Keep it linked', ED);
    s.eq('Keep it linked undoes it', [trow('Continuous run length').stWord === 'Changed', trow('Continuous run length').was], [false, '']);
    s.click('Actions for Continuous run length', ED);
    s.click('Unlink', ED);
    s.eq('not saved yet', k().linkParent, 'KPI-FC-01-01-1');
    s.click('Done', ED);
    s.click('Commit v3', ED);
    s.eq('unlinked at Commit, keeping what it showed', alone(k()),
      { name: 'Continuous run length', direction: 'up', unit: 'm', target: 55, targetType: 'demonstration', linkParent: null, isDefiner: true });
    s.eq('Plan history counts it', s.vals.gates.hist.rows.map((r) => [r.v, chipsOf(r)]), [['v3', ['1 retargeted']], ['v2', ['1 retargeted']], ['v1', []]]);
    s.click('Compare to v2', { within: 'gates-history' });
    s.eq('Compare', cmpLines(), ['[Target] 50 m continuous run, Continuous run length: unlinked, keeping at least 55 m']);
    s.c.closeAllSheets(); s.render();
    s.clean('override and unlink');
  });

  s.step('a removed target that links higher up hands what inherits from it to the next KPI up', () => {
    fresh();
    const task = docOf(FC1).tasks.find((t) => t.objectiveId === FC1);
    docOf(FC1).kpis.push(Object.assign(inheritor('KPI-FC-2026Q4-01-T-1', 'KPI-FC-2026Q4-01-3-1', task.id), { objectiveId: FC1 })); bump();
    nav(FC1, 'gates');
    s.click('Revise plan', { within: 'gates-history' });
    s.click('key:gates.revTargets@SG-FC-2026Q4-01-3', ED);
    s.click('Actions for Continuous run length', ED);
    s.click('Remove target', ED);
    s.eq('the note says where it goes', trow('Continuous run length').note,
      'Will be removed. Inherited by “Continuous run length” on task “' + task.name + '”, which then inherits from “Continuous run length” on milestone Pilot line ready for customer audit.');
    s.click('Done', ED);
    s.click('Commit v2', ED);
    const t = kpiOf(FC1, 'KPI-FC-2026Q4-01-T-1');
    s.eq('it does', [!!kpiOf(FC1, 'KPI-FC-2026Q4-01-3-1'), t.linkParent, t.linkType], [false, 'KPI-FC-01-01-1', 'contribute']);
    s.clean('next up');
  });

  s.step('removing a gate or a workstream on the tab: KPIs that inherit from its targets keep what they show', () => {
    fresh();
    const doc = docOf(EL1);
    doc.kpis.push(inheritor('KPI-EL-2026Q4-01-T-2', H2, 'TSK-EL-2026Q4-01-2'));
    const t4 = doc.kpis.find((k) => k.hostType === 'stageGate' && k.hostId === SG(4));
    doc.kpis.push(inheritor('KPI-EL-2026Q4-01-T-3', t4.id, 'TSK-EL-2026Q4-01-3'));
    bump(); nav(EL1, 'gates');
    s.click('Actions for SG-A2', { within: 'gate-' + SG(2) });
    s.click('Delete gate', { within: 'gate-' + SG(2) });
    s.ok(s.vals.ui.dlg.body.indexOf('1 KPI that inherits from its targets keeps what it shows. This cannot be undone.') > 0, 'the confirm says so: ' + s.vals.ui.dlg.body);
    s.click('Delete gate', { within: 'Delete this gate?' });
    s.eq('deleted; the task KPI stands alone', [lastToast(), alone(kpiOf(EL1, 'KPI-EL-2026Q4-01-T-2'))],
      ['Gate deleted.', { name: 'H₂ in O₂ after 500 h', direction: 'down', unit: '%', target: 1, targetType: 'demonstration', linkParent: null, isDefiner: true }]);
    const W2 = 'SGSET-EL-2026Q4-01-2';
    s.click('Actions for workstream Teardown and analysis', { within: 'ws-' + W2 });
    s.click('Delete workstream', { within: 'ws-' + W2 });
    s.check('~Delete them with the workstream', true, ED);
    s.ok(s.vals.gates.shWsDel.lossText.indexOf('1 KPI that inherits from their targets keeps what it shows. This cannot be undone.') > 0, 'the sheet says so: ' + s.vals.gates.shWsDel.lossText);
    s.click('Continue', ED);
    const k3 = kpiOf(EL1, 'KPI-EL-2026Q4-01-T-3');
    s.eq('deleted; that one stands alone too', [!!gateOf(EL1, SG(4)), k3.linkParent, k3.isDefiner, k3.name, k3.target], [false, null, true, t4.name, t4.target]);
    s.clean('tab deletes');
  });

  s.step('R-5: predecessors that loop are refused at Commit', () => {
    fresh(); nav(EL1, 'gates');
    s.click('Revise plan', { within: 'gates-history' });
    /* SG-4 waits for SG-2; a draft that also has SG-2 wait for SG-4 (the sheet never offers it) */
    const rp = s.c.state.gates_rp;
    s.c.setState({ gates_rp: Object.assign({}, rp, { gates: rp.gates.map((g) => (g.id === SG(2) ? Object.assign({}, g, { preds: [{ from: SG(4), lag: 0 }] }) : g)) }) }); s.render();
    s.click('Commit v3', ED);
    s.eq('refused, nothing written', [sheetErr(), vsOf(EL1).length], ['The predecessors make a loop through Post-test teardown and SEM. Remove one of them before committing.', 2]);
    s.c.closeAllSheets(); s.c.setState({ gates_rp: null }); s.render();
  });

  s.step('Revise OKR keeps a range entered as an average and a width', () => {
    fresh(); locks();
    const k = kpiOf(EL1, 'KPI-EL-2026Q4-01-1-1');
    k.direction = 'range'; k.target = { lo: 1.7, hi: 1.9 }; k.rangeSpec = { mode: 'pct', center: 1.8, pct: 11.111111 }; bump();
    nav(EL1, 'krs');
    s.click('Revise OKR', { within: 'Key results' });
    s.type('KR1 Cell voltage at 2 A/cm² target', '1.6-1.85');
    s.type('Why the plan changes', 'A wider window for the new membrane');
    s.click('Commit as v4');
    s.eq('its new band, as an average and a width (it became a plain range before)', [lastToast(), k.target, k.rangeSpec],
      ['Key results revised as v4.', { lo: 1.6, hi: 1.85 }, { mode: 'pct', center: 1.725, pct: 14.492754 }]);
    s.clean('pct range');
  });

  lockScope([['EL2’s Component lock', EL2, 'BRD-EL-LOCK', 'tile-endp', 'lane-hw', 'col-st'], ['EL1', EL1]]);
}

/* ======================================================================================== Sales */
function sales() {
  s.step('R-3, Sales on a locked plan: Plan history, Revise plan and Build revised plan', () => {
    fresh(); nav(BD, 'gates');
    s.ok(!s.has('key:gates.lockRevise') && s.has('key:gates.cuRecommit', { within: 'gates-panel' }), 'unlocked: Build revised plan only, on the revised plan’s banner');
    s.click('key:gates.cuRecommit', { within: 'gates-panel' });
    s.eq('the banner’s: the quick re-date', sheetKind(), 'gates.recommit');
    s.click('Cancel', ED);
    /* with no revised plan running: on the toolbar, and beside Revise plan once the plan locks */
    docOf(BD).catchupPlans = []; bump(); nav(BD, 'gates');
    s.ok(s.has('key:gates.recommit', { within: 'gates-panel' }) && !s.has('key:gates.lockRevise'), 'unlocked: the toolbar’s Build revised plan');
    s.click('key:gates.recommit', { within: 'gates-panel' });
    s.eq('the quick re-date', sheetKind(), 'gates.recommit');
    s.click('Cancel', ED);
    locks(); nav(BD, 'gates');
    s.ok(s.has('key:gates.lockHist') && s.has('key:gates.lockRevise') && s.has('key:gates.recommit', { within: 'gates-panel' }), 'locked: Plan history, Build revised plan and Revise plan');
    s.expect('Locked Oct 8. Marking gates passed and readings stay open; gates, dates, workstreams and targets change through Revise plan. Build revised plan re-commits the unfinished gates’ dates.');
    s.click('key:gates.recommit', { within: 'gates-panel' });
    s.eq('the quick re-date, on a locked plan', [sheetKind(), s.vals.gates.shRec.locked], ['gates.recommit', true]);
    s.click('Cancel', ED);
    s.click('key:gates.lockRevise');
    s.eq('Revise plan', sheetKind(), 'gates.revise');
    s.click('Cancel', ED);
    s.clean('sales buttons');
  });

  s.step('R-3: Sales’ Revise plan is the same draft, committed with a reason, compared in the stage-gate Compare', () => {
    fresh(); locks(); nav(BD, 'gates');
    s.click('key:gates.lockRevise');
    s.eq('drafting v2, after the Locked version', [sheetKind(), s.vals.gates.shRev.v], ['gates.revise', 'v2']);
    s.click('key:gates.revTargets@SG-BD-2026Q4-01-2', ED);
    s.click('Actions for Pilot sites with a study plan', ED);
    s.click('Edit target', ED);
    s.type('Target', '4', ED);
    s.click('Save target', ED);
    s.eq('in the draft', [lastToast(), tcells(), kpiOf(BD, docOf(BD).kpis.find((k) => k.hostId === 'SG-BD-2026Q4-01-2').id).target],
      ['Target changed in the draft.', [['Pilot sites with a study plan', '≥ 4 sites', 'Changed', 'was ≥ 3 sites']], 3]);
    s.click('Actions for Pilot sites with a study plan', ED);
    s.click('Remove target', ED);
    s.click('Keep Pilot sites with a study plan', ED);
    s.eq('removed, then kept', tcells()[0][2], 'Changed');
    s.click('Done', ED);
    /* its Details: a predecessor with lag, its gate ID and intention */
    s.click('key:gates.revDetails@SG-BD-2026Q4-01-2', ED);
    s.type('Add a predecessor', 'SG-BD-2026Q4-01-1', ED);
    s.type((el) => el.tag === 'input' && el.attrs.placeholder === '0', '3', ED);
    s.click('Add', ED);
    s.type('Lag after SG-A1 Standard pilot term sheet approved, in days', '2', ED);
    s.eq('its predecessor', dt().preds.map((p) => [p.name, p.lag]), [['SG-A1 Standard pilot term sheet approved', '2']]);
    s.click('Back', ED);
    s.click('key:gates.revDetails@SG-BD-2026Q4-01-2', ED);
    s.click('Remove predecessor SG-A1 Standard pilot term sheet approved', ED);
    s.type('Add a predecessor', 'SG-BD-2026Q4-01-1', ED);
    s.type((el) => el.tag === 'input' && el.attrs.placeholder === '0', '2', ED);
    s.click('Add', ED);
    s.type('Gate ID', 'IC-1', ED);
    s.type('Intention', 'Each pilot site has a study plan the utility signed', ED);
    s.eq('what they were', [dt().gidWas, dt().intentionWas], ['Was: none', 'Was: Each pilot site has a study plan with the utility.']);
    s.click('Back', ED);
    s.click('key:gates.revDetails@SG-BD-2026Q4-01-2', ED);
    s.click('Done', ED);
    s.click('key:gates.revDetails@SG-BD-2026Q4-01-2', ED);
    s.click('Close', ED);
    s.type('Planned date, Interconnection study scoped', '2026-11-20', ED);
    s.type('Why this revision', 'A fourth utility joined the pilot', ED);
    s.click('Commit v2', ED);
    const g2 = gateOf(BD, 'SG-BD-2026Q4-01-2');
    s.eq('committed', [lastToast(), vsOf(BD).map((v) => [v.v, v.kind]), docOf(BD).kpis.find((k) => k.hostId === 'SG-BD-2026Q4-01-2').target, g2.gate_id, g2.intention,
      (docOf(BD).stageGateEdges || []).filter((e) => e.toGate === g2.id).map((e) => [e.fromGate, e.lagDays])],
      ['Revised plan committed as v2.', [[1, 'lock'], [2, 'gates']], 4, 'IC-1', 'Each pilot site has a study plan the utility signed', [['SG-BD-2026Q4-01-1', 2]]]);
    s.click('Plan history', { within: 'gates-panel' });
    s.eq('Plan history', s.vals.plk.shHist.rows.map((r) => [r.v, r.tag, chipsOf(r)]),
      [['v2', 'Stage-gates', ['1 moved', '1 retargeted', 'Predecessors changed', '1 gate’s details changed']], ['v1', 'Locked', ['Plan locked']]]);
    s.click('Compare to v1', ED);
    s.eq('the stage-gate Compare, as Execution’s', [sheetKind(), cmpLines()], ['gates.cmp', [
      '[Moved] Interconnection study scoped: Nov 6, 2026 to Nov 20, 2026 (+14 days)',
      '[Target] Interconnection study scoped, Pilot sites with a study plan: at least 3 sites to at least 4 sites',
      '[Predecessors] Interconnection study scoped: now after Standard pilot term sheet approved (+2 days)',
      '[Intention] Interconnection study scoped: “Each pilot site has a study plan with the utility.” to “Each pilot site has a study plan the utility signed”',
      '[Gate ID] Interconnection study scoped: none to IC-1']]);
    s.c.closeAllSheets(); s.render();
    s.clean('sales revise plan');
  });

  s.step('R-4: Build revised plan moves a committed gate’s commitment with its date', () => {
    fresh();
    const g = gateOf(BD, 'SG-BD-2026Q4-01-2');
    g.baselineDate = g.plannedDate; bump();
    nav(BD, 'gates');
    s.click('key:gates.cuRecommit', { within: 'gates-panel' });
    s.eq('the sheet says so', [sheetKind(), s.vals.gates.shRec.commitNote], ['gates.recommit', 'SG-A2 Interconnection study scoped is committed to Nov 6, 2026: its commitment moves to the date you set.']);
    s.type('New commitment for SG-A2', '2026-11-20');
    s.click('Enact plan revision', ED);
    s.eq('re-committed: the date and its commitment', [lastToast(), g.plannedDate, g.baselineDate], ['Plan revision enacted: 1 gate re-committed.', D('2026-11-20'), D('2026-11-20')]);
    s.clean('recommit commitment');
  });

  lockScope([['BD’s Pilot pipeline', BD, 'BRD-BD-PIPE', 'tile-snake', 'lane-ut', 'col-di'], ['BD', BD]]);
}

/* ======================================== the lock covers objectives, key results and stage-gates only (13:03) */
function lockScope([[bname, bobj, bid, tile, lane, col], [oname, oobj]]) {
  s.step('a locked plan’s Kanban: someone who can’t revise it drags a tile on, and into the backlog', () => {
    fresh(); locks();
    signIn('maya@celadyne.com');
    nav(bobj, 'kanban');
    s.ok(s.ns.PLK.locked(s.c, s.c.ctx) && !s.ns.PLK.canRevise(s.c, s.c.ctx, objOf(bobj)), bname + ': locked, and Maya can’t revise it');
    const t = () => docOf(bobj).boards.find((b) => b.id === bid).tiles.find((x) => x.id === tile);
    const v0 = s.c.D.version;
    s.drag((el) => el.attrs['data-k'] === 'kb-tile:' + tile, (el) => el.attrs['data-k'] === 'kb-cell:' + lane + ':' + col);
    s.eq('moved and saved', [t().col, s.c.D.version > v0], [col, true]);
    s.drag((el) => el.attrs['data-k'] === 'kb-tile:' + tile, (el) => el.attrs['data-k'] === 'kb-bl:' + lane);
    s.eq('parked and saved', [t().col, t().enteredCol], [null, null]);
    /* what does stop a drag: the read-only view */
    s.c.setState({ ro: true }); s.render();
    s.ok(!s.all((el) => el.attrs['data-k'] === 'kb-tile:' + tile).some((el) => el.on.onDragStart), 'read-only: no drag');
    s.c.setState({ ro: false }); s.render();
    s.clean('kanban on a locked plan');
  });
  s.step(SALES ? 'a locked plan’s RAID log: an assumption saves' : 'a locked plan’s RAID log and Experiments: an assumption and a logic tree save', () => {
    fresh(); locks();
    signIn('maya@celadyne.com');
    nav(oobj, 'risks');
    s.ok(s.ns.PLK.locked(s.c, s.c.ctx), oname + ' locked');
    const n0 = ((docOf(oobj).raid || {}).assumptions || []).length + (docOf(oobj).assumptions || []).length;
    const v0 = s.c.D.version;
    s.click('Add assumption');
    const box = s.find((el) => (el.tag === 'textarea' || el.tag === 'input') && (el.on.onChange || el.on.onInput), ED);
    s.fire(box, box.on.onChange ? 'onChange' : 'onInput', { target: { value: 'The rig repair finishes by Nov 20' } });
    s.fire(s.all((el) => el.tag === 'button' && el.on.onClick && /\bpri\b/.test(el.attrs.class || ''), ED).pop(), 'onClick');
    s.eq('the assumption saved', [sheetKind(), s.c.D.version > v0, JSON.stringify(s.c.D.docs).indexOf('The rig repair finishes by Nov 20') > 0], ['', true, true]);
    void n0;
    if (!SALES) {   // Sales has no Experiments tab
      nav(oobj, 'exp');
      const v1 = s.c.D.version;
      s.click('New tree');
      s.type('Name', 'Rig repair checks');
      s.click('Create tree');
      s.eq('the logic tree saved', [s.c.D.version > v1, JSON.stringify(s.c.D.docs).indexOf('Rig repair checks') > 0], [true, true]);
    }
    s.clean('raid and experiments on a locked plan');
  });
}

if (SALES) sales(); else execution();

/* every handler site the draft added that this board renders was fired: the Details sheet (mods/gates
   slot-sheets.html, gates.shRdet), the row's Details button and the draft row's Undo */
(function coverage() {
  const { parsed } = load(FILE);
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'mods/gates/slot-sheets.html'), 'utf8').split('\n');
  const a = src.findIndex((l) => l.indexOf('<sc-if value="{{gates.shRdet}}"') === 0) + 1;
  const b = a + src.slice(a).findIndex((l) => l === '</sc-if>');
  const sites = [];
  (function walk(n) {
    if (n.attrs) Object.keys(n.attrs).forEach((k) => {
      if (!k.startsWith('on')) return;
      const at = parsed.srcmap[n.line];
      if (!at) return;
      const inRdet = at[0] === 'mods/gates/slot-sheets.html' && at[1] >= a && at[1] <= b + 1;
      const key = n.attrs['data-help'];
      if (inRdet || key === 'gates.revDetails' || key === 'kpi.draftUndo' || (SALES && (key === 'gates.cuRecommit' || key === 'gates.recommit'))) sites.push({ key: k.toLowerCase() + '@' + n.line, where: at[0] + ':' + at[1] });
    });
    (n.kids || []).forEach(walk);
  })(parsed.tree);
  /* a site in a part included more than once (the KPI table's Undo) counts once, fired in any of its places */
  const firedAt = {}; sites.forEach((m) => { if (fired.has(m.key)) firedAt[m.where] = 1; });
  const missed = sites.filter((m, i) => !firedAt[m.where] && sites.findIndex((x) => x.where === m.where) === i);
  s.ok(a > 0 && sites.length >= 9, 'found the draft’s handler sites: ' + sites.length);
  s.ok(!missed.length, 'every handler site the draft added was fired' + (missed.length ? ': missed ' + missed.map((m) => m.where).join(', ') : ''));
})();
done();

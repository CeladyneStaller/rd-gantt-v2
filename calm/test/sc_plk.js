/* The plan lock (December 8, mods/plk), clicking the real controls on every board it is built into.
     node test/sc_plk.js out/Main.dc.html       the rules (state, lock dates, re-opening, rollout, unlocks), then
                                                Execution: the head's chip and menu, the tabs' notes, plan edits
                                                gone and check-ins open, Lock now, Revise OKR, Revise plan, Plan
                                                history and compare, who may revise, Unlock and Lock again, an
                                                unlock ending on the lock date, a time lock written with the first
                                                change, orders into a locked plan, stale paths refused
     node test/sc_plk.js out/Sales-A.dc.html    Sales: Revise OKR on milestone steps, Build revised plan with a
                                                reason, Plan history's compare
     node test/sc_plk.js out/Plan-A.dc.html     Planning: Settings (on, off, the days), the Overview's Plan locks,
                                                Lock a quarter now, Lock again, Edit objective on a locked
                                                objective, the Gantt
     node test/sc_plk.js out/Mine-A.dc.html     My Projects: check-ins on a locked plan, nothing recorded
     node test/sc_plk.js out/Orders-A.dc.html   Orders: tracking an order into a locked plan records From orders
   Then: every handler site in mods/plk the board renders was fired. */
const { Sim, done, load, textOf } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Main.dc.html';

/* every handler fired, by its template line */
const fired = new Set();
const origFire = Sim.prototype.fire;
Sim.prototype.fire = function (el, name, extra) { fired.add(name.toLowerCase() + '@' + el.line); return origFire.call(this, el, name, extra); };
const origType = Sim.prototype.type;
Sim.prototype.type = function (q, v, opts) {
  const el = this.all(q, opts).filter((e) => e.on.onChange || e.on.onInput)[(opts && opts.nth) || 0];
  if (el) fired.add((el.on.onChange ? 'onchange' : 'oninput') + '@' + el.line);
  return origType.call(this, q, v, opts);
};
const origCheck = Sim.prototype.check;
Sim.prototype.check = function (q, on, opts) {
  const el = this.all(q, opts).filter((e) => e.on.onChange || e.on.onClick)[(opts && opts.nth) || 0];
  if (el) fired.add((el.on.onChange ? 'onchange' : 'onclick') + '@' + el.line);
  return origCheck.call(this, q, on, opts);
};

/* days as the documents count them (2020-01-01 is 0); the boards open on October 13, 2026 */
const D = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000) - 18262;
const TODAY = D('2026-10-13');
const EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', FC1 = 'OBJ-FC-2026Q4-01', FC2 = 'OBJ-FC-2026Q4-02', FC3 = 'OBJ-FC-2026Q4-03', BD = 'OBJ-BD-2026Q4-01';
const KR1 = 'KR-EL-2026Q4-01-1', KR2 = 'KR-EL-2026Q4-01-2', KR3 = 'KR-EL-2026Q4-01-3';
const HFR = 'KPI-EL-2026Q4-01-1-2';
const COREY = 'corey@celadyne.com';

let s = new Sim(FILE);
const APPN = s.c.APP || (/Sales/.test(FILE) ? 'sales' : /Plan/.test(FILE) ? 'plan' : /Mine/.test(FILE) ? 'mine' : /Orders/.test(FILE) ? 'orders' : 'exec');
const P = () => s.c.D.portfolio;
const objOf = (id) => P().objectives.find((o) => o.id === id);
const docOf = (id) => s.c.D.docs[s.ns.PLK.docKey(s.c, objOf(id))];
const vsOf = (id) => RD.planVersionsOf(docOf(id), id);
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const toasts = () => (s.c.state.toasts || []).map((x) => x.text);
const lastToast = () => { const t = toasts(); return t[t.length - 1] || ''; };
const sheetErr = () => { const t = s.c.sheet(); return t ? t.err || '' : ''; };
const bump = () => { s.c.D.version = (s.c.D.version || 0) + 1; return s.render(); };
/* plan locks on: N days after each quarter starts, turned on long ago (no rollout) unless since is given */
const locks = (days, since) => { P().planLock = { on: true, days: days || 14, since: since == null ? D('2026-06-01') : since }; return bump(); };
const nav = (patch) => { s.c.setState(Object.assign({ menu: '', sheets: [] }, patch)); return s.flush(0); };
const signIn = (email) => { s.click('Settings'); s.type('Signed in as', email); s.c.closeAllSheets(); s.render(); };
const fresh = () => { s = new Sim(FILE); return s; };
const names = (list) => (list || []).map((x) => x.label || x.t || x.name);
const chip = () => s.vals.plk.head;
const menuOf = () => { const h = chip(); return h ? { label: h.label, lines: h.lines.map((l) => l.t), items: h.items.map((i) => i.label) } : null; };

/* ======================================================================================== the rules */
function rules() {
  const PLK = s.ns.PLK, C = s.c;
  const st = (id, day) => PLK.state(C, objOf(id), day == null ? TODAY : day);
  const pick = (x, keys) => { const o = {}; keys.forEach((k) => { o[k] = x[k]; }); return o; };

  s.step('off unless turned on: nothing locks, nothing locks soon', () => {
    s.eq('no planLock in the sample', P().planLock, undefined);
    s.eq('EL1, Oct 20', pick(st(EL1, D('2026-10-20')), ['locked', 'lockDay']), { locked: false, lockDay: null });
  });

  s.step('one date per quarter: N days after it starts (L-3, N-2); the day it locks and after', () => {
    locks(14);
    s.eq('Q4 2026 locks Oct 15', PLK.qLockDay(C, '2026Q4'), D('2026-10-15'));
    s.eq('Oct 13: locks in 2 days', pick(st(EL1), ['locked', 'lockDay', 'daysLeft', 'notStarted']), { locked: false, lockDay: D('2026-10-15'), daysLeft: 2, notStarted: false });
    s.eq('Oct 15: locked by date', pick(st(EL1, D('2026-10-15')), ['locked', 'how', 'since']), { locked: true, how: 'time', since: D('2026-10-15') });
    s.eq('a sentence for it', PLK.lockedLine(st(EL1, D('2026-10-15')), D('2026-10-15')), 'Locked Oct 15, Q4 2026’s lock date.');
    s.eq('FC3 started Oct 12: the quarter’s date all the same', st(FC3).lockDay, D('2026-10-15'));
  });

  s.step('one that starts after its quarter’s lock date locks N days after it starts (N-1)', () => {
    locks(14);
    objOf(FC3).plannedStart = D('2026-10-20'); bump();
    const x = st(FC3, D('2026-10-25'));
    s.eq('Oct 25: not yet, locks Nov 3, started late', [x.locked, x.lockDay, x.seg.late, x.notStarted], [false, D('2026-11-03'), true, false]);
    s.eq('Oct 13: not started', st(FC3).notStarted, true);
    const y = st(FC3, D('2026-11-03'));
    s.eq('Nov 3: locked', [y.locked, PLK.lockedLine(y, D('2026-11-03'))], [true, 'Locked Nov 3, 14 days after it started (it started after Q4 2026’s lock date, Oct 15).']);
    s.eq('its Locked version says so', PLK.lockReason(y), 'plan as locked, 14 days after it started (after Q4 2026’s lock date)');
    objOf(FC3).plannedStart = D('2026-10-12'); bump();
  });

  s.step('running into a new quarter: re-opens when it starts, locks again on its date; earlier records stay behind (L-3, N-3)', () => {
    locks(14);
    const o = objOf(FC2);
    o.plannedStart = D('2026-08-17'); o.quarter = '2026Q3'; bump();
    P().planLockLog = [{ id: 'LK-x-1', objectiveId: FC2, act: 'locked', day: D('2026-08-20'), by: COREY, reason: 'early' }]; bump();
    s.eq('Aug 25: locked by hand in Q3', pick(st(FC2, D('2026-08-25')), ['locked', 'how', 'by']), { locked: true, how: 'manual', by: COREY });
    const r = st(FC2, D('2026-10-05'));
    s.eq('Oct 5: re-opened for Q4 until Oct 15', [r.locked, r.reopened && r.reopened.q, r.lockDay, r.seg.first], [false, '2026Q4', D('2026-10-15'), false]);
    const l = st(FC2, D('2026-10-15'));
    s.eq('Oct 15: locked again', [l.locked, l.how, PLK.lockedLine(l, D('2026-10-15'))], [true, 'time', 'Locked Oct 15, Q4 2026’s lock date, after re-opening for the quarter.']);
    s.eq('and its version says what it covers', PLK.lockReason(l), 'plan as locked for Q4 2026, after re-opening Oct 1');
    s.eq('in Q3 it ran on into Q4', PLK.runsOn(C, st(FC2, D('2026-08-25'))), { q: '2026Q4', opens: D('2026-10-01'), locks: D('2026-10-15') });
    P().planLockLog = []; o.plannedStart = D('2026-10-05'); o.quarter = '2026Q4'; bump();
  });

  s.step('turned on after a lock date: running objectives lock that day, with their plan as it stands (L-5)', () => {
    locks(7, TODAY);
    const x = st(EL1);
    s.eq('Q4 locked Oct 8, but locks came on Oct 13', [x.locked, x.since, x.seg.rollout], [true, TODAY, true]);
    s.eq('said so', [PLK.dayWhy(x), PLK.lockReason(x)], ['when plan locks were turned on', 'plan as it stood when plan locks were turned on']);
    s.eq('Q1 2027 keeps its own date', PLK.qLockDay(C, '2027Q1'), D('2027-01-08'));
    objOf(EL2).plannedEnd = D('2026-10-10'); bump();
    s.eq('one that ended before it doesn’t lock', pick(st(EL2), ['locked', 'ended']), { locked: false, ended: true });
    objOf(EL2).plannedEnd = D('2026-11-20'); bump();
  });

  s.step('a change to the days: the quarter under way keeps its date (kept)', () => {
    P().planLock = { on: true, days: 14, since: D('2026-06-01'), kept: { '2026Q4': D('2026-10-15') } }; P().planLock.days = 7; bump();
    s.eq('Q4 keeps Oct 15, Q1 2027 locks Jan 8', [PLK.qLockDay(C, '2026Q4'), PLK.qLockDay(C, '2027Q1')], [D('2026-10-15'), D('2027-01-08')]);
  });

  s.step('an unlock lasts until Lock again or the quarter’s lock date, whichever comes first (N-6)', () => {
    locks(14);
    P().planLockLog = [{ id: 'LK-a-1', objectiveId: EL1, act: 'locked', day: D('2026-10-08'), by: COREY, reason: '' },
      { id: 'LK-a-2', objectiveId: EL1, act: 'unlocked', day: D('2026-10-12'), by: COREY, reason: 'Re-plan the teardown' }]; bump();
    const u = st(EL1);
    s.eq('unlocked, locks again Oct 15', [u.locked, u.unlocked && u.unlocked.reason, u.relocksOn], [false, 'Re-plan the teardown', D('2026-10-15')]);
    s.eq('in words', PLK.unlockEnds(C, u, TODAY), 'It locks again Oct 15 (in 2 days), Q4 2026’s lock date, or sooner with Lock again.');
    const l = st(EL1, D('2026-10-15'));
    s.eq('Oct 15: locked again by the date', [l.locked, l.how, !!l.relocked], [true, 'time', true]);
    s.eq('in words', PLK.lockedLine(l, D('2026-10-15')), 'Locked again Oct 15, Q4 2026’s lock date, after re-planning (unlocked Oct 12 by Corey Staller).');
    s.eq('its version is a Re-planned one', PLK.lockReason(l), 'Re-plan the teardown (unlocked Oct 12 to Oct 15)');
    P().planLockLog[1].day = D('2026-10-16'); bump();
    s.eq('unlocked after the date: until it is locked again', [st(EL1, D('2026-10-20')).locked, st(EL1, D('2026-10-20')).relocksOn], [false, null]);
    P().planLockLog.push({ id: 'LK-a-3', objectiveId: EL1, act: 'locked', day: D('2026-10-21'), by: COREY, reason: '' }); bump();
    const m = st(EL1, D('2026-10-22'));
    s.eq('Lock again: by hand, after the unlock', [m.locked, m.how, m.afterUnlock && m.afterUnlock.id], [true, 'manual', 'LK-a-2']);
    s.eq('its version: Re-planned', PLK.lockReason(m), 'Re-plan the teardown (unlocked Oct 16 to Oct 21)');
    P().planLockLog = []; bump();
  });

  s.step('tentative goals don’t lock until committed; a lock by hand holds when plan locks are off', () => {
    locks(7);
    P().commitState = [{ kind: 'objective', itemId: FC3, status: 'tentative' }]; bump();
    s.eq('tentative', pick(st(FC3), ['locked', 'tentative']), { locked: false, tentative: true });
    P().commitState = []; P().planLock.on = false; bump();
    s.eq('off: nothing by date', st(FC3).locked, false);
    P().planLockLog = [{ id: 'LK-b-1', objectiveId: FC3, act: 'locked', day: D('2026-10-12'), by: COREY, reason: 'Freeze for the audit' }]; bump();
    s.eq('by hand: locked', pick(st(FC3), ['locked', 'how', 'reason']), { locked: true, how: 'manual', reason: 'Freeze for the audit' });
    s.eq('in words', PLK.lockedLine(st(FC3), TODAY), 'Locked yesterday by Corey Staller: Freeze for the audit'.replace('yesterday', s.ns.F.dayAuto(D('2026-10-12'), TODAY)));
    P().planLockLog = []; delete P().planLock; bump();
  });

  s.step('the version a lock writes: recorded once, pending until then; the engine’s schedule takes gate versions only', () => {
    locks(7);
    const doc = docOf(EL1), x = st(EL1);
    s.eq('EL1 has v1 and v2, nothing for the lock yet', [vsOf(EL1).length, PLK.recorded(vsOf(EL1), x)], [2, false]);
    const pl = PLK.pendingLock(C, { doc: doc, today: TODAY }, EL1);
    s.eq('pending: v3, Locked, from Oct 8', [pl.v, pl.ver.kind, pl.ver.committedDay, pl.ver.pending], [3, 'lock', D('2026-10-08'), true]);
    PLK.ensureBaseline(C.D, doc, P(), objOf(EL1), x);
    PLK.ensureBaseline(C.D, doc, P(), objOf(EL1), x);
    s.eq('written once', vsOf(EL1).map((v) => [v.v, v.kind || '']), [[1, ''], [2, ''], [3, 'lock']]);
    s.eq('with the whole plan', [vsOf(EL1)[2].snapshot.krs.length, vsOf(EL1)[2].snapshot.obj.statement, vsOf(EL1)[2].snapshot.gates.length], [3, objOf(EL1).statement, 5]);
    s.eq('nothing pending now', PLK.pendingLock(C, { doc: doc, today: TODAY }, EL1), null);
    s.eq('a Locked version moves no schedule: v2 is still the revision', RD.planRevision(doc, EL1).v, 2);
    PLK.push(doc, P(), EL1, 'okr', TODAY, COREY, 'x');
    PLK.push(doc, P(), EL1, 'gates', TODAY, COREY, 'y');
    s.eq('nor Key results; Stage-gates does', RD.planRevision(doc, EL1).v, 5);
  });
  s.clean('rules');
}

/* ======================================================================================== Execution */
function execution() {
  fresh();
  const krTab = () => nav({ objId: EL1, tab: 'krs' });
  const gatesTab = () => nav({ objId: EL1, tab: 'gates' });
  const kr = (id) => (s.vals.kr.rows || []).find((r) => r.id === id);
  const gate = (name) => { let g = null; (s.vals.gates.tab.sets || []).forEach((w) => (w.gates || []).forEach((x) => { if (x.name === name) g = x; })); return g; };

  s.step('plan locks off (the sample): no chip, no notes, plan edits as before', () => {
    krTab();
    s.eq('no chip', chip(), null);
    s.eq('no note', s.vals.plk.kr, null);
    s.ok(s.has('Add key result'), 'Add key result');
    s.click('Actions for KR1');
    s.ok(s.has('Edit key result') && s.has('Delete key result'), 'its menu edits');
    s.c.closeMenus(); s.render();
    gatesTab();
    s.ok(s.has('Add gate'), 'Add gate');
    s.eq('the stage-gate history as before', s.vals.gates.hist.rows.map((r) => [r.v, r.tag]), [['v2', 'Live'], ['v1', 'Original']]);
    s.clean('off');
  });

  s.step('on, October 13: EL1 locks Oct 15, and says so on its head and tabs', () => {
    locks(14); krTab();
    s.eq('chip', chip().label, 'Locks Oct 15');
    s.click('Locks Oct 15');
    s.eq('its menu', menuOf().lines.concat(menuOf().items), ['Its key results, stage-gates, statement, dates and owners lock Oct 15 (in 2 days), Q4 2026’s lock date. Until then, change them freely.', 'Plan history', 'Lock now…']);
    s.c.closeMenus(); s.render();
    s.expect('Key results lock Oct 15 (in 2 days), Q4 2026’s lock date. Until then, change them freely; after that, through Revise OKR.');
    s.ok(s.has('Add key result'), 'still open');
    gatesTab();
    s.expect('Stage-gates lock Oct 15 (in 2 days), Q4 2026’s lock date. Until then, change them freely; after that, through Revise plan.');
    s.ok(s.has('Add gate'), 'still open');
    s.eq('one history now, for the whole plan', s.vals.gates.hist.rows.map((r) => [r.v, r.tag]), [['v2', 'Stage-gates, live'], ['v1', 'Original']]);
    s.clean('locks soon');
  });

  s.step('an editor opened before the plan locked can’t save after it: it says how the plan changes now', () => {
    krTab();
    s.click('Actions for KR3'); s.click('Edit key result', { within: 'Actions for KR3' });
    s.type('Statement', 'Hold crossover under 0.8%', { within: 'Editor' });
    P().planLockLog = [{ id: 'LK-tmp-1', objectiveId: EL1, act: 'locked', day: TODAY, by: COREY, reason: '' }]; bump();   // another editor locked it meanwhile
    s.click('Save key result', { within: 'Editor' });
    s.eq('refused in the sheet', [sheetKind(), sheetErr(), docOf(EL1).keyResults.find((r) => r.id === KR3).statement],
      ['kr.edit', 'The plan is locked: key results and their targets change through Revise OKR, with a reason.', 'Hold H₂-in-O₂ crossover under 1% at 30 bar']);
    s.c.closeAllSheets(); P().planLockLog = []; bump();
    s.clean('stale editor');
  });

  s.step('Lock now… (the CTO): the plan as it stands is v3, with the reason; the tabs lock', () => {
    krTab();
    s.click('Locks Oct 15'); s.click('Lock now…');
    s.eq('the sheet', [sheetKind(), s.vals.plk.shLock.title, s.vals.plk.shLock.text], ['plk.lock', 'Lock the plan now', 'Locks its key results, stage-gates, statement, dates and owners now instead of Oct 15, 2026. The plan as it stands is recorded as v3. From then on, changes go through Revise OKR, Revise plan and Edit objective, each with a reason.']);
    s.type('Reason', 'Ahead of the customer review');
    s.click('Lock now', { within: 'Editor' });
    s.eq('done', [sheetKind(), lastToast()], ['', 'Plan locked. Changes to it now go through a revision, with a reason.']);
    const v = vsOf(EL1)[2];
    s.eq('v3: Locked, today, by the CTO, why', [v.v, v.kind, v.committedDay, v.committedBy, v.reason], [3, 'lock', TODAY, COREY, 'Ahead of the customer review']);
    s.eq('the record', P().planLockLog.map((r) => [r.objectiveId, r.act, r.day, r.by, r.reason]), [[EL1, 'locked', TODAY, COREY, 'Ahead of the customer review']]);
    s.eq('chip', chip().label, 'Plan locked, v3');
    s.click('Plan locked, v3');
    s.eq('its menu', menuOf().lines.slice(0, 1).concat(menuOf().items), ['Locked Oct 13 by Corey Staller: Ahead of the customer review', 'Plan history', 'Unlock for re-planning…']);
    s.ok(menuOf().lines.indexOf('Orders it delivers can still add or move their own gates, targets and steps; each change is recorded in Plan history as From orders.') >= 0, 'orders still write it');
    s.c.closeMenus(); s.render();
    s.expect('Locked Oct 13. Check-ins stay open; changes to key results go through Revise OKR.');
    s.clean('locked');
  });

  s.step('locked: plan edits go; check-ins, readings and Connect data stay', () => {
    krTab(); nav({ objId: EL1, tab: 'krs', kr_open: { [KR1]: true, [KR2]: true, [KR3]: true } });
    s.ok(!s.has('Add key result'), 'no Add key result');
    s.eq('KR1’s menu: its history and Connect data only', (s.click('Actions for KR1'), s.all((el) => el.attrs.role === 'menuitem', { within: 'Actions for KR1' }).map(textOf)), ['Activity', 'Connect data']);
    s.c.closeMenus(); s.render();
    s.ok(!s.has('Edit', { tag: 'button', within: 'kr-panel' }), 'no Edit under a key result');
    s.ok(!s.has('High-frequency resistance', { tag: 'button' }), 'a KPI’s name no longer opens its editor');
    s.ok(s.has('Readings for High-frequency resistance'), 'its readings do');
    s.click('Readings for High-frequency resistance');
    s.ok(!!s.c.state.kpi_rd, 'its readings open, to add to');
    s.type('Progress of KR2', '90');
    s.eq('a % check-in', (docOf(EL1).keyResults.find((r) => r.id === KR2) || {}).progress, 90);
    s.eq('neither is a version', vsOf(EL1).length, 3);
    gatesTab();
    s.ok(!s.has('Add gate') && !s.has('Add workstream'), 'no Add gate, no Add workstream');
    s.expect('Locked Oct 13. Marking gates passed and readings stay open; gates, dates, workstreams and targets change through Revise plan. Orders still add and move their own gates and targets; each change is recorded in Plan history.');
    const g = gate('Durability screen, 500 h');
    s.eq('a gate: no plan edits, Mark complete and Connect data stay', [g.canEdit, g.hasMenu, g.canMark], [false, true, true]);
    s.click(g.menuLabel);
    s.eq('its menu', s.all((el) => el.attrs.role === 'menuitem', { within: g.menuLabel }).map(textOf), ['Connect data', 'Activity']);
    s.c.closeMenus(); s.render();
    s.click('Durability screen, 500 h', { tag: 'button' });
    const e = s.vals.gates.shEdit;
    s.eq('its sheet: plan fields read-only, status and passed date open', [e.pro, e.ro, e.canDelete, e.canAddPred, e.plkNote], [true, false, false, false, 'The plan is locked: its name, date, workstream, targets, predecessors, intention and gate ID change through Revise plan. Its passed date and status stay open.']);
    s.expect(e.plkNote);
    s.type('Planned date', '2026-12-30');                       // a stale or forced edit: not saved
    s.click('In progress', { within: 'Status' });
    s.click('Save gate');
    const sg = docOf(EL1).stageGates.find((x) => x.name === 'Durability screen, 500 h');
    s.eq('saved: the status, not the date', [sg.status, sg.plannedDate, lastToast()], ['active', D('2026-11-13'), 'Gate saved.']);
    s.eq('no version for it', vsOf(EL1).length, 3);
    s.clean('locked tabs');
  });

  s.step('Revise OKR: one revision of the key results, checked, committed as v4 with its reason', () => {
    krTab();
    s.click('Revise OKR', { within: 'Key results' });
    const rv = () => s.vals.plk.shRv;
    s.eq('the sheet', [sheetKind(), rv().title, rv().sub, rv().intro], ['plk.rv', 'Revise OKR', objOf(EL1).statement + ', v3 to v4',
      'The plan is locked, so its key results change here. What you commit becomes v4 in Plan history, with your reason. Check-ins and readings don’t need a revision.']);
    s.eq('its key results', rv().krs.map((r) => [r.tag, r.typeWord, r.kpis.map((k) => k.name + ' ' + k.dirWord + ' ' + k.target)]),
      [['KR1', 'KPI-based', ['Cell voltage at 2 A/cm² at most 1.85', 'High-frequency resistance at most 60']], ['KR2', '% completion', []], ['KR3', 'KPI-based', ['H₂ in O₂ at most 1']]]);
    s.eq('nothing yet', rv().counts, 'No changes yet');
    s.click('Commit as v4');
    s.eq('nothing to commit', sheetErr(), 'Nothing has changed yet.');
    s.click('Remove KR2');
    s.eq('a key result to remove', [rv().krs[1].isDel, rv().krs[1].delNote, rv().counts], [true, 'Will be removed. Earlier versions keep it.', '1 key result removed']);
    s.click('Keep KR2');
    s.click('Close', { within: 'Editor' });
    s.eq('closing drops the draft', [sheetKind(), s.c.state.plk_rv], ['', null]);
    s.click('Revise OKR', { within: 'Key results' });
    s.type('KR2 statement', 'x');
    s.click('Cancel', { within: 'Editor' });
    s.eq('so does Cancel', [sheetKind(), s.c.state.plk_rv], ['', null]);
    s.click('Revise OKR', { within: 'Key results' });
    s.type('KR1 High-frequency resistance target', 'sixty-five');
    s.type('KR2 statement', 'Validate the accelerated stress-test protocol v3');
    s.click('Add KPI', { within: 'rv-' + KR1 });
    s.type('KR1 new KPI target', '0.5');
    s.type('KR1 new KPI name', 'Stack leak rate');
    s.type('KR1 new KPI unit', 'sccm');
    s.type('KR1 new KPI direction', 'down');
    s.type('Add a key result, measured by', 'milestone');
    s.type('New 1 statement', 'Publish the durability report');
    s.type('New 1 step name', 'Draft reviewed');
    s.type('New 1 step Draft reviewed due', '2026-12-04');
    s.click('Add step', { within: 'rv-NEWKR-' + rv().krs[3].k.replace('rv-NEWKR-', '') });
    s.type('New 1 step name', 'Spare step', { nth: 1 });
    s.click('Remove step Spare step of New 1');

    s.click('Remove H₂ in O₂ from KR3');
    s.eq('what it will record', rv().counts, '1 key result added, 1 restated, 1 target changed, 1 KPI added, 1 KPI removed');
    s.click('Commit as v4');
    s.eq('a bad target', sheetErr(), 'Use a number for the target of High-frequency resistance in KR1, like 1.85.');
    s.type('KR1 High-frequency resistance target', '65');
    s.type('New 1 step Draft reviewed weight', 'abc');
    s.click('Commit as v4');
    s.eq('a bad weight', sheetErr(), 'Use a number for the weight of “Draft reviewed”, like 25, or leave it blank to share what is left.');
    s.type('New 1 step Draft reviewed weight', '');
    s.click('Commit as v4');
    s.eq('a reason, required', sheetErr(), 'Say why the plan changes: the reason is recorded with v4.');
    s.eq('the was', rv().krs[0].kpis[1].was, 'was at most 60 mΩ·cm²');
    s.type('Why the plan changes', 'HFR target too tight for the new PTL; crossover moves to the gates');
    s.click('Commit as v4');
    s.eq('committed', [sheetKind(), lastToast()], ['', 'Key results revised as v4.']);
    const doc = docOf(EL1), v = vsOf(EL1)[3];
    s.eq('v4: Key results, by the CTO, why', [v.v, v.kind, v.committedBy, v.reason], [4, 'okr', COREY, 'HFR target too tight for the new PTL; crossover moves to the gates']);
    s.eq('the plan changed', [doc.kpis.find((k) => k.id === HFR).target, doc.keyResults.find((r) => r.id === KR2).statement, doc.kpis.some((k) => k.id === 'KPI-EL-2026Q4-01-3-1')],
      [65, 'Validate the accelerated stress-test protocol v3', false]);
    const nk = doc.kpis.find((k) => k.name === 'Stack leak rate');
    s.eq('the new KPI', [nk.hostId, nk.direction, nk.target, nk.unit, nk.targetType, nk.isDefiner], [KR1, 'down', 0.5, 'sccm', 'demonstration', true]);
    const nr = doc.keyResults.find((r) => r.statement === 'Publish the durability report');
    s.eq('the new key result', [nr.id, nr.trackingType, nr.creditMode, nr.steps], ['KR-EL-2026Q4-01-4', 'milestone', 'binary', [{ id: 'ST-1', name: 'Draft reviewed', weight: null, due: '2026-12-04', completion: 0 }]]);
    s.eq('the version holds it', v.snapshot.krs.map((r) => r.id), [KR1, KR2, KR3, 'KR-EL-2026Q4-01-4']);
    nav({ objId: EL1, tab: 'krs' });
    s.eq('revised key results say so', [kr(KR1).revText, kr(KR2).revText, kr(KR3).revText, kr('KR-EL-2026Q4-01-4').revText], ['Revised in v4', 'Revised in v4', 'Revised in v4', 'Revised in v4']);
    s.eq('and how', kr(KR1).revTitle, 'KR1 High-frequency resistance: target at most 60 mΩ·cm² to at most 65 mΩ·cm²; KR1: KPI added, Stack leak rate, at most 0.5 sccm (v4, Oct 13)');
    s.clean('revised');
  });

  s.step('Plan history: every version, its kind, who, when, why, what changed; View and Compare', () => {
    krTab();
    s.click('Plan history', { within: 'Key results' });
    const h = s.vals.plk.shHist;
    s.eq('head', [h.title, h.sub, h.lock, h.count], ['Plan history', objOf(EL1).statement, 'Locked Oct 13 by Corey Staller: Ahead of the customer review', '4 versions']);
    s.eq('rows', h.rows.map((r) => [r.v, r.tag, r.reason, r.date, r.chips.map((c) => c.t), r.cmpLabel]), [
      ['v4', 'Key results', 'HFR target too tight for the new PTL; crossover moves to the gates', 'Committed Oct 13, 2026 by Corey Staller', ['1 key result added', '1 restated', '1 target changed', '1 KPI added', '1 KPI removed'], 'Compare to v3'],
      ['v3', 'Locked', 'Ahead of the customer review', 'Locked Oct 13, 2026 by Corey Staller', ['Plan locked'], 'View'],
      ['v2', 'Stage-gates', 'The leak-test rebuild pushed the 500 h screen a week; added a failure-mode review before close-out.', 'Committed Oct 6, 2026', ['1 gate added', '2 moved'], 'Compare to v1'],
      ['v1', 'Original', 'plan as first committed', 'Committed Sep 28, 2026', [], 'View']]);
    s.click('Compare to v3');
    const c = s.vals.plk.shCmp;
    s.eq('compare', [c.title, c.sub, c.reason, c.lines.map((l) => l.t)], ['v4 compared to v3', 'Key results, Oct 13, 2026 by Corey Staller', '“HFR target too tight for the new PTL; crossover moves to the gates”', [
      'Key results', 'KR1 High-frequency resistance: target at most 60 mΩ·cm² to at most 65 mΩ·cm²', 'KR1: KPI added, Stack leak rate, at most 0.5 sccm', 'KR2 restated: “Validate the accelerated stress-test protocol v2” to “Validate the accelerated stress-test protocol v3”',
      'KR3: KPI removed, H₂ in O₂ crossover', 'Added KR-M1 “Publish the durability report”']]);   // a version keeps a KPI’s own name
    s.click('Back');
    s.click('View', { nth: 0 });
    const w = s.vals.plk.shCmp;
    s.eq('v3 as it locked', [w.title, w.lines.slice(0, 4).map((l) => l.t)], ['v3, the plan as it locked', ['Objective', objOf(EL1).statement, 'Planned Oct 1, 2026 to Dec 18, 2026, Q4 2026', 'Owners: Toru Hayashi']]);
    s.ok(w.lines.some((l) => l.t === 'High-frequency resistance: at most 60 mΩ·cm²') && w.lines.some((l) => l.t === 'Durability screen, 500 h, Nov 13, 2026'), 'its key results and gates');
    s.click('Close', { within: 'Editor' });
    s.eq('Close closes the compare, back to the history', sheetKind(), 'plk.hist');
    s.click('Compare to v3');
    s.click('Done', { within: 'Editor' });
    s.click('Revise OKR', { within: 'Editor' });
    s.eq('the history’s Revise OKR', sheetKind(), 'plk.rv');
    s.click('Cancel', { within: 'Editor' });
    s.click('Plan history', { within: 'Key results' });
    s.click('Revise plan', { within: 'Editor' });
    s.eq('and its Revise plan', sheetKind(), 'gates.revise');
    s.c.closeAllSheets(); s.render();
    s.click('Plan history', { within: 'Key results' });
    s.click('Done', { within: 'Editor' });
    s.click('Plan history', { within: 'Key results' });
    s.click('Close', { within: 'Editor' });
    s.eq('closed', sheetKind(), '');
    s.click('key:act.open'); s.click('key:act.compare', { nth: 0 });      // from what changed on the objective (December 22)
    s.eq('opened from there', sheetKind(), 'plk.hist');
    s.click('Back', { within: 'Editor' });
    s.eq('Back goes there', sheetKind(), 'act.list');
    s.c.closeAllSheets(); s.render();
    gatesTab();
    s.eq('Execution’s Plan history under the gates is the same history', s.vals.gates.hist.rows.map((r) => [r.v, r.tag]), [['v4', 'Key results, live'], ['v3', 'Locked'], ['v2', 'Stage-gates'], ['v1', 'Original']]);
    s.clean('history');
  });

  s.step('Revise plan on a locked plan: a reason, kind Stage-gates, moves the schedule', () => {
    gatesTab();
    s.click('Revise plan', { within: 'gates-history' });
    s.type('Planned date, Durability screen, 500 h', '2026-11-20', { within: 'Editor' });
    s.click('Commit v5', { within: 'Editor' });
    s.eq('a reason, required', sheetErr(), 'The plan is locked: say why it changes. The reason is recorded with the revision.');
    s.type('Why this revision', 'Rig time moved a week', { within: 'Editor' });
    s.click('Commit v5', { within: 'Editor' });
    const v = vsOf(EL1)[4];
    s.eq('v5', [v.v, v.kind, v.reason, lastToast()], [5, 'gates', 'Rig time moved a week', 'Revised plan committed as v5.']);
    s.eq('the schedule’s revision', RD.planRevision(docOf(EL1), EL1).v, 5);
    s.expect('Revised plan v5 active since Oct 13.', 'the banner');
    s.clean('revise plan');
  });

  s.step('who may revise (L-1): its owners and division lead, the CTO and CEO; only the CTO and CEO unlock', () => {
    signIn('maya@celadyne.com');
    krTab();
    s.expect('Locked Oct 13. Check-ins stay open; changes to key results go through Revise OKR, by its owners, its division’s lead, the CTO or the CEO.');
    s.ok(!s.has('Revise OKR') && s.has('Plan history', { within: 'Key results' }), 'Maya: Plan history, no Revise OKR');
    s.click('Plan locked, v5');
    s.eq('no Unlock', menuOf().items, ['Plan history']);
    s.c.closeMenus(); s.render();
    s.vals.plk.kr.revise(); s.render();
    s.eq('refused', [sheetKind(), lastToast()], ['', 'Only its owners, its division’s lead, the CTO and the CEO can revise its key results.']);
    gatesTab();
    s.ok(!s.has('Revise plan'), 'no Revise plan');
    signIn('erin@celadyne.com');
    krTab();
    s.ok(!s.has('Revise OKR'), 'Erin leads Fuel Cell, not Electrolyzer: no Revise OKR here');
    signIn('toru@celadyne.com');
    krTab();
    s.ok(s.has('Revise OKR', { within: 'Key results' }), 'Toru (its owner and lead) revises');
    s.click('Plan locked, v5');
    s.eq('but doesn’t unlock', menuOf().items, ['Plan history']);
    s.c.closeMenus(); s.render();
    signIn(COREY);
    s.clean('who');
  });

  s.step('Unlock for re-planning (the CTO, a reason); edits open; Lock again records one Re-planned version', () => {
    krTab();
    s.click('Plan locked, v5'); s.click('Unlock for re-planning…');
    s.eq('the sheet: locked by hand before Oct 15, so an unlock ends on it', s.vals.plk.shLock.text, 'Its owners can then change key results and stage-gates directly, as before the lock. It locks again Oct 15, 2026, Q4 2026’s lock date, or sooner with Lock again. Every change since is recorded then as one revision, with this reason.');
    s.click('Close', { within: 'Editor' });
    s.click('Plan locked, v5'); s.click('Unlock for re-planning…');
    s.click('Unlock', { within: 'Editor' });
    s.eq('a reason, required', sheetErr(), 'Say why it needs re-planning.');
    s.type('Reason', 'Customer moved the durability window');
    s.click('Unlock', { within: 'Editor' });
    s.eq('unlocked', [lastToast(), chip().label, P().planLockLog.map((r) => r.act)], ['Unlocked for re-planning. Lock it again to record the changes as one revision.', 'Unlocked for re-planning', ['locked', 'unlocked']]);
    s.expect('Unlocked for re-planning by Corey Staller until Oct 15 (in 2 days), or until it is locked again. The changes are recorded then as one revision.');
    s.ok(s.has('Add key result'), 'plan edits are back');
    s.click('Actions for KR2'); s.click('Edit key result', { within: 'Actions for KR2' });
    s.type('Statement', 'Validate the stress-test protocol v3 at 80 °C', { within: 'Editor' });
    s.click('Save key result', { within: 'Editor' });
    s.eq('saved directly, no version', [docOf(EL1).keyResults.find((r) => r.id === KR2).statement, vsOf(EL1).length], ['Validate the stress-test protocol v3 at 80 °C', 5]);
    s.click('Unlocked for re-planning'); s.click('Lock again…');
    s.eq('the sheet', s.vals.plk.shLock.text, 'Records every change since it was unlocked as v6 (“Customer moved the durability window”), then locks it.');
    s.click('Lock again', { within: 'Editor' });
    const v = vsOf(EL1)[5];
    s.eq('v6: Re-planned', [v.v, v.kind, v.reason, chip().label], [6, 'replan', 'Customer moved the durability window (unlocked Oct 13 to Oct 13)', 'Plan locked, v6']);
    s.click('Plan locked, v6'); s.click('Plan history');
    s.eq('its row', [s.vals.plk.shHist.rows[0].tag, s.vals.plk.shHist.rows[0].date, s.vals.plk.shHist.rows[0].chips.map((c) => c.t)], ['Re-planned', 'Locked again Oct 13, 2026 by Corey Staller', ['1 restated']]);
    s.c.closeAllSheets(); s.render();
    s.clean('unlock and lock again');
  });

  s.step('an unlock before the lock date ends on it (N-6); its Re-planned version is written with the next change', () => {
    nav({ divId: 'DIV-EL', objId: EL2, tab: 'krs' });
    s.click('Locks Oct 15'); s.click('Lock now…'); s.click('Lock now', { within: 'Editor' });
    s.click('Plan locked, v1'); s.click('Unlock for re-planning…');
    s.eq('it says when it ends', s.vals.plk.shLock.text, 'Its owners can then change key results and stage-gates directly, as before the lock. It locks again Oct 15, 2026, Q4 2026’s lock date, or sooner with Lock again. Every change since is recorded then as one revision, with this reason.');
    s.type('Reason', 'Split the component list'); s.click('Unlock', { within: 'Editor' });
    s.click('Unlocked for re-planning');
    s.eq('the chip says so', menuOf().lines[1], 'It locks again Oct 15 (in 2 days), Q4 2026’s lock date, or sooner with Lock again. The changes since the unlock are recorded then as one revision.');
    s.c.closeMenus(); s.render();
    s.c.D.today = D('2026-10-15'); bump(); nav({ divId: 'DIV-EL', objId: EL2, tab: 'krs' });
    s.eq('Oct 15: locked again, its version pending', [chip().label, menuOf().lines[0]], ['Plan locked, v2', 'Locked again Oct 15, Q4 2026’s lock date, after re-planning (unlocked Oct 13 by Corey Staller).']);
    s.click('Plan history', { within: 'Key results' });
    s.eq('pending row', [s.vals.plk.shHist.rows[0].tag, s.vals.plk.shHist.rows[0].date], ['Re-planned', 'Locked again Oct 15, 2026, recorded with its next change']);
    s.c.closeAllSheets(); s.render();
    s.click('Revise OKR', { within: 'Key results' });
    s.eq('the sheet says v2 goes first', s.vals.plk.shRv.intro, 'The plan is locked, so its key results change here. What you commit becomes v3 in Plan history, with your reason. Check-ins and readings don’t need a revision. The plan as it locked is recorded first, as v2.');
    s.type('KR1 statement', 'Freeze every Tera component drawing');
    s.type('Why the plan changes', 'One drawing set');
    s.click('Commit as v3');
    s.eq('v2 Re-planned (from Oct 15), then v3', vsOf(EL2).map((v) => [v.v, v.kind, v.committedDay, v.reason]), [[1, 'lock', TODAY, 'plan as locked'], [2, 'replan', D('2026-10-15'), 'Split the component list (unlocked Oct 13 to Oct 15)'], [3, 'okr', D('2026-10-15'), 'One drawing set']]);
    s.c.D.today = TODAY; bump();
    s.clean('unlock ends');
  });

  s.step('a time lock: pending until the first change writes it (FC1 locked Oct 8)', () => {
    P().planLock.days = 7; P().planLock.kept = {}; bump();
    nav({ divId: 'DIV-FC', objId: FC1, tab: 'krs' });
    s.eq('chip', chip().label, 'Plan locked, v2');
    s.eq('menu', menuOf().lines[0], 'Locked Oct 8, Q4 2026’s lock date.');
    s.click('Revise OKR', { within: 'Key results' });
    s.type('KR1 statement', 'Run the line at 2 m/min for a week');
    s.type('Why the plan changes', 'Line speed is the real goal');
    s.click('Commit as v3');
    s.eq('v2 Locked from Oct 8, then v3', vsOf(FC1).map((v) => [v.v, v.kind || '', v.committedDay, v.reason]).slice(1), [[2, 'lock', D('2026-10-08'), 'plan as locked on Q4 2026’s lock date'], [3, 'okr', TODAY, 'Line speed is the real goal']]);
    P().planLock.days = 14; bump();
    s.clean('time lock');
  });

  s.step('running into a new quarter: re-opened until its lock date, then one Locked version of what changed (L-3, N-3)', () => {
    const o = objOf(FC2);
    o.quarter = '2026Q3'; o.plannedStart = D('2026-08-17'); s.c.D.today = D('2026-08-31'); bump();
    try { reopened(o); } finally { o.quarter = '2026Q4'; o.plannedStart = D('2026-10-05'); s.c.D.today = TODAY; bump(); }
  });
  function reopened(o) {
    nav({ divId: 'DIV-FC', objId: FC2, tab: 'krs' });
    s.click('Plan locked, v1');
    s.eq('Aug 31: locked, 14 days after it started', menuOf().lines[0], 'Locked Aug 31, 14 days after it started (it started after Q3 2026’s lock date, Jul 15).');
    s.eq('and runs into Q4', menuOf().lines[2], 'It runs into Q4 2026: it re-opens Oct 1 and locks again Oct 15.');
    s.c.closeMenus(); s.render();
    s.click('Revise OKR', { within: 'Key results' });
    s.type('KR1 statement', 'Find where the AST degradation starts');
    s.type('Why the plan changes', 'Narrower first');
    s.click('Commit as v2');
    s.eq('v1 Locked (Aug 31), v2 Key results', vsOf(FC2).map((v) => [v.v, v.kind, v.committedDay]), [[1, 'lock', D('2026-08-31')], [2, 'okr', D('2026-08-31')]]);
    s.c.D.today = D('2026-10-05'); bump(); nav({ divId: 'DIV-FC', objId: FC2, tab: 'krs' });
    s.eq('Oct 5: re-opened', chip().label, 'Re-opened until Oct 15');
    s.expect('Re-opened for Q4 2026 until Oct 15 (in 10 days): change key results freely. What changes is recorded as one version when it locks again.');
    s.click('Actions for KR1'); s.click('Edit key result', { within: 'Actions for KR1' });
    s.type('Statement', 'Find where and when the AST degradation starts', { within: 'Editor' });
    s.click('Save key result', { within: 'Editor' });
    s.click('Re-opened until Oct 15');
    s.eq('what changed since it re-opened', menuOf().lines[1], 'Changed since Oct 1: 1 restated. Recorded as one version when it locks.');
    s.eq('the CTO may lock it now', menuOf().items, ['Plan history', 'Lock now…']);
    s.c.closeMenus(); s.render();
    s.c.D.today = D('2026-10-15'); bump(); nav({ divId: 'DIV-FC', objId: FC2, tab: 'krs' });
    s.click('Plan history', { within: 'Key results' });
    const r = s.vals.plk.shHist.rows[0];
    s.eq('Oct 15: v3, Locked, with what changed while re-opened', [r.v, r.tag, r.reason, r.date, r.chips.map((c) => c.t), r.cmpLabel, r.hasCmp2, r.cmp2Label],
      ['v3', 'Locked', 'plan as locked for Q4 2026, after re-opening Oct 1', 'Locked Oct 15, 2026, recorded with its next change', ['Plan locked', '1 restated'], 'View', true, 'Compare to v2']);
    s.click('Compare to v2', { nth: 0 });
    s.eq('compare', s.vals.plk.shCmp.lines.map((l) => l.t), ['Key results', 'KR1 restated: “Find where the AST degradation starts” to “Find where and when the AST degradation starts”']);
    s.c.closeAllSheets(); s.render();
    s.clean('re-opened');
  }

  s.step('unlocking a time lock writes its Locked version first; a division lead who isn’t its owner revises it', () => {
    P().planLock.days = 7; bump();
    try {
      nav({ divId: 'DIV-FC', objId: FC2, tab: 'krs' });
      const n2 = vsOf(FC2).length;
      s.click(chip().label); s.click('Unlock for re-planning…');
      s.type('Reason', 'Wider sample'); s.click('Unlock', { within: 'Editor' });
      s.eq('the Locked version from Oct 8, then the record', [vsOf(FC2).slice(n2).map((v) => [v.kind, v.committedDay]), P().planLockLog.filter((r) => r.objectiveId === FC2).map((r) => r.act)], [[['lock', D('2026-10-08')]], ['unlocked']]);
      s.click('Unlocked for re-planning'); s.click('Lock again…'); s.click('Lock again', { within: 'Editor' });
      s.eq('then Re-planned', vsOf(FC2).slice(-1)[0].kind, 'replan');
      signIn('erin@celadyne.com');
      nav({ divId: 'DIV-FC', objId: FC2, tab: 'krs' });
      s.ok(s.has('Revise OKR', { within: 'Key results' }), 'Erin leads Fuel Cell: she revises Maya’s objective');
    } finally { signIn(COREY); P().planLock.days = 14; bump(); }
    s.clean('unlock a time lock');
  });

  s.step('orders into a locked plan go ahead and are recorded From orders (N-7)', () => {
    nav({ divId: 'DIV-EL', objId: EL1, tab: 'orders' });
    const n0 = vsOf(EL1).length;
    s.click(/1038/, { tag: 'button' });
    s.click('Track it now');
    const v = vsOf(EL1)[n0];
    s.eq('recorded', [vsOf(EL1).length, v.kind, v.committedBy, v.reason], [n0 + 1, 'orders', COREY, 'PO-1038 (Ridgeline Power): 1 workstream added, 3 gates added, with 2 targets']);
    s.c.closeAllSheets(); s.render();
    nav({ divId: 'DIV-EL', objId: EL1, tab: 'gates' });
    s.eq('its row', [s.vals.gates.hist.rows[0].tag, s.vals.gates.hist.rows[0].date], ['From orders, live', 'Recorded Oct 13, 2026, from a change by Corey Staller']);
    s.clean('orders');
  });

  s.step('stale and hidden paths on a locked plan are refused, saying how it changes', () => {
    gatesTab();
    s.vals.gates.tab.addGate(); s.render();
    s.eq('Add gate', [sheetKind(), lastToast()], ['', 'The plan is locked: stage-gates, their dates and targets change through Revise plan, with a reason.']);
    s.ns.KPI.openTarget(s.c, s.c.ctx, { type: 'keyResult', id: KR1 }, null); s.render();
    s.eq('a KPI', [sheetKind(), lastToast()], ['', 'The plan is locked: key results and their targets change through Revise OKR, with a reason.']);
    s.ns.KPI.openLink(s.c, s.c.ctx, { type: 'stageGate', id: 'SG-EL-2026Q4-01-3' }); s.render();
    s.eq('a gate’s linked KPI', sheetKind(), '');
    s.ns.KPI.openTarget(s.c, s.c.ctx, { type: 'task', id: 'T-1' }, null); s.render();
    s.eq('a task’s KPI is no plan: it opens', sheetKind(), 'kpi.target');
    s.c.closeAllSheets(); s.render();
    s.clean('refused');
  });

  s.step('read-only shows the lock and offers nothing', () => {
    nav({ divId: 'DIV-EL', objId: EL1, tab: 'krs', ro: true });
    s.click('Plan locked, v7');
    s.eq('read-only: Plan history only', menuOf().items, ['Plan history']);
    s.ok(!s.has('Revise OKR'), 'no Revise OKR');
    nav({ ro: false });
    s.clean('tentative and read-only');
  });

  s.step('Revise OKR on a range target: typed as two numbers, kept as a range', () => {
    const k = docOf(EL1).kpis.find((x) => x.id === 'KPI-EL-2026Q4-01-1-1');
    k.direction = 'range'; k.target = { lo: 1.7, hi: 1.9 }; bump();   // stored as a range
    nav({ divId: 'DIV-EL', objId: EL1, tab: 'krs' });
    s.click('Revise OKR', { within: 'Key results' });
    const row = () => s.vals.plk.shRv.krs[0].kpis[0];
    s.eq('shown as a range', [row().dirWord, row().target, row().tPh], ['between', '1.7–1.9', 'e.g. 6–10']);
    s.type('KR1 Cell voltage at 2 A/cm² target', '1.6');
    s.type('Why the plan changes', 'Wider window for the new membrane');
    s.click('Commit as v8');
    s.eq('one number is no range', sheetErr(), 'Use two numbers for the range of Cell voltage at 2 A/cm² in KR1, like 6–10.');
    s.type('KR1 Cell voltage at 2 A/cm² target', '1.85-1.6');
    s.click('Commit as v8');
    s.eq('kept as a range, low to high', [k.direction, k.target, k.rangeSpec, vsOf(EL1).slice(-1)[0].kind], ['range', { lo: 1.6, hi: 1.85 }, { mode: 'minmax' }, 'okr']);
    s.click('Plan history', { within: 'Key results' });
    s.click('Compare to v7');
    /* v7 recorded the target as it was then (the range above was stored outside any version) */
    s.ok(s.vals.plk.shCmp.lines.some((l) => l.t === 'KR1 Cell voltage at 2 A/cm²: target at most 1.85 V to between 1.6–1.85 V'), 'compare says so');
    s.c.closeAllSheets(); s.render();
    s.clean('range');
  });
}

/* ======================================================================================== Sales */
function sales() {
  fresh();
  const krTab = () => nav({ objId: BD, tab: 'krs' });
  s.step('Sales: a locked plan, Revise OKR on milestone steps (the Locked version first)', () => {
    locks(7); krTab();
    s.eq('chip', chip().label, 'Plan locked, v1');
    /* December 21 (R-3): Sales revises a locked plan's stage-gates in Revise plan too */
    s.ok(menuOf() && menuOf().lines[1].indexOf('stage-gates through Revise plan, each with a reason') > 0, 'Sales says Revise plan');
    s.click('Revise OKR', { within: 'Key results' });
    s.eq('tagged as the tab tags them', s.vals.plk.shRv.krs.map((x) => x.tag), s.vals.kr.rows.map((x) => x.tag));
    s.eq('a milestone one first: KR-M1, then KR2', s.vals.plk.shRv.krs.map((x) => x.tag), ['KR-M1', 'KR2']);
    const r = s.vals.plk.shRv.krs.find((x) => x.tag === 'KR-M1');
    s.eq('its steps', r.steps.map((x) => [x.name, x.due, x.off]), [['Teton Valley Utility signed', '2026-10-15', false], ['Second utility signed', '2026-11-20', false], ['Third utility signed', '2026-12-18', false]].slice(0, r.steps.length));
    s.type('KR-M1 step Second utility signed due', '2026-12-04');
    s.click('Add step', { within: 'rv-KR-BD-2026Q4-01-1' });
    s.type('KR-M1 step name', 'Board approves the pilot tariff', { nth: r.steps.length });
    s.type('Why the plan changes', 'The second utility’s board meets in December');
    s.click('Commit as v2');
    s.eq('v1 Locked, v2 Key results', vsOf(BD).map((v) => [v.v, v.kind]), [[1, 'lock'], [2, 'okr']]);
    const k = docOf(BD).keyResults.find((x) => x.id === 'KR-BD-2026Q4-01-1');
    s.eq('steps: moved and added, completion kept', k.steps.map((x) => [x.id, x.name, x.due, x.completion]).slice(0, 2).concat([k.steps.slice(-1).map((x) => [x.name, x.completion])[0]]),
      [['ST-1', 'Teton Valley Utility signed', '2026-10-15', 100], ['ST-2', 'Second utility signed', '2026-12-04', k.steps[1].completion], ['Board approves the pilot tariff', 0]]);
    s.clean('sales revise okr');
  });
  s.step('Sales: Build revised plan on a locked plan needs a reason and is recorded; compare in the sheet', () => {
    nav({ objId: BD, tab: 'gates' });
    s.ok(!s.has('Add gate'), 'no Add gate');
    s.ok(!!s.vals.gates.tab.cu, 'BD has a revised plan active: its banner’s Build revised plan re-commits');
    s.click('key:gates.cuRecommit', { within: 'gates-panel' });
    s.eq('the sheet asks why', [sheetKind(), s.vals.gates.shRec.locked], ['gates.recommit', true]);
    s.type('New commitment for ' + s.vals.gates.shRec.rows[0].label, '2026-11-13');
    s.click('Enact plan revision');
    s.eq('a reason, required', sheetErr(), 'The plan is locked: say why it changes. The reason is recorded with the revision.');
    s.type('Why the plan changes', 'The study needs the utility’s load data');
    s.click('Enact plan revision');
    s.eq('v3 Stage-gates', vsOf(BD).map((v) => [v.v, v.kind, v.reason]).slice(2), [[3, 'gates', 'The study needs the utility’s load data']]);
    nav({ objId: BD, tab: 'gates' });
    s.click('Plan history', { within: 'gates-panel' });
    s.eq('rows', s.vals.plk.shHist.rows.map((x) => [x.v, x.tag, x.cmpLabel]), [['v3', 'Stage-gates', 'Compare to v2'], ['v2', 'Key results', 'Compare to v1'], ['v1', 'Locked', 'View']]);
    s.click('Compare to v2');
    /* a Stage-gates version opens the stage-gate Compare, as in Execution (December 21) */
    s.eq('compare', [sheetKind(), s.vals.gates.shCmp.lines.map((l) => l.t)], ['gates.cmp', ['Interconnection study scoped: Nov 6, 2026 to Nov 13, 2026 (+7 days)']]);
    s.c.closeAllSheets(); s.render();
    s.clean('sales revise plan');
  });
  s.step('Sales: who may build a revised plan on a locked plan', () => {
    signIn('maya@celadyne.com');
    nav({ objId: BD, tab: 'gates' });
    s.ok(!s.has('Build revised plan', { within: 'gates-panel' }) && !s.has('Revise plan', { within: 'gates-panel' }), 'not Maya');
    signIn('sam@celadyne.com');
    nav({ objId: BD, tab: 'gates' });
    s.ok(!s.has('Build revised plan') || s.vals.gates.tab.cu, 'Sam: the active revision’s Revise instead');
    s.ok(s.vals.gates.tab.cu && s.vals.gates.tab.cu.canEdit, 'Sam may revise it');
    signIn(COREY);
    s.clean('sales who');
  });
}

/* ======================================================================================== Planning */
function planning() {
  fresh();
  const panel = () => s.vals.plk.panel;
  const go = (tab) => s.click(tab, { tag: 'button', within: 'Views' });
  s.step('off: no Plan locks panel; Settings offers it to the CTO and CEO only', () => {
    s.eq('no panel', panel(), null);
    s.ok(!s.see('Plan locks'), 'not on the Overview');
    signIn('toru@celadyne.com');
    s.click('Settings');
    s.eq('a lead sees it, can’t change it', [s.vals.plk.settings.off, s.vals.plk.settings.who], [true, 'Only the CTO and CEO can change this (Corey Staller and Dana Whitcomb).']);
    s.vals.plk.settings.toggle({ target: { checked: true } }); s.render();
    s.eq('refused', [P().planLock, lastToast()], [undefined, 'Planning changes are made by the CTO and CEO (Corey Staller and Dana Whitcomb).']);
    s.c.closeAllSheets(); s.render();
    signIn(COREY);
    s.clean('off');
  });
  s.step('the CTO turns it on: lock dates by quarter; a change to the days keeps the quarter under way', () => {
    s.click('Settings');
    s.eq('quarters', s.vals.plk.settings.quarters.map((q) => [q.label, q.dayText, q.when]), [['Q4 2026', 'Oct 15, 2026', 'in 2 days'], ['Q1 2027', 'Jan 15, 2027', 'in 94 days'], ['Q2 2027', 'Apr 15, 2027', 'in 184 days']]);
    s.check('Lock every objective’s plan on its quarter’s lock date', true);
    s.eq('on', [P().planLock.on, P().planLock.days, P().planLock.since, P().planLock.by, lastToast()], [true, 14, TODAY, COREY, 'Plans now lock on each quarter’s lock date. Objectives past theirs locked today.']);
    s.type('Days after the quarter starts', '7');
    s.eq('days', [P().planLock.days, P().planLock.kept, lastToast()], [7, { '2026Q4': D('2026-10-15') }, 'Quarters from Q1 2027 lock 7 days after they start. Q4 2026 keeps Oct 15.']);
    s.eq('quarters now', s.vals.plk.settings.quarters.map((q) => [q.label, q.dayText, q.hasNote]), [['Q4 2026', 'Oct 15, 2026', true], ['Q1 2027', 'Jan 8, 2027', false], ['Q2 2027', 'Apr 8, 2027', false]]);
    s.expect('Last changed by Corey Staller, today.'.replace('today', s.ns.F.dayAuto(TODAY, TODAY)));
    s.c.closeAllSheets(); s.render();
    s.clean('on');
  });
  s.step('the Overview’s Plan locks: still open, Lock Q4 2026 now… writes every Locked version', () => {
    go('Overview');
    s.eq('lede', panel().lede, 'Q4 2026 locks Oct 15 (in 2 days). 0 of 6 objectives locked.');
    s.eq('still open', panel().open.map((x) => x.name), ['Run full roll-to-roll membrane production', 'Root-cause AST degradation', 'Show a 20% RH polarization-curve gain', 'Qualify the 10-cell short stack for durability testing', 'Lock Tera 25-30-R5 components', 'Close three utility pilot agreements']);
    s.eq('a row', panel().open[3].sub, 'Toru, locks Oct 15 (in 2 days)');
    s.click('Lock now…', { nth: 5 });
    s.eq('one, from its row', [s.vals.plk.shLock.title, s.vals.plk.shLock.sub], ['Lock the plan now', 'Close three utility pilot agreements']);
    s.click('Close', { within: 'Editor' });
    s.eq('closed', sheetKind(), '');
    s.click('Lock now…', { nth: 5 });
    s.click('Lock now', { within: 'Editor' });
    s.eq('locked', [lastToast(), panel().lede], ['Plan locked. Changes to it now go through a revision, with a reason.', 'Q4 2026 locks Oct 15 (in 2 days). 1 of 6 objectives locked.']);
    s.click('Lock Q4 2026 now…');
    s.eq('the sheet', [s.vals.plk.shLock.title, s.vals.plk.shLock.sub, s.vals.plk.shLock.go], ['Lock Q4 2026 now', '5 objectives still open', 'Lock 5 objectives']);
    s.type('Reason', 'Plans agreed at the review');
    s.click('Lock 5 objectives');
    s.eq('done', [lastToast(), panel().lede, panel().open.length], ['5 objectives locked.', 'Q4 2026 locks Oct 15 (in 2 days). 6 of 6 objectives locked.', 0]);
    s.eq('their Locked versions, in their divisions’ documents', [EL1, FC1, BD].map((id) => { const v = vsOf(id).slice(-1)[0]; return [id, v.kind, v.reason, v.committedBy]; }),
      [[EL1, 'lock', 'Plans agreed at the review', COREY], [FC1, 'lock', 'Plans agreed at the review', COREY], [BD, 'lock', 'plan as locked', COREY]]);
    s.eq('nothing listed as revised', [panel().noRev, panel().revHead], [true, 'Revised since locking, Q4 2026']);
    s.clean('panel');
  });
  s.step('Edit objective on a locked objective: what it records, a reason required, the next version (L-8, N-4)', () => {
    go('Structure');
    s.click('More actions for ' + objOf(EL1).statement); s.click('Edit');
    const pk = () => s.vals.ped.edit.plk;
    s.eq('the note', pk().text, 'Locked Oct 13. A change to its statement, quarter, planned dates or owners is recorded in Plan history as v4, with your reason.');
    s.expect(pk().text);
    s.type('Planned end', '2027-01-29');
    s.eq('what changes', [pk().changed, pk().summary, pk().qNote], [true, 'Planned end: Dec 18, 2026 to Jan 29, 2027', 'It now runs into Q1 2027: it re-opens Jan 1 and locks again on Q1 2027’s lock date, Jan 8.']);
    s.click('Save objective', { tag: 'button' });
    s.eq('a reason, required', sheetErr(), 'The objective is locked: say why it changes. The reason is recorded in Plan history.');
    s.type('Why it changes', 'The endurance hold runs into January');
    s.click('Save objective', { tag: 'button' });
    const v = vsOf(EL1).slice(-1)[0];
    s.eq('v4 Objective', [lastToast(), v.v, v.kind, v.reason, v.snapshot.obj.plannedEnd], ['Objective saved. Recorded as v4 in Plan history.', 4, 'objective', 'The endurance hold runs into January', D('2027-01-29')]);
    s.click('More actions for ' + objOf(FC1).statement); s.click('Edit');
    s.click('Save objective', { tag: 'button' });
    s.eq('nothing the lock covers changed: no reason, no version', [sheetKind(), vsOf(FC1).slice(-1)[0].kind], ['', 'lock']);
    go('Overview');
    s.eq('listed as revised', panel().rev.map((x) => [x.name, x.v, x.kind, x.chips.map((c) => c.t)]), [[objOf(EL1).statement, 'v4', 'Objective', ['Dates moved']]]);
    s.eq('and what runs on', panel().runOn, '1 objective run into Q1 2027: “Qualify the 10-cell short stack for durability testing”. It re-opens Jan 1, 2027 and locks again Jan 8, 2027.');
    s.clean('edit objective');
  });
  s.step('the Gantt: a locked objective’s bar doesn’t drag; its details say why (N-5)', () => {
    go('Gantt');
    const hit = (k) => s.find((el) => el.tag === 'button' && !!el.on.onClick && /pgt-(bar|mk|gbar|kbspan)/.test(el.attrs.class || ''), { within: k });
    s.ok(!hit('objective:' + EL1).on.onPointerDown, 'no drag on a locked bar');
    s.fire(hit('objective:' + EL1), 'onClick');
    const f = {}; (s.vals.pgt.pop ? s.vals.pgt.pop.facts : []).forEach((x) => { f[x.k] = x.v; });
    s.eq('its fact', f.Plan, 'Locked Oct 13, 2026. Its dates change in Edit objective, with a reason.');
    s.ok(!s.has('Week later', { within: 'gantt-details' }), 'no Week later');
    s.ns.PGT.shift(s.c, 'objective', EL1, 7); s.render();
    s.eq('a forced shift is refused', [objOf(EL1).plannedStart, lastToast()], [D('2026-10-01'), 'The plan is locked: its statement, quarter, dates and owners change in Edit objective, in Planning, with a reason.']);
    s.clean('gantt');
  });
  s.step('unlocked from Execution: listed with Lock again…, which records the Re-planned version from here', () => {
    P().planLockLog.push({ id: 'LK-' + FC1 + '-9', objectiveId: FC1, act: 'unlocked', day: TODAY, by: COREY, reason: 'Wider web' }); bump();
    go('Overview');
    s.eq('listed', panel().unl.map((x) => [x.name, x.sub]), [[objOf(FC1).statement, 'Unlocked today by Corey Staller: Wider web Locks again Oct 15 (in 2 days).'.replace('today', s.ns.F.dayAuto(TODAY, TODAY))]]);
    s.click('Lock again…');
    s.click('Lock again', { within: 'Editor' });
    s.eq('Re-planned, in Fuel Cells’ document', vsOf(FC1).slice(-1).map((v) => [v.kind, v.reason]), [['replan', 'Wider web (unlocked Oct 13 to Oct 13)']]);
    s.clean('lock again');
  });
  s.step('turned off: plans stop locking by date; the ones locked stay locked', () => {
    fresh(); locks(7);
    s.click('Settings');
    s.check('Lock every objective’s plan on its quarter’s lock date', false);
    s.eq('off', [P().planLock.on, lastToast()], [false, 'Plans no longer lock on their own. Ones locked stay locked.']);
    s.eq('each kept as a lock from its day', P().planLockLog.filter((r) => r.objectiveId === FC1 || r.objectiveId === FC2).map((r) => [r.objectiveId, r.act, r.day, r.how]), [[FC1, 'locked', D('2026-10-08'), 'time'], [FC2, 'locked', D('2026-10-08'), 'time']]);
    s.eq('one not locked yet (FC3 started Oct 12: Oct 19) stays open', [P().planLockLog.some((r) => r.objectiveId === FC3), s.ns.PLK.state(s.c, objOf(FC3), TODAY).locked], [false, false]);
    s.eq('still locked', s.ns.PLK.state(s.c, objOf(FC1), TODAY).locked, true);
    s.c.closeAllSheets(); s.render();
    s.eq('the panel', panel().lede, 'Plans don’t lock on their own (Settings). 5 of 6 objectives locked by hand.');
    s.clean('off again');
  });

  /* deleting a locked objective: allowed, and recorded as a version (Corey, December 8, 14:50) */
  const FCDOC = 'EXEC-DIV-FC', ELDOC = 'EXEC-DIV-EL', BDDOC = 'BIZ-DIV-BD';
  const vsIn = (key, id) => RD.planVersionsOf(s.c.D.docs[key], id);
  const dels = () => (P().planLockLog || []).filter((r) => r.act === 'deleted');
  const today = s.ns.F.dayAuto(TODAY, TODAY);
  const delVM = () => s.vals.ped.del;
  const del = (name) => { s.click('More actions for ' + name); s.click('Delete'); };
  s.step('deleting a locked objective: a reason, then its plan as it stood is its Deleted version (the Locked one first); Plan locks lists it', () => {
    fresh(); locks(7);
    go('Structure');
    const st0 = objOf(FC1).statement;
    del(st0);
    s.eq('the delete sheet, not the plain confirm', [sheetKind(), !!s.c.state.dlg], ['ped.delete', false]);
    s.eq('what it says', [delVM().title, delVM().lead, delVM().body, delVM().hasOnly, delVM().allLabel],
      ['Delete objective', 'Delete ' + st0 + '?', 'This can’t be undone.', false, 'Delete objective']);
    s.eq('its lock note and reason', [delVM().plk.text, delVM().plk.label, delVM().plk.ph],
      ['Its plan is locked. Deleting it records the plan as it stands as v3, Deleted, with your reason. It’s listed in Plan locks on the Overview.', 'Why it’s deleted', 'Required: recorded with v3']);
    s.expect(delVM().plk.text);
    s.ok(!s.has('Delete objective only', { within: 'Editor' }), 'one button: nothing nested to keep');
    s.click('Delete objective', { within: 'Editor' });
    s.eq('a reason, required', [sheetErr(), !!objOf(FC1), vsIn(FCDOC, FC1).length], ['The objective is locked: say why it’s deleted. The reason is recorded with its Deleted version.', true, 1]);
    s.expect('The objective is locked: say why it’s deleted. The reason is recorded with its Deleted version.');
    s.type('Why it’s deleted', '   ');
    s.click('Delete objective', { within: 'Editor' });
    s.eq('blanks are no reason', [!!objOf(FC1), sheetKind()], [true, 'ped.delete']);
    s.type('Why it’s deleted', 'The customer cancelled the program');
    s.click('Delete objective', { within: 'Editor' });
    s.eq('deleted, and says where it’s recorded', [lastToast(), !!objOf(FC1), sheetKind()], ['Objective deleted. Recorded as v3, Deleted, in Plan locks on the Overview.', false, '']);
    const vs = vsIn(FCDOC, FC1);
    s.eq('Fuel Cell’s document: v2 Locked (its time lock, written now), v3 Deleted', vs.map((v) => [v.v, v.kind || '', v.committedDay, v.committedBy || '', v.reason]),
      [[1, '', vs[0].committedDay, '', vs[0].reason], [2, 'lock', D('2026-10-08'), '', 'plan as locked on Q4 2026’s lock date'], [3, 'deleted', TODAY, COREY, 'The customer cancelled the program']]);
    s.eq('v3 holds the plan as it stood', [vs[2].id, vs[2].snapshot.obj.statement, vs[2].snapshot.krs.length, vs[2].snapshot.gates.length], ['PV-' + FC1 + '-3', st0, 2, 5]);
    s.eq('the log names it', dels(), [{ id: 'LK-' + FC1 + '-1', objectiveId: FC1, act: 'deleted', day: TODAY, by: COREY, reason: 'The customer cancelled the program', statement: st0, doc: FCDOC }]);
    s.eq('the rest stays locked', [FC2, EL1, BD].map((id) => s.ns.PLK.state(s.c, objOf(id), TODAY).locked), [true, true, true]);
    go('Overview');
    s.eq('listed as revised: Deleted, with what it took', panel().rev.map((x) => [x.name, x.v, x.kind, x.kindCls, x.sub, x.chips.map((c) => c.t)]),
      [[st0, 'v3', 'Deleted', 'st t-bad', today + ' by Corey Staller: “The customer cancelled the program”', ['2 key results', '5 stage-gates']]]);
    s.expect('Deleted');
    s.eq('the lede counts the objectives still here', panel().lede, 'Q4 2026 locked Oct 8. 4 of 5 objectives locked.');
    s.clean('delete locked');
  });
  s.step('not locked yet: the plain confirm and no record; one locked while its confirm was open asks why first', () => {
    fresh(); locks(7);
    go('Structure');
    const cut = 'OBJ-EL-2027Q1-01', n0 = vsIn(ELDOC, cut).length;
    del(objOf(cut).statement);
    s.eq('Q1 2027’s objective: the confirm', [s.c.state.dlg && s.c.state.dlg.title, s.c.state.dlg && s.c.state.dlg.body, sheetKind()], ['Delete Cut stack cost 18%?', 'This can’t be undone.', '']);
    s.click('Delete objective', { within: 'Delete Cut stack cost 18%?' });
    s.eq('deleted, nothing recorded', [!!objOf(cut), lastToast(), dels().length, vsIn(ELDOC, cut).length], [false, 'Objective deleted.', 0, n0]);
    const st3 = objOf(FC3).statement;
    del(st3);
    s.eq('FC3 started late, locks Oct 19: the confirm', [s.c.state.dlg && s.c.state.dlg.title, s.ns.PLK.state(s.c, objOf(FC3), TODAY).locked], ['Delete ' + st3 + '?', false]);
    P().planLockLog.push({ id: 'LK-' + FC3 + '-1', objectiveId: FC3, act: 'locked', day: TODAY, by: 'dana@celadyne.com', reason: 'Freeze for the review' }); bump();   // the CEO locks it meanwhile
    s.click('Delete objective', { within: 'Delete ' + st3 + '?' });
    s.eq('not deleted: the delete sheet asks why', [!!objOf(FC3), sheetKind(), delVM().plk.text], [true, 'ped.delete', 'Its plan is locked. Deleting it records the plan as it stands as v2, Deleted, with your reason. It’s listed in Plan locks on the Overview.']);
    s.type('Why it’s deleted', 'Merged into the AST work');
    s.click('Delete objective', { within: 'Editor' });
    s.eq('v1 Locked (the CEO’s lock), v2 Deleted', vsIn(FCDOC, FC3).map((v) => [v.v, v.kind, v.committedBy, v.reason]), [[1, 'lock', 'dana@celadyne.com', 'Freeze for the review'], [2, 'deleted', COREY, 'Merged into the AST work']]);
    s.clean('confirm');
  });
  s.step('unlocked for re-planning: recorded too; re-opened for a new quarter, or not locked: as before', () => {
    fresh(); locks(7);
    s.ok(s.ns.PLK.unlock(s.c, objOf(EL2), 'Supplier change', TODAY), 'unlocked (Execution’s Unlock)'); s.render();
    go('Structure');
    const st2 = objOf(EL2).statement;
    del(st2);
    s.eq('its note', [delVM().plk.text, delVM().plk.ph], ['Its plan is unlocked for re-planning. Deleting it records the plan as it stands as v2, Deleted, with your reason. It’s listed in Plan locks on the Overview.', 'Required: recorded with v2']);
    s.click('Delete objective', { within: 'Editor' });
    s.eq('a reason, required', sheetErr(), 'The objective is unlocked for re-planning: say why it’s deleted. The reason is recorded with its Deleted version.');
    s.type('Why it’s deleted', 'Supplier dropped the part');
    s.click('Delete objective', { within: 'Editor' });
    s.eq('v1 Locked (written at the unlock), v2 Deleted', vsIn(ELDOC, EL2).map((v) => [v.v, v.kind, v.reason]), [[1, 'lock', 'plan as locked on Q4 2026’s lock date'], [2, 'deleted', 'Supplier dropped the part']]);
    s.eq('the log: unlocked, then deleted', P().planLockLog.filter((r) => r.objectiveId === EL2).map((r) => r.act), ['unlocked', 'deleted']);
    /* EL1 runs into Q1 2027; on Jan 4 it is re-opened until Jan 8: its plan is open, so its delete isn't recorded */
    objOf(EL1).plannedEnd = D('2027-02-26'); bump();
    const td0 = s.c.D.today;
    try {
      s.c.D.today = D('2027-01-04');
      s.eq('re-opened', [!!s.ns.PLK.state(s.c, objOf(EL1), s.c.D.today).reopened, s.ns.PLK.delCheck(s.c, [EL1]).length], [true, 0]);
      s.c.D.today = D('2027-01-08');
      s.eq('locked again Jan 8: recorded', s.ns.PLK.delCheck(s.c, [EL1]).map((x) => [x.st.locked, x.key]), [[true, ELDOC]]);
    } finally { s.c.D.today = td0; }
    s.click('Settings');
    s.check('Lock every objective’s plan on its quarter’s lock date', false);
    s.c.closeAllSheets(); s.render();
    s.eq('turned off: the locks kept are recorded, one not locked isn’t', s.ns.PLK.delCheck(s.c, [FC3, EL1]).map((x) => x.o.id), [EL1]);
    s.clean('unlocked');
  });
  s.step('a cascade with locked objectives: Delete … and N items asks why and records each; Delete … only keeps them', () => {
    fresh(); locks(7);
    go('Structure');
    del('Tera component lock');
    s.eq('the cascade’s note', [delVM().hasOnly, delVM().plk.text, delVM().plk.label, delVM().plk.ph],
      [true, '2 objectives among them are locked: “Qualify the 10-cell short stack for durability testing” and “Lock Tera 25-30-R5 components”. Deleting them too records each one’s plan as it stands as a Deleted version, with your reason, listed in Plan locks on the Overview.',
        'Why they’re deleted', 'Required to delete them too: recorded with each Deleted version']);
    s.click('Delete initiative and 4 items', { within: 'Editor' });
    s.eq('a reason, required', [sheetErr(), !!objOf(EL1)], ['The objectives are locked: say why they’re deleted. The reason is recorded with each Deleted version.', true]);
    s.type('Why they’re deleted', 'Tera program cancelled');
    s.click('Delete initiative and 4 items', { within: 'Editor' });
    s.eq('deleted and recorded', [lastToast(), !!objOf(EL1), !!objOf(EL2)], ['Initiative and 4 items deleted. 2 locked plans recorded as Deleted versions, in Plan locks on the Overview.', false, false]);
    s.eq('each one’s versions end Deleted', [EL1, EL2].map((id) => vsIn(ELDOC, id).map((v) => v.kind || '').join(',') + ' ' + vsIn(ELDOC, id).slice(-1)[0].reason), [',,lock,deleted Tera program cancelled', 'lock,deleted Tera program cancelled']);
    s.eq('the log', dels().map((r) => [r.objectiveId, r.doc, r.reason]), [[EL1, ELDOC, 'Tera program cancelled'], [EL2, ELDOC, 'Tera program cancelled']]);
    del('Low-humidity durability');
    s.eq('one locked among them', [delVM().plk.text, delVM().plk.label, delVM().plk.ph], ['“Root-cause AST degradation” is locked. Deleting it too records its plan as it stands as a Deleted version, with your reason, listed in Plan locks on the Overview.', 'Why it’s deleted', 'Required to delete it too: recorded with v2']);
    s.click('Delete initiative only', { within: 'Editor' });
    s.eq('only the initiative: no reason, nothing recorded', [lastToast(), !!objOf(FC2), objOf(FC2).initiativeId, dels().length], ['Initiative deleted.', true, null, 2]);
    del('Utility pilot program');
    s.type('Why it’s deleted', 'Pilots move to the partner channel');
    s.click('Delete initiative and 3 items', { within: 'Editor' });
    s.eq('Business Development’s document', [lastToast(), vsIn(BDDOC, BD).map((v) => v.kind).join(','), dels().slice(-1)[0].doc], ['Initiative and 3 items deleted. Recorded as v2, Deleted, in Plan locks on the Overview.', 'lock,deleted', BDDOC]);
    go('Overview');
    s.eq('Plan locks lists all three', panel().rev.map((x) => [x.name, x.v, x.kind]).sort(), [['Close three utility pilot agreements', 'v2', 'Deleted'], ['Lock Tera 25-30-R5 components', 'v2', 'Deleted'], ['Qualify the 10-cell short stack for durability testing', 'v4', 'Deleted']]);
    s.clean('cascade');
  });
  s.step('a division deleted with its locked objectives: Plan locks lists them from the log once its document is gone; a lock’s state reads locks and unlocks only', () => {
    fresh(); locks(7);
    go('Structure');
    del('Electrolyzer');
    s.type('Why they’re deleted', 'Electrolyzer work moves to the partner');
    s.click('Delete division and 12 items', { within: 'Editor' });
    s.eq('recorded in its document', [EL1, EL2].map((id) => vsIn(ELDOC, id).slice(-1)[0].kind), ['deleted', 'deleted']);
    delete s.c.D.docs[ELDOC]; bump();   // reloaded: Planning reads the documents of the divisions it has
    go('Overview');
    s.eq('from the log alone', panel().rev.map((x) => [x.name, x.v, x.kind, x.sub, x.hasChips]), [
      ['Qualify the 10-cell short stack for durability testing', '', 'Deleted', today + ' by Corey Staller: “Electrolyzer work moves to the partner”', false],
      ['Lock Tera 25-30-R5 components', '', 'Deleted', today + ' by Corey Staller: “Electrolyzer work moves to the partner”', false]]);
    /* a merge can bring back an objective another editor deleted: its earlier lock by hand still holds */
    fresh();
    P().planLockLog.push({ id: 'LK-' + BD + '-1', objectiveId: BD, act: 'locked', day: TODAY - 1, by: COREY, reason: 'Freeze' }, { id: 'LK-' + BD + '-2', objectiveId: BD, act: 'deleted', day: TODAY, by: COREY, reason: 'Gone', statement: 'x', doc: BDDOC }); bump();
    s.eq('still locked by hand', [s.ns.PLK.state(s.c, objOf(BD), TODAY).locked, s.ns.PLK.state(s.c, objOf(BD), TODAY).how], [true, 'manual']);
    s.eq('and not listed as deleted', panel().rev.map((x) => x.kind), []);
    s.clean('division');
  });
}

/* ======================================================================================== My Projects and Orders */
function mine() {
  fresh();
  s.step('My Projects: the lock module loads, shows nothing, and check-ins on a locked plan record no version', () => {
    locks(7);
    s.eq('no lock view model here', Object.keys(s.vals.plk || {}).length, 0);
    const n0 = vsOf(EL1).length;
    s.c.mutate((D2) => { const k = D2.docs['EXEC-DIV-EL'].keyResults.find((r) => r.id === KR2); k.progress = 91; }, { msg: 'x' });
    s.render();
    s.eq('no version', vsOf(EL1).length, n0);
    s.clean('mine');
  });
}
function orders() {
  fresh();
  s.step('Orders: tracking an order into a locked plan records From orders', () => {
    locks(7);
    const n0 = vsOf(EL1).length;
    s.ns.ORDERS.open(s.c, 'ord-1038'); s.render();
    s.click('Track it now');
    const vs = vsOf(EL1);
    s.eq('the Locked version first (a time lock), then From orders', vs.slice(n0).map((v) => [v.kind, v.reason]), [['lock', 'plan as locked on Q4 2026’s lock date'], ['orders', 'PO-1038 (Ridgeline Power): 1 workstream added, 3 gates added, with 2 targets']]);
    s.clean('orders');
  });
}

/* ======================================================================================== run, then coverage */
if (APPN === 'exec') { rules(); execution(); }
else if (APPN === 'sales') sales();
else if (APPN === 'plan') planning();
else if (APPN === 'mine') mine();
else if (APPN === 'orders') orders();

(function coverage() {
  const { parsed } = load(FILE);
  const mods = [];
  (function walk(n) {
    if (n.attrs) Object.keys(n.attrs).forEach((k) => {
      if (!k.startsWith('on')) return;
      const src = parsed.srcmap[n.line];
      if (src && (/^mods\/plk\//.test(src[0]) || (/^mods\/ped\//.test(src[0]) && /\bplk\b/.test(String(n.attrs[k]))))) mods.push({ key: k.toLowerCase() + '@' + n.line, where: src[0] + ':' + src[1] });
    });
    (n.kids || []).forEach(walk);
  })(parsed.tree);
  /* Execution fires every site its board has but Planning's Settings; Planning fires its own; Sales, My Projects and
     Orders share Execution's (covered on Main) */
  const own = (m) => (APPN === 'exec' ? !/slot-settings\.html/.test(m.where) : APPN === 'plan');
  const missed = mods.filter((m) => own(m) && !fired.has(m.key));
  s.ok(APPN !== 'exec' && APPN !== 'plan' || mods.length > 0, 'found the module’s handler sites');
  s.ok(!missed.length, 'every handler site in mods/plk was fired' + (missed.length ? ': missed ' + missed.map((m) => m.where).join(', ') : ''));
})();
done();

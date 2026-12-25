/* The engine memo (rdcore.js, December 9; claude/performance-audit.md), headless. A page turns it on while it draws
   (RD.cacheOn(stamp) ... RD.cacheOff()); then the engine's lookups are built once per object and KPI, key result and
   objective scores are kept until the stamp changes. What these checks hold it to:
     - the same answers with it as without, for everything the apps ask the engine, on the sample's documents and on a
       copy three times its size, cold and warm, and again once it is off;
     - the lookups keep the engine's own rules: the first KPI or key result with an id, a legacy group's first
       definer (else its first member), readings newest first with ties in document order, KPIs by host type and id;
     - every list it hands out is a copy, and so are a KPI's score parts;
     - a KPI's score depends on the KPI list it is read against, and the undiscounted score is kept apart;
     - a new stamp starts over; the same stamp keeps what it has (the rule a page keeps: every change, a new stamp);
       off is off, and nothing is kept while it is off;
     - layered OKRs in a loop score the same with it as without.
   Then mutants of rdcore.js these checks must catch.

     node test/memo.js
*/
const fs = require('fs');
const path = require('path');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };
const { scale } = require('./live/mkseed');

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', String(g).slice(0, 300), '\n   want', String(w).slice(0, 300));
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---------------------------------------------------------------- the sample's documents, as a page holds them */
const SEED = path.join(__dirname, 'live', 'seeds', 'sample', 'state');
const STATE = {};
fs.readdirSync(SEED).forEach((f) => { STATE[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(SEED, f), 'utf8')); });
const TODAY = 2539;   // 2026-12-14
/* what a page does: the division documents by division, the specification documents by id, the portfolio; the pull
   source the engine asks for every document and today (kit/core.js pullSource) */
function world(state) {
  const P = state.portfolio, docs = {}, spec = {};
  Object.keys(state).forEach((k) => { const m = /^(?:EXEC|BIZ)-(.+)$/.exec(k); if (m) docs[m[1]] = state[k]; if (/^SPEC-/.test(k)) spec[k] = state[k]; });
  return { P: P, docs: docs, spec: spec, orders: state.orders || null };
}
function emOf(RD, w) { return RD.withPortfolio(w.P, Object.assign({}, w.docs, w.spec)); }
/* one pull source per world, as a page hands out one per version of its data (the layered scores' map hangs off it) */
function hook(RD, w) { const src = { portfolio: w.P, docs: w.docs, spec: w.spec, orders: w.orders, today: TODAY, todayIso: '2026-12-14' }; RD.setPullSource(() => src); }

/* everything the apps ask: every objective, key result, KPI, milestone, gate, division, unit, initiative, the company,
   the cascade, and the lookups behind them */
function battery(RD, w, em) {
  const out = {}, P = w.P, kp = [];
  Object.keys(em).forEach((d) => ((em[d] || {}).kpis || []).forEach((k) => kp.push(k)));
  (P.objectives || []).forEach((o) => {
    out['o:' + o.id] = [RD.rollupObjective(o.id, P, em), RD.objectiveScore(o.id, em), RD.objectiveScore(o.id, em, true), RD.objectiveGateReadiness(o.id, em, TODAY),
      RD.krsForObjective(o.id, em).map((k) => k.id)];
  });
  Object.keys(em).forEach((d) => ((em[d] || {}).keyResults || []).forEach((k) => {
    out['k:' + d + ':' + k.id] = [RD.keyResultScore(k.id, em), RD.keyResultScore(k.id, em, true), RD.keyResultSample(k.id, em), RD.keyResultOwnScore(k.id, em),
      RD.kpisFor('keyResult', k.id, em).map((x) => x.id), RD.hostSample('keyResult', k.id, em)];
  }));
  kp.forEach((k, i) => {
    out['p:' + i + ':' + k.id] = [RD.kpiScoreParts(k, kp, em), RD.effValue(k, kp, em), RD.effTarget(k, kp), RD.linkOf(k, kp), (RD.rootOf(k, kp) || {}).id,
      RD.childrenOf(k.id, kp).map((x) => x.id), RD.readingsFor(k.id, em).map((u) => u.id), RD.readingCount(k.id, em), RD.hasTarget(k, kp)];
  });
  (P.milestones || []).forEach((m) => { out['m:' + m.id] = [RD.milestoneScore(m.id, em), RD.milestoneScore(m.id, em, true), RD.milestoneAchieved(m, em), RD.kpisFor('milestone', m.id, em).map((x) => x.id)]; });
  Object.keys(em).forEach((d) => ((em[d] || {}).stageGates || []).forEach((g) => { out['g:' + d + ':' + g.id] = [RD.stageGateScore(g.id, em), RD.gateAtTarget(g.id, em), RD.hostSample('stageGate', g.id, em)]; }));
  (P.divisions || []).forEach((d) => { out['d:' + d.id] = RD.rollupDivision(d.id, P, em); });
  (P.units || []).forEach((u) => { out['u:' + u.id] = [RD.rollupUnit(u.id, P, em), RD.rollupUnit(u.id, P, em, '2026Q4')]; });
  (P.initiatives || []).forEach((x) => { out['i:' + x.id] = [RD.rollupInitiative(x.id, P, em), RD.initiativeScoreParts(x.id, P, em, TODAY)]; });
  out.company = [RD.rollupCompany(P, em), RD.rollupCompany(P, em, '2026Q4')];
  out.cascade = RD.cascade(P, em, TODAY);
  return out;
}

/* ---------------------------------------------------------------- small worlds for the lookups' own rules */
const K = (id, host, hostId, more) => Object.assign({ id: id, name: id, hostType: host, hostId: hostId, targetType: 'demonstration', direction: 'up', target: 10, unit: 'u' }, more || {});
const U = (id, kpiId, value, ts) => ({ id: id, kpiId: kpiId, value: value, timestamp: ts });
function rules() {
  const P = {
    units: [], divisions: [{ id: 'D1', name: 'One', kind: 'rd' }, { id: 'D2', name: 'Two', kind: 'rd' }],
    objectives: [{ id: 'O1', divisionId: 'D1', quarter: '2026Q4', statement: 'O1' }],
    milestones: [{ id: 'M1', name: 'M1' }],
    kpis: [
      /* legacy groups: G1 has two definers (the first counts), G2 none (its first member counts) */
      K('L1', 'milestone', 'M1', { groupId: 'G1' }), K('L2', 'milestone', 'M1', { groupId: 'G1', isDefiner: true, target: 20 }),
      K('L3', 'milestone', 'M1', { groupId: 'G1', isDefiner: true, target: 30 }), K('L4', 'milestone', 'M1', { groupId: 'G2', target: 40 }),
      K('L5', 'milestone', 'M1', { groupId: 'G2', target: 50 })
    ],
    kpiUpdates: [U('UL1', 'L1', 5, 10)]
  };
  const D1 = {
    keyResults: [{ id: 'K1', objectiveId: 'O1', statement: 'K1', trackingType: 'percentage', progress: 30 },
      { id: 'K2', objectiveId: 'O1', statement: 'K2', trackingType: 'kpi' },
      { id: 'K3', objectiveId: 'O1', statement: 'K3', trackingType: 'kpi' }],
    kpis: [
      K('P', 'keyResult', 'K2', { target: 100 }), K('P', 'keyResult', 'K2', { target: 7 }),          // the same id twice: the first counts
      K('C', 'keyResult', 'K2', { linkParent: 'P', linkType: 'contribute', target: null }),            // takes its target from P
      K('H1', 'keyResult', 'X'), K('H2', 'stageGate', 'X'),                                           // the same host id, two host types
      K('S', 'keyResult', 'K3', { targetType: 'statistical', statistic: 'average', readCount: 4, target: 10 }),   // half its sample in
      K('R', 'keyResult', 'K2'),
      K('M', 'milestone', 'M1', { sources: ['R'] })                                                  // reads R: its children list gets R added
    ],
    kpiUpdates: [U('UP', 'C', 50, 5), U('US1', 'S', 10, 6), U('US2', 'S', 10, 7), U('UR1', 'R', 3, 1), U('UTa', 'R', 4, 9), U('UTb', 'R', 5, 9)]
  };
  const D2 = {
    keyResults: [{ id: 'K1', objectiveId: 'O1', statement: 'K1 again', trackingType: 'percentage', progress: 90 }],   // the same id: the first counts
    kpis: [], kpiUpdates: [U('UR2', 'R', 8, 20)]                                                      // R's newest reading is here
  };
  return { P: P, docs: { D1: D1, D2: D2 }, spec: {}, orders: null };
}
/* layered OKRs in a loop: O2 measures O1's K1 directly, O3 measures O2's K2, and O1 measures O3's K3 */
function loop() {
  const P = {
    units: [], divisions: [{ id: 'D1', name: 'One', kind: 'rd' }],
    objectives: [
      { id: 'O1', divisionId: 'D1', quarter: '2026Q4', statement: 'O1', parent: { objectiveId: 'O3', direct: 'K3' } },
      { id: 'O2', divisionId: 'D1', quarter: '2026Q4', statement: 'O2', parent: { objectiveId: 'O1', direct: 'K1' } },
      { id: 'O3', divisionId: 'D1', quarter: '2026Q4', statement: 'O3', parent: { objectiveId: 'O2', direct: 'K2' } }
    ],
    commitState: []
  };
  const pk = (id, o, p) => ({ id: id, objectiveId: o, statement: id, trackingType: 'percentage', progress: p });
  return { P: P, docs: { D1: { keyResults: [pk('K1', 'O1', 10), pk('K1b', 'O1', 70), pk('K2', 'O2', 20), pk('K2b', 'O2', 60), pk('K3', 'O3', 30), pk('K3b', 'O3', 90)], kpis: [], kpiUpdates: [] } }, spec: {}, orders: null };
}

function checks(RD) {
  /* 1. the same answers, sample size and three times it, cold, warm and off again */
  [['the sample', clone(STATE)], ['three times the sample', scale(clone(STATE), { reps: 3, pad: 2, reads: 0.3 })]].forEach(([name, st]) => {
    const w = world(st);
    hook(RD, w);
    const em = emOf(RD, w);
    const off = JSON.stringify(battery(RD, w, em));
    RD.cacheOn(name + ':1');
    const cold = JSON.stringify(battery(RD, w, em));
    const warm = JSON.stringify(battery(RD, w, em));
    const hits = RD.cacheStats().hits;
    RD.cacheOff();
    const again = JSON.stringify(battery(RD, w, em));
    eq(name + ': the same with the memo, cold', cold === off, true);
    eq(name + ': and warm', warm === off, true);
    eq(name + ': and once it is off', again === off, true);
    eq(name + ': the warm pass took its scores from the memo', hits > 0, true);
    RD.setPullSource(null);
  });

  /* 2. the lookups' own rules, with the memo on */
  const w = rules();
  hook(RD, w);
  const em = emOf(RD, w);
  const kp = [].concat(w.P.kpis, w.docs.D1.kpis);
  const byId = (id) => kp.find((k) => k.id === id);
  const C = byId('C'), S = byId('S');
  const ruled = () => ({
    target: RD.effTarget(C, kp),
    legacy: [RD.linkOf(byId('L1'), kp).parent, RD.linkOf(byId('L3'), kp).parent, RD.linkOf(byId('L5'), kp).parent, RD.linkOf(byId('L4'), kp).parent],
    reads: RD.readingsFor('R', em).map((u) => u.id),
    hosts: [RD.kpisFor('keyResult', 'X', em).map((k) => k.id), RD.kpisFor('stageGate', 'X', em).map((k) => k.id)],
    kr: RD.keyResultScore('K1', em),
    krs: RD.krsForObjective('O1', em).map((k) => k.statement)
  });
  const want = ruled();
  eq('without the memo: the first P, the first definer (a definer has no parent) or member, newest first with ties in order, by host type, the first K1',
    want, { target: 100, legacy: ['L2', null, 'L4', null], reads: ['UR2', 'UTa', 'UTb', 'UR1'], hosts: [['H1'], ['H2']], kr: 30, krs: ['K1', 'K2', 'K3', 'K1 again'] });
  RD.cacheOn('rules:1');
  eq('with the memo: the same', ruled(), want);
  eq('and warm', ruled(), want);

  /* 3. every list handed out is a copy, and so are a KPI's score parts */
  RD.readingsFor('R', em).push({ id: 'junk' });
  RD.kpisFor('keyResult', 'X', em).push({ id: 'junk' });
  RD.krsForObjective('O1', em).push({ id: 'junk' });
  RD.childrenOf('P', kp).push({ id: 'junk' });
  RD.kpiScoreParts(S, kp, em);
  const parts = RD.kpiScoreParts(S, kp, em);   // from the memo
  parts.score = -1;
  eq('a list changed by its reader stays as it was in the memo', [RD.readingsFor('R', em).length, RD.kpisFor('keyResult', 'X', em).length, RD.krsForObjective('O1', em).length, RD.childrenOf('P', kp).map((k) => k.id)],
    [4, 1, 4, ['C']]);
  eq('and so do the score parts', RD.kpiScoreParts(S, kp, em).score, 50);
  const M = byId('M');
  eq('a KPI that reads another: its children stay its own after its value is worked out', [RD.effValue(M, kp, em), RD.childrenOf('M', kp).length, RD.effValue(M, kp, em), RD.childrenOf('M', kp).length], [8, 0, 8, 0]);

  /* 4. two documents maps in one stamp keep their own KPI lists; a KPI read against another list scores by that list;
     the undiscounted score is kept apart */
  const d1NoP = Object.assign({}, w.docs.D1, { kpis: w.docs.D1.kpis.filter((k) => k.id !== 'P') });
  const emNoP = RD.withPortfolio(w.P, { D1: d1NoP, D2: w.docs.D2 });
  RD.cacheOff();
  const k2off = [RD.keyResultScore('K2', em), RD.keyResultScore('K2', emNoP)];
  RD.cacheOn('rules:1');
  eq('K2 on the documents (P twice, C 50 of P\'s 100, R 8 of 10), then on a map without P, where C has no target', k2off, [70, 80]);
  eq('the same with the memo', [RD.keyResultScore('K2', em), RD.keyResultScore('K2', emNoP)], [70, 80]);
  const noParent = kp.filter((k) => k.id !== 'P');
  eq('C against a list with its parent P, then without it', [RD.kpiScoreParts(C, kp, em).score, RD.kpiScoreParts(C, noParent, em).score], [50, null]);
  eq('K3: discounted, then undiscounted, then discounted again', [RD.keyResultScore('K3', em), RD.keyResultScore('K3', em, true), RD.keyResultScore('K3', em)], [50, 100, 50]);
  eq('O1 the same way', [RD.objectiveScore('O1', em), RD.objectiveScore('O1', em, true)], [RD.objectiveScore('O1', em), RD.objectiveScore('O1', em, true)]);
  RD.cacheOff();
  const plainO1 = RD.objectiveScore('O1', em), rawO1 = RD.objectiveScore('O1', em, true);
  RD.cacheOn('rules:1');
  eq('O1 with the memo: as without, discounted and not', [RD.objectiveScore('O1', em, true), RD.objectiveScore('O1', em)], [rawO1, plainO1]);

  /* 5. stamps: the same stamp keeps what it has, a new one starts over; off is off */
  const kr1 = w.docs.D1.keyResults[0];
  RD.cacheOn('rules:2');
  const before = RD.keyResultScore('K1', em);
  kr1.progress = 60;
  eq('changed without a new stamp: the memo keeps the score it had (every change needs a new stamp)', [before, RD.keyResultScore('K1', em)], [30, 30]);
  RD.cacheOn('rules:3');
  eq('a new stamp: the new score', RD.keyResultScore('K1', em), 60);
  RD.cacheOff();
  kr1.progress = 75;
  eq('off: every call works it out', RD.keyResultScore('K1', em), 75);
  w.docs.D1.kpiUpdates.push(U('UR3', 'R', 9, 30));
  eq('off: a new reading counts at once', RD.readingsFor('R', em)[0].id, 'UR3');
  RD.cacheOn('rules:3');
  eq('the same stamp again after the change: what it kept, still', RD.keyResultScore('K1', em), 60);
  RD.cacheOn('rules:4');
  eq('a new stamp: the change counts', [RD.keyResultScore('K1', em), RD.readingsFor('R', em)[0].id], [75, 'UR3']);
  const st = RD.cacheStats();
  eq('its stats while on', [st.stamp, st.live, st.bags > 0], ['rules:4', true, true]);
  RD.cacheOff();
  eq('and off', [RD.cacheStats().live], [false]);
  RD.setPullSource(null);

  /* 6. layered OKRs in a loop */
  const lw = loop();
  hook(RD, lw);
  const lem = emOf(RD, lw);
  const lscores = () => ['O1', 'O2', 'O3'].map((o) => [RD.objectiveScore(o, lem), RD.objectiveScore(o, lem, true)]).concat(['K1', 'K2', 'K3'].map((k) => RD.keyResultScore(k, lem)))
    .concat(['O3', 'O2', 'O1'].map((o) => RD.rollupObjective(o, lw.P, lem)));
  const lwant = lscores();
  RD.cacheOn('loop:1');
  eq('a loop of layered objectives: the same with the memo', lscores(), lwant);
  eq('and warm', lscores(), lwant);
  RD.cacheOff();
  RD.setPullSource(null);
}

checks(loadRD(RD_SRC));
/* the Hub's and the broker's way: never turned on */
(function () {
  const RD = loadRD(RD_SRC);
  const w = world(clone(STATE));
  hook(RD, w);
  battery(RD, w, emOf(RD, w));
  eq('never turned on: nothing kept', RD.cacheStats(), { stamp: null, live: false, bags: 0, hits: 0, misses: 0 });
})();

const RD_MUTANTS = [
  ['the memo works while off', 'if (!MEMO || !MEMO.live || !o || typeof o !== \'object\') return null;', 'if (!MEMO || !o || typeof o !== \'object\') return null;'],
  ['a new stamp keeps the old memo', 'if (!MEMO || MEMO.stamp !== stamp) MEMO = {', 'if (!MEMO) MEMO = {'],
  ['readings handed out, not copied', 'var hr=ri.get(kpiId); return hr?hr.slice():[];', 'var hr=ri.get(kpiId); return hr||[];'],
  ['readings not sorted', 'ri.set(id, ra=ra.filter(fromPortal)); ra.sort(function(a,b){ return (b.timestamp||0)-(a.timestamp||0); }); }); }', 'ri.set(id, ra=ra.filter(fromPortal)); }); }'],
  ['children handed out, not copied', 'var hc=ci.get(kpiId); return hc?hc.slice():[]; }', 'var hc=ci.get(kpiId); return hc||[]; }'],
  ['KPIs by host handed out, not copied', 'return hh ? hh.slice() : [];', 'return hh || [];'],
  ['KPIs by host id alone', 'var hb = hi.get(hostType), hh = hb ? hb.get(hostId) : null;', 'var hh = null; hi.forEach(function (m) { var x = m.get(hostId); if (x) hh = (hh || []).concat(x); });'],
  ['key results handed out, not copied', 'var ho = oi.get(objId); return ho ? ho.slice() : [];', 'var ho = oi.get(objId); return ho || [];'],
  ['the last KPI with an id', 'for(var j=0;j<kpis.length;j++) if(!ix.has(kpis[j].id)) ix.set(kpis[j].id, kpis[j]); }', 'for(var j=0;j<kpis.length;j++) ix.set(kpis[j].id, kpis[j]); }'],
  ['the last key result with an id', 'for (var j = 0; j < k0.length; j++) if (!ki.has(k0[j].id)) ki.set(k0[j].id, k0[j]); }', 'for (var j = 0; j < k0.length; j++) ki.set(k0[j].id, k0[j]); }'],
  ['a legacy group\'s last definer', 'if(kpis[j].isDefiner && !ge.hasDef){ ge.def=kpis[j].id; ge.hasDef=true; }', 'if(kpis[j].isDefiner){ ge.def=kpis[j].id; ge.hasDef=true; }'],
  ['a legacy group with no definer has none', 'return gh ? (gh.hasDef ? gh.def : gh.first) : null; }', 'return gh && gh.hasDef ? gh.def : null; }'],
  ['score parts handed out, not copied', 'if (hp) { MEMO.n.hits++; return copyParts(hp); }', 'if (hp) { MEMO.n.hits++; return hp; }'],
  ['a KPI scored once whatever list it is read against', 'pm = byList.get(kpis);\n      if (!pm) byList.set(kpis, pm = new WeakMap());', 'pm = byList.get(byList);\n      if (!pm) byList.set(byList, pm = new WeakMap());'],
  ['the undiscounted key result score shares the memo', "var bg = okrIdle() ? bagOf(execDocs) : null, mk = (raw ? 'r:' : 's:') + krId;", "var bg = okrIdle() ? bagOf(execDocs) : null, mk = 's:' + krId;"],
  ['the undiscounted objective score shares the memo', "var bg = okrIdle() ? bagOf(execDocs) : null, mk = (raw ? 'r:' : 's:') + objId;", "var bg = okrIdle() ? bagOf(execDocs) : null, mk = 's:' + objId;"],
  ['the memo works inside a layered score', 'function okrIdle() { for (var k in OKR_BUSY) if (OKR_BUSY.hasOwnProperty(k)) return false; return true; }', 'function okrIdle() { return true; }'],
  ['one KPI list for every documents map', 'if (bg && bg.allKpis) return bg.allKpis;', 'bg = bg ? (MEMO.shared || (MEMO.shared = {})) : null; if (bg && bg.allKpis) return bg.allKpis;'],
  ['the memo is never turned off', 'function cacheOff() { if (MEMO) MEMO.live = false; }', 'function cacheOff() { }']
];
RD_MUTANTS.forEach(([name, from, to]) => {
  if (RD_SRC.split(from).length !== 2) { FAIL++; console.log('FAIL mutant "' + name + '": its code is gone from rdcore.js or is not unique (update the mutant)'); return; }
  let M;
  try { M = loadRD(RD_SRC.replace(from, to)); } catch (e) { FAIL++; console.log('FAIL mutant "' + name + '" does not load: ' + e.message); return; }
  QUIET = true; MISSES = 0;
  try { checks(M); } catch (e) { MISSES++; }
  QUIET = false;
  if (MISSES > 0) PASS++; else { FAIL++; console.log('FAIL mutant survived: ' + name); }
});

console.log(FAIL ? PASS + ' passed, ' + FAIL + ' failed' : PASS + ' passed, 0 failed');
if (FAIL) process.exitCode = 1;

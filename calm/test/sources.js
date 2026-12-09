/* Product KPIs and model specifications that read objective KPIs (rdcore.js), headless (December 8, Corey: "The
   product KPI just needs the ability to read the KPI value from the objective KPI"). A KPI names the objective KPIs it
   reads in `sources`, as a milestone target does; decided December 8:
     D-2  several sources: the newest reading counts (a reading posted on the KPI itself still outranks them)
     D-4  a source gives its own value, as Execution shows it: its own statistic, and its own sample discount
     D-6  a model's specification reads the same way
   A source's own specification link elsewhere is no firewall here, each source is walked on its own, and a milestone
   target keeps its rules (best score, the milestone's statistic). Then mutants of rdcore.js these checks must catch.

     node test/sources.js
*/
const fs = require('fs');
const RD_SRC = fs.readFileSync(require('./engine_path'), 'utf8');
const loadRD = (src) => { const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports); return m.exports; };

let PASS = 0, FAIL = 0, QUIET = false, MISSES = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { if (!QUIET) PASS++; return; }
  if (QUIET) { MISSES++; return; }
  FAIL++; console.log('FAIL', label, '\n   got ', g, '\n   want', w);
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
const at = (d) => Date.UTC(2026, 9, d, 15);   // October d, 2026

/* Electrolyzer: objective O1 (Q4 2026) and O2 (Q3 2026) in Execution's document; model S-1 of product Stack in Product
   spec's. The portfolio holds the product KPIs that read them, and one milestone target. */
const K = (id, o, host, hostId, name, type, dir, target, unit, more) => Object.assign({ id, objectiveId: o, hostType: host, hostId, name, targetType: type, direction: dir, target, unit }, more || {});
const R = (kpiId, d, value) => ({ id: 'U-' + kpiId + '-' + d + '-' + value, kpiId, value, timestamp: at(d) });
function world() {
  const exec = {
    kpis: [
      K('K1', 'O1', 'keyResult', 'KR1', 'Cell voltage', 'statistical', 'down', 1.85, 'V', { statistic: 'average', readCount: 10 }),
      K('K2', 'O1', 'keyResult', 'KR2', 'Cell voltage, second build', 'demonstration', 'down', 1.9, 'V'),
      K('S2', 'O1', 'stageGate', 'SG2', 'Decay', 'statistical', 'down', 10, 'µV/h', { statistic: 'average', readCount: 6 }),
      K('S3', 'O2', 'stageGate', 'SG3', 'Decay, 1,000 h', 'demonstration', 'down', 10, 'µV/h'),
      K('G1', 'O1', 'stageGate', 'SG1', 'Stack power', 'demonstration', 'up', 24, 'kW'),
      /* a gate target with a specification link up to the model: its value never flows up that link */
      K('G2', 'O1', 'stageGate', 'SG1', null, 'demonstration', null, null, null, { linkParent: 'MS1', linkType: 'specification' }),
      /* a key result KPI whose value comes from a gate linked to it */
      K('X', 'O1', 'keyResult', 'KR3', 'Power at pressure', 'demonstration', 'up', 20, 'kW'),
      K('Y', 'O1', 'stageGate', 'SG4', null, 'demonstration', null, 22, null, { linkParent: 'X', linkType: 'contribute' }),
      K('Z', 'O2', 'keyResult', 'KR4', 'Power, old build', 'demonstration', 'up', 20, 'kW'),
      /* a key result linked (Link a metric) to product KPI PK8, as the latest link */
      K('C1', 'O1', 'keyResult', 'KR5', null, 'demonstration', null, null, null, { linkParent: 'PK8', linkType: 'contribute', linkPriority: 2 }),
      K('K4', 'O1', 'keyResult', 'KR6', 'Crossover', 'demonstration', 'down', 2, '%'),
      K('A1', 'O1', 'keyResult', 'KR7', 'HFR', 'demonstration', 'down', 65, 'mΩ·cm²'),
      K('B1', 'O1', 'stageGate', 'SG5', null, 'demonstration', null, 62, null, { linkParent: 'A1', linkType: 'contribute' }),
      K('K9', 'O1', 'keyResult', 'KR8', null, 'demonstration', null, 4, null, { linkParent: 'PK7', linkType: 'contribute' })
    ],
    kpiUpdates: [
      R('K1', 9, 1.81), R('K1', 10, 1.83), R('K1', 11, 1.82), R('K1', 13, 1.84),
      R('K2', 3, 1.8),
      R('S2', 6, 9.1), R('S2', 13, 8.7),
      R('S3', 10, 7.5),
      R('G1', 2, 25.8), R('G1', 9, 26.5),
      R('G2', 11, 30),
      R('Y', 12, 23),
      R('Z', 5, 21),
      R('C1', 5, 1.5),
      R('K4', 12, 1.2),
      R('A1', 1, 70), R('B1', 12, 60),
      R('K9', 8, 5)
    ]
  };
  const spec = {
    kpis: [
      K('MS1', 'MDL-1', 'keyResult', 'SKR1', 'Stack power spec', 'demonstration', 'up', 25, 'kW'),
      K('MSK', 'MDL-1', 'keyResult', 'SKR2', 'Cell voltage spec', 'demonstration', 'down', 1.85, 'V', { sources: ['K1'] })
    ],
    kpiUpdates: []
  };
  const P = {
    divisions: [{ id: 'EL', name: 'Electrolyzer', kind: 'rd' }],
    products: [{ id: 'PRD-1', divisionId: 'EL', name: 'Stack' }],
    models: [{ id: 'MDL-1', productId: 'PRD-1', name: 'S-1' }],
    objectives: [{ id: 'O1', divisionId: 'EL', quarter: '2026Q4', statement: 'Qualify the stack' }, { id: 'O2', divisionId: 'EL', quarter: '2026Q3', statement: 'Build the first stack' }],
    milestones: [{ id: 'MS-1', name: 'Factory acceptance' }],
    kpis: [
      K('PK1', null, 'product', 'PRD-1', 'Rated stack power', 'demonstration', 'up', 25, 'kW', { sources: ['G1'] }),
      K('PK2', null, 'product', 'PRD-1', 'Cell voltage', 'demonstration', 'down', 1.85, 'V', { sources: ['K1'] }),
      /* statistical, with a sample of its own size (4): a source's sample is that source's, not this one's */
      K('PK3', null, 'product', 'PRD-1', 'Decay', 'statistical', 'down', 10, 'µV/h', { statistic: 'average', readCount: 4, sources: ['S2', 'S3'] }),
      K('PK4', null, 'product', 'PRD-1', 'Cell voltage, own', 'demonstration', 'down', 1.95, 'V', { sources: ['K1'] }),
      K('PK5', null, 'product', 'PRD-1', 'Power, specification-linked', 'demonstration', 'up', 25, 'kW', { sources: ['G2'] }),
      K('PK6', null, 'product', 'PRD-1', 'Gone', 'demonstration', 'up', 1, '', { sources: ['GONE'] }),
      K('PK7', null, 'product', 'PRD-1', 'Linked and read', 'demonstration', 'up', 4, '', { sources: ['K9'] }),
      K('PK8', null, 'product', 'PRD-1', 'Crossover', 'demonstration', 'down', 2, '%', { sources: ['K4'] }),
      K('PK9', null, 'product', 'PRD-1', 'HFR', 'demonstration', 'down', 65, 'mΩ·cm²', { sources: ['A1', 'B1'] }),
      K('PK10', null, 'product', 'PRD-1', 'Power', 'demonstration', 'up', 20, 'kW', { sources: ['X', 'Z'] }),
      K('CY1', null, 'product', 'PRD-1', 'Loop one', 'demonstration', 'up', 1, '', { sources: ['CY2'] }),
      K('CY2', null, 'product', 'PRD-1', 'Loop two', 'demonstration', 'up', 1, '', { sources: ['CY1'] }),
      K('MK', null, 'milestone', 'MS-1', 'Cell voltage at acceptance', 'demonstration', 'down', 1.85, 'V', { sources: ['K1', 'K2'] })
    ],
    kpiUpdates: [R('PK4', 1, 1.9)]
  };
  return { P, exec, spec };
}
function maps(RD, w) {
  const em = RD.withPortfolio(w.P, { 'EXEC-EL': w.exec, 'SPEC-EL': w.spec });
  const AK = w.P.kpis.concat(w.exec.kpis, w.spec.kpis);
  return { em, AK, k: (id) => AK.find((x) => x.id === id) };
}

function checks(RD) {
  let w = world(), m = maps(RD, w);
  const val = (id) => r3(RD.effValue(m.k(id), m.AK, m.em));
  const parts = (id) => { const p = RD.kpiScoreParts(m.k(id), m.AK, m.em); return [r3(p.score), r3(p.raw), p.n, p.expected, p.partial]; };
  const src = (id) => { const e = RD.effValueSource(m.k(id), m.AK, m.em); return e ? [e.src, e.via || null] : null; };

  /* D-4: its own value, as Execution shows it */
  eq('the gate’s newest reading, through to the product', [val('PK1'), src('PK1'), parts('PK1')], [26.5, ['G1', 'G1'], [100, 100, null, null, false]]);
  eq('the key result’s own statistic: the average of 4 of 10', val('PK2'), 1.825);
  eq('as Execution shows it', val('PK2'), r3(RD.effValue(m.k('K1'), m.AK, m.em)));
  eq('scored against the product’s target, with the key result’s 4/10 discount', parts('PK2'), [40, 100, 4, 10, true]);
  eq('the discount Execution shows on the key result', parts('PK2').slice(2), (() => { const p = RD.kpiScoreParts(m.k('K1'), m.AK, m.em); return [p.n, p.expected, p.partial]; })());
  eq('kpiSample says the same', (() => { const s = RD.kpiSample(m.k('PK2'), m.AK, m.em); return [s.n, s.expected, r3(s.factor)]; })(), [4, 10, 0.4]);
  /* D-6: a model's specification reads the same way */
  eq('a model specification reads the key result', [val('MSK'), parts('MSK')], [1.825, [40, 100, 4, 10, true]]);

  /* D-2: the newest reading counts */
  eq('two gates: the 500 h gate read on Oct 13 beats the 1,000 h gate on Oct 10', [val('PK3'), src('PK3')], [8.9, ['S2', 'S2']]);
  eq('its sample is the gate’s (2 of 6), not the product’s own size of 4', parts('PK3'), [33.333, 100, 2, 6, true]);
  w.exec.kpiUpdates.push(R('S3', 14, 7)); m = maps(RD, w);
  eq('a newer reading on the 1,000 h gate: it counts now', [val('PK3'), src('PK3')], [7, ['S3', 'S3']]);
  eq('a demonstration source: no discount, whatever the product’s own sample size', parts('PK3'), [100, 100, null, null, false]);

  /* a reading posted on the KPI itself outranks what it reads, however old */
  eq('its own reading from Oct 1', [val('PK4'), src('PK4')], [1.9, ['PK4', null]]);

  /* its own specification link elsewhere is no firewall here */
  eq('a gate target linked (specification) to the model: the product reads it', [val('PK5'), src('PK5')], [30, ['G2', 'G2']]);
  eq('…while its value still stops at that link', val('MS1'), null);

  eq('a source that was deleted: nothing, no error', [val('PK6'), parts('PK6')[0]], [null, null]);
  eq('linked to it and read by it: counted once', [val('PK7'), src('PK7')], [5, ['K9', 'K9']]);

  /* sources and linked KPIs alike: the newest reading, whatever link came last */
  eq('the read key result (Oct 12) beats the latest link (Oct 5)', [val('PK8'), src('PK8')], [1.2, ['K4', 'K4']]);
  w.exec.kpiUpdates.push(R('C1', 14, 1.4)); m = maps(RD, w);
  eq('a newer reading on the linked one wins', [val('PK8'), src('PK8')], [1.4, ['C1', 'C1']]);

  /* each source walks on its own */
  eq('a gate linked to a read key result is read itself too: its newer reading counts', [val('PK9'), src('PK9')], [60, ['B1', 'B1']]);
  eq('…while the key result itself shows its own reading', val('A1'), 70);

  /* the newest reading is that of the KPI whose readings won, under the source */
  eq('a key result whose value comes from its gate (Oct 12) beats one read on Oct 5', [val('PK10'), src('PK10')], [23, ['Y', 'X']]);

  eq('a loop: no value, no error', [val('CY1'), val('CY2')], [null, null]);
  w.P.kpiUpdates.push(R('CY2', 12, 3)); m = maps(RD, w);
  eq('a loop with a reading: its own, and read through', [val('CY2'), val('CY1')], [3, 3]);

  /* a milestone target keeps its rules: its own statistic over the source's readings, the best score */
  w = world(); m = maps(RD, w);
  eq('milestone: the key result’s newest reading (the milestone is a demonstration), not its average', val('MK'), 1.84);
  eq('milestone: no via, no sample from the source', (() => { const e = RD.effValueSource(m.k('MK'), m.AK, m.em); return [e.src, e.via === undefined, e.sample === undefined]; })(), ['K1', true, true]);
  eq('a KPI without sources is unchanged', (() => { const e = RD.effValueSource(m.k('K1'), m.AK, m.em); return [r3(e.value), e.src, e.own, Object.keys(e).sort()]; })(), [1.825, 'K1', true, ['key', 'own', 'src', 'value']]);
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['a source takes the reading KPI’s statistic', 'e=effectiveValueEntry(kids[i], kpis, execDocs, null, mine);', 'e=effectiveValueEntry(kids[i], kpis, execDocs, root, mine);'],
  ['no sample travels with a source', 'if(smp) ent.sample=smp;', 'if(false) ent.sample=smp;'],
  ['the score ignores the source’s sample', "    if (entry && entry.sample) return entry.sample;   // read from an objective KPI: that KPI's own sample (December 8)\n", ''],
  ['the specification firewall stops sources too', "if(!isSrc && lk.type==='specification') continue;", "if(lk.type==='specification') continue;"],
  ['the old precedence for a KPI that reads', 'if(reads){\n      pool.sort(', 'if(false){\n      pool.sort('],
  ['the oldest reading counts', 'if((a.ts||0)!==(b.ts||0)) return (b.ts||0)-(a.ts||0);', 'if((a.ts||0)!==(b.ts||0)) return (a.ts||0)-(b.ts||0);'],
  ['what it reads outranks its own reading', 'if(a.own!==b.own) return a.own?-1:1;', 'if(a.own!==b.own) return a.own?1:-1;'],
  ['a milestone target reads like a product', "function readsObjectives(kpi, ex){ return ex.length>0 && kpi.hostType!=='milestone'; }", 'function readsObjectives(kpi, ex){ return ex.length>0; }'],
  ['sources share one walk', 'var mine={}; for(var ak in above) mine[ak]=1;', 'var mine=seen;'],
  ['the newest reading of the source itself, not of what won under it', 'ent.ts=newestReadingTs(e.src, kpis, execDocs);', 'ent.ts=newestReadingTs(kids[i].id, kpis, execDocs);'],
  ['via names the KPI whose readings won', 'ent.via=kids[i].id;', 'ent.via=e.src;'],
  ['a source’s own sample is taken from the product', 'smp=sampleOfEntry(kids[i], kpis, execDocs, e);', 'smp=sampleOfEntry(kpi, kpis, execDocs, e);']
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

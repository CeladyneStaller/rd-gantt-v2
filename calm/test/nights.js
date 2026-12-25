/* The sample's own nights (mods/trend/seed.js): every score as each day from July 6 to October 12 ended, worked out by the
   engine from the sample's documents as they stood that day. The sample has no past, so it is given one here: its readings
   by their own dates, and each hand-set value by the day it was set. Those days agree with the two weeks the history
   tells (mods/act/seed.js), which this checks. Run after a change to the sample, the engine's scores or these tables.

     node test/nights.js            is mods/trend/seed.js what these documents give? (part of the suite)
     node test/nights.js --write    write it
*/
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '../mods/trend/seed.js'), DAY = 86400000, EPOCH = Date.UTC(2020, 0, 1);
const day = (t) => Math.round((Date.parse('2026-' + t + 'T00:00:00Z') - EPOCH) / DAY), FROM = day('07-06');

/* each hand-set %, step and sub-result, with the day it was set. The last of each is what the sample has today */
const PROG = {
  'KR-FC-2026Q3-01-1': [['07-06', 0], ['07-17', 10], ['07-30', 22], ['08-12', 35], ['08-27', 50], ['09-08', 65], ['09-16', 80], ['09-24', 100]],
  'KR-EL-2026Q4-01-2': [['10-01', 20], ['10-05', 40], ['10-07', 55], ['10-09', 71], ['10-13', 84]],
  'KR-EL-2026Q4-02-1': [['10-01', 20], ['10-06', 40], ['10-09', 60]],
  'KR-FC-2026Q4-02-1': [['10-05', 10], ['10-08', 25], ['10-10', 38], ['10-13', 45]]
};
const STEPS = {
  'KR-EL-2026Q4-02-2': { 'ST-1': [['10-01', 0], ['10-09', 100]], 'ST-2': [['10-01', 0], ['10-07', 30], ['10-12', 60]], 'ST-3': [['10-01', 0]] },
  'KR-BD-2026Q4-01-1': { 'ST-1': [['10-01', 0], ['10-12', 100]], 'ST-2': [['10-01', 0]], 'ST-3': [['10-01', 0]] }
};
const SUBS = { 'KR-FC-2026Q4-03-1': { prog: [['10-12', 40]], cur: [['10-12', 0.22]] } };
const at = (l, d) => { let v = null; l.forEach((x) => { if (day(x[0]) <= d) v = x[1]; }); return v; };

/* the sample's documents as they stood when day d ended (9:00 UTC the morning after, as the broker's copy is taken) */
function asOf(D, d) {
  const X = JSON.parse(JSON.stringify(Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec))), end = EPOCH + (d + 1) * DAY + 9 * 3600000;
  Object.keys(D.docs).forEach((k) => {
    const c = X[k];
    c.kpiUpdates = (c.kpiUpdates || []).filter((u) => u.timestamp <= end);
    (c.stageGates || []).forEach((g) => { if (g.actualDate != null && g.actualDate > d) { g.actualDate = null; g.status = 'pending'; } });
    c.objectiveState = (c.objectiveState || []).filter((r) => r.endedDay == null || r.endedDay <= d);
    (c.keyResults || []).forEach((r) => {
      if (PROG[r.id]) r.progress = at(PROG[r.id], d);
      if (STEPS[r.id]) r.steps.forEach((x) => { if (STEPS[r.id][x.id]) x.completion = at(STEPS[r.id][x.id], d); });
      if (SUBS[r.id]) { r.subKrs[0].progress = at(SUBS[r.id].prog, d); r.subKrs[1].kpis[0].current = at(SUBS[r.id].cur, d); }
    });
  });
  return X;
}
/* the record as the broker answers it (broker/score_store.py record): a number, and the nights it changed */
function record(D, RD) {
  const rec = { nights: [[FROM, D.today - 1]], hand: [], taken: {}, s: {}, missed: null };
  let was = {};
  for (let d = FROM; d < D.today; d++) {
    const now = RD.nightScores(asOf(D, d), d);
    Object.keys(now).forEach((k) => { if (was[k] !== now[k]) (rec.s[k] = rec.s[k] || []).push([d, now[k]]); });
    Object.keys(was).forEach((k) => { if (!(k in now)) rec.s[k].push([d, null]); });
    was = now;
  }
  const s2 = {};
  Object.keys(rec.s).sort().forEach((k) => { s2[k] = rec.s[k]; });
  return Object.assign(rec, { s: s2 });
}
const HEAD = `/* trend: the sample's own nights (December 23, 2026): every score as each day from July 6 to October 12 ended, in the shape
   GET /scores answers. Made by \`node test/nights.js --write\` from the sample's documents, which also checks it; not by hand. */
function seed_trend(S) { S.scores = `;
const text = (r) => HEAD + JSON.stringify(r) + '; }\n';
module.exports = { asOf: asOf, record: record, day: day };   // the live tests put these nights on a broker (live/nights.py)

if (require.main === module) {
  const { Sim, done } = require('./dc');
  const s = new Sim(process.argv.slice(2).find((a) => !/^--/.test(a)) || path.join(__dirname, '../out/Plan-A.dc.html'));
  const RD = s.ns.RD, D = s.c.D, got = record(D, RD);
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, text(got)); console.log('wrote', FILE, text(got).length, 'bytes,', Object.keys(got.s).length, 'numbers'); process.exit(0); }
  s.step('the sample’s nights are what its documents give', () => {
    s.eq('the last of each hand-set value is today’s: the documents as they stand', JSON.stringify(RD.nightScores(asOf(D, D.today), D.today)), JSON.stringify(RD.nightScores(Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec), D.today)));
    s.ok(fs.readFileSync(FILE, 'utf8') === text(got), 'mods/trend/seed.js is up to date (else: node test/nights.js --write)');
    s.eq('and it is the record the page has', JSON.stringify(D.scores), JSON.stringify(got));
  });
  s.step('they tell the same two weeks as the history', () => {
    /* every hand-set value the history says was changed, on its day, from the value it says */
    const steps = s.ns.seed_act.steps, docs = {};
    let n = 0;
    steps.forEach((x) => {
      const k = x[3];
      if (!/^(EXEC|BIZ)-/.test(k)) return;
      const z = docs[k] || JSON.parse(JSON.stringify(D.docs[k])), a = JSON.parse(JSON.stringify(z));
      x[5](a);
      docs[k] = a;
      (z.keyResults || []).forEach((r) => {
        const b = (a.keyResults || []).find((y) => y.id === r.id) || {}, on = x[1].slice(0, 5);
        if (r.progress !== b.progress && PROG[r.id]) { n++; s.eq(r.id + ' on ' + on, [at(PROG[r.id], day(on) - 1), at(PROG[r.id], day(on))], [b.progress, r.progress]); }
        (r.steps || []).forEach((t, i) => { const o = (b.steps || [])[i] || {}; if (o.completion !== t.completion) { n++; s.eq(r.id + ' ' + t.id + ' on ' + on, [at(STEPS[r.id][t.id], day(on) - 1), at(STEPS[r.id][t.id], day(on))], [o.completion, t.completion]); } });
      });
    });
    s.ok(n >= 5, n + ' hand-set changes compared');
  });
  done();
}

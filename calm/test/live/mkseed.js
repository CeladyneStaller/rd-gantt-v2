#!/usr/bin/env node
/* ============================================================================
   mkseed.js: a bigger seed set from the sample seed, for timing the pages at the size of the real data or beyond
   (December 9, claude/performance-audit.md). Built from seeds/sample only, never from real data.

     node test/live/mkseed.js OUTDIR [--reps 7] [--pad 4] [--reads 0.18] [--models shared|copied] [--from DIR]

   --reps    copies of the sample's planned work: objectives, initiatives, milestones and everything under them (key
             results, KPIs, readings, gates, sets, tasks, boards, the RAID log, plan history, experiments). Divisions,
             units and products are shared, as in the real data, and so are models unless --models copied.
   --pad     extra sibling KPIs beside each key-result, gate and specification KPI (same host, same links)
   --reads   the share of those extra KPIs that get a copy of their original's readings
   Ids keep their shape: an objective's number in every id (2026Q4-01 becomes 2026Q4-701 in copy 7) and, for ids with
   no objective number, a suffix (-X7). The defaults (7, 4, 0.18) match the November 9 snapshot's size: about 70
   objectives, 1,170 KPIs and 650 readings; --reps 14 is twice that.

   require('./mkseed').scale(state, opts) does the same in memory: state is { docId: document }, the result a new one.
   Prints counts only.
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const ID_KEYS = new Set(['id', 'rid', 'aid', 'iid', 'did', 'tid', 'tree_id']);
const LOCAL = /^(exp|kr|res|acc)_|^(col|lane|tile)-/;      // ids that only need to be unique within one tree or one board
const QPAT = /(\d{4}Q[1-4])-(\d+)/g;                        // the objective number inside every OBJ-, KR-, KPI-, SG- ... id

function scale(state, opts) {
  opts = opts || {};
  const REPS = opts.reps == null ? 7 : opts.reps, PAD = opts.pad == null ? 4 : opts.pad, READS = opts.reads == null ? 0.18 : opts.reads;
  const shared = new Set(['units', 'divisions', 'products', 'kpiDefs'].concat(opts.models === 'copied' ? [] : ['models', 'composition']));
  const docs = Object.keys(state).filter((k) => k !== 'orders' && k !== 'gantt-view');
  const isShared = (d, k) => d === 'portfolio' && shared.has(k);
  /* ids with no objective number in them (initiatives, milestones, readings, boards, trees, models when copied) */
  const plain = new Set();
  const collect = (x) => {
    if (Array.isArray(x)) { x.forEach(collect); return; }
    if (!x || typeof x !== 'object') return;
    Object.keys(x).forEach((k) => {
      const v = x[k];
      if (ID_KEYS.has(k) && typeof v === 'string' && !LOCAL.test(v) && !/\d{4}Q[1-4]-\d+/.test(v)) plain.add(v);
      collect(v);
    });
  };
  docs.forEach((d) => Object.keys(state[d] || {}).forEach((k) => { if (!isShared(d, k)) collect(state[d][k]); }));
  const remapStr = (s, r) => (plain.has(s) ? s + '-X' + r : s.replace(QPAT, (m, q, n) => q + '-' + (Number(n) + 100 * r)));
  const remap = (x, r) => {
    if (Array.isArray(x)) return x.map((y) => remap(y, r));
    if (typeof x === 'string') return remapStr(x, r);
    if (!x || typeof x !== 'object') return x;
    const o = {};
    Object.keys(x).forEach((k) => { o[remapStr(k, r)] = remap(x[k], r); });
    return o;
  };
  const out = JSON.parse(JSON.stringify(state));
  for (let r = 1; r < REPS; r++) {
    docs.forEach((d) => Object.keys(state[d] || {}).forEach((k) => {
      if (isShared(d, k)) return;
      const v = state[d][k];
      if (Array.isArray(v)) out[d][k] = out[d][k].concat(remap(v, r));
      else if (v && typeof v === 'object') Object.keys(v).forEach((kk) => { const nk = remapStr(kk, r); if (nk !== kk) out[d][k][nk] = remap(v[kk], r); });
    }));
  }
  /* siblings of key-result, gate and specification KPIs */
  let seq = 0;
  docs.forEach((d) => {
    if (d === 'portfolio') return;
    const doc = out[d], ks = doc.kpis || [], ups = doc.kpiUpdates || [], byKpi = {}, addK = [], addU = [];
    ups.forEach((u) => { (byKpi[u.kpiId] = byKpi[u.kpiId] || []).push(u); });
    ks.forEach((k) => {
      if (!(k.hostType === 'keyResult' || k.hostType === 'stageGate' || /^SPEC-/.test(d))) return;
      for (let j = 1; j <= PAD; j++) {
        const c = JSON.parse(JSON.stringify(k));
        const id = k.id.replace(/(\d+)$/, (m) => String(Number(m) + 10 * j));
        c.id = id === k.id ? k.id + '-' + j : id;
        if (c.name) c.name = c.name + ' (' + (j + 1) + ')';
        addK.push(c);
        seq++;
        if ((seq * 2654435761 % 1000) / 1000 < READS) {
          (byKpi[k.id] || []).forEach((u, i) => { const cu = JSON.parse(JSON.stringify(u)); cu.id = u.id + '-P' + j + '-' + i; cu.kpiId = c.id; addU.push(cu); });
        }
      }
    });
    doc.kpis = ks.concat(addK);
    doc.kpiUpdates = ups.concat(addU);
  });
  return out;
}

function counts(state) {
  const tot = {};
  Object.keys(state).forEach((k) => Object.keys(state[k] || {}).forEach((kk) => { if (Array.isArray(state[k][kk])) tot[kk] = (tot[kk] || 0) + state[k][kk].length; }));
  return tot;
}

/* a seed set directory: the sample's manifest and raw bins as they are, the documents scaled */
function write(fromDir, outDir, opts) {
  const state = {};
  fs.readdirSync(path.join(fromDir, 'state')).forEach((f) => { state[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(fromDir, 'state', f), 'utf8')); });
  const out = scale(state, opts);
  fs.mkdirSync(path.join(outDir, 'state'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'bins'), { recursive: true });
  fs.copyFileSync(path.join(fromDir, 'manifest.json'), path.join(outDir, 'manifest.json'));
  fs.readdirSync(path.join(fromDir, 'bins')).forEach((f) => fs.copyFileSync(path.join(fromDir, 'bins', f), path.join(outDir, 'bins', f)));
  Object.keys(out).forEach((k) => fs.writeFileSync(path.join(outDir, 'state', k + '.json'), JSON.stringify(out[k])));
  return counts(out);
}

module.exports = { scale, write, counts };

if (require.main === module) {
  const a = process.argv.slice(2);
  const arg = (n, d) => { const i = a.indexOf(n); return i >= 0 && a[i + 1] != null ? a[i + 1] : d; };
  const out = a[0];
  if (!out || out[0] === '-') { console.error('usage: node test/live/mkseed.js OUTDIR [--reps 7] [--pad 4] [--reads 0.18] [--models shared|copied] [--from DIR]'); process.exit(2); }
  const from = path.resolve(arg('--from', path.join(__dirname, 'seeds', 'sample')));
  const c = write(from, path.resolve(out), { reps: Number(arg('--reps', 7)), pad: Number(arg('--pad', 4)), reads: Number(arg('--reads', 0.18)), models: arg('--models', 'shared') });
  console.log(path.basename(out) + ': ' + ['objectives', 'initiatives', 'milestones', 'keyResults', 'kpis', 'kpiUpdates', 'stageGates'].map((k) => k + ' ' + (c[k] || 0)).join(', '));
}

/* mods/port: the practice copies' cells (help's patch 2, the practice flag only; December 23). Build 2 of the 10-cell short stack as the
   Analysis Portal stores a sample since December: who analyzed it, how it was built and what was measured, so
   OBJ-EL-2026Q4-01 can be set to follow the portal (the exercise "Have this objective's KPIs follow the Analysis
   Portal"). No other build's sample changes; the suites have cells of their own (test/portal_cells.js). */
function seed_port(S) {
  if (typeof PRACTICE === 'undefined' || !PRACTICE) return;
  var T = 'toru@celadyne.com', K = 'ken@celadyne.com', C = { T_C: 80, P_value: 30, P_unit: 'barg' };
  /* cell; analyzed on; by; V at 1 and 2 A/cm²; HFR (Ω·cm², as the portal keeps it); membrane lot */
  var CELLS = [
    ['261005_TS10-B2-C01', '2026-10-06', T, 1.66, 1.812, 0.0742, 'R07'], ['261006_TS10-B2-C02', '2026-10-06', T, 1.67, 1.829, 0.0808, 'R07'], ['261006_TS10-B2-C03', '2026-10-07', T, 1.662, 1.82, 0.0791, 'R07'],
    ['261007_TS10-B2-C04', '2026-10-08', T, 1.681, 1.843, 0.0861, 'R07'], ['261008_TS10-B2-C05', '2026-10-09', K, 1.649, 1.801, 0.0713, 'R08'], ['261009_TS10-B2-C06', '2026-10-09', T, 1.69, 1.848, 0.0772, 'R08'],
    ['261009_TS10-B2-C07', '2026-10-12', T, 1.671, 1.826, 0.1204, 'R08'], ['261012_TS10-B2-C08', '2026-10-12', T, 1.655, 1.808, 0.0739, 'R08'], ['261012_TS10-B2-C09', '2026-10-13', T, 1.664, 1.817, 0.0755, 'R08']];
  var unit = function (a, step, kv) { return { Analysis: a, step: step, Conditions: C, key_values: kv }; };
  var entry = function (n, name, day, by, build, data) { return { job_id: 'job-practice-' + n, sample_name: name, script: 'Electrolyzer Analysis', timestamp: day + 'T15:' + (10 + n) + ':00Z', bin_id: 'practice-' + n, run_date: '20' + name.slice(0, 2) + '-' + name.slice(2, 4) + '-' + name.slice(4, 6), stand: 'Greenlight 1', by: [by], n_jobs: 1, build: { at: day + 'T15:00:00Z', script: 'Electrolyzer Analysis', values: build }, Data: data }; };
  var runs = CELLS.map(function (c, i) { return entry(i + 1, c[0], c[1], c[2], { membrane: 'HP6-25', membrane_lot: c[6], anode_layer: 'CCM', anode_type: 'IrO₂', cathode_layer: 'CCM', cathode_type: 'Pt/C', loading: 0.3 }, [unit('elx_polcurve', 'b04', { 'V @ 1 A/cm²': c[3], 'V @ 2 A/cm²': c[4] }), unit('elx_eis', 'b04', { HFR: c[5] })]); });
  [['261002_TS10-B1-HOLD', '2026-10-07', 8.9], ['261003_TS10-B2-HOLD', '2026-10-12', 9.3]].forEach(function (h, i) { runs.push(entry(20 + i, h[0], h[1], T, { membrane: 'HP6-25', membrane_lot: 'R07', loading: 0.3 }, [unit('durability', '', { 'Degradation rate': h[2], V_initial: 1.81, V_final: 1.815 })])); });
  S.analysis = S.analysis && typeof S.analysis === 'object' ? S.analysis : { schema: 2, runs: [] };
  S.analysis.runs = (S.analysis.runs || []).concat(runs);
}

/* The years Planning's timeframe grid offers (rdcore.js, December 7), headless: last year, this year and the next
   two by default; a person's own choice of a first and a last year, counted from this one, at most four years and
   always this one; one end moved, the other giving way. Then mutants of rdcore.js that these checks must catch.

     node test/gantt_years.js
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

function checks(RD) {
  eq('at most four years', RD.GANTT_YEARS_MAX, 4);
  eq('the default: last year, this year and the next two', RD.ganttGridYears(2026), [2025, 2026, 2027, 2028]);
  eq('it moves on with the calendar', RD.ganttGridYears(2027, null), [2026, 2027, 2028, 2029]);

  /* a person's own choice */
  eq('three back to this year', RD.ganttGridYears(2026, { from: -3, to: 0 }), [2023, 2024, 2025, 2026]);
  eq('this year and the next three', RD.ganttGridYears(2026, { from: 0, to: 3 }), [2026, 2027, 2028, 2029]);
  eq('fewer years', RD.ganttGridYears(2026, { from: 0, to: 1 }), [2026, 2027]);
  eq('this year alone', RD.ganttGridYears(2026, { from: 0, to: 0 }), [2026]);
  eq('the choice moves on with the calendar too', RD.ganttGridYears(2027, { from: -2, to: 1 }), [2025, 2026, 2027, 2028]);

  /* what reads as a choice; the rest (and the default itself) is the default */
  eq('a choice reads as itself', RD.ganttYearsPref({ from: -2, to: 1 }), { from: -2, to: 1 });
  eq('extra fields are dropped', RD.ganttYearsPref({ from: -2, to: 1, x: 1 }), { from: -2, to: 1 });
  eq('the default is never a choice', RD.ganttYearsPref({ from: -1, to: 2 }), null);
  eq('five years is not', RD.ganttYearsPref({ from: -2, to: 2 }), null);
  eq('four years is', RD.ganttYearsPref({ from: -3, to: 0 }), { from: -3, to: 0 });
  eq('this year left out, ahead', RD.ganttYearsPref({ from: 1, to: 2 }), null);
  eq('this year left out, behind', RD.ganttYearsPref({ from: -2, to: -1 }), null);
  eq('the wrong way round', RD.ganttYearsPref({ from: 0, to: -1 }), null);
  eq('not whole years', RD.ganttYearsPref({ from: -0.5, to: 1 }), null);
  eq('not a whole last year', RD.ganttYearsPref({ from: 0, to: 1.5 }), null);
  eq('text', RD.ganttYearsPref({ from: '-1', to: '1' }), null);
  eq('half a choice', RD.ganttYearsPref({ from: -1 }), null);
  eq('nothing, or not an object', [RD.ganttYearsPref(null), RD.ganttYearsPref(undefined), RD.ganttYearsPref('2025-2028'), RD.ganttYearsPref(3)], [null, null, null, null]);
  eq('NaN and infinity', [RD.ganttYearsPref({ from: NaN, to: 1 }), RD.ganttYearsPref({ from: -Infinity, to: 0 })], [null, null]);
  eq('a bad stored choice shows the default', RD.ganttGridYears(2026, { from: 2, to: 5 }), [2025, 2026, 2027, 2028]);
  eq('an array is no choice', RD.ganttGridYears(2026, [-3, 0]), [2025, 2026, 2027, 2028]);

  /* moving one end */
  eq('first year back three: the last gives way to this year', RD.ganttYearsSet(null, 'from', -3), { from: -3, to: 0 });
  eq('first year back two: the last gives way a year', RD.ganttYearsSet(null, 'from', -2), { from: -2, to: 1 });
  eq('first year this year: the last stays', RD.ganttYearsSet(null, 'from', 0), { from: 0, to: 2 });
  eq('last year three ahead: the first gives way to this year', RD.ganttYearsSet(null, 'to', 3), { from: 0, to: 3 });
  eq('last year this year: the first stays', RD.ganttYearsSet(null, 'to', 0), { from: -1, to: 0 });
  eq('back where the default is: the default', RD.ganttYearsSet({ from: 0, to: 3 }, 'from', -1), null);
  eq('the last year back: the default', RD.ganttYearsSet({ from: -1, to: 0 }, 'to', 2), null);
  eq('the first year past this one stays this one', RD.ganttYearsSet(null, 'from', 2), { from: 0, to: 2 });
  eq('the last year before this one stays this one', RD.ganttYearsSet(null, 'to', -2), { from: -1, to: 0 });
  eq('no further back than three', RD.ganttYearsSet(null, 'from', -9), { from: -3, to: 0 });
  eq('no further ahead than three', RD.ganttYearsSet(null, 'to', 9), { from: 0, to: 3 });
  eq('a select\'s value is text', RD.ganttYearsSet(null, 'to', '1'), { from: -1, to: 1 });
  eq('nothing picked changes nothing', [RD.ganttYearsSet({ from: 0, to: 1 }, 'from', ''), RD.ganttYearsSet({ from: 0, to: 1 }, 'to', 'x'), RD.ganttYearsSet(null, 'from', null)], [{ from: 0, to: 1 }, { from: 0, to: 1 }, null]);
  eq('an unknown end changes nothing', RD.ganttYearsSet({ from: 0, to: 1 }, 'middle', -3), { from: 0, to: 1 });
  eq('from a bad stored choice: from the default', RD.ganttYearsSet({ from: 5, to: 9 }, 'to', 1), { from: -1, to: 1 });
}

checks(loadRD(RD_SRC));

const RD_MUTANTS = [
  ['three years at most', 'var GANTT_YEARS_MAX = 4;', 'var GANTT_YEARS_MAX = 3;'],
  ['the default starts this year', 'var GANTT_YEARS_DEFAULT = { from: -1, to: 2 };', 'var GANTT_YEARS_DEFAULT = { from: 0, to: 3 };'],
  ['the default ends a year early', 'var GANTT_YEARS_DEFAULT = { from: -1, to: 2 };', 'var GANTT_YEARS_DEFAULT = { from: -1, to: 1 };'],
  ['nothing stored breaks the grid', 'if (!v) return null;\n    var f = v.from, t = v.to;', 'var f = v.from, t = v.to;'],
  ['parts of a year read', 'if (f !== Math.floor(f) || t !== Math.floor(t)) return null;', "if (typeof f !== 'number' || typeof t !== 'number' || isNaN(f) || isNaN(t)) return null;"],
  ['a part of a last year reads', 'if (f !== Math.floor(f) || t !== Math.floor(t)) return null;', 'if (f !== Math.floor(f)) return null;'],
  ['this year may be left out ahead', 'if (f > 0 || t < 0 || t - f >= GANTT_YEARS_MAX) return null;', 'if (t < 0 || t - f >= GANTT_YEARS_MAX) return null;'],
  ['this year may be left out behind', 'if (f > 0 || t < 0 || t - f >= GANTT_YEARS_MAX) return null;', 'if (f > 0 || t - f >= GANTT_YEARS_MAX) return null;'],
  ['five years allowed', 'if (f > 0 || t < 0 || t - f >= GANTT_YEARS_MAX) return null;', 'if (f > 0 || t < 0 || t - f > GANTT_YEARS_MAX) return null;'],
  ['the default stored as a choice', 'if (f === GANTT_YEARS_DEFAULT.from && t === GANTT_YEARS_DEFAULT.to) return null;', ''],
  ['the grid stops a year short', 'for (var y = nowYear + p.from; y <= nowYear + p.to; y++) out.push(y);', 'for (var y = nowYear + p.from; y < nowYear + p.to; y++) out.push(y);'],
  ['the grid ignores the choice', 'var p = ganttYearsPref(pref) || GANTT_YEARS_DEFAULT, out = [];', 'var p = GANTT_YEARS_DEFAULT, out = [];'],
  ['nothing picked reads as this year', "if (value === '' || value == null || !isFinite(v)) return ganttYearsPref(p);", 'if (!isFinite(v)) return ganttYearsPref(p);'],
  ['the first year may pass this one', 'f = Math.min(0, Math.max(1 - GANTT_YEARS_MAX, v));', 'f = Math.max(1 - GANTT_YEARS_MAX, v);'],
  ['the first year may go back any way', 'f = Math.min(0, Math.max(1 - GANTT_YEARS_MAX, v));', 'f = Math.min(0, v);'],
  ['the last year does not give way', '      if (t - f >= GANTT_YEARS_MAX) t = f + GANTT_YEARS_MAX - 1;\n', ''],
  ['the last year may fall before this one', 't = Math.max(0, Math.min(GANTT_YEARS_MAX - 1, v));', 't = Math.min(GANTT_YEARS_MAX - 1, v);'],
  ['the last year may go ahead any way', 't = Math.max(0, Math.min(GANTT_YEARS_MAX - 1, v));', 't = Math.max(0, v);'],
  ['the first year does not give way', '      if (t - f >= GANTT_YEARS_MAX) f = t - GANTT_YEARS_MAX + 1;\n', ''],
  ['any other end is the last year', "} else if (which === 'to') {", '} else {'],
  ['a moved end starts from the default', 'var p = ganttYearsPref(pref) || GANTT_YEARS_DEFAULT, f = p.from, t = p.to, v = Number(value);', 'var p = GANTT_YEARS_DEFAULT, f = p.from, t = p.to, v = Number(value);']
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

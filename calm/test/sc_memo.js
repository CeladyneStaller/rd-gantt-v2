/* The engine memo in the pages (kit/core.js, December 9; claude/performance-audit.md). A page turns it on while it
   draws and off when the drawing is done; it keeps the same engine map while the data is unchanged, so a drawing that
   changed no data works nothing out again. What these checks hold it to, on one board:
     - every view the board's navigation reaches reads the same, letter for letter, with the memo as without;
     - the memo is off between drawings;
     - a drawing after a change of view only (a menu) works no score out again: it takes them from the memo;
     - a change through C.mutate shows at once, as without the memo;
     - engineMap gives the same map while the data is unchanged, and a new one after a change;
     - a new data object (Restore the sample data) starts a new stamp;
     - the test simulator's guard: a test's own edit gets its version bump; an app change without one is reported.

     node test/sc_memo.js out/Plan-A.dc.html
*/
const path = require('path');
const { Sim, done, memoSeen } = require('./dc');

const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'out', 'Plan-A.dc.html'));
const BOARD = path.basename(file).replace(/\.dc\.html$/, '');
/* the navigation each board's walk clicks through: [the container's aria-label, how many of its buttons] */
const NAV = {
  'Plan-A': [['Views', 9]],
  Main: [['Objectives', 6], ['Objective sections', 9]],
  'Sales-A': [['Objectives', 6], ['Objective sections', 9]],
  'Mine-A': [['View', 4]],
  'Spec-A': [['Products', 12]],
  'Orders-A': [['Orders pages', 12]],
  'Usage-A': [['Usage pages', 8]]
}[BOARD] || [];

const REUSE = ['Plan-A', 'Main', 'Sales-A', 'Mine-A'].indexOf(BOARD) >= 0;
let s = new Sim(file);
const RD = s.ns.RD;
const clickables = (sim, within) => sim.all((el) => !!el.on.onClick && !el.attrs.disabled, { within: within });
/* the board's walk: each nav container's buttons in turn; for two containers, the second's for each of the first's */
function walk(sim) {
  const texts = [['start', sim.text]];
  const press = (within, i) => {
    const b = clickables(sim, within)[i];
    if (!b) return false;
    const label = (b.attrs['aria-label'] || '') + '|' + i;
    sim.fire(b, 'onClick');
    texts.push([within + ' ' + label, sim.text]);
    return true;
  };
  if (NAV.length === 1) { for (let i = 0; i < NAV[0][1]; i++) if (!press(NAV[0][0], i)) break; }
  if (NAV.length === 2) {
    for (let i = 0; i < NAV[0][1]; i++) {
      if (!press(NAV[0][0], i)) break;
      for (let j = 0; j < NAV[1][1]; j++) if (!press(NAV[1][0], j)) break;
    }
  }
  return texts;
}

s.step('every view the navigation reaches reads the same with the memo as without', () => {
  const on = walk(s);
  const keep = RD.cacheOn;
  RD.cacheOn = () => {};   // the kit calls it only if it is a function; a no-op is the memo off
  let off;
  try { off = walk(new Sim(file)); } finally { RD.cacheOn = keep; }
  s.ok(on.length > 1, BOARD + ': the walk reached ' + (on.length - 1) + ' views');
  const diff = on.findIndex((x, i) => !off[i] || x[1] !== off[i][1]);
  s.eq(BOARD + ': the same text on every view (' + on.length + ')', diff < 0 ? 'same' : 'differs at ' + on[diff][0], 'same');
  s.eq('the walk took the same steps', on.map((x) => x[0]), off.map((x) => x[0]));
});

s = new Sim(file);
s.step('the memo is off between drawings, on while the page draws', () => {
  s.render();
  s.eq('off after a drawing', RD.cacheStats().live, false);
  let liveInside = null;
  const keep = s.c.uiVM;
  s.c.uiVM = function () { liveInside = RD.cacheStats().live; return keep.apply(this, arguments); };
  try { s.render(); } finally { s.c.uiVM = keep; }
  s.eq('on while drawing', liveInside, true);
  s.eq('and its stamp is the page\'s', RD.cacheStats().stamp, s.c.dataStamp());
});

s.step('a drawing after a change of view only takes its scores from the memo', () => {
  s.c.D.version = (s.c.D.version || 0) + 1;   // a new stamp: the next drawing works everything out
  s.render();
  const cold = RD.cacheStats().misses;
  s.render();
  const a = RD.cacheStats();
  s.c.setState({ menu: 'memo-test' });
  s.render();
  s.c.setState({ menu: '' });
  s.render();
  const b = RD.cacheStats();
  s.eq('the same stamp', b.stamp, a.stamp);
  /* the boards whose views score on C.engineMap's map; Product spec, Orders and Usage build maps of their own each
     drawing, so their memo lasts one drawing */
  if (REUSE) {
    /* the KPI lists the views score against are kept while the data is unchanged too (Planning's per engine map,
       the KPI module's per document, C.keep), so the memo finds every score again */
    s.eq('no score worked out again (a fresh drawing works out ' + cold + ')', b.misses - a.misses, 0);
    s.ok(b.hits > a.hits, 'scores taken from the memo (' + (b.hits - a.hits) + ')');
  }
});

s.step('a change through C.mutate shows at once, as without the memo', () => {
  /* a percentage key result, moved through the app's own change */
  const D = s.c.D;
  let kr = null;
  Object.keys(D.docs || {}).forEach((k) => (D.docs[k].keyResults || []).forEach((x) => { if (!kr && x.trackingType === 'percentage' && x.progress != null) kr = x; }));
  s.ok(!!kr, 'a percentage key result in the sample');
  if (!kr) return;
  const st0 = s.c.dataStamp();
  const em0 = s.c.engineMap({ x: D.docs[Object.keys(D.docs)[0]] });
  s.eq('the same map while nothing changed', s.c.engineMap({ x: D.docs[Object.keys(D.docs)[0]] }), em0);
  const was = kr.progress, before = RD.keyResultScore(kr.id, s.c.engineMap(D.docs));
  s.c.mutate(() => { kr.progress = was === 5 ? 6 : 5; }, { quiet: true });
  s.render();
  s.ok(s.c.dataStamp() !== st0, 'a new stamp after the change');
  s.ok(s.c.engineMap({ x: D.docs[Object.keys(D.docs)[0]] }) !== em0, 'a new map after the change');
  const after = RD.keyResultScore(kr.id, s.c.engineMap(D.docs));
  s.eq('the key result scores its new progress', [before, after], [was, kr.progress]);
  /* a drawing's text: the same with the memo as without, after the change */
  const withMemo = s.render().text;
  const keep = RD.cacheOn;
  RD.cacheOn = () => {};
  let without;
  try { without = s.render().text; } finally { RD.cacheOn = keep; }
  s.eq('the page after the change reads the same with the memo as without', withMemo === without, true);
});

s.step('a new data object starts a new stamp', () => {
  const st0 = s.c.dataStamp().split(':')[0];
  s.c.resetData();
  s.render();
  s.ok(s.c.dataStamp().split(':')[0] !== st0, 'Restore the sample data: another stamp');
});

s.step('the simulator\'s guard: a test\'s own edit is bumped; an app change without a bump is reported', () => {
  const seen = memoSeen();
  const bumped0 = seen.bumped, v0 = s.c.D.version || 0;
  const o = (s.c.D.portfolio.objectives || [])[0];
  o.statement = o.statement + ' (edited by a test)';
  s.render();
  s.eq('a test\'s edit: bumped once', [seen.bumped - bumped0, (s.c.D.version || 0) - v0], [1, 1]);
  const app0 = seen.app.size;
  s.fire({ tag: 'button', attrs: {}, kids: [], textParts: ['A test button'], on: { onClick: () => { o.statement = o.statement + ' (and by a handler)'; } } }, 'onClick');
  const why = [...seen.app.keys()].find((k) => /handler|onClick/.test(k));
  s.eq('an app change without a bump: reported', [seen.app.size - app0, !!why], [1, true]);
  if (why) seen.app.delete(why);   // the guard worked; this suite's own run stays clean
});

done();

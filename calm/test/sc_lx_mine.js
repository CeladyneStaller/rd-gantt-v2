/* Layered projects in My Projects (December 17, 2026; claude/layers-across-apps.md, decided M-1 A, M-2 A), clicking the
   real controls on the sample (Tuesday October 13, 2026).
   M-1: a project under another sits inside the one above it, after that project's own objectives, its line reading
   "Under X"; the one above shows whenever one under it does, even with none of its own objectives yours. M-2: the
   project above counts what its score takes in ("5 objectives, 2 in the projects under it"), leaving out one under it
   tentative or dropped by a record of its own; its next milestone is the earliest open one in it or under it, shared
   ones included, naming the project it is in when that is below; on the timeline a folded project takes in the projects
   under it, their objectives and their milestones.
     node test/sc_lx_mine.js out/Mine-A.dc.html */
const { Sim, done } = require('./dc');

const file = process.argv[2] || 'out/Mine-A.dc.html';
const DAY = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
let s;
const store = {};
const useStore = () => { global.window.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }; };
console.log('board:', file);

/* Coating line commissioning under Roll-to-roll membrane scale-up, Inline thickness gauge under that, each with one of
   Maya's objectives; the gauge's install, the earliest open milestone under Roll-to-roll; the Humidity test rig, made in
   Low-humidity durability, also in Tera component lock */
function layer() {
  s.c.mutate((D) => {
    const PP = D.portfolio;
    PP.initiatives.push(
      { id: 'INIT-FC-01-A', divisionId: 'DIV-FC', parentId: 'INIT-FC-01', name: 'Coating line commissioning', desc: '', plannedStart: DAY('2026-10-01'), plannedEnd: DAY('2027-02-26'), productId: null, modelId: null, order: 3 },
      { id: 'INIT-FC-01-B', divisionId: 'DIV-FC', parentId: 'INIT-FC-01-A', name: 'Inline thickness gauge', desc: '', plannedStart: DAY('2026-11-02'), plannedEnd: DAY('2027-03-19'), productId: null, modelId: null, order: 4 });
    const ob = (id, init, st, a, b, q) => ({ id: id, divisionId: 'DIV-FC', initiativeId: init, quarter: q || '2026Q4', statement: st, owner: ['maya@celadyne.com'], plannedStart: DAY(a), plannedEnd: DAY(b), milestoneIds: [], productId: null, modelId: null, order: 9 });
    PP.objectives.push(
      ob('OBJ-FC-2026Q4-06', 'INIT-FC-01-A', 'Commission the second coating head', '2026-11-02', '2026-12-18'),
      ob('OBJ-FC-2027Q1-02', 'INIT-FC-01-B', 'Match the inline gauge to offline micrometry', '2026-11-16', '2027-03-12'));
    PP.milestones.push(
      { id: 'MS-FC-01-B1', initiativeId: 'INIT-FC-01-B', name: 'Gauge installed on the line', plannedDate: DAY('2026-10-30'), completedDate: null, trl: null, mrl: null, order: 3 },
      { id: 'MS-FC-02-X1', initiativeId: 'INIT-FC-02', alsoIn: ['INIT-EL-01'], name: 'Humidity test rig delivered', plannedDate: DAY('2026-10-20'), completedDate: null, trl: null, mrl: null, order: 1, external: true, partner: 'Apex Test Systems' });
    D.docs['EXEC-DIV-FC'].keyResults.push(
      { id: 'KR-FC-2026Q4-06-1', objectiveId: 'OBJ-FC-2026Q4-06', statement: 'Second head running at line speed', trackingType: 'percentage', progress: 72, order: 1 },
      { id: 'KR-FC-2027Q1-02-1', objectiveId: 'OBJ-FC-2027Q1-02', statement: 'Gauge within 0.5 µm of micrometry', trackingType: 'percentage', progress: 30, order: 1 });
  }, { quiet: true });
}
const fresh = (who) => {
  Object.keys(store).forEach((k) => { delete store[k]; });
  s = new Sim(file);
  useStore();
  if (who !== undefined) s.c.setViewer(who);
  layer();
  s.c.setState({ toasts: [], mine_q: '' });
  return s.render();
};
const teamScope = (q) => { s.click('Settings'); s.check(q, true, { within: 'team-scope' }); s.click('Close'); return s; };
const rows = () => s.vals.sh.rows.filter((r) => r.isRow);
const row = (k) => rows().find((r) => r.k === k) || null;
const keys = () => rows().map((r) => r.k);
const P = () => s.c.D.portfolio;
const roll = () => s.vals.sh.roll;

fresh('corey@celadyne.com');
s.step('M-1: Team Projects nests each project inside the one above it, after that project’s own objectives', () => {
  teamScope('~Every division');
  s.click('Team Projects');
  const k = keys(), at = (x) => k.indexOf(x);
  s.ok(at('p:INIT-FC-01') >= 0 && at('p:INIT-FC-01-A') > at('p:INIT-FC-01') && at('p:INIT-FC-01-B') > at('p:INIT-FC-01-A'), 'Roll-to-roll, then Coating line commissioning, then the gauge');
  const own = P().objectives.filter((o) => o.initiativeId === 'INIT-FC-01').map((o) => 'o:' + o.id).filter((x) => at(x) >= 0);
  s.ok(own.length > 0 && own.every((x) => at(x) > at('p:INIT-FC-01') && at(x) < at('p:INIT-FC-01-A')), 'Roll-to-roll’s own objectives first');
  s.ok(at('o:OBJ-FC-2026Q4-06') > at('p:INIT-FC-01-A') && at('o:OBJ-FC-2026Q4-06') < at('p:INIT-FC-01-B'), 'then Coating line’s, then the gauge');
  s.ok(at('p:INIT-FC-02') > at('o:OBJ-FC-2027Q1-02'), 'Low-humidity durability after the whole of Roll-to-roll');
  s.eq('listed once each', ['p:INIT-FC-01-A', 'p:INIT-FC-01-B'].map((x) => k.filter((y) => y === x).length), [1, 1]);
  s.ok(/^Under Roll-to-roll membrane scale-up/.test(row('p:INIT-FC-01-A').sub) && /^Under Coating line commissioning/.test(row('p:INIT-FC-01-B').sub), 'their lines say what they sit under');
  s.ok(/^Fuel Cell/.test(row('p:INIT-FC-01').sub), 'a top-level project: its division');
  s.clean('nesting');
});

s.step('M-2: the project above counts what its score takes in, and its next milestone is the earliest open one under it', () => {
  const own = P().objectives.filter((o) => o.initiativeId === 'INIT-FC-01').length;
  s.ok(row('p:INIT-FC-01').cap.indexOf((own + 2) + ' objectives, 2 in the projects under it') === 0, 'Roll-to-roll: ' + row('p:INIT-FC-01').cap);
  s.ok(row('p:INIT-FC-01-A').cap.indexOf('2 objectives, 1 in the project under it') === 0, 'Coating line: ' + row('p:INIT-FC-01-A').cap);
  s.ok(row('p:INIT-FC-01-B').cap.indexOf('1 objective') === 0 && !/under it/.test(row('p:INIT-FC-01-B').cap), 'the gauge: its own');
  s.eq('Roll-to-roll’s next milestone: the gauge’s install, below it', row('p:INIT-FC-01').dateSub, 'Next milestone: Gauge installed on the line, in Inline thickness gauge');
  s.eq('the gauge’s own: no “in”', row('p:INIT-FC-01-B').dateSub, 'Next milestone: Gauge installed on the line');
  s.eq('Tera component lock: the shared rig is in it too, so no “in”', row('p:INIT-EL-01').dateSub, 'Next milestone: Humidity test rig delivered');
  s.c.mutate((D) => { D.portfolio.commitState = (D.portfolio.commitState || []).concat([{ kind: 'initiative', itemId: 'INIT-FC-01-B', status: 'tentative', basis: 'other', decides: 'Gauge vendor quote', decideBy: null, at: s.c.D.today, by: 'corey@celadyne.com' }]); }, { quiet: true });
  s.render();
  s.ok(row('p:INIT-FC-01-A').cap.indexOf('1 objective') === 0 && !/under it/.test(row('p:INIT-FC-01-A').cap), 'the gauge tentative on its own: out of what Coating line counts');
  s.ok(row('p:INIT-FC-01').cap.indexOf((own + 1) + ' objectives, 1 in the project under it') === 0, 'and out of Roll-to-roll’s');
  s.ok(!!row('p:INIT-FC-01-B'), 'still listed, under Coating line');
});

s.step('M-1: Owned Projects keeps the projects above one of yours, even with none of their objectives yours', () => {
  fresh('toru@celadyne.com');
  s.c.mutate((D) => { D.portfolio.objectives.find((o) => o.id === 'OBJ-FC-2027Q1-02').owner = ['toru@celadyne.com']; }, { quiet: true });
  s.render();
  s.ok(!P().objectives.some((o) => (o.initiativeId === 'INIT-FC-01' || o.initiativeId === 'INIT-FC-01-A') && (o.owner || []).indexOf('toru@celadyne.com') >= 0), 'none of theirs is Toru’s');
  const k = keys(), at = (x) => k.indexOf(x);
  s.ok(at('p:INIT-FC-01') >= 0 && at('p:INIT-FC-01-A') > at('p:INIT-FC-01') && at('p:INIT-FC-01-B') > at('p:INIT-FC-01-A'), 'Roll-to-roll and Coating line hold the gauge');
  s.ok(at('o:OBJ-FC-2027Q1-02') > at('p:INIT-FC-01-B'), 'his gauge objective inside');
  s.ok(!k.some((x) => /^o:/.test(x) && (P().objectives.find((o) => 'o:' + o.id === x) || {}).initiativeId === 'INIT-FC-01-A'), 'none of Coating line’s own objectives');
});

s.step('M-2: on the timeline, a folded project takes in the projects under it, their objectives and their milestones', () => {
  fresh('corey@celadyne.com');
  teamScope('~Every division');
  s.click('Team Projects');
  const T = () => roll().tl.rows;
  const k = T().map((r) => r.k), at = (x) => k.indexOf(x);
  s.ok(at('tlp:INIT-FC-01-A') > at('tlp:INIT-FC-01') && at('tlp:INIT-FC-01-B') > at('tlp:INIT-FC-01-A'), 'the timeline nests them too');
  const open = T().find((r) => r.k === 'tlp:INIT-FC-01');
  const br = { 'INIT-FC-01': 1, 'INIT-FC-01-A': 1, 'INIT-FC-01-B': 1 };
  const shown = T().filter((r) => r.isObj && br[(P().objectives.find((o) => 'tlo:' + o.id === r.k) || {}).initiativeId]).length;
  s.ok(!open.flags.some((f) => /Gauge installed/.test(f.title)), 'open: Roll-to-roll’s own milestones only');
  s.click('Fold Roll-to-roll membrane scale-up');
  const f = T().find((r) => r.k === 'tlp:INIT-FC-01');
  s.eq('folded: one row for the whole of it', T().filter((r) => /INIT-FC-01-|OBJ-FC-2026Q4-06|OBJ-FC-2027Q1-02/.test(r.k)).length, 0);
  s.eq('its count takes in theirs', [shown >= 3, f.count], [true, shown + ' objectives']);
  s.ok(f.flags.some((x) => /Gauge installed/.test(x.title)), 'and the gauge’s milestone');
  s.click('Open Roll-to-roll membrane scale-up');
  s.ok(T().some((r) => r.k === 'tlp:INIT-FC-01-A'), 'unfolded: back');
});

done();

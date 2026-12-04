/* Tentative goals (December 4) outside Planning. Planning records them (portfolio.commitState); here the record is
   added the way a saved plan brings it in, and the screens are read as rendered:
     Execution and Sales   the objective's head (a Tentative or Dropped tag, the note, "Outside rollups" by its own
                           score, no slip alarm while tentative), and the sidebar (a hatched or hollow dot)
     My Projects           the project's tag and caption, and the roll-up that leaves its objectives out

     node test/sc_ptg_apps.js out/Main.dc.html | out/Sales-A.dc.html | out/Mine-A.dc.html
*/
const { Sim, done, textOf } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Main.dc.html';
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = D('2026-10-13');
const MINE = /Mine-A/.test(FILE), SALES = /Sales-A/.test(FILE);

const s = new Sim(FILE);
const P = () => s.c.D.portfolio;
const add = (rec) => { P().commitState.push(rec); s.c.bump(); s.render(); };
const rec = (n, kind, itemId, status, extra) => Object.assign({ id: 'CMT-' + itemId + '-' + n, kind: kind, itemId: itemId, status: status, act: status === 'tentative' ? 'made' : status, day: TODAY - 3, by: 'corey@celadyne.com', note: '' }, extra || {});
const objRow = (name) => s.vals.sh.objGroups.reduce((a, g) => a.concat(g.objs), []).find((o) => o.name === name) || null;

if (!MINE) {
  const X = SALES
    ? { init: 'INIT-BD-01', initName: 'Utility pilot program', obj: 'OBJ-BD-2026Q4-01', name: 'Close three utility pilot agreements', other: 'Build the Q1 hydrogen-hub pipeline', otherIn: true, div: 'Business Development', unit: 'the unit' }
    : { init: 'INIT-EL-01', initName: 'Tera component lock', obj: 'OBJ-EL-2026Q4-01', name: 'Qualify the 10-cell short stack for durability testing', other: 'Cut stack cost 18%', otherIn: false, div: 'Electrolyzer' };

  s.step('a committed objective: no marks', () => {
    s.eq('on screen', s.vals.sh.obj.id, X.obj);
    s.eq('no tag, no note, nothing outside', [s.vals.sh.obj.hasTent, s.vals.sh.head.tent, s.vals.sh.head.score.hasOut], [false, null, false]);
    s.ok(!/t-tent|t-drop/.test(objRow(X.name).dotCls), 'sidebar dot by score');
    s.clean('committed');
  });

  s.step('a slow task trips the slip alarm, as today', () => {
    s.c.D.docs[s.c.ctx.docKey].tasks.push({ id: 'TSK-TEST-TENT', objectiveId: X.obj, name: 'Long soak test', plannedStart: TODAY - 100, plannedEnd: TODAY + 50, percentComplete: 5, actualStart: TODAY - 100, actualEnd: null });
    s.c.bump(); s.render();
    s.ok(s.vals.sh.head.alarm === true && s.has('Build revised plan'), 'the alarm');
  });

  s.step('its initiative made tentative in Planning', () => {
    const own = RD.objectiveScore(X.obj, s.c.ctx.em);
    add(rec(1, 'initiative', X.init, 'tentative', { basis: 'grant', decideBy: D('2027-01-29'), decides: 'DOE selection notice', note: 'Waiting on the award' }));
    s.eq('the head\'s tag', [s.vals.sh.obj.hasTent, s.vals.sh.obj.tentTag, s.vals.sh.obj.tentCls], [true, 'Tentative', 'tag tent']);
    const tag = s.els.find((e) => e.attrs['data-k'] === 'tent-tag');
    s.eq('the tag on the page, by the title', [tag ? textOf(tag) : '', tag ? tag.attrs.class : '', tag ? tag.attrs.title : ''], ['Tentative', 'tag tent', 'Tentative with ' + X.initName + ' in Planning: outside rollups until committed']);
    s.expect('Tentative with its initiative, ' + X.initName + ', which rests on a grant application (DOE selection notice), expected Jan 29, 2027. Its score shows here but stays out of ' + X.div + '’s, the unit’s and the company’s until it’s committed in Planning, and a slip raises no alarm.');
    s.expect('Outside rollups until committed');
    s.eq('its own score still shows', s.vals.sh.head.score.big, own == null ? '—' : String(Math.round(own)));
    s.ok(s.vals.sh.head.alarm === false && !s.has('Build revised plan'), 'no slip alarm while tentative');
    s.ok(s.vals.sh.head.facts.some((f) => f.label === 'Schedule' && /behind schedule/.test(f.detail)), 'its own schedule still says it is behind');
    const r = objRow(X.name);
    s.eq('sidebar: a hatched dot, and why', [r.dotCls, / tentative, outside rollups\)$/.test(r.title)], ['dot t-tent', true]);
    const o = objRow(X.other);
    s.ok(o && (X.otherIn ? o.dotCls === 'dot t-tent' : !/t-tent/.test(o.dotCls)), 'the other objective follows its own initiative');
    s.eq('the engine', RD.commitOf(P(), 'objective', X.obj).status, 'tentative');
    s.clean('tentative');
  });

  s.step('an overdue decision says so', () => {
    add(rec(2, 'initiative', X.init, 'tentative', { act: 'edited', basis: 'capacity', decideBy: TODAY - 2, decides: '' }));
    s.expect('Tentative with its initiative, ' + X.initName + ', which rests on a capacity plan. Decision 2 days overdue. Its score shows here');
  });

  s.step('dropped in Planning', () => {
    add(rec(3, 'initiative', X.init, 'dropped', { note: 'Not selected for award', day: D('2026-10-12') }));
    s.eq('tag', [s.vals.sh.obj.tentTag, s.vals.sh.obj.tentCls], ['Dropped', 'tag dropped']);
    s.expect('Dropped with its initiative, ' + X.initName + ', on Oct 12, 2026: Not selected for award. Kept on record, outside every score.');
    s.expect('Outside rollups: dropped');
    s.eq('a plain note, a hollow dot', [s.vals.sh.head.tent.cls, objRow(X.name).dotCls], ['note', 'dot t-drop']);
    s.ok(s.vals.sh.head.alarm === false, 'no alarm');
    s.clean('dropped');
  });

  s.step('committed again: as before', () => {
    add(rec(4, 'initiative', X.init, 'committed', { note: 'Award signed' }));
    s.eq('no tag, no note', [s.vals.sh.obj.hasTent, s.vals.sh.head.tent, s.vals.sh.head.score.hasOut], [false, null, false]);
    s.ok(s.vals.sh.head.alarm === true, 'the alarm is back');
    s.ok(!/t-tent|t-drop/.test(objRow(X.name).dotCls), 'sidebar dot by score again');
    s.clean('committed again');
  });
} else {
  /* My Projects, as Erin: her objectives sit in two projects of Fuel Cell */
  const proj = (id) => s.vals.sh.rows.find((r) => r.k === 'p:' + id) || null;
  const em = () => s.c.ctx.em || RD.withPortfolio(P(), Object.keys(s.c.D.docs).reduce((m, k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; return m; }, {}));
  s.step('signed in as Erin', () => {
    s.click('Settings'); s.type('Signed in as', 'erin@celadyne.com'); s.c.closeAllSheets(); s.render();
    s.eq('her projects', [!!proj('INIT-FC-01'), !!proj('INIT-FC-02'), proj('INIT-FC-01').tagText], [true, true, 'Project']);
    s.eq('nothing left out', s.vals.sh.roll.score.hasLeft, false);
  });
  s.step('a tentative project is tagged, and the roll-up leaves it out', () => {
    const all = s.vals.sh.roll.score.big;
    add(rec(1, 'initiative', 'INIT-FC-01', 'tentative', { basis: 'budget', decideBy: D('2026-12-15'), decides: 'Board approves the capex' }));
    const p = proj('INIT-FC-01');
    s.eq('tag', [p.tagText, p.tagCls], ['Tentative project', 'tag mine-ptag tent']);
    s.ok(/\. Tentative: Budget approval: Board approves the capex\. Outside rollups until committed$/.test(p.cap), 'caption: ' + p.cap);
    s.eq('its own score still shows', p.score, String(Math.round(RD.rollupInitiative('INIT-FC-01', P(), em()))));
    s.eq('the other project unchanged', proj('INIT-FC-02').tagText, 'Project');
    const sc = s.vals.sh.roll.score;
    s.eq('left out, and said', [sc.hasLeft, sc.leftText], [true, '2 objectives in tentative or dropped projects left out until committed in Planning']);
    const mine = ['OBJ-FC-2026Q4-03'].map((id) => RD.objectiveScore(id, em())).filter((x) => x != null);
    s.eq('the roll-up: her committed work only', sc.big, mine.length ? String(Math.round(mine.reduce((a, b) => a + b, 0) / mine.length)) : '');
    s.ok(sc.big !== all, 'it changed: ' + all + ' to ' + sc.big);
    s.expect('2 objectives in tentative or dropped projects left out until committed in Planning');
    s.clean('tentative project');
  });
  s.step('a dropped project, and its next milestone', () => {
    add(rec(2, 'initiative', 'INIT-FC-01', 'dropped', { note: 'Not funded' }));
    const p = proj('INIT-FC-01');
    s.eq('tag', [p.tagText, p.tagCls], ['Dropped project', 'tag mine-ptag dropped']);
    s.ok(/\. Dropped: kept on record, outside every score$/.test(p.cap), 'caption');
    s.eq('no next milestone: they dropped with it', [p.hasDate, p.dateSub], [false, '']);
    s.clean('dropped project');
  });
  s.step('committed: as before', () => {
    add(rec(3, 'initiative', 'INIT-FC-01', 'committed'));
    s.eq('tag', proj('INIT-FC-01').tagText, 'Project');
    s.eq('nothing left out', s.vals.sh.roll.score.hasLeft, false);
    s.clean('committed');
  });
}

done();

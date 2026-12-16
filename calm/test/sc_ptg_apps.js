/* Tentative goals (December 4) outside Planning. Planning records them (portfolio.commitState); here the record is
   added the way a saved plan brings it in, and the screens are read as rendered:
     Execution and Sales   an objective tentative or dropped in Planning, on its own or with its initiative, is not
                           there: not in the sidebar, the search (its key results, KPIs, stage-gates, tiles, risks,
                           experiments and orders with it), the Delivered by picker; a link to it says why; a search
                           result clicked after it left says why instead of opening it. Committed again, it is back.
     My Projects           the project's tag and caption, and the roll-up that leaves its objectives out; an objective
                           tagged when it has a decision of its own, and no way into Execution from any of them, nor
                           from an order's sheet
     the Orders app        an order's links into Sales and Execution, only to objectives there

     node test/sc_ptg_apps.js out/Main.dc.html | out/Sales-A.dc.html | out/Mine-A.dc.html | out/Orders-A.dc.html
*/
const { Sim, done } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Main.dc.html';
const D = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2020, 0, 1)) / 86400000);
const TODAY = D('2026-10-13');
const MINE = /Mine-A/.test(FILE), SALES = /Sales-A/.test(FILE), ORDERS = /Orders-A/.test(FILE);

const s = new Sim(FILE);
const P = () => s.c.D.portfolio;
const add = (rec) => { P().commitState.push(rec); s.c.bump(); s.render(); };
const rec = (n, kind, itemId, status, extra) => Object.assign({ id: 'CMT-' + itemId + '-' + n, kind: kind, itemId: itemId, status: status, act: status === 'tentative' ? 'made' : status, day: TODAY - 3, by: 'corey@celadyne.com', note: '' }, extra || {});
const lastToast = () => { const t = (s.c.state.toasts || []).map((x) => x.text); return t[t.length - 1] || ''; };

if (ORDERS) {
  /* PO-1041: Close three utility pilot agreements takes it (Sales), Run full roll-to-roll membrane production delivers it */
  const links = () => { s.click('Actions for PO-1041', { nth: 0 }); const m = s.vals.sh.tb.rows.find((r) => r.ref === 'PO-1041').menu; const out = m.links.map((x) => x.label); s.click('Close menu'); return out; };
  const others = () => { s.click('Actions for PO-1041', { nth: 0 }); s.click('Open the order'); const o = s.vals.ord.order; const out = [o.hasOthers, o.others.map((x) => x.label)]; s.c.closeAllSheets(); s.render(); return out; };
  s.step('both objectives committed: a link to each', () => {
    s.c.setViewer('corey@celadyne.com'); s.c.setState({ toasts: [] }); s.render();
    s.click('Ordered and shipped', { within: 'oa-pages' });
    s.eq('the row\'s menu', links(), ['Open in Sales', 'Open in Execution']);
    s.eq('the order', others(), [true, ['Close three utility pilot agreements, in Sales', 'Run full roll-to-roll membrane production, in Execution']]);
  });
  s.step('the delivering objective tentative in Planning: no link to Execution', () => {
    add(rec(1, 'objective', 'OBJ-FC-2026Q4-01', 'tentative', { basis: 'capacity' }));
    s.eq('the row\'s menu', links(), ['Open in Sales']);
    s.eq('the order', others(), [true, ['Close three utility pilot agreements, in Sales']]);
    s.click('Add order');
    s.ok(s.vals.ord.add.delivOpts.some((o) => o.v === 'OBJ-FC-2026Q4-01'), 'the Orders app still offers it to deliver an order (it is not Execution or Sales)');
    s.c.closeAllSheets(); s.render();
  });
  s.step('and the taking one dropped: no link at all', () => {
    add(rec(1, 'objective', 'OBJ-BD-2026Q4-01', 'dropped', { note: 'Budgets cut' }));
    s.eq('the row\'s menu', links(), []);
    s.eq('the order', others(), [false, []]);
    add(rec(2, 'objective', 'OBJ-FC-2026Q4-01', 'committed'));
    s.eq('the delivering one committed again', links(), ['Open in Execution']);
    s.clean('orders app');
  });
} else if (!MINE) {
  /* finds: a search, and what in its results belongs to the objective (its name, or a tile's own) */
  const X = SALES
    ? { init: 'INIT-BD-01', obj: 'OBJ-BD-2026Q4-01', name: 'Close three utility pilot agreements', sib: 'Build the Q1 hydrogen-hub pipeline', app: 'Sales', div: 'DIV-BD',
        finds: [['Close three utility', 'Close three utility pilot agreements'], ['Sign three pilot', 'Close three utility pilot agreements'], ['Qualified pipeline', 'Close three utility pilot agreements'],
          ['term sheet', 'Close three utility pilot agreements'], ['Snake River', 'Snake River Electric'], ['interconnection studies', 'Close three utility pilot agreements'], ['Sawtooth', 'Close three utility pilot agreements']] }
    : { init: 'INIT-EL-01', obj: 'OBJ-EL-2026Q4-01', name: 'Qualify the 10-cell short stack for durability testing', sib: 'Lock Tera 25-30-R5 components', app: 'Execution', div: 'DIV-EL',
        finds: [['Qualify the 10-cell', 'Qualify the 10-cell short stack'], ['cell-to-cell uniformity', 'Qualify the 10-cell short stack'], ['High-frequency resistance', 'Qualify the 10-cell short stack'],
          ['Durability screen', 'Qualify the 10-cell short stack'], ['Seal creep', 'Qualify the 10-cell short stack'], ['Gasket compression', 'Qualify the 10-cell short stack'], ['Sawtooth', 'Qualify the 10-cell short stack']] };
  const hits = (q) => { s.type('Search', q); const out = [].concat.apply([], (s.vals.sh.search.groups || []).map((g) => (g.items || []).map((i) => i.label + ' | ' + (i.sub || '')))); s.type('Search', ''); return out; };
  const sees = () => X.finds.map((f) => hits(f[0]).some((h) => h.indexOf(f[1]) >= 0));
  const side = () => s.vals.sh.objGroups.reduce((a, g) => a.concat(g.objs.map((o) => o.name)), []);
  const openLink = (objId) => {
    s.click('Settings'); s.click('Open a link');
    s.click('Clear all', { within: 'Parameters' });
    s.type('~Objective', objId, { within: 'Parameters' });
    s.click('Open this link'); s.flush(400);
  };
  const note = (st) => X.name + (st === 'dropped' ? ' was dropped in Planning, so it isn’t in ' + X.app + '.' : ' is tentative in Planning, so it isn’t in ' + X.app + ' until it’s committed.');

  s.step('a committed objective: in the sidebar, and the search finds it and its work', () => {
    s.eq('on screen', s.vals.sh.obj.id, X.obj);
    s.ok(side().indexOf(X.name) >= 0 && side().indexOf(X.sib) >= 0, 'listed, with the other objective of its initiative');
    s.eq('the search: the objective, a key result, a KPI, a stage-gate, a tile or a risk, an experiment or a risk, an order', sees(), X.finds.map(() => true));
    s.clean('committed');
  });

  s.step('made tentative on its own in Planning: gone from the sidebar and the search; the other objective stays', () => {
    add(rec(1, 'objective', X.obj, 'tentative', { basis: 'customer', decideBy: D('2026-11-20'), decides: 'Pilot LOI signed', note: 'Budgets paused' }));
    s.eq('the engine: its own decision, its initiative committed', [RD.commitOf(P(), 'objective', X.obj).status, RD.commitOf(P(), 'objective', X.obj).inherited, RD.commitOf(P(), 'initiative', X.init).status], ['tentative', false, 'committed']);
    s.ok(side().indexOf(X.name) < 0 && side().indexOf(X.sib) >= 0, 'gone; the other one stays: ' + JSON.stringify(side()));
    s.ok(!!s.vals.sh.obj && s.vals.sh.obj.id !== X.obj, 'another objective on screen');
    s.eq('the search finds none of it', sees(), X.finds.map(() => false));
    s.clean('tentative on its own');
  });

  s.step('a link to it opens its division and says why', () => {
    openLink(X.obj);
    s.eq('the banner', [s.vals.sh.banner && s.vals.sh.banner.text, s.vals.sh.banner && s.vals.sh.banner.detail], ['Opened the link.', note('tentative')]);
    s.ok(s.vals.sh.obj && s.vals.sh.obj.id !== X.obj, 'not opened');
    s.eq('its division', s.c.ctx.divId, X.div);
    s.clean('link');
  });

  s.step('committed again: back in the sidebar and the search', () => {
    add(rec(2, 'objective', X.obj, 'committed', { note: 'LOI signed' }));
    s.ok(side().indexOf(X.name) >= 0, 'listed again');
    s.eq('the search finds it again', sees(), X.finds.map(() => true));
    s.clean('committed again');
  });

  s.step('a search result clicked after Planning made it tentative says why, and opens nothing', () => {
    s.click('~' + X.sib, { within: 'Objectives' });
    s.type('Search', X.name.slice(0, 18));
    P().commitState.push(rec(3, 'objective', X.obj, 'tentative', { note: 'Budgets paused again' }));
    s.c.bump();   // another editor's save arrives while the results are on screen
    s.click('~' + X.obj);   // the result, by the id in its line (the sidebar row has none)
    s.eq('it says why', lastToast(), note('tentative'));
    s.ok(s.vals.sh.obj && s.vals.sh.obj.id !== X.obj, 'not opened');
    s.type('Search', '');
    s.clean('stale result');
  });

  s.step('dropped with its initiative: its objectives leave', () => {
    add(rec(1, 'initiative', X.init, 'dropped', { note: 'Not selected for award' }));
    s.eq('the engine', [RD.commitOf(P(), 'objective', X.obj).status, RD.commitOf(P(), 'objective', X.obj).inherited], ['dropped', true]);
    s.ok(side().indexOf(X.name) < 0 && side().indexOf(X.sib) < 0, 'both gone: ' + JSON.stringify(side()));
    s.eq('the search finds none of it', sees(), X.finds.map(() => false));
    openLink(X.obj);
    s.eq('a link says it was dropped', s.vals.sh.banner && s.vals.sh.banner.detail, note('dropped'));
    s.clean('dropped');
  });

  s.step('committed again with its initiative: back', () => {
    add(rec(2, 'initiative', X.init, 'committed', { note: 'Award signed' }));
    add(rec(4, 'objective', X.obj, 'committed', { note: 'LOI signed' }));
    s.ok(side().indexOf(X.name) >= 0 && side().indexOf(X.sib) >= 0, 'both listed');
    s.eq('the search finds it', sees(), X.finds.map(() => true));
    s.clean('back');
  });

  if (SALES) {
    s.step('Add order: an R&D objective tentative in Planning isn’t offered to deliver it, unless the order names it', () => {
      s.click('~' + X.name, { within: 'Objectives' });
      s.click('Orders', { within: 'Objective sections' });
      s.click('Add order');
      const labels = () => s.vals.ord.add.delivOpts.map((o) => o.v);
      s.ok(labels().indexOf('OBJ-FC-2026Q4-01') >= 0, 'committed: offered');
      s.type('Line 1 product', 'PRD-FC-1', { within: 'Editor' });
      s.eq('and suggested for its product', s.vals.ord.add.deliv, 'OBJ-FC-2026Q4-01');
      s.c.closeAllSheets(); s.render();
      add(rec(1, 'objective', 'OBJ-FC-2026Q4-01', 'tentative', { basis: 'capacity' }));
      s.click('Add order');
      s.ok(labels().indexOf('OBJ-FC-2026Q4-01') < 0, 'tentative: not offered');
      s.type('Line 1 product', 'PRD-FC-1', { within: 'Editor' });
      s.ok(s.vals.ord.add.deliv !== 'OBJ-FC-2026Q4-01', 'nor suggested for its product');
      s.c.closeAllSheets(); s.render();
      s.click('Open PO-1041, Tamarack Energy');
      s.click('Change order');
      s.eq('an order it delivers keeps it', [s.vals.ord.add.deliv, labels().indexOf('OBJ-FC-2026Q4-01') >= 0], ['OBJ-FC-2026Q4-01', true]);
      s.c.closeAllSheets(); s.render();
      s.clean('delivered by');
    });
  }
} else {
  /* My Projects, as Erin: her objectives sit in two projects of Fuel Cell */
  const proj = (id) => s.vals.sh.rows.find((r) => r.k === 'p:' + id) || null;
  const obj = (id) => s.vals.sh.rows.find((r) => r.k === 'o:' + id) || null;
  const heads = (id) => s.vals.sh.rows.filter((r) => r.k.indexOf('g:' + id + ':') === 0);
  const em = () => s.c.ctx.em || RD.withPortfolio(P(), Object.keys(s.c.D.docs).reduce((m, k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; return m; }, {}));
  s.step('signed in as Erin', () => {
    s.click('Settings'); s.type('Signed in as', 'erin@celadyne.com'); s.c.closeAllSheets(); s.render();
    /* This quarter and later (the page opens on the current quarter since December 7): her next quarter's objective too */
    s.type('Quarter', '');
    s.eq('her projects', [!!proj('INIT-FC-01'), !!proj('INIT-FC-02'), proj('INIT-FC-01').tagText], [true, true, 'Project']);
    s.eq('nothing left out', s.vals.sh.roll.score.hasLeft, false);
    const o = obj('OBJ-FC-2026Q4-01');
    s.eq('an objective opens Execution, its headers its views', [o.tagText, o.tagCls, o.isLink, o.isPlain, heads('OBJ-FC-2026Q4-01').every((h) => h.gLink)], ['Objective', 'tag', true, false, true]);
    s.eq('one with nothing planned: Plan it in Execution', [obj('OBJ-FC-2027Q1-01').hasAct, obj('OBJ-FC-2027Q1-01').actText], [true, 'Plan it in Execution']);
  });
  s.step('a tentative project is tagged, and the roll-up leaves it out', () => {
    const all = s.vals.sh.roll.score.big;
    add(rec(1, 'initiative', 'INIT-FC-01', 'tentative', { basis: 'budget', decideBy: D('2026-12-15'), decides: 'Board approves the capex' }));
    const p = proj('INIT-FC-01');
    s.eq('tag', [p.tagText, p.tagCls], ['Tentative project', 'tag mine-ptag tent']);
    s.ok(/\. Tentative: Budget approval: Board approves the capex\. Outside rollups until committed$/.test(p.cap), 'caption: ' + p.cap);
    s.eq('its own score still shows (its target leads, December 15)', p.score, String(Math.round(RD.initiativeScoreParts('INIT-FC-01', P(), em(), s.c.D.today).score)));
    s.ok(/^3 objectives: [^.]*\. Scored by its target: [^.]*\. Its objectives: \d+, [a-z ]+\. Tentative: /.test(p.cap), 'how it’s scored comes before the tentative note: ' + p.cap);
    s.eq('the other project unchanged', proj('INIT-FC-02').tagText, 'Project');
    const sc = s.vals.sh.roll.score;
    s.eq('left out, and said', [sc.hasLeft, sc.leftText], [true, '2 tentative or dropped objectives left out until committed in Planning']);
    const mine = ['OBJ-FC-2026Q4-03'].map((id) => RD.objectiveScore(id, em())).filter((x) => x != null);
    s.eq('the roll-up: her committed work only', sc.big, mine.length ? String(Math.round(mine.reduce((a, b) => a + b, 0) / mine.length)) : '');
    s.ok(sc.big !== all, 'it changed: ' + all + ' to ' + sc.big);
    s.expect('2 tentative or dropped objectives left out until committed in Planning');
    const o = obj('OBJ-FC-2026Q4-01');
    s.eq('its objectives: no tag of their own, no way into Execution', [o.tagText, o.tagCls, o.isLink, o.isPlain, o.href, heads('OBJ-FC-2026Q4-01').some((h) => h.gLink)], ['Objective', 'tag', false, true, '', false]);
    s.ok(/^Tentative with its project: not in Execution until it’s committed\. /.test(o.cap), 'caption: ' + o.cap);
    s.eq('no Plan it in Execution', obj('OBJ-FC-2027Q1-01').hasAct, false);
    s.ok(!s.has('Plan it in Execution'), 'not on the page');
    s.clean('tentative project');
  });
  s.step('a dropped project, and its next milestone', () => {
    add(rec(2, 'initiative', 'INIT-FC-01', 'dropped', { note: 'Not funded' }));
    const p = proj('INIT-FC-01');
    s.eq('tag', [p.tagText, p.tagCls], ['Dropped project', 'tag mine-ptag dropped']);
    s.ok(/\. Dropped: kept on record, outside every score$/.test(p.cap), 'caption');
    s.eq('no next milestone: they dropped with it', [p.hasDate, p.dateSub], [false, '']);
    s.ok(/^Dropped with its project: not in Execution\. /.test(obj('OBJ-FC-2026Q4-01').cap), 'its objective says so: ' + obj('OBJ-FC-2026Q4-01').cap);
    s.clean('dropped project');
  });
  s.step('committed: as before', () => {
    add(rec(3, 'initiative', 'INIT-FC-01', 'committed'));
    s.eq('tag', proj('INIT-FC-01').tagText, 'Project');
    s.eq('nothing left out', s.vals.sh.roll.score.hasLeft, false);
    s.eq('its objective opens Execution again', [obj('OBJ-FC-2026Q4-01').isLink, obj('OBJ-FC-2027Q1-01').hasAct], [true, true]);
    s.clean('committed');
  });
  s.step('an objective tentative on its own is tagged, and leads nowhere', () => {
    add(rec(1, 'objective', 'OBJ-FC-2026Q4-03', 'tentative', { basis: 'grant', decides: 'DOE durability call' }));
    const o = obj('OBJ-FC-2026Q4-03');
    s.eq('tag', [o.tagText, o.tagCls], ['Tentative objective', 'tag tent']);
    s.ok(/^Tentative: Grant application: DOE durability call\. Outside rollups and not in Execution until it’s committed\. /.test(o.cap), 'caption: ' + o.cap);
    s.eq('no way into Execution', [o.isLink, o.isPlain, heads('OBJ-FC-2026Q4-03').some((h) => h.gLink)], [false, true, false]);
    s.eq('its project stays committed', proj('INIT-FC-02').tagText, 'Project');
    s.eq('left out of the roll-up', s.vals.sh.roll.score.leftText, '1 tentative or dropped objective left out until committed in Planning');
    s.clean('objective tentative');
  });
  s.step('and dropped on its own', () => {
    add(rec(2, 'objective', 'OBJ-FC-2026Q4-03', 'dropped', { note: 'Not selected' }));
    const o = obj('OBJ-FC-2026Q4-03');
    s.eq('tag', [o.tagText, o.tagCls, o.isLink], ['Dropped objective', 'tag dropped', false]);
    s.ok(/^Dropped in Planning: kept on record, outside every score, not in Execution\. /.test(o.cap), 'caption: ' + o.cap);
    s.clean('objective dropped');
  });
  s.step('an order\'s sheet opens Sales only while its objective is there', () => {
    s.c.setViewer('sam@celadyne.com'); s.c.setState({ toasts: [] }); s.render();
    const o = Object.values(s.c.D.orders.orders).find((x) => x.no === 1041);
    s.c.mutate((Dd) => { Dd.orders.orders[o.id].shipments.push({ id: 'sh2', on: Dd.today, lines: [{ lineId: 'l1', qty: 20 }], by: 'erin@celadyne.com' }); }); s.render();
    const sheet = () => { s.click('Record: Record delivery: PO-1041, Tamarack Energy'); s.click('Back'); const r = [s.vals.ord.order.hasOpenOther, s.vals.ord.order.openOther ? s.vals.ord.order.openOther.label : null]; s.c.closeAllSheets(); s.render(); return r; };
    s.eq('committed: Open in Sales', sheet(), [true, 'Open in Sales']);
    add(rec(1, 'objective', 'OBJ-BD-2026Q4-01', 'tentative', { basis: 'customer' }));
    s.eq('tentative: no way there', sheet(), [false, null]);
    const bo = obj('OBJ-BD-2026Q4-01');
    s.ok(!!bo && /^Tentative: Customer demand\. Outside rollups and not in Sales until it’s committed/.test(bo.cap), 'its row says Sales: ' + (bo && bo.cap));
    s.clean('order sheet');
  });
}

done();

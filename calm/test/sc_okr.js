/* Layered OKRs in the apps (December 7), clicking the real controls.
   Planning: Structure's menus (Put it under another objective…, Add objective under this one, Change link…, Unlink,
   Move to the top level), the link sheet (the objective above, never one below it; Not linked yet, Directly or
   Through its KPIs; the key results a direct link can't take; the shares each key result would have, with a warning
   when KPIs in different units feed one; what changes, now and then), the editor's Above it (a new objective, a
   direct link, Choose KPIs… and back), Structure nesting objectives under their parents at any depth (a pointer in
   their own initiative), deleting an objective (the ones under it move to the top level), and a lead's view.
   Execution, Sales and My Projects: the strip under the score panel (Above it, Under it), each key result's shares,
   the KPIs that feed a key result above, the objectives not linked yet, the CTO and CEO's setting and who may change
   a link with it on or off, the link sheet saving to the plan, deleting a key result or a KPI that a link names,
   the review note, and My Projects' captions. Then: every handler site in mods/okrl and mods/xokr, and in the
   editor's Above it, was fired.

     node test/sc_okr.js out/Plan-A.dc.html     (Main.dc.html, Sales-A.dc.html, Mine-A.dc.html likewise)
*/
const { Sim, done, load } = require('./dc');
const RD = require(require('./engine_path'));
const FILE = process.argv[2] || 'out/Plan-A.dc.html';

/* every handler fired, by its template line */
const fired = new Set();
const origFire = Sim.prototype.fire;
Sim.prototype.fire = function (el, name, extra) { fired.add(name.toLowerCase() + '@' + el.line); return origFire.call(this, el, name, extra); };
const origType = Sim.prototype.type;
Sim.prototype.type = function (q, v, opts) {
  const el = this.all(q, opts).filter((e) => e.on.onChange || e.on.onInput)[(opts && opts.nth) || 0];
  if (el) fired.add((el.on.onChange ? 'onchange' : 'oninput') + '@' + el.line);
  return origType.call(this, q, v, opts);
};
const origCheck = Sim.prototype.check;
Sim.prototype.check = function (q, on, opts) {
  const el = this.all(q, opts).filter((e) => e.on.onChange || e.on.onClick)[(opts && opts.nth) || 0];
  if (el) fired.add((el.on.onChange ? 'onchange' : 'onclick') + '@' + el.line);
  return origCheck.call(this, q, on, opts);
};

/* the sample: Electrolyzer's "Qualify the 10-cell short stack" (O1) and the objectives put under it */
const O1 = 'OBJ-EL-2026Q4-01', O2 = 'OBJ-EL-2026Q4-02', O3 = 'OBJ-FC-2026Q4-01', O5 = 'OBJ-FC-2026Q4-02', O6 = 'OBJ-FC-2026Q4-03', BD = 'OBJ-BD-2026Q4-01';
const KR1 = 'KR-EL-2026Q4-01-1', KR2 = 'KR-EL-2026Q4-01-2', KR3 = 'KR-EL-2026Q4-01-3';
const THICK = 'KPI-FC-2026Q4-01-1-1', COND = 'KPI-FC-2026Q4-01-2-1', PIPE = 'KPI-BD-2026Q4-01-2-1';

let s = new Sim(FILE);
const APPN = s.c.APP;
const P = () => s.c.D.portfolio;
const obj = (id) => P().objectives.find((o) => o.id === id);
const name = (id) => obj(id).statement;
const em = () => { const m = {}; Object.keys(s.c.D.docs).forEach((k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; }); return RD.withPortfolio(P(), m); };
const krOf = (id) => { let out = null; Object.keys(s.c.D.docs).forEach((k) => (s.c.D.docs[k].keyResults || []).forEach((x) => { if (x.id === id) out = x; })); return out; };
const allK = () => Object.keys(s.c.D.docs).reduce((a, k) => a.concat(s.c.D.docs[k].kpis || []), []);
const r0 = (x) => (x == null ? '—' : String(Math.round(x)));
const sheetKind = () => { const t = s.c.sheet(); return t ? t.kind : ''; };
const lastToast = () => { const t = (s.c.state.toasts || []).map((x) => x.text); return t[t.length - 1] || ''; };
const link = () => s.vals.okrl.link;
const signIn = (email) => { s.click('Settings'); s.type('Signed in as', email); s.c.closeAllSheets(); s.render(); };
const radio = (krId) => s.check((el) => el.tag === 'input' && el.attrs.type === 'radio', true, { within: krId });
/* the scores a portfolio would give, on every document */
const withParent = (id, parent) => { const p = JSON.parse(JSON.stringify(P())); const o = p.objectives.find((x) => x.id === id); if (parent) o.parent = parent; else delete o.parent; return p; };
const emOf = (p) => { const m = {}; Object.keys(s.c.D.docs).forEach((k) => { m[k.replace(/^(EXEC|BIZ)-/, '')] = s.c.D.docs[k]; }); return RD.withPortfolio(p, m); };

/* ======================================================================================== Planning */
function planning() {
  const go = (tab) => s.click(tab, { tag: 'button', within: 'Views' });
  const rows = () => s.vals.pst.h.inits;
  const rowsOf = (initId) => { const out = []; let on = false; rows().forEach((r) => { if (r.isInit) on = r.id === initId; else if (on && r.isObj) out.push(r); }); return out; };
  const tags = (r) => (r.linkTags || []).map((t) => t.text);
  const menuBtn = (id, nth) => 'More actions for ' + name(id);
  const menuItems = (id, nth) => { s.click(menuBtn(id), { nth: nth || 0 }); const r = rows().find((x) => x.menuOpen); const out = r ? r.items.map((x) => x.label) : []; s.c.closeMenus(); s.render(); return out; };
  const menu = (id, item, nth) => { s.click(menuBtn(id), { nth: nth || 0 }); s.click(item); };

  s.step('nothing layered yet: the menus offer Add objective under this one and Put it under another objective…', () => {
    go('Structure');
    const items = menuItems(O1);
    s.eq('after Edit', items.slice(0, 3), ['Edit', 'Add objective under this one', 'Put it under another objective…']);
    s.ok(items.indexOf('Change link…') < 0 && items.indexOf('Move to the top level') < 0, 'nothing to change or move yet');
    s.eq('no tags yet', rowsOf('INIT-EL-01').map((r) => [r.id, tags(r), r.cls]), [[O1, [], 'pst-crow'], [O2, [], 'pst-crow']]);
    s.clean('structure');
  });

  s.step('put it under another objective, directly: one key result takes its score alone (D-16)', () => {
    menu(O2, 'Put it under another objective…');
    s.eq('the sheet', [sheetKind(), link().title, link().sub, link().hasParent, link().okLabel, link().lines.map((l) => l.t)],
      ['okrl.link', 'Put it under another objective', name(O2), false, 'Keep it at the top level', ['Nothing changes.']]);
    const vs = link().parents.map((o) => o.v);
    s.ok(vs[0] === '' && vs.indexOf(O2) < 0 && vs.indexOf(O1) > 0 && vs.indexOf(BD) > 0, 'every other objective, any division, and the top level');
    s.eq('its label', link().parents.find((o) => o.v === O1).label, name(O1) + ' (Electrolyzer, Q4 2026)');
    s.type('Under objective', O1);
    s.eq('under it, not linked yet', [link().howHead, link().hows.map((h) => [h.label, h.on, h.off]), link().okLabel],
      ['How it counts toward “' + name(O1) + '”', [['Not linked yet', 'true', false], ['Directly, one key result', 'false', false], ['Through its KPIs', 'false', true]], 'Put it under, not linked yet']);
    s.eq('Through its KPIs: none to feed', link().hows[2].title, 'It has no KPIs yet: they are added in Execution or Sales');
    s.expect('It sits under “' + name(O1) + '” and counts toward none of its key results until it is linked.');
    s.click('Directly, one key result', { tag: 'button' });
    s.eq('the key results above', link().direct.map((k) => [k.tag, k.on, k.off, k.sub]), [
      ['KR1', false, false, 'Now its own KPIs. Its score would be this objective’s alone.'],
      ['KR2', false, false, 'Now % completion, 84%. Its score would be this objective’s alone.'],
      ['KR3', false, false, 'Now its own KPIs. Its score would be this objective’s alone.']]);
    s.eq('none picked yet', [link().hasErr, link().err], [true, 'Pick the key result it measures directly, or choose Not linked yet.']);
    radio(KR2);
    const then = emOf(withParent(O2, { objectiveId: O1, direct: KR2 }));
    s.eq('KR2 takes its 52; the objective above moves', link().lines.map((l) => l.t), [
      'KR2 “' + krOf(KR2).statement + '”: 84 now, 52 then (“' + name(O2) + '” alone, its own measure set aside).',
      '“' + name(O1) + '”: 73 now, ' + r0(RD.objectiveScore(O1, then)) + ' then.']);
    s.eq('62 then', r0(RD.objectiveScore(O1, then)), '62');
    s.eq('saves', [link().okLabel, link().hasErr], ['Save link', false]);
    s.click('Save link');
    s.eq('saved on the objective, in the plan', [obj(O2).parent, sheetKind(), lastToast()], [{ objectiveId: O1, direct: KR2 }, '', 'Link saved.']);
    s.eq('scores', [r0(RD.keyResultScore(KR2, em())), r0(RD.objectiveScore(O1, em())), r0(RD.objectiveScore(O2, em()))], ['52', '62', '52']);
    s.eq('Structure nests it, with how it counts', rowsOf('INIT-EL-01').map((r) => [r.id, tags(r), r.cls]),
      [[O1, ['1 objective under it'], 'pst-crow'], [O2, ['Direct: KR2'], 'pst-crow pst-nest']]);
    s.eq('its tag says what', rowsOf('INIT-EL-01')[1].linkTags[0].title, 'Measures “' + krOf(KR2).statement + '” directly: its score is this objective’s.');
    s.clean('direct');
  });

  s.step('through its KPIs: a Fuel Cell objective feeds KR1, each KPI by its target, in different units (D-12, D-14, D-15)', () => {
    s.c.D.docs['EXEC-DIV-FC'].kpis.push({ id: 'KPI-TEST-STRAY', objectiveId: 'OBJ-FC-2027Q1-01', hostType: 'keyResult', hostId: 'KR-FC-2026Q4-01-1', name: 'Stray KPI', target: 3, direction: 'up', unit: 'x' });
    s.c.bump(); s.render();
    menu(O3, 'Put it under another objective…');
    s.type('Under objective', O1);
    s.click('Through its KPIs', { tag: 'button' });
    s.eq('a KPI on its key result that names another objective isn\'t its own', link().feeds.map((x) => x.k), [THICK, COND]);
    s.c.D.docs['EXEC-DIV-FC'].kpis = s.c.D.docs['EXEC-DIV-FC'].kpis.filter((k) => k.id !== 'KPI-TEST-STRAY');
    s.c.bump(); s.render();
    const f = link().feeds;
    s.eq('its two KPIs', f.map((x) => [x.name, x.onKr, x.facts, x.v]), [
      ['Thickness variation (2σ)', 'On its KR1, “' + krOf('KR-FC-2026Q4-01-1').statement + '”', '1.467 µm, at most 1.5 µm, weighs 1.5 µm.', ''],
      ['Proton conductivity', 'On its KR2, “' + krOf('KR-FC-2026Q4-01-2').statement + '”', '92.75 of 95 mS/cm, weighs 95 mS/cm.', '']]);
    s.eq('a key result measured directly is not offered', f[0].opts.map((o) => o.v), ['', KR1, KR3]);
    s.eq('none chosen: under it, not linked yet', [link().okLabel, link().hasShares], ['Put it under, not linked yet', false]);
    s.type('Key result that Thickness variation (2σ) feeds', KR1);
    s.eq('KR1 then: its own measure as big as the one KPI', link().shares.map((x) => [x.head, x.line, x.warn]), [['KR1 then', 'its own measure 50%, Thickness variation (2σ) 50%', false]]);
    s.type('Key result that Proton conductivity feeds', KR1);
    s.eq('KR1 then: its own as an average KPI; 95 weighs 63 times 1.5', link().shares.map((x) => [x.head, x.line, x.warn]),
      [['KR1 then', 'its own measure 33%, Proton conductivity 66%, Thickness variation (2σ) 1%', true]]);
    s.expect('The KPIs that feed it count in different units (µm and mS/cm), so their weights compare plain numbers.');
    const parent = { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }, { kpiId: COND, krId: KR1 }] };
    const then = emOf(withParent(O3, parent));
    s.eq('76 then: the KPIs\' own scores, not the objective\'s 79', [r0(RD.keyResultScore(KR1, then)), r0((48.25 * 35 + 1.5 * 60 + 95 * RD.kpiScoreResolved(allK().find((k) => k.id === COND), allK(), em())) / 144.75)], ['76', '76']);
    s.eq('what changes', link().lines.map((l) => l.t), [
      'KR1 “' + krOf(KR1).statement + '”: 35 now, 76 then (its own measure 33%, Proton conductivity 66%, Thickness variation (2σ) 1%).',
      '“' + name(O1) + '”: 62 now, ' + r0(RD.objectiveScore(O1, then)) + ' then.']);
    s.click('Save link');
    s.eq('saved', [obj(O3).parent, lastToast()], [parent, 'Link saved.']);
    s.eq('its own initiative points to where it sits', rowsOf('INIT-FC-01').filter((r) => r.id === O3).map((r) => [tags(r), r.cls]),
      [[['Sits under “Qualify the 10-cell short stack f…”'], 'pst-crow pst-ptr']]);
    const el = rowsOf('INIT-EL-01');
    s.eq('nested by key result: KR1\'s feeds before KR2\'s direct link', el.map((r) => [r.id, tags(r)]), [
      [O1, ['2 objectives under it']],
      [O3, ['Thickness variation (2σ) feeds KR1, 1%', 'Proton conductivity feeds KR1, 66%']],
      [O2, ['Direct: KR2']]]);
    s.eq('its own initiative and division, where they differ', [el[1].homeText, el[1].div, el[2].hasHome, el[2].div], ['Initiative: Roll-to-roll membrane scale-up', 'Fuel Cell', false, '']);
    s.eq('a feed tag says its weight and share', el[1].linkTags[1].title, 'Proton conductivity feeds “' + krOf(KR1).statement + '”, weighs 95 mS/cm: 66% of it.');
    s.clean('feeds');
  });

  s.step('a KPI that takes its target from Product spec feeds by it: named, read against it, weighed by it, and the preview counts it (December 8)', () => {
    const d = s.c.D.docs['EXEC-DIV-FC'], SP = 'KPI-EL-1-1-1-1', el = s.c.D.docs['EXEC-DIV-EL'];
    d.kpis.push({ id: 'KPI-TEST-SP', objectiveId: O5, hostType: 'keyResult', hostId: 'KR-FC-2026Q4-02-1', linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null });
    d.kpiUpdates.push({ id: 'UPD-TEST-SP', kpiId: 'KPI-TEST-SP', value: 26.5, timestamp: s.c.now(), note: '' });
    /* KR1 has one of its own too (20 of 25 kW): its own measure counts it in the preview */
    el.kpis.push({ id: 'KPI-TEST-OWN', objectiveId: O1, hostType: 'keyResult', hostId: KR1, linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null });
    el.kpiUpdates.push({ id: 'UPD-TEST-OWN', kpiId: 'KPI-TEST-OWN', value: 20, timestamp: s.c.now(), note: '' });
    s.c.bump(); s.render();
    const keep = JSON.stringify(obj(O5).parent || null);
    menu(O5, 'Put it under another objective…');
    s.type('Under objective', O1);
    s.click('Through its KPIs', { tag: 'button' });
    s.eq('its KPI, by Product spec’s target', link().feeds.map((x) => [x.k, x.name, x.facts]), [['KPI-TEST-SP', 'Rated stack power', '26.5 of 25 kW, weighs 25 kW.']]);
    s.type('Key result that Rated stack power feeds', KR1);
    const parent = { objectiveId: O1, feeds: [{ kpiId: 'KPI-TEST-SP', krId: KR1 }] };
    const P2 = withParent(O5, parent);
    const withSpec = (p) => RD.withPortfolio(p, Object.assign({}, emOf(p), s.c.D.spec));
    const then = r0(RD.keyResultScore(KR1, withSpec(P2)));
    s.ok(then !== r0(RD.keyResultScore(KR1, emOf(P2))), 'the target from Product spec moves it (' + then + ')');
    s.ok(link().lines[0].t.indexOf(', ' + then + ' then (') > 0, 'what changes: KR1 ' + then + ' then: ' + link().lines[0].t);
    s.click('Cancel', { within: 'Editor' });
    s.eq('nothing saved', JSON.stringify(obj(O5).parent || null), keep);
    d.kpis = d.kpis.filter((k) => k.id !== 'KPI-TEST-SP');
    d.kpiUpdates = d.kpiUpdates.filter((u) => u.id !== 'UPD-TEST-SP');
    el.kpis = el.kpis.filter((k) => k.id !== 'KPI-TEST-OWN');
    el.kpiUpdates = el.kpiUpdates.filter((u) => u.id !== 'UPD-TEST-OWN');
    s.c.bump(); s.render();
    s.clean('from Product spec');
  });

  s.step('Add objective under this one: a new objective starts under it, not linked yet', () => {
    menu(O1, 'Add objective under this one');
    s.eq('the editor', [sheetKind(), s.vals.plyr.ed.parentV, s.vals.plyr.ed.hows.map((h) => [h.label, h.on, h.off, h.title])],
      ['ped.edit', O1, [['Not linked yet', 'true', false, ''], ['Directly, one key result', 'false', false, ''], ['Through its KPIs', 'false', true, 'A new objective has no KPIs yet']]]);
    s.expect('New objective, under “' + name(O1) + '”');
    s.expect('KPIs are added in Execution or Sales. Once it has some, they can feed key results above, from its menu here or in Execution and Sales.');
    s.type('Statement', 'Build the stack test rig', { within: 'Editor' });
    s.click('Add objective', { within: 'Editor' });
    const o = P().objectives.find((x) => x.statement === 'Build the stack test rig');
    s.ok(!!o, 'added');
    if (!o) return;
    s.eq('under O1, in its division, initiative and quarter', [o.parent, o.divisionId, o.initiativeId, o.quarter], [{ objectiveId: O1 }, 'DIV-EL', 'INIT-EL-01', '2026Q4']);
    s.eq('nested last, not linked yet', rowsOf('INIT-EL-01').map((r) => [r.id === o.id ? 'NEW' : r.id, tags(r)]), [
      [O1, ['3 objectives under it']], [O3, ['Thickness variation (2σ) feeds KR1, 1%', 'Proton conductivity feeds KR1, 66%']], [O2, ['Direct: KR2']], ['NEW', ['Not linked yet']]]);
    s.eq('O1 keeps its score', r0(RD.objectiveScore(O1, em())), '76');
    s.clean('add under');
  });

  s.step('the editor\'s Above it: directly, a key result others count toward can\'t be taken', () => {
    menu(O5, 'Edit');
    s.eq('a top-level objective', [s.vals.plyr.ed.parentV, s.vals.plyr.ed.hasParent, s.vals.plyr.ed.hint], ['', false, 'Optional. An objective under another can measure one of its key results directly, or feed them through its KPIs.']);
    s.type('Under objective', O1, { within: 'Above it' });
    s.click('Directly, one key result', { tag: 'button', within: 'Above it' });
    s.eq('KR1 and KR2 are taken', s.vals.plyr.ed.krs.map((k) => [k.tag, k.off, k.sub]), [
      ['KR1', true, '2 KPIs of other objectives feed it, so it can’t be measured directly.'],
      ['KR2', true, 'Measured directly by “' + name(O2) + '”, so it can’t be measured directly.'],
      ['KR3', false, 'Now its own KPIs. Its score would be this objective’s alone.']]);
    s.click('Save objective', { within: 'Editor' });
    s.eq('not saved without a key result', [sheetKind(), s.vals.ui.sheetErr, obj(O5).parent], ['ped.edit', 'Pick the key result it measures directly, or choose Not linked yet.', undefined]);
    radio(KR3);
    s.expect('The key result takes this objective’s score alone; its own measure is set aside.');
    s.click('Save objective', { within: 'Editor' });
    s.eq('saved', [sheetKind(), obj(O5).parent], ['', { objectiveId: O1, direct: KR3 }]);
    s.eq('KR3 takes its 45; its own 100 is set aside', [r0(RD.keyResultScore(KR3, em())), r0(RD.keyResultOwnScore(KR3, em()))], ['45', '100']);
    /* an edit that doesn't touch Above it leaves the link as it is */
    P().objectives.find((o) => o.id === O5).parent = { objectiveId: O1, direct: KR3, note: 'kept' };
    s.c.bump(); s.render();
    menu(O5, 'Edit');
    s.eq('the draft reads it', [s.vals.plyr.ed.parentV, s.vals.plyr.ed.hows.find((h) => h.on === 'true').label, s.vals.plyr.ed.krs.find((k) => k.on).tag], [O1, 'Directly, one key result', 'KR3']);
    s.type('Statement', 'Root-cause AST degradation at low humidity', { within: 'Editor' });
    s.click('Save objective', { within: 'Editor' });
    s.eq('untouched', [obj(O5).statement, obj(O5).parent], ['Root-cause AST degradation at low humidity', { objectiveId: O1, direct: KR3, note: 'kept' }]);
    P().objectives.find((o) => o.id === O5).parent = { objectiveId: O1, direct: KR3 };
    s.c.bump(); s.render();
    s.clean('editor direct');
  });

  s.step('the editor: Choose KPIs… opens the link sheet, and Back returns to the editor in step', () => {
    menu(O3, 'Edit', 1);
    s.eq('Through its KPIs', [s.vals.plyr.ed.hows.find((h) => h.on === 'true').label, s.vals.plyr.ed.feedsText], ['Through its KPIs', 'Thickness variation (2σ) feeds KR1; Proton conductivity feeds KR1.']);
    s.click('Choose KPIs…');
    s.eq('stacked over the editor', s.c.state.sheets.map((x) => x.kind), ['ped.edit', 'okrl.link']);
    s.click('Back', { within: 'Editor' });
    s.eq('Back: the editor', s.c.state.sheets.map((x) => x.kind), ['ped.edit']);
    s.click('Choose KPIs…');
    s.eq('KR3 is measured directly now: not offered', link().feeds[1].opts.map((o) => o.v), ['', KR1]);
    s.type('Key result that Proton conductivity feeds', '');
    s.eq('KR1 then', link().shares.map((x) => x.line), ['its own measure 50%, Thickness variation (2σ) 50%']);
    s.click('Save link');
    s.eq('back in the editor, its draft in step', [s.c.state.sheets.map((x) => x.kind), s.vals.plyr.ed.feedsText], [['ped.edit'], 'Thickness variation (2σ) feeds KR1.']);
    s.click('Save objective', { within: 'Editor' });
    s.eq('one feed left', obj(O3).parent, { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }] });
    menu(O3, 'Edit', 1);
    s.type('Under objective', O1, { within: 'Above it' });
    s.eq('the objective chosen again: not linked, until Through its KPIs', s.vals.plyr.ed.hows.find((h) => h.on === 'true').label, 'Not linked yet');
    s.click('Through its KPIs', { tag: 'button', within: 'Above it' });
    s.click('Save objective', { within: 'Editor' });
    s.eq('Through its KPIs keeps the feeds it has', obj(O3).parent, { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }] });
    menu(O3, 'Edit', 1);
    s.click('Directly, one key result', { tag: 'button', within: 'Above it' });
    radio(KR1);
    s.click('Through its KPIs', { tag: 'button', within: 'Above it' });
    s.click('Save objective', { within: 'Editor' });
    s.eq('directly, then back to Through its KPIs: the feeds it has are kept', obj(O3).parent, { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }] });
    s.clean('choose kpis');
  });

  s.step('never under itself or an objective below it, at any depth', () => {
    menu(O6, 'Put it under another objective…');
    s.type('Under objective', O3);
    s.click('Put it under, not linked yet');
    s.eq('two levels down', [obj(O6).parent, RD.okrAncestors(P(), O6)], [{ objectiveId: O3 }, [O3, O1]]);
    const items = menuItems(O6, 1);
    s.eq('not linked yet: link it, or move it to the top level', ['Link to the objective above…', 'Unlink from the key results above', 'Move to the top level'].map((x) => items.indexOf(x) >= 0), [true, false, true]);
    const el = rowsOf('INIT-EL-01');
    s.eq('nested at depth 2', el.filter((r) => r.id === O6).map((r) => [r.indStyle, tags(r), r.homeText, r.div]), [['gap: 4px 10px; padding-left: 94px', ['Not linked yet'], 'Initiative: Low-humidity durability', 'Fuel Cell']]);
    s.eq('a parent with one under it', el.find((r) => r.id === O3).linkTags.map((t) => t.text), ['Thickness variation (2σ) feeds KR1, 50%', '1 objective under it']);
    menu(O1, 'Put it under another objective…');
    const vs = link().parents.map((o) => o.v);
    s.eq('none below it is offered', [O1, O2, O3, O5, O6].filter((id) => vs.indexOf(id) >= 0), []);
    s.ok(vs.indexOf(BD) > 0 && vs.indexOf('OBJ-FC-2026Q3-01') > 0, 'the others are');
    s.click('Close', { within: 'Editor' });
    s.eq('closed', sheetKind(), '');
    s.clean('loops');
  });

  s.step('a draft gone stale can\'t save what the rules forbid', () => {
    menu(O6, 'Link to the objective above…');
    s.eq('not linked yet: Link to the objective above', link().title, 'Link it to the objective above');
    s.type('Under objective', O1);
    s.click('Directly, one key result', { tag: 'button' });
    s.eq('KR2 is taken', link().direct.find((k) => k.v === KR2).off, true);
    radio(KR2);   // as if another planner linked it while this sheet was open
    s.eq('said', [link().hasErr, link().err], [true, 'Other objectives already count toward that key result, so it can’t be measured directly.']);
    s.click('Save link');
    s.eq('not saved', [obj(O6).parent, sheetKind(), s.vals.ui.sheetErr], [{ objectiveId: O3 }, 'okrl.link', 'Other objectives already count toward that key result, so it can’t be measured directly.']);
    s.c.setDraft({ how: 'feeds', feeds: { X: KR2 } }); s.render();
    s.eq('a feed into a key result measured directly', link().err, 'An objective measures that key result directly, so nothing else can count toward it.');
    s.c.setDraft({ parent: O6, how: 'none' }); s.render();
    s.eq('under itself', link().err, 'It can’t sit under itself or an objective below it.');
    s.c.setDraft({ parent: O1, how: 'none' });
    P().commitState = (P().commitState || []).concat([{ id: 'CMT-TEST-O6', kind: 'objective', itemId: O6, status: 'tentative', day: s.c.D.today }]);
    s.c.bump(); s.render();
    s.ok(link().lines.some((l) => l.t === 'It is tentative, so it counts once it is committed.'), 'a tentative objective: it counts once committed');
    P().commitState = P().commitState.filter((r) => r.id !== 'CMT-TEST-O6');
    s.c.bump(); s.render();
    s.click('Cancel');
    s.clean('stale');
  });

  s.step('Change link…, Unlink, Move to the top level', () => {
    s.click(menuBtn(O3), { nth: 1 });
    s.eq('one menu open, though it is listed twice', rows().filter((r) => r.menuOpen).length, 1);
    s.c.closeMenus(); s.render();
    obj(O3).parent.feeds.push({ kpiId: 'KPI-GONE', krId: KR1 });
    s.c.bump(); s.render();
    menu(O3, 'Change link…', 1);
    s.eq('a KPI that is gone isn\'t in the draft', Object.keys(s.c.draft().feeds), [THICK]);
    s.type('Under objective', '');
    s.eq('none: back to the top level', [link().okLabel, link().lines.map((l) => l.t).slice(-1)], ['Move to the top level', ['It becomes a top-level objective again.']]);
    s.click('Cancel');
    obj(O3).parent.feeds = obj(O3).parent.feeds.filter((f) => f.kpiId !== 'KPI-GONE');
    s.c.bump(); s.render();
    const items = menuItems(O3, 0);
    s.eq('a linked objective\'s menu, in its own initiative too', items.slice(0, 5), ['Edit', 'Add objective under this one', 'Change link…', 'Unlink from the key results above', 'Move to the top level']);
    s.eq('the same where it sits', menuItems(O3, 1).slice(0, 5), items.slice(0, 5));
    menu(O3, 'Unlink from the key results above', 1);
    s.eq('unlinked, still under', [obj(O3).parent, lastToast()], [{ objectiveId: O1 }, 'Unlinked. It stays under “' + name(O1) + '”.']);
    s.eq('KR1 is its own again', r0(RD.keyResultScore(KR1, em())), '35');
    s.eq('not linked yet', rowsOf('INIT-EL-01').find((r) => r.id === O3).linkTags.map((t) => t.text), ['Not linked yet', '1 objective under it']);
    menu(O3, 'Move to the top level', 0);
    s.eq('top level; the one under it stays under it', [obj(O3).parent, obj(O6).parent, lastToast()], [undefined, { objectiveId: O3 }, 'It is a top-level objective.']);
    s.eq('Fuel Cell\'s initiative lists it again, with the one under it', rowsOf('INIT-FC-01').map((r) => [r.id, tags(r)]), [
      ['OBJ-FC-2026Q3-01', []], [O3, ['1 objective under it']], [O6, ['Not linked yet']], ['OBJ-FC-2027Q1-01', []]]);
    s.eq('and its own, as a pointer', rowsOf('INIT-FC-02').map((r) => [r.id, r.cls]), [[O5, 'pst-crow pst-ptr'], [O6, 'pst-crow pst-ptr']]);
    s.clean('unlink');
  });

  s.step('deleting an objective moves the ones under it to the top level', () => {
    menu(O3, 'Delete');
    s.ok(s.c.state.dlg && s.c.state.dlg.body === 'This can’t be undone. “' + name(O6) + '” sits under it and moves to the top level.', 'the confirm says so: ' + (s.c.state.dlg && s.c.state.dlg.body));
    s.click('Delete objective', { within: 'Delete ' + name(O3) + '?' });
    s.eq('gone; the one under it at the top level', [!!obj(O3), obj(O6).parent], [false, undefined]);
    s.click('More actions for Tera component lock');
    s.click('Delete');
    s.eq('the cascade says what moves', [sheetKind(), s.vals.ped.del.body], ['ped.delete', 'This initiative contains 3 objectives and 2 milestones. Delete those too, or keep them? Deleting them too moves 1 objective under them to the top level.']);
    s.click('Cancel', { within: 'Editor' });
    s.clean('delete');
  });

  s.step('a lead sees the layers, and can\'t change them', () => {
    signIn('toru@celadyne.com');
    go('Structure');
    const items = menuItems(O1);
    s.eq('no layered items', ['Add objective under this one', 'Put it under another objective…', 'Change link…'].filter((x) => items.indexOf(x) >= 0), []);
    s.eq('the nesting shows', rowsOf('INIT-EL-01').slice(0, 2).map((r) => [r.id, tags(r)]), [[O1, ['3 objectives under it']], [O2, ['Direct: KR2']]]);
    s.eq('Change link… on a nested one: none', menuItems(O2).filter((x) => /link|top level/i.test(x)), []);
    s.ns.OKRL.open(s.c, s.c.ctx, O2); s.render();
    s.eq('the link sheet won\'t open for a lead', sheetKind(), '');
    s.clean('lead');
  });
}

/* ======================================================================================== Planning's Gantt */
/* December 7 (17:30): "Layered OKRs should also layer on the Gantt. Objectives on the Gantt should have a button to add an
   Objective under them (like initiatives have for adding objectives and milestones). When Objectives are layered,
   'collapse to objectives' should keep the child objective displayed but hide the stage-gates and kanban under all
   objectives still." */
function planGantt() {
  s = new Sim(FILE);
  seed();
  obj(O6).parent = { objectiveId: O3 };
  s.c.bump(); s.render();
  const rows = () => s.vals.pgt.rows;
  const row = (key) => rows().find((r) => r.key === key) || null;
  const keys = () => rows().map((r) => r.key);
  const pad = (key) => { const r = row(key); return r ? parseInt(r.pad.replace('padding-left: ', ''), 10) : null; };
  const WORK = /^(stagegate|stagegateset|milestonekr|mstep|board|boardtile):/;
  const objKeys = () => keys().filter((k) => /^obj/.test(k));
  const under = (key) => { const ks = keys(), i = ks.indexOf(key), d = pad(key), out = []; for (let j = i + 1; j < ks.length && pad(ks[j]) > d; j++) out.push(ks[j]); return out; };
  const popFacts = () => { const p = s.vals.pgt.pop; const o = {}; (p ? p.facts : []).forEach((f) => { o[f.k] = f.v; }); return o; };
  const K1 = 'objective:' + O1, K2 = 'objective:' + O2, K3 = 'objective:' + O3, K5 = 'objective:' + O5, K6 = 'objective:' + O6, KB = 'objective:' + BD;

  s.step('the Gantt: an objective under another is drawn under it, after its own work, at any depth', () => {
    s.click('Gantt', { tag: 'button', within: 'Views' });
    s.click('Expand all');
    const u1 = under(K1);
    s.eq('under Qualify the 10-cell stack: its workstreams, then the objectives under it by their end', u1.filter((k) => /^objective:/.test(k)), [K2, K5, KB, K3, K6]);
    s.ok(u1.indexOf('stagegateset:SGSET-EL-2026Q4-01-1') === 0 && u1.indexOf(K2) > u1.indexOf('stagegate:SG-EL-2026Q4-01-5'), 'its own work first');
    s.eq('one level in, and two', [pad(K2) - pad(K1), pad(K3) - pad(K1), pad(K6) - pad(K3)], [16, 16, 16]);
    s.ok(under(K3).indexOf(K6) > under(K3).indexOf('stagegate:SG-FC-2026Q4-01-5') && under(K2).indexOf('board:BRD-EL-LOCK') >= 0, 'each with its own work');
    s.eq('a Business objective too, with its key result milestones and board', ['milestonekr:KR-BD-2026Q4-01-1', 'board:BRD-BD-PIPE'].map((k) => under(KB).indexOf(k) >= 0), [true, true]);
    s.clean('nested');
  });

  s.step('the Gantt: where it is listed itself, a dimmed row says where it sits', () => {
    const p3 = 'objptr:' + O3 + '@i:INIT-FC-01', p5 = 'objptr:' + O5 + '@i:INIT-FC-02', p6 = 'objptr:' + O6 + '@i:INIT-FC-02', pb = 'objptr:' + BD + '@i:INIT-BD-01';
    s.eq('pointers in their own initiatives', [p3, p5, p6, pb].map((k) => !!row(k)), [true, true, true, true]);
    s.eq('each says where', [p3, p6, pb].map((k) => row(k).sub), ['Sits under “Qualify the 10-cell short…”', 'Sits under “Run full roll-to-roll mem…”', 'Sits under “Qualify the 10-cell short…”']);
    s.eq('dimmed, no rows of its own, not draggable', [row(p3).cls, row(p3).hasChev, row(p3).hit.drag, row(K3).hit.drag], ['pgt-row lv-row e-objective ptr', false, false, true]);
    s.ok(/drawn under “Qualify the 10-cell short stack for durability testing”/.test(row(p3).hit.label), 'its bar says so: ' + row(p3).hit.label);
    s.eq('its full row once, under the objective above', keys().filter((k) => k === K3).length, 1);
    s.eq('a unit counts an objective once', [row('grp:unit:UNIT-TECHNI').sub, row('grp:unit:UNIT-BUSINE').sub], ['9 objectives', '2 objectives']);
    s.clean('pointers');
  });

  s.step('Collapse to Objectives keeps the objectives under others in view and folds every objective\'s work', () => {
    s.click('Objectives', { tag: 'button', within: 'Collapse to' });
    s.eq('no stage-gates, workstreams, key result milestones or boards', keys().filter((k) => WORK.test(k)), []);
    s.eq('every objective, at every layer', [K1, K2, K3, K5, K6, KB].map((k) => !!row(k)), [true, true, true, true, true, true]);
    s.eq('under Qualify the 10-cell stack', under(K1), [K2, K5, KB, K3, K6]);
    s.eq('a parent shows its work folded, the objectives under it open', [row(K1).chevCls, row(K3).chevCls, row(K2).chevCls, row(K1).open], ['pgt-chev part', 'pgt-chev part', 'pgt-chev shut', false]);
    s.click('Expand ' + name(O1));
    s.eq('its chevron opens its work; the one under it keeps its own folded', [under(K1).filter((k) => WORK.test(k)).slice(0, 1), under(K3).filter((k) => WORK.test(k)), row(K1).open], [['stagegateset:SGSET-EL-2026Q4-01-1'], [], true]);
    s.click('Collapse ' + name(O1));
    s.eq('and folds it all', [row(K1).chevCls, under(K1)], ['pgt-chev shut', []]);
    s.click('Initiatives', { tag: 'button', within: 'Collapse to' });
    s.eq('Collapse to Initiatives: no objectives', objKeys(), []);
    s.click('Expand all');
    s.clean('collapse');
  });

  s.step('Add objective under this one, on every objective row, and in its details', () => {
    s.click('Add objective under this one', { within: K3 });
    s.eq('the editor, with it above', [sheetKind(), s.vals.plyr.ed.parentV], ['ped.edit', O3]);
    s.type('Statement', 'Qualify the coating line', { within: 'Editor' });
    s.click('Add objective', { within: 'Editor' });
    const o = P().objectives.find((x) => x.statement === 'Qualify the coating line');
    s.ok(!!o, 'added');
    if (!o) return;
    s.eq('in Run full roll-to-roll\'s initiative and quarter, under it', [o.parent, o.initiativeId, o.divisionId, o.quarter], [{ objectiveId: O3 }, 'INIT-FC-01', 'DIV-FC', '2026Q4']);
    s.ok(under(K3).indexOf('objective:' + o.id) >= 0, 'drawn under it');
    s.ok(!!row('objptr:' + o.id + '@i:INIT-FC-01'), 'and pointed to in its initiative, where Run full roll-to-roll is a pointer too');
    s.ok(!!s.all('Add objective under this one', { within: 'objptr:' + O3 + '@i:INIT-FC-01' }).length, 'a pointer row has the button too');
    s.click(row(K2).hit.label, { within: K2 });
    const f = popFacts();
    s.eq('its details: the objective above and how it counts', f['Above it'], '“' + name(O1) + '”, measuring its KR2 directly');
    s.click('Close details');
    s.click(row(K3).hit.label, { within: K3 });
    s.eq('through its KPIs; and what sits under it', [popFacts()['Above it'], popFacts()['Under it']], ['“' + name(O1) + '”, through 2 KPIs', '2 objectives']);
    s.click('Close details');
    s.click(row(K5).hit.label, { within: K5 });
    s.eq('not linked yet', popFacts()['Above it'], '“' + name(O1) + '”, not linked yet');
    s.click('Add objective under it');
    s.eq('the details add one under it too', [sheetKind(), s.vals.plyr.ed.parentV], ['ped.edit', O5]);
    s.c.closeAllSheets(); s.render();
    s.clean('add under');
  });

  s.step('the objective above filtered out: an objective stays in its own place', () => {
    s.type('Division', 'DIV-FC');
    s.eq('no Electrolyzer objective', [!!row(K1), !!row(K2)], [false, false]);
    s.eq('Run full roll-to-roll in its own initiative, the one under it still under it', [pad(K3), under(K3).filter((k) => /^objective:/.test(k)).slice(0, 1)], [54, [K6]]);
    s.eq('no pointer to a hidden objective', [!!row('objptr:' + O3 + '@i:INIT-FC-01'), !!row(K5), !!row('objptr:' + O6 + '@i:INIT-FC-02')], [false, true, true]);
    s.type('Division', '');
    s.clean('filtered');
  });

  s.step('custom grouping layers too', () => {
    s.click('Custom', { within: 'Group by' });
    s.eq('by division: under Qualify the 10-cell stack in Electrolyzer', under(K1).filter((k) => /^objective:/.test(k)).slice(0, 4), [K2, K5, KB, K3]);
    s.ok(!!row('objptr:' + O3 + '@g:/division:DIV-FC') && !!row('objptr:' + BD + '@g:/division:DIV-BD'), 'pointers in their own groups');
    s.click('Objectives', { tag: 'button', within: 'Collapse to' });
    s.eq('Collapse to Objectives', [keys().filter((k) => WORK.test(k)), row(K1).chevCls], [[], 'pgt-chev part']);
    s.click('Hierarchy', { within: 'Group by' });
    s.clean('custom');
  });

  s.step('a loop stored anyway draws, each at the top of its initiative', () => {
    obj(O1).parent = { objectiveId: O2 };
    s.c.bump(); s.render();
    s.click('Expand all');
    s.eq('neither under the other', [pad(K1), pad(K2)], [54, 54]);
    s.ok(under(K1).indexOf(K3) >= 0, 'the rest still under it');
    delete obj(O1).parent;
    s.c.bump(); s.render();
    s.clean('loop');
  });

  s.step('read-only: no button', () => {
    signIn('toru@celadyne.com');
    s.click('Gantt', { tag: 'button', within: 'Views' });
    s.eq('no Add objective under this one', s.all('Add objective under this one').length, 0);
    s.ok(under(K1).indexOf(K2) >= 0, 'the layers show');
    s.clean('read-only');
  });
}

/* ======================================================================================== Execution, Sales, My Projects */
function seed() {
  const Pp = P();
  const set = (id, parent) => { const o = Pp.objectives.find((x) => x.id === id); o.parent = parent; };
  set(O2, { objectiveId: O1, direct: KR2 });
  set(O3, { objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }, { kpiId: COND, krId: KR1 }] });
  set(O5, { objectiveId: O1 });
  set(BD, { objectiveId: O1, feeds: [{ kpiId: PIPE, krId: KR3 }] });
  s.c.bump(); s.render();
}

function execution() {
  const SALES = APPN === 'sales';
  const open = (id) => { const o = obj(id); s.c.setState({ divId: o.divisionId, objId: id, tab: 'overview', sheets: [], menu: '' }); s.render(); };
  const head = () => s.vals.xokr.head;
  const krRow = (id) => s.vals.kr.rows.find((r) => r.id === id || r.k === id || (r.kr && r.kr.id === id));
  const partsOf = (id) => krRow(id).parts.map((p) => [p.tagText, p.what, p.share, p.score]);
  seed();

  s.step('Settings: one setting for Execution and Sales, the CTO and CEO\'s, off by default', () => {
    s.click('Settings');
    const st = () => s.vals.xokr.settings;
    s.eq('off; the CTO may change it', [st().on, st().off, st().who, st().hasBy], [false, false, 'The CTO and CEO decide this for everyone (Corey Staller and Dana Whitcomb).', false]);
    s.check('Owners may link their objectives to the key results above them', true);
    s.eq('on, kept in the plan', [P().okrLinks, lastToast()], [{ owners: true, by: 'corey@celadyne.com', at: s.c.D.today }, 'Owners and division leads can now link their objectives here and in Sales.']);
    s.eq('who and when', [st().on, st().byText], [true, 'Last changed by Corey Staller, Oct 13.']);
    s.check('Owners may link their objectives to the key results above them', false);
    s.eq('off again', [P().okrLinks.owners, lastToast()], [false, 'Links are now set in Planning, and here by the CTO and CEO.']);
    s.c.closeAllSheets(); s.render();
    signIn('toru@celadyne.com');
    s.click('Settings');
    s.eq('a lead: read-only', [st().off, st().who], [true, 'Only the CTO and CEO can change this (Corey Staller and Dana Whitcomb).']);
    s.check('Owners may link their objectives to the key results above them', true);
    s.eq('nothing changes', [P().okrLinks.owners, lastToast()], [false, 'Only the CTO and CEO can change this.']);
    s.c.closeAllSheets(); s.render();
    signIn('corey@celadyne.com');
    s.clean('settings');
  });

  if (SALES) { sales(open, head, krRow, partsOf); return; }

  s.step('Under it: what counts toward each key result, and the ones not linked yet', () => {
    open(O1);
    s.eq('no Above it; Under it', [head().hasUp, head().down.lead, head().down.chips.map((c) => c.t)],
      [false, '4 objectives sit under it.', ['KR1: 2 KPIs feed it', 'KR2: measured directly', 'KR3: 1 KPI feeds it', '1 objective not linked yet']]);
    s.click('See key results', { within: 'xokr-down' });
    s.eq('to the Key results tab', [s.c.state.tab, head().down.onKrs], ['krs', false]);
    s.eq('KR1: its own measure as an average KPI, and each KPI by its target', partsOf(KR1), [
      ['Its own', 'its own KPIs', '33%', '35'], ['Feeds', 'Proton conductivity', '66%', '98'], ['Feeds', 'Thickness variation (2σ)', '1%', '60']]);
    s.eq('KR1 says how', [krRow(KR1).typeLabel, krRow(KR1).detail], ['Measured with objectives under it', 'Its own measure and 2 KPIs from objectives under it, by target']);
    s.eq('a feed names where it comes from', krRow(KR1).parts[1].sub, '92.75 of 95 mS/cm, weighs 95 mS/cm. From “' + name(O3) + '” (Erin Walsh, Fuel Cell).');
    s.eq('KR2: one objective, directly; its own set aside', [partsOf(KR2), krRow(KR2).detail, krRow(KR2).aside],
      [[['Direct', name(O2), '100%', '52']], 'One objective, directly', 'Its own measure (% completion, 84%) is set aside while “' + name(O2) + '” measures it directly.']);
    s.eq('KR3: a Sales objective\'s KPI', partsOf(KR3), [['Its own', 'its own KPIs', '50%', '100'], ['Feeds', 'Qualified pipeline value', '50%', '80']]);
    s.eq('the scores', [krRow(KR1).score, krRow(KR2).score, krRow(KR3).score].map((x) => String(x)), ['76', '52', '90']);
    s.eq('the one not linked yet', s.vals.xokr.loose.rows.map((r) => [r.name, r.sub, r.here]), [[name(O5), 'Fuel Cell, Maya Okafor, Q4 2026', true]]);
    s.click(name(O5), { within: 'xokr-loose' });
    s.eq('opens it', s.c.state.objId, O5);
    s.clean('under it');
  });

  s.step('a key result\'s shares list its own division\'s KPIs first, then the bigger weight first', () => {
    const d = s.c.D.docs['EXEC-DIV-EL'];
    d.kpis.push({ id: 'KPI-TEST-EL', objectiveId: O2, hostType: 'keyResult', hostId: 'KR-EL-2026Q4-02-1', name: 'Plates qualified', target: 2, direction: 'up', unit: 'plates' });
    const keep = obj(O2).parent;
    obj(O2).parent = { objectiveId: O1, feeds: [{ kpiId: 'KPI-TEST-EL', krId: KR1 }] };
    s.c.bump();
    open(O1); s.c.setState({ tab: 'krs' }); s.render();
    s.eq('Electrolyzer\'s small KPI before Fuel Cell\'s', partsOf(KR1).map((x) => x[1]), ['its own KPIs', 'Plates qualified', 'Proton conductivity', 'Thickness variation (2σ)']);
    obj(O2).parent = keep;
    d.kpis = d.kpis.filter((k) => k.id !== 'KPI-TEST-EL');
    s.c.bump(); s.render();
    s.clean('order');
  });

  s.step('a feeding KPI that takes its target from Product spec: named, read against it, weighed by it, and scored (December 8)', () => {
    const d = s.c.D.docs['EXEC-DIV-FC'], SP = 'KPI-EL-1-1-1-1';
    d.kpis.push({ id: 'KPI-TEST-SP', objectiveId: O3, hostType: 'keyResult', hostId: 'KR-FC-2026Q4-01-1', linkParent: SP, linkType: 'contribute', linkPriority: 1, name: null, direction: null, unit: null, target: null });
    d.kpiUpdates.push({ id: 'UPD-TEST-SP', kpiId: 'KPI-TEST-SP', value: 26.5, timestamp: s.c.now(), note: '' });
    const keep = obj(O3).parent;
    obj(O3).parent = { objectiveId: O1, feeds: [{ kpiId: 'KPI-TEST-SP', krId: KR1 }] };
    s.c.bump();
    open(O1); s.c.setState({ tab: 'krs' }); s.render();
    const f = krRow(KR1).parts.find((p) => p.tagText === 'Feeds');
    s.eq('Rated stack power, 26.5 of its 25 kW: 100', [f.what, f.score, f.sub], ['Rated stack power', '100', '26.5 of 25 kW, weighs 25 kW. From “' + name(O3) + '” (Erin Walsh, Fuel Cell).']);
    obj(O3).parent = keep;
    d.kpis = d.kpis.filter((k) => k.id !== 'KPI-TEST-SP');
    d.kpiUpdates = d.kpiUpdates.filter((u) => u.id !== 'UPD-TEST-SP');
    s.c.bump(); s.render();
    s.clean('from Product spec');
  });

  s.step('the direct link\'s objective opens; Above it, from below; Change link… saves to the plan', () => {
    open(O1); s.c.setState({ tab: 'krs' }); s.render();
    s.click(name(O2), { within: 'xokr-parts' });
    s.eq('opens it', s.c.state.objId, O2);
    const up = head().up;
    s.eq('Above it', [up.name, up.who, up.here, up.lines.map((l) => [l.tag, l.krTag, l.krName, l.text]), up.can],
      [name(O1), 'Toru Hayashi, Electrolyzer', true, [['Direct', 'KR2', krOf(KR2).statement, 'Measures it directly: its score is this objective’s.']], true]);
    s.click('Change link…', { within: 'xokr-up' });
    s.eq('the sheet', [sheetKind(), link().title, link().parentV, link().hows.find((h) => h.on === 'true').label, link().direct.find((k) => k.on).tag], ['okrl.link', 'Change its link', O1, 'Directly, one key result', 'KR2']);
    s.type('Under objective', O1);
    s.eq('choosing the objective again starts its link over', link().hows.find((h) => h.on === 'true').label, 'Not linked yet');
    s.click('Directly, one key result', { tag: 'button' });
    radio(KR2);
    s.eq('as it was: nothing changes', link().lines.map((l) => l.t), ['KR2 “' + krOf(KR2).statement + '”: 52 now, 52 then (“' + name(O2) + '” alone, its own measure set aside).']);
    s.click('Cancel');
    s.eq('Cancel: nothing saved', [sheetKind(), obj(O2).parent], ['', { objectiveId: O1, direct: KR2 }]);
    s.click('Change link…', { within: 'xokr-up' });
    s.click('Close', { within: 'Editor' });
    s.eq('Close', sheetKind(), '');
    s.click('Change link…', { within: 'xokr-up' });
    s.click('Not linked yet', { tag: 'button' });
    s.click('Put it under, not linked yet');
    s.eq('saved to the plan', [obj(O2).parent, lastToast(), s.c.D.version > 0], [{ objectiveId: O1 }, 'It sits under “' + name(O1) + '”, not linked yet.', true]);
    s.eq('not linked yet', head().up.lines.map((l) => [l.tag, l.text]), [['Not linked yet', 'It counts toward none of the key results above yet.']]);
    s.click(name(O1), { within: 'xokr-up' });
    s.eq('back up', s.c.state.objId, O1);
    P().objectives.find((o) => o.id === O2).parent = { objectiveId: O1, direct: KR2 };
    s.c.bump(); s.render();
    s.clean('above it');
  });

  s.step('who may change a link: the CTO and CEO; owners and division leads while it is allowed', () => {
    const who = (email, id) => { signIn(email); open(id); const u = head().up; return [u.can, u.hasNote ? u.note : '']; };
    s.eq('off: an owner', who('priya@celadyne.com', O2), [false, 'Links are set in Planning. The CTO and CEO can let owners and division leads change them here, in Settings.']);
    s.eq('off: someone else', who('ken@celadyne.com', O2), [false, 'Links are set in Planning.']);
    s.eq('off: the CEO', who('dana@celadyne.com', O2), [true, '']);
    P().okrLinks = { owners: true, by: 'corey@celadyne.com', at: s.c.D.today };
    s.c.bump(); s.render();
    s.eq('on: an owner', who('priya@celadyne.com', O2), [true, '']);
    s.eq('on: someone else', who('ken@celadyne.com', O2), [false, 'Its owners and its division’s lead can change this link.']);
    s.eq('on: another division\'s lead', who('toru@celadyne.com', O3), [false, 'Its owners and its division’s lead can change this link.']);
    s.eq('on: an owner who leads nothing', who('maya@celadyne.com', O5), [true, '']);
    s.eq('on: an owner of another objective', who('maya@celadyne.com', O3), [false, 'Its owners and its division’s lead can change this link.']);
    s.eq('on: its division\'s lead, not an owner', who('erin@celadyne.com', O5), [true, '']);
    s.eq('on: its division\'s lead', who('erin@celadyne.com', O3), [true, '']);
    s.c.setState({ ro: true }); s.render();
    s.eq('a read-only view', [head().up.can, head().up.note], [false, 'Read-only view.']);
    s.c.setState({ ro: false }); s.render();
    s.clean('who');
  });

  s.step('an owner links through KPIs from the Key results tab', () => {
    open(O3); s.c.setState({ tab: 'krs' }); s.render();
    const fu = krRow('KR-FC-2026Q4-01-2').feedUp;
    s.eq('its KPI feeds a key result above', fu.map((x) => [x.text, x.can]), [['Proton conductivity feeds KR1 “' + krOf(KR1).statement + '” of “' + name(O1) + '”, weighs 95 mS/cm: 66% of it.', true]]);
    s.click('Change link…', { within: 'xokr-feedup', nth: 1 });
    s.eq('the sheet, as Erin', [sheetKind(), link().feeds.map((f) => [f.name, f.v])], ['okrl.link', [['Thickness variation (2σ)', KR1], ['Proton conductivity', KR1]]]);
    s.type('Key result that Proton conductivity feeds', KR3);
    s.eq('both key results then', link().shares.map((x) => [x.head, x.line, x.warn]), [
      ['KR1 then', 'its own measure 50%, Thickness variation (2σ) 50%', false],
      ['KR3 then', 'its own measure 33%, Proton conductivity 64%, Qualified pipeline value 3%', true]]);
    s.expect('The KPIs that feed it count in different units (mS/cm and $M), so their weights compare plain numbers.');
    s.click('Save link');
    s.eq('saved to the plan', [obj(O3).parent, lastToast()], [{ objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }, { kpiId: COND, krId: KR3 }] }, 'Link saved.']);
    signIn('corey@celadyne.com');
    s.clean('owner');
  });

  s.step('a top-level objective: Put it under another objective…, which the setting turns on for owners and division leads', () => {
    const top = (email, id) => { signIn(email); open(id); const h = head(); return h ? [h.hasTop, h.hasTop ? h.top.text : '', h.hasDown] : null; };
    const NONE = 'None: a top-level objective.';
    const keep5 = obj(O5).parent;
    delete obj(O5).parent;
    P().okrLinks = { owners: false, by: 'corey@celadyne.com', at: s.c.D.today };
    s.c.bump(); s.render();
    s.eq('the CTO: always', top('corey@celadyne.com', O6), [true, NONE, false]);
    s.eq('the CEO: always', top('dana@celadyne.com', O6), [true, NONE, false]);
    s.eq('off: an owner sees nothing', top('maya@celadyne.com', O6), null);
    s.eq('off: its division\'s lead neither', top('erin@celadyne.com', O5), null);
    P().okrLinks = { owners: true, by: 'corey@celadyne.com', at: s.c.D.today };
    s.c.bump(); s.render();
    s.eq('on: an owner', top('maya@celadyne.com', O6), [true, NONE, false]);
    s.eq('on: its division\'s lead, not an owner', top('erin@celadyne.com', O5), [true, NONE, false]);
    s.eq('on: someone else sees nothing', top('ken@celadyne.com', O6), null);
    s.eq('on: another division\'s lead neither', top('toru@celadyne.com', O6), null);
    s.eq('with objectives under it: Under it for everyone', top('ken@celadyne.com', O1), [false, '', true]);
    s.eq('and the button for those who may', top('corey@celadyne.com', O1), [true, NONE, true]);
    s.c.setState({ ro: true }); s.render();
    s.eq('never on a read-only view', head() && head().hasTop, false);
    s.c.setState({ ro: false }); s.render();
    obj(O5).parent = keep5;
    s.c.bump(); s.render();
    signIn('maya@celadyne.com'); open(O6);
    s.click('Put it under another objective…', { within: 'xokr-top' });
    s.eq('the shared sheet', [sheetKind(), link().title, link().sub, link().parentV, link().okLabel], ['okrl.link', 'Put it under another objective', name(O6), '', 'Keep it at the top level']);
    const v0 = s.c.D.version;
    s.click('Keep it at the top level');
    s.eq('Keep it at the top level: nothing saved', [sheetKind(), obj(O6).parent, s.c.D.version], ['', undefined, v0]);
    s.click('Put it under another objective…', { within: 'xokr-top' });
    s.type('Under objective', O1);
    s.click('Directly, one key result', { tag: 'button' });
    s.eq('every key result above is counted toward already', link().direct.map((k) => [k.tag, k.off]), [['KR1', true], ['KR2', true], ['KR3', true]]);
    s.click('Not linked yet', { tag: 'button' });
    s.click('Put it under, not linked yet');
    s.eq('saved to the plan by its owner', [obj(O6).parent, lastToast()], [{ objectiveId: O1 }, 'It sits under “' + name(O1) + '”, not linked yet.']);
    s.eq('Above it now, with Change link…', [head().hasTop, head().hasUp, head().up.can, head().up.lines.map((l) => l.tag)], [false, true, true, ['Not linked yet']]);
    delete obj(O6).parent;
    s.c.bump(); s.render();
    signIn('corey@celadyne.com');
    obj(O6).parent = { objectiveId: 'OBJ-GONE', direct: KR1 };   // the objective above deleted while this page was open
    s.c.bump(); open(O6);
    s.eq('an objective above that is gone: top level', [head().hasTop, head().hasUp], [true, false]);
    s.click('Put it under another objective…', { within: 'xokr-top' });
    s.eq('a fresh draft', [link().title, link().parentV, s.c.draft().how, link().okLabel], ['Put it under another objective', '', 'none', 'Keep it at the top level']);
    s.click('Keep it at the top level');
    s.eq('saving clears what is left of it', [obj(O6).parent, sheetKind()], [undefined, '']);
    s.clean('top level');
  });

  s.step('deleting a key result or a KPI takes the links that name it; the objectives stay under', () => {
    open(O1); s.c.setState({ tab: 'krs' }); s.render();
    s.click('Actions for KR3');
    s.click('Delete key result');
    const body = s.c.state.dlg.body;
    s.ok(body.indexOf('Proton conductivity (“' + name(O3) + '”) and Qualified pipeline value (“' + name(BD) + '”) feed it; those links go, and their objectives stay under this one.') >= 0, 'the confirm says so: ' + body);
    s.click('Delete key result', { within: 'Delete KR3?' });
    s.eq('the links to it are gone', [obj(O3).parent, obj(BD).parent], [{ objectiveId: O1, feeds: [{ kpiId: THICK, krId: KR1 }] }, { objectiveId: O1 }]);
    open(O3); s.c.setState({ tab: 'krs' }); s.render();
    s.click('Actions for KR1');
    s.click('Delete key result');
    s.ok(s.c.state.dlg.body.indexOf('Its KPI Thickness variation (2σ) feeds KR1 of “' + name(O1) + '”; that link goes too.') >= 0, 'its KPI\'s link above: ' + s.c.state.dlg.body);
    s.click('Cancel', { within: 'Delete KR1?' });
    s.eq('cancel keeps it', obj(O3).parent.feeds.length, 1);
    s.c.setState({ tab: 'overview' }); s.render();
    s.click('Record readings');
    s.click('Actions for Thickness variation (2σ)');
    s.click('Delete KPI');
    s.ok(s.c.state.dlg.body.indexOf('It feeds KR1 “' + krOf(KR1).statement + '” of “' + name(O1) + '”; that link goes too.') >= 0, 'a KPI: ' + s.c.state.dlg.body);
    s.click('Delete KPI', { within: 'Delete “Thickness variation (2σ)”?' });
    s.eq('not linked now, still under', obj(O3).parent, { objectiveId: O1 });
    s.clean('delete');
  });

  s.step('the review note says what counts toward a key result', () => {
    open(O1);
    const notes = [];
    (s.vals.review.groups || []).forEach((g) => (g.rows || []).forEach((r) => { if (r.note) notes.push(r.note); }));
    s.ok(notes.some((n) => /Measured directly by “Lock Tera 25-30-R5 components”; its own measure is set aside\.$/.test(n)), 'KR2: ' + JSON.stringify(notes));
    s.clean('review');
  });
}

/* Sales: Business Development's "Close three utility pilot agreements" (BD) sits under O1 and feeds its KR3. Under BD:
   "Build the Q1 hydrogen-hub pipeline" measures its milestone key result directly (in Sales), "Lock Tera 25-30-R5
   components" measures its KR2 directly (in Execution), and two not linked yet, one in each app */
function sales(open, head, krRow, partsOf) {
  const BD2 = 'OBJ-BD-2027Q1-01', T1 = 'OBJ-BD-2026Q4-09', KRM = 'KR-BD-2026Q4-01-1', KRB = 'KR-BD-2026Q4-01-2';
  const Pp = P();
  Pp.objectives.push(Object.assign(JSON.parse(JSON.stringify(obj(BD))), { id: T1, statement: 'Sign the hub anchor customer', parent: { objectiveId: BD }, order: 9 }));
  obj(O2).parent = { objectiveId: BD, direct: KRB };
  obj(O5).parent = { objectiveId: BD };
  s.c.bump(); s.render();

  s.step('Sales: a top-level objective goes under another, measuring its milestone key result directly', () => {
    open(BD2);
    s.eq('none above it, and the button', [head().hasTop, head().top.text, head().hasUp], [true, 'None: a top-level objective.', false]);
    s.click('Put it under another objective…', { within: 'xokr-top' });
    s.type('Under objective', BD);
    s.click('Directly, one key result', { tag: 'button' });
    s.eq('KR2 is measured directly by an Execution objective', link().direct.map((k) => [k.tag, k.off]), [['KR-M1', false], ['KR2', true]]);
    radio(KRM);
    s.click('Save link');
    s.eq('saved to the plan', [obj(BD2).parent, lastToast()], [{ objectiveId: BD, direct: KRM }, 'Link saved.']);
    s.eq('Above it now', [head().hasTop, head().hasUp, head().up.lines.map((l) => [l.tag, l.krTag])], [false, true, [['Direct', 'KR-M1']]]);
    s.clean('top level');
  });
  if (!obj(BD2).parent) { obj(BD2).parent = { objectiveId: BD, direct: KRM }; s.c.bump(); s.render(); }

  s.step('Sales: above it, an Electrolyzer objective, in Execution', () => {
    open(BD);
    const up = head().up;
    s.eq('above it, in Execution', [up.name, up.here, up.away, up.href, up.navTitle], [name(O1), false, true, 'Main.dc.html', 'Open “' + name(O1) + '” in Execution']);
    s.eq('how it counts', up.lines.map((l) => [l.tag, l.krTag, l.text]), [['Feeds', 'KR3', 'Qualified pipeline value feeds it, weighs 4.5 $M: 50% of it.']]);
    s.click(name(O1), { tag: 'a', within: 'xokr-up' });
    s.eq('the hand-off to Execution', JSON.parse(global.window.sessionStorage.getItem('celadyne-calm-open')), { app: 'exec', objective: O1 });
    global.window.sessionStorage.removeItem('celadyne-calm-open');
    s.eq('the CTO may change it', [up.can, up.hasNote], [true, false]);
    s.click('Change link…', { within: 'xokr-up' });
    s.eq('the shared sheet', [sheetKind(), link().title], ['okrl.link', 'Change its link']);
    s.click('Cancel');
    s.clean('above');
  });

  s.step('Sales: under it, objectives in both apps', () => {
    open(BD);
    s.eq('Under it', [head().down.lead, head().down.chips.map((c) => c.t)], ['4 objectives sit under it.', ['KR-M1: measured directly', 'KR2: measured directly', '2 objectives not linked yet']]);
    s.click('See key results', { within: 'xokr-down' });
    s.eq('the milestone key result: a Sales objective, directly', [partsOf(KRM), krRow(KRM).parts[0].here], [[['Direct', name(BD2), '100%', krRow(KRM).parts[0].score]], true]);
    s.eq('KR2: an Execution objective, directly; its own set aside', [partsOf(KRB), krRow(KRB).parts[0].away, krRow(KRB).parts[0].href, krRow(KRB).aside],
      [[['Direct', name(O2), '100%', '52']], true, 'Main.dc.html', 'Its own measure (its own KPIs) is set aside while “' + name(O2) + '” measures it directly.']);
    s.eq('its KPI feeds above', krRow(KRB).feedUp.map((x) => x.text), ['Qualified pipeline value feeds KR3 “' + krOf(KR3).statement + '” of “' + name(O1) + '”, weighs 4.5 $M: 50% of it.']);
    s.eq('not linked yet, here and in Execution', s.vals.xokr.loose.rows.map((r) => [r.name, r.here, r.away, r.href]), [[name(O5), false, true, 'Main.dc.html'], ['Sign the hub anchor customer', true, false, 'Sales-A.dc.html']]);
    s.click(name(O2), { tag: 'a', within: 'xokr-parts' });
    s.eq('the direct objective in Execution', JSON.parse(global.window.sessionStorage.getItem('celadyne-calm-open')), { app: 'exec', objective: O2 });
    s.click(name(O5), { tag: 'a', within: 'xokr-loose' });
    s.eq('the loose one in Execution', JSON.parse(global.window.sessionStorage.getItem('celadyne-calm-open')), { app: 'exec', objective: O5 });
    global.window.sessionStorage.removeItem('celadyne-calm-open');
    s.click('Sign the hub anchor customer', { tag: 'button', within: 'xokr-loose' });
    s.eq('the loose one here', s.c.state.objId, T1);
    open(BD); s.c.setState({ tab: 'krs' }); s.render();
    s.click(name(BD2), { tag: 'button', within: 'xokr-parts' });
    s.eq('the direct one here', s.c.state.objId, BD2);
    s.eq('above it, here', [head().up.here, head().up.lines.map((l) => [l.tag, l.krTag])], [true, [['Direct', 'KR-M1']]]);
    s.click(name(BD), { tag: 'button', within: 'xokr-up' });
    s.eq('back up', s.c.state.objId, BD);
    s.clean('under');
  });

  s.step('Sales: Change link… from a key result whose KPI feeds above', () => {
    open(BD); s.c.setState({ tab: 'krs' }); s.render();
    s.click('Change link…', { within: 'xokr-feedup' });
    s.eq('the shared sheet', [sheetKind(), link().title, link().feeds.map((f) => [f.name, f.v])], ['okrl.link', 'Change its link', [['Qualified pipeline value', KR3]]]);
    s.type('Under objective', O1);
    s.click('Directly, one key result', { tag: 'button' });
    s.eq('KR1 is fed by others; KR2 is free here', link().direct.map((k) => [k.tag, k.off]), [['KR1', true], ['KR2', false], ['KR3', false]]);
    radio(KR3);
    s.eq('KR3 would be its score alone', link().lines.map((l) => l.t)[0], 'KR3 “' + krOf(KR3).statement + '”: 90 now, ' + r0(RD.objectiveScore(BD, em())) + ' then (“' + name(BD) + '” alone, its own measure set aside).');
    s.click('Cancel');
    s.eq('Cancel: nothing saved', obj(BD).parent, { objectiveId: O1, feeds: [{ kpiId: PIPE, krId: KR3 }] });
    s.click('Change link…', { within: 'xokr-feedup' });
    s.click('Close', { within: 'Editor' });
    s.click('Change link…', { within: 'xokr-feedup' });
    s.type('Key result that Qualified pipeline value feeds', KR1);
    s.eq('KR1 then', link().shares.map((x) => [x.head, x.line, x.warn]), [['KR1 then', 'its own measure 25%, Proton conductivity 71%, Qualified pipeline value 3%, Thickness variation (2σ) 1%', true]]);
    s.expect('The KPIs that feed it count in different units (µm, mS/cm and $M), so their weights compare plain numbers.');
    s.click('Save link');
    s.eq('saved to the plan', [obj(BD).parent, lastToast()], [{ objectiveId: O1, feeds: [{ kpiId: PIPE, krId: KR1 }] }, 'Link saved.']);
    s.clean('change');
  });
}

function myProjects() {
  seed();
  s.step('My Projects: a key result\'s caption says what counts toward it; nothing to link here', () => {
    s.click('Settings'); s.type('Signed in as', 'toru@celadyne.com'); s.c.closeAllSheets(); s.render();
    const caps = [];
    (function walk(n) { if (!n) return; if (n.row && n.row.cap) caps.push(n.row.cap); (n.kids || []).forEach(walk); })({ kids: (s.vals.mine && s.vals.mine.nodes) || [] });
    s.ok(s.see('Measured directly by “' + name(O2) + '”; its own measure is set aside'), 'KR2\'s caption');
    s.ok(s.see('Shares: its own measure 33%, Proton conductivity 66%, Thickness variation (2σ) 1%'), 'KR1\'s caption');
    s.ok(!s.see('Change link…'), 'no link controls');
    s.clean('mine');
  });
}

if (APPN === 'plan') { planning(); planGantt(); }
else if (APPN === 'exec' || APPN === 'sales') execution();
else if (APPN === 'mine') myProjects();

/* ---- the design rules Planning's audit keeps (test/audit_a3.js), over Execution and Sales' part and the kit's */
s.step('Design: no glyph icons or middle dots, no caps, tokens only, icon buttons labelled', () => {
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..');
  const files = ['kit/okr.js'].concat(fs.readdirSync(path.join(root, 'mods', 'xokr')).filter((f) => /\.(js|html|css)$/.test(f)).map((f) => 'mods/xokr/' + f));
  const glyph = /[✓✕✎◆●⌂▸▾›→↳📄🔒⚑★☆✔✗✖⚠▲▼◀▶•·]/;
  const bad = [];
  files.forEach((f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((line, i) => { const t = line.trim(); if (/^(\/\*|\*|\/\/)/.test(t)) return; if (glyph.test(line)) bad.push(f + ':' + (i + 1)); }));
  s.eq('no glyph icons or middle dots', bad, []);
  const css = files.filter((f) => /\.css$/.test(f)).map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]);
  s.eq('no uppercase labels', css.filter((x) => /text-transform:\s*uppercase/.test(x[1])).map((x) => x[0]), []);
  s.eq('tokens, not raw colours', css.filter((x) => /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(x[1])).map((x) => x[0]), []);
  const unlabelled = [];
  files.filter((f) => /\.html$/.test(f)).forEach((f) => { const src = fs.readFileSync(path.join(root, f), 'utf8'); const re = /<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/g; let m; while ((m = re.exec(src))) { const inner = m[3].replace(/<[^>]+>/g, '').trim(); if (!inner && !(/aria-label=/.test(m[2]) && /title=/.test(m[2]))) unlabelled.push(f); } });
  s.eq('every icon-only button has an aria-label and a title', unlabelled, []);
});

/* ---- every handler site in the layered templates was fired */
s.step('every handler site in mods/okrl and mods/xokr, and the editor\'s Above it, fired', () => {
  if (APPN === 'mine') return;
  const sites = [];
  (function walk(n, inAbove) {
    const above = inAbove || (n.attrs && n.attrs['data-k'] === 'plyr-above');
    if (n.attrs) Object.keys(n.attrs).forEach((k) => {
      if (!k.startsWith('on')) return;
      const hit = s.parsed.srcmap && s.parsed.srcmap[n.line];
      if (hit && (/^mods\/(okrl|xokr)\//.test(hit[0]) || above)) sites.push({ key: k.toLowerCase() + '@' + n.line, what: k + ' <' + n.tag + '> ' + hit[0] + ':' + hit[1] });
    });
    (n.kids || []).forEach((c) => walk(c, above));
  })(s.parsed.tree, false);
  s.ok(sites.length >= (APPN === 'plan' ? 12 : 14), 'found the handlers: ' + sites.length);
  /* Back shows only over another sheet: Execution and Sales open the link sheet from the page, never over one */
  const backOnly = (x) => APPN !== 'plan' && /onclick <button> mods\/okrl\/slot-sheets\.html:3$/.test(x.what);
  s.eq('not fired', sites.filter((x) => !fired.has(x.key) && !backOnly(x)).map((x) => x.what), []);
});

done();

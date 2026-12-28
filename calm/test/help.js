/* The help check (December 8, 2026; claude/help-rollout-plan.md, CONTRACT.md §10).

     node test/help.js            the engine, then the check over every help-on board, then the fixtures
     node test/help.js --static   the check alone, without the boards' random walks (ops/hooks/pre-commit)
     node test/help.js --walk=Main.dc.html   one board's random walk alone

   1. The engine (kit/help.js), headless, loaded fresh for each part: words and their lines per app, who, pages,
      guides and their rules, capabilities, notes, search, where a card goes and the browser storage.
   2. The check, over the built boards of the apps with help (app.json "help": true) and their sources: every button
      and link keyed, every key worded, keys named for their folder, no orphan words, words complete, guides, pages
      and capabilities that exist, RELEASES.md well formed (and read the same by the build and by this check), and
      the review and release stamps.
   3. A fixture for each refusal: a copy of the sources with one thing wrong, and the check says so.
   4. The real thing: the check over the built boards in out/ (or the folder given) and the sources. An app whose
      help isn't on yet (patch 2's) is checked leniently: its unkeyed buttons pass, its keyed ones need words.
   5. The random walks: test/fuzz.js on each board with help, which reaches screens no suite opens; every button and
      link it renders must have a key with words, and the walk must find no problem of help's (skipped with --static).
      What else it finds is its module's (CONTRACT.md §8): printed, not counted here.
   Run by run_all.js, the check as one suite and each board's walk as its own; its last line is "N passed, M failed". */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STATIC = process.argv.indexOf('--static') >= 0;
const ENGINE_ONLY = process.argv.indexOf('--engine') >= 0;   /* the engine's part alone (its mutants run this) */
const WALK = (process.argv.find((a) => /^--walk=/.test(a)) || '').slice(7);
let PASS = 0, FAIL = 0;
function ok(c, label) { if (c) PASS++; else { FAIL++; console.log('FAIL ' + label); } }
function eq(a, b, label) {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x === y) PASS++; else { FAIL++; console.log('FAIL ' + label + '\n     got  ' + x + '\n     want ' + y); }
}

/* ===================================================================== 1. the engine */
const ENGINE_SRC = fs.readFileSync(path.join(ROOT, 'kit', 'help.js'), 'utf8');
/* a fresh engine as one app's page has it */
function engine(app, on, mods) { return new Function('APP', 'HELP_ON', 'MODS', ENGINE_SRC + '\nreturn HELP;')(app, on, mods); }
function memStore() {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m };
}
const DAY = (iso) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2020, 0, 1)) / 86400000);

function engineSuite() {
  /* ---- words, and a line per app */
  {
    const H = engine('exec', true);
    H.from('mods/gates');
    H.words({
      'gates.mark': { label: 'Mark complete', does: 'Record that this gate passed.', who: 'edit', off: 'Read-only view.', page: 'gates', group: 'A gate', find: 'pass a gate', sales: { does: 'Record that this business gate passed.', off: 'Read-only.' }, mine: 'Mark it passed from My Projects.' },
      'gates.addWs': { label: 'Add workstream', does: 'Start a workstream.', who: 'edit', page: ['gates', 'krs'], group: { gates: 'The panel', krs: 'Below' } },
      'gates.bad': 'not an object'
    });
    H.from('mods/kr');
    H.words({ 'gates.mark': { label: 'Again', does: 'x' } });
    eq(H.word('gates.mark'), { key: 'gates.mark', label: 'Mark complete', does: 'Record that this gate passed.', who: 'edit', off: 'Read-only view.', page: 'gates', group: 'A gate', find: 'pass a gate' }, 'a word as Execution shows it: its fields, never its folder or other apps’ lines');
    eq(H.word('gates.mark', 'sales'), { key: 'gates.mark', label: 'Mark complete', does: 'Record that this business gate passed.', who: 'edit', off: 'Read-only.', page: 'gates', group: 'A gate', find: 'pass a gate' }, 'Sales’ line wins where it says something');
    eq(H.word('gates.mark', 'mine').does, 'Mark it passed from My Projects.', 'a line that is a string is its does');
    eq(H.word('gates.mark', 'orders').does, 'Record that this gate passed.', 'an app with no line sees the words as written');
    eq(H.word('nope.x'), null, 'no words: null');
    /* an item site's first line (December 9): act and drag are words too, with an app's line where it says it differently */
    const H2 = engine('exec', true);
    H2.from('mods/kb');
    H2.words({ 'kb.tile': { act: 'Click to open', drag: 'drag to move', label: 'A tile', does: 'Open the tile.', sales: { act: 'Click to open the deal' } } });
    eq([H2.word('kb.tile').act, H2.word('kb.tile').drag, H2.word('kb.tile', 'sales').act, H2.word('kb.tile', 'sales').drag], ['Click to open', 'drag to move', 'Click to open the deal', 'drag to move'], 'act and drag, as each app says them');
    eq([H.has('gates.mark'), H.has('gates.bad'), H.has('nope')], [true, false, false], 'has');
    eq(H.keys(), ['gates.mark', 'gates.addWs'], 'keys, in the order they came');
    eq(H.raw('gates.mark').src, 'mods/gates', 'each word remembers its folder (the first one to give it)');
    eq(H.problems(), ['mods/gates: gates.bad is not an object of words', 'mods/kr: gates.mark has words already, in mods/gates'], 'words that are not an object, and a key worded twice, are problems for the check');
    eq([H.pagesOf(H.word('gates.mark')), H.pagesOf(H.word('gates.addWs')), H.pagesOf({}), H.pagesOf(null)], [['gates'], ['gates', 'krs'], [], []], 'a word’s pages: one, several or none');
    eq([H.groupOf(H.word('gates.mark'), 'gates'), H.groupOf(H.word('gates.addWs'), 'krs'), H.groupOf(H.word('gates.addWs'), 'kanban'), H.groupOf({}, 'gates')], ['A gate', 'Below', '', ''], 'its group: one name, or one per page');
    H.reset();
    eq([H.keys(), H.problems(), H.pageIds(), H.guideIds()], [[], [], [], []], 'reset empties it');
  }
  /* ---- on */
  eq([engine('exec', true).on(), engine('exec', false).on(), engine('exec', undefined).on()], [true, false, false], 'HELP_ON: help is on only where the build says so');

  /* ---- who */
  {
    const H = engine('exec', true);
    eq(['all', 'edit', 'owner', 'okr', 'lead', 'admin'].map((w) => H.whoValid(w)), [true, true, true, true, true, true], 'the six who words are valid');
    eq([H.whoValid('The objective’s owners only'), H.whoValid('owners'), H.whoValid(''), H.whoValid(3), H.whoValid(' x ')], [true, false, false, false, false], 'or a sentence; a stray word is not');
    eq(['all', 'edit', 'owner', 'okr', 'lead', 'admin', '', 'Only Corey'].map((w) => H.narrow(w)), [false, false, true, true, true, true, false, true], 'narrower than anyone signed in: owner, okr, lead, admin or a sentence');
    eq(H.whoText('all'), 'Everyone who can open Execution', 'all: the app by name');
    eq([H.whoText('all', 'sales'), H.whoText('all', 'mine'), H.whoText('all', 'nowhere')], ['Everyone who can open Sales', 'Everyone who can open My Projects', 'Everyone who can open this app'], 'all, as another app says it');
    eq(['edit', 'owner', 'okr', 'lead', 'admin'].map((w) => H.whoText(w)), ['Anyone signed in, unless the view is read-only', 'The objective’s owners, its division’s lead, the CTO and the CEO', 'The CTO and the CEO, and owners and leads when they allow it', 'The division’s leads, the CTO and the CEO', 'The CTO and the CEO'], 'the who words');
    eq([H.whoText('Only the person who posted it'), H.whoText('')], ['Only the person who posted it', ''], 'a sentence says itself; none says nothing');
    eq(['all', 'edit', 'owner', 'okr', 'lead', 'admin', 'x'].map((w) => H.whoShort(w)), ['Everyone', 'Signed in', 'Owners, leads, CTO, CEO', 'CTO, CEO, or when allowed', 'Leads, CTO, CEO', 'CTO, CEO', 'Some people'], 'the short who on a capability');
    const W6 = ['all', 'edit', 'owner', 'okr', 'lead', 'admin', 'A sentence'];
    const row = (p) => W6.map((w) => H.can(w, p));
    eq(row({ signedIn: false, role: 'cto' }), [true, false, false, false, false, false, false], 'signed out: everything everyone can, nothing else');
    eq(row({ signedIn: true, ro: true, role: 'cto' }), [true, false, false, false, false, false, false], 'read-only: the same, whoever you are');
    eq(row({ signedIn: true, role: 'ic' }), [true, true, false, false, false, false, true], 'an engineer');
    eq(row({ signedIn: true, role: 'ic', owns: true }), [true, true, true, false, false, false, true], 'an engineer who owns the objective');
    eq(row({ signedIn: true, role: 'ic', owns: true, okrOpen: true }), [true, true, true, true, false, false, true], 'and when owners may change the OKR');
    eq(row({ signedIn: true, role: 'lead', leads: true }), [true, true, true, false, true, false, true], 'the division’s lead');
    eq(row({ signedIn: true, role: 'lead', leads: true, okrOpen: true }), [true, true, true, true, true, false, true], 'the lead, when leads may change the OKR');
    eq(row({ signedIn: true, role: 'lead', okrOpen: true }), [true, true, false, false, false, false, true], 'a lead of another division');
    eq(row({ signedIn: true, role: 'cto' }), [true, true, true, true, true, true, true], 'the CTO');
    eq(row({ signedIn: true, role: 'ceo' }), [true, true, true, true, true, true, true], 'the CEO');
    eq(H.can('all'), true, 'no person: everyone’s things still');
  }

  /* ---- pages and their rows */
  {
    const H = engine('exec', true);
    H.from('apps/exec');
    H.page('gates', { title: 'Stage-gates', intro: 'Gates.', guides: ['pass'], groups: ['The panel', 'A gate'], sales: { intro: 'Business gates.' } });
    H.page('gates', { title: 'Twice' });
    H.page('krs', { title: 'Key results' });
    H.words({
      'exec.a': { label: 'A', does: 'a', page: 'gates', group: 'A gate' },
      'exec.b': { label: 'B', does: 'b', page: 'gates', group: 'Plan history' },
      'exec.c': { label: 'C', does: 'c', page: 'gates', group: 'The panel' },
      'exec.d': { label: 'D', does: 'd', page: 'gates' },
      'exec.e': { label: 'E', does: 'e', page: ['krs', 'gates'], group: { krs: 'Rows', gates: 'A gate' } },
      'exec.f': { label: 'F', does: 'f', page: 'krs', sales: { page: 'gates', group: 'The panel' } }
    });
    eq(H.pageIds(), ['gates', 'krs'], 'pages');
    eq(H.problems(), ['apps/exec: page gates is defined twice'], 'a page defined twice is a problem');
    eq([H.pageOf('gates').intro, H.pageOf('gates', 'sales').intro, H.pageOf('gates').guides, H.pageOf('nope')], ['Gates.', 'Business gates.', ['pass'], null], 'a page as each app has it');
    eq(H.pageOf('krs').guides, [], 'a page with no guides has none listed');
    eq(H.rows('gates'), [{ name: 'The panel', keys: ['exec.c'] }, { name: 'A gate', keys: ['exec.a', 'exec.e'] }, { name: 'Plan history', keys: ['exec.b'] }, { name: 'More', keys: ['exec.d'] }], 'This page: the page’s own group order, then the rest as they came; no group is More');
    eq(H.rows('krs'), [{ name: 'Rows', keys: ['exec.e'] }, { name: 'More', keys: ['exec.f'] }], 'a word on two pages, in its group on each');
    eq(H.rows('gates', 'sales')[0], { name: 'The panel', keys: ['exec.c', 'exec.f'] }, 'Sales lists a word where its line puts it');
    eq(H.rows('nope'), [], 'a page nobody defined has no rows');
    H.page('team', { title: 'Team', intro: 't', same: 'krs' });
    H.page('loop', { title: 'Loop', intro: 'l', same: 'loop' });
    eq([H.rows('team'), H.rows('loop')], [H.rows('krs'), []], 'a page with the same buttons as another lists them; never itself');
  }

  /* ---- guides and their rules */
  {
    const seen = [];
    const H = engine('exec', true, { help: { saw: (C, what, kind) => seen.push(what + ':' + (kind || '')) } });
    H.from('mods/gates');
    H.guide('pass', { title: 'Pass a stage-gate', apps: ['exec', 'sales'], steps: [{ say: 'Open the tab.', key: 'exec.tab.gates', done: 'tab:gates' }, { say: 'Mark it.', key: 'gates.mark', done: 'saved:gates.complete' }], sales: { title: 'Pass a business gate' } });
    H.guide('post', { title: 'Post a reading', apps: ['mine'], steps: [] });
    H.guide('pass', { title: 'Twice', apps: ['exec'] });
    eq(H.guideIds(), ['pass', 'post'], 'guides in the order they came');
    eq(H.problems(), ['mods/gates: guide pass is defined twice'], 'a guide defined twice is a problem');
    eq([H.guideOf('pass').title, H.guideOf('pass', 'sales').title, H.guideOf('pass', 'mine'), H.guideOf('nope')], ['Pass a stage-gate', 'Pass a business gate', null, null], 'a guide in the apps it names, with their lines');
    eq([H.guidesFor().map((g) => g.id), H.guidesFor('mine').map((g) => g.id), H.guidesFor('orders')], [['pass'], ['post'], []], 'an app’s guides');
    eq(H.guideOf('post', 'mine').mins, 1, 'a guide takes a minute unless it says');
    eq([H.rule('tab:gates'), H.rule('open:gates.complete@SG-1'), H.rule('saved:kr.edit'), H.rule(' saved '), H.rule('seen:gates.hist'), H.rule('kr3Open'), H.rule('tab:'), H.rule('')],
      [{ kind: 'tab', arg: 'gates', id: '' }, { kind: 'open', arg: 'gates.complete', id: 'SG-1' }, { kind: 'saved', arg: 'kr.edit', id: '' }, { kind: 'saved', arg: '', id: '' }, { kind: 'seen', arg: 'gates.hist', id: '' }, null, null, null], 'the done rules, and what is not one');
    /* what kit/core.js tells it */
    const top = { kind: 'gates.complete', data: { gateId: 'SG-2' } };
    const C = { sheet: () => top };
    H.saw(C, 'sheet', 'gates.complete', { gateId: 'SG-2' });
    H.saw(C, 'sheet', 'kr.edit', {});
    H.saw(C, 'save');
    eq(H.log(C), { opened: { 'gates.complete': 1, 'gates.complete@SG-2': 1, 'kr.edit': 1 }, saved: { 'gates.complete': 1, 'gates.complete@SG-2': 1 }, saves: 1 }, 'sheets opened and changes saved, by the sheet on top and its item');
    const C2 = { sheet: () => null };
    H.saw(C2, 'save');
    eq(H.log(C2), { opened: {}, saved: {}, saves: 1 }, 'a change with no sheet open counts as a save only');
    H.saw(null, 'save');
    eq(seen, ['sheet:gates.complete', 'sheet:kr.edit', 'save:', 'save:'], 'the help module hears each one');
    eq(H.log(null), { opened: {}, saved: {}, saves: 0 }, 'nothing heard yet');
    eq([H.idOf({ id: 'A', gateId: 'B' }), H.idOf({ krId: 'K', kpiId: 'P' }), H.idOf({ tileId: 'T' }), H.idOf({ issueId: 'I' }), H.idOf({ msId: 'M' }), H.idOf({ id: '' , objId: 'O' }), H.idOf(null), H.idOf('x')], ['A', 'K', 'T', 'I', 'M', 'O', '', ''], 'the item a sheet is for');
    const base = H.snapLog(H.log(C));
    base.opened.x = 9;
    eq(H.log(C).opened.x, undefined, 'a step’s base is a copy');
    eq(H.snapLog(null), { opened: {}, saved: {}, saves: 0 }, 'an empty base');
    const now = (o) => Object.assign({ tab: 'overview', sheets: [], log: H.log(C), seen: (k, id) => k === 'gates.hist' && !id }, o);
    const b0 = { opened: {}, saved: {}, saves: 0 };
    eq([H.met('tab:overview', now()), H.met('tab:gates', now())], [true, false], 'tab: the page on now');
    eq([H.met('open:gates.complete', now(), base), H.met('open:gates.complete', now({ sheets: [{ kind: 'gates.complete', id: 'SG-9' }] }), base), H.met('open:gates.complete@SG-9', now({ sheets: [{ kind: 'gates.complete', id: 'SG-9' }] }), base), H.met('open:gates.complete@SG-1', now({ sheets: [{ kind: 'gates.complete', id: 'SG-9' }] }), base)], [false, true, true, false], 'open: the sheet is open now (for that item)');
    eq([H.met('open:gates.complete', now(), b0), H.met('open:gates.complete@SG-2', now(), b0), H.met('open:gates.complete@SG-3', now(), b0), H.met('open:kr.edit', now(), base)], [true, true, false, false], 'or it opened since the step started');
    eq([H.met('saved:gates.complete', now(), b0), H.met('saved:gates.complete@SG-2', now(), b0), H.met('saved:gates.complete', now(), base), H.met('saved:kr.edit', now(), b0)], [true, true, false, false], 'saved:<kind>: a change saved from that sheet since the step started');
    eq([H.met('saved', now(), b0), H.met('saved', now(), base), H.met('saved', now())], [true, false, true], 'saved: any change since then');
    eq([H.met('seen:gates.hist', now()), H.met('seen:gates.mark', now()), H.met('seen:gates.hist@X', now()), H.met('seen:gates.hist', now({ seen: null }))], [true, false, false, false], 'seen: the page says it shows');
    eq([H.met('kr3Open', now()), H.met('tab:overview', null), H.met(null, now())], [false, false, false], 'no rule, or nothing to look at: not met');
    eq(H.met({ kind: 'tab', arg: 'overview', id: '' }, now()), true, 'a parsed rule works too');
    eq(H.met('open:kr.edit', { tab: 'x' }, base), false, 'no log: nothing opened');
    const g = { steps: [{ done: 'tab:krs' }, { done: 'open:kr.edit' }, { done: 'saved' }, { done: 'tab:never' }] };
    eq(H.progress(g, [], now({ tab: 'gates' }), b0), [true, true, true, false], 'a step met ticks the ones before it');
    eq(H.progress(g, [true], now({ tab: 'gates', log: { opened: {}, saved: {}, saves: 0 } }), b0), [true, false, false, false], 'a step stays done; one not met stays to do');
    eq(H.progress({ steps: [{ done: 'tab:gates' }] }, null, now({ tab: 'gates' }), b0), [true], 'no ticks yet');
    eq(H.progress({}, [], now(), b0), [], 'no steps');
    eq([H.current([true, false, false]), H.current([true, true]), H.current([])], [1, -1, -1], 'the current step');
  }

  /* ---- capabilities */
  {
    const H = engine('exec', true);
    H.from('mods/gates');
    H.caps('Stage-gates', [{ text: 'Pass a gate', who: 'edit', since: '2026-11-03', key: 'gates.mark' }, { text: 'Sales only', who: 'all', since: '2026-11-03', key: 'gates.x', apps: ['sales'] }]);
    H.from('mods/kr');
    H.caps('Key results', [{ text: 'Add one', who: 'edit', since: '2026-11-03', key: 'kr.add' }]);
    H.caps('Stage-gates', [{ text: 'Revise the plan', who: 'owner', since: '2026-12-07', key: 'gates.revise', where: 'Plan history' }]);
    H.caps('Mine only', [{ text: 'x', who: 'all', since: '2026-11-03', key: 'mine.x', apps: ['mine'] }]);
    eq(H.capsFor().map((g) => [g.area, g.items.map((i) => i.text)]), [['Stage-gates', ['Pass a gate', 'Revise the plan']], ['Key results', ['Add one']]], 'capabilities by area, one area across files, other apps’ left out');
    eq(H.capsFor('sales').map((g) => g.items.length), [3, 1], 'Sales gets its own as well');
    eq(H.capsFor()[0].items[1].src, 'mods/kr', 'each remembers its folder');
    const today = DAY('2026-12-08');
    eq([H.sinceText('2026-12-08', today), H.sinceText('2026-11-17', today), H.sinceText('2026-11-16', today), H.sinceText('2026-12-09', today), H.sinceText('soon', today)],
      [{ isNew: true, text: 'New Dec 8' }, { isNew: true, text: 'New Nov 17' }, { isNew: false, text: 'Nov 16' }, { isNew: false, text: 'Dec 9' }, { isNew: false, text: '' }], 'since when: New for 21 days, then the date');
  }

  /* ---- notes: unseen, New, the banner */
  {
    const H = engine('exec', true);
    const N = (date, title, o) => Object.assign({ id: H.noteId(date, title), date: date, title: title, apps: ['execution'], show: [], quiet: false, text: 'x' }, o);
    H.notes([N('2026-12-08', 'Hover help', { show: ['help.open'] }), N('2026-12-07', 'A fix', { quiet: true, show: ['gates.fix'] }), N('2026-12-05', 'The RAID log', { show: ['raid.add', 'gates.mark'] }), N('2026-11-17', 'Old', { show: ['kr.old'] })]);
    eq(H.noteId('2026-12-08', 'Hover help and the Help button!'), '2026-12-08:hover-help-and-the-help-button', 'a note’s id: its date and title');
    eq(H.allNotes().map((n) => n.title), ['Hover help', 'A fix', 'The RAID log', 'Old'], 'the notes, newest first');
    eq(H.unseen(null).map((n) => n.title), ['Hover help'], 'a first visit: only the newest counts');
    eq(H.unseen([]).map((n) => n.title), ['Hover help', 'The RAID log', 'Old'], 'nothing read yet: every note but the quiet one');
    eq(H.unseen([H.noteId('2026-12-08', 'Hover help'), 'other']).map((n) => n.title), ['The RAID log', 'Old'], 'read ones drop out');
    const t = DAY('2026-12-08');
    eq([H.isNew('help.open', t), H.isNew('raid.add', t), H.isNew('gates.mark', t), H.isNew('gates.fix', t), H.isNew('kr.old', t), H.isNew('nope', t)], [true, true, true, false, true, false], 'New: a note’s show keys, never a quiet note’s');
    eq([H.isNew('kr.old', DAY('2026-12-09')), H.isNew('help.open', DAY('2026-12-29')), H.isNew('help.open', DAY('2026-12-30')), H.isNew('help.open', DAY('2026-12-07'))], [false, true, false, false], 'for 21 days from the note’s date, not before it');
    eq([H.newSince('raid.add', t), H.newSince('gates.fix', t), H.newSince('help.open', DAY('2027-01-30'))], ['2026-12-05', '', ''], 'the date it is new since');
    eq(H.bannerText(H.unseen([])), 'Updated December 8: Hover help. 3 changes since your last visit.', 'the banner');
    eq([H.bannerText(H.unseen(null)), H.bannerText([]), H.bannerText(null)], ['Updated December 8: Hover help. 1 change since your last visit.', '', ''], 'one change; none');
    eq([H.dateShort('2026-12-08'), H.dateLong('2026-01-31'), H.dateShort('x'), H.dateLong(''), H.dayOf('2026-12-08') === t, isNaN(H.dayOf('no'))], ['Dec 8', 'January 31', '', '', true, true], 'dates');
  }

  /* ---- search */
  {
    const H = engine('exec', true);
    H.from('mods/gates');
    H.words({
      'gates.mark': { label: 'Mark complete', does: 'Record that this gate passed, with the date and why.', find: 'pass a gate, complete a gate' },
      'gates.addGate': { label: 'Add gate', does: 'Add a stage-gate to this workstream.' },
      'gates.hist': { label: 'Plan history', does: 'Every version of the plan.', sales: { label: 'Deal history', does: 'Every version of the deal plan.' } },
      'kpi.value': { label: 'A KPI’s value', does: 'Post a reading: type it and press Enter.', find: 'post a reading' }
    });
    H.guide('pass', { title: 'Pass a stage-gate', apps: ['exec'], steps: [{ say: 'Open the Stage-gates tab.' }, { say: 'Mark it complete.' }] });
    H.caps('Stage-gates', [{ text: 'Pass a gate by hand', where: 'Mark complete', who: 'edit', since: '2026-11-03', key: 'gates.mark' }]);
    H.notes([{ id: 'n1', date: '2026-12-05', title: 'The RAID log', text: 'Risks, assumptions, issues.', apps: ['execution'], show: [] }]);
    eq([H.match('how do I pass a gate', 'Pass the gate'), H.match('gates', 'a gate'), H.match('pass gate', 'pass only'), H.match('the to of', 'anything'), H.match('H₂ crossover', 'h₂ in o₂ crossover')], [true, true, false, false, true], 'every word but the small ones, plural or not');
    eq([H.wordsIn('mark the gate', 'Mark complete'), H.wordsIn('a gate', 'gate'), H.wordsIn('marks', 'Mark'), H.wordsIn('a kpi', 'A KPI’s value')], [1, 1, 1, 1], 'words of the question in a name (short ones don’t count)');
    eq(H.score('pass a gate', H.word('gates.mark')), 10, 'a phrase people use');
    eq(H.score('how do I pass a gate here', H.word('gates.mark')), 10, 'a phrase inside a longer question');
    eq(H.score('complete a', H.word('gates.mark')), 13, 'a question of several words inside a phrase');
    eq(H.score('gate', H.word('gates.mark')), 1, 'one word inside a phrase is only a match');
    eq(H.score('mark complete', H.word('gates.mark')), 7, 'the name counts most');
    eq(H.score('record why', H.word('gates.mark')), 1, 'the description counts');
    eq([H.score('nothing like it', H.word('gates.mark')), H.score('', H.word('gates.mark')), H.score('x', null)], [0, 0, 0], 'no match: 0');
    eq(H.find('gate'), ['gates.addGate', 'gates.mark'], 'every word that answers, best first');
    eq(H.find('deal history', 'sales'), ['gates.hist'], 'an app’s own words');
    H.words({ 'gates.passed': { label: 'Passed', does: 'See how this gate passed.', find: 'pass a gate, passed gate' } });
    eq([H.wordsIn('pass a gate', 'Passed'), H.score('pass a gate', H.word('gates.passed'))], [0, 10], 'a word inside a longer word of the name doesn’t count: pass isn’t Passed');
    eq(H.find('pass a gate').slice(0, 2), ['gates.mark', 'gates.passed'], 'a tie keeps the order the words were written in');
    eq(H.find('deal history'), [], 'and not another’s');
    eq(H.findGuides('mark complete').map((g) => g.id), ['pass'], 'guides, by their steps too');
    eq(H.findCaps('by hand').map((c) => [c.area, c.key]), [['Stage-gates', 'gates.mark']], 'capabilities');
    eq(H.findCaps('stage-gates').length, 1, 'capabilities by their area');
    eq(H.findNotes('assumptions').map((n) => n.id), ['n1'], 'notes');
  }

  /* ---- where a card goes */
  {
    const H = engine('exec', true);
    eq([H.lines('', 300), H.lines('x'.repeat(45), 300), H.lines('x'.repeat(46), 300), H.lines('abc', 10)], [1, 1, 2, 1], 'lines a text takes');
    const r = (x, y, w, h) => ({ x: x, y: y, w: w, h: h, vw: 1440, vh: 1000 });
    eq(H.place(r(600, 100, 80, 30), 336, 150), { top: 140, left: 472, width: 336, above: false, beside: false }, 'below the button, centred on it');
    eq(H.place(r(600, 900, 80, 30), 336, 150), { top: 740, left: 472, width: 336, above: true, beside: false }, 'above it when there is no room below');
    eq(H.place(r(600, 100, 80, 860), 336, 150), { top: 842, left: 472, width: 336, above: false, beside: false }, 'below anyway when there is no room above, kept inside the window');
    eq(H.place(r(1400, 100, 30, 30), 336, 150).left, 1092, 'kept inside the right edge');
    eq(H.place(r(2, 100, 30, 30), 336, 150).left, 12, 'and the left');
    eq(H.place({ x: 10, y: 10, w: 20, h: 20, vw: 200, vh: 400 }, 336, 100).width, 176, 'narrower on a narrow window');
    eq(H.place({ x: 10, y: 10, w: 20, h: 20, vw: 100, vh: 400 }, 336, 100).width, 120, 'but never narrower than 120');
    const m = { x: 600, y: 200, w: 220, h: 300 };
    eq(H.place(r(610, 260, 200, 30), 336, 150, m), { top: 260, left: 830, width: 336, above: false, beside: true }, 'beside a menu, to its right');
    eq(H.place(r(610, 960, 200, 30), 336, 150, m).top, 842, 'level with its item, kept inside the window');
    eq(H.place(r(1110, 260, 200, 30), 336, 150, { x: 1100, y: 200, w: 220, h: 300 }), { top: 260, left: 754, width: 336, above: false, beside: true }, 'to its left when the right has no room');
    eq(H.place({ x: 20, y: 900, w: 200, h: 30, vw: 500, vh: 1000 }, 336, 150, { x: 10, y: 800, w: 300, h: 200 }), { top: 842, left: 20, width: 336, above: false, beside: true }, 'over the window’s edge on neither side: inside the window, its top kept on screen');
    eq(H.style({ top: 10.4, left: 20.6, width: 336 }), 'top:10px;left:21px;width:336px', 'as a style');
  }

  /* ---- browser storage */
  {
    const H = engine('exec', true);
    const ls = memStore();
    const st = H.store('', ls), pr = H.store('calm-practice:', ls);
    eq(H.cardsOn(st), true, 'descriptions are on until turned off');
    H.setCards(st, false);
    eq([ls._m.rd_help_cards, H.cardsOn(st), H.cardsOn(pr)], ['off', false, true], 'off is kept as "off"; the practice copy keeps its own');
    H.setCards(st, true);
    eq([('rd_help_cards' in ls._m), H.cardsOn(st)], [false, true], 'on again: the value goes');
    st.set('rd_help_cards', 'on');
    eq(H.cardsOn(st), true, 'only "off" turns them off');
    st.del('rd_help_cards');
    /* the item cards' own switch (December 9, H-7), apart from the help cards' */
    eq(H.itemsOn(st), true, 'item summaries are on until turned off');
    H.setItems(st, false);
    eq([ls._m.rd_item_cards, H.itemsOn(st), H.itemsOn(pr), H.cardsOn(st)], ['off', false, true, true], 'off is kept as "off" under its own key; the help cards stay on');
    H.setItems(st, true);
    eq([('rd_item_cards' in ls._m), H.itemsOn(st)], [false, true], 'on again: the value goes');
    st.set('rd_item_cards', 'on');
    eq(H.itemsOn(st), true, 'only "off" turns them off');
    st.del('rd_item_cards');
    pr.set('x', 1);
    eq([ls._m['calm-practice:x'], pr.get('x'), st.get('x')], ['1', '1', null], 'a prefix keeps a page’s keys apart');
    pr.del('x');
    eq(pr.get('x'), null, 'and removes them');
    eq(H.seenIds(st), null, 'no notes read: null (a first visit)');
    eq(H.markSeen(st, ['a', 'b']), ['a', 'b'], 'notes read');
    eq(H.markSeen(st, ['b', 'c']), ['a', 'b', 'c'], 'once each');
    eq(H.seenIds(st), ['a', 'b', 'c'], 'kept');
    st.set('rd_help_seen', '{bad');
    eq(H.seenIds(st), [], 'unreadable: nothing read, not a first visit');
    st.set('rd_help_seen', JSON.stringify(['a', 3, null]));
    eq(H.seenIds(st), ['a'], 'only ids');
    st.set('rd_help_seen', JSON.stringify({ a: 1 }));
    eq(H.seenIds(st), [], 'not a list');
    const t0 = Date.UTC(2026, 11, 8, 12);
    H.saveGuide(st, { id: 'pass', step: 2, started: t0 });
    eq(JSON.parse(ls._m.rd_help_guide), { id: 'pass', step: 2, started: t0 }, 'a guide in progress');
    eq(H.guideSaved(st, t0 + 3600000), { id: 'pass', step: 2, started: t0 }, 'still there an hour later');
    eq(H.guideSaved(st, t0 + 24 * 3600000), { id: 'pass', step: 2, started: t0 }, 'and a day later');
    eq([H.guideSaved(st, t0 + 24 * 3600000 + 1), ('rd_help_guide' in ls._m)], [null, false], 'gone after a day');
    H.saveGuide(st, { id: 'pass', step: 1, started: t0 });
    eq([H.guideSaved(st, t0 - 1), ('rd_help_guide' in ls._m)], [null, false], 'one started in the future is dropped');
    st.set('rd_help_guide', '{bad');
    eq([H.guideSaved(st, t0), ('rd_help_guide' in ls._m)], [null, false], 'unreadable: dropped');
    st.set('rd_help_guide', JSON.stringify({ step: 1, started: t0 }));
    eq(H.guideSaved(st, t0), null, 'no id: dropped');
    st.set('rd_help_guide', JSON.stringify({ id: 'x', step: 1 }));
    eq(H.guideSaved(st, t0), null, 'no start: dropped');
    st.set('rd_help_guide', JSON.stringify({ id: 'x', step: '2.7', started: t0 }));
    eq(H.guideSaved(st, t0).step, 2, 'a step is a whole number');
    st.set('rd_help_guide', JSON.stringify({ id: 'x', step: -3, started: t0 }));
    eq(H.guideSaved(st, t0).step, 0, 'never below the first');
    H.saveGuide(st, null);
    eq([H.guideSaved(st, t0), ('rd_help_guide' in ls._m)], [null, false], 'stopping a guide forgets it');
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    const sb = H.store('', blocked);
    let threw = false;
    try { sb.set('a', 1); sb.del('a'); H.setCards(sb, false); H.markSeen(sb, ['x']); H.saveGuide(sb, { id: 'x', step: 0, started: 1 }); } catch (e) { threw = true; }
    eq([threw, sb.get('a'), H.cardsOn(sb), H.seenIds(sb), H.guideSaved(sb, 1)], [false, null, true, null, null], 'a browser that blocks storage: nothing kept, nothing thrown');
    const none = H.store('', null);
    none.set('a', 1);
    eq(none.get('a'), null, 'no storage at all');
    const g = global.window;
    global.window = { localStorage: memStore() };
    const dflt = H.store('');
    dflt.set('k', 'v');
    eq(dflt.get('k'), 'v', 'the page’s own storage by default');
    global.window = { get localStorage() { throw new Error('denied'); } };
    eq(H.store('').get('k'), null, 'storage that throws to look at');
    global.window = g;
  }

  /* ---- the practice copies (patch 2): exercises, who you practice as, the links, what's done */
  {
    const H = engine('exec', true);
    H.from('apps/exec');
    H.guide('pass', { title: 'Pass a stage-gate', apps: ['exec', 'sales'], steps: [{ say: 'a', key: 'gates.mark', done: 'saved' }] });
    H.exercise('x-need', { text: 'Show only what needs attention on the Overview.', key: 'review.need', done: 'seen:review.clear', apps: ['exec', 'sales'] });
    H.exercise('x-post', { text: 'Post a reading.', key: 'kpi.value@KPI-1', done: 'saved', apps: ['exec'] });
    H.from('apps/mine');
    H.exercise('x-need', { text: 'Again', key: 'x', done: 'saved', apps: ['mine'] });
    H.exercise('m-post', { text: 'Post from Needs you.', key: 'mine.rowValue', done: 'saved', apps: ['mine'] });
    eq(H.exerciseIds(), ['x-need', 'x-post', 'm-post'], 'exercises, in the order they came');
    eq(H.problems(), ['apps/mine: exercise x-need is defined twice'], 'an exercise defined twice is a problem for the check, and the first stands');
    eq([H.exerciseOf('x-need').src, H.exerciseOf('x-need').text, H.exerciseOf('nope')], ['apps/exec', 'Show only what needs attention on the Overview.', null], 'an exercise remembers its folder');
    eq([H.exercisesFor().map((x) => x.id), H.exercisesFor('sales').map((x) => x.id), H.exercisesFor('mine').map((x) => x.id), H.exercisesFor('usage')], [['x-need', 'x-post'], ['x-need'], ['m-post'], []], 'each app’s exercises: this app’s by default');
    eq(H.exerciseOf('x-post').apps, ['exec'], 'its apps');
    H.from('x');
    H.exercise('no-apps', { text: 't', key: 'k', done: 'saved' });
    eq([H.exerciseOf('no-apps').apps, H.exercisesFor('exec').some((x) => x.id === 'no-apps')], [[], false], 'an exercise naming no app is in none');
    /* R-2: who you practice as */
    const as = (role, a) => H.practiceAs(role, a);
    eq([as('cto', 'exec'), as('CEO', 'plan'), as(' Cto ', 'sales')], ['corey@celadyne.com', 'corey@celadyne.com', 'corey@celadyne.com'], 'the CTO and the CEO practice as Corey, in any app');
    eq([as('lead', 'exec'), as('lead', 'plan'), as('lead', 'mine'), as('lead', 'spec')], ['toru@celadyne.com', 'toru@celadyne.com', 'toru@celadyne.com', 'toru@celadyne.com'], 'a lead as Toru');
    eq([as('lead', 'sales'), as('Lead', 'orders')], ['sam@celadyne.com', 'sam@celadyne.com'], 'but as Sam in Sales and Orders');
    eq([as('ic', 'exec'), as('engineer', 'sales'), as('viewer', 'orders'), as('', 'plan'), as(null, 'mine'), as(undefined)], ['maya@celadyne.com', 'maya@celadyne.com', 'maya@celadyne.com', 'maya@celadyne.com', 'maya@celadyne.com', 'maya@celadyne.com'], 'an engineer as Maya, and Maya signed out');
    eq(as('lead'), 'toru@celadyne.com', 'this app (Execution) by default');
    eq(engine('orders', true).practiceAs('lead'), 'sam@celadyne.com', 'and Orders’ own default is its own');
    /* the links */
    eq(['plan', 'exec', 'sales', 'spec', 'mine', 'orders'].map((a) => H.practiceHref(a)), ['practice/planning_app.html', 'practice/execution_app.html', 'practice/sales_app.html', 'practice/product_designer.html', 'practice/my_projects.html', 'practice/orders_app.html'], 'each app’s practice copy, by the live page’s name in practice/');
    eq([H.practiceHref('usage'), H.practiceHref('usage', 'pass'), H.practiceHref('nope')], ['', '', ''], 'the Usage page has none');
    eq([H.practiceHref('exec', 'pass'), H.practiceHref(undefined, 'a b&c')], ['practice/execution_app.html?guide=pass', 'practice/execution_app.html?guide=a%20b%26c'], 'Practice this: the guide in the address');
    eq([H.realHref('exec'), H.realHref('orders'), H.realHref(), H.realHref('nope')], ['../execution_app.html', '../orders_app.html', '../execution_app.html', ''], 'and back to the real app');
    eq([H.guideParam('?guide=pass'), H.guideParam('?x=1&guide=pass#h'), H.guideParam('?guide=pass', 'sales'), H.guideParam('?guide=pass', 'mine')], ['pass', 'pass', 'pass', ''], '?guide=<id>: a guide this app has');
    eq([H.guideParam(''), H.guideParam('?guide='), H.guideParam('?guide=nope'), H.guideParam('?guide=%E0%A4%A'), H.guideParam(null), H.guideParam('?guides=pass')], ['', '', '', '', '', ''], 'or nothing');
    eq([H.guideParam('?guide=pa%73s'), H.guideParam('?myguide=pass'), H.guideParam('?x=1&myguide=pass')], ['pass', '', ''], 'the id is decoded, and only the guide parameter counts');
    /* what's done, per app, in the practice store */
    const ls = memStore();
    const st = H.store('calm-practice:', ls);
    eq(H.exDone(st), [], 'nothing done yet');
    H.saveEx(st, 'exec', ['x-need', 'x-post']);
    H.saveEx(st, 'mine', ['m-post']);
    eq(JSON.parse(ls._m['calm-practice:rd_help_practice']), { exec: ['x-need', 'x-post'], mine: ['m-post'] }, 'kept per app, under the practice prefix');
    eq([H.exDone(st), H.exDone(st, 'mine'), H.exDone(st, 'sales')], [['x-need', 'x-post'], ['m-post'], []], 'read back per app');
    H.saveEx(st, 'exec', []);
    eq(JSON.parse(ls._m['calm-practice:rd_help_practice']), { mine: ['m-post'] }, 'Start over forgets one app’s, not the others’');
    H.saveEx(st, 'mine', null);
    eq('calm-practice:rd_help_practice' in ls._m, false, 'and nothing left: no key');
    st.set('rd_help_practice', JSON.stringify({ exec: ['x-need', 'gone', 3, null], mine: 'x' }));
    eq([H.exDone(st, 'exec'), H.exDone(st, 'mine')], [['x-need'], []], 'only ids of exercises there are');
    st.set('rd_help_practice', '{bad');
    eq(H.exDone(st, 'exec'), [], 'unreadable: nothing done');
    H.saveEx(st, 'exec', ['x-post']);
    eq(JSON.parse(ls._m['calm-practice:rd_help_practice']), { exec: ['x-post'] }, 'and saving over it starts clean');
    st.set('rd_help_practice', JSON.stringify(['x-need']));
    eq(H.exDone(st, 'exec'), [], 'not a map: nothing done');
    H.reset();
    eq([H.exerciseIds(), H.exercisesFor('exec')], [[], []], 'reset empties the exercises too');
  }
  /* ---- the page's hooks */
  {
    let mounted = null;
    const H = engine('exec', true, { help: { mount: (C) => { mounted = C; } } });
    const C = {};
    H.mount(C);
    eq(mounted, C, 'mount: the help module starts on the page');
    let threw = false;
    try { engine('exec', true, {}).mount({}); engine('exec', true, undefined).mount({}); engine('exec', true, { help: {} }).saw({ sheet: () => null }, 'save'); } catch (e) { threw = true; }
    eq(threw, false, 'and nothing happens where there is no help module');
  }
}

/* ===================================================================== 2. the check */
const crypto = require('crypto');
const WHO_LIST = 'all, edit, owner, okr, lead, admin';
const BACKDROPS = ['Close menu', 'Close panel'];
const UI_OK = new Set(['ui', 'help']);   /* keys any folder may use: the shared ones (the help module's own are help.*) */
/* the same fingerprints as the root build.py (_fp): each file's name and text, line endings as LF */
function fp(files) {
  const h = crypto.createHash('sha256');
  files.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).forEach(([rel, ab]) => {
    const data = fs.readFileSync(ab).toString('latin1').replace(/\r\n/g, '\n');
    h.update(Buffer.from(rel, 'utf8')); h.update('\n'); h.update(Buffer.from(data, 'latin1')); h.update('\n');
  });
  return h.digest('hex').slice(0, 16);
}
function walkFiles(base, relRoot) {
  const out = [];
  if (!fs.existsSync(base)) return out;
  (function go(d) {
    fs.readdirSync(d).sort().forEach((f) => {
      if (f[0] === '.') return;
      const ab = path.join(d, f);
      if (fs.statSync(ab).isDirectory()) go(ab);
      else out.push([path.relative(relRoot, ab).split(path.sep).join('/'), ab]);
    });
  })(base);
  return out;
}
function helpFolders(calm) {
  const out = [];
  ['apps', 'mods'].forEach((top) => fs.readdirSync(path.join(calm, top)).sort().forEach((n) => { if (fs.existsSync(path.join(calm, top, n, 'help.js'))) out.push(top + '/' + n); }));
  return out;
}
function folderPrints(calm, folder) {
  const files = walkFiles(path.join(calm, folder), calm);
  return { code: fp(files.filter((x) => !/\/help\.js$/.test(x[0]) && !/\.md$/.test(x[0]))), words: fp(files.filter((x) => /\/help\.js$/.test(x[0]))) };
}
function pageSources(calm) {
  const files = [['rdcore.js', fs.existsSync(path.join(calm, '..', 'rdcore.js')) ? path.join(calm, '..', 'rdcore.js') : path.join(calm, 'engine', 'rdcore.js')]];
  ['kit', 'apps', 'mods'].forEach((top) => walkFiles(path.join(calm, top), calm).forEach(([rel, ab]) => {
    if (/\.md$/.test(rel) || /^(apps|mods)\/[^/]+\/help\.js$/.test(rel)) return;
    files.push(['calm/' + rel, ab]);
  }));
  return fp(files);
}
/* calm/RELEASES.md, read as build.py's read_notes reads it */
const NOTE_APPS = { plan: 'planning', exec: 'execution', sales: 'sales', mine: 'my projects', orders: 'orders', spec: 'product spec', usage: 'usage' };
function noteId(date, title) { return date + ':' + String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function readNotes(text) {
  const notes = [], stray = [];
  let cur = null;
  String(text || '').replace(/\r\n/g, '\n').split('\n').forEach((line, i) => {
    const m = /^## (\d{4}-\d{2}-\d{2}) · (.+?)\s*$/.exec(line);
    if (m) { cur = { id: noteId(m[1], m[2]), date: m[1], title: m[2], apps: [], show: [], quiet: false, text: '' }; notes.push(cur); return; }
    if (!cur) { if (line.trim() && !/^# /.test(line) && !/^<!--/.test(line.trim())) stray.push(i + 1); return; }
    const f = /^(apps|show|quiet):\s*(.*?)\s*$/.exec(line);
    if (f && !cur.text) {
      if (f[1] === 'quiet') cur.quiet = f[2].toLowerCase() === 'yes';
      else cur[f[1]] = f[2].split(',').map((x) => x.trim()).filter(Boolean);
      return;
    }
    const tt = line.trim();
    if (tt) cur.text = (cur.text + ' ' + tt).trim();
  });
  return { notes: notes, stray: stray };
}
function notesFor(app, notes) { const w = NOTE_APPS[app] || app; return notes.filter((n) => n.apps.indexOf(w) >= 0 || (n.apps.indexOf('all') >= 0 && app !== 'usage')); }
const NOTE_WORDS = new Set(Object.values(NOTE_APPS).concat(['all']));
const USAGE_WORDS = /\busage\b/i;
/* the pages This page describes, by app: the usage engine's tabs, but Orders' Settings (a sheet over the page there, not
   a page) and with Orders' page of orders with no product type; the Usage page's own (the engine counts nothing on it,
   so it lists none) */
const HELP_PAGES = {
  orders: (tabs) => tabs.filter((t) => t !== 'settings').concat(['none']),
  usage: () => ['overview', 'people', 'apps', 'settings']
};
const pagesOfApp = (USG, app) => { const tabs = (USG.TABS[app] || []).map((t) => t[0]); return HELP_PAGES[app] ? HELP_PAGES[app](tabs) : tabs; };
const isoOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !isNaN(Date.parse(d + 'T00:00:00Z'));
const folderName = (folder) => String(folder).split('/')[1] || folder;
const textOfNode = (n) => (n.tag === '#text' ? n.text || '' : (n.kids || []).map(textOfNode).join(' '));
const visible = (n) => textOfNode({ kids: (n.kids || []).filter((k) => k.tag !== 'svg') }).replace(/\{\{[^}]*\}\}/g, 'x').replace(/\s+/g, ' ').trim();

/* the check: I = { apps: [{ app, title, sites: [{ at, folder, tag, attrs, text }], H, pages, jsKeys, notes }],
   folders: { folder: { js, words: true } }, allPages, sheets, releases, prints, stamps } -> problems */
function check(I) {
  const out = [];
  const P = (x) => out.push(x);
  const allJs = Object.keys(I.folders || {}).map((f) => I.folders[f].js || '').join('\n');
  const named = new Set();
  (I.apps || []).forEach((A) => A.sites.forEach((x) => { const k = x.attrs['data-help']; if (k && k.indexOf('{{') < 0) named.add(k); }));
  const inJs = (k) => allJs.indexOf("'" + k + "'") >= 0 || allJs.indexOf('"' + k + '"') >= 0;
  /* a template names it, built or not (a button inside <!--@if live--> is on no prototype board) */
  const allTpl = Object.keys(I.folders || {}).map((f) => I.folders[f].tpl || '').join('\n');
  const inTpl = (k) => allTpl.indexOf('data-help="' + k + '"') >= 0 || allTpl.indexOf('data-item-at="' + k + '"') >= 0;   /* or an item's words (December 9) */
  const seenWord = new Set();
  (I.apps || []).forEach((A) => {
    const H = A.H, app = A.app, title = A.title || app;
    const pages = new Set(A.pages || []);
    const strict = !A.off;   /* help not on yet (patch 2's apps): only its keyed buttons are checked */
    H.problems().forEach((x) => P(x));
    const used = new Set(), onPage = new Set();   /* every key this app uses; the ones on its template */
    /* keys on buttons and links */
    A.sites.forEach((x) => {
      const key = x.attrs['data-help'];
      const label = (x.text || x.attrs['aria-label'] || x.attrs.title || '').slice(0, 40);
      const backdrop = BACKDROPS.indexOf(x.attrs['aria-label']) >= 0;
      if (key == null || key === '') { if (strict) P(x.at + ' ' + x.tag + ' “' + label + '” has no data-help'); return; }
      if (key === 'none') { if (!backdrop) P(x.at + ' data-help="none" is only for the Close menu and Close panel backdrops'); return; }
      if (backdrop) P(x.at + ' the backdrop “' + x.attrs['aria-label'] + '” takes data-help="none"');
      if ('title' in x.attrs) P(x.at + ' ' + key + ' has a title: the card is its tooltip (move it to aria-label or data-note)');
      if (key.indexOf('{{') >= 0) return;   /* a key from the view model: checked where it renders (test/dc.js) */
      used.add(key);
      onPage.add(key);
      const pre = key.split('.')[0];
      if (pre !== folderName(x.folder) && !UI_OK.has(pre)) P(x.at + ' ' + key + ' should start with ' + folderName(x.folder) + '. (or ui.)');
      const w = H.word(key, app);
      if (!w) { P(x.at + ' ' + key + ' has no words in ' + title); return; }
      if ('disabled' in x.attrs && !w.off && !('data-off' in x.attrs)) P(x.at + ' ' + key + ' can be disabled: give it off words or a data-off reason');
    });
    /* the item cards' sites (December 9, kit/items.js): a kind this app has, words for the first line (act) on the key
       it names, and a first-line-only kind marked so; what the view model fills in is checked where it renders */
    (A.items || []).forEach((x) => {
      const v = String(x.attrs['data-item'] || ''), wk = x.attrs['data-help'] || x.attrs['data-item-at'];
      if (!wk) { P(x.at + ' an item site (' + v + ') needs data-help or data-item-at for its first line'); return; }
      const lit = /^([a-z]+):/.exec(v);
      if (lit && (A.kinds || []).indexOf(lit[1]) < 0) P(x.at + ' item kind "' + lit[1] + '" has no ITEMS.kind in ' + title);
      if (lit && (A.kindsFirst || []).indexOf(lit[1]) >= 0 && x.attrs['data-item-first'] !== '1') P(x.at + ' ' + v + ': its kind has no summary, so the site needs data-item-first="1"');
      if (wk.indexOf('{{') >= 0) return;
      if (x.attrs['data-item-at']) used.add(wk);
      const w = H.word(wk, app);
      if (!w) P(x.at + ' ' + wk + ' (an item site) has no words in ' + title);
      else if (!w.act && !x.attrs['data-item-act']) P(x.at + ' ' + wk + ' (an item site) has no act words for its first line');
    });
    (A.jsKeys || []).forEach((jk) => {
      used.add(jk.key);
      if (jk.key.split('.')[0] !== folderName(jk.folder) && !UI_OK.has(jk.key.split('.')[0])) P(jk.folder + ': ' + jk.key + ' should start with ' + folderName(jk.folder) + '.');
      if (!H.word(jk.key, app)) P(jk.folder + ': ' + jk.key + ' has no words in ' + title);
    });
    /* the words */
    H.keys().forEach((k) => {
      const raw = H.raw(k), w = H.word(k, app);
      const src = raw.src || '?';
      if (!seenWord.has(k)) {
        seenWord.add(k);
        const pre = k.split('.')[0];
        const ok = src === 'mods/help' ? UI_OK.has(pre) : pre === folderName(src);
        if (!ok) P(src + ': ' + k + ' should start with ' + folderName(src) + '.');
        if (!named.has(k) && !inJs(k) && !inTpl(k)) P(src + ': ' + k + ' has words but no template or script names it');
      }
      if (!w.label) P(src + ': ' + k + ' has no label');
      if (!w.does) P(src + ': ' + k + ' has no does');
      else if (w.does.length > 320) P(src + ': ' + k + '’s does is ' + w.does.length + ' characters (320 at most)');
      if (w.who != null && !H.whoValid(w.who)) P(src + ': ' + k + '’s who "' + w.who + '" is not one of ' + WHO_LIST + ', or a sentence');
      H.pagesOf(w).forEach((p) => { if ((I.allPages || []).indexOf(p) < 0) P(src + ': ' + k + ' names page "' + p + '", which no app has'); });
      /* a word may name no page (a sheet's or a menu's button: This page lists what the page itself shows); one that
         names pages names one of this app's, or its app line says where it is here */
      if (strict && onPage.has(k) && H.pagesOf(w).length && !H.pagesOf(w).some((p) => pages.has(p))) P(app + ': ' + k + ' is on none of ' + title + '’s pages (page: ' + H.pagesOf(w).join(', ') + ')');
      if (src !== 'apps/usage' && [w.label, w.does, w.off, w.find, w.where].some((t) => USAGE_WORDS.test(t || ''))) P(src + ': ' + k + ' names the Usage page or counting');
    });
    /* pages and their guides */
    (strict ? A.pages || [] : []).forEach((id) => {
      const pg = H.pageOf(id, app);
      if (!pg) { P(app + ': page ' + id + ' has no This page entry'); return; }
      if (!pg.title || !pg.intro) P(app + ': page ' + id + ' needs a title and an intro');
      if (app !== 'usage' && !(pg.guides || []).length) P(app + ': page ' + id + ' has no guide');
      (pg.guides || []).forEach((g) => { if (!H.guideOf(g, app)) P(app + ': page ' + id + '’s guide ' + g + ' isn’t one of ' + title + '’s guides'); });
      if (pg.src !== 'apps/usage' && USAGE_WORDS.test([pg.title, pg.intro].join(' '))) P(app + ': page ' + id + ' names the Usage page or counting');
    });
    (strict ? H.guidesFor(app) : []).forEach((g) => {
      if (!g.title || !(g.steps || []).length) P(app + ': guide ' + g.id + ' needs a title and steps');
      if (g.who != null && !H.whoValid(g.who)) P(app + ': guide ' + g.id + '’s who "' + g.who + '" is not one of ' + WHO_LIST + ', or a sentence');
      (g.steps || []).forEach((st, i) => {
        const n = app + ': guide ' + g.id + ' step ' + (i + 1);
        if (!st.say) P(n + ' says nothing');
        if (st.key && st.key[0] !== '@' && !H.word(st.key, app)) P(n + ': ' + st.key + ' has no words in ' + title);
        const r = H.rule(st.done);
        if (!r) { P(n + ': "' + st.done + '" is not a done rule (tab:, open:, saved:, saved or seen:)'); return; }
        if (r.kind === 'tab' && !pages.has(r.arg)) P(n + ': tab:' + r.arg + ' is not one of ' + title + '’s pages');
        if ((r.kind === 'open' || (r.kind === 'saved' && r.arg)) && (I.sheets || []).indexOf(r.arg) < 0) P(n + ': ' + r.kind + ':' + r.arg + ' is not a sheet the usage engine lists');
        if (r.kind === 'seen' && !H.word(r.arg, app)) P(n + ': seen:' + r.arg + ' has no words in ' + title);
      });
      if (g.src !== 'apps/usage' && USAGE_WORDS.test([g.title].concat((g.steps || []).map((s) => s.say)).join(' '))) P(app + ': guide ' + g.id + ' names the Usage page or counting');
    });
    /* capabilities */
    (strict ? H.capsFor(app) : []).forEach((grp) => grp.items.forEach((it) => {
      const n = app + ': capability “' + String(it.text || '').slice(0, 40) + '”';
      if (!it.text) P(n + ' has no text');
      if (H.WHO.indexOf(it.who) < 0) P(n + '’s who "' + it.who + '" is not one of ' + WHO_LIST);
      if (!isoOk(it.since)) P(n + '’s since "' + it.since + '" is not a date');
      if (!it.key) P(n + ' has no key');
      else if (it.key[0] === '@') { if ((A.dataKs || []).indexOf(it.key.slice(1)) < 0) P(n + ': nothing on the page has data-k="' + it.key.slice(1) + '"'); }
      else if (!H.word(it.key, app)) P(n + ': ' + it.key + ' has no words in ' + title);
      if (it.src !== 'apps/usage' && USAGE_WORDS.test([it.text, it.where, grp.area].join(' '))) P(n + ' names the Usage page or counting');
    }));
    /* the Usage page: This page and What's new only (help's patch 2) */
    if (strict && app === 'usage') {
      if (H.guidesFor(app).length) P('usage: the Usage page has no guides (' + H.guidesFor(app).map((g) => g.id).join(', ') + ')');
      if (H.capsFor(app).length) P('usage: the Usage page lists no capabilities (' + H.capsFor(app).map((g) => g.area).join(', ') + ')');
      if (H.exercisesFor(app).length) P('usage: the Usage page has no practice copy, so no exercises');
    }
    /* the practice copy's exercises (patch 2): each ticks itself by a done rule, and Show me finds a button this app has */
    if (strict && (H.PRACTICE || []).indexOf(app) >= 0) {
      const xs = H.exercisesFor(app);
      if (xs.length < 3) P(app + ': its practice copy has ' + xs.length + ' exercise' + (xs.length === 1 ? '' : 's') + ' (three at least)');
      xs.forEach((x) => {
        const n = app + ': exercise ' + x.id;
        if (!x.text) P(n + ' says nothing');
        if (x.who != null && !H.whoValid(x.who)) P(n + '’s who "' + x.who + '" is not one of ' + WHO_LIST + ', or a sentence');
        if (x.open) { const ok2 = String(x.open).split('@')[0]; if (ok2[0] !== '@' && !H.word(ok2, app)) P(n + ': open ' + ok2 + ' has no words in ' + title); }
        const at = String(x.key || '').indexOf('@');
        const key = at > 0 ? x.key.slice(0, at) : String(x.key || '');
        /* one that saves in place ticks by the button pressed for it: its key is a button */
        if (x.done === 'saved' && key[0] === '@') P(n + ' saves in place, so its key is the button pressed for it, not a part of the page');
        if (!key) P(n + ' has no key for Show me');
        else if (key[0] !== '@' && !H.word(key, app)) P(n + ': ' + key + ' has no words in ' + title);
        const r = H.rule(x.done);
        if (!r) P(n + ': "' + x.done + '" is not a done rule (tab:, open:, saved:, saved or seen:)');
        else {
          if (r.kind === 'tab' && !pages.has(r.arg)) P(n + ': tab:' + r.arg + ' is not one of ' + title + '’s pages');
          if ((r.kind === 'open' || (r.kind === 'saved' && r.arg)) && (I.sheets || []).indexOf(r.arg) < 0) P(n + ': ' + r.kind + ':' + r.arg + ' is not a sheet the usage engine lists');
          if (r.kind === 'seen' && !H.word(r.arg, app)) P(n + ': seen:' + r.arg + ' has no words in ' + title);
        }
        if (USAGE_WORDS.test(x.text || '')) P(n + ' names the Usage page or counting');
      });
    }
    /* the notes the build gave this board, as this check reads RELEASES.md */
    if (I.releases != null) {
      const mine = notesFor(app, readNotes(I.releases).notes);
      if (JSON.stringify(mine) !== JSON.stringify(A.notes || [])) P(app + ': the build’s notes and RELEASES.md read differently');
    }
  });
  /* RELEASES.md */
  if (I.releases != null) {
    const R = readNotes(I.releases);
    R.stray.forEach((ln) => P('RELEASES.md:' + ln + ' text before the first note'));
    const ids = new Set();
    R.notes.forEach((n, i) => {
      const at = 'RELEASES.md: “' + n.title + '” (' + n.date + ')';
      if (!isoOk(n.date)) P(at + ': not a date');
      if (n.title.length > 60) P(at + ': its title is ' + n.title.length + ' characters (60 at most)');
      if (!n.text) P(at + ' says nothing');
      if (!n.apps.length) P(at + ' names no apps');
      n.apps.forEach((a) => { if (!NOTE_WORDS.has(a)) P(at + ': "' + a + '" is not an app'); });
      if (n.apps.indexOf('usage') >= 0 && n.apps.length > 1) P(at + ': a note naming usage names nothing else');
      if (n.apps.indexOf('usage') < 0 && USAGE_WORDS.test(n.title + ' ' + n.text)) P(at + ' names the Usage page or counting');
      if (ids.has(n.id)) P(at + ': two notes with the same date and title');
      ids.add(n.id);
      if (i && R.notes[i - 1].date < n.date) P(at + ': notes go newest first');
      n.show.forEach((k) => {
        const apps = (I.apps || []).filter((A) => notesFor(A.app, [n]).length);
        if (apps.length && !apps.some((A) => A.H.word(k, A.app))) P(at + ': show ' + k + ' has no words in its apps');
      });
    });
  }
  /* the stamps */
  if (I.prints) {
    const rv = (I.stamps && I.stamps.reviewed) || {};
    Object.keys(I.prints.folders || {}).forEach((f) => {
      const p = I.prints.folders[f], s = rv[f];
      if (!s) P(f + ' has words but no review stamp: python build.py --help-reviewed');
      else if (s.code !== p.code) P(f + ' changed since its words were reviewed (' + (s.day || '?') + '). Update ' + f + '/help.js, or if nothing a person sees changed: python build.py --help-reviewed ' + folderName(f));
    });
    const rl = (I.stamps && I.stamps.released) || {};
    if (!rl.sources) P('no release stamp yet: add a note to calm/RELEASES.md, then python build.py --release');
    else if (rl.sources !== I.prints.sources) P('the pages changed since the last release note (' + rl.note + '). Add a note to calm/RELEASES.md, or a quiet one for a fix, then python build.py --release');
  }
  return out.filter((x, i) => out.indexOf(x) === i);   /* a word read by several apps is reported once */
}

/* ===================================================================== 3. a fixture for each refusal */
function fixture(o) {
  o = o || {};
  const H = engine('exec', true);
  H.from('mods/help');
  H.words({ 'ui.close': { label: 'Close', does: 'Close this panel.', page: 'gates', group: 'Sheets' } });
  H.from('apps/exec');
  H.page('overview', { title: 'Overview', intro: 'Everything at a glance.', guides: ['pass'] });
  H.page('gates', { title: 'Stage-gates', intro: 'Checkpoints.', guides: ['pass'] });
  H.words({ 'exec.save': { label: 'Save', does: 'Save now.', who: 'edit', page: 'overview' } });
  H.from('mods/gates');
  H.words({ 'gates.mark': { label: 'Mark complete', does: 'Record that this gate passed.', who: 'edit', off: 'Read-only view.', page: 'gates', group: 'A gate' },
    'gates.menuEdit': { label: 'Edit gate', does: 'Change its name and date.', page: 'gates' } });
  H.guide('pass', { title: 'Pass a stage-gate', apps: ['exec'], steps: [{ say: 'Open Stage-gates.', key: 'exec.save', done: 'tab:gates' }, { say: 'Mark it.', key: 'gates.mark', done: 'saved:gates.done' }] });
  H.caps('Stage-gates', [{ text: 'Pass a gate by hand', who: 'edit', since: '2026-11-03', key: 'gates.mark' }, { text: 'See the plan', who: 'all', since: '2026-11-03', key: '@score-panel' }]);
  H.from('apps/exec');
  H.exercise('x-tab', { text: 'Open the Stage-gates tab.', key: 'exec.save', done: 'tab:gates', apps: ['exec'] });
  H.exercise('x-mark', { text: 'Mark SG-A3 complete, with a reason.', key: 'gates.mark@SG-3', done: 'saved:gates.done@SG-3', apps: ['exec'] });
  H.exercise('x-seen', { text: 'Find Mark complete.', key: 'gates.mark', done: 'seen:gates.mark', apps: ['exec'] });
  if (o.engine) o.engine(H);
  const releases = '# What’s new\n\n## 2026-12-08 · Hover help\napps: execution, sales\nshow: gates.mark\nRest the pointer on a button.\n\n## 2026-12-01 · A fix\napps: orders\nquiet: yes\nFixed.\n';
  const I = {
    apps: [{
      app: 'exec', title: 'Execution', H: H, pages: ['overview', 'gates'], dataKs: ['score-panel'],
      sites: [
        { at: 'mods/gates/slot-gates.html:12', folder: 'mods/gates', tag: 'button', attrs: { 'data-help': 'gates.mark', disabled: '{{g.off}}' }, text: 'Mark complete' },
        { at: 'apps/exec/shell.html:3', folder: 'apps/exec', tag: 'button', attrs: { 'data-help': 'exec.save' }, text: 'Save' },
        { at: 'apps/exec/shell.html:9', folder: 'apps/exec', tag: 'button', attrs: { 'data-help': 'ui.close', 'aria-label': 'Close' }, text: '' },
        { at: 'apps/exec/shell.html:2', folder: 'apps/exec', tag: 'button', attrs: { 'data-help': 'none', 'aria-label': 'Close menu' }, text: '' },
        { at: 'mods/gates/slot-gates.html:20', folder: 'mods/gates', tag: 'button', attrs: { 'data-help': '{{mi.help}}' }, text: '{{mi.label}}' }
      ],
      jsKeys: [{ folder: 'mods/gates', key: 'gates.menuEdit' }],
      notes: notesFor('exec', readNotes(releases).notes)
    }],
    folders: { 'apps/exec': { js: '' }, 'mods/gates': { js: "items.push({ label: 'Edit gate', help: 'gates.menuEdit' });" }, 'mods/help': { js: '' } },
    allPages: ['overview', 'gates', 'krs'], sheets: ['gates.done', 'gates.edit'], releases: releases,
    prints: { folders: { 'apps/exec': { code: 'a1', words: 'w1' }, 'mods/gates': { code: 'b1', words: 'w2' } }, sources: 's1' },
    stamps: { reviewed: { 'apps/exec': { code: 'a1', words: 'w1', day: '2026-12-08' }, 'mods/gates': { code: 'b1', words: 'w2', day: '2026-12-08' } }, released: { sources: 's1', note: '2026-12-08:hover-help' } }
  };
  if (o.input) o.input(I);
  return I;
}
function fixtureSuite() {
  eq(check(fixture()), [], 'the clean fixture passes the check');
  const refuses = (o, want, label) => {
    const got = check(fixture(o));
    if (got.some((x) => x.indexOf(want) >= 0)) PASS++;
    else { FAIL++; console.log('FAIL refusal: ' + label + '\n     want … ' + want + '\n     got  ' + JSON.stringify(got).slice(0, 600)); }
  };
  const site = (i, f) => ({ input: (I) => f(I.apps[0].sites[i]) });
  /* keys on buttons and links */
  refuses(site(1, (x) => { delete x.attrs['data-help']; }), 'apps/exec/shell.html:3 button “Save” has no data-help', 'a button with no key');
  refuses(site(1, (x) => { x.attrs['data-help'] = ''; }), 'has no data-help', 'an empty key');
  refuses(site(1, (x) => { x.attrs['data-help'] = 'none'; }), 'apps/exec/shell.html:3 data-help="none" is only for the Close menu and Close panel backdrops', 'none on a button that is not a backdrop');
  refuses(site(3, (x) => { x.attrs['data-help'] = 'ui.close'; }), 'apps/exec/shell.html:2 the backdrop “Close menu” takes data-help="none"', 'a backdrop with a key');
  refuses(site(1, (x) => { x.attrs.title = 'Save now'; }), 'apps/exec/shell.html:3 exec.save has a title: the card is its tooltip', 'a keyed button with a title');
  refuses(site(4, (x) => { x.attrs.title = '{{mi.tip}}'; }), 'mods/gates/slot-gates.html:20 {{mi.help}} has a title', 'a title on a button keyed from the view model');
  refuses(site(1, (x) => { x.attrs['data-help'] = 'gates.mark'; }), 'apps/exec/shell.html:3 gates.mark should start with exec. (or ui.)', 'a key named for another folder');
  refuses(site(1, (x) => { x.attrs['data-help'] = 'exec.nothing'; }), 'apps/exec/shell.html:3 exec.nothing has no words in Execution', 'a key without words');
  refuses({ engine: (H) => { H.raw('gates.mark').off = undefined; } }, 'mods/gates/slot-gates.html:12 gates.mark can be disabled: give it off words or a data-off reason', 'a button that can be disabled with no reason');
  eq(check(fixture({ engine: (H) => { H.raw('gates.mark').off = undefined; }, input: (I) => { I.apps[0].sites[0].attrs['data-off'] = '{{g.why}}'; } })), [], 'a data-off reason will do');
  refuses({ input: (I) => { I.apps[0].jsKeys.push({ folder: 'mods/gates', key: 'kr.menuEdit' }); } }, 'mods/gates: kr.menuEdit should start with gates.', 'a key written in a module’s script named for another folder');
  refuses({ input: (I) => { I.apps[0].jsKeys.push({ folder: 'mods/gates', key: 'gates.menuDup' }); } }, 'mods/gates: gates.menuDup has no words in Execution', 'a key written in script without words');
  /* the words */
  refuses({ engine: (H) => { H.from('mods/kr'); H.words({ 'gates.other': { label: 'X', does: 'x', page: 'gates' } }); }, input: (I) => { I.folders['mods/kr'] = { js: "'gates.other'" }; } }, 'mods/kr: gates.other should start with kr.', 'words in the wrong folder');
  refuses({ engine: (H) => { H.from('mods/help'); H.words({ 'gates.help': { label: 'X', does: 'x', page: 'gates' } }); }, input: (I) => { I.folders['mods/help'].js = "'gates.help'"; } }, 'mods/help: gates.help should start with help.', 'the help module words only ui. and help. keys');
  refuses({ engine: (H) => { H.from('mods/gates'); H.words({ 'gates.gone': { label: 'Gone', does: 'A button that went.', page: 'gates' } }); } }, 'mods/gates: gates.gone has words but no template or script names it', 'words for a button that is gone');
  refuses({ engine: (H) => { H.raw('exec.save').label = ''; } }, 'apps/exec: exec.save has no label', 'no label');
  refuses({ engine: (H) => { H.raw('exec.save').does = ''; } }, 'apps/exec: exec.save has no does', 'no does');
  refuses({ engine: (H) => { H.raw('exec.save').does = 'x'.repeat(321); } }, 'apps/exec: exec.save’s does is 321 characters (320 at most)', 'a does too long');
  eq(check(fixture({ engine: (H) => { H.raw('exec.save').does = 'x'.repeat(320); } })), [], '320 characters will do');
  refuses({ engine: (H) => { H.raw('exec.save').who = 'owners'; } }, 'apps/exec: exec.save’s who "owners" is not one of all, edit, owner, okr, lead, admin, or a sentence', 'a who that is not one');
  refuses({ engine: (H) => { H.raw('exec.save').page = ['overview', 'overveiw']; } }, 'apps/exec: exec.save names page "overveiw", which no app has', 'a page no app has');
  refuses({ engine: (H) => { H.raw('exec.save').page = 'krs'; } }, 'exec: exec.save is on none of Execution’s pages (page: krs)', 'a button on none of the app’s pages');
  eq(check(fixture({ engine: (H) => { H.raw('exec.save').page = undefined; } })), [], 'a button on no page (a sheet’s or a menu’s) will do');
  refuses({ engine: (H) => { H.raw('exec.save').does = 'Counted on the Usage page.'; } }, 'apps/exec: exec.save names the Usage page or counting', 'words naming the Usage page');
  refuses({ engine: (H) => { H.from('mods/gates'); H.words({ 'gates.mark': { label: 'Again', does: 'x' } }); } }, 'mods/gates: gates.mark has words already, in mods/gates', 'a key worded twice');
  /* pages and guides */
  refuses({ input: (I) => { I.apps[0].pages.push('krs'); } }, 'exec: page krs has no This page entry', 'a page with no This page');
  refuses({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Key results', guides: ['pass'] }); }, input: (I) => { I.apps[0].pages.push('krs'); } }, 'exec: page krs needs a title and an intro', 'a page with no intro');
  refuses({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Key results', intro: 'KRs.' }); }, input: (I) => { I.apps[0].pages.push('krs'); } }, 'exec: page krs has no guide', 'a page with no guide');
  eq(check(fixture({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Usage', intro: 'u' }); }, input: (I) => { I.apps[0].app = 'usage'; I.apps[0].pages = ['krs']; I.releases = null; } })).filter((x) => /has no guide/.test(x)), [], 'the Usage page needs no guide');
  /* the Usage page and the practice copies (patch 2) */
  const asUsage = (f) => ({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Its page', intro: 'u' }); if (f) f(H); }, input: (I) => { I.apps[0].app = 'usage'; I.apps[0].title = 'Usage'; I.apps[0].pages = ['krs']; I.releases = null; } });
  refuses(asUsage((H) => { H.guide('u-g', { title: 'A guide', apps: ['usage'], steps: [{ say: 'x', key: 'exec.save', done: 'saved' }] }); }), 'usage: the Usage page has no guides (u-g)', 'a guide on the Usage page');
  refuses(asUsage(), 'usage: the Usage page lists no capabilities (Stage-gates)', 'capabilities on the Usage page');
  refuses(asUsage((H) => { H.exercise('u-x', { text: 'x', key: 'exec.save', done: 'saved', apps: ['usage'] }); }), 'usage: the Usage page has no practice copy, so no exercises', 'an exercise on the Usage page');
  const ex = (id, f) => ({ engine: (H) => f(H.exerciseOf(id)) });
  refuses({ engine: (H) => { H.exerciseOf('x-seen').apps = ['sales']; } }, 'exec: its practice copy has 2 exercises (three at least)', 'a practice copy with too few exercises');
  refuses({ engine: (H) => { ['x-tab', 'x-mark', 'x-seen'].forEach((id) => { H.exerciseOf(id).apps = []; }); H.exerciseOf('x-tab').apps = ['exec']; } }, 'exec: its practice copy has 1 exercise (three at least)', 'one exercise');
  refuses(ex('x-tab', (x) => { x.text = ''; }), 'exec: exercise x-tab says nothing', 'an exercise with no words');
  refuses(ex('x-tab', (x) => { x.key = ''; }), 'exec: exercise x-tab has no key for Show me', 'an exercise with no key');
  refuses(ex('x-mark', (x) => { x.key = 'gates.nope@SG-3'; }), 'exec: exercise x-mark: gates.nope has no words in Execution', 'an exercise whose key has no words');
  refuses(ex('x-tab', (x) => { x.done = 'clicked:exec.save'; }), 'exec: exercise x-tab: "clicked:exec.save" is not a done rule', 'an exercise with no done rule');
  refuses(ex('x-tab', (x) => { x.done = 'tab:krs'; }), 'exec: exercise x-tab: tab:krs is not one of Execution’s pages', 'an exercise on a tab the app hasn’t');
  refuses(ex('x-mark', (x) => { x.done = 'open:gates.nope'; }), 'exec: exercise x-mark: open:gates.nope is not a sheet the usage engine lists', 'an exercise opening a sheet the usage engine doesn’t list');
  refuses(ex('x-mark', (x) => { x.done = 'saved:gates.nope@SG-3'; }), 'exec: exercise x-mark: saved:gates.nope is not a sheet the usage engine lists', 'an exercise saving a sheet the usage engine doesn’t list');
  refuses(ex('x-seen', (x) => { x.done = 'seen:gates.nope'; }), 'exec: exercise x-seen: seen:gates.nope has no words in Execution', 'an exercise seeing a key with no words');
  refuses(ex('x-tab', (x) => { x.text = 'See it counted on the usage page.'; }), 'exec: exercise x-tab names the Usage page or counting', 'an exercise naming the Usage page');
  eq(check(fixture({ engine: (H) => { H.exerciseOf('x-mark').key = '@score-panel'; } })), [], 'Show me may point at a part of the page (@data-k)');
  /* patch 2: who sees an exercise or a guide (R-5), what opens first, and the pressed rule */
  refuses(ex('x-mark', (x) => { x.who = 'owners'; }), 'exec: exercise x-mark’s who "owners" is not one of all, edit, owner, okr, lead, admin, or a sentence', 'an exercise’s who that is not one');
  eq(check(fixture({ engine: (H) => { H.exerciseOf('x-mark').who = 'admin'; } })), [], 'an exercise for the CTO and CEO will do');
  refuses(ex('x-mark', (x) => { x.open = 'gates.nope'; }), 'exec: exercise x-mark: open gates.nope has no words in Execution', 'an exercise opening first a button with no words');
  eq(check(fixture({ engine: (H) => { H.exerciseOf('x-mark').open = 'gates.mark@SG-3'; } })), [], 'an exercise’s open, with its item, will do');
  refuses(ex('x-mark', (x) => { x.done = 'saved'; x.key = '@score-panel'; }), 'exec: exercise x-mark saves in place, so its key is the button pressed for it, not a part of the page', 'an exercise saved in place keyed to a part of the page');
  eq(check(fixture({ engine: (H) => { H.exerciseOf('x-mark').done = 'saved'; } })), [], 'an exercise saved in place, keyed to its button, will do');
  refuses({ engine: (H) => { H.guideOf('pass').who = 'owners'; } }, 'exec: guide pass’s who "owners" is not one of all, edit, owner, okr, lead, admin, or a sentence', 'a guide’s who that is not one');
  eq(check(fixture({ engine: (H) => { H.guideOf('pass').who = 'admin'; } })), [], 'a guide for the CTO and CEO will do');
  refuses({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Key results', intro: 'KRs.', guides: ['nope'] }); }, input: (I) => { I.apps[0].pages.push('krs'); } }, 'exec: page krs’s guide nope isn’t one of Execution’s guides', 'a page naming a guide the app hasn’t');
  refuses({ engine: (H) => { H.from('apps/exec'); H.page('krs', { title: 'Key results', intro: 'The usage of KRs.', guides: ['pass'] }); }, input: (I) => { I.apps[0].pages.push('krs'); } }, 'exec: page krs names the Usage page or counting', 'a page naming the Usage page');
  const step = (i, f) => ({ engine: (H) => f(H.raw ? H.guideOf('pass').steps[i] : null) });
  refuses({ engine: (H) => { H.guideOf('pass').steps.length = 0; } }, 'exec: guide pass needs a title and steps', 'a guide with no steps');
  refuses(step(0, (st) => { st.say = ''; }), 'exec: guide pass step 1 says nothing', 'a step that says nothing');
  refuses(step(0, (st) => { st.key = 'exec.nope'; }), 'exec: guide pass step 1: exec.nope has no words in Execution', 'a step whose button has no words');
  refuses(step(0, (st) => { st.done = 'kr3Open'; }), 'exec: guide pass step 1: "kr3Open" is not a done rule', 'a done rule that is not one');
  refuses(step(0, (st) => { st.done = 'tab:krs'; }), 'exec: guide pass step 1: tab:krs is not one of Execution’s pages', 'a tab the app hasn’t');
  refuses(step(1, (st) => { st.done = 'open:gates.nope'; }), 'exec: guide pass step 2: open:gates.nope is not a sheet the usage engine lists', 'a sheet the usage engine doesn’t list');
  refuses(step(1, (st) => { st.done = 'saved:gates.nope'; }), 'exec: guide pass step 2: saved:gates.nope is not a sheet the usage engine lists', 'a saved sheet the usage engine doesn’t list');
  refuses(step(1, (st) => { st.done = 'seen:gates.nope'; }), 'exec: guide pass step 2: seen:gates.nope has no words in Execution', 'seen: a button without words');
  refuses(step(1, (st) => { st.say = 'Check the usage page.'; }), 'exec: guide pass names the Usage page or counting', 'a guide naming the Usage page');
  /* capabilities */
  const cap = (i, f) => ({ engine: (H) => f(H.capsFor('exec')[0].items[i]) });
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: '', who: 'edit', since: '2026-11-03', key: 'gates.mark' }]); } }, 'exec: capability “” has no text', 'a capability with no text');
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: 'Do it', who: 'owners', since: '2026-11-03', key: 'gates.mark' }]); } }, 'exec: capability “Do it”’s who "owners" is not one of all, edit, owner, okr, lead, admin', 'a capability’s who');
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: 'Do it', who: 'edit', since: 'Nov 3', key: 'gates.mark' }]); } }, 'exec: capability “Do it”’s since "Nov 3" is not a date', 'a capability’s since');
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: 'Do it', who: 'edit', since: '2026-11-03' }]); } }, 'exec: capability “Do it” has no key', 'a capability with no key');
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: 'Do it', who: 'edit', since: '2026-11-03', key: 'gates.nope' }]); } }, 'exec: capability “Do it”: gates.nope has no words in Execution', 'a capability whose key has no words');
  refuses({ engine: (H) => { H.caps('Stage-gates', [{ text: 'See it', who: 'all', since: '2026-11-03', key: '@nowhere' }]); } }, 'exec: capability “See it”: nothing on the page has data-k="nowhere"', 'a capability pointing at nothing');
  refuses({ engine: (H) => { H.caps('Usage', [{ text: 'See it', who: 'all', since: '2026-11-03', key: 'gates.mark' }]); } }, 'exec: capability “See it” names the Usage page or counting', 'a capability naming the Usage page');
  void cap;
  /* RELEASES.md */
  const rel = (f) => ({ input: (I) => { I.releases = f(I.releases); } });
  refuses({ input: (I) => { I.apps[0].notes = []; } }, 'exec: the build’s notes and RELEASES.md read differently', 'the two readers disagree');
  refuses(rel((r) => r.replace('# What’s new\n', '# What’s new\nStray words\n')), 'RELEASES.md:2 text before the first note', 'text before the first note');
  refuses(rel((r) => r.replace('## 2026-12-01 · A fix', '## 2026-13-01 · A fix')), 'RELEASES.md: “A fix” (2026-13-01): not a date', 'a note with no real date');
  refuses(rel((r) => r.replace('## 2026-12-01 · A fix', '## 2026-12-01 · ' + 'A'.repeat(61))), 'its title is 61 characters (60 at most)', 'a title too long');
  refuses(rel((r) => r.replace('Fixed.\n', '')), 'RELEASES.md: “A fix” (2026-12-01) says nothing', 'a note with no text');
  refuses(rel((r) => r.replace('apps: orders\n', '')), 'RELEASES.md: “A fix” (2026-12-01) names no apps', 'a note naming no app');
  refuses(rel((r) => r.replace('apps: orders\n', 'apps: order\n')), 'RELEASES.md: “A fix” (2026-12-01): "order" is not an app', 'a note naming an app that isn’t');
  refuses(rel((r) => r.replace('apps: orders\n', 'apps: orders, usage\n')), 'RELEASES.md: “A fix” (2026-12-01): a note naming usage names nothing else', 'usage with another app');
  refuses(rel((r) => r.replace('Fixed.', 'Fixed what the Usage page counts.')), 'RELEASES.md: “A fix” (2026-12-01) names the Usage page or counting', 'a note for other apps naming the Usage page');
  refuses(rel((r) => r + '\n## 2026-12-01 · A fix\napps: orders\nAgain.\n'), 'RELEASES.md: “A fix” (2026-12-01): two notes with the same date and title', 'the same note twice');
  refuses(rel((r) => r + '\n## 2026-12-05 · Later\napps: orders\nOut of order.\n'), 'RELEASES.md: “Later” (2026-12-05): notes go newest first', 'notes out of order');
  refuses({ input: (I) => { I.releases = I.releases.replace('show: gates.mark', 'show: gates.nope'); I.apps[0].notes = notesFor('exec', readNotes(I.releases).notes); } }, 'RELEASES.md: “Hover help” (2026-12-08): show gates.nope has no words in its apps', 'a note showing a button with no words');
  /* the stamps */
  refuses({ input: (I) => { delete I.stamps.reviewed['mods/gates']; } }, 'mods/gates has words but no review stamp: python build.py --help-reviewed', 'a folder with words never reviewed');
  refuses({ input: (I) => { I.prints.folders['mods/gates'].code = 'b2'; } }, 'mods/gates changed since its words were reviewed (2026-12-08). Update mods/gates/help.js, or if nothing a person sees changed: python build.py --help-reviewed gates', 'code changed since its words were reviewed');
  eq(check(fixture({ input: (I) => { I.prints.folders['mods/gates'].words = 'w3'; } })), [], 'words changed alone need no stamp');
  refuses({ input: (I) => { I.stamps.released = {}; } }, 'no release stamp yet: add a note to calm/RELEASES.md, then python build.py --release', 'never released');
  /* an app whose help isn't on yet: its unkeyed buttons pass, its keyed ones need words */
  eq(check(fixture({ input: (I) => { I.apps[0].off = true; I.apps[0].sites.push({ at: 'apps/exec/shell.html:30', folder: 'apps/exec', tag: 'button', attrs: {}, text: 'Its own' }); } })), [], 'help not on yet: an unkeyed button passes');
  refuses({ input: (I) => { I.apps[0].off = true; I.apps[0].sites[1].attrs['data-help'] = 'exec.nothing'; } }, 'apps/exec/shell.html:3 exec.nothing has no words in Execution', 'help not on yet: a keyed button still needs words');
  refuses({ input: (I) => { I.prints.sources = 's2'; } }, 'the pages changed since the last release note (2026-12-08:hover-help). Add a note to calm/RELEASES.md, or a quiet one for a fix, then python build.py --release', 'pages changed with no note');
}

/* ===================================================================== 4. the real thing */
const APPS_ALL = ['exec', 'sales', 'mine', 'plan', 'orders', 'spec', 'usage'];
const APP_TITLES = { exec: 'Execution', sales: 'Sales', mine: 'My Projects', plan: 'Planning', orders: 'Orders', spec: 'Product spec', usage: 'Usage' };
const KEY_SHAPE = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/;
const readJson = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) { return {}; } };
/* the help keys a script writes out (CONTRACT.md §10): string literals in a `help:` (or `…Help:`) field's value, and
   the values of a table whose name ends in _HKEYS */
function scriptKeys(src) {
  const out = [];
  const lits = (t) => { const re = /'([^'\\\n]*)'|"([^"\\\n]*)"/g; let m; while ((m = re.exec(t))) { const v = m[1] != null ? m[1] : m[2]; if (KEY_SHAPE.test(v)) out.push(v); } };
  const field = /\b(?:help|[a-z]\w*Help)\s*:\s*/g;
  let m;
  while ((m = field.exec(src))) {
    let i = m.index + m[0].length, depth = 0, q = '';
    const from = i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === "'" || c === '"' || c === '`') q = c;
      else if ('([{'.indexOf(c) >= 0) depth++;
      else if (')]}'.indexOf(c) >= 0) { if (!depth) break; depth--; }
      else if ((c === ',' || c === ';' || c === '\n') && !depth) break;
    }
    lits(src.slice(from, i));
  }
  const table = /\b[A-Z][A-Z0-9_]*_HKEYS\s*=\s*\{/g;
  while ((m = table.exec(src))) {
    let i = m.index + m[0].length, depth = 1;
    for (; i < src.length && depth; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; }
    lits(src.slice(m.index + m[0].length, i));
  }
  return out;
}
function templatesOf(folder) {
  const dir = path.join(ROOT, folder);
  if (!fs.existsSync(dir)) return '';
  return fs.readdirSync(dir).sort().filter((f) => /\.html$/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
}
function scriptsOf(folder) {
  const dir = path.join(ROOT, folder);
  if (!fs.existsSync(dir)) return '';
  return fs.readdirSync(dir).sort().filter((f) => /\.js$/.test(f) && f !== 'help.js' && !/^seed/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
}
/* every <button> and <a> of a board's template, with where it comes from (the build's source markers) */
function sitesOf(parsed, shellFile) {
  const sites = [], dataKs = [], items = [];
  (function walk(n) {
    const a = n.attrs || {};
    if (typeof a['data-k'] === 'string' && a['data-k'].indexOf('{{') < 0) dataKs.push(a['data-k']);
    if (typeof a['data-item'] === 'string') {   /* an item card's site (December 9) */
      const hit = parsed.srcmap && parsed.srcmap[n.line];
      const file = hit ? (hit[0] === 'shell' ? shellFile : hit[0]) : 'line ' + n.line;
      items.push({ at: file + ':' + (hit ? hit[1] : '?'), folder: file.split('/').slice(0, 2).join('/'), tag: n.tag, attrs: a });
    }
    if (n.tag === 'button' || n.tag === 'a') {
      const hit = parsed.srcmap && parsed.srcmap[n.line];
      const file = hit ? (hit[0] === 'shell' ? shellFile : hit[0]) : 'line ' + n.line;
      sites.push({ at: file + ':' + (hit ? hit[1] : '?'), folder: file.split('/').slice(0, 2).join('/'), tag: n.tag, attrs: a, text: visible(n) });
    }
    (n.kids || []).forEach(walk);
  })(parsed.tree);
  return { sites: sites, dataKs: dataKs, items: items };
}
function realInput(dir) {
  const { load } = require('./dc.js');
  const USG = new Function('var module;\n' + fs.readFileSync(path.join(ROOT, 'apps', 'usage', 'engine.js'), 'utf8') + '\n;return USG;')();
  const rel = path.join(ROOT, 'RELEASES.md');
  const I = {
    apps: [], folders: {}, sheets: Object.keys(USG.SHEETS),
    allPages: [].concat.apply([], APPS_ALL.map((a) => pagesOfApp(USG, a))),
    releases: fs.existsSync(rel) ? fs.readFileSync(rel, 'utf8') : null,
    prints: { folders: {}, sources: pageSources(ROOT) },
    stamps: { reviewed: readJson('help/reviewed.json'), released: readJson('help/released.json') },
    missing: []
  };
  helpFolders(ROOT).forEach((f) => { I.prints.folders[f] = folderPrints(ROOT, f); });
  APPS_ALL.forEach((app) => {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', app, 'app.json'), 'utf8'));
    const file = path.join(dir, man.out);
    if (!fs.existsSync(file)) { I.missing.push(man.out); return; }
    const L = load(file);
    const shellDir = path.dirname(man.shell).split(path.sep).join('/');
    const folders = [shellDir].concat((man.mods || []).map((m) => 'mods/' + m));
    const jsKeys = [];
    folders.forEach((f) => {
      if (!I.folders[f]) I.folders[f] = { js: scriptsOf(f), tpl: templatesOf(f) };
      scriptKeys(I.folders[f].js).forEach((k) => jsKeys.push({ folder: f, key: k }));
    });
    const got = sitesOf(L.parsed, man.shell);
    I.apps.push({ app: app, title: APP_TITLES[app], off: !man.help, H: L.ns.HELP, pages: pagesOfApp(USG, app),
      sites: got.sites, dataKs: got.dataKs, jsKeys: jsKeys, notes: L.ns.HELP_NOTES || [],
      items: got.items, kinds: L.ns.ITEMS ? L.ns.ITEMS.kinds() : [], kindsFirst: L.ns.ITEMS ? L.ns.ITEMS.kinds().filter((k) => !L.ns.ITEMS.kindOf(k).build) : [] });
  });
  return I;
}
function realSuite(dir) {
  const I = realInput(dir);
  ok(!I.missing.length, 'the boards are built (python build.py): ' + (I.missing.join(', ') || 'all seven'));
  const probs = check(I);
  const by = (f) => probs.filter(f);
  const show = (list) => list.slice(0, 40).join('\n     ') + (list.length > 40 ? '\n     and ' + (list.length - 40) + ' more' : '');
  I.apps.forEach((A) => {
    const mine = by((x) => x.indexOf(A.app + ': ') === 0 || A.sites.some((s) => x.indexOf(s.at + ' ') === 0));
    if (!mine.length) PASS++; else { FAIL++; console.log('FAIL ' + A.app + ': ' + mine.length + ' problems\n     ' + show(mine)); }
  });
  const rest = probs.filter((x) => !I.apps.some((A) => x.indexOf(A.app + ': ') === 0 || A.sites.some((s) => x.indexOf(s.at + ' ') === 0)));
  if (!rest.length) PASS++; else { FAIL++; console.log('FAIL words, RELEASES.md and the stamps: ' + rest.length + ' problems\n     ' + show(rest)); }
  return I;
}

/* 5. fuzz.js on each board with help (CONTRACT.md §8's walk): no problems, and the help line says every button and
   link it rendered had a key with words */
const FUZZ_STEPS = 4000, FUZZ_SEED = 7;
function fuzzSuite(dir) {
  const { execFileSync } = require('child_process');
  APPS_ALL.forEach((app) => {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', app, 'app.json'), 'utf8'));
    if (!man.help || (WALK && man.out !== WALK)) return;
    const file = path.join(dir, man.out);
    let out = '', failed = false;
    try {
      out = execFileSync(process.execPath, [path.join(__dirname, 'fuzz.js'), file, String(FUZZ_STEPS), String(FUZZ_SEED)], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); failed = true; }
    const m = /^help: (\d+) buttons and links rendered, (\d+) without a key with words$/m.exec(out);
    const probs = out.indexOf('PROBLEMS') >= 0 ? out.slice(out.indexOf('PROBLEMS')).split('\n').filter((l) => /^- /.test(l)) : [];
    /* help's own: a key or words missing, or a problem in help's files or its view model; anything else the walk
       finds is its module's (CONTRACT.md §8), said here and left to it */
    const mine = probs.filter((l) => /^- HELP |mods\/help\/|kit\/help\.js|kit\/items\.js|^- VIEW help:|HP\.|HELP\.|ITEMS\./.test(l));
    const others = probs.filter((l) => mine.indexOf(l) < 0);
    ok(!!out && /^file: /m.test(out) && mine.length === 0, man.out + ': the walk of ' + FUZZ_STEPS + ' steps finds no problem of help’s' + (mine.length ? '\n     ' + mine.slice(0, 12).join('\n     ') : '') + (failed && !probs.length ? '\n     ' + out.slice(-600) : ''));
    ok(!!m && m[2] === '0' && +m[1] > 0, man.out + ': every button and link the walk rendered has a key with words (' + (m ? m[1] + ' rendered, ' + m[2] + ' without' : 'no help line') + ')');
    if (m) console.log('  ' + man.out + ': ' + m[1] + ' buttons and links rendered on the walk, ' + m[2] + ' without a key with words');
    /* the item cards (December 9): every item site the walk rendered draws its card */
    const mi = /^items: (\d+) item sites rendered, (\d+) with a problem$/m.exec(out);
    ok(!!mi && mi[2] === '0' && (man.app === 'usage' || +mi[1] > 0), man.out + ': every item site the walk rendered draws its card (' + (mi ? mi[1] + ' rendered, ' + mi[2] + ' with a problem' : 'no items line') + ')');
    if (others.length) console.log('  ' + man.out + ': the walk also found, not help’s (its module’s, CONTRACT.md §8):\n    ' + others.join('\n    '));
  });
}

const BUILT = path.resolve(ROOT, process.argv.slice(2).filter((a) => a[0] !== '-')[0] || 'out');
if (WALK) fuzzSuite(BUILT);
else {
  engineSuite();
  if (!ENGINE_ONLY) { fixtureSuite(); realSuite(BUILT); }
  if (!ENGINE_ONLY && !STATIC) fuzzSuite(BUILT);
}
if (WALK && !PASS && !FAIL) ok(false, WALK + ': no board with help is built under that name');
console.log(PASS + ' passed, ' + FAIL + ' failed');
process.exitCode = FAIL ? 1 : 0;

# Calm prototypes: build contract

Read this whole file before writing code. It is the agreement every module follows so twelve
people can build one product at the same time.

## 1. What we are building

Corey (CTO, Celadyne) is redesigning the R&D suite. Direction "A. Calm workspace" was shown as four
clickable boards on a Design canvas. He asked: **"Let's update the calm mockup to ensure absolutely all
functionality is preserved from today."** So each Calm board must do everything today's app does,
in the Calm design language, against shared sample data:

| App | Today (source of truth) | Calm board | Inventory |
|---|---|---|---|
| Planning | `/home/claude/work/rd-gantt-v2/planning_app.template.html` | `Plan-A.dc.html` | `../inv/plan.md` |
| Execution | `/home/claude/work/rd-gantt-v2/execution_app.template.html` | `Main.dc.html` | `../inv/exec.md` |
| Sales | `/home/claude/work/rd-gantt-v2/sales_app.template.html` | `Sales-A.dc.html` | `../inv/sales.md` |
| Product spec | `/home/claude/work/rd-gantt-v2/product_designer.template.html` | `Spec-A.dc.html` | `../inv/spec.md` |

The inventories (paths relative to this folder) list every feature, message and rule, with line
numbers into the real templates. Each ends with **(a) Feature checklist** and **(b) Data**. The
checklist is your acceptance list. When the inventory is unclear, read the real template at the
cited lines. Never edit anything under `/home/claude/work/rd-gantt-v2/` (read only).

"Preserved" means a person can do the same job and see the same information, with the same rules
and the same numbers. It does not mean copying today's layout, wording or widgets. Calm changes the
presentation (sidebar, tabs, right-hand sheets, dots and words instead of filled pills, plain
sentence-case copy). Where today's app has a bug, dead code or an unwired control that the
inventory flags, build the **intended** behaviour and say so in your coverage file (e.g. tasks are
never drawn today: in Calm they have a tab; milestone steps cannot be edited in Execution today: in
Calm they can). Native `prompt()`/`confirm()` become `C.ask()`/`C.confirm()`.

External systems are simulated against the sample data: the broker (load, autosave, 412 conflicts,
25 s polling), Hub sign-in, the analysis portal index, the roster, the prefs bin, URL parameters,
import/export. Show their states and messages truthfully (see section 7); never make network calls.

## 2. Where things live

```
calm/
  CONTRACT.md            this file
  build.py               python3 build.py <app> --out=out/<you>    (always build into your own folder)
  engine/rdcore.js       the live engine, unchanged. Available as RD.* (read it; don't re-implement it)
  data/sample.js         shared sample data (calmSample()). Read-only for module agents.
  kit/kit.css            tokens + components. Read-only for module agents.
  kit/core.js            Component class, F (format), K (utils). Read-only for module agents.
  apps/<app>/            app.json, shell.html, shell.js, shell.css  (owned by that app's shell agent)
  mods/<mod>/            one folder per module (owned by exactly one agent)
     mod.js              logic: registers MODS.<mod>; may define one public namespace object (e.g. KPI)
     mod.css             module styles (optional)
     seed.js             optional: function seed_<mod>(S) { ...adds sample records to S... }
     slot-<name>.html    template partial inserted at <!--@slot name--> in the shell (in manifest order)
     part-<name>.html    template partial included explicitly with <!--@include mods/<mod>/part-<name>.html X=path-->
     COVERAGE.md         your checklist mapping (required, see section 9)
  test/                  dc.js (driver), fuzz.js (random walk), parse.py; your scenarios: test/sc_<mod>.js
```

**Ownership rule.** Edit only your own folder(s) and your own `test/sc_<mod>.js`. Do not edit `kit/`,
`data/sample.js`, `engine/`, `build.py`, `test/dc.js|fuzz.js|parse.py`, another module or another
app's shell. If you need something from a file you don't own, work around it inside your module and
put the request in your final report. Keep every file you own syntactically valid at all times
(other agents are building the same app right now; a module with a syntax error is stubbed out of
their builds automatically, but a broken template partial breaks everyone).

Builds: `cd calm && python3 build.py exec --out=out/<yourname>` then test `out/<yourname>/Main.dc.html`.

## 3. The DC board format (what breaks the runtime)

A board is one `.dc.html`: a static template inside `<x-dc>` plus one logic class. build.py assembles
it. The runtime compiles the template once and re-renders it with the object `renderVals()` returns.

- **Holes**: `{{path.to.value}}` in text or attributes. Expressions allowed: paths (`a.b.c`,
  `a[b]`, `a.0`), `!x`, `x === y`, `x !== y`, `==`, `!=`, literals (`'text'`, `3`, `true`,
  `null`). Nothing else: no `&&`, `||`, `?:`, calls, arithmetic. Precompute in the view model.
- Text hole values: string/number render; `null`, `undefined`, booleans render nothing. Never put
  objects or functions in text. A path that resolves to `undefined` renders empty and is reported
  by the tests as unresolved; use `''` or `null` deliberately.
- **Attributes**: a whole-hole attribute passes the raw value (`disabled="{{x.off}}"` with a boolean,
  `aria-expanded="{{x.open}}"`, `checked="{{x.on}}"`). Mixed attributes interpolate strings
  (`class="btn {{x.cls}}"`). `style="{{x.style}}"` takes a CSS string. Use `class=`, never className.
- **Events**: `onClick="{{x.fn}}"`, `onChange`, `onInput`, `onKeyDown`, `onSubmit`, `onBlur`,
  `onFocus`, `onDoubleClick`, `onPointerDown/Move/Up/Cancel`, `onDragStart/Over/Enter/Leave/Drop/End`,
  `onMouseEnter/Leave`, `onContextMenu`. The value must be one whole hole that resolves to a function
  (a closure your view model builds, e.g. `pick: () => C.setState({...})`). Handlers receive a React
  event (`e.target.value`, `e.target.checked`, `e.key`, `e.preventDefault()`, `e.clientX`,
  `e.currentTarget.getBoundingClientRect()`, `e.dataTransfer`).
- **Lists**: `<sc-for list="{{x.rows}}" as="r" hint-placeholder-count="3"> ... {{r.name}} ... </sc-for>`.
  The list must be an array (of objects, no nulls). Keys are the index, so always bind inputs
  (`value="{{r.v}}"` + `onChange`) — never rely on uncontrolled inputs inside lists.
  `as` names are scoped; inner loops may reuse names only if you don't need the outer item.
- **Conditions**: `<sc-if value="{{x.open}}" hint-placeholder-val="{{false}}"> ... </sc-if>` renders
  children only when truthy (children are not evaluated otherwise). No else: use a second sc-if with
  `{{!x.open}}`. Both hint attributes are required.
- **Spaces** (December 27): on the pages, the lines and indentation between two tags are left out. Where two words, chips or
  buttons in a row need a space between them, write it on a line: `</b> <span …`, or first inside the condition,
  `<sc-if …> <span class="tag">`. In a flex or a grid it makes no difference: use its `gap`.
- **No** script-built UI (no innerHTML, no document.createElement, no React elements in holes), no
  global key or click listeners (no `window.addEventListener`), no window globals, no `<p>` (use
  `<div>`), no `<button>`/`<a>` inside another `<button>`/`<a>`, no inputs inside buttons, no nested
  `<form>`, no self-closing HTML tags (`<div/>`; SVG `<path .../>` is fine). Tables need
  `<thead>`/`<tbody>`; never put `<tr>` straight under `<table>`.
- **Selects**: `<select class="sel" value="{{x.v}}" onChange="{{x.on}}"><sc-for list="{{x.opts}}" as="o" hint-placeholder-count="3"><option value="{{o.v}}" label="{{o.label}}"></option></sc-for></select>`.
  Never put a hole inside `<option>` text (it breaks); use the `label` attribute. Static options with
  plain text are fine.
- `autoFocus=""` (exactly this spelling) focuses an input when it mounts; use it in sheets and inline editors. A bare `autofocus` does nothing.
- Keyboard: handle Enter / Escape with `onKeyDown` on the input or element that has focus.
- Links between boards: `<a href="Main.dc.html">`. To open the target at a specific thing, call
  `C.handoff({ app: 'exec', objective: 'OBJ-…' })` in the link's `onClick` (the target app reads it
  once at load with `C.takeHandoff`).
- Drag and drop: HTML5 DnD (`draggable="true"`, `onDragStart` storing the id on the component, e.g.
  `C._drag = {...}`, `onDragOver` calling `e.preventDefault()`, `onDrop`). Pointer-drag (Gantt bars)
  uses pointer events + `e.currentTarget.setPointerCapture(e.pointerId)`.

## 4. The runtime (kit/core.js)

```js
MODS.kr = {
  state: { kr_open: {}, kr_form: null },   // initial UI state; EVERY key starts with your module name + '_'
  wide: ['kr.bulk'],                         // optional: sheet kinds that use the wide sheet
  vm(C, ctx) { return { rows: [...], sheet: ... } },   // view model for your template partials
  search(C, ctx, q) { return [{ label, sub, go }] }     // optional: header search results
};
```

- `vm(C, ctx)` is called lazily — only when the template reads `{{kr.something}}` — at most once per
  render. It must be **pure**: no `setState`, no data writes. Build closures for handlers inside it.
  If it throws, your region renders empty and the tests report it; don't let it throw.
- Templates read your view model under your module name: `{{kr.rows}}`. Other top-level names:
  `sh` (shell view model), `ui` (core UI: sheets, toasts, dialogs, save), `ro` (read-only on),
  `theme`. Another module's VM: `{{kpi.something}}` in templates or `C.vmOf('kpi')` in code.
- `ctx` is the app context built by the shell each render (`APP_CTX` in `apps/<app>/shell.js`; the
  fields are documented at the top of that file). Treat it as read-only.
- `C` is the component. Use:
  - `C.D` — the data (mutable; see section 5). `C.state` — UI state. `C.setState(patch)` (sync merge).
  - `C.mutate(fn, { msg })` — the ONLY way to change data. Runs `fn(C.D)`; returns false and shows
    "Read-only view — editing is disabled." in read-only; shows the simulated save ("Saving…" then
    "Saved just now"); `msg` becomes a toast. Return `false` from fn to abort. For changes the real
    app makes without saving (view toggles that are explicitly "still allowed in read-only"), use
    `C.mutate(fn, { quiet: true, allowRo: true })` or plain UI state.
  - `C.toast(text, 'ok' | 'info' | 'err')` — the real app's message bar becomes toasts.
  - What deletes, removes, clears or drags has ten seconds of Undo (December 25, claude/undo-delete.md; kit/undo.js). Give
    `C.mutate` what went in place of `{ msg }`: `UNDO.gone(UNDO.q(name), UNDO.its([[2, 'KPI'], [1, 'reading']]), 'kr:' + id)`
    says “Hold crossover” deleted, with its 2 KPIs and 1 reading, and, once taken back, that it is back; a drag gives
    `UNDO.moved(text, back, item)`. The third argument is the `data-item` that is outlined once it is back. Ask first only
    when something else goes with it, and say how much: `UNDO.ask(C, small, { title, body: … + UNDO.SAY, ok, onOk })` goes
    ahead by itself when `small`. One delete is one `C.mutate`: Undo puts back every document it touched as it was, with
    what the change set off (a gate that passed, an order's tile), and leaves alone what has changed since. `msg` may be a
    function, for words that take the change having been made; `undo.then` does the rest on screen (a deleted board is
    shown again); `undo.only` is for an editor's Save that also removed something. Undo saves with `back` and `asWas`: a
    wrapper around `C.mutate` that does something after a change skips it on `opts.asWas`.
  - Ids are given out again (`RD.allocId` takes the highest and adds one). Undo and the history's Bring back give what
    comes back a new id when something new has its own (`MERGE.apart`), so never keep a deleted record's id to tell it by.
    A new objective or model passes over the ids that Execution, Sales or Product spec still keep work under (`pedKept`).
  - Sheets (right-hand editors replacing today's modals): `C.openSheet(kind, data, draft)`,
    `C.pushSheet(...)` (stack on top, e.g. a KPI target from inside a KR editor), `C.closeSheet()`,
    `C.closeAllSheets()`, `C.sheet()`, `C.sheetOf('kr')` (top sheet if its kind starts with `kr.`),
    `C.draft()`, `C.setDraft(patch)`, `C.setDraftPath('steps.2.name', v)`, `C.bindDraft('field')`,
    `C.bindDraftCheck('field')`, `C.bindDraftPath('a.b')`, `C.sheetErr('message')`, `C.setSheetData(p)`.
    Kinds are `<mod>.<name>`. Your `slot-sheets.html` renders `<sc-if value="{{kr.sheet}}">` with the
    standard chrome (`.sh-head` / `.sh-body` / `.sh-foot`, close button `{{ui.closeSheet}}`; show a
    back button when `{{ui.sheetBack}}`).
  - An editor of something the documents hold (safe saving, December 21) passes how to open itself afresh as the
    fourth argument: `C.openSheet('kr.edit', { id }, draft, (X, at) => KR.openEditor(X, at(ctx.objId), id))`. When
    someone else's save lands, `C.rebaseSheets()` calls it with a stand-in for C, compares the draft it would open with
    now to the one it opened with, and takes what changed into this person's draft (MERGE.draft); what both changed stays
    theirs, marked, with the other value one press away. An opener that finds nothing, or refuses with a toast, makes the
    editor "gone": it says why and `C.mutate` refuses to save it. Refer to things by id, never by their place in a list
    (`SAFE.itemAt` for an item with no id). A panel about an act (an answer, an invoice, Mark complete) keeps what was
    already recorded in its draft as `given`. `C.draftMore(path, v)` adds a part of the draft read later. Words for the
    fields go in `SAFE.edit(kind, { field: ['name', value => text] })`, null for one people never see. Tested on every
    editor by `test/sc_saving.js`: a new editor adds itself to its table.
  - `SAFE.swap(C, now, then)` puts into words what one copy of a document does in the place of another (the backups,
    December 22): what comes back, what goes, and what goes back to how it was, by name. The history (mods/act) says every
    save with it, so a new kind of record needs its name in kit/safe.js to read well there.
  - Who may make a change is asked in two places (December 22): the page before it offers it (`C.guard()`,
    `C.canEditPlan()`, `SAFE.mayEnd`, `PLK`, `ORDERS.rights`…), and the broker on every save (broker/activity_rules.py).
    Let someone do something new and both must say yes, or the broker turns it down once the rules are on:
    `node test/run_all.js --rules` finds that.
  - An objective that has ended is read-only: `C.isRo()`, `ctx.ro` and `C.guard()` already say so, `C.roWhy()` says why.
    A page about several objectives asks `SAFE.endOf(C, objId)` or `SAFE.refuse(C, objId)` for the one in hand. It is
    read as of the day its final score was recorded: `ctx.today` is `SAFE.asOf(C, ctx.end)` there, so nothing on it
    runs late afterwards. Today itself is `C.D.today`.
  - `C.notice({ title, lines: [{ where, text, label, fn }], foot })`: a message that stays until closed, for what a
    person has to know or decide. Everything else is a toast.
  - Menus and popovers: `C.toggleMenu(id)`, `C.isMenu(id)`, `C.closeMenus()`. Only one is open; a
    transparent scrim closes it. Wrap the trigger and the menu in `<div class="above">` (or `.anchor`
    + `.above`) and position the `.menu`/`.pop` absolutely.
  - Dialogs: `C.confirm({ title, body, ok, danger, onOk })`, `C.ask({ title, label, value, ok, onOk(v) })`
    (onOk returns an error string to keep the dialog open).
  - `C.memo(key, fn)` per-render cache: put everything the value depends on in the key. My Projects builds
    one ctx per objective in the same render (with `ctx.docKey` and `ctx.objId`), so a cache of one
    document's or one objective's rows is keyed by them (`'review.items:' + ctx.docKey + ':' + ctx.objId`).
  - `C.keep(key, fn)` (December 9) caches while the data is unchanged: only for what comes from the documents alone,
    never from the view's state (a division's KPI list, keyed by its document and division). It drops everything
    when `D.version` or today moves.
  - The engine memo (December 9, claude/performance-audit.md): `renderVals` turns rdcore's memo on for the drawing
    and `componentDidUpdate` turns it off, so the engine builds its lookups once and keeps KPI, key result and
    objective scores for the drawing, and for the next ones while the data is unchanged: `C.engineMap(docs)` returns
    the same map object then, and the memo hangs off it. Event handlers work everything out, as before. A score is
    kept per KPI list, so score against a list kept with `C.keep` (or the engine map's own), not one built afresh
    each drawing.
  - The page behind (December 27, claude/efficiency-audit.md E-3): `<main … data-keep="{{ui.page}}">` in each shell. A change of
    only what is around the page (`AROUND` in kit/core.js: messages, tips, a question, the loading card, the words by Save)
    or of the draft in an open panel leaves the page as it was drawn. Any other `C.setState`, a change in the data, a document's
    new version on the broker and the next minute draw all of it again, so a new state needs nothing. Three rules follow. What
    the page shows must come from `C.state`, `C.D` or the clock's minute, never from a field set on `C` alone. A highlight that
    ends by itself needs a `C.later` that clears it. And what the page asks for as it is drawn (a request, a timer) is asked
    only when it is drawn: tie it to something in this list, as mods/act does with a document's version. The driver looks for
    all three in every drawing the pages would have skipped (§8).
  - Rows off the screen (December 27): the Gantt's and My Projects' rows have `content-visibility:auto`, so the browser lays
    out and paints those near the screen only. Such a row clips what runs past its box: give it its height, let one with an
    open `.pop` out of it (`:has(.pop)`), and read words off the screen with `textContent` in a browser test, not `innerText`.
  - `C.now()` simulated clock (ms); `C.today()` day number;
    `C.later(fn, ms)` timers; `C.isRo()`; `C.guard()` (toast + false in read-only);
    `C.handoff(p)` / `C.takeHandoff(app)`.
- `F` formatting: `F.day(d)` "Oct 13", `F.dayY(d)` "Oct 13, 2026", `F.iso(d)`, `F.fromIso(s)`,
  `F.digits(v, most, least)` "1,234.5" (every number the page writes: one formatter kept for each kind; `toLocaleString`
  makes a new one at each call),
  `F.rel(d, today)` "in 3 days", `F.q('2026Q4')` "Q4 2026", `F.qRange(q)`, `F.n(v)`, `F.u(v, unit)`
  "1.84 V", `F.score(s)` "73"/"—", `F.pct`, `F.plural(n,'gate')`, `F.list([...])`, `F.ago(ms, now)`,
  `F.stamp(ms)`, `F.name(email)`, `F.first(email)`, `F.initials(email)`, `F.people(emails)`,
  `F.band(score)` → 'ok'|'warn'|'bad'|'none' (engine thresholds), `F.bandWord(tone)`, `F.tone(t)` → 't-ok'.
- `ISCORE` (December 15): an initiative's scores, `ISCORE.of(C, id, P, em, today)` once per drawing
  (`RD.initiativeScoreParts`: its target score leading once a target has a reading, its band its pace through its
  planned dates; else its objectives'), and its words: `ISCORE.pace(ip)` "57% of the way through, 41 points ahead of
  pace", `ISCORE.basis(ip)` what colors it, `ISCORE.unread(ip)`, `ISCORE.tone(band)`, `ISCORE.word(band)`. Show an
  initiative's or a project's score through it, never `RD.rollupInitiative` alone.
- `K` utils: `K.clone`, `K.byOrder`, `K.uniq`, `K.sum`, `K.mean`, `K.clamp`, `K.idx`, `K.move`,
  `K.num(text)` (strict number parse, null when not a number), `K.setPath`, `K.getPath`.
- `APP` is `'exec' | 'sales' | 'plan' | 'spec'`. Execution and Sales are built from the same modules;
  branch on `APP === 'sales'` in JS and `<!--@if sales-->…<!--@else-->…<!--@endif-->` in templates
  where the apps really differ (sales.md §22 lists the differences).

## 5. Data

`data/sample.js` builds one dataset in the **real document shapes** (portfolio, `EXEC-<div>` /
`BIZ-<div>` exec docs in `C.D.docs`, `SPEC-<div>` in `C.D.spec`, `C.D.analysis`, `C.D.prefs`,
`C.D.roster`, `C.D.ganttView`). Dates are integer day numbers since 2020-01-01 UTC (today = 2477 =
2026-10-13); timestamps are ms; kanban tiles use ISO strings like the real apps. All four boards
start from the same data, so the story agrees across apps.

- Compute with the engine exactly like the real app does (same RD calls, same arguments, same doc
  maps — e.g. Execution passes `ctx.em = C.engineMap({ [divId]: doc })`: the portfolio, that document
  and the `SPEC-` documents, so a target inherited from a Product spec KPI scores). Copy the real app's
  logic for anything the engine doesn't do (find it at the inventory's line numbers). Same rules,
  same rounding, same messages.
- Write data only through `C.mutate`. Mutate the real document fields the real app writes (so other
  modules and the engine see the change). Allocate IDs with `RD.allocId` the way the real app does.
- Every change to a document comes with a new `D.version` (December 9). `C.mutate` and every document NET installs
  bump it; the engine memo and the pulled-KPI cache both keep their answers until it moves. Code that puts data in
  place some other way bumps it too (Planning's simulated broker: `planDataChanged`). A `C.mutate` fn that returns
  `false` must leave the documents as it found them: put back what it changed before refusing.
- External milestones and waits (December 15, claude/timeline-export-external-milestones.md): a milestone may carry
  `external: true` and `partner` (a name, or null), delivered by someone outside the team; an objective may carry
  `waitsFor`, the milestone ids it can't start before (rdcore.js's cascade moves its start, and so its projected end).
  Show an external milestone ringed, as Planning does (`.pgt-mk.ext`, `PX.ring`). The sample has none.
- Layered initiatives and shared milestones (December 16, claude/gantt-marks-shared-milestones.md): an initiative may
  carry `parentId`, the initiative of its own division it sits under (`RD.initParentOf` reads it, and ignores one in
  another division, itself or on a loop; `RD.initBranch` gives it and every initiative under it). The one above takes
  in their ends as the Gantt draws their bars (the cascade, Stage 5: one with objectives under it and no KPIs of its own
  ends with its work; one with KPIs of its own, or no objectives, keeps its planned end too) and their objectives (its
  objective score); its target score stays its own;
  under a tentative or dropped one it is so with it. A milestone may carry `alsoIn`, the other initiatives it is in, of
  any division (`RD.msInitIds`, its own `initiativeId` first; `RD.msInInit`). It counts in each one's projected end;
  list it under each, once in a list of milestones, naming them all. The sample has neither.
- Products and models through the layers (December 17, claude/layers-across-apps.md, P-1 A, P-2, P-3 A): an initiative
  with no product or model of its own takes the nearest one above it (`RD.initClassOf`; `RD.initClassFrom` names the
  initiative it comes from), and what is in it takes it through it, so read an objective's or a milestone's with
  `RD.effClass`, `RD.effProduct` or `RD.effModel`, never from its initiative's fields. Under another initiative, any
  product of the division is its to set, with that product's models; one equal to the inherited one is stored blank.
  Moving an initiative to another division clears every product or model in the moved branch that belongs to the old
  division. A shared milestone counts and shows in every division it is in, and in the product block of each of its
  initiatives. The cascade's `initiativeEndFrom` says, for an initiative whose projected end one under it moved, which
  one and whether by its work or its planned end ({ id, by: 'work' | 'plan' }). A KPI pulled from a project
  (`pull.scope.proj`) reads the project and every project under it, leaving out one tentative or dropped by a record of
  its own with all under it.
- Closing a quarter (December 22, claude/quarter-close-small-screens.md: C-1 B, C-2 A, C-3 B): an objective ends as
  `achieved`, `abandoned` or `continued` (`RD.isEnd`, `RD.endWord`; never test for the first two alone). Continued, it
  closes with its quarter, and a new objective in the current quarter takes what was left (`RD.continueObjective`, which
  `mods/qc` calls; `continues` on the new one, `continuedIn` on the old, `to` in its end record). What goes on keeps its
  id and gets the new `objectiveId`, so links, readings and dependencies follow the work. The closed one keeps a copy of
  each under its id with `~2026Q4` on it (`RD.isCopyId`, `RD.liveIdOf`), its KPIs with what they read (`kpi.final`).
  Those copies belong to its own page: leave them out of searches and of every list to pick from, as you leave out
  objectives that have ended. What was finished stays with the closed one and is not copied. `RD.stampFinals` before an
  objective ends and `RD.clearFinals` when it reopens keep and drop its KPIs' final readings. "This quarter" in a pulled
  KPI is its objective's quarter (`RD.pullWindow`), and one that went on counts since the quarter it began in
  (`scope.since`). It is saved in three documents, the plan first: `RD.undoContinue` lets the plan and the orders go of
  one whose division's document was refused.
- Scores over time (December 23, claude/scores-over-time.md, T-1 to T-6 A): a score's past comes from the record of its
  nights (`C.D.scores`, live `C.net.scores`; `mods/trend` reads it as `TR`), never from today's documents: nothing here
  can say what a document held last week. The last point of a line is the score the page works out now. A change is the
  difference of the two whole numbers shown (`F.score`), so it adds up on screen; use `TR.delta`. `RD.nightScores` is what
  the broker keeps: a score someone should see over time goes in there first, and its line starts the night that ships.
  With no record every part of it is null and the page draws as it did. `TR.held` keeps what was worked out until the
  documents, the record, the day or the choice of since changes. The sample's nights (`mods/trend/seed.js`) are
  made from its documents and its history: after changing either, `node test/nights.js --write`.
- Objectives that follow the Analysis Portal (December 23, claude/portal-kpis.md, K-1 to K-8 A; `RD.portal` in rdcore.js says
  the record; `mods/port`): `doc.portal[objectiveId]` is the rule (whose samples, the cell build, the way: one, best or stat)
  and `kpi.follow` what a KPI or a gate's target reads. The values are ordinary readings, `UPD-PORT-<kpi>-<sample>` with
  `src.follow`, so scores, roll-ups and links need nothing. Only `RD.portal.changes` and `RD.portal.put` write them: here
  after each change to the objective on screen (`PORT`'s hook in `C.mutate`), and in the broker for every objective. Nothing
  is written on load. A KPI that follows takes no other reading: `RD.readingsFor` passes over a typed one until it stops
  following, `KPI.post` offers none, and whatever posts or asks for readings leaves it out (`k.follow`, beside `k.pull`).
  A copy of one (`wasFollow`) starts unmeasured. A gate says which samples passed it (`passedBy`); un-passed by hand, it
  waits for one analyzed since (`openSince`, `RD.portal.unpass`), and `REPAIR.passes` is the one place a gate passes by
  itself. The portal's list is `C.D.analysis`, live `C.net.analysis`, null until it is asked for (`need` in mods/port);
  without it everything shows what the document holds. The sample's own objectives don't follow it: `test/portal_cells.js` carries
  sixteen made-up cells for the suites, eight electrolyzers beside them, and `mods/port/seed.js` eleven for the practice copy.
- Fuel cells and electrolyzers, and units (December 26, claude/portal-connection.md, V-1 B, V-2 A, V-3 A). A portal value's type of cell is its
  analysis's (`RD.analysisType`) and is stored nowhere else; a cell build condition can be asked of one type (`build[].t`), and `pin`
  is a list of two when the KPIs read both types and no sample has them all. A KPI's unit goes with every number kept in it. To
  change one, `RD.portal.setUnit(docs, key, { id, unit, keep, target })`, never `k.unit = …` alone: it converts the target, the
  readings typed on it, the KPIs linked to it or borrowing its readings, and what experiments ask of them; `keep` leaves the
  numbers, for a unit that was mistyped. `RD.portal.unitStop` says when it can't be changed there, and why. A KPI that reads this one
  from another document (`sources`: a product's, a milestone's, a model's) reads it in its own unit, so nothing there is written.
  `RD.portal.factor` says whether two units convert, and `units` what a portal value can be read in. In the history, `SAFE.converted`
  keeps out what only converted, and a put-back carries it (`ACT.undone`). A statistic is written with `F.stat` (three decimals, three
  figures under 0.1); a new place that shows one uses it, and `test/sc_kit.js` fails a module that rounds one by itself. What a KPI that
  follows reads is under it wherever it is listed: a new list of KPIs includes `mods/port/part-reads.html` with `PORT.readsOf(C, k)`.
- Need more sample records for your feature (boards, risks, logic trees, analysis runs, plan
  versions…)? Add them in `mods/<mod>/seed.js` → `function seed_<mod>(S) {...}` which receives the
  sample after `calmSample()` and may add to or adjust it. Keep seeds realistic and consistent with
  the story below; don't delete other modules' records.
- The story (keep it coherent): Electrolyzer is qualifying a 10-cell Tera short stack (Toru Hayashi
  owns it; Priya Natarajan co-owns component lock); Fuel Cell is scaling HP membrane roll-to-roll
  production (Erin Walsh) and chasing low-humidity durability (Maya Okafor); Business Development is
  landing utility pilots (Sam Rivera). The person using the prototype is Corey Staller, CTO.

## 6. Calm design language

Use `kit/kit.css` classes and its CSS variables; module CSS must use `var(--…)` tokens only (dark
mode must keep working) and prefix its classes with the module name (`.kr-row`, `.kb-tile`).

- **Frame**: left sidebar (app switcher, context pickers, list), a quiet top bar (breadcrumb, search,
  save state, settings), page content in `.panel` cards on the `--bg` page. Tabs (`.tabs/.tab`) split
  today's long page into sections.
- **Small screens** (December 22, S-1 A, S-2 A, S-3 A): at 900 px and under the sidebar slides over the page from Menu
  (`ui.side`; what it picks carries `.nav`, `.obj` or `data-side-close`, and closes it), and at 640 px and under the bar
  is one row (`.top-t` names the page, `ui.find` opens its search). Nothing may widen the page: every `<table>` sits in
  `<div class="tx">` or a box of yours that scrolls. Under 1,100 px `.tx` does, and one that needs most of a laptop
  (`class="tx mid"`) under 1,340; what a row opens there (a `.menu`, a `.pop`) gets its room from kit.css. A phone's folds are a class of your own at 640 px
  (`apps/plan/shell.js` `sh.fold`). `.top` alone is the bar's; a row that starts at its top is `.row.top`. Tested by
  `test/sc_menu.js`, and as it looks by `test/browser_small.js`.
- **Editing**: today's modals become right-hand sheets (`.sheet`); quick single-value edits are
  inline (click the value, type, Enter saves, Escape cancels). A delete goes at once when nothing else goes with it;
  otherwise it asks with `C.confirm`, saying what will be lost (counts), and ends with `UNDO.SAY`. Either way there are ten
  seconds to undo it (§4). Row actions sit in a "…" menu (`.menu/.mi`) or as quiet buttons that appear on the row.
- **Status**: a dot and a word (`<span class="st t-warn"><span class="dot"></span>At risk</span>`),
  not filled pills. Scores are plain numbers. Bands: `F.band`. Pace bars: `.track/.fill` with a
  `.tick` for time elapsed; partial check-ins use `.hatch`.
- **Typography**: Instrument Sans (already loaded). Sentence case everywhere. No ALL-CAPS labels,
  no decorative eyebrows, no emoji in UI (today's ▣ ◆ ● ⌂ ↻ glyphs become words or SVG icons).
  Avoid "A · B · C" meta strings; use separate muted spans or commas.
- **Copy**: plain verbs that say what happens ("Add key result", "Save target", "Delete gate").
  A button's verb matches its toast ("Delete gate" → "“Leak test” deleted."). Errors say what's wrong and
  how to fix it ("Use a number, like 1.85."). Empty states invite the next action. Keep today's
  domain terms (Key result, KPI, Stage-gate, Workstream, FMEA, RPN, Logic tree, Key read). Keep the
  real app's message text where it is already plain; rewrite the cryptic ones.
- **Icons**: inline SVG, 24-unit viewBox, `stroke="currentColor"`, stroke-width 1.8–2, round caps,
  `aria-hidden="true"`, 16–18 px. Icon-only buttons need `aria-label` and `data-help`, and no `title`: the help card
  is their tooltip, and with cards off the name shows after 0.7 s (§10). In an app whose Help isn't on yet (Orders,
  Planning, Product spec and the Usage page until help's patch 2) their own icon buttons keep `title`.
  plus `<path d="M12 5v14M5 12h14"></path>`, close `<path d="M6 6l12 12M18 6L6 18"></path>`,
  more `<circle cx="5" cy="12" r="1.6"></circle><circle cx="12" cy="12" r="1.6"></circle><circle cx="19" cy="12" r="1.6"></circle>` (fill="currentColor", stroke none),
  chevron-down `<path d="M6 9l6 6 6-6"></path>`, chevron-right `<path d="M9 6l6 6-6 6"></path>`,
  check `<path d="M5 12.5l4.5 4.5L19 7"></path>`, edit `<path d="M4 20h4L19 9l-4-4L4 16z"></path>`,
  trash `<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path>`,
  link `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>`,
  drag `<circle cx="9" cy="6" r="1.4"></circle><circle cx="15" cy="6" r="1.4"></circle><circle cx="9" cy="12" r="1.4"></circle><circle cx="15" cy="12" r="1.4"></circle><circle cx="9" cy="18" r="1.4"></circle><circle cx="15" cy="18" r="1.4"></circle>` (fill),
  warning `<path d="M12 4l9 16H3z"></path><path d="M12 10v4M12 17v.5"></path>`,
  calendar `<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M4 10h16M9 3v4M15 3v4"></path>`.
- **Accessibility**: real buttons for actions, `aria-label` on icon buttons, `aria-pressed` on
  toggles, `aria-expanded` on menu triggers, labels on every input (wrap in `<label class="fld">`),
  visible focus (kit does it). Colour is never the only signal (dot + word).
- Density: this is a working tool for engineers. Comfortable but not airy: 13.5–14 px body, 12.5 px
  secondary, rows 36–44 px.

## 7. Simulated systems (be truthful)

- Saving: every `C.mutate` shows the save cycle. The Settings sheet (shell) offers simulations:
  go offline, a teammate's edit arriving (the polling message), a 412 conflict, Hub sign-in on/off,
  read-only preview, URL-parameter links. Modules don't simulate the broker themselves; they react
  to state the shell exposes when relevant (e.g. kanban Done-column prefs follow the person only when
  `C.state.sim.hub` is true; otherwise "kept in this browser").
- The analysis portal (Connect data) reads `C.D.analysis` (schema 2 runs) — the KPI module seeds it.
- Roster: `C.D.roster.users` (disabled users excluded from pickers, as today).
- Exports (JSON export, print, copy link): produce the real content and show it in a sheet with a
  copy button, or toast what would be downloaded. Imports: a sheet with a textarea that accepts the
  same JSON and applies the same validation.

## 8. Testing (required)

1. `python3 build.py <app> --out=out/<you>` must build without warnings about your files.
2. `node test/fuzz.js out/<you>/<File>.dc.html 4000` must report **no problems** in your files (the
   report maps lines to source files: `line 812 (mods/kr/slot-krs.html:40)`), and every handler site
   in your partials must be reached (open things in your scenario first if the walk can't reach them).
3. Write `test/sc_<mod>.js` with the driver (`test/dc.js`): click and type like a person, then
   assert the visible result AND the data (`s.c.D…`) AND the numbers against the engine. Cover every
   checklist item you implemented, read-only behaviour, and Sales differences. Run it for every app
   your module is built into. It must pass.
4. The help check must pass: `node test/help.js` (in run_all, so in `python build.py --check`; `--static` for its
   fast part) and `test/sc_help.js` on Main, Sales-A and Mine-A (§10). Every suite run on a board with Help also
   asserts, once, that every button and link it rendered has a key with words.
5. The version rule (§5) is checked on every suite run (December 9): before each render and each event the driver
   compares every document with the last look. A document an app handler or timer changed with no new `D.version`
   fails the run, naming the document and the handler. A test's own direct edit (`kr.progress = 2; s.render()`)
   gets its bump from the driver, as `C.mutate` would give it. `test/memo.js` holds the engine memo to the engine's
   own answers, and `test/sc_memo.js` the pages to the same text with it as without.
6. `node test/run_all.js --rules` (December 22) puts every change the suites make by clicking to the broker's rules, as
   the person who made it, and fails when one would be turned down. Run it when a page lets someone do something new.
7. Every message a change gives that says something was deleted, removed, cleared or unlinked has to offer Undo, and a
   question asked before one has to end with how long there is (December 25): the driver looks at each, one assertion per
   suite run, so a new delete that forgets either fails its own suite. `s.toasts()` gives the messages up now, `s.undo()`
   presses the newest one's Undo. `node test/run_all.js --undo` takes back every one of them on the spot, with nothing
   changed since and with something new beside it, and fails when a document isn't, to the letter, as it was. Run it when
   you add a delete or a drag.

8. Every drawing a page would skip (§4, the page behind) is compared with the one that would still stand (December 27): the
   driver looks at each, one assertion per suite run, "page left alone", and names the view whose words would be old, or that
   would have started a timer or a request. `test/runtime.js` holds the pages' framework to what the template says, and to the
   driver's own reading of it, on every board.

```js
const { Sim, done } = require('./dc');
const s = new Sim(process.argv[2] || 'out/kr/Main.dc.html');
s.click('Key results');                       // exact visible text / aria-label / title / label
s.click('Add key result');
s.type('Statement', 'Hold 2 A/cm² for 100 h'); // inputs by label, aria-label or placeholder
s.click('Save key result');
s.expect('Hold 2 A/cm² for 100 h');           // anywhere on screen
s.eq('KR count', s.c.D.docs['EXEC-DIV-EL'].keyResults.length, 6);
s.click('~Add', { within: 'KR-EL-2026Q4-01-1' });  // ~ = substring; within = ancestor aria-label/title/data-k/id
s.click('key:gates.mark@SG-EL-2026Q4-01-2'); // by help key (§10) and its data-hid; key:kr.row=~Durability adds a text query
s.clean('after adding a KR');                  // no undefined/NaN/objects on screen, no view errors
done();
```
Other driver calls: `s.check(label, true)`, `s.key(q, 'Enter')`, `s.drag(fromQ, toQ)`,
`s.flush()` (runs timers, e.g. the save cycle), `s.has(q)`, `s.all(q)`, `s.vals` (the view model),
`s.text` (all visible text), `s.step(label, fn)` (catches and reports an exception).
Put `data-k="..."` on containers when you need a stable `within` anchor.

## 9. Coverage file and report

`mods/<mod>/COVERAGE.md`: one line per checklist item from your inventory section(s) (Execution, and
Sales where it differs): `- [x] <item> — <where/how in Calm>` or `- [~] … — changed: <why>` or
`- [ ] … — not done: <why>`. Fixed bugs get `— fixed: <what was wrong>`. This file is how Corey's
parity review works, so be exact and honest.

Final report (your last message): what you built (files), checklist counts (done / changed / not
done), test results (scenario pass count, fuzz summary), anything you need from the kit/shell/another
module, and known gaps. No narration of your process.

## 10. Help

Every `<button>` and `<a>` carries `data-help="<key>"`, its key starting with your folder's name (`gates.mark`), or `ui.`
for the shared Close, Cancel and Back (and Done, Save, Dismiss, More actions, Move up and Move down). A backdrop behind
a menu or panel carries `data-help="none"`. Its words go in your folder's `help.js`:
- `label`;
- `does`: what it does and what happens next, in one or two sentences, in §6's copy rules;
- `who`, when not everyone signed in can use it;
- `off`, when it can be disabled (or `data-off` with the reason);
- a line per app that says it differently (`sales:`).

No `title` on a keyed button: the card is its tooltip, and information a title carried goes in `data-note`. A new task
people do on purpose gets a guide step or a capability line; a changed one updates them. A new page or tab gets its
This page entry and at least one guide (the Usage page none). In an app with a practice copy, a new task gets an
exercise too, or says in its patch why not.

Every patch that changes a page adds a note at the top of `calm/RELEASES.md`: the date and title, the apps, the buttons
to show, and what you can do now. Use `quiet: yes` for a fix nobody needs to read about. A Usage page change gets a note
naming only usage, and nothing outside `apps/usage` names the Usage page or counting.

Before delivering: `python build.py --help-reviewed` (naming any folder whose code changed but whose words didn't need
to), `python build.py --release`, then `python build.py --check`.

```js
HELP.words({
  'gates.mark': {
    label: 'Mark complete',
    does: 'Record that this gate passed, with the date and why. A gate whose targets are all met passes on its own, so this is for passing it by hand.',
    who: 'edit',
    off: 'Read-only view: open the app without ?readonly to mark gates.',
    page: 'gates', group: 'A gate',
    find: 'pass a gate, complete a gate, pass it by hand'
  }
});
```

- **Fields:** `label`; `does` (320 characters at most); `who`: `all`, `edit`, `owner`, `okr`, `lead`, `admin` or a
  sentence; `off`; `page`, a page or a list of them; `group`, one for all its pages or one per page; `find`, more words
  search should match; `open`, a key to click first so Show me can point at it (a menu's item: the menu); `where`, said
  when Show me can't point at it (a sheet that needs a row). A word may name no page: it is on no This page.
- **App lines:** `sales:`, `mine:`, `orders:`, `plan:` hold the fields that app says differently. `{ page: [] }` there
  keeps the word off that app's This page (a button that app doesn't show).
- **Keys from the view model** (`data-help="{{t.help}}"`) are written out in the JS, never built from the label: a
  string in a `help:` field, or in a field named `…Help:` (`nameHelp: 'kpi.override'`), or a value of a table named
  `…_HKEYS` (`SHELL_TAB_HKEYS`). The check reads the JS that way to know which keys it names.
- **`data-hid="{{id}}"`** on a button that acts on one item, so Show me, Do it now and guides point at that row's.
- **Every app has Help on** (`"help": true` in each `app.json`, all seven since patch 2). A new app keys and words every
  button before it turns Help on; its switch goes in its Settings (the `help-appearance` slot). The check takes an
  app's pages from the usage engine's tabs (`USG.TABS`); an app whose pages aren't its tabs lists them in
  `HELP_PAGES` (test/help.js: Orders, whose Settings is a sheet and which has a page for orders with no type, and the
  Usage page).
- **Guides:** `steps: [{ say, key, done, open, lock }]`. `done` is a rule: `tab:<page>`, `open:<sheet kind>`,
  `saved:<sheet kind>`, `saved` (any save), `seen:<key>` (that button on screen), each with `@<id>` for one item's.
  `who` on a guide shows it only to those who can (Planning's four that change the plan are for the CTO and CEO;
  its three that only look are everyone's). A step's `lock` holds what it says instead when the item is locked (plan
  lock: the change goes in as a revision); the help module asks the plan lock about the objective in view, or the
  app's `APP_HELP_LOCKED(C)` when its shell defines one (Planning's: the objective under the Gantt's open popover).
- **Practice copies** (patch 2): `standalone.py --practice` (and the root `build.py`) builds the six apps on the sample
  data into `practice/` beside the live pages. A banner says it's practice, with Practice as… (the sample person, from
  your Hub role) and a link back; an exercise card lists what to try; Settings › Start over restores the sample and
  the exercises; `?guide=<id>` starts a guide. No broker, no usage counts, no token, and storage prefixed
  `calm-practice:`. The Usage page has none. Help › Guides links each live app's practice copy, and each guide has
  Practice this. `<!--@if practice-->` keeps markup to the practice copies; `PRACTICE` is true in their JS (a module's
  practice-only sample, like the Short-stack build board, checks it).
- **Exercises:** `HELP.exercise(id, { text, key, done, apps, open, who })`, in the app's `help.js`. `done` uses only the
  guide rules above. A bare `saved` is for a change saved in place: it ticks when a save follows a press of the
  exercise's `key` button (or its `open` one). `who` as on a guide. Every exercise is done end to end by real clicks
  in test/practice.js.
- **Help writes nothing but this browser's storage** (`rd_help_cards`, `rd_item_cards`, `rd_help_seen`,
  `rd_help_guide`, and on a practice copy `rd_help_practice`, the exercises done; LIVE.md): no save, no `/prefs`. A
  guide's steps are the person's own clicks and saves.
- **Item cards** (December 9; `kit/items.js`, claude/item-hover-cards.md, decisions H-1 to H-8): the element a click
  acts on for an item (an objective's row, a key result, a KPI's name and value, a gate, a tile, a risk, an order, a
  milestone, a specification…) carries `data-item="<kind>:<id>"` beside its `data-help`. Resting on it shows the item
  card instead of the help card: its first line is what a click does there, from its key's `act` words (`act:
  'Click to open'`, and `drag: 'drag to move'` where it drags), then a summary. A kind is registered once, by the
  module that owns it: `ITEMS.kind('tile', { label, build(C, id, at) })`; `build` returns `{ code, name, sub, av,
  act, drag, kindLabel, parts }` from `ITEMS.part` (status, score, value, bar, rows, gates, steps, facts, quote,
  att), in the words its page already uses, and reads through `ITEMS.octx(C, objId)` so an item reads the same in
  every app (H-1). A key result's status follows the page (`at.key`): by pace on Key results, by score elsewhere
  (H-6). `data-item-first="1"` draws the first line only, for an item already drawn as its summary or a heading
  (H-5; a kind with no `build`). `data-item-at="<key>"` names the words where a site has no `data-help` (a tile's
  body); `data-item-act` the first line where the site knows it best (the Overview's rows); `data-item-kind` the
  kind's name on a first-line site; `data-item-drag="false"` drops the drag words; `data-item-side` on a sidebar
  puts the card beside it. A value filled in by the view model (`data-item="{{r.item}}"`, empty for none) is checked
  where it renders: test/dc.js builds every item rendered once a board, and the help check wants `act` words on
  every item site's key. No item card inside a sheet, a dialog or a menu, while a menu is open, a drag or a touch;
  its own switch, Settings › Appearance › Show a summary when resting on an item, and Stop showing summaries in the
  card (H-7).

# Help: coverage (patches 1 and 2)

Patch 2 (December 9) is at the end: Help in Planning, Orders, Product spec and the Usage page, and the practice copies.

Built December 8 from claude/help-rollout-plan.md (patch 1) and the build guide, with Corey's decisions HT-1 to HT-9
(12:16, with a turn-off in the card itself) and R-1 to R-5 (15:04, 15:15), and the boards on the canvas "R&D suite:
help, tooltips and tutorials": T3, T3 turning it off, H1, H2, W2, W3 (the guide card only), C1, C2 and F (its sample
keys by the prefix rule: `gate.mark` is `gates.mark`). C3, H3, W1 and the practice pages are not in this patch.

Files: `kit/help.js` (the engine, `HELP`, no DOM: words with each app's lines, pages, guides and their done rules,
capabilities, notes and which are unseen, search scoring, card placement, storage that does nothing when the browser
blocks it); `mods/help` (`mod.js`: the root handlers, the card, Show me's ring, the Help sheet, guides, the banner, the
search providers and the Settings switch; slots help-top, help-banner, help-overlay, help-sheets and help-appearance;
`mod.css`; `help.js`: its own words and the shared `ui.*` words); a `help.js` beside each shell and module of Execution,
Sales and My Projects (`apps/exec`, `apps/mine`, and kpi, pull, kr, gates, kb, ord, fmea, raid, step, etb, initm, review,
okrl, xokr and plk); `calm/RELEASES.md`; `calm/help/reviewed.json` and `released.json` (the stamps); `calm/help/keys.py`
and `keys_table.py` (the keys put into the templates, kept and re-runnable); `calm/build.py` (inlines the engine, the
words in manifest order and the app's notes as `HELP_NOTES`; `"help": true` in `app.json` sets `HELP_ON`: exec, sales
and mine) and the root `build.py` (`--help-reviewed [folders]`, `--release`); `kit/core.js` (`HELP.saw` on a sheet
opened and a change saved, `HELP.mount`); `apps/usage/engine.js` (`help.main` counted like any sheet).

Tests: `test/help.js` (the engine, 104 mutants of `kit/help.js` all caught; the check over every board and its sources;
a fixture for each refusal; RELEASES.md and the stamps); `test/sc_help.js` on Main, Sales-A and Mine-A (cards, Help,
Show me for every word with a page, every guide end to end by real clicks, What's new across a reload, capabilities by
person, search and Do it now, read-only and direct-link views) and on Orders-A (an app without Help yet); `test/dc.js`
(queries by key, and one assertion per suite run that every button and link rendered has a key with words);
`test/sc_exec_live.js` and `test/sc_mine_live.js` (help writes nothing: no PUT, no `/prefs`); the live section "Help:" in
`test/live/e2e.js` (a real hover in Chromium, Stop and a reload, Settings, ? on the tab, a guide posting a reading on the
broker, What's new after a reload, Do it now from search); `test/browser_walk.js` (its walks rest the pointer and see
cards); `test/audit_a3.js` (icon-only buttons: aria-label and a key).

Legend: `[x]` done, `[~]` changed (why), `[ ]` not done (why).

## The card (T3, HT-1)
- [x] Every button and link in Execution, Sales and My Projects has a key with words: 756 template sites keyed by `help/keys.py` (none left; 728 before the experiment sheet and writer of December 9), plus the keys the view model writes out (`help:`, `…Help:`, `*_HKEYS`). Backdrops (Close menu, Close panel) carry `none` and show nothing.
- [x] A card 0.48 s after the pointer rests on a button, 0.09 s from one button to the next, gone 0.18 s after it leaves; by keyboard focus (focus-visible) after 0.35 s; Escape closes it. Placed below the button, or above it when there's no room, and beside an open menu for its items; always inside the window; in sheets too.
- [x] Its label and what it does; who can use it when that's narrower than anyone signed in; why it's off on a disabled button (its `off` words, or `data-off` where the reason varies); what a title used to add (`data-note`); New for 21 days from the note that shows it.
- [x] More in Help (Help for <page> when the button's page is the one you're on) and Stop describing buttons.
- [x] Direct-link views (`?objective=…&view=…`) get cards but no ?.
- [x] (Patch 2: every app has Help now.) An app without Help yet (Orders and Planning in this patch): the shared modules' buttons (orders, plan lock, layered OKRs) get their cards, with no More in Help, and Stop's note says the switch is in Execution, Sales or My Projects (changed: the T3 wording names a switch those apps don't have until patch 2). Their own buttons keep today's titles.

## Turning it off (T3 turning it off, HT-2, R-1)
- [x] Settings › Appearance, under the theme: "Describe buttons on hover", on by default, with the board's hint.
- [x] In the card: Stop describing buttons, then "Buttons won't describe themselves in this browser. Settings › Appearance turns it back on." with Undo; off once the pointer leaves.
- [x] One value, `rd_help_cards` (`off`; absent means on), in this browser like the theme, for every app page here. Nothing goes to the broker.
- [x] While off, icon-only buttons show their name after 0.7 s; buttons with words show nothing. Help's This page says "Button descriptions are off in this browser", with Turn on.

## ? and the Help sheet (H1, HT-6)
- [x] ? beside Settings, with a dot while the app has a note you haven't read.
- [x] The wide sheet `help.main`: search at the top; This page, Guides, What's new and What you can do.
- [x] This page opens on the page you're on (`APP_USAGE_TAB`): what the page is for, its buttons in groups with their words and Show me, and its guides. Every tab of Execution and Sales, and My Projects' three pages, has one.
- [x] Show me closes the sheet, goes to the button's page, opens what has to be open first (`open:`), scrolls the first usable such button into view and rings it for 3.6 s. A button that shows only once something is chosen says where to find it (`where:`).
- [x] Search in the sheet finds buttons by name, words and the phrases people use (`find:`), guides, capabilities and notes; whole words, so Mark complete ranks above Passed for "pass a gate" (H2's order).

## Answers in search (H2, R-3; Execution and Sales)
- [x] The top bar's search gains Help (the matching guide first, then up to three buttons) and Do it now: Mark <gate> complete, Post a reading for <KPI>, Add a key result to <objective>, Link to this view, each clicking the real button so rights and disabled states hold; a disabled one shows its card instead.
- [x] Placeholder: "Search, or ask how to do something".

## Guides (W2, HT-7)
- [x] Execution (eleven): Post a KPI reading, Pass a stage-gate, Revise the plan, Add a target to a gate, Add a key result, See what needs attention, Share a view of this objective, Move a tile to its next stage, Answer an order’s technical agreement, Log an issue in the RAID log, Conclude the current step. Sales (ten): the same where Sales has the buttons, with Build a revised plan for Revise the plan, and Add an order on its Orders tab. My Projects: Post a KPI reading, on each of its three pages.
- [x] The guide card docks bottom right (bottom left while a sheet is open), points at each step's button and rings it, and ticks the step when it happens (`tab:`, `open:`, `saved:`, `saved`, `seen:` with `@id`). Its first card says it works on your real data.
- [x] A step whose button is locked or off says why (a locked plan: Revise plan, Build revised plan, Revise OKR).
- [x] A guide in progress is kept in this browser for a day (`rd_help_guide`), and carries on after a reload.
- [x] Practice this and Practice copy (W3's practice pages): patch 2, below.

## What's new (C2, HT-5)
- [x] This app's notes from `calm/RELEASES.md`, newest first; the dot and a one-time banner ("Updated <date>: <title>. N changes since your last visit.") with See what's new and Dismiss.
- [x] Seen notes kept by note in this browser (`rd_help_seen`), so a note read in Execution isn't new again in Sales; on a first visit only the newest counts. Quiet notes are listed and light nothing.
- [x] RELEASES.md: the Help note on top, Product KPIs reading objective KPIs, the KPI chain score fix, plan lock, and the mock's eight notes back to November 24.

## Capabilities (C1, HT-8)
- [x] What each app can do, by area, with who can, since when (New for 21 days) and Show me; Everything or What I can do, with counts by who is signed in. Execution 38 in eight areas, Sales 34 in seven, My Projects 5.
- [ ] The role table (C3) — not done: later (HT-8).

## Keys, words and the check (F, HT-3, HT-4)
- [x] Keys start with their folder's name, or `ui.` for the shared buttons; words in each folder's `help.js` (label, does of 320 characters at most, who, off, page, group, find, open, where), with `sales:` and `mine:` lines where the app says it differently, and `orders:` where the Orders app does (Save order: an order there may be for no objective yet).
- [x] Titles are off keyed buttons: an icon-only one keeps or takes its `aria-label`; one that said more became `data-note`; those that only repeated the action or an open or closed state went.
- [x] `test/help.js`: keys and words on every board and its sources (file:line from the build's markers), every key starting with its folder, no words for a key nothing names, guides' steps in every app they name, sheet kinds the usage engine knows, This page and a guide for every page, capabilities' keys, RELEASES.md well formed, the review and release stamps; apps without Help yet are checked leniently (an unkeyed button passes; a keyed one needs words). The build notes a button without a key, as it does an unused slot.
- [x] `test/help.js` also runs `fuzz.js` (4,000 steps) on each board with help: no problems, and every button and link the walk renders has a key with words. `--static` leaves the walks out; `ops/hooks/pre-commit` runs that (`git config core.hooksPath ops/hooks` turns it on).

## Not in patch 1
- [x] Planning, Orders, Product spec and the Usage page's own buttons, pages, guides and capabilities, and the switch in their Settings: patch 2, below.
- [x] The practice pages (W3, `standalone.py --practice`): patch 2, below.
- [ ] The help site (H3), the first-visit tour (W1), hover on phones, a setting that follows a person across browsers, counting guide use — out of scope.

## Patch 2 (December 9): the other four apps, and the practice copies

Built from claude/help-rollout-plan.md (patch 2), the build guide and the boards W3 (the practice page, its banner and
exercise card), H1 and C1. Files: a `help.js` beside Planning, Orders, Product spec and the Usage page (`apps/plan`,
`apps/orders`, `apps/spec`, `apps/usage`) and their modules (pov, pst, ped, pgt, pms, ptg, sspec, scomp, ssub, ssrc;
plk's Plan locks panel; ord's Orders lines); `kit/help.js` (exercises, Practice as, the practice links, `?guide=`, the
exercises done); `mods/help` (who may see a guide or exercise, the practice banner and card, Start over, the pressed
rule); `standalone.py --practice` and the root `build.py` (`practice/`); `mods/ord/seed.js` and `mods/kb/seed.js` (two
practice-only samples); `apps/plan/shell.js` (`APP_HELP_LOCKED`).

Tests: `test/help.js` (173 engine assertions; 131 mutants of `kit/help.js`, all caught; the check over all seven
boards); `test/sc_help.js` on all seven boards (Plan-A 185, Orders-A 223, Spec-A 110, Usage-A 107 beside Main, Sales-A
and Mine-A); `test/practice.js` (new, 188: builds the six copies and does every exercise end to end by real clicks);
the live suites of Planning, Orders, Product spec and the Usage page (help writes nothing; Guides links the practice
copy); `test/live/e2e.js` "Help in Planning, Orders, Product spec and the Usage page" and "Practice copies".

### Help in the four apps
- [x] Keys: every button and link in Planning, Orders, Product spec and the Usage page, 477 template sites by `help/keys.py` (1,208 across the 31 keyed folders, none left), and the keys their JS writes out (`OA_NAV_HKEYS`, `OA_ACT_HKEYS`, `PGT_POP_HKEYS`, `help:` fields). Titles came off; a title that said more is `data-note`. Backdrops are `none`.
- [x] Words for every key, with an `orders:` or `plan:` line where the app says it differently: Planning 221, Orders 230, Product spec 155, the Usage page 46 (the words table).
- [x] The switch in each app's Settings (Appearance), and ? on the top bar.
- [x] This page for every page: Planning's four; Orders' Overview, Ordered and shipped, Ship Out Samples, the six type pages (sharing Membrane's layout) and No type yet; Product spec's Products and models; the Usage page's four.
- [x] Guides: Orders five (Find what’s late or due soon, Record a shipment, Change a line in place, Add an order from Add a <type> order, Add an order); Planning seven, the four that change the plan for the CTO and CEO and the three that only look for everyone (R-5); Product spec one (Add a specification to a model). Move planned dates on a locked objective says its bar doesn't drag and points at Edit objective, where the change saves, with a reason, as the plan's next version.
- [x] Capabilities: Planning 19 in five areas, Orders 11 in four, Product spec 12 in four.
- [x] Execution's Experiments page has a second guide (December 9, after patch 2): Add an experiment with key reads and possible results. Its steps tick as the new experiment opens, takes its first key read and takes its first result; the fields in between save as they're left, so the last step says what to fill in for each result.
- [x] The Usage page: cards, ?, This page and What's new from the notes that name only usage; no guides, practice copy or capabilities, and nothing outside `apps/usage` names it.
- [~] Product spec's three exercises stand in for the draft's: Add a specification (no Add a model button exists), a spec value through the metric's target sheet, and a reorder by Move up.
- [~] My Projects' exercises: a % progress (the milestone step is the same button) and Show only what needs a check-in (opening an objective in Execution leaves the copy).

### The practice copies (W3)
- [x] `standalone.py --practice`, and the root `build.py`, build the six apps on the sample data into `practice/`; no broker, no usage counts, no token, and the runtime's storage prefixed `calm-practice:`.
- [x] The banner: Practice copy of <app>, Practice as… (the sample person from your Hub role: the CTO and CEO as Corey, a lead as Toru, Sam in Sales and Orders, the rest as Maya), Start over and Open the real <app>.
- [x] The exercise card: each app's exercises, ticking themselves by the guide rules (`tab:`, `open:`, `saved:`, `saved`, `seen:`, with `@id`); a bare `saved` ticks when a save follows a press of the exercise's button (the pressed rule). Folded or not; kept in `rd_help_practice`. It gives way to a running guide.
- [x] Exercises: Execution's nine from W3; Sales four, Planning six, Orders five, Product spec three, My Projects three, each shown only to those who can (`who`).
- [x] Start over (banner and Settings): the sample data back, the view reset, and every exercise to do again.
- [x] Help › Guides links the practice copy, each guide has Practice this, and `?guide=<id>` starts it there.
- [x] Practice-only samples: the Short-stack build board (W3's tile exercise) and PO-1038 built and shipped (Sales' Record a delivery). The live pages' sample is unchanged.
- [x] In Chromium: each copy makes no request beyond the page and its fonts (no broker, no `/usage`), keeps its storage under `calm-practice:`, and links back.


## Item cards (December 9; claude/item-hover-cards.md, the canvas "R&D suite: hover cards for items")
Decisions H-1 to H-8, all as drawn (10:30). Files: `kit/items.js` (`ITEMS`: the registry, the parts, the shape the
template draws, the height estimate, `octx` for an objective in any app, the objective's and the stage-gate's cards,
a KPI's value and target, the RAID log's count); `mods/help` (the hover, focus and key handling, `itemVM`, placement,
Stop and Undo, the switch, the card's template and styles, `.itc*`); a builder in each module that owns a kind (kr,
mstep; kpi; tile; risk, evx; asm, iss, dep; exp, tree; kread; order; Planning's ms, init, div, unit, model, prod;
Product spec's model, prod, spec, subspec, comp, metric, pkpi; ws, lane, board and group draw their first line
only; a tentative goal on Planning's Overview shows its own initiative's, objective's or milestone's card).

- [x] H-1: every kind in all six apps, the canvas' table row by row: 30 kinds in all (Execution 18, Sales 15, My Projects 16, Planning 8, Orders 4, Product spec 9), on template sites Execution 57 (33 keys), Sales 44 (25), My Projects 9 (6), Planning 16 (9), Orders 6 (3), Product spec 11 (9), each key with `act` words.
- [x] H-2: the first line says what a click does there ("Click to open", "Click to show its KPIs", "Click for details", "Click to see its lineage", "Click to open in Execution, in a new tab", "Click to switch to it", "Click to fold it", "Click to edit it"…), with drag words where the item drags (a tile, a Gantt bar for those who can move it, a logic-tree node); by keyboard, Enter.
- [x] H-3: a key result on Key results: "Click to show its KPIs" (its steps, progress or sub-key results by type; "Click to fold it" when open).
- [x] H-4: a value you click to post shows the item's card under "Click to post a reading" (a statistical KPI: "Click to see its readings and add one"; a % key result "Click to type a new %"; a step "Click to type its %"; a key read by its kind).
- [x] H-5: Planning's Overview tiles and division cards, a workstream's name on Stage-gates, the Overview's workstream and swimlane headings ("Click to fold it", "Click to unfold it" when folded), a board in the Kanban switcher ("Click to switch to it") and My Projects' group headings: the first line only.
- [x] H-6: a key result's status by pace on Key results, by score on the Overview and in My Projects.
- [x] H-7: Settings › Appearance › Show a summary when resting on an item (`rd_item_cards`), and Stop showing summaries with Undo; with them off an item that is a button shows its help card.
- [x] H-8: the full card, 336 px wide, up to five rows listed.
- [x] Not inside a sheet, a dialog or a menu, nor while a menu is open, a drag or a touch; placed below or above, beside a sidebar, under the pointer on an item wider than 360 px.
- [~] The objective's attention line: the schedule alarm, else the RAID log's count, else a medium or high risk. The Sales mockup showed BD01's high risk; it now shows its RAID log count, as the Execution one did.
- [~] Planning's own cards (milestone, initiative, division, unit, model, product) use commas where the mockups had middle dots, and a milestone's code where they had a diamond: Planning's design audit forbids both (test/audit_a3.js).
- [~] The board shown in the Kanban switcher keeps its help card (a click there does nothing); "No workstream" and "No swimlane" are not items.
- [~] A tentative goal (in the table, not drawn): its own initiative's, objective's or milestone's card, which marks it Tentative, under "Click to edit it", for the CTO and CEO; a viewer's click edits nothing, so a viewer gets its help card.
- [x] Tests: `test/sc_help.js` (the card by pointer and keyboard, Stop and Undo, the switch across a reload, not in menus, drags or touches, every item on each page draws its card, a key result's status by page, values to post, a heading's first line, a tile, the Overview's workstream and swimlane headings, a board to switch to, a tentative goal, Planning's tile and a wide Gantt bar); `test/sc_items.js` (each kind's card on the sample in every app, against the engine where a number comes from it); `test/dc.js` (every item rendered on any suite names a kind its app has, has `act` words and draws its card, once a board); `test/fuzz.js` and `test/help.js` (the walk counts item sites; the check wants `act` on every item site's key); `test/live/e2e.js` (a real hover in each app, Stop, the switch).

# Layered OKRs: coverage

Built December 7 from the canvas "Planning & Execution: layered OKRs" (eight boards) and Corey's decisions 1 to 11
and D-12 to D-16. Corey: "Let's build it".

Files: the engine's "layered OKRs" block in `rdcore.js` (copied to `broker/rdcore.js` by the root build, so the Hub
scores the layers); `kit/okr.js` (OKRL: what counts toward a key result, the rules of a link; every app);
`mods/okrl` (the link sheet, `okrl.link`: Planning, Execution, Sales); `mods/plyr` (Planning: Structure's nesting,
row menu, the editor's Above it); `mods/xokr` (Execution and Sales: the strip under the score, the Key results
tab's shares, Settings). Hooks in `mods/pst`, `mods/ped`, `mods/kr`, `mods/kpi`, `mods/review`, `apps/mine`,
`kit/repair.js`, `kit/merge.js`. Tests: `test/okr_layers.js` (the engine, 25 mutants), `test/sc_okr.js` (Plan-A,
Main, Sales-A, Mine-A; every handler site in okrl, xokr and the editor's Above it), `test/merge.js` (merge and
repair), the live section "Layered OKRs" in `test/live/e2e.js`.

Legend: `[x]` done, `[~]` changed (why), `[ ]` not done (why).

## The data
- [x] `objective.parent = { objectiveId }` (under it, not linked yet), `{ objectiveId, direct: krId }` or `{ objectiveId, feeds: [{ kpiId, krId }] }`, saved on the objective in the plan (decision 11).
- [x] `portfolio.okrLinks = { owners, by, at }`: the CTO and CEO's setting, off by default (decision 7: one for Execution and Sales).
- [x] One objective above at most, any depth, never under itself or one below it (`RD.okrWouldLoop`; loops aren't offered).

## Scores (`RD.okrKrParts`, `RD.keyResultScore`)
- [x] Directly: the key result takes the objective's score alone; its own measure is set aside and shown as such (D-16). Nothing else counts toward a key result measured directly.
- [x] Through KPIs: each KPI's own score (D-12: the child's other key results don't feed up), weighted by its target, a plain relative number (decision 1); a pass/fail KPI weighs 1 (D-13), and so does a range, a zero or no number target.
- [x] The key result's own measure is one more share (decision 2), as big as an average feeding KPI, once it has a measure of its own (D-15).
- [x] A share with no score counts 0 once another has one; none scored: no score (decision 3).
- [x] Tentative and dropped objectives count nowhere; only an objective's own KPIs feed; a link must name a key result of the objective it sits under.
- [x] The objectives under are scored on every document the page loaded (the pull source), whatever their division (decision 4).
- [x] Division, unit and company rollups unchanged: an objective under another counts on its own and through its parent (decision 5).
- [x] A loop stored anyway (two saves at once) scores finitely; `REPAIR.portfolio` breaks it on load.

## Planning
- [x] Structure nests each objective under its parent at any depth, KR1's links before KR2's, direct before feeds, the bigger weight first, not linked yet last; tags "Direct: KR1", "<KPI> feeds KR2, 44%", "Not linked yet", "N objectives under it"; its own initiative and division where they differ (decision 6: no new view).
- [x] Its own initiative lists it dimmed, "Sits under “…”", with a menu of its own (one menu open at a time).
- [x] Row menu: Add objective under this one; Put it under another objective… / Link to the objective above… / Change link…; Unlink from the key results above; Move to the top level.
- [x] The editor's Above it: Under objective; Not linked yet, Directly (one key result) or Through its KPIs (Choose KPIs… opens the link sheet over the editor; Back keeps the editor in step). A new objective has no KPIs yet. An edit that doesn't touch Above it leaves the link as it is.
- [x] Deleting an objective moves the ones under it to the top level; the confirm (and a cascade's) says so.
- [x] Read-only for everyone but the CTO and CEO.
- [x] The Gantt (December 7, 17:30): objectives drawn under their objective above at any depth, a dimmed row where each is listed itself, Collapse to Objectives keeping every layer in view with the work folded, Add objective under this one on every objective row; see `mods/pgt/COVERAGE.md`.

## The link sheet (Planning, Execution, Sales)
- [x] Under objective (loops never offered), how it counts, the key results a direct link can't take (and why), a key result per KPI (one measured directly isn't offered), the shares each key result would have, a warning when KPIs in different units feed one (D-14), What changes (each key result and the objective above, now and then; not linked yet; top level again; tentative).
- [x] A draft gone stale can't save what the rules forbid (the error says why); links to a KPI or key result that is gone are left out of the draft.
- [~] A lower-is-better KPI reads "1.467 µm, at most 1.5 µm" (the boards only showed higher-is-better ones, "6 of 10 parts").

## Execution and Sales
- [x] Under the score: Above it (the objective, a button here or a link to the other app, and how it counts with weight and share), Change link… for those who may, else a note; Under it (what counts toward each key result, how many aren't linked, See key results).
- [x] Key results tab: every share of a key result with something linked (its own measure, the direct objective, each feeding KPI with its reading, weight, owner and division), the own measure set aside under a direct link; a key result whose KPI feeds one above says so; objectives under it not linked yet are listed.
- [x] Who may change a link: the CTO and CEO always; with the setting on, the objective's owners and its division's lead (decisions 8 and 9); never read-only, never a tentative or dropped objective.
- [x] Settings: "Layered objectives", the CTO and CEO's only, read-only for others, last changed by; its hint names Put it under another objective….
- [x] Deleting a key result or a KPI that a link names drops the link; the objectives stay under (decision 10); the confirm says so.
- [x] A top-level objective: "None: a top-level objective." and Put it under another objective…, for those who may (December 7, Corey: "add a 'Put it under another objective…' button for those allowed to link. This is the button that the CTO/CEO setting enables/disables"). The CTO and CEO always; owners and the division lead only while the setting is on; nobody else sees it. Not on the boards. Keep it at the top level saves nothing; an objective above that was deleted meanwhile reads as none.

## Elsewhere
- [x] The Overview's review note and My Projects' caption say what counts toward a key result.
- [x] My Projects never writes the plan: deleting there leaves a link the engine ignores.
- [x] Merge: an objective's link and the setting change as one value (both sides changed: this page's, whole).
- [x] Repair: a parent that is missing, itself, not a record, or part of a loop is dropped on load.

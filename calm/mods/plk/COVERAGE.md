# The plan lock: coverage

Built December 8 from the canvas "Execution & Planning: plan lock" (17 boards and Main) and Corey's decisions L-1 to L-8
(11:13), the orders exception (11:21) and N-1 to N-7 (11:47), and the one rule the boards chose (a change to the days
applies from the next quarter). Corey: "Let's build". Then (14:50): "deleting a locked objective is allowed and
recorded as a version".

Files: `mods/plk` (the rules, the head's chip and menu, the tabs' notes, Revise OKR, Plan history and compare, the lock
sheet, Planning's Settings and Overview panel, and what a locked objective's delete records); the engine's plan snapshot
(key results and the objective's own fields, an order's gates) and `planRevision` (stage-gate versions only move the
schedule) in `rdcore.js`, copied to `broker/rdcore.js` by the root build; hooks in `mods/kr`, `mods/kpi`, `mods/gates`,
`mods/ped` (Edit objective, and the delete sheet), `mods/pgt`, `mods/ord`; Planning's live plan (`apps/plan/shell.js`:
writable and `merges` division documents), `kit/net.js` (`merges`), `kit/merge.js` (`versionsAfter`);
`apps/usage/engine.js` (the module, its sheets, the release); `test/dc.js` (`s.ns.PLK`). Tests: `test/sc_plk.js` (the
rules, then Main, Sales-A, Plan-A, Mine-A and Orders-A; every handler site of the module fired on Main and Plan-A),
`test/sc_kr.js` (a locked tab, and its fuzz), `test/plan_versions.js` (the snapshot and the schedule, with engine
mutants), `test/merge.js` (division documents, renumbering), `test/sc_plan_live.js` and `test/sc_exec_live.js` (what the
live pages write), the live section "Plan lock" in `test/live/e2e.js`, and the mutants in the build notes.

Legend: `[x]` done, `[~]` changed (why), `[ ]` not done (why).

## The data
- [x] `portfolio.planLock = { on, days, since, kept, by, at }`: off when absent (the sample, and the live plan until the CTO or CEO turns it on); `since`, the day it was last turned on; `kept`, the lock date a quarter under way kept when the days changed.
- [x] `portfolio.planLockLog`: locks and unlocks by hand, `{ id, objectiveId, act, day, by, reason }`; a lock by hand holds within its quarter. `act: 'deleted'` (with `statement` and `doc`, its division's document): a locked objective deleted in Planning; a lock's state reads locks and unlocks only.
- [x] `planVersions[].kind`: `lock`, `okr`, `gates`, `replan`, `objective`, `orders`, `deleted`; none for versions from before the lock (v1, the plan as first committed, and stage-gate revisions). `committedBy` on every version the lock writes.
- [x] The snapshot records key results (statement, kind, their KPIs' own fields and whether linked, steps with due, weight and order) and the objective's statement, quarter, planned dates and owners; gates and workstreams an order made carry it.

## When a plan locks (L-3, L-5, N-1, N-2, N-3, N-6)
- [x] One date per quarter, N days after it starts (7, 10, 14, 21 or 30; 14 by default), the same for every objective.
- [x] One that starts after its quarter's date locks N days after it starts (N-1).
- [x] One that runs into a new quarter re-opens when it starts and locks again on its date; what changed while re-opened is one Locked version, which says so and compares with the version before (View and Compare) (L-3, N-3).
- [x] Turned on after a date: running objectives lock that day ("Locked Dec 8, when plan locks were turned on"), with their plan as it stands (L-5). One that ended before doesn't lock.
- [~] The days changed mid-quarter: the quarter under way keeps its date, later ones take the new one (the rule the boards chose; Corey didn't object).
- [x] The CTO and CEO lock one now (Lock now…, optional reason), or every open objective of the quarter (Lock Q4 2026 now…, from the Overview).
- [x] An unlock (the CTO and CEO, a reason required) lasts until Lock again or the quarter's lock date if it was still ahead, whichever comes first; the changes since are one Re-planned version, with the unlock's reason (N-6).
- [x] Tentative goals don't lock until committed.
- [~] Plan locks turned off: plans stop locking by date and the ones locked stay locked (as the board's message said): each time lock in force is kept as a lock of its own, from its day.
- [x] A lock by date isn't written the day it happens: its Locked version is written with the first change after it (a revision, an unlock, orders, Edit objective), dated the lock's day; until then the head, Plan history, Revise OKR and Edit objective show it as if written ("recorded with its next change").

## What a lock covers (L-1, L-2, L-6, L-7, L-8, N-4, N-5, N-7)
- [x] Key results: no Add key result, no Edit, Duplicate or Delete, no Add KPI or Link a metric, no Edit KPI, Edit override, Unlink or Delete KPI, no Add steps; a KPI's name no longer opens its editor. Progress, readings, steps done and Connect data stay. Revise OKR, by its owners, its division's lead, the CTO and the CEO (L-1).
- [x] Stage-gates: no Add gate or workstream, no gate Duplicate or Delete, no renaming, chaining or reordering workstreams, no targets added; Mark complete, a passed date, status, readings and Connect data stay. Revise plan (Execution and, since December 21, Sales: targets, predecessors, intention and gate ID in its draft) and Build revised plan (Sales) need a reason and record a Stage-gates version.
- [~] The gate sheet on a locked objective: its name, intention, id, workstream, planned date, targets, predecessors and commitment are read-only; its passed date and status save (the boards didn't show the sheet).
- [x] The objective: a change to its statement, quarter, planned dates or owners in Edit objective needs a reason and records an Objective version; it says what it records and, when the dates take it into a new quarter, when it re-opens and locks again (L-8, N-4). Other fields save as before.
- [x] The Gantt: a locked objective's bar doesn't drag and has no Week earlier or later; its details say why (N-5).
- [x] Orders: what they add or move in a locked plan goes ahead (Track it now, the tracking rule, dates following orders, steps from orders) and is recorded as a From orders version naming the orders and what changed ("PO-1038 (Ridgeline Power): 1 workstream added, 3 gates added, with 2 targets"), written by whoever's change it followed; the Locked version first, if not yet written (N-7). In Execution, My Projects and the Orders app.
- [x] Layered-OKR links stay open (L-7). Scores use the revised targets (L-6): revisions change the plan itself.
- [x] No approval: every revision is listed in Planning's Overview with its kind, who, when, why and what changed (L-2).
- [x] Deleting (Corey, December 8, 14:50: "deleting a locked objective is allowed and recorded as a version"): a locked objective deletes in Planning from the delete sheet (its lock note, "Why it's deleted", required) instead of the plain confirm; its plan as it stood is a Deleted version in its division's document (the Locked version first, if not written yet), the log keeps a `deleted` record naming it, and Plan locks on the Overview lists it with what it took ("2 key results", "5 stage-gates"), from the log alone once its division's document is gone too. An initiative's or a division's Delete … and N items asks once and records each locked objective; Delete … only keeps them and asks nothing. One locked while its plain confirm was open asks why before it goes.
- [~] Deleting one unlocked for re-planning is recorded too (its unlock has no Lock again to come); one not locked yet, or re-opened for a new quarter (its plan open until that quarter's lock date), deletes as before.
- [~] An editor opened before the plan locked, or a control the screens no longer offer, is refused with where the change goes now (a sheet's error, or a note), in the key result, KPI, gate, workstream and Gantt paths.

## Screens
- [x] Execution and Sales head: the chip (Locks Oct 15 / Plan locked, vN / Unlocked for re-planning / Re-opened until Oct 15) and its menu: what it means, orders, the quarter it runs into, Plan history, and for the CTO and CEO Lock now…, Unlock for re-planning… or Lock again….
- [x] The Key results and Stage-gates tabs: their notes (locks soon, locked, unlocked, re-opened), Plan history and Revise OKR or Revise plan beside the title; "Revised in vN" on a key result revised since the lock.
- [x] Revise OKR: every key result with its KPIs' targets and steps, what changed and what it was, add and remove key results, KPIs and steps, the counts, a reason, Commit as vN; the Locked version first when not written yet.
- [~] Revise OKR's details the boards left open: a range is typed "6–10"; a linked KPI takes an override (blank inherits; a direct link's can't change); a pass/fail KPI has no target; a step from an order follows it and isn't edited here; sub-key results keep theirs; key results tagged as the tab tags them.
- [x] Plan history: every version, newest first, its kind, who, when, why and chips; View a Locked or first version, Compare the others (a Locked one with changes has both); Revise plan and Revise OKR from it.
- [~] Execution's Plan history under the gates: the same history once plan locks are in play; as before otherwise.
- [x] Planning › Settings: on and off, the days, the next three quarters' lock dates, who decides; the CTO and CEO only.
- [~] Planning's Overview, Plan locks: shown once plan locks are on or something was locked by hand (off, the Overview is as before). The quarter's lock date and how many are locked, Still open (with Re-opened or Started late), Unlocked for re-planning (Lock again…), Revised since locking, what runs into the next quarter, Lock Q4 2026 now….
- [x] My Projects and the Orders app load the module for the orders hook only; they show nothing of it.
- [x] The Usage page counts its sheets; Plan lock is a release (picked up when Plan history opens).

## Live
- [x] Execution and Sales write their own division documents and the portfolio (records) as before.
- [~] Planning writes a division's document for the lock's versions alone (Lock now, Lock a quarter now, Lock again, Edit objective, Delete), merging on a 412; versions both sides added are kept, Planning's renumbered after the other editor's.
- [x] The broker's engine (`broker/rdcore.js`): redeploy it with this build, or the Hub's schedules count Locked and Key results versions as revisions.

## December 21 (claude/revision-audit.md)
- [x] `PLK.revWord`/`revHere`: Sales says and offers Revise plan on a locked plan; My Projects and Orders say "Revise plan, in Execution or Sales".
- [x] `PLK.detailChips`, `detailLines`, `kpiOf`: Plan history's chips and both Compares from `RD.diffGateDetails`; `planChanged` counts a change in a gate's details alone (an order into a locked plan records From orders for it).
- [x] Revise OKR keeps a range entered as an average ± width % in that form.

## Not done
- [ ] The Hub shows nothing of the lock (it reads the plan through the broker's engine; no screen there asked for it).

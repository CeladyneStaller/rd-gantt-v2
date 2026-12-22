# KPI module (X-kpi): coverage

Scope: inv/exec.md §7 (KPI table, readings, provenance), §8 (KPI / gate target modal), §9 (linking), §19 (Connect data),
the KPI items of §3 (read-only) and §24 (problems); inv/sales.md §9–10.
Files: `mods/kpi/mod.js` (KPI.* API + MODS.kpi), `part-table.html` (the KPI table other modules include),
`slot-sheets.html` (target, link, override, Connect data and Readings sheets), `slot-ov-side.html` (Latest readings),
`slot-settings.html` (analysis-portal simulation), `mod.css`, `seed.js`; scenarios in `test/sc_kpi.js`.

`[x]` done · `[~]` changed (says why) · `[ ]` not done · "fixed:" = today's bug or dead path; the intended behaviour is built.

## Execution checklist

**KPI tables and readings**
- [~] Columns: target, current, score, status, actions — `KPI.table` + `part-table.html`: KPI (Target on gates), Target (Pass criterion on gates), Current, Score, Status and a "…" row menu. changed: the unit is shown with the target and the value instead of in its own column.
- [x] Linked / defines / override / inherited badges — tags "Linked" (tooltip: what it inherits from and the link type) or "Linked: ‹source›" when the row has its own name, "Defines N", and "Override" / "Inherited" beside the target. fixed: "defines N" (and the delete guard) only saw legacy `groupId` groups; Calm counts typed `linkParent` children too. fixed: a direct link always reads "Inherited", since an override has no effect on it.
- [x] Name opens the right editor — own KPI → target sheet, linked KPI → override sheet (also enforced inside `KPI.openTarget`).
- [x] Current value, sample line, analysis chip — value (statistics to 3 decimals) coloured by the undiscounted score, or "No reading" ("Post a reading" / "Add readings" where it can be edited); "Average, 4 of 10 samples" in ok / warn tone ("Average of N readings" without a read count); binary shows Pass / Fail.
- [x] Score with the partial check-in — discounted score, a mini bar with the hatch up to the raw score, and "raw × n/N samples" (tooltip "92 on the samples so far, discounted to 4 of 10").
- [x] Status — dot + word Met / On track / Near / Below / Open ("Met" needs a complete sample) with a "Partial" tag.
- [~] Inline post a reading (Enter / Esc / blur) — click the value, type, Enter or leaving the field posts `{ id:'UPD-<kpi>-<ts>', kpiId, value, timestamp, note:'' }`, Esc cancels, an unchanged value posts nothing, "Reading posted.". changed: an invalid value says "Use a number, like 1.85." (binary: "Use 1 for pass or 0 for fail.") instead of closing silently; each reading also records `by` (today's readings carry no author) so the Overview can say who posted it; timestamps stay strictly increasing per KPI so "latest" never ties.
- [~] Blank clears own readings (armed when more than one) — blank + Enter clears all of this KPI's own readings; with more than one a confirm says how many ("Clear 3 readings?"); one reading clears at once; "Cleared N readings." (+ "It reads its linked KPIs again." when links now supply the value). changed: the arm is a confirm dialog, and leaving the field blank cancels instead of arming.
- [~] Statistical sample popover (list, remove, add, new batch, partial block) — a readings drawer under the row: "Average = 1.825 V", "4 of 10 samples" / "N readings", target (unit % for CV), partial block (Scores X, Y without discount, hatched bar, "raw × n/N samples = score", "K more readings to a full check-in"), readings newest first with time, author, note and "Analysis" / "Earlier batch" tags (earlier batches dimmed), Remove → Confirm, Add reading (Enter adds), Start a new batch, Close / Escape; readings go to the KPI that holds the sample (`readsFrom` chain, and the drawer says so). changed: an inline drawer instead of a floating popover, so an outside click does not close it (Close, Escape or clicking the value again do).
- [x] Batch semantics (statistic uses latest batch) — RD.readingBatches / currentBatchReadings / latestBatchId / newBatchId / readingCount; a new reading joins the latest batch; a started batch is claimed by the next reading and dropped if the drawer closes first, as today.
- [x] Provenance chip and collapsible source row — "Analysis" chip (tooltip: sample, conditions, run date) toggles a source row: sample, analysis + key, condition, run + script, job + bin, imported time, scale ("×1,000 on import (was 0.086)"), "Imported from analysis, N readings"; stays open across re-renders. fixed: the run line's script never showed because imports did not store it; Calm stores `src.script`.
- [~] Delete KPI (blocked for a definer with members) — row menu or sheet; refused with "This KPI defines a linked metric — unlink its members first (N KPIs link to it)."; otherwise removes the KPI and its readings. changed: a confirm dialog that says what is lost (readings, KPIs borrowing its sample, milestone targets reading it) instead of the two-click ×.
- [x] Read by (December 8, not in today's app) — a KPI that a product KPI or a model's specification in Product spec reads (`sources`, mods/ssrc) shows "Read by Tera stack" (two names, or "N products and models"); its title names each one and says nothing about it changes here. Deleting it says "Product spec’s “Rated stack power” (product Tera stack) reads its value from this KPI and will stop.", beside the milestone target's own line, which now names milestone targets only. Deleting its key result, its gate or its workstream says the same (mods/kr, mods/gates). `C.srcReaders` (kit/core.js) indexes the readers once per render. Tests: `test/sc_kpi.js`, `test/sc_kr.js`, `test/sc_gates.js`.
- [x] Unlink — row menu or override sheet: copies what the row showed (name, direction, unit, target) and detaches, "Unlinked.". fixed: also copies the metric's target type, statistic and read count (a binary or statistical metric used to become an unscored demonstration KPI), and a direct link keeps the parent target it was showing (it used to keep an ignored override).
- [x] Empty state — "No KPIs yet. Add one, or link a measurement from another level." / "No targets yet. …".

**Targets and linking**
- [x] Target modal: demonstration / statistical / binary — `kpi.target` sheet ("Add KPI", "Edit KPI", "Add gate target", "Edit gate target"); saving writes exactly like today (RD.allocId on the objective, `groupId:null, isDefiner:true`; binary clears direction / target / unit / statistics), "KPI saved." / "Gate target saved."; Delete with confirm; Enter in the name or target field saves. fixed: leaving the statistical type also drops `readsFrom` (a demonstration or binary KPI could keep reading a borrowed sample).
- [x] Read count, statistic, sample borrowing — Read count, Statistic (7 options), "Readings come from" (Own readings, or another statistical KPI of this objective listed under Key results / KRn and Stage-gates / SG-A1).
- [x] Direction ↑ / ↓ / ↔ range — Increase / Decrease / Range, each with a one-line explanation of how it scores.
- [~] Range as min/max or average ± width% with preview — stores `{lo,hi}` (+ `rangeSpec {mode:'pct', center, pct}`), live "Full credit from 6 to 10 (width 4); zero one width outside.", reopens in the mode it was entered in. changed: a half-filled range, a non-numeric target or a read count that is not a whole number ≥ 1 is refused with a message instead of silently saving an unscored KPI.
- [x] Unsaved typing in the editor underneath is kept — sheets stack (`pushSheet`); the editor below keeps its draft.
- [x] Draft targets while adding a gate — `KPI.table(host '__pending__', { pending, onPending })` + `KPI.openTarget(…, { onSave, value })`: "Target added. It's saved with the gate." / "Target updated."; `KPI.commitPending` turns them into KPIs (used by mods/gates).
- [x] Link-a-metric tree (higher levels only, family scope, no duplicates) — `kpi.link` sheet: a radio tree Initiative › Product › Model › Component › Objective › KRn / SG-A1, the same rank (initiative/milestone 5, product/model spec 4, component 3, KR 2, gate 1, task 0), family and per-host duplicate rules as today; empty state "No linkable metric in scope. …". fixed: gates are numbered SG-A1 like the gate tab (the tree used SG<n>).
- [x] Relationship contribute / direct / specification with defaults — segmented control with a hint per type; default from the parent type (direct for product/model → initiative, else contribute), reset when another metric is picked; the automatic priority is shown (newest link wins, `linkPriority = max sibling + 1`, as today); writes `{ linkParent, linkType, linkPriority, name:null, direction:null, unit:null, target:null, order:0 }`, "Linked to ‹host› (‹type›).".
- [x] Cycle prevention — RD.wouldCreateCycle before writing: "That link would create a cycle — choose a different target." in the sheet and nothing is written (with up-only candidates only an id collision can loop; the scenario test makes one).
- [~] Override modal (local name, override target / range) — `kpi.override` sheet: "Inherits ‹name› (direction, unit) from ‹host›. Link: ‹type›, priority N." and the inherited target; "Name here" (blank = inherited; never renames the source), Override target or Override minimum / maximum (blank = inherit), "Override saved.". changed: for a direct link the override fields become a note, because a direct link always shows the parent's target. fixed: "Inherited target" showed the override itself once one existed; a reversed min / max is normalised. added: Unlink and Delete KPI ("Delete target" on a gate) in the sheet footer, with the same rules and confirmations as the row menu.

**Connect data (KR / gate / task hosts here; experiment key reads through `KPI.openConnect` record mode)**
- [x] Connect data per KR / per gate — `KPI.openConnect(C, ctx, { host })`, called by mods/kr and mods/gates and offered in table footers (`opts.connect`); title "Connect data" with the host as context. fixed: task KPIs can be connected too (tasks were never drawn).
- [x] Loading and index errors — "Loading the analysis index…" (simulated on the first open per session), "Analysis index unavailable (offline). …" while the shell's simulated connection is down, "Analysis index unreadable: ‹reason›. …" (RD.validateAnalysisIndex; Settings › Analysis portal simulates a schema-1 index), Try again.
- [x] Connect data: connected section (untick to remove, re-target) — rebuilt from the readings with RD.reconstructConnected, never a stored selection: "Currently connected, N samples, M readings", grouped by sample, each reading ticked with key, analysis / temperature / job, value and a target to re-target it; orphans under "Source removed from the index" can only be removed. fixed: a scaled reading shows the target's unit and "Scaled ×1000 on import (was …)" (it showed the scaled value with the raw key's unit).
- [x] Connect data: filters (analysis, sample mode, T, RH, pressure) — Analysis any / polcurve / eis / crossover / ecsa, Sample contains / is exactly / starts with + text, Temp (°C), RH (%), Pressure ("150 kPa"), Clear filters; RD.analysisSearch / analysisFiltersActive.
- [x] Connect data: last 5 samples — RD.analysisRecentSamples(index, 5) without filters, "N samples match" with them, "No samples match those filters."; a sample row shows name, analyses, last date and unit count and expands on click.
- [x] Connect data: pick, scale, unit warning, create new KPI — unit header (analysis, conditions or "No conditions recorded", script, date), table Reading | Value | Unit | Import into, "Matches a target here" (pre-selected), targets + "+ Create a new KPI" (not for key reads), scale ÷1000 … ×1000 with "was X", "Unit differs (the target uses …). Scale it if needed.". fixed: "+ Create a new KPI" makes one statistical KPI per key in an import, holding all its picked values (every picked value used to get its own KPI).
- [x] Connect data: import / apply with counts, duplicate skipping, provenance — footer "Nothing selected" / "N values selected from ‹samples›" / "K connected, N new, R to remove", Import / Apply changes disabled when there is nothing to do; removals first, one batch per import, RD.buildImportUpdates (run time as timestamp, `src` with scale and value_raw), duplicates skipped as "already connected"; "N readings added, M removed, K already connected." / "No changes.".
- [~] Experiment / recorder Connect data — `KPI.openConnect` record mode (`keyReads`, `getExperiment`, `applyLocal`, `afterApply`; documented at the top of mod.js): linked key reads become KPI readings here, unlinked ones go to the experiment module in the same save; tested through the API. changed: mods/step currently uses its own experiment Connect-data sheet (it only delegates when `KPI.openConnect.experiments` is set, with a different option shape), so the experiment side is X-exp's.

**Key results / Stage-gates (host side; those modules draw the rows)**
- [x] KPI expander "N of M on target · K partial" / gate "N / M met" — table VM `summary`, `count`, `met`, `partialCount` (RD.kpiScoreResolved ≥ 100, RD.hostSample) and `KPI.summary`; "Add KPI" / "Add target" and "Link a metric" in every table footer (the "+ add a KPI" / "+ add linked KPI" of an empty host).

**Read-only**
- [x] KPI Current cell and sample popover (work today but never saved) — fixed: blocked. Values, readings and provenance stay visible; single values are plain text; statistical values open a view-only drawer that says "Read-only view — editing is disabled."; no row menu, no add / link / connect; every API entry point (`openTarget`, `openLink`, `openOverride`, `openConnect`, `del`, `unlink`, posting) shows "Read-only view — editing is disabled." and changes nothing.

**Sync and external systems**
- [x] SPEC-doc link targets — the pool is this division's KPIs + portfolio KPIs + the in-scope `SPEC-<div>` targets (RD.classifiedTargets + super-products, RD.targetKpisInScope, component KPIs), read from `C.D.spec`; RD.migrateKpiLinks is applied to spec KPIs at load (seed), as the live app does when it fetches them.
- [x] `/analysis` endpoint — simulated by `C.D.analysis` (schema 2), seeded with runs for the sample KPIs: build-2 stack cells (polcurve V @ 1 / 2 A/cm², OCV; EIS HFR), stack durability segments (voltage decay rate), crossover (|j_xover|, H₂ in O₂), HP6-12 roll 7 conductivity and thickness map, low-RH polcurves, AST ECSA. Build 2's cell-voltage and HFR readings carry the provenance of an earlier import; one build-1 reading is an orphan.

**Initiative metrics**
- [~] Read-only initiative KPI tables (local tag, score, partial math, link counts) — `KPI.table({ type:'initiative' }, { readOnly:true })`, used by mods/initm: values only as today, "Local" tag for KPIs still defined in this division, score with partial math. changed: the link count is the "Defines N" tag (a "🔗 N" column today), and it counts typed links too.

**Problems (§24)**
- [x] `postRead` / `data-postread` dead code — not needed; inline posting covers it.
- [x] Inconsistent gate numbering — SG-A1 in the link tree and in the sample-borrowing list.

## Sales (differences)
- [x] KPI table, inline reading, sample popover, target modal, pending gate targets, override, link a metric, unlink — the same module and rules as Execution (sales §9–10); covered by the Sales run of `test/sc_kpi.js`.
- [x] No Connect data, analysis chips or provenance rows — not built into Sales-A (build-time `exec` condition); `KPI.openConnect` says "Connect data is part of the Execution app."; the Settings analysis-portal simulation is Execution only.

## Added in Calm
- [x] Overview "Latest readings" — the five newest readings on the objective: value, KPI, who and when ("Toru, 2 hours ago"), sample progress ("4 of 10 samples in"), Analysis tag; a row opens Readings at that KPI; "Record readings" ("View readings" in read-only).
- [x] "Readings" sheet (`KPI.openAll`) — every KPI table of the objective (key results, stage-gates, tasks) in one place, as today's long page shows them together. Since October 15 (no Tasks tab) this is the only place a stored task's KPIs appear.
- [x] Header search — `MODS.kpi.search`: KPIs by name; a result opens its objective on the host's tab and shows the KPI in Readings (a stored task's KPI opens on the Overview: there is no Tasks tab since October 15).
- [x] Settings › Analysis portal — simulate an unreadable index.

## Reading controls for other modules' rows (added October 19)
- [x] `KPI.post(C, ctx, kpi, key)` gives one KPI's reading controls exactly as its KPI table row has them (`rowVM`): the value button, the inline editor and the readings drawer, on the same state (`kpi_ed` / `kpi_rd`) keyed by the caller's own `key`. The editor and the drawer markup moved into `part-post.html` and `part-drawer.html`, which the KPI table includes (unchanged output) and the Overview's review table (mods/review) includes for its KPI and target rows.

## Pulled KPIs (added October 19; mods/pull)
- [x] A KPI with `pull` is drawn by `PULL.row` from `rowVM` (the "Pulled" tag, the value as a dropdown of what was pulled, Edit / Delete for leaders only); `openEdit` / `openTarget` open its own sheet (`pull.build`); the target sheet offers leaders "Readings: Posted here | Pulled from other work" on a new KPI or target (`tg.pulledSeg`).
- [x] It takes no readings by any route (`openPost` opens the drawer, `addReading` and `commitPost` refuse), is no sample to borrow, no metric to link to and no Connect data target.
- [x] Left blank, a KPI over the orders takes its target and direction from the orders (November 13): `RD.effectiveTarget` and `RD.kpiDirection` read `RD.pulledTarget`, so the row ("≥ $303,300, from the orders"), the KPI's score and its key result's score use it; a target typed overrides it. Covered in mods/pull/COVERAGE.md.

## Worked-out KPIs (November 12; mods/ord)
- [x] A KPI with `calc` (an order's area or volume, `kpi.calc` = the sizes it multiplies) is worked out by the orders module inside every change: its row has the "Worked out" tag; nobody adds or removes its readings (`addReading` and `removeReading` refuse, the drawer has no Add reading or Remove and says "Worked out: each unit's length × width, from their readings. Post those instead."); its value opens the drawer to look at, in Execution, Sales, the Overview's review table and My Projects; it is no Connect data target, and an experiment's key read can't link to it (mods/etb).

## Layers in Link a metric, and its filter chips (December 17, claude/layers-across-apps.md)
- [x] E-1 A: its objective's initiative and every initiative above it, each above one under a heading of its own
      ("Initiative above it", "Initiative above that"), with their milestones' targets; a milestone shared into one is
      offered, saying where else it is ("also in Low-humidity durability").
- [x] K-1 A: chips above the list, one for each kind it offers, with counts (All, Initiatives, Milestones, Products,
      Models with their components, Key results, Stage-gates); one at a time; the lit chip again, or All, shows every
      one; a chip that hides the pick clears it; one kind alone gets no chips (`LINK_KINDS`, `linkKind`).
- Tests: test/sc_lx_exec.js (Main), test/live/e2e.js "Layers across the apps".

## Targets in Revise plan's draft (December 21, claude/revision-audit.md)
- [x] `KPI.draftItems`, `draftTable`, `draftCounts`, `draftChanged`, `applyDraft` (mods/gates' Revise plan): a gate's targets as draft items (own, linked, from an order, pulled); the table marks New, Changed ("was ≤ 10 µV/h"), Will be removed (with its readings, what inherits from it and where that goes, borrowers, milestone feeds) and Undo; orders' and pulled rows are read-only with where they change.
- [x] The target, override and link sheets take a draft ("Saved with the revision when you commit vN.", "Link in the draft"; no lock refusal there); a metric the draft already links isn't offered again.
- [x] `detach`, `nextUp` and `unlinkRec` live here (mods/kr keeps thin wrappers), so Revise plan, the gate deletes and Revise OKR treat inheritors the same.

# Pulled KPIs (X-pull): coverage

Built October 19 from the "Pulled KPIs for leaders" proposal and its canvas mockups (revised from Corey's
example), after "Build it". Corey: "I have an OKR about technical excellence. 1 KR is that the average objective
score should be above 80%: automatically grab objective scores and calculate average and median. 1 KR is to
maintain on time completion of stage-gates: ensure no objective is more than 10 days behind schedule by taking
the delays of objectives and finding the number more delayed than 10 days." Follow-up: "On pulled data KPIs,
make the readings a simple dropdown button instead of in the 3 dot menu." Then: "KPIs adding in the sales app
cannot see objectives in the execution app. I need to be able to reference any objective, regardless of division
or business unit."

Files: `mods/pull/mod.js` (words, the row, the readings drawer, the sheet, who may), `slot-sheets.html` (the
`pull.build` sheet), `mod.css`; the engine's pulled-KPI section in `rdcore.js` (`RD.pulledResult`,
`RD.pulledValue`, `RD.setPullSource`, `RD.PULL_MEASURES / PULL_STATES / PULL_STATS`); tests `test/sc_pull.js`
(both boards) and the repo's `pulled_kpis.cjs` (the engine). Built into Execution (`Main.dc.html`) and Sales
(`Sales-A.dc.html`); Planning and the Hub compute the same values through the engine.

Legend: `[x]` done, `[~]` changed from the mockup (why), `[ ]` not done (why).

## The engine (every app scores it the same way)
- [x] `kpi.pull` on an ordinary statistical KPI: `{ v: 1, each, measure, states, window, scope: { div, quarter, proj, owner, narrow }, follow, items?, exclude, by, at }`; `kpi.threshold` for the four threshold statistics. Additive: nothing else in a document changes, and an app without the module still shows the value.
- [x] `effectiveValueEntry` takes a pulled KPI's value from what it pulls, so key result and objective scores, gate readiness, `gateAtTarget` and auto-pass, the Overview, Planning and the Hub read it unchanged. Never discounted as a partial check-in; readings posted to it (an old page, an import) are ignored.
- [x] Twenty readings over seven kinds of work: objective score, days behind schedule (the Schedule card's slip, `cascade().objectiveScheduleSlip`), gate health, status; key result score, pace; stage-gate days late (against the baseline when re-committed), passed on time, readiness; workstream share of gates passed; tile finished, stage health, days in stage, finished in a window, days to finish; experiment concluded in a window, hypothesis, status, days running; logic tree outcome (the recorded path from the root to a terminal).
- [x] Statistics: numbers take average, median, min, max, total (`sum`, new in `computeStat`), standard deviation, CV, range, and count or share above or below a threshold (strict); statuses take share or count in the picked states; dated happenings take count or per week in the last 7, 30 or 90 days or this quarter so far.
- [x] Which work: any division, R&D or business, from either app: every division (`all`), every R&D or every business division, every division in a business unit (`unit:<id>`), or one division; the current, next or one quarter, or any; a project; an owner (any case); narrowed to a workstream, board or logic tree. Pulled items are listed in unit order, then division order, as the apps list divisions. Only divisions whose documents the page has; every app now has them all (Execution and Sales load each other's, read-only).
- [x] Never pulled: the KPI's own host (a key result's KPI never reads its own objective or key result; a gate's target never reads its gate). A longer loop (two objectives pulling each other, P-6) reads no value inside the loop: each side reads the other without itself, results across a loop are not kept, nothing throws.
- [x] Waiting, not zero (P-5): an item without a reading is listed with why and left out (no score yet, schedule ended, no planned dates, no workstreams, not due yet, no date, no targets read, parked, finished, not finished, finished before the window, finish date not recorded, no start date, not concluded or not running, planned to start, no completion date). A statistic over nothing has no value, except a count of dated happenings (0).
- [x] The page's documents: each page registers `RD.setPullSource` (`C.pullSource()`, kit/core.js): every document it has and today, one object per version of the data, so a value is worked out once per change (C.mutate, every document NET installs, a gate passing on its own bump `D.version`). Without one (the Hub, the broker) the map handed in and today's date are used.
- [x] Live: NET passes gates at 100 once every document of a load is in (a pulled target reads other documents), still the only write on load.
- [ ] P-8 history (each Monday's value kept as a reading, with the items behind it) — not built: it would write on load, which live pages never do except to pass gates. Values are live; a decision is open (see the delivery notes).

## In the KPI tables (Key results, Stage-gates, the Readings sheet)
- [x] A "Pulled" tag (its title says what it pulls), the target ("≤ 0 objectives"), the value, and a sentence ("1 of 5 objectives more than 10 days behind schedule", "Average of 5 objective scores").
- [x] The value is a dropdown button (bordered pill with a chevron; "Show readings" / "Hide readings"; chevron up and the accent tint while open) that shows or hides the KPI module's readings drawer, now listing what was pulled: each item's reading, its name, where it sits (division or objective), what it means; counted items first, largest first; threshold hits flagged (red when they count against the target); the median's middle value, the max's highest and the min's lowest marked; waiting and left-out items last with why; the host listed and never pulled. Nobody posts a reading there.
- [x] Leaders get a row menu with only Edit KPI / Delete KPI (Edit target / Delete target on gates) and the name opens the sheet; everyone else gets no menu, and the drawer says who sets it ("Corey Staller (CTO) and Dana Whitcomb (CEO) set what it pulls").
- [x] Every other route is closed: posting (`KPI.post`, the inline editor, `addReading`), Connect data targets, a sample to borrow, a metric to link to, a key read's KPI on the Experiments tab.

## Making and changing one (`pull.build`)
- [x] Add KPI / Add target: leaders get "Readings: Posted here | Pulled from other work" at the top of the KPI sheet (new KPIs and targets only); picking it turns the sheet into the pulled one in place (a typed name carries over), and "Posted here" turns it back.
- [x] A live preview on top: a tile per statistic as its row will read (value, status word, score, target) and what was pulled ("5 objectives pulled from every R&D division, the current quarter (Q4 2026).").
- [x] What to pull: Pull each (seven kinds), Read its (the measures, each with what it means), Counting (the states) for a status, Window for dated readings.
- [x] Statistics as chips; adding, several at once (one KPI each: Corey's average and median in one go); editing, one (another chip replaces it). Threshold with its unit and a hint ("Counts each objective more than 10 days behind schedule.").
- [~] Which work: Division (a lead's own by default; the CTO's and CEO's every division, of both apps, since October 19; P-4 offered one app's kind only), listed as Every division, Every R&D division, Every business division, then Units ("Technical unit": every division in it) and Divisions (one by one, in unit order), short enough for the closed select; Quarter (current by default), Owner and Project (among the objectives the division reaches), Board / Workstream / Logic tree to narrow. Division and Project take a full row, Quarter and Owner share one: side by side as on the mockup, a closed select clipped real names ("Business Development", "Roll-to-roll membrane scale-up"). A gate starts on its kanban tiles, finished.
- [x] The items, grouped by division or objective, ticked to pull; hits flagged; "New work that matches joins on its own" (default), or untick it to keep only the items picked (new matches wait, listed as not picked).
- [x] Targets per statistic: a name that follows the settings until typed, At least / At most, target, unit (from the statistic); a count of items on the wrong side of a threshold aims at 0. Scored as today's statistical KPI.
- [x] Checks: a number for each target and the threshold; at least one item in a picked list. Saved with `RD.allocId('kpi', objective)`, who and when; toasts "KPI added." / "2 KPIs added." / "KPI saved." / "Target added."
- [x] A new scope (division, quarter, project, owner, narrowing) starts with nothing left out by hand, as on the mockup; a picked list keeps what it picked.
- [~] The drawer's hint no longer promises a weekly history (P-8 is not built): "Pulled again whenever the work changes."

## Elsewhere
- [x] Key result sheet: pulled KPIs are listed with a "Pulled" tag, not edited there and kept untouched on save; only leaders can remove one there.
- [x] Duplicating a key result copies its pulled KPIs for leaders; anyone else's copy leaves them with the original and says so.
- [x] The Overview's review table: the same dropdown (the chevron alone in the progress cell); notes say what was pulled ("Pulled: median of 5 objective scores.", "0 of 2 KPIs on target. Each is pulled from other work.").
- [x] Older records (October 20, Corey: "clicking pull from other work yields a white window. No content shown"): the live portfolio holds each objective's owner as one email, not a list. The sheet's Owner choice and the engine's owner scope read owners through `RD.ownersOf` (any case, spaces trimmed); a lead's `leadDivisions` / `leadUnits` / `leadOf` may be one value too. A sheet that still can't be built says why, with Close, instead of a blank panel. Walked on the mapped real-data seed: every kind of work, measure, division, quarter, owner and project, a KPI of each kind saved and its readings opened, no errors.
- [x] Live: Execution and Sales load every division's document, R&D and business, and write only their own kind (`APP_LIVE_PLAN.writable`); a change the poll brings in to the other app's documents is taken in without "Updated from another editor." (`quiet`). Auto-pass on load touches only this app's documents.
- [x] Who: the CTO and the CEO anywhere; a lead in the divisions they lead, by the roster's `leadDivisions`, `leadUnits` (a unit's divisions) or a legacy `leadOf` naming the division (P-3). Read-only and view pages: values and drawers only.

## Orders as a source (November 9, Patch 3 of the orders build plan; board 2.7)
- [x] The engine (`rdcore.js`): six readings over the customer orders, from the Orders document the page hands in
  (`C.pullSource()` adds `orders`): each order's value (dated when the PO arrived), orders agreed within N working days
  of the PO (`pull.n`, 2 by default; agreed means the agreement step is done, its approval included; the first
  agreement counts, so a change that reopens it later doesn't; not agreed yet is late once past N and waits before),
  invoices paid in full by their due date (unpaid, late once due), shipments on or before the date the order is held to
  (the agreed ship date once it holds, else the date asked), units shipped (catalog products and custom items), cash collected (each
  payment). `scope.orders` counts the orders the KPI's objective takes, delivers, or every order; `scope.product` and
  `scope.quarter` (against each item's date) narrow them. Cancelled orders never count. Without an Orders document (the
  Hub, the broker) they read no value, and their key results score without them.
- [x] The engine's copy of the orders rules agrees with `kit/orders.js`: `test/orders.js` compares them on 108
  generated orders, then 10 mutants of `rdcore.js` that the comparison must catch; `pulled_kpis.cjs` works nine orders
  by hand.
- [x] "From the orders" joins the Readings choice on a key result (not a gate target): for its division's leaders, and
  for its objective's owners when it takes or delivers orders (an owner who leads nothing gets this choice alone). The
  sheet turns into orders mode in place: Measure (the six, as board 2.7 lists them), Counting for a share, Agreed within
  N working days, then Which orders: Orders counted (taken or delivered by this objective, as it is set up, or every
  order), Period (current, next, any time, or one quarter), Product. Orders by quarter, shipments and payments under
  their order, each ticked to count. "No readings to post: the value follows the orders."
- [x] Its row: an "Orders" badge, the value as a dropdown of what it read ("Shipped Oct 13, held to Oct 12"), Edit and
  Delete for whoever may set it; the key result sheet tags it "Orders" and lets the same people remove it; duplicating a
  key result copies it for them; the Overview's note reads "From the orders: 3 of 4 shipments on time.".
- Tests: `sc_ord.js` (Sales 188, Execution 117, My Projects 38), the browser e2e section "Orders: a key result reads
  the orders; the page agrees with the engine, and follows a shipment".

## More to read from the orders (November 10; row 4 of the canvas, boards 4.1 and 4.4)
Corey: "I want to allow KRs in both execution and sales app to directly reference orders - KPIs, $, timelines/delays,
etc." Decided: all twenty measures; today's per-shipment on time stays beside a per-order one, by count or by value;
working days stay Monday to Friday; who may add one stays as today. (Milestones from orders and the order's own list of
the key results that read it come next, in their own patch.)
- [x] The engine (`rdcore.js`): fourteen more readings over orders, twenty in all. Money: value shipped (each
  shipment's lines at the order's prices), value invoiced, backlog (each open order's value not shipped yet, once agreed
  or needing no agreement), amount owed and amount overdue (what is still owed on each invoice), days to get paid
  (calendar days, invoice to the payment that covers it). Delivery and delays: orders complete and on time (every unit
  shipped by the date the order is held to; one still open is late once past it), working days late (0 when on time,
  the days so far when open), forecast slip (open orders: the expected ship date, `kit/orders.js` expectedShip, against
  the date held to), lead time (PO to shipped complete), days to agree. Requirements: requirement reading and
  requirement met (`pull.req`: one requirement by name, any case, and a dimension's size, area or volume (November 12:
  listed after the sizes, in their own unit), or every requirement for met),
  read on the targets the order's requirements became (`kpi.orderReqId`) against each order's own target; one not
  tested yet waits (one partly read counts its readings so far, November 14). Volume: orders received (a dated count
  over the period).
- [x] Each measure is dated by one date (the PO, the shipment, the invoice, its due date, the payment, the date held
  to, shipped complete, the gate that carries the targets: passed, else planned); backlog, owed, overdue and forecast
  slip are read as of today, whatever the period.
- [x] Which orders: `scope.customer` (any case) and `scope.process`; `follow: false` with `items` keeps only the orders
  ticked (an order picked picks its shipments). Statistics: `count` for numbers, `shareByValue` for statuses over orders
  (each order weighs its value, a shipment its lines, a payment its amount).
- [x] Cross-checked: `test/orders.js` compares the fourteen with `kit/orders.js` on the 108 generated orders (now with
  builds done, builds and Shipped gates expected later, and orders shipped in full on their date), with 13 more mutants;
  `pulled_kpis.cjs` works the canvas's eight orders as of Dec 18 by hand (every figure on board 4.4).
- [x] The sheet: Measure in four families (Money, Delivery and delays, Requirements, Volume), the description shown
  for the one picked; Requirement (the orders' requirements by name, with their unit and how many orders carry them, and
  Every requirement on the order for met); Which orders gains Customer and Process and "Only the orders ticked below";
  Count and Share by value chips (Share by value only over orders). A requirement's reading keeps its digits (1.86 V).
- Tests: `sc_ord.js` (Sales 257, Execution 233): value shipped by customer and process, Count beside Total, only the
  orders ticked saved and said on the row, Share by value over invoices and not over other work; forecast slip from a
  gate moved on Stage-gates; a requirement by name and every requirement met after the factory test passes the gate;
  a membrane's area, read on its gate (November 12).
  The browser e2e section "Orders: a key result reads the value shipped to one customer; the row is the engine's value".


## Targets from the orders (November 13)
Corey: "When a KR is linked to orders, the target should automatically calculate based on the selected statistics and
the order targets. The target value should be able to be overridden by typing in a target value, but calculated if
left blank." Decided: wherever the orders set one.
- [x] The engine (`rdcore.js`): `RD.pulledTarget(kpi, src?, { fresh })` gives a KPI over the orders with no target
  typed its target and direction from the orders; `RD.effectiveTarget` and `RD.kpiDirection` use it, so the row, the
  KPI's score and its key result's score all read it. By measure: a requirement reading, the statistic picked over each
  order's own target on its gate (agreed deviations included; a range end by end; none when the orders' targets point
  different ways); working days late, forecast slip and amount overdue, 0; lead time, PO to the date each order is held
  to; days to agree, PO to the agreement step's due date; days to get paid, each invoice's terms; amount owed, what is
  not due yet. Totals of value shipped, units shipped, value invoiced and cash: what the orders have due in the period
  (held to a date, invoiced or paid by its end, less what came before its start); since November 18, what the POs
  received in the period ask for (below). On time, within terms and met: 100%
  (every one, for a count), or 0 when counting the late ones; a threshold, all or none by its side. Averages of money,
  spreads, counts of readings, order value received, backlog and orders received get none.
- [x] `RD.pulledTargetRule` says whether the orders set one at all, so "not yet" (no order shipped complete this
  quarter, nothing due) is told apart from "never". A page without the Orders document (the Hub) gets no target from
  it, as it gets no value.
- [x] The sheet: a target left blank shows the orders' figure in the Target field and their direction in place of
  the At least / At most picker; the hint under the targets says where it comes from ("what 5 orders have due to ship
  this quarter", "the lowest of 2 orders' own targets", "every shipment on time"), how to go back once one is typed,
  "no order gives a target yet" when nothing does, and when the orders never give one. The row's target ends ", from
  the orders" and the drawer says how it is worked out. On time, met and overdue now start blank (were 100% and 0).
- Tests: pulled_kpis.cjs (the canvas's eight orders as of Dec 18, by hand: every target above, and the rule);
  test/orders.js (the step dates the targets use, against `kit/orders.js` on the 108 generated orders; what is due any
  time and next quarter, lead time, days to agree, the rule; 11 more mutants); sc_ord.js (Sales: value shipped aims at
  what 5 orders have due, an Average gets none, a target typed overrides and cleared returns, a shipment moves the
  score; Execution: a requirement reading at the lowest or highest of the orders' own targets, met at 100%, lead time
  waiting until an order ships complete); the browser e2e section "Orders: a target left blank comes from the orders;
  the row reads the engine's, and a typed one overrides it".

## A total of an area (November 14)
Corey: "Sum of area shipped seems to sum the area of 1 sample per order. It should be total area shipped (area * sample
count)." Decided: a Total of a dimension's area or volume reads each shipment; every other statistic still reads one
unit per order.
- [x] The engine (`rdcore.js`, `RD.ordAreaTotal(kpi)`): a requirement reading over orders, of an area or volume, its
  statistic Total, lists each shipment of each order that carries the requirement, dated by the shipment (so it counts
  in the quarter it shipped). Its reading is the units shipped on the requirement's lines (its `lineIds`, else every
  line; catalog products and custom items, or every quantity when the lines have none, as `kit/orders.js` counts
  units) times one unit's area: the average of the area KPI's current readings, whatever that KPI's own statistic. An
  order with nothing shipped waits ("Nothing shipped yet"), undated; one shipped but not every unit read counts the
  average of its readings so far (below).
  Left blank, its target is each order's own target for one unit times the units in each shipment, summed.
- [x] The sheet: Total of N shipments, "N shipments counted", each listed as "PO-1044 · Rockfish Hydrogen, shipped
  Nov 14"; the requirement's hint says how a total reads an area or volume; the drawer: "Shipped Nov 14: 2 stacks ×
  60,000.02 mm² each". The order's "Read by" sums its shipments ("2 shipments: 4 samples × 225.2 cm² each"). A
  requirement reading now groups thousands (120,000.04 mm²), as its target always did.
- [x] The key result's requirement view stays one unit's reading per order, whatever its KPI totals.
- Tests: pulled_kpis.cjs (four membrane orders by hand: two shipments, one not shipped, one not tested, a spare-frames
  line outside the requirement, a KPI read at most, this quarter and last, the target, a shipment fewer); test/orders.js
  (each shipment's units against `kit/orders.js` on the 108 generated orders, shipped in full the units its area KPI
  reads; 4 more mutants); sc_ord.js (Execution: PO-1043's two stacks, nothing this quarter, then shipped: 2 × 60,000.02
  mm², its target, the row, the key result's view, the order's Read by); the browser e2e section "Orders: area and
  volume ticked under the sizes become KPIs; …; a total of it counts every stack shipped".

## Partly read orders count so far (November 14)
Corey: "For orders linked to a KPI, the targets should update immediately upon technical approval and the current values
should update on any update to the order status from technical." Found: the targets already came with the agreement,
and values read from the agreement moved on the same page; a requirement read on several samples showed nothing until
every sample was read ("Readings posted, value stays —").
- [x] The engine (`rdcore.js`): a requirement reading or met over orders counts an order partly read on its readings so
  far, met or not on them; `det.part` { n, of } says how far in.
- [x] The words: "Min of 1 order tested, 1 partly read"; the drawer "Target at most 1.9 V, 1 of 6 read so far, the
  lowest"; met "Met so far"; the key result's requirement view "1.91 missed so far". The requirement's hint says a
  partly read order counts its readings so far.
- Tests: pulled_kpis.cjs (PO-1043, 3 of 6 read; a lower reading misses so far); sc_ord.js (Execution: technical's first
  two readings of six move the key result at once, each saying how far in).

## The product-type spec (November 14)
Corey: "The adding KPI modal in execution should incorporate the new PO type specific fields to run statistics on or
reference." Then: "KPIs from spec values and derived from spec values should still have options for sum, etc." and
"Also allow spec values and derived from spec values from multiple order types. Ex: Producing a certain m2 of membrane
is relevant to both the CCM and membrane orders so summing both membrane areas together would be ideal". Decided: spec
values and the values worked out from them, to run every statistic on; a value per type, several types read as one in
one unit; a Total counting every unit, as a total of an area does; a type and a spec value, to keep the orders to.
- [x] The engine (`rdcore.js`): two more readings over orders, each order line of the types picked (a line's own type,
  else its product's in Planning): `spec`, a value its spec asks for ({ kind, key, axis }), and `specCalc`, a value
  worked out from it as the order sheet works it out ({ kind, calc }: areas, the membrane for the order, active share,
  the catalyst-free border, catalyst metal each and for the order, rated current, hydrogen made, power at the voltage
  limit, rated power for the order, water used). `pull.fields` holds a value per type (`pull.field`, one, before
  several types; the first of a type kept). Each line is an item ("RID-STK-1043 · Ridgeline Power", "· line 2" when
  the order has several), dated by its PO; a line without the value waits ("Not in its spec yet"); a value the sheet
  hides for the line's other values (a membrane's size on roll goods) doesn't count. No target from the orders.
- [x] A Total counts every unit: one unit's value × the units on its line (roll goods, their rolls, at least one; else
  its quantity; none, the line waits, "No quantity on its line to total"). A value for the line in all (the m² or metal
  for the order, rated power or hydrogen for the order, the rolls, the test cells) counts once. Every other statistic
  reads one value a line.
- [x] Which orders, for every order measure: `scope.type` (orders with a line of that type) and `scope.spec` { kind,
  key, axis?, v, def?, opts?, label } (a line of that type whose spec value is v: a size of one value, a choice (unset,
  or not one of its options, its default), a flag). For a spec measure, a spec value of a type read keeps to its
  lines; the other types', to the orders with one.
- [x] The kit (`kit/orders.js`): `ORD.specNumFields(kind)` and `ORD.calcFields(kind)` name the values with their units,
  one unit's or the line's (`per`), and the same value on another type (`like`: membrane m² on a CCM);
  `ORD.calcNum(P, line, calc)` works out the same numbers; `ORD.specUnits(P, line)` counts a line's units;
  `ORD.specFilters(P, orders, kind)` lists the spec values a type's orders have.
- [x] The sheet: Measure gains a fifth family, Product spec (Spec value; Worked out from the spec). Types and values
  lists the six types with their lines, each a tick and its value ("Read CCM lines", "CCM value"). The type the
  orders have comes ticked; ticking another picks its value like the first (membrane m² for the order, then the CCMs'
  membrane for the order). Values in two units are refused ("Membrane reads cm² and CCM reads m²: values from several
  types add up in one unit."). Every statistic is offered; the first follows the value (a Total for the line in all,
  an Average for one unit's). "Total of 2 order lines, 3 stacks" says the units counted, and a line's reading "2 stacks
  × 25 kW each". The KPI is named after it ("Total stack hydrogen made, for the order"; several types, "Total area for
  the order (membrane and CCM)"), in its unit, its readings keeping their digits (0.35 mg/cm²). Which orders gains Type
  ("Stack · 3 orders") and Spec value ("Cells: 22 · 1 order"; several types, "Membrane · Form: Roll goods · 1 order"),
  counted over the orders the KPI may count. The order's Read by names the value and lists its lines.
- Tests: pulled_kpis.cjs (seven orders by hand: membrane lines' thickness and width, the membrane for the order,
  anode metal, rated power for the order, filters by type, size, choice, default, option, flag and both; Totals of
  rated power, the area of each sample, roll width and rolls, a line with no quantity; membrane m² over membrane and
  CCM lines, filtered; every value worked out for a CCM, a stack and a system); test/orders.js (60 generated orders of
  every type with random specs: RD's values, fields shown, units, Totals, every type at once and filters against
  `kit/orders.js`, and calcNum against what the order sheet shows; 17 more mutants); sc_ord.js (Execution: rated power
  as an Average and a Total over Electrolyzers' stacks, hydrogen made kept to 22 cells, saved, moved by a spec change,
  the order's Read by; order value kept to 40 kW stack orders; membrane m² over Fuel Cell's membrane and CCM orders,
  two units refused, saved, moved by a quantity; Sales: five families); the browser e2e section "Orders: a key result
  reads a value worked out from a type's spec, kept to a spec value; the row is the engine's and moves when the spec
  does; a Total counts every unit; several types read as one".

## On the POs, or delivering them (November 14; row 7 of the canvas, boards 7.1 to 7.5)
Corey: "The KPI is reading the order input of sample area and count as the value rather than the target. In this
case, I wanted the order to set the target and the progress on delivering the order is the current value. Maybe we
need a revamp of the types of tracking for KPIs based on orders. Sometimes we want to track KPIs on POs (ex: secure POs
for x membrane area) or track KPIs on order progress (ex: produce x membrane area for POs or ship x membrane area)."
Decided: organized by what's tracked; the target due in the period (November 18: what the POs received in it ask
for, below); made from each technical update's count with its
date; a line counts up to what it ordered; delivered is what shipped once the delivery is accepted; value shipped,
invoiced and cash collected are stages of delivering them, backlog "Still to ship"; on the POs takes a typed target.
- [x] The engine (`rdcore.js`): eight more readings over orders. On the POs, `unitsOrdered` (each order's units, dated
  by its PO). Delivering them, `valueMade`, `unitsMade`, `valueDelivered`, `unitsDelivered` (each order) and `specMade`,
  `specShipped`, `specDelivered` (each line of the types picked, its share of the amount its spec gives: one unit's ×
  its units, or the line's). A line's units at a stage by a day (`ordLineDone`): made, the latest count technical
  recorded by then (`line.made.log`; a record from before the log, as of the order's finished date, else the day it
  was recorded), never less than what had shipped; shipped, each shipment; delivered, what had shipped when the
  delivery was received and accepted (rejected, none). Each at most the line's quantity (32 made for 30 count 30).
- [x] The period: what reached the stage in it (from its start, up to today), and what the line has due: its quantity
  less what reached the stage before the period, when its order is held to a date by the period's end (any time:
  dated at all). An order or line is listed when it has something due or moved in the period, whatever its PO date;
  one not due that made something counts it, with no target. Value is at the order's prices; units count catalog
  products and custom items (all lines when there are none); with a type or spec value picked, the new measures count
  only its lines.
- [x] The target, left blank, for a Total: what the items listed have due (`ordProgTarget`, mode `prog`; left out by
  hand, none of theirs). Other statistics read one value an item and take no target from the orders.
- [x] The technical update keeps each count with its date (`ORD.madeLog`, `ORD.madeLogNext`): a changed count is added,
  dated by the finished date, or today without one; a count cleared logs none made. The update says "So far 60 by Oct
  8. A new count is dated by the finished date, or today."; the order sheet "150 (60 by Oct 8, 150 by Oct 13)".
- [x] The sheet: Track first, in two groups (The orders, two ways: On the POs, Delivering them; How they go: On time,
  Getting paid, Requirements). On the POs and Delivering them pick an Amount (Order value, Orders, Units, From the
  spec; delivering them without Orders) and, delivering them, a Stage (Made, Shipped, Delivered; for value also
  Invoiced, Paid, Still to ship), the measure's description under them; the others list their measures. Every saved
  measure has its place: order value received is On the POs, value; value shipped is Delivering them, value, Shipped;
  a spec value or one worked out is On the POs, From the spec, whose list now holds both (worked out first; the first
  type's amount for the order picked). Delivering them: Total by default, items read "20 of 40 m²", their meaning
  "1 of 2 rolls made, latest Oct 9; held to Oct 16", the row's sentence "Total made, 2 order lines", the target hint
  "what 2 order lines have due this quarter, less what was made before it". On the POs: "yours to set; nothing in the
  orders says how much should be ordered".
- Tests: pulled_kpis.cjs (row 7's eight membrane and CCM orders by hand: 153.66 m² on the POs, 647 units and 600 CCMs;
  made 59.704 of 93.16 m², shipped 43.4 and delivered 43.175 of 94.16; any time and next quarter; one unit's area;
  value and units made and delivered; a type picked; left out by hand; the log and its fallbacks; rejected; capped);
  test/orders.js (made logs against ORD's; each order's value and units made and delivered in four periods and each
  line's spec amount made, shipped and delivered against the kit's own rules, with targets, exclusions, a type picked
  and several types; the save rule; 19 more mutants); sc_ord.js (Execution: delivering them, membrane m² made against
  42.5 m² due, the stages, saved, its drawer, technical's count on PO-1036 moving it, the order's own list; the
  technical update's log; Sales: every measure's place, on the POs with a target typed, units of a type); the browser
  e2e section "Orders: a key result delivering them: membrane m² made against what the orders due this quarter call
  for; technical's count moves it on the broker".

## Units, and reading several types: an audit (November 15)

Corey: "1. The KPIs units should be able to be changed. Ex: Sometimes m2 makes sense and sometimes cm2 makes sense.
2. Membrane area required with 'deliver on them' works for CCMs, but it does not recognize the membrane orders. We need
an audit of the cross order type KPI logic." Every step a KPI over several types takes, checked:

- [x] Which orders count (`pullOrderKeeps`): who (the orders this objective takes or delivers, or every order), the
  product, customer and process, a type and a spec value. Found: a key result on an objective that delivers CCMs counts
  only the orders it delivers, its default; membrane orders another objective delivers never counted, and the sheet
  said only "Membrane · no lines yet". Now each ticked type says where its lines are ("1 more CCM line on orders other
  objectives deliver: not counted", or "outside the product, customer or process picked"), with Count every
  objective's orders; lines with no type say so too ("3 lines on these orders have no type yet ... give their product a
  type in Planning").
- [x] A line's type (`ordLineKind`): its own, else its product's in Planning. Unchanged.
- [x] The value read for each type (`ordSpecFields`, the builder's `matchIn`): membrane's area each and its area for
  the order pair with a CCM's, unitized CCM's and MEA's; stacks' and systems' power and hydrogen with each other.
  Unchanged.
- [x] A line's value (`RD.ordCalc`, `ORD.calcNum`). Found: a membrane line's area came only from its sizes or its rolls;
  a membrane order taken by the m² with no sizes (every order before the spec, PO-1041's 40 m²) read nothing and waited,
  while CCMs, which carry their membrane's size, counted. Now a quantity in an area unit is the membrane for the order
  (m², cm², mm², ft², in², as people type them: m2, sq ft, square metres); roll goods' area each is one roll's (so a
  CCM's membrane area each reads roll goods too); a size still beats the unit. A line waiting says why ("No size or
  rolls in its spec, and not ordered by area (m², cm²)"). The order sheet's Worked out says "40 m², as ordered".
- [x] Units: values of several types in units of one kind (a CCM's area each in cm², roll goods' area in m²) are
  converted to the first type's, or the unit picked; of two kinds (µm and m²) they still can't add up. A number
  statistic of a spec value, one worked out, or a requirement's reading shows in any unit of its kind (area, length,
  volume, mass, power, current, voltage, current density, loading, pressure, hydrogen, water; `ORD.UNIT_SETS`): the
  target row's Unit becomes a choice, the readings, items, drawer and the target from the orders converted, never
  relabeled ("Total: in cm², converted from m²"). Saved as each type's factor (`pull.fields[i].k`) or the reading's
  (`pull.k`), with `pull.unit`; RD multiplies (`ordUnitK`); older KPIs carry none and read as before. Counts, shares
  and thresholds read the first type's unit.
- [x] Delivering them (`ordLinesIn`, `ordLineProg`): per line, as before; every process has its Delivered step.
- Tests: pulled_kpis.cjs (four orders: 25.85 of 41.65 m² shipped with the membrane ordered by area, 0.85 before;
  in cm²; a CCM's area each in cm² with roll goods in m², the same total; thresholds in the KPI's unit; area units as
  typed; a requirement's area total in m², its target too); test/orders.js (the unit table, the membrane's area, RD
  against ORD on membrane lines ordered by area, factors; 11 more mutants); sc_ord.js (Execution: PO-1041 by the m²
  waiting, then counted; the CCM order Electrolyzer delivers, said and counted with one click; shown in cm², saved,
  its row and drawer, edited back to m²; values in two units of one kind read together, of two kinds refused; a
  requirement's area total in cm² and back).

## The target is what the POs ask for (November 18)

Corey: "Still have an issue with KPIs based on orders. 'On the POs' membrane area current value is calculated correct,
but the 'delivering them' target value is incorrect. These numbers should be the same." The target left blank had
been what the orders held to a date by the period's end had due, less what reached the stage before it; on the POs
counts the POs received in the period. They part whenever a PO and its ship date fall in different quarters, an order
has no ship date yet, or work was done before the period. Decided: every stage of Delivering them aims at the figure on
the POs gives.

- [x] The engine (`rdcore.js`): a line's target (`ordLineProg`) is its quantity when its PO arrived in the period
  (`ordPoIn`; any time, every PO, dated or not), else nothing; what was done before the period no longer lowers it.
  Value is priced line by line to the cent, as order value received; a spec amount is the line's amount, as on the
  POs totals it; a line of no quantity (roll goods with their rolls) still asks for its amount and waits. Value or
  units shipped, value invoiced and cash collected (`ordPoTarget`, mode `po`, was `ordDueIn`/`ordDueTarget`): each PO
  of the period, its order's value (units shipped, its units). Picked by hand, a shipment or payment brings its
  order's PO. An order or line is listed when its PO arrived in the period or it moved in it.
- [x] The sheet: the track says "Left blank, the target is what the POs received in the period ask for, the figure On
  the POs gives."; the hint "what 2 order lines on the POs received this quarter ask for", "what 5 POs received this
  quarter ask for"; each item "1 of 2 rolls made, latest Oct 9; PO received Oct 5", one outside the period "PO
  received Sep 28, outside the period".
- One case still differs, by design of the measures: a product type picked, on an order that mixes types. Order value
  received reads the order whole, while value made and delivered read only that type's lines; units ordered reads only
  that type's lines, while units shipped reads the order whole.
- Tests: pulled_kpis.cjs (the eight Q4 orders: $649,400 and 56 units on the POs, every stage's target the same, picks
  and exclusions, a PO moved to September and one with no date; row 7: 153.66 m² on the POs and made, shipped and
  delivered aim at it, last quarter, any time and next; value and units; a type picked; roll goods with no quantity);
  test/orders.js (every stage's target against the PO rule on the generated orders and against on the POs, in four
  periods; spec amounts of every type; 13 mutants in place of 12); sc_ord.js (Execution: PO-1036 moved to September,
  PO-1042 held to January: on the POs 50 m², and made, shipped and delivered aim at 50 m²; the wording); the browser
  e2e: two sections check the target against on the POs over the broker's documents (749, from 747).

## A KPI pulled from a project, through the layers (December 17, claude/layers-across-apps.md, E-2 A)
- [x] It reads the project and every project under it, leaving out one tentative or dropped by a record of its own with
      all under it (the engine's `pullObjectives`; `projBranch` here); the Project list is a tree (", under X"); its words
      ("Roll-to-roll membrane scale-up and the 2 projects under it") and a hint name the projects it takes in.
- Tests: test/sc_lx_exec.js (Main), test/init_class.js (the engine).

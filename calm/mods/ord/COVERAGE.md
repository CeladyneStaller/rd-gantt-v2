# Customer orders (mods/ord): coverage

Scope: the three patches of the orders build plan (November 9; Proposal 2 of the "Sales & Execution: linking orders"
canvas, boards 2.0–2.7, 2.3b and 2.4b): orders and their steps (Patch 1), a tile and gates bound to each order with its
requirements as gate targets (Patch 2), and Orders as a key-result source (Patch 3, built in mods/pull and the engine;
see its COVERAGE.md). The Overview's review tables are untouched (a bound tile and gates show there as the objective's
own).

Engine: `kit/orders.js` (ORD), pure and loaded in every app after merge.js. Working days (Monday to Friday, no
holidays), step due dates, the current step, who is asked, status, money, shipped quantities, the Product spec
check, validation, what reopens agreement, and the merge of two versions of the document. Status comes only from
`ORD.view`, so every page agrees. Patch 2 adds the gates an order gets (`trackGates`), its requirements as targets
(`reqTargets`, with technical's agreed values over Sales' asked ones), making and refreshing them (`makeTracking`,
`refreshTracking`), keeping both sides in step (`snap`, `sync`) and stopping (`stopCounts`, `stopTracking`). A
dimension's sizes (November 10): `DIM_SHAPES`, `dimShape`, `dimAxes`, `dimWords`. Area and volume (November 12):
`DIM_CALCS`, `dimCalcs`, `calcInfo`, `calcWords`, `calcUnits`, `lenUnit`, `calcReadings`, `calcAll`. Tracking rules
(November 10): `normRule`, `ruleFor`, `trackPlan`, `applyTracking`, `previewTracking`, `stageNow`, `tilePlan`,
`canEditRule`. Tests: `test/orders.js` (headless, 311 checks), then 83 mutants (small breaks of the engine) that the
checks must catch.

Data: one shared document, `orders` (`{ v, seq, processes, orders, tracking }`, maps keyed by id; `tracking` holds
each delivering objective's rule per order process, and an order its own in `order.tracking`). `REPAIR.orders` repairs
additively: unknown fields are kept. The portfolio gains `objective.orders = { takes }` or `{ delivers, productIds }`
and `product.orderProcessId`, both additive. A 412 merges order by order and field by field (`ORD.merge` with
`MERGE.three`); a new order whose number the other editor took moves to the next free number and the notice says so.

Where: the Orders tab (slot `orders`) on objectives that take orders (Sales) or deliver them (Execution); sheets
`ord.order`, `ord.add`, `ord.answer`, `ord.approve`, `ord.ship`, `ord.mark` (manual | deliver | invoice | pay),
`ord.procs`, and for tracking `ord.rule`, `ord.custom` and `ord.align` (slot `sheets`, and `mine-sheets` in My
Projects); Settings › Order processes (Sales); Needs you in My Projects (slot `mine-needs`); Planning's Edit objective
and Edit product sheets and Structure tags (mods/ped, mods/pst); the kanban's stage captions and moves (mods/kb).
Tests: `test/sc_ord.js` (60 steps on the Sales, Execution, My Projects and Planning sample boards, clicking the real
controls).

## Planning
- [x] Edit objective: Customer orders — "Takes orders" on a business objective; "Delivers orders" and the products
  it delivers on an R&D objective. Only the CTO and CEO change it. Switching it off while open orders depend on it is
  refused, naming how many and where to move them (Change order in Sales, Delivered by).
- [x] Edit product: Order process — which process new orders for it start with; Product type (November 13).
- [x] Structure: "Takes orders" / "Delivers orders" tags on objective rows.
- [x] Moving an objective between divisions keeps both flags as drafted; only R&D objectives are offered as deliverers.

## Sales
- [x] Orders tab only on an objective that takes orders: Open / All, each order's value, current step with its
  status (on track, at risk, off track) and what is next, with who is asked.
- [x] Add order — customer, customer PO, received date, file links; numbered lines (a catalog product and model, or a
  custom item that isn't in the catalog, such as one made to order: Add product, Add custom item, or Custom item under
  Product; quantity, unit, unit price, and a note on each line) and the total; payment terms; requested ship date with
  its firmness (Need, Want, Tentative, or ASAP with no date: the date is required only for Need); typed requirements
  from the Add requirement menu (KPI, dimension, sample count, pass or fail, document), each on every
  line or on the lines picked (Applies to), with the Product spec check against the models on its own lines; who
  delivers it (R&D objectives switched on, matching products first) and which process (Built to order once a custom
  item is on it); the dated steps before saving.
- [x] Custom items, line notes, requirements by line, ASAP (November 9, after Patch 3): a custom item is a unit
  wherever units count (samples per unit, a dimension on every unit, Units shipped); a note doesn't reopen agreement,
  another custom item or other lines for a requirement do; a line removed comes off the requirements that named it,
  and one left on no line can't be saved; ASAP takes no date, technical proposes the earliest, and a slip past it is
  at risk. Technical reads each line, numbered, with its note and the custom items marked, and which line each
  requirement is on; the gate's targets are named for their lines ("Leak test · line 2").
- [x] A dimension's sizes (November 10): Dimensions › Single dimension, Length / width, or Length / width / thickness.
  Several sizes share how they're specified (± tolerance, At most, At least, Min / max) and Checked on, and each has
  its own values and unit, a row per size. Switching shape carries the single size into the length and back where the
  other is blank, and keeps the other sizes while the sheet is open. Each size needs its value (and its tolerance, or
  its limits the right way round); each is checked against Product spec on its own ("Membrane length", else the spec's
  "Length"), so the check counts measured values; the Target and Product spec cells take a line per size. Another
  value or unit for any size, or another shape, reopens agreement.
- [x] Area and volume (November 12): under the sizes, Also check › Area (L × W), and with a thickness Volume
  (L × W × T), each ticked on its own with its unit (the length's own squared or cubed, or mm², cm², m², in²; µm, mm,
  cm, m, in and ft convert; sizes whose units aren't lengths multiply as typed, in "cells²" or "cm·kg"). Each says
  its target as it is ticked: the sizes' limits multiplied, the smallest by the smallest (a limit below zero counts
  as zero), their nominals giving its nominal ("59,501 to 60,501 mm² (60,000 nominal)"); at most and at least
  multiply the one limit. Ticked before the sizes are in, it waits for them. A shape without the thickness offers the
  area alone; what is ticked stays while the sheet is open. The Target cells take a line each after the sizes,
  wrapping only before "to" and before the nominal. Ticking, unticking or another unit reopens agreement; nothing
  ticked reads as before.
- [x] The order sheet: facts, lines, requirements, steps with due, expected and done dates, files, history.
- [x] Delivered with acceptance, Invoiced, Paid; partial payments leave the balance open; full payment closes it.
- [x] Change order: a change to lines, ship date, firmness or requirements reopens agreement (price alone does not).
- [x] Cancel with a reason; technical is asked to confirm stopping.
- [x] Settings › Order processes: Built to order and From stock seeded; steps with team, done when, due rule
  (working or calendar days from the PO, ship date, delivery or invoice, with terms) and Approved by (the objective's
  lead, the CTO, the CEO or a named person). Sales leads, the CTO and the CEO edit; open orders keep their steps.
- [x] Header search finds an order by number or customer. Read-only and signed-out pages only read.

## Execution
- [x] Orders tab only on an objective that delivers orders: waiting on us or on Sales.
- [x] Answer agreement: agree, agree with deviations, push back (reasons required); requirements against Product
  spec; agreed ship date (later than a Need date is a deviation). With an approver, the answer waits for approval;
  an approver who answers approves at once.
- [x] Built and tested marked by hand with a report link; an expected date pushes the expected ship date.
- [x] Record shipment: partial shipments count; Picked and packed for From stock.
- [x] Skip a step with a reason, and undo it. Confirm stopping a cancelled order.

## My Projects
- [x] Needs you: agreements due, approvals, deliveries to confirm, invoices and payments to record, each opening its
  sheet. An approver who owns neither objective (the CTO, say) approves or sends back with a note here.
- [x] Each person acts on their own side only; every step records who marked it, so the Hub sign-in is needed.

## The tile and gates bound to an order (Patch 2)
- [x] Answer agreement › Tracking in Execution (board 2.4, by rule since November 10): what the order's rule makes
  with this answer, each gate with its workstream, date and what passes it, and where its tile starts. With no rule
  saved, as before rules: gates in a new independent workstream named for the order, one per technical step
  (Technical agreement, the step marked by hand that carries the requirements, Shipped), and a tile on the objective's
  first board (a stage named like Agreed and a swimlane named like Customer orders first). An order is tracked once.
- [x] Agree with deviations › Agreed targets: a KPI's or dimension's value technical can meet. The gate gets the agreed
  value; Sales still sees what was asked (the order sheet adds "Agreed ≥ 28 bar"); with no text typed, the deviation
  is written from the agreed values. A dimension of several sizes takes its agreed values under each size, and only
  the sizes that changed are named ("Agreed T 50 ± 3 µm"; "Membrane - Thickness 50 ± 3 µm, not 50 ± 2 µm").
- [x] Requirements become targets on the carrying gate: a KPI as is (statistical read counts from its sample count);
  a dimension as one statistical target per size (November 10), named "Membrane - Length", "- Width", "- Thickness"
  when it has several (a single size keeps the requirement's name): ± and Min / max as the average reading within the
  range, At most and At least as the largest or smallest reading; read on every unit or on its sample. Its area and
  volume (November 12) are targets of their own beside the sizes, "Membrane - Area" and "- Volume", read the same way
  against the sizes' limits multiplied (as agreed: a deviation on the thickness moves the volume, and the deviation
  and the gate name it). Their readings are worked out inside every change, before gates are checked: each size's
  current batch, oldest first, pairs in order (the nth length with the nth width, and thickness: one unit), as many
  as the fewest, dated by the last of them; a reading that no longer pairs goes, and one posted by hand is replaced.
  Nobody posts or removes them: the row says "Worked out", its value opens the readings to look at, with "Worked
  out: each unit's length × width, from their readings. Post those instead." (Execution, Sales and My Projects);
  Connect data doesn't offer them. The average can
  hide one unit out of tolerance; that was the choice. Pass or fail and document as binary; a sample count supplied to
  the customer as a count of samples. Targets from the order are changed on the order: their editor and delete say
  so.
- [x] Both ways: the agreement and shipped gates follow their steps (approval included, Stage-gates can't mark them);
  passing the carrying gate (by its targets or by hand) marks its step done, un-completing it reopens the step, and
  marking or un-marking the step on the Orders tab passes or un-passes the gate. Moving a gate's planned date moves its
  step's expected date (never the agreed one), and an expected date set on the order moves the gate.
- [x] The tile shows the order's lines and where shipping stands. Without stages (tracked before November 10, or by a
  rule with none): dropped in its board's last stage it opens Record shipment instead of moving; a partial shipment
  leaves it where it was ("Shipped 1 of 2"); every line shipped moves it to the last stage. Its editor refuses the
  last stage before everything has shipped. With stages, see Tracking rules.
- [x] Answered again after a change: the open gates move to the new dates; targets change, are added or are removed
  (with their readings). A size kept keeps its target and readings; a size dropped goes with its readings. A ± or
  Min / max dimension bound before November 10 (a largest and a smallest target) becomes its one target, keeping the
  largest's readings; the smallest, which read those same readings, goes.
- [x] Later: "Track it now" in the order's Tracking in Execution, right under Technical agreement, once its rule
  starts it: agreed, answered and waiting for its approval (the agreement gate waits for it), the agreement step
  skipped, by hand or on its own (a From stock order of catalog items: until November 10 such orders could never be
  tracked), or any time under a rule that starts when the order arrives. A tracked order gets what it lacks: "Add its
  tile" once its objective has a board, "Make its gates again" if they were deleted on Stage-gates (made again where
  the rule puts them). A gate whose step is already done passes at once.
- [x] Cancelled: when technical confirms stopping, the tile and the gates not yet passed go, with their targets and
  readings (asked first, with counts); passed gates stay as a record.
- [x] Sales can't write Execution's documents: an approval given there moves the order on at once, and the agreement
  gate passes at the next change made in Execution or My Projects.

## Tracking rules (November 10; canvas row 3, boards 3.1 to 3.4)
- [x] A rule per delivering objective and order process, kept in the Orders document (`tracking[objective][process]`)
  so it moves with the objective, set on Execution's Orders tab (Set a rule, Edit rule; sheet `ord.rule`) by the
  objective's owners and its division's leaders, the CTO and CEO anywhere; others see it read-only (See the rule).
  Start: when technical agrees, or as soon as the order arrives. Gates: each order's own workstream, a workstream per
  step ("Orders · Built and tested", every order adding a gate to each), one shared workstream picked or named (one
  gate per order, passing when it ships and carrying the requirements, or a gate per step), or no gates. Steps: only
  technical steps can be gates (decided: Sales' never); untick one and it makes none; the step whose gate carries the
  requirements; the tile's stage while the order is at each step. Tile: on a board, one lane or a lane per customer.
- [x] Order gates are independent and count in Gate health like any gate (decided). A gate that follows the agreement
  or the shipment never passes by its targets (`REPAIR.followsStep`, on load and after every change).
- [x] Custom tracking (decided): a tick box on the order, and on the answer, opens the same choices for that order only,
  starting from the rule's (sheet `ord.custom`), tracked now or when technical agrees. Unticked, it follows the rule
  again, asked first when its gates move.
- [x] New orders follow the rule: tracked with the answer, or, when nobody answers here (agreement skipped, a rule
  that starts on arrival), at the next change made in Execution or My Projects, once (`order.tracking.madeOn`). A
  changed rule never moves an order: the Orders tab says how many open orders aren't tracked as the rule says, and
  Review brings the ticked ones in line (sheet `ord.align`), their gates moving with their dates, targets and readings,
  a workstream left empty removed, the tile to the stage of its step. The Tracked column says how each is tracked:
  by the rule, custom, or from before the rule. Sales sees the rule and whether it's tracked, read-only.
- [x] The kanban: each stage says which order steps it stands for. Marking a step moves the tile to the next step's
  stage; dragging the tile into it marks the step it leaves after reading its targets (Mark anyway takes a note, which
  the gate keeps; Keep it leaves it), into the shipped stage opens Record shipment, and back reopens the step, asked
  first. Two stages at once, or back past an answer, are refused with why; a stage tied to no step moves freely. The
  tile editor follows the same rules. A step with no stage leaves the tile where it was dropped.

## Orders as a key-result source (Patch 3)
- [x] A key result reads the orders (board 2.7): shipments on or before the agreed date, order value received, units
  shipped, orders agreed within N working days, invoices paid within terms, cash collected; counted for the orders its
  objective takes or delivers, or every order, by period and product. Nobody posts readings for it. Built as an orders
  mode of pulled KPIs (mods/pull) and the engine's orders source (`rdcore.js`), whose rules `test/orders.js` checks
  against ORD.
- [x] Who: the objective's owners when it takes or delivers orders, and its division's leaders (the CTO and CEO
  anywhere).
- [x] The Hub has no Orders document: there these KPIs read no value and their key results score without them.

## Key results from the orders (November 10, Patch B; canvas board 4.2)
- [x] The Orders tab: a tick per order for its objective's owners (when it takes or delivers orders) and leaders,
  where its key results are written (Sales: business objectives; Execution: R&D); a bar with the orders ticked and
  their value, Clear and Use in a key result.
- [x] Use in a key result (ord.usekr, wide): a new key result or an existing one; read as milestones, one per order,
  or a KPI on just these orders (Add KPI with only them ticked, complete and on time to start, any period). For
  milestones: what finishes a step (a kind of step every ticked order has, or a step of each by its id, such as
  Passes Built and tested), weight equal or by value, credit when done or by units shipped (or the amount paid);
  the steps it would make with their due dates, what each order is at, weight and credit, the progress and pace,
  and the other weighing for comparison.
- [x] A step follows its order (`orderId`, `orderAt`): RD.milestoneLiveSteps works out its completion (and its
  weight by value: the order steps share what they would have had as blanks, by value) wherever the Orders document
  is loaded; after every change the hook saves the completion, the date due and the weights by value into the key
  results written here, and removes a cancelled or deleted order's step, so the Hub and the broker read the same.
- [x] The order sheet lists the key results that read it, in both apps (KPIs reading orders, with the order's own
  reading, and milestone steps, with their weight and credit); Leave out asks for a reason and takes the order out of
  that one key result (a KPI's exclusion or picked list, with the reason in `pull.why`; a step removed, the reason in
  the key result's `leftOut`); Read again undoes it. The order itself doesn't change. Use in a key result there too.
- Tests: test/sc_ord.js (Execution: milestones that follow the orders, by value, the order's list, leave out, a
  cancelled order; Sales: a KPI on just the orders ticked, milestones done when paid, a KPI following every order
  left out by hand); pulled_kpis.cjs and test/orders.js (the engine, against ORD, with mutants); browser e2e section
  "Orders: two orders ticked in Execution become a key result's milestones; Sales lists it on the order".

## What's behind a key result that reads the orders (November 10, Patch C; canvas board 4.3)
- [x] Opened, a key result whose KPIs read the orders shows the orders behind them (ORDERS.krViews, drawn by
  `part-krviews.html` under its KPIs), each from that KPI's own reading, so it shows the orders the KPI counts:
  - order value received (a total): each order a segment toward the target, as the POs arrived, the biggest labelled,
    the rest summed, and today's pace above the bar;
  - value shipped, invoiced, cash or backlog: the period's money from booked to shipped, invoiced and collected, one
    scale, with the gaps named (backlog, shipped but not invoiced, owed and overdue);
  - invoices paid within terms, amount owed or overdue, days to get paid: the invoices behind it (invoiced or due in
    the period), each within terms, paid late, overdue, waiting or due next quarter;
  - shipments or orders on time, working days late, forecast slip, lead time: a line per order from PO to shipped
    complete (the date held to, part shipments, shipped on time or late, late and expected-late spans, the expected
    date, today), and the open orders held to dates after the period below a line;
  - requirement reading or met: the readings per order, a column per numeric requirement against its target, and
    every requirement met; a size, an area or a volume picked reads that one (November 12: "Membrane, area", with
    its target).
  Each order opens from the views. Milestones from orders show their own table (Patch B).
- Tests: test/sc_ord.js (Sales: the bar, the money, the invoices, the timeline, a late shipment; Execution: the
  requirement readings, this quarter and any time); browser e2e: the money view under value shipped.

## Orders by product type, Patch 1 (November 13; canvas row 5, boards 5.1 to 5.9)
The sheet kept today for membrane orders (Orders_Info: New Order, Technical, Fulfillment) carried field by field into
New order, the technical update and Record delivery, with each type's analogs; PO numbers made from the customer,
what's ordered and one counter.
- [x] Planning, Edit product: Product type (membrane, CCM, unitized CCM, MEA, stack, system, or none); left empty, no
  type is stored. A product with no type reads as before everywhere.
- [x] Add order: What's ordered, five cards (unitized CCM and MEA share one, with a Build choice). A card picks line
  1's type and lists its products and those with no type yet; picking it again clears it; a typed product picked sets
  it; a product of another type leaves line 1. The unit follows the type (samples, pieces, stacks, systems) unless
  typed by hand; custom items and untyped products take the order's type.
- [x] PO number: the customer's code, the type's code and the next number (TAM-MEM-1052), built as the sheet fills
  ("···" for what is missing); fixed once added. A new customer is asked for its code: its first three letters,
  refused when another customer has it, with free letters offered (Ridge Hydrogen: RDG). Without a type, the order
  is PO-#### until its product has one.
- [x] The order sheet kept today: point of contact, order date, desired ship date, shipping address and country (the
  exporter ref is flagged abroad), order notes, the customer's requirements in their words, and each typed line's
  dimensions (a sample's size, a CCM's membrane and active areas, a frame, its window and thickness, a stack's
  height, footprint and weight, a system's footprint and shipping weight), its area worked out (each, and m² for a
  membrane order). Sizes are numbers above 0; a changed dimension reopens agreement; cleared fields are removed.
- [x] Orders already added take the new format with their number kept (PO-1043 is RID-STK-1043) once their customer
  and type are known: the first page that writes the Orders document saves them, and every change numbers any still
  waiting. Search finds an order by the old number too. Tiles, workstreams and gates named with PO-1043 follow.
- [x] Settings › PO numbers: the format by example, customer codes (orders each; unused proposals named), type
  codes; codes are 2 to 6 letters or digits, never shared. A changed code is for new orders only. Sales leads, the
  CTO and the CEO edit; others view.
- [x] Orders tab: each order names its type; chips filter by type card once an order has one.
- [x] Technical update (Execution, from the order sheet): from the order (quantity, dimensions, the customer's
  words, the requirements); per line what was made: names from the PO number for samples, CCMs and MEAs, counting on
  across lines (TAM-MEM-1052-01 to -10), their own serials for stacks and systems; number made; the process record in
  place of the blade height (blade height; coating and blade heights; frame lamination and bonding press; cells and
  compression; control software and stacks fitted); dimensions as made; notes; the finished date (Samples finished,
  Factory test passed …) marks the step done by hand once the order reaches it (not with targets unmet); the ship date,
  exporter ref, carrier and tracking ship what is left once the order reaches Shipped. The order sheet shows it.
- [x] Record shipment takes an exporter ref. Record delivery (fulfillment): what shipped, the date received, who
  received it, the condition on arrival, the shock and tilt indicators for stacks and systems, proof of delivery,
  and the customer accepts, accepts with notes, or rejects (a reason required): a rejection leaves Delivered open,
  turns the order off track and says why; recorded again, it is delivered.
- [x] Two new customers given one code at once: theirs keeps it, this page's takes free letters, and its new orders'
  PO numbers follow (ORD.merge); a renumbered order's PO number takes its new number; the notice names both.
- Tests: test/orders.js (types, codes, numbering, fixed numbers, dimensions, names, a rejected delivery, renamed
  tiles, merges; 20 mutants), rdcore's copy of a rejected delivery (with a mutant); test/sc_ord.js (Sales: untyped,
  Add order by type, the cards, Settings › PO numbers, Record delivery; Execution: the technical update for a stack
  and for samples; My Projects; Planning: Product type); browser e2e "Orders by type: PO numbers, the order sheet’s
  fields, the technical update and the delivery".

## Orders by product type, Patch 2 (November 13; boards 5.2 to 5.6)
Each type's build spec on New order, the values worked out from it, the checks it makes and how it ships.
- [x] Add order › Spec: each typed line's spec in its type's groups. Membrane: form (samples cut to size, or roll
  goods: roll width, length per roll, rolls), thickness ± tolerance, construction, EW, ionic form, what it's for,
  radical scavenger, recombination layer, retained samples. CCM: what it's for, the membrane (catalog or the
  customer's), membrane and active areas, registration, anode and cathode (catalyst, loading ± tolerance, ionomer),
  test cells (count, voltage at a current density). Unitized CCM and MEA: the CCM's groups, the frame (material,
  thickness, adhesive, outer size, overlap, window, offset, drawing) and the thickness; an MEA adds its diffusion
  layers (contact resistance too) and assembly (bonded or loose, seal). Stack: rating (cells, active area, current
  density, rated power, cell voltage, outlet pressure, temperature, differential or balanced, H₂ in O₂), dimensions,
  built with, interfaces, factory test (protocol, runs per stack, leak test pressure, witnessed), warranty. System:
  capacity, hydrogen delivered, utilities, site (indoors or out, enclosure, footprint, weight, ambient, altitude,
  hazardous area, the codes: NFPA 2, ISO 22734, UL, ASME, CE), controls, scope, delivery.
- [x] What the boards mark needed and isn't given is listed under the line ("Still to give: … Technical needs them to
  build it."); it doesn't stop the order. Numbers are numbers (above 0 unless any number fits, as a temperature);
  a choice must be one of its choices.
- [x] Worked out as Sales types: a membrane's area each and m² for the order, or the rolls' m²; a CCM's areas, the
  active share, the catalyst-free border, the membrane's m², the anode and cathode metal (loading × active area, each
  and in all); a frame's window; a stack's rated current, the hydrogen it makes (I·N/2F, kg/day) and its power at the
  voltage limit; a system's hydrogen a day and the water it takes.
- [x] Ships as: membrane (carrier film, interleaf, packing), CCM (packing, pieces a bag), unitized CCM and MEA
  (packing, sealed), stack (wet or dry, shock and tilt indicators), system (transport).
- [x] Checks from the spec: what can be checked makes a requirement (a loading within its tolerance, an area with its
  worked area, registration, test cells; a stack's power, cell voltage and H₂ in O₂ on its factory test runs, its
  outlet pressure, height and leak test, its report; a system's hydrogen a day, specific energy, purity, delivery
  pressure, its factory acceptance test, its documents and the certificates for the codes ticked), ticked by default. Unticked, it stays listed and isn't checked. Its id is the line's and the check's, so the
  agreement and the targets keep it across changes. Requirements typed in follow, as before.
- [x] Technical agreement on a From stock order: skipped with only the checks from the spec; asked once a requirement
  is typed in, or a spec value is off the model's catalog spec. A change to a line's spec or how it ships reopens
  agreement.
- [x] A line whose product has no type (a custom item too) picks its own; its unit follows.
- [x] Choices read in full in sentences (Balanced pressure, Not witnessed, Mounted on its side).
- [x] The order sheet's Spec (by group, worked out, ships as); Execution's answer shows each line's spec and how it
  ships; the Orders tab's line reads the spec's few words (22 cells · 300 cm² · 30 bar).
- [x] Technical update: each requirement with its result, read from the order's targets (Met, Waits, Not met); an
  order not tracked yet says where its results will come from.
- Not yet: checks from the catalog values Product spec holds (conductivity, crossover), Type under a KR's Which
  orders, the active area's shape and position, metal at market. Systems' milestone invoices, factory and site
  acceptance: Patch 3, below.
- Tests: test/orders.js (each type's fields, what's worked out, the checks and their ids, the agreement on a From
  stock order, words, validation, what reopens agreement; 20 mutants), rdcore's copy of the agreement skip (2
  mutants); test/sc_ord.js (Sales: a stack, a From stock membrane, a custom CCM with an MEA line; Execution: the
  answer's spec and each result); browser e2e "Orders by type, Patch 2: a stack's spec, its checks and how it ships on
  the broker; Execution answers from the spec and sees each result".

## Orders by product type, Patch 3 (November 13; board 5.6)
A system's payment schedule, each milestone its own invoice (30% with the order, 60% on shipping, 10% at site
acceptance), and factory acceptance, installed and site acceptance as steps. Any order can split its invoice.
- [x] System with site acceptance: a third process, joined to an Orders document once (`seeded.system`; deleted later,
  it stays deleted): PO received, Technical agreement, Built, Factory acceptance (it carries the requirements, so its
  gate takes the targets), Shipped, Received at site (Sales' delivery), Installed, Site acceptance (technical, by
  hand), Paid. No Invoiced step: its schedule is 30/60/10. A system whose product names no process goes on it; one
  that names Built to order (the sample's Tera system) stays there until Planning changes it.
- [x] Add order and Change order › Payment schedule: one invoice, as before, or Split into milestones; each milestone
  picks the step that sends its invoice (any but Invoiced and Paid), a share and its amount (to the cent; the last
  takes what is left). Shares above 0 adding up to 100%, one milestone a step; said in red until they do, and not
  saved. A milestone whose invoice is sent is fixed; One invoice instead is offered until one is. The schedule is
  money: it reopens nothing ("Changed: payment schedule"). Orders on a process with a schedule start with it.
- [x] The order sheet › Invoices and payments: each milestone, its amount, its invoice (to record once its step is
  done, else when), when it's due, its status (Not sent, Due, Overdue, Paid), Record invoice and Record payment.
- [x] Record invoice for a milestone: its amount offered, due on the order's terms, kept on the milestone. Record
  payment: the open invoice it pays and what is left on it; a payment pays the invoice it names, then the oldest open;
  Paid is done once every invoice is paid; Invoiced (on a process that has it) once every milestone is invoiced.
- [x] Sam is asked for each milestone's invoice once its step is done and for its payment once it is due within 2
  working days (Orders tab, My Projects); an overdue invoice puts the order at risk and says so.
- [x] Technical update on a system: one date (Factory acceptance passed) marks Built and Factory acceptance, each with
  its targets met; Shipped as before; On site, Installed and Site acceptance passed, each by its date once the order
  reaches it (after Sales' receipt at site); steps done read as done. Record delivery on a system is the receipt at
  site and says what technical records next and the invoice it sends; Installed and Site acceptance have no action
  for Sales.
- [x] A gate passed by its targets (Factory acceptance's) marks the steps done by hand just before it, still open
  (Built), on its date; their gates follow. Site acceptance's gate marks Installed with it, never the receipt at site.
- [x] Key results that read the orders: the invoice measures (paid within terms, invoiced, owed, overdue, days to paid)
  count each invoice of a schedule; cash collected follows each payment. rdcore.js keeps its own copy.
- [x] One of a unit reads in the singular (1 system, 1 sample).
- Not yet: metal at market; a process's default schedule edited in Settings; a target for site acceptance itself.
  Pages from before Patch 3 read a schedule's order as one invoice.
- Tests: test/orders.js (the System process and its seeding, schedules and amounts, readiness, allocation, needs,
  checks on saving, merges, the system's dates and gates, a gate marking the steps before it; rdcore's copy against
  ORD with mutants); test/sc_ord.js (Sales: a system's schedule edited, an invoice and part of its payment; any order
  split, a sent milestone fixed; the receipt at site; Execution: the technical update on a system, on site; My
  Projects: each invoice asked for); test/sc_exec_live.js (a blank document's three processes); browser e2e "Orders by
  type, Patch 3: a system on System with site acceptance, its schedule, each invoice and payment; technical records
  the site steps".

## The Orders app (November 15, row 6 of the canvas, boards 6.1 to 6.6)
The app itself is `apps/orders` (its figures from `ORD.facts`, `rollup`, `typeRollup`, `csvRows`, tested in
`test/orders_app.js`; its screens in `test/sc_oa.js`, its live build in `test/sc_oa_live.js`). What this module adds for it:
- [x] Rights in the Orders app: what a person may do in Sales or Execution on the orders of their own objectives,
  and a lead's on the division's objectives, the CTO's and CEO's on any (`rights`, `APP === 'orders'`). It writes the
  Orders document and EXEC-* (`writesOrders`, `execWritable`).
- [x] Money for Sales and leaders only (`seesMoney`, `hideMoney`): the CTO, the CEO, every lead and the owners of an
  objective that takes orders. For everyone else the order sheet drops prices, totals, the facts' Value, invoices,
  the payment schedule and the money in its history; Approve drops the value; the overview's attention list drops an
  overdue invoice as a reason. Sales and Execution show money as before.
- [x] Add order in the app (`openAddApp`, `takeOpts`, `takesVM`): "Who takes it, and who delivers it" first, Taken by,
  in Sales listing the objectives that take orders the person may add for (their own, their division's, any for the
  CTO and CEO; one is picked for them), then Delivered by, in Execution. Saving without one says "This order needs the
  objective that takes it."
- [x] No objective (November 18, `freeHand`): the CTO, the CEO and leads may pick "No objective" on either side (the
  first choice; none to start with when no single objective is theirs). The order shows in the app only; on a side no
  objective has, any of them acts (`rights`), the sheet says "No objective" / "The CTO, the CEO and leads", its
  tracking "No Execution objective delivers it, so it isn't tracked there", the row "Waiting on technical · the CTO,
  the CEO and leads" and Add order's toast who is asked to agree. Change order picks the objectives later and its
  history says so ("taken by …"). Order again is on every order for them, never counted as a step of it.
- [x] Order again (`orderAgain`, from a row's menu and the order's sheet): a copy of the customer, contact, address,
  lines with their spec and how they ship, and the requirements (the customer's own words too); the customer's PO
  number, files, the ship date and notes emptied, today's order date, the same Sales objective if the person may add
  for it; the sheet says "Copied from …".
- [x] The order's sheet links to each objective ("…, in Sales", "…, in Execution", handing the objective over).
- [x] `whereWords` (where an order is, who it waits on) and `rowActs` (a row's menu: open it, the person's own next
  step, confirm a deviation, confirm work stopped, the technical update, change, order again, cancel; Open in Sales and
  Open in Execution) for the app's table; `viewOf` shares the order's view with the app.
- [x] Settings › Order processes and PO numbers in the app (`part-settings.html`, slot `settings` only in Sales); the
  module's sheets in the app's slot `orders-sheets`.
- [x] Import CSV (November 18; the app's `oa.import` sheet over `ORD.csvParse`, `importMatch`, `importPlan`,
  `importApply`, tested headless in `test/orders.js` with 30 mutants): for the CTO, the CEO and leads.
- [x] The technical update in Import CSV and Export CSV (November 18, later; `IMPORT_TECH`, `importSizes`,
  `techSteps`, `finishedOf`, 24 more mutants): a line's names, number made, process record, dimensions as made and
  notes on production, matched by the names the update shows them by (Notes on the CCMs, CCMs finished, Transfer
  press); the finished date marks the steps done by hand before shipping and dates the count; a system's Installed and
  Site acceptance by their own dates; the shipment's exporter ref. A value a line's type doesn't keep, or that isn't a
  number or a size, is said and left out; a line with no such sizes keeps "Dimensions as made" as words. The sheet
  lists the technical columns read, the rest on asking.
- [x] Deleting orders (November 18; `canDelete`, `openDelete`, `deleteVM`, `deletedLog`, the shell's Select;
  `ORD.deleteOrders`, `ORD.deletions` with 7 mutants): the CTO and the CEO only, in the Orders app. The sheet lists the
  orders, says what goes and what stays in Execution, cautions about open and invoiced ones, and waits for the tick;
  the tile and open gates go as when work stops; the counter keeps the numbers; Settings › Deleted orders logs who,
  when, which and why. A deletion merges on a 412 (another editor's change kept, their deletions too); deleted here
  and changed there is a clash, and theirs is loaded.
- [x] Ship Out Samples and sorting and grouping on Ordered and shipped (November 18; the app's `oaShipVM`,
  `oaColsVM`, `oaTableGroups` and saved views over `ORD.gridOf`, `sortBy`, `groupBy`, tested headless in
  `test/orders_app.js` with 18 mutants): `whereWords` also gives `stage`, the step an order is at (its last once done)
  with no date, which Group by uses for Where it is. Later that day: the columns' order (`oaColsVM`'s list, dragged or
  moved), up to three sort levels (`oaLevelsOf`, `oaClickSort`, `oaLevelsVM`, `ORD.sortByAll` with 2 more mutants)
  and folding headings (`oaFoldVM`), all saved.
- [x] Ship Out Samples' cells changed in place (November 19; the module's `cellOf` and `setCell`, the app's
  `oaCellStart`, `oaCellSave`, `oaCellEd`): Sales' fields through Change order's own save (`orderDraft`, `saveAdd`
  inline: its checks, history and reopening, no sheet), technical's through `ORD.setTech` and `ORD.setShipText`
  (tested headless in `test/orders_app.js` with 11 mutants); `ORD.reopens(before, after, P)` takes the checks the
  spec makes as the order's already (1 mutant in `test/orders.js`). 38 mutants of the module and the shell, all
  caught by test/sc_oa.js.
- [x] PO numbers by customer (November 19; the engine's `perCustomer`, `custNos`, `custNext`, `findRef`, `renamed`,
  `renumberPlan` and `renumber`, numbering, merge, import and deletion by customer, tested headless in
  `test/orders.js` with 40 mutants; the module's `renumSummary`, `openRenum`, `renumVM` and the sheet `ord.renum` in
  Settings › PO numbers, Add order's preview, the PO numbers sheet's words, key result steps renamed in
  `syncMilestones`; the app's `?order=` by `ORD.findRef`). 30 mutants of the module and the shell, all caught by
  test/sc_oa.js, test/sc_oa_live.js and test/sc_ord.js (Execution).
- [x] A long cell in full, and rich production notes (November 19; the engine's `richOf`, `richPlain`, `richHas`,
  `richWrap`, `richList`, `richEnter` and the grid's `rich` column kind, tested headless in `test/orders_app.js` with
  30 mutants; the module's `richVM`, `richEd` with `richSel`, `richSeen` and `richKeep` for where the box is,
  `richRows`, part-rich.html and part-rich-bar.html in the technical update and on the order; the app's `oaRows`, a
  long cell's two lines and `oa_xcell`, `oaReveal`, and the rich box in `oaCellEd`). 71 mutants of the module, the
  shell and the templates, all caught by test/sc_oa.js and test/sc_ord.js (Execution); 3 more caught only in a
  browser, by the e2e below: a grown cell scrolled into sight, a toolbar button never taking focus from the box, and
  the caret placed before the next key is read (a timer in its place loses to a key typed straight after Enter or
  Ctrl+B; the e2e runs the page's timers 60 ms late to show it).
- [x] Correcting a completed order (November 19; the engine's `fixRecords`, `fixApply`, `stillOpen`, `fixWords`,
  `fixNote`, `fixDay`, `fixMoney`, `fixTxt`, `techText`, `techWords`, `refAfter`, `reref`, `logFix`, `fixLog` and the
  log merged as the deletions' is, tested headless in `test/orders.js` with 80 mutants, all caught; four checks that
  changed nothing were removed; the module's `canCorrect`, `openFix`, `fixDraft`, `readFix`, `fixPlan`, `saveFix`, `fixVM`,
  `fixCellOf`, `setFixCell`, `setFixTech`, `fixLogVM`, part-fix.html, Change order's fields as `putOrder` sets them, the
  history's words without money; the app's Correct completed orders, `oa_fix` and `oaFixVM`). 87 mutants of the
  module, the shell and the templates, all caught by test/sc_oa.js; 9 more were equivalent, and their code was removed.
- [x] Serial numbers (November 19; the engine's `snItems`, `snText`, `snShow`, `snUnits`, `snHigh`, `snGive`, `snFollow`,
  `snWords`, `snMerge`, Import CSV's plan and apply, a correction's words and the grid's `names` kind, tested headless in
  `test/orders.js` with 72 mutants, all caught; a guard on the count that could never lower it and a mark in the merge
  that the counts already made were removed; the module's names given on Add order and Order again with the toast, the
  history's words on Change order, the correction's preview and save, the technical update's hint, `updRecorded` for the
  summary and the row's menu, the order's sheet and Record delivery in runs; the app's cell text and box, and the import's
  tick box; the merge notice in `kit/net.js`). 30 mutants of the module, the shell, the template and the network kit,
  all caught by test/sc_oa.js and test/sc_oa_live.js; Change order's history line could never have names without other
  words, and the import sheet's default needed no field, so both were removed.
- Tests: test/sc_oa.js (586: the figures against the canvas and the engine, the pages, filters, sort, shipments,
  money by person, each person's menu, Record shipment from a row, Add order and Order again, Export CSV, periods,
  Settings, no objective, Import CSV with its technical columns, deleting orders, Ship Out Samples, and sorting,
  levels, grouping and folding with views kept per person, older saved views too, cells changed in place by who may,
  PO numbers renumbered by customer, a long cell in full, rich notes in a cell and in the technical update, completed
  orders corrected from their sheet and in cells, serial numbers given, shown in runs, following the order, renamed
  and imported; checked while building against mutants of the shell, all caught),
  test/sc_oa_live.js (146), browser e2e "Orders app: the overview and the table; Erin ships from a row; Sam adds an
  order; Priya sees no money" and "Orders app: Import CSV, a file picked in the browser; its order with no objective,
  its history and its technical update on the broker" and "Orders app: the CTO selects two orders and deletes them;
  gone from the broker, with a line in the log" and "Orders app: Ship Out Samples arranged by the CTO (a column dragged
  into place, two sort levels, a group folded); his view kept on the broker (/prefs) and shown on his next visit; the
  table's sort too; the CEO has her own" and "Orders app: a Ship Out Samples cell changed in place by the CTO; Enter
  saves it to the Orders document and puts focus back on the cell; a refusal stays in the cell; Escape leaves it" and
  "Orders app: PO numbers by customer; the CTO renumbers in Settings, one PUT; the broker keeps each order's new number
  and the one it had; a link with the old number opens the order" and "Orders app: Ship Out Samples, a long cell in
  full when clicked (Maya); rich notes typed in a cell with Ctrl+B and a list's button, Enter going on with the list,
  Ctrl+Enter saving it to the broker (the CTO)" and "Orders app: the CTO corrects a completed order from its sheet (its
  order date, a shipment's date) and in Ship Out Samples (its delivered date, why asked once); one PUT to the Orders
  document each; the broker keeps them with their history lines and the log; Settings lists them" and "Orders app: an
  order added names its units CT-1, CT-2 … for its customer, on the broker in one PUT; Ship Out Samples shows each run
  as CT-x thru CT-y; technical renames them in the cell, kept as typed", and the Orders page in
  "Every page loads", the random walks and "View-only people never write documents".

## How a line was made (December 2; canvas row 8)
- [x] The technical update is a wide sheet (860 px). A CCM, unitized CCM or MEA line takes, under what was made, a row
  per item in the order asked: base membrane (name, lot, order #), sPPSU (solution wt%, batch #), blade height,
  crosslinker (type, amount per RU), solvent type, crosslinking conditions, glue layer once ticked (solution wt%,
  layers, blade height), decal conditions (pressure, time, temperature, each decal's L × W), units in the boxes; then
  its anode and cathode catalyst tapes once (name, species, loading; another tape adds a column to pick it) and a row
  per unit by its names (a PO's "-01 to -60" too; at most 500, said): decal %, each loading worked out as the tape's ×
  the decal % (dashed, two decimals, saying how) unless typed (marked, with the way back), notes; a unit renamed
  keeps what's in its row.
- [x] A membrane line: the rows through the glue layer, its blade row the Total blade height it has (the same field and
  column); stacks and systems as before. CCM's Coating, Transfer press and blade heights: read only where recorded (the
  update and Ship Out Samples), their columns kept; the rows behind Record how they were made until opened.
- [x] The inputs write the line's Production notes (the box in place of Notes on the …) as they're typed, in the order
  asked: each line they wrote follows its input until edited by hand; lines typed by hand stay; a line changed both
  ways asks (use the inputs' line or keep the edited one; saving without an answer keeps it); what they wrote is said
  in the box. Editing the note, in the sheet or in Ship Out Samples, never changes the inputs. Checks before saving.
- [x] The decal (December 2, after the build; canvas row 9): the pressure's unit picked beside it, psi(g) or ft-lb
  (ft-lb until changed), each size's in, cm or mm (cm until changed), the numbers kept as typed; Add a decal press adds
  another press with all the same inputs that every unit goes through, a row each (Decal press 1, 2 …, those after the
  first with a remove button; one taken out, those after it move up; a blank one not kept), a line each in the note
  where Decal conditions was; checks named by press. Saved before: a pressure in psi reads as psi(g), sizes with no
  unit as mm, kept so on saving.
- Tests: test/orders.js (buildTests: types, rows, units, worked loadings, the note's layout, following line by line,
  answers, checks, what's kept; 31 mutants; pressTests: the units, presses, what was saved before; 24 mutants);
  test/sc_oa.js "The decal’s units and a second press …" (16 more mutants of the module, each failing it); test/sc_oa.js ("The technical update: how a line was made …", "Editing
  the note in Ship Out Samples, then an input changed …", "Other lines …"; 20 mutants of the module, each failing it,
  run for this change); test/sc_ord.js (Execution: a membrane's Total blade height row); test/sc_oa_live.js (one PUT
  of the Orders document); browser e2e "Orders app: how a CCM line was made (December 2) …".

## Live (broker)
- [x] `orders` is a broker document (`ORDERS_BIN`); backup includes it (`ops/backup_docs.py`); `ops/create_bins.py`
  creates it alone with `ONLY=orders`. A broker without `ORDERS_BIN` gives "Orders not saved: the broker has no
  ORDERS_BIN yet." A missing document is created on its first save (If-Match "0").
- [x] Sales, Execution and My Projects load and write it; Planning loads it and writes it only for a product's switch to
  Varies by model (December 7: the lines that read its type store it); Product spec doesn't load it.
- [x] Execution's answer writes the Orders document and the delivering objective's own document (its tile and gates);
  an approval in My Projects writes both when the order has gates.
- Tests: test/sc_exec_live.js, sc_mine_live.js, sc_plan_live.js; broker/test_auth_gate.py and orders_ops.test.py;
  browser e2e sections "Orders: Sales adds one, Execution answers it, the CTO approves it in My Projects, Sales
  confirms", "Orders: agreeing makes a tile and gates; the tile dropped in its last stage records the shipment",
  "Orders: two editors save at once: merged field by field, a taken number moves on", "Orders: a custom item, a note on
  each line, a requirement on one line and ASAP, saved and read by technical", "Orders: a dimension as length /
  width / thickness, saved size by size; agreeing makes one KPI per size", "Orders: area and volume ticked under the
  sizes become KPIs; a stack's area is worked out as its sizes are posted", "Orders: a From stock order, its
  agreement skipped, is tracked from its sheet; one already tracked gets its tile once a board exists" and "Orders: a
  rule set on the Orders tab is saved in the Orders document; the next order agreed is tracked by it"; the pages on
  the broker from before the patch load without the Orders document (its 404 is expected).

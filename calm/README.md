# calm/ — the source of the six apps and the Usage page

The pages at the repo root are built from this folder. Edit here, never the built pages.

| Page (repo root) | Built from | Board |
|---|---|---|
| `planning_app.html` | `apps/plan` | `Plan-A` |
| `execution_app.html` | `apps/exec` | `Main` |
| `sales_app.html` | `apps/exec` with the `sales` flag | `Sales-A` |
| `product_designer.html` | `apps/spec` | `Spec-A` |
| `my_projects.html` | `apps/mine` | `Mine-A` |
| `orders_app.html` | `apps/orders` | `Orders-A` |
| `usage_app.html` | `apps/usage` | `Usage-A` |

`usage_app.html` is the CTO's Usage page (November 30): nothing links to it, and it opens only with the broker's
usage key (see Live behaviour in brief).

The Usage page also shows the Analysis Portal (December 1) as a seventh app. The portal counts its own use at its
own address (the portal repo's `app/templates/index.html`, `PortalUsage`) and its server passes the counts on to
the broker; nothing for it is built here. Since December 3 the portal has its own sign-in (the Hub's email and PIN),
checked by the broker (`broker/auth_routes.py`, `broker/auth_store.py`); its counts are named by that sign-in.

## Build

From the repo root:

```
python build.py            # writes the seven pages beside build.py
python build.py --check    # runs core.test.js and every Calm suite first
```

`build.py` runs `calm/standalone.py --live`, which builds each board with the `live` flag (no sample data;
`kit/net.js` loads and saves through the broker) and packages it as one self-contained page: React 18.3.1
from `standalone/vendor` (checked against pinned integrity hashes), `standalone/runtime.js`, the board's
template and its code. The engine is the repo's `rdcore.js`, inlined between `RDCORE_START` / `RDCORE_END`
markers so `build_rdcore.py` can check every copy.

## Layout

- `kit/` — shared by every app: `core.js` (component, formatting, dialogs, save state, Hub sign-in),
  `net.js` (the broker: load, autosave, conflicts, polling), `merge.js` (field-by-field merge, a page's unsaved steps
  replayed on what the others saved), `safe.js` (the rules a document adds to it, an ended objective, and what a merge
  says, December 21), `version.js` (a newer version of the page, December 21), `undo.js` (ten seconds to take a delete back, December 25), `orders.js` (customer orders: steps, status, who is asked next, and their merge), `usage.js` (the
  counts for the Usage page), `repair.js` (load-time clean-up of stored documents), `okr.js` (layered OKRs: what
  counts toward a key result and the rules of a link, December 7), `kit.css`.
- `mods/<name>/` — feature modules (key results, KPIs, pulled KPIs, stage gates, kanban, FMEA, experiments,
  initiative metrics, the Overview's review table, Gantt, specifications …): `mod.js`, its templates and
  CSS, and `seed.js` for the sample data.
- `apps/<app>/` — the shells: `app.json` (which modules, which flags), `shell.html`, `shell.css`, `shell.js`.
- `data/sample.js` — the sample dataset the suites run against (and the prototype pages show).
- `standalone/` — `runtime.js`, which boots a board as an ordinary page, and the vendored React builds.
- `test/` — the suites (Node, no browser) and `test/live/` (browser tests against a local broker).
- `CONTRACT.md` — module conventions. `LIVE.md` — how live builds talk to the broker.

## Test

```
cd calm
python build.py              # sample boards into out/ (with the sample data)
node test/run_all.js         # every suite: "<N> calm assertions green"
node test/run_all.js --rules # and every change they make put to the broker's rules (December 22); --undo: every delete taken back (December 25)
node test/runtime.js out/Main.dc.html   # one suite alone; the boards are parsed once a day, into the temp folder (December 27)
python standalone.py && node test/browser_small.js   # the pages from a phone's width to a laptop's, in Chromium (December 22)
```

The repo's `sweep.py` runs both through `calm_suites.test.js` (in its slow half). The browser tests against
a real broker on this machine are described in `test/live/README.md`.

## Live behaviour in brief

- The broker token comes from the Hub's links (`?token=`, then removed from the address bar) or Settings, and
  is kept in this browser as `rd_broker_token`. Every call sends it.
- An app opened before in this browser asks for its documents beside the plan, by the names it had last time (December 27,
  claude/efficiency-audit.md), and the loading card leaves as soon as the page is drawn. An open panel, a message or a tip
  leaves the page behind it as it was drawn, and rows off the screen in the Gantt and My Projects wait until they come near.
- A save the broker's storage didn't take (December 27) is not called offline: beside Save it says what happened, a message
  stays with Try now, and the page sends the change again every 25 seconds. Planning's Settings shows the CTO and the CEO how
  much room each document has (`mods/bak`; `broker/README.md`).
- Saves are whole-document PUTs with `If-Match`, 0.7 s after the last change (2.5 s at most while typing),
  and carry `"client": "calm-2"`. The broker refuses saves from pages that don't (an old tab after an
  update) with 426, and the page asks to be reloaded.
- Someone else saved first (412; safe saving, December 21, `kit/merge.js`, `kit/safe.js`, claude/suite-audit.md):
  every document merges and saves again. The page replays its unsaved changes, oldest first, on what the others
  saved, and says nothing when nothing was lost. Two people in the same field: the later save goes in, and a message
  that stays until closed names both values, with a button that puts the other one back. Something one person deleted
  while the other changed it: the first save stands, and the second person is told by name what wasn't applied. A plan
  locked meanwhile keeps its lock: the refused changes open filled in in Revise plan or Revise OKR. Two people adding
  a key result, gate, order or RAID entry at once each keep theirs, the later one under the next free number.
- An editor left open while someone else saves takes in what they changed (`C.rebaseSheets`), marks it, and saves
  only what this person changed. If its record was deleted, or its objective ended, it says so and can't be saved.
- An objective that has ended is read-only everywhere until it's reopened, by its owners, its division's lead, the CTO
  or the CEO. Ending it records its final score in its end record (`RD.finalScore`); one ended before December 21 shows
  today's score, says so, and offers to record it.
- Execution, Sales and My Projects open on the current quarter with what is still open from earlier quarters above it,
  each under its own quarter, until it is ended, continued or moved.
- Closing a quarter (December 22, `mods/qc`, claude/quarter-close-small-screens.md): once a quarter is over, Close Q4
  beside what is still open from it (Execution, Sales, and Planning's Overview for the CTO and the CEO) opens one sheet
  for the division. Each objective is achieved, abandoned or, by the CTO or the CEO, continued: it closes with its score
  as that quarter's result, and a new objective in the current quarter takes the key results picked and whatever isn't
  finished. The new one's score starts from those key results alone. The closed page keeps a copy of what went on, as it
  stood. A continue can be taken back until the new plan is locked or revised, or the new objective has ended.
- "This quarter" in a KPI that pulls orders or work is its objective's quarter, not the calendar's (December 22).
- The nightly backups (December 22, `mods/bak`, claude/nightly-backups.md): the broker copies every document each night
  (`broker/backup_store.py`, `broker/backup_routes.py`; `broker/README.md` says how to turn them on). Planning's Settings
  lists them for the CTO and the CEO, says what putting a document back would change (`SAFE.swap`), and asks the broker to
  do it; the page never writes the document itself. Its Overview says so when a night is missing.
- Scores over time (December 23, `mods/trend`, claude/scores-over-time.md): the broker works every score out as each night
  ends, with the engine the pages load (`RD.nightScores`; `broker/score_*.py`), and keeps it. Planning's Overview draws the
  company's, each unit's and each division's score for the quarter and says what moved since last week, and why; a
  division's and an objective's sheets draw theirs. In Execution and Sales an objective's line stands beside its score and
  opens every change to it; My Projects says how each score changed. A KPI that reads other work has a line in its readings.
- Who changed what (December 22, `mods/act`, claude/who-changed-what.md): the broker keeps every save with who made it and
  what it changed (`broker/activity_store.py`). A line under an objective's title, on an order's sheet and in Planning's
  editors opens its history, and one change can be put back, or something deleted brought back. An objective's owners, its
  division's lead, the CTO and the CEO see it; Planning's Activity lists everything for the CTO and the CEO.
- KPIs that follow the Analysis Portal (December 23, `mods/port`, claude/portal-kpis.md): an objective in Execution can
  read every sample its people analyze in its quarter. The broker puts them in within about a minute of the analysis
  (`broker/portal_routes.py`, the engine's `RD.portal`); the Samples tab says which count, what each measured and what the
  objective reads, and My Projects lists each person's own. Follow the portal, on Key results, sets it up. Since December 26
  (claude/portal-connection.md) each line reads fuel cells or electrolyzers, in a unit that can be changed with its target and
  readings, and shows what it reads now; a line under every KPI that follows names the samples its score rests on. Connect
  data, for readings brought in by hand, goes by KPI and by type of cell, with the same units.
- Ten seconds to undo a delete (December 25, `kit/undo.js`, claude/undo-delete.md): whatever is deleted, removed or
  cleared goes at once when nothing goes with it, and otherwise asks, naming what goes; either way its message says what
  went and has Undo for ten seconds, by the button or Ctrl+Z. So do drags on the Kanban and the Gantt. Undo is a second
  save that puts every document the change touched back as it was, with what it set off, and leaves what has changed since;
  it says why when it can't. After that the objective's Activity brings things back. CONTRACT.md §4 has how to give a new
  delete its Undo, and `run_all.js --undo` takes every one of them back.
- Who may change what (December 22, `kit/who.js`, `broker/activity_rules.py`): every save carries the person's Hub sign-in
  and the broker checks each change against the rules the pages follow, on trial until the CTO or the CEO turns them on in
  Planning's Settings. A page asks for the PIN where the person is, and takes back only what was turned down.
- At 900 px and under the sidebar slides over the page from Menu; at 640 px and under the bar is one row, and Planning's
  filters and chart tools fold (December 22). Tables scroll in boxes of their own, so no page runs wider than the screen;
  up to 1,100 px every table that doesn't fit does, and up to 1,340 px the widest (`.tx.mid`).
- A page looks for a newer version of itself (`version.json` beside the pages, `kit/version.js`) every five minutes and
  when its tab comes back. It then shows New version, and loads it by itself once its tab is in the background or
  untouched for ten minutes with nothing open or unsaved, opening where the person was.
- Every page polls for other editors' changes every 25 s, keeps unsaved changes through a dropped connection
  and retries, and asks before closing with unsaved changes.
- Who you are comes only from the Hub sign-in. Planning edits are limited to the CTO and CEO; `?readonly`
  and present mode never write.
- Planning's Milestones tab (`mods/pms`, December 2): Hierarchy groups by division, then product, then model
  (a milestone with no product, or no model, sits under its division, or product, first). Add milestone sits at
  the top and on each group header. A milestone takes its division, product and model from its initiative, so
  the editor opens with one: on a header, one that lands it straight in that group (on a division, one with no
  product; on a product, one tied to the product itself; on a model, one tied to that model), else the group's
  first; at the top, the first that fits the Unit, Division and Product filters, else the editor's own first,
  with a Quarter filter's last day as the planned date. Neither in read-only or present mode.
- Customer orders (`mods/ord`, November 9): Planning switches an objective on to take orders (business) or
  deliver them (R&D) and gives each product an order process. One shared `orders` document (the broker's
  `ORDERS_BIN`) holds every order and the order processes. Sales adds and runs orders on the Orders tab and keeps
  the processes in Settings; Execution answers the technical agreement and marks building, testing, packing and
  shipments; My Projects' Needs you lists what each person is asked to do, approvals included. Every step records
  who marked it, so marking one needs the Hub sign-in. Each delivering objective tracks its orders in its own
  document by a rule per order process, set on Execution's Orders tab and kept in the Orders document (November 10):
  when technical agrees or as soon as an order arrives, a gate per technical step in the order's own workstream, in
  a workstream per step, or in one shared workstream (or one gate per order there, passing when it ships), and a tile
  whose kanban stage follows the order's step. One order can be tracked its own way (Custom tracking); a changed rule
  never moves an order by itself, the Orders tab offers to. Tiles and gates stay bound to the steps both ways (the
  requirements are the carrying gate's targets; dragging a tile on marks the step it leaves). A key result can read the
  orders themselves ("From the orders" on Add KPI): twenty measures in four families since November 10 (money:
  value received, shipped and invoiced, cash, backlog, owed and overdue, days to get paid; delivery and delays: shipments
  and orders on time, working days late, forecast slip, lead time, agreement; requirements by name; orders and units),
  by customer and process too, or only the orders ticked, with Count and Share by value. Left blank (November 13), its
  target comes from the orders: each order's own target for a requirement, what the orders promise for dates and terms,
  for money and units what the POs received in the period ask for (November 18), every one for on time and met;
  typed, a target overrides it.
  Nobody posts readings for it; the Hub shows no value
  for it, since it doesn't load the Orders document. Orders ticked on the Orders tab can be used in a key result
  (Patch B): as its milestones, a step per order that follows it (done when the order ships complete, is agreed,
  passes Built and tested, is delivered, invoiced or paid; weighed equally or by value; credit by units shipped or
  the share paid; a cancelled order's step leaves), or as a KPI on just those orders; every order lists the key
  results that read it, and each can leave it out with a reason. Opened, such a key result shows the orders behind its
  numbers (Patch C): the order-value bar, the money from booked to collected, the invoices, a line per order from PO to
  shipped complete, and the requirement readings per order. An order's lines can be custom items, made to order and not in
  the catalog, each line takes a note, a requirement can apply to every line or to the lines picked, and the ship
  date can be ASAP. A dimension is a single size, a length and width, or a length, width and thickness, each size
  with its own values and unit; agreeing makes one KPI per size on the test gate ("Membrane - Width"): the average
  reading within a ± or min / max range, or the largest or smallest reading for at most or at least (November 10).
  Its area (L × W) and, with a thickness, its volume (L × W × T) can be ticked under the sizes (November 12): each
  becomes a KPI beside them ("Membrane - Area"), its target the sizes' limits multiplied (their nominals give its
  nominal), in the length's unit squared or cubed or another picked (mm², cm², m², in²); its readings are worked out,
  each unit's nth length times its nth width (and thickness), so nobody posts them.
  Orders by product type (November 13, Patch 1): each catalog product has a type (Planning, Edit product: membrane,
  CCM, unitized CCM, MEA, stack, system); Add order starts with what's ordered, and every order's PO number is made
  from the customer's code, its type's code and one counter (TAM-MEM-1052; orders already added kept their number,
  PO-1043 is RID-STK-1043). The order sheet kept today is carried field by field: point of contact, shipping address
  and country, order notes, the customer's requirements in their words, each line's dimensions in its type's terms;
  Execution's technical update records what was made (names from the PO number, number made, the process record,
  dimensions as made, notes, finished, shipped with the exporter ref) and marks its steps; Record delivery records
  who received it, the condition, and whether the customer accepts it (a rejection leaves Delivered open).
  Settings › PO numbers keeps the customer and type codes.
  Patch 2 (November 13): each typed line has its type's build spec on Add order (a membrane's form and thickness, a
  CCM's areas and loadings, a frame, a stack's rating and factory test, a system's capacity and site), what's worked
  out from it (areas, catalyst metal, a stack's current and hydrogen, a system's hydrogen and water) and how it ships.
  What can be checked becomes a requirement, ticked by default; a From stock order with only those skips Technical
  agreement unless a value is off the model's catalog spec. Execution's answer shows the spec; the technical update
  shows each requirement's result from its targets.
  Patch 3 (November 13): a third process, System with site acceptance (Built, Factory acceptance, Shipped, Received
  at site, Installed, Site acceptance, Paid), joins the Orders document once. Any order can split its invoice into a
  payment schedule, each milestone its own invoice on a step (a system's starts 30% with the order, 60% on shipping,
  10% at site acceptance); the order sheet lists each invoice and its payments, and a payment names the invoice it
  pays. Technical records Installed and Site acceptance in its technical update after Sales' receipt at site. A gate
  passed by its targets marks the steps done by hand just before it. Key results reading invoices count each one.
  Product types by model (December 7): a product has one type, or its type varies by model (Edit product, Varies by
  model) and each model carries one (Edit model, Type). A one-type product's models have its type and can't override
  it. An order line's type is the one it was placed with, else its model's, else its product's; Add order lists a
  product that varies by model on each of its models' types, with only those models (and any with no type yet, on
  every card); Any model takes the card's type, a model sets it, and Change order keeps a placed line's type until its
  model is picked again. Switching a product from one type stores that type on its order lines that read it from the
  product (Planning saves the Orders document for that) and starts its models with no type as it; switching back
  keeps the models' types, unused. The site-acceptance rule follows the line's type; the order process stays on the
  product. Structure has a Type column, and the Orders app's type pages name a product's models of that type.
  November 14: a key result's Total of an area or volume from the orders counts every unit shipped: each shipment's
  units × one unit's area (the average of the order's readings), in the quarter it shipped. An order partly read
  counts its readings so far ("1 of 6 read so far"), so each reading technical posts moves the key result at once.
  Add KPI over the orders reads the product-type spec: a value each line of a type asks for (a thickness, a loading,
  a rated power) or one worked out from it (the membrane for the order, catalyst metal, hydrogen made), from one type
  or several as one (membrane m² on membrane and CCM orders), with every statistic; a Total counts every unit (2 stacks
  × 25 kW). Any order measure keeps to orders of a type, or with a spec value ("Cells: 22"). Then (row 7) the sheet
  asks what to track first: On the POs (what they ask for when each arrives: value, orders, units, an amount from the
  spec; you type the target) or Delivering them (how much of it is made, shipped or delivered, and for value invoiced,
  paid and still to ship; left blank, the target is what the POs received in the period ask for, the figure On the
  POs gives, November 18), then On time, Getting paid and Requirements. Technical's number made is kept with its date.
  November 15: a membrane line taken by area (40 m², 2,000 cm², 500 sq ft) with no sizes reads its quantity as its
  area, and roll goods' area each is one roll's; types read together may come in units of one kind (cm² and m²),
  converted; a number statistic of a spec value, one worked out or a requirement's reading shows in any unit of its
  kind (the target row's Unit), its readings and the target from the orders converted. Each ticked type says where
  lines it doesn't count are (other objectives' orders, a filter, no type in Planning), with Count every objective's
  orders.
- Execution and Sales open one objective's view on a page of its own with `?objective=…&view=overview|krs|gates|kanban`
  (no sidebar, top bar or tabs; add `&readonly` for view only). "Link to this view" beside the tabs makes the
  link; `?item=` highlights an item and `?tab=` opens the whole app on a tab.
- Sales opens on All divisions: the left panel lists every business division's objectives, grouped by
  division. Picking a division, or a link with `?division=`, lists that one alone. Sales doesn't remember a
  division between visits (`rd_division` is Execution's and Product spec's).
- On the Overview's review table, a key result's KPIs and a stage-gate's targets take readings the way the
  KPI tables on the Key results and Stage-gates tabs do: click the value to post one; a statistical KPI opens
  its readings.
- Execution's Revise plan (`mods/gates`) adds, renames and removes whole workstreams as well as gates (November 24).
  A removed workstream takes every gate in it, passed ones too, with their targets, readings and links; Plan history
  keeps them in the earlier versions. Comparing two versions names the workstreams added (with their new gates),
  removed (with the gates that went with them) and renamed, and the gates that changed workstream
  (`RD.diffPlanSnapshots`: `wsAdded`, `wsRemoved`, `wsRenamed`, `wsMoved`), changes made on the Stage-gates tab since
  the last version included. A new workstream never takes an id that plan history names.
- Pulled KPIs (`mods/pull`): leads (in the divisions the Hub roster says they lead: `leadDivisions`,
  `leadUnits`, or a `leadOf` naming the division), the CTO and the CEO can add a key result KPI or a gate
  target whose readings are pulled from other work (every matching objective's score or days behind schedule,
  a key result's score, a gate's days late, a tile finished…) with a statistic over them, from any division of
  either app: every division (the CTO's and CEO's default), every R&D or business division, a business unit, or
  one division. The engine works the value out (`RD.pulledResult`) from every document the page loaded (Execution
  and Sales load each other's, read-only), so Execution, Sales, Planning and the Hub agree, and nothing is written
  when it changes. A pulled gate target at 100 passes its gate like any other.
- My Projects (`apps/mine`, decided October 20) is one person's objectives across every division of both apps,
  as one tree: project, objective, then its key results (each % key result, milestone step and KPI counted in the
  Key results diagram), stage-gates, kanban tiles, risks and experiments. "Yours" is an objective you own (in
  full) or one where you run an experiment or hold a tile (just those). Leads, the CTO and the CEO also get Team
  Projects: every objective in the divisions they lead (the CTO and CEO: every division), by the same lead rule as
  pulled KPIs. Values update the way Execution's do (click the value); each saves to the objective's own EXEC-… or
  BIZ-… document. An objective's title opens it in Execution or Sales in a new tab (`?objective=`). `?view=owned|team`
  and `?quarter=all|later|active|2026Q4` pick the view and the quarters (default since December 7: the current
  quarter, which `active` also means, as in Execution; `later` is this quarter and later, the default before). The Hub tile for
  `my_projects.html` is added in the Hub.
- Orders (`apps/orders`, November 15, row 6 of the orders canvas) is every order in one app, over the same Orders
  document and orders engine: an Overview (tiles, a row per product type, orders received each month stacked by type,
  lead time by type, customers split by type, what needs attention), a page per type in its own units (samples and
  roll goods apart, by model, what's worked out from the spec, each order's lead time, its customers and open orders),
  and Ordered and shipped (every order in one table; status, type, customer, text and period filters whose totals
  follow; a row's shipments in place; Export CSV, a row per order line). The figures are `ORD.facts`, `rollup` and
  `typeRollup` (orders received in the period, the last 12 months by default; on time and lead time as key results
  count them; an order of two types under each, once in the totals; cancelled orders listed, never counted). A row's menu
  offers the person's own next steps through the sheets Sales and Execution use: what they may already do there on
  their own objectives' orders, a lead's on the division's, the CTO's and CEO's on any; Add order asks which Sales
  objective takes the order and which Execution objective delivers it, and Order again copies one. The CTO, the CEO
  and leads may leave either one blank (November 18): such an order shows in this app only, any of them moves it
  along, and picking its objectives later in Change order hands it to their owners. They also Import CSV: a row per
  order line, the columns Export CSV writes (Export CSV now adds each line's Shipped on, the order's Delivered on and,
  with money, Invoice, Invoiced on and Paid on) matched by name and changeable, read from a file (UTF-8 or
  Windows-1252, commas, semicolons or tabs, up to 5 MB) or pasted; each order arrives with its history (shipments,
  delivery, invoice, payment, the steps before them done), a PO number already here or a cancelled order is skipped,
  and rows with a problem are left out with why (`ORD.csvParse`, `importMatch`, `importPlan`, `importApply`). The
  technical update comes in too (November 18): each line's names, number made, process record, dimensions as made
  (read in any length or weight unit) and notes on production, by the names the update shows them by ("Notes on the
  CCMs", "Transfer press"), the finished date marking the steps done by hand, a system's installed and site
  acceptance dates, and each shipment's exporter ref; Export CSV writes the same columns for the types it exports.
  The CTO and the CEO delete orders, not just cancel them (November 18): Delete order on a row's menu and the order's
  sheet, and many at once with Select on Ordered and shipped. A sheet says what goes and asks them to tick that they
  understand; the orders go with their history, their tile and open gates in Execution as when work stops (passed
  gates stay), their numbers aren't given out again, and Settings › Deleted orders keeps a log of who deleted which,
  when and why (`ORD.deleteOrders`, `ORD.deletions`; a deletion merges on a 412 like any change). Ship Out Samples
  (November 18) holds everything Export CSV writes, a row per order line (`ORD.gridOf`): Columns picks the ones shown
  and their order (dragged, or moved with the arrows; twelve by default, the rest listed by the part of the order
  they tell), any column sorts by its header or Sort by, either way, with Then by and And then by for ties (or
  Shift-click a header), and Group by puts the lines under a heading per value (a date by its month, where it is by
  the step it's at) that folds, one at a time or all; Show, Find and the period pick the orders. Ordered and shipped
  sorts by any column too, by up to three levels, and groups its orders by customer, type, where it is, month ordered
  or held to, firmness or objective, under headings that fold (`ORD.sortBy`, `ORD.sortByAll`, `ORD.groupBy`). Both
  views are saved to the person's account: the broker keeps them per signed-in person (`/prefs`, area `ordersApp`,
  only what differs from the default, folded groups by a short hash), a change it hasn't confirmed waits in the
  browser and goes on the next load, and signed out the browser keeps them. Ship Out Samples' cells change in place
  (November 19), as the person may, without opening the order: Sales (the CTO, the CEO, a lead of the division
  that takes it, its owners) the customer, customer PO, order date, quantity, unit, unit price and firmness of an
  order not closed, saved as Change order saves them, with its checks and history (a quantity, unit or firmness
  reopens Technical agreement, said under the cell first); technical (who delivers it) the line's update, a column
  at a time as Import CSV reads it (names, number made, the process record, sizes as made, notes on production;
  `ORD.setTech`), and the carrier, tracking and exporter ref of the line's last shipment (`ORD.setShipText`), on any
  order not cancelled. Enter or leaving the cell saves; Escape leaves it; a refusal stays in the cell. A button before
  each line opens its order. A long cell shows two lines and, clicked, all of it in place (Show less or Escape puts it
  back; one at a time; scrolled into sight); a cell being changed is a box tall enough for its text. Production notes
  are rich text (November 19): kept as text with a few marks, **bold**, *italic*, "- " and "1. " lists (`ORD.richOf`,
  `richPlain`, `richWrap`, `richList`, `richEnter`), so search, sort, group and the CSVs read them as before; shown
  formatted on the order and in full; typed in a box with Bold, Italic, Bulleted list and Numbered list above it,
  Ctrl/Cmd+B and Ctrl/Cmd+I, Enter going on with a list, and a preview (in a cell, Ctrl/Cmd+Enter or leaving it
  saves). A box that formats as you type would build the page from the note's text, which the board's rules forbid,
  so the box shows the marks and the preview what they do. The CTO and the CEO correct completed orders (November 19)
  without reopening them: Correct order, on a completed order's sheet and its row's menu, opens Change order's sheet
  with what was recorded under it (each step's own date, the shipments, the delivery, the invoices, the payments, the
  finished date; `ORD.fixRecords`, `fixApply`), and Correct completed orders, on Ship Out Samples, asks why once, then
  those orders' cells change in place, dates too. A correction must leave every step done (`ORD.stillOpen`), asks why,
  reopens nothing, and goes in the order's history as each change before and after (`ORD.fixWords`, `fixNote`; without
  amounts for those who don't see money) and in the Orders document's log of corrections (`ORD.logFix`, `fixLog`;
  Settings › Corrections for the CTO and the CEO, with the whole list as a CSV). A corrected customer or type gives the
  order the PO number they call for, the one it had kept (`ORD.refAfter`, `reref`). An order added from November 19 on
  names its units (`ORD.snGive`, `order.serials`): CT-1, CT-2 … one per unit, each customer counting its own
  (`numbering.customers[key].sn`, never given twice; a line sold by area, length or weight none, roll goods one a roll),
  in `line.made.names`, which technical renames as before. "CT-1 thru CT-10" reads as each of the ten (`ORD.snItems`), and
  Ship Out Samples, the order's sheet and Record delivery show each run that way (`ORD.snShow`). The names follow the
  order (`ORD.snFollow`): a new line is named, more units take the customer's next, fewer drop the last ones, another
  customer gives its own next, each said in the history; two pages naming at once merge with the later page's moved on
  (`ORD.snMerge`). Import CSV names the units of orders not shipped yet, unless unticked. Orders added before then, or
  imported without names, that haven't shipped (`ORD.snOpen`) take CT names too (December 1): once, by the CTO or the
  CEO from Settings › Serial numbers, listed first with a CSV, each customer's next numbers, oldest order first, on the
  lines technical hasn't named (`ORD.snOlderPlan`, `snOlder`; `numbering.snOlder` says when, by whom, how many), each
  order following them from then on with a line in its history. Until then their technical update offers each such
  line its customer's next (`ORD.snNext`), given from the document as it is when saved (`ORD.snGive` with the lines left
  as they were); names given meanwhile are kept. Orders that shipped keep the names on their labels and certificates,
  the PO number and a count. How a line was made (December 2, canvas row 8): the technical update, a wide sheet now,
  takes for each CCM, unitized CCM and MEA line its base membrane (name, lot, order #), sPPSU (solution wt%, batch
  #), blade height, crosslinker (type, amount per RU), solvent type, crosslinking conditions, glue layer once ticked
  (solution wt%, layers, blade height) and decal conditions (pressure, time, temperature, each decal's L × W), a row
  each in that order with its unit in the box (`ORD.buildRows`); since (December 2, canvas row 9) the pressure's unit
  is picked, psi(g) or ft-lb (ft-lb until changed), and each size's, in, cm or mm (cm until changed), the numbers kept
  as typed, and Add a decal press adds another press with all the same inputs that every unit goes through, a row each
  (Decal press 1, Decal press 2 …), a line each in the note (`line.made.build.decal`, `decal2` …; `ORD.pressKeys`); a
  pressure saved in psi before reads as psi(g) and sizes with no unit as mm (`ORD.buildOpen`); then its anode and cathode catalyst tapes once (name,
  species, loading; another tape adds a column to pick it) and a row per unit by its names (`ORD.unitNames`): its
  decal %, each catalyst loading worked out as the tape's × the decal %, to two decimals, unless typed
  (`ORD.workedLoad`), and notes. A membrane line takes the rows through the glue layer, its blade row the Total blade
  height it has (the same field and column). The inputs, kept as typed (`line.made.build`, `tapes`, `units`;
  `ORD.buildKeep`, checked by `ORD.buildProblem`), write the line's Production notes as they're typed, in that order
  (`ORD.buildLines`: the line's items a line each, names in bold; each tape once, with its units when they differ; a
  bullet per unit, its notes in italics): each line they wrote follows its input until someone edits that line by
  hand, lines typed by hand stay, and a line changed both ways asks which to keep (`ORD.noteFollow`, `noteAnswer`,
  `noteSettle`; `line.made.noteFrom` what they last wrote); editing the note, in the sheet or in Ship Out Samples,
  never changes the inputs. CCM's Coating, Transfer press and blade heights are asked for no more: lines that have
  them show them read only and keep their columns (`ORD.procOld`). Ship Out Samples and the CSVs keep the one
  Production notes column. Requirements the spec makes count as an order's from the start, so an order imported or
  saved before its spec made them isn't reopened by saving them (`ORD.reopens` given the catalog). PO numbers count by
  customer once the CTO or the CEO renumbers them in Settings › PO numbers (November 19, once): each customer's orders
  from 1001 by order date, across their types (TAM-MEM-1001, TAM-CCM-1002), then each new order its customer's next
  (`numbering.customers[key].seq`, `order.cno`); each order keeps the numbers it had (`order.formerRefs`) for search,
  `?order=` links and Import CSV, and tiles, gates and key result steps named with them follow (`ORD.renamed`). Before
  that, numbers count across every customer as they did. Money (prices,
  values, invoices) shows only to the CTO, the CEO, leads and the owners of an objective that takes orders; everyone
  else sees units, dates and steps. It reads every division's document, the specifications and the Orders document,
  and writes the Orders document and Execution's when a change passes a gate (the gates module's auto-pass), never the
  portfolio. `?period=year|lastYear|quarter|lastQuarter|last12|all`, `?type=membrane…`, `?view=table|ship` and
  `?order=<PO number>` apply on the first load. The Hub tile for `orders_app.html` is added in the Hub.
- Usage (November 30): each app's live page counts, per day and person, its opening, the tab or sidebar page chosen,
  each sheet opened (by its kind), each save and each refused save (conflict, offline, outdated), and each minute
  with a click, key, scroll or touch while the page shows (`kit/usage.js`); never what anyone typed or what the
  documents say. The counts go to the broker as `POST /usage` with the broker token, a minute at a time and when the
  page is hidden, and nothing waits on them. The broker keeps them in SQLite on its volume (`USAGE_DB`; 13 months by
  default) and ignores them when `USAGE_DB` isn't set. Only the Usage page (`apps/usage`) reads them, with its own key
  (`USAGE_KEY`), which the broker token can't stand in for. It reads the roster and the documents but writes none,
  doesn't count itself, and nothing links to it. The other pages say nothing about counting (Corey's decision,
  November 30). `?page=overview|people|apps|settings`, `?person=<email>` and `?app=exec|sales|plan|spec|mine|orders|portal`
  apply on the first load. The Analysis Portal (December 1) counts too, as app `portal`, at its own address: its
  opening, its four tabs (Analysis, Recall, Comparisons, Trends), each active minute, and nine actions (`portal.run`,
  `compare`, `recall`, `plot`, `overlay`, `export`, `download`, `view`, `admin`), which the Usage page lists as its
  actions. Its page posts the counts to its own server, which passes them on to the broker with `USAGE_POST_TOKEN`
  (the portal's counts only); the test portal's server isn't set up to, so it counts nothing. Since December 3
  everyone signs in to the portal itself, and its server writes the signed-in email on every batch it passes on
  (the page sends no name), so its counts always carry one, embedded in Confluence too; the Usage page's note on the
  portal says so, and puts any time counted without a name before the sign-in. The Hub's portal tile still adds
  `#hub=` to the address: the sign-in page only fills in the email from it.
- The portal's sign-in (December 3), on the broker: POST /auth/pin {email, pin, addr} and POST /auth/check {email},
  only with `SIGNIN_TOKEN`, a secret the broker and the portal's server share (never the broker token the pages
  carry). The PIN is hashed as the Hub hashes it (its `deriveHash`: PBKDF2-HMAC-SHA256 over the PIN's UTF-8 bytes,
  the record's base64 salt and iterations, 32 bytes, base64) and compared with the record's `pinHash`; no hash or
  salt leaves the broker, and an email that isn't in the users bin, is disabled or has no PIN gets the same answer,
  after a hash of the same cost. Five wrong PINs lock the email for 15 minutes, each lock after that twice as long
  up to a day, a right PIN or a quiet day clearing them; 20 wrong tries in an hour from one network address (the
  portal passes on Railway's `X-Real-IP`) lock that address until the oldest is an hour old. Counted in memory: a
  redeploy forgets them. The users bin is read through a 30-second cache. The portal's side is in its own repo
  (`app/signin.py`, `app/templates/signin.html`). It asks POST /auth/check every hour, with when the sign-in began,
  so a PIN changed or reset since then ends it.
- The Hub's sign-in (December 3), on the broker too, so the Hub page holds no JSONBin key and never sees a PIN hash:
  broker/hub_routes.py (the routes) and broker/hub_store.py (the rules), tested by hub_broker.test.py. The same
  wrong-PIN counts as the portal's; a 30-day sign-in (a day unticked) signed with `HUB_SESSION_SECRET` and checked
  against the person's record on every call, so a role change, a disable or a removal counts within the 30-second
  cache. The broker makes every change to the users bin (your own settings, your own PIN, and the admins' add, edit,
  disable, remove and reset), one at a time; a PIN change or reset and a disable end the person's other sign-ins,
  the portal's included. The Hub always keeps an admin who isn't disabled, and one CEO and one CTO. The Hub settings
  bin (`HUB_CONFIG_BIN`) is read through the broker, which puts its own `BROKER_TOKEN` in place of any copy the bin
  held. A users bin with nobody in it gets its first admin from `railway run python ops/hub_first_admin.py`.
- Usage by the quarter hour (December 1): the pages (and the portal's) also send each count in the quarter hour it
  came in, and the broker keeps those as long as the day counts. Settings on the Usage page has a Time resolution,
  kept on the broker: 15 minutes, 30 minutes, Hour, Day (the default) or Month. It changes what the Overview, People,
  and Apps and features count in: 15 minutes shows the last hour, 6 hours or 24 hours against the same before, a
  bar each quarter hour over 24 hours, and People's strips over 6 hours; 30 minutes and Hour likewise (2, 12 and 48
  hours; 4 and 24 hours and 4 days); Month the last 1, 3 or 6 months, twelve months of bars, and strips over 12
  months. Each period ends with the last whole unit, so a click shows at 15 minutes once its quarter hour is over.
- As the counts come in (December 3): the live Usage page reads the settings and the last three days again every
  minute while it shows (and, finer than a day, their quarter hours), at once when it shows again, and from Refresh;
  the header says "Updated 2:31 PM", or "Not updated since 2:31 PM" when a refresh failed. The figures change only
  when the counts did or a unit closed. By the day, periods end yesterday, so today's use shows the next day. Regulars, Gone quiet, what shipped and a person's own page stay in days. Counts from
  before December 1 have no time of day: Day and Month show them, the finer ones don't. A broker from before keeps
  Day, and the choice waits for its update.

- Layered OKRs (December 7, `kit/okr.js`, `mods/okrl`, `mods/plyr`, `mods/xokr`; the engine's "layered OKRs" in
  `rdcore.js`): an objective can sit under another, in the plan (`objective.parent`): not linked yet, measuring one
  of its key results directly (the key result takes the objective's score alone, its own measure set aside), or
  through its KPIs, each feeding one key result above and weighing its target (a pass/fail KPI, a range or no
  number weighs 1; the key result's own measure is one more share, as big as an average KPI, once it has one; a
  share with no score counts 0 beside one that has). Planning's Structure and Gantt nest objectives under their
  parents at any depth (on the Gantt, Collapse to Objectives keeps every layer and folds the work under each; every
  objective row adds one under it) and Structure sets the links (row menu, the editor's Above it, the link sheet);
  Execution and Sales show what
  counts toward each key result, and the CTO and CEO's setting (`portfolio.okrLinks`) lets an objective's owners
  and its division's lead put it under another objective (Put it under another objective…) and change its link
  there too; the CTO and CEO always can. Links save in the portfolio, which merges a link as one value;
  rollups are unchanged; the Hub scores the layers through the broker's copy of the engine.

- The plan lock (December 8, `mods/plk`; the engine's plan snapshot and `planRevision` in `rdcore.js`): every
  objective's plan locks on its quarter's lock date, N days after the quarter starts (Planning › Settings, off until
  the CTO or CEO turns it on, 14 days by default; a change to the days applies from the next quarter), or earlier when
  the CTO or CEO locks it. One that starts after the date locks N days after it starts; one that runs into a new
  quarter re-opens when that quarter starts and locks again on its date; turned on after a date, objectives running
  lock that day. Once locked, key results change through Revise OKR, stage-gates through Revise plan (Sales: Build
  revised plan, or its revised plan's Revise), the objective's statement, quarter, dates and owners through Planning's
  Edit objective, each with a reason, by its owners, its division's lead, the CTO or the CEO; each is the objective's
  next version in Plan history (`planVersions`, with a kind: Locked, Key results, Stage-gates, Objective, Re-planned,
  From orders), which now records key results and the objective's own fields too. Check-ins, readings, passing gates,
  Connect data and layered-OKR links stay open; a locked objective's Gantt bar doesn't drag; what orders add or move
  goes ahead and is recorded From orders. The CTO and CEO unlock one for re-planning, with a reason, until Lock again
  or the quarter's lock date; the changes since are one Re-planned version. A lock by date is written with the first
  change after it (shown until then as if written). Planning's Overview lists what is still open, unlocked and revised
  this quarter, and locks a whole quarter at once. Deleting a locked objective in Planning (or one unlocked for
  re-planning) goes ahead with a reason and is recorded: its plan as it stood is a Deleted version in its division's
  document, the log (`portfolio.planLockLog`) keeps a record naming it, and the Overview lists it. Planning writes a
  division's document for these versions alone (merging on a 412, LIVE.md). The broker's copy of the engine takes the
  schedule from stage-gate versions only.

- Product KPIs that read objective KPIs (December 8, `mods/ssrc`; the `sources` rules in `rdcore.js`
  effectiveValueEntry): a product KPI, or a metric of a model's specifications or components, reads the key-result and
  stage-gate KPIs that Execution's objectives already have, so a new product needs nothing recreated below it. It names
  them in `sources` (a product KPI's in the portfolio, a model metric's in its SPEC document), as a milestone target
  does, and reads each one's own value and sample as Execution shows it (its statistic, its 4-of-10 discount); among
  what reaches it, sources and KPIs linked to it alike, the newest reading counts, and a reading posted on it in Product
  spec still outranks them. Product spec: Read from objective KPIs… (a KPI's menu and its editor), suggestions by name
  and unit on the Product KPIs panel (Read it, Read all), and Add from objectives… (each ticked objective KPI becomes a
  product KPI with the product's own target; one the product reads already is shown, not offered twice). Both sheets share one list with filters: search, quarter (this quarter
  and later to start), division, product, owner and unit, each choice counting what it holds; Key results,
  Stage-gates, With readings; folding objectives; ticks kept when hidden, and Ticked only. Only committed objectives in
  Execution are offered (Sales objectives are not: Product spec reads Execution's documents only). Execution, Sales
  and My Projects show "Read by Tera stack" on a KPI that is read (`C.srcReaders`, kit/core.js), and deleting it, its
  key result, its gate or its workstream says Product spec stops reading it. Milestone targets keep their rules.

- Help (December 8, help's patch 1: `kit/help.js`, `mods/help`, each folder's `help.js`, `RELEASES.md`;
  claude/help-rollout-plan.md, CONTRACT.md §10): every button and link in Execution, Sales and My Projects has a key
  (`data-help`), and its words show on a card 0.48 s after the pointer rests on it (0.35 s by keyboard, 0.09 s from one
  button to the next): what it does, who can use it, and why it's off when it is. Stop describing buttons on a card,
  or Settings › Appearance, turns the cards off in this browser for every app; icon buttons then show their name. ?
  on the top bar opens Help on the tab you're on: This page (each button's words, with Show me), Guides (twelve,
  each step ticking as you do it for real; one in progress carries on after a reload for a day), What's new (from
  `RELEASES.md`, with a dot and a banner until read) and What you can do (by who is signed in). The top-bar search
  answers from Help too, and Do it now opens the sheet for it. Help writes nothing but this browser's storage
  (`rd_help_cards`, `rd_help_seen`, `rd_help_guide`): no save and no `/prefs`; opening Help is counted like any sheet.
  Orders and Planning show the cards of the modules they share with Execution (orders, plan lock, layered OKRs) from
  now; their own buttons, and Product spec's and the Usage page's, keep today's tooltips until patch 2.
- Help in every app, and practice copies (December 9, help's patch 2; claude/help-rollout-plan.md, CONTRACT.md §10):
  Planning, Orders, Product spec and the Usage page have cards on every button, ?, This page for each page and the
  switch in Settings. Guides: Orders five, Planning seven (the four that change the plan for the CTO and CEO), Product
  spec one; capabilities for all three. The Usage page has This page and What's new only. `python build.py` also
  builds `practice/`: the six apps on the sample data, with a banner (Practice as…, Start over, Open the real app), an
  exercise card whose exercises tick themselves (Execution's nine, and three to six in each other app), and
  `?guide=<id>`. A practice copy reaches no broker, counts no usage and keeps its storage under `calm-practice:`;
  Help › Guides links it, and each guide has Practice this. Help still writes nothing but this browser's storage.
- Item summaries (December 9; `kit/items.js`, `mods/help`, claude/item-hover-cards.md, CONTRACT.md §10): resting
  the pointer on an item (an objective, key result, KPI, stage-gate, tile, risk, assumption, issue, dependency,
  experiment, key read, order, milestone, initiative, division, model, product, specification, component, metric)
  shows a card after the help card's 0.48 s: what a click does there, then its summary in its page's words, in all
  six apps. A key result's status follows the page around it (by pace on Key results, by score elsewhere); an item
  already drawn as its summary (Planning's Overview tiles, headings, a board in the Kanban switcher) shows the first line only. Settings › Appearance ›
  Show a summary when resting on an item turns them off, kept in this browser as `rd_item_cards`; with them off an
  item that is a button shows its help card. Nothing is written but that.
- A guide for new experiments (December 9): Execution's Experiments tab has Add an experiment with key reads and
  possible results beside Conclude the current step. It points at Add experiment, Add key read and Add result in
  turn and says what to fill in for each.

Bumping `CLIENT` in `kit/net.js` (it is `calm-2` since December 21) together with the broker's `RD_ALLOWED_CLIENTS` is
how a future release turns away tabs left open on this one. Since pages reload themselves (`kit/version.js`), only a
release that stores what an older page would spoil needs it. (Closing a quarter, December 22, doesn't: a record that goes
on keeps its id, so an older page's change still lands on the right one.) The order: let the broker take both, publish the pages, then drop the old one.

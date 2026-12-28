# What’s new
<!-- Newest first. A note: "## YYYY-MM-DD · Title" (60 characters at most), then apps:, show: (the keys that get New for 21 days, and Show me), quiet: yes (listed, but lights nothing), then a few sentences. CONTRACT.md §10; the build and test/help.js both read it. -->

## 2026-12-27 · Quicker to open, and to type in
apps: planning, execution, sales, my projects, orders, product spec
quiet: yes
Every app opens sooner, and its loading card leaves as soon as the page is ready. Long views such as Team Projects and the Gantt draw sooner too, and typing in an open panel is quick whatever is behind it.

## 2026-12-27 · When storage doesn’t take a save
apps: planning, execution, sales, my projects, orders, product spec
quiet: yes
A change the broker’s storage doesn’t take is no longer called offline. The page says what happened, keeps the change, and sends it again every 25 seconds, or at once with Try now. A division’s document that gets too large for storage is now kept compressed there, so its saves go on as before.

## 2026-12-27 · How much room each document has
apps: planning
show: bak.sizes
For the CTO and the CEO, Storage in Settings says whether every document still has room, and what each one takes. From 70% of what storage allows, it warns and names the document.

## 2026-12-27 · Fuel cells or electrolyzers, in your unit
apps: execution
show: port.edit, port.start
Each KPI and stage-gate target that follows the Analysis Portal now says whether it reads a fuel cell or an electrolyzer, so one objective can read both. Its unit is there to change, with the portal’s own written under it. Going from A/cm² to mA/cm² converts the target, the readings and every other line on the same value, so no score changes; if the unit was only mistyped, one click keeps the number. Reads now shows what each line would have, and from which samples, before you save. When an objective reads both types, One sample means the best of each, and Samples lists them apart.

## 2026-12-27 · The samples behind each score
apps: execution, my projects
show: port.toTab
Under every KPI that follows the Analysis Portal, in Key results, Stage-gates and My Projects, a line now names the samples its score rests on, with what was measured on each and in which unit. One that is far from the rest says so.

## 2026-12-27 · Connect data, by KPI and by type of cell
apps: execution
show: kr.menu
Connect data opens on what each KPI reads now, with the readings behind it. Look through fuel cell samples, electrolyzer samples or both. A value goes to the KPI whose name means it, in that KPI’s unit, and a new KPI takes the unit you pick.

## 2026-12-27 · A new unit in Activity and Plan history
apps: execution, my projects
quiet: yes
Activity tells a KPI’s new unit and target in one line, without the numbers that only converted with it, and Put back takes them all along. Plan history tells a unit that changed on its own, too, and names a linked KPI by the name it takes.

## 2026-12-27 · Small numbers in full
apps: planning, execution, sales, my projects, product spec
quiet: yes
A statistic under 0.1 is written to three figures, so 0.0769 Ω·cm² no longer shows as 0.077. The Samples tab gives volts three decimals. A resistance KPI left in mV is offered the portal’s resistance all the same, with its unit marked for you to put right.

## 2026-12-25 · Ten seconds to undo a delete
apps: planning, execution, sales, my projects, orders, product spec
show: ui.undo
Whatever you delete, remove or clear now says what went, and for ten seconds has an Undo that puts it back in its place, with everything that went with it. So a delete that takes nothing else along goes at once, without asking first. The others still ask, and name what goes. A tile dragged on the Kanban and a bar dragged on the Gantt can be undone the same way. The line under the message is the time left; it waits while you point at the message or look at another tab. Ctrl+Z (⌘Z on a Mac) does the same while the delete is the last thing you did and you aren’t typing. What someone else changed in the meantime stays. Execution’s practice copy has an exercise for it.

## 2026-12-25 · More that Activity brings back
apps: execution, sales
quiet: yes
After the ten seconds, an objective’s Activity still brings back what was deleted, for those who see it. Now that goes for a reading removed on its own as well, and for an item whose number has since been given to a new one: the one that comes back gets a number of its own, and both stay.

## 2026-12-25 · Deleting in Planning names the work in other apps
apps: planning
quiet: yes
Deleting an objective says how many of its key results, stage-gates and readings go with it, and deleting a model or a product says which of its specifications do. A new objective no longer gets the number of one deleted before it, and with it the work that one had in Execution. On the Gantt, the counts on a Kanban board’s row are no longer cut off.

## 2026-12-25 · The order process you opened stays open
apps: sales, orders
quiet: yes
When someone else saved while you had a second order process open, the panel could go back to the first one with what you had typed for the other. It stays on the one you opened.

## 2026-12-24 · KPIs that follow the Analysis Portal
apps: execution
show: port.start, exec.tab.samples
An objective can take its numbers straight from the portal. On Key results, Follow the portal matches each KPI and stage-gate target to what the portal measures, and asks whose samples count and how their cells must be built. From then on, every sample its owners analyze in its quarter reaches the KPIs by itself within about a minute. The new Samples tab lists them side by side: what each measured, what the objective would score on it alone, and which ones don’t count and why. Choose there whether every KPI reads one sample, each reads its best, or each reads a statistic, with the score each way gives. A stage-gate’s targets keep a way of their own, so one gate can ask for a value once and the next for the lowest of three samples in a row; it passes on the day the last of them was analyzed, and says which they were. A sample that shouldn’t count is left out with a reason, and can be counted again. When the plan is locked, changing what counts is a revision of it.

## 2026-12-24 · Where your portal samples went
apps: my projects
show: port.mineGo
Every sample you analyzed in the Analysis Portal this quarter is listed above your projects, with the objective it counts toward and the stage-gates that read it. One that doesn’t count says why, such as a cell build missing in the portal, with a link to add it. A KPI that follows the portal shows the samples behind it when you click its value, and is never flagged for a check-in.

## 2026-12-24 · Samples in Activity and Plan history
apps: planning
quiet: yes
Activity and Plan history name what changed in how an objective reads the portal’s samples, and a reading or a passed gate that came from a sample is the Analysis Portal’s, by whoever analyzed it. Who may change what in Settings has a row for it.

## 2026-12-24 · Connect data finds every sample again
apps: execution
quiet: yes
Once the portal began packing its list of samples to save space, Connect data found only the few beside the packed ones, or none. It reads the whole list again. A sample analyzed a second time brings its reading up to date instead of adding another, and a reading already imported says when the portal has a newer value. The analysis filter lists every analysis the portal has. A KPI made from an import takes the unit the portal shows, and resistance and crossover count lower as better.

## 2026-12-24 · A reading exactly at its target passes the gate
apps: execution, sales
quiet: yes
A stage-gate whose last target was met exactly, like 0.68 against 0.68, could show 100 and stay open. It passes by itself now, as one a little better always did.

## 2026-12-24 · The Samples tab in Execution
apps: usage
quiet: yes
Execution’s Samples tab and its sheet have their own rows, and KPIs that follow the portal is on the list of releases.

## 2026-12-23 · Scores over time, and what moved them
apps: planning
show: trend.since, trend.row
The Overview opens with the company’s score for this quarter, drawn night by night, and each unit and division shows its own. What moved lists the objectives whose score changed since last week: what fell first, then the largest rises and the first scores, each with the key results and readings behind it. Under it are the ones that stood still, and for how long. Compare with four weeks ago or the quarter’s first day instead, and every change on the page follows; your choice is remembered. A division’s details draw this quarter, the ones before it and the overall score, and an objective’s set its score against an even pace, with every change to it. Scores are recorded as each night ends, so a line grows by a point a day, and a night’s number never changes afterwards. The practice copy has three months of them.

## 2026-12-23 · An objective’s score, night by night
apps: execution, sales
show: trend.open
Beside an objective’s score, a small line shows how it got there, with the change since last week. Click it to see every night the score moved, the key results that moved it and the readings behind them. A KPI that reads other work has a line too, over its readings: its value each night. An objective’s card says how its score changed since last week, wherever you point at one.

## 2026-12-23 · How each score changed since last week
apps: my projects
Under each score, and in the scorecard’s mean, is how much it changed since last week. A KPI that reads other work has a line over its readings, with its value each night. In the timeline, “days behind” no longer covers a gate that comes before the objective’s planned start.

## 2026-12-22 · See who changed what, and put it back
apps: execution, sales, my projects, orders
show: act.open, act.item
Under an objective’s name, and on an order, a line now says who changed it last and when. Click it for everything that has changed there, by day and by person, with each value before and after; the buttons at its top keep to one part of the objective. A key result’s and a stage-gate’s menu has Activity for that one alone. Put back returns one change to how it was and leaves what was changed since, and Bring back returns something that was deleted, with what went with it. It says first what will happen, and it’s saved as your change. An objective’s owners, its division’s lead, the CTO and the CEO see its history, which starts the day this arrives. The practice copy has two weeks of it to try.

## 2026-12-22 · Sign in without leaving the page
apps: planning, execution, sales, my projects, orders, product spec
show: ui.signin
What you change is now saved in the name you’re signed in to the Hub with. When a page has no sign-in, or yours has ended, it says so and asks for your PIN right there, inside Confluence too. What you had changed stays on the page and is saved once you’re in. Signing in on one page signs you in on the others and in the Hub.

## 2026-12-22 · Every change, and who may make it
apps: planning
show: plan.tab.activity, act.rulesOpen
For the CTO and the CEO, Activity lists every change saved in any app: who made it, when, and what it was before, by period, person and place, with a search. The broker also checks each save against the rules the pages already follow, such as who may change the plan or revise one that’s locked; Who may change what in Settings lists them all. The rules start on trial: everything is saved, and Activity shows what would have been refused. Turn them on there and a change that breaks one is no longer saved: the page takes that one back, says who can make it, and saves the rest. A change to an initiative, an objective or a milestone can be put back from its editor, under its name.

## 2026-12-22 · A restore names every gate and target
apps: planning
quiet: yes
When a plan had been revised or locked since a backup, Backups listed a stage-gate or a target added in that time as one more plan version. Each is now listed by its own name, whether it would come back or be removed.

## 2026-12-22 · A backup every night, and a way back
apps: planning
show: bak.open
Every night the broker copies each document: the plan, every division’s, the specifications and the orders. It keeps 30 nights, then one a month for a year. For the CTO and the CEO, Backups in Settings says how last night’s went and lists them all, with what had changed in each. Open one and tick a document to read what would go back to how it was, what would come back and what would be removed, by name; then restore it, for everyone. Several documents can go back together, for a change that was saved in more than one, like closing a quarter. A backup of everything as it stands is kept first, so a restore can be undone the same way. Back up now takes one on the spot, and Download gives any of them as a .zip. If a night is missed, the Overview says so and why. The practice copy has backups of the sample to try it on.

## 2026-12-22 · Tables in half a wide monitor or a small laptop
apps: planning, execution, sales, my projects, orders, product spec
quiet: yes
In a window between a tablet’s width and about 1,300 pixels, a table that doesn’t fit now scrolls in its own box instead of running past the edge of the page or losing its last columns: Milestones, the RAID log, Structure, the orders and Product spec’s metrics. From 1,280 pixels Milestones and the RAID log fit without scrolling. What a row opens is never cut off: in Product spec, the menu of a metric at the bottom of its table was, at any width, and in a narrow window so was Rescore in the RAID log.

## 2026-12-22 · The tables here in a narrower window
apps: usage
quiet: yes
In a window narrower than about 1,340 pixels, People and the other tables scroll in their boxes instead of losing their last columns.

## 2026-12-22 · Orders opens on the last 12 months
apps: orders
Orders now opens on the last 12 months instead of this year, so in January the orders still open from the year before stay in its totals and lists. This year and the other periods are still in Period, on every page. Under the charts by month a new year is named, and a first month that is only part of one says which days it covers. By product type no longer loses its last column in a narrower window, and on a phone the tiles show their whole amounts.

## 2026-12-22 · Close a quarter, and continue what’s left
apps: execution, sales, planning
show: exec.closeQuarter, qc.panelClose
Once a quarter is over, Close Q4 stands beside what is still open from it: in Execution and Sales at the top of the list, and on Planning’s Overview for the CTO and the CEO. One sheet lists a division’s open objectives, and each is achieved, abandoned or continued. Its score is recorded as that quarter’s result whichever you pick. Continue closes it too, and starts a new objective in the current quarter with what’s left: the key results you tick, which its score starts from, and the stage-gates, open orders, Kanban tiles, RAID entries and logic trees that aren’t finished. What’s finished stays on the closed one’s page, which keeps showing its quarter as it ended and links to the new one. Dates move on a quarter unless you change them, and the sheet lists what that moves. Owners and leads close their own; only the CTO and the CEO continue one, and can take it back until the new quarter’s plan locks. End objective opens the same sheet once the quarter is over.

## 2026-12-22 · “This quarter” is the objective’s quarter
apps: execution, sales, my projects, planning
A KPI that counts this quarter’s orders or work now counts its own objective’s quarter. A Q4 key result goes on counting Q4 in January, where it used to start over on January 1, and one that continued counts from the quarter it began in; its editor says so and lets you pick another period.

## 2026-12-22 · Narrow windows, tablets and phones
apps: planning, execution, sales, my projects, orders, product spec
In a narrow window, on a tablet or on a phone, the sidebar moves out of the way. Menu, at the top left, slides it over the page; picking something in it, Escape or a tap beside it closes it. On a phone the bar is one row, with the search behind its own button and Settings at the foot of the menu, and a wide table scrolls in its box instead of widening the page. In Planning the filters and the Gantt’s tools fold behind Filters and Chart options, and the Gantt opens at today.

## 2026-12-22 · This page on a tablet and a phone
apps: usage
In a narrow window, on a tablet or on a phone, the sidebar moves out of the way. Menu, at the top left, slides it over the page; picking something in it, Escape or a tap beside it closes it. A wide table scrolls in its box instead of widening the page.

## 2026-12-22 · Small fixes for closed objectives
apps: execution, sales, my projects, planning, orders
quiet: yes
A closed objective’s page is read as of the day it closed, so nothing on it turns late afterwards, and its Orders tab opens on every order it had. New orders and dependencies no longer offer an objective that has ended, and Order again goes to the one that continues it. Objective titles and Planning’s cards no longer take the top bar’s gray.

## 2026-12-21 · Two people can save at once
apps: planning, execution, sales, my projects, orders, product spec
When someone else saves first, your changes now go in on top of theirs, field by field, and nothing has to be typed again. If you both changed the same thing, the later save wins, and a message names both values with a button that puts the other one back; it stays until you close it. If one of you deleted what the other changed, the first save stands and the second person is told what wasn’t applied. A plan locked while you worked keeps its lock: your changes to it open, filled in, in Revise plan or Revise OKR. A panel left open takes in what someone else saves and marks it, so saving it changes only what you changed. If its item was deleted or its objective ended meanwhile, it says so.

## 2026-12-21 · Ended objectives keep a final score
apps: execution, sales, my projects, planning
show: exec.end
End objective now records the objective’s final score, and nothing on its page changes after that, from any app, not even through an order or a linked KPI, until it’s reopened. Its owners, its division’s lead, the CTO and the CEO can end and reopen it. An objective that ended before today is read-only too: its page shows today’s score, says it isn’t a recorded one, and offers to record it as final.

## 2026-12-21 · Last quarter’s open objectives come first
apps: execution, sales, my projects
When a new quarter starts, the objectives still open from earlier quarters stay in the list, at the top under their own quarter, until each is ended, or moved to a later quarter in Planning. The page still opens on this quarter’s objectives, and picking a quarter shows that quarter alone.

## 2026-12-21 · Pages that update themselves
apps: planning, execution, sales, my projects, orders, product spec
When a newer version of a page is out, New version shows at the top right: press it to load it now. A page in the background, or untouched for 10 minutes, loads it by itself when nothing is open or unsaved, and comes back to the view you were in. It never does while you present. Settings and What’s new say which version you have.

## 2026-12-21 · Small fixes
apps: execution, sales, my projects, planning, orders, product spec
quiet: yes
Product spec now reads the orders and Sales’ objectives, so a target fed by them shows its value there too. Connect data looks for the portal’s new runs each time it opens. Where you can only view a Kanban, it says why its tiles don’t move. Time is up stays inside an objective’s score card, and the faintest gray text is darker.

## 2026-12-21 · Changes that weren’t saved
apps: usage
The table of apps has a Not saved column: the changes a page couldn’t save because someone else had just deleted, locked or ended what was being changed, or because the page was out of date. Point at a number to see which. A save that met someone else’s and merged isn’t counted, and neither is one made offline, which saves later. Changes saved gives the total beside it.

## 2026-12-21 · Revise plan: targets and gate details in the draft
apps: execution, sales
show: gates.revTargets, gates.revDetails
Revise plan now keeps every change in its draft until you commit, on locked and unlocked plans alike, a gate’s targets included: edit or remove one (with Undo), add one, link a metric, change a linked target’s override or unlink it. Cancel throws the draft away. A gate’s Details changes its predecessors and their lag, its intention and its gate ID, and a committed gate you move takes its commitment with it, here and in Build revised plan. Plan history and Compare name each target’s old and new value and each detail that changed. Targets from orders or pulled from other work stay as they are, and a KPI that inherits from a target you remove keeps what it shows. In Sales a locked plan has Revise plan beside Build revised plan, and the revised plan’s banner button reads Build revised plan.

## 2026-12-17 · Loading: the Hub’s card, and the Celadyne logo
apps: planning, execution, sales, my projects, orders, product spec
Each app now opens as the Hub does: one card over the page until its data is in, the Celadyne logo lighting block by block, a line for each step and a bar that fills. If the broker is slow, after 8 seconds the card says so, with Try again, which drops the stuck request and starts the load over; a request with no answer in 20 seconds is given up. A load that can’t finish says why and what to do, counts down to the page’s next try, and Details shows what the broker said. The Celadyne logo now sits at the top left of every app, and lights up while a load you asked for runs, with Updating in the top bar. Offline, the banner says when the page checks again, with Try now.

## 2026-12-17 · Loading: the Hub’s card on this page too
apps: usage
This page now opens as the Hub does: one card over the page until its figures are in, the Celadyne logo lighting block by block and a bar that fills. If the broker is slow, after 8 seconds the card says so, with Try again; a load that can’t finish says why, counts down to the page’s next try, and Details shows what the broker said. The Celadyne logo now sits at the top left.

## 2026-12-17 · Gantt: a Milestones chip, and marked add buttons
apps: planning
show: pgt.showMs
The Gantt’s Show row has a Milestones chip, after Active only. It is on each time you open the page; turn it off and every diamond leaves the chart: the milestones, shared and external ones too, and the steps of milestone key results, with their lines in the key. Bars, projected ends, slips and scores stay as they are, and Export image starts without milestones until you tick them back. The add buttons on a row now show what they add: a circle + for an objective, a bar + for an initiative, beside the diamond + for a milestone.

## 2026-12-17 · Link a metric: filter chips
apps: execution, sales, my projects, product spec
show: kpi.linkFilter, sspec.linkFilter
Link a metric has a row of chips above its list, one for each kind of metric it offers, with how many: Initiatives, Milestones, Products, Models, Key results and Stage-gates. Click one to see only that kind; click it again, or All, to see every one. A metric you had picked that the chip hides is unpicked. In Product spec the chips sort by where a metric lives: Specifications, This product, Initiatives and Other products.

## 2026-12-17 · Initiatives in layers, in every app
apps: my projects, planning, execution, sales, product spec
An initiative under another now shows everywhere it belongs. My Projects puts a project inside the one above it, counts what its score takes in and names where its next milestone is. The Overview counts a milestone shared by two initiatives in both divisions and both products, and says where a slip passed up from below comes from. Link a metric offers the targets of every initiative above the objective’s own, and a KPI pulled from a project reads the projects under it too. An initiative with no product or model of its own takes the one above it; under another it may be set to any product of its division, and a move to another division clears the old division’s product, saying so before you confirm.

## 2026-12-16 · Initiatives in layers, and shared milestones
apps: planning, my projects
show: pgt.popAddInitUnder
Each row on the Gantt now says what it is: layers for a unit or another group, a square for a division, a bar for an initiative, a circle for an objective and the diamond for a milestone, with a ring for each level an initiative or objective sits under another of its kind. A Rows line in the legend says so. An initiative can now sit under another in its own division, as many levels deep as needed: choose Sits under in Edit initiative, or Add initiative under this one on its row, in its details or in Structure. The one above stretches its bar and projected end to cover the ones under it, counts their objectives in its objective score, here and in My Projects, and takes them into its Export timeline; its target score stays its own. Deleting it moves the ones under it up a level, and moving it to another division takes them along. A milestone can now be in more than one initiative, in any division: tick them under Also in these initiatives in Edit milestone. It is listed under each, with a link mark, and counts in each one’s projected end and Export timeline. Delete on one of its rows takes it out of that initiative or deletes it everywhere.

## 2026-12-16 · Planning scores models as Product spec does
apps: planning, product spec, execution, sales, my projects, orders
quiet: yes
Planning now scores a model as its page in Product spec does: with its product’s targets, and the readings that reach its specifications from key results, gates and objectives in Execution. A model, its product and its components read the same in both apps. In Product spec the sidebar and the item cards read the same whichever division is picked, and a sub-product shows its model’s conformance. Readings in Sales still don’t count toward a model. On the Overview, a key result with two or more KPIs lists each under it, a gate lists every target, a pass/fail target reads Pass or Fail, and a KPI scored on a short sample says how many samples are in. Everywhere, a score is never rounded up into a better band or to 100: 79.6 reads 79, at risk.

## 2026-12-15 · Export image: milestone labels never overlap
apps: planning
quiet: yes
Milestones close together on an export image now take as many lines as they need above their bars, so no label is drawn over another; past four lines they had been put on one. A milestone name with no room either side of its diamond is cut short and flagged, with or without a minimum text size. When a minimum closes up the spacing, an external milestone’s outline stays clear of the label under it.

## 2026-12-15 · Export timeline, and external milestones
apps: planning
show: pgt.popExport
An initiative’s details on the Gantt now offer Export timeline: Export image for that initiative alone, its objectives, their work and its milestones. Its dates are its whole timeline, past the Gantt’s Timeframe, Quarter filter and Active only, or the Gantt’s timeframe as the Gantt shows it, and the choice is remembered. For a general audience each objective has a row of its own. A milestone a partner delivers can be marked External in Edit milestone, with the partner’s name: it is drawn inside a second outline on the Gantt and in the images, and tagged External elsewhere. And an objective can start after milestones: its start, and so its projected end, moves with them, and its details say what holds it.

## 2026-12-15 · Initiatives scored by their targets
apps: planning, my projects
An initiative with targets is now scored by them once one has a reading, and its status is its pace through its planned dates, as a key result’s is: on track while its target score is no more than 10 points behind the share of its time used. On the Gantt its bar fills to its target score, with a tick at today. Its details, its card and Structure give both scores, its target’s and its objectives’; My Projects shows a project the same way, and so does a technical export image. Without targets, or until one has a reading, it’s scored by its objectives, as before. Division, unit and company scores still come from objectives.

## 2026-12-14 · Export image: the minimum text size, held
apps: planning
A roadmap image now keeps to your Minimum text size. Words under it are raised to it, and a label too long for its bar sits beside the bar. If the plan then needs more room than the slide or page has, the spacing closes up, then the least needed words give way: the lanes’ spans, the milestones’ dates, then the status words and dates on the bars. A note under the preview says what was left out. A plan too big even so is drawn as large as it fits, and the warning says so. Off gives the image as before, and the technical image is flagged, as before.

## 2026-12-14 · Export image: a minimum text size
apps: planning
Export image has a Minimum under Scale: the smallest text you want on the slide or page, 10 pt for slides and shapes and 8 pt for Letter and A4 to start, or Off, 8, 10 or 12 pt. The image is drawn as you ask; when its smallest words come out under your minimum, a warning under the preview says how small, and what would help, such as how large each division comes out on its own. A name or title cut short is flagged too. Download and Copy still work.

## 2026-12-14 · Export image: Scale, Fill or Fit
apps: planning
Export image has a Scale choice for a slide, a Letter or A4 page, or a custom shape. Fill, now the default, lays the chart out so it reaches both edges of the page, its text growing or shrinking evenly to suit, never stretched. Fit keeps the text at its usual size and shrinks the whole image only when the plan needs more room, which can leave white at the sides. Your choice is remembered in this browser.

## 2026-12-11 · Export image: a shape of your own, tentative goals only
apps: planning
Size has a Custom choice: type a width and height, such as 2:3 for a portrait page or 21:9 for a wide screen, from 4:1 to 1:2. The text stays the size it is on a slide and the chart is laid out again for the shape, never stretched; when the plan needs more room than the shape has, the image shrinks evenly and says by how much. Tentative goals is now Leave out, Include or Only: Only shows just the goals that aren’t committed yet, each in its initiative’s lane, with the rows above them plain in a technical image. A technical image’s key now sits right under its rows.

## 2026-12-11 · Export image: pick divisions, products and models
apps: planning
In Export image, What it covers lets you tick divisions, products and models, and the image shows only those; the Gantt stays as it is. A tick on a product or model narrows its division to it, and each row says how many objectives it holds in view. The ticks start from the Gantt’s Division and Product filters and last until you reload the page.

## 2026-12-11 · Export the Gantt as an image
apps: planning
show: pgt.export
Export image, at the right of the Gantt’s toolbar, makes a picture of the plan to share. For a general audience it draws a roadmap: a lane per initiative, each objective a bar that says how it’s doing in words, with its milestones above. For a technical audience it draws the full Gantt with owner, dates, slip, score and status. It holds what the Gantt shows, filters and Timeframe included. Pick a slide, Letter, A4 or the rows’ own height, color or black and white, and PNG, SVG or PDF, or copy it. Anyone who can see the plan can export it.

## 2026-12-09 · Faster pages
apps: execution, sales, my projects, planning, orders, product spec
quiet: yes
Pages answer sooner, Planning most. A page works out its scores again only when the data changed, not each time you open a menu, type a character or rest on an item. When an app opens it reads the people list and the portfolio together, and the broker sends its answers compressed.

## 2026-12-09 · Pulled scores count Product spec targets
apps: execution, sales
quiet: yes
A KPI that pulls objective, key result or stage-gate scores now counts work whose KPIs take their target from a model or product in Product spec. It read that work as having no score, while the work’s own pages scored it.

## 2026-12-09 · Writing experiments
apps: execution
show: etb.add
An experiment’s sheet is one screen: its plan, its key reads, and its results as a table with a cell for each key read (Hit, Miss or Any) and where each result leads. Under the table it names the outcomes no result takes and the ones two results can both take, with a fix. Add experiment… writes a new one step by step after the result it follows, from a template if one fits, and Step by step does the same for one that exists. Create now adds one with just a name, to log a next step and finish it later, once you’ve seen what it’s missing. In the graph, Not decided marks a result with nothing after it: click it to choose.

## 2026-12-09 · Summaries when resting on an item
apps: execution, sales, my projects, planning, orders, product spec
Rest the pointer on an objective, key result, KPI, stage-gate, tile, risk, experiment, order, milestone or specification. After half a second a card says what a click does there, then a short summary: its score or status, what it holds and what needs attention. Settings › Appearance › Show a summary when resting on an item turns them off, as does Stop showing summaries on the card.

## 2026-12-09 · Help on the Usage page
apps: usage
show: help.open
Rest the pointer on any button to see what it does and who can use it. ? at the right of the top bar opens Help on the page you’re on: its buttons and what’s new.

## 2026-12-09 · Practice copies
apps: execution, sales, my projects, planning, orders, product spec
Each app has a practice copy on the sample data, where nothing is saved, so you can try anything. Help’s Guides opens it, and each guide has Practice this. A list of exercises there ticks itself as you do them, and Start over puts everything back.

## 2026-12-09 · Hover help in Planning, Orders and Product spec
apps: planning, orders, product spec
show: help.open
Rest the pointer on any button to see what it does, who can use it and why it’s off. ? beside Settings opens Help on the page you’re on: its buttons, a guide for every page, what’s new and what the app can do.

## 2026-12-08 · Hover help and the Help button
apps: execution, sales, my projects
show: help.open
Rest the pointer on any button to see what it does, who can use it and why it’s off. ? beside Settings opens Help on the page you’re on: its buttons, guides, what’s new and what the app can do.

## 2026-12-08 · Product KPIs read objective KPIs
apps: product spec, execution, sales, my projects
A product KPI, or a metric of a model’s specifications, can read the key result and stage-gate KPIs objectives already have, so a new product needs nothing recreated below it. Execution, Sales and My Projects say “Read by” on a KPI a product reads, and deleting it says Product spec stops reading it.

## 2026-12-08 · Key results score targets from Product spec
apps: execution, sales, my projects, planning
A key result KPI that takes its target from a model or product in Product spec now scores on the key result, the objective and the sidebar, and a gate linked to it passes only once that target is met.

## 2026-12-08 · Plan lock
apps: planning, execution, sales
show: plk.head
An objective’s plan locks a set number of days into its quarter, or when the CTO or CEO locks it. Then its key results change through Revise OKR and its stage-gates through Revise plan, each with a reason, and every change is a version in Plan history. Readings, check-ins and passing gates stay open.

## 2026-12-08 · Product types by model
apps: planning, orders, execution, sales
A product’s type can vary by model, so HP membrane can be sold as membrane, CCM and MEA. An order line takes its model’s type, and Planning’s Structure has a Type column.

## 2026-12-07 · Layered OKRs
apps: planning, execution, sales
show: xokr.putUnder
An objective can sit under another and count toward one of its key results, directly or through its KPIs. The objective’s head says what it sits under, and Put it under another objective… sets the link.

## 2026-12-07 · The RAID log
apps: execution, sales
show: exec.tab.risks
The Risks tab is now the RAID log: risks (the FMEA), assumptions, issues and dependencies for each objective. The head counts what needs attention.

## 2026-12-07 · My Projects opens on this quarter
apps: my projects
My Projects opens on the current quarter. The quarter menu still offers this quarter and later, and every quarter.

## 2026-12-05 · Tentative goals
apps: planning, execution, sales
Planning can mark an initiative or a milestone tentative while it waits on a decision, a grant or a budget say. Tentative work stays out of division and company scores, and Execution and Sales leave tentative objectives out of their lists.

## 2026-12-04 · Chains of linked KPIs
apps: execution, sales, product spec
show: gates.addLink
Link a gate’s target to a key result’s KPI, and that KPI to a model’s or product’s: a reading posted on the gate now reaches the product. The Linked badge names the whole path.

## 2026-12-02 · How an order line was made
apps: orders, execution
show: exec.tab.orders
The technical update records each CCM, unitized CCM and MEA line’s build: base membrane, coatings, decal presses and catalyst tapes, a row per unit. It writes the line’s production notes as you type.

## 2026-11-24 · Revise plan handles whole workstreams
apps: execution
show: gates.hist.revise
Revise plan adds, renames and removes whole workstreams as well as gates, and comparing two versions names them.

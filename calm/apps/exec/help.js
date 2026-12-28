/* apps/exec: the words of the Execution shell's buttons (Execution and Sales share it), its pages and its guides
   (CONTRACT.md §10; the words reviewed with the help rollout, December 8, 2026). A `sales:` line says it the way
   Sales does. */
HELP.words({
  /* around the page */
  'exec.home': { label: 'Back to all apps', does: 'Open the Celadyne Hub, where every app and your sign-in live. Opens in a new tab.' },
  'exec.nav.mine': { label: 'My Projects', does: 'Everything you own or work on, across every division of both apps, in one tree.' },
  'exec.nav.plan': { label: 'Planning', does: 'The portfolio: initiatives, objectives, milestones and the Gantt. Only the CTO and CEO change it.' },
  'exec.nav.here': { label: 'Execution', does: 'You’re here: R&D objectives, their key results, stage-gates, kanban, RAID log and experiments.',
    sales: { label: 'Sales', does: 'You’re here: business objectives, run the same way as R&D ones, with the orders they take.' } },
  'exec.nav.exec': { label: 'Execution', does: 'R&D objectives, run the same way as business ones: key results, stage-gates, kanban, RAID log and experiments.' },
  'exec.nav.sales': { label: 'Sales', does: 'Business objectives, run the same way as R&D ones, with the orders they take.' },
  'exec.nav.orders': { label: 'Orders', does: 'Every customer order in one place: by product type, ordered and shipped, and what needs attention.' },
  'exec.nav.spec': { label: 'Product spec', does: 'Products and models, their specifications and the KPIs that roll up to them.' },
  'exec.side.division': { label: 'Division', does: 'Pick the division whose objectives the sidebar lists. Execution remembers it for next time.', page: 'overview', group: 'Around the page',
    sales: { does: 'Pick the business division whose objectives the sidebar lists, or All divisions. Sales remembers it for next time.' } },
  'exec.side.all': { label: 'All divisions', does: 'List every division’s objectives in the sidebar, grouped by division.' },
  'exec.side.div': { label: 'A division', does: 'List only this division’s objectives. The app remembers your pick.' },
  'exec.side.ownerClear': { label: 'Owner filter', does: 'Stop filtering the sidebar by this owner and list everyone’s objectives again.', page: 'overview', group: 'Around the page' },
  'exec.side.objective': { act: 'Click to open', label: 'An objective', does: 'Open this objective. The dot is its status and the number its score.', page: 'overview', group: 'Around the page' },
  'exec.result': { label: 'A search result', does: 'Open it where it lives. A Help answer starts its guide or opens Help there.' },
  'exec.save': { label: 'Save', does: 'Save now. Your changes already save on their own a moment after you make them; this just doesn’t wait.', who: 'edit', page: 'overview', group: 'Around the page' },
  'exec.settings': { label: 'Settings', does: 'Light or dark theme, the read-only preview, links that open the app at a division or objective, and who you’re signed in as.', page: 'overview', group: 'Around the page' },
  'exec.openApp': { label: 'Open in Execution', does: 'Open this objective in the full app, with the sidebar and every tab.', sales: { label: 'Open in Sales' } },
  'exec.online': { label: 'Back online', does: 'Try the broker again. Changes made while offline save as soon as it answers.' },
  'exec.tryNow': { label: 'Try now', does: 'Check the broker now instead of at the next check. Changes made while offline save as soon as it answers.', off: 'The page is checking the broker right now.' },
  'exec.emptyAct': { label: 'Get started', does: 'Do what the message above suggests, such as clearing the filters.' },
  'exec.openPlanning': { label: 'Open Planning', does: 'Open Planning, where objectives are added to the portfolio. They show here once they have a division and a quarter.' },

  /* the objective */
  'exec.owner': { label: 'An owner', does: 'List only this person’s objectives in the sidebar. Click again to show everyone’s.', page: 'overview', group: 'The objective' },
  'exec.planning': { label: 'Planning', does: 'Open this objective in Planning, where its owners, quarter and planned window are set.', page: 'overview', group: 'The objective' },
  'exec.end': { label: 'End objective', does: 'Close this objective as achieved or abandoned. Its score is recorded as final, its schedule freezes and its whole page becomes read-only. You can reopen it. Once its quarter is over, it can also continue in the current one.', who: 'owner',
    find: 'close an objective, finish an objective, abandon', page: 'overview', group: 'The objective' },
  'exec.reopen': { label: 'Reopen', does: 'Open an ended objective again, so it can be changed and its schedule and score run as before. Its final score is dropped: ending it again records a new one.', who: 'owner', page: 'overview', group: 'The objective' },
  'exec.recordFinal': { label: 'Record as final', does: 'Keep today’s score as this objective’s final score. It ended before final scores were recorded, so its score could still move; after this, nothing changes it until it’s reopened.', who: 'owner', page: 'overview', group: 'The objective' },
  /* closing a quarter (December 22, mods/qc): the button beside what is still open from it, and the notes on the two objectives */
  'exec.closeQuarter': { label: 'Close the quarter', does: 'Close a quarter that is over: say how each objective still open from it ended, or continue it in the current quarter. Each one’s score is recorded as that quarter’s result, whichever you pick.', who: 'owner',
    find: 'end of quarter, quarter end, roll over, carry over, continue an objective, next quarter', page: 'overview', group: 'Around the page' },
  'exec.nextQuarter': { label: 'Open the next quarter', does: 'Open the objective that has what was left of this one.', page: 'overview', group: 'The objective' },
  'exec.prevQuarter': { label: 'Open the quarter before', does: 'Open the objective this one continues, as it stood when its quarter closed.', page: 'overview', group: 'The objective' },
  'exec.takeBack': { label: 'Take it back', does: 'Undo the continue: this objective is open again with everything that went on, whatever was added since included, and the new objective goes. It asks first. It can’t be undone this way once the new one’s plan is locked or revised, or it has ended.', who: 'admin', find: 'undo continue, reopen', page: 'overview', group: 'The objective' },
  'exec.revise': { label: 'Revise', does: 'Revise the plan: re-date, add or remove stage-gates and whole workstreams, change their targets and details, then commit it as the next version. Earlier versions stay in Plan history.', who: 'edit',
    page: 'overview', group: 'The objective',
    sales: { label: 'Build revised plan', does: 'Commit new dates for the unfinished gates. A committed gate’s commitment moves to its new date.' } },
  'exec.endOutcome': { label: 'Achieved or abandoned', does: 'Say how the objective ended. It shows in its head and in Planning.', who: 'owner' },
  'exec.endSave': { label: 'End objective', does: 'End the objective with the outcome you picked, and record its final score. Its page is read-only until it’s reopened.', who: 'owner' },

  /* the tabs, and a link to one of them */
  'exec.tab.overview': { label: 'Overview', does: 'One table of everything in this objective, its key results, stage-gates, tiles and risks, with what needs attention first.', page: 'overview', group: 'Tabs' },
  'exec.tab.krs': { label: 'Key results', does: 'The key results that score this objective, with their KPIs and readings.', page: 'overview', group: 'Tabs' },
  'exec.tab.samples': { label: 'Samples', does: 'The Analysis Portal’s samples behind this objective’s KPIs: which count, what each measured and what the objective reads now. It’s here once the objective follows the portal.', page: 'overview', group: 'Tabs', sales: { page: [] }, where: 'On an objective that follows the portal' },
  'exec.tab.gates': { label: 'Stage-gates', does: 'The checkpoints this objective has to pass, grouped in workstreams, with their targets and the plan’s versions.', page: 'overview', group: 'Tabs' },
  'exec.tab.kanban': { label: 'Kanban', does: 'The boards and tiles for the day-to-day work, by swimlane and stage.', page: 'overview', group: 'Tabs' },
  'exec.tab.orders': { label: 'Orders', does: 'The customer orders this objective delivers: the technical agreement, building and testing, packing and shipments.', page: 'overview', group: 'Tabs',
    sales: { does: 'The customer orders this objective takes: add them, and follow each through its technical agreement, building and shipping.' } },
  'exec.tab.risks': { label: 'RAID log', does: 'Risks (the FMEA), assumptions, issues and dependencies for this objective, with what needs attention counted.', page: 'overview', group: 'Tabs' },
  'exec.tab.exp': { label: 'Experiments', does: 'The current step, the logic trees and the experiments that answer this objective’s open questions.', page: 'overview', group: 'Tabs', sales: { page: [] } },
  'exec.vlink': { label: 'Link to this view', does: 'Make a link that opens this tab of this objective on a page of its own, editable or read-only. Handy for Confluence or a message.',
    find: 'share, share a view, link, read-only link, confluence', page: 'overview', group: 'Tabs' },
  'exec.vlEdit': { label: 'Editable', does: 'The link opens the view for people to work in, as in the app.' },
  'exec.vlRo': { label: 'Read-only', does: 'The link opens the view to look at only: nothing on it changes anything.' },
  'exec.vlCopy': { label: 'Copy link', does: 'Copy the link to the clipboard, ready for Confluence or a message.' },
  'exec.vlOpen': { label: 'Open in a new tab', does: 'Open the link in a new tab, to see what people will see.' },

  /* Settings */
  'exec.set.theme': { label: 'Theme', does: 'Light, dark, or the system’s. Saved in this browser and shared across the R&D suite.' },
  'exec.set.saveToken': { label: 'Save token', does: 'Keep the broker token in this browser only, so the app can load and save. It never goes in a file or a link.' },
  'exec.set.reload': { label: 'Reload from the broker', does: 'Load everything again from the broker, now.' },
  'exec.set.simFail': { label: 'Simulate a failed load', does: 'Sample only: load as if the broker didn’t answer, to see what the app says and how it recovers.' },
  'exec.set.simNoPortfolio': { label: 'Simulate a missing portfolio', does: 'Sample only: load as if Planning had no portfolio yet, to see what the app says then.' },
  'exec.set.openLink': { label: 'Open a link', does: 'Build a link that opens the app at a division, quarter, product, objective or owner.' },
  'exec.set.goOffline': { label: 'Go offline', does: 'Sample only: act as if the connection dropped. Changes are kept here until you come back online.' },
  'exec.set.goOnline': { label: 'Back online', does: 'Sample only: come back online. Changes kept while offline save now.' },
  'exec.set.conflict': { label: 'Back online after a teammate saved', does: 'Sample only: come back online as if a teammate had saved the same document meanwhile. Your offline changes merge with theirs, and a message says what was replaced or couldn’t be saved.',
    off: 'Make a change while offline first: then there’s something to merge.' },
  'exec.set.teammate': { label: 'Receive a teammate’s change', does: 'Sample only: load a change as if a teammate had just saved one, to see how it shows up here.',
    off: 'Not while offline: come back online first.' },
  'exec.set.recoverScan': { label: 'Recover stranded execution data', does: 'Look for key results, KPIs, gates, boards or a logic tree left in another division’s document after their objective moved, and list them before anything moves.',
    who: 'edit', off: 'Already scanning: wait for the list.' },
  'exec.set.recoverMove': { label: 'Move it all here', does: 'Move the stranded work the scan found back to its objective’s division. Each item says where it goes.', who: 'edit',
    off: 'Already moving: wait for it to finish.' },
  'exec.set.reset': { label: 'Restore the sample data', does: 'Sample only: put the sample data back as it was. Every change made here is discarded.' },
  'exec.link.clear': { label: 'Clear all', does: 'Clear every choice in the link.' },
  'exec.link.copy': { label: 'Copy link', does: 'Copy the link to the clipboard.' },
  'exec.link.open': { label: 'Open this link', does: 'Open the app here, as the link says.' },
  'exec.dlgOk': { label: 'Confirm', does: 'Go ahead with what the message above describes.' }
});

/* ------------------------------------------------------------------ This page, for every tab */
HELP.page('overview', {
  title: 'Overview',
  intro: 'The Overview puts everything in this objective in one table: key results, stage-gates, kanban tiles and risks, each with its status. Needs attention shows only what is off track, at risk or overdue. A row’s name opens it where it lives, and a KPI’s value takes a reading right here. Beside the table: the current step from Experiments and the division’s initiative metrics.',
  guides: ['review', 'post', 'trend', 'undo', 'share'],
  groups: ['The table', 'A row', 'Beside the table', 'The objective', 'Tabs', 'Around the page'],
  sales: { intro: 'The Overview puts everything in this objective in one table: key results, stage-gates, kanban tiles and risks, each with its status. Needs attention shows only what is off track, at risk or overdue. A row’s name opens it where it lives, and a KPI’s value takes a reading right here. Beside the table: the division’s initiative metrics.' }
});
HELP.page('krs', {
  title: 'Key results',
  intro: 'Key results score the objective: its score is their mean. A key result scores from its KPIs, from a % you set, or from milestone steps. The bar shows its score; the mark on it is how much of the quarter has gone, so you can see whether it’s ahead of pace. A partial check-in (a sample still coming in) is discounted until the sample is complete.',
  guides: ['post', 'addkr', 'follow'],
  groups: ['The panel', 'A key result', 'Its KPIs', 'A KPI’s readings', 'Objectives under it'],
  sales: { guides: ['post', 'addkr'] }
});
HELP.page('samples', {
  title: 'Samples',
  intro: 'This objective’s KPIs read the Analysis Portal by themselves. Every sample its people analyze this quarter gives its values within about a minute, unless its cell was built another way than asked. A sample belongs to the day it was tested. The three ways at the top say how the KPIs use them: all from one sample, each from its best, or a statistic over several. Each row is a sample, with what every KPI measured on it and what the objective would score on it alone; fuel cells and electrolyzers are apart when it reads both. Stage-gates read the same samples, each target in its own way.',
  guides: ['samples', 'follow'],
  groups: ['What counts', 'The samples', 'Those that don’t count']
});
HELP.page('gates', {
  title: 'Stage-gates',
  intro: 'A stage-gate is a checkpoint on the way to the objective: a planned date and the targets it has to meet. Gates sit in workstreams. In a chained workstream a gate that finishes late pushes the gates after it; in an independent one each gate keeps its own date. A gate passes on its own once its readiness reaches 100 (every target met), or by hand with Mark complete. Gate health in the objective’s head is the weakest workstream’s.',
  guides: ['pass', 'revise', 'target'],
  groups: ['The panel', 'A workstream', 'A gate', 'Plan history', 'A target’s readings']
});
HELP.page('kanban', {
  title: 'Kanban',
  intro: 'A board is the stages work moves through, as columns, with swimlanes across them. A swimlane can limit how many days a tile spends in each stage and set a deadline, and each tile says whether it’s on time. New tiles wait in the backlog, with no clock running, until they move into a stage. Drag a tile to move it, or open it and pick its stage. A board’s stages can follow an order’s steps, so a tile moves as its order does.',
  guides: ['kanban'],
  groups: ['The board', 'Swimlanes and tiles', 'The backlog']
});
HELP.page('orders', {
  title: 'Orders',
  intro: 'The customer orders this objective delivers. Sales adds them in Sales; here you answer each order’s requirements, build, test and ship. A row says which step the order is at and what it’s waiting on, and Tracked says how its gates and tile follow it. Tick orders to make them count in a key result.',
  guides: ['answer', 'ship'],
  groups: ['The list', 'An order', 'Tracking', 'Orders in a key result'],
  sales: {
    intro: 'The customer orders this objective takes. Add each order here; technical answers its requirements in Execution, then builds, tests and ships it. A row says which step the order is at and what it’s waiting on, and Tracked says how its gates and tile follow it. Tick orders to make them count in a key result.',
    guides: ['order']
  }
});
HELP.page('risks', {
  title: 'RAID log',
  intro: 'Risks, assumptions, issues and dependencies for this objective. Risks are kept as an FMEA: each problem’s failure modes, their effects and causes, every cause scored 1 to 10 for severity, occurrence and detection, and RPN is their product. The cards at the top count what’s open and what needs attention; pick one to show only that part.',
  guides: ['raid'],
  groups: ['The log', 'Risks (the FMEA)', 'Assumptions', 'Issues', 'Dependencies']
});
HELP.page('exp', {
  title: 'Experiments',
  intro: 'The current step is the next experiment to run in each logic tree: its hypothesis, its key reads with their pass criteria, and the readings so far. Conclude it once the reads are in, and the branch its outcome leads to becomes the current step. Below, the whole logic tree as an outline, a graph, a timeline, its JSON or its tests.',
  guides: ['exp', 'exp-add'],
  groups: ['The current step', 'The logic tree', 'In the outline and the graph']
});

/* ------------------------------------------------------------------ guides: real jobs on real data, a step at a time.
   Each step ticks by a rule the engine reads (kit/help.js): tab:<page>, open:<sheet>, saved:<sheet>, saved, seen:<key>. */
HELP.guide('post', {
  title: 'Post a KPI reading', apps: ['exec', 'sales'], mins: 1,
  steps: [
    { say: 'Open the Key results tab.', key: 'exec.tab.krs', done: 'tab:krs' },
    { say: 'Open a key result to see its KPIs.', key: 'kr.row', done: 'seen:kpi.value' },
    { say: 'Click a KPI’s current value, type the reading and press Enter. The key result and the objective rescore at once.', key: 'kpi.value', done: 'saved' }
  ]
});
HELP.guide('pass', {
  title: 'Pass a stage-gate', apps: ['exec', 'sales'], mins: 2,
  steps: [
    { say: 'Open the Stage-gates tab.', key: 'exec.tab.gates', done: 'tab:gates' },
    { say: 'Open a gate’s targets to see what it still needs.', key: 'gates.targets', done: 'seen:kpi.value' },
    { say: 'Post a reading it still needs: at 100% readiness the gate passes on its own. Or click Mark complete to pass it by hand, with the date and why.', key: 'gates.mark', done: 'saved' }
  ]
});
HELP.guide('revise', {
  title: 'Revise the plan', apps: ['exec', 'sales'], mins: 3,
  steps: [
    { say: 'Open the Stage-gates tab.', key: 'exec.tab.gates', done: 'tab:gates' },
    { say: 'Click Revise plan, under Plan history, to start the next version.', key: 'gates.hist.revise', done: 'open:gates.revise',
      lock: { say: 'This objective’s plan is locked: click Revise plan at the top of the tab to change it, with a reason.', key: 'gates.lockRevise' } },
    { say: 'Re-date, add or remove gates and workstreams, change their targets and details, say why, and commit it. The version before stays in Plan history to compare.', key: 'gates.revCommit', done: 'saved:gates.revise' }
  ],
  /* Sales commits new dates for the open gates with Build revised plan (mods/gates); a locked plan has Revise plan there too (December 21) */
  sales: { title: 'Build a revised plan', steps: [
    { say: 'Open the Stage-gates tab.', key: 'exec.tab.gates', done: 'tab:gates' },
    { say: 'Click Build revised plan to commit new dates for the gates still open. When a revised plan is already running, it’s on the plan’s banner.', key: 'gates.recommit', done: 'open:gates.recommit' },
    { say: 'Give each gate its new date, then Enact plan revision. The gates then track against the plan before.', key: 'gates.recEnact', done: 'saved:gates.recommit' }
  ] }
});
HELP.guide('target', {
  title: 'Add a target to a gate', apps: ['exec', 'sales'], mins: 2,
  steps: [
    { say: 'Open the Stage-gates tab.', key: 'exec.tab.gates', done: 'tab:gates' },
    { say: 'Open a gate’s targets.', key: 'gates.targets', done: 'seen:gates.addTarget',
      lock: { say: 'This objective’s plan is locked, so its targets change through Revise plan, with a reason.', key: 'gates.lockRevise' } },
    { say: 'Click Add a target, name it, set the value the gate needs and save.', key: 'gates.addTarget', done: 'saved:kpi.target' }
  ],
  sales: { steps: [
    { say: 'Open the Stage-gates tab.', key: 'exec.tab.gates', done: 'tab:gates' },
    { say: 'Open a gate’s targets.', key: 'gates.targets', done: 'seen:gates.addTarget',
      lock: { say: 'This objective’s plan is locked, so its targets change through Revise plan, with a reason.', key: 'gates.lockRevise' } },
    { say: 'Click Add a target, name it, set the value the gate needs and save.', key: 'gates.addTarget', done: 'saved:kpi.target' }
  ] }
});
HELP.guide('addkr', {
  title: 'Add a key result', apps: ['exec', 'sales'], mins: 2,
  steps: [
    { say: 'Open the Key results tab.', key: 'exec.tab.krs', done: 'tab:krs' },
    { say: 'Click Add key result.', key: 'kr.add', done: 'open:kr.edit',
      lock: { say: 'This objective’s plan is locked, so its key results change through Revise OKR, with a reason.', key: 'kr.lockRevise' } },
    { say: 'Write the statement, choose how it’s tracked, and save.', key: 'kr.save', done: 'saved:kr.edit' }
  ]
});
HELP.guide('review', {
  title: 'See what needs attention', apps: ['exec', 'sales'], mins: 1,
  steps: [
    { say: 'Open the Overview tab.', key: 'exec.tab.overview', done: 'tab:overview' },
    { say: 'Click Needs attention to keep only what’s off track, at risk or overdue.', key: 'review.need', done: 'seen:review.clear' },
    { say: 'Open a key result’s detail to see why: its KPIs and their values.', key: 'review.expand', done: 'seen:review.value' },
    { say: 'Click a key result’s name to open it on Key results, and act on it there.', key: 'review.open', done: 'tab:krs' }
  ]
});
HELP.guide('share', {
  title: 'Share a view of this objective', apps: ['exec', 'sales'], mins: 1,
  steps: [
    { say: 'On the tab you want to share, click Link to this view.', key: 'exec.vlink', done: 'seen:exec.vlCopy' },
    { say: 'Choose Editable or Read-only, then Copy link and paste it where people will open it.', key: 'exec.vlCopy', done: 'seen:exec.vlOpen' }
  ]
});
HELP.guide('follow', {
  title: 'Have KPIs follow the Analysis Portal', apps: ['exec'], mins: 4, who: 'owner', find: 'automatic kpis, portal samples, import readings by themselves, follow the portal',
  steps: [
    { say: 'Open the Key results tab.', key: 'exec.tab.krs', done: 'tab:krs' },
    { say: 'Click Follow the portal. It’s there when a KPI measures something the portal does.', key: 'port.start', done: 'open:port.rule' },
    { say: 'Check whose samples count and how their cells must be built. Each condition says how many it leaves out.', key: 'port.person', done: 'seen:port.buildAdd' },
    { say: 'Check each line: a fuel cell or an electrolyzer, the portal value it reads, its unit and test conditions. Reads now shows the value it would have, and the samples behind it. Then save. The foot of the sheet says how many samples count and what the objective would score.', key: 'port.save', done: 'saved:port.rule' }
  ]
});
HELP.guide('samples', {
  title: 'Leave out a sample that went wrong', apps: ['exec'], mins: 1, find: 'exclude a sample, bad sample, outlier, leaky gasket',
  steps: [
    { say: 'Open the Samples tab.', key: 'exec.tab.samples', done: 'tab:samples' },
    { say: 'On the sample’s row, open the menu at its end.', key: 'port.menu', done: 'seen:port.open' },
    { say: 'Click Leave it out, with a reason. The KPIs read the others at once, and the sample moves to the list below, where it can be counted again.', key: 'port.leave', done: 'saved' }
  ]
});
HELP.guide('close-quarter', {
  title: 'Close a quarter that is over', apps: ['exec', 'sales'], mins: 3, who: 'owner', find: 'end of quarter, quarter end, roll over, carry over, continue an objective, next quarter',
  steps: [
    { say: 'In the sidebar, beside “Still open from” last quarter, click Close. It’s there once a quarter is over with something still open that you may close.', key: 'exec.closeQuarter', done: 'open:qc.close' },
    { say: 'For each objective, pick how it ended. The CTO and the CEO can also continue it in the current quarter: tick the key results that go on, and check what is copied, the new dates and what they move.', key: 'qc.outcome', done: 'seen:qc.save' },
    { say: 'Click Close. Each score is recorded as that quarter’s result, and what you didn’t choose stays open.', key: 'qc.save', done: 'saved:qc.close' }
  ]
});
HELP.guide('trend', {
  title: 'See how a score got where it is', apps: ['exec', 'sales'], mins: 1, find: 'trend, over time, since last week, history of the score, why did the score change, progress',
  steps: [
    { say: 'Beside the objective’s score, click its small line. Each point of the line that opens is a night: point at one to see the score and what moved it. Under it are the key results then and now, and every change with the readings behind it, newest first.', key: 'trend.open', done: 'open:trend.days' }
  ]
});
HELP.guide('undo', {
  title: 'See who changed something, and put it back', apps: ['exec', 'sales'], mins: 1, who: 'owner', find: 'history, who changed this, undo, put back, restore, deleted by mistake, wrong change, activity',
  steps: [
    { say: 'Just deleted or dragged? Undo on the message puts it back for 10 seconds, and so does Ctrl+Z. After that, click the line under the objective’s name that says who changed it last. For one key result or stage-gate, its menu has Activity.', key: 'act.open', done: 'open:act.list' },
    { say: 'Find the change: the newest are at the top, and the buttons above the list keep to one part of the objective. Then click Put back, or Bring back for something deleted.', key: 'act.back', done: 'seen:act.backGo' },
    { say: 'Read what it goes back to, then confirm. Only this change is undone: what was changed since stays.', key: 'act.backGo', done: 'saved:act.list' }
  ]
});
HELP.guide('kanban', {
  title: 'Move a tile to its next stage', apps: ['exec', 'sales'], mins: 1,
  steps: [
    { say: 'Open the Kanban tab.', key: 'exec.tab.kanban', done: 'tab:kanban' },
    { say: 'Open a tile on the board.', key: 'kb.tile', done: 'open:kb.tile' },
    { say: 'Pick its next stage and save. Or drag the tile into the next column.', key: 'kb.tileSave', done: 'saved' }
  ]
});
HELP.guide('answer', {
  title: 'Answer an order’s technical agreement', apps: ['exec'], mins: 2,
  steps: [
    { say: 'Open the Orders tab.', key: 'exec.tab.orders', done: 'tab:orders' },
    { say: 'Open an order that’s waiting on technical.', key: 'ord.open', done: 'open:ord.order' },
    { say: 'Click Answer.', key: 'ord.answer', done: 'open:ord.answer' },
    { say: 'Agree, agree with deviations or push back, check the ship date, then Record agreement.', key: 'ord.answerSave', done: 'saved:ord.answer' }
  ]
});
HELP.guide('order', {
  title: 'Add an order', apps: ['sales'], mins: 2,
  steps: [
    { say: 'Open the Orders tab.', key: 'exec.tab.orders', done: 'tab:orders' },
    { say: 'Click Add order.', key: 'ord.add', done: 'open:ord.add' },
    { say: 'Name the customer and their PO, add what they ordered with its dates, then save. Technical answers it next, in Execution.', key: 'ord.addSave', done: 'saved:ord.add' }
  ]
});
HELP.guide('raid', {
  title: 'Log an issue in the RAID log', apps: ['exec', 'sales'], mins: 1,
  steps: [
    { say: 'Open the RAID log tab.', key: 'exec.tab.risks', done: 'tab:risks' },
    { say: 'Click Add, then Issue.', key: 'raid.add', done: 'open:raid.item' },
    { say: 'Say what went wrong, its priority, owner and target date, then save it.', key: 'raid.itemOk', done: 'saved:raid.item' }
  ]
});
HELP.guide('exp', {
  title: 'Conclude the current step', apps: ['exec'], mins: 2,
  steps: [
    { say: 'Open the Experiments tab.', key: 'exec.tab.exp', done: 'tab:exp' },
    { say: 'Add a reading for each key read that has none.', key: 'step.value', done: 'saved' },
    { say: 'Click Conclude….', key: 'step.conclude', done: 'open:step.rec' },
    { say: 'Pick the outcome the reads support and record it. The branch it leads to becomes the current step.', key: 'step.recordOutcome', done: 'saved:step.rec' }
  ]
});
/* December 9: the writer (Add experiment…) adds the experiment, linked, in one change at its last step */
HELP.guide('exp-add', {
  title: 'Add an experiment with key reads and possible results', apps: ['exec'], mins: 4,
  steps: [
    { say: 'Open the Experiments tab.', key: 'exec.tab.exp', done: 'tab:exp' },
    { say: 'Click Add experiment…, then pick the result it follows. A result not decided yet is a good place to start.', key: 'etb.add', done: 'open:etb.write' },
    { say: 'Name it and say what you expect; a template fills in the rest if one fits. Then add what you’ll measure, each with its pass value: from the experiment before, a KPI, or your own.', key: 'etb.wNext', done: 'seen:etb.wCell' },
    { say: 'Name each outcome you could see, or make it the same as another. Then say what happens after each and click Create experiment.', key: 'etb.wNext', done: 'saved:etb.write' }
  ]
});

/* ------------------------------------------------------------------ what the app can do, by area. `key` is the button
   Show me rings (or @<data-k> for a part of the page); `apps` narrows an item to the apps it's true in. */
HELP.caps('The objective', [
  { text: 'See an objective’s score, pace and schedule at a glance, with what needs attention', where: 'The objective’s head', who: 'all', since: '2026-11-03', key: '@score-panel' },
  { text: 'See an objective’s score over time, and which key results and readings changed it', where: 'The objective’s head › the small line', who: 'all', since: '2026-12-23', key: 'trend.open' },
  { text: 'End an objective as achieved or abandoned, with its final score, and reopen it', where: 'End objective', who: 'owner', since: '2026-11-03', key: 'exec.end' },
  { text: 'See who changed what on an objective, and put one change back', where: 'Under the objective’s name', who: 'owner', since: '2026-12-22', key: 'act.open' },
  { text: 'Close a quarter that is over: end what is still open from it, or continue it in the current quarter', where: 'Sidebar › Still open', who: 'owner', since: '2026-12-22', key: 'exec.closeQuarter' },
  { text: 'Put an objective under another so it counts toward that objective’s key result', where: 'Put it under another objective…', who: 'okr', since: '2026-12-07', key: 'xokr.putUnder' },
  { text: 'List objectives by division, quarter, product or owner', where: 'Sidebar', who: 'all', since: '2026-11-03', key: 'exec.side.division' },
  { text: 'See everything in the objective in one table, with what needs attention first', where: 'Overview › Needs attention', who: 'all', since: '2026-11-03', key: 'review.need' },
  { text: 'Lock an objective’s plan for the quarter, then change it only through a revision with a reason', where: 'The objective’s head › Plan lock', who: 'admin', since: '2026-12-07', key: 'plk.head' }
]);
HELP.caps('Key results and KPIs', [
  { text: 'Add key results tracked by KPIs, a %, or milestone steps', where: 'Key results › Add key result', who: 'edit', since: '2026-11-03', key: 'kr.add' },
  { text: 'Post a reading, or a sample of readings, on any KPI', where: 'A KPI’s value', who: 'edit', since: '2026-11-03', key: 'kpi.value' },
  { text: 'Bring readings in from an Analysis Portal run, of a fuel cell or an electrolyzer, each in its KPI’s unit', where: 'A key result’s menu › Connect data', who: 'edit', since: '2026-11-03', key: 'kr.menu' },
  { text: 'Have an objective’s KPIs take their values from the Analysis Portal by themselves: every sample its people analyze, one for all, each one’s best, or a statistic', where: 'Key results › Follow the portal', who: 'owner', since: '2026-12-24', key: 'port.start', apps: ['exec'] },
  { text: 'Choose a fuel cell or an electrolyzer for each KPI that follows the portal, and its unit: a new one converts its target and its readings', where: 'Samples › Change what counts', who: 'owner', since: '2026-12-27', key: 'port.edit', apps: ['exec'] },
  { text: 'See the samples each KPI’s score rests on, right under it', where: 'Key results and Stage-gates, on an objective that follows the portal', who: 'all', since: '2026-12-27', key: 'port.toTab', apps: ['exec'] },
  { text: 'See every sample behind an objective, what it would score on each, and leave one out with a reason', where: 'Samples', who: 'all', since: '2026-12-24', key: 'exec.tab.samples', apps: ['exec'] },
  { text: 'Link a KPI up to a model, product or initiative KPI, so readings flow up the chain', where: 'A key result’s menu › Link a metric', who: 'edit', since: '2026-12-04', key: 'kr.menu' },
  { text: 'Pull a KPI from other work: another objective’s score, a gate’s days late, a tile finished', where: 'Add KPI › Pulled from other work', who: 'lead', since: '2026-10-19', key: 'kr.menu' },
  { text: 'Score a key result from customer orders: money, delivery, requirements', where: 'Add KPI › From the orders', who: 'edit', since: '2026-11-10', key: 'kr.menu' }
]);
HELP.caps('Stage-gates and the plan', [
  { text: 'Group gates in workstreams that run chained or independent', where: 'Stage-gates › Add workstream', who: 'edit', since: '2026-11-03', key: 'gates.addWs' },
  { text: 'Have a gate’s targets read the portal’s samples: shown once, or on three cells in a row', where: 'Samples › Change what counts', who: 'owner', since: '2026-12-24', key: 'port.edit', apps: ['exec'] },
  { text: 'Pass gates by their targets, or by hand with a reason', where: 'Mark complete', who: 'edit', since: '2026-11-03', key: 'gates.mark' },
  { text: 'Commit a gate’s date so late gates upstream don’t push it', where: 'A gate › Scheduling', who: 'edit', since: '2026-11-03', key: 'gates.name' },
  { text: 'Set predecessors, with a lag, across the division’s objectives', where: 'A gate › Scheduling', who: 'edit', since: '2026-11-03', key: 'gates.name' },
  { text: 'Revise the plan as a new version, whole workstreams included, and compare versions', where: 'Plan history › Revise plan', who: 'edit', since: '2026-11-24', key: 'gates.hist.revise' }
]);
HELP.caps('Kanban', [
  { text: 'Run boards of stages and swimlanes, each swimlane with its own day limit and deadline', where: 'Kanban › Add board', who: 'edit', since: '2026-11-03', key: 'kb.addBoard' },
  { text: 'Keep a backlog of tiles that wait, with no clock running, until they start', where: 'Kanban › Backlog', who: 'edit', since: '2026-11-03', key: 'kb.backlog' },
  { text: 'Move a tile by dragging it, or open it to assign it and pick its stage', where: 'A tile', who: 'edit', since: '2026-11-03', key: 'kb.tile' },
  { text: 'Choose how long finished tiles stay on a board, just for you', where: 'Finished tiles', who: 'all', since: '2026-11-03', key: 'kb.doneMenu' }
]);
HELP.caps('Orders', [
  { text: 'Add a customer’s order: what they ordered, its dates and how it’s paid', where: 'Orders › Add order', who: 'edit', since: '2026-11-09', key: 'ord.add', apps: ['sales'] },
  { text: 'Approve technical’s answer to an order, or send it back', where: 'An order › Approve', who: 'edit', since: '2026-11-09', key: 'ord.open', apps: ['sales'] },
  { text: 'Answer an order’s technical agreement: agree, agree with deviations, or push back', where: 'An order › Answer', who: 'edit', since: '2026-11-09', key: 'ord.open', apps: ['exec'] },
  { text: 'Record building, testing and shipping in the order’s technical update', where: 'An order › Technical update', who: 'edit', since: '2026-11-13', key: 'ord.open', apps: ['exec'] },
  { text: 'Set how this objective’s orders are tracked: their gates, targets and tile', where: 'Orders › Set a rule', who: 'owner', since: '2026-11-10', key: 'ord.rule' },
  { text: 'Make orders count in a key result, as milestone steps or a KPI', where: 'Tick orders › Use in a key result', who: 'owner', since: '2026-11-10', key: 'exec.tab.orders' }
]);
HELP.caps('RAID log', [
  { text: 'Keep risks as an FMEA: failure modes, effects, causes and their RPN', where: 'RAID log › Add problem', who: 'edit', since: '2026-11-03', key: 'fmea.add' },
  { text: 'Track assumptions until they hold or prove wrong', where: 'RAID log › Add assumption', who: 'edit', since: '2026-12-07', key: 'raid.addA' },
  { text: 'Raise issues from scratch, or from a risk’s cause that happened', where: 'RAID log › Raise an issue', who: 'edit', since: '2026-12-07', key: 'raid.addI' },
  { text: 'Track what this objective needs from others, and by when', where: 'RAID log › Add dependency', who: 'edit', since: '2026-12-07', key: 'raid.addD' }
]);
HELP.caps('Experiments', [
  { text: 'Plan logic trees of experiments, each with its own root question', where: 'Experiments › New tree', who: 'edit', since: '2026-11-03', key: 'step.newTree', apps: ['exec'] },
  { text: 'Record key reads and conclude a step, which picks the next branch', where: 'The current step › Conclude…', who: 'edit', since: '2026-11-03', key: 'step.conclude', apps: ['exec'] },
  { text: 'See a logic tree as an outline, a graph, a timeline or its JSON', where: 'The logic tree', who: 'all', since: '2026-11-03', key: 'etb.graph', apps: ['exec'] },
  { text: 'Write an experiment step by step, from a template, and see the outcomes no result takes', where: 'The logic tree › Add experiment…', who: 'edit', since: '2026-12-09', key: 'etb.add', apps: ['exec'] },
  { text: 'Bring key reads in from an Analysis Portal run', where: 'The current step › Connect data', who: 'edit', since: '2026-11-03', key: 'step.connect', apps: ['exec'] }
]);
HELP.caps('Sharing and finding', [
  { text: 'Link to one view of an objective, editable or read-only', where: 'Link to this view', who: 'all', since: '2026-11-03', key: 'exec.vlink' },
  { text: 'Open the app at a division, quarter, product, objective or owner from a link', where: 'Settings › Open a link', who: 'all', since: '2026-11-03', key: 'exec.settings' },
  { text: 'Find any objective, key result, KPI, gate, tile or risk, or ask how to do something', where: 'Search', who: 'all', since: '2026-11-03', key: '@search' },
  { text: 'Light, dark or the system’s theme, and a read-only preview', where: 'Settings', who: 'all', since: '2026-11-03', key: 'exec.settings' },
  { text: 'See what any button does, with step-by-step guides and what’s new', where: 'Help', who: 'all', since: '2026-12-08', key: 'help.open' }
]);

/* ------------------------------------------------------------------ the practice copies' exercises (help's patch 2):
   they tick themselves by their rule. Execution's first nine are board W3's, at least one per tab, with one since for scores over time,
   one for the portal's samples (a practice copy has cells for it: mods/port/seed.js) and one for Undo; Sales' four are settled in the patch. One whose change saves in place (done: 'saved') ticks on a change saved after pressing its button, or the
   one Show me opens first. */
HELP.exercise('x-need', { text: 'Show only what needs attention on the Overview.', key: 'review.need', done: 'seen:review.clear', apps: ['exec'] });
HELP.exercise('x-trend', { text: 'Find the night the score of “Qualify the 10-cell short stack for durability testing” last moved, and why.', key: 'trend.open', done: 'open:trend.days@OBJ-EL-2026Q4-01', apps: ['exec'] });
HELP.exercise('x-post', { text: 'Post a reading for H₂ in O₂ crossover.', key: 'kpi.value@KPI-EL-2026Q4-01-3-1', open: 'kr.row@KR-EL-2026Q4-01-3', done: 'saved', apps: ['exec'] });
HELP.exercise('x-a2', { text: 'Open SG-A2’s targets and see what it still needs.', key: 'gates.targets@SG-EL-2026Q4-01-2', done: 'seen:kpi.value@KPI-EL-2026Q4-01-5-1', apps: ['exec'] });
HELP.exercise('x-a3', { text: 'Mark SG-A3 complete, with a reason.', key: 'gates.mark@SG-EL-2026Q4-01-3', done: 'saved:gates.done@SG-EL-2026Q4-01-3', apps: ['exec'] });
HELP.exercise('x-follow', { text: 'Have this objective’s KPIs follow the Analysis Portal, then see its samples.', key: 'port.save', open: 'port.start', done: 'saved:port.rule', apps: ['exec'], who: 'owner' });
HELP.exercise('x-kb', { text: 'Move a tile on the Short-stack build board to its next stage.', key: 'kb.tileSave', open: 'kb.tile', done: 'saved', apps: ['exec'] });
HELP.exercise('x-undo', { text: 'Delete a tile, then bring it back with Undo before its ten seconds are up.', key: 'ui.undo', open: 'kb.tile', done: 'saved', apps: ['exec'] });
HELP.exercise('x-answer', { text: 'Answer PO-1043 for Ridgeline Power.', key: 'ord.open@ord-1043', done: 'saved:ord.answer@ord-1043', apps: ['exec'] });
HELP.exercise('x-issue', { text: 'Log an issue in the RAID log.', key: 'raid.addIssue', open: 'raid.add', done: 'saved:raid.item', apps: ['exec'] });
HELP.exercise('x-exp', { text: 'Add an experiment to the logic tree.', key: 'etb.add', done: 'saved:etb.write', apps: ['exec'] });
HELP.exercise('x-link', { text: 'Make a read-only link to this view.', key: 'exec.vlRo', open: 'exec.vlink', done: 'seen:exec.vlCopy@ro', apps: ['exec', 'sales'] });
HELP.exercise('s-order', { text: 'Add an order.', key: 'ord.add', done: 'saved:ord.add', apps: ['sales'] });
HELP.exercise('s-deliver', { text: 'Record PO-1038’s delivery to Ridgeline Power as accepted.', key: 'ord.open@ord-1038', done: 'saved:ord.mark@ord-1038', apps: ['sales'] });
/* a KPI that reads the orders: its objective's owners and its division's leads */
HELP.exercise('s-kpi', { text: 'Add a KPI that reads the orders to KR2, Grow qualified pipeline.', key: 'kpi.add', open: 'kr.row@KR-BD-2026Q4-01-2', done: 'saved:pull.build', apps: ['sales'], who: 'owner' });

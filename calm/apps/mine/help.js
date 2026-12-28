/* apps/mine: the words of My Projects' buttons, its pages and its guides (CONTRACT.md §10). My Projects has three
   pages: My Projects, and for leads Owned Projects and Team Projects. */
HELP.words({
  /* around the page */
  'mine.home': { label: 'Back to all apps', does: 'Open the Celadyne Hub, where every app and your sign-in live. Opens in a new tab.' },
  'mine.nav.here': { label: 'My Projects', does: 'You’re here: everything you own or work on, across every division of both apps, in one tree.' },
  'mine.nav.plan': { label: 'Planning', does: 'The portfolio: initiatives, objectives, milestones and the Gantt. Only the CTO and CEO change it.' },
  'mine.nav.exec': { label: 'Execution', does: 'R&D objectives: their key results, stage-gates, kanban, RAID log and experiments.' },
  'mine.nav.sales': { label: 'Sales', does: 'Business objectives, run the same way as R&D ones, with the orders they take.' },
  'mine.nav.orders': { label: 'Orders', does: 'Every customer order in one place: by product type, ordered and shipped, and what needs attention.' },
  'mine.nav.spec': { label: 'Product spec', does: 'Products and models, their specifications and the KPIs that roll up to them.' },
  'mine.save': { label: 'Save', does: 'Save now. Readings you post here already save on their own a moment after you post them; this just doesn’t wait.', who: 'edit',
    page: ['mine', 'owned', 'team'], group: 'Around the page' },
  'mine.settings': { label: 'Settings', does: 'Light or dark theme, which divisions Team Projects covers, and who you’re signed in as.', page: ['mine', 'owned', 'team'], group: 'Around the page' },
  'mine.online': { label: 'Back online', does: 'Try the broker again. Readings posted while offline save as soon as it answers.' },
  'mine.tryNow': { label: 'Try now', does: 'Check the broker now instead of at the next check. Readings posted while offline save as soon as it answers.', off: 'The page is checking the broker right now.' },
  'mine.scope': { label: 'Change divisions', does: 'Choose the divisions Team Projects covers. Kept in this browser.', who: 'lead', page: 'team', group: 'Around the page' },
  'mine.view.owned': { label: 'Owned Projects', does: 'The projects you own, and only those. One under another project sits inside it, so the one above shows too.', who: 'lead', page: ['owned', 'team'], group: 'Around the page' },
  'mine.view.team': { label: 'Team Projects', does: 'Every project in the divisions you lead, whoever owns it.', who: 'lead', page: ['owned', 'team'], group: 'Around the page' },

  /* grouping and sorting */
  'mine.arrange': { label: 'Group and sort', does: 'Group the tree by division, project, quarter or owner, in as many levels as you like, and choose how rows sort. Kept in this browser.',
    page: ['mine', 'owned', 'team'], group: 'The tree' },
  'mine.arrangeRm': { label: 'Remove level', does: 'Take this grouping level out.' },
  'mine.arrangeReset': { label: 'Back to the default', does: 'Group and sort the tree the way it starts.' },

  /* every project in view */
  'mine.rollGo': { act: 'Click to show it below', label: 'A project', does: 'Jump to this project in the tree below.', page: ['mine', 'owned', 'team'], group: 'Scorecard and timeline' },
  'mine.rollDue': { label: 'Readings due', does: 'Show only the readings that are due in the tree below, or every row again.', page: ['mine', 'owned', 'team'], group: 'Scorecard and timeline' },
  'mine.alarmShow': { label: 'Show it', does: 'Show what needs attention in the tree below.', page: ['mine', 'owned', 'team'], group: 'Scorecard and timeline' },
  'mine.tlToggle': { label: 'Expand or collapse', does: 'Open or fold this group in the timeline.', page: ['mine', 'owned', 'team'], group: 'Scorecard and timeline' },
  'mine.tlOpen': { act: 'Click to show only it below', label: 'A row of the timeline', does: 'Show only this project, or this group, in the tree below.', page: ['mine', 'owned', 'team'], group: 'Scorecard and timeline' },

  /* the tree */
  'mine.needsCheckin': { label: 'Needs a check-in', does: 'Show only the KPIs with a reading due, or every row again.', find: 'readings due, check in, what do I need to post', page: ['mine', 'owned', 'team'], group: 'The tree' },
  'mine.expandAll': { label: 'Expand all', does: 'Open every row of the tree.', page: ['mine', 'owned', 'team'], group: 'The tree' },
  'mine.collapse': { label: 'Collapse to objectives', does: 'Fold the tree back to its objectives.', page: ['mine', 'owned', 'team'], group: 'The tree' },
  'mine.rowToggle': { label: 'Expand or collapse', does: 'Open or fold this row: an objective’s key results and gates, a key result’s KPIs.', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.rowGroup': { act: 'Click to open it', label: 'A group', does: 'Open this division, initiative or project where it lives.', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.rowOpen': { act: 'Click to open', label: 'An item’s name', does: 'Open it where it lives, in Execution or Sales, at its tab.', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.rowValue': { act: 'Click to post a reading', label: 'A KPI’s value', does: 'Post a reading: click, type the value, press Enter. The key result and the objective rescore at once. A KPI that takes a sample opens its readings.',
    who: 'edit', find: 'post a reading, check in, update a kpi', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.rowAct': { label: 'Plan it', does: 'Open the objective in the app it belongs to, to give it key results or stage-gates.', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.value': { act: 'Click to see its readings', label: 'A reading', does: 'See this KPI’s readings and add one.', who: 'edit', page: ['mine', 'owned', 'team'], group: 'A row' },
  'mine.popClose': { label: 'Close readings', does: 'Close the readings.' },
  'mine.readingRm': { label: 'Remove reading', does: 'Take this reading out of the sample. The score is worked out again from the rest. You’ll have 10 seconds to undo it.', who: 'edit' },
  'mine.readingAdd': { label: 'Add', does: 'Add the values typed in the box, one reading each.', who: 'edit' },
  'mine.newBatch': { label: 'New batch', does: 'Start a fresh sample. Earlier readings are kept but stop counting.', who: 'edit' },
  'mine.clearFilters': { label: 'Clear filters', does: 'Show every row again: the quarter, the name filter and Needs a check-in are cleared.' },
  'mine.emptyAct': { label: 'Get started', does: 'Do what the message above suggests, such as clearing the filters.' },

  /* Settings */
  'mine.set.theme': { label: 'Theme', does: 'Light, dark, or the system’s. Saved in this browser and shared across the R&D suite.' },
  'mine.set.saveToken': { label: 'Save token', does: 'Keep the broker token in this browser only, so the app can load and save. It never goes in a file or a link.' },
  'mine.set.reload': { label: 'Reload from the broker', does: 'Load everything again from the broker, now.' },
  'mine.set.reset': { label: 'Restore the sample data', does: 'Sample only: put the sample data back as it was. Every change made here is discarded.' },
  'mine.dlgOk': { label: 'Confirm', does: 'Go ahead with what the message above describes.' }
});

/* ------------------------------------------------------------------ This page */
HELP.page('mine', {
  title: 'My Projects',
  intro: 'Everything you own or work on, across every division of Execution and Sales, in one tree: each objective with its key results, stage-gates and KPIs. Post a reading right here, and see what needs a check-in. Above the tree, a scorecard and a timeline of every project in view.',
  guides: ['post'],
  groups: ['Scorecard and timeline', 'Your portal samples', 'The tree', 'A row', 'Around the page']
});
HELP.page('owned', {
  title: 'Owned Projects',
  intro: 'The projects you own, across every division you lead, in one tree with their key results, stage-gates and KPIs. Team Projects shows every project in those divisions.',
  guides: ['post'],
  groups: ['Scorecard and timeline', 'The tree', 'A row', 'Around the page']
});
HELP.page('team', {
  title: 'Team Projects',
  intro: 'Every project in the divisions you lead, whoever owns it, in one tree with their key results, stage-gates and KPIs. Change divisions picks which divisions it covers.',
  guides: ['post'],
  groups: ['Scorecard and timeline', 'The tree', 'A row', 'Around the page']
});

/* ------------------------------------------------------------------ the guide (each step ticks by a rule kit/help.js reads) */
HELP.guide('post', {
  title: 'Post a KPI reading', apps: ['mine'], mins: 1,
  steps: [
    { say: 'Open a project in the tree to see its key results and KPIs.', key: 'mine.rowToggle', done: 'seen:mine.rowValue' },
    { say: 'Click a KPI’s value, type the reading and press Enter. Its key result and objective rescore at once, here and in their app.', key: 'mine.rowValue', done: 'saved' }
  ]
});

/* ------------------------------------------------------------------ what it can do */
HELP.caps('My Projects', [
  { text: 'See everything you own or work on, across both apps, in one tree', where: 'My Projects', who: 'all', since: '2026-11-03', key: 'mine.rowOpen', apps: ['mine'] },
  { text: 'Post a reading on any of your KPIs without leaving the tree', where: 'A KPI’s value', who: 'edit', since: '2026-11-03', key: 'mine.rowValue', apps: ['mine'] },
  { text: 'Show only the readings that are due', where: 'Needs a check-in', who: 'all', since: '2026-11-03', key: 'mine.needsCheckin', apps: ['mine'] },
  { text: 'See how each score here changed since last week', where: 'Under each score, and in the scorecard', who: 'all', since: '2026-12-23', key: '@roll-since', apps: ['mine'] },
  { text: 'See who changed one of your objectives last, and everything changed on it', where: 'An objective’s row', who: 'owner', since: '2026-12-22', key: 'act.open', apps: ['mine'] },
  { text: 'See every sample you analyzed in the Analysis Portal this quarter, and which objective it counts toward', where: 'Your portal samples', who: 'all', since: '2026-12-24', key: 'port.mineGo', apps: ['mine'] },
  { text: 'See the samples each KPI’s score rests on, right under it', where: 'A KPI that reads the Analysis Portal', who: 'all', since: '2026-12-27', key: 'mine.rowValue', apps: ['mine'] },
  { text: 'Group the tree by division, project, quarter or owner, and sort it', where: 'Group and sort', who: 'all', since: '2026-11-03', key: 'mine.arrange', apps: ['mine'] },
  { text: 'See every project in the divisions you lead, or only the ones you own', where: 'Owned Projects and Team Projects', who: 'lead', since: '2026-11-03', key: 'mine.view.team', apps: ['mine'] }
]);

/* ------------------------------------------------------------------ the practice copy's exercises (help's patch 2). A
   key result's progress and a milestone step's completion change with the same button; opening an objective in
   Execution leaves the page, so nothing here could tick it. */
HELP.exercise('m-read', { text: 'Post a reading on a key read in your tree.', key: 'mine.readingAdd', open: 'mine.value', done: 'saved', apps: ['mine'] });
HELP.exercise('m-progress', { text: 'Update a key result’s progress, or mark a milestone step done, from the tree.', key: 'mine.rowValue', done: 'saved', apps: ['mine'] });
HELP.exercise('m-check', { text: 'Show only what needs a check-in.', key: 'mine.needsCheckin', done: 'seen:mine.clearFilters', apps: ['mine'] });

/* apps/plan: the words of the Planning shell's buttons, its pages, guides, capabilities and its practice copy's
   exercises (CONTRACT.md §10; help's patch 2, December 8, 2026). Planning is view only for everyone but the CTO and
   the CEO, so the buttons that change the plan say so (who: admin), and so do its four guides that change it (R-5). */
HELP.words({
  /* around the page */
  'plan.allApps': { label: 'All apps', does: 'Back to the Celadyne Hub, where every app and your sign-in live.' },
  'plan.nav.mine': { label: 'My Projects', does: 'Everything you own or work on, across every division of both apps, in one tree.' },
  'plan.nav.here': { label: 'Planning', does: 'You’re here: the portfolio, its structure, the Gantt and the milestones. Only the CTO and CEO change it.' },
  'plan.nav.exec': { label: 'Execution', does: 'R&D objectives, run day to day: key results, stage-gates, kanban, RAID log and experiments.' },
  'plan.nav.sales': { label: 'Sales', does: 'Business objectives, run the same way as R&D ones, with the orders they take.' },
  'plan.nav.orders': { label: 'Orders', does: 'Every customer order in one place: by product type, ordered and shipped, and what needs attention.' },
  'plan.nav.spec': { label: 'Product spec', does: 'Products and models, their specifications and the KPIs that roll up to them.' },
  'plan.save': { label: 'Save', does: 'Save now. Changes already save on their own a moment after you make them; this just doesn’t wait.', who: 'admin',
    page: 'overview', group: 'Around the page' },
  'plan.settings': { label: 'Settings', does: 'Light or dark theme, the read-only preview and present mode, the broker token, and links that open Planning on a tab with its filters set. The CTO and the CEO also have the plan lock and the backups here.',
    page: 'overview', group: 'Around the page' },
  'plan.exitPresent': { label: 'Exit present mode', does: 'Bring back the top bar and the filters. Present mode shows the plan read-only, for a screen or a slide.' },
  'plan.loadAct': { label: 'Try again', does: 'Do what the message says: load the portfolio from the broker again, or open Settings to add the token.' },
  'plan.openFull': { label: 'Open the full page to edit', does: 'Inside Confluence your Hub sign-in isn’t visible, so the plan is view only there. This opens Planning on a page of its own, signed in.' },

  /* the tabs */
  'plan.tab.overview': { label: 'Overview', does: 'Scores across the portfolio: the company’s, each unit’s and division’s, by quarter and by status, with tentative goals and what’s active this quarter.',
    page: 'overview', group: 'Tabs' },
  'plan.tab.structure': { label: 'Structure', does: 'The portfolio as a tree: units and divisions, products and models, initiatives with their objectives and milestones. Each name opens its lineage.',
    page: 'overview', group: 'Tabs' },
  'plan.tab.gantt': { label: 'Gantt', does: 'Initiatives, objectives and milestones on a timeline, with their planned dates, slips and what they wait on.', page: 'overview', group: 'Tabs' },
  'plan.tab.activity': { label: 'Activity', does: 'Every saved change in every app: who made it, when and where, newest first. Only the CTO and the CEO have this tab.', who: 'admin', page: 'overview', group: 'Tabs', find: 'history, audit, who changed what, log, changes' },
  'plan.tab.milestones': { label: 'Milestones', does: 'Every milestone by division, product and model, with its planned date, its status and its report.', page: 'overview', group: 'Tabs' },

  /* the filter bar (Structure, Gantt and Milestones) */
  'plan.fb.hier': { label: 'Hierarchy', does: 'Group the page the way the portfolio is built: unit, division, initiative, then objective.', page: ['structure', 'gantt', 'milestones'], group: 'Filters' },
  'plan.fb.custom': { label: 'Custom', does: 'Group objectives by the levels you pick, such as division then quarter. With no levels they show as one list.',
    find: 'group by quarter, group by owner, group objectives', page: ['structure', 'gantt', 'milestones'], group: 'Filters' },
  'plan.fb.levelRemove': { label: 'Remove level', does: 'Take this level out of the custom grouping.' },
  'plan.fb.chipClear': { label: 'Clear this filter', does: 'Stop filtering by this one. The others stay.', page: ['structure', 'gantt', 'milestones'], group: 'Filters' },
  'plan.fb.clearAll': { label: 'Clear all', does: 'Clear every filter, so the page shows the whole portfolio again.', page: ['structure', 'gantt', 'milestones'], group: 'Filters' },
  /* on a phone (December 22, S-2 A) */
  'plan.foldFilters': { label: 'Filters', does: 'Show the grouping and the filters, or fold them away. The button says how many are on.' },
  'plan.foldTools': { label: 'Chart options', does: 'Show the Gantt’s tools, such as Timeframe, Milestones and Collapse to, or fold them away.' },

  /* Settings */
  'plan.set.theme': { label: 'Theme', does: 'Light, dark, or the system’s. Saved in this browser and shared across the R&D suite.' },
  'plan.set.saveToken': { label: 'Save token', does: 'Keep the broker token in this browser only, so Planning can load and save. It never goes in a file or a link.' },
  'plan.set.reload': { label: 'Load from the broker', does: 'Load the portfolio and every division’s document from the broker again, now.' },
  'plan.set.removeToken': { label: 'Remove token', does: 'Forget the broker token in this browser. Planning stops loading and saving until one is saved again.' },
  'plan.set.teammate': { label: 'A teammate saves a change', does: 'Sample only: load a change as if a teammate had just saved one, to see how it shows up here.',
    off: 'Needs a broker token, and not while offline.' },
  'plan.set.armMerge': { label: 'Next save: someone saved first', does: 'Sample only: a teammate changes another part of the plan just before your next change, and the two merge.' },
  'plan.set.armFail': { label: 'Next save: someone changed the same thing', does: 'Sample only: a teammate changes the same thing just before your next change. Yours goes in, and a message says what it replaced, with a button that puts it back.' },
  'plan.set.disarm': { label: 'Cancel', does: 'Sample only: the next save goes through as usual, with no conflict.' },
  'plan.set.reset': { label: 'Restore the sample data', does: 'Sample only: put the sample portfolio back as it was. Every change made here is discarded.' },
  'plan.link.copy': { label: 'Copy link', does: 'Copy the link to the clipboard, ready for Confluence or a message.' },
  'plan.link.openHere': { label: 'Open this link here', does: 'Open Planning here, as the link says: its tab, filters and display options.' },
  'plan.link.openPaste': { label: 'Open', does: 'Open Planning as the pasted link says.', off: 'Paste a Planning link first.' },
  'plan.dlgOk': { label: 'Confirm', does: 'Go ahead with what the message above describes.' }
});

/* ------------------------------------------------------------------ This page, for every tab */
HELP.page('overview', {
  title: 'Overview',
  intro: 'The portfolio’s scores at a glance, and how they got here. The company score is the mean of the divisions’, and each unit’s is a flat mean of its objectives. The lines follow this quarter’s objectives, with a point for each night; What moved lists the objectives whose score changed since last week, and the key results and readings behind it. Tentative goals rest on a decision outside the plan, so they count toward no score until they’re committed. Below: what’s active this quarter, and scores by product and model.',
  guides: ['plan-moved', 'plan-tentative', 'plan-restore'],
  groups: ['Scores over time', 'Tentative goals', 'Plan locks', 'Tabs', 'Around the page']
});
HELP.page('structure', {
  title: 'Structure',
  intro: 'How the portfolio is built: units hold divisions; a division has products, each with its models, and initiatives, each with its objectives and milestones. Click a name to see its lineage, what it sits under and what’s under it. The CTO and CEO add and change things here, from the Add buttons and each row’s menu.',
  guides: ['plan-addobj', 'plan-lineage'],
  groups: ['Units and divisions', 'Products and models', 'Initiatives, objectives and milestones', 'A row', 'Grouped objectives', 'Filters']
});
HELP.page('gantt', {
  title: 'Gantt',
  intro: 'Initiatives, objectives and milestones on a timeline. A bar is its planned window; a click shows its details, and the CTO and CEO move it by dragging or a week at a time. Collapse to a level, show only what’s active, and use Timeframe to keep to the quarters you pick. An initiative with a target read is colored by its pace through its planned dates, its bar filled to its target score and ticked at today. A locked objective’s bar doesn’t drag: its dates change in Edit objective, with a reason. A milestone a partner delivers is drawn inside a second outline; an objective that starts after milestones moves with them, and its details say what holds it. An initiative’s details export its own timeline as an image.',
  guides: ['plan-move', 'plan-quarter'],
  groups: ['The toolbar', 'Timeframe', 'A row', 'A bar’s details', 'Filters']
});
HELP.page('milestones', {
  title: 'Milestones',
  intro: 'Every milestone, grouped by division, product and model, with its number, planned date and status; one a partner delivers is tagged External, with the partner’s name. A milestone’s report records what it demonstrated, the findings and the actions after it; once locked, it’s the record.',
  guides: ['plan-addms', 'plan-report'],
  groups: ['The list', 'A milestone', 'The report', 'Filters']
});

HELP.page('activity', {
  title: 'Activity',
  intro: 'Every saved change in every app, newest first: the plan, the objectives, the orders, the specifications, and roles in the Hub. One person’s changes within ten minutes share a line. Narrow it by person, place or period, or search it; a search looks through everything the filters allow. Would be refused lists the changes that broke a rule in Settings › Who may change what. The history of one objective opens from under its title, in Execution or Sales, where a change can also be put back.',
  guides: ['plan-activity'],
  groups: ['The list']
});

/* ------------------------------------------------------------------ guides. The ones that change the plan are the CTO's
   and CEO's (who: admin); the three for viewers are everyone's (R-5). */
HELP.guide('plan-moved', {
  title: 'See what moved since last week, and why', apps: ['plan'], mins: 1, find: 'trend, over time, since last week, change, progress, review, weekly review, what changed, score history',
  steps: [
    { say: 'Open the Overview tab.', key: 'plan.tab.overview', done: 'tab:overview' },
    { say: 'What moved lists the objectives whose score changed, what went down first, with the key results and readings behind each. Beside the line above it, pick how far back to compare. Then click an objective.', key: 'trend.row', done: 'open:pov.detail' },
    { say: 'Its line runs against an even pace from its planned start to its planned end. Click See every change for each night the score moved, and what moved it.', key: 'trend.open', done: 'open:trend.days' }
  ]
});
HELP.guide('plan-tentative', {
  title: 'Commit or drop a tentative goal', apps: ['plan'], mins: 1, who: 'admin',
  steps: [
    { say: 'Open the Overview tab.', key: 'plan.tab.overview', done: 'tab:overview' },
    { say: 'In Tentative goals, click Commit on a goal whose decision came through, or Drop on one that won’t happen.', key: 'pov.commit', done: 'open:ptg.commit' },
    { say: 'Say why, then confirm. A committed goal counts in its scores from now on; a dropped one leaves the plan but stays on record.', key: 'ptg.commitOk', done: 'saved' }
  ]
});
HELP.guide('plan-addobj', {
  title: 'Add an objective', apps: ['plan'], mins: 2, who: 'admin',
  steps: [
    { say: 'Open the Structure tab.', key: 'plan.tab.structure', done: 'tab:structure' },
    { say: 'Open the menu of the initiative it belongs to (…) and click Add objective.', key: 'pst.menu', done: 'open:ped.edit' },
    { say: 'Write its statement, pick its quarter and owners, then save. It shows in Execution or Sales once it has a division and a quarter.', key: 'ped.save', done: 'saved:ped.edit' }
  ]
});
HELP.guide('plan-lineage', {
  title: 'Trace an objective’s lineage', apps: ['plan'], mins: 1,
  steps: [
    { say: 'Open the Structure tab.', key: 'plan.tab.structure', done: 'tab:structure' },
    { say: 'Click an objective’s name. Its lineage shows the division and initiative above it, and its key results and the objectives under it. Click any row to follow the chain from there.', key: 'pst.lineage', done: 'open:ped.lineage' }
  ]
});
HELP.guide('plan-move', {
  title: 'Move planned dates', apps: ['plan'], mins: 1, who: 'admin',
  steps: [
    { say: 'Open the Gantt tab.', key: 'plan.tab.gantt', done: 'tab:gantt' },
    { say: 'Click the bar you want to move, to see its details.', key: 'pgt.bar', done: 'seen:pgt.popLater',
      lock: { say: 'This objective’s plan is locked, so its bar doesn’t drag. Click Edit objective to change its dates, with a reason.', key: 'pgt.popEdit' } },
    { say: 'Click Week earlier or Week later, or drag the bar. The new dates save at once, and what follows it moves too.', key: 'pgt.popLater', done: 'saved',
      lock: { say: 'Change its planned dates in Edit objective and say why. It saves as the plan’s next version.', key: 'ped.save' } }
  ]
});
HELP.guide('plan-quarter', {
  title: 'Show one quarter on the Gantt', apps: ['plan'], mins: 1,
  steps: [
    { say: 'Open the Gantt tab.', key: 'plan.tab.gantt', done: 'tab:gantt' },
    { say: 'Click Timeframe.', key: 'pgt.timeframe', done: 'seen:pgt.tfQuarter' },
    { say: 'Click the quarter you want. The chart keeps to it; Clear goes back to every quarter.', key: 'pgt.tfQuarter', done: 'seen:pgt.tfClear' }
  ]
});
HELP.guide('plan-close-quarter', {
  title: 'Close a quarter that is over', apps: ['plan'], mins: 3, who: 'admin', find: 'end of quarter, quarter end, roll over, carry over, continue an objective, next quarter',
  steps: [
    { say: 'Open the Overview tab.', key: 'plan.tab.overview', done: 'tab:overview' },
    { say: 'Once a quarter is over, a panel lists each division with something still open from it. Click its Close button.', key: 'qc.panelClose', done: 'open:qc.close' },
    { say: 'For each objective, pick how it ended, or continue it in the current quarter: tick the key results that go on, and check what is copied, the new dates and what they move.', key: 'qc.outcome', done: 'seen:qc.save' },
    { say: 'Click Close. Each score is recorded as that quarter’s result, and what you didn’t choose stays open.', key: 'qc.save', done: 'saved:qc.close' }
  ]
});
HELP.guide('plan-activity', {
  title: 'Find who changed something', apps: ['plan'], mins: 1, who: 'admin', find: 'history, who changed this, audit, activity, log, when did it change',
  steps: [
    { say: 'Open the Activity tab.', key: 'plan.tab.activity', done: 'tab:activity' },
    { say: 'Pick how far back to look, narrow the list by person or place, or type what you’re looking for in its search box. To put a change to the plan back, open the item from Structure or Milestones and click the line under its name. One on an objective’s key results or gates goes back from its page in Execution or Sales.', key: 'plan.tab.structure', done: 'open:act.list' }
  ]
});
HELP.guide('plan-restore', {
  title: 'Put something back from a backup', apps: ['plan'], mins: 2, who: 'admin', find: 'backup, restore, undo, deleted, deleted by mistake, lost, get back, recover, earlier version, go back',
  steps: [
    { say: 'Open Settings.', key: 'plan.settings', done: 'open:shell.settings' },
    { say: 'Under Backups, click See backups.', key: 'bak.open', done: 'open:bak.list' },
    { say: 'Open the last backup from before it went wrong. Each one says which documents had changed since the one before.', key: 'bak.openCopy', done: 'open:bak.copy' },
    { say: 'Tick what goes back, and read what that changes: everything saved in it since then is replaced. Then tick the box at the bottom and click Restore. Today’s is kept as a backup first.', key: 'bak.restore', done: 'saved:bak.copy' }
  ]
});
HELP.guide('plan-addms', {
  title: 'Add a milestone', apps: ['plan'], mins: 2, who: 'admin',
  steps: [
    { say: 'Open the Milestones tab.', key: 'plan.tab.milestones', done: 'tab:milestones' },
    { say: 'Click Add milestone, at the top or on the product it belongs to.', key: 'pms.add', done: 'open:ped.edit' },
    { say: 'Name it, pick its initiative and planned date, then save.', key: 'ped.save', done: 'saved:ped.edit' }
  ]
});
HELP.guide('plan-report', {
  title: 'Open a milestone report', apps: ['plan'], mins: 1,
  steps: [
    { say: 'Open the Milestones tab.', key: 'plan.tab.milestones', done: 'tab:milestones' },
    { say: 'Click Open report on a milestone. It says what was demonstrated, the findings and the actions after it; Print or save as PDF keeps a copy.', key: 'pms.report', done: 'open:pms.report' }
  ]
});

/* ------------------------------------------------------------------ what Planning can do, by area */
HELP.caps('The portfolio', [
  { text: 'See the company’s, each unit’s and each division’s score, by quarter and by status', where: 'Overview', who: 'all', since: '2026-11-03', key: 'plan.tab.overview' },
  { text: 'See how the company’s and each division’s score got where it is, night by night, and what moved since last week', where: 'Overview', who: 'all', since: '2026-12-23', key: 'trend.since' },
  { text: 'Keep tentative goals out of every score until their decision comes through, then commit or drop them', where: 'Overview › Tentative goals', who: 'admin', since: '2026-12-04', key: 'pov.commit' },
  { text: 'Close a quarter that is over, a division at a time: end what is still open, or continue it in the current quarter', where: 'Overview, once the quarter is over', who: 'admin', since: '2026-12-22', key: 'qc.panelClose' },
  { text: 'Lock each quarter’s plans, and see what was revised since', where: 'Overview › Plan locks', who: 'admin', since: '2026-12-07', key: 'plk.lockQ' },
  { text: 'See what a document looked like on any of the last 30 nights, and put it back', where: 'Settings › Backups', who: 'admin', since: '2026-12-22', key: 'plan.settings' },
  { text: 'See every change in every app: who made it, when, and what it was before', where: 'Activity', who: 'admin', since: '2026-12-22', key: 'plan.tab.activity' },
  { text: 'Have the broker refuse changes from people who may not make them, on trial first', where: 'Settings › Who may change what', who: 'admin', since: '2026-12-22', key: 'plan.settings' },
  { text: 'Back up every document before a big change, or download a backup', where: 'Settings › Backups', who: 'admin', since: '2026-12-22', key: 'plan.settings' },
  { text: 'Show the plan read-only on a screen, without the top bar and filters', where: 'Settings › Present mode', who: 'all', since: '2026-11-03', key: 'plan.settings' }
]);
HELP.caps('Structure', [
  { text: 'Build the portfolio: units, divisions, products and models, initiatives, objectives and milestones', where: 'Structure', who: 'admin', since: '2026-11-03', key: 'pst.addInitiative' },
  { text: 'Trace anything’s lineage: what it sits under and what’s under it', where: 'Structure › a name', who: 'all', since: '2026-11-03', key: 'pst.lineage' },
  { text: 'Put an objective under another, so it counts toward one of its key results', where: 'A row’s menu › Link to the objective above…', who: 'admin', since: '2026-12-07', key: 'pst.menu' },
  { text: 'Set a product’s type, which sets what its orders ask for', where: 'Edit product › Product type', who: 'admin', since: '2026-11-13', key: 'pst.menu' },
  { text: 'Pause or deprioritize work, and resume it', where: 'A row’s menu', who: 'admin', since: '2026-11-03', key: 'pst.menu' },
  { text: 'Group objectives your own way, by division, quarter, owner or status', where: 'Filters › Custom', who: 'all', since: '2026-11-03', key: 'plan.fb.custom' }
]);
HELP.caps('The Gantt', [
  { text: 'See initiatives, objectives and milestones on a timeline, with their slips and what they wait on', where: 'Gantt', who: 'all', since: '2026-11-03', key: 'plan.tab.gantt' },
  { text: 'Move planned dates by dragging a bar, or a week at a time', where: 'Gantt › a bar', who: 'admin', since: '2026-11-03', key: 'pgt.bar' },
  { text: 'Keep the chart to the quarters you pick', where: 'Gantt › Timeframe', who: 'all', since: '2026-11-03', key: 'pgt.timeframe' },
  { text: 'Collapse to divisions, initiatives or objectives, or show only what’s active', where: 'Gantt › Collapse to', who: 'all', since: '2026-11-03', key: 'pgt.level' },
  { text: 'Export one initiative’s timeline as an image, all of it or the Gantt’s timeframe', where: 'Gantt › an initiative’s details › Export timeline', who: 'all', since: '2026-12-15', key: 'pgt.popExport' },
  { text: 'Mark a milestone a partner delivers as External, and have objectives start after milestones', where: 'Edit milestone › External; Edit objective › Starts after milestones', who: 'admin', since: '2026-12-15', key: 'pgt.popEdit' }
]);
HELP.caps('Milestones', [
  { text: 'List every milestone by division, product and model, numbered by planned date', where: 'Milestones', who: 'all', since: '2026-11-03', key: 'plan.tab.milestones' },
  { text: 'Write a milestone report, then lock it as the record', where: 'A milestone › Create report', who: 'admin', since: '2026-11-03', key: 'pms.report' },
  { text: 'Print a milestone report or save it as a PDF', where: 'The report › Print or save as PDF', who: 'all', since: '2026-11-03', key: 'pms.print' }
]);
HELP.caps('Sharing and finding', [
  { text: 'Link to Planning on a tab, with its filters and display options set', where: 'Settings › Link to a view', who: 'all', since: '2026-11-03', key: 'plan.settings' },
  { text: 'See what any button does, with step-by-step guides and what’s new', where: 'Help', who: 'all', since: '2026-12-08', key: 'help.open' }
]);

/* ------------------------------------------------------------------ the practice copy's exercises: they tick themselves.
   The ones that change the plan are the CTO's and CEO's; practice as Corey to try them. */
HELP.exercise('p-lineage', { text: 'Trace the lineage of “Qualify the 10-cell short stack for durability testing”.', key: 'pst.lineage@OBJ-EL-2026Q4-01',
  done: 'open:ped.lineage@OBJ-EL-2026Q4-01', apps: ['plan'] });
HELP.exercise('p-moved', { text: 'In What moved, open “Qualify the 10-cell short stack for durability testing”, then see every change to its score.', key: 'trend.row@OBJ-EL-2026Q4-01', done: 'open:trend.days@OBJ-EL-2026Q4-01', apps: ['plan'] });
HELP.exercise('p-quarter', { text: 'Show only Q1 2027 on the Gantt.', key: 'pgt.tfQuarter@2027Q1', open: 'pgt.timeframe', done: 'seen:pgt.tfClear', apps: ['plan'] });
HELP.exercise('p-report', { text: 'Open the report of “10-cell stack built and leak-tested”.', key: 'pms.report@MS-EL-01-01', done: 'open:pms.report@MS-EL-01-01', apps: ['plan'] });
HELP.exercise('p-addobj', { text: 'Add an objective to the Stack cost-down initiative.', key: 'pst.menu@INIT-EL-02', done: 'saved:ped.edit', apps: ['plan'], who: 'admin' });
HELP.exercise('p-move', { text: 'Move “Lock Tera 25-30-R5 components” a week later on the Gantt.', key: 'pgt.popLater', open: 'pgt.bar@OBJ-EL-2026Q4-02', done: 'saved',
  apps: ['plan'], who: 'admin' });
HELP.exercise('p-type', { text: 'Give the Tera stack its product type: Stack.', key: 'pst.menu@PRD-EL-1', done: 'saved:ped.edit@PRD-EL-1', apps: ['plan'], who: 'admin' });
HELP.exercise('p-backup', { text: 'Bring back “Second-source ionomer”, an initiative deleted last week: put the plan back from a backup that still has it.', key: 'plan.settings', done: 'saved:bak.copy', apps: ['plan'], who: 'admin' });

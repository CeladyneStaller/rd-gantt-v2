/* mods/review: the words of the Overview's table (CONTRACT.md §10). */
HELP.words({
  'review.chip': { label: 'A status chip', does: 'Show only the items with this status. Pick another chip to add it, or this one again to stop filtering by it.', page: 'overview', group: 'The table' },
  'review.all': { label: 'All', does: 'Show every item in this objective, whatever its status.', page: 'overview', group: 'The table' },
  'review.need': { label: 'Needs attention', does: 'Show only what is off track, at risk or overdue: the rows to look at first.', find: 'what needs attention, what is off track, what is overdue', page: 'overview', group: 'The table' },
  'review.clear': { label: 'Clear filters', does: 'Show everything again: the status chips and the filter text are cleared.', page: 'overview', group: 'The table' },
  'review.byType': { label: 'Group by type', does: 'Group the rows by kind: key results, stage-gates under their workstreams, tiles under their swimlanes, then risks.', page: 'overview', group: 'The table' },
  'review.byStatus': { label: 'Group by status', does: 'Group the rows by status, worst first, so what needs attention is on top.', page: 'overview', group: 'The table' },
  'review.byDue': { label: 'Group by due date', does: 'Group the rows by when they’re due: late, today, the next 7 days, 8 to 30 days, later, no date, done.', page: 'overview', group: 'The table' },
  'review.expandAll': { label: 'Expand all', does: 'Open or close every row’s detail at once: milestone steps, KPIs, gate targets, risk causes and finished tiles.', page: 'overview', group: 'The table' },
  'review.bar': { label: 'A status bar', does: 'Each part is how many items have one status. Click it to show only those, and again to show everything.', page: 'overview', group: 'The table' },
  'review.group': { label: 'A section', does: 'Fold or unfold this section. Its count and statuses stay in view.', page: 'overview', group: 'A row' },
  'review.sub': { act: 'Click to fold it', label: 'A workstream or swimlane', does: 'Fold or unfold the gates of this workstream, or the tiles of this swimlane.', page: 'overview', group: 'A row' },
  'review.act': { label: 'Add the first one', does: 'Add this objective’s first item of this kind, such as its first key result, without leaving the Overview.', who: 'edit', page: 'overview', group: 'A row' },
  'review.expand': { label: 'Show detail', does: 'Show or hide this row’s detail: a key result’s KPIs or steps, a gate’s targets, a risk’s causes, a swimlane’s finished tiles.', page: 'overview', group: 'A row' },
  'review.open': { act: 'Click to open', label: 'An item’s name', does: 'Open it where it lives: the key result or gate opened on its tab, the tile on its board, the problem in the RAID log, highlighted for a moment.', page: 'overview', group: 'A row' },
  'review.value': { act: 'Click to post a reading', label: 'A KPI’s value', does: 'Post a reading here, as on its own tab: type it and press Enter. A KPI that takes a sample opens its readings.', who: 'edit', off: 'Read-only view: the values are to look at.', find: 'post a reading from the overview', page: 'overview', group: 'A row' }
});

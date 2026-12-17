/* mods/pgt: the words of Planning's Gantt: its toolbar, Timeframe, the rows and their bars, a bar's details, and the
   Gantt's years in Settings (CONTRACT.md §10; help's patch 2). Moving and adding change the plan: the CTO's and CEO's. */
HELP.words({
  /* the toolbar */
  'pgt.level': { label: 'Collapse to', does: 'Fold the chart to this level: divisions, initiatives or objectives. A row’s arrow opens it again.', page: 'gantt', group: 'The toolbar' },
  'pgt.expandAll': { label: 'Expand all', does: 'Open every row, down to milestones, gates and tiles.', page: 'gantt', group: 'The toolbar' },
  'pgt.activeOnly': { label: 'Active only', does: 'Hide completed work and anything outside its planned window. An initiative disappears once none of its objectives are active.', page: 'gantt', group: 'The toolbar' },
  'pgt.showMs': { label: 'Milestones', does: 'Show or hide the milestones, shared and external ones included, and the steps of milestone key results. Bars, dates and scores stay as they are. On at every visit.', find: 'hide milestones, diamonds', page: 'gantt', group: 'The toolbar' },
  'pgt.showPaused': { label: 'Paused', does: 'Show or hide the paused and deprioritized milestones. They’re counted here.', off: 'Milestones are off: turn them on to show paused ones.', page: 'gantt', group: 'The toolbar' },
  'pgt.showTent': { label: 'Tentative', does: 'Show or hide tentative goals. They’re hatched, with no projection or slip, until committed.', page: 'gantt', group: 'The toolbar' },
  'pgt.showDropped': { label: 'Dropped', does: 'Show or hide the goals that were dropped. They’re dotted.', page: 'gantt', group: 'The toolbar' },
  'pgt.export': { label: 'Export image', does: 'Make an image of the Gantt to share: a roadmap for a general audience, or the full Gantt for a technical one. It follows the Gantt’s filters and Timeframe.', find: 'export, share, picture, png, pdf, slide, print, download, roadmap', page: 'gantt', group: 'The toolbar' },
  'pgt.timeframe': { label: 'Timeframe', does: 'Limit the chart to the quarters picked below, with a week of slack each side. Off, the chart spans all the work.', find: 'one quarter, a quarter, date range, zoom', page: 'gantt', group: 'Timeframe' },
  'pgt.tfYear': { label: 'A year', does: 'Pick the whole year’s quarters, or clear them.', page: 'gantt', group: 'Timeframe' },
  'pgt.tfQuarter': { label: 'A quarter', does: 'Add this quarter to the timeframe, or take it out. The chart spans the quarters picked.', page: 'gantt', group: 'Timeframe' },
  'pgt.tfClear': { label: 'Clear', does: 'Clear the quarters picked, so the chart shows the current quarter.', page: 'gantt', group: 'Timeframe' },
  'pgt.tfYears': { label: 'Change years', does: 'Pick the years the grid offers, in Settings: up to four, always with this one.', page: 'gantt', group: 'Timeframe' },
  'pgt.yearsDefault': { label: 'Back to the default', does: 'Offer last year, this year and the next two again.' },

  /* a row */
  'pgt.rowToggle': { label: 'Expand or collapse', does: 'Show or hide what’s under this row.', page: 'gantt', group: 'A row' },
  'pgt.rowPick': { act: 'Click to see its lineage', label: 'A name', does: 'See its lineage: what it sits under and what’s under it.', page: 'gantt', group: 'A row' },
  'pgt.rowEdit': { label: 'Edit', does: 'Open it in the editor: its name, dates, owners and status.', who: 'admin' },
  'pgt.rowAddInit': { label: 'Add initiative here', does: 'Add an initiative to this division.', who: 'admin' },
  'pgt.rowAddObj': { label: 'Add objective here', does: 'Add an objective to this initiative.', who: 'admin' },
  'pgt.rowAddMs': { label: 'Add milestone here', does: 'Add a milestone to this initiative.', who: 'admin' },
  'pgt.rowAddUnder': { label: 'Add objective under this one', does: 'Add an objective that sits under this one and can count toward its key results.', who: 'admin' },
  'pgt.rowAddInitUnder': { label: 'Add initiative under this one', does: 'Add an initiative that sits under this one, in its division. This one’s dates and objective score take in its work.', find: 'sub-initiative, nested, under, layer, parent, child', who: 'admin' },
  'pgt.rowDel': { label: 'Delete', does: 'Delete it, after saying what happens to what’s under it.', who: 'admin' },
  'pgt.bar': { act: 'Click for details', drag: 'or drag to move its dates', label: 'A bar', does: 'Its planned window. An initiative with a target read is filled to its target score, with a tick at today. Click for its details; the CTO and CEO drag it to move its dates. A locked objective’s bar doesn’t drag.', page: 'gantt', group: 'A row' },

  /* a bar's details */
  'pgt.popClose': { label: 'Close details', does: 'Close the details.' },
  'pgt.popEarlier': { label: 'Week earlier', does: 'Move its planned dates a week earlier. What follows it moves too.', who: 'admin', page: 'gantt', group: 'A bar’s details' },
  'pgt.popLater': { label: 'Week later', does: 'Move its planned dates a week later. What follows it moves too.', who: 'admin', find: 'move dates, reschedule, postpone, delay',
    page: 'gantt', group: 'A bar’s details' },
  'pgt.popExport': { label: 'Export timeline', does: 'Make an image of this initiative alone, with the initiatives under it: their objectives, their work and their milestones, over its whole timeline or the Gantt’s timeframe.', find: 'export, timeline, image, initiative, roadmap, slide, share', page: 'gantt', group: 'A bar’s details' },
  'pgt.popLineage': { label: 'Show lineage', does: 'See what it sits under and what’s under it.', page: 'gantt', group: 'A bar’s details' },
  'pgt.popAddInit': { label: 'Add initiative', does: 'Add an initiative to this division.', who: 'admin' },
  'pgt.popAddObj': { label: 'Add objective', does: 'Add an objective to this initiative.', who: 'admin' },
  'pgt.popAddMs': { label: 'Add milestone', does: 'Add a milestone to this initiative.', who: 'admin' },
  'pgt.popAddUnder': { label: 'Add objective under it', does: 'Add an objective that sits under this one.', who: 'admin' },
  'pgt.popAddInitUnder': { label: 'Add initiative under it', does: 'Add an initiative that sits under this one, in its division. This one’s dates and objective score take in its work.', find: 'sub-initiative, nested, under, layer, parent, child', who: 'admin', page: 'gantt', group: 'A bar’s details' },
  'pgt.popEdit': { label: 'Edit', does: 'Open it in the editor. A locked objective’s dates change here, with a reason.', who: 'admin', page: 'gantt', group: 'A bar’s details' },
  'pgt.popAchieved': { label: 'Mark achieved', does: 'Record that this milestone was reached, today.', who: 'admin' },
  'pgt.popReopen': { label: 'Reopen milestone', does: 'Take back its achieved date, so it’s open and scheduled again.', who: 'admin' },
  'pgt.popResume': { label: 'Resume milestone', does: 'Pick this milestone up again, so its schedule runs.', who: 'admin' },
  'pgt.popCommit': { label: 'Commit as a real goal', does: 'Commit this tentative goal, with the reason. It then counts in every score.', who: 'admin' },
  'pgt.popDrop': { label: 'Drop', does: 'Drop this tentative goal from the plan, with the reason.', who: 'admin' },
  'pgt.popReopenTent': { label: 'Reopen as tentative', does: 'Bring this dropped goal back as tentative.', who: 'admin' },
  'pgt.popMakeTent': { label: 'Make tentative', does: 'Mark this as tentative, so it counts toward no score until committed.', who: 'admin' },
  'pgt.popOpenApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run.', page: 'gantt', group: 'A bar’s details' },
  'pgt.popReport': { label: 'Open report', does: 'Open this milestone’s report: what it demonstrated, the findings and the actions after it. Create report writes its first.' }
});

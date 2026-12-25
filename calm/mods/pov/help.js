/* mods/pov: the words of Planning's Overview: tentative goals and the details sheet a goal or a score opens
   (CONTRACT.md §10; help's patch 2). */
HELP.words({
  'pov.goalOpen': { act: 'Click to edit it', label: 'A tentative goal', does: 'Edit it in Structure’s editor: its dates, owners, and the decision it rests on.', who: 'admin', page: 'overview', group: 'Tentative goals' },
  'pov.commit': { label: 'Commit', does: 'Make this goal real, with the reason. From then on it counts in its scores and slip alerts, and shows in Execution or Sales.', who: 'admin',
    find: 'commit a tentative goal, confirm a goal', page: 'overview', group: 'Tentative goals' },
  'pov.drop': { label: 'Drop', does: 'Take this goal out of the plan, with the reason: its decision went the other way. It stays on record and can be reopened as tentative.', who: 'admin',
    find: 'drop a tentative goal, cancel a goal', page: 'overview', group: 'Tentative goals' },
  'pov.openApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run: Execution for an R&D division, Sales for a business one.' },
  'pov.openSpec': { label: 'Open in Product spec', does: 'Open this model in Product spec, with its specifications and the KPIs that roll up to them.' },
  'pov.report': { label: 'Open report', does: 'Open this milestone’s report: what it demonstrated, the findings and the actions after it. If it has none yet, write one.' },
  'pov.edit': { label: 'Edit', does: 'Change it in Structure’s editor: its name, dates, owners, status and what it belongs to.', who: 'admin' },
  'pov.lineage': { label: 'Show lineage', does: 'See what it sits under and what’s under it, a level at a time.' },
  /* the Overview's tiles and division cards (December 9): each is already its summary, so resting on one shows the
     first line of its item card only (kit/items.js, H-5) */
  'pov.divCard': { act: 'Click to open details', label: 'A division', does: 'Open its details: its score over time, for a quarter or overall, how its objectives stand and its worst slip.', page: 'overview', group: 'Divisions' },
  'pov.objTile': { act: 'Click to open details', label: 'An objective', does: 'Open its details: its score over time, its key results, gates, risks and schedule.', page: 'overview', group: 'Active this quarter' },
  'pov.msTile': { act: 'Click to open details', label: 'A milestone', does: 'Open its details: its targets, its date and what it waits on.', page: 'overview', group: 'Active this quarter' },
  'pov.modelTile': { act: 'Click to open details', label: 'A model', does: 'Open its details: its specifications, components and how the objectives on it score.', page: 'overview', group: 'Models' }
});

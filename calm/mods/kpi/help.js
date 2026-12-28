/* mods/kpi: the words of the KPI tables, their readings and the KPI sheets (CONTRACT.md §10). */
HELP.words({
  /* a KPI's row */
  'kpi.name': { act: 'Click to open', label: 'A KPI', does: 'Open the KPI to change its name, target, unit or sample size. On a stage-gate it’s a target the gate has to meet.', who: 'edit',
    page: ['krs', 'gates'], group: { krs: 'Its KPIs', gates: 'A gate' }, open: 'kr.row' },
  'kpi.override': { act: 'Click to open its override', label: 'A linked KPI', does: 'Open its override: the name and target this objective uses in place of the ones it inherits from the KPI it links to.', who: 'edit',
    page: ['krs', 'gates'], group: { krs: 'Its KPIs', gates: 'A gate' }, open: 'kr.row' },
  'kpi.value': { act: 'Click to post a reading', label: 'A KPI’s value', does: 'Post a reading: click, type the value, press Enter. The key result and the objective rescore at once. A KPI that takes a sample opens its readings instead.', who: 'edit',
    find: 'post a reading, check in, update a kpi, enter a value, add a reading', page: ['gates', 'krs'], group: { gates: 'A gate', krs: 'Its KPIs' }, open: 'kr.row' },
  'kpi.prov': { label: 'Analysis', does: 'See which Analysis Portal run these readings came from: the sample, the test conditions and the date.', page: 'krs', group: 'Its KPIs', open: 'kr.row' },
  'kpi.menu': { label: 'More for this KPI', does: 'Edit the KPI, see all its readings, or delete it.', who: 'edit', page: 'krs', group: 'Its KPIs', open: 'kr.row' },
  /* a gate's targets in Revise plan's draft (December 21): nothing saves until the revision commits */
  'kpi.dEdit': { label: 'Edit target', does: 'Change this target in the draft: its name, type, value and unit. It’s saved with the revision when you commit.', who: 'edit' },
  'kpi.dOverride': { label: 'Edit override', does: 'Change, in the draft, the name and target this gate uses in place of the ones it inherits.', who: 'edit' },
  'kpi.dUnlink': { label: 'Unlink', does: 'Unlink this target when the revision commits: it keeps what it shows now, its own from then on.', who: 'edit' },
  'kpi.dKeep': { label: 'Keep it linked', does: 'Take back the unlink: the target stays linked when the revision commits.', who: 'edit' },
  'kpi.dRemove': { label: 'Remove target', does: 'Remove this target when the revision commits, with its readings. KPIs that inherit from it keep what they show.', who: 'edit' },
  'kpi.draftUndo': { label: 'Undo', does: 'Keep this target: take back its removal from the draft.', who: 'edit' },
  'kpi.miEdit': { label: 'Edit KPI', does: 'Change the KPI’s name, target, unit and sample size.', who: 'edit' },
  'kpi.miEditTarget': { label: 'Edit target', does: 'Change what this gate needs: the KPI, its target value and unit.', who: 'edit' },
  'kpi.miReadings': { label: 'Readings', does: 'Every reading in this KPI’s sample, who posted it and when. Add or remove readings here.', who: 'edit' },
  'kpi.miDel': { label: 'Delete KPI', does: 'Delete this KPI and its readings. A KPI others link to can’t be deleted until they unlink. You’ll have 10 seconds to undo it.', who: 'edit' },
  'kpi.miDelTarget': { label: 'Delete target', does: 'Delete this target and its readings. The gate’s readiness is worked out again from what’s left. You’ll have 10 seconds to undo it.', who: 'edit' },
  'kpi.miOverride': { label: 'Edit override', does: 'Set this objective’s own target for a KPI it links to, in place of the one it inherits.', who: 'edit' },
  'kpi.miUnlink': { label: 'Unlink', does: 'Stop scoring against the linked KPI. Readings already posted stay where they are. You’ll have 10 seconds to undo it.', who: 'edit' },
  'kpi.add': { label: 'Add KPI or target', does: 'Add another KPI to score against (on a stage-gate, a target it must meet): what you measure, its target and unit.', who: 'edit',
    page: 'krs', group: 'Its KPIs', open: 'kr.row' },
  'kpi.link': { label: 'Link a metric', does: 'Score against a KPI defined higher up, so a reading posted here also reaches the key result, model or product above it.', who: 'edit',
    page: 'krs', group: 'Its KPIs', open: 'kr.row' },
  'kpi.connect': { label: 'Connect data', does: 'Bring readings in from an Analysis Portal run instead of typing them.', who: 'edit', page: 'krs', group: 'Its KPIs', open: 'kr.row' },

  /* its readings */
  'kpi.drawerClose': { label: 'Close readings', does: 'Close this KPI’s readings.', page: ['gates', 'krs'], group: { gates: 'A target’s readings', krs: 'A KPI’s readings' },
    mine: { page: ['mine', 'owned', 'team'], group: 'A row' } },
  'kpi.readingRm': { label: 'Remove', does: 'Take this reading out of the sample. The score is worked out again from the rest. You’ll have 10 seconds to undo it.', who: 'edit',
    page: ['gates', 'krs'], group: { gates: 'A target’s readings', krs: 'A KPI’s readings' }, mine: { page: ['mine', 'owned', 'team'], group: 'A row' } },
  'kpi.readingAdd': { label: 'Add reading', does: 'Add the value you typed to this KPI’s sample. The statistic, the key result and the objective rescore at once.', who: 'edit',
    page: ['gates', 'krs'], group: { gates: 'A target’s readings', krs: 'A KPI’s readings' }, mine: { page: ['mine', 'owned', 'team'], group: 'A row' } },
  'kpi.newBatch': { label: 'Start a new batch', does: 'Start a fresh sample. Earlier readings are kept but stop counting.', who: 'edit',
    page: ['gates', 'krs'], group: { gates: 'A target’s readings', krs: 'A KPI’s readings' }, mine: { page: ['mine', 'owned', 'team'], group: 'A row' } },

  /* beside the Overview's table */
  'kpi.recordAll': { label: 'Record readings', does: 'Post readings for this objective’s KPIs and gate targets in one sheet, each with its target beside it.', who: 'edit',
    page: 'overview', group: 'Beside the table' },
  'kpi.latestRow': { act: 'Click to see its readings', label: 'A latest reading', does: 'Open this KPI’s readings: the sample so far, and the next one to post.', page: 'overview', group: 'Beside the table' },

  /* the KPI sheet */
  'kpi.tgPosted': { label: 'Posted here', does: 'Readings for this KPI are posted on it, typed or brought in from the Analysis Portal.' },
  'kpi.tgPulled': { label: 'Pulled from other work', does: 'This KPI reads its value from other work instead: objectives’ scores, gates’ days late, tiles finished. It takes no readings of its own.', who: 'lead' },
  'kpi.tgOrders': { label: 'From the orders', does: 'This KPI reads its value from the customer orders: money, delivery or requirements met. It takes no readings of its own.' },
  'kpi.targetType': { label: 'Target type', does: 'Demonstration: one reading that meets the target. Statistical: a sample of readings scored by a statistic. Binary: pass or fail.',
    off: 'Read-only view: open the app without ?readonly to change it.' },
  'kpi.direction': { label: 'Direction', does: 'Increase: higher is better. Decrease: lower is better. Range: full credit inside a band, falling to zero one band-width outside.',
    off: 'Read-only view: open the app without ?readonly to change it.' },
  'kpi.rangeEntry': { label: 'Range as', does: 'Give the band as a minimum and a maximum, or as an average with a width in %.', off: 'Read-only view: open the app without ?readonly to change it.' },
  'kpi.tgDel': { label: 'Delete', does: 'Delete this KPI or target and its readings. You’re asked first when it has any, or when something else reads it, and have 10 seconds to undo it.', who: 'edit' },
  'kpi.tgSave': { label: 'Save', does: 'Save the KPI or target. The key result, the gate and the objective rescore at once. In Revise plan it goes into the draft, saved when the revision commits.', who: 'edit',
    off: 'Read-only view: open the app without ?readonly to change it.' },

  /* linking to a metric higher up */
  'kpi.linkFilter': { label: 'Show metrics from', does: 'Show one kind of metric at a time: initiatives, milestones, products, models, key results or stage-gates. Click the lit chip again, or All, to see every one. A pick the chip hides is cleared.' },
  'kpi.relationship': { label: 'Relationship', does: 'Contribute rolls readings up into the metric. Direct mirrors it: its target is inherited and readings roll up. Specification measures against it without rolling up.' },
  'kpi.lkLink': { label: 'Link', does: 'Link this KPI to the metric you picked, with the relationship you chose.', who: 'edit',
    off: 'Pick the metric to link to first. A read-only view links nothing.' },
  'kpi.ovDel': { label: 'Delete', does: 'Delete this linked KPI and its readings here. The KPI it links to stays as it is. You’ll have 10 seconds to undo it.', who: 'edit' },
  'kpi.ovUnlink': { label: 'Unlink', does: 'Keep this KPI with what it shows now, its own from here on, and stop following the one it links to. You’ll have 10 seconds to undo it.', who: 'edit' },
  'kpi.ovSave': { label: 'Save override', does: 'Use this name and target here in place of the inherited ones. Clear them to inherit again.', who: 'edit',
    off: 'Read-only view: open the app without ?readonly to change it.' },

  /* bringing readings in from the Analysis Portal */
  'kpi.cdRetry': { label: 'Try again', does: 'Ask the Analysis Portal for its stored runs again.' },
  'kpi.cdClear': { label: 'Clear filters', does: 'Show every stored sample again.' },
  'kpi.cdKpi': { label: 'Its readings', does: 'Show or hide the readings that came in from the portal for this one. Untick one to take it out when you apply.' },
  'kpi.cdType': { label: 'Type of cell', does: 'Look through the fuel cell samples, the electrolyzer samples, or both.', find: 'fuel cell, electrolyzer, cell type' },
  'kpi.cdRun': { label: 'A sample', does: 'Open this sample’s analyses, to pick the readings to bring in, the unit of each, and the KPI it goes to.' },
  'kpi.cdApply': { label: 'Import', does: 'Bring the readings you picked in as KPI readings. With a connection already made, apply the changes to it.', who: 'edit',
    off: 'Pick at least one reading to bring in, or a change to the connection. A read-only view imports nothing.' }
});

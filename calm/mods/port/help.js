/* mods/port: the words of an objective that follows the Analysis Portal: Execution's Samples tab and its sheet, the samples behind a
   KPI, and My Projects' panel (CONTRACT.md §10; December 23; the type of cell and the units, December 26). The guide, capability lines and exercise are in apps/exec/help.js. */
HELP.words({
  /* the way in, and the way there */
  'port.start': { label: 'Follow the portal', does: 'Let this objective’s KPIs take their values from the Analysis Portal by themselves: every sample its owners analyze this quarter, within about a minute. It opens with a portal value proposed for each KPI, for you to check before you save.',
    who: 'owner', page: 'krs', group: 'The panel', find: 'follow the portal, automatic readings, portal kpis, samples, analysis portal, import readings by themselves' },
  'port.toTab': { label: 'Open Samples', does: 'Open the samples behind this objective’s KPIs: which count, what each one measured, and what the objective would score on each.', page: ['krs', 'gates'], group: 'The panel',
    mine: { does: 'Open the samples behind this objective’s KPIs in Execution, in a new tab.', page: [] } },

  /* the Samples tab */
  'port.edit': { label: 'Change what counts', does: 'Choose whose samples count, how the cells must be built, how the KPIs get their values, and what each KPI and stage-gate target reads of the portal: from which type of cell, and in which unit. In a locked plan it’s saved as a revision, with your reason.',
    who: 'owner', page: 'samples', group: 'What counts', find: 'cell build, membrane, loading, whose samples, rule, conditions, stop following, fuel cell, electrolyzer, cell type, unit' },
  'port.mode': { label: 'How KPIs get their values', does: 'One sample: every KPI reads the same one, the best overall, or one of each type of cell. Best of each: each KPI reads its own best. Statistics: each reads its average, or another statistic, over the samples it asks for. Each shows the score it would give. A KPI set apart, and the stage-gates, keep their own way.',
    who: 'owner', off: 'Its owners, its division’s lead, the CTO and the CEO choose this.', page: 'samples', group: 'What counts', find: 'same sample, best sample, average, statistics, toggle' },
  'port.late': { label: 'Put them in now', does: 'Give the KPIs the latest samples right away. They’d come in by themselves within about a minute.', who: 'edit', page: 'samples', group: 'What counts', where: 'It shows only while a sample is on its way in' },
  'port.toGates': { label: 'Open Stage-gates', does: 'See the stage-gates that read these samples, and what each still needs.', page: 'samples', group: 'What counts' },
  'port.retry': { label: 'Try again', does: 'Read the portal’s list of samples again.' },
  'port.sort': { label: 'Sort', does: 'Sort the samples by this column, best first; press it again for the other way round.', page: 'samples', group: 'The samples' },
  'port.stat': { label: 'Statistic', does: 'Which statistic of its samples this KPI reads: their average, median, highest or lowest. A KPI or a target set to a statistic of its own can also read how far they spread.', who: 'owner', page: 'samples', group: 'The samples', where: 'Pick Statistics first' },
  'port.menu': { label: 'More for this sample', does: 'Read every KPI from it, leave it out with a reason, or open it in the Analysis Portal.', page: 'samples', group: 'The samples' },
  'port.pin': { label: 'Read every KPI from this one', does: 'Switch to One sample, and keep this one even when another does better. When the KPIs read both fuel cells and electrolyzers, it’s kept for those of its type.', who: 'owner', open: 'port.menu', page: 'samples', group: 'The samples' },
  'port.unpin': { label: 'Back to the best overall', does: 'Stop keeping this sample: the KPIs read the best one overall again, and follow it as samples come in.', who: 'owner', open: 'port.menu' },
  'port.leave': { label: 'Leave it out', does: 'Stop this sample from counting for this objective, with a reason such as a leaky gasket. It stays in the list below, and can be counted again.', who: 'its owners, its division’s lead, the CTO, the CEO, and whoever analyzed it', open: 'port.menu', page: 'samples', group: 'The samples', find: 'exclude a sample, bad sample, outlier, remove a sample' },
  'port.open': { label: 'Open in the portal', does: 'Open this sample in the Analysis Portal, in a new tab.', open: 'port.menu', page: 'samples', group: 'The samples' },
  'port.more': { label: 'Show all', does: 'Show the rest of the list, or only its first part again.' },
  'port.back': { label: 'Count it again', does: 'Let a sample somebody left out count again.', who: 'its owners, its division’s lead, the CTO, the CEO, and whoever analyzed it', page: 'samples', group: 'Those that don’t count', where: 'Leave a sample out first' },
  'port.addBuild': { label: 'Add its build', does: 'Open this sample in the Analysis Portal, where its cell build is recorded. Once it’s there, the sample can count.', page: 'samples', group: 'Those that don’t count', where: 'It shows on a sample with no cell build', mine: { page: 'mine', group: 'Your portal samples' } },
  'port.addWho': { label: 'Count theirs too', does: 'Let the samples this person analyzed count toward this objective as well.', who: 'owner', page: 'samples', group: 'Those that don’t count', where: 'It shows when someone else’s samples would fit' },

  /* the samples behind a KPI or a gate target */
  'port.row': { label: 'Samples behind it', does: 'Show the samples this KPI could read, which it reads now, and how each compares with its target.' },
  'port.readMore': { label: 'Show the rest', does: 'Show every sample behind this value, or only the first of them again.' },
  'port.which': { label: 'Which samples', does: 'The newest ones by themselves, every sample that counts, or the ones you pick by hand. Nothing moves in a hand-picked KPI until somebody ticks another.', who: 'owner' },
  'port.tick': { label: 'Read this sample', does: 'Tick the samples this KPI reads, as many as it asks for.', who: 'owner' },

  /* the sheet */
  'port.person': { label: 'Whose samples', does: 'Count the samples this person analyzed, or claimed as theirs, in the portal. Anyone counts every sample that fits.', who: 'owner' },
  'port.buildAdd': { label: 'Add a condition', does: 'Only count cells built a certain way: a membrane, a catalyst, a loading between two values, a test stand, or part of the sample’s name.', who: 'owner' },
  'port.buildPick': { label: 'Built with', does: 'Count samples built with this. Pick several and any of them will do. The number says how many of these samples have it.', who: 'owner' },
  'port.buildRm': { label: 'Remove this condition', does: 'Stop asking for it: any value counts.', who: 'owner' },
  'port.buildOf': { label: 'Which cells', does: 'Ask this of every cell, or only of the fuel cells or the electrolyzers. It shows when the KPIs read both types: a cathode loading asked of fuel cells needn’t leave out the electrolyzers.', who: 'owner' },
  'port.type': { label: 'Type of cell', does: 'Read this one from fuel cells or from electrolyzers. Only the values measured on that type are listed, and the one that goes by the KPI’s name is picked. Going back brings back what the line had.', who: 'owner', find: 'fuel cell, electrolyzer, cell type' },
  'port.typeAll': { label: 'Set the others too', does: 'Switch every other line to the same type of cell, each to the value that goes by its KPI’s name.', who: 'owner' },
  'port.src': { label: 'Portal value', does: 'Which value of the portal’s analyses this KPI reads. Those its unit can hold are listed first; any other brings its own unit, and you check the target. Typed by hand leaves it to the people who post readings.', who: 'owner' },
  'port.unit': { label: 'Unit', does: 'The unit this KPI is in, with the portal’s own written under it. A new unit converts its target, its readings and every line here on the same value, so no score changes. If the unit was only mistyped, press Keep under the target.', who: 'owner', find: 'unit, convert, mA, mohm' },
  'port.keep': { label: 'Keep the number', does: 'Leave the target’s number as it was, now in the new unit: for a unit that was mistyped. You can type the target again as well.', who: 'owner' },
  'port.unitFix': { label: 'Make it this unit', does: 'Change the unit and leave the target’s number as it is. It shows when the target is far from what is read, and this unit would put that right.', who: 'owner' },
  'port.unitOnly': { label: 'Only this line', does: 'Keep the new unit on this line alone. The others that read the same value go back to the unit they had.', who: 'owner' },
  'port.unitBack': { label: 'Change back', does: 'Put these lines back in the unit they had, with their targets as they were.', who: 'owner' },
  'port.cond': { label: 'Test conditions', does: 'The temperature, humidity and pressure it was measured at. Only samples tested there have the value.', who: 'owner' },
  'port.step': { label: 'Step', does: 'When a sample was measured there more than once: its best step, its last one, or one step by name.', who: 'owner' },
  'port.way': { label: 'How it’s read', does: 'As the toggle: the way chosen above. Best: its best sample. Statistic: an average or another statistic, whatever the toggle says.', who: 'owner' },
  'port.of': { label: 'Which samples', does: 'The newest ones, every sample that counts (with at least this many), or the ones picked by hand.', who: 'owner' },
  'port.again': { label: 'Read it another way too', does: 'Add this portal value a second time, with a target of its own: its best once, say, and its average over three.', who: 'owner', find: 'best and average, demonstrate once, repeat on three samples' },
  'port.againRm': { label: 'Don’t add it', does: 'Take back this new line.', who: 'owner' },
  'port.host': { label: 'Where it goes', does: 'The key result or stage-gate this new KPI belongs to.', who: 'owner' },
  'port.same': { label: 'Same samples', does: 'Hold this gate’s targets to the same samples: three cells in a row have to meet all of them, not three for each. Targets on fuel cells and on electrolyzers share within their own type.', who: 'owner' },
  'port.addKpi': { label: 'Add as a KPI', does: 'Add a value these samples were also measured for, as a KPI of its own. You give it a target.', who: 'owner' },
  'port.save': { label: 'Save', does: 'Save what counts. The samples that fit give their values to the KPIs at once, and new ones follow by themselves. In a locked plan it’s kept in Plan history as a revision.', who: 'owner', off: 'The portal’s samples have to be read first.' },
  'port.stop': { label: 'Stop following', does: 'Go back to readings typed by hand. Each KPI and gate target keeps the value it has now, and the rule is kept in case you want it back. You’re asked first.', who: 'owner' },

  /* My Projects */
  'port.mineGo': { act: 'Click to open', label: 'The objective it counts toward', does: 'Open that objective’s samples in Execution, in a new tab.', mine: { page: 'mine', group: 'Your portal samples' } },
  'port.mineMore': { label: 'Show all', does: 'Show every sample you analyzed this quarter, or only the newest again.', mine: { page: 'mine', group: 'Your portal samples' } }
});

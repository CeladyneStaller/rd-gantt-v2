/* mods/pull: the words of a pulled KPI’s sheet: a KPI that reads its value from other work (CONTRACT.md §10). */
HELP.words({
  'pull.readings': { label: 'Readings', does: 'Where this KPI’s value comes from: posted here, pulled from other work, or from the customer orders.', who: 'lead' },
  'pull.mode': { label: 'What to pull', does: 'What it reads: objectives’ scores, stage-gates’ days late or passed, tiles finished, or the orders’ money, delivery or requirements.', who: 'lead' },
  'pull.amount': { label: 'Amount', does: 'Which amount of the orders it reads: the value ordered, shipped or invoiced, or a count of units.', who: 'lead' },
  'pull.stage': { label: 'Stage', does: 'How far along the orders it reads must be: ordered, shipped, delivered or paid.', who: 'lead' },
  'pull.widen': { label: 'Count every objective’s orders', does: 'Read the orders every objective takes, not only this one’s: some of the types you picked are on others’ orders too.', who: 'lead' },
  'pull.counting': { label: 'Counting', does: 'Which states count: pick the ones that make an item count toward this KPI, such as passed or late.', who: 'lead' },
  'pull.pick': { label: 'A statistic', does: 'Add or drop this statistic of what it pulls, such as the average, the count or the share above a threshold. Each picked one becomes its own KPI.', who: 'lead' },
  'pull.miEdit': { label: 'Edit KPI or target', does: 'Change what this pulled KPI reads, its statistic and its target.', who: 'lead' },
  'pull.miDel': { label: 'Delete KPI or target', does: 'Delete this pulled KPI. It takes no readings of its own, so nothing else goes. You’re asked first.', who: 'lead' },
  'pull.save': { label: 'Save', does: 'Save the pulled KPI, or add one for each statistic you picked. They rescore whenever what they read changes.', who: 'lead' }
});

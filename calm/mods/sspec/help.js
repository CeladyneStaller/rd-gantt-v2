/* mods/sspec: the words of a model's specifications in Product spec: the section, a specification's row and menu, its
   metrics (the same table serves components and product KPIs) and the specification, sub-specification, metric, link
   and linked-metric sheets (CONTRACT.md §10; help's patch 2). */
HELP.words({
  /* the section */
  'sspec.sectionToggle': { label: 'Product specifications', does: 'Fold or open the model’s specifications. The number is how many it has.', page: 'models', group: 'Specifications' },
  'sspec.add': { label: 'Add specification', does: 'Add something the model has to meet, tracked by its KPIs, a % you set, or sub-specifications.', who: 'edit',
    find: 'new specification, add a spec, requirement', page: 'models', group: 'Specifications' },

  /* a specification */
  'sspec.edit': { act: 'Click to open', label: 'A specification', does: 'Change it: what it says, how it’s tracked and its sub-specifications.', who: 'edit', page: 'models', group: 'A specification' },
  'sspec.addKpi': { label: 'Add KPI', does: 'Add a KPI that measures this specification: its target, its direction and how it’s judged.', who: 'edit', page: 'models', group: 'A specification' },
  'sspec.linkMetric': { label: 'Link metric', does: 'Measure this specification with a metric kept elsewhere, such as a component’s or the product’s, with its own target here.', who: 'edit',
    page: 'models', group: 'A specification' },
  'sspec.menu': { label: 'More actions', does: 'Edit it, add a KPI, link a metric, move it up or down, or delete it.', who: 'edit', page: 'models', group: 'A specification' },
  'sspec.up': { label: 'Move up', does: 'Move this specification one place up.', who: 'edit', off: 'It’s already at the top.' },
  'sspec.down': { label: 'Move down', does: 'Move this specification one place down.', who: 'edit', off: 'It’s already at the bottom.' },
  'sspec.del': { label: 'Delete specification', does: 'Delete this specification and its KPIs, after you confirm.', who: 'edit' },
  'sspec.subEdit': { act: 'Click to open', label: 'A sub-specification', does: 'Change this sub-specification: its name, how it’s tracked and its status.', who: 'edit' },
  'sspec.gatedOpen': { act: 'Click to open', label: 'A measure that gates it', does: 'Open this measure: another component’s specification that gates this one.', page: 'models', group: 'A specification' },
  'sspec.notes': { label: 'Notes', does: 'Show or hide this specification’s notes.', page: 'models', group: 'A specification' },

  /* a metric (a specification's KPIs, a component's specifications) */
  'sspec.metricOpen': { act: 'Click to open', label: 'A metric', does: 'Open it: its name, target, direction and how it’s judged. A linked one opens its target here.', who: 'edit', page: 'models', group: 'A metric' },
  'sspec.metricNotes': { label: 'Notes', does: 'Show or hide this metric’s notes.', page: 'models', group: 'A metric' },
  'sspec.post': { label: 'Post', does: 'Post the reading typed beside it. The specification and the model’s conformance rescore at once.', who: 'edit',
    find: 'post a reading, enter a value, change a spec value', page: 'models', group: 'A metric' },
  'sspec.met': { label: 'Met', does: 'Record that this pass-or-fail metric is met.', who: 'edit', page: 'models', group: 'A metric' },
  'sspec.notMet': { label: 'Not met', does: 'Record that this pass-or-fail metric is not met.', who: 'edit', page: 'models', group: 'A metric' },
  'sspec.metricMenu': { label: 'More actions', does: 'Edit it, unlink it, choose what it reads, move it, or delete it.', who: 'edit', page: 'models', group: 'A metric' },
  'sspec.metricEdit': { label: 'Edit metric', does: 'Change its name, target, direction and how it’s judged; for a linked one, its target here.', who: 'edit' },
  'sspec.unlink': { label: 'Unlink', does: 'Stop measuring with the linked metric. The metric itself stays where it’s kept.', who: 'edit' },
  'sspec.metricSource': { label: 'Read from objective KPIs…', does: 'Have this metric read the value of KPIs in Execution’s objectives, the newest reading first.', who: 'edit' },
  'sspec.metricUp': { label: 'Move up', does: 'Move this metric one place up.', who: 'edit', off: 'It’s already at the top.' },
  'sspec.metricDown': { label: 'Move down', does: 'Move this metric one place down.', who: 'edit', off: 'It’s already at the bottom.' },
  'sspec.metricDel': { label: 'Delete metric', does: 'Delete this metric and its readings, after you confirm.', who: 'edit' },

  /* the sheets */
  'sspec.trackingType': { label: 'Tracking type', does: 'How the specification scores: from its KPIs, from a % you set, or from its sub-specifications.', who: 'edit' },
  'sspec.targetType': { label: 'Target type', does: 'How a KPI is judged: one reading meets it, a sample of readings is scored, or it’s met or not.', who: 'edit' },
  'sspec.direction': { label: 'Direction', does: 'Whether a higher or a lower reading is better.', who: 'edit' },
  'sspec.readsKpi': { label: 'Read from objective KPIs…', does: 'Have this KPI read the value of KPIs in Execution’s objectives.', who: 'edit' },
  'sspec.addSub': { label: 'Add sub-spec', does: 'Add a sub-specification: a part of this one, scored on its own.', who: 'edit' },
  'sspec.subRemove': { label: 'Remove', does: 'Take this sub-specification off when you save.', who: 'edit' },
  'sspec.save': { label: 'Save specification', does: 'Save the specification.', who: 'edit' },
  'sspec.subSpecTrackingType': { label: 'Tracking type', does: 'How the sub-specification scores: from its KPIs or from a % you set.', who: 'edit' },
  'sspec.subSpecDirection': { label: 'Direction', does: 'Whether a higher or a lower reading is better.', who: 'edit' },
  'sspec.status': { label: 'Status', does: 'Where the sub-specification stands, such as In progress or Met.', who: 'edit' },
  'sspec.subSave': { label: 'Save sub-spec', does: 'Keep the sub-specification. It saves with the specification.', who: 'edit' },
  'sspec.metricTargetType': { label: 'Target type', does: 'How the metric is judged: one reading meets it, a sample of readings is scored, or it’s met or not.', who: 'edit' },
  'sspec.metricDirection': { label: 'Direction', does: 'Whether a higher or a lower reading is better.', who: 'edit' },
  'sspec.metricReads': { label: 'Read from objective KPIs…', does: 'Have this metric read the value of KPIs in Execution’s objectives.', who: 'edit' },
  'sspec.metricSave': { label: 'Save', does: 'Save the metric: its name, target, direction and how it’s judged.', who: 'edit' },
  'sspec.linkPick': { label: 'A metric to link', does: 'Pick the metric to measure this with.', who: 'edit' },
  'sspec.linkFilter': { label: 'Show metrics from', does: 'Show one kind of metric at a time: this model’s specifications, this product’s metrics, the division’s initiatives or other products. Click the lit chip again, or All, to see every one. A pick the chip hides is cleared.' },
  'sspec.relationship': { label: 'Relationship', does: 'How the linked metric relates to this one: the same measure, or one that defines it.', who: 'edit' },
  'sspec.linkSave': { label: 'Link', does: 'Link the metric picked.', who: 'edit' },
  'sspec.overrideSave': { label: 'Save link', does: 'Save the linked metric’s target here, and how it relates.', who: 'edit' }
});

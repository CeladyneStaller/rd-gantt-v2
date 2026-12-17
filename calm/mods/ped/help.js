/* mods/ped: the words of Planning's editor (Edit in Structure), its target sheet, the lineage and the delete sheet
   (CONTRACT.md §10; help's patch 2). The editor changes the plan, so its buttons are the CTO's and CEO's. */
HELP.words({
  /* the editor */
  'ped.divKind': { label: 'R&D or Business', does: 'Whether this division is run in Execution (R&D) or in Sales (Business).', who: 'admin' },
  'ped.howCounts': { label: 'How it counts', does: 'How this objective counts toward the one above: not linked yet, directly as one of its key results, or through its KPIs.', who: 'admin',
    off: 'Through its KPIs needs KPIs on this objective first.' },
  'ped.chooseKpis': { label: 'Choose KPIs…', does: 'Pick which of this objective’s KPIs feed which key result above it.', who: 'admin' },
  'ped.commitment': { label: 'Committed or tentative', does: 'A tentative goal rests on a decision outside the plan: it’s planned and tracked, but counts toward no score until committed.', who: 'admin' },
  'ped.commit': { label: 'Commit as a real goal…', does: 'Commit this tentative goal, with the reason. It then counts in every score and slip alert.', who: 'admin' },
  'ped.drop': { label: 'Drop…', does: 'Drop this tentative goal from the plan, with the reason. It stays on record and can be reopened.', who: 'admin' },
  'ped.makeTent': { label: 'Make tentative…', does: 'Mark this as tentative, with the decision it rests on. It counts toward no score until committed.', who: 'admin' },
  'ped.reopenTent': { label: 'Reopen as tentative…', does: 'Bring this dropped goal back as tentative, with the reason.', who: 'admin' },
  'ped.msReport': { label: 'Milestone report', does: 'Open this milestone’s report, or write one: what it demonstrated, the findings and the actions after it.' },
  'ped.resume': { label: 'Resume', does: 'Pick this milestone up again: its schedule runs and it counts in the alerts as before.', who: 'admin' },
  'ped.pause': { label: 'Pause', does: 'Stop the clock on this milestone for now, with a reason. It doesn’t slip while paused. It applies right away.', who: 'admin' },
  'ped.deprioritize': { label: 'Deprioritize', does: 'Keep this milestone for reference but stop working toward it, with a reason. It applies right away.', who: 'admin' },
  'ped.addTarget': { label: 'Add target', does: 'Add a target: a KPI this initiative or milestone has to reach, with how it’s judged and its value.', who: 'admin' },
  'ped.targetValue': { label: 'A target’s current value', does: 'Record a new reading for this target: click, type the value, press Enter. Escape cancels.', who: 'admin' },
  'ped.targetEdit': { label: 'Edit target', does: 'Change this target’s name, how it’s judged, its direction and its value.', who: 'admin' },
  'ped.targetRemove': { label: 'Remove target', does: 'Take this target off when you save.', who: 'admin' },
  'ped.addMilestone': { label: 'Add milestone', does: 'Add a milestone to this initiative, with its planned date.', who: 'admin' },
  'ped.msEdit': { label: 'Edit milestone', does: 'Open this milestone in the editor.', who: 'admin' },
  'ped.msRemove': { label: 'Remove milestone', does: 'Delete this milestone from the initiative.', who: 'admin' },
  'ped.openSpec': { label: 'Open in Product spec', does: 'Open this model in Product spec, where its specifications are set.' },
  'ped.save': { label: 'Save', does: 'Save the changes. Moving dates that others depend on asks first, then moves what follows too.', who: 'admin' },
  'ped.cancel': { label: 'Cancel', does: 'Close the editor without saving. Back, when it opened from another sheet.' },
  'ped.openApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run: Execution for an R&D division, Sales for a business one.' },
  'ped.lineage': { label: 'Show lineage', does: 'See what it sits under and what’s under it, a level at a time. Back returns to the editor.' },
  'ped.del': { label: 'Delete', does: 'Delete it, after saying what happens to what’s under it.', who: 'admin' },

  /* a target */
  'ped.targetType': { label: 'How it’s judged', does: 'Demonstration: one reading meets it. Statistical: a sample of readings is scored. Binary: it’s met or not.', who: 'admin' },
  'ped.direction': { label: 'Increase or decrease', does: 'Whether the target is to raise the reading or to bring it down.', who: 'admin' },
  'ped.saveTarget': { label: 'Save target', does: 'Keep this target in the editor. It saves with the rest when you save.', who: 'admin' },

  /* the lineage */
  'ped.linCrumb': { label: 'A level above', does: 'Step up the chain: center the lineage on this one.' },
  'ped.linToggle': { label: 'Expand or collapse', does: 'Show or hide what’s under this row.' },
  'ped.linOpen': { label: 'A row', does: 'Center the lineage on this one, to follow the chain from there. Back returns.' },
  'ped.linRel': { label: 'A related item', does: 'Center the lineage on this one.' },
  'ped.linEdit': { label: 'Edit', does: 'Open it in the editor.', who: 'admin' },
  'ped.linOpenApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run.' },
  'ped.linOpenSpec': { label: 'Open in Product spec', does: 'Open this model in Product spec.' },

  /* delete */
  'ped.delAll': { label: 'Delete it and what’s under it', does: 'Delete it with everything under it. Their work in Execution, Sales and Product spec goes too.', who: 'admin' },
  'ped.delOnly': { label: 'Delete it only', does: 'Delete just this one. What’s under it stays, without its link to it.', who: 'admin' },
  'ped.delTakeOut': { label: 'Take it out of this initiative', does: 'Take the milestone out of the initiative whose row you deleted it from. It stays in the others, with its date, status and report.', who: 'admin' },
  'ped.delEverywhere': { label: 'Delete it everywhere', does: 'Delete the milestone from every initiative it’s in.', who: 'admin' }
});

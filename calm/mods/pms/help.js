/* mods/pms: the words of Planning's Milestones and the milestone report (CONTRACT.md §10; help's patch 2). */
HELP.words({
  'pms.add': { label: 'Add milestone', does: 'Add a milestone to the initiative the filters pick, with its planned date.', who: 'admin', find: 'new milestone, create a milestone',
    page: 'milestones', group: 'The list' },
  'pms.groupToggle': { label: 'A group', does: 'Fold or open this division’s, product’s or model’s milestones.', page: 'milestones', group: 'The list' },
  'pms.addFor': { label: 'Add milestone', does: 'Add a milestone here, with this group’s product or model already set.', who: 'admin', page: 'milestones', group: 'The list' },
  'pms.edit': { act: 'Click to see its lineage', label: 'A milestone', does: 'Open it in the editor: its name, initiative, planned date, status and targets. For anyone who can’t change the plan, its lineage.', page: 'milestones', group: 'A milestone' },
  'pms.report': { label: 'Open report', does: 'Open this milestone’s report: what it demonstrated, the findings and the actions after it. Create report writes its first.',
    find: 'milestone report, findings, write up', page: 'milestones', group: 'A milestone' },
  'pms.menu': { label: 'Milestone actions', does: 'Edit it, mark it achieved or reopen it, pause or deprioritize it, or delete it.', who: 'admin', page: 'milestones', group: 'A milestone' },
  'pms.miEdit': { label: 'Edit milestone', does: 'Open it in the editor.', who: 'admin' },
  'pms.miAchieved': { label: 'Mark achieved', does: 'Record that this milestone was reached, today.', who: 'admin' },
  'pms.miReopen': { label: 'Reopen milestone', does: 'Take back its achieved date, so it’s open and scheduled again.', who: 'admin' },
  'pms.miResume': { label: 'Resume milestone', does: 'Pick it up again, so its schedule runs and it counts in the alerts.', who: 'admin' },
  'pms.miPause': { label: 'Pause milestone', does: 'Stop its clock for now, with a reason. It doesn’t slip while paused.', who: 'admin' },
  'pms.miDeprioritize': { label: 'Deprioritize milestone', does: 'Keep it for reference but stop working toward it, with a reason.', who: 'admin' },
  'pms.miCommit': { label: 'Commit as a real goal…', does: 'Commit this tentative milestone, with the reason.', who: 'admin' },
  'pms.miDrop': { label: 'Drop…', does: 'Drop this tentative milestone from the plan, with the reason.', who: 'admin' },
  'pms.miReopenTent': { label: 'Reopen as tentative…', does: 'Bring this dropped milestone back as tentative.', who: 'admin' },
  'pms.miMakeTent': { label: 'Make tentative…', does: 'Mark this milestone tentative: it rests on a decision outside the plan.', who: 'admin' },
  'pms.miDelete': { label: 'Delete milestone', does: 'Delete this milestone, and its report with it.', who: 'admin' },
  /* the report */
  'pms.reportLock': { label: 'Lock or unlock', does: 'Lock the report as the record, so it reads as it is; or unlock it to change it. Either saves at once.', who: 'admin',
    page: 'milestones', group: 'The report' },
  'pms.print': { label: 'Print or save as PDF', does: 'Print the report, or save it as a PDF to share.', page: 'milestones', group: 'The report' },
  'pms.saveReport': { label: 'Save report', does: 'Save what’s written so far. It stays open to change until it’s locked.', who: 'admin', page: 'milestones', group: 'The report' }
});

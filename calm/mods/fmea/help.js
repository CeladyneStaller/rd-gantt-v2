/* mods/fmea: the words of the risk register (the RAID log’s R) and the problem and experiment sheets (CONTRACT.md §10). */
HELP.words({
  'fmea.exp': { act: 'Click to open', label: 'An experiment', does: 'Open the experiment testing this: its key reads, the values so far, and whether it confirmed, refuted or was inconclusive.', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.status': { label: 'Status', does: 'Change where this stands: open, mitigating or resolved. A resolved failure mode or effect takes its causes’ RPN out of the count.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.statusOpt': { label: 'Open, Mitigating or Resolved', does: 'Set this status. The register’s order and the RAID log’s counts follow.', who: 'edit' },
  'fmea.add': { label: 'Add problem', does: 'Add a problem to the risk register: what could go wrong, its failure modes, their effects and causes, and the stage-gate it belongs to.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.problem': { act: 'Click to open', label: 'A problem', does: 'Open the problem to change it, its failure modes, effects and causes, or its stage-gate.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.more': { label: 'More actions', does: 'Edit or delete this problem.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.edit': { label: 'Edit problem', does: 'Open the problem to change it, its failure modes, effects and causes.', who: 'edit' },
  'fmea.del': { label: 'Delete problem', does: 'Delete the problem with its failure modes, effects and causes. You’re asked first.', who: 'edit' },
  'fmea.happened': { act: 'Click to open its issue', label: 'It happened', does: 'Open the issue raised when this cause happened.', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.sod': { label: 'S, O, D', does: 'Rescore this cause: severity, occurrence and detection, each 1 to 10. Its RPN is their product; 200 or more is high.', who: 'edit', find: 'rescore a risk, rpn, severity, occurrence, detection', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.sodDone': { label: 'Done', does: 'Close the scores. Each one saved as you picked it.', who: 'edit' },
  'fmea.raise': { label: 'It happened: raise an issue', does: 'This cause happened: raise an issue from it, so the RAID log tracks what’s being done.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.causeDel': { label: 'Remove cause', does: 'Remove this cause and its scores. You’re asked first.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },

  /* a problem's evidence */
  'fmea.addExperiment': { label: 'Add experiment', does: 'Add an experiment that tests this failure mode, effect or cause: its key reads and the samples it runs on.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.open': { label: 'Open', does: 'Open this experiment: its key reads, the values so far and its conclusion.', page: 'risks', group: 'Risks (the FMEA)' },
  'fmea.xrDel': { label: 'Remove experiment', does: 'Take this experiment off the problem. You’re asked first.', who: 'edit', page: 'risks', group: 'Risks (the FMEA)' },

  /* the problem's sheet */
  'fmea.addKnown': { label: 'Add known', does: 'Add a fact already known about this problem.', who: 'edit' },
  'fmea.ekDel': { label: 'Remove known', does: 'Take this known fact off the problem.', who: 'edit' },
  'fmea.collapseAll': { label: 'Collapse all', does: 'Fold every failure mode, effect and cause to its first line.' },
  'fmea.expandAll': { label: 'Expand all', does: 'Open every failure mode, effect and cause.' },
  'fmea.addFailureMode': { label: 'Add failure mode', does: 'Add a way this could fail. Each failure mode has its effects, and each effect its causes.', who: 'edit' },
  'fmea.fmToggle': { label: 'Expand or collapse', does: 'Open or fold this failure mode’s effects and causes.' },
  'fmea.fmDel': { label: 'Remove failure mode', does: 'Take this failure mode, its effects and their causes off the problem.', who: 'edit' },
  'fmea.addEffect': { label: 'Add effect', does: 'Add what happens when this failure mode occurs.', who: 'edit' },
  'fmea.feToggle': { label: 'Expand or collapse', does: 'Open or fold this effect’s causes.' },
  'fmea.feDel': { label: 'Remove effect', does: 'Take this effect and its causes off the failure mode.', who: 'edit' },
  'fmea.addCause': { label: 'Add cause', does: 'Add what could cause this effect, scored 1 to 10 for severity, occurrence and detection.', who: 'edit' },
  'fmea.fcToggle': { label: 'Expand or collapse', does: 'Open or fold this cause’s scores and controls.' },
  'fmea.fcDel': { label: 'Remove cause', does: 'Take this cause and its scores off the effect.', who: 'edit' },
  'fmea.edSave': { label: 'Save problem', does: 'Save the problem with its failure modes, effects and causes. The register and the RAID log’s counts follow.', who: 'edit' },

  /* an experiment's sheet */
  'fmea.backProblem': { label: 'Back to problem', does: 'Go back to the problem this experiment tests.' },
  'fmea.xsmDel': { label: 'Remove sample', does: 'Take this sample off the experiment.', who: 'edit' },
  'fmea.exAddSample': { label: 'Add', does: 'Add a sample the experiment runs on.', who: 'edit' },
  'fmea.addKeyRead': { label: 'Add key read', does: 'Add a measurement this experiment needs, with its pass criterion.', who: 'edit' },
  'fmea.xkDel': { label: 'Remove key read', does: 'Take this key read off the experiment.', who: 'edit' },
  'fmea.saveExperiment': { label: 'Save experiment', does: 'Save the experiment, its samples, key reads and conclusion.', who: 'edit' }
});

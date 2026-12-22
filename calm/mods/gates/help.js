/* mods/gates: the words of the Stage-gates tab, its plan history and the gate and workstream sheets (CONTRACT.md §10). */
HELP.words({
  /* the panel */
  'gates.addWs': { label: 'Add workstream', does: 'Start a workstream: a named group of gates that runs in order (chained) or with each gate on its own dates (independent).', who: 'edit', page: 'gates', group: 'The panel' },
  'gates.addGate': { label: 'Add gate', does: 'Add a stage-gate: a checkpoint with a planned date and the targets it must meet to pass. It joins the first workstream; pick another in the sheet.', who: 'edit', page: 'gates', group: 'The panel' },
  'gates.lockHist': { label: 'Plan history', does: 'Every locked version of this objective’s key results and stage-gates: who revised them, when and why, with any two compared.', page: 'gates', group: 'The panel' },
  'gates.lockRevise': { label: 'Revise plan', does: 'The plan is locked, so its stage-gates change here: re-date, add or remove gates and workstreams, change targets, predecessors, intention and gate IDs, say why, and commit it as the next version.', who: 'owner',
    find: 'change a locked plan, revise a locked plan', page: 'gates', group: 'The panel' },
  'gates.recommit': { label: 'Build revised plan', does: 'Commit new dates for the unfinished gates when the objective is behind. Each gate starts at its forecast, and a committed gate’s commitment moves to its new date.', who: 'edit', where: 'A revised plan is already running: its Revise, at the top of the tab, changes its dates.' },
  'gates.cuRevise': { label: 'Revise', does: 'Change the revised plan’s committed dates.', who: 'edit' },
  'gates.cuRecommit': { label: 'Build revised plan', does: 'Change the revised plan’s committed dates: re-commit the unfinished gates. A committed gate’s commitment moves to its new date.', who: 'edit' },
  'gates.cuClear': { label: 'Clear plan', does: 'Stop tracking the revised plan. The gates keep the dates they have. You type CLEAR to confirm.', who: 'edit' },

  /* a workstream */
  'gates.ws.name': { act: 'Click to rename it', label: 'Workstream name', does: 'Rename this workstream. Type the new name and press Enter; Escape leaves it as it was.', who: 'edit', page: 'gates', group: 'A workstream' },
  'gates.ws.chain': { label: 'Chained or Independent', does: 'Chained: a gate that finishes late pushes the next one. Independent: each gate keeps its own planned date. Click to switch.', who: 'edit', page: 'gates', group: 'A workstream' },
  'gates.ws.addGate': { label: 'Add gate', does: 'Add a stage-gate to this workstream.', who: 'edit', page: 'gates', group: 'A workstream' },
  'gates.ws.menu': { label: 'More for this workstream', does: 'Edit, move up or down, or delete this workstream.', who: 'edit', page: 'gates', group: 'A workstream' },
  'gates.ws.edit': { label: 'Edit workstream', does: 'Rename it, and choose chained or independent scheduling.', who: 'edit', page: 'gates', group: 'A workstream', open: 'gates.ws.menu' },
  'gates.ws.up': { label: 'Move up', does: 'Move this workstream up. Its letter follows its place, so its gates’ labels (SG-A1 and so on) follow too.', who: 'edit', page: 'gates', group: 'A workstream', open: 'gates.ws.menu' },
  'gates.ws.down': { label: 'Move down', does: 'Move this workstream down. Its letter follows its place, so its gates’ labels follow too.', who: 'edit', page: 'gates', group: 'A workstream', open: 'gates.ws.menu' },
  'gates.ws.del': { label: 'Delete workstream', does: 'Delete this workstream. If it holds gates you choose: move them to another workstream, or delete them with it.', who: 'edit', page: 'gates', group: 'A workstream', open: 'gates.ws.menu' },

  /* a gate */
  'gates.name': { act: 'Click to open', label: 'A stage-gate', does: 'Open the gate: its name, intention, planned date, targets, scheduling and history.', page: 'gates', group: 'A gate' },
  'gates.mark': { label: 'Mark complete', does: 'Record that this gate passed, with the date and why. A gate whose targets are all met passes on its own, so this is for passing it by hand.', who: 'edit', off: 'Read-only view: open the app without ?readonly to mark gates.', find: 'pass a gate, pass a stage-gate, complete a gate, pass it by hand', page: 'gates', group: 'A gate' },
  'gates.completion': { label: 'Passed', does: 'See how this gate passed (by its targets, or by hand and why), change the date, or un-complete it.', find: 'pass a gate, passed gate, un-complete a gate, undo a pass', page: 'gates', group: 'A gate' },
  'gates.targets': { label: 'Targets', does: 'Show what this gate must meet and the latest readings. Readiness is how much of that is met.', page: 'gates', group: 'A gate' },
  'gates.addTarget': { label: 'Add a target', does: 'Add a target: a KPI and the value this gate needs before it passes.', who: 'edit', page: 'gates', group: 'A gate' },
  'gates.addLink': { label: 'Add linked KPI', does: 'Make a target that links to a key result’s KPI, so a reading posted on the gate counts there too, and on up to the model or product.', who: 'edit', page: 'gates', group: 'A gate' },
  'gates.menu': { label: 'More for this gate', does: 'Duplicate this gate, bring in analysis data for its targets, or delete it.', who: 'edit', page: 'gates', group: 'A gate' },
  'gates.dup': { label: 'Duplicate gate', does: 'Copy this gate with its targets, without readings. With two or more workstreams you pick where the copy goes.', who: 'edit', page: 'gates', group: 'A gate', open: 'gates.menu' },
  'gates.connect': { label: 'Connect data', does: 'Bring readings for this gate’s targets in from an Analysis Portal run.', who: 'edit', page: 'gates', group: 'A gate', open: 'gates.menu' },
  'gates.del': { label: 'Delete gate', does: 'Delete this gate with its targets, readings and links. You see exactly what goes before anything is deleted.', who: 'edit', page: 'gates', group: 'A gate', open: 'gates.menu' },

  /* plan history */
  'gates.hist.revise': { label: 'Revise plan', does: 'Draft the next version of the plan: rename, re-date, add or remove gates and whole workstreams, change their targets and details, then commit it. Every version stays in Plan history.', who: 'edit', find: 'revise the plan, new plan version, change dates, move a gate', page: 'gates', group: 'Plan history', sales: { page: [] } },
  'gates.hist.cmp': { label: 'View or compare a version', does: 'See a version’s gates and dates, or what changed from the version before it.', page: 'gates', group: 'Plan history', sales: { page: [] } },

  /* the gate's sheet */
  'gates.status': { label: 'Status', does: 'Set the gate’s status by hand: Pending, In progress, Passed or Failed. A gate whose targets are all met passes on its own.', who: 'edit',
    off: 'Read-only view: open the app without ?readonly to change it.' },
  'gates.editRelease': { label: 'Release', does: 'Release the committed date, so late gates upstream can push this gate again.', who: 'edit' },
  'gates.editCommit': { label: 'Commit baseline', does: 'Fix the planned date as the committed baseline, so late gates upstream don’t push it.', who: 'edit' },
  'gates.predRemove': { label: 'Remove predecessor', does: 'Stop this gate waiting for that one.', who: 'edit' },
  'gates.predAdd': { label: 'Add predecessor', does: 'Make this gate wait for another gate, in this objective or another of the division’s, with a lag in days.', who: 'edit' },
  'gates.editCompletion': { label: 'View completion', does: 'See how this gate passed, change its date, or un-complete it.' },
  'gates.editDel': { label: 'Delete gate', does: 'Delete this gate with its targets, readings and links. You see exactly what goes first.', who: 'edit' },
  'gates.editDup': { label: 'Duplicate', does: 'Copy this gate with its targets, without readings.', who: 'edit' },
  'gates.editAddLink': { label: 'Add and link a KPI', does: 'Save the gate, then add a target that links to a key result’s KPI.', who: 'edit' },
  'gates.editSave': { label: 'Save gate', does: 'Save the gate. Gates after it in a chained workstream move with its date.', who: 'edit' },
  'gates.doneSave': { label: 'Mark complete', does: 'Record that the gate passed on the date you set, with why. Its workstream and the objective’s schedule follow.', who: 'edit' },
  'gates.compUndo': { label: 'Un-complete gate', does: 'Take the pass back: the gate is open again, with the targets it had.', who: 'edit' },
  'gates.compSave': { label: 'Save', does: 'Save the completion’s date and note.', who: 'edit' },

  /* a workstream's sheets */
  'gates.wsSheetDel': { label: 'Delete workstream', does: 'Delete this workstream. If it holds gates you choose: move them to another, or delete them with it.', who: 'edit' },
  'gates.wsSave': { label: 'Save workstream', does: 'Save the workstream’s name and how it schedules.', who: 'edit' },
  'gates.wsDelGo': { label: 'Continue', does: 'Go ahead as you chose: move the gates to another workstream, or delete them with this one.', who: 'edit' },
  'gates.dupGo': { label: 'Duplicate gate', does: 'Copy the gate into the workstream you picked.', who: 'edit' },

  /* Revise plan */
  'gates.revAddGate': { label: 'Add gate', does: 'Add a gate to this workstream in the new version.', who: 'edit' },
  'gates.revWsDel': { label: 'Remove workstream', does: 'Take this workstream and its gates out of the new version. Undo brings it back.', who: 'edit' },
  'gates.revWsUndo': { label: 'Undo', does: 'Bring this workstream back into the new version.', who: 'edit' },
  'gates.revTargets': { label: 'Targets', does: 'Open this gate’s targets in the new version: add, change, link or remove what it has to meet. Nothing saves until you commit.', who: 'edit' },
  'gates.revDetails': { label: 'Details', does: 'Change this gate’s predecessors and their lag, its intention and its gate ID in the new version, and see what happens to its commitment.', who: 'edit' },
  'gates.rdetPredAdd': { label: 'Add predecessor', does: 'Make this gate wait for the gate you picked, after the lag you set, in the new version. A link that would make a loop is refused.', who: 'edit' },
  'gates.rdetPredRm': { label: 'Remove predecessor', does: 'Stop this gate waiting for that one in the new version.', who: 'edit' },
  'gates.revGateDel': { label: 'Remove gate', does: 'Take this gate out of the new version. Undo brings it back.', who: 'edit' },
  'gates.revGateUndo': { label: 'Undo', does: 'Bring this gate back into the new version.', who: 'edit' },
  'gates.revAddWs': { label: 'Add workstream', does: 'Add a workstream to the new version.', who: 'edit' },
  'gates.revCommit': { label: 'Commit', does: 'Commit the new version with the reason you gave. The version before stays in Plan history to compare.', who: 'edit' },
  'gates.recEnact': { label: 'Enact plan revision', does: 'Re-commit the unfinished gates to the dates you set, and track the new plan against the old.', who: 'edit',
    off: 'Give every gate a date first.' }
});

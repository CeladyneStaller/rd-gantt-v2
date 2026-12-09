/* mods/step: the words of the Experiments tab’s current step, its readings and the logic trees sheet (CONTRACT.md §10). */
HELP.words({
  'step.hideGraph': { label: 'Hide graph', does: 'Hide the graph of the current step and the steps after it.', page: 'exp', group: 'The current step' },
  'step.open': { act: 'Click to open', label: 'A step', does: 'Open this experiment in the logic tree below, with its hypothesis and branches.', page: 'exp', group: 'The current step' },
  'step.connect': { label: 'Connect data', does: 'Bring this experiment’s key reads in from an Analysis Portal run instead of typing them.', who: 'edit', page: 'exp', group: 'The current step' },
  'step.value': { act: 'Click to see its readings', label: 'A key read’s value', does: 'Add a reading, or see the readings and add one. The pass criterion beside it says what counts.', who: 'edit', find: 'record a reading for an experiment, key read', page: 'exp', group: 'The current step' },
  'step.popClose': { label: 'Close readings', does: 'Close the readings.' },
  'step.readingRm': { label: 'Remove reading', does: 'Take this reading out of the sample.', who: 'edit' },
  'step.readingAdd': { label: 'Add', does: 'Add the values typed in the box, one reading each: 0.68 0.67 adds two.', who: 'edit' },
  'step.newBatch': { label: 'New batch', does: 'Start a fresh sample. Earlier readings are kept but stop counting.', who: 'edit' },
  'step.conclude': { label: 'Conclude…', does: 'Record what this step found against its pass criteria, and so which branch of the tree comes next.', who: 'edit', off: 'Waits until every key read has a value.', find: 'conclude an experiment, record the outcome, finish a step', page: 'exp', group: 'The current step' },
  'step.node': { label: 'An experiment', does: 'Open this experiment’s details.' },
  'step.showGraph': { label: 'Show graph', does: 'Show a graph of the current step and the steps that can follow it.', page: 'exp', group: 'The current step' },
  'step.manage': { label: 'Manage trees', does: 'Rename, reorder or delete this objective’s logic trees.', who: 'edit', page: 'exp', group: 'The current step' },
  'step.newTree': { label: 'New tree', does: 'Start another logic tree: its own root question and the experiments that answer it. Nothing in one tree gates another.', who: 'edit', find: 'new logic tree', page: 'exp', group: 'The current step' },
  'step.tree': { act: 'Click to switch to it', label: 'A logic tree', does: 'Switch to this logic tree. Its current step shows here, with how many next steps it has.', page: 'exp', group: 'The current step' },
  'step.ovOpen': { label: 'Open experiments', does: 'Open the Experiments tab at the current step.', page: 'overview', group: 'Beside the table' },
  'step.ovRow': { act: 'Click to open on Experiments', label: 'A current step', does: 'Open this experiment on the Experiments tab, with its key reads and what comes next.', page: 'overview', group: 'Beside the table' },
  'step.recordOutcome': { label: 'Record outcome', does: 'Record the outcome you picked for this step. The branch it leads to becomes the current step.', who: 'edit',
    off: 'Waits until every key read has a value.', page: 'exp', group: 'The current step' },

  /* the sheets */
  'step.connectData': { label: 'Connect data', does: 'Bring the key reads’ values in from an Analysis Portal run instead of typing them.', who: 'edit' },
  'step.treeOpen': { label: 'Open', does: 'Switch to this logic tree.' },
  'step.treeDel': { label: 'Delete', does: 'Delete this logic tree and its experiments. You’re asked first; the other trees are not touched.', who: 'edit' }
});

/* mods/kr: the words of the Key results tab and the key result sheets (CONTRACT.md §10). */
HELP.words({
  /* the panel */
  'kr.add': { label: 'Add key result', does: 'Add a key result to this objective. It scores from its KPIs, from a % you set, or from milestone steps, and the objective’s score is the mean of its key results.', who: 'edit',
    find: 'new key result, add a kr, create a key result', page: 'krs', group: 'The panel' },
  'kr.lockHist': { label: 'Plan history', does: 'Every locked version of this objective’s key results and stage-gates: who revised them, when and why, with any two compared.', page: 'krs', group: 'The panel' },
  'kr.lockRevise': { label: 'Revise OKR', does: 'The plan is locked, so its key results change here: add, change or remove them and their KPIs, say why, and commit it as the next version.', who: 'owner',
    find: 'change a locked key result, revise key results', page: 'krs', group: 'The panel' },

  /* a key result */
  'kr.row': { act: 'Click to show its KPIs', label: 'A key result', does: 'Show or hide this key result’s KPIs, their targets and latest readings.', page: 'krs', group: 'A key result' },
  'kr.menu': { label: 'More for this key result', does: 'Edit, duplicate, add or link a KPI, bring in analysis data, or delete this key result.', who: 'edit', page: 'krs', group: 'A key result' },
  'kr.edit': { label: 'Edit key result', does: 'Change its statement, how it’s tracked (KPIs, a %, or milestone steps) and its KPIs.', who: 'edit', page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.dup': { label: 'Duplicate', does: 'Copy this key result and its KPIs, without their readings, and open the copy.', who: 'edit', page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.addKpi': { label: 'Add KPI', does: 'Add a KPI to this key result: what you measure, its target and unit, and how many readings make a sample.', who: 'edit', page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.linkKpi': { label: 'Link a metric', does: 'Score against a KPI defined higher up, on a model, product or initiative, so readings posted here reach it too.', who: 'edit', page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.connect': { label: 'Connect data', does: 'Bring readings in from an Analysis Portal run instead of typing them.', who: 'edit', page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.del': { label: 'Delete key result', does: 'Delete this key result with its KPIs and readings. You see exactly what goes, and anything linked to it, before anything is deleted.', who: 'edit',
    page: 'krs', group: 'A key result', open: 'kr.menu' },
  'kr.msEdit': { label: 'Add steps in the key result', does: 'Open the key result to list its milestone steps, their weights and due dates.', who: 'edit' },
  'kr.msCell': { act: 'Click to type its %', label: 'A step’s %', does: 'Change how far along this step is. Type 0 to 100 and press Enter; Escape leaves it.', who: 'edit' },
  'kr.msOrder': { act: 'Click to open its order', label: 'A step’s order', does: 'Open the customer order this step follows. The step is done when the order reaches it.' },

  /* the key result sheet */
  'kr.sheetAddKpi': { label: 'Add KPI', does: 'Add a KPI row to this key result: what you measure, its target type, target and unit.' },
  'kr.sheetKpiToggle': { label: 'Edit or Done', does: 'Open this KPI’s settings in the sheet, or close them again. Nothing saves until you save the key result.' },
  'kr.sheetKpiRemove': { label: 'Remove KPI', does: 'Take this KPI off the key result when you save. Its readings go with it.' },
  'kr.targetType': { label: 'Target type', does: 'Demonstration: one reading that meets the target. Statistical: a sample of readings scored by a statistic. Binary: pass or fail.' },
  'kr.direction': { label: 'Direction', does: 'Increase: higher is better. Decrease: lower is better. It sets how a reading scores against the target.' },
  'kr.creditMode': { label: 'Credit mode', does: 'Binary: a step earns its weight only when it’s done. Partial: its weight scales with its % complete.' },
  'kr.stepsOrdersWeigh': { label: 'Steps from orders weigh', does: 'Equal: steps that follow orders share their weight evenly. By value: each weighs its order’s share of the orders’ value.' },
  'kr.stepRemove': { label: 'Remove step', does: 'Take this milestone step off the key result when you save. The weights left share what it had.' },
  'kr.addStep': { label: 'Add step', does: 'Add a milestone step: its name, weight and due date. Blank weights share what’s left of 100%.' },
  'kr.addSub': { label: 'Add sub-key result', does: 'Add a sub-key result: a smaller result with its own weight that counts toward this one.' },
  'kr.subEdit': { label: 'A sub-key result', does: 'Open this sub-key result to change its name, weight, tracking or status.' },
  'kr.subRemove': { label: 'Remove sub-key result', does: 'Take this sub-key result off when you save. The others share its weight.' },
  'kr.save': { label: 'Save key result', does: 'Save the key result. It, and the objective above it, rescore at once.', who: 'edit' },
  'kr.saveLink': { label: 'Save and link', does: 'Save the key result, then pick the metric higher up for it to link to.', who: 'edit' },
  'kr.sheetDup': { label: 'Duplicate', does: 'Copy this key result and its KPIs, without their readings, and open the copy.', who: 'edit' },
  'kr.sheetDel': { label: 'Delete key result', does: 'Delete this key result with its KPIs and readings. You see what goes, and anything linked to it, first.', who: 'edit' },

  /* a sub-key result */
  'kr.subKeyResultTracking': { label: 'Tracking type', does: '% completion, a demonstration, a statistic, or pass or fail: how this sub-key result scores.' },
  'kr.subKeyResultDirection': { label: 'Direction', does: 'Increase: higher is better. Decrease: lower is better.' },
  'kr.subKeyResultStatus': { label: 'Status', does: 'Unmeasured, Not met or Met: where this sub-key result stands.' },
  'kr.subSave': { label: 'Save sub-key result', does: 'Keep the sub-key result in the key result’s sheet. It saves with the key result.' }
});

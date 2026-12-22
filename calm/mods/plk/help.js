/* mods/plk: the words of plan lock: the chip in the objective’s head, its menu, Revise OKR, Plan history and the lock sheet (CONTRACT.md §10). */
HELP.words({
  /* the objective's head */
  'plk.head': { label: 'Plan lock', does: 'Whether this objective’s plan is locked, when it locks or re-opens, and what changes how. Its menu has Plan history, and locking for the CTO.',
    page: 'overview', group: 'The objective', plan: { page: [] }, orders: { page: [] } },
  'plk.hist': { label: 'Plan history', does: 'Every locked version of this objective’s key results and stage-gates: who revised them, when and why, with any two compared.' },
  'plk.lock': { label: 'Lock now…', does: 'Lock this objective’s plan now, with an optional reason. Its key results and stage-gates then change only through a revision.', who: 'admin' },
  'plk.unlock': { label: 'Unlock for re-planning…', does: 'Open the locked plan for re-planning, with a reason. What changes is recorded as one revision when it locks again.', who: 'admin' },
  'plk.relock': { label: 'Lock again…', does: 'Lock the plan again now. The changes since the unlock are recorded as one revision.', who: 'admin' },

  /* Revise OKR */
  'plk.rvKrDel': { label: 'Remove key result', does: 'Take this key result out of the plan in the new version. Click again to keep it.', who: 'owner' },
  'plk.rvKpiDel': { label: 'Remove KPI', does: 'Take this KPI off the key result in the new version.', who: 'owner', off: 'Struck out: this key result leaves the plan. Undo that to change it.' },
  'plk.rvAddKpi': { label: 'Add KPI', does: 'Add a KPI to this key result in the new version.', who: 'owner', off: 'Struck out: this key result leaves the plan. Undo that to change it.' },
  'plk.rvStepDel': { label: 'Remove step', does: 'Take this milestone step off the key result in the new version.', who: 'owner', off: 'Struck out: this key result leaves the plan. Undo that to change it.' },
  'plk.rvAddStep': { label: 'Add step', does: 'Add a milestone step to this key result in the new version.', who: 'owner', off: 'Struck out: this key result leaves the plan. Undo that to change it.' },
  'plk.rvCommit': { label: 'Commit', does: 'Commit the revised key results as the plan’s next version, with the reason you gave. The version before stays in Plan history.', who: 'owner' },

  /* Plan history */
  'plk.histCmp': { label: 'View or compare', does: 'See this version, or what changed from the version before it.' },
  'plk.histCmp2': { label: 'Compare', does: 'See what changed from the version before this one.' },
  'plk.histRevisePlan': { label: 'Revise plan', does: 'Revise the locked plan’s stage-gates: re-date, add or remove gates and workstreams, change their targets and details, with a reason.', who: 'owner' },
  'plk.histReviseOkr': { label: 'Revise OKR', does: 'Revise the locked plan’s key results and their KPIs, with a reason.', who: 'owner' },

  /* locking and unlocking */
  'plk.lockCommit': { label: 'Lock or unlock', does: 'Lock, unlock or lock again as the sheet says, with the reason recorded in Plan history.', who: 'admin' },

  /* Planning's Plan locks panel, on its Overview (help's patch 2) */
  'plk.lockQ': { label: 'Lock the quarter now…', does: 'Lock every objective still open this quarter now, with a reason, instead of waiting for the quarter’s lock day.', who: 'admin',
    page: 'overview', group: 'Plan locks', exec: { page: [] }, sales: { page: [] }, orders: { page: [] } },
  'plk.lockNow': { label: 'Lock now…', does: 'Lock this objective’s plan now, with an optional reason, before the quarter’s lock day.', who: 'admin' },
  'plk.lockAgain': { label: 'Lock again…', does: 'Lock this objective’s plan again now. Its changes since the unlock are recorded as one revision.', who: 'admin' }
});

/* mods/act: the words of the history and of who may change what (CONTRACT.md §10; December 22). Planning's Activity view,
   its page and capability lines are apps/plan/help.js's; the guide is apps/exec/help.js's. */
HELP.words({
  'act.open': { label: 'Who changed it last', does: 'See who changed what here and when, newest first, and put a wrong change back. Its owners, its division’s lead, the CTO and the CEO see this.', who: 'owner',
    page: 'overview', group: 'The objective', find: 'history, activity, audit, who changed this, who did this, when did it change, undo, put back, restore, deleted by mistake, changes, log',
    plan: { group: 'Around the page' }, mine: { page: 'mine' }, orders: { does: 'See who changed what on this order and when, newest first. The owners of the objectives that take and deliver it, their division’s lead, the CTO and the CEO see this.', group: 'Around the page' } },
  'act.item': { label: 'Activity', does: 'See who changed this one and when, its targets and readings included.', who: 'owner' },
  'act.kind': { label: 'A part of the objective', does: 'List only the changes to this part. The number is how many there are.', who: 'owner' },
  'act.back': { label: 'Put back', does: 'Undo this one change: you see what it goes back to first. Everything changed since stays, and it’s saved as your change. Something deleted comes back with what it had.', who: 'owner' },
  'act.backGo': { label: 'Put it back', does: 'Save it as it was before this change, in your name.', who: 'owner' },
  'act.compare': { label: 'Compare', does: 'Open Plan history, where this version is compared with the one before.', who: 'owner' },
  'act.more': { label: 'Show earlier changes', does: 'List the changes before these.', who: 'owner', off: 'Wait until the last ones are read.' },
  'act.again': { label: 'Try again', does: 'Ask the broker again. When your sign-in has ended, sign in here first.', who: 'owner' },

  /* Planning: every change, for the CTO and the CEO */
  'act.view': { label: 'Changes, or what the rules stop', does: 'Switch between every saved change and the ones that break a rule: on trial they were saved all the same, and once the rules are on they weren’t.', who: 'admin', page: 'activity', group: 'The list' },
  'act.span': { label: 'Period', does: 'List today’s changes, the last 7 or 30 days’, or all of them.', who: 'admin', page: 'activity', group: 'The list' },
  'act.rows': { label: 'Show more', does: 'List everything this person changed in that sitting.', who: 'admin' },
  'act.rulesOpen': { label: 'See the rules', does: 'List what only some people may change, and who. The broker checks each save against them, on trial until you turn them on.', who: 'admin', page: 'overview', group: 'Around the page', open: 'plan.settings',
    find: 'permissions, access, who can edit, roles, rules, trial, refuse' },
  'act.rulesGo': { label: 'Turn the rules on', does: 'From then on a change that breaks a rule isn’t saved, from any page, and a page nobody is signed in on can’t save. You can go back to the trial at any time.', who: 'admin',
    where: 'Settings › See the rules', off: 'Wait until the broker has answered. In the read-only view it can’t be changed.' },
  'act.rulesSee': { label: 'See those', does: 'List the changes that broke a rule, with who made them and which rule it was.', who: 'admin' }
});

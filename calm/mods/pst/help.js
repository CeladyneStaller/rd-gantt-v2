/* mods/pst: the words of Planning's Structure: the tables of units, divisions, products and models, initiatives with
   their objectives and milestones, the custom grouping, and every row's menu (CONTRACT.md §10; help's patch 2). Only the
   CTO and CEO change the plan. */
HELP.words({
  /* the sections' Add buttons */
  'pst.addUnit': { label: 'Add unit', does: 'Add a unit, a group of divisions such as Technical or Business.', who: 'admin', page: 'structure', group: 'Units and divisions' },
  'pst.addDivision': { label: 'Add division', does: 'Add a division: R&D ones are run in Execution, business ones in Sales. Each keeps its work in a document of its own.', who: 'admin',
    page: 'structure', group: 'Units and divisions' },
  'pst.addProduct': { label: 'Add product', does: 'Add a product to a division. Its models hold the specifications in Product spec, and its type sets what its orders ask for.', who: 'admin',
    page: 'structure', group: 'Products and models' },
  'pst.addInitiative': { label: 'Add initiative', does: 'Add an initiative: a body of work in a division, with a planned window. Its objectives and milestones go under it.', who: 'admin',
    page: 'structure', group: 'Initiatives, objectives and milestones' },
  'pst.addObjective': { label: 'Add objective', does: 'Add an objective to the portfolio: its statement, division, initiative, quarter and owners. It’s run in Execution or Sales.', who: 'admin',
    find: 'new objective, create an objective', page: 'structure', group: 'Grouped objectives' },
  'pst.prodFold': { label: 'Collapse or expand all', does: 'Fold every product to its own row, or open them all to show their models.', page: 'structure', group: 'Products and models' },
  'pst.initFold': { label: 'Collapse or expand all', does: 'Fold every initiative to its own row, or open them all to show their objectives and milestones.', page: 'structure', group: 'Initiatives, objectives and milestones' },

  /* a row */
  'pst.lineage': { act: 'Click to see its lineage', label: 'A name', does: 'See its lineage: what it sits under and what’s under it, a level at a time, with its scores.', find: 'lineage, parent, where it belongs, trace',
    page: 'structure', group: 'A row' },
  'pst.toggle': { label: 'Expand or collapse', does: 'Show or hide what’s under this row: a product’s models, an initiative’s objectives and milestones.', page: 'structure', group: 'A row' },
  'pst.menu': { label: 'More actions', does: 'What you can do with this row: edit it, add under it, pause it, link it, open it in its app, show its lineage or delete it.',
    page: 'structure', group: 'A row' },
  'pst.openApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run: Execution for an R&D division, Sales for a business one.', page: 'structure', group: 'Grouped objectives' },
  'pst.edit': { label: 'Edit', does: 'Change this objective: its statement, quarter, planned window, owners and what it belongs to.', who: 'admin', page: 'structure', group: 'Grouped objectives' },
  'pst.del': { label: 'Delete', does: 'Delete this objective, after saying what happens to what’s under it. Its work in Execution or Sales goes with it.', who: 'admin',
    page: 'structure', group: 'Grouped objectives' },

  /* a row's menu */
  'pst.miEdit': { label: 'Edit', does: 'Open it in the editor: its name, dates, owners, status and what it belongs to.', who: 'admin' },
  'pst.miAddUnder': { label: 'Add objective under this one', does: 'Add an objective that sits under this one and can count toward one of its key results.', who: 'admin' },
  'pst.miChangeLink': { label: 'Change link…', does: 'Change how this objective counts toward the one above: through one of its key results directly, or through its KPIs.', who: 'admin' },
  'pst.miLinkAbove': { label: 'Link to the objective above…', does: 'Make this objective count toward a key result of the one it sits under, directly or through its KPIs.', who: 'admin' },
  'pst.miUnlink': { label: 'Unlink from the key results above', does: 'Stop this objective counting toward the key results above it. It still sits under that objective.', who: 'admin' },
  'pst.miToTop': { label: 'Move to the top level', does: 'Take this objective out from under the one above, so it stands on its own in its initiative.', who: 'admin' },
  'pst.miPutUnder': { label: 'Put it under another objective…', does: 'Pick the objective this one sits under, so it can count toward that objective’s key results.', who: 'admin' },
  'pst.miAddInit': { label: 'Add initiative', does: 'Add an initiative in this division, with its planned window.', who: 'admin' },
  'pst.miAddInitUnder': { label: 'Add initiative under this one', does: 'Add an initiative that sits under this one, in its division. This one’s dates and objective score take in its work.', who: 'admin' },
  'pst.miAddProduct': { label: 'Add product', does: 'Add a product to this division.', who: 'admin' },
  'pst.miAddModel': { label: 'Add model', does: 'Add a model of this product. Its specifications are set in Product spec.', who: 'admin' },
  'pst.miAddObj': { label: 'Add objective', does: 'Add an objective to this initiative: its statement, quarter and owners.', who: 'admin' },
  'pst.miAddMs': { label: 'Add milestone', does: 'Add a milestone to this initiative, with its planned date.', who: 'admin' },
  'pst.miResume': { label: 'Resume', does: 'Pick this up again: its schedule runs and it counts in its scores as before.', who: 'admin' },
  'pst.miPause': { label: 'Pause', does: 'Stop the clock on this for now, with a reason. A paused milestone doesn’t slip and drops out of the alerts until it resumes.', who: 'admin' },
  'pst.miDeprioritize': { label: 'Deprioritize', does: 'Keep this for reference but stop working toward it, with a reason. It drops out of the schedule and the alerts.', who: 'admin' },
  'pst.miAchieved': { label: 'Mark achieved', does: 'Record that this milestone was reached, today. Reopen it if that was too soon.', who: 'admin' },
  'pst.miReopen': { label: 'Reopen milestone', does: 'Take back its achieved date, so it’s open and scheduled again.', who: 'admin' },
  'pst.miOpenApp': { label: 'Open in Execution or Sales', does: 'Open this objective where it’s run: Execution for an R&D division, Sales for a business one.' },
  'pst.miOpenSpec': { label: 'Open in Product spec', does: 'Open this model in Product spec, with its specifications and the KPIs that roll up to them.' },
  'pst.miCommit': { label: 'Commit as a real goal…', does: 'Commit this tentative goal, with the reason. It then counts in every score and slip alert.', who: 'admin' },
  'pst.miDrop': { label: 'Drop…', does: 'Drop this tentative goal from the plan, with the reason. It stays on record and can be reopened.', who: 'admin' },
  'pst.miReopenTent': { label: 'Reopen as tentative…', does: 'Bring a dropped goal back as tentative, with the reason.', who: 'admin' },
  'pst.miMakeTent': { label: 'Make tentative…', does: 'Mark this as tentative: it rests on a decision outside the plan, so it counts toward no score until committed.', who: 'admin' },
  'pst.miLineage': { label: 'Show lineage', does: 'See what it sits under and what’s under it, a level at a time.' },
  'pst.miDelete': { label: 'Delete', does: 'Delete it, after saying what happens to what’s under it.', who: 'admin' },

  /* the custom grouping: a group's Add buttons */
  'pst.grpAddObj': { label: 'Add objective', does: 'Add an objective to this group, with the group’s division, initiative or quarter already set.', who: 'admin' },
  'pst.grpAddInit': { label: 'Add initiative', does: 'Add an initiative to this group’s division.', who: 'admin' },
  'pst.grpAddModel': { label: 'Add model', does: 'Add a model to this group’s product.', who: 'admin' },
  'pst.grpAddMs': { label: 'Add milestone', does: 'Add a milestone to this group’s initiative.', who: 'admin' }
});

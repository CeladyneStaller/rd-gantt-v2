/* mods/scomp: the words of a model's components in Product spec, and the component sheet (CONTRACT.md §10; help's
   patch 2). */
HELP.words({
  'scomp.sectionToggle': { label: 'Components', does: 'Fold or open the model’s components. The number is how many it has.', page: 'models', group: 'Components' },
  'scomp.add': { label: 'Add component', does: 'Add a component of the model, such as an MEA or a bipolar plate, with its type, status and owner.', who: 'edit',
    find: 'new component, add a part', page: 'models', group: 'Components' },
  'scomp.edit': { act: 'Click to open', label: 'A component', does: 'Open it: its name, type, status, owner and its specifications.', who: 'edit', page: 'models', group: 'Components' },
  'scomp.addSpec': { label: 'Add specification', does: 'Add a specification this component has to meet, with its target.', who: 'edit', page: 'models', group: 'Components' },
  'scomp.link': { label: 'Link a metric', does: 'Measure this component with a metric kept elsewhere, with its own target here.', who: 'edit', page: 'models', group: 'Components' },
  'scomp.menu': { label: 'More actions', does: 'Edit it, add a specification, link a metric, move it up or down, or delete it.', who: 'edit', page: 'models', group: 'Components' },
  'scomp.up': { label: 'Move up', does: 'Move this component one place up the list.', who: 'edit', off: 'It’s already at the top.', find: 'reorder, order of components' },
  'scomp.down': { label: 'Move down', does: 'Move this component one place down the list.', who: 'edit', off: 'It’s already at the bottom.' },
  'scomp.del': { label: 'Delete component', does: 'Delete this component and its specifications, after you confirm.', who: 'edit' },
  'scomp.notes': { label: 'Notes', does: 'Show or hide this component’s notes.', page: 'models', group: 'Components' },
  'scomp.sheetAddSpec': { label: 'Add specification', does: 'Add a specification this component has to meet.', who: 'edit' },
  'scomp.sheetLink': { label: 'Link a metric', does: 'Measure this component with a metric kept elsewhere.', who: 'edit' },
  'scomp.save': { label: 'Save component', does: 'Save the component: its name, type, status, owner and notes.', who: 'edit', off: 'This component was deleted, so there is nothing to save.' }
});

/* mods/ssub: the words of a model's sub-products, the product's KPIs, component owners and cross-product dependencies in
   Product spec, and the Add a sub-product sheet (CONTRACT.md §10; help's patch 2). */
HELP.words({
  /* sub-products */
  'ssub.sectionToggle': { label: 'Sub-products', does: 'Fold or open the models this one contains. The number is how many.', page: 'models', group: 'Sub-products' },
  'ssub.add': { label: 'Add sub-product', does: 'Put another model inside this one, such as a stack inside a system. Its specifications come with it, to set your own targets on.', who: 'edit',
    page: 'models', group: 'Sub-products' },
  'ssub.edit': { act: 'Click to open', label: 'A sub-product', does: 'Open it: its name and notes.', who: 'edit', page: 'models', group: 'Sub-products' },
  'ssub.menu': { label: 'More actions', does: 'Edit the sub-product, or take it out of this model.', who: 'edit', page: 'models', group: 'Sub-products' },
  'ssub.remove': { label: 'Remove sub-product', does: 'Take this sub-product out of the model, after you confirm. The model it is stays as it was.', who: 'edit' },
  'ssub.yourTarget': { label: 'Your target', does: 'Set your own target for this specification of the sub-product, instead of the one it carries.', who: 'edit', page: 'models', group: 'Sub-products' },
  'ssub.setTarget': { label: 'Set target', does: 'Keep the target typed here for this model.', who: 'edit' },
  'ssub.clearOverride': { label: 'Clear override', does: 'Go back to the sub-product’s own target.', who: 'edit' },
  'ssub.notes': { label: 'Notes', does: 'Show or hide this sub-product’s notes.', page: 'models', group: 'Sub-products' },

  /* product KPIs */
  'ssub.prodToggle': { label: 'Product KPIs', does: 'Fold or open the product’s KPIs, which every model of it shares.', page: 'models', group: 'Product KPIs' },
  'ssub.prodAddFrom': { label: 'Add from objectives…', does: 'Make product KPIs from objective KPIs in Execution, each reading its objective KPI’s value.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.prodAdd': { label: 'Add product KPI', does: 'Add a KPI to the product, with its target, direction and how it’s judged.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.prodReadAll': { label: 'Read all', does: 'Have each suggested product KPI read the objective KPI with its name and unit.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.prodRead': { label: 'Read it', does: 'Have this product KPI read the objective KPI suggested: same name and unit.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.pkOpen': { act: 'Click to open', label: 'A product KPI', does: 'Open it: its name, target, direction and how it’s judged.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.post': { label: 'Post', does: 'Post the reading typed beside it.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.met': { label: 'Met', does: 'Record that this pass-or-fail KPI is met.', who: 'edit' },
  'ssub.notMet': { label: 'Not met', does: 'Record that this pass-or-fail KPI is not met.', who: 'edit' },
  'ssub.pkMenu': { label: 'More actions', does: 'Edit it, unlink it, choose what it reads, or delete it.', who: 'edit', page: 'models', group: 'Product KPIs' },
  'ssub.pkEdit': { label: 'Edit product KPI', does: 'Change its name, target, direction and how it’s judged.', who: 'edit' },
  'ssub.unlink': { label: 'Unlink', does: 'Stop it reading the linked KPI. The KPI itself stays where it’s kept.', who: 'edit' },
  'ssub.pkSource': { label: 'Read from objective KPIs…', does: 'Have this product KPI read the value of KPIs in Execution’s objectives, the newest reading first.', who: 'edit' },
  'ssub.pkDel': { label: 'Delete product KPI', does: 'Delete this product KPI and its readings, after you confirm.', who: 'edit' },

  /* owners and dependencies */
  'ssub.owToggle': { label: 'Component owners', does: 'Fold or open who owns each component, product by product.', page: 'models', group: 'Sub-products' },
  'ssub.owProduct': { label: 'A product', does: 'Fold or open this product’s component owners.', page: 'models', group: 'Sub-products' },
  'ssub.owModel': { label: 'A model', does: 'Fold or open this model’s component owners.', page: 'models', group: 'Sub-products' },
  'ssub.depToggle': { label: 'Cross-product dependencies', does: 'Fold or open the models that contain this one, or that it contains, across products.', page: 'models', group: 'Sub-products' },

  /* Add a sub-product */
  'ssub.pickProduct': { label: 'A product', does: 'Pick the product of the model to put inside this one.', who: 'edit' },
  'ssub.pickModel': { label: 'A model', does: 'Pick the model to put inside this one.', who: 'edit' },
  'ssub.addOk': { label: 'Add sub-product', does: 'Put the model picked inside this one.', who: 'edit', off: 'Pick a model first.' }
});

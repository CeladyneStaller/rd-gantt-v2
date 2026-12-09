/* apps/spec: the words of the Product spec shell's buttons, its page, guide, capabilities and its practice copy's
   exercises (CONTRACT.md §10; help's patch 2). Models are added in Planning; here they get their specifications. */
HELP.words({
  /* around the page */
  'spec.home': { label: 'Back to all apps', does: 'Open the Celadyne Hub, where every app and your sign-in live.' },
  'spec.nav.mine': { label: 'My Projects', does: 'Everything you own or work on, across every division of both apps, in one tree.' },
  'spec.nav.plan': { label: 'Planning', does: 'The portfolio: initiatives, objectives, milestones and the Gantt. Products and models are added there.' },
  'spec.nav.exec': { label: 'Execution', does: 'R&D objectives, run day to day: key results, stage-gates, kanban, RAID log and experiments.' },
  'spec.nav.sales': { label: 'Sales', does: 'Business objectives, run the same way as R&D ones, with the orders they take.' },
  'spec.nav.orders': { label: 'Orders', does: 'Every customer order in one place: by product type, ordered and shipped, and what needs attention.' },
  'spec.nav.here': { label: 'Product spec', does: 'You’re here: products and models, their specifications and the KPIs that roll up to them.' },
  'spec.prodToggle': { label: 'Expand or collapse', does: 'Show or hide this product’s models in the sidebar.', page: 'models', group: 'Sidebar' },
  'spec.prodPick': { act: 'Click to open its first model', label: 'A product', does: 'Open this product’s first model.', page: 'models', group: 'Sidebar' },
  'spec.modelPick': { act: 'Click to open its specification', label: 'A model', does: 'Open this model’s specification. The number is its conformance: how well it meets its specifications.', page: 'models', group: 'Sidebar' },
  'spec.save': { label: 'Save', does: 'Save now. Changes already save on their own a moment after you make them; this just doesn’t wait.', who: 'edit', page: 'models', group: 'Around the page' },
  'spec.settings': { label: 'Settings', does: 'Light or dark theme, the broker token, export and import of the specifications, and links that open a model.', page: 'models', group: 'Around the page' },
  'spec.editDetails': { label: 'Edit spec details', does: 'The model’s application, its maturity and notes, shown at the top of its specification.', who: 'edit', page: 'models', group: 'The model' },
  'spec.emptyAct': { label: 'Open settings', does: 'Do what the message says, such as adding the broker token in Settings.' },
  'spec.openPlanning': { label: 'Open Planning', does: 'Open Planning, where products and their models are added. They show here once they’re there.' },

  /* Settings */
  'spec.set.saveToken': { label: 'Save token', does: 'Keep the broker token in this browser only, so Product spec can load and save. It never goes in a file or a link.' },
  'spec.set.reload': { label: 'Load from the broker', does: 'Load the portfolio and the specifications again from the broker, now.' },
  'spec.set.theme': { label: 'Theme', does: 'Light, dark, or the system’s. Saved in this browser and shared across the R&D suite.' },
  'spec.set.exportJson': { label: 'Export JSON', does: 'The division’s specifications as JSON, to copy and keep.' },
  'spec.set.importJson': { label: 'Import JSON', does: 'Replace the division’s specifications with JSON you paste, after a check.', who: 'edit' },
  'spec.link.open': { label: 'Open with these parameters', does: 'Open Product spec as the link says: its division, product and model.' },
  'spec.link.copy': { label: 'Copy link', does: 'Copy a link that opens Product spec at this model.' },
  'spec.set.poll': { label: 'Check for changes now', does: 'Sample only: look for a teammate’s saved changes now, not at the next check.' },
  'spec.set.conflict': { label: 'Simulate a save conflict', does: 'Sample only: the next save meets a teammate’s change, to see what Product spec does then.' },
  'spec.set.slowLoad': { label: 'Load other divisions slowly', does: 'Sample only: other divisions’ specifications arrive late, to see sub-products load.' },
  'spec.set.reset': { label: 'Restore the sample data', does: 'Sample only: put the sample specifications back as they were. Every change made here is discarded.' },

  /* the model's details, export and import */
  'spec.maturity': { label: 'Maturity', does: 'Pick a maturity for the model, such as Concept or Production, or type your own.', who: 'edit' },
  'spec.saveDetails': { label: 'Save spec details', does: 'Save the model’s application, maturity and notes.', who: 'edit' },
  'spec.copyJson': { label: 'Copy JSON', does: 'Copy the specifications as JSON to the clipboard.' },
  'spec.importCurrent': { label: 'Start from the current document', does: 'Fill the box with the specifications as they are now, to change and import back.', who: 'edit' },
  'spec.importRun': { label: 'Import', does: 'Replace the division’s specifications with the JSON above, once it checks out.', who: 'edit' },
  'spec.dlgOk': { label: 'Confirm', does: 'Go ahead with what the message above describes.' }
});

/* ------------------------------------------------------------------ This page */
HELP.page('models', {
  title: 'Products and models',
  intro: 'A model’s specification: what it has to meet, as specifications with their KPIs and sub-specifications; its components with their own specifications; the sub-products it contains; and its product’s KPIs. Conformance at the top is how well the model meets its specifications. Pick a model in the sidebar; models are added in Planning.',
  guides: ['spec-add'],
  groups: ['Specifications', 'A specification', 'A metric', 'Components', 'Sub-products', 'Product KPIs', 'The model', 'Sidebar', 'Around the page']
});

/* ------------------------------------------------------------------ the guide */
HELP.guide('spec-add', {
  title: 'Add a specification to a model', apps: ['spec'], mins: 2,
  steps: [
    { say: 'Pick the model in the sidebar, then click Add specification.', key: 'sspec.add', done: 'open:sspec.spec' },
    { say: 'Write what the model has to meet, pick how it’s tracked (its KPIs, a %, or sub-specifications), then save. Add its KPIs from its row after.', key: 'sspec.save', done: 'saved:sspec.spec' }
  ]
});

/* ------------------------------------------------------------------ what Product spec can do, by area */
HELP.caps('Specifications', [
  { text: 'Set what a model has to meet, as specifications tracked by KPIs, a % or sub-specifications', where: 'Add specification', who: 'edit', since: '2026-11-03', key: 'sspec.add' },
  { text: 'See how well a model meets its specifications, as one conformance score', where: 'The model’s head', who: 'all', since: '2026-11-03', key: 'spec.modelPick' },
  { text: 'Post a reading on a specification’s KPI', where: 'A metric › Post', who: 'edit', since: '2026-11-03', key: 'sspec.post' },
  { text: 'Link a metric from elsewhere, with its own target here', where: 'Link metric', who: 'edit', since: '2026-11-03', key: 'sspec.linkMetric' },
  { text: 'Have a specification’s KPI read an objective’s KPI in Execution', where: 'A metric’s menu › Read from objective KPIs…', who: 'edit', since: '2026-12-08', key: 'sspec.metricMenu' }
]);
HELP.caps('Components and sub-products', [
  { text: 'List a model’s components, each with its own specifications and owner', where: 'Components › Add component', who: 'edit', since: '2026-11-03', key: 'scomp.add' },
  { text: 'Put one model inside another as a sub-product, with your own targets for it', where: 'Sub-products › Add sub-product', who: 'edit', since: '2026-11-03', key: 'ssub.add' },
  { text: 'See cross-product dependencies and component owners', where: 'Component owners · Cross-product dependencies', who: 'all', since: '2026-11-03', key: 'ssub.owToggle' }
]);
HELP.caps('Product KPIs', [
  { text: 'Keep a product’s KPIs, and make them from objective KPIs in Execution', where: 'Product KPIs › Add from objectives…', who: 'edit', since: '2026-12-08', key: 'ssub.prodAddFrom' },
  { text: 'Read an objective KPI that has the same name and unit', where: 'Product KPIs › Read it', who: 'edit', since: '2026-12-08', key: 'ssub.prodToggle' }
]);
HELP.caps('Sharing and finding', [
  { text: 'Export or import a division’s specifications as JSON', where: 'Settings › Export JSON', who: 'edit', since: '2026-11-03', key: 'spec.settings' },
  { text: 'See what any button does, with step-by-step guides and what’s new', where: 'Help', who: 'all', since: '2026-12-08', key: 'help.open' }
]);

/* ------------------------------------------------------------------ the practice copy's exercises. A model is added in
   Planning, so this one adds a specification to one; a component moves in place, so that one ticks on the move saved
   after pressing Move up. */
HELP.exercise('s-spec', { text: 'Add a specification to a model.', key: 'sspec.add', done: 'saved:sspec.spec', apps: ['spec'] });
HELP.exercise('s-value', { text: 'Change a spec value: set the Tera 25-30-R5’s Decay at 2 A/cm² target to 4 µV/h.', key: 'sspec.metricOpen@KPI-EL-1-1-3-1',
  done: 'saved:sspec.metric@KPI-EL-1-1-3-1', apps: ['spec'] });
HELP.exercise('s-reorder', { text: 'Reorder the Tera 25-30-R5’s components: move Bipolar plate up.', key: 'scomp.up@SG-EL-1-1-3', open: 'scomp.menu@SG-EL-1-1-3',
  done: 'saved', apps: ['spec'] });

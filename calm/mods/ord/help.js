/* mods/ord: the words of customer orders: the Orders tab, an order’s sheets, tracking rules, order processes and Settings’ order parts (CONTRACT.md §10). */
HELP.words({
  /* the Orders tab */
  'ord.add': { label: 'Add order', does: 'Add a customer order this objective takes: its lines, requirements, ship date and who delivers it. Sales adds orders; Execution answers and ships them.', who: 'edit',
    find: 'new order, add a customer order, record a po', page: 'orders', group: 'The list' },
  'ord.filter': { label: 'Open, Waiting on us, All', does: 'Show the open orders, only those waiting on technical, or every order this objective delivers.', page: 'orders', group: 'The list',
    sales: { does: 'Show the open orders, only those waiting on Sales, or every order this objective takes.' } },
  'ord.kind': { label: 'A product type', does: 'Show only the orders for this kind of product: membrane, CCM, unitized CCM or MEA, stack or system.', page: 'orders', group: 'The list' },
  'ord.open': { act: 'Click to open', label: 'An order', does: 'Open the order: its lines, requirements, steps and their dates, files and history, and what it’s waiting on.', page: 'orders', group: 'The list' },
  'ord.rule': { label: 'Set a rule', does: 'Say how this objective’s orders are tracked here: when tracking starts, which gates each order gets, which gate carries the requirements, and where its tile sits.', who: 'owner', find: 'how orders are tracked, tracking rule, gates for orders', page: 'orders', group: 'Tracking', sales: { page: [] } },
  'ord.seeRule': { label: 'See the rule', does: 'Read how this objective’s orders are tracked. Its owners and its division’s lead can change it.', page: 'orders', group: 'Tracking', sales: { page: [] } },
  'ord.align': { label: 'Review', does: 'List the open orders not tracked as the rule now says, each with what bringing it in line would do, and move the ones you tick.', who: 'owner', page: 'orders', group: 'Tracking', sales: { page: [] } },
  'ord.pickClear': { label: 'Clear', does: 'Untick every order.', who: 'owner', page: 'orders', group: 'Orders in a key result' },
  'ord.useInKr': { label: 'Use in a key result', does: 'Make the ticked orders count in a key result: as milestone steps, one per order, or as a KPI on just these orders.', who: 'owner', find: 'key result from orders, milestones from orders', page: 'orders', group: 'Orders in a key result' },

  /* orders a key result reads (Key results tab) */
  'ord.ivOpen': { act: 'Click to open its order', label: 'An order', does: 'Open this order: what it’s worth to the key result, and how far it has got.', page: 'krs', group: 'A key result', where: 'In a key result that reads orders: open its row.' },
  'ord.trOpen': { act: 'Click to open its order', label: 'An order', does: 'Open this order, to see where it is in its steps and what it’s waiting on.', page: 'krs', group: 'A key result', where: 'In a key result that reads orders: open its row.' },
  'ord.rqOpen': { act: 'Click to open its order', label: 'An order', does: 'Open this order, to see each requirement and whether it was met.', page: 'krs', group: 'A key result', where: 'In a key result that reads orders: open its row.' },

  /* an order */
  'ord.answer': { label: 'Answer', does: 'Answer Sales: agree, agree with deviations, or push back, with the ship date you commit to. Each requirement is checked against Product spec first.', who: 'edit', find: 'technical agreement, answer an order, agree to an order, push back on an order', page: 'orders', group: 'An order',
    mine: { page: [] }, sales: { page: [] }, orders: { page: [] }, where: 'In an order waiting on technical: open it from the list.' },
  'ord.reviewApprove': { label: 'Review and approve', does: 'Review technical’s answer to this order, then approve it or send it back.', who: 'edit' },
  'ord.customerAccepted': { label: 'Customer accepted', does: 'Record that the customer accepted the deviations technical asked for, with their email or a link.', who: 'edit' },
  'ord.customerDeclined': { label: 'Customer declined', does: 'Record that the customer declined the deviations: the order goes back to technical.', who: 'edit' },
  'ord.confirmWorkStopped': { label: 'Confirm work stopped', does: 'Confirm that work on this cancelled order has stopped. Its gates and tile close.', who: 'edit' },
  'ord.xGo': { label: 'Open the objective', does: 'Open the objective this order is for, in its own app: the Sales objective that takes it, or the Execution objective that delivers it.' },
  'ord.stepAct': { label: 'A step’s action', does: 'Do what this step of the order needs next, such as marking it done or recording a shipment.', who: 'edit' },
  'ord.updGo': { label: 'Technical update', does: 'Record building, testing and shipping for the order’s lines: how each was made, and when it’s expected.', who: 'edit' },
  'ord.reportOpen': { label: 'A step’s report', does: 'Open the report attached when this step was marked done. Opens in a new tab.' },
  'ord.saveDate': { label: 'Save date', does: 'Save the date this step is now expected. The order’s gates and tile follow.', who: 'edit' },
  'ord.backPlanned': { label: 'Back to planned', does: 'Drop the expected date: the step goes back to its planned date.', who: 'edit' },
  'ord.file': { label: 'A file', does: 'Open this file link. Opens in a new tab.' },
  'ord.acceptFile': { label: 'The acceptance', does: 'Open the customer’s acceptance attached to the delivery. Opens in a new tab.' },
  'ord.recordInvoice': { label: 'Record invoice', does: 'Record that this payment milestone was invoiced, with the date and the number.', who: 'edit' },
  'ord.recordPayment': { label: 'Record payment', does: 'Record that this payment milestone was paid, with the date.', who: 'edit' },
  'ord.leaveOut': { label: 'Leave out', does: 'Stop this key result reading this order. The rest of its orders still count.', who: 'owner' },
  'ord.readAgain': { label: 'Read again', does: 'Let this key result read this order again.', who: 'owner' },
  'ord.useKeyResult': { label: 'Use in a key result', does: 'Make this order count in a key result, as a milestone step or a KPI.', who: 'owner' },
  'ord.fileRemove': { label: 'Remove', does: 'Take this file link off the order.', who: 'edit' },
  'ord.addFile': { label: 'Add file', does: 'Attach a link to a file: the name you typed and its address.', who: 'edit' },
  'ord.changeOrder': { label: 'Change order', does: 'Change the order’s lines, requirements or dates. Technical answers the change again.', who: 'edit' },
  'ord.correctOrder': { label: 'Correct order', does: 'Correct a completed order’s record, such as a shipment or a payment, with why. The correction goes in the order’s history and in Settings › Corrections.', who: 'admin' },
  'ord.openOtherGo': { label: 'Open in the other app', does: 'Open this order where its other side works on it: Sales or Execution.' },
  'ord.orderAgain': { label: 'Order again', does: 'Start a new order with this one’s lines and requirements filled in.', who: 'edit' },
  'ord.cancelOrder': { label: 'Cancel order', does: 'Cancel the order, with why. Technical confirms work has stopped.', who: 'edit' },
  'ord.deleteOrder': { label: 'Delete order', does: 'Delete the order for good. You’re asked first, with what goes.', who: 'admin' },

  /* adding or changing an order */
  'ord.whatSOrdered': { label: 'What’s ordered', does: 'Pick the kind of product the order is for: membrane, CCM, unitized CCM or MEA, a stack or a system, or a custom item.' },
  'ord.build': { label: 'Build', does: 'How the product is built: pick the build that fits.' },
  'ord.fieldPick': { label: 'A choice', does: 'Pick this value for the product’s field.' },
  'ord.attachFileLink': { label: 'Attach a file link', does: 'Attach a link to a file, such as the customer’s PO: the name you typed and its address.' },
  'ord.lDel': { label: 'Remove line', does: 'Take this line off the order.' },
  'ord.addProduct': { label: 'Add product', does: 'Add a line for one of the products: its model, quantity and price.' },
  'ord.addCustomItem': { label: 'Add custom item', does: 'Add a line for something that isn’t a catalogue product, with its own description and price.' },
  'ord.howFirmIsDate': { label: 'How firm is the date', does: 'Whether the ship date is firm, a target, or an estimate. Tracking treats a firm date as a deadline.' },
  'ord.addRequirement': { label: 'Add requirement', does: 'Add a requirement the order has to meet: a KPI, a dimension, a test or a document.' },
  'ord.xAdd': { label: 'A kind of requirement', does: 'Add a requirement of this kind.' },
  'ord.qToggle': { label: 'Expand or collapse', does: 'Open or fold this requirement’s details.' },
  'ord.qDel': { label: 'Remove requirement', does: 'Take this requirement off the order.' },
  'ord.applies': { label: 'Applies to', does: 'Which lines of the order this requirement applies to.' },
  'ord.targetType': { label: 'Target type', does: 'A value to reach, a statistic of a sample, or pass or fail.' },
  'ord.direction': { label: 'Direction', does: 'Whether higher or lower is better, or a range.' },
  'ord.dimensions': { label: 'Dimensions', does: 'The shape of the part: one size, or length and width.' },
  'ord.specifyAs': { label: 'Specify as', does: 'Give the size as a value with a tolerance, or as a minimum and a maximum.' },
  'ord.per': { label: 'Per', does: 'Whether the count is per unit, per line or per order.' },
  'ord.checked': { label: 'Checked on', does: 'When the requirement is checked: on each unit, on a sample, or on the order.' },
  'ord.splitIntoMilestones': { label: 'Split into milestones', does: 'Invoice the order in parts, each a share of the total with its own trigger.' },
  'ord.oneInvoiceInstead': { label: 'One invoice instead', does: 'Invoice the whole order at once.' },
  'ord.mRemove': { label: 'Remove milestone', does: 'Take this payment milestone off. The others share its part.' },
  'ord.addMilestone': { label: 'Add a milestone', does: 'Add a payment milestone: its share of the total and what triggers its invoice.' },
  'ord.addShipment': { label: 'Add a shipment', does: 'Add a shipment to the corrected record: what shipped, when and how.', who: 'admin' },
  'ord.fixShipRemove': { label: 'Remove', does: 'Take this shipment off the corrected record.', who: 'admin' },
  'ord.addPayment': { label: 'Add a payment', does: 'Add a payment to the corrected record.', who: 'admin' },
  'ord.fixPayRemove': { label: 'Remove', does: 'Take this payment off the corrected record.', who: 'admin' },
  'ord.addSave': { label: 'Save order', does: 'Save the order. Technical is asked to answer it, and the objective’s tracking rule makes its gates and tile.', who: 'edit',
    /* the Orders app: an order may be for no objective yet (November 18) */
    orders: { does: 'Save the order. The delivering objective’s owners are asked to answer it (the CTO, the CEO and leads while none delivers it), and each objective it’s for makes its gates and tile by its tracking rule.' } },

  /* answering and approving */
  'ord.answerPick': { label: 'Answer', does: 'Agree, agree with deviations, or push back.' },
  'ord.answerSave': { label: 'Record agreement', does: 'Send your answer. Sales sees it at once; an approver the process names is asked next, and the order’s gates and tile are made as the rule says.', who: 'edit', page: 'orders', group: 'An order',
    mine: { page: [] }, sales: { page: [] }, orders: { page: [] }, where: 'In the answer sheet: open an order waiting on technical, then Answer.' },
  'ord.yourAnswer': { label: 'Your answer', does: 'Approve technical’s answer, or send it back with why.' },
  'ord.approveSave': { label: 'Approve', does: 'Record your answer. Sales and technical see it at once.', who: 'edit' },

  /* tracking rules */
  'ord.orderProcess': { label: 'Orders that are', does: 'Which orders the rule is for: the order process they follow.' },
  'ord.start': { label: 'Start', does: 'When tracking an order starts: as soon as it’s added, or once technical agrees.', off: 'Read-only view: open the app without ?readonly to change it.' },
  'ord.gates': { label: 'Gates', does: 'How each order’s gates are laid out in the objective’s Stage-gates.' },
  'ord.inIt': { label: 'In it', does: 'What each order’s workstream holds: a gate per step, or one gate.' },
  'ord.swimlanes': { label: 'Swimlanes', does: 'Which swimlane each order’s tile sits in on the board.' },
  'ord.ruleSave': { label: 'Save rule', does: 'Save how this objective’s orders are tracked. Orders already here keep theirs until you review them.', who: 'owner' },
  'ord.customSave': { label: 'Save', does: 'Save custom tracking for this order.', who: 'owner' },
  'ord.alignSave': { label: 'Move them', does: 'Bring the orders you ticked in line with the rule: their gates and tiles move as listed.', who: 'owner' },

  /* marking a step, shipping and the technical update */
  'ord.recordShipment': { label: 'Record shipment', does: 'Record what shipped, when and how, with any files. The order’s steps and gates follow.', who: 'edit' },
  'ord.conditionArrival': { label: 'Condition on arrival', does: 'How the order arrived: in good condition or damaged.' },
  'ord.shockTiltIndicators': { label: 'Shock and tilt indicators', does: 'Whether the shipment’s shock and tilt indicators were tripped.' },
  'ord.customer': { label: 'The customer', does: 'Whether the customer accepted the delivery or rejected it.' },
  'ord.markSave': { label: 'Mark it', does: 'Mark this step of the order done, with the date and anything it asks for.', who: 'edit' },
  'ord.recordHowTheyWere': { label: 'Record how they were made', does: 'Record this line’s build: base membrane, coatings, decal presses and catalyst tapes, a row per unit.', who: 'edit' },
  'ord.addDecalPress': { label: 'Add a decal press', does: 'Add a decal press to this line’s build record.', who: 'edit' },
  'ord.addAnodeTape': { label: 'Add an anode tape', does: 'Add an anode catalyst tape to this line’s build record.', who: 'edit' },
  'ord.addCathodeTape': { label: 'Add a cathode tape', does: 'Add a cathode catalyst tape to this line’s build record.', who: 'edit' },
  'ord.resetGo': { label: 'Back to worked out', does: 'Drop the value you typed and use the one worked out from the inputs again.', who: 'edit' },
  'ord.rmGo': { label: 'Remove', does: 'Take this row off the build record.', who: 'edit' },
  'ord.useGo': { label: 'Use the new value', does: 'Use the value worked out from the inputs, in place of the one you edited.', who: 'edit' },
  'ord.keepGo': { label: 'Keep mine', does: 'Keep the value you edited.', who: 'edit' },
  'ord.bold': { label: 'Bold', does: 'Make the selected text bold.' },
  'ord.italic': { label: 'Italic', does: 'Make the selected text italic.' },
  'ord.bullets': { label: 'Bulleted list', does: 'Turn the lines into a bulleted list.' },
  'ord.numbers': { label: 'Numbered list', does: 'Turn the lines into a numbered list.' },
  'ord.saveUpdate': { label: 'Save update', does: 'Save the technical update. The production notes are written as you type.', who: 'edit' },

  /* key results from orders */
  'ord.whichKeyResult': { label: 'Which key result', does: 'Count the orders in an existing key result, or a new one.' },
  'ord.usekrAs': { label: 'Read them as', does: 'Milestone steps, one per order, or a KPI on just these orders.' },
  'ord.weight': { label: 'Weight', does: 'Whether each order weighs the same or its share of the orders’ value.' },
  'ord.credit': { label: 'Credit', does: 'Whether an order counts only when done, or partly as it goes.' },
  'ord.usekrSave': { label: 'Save', does: 'Make the orders count in the key result as you chose. It rescores at once.', who: 'owner' },

  /* order processes (Settings) */
  'ord.settingsOpen': { label: 'Order processes', does: 'Open the order processes: the steps an order goes through, the team for each and who approves.' },
  'ord.pPick': { label: 'A process', does: 'Open this order process.' },
  'ord.newProcess': { label: 'New process', does: 'Start a new order process.', who: 'admin' },
  'ord.addStep': { label: 'Add step', does: 'Add a step to the process.', who: 'admin' },
  'ord.stToggle': { label: 'Expand or collapse', does: 'Open or fold this step’s settings.' },
  'ord.team': { label: 'Team', does: 'Which team does this step: Sales or technical.', who: 'admin', off: 'Read-only view: open the app without ?readonly to change it.' },
  'ord.stDel': { label: 'Remove step', does: 'Take this step out of the process.', who: 'admin' },
  'ord.saveProcess': { label: 'Save process', does: 'Save the order process. New orders follow it.', who: 'admin' },
  'ord.deleteProcess': { label: 'Delete process', does: 'Delete this order process. You’re asked first.', who: 'admin' },

  /* PO numbers, serial numbers and corrections (Settings) */
  'ord.poOpen': { label: 'PO numbers', does: 'Choose how orders are numbered.' },
  'ord.renumberCustomer': { label: 'Renumber by customer…', does: 'Renumber the orders so each customer’s count runs on its own. You see the list first.', who: 'admin' },
  'ord.renumDownload': { label: 'Download the list', does: 'Download the old and new numbers as a CSV.' },
  'ord.renumGo': { label: 'Renumber', does: 'Renumber the orders as listed.', who: 'admin', off: 'Tick that you’re sure first.' },
  'ord.nameTheirUnits': { label: 'Name their units…', does: 'Give the units of older orders their serial numbers. You see the list first.', who: 'admin' },
  'ord.snolderDownload': { label: 'Download the list', does: 'Download the units and their new serial numbers as a CSV.' },
  'ord.snolderGo': { label: 'Name them', does: 'Give the listed units their serial numbers.', who: 'admin' },
  'ord.fixesDownload': { label: 'Download the list', does: 'Download every correction made to completed orders as a CSV.' },
  'ord.delGo': { label: 'Delete', does: 'Delete the orders listed, for good.', who: 'admin', off: 'Tick that you’re sure first.' },
  'ord.delKeep': { label: 'Keep them', does: 'Close this and keep the orders.' },

  /* My Projects: what needs you */
  'ord.nGo': { label: 'Do it', does: 'Open the order at the step that needs you.', page: ['mine', 'owned', 'team'], group: 'A row' }
});

/* ------------------------------------------------------------------ Record a shipment (help's patch 2): in the Orders
   app's Ordered and shipped, and in Execution's Orders tab (an `exec` line) */
HELP.guide('ship', {
  title: 'Record a shipment', apps: ['orders', 'exec'], mins: 2,
  steps: [
    { say: 'Open Ordered and shipped.', key: 'orders.nav.table', done: 'tab:table' },
    { say: 'Open the actions (…) of an order whose next step is shipping, and click Record shipment.', key: 'orders.rowMenu', done: 'open:ord.ship' },
    { say: 'Enter what shipped and when, with the carrier and tracking number, then Record shipment. A part shipment leaves the rest to ship.', key: 'ord.recordShipment', done: 'saved:ord.ship' }
  ],
  exec: { steps: [
    { say: 'Open the Orders tab.', key: 'exec.tab.orders', done: 'tab:orders' },
    { say: 'Open an order whose next step is shipping.', key: 'ord.open', done: 'open:ord.order' },
    { say: 'On its Shipped step, click Record shipment.', key: 'ord.stepAct', done: 'open:ord.ship' },
    { say: 'Enter what shipped and when, with the carrier and tracking number, then Record shipment. A part shipment leaves the rest to ship.', key: 'ord.recordShipment', done: 'saved:ord.ship' }
  ] }
});

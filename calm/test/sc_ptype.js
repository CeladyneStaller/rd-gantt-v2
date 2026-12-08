/* Product types by model (December 7) in the apps, clicking the real controls. A product has one type, or its type
   varies by model and each model carries one.
   Planning: Structure's Type column; Edit product's Varies by model, its models and their types, what switching
   from one type does (its models start as that type, the order lines that read it from the product store it, and
   Planning saves the Orders document for that), switching back (the models keep their types, unused) and again;
   Edit model's Type (set under a product that varies by model, shown from a one-type product, never overriding it).
   Sales: Add order's cards list a product that varies by model under its models' types, with only its models of the
   card's type and those with no type yet; Any CCM model takes the card's type, a model sets it (and line 1's card),
   a later line's own type picker; another card drops a model of another type; the PO number's type code; the
   site-acceptance rule follows the line's type; Change order keeps the type a line was placed as until its model is
   picked again. Orders: a type page names the models of a product that varies by model, Add a CCM order, Order
   again takes a model's type now, and the import reads a model's type.

     node test/sc_ptype.js out/Plan-A.dc.html     (Sales-A.dc.html, Orders-A.dc.html likewise)
*/
const { Sim, done, textOf } = require('./dc');
const FILE = process.argv[2] || 'out/Plan-A.dc.html';
let s = new Sim(FILE);
const APP = s.c.APP;
const ED = { within: 'Editor' };
const fresh = (viewer) => { s = new Sim(FILE); if (viewer) { s.c.setViewer(viewer); s.c.setState({ toasts: [] }); s.render(); } return s; };
const P = () => s.c.D.portfolio;
const prod = (id) => P().products.find((p) => p.id === id);
const model = (id) => P().models.find((m) => m.id === id);
const doc = () => s.c.D.orders;
const ord = (id) => doc().orders[id];
const byNo = (no) => Object.values(doc().orders).find((o) => o.no === no);
const toasts = () => (s.c.state.toasts || []).map((t) => t.text);
const lastToast = () => toasts().slice(-1)[0] || '';
const HP = 'PRD-FC-1', TS = 'PRD-EL-1', TY = 'PRD-EL-2', M12 = 'MDL-FC-1-1', MCCM = 'MDL-FC-1-2', MMEA = 'MDL-FC-1-3';
/* the catalog typed as on November 13: HP membrane a membrane, Tera stack a stack, Tera system a system */
const typed = () => {
  prod(HP).kind = 'membrane'; prod(TS).kind = 'stack'; prod(TY).kind = 'system';
  s.c.__ordNumbered = null; s.c.bump(); s.render();
};
/* HP membrane's two new models, added in Structure before the switch */
const twoModels = () => P().models.push({ id: MCCM, productId: HP, name: 'HP6-12 CCM', order: 2 }, { id: MMEA, productId: HP, name: 'HP6-12 MEA, 50 cm²', order: 3 });
/* HP membrane after the switch, its models given their types: HP6-12 a membrane, HP6-12 CCM a CCM, the MEA an MEA;
   its two older orders' lines store Membrane */
const byModel = () => {
  typed(); twoModels();
  prod(HP).kind = 'bymodel'; model(M12).kind = 'membrane'; model(MCCM).kind = 'ccm'; model(MMEA).kind = 'mea';
  ['ord-1036', 'ord-1041'].forEach((id) => ord(id).lines.forEach((l) => { l.kind = 'membrane'; }));
  s.c.__ordNumbered = null; s.c.bump(); s.render();
};
const kindsOfLines = () => Object.values(doc().orders).map((o) => o.id + ':' + o.lines.map((l) => l.kind || '-').join(',')).join(' ');

/* ======================================================================================== Planning */
if (APP === 'plan') {
  const go = (tab) => s.click(tab, { tag: 'button', within: 'Views' });
  const rowsP = () => s.vals.pst.h.prods;
  const typeCol = () => rowsP().map((r) => [r.name, r.typeText, r.typeCls]);
  const menu = (name, item) => { s.click('More actions for ' + name); s.click(item); };
  const fld = (key) => s.vals.ped.edit.fields.find((f) => f.key === key);

  s.step('Structure: a Type column; a product’s type, or Varies by model; each model’s own, or its product’s greyed', () => {
    fresh(); go('Structure');
    s.eq('the column, after Division', s.all((el) => el.tag === 'th', { within: '~Products' }).map((e) => textOf(e).replace(/\s+/g, ' ').trim()).slice(0, 4), ['Product or model', 'Division', 'Type', 'Code']);
    s.eq('no types yet', typeCol(), [['HP membrane', 'No type yet', 'sub'], ['HP6-12', 'No type yet', 'sub'], ['Tera stack', 'No type yet', 'sub'], ['Tera 25-30-R5', 'No type yet', 'sub'],
      ['Tera system', 'No type yet', 'sub'], ['Tera 250 kW skid', 'No type yet', 'sub']]);
    byModel(); go('Structure');
    s.eq('HP membrane varies by model, each model its own; Tera stack’s and Tera system’s models have theirs, greyed', typeCol(), [
      ['HP membrane', 'Varies by model', 'tag pst-ty by'], ['HP6-12', 'Membrane', 'tag pst-ty'], ['HP6-12 CCM', 'CCM', 'tag pst-ty'], ['HP6-12 MEA, 50 cm²', 'MEA', 'tag pst-ty'],
      ['Tera stack', 'Stack', 'tag pst-ty'], ['Tera 25-30-R5', 'Stack', 'sub pst-inh'], ['Tera system', 'System', 'tag pst-ty'], ['Tera 250 kW skid', 'System', 'sub pst-inh']]);
    s.eq('their titles say where a type comes from', rowsP().map((r) => r.typeTitle), ['Varies by model: Membrane, CCM and MEA', 'Its own type', 'Its own type', 'Its own type', 'Stack', 'From its product, Tera stack', 'System', 'From its product, Tera system']);
    s.expect('Varies by model');
    model('MDL-EL-1-1').kind = 'mea'; s.c.bump(); s.render();
    s.eq('a one-type product’s model with a type of its own (kept from before) still shows its product’s', typeCol()[5], ['Tera 25-30-R5', 'Stack', 'sub pst-inh']);
    s.clean('structure');
  });

  s.step('Edit product: Varies by model; switching HP membrane from Membrane, before saving', () => {
    fresh(); typed(); twoModels(); s.c.bump(); go('Structure');
    menu('HP membrane', 'Edit');
    const f = () => fld('kind');
    s.eq('the last choice: Varies by model; as a membrane, no list', [f().opts.map((o) => o.label).slice(-2), f().v, f().hasModelTypes, f().hasNote], [['System', 'Varies by model'], 'membrane', false, false]);
    s.type('Product type', 'bymodel', ED);
    s.eq('its models, each starting as Membrane', f().modelTypes.map((x) => [x.name, x.type, x.cls]), [['HP6-12', 'Membrane', 'tag'], ['HP6-12 CCM', 'Membrane', 'tag'], ['HP6-12 MEA, 50 cm²', 'Membrane', 'tag']]);
    s.eq('the hint and what saving does', [f().hint, f().note, f().cls], ['Each model has its own type, set in Edit model. An order line takes its model’s type; with Any model, the type picked on the order.',
      '2 order lines take Membrane from this product today. Saving stores Membrane on each, so those orders stay on the Membrane page. Its models start as Membrane: change the ones that differ, in Edit model.', 'ped-f wide']);
    s.expect('HP6-12 MEA, 50 cm²');
    s.expect('Saving stores Membrane on each');
    s.eq('the list and the note are on the sheet', [s.all('Its models and their types').length, s.all((el) => el.attrs['data-k'] === 'ped-typenote').length], [1, 1]);
    ord('ord-1036').lines[0].kind = 'membrane'; s.c.bump(); s.render();
    s.eq('a line that stores its type already is not counted', f().note, '1 order line takes Membrane from this product today. Saving stores Membrane on it, so its order stays on the Membrane page. Its models start as Membrane: change the ones that differ, in Edit model.');
    s.type('Product type', 'membrane', ED);
    s.eq('back to Membrane: no list, no note', [f().hasModelTypes, f().hasNote], [false, false]);
    s.clean('switch, before saving');
  });

  s.step('Edit product: saving the switch stores the lines’ type and starts the models as Membrane; Planning writes the orders for it', () => {
    fresh(); typed(); twoModels(); s.c.bump(); go('Structure');
    const before = JSON.stringify(doc()), others = JSON.stringify(Object.values(doc().orders).filter((o) => o.lines.every((l) => l.productId !== HP)));
    menu('HP membrane', 'Edit');
    s.type('Product type', 'bymodel', ED);
    s.click('Save product', ED);
    s.eq('saved, and said', [prod(HP).kind, lastToast()], ['bymodel', 'Product saved. Its type varies by model; 2 order lines keep Membrane.']);
    s.eq('its models start as Membrane', [M12, MCCM, MMEA].map((id) => model(id).kind), ['membrane', 'membrane', 'membrane']);
    s.eq('other products’ models are left as they were', P().models.filter((m) => m.productId !== HP).map((m) => m.kind || null), [null, null]);
    s.eq('its order lines store Membrane; the stacks’ lines are untouched', kindsOfLines(), 'ord-1036:membrane ord-1038:- ord-1041:membrane ord-1042:- ord-1043:-');
    s.ok(JSON.stringify(doc()) !== before && JSON.stringify(Object.values(doc().orders).filter((o) => o.lines.every((l) => l.productId !== HP))) === others, 'the Orders document changed, only on its lines');
    s.eq('Structure: varies by model, each model a membrane', typeCol().slice(0, 4).map((r) => r[1]), ['Varies by model', 'Membrane', 'Membrane', 'Membrane']);
    s.clean('switch saved');
  });

  s.step('Edit model: a Type under a product that varies by model; shown from a one-type product, never overriding it', () => {
    fresh(); byModel(); go('Structure');
    menu('HP6-12 CCM', 'Edit');
    const f = () => fld('kind');
    s.eq('Type, after Product', [s.vals.ped.edit.fields.map((x) => x.key), f().label, f().opts.map((o) => o.label), f().v, f().disabled],
      [['name', 'productId', 'kind', 'order'], 'Type', ['No type yet', 'Membrane', 'CCM', 'Unitized CCM', 'MEA', 'Stack', 'System'], 'ccm', false]);
    s.eq('its hint', f().hint, 'Its product’s type varies by model: an order line for this model takes this type, its build spec and its PO number’s type code.');
    s.type('Type', 'uccm', ED);
    s.click('Save model', ED);
    s.eq('saved', [model(MCCM).kind, lastToast()], ['uccm', 'Model saved.']);
    menu('HP6-12 CCM', 'Edit');
    s.type('Type', '', ED);
    s.click('Save model', ED);
    s.eq('no type yet', [model(MCCM).kind, typeCol()[2]], [null, ['HP6-12 CCM', 'No type yet', 'sub']]);
    menu('Tera 25-30-R5', 'Edit');
    s.eq('a one-type product’s model: its product’s, not to be changed', [f().v, f().disabled, f().opts.map((o) => o.label), f().hint],
      ['stack', true, ['Stack'], 'From its product, Tera stack. A model has its own type only when its product’s type varies by model (Edit product).']);
    s.ok(s.all('Type', ED).some((e) => e.tag === 'select' && 'disabled' in e.attrs), 'the select is disabled');
    model('MDL-EL-1-1').kind = 'mea'; s.c.bump(); s.render();
    s.type('Name', 'Tera 25-30-R6', ED);
    s.click('Save model', ED);
    s.eq('saving it leaves its own type as it was, unused', [model('MDL-EL-1-1').name, model('MDL-EL-1-1').kind, typeCol()[5]], ['Tera 25-30-R6', 'mea', ['Tera 25-30-R6', 'Stack', 'sub pst-inh']]);
    menu('Tera 25-30-R6', 'Edit');
    s.type('Product', HP, ED);
    s.eq('moved under HP membrane: its own type, to set', [f().disabled, f().v, f().opts.length], [false, 'mea', 7]);
    s.type('Type', 'stack', ED);
    s.click('Save model', ED);
    s.eq('a stack model of HP membrane now', [model('MDL-EL-1-1').productId, model('MDL-EL-1-1').kind, prod(HP).kind], [HP, 'stack', 'bymodel']);
    menu('HP membrane', 'Add model');
    s.eq('a new model of HP membrane: its type to pick', [f().disabled, f().v], [false, '']);
    s.type('Name', 'HP6-12 UCCM', ED);
    s.type('Type', 'uccm', ED);
    s.click('Add model', ED);
    s.eq('added with its type', P().models.filter((m) => m.name === 'HP6-12 UCCM').map((m) => [m.productId, m.kind]), [[HP, 'uccm']]);
    menu('Tera stack', 'Add model');
    s.type('Name', 'Tera 30', ED);
    s.click('Add model', ED);
    s.ok(!('kind' in P().models.find((m) => m.name === 'Tera 30')), 'a new model of a one-type product stores no type');
    s.clean('edit model');
  });

  s.step('Edit product: back to one type (the models keep theirs, unused), then to Varies by model again (they count again)', () => {
    fresh(); byModel(); go('Structure');
    menu('HP membrane', 'Edit');
    const f = () => fld('kind');
    s.eq('as it is: its models’ own types, no note', [f().modelTypes.map((x) => x.type), f().hasNote], [['Membrane', 'CCM', 'MEA'], false]);
    s.type('Product type', 'ccm', ED);
    s.eq('one type again: they keep theirs, unused', [f().hasModelTypes, f().note], [false, 'Its models keep their types, unused while it has one type. Order lines keep the types they were placed as.']);
    s.click('Save product', ED);
    s.eq('a CCM; its models keep their types; its lines keep Membrane', [prod(HP).kind, [M12, MCCM, MMEA].map((id) => model(id).kind), kindsOfLines(), lastToast()],
      ['ccm', ['membrane', 'ccm', 'mea'], 'ord-1036:membrane ord-1038:- ord-1041:membrane ord-1042:- ord-1043:-', 'Product saved.']);
    s.eq('Structure: CCM, its models CCM, greyed', typeCol().slice(0, 4), [['HP membrane', 'CCM', 'tag pst-ty'], ['HP6-12', 'CCM', 'sub pst-inh'], ['HP6-12 CCM', 'CCM', 'sub pst-inh'], ['HP6-12 MEA, 50 cm²', 'CCM', 'sub pst-inh']]);
    menu('HP membrane', 'Edit');
    s.type('Product type', 'bymodel', ED);
    s.eq('varies again, each model with a type of its own: they keep them', [f().modelTypes.map((x) => x.type), f().note], [['Membrane', 'CCM', 'MEA'], 'Its models keep the types they had: change any in Edit model.']);
    s.click('Cancel', ED);
    model(MMEA).kind = null; s.c.bump(); s.render();
    menu('HP membrane', 'Edit');
    s.type('Product type', 'bymodel', ED);
    s.eq('varies again: the types they had come back; one with none starts as CCM', [f().modelTypes.map((x) => x.type), f().note],
      [['Membrane', 'CCM', 'CCM'], 'Its models with no type of their own start as CCM: change the ones that differ, in Edit model.']);
    s.click('Save product', ED);
    s.eq('saved: its lines store their types already, so none counted', [[M12, MCCM, MMEA].map((id) => model(id).kind), lastToast()], [['membrane', 'ccm', 'ccm'], 'Product saved. Its type varies by model.']);
    s.clean('back and again');
  });

  s.step('Edit product: a product with no models, or no type, switching to Varies by model', () => {
    fresh(); typed();
    P().products.push({ id: 'PRD-FC-9', name: 'Bare membrane', divisionId: 'DIV-FC', kind: 'membrane', order: 9 });
    s.c.bump(); go('Structure');
    menu('Bare membrane', 'Edit');
    const f = () => fld('kind');
    s.type('Product type', 'bymodel', ED);
    s.eq('no models yet: where to add them', [f().hasModelTypes, f().note], [false, 'It has no models yet. Add them from its row in Structure, and give each its type in Edit model.']);
    s.click('Save product', ED);
    s.eq('saved; nothing to store', [prod('PRD-FC-9').kind, lastToast()], ['bymodel', 'Product saved. Its type varies by model.']);
    fresh(); twoModels(); s.c.bump(); go('Structure');
    const before = JSON.stringify(doc());
    menu('HP membrane', 'Edit');
    s.type('Product type', 'bymodel', ED);
    s.eq('from no type: its models have none yet; nothing said of its lines', [f().modelTypes.map((x) => [x.type, x.cls]), f().hasNote], [[['No type yet', 'tag muted'], ['No type yet', 'tag muted'], ['No type yet', 'tag muted']], false]);
    s.click('Save product', ED);
    s.eq('saved; no model and no line given a type', [prod(HP).kind, [M12, MCCM, MMEA].map((id) => model(id).kind || null), JSON.stringify(doc()) === before, lastToast()], ['bymodel', [null, null, null], true, 'Product saved.']);
    s.clean('no models, no type');
  });
}

/* ======================================================================================== Sales: Add order, Change order */
if (APP === 'sales') {
  const tab = () => s.click('Orders', { within: 'Objective sections' });
  const card = (label) => s.click(label, { within: 'ord-what' });
  const add = () => s.vals.ord.add;
  const line = (i) => add().lines[i];
  const dl = (i) => s.c.draft().lines[i];
  const toks = () => add().poToks.map((t) => t.t).join('');
  const picked = () => (add().cards.find((c) => c.on === 'true') || { label: '' }).label;

  s.step('Add order, the CCM card: HP membrane is on it, with Any CCM model and its CCM model; Any model takes the card’s type', () => {
    fresh('sam@celadyne.com'); byModel(); tab();
    s.click('Add order');
    card('~CCM');
    s.eq('line 1 lists HP membrane (its CCM model), not Tera stack or Tera system', line(0).prodOpts.map((o) => o.label), ['Choose a product', 'HP membrane', 'Custom item, CCM']);
    s.type('Customer', 'Tamarack Energy', ED);
    s.type('Line 1 product', HP, ED);
    s.eq('its models of the type, each saying its type; Any CCM model first', line(0).modelOpts.map((o) => o.label), ['Any CCM model', 'HP6-12 CCM (CCM)']);
    s.eq('Any model: the card’s type, its unit, the PO number’s code', [dl(0).kind, dl(0).unit, toks(), picked()], ['', 'pieces', 'TAM-CCM-1044', 'CCM']);
    s.type('Line 1 model', MCCM, ED);
    s.eq('its CCM model: the line is a CCM', [dl(0).kind, dl(0).unit, toks(), picked()], ['ccm', 'pieces', 'TAM-CCM-1044', 'CCM']);
    s.eq('its spec is a CCM’s', add().specBlocks[0].groups.map((g) => g.title).slice(0, 2), ['What it’s for', 'Membrane area']);
    s.clean('CCM card');
  });

  s.step('Add order: a model sets the type and line 1’s card; a later line with Any model has its own type picker', () => {
    fresh('sam@celadyne.com'); byModel(); tab();
    s.click('Add order');
    s.type('Customer', 'Tamarack Energy', ED);
    s.type('Line 1 product', HP, ED);
    s.eq('no card: every model, Any model; no type yet', [line(0).modelOpts.map((o) => o.label), picked(), dl(0).unit, toks()],
      [['Any model', 'HP6-12 (Membrane)', 'HP6-12 CCM (CCM)', 'HP6-12 MEA, 50 cm² (MEA)'], '', '', 'TAM-···-1044']);
    s.type('Line 1 model', MMEA, ED);
    s.eq('the MEA model: an MEA, the card picked for it, its unit', [dl(0).kind, s.c.draft().kind, picked(), dl(0).unit, toks()], ['mea', 'mea', 'Unitized CCM or MEA', 'pieces', 'TAM-MEA-1044']);
    s.type('Line 1 model', '', ED);
    s.eq('Any MEA model: it keeps the MEA', [line(0).modelOpts[0].label, dl(0).kind, s.c.draft().kind], ['Any MEA model', 'mea', 'mea']);
    s.click('Add product');
    s.type('Line 2 product', HP, ED);
    s.eq('line 2: every model; Any model, as line 1; a type picker', [line(1).modelOpts.map((o) => o.label), add().specBlocks[1].canType, add().specBlocks[1].typeOpts[0].label, dl(1).unit],
      [['Any MEA model', 'HP6-12 (Membrane)', 'HP6-12 CCM (CCM)', 'HP6-12 MEA, 50 cm² (MEA)'], true, 'As line 1: MEA', 'pieces']);
    s.type('Line 2 type', 'stack', ED);
    s.eq('its own type picked', [dl(1).kind, line(1).modelOpts[0].label, dl(1).unit], ['stack', 'Any Stack model', 'stacks']);
    s.type('Line 2 model', M12, ED);
    s.eq('a model picked: its type, no picker; line 1’s card stays', [dl(1).kind, dl(1).unit, add().specBlocks[1].canType, s.c.draft().kind], ['membrane', 'samples', false, 'mea']);
    s.type('Line 2 model', '', ED);
    s.eq('Any model again: it keeps the membrane', [dl(1).kind, add().specBlocks[1].typeV, dl(1).unit], ['membrane', 'membrane', 'samples']);
    s.type('Line 2 product', '__custom', ED);
    s.eq('a custom item keeps the type picked for the line', [dl(1).custom, dl(1).kind], [true, 'membrane']);
    s.type('Line 2 product', HP, ED);
    s.eq('HP membrane picked again: a new line’s type, the card’s', [dl(1).kind, add().specBlocks[1].typeOpts[0].label, line(1).modelOpts[0].label, dl(1).unit], ['', 'As line 1: MEA', 'Any MEA model', 'pieces']);
    s.type('Line 2 model', M12, ED);
    s.type('Line 1 quantity', '10', ED); s.type('Line 1 unit price', '240', ED);
    s.type('Line 2 quantity', '4', ED); s.type('Line 2 unit price', '120', ED);
    s.type('Line 2 dimensions of each sample length', '50', ED); s.type('Line 2 dimensions of each sample width', '50', ED);
    s.type('~Desired ship date', '2026-11-27', ED);
    s.click('Add order', ED);
    const o = byNo(1044);
    s.eq('added: each line with its type', [o && o.ref, o && o.lines.map((l) => [l.productId, l.modelId || '', l.kind, l.unit])], ['TAM-MEA-1044', [[HP, '', 'mea', 'pieces'], [HP, M12, 'membrane', 'samples']]]);
    s.clean('model sets the type');
  });

  s.step('Add order: another card drops a model of another type, and a product it doesn’t list; a model with no type yet is on every card', () => {
    fresh('sam@celadyne.com'); byModel(); tab();
    s.click('Add order');
    s.type('Line 1 product', HP, ED);
    s.type('Line 1 model', MCCM, ED);
    s.eq('a CCM', [picked(), dl(0).kind], ['CCM', 'ccm']);
    card('~Membrane');
    s.eq('the Membrane card: HP membrane stays, its CCM model goes, the line a membrane', [dl(0).productId, dl(0).modelId, dl(0).kind, dl(0).unit, picked()], [HP, '', '', 'samples', 'Membrane']);
    s.type('Line 1 model', M12, ED);
    card('~Stack');
    s.eq('the Stack card: HP membrane has no stack, so it goes', [dl(0).productId, dl(0).modelId, picked(), line(0).prodOpts.map((o) => o.label)], ['', '', 'Stack', ['Choose a product', 'Tera stack', 'Custom item, Stack']]);
    P().models.push({ id: 'MDL-FC-1-4', productId: HP, name: 'HP6-12 trial', order: 4 }); s.c.bump(); s.render();
    s.eq('a model with no type yet: HP membrane is on the Stack card, with it', [line(0).prodOpts.map((o) => o.label)], [['Choose a product', 'HP membrane', 'Tera stack', 'Custom item, Stack']]);
    s.type('Line 1 product', HP, ED);
    s.eq('its models: that one, marked', line(0).modelOpts.map((o) => o.label), ['Any Stack model', 'HP6-12 trial (no type yet)']);
    s.type('Line 1 model', 'MDL-FC-1-4', ED);
    s.eq('it takes the card’s type', [dl(0).kind || '', s.c.draft().kind, toks()], ['', 'stack', '···-STK-1044']);
    s.clean('cards');
  });

  s.step('Add order: the site-acceptance rule follows the line’s type, a system model’s too', () => {
    fresh('sam@celadyne.com'); byModel(); tab();
    delete prod(HP).orderProcessId;
    P().models.push({ id: 'MDL-FC-1-5', productId: HP, name: 'HP skid', kind: 'system', order: 5 }); s.c.bump(); s.render();
    s.click('Add order');
    s.type('Line 1 product', HP, ED);
    const proc = () => s.c.draft().processId;
    s.eq('HP membrane names no process: the first, built to order', proc(), 'built-to-order');
    s.type('Line 1 model', 'MDL-FC-1-5', ED);
    s.eq('its system model: System with site acceptance', [dl(0).kind, proc()], ['system', 'system']);
    s.type('Line 1 model', MCCM, ED);
    s.eq('a CCM model: the process stays as it was set', proc(), 'system');
    fresh('sam@celadyne.com'); byModel(); tab();
    delete prod(HP).orderProcessId; s.c.bump();
    s.click('Add order');
    card('~System');
    s.type('Line 1 product', HP, ED);
    s.eq('the System card, Any model: the line is a system, so it goes on site acceptance', [line(0).modelOpts[0].label, proc()], ['Any System model', 'system']);
    s.clean('site acceptance');
  });

  s.step('Change order: a line keeps the type it was placed as, its model’s changed, until the model is picked again', () => {
    fresh('sam@celadyne.com'); byModel(); tab();
    s.click('Add order');
    s.type('Customer', 'Tamarack Energy', ED);
    s.type('Line 1 product', HP, ED);
    s.type('Line 1 model', MCCM, ED);
    s.type('Line 1 quantity', '25', ED); s.type('Line 1 unit price', '180', ED);
    s.type('~Desired ship date', '2026-11-27', ED);
    s.click('Add order', ED);
    const o = () => byNo(1044);
    s.eq('a CCM order', [o().ref, o().lines[0].kind], ['TAM-CCM-1044', 'ccm']);
    model(MCCM).kind = 'mea'; s.c.bump(); s.render();
    s.eq('its model is an MEA now; the order stays a CCM', [s.ns.ORD.lineKind(P(), o().lines[0]), s.ns.ORD.orderKind(P(), o())], ['ccm', 'ccm']);
    s.click('Open TAM-CCM-1044, Tamarack Energy');
    s.click('Change order');
    s.eq('Change order: the CCM card, the line a CCM, Any model says so', [picked(), add().lines[0].modelOpts[0].label, s.c.draft().lines[0].kind], ['CCM', 'Any CCM model', 'ccm']);
    s.type('Line 1 quantity', '30', ED);
    s.click('Save changes', ED);
    s.eq('saved: still a CCM', [o().lines[0].qty, o().lines[0].kind, o().ref], [30, 'ccm', 'TAM-CCM-1044']);
    s.click('Open TAM-CCM-1044, Tamarack Energy');
    s.click('Change order');
    s.eq('its model, an MEA now, is listed as the line’s', add().lines[0].modelOpts.map((o) => o.label), ['Any CCM model', 'HP6-12 CCM (MEA)']);
    card('~Unitized CCM or MEA');
    s.eq('the MEA card picks its model again: an MEA', [s.c.draft().lines[0].modelId, s.c.draft().lines[0].kind, picked()], [MCCM, 'mea', 'Unitized CCM or MEA']);
    s.click('Cancel', ED);
    s.eq('cancelled: still a CCM', o().lines[0].kind, 'ccm');
    s.click('Open TAM-CCM-1044, Tamarack Energy');
    s.click('Change order');
    s.type('Line 1 model', '', ED);
    s.eq('Any model keeps it; the model, an MEA now, is off the CCM card', [s.c.draft().lines[0].kind, add().lines[0].modelOpts.map((o) => o.label)], ['ccm', ['Any CCM model']]);
    card('~Unitized CCM or MEA');
    s.eq('the framed card, built as a unitized CCM to start: the line takes it, with the card’s models', [s.c.draft().lines[0].kind, s.c.draft().kind, add().lines[0].modelOpts.map((o) => o.label)],
      ['', 'uccm', ['Any Unitized CCM model', 'HP6-12 CCM (MEA)', 'HP6-12 MEA, 50 cm² (MEA)']]);
    s.type('Line 1 model', MCCM, ED);
    s.eq('its model picked again: an MEA', [s.c.draft().lines[0].kind, picked()], ['mea', 'Unitized CCM or MEA']);
    s.click('Save changes', ED);
    s.eq('saved an MEA; the PO number is fixed', [o().lines[0].kind, o().ref], ['mea', 'TAM-CCM-1044']);
    s.clean('change order');
  });
}

/* ======================================================================================== Orders */
if (APP === 'orders') {
  const navType = (k) => s.click((el) => el.attrs && el.attrs['data-k'] === 'nav-' + k);
  const sh = () => s.vals.sh;
  const add = () => s.vals.ord.add;
  const dl = (i) => s.c.draft().lines[i];

  s.step('a type page names the models of a product that varies by model; its count reads a line’s model', () => {
    fresh('corey@celadyne.com'); byModel();
    ord('ord-1041').lines.push({ id: 'l9', productId: HP, modelId: MCCM, qty: 4, unit: 'pieces', unitPrice: 180 });   // no type of its own: its model's
    s.c.bump(); s.render();
    s.eq('the sidebar counts a CCM order', sh().types.map((t) => t.label + ' ' + t.n), ['Membrane 2', 'CCM 1', 'Unitized CCM 0', 'MEA 0', 'Stack 3', 'System 0']);
    navType('ccm');
    s.eq('the CCM page: HP membrane’s CCM model', sh().ty.sub, 'HP membrane (HP6-12 CCM) · catalyst-coated membrane, by the piece');
    navType('membrane');
    s.eq('the Membrane page: HP membrane’s membrane model', sh().ty.sub, 'HP membrane (HP6-12) · samples cut to size, and roll goods by the m²');
    navType('stack');
    s.eq('a one-type product as before', sh().ty.sub, 'Tera stack · stacks, by model and cells');
    s.clean('type pages');
  });

  s.step('Add a CCM order from its page: HP membrane with its CCM model', () => {
    fresh('corey@celadyne.com'); byModel();
    navType('ccm');
    s.click('Add a CCM order');
    s.eq('the CCM card, HP membrane listed', [add().cards.find((c) => c.on === 'true').label, add().lines[0].prodOpts.map((o) => o.label)], ['CCM', ['Choose a product', 'HP membrane', 'Custom item, CCM']]);
    s.type('Line 1 product', HP, ED);
    s.eq('its models of the type', add().lines[0].modelOpts.map((o) => o.label), ['Any CCM model', 'HP6-12 CCM (CCM)']);
    s.clean('add a CCM order');
  });

  s.step('Order again: a line of a model takes the model’s type now; Any model keeps the one placed', () => {
    fresh('corey@celadyne.com'); byModel();
    ord('ord-1041').lines[0].modelId = MCCM;      // HP6-12 CCM's order, placed as a membrane before its model had a type
    ord('ord-1041').lines.push({ id: 'l2', productId: HP, modelId: MMEA, qty: 2, unit: 'pieces', unitPrice: 300, kind: 'membrane' });   // and an MEA's
    ord('ord-1036').lines[0].kind = 'mea';        // Any model, placed as an MEA
    s.c.bump(); s.render();
    s.click('Ordered and shipped', { within: 'oa-pages' });
    const again = (id) => { s.click('Actions for ' + ord(id).ref, { nth: 0 }); s.click('Order again'); };
    again('ord-1041');
    s.eq('a copy: the CCM model’s type now, the card with it', [dl(0).modelId, dl(0).kind || '', s.c.draft().kind, add().lines[0].modelOpts[0].label], [MCCM, '', 'ccm', 'Any CCM model']);
    s.eq('its second line, its MEA model’s', [dl(1).kind || '', add().lines.map((l) => l.kindTag)], ['', ['CCM', 'MEA']]);
    s.click('Cancel', ED);
    again('ord-1036');
    s.eq('a copy of an Any-model line keeps the MEA it was placed as', [dl(0).modelId, dl(0).kind, s.c.draft().kind], ['', 'mea', 'mea']);
    s.clean('order again');
  });

  s.step('Import CSV: a model’s type, the Type column for the rest', () => {
    fresh('corey@celadyne.com'); byModel();
    s.click('Ordered and shipped', { within: 'oa-pages' });
    s.click('Import CSV');
    s.type('~Or paste the rows', ['PO number,Customer,Order date,Product,Type,Quantity,Unit price',
      '7001,Juniper Labs,2026-10-02,HP6-12 CCM,,5,180',
      '7002,Juniper Labs,2026-10-03,HP membrane,MEA,4,240',
      '7003,Juniper Labs,2026-10-04,HP6-12,CCM,10,120'].join('\n'), ED);
    s.eq('what it adds: each line’s type from its model, else the row’s', s.vals.sh.imp.plan.adds.map((x) => [x.label, x.what]),
      [['JUN-CCM-1044', 'HP6-12 CCM, 5 pieces'], ['JUN-MEA-1045', 'HP membrane, 4 pieces'], ['JUN-MEM-1046', 'HP6-12, 10 samples']]);
    s.click('Import 3 orders', ED);
    s.eq('imported, typed', [1044, 1045, 1046].map((n) => byNo(n).lines.map((l) => [l.modelId || '', l.kind]).flat()), [[MCCM, 'ccm'], ['', 'mea'], [M12, 'membrane']]);
    s.clean('import');
  });
}

done(s);

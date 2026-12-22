/* ============================================================================
   ped: the Planning editor. One sheet for every entity today's editor handles
   (unit, division, product, model, initiative, milestone, objective), the
   initiative / milestone targets and their readings, milestone status and
   pause, the lineage navigator and the delete flow.

   Public (used by mods/pst, mods/pov, mods/pgt, mods/pms):
     PED.open(C, ctx, type, id, opts)     id null = add. opts: { parentId, prefill, push }
     PED.lineage(C, ctx, type, id)        read-only navigator (pushes when a lineage sheet is open)
     PED.del(C, ctx, type, id)            delete with today's cascade choices and counts; a locked objective
                                          (mods/plk) deletes from the sheet, with a reason, recorded as a version
     PED.milestoneStatus(C, ctx, msId, status, note)
                                          'paused' | 'deprioritized' | 'active' | 'achieved' | 'open'
   Sheet kinds: ped.edit, ped.target, ped.lineage, ped.delete

   Customer orders (November 9, "Sales & Execution: linking orders"): Edit objective has a Customer orders box,
   the one that fits the objective's division: Takes orders (business) or Delivers orders and the products it
   delivers (R&D), stored as objective.orders = { takes } | { delivers, productIds } (left off when neither is
   ticked). Unticking waits until the objective has no open orders. Edit product names the order process new
   orders for it start with (product.orderProcessId), from the shared Orders document Planning reads.
   Edit product also sets its type (product.kind, November 13: membrane, CCM, unitized CCM, MEA, stack, system), which
   sets what an order line asks for and the PO number's type code (kit/orders.js KINDS).
   ========================================================================== */
const PED_SCHEMA = {
  unit: [['name', 'Name', 'text'], ['order', 'Order', 'number']],
  division: [['name', 'Name', 'text'], ['unitId', 'Unit', 'ref:unit?'], ['kind', 'Kind', 'kind'], ['order', 'Order', 'number']],
  product: [['name', 'Name', 'text'], ['divisionId', 'Division', 'ref:division'], ['code', 'Code', 'code'], ['kind', 'Product type', 'ptype'], ['orderProcessId', 'Order process', 'process'], ['order', 'Order', 'number']],
  model: [['name', 'Name', 'text'], ['productId', 'Product', 'ref:product'], ['kind', 'Type', 'mtype'], ['order', 'Order', 'number']],
  initiative: [['name', 'Name', 'text'], ['divisionId', 'Division', 'ref:division'], ['parentId', 'Sits under', 'parentInit'], ['desc', 'Description', 'area'], ['plannedStart', 'Planned start', 'date'], ['plannedEnd', 'Planned end', 'date'], ['productId', 'Product', 'ref:product?'], ['modelId', 'Model', 'ref:model?'], ['order', 'Order', 'number']],
  milestone: [['name', 'Name', 'text'], ['initiativeId', 'Initiative', 'ref:initiative'], ['alsoIn', 'Also in these initiatives', 'alsoIn'], ['plannedDate', 'Planned date', 'date'], ['completedDate', 'Completed date', 'date'], ['external', 'External', 'external'], ['trl', 'TRL achieved', 'number'], ['mrl', 'MRL achieved', 'number'], ['order', 'Order', 'number']],
  objective: [['statement', 'Statement', 'text'], ['divisionId', 'Division', 'ref:division'], ['initiativeId', 'Initiative', 'ref:initiative'], ['quarter', 'Quarter', 'quarter'], ['owner', 'Owners', 'owners'], ['plannedStart', 'Planned start', 'date'], ['plannedEnd', 'Planned end', 'date'], ['milestoneIds', 'Linked milestones', 'milestones'], ['waitsFor', 'Starts after milestones', 'waits'], ['productId', 'Product', 'ref:product?'], ['modelId', 'Model', 'ref:model?'], ['orders', 'Customer orders', 'orders'], ['order', 'Order', 'number']]
};
const PED_STATS = [['average', 'Average'], ['median', 'Median'], ['stddev', 'Std dev'], ['cv', 'CV %'], ['range', 'Range'], ['max', 'Max'], ['min', 'Min']];
const PED_TAG = { unit: 'Unit', division: 'Division', product: 'Product', model: 'Model', initiative: 'Initiative', milestone: 'Milestone', objective: 'Objective' };

function pedA(word) { return (/^[aeiou]/i.test(word) ? 'an ' : 'a ') + word; }
function pedNum(v) { return v == null || !isFinite(v) ? '—' : String(Math.round(v * 100) / 100); }
function pedVal(v, unit) { if (v == null || !isFinite(v)) return null; return pedNum(v) + (unit ? (/^(%|°)/.test(unit) ? '' : ' ') + unit : ''); }
function pedSummary(k) {
  const tt = k.targetType || 'demonstration';
  if (tt === 'binary') return 'Binary, met or not met';
  const dir = k.direction === 'down' ? '≤' : '≥';
  const tgt = k.target != null && k.target !== '' ? (typeof k.target === 'object' ? (k.target.lo + ' to ' + k.target.hi) : pedNum(Number(k.target))) : '—';
  const unit = k.unit ? (/^(%|°)/.test(k.unit) ? '' : ' ') + k.unit : '';
  if (tt === 'statistical') {
    const st = (PED_STATS.find((o) => o[0] === (k.statistic || 'average')) || ['', 'Value'])[1];
    const n = k.readCount != null && k.readCount !== '' ? F.plural(Number(k.readCount), 'reading') + ' expected' : 'all readings';
    return st + ' ' + dir + ' ' + tgt + unit + ', ' + n;
  }
  return dir + ' ' + tgt + unit;
}
function pedFirst(P, ent) { const l = PLAN.list(P, ent); return l.length ? l[0].id : ''; }
function pedHas(P, ent, id) { return !!PLAN.byId(P, ent, id); }

/* ---------------------------------------------------------------- drafts */
function pedDraftFrom(type, rec, P) {
  const d = {};
  PED_SCHEMA[type].forEach((f) => {
    const k = f[0], kind = f[2], v = rec[k];
    if (kind === 'date') d[k] = v != null && v !== '' && isFinite(v) ? F.iso(v) : '';
    else if (kind === 'number') d[k] = v != null && v !== '' ? String(v) : '';
    else if (kind === 'owners') d[k] = RD.ownersOf(rec).slice();
    else if (kind === 'milestones') d[k] = Array.isArray(v) ? v.slice() : [];
    else if (kind === 'waits') d[k] = Array.isArray(v) ? v.slice() : [];
    else if (kind === 'alsoIn') d[k] = RD.msInitIds({ alsoIn: v }).filter((x) => pedHas(P, 'initiative', x) && x !== rec.initiativeId);   // December 16, S-1 A
    else if (kind === 'parentInit') d[k] = typeof v === 'string' && pedHas(P, 'initiative', v) ? v : '';   // December 16, I-1 A
    else if (kind === 'external') { d.external = !!rec.external; d.partner = typeof rec.partner === 'string' ? rec.partner : ''; }
    else if (kind === 'kind') d[k] = v === 'biz' ? 'biz' : 'rd';
    else if (kind === 'orders') d[k] = ORD.flags(rec);
    else if (kind === 'process') d[k] = typeof v === 'string' ? v : '';
    else if (kind === 'ptype') d[k] = typeof ORD !== 'undefined' && (ORD.isKind(v) || v === ORD.BY_MODEL) ? v : '';
    else if (kind === 'mtype') d[k] = typeof ORD !== 'undefined' && ORD.isKind(v) ? v : '';
    else if (kind.indexOf('ref:') === 0) {
      const ent = kind.slice(4).replace('?', '');
      const opt = /\?$/.test(kind);
      d[k] = v != null && v !== '' && pedHas(P, ent, v) ? v : (opt ? '' : pedFirst(P, ent));
    } else d[k] = v != null ? String(v) : '';
  });
  /* product + model: a model shows its product; an objective with neither shows what it inherits */
  if (type === 'initiative' || type === 'objective') {
    if (d.modelId && !d.productId) { const m = PLAN.byId(P, 'model', d.modelId); if (m) d.productId = m.productId || ''; }
    if (!d.productId && !d.modelId) Object.assign(d, pedInherited(type, d, P));   // what it inherits (December 17, P-1 A)
  }
  if (type === 'milestone') d._why = '';
  if (type === 'objective' && typeof PLYR !== 'undefined') Object.assign(d, PLYR.draftFrom(rec));   // layered OKRs: Above it
  return d;
}

/* ---------------------------------------------------------------- open */
function pedOpen(C, ctx, type, id, opts) {
  opts = opts || {};
  if (!PED_SCHEMA[type]) return;
  if (!C.guard()) return;
  if (id && type === 'objective' && SAFE.refuse(C, id)) return;   // it has ended: read-only until it's reopened (December 21, D-3)
  /* replacing the sheet stack would drop unsaved edits: ask first */
  if (!opts.push && !opts.force && planDirtySheets(C)) {
    C.confirm({ title: 'Discard your changes?', body: 'Your edits in the open panel are not saved yet.', ok: 'Discard changes', danger: true, onOk: () => pedOpen(C, ctx, type, id, Object.assign({}, opts, { force: true })) });
    return;
  }
  const P = C.D.portfolio;
  let rec = null;
  if (id) {
    rec = PLAN.byId(P, type, id);
    if (!rec) { C.toast('That ' + type + ' no longer exists.', 'err'); return; }
  }
  const pre = Object.assign({}, opts.prefill || {});
  if (!id && opts.parentId) {
    const pid = opts.parentId;
    if (type === 'initiative' || type === 'product') pre.divisionId = pid;
    else if (type === 'objective') { const i = PLAN.byId(P, 'initiative', pid); pre.initiativeId = pid; pre.divisionId = i ? i.divisionId : ''; }
    else if (type === 'milestone') pre.initiativeId = pid;
    else if (type === 'model') pre.productId = pid;
  }
  if (!id && type === 'objective' && pre.initiativeId && !pre.divisionId) { const i = PLAN.byId(P, 'initiative', pre.initiativeId); if (i) pre.divisionId = i.divisionId; }
  /* an objective added from a division group lands under an initiative of that division (one whose
     classification fits the group's product or model when there is one), not the first initiative of
     the whole plan, which would quietly make it a cross-division objective */
  if (!id && type === 'objective' && pre.divisionId && !pre.initiativeId) {
    const inDiv = PLAN.byOrder((P.initiatives || []).filter((i) => i.divisionId === pre.divisionId));
    const fits = inDiv.find((i) => RD.validateClassification({ initiativeId: i.id, productId: pre.modelId ? null : (pre.productId || null), modelId: pre.modelId || null }, P).ok);
    if (fits || inDiv.length) pre.initiativeId = (fits || inDiv[0]).id;
  }
  const d = pedDraftFrom(type, rec || pre, P);
  if (!id && type === 'objective' && d.quarter && !d.plannedStart && !d.plannedEnd) {
    const r = RD.quarterRange(d.quarter);
    if (r) { d.plannedStart = r.start; d.plannedEnd = r.end; }
  }
  const data = { type: type, id: id || null, d0: JSON.stringify(d) };
  const again = id ? (X, at) => pedOpen(X, at(), type, id, Object.assign({}, opts, { force: true })) : null;
  if (opts.push && C.sheet()) C.pushSheet('ped.edit', data, d, again);
  else C.openSheet('ped.edit', data, d, again);
}

/* ---------------------------------------------------------------- save */
function pedPlainReason(reason, rec, P) {
  const ini = PLAN.byId(P, 'initiative', rec.initiativeId);
  const iniProd = ini && ini.productId ? PLAN.nameOf(PLAN.byId(P, 'product', ini.productId)) : '';
  const iniModel = ini && ini.modelId ? PLAN.nameOf(PLAN.byId(P, 'model', ini.modelId)) : '';
  if (/both productId and modelId/.test(reason) && /^objective/.test(reason)) return 'pick a product or a model, not both.';
  if (/has no initiative/.test(reason)) return 'pick an initiative first. An objective is classified through its initiative.';
  if (/^initiative sets both/.test(reason)) return 'its initiative pins both a product and a model. Fix the initiative first.';
  if (/pins a different product/.test(reason)) return 'this product differs from the initiative’s product (' + iniProd + '). Pick ' + iniProd + ', one of its models, or leave both blank to inherit.';
  if (/belongs to a different product/.test(reason)) return 'this model belongs to a different product than the initiative’s (' + iniProd + ').';
  if (/neither the initiative model/.test(reason)) return 'pick the initiative’s model (' + iniModel + ') or one of its sub-products.';
  if (/model-specific/.test(reason)) return 'the initiative is pinned to ' + iniModel + ', so the objective must use that model or one of its sub-products.';
  return reason;
}
function pedValidate(type, rec, P) {
  if ((type === 'objective' || type === 'initiative') && rec.productId && rec.modelId) return 'A node can pin a product or a model, not both.';
  if (type === 'objective') {
    const v = RD.validateClassification(rec, P);
    if (!v.ok) return 'Classification blocked: ' + pedPlainReason(v.reason, rec, P);
  }
  return '';
}
/* December 17 (P-1 A): what a draft with no product or model of its own inherits, shown in the fields and marked _inh: an
   objective, from its initiative or the nearest one above it with one; an initiative, from the one it sits under. A
   change of initiative, Sits under or division asks again, so what is shown follows what it would inherit. */
function pedInherited(type, d, P) {
  const out = { productId: '', modelId: '', _inh: false };
  const src = type === 'objective' ? PLAN.byId(P, 'initiative', d.initiativeId) : (d.parentId ? PLAN.byId(P, 'initiative', d.parentId) : null);
  const c = src ? RD.initClassOf(P, src) : { kind: 'agnostic' };
  if (c.kind === 'model' && pedHas(P, 'model', c.modelId)) Object.assign(out, { modelId: c.modelId, productId: (PLAN.byId(P, 'model', c.modelId) || {}).productId || '', _inh: true });
  else if (c.kind === 'product' && pedHas(P, 'product', c.productId)) Object.assign(out, { productId: c.productId, _inh: true });
  return out;
}
/* the fields' patch when what a draft inherits from changes: nothing when it has its own */
function pedInhRedo(type, d, P) { return d._inh || (!d.productId && !d.modelId) ? pedInherited(type, d, P) : {}; }
/* where an inherited product or model comes from, in the editor's words */
function pedInhHint(type, d, P) {
  const src = type === 'objective' ? PLAN.byId(P, 'initiative', d.initiativeId) : PLAN.byId(P, 'initiative', d.parentId);
  const from = src ? RD.initClassFrom(P, src) : null;
  if (!from) return 'Inherited. Leave it to keep inheriting.';
  if (type === 'objective') return from.id === d.initiativeId ? 'Inherited from the initiative. Leave it to keep inheriting.'
    : 'Inherited from ' + PLAN.nameOf(from) + ', above its initiative. Leave it to keep inheriting.';
  const lv = from.id === d.parentId ? 1 : RD.initAncestors(P, d.parentId).indexOf(from.id) + 2;
  const dv = PLAN.byId(P, 'division', d.divisionId);
  return 'Inherited from ' + PLAN.nameOf(from) + (lv === 1 ? ', the initiative above it' : ', ' + (lv === 2 ? 'two' : lv === 3 ? 'three' : lv) + ' levels up') + '. Leave it to keep inheriting, or pick any ' + (dv ? dv.name : 'division') + ' product.';
}
/* December 17 (P-1 A, P-2): an initiative under another keeps no product or model that equals what it inherits: stored
   blank, so it keeps inheriting. Any product of its division is its to set, with that product's models (P-2). One of
   another division's, left there by a move (P-3 A), is cleared and it inherits. Returns words for the save's message */
function pedFitInit(data, P) {
  const up = data.parentId ? PLAN.byId(P, 'initiative', data.parentId) : null;
  if (!up || (!data.productId && !data.modelId)) return '';
  const c = RD.initClassOf(P, up), from = RD.initClassFrom(P, up);
  if (c.kind === 'model' && data.modelId === c.modelId) { data.modelId = null; data.productId = null; return ''; }
  if (c.kind === 'product' && !data.modelId && data.productId === c.productId) { data.productId = null; return ''; }
  const bad = pedOtherDiv(P, data, up.divisionId);
  if (!bad) return '';
  data.productId = null; data.modelId = null;
  return 'Its ' + bad.kind + ', ' + bad.name + ', is ' + bad.divA + ' one, so it was cleared' + pedInhTail(P, c, from || up, false) + '.';
}
/* P-3 A: x's own product or model when it belongs to another division than div, else null */
function pedOtherDiv(P, x, div) {
  const m = x.modelId ? PLAN.byId(P, 'model', x.modelId) : null;
  const pr = PLAN.byId(P, 'product', m ? m.productId : x.productId);
  if (!pr || pr.divisionId === div) return null;
  const dv = PLAN.byId(P, 'division', pr.divisionId), dn = dv ? dv.name : 'another division';
  return { kind: m ? 'model' : 'product', name: PLAN.nameOf(m || pr), div: dn, divA: (/^[aeiou]/i.test(dn) ? 'an ' : 'a ') + dn };
}
/* ": it inherits Tera stack from Stack cost-down", or '' when there is nothing above it to inherit */
function pedInhTail(P, c, from, will) {
  const nm = c.kind === 'model' ? PLAN.nameOf(PLAN.byId(P, 'model', c.modelId)) : c.kind === 'product' ? PLAN.nameOf(PLAN.byId(P, 'product', c.productId)) : '';
  return nm ? ': it ' + (will ? 'will inherit ' : 'inherits ') + nm + ' from ' + PLAN.nameOf(from) : '';
}
/* P-3 A: what a move to another division leaves holding the old division's product or model: the initiative moved and
   each initiative under it. Each is cleared on save, and inherits from what it sits under, if anything. */
function pedMisfits(P, id, data) {
  const rec = PLAN.byId(P, 'initiative', id);
  if (!rec || !data.divisionId || data.divisionId === rec.divisionId) return [];
  const out = [];
  const b0 = pedOtherDiv(P, data, data.divisionId);
  if (b0) out.push(Object.assign({ id: id, self: true, nm: PLAN.nameOf(rec) }, b0));
  PLAN.byOrder(Object.keys(RD.initBranch(P, id)).filter((x) => x !== id).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean)).forEach((x) => {
    const b = pedOtherDiv(P, x, data.divisionId);
    if (b) out.push(Object.assign({ id: x.id, self: false, nm: PLAN.nameOf(x) }, b));
  });
  return out;
}
/* P-2, P-3 A: the Product field's hint on an initiative with a product or model of its own: under another, any of its
   division's products may be set; one left from another division by a move is cleared on save */
function pedOwnHint(P, d) {
  const dv = PLAN.byId(P, 'division', d.divisionId), up = d.parentId ? PLAN.byId(P, 'initiative', d.parentId) : null;
  const b = pedOtherDiv(P, d, d.divisionId);
  if (b) return b.name + ' is ' + b.divA + ' ' + b.kind + ', so saving clears it' + (up ? pedInhTail(P, RD.initClassOf(P, up), RD.initClassFrom(P, up) || up, true) : '') + '.';
  if (!up || (!d.productId && !d.modelId)) return '';
  return 'Its own. Any ' + (dv ? dv.name : 'division') + ' product can be set here.';
}
/* P-3 A: an initiative moved to another division, sitting under nothing there, with the old division's own product or
   model: cleared on save (under one, pedFitInit clears it). Returns words for the save's message, or '' */
function pedFitMove(data, P, mis) {
  const me = (mis || []).find((m) => m.self);
  if (!me || data.parentId || (!data.productId && !data.modelId)) return '';
  data.productId = null; data.modelId = null;
  return 'Its ' + me.kind + ', ' + me.name + ', is ' + me.divA + ' one, so it was cleared.';
}
/* an objective's product/model that equals what it would inherit is stored blank, so it keeps inheriting */
function pedCollapseInherited(data, P) {
  const init = data.initiativeId ? PLAN.byId(P, 'initiative', data.initiativeId) : null;
  if (!init) return;
  const c = RD.initClassOf(P, init);   // its initiative's own, else the nearest one above it with one (December 17, P-1 A)
  if (data.modelId) { if (c.kind === 'model' && data.modelId === c.modelId) { data.modelId = null; data.productId = null; } }
  else if (data.productId) { if (c.kind === 'product' && data.productId === c.productId) data.productId = null; }
}
/* a move that makes the objective's own class invalid clears it (it then inherits), as today */
function pedReconcile(rec, P) {
  if (rec.productId == null && rec.modelId == null) return false;
  if (RD.validateClassification(rec, P).ok) return false;
  const test = Object.assign({}, rec, { productId: null, modelId: null });
  if (RD.validateClassification(test, P).ok) { rec.productId = null; rec.modelId = null; return true; }
  return false;
}
function pedAlloc(type, data, P) {
  if (type === 'division') {
    const code = (data.name || 'DIV').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'DIV';
    return RD.allocId('division', null, (P.divisions || []).map((x) => x.id), { code: code });
  }
  if (type === 'unit') {
    const code = (data.name || 'UNIT').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'UNIT';
    return RD.allocId('unit', null, (P.units || []).map((x) => x.id), { code: code });
  }
  if (type === 'product') return RD.allocId('product', data.divisionId, (P.products || []).map((x) => x.id));
  if (type === 'model') return RD.allocId('model', data.productId, (P.models || []).map((x) => x.id));
  if (type === 'initiative') return RD.allocId('initiative', data.divisionId, (P.initiatives || []).map((x) => x.id));
  if (type === 'milestone') return RD.allocId('milestone', data.initiativeId, (P.milestones || []).map((x) => x.id));
  return RD.allocId('objective', data.divisionId, (P.objectives || []).map((x) => x.id), { quarter: data.quarter || 'UNSET' });
}
function pedAllocError(type, data) {
  if (type === 'division') {
    const code = (data.name || 'DIV').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'DIV';
    return 'The id DIV-' + code + ' is already taken. A division’s id comes from the first four letters of its name, so start the name differently.';
  }
  if (type === 'unit') {
    const code = (data.name || 'UNIT').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'UNIT';
    return 'The id UNIT-' + code + ' is already taken. A unit’s id comes from the first six letters of its name, so start the name differently.';
  }
  return 'A new id could not be made for this ' + type + '. Check its ' + (type === 'model' ? 'product' : type === 'milestone' ? 'initiative' : 'division') + '.';
}
/* layered initiatives (December 16): a division's initiatives as its tree, each after the one it sits under */
function pedInitTree(P, divId) {
  const out = [], seen = {};
  const go = (x) => { if (seen[x.id]) return; seen[x.id] = 1; out.push(x); PLAN.byOrder(RD.initChildren(P, x.id)).forEach(go); };
  PLAN.byOrder((P.initiatives || []).filter((x) => x.divisionId === divId && !RD.initParentOf(P, x))).forEach(go);
  return out;
}
/* the initiative it is to sit under: one of its own division's, never itself or one under it. Another division's (the
   Division changed) is left: it sits directly under its new division, and the ones under it go with it (I-1 A). */
function pedParentFix(P, id, data) {
  if (!data.parentId) { data.parentId = null; return ''; }
  const up = PLAN.byId(P, 'initiative', data.parentId);
  if (!up || up.divisionId !== data.divisionId) { data.parentId = null; return ''; }
  if (id && RD.initWouldLoop(P, id, up.id)) return 'It can’t sit under itself or an initiative under it. Pick another, or Nothing.';
  return '';
}
function pedMoveWarning(D, type, id, rec, data, mis) {
  if (type !== 'objective' && type !== 'initiative') return null;
  if (data.divisionId === undefined || !rec.divisionId || data.divisionId === rec.divisionId) return null;
  const P = D.portfolio;
  const sig = type + ':' + id + ':' + rec.divisionId + '>' + data.divisionId;
  const from = PLAN.nameOf(PLAN.byId(P, 'division', rec.divisionId)), to = PLAN.nameOf(PLAN.byId(P, 'division', data.divisionId));
  if (type === 'objective') {
    const doc = PLAN.docOf(D, rec.divisionId);
    const bits = [];
    if (doc) {
      const kr = (doc.keyResults || []).filter((x) => x.objectiveId === id).length;
      const g = (doc.stageGates || []).filter((x) => x.objectiveId === id).length;
      if (kr) bits.push(F.plural(kr, 'key result'));
      if (g) bits.push(F.plural(g, 'stage-gate'));
      if (!bits.length) return null;
    }
    const what = bits.length ? F.list(bits) : 'execution data, if any,';
    return { sig: sig, msg: 'Moving this objective from ' + from + ' to ' + to + '. Its ' + what + ' live in ' + from + '’s execution bin and will not move. They’ll disappear from view until the division is set back. Select Move anyway to go ahead.' };
  }
  /* the initiatives under it move with it (December 16): their objectives stay too */
  const br = RD.initBranch(P, id), nSub = Object.keys(br).length - 1;
  const stay = (P.objectives || []).filter((o) => br[o.initiativeId] && o.divisionId === rec.divisionId);
  mis = mis || [];   // P-3 A: products the move clears
  if (!stay.length && !mis.length) return null;
  const who = nSub ? 'this initiative and the ' + F.plural(nSub, 'initiative') + ' under it' : 'this initiative';
  const one = stay.length === 1;
  const objs = !stay.length ? '' : (nSub ? 'Their ' : 'Its ') + F.plural(stay.length, 'objective') + (one ? ' stays in ' : ' stay in ') + from + '. ' + (one ? 'It’ll' : 'They’ll') + ' show under ' + to + ' here but remain in ' + from + ' in the execution app. ';
  const up = data.parentId ? PLAN.byId(P, 'initiative', data.parentId) : null;
  let prods = '';
  if (mis.length === 1 && mis[0].self) prods = 'Its ' + mis[0].kind + ', ' + mis[0].name + ', is ' + mis[0].divA + ' one, so it will be cleared' + (up ? pedInhTail(P, RD.initClassOf(P, up), RD.initClassFrom(P, up) || up, true) : '') + '. ';
  else if (mis.length) prods = 'Their ' + from + ' products will be cleared, and they inherit from above: ' + F.list(mis.map((m) => (m.self ? 'its own ' : m.nm + '’s ') + m.kind + ' ' + m.name)) + '. ';
  return { sig: sig, msg: 'Moving ' + who + ' from ' + from + ' to ' + to + '. ' + objs + prods + 'Select Move anyway to go ahead.' };
}
/* read the draft like today's readEditor, with plain errors instead of silent zeros */
function pedRead(type, d, P) {
  const data = {};
  for (const f of PED_SCHEMA[type]) {
    const k = f[0], label = f[1], kind = f[2];
    if (kind === 'text' || kind === 'area' || kind === 'code') { const v = String(d[k] == null ? '' : d[k]).trim(); data[k] = v === '' ? null : v; }
    else if (kind === 'number') {
      const raw = String(d[k] == null ? '' : d[k]).trim();
      if (raw === '') data[k] = null;
      else { const n = K.num(raw); if (n == null) return { err: label + ' must be a number, like 2.' }; data[k] = n; }
    } else if (kind === 'date') {
      const raw = String(d[k] == null ? '' : d[k]).trim();
      if (!raw) data[k] = null;
      else { const day = F.fromIso(raw); if (day == null) return { err: label + ' must be a date.' }; data[k] = day; }
    } else if (kind === 'owners' || kind === 'milestones' || kind === 'waits') data[k] = (d[k] || []).slice();
    /* the other initiatives a milestone is in (December 16, S-1 A): any that still exist, never its own Initiative */
    else if (kind === 'alsoIn') data[k] = RD.msInitIds({ alsoIn: d[k] || [] }).filter((x) => x !== d.initiativeId && pedHas(P, 'initiative', x));
    /* the initiative it sits under (I-1 A): one of its own division's, checked on save (pedParentProblem) */
    else if (kind === 'parentInit') data[k] = d[k] ? String(d[k]) : null;
    else if (kind === 'external') { data.external = !!d.external; data.partner = d.external && String(d.partner || '').trim() ? String(d.partner).trim() : null; }
    else if (kind === 'kind') data[k] = d[k] === 'biz' ? 'biz' : 'rd';
    else if (kind === 'orders') data[k] = pedOrdersOf(d, P);
    else if (kind === 'process') data[k] = d[k] ? String(d[k]) : null;
    else if (kind === 'ptype') data[k] = d[k] && typeof ORD !== 'undefined' && (ORD.isKind(d[k]) || d[k] === ORD.BY_MODEL) ? d[k] : null;
    /* a model's own type (December 7) counts only under a product whose type varies by model: under a one-type product
       it is left as it is (unused), never overriding the product's */
    else if (kind === 'mtype') { if (typeof ORD !== 'undefined' && ORD.isByModel(P, d.productId)) data[k] = ORD.isKind(d[k]) ? d[k] : null; }
    else if (kind === 'quarter') data[k] = d[k] ? String(d[k]) : null;
    else if (kind.indexOf('ref:') === 0) {
      const ent = kind.slice(4).replace('?', '');
      const v = d[k] || '';
      if (!/\?$/.test(kind) && !v) return { err: PLAN.list(P, ent).length ? 'Pick ' + pedA(label.toLowerCase()) + '.' : 'Add ' + pedA(ent) + ' first. Every ' + type + ' belongs to one.' };
      data[k] = v === '' ? null : v;
    }
  }
  if (data.modelId) data.productId = null;
  const nameKey = type === 'objective' ? 'statement' : 'name';
  if (!data[nameKey]) return { err: type === 'objective' ? 'Write the objective statement.' : 'Give the ' + type + ' a name.' };
  if (type === 'initiative' && data.plannedStart != null && data.plannedEnd != null && data.plannedEnd < data.plannedStart) return { err: 'The planned end is before the planned start.' };
  if (type === 'objective' && data.plannedStart != null && data.plannedEnd != null && data.plannedEnd < data.plannedStart) return { err: 'The planned end is before the planned start.' };
  return { data: data };
}
function pedSave(C, ctx) {
  const s = C.sheet();
  if (!s || s.kind !== 'ped.edit') return;
  if (!C.guard()) return;
  const type = s.data.type, id = s.data.id;
  if (id && type === 'objective' && SAFE.refuse(C, id)) return;
  const D = C.D, P = D.portfolio;
  const r = pedRead(type, s.d || {}, P);
  if (r.err) { C.sheetErr(r.err); return; }
  const data = r.data;
  if (type === 'objective') pedCollapseInherited(data, P);
  const misPre = type === 'initiative' && id ? pedMisfits(P, id, Object.assign({}, PLAN.byId(P, 'initiative', id) || {}, data)) : [];   // P-3 A, before the fit clears its own
  const fitMsg = type === 'initiative' ? pedFitInit(data, P) || pedFitMove(data, P, misPre) : '';   // P-1 A, P-2, P-3 A (December 17)
  if (type === 'initiative') { const bad = pedParentFix(P, id, data); if (bad) { C.sheetErr(bad); return; } }   // layered initiatives (December 16)
  let cleared = false, msg;
  pedDropUnset(data, id ? PLAN.byId(P, type, id) : null);
  /* layered OKRs, Above it: an objective keeps its link unless this sheet changed it (the link sheet may have changed
     it meanwhile); a new one under another gets it. undefined: leave it, null: none */
  let okrParent;
  if (type === 'objective' && typeof PLYR !== 'undefined') {
    const d1 = s.d || {};
    let d0 = {};
    try { d0 = JSON.parse(s.data.d0 || '{}'); } catch (e) { d0 = {}; }
    const same = (k) => JSON.stringify(d0[k] == null ? '' : d0[k]) === JSON.stringify(d1[k] == null ? '' : d1[k]);
    if (!id || !['okrParent', 'okrHow', 'okrKr'].every(same)) {
      const bad = PLYR.problem(C, id, d1);
      if (bad) { C.sheetErr(bad); return; }
      okrParent = PLYR.parentFor(C, id, d1);
    }
  }
  if (id && type === 'objective') {
    const stuck = pedOrdersStuck(D, PLAN.byId(P, type, id), data);
    if (stuck) { C.sheetErr(stuck); return; }
  }
  /* plan lock (December 8, L-8 and N-4): a locked objective's statement, quarter, planned dates and owners change with
     a reason, recorded in Plan history as its next version */
  let plkChk = null;
  if (id && type === 'objective' && typeof PLK !== 'undefined') {
    const rec0 = PLAN.byId(P, type, id);
    plkChk = rec0 ? PLK.objSaveCheck(C, rec0, Object.assign({}, rec0, data), (s.d || {}).plkReason) : null;
    if (plkChk && plkChk.err) { C.sheetErr(plkChk.err); return; }
  }
  if (id) {
    const rec = PLAN.byId(P, type, id);
    if (!rec) { C.sheetErr('This ' + type + ' was deleted, so it can’t be saved.'); return; }
    const merged = Object.assign({}, rec, data);
    if (type === 'objective' && pedReconcile(merged, P)) { data.productId = null; data.modelId = null; cleared = true; }
    const v = pedValidate(type, merged, P);
    if (v) { C.sheetErr(v); return; }
    const warn = pedMoveWarning(D, type, id, rec, data, misPre);
    if (warn && s.data.moveSig !== warn.sig) { C.setSheetData({ moveSig: warn.sig, moveMsg: warn.msg }); return; }
    const subMis = misPre.filter((m) => !m.self);   // P-3 A: the initiatives under it that the move cleared
    if (subMis.length) msg = 'Initiative saved. ' + (fitMsg ? fitMsg + ' ' : '') + F.list(subMis.map((m) => m.nm)) + (subMis.length > 1 ? ' now inherit' : ' now inherits') + ' from above.';
    else msg = fitMsg ? 'Initiative saved. ' + fitMsg : !cleared ? PLAN.ENT[type] + ' saved.' : (data.initiativeId !== rec.initiativeId
      ? 'Objective saved. Its product and model were cleared to match the new initiative.'
      : 'Objective saved. Its product and model didn\u2019t fit its initiative, so they were cleared and it inherits the initiative\u2019s again.');
    /* a product switching to Varies by model (December 7): its models and the order lines that read its type keep it */
    const sw = type === 'product' ? pedTypeSwitch(D, rec, data) : null;
    if (sw) msg = sw.msg;
    if (plkChk) msg += ' Recorded as v' + plkChk.next + ' in Plan history.';
    if (!C.mutate((DD) => {
      const r2 = PLAN.byId(DD.portfolio, type, id); if (!r2) return false;
      if (sw) sw.apply(DD);
      if (plkChk) PLK.objBefore(C, DD, plkChk, r2);   // the plan as it locked first, if not recorded yet
      /* an initiative moved to another division takes the initiatives under it along (December 16) */
      const moved = type === 'initiative' && data.divisionId !== undefined && data.divisionId !== r2.divisionId ? RD.initBranch(DD.portfolio, id) : null;
      Object.assign(r2, data);
      if (moved) (DD.portfolio.initiatives || []).forEach((x) => { if (moved[x.id] && x.id !== id) { x.divisionId = data.divisionId; if (misPre.some((m) => m.id === x.id)) { x.productId = null; x.modelId = null; } } });   // P-3 A
      if (okrParent !== undefined) { if (okrParent) r2.parent = okrParent; else delete r2.parent; }
      PTG.afterSave(DD, type, id, s.d || {}, PTG.who(C), ctx.today);
      if (plkChk) PLK.objAfter(C, DD, plkChk, id);
    }, { msg: msg })) return;
  } else {
    let newId;
    try { newId = pedAlloc(type, data, P); } catch (e) { C.sheetErr(pedAllocError(type, data)); return; }
    const rec = Object.assign({ id: newId }, data);
    if (okrParent) rec.parent = okrParent;
    if (type === 'objective' && pedReconcile(rec, P)) cleared = true;
    const v = pedValidate(type, rec, P);
    if (v) { C.sheetErr(v); return; }
    msg = cleared ? 'Objective added. Its product and model were cleared to match the initiative.' : PLAN.ENT[type] + ' added.';
    if (!C.mutate((DD) => { const key = PLAN.KEY[type]; DD.portfolio[key] = DD.portfolio[key] || []; DD.portfolio[key].push(rec); PTG.afterAdd(DD, type, newId, s.d || {}, PTG.who(C), ctx.today); }, { msg: msg })) return;
  }
  if ((C.state.sheets || []).length > 1) C.closeSheet(); else C.closeAllSheets();
}

/* ---------------------------------------------------------------- product types by model (December 7) */
/* the order lines of a product that read their type from it, having none of their own: lines from before types were
   stored (November 13), and lines brought in without one */
function pedLinesReading(D, productId) {
  const out = [];
  if (typeof ORD === 'undefined' || !D || !D.orders || !productId) return out;
  ORD.orderList(D.orders).forEach((o) => (o.lines || []).forEach((l) => { if (l && l.productId === productId && !ORD.isKind(l.kind)) out.push({ o: o, l: l }); }));
  return out;
}
/* Edit product's Product type: with Varies by model, its models and their types; switching, what saving does */
function pedTypeVM(C, ctx, s, d) {
  const P = ctx.P, id = s.data.id || '', rec = id ? PLAN.byId(P, 'product', id) : null;
  const was = rec ? (rec.kind === ORD.BY_MODEL ? ORD.BY_MODEL : ORD.isKind(rec.kind) ? rec.kind : '') : '';
  const now = d.kind === ORD.BY_MODEL ? ORD.BY_MODEL : ORD.isKind(d.kind) ? d.kind : '';
  const out = { hasModelTypes: false, modelTypes: [], hasNote: false, note: '' };
  const models = id ? ORD.modelsOf(P, id) : [];
  const start = was && was !== ORD.BY_MODEL ? was : '';   // the type models with none start as, when it switches
  if (now === ORD.BY_MODEL) {
    out.cls = 'ped-f wide';
    out.hint = 'Each model has its own type, set in Edit model. An order line takes its model’s type; with Any model, the type picked on the order.';
    out.modelTypes = models.map((m) => {
      const k = ORD.isKind(m.kind) ? m.kind : start;
      return { k: m.id, name: m.name || m.id, type: k ? ORD.KIND_WORD[k] : 'No type yet', cls: 'tag' + (k ? '' : ' muted') };
    });
    out.hasModelTypes = out.modelTypes.length > 0;
    if (!models.length) { out.hasNote = true; out.note = 'It has no models yet. Add them from its row in Structure, and give each its type in Edit model.'; }
  }
  if (rec && start && now === ORD.BY_MODEL) {
    const n = pedLinesReading(C.D, id).length, w = ORD.KIND_WORD[start];
    const bare = models.filter((m) => !ORD.isKind(m.kind)).length;
    out.hasNote = true;
    out.note = (n ? F.plural(n, 'order line') + ' take' + (n === 1 ? 's ' : ' ') + w + ' from this product today. Saving stores ' + w + ' on ' + (n === 1 ? 'it, so its order stays' : 'each, so those orders stay') + ' on the ' + w + ' page. ' : '')
      + (!models.length ? 'It has no models yet. Add them from its row in Structure, and give each its type in Edit model.'
        : bare === models.length ? 'Its models start as ' + w + ': change the ones that differ, in Edit model.'
        : bare ? 'Its models with no type of their own start as ' + w + ': change the ones that differ, in Edit model.'
        : 'Its models keep the types they had: change any in Edit model.');
  } else if (rec && was === ORD.BY_MODEL && now !== ORD.BY_MODEL) {
    out.hasNote = true;
    out.note = 'Its models keep their types, unused while it has one type. Order lines keep the types they were placed as.';
  }
  return out;
}
/* saving a product's switch from one type to Varies by model: its models with no type start as the type it had, and
   the order lines that read their type from it store it, so their orders stay on that type's page (Planning saves
   the Orders document for this). null: not that switch */
function pedTypeSwitch(D, rec, data) {
  if (!rec || typeof ORD === 'undefined' || data.kind !== ORD.BY_MODEL) return null;
  const was = ORD.isKind(rec.kind) ? rec.kind : '';
  if (!was) return null;
  const n = pedLinesReading(D, rec.id).length;
  return {
    msg: 'Product saved. Its type varies by model' + (n ? '; ' + F.plural(n, 'order line') + ' keep' + (n === 1 ? 's ' : ' ') + ORD.KIND_WORD[was] : '') + '.',
    apply: (DD) => {
      (DD.portfolio.models || []).forEach((m) => { if (m && m.productId === rec.id && !ORD.isKind(m.kind)) m.kind = was; });
      pedLinesReading(DD, rec.id).forEach((x) => { x.l.kind = was; });
    }
  };
}

/* ---------------------------------------------------------------- customer orders (November 9) */
/* the editor shows the box that fits the objective's division (Takes orders for business, Delivers orders and its
   products for R&D) and stores what the draft holds, so moving an objective to another division never drops a
   flag by itself: the apps read takes in Sales and delivers in Execution */
function pedOrdersOf(d, P) {
  const f = d.orders || {};
  const out = {};
  if (f.takes) out.takes = true;
  if (f.delivers) { out.delivers = true; out.productIds = (f.productIds || []).filter((x) => pedHas(P, 'product', x)); }
  return out.takes || out.delivers ? out : null;
}
/* a field the record never had stays off it when the editor leaves it empty (additive: no new null keys) */
function pedDropUnset(data, rec) {
  ['orders', 'orderProcessId', 'kind', 'parentId'].forEach((k) => { if (k in data && data[k] == null && !(rec && Object.prototype.hasOwnProperty.call(rec, k))) delete data[k]; });
  if ('alsoIn' in data && !(data.alsoIn || []).length && !(rec && Object.prototype.hasOwnProperty.call(rec, 'alsoIn'))) delete data.alsoIn;   // December 16
}
/* unticking waits until the objective has no open orders on that side */
function pedOrdersStuck(D, rec, data) {
  if (!rec || !('orders' in data) || !D.orders) return '';
  const was = ORD.flags(rec), now = ORD.flags({ orders: data.orders });
  const open = ORD.openOrdersOf(D.orders, rec.id);
  const n = (was.takes && !now.takes ? open.filter((o) => o.salesObjectiveId === rec.id).length : 0) + (was.delivers && !now.delivers ? open.filter((o) => o.deliveringObjectiveId === rec.id).length : 0);
  if (!n) return '';
  return 'Move its ' + F.plural(n, 'open order') + ' to another objective first' + (was.takes && !now.takes ? ' (Change order in Sales)' : ' (Change order in Sales, Delivered by)') + '.';
}
function pedOrdersVM(C, ctx, d, set) {
  const P = ctx.P;
  const f = d.orders || { takes: false, delivers: false, productIds: [] };
  const dv = PLAN.byId(P, 'division', d.divisionId);
  const biz = !!(dv && dv.kind === 'biz');
  const doc = C.D.orders;
  const procName = (pid) => { const p = doc && doc.processes && doc.processes[pid]; return p ? p.name : 'no order process'; };
  const q = d.quarter ? F.q(d.quarter) : 'its quarter';
  const toggle = (e) => {
    const on = !!(e && e.target ? e.target.checked : !(biz ? f.takes : f.delivers));
    const cur = C.draft().orders || { takes: false, delivers: false, productIds: [] };
    set({ orders: Object.assign({}, cur, biz ? { takes: on } : { delivers: on }) });
  };
  return {
    on: biz ? !!f.takes : !!f.delivers,
    word: biz ? 'Takes orders' : 'Delivers orders',
    desc: biz ? 'Adds an Orders tab to this objective in Sales. Orders entered there can count toward its key results.' : 'Adds an Orders tab to this objective in Execution, for orders of the products below.',
    toggle: toggle,
    showProducts: !biz && !!f.delivers,
    products: PLAN.byOrder(P.products || []).map((p) => ({
      label: p.name || p.id,
      sub: PLAN.nameOf(PLAN.byId(P, 'division', p.divisionId)) + ', ' + procName(p.orderProcessId),
      on: (f.productIds || []).indexOf(p.id) >= 0,
      toggle: (e) => {
        const cur = C.draft().orders || { takes: false, delivers: true, productIds: [] };
        const ids = (cur.productIds || []).filter((x) => x !== p.id);
        if (e && e.target ? e.target.checked : ids.length === (cur.productIds || []).length) ids.push(p.id);
        set({ orders: Object.assign({}, cur, { productIds: ids }) });
      }
    })),
    prodHint: 'When Sales adds an order for one of these products shipping in ' + q + ', this objective is suggested to deliver it.',
    note: 'Business objectives take orders; R&D objectives deliver them.'
  };
}

/* ---------------------------------------------------------------- delete */
function pedCascadeSet(P, ent, id) {
  const out = [];
  if (ent === 'unit') return out;
  if (ent === 'product') (P.models || []).filter((m) => m.productId === id).forEach((m) => out.push({ ent: 'model', id: m.id }));
  else if (ent === 'initiative') {
    /* the initiatives under it aren't deleted with it: they move up a level (December 16) */
    (P.objectives || []).filter((o) => o.initiativeId === id).forEach((o) => out.push({ ent: 'objective', id: o.id }));
    (P.milestones || []).filter((m) => m.initiativeId === id && pedMsAllGone(m, { [id]: 1 })).forEach((m) => out.push({ ent: 'milestone', id: m.id }));
  } else if (ent === 'division') {
    (P.products || []).filter((p) => p.divisionId === id).forEach((p) => {
      out.push({ ent: 'product', id: p.id });
      (P.models || []).filter((m) => m.productId === p.id).forEach((m) => out.push({ ent: 'model', id: m.id }));
    });
    const inits = (P.initiatives || []).filter((i) => i.divisionId === id);
    const goneI = {}; inits.forEach((i) => { goneI[i.id] = 1; });
    inits.forEach((i) => {
      out.push({ ent: 'initiative', id: i.id });
      (P.objectives || []).filter((o) => o.initiativeId === i.id).forEach((o) => out.push({ ent: 'objective', id: o.id }));
      (P.milestones || []).filter((m) => m.initiativeId === i.id && pedMsAllGone(m, goneI)).forEach((m) => out.push({ ent: 'milestone', id: m.id }));
    });
    (P.objectives || []).filter((o) => o.divisionId === id && !inits.some((i) => i.id === o.initiativeId)).forEach((o) => out.push({ ent: 'objective', id: o.id }));
  }
  const seen = {};
  return out.filter((x) => { const k = x.ent + ':' + x.id; if (seen[k]) return false; seen[k] = 1; return true; });
}
/* a milestone goes with its initiatives only when every initiative it is in goes (December 16, S-1 A); one it shares
   with another stays in that one */
function pedMsAllGone(m, goneInits) { return RD.msInitIds(m).every((x) => !!goneInits[x]); }
/* remove the records, then clean every reference to them (today left targets, readings, pause
   records, edges and dangling parent ids behind) */
function pedDeleteData(P, targets) {
  const del = {};
  targets.forEach((t) => { (del[t.ent] = del[t.ent] || {})[t.id] = 1; });
  const gone = (ent, v) => v != null && !!(del[ent] && del[ent][v]);
  /* layered initiatives (December 16): one under a deleted initiative moves up a level, under the nearest initiative above
     it that stays, else directly under its division */
  const upOf = {};
  (P.initiatives || []).forEach((i) => { if (gone('initiative', i.id)) { const up = RD.initParentOf(P, i); upOf[i.id] = up ? up.id : null; } });
  const keptUp = (pid) => { const seen = {}; while (pid && gone('initiative', pid) && !seen[pid]) { seen[pid] = 1; pid = upOf[pid]; } return pid && !gone('initiative', pid) ? pid : null; };
  Object.keys(del).forEach((ent) => { const key = PLAN.KEY[ent]; if (P[key]) P[key] = P[key].filter((r) => !del[ent][r.id]); });
  (P.divisions || []).forEach((d) => { if (gone('unit', d.unitId)) d.unitId = null; });
  (P.products || []).forEach((p) => { if (gone('division', p.divisionId)) p.divisionId = null; });
  (P.models || []).forEach((m) => { if (gone('product', m.productId)) m.productId = null; });
  (P.initiatives || []).forEach((i) => {
    if (gone('division', i.divisionId)) i.divisionId = null;
    if (gone('product', i.productId)) i.productId = null;
    if (gone('model', i.modelId)) i.modelId = null;
    if (i.parentId && gone('initiative', i.parentId)) i.parentId = keptUp(i.parentId);   // up a level
  });
  /* a milestone keeps the initiatives it is in that stay; one whose own initiative goes moves to the first of them */
  (P.milestones || []).forEach((m) => {
    if (Array.isArray(m.alsoIn) && m.alsoIn.some((x) => gone('initiative', x))) m.alsoIn = m.alsoIn.filter((x) => !gone('initiative', x));
    if (gone('initiative', m.initiativeId)) {
      const next = (m.alsoIn || []).find((x) => x && x !== m.initiativeId);
      if (next) { m.initiativeId = next; m.alsoIn = m.alsoIn.filter((x) => x !== next); } else m.initiativeId = null;
    }
  });
  (P.objectives || []).forEach((o) => {
    if (gone('division', o.divisionId)) o.divisionId = null;
    if (gone('initiative', o.initiativeId)) o.initiativeId = null;
    if (gone('product', o.productId)) o.productId = null;
    if (gone('model', o.modelId)) o.modelId = null;
    if (o.milestoneIds) o.milestoneIds = o.milestoneIds.filter((x) => !gone('milestone', x));
  });
  const deadK = {};
  if (P.kpis) P.kpis = P.kpis.filter((k) => {
    const g = (k.hostType === 'initiative' && gone('initiative', k.hostId)) || (k.hostType === 'milestone' && gone('milestone', k.hostId)) || (k.hostType === 'product' && gone('product', k.hostId));
    if (g) deadK[k.id] = 1;
    return !g;
  });
  if (P.kpiUpdates) P.kpiUpdates = P.kpiUpdates.filter((u) => !deadK[u.kpiId]);
  if (P.milestoneState) P.milestoneState = P.milestoneState.filter((x) => !gone('milestone', x.milestoneId));
  if (P.commitState) P.commitState = P.commitState.filter((x) => !(x && gone(x.kind, x.itemId)));   // tentative goals (December 4)
  if (P.objectiveEdges) P.objectiveEdges = P.objectiveEdges.filter((e) => !gone('objective', e.fromObj) && !gone('objective', e.toObj));
  (P.objectives || []).forEach((o) => { if (o.parent && typeof o.parent === 'object' && gone('objective', o.parent.objectiveId)) delete o.parent; });   // layered OKRs: to the top level
  if (P.milestoneEdges) P.milestoneEdges = P.milestoneEdges.filter((e) => !gone('milestone', e.fromMs) && !gone('milestone', e.toMs));
  if (P.composition) P.composition = P.composition.filter((c) => !gone('model', c.parent) && !gone('model', c.child));
}
/* the plan lock (December 8, mods/plk): the objectives a delete takes whose deletion is recorded, locked or unlocked
   for re-planning ([] without the module) */
function pedLocked(C, ids) {
  return typeof PLK !== 'undefined' && ids.length ? PLK.delCheck(C, ids) : [];
}
function pedRunDelete(C, type, id, cascade, reason) {
  const P = C.D.portfolio;
  const kids = cascade ? pedCascadeSet(P, type, id) : [];
  const targets = kids.concat([{ ent: type, id: id }]);
  /* an objective that has ended is kept, on its own or with what holds it, until it's reopened (December 21, D-3) */
  const ended = targets.filter((t) => t.ent === 'objective' && SAFE.endOf(C, t.id)).map((t) => PLAN.byId(P, 'objective', t.id)).filter(Boolean);
  if (ended.length) {
    const one = ended.length === 1;
    const say = type === 'objective' ? SAFE.endedText(C, id) : F.list(ended.map((o) => '“' + PLAN.nameOf(o) + '”')) + (one ? ' has ended, so it' : ' have ended, so they') + ' can’t be deleted with this ' + type
      + '. Reopen ' + (one ? 'it' : 'them') + ' first, or delete the ' + type + ' only, which keeps ' + (one ? 'it.' : 'them.');
    if (C.sheet()) C.sheetErr(say); else C.toast(say, 'info');
    return;
  }
  /* a locked objective deletes with a reason, recorded as its Deleted version (Corey, December 8, 14:50); reached
     from the plain confirm (it locked since), the delete sheet asks for one */
  const locked = pedLocked(C, targets.filter((t) => t.ent === 'objective').map((t) => t.id));
  const why = String(reason || '').trim();
  if (locked.length && !why) {
    const top = C.sheet();
    if (top && top.kind === 'ped.delete') { C.sheetErr(PLK.delErr(locked)); return; }
    if (top) C.pushSheet('ped.delete', { type: type, id: id }, {}); else C.openSheet('ped.delete', { type: type, id: id }, {});
    return;
  }
  const n = targets.length - 1;
  const msg = PLAN.ENT[type] + (n > 0 ? ' and ' + F.plural(n, 'item') + ' deleted.' : ' deleted.') + (locked.length ? PLK.delMsg(locked) : '');
  const ok = C.mutate((D) => {
    if (locked.length) PLK.delRecord(C, D, locked, why);   // before the records go: the snapshot reads the objective
    pedDeleteData(D.portfolio, targets);
  }, { msg: msg });
  if (!ok) return;
  /* close the delete sheet, and any editor or lineage of something that no longer exists */
  const live = (C.state.sheets || []).filter((s) => {
    if (s.kind === 'ped.delete') return false;
    const t = s.data && s.data.type, i = s.data && s.data.id;
    if ((s.kind === 'ped.edit' || s.kind === 'ped.lineage') && i && !PLAN.byId(C.D.portfolio, t, i)) return false;
    if (s.kind === 'ped.target' && s.data && s.data.hostId && !PLAN.byId(C.D.portfolio, s.data.hostType, s.data.hostId)) return false;
    if (s.kind === 'pov.detail' && s.data && s.data.id && !PLAN.byId(C.D.portfolio, s.data.type, s.data.id)) return false;
    return true;
  });
  C.setState({ sheets: live, menu: '' });
}
/* take a milestone out of one of the initiatives it is in (December 16, S-1 A): out of its own, it moves to the next */
function pedTakeOut(C, msId, initId) {
  const P = C.D.portfolio, m = PLAN.byId(P, 'milestone', msId), ini = PLAN.byId(P, 'initiative', initId);
  if (!m || RD.msInitIds(m).length < 2 || !RD.msInInit(m, initId)) return;
  const ok = C.mutate((D) => {
    const r = PLAN.byId(D.portfolio, 'milestone', msId);
    if (!r) return false;
    const rest = RD.msInitIds(r).filter((x) => x !== initId);
    r.initiativeId = rest[0];
    r.alsoIn = rest.slice(1);
  }, { msg: 'Milestone taken out of ' + PLAN.nameOf(ini) + '.' });
  if (ok) C.setState({ sheets: (C.state.sheets || []).filter((s) => s.kind !== 'ped.delete'), menu: '' });
}
function pedDel(C, ctx, type, id, opts) {
  if (!PED_SCHEMA[type]) return;
  if (!C.guard()) return;
  if (type === 'objective' && SAFE.refuse(C, id)) return;
  const P = C.D.portfolio;
  const rec = PLAN.byId(P, type, id);
  if (!rec) return;
  const name = PLAN.nameOf(rec);
  /* a milestone in more than one initiative, deleted from one of its rows: out of that one, or everywhere */
  const at = opts && opts.at;
  if (type === 'milestone' && at && RD.msInitIds(rec).length > 1 && RD.msInInit(rec, at)) {
    const data = { type: type, id: id, at: at };
    if (C.sheet()) C.pushSheet('ped.delete', data, {}); else C.openSheet('ped.delete', data, {});
    return;
  }
  if (type === 'unit') {
    const members = (P.divisions || []).filter((d) => (d.unitId || null) === id);
    C.confirm({
      title: 'Delete unit ' + name + '?',
      body: members.length ? F.plural(members.length, 'division') + ' in this unit will become Unassigned. They are not deleted.' : 'This can’t be undone.',
      ok: 'Delete unit', danger: true, onOk: () => pedRunDelete(C, type, id, false)
    });
    return;
  }
  const kids = pedCascadeSet(P, type, id);
  const data = { type: type, id: id };
  if (!kids.length && !(type === 'objective' && pedLocked(C, [id]).length)) {
    C.confirm({ title: 'Delete ' + name + '?', body: 'This can’t be undone.' + pedUnderNote(P, type, id) + pedSharedNote(P, type, id) + pedGoesOnNote(P, type, rec), ok: 'Delete ' + type, danger: true, onOk: () => pedRunDelete(C, type, id, false) });
    return;
  }
  /* nested items to delete or keep, or a locked objective (the sheet asks why) */
  if (C.sheet()) C.pushSheet('ped.delete', data, {}); else C.openSheet('ped.delete', data, {});
}

/* ---------------------------------------------------------------- milestone status */
function pedMilestoneStatus(C, ctx, msId, status, note) {
  if (!C.guard()) return;
  const ms = PLAN.byId(C.D.portfolio, 'milestone', msId);
  if (!ms) return;
  if (status === 'achieved' || status === 'open') {
    const day = C.today();
    C.mutate((D) => { const m = PLAN.byId(D.portfolio, 'milestone', msId); if (!m) return false; m.completedDate = status === 'achieved' ? day : null; }, { msg: status === 'achieved' ? 'Milestone marked achieved.' : 'Milestone reopened.' });
    return;
  }
  if (status !== 'paused' && status !== 'deprioritized' && status !== 'active') return;
  const day = C.today();
  const msg = status === 'active' ? 'Milestone resumed.' : 'Milestone ' + (status === 'paused' ? 'paused' : 'deprioritized') + '.';
  C.mutate((D) => { D.portfolio.milestoneState = RD.setMilestoneState(D.portfolio.milestoneState, msId, status, day, note || ''); }, { msg: msg });
}

/* ---------------------------------------------------------------- lineage */
/* the lineage stacks over whatever is open (an editor keeps its draft; Back returns to it) */
function pedLineage(C, ctx, type, id) {
  if (!PED_TAG[type]) return;
  if (!PLAN.byId(C.D.portfolio, type, id)) return;
  const data = { type: type, id: id };
  if (C.sheet()) C.pushSheet('ped.lineage', data, {});
  else C.openSheet('ped.lineage', data, {});
}

/* ---------------------------------------------------------------- shared row helpers */
function pedSubCount(D, ent, r) {
  const P = D.portfolio;
  if (ent === 'division') return F.list([F.plural((P.products || []).filter((p) => p.divisionId === r.id).length, 'product'), F.plural((P.initiatives || []).filter((i) => i.divisionId === r.id).length, 'initiative'), F.plural((P.objectives || []).filter((o) => o.divisionId === r.id).length, 'objective')]);
  if (ent === 'product') return F.plural((P.models || []).filter((m) => m.productId === r.id).length, 'model') + ', ' + F.plural((P.objectives || []).filter((o) => o.productId === r.id).length, 'objective');
  if (ent === 'model') return F.plural((P.objectives || []).filter((o) => o.modelId === r.id).length, 'objective');
  if (ent === 'initiative') {
    const nSub = RD.initChildren(P, r.id).length;   // layered initiatives (December 16)
    return F.plural((P.milestones || []).filter((m) => RD.msInInit(m, r.id)).length, 'milestone') + ', ' + F.plural((P.objectives || []).filter((o) => o.initiativeId === r.id).length, 'objective') + (nSub ? ', ' + F.plural(nSub, 'initiative') + ' under it' : '');
  }
  if (ent === 'milestone') return F.plural((P.objectives || []).filter((o) => (o.milestoneIds || []).indexOf(r.id) >= 0).length, 'objective') + ' linked';
  if (ent === 'objective') {
    const doc = PLAN.docOf(D, r.divisionId);
    if (doc) {
      const k = (doc.keyResults || []).filter((x) => x.objectiveId === r.id).length;
      const g = (doc.stageGates || []).filter((x) => x.objectiveId === r.id).length;
      const ns = pedSets(doc, r.id).length;
      return F.plural(k, 'key result') + ', ' + F.plural(g, 'gate') + (ns > 1 ? ', ' + F.plural(ns, 'workstream') : '');
    }
    return r.quarter ? F.q(r.quarter) : '';
  }
  return '';
}
function pedSets(doc, objId) {
  return ((doc && doc.stageGateSets) || []).filter((s) => s.objectiveId === objId).slice().sort((a, b) => ((a.order || 0) - (b.order || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
}
/* today's planGroupGates: gates by workstream (set), due-date order; orphans in "Ungrouped" */
function pedGateGroups(doc, objId) {
  const byDue = (a, b) => { const pa = a.plannedDate == null ? Infinity : a.plannedDate, pb = b.plannedDate == null ? Infinity : b.plannedDate; return (pa - pb) || String(a.name || '').localeCompare(String(b.name || '')) || String(a.id).localeCompare(String(b.id)); };
  const gates = ((doc && doc.stageGates) || []).filter((g) => g.objectiveId === objId);
  const sets = pedSets(doc, objId);
  const groups = sets.map((st) => ({ set: st, gates: gates.filter((g) => g.setId === st.id).slice().sort(byDue) }));
  const valid = {};
  sets.forEach((st) => { valid[st.id] = 1; });
  const orphans = gates.filter((g) => !valid[g.setId]).slice().sort(byDue);
  if (orphans.length) groups.push({ set: { id: '__ung__:' + objId, name: 'Ungrouped' }, gates: orphans });
  return groups;
}
function pedHasKids(D, ent, id) {
  const P = D.portfolio;
  if (ent === 'division') return (P.initiatives || []).some((i) => i.divisionId === id) || (P.products || []).some((p) => p.divisionId === id);
  if (ent === 'initiative') return (P.milestones || []).some((m) => RD.msInInit(m, id)) || (P.objectives || []).some((o) => o.initiativeId === id) || RD.initChildren(P, id).length > 0;
  if (ent === 'product') return (P.models || []).some((m) => m.productId === id);
  if (ent === 'objective') {
    const o = PLAN.byId(P, 'objective', id);
    const doc = o ? PLAN.docOf(D, o.divisionId) : null;
    if (!doc) return false;
    return (doc.keyResults || []).some((k) => k.objectiveId === id) || (doc.stageGates || []).some((g) => g.objectiveId === id);
  }
  return false;
}
/* a model's conformance, the mean of its specifications, as Product spec's model page scores it (December 16): over
   C.modelMap, the portfolio, its division's Product spec document and Execution's documents */
function pedModelDiv(D, modelId) {
  const P = D.portfolio, m = PLAN.byId(P, 'model', modelId), p = m ? PLAN.byId(P, 'product', m.productId) : null;
  return p ? p.divisionId : null;
}
function pedModelConf(C, modelId) { return RD.objectiveScore(modelId, C.modelMap(pedModelDiv(C.D, modelId))); }
function pedSpecMeta(D, modelId) {
  const P = D.portfolio;
  const m = PLAN.byId(P, 'model', modelId);
  const p = m ? PLAN.byId(P, 'product', m.productId) : null;
  const sd = p ? (D.spec || {})['SPEC-' + p.divisionId] : null;
  return (sd && sd.modelSpec && sd.modelSpec[modelId]) || {};
}

/* ---------------------------------------------------------------- view models */
function pedFieldsVM(C, ctx, s) {
  const P = ctx.P, d = s.d || {}, type = s.data.type;
  const set = (patch) => C.setDraft(patch);
  const fields = [];
  PED_SCHEMA[type].forEach((f) => {
    const k = f[0], label = f[1], kind = f[2];
    const fl = { key: k, label: label, v: d[k] == null ? '' : d[k], cls: 'ped-f', hasTag: false, hasHint: false, hint: '', placeholder: '', hasModelTypes: false, modelTypes: [], hasNote: false, note: '',
      isText: false, isTextRest: false, first: false, isArea: false, isNum: false, isDate: false, isSel: false, isKind: false, isChecks: false, isOrders: false, ord: null, isExt: false, ext: null, disabled: false, opts: [], checks: [], segs: [], noChecks: false, emptyChecks: '',
      on: (e) => set({ [k]: e && e.target ? e.target.value : '' }) };
    if (kind === 'text' || kind === 'code') {
      fl.isText = true;
      if (kind === 'code') { fl.hasHint = true; fl.hint = 'Optional. Numbers this product’s milestones, like TS-01. Left blank, a code is made from the name.'; }
      if (k === 'statement') { fl.cls = 'ped-f wide'; fl.placeholder = 'e.g. Qualify the 10-cell short stack for durability testing'; }
      if (k === 'name') fl.cls = 'ped-f wide';
    } else if (kind === 'area') { fl.isArea = true; fl.cls = 'ped-f wide'; }
    else if (kind === 'number') {
      fl.isNum = true; fl.cls = 'ped-f narrow';
      if (k === 'order') { fl.hasHint = true; fl.hint = 'Lower numbers list first; blank lists last.'; }
    } else if (kind === 'date') {
      fl.isDate = true;
      if (k === 'completedDate') { fl.hasHint = true; fl.hint = 'Setting it marks the milestone achieved.'; }
    } else if (kind === 'kind') {
      fl.isKind = true;
      fl.segs = [['rd', 'R&D'], ['biz', 'Business']].map((x) => ({ label: x[1], on: (d.kind || 'rd') === x[0] ? 'true' : 'false', pick: () => set({ kind: x[0] }) }));
      fl.hasHint = true; fl.hint = 'R&D divisions are executed in Execution; Business divisions in Sales.';
    } else if (kind === 'orders') {
      fl.isOrders = true; fl.cls = 'ped-f wide';
      fl.ord = pedOrdersVM(C, ctx, d, set);
    } else if (kind === 'process') {
      fl.isSel = true;
      const doc = C.D.orders;
      const procs = doc && doc.processes ? ORD.processList(doc) : [];
      fl.opts = [{ v: '', label: procs.length ? 'None' : 'No order processes loaded' }].concat(procs.map((p) => ({ v: p.id, label: p.name || p.id })));
      if (d.orderProcessId && !procs.some((p) => p.id === d.orderProcessId)) fl.opts.push({ v: d.orderProcessId, label: 'A process that no longer exists' });
      fl.hasHint = true; fl.hint = 'New orders for this product start with it. Sales can switch it on an order until technical agrees. Processes are edited in Sales settings.';
    } else if (kind === 'ptype') {
      fl.isSel = true;
      fl.opts = [{ v: '', label: 'No type yet' }].concat((typeof ORD !== 'undefined' ? ORD.KINDS : []).map((x) => ({ v: x[0], label: x[1] })), typeof ORD !== 'undefined' ? [{ v: ORD.BY_MODEL, label: 'Varies by model' }] : []);
      fl.hasHint = true; fl.hint = 'Sets what an order line asks for, and the PO number’s type code. With none, orders read as before.';
      if (typeof ORD !== 'undefined') Object.assign(fl, pedTypeVM(C, ctx, s, d));
    } else if (kind === 'mtype') {
      /* a model's type (December 7): its own when its product's type varies by model, else its product's, shown */
      fl.isSel = true;
      const pr = PLAN.byId(P, 'product', d.productId);
      if (typeof ORD !== 'undefined' && ORD.isByModel(P, d.productId)) {
        fl.opts = [{ v: '', label: 'No type yet' }].concat(ORD.KINDS.map((x) => ({ v: x[0], label: x[1] })));
        fl.hasHint = true; fl.hint = 'Its product’s type varies by model: an order line for this model takes this type, its build spec and its PO number’s type code.';
      } else {
        const pk = typeof ORD !== 'undefined' ? ORD.productKind(P, d.productId) : '';
        fl.v = pk; fl.disabled = true;
        fl.opts = [{ v: pk, label: pk ? ORD.KIND_WORD[pk] : 'No type yet' }];
        fl.hasHint = true; fl.hint = (pr ? 'From its product, ' + (pr.name || pr.id) + '. ' : '') + 'A model has its own type only when its product’s type varies by model (Edit product).';
      }
    } else if (kind === 'quarter') {
      fl.isSel = true;
      const list = RD.quarterList(PLAN.quarters(P), F.dateOf(ctx.today).getUTCFullYear(), 1, 2);
      if (d.quarter && list.indexOf(d.quarter) < 0) list.push(d.quarter);
      fl.opts = [{ v: '', label: 'None' }].concat(list.map((q) => ({ v: q, label: F.q(q) })));
      fl.on = (e) => {
        const q = e && e.target ? e.target.value : '';
        const r = RD.quarterRange(q);
        set(r ? { quarter: q, plannedStart: r.start, plannedEnd: r.end } : { quarter: q });
      };
      fl.hasHint = true; fl.hint = 'Picking a quarter fills the planned dates; you can still change them.';
      /* one still open from a quarter that is over: moved by hand, that quarter has no result for it (December 22, mods/qc) */
      const was = s.data.id ? PLAN.byId(P, 'objective', s.data.id) : null;
      if (was && RD.quarterIndex(was.quarter) != null && was.quarter < F.qOfDay(ctx.today) && !SAFE.endOf(C, was.id)) fl.hint = F.q(was.quarter) + ' is over. Close it on the Overview tab instead: that keeps its ' + F.q(was.quarter) + ' score, and what’s left continues in the current quarter.';
    } else if (kind === 'owners') {
      fl.isChecks = true; fl.cls = 'ped-f wide';
      const cur = (d.owner || []).slice();
      const users = ((C.D.roster && C.D.roster.users) || []);
      const known = users.filter((u) => !u.disabled && u.email).map((u) => u.email);
      const extra = [];
      (P.objectives || []).forEach((o) => RD.ownersOf(o).forEach((v) => { if (known.indexOf(v) < 0 && extra.indexOf(v) < 0) extra.push(v); }));
      cur.forEach((v) => { if (known.indexOf(v) < 0 && extra.indexOf(v) < 0) extra.push(v); });
      const toggle = (email) => (e) => {
        const on = !!(e && e.target ? e.target.checked : cur.indexOf(email) < 0);
        const now = (C.draft().owner || []).filter((x) => x !== email);
        if (on) now.push(email);
        set({ owner: now });
      };
      fl.checks = known.map((em) => ({ label: F.name(em), sub: em, on: cur.indexOf(em) >= 0, toggle: toggle(em) }))
        .concat(extra.map((em) => ({ label: em, sub: 'not in the roster', on: cur.indexOf(em) >= 0, toggle: toggle(em) })));
      fl.noChecks = !fl.checks.length; fl.emptyChecks = 'No people in the roster yet.';
    } else if (kind === 'waits') {
      /* the milestones it can't start before (December 15, E-4 A): any but those it links, whose dates follow its end;
         external ones first */
      fl.isChecks = true; fl.cls = 'ped-f wide';
      const cur = (d.waitsFor || []).slice();
      const all = (P.milestones || []).filter((m) => (d.milestoneIds || []).indexOf(m.id) < 0);
      fl.checks = all.filter((m) => m.external).concat(all.filter((m) => !m.external)).map((m) => {
        const ini = PLAN.byId(P, 'initiative', m.initiativeId);
        return {
          label: m.name || m.id,
          sub: (m.external ? 'External, ' + (m.partner || 'a partner') : (ini ? ini.name : 'No initiative')) + ', ' + (m.completedDate != null ? (m.external ? 'delivered ' : 'reached ') + F.dayY(m.completedDate) : m.plannedDate != null ? F.dayY(m.plannedDate) : 'no date'),
          on: cur.indexOf(m.id) >= 0,
          toggle: (e) => {
            const on = !!(e && e.target ? e.target.checked : cur.indexOf(m.id) < 0);
            const now = (C.draft().waitsFor || []).filter((x) => x !== m.id);
            if (on) now.push(m.id);
            set({ waitsFor: now });
          }
        };
      });
      fl.noChecks = !fl.checks.length; fl.emptyChecks = 'No milestones to wait on yet.';
      fl.hasHint = true; fl.hint = 'It can’t start before these are in hand: its start, and so its projected end, moves with them.';
    } else if (kind === 'parentInit') {
      /* layered initiatives (December 16, I-1 A): under another initiative of its division, as many levels deep as needed;
         never under itself or one under it. Listed as the division's tree, each with the one it sits under. */
      fl.isSel = true; fl.cls = 'ped-f wide';
      const me = s.data && s.data.id, br = me ? RD.initBranch(P, me) : {};
      const dv = PLAN.byId(P, 'division', d.divisionId);
      const tree = pedInitTree(P, d.divisionId).filter((x) => !br[x.id]);
      if (d.parentId && !tree.some((x) => x.id === d.parentId)) fl.v = '';   // another division's (Division changed): none
      fl.opts = [{ v: '', label: 'Nothing: directly under ' + (dv ? dv.name : 'its division') }].concat(tree.map((x) => {
        const up = RD.initParentOf(P, x);
        return { v: x.id, label: (x.name || x.id) + (up ? ', under ' + (up.name || up.id) : '') };
      }));
      fl.hasHint = true; fl.hint = 'Drawn under that initiative on the Gantt, with one ring more. Its dates and objectives count toward each initiative above it.';
      fl.on = (e) => { const v = e && e.target ? e.target.value : ''; set(Object.assign({ parentId: v }, pedInhRedo(type, Object.assign({}, C.draft(), { parentId: v }), P))); };   // what it inherits follows (December 17)
    } else if (kind === 'alsoIn') {
      /* a milestone in more than one initiative (December 16, S-1 A, S-4 A): the others it is in, of any division */
      fl.isChecks = true; fl.cls = 'ped-f wide';
      const cur = (d.alsoIn || []).slice();
      fl.checks = (P.initiatives || []).filter((i) => i.id !== d.initiativeId).map((i) => {
        const dv = PLAN.byId(P, 'division', i.divisionId);
        return {
          label: i.name || i.id,
          sub: (dv ? dv.name || dv.id : 'No division') + (i.plannedStart != null && i.plannedEnd != null ? ', ' + F.dayY(i.plannedStart) + ' to ' + F.dayY(i.plannedEnd) : ''),
          on: cur.indexOf(i.id) >= 0,
          toggle: (e) => {
            const on = !!(e && e.target ? e.target.checked : cur.indexOf(i.id) < 0);
            const now = (C.draft().alsoIn || []).filter((x) => x !== i.id);
            if (on) now.push(i.id);
            set({ alsoIn: now });
          }
        };
      });
      fl.noChecks = !fl.checks.length; fl.emptyChecks = 'No other initiatives yet.';
      fl.hasHint = true; fl.hint = 'One milestone, listed under each of these too, with the same date, status and partner. It counts in each one’s dates and Export timeline.';
    } else if (kind === 'external') {
      /* external milestones (December 15, E-1 A): the tick, and the partner's name once ticked */
      fl.isExt = true; fl.cls = 'ped-f wide';
      fl.ext = { on: !!d.external, word: 'Delivered by an external partner', desc: 'A supplier, customer or other partner delivers it, not our team. It is ringed on the Gantt and tagged External.',
        showPartner: !!d.external, partner: d.partner || '',
        toggle: (e) => set({ external: e && e.target ? !!e.target.checked : !d.external }),
        onPartner: (e) => set({ partner: e && e.target ? e.target.value : '' }) };
    } else if (kind === 'milestones') {
      fl.isChecks = true; fl.cls = 'ped-f wide';
      const cur = (d.milestoneIds || []).slice();
      const waits = d.waitsFor || [];   // the milestones it starts after aren't offered: a loop (December 15)
      const mine = (P.milestones || []).filter((m) => RD.msInInit(m, d.initiativeId) && waits.indexOf(m.id) < 0);
      const rest = (P.milestones || []).filter((m) => !RD.msInInit(m, d.initiativeId) && waits.indexOf(m.id) < 0);
      fl.checks = mine.concat(rest).map((m) => {
        const inis = RD.msInitIds(m).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean);   // every initiative it is in (December 16)
        return {
          label: m.name || m.id,
          sub: (m.external ? 'External, ' + (m.partner || 'a partner') + ', ' : '') + (inis.length ? F.list(inis.map((x) => x.name)) : 'No initiative') + ', ' + (m.plannedDate != null ? F.dayY(m.plannedDate) : 'no date'),
          on: cur.indexOf(m.id) >= 0,
          toggle: (e) => {
            const on = !!(e && e.target ? e.target.checked : cur.indexOf(m.id) < 0);
            const now = (C.draft().milestoneIds || []).filter((x) => x !== m.id);
            if (on) now.push(m.id);
            set({ milestoneIds: now });
          }
        };
      });
      fl.noChecks = !fl.checks.length; fl.emptyChecks = 'No milestones yet. Add them to an initiative first.';
      fl.hasHint = true; fl.hint = 'A linked milestone’s date follows this objective’s projected end.';
    } else if (kind.indexOf('ref:') === 0) {
      fl.isSel = true;
      const ent = kind.slice(4).replace('?', '');
      const opt = /\?$/.test(kind);
      let list = PLAN.list(P, ent);
      if (ent === 'model' && d.productId) list = list.filter((m) => m.productId === d.productId);
      /* P-2 (December 17): under another initiative, any product of its division (the one it sits under is in it), and their models */
      const subDiv = type === 'initiative' && d.parentId && (ent === 'product' || ent === 'model') ? d.divisionId : null;
      if (subDiv) list = list.filter((r) => { const p = ent === 'product' ? r : PLAN.byId(P, 'product', r.productId); return !!p && p.divisionId === subDiv; });
      /* P-3 A: one of another division's, left by a move, shows as cleared when saved */
      const rec0 = type === 'initiative' && s.data.id && (ent === 'product' || ent === 'model') ? PLAN.byId(P, 'initiative', s.data.id) : null;
      const moving = !!(rec0 && d.divisionId && rec0.divisionId !== d.divisionId);
      const stale = (subDiv || moving) && d[k] && !d._inh && pedOtherDiv(P, ent === 'product' ? { productId: d[k] } : { modelId: d[k] }, d.divisionId) ? PLAN.byId(P, ent, d[k]) : null;
      if (stale) list = list.filter((r) => r.id !== stale.id);
      const upC = subDiv && k === 'productId' ? RD.initClassOf(P, PLAN.byId(P, 'initiative', d.parentId) || {}) : null;
      const upNm = upC && upC.kind === 'model' ? PLAN.nameOf(PLAN.byId(P, 'model', upC.modelId)) : upC && upC.kind === 'product' ? PLAN.nameOf(PLAN.byId(P, 'product', upC.productId)) : '';
      const lab = (r) => {
        if (ent === 'initiative') { const dv = PLAN.byId(P, 'division', r.divisionId); return r.name + (dv ? ' (' + dv.name + ')' : ''); }
        if (ent === 'model') { const p = PLAN.byId(P, 'product', r.productId); return (p ? p.name + ', ' : '') + r.name; }
        return PLAN.nameOf(r);
      };
      fl.opts = (opt ? [{ v: '', label: upNm ? 'None: inherit ' + upNm : 'None' }] : []).concat(list.map((r) => ({ v: r.id, label: lab(r) })))
        .concat(stale ? [{ v: stale.id, label: lab(stale) + ', cleared when saved' }] : []);
      if (!opt && !list.length) { fl.opts = [{ v: '', label: 'No ' + ent + 's yet' }]; fl.disabled = true; fl.hasHint = true; fl.hint = 'Add ' + pedA(ent) + ' first.'; }
      if (k === 'productId' || k === 'modelId') {
        fl.hasTag = true;
        if (d._inh) { fl.hasHint = true; fl.hint = k === 'productId' ? pedInhHint(type, d, P) : ''; fl.hasHint = !!fl.hint; }
        else if ((subDiv || moving) && k === 'productId') { fl.hint = pedOwnHint(P, d); fl.hasHint = !!fl.hint; }   // P-2, P-3 A
      }
      if (k === 'productId') fl.on = (e) => {
        const v = e && e.target ? e.target.value : '';
        const dm = C.draft().modelId;
        const keep = dm && (P.models || []).some((m) => m.id === dm && m.productId === v);
        set({ productId: v, modelId: keep ? dm : '', _inh: false });
      };
      if (k === 'modelId') fl.on = (e) => {
        const v = e && e.target ? e.target.value : '';
        const m = PLAN.byId(P, 'model', v);
        set(m && m.productId ? { modelId: v, productId: m.productId, _inh: false } : { modelId: v, _inh: false });
      };
      if (k === 'initiativeId' && type === 'objective') {
        fl.hasHint = false;
        fl.on = (e) => { const v = e && e.target ? e.target.value : ''; set(Object.assign({ initiativeId: v }, pedInhRedo(type, Object.assign({}, C.draft(), { initiativeId: v }), P))); };   // what it inherits follows (December 17)
      }
      if (k === 'divisionId' && type === 'initiative') fl.on = (e) => {   // layered initiatives: Sits under is its own division's
        const v = e && e.target ? e.target.value : '';
        const up = PLAN.byId(P, 'initiative', C.draft().parentId);
        set(up && up.divisionId === v ? { divisionId: v } : Object.assign({ divisionId: v, parentId: '' }, pedInhRedo(type, Object.assign({}, C.draft(), { parentId: '' }), P)));
      };
    }
    fl.hasHint = !!fl.hint && fl.hasHint;
    fl.first = fl.isText && !fields.length;
    fl.isTextRest = fl.isText && !fl.first;
    fields.push(fl);
  });
  return fields;
}
function pedTargetsVM(C, ctx, hostType, hostId) {
  const P = ctx.P, pm = ctx.em, pool = ctx.pool;
  const rec = C.state.ped_rec || null;
  const list = (P.kpis || []).filter((k) => k.hostType === hostType && k.hostId === hostId);
  const rows = list.map((k) => {
    const val = RD.effValue(k, pool, pm), sc = RD.kpiScoreResolved(k, pool, pm), b = RD.band(sc);
    const recording = !!(rec && rec.id === k.id);
    const nReads = (P.kpiUpdates || []).filter((u) => u.kpiId === k.id).length;
    let src = '';
    if (hostType === 'milestone' && (val != null || (k.sources || []).length)) {
      const e = RD.effValueSource(k, pool, pm);
      if (e) {
        if (e.src === k.id) src = 'Source: manual entry';
        else { const sk = pool.find((x) => x.id === e.src); const n = (k.sources || []).length; src = 'Source: ' + (sk ? (sk.name || sk.id) : e.src) + (n > 1 ? ' (best of ' + n + ')' : ''); }
      }
    }
    const commit = (raw, fromBlur) => {
      const cur = C.state.ped_rec;
      if (!cur || cur.id !== k.id) return;
      const t = String(raw == null ? '' : raw).trim();
      if (t === '') { C.setState({ ped_rec: null }); return; }
      const n = K.num(t);
      if (n == null) { if (fromBlur) C.setState({ ped_rec: null }); else C.setState({ ped_rec: Object.assign({}, cur, { err: 'Use a number, like 1.85.' }) }); return; }
      const ts = C.now();
      C.setState({ ped_rec: null });
      C.mutate((D) => { D.portfolio.kpiUpdates = D.portfolio.kpiUpdates || []; D.portfolio.kpiUpdates.push({ id: 'UPD-' + k.id + '-' + ts, kpiId: k.id, value: n, timestamp: ts, note: '' }); }, { msg: 'Value recorded.' });
    };
    return {
      id: k.id, name: k.name || k.id, dotCls: 'dot ' + F.tone(PLAN.tone(b)), word: PLAN.word(b), summary: pedSummary(k),
      cur: val == null ? 'No reading' : pedVal(val, k.unit), curCls: val == null ? 'ped-cur faint' : 'ped-cur',
      score: F.score(sc), scoreCls: 'num strong tx-' + PLAN.tone(b),
      canRecord: !ctx.ro, recording: recording, notRecording: !recording,
      recordLabel: 'Record a value for ' + (k.name || k.id),
      start: () => { if (!C.guard()) return; C.setState({ ped_rec: { id: k.id, v: '', err: '' } }); },
      rv: recording ? rec.v : '',
      rvErr: recording ? rec.err || '' : '', hasRvErr: !!(recording && rec.err),
      onRv: (e) => C.setState({ ped_rec: Object.assign({}, C.state.ped_rec, { v: e && e.target ? e.target.value : '', err: '' }) }),
      rvKey: (e) => {
        if (!e) return;
        if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); commit(C.state.ped_rec ? C.state.ped_rec.v : ''); }
        else if (e.key === 'Escape') { if (e.stopPropagation) e.stopPropagation(); C.setState({ ped_rec: null }); }
      },
      rvBlur: () => commit(C.state.ped_rec ? C.state.ped_rec.v : '', true),
      hasSrc: !!src, src: src,
      reads: F.plural(nReads, 'reading'),
      edit: () => pedOpenTarget(C, hostType, hostId, k.id),
      editLabel: 'Edit target ' + (k.name || k.id),
      remove: () => C.confirm({
        title: 'Remove ' + (k.name || 'this target') + '?',
        body: nReads ? 'The target and its ' + F.plural(nReads, 'reading') + ' are removed. This can’t be undone.' : 'This can’t be undone.',
        ok: 'Remove target', danger: true,
        onOk: () => C.mutate((D) => {
          const PP = D.portfolio;
          PP.kpis = (PP.kpis || []).filter((x) => x.id !== k.id);
          PP.kpiUpdates = (PP.kpiUpdates || []).filter((u) => u.kpiId !== k.id);
          (PP.kpis || []).forEach((x) => { if (x.sources) x.sources = x.sources.filter((sid) => sid !== k.id); });
        }, { msg: 'Target removed.' })
      }),
      removeLabel: 'Remove target ' + (k.name || k.id)
    };
  });
  return {
    head: hostType === 'milestone' ? 'Milestone targets' : 'Initiative targets',
    rows: rows, has: rows.length > 0, none: !rows.length,
    empty: 'No targets yet. Define a KPI at this ' + hostType + ' here, then link key results or stage-gates to it from Execution to feed its value.',
    canAdd: !ctx.ro,
    add: () => pedOpenTarget(C, hostType, hostId, null)
  };
}
function pedOpenTarget(C, hostType, hostId, kpiId) {
  if (!C.guard()) return;
  const P = C.D.portfolio;
  const ex = kpiId ? (P.kpis || []).find((k) => k.id === kpiId) : null;
  if (kpiId && !ex) return;
  const d = ex ? {
    name: ex.name || '', targetType: ex.targetType || 'demonstration', direction: ex.direction === 'down' ? 'down' : 'up',
    target: ex.target != null && typeof ex.target !== 'object' ? String(ex.target) : '', unit: ex.unit || '',
    statistic: ex.statistic || 'average', readCount: ex.readCount != null ? String(ex.readCount) : '', sources: (ex.sources || []).slice()
  } : { name: '', targetType: 'demonstration', direction: 'up', target: '', unit: '', statistic: 'average', readCount: '', sources: [] };
  C.pushSheet('ped.target', { hostType: hostType, hostId: hostId, kpiId: kpiId || null, d0: JSON.stringify(d) }, d, ex ? (X) => pedOpenTarget(X, hostType, hostId, kpiId) : null);
}
/* KR KPIs in the milestone's initiative, as Objective (quarter) > key result > KPI */
function pedSourceTree(C, ctx, msId) {
  const P = ctx.P, D = C.D;
  const ms = PLAN.byId(P, 'milestone', msId);
  if (!ms) return [];
  /* a KPI linked to a product, model or initiative KPI usually has no name of its own: it shows the one it inherits, not its id (December 4) */
  const pool = C.memo('ped.fullPool', () => planPool(ctx.fullEm));
  const tree = [];
  (P.objectives || []).filter((o) => o.initiativeId === ms.initiativeId).forEach((o) => {
    const krs = [];
    Object.keys(D.docs || {}).forEach((key) => {
      const doc = D.docs[key] || {};
      (doc.keyResults || []).filter((r) => r.objectiveId === o.id).forEach((kr) => {
        const kpis = (doc.kpis || []).filter((k) => k.hostType === 'keyResult' && k.hostId === kr.id && !RD.isCopyId(k.id)).map((k) => ({ id: k.id, label: k.name || RD.kpiName(k, pool) || k.id }));   // not a closed objective's copies: a source follows the work (December 22)
        if (kpis.length) krs.push({ id: kr.id, label: kr.statement || kr.id, kpis: kpis });
      });
    });
    if (krs.length) tree.push({ id: o.id, label: o.statement || o.id, quarter: o.quarter || '', krs: krs });
  });
  return tree;
}
function pedTargetVM(C, ctx, s) {
  const d = s.d || {}, data = s.data || {};
  const set = (p) => C.setDraft(p);
  const tt = d.targetType || 'demonstration';
  const seg = (key, val, opts) => opts.map((o) => ({ label: o[1], on: val === o[0] ? 'true' : 'false', pick: () => set({ [key]: o[0] }) }));
  const isMs = data.hostType === 'milestone';
  const host = PLAN.byId(ctx.P, data.hostType, data.hostId);
  const srcRows = [];
  if (isMs) {
    const cur = d.sources || [];
    pedSourceTree(C, ctx, data.hostId).forEach((o) => {
      srcRows.push({ isObj: true, isKr: false, isKpi: false, label: o.label, sub: o.quarter ? F.q(o.quarter) : '', on: false, toggle: null });
      o.krs.forEach((kr) => {
        srcRows.push({ isObj: false, isKr: true, isKpi: false, label: kr.label, sub: '', on: false, toggle: null });
        kr.kpis.forEach((k) => srcRows.push({
          isObj: false, isKr: false, isKpi: true, label: k.label, sub: '', on: cur.indexOf(k.id) >= 0,
          toggle: (e) => {
            const on = !!(e && e.target ? e.target.checked : cur.indexOf(k.id) < 0);
            const now = (C.draft().sources || []).filter((x) => x !== k.id);
            if (on) now.push(k.id);
            set({ sources: now });
          }
        }));
      });
    });
  }
  return {
    title: data.kpiId ? 'Edit target' : 'Add target',
    sub: (isMs ? 'Milestone: ' : 'Initiative: ') + PLAN.nameOf(host),
    name: d.name || '', onName: C.bindDraft('name'),
    types: seg('targetType', tt, [['demonstration', 'Demonstration'], ['statistical', 'Statistical'], ['binary', 'Binary']]),
    isStat: tt === 'statistical', notBinary: tt !== 'binary',
    readCount: d.readCount || '', onReadCount: C.bindDraft('readCount'),
    statistic: d.statistic || 'average', onStatistic: C.bindDraft('statistic'),
    stats: PED_STATS.map((x) => ({ v: x[0], label: x[1] })),
    dirs: seg('direction', d.direction === 'down' ? 'down' : 'up', [['up', 'Increase'], ['down', 'Decrease']]),
    target: d.target || '', onTarget: C.bindDraft('target'),
    unit: d.unit || '', onUnit: C.bindDraft('unit'),
    isMs: isMs, srcRows: srcRows, hasSrc: srcRows.length > 0, noSrc: isMs && !srcRows.length,
    save: () => pedSaveTarget(C, ctx),
    cancel: () => C.closeSheet()
  };
}
function pedSaveTarget(C, ctx) {
  const s = C.sheet();
  if (!s || s.kind !== 'ped.target') return;
  if (!C.guard()) return;
  const d = s.d || {}, data = s.data;
  const tt = d.targetType || 'demonstration';
  const name = String(d.name || '').trim();
  if (!name) { C.sheetErr('Give the target a name, like Mass activity.'); return; }
  const rec = { hostType: data.hostType, hostId: data.hostId, objectiveId: null, isDefiner: true, groupId: null, name: name, targetType: tt };
  if (data.hostType === 'milestone') rec.sources = (d.sources || []).slice();
  if (tt !== 'binary') {
    rec.direction = d.direction === 'down' ? 'down' : 'up';
    const raw = String(d.target == null ? '' : d.target).trim();
    if (raw === '') rec.target = null;
    else { const n = K.num(raw); if (n == null) { C.sheetErr('Use a number for the target value, like 1.85.'); return; } rec.target = n; }
    rec.unit = String(d.unit || '').trim();
  }
  if (tt === 'statistical') {
    rec.statistic = d.statistic || 'average';
    const raw = String(d.readCount == null ? '' : d.readCount).trim();
    if (raw === '') rec.readCount = null;
    else { const n = K.num(raw); if (n == null || n < 1 || Math.round(n) !== n) { C.sheetErr('Readings expected must be a whole number of 1 or more, or blank for every reading.'); return; } rec.readCount = n; }
  }
  const P = C.D.portfolio;
  let ok;
  if (data.kpiId) {
    ok = C.mutate((D) => { const k = (D.portfolio.kpis || []).find((x) => x.id === data.kpiId); if (!k) return false; Object.assign(k, rec); }, { msg: 'Target saved.' });
  } else {
    const id = RD.allocId('kpi', data.hostId, (P.kpis || []).map((x) => x.id));
    ok = C.mutate((D) => { D.portfolio.kpis = D.portfolio.kpis || []; D.portfolio.kpis.push(Object.assign({ id: id }, rec)); }, { msg: 'Target saved.' });
  }
  if (ok) C.closeSheet();
}
function pedSpecsVM(C, ctx, node) {
  const D = C.D, P = ctx.P;
  const c = RD.effClass(node, P);
  if (c.kind === 'agnostic') return null;
  const targets = c.kind === 'product' ? { products: [c.productId], models: [] } : { products: [], models: [c.modelId] };
  let div = null;
  if (c.kind === 'product') { const p = PLAN.byId(P, 'product', c.productId); div = p ? p.divisionId : null; }
  else { const m = PLAN.byId(P, 'model', c.modelId); const p = m ? PLAN.byId(P, 'product', m.productId) : null; div = p ? p.divisionId : null; }
  let all = [];
  Object.keys(D.spec || {}).forEach((k) => { all = all.concat((D.spec[k] && D.spec[k].kpis) || []); });
  const kpis = RD.targetKpisInScope(targets, all);
  const loaded = !!(D.spec || {})['SPEC-' + div];
  const fullEm = ctx.fullEm;
  const pool = C.memo('ped.fullPool', () => planPool(fullEm));
  const label = c.kind === 'product' ? PLAN.nameOf(PLAN.byId(P, 'product', c.productId)) : PLAN.nameOf(PLAN.byId(P, 'model', c.modelId));
  const rows = loaded ? kpis.map((k) => {
    const cv = RD.effValue(k, pool, fullEm), sc = RD.kpiScoreResolved(k, pool, fullEm), b = RD.band(sc);
    const unit = RD.kpiUnit(k, pool) || k.unit || '';
    return { name: RD.kpiName(k, pool) || k.id, summary: pedSummary(Object.assign({}, k, { unit: unit })), cur: cv == null ? 'No reading' : pedVal(cv, unit), dotCls: 'dot ' + F.tone(PLAN.tone(b)), word: PLAN.word(b), score: F.score(sc), scoreCls: 'num strong tx-' + PLAN.tone(b) };
  }) : [];
  let hint = '';
  if (!loaded) hint = 'The spec document for this ' + c.kind + ' isn’t loaded' + (C.state.bk && C.state.bk.token ? '.' : '. Add a broker token in Settings.');
  else if (!rows.length) hint = 'No headline KPIs on this ' + c.kind + ' yet. Add them in Product spec.';
  return {
    head: (c.kind === 'product' ? 'Product specifications: ' : 'Model specifications: ') + label,
    rows: rows, has: rows.length > 0, hint: hint, hasHint: !!hint,
    isModel: c.kind === 'model',
    openSpec: () => C.handoff({ app: 'spec', model: c.modelId })
  };
}
function pedStatusVM(C, ctx, ms) {
  const em = ctx.em, P = ctx.P;
  const s = RD.milestoneScore(ms.id, em), ach = RD.milestoneAchieved(ms, em), b = RD.band(s);
  const hasPms = typeof PMS !== 'undefined' && PMS && typeof PMS.openReport === 'function';
  return {
    achieved: ach,
    achText: ach ? (ms.completedDate != null ? 'Marked complete ' + F.dayY(ms.completedDate) : 'KPI target met') : '',
    hasBand: !ach && s != null, dotCls: 'dot ' + F.tone(PLAN.tone(b)), word: PLAN.word(b),
    noRead: !ach && s == null,
    noReadText: 'No reading yet. Set a completed date, or link a key result or stage-gate to a milestone KPI in Execution.',
    hasScore: s != null, score: F.score(s), scoreCls: 'num strong tx-' + PLAN.tone(b),
    reportLabel: ms.milestoneReport ? 'Open report' : 'Create report',
    locked: !!(ms.milestoneReport && ms.milestoneReport.locked),
    report: () => {
      if (hasPms) { PMS.openReport(C, ctx, ms.id); return; }
      C.setState({ tab: 'milestones', sheets: [], menu: '' });
      C.toast('Reports open from the Milestones tab.', 'info');
    }
  };
}
function pedPauseVM(C, ctx, ms, d) {
  const cur = PLAN.msState(ctx.P, ms.id);
  const st = (cur && cur.status) || 'active';
  const paused = st === 'paused' || st === 'deprioritized';
  const apply = (status) => {
    const note = String((C.draft() || {})._why || '').trim();
    pedMilestoneStatus(C, ctx, ms.id, status, status === 'active' ? '' : note);
    if (C.sheet() && C.sheet().kind === 'ped.edit') C.setDraft({ _why: '' });
  };
  return {
    paused: paused, active: !paused,
    stateText: (st === 'paused' ? 'Paused' : 'Deprioritized') + (cur && cur.day != null ? ' since ' + F.dayY(cur.day) : ''),
    note: cur && cur.note ? cur.note : '', hasNote: !!(cur && cur.note),
    pausedHint: 'Kept, and excluded from dates and scores. Shown on the Gantt only when paused milestones are displayed.',
    activeHint: 'Keeps the milestone and its dates, but stops it counting toward any rollup and takes it off the Gantt.',
    why: d._why || '', onWhy: C.bindDraft('_why'),
    canEdit: !ctx.ro,
    pause: () => apply('paused'), deprio: () => apply('deprioritized'), resume: () => apply('active')
  };
}
function pedMsListVM(C, ctx, initId) {
  const P = ctx.P;
  const list = (P.milestones || []).filter((m) => RD.msInInit(m, initId)).slice().sort((a, b) => (a.order || 0) - (b.order || 0));   // shared ones too (December 16)
  return {
    rows: list.map((m) => {
      const b = ctx.msBand(m.id), paused = ctx.paused(m.id);
      return {
        name: m.name || m.id, date: m.plannedDate != null ? F.dayY(m.plannedDate) : 'No date',
        dmdCls: 'ped-dmd ' + F.tone(paused ? 'none' : PLAN.tone(b)), word: paused ? 'Paused' : PLAN.word(b),
        edit: () => PED.open(C, ctx, 'milestone', m.id, { push: true }),
        editLabel: 'Edit milestone ' + (m.name || m.id),
        removeLabel: 'Remove milestone ' + (m.name || m.id),
        /* one it shares with another initiative: out of this one, or everywhere (December 16, S-1 A) */
        remove: RD.msInitIds(m).length > 1 ? () => pedDel(C, ctx, 'milestone', m.id, { at: initId }) : () => C.confirm({
          title: 'Delete ' + (m.name || 'this milestone') + '?',
          body: 'It is removed from the initiative and from every objective that links it. This can’t be undone.',
          ok: 'Delete milestone', danger: true,
          onOk: () => C.mutate((D) => { pedDeleteData(D.portfolio, [{ ent: 'milestone', id: m.id }]); }, { msg: 'Milestone deleted.' })
        })
      };
    }),
    none: !list.length,
    canAdd: !ctx.ro,
    add: () => PED.open(C, ctx, 'milestone', null, { parentId: initId, push: true })
  };
}
function pedEditVM(C, ctx, s) {
  const P = ctx.P, D = C.D, d = s.d || {}, type = s.data.type, id = s.data.id;
  const rec = id ? PLAN.byId(P, type, id) : null;
  const ent = PLAN.ENT[type];
  const live = rec ? Object.assign({}, rec) : null;
  /* the division-move warning shows only while the draft still makes that same move */
  let moveMsg = '', armed = false;
  if (rec && s.data.moveSig) {
    const sig = type + ':' + id + ':' + rec.divisionId + '>' + (d.divisionId || '');
    if (sig === s.data.moveSig) { moveMsg = s.data.moveMsg || ''; armed = true; }
  }
  const pushed = (C.state.sheets || []).length > 1;
  const vm = {
    title: (id ? 'Edit ' : 'Add ') + type,
    sub: id ? ent + ', ' + id : type === 'objective' && (s.d || {}).okrParent && PLAN.byId(ctx.P, 'objective', s.d.okrParent) ? 'New objective, under “' + PLAN.byId(ctx.P, 'objective', s.d.okrParent).statement + '”' : 'New ' + type,
    fields: pedFieldsVM(C, ctx, s),
    err: s.err || '', hasErr: !!s.err,
    warn: moveMsg, hasWarn: !!moveMsg,
    okLabel: armed ? 'Move anyway' : (id ? 'Save ' + type : 'Add ' + type),
    okCls: armed ? 'btn danger solid' : 'btn pri',
    save: () => pedSave(C, ctx),
    cancel: () => { if (pushed) C.closeSheet(); else C.closeAllSheets(); },
    cancelLabel: pushed ? 'Back' : 'Cancel',
    isEdit: !!rec,
    canDelete: !!rec && !ctx.ro,
    del: () => PED.del(C, ctx, type, id),
    delLabel: 'Delete ' + type,
    lineage: () => PED.lineage(C, ctx, type, id),
    hasTargets: false, targets: null, hasMsList: false, msList: null, hasSpecs: false, specs: null, hasStatus: false, status: null, hasPause: false, pause: null,
    isObjEdit: !!rec && type === 'objective' && PTG.committed(ctx.P, 'objective', rec.id),   // a tentative or dropped one isn't in Execution or Sales
    openHref: rec && type === 'objective' && ctx.appOf(rec.divisionId) === 'sales' ? 'Sales-A.dc.html' : 'Main.dc.html',
    openLabel: rec && type === 'objective' && ctx.appOf(rec.divisionId) === 'sales' ? 'Open in Sales' : 'Open in Execution',
    openApp: () => { if (rec) C.handoff({ app: ctx.appOf(rec.divisionId), objective: rec.id }); }
  };
  if (rec && type === 'initiative') {
    vm.targets = pedTargetsVM(C, ctx, 'initiative', id); vm.hasTargets = true;
    vm.msList = pedMsListVM(C, ctx, id); vm.hasMsList = true;
  }
  if (rec && type === 'milestone') {
    vm.status = pedStatusVM(C, ctx, rec); vm.hasStatus = true;
    vm.targets = pedTargetsVM(C, ctx, 'milestone', id); vm.hasTargets = true;
    vm.pause = pedPauseVM(C, ctx, rec, d); vm.hasPause = true;
  }
  /* plan lock (December 8, L-8): what changing a locked objective records, and the reason it needs */
  vm.plk = null;
  if (rec && type === 'objective' && typeof PLK !== 'undefined') {
    let data = null;
    try { const r0 = pedRead(type, d, P); if (!r0.err) data = r0.data; } catch (e) { data = null; }
    vm.plk = PLK.objEditVM(C, ctx, rec, d, data);
  }
  if (live && (type === 'initiative' || type === 'objective')) {
    vm.specs = pedSpecsVM(C, ctx, live);
    vm.hasSpecs = !!vm.specs;
  }
  return vm;
}
function pedLineageVM(C, ctx, s) {
  const D = C.D, P = ctx.P;
  const type = s.data.type, id = s.data.id;
  const rec = PLAN.byId(P, type, id);
  const col = C.state.ped_lncol || {};
  const go = (t, i) => () => PED.lineage(C, ctx, t, i);
  if (!rec) return { missing: true, found: false, title: 'Not found', sub: 'It may have been deleted.', crumbs: [], rows: [], groups: [], empty: false, canEdit: false, isObj: false, isModel: false, edit: null, openApp: null, openHref: 'Main.dc.html', openLabel: '', openSpec: null };
  const crumbs = [];
  const crumb = (t, i) => { const r = PLAN.byId(P, t, i); if (r) crumbs.push({ label: PLAN.nameOf(r), go: go(t, i) }); };
  if (type === 'product') crumb('division', rec.divisionId);
  else if (type === 'model') { const p = PLAN.byId(P, 'product', rec.productId); if (p) { crumb('division', p.divisionId); crumb('product', p.id); } }
  /* layered initiatives (December 16): the initiatives above, top first */
  const ups = (iid) => RD.initAncestors(P, iid).slice().reverse().forEach((x) => crumb('initiative', x));
  if (type === 'initiative') { crumb('division', rec.divisionId); ups(rec.id); }
  else if (type === 'milestone') { const i = PLAN.byId(P, 'initiative', rec.initiativeId); if (i) { crumb('division', i.divisionId); ups(i.id); crumb('initiative', i.id); } }
  else if (type === 'objective') { if (rec.divisionId) crumb('division', rec.divisionId); if (rec.initiativeId) { const io = PLAN.byId(P, 'initiative', rec.initiativeId); if (io && io.divisionId === rec.divisionId) ups(io.id); crumb('initiative', rec.initiativeId); } }
  else if (type === 'division' && rec.unitId) { const u = PLAN.byId(P, 'unit', rec.unitId); if (u) crumbs.push({ label: u.name, go: go('unit', u.id) }); }

  const rows = [];
  const toggleKey = (k) => () => C.setState({ ped_lncol: Object.assign({}, C.state.ped_lncol, { [k]: !(C.state.ped_lncol || {})[k] }) });
  const bandTone = (ent, rid) => {
    if (ent === 'milestone') return ctx.paused(rid) ? 'none' : PLAN.tone(ctx.msBand(rid));
    if (ent === 'objective') return PLAN.tone(ctx.objBand(rid));
    if (ent === 'initiative') { const ip = ISCORE.of(C, rid, P, ctx.em, ctx.today); return PLAN.tone(ip ? ip.band : RD.band(RD.rollupInitiative(rid, P, ctx.em))); }   // its leading score's band (December 15)
    if (ent === 'division') return PLAN.tone(RD.band(RD.rollupDivision(rid, P, ctx.em)));
    return '';
  };
  const add = (o) => rows.push(Object.assign({ key: '', pad: '', tag: '', label: '', sub: '', hasDot: false, dotCls: 'dot', isMs: false, dmdCls: 'ped-dmd', hasToggle: false, open: 'true', toggle: null, toggleLabel: '', canGo: false, go: null, plain: true, isSet: false }, o));
  const pad = (depth) => 'padding-left: ' + (12 + depth * 20) + 'px';
  const node = (ent, r, depth) => {
    const kids = pedHasKids(D, ent, r.id);
    const k = ent + ':' + r.id;
    const open = !col[k];
    const tone = bandTone(ent, r.id);
    const meta = ent === 'model' ? pedModelMeta(C, r) : pedSubCount(D, ent, r);
    add({
      key: k, pad: pad(depth), tag: PED_TAG[ent], label: PLAN.nameOf(r), sub: meta,
      hasDot: ent !== 'milestone' && !!tone, dotCls: 'dot ' + F.tone(tone || 'none'),
      isMs: ent === 'milestone', dmdCls: 'ped-dmd ' + F.tone(tone || 'none'),
      hasToggle: kids, open: open ? 'true' : 'false', toggle: toggleKey(k), toggleLabel: (open ? 'Collapse ' : 'Expand ') + PLAN.nameOf(r),
      canGo: true, go: go(ent, r.id), plain: false
    });
    if (kids && open) children(ent, r.id, depth + 1);
  };
  const children = (ent, rid, depth) => {
    if (ent === 'division') {
      (P.initiatives || []).filter((i) => i.divisionId === rid && !RD.initParentOf(P, i)).forEach((i) => node('initiative', i, depth));   // those under another, under it
      (P.products || []).filter((p) => p.divisionId === rid).forEach((p) => node('product', p, depth));
    } else if (ent === 'initiative') {
      (P.milestones || []).filter((m) => RD.msInInit(m, rid)).forEach((m) => node('milestone', m, depth));
      (P.objectives || []).filter((o) => o.initiativeId === rid).forEach((o) => node('objective', o, depth));
      RD.initChildren(P, rid).forEach((i) => node('initiative', i, depth));
    } else if (ent === 'product') {
      (P.models || []).filter((m) => m.productId === rid).forEach((m) => node('model', m, depth));
    } else if (ent === 'objective') {
      const o = PLAN.byId(P, 'objective', rid);
      const doc = o ? PLAN.docOf(D, o.divisionId) : null;
      if (!doc) { add({ pad: pad(depth), label: 'No execution document is loaded for this division.', plain: true }); return; }
      const before = rows.length;
      (doc.keyResults || []).filter((k) => k.objectiveId === rid).forEach((k) => add({ pad: pad(depth), tag: 'Key result', label: k.statement || k.id, plain: true }));
      pedGateGroups(doc, rid).forEach((grp, gi) => {
        if (!grp.gates.length) return;
        add({ pad: pad(depth), tag: 'Workstream', label: grp.set.name || 'Set', plain: true, isSet: true });
        grp.gates.forEach((g, i) => add({ pad: pad(depth + 1), tag: 'SG-' + String.fromCharCode(65 + gi) + (i + 1), label: g.name || g.id, plain: true }));
      });
      if (rows.length === before) add({ pad: pad(depth), label: 'No key results or stage-gates yet.', plain: true });
    } else if (ent === 'unit') {
      (P.divisions || []).filter((d) => (d.unitId || null) === rid).forEach((d) => node('division', d, depth));
    }
  };
  children(type, id, 0);

  const item = (e, r) => ({ tag: PED_TAG[e], name: PLAN.nameOf(r), sub: e === 'model' ? pedModelMeta(C, r) : pedSubCount(D, e, r), go: go(e, r.id) });
  const groups = [];
  const classOf = (r) => { const c = []; if (r && r.productId) { const p = PLAN.byId(P, 'product', r.productId); if (p) c.push(item('product', p)); } if (r && r.modelId) { const m = PLAN.byId(P, 'model', r.modelId); if (m) c.push(item('model', m)); } return c; };
  const compItem = (mid) => { const m = PLAN.byId(P, 'model', mid); if (!m) return null; const p = PLAN.byId(P, 'product', m.productId); const dv = p ? PLAN.byId(P, 'division', p.divisionId) : null; return { tag: 'Model', name: (p ? p.name + ', ' : '') + m.name, sub: dv ? dv.name : '', go: go('model', mid) }; };
  if (type === 'objective') {
    const cls = classOf(rec); if (cls.length) groups.push({ title: 'Classification', items: cls });
    const mils = (rec.milestoneIds || []).map((mid) => PLAN.byId(P, 'milestone', mid)).filter(Boolean);
    if (mils.length) groups.push({ title: 'Linked milestones', items: mils.map((m) => item('milestone', m)) });
  } else if (type === 'initiative') {
    const cls = classOf(rec); if (cls.length) groups.push({ title: 'Classification', items: cls });
  } else if (type === 'milestone') {
    const inis = RD.msInitIds(rec).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean);   // December 16, S-1 A
    if (inis.length > 1) groups.push({ title: 'Initiatives it’s in', items: inis.map((i) => item('initiative', i)) });
    const objs = (P.objectives || []).filter((o) => (o.milestoneIds || []).indexOf(id) >= 0);
    if (objs.length) groups.push({ title: 'Objectives linking this', items: objs.map((o) => item('objective', o)) });
  } else if (type === 'product' || type === 'model') {
    const key = type === 'product' ? 'productId' : 'modelId';
    const inits = (P.initiatives || []).filter((i) => i[key] === id);
    if (inits.length) groups.push({ title: 'Initiatives classified here', items: inits.map((i) => item('initiative', i)) });
    const objs = (P.objectives || []).filter((o) => o[key] === id);
    if (objs.length) groups.push({ title: 'Objectives classified here', items: objs.map((o) => item('objective', o)) });
    if (type === 'model') {
      const comp = P.composition || [];
      const kids = RD.compositionChildren(id, comp).map(compItem).filter(Boolean);
      if (kids.length) groups.push({ title: 'Composed of', items: kids });
      const par = RD.compositionParents(id, comp).map(compItem).filter(Boolean);
      if (par.length) groups.push({ title: 'Used in', items: par });
    }
  }
  const app = type === 'objective' ? ctx.appOf(rec.divisionId) : 'exec';
  return {
    missing: false, found: true,
    title: PLAN.nameOf(rec), sub: PLAN.ENT[type], tid: id,
    crumbs: crumbs, hasCrumbs: crumbs.length > 0, here: PLAN.nameOf(rec),
    rows: rows, empty: !rows.length,
    groups: groups,
    canEdit: !ctx.ro,
    edit: () => PED.open(C, ctx, type, id),
    editLabel: 'Edit ' + type,
    isObj: type === 'objective' && PTG.committed(ctx.P, 'objective', id), isModel: type === 'model',
    openHref: app === 'sales' ? 'Sales-A.dc.html' : 'Main.dc.html',
    openLabel: app === 'sales' ? 'Open in Sales' : 'Open in Execution',
    openApp: () => C.handoff({ app: app, objective: id }),
    openSpec: () => C.handoff({ app: 'spec', model: id })
  };
}
function pedModelMeta(C, m) {
  const D = C.D, P = D.portfolio;
  const sc = pedModelConf(C, m.id), meta = pedSpecMeta(D, m.id);
  const comp = P.composition || [];
  const nKids = RD.compositionChildren(m.id, comp).length, nPar = RD.compositionParents(m.id, comp).length;
  const bits = [];
  if (meta.maturity) bits.push(meta.maturity);
  if (sc != null) bits.push(F.score(sc) + '% conformance');
  if (nKids) bits.push(F.plural(nKids, 'sub-product'));
  if (nPar) bits.push('used in ' + F.plural(nPar, 'model'));
  return bits.join(', ');
}
/* layered initiatives (December 16): the initiatives under one deleted move up a level */
function pedInitUnderNote(P, id) {
  const i = PLAN.byId(P, 'initiative', id), kids = RD.initChildren(P, id);
  if (!i || !kids.length) return '';
  const up = RD.initParentOf(P, i), dv = PLAN.byId(P, 'division', i.divisionId);
  const to = up ? 'under ' + PLAN.nameOf(up) : 'directly under ' + (dv ? PLAN.nameOf(dv) : 'its division');
  return ' ' + (kids.length === 1 ? '“' + PLAN.nameOf(kids[0]) + '” sits under it and moves' : F.plural(kids.length, 'initiative') + ' sit under it (' + F.list(kids.map((k) => '“' + PLAN.nameOf(k) + '”')) + ') and move') + ' up a level, ' + to + '.';
}
/* a milestone in more than one initiative (December 16): deleting it takes it out of every one; deleting one of its
   initiatives keeps it in the others */
function pedSharedNote(P, type, id) {
  if (type === 'milestone') {
    const m = PLAN.byId(P, 'milestone', id), inis = m ? RD.msInitIds(m).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean) : [];
    return inis.length > 1 ? ' It’s in ' + F.list(inis.map((x) => PLAN.nameOf(x))) + '; deleting it takes it out of ' + (inis.length === 2 ? 'both' : 'all of them') + '.' : '';
  }
  if (type !== 'initiative') return '';
  const kept = (P.milestones || []).filter((m) => RD.msInInit(m, id) && RD.msInitIds(m).length > 1);
  if (!kept.length) return '';
  return ' ' + (kept.length === 1 ? '“' + PLAN.nameOf(kept[0]) + '” is in another initiative too and stays there' : F.plural(kept.length, 'milestone') + ' it shares with other initiatives stay in them') + '.';
}
/* an objective that continues one of an earlier quarter holds what was left of it (mods/qc) */
function pedGoesOnNote(P, type, rec) {
  const was = type === 'objective' && rec.continues ? PLAN.byId(P, 'objective', rec.continues) : null;
  return was ? ' It holds what was left of its ' + F.q(was.quarter) + ' objective. To put that back there instead, take it back on that one’s page.' : '';
}
/* layered OKRs: the objectives under one deleted move to the top level */
function pedUnderNote(P, type, id) {
  if (type === 'initiative') return pedInitUnderNote(P, id);
  const under = type === 'objective' && typeof PLYR !== 'undefined' ? PLYR.orphans(P, [id]) : [];
  return under.length ? ' ' + (under.length === 1 ? '“' + under[0].statement + '” sits under it and moves' : F.plural(under.length, 'objective') + ' sit under it (' + F.list(under.map((o) => '“' + o.statement + '”')) + ') and move') + ' to the top level.' : '';
}
/* layered OKRs: objectives under the ones a cascade would delete move to the top level */
function pedOrphanNote(P, kids) {
  if (typeof PLYR === 'undefined') return '';
  const n = PLYR.orphans(P, kids.filter((k) => k.ent === 'objective').map((k) => k.id)).length;
  return n ? ' Deleting them too moves ' + F.plural(n, 'objective') + ' under them to the top level.' : '';
}
function pedDeleteVM(C, ctx, s) {
  const P = ctx.P, type = s.data.type, id = s.data.id;
  const rec = PLAN.byId(P, type, id);
  if (!rec) return { title: 'Delete ' + type, lead: 'Already deleted.', body: '', hasOnly: false, onlyHint: '', only: () => C.closeSheet(), all: () => C.closeSheet(), onlyLabel: 'Close', allLabel: 'Close', onlyTitle: '', plk: null, cancel: () => C.closeSheet() };
  /* a milestone in more than one initiative, deleted from one of its rows (December 16, S-1 A) */
  if (type === 'milestone' && s.data.at && RD.msInitIds(rec).length > 1 && RD.msInInit(rec, s.data.at)) {
    const here = PLAN.byId(P, 'initiative', s.data.at), inis = RD.msInitIds(rec).map((x) => PLAN.byId(P, 'initiative', x)).filter(Boolean);
    const others = inis.filter((x) => x.id !== s.data.at);
    return {
      title: 'Delete milestone', isShared: true,
      lead: 'Take ' + PLAN.nameOf(rec) + ' out of ' + PLAN.nameOf(here) + ', or delete it everywhere?',
      body: 'It’s in ' + F.list(inis.map((x) => PLAN.nameOf(x))) + '. Taken out of ' + PLAN.nameOf(here) + ', it stays in ' + F.list(others.map((x) => PLAN.nameOf(x))) + ', with its date, status and report. Deleted, it’s gone from all of them, and that can’t be undone.',
      hasOnly: false, onlyHint: '', onlyTitle: '',
      onlyLabel: 'Take it out of ' + PLAN.nameOf(here), only: () => pedTakeOut(C, id, s.data.at),
      allLabel: 'Delete it everywhere', all: () => pedRunDelete(C, type, id, false),
      plk: null, cancel: () => C.closeSheet()
    };
  }
  const kids = pedCascadeSet(P, type, id);
  const why = () => ((C.sheet() || {}).d || {}).plkReason;
  if (!kids.length) {
    /* nothing nested: a locked objective (the plan lock), its note and a reason */
    const locked = type === 'objective' ? pedLocked(C, [id]) : [];
    return {
      title: 'Delete ' + type, lead: 'Delete ' + PLAN.nameOf(rec) + '?', body: 'This can’t be undone.' + pedUnderNote(P, type, id) + pedSharedNote(P, type, id) + pedGoesOnNote(P, type, rec),
      hasOnly: false, onlyLabel: '', onlyTitle: '', onlyHint: '', only: () => C.closeSheet(),
      allLabel: 'Delete ' + type, all: () => pedRunDelete(C, type, id, false, why()),
      plk: locked.length ? PLK.delVM(C, s.d, locked, true) : null,
      cancel: () => C.closeSheet()
    };
  }
  const locked = pedLocked(C, kids.filter((k) => k.ent === 'objective').map((k) => k.id));
  const counts = {};
  kids.forEach((k) => { counts[k.ent] = (counts[k.ent] || 0) + 1; });
  const summary = F.list(['product', 'model', 'initiative', 'objective', 'milestone'].filter((k) => counts[k]).map((k) => F.plural(counts[k], k)));
  return {
    title: 'Delete ' + type,
    lead: 'Delete ' + PLAN.nameOf(rec) + '?',
    body: 'This ' + type + ' contains ' + summary + '. Delete those too, or keep them?' + pedOrphanNote(P, kids) + (type === 'initiative' ? pedInitUnderNote(P, id) + pedSharedNote(P, type, id) : ''),
    onlyLabel: 'Delete ' + type + ' only',
    onlyTitle: 'Keep the nested items; they lose their ' + type + ' link',
    onlyHint: 'Keeps the nested items. They lose their link to this ' + type + '.',
    allLabel: 'Delete ' + type + ' and ' + F.plural(kids.length, 'item'),
    hasOnly: true,
    only: () => pedRunDelete(C, type, id, false),
    all: () => pedRunDelete(C, type, id, true, why()),
    plk: locked.length ? PLK.delVM(C, s.d, locked, false) : null,
    cancel: () => C.closeSheet()
  };
}

const PED = {
  open: (C, ctx, type, id, opts) => pedOpen(C, ctx, type, id, opts),
  lineage: (C, ctx, type, id) => pedLineage(C, ctx, type, id),
  del: (C, ctx, type, id, opts) => pedDel(C, ctx, type, id, opts),
  milestoneStatus: (C, ctx, msId, status, note) => pedMilestoneStatus(C, ctx, msId, status, note)
};

MODS.ped = {
  state: { ped_rec: null, ped_lncol: {} },
  wide: ['ped.lineage'],
  vm(C, ctx) {
    const s = C.sheet();
    const kind = s ? s.kind : '';
    return {
      edit: kind === 'ped.edit' ? pedEditVM(C, ctx, s) : null,
      target: kind === 'ped.target' ? pedTargetVM(C, ctx, s) : null,
      lineage: kind === 'ped.lineage' ? pedLineageVM(C, ctx, s) : null,
      del: kind === 'ped.delete' ? pedDeleteVM(C, ctx, s) : null
    };
  }
};
/* the editor's fields, for what someone else changes while it's open (kit/safe.js) */
SAFE.edit('ped.edit', (function () {
  const rec = (list) => (v, C) => { const x = ((C.D.portfolio || {})[list] || []).find((r) => r && r.id === v); return x ? x.name || x.statement || x.id : ''; }, d = (l) => [l, SAFE.day], no = () => null;
  return { statement: ['statement'], name: ['name'], desc: ['description'], divisionId: ['division', rec('divisions')], initiativeId: ['initiative', rec('initiatives')], parentId: ['initiative above it', rec('initiatives')], unitId: ['unit', rec('units')],
    productId: ['product', rec('products')], modelId: ['model', rec('models')], quarter: ['quarter', (v) => (v ? F.q(v) : '')], owner: ['owners', SAFE.people], plannedStart: d('planned start'), plannedEnd: d('planned end'), plannedDate: d('planned date'), completedDate: d('completed date'),
    milestoneIds: ['milestones', no], waitsFor: ['what it waits for', no], alsoIn: ['other initiatives', no], external: ['external', (v) => (v ? 'yes' : 'no')], partner: ['partner'], trl: ['TRL'], mrl: ['MRL'], code: ['code'], kind: ['kind'], orders: ['orders', no], orderProcessId: ['order process', no],
    okrParent: ['objective above it', rec('objectives')], okrHow: ['how it counts there', no], okrKr: ['key result it counts toward', no], okrFeeds: ['KPIs it feeds', no], order: null, _inh: null, _why: null };
})());
SAFE.edit('ped.target', { name: ['name'], targetType: ['target type'], direction: ['direction', (v) => (v === 'down' ? 'at most' : 'at least')], target: ['target'], unit: ['unit'], statistic: ['statistic'], readCount: ['read count'], sources: ['sources', () => null] });

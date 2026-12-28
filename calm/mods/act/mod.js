/* ============================================================================
   act: who changed what, and who may (December 22; N-4, W-2 to W-6 in claude/who-changed-what.md).
   The broker keeps every save: who, when, in which app, and the records it touched, before and after
   (broker/activity_store.py, activity_routes.py). Here that is read and put into words (SAFE.swap, as the backups do), so a
   line can only say what a save really changed. Signing in, and a change the broker turns down: kit/who.js.
     ACT.sees(C, ref)          who sees the history of an objective, an order or a record of the plan (W-4 B): an objective's
                               owners, its division's lead, the CTO and the CEO. The broker holds to the same
     ACT.head(C, ref)          the line under a title: "Toru changed it 18 minutes ago", which opens
     ACT.open(C, ref, item)    the history of one thing (sheet act.list), or of one key result or stage-gate of it
     ACT.lines(C, save)        a save in words
     ACT.putBack(C, save, line)   one change put back, or something deleted brought back (W-5 A): this person's own change,
                               saved as any other
   Planning, for the CTO and the CEO: the Activity view (every change, and what the rules stop), and Settings > Who may
   change what, where the rules go from trial to on (W-3).
   On the canvas, in the practice copy and in the tests the broker is seed_act.book (seed.js): the sample's own past, and
   what is changed on the page.
   ========================================================================== */
const ACT_APP = { exec: 'Execution', sales: 'Sales', plan: 'Planning', spec: 'Product spec', mine: 'My Projects', orders: 'Orders', hub: 'Hub', portal: 'Analysis Portal', ops: 'A maintenance script' };
const ACT_KIND = { keyResults: 'krs', stageGates: 'gates', stageGateSets: 'gates', stageGateEdges: 'gates', planVersions: 'gates', tiles: 'kanban', boards: 'kanban', assumptions: 'raid', issues: 'raid', dependencies: 'raid', risks: 'raid' };
const ACT_PART = /^(steps|subKrs|key_reads|possible_results|criteria|accomplishments|actions|pay|lines|shipments|invoices|payments|files|requirements)$/;
const ACT_NAMES = [['krs', 'Key results'], ['gates', 'Stage-gates'], ['kanban', 'Kanban'], ['raid', 'RAID log'], ['exp', 'Experiments'], ['orders', 'Orders'], ['plan', 'In Planning']];
const ACT_DAY = 86400000, ACT_BLOCK = 600000, ACT_MOST = 1500, ACT_ROWS = 4;
/* what an order's own sheet takes back, with all that goes with it: its answer, approval, shipments, invoices, payments… */
const ACT_OWNWAY = /^(agreement|approval|acceptance|invoice|invoices|cancelled|sentBack|shipments|payments|pay|made|build|finishedOn|files)$/;
const ACT_TOP = 'the CTO and the CEO', ACT_OWN = 'its owners, its division’s lead, the CTO and the CEO';
/* the rules, as the pages follow them and broker/activity_rules.py checks them */
const ACT_RULES = [
  ['The plan: divisions, products, models, initiatives, objectives and milestones', F.cap(ACT_TOP)],
  ['Locking and unlocking plans; continuing an objective into the next quarter', F.cap(ACT_TOP)],
  ['A locked plan’s key results and stage-gates, through a revision', F.cap(ACT_OWN)],
  ['Ending or reopening an objective', F.cap(ACT_OWN)],
  ['Putting an objective under another', F.cap(ACT_TOP) + '. Its owners and lead too, when Settings allows it'],
  ['KPIs that read other work', 'Its division’s lead, the CTO and the CEO. One that reads orders: its owners too'],
  ['How an objective’s orders are tracked', F.cap(ACT_OWN)],
  ['What an objective takes from the Analysis Portal, and how its KPIs read it', F.cap(ACT_OWN) + '. Leaving a sample out: whoever analyzed it too'],
  ['Approving an order', 'The approver its process names'],
  ['Order processes', 'Sales leads, the CTO and the CEO'],
  ['Deleting or renumbering an order, or correcting a finished one', F.cap(ACT_TOP)],
  ['Anything on an objective that has ended', 'Nobody, until it’s reopened'],
  ['Everything else: readings, progress, passing gates, the Kanban, the RAID log, experiments, specifications and order steps', 'Anyone signed in to the Hub']
];
/* what a rule stops, for the list of it */
const ACT_STOP = {
  signin: 'The page wasn’t signed in to the Hub.', plan: 'The plan is for ' + ACT_TOP + '.', lock: 'The plan was locked: a revision is for ' + ACT_OWN + '.',
  end: 'Ending or reopening an objective is for ' + ACT_OWN + '.', parent: 'Putting an objective under another is for ' + ACT_TOP + '.', pull: 'KPIs that read other work are for its division’s lead, the CTO and the CEO.',
  track: 'How an objective’s orders are tracked is for ' + ACT_OWN + '.', portal: 'What an objective takes from the Analysis Portal is for ' + ACT_OWN + '.', approve: 'Approving an order is for the approver its process names.', process: 'Order processes are for Sales leads, the CTO and the CEO.',
  order: 'Deleting or renumbering an order, or correcting a finished one, is for ' + ACT_TOP + '.', ended: 'The objective had ended, so nothing on it changes until it’s reopened.'
};

const ACT = {
  s(C) { return C._act || (C._act = { last: {}, asked: '', of: null, all: null, rules: null, seq: 0 }); },
  ask(C, path, body) { return LIVE ? (body ? WHO.post(C, path, body) : WHO.get(C, path)) : seed_act.book(C, path, body); },
  /* a broker that keeps a history, and someone it knows */
  on(C) { if (!LIVE) return !!C.viewer(); const w = C.net && C.net.who; return !!(w && w.history && w.signed && C.viewer()); },
  /* the documents as the broker has them: when one has a newer version, what was read is read again */
  stamp(C) { if (!LIVE) return 'v' + (C.D.version || 0); const r = (C.net && C.net.reg) || {}; return Object.keys(r).sort().map((k) => r[k].version).join('.'); },
  rec(C, ref) {
    const P = C.D.portfolio || {}, l = ['objectives', 'initiatives', 'milestones', 'products', 'models', 'divisions'];
    for (let i = 0; i < l.length; i++) { const r = (P[l[i]] || []).find((x) => x && x.id === ref); if (r) return { list: l[i], r: r }; }
    const o = ((C.D.orders || {}).orders || {})[ref];
    return o ? { list: 'orders', r: o } : null;
  },
  sees(C, ref) {
    if (!ref || !ACT.on(C) || C.state.present) return false;
    if (C.canEditPlan()) return true;
    const x = ACT.rec(C, ref), P = C.D.portfolio || {}, may = (id) => { const o = (P.objectives || []).find((y) => y && y.id === id); return !!o && SAFE.mayEnd(C, o); };
    if (!x) return false;
    if (x.list === 'objectives') return SAFE.mayEnd(C, x.r);
    if (x.list === 'orders') return may(x.r.salesObjectiveId) || may(x.r.deliveringObjectiveId);
    const v = C.viewer(), u = v && F.person(v.email), p = x.list === 'models' ? (P.products || []).find((y) => y && y.id === x.r.productId) || {} : null;
    return !!u && (u.leadDivisions || []).indexOf(x.list === 'divisions' ? x.r.id : x.r.divisionId || (p && p.divisionId)) >= 0;
  },

  /* ---- who changed each of these last: { ref: [when, email] } ---- */
  last(C, refs) {
    const s = ACT.s(C), at = ACT.stamp(C), out = {}, want = refs.filter((r) => !s.last[r] || s.last[r].at !== at), take = (r) => refs.forEach((k) => { s.last[k] = { at: at, v: (r.last || {})[k] || null }; });
    if (want.length) {
      if (!LIVE) ACT.ask(C, '/activity/last?refs=' + refs.map(encodeURIComponent).join(',')).then(take);
      else if (s.asked !== at + refs.join()) {
        s.asked = at + refs.join();        // once a version, answered or not
        C.later(() => ACT.ask(C, '/activity/last?refs=' + refs.map(encodeURIComponent).join(',')).then((r) => { take(r); C.bump(); }, () => { /* the next version asks again */ }), 0);
      }
    }
    refs.forEach((r) => { if (s.last[r] && s.last[r].v) out[r] = s.last[r].v; });
    return out;
  },
  when(C, ms) { const t = F.ago(ms, C.now()), d = actDay(ms); return /ago$|^just now$|^yesterday$/.test(t) ? t : 'on ' + F.dayAuto(d, C.D.today); },
  lineOf(C, ref, v) {
    const me = C.viewer(), mine = !!me && String(me.email).toLowerCase() === String(v[1]).toLowerCase();
    return { text: (mine ? 'You' : F.first(v[1])) + ' changed it ' + ACT.when(C, v[0]), title: F.name(v[1]) + ', ' + F.dayAuto(actDay(v[0]), C.D.today) + ' at ' + actTime(v[0]), open: () => ACT.open(C, ref, null) };
  },
  head(C, ref) {
    if (!ACT.sees(C, ref)) return null;
    const v = ACT.last(C, [ref])[ref];
    return v ? ACT.lineOf(C, ref, v) : null;
  },
  /* for a list, such as My Projects' */
  heads(C, refs) {
    const on = refs.filter((r) => ACT.sees(C, r)), l = on.length ? ACT.last(C, on) : {}, out = {};
    on.forEach((r) => { if (l[r]) out[r] = ACT.lineOf(C, r, l[r]); });
    return out;
  },

  /* ---- a list read a page at a time, newest first ---- */
  feed(path) { return { path: path, st: '', list: [], more: false, busy: '', why: null, at: '', began: null, people: [] }; },
  read(C, f, more, still) {
    if (f.busy) return;
    const at = ACT.stamp(C), had = f.list, first = !more || !had.length;
    f.busy = more ? 'more' : 'new';
    const done = (x) => { f.busy = ''; Object.assign(f, x); if (!still) C.bump(); };
    ACT.ask(C, f.path + (first ? '' : '&before=' + had[had.length - 1].id)).then((r) => {
      const seen = {}, saves = r.saves || [];
      had.forEach((e) => { seen[e.id] = 1; });
      const fresh = saves.filter((e) => !seen[e.id]);
      /* more came in than one page holds: the list starts over, rather than with a gap in it */
      const over = first && had.length && fresh.length === saves.length && r.more;
      done({ st: 'ok', why: null, at: first ? at : f.at, began: r.began || null, people: r.people || f.people,
        list: !first ? had.concat(fresh) : over ? saves : fresh.concat(had), more: !first || over || !had.length ? !!r.more : f.more });
    }, (e) => done({ st: had.length ? 'ok' : 'err', why: actWhy(e), at: at }));
  },
  /* while it is on screen: read it, and again when a document has a newer version */
  fresh(C, f) {
    if (f.busy || (f.st && f.at === ACT.stamp(C))) return;
    if (LIVE) C.later(() => ACT.read(C, f), 0); else ACT.read(C, f, false, true);
  },
  open(C, ref, item) {
    ACT.s(C).of = ACT.feed('/activity/of?ref=' + encodeURIComponent(ref) + (item ? '&item=' + encodeURIComponent(item.id) : ''));
    C.closeMenus();
    C.setState({ act_kind: '', act_ask: '' });
    C.pushSheet('act.list', { ref: ref, item: item || null }, {});
  },

  /* ---- a save in words: [{ k, what, text, val, sub, kind, obj, item, x: SAFE.swap's own line, part, can, gone, auto }] ---- */
  lines(C, e) {
    if (e._l && e._v === C.D.version) return e._l;
    e._v = C.D.version;
    const said = actSaid(C, e);
    if (said) return (e._l = said);
    let out = [];
    (e.parts || []).forEach((p, i) => {
      if (p.many) out.push(actLine(e, 'many' + i, { what: '', text: F.plural(p.many, 'change') + ', too many to list', obj: p.ref || '' }));
      else if (p.a && p.b) out = out.concat(actWords(C, e, p));
    });
    return (e._l = out);
  },

  /* ---- one change put back ---- */
  /* may this page write that document, as this person? The broker has the last word */
  writes(C, id, l) {
    if (C.isRo() || (l && l.obj && SAFE.endOf(C, l.obj))) return false;
    if (id === 'portfolio') return APP === 'plan' && C.canEditPlan();
    if (APP === 'plan') return false;
    if (id === 'orders') {
      const ps = !l ? [] : l.gone ? [l.x.path] : l.x.paths.map((p) => p.path), p = ps[0] || [], o = ((C.D.orders || {}).orders || {})[p[1]];
      if (!/^(exec|sales|mine|orders)$/.test(APP) || typeof ORDERS === 'undefined') return false;
      if (p[0] === 'tracking') return true;                                                  // whoever sees it may
      if (p[0] !== 'orders' || ps.some((x) => ACT_OWNWAY.test(x[2]))) return false;
      if ((l.gone && p.length === 2) || ps.some((x) => x[2] === 'ref')) return C.canEditPlan();      // an order deleted, or renumbered
      const r = o ? ORDERS.rights(C, p[1]) : null;
      return !!r && (r.sales || r.tech);
    }
    if (LIVE) { const r = C.net.reg[id]; return !!(r && r.writable); }
    return APP === 'spec' ? /^SPEC-/.test(id) : APP === 'exec' ? /^EXEC-/.test(id) : APP === 'sales' ? /^BIZ-/.test(id) : APP === 'mine' && /^(EXEC|BIZ)-/.test(id);
  },
  /* where that change stands now: gone (what it was on isn't there), here (what was deleted is back), back (it is as it was
     already), same (nobody has changed it since), text (what it is now), locked (its plan's lock covers it) */
  now(C, e, l) {
    const d = SAFE.docOf(C, e.doc), locked = () => SAFE.locks(C, e.doc, l.gone ? l.x.path : l.x.paths[0].path, (doc) => ACT.undone(C, doc, e, l));
    if (!d) return { gone: true };
    if (l.gone) return !actHolds(d, l) ? { gone: true } : actIsBack(C, e, l, d) ? { here: true } : { same: true, locked: locked() };
    const ps = l.x.paths.map((p) => ({ p: p, up: MERGE.get(d, p.path.slice(0, -1)), v: MERGE.get(d, p.path) }));
    if (ps.some((y) => y.up == null)) return { gone: true };
    if (ps.every((y) => MERGE.same(y.v, y.p.from))) return { back: true };
    const y = ps.find((z) => !MERGE.same(z.v, z.p.to));
    return { same: !y, text: y && y.v !== undefined ? SAFE.textOf(C, d, y.p.path, y.v) || '' : '', locked: locked() };
  },
  /* the document with that change taken back, and nothing else: values where they were, a deleted record with all that went
     with it, at the end of its list (the part kept doesn't say where in it that was), on top of whatever was changed since.
     Something new that was given its id keeps it: what comes back gets one of its own (December 25). A KPI's unit takes back what
     went with it: what it reads of the portal, and, when its numbers converted, the readings typed on it and the KPIs linked to it (December 26) */
  undone(C, doc, e, l) {
    if (!l.gone) {
      l.x.paths.forEach((p) => { MERGE.put(doc, p.path, p.from); (p.also || []).forEach((y) => MERGE.put(doc, y.path, y.mine)); });
      const u = actUnit(C, l);
      if (u) RD.portal.setUnit(RD.withPortfolio(C.D.portfolio, Object.assign({}, C.D.docs, C.D.spec, { [e.doc]: doc })), e.doc, { id: u.id, unit: u.from, from: u.to, keep: u.keep, rest: true });
      return doc;
    }
    const a = l.part.a, b = l.part.b, out = MERGE.three(b, MERGE.apart(b, SAFE.withIt(a, b, l.x.k), doc), doc).value;
    if (e.doc === 'orders' && l.x.list === 'orders') {      // it leaves the list of deleted orders
      const id = l.x.path[1], log = out.deleted || {};
      Object.keys(log).forEach((k) => { const o = (log[k].orders || []).filter((y) => y && y.id !== id); if (o.length) log[k].orders = o; else delete log[k]; });
    }
    return out;
  },
  putBack(C, e, l) {
    const it = l.what || l.own || F.cap(l.x.one || 'it'), id = e.doc, r = l.gone && actReads(l);
    C.setState({ act_ask: '' });
    if (!C.guard()) return false;
    const n = ACT.now(C, e, l);
    if (n.gone || n.here || n.back || n.locked) return false;     // it changed while the question was open
    const done = C.mutate((D) => { SAFE.setDoc(D, id, ACT.undone(C, SAFE.docOf(C, id), e, l)); if (id === 'orders') actOrderLog(C, D.orders, l); }, { msg: r ? r.done : l.gone ? it + ' is back.' : it + ' is back to how it was.', anyway: true, back: true });
    if (done) C.followSheets();      // the editor the history was opened from takes it in, or saving that editor would undo it
    return done;
  },

  /* ---- Planning: the rules ---- */
  readRules(C, still) {
    const s = ACT.s(C), r = s.rules || (s.rules = { st: '', d: null, why: null, busy: false }), put = (x) => { Object.assign(r, x); if (!still) C.bump(); };
    r.st = r.st || 'wait';
    ACT.ask(C, '/activity/rules').then((d) => put({ st: 'ok', d: d, why: null }), (e) => put({ st: 'err', why: actWhy(e) }));
  },
  turn(C, on) {
    const r = ACT.s(C).rules;
    if (!r || r.busy || !C.guard()) return;
    r.busy = true;
    C.bump();
    ACT.ask(C, '/activity/rules', { on: on }).then((d) => {
      Object.assign(r, { busy: false, st: 'ok', d: d, why: null });
      if (LIVE && C.net.who) C.net.who.rules = d.on ? 'on' : 'trial';
      C.bump();
      C.toast(d.on ? 'The rules are on.' : 'Back on trial: everything is saved.', 'ok');
    }, (e) => { r.busy = false; C.bump(); C.toast(actWhy(e).text, 'err'); });
  }
};

/* the unit a line put on a KPI: { id, from, to, keep: its numbers stayed as they were, in a unit that was mistyped or only reworded };
   null for a line about anything else */
function actUnit(C, l) {
  const at = (f) => l.x.paths.find((p) => p.path.length === 3 && p.path[0] === 'kpis' && p.path[2] === f), u = at('unit'), ends = l.x.paths.filter((p) => p.path[0] === 'kpis' && p.path[2] === 'target');      // its target, or the ends of a range that changed
  if (!u || !l.part || !u.path[1] || !u.path[1].v) return null;
  const a = l.part.a, b = l.part.b, id = u.path[1].v, out = (keep) => ({ id: id, from: u.from, to: u.to, keep: keep }), cv = SAFE.converted(C, a, b), x = cv.by(id), near = (p, q) => isFinite(Number(p)) && isFinite(Number(q)) && Math.abs(Number(p) * x - Number(q)) <= Math.abs(Number(q)) * 1e-9;
  if (!x) return out(true);
  if (ends.length) return out(!ends.every((t) => t.from != null && t.to != null && near(t.from, t.to)));
  /* its target isn't said to have changed: it was kept, or it has none, and then what else is in that unit says whether the numbers converted.
     What it reads of the portal, and the unit an experiment's key read names, are the new one's either way */
  return out(!MERGE.diff(a, b).some((c) => c.op === 'set' && c.path[c.path.length - 1] !== 'unit' && cv.is(c.path, c.from, c.to) && !(c.path[0] === 'kpiUpdates' && /^UPD-PORT-/.test((c.path[1] || {}).v))));
}

/* ------------------------------------------------------------ something deleted, brought back */
/* is what it was on still there? A tile's board, a KPI's key result or gate, a reading's KPI, the two gates of a link */
function actHolds(d, l) {
  const p = l.x.path, r = l.x.rec || {}, on = (list, id) => (d[list] || []).some((x) => x && x.id === id);
  if (l.list === 'kpiUpdates') return on('kpis', r.kpiId);
  if (l.list === 'kpis' && /^(keyResult|stageGate)$/.test(r.hostType)) return on(r.hostType === 'keyResult' ? 'keyResults' : 'stageGates', r.hostId);
  if (l.list === 'stageGateEdges') return on('stageGates', r.fromGate) && on('stageGates', r.toGate);
  return p.length < 3 || MERGE.get(d, p.slice(0, -1)) !== undefined;
}
/* is it back already? Ids are given out again, so what stands in its place can be something new. It is the thing itself when it is
   as it was, under its id or the one it came back with; else the saves since tell, by what they put there; and with nothing kept
   that tells, its name does (December 25) */
function actIsBack(C, e, l, d) {
  const a = l.part.a, b = l.part.b, p = l.x.path, up = p.slice(0, -1), last = p[p.length - 1], key = last.k || '', id = key ? last.v : last;
  if (l.list === 'kpiUpdates') {
    const had = (doc, u) => (doc.kpiUpdates || []).some((x) => x && x.id === u.id);
    return (a.kpiUpdates || []).filter((u) => u && u.kpiId === l.x.rec.kpiId && !had(b, u)).every((u) => had(d, u));
  }
  const all = (doc) => { const v = MERGE.get(doc, up); return Array.isArray(v) ? v.map((r) => [r && r[key], r]) : v && typeof v === 'object' ? Object.keys(v).map((k) => [k, v[k]]) : []; };
  const was = MERGE.get(a, p), bare = (r) => (key && r && typeof r === 'object' ? Object.assign({}, r, { [key]: 0 }) : r), it = (r) => MERGE.same(bare(r), bare(was)), there = all(d);
  if (there.some((x) => it(x[1]))) return true;
  const list = (ACT.s(C).of || {}).list || [];
  let other = false;
  for (let i = list.indexOf(e) - 1; i >= 0; i--) {
    for (const q of (list[i].doc === e.doc && list[i].parts) || []) {
      if (!q.a || !q.b) continue;
      const had = all(q.a), came = all(q.b).filter((x) => !had.some((y) => y[0] === x[0])), mine = came.find((x) => it(x[1]));
      if (mine) return there.some((x) => x[0] === mine[0]);      // brought back since; gone again since then, it can come back from here too
      if (came.some((x) => x[0] === id)) other = true;
    }
  }
  const at = MERGE.get(d, p), name = (r) => (r && (r.statement || r.name || r.text || r.title || r.what || r.problem)) || '';
  return !other && at !== undefined && name(at) === name(was);
}
/* a KPI's readings that went by themselves, in words; null for anything else */
function actReads(l) {
  if (l.list !== 'kpiUpdates') return null;
  const one = l.x.n === 1, it = one ? 'The reading of ' + l.val : F.cap(F.plural(l.x.n, 'reading')) + ' of ' + l.what;
  return { it: it.charAt(0).toLowerCase() + it.slice(1), done: it + (one ? ' is back.' : ' are back.'), here: one ? 'It’s already back.' : 'They’re already back.', go: one ? 'Bring it back' : 'Bring them back',
    say: (one ? 'It comes back to ' + l.what + ' with its date and who posted it.' : 'They come back to ' + l.what + ' with their dates and who posted them.') + ' It’s saved as your change.' };
}

/* ------------------------------------------------------------ small ones */
/* a moment's day and time where the person is; the sample's are the sample's own */
function actDay(ms) { return F.dayOfMs(LIVE ? ms - new Date(ms).getTimezoneOffset() * 60000 : ms); }
function actTime(ms) { return LIVE ? new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ') : F.time(ms); }
function actWhen(C, ms) { const t = C.D.today, d = actDay(ms); return d === t ? 'Today' : d === t - 1 ? 'Yesterday' : F.weekday(d) + ', ' + F.dayAuto(d, t); }
function actWho(e) { return e.by ? F.name(e.by) : e.app === 'ops' ? 'A maintenance script' : e.app === 'portal' ? 'The Analysis Portal' : 'Not signed in'; }
/* what a save came from, when it wasn't someone's own change: a backup put back, or samples in the Analysis Portal (December 23) */
const ACT_WHY = { stored: 'Analyzed', claimed: 'Claimed', corrected: 'Corrected in the portal', removed: 'Removed from the portal' };
function actFrom(C, e) {
  const n = e.note || {}, l = n.samples || [];
  return e.kind === 'restore' ? 'From the backup of ' + actCopy(C, e) : e.kind === 'portal' ? (l.length ? (ACT_WHY[n.why] || 'From the portal') + ': ' + l.slice(0, 3).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '') : 'Worked out again from the portal’s samples') : '';
}
function actN(n) { return Number(n || 0).toLocaleString('en-US'); }
function actQ(t) { return '“' + SAFE.clip(t, 76) + '”'; }
function actShort(t) { return String(t || '').length < 25 ? 'v' : ''; }     // kept on one line
function actBare(t) { return String(t || '').replace(/^“|”$/g, ''); }
function actLine(e, k, l) { return Object.assign({ k: e.id + ':' + k, what: '', text: '', val: '', sub: '', kind: '', obj: '', item: '', can: false }, l); }
function actWhy(e) {
  const d = (e && e.data) || {};
  if (!e || !e.status) return { k: 'away', text: 'Couldn’t reach the broker. Check your connection and try again.' };
  if (e.status === 401) return { k: 'signin', text: 'Your Hub sign-in has ended. Sign in to see this.' };
  if (e.status === 403) return { k: 'role', text: d.message || 'Only ' + ACT_OWN + ' see this.' };
  if (e.status === 503 && d.reason === 'off') return { k: 'off', text: 'The broker keeps no history yet: it has no volume to keep it on.' };
  return { k: 'err', text: d.message || 'The broker can’t answer right now. Try again in a minute.' };
}
/* an order keeps a log of its own: this is in it too */
function actOrderLog(C, doc, l) {
  const p = l.gone ? l.x.path : l.x.paths[0].path, o = p[0] === 'orders' ? (doc.orders || {})[p[1]] : null, v = C.viewer(), ps = l.x.parts || [];
  if (!o) return;
  o.changedAt = C.now(); o.changedBy = v ? v.email : '';
  o.history = (o.history || []).concat([{ id: ORD.newId('h'), at: o.changedAt, by: o.changedBy, what: l.gone ? (p.length === 2 ? 'Brought back: it had been deleted' : 'Brought back: ' + l.x.one + (l.x.name ? ' ' + l.x.name : '')) : 'Put back: ' + F.list(ps.map((y) => (y.label || 'a value') + (y.from ? ' to ' + actBare(y.from) : ''))) }]);
}
/* money stays with Sales and the leaders in the Orders app, here too */
function actHides(l) { return APP === 'orders' && typeof ORDERS !== 'undefined' && l.kind === 'orders' && /price|amount|invoice|payment/.test((l.labels || []).join(' ') + ' ' + l.list); }

/* ------------------------------------------------------------ what isn't a document's change */
function actSaid(C, e) {
  const n = e.note || {}, l = (what, text, val) => [actLine(e, 'said', { what: what, text: text, val: val || '' })];
  if (e.kind === 'rules') return l('The rules', n.on ? 'turned on' : 'back on trial');
  if (e.kind !== 'people') return null;
  const who = F.name(n.about), gone = (n.demoted || []).length ? '. No longer in that role: ' + F.list(n.demoted.map((x) => F.name(x))) : '';
  const role = (r) => { const w = F.roleLabel(r.orgRole) || 'Engineer', d = (r.leads || []).map((id) => { const x = (((C.D.portfolio || {}).divisions) || []).find((y) => y && y.id === id); return x ? x.name : id; }); return (/^(CTO|CEO)$/.test(w) ? w : w.toLowerCase()) + (d.length ? ' of ' + F.list(d) : '') + (r.role === 'admin' ? ', Hub admin' : ''); };
  if (n.act === 'roles') return l(who, 'role from ' + role(n.from || {}) + ' to', role(n.to || {}) + gone);
  return l(who, { added: 'can sign in, as', disabled: 'can no longer sign in', enabled: 'can sign in again', removed: 'removed from the Hub', pin: 'PIN reset' }[n.act] || 'account changed', n.act === 'added' ? role(n.to || {}) + gone : '');
}

/* ------------------------------------------------------------ a part of a save, in words */
function actWords(C, e, p) {
  const a = p.a, b = p.b, sw = SAFE.swap(C, a, b), out = [], by = (l, id) => (l || []).find((y) => y && y.id === id) || {};
  const PLAN = e.doc === 'portfolio', ORDS = e.doc === 'orders', kpi = (id) => by((b.kpis || []).concat(a.kpis || []), id);
  const base = (x) => {
    const r = x.rec || {}, long = r.statement || r.text || r.title || r.what || r.problem || (x.list === 'orders' && r.customer) || '';
    const host = x.list === 'kpis' ? r : x.list === 'kpiUpdates' ? kpi(r.kpiId) : {};
    const kind = PLAN ? 'plan' : ORDS ? 'orders' : /^SPEC/.test(e.doc) ? 'spec' : host.hostType === 'stageGate' ? 'gates' : ACT_KIND[x.list] || (/^etbTrees/.test(x.k) ? 'exp' : /^tasks$/.test(x.list) ? '' : 'krs');
    /* a step or a line is told with what it is part of: PO-1042, step “Built and tested” */
    const what = x.tag || (ACT_PART.test(x.list) && x.where ? x.where : x.name ? actQ(x.name) : x.where || F.cap(x.one));
    return actLine(e, p.ref + ':' + x.k, { what: what, sub: x.tag && long ? (ORDS ? String(long) : actQ(long)) : '', kind: kind, obj: x.obj || p.ref || '', item: x.item || '', list: x.list, x: x, part: p });
  };
  /* what a merge never has to say: an objective ended or reopened, a goal made tentative, committed or dropped */
  const wasC = RD.closedIn(a), isC = RD.closedIn(b);
  Object.keys(Object.assign({}, wasC, isC)).forEach((o) => {
    const x = isC[o], y = wasC[o];
    if (MERGE.same(x, y)) return;
    const next = x && x.status === 'continued' ? ((C.D.portfolio || {}).objectives || []).find((z) => z && z.id === x.to) : null, n = !!x && (!y || y.status !== x.status);
    out.push(actLine(e, 'end-' + o, { what: 'The objective', text: !x ? 'reopened' : !n ? 'how it ended changed' : x.status === 'continued' ? 'ended, and continues in' : 'ended as', val: !n ? '' : x.status === 'continued' ? (next ? F.q(next.quarter) : 'the next quarter') : x.status, sub: x && x.note ? actQ(x.note) : '', obj: o, kind: PLAN ? 'plan' : '' }));
  });
  const commit = (d) => { const m = {}; (d.commitState || []).forEach((r) => { if (r) m[r.kind + '|' + r.itemId] = r; }); return m; }, c0 = commit(a), c1 = commit(b);
  Object.keys(Object.assign({}, c0, c1)).forEach((k) => {
    const st = (r) => (r && /^(tentative|dropped)$/.test(r.status) ? r.status : 'committed'), z = c1[k], i = k.split('|')[1];
    if (st(c0[k]) === st(z)) return;
    const r = ACT.rec(C, i);
    out.push(actLine(e, 'commit-' + k, { what: r ? actQ(r.r.statement || r.r.name || i) : i, text: { tentative: 'made tentative', dropped: 'dropped', committed: 'committed' }[st(z)], sub: z && z.reason ? actQ(z.reason) : '', obj: i, item: i, kind: 'plan' }));
  });
  actPortal(C, e, p, kpi).forEach((l) => out.push(l));
  sw.back.forEach((x) => {
    if (x.list === 'objectiveState' || x.list === 'commitState' || x.list === 'portal') return;
    const l = base(x);
    if (x.list === 'kpiUpdates') {
      const k = kpi(x.rec.kpiId), had = {}, vals = (b.kpiUpdates || []).filter((u) => u.kpiId === x.rec.kpiId);
      (a.kpiUpdates || []).forEach((u) => { had[u.id] = 1; });
      const add = vals.filter((u) => !had[u.id]);
      out.push(Object.assign(l, { what: actQ(SAFE.kpiName(C, k, b) || x.of || 'A KPI'), sub: '', text: add.length > 1 ? 'new readings,' : 'new reading,', val: F.list(add.slice(0, 4).map((u) => SAFE.valueText(C, 'value', u.value, k, b, 'value'))) + (add.length > 4 ? ' and ' + (add.length - 4) + ' more' : '') }));
      return;
    }
    if (x.list === 'planVersions') {
      (b.planVersions || []).filter((v) => !(a.planVersions || []).some((z) => z.id === v.id)).forEach((v) => {
        const w = { lock: 'locked on its lock date', samples: 'changed in what it takes from the portal, now', orders: 'changed by an order, now', replan: 're-planned, now', deleted: 'deleted; kept as' }[v.kind] || (Number(v.v) === 1 ? 'committed, as' : 'revised, now');
        out.unshift(actLine(e, 'pv-' + v.id, { what: 'The plan', text: w, val: v.kind === 'lock' ? '' : 'version ' + v.v, sub: v.reason ? actQ(v.reason) : '', kind: 'gates', obj: v.objectiveId || '', auto: v.kind === 'lock' || v.kind === 'orders', plan: true }));
      });
      return;
    }
    if (x.list === 'planLockLog') {
      (b.planLockLog || []).filter((v) => !(a.planLockLog || []).some((z) => z.id === v.id)).forEach((v) => {
        out.push(actLine(e, 'pl-' + v.id, { what: PLAN && !p.ref ? actQ(SAFE.objName(C, v.objectiveId)) : 'The plan', text: { locked: 'locked', unlocked: 'unlocked for re-planning', deleted: 'deleted while it was locked' }[v.act] || v.act, sub: v.reason ? actQ(v.reason) : '', kind: 'plan', obj: v.objectiveId || '' }));
      });
      return;
    }
    out.push(Object.assign(l, { text: x.one.replace(/ of$/, '') + ' added' }));
  });
  sw.was.forEach((x) => {
    if (x.list === 'objectiveState' || x.list === 'commitState' || x.list === 'portal' || /^commitState|^objectiveState/.test(x.k)) return;
    const all = x.parts, y = (n) => all.find((z) => z.label === n), pass = y('passed date'), why = y('reason it was passed'), col = y('column'), st = y('status'), pd = y('planned date'), cd = y('committed date'), nm = y('name') || y('statement'), done = y('done date');
    /* a gate's commitment moves with its date, and a RAID entry's day and person go with its verdict: said once */
    const ps = all.filter((z) => !(z === cd && pd && pd.to === cd.to) && !(st && /^(date (decided|resolved)|who decided it|what followed it|outcome|)$/.test(z.label)));
    const l = Object.assign(base(x), { labels: all.map((z) => z.label) }), one = ps.length === 1 ? ps[0] : null, r = x.rec || {};
    if (nm && nm.to) { if (x.tag) l.sub = nm.to; else if (nm.from && l.what.indexOf(nm.from) >= 0) l.what = l.what.replace(nm.from, nm.to); else if (!ACT_PART.test(x.list)) l.what = nm.to; }      // by the name it has since
    if (pass && pass.to) {
      const g = by(b.stageGates, x.item), auto = g.completionMethod === 'auto', who = Array.isArray(g.passedBy) ? g.passedBy : [];
      Object.assign(l, auto ? { text: 'passed by itself: every target is met', auto: true, sub: who.length ? 'By ' + F.list(who) : l.sub } : { text: 'passed by hand, dated', val: pass.to, sub: why && why.to ? why.to : '' });
    } else if (pass) Object.assign(l, { text: 'no longer passed; it was', val: pass.from || '' });
    else if (col) Object.assign(l, { text: (col.from ? 'moved from ' + actBare(col.from) : 'moved') + ' to', val: actBare(col.to) });
    else if (done && x.list === 'steps') Object.assign(l, done.to ? { text: 'done, dated', val: done.to } : { text: 'no longer done; it was', val: done.from || '' });
    else if (st && one && l.kind === 'raid') Object.assign(l, { text: 'marked', val: st.to });
    else if (x.list === 'experiments') { const oc = y('outcome'), hy = y('verdict'); Object.assign(l, oc && oc.to !== '' ? { text: 'outcome recorded' } : hy && hy.to ? { text: 'verdict:', val: hy.to } : actParts(ps)); }
    else if (nm && one) Object.assign(l, x.tag ? { text: 'reworded; it was', val: nm.from } : { text: 'renamed, from', val: nm.from });
    else if (one && one.label === 'percent complete' && one.to === '100%') Object.assign(l, { text: 'marked', val: 'done' });
    else if (one && one.label === 'answer' && one.to) Object.assign(l, { text: 'answered:', val: String(one.to).replace(/ by [^,]+/, '') });
    else Object.assign(l, actParts(ps));
    if (r.auto && x.list === 'keyResults') l.auto = false;
    l.can = !l.auto && x.paths.length > 0;
    if (e.note && e.note.back) l.text = 'put back: ' + l.text;
    out.push(l);
  });
  sw.gone.forEach((x) => {
    if (x.list === 'objectiveState' || x.list === 'commitState' || x.list === 'portal') return;
    const l = base(x), read = x.list === 'kpiUpdates', log = /^plan(Versions|LockLog)$/.test(x.list), val = read && x.n === 1 ? SAFE.valueText(C, 'value', x.rec.value, kpi(x.rec.kpiId), a, 'value') : '';
    out.push(Object.assign(l, read ? { what: actQ(x.name || x.of), sub: '', text: val ? 'reading deleted; it was' : F.plural(x.n, 'reading') + ' deleted', val: val } : { text: x.one.replace(/ of$/, '') + ' deleted' }, { gone: true, can: !log && !!x.path }));
  });
  if (e.note && e.note.back) out.forEach((l) => { if (!l.can && l.x && !l.gone && / added$/.test(l.text)) l.text = 'brought back'; });
  return out.map((l) => (actHides(l) && !ORDERS.seesMoney(C) ? Object.assign(l, { val: '', text: F.list((l.labels || []).filter(Boolean)) + (l.labels ? ' changed' : l.text), sub: '', can: false, x: null }) : l));
}
/* what the Analysis Portal's samples and an objective's rule on them changed (December 23, mods/port): which sample each KPI reads now, and
   the rule itself. The readings come in and go by themselves, so none of these is put back here: that is done under Samples */
function actPortal(C, e, p, kpi) {
  const a = p.a, b = p.b, out = [], R = RD.portal, nm = (x) => F.name(x), add = (k, l) => out.push(actLine(e, p.ref + ':port-' + k, Object.assign({ kind: 'krs', obj: p.ref || '' }, l)));
  /* a sample's reading is known by its id; the broker keeps some of them by id and value alone (activity_store.py) */
  const nameIn = (u) => (u.src && u.src.sample) || String(u.id).slice(('UPD-PORT-' + u.kpiId + '-').length), reads = (d) => { const o = {}; (d.kpiUpdates || []).forEach((u) => { if (u && /^UPD-PORT-/.test(String(u.id))) (o[u.kpiId] = o[u.kpiId] || []).push(u); }); return o; }, was = reads(a), is = reads(b);
  Object.keys(Object.assign({}, b.portal, a.portal)).forEach((id) => {
    const x = (a.portal || {})[id] || null, y = (b.portal || {})[id] || null, on = (r) => !!(r && r.on), put = (k, text, val, sub) => add(id + k, { what: 'Samples', text: text, val: val || '', sub: sub || '', obj: id });
    if (on(y) && !on(x)) put('on', 'come from the Analysis Portal now:', R.modeWord(y.mode).toLowerCase(), F.cap(R.ruleText(y, nm)));
    else if (on(x) && !on(y)) put('off', 'no longer come from the Analysis Portal');
    else if (x && y) {
      if (x.mode !== y.mode) put('mode', 'how KPIs get their values from ' + R.modeWord(x.mode).toLowerCase() + ' to', R.modeWord(y.mode).toLowerCase());
      if (!MERGE.same(x.people || [], y.people || [])) put('who', 'whose samples count from ' + R.peopleText(x.people, nm) + ' to', R.peopleText(y.people, nm));
      if (!MERGE.same(x.build || [], y.build || [])) put('build', 'cell build from ' + (R.buildText(x.build) || 'any') + ' to', R.buildText(y.build) || 'any');
      /* one sample pinned, or one of each type of cell, for the KPIs that read that type (December 26) */
      const px = R.pins(x), py = R.pins(y), ty = {}, ks = (((C.D.docs || {})[e.doc] || {}).kpis || b.kpis || []).filter((k) => k && k.objectiveId === id && k.follow && k.hostType === 'keyResult');
      ks.forEach((k) => { ty[RD.analysisType(k.follow.a) || 'fc'] = 1; });
      py.forEach((n) => { if (px.indexOf(n) < 0) add(id + 'pin-' + n, { what: n, text: Object.keys(ty).length > 1 ? 'pinned: the KPIs on its type of cell read it' : 'pinned: every KPI reads it', obj: id }); });
      px.forEach((n) => { if (py.indexOf(n) < 0 && !(py.length && px.length === 1 && py.length === 1)) add(id + 'unpin-' + n, { what: n, text: 'no longer pinned', obj: id }); });      // another in its place says it already
    }
    const l0 = (x && x.left) || {}, l1 = (y && y.left) || {};
    Object.keys(l1).forEach((s) => { if (!l0[s]) add(id + 'l-' + s, { what: s, text: 'left out', sub: l1[s].why ? actQ(l1[s].why) : '', obj: id }); });
    Object.keys(l0).forEach((s) => { if (!l1[s] && y) add(id + 'b-' + s, { what: s, text: 'counts again', obj: id }); });
  });
  /* what it reads is the same: the same samples with the same values, in the new unit when that changed */
  const cv = SAFE.converted(C, a, b), alike = (l, m) => l.length === m.length && m.every((u) => l.some((z) => z.id === u.id && Math.abs(Number(z.value) - Number(u.value)) <= Math.abs(Number(u.value)) * 1e-9));
  Object.keys(Object.assign({}, was, is)).forEach((id) => {
    const q = cv.by(id) || 1, x = (was[id] || []).map((u) => Object.assign({}, u, { value: Number(u.value) * q })), y = is[id] || [], k = (b.kpis || []).find((z) => z && z.id === id);
    if (!k || alike(x, y) || (!y.length && (b.kpiUpdates || []).some((u) => u && u.kpiId === id && /^UPD-KEPT-/.test(String(u.id))))) return;   // its KPI went, or it is typed by hand again: that is said by itself
    const val = (v) => SAFE.valueText(C, 'value', v, k, b, 'value'), stat = k.targetType === 'statistical', of = (l) => (stat ? RD.computeStat(k.statistic || 'average', l.map((u) => Number(u.value))) : l[0] && Number(l[0].value));
    const names = (l) => l.map(nameIn), came = names(y).filter((s) => names(x).indexOf(s) < 0), left = names(x).filter((s) => names(y).indexOf(s) < 0), some = (l) => l.slice(0, 3).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
    add('k-' + id, { what: actQ(SAFE.kpiName(C, k, b) || 'A KPI'), item: k.hostId || '', obj: k.objectiveId || p.ref || '', auto: true, kind: k.hostType === 'stageGate' ? 'gates' : 'krs', text: y.length ? 'reads' : 'reads no sample any more', val: y.length && !(p.some || []).some((z) => z === id) ? val(Number(Number(of(y)).toPrecision(4))) : '',
      sub: !y.length ? 'It read ' + some(names(x)) : stat ? F.plural(y.length, 'sample') + (came.length ? ', with ' + some(came) : '') + (left.length ? (came.length ? ' and' : ',') + ' without ' + some(left) : '') : 'From ' + names(y)[0] + (x.length && !stat ? (left.length ? ', in place of ' + val(Number(x[0].value)) + ' from ' + some(names(x)) : ', analyzed again') : '') });
  });
  return out;
}
/* the parts of one thing that changed, in a line */
function actParts(ps) {
  if (!ps.length) return { text: 'changed' };
  if (ps.length === 1) {
    const y = ps[0], n = y.label || 'something';
    return y.from == null || y.to == null ? { text: n + ' changed' } : y.to === '' ? { text: n + ' cleared; it was', val: y.from } : { text: n + (y.from ? ' from ' + y.from + ' to' : ' set to'), val: y.to };
  }
  return { text: F.list(ps.slice(0, 3).map((y) => (y.from == null || y.to == null ? (y.label || 'something') + ' changed' : y.from ? y.label + ' from ' + y.from + ' to ' + (y.to || 'none') : y.label + ' set to ' + y.to))) + (ps.length > 3 ? ' and ' + (ps.length - 3) + ' more' : '') };
}

/* ------------------------------------------------------------ the history of one thing */
/* saves by day, one person's within ten minutes in one block */
function actGroups(C, list, lineVM) {
  const days = [];
  list.forEach((x) => {
    const w = actWhen(C, x.e.at);
    let d = days[days.length - 1];
    if (!d || d.title !== w) days.push(d = { k: 'd-' + actDay(x.e.at), title: w, saves: [] });
    const p = d.saves[d.saves.length - 1], from = actFrom(C, x.e);
    if (p && p.by === x.e.by && p.app === x.e.app && !p.from && !from && p.last - x.e.at < ACT_BLOCK) { p.lines = p.lines.concat(x.lines.map((l) => lineVM(x.e, l))); p.last = x.e.at; return; }
    d.saves.push({ k: 's-' + x.e.id, by: x.e.by, app: x.e.app, last: x.e.at, name: actWho(x.e), initials: x.e.by ? F.initials(x.e.by) : '?', time: actTime(x.e.at), from: from, hasFrom: !!from, lines: x.lines.map((l) => lineVM(x.e, l)) });
  });
  return days;
}
function actCopy(C, e) { const m = /^(\d{4}-\d{2}-\d{2})/.exec((e.note || {}).copy || ''); return m ? F.dayAuto(F.fromIso(m[1]), C.D.today) : 'an earlier night'; }
function actLineVM(C, e, l, self) {
  const own = !!self && l.what === self, S = C.state, asking = S.act_ask === l.k, can = !!l.can && ACT.writes(C, e.doc, l), n = asking ? ACT.now(C, e, l) : null, p = l.x && l.x.parts && l.x.parts.length === 1 ? l.x.parts[0] : null;
  const to = l.gone || !p || !p.from ? '' : actBare(p.from), it = l.what || self || '', r = l.gone && can ? actReads(l) : null, no = !!n && (n.gone || n.here || n.back || n.locked);
  return {
    k: l.k, what: own ? '' : l.what, text: own ? F.cap(l.text) : l.text, val: l.val, hasVal: !!l.val, vcls: actShort(l.val), sub: own ? '' : l.sub, hasSub: !own && !!l.sub, cls: 'act-l' + (asking ? ' on' : '') + (l.auto ? ' auto' : ''), hasWhat: !own && !!l.what,
    can: can && !asking, back: l.gone ? 'Bring back' : 'Put back', backAria: (l.gone ? 'Bring back ' : 'Put back ') + (r ? r.it : it),
    hasCmp: !!l.plan && !!l.obj && !!MODS.plk && APP !== 'orders', cmp: () => C.pushSheet('plk.hist', { objId: l.obj }, {}),
    ask: () => C.setState({ act_ask: l.k }), asking: asking && can,
    say: !asking ? '' : n.locked ? 'Its plan is locked, so this goes through a revision of the plan.' : n.here ? (r ? r.here : 'It’s already back.') : n.gone ? 'What it was on isn’t there any more.' : n.back ? 'It’s already back to how it was.'
      : r ? r.say : l.gone ? it + (l.x.list === 'orders' ? ' comes back with its lines, steps, shipments and payments. What it had in Execution comes back from its objective’s own activity. It’s saved as your change.' : ' comes back with everything it had. It’s saved as your change.')
        : (n.same ? '' : 'It has changed again since' + (n.text ? ': it’s ' + n.text + ' now. ' : '. ')) + F.cap(p && p.label ? p.label : 'it') + ' goes back to ' + (p && p.from ? p.from : p && p.from === '' ? 'nothing' : 'how it was') + '. It’s saved as your change.',
    ok: asking && !no, go: () => ACT.putBack(C, e, l), goLabel: r ? r.go : l.gone ? 'Bring it back' : to && to.length < 18 ? 'Put ' + to + ' back' : 'Put it back', no: () => C.setState({ act_ask: '' }), noLabel: no ? 'Close' : 'Cancel'
  };
}
function actSince(C, f) { return f.began ? F.dayY(actDay(f.began)) : ''; }
function actListVM(C) {
  const t = C.sheet(), d = t.data, S = C.state, s = ACT.s(C), f = s.of || (s.of = ACT.feed('/activity/of?ref=' + encodeURIComponent(d.ref) + (d.item ? '&item=' + encodeURIComponent(d.item.id) : '')));
  ACT.fresh(C, f);
  const x = ACT.rec(C, d.ref), r = (x && x.r) || {}, own = x && x.list === 'orders' ? (typeof ORD !== 'undefined' && ORD.label ? ORD.label(r) : r.ref) : r.statement || r.name || d.ref;
  const all = f.list.map((e) => ({ e: e, lines: ACT.lines(C, e).filter((l) => !d.item || l.item === d.item.id) })).filter((y) => y.lines.length);
  const n = {}; all.forEach((y) => y.lines.forEach((l) => { n[l.kind] = (n[l.kind] || 0) + 1; }));
  const kinds = ACT_NAMES.filter((k) => n[k[0]]), on = kinds.some((k) => k[0] === S.act_kind) ? S.act_kind : '';
  const list = !on ? all : all.map((y) => ({ e: y.e, lines: y.lines.filter((l) => l.kind === on) })).filter((y) => y.lines.length), since = actSince(C, f);
  /* nothing on this page to show yet, and there is more: read on */
  if (f.st === 'ok' && f.more && !f.busy && !all.length && !f.why && f.list.length < ACT_MOST) { if (LIVE) C.later(() => ACT.read(C, f, true), 0); else ACT.read(C, f, true, true); }
  return {
    title: d.item ? 'Activity on ' + d.item.name : 'Activity', sub: d.item ? d.item.sub : own,
    hasKinds: !d.item && kinds.length > 1 && x && x.list === 'objectives',
    kinds: [['', 'Everything']].concat(kinds).map((k) => ({ label: k[1], n: k[0] ? n[k[0]] + (f.more ? '+' : '') : '', hasN: !!k[0], cls: 'chip' + (on === k[0] ? ' on' : ''), on: on === k[0] ? 'true' : 'false', pick: () => C.setState({ act_kind: k[0], act_ask: '' }) })),
    days: actGroups(C, list, (e, l) => actLineVM(C, e, l, d.item && d.item.name)), wait: !f.st, err: !!f.why, errText: f.why ? f.why.text : '', again: () => (f.why && f.why.k === 'signin' && LIVE ? WHO.open(C, 'ended') : ACT.read(C, f)), againLabel: f.why && f.why.k === 'signin' ? 'Sign in' : 'Try again',
    none: f.st === 'ok' && !list.length && !f.more, noneText: since ? 'Nothing has changed here since ' + since + '.' : 'Nothing has been kept yet.',
    more: f.st === 'ok' && f.more, moreLabel: f.busy === 'more' ? 'Reading…' : 'Show earlier changes', moreOff: !!f.busy, readMore: () => ACT.read(C, f, true),
    foot: since && !f.more ? 'Kept since ' + since + ', the day the broker began recording who saved what.' : '', hasFoot: !!since && !f.more && f.st === 'ok',
    whole: !!d.item && ACT.sees(C, d.ref), showAll: () => ACT.open(C, d.ref, null), allLabel: 'All activity on this ' + (x && x.list === 'objectives' ? 'objective' : 'item')
  };
}

/* ------------------------------------------------------------ every change, for the CTO and the CEO (Planning) */
function actAllVM(C) {
  const S = C.state, s = ACT.s(C), P = C.D.portfolio || {}, ref = !!S.act_ref, span = S.act_span || '7', who = S.act_who || '', where = S.act_where || '', q = String(S.act_q || '').trim().toLowerCase();
  const divs = (P.divisions || []).filter((d) => d && d.id), t = C.D.today, from = span === 'all' ? 0 : F.msOfDay(t - (Number(span) - 1)) + (LIVE ? new Date(F.msOfDay(t)).getTimezoneOffset() * 60000 : 0);
  const path = '/activity?since=' + from + (who ? '&by=' + (who === '?' ? '' : encodeURIComponent(who)) : '') + (where ? '&where=' + encodeURIComponent(where) : '') + (ref ? '&would=1' : '');
  if (!s.all || s.all.path !== path) { const had = s.all; s.all = ACT.feed(path); if (had) s.all.people = had.people; }
  const f = s.all, r = s.rules;
  ACT.fresh(C, f);
  if (!r || (r.st === 'ok' && r.at !== ACT.stamp(C))) { if (r) r.at = ACT.stamp(C); if (LIVE) { s.rules = r || { st: 'wait', d: null }; s.rules.at = ACT.stamp(C); C.later(() => ACT.readRules(C), 0); } else ACT.readRules(C, true); }
  const rules = (s.rules && s.rules.d) || null, on = !!(rules && rules.on);
  const place = (e, l) => {
    const o = l.obj && (P.objectives || []).find((x) => x && x.id === l.obj);
    return o ? o.statement || o.id : e.doc === 'portfolio' ? 'The plan' : e.doc === 'orders' ? 'Orders' : /^SPEC-/.test(e.doc) ? 'Specifications' : e.app === 'hub' ? 'People and roles' : ((divs.find((d) => new RegExp('-' + d.id + '$').test(e.doc)) || {}).name || (e.kind === 'rules' ? 'Who may change what' : ''));
  };
  const list = f.list.map((e) => ({ e: e, lines: ACT.lines(C, e) })).filter((x) => x.lines.length && (!q || (actWho(x.e) + ' ' + x.lines.map((l) => [l.what, l.text, l.val, l.sub, place(x.e, l)].join(' ')).join(' ')).toLowerCase().indexOf(q) >= 0));
  /* a search looks through everything there is to look through */
  const busy = f.busy === 'more', look = !!q && f.st === 'ok' && f.more && !f.why && f.list.length < ACT_MOST;
  if (look && !f.busy) { if (LIVE) C.later(() => ACT.read(C, f, true), 0); else ACT.read(C, f, true, true); }
  const days = [], open = S.act_open || {};
  list.forEach((x) => {
    const e = x.e, w = actWhen(C, e.at), stop = (e.would || []).map((y) => ACT_STOP[y.rule]).filter(Boolean);
    let d = days[days.length - 1];
    if (!d || d.title !== w) days.push(d = { k: 'a-' + actDay(e.at), title: w, rows: [] });
    const p = d.rows[d.rows.length - 1], lines = x.lines.map((l) => ({ k: l.k, what: l.what, hasWhat: !!l.what, text: l.text, val: l.val, hasVal: !!l.val, vcls: actShort(l.val), sub: l.sub, hasSub: !!l.sub })), at = x.lines.map((l) => place(e, l)).filter(Boolean);
    const from = actFrom(C, e), odd = e.note && e.note.unchecked ? 'The broker couldn’t check this one, so it was saved.' : '';
    if (p && !ref && !from && !p.from && !odd && !p.odd && p.by === e.by && p.appId === e.app && p.last - e.at < ACT_BLOCK) { p.all = p.all.concat(lines); p.at = p.at.concat(at); p.last = e.at; return; }
    d.rows.push({ k: 'r-' + e.id, by: e.by, appId: e.app, last: e.at, time: actTime(e.at), name: actWho(e), initials: e.by ? F.initials(e.by) : '?', all: lines, at: at, from: from, app: ACT_APP[e.app] || '', odd: odd, rule: odd || K.uniq(stop).join(' '), hasRule: !!odd || (ref && stop.length > 0), saved: e.kind === 'refused' ? 'Not saved' : '' });
  });
  days.forEach((d) => d.rows.forEach((r2) => {
    const full = !!open[r2.k], n = r2.all.length, more = n - ACT_ROWS;
    r2.lines = full || more <= 1 ? r2.all : r2.all.slice(0, ACT_ROWS); r2.hasMore = more > 1; r2.more = full ? 'Show less' : 'Show ' + more + ' more'; r2.exp = full ? 'true' : 'false'; r2.hasFrom = !!r2.from; r2.hasSaved = !!r2.saved;
    r2.toggle = () => { const o = Object.assign({}, C.state.act_open); if (o[r2.k]) delete o[r2.k]; else o[r2.k] = true; C.setState({ act_open: o }); };
    r2.where = K.uniq(r2.at).slice(0, 2).join(', ') + (K.uniq(r2.at).length > 2 ? ' and ' + (K.uniq(r2.at).length - 2) + ' more' : '') || '—';
  }));
  const since = actSince(C, f), people = K.uniq((f.people || []).map((p) => p || '?').concat(who ? [who] : [])).sort((x, y) => (x === '?') - (y === '?') || F.name(x).localeCompare(F.name(y))), stops = rules ? rules.stopped : 0;
  const trial = 'What the broker would have refused since the trial began' + (rules && (rules.at || rules.began) ? ' on ' + F.dayAuto(actDay(rules.at || rules.began), t) : '') + '. All of it was saved.';
  return {
    ref: ref, sub: ref ? (on ? 'What the broker has refused since the rules were turned on. None of it was saved.' : trial) : 'Every saved change, in every app' + (since ? ', since ' + since : '') + '. Only you and ' + ((C.viewer() || {}).orgRole === 'ceo' ? 'the CTO' : 'the CEO') + ' see this list.',
    views: [['', 'Changes'], ['1', on ? 'Refused' : 'Would be refused']].map((v) => ({ label: v[1], n: v[0] && rules ? actN(stops) : '', hasN: !!v[0] && !!rules, on: ref === !!v[0] ? 'true' : 'false', pick: () => C.setState(Object.assign({ act_ref: !!v[0], act_open: {} }, v[0] ? { act_span: 'all' } : {})) })),
    spans: [['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['all', 'All']].map((v) => ({ label: v[1], on: span === v[0] ? 'true' : 'false', pick: () => C.setState({ act_span: v[0] }) })),
    who: who, whoOpts: [{ v: '', label: 'Everyone' }].concat(people.map((p) => ({ v: p, label: p === '?' ? 'Not signed in' : F.name(p) }))), onWho: (e) => C.setState({ act_who: e && e.target ? e.target.value : e }),
    where: where, whereOpts: [{ v: '', label: 'Everywhere' }, { v: 'portfolio', label: 'The plan' }].concat(divs.map((d) => ({ v: d.id, label: d.name || d.id })), [{ v: 'orders', label: 'Orders' }, { v: 'people', label: 'People and roles' }]), onWhere: (e) => C.setState({ act_where: e && e.target ? e.target.value : e }),
    q: S.act_q || '', onQ: (e) => C.setState({ act_q: e && e.target ? e.target.value : e }),
    days: days, table: days.length > 0, wait: !f.st, err: !!f.why, errText: f.why ? f.why.text : '', again: () => (f.why && f.why.k === 'signin' && LIVE ? WHO.open(C, 'ended') : ACT.read(C, f)), againLabel: f.why && f.why.k === 'signin' ? 'Sign in' : 'Try again',
    none: f.st === 'ok' && !days.length && !look && !f.why, noneText: f.list.length || who || where || q || span !== 'all' ? 'No change matches these filters.' : ref ? 'Nothing ' + (on ? 'has been' : 'would have been') + ' refused.' : 'Nothing has been kept yet.',
    more: f.st === 'ok' && f.more && !look, moreLabel: busy ? 'Reading…' : 'Show earlier changes', moreOff: !!f.busy, readMore: () => ACT.read(C, f, true), looking: look, lookText: 'Looking through earlier changes: ' + actN(f.list.length) + ' so far.'
  };
}

/* ------------------------------------------------------------ the rules, and the trial before they are on (Planning's Settings) */
function actRulesVM(C) {
  const s = ACT.s(C), r = s.rules, d = r && r.d, on = !!(d && d.on), t = C.D.today, day = (ms) => { const x = actDay(ms); return x === t ? 'today' : F.dayAuto(x, t); };
  if (!r) { if (LIVE) { s.rules = { st: 'wait', d: null }; C.later(() => ACT.readRules(C), 0); } else ACT.readRules(C, true); }
  const q = s.rules, D = q.d, why = q.why, since = D ? D.at || D.began : null;
  return {
    on: on, trial: !!D && !on, ready: !!D, wait: q.st === 'wait' && !D, rows: ACT_RULES.map((x, i) => ({ k: 'r' + i, what: x[0], who: x[1] })),
    st: 'st ' + F.tone(!D ? (why && why.k !== 'off' ? 'bad' : 'warn') : D.on ? 'ok' : 'info'), head: !D ? (why ? (why.k === 'off' ? 'Not kept yet' : 'Can’t read it now') : 'Reading…') : (D.on ? 'On' : 'On trial') + (since ? ' since ' + day(since) : '') + (D.on && D.by ? ', turned on by ' + F.name(D.by) : ''),
    text: !D ? (why ? why.text + (why.k === 'off' ? ' In Railway, attach a volume to the broker with the mount path /data, then deploy it again.' : '') : '') : D.on ? 'A change that breaks a rule isn’t saved. The person is told who can make it, and their other changes still save.' : 'Everything is saved. The broker checks each save and notes what it would have refused.',
    count: !D ? '' : actN(D.checked) + (D.checked === 1 ? ' save checked. ' : ' saves checked. ') + (D.on ? (D.stopped ? actN(D.stopped) + (D.stopped === 1 ? ' was refused.' : ' were refused.') : 'None was refused.') : D.stopped ? actN(D.stopped) + ' would have been refused.' : 'None would have been refused.') + (D.unchecked ? ' ' + actN(D.unchecked) + ' couldn’t be checked, and went in.' : ''), hasCount: !!D,
    see: () => { C.closeAllSheets(); C.setState({ tab: 'activity', act_ref: true, act_span: 'all', act_who: '', act_where: '', act_q: '' }); }, hasSee: !!D && D.stopped > 0, seeLabel: D && D.stopped === 1 ? 'See it' : 'See those ' + actN(D ? D.stopped : 0),
    again: () => ACT.readRules(C), canAgain: !D && !!why && why.k !== 'off', busy: !!q.busy || C.isRo(),
    goLabel: on ? 'Back to the trial' : 'Turn the rules on', goCls: on ? 'btn sm' : 'btn sm pri',
    go: () => (on ? C.confirm({ title: 'Go back to the trial?', body: 'Everything is saved again, from any page, and the broker only notes what it would have refused.', ok: 'Back to the trial', onOk: () => ACT.turn(C, false) })
      : C.confirm({ title: 'Turn the rules on?', body: 'From now on the broker refuses a change that breaks one of these rules, from any page, and a page nobody is signed in on can’t save. You or ' + ((C.viewer() || {}).orgRole === 'ceo' ? 'the CTO' : 'the CEO') + ' can go back to the trial at any time.', ok: 'Turn them on', onOk: () => ACT.turn(C, true) }))
  };
}

MODS.act = {
  state: { act_kind: '', act_ask: '', act_ref: false, act_span: '7', act_who: '', act_where: '', act_q: '', act_open: {} },
  vm(C, ctx) {
    const t = C.sheet(), k = t && t.kind, may = APP === 'plan' && C.canEditPlan() && ACT.on(C), d = (t && t.data) || {};
    return {
      head: APP !== 'plan' && APP !== 'orders' && ctx.objId ? ACT.head(C, ctx.objId) : null,
      sheet: (k === 'ord.order' || k === 'ped.edit' || k === 'ped.lineage') && d.id ? ACT.head(C, d.id) : null,
      list: k === 'act.list' ? actListVM(C) : null,
      all: may && C.state.tab === 'activity' ? actAllVM(C) : null,
      settings: may && k === 'shell.settings' ? Object.assign(actRulesVM(C), { open: () => C.pushSheet('act.rules', {}, {}) }) : null,
      rules: may && k === 'act.rules' ? actRulesVM(C) : null
    };
  }
};

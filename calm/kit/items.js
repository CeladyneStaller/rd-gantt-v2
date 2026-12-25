/* ============================================================================
   Calm kit: ITEMS, the item cards (December 9, 2026; claude/item-hover-cards.md, the canvas "R&D suite: hover cards
   for items"). Rest the pointer on something people make (an objective, a key result, a KPI, a stage-gate, a tile, a
   risk, an experiment, an order, a milestone, a specification) and a card says what a click does there, then a short
   summary of that item in the words and numbers its page already uses. The help module (mods/help) draws the card;
   this holds what it draws from. No DOM.

     ITEMS.kind(id, { label, build(C, id, at) })   a kind of item, registered by the module that owns it (its mod.js,
                     or the app's shell). build returns the card { code, name, sub, av, act, kindLabel, parts } or
                     null; at says where it is shown: { page, key, app } (a key result's status follows its page, H-6).
                     A kind with no build is drawn as its first line only (H-5: a heading, a tile that is its summary)
     ITEMS.card(C, kind, id, at)                    the builder's card, or null (no builder, no such item)
     ITEMS.shape(card, first)                       the card ready for mods/help's template, with its first line
     ITEMS.part                                     the parts a builder puts together, in order:
       status(items, tags, pill)    score(num, tone, word, lines, small)    value(num, line1, line2)
       bar(pct, tone, { hatch, tick, left, right })  rows(head, items, right)  gates(label, tracks)
       steps(items, { labels, left, right })         facts(items)             quote(text, k)
       att(tone, text, icon)
       Text that mixes weights is a list of segments [{ t, b, tone, code, tag }] or a plain string (code: a faint
       code such as SG-A3; tag: a chip such as KR1).
     ITEMS.parse('kr:KR-1') -> { kind: 'kr', id: 'KR-1' }
     ITEMS.octx(C, objId)   an objective's division document, engine map and schedule, in any app
     ITEMS.height(shaped)   about how tall the card draws, so it goes above its item when there's no room below
   The objective's card and the stage-gate's are here, as every app that shows them shares them (Execution, Sales,
   My Projects, Planning; gates in Orders too). Every other kind is built by the module that owns it, with the
   helpers below (a KPI's value and target, the RAID log's count) so an item reads the same in every app.
   Decided December 9 (H-1 to H-8): every kind in all six apps; the first line says what a click does there; a key
   result's status as its page shows it; up to five parts listed (ROWS); 336 px wide like the help card.
   ========================================================================== */
const ITEMS = (function () {
  const KINDS = {};
  const ROWS = 5;          /* up to five listed (H-8) */
  const ALARM = 10;        /* the schedule alarm, days behind (the shells' SHELL_SLIP_ALARM) */
  const TONES = ['ok', 'warn', 'bad', 'info', 'none'];
  const ICONS = ['warn', 'clock', 'trend', 'arrow', 'check', 'link', 'user'];
  const ORD_N = ['1st', '2nd', '3rd'];

  function tone(t) { return TONES.indexOf(t) >= 0 ? t : 'none'; }
  function txt(v) { return v == null ? '' : String(v); }
  /* the Gates tab's orders (mods/gates gxSortDue, gxSetsOf): gates by planned date, then name; workstreams by order */
  function byDate(a, b) {
    const pa = a.plannedDate == null ? Infinity : a.plannedDate, pb = b.plannedDate == null ? Infinity : b.plannedDate;
    return (pa - pb) || String(a.name || '').localeCompare(String(b.name || '')) || String(a.id).localeCompare(String(b.id));
  }
  function setsOf(doc, objId) {
    return ((doc && doc.stageGateSets) || []).filter((s) => s && s.objectiveId === objId).slice()
      .sort((a, b) => ((a.order || 0) - (b.order || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
  }
  function nth(n) { return ORD_N[n - 1] || n + 'th'; }

  /* ------------------------------------------------------------------ the registry */
  function kind(id, def) { KINDS[id] = Object.assign({ id: id, label: id }, def || {}); }
  function kindOf(id) { return KINDS[id] || null; }
  function kinds() { return Object.keys(KINDS); }
  function parse(v) {
    const s = txt(v).trim();
    const i = s.indexOf(':');
    if (i <= 0 || i === s.length - 1) return null;
    return { kind: s.slice(0, i), id: s.slice(i + 1) };
  }

  /* ------------------------------------------------------------------ the parts a builder returns */
  const part = {
    status(items, tags, pill) { return { t: 'status', items: (items || []).filter(Boolean), tags: (tags || []).filter(Boolean), pill: pill || null }; },
    score(num, tn, word, lines, small) { return { t: 'score', num: txt(num), tone: tone(tn), word: txt(word), lines: (lines || []).filter(Boolean), small: !!small }; },
    value(num, line1, line2) { return { t: 'value', num: txt(num), line1: txt(line1), line2: txt(line2) }; },
    bar(pct, tn, o) { o = o || {}; return { t: 'bar', pct: pct, tone: tone(tn), hatch: o.hatch, tick: o.tick, left: o.left, right: txt(o.right) }; },
    rows(head, items, right) { return { t: 'rows', head: txt(head), right: txt(right), items: (items || []).filter(Boolean) }; },
    gates(label, tracks) { return { t: 'gates', label: txt(label), tracks: tracks || [] }; },
    steps(items, o) { o = o || {}; return { t: 'steps', items: items || [], labels: o.labels !== false, left: o.left, right: txt(o.right) }; },
    facts(items) { return { t: 'facts', items: (items || []).filter((x) => x && x.v != null && x.v !== '' && !(Array.isArray(x.v) && !x.v.length)) }; },
    quote(text, k) { return { t: 'quote', text: txt(text), k: txt(k) }; },
    att(tn, text, icon) { return { t: 'att', tone: tone(tn), text: text, icon: ICONS.indexOf(icon) >= 0 ? icon : 'warn' }; }
  };

  /* ------------------------------------------------------------------ shaped for the template (no expressions there) */
  function segs(x) {
    const list = Array.isArray(x) ? x : x == null || x === '' ? [] : [{ t: String(x) }];
    return list.filter((g) => g && g.t != null && g.t !== '').map((g, i) => ({
      k: 'g' + i, t: String(g.t), isB: !!g.b && !g.code && !g.tag, isCode: !!g.code && !g.tag, isTag: !!g.tag, isPlain: !g.b && !g.code && !g.tag,
      cls: g.tone ? 'tx-' + tone(g.tone) : ''
    }));
  }
  function plain(x) { return segs(x).map((g) => g.t).join(''); }
  const BLANK = {
    isStatus: false, isScore: false, isValue: false, isBar: false, isRows: false, isGates: false, isSteps: false,
    isFacts: false, isQuote: false, isAtt: false
  };
  const ICON_FLAGS = (icon) => ({ iWarn: icon === 'warn', iClock: icon === 'clock', iTrend: icon === 'trend', iArrow: icon === 'arrow', iCheck: icon === 'check', iLink: icon === 'link', iUser: icon === 'user' });
  function shapePart(p, i) {
    const o = Object.assign({ k: 'ip' + i + p.t }, BLANK);
    if (p.t === 'status') {
      return Object.assign(o, {
        isStatus: true,
        items: p.items.map((s, j) => ({ k: 's' + j, dot: 'dot t-' + tone(s.tone), word: txt(s.word) })),
        tags: p.tags.map((t, j) => ({ k: 't' + j, t: txt(t) })),
        hasPill: !!p.pill, pillCls: p.pill ? 'pill t-' + tone(p.pill.tone) : '', pill: p.pill ? txt(p.pill.text) : ''
      });
    }
    if (p.t === 'score') {
      return Object.assign(o, {
        isScore: true, numCls: 'itc-num' + (p.small ? ' sm' : ''), num: p.num, dot: 'dot t-' + p.tone, word: p.word,
        lines: p.lines.map((l, j) => ({ k: 'l' + j, t: txt(l) }))
      });
    }
    if (p.t === 'value') return Object.assign(o, { isValue: true, num: p.num, line1: p.line1, line2: p.line2, hasLine2: !!p.line2 });
    if (p.t === 'bar') {
      const pct = Math.max(0, Math.min(100, Math.round(Number(p.pct) || 0)));
      const hatch = p.hatch != null && isFinite(p.hatch) && Math.min(100, p.hatch) > pct ? Math.min(100, Math.round(p.hatch)) : null;
      const tick = p.tick != null && isFinite(p.tick) ? Math.max(0, Math.min(100, p.tick)) : null;
      const left = segs(p.left);
      return Object.assign(o, {
        isBar: true, fillCls: 'fill t-' + p.tone, fillStyle: 'width:' + pct + '%',
        hasHatch: hatch != null, hatchCls: 'hatch t-' + p.tone, hatchStyle: hatch != null ? 'left:' + pct + '%;width:' + (hatch - pct) + '%' : '',
        hasTick: tick != null, tickStyle: tick != null ? 'left:calc(' + (Math.round(tick * 10) / 10) + '% - 1px)' : '',
        hasCap: left.length > 0 || !!p.right, left: left, right: p.right
      });
    }
    if (p.t === 'rows') {
      const items = p.items.slice(0, ROWS).map((r, j) => ({
        k: 'r' + j, hasDot: !!r.tone, cls: r.tone ? 'itc-r' : 'itc-r nodot', dot: 'dot t-' + tone(r.tone),
        hasCode: !!r.code, code: txt(r.code), name: txt(r.name),
        vCls: 'v' + (r.vtone === 'mut' ? ' mut' : r.vtone ? ' t-' + tone(r.vtone) : ''), value: txt(r.value),
        hasSmall: !!r.small, small: txt(r.small)
      }));
      const more = p.items.length - items.length;
      return Object.assign(o, { isRows: true, hasHead: !!(p.head || p.right), head: p.head, right: p.right, items: items, hasMore: more > 0, more: more > 0 ? 'and ' + more + ' more' : '' });
    }
    if (p.t === 'gates') {
      return Object.assign(o, {
        isGates: true, label: p.label,
        tracks: p.tracks.map((tr, j) => ({
          k: 't' + j, hasW: !!tr.w, w: txt(tr.w),
          dots: (tr.dots || []).map((d, m) => ({ k: 'd' + m, isOk: d.s === 'ok', isNum: d.s !== 'ok', cls: 'itc-gd' + (d.s ? ' ' + d.s : ''), n: txt(d.n) }))
        }))
      });
    }
    if (p.t === 'steps') {
      const left = segs(p.left);
      return Object.assign(o, {
        isSteps: true,
        items: p.items.map((s, j) => ({
          k: 's' + j, cls: 's' + (s.s === 'done' ? ' done' : s.s === 'on' ? ' on' + (s.tone ? ' t-' + tone(s.tone) : '') : ''),
          isDone: s.s === 'done', isNum: s.s !== 'done', n: txt(s.n), hasLabel: p.labels && !!s.label, label: txt(s.label)
        })),
        hasCap: left.length > 0 || !!p.right, left: left, right: p.right
      });
    }
    if (p.t === 'facts') {
      return Object.assign(o, {
        isFacts: true,
        items: p.items.map((f, j) => ({
          k: 'f' + j, label: txt(f.k), hasAv: !!f.av, av: txt(f.av), v: segs(f.v), vCls: f.tone ? 'tx-' + tone(f.tone) : ''
        }))
      });
    }
    if (p.t === 'quote') return Object.assign(o, { isQuote: true, hasK: !!p.k, qk: p.k, text: p.text });
    if (p.t === 'att') return Object.assign(o, ICON_FLAGS(p.icon), { isAtt: true, cls: 'itc-att t-' + p.tone, text: segs(p.text) });
    return o;
  }
  /* the card a builder returned, with its first line, ready for mods/help's template */
  function shape(c, first) {
    c = c || {};
    first = first || {};
    const parts = (c.parts || []).filter((p) => p && p.t).map(shapePart);
    return {
      act: txt(first.act || 'Click to open'), also: txt(first.also), hasAlso: !!first.also, kb: !!first.kb,
      kind: txt(c.kindLabel || first.kind || ''),
      code: txt(c.code), hasCode: !!c.code, name: txt(c.name), sub: txt(c.sub), hasSub: !!c.sub, av: txt(c.av), hasAv: !!c.av,
      parts: parts
    };
  }

  /* about how tall the card draws (13 px type, 308 px inside); mods/help places it from this, as the help card
     places itself from HELP.lines */
  function lines(s, px) { const cpl = Math.max(10, Math.floor((px || 308) / 6.6)); return Math.max(1, Math.ceil(txt(s).length / cpl)); }
  function height(card) {
    if (!card) return 0;
    let h = 10 + 18 + 8;                                     /* padding, the first line, the gap */
    h += Math.min(2, lines((card.code ? card.code + ' ' : '') + card.name, 290)) * 19 + (card.sub ? lines(card.sub, 300) * 17 + 3 : 0) + 8;
    (card.parts || []).forEach((p) => {
      if (p.isStatus) h += 20;
      else if (p.isScore) h += Math.max(30, 18 + p.lines.length * 16);
      else if (p.isValue) h += 30;
      else if (p.isBar) h += 6 + (p.hasCap ? 5 + 17 * Math.max(1, Math.ceil((p.left.map((g) => g.t).join('').length + p.right.length) / 40)) : 0);
      else if (p.isRows) h += (p.hasHead ? 21 : 0) + (p.items.length + (p.hasMore ? 1 : 0)) * 21;
      else if (p.isGates) h += 20;
      else if (p.isSteps) h += 18 + (p.items.some((s) => s.hasLabel) ? 16 : 0) + (p.hasCap ? 21 : 0);
      else if (p.isFacts) h += p.items.reduce((a, f) => a + 18 * lines(f.v.map((g) => g.t).join(''), 200), 0);
      else if (p.isQuote) h += lines(p.qk + ' ' + p.text, 290) * 18;
      else if (p.isAtt) h += 14 + lines(p.text.map((g) => g.t).join(''), 270) * 18;
      h += 8;
    });
    return h + 30;                                          /* the footer */
  }

  /* the builder's card for an item, or null */
  function card(C, k, id, at) {
    const K2 = KINDS[k];
    if (!K2 || typeof K2.build !== 'function') return null;
    return K2.build(C, id, at || {}) || null;
  }

  /* ------------------------------------------------------------------ an objective, in any app */
  function divOf(P, id) { return (P.divisions || []).find((d) => d && d.id === id) || null; }
  function docKeyOf(P, divId) { const d = divOf(P, divId); return (d && RD.divisionKind(d) === 'biz' ? 'BIZ-' : 'EXEC-') + divId; }
  const NO_DOC = { keyResults: [], kpis: [], stageGates: [], stageGateSets: [], risks: [] };
  function emFor(C, divId, doc) {
    const page = C.ctx && C.ctx.em;
    /* the page's own map when it holds this division (Planning and My Projects hold every division; Execution its
       own), else this division's own, as Execution's sidebar scores another division */
    if (page && doc && page[divId] === doc) return page;
    return C.memo('items.em:' + divId, () => C.engineMap(doc ? { [divId]: doc } : {}));
  }
  function octx(C, objId) {
    return C.memo('items.octx:' + objId, () => {
      const D = C.D, P = D.portfolio || {};
      const o = (P.objectives || []).find((x) => x && x.id === objId) || null;
      if (!o) return null;
      const divId = o.divisionId, docKey = docKeyOf(P, divId);
      const doc0 = (D.docs || {})[docKey] || null;
      const em = emFor(C, divId, doc0);
      const today = D.today;
      const asOf = SAFE.asOf(C, doc0 ? RD.objectiveEndState(doc0.objectiveState, o.id) : null);   // one that has ended is read as of the day it did
      return {
        D: D, P: P, o: o, objId: o.id, divId: divId, div: divOf(P, divId), docKey: docKey, kind: docKey.indexOf('BIZ-') === 0 ? 'biz' : 'rd',
        doc: doc0 || NO_DOC, em: em, today: asOf,
        /* the page's own schedule when it is the page's map (Planning leaves tentative work out of it), else this
           division's, as Execution's and My Projects' shells work it out */
        casc: () => (C.ctx && em === C.ctx.em && typeof C.ctx.casc === 'function' ? C.ctx.casc()
          : C.memo('items.casc:' + divId, () => { try { return RD.cascade(P, em, today); } catch (e) { return null; } }))
      };
    });
  }
  /* every KPI the engine map holds (a linked KPI reads its parent's) */
  function pool(C, em) {
    return C.memo('items.pool:' + Object.keys(em || {}).sort().join(','), () => {
      const out = [], seen = {};
      Object.keys(em || {}).forEach((key) => (((em[key] || {}).kpis) || []).forEach((k) => { if (k && k.id && !seen[k.id]) { seen[k.id] = 1; out.push(k); } }));
      return out;
    });
  }
  /* an item in any division's document: { doc, x, key } (list: 'keyResults', 'risks', 'experiments' …) */
  function find(C, list, id, idKey) {
    const docs = (C.D && C.D.docs) || {}, k = idKey || 'id';
    for (const key of Object.keys(docs)) { const x = (((docs[key] || {})[list]) || []).find((y) => y && y[k] === id); if (x) return { doc: docs[key], x: x, key: key }; }
    return null;
  }
  /* 'Dec 18, in 66 days': a day and how far it is */
  function when(day, td) { return day == null ? '' : F.dayAuto(day, td) + (day === td ? ', today' : ', ' + F.rel(day, td)); }
  /* how the objectives on a product or a model score: overall, then each quarter that has a score (Planning's tiles
     and Product spec say it the same way) */
  function slices(P, em, axis, id) {
    const ov = RD.sliceScore(axis, id, P, em, null);
    if (ov == null) return 'None scored yet';
    const segs = [{ t: 'Overall ' }, { t: F.score(ov), b: true, tone: F.band(ov) }];
    const qs = {};
    (P.objectives || []).forEach((o) => { if (o && o.quarter) qs[o.quarter] = 1; });
    Object.keys(qs).sort().forEach((q) => { const sc = RD.sliceScore(axis, id, P, em, q); if (sc != null) { segs.push({ t: ' · ' + F.q(q) + ' ' }); segs.push({ t: F.score(sc), b: true, tone: F.band(sc) }); } });
    return segs;
  }
  /* the document that holds a stage-gate, in any division */
  function gateDoc(C, id) {
    const docs = (C.D && C.D.docs) || {};
    for (const key of Object.keys(docs)) { const g = ((docs[key] && docs[key].stageGates) || []).find((x) => x && x.id === id); if (g) return { doc: docs[key], g: g, key: key }; }
    return null;
  }

  /* ------------------------------------------------------------------ shared words */
  function owners(o) { return (RD.ownersOf ? RD.ownersOf(o) : [].concat(o.owner || [])).filter(Boolean); }
  function ownerLine(o) {
    const em = owners(o);
    return { text: em.length ? F.list(em.map((e) => F.name(e))) : 'No owner yet', av: em.length ? F.initials(em[0]) : '' };
  }
  function windowText(o, td) { return o.plannedStart != null && o.plannedEnd != null ? F.dayAuto(o.plannedStart, td) + ' to ' + F.dayAuto(o.plannedEnd, td) : (o.quarter ? F.q(o.quarter) : ''); }
  function leftText(o, td) {
    if (o.plannedEnd == null) return '';
    if (o.plannedStart != null && td < o.plannedStart) return 'Starts in ' + F.plural(o.plannedStart - td, 'day');
    const n = o.plannedEnd - td;
    return n > 0 ? F.plural(n, 'day') + ' left' : n === 0 ? 'Ends today' : 'Time is up';
  }
  /* the stage-gate's label as its tab writes it: SG-A2 (GATES.label where the gates module is on the page) */
  function gateLabel(doc, g) {
    if (typeof GATES !== 'undefined' && GATES && typeof GATES.label === 'function') { try { const t = GATES.label(doc, g.id); if (t) return t; } catch (e) { /* below */ } }
    const sets = setsOf(doc, g.objectiveId);
    const peers = (doc.stageGates || []).filter((x) => x && x.objectiveId === g.objectiveId && x.setId === g.setId).sort(byDate);
    const n = peers.indexOf(g) + 1, si = sets.findIndex((s) => s.id === g.setId);
    return n > 0 ? 'SG-' + (si >= 0 ? String.fromCharCode(65 + si) : '') + n : g.id;
  }
  /* a key result's tag as the Key results tab writes it: KR1, or KR-M1 for a milestone key result */
  function krTag(doc, kr) {
    if (typeof KR !== 'undefined' && KR && typeof KR.tag === 'function') { try { const t = KR.tag({ doc: doc }, kr.id); if (t) return t; } catch (e) { /* below */ } }
    const list = (doc.keyResults || []).filter((r) => r.objectiveId === kr.objectiveId);
    let m = 0;
    const tags = list.map((x, j) => (x.trackingType === 'milestone' ? 'KR-M' + (++m) : 'KR' + (j + 1)));
    return tags[list.indexOf(kr)] || '';
  }
  function passedOn(g, td) { const st = RD.classifyGate(g, td); return st === 'passed' || st === 'passed-late'; }
  function gatePassedFn(doc, td) { return (gid) => { const g = gid ? (doc.stageGates || []).find((x) => x.id === gid) : null; return !!g && passedOn(g, td); }; }
  /* the gates of an objective as dots, one track per workstream: passed, overdue, in progress, still to come */
  function dotOf(g, td) { const st = RD.classifyGate(g, td); return st === 'passed' || st === 'passed-late' ? 'ok' : st === 'overdue' ? 'late' : g.status === 'active' ? 'prog' : ''; }
  function gateTracks(doc, objId, td) {
    const sets = setsOf(doc, objId);
    const all = (doc.stageGates || []).filter((g) => g && g.objectiveId === objId);
    const tracks = sets.map((s, i) => ({ w: String.fromCharCode(65 + i), dots: all.filter((g) => g.setId === s.id).sort(byDate).map((g, j) => ({ s: dotOf(g, td), n: String(j + 1) })) }))
      .filter((t) => t.dots.length);
    const loose = all.filter((g) => !sets.some((s) => s.id === g.setId)).sort(byDate);
    if (loose.length) tracks.push({ w: '', dots: loose.map((g, j) => ({ s: dotOf(g, td), n: String(j + 1) })) });
    return { n: all.length, passed: all.filter((g) => passedOn(g, td)).length, tracks: tracks };
  }
  /* the worst risk still open on an objective, by the engine */
  function worstRisk(doc, objId, td) {
    const gp = gatePassedFn(doc, td);
    let best = null;
    RD.fmeaProblemsFor(doc, objId).forEach((p) => { const r = RD.worstUnresolvedRpn(p, gp(p.gateId)); if (r > 0 && (!best || r > best.rpn)) best = { p: p, rpn: r }; });
    return best;
  }
  /* what in an objective's RAID log needs attention, counted as the RAID log's head counts it (RAID.sum): open high
     risks, assumptions overdue or proved wrong with nothing done, issues high or overdue, dependencies and the
     orders it takes late or at risk. Here so every app counts the same, the RAID module or not. */
  function raid(C, x) {
    const doc = x.doc, td = x.today, id = x.objId, D = C.D;
    const roll = RD.fmeaRollup(RD.fmeaProblemsFor(doc, id), gatePassedFn(doc, td));
    const as = RD.raidItems(doc, 'a', id), is = RD.raidItems(doc, 'i', id), ds = RD.raidItems(doc, 'd', id);
    const a = as.filter((v) => RD.raidAssumptionAttention(doc, v, td)).length;
    const i = is.filter((v) => RD.raidIssueAttention(v, td)).length;
    let d = ds.filter((v) => { const f = v.src && v.src.kind === 'gate' ? gateDoc(C, v.src.id) : null; const k = RD.raidDepState(v, f ? f.g : null, td).key; return k === 'late' || k === 'risk'; }).length;
    const env = { today: D.today, P: x.P, users: (D.roster && D.roster.users) || [] };
    ORD.orderList(D.orders).filter((o) => o.salesObjectiveId === id && !o.cancelled).forEach((o) => { const v = ORD.view(o, env); if (!v.closed && (v.tone === 'bad' || v.tone === 'warn')) d++; });
    return { total: roll.openHigh + a + i + d, n: roll.total + as.length + is.length + ds.length, high: roll.openHigh, worst: roll.worst };
  }

  /* ------------------------------------------------------------------ a KPI's value and target, as its table shows them */
  function fmtNum(v) {
    if (v == null || v === '') return '—';
    const x = Number(v);
    if (!isFinite(x)) return String(v);
    const a = Math.abs(x);
    if (a !== 0 && (a < 0.0001 || a >= 1e12)) return String(x);
    return x.toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  function fmtVal(v, isStat) { if (v == null || v === '') return '—'; const x = Number(v); return isFinite(x) ? fmtNum(isStat ? Math.round(x * 1000) / 1000 : x) : String(v); }
  function withUnit(s, unit) { if (!unit || s === '—' || s === '') return s; return /^(%|°)/.test(unit) ? s + unit : s + ' ' + unit; }
  function critText(dir, tgt, unit, isBin) {
    if (isBin) return 'Pass';
    if (tgt == null) return 'No target yet';
    if (typeof tgt === 'object') return fmtNum(tgt.lo) + ' to ' + withUnit(fmtNum(tgt.hi), unit);
    const v = withUnit(fmtNum(tgt), unit);
    return dir === 'up' ? '≥ ' + v : dir === 'down' ? '≤ ' + v : v;
  }
  /* -> { name, value, target, score, raw, partial, met, tone (by the raw score, as the table's dot), word, n, expected,
     isStat, isBin, unit, cv } */
  function kpiBrief(k, pl, em) {
    const def = RD.definerOf(k, pl) || k;
    const isStat = def.targetType === 'statistical', isBin = def.targetType === 'binary';
    const pp = RD.kpiScoreParts(k, pl, em);
    const unit = RD.kpiUnit(k, pl) || k.unit || '';
    const tgt = RD.effTarget(k, pl), cv = RD.effValue(k, pl, em);
    const exp = pp.expected || 0, n = pp.n || 0, complete = !exp || n >= exp;
    const rb = F.band(pp.raw);
    const rawWord = pp.raw == null ? 'Open' : pp.raw >= 100 ? 'On track' : rb === 'ok' ? 'On track' : rb === 'warn' ? 'Near' : 'Below';
    const met = pp.score != null && pp.score >= 100 && complete;
    return {
      name: RD.kpiName(k, pl) || k.name || '(unnamed)',
      value: cv == null ? 'No reading' : isBin ? (Number(cv) >= 1 ? 'Pass' : 'Fail') : withUnit(fmtVal(cv, isStat), unit),
      target: critText(RD.kpiDirection(k, pl), tgt, unit, isBin),
      score: pp.score, raw: pp.raw, partial: !!pp.partial, met: met, tone: pp.raw == null ? 'none' : rb,
      word: pp.score == null ? 'Open' : pp.partial ? rawWord : met ? 'Met' : rawWord,
      n: n, expected: exp, isStat: isStat, isBin: isBin, unit: unit, cv: cv
    };
  }
  /* a KPI as a row of a card's list: its dot, name, value, and its target small beside it */
  function kpiRow(k, pl, em) {
    const b = kpiBrief(k, pl, em);
    return { tone: b.tone, name: b.name, value: b.value, vtone: b.cv == null ? 'mut' : b.met ? 'ok' : b.tone === 'warn' || b.tone === 'bad' ? b.tone : '', small: b.isBin ? '' : b.target };
  }

  /* ------------------------------------------------------------------ the objective's card (every app with objectives) */
  function objective(C, id, at) {
    const x = octx(C, id);
    if (!x) return null;
    const o = x.o, doc = x.doc, em = x.em, td = x.today;
    const es = RD.objectiveEndState(doc.objectiveState, o.id);
    const sc = RD.objectiveScore(o.id, em);
    const tn = F.band(sc);
    const opc = RD.objectivePartialCount(o.id, em);
    const raw = opc ? RD.objectiveScore(o.id, em, true) : null;
    const krs = (doc.keyResults || []).filter((r) => r.objectiveId === o.id);
    const own = ownerLine(o);
    const notStarted = o.plannedStart != null && td < o.plannedStart;
    const sub = [own.text, windowText(o, td), es ? (es.status === 'continued' ? 'Closed ' : 'Ended ') + F.dayAuto(es.endedDay, td) : leftText(o, td)].filter(Boolean).join(' · ');
    const casc = x.casc();
    const slip = !es && casc && casc.objectiveScheduleSlip && casc.objectiveScheduleSlip[o.id] != null ? casc.objectiveScheduleSlip[o.id] : null;
    const tc = typeof TENT !== 'undefined' && TENT.of ? TENT.of(x.P, 'objective', o.id) : null;
    const parts = [];
    if (tc && tc.status && tc.status !== 'committed') parts.push(part.status([], [tc.status === 'dropped' ? 'Dropped in Planning' : 'Tentative in Planning'], null));
    let word, stTone = tn;
    if (es) { word = RD.endWord(es); stTone = F.endTone(es); }
    else if (sc == null) { word = notStarted ? 'Not started' : 'No score yet'; stTone = 'none'; }
    else word = F.bandWord(tn);
    const line = sc == null ? (krs.length ? 'None of its ' + F.plural(krs.length, 'key result') + ' has a score yet' : 'No key results yet')
      : 'Mean of ' + F.plural(krs.length, 'key result') + (raw != null ? ' · ' + Math.round(raw) + ' without the partial discount' : '');
    const since = typeof TR !== 'undefined' ? TR.hover(C, o, sc) : '';   // December 23: its change since last week (mods/trend)
    parts.push(part.score(F.score(sc), stTone, word, since ? [line, since] : [line]));
    if (o.plannedStart != null && o.plannedEnd != null) {
      const span = Math.max(1, o.plannedEnd - o.plannedStart);
      const atDay = es && es.endedDay != null ? es.endedDay : td;
      const used = Math.max(0, Math.min(span, atDay - o.plannedStart)) / span * 100;
      const left = es ? (es.status === 'continued' ? 'Closed ' : 'Ended ') + F.dayAuto(es.endedDay, td) + ', ' + Math.round(used) + '% of the time used'
        : notStarted ? 'Starts in ' + F.plural(o.plannedStart - td, 'day') : used >= 100 ? 'Time is up' : 'Today, ' + Math.round(used) + '% of the time used';
      const right = es ? 'Planned ' + F.dayAuto(o.plannedEnd, td) : slip != null && slip <= 0 ? 'On schedule, ' + F.dayAuto(o.plannedEnd, td) : 'Planned ' + F.dayAuto(o.plannedEnd, td);
      parts.push(part.bar(sc == null ? 0 : sc, sc == null ? 'none' : tn, { hatch: raw, tick: used, left: left, right: right }));
    }
    if (krs.length) {
      parts.push(part.rows('Key results', krs.map((kr) => {
        const s = RD.keyResultScore(kr.id, em);
        return { tone: F.band(s), code: krTag(doc, kr), name: kr.statement || kr.id, value: F.score(s), vtone: s == null ? 'mut' : F.band(s) };
      }), 'Score'));
    }
    const gt = gateTracks(doc, o.id, td);
    if (gt.n) parts.push(part.gates('Gates ' + gt.passed + ' of ' + gt.n + ' passed', gt.tracks));
    /* what needs attention: the schedule alarm; else what the RAID log counts; else its worst open risk, medium or high */
    if (!es && slip != null && slip > ALARM) parts.push(part.att('bad', [{ t: F.plural(slip, 'day') + ' behind schedule', b: true }, { t: ', past the ' + ALARM + '-day alarm' }]));
    else if (!es) {
      const r = raid(C, x);
      const w = r.total ? null : worstRisk(doc, o.id, td);
      if (r.total) parts.push(part.att(r.high ? 'bad' : 'warn', [{ t: String(r.total), b: true }, { t: ' RAID log ' + (r.total === 1 ? 'item needs' : 'items need') + ' attention, of ' + r.n }]));
      else if (w && w.rpn >= 100) parts.push(part.att(w.rpn >= 200 ? 'bad' : 'warn', [{ t: (w.rpn >= 200 ? 'High' : 'Medium') + ' risk open: ' + (w.p.problem || 'a problem') + ', ' }, { t: 'RPN ' + w.rpn, b: true }]));
    }
    return { kindLabel: 'Objective', code: o.id, name: o.statement || o.name || o.id, sub: sub, av: own.av, parts: parts };
  }

  /* ------------------------------------------------------------------ the stage-gate's card */
  const GSTATE = { passed: ['ok', 'Passed'], 'passed-late': ['warn', 'Passed late'], overdue: ['bad', 'Overdue'], pending: ['none', 'Pending'], cancelled: ['none', 'Cancelled'], went: ['info', 'Continued'] };
  function markText(m) {
    if (!m) return '';
    if (m.kind === 'added') return 'Added in v' + m.v;
    if (m.kind === 'moved') { const d = m.deltaDays; return 'Moved in v' + m.v + (d != null ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + F.plural(Math.abs(d), 'day') + ')' : ''); }
    if (m.kind === 'retargeted') return 'Retargeted in v' + m.v;
    return 'Renamed in v' + m.v;
  }
  function gate(C, id, at) {
    const f = gateDoc(C, id);
    if (!f) return null;
    const g = f.g, x = octx(C, g.objectiveId);
    if (!x) return null;
    const doc = x.doc, em = x.em, td = x.today;
    const es = RD.objectiveEndState(doc.objectiveState, g.objectiveId);
    let st = RD.classifyGate(g, td);
    const cancelled = !!es && g.actualDate == null;
    if (cancelled) st = RD.isCopyId(g.id) ? 'went' : 'cancelled';   // the copy a closed objective keeps of a gate that went on (rdcore.js)
    const passed = st === 'passed' || st === 'passed-late';
    let word = GSTATE[st][1], tn = GSTATE[st][0];
    const tags = [];
    if (!passed && !cancelled && g.status === 'active') { if (st === 'pending') { word = 'In progress'; tn = 'info'; } else tags.push('In progress'); }
    if (!passed && !cancelled && g.status === 'missed') tags.push('Marked failed');
    const smp = RD.hostSample('stageGate', g.id, em);
    if (smp.partial && !passed) tags.push('Partial');
    try { const mt = markText((RD.gateVersionMarks(doc, g.objectiveId) || {})[g.id]); if (mt) tags.push(mt); } catch (e) { /* no versions */ }
    const sets = setsOf(doc, g.objectiveId);
    const si = sets.findIndex((s) => s.id === g.setId), set = sets[si] || null;
    const peers = (doc.stageGates || []).filter((y) => y.objectiveId === g.objectiveId && y.setId === g.setId).sort(byDate);
    const sub = set ? 'Workstream ' + String.fromCharCode(65 + si) + ', ' + (set.name || 'Unnamed') + ': ' + nth(peers.indexOf(g) + 1) + ' of ' + peers.length + ', ' + (set.chained ? 'chained' : 'independent')
      : (x.o.statement || x.o.id);
    const pl = pool(C, em);
    const tks = RD.kpisFor('stageGate', g.id, em);
    const sc = RD.stageGateScore(g.id, em);
    const raw = smp.partial ? RD.stageGateScore(g.id, em, true) : null;
    const met = tks.filter((k) => { const s2 = RD.kpiScoreResolved(k, pl, em); return s2 != null && s2 >= 100; }).length;
    const planned = g.plannedDate != null ? 'Planned ' + F.dayAuto(g.plannedDate, td) : 'No planned date';
    const parts = [part.status([{ tone: tn, word: word }], tags, null)];
    if (passed) parts.push(part.bar(100, st === 'passed-late' ? 'warn' : 'ok', { left: [{ t: word, b: true }, { t: ' ' + F.dayAuto(g.actualDate, td) }], right: planned }));
    else if (tks.length) {
      parts.push(part.bar(sc == null ? 0 : sc, sc == null ? 'none' : F.band(sc), { hatch: raw,
        left: [{ t: 'Readiness ' + (sc == null ? '—' : F.score(sc) + '%'), b: true }, { t: ': ' + met + ' of ' + F.plural(tks.length, 'target') + ' met' + (smp.partial ? ', ' + smp.partialCount + ' partial' : '') }],
        right: planned }));
    } else parts.push(part.facts([{ k: 'Planned', v: g.plannedDate != null ? F.dayAuto(g.plannedDate, td) : 'No planned date' }, { k: 'Targets', v: 'None yet' }]));
    if (tks.length) parts.push(part.rows('Targets', tks.map((k) => kpiRow(k, pl, em))));
    else if (g.intention) parts.push(part.quote(g.intention));
    /* what needs attention: overdue; else a high risk open on it; else the forecast pushed by an earlier gate */
    if (st === 'overdue') parts.push(part.att('bad', [{ t: F.plural(td - g.plannedDate, 'day') + ' overdue', b: true }, { t: g.status === 'active' ? ', still in progress' : '' }], 'clock'));
    else if (!passed && !cancelled) {
      const gp = gatePassedFn(doc, td);
      const rs = RD.fmeaProblemsFor(doc, g.objectiveId).filter((p) => p.gateId === g.id).map((p) => ({ p: p, rpn: RD.worstUnresolvedRpn(p, gp(p.gateId)) })).sort((a, b) => b.rpn - a.rpn);
      const casc = x.casc();
      const eff = casc && casc.gateEffective ? casc.gateEffective[g.id] : null;
      const slip = eff != null && g.plannedDate != null ? eff - g.plannedDate : 0;
      if (rs.length && rs[0].rpn >= 200) parts.push(part.att('bad', [{ t: 'High risk open on it: ' + (rs[0].p.problem || 'a problem') + ', ' }, { t: 'RPN ' + rs[0].rpn, b: true }]));
      else if (slip > 0) {
        const drv = peers.filter((y) => y.plannedDate != null && g.plannedDate != null && y.plannedDate < g.plannedDate)
          .find((y) => (y.actualDate != null && y.actualDate > y.plannedDate) || (y.actualDate == null && y.plannedDate < td));
        parts.push(part.att('warn', [{ t: 'Forecast ' }, { t: F.dayAuto(eff, td), b: true }, { t: ', pushed ' + F.plural(slip, 'day') + ' by ' + (drv ? gateLabel(doc, drv) : 'an earlier gate') }], 'clock'));
      }
    }
    return { kindLabel: 'Stage-gate', code: gateLabel(doc, g), name: g.name || g.id, sub: sub, parts: parts };
  }

  kind('obj', { label: 'Objective', build: objective });
  kind('gate', { label: 'Stage-gate', build: gate });

  return {
    ROWS: ROWS, ALARM: ALARM,
    kind: kind, kindOf: kindOf, kinds: kinds, parse: parse, part: part, segs: segs, plain: plain,
    shape: shape, height: height, card: card,
    octx: octx, pool: pool, gateDoc: gateDoc, find: find, when: when, slices: slices, ownerLine: ownerLine, windowText: windowText, leftText: leftText, nth: nth,
    gateLabel: gateLabel, krTag: krTag, gateTracks: gateTracks, raid: raid, worstRisk: worstRisk, passedOn: passedOn, gatePassedFn: gatePassedFn,
    fmtNum: fmtNum, fmtVal: fmtVal, withUnit: withUnit, critText: critText, kpiBrief: kpiBrief, kpiRow: kpiRow
  };
})();

/* act: the history's sample (December 22, 2026), and the broker the canvas, the practice copies and the tests ask for it.
   The sample has no past of its own, so two weeks of it are made here by rewinding the finished documents a save at a time:
   every line of the history is then a real difference between two versions of them (worked out when it is first asked for:
   seed_act.book). What is changed on the page goes on top: a save of its own each time the page saves (seed_act.look, from kit/core.js). */
function seed_act(S) { /* nothing to add to the documents themselves */ }

(function () {
  var EL = 'EXEC-DIV-EL', FC = 'EXEC-DIV-FC', BD = 'BIZ-DIV-BD', T = 'toru@celadyne.com', P = 'priya@celadyne.com', E = 'erin@celadyne.com', M = 'maya@celadyne.com', SM = 'sam@celadyne.com', CS = 'corey@celadyne.com', DW = 'dana@celadyne.com';
  var EL1 = 'OBJ-EL-2026Q4-01', EL2 = 'OBJ-EL-2026Q4-02', FC1 = 'OBJ-FC-2026Q4-01', FC2 = 'OBJ-FC-2026Q4-02', BD1 = 'OBJ-BD-2026Q4-01';
  var at = function (t) { return Date.parse('2026-' + t + ':00Z'); };
  var by = function (l, id, k) { return (l || []).find(function (x) { return x && x[k || 'id'] === id; }) || {}; };
  var cut = function (d, k, f) { d[k] = (d[k] || []).filter(function (x) { return !f(x); }); };
  var read = function (kpis, t) { return function (d) { cut(d, 'kpiUpdates', function (u) { return kpis.indexOf(u.kpiId) >= 0 && Math.abs(u.timestamp - at(t)) < 1200000; }); }; };
  var unpass = function (id, was) { return function (d) { var g = by(d.stageGates, id); g.actualDate = null; g.status = was; delete g.completionMethod; delete g.overrideJustification; }; };
  var untold = function (a) { ['decided', 'decidedBy', 'outcome', 'follow'].forEach(function (k) { delete a[k]; }); a.status = 'check'; };
  /* who, when, app, document, what it is about, and how to take it back; newest first within each document */
  var STEPS = [
    [T, '10-13T15:42', 'exec', EL, [EL1], function (d) { by(d.keyResults, 'KR-EL-2026Q4-01-2').progress = 71; }],
    [T, '10-13T14:02', 'mine', EL, [EL1], read(['KPI-EL-2026Q4-01-1-1'], '10-13T14:00')],
    [T, '10-12T21:15', 'exec', EL, [EL1], function (d) { untold(by(d.assumptions, 'a_OBJ-EL-2026Q4-01_3', 'aid')); cut(d, 'issues', function (i) { return i.iid === 'i_OBJ-EL-2026Q4-01_2'; }); }],
    [T, '10-12T15:08', 'mine', EL, [EL1], read(['KPI-EL-2026Q4-01-1-2'], '10-12T15:05')],
    [P, '10-10T19:03', 'exec', EL, [EL1], read(['KPI-EL-2026Q4-01-5-2'], '10-10T19:00')],
    [T, '10-10T15:12', 'exec', EL, [EL1], read(['KPI-EL-2026Q4-01-1-1', 'KPI-EL-2026Q4-01-1-2', 'KPI-EL-2026Q4-01-5-1'], '10-10T15:02')],
    [T, '10-09T20:40', 'exec', EL, [EL1], function (d) { cut(d, 'issues', function (i) { return i.iid === 'i_OBJ-EL-2026Q4-01_1'; }); by(d.keyResults, 'KR-EL-2026Q4-01-2').progress = 55; }],
    [P, '10-09T17:25', 'exec', EL, [EL1], function (d) { untold(by(d.assumptions, 'a_OBJ-EL-2026Q4-01_2', 'aid')); }],
    [P, '10-09T16:10', 'exec', EL, [EL2], function (d) { unpass('SG-EL-2026Q4-02-1', 'active')(d); var t = by(by(d.boards, 'BRD-EL-LOCK').tiles, 'tile-ptl'); t.col = 'col-ql'; t.enteredCol = '2026-10-02'; if (t.gatePassed) delete t.gatePassed['col-ql']; }],
    [P, '10-08T18:20', 'exec', EL, [EL1], function (d) { read(['KPI-EL-2026Q4-01-3-1'], '10-08T18:00')(d); var x = by(d.etbTrees[EL1].trees, 't_xover', 'tid').experiments.exp_001; x.status = 'in_progress'; x.actual_outcome = null; x.completed_date = null; }],
    [P, '10-07T14:05', 'mine', EL, [EL1], function (d) { by(d.keyResults, 'KR-EL-2026Q4-01-2').progress = 40; }],
    [T, '10-06T16:30', 'exec', EL, [EL1], function (d) { cut(d, 'planVersions', function (v) { return v.id === 'PV-OBJ-EL-2026Q4-01-2'; }); var g = by(d.stageGates, 'SG-EL-2026Q4-01-2'); g.plannedDate -= 7; g.baselineDate -= 7; cut(d, 'stageGates', function (x) { return x.id === 'SG-EL-2026Q4-01-5'; }); }],
    [T, '10-05T21:10', 'exec', EL, [EL1], function (d) { by(d.keyResults, 'KR-EL-2026Q4-01-2').statement = 'Validate the accelerated stress-test protocol'; d.issues.push({ iid: 'i_gone', objectiveId: EL1, no: 5, title: 'Torque wrench is out for calibration', status: 'open', priority: 'low' }); }],
    ['', '10-05T15:20', 'exec', EL, [EL2], function (d) { var b = by(d.boards, 'BRD-EL-LOCK'); b.tiles = b.tiles.filter(function (t) { return t.id !== 'tile-endp'; }); }],
    [P, '10-05T14:50', 'exec', EL, [EL1], function (d) { cut(d, 'issues', function (i) { return i.iid === 'i_OBJ-EL-2026Q4-01_3'; }); }],
    [M, '10-13T14:20', 'mine', FC, [FC2], function (d) { by(d.keyResults, 'KR-FC-2026Q4-02-1').progress = 38; }],
    [E, '10-12T20:31', 'exec', FC, [FC1], unpass('SG-FC-2026Q4-01-2', 'active')],
    [E, '10-12T15:04', 'exec', FC, [FC1], read(['KPI-FC-2026Q4-01-1-1', 'KPI-FC-2026Q4-01-2-1'], '10-12T15:00')],
    [SM, '10-12T16:20', 'sales', BD, [BD1], function (d) { by(by(d.keyResults, 'KR-BD-2026Q4-01-1').steps, 'ST-1').completion = 0; }],
    [T, '10-12T21:20', 'exec', 'orders', ['ord-1042', BD1, EL1], function (d) { var o = d.orders['ord-1042']; if (o) o.agreement = null; }],
    [SM, '10-12T16:00', 'sales', 'orders', ['ord-1043', BD1, EL1], function (d) { delete d.orders['ord-1043']; }],
    [P, '10-07T15:31', 'exec', 'orders', [''], function (d) { var p = d.processes['built-to-order']; if (p) by(p.steps, 'build').name = 'Built'; }],
    [DW, '10-12T18:30', 'plan', 'portfolio', ['MS-FC-01-01'], function (d) { by(d.milestones, 'MS-FC-01-01').plannedDate -= 7; }],
    [CS, '10-08T22:04', 'plan', 'portfolio', ['OBJ-BD-2027Q1-01'], function (d) { cut(d, 'objectives', function (o) { return o.id === 'OBJ-BD-2027Q1-01'; }); }],
    [CS, '10-02T17:00', 'plan', 'portfolio', [EL2], function (d) { by(d.objectives, EL2).owner = [T]; }]
  ];
  var PEOPLE = [
    [CS, '10-09T14:12', { act: 'disabled', about: 'lena@celadyne.com' }],
    [CS, '10-01T15:00', { act: 'roles', about: E, from: { orgRole: 'ic', leads: [] }, to: { orgRole: 'lead', leads: ['DIV-FC'] } }]
  ];
  /* what a rule would have stopped, had the rules been on: the save, by who and when, with what broke it */
  var WOULD = { '10-07T15:31': [{ rule: 'process', obj: '', who: [SM, CS, DW] }], '10-05T15:20': [{ rule: 'signin', obj: '', who: [] }] };
  var BEGAN = at('10-01T14:00'), CHECKED = 1204;

  function docs(C) { var D = C.D, o = { portfolio: D.portfolio, orders: D.orders }; [D.docs, D.spec].forEach(function (m) { Object.keys(m || {}).forEach(function (k) { o[k] = m[k]; }); }); return o; }
  function texts(C) { var d = docs(C), o = {}; Object.keys(d).forEach(function (k) { if (d[k]) o[k] = JSON.stringify(d[k]); }); return o; }
  /* what was changed on this page since it was last looked at is a save of its own, in the name of whoever is here. The last
     hundred of them are kept */
  function look(C) {
    var b = C._actBook;
    if (!b || b.D !== C.D) b = C._actBook = { D: C.D, v: C.D.version || 0, first: null, was: texts(C), own: [], n: 1000, rules: { on: false, at: null, by: '' } };
    if (!b.first) b.first = b.was;
    if (b.v === (C.D.version || 0)) return b;
    b.v = C.D.version || 0;
    var now = texts(C), v = C.viewer();
    Object.keys(now).forEach(function (k) {
      if (!b.was[k] || b.was[k] === now[k]) return;
      var a = JSON.parse(b.was[k]), z = JSON.parse(now[k]), ps = parts(C, k, a, z);
      if (ps.length) b.own.unshift({ id: ++b.n, at: C.now(), by: v ? v.email : '', app: APP, doc: k, version: 0, kind: 'save', note: C.backAt === b.v ? { back: 1 } : null, would: v ? null : WOULD['10-05T15:20'], all: ps });
    });
    b.own.length = Math.min(b.own.length, 100);
    b.was = now;
    return b;
  }
  /* a save's changes by what they are about, as the broker keeps them: [{ ref, also, a, b }], each a copy with only its own */
  function refs(name, a, b, p) {
    var r = p.length > 1 ? MERGE.get(a, p.slice(0, 2)) || MERGE.get(b, p.slice(0, 2)) : null, list = [], o = {};
    if (name === 'orders') {
      list.push(/^(orders|tracking)$/.test(p[0]) ? String(p[1]) : '');
      if (p[0] === 'orders') [MERGE.get(a, p.slice(0, 2)), MERGE.get(b, p.slice(0, 2))].forEach(function (x) { ['salesObjectiveId', 'deliveringObjectiveId'].forEach(function (k) { if (x && x[k] && list.indexOf(x[k]) < 0) list.push(x[k]); }); });
      return list;
    }
    if (name === 'portfolio') return [r && typeof r === 'object' ? String({ composition: r.parent, commitState: r.itemId, planLockLog: r.objectiveId, kpis: r.hostId, objectiveEdges: r.toObj, milestoneEdges: r.toMs }[p[0]] || r.id || '') : ''];
    if (p[0] === 'objectiveState') return [typeof p[1] === 'object' ? p[1].v : ''];
    if (/^(etbTrees|gateMode|raidSeq|modelSpec|portal)$/.test(p[0])) return [typeof p[1] === 'string' ? p[1] : ''];
    r = o = r && typeof r === 'object' ? r : {};
    if (p[0] === 'kpiUpdates') o = (b.kpis || []).concat(a.kpis || []).find(function (k) { return k && k.id === r.kpiId; }) || {};
    if (p[0] === 'stageGateEdges') o = (b.stageGates || []).concat(a.stageGates || []).find(function (g) { return g && (g.id === r.fromGate || g.id === r.toGate); }) || {};
    return [o.objectiveId || ''];
  }
  function parts(C, name, a, b) {
    var skip = /^(history|audit_log|log|pastAgreements)$/, top = /^(deleted|corrections|seq|seeded|raidSeq|v|schema)$/, out = [], had = {};
    MERGE.diff(a, b).forEach(function (c) {
      if (c.op === 'order' || top.test(c.path[0]) || c.path.some(function (s) { return typeof s === 'string' && skip.test(s); })) return;
      refs(name, a, b, c.path).forEach(function (ref, i) {
        var k = ref + '|' + (i > 0), p = had[k];
        if (!p) out.push(p = had[k] = { ref: ref, also: i > 0, a: a, b: MERGE.clone(a) });
        var last = c.path[c.path.length - 1], up = MERGE.get(p.b, c.path.slice(0, -1)), was = MERGE.get(b, c.path.slice(0, -1));
        if (c.op === 'add' && typeof last === 'object' && Array.isArray(up) && Array.isArray(was)) {       // where it stands in the list
          var n = was.findIndex(function (x) { return x && String(x[last.k]) === last.v; }), before = n > 0 ? up.findIndex(function (x) { return x && was[n - 1] && x[last.k] === was[n - 1][last.k]; }) : -1;
          up.splice(before + 1, 0, MERGE.clone(c.to));
        } else MERGE.put(p.b, c.path, c.op === 'del' ? undefined : c.to);
      });
    });
    return out;
  }
  function past(C, b) {
    if (b.log) return b.log;
    var cur = {}, out = [];
    STEPS.forEach(function (x) {
      var k = x[3], z = cur[k] || (b.first[k] ? JSON.parse(b.first[k]) : null);
      if (!z) return;
      var a = MERGE.clone(z);
      x[5](a);
      cur[k] = a;
      out.push({ at: at(x[1]), by: x[0], app: x[2], doc: k, version: 0, kind: 'save', note: null, would: WOULD[x[1]] || null, all: parts(C, k, a, z) });
    });
    PEOPLE.forEach(function (x) { out.push({ at: at(x[1]), by: x[0], app: 'hub', doc: '', version: 0, kind: 'people', note: x[2], would: null, all: [] }); });
    out.sort(function (p, q) { return q.at - p.at; });
    out.forEach(function (e, i) { e.id = out.length - i; });
    return (b.log = out);
  }
  function sent(e, ps) { var o = {}; ['id', 'at', 'by', 'app', 'doc', 'version', 'kind', 'note'].forEach(function (k) { o[k] = e[k]; }); o.parts = ps; return o; }
  /* the broker, on the canvas: answers at once, as a promise would. off, fail: what the tests make it say */
  seed_act.book = function (C, path, body) {
    var b = look(C), u = new URL(path, 'https://broker.test'), q = function (k) { return u.searchParams.get(k) || ''; }, v = C.viewer(), top = C.canEditPlan();
    var yes = function (d) { return { then: function (ok) { ok(Object.assign({ ok: true }, d)); } }; }, no = function (status, data) { return { then: function (ok, bad) { if (bad) bad({ status: status, data: data }); } }; };
    if (b.fail) return no(b.fail.status || 0, b.fail);
    if (!v) return no(401, { reason: 'ended' });
    if (u.pathname === '/activity/last') {
      var last = {}, want = q('refs').split(',');
      b.own.forEach(function (e) { if (e.by) e.all.forEach(function (p) { if (want.indexOf(p.ref) >= 0 && !last[p.ref]) last[p.ref] = [e.at, e.by]; }); });
      want.forEach(function (r) { if (last[r]) return; var s = STEPS.filter(function (x) { return x[0] && x[4].indexOf(r) >= 0; }).sort(function (p, q2) { return at(q2[1]) - at(p[1]); })[0]; if (s) last[r] = [at(s[1]), s[0]]; });
      return yes({ last: last });
    }
    if (u.pathname === '/activity/rules') {
      if (!top) return no(403, { reason: 'role', message: 'Only the CTO and the CEO see this.' });
      if (body && typeof body.on === 'boolean' && body.on !== b.rules.on) {
        b.rules = { on: body.on, at: C.now(), by: v.email };
        b.own.unshift({ id: ++b.n, at: C.now(), by: v.email, app: 'plan', doc: '', version: 0, kind: 'rules', note: { on: body.on }, would: null, all: [] });
      }
      var n = past(C, b).concat(b.own).filter(function (e) { return e.would; }).length;
      return yes({ on: b.rules.on, at: b.rules.at, by: b.rules.by, began: BEGAN, checked: b.rules.at ? b.own.filter(function (e) { return e.kind === 'save' && e.at >= b.rules.at; }).length : CHECKED + b.own.length, stopped: b.rules.at ? 0 : n, signin: true });
    }
    var all = b.own.concat(past(C, b)), before = Number(q('before')) || 0, size = Number(q('limit')) || b.page || 30, out = [];
    if (u.pathname === '/activity/of') {
      var ref = q('ref'), item = q('item');
      if (!ACT.sees(C, ref)) return no(403, { reason: 'role', message: 'Only its owners, its division’s lead, the CTO and the CEO see its history.' });
      out = all.map(function (e) { return sent(e, e.all.filter(function (p) { return p.ref === ref; })); }).filter(function (e) { return e.parts.length && (!item || ACT.lines(C, e).some(function (l) { return l.item === item; })); });
    } else {
      if (!top) return no(403, { reason: 'role', message: 'Only the CTO and the CEO see this.' });
      var who = u.searchParams.get('by'), where = q('where'), since = Number(q('since')) || 0;
      out = all.filter(function (e) {
        return e.at >= since && (who == null || e.by === who) && (!q('would') || e.would)
          && (!where || (where === 'people' ? /^(people|rules)$/.test(e.kind) : where === 'portfolio' || where === 'orders' ? e.doc === where : e.doc.replace(/^[A-Z]+-/, '') === where));
      }).map(function (e) { return Object.assign(sent(e, e.all.filter(function (p) { return !p.also; })), { would: e.would }); });
    }
    var from = before ? out.filter(function (e) { return e.id < before; }) : out;
    return yes({ saves: from.slice(0, size), more: from.length > size, began: BEGAN, people: K.uniq(all.map(function (e) { return e.by; })) });
  };
  seed_act.steps = STEPS; seed_act.parts = parts; seed_act.look = look; seed_act.past = past;
})();

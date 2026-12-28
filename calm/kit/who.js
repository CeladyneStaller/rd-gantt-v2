/* ============================================================================
   Calm kit: who is saving (December 22; N-4, W-1 to W-3, claude/who-changed-what.md). Live pages only.

   Every save carries the person's Hub sign-in, and the broker checks that they may make each change
   (broker/activity_routes.py). This file asks for a sign-in where the person is, and puts back what the broker turned down.

   The sign-in is the Hub's own: localStorage 'hub_session_v1', with the token the broker signed. Signing in here writes the
   same record, so the Hub and the other apps are signed in too. Inside a Confluence page the browser gives embedded pages
   storage of their own: signing in once there covers every embedded page. A browser that keeps nothing holds it for this page.

   The rules start on trial: everything is saved. A page that isn't signed in then says so and saves as before, with no name.
   Once they are on, a page opened without a sign-in is view only until someone signs in, and one whose sign-in ended with a
   change on it keeps the change, asks for the PIN, and saves it.

     C.net.who   { on, rules: 'trial' | 'on', signed, history, at }: what GET /who said; null with a broker from before, or
                 one that signs nobody in yet: the page then does as it did, and sends no header
     WHO.ask(C)              ask the broker, as the page loads and now and then after
     WHO.head(C), body(C)    what a save sends with it; heard(C, res) what a save's answer said
     WHO.out(C)              is nobody signed in here (or no longer)? the banner (ui.out, kit/part-out.html)
     WHO.open(C, why)        the dialog (ui.sign, kit/part-sign.html); why 'none' | 'ended'
     WHO.stopped(C, id)      a save refused for want of a sign-in; WHO.undo(C, id, detail) one a rule refused
     WHO.get(C, path), post  the history's own questions (mods/act), with the sign-in
     WHO.can[rule]           who may make a change, in words
   Tested by test/sc_who_live.js, and on the real pages with the real broker by live/e2e.js.
   ========================================================================== */
const WHO = (function () {
  const KEY = 'hub_session_v1';
  const AGAIN_MS = 300000;      // how long an answer from /who stands before a poll asks again
  const TURNS = 4;              // refused again after an undo: after this many times nothing of this page's stays in that document
  let mem = null;               // a sign-in this browser wouldn't keep

  function raw() { try { const s = window.localStorage.getItem(KEY); if (s) return s; } catch (e) { /* storage blocked */ } return mem; }
  function stored() { try { const s = JSON.parse(raw()); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } }
  function token() { const s = stored(); return s && typeof s.token === 'string' ? s.token : ''; }
  function st(C) { return (C.net && C.net.who) || null; }
  function set(C, p) { C.setState({ signin: p ? Object.assign({}, C.state.signin, p) : null }); }

  /* ------------------------------------------------------------ what goes with a save */
  function head(C) { return st(C) ? { 'X-Hub-Session': token() } : null; }
  function body(C) { return Object.assign({ app: APP, day: C.D.today, sign: 1 }, C.net && C.net.back ? { back: 1 } : {}); }
  function heard(C, res) {
    const w = st(C);
    if (!w || !res || !res.rules) return;
    const was = w.rules + w.signed;
    w.rules = res.rules; w.signed = !!res.signed;
    if (was !== w.rules + w.signed) C.bump();
  }

  /* ------------------------------------------------------------ is anyone signed in */
  async function ask(C, opts) {
    const n = C.net;
    if (!n || APP === 'usage') return;
    let r = null, old = false;
    n.whoAt = Date.now();
    try { r = await NET.call('GET', '/who', undefined, null, Object.assign({ headers: { 'X-Hub-Session': token() } }, opts)); } catch (e) {
      if (e && e.aborted) return;
      old = e.status === 404;
      /* no answer: the connection, or a broker from before that doesn't allow the header. Asked without it, that one says 404 */
      if (!e.status && !e.timeout) try { await NET.call('GET', '/who', undefined, null, opts); } catch (x) { if (x && x.aborted) return; old = !!x && x.status === 404; }
    }
    if (old || (r && r.signin === false)) n.who = null;
    else if (r && r.ok) n.who = { on: true, rules: r.rules, signed: !!r.signed, history: !!r.history, at: Date.now(), later: n.who ? n.who.later : false };
    else if (!n.who) n.who = { on: true, rules: 'trial', signed: !!C._hub, history: false, at: 0 };   // it can't say now: asked again at the next poll
    settle(C);
  }
  /* once the rules are on, a page nobody is signed in on is view only; with changes on it, it keeps them and asks instead */
  function settle(C) {
    const w = st(C), hold = !!(w && w.rules === 'on' && !w.signed && !(C.net.loaded && NET.unsaved(C)));
    if (hold && !C.state.ro) C.setState({ ro: true, roWho: true });
    else if (!hold && C.state.roWho) C.setState({ ro: false, roWho: false });
    /* drawn again only for something new: it is asked with every poll after five minutes (December 27) */
    const now = w ? [w.on, w.rules, w.signed, w.history].join() : '';
    if (C.net.whoWas !== now) { C.net.whoWas = now; C.bump(); }
  }
  function again(C) { const w = st(C); if (Date.now() - (w ? w.at : C.net.whoAt || 0) > AGAIN_MS) return ask(C); }
  function out(C) { const w = st(C); return !!w && !w.signed && !(C.state.ro && !C.state.roWho); }
  /* signed in on another page meanwhile (the Hub, another tab): this one goes on in that name */
  function look(C) {
    const w = st(C);
    if (!w || w.signed) return;
    const s = C.hubSession();
    if (s && token() && token() !== w.tried) { w.tried = token(); return entered(C); }
  }

  /* ------------------------------------------------------------ signing in here */
  function open(C, why) {
    const s = stored() || {}, me = C._hub ? C._hub.email : why === 'ended' && typeof s.email === 'string' ? s.email.trim().toLowerCase() : '';
    C.closeMenus();
    set(C, { why: me ? 'ended' : 'none', email: me, pin: '', remember: true, err: '', busy: false, keeps: NET.unsaved(C) });
  }
  function close(C) { const w = st(C); if (w) w.later = true; set(C, null); }
  function minutes(n) { return n >= 60 ? F.plural(Math.round(n / 60), 'hour') : F.plural(n, 'minute'); }
  function whyNot(e) {
    const d = (e && e.data) || {};
    if (!e || e.offline) return 'Couldn’t reach the broker. Check your connection and try again.';
    if (e.status === 401 && d.reason === 'wrong') return 'Email or PIN is incorrect. ' + F.plural(d.left, 'more try', 'more tries') + ', then a ' + (d.lockMinutes >= 60 ? minutes(d.lockMinutes) : d.lockMinutes + '-minute') + ' wait.';
    if (e.status === 429) return 'Too many wrong PINs ' + (d.scope === 'addr' ? 'from this network' : 'for this email') + '. Try again after ' + new Date(d.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ') + '.';
    if (d.reason === 'not-configured') return 'The Hub’s sign-in isn’t set up on the broker yet. Ask an admin.';
    return 'The broker can’t check PINs right now. Try again in a minute.';
  }
  async function go(C) {
    const x = C.state.signin;
    if (!x || x.busy) return;
    const email = String(x.email || '').trim().toLowerCase(), pin = String(x.pin || '');
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) { set(C, { err: 'Enter your email.' }); return; }
    if (!pin) { set(C, { err: 'Enter your PIN.' }); return; }
    if (pin.length < 6) { set(C, { err: 'PIN must be at least 6 digits.' }); return; }
    set(C, { busy: true, err: '' });
    let r;
    try { r = await NET.call('POST', '/hub/signin', { email: email, pin: pin, remember: x.remember !== false }); } catch (e) {
      if (C.state.signin) set(C, { busy: false, pin: '', err: whyNot(e) });
      return;
    }
    keep(r);
    set(C, null);
    await entered(C, true);
  }
  /* the record the Hub keeps (its makeSession), so its own page takes it as signed in there */
  function keep(r) {
    const u = (r && r.user) || {}, list = (v) => (Array.isArray(v) ? v.slice() : []), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : {});
    const g = obj(u.groupingConfig), s = {
      email: u.email, role: u.role || 'user', orgRole: ['lead', 'cto', 'ceo'].indexOf(u.orgRole) >= 0 ? u.orgRole : 'ic', leadDivisions: list(u.leadDivisions), leadUnits: list(u.leadUnits),
      configuredTiles: list(u.configuredTiles), boardPrefs: obj(u.boardPrefs), groupingConfig: { projects: list(g.projects), leadership: list(g.leadership) },
      leadershipViewFilter: list(u.leadershipViewFilter).length ? list(u.leadershipViewFilter) : ['objective'], sectionDefaults: obj(u.sectionDefaults),
      issuedAt: r.issuedAt, expiresAt: r.expiresAt, tokenId: Date.now().toString(36) + Math.random().toString(36).slice(2), token: r.token
    };
    mem = JSON.stringify(s);
    try { window.localStorage.setItem(KEY, mem); mem = null; } catch (e) { /* kept for this page */ }
  }
  /* the page goes on in this person's name: their role, their settings, and what was waiting is saved */
  async function entered(C, said) {
    const n = C.net, waiting = NET.unsaved(C);
    C._hub = C.hubSession();
    C.liveRoster();
    if (n.who) { n.who.signed = !!C._hub; n.who.later = false; }
    if (C.state.roWho) C.setState({ ro: false, roWho: false });
    if (typeof APP_VIEWER_CHANGED === 'function') APP_VIEWER_CHANGED(C);
    if (n.plan && n.plan.prefs) NET.pullPrefs(C);
    C.bump();
    const ok = waiting ? await NET.flush(C) : true, v = C.viewer();
    if (said && v) C.toast(waiting ? (ok ? 'Signed in. What you changed is saved.' : 'Signed in as ' + v.name + '.') : 'Signed in as ' + v.name + '.', 'ok');
  }

  /* ------------------------------------------------------------ a save that needs someone signed in */
  function stopped(C) {
    const n = C.net;
    /* the broker was brought up to date with this page open: asked, it may know who this is, and what waits is saved */
    if (!n.who && token()) {
      n.who = { on: true, rules: 'on', signed: false, history: false, at: 0 };
      C.later(() => ask(C).then(() => { if (st(C) && st(C).signed) return NET.flush(C); n.who = st(C) || { on: true, history: false, at: Date.now() }; stopped(C); }), 0);
      return;
    }
    const w = n.who || (n.who = { on: true, history: false, at: 0 });
    w.rules = 'on'; w.signed = false;
    if (!C.state.signin && !w.later) open(C, 'ended');
    C.bump();
  }

  /* ------------------------------------------------------------ a save a rule turned down (W-2 A)
     Each change is what someone did in one go: one that touches what they may not change goes back whole, the rest stays
     and is saved. What was turned down is said once the page has finished saving (tell), however many documents it was in. */
  const OWN = 'its owners, its division’s lead, the CTO and the CEO', TOP = 'the CTO and the CEO';
  const can = {
    plan: [TOP, 'change the plan'], lock: [OWN, 'revise a locked plan'], end: [OWN, 'end or reopen an objective'], parent: [TOP, 'put an objective under another'],
    pull: ['its division’s lead, the CTO and the CEO', 'change a KPI that reads other work'], track: [OWN, 'change how an objective’s orders are tracked'], portal: [OWN, 'change what an objective takes from the Analysis Portal'], approve: ['the approver its process names', 'approve an order'],
    process: ['Sales leads, the CTO and the CEO', 'change an order process'], order: [TOP, 'delete or renumber an order, or correct a finished one'], ended: ['nobody', 'change an objective that has ended until it’s reopened']
  };
  function under(p, at) { return !at || p === at || p.indexOf(at + '.') === 0 || p.indexOf(at + '[') === 0; }
  function undo(C, id, detail) {
    const n = C.net, r = n.reg[id], list = ((detail && detail.refused) || []).filter((x) => x && Array.isArray(x.paths));
    const flat = [];
    list.forEach((x) => x.paths.forEach((p) => flat.push({ at: MERGE.pathText(p), rule: x.rule, obj: x.obj || '', who: x.who || [] })));
    r.turned = (r.turned || 0) + 1;
    const base = JSON.parse(r.base), states = [base].concat((r.log || []).map((j) => JSON.parse(j))).concat([MERGE.clone(SAFE.docOf(C, id))]);
    const hits = (b, m) => { const d = MERGE.diff(b, m); for (let i = 0; i < d.length; i++) { const p = MERGE.pathText(d[i].path), x = flat.find((y) => under(p, y.at) || under(y.at, p)); if (x) return x; } return null; };
    const all = r.turned > TURNS || !flat.length;
    const out = SAFE.merge(C, id, states, MERGE.clone(base), (b, m) => { const x = all ? flat[0] || { rule: 'plan', obj: '' } : hits(b, m); return x ? { why: 'rule', rule: x.rule, obj: x.obj, path: [] } : null; });
    /* not one step was found to hold it (steps closer together than the page keeps apart): all of it goes back */
    if (!out.lost.length && !all) { r.turned = TURNS; return undo(C, id, detail); }
    SAFE.setDoc(C.D, id, out.value);
    C.D.version = (C.D.version || 0) + 1;
    UNDO.stood(C, id, out);
    r.log = [];
    out.states.slice(0, -1).forEach((x) => NET.keep(r, JSON.stringify(x)));
    known(C, detail && detail.you);
    n.turned = (n.turned || []).concat(out.lost.map((x) => ({ id: id, x: x })));
    n.turnedKept = (n.turnedKept || 0) + out.kept;
    if (typeof C.rebaseSheets === 'function') C.rebaseSheets();
    C.bump();
    return JSON.stringify(out.value);
  }
  /* the Hub's record of this person changed since the page read it: their role here follows, and the message says so */
  function known(C, you) {
    const v = C.viewer(), u = v && F.person(v.email);
    if (!u || !you) return;
    const role = String(you.orgRole || 'ic').toLowerCase(), was = String(u.orgRole || 'ic').toLowerCase();
    if (role !== was) C.net.roleNow = F.roleLabel(role) || 'an engineer';
    u.orgRole = role;
    u.leadDivisions = Array.isArray(you.leadDivisions) ? you.leadDivisions : u.leadDivisions;
  }
  function tell(C) {
    const n = C.net, list = n.turned || [];
    if (!list.length) return;
    const kept = n.turnedKept || 0, now = n.roleNow ? ', and the Hub has you as ' + (/^(CTO|CEO)$/.test(n.roleNow) ? 'the ' + n.roleNow : (/^[aeiou]/i.test(n.roleNow) ? 'an ' : 'a ') + n.roleNow.toLowerCase()) + ' now' : '';
    n.turned = []; n.turnedKept = 0; n.roleNow = '';
    const lines = [], seen = {};
    list.forEach((y) => { const l = SAFE.turnedLine(C, y.id, y.x, y.x.note.rule === 'parent' && (C.D.portfolio.okrLinks || {}).owners ? [OWN, can.parent[1]] : can[y.x.note.rule] || can.plan, now), k = y.x.note.rule + '|' + l.where; if (seen[k] != null) { if (l.good) lines[seen[k]] = l; return; } seen[k] = lines.length; lines.push(l); });
    UNDO.put(C, (C.state.toasts || []).filter((t) => t.kind !== 'ok' || t.undo));      // one may still say that it was done. Of those with Undo, the ones it is true of have gone (undo, above)
    C.notice({ tone: 'warn', lines: lines, title: lines.length === 1 ? 'One of your changes wasn’t saved' : lines.length + ' of your changes weren’t saved', foot: kept > 0 ? (kept === 1 ? 'Your other change is saved.' : 'Your other changes are saved.') : '' });
  }

  /* ------------------------------------------------------------ the history's questions */
  function get(C, path) { return NET.call('GET', path, undefined, null, { headers: { 'X-Hub-Session': token() } }); }
  function post(C, path, b) { return NET.call('POST', path, b, null, { headers: { 'X-Hub-Session': token() } }); }

  /* ------------------------------------------------------------ what the page draws */
  function outVM(C) {
    if (!out(C)) return null;
    const w = st(C), edits = !C.isRo(), ended = !!C._hub || !!(stored() || {}).email, waits = w.rules === 'on' && NET.unsaved(C);
    return {
      text: waits ? 'What you changed isn’t saved yet: ' + (ended ? 'your Hub sign-in has ended.' : 'this page isn’t signed in to the Hub.')
        : !edits ? 'View only: this page isn’t signed in to the Hub.'
          : ended ? 'Your Hub sign-in has ended. What you change is saved without your name.' : 'This page isn’t signed in to the Hub. What you change is saved without your name.',
      label: waits ? 'Sign in to save it' : C.state.roWho ? 'Sign in to make changes' : 'Sign in',
      go: () => { if (st(C)) st(C).later = false; open(C, ended ? 'ended' : 'none'); }
    };
  }
  function signVM(C) {
    const a = C.state.signin;
    if (!a) return null;
    const ended = a.why === 'ended';
    return {
      title: a.keeps ? 'Sign in to save your changes' : ended ? 'Sign in again' : 'Sign in to make changes',
      body: (ended ? 'Your Hub sign-in has ended. ' : '') + (a.keeps ? 'What you changed is still here, and it’s saved as soon as you’re in.' : ended ? 'Enter your PIN to go on.' : 'Your Hub email and PIN.' + (inEmbed() ? ' This browser stays signed in here, so other embedded pages open signed in too.' : '')),
      fixed: ended, ask: !ended, email: a.email || '', name: ended ? F.name(a.email) : '', initials: ended ? F.initials(a.email) : '',
      onEmail: (e) => set(C, { email: e.target.value, err: '' }), pin: a.pin || '', onPin: (e) => set(C, { pin: e.target.value, err: '' }),
      key: (e) => { if (e.key === 'Enter') { e.preventDefault(); go(C); } else if (e.key === 'Escape') close(C); },
      remember: a.remember !== false, onRemember: (e) => set(C, { remember: !!e.target.checked }),
      err: a.err || '', hasErr: !!a.err, busy: !!a.busy, go: () => go(C), goLabel: a.busy ? 'Signing in…' : 'Sign in', later: () => close(C), laterLabel: a.keeps ? 'Not now' : 'Cancel'
    };
  }
  return { ask: ask, again: again, look: look, head: head, body: body, heard: heard, out: out, open: open, stopped: stopped, undo: undo, tell: tell, get: get, post: post, can: can, outVM: outVM, signVM: signVM, token: token, raw: raw };
})();

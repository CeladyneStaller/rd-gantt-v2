/* ============================================================================
   bak: the nightly backups, for the CTO and the CEO (December 22; N-2 in claude/suite-audit.md, claude/nightly-backups.md).
   The broker copies every document each night and keeps the copies (broker/backup_store.py, backup_routes.py). Here they are
   listed and downloaded, and a document goes back to how it was, after saying what that changes. Planning: Settings >
   Backups, and a line on its Overview while a night has no copy (part-warn.html).
     BAK.may(C)       who sees any of it: the CTO and the CEO
     BAK.check(C)     reads the list; again every six hours while the page stays open
     BAK.open(C)      the list (sheet bak.list), which opens a copy (bak.copy)
     BAK.s(C)         what the broker answered: { list, copy, docs: { name: { st, etag, diff } }, busy, room }. Never document data:
                      a copy's documents are compared (SAFE.swap) and let go
     BAK.measure(C)   how much room each document takes in the broker's storage (GET /storage, December 27; E-1 of
                      claude/efficiency-audit.md), asked as Settings opens: its Storage section
   The broker takes a copy of everything as it stands before it puts anything back, so putting back can be undone the same way.
   On the canvas, in the practice copy and in the tests the broker is BAK.sim: the sample's own nights.
   ========================================================================== */
const BAK_EVERY = 6 * 3600 * 1000, BAK_FIRST = 10, BAK_LINES = 8;
const BAK = {
  may(C) { return C.canEditPlan(); },
  s(C) {
    if (!C._bak) C._bak = { list: LIVE ? { st: '', d: null } : { st: 'ok', d: BAK.sim.list(C) }, copy: null, docs: {}, busy: '', seq: 0 };
    return C._bak;
  },
  ask(C, method, path, body, file) { return LIVE ? NET.backups(method, path, body, file) : BAK.sim.answer(C, method, path, body, file); },
  measure(C) {
    if (!BAK.may(C)) return;
    const s = BAK.s(C), was = s.room, mine = s.room = { st: was && was.d ? was.st : '', d: was ? was.d : null };
    const got = (r) => { if (s.room !== mine) return; s.room = r; C.bump(); };
    (LIVE ? NET.call('GET', '/storage') : BAK.sim.yes(BAK.sim.room(C))).then((d) => got({ st: 'ok', d: d }), (e) => got({ st: 'err', d: null, old: e.status === 404 }));
  },

  check(C) {
    if (!BAK.may(C)) return;
    const s = BAK.s(C), k = ++s.seq;
    /* drawn again only when it is on the screen, or its line on the Overview says something else: every opening asks */
    const line = () => JSON.stringify(bakWarnVM(C));
    const got = (list) => { if (k !== s.seq) return; const was = line(); s.list = list; if (C.sheet() || line() !== was) C.bump(); };
    BAK.ask(C, 'GET', '').then((d) => got({ st: 'ok', d: d }), (e) => { const w = bakWhy(e); got({ st: 'err', d: w.k === 'away' ? s.list.d : null, why: w }); });   // away for a moment: the list as it was read
    if (LIVE) { clearTimeout(s.timer); s.timer = C.later(() => BAK.check(C), BAK_EVERY); }
    if ((C.sheet() || {}).kind === 'shell.settings') BAK.measure(C);
  },
  open(C) {
    if (!BAK.may(C)) return;
    C.pushSheet('bak.list', {}, {});
    BAK.check(C);
  },
  /* ---- one copy ---- */
  openCopy(C, id) {
    const s = BAK.s(C);
    s.copy = { id: id, st: '', d: null };
    s.docs = {};
    C.setState({ bak_tick: {}, bak_sure: false, bak_more: {} });
    C.pushSheet('bak.copy', { id: id }, {});
    BAK.readCopy(C, id);
  },
  readCopy(C, id) {
    const s = BAK.s(C), got = (c) => { if (!s.copy || s.copy.id !== id) return; s.copy = Object.assign({ id: id }, c); C.bump(); };
    BAK.ask(C, 'GET', '/' + id).then((d) => got({ st: 'ok', d: d }), (e) => got({ st: 'err', d: null, why: bakWhy(e) }));
  },
  tick(C, name) {
    const t = Object.assign({}, C.state.bak_tick), s = BAK.s(C);
    if (t[name]) delete t[name]; else t[name] = true;
    C.setState({ bak_tick: t, bak_sure: false });
    C.sheetErr('');
    if (t[name] && !s.docs[name]) BAK.compare(C, name);
  },
  /* the document as it was and as it is, this page's own last change included, and what putting it back does. Its etag is
     what was compared: the broker refuses if anyone has saved it since */
  compare(C, name) {
    const s = BAK.s(C), id = s.copy.id, mine = s.docs[name] = { st: 'wait' };
    const put = (x) => { if (s.docs[name] !== mine || !s.copy || s.copy.id !== id) return; Object.assign(mine, x); C.bump(); };
    const no = (e) => put({ st: 'err', why: bakWhy(e).text });
    let then = null, now = null;
    const both = () => {
      if (!then || !now) return;
      try { put({ st: 'ok', etag: now.etag, diff: SAFE.swap(C, bakShape(name, now.doc), bakShape(name, then.doc)) }); } catch (e) { bakLog(e); put({ st: 'err', why: 'What would change can’t be shown. Download the backup to look inside.' }); }
    };
    BAK.ask(C, 'GET', '/' + id + '/doc/' + encodeURIComponent(name)).then((d) => { then = d; both(); }, no);
    (LIVE ? NET.flush(C).then(() => NET.get(C, name)) : BAK.sim.now(C, name)).then((r) => { now = r ? { doc: r.doc, etag: String(r.etag) } : { doc: null, etag: '0' }; both(); }, no);
  },
  /* ---- the acts ---- */
  take(C) {
    const s = BAK.s(C);
    if (s.busy || !C.guard()) return;
    s.busy = 'take';
    C.bump();
    const end = () => { s.busy = ''; BAK.check(C); };
    BAK.ask(C, 'POST', '', { by: bakMe(C) }).then((r) => { end(); C.toast(r.same ? 'Nothing has changed since the newest backup, so there’s nothing to add.' : 'Backed up. It’s the newest in the list.', r.same ? 'info' : 'ok'); },
      (e) => { end(); C.toast(bakWhy(e, 'No backup was taken').text, 'err'); });
  },
  file(C, id) {
    const s = BAK.s(C);
    if (s.busy) return;
    s.busy = 'file:' + id;
    C.bump();
    const end = () => { s.busy = ''; C.bump(); };
    BAK.ask(C, 'GET', '/' + id + '/file', undefined, true).then((b) => { end(); if (!b || !C.downloadBlob(b, 'rd-backup-' + id + '.zip')) C.toast('Your browser didn’t take the file.', 'err'); }, (e) => { const w = bakWhy(e, 'It didn’t download'); end(); C.toast(w.text, w.k === 'canvas' ? 'info' : 'err'); });
  },
  restore(C) {
    const s = BAK.s(C), c = s.copy, names = c ? bakOrder(C, Object.keys(C.state.bak_tick)) : [];
    if (s.busy || !names.length || !C.state.bak_sure || !names.every((n) => (s.docs[n] || {}).st === 'ok') || !C.guard()) return;
    s.busy = 'restore';
    C.sheetErr('');
    /* in the sheet, or, when it was closed meanwhile, as a toast */
    const tell = (t) => { if ((C.sheet() || {}).kind === 'bak.copy') C.sheetErr(t); else C.toast(t, 'err'); };
    const say = (t) => { s.busy = ''; C.setState({ bak_sure: false }); tell(t); };
    const go = () => BAK.ask(C, 'POST', '/' + c.id + '/restore', { docs: names.map((n) => ({ name: n, etag: s.docs[n].etag })), by: bakMe(C) }).then((r) => BAK.back(C, c, names, r), (e) => {
      const d = (e && e.data) || {};
      if (d.reason === 'changed') {
        const m = (d.docs || []).filter((n) => names.indexOf(n) >= 0);
        m.forEach((n) => BAK.compare(C, n));
        say('Someone saved ' + bakThe(C, m.length ? m : names) + ' while you were looking, so nothing was put back. What would change is worked out again.');
      } else if (d.reason === 'save') {
        const did = (d.done || []).filter((n) => names.indexOf(n) >= 0), left = names.filter((n) => did.indexOf(n) < 0);
        BAK.adopt(C, did, () => {
          s.busy = '';
          C.setState({ bak_tick: left.reduce((o, n) => { o[n] = true; return o; }, {}), bak_sure: false });
          tell((did.length ? F.cap(bakThe(C, did)) + bakAre(did) + ' back as of ' + bakDay(C, bakAt(c)) + ', but ' + bakThe(C, left) + bakAre(left) + 'n’t: ' : F.cap(bakThe(C, left)) + ' didn’t go back: ') + bakStop(d.message || 'JSONBin refused it') + ' Restore the rest again in a minute.');
          BAK.readCopy(C, c.id);
          left.forEach((n) => BAK.compare(C, n));
          BAK.check(C);
        });
      } else say(bakWhy(e, 'Nothing was put back').text);
    });
    C.bump();
    if (!LIVE) { go(); return; }
    /* what this page hasn't saved yet goes first: it is part of what the broker keeps a copy of */
    NET.flush(C).then(() => { if (NET.unsaved(C)) say('Your latest changes aren’t saved yet. Restore once they are.'); else go(); });
  },
  /* put back: this page reads the documents afresh, as everyone else's does at its next look */
  back(C, c, names, r) {
    const s = BAK.s(C);
    BAK.adopt(C, names, () => {
      if (typeof HELP !== 'undefined') HELP.saw(C, 'save');      // its guide's last step, and its exercise
      s.busy = '';
      s.copy = null;
      s.docs = {};
      C.setState({ bak_tick: {}, bak_sure: false });
      if ((C.sheet() || {}).kind === 'bak.copy') C.closeSheet();
      BAK.check(C);
      C.toast(F.cap(bakThe(C, names)) + bakAre(names) + ' back as of ' + bakDay(C, bakAt(c)) + '. What was replaced is kept as a backup too.', 'ok');
    });
  },
  adopt(C, names, done) {
    if (!LIVE) { done(); return; }
    const mine = names.filter((n) => C.net && C.net.reg[n]);
    Promise.all(mine.map((n) => NET.get(C, n).then((r) => { NET.adopt(C, n, r); }, () => {}))).then(done);   // one that can't be read now comes with the next look
  }
};

/* ------------------------------------------------------------ words */
function bakLog(e) { try { console.error('[calm] backups', e); } catch (x) { /* no console */ } }
function bakMe(C) { const v = C.viewer(); return v ? v.email : ''; }
function bakStop(t) { t = String(t || '').trim(); return /[.!?…]$/.test(t) ? t : t + '.'; }
/* why the broker didn't do it: { k, text }; lead: what didn't happen, for an answer that doesn't say so itself */
function bakWhy(e, lead) {
  const d = (e && e.data) || {}, st = e && e.status, pre = lead ? lead + ': ' : '';
  if (d.reason && d.message) return { k: d.reason, text: d.message };
  if (st === 404) return { k: 'old', text: 'The broker doesn’t keep backups yet. Deploy its newest version.' };
  if (st === 401) return { k: 'token', text: pre + 'the broker didn’t accept the token. Check it above.' };
  if (!st) return { k: 'away', text: pre + (lead ? 'the broker didn’t answer.' : 'The broker didn’t answer about backups. If it was deployed before December 22, deploy its newest version.') };
  return { k: 'err', text: pre + (lead ? 'the broker answered ' + st + '.' : 'The backups can’t be read: the broker answered ' + st + '.') };
}
/* a moment on this person's own clock */
function bakIso(ms) { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function bakTime(ms) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' '); }
function bakDay(C, ms) { const n = F.fromIso(bakIso(ms)); return F.dayAuto(n, F.fromIso(bakIso(C.now()))); }
function bakWeekday(C, ms) { return F.weekday(F.fromIso(bakIso(ms))) + ', ' + bakDay(C, ms); }
function bakAt(c) { return 1000 * ((c && c.d && c.d.at) || 0); }
/* a document by the name people know it by: long ('Fuel Cell in Execution') or in a sentence ('Fuel Cell’s Execution document') */
function bakName(C, name, said) {
  if (name === 'portfolio') return said ? 'the plan' : 'The plan';
  if (name === 'orders') return said ? 'the orders' : 'The orders';
  if (name === 'gantt-view') return said ? 'the old Gantt view' : 'The old Gantt view, which nothing uses now';
  const m = /^(EXEC|BIZ|SPEC)-(.+)$/.exec(name), d = m && (C.D.portfolio.divisions || []).find((x) => x && x.id === m[2]);
  if (!m) return name;
  const div = (d && d.name) || m[2], app = { EXEC: 'Execution', BIZ: 'Sales', SPEC: 'Product spec' }[m[1]];
  return said ? div + (/s$/i.test(div) ? '’ ' : '’s ') + app + ' document' : div + ' in ' + app;
}
function bakThe(C, names) { return F.list(names.map((n) => bakName(C, n, true))); }
function bakAre(names) { return names.length === 1 && names[0] !== 'orders' ? ' is' : ' are'; }
/* the plan, each division's, the specifications, the orders: as the apps list them */
function bakOrder(C, names) {
  const ds = (C.D.portfolio.divisions || []).slice().sort((a, b) => ((a && a.order) || 0) - ((b && b.order) || 0)).map((d) => d && d.id);
  const rank = (n) => { const m = /^(EXEC|BIZ|SPEC)-(.+)$/.exec(n), i = m ? ds.indexOf(m[2]) : 0; return n === 'portfolio' ? 0 : n === 'orders' ? 3000 : n === 'gantt-view' ? 4000 : (m && m[1] === 'SPEC' ? 2000 : 1000) + (i < 0 ? 900 : i); };
  return names.slice().sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}
/* a document as the pages would read it, so what an older page left out doesn't show as a change */
function bakShape(name, doc) {
  const k = name === 'portfolio' ? 'portfolio' : name === 'orders' ? 'orders' : /^SPEC-/.test(name) ? 'spec' : /^(EXEC|BIZ)-/.test(name) ? 'exec' : '';
  if (!k) return doc || {};
  const d = doc && typeof doc === 'object' && !Array.isArray(doc) ? K.clone(doc) : REPAIR.blank(k);
  REPAIR[k](d);
  /* logic trees kept the old way read as the pages read them (one tree) */
  if (k === 'exec') Object.keys(d.etbTrees).forEach((o) => { const b = d.etbTrees[o]; if (b && !Array.isArray(b.trees)) { const w = RD.etbTreesOf(b); d.etbTrees[o] = { schema: 2, trees: w.trees, activeTid: w.activeTid }; } });
  return d;
}

/* ------------------------------------------------------------ how backups stand */
/* { tone, text, k } : k what is wrong, '' when nothing is */
function bakStands(C, s) {
  const L = s.list, d = L.d;
  if (L.st === 'err' && !d) return { k: L.why.k, tone: /^(off|old|away)$/.test(L.why.k) ? 'warn' : 'bad', text: L.why.text };
  if (!d) return { k: 'wait', tone: 'none', text: 'Checking the backups…' };
  const last = d.copies.find((c) => c.kind === 'night' && !c.broken), from = last ? bakDay(C, 1000 * last.at) : '';
  if (!d.volume) return { k: 'volume', tone: 'bad', text: 'These backups aren’t on a volume, so the broker’s next deploy deletes them.' };
  if (d.night.kept && last && last.id === d.night.id) return { k: '', tone: 'ok', text: 'Last night’s backup is in: ' + from + ', ' + bakTime(1000 * last.at) + '.' };
  if (d.night.kept) return { k: 'broken', tone: 'bad', text: 'Last night’s backup can’t be read. ' + (last ? 'The newest that can is from ' + from + '.' : 'There’s no other.') };
  if (d.failed) return { k: 'failed', tone: 'bad', tries: d.failed.tries, text: 'Last night’s backup failed: ' + bakStop(d.failed.why) + ' ' + (d.failed.tries === 1 ? 'Tried once.' : 'Tried ' + d.failed.tries + ' times.') + ' The next try is at ' + bakTime(1000 * d.failed.again) + '.' };
  return { k: 'late', tone: 'warn', text: last ? 'Last night’s backup isn’t in yet. The newest is from ' + from + '.' : 'The first backup is on its way, a few minutes after the broker starts.' };
}
/* what to do about it, where there is something */
function bakFix(k) {
  if (k === 'off' || k === 'volume') return 'In Railway, attach a volume to the broker with the mount path /data, then deploy it again.';
  return '';
}
function bakHow(C, s) {
  const d = s.list.d;
  if (!d) return '';
  return 'Every document is copied each night at ' + bakTime(1000 * d.next) + ', and kept ' + d.keep.days + ' nights, then one a month for a year.';
}
function bakSettingsVM(C) {
  if (!BAK.may(C)) return null;
  const s = BAK.s(C), st = bakStands(C, s), ok = !!s.list.d;
  return {
    cls: 'st bak-st ' + F.tone(st.tone), text: st.text, fix: bakFix(st.k), hasFix: !!bakFix(st.k), how: bakHow(C, s), hasHow: ok, who: 'Only ' + (C.planEditorsText() || 'the CTO and the CEO') + ' see this.',
    can: ok, open: () => BAK.open(C), take: () => BAK.take(C), busy: s.busy === 'take' || C.isRo(), takeLabel: s.busy === 'take' ? 'Backing up…' : 'Back up now'
  };
}
/* Settings' Storage: whether every document has room, and how much each takes. `near` and `limit` are the broker's to say */
function bakKb(b) { return F.n(Math.ceil((b || 0) / 1000)); }
function bakRoomVM(C) {
  if (!BAK.may(C)) return null;
  const z = BAK.s(C).room, d = z && z.d, out = { cls: 'st bak-st ', text: '', fix: '', hasFix: false, how: '', ok: false, rows: [], open: !!C.state.bak_sizes, exp: C.state.bak_sizes ? 'true' : 'false', label: C.state.bak_sizes ? 'Hide each document' : 'Show each document', toggle: () => C.setState({ bak_sizes: !C.state.bak_sizes }) };
  const say = (tone, text, fix) => { out.cls += F.tone(tone); out.text = text; out.fix = fix || ''; out.hasFix = !!fix; };
  if (!d) {
    if (z && z.st === 'err') say('warn', z.old ? 'The broker doesn’t say how large the documents are yet. Deploy its newest version.' : 'The broker didn’t say how large the documents are. Open Settings again to ask once more.');
    else say('none', 'Checking how much room the documents have…');
    return out;
  }
  const docs = (d.docs || []).filter((x) => x.bytes).sort((a, b) => b.bytes - a.bytes), no = (d.docs || []).filter((x) => x.refused), near = docs.filter((x) => x.bytes >= d.near), of = bakKb(d.limit) + ' KB';
  if (no.length) say('bad', 'Storage didn’t take the last save of ' + bakThe(C, no.map((x) => x.name)) + ' (' + no[0].refused.cause + '). ' + (no.length === 1 ? 'It is' : 'They are') + ' as saved before that.', near.length ? BAK_ROOMY : '');
  else if (near.length) say(near[0].bytes >= 0.9 * d.limit ? 'bad' : 'warn', F.cap(bakName(C, near[0].name, true)) + (near[0].name === 'orders' ? ' take ' : ' takes ') + bakKb(near[0].bytes) + ' KB of the ' + of + ' storage has for each document, even compressed. Past that, no change in it could be saved.', BAK_ROOMY);
  else if (docs.length) say('ok', 'Every document has room. The largest, ' + bakName(C, docs[0].name, true) + ', takes ' + bakKb(docs[0].bytes) + ' KB of ' + of + '.');
  else say('none', 'Nothing is saved yet.');
  out.ok = docs.length > 0;
  out.how = 'JSONBin takes at most ' + of + ' for each document. One that would need ' + bakKb(d.packAt) + ' KB or more is stored compressed, several times smaller.';
  out.rows = docs.map((x) => {
    const share = Math.min(100, 100 * x.bytes / d.limit), packed = x.plain > x.bytes;
    return { k: 'bakr-' + x.name, name: bakName(C, x.name), size: bakKb(x.bytes) + ' KB', cls: 'fill ' + (x.bytes >= 0.9 * d.limit ? 't-bad' : x.bytes >= d.near ? 't-warn' : 't-info'), style: 'width:' + share.toFixed(1) + '%', packed: packed, was: packed ? 'compressed from ' + bakKb(x.plain) + ' KB' : '' };
  });
  return out;
}
const BAK_ROOMY = 'Deleting logic trees and boards nobody needs any more makes the most room.';
/* the Overview's line: no place to keep copies, copies that won't last, a night's that can't be read, a night without its
   copy once that has been tried again, or none for two days */
function bakWarnVM(C) {
  if (!BAK.may(C) || C.state.present) return null;
  const s = BAK.s(C), d = s.list.d, st = bakStands(C, s), last = d && d.copies.find((c) => c.kind === 'night' && !c.broken), old = !!last && C.now() / 1000 - last.at > 48 * 3600;
  const say = st.k === 'off' || st.k === 'volume' || st.k === 'broken' || (st.k === 'failed' && (st.tries > 1 || old)) || (st.k === 'late' && old), id = st.k + (d ? d.night.id : '');
  if (!say || C.state.bak_hid === id) return null;
  return { text: st.text, more: bakFix(st.k), hasMore: !!bakFix(st.k), open: () => BAK.open(C), hide: () => C.setState({ bak_hid: id }) };
}

/* ------------------------------------------------------------ the list */
function bakListVM(C) {
  const s = BAK.s(C), d = s.list.d, st = bakStands(C, s), all = !!C.state.bak_all;
  const out = { sub: bakHow(C, s) || 'A copy of every document, each night.', cls: 'st bak-st ' + F.tone(st.tone), text: st.text, fix: bakFix(st.k), hasFix: !!bakFix(st.k), groups: [], none: false, more: '', hasMore: false, showAll: () => C.setState({ bak_all: true }),
    can: !!d, take: () => BAK.take(C), busy: s.busy === 'take' || C.isRo(), takeLabel: s.busy === 'take' ? 'Backing up…' : 'Back up now' };
  if (!d) return out;
  const rows = d.copies.map((c, i) => bakRow(C, s, d, c, i)), cut = C.now() - d.keep.days * 86400000;
  const shown = all ? rows : rows.slice(0, BAK_FIRST), group = (k, title, l) => { if (l.length) out.groups.push({ k: k, title: title, rows: l }); };
  group('bak-nights', 'The last ' + d.keep.days + ' nights', shown.filter((r) => r.at > cut));
  group('bak-months', 'One a month, for a year', shown.filter((r) => r.at <= cut));
  out.none = !rows.length;
  out.hasMore = rows.length > shown.length;
  out.more = 'Show all ' + rows.length;
  return out;
}
function bakRow(C, s, d, c, i) {
  const at = 1000 * c.at, before = d.copies.slice(i + 1).find((x) => !x.broken), v = (x, n) => (x.docs || {})[n];
  const diff = before && !c.broken ? bakOrder(C, Object.keys(c.docs).filter((n) => v(c, n) !== v(before, n)).concat(Object.keys(before.docs).filter((n) => v(c, n) === undefined))) : [];
  const by = c.by ? F.name(c.by) : '', back = c.about && c.about.docs ? bakThe(C, bakOrder(C, c.about.docs)) : '';
  const names = F.list((diff.length > 4 ? diff.slice(0, 3) : diff).map((n) => bakName(C, n, true)).concat(diff.length > 4 ? [diff.length - 3 + ' more'] : []));
  return {
    k: 'bak-' + c.id, at: at, day: bakWeekday(C, at), time: bakTime(at), hasTag: c.kind !== 'night',
    tag: c.kind === 'asked' ? 'Asked for' + (by ? ' by ' + by : '') : 'Before ' + (by || 'someone') + ' restored ' + (back || 'something'),
    text: c.broken ? 'This one can’t be read.' : !before ? 'The oldest there is.' : diff.length ? 'Changed since the one before: ' + names + '.' : 'Nothing changed since the one before.',
    can: !c.broken, open: () => BAK.openCopy(C, c.id), openAria: 'Open the backup from ' + bakWeekday(C, at) + ', ' + bakTime(at),
    file: () => BAK.file(C, c.id), fileAria: 'Download the backup from ' + bakWeekday(C, at) + ', ' + bakTime(at), fileLabel: s.busy === 'file:' + c.id ? 'Downloading…' : 'Download', off: !!s.busy
  };
}

/* ------------------------------------------------------------ one copy: tick what goes back, and see what that changes */
function bakCopyVM(C) {
  const s = BAK.s(C), c = s.copy, S = C.state;
  if (!c) return { title: 'Backup', sub: '', wait: false, err: 'Open this backup from the list again.', hasErr: true, docs: [], hasDocs: false, foot: false };
  const d = c.d, at = d ? bakAt(c) : 0, tick = S.bak_tick || {};
  const out = { title: d ? 'Backup from ' + bakWeekday(C, at) + ', ' + bakTime(at) : 'Backup', sub: 'Tick what goes back to how it was then, to see what that changes.', wait: !d && c.st !== 'err', err: c.st === 'err' ? c.why.text : '', hasErr: c.st === 'err', docs: [], hasDocs: false,
    sameText: '', hasSame: false, sinceText: '', hasSince: false, none: false, hasTogether: false, togetherText: '', foot: false, file: () => BAK.file(C, c.id), fileLabel: s.busy === 'file:' + c.id ? 'Downloading…' : 'Download', off: !!s.busy };
  if (!d) return out;
  const by = {};
  d.docs.forEach((x) => { by[x.name] = x; });
  const order = bakOrder(C, Object.keys(by)), moved = order.filter((n) => !by[n].same), same = order.filter((n) => by[n].same), on = moved.filter((n) => tick[n]);
  out.docs = moved.map((n) => bakDocVM(C, s, by[n], !!tick[n]));
  out.hasDocs = moved.length > 0;
  out.none = !moved.length;
  out.hasSame = same.length > 0;
  out.sameText = (moved.length ? 'The same as now: ' : 'Everything is the same as now: ') + bakThe(C, same) + '.';
  out.sinceText = 'Not in this backup, as nobody had saved ' + ((d.since || []).length === 1 ? 'it' : 'them') + ' yet: ' + bakThe(C, bakOrder(C, d.since || [])) + '.';
  out.hasSince = (d.since || []).length > 0;
  /* a change saved in several documents goes back whole only when they go back together */
  const rest = moved.filter((n) => !tick[n] && n !== 'gantt-view');
  out.hasTogether = on.length > 0 && rest.length > 0;
  out.togetherText = 'Also changed since: ' + bakThe(C, rest) + '. Closing a quarter, and some order steps, save several documents at once. To undo one of those, put back every document it changed.';
  const ready = on.every((n) => (s.docs[n] || {}).st === 'ok'), sure = !!S.bak_sure, ro = C.isRo();
  out.foot = on.length > 0;
  out.sure = sure;
  out.sureOff = !!s.busy || ro;
  out.onSure = (e) => C.setState({ bak_sure: !!(e && e.target ? e.target.checked : !sure) });
  out.sureText = 'Everything saved in ' + (on.length === 1 ? 'it' : 'these') + ' since then is replaced, for everyone';
  out.label = s.busy === 'restore' ? 'Restoring…' : 'Restore ' + (on.length === 1 ? bakName(C, on[0], true) : on.length + ' documents');
  out.goOff = !ready || !sure || !!s.busy || ro;
  out.why = ro ? 'This view is read-only.' : !ready ? 'Wait until what would change is worked out.' : 'Tick the box beside it first.';
  out.go = () => BAK.restore(C);
  return out;
}
function bakDocVM(C, s, x, on) {
  const z = s.docs[x.name] || {}, df = z.diff, more = (C.state.bak_more || {})[x.name], label = bakName(C, x.name), at = 1000 * (x.updatedAt || 0);
  const vm = { k: 'bakd-' + x.name, name: x.name, label: label, on: on, cls: 'bak-doc' + (on ? ' on' : ''), toggle: () => BAK.tick(C, x.name), sub: at ? 'As saved ' + bakDay(C, at) + ', ' + bakTime(at) : '',
    off: !!s.busy, sumK: 'bakd-sum-' + x.name, wait: on && z.st === 'wait', err: z.why || '', hasErr: on && z.st === 'err', again: () => BAK.compare(C, x.name), ok: on && z.st === 'ok', sum: '', groups: [], hasMore: false, moreText: '', more: () => C.setState({ bak_more: Object.assign({}, C.state.bak_more, { [x.name]: true }) }) };
  if (!vm.ok) return vm;
  const bits = [df.was.length ? df.was.length + (df.was.length === 1 ? ' thing goes' : ' things go') + ' back to how ' + (df.was.length === 1 ? 'it was' : 'they were') : '', df.back.length ? df.back.length + (df.back.length === 1 ? ' comes back' : ' come back') : '', df.gone.length ? df.gone.length + (df.gone.length === 1 ? ' is removed' : ' are removed') : ''].filter(Boolean);
  vm.sum = df.n ? F.cap(F.list(bits)) + '.' : 'No difference you’d see on a page.';
  let left = more ? Infinity : BAK_LINES, hid = 0;
  const add = (k, title, l, fn) => { if (!l.length) return; const show = l.slice(0, left); left -= show.length; hid += l.length - show.length; if (show.length) vm.groups.push({ k: x.name + k, title: title, lines: show.map((y, i) => Object.assign({ k: x.name + k + i }, fn(y))) }); };
  add('-was', 'Goes back to how it was', df.was, bakWas);
  add('-back', 'Comes back', df.back, bakItem);
  add('-gone', 'Is removed, as it was added since then', df.gone, bakItem);
  vm.hasMore = hid > 0;
  vm.moreText = 'Show ' + hid + ' more';
  return vm;
}
/* 'Key result KR2, “Validate the protocol”', and what it is in */
const BAK_LOCKS = { locked: ['The lock on its plan', 'The locks on # plans'], unlocked: ['The unlocking of its plan', 'The unlocking of # plans'], deleted: ['The record of its deletion', 'The records of # deletions'] };
function bakItem(y) {
  const lock = y.list === 'planLockLog' && (BAK_LOCKS[y.name] || BAK_LOCKS.locked);
  if (lock) return { text: lock[y.n === 1 ? 0 : 1].replace('#', y.n), sub: y.of ? 'Objective “' + bakClip(y.of) + '”' : '', hasSub: !!y.of };
  const own = y.name && y.name !== y.tag ? '“' + bakClip(y.name) + '”' : '';
  const text = y.list === 'kpiUpdates' ? (y.n === 1 ? 'A reading' : y.n + ' readings') + ' of ' + (own || 'a target') : y.list === 'etbTrees' ? 'Its logic trees, with ' + F.plural(y.n, 'experiment') : y.list === 'planVersions' ? F.plural(y.n, 'version') + ' in its plan history' : F.cap(y.one) + (y.tag ? ' ' + y.tag : '') + (own ? (y.tag ? ', ' : ' ') + own : '');
  return { text: text, sub: y.of ? (y.list === 'kpiUpdates' ? 'On' : /^(etbTrees|planVersions)$/.test(y.list) ? 'Objective' : 'In') + ' “' + bakClip(y.of) + '”' : '', hasSub: !!y.of };
}
function bakWas(y) {
  const own = y.name && y.name !== y.tag ? '“' + bakClip(y.name) + '”' : '';
  /* a part of something with a tag, by both (PO-1038, line “Tera 25-30-R5”); one change to it, by its tag alone */
  const head = y.tag && y.where.indexOf(y.tag + ', ') === 0 ? y.where : y.tag && y.parts.length === 1 ? y.tag : [y.tag, own].filter(Boolean).join(', ') || y.where;
  const part = (p) => (!p.label ? 'other details' : p.from == null || p.to == null || (!p.from && !p.to) ? p.label : p.label + (p.from ? ' from ' + p.from : ' from nothing') + ' to ' + (p.to || 'nothing'));
  return { text: head + ': ' + y.parts.map(part).join('; '), sub: y.of ? 'In “' + bakClip(y.of) + '”' : '', hasSub: !!y.of };
}
function bakClip(t) { t = String(t || ''); return t.length > 70 ? t.slice(0, 69).replace(/\s+\S*$/, '') + '…' : t; }

MODS.bak = {
  state(C) {
    if (!LIVE) { C._bak = C._bakSim = null; BAK.sim.of(C); }     // the sample's nights are the documents as it opened (and as Start over leaves it)
    return { bak_tick: {}, bak_sure: false, bak_more: {}, bak_all: false, bak_hid: '', bak_sizes: false };
  },
  wide: ['bak.list', 'bak.copy'],
  vm(C) {
    const k = (C.sheet() || {}).kind;
    return { settings: bakSettingsVM(C), room: bakRoomVM(C), warn: bakWarnVM(C), list: k === 'bak.list' && BAK.may(C) ? bakListVM(C) : null, copy: k === 'bak.copy' && BAK.may(C) ? bakCopyVM(C) : null };
  }
};

/* ------------------------------------------------------------ the canvas's broker */
/* The sample's own nights: every document as the page opened, with what changed in it since a few nights ago. Answers at
   once, as a promise would. C._bakSim.off and .fail: what the tests make it say */
BAK.sim = {
  yes(v) { return { then(ok) { ok(v); } }; },
  no(status, data) { return { then(ok, no) { no({ status: status, data: data }); } }; },
  of(C) {
    if (C._bakSim) return C._bakSim;
    const D = C.D, day = C.today(), docs = Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec), base = {}, S = C._bakSim = { base: base, copies: [], off: '', fail: '' };
    Object.keys(docs).forEach((n) => { if (docs[n]) base[n] = JSON.stringify(docs[n]); });
    const EL = 'EXEC-DIV-EL', at = (n) => (F.msOfDay(day - n) + (9 * 60 + 4) * 60000) / 1000;
    /* how each document differed before a night so many nights ago */
    S.was = {
      portfolio: [[2, (P) => { const m = (P.milestones || [])[0]; if (m) m.plannedDate -= 7; P.objectives = P.objectives.filter((o) => o.id !== 'OBJ-BD-2027Q1-01'); }],
        [5, (P) => { const i = (P.initiatives || [])[0]; if (i) P.initiatives.push(Object.assign(K.clone(i), { id: 'INIT-OLD-1', name: 'Second-source ionomer', order: 99 })); }]],
      [EL]: [[1, (d) => { const k = d.keyResults.find((r) => r.trackingType === 'percentage'); if (k) k.progress = Math.max(0, (k.progress || 0) - 13); const b = (d.boards || [])[0], t = b && b.tiles[0]; if (t) t.col = b.columns[0].id; }],
        [3, (d) => { d.risks = (d.risks || []).slice(1); const g = (d.stageGates || [])[0]; if (g) d.stageGates.push(Object.assign(K.clone(g), { id: 'SG-OLD-1', name: 'Vendor audit', actualDate: null, order: 99 })); }]],
      orders: [[1, (o) => { const k = Object.keys(o.orders || {}).sort(), l = k[k.length - 1]; if (l) delete o.orders[l]; }]]
    };
    for (let n = 0; n < 30; n++) S.copies.push({ id: F.iso(day - n), kind: 'night', at: at(n), n: n });
    [43, 74, 104].forEach((n) => { const d = F.dateOf(day - n), first = day - n - d.getUTCDate() + 1; S.copies.push({ id: F.iso(first), kind: 'night', at: at(day - first), n: day - first }); });
    return S;
  },
  names(S) { return Object.keys(S.base); },
  version(S, n, name) { return 60 - (S.was[name] || []).filter((x) => n >= x[0]).length; },
  doc(S, c, name) {
    if (c.docs) return JSON.parse(c.docs[name]);
    const d = JSON.parse(S.base[name]);
    (S.was[name] || []).forEach((x) => { if (c.n >= x[0]) x[1](d); });
    return d;
  },
  /* the sample's own documents, as large as they are; C._bakSim.room: what the tests make of them */
  room(C) {
    const S = BAK.sim.of(C);
    return Object.assign({ ok: true, limit: 1000000, near: 700000, packAt: 700000, docs: BAK.sim.names(S).map((n) => { const b = JSON.stringify(BAK.sim.live(C, n) || null).length; return { name: n, bytes: b, plain: b, refused: null }; }) }, S.room);
  },
  live(C, name) { const D = C.D; return name === 'portfolio' ? D.portfolio : name === 'orders' ? D.orders : /^SPEC-/.test(name) ? D.spec[name] : D.docs[name]; },
  etag(C, name) { return 'e' + JSON.stringify(BAK.sim.live(C, name) || null).length + '-' + (C.D.version || 0); },
  now(C, name) { return BAK.sim.yes({ doc: BAK.sim.live(C, name), etag: BAK.sim.etag(C, name) }); },
  entry(S, c) { const docs = {}; BAK.sim.names(S).forEach((n) => { docs[n] = c.v ? c.v[n] : BAK.sim.version(S, c.n, n); }); return { id: c.id, kind: c.kind, at: c.at, by: c.by || '', about: c.about || null, size: 120000, missing: [], docs: docs }; },
  list(C) {
    const S = BAK.sim.of(C), now = C.now() / 1000, night = F.iso(C.today()), kept = S.copies.some((c) => c.id === night) && !S.fail;
    return { on: true, volume: S.off !== 'volume', night: { id: night, kept: kept }, next: (F.msOfDay(C.today() + 1) + 9 * 3600000) / 1000, keep: { days: 30, months: 12 },
      failed: S.fail ? { tries: 3, why: S.fail, at: now - 600, again: now + 2400 } : null, copies: S.copies.filter((c) => !S.fail || c.id !== night).slice().sort((a, b) => b.at - a.at).map((c) => BAK.sim.entry(S, c)) };
  },
  keep(C, kind, by, about) {
    const S = BAK.sim.of(C), c = { id: F.iso(C.today()) + '-' + String(100000 + S.copies.length) + '-' + kind, kind: kind, at: C.now() / 1000 + S.copies.length / 1000, by: by, about: about, docs: {}, v: {} };
    BAK.sim.names(S).forEach((n) => { c.docs[n] = JSON.stringify(BAK.sim.live(C, n)); c.v[n] = c.docs[n] === S.base[n] ? 60 : 'v' + S.copies.length; });
    S.copies.push(c);
    return c.id;
  },
  answer(C, method, path, body, file) {
    const S = BAK.sim.of(C), p = path.split('/').filter(Boolean).map(decodeURIComponent), c = S.copies.find((x) => x.id === p[0]);
    if (S.off === 'off') return BAK.sim.no(503, { reason: 'off', message: 'Backups are off: this broker has no volume to keep them on.' });
    if (!p.length && method === 'GET') return BAK.sim.yes(BAK.sim.list(C));
    if (!p.length) {
      const last = S.copies.slice().sort((a, b) => b.at - a.at)[0];
      if (BAK.sim.names(S).every((n) => JSON.stringify(BAK.sim.live(C, n)) === JSON.stringify(BAK.sim.doc(S, last, n)))) return BAK.sim.yes({ ok: true, id: last.id, same: true });
      return BAK.sim.yes({ ok: true, id: BAK.sim.keep(C, 'asked', body.by), same: false });
    }
    if (!c) return BAK.sim.no(404, { reason: 'missing', message: 'That backup isn’t there any more.' });
    if (file) return BAK.sim.no(501, { reason: 'canvas', message: 'On the live page this downloads the backup, as a .zip file.' });
    if (method === 'GET' && p[1] === 'doc') return BAK.sim.yes({ ok: true, name: p[2], doc: BAK.sim.doc(S, c, p[2]) });
    if (method === 'GET') return BAK.sim.yes({ ok: true, id: c.id, kind: c.kind, at: c.at, by: c.by || '', about: c.about || null, missing: [], since: [],
      docs: BAK.sim.names(S).map((n) => ({ name: n, updatedAt: c.at - 9 * 3600, same: MERGE.same(BAK.sim.live(C, n), BAK.sim.doc(S, c, n)) })) });
    const names = body.docs.map((x) => x.name), moved = body.docs.filter((x) => x.etag !== BAK.sim.etag(C, x.name)).map((x) => x.name);
    if (moved.length) return BAK.sim.no(412, { reason: 'changed', message: 'Someone saved it while you were looking.', docs: moved });
    const then = names.map((n) => BAK.sim.doc(S, c, n));
    BAK.sim.keep(C, 'before', body.by, { copy: c.id, docs: names });
    C.mutate((D) => { names.forEach((n, i) => { if (n === 'portfolio') D.portfolio = then[i]; else if (n === 'orders') D.orders = then[i]; else if (/^SPEC-/.test(n)) D.spec[n] = then[i]; else D.docs[n] = then[i]; }); }, { quiet: true });
    return BAK.sim.yes({ ok: true, docs: {}, before: '' });
  }
};

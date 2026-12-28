/* Kit behaviour shared by every board: autosave timing, sheet dismissal, dialogs, toasts, read-only guard. */
const { Sim, done } = require('./dc');
const file = process.argv[2] || 'out/Main.dc.html';
const s = new Sim(file);
if (s.c.APP !== 'plan') s.step('autosave: 700 ms after the last change, never later than 2.5 s after the first (Planning saves every edit on its own model)', () => {
  for (let i = 0; i < 7; i++) { s.c.mutate((D) => { D.version++; }); if (i < 6) s.advance(400); }
  s.eq('still saving while edits keep coming', s.c.state.save.state, 'saving');
  s.advance(100);
  s.eq('saved at the 2.5 s cap', s.c.state.save.state, 'saved');
  s.c.mutate(() => {});
  s.advance(699); s.eq('not before 700 ms', s.c.state.save.state, 'saving');
  s.advance(1); s.eq('700 ms after the last change', s.c.state.save.state, 'saved');
});
s.step('sheets: dismissing asks only when the draft changed', () => {
  s.c.openSheet('test.one', {}, { a: '1' }); s.render();
  s.eq('clean sheet is not dirty', s.c.sheetDirty(s.c.sheet()), false);
  s.c.dismissSheet(); s.render();
  s.eq('clean sheet closes at once', s.c.state.sheets.length, 0);
  s.c.openSheet('test.one', {}, { a: '1' }); s.c.setDraft({ a: '2' }); s.render();
  s.eq('edited sheet is dirty', s.c.sheetDirty(s.c.sheet()), true);
  s.c.dismissAll(); s.render();
  s.expect('Discard your changes?', 'asks before discarding');
  s.click('Cancel', { within: 'Discard your changes?' });
  s.eq('cancel keeps the sheet', s.c.state.sheets.length, 1);
  s.c.dismissAll(); s.render(); s.click('Discard changes');
  s.eq('discard closes every sheet', s.c.state.sheets.length, 0);
  s.c.openSheet('test.one', { d0: JSON.stringify({ a: '2' }) }, { a: '1' }); s.c.setDraft({ a: '2' }); s.render();
  s.eq('a module baseline (data.d0) wins', s.c.sheetDirty(s.c.sheet()), false);
  s.c.closeAllSheets(); s.render();
  const ev = { key: 'Escape', defaultPrevented: true };
  s.c.openSheet('test.one', {}, {}); s.render();
  s.vals.ui.sheetKey(ev); s.render();
  s.eq('Escape already handled by a field leaves the sheet', s.c.state.sheets.length, 1);
  s.vals.ui.sheetKey({ key: 'Escape', preventDefault() {} }); s.render();
  s.eq('Escape closes a clean sheet', s.c.state.sheets.length, 0);
});
s.step('dialogs, toasts and the read-only guard', () => {
  let got = null;
  s.c.ask({ title: 'Name the tree', label: 'Name', value: '', ok: 'Create', onOk: (v) => (v.trim() ? (got = v, '') : 'Give it a name.') }); s.render();
  s.click('Create'); s.expect('Give it a name.', 'ask keeps the dialog open with the error');
  s.type('Name', 'Cell 7 outlier'); s.click('Create');
  s.eq('ask returns the value', got, 'Cell 7 outlier');
  s.eq('dialog closed', s.c.state.dlg, null);
  s.c.toast('Hello there.', 'ok'); s.render(); s.expect('Hello there.');
  s.advance(4300); s.expectNot('Hello there.', 'toasts hide on their own');
  s.c.setState({ ro: true }); s.render();
  const ok = s.c.mutate((D) => { D.version = -1; });
  s.render();
  s.eq('mutate refuses in read-only', [ok, s.c.D.version === -1], [false, false]);
  s.expect('Read-only view — editing is disabled.');
});
s.step('numbers: the kept formatters write what the browser’s own would', () => {
  const F = s.ns.F, digits = (x, a, b) => [F.digits(x, a, b), x.toLocaleString('en-US', { maximumFractionDigits: a, minimumFractionDigits: b || 0 })];
  let bad = '';
  /* in turn, so one kind can’t borrow another’s */
  [1234.5678, 0, -0.5, 0.005, 1e6, 999.995, 1 / 3, -1234567.891, 5].forEach((x) => [[0], [1], [2], [2, 2], [4], [3, 1], [1, 1], [0]].forEach((d) => { const [got, want] = digits(x, d[0], d[1]); if (got !== want && !bad) bad = x + ' to ' + d + ': ' + got + ', not ' + want; }));
  s.eq('every one', bad, '');
  s.eq('by hand', [F.digits(1234.5, 2), F.digits(1234.5, 2, 2), F.digits(0.125, 3), F.digits(2, 1, 1)], ['1,234.5', '1,234.50', '0.125', '2.0']);
});
s.clean('kit');
/* usage counts (kit/usage.js, November 30) live only: the sample boards count nothing */
s.step('usage: the canvas counts nothing', () => {
  s.c.openSheet('kit.probe', {}, {});
  s.render();
  s.c.closeAllSheets();
  s.render();
  s.eq('the counter stays off on a sample board, with nothing waiting', [s.ns.USAGE.peek().on, s.ns.USAGE.peek().n], [false, 0]);
});
s.step('a statistic is written to three decimals, or three figures when it is small, wherever it shows (December 27)', () => {
  const F = s.ns.F;
  s.eq('a statistic', [1.82449, 0.12345, 0.076877, -0.045678, 0.00012345, 0, 12345.6789].map(F.stat), [1.824, 0.123, 0.0769, -0.0457, 0.000123, 0, 12345.679]);
  s.eq('what is no number stays as it is', [null, '', 'n/a'].map(F.stat), [null, '', 'n/a']);
  s.eq('and as it is written', [0.0769, 0.00877, 0.000123, 5e-8, 1.8245].map((v) => F.n(v)), ['0.0769', '0.00877', '0.000123', '0', '1.825']);
  /* every page writes one with F.stat: nobody rounds it to three decimals again (the Gantt's percentages and an order's counts are no statistic) */
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), own = { 'kit/core.js': 1, 'mods/pgt/mod.js': 1, 'mods/ord/mod.js': 1 }, bad = [];
  const look = (p) => { const n = (fs.readFileSync(path.join(R, p), 'utf8').match(/\* 1000\) \/ 1000/g) || []).length; if (n > (own[p] || 0)) bad.push(p); };
  fs.readdirSync(path.join(R, 'kit')).filter((f) => /\.js$/.test(f)).forEach((f) => look('kit/' + f));
  ['mods', 'apps'].forEach((d) => fs.readdirSync(path.join(R, d)).forEach((m) => ['mod.js', 'shell.js'].forEach((f) => { if (fs.existsSync(path.join(R, d, m, f))) look(d + '/' + m + '/' + f); })));
  s.eq('and so does every module', bad, []);
});
s.step('a score’s whole number never rounds up into a better band or to 100; a model’s map (December 16)', () => {
  const F = s.ns.F;
  s.eq('band edges and met', [79.4, 79.8, 80, 64.6, 65, 99.6, 100, 0.6, null].map((v) => F.score(v)), ['79', '79', '80', '64', '65', '99', '100', '1', '—']);
  const mm = s.c.modelMap('DIV-EL'), keys = Object.keys(mm);
  s.eq('a model’s map: the portfolio, its Product spec document, Execution’s documents; no Sales', [keys.filter((k) => /^EXEC-/.test(k)).sort(), keys.some((k) => /^BIZ-/.test(k)), mm.DOC === ((s.c.D.spec || {})['SPEC-DIV-EL'] || mm.DOC)], [Object.keys(s.c.D.docs || {}).filter((k) => /^EXEC-/.test(k)).sort(), false, true]);
  s.eq('the same map while the data is unchanged', s.c.modelMap('DIV-EL') === mm, true);
});
/* the page behind an open panel, a message or a tip isn't drawn again (December 27, claude/efficiency-audit.md E-3): its
   <main data-keep="{{ui.page}}"> says when it has to be. dc.js compares every drawing the suites make with the one that
   would still stand; here, what counts as a change and what doesn't */
s.step('what draws the page again, and what leaves it', () => {
  s.c.setState({ ro: false }); s.render();
  const C = s.c, key = () => s.vals.ui.page, main = s.all((e) => e.tag === 'main');
  s.eq('one page, with its key', [main.length, main[0].attrs['data-keep']], [1, key()]);
  let k = key();
  const left = (label, fn) => { fn(); s.render(); s.eq('left: ' + label, key(), k); k = key(); };
  const drawn = (label, fn) => { fn(); s.render(); s.ok(key() !== k, 'drawn: ' + label); k = key(); };
  const data = { on: 'x' };
  drawn('a panel opens', () => C.openSheet('test.one', data, { a: '1' }));
  left('something is typed in it', () => C.setDraft({ a: '2' }));
  left('it says what is wrong', () => C.sheetErr('No.'));
  left('a message', () => C.toast('Hello.', 'ok'));
  left('and it goes', () => s.advance(4300));
  left('a question', () => C.confirm({ title: 'Sure?', body: '', ok: 'Yes', onOk: () => {} }));
  left('answered', () => C.setState({ dlg: null }));
  left('a tip', () => C.setState({ help_tip: { key: 'ui.close' } }));
  left('gone', () => C.setState({ help_tip: null }));
  left('the words by Save', () => C.setState({ save: Object.assign({}, C.state.save, { state: 'saving' }) }));
  drawn('another panel over it', () => C.pushSheet('test.two', {}, {}));
  drawn('and closed', () => C.closeSheet());
  drawn('another panel on the same thing', () => C.setState({ sheets: C.state.sheets.map((x) => Object.assign({}, x, { kind: 'test.three' })) }));
  drawn('the same panel on something else', () => C.setState({ sheets: C.state.sheets.map((x) => Object.assign({}, x, { data: { on: 'y' } })) }));
  drawn('closed', () => C.closeAllSheets());
  drawn('a menu', () => C.setState({ menu: 'x' }));
  drawn('a question that closes it', () => C.ask({ title: 'Name', onOk: () => {} }));
  s.eq('it is closed', [C.state.menu, C.state.dlg.kind], ['', 'ask']);
  left('answered', () => C.setState({ dlg: null }));
  drawn('a message and a menu in one', () => C.setState({ menu: 'y', toasts: [] }));
  drawn('a state nobody named', () => C.setState({ zz_new: 1 }));
  drawn('a change worked out from the state', () => C.setState((st) => ({ toasts: st.toasts })));
  drawn('nothing in particular: a drawing asked for', () => C.setState({}));
  drawn('bump()', () => C.bump());
  drawn('a change in the data', () => C.mutate((D) => { D.version++; }));
  drawn('data changed by something that then only says so by Save', () => { C.D.version++; C.setState({ save: Object.assign({}, C.state.save) }); });
  drawn('the next minute', () => s.advance(60000));
  left('and not every second', () => s.advance(0));
  s.advance(5000); s.render();
});
done();

/* A narrow window, a tablet or a phone (December 22; claude/quarter-close-small-screens.md: S-1 A, S-2 A, S-3 A), on every
   sample board, by its own controls:
     node test/sc_menu.js out/Main.dc.html        and Sales-A, Plan-A, Mine-A, Orders-A, Spec-A, Usage-A
   1. The sidebar over the page: Menu opens it; its own button, the page behind it, Escape and picking something in it close
      it, and changing a filter in it doesn't.
   2. A phone's search row, where the page has a search. 3. Planning's two folds. 4. Every table scrolls in a box of its own.
   5. A row called "top" no longer takes the top bar's look.
   How it looks at each width is test/browser_small.js. */
const fs = require('fs'), path = require('path');
const { Sim, done, textOf } = require('./dc');
const file = process.argv[2] || 'out/Main.dc.html';
let s = new Sim(file);
const APP = s.c.APP, sheet = () => s.c.sheet();
const K = (k) => (e) => e.attrs['data-k'] === k, cls = (e) => ' ' + (e.attrs.class || '') + ' ';
const root = () => s.els.find((e) => /^ cw /.test(cls(e))), aside = () => s.els.find((e) => e.tag === 'aside'), on = () => / side-on /.test(cls(root()));
/* the page's own closest(), for the four things the sidebar listens for */
const IN = [(e) => e.tag === 'a' && / nav /.test(cls(e)), (e) => e.tag === 'button' && / nav /.test(cls(e)), (e) => e.tag === 'button' && / obj /.test(cls(e)), (e) => e.attrs['data-side-close'] != null];
const closest = (el) => () => { let p = el; while (p) { if (IN.some((f) => f(p))) return p; p = p.parent; } return null; };
const inside = (e) => { let p = e.parent; while (p) { if (p.tag === 'aside') return true; p = p.parent; } return false; };
const bubble = (el) => s.fire(aside(), 'onClick', { target: { value: '', checked: false, dataset: {}, closest: closest(el) } });

s.step('Menu slides the sidebar over the page, and says whether it is open', () => {
  const b = () => s.all(K('menu'))[0];
  s.ok(!!b(), 'a Menu button');
  s.eq('it names what it opens', [b().attrs['aria-label'], b().attrs['aria-controls'], aside().attrs.id, b().attrs['aria-expanded']], ['Menu', 'side', 'side', 'false']);
  s.eq('closed at first, with nothing over the page', [on(), s.all('Close menu').length], [false, 0]);
  s.click(K('menu')); s.eq('open', [on(), b().attrs['aria-expanded'], s.all((e) => / side-scrim /.test(cls(e))).length], [true, 'true', 1]);
  s.click('Close sidebar'); s.eq('its own button closes it', on(), false);
  s.click(K('menu')); s.click((e) => / side-scrim /.test(cls(e))); s.eq('so does the page behind it', on(), false);
  s.click(K('menu')); s.fire(aside(), 'onKeyDown', { key: 'a' }); s.eq('a letter doesn’t', on(), true);
  s.fire(aside(), 'onKeyDown', { key: 'Escape' }); s.eq('Escape does', on(), false);
  s.click(K('menu')); s.click(K('menu')); s.eq('and Menu again', on(), false);
  s.clean('open and closed');
});
s.step('picking something in it closes it; changing a filter in it doesn’t', () => {
  const picks = s.els.filter((e) => inside(e) && (IN.some((f) => f(e))));
  s.ok(picks.length > 2, 'pages, objectives and settings to pick: ' + picks.length);
  s.click(K('menu')); bubble(aside()); s.eq('a press on the sidebar itself: still open', on(), true);
  const filt = s.els.find((e) => inside(e) && e.tag === 'select'); if (filt) { bubble(filt); s.eq('a filter: still open', on(), true); }
  picks.forEach((e, i) => { s.c.setState({ sideOn: true, sheets: [], menu: '' }); s.render(); const now = s.els.filter((x) => inside(x) && IN.some((f) => f(x)))[i]; if (!now) return; bubble(now); s.eq('closed by ' + (textOf(now).trim() || now.attrs['aria-label'] || '').slice(0, 30), on(), false); });
  /* Settings is at its foot on a phone, where the bar has no room for it */
  if (APP === 'usage' || APP === 'orders') s.ok(s.has('Settings', { tag: 'button' }), 'Settings is one of its pages');
  else {
    const st = s.els.find((e) => inside(e) && / side-set /.test(cls(e)) && e.on.onClick);
    s.ok(!!st && st.attrs['data-side-close'] != null, 'Settings at its foot'); s.fire(st, 'onClick'); s.ok(!!sheet(), 'it opens');
  }
  s.c.closeAllSheets(); s.render(); s.clean('picked');
});
s.step('the bar: the page’s name, its save state and Settings, each once for a wide window and once for a small one', () => {
  const t = s.els.find((e) => / top-t /.test(cls(e))); s.ok(!!t && textOf(t).trim().length > 2, 'its name: ' + (t && textOf(t).trim()));
  s.ok(s.els.some((e) => e.tag === 'header' && / top /.test(cls(e))), 'the bar');
});
if (s.all((e) => / find-btn /.test(cls(e))).length) s.step('a phone’s search: a button in the bar opens the row under it', () => {
  const b = () => s.all((e) => / find-btn /.test(cls(e)))[0], open = () => / find-on /.test(cls(root()));
  s.eq('closed', [open(), b().attrs['aria-expanded']], [false, 'false']);
  s.fire(b(), 'onClick'); s.eq('open', [open(), b().attrs['aria-expanded']], [true, 'true']);
  s.ok(s.els.some((e) => e.tag === 'input' && !inside(e) && / search /.test(cls(e.parent))), 'the search itself');
  s.fire(b(), 'onClick'); s.eq('closed again', open(), false);
  s.clean('search row');
}); else s.ok(['plan', 'mine', 'spec', 'usage'].indexOf(APP) >= 0, 'no search in this page’s bar');

if (APP === 'plan') s.step('Planning on a phone: the filters and the Gantt’s tools fold behind two buttons (S-2 A)', () => {
  const go = (v) => s.click(v, { within: 'Views' }), F1 = 'key:plan.foldFilters', F2 = 'key:plan.foldTools', tools = () => s.els.find((e) => / pgt-tools /.test(cls(e))), fb = () => s.els.find((e) => / pl-fb /.test(cls(e)) || / pl-filters /.test(cls(e)));
  go('Gantt'); s.eq('both, closed', [s.all(F1).map((e) => e.attrs['aria-expanded']), s.all(F2).map((e) => e.attrs['aria-expanded']), / open /.test(cls(tools()))], [['false'], ['false'], false]);
  s.click(F2); s.eq('Chart options: open', [s.all(F2)[0].attrs['aria-expanded'], / open /.test(cls(tools()))], ['true', true]);
  s.click(F2); s.eq('and closed', / open /.test(cls(tools())), false);
  s.click(F1); s.eq('Filters: open', s.all(F1)[0].attrs['aria-expanded'], 'true');
  const n0 = textOf(s.all(F1)[0]).replace(/\s+/g, ' ').trim(); s.type('Division', s.c.D.portfolio.divisions[0].id); const n1 = textOf(s.all(F1)[0]).replace(/\s+/g, ' ').trim();
  s.ok(n0 !== n1 && /1/.test(n1), 'it says how many are on: ' + n0 + ' / ' + n1);
  go('Structure'); s.eq('Structure: filters only', [s.all(F1).length, s.all(F2).length], [1, 0]);
  go('Overview'); s.eq('the Overview: neither', [s.all(F1).length, s.all(F2).length], [0, 0]);
  /* the Gantt opens at today, once each time its tab opens; without a page to scroll it does nothing */
  go('Gantt'); s.eq('asked for once', s.c._pgAt, 1); go('Structure'); s.eq('and again next time', s.c._pgAt, 0); s.flush(100); s.clean('folds');
});

s.step('every table has a box that scrolls, so a wide one never widens the page', () => {
  const dir = path.join(__dirname, '..'), bad = []; let n = 0;
  const app = JSON.parse(fs.readFileSync(path.join(dir, 'apps', APP, 'app.json'), 'utf8')), files = [path.join(dir, 'apps', APP === 'sales' ? 'exec' : APP, 'shell.html')];
  JSON.stringify(app).replace(/"([a-z]+)"/g, (m, x) => { const d = path.join(dir, 'mods', x); if (fs.existsSync(d) && fs.statSync(d).isDirectory()) fs.readdirSync(d).filter((f) => /\.html$/.test(f)).forEach((f) => { const p = path.join(d, f); if (files.indexOf(p) < 0) files.push(p); }); return m; });
  /* the boxes: every class whose rule scrolls sideways */
  const boxes = {}, cssOf = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') : '');
  [path.join(dir, 'kit', 'kit.css'), path.join(dir, 'apps', APP === 'sales' ? 'exec' : APP, 'shell.css')].concat(fs.readdirSync(path.join(dir, 'mods')).map((x) => path.join(dir, 'mods', x, 'mod.css'))).forEach((f) => cssOf(f).replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { if (/overflow(-x)?:\s*auto/.test(body)) sel.split(',').forEach((x) => { const c = /\.([\w-]+)\s*$/.exec(x.trim()); if (c) boxes[c[1]] = 1; }); return m; }));
  files.filter((f) => fs.existsSync(f)).forEach((f) => {
    const src = fs.readFileSync(f, 'utf8'), re = /<table\b[^>]*>/g; let m;
    while ((m = re.exec(src))) { n++; const w = /<(?:div|section)\b[^>]*class="([^"]*)"[^>]*>\s*(?:<sc-if\b[^>]*>\s*)*$/.exec(src.slice(Math.max(0, m.index - 260), m.index)); if (!w || !(/\{\{etb\.exp\.tboxCls\}\}/.test(w[1]) || w[1].split(/\s+/).some((c) => boxes[c]))) bad.push(path.basename(path.dirname(f)) + '/' + path.basename(f) + ': ' + m[0].slice(0, 80)); }
  });
  s.eq('tables in no box (of ' + n + ')', bad, []);
});
s.step('a row called “top” no longer takes the bar’s gray (S-3 A)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'kit', 'kit.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bare = (css.match(/[^{}]+(?=\{)/g) || []).map((x) => x.trim()).filter((x) => x.split(',').some((y) => /(^|\s)\.top(\s|$|:|>)/.test(y.trim())));
  s.eq('no rule for every .top', bare, []);
  s.ok(/:where\(header\)\.top/.test(css) && /\.row\.top\s*\{/.test(css), 'the bar and a row each have their own');
});
done();

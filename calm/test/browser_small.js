/* The deployed (standalone) calm pages in a narrow window, on a tablet and on a phone (December 22;
   claude/quarter-close-small-screens.md: S-1 A, S-2 A), in headless Chromium. What a page does with its own controls is
   test/sc_menu.js; this is what it looks like: nothing runs past the screen, whatever is folded open.

     python3 standalone.py && node test/browser_small.js [390,700,820] [page-substring]
*/
const { serve, ok, eq, done, chromium, page, shot } = require('./browser_lib');
const WIDTHS = (process.argv[2] || '390,700,820').split(',').map(Number), ONLY = process.argv[3] || '';
const APPS = {
  'calm-execution.html': '.tabs[aria-label="Objective sections"] .tab', 'calm-sales.html': '.tabs[aria-label="Objective sections"] .tab',
  'calm-planning.html': 'nav[aria-label="Views"] button', 'calm-my-projects.html': '', 'calm-orders.html': 'nav[aria-label="Orders pages"] button.nav',
  'calm-product-spec.html': 'nav[aria-label="Products"] button', 'calm-usage.html': 'nav[aria-label="Usage pages"] button, nav[aria-label="Settings"] button'
};
/* how far past the screen the page runs, and what sticks out of it */
const wide = (p) => p.evaluate(() => {
  const vw = document.documentElement.clientWidth, over = document.documentElement.scrollWidth - vw, out = [];
  if (over > 0) document.querySelectorAll('.main *, .sheet *').forEach((x) => {
    const r = x.getBoundingClientRect(); if (!r.width || r.right <= vw + 1) return;
    for (let q = x.parentElement; q && q !== document.body; q = q.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(q).overflowX)) return;
    out.push([Math.round(r.right - vw), x.tagName.toLowerCase() + '.' + String(x.className.baseVal != null ? x.className.baseVal : x.className).split(' ').slice(0, 2).join('.'), (x.textContent || '').trim().slice(0, 24)]);
  });
  return over > 0 ? [over].concat(out.sort((a, b) => b[0] - a[0]).slice(0, 3)) : [];
});
/* what a control's box is worth to a finger or a pointer: on screen, and not covered */
const shows = (p, q) => p.evaluate((q) => { const x = document.querySelector(q); if (!x) return false; const r = x.getBoundingClientRect(), cs = getComputedStyle(x); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && r.right > 0 && r.left < innerWidth; }, q);

(async () => {
  const { srv, base } = await serve();
  const browser = await chromium.launch();
  try {
    for (const f of Object.keys(APPS)) {
      if (ONLY && f.indexOf(ONLY) < 0) continue;
      for (const w of WIDTHS.concat([1440])) {
        const small = w <= 900, phone = w <= 640, at = f.replace(/^calm-|\.html$/g, '') + ' at ' + w;
        const r = await page(browser, base, f, { viewport: { width: w, height: phone ? 844 : 1000 } });
        const p = r.p; await p.waitForTimeout(500);
        /* the sidebar: beside the page in a wide window, over it in a small one */
        eq(at + ': Menu, and the sidebar beside the page', [await shows(p, '[data-k="menu"]'), await shows(p, 'aside.side')], small ? [true, false] : [false, true]);
        if (small) {
          await p.click('[data-k="menu"]'); await p.waitForTimeout(320);
          eq(at + ': Menu opens it over the page', [await shows(p, 'aside.side'), await p.evaluate(() => document.activeElement && document.activeElement.className.indexOf('side-x') >= 0)], [true, true]);
          eq(at + ': the page keeps its width under it', await wide(p), []);
          if (w === WIDTHS[0]) await shot(p, 'small-' + f.replace('.html', '') + '-menu');
          await p.keyboard.press('Escape'); await p.waitForTimeout(320);
          eq(at + ': Escape closes it, and Menu has the focus', [await shows(p, 'aside.side'), await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-k'))], [false, 'menu']);
          /* the bar stays, on one line */
          const bar = await p.evaluate(() => { const h = document.querySelector('header.top').getBoundingClientRect(); return [h.width <= innerWidth, h.height]; });
          const rows = phone && /usage/.test(f) ? 2 : 1;   // Usage's Overview keeps its period on a second line
          ok(bar[0] && bar[1] <= (rows === 2 ? 106 : 72), at + ': the bar is on ' + (rows === 2 ? 'two lines' : 'one line') + ' (' + Math.round(bar[1]) + ' px)');
        }
        const n = APPS[f] ? await p.evaluate((q) => document.querySelectorAll(q).length, APPS[f]) : 1;
        ok(n > 0, at + ': its pages');
        for (let i = 0; i < n; i++) {
          let name = 'page';
          if (APPS[f]) { name = await p.evaluate(([q, i]) => { const x = document.querySelectorAll(q)[i]; if (!x) return '?'; x.click(); return (x.getAttribute('aria-label') || x.textContent).trim().slice(0, 30); }, [APPS[f], i]); await p.waitForTimeout(260); }
          eq(at + ', ' + name + ': fits', await wide(p), []);
          /* everything that folds, opened: key results, workstreams, rows with more under them */
          const opened = await p.evaluate(async () => {
            let n = 0;
            for (let k = 0; k < 40; k++) {
              const x = Array.from(document.querySelectorAll('.main [aria-expanded="false"]')).find((e) => !e.closest('header') && !e.getAttribute('aria-haspopup') && !e.dataset.seen && e.getBoundingClientRect().width > 0);
              if (!x) break; x.dataset.seen = '1'; x.click(); n++; await new Promise((r) => setTimeout(r, 25));
            }
            return n;
          });
          await p.waitForTimeout(160);
          if (opened) eq(at + ', ' + name + ': fits with ' + opened + ' opened', await wide(p), []);
          if (w === WIDTHS[0]) await shot(p, 'small-' + f.replace('.html', '') + '-' + i);
          await p.keyboard.press('Escape');
        }
        eq(at + ': no errors', r.errors, []);
        await r.ctx.close();
      }
    }
    /* the Gantt on a phone opens at today, its names beside the bars */
    if (!ONLY || 'calm-planning.html'.indexOf(ONLY) >= 0) {
      const r = await page(browser, base, 'calm-planning.html', { viewport: { width: 390, height: 844 } }), p = r.p;
      await p.evaluate((q) => { const x = Array.from(document.querySelectorAll(q)).find((e) => /Gantt/.test(e.textContent)); x.click(); }, APPS['calm-planning.html']);
      await p.waitForTimeout(500);
      const g = await p.evaluate(() => { const b = document.querySelector('.pgt-scroll').getBoundingClientRect(), t = document.querySelector('.pgt-today').getBoundingClientRect(), l = document.querySelector('.pgt-lab').getBoundingClientRect(); return { today: t.left > l.right && t.left < b.right, lab: l.width, left: Math.round(l.left - b.left) }; });
      ok(g.today, 'the Gantt opens with today in view'); ok(g.lab <= 200 && g.left <= 1, 'its names take ' + Math.round(g.lab) + ' px and stay at the left');
      ok(await shows(p, '[data-help="plan.foldTools"]') && !(await shows(p, '.pgt-tools')), 'its tools wait behind Chart options');
      await p.click('[data-help="plan.foldTools"]'); await p.waitForTimeout(120); ok(await shows(p, '.pgt-tools'), 'and open there'); eq('fits', await wide(p), []);
      await r.ctx.close();
    }
    /* on a phone, Orders' tiles say their whole amounts */
    if (!ONLY || 'calm-orders.html'.indexOf(ONLY) >= 0) {
      const r = await page(browser, base, 'calm-orders.html', { viewport: { width: 390, height: 844 } }), p = r.p; await p.waitForTimeout(500);
      eq('Orders’ tiles at 390: none cut short', await p.evaluate(() => Array.from(document.querySelectorAll('.oa-tile .v')).filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent.trim())), []);
      await r.ctx.close();
    }
    /* between a tablet and a wide window, Orders' By product type loses no column: its long head gives way, then it scrolls */
    if (!ONLY || 'calm-orders.html'.indexOf(ONLY) >= 0) {
      for (const w of [960, 1200]) {
        const r = await page(browser, base, 'calm-orders.html', { viewport: { width: w, height: 900 } }), p = r.p; await p.waitForTimeout(500);
        const t = await p.evaluate(() => { const t = document.querySelector('.oa-tt'), b = t.parentElement; return { cut: Math.round(t.getBoundingClientRect().right - b.getBoundingClientRect().right), scrolls: /auto|scroll/.test(getComputedStyle(b).overflowX) }; });
        ok(w === 1200 ? t.cut <= 0 : t.scrolls, 'By product type at ' + w + ': every column in reach ' + JSON.stringify(t));
        await r.ctx.close();
      }
    }
  } catch (e) {
    ok(false, 'crashed: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e));
  } finally {
    await browser.close(); srv.close();
    done();
  }
})();

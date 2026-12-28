/* The pages' own framework (standalone/runtime.js; December 27, claude/efficiency-audit.md E-3), headless: what a template
   says is what reaches React.
     node test/runtime.js out/Main.dc.html
   1. Expressions: every form a {{ }} may take, and every one the board's template has, read by the framework and by
      test/dc.js, which reads them its own way: the same answers.
   2. Templates, a few lines each: spaces, attributes, loops, conditions, what is made once and what is kept.
   3. The board: its template with its own view model through both, on the first view and after each of a walk of random
      presses: the same elements, attributes, words and handlers.
   React is stood in for by objects that hold what it was handed, and the browser's HTML parser by the small one below;
   the pages in a real browser are test/browser_small.js, test/browser_walk.js and test/live/e2e.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { Sim, done, evalExpr } = require('./dc');
const file = process.argv[2] || 'out/Main.dc.html';
const s = new Sim(file);

/* ---------------------------------------------------------------- what stands in for the browser and React */
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/, SVG = 'http://www.w3.org/2000/svg', HTML = 'http://www.w3.org/1999/xhtml';
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const plain = (t) => t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, n) => (n[0] === '#' ? String.fromCodePoint(/^#x/i.test(n) ? parseInt(n.slice(2), 16) : Number(n.slice(1))) : ENT[n] || m));
function parseHTML(src) {
  const top = { nodeType: 11, localName: '', namespaceURI: HTML, kids: [] }, stack = [top];
  const put = (n) => { const p = stack[stack.length - 1]; n.parentNode = p; if (p.kids.length) p.kids[p.kids.length - 1].nextSibling = n; n.nextSibling = null; p.kids.push(n); };
  const re = /<!--[\s\S]*?-->|<\/([^\s>]+)\s*>|<([a-zA-Z][^\s/>]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+|</g;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].slice(0, 4) === '<!--') { put({ nodeType: 8, nodeValue: m[0] }); continue; }
    if (m[1]) { const n = stack.pop(); if (n.localName !== m[1].toLowerCase() && n.localName !== m[1]) throw new Error('closes ' + m[1] + ' in ' + n.localName); continue; }
    if (!m[2]) { put({ nodeType: 3, nodeValue: plain(m[0]) }); continue; }
    const name = m[2].toLowerCase(), up = stack[stack.length - 1], el = { nodeType: 1, localName: name, namespaceURI: name === 'svg' || up.namespaceURI === SVG ? SVG : HTML, kids: [], attributes: [] };
    m[3].replace(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (x, k, a, b, c) => { el.attributes.push({ name: k.toLowerCase(), value: plain(a != null ? a : b != null ? b : c != null ? c : '') }); return ''; });
    el.getAttribute = (k) => { const a = el.attributes.find((q) => q.name === k); return a ? a.value : null; };
    put(el);
    if (!(m[4] && el.namespaceURI === SVG) && !VOID.test(name)) stack.push(el);
  }
  const link = (n) => { Object.defineProperty(n, 'firstChild', { get: () => { reads++; return n.kids[0] || null; } }); n.kids.forEach((k) => { if (k.nodeType === 1) link(k); }); };
  link(top);
  return top;
}
let made = 0, reads = 0;
const FRAG = { fragment: true };
const React = {
  Fragment: FRAG, Component: class { constructor(p) { this.props = p; } setState() {} forceUpdate() {} },
  createElement: (type, props, ...kids) => { made++; const p = Object.assign({}, props); const key = p.key; delete p.key; return { el: true, type, key, props: p, kids }; },
  isValidElement: (x) => !!x && x.el === true
};
const warned = [];
const win = { React, ReactDOM: { createRoot: () => ({ render() {} }) }, console: { warn: (t) => warned.push(t), error: (t) => warned.push('error: ' + t) } };
win.window = win;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'standalone', 'runtime.js'), 'utf8'), Object.assign(win, {
  document: { createElement: () => ({ set innerHTML(t) { this.content = parseHTML(t); } }) }, Map, Proxy, Reflect
}));
const RT = win.CalmRuntime;

/* what reached React, as a tree: { tag, attrs, on, parts: [text or element] } */
function tree(els) {
  const out = [], put = (x) => {
    if (x == null || typeof x === 'boolean') return;
    if (Array.isArray(x)) { x.forEach(put); return; }
    if (!React.isValidElement(x)) { const t = String(x), i = out.length - 1; if (typeof out[i] === 'string') out[i] += t; else out.push(t); return; }
    if (x.type === FRAG || (x.type === 'span' && x.props.className === 'sc-interp')) { x.kids.forEach(put); return; }
    const el = { tag: x.type, attrs: {}, on: {}, raw: x }, p = x.props;
    Object.keys(p).forEach((k) => { if (/^on[A-Z]/.test(k)) el.on[k] = p[k]; else el.attrs[k === 'className' ? 'class' : k === 'htmlFor' ? 'for' : k === 'defaultChecked' ? 'checked' : k.toLowerCase()] = p[k]; });
    el.parts = tree(x.kids);
    out.push(el);
  };
  put(els);
  return out;
}
const draw = (src, scope) => tree(RT.compile(src)(scope || {}));
/* one line for a small template's tree: <b class=x>text</b> */
const line = (parts) => parts.map((p) => (typeof p === 'string' ? p : '<' + [p.tag].concat(Object.keys(p.attrs).filter((k) => p.attrs[k] !== undefined).map((k) => k + '=' + (typeof p.attrs[k] === 'object' ? JSON.stringify(p.attrs[k]) : p.attrs[k]))).join(' ') + '>' + line(p.parts) + '</' + p.tag + '>')).join('');

/* ================================================================ 1. expressions */
const src = fs.readFileSync(file, 'utf8'), TPL = (() => { const x = src.slice(src.indexOf('<x-dc>') + 6, src.indexOf('</x-dc>')); return x.slice(x.indexOf('</helmet>') + 9).trim(); })();
s.step('expressions, by hand', () => {
  const sc = { a: { b: [10, { c: 'x' }], k: 'b', n: 0, t: true, e: '' }, i: 1, one: '1', f: null, $index: 3, 'x y': 4 };
  [['a.b.0', 10], ['a.b[i].c', 'x'], ['a[a.k][1].c', 'x'], [' a.n ', 0], ['!a.n', true], ['!!a.t', true], ['!a.t', false], ['a.missing', undefined], ['a.missing.more', undefined], ['f.x', undefined], ['f', null], ['nobody', undefined], ['nobody.x.y', undefined],
    ["a.k === 'b'", true], ['a.k !== "b"', false], ["a.b[1].c === 'x'", true], ['i === 1', true], ['i === one', false], ['i == one', true], ['i != one', false], ['i !== one', true], ['(a.t)', true], ['((i))', 1], ['(i) === (1)', true], ['!(i === 1)', false], ['!i === false', true],
    ['true', true], ['false', false], ['null', null], ['undefined', undefined], ['12', 12], ['-1.5', -1.5], ["'a.b'", 'a.b'], ['""', ''], ["'it is === so'", undefined], ['$index', 3], ['', undefined], ['a.', undefined], ['a..b', undefined], ['a[', undefined], ['a b', undefined], ['1a', undefined], ['a.b.length', 2]]
    .forEach(([e, want]) => { const got = RT.evalExpr(sc, e); if (e === "'it is === so'") { s.eq('an operator inside quotes is read as one, here as on the canvas', got, evalExpr(sc, e)); return; } s.eq('{{' + e + '}}', [typeof got, got === undefined ? 'undefined' : got], [typeof want, want === undefined ? 'undefined' : want]); });
  s.eq('no scope', [RT.evalExpr(null, 'a.b'), RT.evalExpr(undefined, 'a')], [undefined, undefined]);
  s.eq('each read again in another scope', [1, 2, 3].map((v) => RT.evalExpr({ a: { b: v } }, 'a.b')), [1, 2, 3]);
});
s.step('and every one this board has', () => {
  const all = new Set(); TPL.replace(/\{\{([\s\S]+?)\}\}/g, (m, e) => { all.add(e.trim()); return m; });
  s.ok(all.size > 300, all.size + ' of them');
  /* against the board's view model, and against made-up scopes: whatever a name holds, both read it the same */
  let bad = '', x = 11; const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const VALS = [null, undefined, 0, 1, '', 'x', 'info', true, false, [], ['a', 'b'], { a: 1 }];
  const fake = (depth) => new Proxy({}, { get: (t, k) => { if (typeof k !== 'string') return undefined; if (!(k in t)) t[k] = depth < 4 && rnd() < 0.7 ? fake(depth + 1) : VALS[Math.floor(rnd() * VALS.length)]; return t[k]; }, has: () => true });
  const scopes = [s.vals, fake(0), fake(1), fake(2), fake(3), {}];
  all.forEach((e) => scopes.forEach((sc, i) => { const a = RT.evalExpr(sc, e), b = evalExpr(sc, e); if (!Object.is(a, b) && !(typeof a === 'function' && String(a) === String(b)) && !bad) bad = e + ' in scope ' + i + ': ' + String(a) + ', not ' + String(b); }));
  s.eq('the same answers', bad, '');
});

/* ================================================================ 2. small templates */
s.step('words and spaces', () => {
  s.eq('lines and indentation between tags are left out', line(draw('\n<div>\n  <b>a</b>\n  <i>b</i>\n</div>\n')), '<div><b>a</b><i>b</i></div>');
  s.eq('a space on a line is kept', line(draw('<div><b>a</b> <i>b</i></div>')), '<div><b>a</b> <i>b</i></div>');
  s.eq('words keep all of theirs', line(draw('<div>\n  one\n  two <b>x</b>\n</div>')), '<div>\n  one\n  two <b>x</b></div>');
  s.eq('a space at the start of a condition stands before what it shows', [line(draw('<b>a</b>\n<sc-if value="{{on}}"> <i>b</i></sc-if>', { on: 1 })), line(draw('<b>a</b>\n<sc-if value="{{on}}"> <i>b</i></sc-if>', { on: 0 }))], ['<b>a</b> <i>b</i>', '<b>a</b>']);
  s.eq('a value in words', line(draw('<b>{{n}} of {{m}}</b>', { n: 0, m: 'three' })), '<b>0 of three</b>');
  s.eq('nothing for null, true and false', line(draw('<b>[{{a}}{{b}}{{c}}]</b>', { a: null, b: true, c: false })), '<b>[]</b>');
  s.eq('and for what isn’t there, with one warning', [line(draw('<b>[{{zz.top}}]</b>')), line(draw('<b>[{{zz.top}}]</b>')), warned.filter((w) => /zz\.top/.test(w)).length], ['<b>[]</b>', '<b>[]</b>', 1]);
  const said = (els) => els.kids.filter((x) => x !== '');
  s.eq('a value sits in its own span, as on the canvas; in a drawing it is plain text', [said(draw('<b>{{n}}</b>', { n: 5 })[0].raw.kids[0]).map((x) => [x.type, x.props.className, x.kids]), said(draw('<svg><text>{{n}}</text></svg>', { n: 5 })[0].parts[0].raw.kids[0])], [[['span', 'sc-interp', ['5']]], ['5']]);
  s.eq('a comment is nothing', line(draw('<b>a<!-- <i>no</i> -->b</b>')), '<b>ab</b>');
});
s.step('attributes', () => {
  const f = () => 1, one = (t, sc) => draw(t, sc)[0].raw.props;
  s.eq('a whole value keeps its type; a mixed one is words', [one('<b a="{{x}}" b="n {{x}}" c="{{y}}" d="[{{y}}]"></b>', { x: 3, y: null })], [{ a: 3, b: 'n 3', c: null, d: '[]' }]);
  s.ok(one('<button onClick="{{f}}"></button>', { f }).onClick === f, 'a handler is handed on as it is');
  s.eq('names as React has them', Object.keys(one('<label class="c" for="x" onclick="{{f}}" ondragstart="{{f}}" ondoubleclick="{{f}}" viewBox="0" autoFocus="" tabIndex="0" data-k="k" aria-label="l"></label>', { f })), ['className', 'htmlFor', 'onClick', 'onDragStart', 'onDoubleClick', 'viewBox', 'autoFocus', 'tabIndex', 'data-k', 'aria-label']);
  s.eq('a style, whole and mixed', [one('<b style="color:red; --a: 1px;margin-left:2px"></b>').style, one('<b style="width:{{w}}%"></b>', { w: 5 }).style, one('<b style="{{o}}"></b>', { o: { top: 1 } }).style], [{ color: 'red', '--a': '1px', marginLeft: '2px' }, { width: '5%' }, { top: 1 }]);
  s.ok(one('<b style="{{w}}"></b>', { w: 'width:7%' }).style === one('<i style="{{w}}"></i>', { w: 'width:7%' }).style, 'the same style is the same object');
  s.eq('written empty, true', [one('<input disabled="" required="" value="">'), one('<b title=""></b>')], [{ disabled: true, required: true, value: '' }, { title: '' }]);
  s.eq('a field without its value is empty, not uncontrolled', one('<input value="{{no}}" checked="{{no}}">'), { value: '', checked: false });
  s.eq('checked in words is where it starts', one('<input checked="">'), { defaultChecked: true });
  s.eq('an option shows its label; one with words keeps them', [line(draw('<select><option value="{{v}}" label="{{l}}"></option></select>', { v: 1, l: 'One' })), line(draw('<select><option label="x">y</option></select>'))], ['<select><option value=1 label=One>One</option></select>', '<select><option label=x>y</option></select>']);
  s.eq('a table’s parts stay where they are, loops and all', line(draw('<table><tbody><sc-for list="{{r}}" as="x"><tr><td>{{x}}</td></tr></sc-for></tbody></table>', { r: [1, 2] })), '<table><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table>');
});
s.step('loops and conditions', () => {
  const t = '<sc-for list="{{l}}" as="x"><b>{{$index}}{{x.n}}{{y}}</b><sc-for list="{{x.l}}" as="y"><i>{{x.n}}{{y}}{{$index}}</i></sc-for></sc-for><u>{{x}}{{$index}}</u>';
  s.eq('each its own names, over the ones around it', line(draw(t, { l: [{ n: 'a', l: ['p', 'q'] }, { n: 'b', l: [] }], y: '-', x: 'X', $index: '#' })), '<b>0a-</b><i>ap0</i><i>aq1</i><b>1b-</b><u>X#</u>');
  s.eq('a name in it that is undefined hides the outer one', line(draw('<sc-for list="{{l}}" as="x"><b>[{{x}}]</b></sc-for>', { l: [undefined, null, 0], x: 'X' })), '<b>[]</b><b>[]</b><b>[0]</b>');
  s.eq('nothing, and not a list', [line(draw('<sc-for list="{{l}}" as="x"><b></b></sc-for>', {})), line(draw('<sc-for list="{{l}}" as="x"><b></b></sc-for>', { l: 'no' })), warned.filter((w) => /not an array/.test(w)).length], ['', '', 1]);
  s.eq('without a name, item', line(draw('<sc-for list="{{l}}"><b>{{item}}</b></sc-for>', { l: [7] })), '<b>7</b>');
  const c = RT.compile('<sc-if value="{{a}}"><b>1</b></sc-if><sc-if value="{{!a}}"><b>2</b></sc-if>');
  s.eq('shown, hidden and shown again', [1, 0, 1, '', 'x'].map((a) => line(tree(c({ a })))), ['<b>1</b>', '<b>2</b>', '<b>1</b>', '<b>2</b>', '<b>1</b>']);
  /* what isn’t shown isn’t even read: most of a page is panels that aren’t open */
  const n = made, r0 = reads, late = RT.compile('<sc-if value="{{a}}"><b class="{{late.one}}">{{late.two}}</b></sc-if>');
  late({ a: false }); s.eq('hidden: nothing is made, and what is in it isn’t read', [made - n, reads - r0], [0, 1]);
  s.eq('then shown', line(tree(late({ a: true, late: { one: 'c', two: 'w' } }))), '<b class=c>w</b>');
});
s.step('drawn again: what never changes is made once, and a kept element until its value changes', () => {
  const c = RT.compile('<div class="{{k}}"><svg><path d="M0"></path></svg><b>{{n}}</b><i title="t">words</i></div>');
  const [a] = c({ k: 'x', n: 1 }), n0 = made, [b] = c({ k: 'y', n: 2 });
  s.ok(a !== b && a.kids[0] === b.kids[0] && a.kids[2] === b.kids[2] && a.kids[1] !== b.kids[1], 'an icon and fixed words are the same element, what has a value isn’t');
  s.ok(made - n0 <= 4, 'so little is made: ' + (made - n0));
  const l = RT.compile('<sc-for list="{{l}}" as="x"><b><svg><path d="{{p}}"></path></svg><i>w</i></b></sc-for>'), r = l({ l: [1, 2], p: 'M' })[0].kids[0], row = (i) => r[i].kids[0][0].kids;
  s.ok(row(0)[1] === row(1)[1] && row(0)[0] !== row(1)[0], 'in every row the same one; one with a value isn’t shared');
  s.eq('and it says the same', line(tree(r)), '<b><svg><path d=M></path></svg><i>w</i></b><b><svg><path d=M></path></svg><i>w</i></b>');
  /* data-keep: the element as it was, whatever its values say now, until the kept value changes */
  const k = RT.compile('<main class="m" data-keep="{{ui.page}}"><b>{{n}}</b></main><u>{{n}}</u>'), at = (page, n) => k({ ui: { page }, n });
  const p1 = at('1', 'a'), p2 = at('1', 'b'), p3 = at('2', 'b'), p4 = at('1', 'c');
  s.eq('kept, then drawn', [p1, p2, p3, p4].map((x) => line(tree(x))), ['<main class=m><b>a</b></main><u>a</u>', '<main class=m><b>a</b></main><u>b</u>', '<main class=m><b>b</b></main><u>b</u>', '<main class=m><b>c</b></main><u>c</u>']);
  s.ok(p1[0] === p2[0] && p2[0] !== p3[0], 'the very same element, so React leaves it as it is on the page');
  s.eq('without a value there is nothing to keep by', [at(undefined, 'x'), at(undefined, 'y')].map((x) => line(tree(x))), ['<main class=m><b>x</b></main><u>x</u>', '<main class=m><b>y</b></main><u>y</u>']);
  s.eq('and the page isn’t told about it', Object.keys(p1[0].props), ['className']);
});

/* ================================================================ 3. the board */
const BOOLS = /^(checked|disabled|hidden|autofocus|required|readonly|multiple|open|selected)$/;
function differ(a, b, at) {   // a: what reached React; b: test/dc.js's element
  const here = at + ' <' + b.tag + (b.attrs['data-k'] ? ' ' + b.attrs['data-k'] : b.attrs.class ? '.' + b.attrs.class : '') + '> line ' + b.line;
  if (typeof a === 'string' || a.tag !== b.tag) return here + ': is ' + (typeof a === 'string' ? 'words' : a.tag);
  const names = new Set(Object.keys(a.attrs).concat(Object.keys(b.attrs)));
  for (const k of names) {
    if (k === 'data-keep') continue;
    let x = a.attrs[k], y = b.attrs[k];
    if (y === '' && BOOLS.test(k)) y = true;
    if ((k === 'value' || k === 'checked') && y === undefined) y = k === 'checked' ? false : '';
    if (k === 'style' && typeof y === 'string') { const o = {}; y.split(';').forEach((d) => { const i = d.indexOf(':'), n = d.slice(0, i).trim(); if (i > 0 && n) o[n.slice(0, 2) === '--' ? n : n.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = d.slice(i + 1).trim(); }); if (JSON.stringify(x) !== JSON.stringify(o)) return here + ' style: ' + JSON.stringify(x) + ', not ' + y; continue; }
    if (!Object.is(x, y)) return here + ' ' + k + ': ' + String(x).slice(0, 80) + ', not ' + String(y).slice(0, 80);
  }
  const ha = Object.keys(a.on).filter((k) => a.on[k] != null).sort(), hb = Object.keys(b.on).sort();
  if (ha.join() !== hb.join() || !ha.every((k) => a.on[k] === b.on[k])) return here + ': answers ' + ha.join() + ', not ' + hb.join();
  return inside(a.parts, b.textParts, here, b.tag === 'option' ? b.attrs.label : null);
}
function inside(pa, pb, at, label) {
  /* words with their spaces run together; indentation alone is nothing */
  const flat = (ps) => { const out = []; ps.forEach((p) => { if (typeof p !== 'string') out.push(p); else if (typeof out[out.length - 1] === 'string') out[out.length - 1] += p; else out.push(p); }); return out.map((p) => (typeof p === 'string' ? p.replace(/\s+/g, ' ').trim() : p)).filter((p) => p !== ''); };
  const x = flat(pa), y = flat(pb);
  if (label != null && !y.length && x.length === 1 && x[0] === String(label).replace(/\s+/g, ' ').trim()) return '';
  if (x.length !== y.length) return at + ': ' + x.length + ' parts, not ' + y.length;
  for (let i = 0; i < x.length; i++) {
    if (typeof y[i] === 'string') { if (x[i] !== y[i]) return at + ': “' + String(typeof x[i] === 'string' ? x[i] : x[i].tag).slice(0, 80) + '”, not “' + y[i].slice(0, 80) + '”'; }
    else { const d = differ(x[i], y[i], ''); if (d) return d; }
  }
  return '';
}
s.step('the whole board, drawn both ways', () => {
  const bodyOnly = TPL.replace(/ data-keep="[^"]*"/g, ''), page = RT.compile(bodyOnly);   // what is kept is dc.js's own check
  s.eq('one place is kept: the page', (TPL.match(/ data-keep="/g) || []).length, 1);
  s.eq('as it opens', inside(tree(page(s.vals)), s.root.textParts, ''), '');
  let x = 20261227; const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  let bad = '', drew = 0, els = 0;
  for (let i = 0; i < 60 && !bad; i++) {
    const hs = s.els.filter((e) => (e.on.onClick || e.on.onChange) && !e.attrs.disabled);
    const el = hs[Math.floor(rnd() * hs.length)], name = el.on.onClick ? 'onClick' : 'onChange';
    /* a list is set to another of its choices, as a browser would */
    const others = el.tag === 'select' ? s.els.filter((e) => e.tag === 'option' && (e.parent === el || e.parent.parent === el) && String(e.attrs.value) !== String(el.attrs.value)).map((e) => String(e.attrs.value)) : ['', '3', 'abc', '2026-11-05'];
    if (!others.length) continue;
    try { s.fire(el, name, { target: { value: others[Math.floor(rnd() * others.length)], checked: rnd() < 0.5, dataset: {} } }); if (rnd() < 0.2) s.flush(5000); } catch (e) { s.render(); continue; }   // what a press can do wrong is fuzz.js's to find
    const d = inside(tree(page(s.vals)), s.root.textParts, ''); drew++; els += s.els.length;
    if (d) bad = 'after ' + (i + 1) + ' presses, the last an ' + name + ': ' + d;
  }
  s.eq('and after each press', bad, '');
  s.ok(drew > 30, drew + ' drawings of ' + Math.round(els / Math.max(1, drew)) + ' elements');
});
done();

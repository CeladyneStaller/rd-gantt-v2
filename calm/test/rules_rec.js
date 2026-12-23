/* Every change the suites make by clicking, put to the broker's rules as the person who made it (December 22; N-4):

     node test/run_all.js --rules

   A page never offers what the broker would turn down once the rules are on. So when a page starts to let someone do
   something new, this says whether broker/activity_rules.py lets it through too. test/dc.js hands each board here when
   RD_RULES_DIR is set; every change is written down with the documents before and after it, and as the suite ends
   rules_rec.py asks the rules. What a test changes itself (mutate in its own line) is left out: no page offered it. */
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const DIR = process.env.RD_RULES_DIR, PY = process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const suite = path.basename(process.argv[1] || '');
let boards = 0;           // a live board and the sample's can share a name

/* the line of the test this came from: 'sc_kr.js:120', or '' when that line makes the change itself */
const SRC = {};
function from() {
  const l = String(new Error().stack).split('\n').find((x) => /[/\\]test[/\\]/.test(x) && !/[/\\](dc|rules_rec)\.js/.test(x)), m = l && /[/\\]test[/\\]([^:)]+):(\d+)/.exec(l);
  if (!m) return 'unknown';
  if (!SRC[m[1]]) { try { SRC[m[1]] = fs.readFileSync(path.join(__dirname, m[1]), 'utf8').split('\n'); } catch (e) { SRC[m[1]] = []; } }
  return /mutate\(/.test(SRC[m[1]][m[2] - 1] || '') ? '' : m[1] + ':' + m[2];
}

module.exports = function (Component, ns, board) {
  const P = Component.prototype;
  if (!ns.MERGE || !P.mutate || P._rec) return;
  P._rec = true;
  const file = path.join(DIR, 'tmp-' + process.pid + '-' + (++boards) + '.jsonl'), fd = fs.openSync(file, 'w'), seen = new Map(), made = P.mutate;
  /* each document is written once, however many changes leave it alone */
  const ref = (j) => { if (j === undefined) return null; const h = crypto.createHash('sha1').update(j).digest('base64'); if (!seen.has(h)) { seen.set(h, seen.size); fs.writeSync(fd, '{"s":' + (seen.size - 1) + ',"j":' + j + '}\n'); } return seen.get(h); };
  const texts = (D) => { const x = Object.assign({ portfolio: D.portfolio, orders: D.orders }, D.docs, D.spec), o = {}; Object.keys(x).forEach((k) => { o[k] = JSON.stringify(x[k]); }); return o; };
  P.mutate = function (fn, opts) {
    const D = this.D, a = texts(D), deep = this._recIn;
    let v = null, r;
    try { v = this.viewer(); } catch (e) { v = null; }
    this._recIn = true;
    try { r = made.call(this, fn, opts); } finally { this._recIn = deep; }
    if (!r || deep) return r;
    const b = texts(D), ch = Object.keys(b).filter((k) => b[k] !== a[k]), at = ch.length ? from() : '';
    if (!at) return r;
    const docs = {};
    Object.keys(b).forEach((k) => { docs[k] = [ref(a[k]), ref(b[k])]; });
    fs.writeSync(fd, JSON.stringify({ c: { by: v ? v.email : '', day: D.today, users: ref(JSON.stringify((D.roster || {}).users || [])), docs: docs, ch: ch, at: at } }) + '\n');
    return r;
  };
  process.on('exit', () => {
    fs.closeSync(fd);
    try { execFileSync(PY, ['-B', path.join(__dirname, 'rules_rec.py'), 'check', DIR, file, suite, board], { stdio: ['ignore', 'inherit', 'inherit'], timeout: 600000 }); } catch (e) { fs.appendFileSync(path.join(DIR, 'found.jsonl'), JSON.stringify({ suite: suite, board: board, error: String(e.message).slice(0, 300) }) + '\n'); }
    fs.unlinkSync(file);
  });
};

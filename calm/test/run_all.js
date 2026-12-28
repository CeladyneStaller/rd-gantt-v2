/* Every Calm suite against the sample boards (build them first: python build.py). Cross-platform twin of
   run_all.sh, used by the repo's sweep.py.

     node test/run_all.js [buildDir] [--rules] [--undo]       (default out)

   --rules: every change they make by clicking is also put to the broker's rules, as the person who made it, and what the
   broker would turn down is listed and fails the run (test/rules_rec.js).

   --undo: every delete and drag they make is taken back with Undo on the spot, with nothing changed since and with
   something changed since, and what doesn't come back as it was is listed and fails the run (test/undo_rec.js).

   Prints one line per suite, then "<N> calm assertions green" when everything passed (the phrase sweep.py
   counts), or "<N> passed, <M> failed" and exit code 1. */
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const DIR = (process.argv.slice(2).find((a) => !/^--/.test(a)) || 'out').replace(/[\\/]+$/, '');
const RULES = process.argv.indexOf('--rules') > 0 ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'calm-rules-')) : '';
const UNDOS = process.argv.indexOf('--undo') > 0 ? fs.mkdtempSync(path.join(require('os').tmpdir(), 'calm-undo-')) : '';
const B = (name) => path.join(DIR, name);
const SUITES = [];
['sc_shell', 'sc_kr', 'sc_kpi', 'sc_pull', 'sc_gates', 'sc_kb', 'sc_fmea', 'sc_exp', 'sc_initm', 'sc_review', 'sc_views'].forEach((t) => {
  SUITES.push([t + '.js', B('Main.dc.html')], [t + '.js', B('Sales-A.dc.html')]);
});
SUITES.push(['sc_plan.js', B('Plan-A.dc.html')], ['sc_gantt.js', B('Plan-A.dc.html')], ['sc_spec.js', B('Spec-A.dc.html')], ['sc_specparts.js', B('Spec-A.dc.html')]);
SUITES.push(['sc_mine.js', B('Mine-A.dc.html')]);
['Main', 'Sales-A', 'Plan-A', 'Spec-A', 'Mine-A', 'Orders-A', 'Usage-A'].forEach((b) => { SUITES.push(['sc_kit.js', B(b + '.dc.html')], ['sc_repair.js', B(b + '.dc.html')]); });
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A', 'Spec-A', 'Usage-A'].forEach((b) => { SUITES.push(['runtime.js', B(b + '.dc.html')]); });   // the pages' own framework (December 27): what each board's template says is what reaches React
SUITES.push(['sc_roles.js', DIR]);
SUITES.push(['audit_a1.js', B('Main.dc.html')], ['audit_a1.js', B('Sales-A.dc.html')], ['audit_a2.js', B('Main.dc.html')], ['audit_a2.js', B('Sales-A.dc.html')], ['audit_a3.js', B('Plan-A.dc.html')], ['audit_a4.js', B('Spec-A.dc.html')]);
SUITES.push(['merge.js', '']);
SUITES.push(['saving.js', B('Main.dc.html')], ['version.js', DIR]);   // safe saving: merges, what they say, a closed objective's records and score; a newer version of the page (December 21)
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A', 'Spec-A'].forEach((b) => { SUITES.push(['sc_saving.js', B(b + '.dc.html')]); });   // and on the pages: editors, ended objectives, what is still open, what a lock kept out
SUITES.push(['quarter.js', '']);   // closing a quarter (December 22): what goes on to a new objective, what stays, taken back: the engine
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A'].forEach((b) => { SUITES.push(['sc_quarter.js', B(b + '.dc.html')]); });   // and its screens: the sheet, both objectives' pages, who may, two people at once
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A', 'Spec-A', 'Usage-A'].forEach((b) => { SUITES.push(['sc_menu.js', B(b + '.dc.html')]); });   // small screens: the sidebar over the page, a phone's folds, tables in boxes (their look: browser_small.js)
SUITES.push(['sc_backups.js', B('Plan-A.dc.html')]);   // the nightly backups in Planning (December 22): Settings, the list, one of them, putting back and undoing it
SUITES.push(['rules.js', B('Main.dc.html')], ['act.js', B('Main.dc.html')]);   // who changed what (December 22; N-4): the broker's rules against the pages' own; the history's words on what the broker keeps, put back and brought back
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A'].forEach((b) => { SUITES.push(['sc_act.js', B(b + '.dc.html')]); });   // and its screens
SUITES.push(['undo.js', B('Main.dc.html')]);   // ten seconds to take a delete back (December 25; N-7): the engine
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A', 'Spec-A'].forEach((b) => { SUITES.push(['sc_undo.js', B(b + '.dc.html')]); });   // and its message, in each app
SUITES.push(['portal.js', '']);   // KPIs that follow the Analysis Portal (December 23; N-6): which samples count, what each KPI and gate reads: the engine, with its mutants
SUITES.push(['portal_types.js', '']);   // fuel cells and electrolyzers on one objective, and a unit changed (December 27): the engine, with its mutants
['Main', 'Mine-A'].forEach((b) => { SUITES.push(['sc_port.js', B(b + '.dc.html')]); });   // and its screens
SUITES.push(['nights.js', ''], ['trend.js', B('Plan-A.dc.html')]);   // scores over time (December 23; N-3): the sample's nights against its documents and history; a night's scores against the pages' own, and the lines' figures
['Plan-A', 'Main', 'Sales-A', 'Mine-A'].forEach((b) => { SUITES.push(['sc_trend.js', B(b + '.dc.html')]); });   // and their screens
SUITES.push(['plan_versions.js', '']);   // plan history, workstreams included (November 24)
SUITES.push(['tentative.js', '']);   // tentative goals: what is committed, what the scores leave out (December 4)
SUITES.push(['sc_ptg.js', B('Plan-A.dc.html')]);   // tentative goals in Planning's screens
['Main', 'Sales-A', 'Mine-A', 'Orders-A'].forEach((b) => { SUITES.push(['sc_ptg_apps.js', B(b + '.dc.html')]); });   // and in Execution, Sales, My Projects and Orders
SUITES.push(['raid.js', '']);   // the RAID log's engine (December 5)
SUITES.push(['etb_writer.js', B('Main.dc.html')]);   // the experiment writer's engine: cells, coverage, templates, applyWriter (December 9)
SUITES.push(['gantt_years.js', '']);   // the years the Gantt's timeframe grid offers (December 7)
SUITES.push(['pex.js', B('Plan-A.dc.html')], ['sc_pex.js', B('Plan-A.dc.html')]);   // the Gantt's Export image: its drawings and files, then its dialog (December 11)
SUITES.push(['okr_layers.js', '']);   // layered OKRs: what a key result scores with objectives under it (December 7)
SUITES.push(['init_scores.js', '']);   // an initiative scored by its targets, against its planned dates: the engine (December 15)
SUITES.push(['ms_waits.js', ''], ['sc_tl_ext.js', B('Plan-A.dc.html')]);   // objectives that start after milestones: the engine; Export timeline and external milestones in Planning (December 15)
SUITES.push(['init_layers.js', ''], ['sc_layers.js', B('Plan-A.dc.html')]);   // layered initiatives and shared milestones: the engine; and Planning's screens (December 16)
SUITES.push(['init_class.js', '']);   // products and models through the layers, a slip's source, a project's pulled KPIs: the engine (December 17)
SUITES.push(['sc_lx_plan.js', B('Plan-A.dc.html')], ['sc_lx_exec.js', B('Main.dc.html')], ['sc_lx_mine.js', B('Mine-A.dc.html')]);   // the same on Planning's, Execution's and My Projects' screens; Link a metric's chips; the Gantt's Milestones chip and add buttons (December 17)
SUITES.push(['sources.js', '']);   // product KPIs and model specifications that read objective KPIs: the engine (December 8)
SUITES.push(['sc_ssrc.js', B('Spec-A.dc.html')]);   // and Product spec's screens for them
['Plan-A', 'Main', 'Sales-A', 'Mine-A'].forEach((b) => { SUITES.push(['sc_okr.js', B(b + '.dc.html')]); });   // and their screens
SUITES.push(['memo.js', '']);   // the engine memo: the same answers, its lookups' rules, copies, stamps (December 9)
['Plan-A', 'Main', 'Sales-A', 'Mine-A', 'Spec-A', 'Orders-A', 'Usage-A'].forEach((b) => { SUITES.push(['sc_memo.js', B(b + '.dc.html')]); });   // and in the pages
SUITES.push(['sc_raid.js', B('Main.dc.html')], ['sc_raid.js', B('Sales-A.dc.html')]);   // and its screens in Execution and Sales
SUITES.push(['help.js', DIR, '--static']);   // help (December 8): the engine, the check over every board and its sources, a fixture per refusal
['Main', 'Sales-A', 'Mine-A', 'Plan-A', 'Orders-A', 'Spec-A', 'Usage-A'].forEach((b) => { SUITES.push(['help.js', DIR, '--walk=' + b + '.dc.html']); });   // and each board's random walk, beside one another (December 27: they were most of a run, one after the other)
['Main', 'Sales-A', 'Mine-A', 'Plan-A', 'Orders-A', 'Spec-A', 'Usage-A'].forEach((b) => { SUITES.push(['sc_help.js', B(b + '.dc.html')]); });
['Main', 'Sales-A', 'Mine-A', 'Plan-A', 'Orders-A', 'Spec-A', 'Usage-A'].forEach((b) => { SUITES.push(['sc_items.js', B(b + '.dc.html')]); });   // the item cards' content (December 9)   // and its screens: cards, Help, Show me, guides end to end (patch 2: every app)
SUITES.push(['practice.js', '']);   // the practice copies (help's patch 2): built, loaded, exercises by real clicks, Start over, Practice as, own storage
SUITES.push(['usage_engine.js', '']);   // the Usage page's figures (November 30)
SUITES.push(['sc_usage.js', B('Usage-A.dc.html')]);   // the Usage page's screens (November 30)
SUITES.push(['sc_usage_tz.js', B('Usage-A.dc.html')]);   // finer than a day half an hour off UTC (December 1)
/* customer orders (November 9): the engine headless, then the screens on every board that shows them */
SUITES.push(['orders.js', '']);
SUITES.push(['orders_app.js', '']);   // the Orders app's figures (November 15)
SUITES.push(['sc_oa.js', B('Orders-A.dc.html')]);   // the Orders app's screens (November 15)
['Sales-A', 'Main', 'Mine-A', 'Plan-A'].forEach((b) => { SUITES.push(['sc_ord.js', B(b + '.dc.html')]); });
SUITES.push(['ptype.js', '']);   // product types by model: a model's type, a line's, the import, the engine's (December 7)
['Plan-A', 'Sales-A', 'Orders-A'].forEach((b) => { SUITES.push(['sc_ptype.js', B(b + '.dc.html')]); });   // and their screens
['Main', 'Sales-A', 'Plan-A', 'Mine-A', 'Orders-A'].forEach((b) => { SUITES.push(['sc_plk.js', B(b + '.dc.html')]); });   // the plan lock: its rules, then every board (December 8)
['Main', 'Sales-A'].forEach((b) => { SUITES.push(['sc_revise.js', B(b + '.dc.html')]); });   // Revise plan's draft: targets, details, commitments; the lock's scope (December 21)
['sc_exec_live.js', 'sc_plan_live.js', 'sc_spec_live.js', 'sc_mine_live.js', 'sc_oa_live.js', 'sc_usage_live.js', 'sc_load_live.js', 'sc_who_live.js', 'sc_trend_live.js'].forEach((t) => { if (fs.existsSync(path.join(__dirname, t))) SUITES.push([t, '']); });

const LIMIT = Math.max(2, Math.min(8, require('os').cpus().length));
let pass = 0, fail = 0, bad = 0, i = 0, running = 0;
const results = new Array(SUITES.length);

function runOne(k) {
  const [t, arg, more] = SUITES[k], on = [arg ? path.basename(arg) : '', more || ''].filter(Boolean).join(' ');
  running++;
  const args = [path.join('test', t)].concat(arg ? [arg] : [], more ? [more] : []);
  execFile(process.execPath, args, { cwd: ROOT, maxBuffer: 1 << 26, timeout: 600000, env: Object.assign({}, process.env, RULES ? { RD_RULES_DIR: RULES } : {}, UNDOS ? { RD_UNDO_DIR: UNDOS } : {}) }, (err, stdout, stderr) => {
    running--;
    const out = String(stdout || '') + String(stderr || '');
    const lines = out.trim().split('\n');
    const last = lines[lines.length - 1] || '';
    const m = /(\d+) passed, (\d+) failed/.exec(last);
    let line;
    if (m && Number(m[2]) === 0 && !err) { pass += Number(m[1]); line = 'ok   ' + t + ' ' + on + ': ' + last; }
    else {
      bad++;
      if (m) { pass += Number(m[1]); fail += Number(m[2]); } else fail++;
      line = 'FAIL ' + t + ' ' + on + ': ' + (last || (err && err.message) || 'no result') + '\n' +
        lines.filter((l) => /FAIL|Error|error/.test(l)).slice(0, 12).map((l) => '     ' + l).join('\n');
    }
    results[k] = line;
    next();
  });
}
function next() {
  while (running < LIMIT && i < SUITES.length) runOne(i++);
  if (running === 0 && i >= SUITES.length) {
    results.forEach((l) => console.log(l));
    if (RULES) {
      const r = require('child_process').spawnSync(process.env.RD_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), ['-B', path.join(__dirname, 'rules_rec.py'), 'report', RULES], { encoding: 'utf8' });
      console.log(String(r.stdout + r.stderr).trim());
      fs.rmSync(RULES, { recursive: true, force: true });
      if (r.status) { bad++; fail++; }
    }
    if (UNDOS) {
      const r = require('./undo_rec').report(UNDOS);
      console.log(r.text);
      fs.rmSync(UNDOS, { recursive: true, force: true });
      if (r.bad) { bad++; fail++; }
    }
    if (bad) { console.log(pass + ' passed, ' + fail + ' failed'); process.exitCode = 1; }
    else console.log(pass + ' calm assertions green');
  }
}
next();

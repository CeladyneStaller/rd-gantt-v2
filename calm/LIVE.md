# Calm live builds: contract for the shells

Corey's decision (October 14): one patch replaces today's four apps with Calm, on live data, keeping the
file names (planning_app.html, execution_app.html, sales_app.html, product_designer.html). Read CONTRACT.md
first; this file adds what changes when Calm talks to the real broker.

## Build flavours
- `python3 build.py` — sample boards for the canvas and every harness test (LIVE = false). Must keep working
  exactly as today: every existing suite in test/run_all.sh stays green.
- `python3 build.py --flag=live --out=out/live` — live boards (LIVE = true): no sample data (calmSample throws,
  SEEDS = []), kit/net.js loads and saves through the broker. `python3 standalone.py --live` packages them
  into live/planning_app.html etc.
- Templates: `<!--@if live-->…<!--@else-->…<!--@endif-->`. JS: `if (LIVE) …`.

## What the kit now does (kit/core.js, kit/net.js, kit/repair.js, kit/merge.js)
- Live data starts empty (C.D.portfolio = blank, C.D.docs = {}, C.D.spec = {}, C.D.roster.users = []), then
  NET.boot (componentDidMount) loads: the roster (GET /roster) and the portfolio at the same time (December 9: one
  round trip, not two; the roster still lands first and a 401 there stops the load), then the documents the shell's
  APP_LIVE_PLAN lists, all at once. Since December 27 (claude/efficiency-audit.md E-2) a browser that has opened the app before
  asks for the documents it had last time beside the plan: their names are kept in `rd_docs_<APP>`, 40 at most, never their
  content. One the plan no longer lists is let go; one it added is asked for once the plan is in. The person's own settings
  (`/prefs`) are asked for beside the plan too, and are in the first drawing when they are in by then: nothing waits for them.
  Each document is repaired on load (REPAIR.*) the way today's apps adopt it. The
  broker compresses answers over 1 KB and lets the browser keep a preflight's answer for 2 hours (broker/README.md).
- `C.mutate` works as before; in LIVE, markDirty hands over to NET, which saves every writable document whose
  JSON changed (whole-document PUT with If-Match, 700 ms debounce, 2.5 s cap, queued), shows the real save
  state in C.state.save ('saving' | 'saved' | 'offline' | 'error' with .why), polls every 25 s
  ("Updated from another editor."), and resolves 412s in every document (safe saving, December 21): NET.mark keeps the
  version before each unsaved change, `SAFE.merge` replays them one at a time on what the others saved (MERGE.rebase;
  the Orders document through ORD.merge, a division's with the rules of a lock and of an ended objective), the result
  saves again, and `SAFE.tell` says what was replaced or refused in a message that stays until closed (C.notice). A
  refusal in which nothing was lost says nothing and isn't counted. Every document that lands runs `C.rebaseSheets()`,
  so an open editor takes in what changed. C.state.sim.offline is now the REAL connection state (modules already read it).
- A save the broker's storage didn't take (502 "storage write failed" or "storage unavailable"; December 27, E-1) isn't being
  offline: C.state.save says "Not saved: storage refused it" (JSONBin turned it away) or "Not saved yet: storage didn’t answer",
  and `NET.stuck` keeps a message up with why, which document and Try now: at once when it was refused, from the second try when
  it only didn't answer. The change stays unsaved and goes again with every poll; the message goes when it is in.
  `GET /storage` (BAK.measure, as Planning's Settings opens, for the CTO and the CEO) is how much room each document has.
- `C.guard()` refuses edits until something is loaded. `C.saveNow()` flushes. `C.resetData()` reloads.
- Identity: only the Hub sign-in (hub_session_v1). No session: signed out (C.viewer() null). The roster from
  the broker gives names (`name`, else the email's local part) and roles; roles come from the roster when it
  has one (else the Hub session's). `C.viewerVM()` is already fixed (disabled select) in live builds.
  `inEmbed()` (kit) is true inside an iframe (a Confluence embed hides the Hub sign-in).
- Prefs (kanban Done column) and Connect data's analysis index are wired in mods/kb and mods/kpi.
- Pulled KPIs (mods/pull) are computed, never stored: the engine reads every document the page loaded through
  `RD.setPullSource(() => C.pullSource())` (registered on every render and change), one source object per
  `D.version`, which C.mutate, every document NET installs and a gate passing on its own bump. Since November 9 the
  source carries the Orders document too (`orders`), for key results that read the customer orders (Patch 3); a page
  without it (Product spec, the Hub) reads no value for them.

- The loading display (kit/load.js, kit/part-load.html, December 17; claude/loading-display.md): the Hub's loading
  card in every app. `C.state.cl` starts up on a live page's first frame (LOAD.initial), `LOAD.boot(C)` takes over
  the page's own copy (`#calm-load-static`, standalone.py --live, with the saved theme) just before NET.boot, and NET
  drives it through the first load: `LOAD.step` (after the roster: the plan), `LOAD.progress` (documents in, and
  divisions with all of theirs), `LOAD.done` (it never shows under 0.3 s; it leaves in 0.2 s, with the page drawn under it
  and rising, counted from that drawing; until December 27 it stayed 0.6 s and took 0.48 s),
  `LOAD.fail(C, phase, code, err)` (the failure card: badge, the reason, what to do, a
  countdown to NET's next try from `n.retryAt`, and Details with what the broker said, for anyone). At 8 s the slow
  card; its Try again is `NET.restart(C)`, which drops the load's requests (every request of a load carries its
  `watch`; an aborted one ends the load quietly) and loads again. Every GET is given up after `NET.TIMEOUT_MS`
  (20 s) as a dropped connection (`err.offline`, `err.timeout`); writes keep waiting. A load once the page has data
  never shows the card: `C.state.netBusy` ({load, asked, check}) builds the logo at the top left
  (`ui.logoCls`), and a load someone asked for (NET.reload, NET.saveToken) shows `ui.updating` in the top bar
  (`ui.isUpdating`); an offline check builds the logo too. `NET.offlineNext(C)` is the offline banner's "Checking
  again in N s" (`ui.offlineNext`); `NET.poll(C)` (Try now) checks at once and counts the next check from then.
  Every failure names its request (`err.method`, `err.path`). The status hook gets `s.first` on a first load:
  `C.announce(text)` says "Loaded X." for screen readers (the toasts' live region, `ui.said`) with the first drawing,
  in place of the first-load toast. `APP_LOAD_LAST(C)` (optional) words the last step ("Opening Fuel Cell").
  Every shell includes kit/part-load.html last in its root, wears `ui.rootCls` on the root and the logo with
  `ui.logoCls` at the top left. The redraws a second (the slow card's seconds, the countdowns) run only where a page
  is drawn; the sims compute the same words from the clock at each render.

- The nightly backups (December 22, mods/bak; Planning, for the CTO and the CEO): `NET.backups(method, path, body, file)`
  asks `/backups…` with the broker token and, as `X-Hub-Session`, the Hub's signed token from `hub_session_v1` when there
  is one: once the broker signs people in, it checks the role itself. GET /backups once the first load is in, as Settings
  opens and every six hours; the rest on a click. A restore is one POST: the page flushes its own changes first, sends each
  document's etag as it was compared (412: someone saved it, compare again), and then reads those documents again. No PUT.
- Scores over time (December 23; N-3, mods/trend; Planning, Execution, Sales and My Projects): `TR.ask(C)` sends
  `GET /scores` in a load's first round, after the roster and the plan, and never holds the page up: `C.net.scores` is the
  record (broker/score_store.py; mod.js says its keys), or null from a broker of before (404) or one that keeps none
  (`on: false`), and each page then draws as it did. No answer leaves what the page has, and a minute later it asks again.
  `TR.again(C)`, on every poll, asks after an hour and as soon as the day turns. Planning's Change since is kept on the
  account (`/prefs`, area `planning`, key `scoresSince`: `m` or `q`, null for a week) and in this browser
  (`rd_scores_since`, by email). No PUT.
- Objectives that follow the Analysis Portal (December 23; N-6, mods/port; Execution and My Projects): the pages read
  the portal's list with the `GET /analysis` that Connect data uses, asked for by what is on screen (the Samples tab,
  its sheet, a KPI that follows, the panel in My Projects): once, each minute while the Samples tab is open, and when
  the document reads a sample the page's copy doesn't have, at once or 4 s after the list was last read. A sample
  reaches the documents through the broker (`broker/portal_routes.py`): the page sees it as a new version of the
  division's document in its poll. A page's own change to the rule, or to a target, takes the samples' readings with it
  in the same PUT, and the broker checks the same objectives a moment later. Two people's saves never clash over those
  readings or a gate's `passedBy` (`kit/merge.js`). No PUT on load, and none of its own. Since December 26 a rule can ask a cell
  build of one type of cell (`build[].t`) and pin one sample of each (`pin` as a list): a broker with an engine from before reads the
  condition as asked of every cell, and no pin, until its `rdcore.js` is the page's. So the broker's goes first. A KPI's new unit is
  one PUT of its division's document, with everything that converts.
- Who is saving, and who may (December 22; N-4, claude/who-changed-what.md; kit/who.js, broker/activity_routes.py). As it
  loads, and when a poll finds the answer older than 5 minutes, a page asks `GET /who` with the Hub's signed token
  (`X-Hub-Session`): `C.net.who = { rules: 'trial' | 'on', signed, history }`, null with a broker from before, to which no
  such header is sent. Every PUT then carries the header, and in its body `app`, `day` (the page's own today), `sign: 1`
  (this page can ask for a PIN) and `back: 1` for a save that only puts back what the history shows. Nobody signed in: a
  banner (`ui.out`, kit/part-out.html); with the rules on the page is view only (`C.state.roWho`) and `C.guard()` opens
  the dialog (`ui.sign`, kit/part-sign.html), which signs in with `POST /hub/signin` and keeps the Hub's own record, so the
  Hub and the other apps are signed in too. A save answered 401 keeps the change on the page and asks for the PIN; 403
  gives `refused: [{ rule, obj, paths, who }]`: `WHO.undo` takes back each step that touches one of them, saves the rest,
  and `WHO.tell` says what and who may; 503 `unchecked` is tried again. The dialog and the banner go outside `.toasts`,
  which is moved by a transform.
- Undo (December 25; N-7, kit/undo.js, every app): the delete is saved as any change is, and Undo is another save, marked
  `back` like a put back, so Activity shows both; pressed before the first has gone (0.7 s), there is nothing to save. When
  someone else saved in between, it goes through the same merge. A delete that the merge or the broker's rules kept out
  takes its message with it (`UNDO.stood`), and the page doesn't load a newer version while one can still be undone.
- The history (December 22, mods/act, in every app but Product spec and Usage): `GET /activity/last?refs=` for the line
  under a title, once per version of the documents; `/activity/of?ref=&item=` as a history opens, a page at a time;
  `/activity` and `/activity/rules` in Planning, for the CTO and the CEO. It answers with the records a save touched before
  and after, and `ACT.lines` words them with `SAFE.swap`. Put back is an ordinary change of this page's.
- Usage counts (kit/usage.js, November 30): `USAGE.start(C)` on mount and `USAGE.stop(C)` on unmount (live only; not
  on the Usage page). Counted per local day with the tab, `src` (direct | embed) and `dev` (desktop | phone): `open`
  (NET's first load), `tab` (APP_USAGE_TAB changed; checked every render), `sheet` (openSheet / pushSheet, by kind),
  `save` and `refused` (conflict | offline | outdated) from NET, and `active` (a minute with a pointer, key, wheel,
  touch or scroll while the page shows). Keys are names from the code, never content. `NET.usage(body, keepalive)`
  POSTs a batch to /usage with the broker token a minute after the first count, at 200 counts and on
  visibilitychange (hidden) and pagehide (keepalive); fire and forget, and it never touches `C.state.save` or the
  offline state. The broker answers 204 and keeps nothing without USAGE_DB. Its listeners on `document` (capture,
  passive) and `pagehide` on window are the kit's one exception to "no global listeners". Since December 1 each
  batch also carries `slots`: the same counts by the quarter hour they came in (`[q, kind, key, tab, n]`, q the
  quarter hours since 1970, UTC); a broker from before ignores them.
- The Analysis Portal's counts (December 1) are its own copy of the same rules (`PortalUsage` in the portal repo's
  app/templates/index.html), sent as app `portal`, client `portal-1`: `open`, `tab` (analysis | view | compare |
  trends), `active`, and `sheet` with `portal.<action>`. The page posts them to its own server (POST /api/usage, no
  credential), which passes them on to POST /usage with the broker's `USAGE_POST_TOKEN` (`USAGE_URL` and
  `USAGE_TOKEN` on the portal's server; unset, as on the test portal, the counts are dropped). The broker takes that
  token for the portal's counts only (403 for another app's) and for nothing else. Who: since December 3 the
  portal's own sign-in (below); its server writes the signed-in email on every batch and the page sends none. The
  Hub's portal tile still adds `#hub=<base64 of {email, expiresAt}>` to the address; the sign-in page fills in the
  email from it, and the portal's page only takes it out of the address. Its batches carry `slots` too (December 1),
  and its server passes them on when they're a list.
- Help (kit/help.js and mods/help, December 8): writes nothing but this browser's storage, as the theme does:
  `rd_help_cards` (`off` when cards are off; absent means on), `rd_item_cards` (`off` when item summaries are off,
  December 9), `rd_help_seen` (the ids of the notes read) and `rd_help_guide` (`{id, step, started}`, dropped after
  24 h). No save, no PUT and no `/prefs`; a guide's saves are
  the person's own, made by the module that always makes them. Storage that throws (a blocked browser) is ignored.
  Its handlers are on each shell's `.cw` (pointer move and leave, pointer down, focus in and out, key down), not on
  window; its timers run only while a card, the Show me ring or a guide shows. Opening Help counts as a `sheet`
  (`help.main`), like any sheet. All seven pages have it since patch 2 (December 9).
- The practice copies (help's patch 2, December 9): `practice/` beside the live pages, the six apps (not the Usage page)
  built with `standalone.py --practice` on the sample data. No broker, no NET, no usage counts and no token; the
  runtime's storage is prefixed `calm-practice:`, so nothing touches the live pages' keys, and the exercises done are
  kept in `rd_help_practice` there. The Hub sign-in (`hub_session_v1`) is read as the live pages read it, only to pick
  who you practice as. A live page links to its copy (Help › Guides, each guide's Practice this, `?guide=<id>`), and
  the copy links back (`../<page>`). Corey deploys `practice/` with the pages.
- The portal's own sign-in (December 3). Its server (the portal repo's app/signin.py) asks the broker: POST
  /auth/pin {email, pin, addr} -> 200 {ok, email, name, orgRole} | 401 {reason: "wrong", left, lockMinutes} | 429
  {reason: "locked", scope: "email" | "addr", until} | 503 {reason: "unavailable"} (the users bin unreadable; not
  counted), and every hour for each sign-in POST /auth/check {email, i} -> {ok, active, email, name, orgRole} (active:
  in the users bin, not disabled, and no PIN change or reset since `i`, when the sign-in began). Both only with
  `SIGNIN_TOKEN` (401 otherwise, 503 when unset). The broker hashes the PIN the Hub's way against the users bin and
  counts wrong PINs by email and by network address (broker/auth_store.py). /health says `signin: true` when
  `SIGNIN_TOKEN` and `USERS_BIN` are both set.
- The Hub's own sign-in, users and settings (December 3; broker/hub_routes.py, broker/hub_store.py). The Hub page
  holds no JSONBin key: it signs in with POST /hub/signin {email, pin, remember} (the same wrong-PIN counts as the
  portal's) and gets a token the broker signs with `HUB_SESSION_SECRET`, sent as `Authorization: Bearer` to GET
  /hub/me, POST /hub/me/prefs, POST /hub/me/pin, GET|POST /hub/settings (the Hub settings bin, `HUB_CONFIG_BIN`,
  served with the broker's own `BROKER_TOKEN`) and the admins' GET /hub/users and POST
  /hub/users/{add,edit,disable,remove,reset-pin}. GET /hub/status says whether any account exists. The broker is the
  users bin's one writer, one change at a time; a PIN change or reset and a disable set the record's `sessionsFrom`,
  which ends every Hub and portal sign-in older than it. /health says `hub: {signin, settings}`. The first admin of
  an empty users bin: ops/hub_first_admin.py.

## Hooks a shell defines (all in apps/<app>/shell.js; only called when LIVE)
```
APP_LIVE_PLAN(C) -> {
  roster: true,                 // load GET /roster before the documents
  prefs: true|false,            // Execution and Sales: per-person Done-column choices (/prefs); Orders (November 18):
                                //   its saved views (area ordersApp); Planning (December 7): the Gantt grid's years
                                //   (area planning); APP_PREFS_READY(C) runs once /prefs answers
  autoPass: true|false,         // Execution and Sales: pass gates at target on load (today's first render), once
                                //   every document of the load is in: a pulled target (mods/pull) reads the others
  createPortfolio: true|false,  // Planning: no portfolio on the broker yet -> load a blank one; its first save
                                //   creates it (If-Match "0"). Status phase 'noportfolio' still reports it.
  docs(P) -> [ids],             // documents to load after the portfolio, from P.divisions (Execution and Sales:
                                //   every division's EXEC-… or BIZ-… since October 19, so pulled KPIs reach any objective)
  writable(id) -> bool,         // documents this app may save ('portfolio', 'EXEC-…', 'BIZ-…', 'SPEC-…', 'orders')
  quiet(id) -> bool             // optional: a change the poll brings in shows no "Updated from another editor."
                                //   (Execution and Sales: the other app's documents)
}                               // every writable document merges on a 412 since December 21 (`merges` is gone)
APP_CTX_FOR(C, ctx, objId)      // optional: the context for one objective, on a page about several (My Projects), for an
                                // open editor opened afresh (C.rebaseSheets)
APP_CLOSED(C) -> objId | ''     // the objective this page, or its top sheet, is about once it has ended: read-only
APP_REVISE(C, { docId, objId, gate, steps }) -> { label, fn } | null
                                // what a lock kept out of a save, opened filled in in Revise plan or Revise OKR
                                // (Execution, Sales); null when this person can't revise the plan
APP_LIVE_READY(C, url)          // after every successful load. `url` = the page's parameters with lower-case
                                // keys on the FIRST successful load only (null after that). Apply them exactly like
                                // the shell's existing "open a link here" simulation applies a fresh load
                                // (division, objective, quarter, product, owner, tab, present…); remember
                                // the division in rd_division as today. Without parameters, keep the
                                // shell's normal defaults (remembered division, hand-off from another app).
                                // Execution / Sales also read view (with objective: a view page, its objective
                                // or a message, the remembered division untouched), item (highlight) and tab;
                                // APP_INIT reads ?view= itself so a view page is one from its first frame.
                                // Sales remembers no division (October 16): without a business ?division= or a
                                // hand-off naming only a division, it opens on All divisions.
APP_LIVE_STATUS(C, s)           // s.phase: 'loading' | 'ok' | 'notoken' | 'badtoken' | 'noportfolio' | 'fail' |
                                // 'offline' | 'outdated'; s.status = HTTP code when there is one. Show it the
                                // way the shell already shows load states (sh_load / sh_banner), with today's
                                // wording where it is plain. s.first (December 17): the page's first load, which
                                // the loading card covers; say a first load's "Loaded X." with C.announce, not
                                // a toast.
APP_LOAD_LAST(C)                // optional (December 17): the loading card's last step, once the data is in
                                // (Execution and Sales: "Opening <division>"); else LOAD's word for the app.
APP_LIVE_NOTICE(C, tone, text)  // optional; tone 'ok' | 'info' | 'bad'. Default: a toast.
```
Which documents (mirror today's apps; never write a document today's app doesn't write):
- Planning: loads every division's EXEC-<div> (R&D) or BIZ-<div> (business) and SPEC-<div> (R&D); writes
  `portfolio`. No autoPass. Prefs on since December 7: the years the Gantt's Timeframe grid offers, chosen in
  Settings, are kept per person (area `planning`, key `ganttYears`). Also loads `orders` (November 9): the order
  processes a product can follow, and the open orders that keep an objective from being switched off. It writes
  `orders` only when a product's type switches from one type to Varies by model (December 7): the order lines that
  read their type from the product store it, in the same change as the portfolio, so one save PUTs both (a 412 on
  `orders` merges order by order, as everywhere). Since December 8 it also writes a division's EXEC-<div> or BIZ-<div>
  for the plan lock alone (mods/plk): the Locked, Re-planned, Objective and Deleted versions that Lock now, Lock a
  quarter now, Lock again, Edit objective and Delete on a locked objective add to its Plan history (`planVersions`);
  nothing else there. Versions
  both sides added at once are kept, Planning's renumbered after the other's.
- Execution: loads EXEC-<div> for every R&D division, then BIZ-<div> for every business division (read-only, quiet:
  pulled KPIs reach any objective, October 19), and SPEC-<div> for every R&D division; writes EXEC-* and
  `portfolio` (Revise plan's new planned finish; since December 7 also an objective's link to the objective above,
  and the CTO and CEO's setting that lets owners change it). autoPass (its own documents only) and prefs on. Since
  November 9 also loads and writes `orders` (the technical agreement, building and testing, packing, shipments).
  An order's tile and gates live in the delivering objective's EXEC-<div> (Patch 2); after every change the Orders
  module keeps them and the order in step (ORD.sync, a C.mutate hook installed after the gates' auto-pass hook), so
  one change can save both documents. Sales, which doesn't write EXEC-*, changes only the order's side: the gates
  catch up at the next change made in Execution or My Projects.
- Sales: loads BIZ-<div> for every business division, then EXEC-<div> for every R&D division (read-only, quiet),
  and SPEC-<div> for every R&D division; writes BIZ-* and `portfolio` (as Execution, links included). autoPass (its
  own documents only) and prefs on. Since November 9 also loads and writes `orders` (adding and running orders, the
  order processes).
- Product spec: loads SPEC-<div> for every R&D division; writes SPEC-* and `portfolio` (product KPIs, their
  readings, composition edges). No autoPass, no prefs. Since December 8 a product KPI's `sources` (the objective KPIs it
  reads, mods/ssrc) go with the portfolio and a model metric's with its SPEC document; Execution's documents, which it
  loads read-only and quietly (December 4), are never written. Since December 21 it also loads BIZ-<div> and `orders`, the
  same way, for a product KPI that reads an objective's order-fed KPI.
- My Projects: loads EXEC-<div> for every R&D division and BIZ-<div> for every business division (both written:
  a reading, a % key result or a milestone step posted here saves to the objective's own document), and SPEC-<div>
  for every R&D division (read-only, quiet). Never writes `portfolio`. autoPass on for both kinds (a reading posted
  here can pass a gate in either), prefs off. Since November 9 also loads and writes `orders` (Needs you: an
  approval or a step the viewer is asked to mark). APP_LIVE_READY reads `view=owned|team` and
  `quarter=all|later|active|<quarter>` (December 7: the page opens on the current quarter, which `active` names;
  `later` is this quarter and later).
- Orders (November 15): loads EXEC-<div> for every R&D division, BIZ-<div> for every business division (read-only),
  SPEC-<div> for every R&D division (read-only; Add order's Product spec check) and `orders`. Writes `orders` and
  EXEC-* (an order's change that passes a gate, through the gates module's auto-pass and ORD.sync, saves the
  delivering objective's document in the same save, as My Projects does); never `portfolio`, BIZ-* or SPEC-*. quiet:
  every document but `orders`, so only another editor's change to the orders is said. autoPass on, prefs on since
  November 18: Ship Out Samples' and Ordered and shipped's views, area `ordersApp` (keys `ship`, `shipCols` and
  `table`, only what differs from the default: sort levels `[{ k, dir }]`, the group, folded groups `{ all, x }` by
  hash, Show; `shipCols` the columns shown, in order; a `ship` saved in the first form, with `cols`, `sort` and `dir`,
  is read and moves over on the next change); a change the broker hasn't confirmed waits in the browser
  (`rd_orders_views`) and goes again from APP_PREFS_READY; signed out, the browser keeps them. A Ship Out Samples
  cell changed in place (November 19) is a change to `orders` like any other (merged on a 412); rich production notes
  are the line's `made.notes` with their marks, saved as before; how a line was made (December 2) is the line's
  `made.build`, `tapes`, `units` and `noteFrom`, in the same save of `orders` (since December 2, canvas row 9, a decal press is
  `build.decal` { pres, presU, min, temp, aL, aW, aU, cL, cW, cU }, more presses `decal2`, `decal3` … alike, all additive;
  a `decal.psi` saved before reads as a pressure in psi(g) and is saved so on the line's next update). A completed order corrected (November 19) is one save
  of `orders`, with a line in the order's history and one in the document's log of corrections (`corrections`, merged
  on a 412 as the log of deletions is: both sides' lines kept); Execution's documents only when its PO number changed
  and a key result step there was named with the old one. An order added names its units (November 19) in the same
  save of `orders`: its lines' names and its customer's count (`numbering.customers[key].sn`, additive); two pages
  naming units for one customer at once merge on a 412 with the later page's names moved to the customer's next, its
  history and the notice saying so. Naming older orders' units from Settings (December 1) is one save of `orders`:
  the lines' names, each order's `serials` and history line, each customer's count and `numbering.snOlder`
  (additive); a technical update saving an older order's names as Settings names them merges the same way. Renumbering by
  customer (November 19) is one save of `orders`, with Execution's documents where a tile, gate or key result step
  is named with a number an order had; two orders added for one customer at once merge with the later page's on the
  customer's next number.
  APP_LIVE_READY reads `period=year|lastYear|quarter|lastQuarter|last12|all`, `type=<kind>`, `view=table|ship` and
  `order=<PO number or id>` (that order's sheet opens, by a number it had too; one not there is said in a toast).
NET warns in the console when a module changes a document the app may not write; the change is not saved.
```
APP_USAGE_TAB(C) -> string      // optional (November 30): the tab or sidebar page the page is on, a name from the
                                // code ('overview', 'gates', 'ship'); kit/usage.js counts a `tab` when it changes.
                                // Execution and Sales C.state.tab, Planning C.state.tab, My Projects the view,
                                // Orders C.state.oa_page, Product spec 'models'.
```
The Usage page (apps/usage, November 30) loads the roster and the documents read-only (writable: none; quiet), then
reads usage with its own key, never the broker token: GET /usage/settings, then GET /usage/days for 24 weeks to
today (`usLoad`); PATCH /usage/settings (keepDays 396 | 183 | 0, includeMe) and POST /usage/forget {email} from
Settings. The key is kept in this browser (`rd_usage_key`) only after it opened usage; a 401 forgets it and shows the
key screen; a 503 says which of USAGE_DB and USAGE_KEY the broker lacks. APP_LIVE_READY reads `page`, `person` and
`app`. The portal is a seventh app there (`portal`): its tabs by their names, its actions under Actions, its analyses
run in place of saves, a line saying everyone signs in to it (with any minutes counted without a name, which are
from before its sign-in, December 3), and a link to it at its own address.
The time resolution (December 1) is the broker's setting `resolution` (15m | 30m | 1h | day | month; PATCH
/usage/settings, then `usLoad` again): finer than a day, `usLoad` also reads GET /usage/slots for the quarter hours of
the longest period and the one before, to the one in progress; by the month, GET /usage/days for twelve months from
the first of the month a year before. Each window ends at the last whole unit before the load (`D.usage.at`), on the
local clock (`off`, minutes east of UTC then). A broker without `resolution` in its settings is from before: Day, and
the Settings choice is disabled. No quarter hours at all, finer than a day: a note says so.
As the counts come in (December 3, `usRefresh`): every minute while the page shows (setInterval 60 s, skipped while
hidden), at once on visibilitychange to shown, and from Refresh, GET /usage/settings, GET /usage/days for the last three
days (from two days before today: the broker takes no older count) and, finer than a day, GET /usage/slots for their
quarter hours, put in place of what was loaded for them (USG.freshen); `D.usage.at` moves on, and the figures are
worked out again only when the rows or settings changed or a unit closed (USG.edge). A failure keeps the figures and
says "Not updated since"; a 401 forgets the key, as on loading; a resolution changed elsewhere runs `usLoad` again.

## Settings in live builds
- Hide every simulation (offline / teammate / conflict / slow or failed loads / "Restore the sample data" /
  sample build text). Keep real things: theme, read-only preview, present mode, link builders, export/import.
- Broker section: the token field saves with `NET.saveToken(C, token)` (stored in rd_broker_token, then a
  reload); "Load from the broker" calls `NET.reload(C)`; show `NET.info(C)` (loaded?, last loaded time,
  offline, unsaved changes count). Never display the token itself.
- Hub sign-in section: the fixed picker plus its hint (already from C.viewerVM()).
- Appearance: help's switch (Describe buttons on hover, `mods/help` slot help-appearance) in every app's Settings,
  kept in `rd_help_cards` (December 8; Planning, Orders, Product spec and the Usage page December 9), and beside it
  the item cards' own (Show a summary when resting on an item, December 9), kept in `rd_item_cards`.

## Rules
- Do not change module files unless the live flavour needs it, and keep sample behaviour identical.
- Never write a document the live app does not write; never write on load except NET's own auto-pass.
- Sales "Recover stranded data" (live): write this division's document FIRST and the source only after that
  succeeded (today's bug: the source was emptied even when the target write failed). Use NET.flush, NET.get,
  NET.putAs, NET.adopt (kit/net.js) so the order is explicit; report per objective.
- Run every existing suite (bash test/run_all.sh after python3 build.py) and the fuzz test; add tests for
  your live behaviour where the sample harness can reach it (LIVE is false there, so pure helpers only).

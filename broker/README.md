# The R&D broker

The FastAPI service on Railway that keeps the JSONBin master key server-side for the R&D apps, the Hub and the
Analysis Portal's sign-in. Its settings: `env.example`. Its tests: the repo root's `*.test.py` (`python3 sweep.py`)
and `calm/test/live/e2e.js`.

## Speed (December 9, 2026)

Answers over 1 KB go compressed (`GZipMiddleware`) to a client that asks, as browsers do; a client that doesn't ask
(urllib, scripts) gets them as before. The documents are JSON and shrink about 8 times: Planning's open reads about
0.8 MB of them. CORS lets a browser keep a preflight's answer for 2 hours (`max_age=7200`, Chrome's limit; it was 10
minutes): every page request carries the token, so each new address costs a preflight round trip. The measurements:
the project doc claude/performance-audit.md. Checked by `broker/test_auth_gate.py` and the e2e's Speed section.

Since December 27 (claude/efficiency-audit.md, E-2) a document's compressed answer is made once for each version and kept,
and the team list (`GET /roster`) is answered from what this service keeps: after five minutes the users bin is read again
behind the answer, and one read within the last day serves when JSONBin can't be reached. The Hub's own changes to people are
kept as they are written, so only one made in the bin by hand comes late: with the second page opened after those five
minutes. Who may do something is still checked against the list as before.

## Room for each document (December 27, 2026)

JSONBin takes 1,000,000 bytes for a record. A document that would need 700,000 or more is stored compressed: the record then
has `packed` (gzip in base64, like the portal's list) in place of `doc`, its version and time beside it as before. A
division's document gets about seven times smaller. Nothing changes for the pages, and one that gets small again is stored as
it always was. In `broker_patch.py`: `ROOM`, `PACK_AT`, `NEAR`, `_to_store`, `_from_store`.

- **How much is left:** Planning > Settings > Storage, for the CTO and the CEO, from `GET /storage` (the broker token): each
  document's bytes as stored, and without the compression. `/health` says `storage: {limit, docs, near, refused}`: `near`
  names the documents over 700,000 bytes even so, `refused` those whose last save JSONBin turned away.
- **A save storage doesn't take** answers 502 with `reason: "storage write failed"`, JSONBin's own status in `cause`, whether
  it was `refused` or only didn't answer, and the `bytes` it would have needed. The page says so, keeps the change and
  sends it again.
- **Going back to a broker from before December 27** is safe while no document is packed. It can't read one that is: it
  answers 500 for it, and writes nothing over it.

## Nightly backups (December 22, 2026)

A copy of every document each night at 09:00 UTC (2 AM in Boise), on this service's Railway volume: the plan, the
Gantt view, the orders and each division's documents, with the roster (names and roles, no PINs). About 0.1 MB a night
at November's size. Every night's copy is kept for 30 nights, then each month's first for a year. The rules:
`backup_store.py`. The routes and the nightly run: `backup_routes.py`.

- **Turning them on:** nothing to set when a volume is attached. They go in its `backups` folder. `/health` then says
  `backups: {on: true, volume: true, last: "2026-12-23", failed: false}`; the first copy comes about 3 minutes after a
  deploy. `on: false` means the service has no volume: attach one with the mount path `/data`, and deploy again.
- **A night that fails** (JSONBin away, a full volume) is tried again after 10, 20, 40 and then every 60 minutes.
  `/health` says `failed: true` meanwhile, and Planning tells the CTO and the CEO.
- **Putting a document back:** Planning > Settings > Backups, for the CTO and the CEO. It shows what would change, and
  keeps a copy of everything as it stands first. Once the Hub signs people in through this broker, the broker checks
  the role itself (the page sends the Hub sign-in as `X-Hub-Session`).
- **Without the page:** download a copy there, or with `railway volume files download /backups/2026-12-23.zip
  ./2026-12-23.zip`. Unzip it and run `python ops/backup_docs.py --restore DIR` (what it would do), then with `--yes`.

## Scores over time (December 23, 2026)

Every score as each night ended, for the lines in Planning, Execution, Sales and My Projects. Minutes after a night's
copy is taken, `score_routes.py` works its scores out with `rdcore.js`, the engine the pages load, and keeps them in
`scores.db` on the volume: about 2 KB a night, for good. What is kept: `score_store.py`. How the engine runs here:
`score_engine.py` (a process of its own for each night, through the `quickjs-ng` package in `requirements.txt`).

- **Turning it on:** nothing to set. It needs the volume and the nightly backups above. `/health` says
  `scores: {on: true, nights: 1, last: "2026-12-22", failed: false}` about 3 minutes after a deploy: the last night that
  ended, from its copy, and any older copy still there. `on: false` says why in `why`; the pages then draw no lines.
- **A night's numbers never change.** A target edited or a rule changed later moves today's score, not last month's. So
  a change to the engine that moves scores shows in the lines as a step on the day it is deployed.
- **A night that fails** is tried again after 10, 20, 40 and then every 60 minutes, for as long as its copy lasts.
  `/health` says `failed: true`, and Planning's Overview names the night.
- **`rdcore.js` here and in the repo root must be the same file** (`build.py` copies it): deploy both together, or the
  night's number and the page's won't agree.
- **Nights from before the copies began**, from folders made with `ops/backup_docs.py`:
  `railway run python ops/score_backups.py backup-20261015-092941 backup-20261109-164311` says which nights they stand
  for; with `--yes` it adds them. A night that is there already stays as it is.

## Objectives that follow the Analysis Portal (December 23, 2026)

An objective in Execution can follow the portal: every sample its people analyze in its quarter gives its values to the
KPIs that follow it. When the portal stores a sample, or someone claims, corrects or removes one, the portal's server says
so with `POST /portal/samples`. The broker then works out which samples count and what each KPI and stage-gate reads, with
`rdcore.js`, the engine the pages load, and writes it as readings: one more version of the division's document, which open
pages pick up like anyone's. The answer says what each sample counts toward, for the line the portal shows under it.
The route and the runs: `portal_routes.py`. How the engine runs here: `score_engine.py`.

- **Turning it on:** nothing new to set. It needs `ANALYSIS_INDEX_BIN`, the portal's list, which Connect data reads too, and
  `SIGNIN_TOKEN`, the secret the portal's sign-in already shares with this service. `/health` says
  `portal: {on: true, tells: true, follow: 2, last: "…", failed: null}`: `follow` is how many objectives follow it, `tells`
  whether the portal can say when a sample is stored. `on: false` says why in `why`.
- **It also runs by itself:** a moment after a page saves something the samples depend on, after a deploy, and at 09:00 UTC
  every night, before the copy. So a sample the portal couldn't tell of (its server restarting, or a portal from before
  December 23) is in by the next morning. A run with nothing to change writes nothing.
- **A list it can't read changes nothing.** One that is empty, or from a portal this broker doesn't know, never takes a
  sample out. `/health` says why in `failed`, and it is tried again after 10, 20, 40 and then every 60 minutes.
- **The portal packs its list** once it is large (`packed`, gzip in base64). Since December 23 this broker unpacks it, for
  the pages too: before, Connect data found only the samples beside the packed ones.
- **Who may:** the objective's owners, its division's lead, the CTO and the CEO set what follows and how. Whoever analyzed or
  claimed a sample may leave it out too (`activity_rules.py`, the rule `portal`; in a locked plan, `lock`).
- **In the history** such a change is the Analysis Portal's, by whoever analyzed the sample.
- **`rdcore.js` here and in the repo root must be the same file,** as for the scores.

## Who changed what, and who may (December 22, 2026)

Every save (`PUT /state/{doc}`) carries the person's Hub sign-in as `X-Hub-Session`. The broker reads who that is in the
users bin, checks that they may make each change by the rules the pages follow, and keeps what changed: who, when, in
which app, and the records a save touched, before and after. The rules: `activity_rules.py`. What is kept:
`activity_store.py`. The routes, and what a save is answered: `activity_routes.py`.

- **Turning it on:** nothing to set when a volume is attached and the Hub signs people in here (`HUB_SESSION_SECRET`,
  `USERS_BIN`). The history goes in `activity.db` on the volume, a few MB a year at today's size, and nothing is ever
  removed from it. `/health` says `activity: {on: true, rules: "trial", failed: null}`. `on: false` means no volume: the
  pages then show no history, and the rules can't be turned on.
- **The rules start on trial.** Every save goes in, also one nobody is signed in for, and what a rule would have stopped
  is noted. The CTO or the CEO turns them on in Planning > Settings > Who may change what, and can go back to the trial
  there at any time. Once on, a save that breaks a rule changes nothing (403, naming what and who may), and one with no
  sign-in is asked for one (401; 426 for a page from before December 22, which can't ask).
- **Nobody is held up by the checking.** A document the rules can't make sense of is saved and listed as unchecked. When
  JSONBin can't give the users, the copy from earlier in the day does. A history that can't be written stops no save:
  `/health` says why in `failed`.
- **Who sees it:** an objective's history goes to its owners, its division's lead, the CTO and the CEO; an order's, to
  those of the objectives that take and deliver it; everything, and the rules, to the CTO and the CEO.
- **A rule changed on the pages changes here too.** `calm/test/rules.js` asks both the same questions, and
  `cd calm && node test/run_all.js --rules` puts every change the page suites make to these rules, as whoever made it.
- **It only holds while nothing else can write the bins.** Anyone with the old JSONBin master key can still change a
  document past the broker: see "Retiring the old JSONBin key" below.
- **Scripts:** `ops/backup_docs.py --restore` signs its saves as the CTO, so run it with `railway run` (it needs
  `HUB_SESSION_SECRET`). They are listed as a maintenance script's.

## The Hub's sign-in (December 3, 2026)

The Hub page holds no JSONBin key and never sees a PIN hash. It signs in with `POST /hub/signin` and sends the
broker's signed token with every change after that. The broker checks PINs with the same wrong-PIN counts as the
portal's sign-in, and makes every change to the users bin (`USERS_BIN`) and the Hub settings bin (`HUB_CONFIG_BIN`),
one at a time. The routes and their answers: `hub_routes.py`. The rules: `hub_store.py`.

Settings on this service: `HUB_SESSION_SECRET` (a long random value, 32 characters or more; changing it signs
everyone out of the Hub) and `HUB_CONFIG_BIN` (the id the Hub page used to carry as `hubConfigBinId`), besides
`USERS_BIN`, `JSONBIN_MASTER_KEY`, `BROKER_TOKEN` and `SIGNIN_TOKEN`. `/health` shows `hub: {signin, settings}`.

## First admin

Only for a users bin with nobody in it: the Hub then says "No accounts yet". From a checkout of this repo:

1. `railway link`, and pick this broker's service (once).
2. `railway run python ops/hub_first_admin.py` (add `--email name@celadyne.com` to skip the first question).
3. Type the email, then a PIN of 6 to 12 digits twice. The script hashes it the Hub's way and saves one admin.
4. Sign in at the Hub with them.

`railway run` gives the script this service's `JSONBIN_MASTER_KEY` and `USERS_BIN`, so neither goes in a file or your
shell history. If anyone is in the bin already, it stops and changes nothing: add people from the Hub's
Settings › Users instead.

## Retiring the old JSONBin key (December 2026)

Until now the Hub page carried the account's master key, so anyone who opened the page could read and write every
bin in the account, and read the broker token from the Hub settings bin. Taking the key out of the page doesn't
retire it, because it is in the Hub repo's history. In this order:

1. Deploy this broker with `HUB_SESSION_SECRET` and `HUB_CONFIG_BIN` set, and check that `/health` says
   `hub: {signin: true, settings: true}`.
2. Deploy the new Hub `index.html`. Everyone signs in once more.
3. The same day, retire the key: regenerate the master key on JSONBin's API Keys page if it offers that, or move the
   bins to a new account. Set the new key as `JSONBIN_MASTER_KEY` here, and as `JSONBIN_API_KEY` on the portal if it
   used the same one. Change `BROKER_TOKEN` here too: the Hub hands the new one to everyone who signs in, and an app
   opened from the Hub gets it in its link (a bookmarked app needs opening from the Hub once).
4. Reset every PIN from the Hub (Settings › Users › Reset PIN) and hand the new ones out in person: anyone with the
   old key could read every stored hash, and a 6-digit PIN falls to guessing offline.
5. Look over the list for people or admins you don't recognize.

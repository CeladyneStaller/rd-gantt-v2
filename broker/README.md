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

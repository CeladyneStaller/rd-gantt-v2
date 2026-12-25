# port: an objective that follows the Analysis Portal

December 23 (N-6; Corey's choices K-1 to K-8, all A: `claude/portal-kpis.md`). New, not in today's app. The rules are the engine's
(`rdcore.js`, `RD.portal`), used by the pages and by the broker (`broker/portal_routes.py`), so both get the same answer.

| What | Where |
|---|---|
| Follow the portal: whose samples, which quarter, which cell build, how KPIs get their values, what each KPI and gate target reads, with the score it would give before saving | `port.rule` (`slot-sheets.html`), from Key results and Samples |
| A portal value proposed for each KPI by its name, unit and conditions | `RD.portal.guess`, `draftOf` |
| One value read two ways, each with its own target (+); values also measured on these samples | `readRow`, `asRule`, `port.rule` |
| A gate's targets hold to the same samples, or each to its own | `gate.ownSamples`, the sheet's checkbox |
| Every sample that counts, what each measured, the score on it alone, what the objective reads now | `samples` slot, `tabVM` |
| One sample, Best of each, Statistics, each with its score | `ways`, `part-modes.html` |
| New samples marked; one far from the rest pointed out, never dropped | `RD.portal`, `tabVM` |
| Leave a sample out with a reason, count it again, pin one | `leave`, `back`, `setMode` |
| Which don't count, and why; others' samples that would | `tabVM` |
| A KPI's samples in any KPI table, the ones it reads marked; newest, all, or picked by hand | `kpiRow`, `mods/kpi/part-drawer.html` |
| A line on Key results and Stage-gates; what passed a gate | `krLine`, `gateLine`, `mods/gates` |
| My Projects: every sample you analyzed this quarter, and where it went | `mine-port` slot, `mineVM` |
| In a locked plan, a change of what counts is a revision with a reason; leaving out, pinning and picking aren't | `change`, `saveSet`, `mods/plk` (`portDiff`) |
| Stop following: each KPI keeps the value it has | `stopAsk`, `RD.portal.stop` |
| The portal's list still coming, unreadable, or not set up on the broker | `listState`, `part-wait.html` |
| Who changed what: the rule, samples left out, which sample a KPI reads now | `mods/act` (`actPortal`) |

Tests: `test/portal.js` (the rules, with mutants), `test/sc_port.js` (the pages), `test/plan_versions.js`, `test/rules.js`,
`portal_broker.test.py` and `activity_broker.test.py` (the broker), `test/live/e2e.js` (the real pages with the real broker).

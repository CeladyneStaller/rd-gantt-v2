/* mods/xokr: the words of layered OKRs in Execution and Sales: what an objective sits under, and what counts toward a key result (CONTRACT.md §10). */
HELP.words({
  'xokr.loose': { label: 'Not linked yet', does: 'An objective that sits under this one but doesn’t count toward a key result yet. Open it to link it.', page: 'krs', group: 'Objectives under it', where: 'Under a key result that objectives below it count toward: open its row.' },
  'xokr.part': { label: 'What counts toward it', does: 'Open the objective, or its KPI, that counts toward this key result.', page: 'krs', group: 'Objectives under it', where: 'Under a key result that objectives below it count toward: open its row.' },
  'xokr.relink': { label: 'Change link…', does: 'Change which key result an objective under this one counts toward, or how it counts.', who: 'okr', page: 'krs', group: 'Objectives under it', where: 'Under a key result that objectives below it count toward: open its row.' },
  'xokr.putUnder': { label: 'Put it under another objective…', does: 'Make this objective count toward another one’s key result, either directly or through its KPIs. Planning and the Hub show the layers.', who: 'okr', page: 'overview', group: 'The objective' },
  'xokr.up': { label: 'The objective above', does: 'Open the objective this one counts toward.', page: 'overview', group: 'The objective' },
  'xokr.changeLink': { label: 'Change link…', does: 'Change which objective this one sits under, or how it counts toward it.', who: 'okr' },
  'xokr.seeKrs': { label: 'See key results', does: 'Open the Key results tab, where each key result shows what counts toward it.' }
});

/* mods/trend: the words of scores over time (CONTRACT.md §10; December 23). The guides, capability lines and exercises are
   in apps/plan/help.js, apps/exec/help.js and apps/mine/help.js. */
HELP.words({
  'trend.since': { label: 'Change since', does: 'Compare today’s scores with a week ago, four weeks ago or the quarter’s first day. Every change on this page follows your choice, and it’s remembered. When that night wasn’t recorded, the nearest one stands in and its date is shown.',
    page: 'overview', group: 'Scores over time', find: 'trend, over time, since last week, change, progress, compare, line, chart, history of scores, what moved' },
  'trend.row': { act: 'Click to open', label: 'An objective in What moved', does: 'Open its details, where its score over time comes first. What went down is at the top of the list, then the largest rises, then first scores.', page: 'overview', group: 'Scores over time' },
  'trend.quarter': { label: 'Which score', does: 'Draw the division’s score for one quarter’s objectives, or its overall score across every quarter. The objectives under the line follow.' },
  'trend.obj': { label: 'An objective', does: 'Open its details, with its own score over time.' },
  'trend.open': { label: 'Score over time', does: 'See this objective’s score each night since it began, and every change to it: the key results that moved, and the readings behind them.', page: 'overview', group: 'The objective', find: 'trend, over time, since last week, history of the score, why did the score change, line, chart, progress',
    plan: { label: 'See every change', page: [], where: 'An objective’s details, under its line' } }
});

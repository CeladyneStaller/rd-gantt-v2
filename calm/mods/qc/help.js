/* mods/qc: the words of closing a quarter: the sheet, and Planning's panel (CONTRACT.md §10). The buttons in Execution's
   sidebar and on the two objectives' pages are apps/exec/help.js's. */
HELP.words({
  /* the sheet */
  'qc.outcome': { act: 'Click to choose; click again to undo', label: 'How it ended', does: 'Achieved or abandoned ends it. Continue closes it too, and starts a new objective in the current quarter with what’s left: the key results you tick, and the stage-gates, orders, tiles and RAID entries that aren’t finished.', who: 'owner' },
  'qc.save': { label: 'Close the quarter', does: 'Record each chosen objective’s score as the quarter’s result and close it. The ones you haven’t chosen stay open. An ended objective can be reopened; a continued one can be taken back.', who: 'owner' },

  /* Planning's Overview */
  'qc.panelClose': { label: 'Close the quarter', does: 'Close this division’s quarter: say how each objective still open from it ended, or continue it in the current quarter. Each one’s score is recorded as that quarter’s result.', who: 'admin',
    find: 'end of quarter, quarter end, roll over, carry over, continue an objective, next quarter', page: 'overview', group: 'The quarter that’s over', exec: { page: [] }, sales: { page: [] } }
});

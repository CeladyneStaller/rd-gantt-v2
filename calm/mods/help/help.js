/* mods/help: the words of the help module's own buttons, and the shared ones every folder may use (ui.*):
   Close, Cancel, Back, Done, Save, Dismiss, Move up and Move down (CONTRACT.md §10). More actions is each folder's
   own (raid.more, fmea.more), since what it holds differs. */
HELP.words({
  'ui.close': { label: 'Close', does: 'Close this panel. What you saved stays saved; if you changed something without saving, it asks first.' },
  'ui.cancel': { label: 'Cancel', does: 'Close this without saving what you changed here.' },
  'ui.back': { label: 'Back', does: 'Go back to the panel underneath, with what you typed there kept.' },
  'ui.done': { label: 'Done', does: 'Close this panel. What you changed here is already saved.' },
  'ui.save': { label: 'Save', does: 'Save what you changed here and close the panel.' },
  'ui.dismiss': { label: 'Dismiss', does: 'Hide this message.' },
  'ui.up': { label: 'Move up', does: 'Move this one place up the list.', off: 'It’s already at the top.' },
  'ui.down': { label: 'Move down', does: 'Move this one place down the list.', off: 'It’s already at the bottom.' },

  'help.open': { label: 'Help', does: 'What every button on this page does, step-by-step guides, what’s new and what this app can do. A dot means something changed since your last visit.' },
  'help.news': { label: 'See what’s new', does: 'Open What’s new in Help: the changes since your last visit, newest first.' },
  'help.newsDismiss': { label: 'Dismiss', does: 'Hide this until the next update. The notes stay in Help › What’s new, and the dot on Help goes too.' },
  'help.more': { label: 'Help for this page', does: 'Open Help on this page, at this button: every button here with what it does, and the page’s guides.' },
  'help.stop': { label: 'Stop describing buttons', does: 'Turn these cards off in this browser. Icon buttons still show their name, and Settings › Appearance turns the cards back on.' },
  'help.undo': { label: 'Undo', does: 'Turn the cards back on.' },
  'help.cards': { label: 'Describe buttons on hover', does: 'Turn the cards that describe each button on or off. Kept in this browser, for every app of the R&D suite.' },
  'help.cardsOn': { label: 'Turn on', does: 'Turn the cards that describe each button back on in this browser.' },
  'help.items': { label: 'Show a summary when resting on an item', does: 'Turn the cards that summarize an objective, a key result, a KPI, a gate, a tile and every other item on or off. Kept in this browser, for every app of the R&D suite.' },
  'help.itemStop': { label: 'Stop showing summaries', does: 'Turn off the cards that summarize items, in this browser. Buttons still describe themselves, and Settings › Appearance turns the summaries back on.' },
  'help.itemUndo': { label: 'Undo', does: 'Turn the item summaries back on.' },
  'help.sec.page': { label: 'This page', does: 'What this page is for, every button on it with what it does, and its guides.' },
  'help.sec.guides': { label: 'Guides', does: 'Step-by-step walk-throughs of real jobs, each step ticking as you do it.' },
  'help.sec.news': { label: 'What’s new', does: 'What changed in this app, newest first. A dot means something changed since your last visit.' },
  'help.sec.caps': { label: 'Capabilities', does: 'Everything this app can do, by area, with who can do it and since when.' },
  'help.guideStart': { label: 'Start guide', does: 'Start this guide. A card points at each button in turn and ticks each step as you do it, on your real data.' },
  'help.showMe': { label: 'Show me', does: 'Close Help, go to the button and ring it for a few seconds.' },
  'help.capsAll': { label: 'Everything', does: 'List every capability of this app.' },
  'help.capsMine': { label: 'What I can do', does: 'List only what you can do, as you’re signed in.' },
  'help.back': { label: 'Back to help', does: 'Clear the search and go back to the section you were on.' },
  'help.guideStop': { label: 'Stop the guide', does: 'Close the guide. What you already did stays done.' },
  'help.guideShow': { label: 'Show me', does: 'Go to the button for this step and ring it.' },
  'help.guideAll': { label: 'All guides', does: 'Close this guide and open the list of guides in Help.' },
  /* the practice copies (help's patch 2) */
  'help.practiceThis': { label: 'Practice this', does: 'Open this guide on the practice copy of the app, in a new tab: the sample data, where nothing is saved.' },
  'help.practiceCopy': { label: 'Open the practice copy', does: 'Open the practice copy of this app in a new tab: the sample data, exercises that tick themselves, and nothing saved.' },
  'help.startOver': { label: 'Start over', does: 'Put the sample data back as it was, and every exercise to do again. Only this practice copy changes.' },
  'help.openReal': { label: 'Open the real app', does: 'Leave the practice copy for the real app, on the real data.' },
  'help.exShow': { label: 'Show me', does: 'Go to the button this exercise starts with and ring it.' },
  'help.exFold': { label: 'Fold', does: 'Fold the list of exercises to its count, or show it again. They still tick themselves while it’s folded.' }
});

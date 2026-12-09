/* mods/kb: the words of the Kanban tab, its tiles and the board settings (CONTRACT.md §10). */
HELP.words({
  'kb.addBoard': { label: 'Add board', does: 'Start a board for this objective: the stages tiles move through, as columns, and swimlanes, each with its own day limit and deadline.', who: 'edit', find: 'new board, start a kanban board', page: 'kanban', group: 'The board' },
  'kb.board': { act: 'Click to switch to it', label: 'A board', does: 'Switch to this board. An objective can run several.', page: 'kanban', group: 'The board' },
  'kb.addTile': { label: 'Add tile', does: 'Add a tile to the backlog. It waits there, with no clock running, until it moves into a stage.', who: 'edit', find: 'new tile, add a task, add work', page: 'kanban', group: 'The board' },
  'kb.configure': { label: 'Configure', does: 'Change this board’s name, its stages and its swimlanes, with their day limits and deadlines.', who: 'edit', page: 'kanban', group: 'The board' },
  'kb.delBoard': { label: 'Delete board', does: 'Delete this board and its tiles. You’re asked first, with what goes.', who: 'edit', page: 'kanban', group: 'The board' },
  'kb.doneMenu': { label: 'Finished tiles', does: 'Choose how long finished tiles stay in the last column, and whether they show as cards or compact rows. Only your view changes, and it follows you when you’re signed in.', page: 'kanban', group: 'Swimlanes and tiles' },
  'kb.laneAdd': { label: 'Add tile to this swimlane', does: 'Add a tile in this swimlane. It takes the swimlane’s day limit and deadline.', who: 'edit', page: 'kanban', group: 'Swimlanes and tiles' },
  'kb.tile': { act: 'Click to open', drag: 'drag to move', label: 'A tile', does: 'Open the tile to rename it, assign it, or pick its stage or swimlane. You can also drag the tile itself to another stage.', find: 'move a tile, assign a tile, change a tile’s stage', page: 'kanban', group: 'Swimlanes and tiles' },
  'kb.older': { label: 'Older finished tiles', does: 'Show or hide the finished tiles older than the window you picked.', page: 'kanban', group: 'Swimlanes and tiles' },
  'kb.doneOpt': { label: 'A window or a style', does: 'Show finished tiles from this window, or in this style. Only your view changes.', page: 'kanban', group: 'Swimlanes and tiles' },
  'kb.backlog': { label: 'Backlog', does: 'Show or hide the backlog: tiles waiting to start, by swimlane.', page: 'kanban', group: 'The backlog' },

  /* a tile's sheet */
  'kb.tileOwner': { label: 'A person', does: 'Assign the tile to this person. It shows on their My Projects.', who: 'edit', off: 'Read-only view: open the app without ?readonly to change it.' },
  'kb.tileUnassigned': { label: 'Unassigned', does: 'Leave the tile with nobody assigned.', who: 'edit', off: 'Read-only view: open the app without ?readonly to change it.' },
  'kb.tileDel': { label: 'Delete tile', does: 'Delete this tile. You’re asked first.', who: 'edit' },
  'kb.tileSave': { label: 'Save tile', does: 'Save the tile: its name, who it’s assigned to, its stage and swimlane. Moving it to another stage starts that stage’s clock.', who: 'edit' },

  /* the board's settings */
  'kb.stageDel': { label: 'Delete stage', does: 'Delete this stage, with any tiles in it, for everyone. You’re asked first, with how many tiles go.', who: 'edit' },
  'kb.stageAdd': { label: 'Add stage', does: 'Add a stage at the end of the board: a column tiles move through.', who: 'edit' },
  'kb.laneDel': { label: 'Delete swimlane', does: 'Delete this swimlane, with any tiles in it (the backlog’s too), for everyone. You’re asked first, with how many tiles go.', who: 'edit' },
  'kb.laneAddCfg': { label: 'Add swimlane', does: 'Add a swimlane: a row across the stages, with its own day limit per stage and deadline.', who: 'edit' },
  'kb.cfgDel': { label: 'Delete board', does: 'Delete this board and its tiles. You’re asked first, with what goes.', who: 'edit' }
});

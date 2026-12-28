/* mods/bak: the words of the nightly backups: Planning's Settings, its Overview's line, the list and one backup
   (CONTRACT.md §10). Their guide, capability lines and exercise are apps/plan/help.js's. */
HELP.words({
  'bak.open': { label: 'See backups', does: 'List the backups, newest first, with what had changed in each. Open one to see what would change if it went back, or download it.', who: 'admin',
    page: 'overview', group: 'Around the page', open: 'plan.settings', find: 'backup, restore, undo, deleted by mistake, get back, recover, earlier version, lost work, download the data, export everything' },
  'bak.take': { label: 'Back up now', does: 'Copy every document as it stands now, besides tonight’s. Worth doing just before a big change, like closing a quarter. Kept for 30 days.', who: 'admin',
    page: 'overview', group: 'Around the page', open: 'plan.settings', find: 'backup, save a copy, before a big change, snapshot',
    off: 'Wait until the backup under way is taken. In the read-only view nothing can be backed up.' },
  'bak.all': { label: 'Show all', does: 'List every backup there is: the last 30 nights’, then one a month for a year.', who: 'admin' },
  'bak.openCopy': { label: 'Open', does: 'See which documents have changed since this backup, and what putting them back would do. Opening changes nothing.', who: 'admin' },
  'bak.file': { label: 'Download', does: 'Save this backup to your computer: a .zip with every document as it was that night, and the names and roles. No PINs and no keys are in it.', who: 'admin',
    off: 'Wait until the one under way is done.' },
  'bak.sizes': { label: 'Show each document', does: 'List how much room each document takes in the broker’s storage, the largest first. One that is getting full says so here.', who: 'admin',
    page: 'overview', group: 'Around the page', open: 'plan.settings', find: 'storage, size, how large, getting full, room left, 1 MB, JSONBin, compressed, can’t save' },
  'bak.more': { label: 'Show more', does: 'List everything that would change in this document.', who: 'admin' },
  'bak.again': { label: 'Try again', does: 'Ask the broker again, and work out what would change.', who: 'admin' },
  'bak.restore': { label: 'Restore', does: 'Put the ticked documents back as they were, for everyone. A backup of everything as it stands now is kept first, so this can be undone the same way.', who: 'admin',
    where: 'Settings › See backups › Open on one, then tick a document.' }
});

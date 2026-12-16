/* mods/pex: the words of Planning's Export image (December 11). Exporting writes nothing: everyone who sees the Gantt
   can export it. Its button on the Gantt's toolbar is pgt.export (mods/pgt/help.js). */
HELP.words({
  'pex.aud': { label: 'Who it’s for', does: 'General: a roadmap with a lane per initiative and status in words. Technical: every row, with owners, dates, slip and scores.', page: 'gantt', group: 'Export image' },
  'pex.clearPicks': { label: 'Clear', does: 'Untick every division, product and model: the image covers everything the Gantt shows.', page: 'gantt', group: 'Export image' },
  'pex.matchGantt': { label: 'Match the Gantt', does: 'Tick what the Gantt’s Division and Product filters show, as when the dialog opened.', page: 'gantt', group: 'Export image' },
  'pex.min': { label: 'Minimum', does: 'The smallest text you want on the page, in points. A roadmap keeps to it: smaller words are raised, a label too long for its bar sits beside it, and if the page can’t hold it all, the least needed words give way, as the preview says. A technical image is flagged. Slides and shapes keep one minimum, paper another.', page: 'gantt', group: 'Export image' },
  'pex.scale': { label: 'Scale', does: 'Fill lays the chart out to fill the slide, page or shape edge to edge, its text growing or shrinking to suit; Fit keeps a slide’s text size and shrinks only if it must.', page: 'gantt', group: 'Export image' },
  'pex.tent': { label: 'Tentative goals', does: 'Leave tentative goals out of the image, include them hatched, or show only them, each in its initiative’s lane.', page: 'gantt', group: 'Export image' },
  'pex.level': { label: 'Rows', does: 'How deep the technical image goes: initiatives, objectives, or all their work.', page: 'gantt', group: 'Export image' },
  'pex.size': { label: 'Size', does: 'A slide, a Letter or A4 page, as tall as the rows need, or Custom: any width to height, from 4:1 to 1:2, with the chart laid out for it.', page: 'gantt', group: 'Export image' },
  'pex.initDates': { label: 'Dates', does: 'Its whole timeline: all of the initiative, whatever the Gantt’s Timeframe, Quarter filter and Active only show. The Gantt’s timeframe: only what the Gantt shows now.', page: 'gantt', group: 'Export image' },
  'pex.colors': { label: 'Colors', does: 'Color, or black and white for printing: status then shows as patterns, icons and words.', page: 'gantt', group: 'Export image' },
  'pex.fmt': { label: 'File', does: 'PNG for slides, email and chat; SVG for design tools; PDF through your browser’s print dialog, in a new tab.', page: 'gantt', group: 'Export image' },
  'pex.copy': { label: 'Copy image', does: 'Copy the image, to paste into a slide, an email or a chat.', off: 'Nothing to copy: the image is empty. Clear a filter or widen the Timeframe on the Gantt.', page: 'gantt', group: 'Export image' },
  'pex.download': { label: 'Download', does: 'Save the image as a file, named for its title and the plan’s date. For a PDF it opens the print dialog in a new tab.', off: 'Nothing to save: the image is empty. Clear a filter or widen the Timeframe on the Gantt.', page: 'gantt', group: 'Export image' }
});

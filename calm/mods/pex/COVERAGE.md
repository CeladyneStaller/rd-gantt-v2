# mods/pex: Export image (Planning's Gantt)

Built December 11, 2026 from the approved mockup (Design canvas "Planning: Gantt export"; claude/gantt-export.md).
Decided: E-1 lanes by initiative for a general audience, E-2 PDF through the print dialog, E-3 tentative goals left out
of a general image unless chosen; December 11: R-1 A a custom shape laid out at a slide's text size, T-1 A tentative
goals only; December 14: F-1 A Scale, Fill or Fit, F-2 A Fill by default on every size; M-1 A a minimum text size,
10 pt on a slide or shape and 8 on paper, M-2 A a warning only, M-3 A every word counts, and names or titles cut short
are flagged too (splitting a plan onto more slides was mocked up first and not taken); H-1 A and H-2 A the general image
holds the minimum, words giving way the least lost first, and the warning is left for a plan the page can't hold.

## The button and the dialog
- [x] "Export image" at the right of the Gantt toolbar's first row (mods/pgt/slot-gantt.html). Everyone who sees the
      Gantt can export, view-only people too: it writes nothing. Present mode hides it with the rest of the toolbar.
- [x] A dialog sheet (`pex.dlg`, widened to 1300 px): the options on the left, the image itself on the right, its file
      name and pixel size under it, and notes (shrunk to fit, tentative goals left out).
- [x] The subtitle says what the image holds: the Gantt's filters, Timeframe and Active only, or "the whole plan".
- [x] What it covers (December 11, X-1 to X-3 A): a tree, Division › Product › Model, a checkbox per row with the
      objectives it holds in view (greyed at none). The ticks stand in for the Gantt's Division and Product filters,
      starting from them; its Unit (which also limits the tree), Quarter and Status filters, Timeframe and Active only
      still apply. The most specific tick wins in its branch ("narrowed" on a division or product ticked above it);
      branches add up; nothing ticked is everything. Clear; Match the Gantt when the ticks differ from its filters.
      The subtitle, the line under the image's title and the hint name what's ticked. For the session only: never kept
      in this browser. The Gantt itself is untouched.
- [x] Who it's for: General or Technical, each with its own layout, options, title and size.
- [x] General: milestones, status in words, work running late, owners, the As of line.
- [x] Technical: rows (initiatives, objectives, all work), stage-gates, key result steps, boards, columns, slip,
      the As of line.
- [x] Tentative (each audience): Leave out, Include (hatched, as on the Gantt) or Only; general leaves them out and
      technical includes them by default; a choice kept as a tick before December 11 reads as Include, unticked as
      Leave out. Only says "tentative goals only" in the subtitle and the line under the title, and when none are in
      view the empty image says so.
- [x] Words: title, the line under it (written from the date and the filters until changed), Mark it confidential.
- [x] Size: Slide 16:9, Letter, A4, Fit the rows, Custom. Colors: Color, Black and white. File: PNG, SVG, PDF.
- [x] Custom: width : height boxes (0.1 to 99 each, starting at 2:3, one ratio for both audiences, kept with the other
      choices); shapes past 4:1 or 1:2 are drawn at the limit and the hint says so; its pixel size names the shape.
- [x] Minimum (December 14), for Slide, Letter, A4 and Custom (not Fit the rows): Off, 8, 10 or 12 pt; 10 for slides
      and shapes and 8 for Letter and A4 by default, each kept with the other choices; anything else stored reads as
      the default. The hint says what it does and the size here: every word at the minimum or more when held, else the
      smallest words' size, in points, and what they are.
- [x] Held (December 14, H-1 A and H-2 A; `pexHold`): a general image whose words come out under the minimum (every
      word counts: the drawing's smallest type, at the page's size, a custom shape's its PNG's) is laid out again with
      those words raised to it; the title and other larger words keep their size. A label too long for its bar sits
      beside it, the bar one line tall, packed so nothing touches; a name takes a third line before it's cut short.
      Words inside a bar keep 0.3 of their size under them (the font's descenders reach 0.215), owners in a given-way
      line's place too, so larger words never touch their bar's edge.
      Then, as far as needed: the spacing closed up (the As of tag goes; the key names its line), then words given way,
      the least lost first: the lanes' spans, the milestones' dates, both, the status words and dates on the bars (the
      icons and the timeline carry them), with the spans, with the dates, all three. Owners, when ticked, stay. Under
      Fill each step is laid out as narrow as it fits; under Fit at the page's own width. A note under the preview
      names what was left out. Steps keep every milestone label whole first; failing that, one with no room either side
      of its diamond is cut short and flagged, as on any image. A drawing whose words already meet the minimum (within
      0.05 pt), or with the minimum Off, comes out exactly as before; a technical image is never held.
- [x] The flags: a general image too big to hold its minimum even with all three left out is drawn as large as it
      fits (never smaller than it was), and an amber note under the preview says how small, what gave way, and what
      would help: each division alone, measured from its own held drawing as far as its ticks go, and given at the
      minimum when it holds it. A size under the minimum never reads as the minimum: to the half point, at most half a
      point under it (11.79 pt is "11.5 pt" under 12, not "12 pt"). A technical image is
      drawn as asked and flagged when its smallest words are under the minimum, with Fit the rows offered. A name or
      title cut short with "…" is flagged too (dates and owner lists trimmed to their space are not). The flags stand
      in for Fill's and Fit's percentage notes, and beside Download in place of the remembered line; Download and Copy
      always work (`PEX.rules`).
- [x] Copy image and Download (Download PNG, Download SVG, Save as PDF), off when there is nothing to show.
- [x] The choices are kept in this browser per person (`rd_gantt_export`), except the line under the title.

## Export timeline (December 15, claude/timeline-export-external-milestones.md, X-1 to X-4 A)
- [x] Opened from an initiative's details on the Gantt (`PEX.openFor(C, initId)`, the sheet's data `{ init }`), titled
      Export timeline: only that initiative, its objectives (with their work) and its milestones, for either audience.
- [x] What it covers names the initiative (its division, its planned months) in place of the tree, with Dates: Its whole
      timeline (the first choice, X-2 A) or The Gantt's timeframe; the hint says what each holds ("Q4 2026, as the Gantt
      shows it: 1 of its 3 objectives and 1 of its 2 milestones"). The choice is kept with the others (`initDates`).
- [x] Its whole timeline lifts the Gantt's Timeframe, Quarter filter and Active only (X-3 A); the Status filter and the
      paused, tentative and dropped settings apply either way; the Unit, Division and Product filters don't.
- [x] Its words: the title starts as the initiative's name (", full Gantt" for a technical audience) and a typed one lasts
      the session, per audience (`pex_it`); the file is named from it; the line under it names the division and its
      dates. An empty Gantt's timeframe says to choose Its whole timeline.
- [x] A general image of one initiative gives each objective a row of its own, in date order (X-4 A).
- [x] Export image itself is unchanged: an initiative is only ever chosen from its details.

## The images
- [x] General: a lane per initiative, grouped by division; objectives as bars with their name, status word and icon,
      and dates, wrapped to two even lines inside the bar when they fit, else beside it; bars packed into rows so no
      bar or words touch; milestones on lines above the bars, each label left or right of its diamond, no two touching;
      slip hatched with "now ends"; counts by status; the As of line under the bars; How to read it; the source line.
- [x] Technical: the Gantt's rows at the chosen detail (PGT.model, PGT.collapseMap); owner, start, end, slip, score
      and status columns; the Gantt's marks; a two-line legend of the marks used; the exporter named in the footer.
- [x] A milestone its KPIs reached is drawn reached at its planned date, with no forecast or slip.
- [x] Milestone lines (December 15: many milestones close together, whose labels were drawn over each other): up to
      four, the fewest that hold every label, found by search; past four, as many as they need, each label in date
      order on the first line with room, on an empty line left of its diamond when it fits so the next can sit right
      of its own (`PEX.msTracks`). Along a line they keep their dates' order. A label with no room either side of its
      diamond even on a line of its own (a long name on a narrow shape) is cut to the wider side's room and flagged,
      held or not. Lines are 30 apart, 22 with the spacing closed up; there, where an external one's outline meets a
      label or diamond on the next line across, that line sits lower by what keeps 2 between them, and no lower
      (`lanes[].tracks`, `lanes[].top` and `bottom`).
- [x] An external milestone (December 15, E-2 and E-3 A): its diamond inside a second outline (`PX.ring`) in both images;
      the general image's label reads "by <partner>, <date>", set clear of the outline, and the key adds "External: a
      partner delivers it"; the technical image rings it in its row and on the chart, gives its partner as its Owner, and
      its key adds "External milestone: a partner delivers it".
- [x] An initiative with a target read (December 15, claude/initiative-scores.md): the technical image's Score and
      Status are its target score and its pace through its planned dates (RD.initiativeScoreParts, through ISCORE),
      as on the Gantt; its bar is filled to the target score, with a tick at today edged in white when today falls in
      its planned dates; the key's second line says so. Tentative ones are hatched and never filled. A general image
      shows no initiative score; a lone initiative's status word follows the same band.
- [x] Status is never color alone; black and white puts a patterned cap at each bar's start.
- [x] Scale, for Slide, Letter, A4 and Custom (not Fit the rows): Fill (the default) or Fit, one choice for both
      audiences, kept in this browser; anything else stored reads as Fill.
- [x] Fill: laid out at the width that gives the chart the page's shape (1080 to 5760 wide, a technical image 1800 to
      7200), found by halving the gap from where its height would be the page's; never at a width that cuts more
      words short (a title, a name, a label) than the page's own width; drawn at the page's width, so it reaches both
      edges and its text
      scales evenly. Too small to fill the narrowest: as large as that allows; too big for the widest: shrunk to fit.
      A note gives the text size when it moves 3% or more ("text at 66% of its usual size").
- [x] Fit: a slide or page that can't hold it shrinks to fit (a note under 97%); spare room goes between the lanes.
- [x] Custom shape: the drawing keeps a slide's area (1920 × 1080, or 2400 × 1350 technical), so text keeps its size;
      1080 to 3200 wide (technical 1800 to 3600). The general image's label column narrows to 240, words beside a bar
      wrap to the room there is (160 at least), the counts go under the title when they don't fit beside it, and the
      key takes more lines; the technical image's key sits under its rows on every size.
- [x] Tentative goals only: a general image keeps their lanes (a committed initiative only as the lane that holds
      them) and its key drops On track when nothing shown has a status; a technical image keeps the rows above them
      plain (names and dates; no score, status, slip or status color), and its key has no status words.
- [x] Fonts embedded (Instrument Sans 400 and 600, latin); text laid out by the font's own advance widths.

## Files
- [x] PNG: the SVG drawn on a canvas at 3840 × 2160 (288 dpi) for a slide, 300 dpi for a page, twice the drawing
      (192 dpi) for Fit the rows or (288 dpi) for Custom, with a pHYs chunk so slides and documents place it at its size.
- [x] SVG: the drawing itself. PDF: a page of its own in a new tab, `@page` set to the size, that opens the print
      dialog; a refused tab says so.
- [x] Copy image: the PNG on the clipboard (ClipboardItem with the promise, inside the click); a refusal says so.

## Tests
- test/pex.js: the renderer against the sample engine, layout rules, sizes, files, mutants.
- test/sc_pex.js: the dialog on Planning's board, clicking its real controls.
- test/live/e2e.js "Planning: Export image": real downloads and the print tab in a browser; the held minimum's words
  measured on the downloaded PNG's own pixels and dpi.
- test/live/e2e.js "Initiative scores": the export's preview opens with no request for an unfilled address.
- test/sc_tl_ext.js: Export timeline from an initiative's details, its dates and words, and external milestones in both
  images; test/live/e2e.js "Export timeline and external milestones": the same in a browser, with a real download.

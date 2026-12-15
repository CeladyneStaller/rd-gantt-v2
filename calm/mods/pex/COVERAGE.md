# mods/pex: Export image (Planning's Gantt)

Built December 11, 2026 from the approved mockup (Design canvas "Planning: Gantt export"; claude/gantt-export.md).
Decided: E-1 lanes by initiative for a general audience, E-2 PDF through the print dialog, E-3 tentative goals left out
of a general image unless chosen; December 11: R-1 A a custom shape laid out at a slide's text size, T-1 A tentative
goals only; December 14: F-1 A Scale, Fill or Fit, F-2 A Fill by default on every size; M-1 A a minimum text size,
10 pt on a slide or shape and 8 on paper, M-2 A a warning only, M-3 A every word counts, and names or titles cut short
are flagged too (splitting a plan onto more slides was mocked up first and not taken).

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
      the default. The hint gives the smallest words' size here, in points, and what they are.
- [x] The flags: the image is drawn as asked; when its smallest words come out under the minimum on the page (every
      word counts: the drawing's smallest type, at the page's size, a custom shape's its PNG's), an amber note under
      the preview says how small, and the names' size, and what would help: each division alone, measured from its own
      drawing as far as its ticks go; under Fit, what Fill would give; for a technical image, Fit the rows. A name or
      title cut short with "…" is flagged too (dates and owner lists trimmed to their space are not). The flags stand
      in for Fill's and Fit's percentage notes, and beside Download in place of the remembered line; Download and Copy
      still work (`PEX.rules`).
- [x] Copy image and Download (Download PNG, Download SVG, Save as PDF), off when there is nothing to show.
- [x] The choices are kept in this browser per person (`rd_gantt_export`), except the line under the title.

## The images
- [x] General: a lane per initiative, grouped by division; objectives as bars with their name, status word and icon,
      and dates, wrapped to two even lines inside the bar when they fit, else beside it; bars packed into rows so no
      bar or words touch; milestones on the fewest lines above the bars, each label left or right of its diamond;
      slip hatched with "now ends"; counts by status; the As of line under the bars; How to read it; the source line.
- [x] Technical: the Gantt's rows at the chosen detail (PGT.model, PGT.collapseMap); owner, start, end, slip, score
      and status columns; the Gantt's marks; a two-line legend of the marks used; the exporter named in the footer.
- [x] A milestone its KPIs reached is drawn reached at its planned date, with no forecast or slip.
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
- test/live/e2e.js "Planning: Export image": real downloads and the print tab in a browser; the minimum's flag gives
  the size the downloaded PNG's own pixels and dpi give.

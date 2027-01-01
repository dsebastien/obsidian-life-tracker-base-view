# Changelog

All notable changes to this project will be documented in this file.

## [3.8.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.7.1...3.8.0) (2026-12-31)

### Your own texts in tooltips

If you map texts to numbers (for example `⭐⭐` to 2), the tooltip of a heatmap day now shows your text instead of the number. So does the tooltip of a point on a line, bar or area chart. (#193)

- You see the text only when the value is a single entry. Averages, sums, running totals and moving averages stay numbers.
- When several texts have the same number, the tooltip shows the first one in your list.
- If a property has both a value mapping and value emojis, the text replaces the emoji.

The idea and the first version come from an outside contributor. Thank you! (#194)

### Your own texts in the heatmap legend

With **Colors → Custom mapping…**, the legend of a heatmap now shows your texts next to the colors, instead of `1`, `2`, `3`. (#163)

- When several texts share a number, the legend lists them all, for example `weekend / vacation`.
- A value that is not in your mapping still counts as 0. If a day has that color for this reason, the legend shows the number too, for example `none / 0`.

This works for text properties. List properties are not supported yet.

### Open cards follow your settings

When you name or delete a property definition, or when a sync changes the plugin settings, the open cards now update too. Before, you had to reopen the base.

## [3.7.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.7.0...3.7.1) (2026-12-02)

### Daily heatmaps open faster on long time ranges

With **Show empty values** off, a daily heatmap built one hidden element for
every empty day of its range. Over years of data, that slowed it down. Now it
builds one only for a day with a value, and draws the empty squares in one go.

On a test vault with six daily heatmaps over five years, **All time** took
about 650 ms to open. It now takes about 290 ms, the same as **Last 90 days**.

The heatmap looks and works as before. You can still fill in an empty day with
a click, the day menu or a long press. Heatmaps with **Show empty values** on
don't change. (#205)

Thanks to flowing-abyss, who reported it with precise measurements.

### Right-to-left layouts

In a right-to-left layout, a heatmap now opens on its newest data. It used to
open on its oldest data.

### Check your heatmap CSS snippets

If you style heatmaps with your own CSS snippet: the `.lt-heatmap-week` and
`.lt-heatmap-month-slot` classes are gone. With **Show empty values** off, an
empty day of a daily heatmap is no longer a `.lt-heatmap-placeholder` element.
A snippet that targets them stops working.

## [3.7.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.6.1...3.7.0) (2026-12-01)

### Features

* **plugin:** empty heatmap days can be filled in too ([6353d41](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/6353d418271b90d35211b5cf585950eab495ccec))
* **plugin:** fill in a day from the heatmap ([65e71bb](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/65e71bb1c9ee08d106da1fa51e354d319e3cd241))
* **plugin:** fill in only the heatmap's property ([c877d19](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c877d1944000428653e10f0469121fe7cbd7d8e4))
* **plugin:** optionally show property descriptions in quick add ([31d1600](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/31d1600852a77d0d067657475ce01c64c6076897)), closes [#195](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/195)

### Bug Fixes

* **plugin:** explain a heatmap property that does not apply in quick add ([90acdca](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/90acdcaf24d3eb2739fda8ea7073ed00826de330))
* **plugin:** fall back to note type and property names when starter kit ids do not match ([e6f946a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/e6f946a76c3308193dbb1bc9b7b40c17412bdc15)), closes [#190](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/190)
* **plugin:** keep heatmap month labels on one line in embeds ([8f49c7a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/8f49c7a1edf78179a4c64821cea8ddde211add5a))
* **plugin:** keep record notice and scroll state when a filled day re-renders ([d91f9cc](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d91f9cc1963cd8f57be518b4a63ed3c0e2c4e193))
* **plugin:** make heatmap day fill-in safe on touch and with hidden empty days ([dea0b1d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/dea0b1d485077b7fd9bafb019a36044d61e75b57))
* **plugin:** never let a name match claim a starter kit property another link owns ([ada2666](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/ada2666347edd3be2e58d848c8ca59a41388d14e))
* **plugin:** no vertical scrollbar on heatmaps ([6940e3a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/6940e3a23a8299aa80df9ba62fe2070a3d2d7382))
* **plugin:** pair the frame cancel with its window and name the settings page as shown ([976d33c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/976d33c89ffed002f8768342b58f71d8dde9ee2e))
* **plugin:** show the day navigation arrows in quick add and capture ([fcecc52](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fcecc52e932fcdf194ee0ec76df48c0fb51175c2)), closes [#197](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/197), references [#144](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/144)

## [3.6.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.6.0...3.6.1) (2026-11-15)

### Bug Fixes

* **plugin:** hide note property suggestions behind capture modals ([862c7b1](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/862c7b1137378d770c6e00ca1afb4f93d214c635))
* **plugin:** stop clamping number inputs on every keystroke ([41e6aba](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/41e6abad65c601e074dac39c08c9ce0a2be37b34))

## [3.6.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.5.0...3.6.0) (2026-11-04)

### File names for capture targets with a note type

A capture target with an Obsidian Starter Kit note type had no **File name**
setting. The note was always named after the note type: its prefix, the date
and its suffix. So two targets of the same note type, or a target and a note
made by another tool, wanted the same name on the same day. My small exercises
("Through the day") and my gym session are both strength sessions, and both
wanted `2026-11-03 (Strength Session)`.

Now, a target with a note type has its own, optional **File name**. It sets
the text around the date:

- The note type still adds its prefix and suffix, and still gives the folder,
  the template and the tags. `{{date}} Through the day`, with the suffix
  ` (Strength Session)`, gives `2026-11-03 Through the day (Strength Session)`.
- Typed the note type's prefix or suffix in the file name too? It isn't added
  twice. Only a whole word is removed: with the suffix ` Log`, `Gym log` loses
  its `log`, and `Backlog` stays as it is.
- An empty file name, or `{{date}}` alone, gives the note type's usual name.
- A file name without `{{date}}` is ignored, and the note type's name is used.
  **Problems**, in the target's settings, tells you so.
- **Problems** also lists the names capture would refuse, and capture refuses
  them with the same message: unknown tokens (`{{time}}`), date formats
  (`{{date:YYYY}}`), `/` or `\` (the folder comes from the note type),
  `: ? * " < > |`, `# ^ [ ]`, and a name that ends with a dot. Only the text you
  type is checked, never the note type's own prefix and suffix.
- The plugin still finds the day's note by its note type, match filter and
  date property. The name plays no part in that.

Targets without a note type keep their own **File name**, which works exactly
as in 3.5.0: `/` still makes subfolders (`{{year}}/{{date}}`), and `#` and a
trailing dot are still accepted. **Problems** may now warn you about a name
that capture already refused. The settings page shows the File name of the
current mode only, and switching modes doesn't copy one into the other.

Nothing changes when you upgrade. Your targets with a note type keep their
usual names. A File name you set on a target before you switched it to a note
type is ignored, and comes back if you switch the target back. To add text
around the date, type it in **File name** (`{{date}} Through the day`).

On Obsidian Sync, a device with an older version ignores this File name and
keeps the note type's usual name. If that device saves its Life Tracker
settings, the File name of those targets is lost: older versions keep only the
capture target settings they know.

## [3.5.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.4.0...3.5.0) (2026-11-03)

### Lines stop at gaps in your data

Take a running pace card with no runs from December to February. The chart
used to draw one straight line across the whole winter, and a moving average
turned it into a flat stretch.

Now, line and area charts on a date axis (**Date**, or **Date, one point per
note**) stop the line when two points are further apart than 3 times the usual
spacing, or 14 days, whichever is longer. For daily data, that's a break of more
than two weeks.

- The line, the area below it and the moving average all stop at the gap. The
  average starts again after it, and never mixes values from both sides.
- It's on by default, for your existing cards too. To keep one continuous line,
  set **Break line across gaps** to **Off** in the card's right-click menu
  (`breakLineAcrossGaps: false` in the `.base` file).
- Overlays keep one continuous line for now, and the overlay editor doesn't
  have the two new switches.

### Leave outliers out of the average

One bad entry (a treadmill run logged at 49997 seconds per kilometer) could
drag the moving average off the chart for a whole window. New switch in the
card's right-click menu, next to **Outliers**: **Leave outliers out of the
average** (`excludeOutliersFromAverage: true`). It's off by default.

When it's on, the moving average and the trend ignore the outliers. They stay
on the chart (as triangles at the edge on a fitted scale), and records and CSV
export still use them. Line, bar and area cards have it.

### Outliers when most values are the same

Meditation minutes of 10, 10, 10 … plus one typo of 1000 still got a 0 to 1000
axis. Now, when most values are equal, a value more than 10 times the usual one
counts as an outlier. Only high values count: a missed day is real data.

Checkbox properties, and any series of only 0s and 1s, never have outliers. A
yes/no habit is drawn exactly as you logged it.

### Edits to the .base file stick

If you edited a `.base` file while its Life Tracker view was open (say, adding
`timeFrame: last-365-days`), the view could later write its old settings back
over your edit. Now it re-reads its time frame and number of columns on every
redraw, and saves a setting only when you change it in the view's toolbar (and
only that one).

## [3.4.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.3.0...3.4.0) (2026-11-03)

### Charts that stay readable on real data

My running Base has about 170 session notes, and its pace card was unreadable.
One mistyped value (49997 seconds) set the scale to 0 to 50,000, so every real
run sat in a flat line at the bottom. 170 point markers overlapped. Every label
on the axis was a long, rotated note name like `2025-06-24 (Running Session)`.
And my pace read 387 instead of 6:27.

This release fixes each of those. Three changes apply to your charts on their
own: outliers no longer set the scale, note-name labels get shorter, and dense
lines drop their point markers. The rest is opt-in from the card's right-click
menu.

### Durations read as times

New **Value format** setting in the card's right-click menu:

- **Duration: seconds as m:ss**: a pace of 387 reads `6:27`. From one hour on,
  you get `h:mm:ss` (3725 reads `1:02:05`).
- **Duration: minutes as h:mm**: 95 minutes of sleep reads `1:35`.

The format shows everywhere the card shows a value: axis ticks (on round times
such as 5:00, 5:30, 6:00), tooltips, the moving average, reference line and
target labels, the record chip ("Record: 5:12"), heatmap tooltips and progress
ring amounts. On line and area charts, a duration axis fits your data instead
of starting at zero, so a pace between 5:00 and 7:00 fills the chart.

It's offered on heatmap, line, bar, area, scatter, bubble and progress cards,
and on overlays (in the overlay editor). It's saved in the `.base` file as
`valueFormat: duration-mm-ss` or `valueFormat: duration-h-mm`.

### One bad value no longer sets the scale

Line, bar and area charts with an **Auto-detect** scale now fit their axis to
the bulk of your data. A value far outside it is drawn at the edge, with a small
triangle (pointing up for a value above, down for a value below). Hover it to
see the real value, marked "outside the scale". Click it to open the note and
fix the typo.

"Far" means more than three interquartile ranges beyond the middle half of the
values, checked from 8 values on. Ordinary highs and lows stay on the scale.

Want the full range back? Set **Outliers** to **Show all values** in the card's
right-click menu or in the overlay editor (`outliers: show-all` in the `.base`
file). A preset or custom scale always wins.

### Date, one point per note

New choice under **X-axis** for line, bar and area charts: **Date, one point
per note** (`xAxisSource: date-per-note`). Every note sits at its own date, on
an axis where distance is time. Nothing is grouped: two runs on one day are two
points, and a three-week break shows as a three-week gap. Date labels are
short, horizontal, and never overlap.

- Notes without a date can't be placed. The card says how many were left out
  ("3 notes without a date").
- Two notes from the same day sit side by side within that day, so you can
  hover and open each one.
- The tooltip shows the date and the note name.
- Bar charts get bars 3 to 16 pixels wide.
- The moving average and the trend follow your notes in date order.
- Export CSV writes one row per note: its date, its full name, then the value.

### Shorter labels, fewer markers, a clearer average

- **Note name** axis: labels leave off a trailing type suffix
  (`2025-06-24 (Running Session)` reads `2025-06-24`) and are thinned out
  instead of overlapping. The tooltip keeps the full name.
- Line and area charts with more than 40 points draw just the line, without
  point markers (the limit was 500). The point under your cursor still shows,
  with its tooltip.
- With a **moving average** on, the average becomes the main line: solid,
  thicker, on top, and first in the legend and tooltip. Your raw values stay
  visible as a thin, faded line behind it. On the per-note axes it's a "7-note
  average".

### Card titles

Several cards on one property (a "Run days" heatmap, a progress ring, a
"Distance per run (km)" chart) all showed the same name. Now you can right-click
a card, choose **Card title…**, type a title and select **Apply**. Leave it
empty to show the property name again. A card without a title keeps showing
the property's current name, as before.

The title shows in maximized mode and names your exports, and a progress ring
still adds its goal after it ("Run days · ≥ 3/week"). It's saved as `title` on
the card in the `.base` file.

### Fixes

- On the **Note name** axis, the trend row compares notes: "vs previous 7
  notes", not "periods".
- Edits to an overlay (value format, outliers, aggregation, reference lines)
  show as soon as you save, without reopening the Base.
- With a running total on the **Note name** axis, the cumulative target line
  isn't drawn anymore: that axis has no time, so the line had no honest slope.

### Good to know

- Export CSV keeps the raw numbers (387, not 6:27), so a spreadsheet can still
  compute with them. Values drawn at the edge of the axis are exported with
  their real value.
- Every card has a `displayName` in the `.base` file, written automatically.
  It isn't shown as the card's title. To name a card, use **Card title…**.
- On the **Date, one point per note** axis, the tooltip shows the point
  nearest to your cursor.
- Two known limits: a series that is nearly always the same value (10, 10, 10
  and one 1000) still gets the full axis (#187), and an open Base can write its
  old settings over a hand edit of the `.base` file, so close it before you
  edit the file (#189).

## [3.3.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.2.0...3.3.0) (2026-11-03)

### Capture into a note other than the daily note

Until now, everything you captured landed in the daily note: quick add,
quick-add links and "Capture today" all wrote there. Fine for mood or sleep.
Less so for data that belongs to a session.

Here's my own case. I do small exercises through the day: push-ups, planks,
squats. I want them in one strength session note per day
(`2026-11-03 (Strength Session)`, with `workout_kind: Through the day`), in the
same folder as the gym sessions Garmin syncs for me. Those gym sessions must
never receive the push-ups.

This release adds **capture targets** for that.

- New page: **Settings → Life Tracker → Capture targets**. A target is a note
  type (an Obsidian Starter Kit note type, or a folder and file name), a match
  filter such as `workout_kind` = `Through the day`, an optional template and a
  date property (`date` by default).
- Each property gets a **Capture into** setting: automatic, the daily note, or
  a capture target. Automatic sends a property imported from a Starter Kit note
  type to the target of that note type.
- The plugin finds the day's note by its type, its match filter and its date
  property. Another note of the same type on the same day (my Garmin session)
  is never used.
- No note yet? With **Create missing notes when capturing** on, the plugin asks
  first, then creates it from its template. If the file name is taken, it picks
  the next free one (`2026-11-03 2 (Strength Session)`). It then writes the
  date, the match filter values and the tags, even without Templater. The
  note is dated by its date property, so you don't get the "will not appear in
  your views" warning for it.
- "Capture today" now lists only the properties that go to the daily note.

No capture targets? Then nothing changes for you.

### One command per target, ready for a button

Each target adds its own command: **Capture today: \<target name\>**. The
target's settings show the command id, `life-tracker:capture-today-target-<id>`,
so you can run it from a button, a hotkey or any plugin that runs commands.
Renaming the target keeps the id, so your button keeps working.

In my vault, a Meta Bind button in my daily note template, **💪 Small
exercises**, runs that command. One tap opens the capture dialog on today's
"Through the day" note, and offers to create the note first when it doesn't
exist yet.

### Quick add, grouped by note

- The quick-add panel now groups its rows by note: the daily note, then each
  capture target. Each group has its own **Full capture** button, and a
  **Create note** button when its note doesn't exist yet (with **Create missing
  notes when capturing** on). With only the daily note, the panel looks exactly
  like before.
- Quick-add links write into the note of the property's capture target. Your
  links don't change: once push-ups go to a target, the same push-ups link
  writes there.
- New link action `append=<value>`: adds one entry to a list (or tags)
  property. For example, `append=12@60` logs a set of 12 reps at 60 kg.

### Goals: "Days with a value"

A new measure for goals: the number of days with at least one non-zero value.
Two notes on the same day count as one day, so a "3 days a week" goal stays
right when a gym session and a "Through the day" session share a day.

"Entries with a value" still counts notes, and your existing goals don't
change.

### Fixes

- Notes created from a Starter Kit note type keep the spaces of the name
  prefix and suffix: `2026-11-03 (Strength Session)`, not
  `2026-11-03(Strength Session)`.
- Values captured into a daily note the plugin had just created from its
  template could be lost: Templater could process the new note a second time
  and overwrite them. The plugin now keeps Templater away from a note it has
  just created.
- Turning the plugin off and on again quickly, or a hot reload, could fail
  with "Action life-tracker-quick-add is already registered". That no longer
  happens.
- The documentation was wrong about dates. With a **Date anchor** property set
  in a view, that property comes first, before the file name. The plugin
  already worked that way; the docs now say so.

## [3.2.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.1.0...3.2.0) (2026-10-14)

### Saturday as the first day of the week

**First day of the week** (Settings → Dates) now offers Saturday next to Monday
and Sunday. Weekly grouping, heatmap week columns and day labels, and "this
week" / "last week" ranges all follow it. ISO week labels (`2026-W42`) stay
Monday-based.

### Settings changed elsewhere are no longer overwritten

When `data.json` changed outside Obsidian (Obsidian Sync, a git pull, a hand
edit) while the plugin was running, the next settings change wrote the old
settings back and silently discarded the external change. The plugin now reloads
its settings when the file changes on disk, refreshes open views and an open
settings tab, and never writes during the reload. A file caught mid-write by a
sync tool, or briefly missing, is ignored instead of resetting your settings.
Thanks to Andrii Oriekhov.

### Multi-line property descriptions

A description written one line per value (`none — no headache`, `mild — …`) now
keeps its line breaks in the capture dialog instead of turning into one run-on
line. Used as an input's placeholder, its lines are joined with " · ". A
property without a description now shows its name as the placeholder. Thanks to
Andrii Oriekhov.

## [3.1.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/3.0.0...3.1.0) (2026-10-14)

### Quick add: log a value in one tap

For the things you log many times a day (a glass of water, a set of calf raises,
a cup of coffee), opening the full capture dialog was too much friction.

- **Quick add panel**: run **Life Tracker: Quick add** or click the new ribbon
  icon. A small panel lists the properties you picked, each with its −/+ buttons,
  emoji buttons or checkbox. Every tap saves immediately.
- **Back-fill in place**: with a daily note open, the panel edits that day.
  Otherwise it edits today. Use ‹ › to move between days.
- **One-tap links**: `obsidian://life-tracker-quick-add?property=water&increment`
  adds one glass to today's note without opening anything. Put it on your
  phone's home screen (iOS Shortcuts, Android shortcut or widget). Links can
  also `decrement`, `toggle`, `set=<value>` and target a `date=YYYY-MM-DD`.
- **You choose what appears**: turn on **Show in quick add** for a property in
  settings. It is off by default, so the panel stays short.

### Faster capture

- **Auto-advance (optional)**: turn on **Auto-advance after picking a value**
  (Settings → Capture) and the capture dialog moves to the next property as soon
  as you pick from a dropdown, tap an emoji button or toggle a checkbox. Browsing
  a dropdown with the arrow keys does not count as a pick; press Enter instead.
  Thanks to Andrii Oriekhov for this one.
- **The first + on an empty counter now logs 1**: on a property whose range
  starts at 0, like water intake, the first tap used to log 0 and looked like
  nothing happened. **−** still sets 0, so "none today" stays one tap.

### Fixes

- **Missing values no longer chart as 0**: with a value mapping (e.g.
  `none → 0, mild → 1`), a day where the property was never filled in showed up
  as "none" on heatmaps and charts and pulled averages down. It now stays empty.
  Thanks to Andrii Oriekhov.

## [3.0.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.24.4...3.0.0) (2026-09-27)

### ⚠ BREAKING CHANGES

* **plugin:** requires Obsidian 1.13.0 (minAppVersion 1.12.0 -> 1.13.0).
Users on Obsidian 1.12 keep 2.24.4 through versions.json.

Claude-Session: https://claude.ai/code/session_01LM4hi11kohPVqgZNLpjRgh

### Features

* **plugin:** declare the settings for Obsidian 1.13's settings API ([2bbfebc](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2bbfebcc1f7d40193192010b2b02d99bc8bef477))

### Bug Fixes

* **build:** exclude bun-types alongside @types/bun from the release-age gate ([942ab35](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/942ab35d88db1cac24ec34e612628addaf02f977))
* **build:** harden the release path from the template ([54bf1f6](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/54bf1f6e2089399b50e62edcdb257de2f8448901))
* **build:** rebuild versions.json from the published releases ([2244dcd](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2244dcd5d56037f0d43096d4c9128739bdd65423))
* **plugin:** lowercase the newsletter line ([0325c8d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/0325c8db9a74a36be1041da0668c001a166a4983))

## [2.24.4](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.24.3...2.24.4) (2026-09-03)

## [2.24.3](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.24.2...2.24.3) (2026-09-03)

### Bug Fixes

* capture properties of a freshly created note instead of reporting none ([9e44368](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/9e4436889223294e727f8c9a34cb8ffedd64deb2))

## [2.24.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.24.1...2.24.2) (2026-08-31)

### Bug Fixes

* **plugin:** show a completion rate instead of a record for checkboxes ([a1ba671](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a1ba671c5be357824c77a93c13d1bb64c900e47b)), closes [#161](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/161)

## [2.24.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.24.0...2.24.1) (2026-08-30)

### Bug Fixes

* **plugin:** survive a Templater settings migration ([1f12d0b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1f12d0b1cb7d6d41c5f13f45f64e254ef6a0caed))

## [2.24.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.23.1...2.24.0) (2026-08-30)

### Features

* **build:** fail the build on a lockfile the catalog review cannot parse ([fe8eb22](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fe8eb221a8f844985d88015db73b191654715c96))
* **build:** make the rule floor check that it is still wired in ([787eec7](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/787eec76db0d04d96bfc06943f07ad015e524209))
* **build:** refuse commits that loosen the rules instead of fixing the finding ([f65a514](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f65a514cbde691dde1ac2bfc9390756554262e41))
* **plugin:** offer to create today's note when there is none ([967b8d3](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/967b8d384d17e857779f0962d2b5b726eebac1eb)), closes [#160](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/160) [#160](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/160)
* **plugin:** resolve and create the note a capture is missing ([27c850a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/27c850ae764ab96bcf2afd614644b885cc3abc9b)), closes [#160](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/160)
* **plugin:** resolve where a periodic note for a date should live ([ded12bd](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/ded12bd7ec156b390e867bf248a463eadec2ab29))

### Bug Fixes

* **plugin:** line up the property definition rows ([7f7d927](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/7f7d9278ecc26513cae08ec8f4ea864b3cb30e51)), closes [#160](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/160)

## [2.23.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.23.0...2.23.1) (2026-08-29)

### Bug Fixes

* **build:** align with the catalog reviewer's archive, ruleset and audit ([82b9e78](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/82b9e7830b1930d5b812d50e5e3b1bacd8e9e5f8))
* **build:** harden the sentence-case exemptions after adversarial review ([8c013ee](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/8c013ee9ecc99a1212fe43c1b5fd6a785970ecb3))

## [2.23.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.22.0...2.23.0) (2026-08-19)

### Features

* **plugin:** add a range chart for start-to-end spans ([3fedbca](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3fedbcac95dd36028b8ffe21661c5221552d8abe)), closes [#81](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/81) [#81](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/81)
* **plugin:** let charts plot note names on the x-axis ([c9453d8](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c9453d82390196732adbad00637caedd1b6053e5)), closes [#69](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/69)
* **plugin:** track and celebrate personal records ([c2ebe15](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c2ebe15e2ac23a987d4274b74fb5638ae5c35c9a)), closes [#56](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/56)

### Bug Fixes

* **plugin:** accumulate the target line under a running total ([15b9f7e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/15b9f7ef31cf2fa6bf4eaa946d85c700dd63038d)), closes [#158](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/158)
* **plugin:** draw the target and the reference line together ([a94374d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a94374db779ea795e27ff382f97ba96a582e8ffe)), closes [#156](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/156)
* **plugin:** give the progress ring its own icon ([cec88f2](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/cec88f2771b72cb46d3ed25059c0e1ca4274935a)), closes [#159](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/159)
* **plugin:** keep heatmap month labels from overlapping ([2ed8c7b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2ed8c7baf3593736750d9f966737d510d93cbbcc)), closes [#157](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/157)
* **plugin:** stop modal labels from sliding under the inputs ([873791e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/873791e7d41242379c9a22f7317ae580c9c9bbb5)), closes [#155](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/155)

## [2.22.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.21.4...2.22.0) (2026-08-19)

### Features

* **plugin:** add a high contrast mode ([f65d6d4](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f65d6d4de8499e5ea2a0979abff0b38b0a81f2ea)), closes [#137](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/137)
* **plugin:** add goals, targets and a progress ring ([703df96](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/703df968fd3879b443f3a4c52d625ac9cf3f7eb4)), closes [#6](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/6) [#126](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/126)
* **plugin:** color progress rings by the goal's direction ([f7aad6b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f7aad6b08a02d39cf3c4d7235a27620b1b023b88))

### Bug Fixes

* **plugin:** hide the drag handle on a maximized card ([4f80f5f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4f80f5f978dcca905ac050b8e759c30141346301))
* **plugin:** inspect on first tap, open on second ([a678905](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a67890538a8749850b833fc391f14ba05ccb2dbc)), closes [#154](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/154)
* **plugin:** scope filename date patterns to their folder ([9ddfb91](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/9ddfb91529b27a89364f22fda01c879acf4d3673)), closes [#152](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/152)
* **plugin:** span heatmaps over the whole selected period ([acb8b96](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/acb8b968e853b10888a3f6933b0cdd3e8daf1f4f)), closes [#153](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/153)
* **plugin:** treat a missing measurement as unknown, not zero ([1d2b737](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1d2b737837f54ca027a28014c11a49698e8735ea))

## [2.21.4](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.21.3...2.21.4) (2026-08-12)

### Bug Fixes

* **plugin:** color numeric pie segments with the heatmap value scale ([#150](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/150)) ([3deb57b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3deb57b53fd355d3ea901560cf4fe6afb1950b57))
* **plugin:** label the trend as per-period on running-total charts ([#149](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/149)) ([64211b3](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/64211b36a96eeaa78193f565f4d48c30f69d4dce))
* **plugin:** show a persistent label on the required property toggle ([#148](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/148)) ([4aa03e7](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4aa03e7519bf29d28f123402b3326cefce5d89d0))
* **plugin:** wrap property row controls so inputs stay usable on mobile ([#147](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/147)) ([e1d6c71](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/e1d6c7129fcdbe447372481968b49fb03857e682))

## [2.21.3](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.21.2...2.21.3) (2026-08-12)

### Bug Fixes

* **plugin:** maximize the clicked graph, not its property sibling ([#151](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/151)) ([b3222ee](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b3222eee942290069facce9d5d1129df8a8c96b1))

## [2.21.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.21.1...2.21.2) (2026-08-12)

### Bug Fixes

* **plugin:** apply the default value to the editor in the capture modal ([#145](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/145)) ([2682b1c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2682b1c29ce4fd4999339d0e9744ce1ee26a440f))
* **plugin:** refresh the view when the time granularity changes ([#146](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/146)) ([c3e9c77](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c3e9c7749288d11d00568bbe0b3dd9f5db3ed293))

## [2.21.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.21.0...2.21.1) (2026-08-11)

### Bug Fixes

* **plugin:** address adversarial review findings on the 2.21.0 changes ([5671a56](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/5671a569a3ece81b6f2ab948291d0bbf48b7aab9)), closes [143/#144](https://github.com/143/obsidian-life-tracker-base-view/issues/144) [#144](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/144)
* **plugin:** rebuild the chart when a property flips between numeric and list ([d92bc56](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d92bc56d6a420a2c0e22a271fd768359c6c845fe)), closes [#101](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/101)

## [2.21.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.20.2...2.21.0) (2026-08-11)

### Features

* **plugin:** add a running total option for line and area charts ([#142](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/142)) ([29114a9](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/29114a9349702e21c9ce280879293344e3ce5e90)), closes [#101](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/101)

### Bug Fixes

* **plugin:** keep the visualization settings toolbar inside the dialog ([#143](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/143)) ([a683ef7](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a683ef7d3cee203dc5485437488189000e42714f))
* **plugin:** show the column layout icons and let charts fill the card ([#144](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/144)) ([6463ef6](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/6463ef63d930e9d14a1d458fb19f33ec26826e31))

## [2.20.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.20.1...2.20.2) (2026-08-01)

### Bug Fixes

* **plugin:** show the Starter Kit tab only when Starter Kit is present ([4690d61](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4690d618c779cda66aef5322b3dece5fe36ac77b))

## [2.20.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.20.0...2.20.1) (2026-07-31)

### Bug Fixes

* **build:** only record a versions.json entry when the minimum changes ([ebf919f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/ebf919f853bade4a94e3aa3672013db64da544c1))

## [2.20.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.19.0...2.20.0) (2026-07-30)

### Features

* **plugin:** custom heatmap color mappings and colorblind-friendly palettes ([1c03206](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1c0320627066c3458c638197321bfb422b4adf55)), closes [#82](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/82) [#136](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/136) [#82](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/82) [#136](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/136)
* **plugin:** import linked property definitions from Obsidian Starter Kit ([d99d50e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d99d50ec527f1ac5074c3dd04961c17c36e84095))
* **plugin:** link Starter Kit properties by stable id so renames survive ([8a7ef34](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/8a7ef34c0d1efd0febb0c1432a47c0f4cebc13ba))
* **plugin:** value polarity and value/range emojis ([b086ece](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b086ece6d17328596d01849677dd3e40dedff8af)), closes [#21](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/21) [#22](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/22) [#21](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/21) [#22](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/22) [#21](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/21) [#21](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/21) [#22](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/22)

### Bug Fixes

* **build:** record every release in versions.json, and lint before tagging ([895da54](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/895da545bf5fe23bdfc84069a68853bf4b7f1b0d))
* **plugin:** keep display names on link, and make Starter Kit import scale ([d91e9a6](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d91e9a60f729f209b0cd83799a4d6bc14d29239d))
* **plugin:** serialize settings writes, editable map keys, heatmap auto scheme ([839f0a5](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/839f0a5d2a97a4f98530a8da34a36533a33353cc)), closes [21/#22](https://github.com/21/obsidian-life-tracker-base-view/issues/22)

## [2.19.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.18.0...2.19.0) (2026-07-30)

### Features

* **plugin:** pinned cards, progressive rendering, quick number entry, mobile swipe ([b4a46e4](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b4a46e4769a2312e84716e958dfada2f3afa9bcf)), closes [#104](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/104) [#123](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/123) [#125](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/125) [#135](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/135) [#140](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/140)

## [2.18.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.17.0...2.18.0) (2026-07-30)

### Features

* **plugin:** custom filename date patterns ([b5cebd9](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b5cebd96e94b2884a76ae6d52a6930c86cfb2284)), closes [#139](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/139)
* **plugin:** show what's new in a tab instead of a modal dialog ([a27510b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a27510b113ec3d2a5bd2ac6a60308dcb349185f6))
* **plugin:** surface support CTAs everywhere users can see them ([4129135](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/41291358723b743ec4b0751bf57d096716b38e51))

## [2.17.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.16.0...2.17.0) (2026-07-29)

### Features

* **plugin:** aggregate what's new dialogs across simultaneously updated plugins ([b165493](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b1654930c5cc2a9a5a398c745138a3614bbf16fb))

## [2.16.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.15.0...2.16.0) (2026-07-29)

### Features

* **plugin:** add Knowii community to the what's new dialog and harden it ([217e179](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/217e179f20cf3bc2be0e86ddd6833d4864696818))

## [2.15.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.14.2...2.15.0) (2026-07-27)

### Features

* **plugin:** capture modal quick wins ([#106](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/106)) ([4e01942](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4e01942db5cac34c1960a4a2bafd847094196c9f))
* **plugin:** chart tooltip polish ([#103](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/103)) ([000d242](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/000d24288c85758800966ce368cd52ddbba81e35))
* **plugin:** configurable number slider step + min/max feedback ([#107](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/107)) ([34bd301](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/34bd3015a9845ba8c2bb941e767ca652b60832de))
* **plugin:** scatter chart real time axis + stack-safe min/max ([#97](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/97)) ([65be924](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/65be924bbe7092bebea8d5d4eed056d2c3d12e10))
* **plugin:** show a what's new dialog once after plugin updates ([8c49850](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/8c498504ebeb65e0d4dd0659c197b741f8b7c08b))

### Bug Fixes

* **plugin:** allow decimal values in number property inputs ([f9e1c62](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f9e1c6294e9320cc7cf51a1f26b5af72c87d8f8a)), closes [#120](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/120)

## [2.14.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.14.1...2.14.2) (2026-07-17)

## [2.14.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.14.0...2.14.1) (2026-06-17)

## [2.14.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.13.0...2.14.0) (2026-06-17)

### Features

* **plugin:** heatmap sum aggregation and configurable week start ([#98](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/98), [#99](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/99)) ([7885489](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/7885489ec6603767e550b5a79f91b25378429587))

### Bug Fixes

* **plugin:** apply per-card config changes without a full-grid rebuild ([2052be7](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2052be7b9f384a9e0c427f2687063ecc0a549150))
* **plugin:** keep the dashboard stable during full re-renders ([4000cc8](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4000cc841848fa0599beb1e38ad73ec509b8fb44))

### Performance Improvements

* **plugin:** debounce visualization rebuilds on data updates ([be59e75](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/be59e75e0ddfb5f6a248acd7e2153ef25e11fa8d))

## [2.13.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.12.0...2.13.0) (2026-06-10)

### Features

* **plugin:** add ARIA roles and keyboard navigation across the UI ([7b2727e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/7b2727ea0c65b77a2fc023cfcc1d8d36f926a0e9)), closes [#110](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/110)
* **plugin:** add moving average overlay and trend indicators ([a4e3e9d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a4e3e9daee3ac81740dc946b19f711ce9e9bc33b)), closes [#101](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/101) [#21](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/21) [#101](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/101)
* **plugin:** anchor the trend arrow to the title and add a trend row ([1e3f595](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1e3f5959dca32bac5fca75858535f0b380920993))
* **plugin:** export charts as PNG and displayed data as CSV ([c112bb5](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c112bb51641daa49bdd312d4b6ed704aca36173d)), closes [#102](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/102)
* **plugin:** polish animations across cards and the capture carousel ([fa49a23](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fa49a232ef185513dc5df7171222378e6202f7ab)), closes [#111](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/111)

### Bug Fixes

* **plugin:** keep date editor values on the local calendar day ([c5f354a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c5f354a6aa714acff35d6fa1f4f848a77363bbc4)), closes [#94](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/94)
* **plugin:** keep heatmap legend visible while scrolling ([9f433c4](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/9f433c46a73aaecfa31ca1b88d1ae7f4d4909004))
* **plugin:** keep heatmap streak stats visible while scrolling ([5585753](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/558575340af0399eca52bed7515237d7bf78b4dc))
* **plugin:** keep reference lines visible outside the data range ([949a094](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/949a094546645aa1058a46b79d4c014dda257af0))
* **plugin:** let the visualization options column scroll in the popover ([4eeef9c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4eeef9cc1b8ca1b7aa901c325f0f39e17597eac5))
* **plugin:** pin legend and trend/streak rows to the card bottom ([1902e42](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1902e42dacd6457d3d26cda5bf64af56b861e4a3))
* **plugin:** prevent stale chart instances after rapid re-renders ([d6eeb05](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d6eeb05bbc007981c455f0d498d4ff19de48727f))
* **plugin:** resolve batch capture provider by most recent interaction ([c7e5637](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c7e563733f4bc01a32664ad4c169592f7297fa06)), closes [#96](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/96)
* **plugin:** show a single tooltip on the trend indicator ([917e785](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/917e785b3f260d1fe56b477d6e2095b2eaf4268f))
* **plugin:** stop leaking viewport listeners on grid view re-renders ([c93106d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c93106d09f32e3c75a19304e72d0b94b9ccbb7cd)), closes [#93](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/93)
* **plugin:** stop spurious render cache invalidation after GC ([94799b6](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/94799b63ac9484174d8e5d58c2a6396f434965a8)), closes [#95](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/95)
* **plugin:** use the Obsidian-styled tooltip on the trend indicator ([ef1f2fb](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/ef1f2fb0643247dbac6f3873635f4fb13da79622))

## [2.12.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.11.0...2.12.0) (2026-06-10)

### Features

* **plugin:** add capture today command ([f439a6a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f439a6a854ce5519774334960db8a81ec7c29072)), closes [#105](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/105)
* **plugin:** respect reduced motion preference and restore focus rings ([b2abd9f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b2abd9f973c6ee9a328d9986b858af7f35e81345)), closes [#109](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/109)
* **plugin:** show streak stats on heatmaps ([be5048a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/be5048a123193258573d79c1114c0651b1b389d8)), closes [#87](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/87) [#100](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/100)

### Bug Fixes

* **plugin:** flush pending grid view edits before re-render teardown ([6f6df20](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/6f6df205276a1f99ddcc0aa6be68a4af56deddae)), closes [#90](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/90)
* **plugin:** render missing chart values as gaps instead of zeros ([40188fa](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/40188fac192f07e5b4694f4f5cd668f11cce8470)), closes [#92](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/92)
* **plugin:** validate capture modal auto-saves and surface save failures ([e1447aa](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/e1447aaa20cd714406c4ccc76bfecf70ca48d492)), closes [#91](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/91)

## [2.11.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.10.0...2.11.0) (2026-06-02)

### Features

* **plugin:** support sum aggregation for chart visualizations ([25a0eeb](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/25a0eebed909e52680c195cad07182a9f36a03b2)), closes [#89](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/89)

## [2.10.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.9.0...2.10.0) (2026-06-02)

### Features

* **all:** added option to hide header buttons ([c42fe2f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c42fe2f50dfcdc25ccd2d8794770501b63b77d21)), closes [#88](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/88)

### Bug Fixes

* **all:** fixed heatmap colors ([a3f4644](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a3f464496ed9cd8ba4dfc5b53c94ebc38d0b5a05)), closes [#87](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/87)

## [2.9.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.8.1...2.9.0) (2026-05-19)

### Features

* **all:** automatically show newest data in heatmap visualizations ([8fe44f8](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/8fe44f83d827ef04446c25ba80f5019c38b0d657))

## [2.8.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.8.0...2.8.1) (2026-05-18)

### Bug Fixes

* **all:** fixed issue with previous year data colors in heatmaps ([645d972](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/645d9729f9db0964f112c1e78d64381baa337383))

## [2.8.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.7.4...2.8.0) (2026-05-18)

### Features

* **all:** enable reordering charts in the Life Tracker base view ([861ddc9](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/861ddc9dfcdb2428dc9355f076cbf3604fd00e19))

## [2.7.4](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.7.3...2.7.4) (2026-05-16)

### Bug Fixes

* **plugin:** update view option type definition ([#84](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/84)) ([695cd94](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/695cd94d931e98508d821a0a9b7740854cf77b39))

## [2.7.3](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.7.2...2.7.3) (2026-05-15)

### Bug Fixes

* **plugin:** filter null/undefined from multi-value property parsing ([cfd6610](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/cfd6610b346552c755606dbab6c1ffa127fd241a)), closes [#83](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/83)

## [2.7.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.7.1...2.7.2) (2026-05-14)

## [2.7.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.7.0...2.7.1) (2026-05-13)

## [2.7.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.6.2...2.7.0) (2026-05-13)

### Features

* **all:** added docs ([3ad0787](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3ad0787ce660ce535d9b6b8c2dbccd2bc18202e3))
* **all:** added release notes update ([5cf6acb](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/5cf6acb2bf9bc1974df51d928a65eafb904eaf79))
* **all:** added support for hiding individual charts when there is an overlay ([2323c2c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2323c2cdee6d3306f0232927e27e98ba726bd3f9)), closes [#71](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/71)
* **all:** updated release script ([71511da](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/71511daf0c430ab07e1b6b8d0c5b1c7fbc9c09bf))
* **all:** updated scripts ([81dd38e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/81dd38e2c2a0d49a93654e2a6a5c89cf4d7bd2d0))

## [2.6.2](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.6.1...2.6.2) (2026-01-30)

### Features

* **all:** added release and validate scripts ([f941b68](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f941b6800121c216928861f3d0740031cffa4da6))
## [2.6.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.6.0...2.6.1) (2026-01-30)

### Features

* **all:** isolated styles and removed tw reset ([c1f9059](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c1f9059f13ff490895d07d0e76508b332027b756))
## [2.6.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.5.0...2.6.0) (2026-01-05)

### Features

* **all:** added support for value mappings ([83c0434](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/83c0434fd50749080992b4a14dfe09da60d996fd)), closes [#75](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/75)
## [2.5.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.4.0...2.5.0) (2026-01-03)

### Features

* **all:** added reference line support in visualization customizations ([faef43e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/faef43e96523eeb1c0ddaaecd0862570f93bb252))
* **all:** added support for reference lines on visualizations with multiple properties ([0a042e8](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/0a042e89a5d02a7c3a5c508f71a4ceeadcc5c8cc))

### Bug Fixes

* **all:** fixed issue with maximizing charts with multiple props ([5d4d2c2](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/5d4d2c271dc75ad49da267d195e6faa86f7d588c))
## [2.4.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.3.0...2.4.0) (2026-01-03)

### Features

* **all:** add better support for lists. The values are now considered in isolation and aggregated correctly ([933f5b3](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/933f5b31c5fe1311ff74a8d81cb8a1931b8ef6d3))

### Bug Fixes

* **all:** fixed broken test ([bf3db4a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/bf3db4ade3ec67171303afc1dc395550afbaae2a))
## [2.3.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.2.1...2.3.0) (2025-12-22)

### Features

* **all:** added support for creating visualizationss with multiple properties ([c33ee52](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c33ee52f9858dd93ff9ac05bc71e51972b4970bf)), closes [#68](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/68)
## [2.2.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.2.0...2.2.1) (2025-12-20)

### Bug Fixes

* **all:** fixed default state for show empty values ([0a0f59c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/0a0f59ca342dec5fc0375357ba5a5b2309eadd4b))
## [2.2.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.1.0...2.2.0) (2025-12-17)
## [2.1.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/2.0.0...2.1.0) (2025-12-17)

### Features

* **all:** enabled adding multiple visualizations for the same property ([5518bca](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/5518bca34deb86a2d598860071279a29ca9b3b82)), closes [#51](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/51)
## [2.0.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.9.0...2.0.0) (2025-12-16)

### Features

* **all:** enabled changing the time frame for the life tracking grid (base view options) ([39ab134](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/39ab134b1dc85bcbe97179479cf3c6b443c8f110))

### Bug Fixes

* **all:** filtered the dataset given to the bulk processing command ([1180217](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1180217c1fa355aa3f12d988c3e371d39cc4078a))
## [1.9.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.8.1...1.9.0) (2025-12-16)

### Features

* **all:** enabled changing the time frame for the life tracker view ([671c6d1](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/671c6d1cad8b06257758036774474df751f50bf8))
* **all:** improved visualizations resizing based on available space ([ee0c7a3](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/ee0c7a3ad02fe51fb94560f675301787af9d3bba))

### Bug Fixes

* **all:** removed visualization as soon as a property is removed from the life tracker view ([3511f83](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3511f830542f7e572f116e3fde3ebfa8df24e0f1))
## [1.8.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.8.0...1.8.1) (2025-12-16)

### Features

* **all:** enabed copying an existing property definition ([51c1817](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/51c18170bc1f6fd3985f8466cca77f01e859bdea)), closes [#20](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/20)
## [1.8.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.7.0...1.8.0) (2025-12-16)

### Features

* **all:** added more per-visualization customization options for heatmaps ([cd46c57](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/cd46c57245d4e33c17f8222460eec5e7bc8f7527))
* **all:** enabled customizing visualization colors ([e3bee7c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/e3bee7c6a6f428220dac28e3ca027269c259793b))

### Bug Fixes

* **all:** better handled color customization for boolean pie and doughtnut charts ([01f5cfd](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/01f5cfdb5eccba4bed5fe2e9983082b077c84054))
* **all:** fixed tooltip display for heatmaps ([fefc112](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fefc112980c3fc83b4c138e39ba0c67521c6bd60))
## [1.7.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.6.0...1.7.0) (2025-12-15)

### Features

* **all:** enabled using default values in the data entry modal ([f103c41](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f103c410facc7ec36a35736a18dfd246b981c75a))
* **all:** made the grid responsive (becomes a cards view on mobile) ([d73b435](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d73b435176b0dd3442524877ff1958f6a5f9bb6b))
## [1.6.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.5.0...1.6.0) (2025-12-15)

### Features

* **all:** added support for rendering visualizations for formulas ([a313a66](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a313a661c5d84e0206244f6964a23f941eed0ad6))
* **all:** added support for rendering visualizing properties (eg file tags as a cloud) ([0c860ff](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/0c860ff6805cf7f9dd9abeb0a5dca0ff3f78fd6f))
* **all:** better handled different chart types and fixed rendering ([3f2294e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3f2294ed45c4514931588bc69accb4ba9358146f))
* **all:** enabled reordering property definitions ([c0e3607](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c0e3607e7eb8451df947fd95c9d4bf6769407caf))
* **all:** harmonized label generation across all chart types ([0901709](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/0901709d92bf37cd9ceefaf4194ad0218b12f60a))
* **all:** normalized chart sizes ([5b02b7d](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/5b02b7dd52f288f0148be24c592b107da585165e))
* **all:** reduced the number of visualization re-renders after configuration or data changes ([1d1771c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1d1771c5cc717f3839805c6f00859bc2e7a1fd4c))
* **all:** removed the card height setting in the Life Tracker Base view ([07a13ea](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/07a13eafdcae278a90fbae5bdc1c9cdfd453f1b8))

### Bug Fixes

* **all:** added some delay to validations in the grid to avoid losing input focus too quickly ([928c998](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/928c9982a359bba509e994da6da581a3c66fb15b))
* **all:** fixed issue where the visualization context menu did not reflect the current state ([457fe92](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/457fe925f0635f1024f8b9611ec3e8f8ca0dda09)), closes [#38](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/38)
* **all:** fixed label positioning for timeline chart ([a46ab1f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a46ab1f35e2b74403432bf96b49d0dec4025a8c0))
* **all:** fixed labels for timeline charts ([bacce60](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/bacce60578df992e84104aabc6f908f045b19b77))
* **all:** stop animations when maximizing/minimizing charts ([56e9a61](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/56e9a61037bfb1082085e9e1e902d41f00a53c31))
* **all:** the cached data is now updated correctly when base data changes ([3d25480](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/3d25480687c9ffa6c7d8fdecc870bb13b5060c38))
## [1.5.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.4.0...1.5.0) (2025-12-14)

### Features

* **all:** added mobile support for the data entry modal ([fb9ceef](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fb9ceefc8053cef60eb1c83ab52a41c1d250fc24))
## [1.4.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.3.0...1.4.0) (2025-12-14)

### Features

* **all:** better handle the date anchor setting and add support for more date/time formats ([b8b4c6a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b8b4c6acbc4c2c8bccc6329ed39ddb428d003332))
* **all:** display boolean values more nicely (True|False instead of true|false) ([b4ab3bc](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/b4ab3bc2f71e879c8c68f0ca70725542478ed907))
* **all:** improved performances of the Life Tracker view ([546256e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/546256e523d2ec34f938e0797c2c35e99538d5cc))

### Bug Fixes

* **all:** fixed rendering of the property edition modal (space for slider vs space for input) ([a946f3a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a946f3ab25006f5a66efe47576798cb46ce9972e))
## [1.3.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.2.0...1.3.0) (2025-12-14)

### Features

* **all:** assigned colors based on value for boolean data ([87b1108](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/87b11086086447f9588197381251867d9068b291)), closes [#32](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/32)
* **all:** improved performances by limiting re-rendering ([1693b09](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1693b09fc641373dd921e228dad54189b34e72e0))
* **all:** improved rendering of line charts ([09ccb15](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/09ccb15320e3501cd0d0a30237472a38f278e3f4))

### Bug Fixes

* **all:** improved rendering of heatmap visualizations (fixed misalignment) ([4cf4841](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4cf48419cb2532f905703dd42b9c067d5c49c9f4))
## [1.2.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.1.1...1.2.0) (2025-12-13)

### Features

* **all:** added batch mode support for the command and modal ([bb8eb22](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/bb8eb2272784dc3a5247c0088bbc4eda4f2d374a))
* **all:** added capture command and a new grid base view type ([2b3ade0](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/2b3ade0bb65738780a48c8d3e584e21c3ff71b31))
* **all:** enhanced handling of empty/null values in visualizations (new setting) ([a1c8fff](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a1c8ffff5e928de812dc0cf914e04a02c32dc774))
* **all:** improved navigation across properties with the modal ([a38ce9a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a38ce9a64329578a1b16697d4ad3681cdfb16ecb))
* **all:** improved validation in modal and grid. Only valid values may be entered now ([905c769](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/905c76912b4cd209a3ae09955340c5905abc951e))

### Bug Fixes

* **all:** fixed bug where the heatmap color did not changed according to the setting ([d94e746](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d94e74671c13952339ee8b558df654f0551cb5fe))
## [1.1.1](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.1.0...1.1.1) (2025-12-12)

### Bug Fixes

* **all:** fixed issue where after minimizing a maximized card, another was maximized ([08eb94e](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/08eb94e53625249c26552efe4e7ee31aca12383a)), closes [#11](https://github.com/dsebastien/obsidian-life-tracker-base-view/issues/11)
* **all:** fixed the release workflow to name the tags correctly ([34cd4d5](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/34cd4d5ad241b64c16b5c00abe0569578be562e6))
## [1.1.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1.0.0...1.1.0) (2025-12-12)

### Features

* **all:** avoid fully recreating the base view when grid settings are changed (eg number of columns) ([e1747d7](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/e1747d75aff92445e19d7722ff0bbb088e78d5db))
* **all:** renamed the plugin (wider scope) ([cb4832c](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/cb4832cd9855f48d7975729ee3d2bad785b40584))
## [1.0.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/0.2.0...1.0.0) (2025-12-12)

### Bug Fixes

* **all:** fix matching between columns and global visualization presets ([c16932a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c16932a4c003770c47f79d8cb87ee0396cae943b))
## [0.2.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/0.1.0...0.2.0) (2025-12-12)

### Features

* **all:** added new visualization types ([4c3af8a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4c3af8ae6d1371beed3aa2e193a2a3058cbf6c27))

### Bug Fixes

* **all:** fix issue with settings update ([34b81eb](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/34b81ebd1637c1dbaf47bb700c7767d5f4310dc7))
## [0.1.0](https://github.com/dsebastien/obsidian-life-tracker-base-view/compare/1e4cacab4c98354c4e36114638c3e4463f8ae651...0.1.0) (2025-12-12)

### Features

* **all:** adapt visualizations based on date granularity ([4c1eaa8](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4c1eaa8fde70ba1860855418647d0b911714122b))
* **all:** added github ci and release workflows ([834e301](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/834e3014f900a1f4ff3e8a72ed8a465fb1abc03e))
* **all:** added plugin shell ([1e4caca](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1e4cacab4c98354c4e36114638c3e4463f8ae651))
* **all:** added release scripts ([fe6078b](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/fe6078b04d7201111edaf093c457342f3a1eaa1a))
* **all:** added setting for the animation duration ([7a20356](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/7a20356995cbff56b8ec1d72e790f56bc2cfb400))
* **all:** handle copying the assets in the build script and also copying the required files ([c8a89c1](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/c8a89c16180fba73668a66e115a60bb58419c278))
* **all:** improve the display and controls ([f5c890a](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/f5c890a8b0d79585b90b5f1cd2467d6644a5da29))
* **all:** improved animations (show values over time) ([a30a8a1](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/a30a8a12ecc85ac6b8dc4bf67aaee37b2b61eabf))
* **all:** initial implementation (vibe-coded) ([d6dd100](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/d6dd10058362926e84738276f6677baf9affe85c))
* **all:** removed animations for heatmaps (nok) ([1178a1f](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/1178a1ffe084166921f56e08c4d1f77126a9fe5c))
* **all:** updated build to also take care of the CSS with Tailwind ([4091553](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4091553d491051d4d8874438555fa49f8d0787ae))
* **build:** handle copying manifest.json and versions.js in the build script ([4aff9ff](https://github.com/dsebastien/obsidian-life-tracker-base-view/commit/4aff9ff22ea4b9ccb6a735e56e6db3d499b91948))

















































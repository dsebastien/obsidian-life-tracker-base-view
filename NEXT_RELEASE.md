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

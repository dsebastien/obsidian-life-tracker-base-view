---
title: Overlays
nav_order: 10
---

# Overlay Charts

Overlay charts combine multiple properties on a single visualization, making it easy to spot correlations and patterns.

## Creating an Overlay

1. Click **Create overlay** in the view controls
2. Select 2 or more properties from the list
3. Choose a name for the overlay (e.g., "Sleep vs Mood")
4. Select a chart type (Line, Bar, or Area)
5. Click **Create**

The overlay appears as a new card in your grid.

## Supported Chart Types

Only cartesian charts support overlays:

- **Line Chart**: Best for comparing trends
- **Bar Chart**: Best for comparing values
- **Area Chart**: Best for comparing volume
- **Range Chart**: Best for start-to-end spans (see [Range Charts](#range-charts))

## Editing an Overlay

Right-click the overlay card and select **Edit overlay** to:

- Change the display name
- Switch chart type
- Add or remove properties
- Configure reference lines per property
- Toggle individual visualization hiding
- Choose a **Value format**: a number, or a duration read from seconds (`m:ss`) or minutes (`h:mm`), for the axis and tooltips
- Choose how **Outliers** are handled: fit the scale to the bulk of the data (default) or show all values
- Turn on **Reverse y-axis** (range charts only): the smallest value goes on top

Changes show as soon as you save the overlay.

## Hide Individual Visualizations

When you combine properties into an overlay, you may want to hide their separate cards to reduce visual clutter.

In the overlay edit modal:

1. Enable **Hide individual visualizations**
2. The separate cards for each property in the overlay will be hidden
3. Only the combined overlay chart is shown

**Note**: If a property is in multiple overlays, it's hidden if ANY overlay has this option enabled.

## Reference Lines in Overlays

Each property in an overlay can have its own reference line:

1. Edit the overlay
2. In the **Reference lines** section, toggle each property
3. Enter target values for enabled properties
4. Lines are color-coded to match each property's dataset

A range chart takes clock times here: see [Range Charts](#range-charts).

## Range Charts

A range chart draws one floating bar per period, spanning from a **start**
property's value to an **end** property's value — built for activity times:

- **Sleep**: `To Bed` → `Wake Up`
- **Work hours**: `Work Start` → `Work End`
- **Numeric spreads**: `Min Weight` → `Max Weight`

Create one like any overlay ("Add overlay" → chart type **Range chart**), with
**exactly 2 properties**: the first selected property is the start, the second
the end.

Value handling:

- Values can be times of day (`23:30`), datetimes (the time part is used), or
  plain numbers.
- If any value is a time, the whole chart runs in time mode: the y-axis and
  tooltips read as clock times (`HH:mm`).
- Spans that end "before" they start cross midnight and are drawn into the
  next day: a 23:30 → 07:15 night renders as one continuous bar. Late-evening
  and small-hours start times cluster on one band instead of jumping between
  the axis ends.
- A period missing either property shows no bar.

**Reverse y-axis**: by default the axis grows upward, so a night is drawn with
bedtime at the bottom and wake-up at the top. Turn on **Reverse y-axis** in the
overlay editor (right-click the card) to put the smallest value on top: a night
then reads from bedtime down to wake-up, in time order, like a calendar. Only
the direction changes; the values, the tooltips and the CSV export stay the
same. The option shows only when the chart type is **Range chart**
(`reverseYAxis: true` on the overlay in the `.base` file).

**Reference lines**: the start and the end property can each have a reference
line, set in the overlay editor's **Reference lines** section — a 7:30 wake-up
target, or a 23:00 bedtime.

- Type a clock time (`7:30`) or a plain number. A time is stored in hours
  (`7:30` is `7.5`).
- The start property's line is drawn among the bar starts and the end
  property's among the bar ends. On a chart of nights, a `7:30` line on the
  wake-up property sits with the wake-ups, past midnight, and a `23:00` line on
  the bedtime property sits with the bedtimes.
- A target outside your data is still shown: the axis grows to include it,
  unless the overlay has a fixed scale.
- The lines use the next colors of the chart's color scheme, so they stay
  visible where they cross the bars.
- With **Reverse y-axis** on, the lines flip with the bars.

Per-period aggregation, targets, and the legend do not apply to range charts;
clicking a bar opens the period's notes, and CSV export writes the formatted
times.

## Legend

Overlay charts always show a legend to identify each property's line/bar/area. The legend uses the property display names.

## Positioning an Overlay

By default, overlay cards appear at the end of the grid, after all individual property cards. To move an overlay before or between property cards, drag the grip handle (⋮⋮) in the overlay's top-left corner to a new position. See [Reorder Cards](usage.html#reorder-cards) for details.

## Data Requirements

- All properties must have compatible numeric data
- Data is aligned by time period based on the view's granularity
- Missing data points show gaps in the visualization

## Use Cases

### Health Correlations

Combine sleep, mood, and energy to see how they relate:

- **Properties**: sleep_hours, mood, energy_level
- **Chart type**: Line
- **Insight**: See if poor sleep affects next-day mood

### Exercise Impact

Track exercise against recovery metrics:

- **Properties**: exercise_duration, soreness, recovery_score
- **Chart type**: Area
- **Insight**: Find optimal exercise frequency

### Habit Stacking

Monitor related habits together:

- **Properties**: meditation_minutes, journal_completed, water_intake
- **Chart type**: Bar
- **Insight**: See which habits you're consistent with

### Work-Life Balance

Compare work and personal metrics:

- **Properties**: work_hours, personal_time, stress_level
- **Chart type**: Line
- **Insight**: Identify when work impacts personal life

## Tips

- **Start with 2-3 properties**: Too many lines become hard to read
- **Use similar scales**: Properties with vastly different ranges may need separate overlays
- **Consider color schemes**: Choose schemes where colors are easy to distinguish
- **Name overlays descriptively**: Makes it easy to understand at a glance
- **Hide individuals when focused**: Use the hide option when you only care about correlations

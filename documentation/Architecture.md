# Architecture

## Overview

Obsidian plugin providing a custom Base View ("Life Tracker") for visualizing tracked data.

## Directory Structure

```
src/
  main.ts                    # Re-export only
  app/
    plugin.ts                # Plugin lifecycle, settings management, view registration
    settings/
      settings-tab.ts        # Plugin settings UI (tab navigation)
      property-definition-section.ts # "Property definitions" tab
      visualization-preset-section.ts # "Visualizations" tab
      date-settings-section.ts # "Dates" tab (week start, filename date patterns)
    types/
      plugin-settings.intf.ts      # PluginSettings, PropertyVisualizationPreset, FilenameDatePattern
      property-definition.types.ts # PropertyDefinition, PropertyType, NumberConstraint
      column-config.types.ts       # ColumnVisualizationConfig, ScaleConfig
      visualization-type.intf.ts   # VisualizationType enum
      time-granularity.intf.ts     # TimeGranularity enum
      visualization-options.intf.ts # UI options for menus/cards
      visualization.types.ts       # Data structures for visualizations
      date-anchor.types.ts         # Date anchor types
    commands/
      index.ts                     # Command registration
      capture-command.ts           # Capture properties / Capture today (per destination)
      capture-note.ts              # Find or create a destination's note (daily note or capture target)
      capture-target-commands.ts   # One "Capture today: <target>" command per target, re-synced on settings change
      quick-add-command.ts         # Quick add panel, ribbon and obsidian:// link
    services/
      capture-target.utils.ts      # Pure: property → target, note matching, layout, free names, creation values
      capture-target.service.ts    # Vault: scan the target folder, plan creation, write creation values
      date-anchor.service.ts       # Extract dates from entries (filename, properties)
      data-aggregation.service.ts  # Aggregate data for visualizations
      frontmatter.service.ts       # Read/write frontmatter properties
      chart-aggregation.utils.ts   # Chart-specific aggregation (incl. date-per-note)
      outlier.utils.ts             # Quartiles, Tukey fences, IQR = 0 fallback, withoutOutliers
      series-gaps.utils.ts         # Gap breaks, per-segment moving average (#185)
      date-grouping.utils.ts       # Time period grouping
    view/
      life-tracker-view.ts         # Main BasesView (visualizations)
      grid-view/
        grid-view.ts               # Grid BasesView (card editing)
        grid-view-options.ts       # Grid view options
      view-options.ts              # Life tracker view options
      grid-settings.utils.ts       # Grid settings: read from config, write only user changes (#189)
      column-config.service.ts     # Per-column config management (memoized per render cycle)
      card-title.utils.ts          # Card title: own title or property name (3.4.0)
      card-order.service.ts        # Manual order + pinning reconciliation
      card-order.types.ts          # Order/pin config keys and serialization
      maximize-state.service.ts    # Card maximize/minimize state
      visualization-config.helper.ts # Build visualization configs
    components/
      ui/
        card-context-menu.ts       # Right-click menu
        column-config-card.ts      # Unconfigured property card
        grid-controls.ts           # Column/height controls
        empty-state.ts             # No data states
        tooltip.ts                 # Shared tooltip
      editing/
        property-editor.ts         # Property editor factory
        text-editor.ts             # Text/dropdown editor
        number-editor.ts           # Number/slider editor
        boolean-editor.ts          # Toggle/checkbox editor
        date-editor.ts             # Date/datetime editor
        list-editor.ts             # Pill/chip list editor
        validation.utils.ts        # Validation functions
      modals/
        property-capture-modal.ts  # Capture/edit modal
      visualizations/
        base-visualization.ts      # Abstract base class
        heatmap/                   # GitHub-style heatmap
        chart/                     # Chart.js wrapper (line, bar, area, pie, etc.)
          chart-initializers.ts    # Chart.js configs per type; time / note-name x-axes
          cartesian-datasets.utils.ts # Pure: line/bar/area datasets, MA emphasis, outlier markers
          y-axis-plan.utils.ts     # Pure: y range, tick step, outlier clamping
          range-axis.utils.ts      # Pure: which hours of a clock axis get a label
          time-axis.utils.ts       # Pure: date-per-note bounds, bar width, interaction mode
          date-ticks.utils.ts      # Pure: calendar-aligned ticks for the date-per-note axis
          reference-lines.utils.ts # Reference / target line specs and labels
          chart-format.utils.ts    # Tooltip number format, note-type suffix stripping
        tag-cloud/                 # Frequency-sized tags
        timeline/                  # Date distribution
  utils/
    date.utils.ts            # Date math, formatting, time frames, week start
    filename-date.utils.ts   # Filename date parsing: built-in + {{token}} patterns
    color.utils.ts           # Heatmap color scales
    value.utils.ts           # Extract values from Obsidian Value types
    value-format.utils.ts    # Number / duration display formats, duration tick ladder (3.4.0)
    log.utils.ts             # Debug logging
  styles.src.css             # Tailwind source (compiled to styles.css)
```

## Key Components

### Plugin (`plugin.ts`)

- Registers two BasesViews: life-tracker, life-tracker-grid
- Manages immutable settings with immer
- Notifies views on settings changes
- Registers capture command

### Base Views

#### LifeTrackerView (`view/life-tracker-view.ts`)

- Extends `BasesView`
- Renders grid of visualization cards
- Delegates to services for data processing
- Creates visualization instances per property
- Reads its grid settings (time frame, columns) from the view config on every render; writes one only on a user change in the control bar (`grid-settings.utils.ts`)

#### GridView (`view/grid-view/grid-view.ts`)

- Card-based editing interface
- One card per note with all property fields
- Full-size editors (not compact)
- Debounced auto-save as you edit (no explicit Save/Reset buttons); pending
  edits are flushed before teardown
- Visual indicators for invalid values

### Property Editors

Factory pattern (`property-editor.ts`) creates type-specific editors:

- **TextEditor**: Plain input or dropdown if `allowedValues` defined
- **NumberEditor**: Number input with optional slider for ranges
- **BooleanEditor**: Toggle switch or compact checkbox
- **DateEditor**: Native date/datetime-local picker
- **ListEditor**: Pill/chip interface with autocomplete suggestions

All editors:

- Validate input against property definitions
- Report changes via `onChange` callback
- Support compact mode for table cells

### Services

- **DateAnchorService**: Resolves date for each entry. Automatic chain: filename pattern > `date` > `created` > ctime; a view's date anchor property comes first when set. Filename parsing goes through `parseDateFromFilename`, which tries the user's custom `{{token}}` patterns first, then the built-in ISO formats (issue #139)
- **DataAggregationService**: Groups data by time granularity, produces visualization-ready structures
- **FrontmatterService**: Read/write frontmatter, validate against property definitions
- **ColumnConfigService**: Manages per-property visualization configs (persisted in view config)
- **MaximizeStateService**: Handles card maximize/minimize state (keyed by visualization ID, not property ID — see issue #151), escape key handler

### Visualizations

All extend `BaseVisualization`:

- `HeatmapVisualization`: GitHub contribution-style grid
- `ChartVisualization`: Chart.js wrapper for 9 chart types
- `TagCloudVisualization`: Frequency-weighted tags
- `TimelineVisualization`: Horizontal date distribution

## Data Flow

```
BasesEntry[] → DateAnchorService → DataAggregationService → Visualization.render()
```

1. Entries from Obsidian Bases API
2. Date anchors resolved per entry
3. Data aggregated by granularity
4. Visualization renders to DOM

## Cartesian Chart Pipeline (3.4.0)

```
ChartData → buildCartesianReferenceLines → buildCartesianModel (planYAxis) → initCartesianChart
```

- `buildCartesianModel` is shared by the first render and incremental updates, so both apply the same y-axis plan, clamping and marker datasets. An update whose marker datasets differ (outliers appear or disappear) falls back to a full render.
- Tooltips read real values through a `getChartData()` getter, so a clamped point always reports its real value after updates. They show a value mapping's text only for points that `isSingleEntryPoint` accepts (one note, not a computed series).
- Gap breaks (`ChartData.gapBreaks`, from `gapBreaksFor`) are computed before the running total and the moving average; `initCartesianChart` hides the segments that cross them with Chart.js `segment` styles, read through the same getter so incremental updates move them.
- The date-per-note axis uses a linear x scale over epoch ms and sets its ticks in `afterBuildTicks` from `buildDateTicks` (no Chart.js date adapter is bundled).

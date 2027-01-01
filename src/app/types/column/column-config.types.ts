import type { BasesPropertyId } from 'obsidian'
import { VisualizationType } from '../visualization/visualization-type.intf'
import type { ChartColorScheme, HeatmapPresetName } from '../../../utils/color.utils'
import type { HeatmapColorScheme } from '../visualization/visualization.types'
import { TimeGranularity, TIME_GRANULARITY_OPTIONS } from '../visualization/time-granularity.intf'

/**
 * What a visualization's `colorScheme` can hold: the name of a built-in chart or
 * heatmap preset, or — for heatmaps only — an inline custom scheme such as a
 * value → color mapping (issue #82).
 *
 * Charts narrow this with `asChartColorScheme()`; heatmaps resolve it with
 * `normalizeHeatmapColorScheme()` plus a `HEATMAP_PRESETS` lookup.
 */
export type StoredColorScheme = ChartColorScheme | HeatmapPresetName | HeatmapColorScheme

/**
 * Scale configuration for numeric visualizations
 */
export interface ScaleConfig {
    /** Minimum value for the scale (null = auto-detect from data) */
    min: number | null
    /** Maximum value for the scale (null = auto-detect from data) */
    max: number | null
}

/**
 * Reference line configuration for cartesian charts
 * Displays a horizontal line at a specific Y-axis value (e.g., target/goal)
 */
export interface ReferenceLineConfig {
    /** Whether the reference line is enabled */
    enabled: boolean
    /** The Y-axis value where the line should be drawn */
    value: number
    /** Optional custom label (defaults to "Target: {value}") */
    label?: string
}

/**
 * What a target measures inside each period (issue #6).
 *
 * - `count`: number of entries with a meaningful value — "meditate 5 days/week"
 *   when there is one note per day
 * - `days`: number of distinct days with at least one meaningful value — stays
 *   right when several notes share a day (a gym session and a through-the-day
 *   session)
 * - `sum`: total of the values — "150 squats/week"
 * - `average`: mean of the values — "average mood of at least 7"
 * - `latest`: the most recent value in the period — "weigh at most 80kg"
 */
export type TargetMetric = 'count' | 'days' | 'sum' | 'average' | 'latest'

/** Every valid target metric, for runtime validation of stored config */
export const TARGET_METRICS: readonly TargetMetric[] = ['count', 'days', 'sum', 'average', 'latest']

/**
 * Whether hitting the target means reaching it or staying under it (issue #6)
 */
export type TargetDirection = 'at-least' | 'at-most'

/** Every valid target direction, for runtime validation of stored config */
export const TARGET_DIRECTIONS: readonly TargetDirection[] = ['at-least', 'at-most']

/**
 * A goal to track a property against (issue #6).
 *
 * Read as one sentence: "<metric> of <property> per <period> must be
 * <direction> <value>". "Meditate 5 days a week" is
 * `{ metric: 'count', period: 'weekly', direction: 'at-least', value: 5 }`.
 */
export interface TargetConfig {
    /** Whether the target is active */
    enabled: boolean
    /** The number to reach (at-least) or stay under (at-most) */
    value: number
    /** What is measured inside each period */
    metric: TargetMetric
    /** The window the target applies to */
    period: TimeGranularity
    /** Whether success means reaching the value or staying under it */
    direction: TargetDirection
    /**
     * Fraction of the target (0-1) below which progress reads as "behind"
     * rather than "close". Defaults to `DEFAULT_TARGET_WARN_THRESHOLD`.
     */
    warnThreshold?: number
    /** Optional unit shown next to the numbers, e.g. "reps" or "kg" */
    unit?: string
}

/** Default point where progress stops reading as "close" and starts as "behind" */
export const DEFAULT_TARGET_WARN_THRESHOLD = 0.5

/**
 * What the x-axis of a cartesian chart plots (issue #69).
 * - 'date': group entries into time periods via the date anchor (default —
 *   preserves prior behavior)
 * - 'note-name': one point per note, labeled with the note's name, in the
 *   view's own sort order. Entries need no date anchor on this axis
 * - 'date-per-note': one point per note at its own date anchor, on a
 *   time-proportional axis, with no per-period aggregation (3.4.0). Notes
 *   without a date anchor are skipped
 */
export type XAxisSource = 'date' | 'note-name' | 'date-per-note'

/** Every valid x-axis source, for runtime validation of stored config */
export const X_AXIS_SOURCES: readonly XAxisSource[] = ['date', 'note-name', 'date-per-note']

/**
 * Default x-axis source when none is configured.
 */
export const DEFAULT_X_AXIS_SOURCE: XAxisSource = 'date'

/**
 * How a card displays its values (3.4.0). Stored per visualization in the
 * `.base` view config, so it travels with the Base.
 * - 'number': plain numbers (default — preserves prior behavior)
 * - 'duration-mm-ss': the value is a number of seconds, shown as `m:ss`
 *   (`h:mm:ss` from one hour), e.g. a pace of 330 s/km reads `5:30`
 * - 'duration-h-mm': the value is a number of minutes, shown as `h:mm`,
 *   e.g. 95 minutes of sleep reads `1:35`
 */
export type ValueFormat = 'number' | 'duration-mm-ss' | 'duration-h-mm'

/** Every valid value format, for runtime validation of stored config */
export const VALUE_FORMATS: readonly ValueFormat[] = ['number', 'duration-mm-ss', 'duration-h-mm']

/** Default value format when none is configured */
export const DEFAULT_VALUE_FORMAT: ValueFormat = 'number'

/** UI labels for the value formats, in menu order */
export const VALUE_FORMAT_OPTIONS: ReadonlyArray<{ value: ValueFormat; label: string }> = [
    { value: 'number', label: 'Number' },
    { value: 'duration-mm-ss', label: 'Duration: seconds as m:ss' },
    { value: 'duration-h-mm', label: 'Duration: minutes as h:mm' }
]

/**
 * Read a value format from view config. The `.base` file can be hand-edited,
 * so an unknown value is dropped (number format) rather than leaking through.
 */
export function normalizeValueFormat(raw: unknown): ValueFormat | undefined {
    return VALUE_FORMATS.includes(raw as ValueFormat) ? (raw as ValueFormat) : undefined
}

/**
 * How a cartesian chart's auto-scaled y-axis treats outliers (3.4.0).
 * - 'fit': the axis fits the bulk of the data; values beyond Tukey's far-out
 *   fences are drawn at the axis edge with a marker (default)
 * - 'show-all': the axis covers every value, as before 3.4.0
 * An explicit scale always wins over both.
 */
export type OutlierMode = 'fit' | 'show-all'

/** Every valid outlier mode, for runtime validation of stored config */
export const OUTLIER_MODES: readonly OutlierMode[] = ['fit', 'show-all']

/** Default outlier mode when none is configured */
export const DEFAULT_OUTLIER_MODE: OutlierMode = 'fit'

/** UI labels for the outlier modes, in menu order */
export const OUTLIER_MODE_OPTIONS: ReadonlyArray<{ value: OutlierMode; label: string }> = [
    { value: 'fit', label: 'Fit the scale to the bulk' },
    { value: 'show-all', label: 'Show all values' }
]

/**
 * Read an outlier mode from view config; anything unknown reads as the default
 */
export function normalizeOutlierMode(raw: unknown): OutlierMode | undefined {
    return OUTLIER_MODES.includes(raw as OutlierMode) ? (raw as OutlierMode) : undefined
}

/**
 * How multiple data points in the same time period are combined into a single value.
 * - 'average': arithmetic mean (default — preserves previous behavior)
 * - 'sum': add the values together (e.g., total workout calories across multiple sessions per day)
 */
export type AggregationMethod = 'average' | 'sum'

/**
 * Default aggregation method when none is configured.
 */
export const DEFAULT_AGGREGATION_METHOD: AggregationMethod = 'average'

/**
 * Configuration for a single visualization
 */
export interface ColumnVisualizationConfig {
    /** Unique visualization ID (for multiple visualizations per property) */
    id: string
    /** The property ID this config applies to */
    propertyId: BasesPropertyId
    /** User-selected visualization type */
    visualizationType: VisualizationType
    /** Display name (cached from when configured) */
    displayName: string
    /**
     * The card's own title, set from "Card title…" in its menu (3.4.0).
     * Absent or empty: the card shows the property's display name
     */
    title?: string
    /** Timestamp when configured */
    configuredAt: number
    /** Scale configuration for numeric visualizations (Heatmap, BarChart, LineChart) */
    scale?: ScaleConfig
    /** Preset name, or an inline custom heatmap scheme (issue #82) */
    colorScheme?: StoredColorScheme
    /** Heatmap cell size override (pixels) */
    heatmapCellSize?: number
    /** Heatmap show month labels override */
    heatmapShowMonthLabels?: boolean
    /** Heatmap show day labels override */
    heatmapShowDayLabels?: boolean
    /** Reference line configuration for cartesian charts */
    referenceLine?: ReferenceLineConfig
    /** How to combine multiple values within a time period (cartesian/bubble charts) */
    aggregationMethod?: AggregationMethod
    /** Rolling mean window for line/area charts; undefined = off (issue #101) */
    movingAveragePeriod?: number
    /** Plot the cumulative total instead of the per-period value (issue #142) */
    runningTotal?: boolean
    /** Goal to track this property against (issue #6) */
    target?: TargetConfig
    /** What the x-axis plots: time periods or one point per note (issue #69) */
    xAxisSource?: XAxisSource
    /** How values are displayed: plain numbers (default) or durations */
    valueFormat?: ValueFormat
    /** Whether outliers may set the auto-scaled y-axis (default: they don't) */
    outliers?: OutlierMode
    /**
     * Compute the moving average and the trend without the outliers (issue
     * #186). Absent = off
     */
    excludeOutliersFromAverage?: boolean
    /**
     * Break the line across long gaps on a date axis (issue #185). Absent =
     * on, so cards saved before the option get it too; only `false` is stored
     */
    breakLineAcrossGaps?: boolean
}

/**
 * Visualization types that support scale configuration
 */
export const SCALE_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.Heatmap,
    VisualizationType.BarChart,
    VisualizationType.LineChart,
    VisualizationType.AreaChart,
    VisualizationType.RadarChart,
    VisualizationType.ScatterChart,
    VisualizationType.BubbleChart
]

/**
 * Check if a visualization type supports scale configuration
 */
export function supportsScale(vizType: VisualizationType): boolean {
    return SCALE_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that support color scheme configuration
 * All chart types plus Heatmap and Timeline. Excludes TagCloud.
 */
export const COLOR_SCHEME_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.Heatmap,
    VisualizationType.BarChart,
    VisualizationType.LineChart,
    VisualizationType.AreaChart,
    VisualizationType.PieChart,
    VisualizationType.DoughnutChart,
    VisualizationType.RadarChart,
    VisualizationType.PolarAreaChart,
    VisualizationType.ScatterChart,
    VisualizationType.BubbleChart,
    VisualizationType.Timeline
]

/**
 * Check if a visualization type supports color scheme configuration
 */
export function supportsColorScheme(vizType: VisualizationType): boolean {
    return COLOR_SCHEME_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that support reference lines (cartesian charts only)
 */
export const REFERENCE_LINE_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart
]

/**
 * Check if a visualization type supports reference lines
 */
export function supportsReferenceLine(vizType: VisualizationType): boolean {
    return REFERENCE_LINE_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that aggregate multiple values per time period and therefore
 * support choosing between average and sum aggregation.
 * Pie/scatter/tag-cloud/timeline either count occurrences or plot raw points, so
 * sum vs average doesn't apply.
 */
export const AGGREGATION_METHOD_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.Heatmap,
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart,
    VisualizationType.RadarChart,
    VisualizationType.BubbleChart
]

/**
 * Check if a visualization type supports choosing the aggregation method
 */
export function supportsAggregationMethod(vizType: VisualizationType): boolean {
    return AGGREGATION_METHOD_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types whose x-axis can plot note names instead of time
 * periods (issue #69). Only the cartesian trio: every other type either has
 * no x-axis or derives it from something other than the date grouping.
 */
export const X_AXIS_SOURCE_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.AreaChart,
    VisualizationType.BarChart
]

/**
 * Check if a visualization type supports choosing the x-axis source
 */
export function supportsXAxisSource(vizType: VisualizationType): boolean {
    return X_AXIS_SOURCE_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that support a moving-average overlay (issue #101)
 */
export const MOVING_AVERAGE_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.AreaChart
]

/**
 * Check if a visualization type supports a moving-average overlay
 */
export function supportsMovingAverage(vizType: VisualizationType): boolean {
    return MOVING_AVERAGE_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that can plot a running total (issue #142).
 * A cumulative series only reads as progress on a continuous time axis, which
 * rules out the categorical and radial types.
 */
export const RUNNING_TOTAL_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.AreaChart
]

/**
 * Check if a visualization type supports plotting a running total
 */
export function supportsRunningTotal(vizType: VisualizationType): boolean {
    return RUNNING_TOTAL_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that can be driven by a target (issue #6).
 *
 * The progress ring exists to show one, and cartesian charts draw it as a
 * reference line. Everything else has no place to put it.
 */
export const TARGET_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.Progress,
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart
]

/**
 * Validate a target read from view config.
 *
 * View config comes from a `.base` file on disk and can be hand-edited, so
 * every field is checked. A target with a non-numeric value or an unknown
 * metric is dropped entirely rather than half-applied: a ring silently
 * measuring the wrong thing is worse than no ring.
 */
export function normalizeTargetConfig(raw: unknown): TargetConfig | undefined {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined

    const candidate = raw as Record<string, unknown>

    const value = candidate['value']
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined

    const metric = candidate['metric']
    if (!TARGET_METRICS.includes(metric as TargetMetric)) return undefined

    const period = candidate['period']
    if (!TIME_GRANULARITY_OPTIONS.includes(period as TimeGranularity)) return undefined

    const direction = candidate['direction']
    if (!TARGET_DIRECTIONS.includes(direction as TargetDirection)) return undefined

    const warnThreshold = candidate['warnThreshold']
    const unit = candidate['unit']

    return {
        // Absent means enabled: a target written by hand is meant to be on
        enabled: candidate['enabled'] !== false,
        value,
        metric: metric as TargetMetric,
        period: period as TimeGranularity,
        direction: direction as TargetDirection,
        warnThreshold:
            typeof warnThreshold === 'number' && warnThreshold >= 0 && warnThreshold <= 1
                ? warnThreshold
                : DEFAULT_TARGET_WARN_THRESHOLD,
        ...(typeof unit === 'string' && unit.trim() ? { unit: unit.trim() } : {})
    }
}

/**
 * Check if a visualization type supports a target
 */
export function supportsTarget(vizType: VisualizationType): boolean {
    return TARGET_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types whose values can be shown as durations. Pie, doughnut,
 * polar and radar charts plot counts of values, tag clouds and timelines show
 * no numbers: a duration format would mislabel them.
 */
export const VALUE_FORMAT_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.Heatmap,
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart,
    VisualizationType.ScatterChart,
    VisualizationType.BubbleChart,
    VisualizationType.Progress
]

/**
 * Check if a visualization type supports choosing the value format
 */
export function supportsValueFormat(vizType: VisualizationType): boolean {
    return VALUE_FORMAT_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types whose auto-scaled y-axis can ignore outliers: the
 * cartesian trio, the only types with a value axis fitted to the data.
 */
export const OUTLIER_MODE_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart
]

/**
 * Check if a visualization type supports the outlier setting
 */
export function supportsOutlierMode(vizType: VisualizationType): boolean {
    return OUTLIER_MODE_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types that draw a line that can break across gaps in time
 * (issue #185)
 */
export const GAP_BREAK_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.AreaChart
]

/**
 * Check if a visualization type supports breaking its line across gaps
 */
export function supportsGapBreaks(vizType: VisualizationType): boolean {
    return GAP_BREAK_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Window sizes offered for the moving average in the UI
 */
export const MOVING_AVERAGE_PERIOD_OPTIONS = [7, 14, 30]

/**
 * Types rendered on a canvas by Chart.js — the only ones that can export an
 * image (issue #102). Heatmap, tag cloud and timeline are DOM-based.
 */
export const IMAGE_EXPORT_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.RangeChart,
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart,
    VisualizationType.PieChart,
    VisualizationType.DoughnutChart,
    VisualizationType.RadarChart,
    VisualizationType.PolarAreaChart,
    VisualizationType.ScatterChart,
    VisualizationType.BubbleChart
]

/**
 * Check if a visualization type supports exporting a PNG image
 */
export function supportsImageExport(vizType: VisualizationType): boolean {
    return IMAGE_EXPORT_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Map of property IDs to their visualization configs (supports multiple per property)
 * Stored in view config to persist across sessions
 */
export type ColumnConfigMap = Record<BasesPropertyId, ColumnVisualizationConfig[]>

/**
 * Legacy on-disk format from earlier plugin versions: a single visualization config per
 * property, instead of the array-of-configs `ColumnConfigMap` used by the current version.
 *
 * Still consumed by `ColumnConfigService.migrateToArrayFormat` to read configs persisted
 * by older versions and convert them on first load. New writes always use
 * `ColumnConfigMap`, so this type is not "deprecated" — it intentionally describes the V1
 * shape and stays as long as we have to read it from existing vaults.
 */
export type LegacyColumnConfigMap = Record<BasesPropertyId, Omit<ColumnVisualizationConfig, 'id'>>

/**
 * Configuration for an overlay visualization (multiple properties on one chart)
 */
export interface OverlayVisualizationConfig {
    /** Unique visualization ID */
    id: string
    /** Array of property IDs to overlay on the same chart */
    propertyIds: BasesPropertyId[]
    /** Visualization type (only cartesian charts: LineChart, BarChart, AreaChart) */
    visualizationType: VisualizationType
    /** Display name for the overlay card */
    displayName: string
    /** Timestamp when configured */
    configuredAt: number
    /** Scale configuration for Y-axis */
    scale?: ScaleConfig
    /** Color scheme for chart colors */
    colorScheme?: StoredColorScheme
    /** Reference line configurations per property ID (for overlays with multiple properties) */
    referenceLines?: Record<BasesPropertyId, ReferenceLineConfig>
    /** Hide individual visualizations for properties in this overlay (default: false) */
    hideIndividualVisualizations?: boolean
    /** How to combine multiple values within a time period (default: 'average') */
    aggregationMethod?: AggregationMethod
    /** How values are displayed: plain numbers (default) or durations */
    valueFormat?: ValueFormat
    /** Whether outliers may set the auto-scaled y-axis (default: they don't) */
    outliers?: OutlierMode
    /**
     * Draw the y-axis upside down, smallest value on top. Range charts only.
     * Absent = off; only `true` is stored
     */
    reverseYAxis?: boolean
}

/**
 * Map of overlay IDs to their configs
 * Stored in view config to persist across sessions
 */
export type OverlayConfigMap = Record<string, OverlayVisualizationConfig>

/**
 * Visualization types that support overlay mode (multiple properties on one chart)
 * Only cartesian chart types make sense for overlays
 */
export const OVERLAY_SUPPORTED_TYPES: VisualizationType[] = [
    VisualizationType.LineChart,
    VisualizationType.BarChart,
    VisualizationType.AreaChart,
    VisualizationType.RangeChart
]

/**
 * Visualization types that only exist as overlays (issue #81): they combine
 * several properties, so a single-property card can never render them. Kept
 * out of the single-property type pickers and the preset dropdown.
 */
export const OVERLAY_ONLY_TYPES: VisualizationType[] = [VisualizationType.RangeChart]

/**
 * Check if a visualization type can only be created as an overlay
 */
export function isOverlayOnly(vizType: VisualizationType): boolean {
    return OVERLAY_ONLY_TYPES.includes(vizType)
}

/**
 * Check if a visualization type supports overlay mode
 */
export function supportsOverlay(vizType: VisualizationType): boolean {
    return OVERLAY_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Visualization types whose y-axis can be reversed: on a range chart of clock
 * times, a reversed axis reads top to bottom in time order, like a calendar
 */
export const REVERSE_Y_AXIS_SUPPORTED_TYPES: VisualizationType[] = [VisualizationType.RangeChart]

/**
 * Check if a visualization type supports a reversed y-axis
 */
export function supportsReverseYAxis(vizType: VisualizationType): boolean {
    return REVERSE_Y_AXIS_SUPPORTED_TYPES.includes(vizType)
}

/**
 * Whether an overlay draws its y-axis reversed. The config comes from a
 * `.base` file that can be hand-edited: only a real `true` turns it on, and a
 * flag left on an overlay of another type does nothing
 */
export function overlayReversesYAxis(
    overlayConfig: Pick<OverlayVisualizationConfig, 'visualizationType' | 'reverseYAxis'>
): boolean {
    return (
        supportsReverseYAxis(overlayConfig.visualizationType) && overlayConfig.reverseYAxis === true
    )
}

/**
 * Generate a unique visualization ID
 */
export function generateVisualizationId(): string {
    return crypto.randomUUID()
}

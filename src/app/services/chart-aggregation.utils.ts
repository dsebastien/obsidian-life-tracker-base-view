import type { BasesPropertyId } from 'obsidian'
import { compareAsc } from 'date-fns'
import {
    TimeGranularity,
    DEFAULT_AGGREGATION_METHOD,
    type AggregationMethod,
    type BubbleChartData,
    type BubblePoint,
    type ChartData,
    type ChartDataset,
    type PieChartData,
    type ScatterChartData,
    type ScatterPoint,
    type TagCloudData,
    type TagCloudItem,
    type TimelineData,
    type TimelinePoint,
    type TrendInfo,
    type VisualizationDataPoint
} from '../types'
import { formatDateByGranularity, minOf, maxOf } from '../../utils'
import { getTimeKey, normalizeDate } from './date-grouping.utils'
import { isBooleanSeries } from './completion.utils'

/**
 * Capitalize a boolean string value.
 * "true" -> "True", "false" -> "False"
 */
function capitalizeBoolean(label: string): string {
    if (label === 'true') return 'True'
    if (label === 'false') return 'False'
    return label
}

/**
 * Check if data points contain list data (for list property visualization).
 * Returns true if data points have list values that are NOT just numeric/boolean values.
 * A proper list property will have list values but NO numeric or boolean values.
 */
export function hasListData(dataPoints: VisualizationDataPoint[]): boolean {
    // A data point is considered "list data" only if:
    // 1. It has list values, AND
    // 2. It does NOT have a numeric value, AND
    // 3. It does NOT have a boolean value
    // This prevents numeric properties (like sleep_hours: 7) from being treated as lists
    return dataPoints.some(
        (p) => p.listValues.length > 0 && p.numericValue === null && p.booleanValue === null
    )
}

/**
 * Normalize a string for case-insensitive comparison.
 * Trims whitespace and converts to lowercase.
 */
function normalizeForComparison(value: string): string {
    return value.trim().toLowerCase()
}

/**
 * Capitalize first letter of a string.
 */
function capitalizeFirst(value: string): string {
    if (!value) return value
    return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Combine a set of numeric values using the configured aggregation method.
 * 'sum' returns the total; 'average' returns the arithmetic mean.
 * Empty input yields 0 to keep downstream chart math safe.
 */
export function combineValues(values: number[], method: AggregationMethod): number {
    if (values.length === 0) return 0
    const total = values.reduce((a, b) => a + b, 0)
    return method === 'sum' ? total : total / values.length
}

/**
 * Trailing moving average over a chart dataset (issue #101).
 * Each slot is the mean of the non-null values in the window ending at that
 * slot (clamped at the start of the data); slots whose window contains no
 * values stay null, so gaps in the source data don't become zeros.
 */
export function computeMovingAverage(values: (number | null)[], period: number): (number | null)[] {
    return values.map((_, index) => {
        const start = Math.max(0, index - period + 1)
        const window = values.slice(start, index + 1).filter((v): v is number => v !== null)
        if (window.length === 0) return null
        return window.reduce((a, b) => a + b, 0) / window.length
    })
}

/**
 * Cumulative total across periods (issue #142). Values inside a single period
 * are already combined by `combineValues`, so this only accumulates left to
 * right.
 *
 * Nulls are not gaps here, and not zeros:
 * - a period with no value carries the previous total forward, because the
 *   accumulated total genuinely has not changed;
 * - periods before the first value stay null, so nothing is drawn until there
 *   is something to accumulate.
 *
 * The accumulation always starts at 0 at the first slot it is given, so a chart
 * limited to a time frame totals only what that window contains.
 */
export function computeRunningTotal(values: (number | null)[]): (number | null)[] {
    let total: number | null = null
    return values.map((value) => {
        if (value !== null) {
            total = (total ?? 0) + value
        }
        return total
    })
}

/**
 * Change below this magnitude (in percent) is reported as a flat trend
 */
const TREND_FLAT_THRESHOLD_PERCENT = 2

/**
 * Compare the mean of the last N periods against the previous N periods
 * (issue #101). N is min(7, half the data). Returns null when there is not
 * enough data, either window is empty, or the previous mean is 0 (percent
 * change would be undefined).
 */
export function computeTrend(values: (number | null)[]): TrendInfo | null {
    const periodCount = Math.min(7, Math.floor(values.length / 2))
    if (periodCount < 1) return null

    const mean = (slice: (number | null)[]): number | null => {
        const numbers = slice.filter((v): v is number => v !== null)
        if (numbers.length === 0) return null
        return numbers.reduce((a, b) => a + b, 0) / numbers.length
    }

    const recent = mean(values.slice(-periodCount))
    const previous = mean(values.slice(-2 * periodCount, -periodCount))
    if (recent === null || previous === null || previous === 0) return null

    const changePercent = ((recent - previous) / Math.abs(previous)) * 100
    const direction =
        Math.abs(changePercent) < TREND_FLAT_THRESHOLD_PERCENT
            ? 'flat'
            : changePercent > 0
              ? 'up'
              : 'down'

    return { direction, changePercent, periodCount }
}

/**
 * The `unmapped` flags of a dataset, left out when no point needs one
 */
function unmappedFlags(flags: boolean[]): Pick<ChartDataset, 'unmapped'> {
    return flags.some(Boolean) ? { unmapped: flags } : {}
}

/**
 * Aggregate data for chart visualization (line, bar, area).
 */
export function aggregateForChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string,
    granularity: TimeGranularity,
    aggregationMethod: AggregationMethod = DEFAULT_AGGREGATION_METHOD
): ChartData {
    // Filter to points with valid dates (need date for x-axis)
    const validPoints = dataPoints.filter((p) => p.dateAnchor !== null)

    if (validPoints.length === 0) {
        return { propertyId, displayName, labels: [], datasets: [] }
    }

    // Group by time unit
    const grouped = new Map<
        string,
        { date: Date; values: number[]; filePaths: string[]; isUnmapped: boolean }
    >()

    for (const point of validPoints) {
        const date = point.dateAnchor!.date
        const key = getTimeKey(date, granularity)
        const normDate = normalizeDate(date, granularity)

        if (!grouped.has(key)) {
            grouped.set(key, { date: normDate, values: [], filePaths: [], isUnmapped: false })
        }

        const group = grouped.get(key)!
        // Missing values are skipped, not coerced to 0: a 0 would skew
        // averages and render fake zero dips (issue #92)
        if (point.numericValue !== null) {
            group.values.push(point.numericValue)
        }
        group.filePaths.push(point.filePath)
        if (point.isUnmapped) group.isUnmapped = true
    }

    // Sort by date and build result arrays. Periods that exist but have no
    // values (only empty entries, with showEmptyValues on) yield null, which
    // Chart.js renders as a gap.
    const sortedGroups = [...grouped.values()].sort((a, b) => compareAsc(a.date, b.date))
    const resultGroups = sortedGroups.map((g) => ({
        date: g.date,
        value: g.values.length > 0 ? combineValues(g.values, aggregationMethod) : null,
        filePaths: g.filePaths
    }))

    const labels = resultGroups.map((g) => formatDateByGranularity(g.date, granularity))
    const data = resultGroups.map((g) => g.value)
    const filePaths = resultGroups.map((g) => g.filePaths)

    const dataset: ChartDataset = {
        label: displayName,
        data,
        filePaths,
        ...unmappedFlags(sortedGroups.map((g) => g.isUnmapped))
    }

    return {
        propertyId,
        displayName,
        labels,
        datasets: [dataset],
        periodTimes: resultGroups.map((g) => g.date.getTime())
    }
}

/**
 * Note name (basename without extension) from a vault-relative file path.
 */
function noteNameFromPath(filePath: string): string {
    const base = filePath.slice(filePath.lastIndexOf('/') + 1)
    const dot = base.lastIndexOf('.')
    return dot > 0 ? base.slice(0, dot) : base
}

/**
 * Aggregate data for a cartesian chart whose x-axis plots one point per note
 * instead of time periods (issue #69).
 *
 * Points keep the order the entries arrive in — the Base view's own sort
 * order — so the user controls the axis by sorting the view. Entries need no
 * date anchor: this axis exists precisely for Bases whose notes aren't
 * date-shaped. Entries without a value stay null (a gap), never 0
 * (issue #92).
 */
export function aggregateForNoteChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): ChartData {
    if (dataPoints.length === 0) {
        return { propertyId, displayName, labels: [], datasets: [] }
    }

    const labels = dataPoints.map((p) => noteNameFromPath(p.filePath))
    const data = dataPoints.map((p) => p.numericValue)
    const filePaths = dataPoints.map((p) => [p.filePath])

    return {
        propertyId,
        displayName,
        labels,
        datasets: [
            {
                label: displayName,
                data,
                filePaths,
                ...unmappedFlags(dataPoints.map((p) => p.isUnmapped === true))
            }
        ]
    }
}

/** One day in milliseconds */
const DAY_MS = 24 * 3600_000

/**
 * Spread notes that share one instant across the rest of their day, in order
 * (3.4.0). Filename dates all land on local midnight, so two runs on one day
 * would sit on the same x: one point hides the other and a hover or click
 * can never reach the second. The first note keeps its instant; the k notes of
 * a group get slots of (time to the end of the day) / k. Distinct instants are
 * untouched. Input must be sorted ascending; the output keeps that order.
 */
export function spreadSameInstantTimes(times: readonly number[]): number[] {
    const result = [...times]
    let start = 0
    while (start < times.length) {
        let end = start + 1
        while (end < times.length && times[end] === times[start]) end++
        const count = end - start
        if (count > 1) {
            const instant = times[start]!
            const midnight = new Date(instant)
            midnight.setHours(24, 0, 0, 0)
            const room = Math.min(midnight.getTime() - instant, DAY_MS)
            const slot = Math.floor(room / count)
            for (let i = 0; i < count; i++) {
                result[start + i] = instant + i * slot
            }
        }
        start = end
    }
    return result
}

/**
 * Aggregate data for a cartesian chart whose x-axis places one point per note
 * at the note's own date anchor (3.4.0, `xAxisSource: 'date-per-note'`).
 *
 * No per-period aggregation: two runs on one day are two points. Points are
 * sorted by date (stably, so same-day notes keep the view's order), which is
 * also the order the moving average and the trend read them in. Notes sharing
 * one instant are spread within their day (`spreadSameInstantTimes`). Notes
 * with a value but no date anchor cannot be placed and are counted in
 * `skippedWithoutDate`;
 * notes without a value have nothing to draw and are left out (on a
 * time-proportional axis the gap shows as distance, never as a 0).
 */
export function aggregateForDatePerNoteChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): ChartData {
    // Only notes that would have been drawn count as "without a date": a note
    // with neither a date nor a value has nothing to show on any axis
    const skippedWithoutDate = dataPoints.filter(
        (p) => p.dateAnchor === null && p.numericValue !== null
    ).length

    const sorted = dataPoints
        .filter((p) => p.dateAnchor !== null && p.numericValue !== null)
        .map((point, order) => ({ point, time: point.dateAnchor!.date.getTime(), order }))
        .sort((a, b) => a.time - b.time || a.order - b.order)
    const times = spreadSameInstantTimes(sorted.map(({ time }) => time))
    const plotted = sorted.map((entry, i) => ({ ...entry, time: times[i] ?? entry.time }))

    if (plotted.length === 0) {
        return { propertyId, displayName, labels: [], datasets: [], skippedWithoutDate }
    }

    return {
        propertyId,
        displayName,
        labels: plotted.map(({ point }) => noteNameFromPath(point.filePath)),
        xValues: plotted.map(({ time }) => time),
        skippedWithoutDate,
        datasets: [
            {
                label: displayName,
                data: plotted.map(({ point }) => point.numericValue),
                filePaths: plotted.map(({ point }) => [point.filePath]),
                ...unmappedFlags(plotted.map(({ point }) => point.isUnmapped === true))
            }
        ]
    }
}

/**
 * Label used for entries without a value.
 */
const NO_DATA_LABEL = 'No data'

/**
 * Aggregate list data for cartesian chart visualization (line, bar, area).
 * Creates one dataset per unique list value, showing 0/1 presence per time period.
 * Case-insensitive grouping of list values.
 */
export function aggregateListForChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string,
    granularity: TimeGranularity
): ChartData {
    // Filter to points with valid dates
    const validPoints = dataPoints.filter((p) => p.dateAnchor !== null)

    if (validPoints.length === 0) {
        return { propertyId, displayName, labels: [], datasets: [] }
    }

    // Step 1: Collect all unique list values (case-insensitive) and their display labels
    const uniqueValues = new Map<string, string>() // normalized key -> display label
    for (const point of validPoints) {
        for (const value of point.listValues) {
            const normalizedKey = normalizeForComparison(value)
            if (!uniqueValues.has(normalizedKey)) {
                uniqueValues.set(normalizedKey, capitalizeFirst(value.trim()))
            }
        }
    }

    // If no list values found, return empty
    if (uniqueValues.size === 0) {
        return { propertyId, displayName, labels: [], datasets: [] }
    }

    // Step 2: Group data points by time unit
    const grouped = new Map<
        string,
        {
            date: Date
            // Set of normalized list values present in this time period
            valuesPresent: Set<string>
            filePaths: string[]
            // Map normalized value -> file paths containing that value
            valueFilePaths: Map<string, string[]>
        }
    >()

    for (const point of validPoints) {
        const date = point.dateAnchor!.date
        const key = getTimeKey(date, granularity)
        const normDate = normalizeDate(date, granularity)

        if (!grouped.has(key)) {
            grouped.set(key, {
                date: normDate,
                valuesPresent: new Set(),
                filePaths: [],
                valueFilePaths: new Map()
            })
        }

        const group = grouped.get(key)!
        group.filePaths.push(point.filePath)

        // Track which values are present in this time period
        for (const value of point.listValues) {
            const normalizedKey = normalizeForComparison(value)
            group.valuesPresent.add(normalizedKey)

            // Track file paths per value
            if (!group.valueFilePaths.has(normalizedKey)) {
                group.valueFilePaths.set(normalizedKey, [])
            }
            const valuePaths = group.valueFilePaths.get(normalizedKey)!
            if (!valuePaths.includes(point.filePath)) {
                valuePaths.push(point.filePath)
            }
        }
    }

    // Step 3: Sort by date and build labels
    const sortedGroups = [...grouped.entries()].sort((a, b) => compareAsc(a[1].date, b[1].date))
    const labels = sortedGroups.map(([, g]) => formatDateByGranularity(g.date, granularity))

    // Step 4: Create one dataset per unique list value
    const datasets: ChartDataset[] = []

    for (const [normalizedKey, displayLabel] of uniqueValues) {
        const data: (number | null)[] = []
        const filePaths: string[][] = []

        for (const [, group] of sortedGroups) {
            // 1 if this value is present in this time period, 0 otherwise
            const isPresent = group.valuesPresent.has(normalizedKey)
            data.push(isPresent ? 1 : 0)

            // File paths for entries containing this value in this time period
            const paths = group.valueFilePaths.get(normalizedKey) ?? []
            filePaths.push(paths)
        }

        datasets.push({
            label: displayLabel,
            data,
            filePaths,
            propertyId,
            isPresence: true
        })
    }

    // Sort datasets alphabetically by label for consistent ordering
    datasets.sort((a, b) => a.label.localeCompare(b.label))

    return {
        propertyId,
        displayName,
        labels,
        datasets
    }
}

/**
 * Aggregate data for pie/doughnut/polarArea chart visualization.
 * Groups values by their display labels and counts frequency.
 * For list properties, counts individual list value occurrences (case-insensitive).
 * Entries without values are counted as "No data".
 */
export function aggregateForPieChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): PieChartData {
    // Check if data contains list values
    const isListData = hasListData(dataPoints)

    // If list data, aggregate by individual list values
    if (isListData) {
        return aggregateListForPieChart(dataPoints, propertyId, displayName)
    }

    // Check if data is boolean by looking at booleanValue
    const isBooleanData = dataPoints.some((p) => p.booleanValue !== null)

    // Group by appropriate label
    const valueGroups = new Map<string, { count: number; filePaths: string[] }>()

    for (const point of dataPoints) {
        // For boolean data, use simple True/False labels for proper color matching
        // For other data, use the full displayLabel
        let label: string | null
        if (isBooleanData && point.booleanValue !== null) {
            // Use simple True/False label that getBooleanColor() can match
            label = point.booleanValue ? 'True' : 'False'
        } else {
            label = point.displayLabel
        }

        // Handle entries without a label - count as "No data"
        if (!label) {
            if (!valueGroups.has(NO_DATA_LABEL)) {
                valueGroups.set(NO_DATA_LABEL, { count: 0, filePaths: [] })
            }
            const group = valueGroups.get(NO_DATA_LABEL)!
            group.count++
            group.filePaths.push(point.filePath)
            continue
        }

        // Capitalize boolean-like strings in non-boolean data
        const groupLabel = isBooleanData ? label : capitalizeBoolean(label)

        if (!valueGroups.has(groupLabel)) {
            valueGroups.set(groupLabel, { count: 0, filePaths: [] })
        }

        const group = valueGroups.get(groupLabel)!
        group.count++
        group.filePaths.push(point.filePath)
    }

    // Convert to arrays sorted by count descending
    const sortedEntries = [...valueGroups.entries()].sort((a, b) => b[1].count - a[1].count)

    const labels = sortedEntries.map(([label]) => label)
    const values = sortedEntries.map(([, data]) => data.count)
    const filePaths = sortedEntries.map(([, data]) => data.filePaths)

    return {
        propertyId,
        displayName,
        labels,
        values,
        filePaths,
        isBooleanData
    }
}

/**
 * Aggregate list data for pie/doughnut/polarArea chart.
 * Counts individual list value occurrences (case-insensitive).
 */
function aggregateListForPieChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): PieChartData {
    // Map normalized key -> { displayLabel, count, filePaths }
    // We keep track of the first-seen display label for each normalized key
    const valueGroups = new Map<
        string,
        { displayLabel: string; count: number; filePaths: string[] }
    >()

    for (const point of dataPoints) {
        if (point.listValues.length === 0) {
            // Entry has no list values - count as "No data"
            const key = normalizeForComparison(NO_DATA_LABEL)
            if (!valueGroups.has(key)) {
                valueGroups.set(key, { displayLabel: NO_DATA_LABEL, count: 0, filePaths: [] })
            }
            const group = valueGroups.get(key)!
            group.count++
            group.filePaths.push(point.filePath)
            continue
        }

        // Count each list value individually
        for (const value of point.listValues) {
            const normalizedKey = normalizeForComparison(value)

            if (!valueGroups.has(normalizedKey)) {
                // Use capitalized version for display
                valueGroups.set(normalizedKey, {
                    displayLabel: capitalizeFirst(value.trim()),
                    count: 0,
                    filePaths: []
                })
            }

            const group = valueGroups.get(normalizedKey)!
            group.count++
            // Only add file path once per entry (even if value appears multiple times in same entry)
            if (!group.filePaths.includes(point.filePath)) {
                group.filePaths.push(point.filePath)
            }
        }
    }

    // Convert to arrays sorted by count descending
    const sortedEntries = [...valueGroups.values()].sort((a, b) => b.count - a.count)

    const labels = sortedEntries.map((entry) => entry.displayLabel)
    const values = sortedEntries.map((entry) => entry.count)
    const filePaths = sortedEntries.map((entry) => entry.filePaths)

    return {
        propertyId,
        displayName,
        labels,
        values,
        filePaths,
        isBooleanData: false
    }
}

/**
 * Aggregate data for scatter chart visualization.
 * Each point shows time (x) vs value (y).
 */
export function aggregateForScatterChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): ScatterChartData {
    // Need a date for the x-axis and a value for the y-axis: entries without
    // a value are skipped instead of plotted at 0 (issue #92)
    const validPoints = dataPoints.filter((p) => p.dateAnchor !== null && p.numericValue !== null)

    if (validPoints.length === 0) {
        return { propertyId, displayName, points: [], filePaths: [] }
    }

    // Use the real timestamp (ms since epoch) as x so the axis reflects actual
    // temporal spacing and tooltips can show the real date, instead of a
    // meaningless 0–100% of the date range (issue #97).
    const points: ScatterPoint[] = []
    const filePaths: string[] = []

    for (const point of validPoints) {
        const x = point.dateAnchor!.date.getTime()
        const y = point.numericValue!

        points.push({ x, y })
        filePaths.push(point.filePath)
    }

    return { propertyId, displayName, points, filePaths }
}

/**
 * Aggregate data for bubble chart visualization.
 * Groups by time period, showing value (y) and count (radius).
 */
export function aggregateForBubbleChart(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string,
    granularity: TimeGranularity,
    aggregationMethod: AggregationMethod = DEFAULT_AGGREGATION_METHOD
): BubbleChartData {
    // Need a date for the x-axis and a value for the y-axis: entries without
    // a value are skipped instead of aggregated as 0 (issue #92)
    const validPoints = dataPoints.filter((p) => p.dateAnchor !== null && p.numericValue !== null)

    if (validPoints.length === 0) {
        return { propertyId, displayName, points: [], filePaths: [] }
    }

    // Group by time unit
    const grouped = new Map<string, { date: Date; values: number[]; filePaths: string[] }>()

    for (const point of validPoints) {
        const date = point.dateAnchor!.date
        const key = getTimeKey(date, granularity)
        const normDate = normalizeDate(date, granularity)

        if (!grouped.has(key)) {
            grouped.set(key, { date: normDate, values: [], filePaths: [] })
        }

        const group = grouped.get(key)!
        group.values.push(point.numericValue!)
        group.filePaths.push(point.filePath)
    }

    // Get date range for x-axis normalization (reduce-based min/max avoids a
    // stack overflow from spreading a huge array into Math.min/max — issue #97)
    const allDates = [...grouped.values()].map((g) => g.date.getTime())
    const minTime = minOf(allDates) ?? 0
    const maxTime = maxOf(allDates) ?? 0
    const timeRange = maxTime - minTime || 1

    // Find max count for radius normalization
    const maxCount = maxOf([...grouped.values()].map((g) => g.filePaths.length)) ?? 1

    // Create bubble points
    const points: BubblePoint[] = []
    const filePaths: string[][] = []

    // Sort by date
    const sortedGroups = [...grouped.values()].sort((a, b) => compareAsc(a.date, b.date))

    for (const group of sortedGroups) {
        const x = ((group.date.getTime() - minTime) / timeRange) * 100

        const y = combineValues(group.values, aggregationMethod)
        const count = group.filePaths.length
        // Radius proportional to count, min 5, max 30
        const r = 5 + (count / maxCount) * 25

        // Keep the exact count on the point so the tooltip is precise instead of
        // reverse-engineering it from the (lossy) radius (issue #103)
        points.push({ x, y, r, count })
        filePaths.push(group.filePaths)
    }

    return { propertyId, displayName, points, filePaths }
}

/**
 * Aggregate data for tag cloud visualization.
 * Uses pre-extracted list values from data points.
 */
export function aggregateForTagCloud(
    dataPoints: VisualizationDataPoint[],
    _propertyId: BasesPropertyId,
    displayName: string
): TagCloudData {
    const tagCounts = new Map<string, { frequency: number; filePaths: string[] }>()

    for (const point of dataPoints) {
        // Use pre-extracted list values
        for (const tag of point.listValues) {
            if (!tagCounts.has(tag)) {
                tagCounts.set(tag, { frequency: 0, filePaths: [] })
            }

            const tagData = tagCounts.get(tag)!
            tagData.frequency++
            tagData.filePaths.push(point.filePath)
        }
    }

    // Convert to array and find max frequency
    const tags: TagCloudItem[] = []
    let maxFrequency = 0

    for (const [tag, data] of tagCounts) {
        tags.push({
            tag,
            frequency: data.frequency,
            filePaths: data.filePaths
        })
        maxFrequency = Math.max(maxFrequency, data.frequency)
    }

    // Sort by frequency descending
    tags.sort((a, b) => b.frequency - a.frequency)

    return {
        propertyId: _propertyId,
        displayName,
        tags,
        maxFrequency
    }
}

/**
 * Aggregate data for timeline visualization.
 * Data points should be pre-filtered based on showEmptyValues.
 */
export function aggregateForTimeline(
    dataPoints: VisualizationDataPoint[],
    propertyId: BasesPropertyId,
    displayName: string
): TimelineData {
    // Filter to points with valid dates
    const validPoints = dataPoints.filter((p) => p.dateAnchor !== null)

    if (validPoints.length === 0) {
        return {
            propertyId,
            displayName,
            points: [],
            minDate: new Date(),
            maxDate: new Date()
        }
    }

    // Create timeline points using pre-extracted values
    const points: TimelinePoint[] = validPoints.map((p) => ({
        date: p.dateAnchor!.date,
        label: p.displayLabel ?? '',
        value: p.numericValue,
        filePaths: [p.filePath]
    }))

    // Sort by date
    points.sort((a, b) => compareAsc(a.date, b.date))

    const minDate = points[0]?.date ?? new Date()
    const maxDate = points[points.length - 1]?.date ?? new Date()

    return {
        propertyId,
        displayName,
        points,
        minDate,
        maxDate
    }
}

/**
 * Property data for overlay chart aggregation
 */
export interface OverlayPropertyData {
    propertyId: BasesPropertyId
    displayName: string
    dataPoints: VisualizationDataPoint[]
}

/**
 * Aggregate data for overlay chart visualization (multiple properties on one chart).
 * Aligns timestamps across all properties to create unified labels.
 * Each property becomes a separate dataset.
 */
export function aggregateForOverlayChart(
    propertiesData: OverlayPropertyData[],
    overlayDisplayName: string,
    granularity: TimeGranularity,
    aggregationMethod: AggregationMethod = DEFAULT_AGGREGATION_METHOD
): ChartData {
    if (propertiesData.length === 0) {
        return {
            propertyId: '' as BasesPropertyId,
            displayName: overlayDisplayName,
            labels: [],
            datasets: []
        }
    }

    // Step 1: Collect all unique time keys across all properties
    const allTimeKeys = new Map<string, Date>()

    for (const propData of propertiesData) {
        for (const point of propData.dataPoints) {
            if (point.dateAnchor) {
                const key = getTimeKey(point.dateAnchor.date, granularity)
                if (!allTimeKeys.has(key)) {
                    allTimeKeys.set(key, normalizeDate(point.dateAnchor.date, granularity))
                }
            }
        }
    }

    // Step 2: Sort time keys by date
    const sortedTimeEntries = [...allTimeKeys.entries()].sort((a, b) => compareAsc(a[1], b[1]))

    // Create unified labels array
    const labels = sortedTimeEntries.map(([, date]) => formatDateByGranularity(date, granularity))

    // Create a map from time key to label index for fast lookup
    const timeKeyToIndex = new Map<string, number>()
    sortedTimeEntries.forEach(([key], index) => {
        timeKeyToIndex.set(key, index)
    })

    // Step 3: For each property, create a dataset aligned to unified labels
    const datasets: ChartDataset[] = []

    for (const propData of propertiesData) {
        // Group this property's data by time unit
        const grouped = new Map<string, { values: number[]; filePaths: string[] }>()

        for (const point of propData.dataPoints) {
            if (!point.dateAnchor) continue

            const key = getTimeKey(point.dateAnchor.date, granularity)

            if (!grouped.has(key)) {
                grouped.set(key, { values: [], filePaths: [] })
            }

            const group = grouped.get(key)!
            // Missing values are skipped, not coerced to 0 (issue #92)
            if (point.numericValue !== null) {
                group.values.push(point.numericValue)
            }
            group.filePaths.push(point.filePath)
        }

        // Create data array aligned to unified labels (null for missing time periods)
        const data: (number | null)[] = new Array<number | null>(labels.length).fill(null)
        const filePaths: string[][] = Array.from({ length: labels.length }, () => [])

        for (const [key, group] of grouped) {
            const index = timeKeyToIndex.get(key)
            if (index !== undefined) {
                // Periods with only empty entries stay null (rendered as a gap)
                if (group.values.length > 0) {
                    data[index] = combineValues(group.values, aggregationMethod)
                }
                filePaths[index] = group.filePaths
            }
        }

        datasets.push({
            label: propData.displayName,
            data,
            filePaths,
            propertyId: propData.propertyId,
            // Checkbox series have no outliers, averaged or not
            ...(isBooleanSeries(propData.dataPoints) ? { isBoolean: true } : {})
        })
    }

    // Use first property ID as representative (for compatibility)
    const firstPropertyId = propertiesData[0]?.propertyId ?? ('' as BasesPropertyId)

    return {
        propertyId: firstPropertyId,
        displayName: overlayDisplayName,
        labels,
        datasets
    }
}

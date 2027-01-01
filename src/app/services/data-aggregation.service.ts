import type { BasesEntry, BasesPropertyId } from 'obsidian'
import {
    TimeGranularity,
    type AggregationMethod,
    type BubbleChartData,
    type ChartData,
    type HeatmapCell,
    type HeatmapData,
    type PieChartData,
    type PropertyDefinition,
    type ScatterChartData,
    type TagCloudData,
    type TimelineData,
    type VisualizationDataPoint,
    type VisualizationDateRange,
    type ResolvedDateAnchor
} from '../types'
import { compareAsc, min, max } from 'date-fns'
import {
    extractNumber,
    extractBoolean,
    extractDisplayLabel,
    extractList,
    extractNumberWithMapping,
    isBlankValue
} from '../../utils'
import { getTimeKey, normalizeDate } from './date-grouping.utils'
import { computeHeatmapStreaks } from './heatmap-streak.utils'
import {
    aggregateForChart as chartAggregation,
    aggregateForNoteChart as noteChartAggregation,
    aggregateForDatePerNoteChart as datePerNoteChartAggregation,
    aggregateForPieChart as pieChartAggregation,
    aggregateForScatterChart as scatterChartAggregation,
    aggregateForBubbleChart as bubbleChartAggregation,
    aggregateForTagCloud as tagCloudAggregation,
    aggregateForTimeline as timelineAggregation,
    aggregateForOverlayChart as overlayChartAggregation,
    aggregateListForChart as listChartAggregation,
    hasListData as checkHasListData,
    combineValues,
    type OverlayPropertyData
} from './chart-aggregation.utils'
import { DEFAULT_AGGREGATION_METHOD } from '../types'

/**
 * Check if a data point has any meaningful data
 */
function dataPointHasValue(point: VisualizationDataPoint): boolean {
    return point.numericValue !== null || point.booleanValue !== null || point.listValues.length > 0
}

/**
 * Service for aggregating data for visualizations
 */
export class DataAggregationService {
    /**
     * Create visualization data points from entries.
     * Extracts and cleans all values once - visualizations receive clean data with no raw Obsidian types.
     * When showEmptyValues is false, filters out entries that have no meaningful data.
     */
    createDataPoints(
        entries: BasesEntry[],
        propertyId: BasesPropertyId,
        propertyDisplayName: string,
        propertyDefinition: PropertyDefinition | null,
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>,
        showEmptyValues: boolean = true
    ): VisualizationDataPoint[] {
        const dataPoints = entries.map((entry) => {
            const dateAnchor = dateAnchors.get(entry) ?? null

            const rawValue = entry.getValue(propertyId)

            // Extract numeric value (excludes booleans)
            let numericValue = extractNumber(rawValue)
            let isUnmapped = false

            // Apply custom value mapping if configured
            if (
                propertyDefinition?.valueMapping &&
                Object.keys(propertyDefinition.valueMapping).length > 0
            ) {
                const mappedValue = extractNumberWithMapping(
                    rawValue,
                    propertyDefinition.valueMapping
                )
                if (mappedValue !== null) {
                    numericValue = mappedValue
                } else if (!isBlankValue(rawValue)) {
                    // Unmapped value - treat as 0 per user requirement. A
                    // missing value stays null: a day with no entry is not 0
                    numericValue = 0
                    isUnmapped = true
                }
            } else {
                // No mapping - use standard extraction
                // Extract boolean value
                const booleanValue = extractBoolean(rawValue)
                if (booleanValue !== null) {
                    numericValue = booleanValue ? 1 : 0
                }
            }

            // Extract boolean value for display label (needed even with value mapping)
            const booleanValue = extractBoolean(rawValue)

            // Extract list values for tag cloud visualization
            const listValues = extractList(rawValue).filter(
                (v) => v && v !== 'null' && v !== 'undefined'
            )

            const displayLabel = extractDisplayLabel(
                propertyDisplayName,
                numericValue,
                booleanValue,
                listValues
            )

            // Extract file path for navigation
            const filePath = entry.file.path

            return {
                filePath,
                dateAnchor,
                numericValue,
                booleanValue,
                displayLabel,
                listValues,
                ...(isUnmapped ? { isUnmapped } : {})
            }
        })

        // Filter out empty data points when showEmptyValues is false
        if (!showEmptyValues) {
            return dataPoints.filter(dataPointHasValue)
        }

        return dataPoints
    }

    /**
     * Aggregate data for heatmap visualization.
     * Data points should be pre-filtered based on showEmptyValues.
     */
    aggregateForHeatmap(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity,
        aggregationMethod: AggregationMethod = DEFAULT_AGGREGATION_METHOD,
        viewDateRange?: VisualizationDateRange | null
    ): HeatmapData {
        // Filter to points with dates
        const validPoints = dataPoints.filter((p) => p.dateAnchor !== null)

        if (validPoints.length === 0) {
            return this.createEmptyHeatmapData(propertyId, displayName, granularity)
        }

        // Span the whole period the view covers when it is known, so periods
        // without a value for this property are still drawn (issue #153).
        // Optional properties otherwise made the grid start at the first day
        // that happened to be filled in.
        const dates = validPoints.map((p) => p.dateAnchor!.date)
        if (viewDateRange) {
            dates.push(viewDateRange.minDate, viewDateRange.maxDate)
        }
        const minDate = min(dates)
        const maxDate = max(dates)

        // Group by time unit
        const cellMap = new Map<
            string,
            { date: Date; values: number[]; filePaths: string[]; isUnmapped: boolean }
        >()

        for (const point of validPoints) {
            const date = point.dateAnchor!.date
            const key = getTimeKey(date, granularity)
            const normDate = normalizeDate(date, granularity)

            if (!cellMap.has(key)) {
                cellMap.set(key, { date: normDate, values: [], filePaths: [], isUnmapped: false })
            }

            const cell = cellMap.get(key)!
            if (point.numericValue !== null) {
                cell.values.push(point.numericValue)
            }
            cell.filePaths.push(point.filePath)
            if (point.isUnmapped) cell.isUnmapped = true
        }

        // Calculate cells
        const cells: HeatmapCell[] = []
        let minValue = Infinity
        let maxValue = -Infinity

        for (const { date, values, filePaths, isUnmapped } of cellMap.values()) {
            // Combine multiple entries per period via the configured method
            // (average by default, sum for counter-style tracking — issue #98)
            const cellValue = values.length > 0 ? combineValues(values, aggregationMethod) : null

            if (cellValue !== null) {
                minValue = Math.min(minValue, cellValue)
                maxValue = Math.max(maxValue, cellValue)
            }

            cells.push({
                date,
                value: cellValue,
                count: filePaths.length,
                filePaths,
                ...(isUnmapped ? { isUnmapped } : {})
            })
        }

        // Sort cells by date
        cells.sort((a, b) => compareAsc(a.date, b.date))

        return {
            propertyId,
            displayName,
            granularity,
            cells,
            minDate,
            maxDate,
            minValue: minValue === Infinity ? 0 : minValue,
            maxValue: maxValue === -Infinity ? 1 : maxValue,
            streaks: computeHeatmapStreaks(cells, granularity)
        }
    }

    /**
     * Aggregate data for chart visualization (line, bar, area).
     */
    aggregateForChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity,
        aggregationMethod?: AggregationMethod
    ): ChartData {
        return chartAggregation(dataPoints, propertyId, displayName, granularity, aggregationMethod)
    }

    /**
     * Aggregate data for a chart whose x-axis plots one point per note
     * (issue #69). Points keep the view's own sort order.
     */
    aggregateForNoteChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): ChartData {
        return noteChartAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate data for a chart plotting one point per note at its own date
     * (3.4.0). Points are in date order; notes without a date are skipped.
     */
    aggregateForDatePerNoteChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): ChartData {
        return datePerNoteChartAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate list data for chart visualization (line, bar, area).
     * Creates one dataset per unique list value, showing 0/1 presence per time period.
     */
    aggregateListForChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity
    ): ChartData {
        return listChartAggregation(dataPoints, propertyId, displayName, granularity)
    }

    /**
     * Check if data points contain list data.
     */
    hasListData(dataPoints: VisualizationDataPoint[]): boolean {
        return checkHasListData(dataPoints)
    }

    /**
     * Aggregate data for pie/doughnut chart visualization.
     * Groups values and counts their frequency.
     * Entries without values are counted as "No data".
     */
    aggregateForPieChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): PieChartData {
        return pieChartAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate data for radar chart visualization.
     * Groups numeric values by time period.
     */
    aggregateForRadarChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity,
        aggregationMethod?: AggregationMethod
    ): ChartData {
        return this.aggregateForChart(
            dataPoints,
            propertyId,
            displayName,
            granularity,
            aggregationMethod
        )
    }

    /**
     * Aggregate data for scatter chart visualization.
     * Each point shows time (x) vs value (y).
     */
    aggregateForScatterChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): ScatterChartData {
        return scatterChartAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate data for bubble chart visualization.
     * Groups by time period, showing value (y) and count (radius).
     */
    aggregateForBubbleChart(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity,
        aggregationMethod?: AggregationMethod
    ): BubbleChartData {
        return bubbleChartAggregation(
            dataPoints,
            propertyId,
            displayName,
            granularity,
            aggregationMethod
        )
    }

    /**
     * Aggregate data for tag cloud visualization.
     */
    aggregateForTagCloud(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): TagCloudData {
        return tagCloudAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate data for timeline visualization.
     * Data points should be pre-filtered based on showEmptyValues.
     */
    aggregateForTimeline(
        dataPoints: VisualizationDataPoint[],
        propertyId: BasesPropertyId,
        displayName: string
    ): TimelineData {
        return timelineAggregation(dataPoints, propertyId, displayName)
    }

    /**
     * Aggregate data for overlay chart visualization (multiple properties on one chart).
     * Aligns timestamps across all properties to create unified labels.
     * Each property becomes a separate dataset.
     */
    aggregateForOverlayChart(
        propertiesData: OverlayPropertyData[],
        overlayDisplayName: string,
        granularity: TimeGranularity,
        aggregationMethod?: AggregationMethod
    ): ChartData {
        return overlayChartAggregation(
            propertiesData,
            overlayDisplayName,
            granularity,
            aggregationMethod
        )
    }

    /**
     * Create empty heatmap data
     */
    private createEmptyHeatmapData(
        propertyId: BasesPropertyId,
        displayName: string,
        granularity: TimeGranularity
    ): HeatmapData {
        return {
            propertyId,
            displayName,
            granularity,
            cells: [],
            minDate: new Date(),
            maxDate: new Date(),
            minValue: 0,
            maxValue: 1,
            streaks: { currentStreak: 0, longestStreak: 0, activeCount: 0 }
        }
    }
}

/**
 * Shared instance. DataAggregationService is stateless, so a single instance
 * can be reused everywhere instead of constructing one per visualization.
 */
export const sharedAggregationService = new DataAggregationService()

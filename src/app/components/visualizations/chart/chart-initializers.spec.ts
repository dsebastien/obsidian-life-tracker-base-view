import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { BasesPropertyId } from 'obsidian'
import { initCartesianChart } from './chart-initializers'
import { buildCartesianModel } from './cartesian-datasets.utils'
import {
    aggregateForChart,
    aggregateForDatePerNoteChart,
    aggregateForNoteChart,
    aggregateListForChart,
    computeMovingAverage,
    computeRunningTotal
} from '../../../services/chart-aggregation.utils'
import {
    TimeGranularity,
    type AggregationMethod,
    type ChartConfig,
    type ChartData,
    type VisualizationDataPoint
} from '../../../types'
import { chartJsStandIn, chartTooltipRows, installDomStandIns } from '../../../../test-stand-ins'

const propertyId = 'note.rating' as BasesPropertyId
const valueMapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }

const baseConfig: ChartConfig = {
    granularity: TimeGranularity.Daily,
    showEmptyValues: false,
    embeddedHeight: 300,
    chartType: 'line',
    showLegend: false,
    showGrid: true,
    tension: 0.3,
    valueMapping
}

/** One note of November 2026; a null value is a note without the property */
function note(
    day: number,
    numericValue: number | null,
    listValues: string[] = []
): VisualizationDataPoint {
    return {
        filePath: `note-${day}-${String(numericValue)}.md`,
        dateAnchor: {
            date: new Date(2026, 10, day),
            source: { type: 'filename', pattern: 'YYYY-MM-DD' },
            confidence: 'high'
        },
        numericValue,
        booleanValue: null,
        displayLabel: null,
        listValues
    }
}

/** Points grouped by day, like the default axis */
function byDay(points: VisualizationDataPoint[], method: AggregationMethod = 'average'): ChartData {
    return aggregateForChart(points, propertyId, 'Rating', TimeGranularity.Daily, method)
}

/**
 * Tooltip rows of a chart created for this data and this card config. `real`
 * holds the values when the chart draws some of them at the edge of the scale
 */
function tooltipRows(
    chartData: ChartData,
    config: Partial<ChartConfig> = {},
    real: ChartData = chartData
): string[][] {
    const chartConfig = { ...baseConfig, ...config }
    const chart = initCartesianChart(
        chartJsStandIn.Chart,
        {} as CanvasRenderingContext2D,
        chartData,
        () => real,
        buildCartesianModel(chartData, chartConfig, undefined),
        chartConfig,
        () => undefined
    )
    return chartTooltipRows(chart, chartData)
}

describe('cartesian tooltip: value mapping labels (issue #193)', () => {
    let restoreDom = (): void => undefined
    beforeAll(() => {
        restoreDom = installDomStandIns()
    })
    afterAll(() => {
        restoreDom()
    })

    test('a period with a single entry shows its text', () => {
        expect(tooltipRows(byDay([note(1, 2), note(2, 3)]))).toEqual([
            ['Rating: ⭐⭐', 'Rating: ⭐⭐⭐']
        ])
    })

    test('a number with no text stays a number', () => {
        expect(tooltipRows(byDay([note(1, 5)]))).toEqual([['Rating: 5']])
    })

    test('an average landing on a mapped number stays a number', () => {
        expect(tooltipRows(byDay([note(1, 1), note(1, 3), note(2, 2)]))).toEqual([
            ['Rating: 2', 'Rating: ⭐⭐']
        ])
    })

    test('a sum landing on a mapped number stays a number', () => {
        expect(tooltipRows(byDay([note(1, 1), note(1, 1), note(2, 2)], 'sum'))).toEqual([
            ['Rating: 2', 'Rating: ⭐⭐']
        ])
    })

    test('a value the mapping does not list stays a number, on every axis', () => {
        const points = [note(1, 0), { ...note(2, 0), isUnmapped: true }]
        const config = { valueMapping: { none: 0, home: 1 } }
        const expected = [['Rating: none', 'Rating: 0']]
        expect(tooltipRows(byDay(points), config)).toEqual(expected)
        const perNote = aggregateForDatePerNoteChart(points, propertyId, 'Rating')
        expect(tooltipRows(perNote, { ...config, xAxisSource: 'date-per-note' })).toEqual(expected)
        const byName = aggregateForNoteChart(points, propertyId, 'Rating')
        expect(tooltipRows(byName, { ...config, xAxisSource: 'note-name' })).toEqual(expected)
    })

    test('a value drawn at the edge of the scale shows its text and says so', () => {
        const chartData = byDay([note(1, 3)])
        const drawn = structuredClone(chartData)
        drawn.datasets[0]!.data = [2]
        expect(tooltipRows(drawn, {}, chartData)).toEqual([['Rating: ⭐⭐⭐ (outside the scale)']])
    })

    test('a period that also holds a note without a value stays a number', () => {
        expect(tooltipRows(byDay([note(1, 2), note(1, null)]))).toEqual([['Rating: 2']])
    })

    test('a running total is never labelled, its first point included', () => {
        const chartData = byDay([note(1, 1), note(2, 1), note(3, 1)])
        const source = chartData.datasets[0]!
        source.data = computeRunningTotal(source.data)
        expect(tooltipRows(chartData, { runningTotal: true })).toEqual([
            ['Rating: 1', 'Rating: 2', 'Rating: 3']
        ])
    })

    test('a moving average is never labelled, the raw points still are', () => {
        const chartData = byDay([note(1, 1), note(2, 3)])
        chartData.datasets.push({
            label: '7-period average',
            data: computeMovingAverage(chartData.datasets[0]!.data, 7),
            filePaths: chartData.labels.map(() => []),
            isMovingAverage: true
        })
        expect(tooltipRows(chartData, { movingAveragePeriod: 7 })).toEqual([
            ['Rating: ⭐', 'Rating: ⭐⭐⭐'],
            ['7-period average: 1', '7-period average: 2']
        ])
    })

    test('one point per note: every note shows its text, same day or not', () => {
        const points = [note(1, 1), note(1, 3)]
        const expected = [['Rating: ⭐', 'Rating: ⭐⭐⭐']]
        const perNote = aggregateForDatePerNoteChart(points, propertyId, 'Rating')
        expect(tooltipRows(perNote, { xAxisSource: 'date-per-note' })).toEqual(expected)
        const byName = aggregateForNoteChart(points, propertyId, 'Rating')
        expect(tooltipRows(byName, { xAxisSource: 'note-name' })).toEqual(expected)
    })

    test('the 0 and 1 of a list value are presence, never a mapped text', () => {
        const points = [note(1, null, ['running']), note(2, null, ['cycling'])]
        const chartData = aggregateListForChart(points, propertyId, 'Rating', TimeGranularity.Daily)
        expect(tooltipRows(chartData, { valueMapping: { bad: 0, good: 1 } })).toEqual([
            ['Cycling: 0', 'Cycling: 1'],
            ['Running: 1', 'Running: 0']
        ])
    })
})

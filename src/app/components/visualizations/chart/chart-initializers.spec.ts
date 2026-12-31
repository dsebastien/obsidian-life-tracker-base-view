import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Chart } from 'chart.js'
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
    type CartesianTooltipContext,
    type ChartConfig,
    type ChartData,
    type VisualizationDataPoint
} from '../../../types'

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
 * Tooltip rows of every dataset at every point, read from the callback the
 * chart is created with. The proxy keeps the options and creates nothing:
 * Chart.js itself needs a canvas.
 */
function tooltipRows(chartData: ChartData, config: Partial<ChartConfig> = {}): string[][] {
    const chartConfig = { ...baseConfig, ...config }
    const model = buildCartesianModel(chartData, chartConfig, undefined)
    let created: unknown
    const FakeChart = new Proxy(Chart, {
        construct: (_target, args: unknown[]): object => {
            created = args[1]
            return {}
        }
    })
    initCartesianChart(
        FakeChart,
        {} as CanvasRenderingContext2D,
        chartData,
        () => chartData,
        model,
        chartConfig,
        () => undefined
    )
    const { label } = (
        created as {
            options: {
                plugins: {
                    tooltip: {
                        callbacks: { label: (context: CartesianTooltipContext) => string }
                    }
                }
            }
        }
    ).options.plugins.tooltip.callbacks

    return chartData.datasets.map((dataset, datasetIndex) =>
        dataset.data.map((y, dataIndex) =>
            label({ dataset: { label: dataset.label }, parsed: { y }, datasetIndex, dataIndex })
        )
    )
}

describe('cartesian tooltip: value mapping labels (issue #193)', () => {
    // The chart options read the reduced-motion preference; Bun has no matchMedia
    const original = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    beforeAll(() => {
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            value: () => ({ matches: false })
        })
    })
    afterAll(() => {
        if (original) Object.defineProperty(window, 'matchMedia', original)
        else Reflect.deleteProperty(window, 'matchMedia')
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

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { BasesPropertyId } from 'obsidian'
import { initCartesianChart, initRangeChart } from './chart-initializers'
import { buildCartesianModel } from './cartesian-datasets.utils'
import {
    aggregateForChart,
    aggregateForDatePerNoteChart,
    aggregateForNoteChart,
    aggregateListForChart,
    computeMovingAverage,
    computeRunningTotal
} from '../../../services/chart-aggregation.utils'
import { ChartLoaderService } from '../../../services/chart-loader.service'
import {
    TimeGranularity,
    type AggregationMethod,
    type ChartConfig,
    type ChartData,
    type VisualizationDataPoint
} from '../../../types'
import {
    canvasContext,
    chartJsStandIn,
    chartTooltipRows,
    installDomStandIns
} from '../../../../test-stand-ins'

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

describe('y-axis of a range chart (issue #228)', () => {
    let restoreDom = (): void => undefined
    beforeAll(() => {
        restoreDom = installDomStandIns()
    })
    afterAll(() => {
        restoreDom()
    })

    type Bars = ([number, number] | null)[]

    /** The ends of the axis and its labels from bottom to top, as the real Chart.js lays them out */
    async function axis(
        bars: Bars,
        { timeMode = false, height = 300, ...config }: Partial<ChartConfig> & AxisCase = {}
    ): Promise<{ ends: [number, number]; labels: unknown[] }> {
        const { Chart } = await ChartLoaderService.getChartJs()
        const chart = initRangeChart(
            Chart,
            canvasContext(600, height),
            {
                displayName: 'Sleep',
                startLabel: 'To Bed',
                endLabel: 'Wake Up',
                labels: bars.map((_bar, i) => `Nov ${i + 1}, 2026`),
                bars,
                filePaths: bars.map(() => []),
                timeMode
            },
            { ...baseConfig, chartType: 'bar', ...config },
            () => undefined
        )
        const y = chart.scales['y']!
        const ticks = [...y.ticks].sort((a, b) => a.value - b.value)
        const result = {
            ends: [y.min, y.max] as [number, number],
            labels: ticks.map((tick) => tick.label)
        }
        chart.destroy()
        return result
    }
    interface AxisCase {
        timeMode?: boolean
        height?: number
    }

    /** 23:30 to 07:15, 22:45 to 06:30 and 00:30 to 08:00 */
    const nights: Bars = [[23.5, 31.25], [22.75, 30.5], null, [24.5, 32]]

    test('clock times: from the hour before the first start to the hour after the last end', async () => {
        for (const reverseYAxis of [false, true]) {
            const { ends, labels } = await axis(nights, { timeMode: true, reverseYAxis })
            expect(ends).toEqual([22, 32])
            expect(labels).toEqual([
                ...['22:00', '23:00', '00:00', '01:00', '02:00', '03:00'],
                ...['04:00', '05:00', '06:00', '07:00', '08:00']
            ])
        }
        expect((await axis([[23.5, 31.25]], { timeMode: true })).ends).toEqual([23, 32])
        // Twenty minutes, and a bar without a length
        expect((await axis([[12.1, 12.4]], { timeMode: true })).ends).toEqual([12, 13])
        expect((await axis([[7, 7]], { timeMode: true })).ends).toEqual([6, 8])
    })

    test('a small card labels the same hours in both directions, midnight included', async () => {
        for (const reverseYAxis of [false, true]) {
            const config = { timeMode: true, reverseYAxis }
            const medium = await axis([[21.5, 30.5]], { ...config, height: 200 })
            expect(medium.ends).toEqual([21, 31])
            expect(medium.labels).toEqual(['22:00', '00:00', '02:00', '04:00', '06:00'])
            const small = await axis([[21.5, 30.5]], { ...config, height: 140 })
            expect(small.ends).toEqual([21, 31])
            expect(small.labels).toEqual(['21:00', '00:00', '03:00', '06:00'])
        }
    })

    test('more than a day on a small card: every few hours, midnight included', async () => {
        const { labels } = await axis([[6, 36]], { timeMode: true, height: 200 })
        expect(labels).toEqual(['06:00', '12:00', '18:00', '00:00', '06:00', '12:00'])
    })

    test('an end set by hand between two hours keeps its label when there is room', async () => {
        const scale = { min: 21.5, max: null }
        const { labels } = await axis(nights, { timeMode: true, height: 500, scale })
        expect(labels.slice(0, 3)).toEqual(['21:30', '22:00', '23:00'])
    })

    test('a small card keeps the decimals of plain numbers', async () => {
        const { labels } = await axis([[70.2, 71.8]], { height: 200 })
        expect(labels).toEqual(['70.2', '70.6', '71', '71.4', '71.8'])
    })

    test('an end set by hand wins, the other one is computed', async () => {
        const ends = async (scale: ChartConfig['scale']): Promise<[number, number]> =>
            (await axis(nights, { timeMode: true, scale })).ends
        expect(await ends({ min: 20, max: null })).toEqual([20, 32])
        expect(await ends({ min: null, max: 36 })).toEqual([22, 36])
        expect(await ends({ min: 0, max: null })).toEqual([0, 32])
        expect(await ends({ min: 20, max: 36 })).toEqual([20, 36])
    })

    test('plain numbers, negative ones too', async () => {
        const ends = async (bars: Bars): Promise<[number, number]> => (await axis(bars)).ends
        expect(await ends([[70.2, 75.4]])).toEqual([70, 76])
        expect(
            await ends([
                [-5, -3],
                [-10, -2]
            ])
        ).toEqual([-10, -2])
        expect(await ends([[-5, 3]])).toEqual([-5, 3])
    })

    test('a short axis never repeats a label', async () => {
        expect((await axis([[3, 4]])).labels).toEqual(['3', '4'])
        expect((await axis([[5, 5]])).labels).toEqual(['4', '5', '6'])
        expect((await axis([[72.14, 72.16]])).labels).toEqual(['72.14', '72.15', '72.16'])
    })
})

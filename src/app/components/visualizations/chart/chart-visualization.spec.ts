import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import type { App } from 'obsidian'
import { ChartVisualization } from './chart-visualization'
import { ChartLoaderService } from '../../../services/chart-loader.service'
import {
    TimeGranularity,
    type ChartConfig,
    type RangeChartData,
    type VisualizationDataPoint
} from '../../../types'
import {
    anyElement,
    canvasContext,
    chartJsStandIn,
    chartTooltipRows,
    installDomStandIns
} from '../../../../test-stand-ins'

const chartConfig: ChartConfig = {
    granularity: TimeGranularity.Daily,
    showEmptyValues: false,
    embeddedHeight: 300,
    chartType: 'line',
    showLegend: false,
    showGrid: true,
    tension: 0.3,
    valueMapping: { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }
}

/** Notes of 1 November 2026 with these ratings */
function notesOfTheDay(...ratings: number[]): VisualizationDataPoint[] {
    return ratings.map((numericValue, i) => ({
        filePath: `note-${i}.md`,
        dateAnchor: {
            date: new Date(2026, 10, 1),
            source: { type: 'filename', pattern: 'YYYY-MM-DD' },
            confidence: 'high'
        },
        numericValue,
        booleanValue: null,
        displayLabel: null,
        listValues: []
    }))
}

describe('tooltip of a chart updated in place (issue #193)', () => {
    let restoreDom = (): void => undefined
    const loader = spyOn(ChartLoaderService, 'getChartJs')
    beforeAll(() => {
        restoreDom = installDomStandIns()
        loader.mockResolvedValue(chartJsStandIn)
    })
    afterAll(() => {
        loader.mockRestore()
        restoreDom()
    })

    test('the text goes when a second note joins the day, and comes back when it leaves', async () => {
        const card = new ChartVisualization(
            anyElement(),
            {} as App,
            'note.rating',
            'Rating',
            chartConfig
        )
        card.render(notesOfTheDay(2))
        // The chart is created once the Chart.js module has loaded
        await ChartLoaderService.getChartJs()

        const chart = card['chart']
        const rows = (): string[][] => chartTooltipRows(chart!, card['chartData']!)
        expect(rows()).toEqual([['Rating: ⭐⭐']])

        card.update(notesOfTheDay(1, 3))
        expect(rows()).toEqual([['Rating: 2']])

        card.update(notesOfTheDay(2))
        expect(rows()).toEqual([['Rating: ⭐⭐']])
        expect(card['chart']).toBe(chart)
    })
})

describe('Play on a range chart (issue #229)', () => {
    let restoreDom = (): void => undefined
    /** The reveal step of a running animation; the test calls it instead of the clock */
    let step: (() => void) | null = null
    const setInterval = spyOn(window, 'setInterval')
    const clearInterval = spyOn(window, 'clearInterval')
    beforeAll(() => {
        restoreDom = installDomStandIns()
        // A user who asks for less motion
        Object.assign(window, { matchMedia: () => ({ matches: true }) })
        setInterval.mockImplementation(((callback: () => void) => {
            step = callback
            return 1
        }) as never)
        clearInterval.mockImplementation(() => {
            step = null
        })
    })
    afterAll(() => {
        setInterval.mockRestore()
        clearInterval.mockRestore()
        restoreDom()
    })

    const nights: RangeChartData = {
        displayName: 'Sleep',
        startLabel: 'To Bed',
        endLabel: 'Wake Up',
        labels: ['Nov 1, 2026', 'Nov 2, 2026', 'Nov 3, 2026'],
        bars: [[23.5, 31.25], null, [22.75, 30.5]],
        filePaths: [['1.md'], ['2.md'], ['3.md']],
        timeMode: true
    }

    /** A card with this range chart, drawn by the real Chart.js */
    async function rangeCard(): Promise<{
        card: ChartVisualization
        bars: () => unknown[]
        axis: () => [number, number]
        updates: unknown[]
    }> {
        const canvas = anyElement({ getContext: () => canvasContext(600, 300) })
        const card = new ChartVisualization(
            anyElement({ createDiv: () => anyElement({ createEl: () => canvas }) }),
            {} as App,
            'note.sleep',
            'Sleep',
            { ...chartConfig, chartType: 'bar' }
        )
        card.renderRangeChartData(nights)
        // The chart is created once the Chart.js module has loaded
        await ChartLoaderService.getChartJs()
        const chart = card['chart']!
        const update = spyOn(chart, 'update')
        return {
            card,
            bars: () => [...chart.data.datasets[0]!.data],
            axis: () => [chart.scales['y']!.min, chart.scales['y']!.max],
            updates: update.mock.calls
        }
    }

    test('shows the bars one by one, oldest first, on an axis that holds still', async () => {
        const { card, bars, axis, updates } = await rangeCard()
        expect(card.supportsAnimation()).toBe(true)
        expect(axis()).toEqual([22, 32])

        card.playAnimation()
        expect(card.getAnimationState()).toBe('playing')
        expect(bars()).toEqual([null, null, null])
        expect(axis()).toEqual([22, 32])

        step!()
        expect(bars()).toEqual([[23.5, 31.25], null, null])
        expect(axis()).toEqual([22, 32])

        step!()
        step!()
        expect(bars()).toEqual(nights.bars)
        expect(card.getAnimationState()).toBe('idle')
        expect(step).toBeNull()

        // No step asks Chart.js to move a bar
        expect(updates).toEqual(Array.from({ length: 4 }, () => ['none']))
    })

    test('a second click stops it and brings every bar back', async () => {
        const { card, bars } = await rangeCard()
        card.playAnimation()
        step!()
        card.stopAnimationIfPlaying()
        expect(bars()).toEqual(nights.bars)
        expect(card.getAnimationState()).toBe('idle')
        expect(step).toBeNull()

        // And it plays again
        card.playAnimation()
        expect(bars()).toEqual([null, null, null])
        card.destroy()
        expect(step).toBeNull()
    })
})

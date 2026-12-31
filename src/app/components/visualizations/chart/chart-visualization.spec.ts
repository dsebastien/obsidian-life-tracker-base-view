import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import type { App } from 'obsidian'
import { ChartVisualization } from './chart-visualization'
import { ChartLoaderService } from '../../../services/chart-loader.service'
import { TimeGranularity, type ChartConfig, type VisualizationDataPoint } from '../../../types'
import {
    anyElement,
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

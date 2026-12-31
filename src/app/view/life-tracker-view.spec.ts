import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import type { BasesPropertyId, QueryController } from 'obsidian'
import { LifeTrackerView } from './life-tracker-view'
import { COLUMN_CONFIGS_KEY, OVERLAY_CONFIGS_KEY } from './column-config.service'
import { LifeTrackerPlugin } from '../plugin'
import { ChartLoaderService } from '../services/chart-loader.service'
import { ChartVisualization } from '../components/visualizations/chart/chart-visualization'
import { HeatmapVisualization } from '../components/visualizations/heatmap/heatmap-visualization'
import {
    VisualizationType,
    createDefaultPropertyDefinition,
    type PropertyDefinition,
    type ValueMapping
} from '../types'
import {
    anyElement,
    chartJsStandIn,
    chartTooltipRows,
    heatmapCell,
    installDomStandIns
} from '../../test-stand-ins'

const propertyId = 'note.rating' as BasesPropertyId

/** The real view, rebuilt at once instead of after the debounce */
class OpenView extends LifeTrackerView {
    override registerDomEvent(): void {}
    override onDataUpdated(): void {
        this['rebuildView']()
    }
}

function ratingDefinition(valueMapping: ValueMapping | null): PropertyDefinition {
    return {
        ...createDefaultPropertyDefinition('rating-id', 0),
        name: 'rating',
        type: 'text',
        valueMapping
    }
}

/** A plugin whose `data.json` holds `disk.definitions` */
async function createPlugin(definitions: PropertyDefinition[]) {
    const disk = { definitions, highContrast: false }
    const plugin = new LifeTrackerPlugin({} as never, {} as never)
    plugin.loadData = () =>
        Promise.resolve(
            structuredClone({
                propertyDefinitions: disk.definitions,
                highContrast: disk.highContrast
            })
        )
    plugin.saveData = () => Promise.resolve()
    await plugin.loadSettings()
    return { plugin, disk }
}

/**
 * An open base on these ratings, one note a day: a line chart and a heatmap,
 * after an overlay of the rating and a second property when asked for
 */
function openBase(
    plugin: LifeTrackerPlugin,
    ratings: string[],
    { withOverlay = false }: { withOverlay?: boolean } = {}
) {
    const classes = new Map<string, boolean>()
    const container = anyElement({
        classList: {
            toggle: (name: string, on: boolean) => classes.set(name, on),
            remove: (name: string) => classes.delete(name)
        }
    })
    const view = new OpenView(
        {} as QueryController,
        anyElement({ createDiv: () => container }),
        plugin
    )
    const card = (id: string, visualizationType: VisualizationType) => ({
        id,
        propertyId,
        visualizationType,
        displayName: 'Rating',
        configuredAt: 0
    })
    const stored: Record<string, unknown> = {
        hideControlBar: true,
        [COLUMN_CONFIGS_KEY]: {
            [propertyId]: [
                card('line', VisualizationType.LineChart),
                card('heatmap', VisualizationType.Heatmap)
            ]
        },
        ...(withOverlay
            ? {
                  pinnedCards: ['overlay:both'],
                  [OVERLAY_CONFIGS_KEY]: {
                      both: {
                          id: 'both',
                          propertyIds: [propertyId, 'note.other'],
                          visualizationType: VisualizationType.LineChart,
                          displayName: 'Both',
                          configuredAt: 0
                      }
                  }
              }
            : {})
    }
    view.config = {
        get: (key: string) => stored[key],
        set: () => undefined,
        getOrder: () => (withOverlay ? [propertyId, 'note.other'] : [propertyId]),
        getDisplayName: () => 'Rating'
    } as never
    view.data = {
        data: ratings.map((rating, i) => ({
            file: { path: `2026-11-0${i + 1}.md` },
            getValue: () => rating
        }))
    } as never
    view.onDataUpdated()

    /** What the tooltips of each card say now, day by day */
    const tooltips = async (): Promise<Record<string, unknown>> => {
        // Charts are created once the Chart.js module has loaded
        await ChartLoaderService.getChartJs()
        const result: Record<string, unknown> = {}
        for (const [id, { visualization }] of view['visualizations']) {
            if (visualization instanceof ChartVisualization) {
                const rows = chartTooltipRows(visualization['chart']!, visualization['chartData']!)
                result[id] = rows[0]
            } else if (visualization instanceof HeatmapVisualization) {
                result[id] = visualization
                    .getExportData()!
                    .rows.map((row) => visualization['formatCellTooltip'](heatmapCell(row))?.value)
            }
        }
        return result
    }
    return { view, classes, tooltips }
}

describe('an open base follows its property definitions (issue #193)', () => {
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

    test('a mapping renumbered outside the app never names a text the note does not have', async () => {
        const { plugin, disk } = await createPlugin([ratingDefinition({ bad: 1, ok: 2, great: 3 })])
        const { tooltips } = openBase(plugin, ['bad', 'great'])
        const expected = {
            line: ['Rating: bad', 'Rating: great'],
            heatmap: ['Rating: bad', 'Rating: great']
        }
        expect(await tooltips()).toEqual(expected)

        disk.definitions = [ratingDefinition({ great: 1, ok: 2, bad: 3 })]
        await plugin.onExternalSettingsChange()

        expect(await tooltips()).toEqual(expected)
    })

    test('a note the mapping does not list shows its number, not the text of 0', async () => {
        const { plugin } = await createPlugin([ratingDefinition({ none: 0, home: 1 })])
        const { tooltips } = openBase(plugin, ['none', 'sick', 'home'])
        expect(await tooltips()).toEqual({
            line: ['Rating: none', 'Rating: 0', 'Rating: home'],
            heatmap: ['Rating: none', 'Rating: 0.00', 'Rating: home']
        })
    })

    test('an overlay shows numbers, the new ones after a change outside the app', async () => {
        const { plugin, disk } = await createPlugin([ratingDefinition({ bad: 1, great: 3 })])
        const { view, tooltips } = openBase(plugin, ['bad', 'great'], { withOverlay: true })
        // Drawn first: it finds no data of the other cards to reuse
        expect([...view['visualizations'].keys()]).toEqual(['both', 'line', 'heatmap'])
        expect((await tooltips())['both']).toEqual(['Rating: 1', 'Rating: 3'])

        disk.definitions = [ratingDefinition({ bad: 5, great: 6 })]
        await plugin.onExternalSettingsChange()

        expect((await tooltips())['both']).toEqual(['Rating: 5', 'Rating: 6'])
    })

    test('a deleted definition takes its texts along', async () => {
        const { plugin } = await createPlugin([
            ratingDefinition({ '1 (best)': 3, '2': 2, '3 (worst)': 1 })
        ])
        const { tooltips } = openBase(plugin, ['1 (best)'])
        expect(await tooltips()).toEqual({
            line: ['Rating: 1 (best)'],
            heatmap: ['Rating: 1 (best)']
        })

        await plugin.updateSettings(
            (draft) => {
                draft.propertyDefinitions = []
            },
            { type: 'property-definitions-changed' }
        )

        // Without the mapping, the text reads as the number it starts with
        expect(await tooltips()).toEqual({ line: ['Rating: 1'], heatmap: ['Rating: 1.00'] })
    })

    test('high contrast switched on outside the app reaches the container', async () => {
        const { plugin, disk } = await createPlugin([])
        const { classes } = openBase(plugin, ['3'])
        expect(classes.get('lt-high-contrast')).toBe(false)

        disk.highContrast = true
        await plugin.onExternalSettingsChange()

        expect(classes.get('lt-high-contrast')).toBe(true)
        // Module state, read by every color lookup: back to the default
        disk.highContrast = false
        await plugin.onExternalSettingsChange()
        expect(classes.get('lt-high-contrast')).toBe(false)
    })

    test('a change of an unrelated setting keeps the open cards', async () => {
        const { plugin } = await createPlugin([ratingDefinition({ bad: 1 })])
        const { view } = openBase(plugin, ['bad'])
        const cards = [...view['visualizations'].values()]

        await plugin.updateSettings((draft) => {
            draft.showConfettiOnCapture = false
        })

        const after = [...view['visualizations'].values()]
        expect(after).toHaveLength(2)
        after.forEach((card, i) => expect(card).toBe(cards[i]!))
    })
})

import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    setSystemTime,
    spyOn,
    test
} from 'bun:test'
import * as obsidian from 'obsidian'
import type { BasesPropertyId, QueryController } from 'obsidian'
import { LifeTrackerView } from './life-tracker-view'
import { COLUMN_CONFIGS_KEY, OVERLAY_CONFIGS_KEY } from './column-config.service'
import { LifeTrackerPlugin } from '../plugin'
import { ChartLoaderService } from '../services/chart-loader.service'
import { ChartVisualization } from '../components/visualizations/chart/chart-visualization'
import { HeatmapVisualization } from '../components/visualizations/heatmap/heatmap-visualization'
import {
    TimeFrame,
    TimeGranularity,
    VisualizationType,
    createDefaultPropertyDefinition,
    type DiscreteHeatmapColorScheme,
    type PluginSettings,
    type PropertyDefinition,
    type ValueMapping
} from '../types'
import {
    anyElement,
    chartJsStandIn,
    chartTooltipRows,
    createdWithClass,
    heatmapCell,
    heatmapLegendLabels,
    installDomStandIns,
    recordingElement,
    type CreatedNode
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

/** A plugin whose `data.json` holds these definitions, and `disk.other` settings */
async function createPlugin(definitions: PropertyDefinition[]) {
    const disk = { definitions, highContrast: false, other: {} as Partial<PluginSettings> }
    const plugin = new LifeTrackerPlugin({} as never, {} as never)
    plugin.loadData = () =>
        Promise.resolve(
            structuredClone({
                propertyDefinitions: disk.definitions,
                highContrast: disk.highContrast,
                ...disk.other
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
    {
        withOverlay = false,
        heatmapColors,
        config = {}
    }: {
        withOverlay?: boolean
        heatmapColors?: DiscreteHeatmapColorScheme
        config?: Record<string, unknown>
    } = {}
) {
    const classes = new Map<string, boolean>()
    const created: CreatedNode[] = []
    const container = recordingElement(created, {
        classList: {
            toggle: (name: string, on: boolean) => classes.set(name, on),
            add: (name: string) => classes.set(name, true),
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
                { ...card('heatmap', VisualizationType.Heatmap), colorScheme: heatmapColors }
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
            : {}),
        ...config
    }
    view.config = {
        get: (key: string) => stored[key],
        set: (key: string, value: unknown) => {
            stored[key] = value
        },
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
    /** The legend of the heatmap as it is drawn now, when it has its own colors */
    const legend = (): string[] => heatmapLegendLabels(created)
    /** How many drag handles the line chart and the heatmap hold now */
    const handles = (): number[] =>
        createdWithClass(created, 'lt-card')
            .filter(({ cls }) => cls === 'lt-card')
            .map(({ children }) => createdWithClass(children, 'lt-card-drag-handle').length)

    return { view, classes, tooltips, legend, handles }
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

    describe('the legend of a heatmap with its own colors (issue #163)', () => {
        const colors = (...values: string[]): DiscreteHeatmapColorScheme => ({
            kind: 'discrete',
            empty: '#ffffff',
            mapping: Object.fromEntries(values.map((value) => [value, '#0072b2']))
        })

        test('follows a text edited in the settings', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ home: 1, office: 2 })])
            const { legend } = openBase(plugin, ['home'], { heatmapColors: colors('1', '2') })
            expect(legend()).toEqual(['home', 'office'])

            await plugin.updateSettings(
                (draft) => {
                    draft.propertyDefinitions[0]!.valueMapping = { home: 1, train: 2, bus: 2 }
                },
                { type: 'property-definitions-changed' }
            )

            expect(legend()).toEqual(['home', 'train / bus'])
        })

        test('follows a mapping changed outside the app', async () => {
            const { plugin, disk } = await createPlugin([ratingDefinition({ home: 1, office: 2 })])
            const { legend } = openBase(plugin, ['home'], { heatmapColors: colors('1', '2') })

            disk.definitions = [ratingDefinition({ office: 1, home: 2 })]
            await plugin.onExternalSettingsChange()

            expect(legend()).toEqual(['office', 'home'])
        })

        test('follows the colors chosen on the card', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ home: 1, office: 2 })])
            const { view, legend } = openBase(plugin, ['home'], { heatmapColors: colors('1') })
            expect(legend()).toEqual(['home'])

            view['handleCardMenuAction'](
                { type: 'configureColorScheme', colorScheme: colors('2', '3') },
                propertyId,
                'heatmap',
                'Rating'
            )

            expect(legend()).toEqual(['office', '3'])
        })

        test('agrees with the tooltip about a value the mapping does not list', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ none: 0, home: 1 })])
            const { view, legend, tooltips } = openBase(plugin, ['none'], {
                heatmapColors: colors('0', '1')
            })
            const card = view['visualizations'].get('heatmap')
            const setNote = (rating: string): void => {
                view.data = {
                    data: [{ file: { path: '2026-11-01.md' }, getValue: () => rating }]
                } as never
                view.onDataUpdated()
            }
            expect((await tooltips())['heatmap']).toEqual(['Rating: none'])
            expect(legend()).toEqual(['none', 'home'])

            setNote('sick')
            expect((await tooltips())['heatmap']).toEqual(['Rating: 0.00'])
            expect(legend()).toEqual(['none / 0', 'home'])

            setNote('none')
            expect((await tooltips())['heatmap']).toEqual(['Rating: none'])
            expect(legend()).toEqual(['none', 'home'])
            // Every change was drawn on the same card
            expect(view['visualizations'].get('heatmap')).toBe(card)
        })

        test('keeps the drag handle on the cards redrawn for changed notes (issue #231)', async () => {
            const { plugin } = await createPlugin([ratingDefinition(null)])
            const { view } = openBase(plugin, ['home'])
            const attached: Array<{ el: unknown; item: unknown }> = []
            view['dragController'] = {
                attachHandle: (el: HTMLElement, item: unknown) => {
                    attached.push({ el, item })
                    return el
                },
                destroy: () => undefined
            }

            view.data = {
                data: [{ file: { path: '2026-11-01.md' }, getValue: () => 'office' }]
            } as never
            view.onDataUpdated()

            const lineCard = view['visualizations'].get('line')!.visualization['containerEl']
            const heatmapCard = view['visualizations'].get('heatmap')!.visualization['containerEl']
            expect(attached).toHaveLength(2)
            expect(attached[0]?.el).toBe(lineCard)
            expect(attached[1]?.el).toBe(heatmapCard)
            expect(attached[0]?.item).toEqual({ kind: 'property', id: propertyId })
        })

        test('a card has exactly one drag handle after every update (issue #231)', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ home: 1, office: 2 })])
            const { view, handles } = openBase(plugin, ['home'])
            const setNote = (rating: string): void => {
                view.data = {
                    data: [{ file: { path: '2026-11-01.md' }, getValue: () => rating }]
                } as never
                view.onDataUpdated()
            }
            expect(handles()).toEqual([1, 1])

            // No chart yet: the line chart is drawn again, the heatmap in place
            setNote('office')
            expect(handles()).toEqual([1, 1])

            // Both in place, then both drawn again as empty cards and back
            await ChartLoaderService.getChartJs()
            for (const rating of ['home', '', 'office']) {
                setNote(rating)
                expect(handles()).toEqual([1, 1])
            }
        })

        test('a card keeps its drag handle when it is maximized and back (issue #231)', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ home: 1 })])
            const { view, handles } = openBase(plugin, ['home'])

            // No chart yet, so each step draws the line chart again
            for (const maximize of [true, false]) {
                view['maximizeService'].handleMaximizeToggle('line', maximize)
                expect(handles()).toEqual([1, 1])
            }
        })

        test('stays when only the notes change', async () => {
            const { plugin } = await createPlugin([ratingDefinition({ home: 1, office: 2 })])
            const { view, legend, tooltips } = openBase(plugin, ['home'], {
                heatmapColors: colors('1', '2')
            })
            const card = view['visualizations'].get('heatmap')

            view.data = {
                data: [{ file: { path: '2026-11-01.md' }, getValue: () => 'office' }]
            } as never
            view.onDataUpdated()

            // The cells were redrawn in place, on the same card
            expect((await tooltips())['heatmap']).toEqual(['Rating: office'])
            expect(view['visualizations'].get('heatmap')).toBe(card)
            expect(legend()).toEqual(['home', 'office'])
        })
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

    describe('data.json changed outside the app', () => {
        type Disk = Awaited<ReturnType<typeof createPlugin>>['disk']
        const mapping = { bad: 1, awful: 1, great: 3 }
        const other = { ...ratingDefinition({ low: 1 }), id: 'other-id', name: 'other' }
        const presetFor = (propertyNamePattern: string) => ({
            id: 'preset',
            propertyNamePattern,
            visualizationType: VisualizationType.BarChart
        })

        /** Whether the cards of an open base are still the same after this change */
        async function keepsCards(change: (disk: Disk) => void, withOverlay = false) {
            const { plugin, disk } = await createPlugin([ratingDefinition(mapping)])
            const { view } = openBase(plugin, ['bad', 'great'], { withOverlay })
            const cards = [...view['visualizations'].values()]
            const maximize = view['maximizeService']
            maximize['maximizedVisualizationId'] = 'heatmap'

            change(disk)
            await plugin.onExternalSettingsChange()

            const after = [...view['visualizations'].values()]
            const isSame = after.length === cards.length && after.every((c, i) => c === cards[i])
            expect(maximize.isMaximized('heatmap')).toBe(isSame)
            view.onunload()
            return isSame
        }

        // Week start and date patterns are module state: back to the defaults
        afterEach(async () => {
            await createPlugin([])
        })

        test.each<[string, (disk: Disk) => void]>([
            ['nothing', () => undefined],
            [
                'a setting of the capture',
                (disk) => {
                    disk.other = { showConfettiOnCapture: false, createMissingNotes: true }
                }
            ],
            [
                'where a shown property is captured',
                (disk) => {
                    disk.definitions = [{ ...ratingDefinition(mapping), captureTargetId: 't1' }]
                }
            ],
            [
                'a property that the base does not show',
                (disk) => {
                    disk.definitions = [other, ratingDefinition(mapping)]
                }
            ],
            [
                'a preset that a card with its own settings does not use',
                (disk) => {
                    disk.other = { visualizationPresets: [presetFor('rating')] }
                }
            ]
        ])('keeps the open cards when it changes %s', async (_name, change) => {
            expect(await keepsCards(change)).toBe(true)
        })

        test.each<[string, (disk: Disk) => void]>([
            [
                'the numbers of a mapping',
                (disk) => {
                    disk.definitions = [ratingDefinition({ ...mapping, great: 2 })]
                }
            ],
            [
                'the order of two texts with one number',
                (disk) => {
                    disk.definitions = [ratingDefinition({ awful: 1, bad: 1, great: 3 })]
                }
            ],
            [
                'the emojis',
                (disk) => {
                    disk.definitions = [
                        { ...ratingDefinition(mapping), valueEmojis: { '2': '😐' } }
                    ]
                }
            ],
            [
                'what a high value means',
                (disk) => {
                    disk.definitions = [
                        { ...ratingDefinition(mapping), polarity: 'lower-is-better' }
                    ]
                }
            ],
            [
                'the high contrast',
                (disk) => {
                    disk.highContrast = true
                }
            ],
            [
                'the first day of the week',
                (disk) => {
                    disk.other = { weekStartsOn: 0 }
                }
            ],
            [
                'the date patterns',
                (disk) => {
                    disk.other = { filenameDatePatterns: [{ id: 'p', pattern: 'Day {{date}}' }] }
                }
            ]
        ])('builds the cards again when it changes %s', async (_name, change) => {
            expect(await keepsCards(change)).toBe(false)
        })

        test('builds the cards again for a property that an overlay shows', async () => {
            const addOther = (disk: Disk): void => {
                disk.definitions = [ratingDefinition(mapping), other]
            }
            expect(await keepsCards(addOther, true)).toBe(false)
        })

        test('builds the cards again for a preset that a property without a card gets', async () => {
            const addPreset = (disk: Disk): void => {
                disk.other = { visualizationPresets: [presetFor('other')] }
            }
            expect(await keepsCards(addPreset, true)).toBe(false)
        })

        test('keeps the cards when a second file brings nothing new', async () => {
            const { plugin, disk } = await createPlugin([ratingDefinition(mapping)])
            const { view } = openBase(plugin, ['bad', 'great'])
            disk.definitions = [ratingDefinition({ ...mapping, great: 2 })]
            await plugin.onExternalSettingsChange()
            const card = view['visualizations'].get('heatmap')

            await plugin.onExternalSettingsChange()

            expect(view['visualizations'].get('heatmap')).toBe(card)
        })

        test('waits for the first data when the base has not been drawn yet', async () => {
            const { plugin } = await createPlugin([ratingDefinition(mapping)])
            const view = new OpenView(
                {} as QueryController,
                anyElement({ createDiv: () => anyElement() }),
                plugin
            )
            const update = spyOn(view, 'onDataUpdated').mockImplementation(() => undefined)

            await plugin.onExternalSettingsChange()

            expect(update).toHaveBeenCalledTimes(1)
        })

        test('a new animation duration reaches the open cards', async () => {
            const { plugin, disk } = await createPlugin([ratingDefinition(mapping)])
            const { view } = openBase(plugin, ['bad', 'great'])
            const card = view['visualizations'].get('heatmap')

            disk.other = { animationDuration: 1234 }
            await plugin.onExternalSettingsChange()

            expect(view['visualizations'].get('heatmap')).toBe(card)
            expect(card?.visualization['animationDuration']).toBe(1234)
        })
    })
})

describe('an open base follows the first day of the week (issue #227)', () => {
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
    // The week start is module state: back to the default
    afterEach(async () => {
        setSystemTime()
        await createPlugin([])
    })

    const startOnSunday = (plugin: LifeTrackerPlugin): Promise<void> =>
        plugin.updateSettings(
            (draft) => {
                draft.weekStartsOn = 0
            },
            { type: 'week-start-changed' }
        )

    /** The grid and the cells of the heatmap that is drawn now */
    function drawnHeatmap(view: OpenView) {
        const heatmap = view['visualizations'].get('heatmap')!.visualization as HeatmapVisualization
        return { grid: heatmap['emptyDays'], cells: heatmap.getExportData() }
    }

    test.each([TimeGranularity.Daily, TimeGranularity.Weekly])(
        'a %s heatmap shows what a new view shows',
        async (granularity) => {
            const { plugin } = await createPlugin([])
            // Sun 1 Nov 2026 and Mon 2 Nov
            const open = (): OpenView =>
                openBase(plugin, ['1', '2'], { config: { granularity } }).view
            const view = open()
            const before = drawnHeatmap(view)

            await startOnSunday(plugin)

            expect(drawnHeatmap(view)).toEqual(drawnHeatmap(open()))
            expect(drawnHeatmap(view)).not.toEqual(before)
        }
    )

    test('"this week" takes the right notes, without a notice of a new record', async () => {
        setSystemTime(new Date(2026, 10, 1, 12)) // Sunday
        const { plugin } = await createPlugin([
            { ...ratingDefinition(null), type: 'number', polarity: 'higher-is-better' }
        ])
        const notice = spyOn(obsidian, 'Notice').mockImplementation((() => anyElement()) as never)
        try {
            // The week of Monday ends today, the week of Sunday starts today
            const { view } = openBase(plugin, ['227', '228', '229'], {
                config: { timeFrame: TimeFrame.ThisWeek }
            })
            const ratings = (): unknown[][] =>
                [...view['visualizations'].values()].map(({ visualization }) =>
                    visualization.getExportData()!.rows.map(([, rating]) => rating)
                )
            expect(ratings()).toEqual([[227], [227]])

            await startOnSunday(plugin)

            expect(ratings()).toEqual([
                [227, 228, 229],
                [227, 228, 229]
            ])
            expect(notice).not.toHaveBeenCalled()
        } finally {
            notice.mockRestore()
        }
    })
})

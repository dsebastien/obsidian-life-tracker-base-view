import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import * as obsidian from 'obsidian'
import type { App, BasesPropertyId } from 'obsidian'
import { ChartVisualization } from './chart/chart-visualization'
import { HeatmapVisualization } from './heatmap/heatmap-visualization'
import { ChartLoaderService } from '../../services/chart-loader.service'
import { rememberUnreadNotes } from '../../services/record.utils'
import { getVisualizationConfig } from '../../view/visualization-config.helper'
import {
    VisualizationType,
    createDefaultPropertyDefinition,
    type ChartConfig,
    type HeatmapConfig,
    type VisualizationDataPoint
} from '../../types'
import { anyElement, chartJsStandIn, installDomStandIns } from '../../../test-stand-ins'

/** A vault whose notes each hold one value, and what its index has read of them */
function createVault() {
    const notes = new Map<string, { mtime: number; value: number | null; read: boolean }>()
    let clock = 1000
    return {
        app: {
            vault: {
                getMarkdownFiles: () =>
                    [...notes].map(([path, { mtime }]) => ({ path, stat: { mtime } })),
                getFileByPath: (path: string) => {
                    const note = notes.get(path)
                    return note ? { path, stat: { mtime: note.mtime } } : null
                }
            },
            metadataCache: {
                getFileCache: ({ path }: { path: string }) => (notes.get(path)?.read ? {} : null)
            }
        } as unknown as App,
        /** Write a note, as the user or Sync does; `read: false` leaves it to the index */
        write(path: string, value: number | null, { read = true } = {}): void {
            notes.set(path, { mtime: clock++, value, read })
        },
        /** The index reads these notes */
        read(...paths: string[]): void {
            for (const path of paths) notes.get(path)!.read = true
        },
        remove: (path: string) => notes.delete(path),
        /** What a base shows of these notes: the values the index knows */
        values: (except: string[] = []): VisualizationDataPoint[] =>
            [...notes]
                .filter(
                    ([path, { value, read }]) => read && value !== null && !except.includes(path)
                )
                .map(([path, { value }]) => ({
                    filePath: path,
                    dateAnchor: {
                        date: new Date(2026, 10, Number(path)),
                        source: { type: 'filename', pattern: 'YYYY-MM-DD' },
                        confidence: 'high'
                    },
                    numericValue: value,
                    booleanValue: null,
                    displayLabel: null,
                    listValues: []
                }))
    }
}

const announced: string[] = []
const notice = spyOn(obsidian, 'Notice')
const loader = spyOn(ChartLoaderService, 'getChartJs')
let restoreDom = (): void => undefined
beforeAll(() => {
    restoreDom = installDomStandIns()
    loader.mockResolvedValue(chartJsStandIn)
    notice.mockImplementation(((message: string) => {
        announced.push(message.replace(/^.*: /, ''))
        return anyElement()
    }) as never)
})
afterAll(() => {
    notice.mockRestore()
    loader.mockRestore()
    restoreDom()
    rememberUnreadNotes(createVault().app)
})

/** Each card has its own property: one property and value announces only once */
let cards = 0

describe.each([VisualizationType.Heatmap, VisualizationType.LineChart])(
    'new record notice of a %s while the index is built',
    (type) => {
        let vault = createVault()
        beforeEach(() => {
            announced.length = 0
            vault = createVault()
        })

        /** The real card, drawn for the first time with what the base shows now */
        async function draw(
            notes = vault.values()
        ): Promise<HeatmapVisualization | ChartVisualization> {
            const propertyId = `note.reps${++cards}` as BasesPropertyId
            const config = getVisualizationConfig(
                type,
                {
                    id: 'card',
                    propertyId,
                    visualizationType: type,
                    displayName: 'Reps',
                    configuredAt: 0
                },
                () => undefined,
                { ...createDefaultPropertyDefinition('id', 0), polarity: 'higher-is-better' }
            )
            const card =
                type === VisualizationType.Heatmap
                    ? new HeatmapVisualization(
                          anyElement(),
                          vault.app,
                          propertyId,
                          'Reps',
                          config as HeatmapConfig
                      )
                    : new ChartVisualization(
                          anyElement(),
                          vault.app,
                          propertyId,
                          'Reps',
                          config as ChartConfig
                      )
            card.render(notes)
            // The chart is created once the Chart.js module has loaded
            await ChartLoaderService.getChartJs()
            return card
        }

        test('each part that the index adds stays silent, and the best of all is the one to beat', async () => {
            for (let day = 1; day <= 8; day++) vault.write(`${day}`, day * 10, { read: false })
            rememberUnreadNotes(vault.app)

            vault.read('1', '2')
            const card = await draw()
            // Three more parts, each with a better value
            for (const part of [
                ['3', '4'],
                ['5', '6'],
                ['7', '8']
            ]) {
                vault.read(...part)
                card.update(vault.values())
            }
            expect(announced).toEqual([])

            // 75 does not beat 80, not even once the note with 80 is gone
            vault.write('2', 75)
            card.update(vault.values())
            vault.remove('8')
            card.update(vault.values())
            expect(announced).toEqual([])

            vault.write('1', 90)
            card.update(vault.values())
            expect(announced).toEqual(['90'])
        })

        test('a note that is never read does not hold back a real record', async () => {
            vault.write('1', 10, { read: false })
            vault.write('2', 20, { read: false })
            vault.write('3', null, { read: false })
            rememberUnreadNotes(vault.app)

            vault.read('1', '2')
            const card = await draw()
            vault.write('1', 30)
            card.update(vault.values())
            expect(announced).toEqual(['30'])
        })

        test('a value typed meanwhile that beats only the part read is announced once', async () => {
            for (let day = 1; day <= 6; day++) vault.write(`${day}`, day * 10, { read: false })
            rememberUnreadNotes(vault.app)

            vault.read('1', '2')
            const card = await draw()
            vault.write('1', 35)
            card.update(vault.values())
            expect(announced).toEqual(['35'])

            for (const part of [
                ['3', '4'],
                ['5', '6']
            ]) {
                vault.read(...part)
                card.update(vault.values())
            }
            expect(announced).toEqual(['35'])
        })

        test('notes that the base shows only after the index is complete stay silent', async () => {
            vault.write('1', 10, { read: false })
            vault.write('2', 90, { read: false })
            rememberUnreadNotes(vault.app)

            vault.read('1', '2')
            const card = await draw(vault.values(['2']))
            card.update(vault.values())
            expect(announced).toEqual([])
        })

        test('the first change is announced when the plugin is switched on later', async () => {
            vault.write('1', 10)
            rememberUnreadNotes(vault.app)

            const card = await draw()
            vault.write('1', 20)
            card.update(vault.values())
            expect(announced).toEqual(['20'])
        })

        test('a note that arrives is announced', async () => {
            vault.write('1', 10)
            rememberUnreadNotes(vault.app)

            const card = await draw()
            vault.write('2', 20)
            card.update(vault.values())
            expect(announced).toEqual(['20'])
        })

        test('an older note that a wider filter lets in is announced', async () => {
            vault.write('1', 10)
            vault.write('2', 90)
            rememberUnreadNotes(vault.app)

            const card = await draw(vault.values(['2']))
            card.update(vault.values())
            expect(announced).toEqual(['90'])
        })
    }
)

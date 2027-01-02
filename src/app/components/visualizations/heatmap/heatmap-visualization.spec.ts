import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import * as obsidian from 'obsidian'
import type { App, BasesPropertyId } from 'obsidian'
import { HeatmapVisualization } from './heatmap-visualization'
import { getVisualizationConfig } from '../../../view/visualization-config.helper'
import {
    TimeGranularity,
    VisualizationType,
    createDefaultPropertyDefinition,
    type ColumnVisualizationConfig,
    type HeatmapConfig,
    type PropertyDefinition,
    type VisualizationDataPoint
} from '../../../types'
import {
    anyElement,
    heatmapCell,
    heatmapLegendLabels,
    installDomStandIns,
    recordingElement,
    type CreatedNode
} from '../../../../test-stand-ins'
import { getWeekStartDay, setWeekStartDay } from '../../../../utils'

const propertyId = 'note.rating' as BasesPropertyId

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

/** The real card, configured by this property definition and these card settings */
function createCard(
    settings: Partial<PropertyDefinition>,
    cardConfig: Partial<ColumnVisualizationConfig> = {},
    containerEl = anyElement()
): HeatmapVisualization {
    const config = getVisualizationConfig(
        VisualizationType.Heatmap,
        {
            id: 'card',
            propertyId,
            visualizationType: VisualizationType.Heatmap,
            displayName: 'Rating',
            configuredAt: 0,
            ...cardConfig
        },
        () => undefined,
        { ...createDefaultPropertyDefinition('id', 0), ...settings }
    )
    return new HeatmapVisualization(
        containerEl,
        {} as App,
        propertyId,
        'Rating',
        config as HeatmapConfig
    )
}

let restoreDom = (): void => undefined
beforeAll(() => {
    restoreDom = installDomStandIns()
})
afterAll(() => {
    restoreDom()
})

describe('heatmap cell tooltip', () => {
    /** What the tooltip of the day says, on a card configured by this definition */
    function dayTooltip(
        ratings: number[],
        settings: Partial<PropertyDefinition>,
        valueFormat?: HeatmapConfig['valueFormat']
    ): string | undefined {
        const card = createCard(settings, { valueFormat })
        card.render(notesOfTheDay(...ratings))
        const [day] = card.getExportData()!.rows
        return card['formatCellTooltip'](heatmapCell(day!))?.value
    }

    const valueMapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }

    test('a day with one note shows the text of the property definition (issue #193)', () => {
        expect(dayTooltip([2], { valueMapping })).toBe('Rating: ⭐⭐')
    })

    test('a day with several notes shows the number and its emoji', () => {
        expect(dayTooltip([1, 3], { valueMapping, valueEmojis: { '2': '😐' } })).toBe(
            'Rating: 😐 2.00'
        )
    })

    test('a value the mapping does not list is never named by the text of 0', () => {
        const mapping = { valueMapping: { none: 0, home: 1 } }
        const card = createCard(mapping)
        const says = (): string[] =>
            card
                .getExportData()!
                .rows.map((row) => card['formatCellTooltip'](heatmapCell(row))!.value!)
        const [none] = notesOfTheDay(0)
        const sick = { ...none!, isUnmapped: true }

        card.render([none!])
        expect(says()).toEqual(['Rating: none'])
        // In place, on the same card
        card.update([sick])
        expect(says()).toEqual(['Rating: 0.00'])
        card.update([none!])
        expect(says()).toEqual(['Rating: none'])
        card.render([sick])
        expect(says()).toEqual(['Rating: 0.00'])
    })

    test('a second note that joins the day takes the text away, in place', () => {
        const card = createCard({ valueMapping })
        card.render(notesOfTheDay(2))
        const cell = {
            classList: anyElement(),
            dataset: { date: '2026-11-01', value: '2', count: '1' }
        }
        card['gridEl'] = anyElement({ querySelectorAll: () => [anyElement(cell)] })
        const says = (): string | undefined => card['formatCellTooltip'](anyElement(cell))?.value
        expect(says()).toBe('Rating: ⭐⭐')

        card.update(notesOfTheDay(1, 3))
        expect(says()).toBe('Rating: 2.00')

        card.update(notesOfTheDay(2))
        expect(says()).toBe('Rating: ⭐⭐')
    })

    /** An element that keeps the data attributes of everything created in it */
    function cellRecorder(cells: DOMStringMap[], dataset: DOMStringMap = {}): HTMLElement {
        const create = (): HTMLElement => {
            const created: DOMStringMap = {}
            cells.push(created)
            return cellRecorder(cells, created)
        }
        return anyElement({ createDiv: create, createSpan: create, dataset })
    }

    test.each(Object.values(TimeGranularity))(
        'the cell drawn for a %s period with one note shows its text',
        (granularity) => {
            const cells: DOMStringMap[] = []
            const card = createCard({ valueMapping }, {}, cellRecorder(cells))
            card['heatmapConfig'].granularity = granularity
            card.render(notesOfTheDay(2))
            const says = cells
                .filter((dataset) => dataset['value'] !== undefined)
                .map((dataset) => card['formatCellTooltip'](anyElement({ dataset }))?.value)
            expect(says).toEqual(['Rating: ⭐⭐'])
        }
    )

    test('without a mapping, the value format of the card applies', () => {
        expect(dayTooltip([330], {}, 'duration-mm-ss')).toBe('Rating: 5:30')
    })
})

describe('heatmap legend', () => {
    /** The labels of the legend of a card with these colors */
    function legend(
        mapping: Record<string, string>,
        settings: Partial<PropertyDefinition>,
        valueFormat?: HeatmapConfig['valueFormat']
    ): string[] {
        const created: CreatedNode[] = []
        const colorScheme = { kind: 'discrete' as const, empty: '#ffffff', mapping }
        createCard(settings, { colorScheme, valueFormat }, recordingElement(created)).render(
            notesOfTheDay(1)
        )
        return heatmapLegendLabels(created)
    }

    test('without a value mapping, a color is named by its number in the value format', () => {
        const mapping = { '330': '#0072b2', 'abc': '#e69f00' }
        expect(legend(mapping, {})).toEqual(['330', 'abc'])
        expect(legend(mapping, {}, 'duration-mm-ss')).toEqual(['5:30', 'abc'])
    })

    test('a color is named by the texts of its number (issue #163)', () => {
        const mapping = { '1': '#0072b2', '2': '#e69f00', '3': '#009e73' }
        const valueMapping = { home: 1, weekend: 2, vacation: 2 }
        expect(legend(mapping, { valueMapping })).toEqual(['home', 'weekend / vacation', '3'])
    })
})

describe('heatmap live period updates (issues #223 and #226)', () => {
    function noteOn(
        year: number,
        monthIndex: number,
        day: number,
        value = 1
    ): VisualizationDataPoint {
        return {
            filePath: `note-${year}-${monthIndex + 1}-${day}.md`,
            dateAnchor: {
                date: new Date(year, monthIndex, day),
                source: { type: 'filename', pattern: 'YYYY-MM-DD' },
                confidence: 'high'
            },
            numericValue: value,
            booleanValue: null,
            displayLabel: null,
            listValues: []
        }
    }

    function recordedCard(showEmptyValues: boolean) {
        const cells: DOMStringMap[] = []
        const makeEl = (dataset: DOMStringMap = {}, isRoot = false): HTMLElement =>
            anyElement({
                createDiv: () => {
                    const next: DOMStringMap = {}
                    cells.push(next)
                    return makeEl(next)
                },
                createSpan: () => makeEl({}),
                ...(isRoot
                    ? {
                          empty: () => {
                              cells.length = 0
                          }
                      }
                    : {}),
                dataset
            })
        const card = createCard({}, {}, makeEl({}, true))
        card['heatmapConfig'].showEmptyValues = showEmptyValues
        return {
            card,
            drawnDates: () => cells.map((d) => d['date']).filter((d): d is string => Boolean(d))
        }
    }

    test('draws a new week column at the end and at the start of the range without reopening', () => {
        const { card, drawnDates } = recordedCard(true)
        const baseNotes = [noteOn(2026, 10, 2), noteOn(2026, 10, 8)] // Mon 2 Nov - Sun 8 Nov 2026
        card.render(baseNotes)
        const initialDates = drawnDates()
        expect(initialDates).toContain('2026-11-02')
        expect(initialDates).toContain('2026-11-08')
        expect(initialDates).not.toContain('2026-11-09')
        expect(initialDates).not.toContain('2026-11-01')

        // New day in the following week (same month: November)
        card.update([...baseNotes, noteOn(2026, 10, 9)])
        expect(drawnDates()).toContain('2026-11-09')

        // New day in the previous week (Sun 1 Nov, before Mon 2 Nov)
        card.update([noteOn(2026, 10, 1), ...baseNotes, noteOn(2026, 10, 9)])
        expect(drawnDates()).toContain('2026-11-01')
        expect(drawnDates()).toContain('2026-11-09')
    })

    test('draws a new week day when empty values are hidden', () => {
        const { card, drawnDates } = recordedCard(false)
        const baseNotes = [noteOn(2026, 10, 2), noteOn(2026, 10, 8)]
        card.render(baseNotes)
        expect(drawnDates()).not.toContain('2026-11-09')

        card.update([...baseNotes, noteOn(2026, 10, 9)])
        expect(drawnDates()).toContain('2026-11-09')

        card.update([noteOn(2026, 10, 1), ...baseNotes, noteOn(2026, 10, 9)])
        expect(drawnDates()).toContain('2026-11-01')
    })

    test('follows the first day of the week of the settings', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(0)
            const { card, drawnDates } = recordedCard(true)
            const baseNotes = [noteOn(2026, 10, 1), noteOn(2026, 10, 7)] // Sun 1 Nov - Sat 7 Nov
            card.render(baseNotes)
            expect(drawnDates()).not.toContain('2026-11-08')

            // Sunday: a new column here, the same week as Saturday from Monday on
            card.update([...baseNotes, noteOn(2026, 10, 8)])
            expect(drawnDates()).toContain('2026-11-08')
        } finally {
            setWeekStartDay(previous)
        }
    })

    test('a weekly heatmap draws each week that gets its first value', () => {
        const { card, drawnDates } = recordedCard(false)
        card['heatmapConfig'].granularity = TimeGranularity.Weekly
        const [first, last] = [noteOn(2026, 10, 2), noteOn(2026, 10, 16)]
        card.render([first, last])
        expect(drawnDates()).toEqual(['2026-11-02', '2026-11-16'])

        // Inside the range
        const middle = noteOn(2026, 10, 11)
        card.update([first, middle, last])
        expect(drawnDates()).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])

        // After it: the note exists first (it moves the range), then its value
        card.setViewDateRange({ minDate: new Date(2026, 10, 2), maxDate: new Date(2026, 10, 23) })
        card.update([first, middle, last])
        card.update([first, middle, last, noteOn(2026, 10, 23)])
        expect(drawnDates()).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'])

        // No new week: the same grid, updated in place
        const grid = card['gridEl']
        card.update([first, middle, last, noteOn(2026, 10, 23, 5)])
        expect(card['gridEl']).toBe(grid)
    })

    test.each([TimeGranularity.Monthly, TimeGranularity.Quarterly, TimeGranularity.Yearly])(
        'a %s grid follows periods that gain or lose a value inside the same range',
        (granularity) => {
            const { card, drawnDates } = recordedCard(false)
            card['heatmapConfig'].granularity = granularity
            const first = noteOn(2024, 0, 3)
            const last = noteOn(2026, 0, 3)
            const yearly = granularity === TimeGranularity.Yearly
            const middle = yearly ? noteOn(2025, 0, 3) : noteOn(2024, 3, 3)
            const date = yearly ? '2025-01-01' : '2024-04-01'
            card.render([first, last])
            expect(drawnDates()).not.toContain(date)

            card.update([first, middle, last])
            expect(drawnDates()).toEqual(['2024-01-01', date, '2026-01-01'])

            const grid = card['gridEl']
            card.update([first, { ...middle, numericValue: 5 }, last])
            expect(card['gridEl']).toBe(grid)

            card.update([first, last])
            expect(drawnDates()).not.toContain(date)

            // The note extends the view before the property gets a value.
            card.setViewDateRange({ minDate: new Date(2024, 0, 3), maxDate: new Date(2027, 0, 3) })
            card.update([first, last])
            card.update([first, last, noteOn(2027, 0, 3)])
            expect(drawnDates()).toContain('2027-01-01')
        }
    )

    test('with empty values shown only the monthly grid already has a cell for April', () => {
        for (const granularity of [TimeGranularity.Monthly, TimeGranularity.Quarterly]) {
            const { card, drawnDates } = recordedCard(true)
            card['heatmapConfig'].granularity = granularity
            const first = noteOn(2026, 0, 3)
            card.render([first])
            const grid = card['gridEl']
            card.update([first, noteOn(2026, 3, 3)])
            expect(drawnDates()).toContain('2026-04-01')
            if (granularity === TimeGranularity.Monthly) expect(card['gridEl']).toBe(grid)
        }
    })

    test('a month with no numeric value changes from a placeholder to a cell', () => {
        const { card, drawnDates } = recordedCard(false)
        card['heatmapConfig'].granularity = TimeGranularity.Monthly
        const april = noteOn(2026, 3, 3)
        card.render([{ ...april, numericValue: null, listValues: ['pending'] }])
        expect(drawnDates()).toEqual([])
        card.update([april])
        expect(drawnDates()).toEqual(['2026-04-01'])
    })

    test.each([
        TimeGranularity.Weekly,
        TimeGranularity.Monthly,
        TimeGranularity.Quarterly,
        TimeGranularity.Yearly
    ])('a %s grid follows a note that moves to another period', (granularity) => {
        /** The dates of the cells after these notes, each a data update of the same card */
        const datesAfter = (...updates: VisualizationDataPoint[][]): string[] => {
            const { card, drawnDates } = recordedCard(false)
            card['heatmapConfig'].granularity = granularity
            for (const notes of updates) card.update(notes)
            return drawnDates()
        }
        // One period goes and one comes: the range and the number of cells stay
        const [first, last] = [noteOn(2024, 0, 1), noteOn(2027, 0, 1)]
        const before = [first, noteOn(2025, 0, 6), last]
        const after = [first, noteOn(2026, 3, 6), last]
        expect(datesAfter(before, after)).toEqual(datesAfter(after))
    })

    test('a monthly grid with empty values shown adds the rows of a new first and last year', () => {
        const { card, drawnDates } = recordedCard(true)
        card['heatmapConfig'].granularity = TimeGranularity.Monthly
        const note = noteOn(2026, 0, 3)
        card.render([note])
        expect(drawnDates()).toHaveLength(12)

        card.update([note, noteOn(2027, 0, 3)])
        expect(drawnDates()).toHaveLength(24)

        card.update([noteOn(2025, 0, 3), note, noteOn(2027, 0, 3)])
        expect(drawnDates()).toHaveLength(36)
    })

    test.each([TimeGranularity.Weekly, TimeGranularity.Quarterly, TimeGranularity.Yearly])(
        'with empty values shown the first value of a %s period updates its cell in place',
        (granularity) => {
            const { card } = recordedCard(true)
            card['heatmapConfig'].granularity = granularity
            const note = noteOn(2026, 0, 5)
            card.render([{ ...note, numericValue: null }])
            const grid = card['gridEl']
            card.update([note])
            expect(card['gridEl']).toBe(grid)
        }
    )

    test('a note in a new week keeps the scroll position and announces a record', () => {
        let onScroll = (): void => undefined
        let scrollLeft = 0
        /** A scroll element: a new one starts at 0 */
        const scrollElement = (): HTMLElement => {
            scrollLeft = 0
            const known = anyElement({
                scrollWidth: 900,
                clientWidth: 300,
                addEventListener: (_type: string, listener: () => void) => {
                    onScroll = listener
                }
            })
            return new Proxy(known, {
                get: (node, key): unknown =>
                    key === 'scrollLeft' ? scrollLeft : Reflect.get(node, key),
                set: (_node, key, value) => {
                    if (key === 'scrollLeft') scrollLeft = Number(value)
                    return true
                }
            })
        }
        const heatmapEl = anyElement({
            createDiv: ({ cls }: { cls: string }) =>
                cls === 'lt-heatmap-scroll' ? scrollElement() : anyElement()
        })
        const card = createCard(
            { polarity: 'higher-is-better' },
            {},
            anyElement({
                createDiv: ({ cls }: { cls: string }) =>
                    cls === 'lt-heatmap' ? heatmapEl : anyElement()
            })
        )
        const announced: string[] = []
        const notice = spyOn(obsidian, 'Notice').mockImplementation(((message: string) => {
            announced.push(message)
            return anyElement()
        }) as never)
        try {
            const baseNotes = [noteOn(2026, 10, 2, 101), noteOn(2026, 10, 8, 102)]
            card.render(baseNotes)
            expect(scrollLeft).toBe(900)
            scrollLeft = 120
            onScroll()

            card.update([...baseNotes, noteOn(2026, 10, 9, 103)])
            expect(scrollLeft).toBe(120)
            expect(announced).toEqual(['🏆 New record! Rating: 103'])
        } finally {
            notice.mockRestore()
        }
    })
})

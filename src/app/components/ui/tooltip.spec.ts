import { describe, expect, it } from 'bun:test'
import { Tooltip, formatHeatmapTooltip } from './tooltip'
import { TimeGranularity, type AggregationMethod, type VisualizationDataPoint } from '../../types'
import { sharedAggregationService } from '../../services/data-aggregation.service'
import { anyElement } from '../../../test-stand-ins'

const mapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }
const date = new Date(2026, 10, 25)

describe('formatHeatmapTooltip value label', () => {
    it('shows the mapped label for an exact value', () => {
        const t = formatHeatmapTooltip(
            date,
            2,
            1,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            mapping
        )
        expect(t.value).toBe('Rating: ⭐⭐')
    })
    it('keeps the number when no label matches', () => {
        const t = formatHeatmapTooltip(
            date,
            1.5,
            2,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            mapping
        )
        expect(t.value).toBe('Rating: 1.50')
    })
    it('keeps the number when only a blank mapping row matches', () => {
        const t = formatHeatmapTooltip(
            date,
            0,
            1,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            { '': 0 }
        )
        expect(t.value).toBe('Rating: 0.00')
    })
    it('names the text of the note when another one differs from an earlier text by case only', () => {
        const t = formatHeatmapTooltip(
            date,
            2,
            1,
            'Place',
            TimeGranularity.Daily,
            null,
            undefined,
            { Home: 1, home: 2, office: 2 }
        )
        expect(t.value).toBe('Place: office')
    })
})

describe('formatHeatmapTooltip on days combining several notes', () => {
    /** Tooltip value of the one day holding these entries (null: a blank note) */
    function dayTooltip(
        values: (number | null)[],
        method: AggregationMethod = 'average',
        emojis: Record<string, string> | null = null
    ): string {
        const points = values.map((numericValue, i): VisualizationDataPoint => ({
            filePath: `note-${i}.md`,
            dateAnchor: {
                date,
                source: { type: 'filename', pattern: 'YYYY-MM-DD' },
                confidence: 'high'
            },
            numericValue,
            booleanValue: null,
            displayLabel: null,
            listValues: []
        }))
        const { cells } = sharedAggregationService.aggregateForHeatmap(
            points,
            'note.rating',
            'Rating',
            TimeGranularity.Daily,
            method
        )
        expect(cells).toHaveLength(1)
        const cell = cells[0]!
        return formatHeatmapTooltip(
            cell.date,
            cell.value,
            cell.count,
            'Rating',
            TimeGranularity.Daily,
            emojis,
            undefined,
            mapping
        ).value
    }

    it('labels a day with a single entry, whatever the aggregation', () => {
        expect(dayTooltip([2])).toBe('Rating: ⭐⭐')
        expect(dayTooltip([2], 'sum')).toBe('Rating: ⭐⭐')
    })
    it('never labels an average that lands on a mapped number', () => {
        expect(dayTooltip([1, 3])).toBe('Rating: 2.00')
    })
    it('never labels a sum that lands on a mapped number', () => {
        expect(dayTooltip([1, 1], 'sum')).toBe('Rating: 2.00')
    })
    it('never labels a day that also holds a note without a value', () => {
        expect(dayTooltip([2, null])).toBe('Rating: 2.00')
    })
    it('keeps the emoji of a combined value', () => {
        expect(dayTooltip([1, 3], 'average', { '2': '😐' })).toBe('Rating: 😐 2.00')
    })
})

describe('Tooltip document', () => {
    function fakeDocument(): { body: HTMLElement; appended: unknown[] } {
        const appended: unknown[] = []
        const body = {
            createDiv: () => {
                const el = { parentElement: body as unknown }
                appended.push(el)
                return Object.assign(el, {
                    empty: () => {},
                    createDiv: () => {},
                    style: {},
                    classList: { add: () => {} },
                    ownerDocument: { defaultView: { requestAnimationFrame: () => {} } }
                })
            },
            appendChild: (el: { parentElement: unknown }) => {
                el.parentElement = body
                appended.push(el)
            }
        }
        return { body: body as unknown as HTMLElement, appended }
    }

    it("uses the document of its container, not the active window's", () => {
        const own = fakeDocument()
        const container = { ownerDocument: { body: own.body } }

        new Tooltip(container as unknown as HTMLElement)

        expect(own.appended).toHaveLength(1)
    })

    it('follows its container into another window', () => {
        const main = fakeDocument()
        const popout = fakeDocument()
        const container = { ownerDocument: { body: main.body } }
        const tooltip = new Tooltip(container as unknown as HTMLElement)

        container.ownerDocument = { body: popout.body }
        tooltip.show(1, 2, 'title')

        expect(popout.appended).toEqual(main.appended)
    })

    it('stays inside the window it shows in, whatever the size of the main one', () => {
        const frames: (() => void)[] = []
        const popout = {
            innerWidth: 300,
            innerHeight: 200,
            requestAnimationFrame: (frame: () => void) => frames.push(frame)
        }
        const style: Record<string, string> = {}
        // Sticks out of the right and the bottom edge of the popout
        const el = anyElement({
            style,
            ownerDocument: { defaultView: popout },
            getBoundingClientRect: () => ({ right: 320, bottom: 220, width: 100, height: 50 })
        })
        const body = anyElement({ createDiv: () => el })

        new Tooltip(anyElement({ ownerDocument: { body } })).show(310, 215, 'title')
        for (const frame of frames) frame()

        expect(style).toEqual({ left: '190px', top: '140px' })
    })
})

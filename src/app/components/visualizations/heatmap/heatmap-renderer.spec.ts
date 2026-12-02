import { describe, expect, test } from 'bun:test'
import {
    applyCellColor,
    dailyGridLayout,
    dailyGridSlot,
    planMonthLabelWeeks,
    renderHeatmapGrid,
    setEmptyDayTiles,
    MIN_MONTH_LABEL_SPACING_PX
} from './heatmap-renderer'
import { HEATMAP_PRESETS, getWeekStartDay, setWeekStartDay } from '../../../../utils'
import { TimeGranularity } from '../../../types'
import type { DiscreteHeatmapColorScheme, HeatmapConfig, HeatmapData } from '../../../types'

interface MockCell extends HTMLElement {
    classes: string[]
    styles: Map<string, string>
}

/**
 * Minimal stand-in for a rendered cell: `applyCellColor` only ever touches
 * `classList.add` and `style.setProperty`.
 */
function createMockCell(): MockCell {
    const classes: string[] = []
    const styles = new Map<string, string>()
    return {
        classes,
        styles,
        classList: {
            add: (cls: string) => {
                classes.push(cls)
            }
        },
        style: {
            setProperty: (name: string, value: string) => {
                styles.set(name, value)
            }
        }
    } as unknown as MockCell
}

const discrete: DiscreteHeatmapColorScheme = {
    kind: 'discrete',
    empty: '#eeeeee',
    mapping: { '1': '#0072b2', '3': '#f0e442', '5': '#d55e00' },
    fallback: '#999999'
}

describe('applyCellColor (issue #82)', () => {
    test('gradient schemes add a level class and set no inline color', () => {
        const cell = createMockCell()
        applyCellColor(cell, 100, HEATMAP_PRESETS['green']!, 0, 100)

        expect(cell.classes).toEqual(['lt-heatmap-cell--level-4'])
        expect(cell.styles.size).toBe(0)
    })

    test('gradient schemes map an empty cell to level 0', () => {
        const cell = createMockCell()
        applyCellColor(cell, null, HEATMAP_PRESETS['green']!, 0, 100)

        expect(cell.classes).toEqual(['lt-heatmap-cell--level-0'])
    })

    test('discrete schemes set an inline background and add no level class', () => {
        const cell = createMockCell()
        applyCellColor(cell, 3, discrete, 1, 5)

        expect(cell.classes).toEqual([])
        expect(cell.styles.get('background-color')).toBe('#f0e442')
    })

    test('discrete schemes use the fallback for unmapped values', () => {
        const cell = createMockCell()
        applyCellColor(cell, 4, discrete, 1, 5)

        expect(cell.styles.get('background-color')).toBe('#999999')
    })

    test('discrete schemes use the empty color for cells without data', () => {
        const cell = createMockCell()
        applyCellColor(cell, null, discrete, 1, 5)

        expect(cell.styles.get('background-color')).toBe('#eeeeee')
    })

    test('discrete colors do not depend on the surrounding range', () => {
        const narrow = createMockCell()
        const wide = createMockCell()

        applyCellColor(narrow, 5, discrete, 5, 5)
        applyCellColor(wide, 5, discrete, -100, 1000)

        expect(narrow.styles.get('background-color')).toBe('#d55e00')
        expect(wide.styles.get('background-color')).toBe('#d55e00')
    })
})

describe('planMonthLabelWeeks (issue #157)', () => {
    /** Build consecutive week-start dates from a starting day. */
    function buildWeeks(start: string, count: number): Date[] {
        const first = new Date(start)
        return Array.from(
            { length: count },
            (_, i) => new Date(first.getTime() + i * 7 * 24 * 60 * 60 * 1000)
        )
    }

    test('labels the first week of each month when there is room', () => {
        // 11px cells + 2px gap = 13px/slot; months are 4-5 weeks apart
        // (52-65px), well above the minimum spacing
        const weeks = buildWeeks('2026-01-05', 18) // Jan → Apr
        const labeled = planMonthLabelWeeks(weeks, 11, 2)

        expect(labeled.size).toBe(5) // Jan, Feb, Mar, Apr, May — one per month
        expect(labeled.has(0)).toBe(true)
    })

    test('skips a label that would collide with the previous one', () => {
        // Tiny cells: 4px + 1px gap = 5px/slot. A month change 4 weeks after
        // the previous label has only 20px of room — below the minimum
        const weeks = buildWeeks('2026-06-29', 10) // Jun w/ Jul immediately after
        const labeled = planMonthLabelWeeks(weeks, 4, 1)

        expect(labeled.has(0)).toBe(true) // Jun labeled
        expect(labeled.has(1)).toBe(false) // Jul suppressed: 1 slot = 5px of room
    })

    test('a skipped month stays unlabeled instead of being labeled mid-month', () => {
        const weeks = buildWeeks('2026-06-29', 12) // Jun, Jul from week 1, Aug later
        const labeled = planMonthLabelWeeks(weeks, 4, 1)

        // Jul is skipped entirely; the next label is Aug's first week (week 5:
        // 2026-08-03), which has 5 slots = 25px... still below 32px, so also
        // skipped; Sep (week 10, 2026-09-07) has 50px from week 0 and renders
        expect([...labeled]).toEqual([0, 10])
    })

    test('the first month is always labeled', () => {
        const weeks = buildWeeks('2026-03-02', 3)
        const labeled = planMonthLabelWeeks(weeks, 1, 0)
        expect(labeled.has(0)).toBe(true)
    })

    test('normal GitHub-sized cells never suppress monthly labels', () => {
        // Default 11px cells with 2px gap: 4 weeks = 52px >= minimum
        expect(4 * (11 + 2)).toBeGreaterThanOrEqual(MIN_MONTH_LABEL_SPACING_PX)
    })
})

describe('dailyGridLayout and dailyGridSlot (issue #205)', () => {
    test('the grid starts on the configured week start and covers whole weeks', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(1)
            // Wed 2026-11-04 .. Tue 2026-11-17: Mon 11-02 .. Sun 11-22, 3 weeks
            const monday = dailyGridLayout(new Date(2026, 10, 4), new Date(2026, 10, 17))
            expect(monday.firstWeekStart).toEqual(new Date(2026, 10, 2))
            expect(monday.weekCount).toBe(3)
            expect(monday.weeks.length).toBe(3)

            setWeekStartDay(0)
            const sunday = dailyGridLayout(new Date(2026, 10, 4), new Date(2026, 10, 17))
            expect(sunday.firstWeekStart).toEqual(new Date(2026, 10, 1))
            expect(sunday.weekCount).toBe(3)
        } finally {
            setWeekStartDay(previous)
        }
    })

    test('a date lands in its week column, on the row of its weekday', () => {
        const start = new Date(2026, 10, 2) // a Monday
        expect(dailyGridSlot(new Date(2026, 10, 2), start)).toEqual({ column: 0, row: 0 })
        expect(dailyGridSlot(new Date(2026, 10, 8), start)).toEqual({ column: 0, row: 6 })
        expect(dailyGridSlot(new Date(2026, 10, 9), start)).toEqual({ column: 1, row: 0 })
        expect(dailyGridSlot(new Date(2026, 11, 1), start)).toEqual({ column: 4, row: 1 })
    })

    test('counts calendar days across a daylight saving change', () => {
        const start = new Date(2026, 2, 23) // the week before Europe's spring change
        expect(dailyGridSlot(new Date(2026, 2, 30), start)).toEqual({ column: 1, row: 0 })
        expect(dailyGridSlot(new Date(2026, 2, 30, 23, 30), start)).toEqual({ column: 1, row: 0 })
    })
})

interface MockNode {
    cls: string
    dataset: Record<string, string>
    children: MockNode[]
    styles: Map<string, string>
    textContent: string
}

/** Just enough of Obsidian's HTMLElement for renderHeatmapGrid's daily path */
function createMockNode(cls = ''): MockNode & HTMLElement {
    const styles = new Map<string, string>()
    const node = {
        cls,
        styles,
        dataset: {} as Record<string, string>,
        children: [] as MockNode[],
        textContent: '',
        style: {
            setProperty: (name: string, value: string) => {
                styles.set(name, value)
            }
        },
        classList: {
            add: (name: string) => {
                node.cls = `${node.cls} ${name}`.trim()
            }
        },
        addClass: (name: string) => {
            node.cls = `${node.cls} ${name}`.trim()
        },
        createDiv: (options?: { cls?: string; text?: string }) => {
            const child = createMockNode(options?.cls ?? '')
            if (options?.text) child.textContent = options.text
            node.children.push(child)
            return child
        },
        insertBefore: () => undefined
    }
    return node as unknown as MockNode & HTMLElement
}

function allNodes(node: MockNode): MockNode[] {
    return [node, ...node.children.flatMap(allNodes)]
}

const hasClass = (node: MockNode, cls: string): boolean => node.cls.split(' ').includes(cls)

describe('renderHeatmapGrid daily grid (issue #205)', () => {
    const dayData = (dates: Date[], minDate: Date, maxDate: Date): HeatmapData =>
        ({
            propertyId: 'note.mood',
            displayName: 'Mood',
            granularity: TimeGranularity.Daily,
            cells: dates.map((date, i) => ({
                date,
                value: i + 1,
                count: 1,
                filePaths: [`${i}.md`]
            })),
            minDate,
            maxDate,
            minValue: 1,
            maxValue: 5,
            streaks: { currentStreak: 1, longestStreak: 1, activeCount: dates.length }
        }) as unknown as HeatmapData
    const config = (overrides: Partial<HeatmapConfig> = {}): HeatmapConfig =>
        ({
            granularity: TimeGranularity.Daily,
            showEmptyValues: false,
            showDayLabels: true,
            showMonthLabels: true,
            cellSize: 12,
            cellGap: 2,
            colorScheme: HEATMAP_PRESETS['green']!,
            ...overrides
        }) as unknown as HeatmapConfig
    const valued = [new Date(2026, 10, 3), new Date(2026, 10, 20), new Date(2026, 11, 1)]

    const render = (data: HeatmapData, cfg: HeatmapConfig): MockNode[] => {
        const container = createMockNode()
        renderHeatmapGrid(container, data, cfg)
        return allNodes(container).slice(1)
    }

    test('empty values hidden: the element count follows the valued days, not the range', () => {
        const short = render(dayData(valued, valued[0]!, valued[2]!), config())
        const long = render(dayData(valued, new Date(2021, 11, 1), new Date(2026, 11, 1)), config())
        const cells = (nodes: MockNode[]): MockNode[] =>
            nodes.filter((node) => hasClass(node, 'lt-heatmap-cell'))
        const labels = (nodes: MockNode[]): MockNode[] =>
            nodes.filter((node) => hasClass(node, 'lt-heatmap-month-label'))

        expect(cells(short).length).toBe(3)
        expect(cells(long).length).toBe(3)
        // Everything but the cells and the month labels is fixed structure:
        // wrapper, day labels, grid, month row
        expect(short.length - labels(short).length).toBe(long.length - labels(long).length)
        expect(long.some((node) => hasClass(node, 'lt-heatmap-placeholder'))).toBe(false)
        expect(long.some((node) => hasClass(node, 'lt-heatmap-week'))).toBe(false)
        expect(long.some((node) => hasClass(node, 'lt-heatmap-month-slot'))).toBe(false)
    })

    test('empty values hidden: each cell is placed at its week column and day row', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(1)
            const nodes = render(dayData(valued, valued[0]!, valued[2]!), config())
            const cells = nodes.filter((node) => hasClass(node, 'lt-heatmap-cell'))
            // Grid starts Mon 2026-11-02: Tue 11-03, Fri 11-20, Tue 12-01
            expect(cells.map((cell) => cell.dataset['date'])).toEqual([
                '2026-11-03',
                '2026-11-20',
                '2026-12-01'
            ])
            expect(cells.map((cell) => cell.styles.get('grid-column'))).toEqual(['1', '3', '5'])
            expect(cells.map((cell) => cell.styles.get('grid-row'))).toEqual(['2', '5', '2'])
            // Sizes come from the grid, not from each cell
            expect(cells.some((cell) => cell.styles.has('width'))).toBe(false)
        } finally {
            setWeekStartDay(previous)
        }
    })

    test('empty values hidden: the grid draws the empty days and carries its geometry', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(1)
            const nodes = render(dayData(valued, valued[0]!, valued[2]!), config())
            const grid = nodes.find((node) => hasClass(node, 'lt-heatmap-grid'))!
            expect(hasClass(grid, 'lt-heatmap-grid--daily')).toBe(true)
            expect(hasClass(grid, 'lt-heatmap-grid--empty-days')).toBe(true)
            expect(grid.styles.get('--lt-heatmap-cell-size')).toBe('12px')
            expect(grid.styles.get('--lt-heatmap-cell-gap')).toBe('2px')
            expect(grid.styles.get('--lt-heatmap-weeks')).toBe('5')
            expect(grid.styles.get('--lt-heatmap-empty-tile')).toContain('data:image/svg+xml')
            // Default corner radius of a cell (rounded-sm): 4px
            expect(decodeURIComponent(grid.styles.get('--lt-heatmap-empty-tile')!)).toContain(
                "rx='4'"
            )
            expect(decodeURIComponent(grid.styles.get('--lt-heatmap-empty-outline')!)).toContain(
                "rx='3.5'"
            )
            expect(grid.styles.get('--lt-heatmap-empty-outline')).toContain('data:image/svg+xml')
        } finally {
            setWeekStartDay(previous)
        }
    })

    test('empty values shown: one cell per day of the grid, in date order', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(1)
            const nodes = render(
                dayData(valued, valued[0]!, valued[2]!),
                config({ showEmptyValues: true })
            )
            const grid = nodes.find((node) => hasClass(node, 'lt-heatmap-grid'))!
            const cells = nodes.filter((node) => hasClass(node, 'lt-heatmap-cell'))
            const dates = cells.map((cell) => cell.dataset['date'] ?? '')
            expect(cells.length).toBe(5 * 7)
            expect([...dates].sort()).toEqual(dates)
            expect(new Set(dates).size).toBe(dates.length)
            expect(hasClass(grid, 'lt-heatmap-grid--empty-days')).toBe(false)
            expect(cells.filter((cell) => cell.dataset['value'] !== undefined).length).toBe(3)
        } finally {
            setWeekStartDay(previous)
        }
    })

    test('month labels: one element per labeled week, placed over its column', () => {
        const previous = getWeekStartDay()
        try {
            setWeekStartDay(1)
            const nodes = render(dayData(valued, valued[0]!, valued[2]!), config())
            const labels = nodes.filter((node) => hasClass(node, 'lt-heatmap-month-label'))
            // Weeks start Nov 2 .. Nov 30: only Nov starts a week here
            expect(labels.map((label) => label.textContent)).toEqual(['Nov'])
            expect(labels[0]!.styles.get('inset-inline-start')).toBe('0px')

            const wide = render(
                dayData(valued, new Date(2026, 9, 1), valued[2]!),
                config({ cellSize: 20, cellGap: 3 })
            )
            const wideLabels = wide.filter((node) => hasClass(node, 'lt-heatmap-month-label'))
            // Weeks from Mon 2026-09-28: Sep at week 0; Oct (week 1) has too little room; Nov at week 5
            expect(wideLabels.map((label) => label.textContent)).toEqual(['Sep', 'Nov'])
            expect(wideLabels.map((label) => label.styles.get('inset-inline-start'))).toEqual([
                '0px',
                '115px'
            ])
        } finally {
            setWeekStartDay(previous)
        }
    })
})

describe('setEmptyDayTiles (issue #205)', () => {
    const tiles = (radius: number): { tile: string; outline: string } => {
        const grid = createMockNode()
        setEmptyDayTiles(grid, 20, 3, radius)
        return {
            tile: decodeURIComponent(grid.styles.get('--lt-heatmap-empty-tile') ?? ''),
            outline: decodeURIComponent(grid.styles.get('--lt-heatmap-empty-outline') ?? '')
        }
    }

    test('one slot (cell plus gap) with a square the size of a cell', () => {
        const { tile } = tiles(4)
        expect(tile).toContain("width='23' height='23'")
        expect(tile).toContain("<rect width='20' height='20' rx='4'/>")
    })

    test('the corners follow the radius of the cells, the outline half a pixel inside', () => {
        const { tile, outline } = tiles(6)
        expect(tile).toContain("rx='6'")
        expect(outline).toContain("x='0.5' y='0.5' width='19' height='19' rx='5.5'")
        expect(outline).toContain("stroke-dasharray='3 2'")
    })

    test('square cells give square empty days', () => {
        const { tile, outline } = tiles(0)
        expect(tile).toContain("rx='0'")
        expect(outline).toContain("rx='0'")
    })
})

describe('renderHeatmapGrid empty days (issues #201, #205)', () => {
    const day = new Date(2026, 11, 1)
    const data = {
        propertyId: 'note.mood',
        displayName: 'Mood',
        granularity: TimeGranularity.Daily,
        cells: [{ date: day, value: 3, count: 1, filePaths: ['2026-12-01.md'] }],
        minDate: day,
        maxDate: day,
        minValue: 1,
        maxValue: 5,
        streaks: { currentStreak: 1, longestStreak: 1, activeCount: 1 }
    } as unknown as HeatmapData
    const config = {
        granularity: TimeGranularity.Daily,
        showEmptyValues: false,
        showDayLabels: false,
        showMonthLabels: false,
        cellSize: 11,
        cellGap: 2,
        colorScheme: HEATMAP_PRESETS['green']!
    } as unknown as HeatmapConfig

    test('the six empty days of the week get no element: the grid draws them', () => {
        const container = createMockNode()
        renderHeatmapGrid(container, data, config)
        const nodes = allNodes(container)
        expect(nodes.filter((node) => hasClass(node, 'lt-heatmap-placeholder')).length).toBe(0)
        const cells = nodes.filter((node) => hasClass(node, 'lt-heatmap-cell'))
        expect(cells.map((cell) => cell.dataset['date'])).toEqual(['2026-12-01'])
        const grid = nodes.find((node) => hasClass(node, 'lt-heatmap-grid'))!
        expect(hasClass(grid, 'lt-heatmap-grid--empty-days')).toBe(true)
    })
})

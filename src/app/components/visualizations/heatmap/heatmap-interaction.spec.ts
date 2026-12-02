import { describe, expect, test } from 'bun:test'
import { TimeGranularity } from '../../../types'
import {
    DUPLICATE_MENU_WINDOW_MS,
    LONG_PRESS_MOVE_CANCEL_PX,
    canFillDays,
    cellClickAction,
    cellMenuItems,
    isDuplicateMenu,
    dailyGridWidth,
    distanceFromScrollEnd,
    emptyDayGainsData,
    emptyDayTarget,
    gridSlotAtPoint,
    movedBeyondLongPress,
    scrollEndPosition,
    tapAgainHint
} from './heatmap-interaction'

describe('canFillDays (issue #201)', () => {
    test('daily heatmap with a fill-in callback can fill days', () => {
        expect(canFillDays(true, TimeGranularity.Daily)).toBe(true)
    })

    test('no callback (property without a definition): no fill-in', () => {
        expect(canFillDays(false, TimeGranularity.Daily)).toBe(false)
    })

    test('weekly, monthly, quarterly and yearly cells have no single date', () => {
        for (const granularity of [
            TimeGranularity.Weekly,
            TimeGranularity.Monthly,
            TimeGranularity.Quarterly,
            TimeGranularity.Yearly
        ]) {
            expect(canFillDays(true, granularity)).toBe(false)
        }
    })
})

describe('cellClickAction', () => {
    test('a day with notes opens them, fill-in or not', () => {
        expect(cellClickAction(true, true)).toBe('open')
        expect(cellClickAction(true, false)).toBe('open')
    })

    test('an empty day is filled in when the heatmap can fill days', () => {
        expect(cellClickAction(false, true)).toBe('fill')
    })

    test('an empty day does nothing otherwise', () => {
        expect(cellClickAction(false, false)).toBeNull()
    })
})

describe('tapAgainHint', () => {
    test('says what the second tap does', () => {
        expect(tapAgainHint('open')).toBe('Tap again to open')
        expect(tapAgainHint('fill')).toBe('Tap again to fill in')
    })
})

describe('cellMenuItems', () => {
    test('no menu when the heatmap cannot fill days (the card menu applies)', () => {
        expect(cellMenuItems(false, true)).toEqual([])
        expect(cellMenuItems(false, false)).toEqual([])
    })

    test('an empty day offers fill in only', () => {
        expect(cellMenuItems(true, false)).toEqual(['fill'])
    })

    test('a day with notes offers fill in, then open note', () => {
        expect(cellMenuItems(true, true)).toEqual(['fill', 'open'])
    })
})

describe('isDuplicateMenu', () => {
    test('no long-press menu yet: not a duplicate', () => {
        expect(isDuplicateMenu(null, 1000)).toBe(false)
    })

    test('a contextmenu right after a long-press menu is a duplicate', () => {
        expect(isDuplicateMenu(1000, 1000)).toBe(true)
        expect(isDuplicateMenu(1000, 1000 + DUPLICATE_MENU_WINDOW_MS - 1)).toBe(true)
    })

    test('a later contextmenu is a new request', () => {
        expect(isDuplicateMenu(1000, 1000 + DUPLICATE_MENU_WINDOW_MS)).toBe(false)
    })

    test('a clock that went back is not a duplicate', () => {
        expect(isDuplicateMenu(5000, 1000)).toBe(false)
    })
})

describe('movedBeyondLongPress', () => {
    const start = { x: 100, y: 100 }

    test('a still finger is a long press', () => {
        expect(movedBeyondLongPress(start, { x: 100, y: 100 })).toBe(false)
        expect(
            movedBeyondLongPress(start, {
                x: 100 + LONG_PRESS_MOVE_CANCEL_PX,
                y: 100 - LONG_PRESS_MOVE_CANCEL_PX
            })
        ).toBe(false)
    })

    test('a finger that moves farther is a scroll', () => {
        expect(
            movedBeyondLongPress(start, { x: 100 + LONG_PRESS_MOVE_CANCEL_PX + 1, y: 100 })
        ).toBe(true)
        expect(
            movedBeyondLongPress(start, { x: 100, y: 100 - LONG_PRESS_MOVE_CANCEL_PX - 1 })
        ).toBe(true)
    })
})

describe('emptyDayGainsData (issue #205, empty values hidden)', () => {
    const range = { first: '2026-11-02', last: '2026-12-06' }

    test('a day without a cell that now has a value needs a full render', () => {
        expect(
            emptyDayGainsData(new Set(['2026-11-30']), ['2026-11-30', '2026-12-01'], range)
        ).toBe(true)
    })

    test('values only on days already drawn as cells: in-place update is enough', () => {
        expect(
            emptyDayGainsData(new Set(['2026-11-30', '2026-12-01']), ['2026-12-01'], range)
        ).toBe(false)
    })

    test('no values at all: in-place update is enough', () => {
        expect(emptyDayGainsData(new Set(['2026-11-30']), [], range)).toBe(false)
    })

    test('the first and the last day of the grid count', () => {
        expect(emptyDayGainsData(new Set(), ['2026-11-02'], range)).toBe(true)
        expect(emptyDayGainsData(new Set(), ['2026-12-06'], range)).toBe(true)
    })

    test('a day outside the rendered grid is not an empty day of this grid', () => {
        expect(emptyDayGainsData(new Set(), ['2026-11-01', '2026-12-07'], range)).toBe(false)
    })
})

describe('gridSlotAtPoint (issue #205)', () => {
    // 12px cells, 2px gap: a slot every 14px; 3 weeks
    const geometry = { cellSize: 12, cellGap: 2, weekCount: 3 }

    test('the top-left corner is the first day', () => {
        expect(gridSlotAtPoint(0, 0, geometry)).toEqual({ column: 0, row: 0 })
    })

    test('inside a cell gives its week column and day row', () => {
        expect(gridSlotAtPoint(14 + 5, 3 * 14 + 11.9, geometry)).toEqual({ column: 1, row: 3 })
        expect(gridSlotAtPoint(2 * 14 + 11, 6 * 14, geometry)).toEqual({ column: 2, row: 6 })
    })

    test('a point in a gap is no day', () => {
        expect(gridSlotAtPoint(12, 0, geometry)).toBeNull()
        expect(gridSlotAtPoint(13.5, 5, geometry)).toBeNull()
        expect(gridSlotAtPoint(5, 14 + 12.5, geometry)).toBeNull()
    })

    test('a point outside the grid is no day', () => {
        expect(gridSlotAtPoint(-1, 5, geometry)).toBeNull()
        expect(gridSlotAtPoint(5, -0.5, geometry)).toBeNull()
        expect(gridSlotAtPoint(3 * 14, 5, geometry)).toBeNull()
        expect(gridSlotAtPoint(5, 7 * 14, geometry)).toBeNull()
    })

    test('no gap: every point inside the grid is a day', () => {
        const tight = { cellSize: 10, cellGap: 0, weekCount: 2 }
        expect(gridSlotAtPoint(10, 69.9, tight)).toEqual({ column: 1, row: 6 })
        expect(gridSlotAtPoint(20, 5, tight)).toBeNull()
    })
})

describe('gridSlotAtPoint right to left (issue #205)', () => {
    // 3 weeks of 12px cells and 2px gaps: 40px wide, first week on the right
    const geometry = { cellSize: 12, cellGap: 2, weekCount: 3 }

    test('the grid width covers the columns and the gaps between them', () => {
        expect(dailyGridWidth(geometry)).toBe(40)
        expect(dailyGridWidth({ ...geometry, weekCount: 0 })).toBe(0)
    })

    test('the rightmost column is the first week', () => {
        expect(gridSlotAtPoint(39, 0, geometry, true)).toEqual({ column: 0, row: 0 })
        expect(gridSlotAtPoint(28.5, 3 * 14 + 5, geometry, true)).toEqual({ column: 0, row: 3 })
    })

    test('the leftmost column is the last week', () => {
        expect(gridSlotAtPoint(0.5, 6 * 14 + 5, geometry, true)).toEqual({ column: 2, row: 6 })
        expect(gridSlotAtPoint(20, 5, geometry, true)).toEqual({ column: 1, row: 0 })
    })

    test('gaps and points outside stay no day', () => {
        // Gap between the first (right) and second column: 26..28 from the left
        expect(gridSlotAtPoint(27, 5, geometry, true)).toBeNull()
        expect(gridSlotAtPoint(40.5, 5, geometry, true)).toBeNull()
        expect(gridSlotAtPoint(-0.5, 5, geometry, true)).toBeNull()
    })
})

describe('emptyDayTarget (issues #201, #205)', () => {
    const firstWeekStart = new Date(2026, 9, 26) // a Monday
    const grid = {
        geometry: { cellSize: 20, cellGap: 3, weekCount: 5 },
        firstWeekStart,
        cellDates: new Set(['2026-11-13']),
        rtl: false
    }
    const slotCenter = (column: number, row: number): { x: number; y: number } => ({
        x: column * 23 + 10,
        y: row * 23 + 10
    })

    test('an empty day of a heatmap that can fill days is a target, with its date', () => {
        expect(emptyDayTarget(true, false, grid, slotCenter(0, 0))).toEqual({
            date: new Date(2026, 9, 26),
            dateKey: '2026-10-26',
            slot: { column: 0, row: 0 }
        })
        expect(emptyDayTarget(true, false, grid, slotCenter(4, 6))?.dateKey).toBe('2026-11-29')
    })

    test('no fill-in: empty days stay inert', () => {
        expect(emptyDayTarget(false, false, grid, slotCenter(0, 0))).toBeNull()
    })

    test('empty values shown: every day is a cell, so no empty-day target', () => {
        expect(emptyDayTarget(true, true, grid, slotCenter(0, 0))).toBeNull()
    })

    test('a day that has a cell takes its events itself', () => {
        // Week 2 (third column), row 4: 2 * 7 + 4 = 18 days later = 2026-11-13
        expect(emptyDayTarget(true, false, grid, slotCenter(2, 4))).toBeNull()
    })

    test('a gap or a point outside the grid is no target', () => {
        expect(emptyDayTarget(true, false, grid, { x: 21, y: 1 })).toBeNull()
        expect(emptyDayTarget(true, false, grid, { x: 5 * 23, y: 1 })).toBeNull()
        expect(emptyDayTarget(true, false, grid, { x: 1, y: 7 * 23 })).toBeNull()
    })

    test('right to left: the rightmost column is the first week', () => {
        const rtl = { ...grid, rtl: true }
        const width = 5 * 23 - 3
        expect(emptyDayTarget(true, false, rtl, { x: width - 1, y: 1 })?.dateKey).toBe('2026-10-26')
        expect(emptyDayTarget(true, false, rtl, { x: 1, y: 6 * 23 + 1 })?.dateKey).toBe(
            '2026-11-29'
        )
    })

    test('counts calendar days across a daylight saving change', () => {
        // Europe moves the clock back on 2026-10-25, inside the first week
        const start = {
            ...grid,
            firstWeekStart: new Date(2026, 9, 19),
            cellDates: new Set<string>()
        }
        expect(emptyDayTarget(true, false, start, slotCenter(1, 0))?.date).toEqual(
            new Date(2026, 9, 26)
        )
    })
})

describe('heatmap scroll end (right-to-left aware)', () => {
    test('left to right: the end is the scroll width', () => {
        expect(scrollEndPosition(3643, false)).toBe(3643)
    })

    test('right to left: the end is the negative scroll width', () => {
        expect(scrollEndPosition(3643, true)).toBe(-3643)
    })

    test('left to right: distance from the end', () => {
        expect(distanceFromScrollEnd(3643, 276, 3367)).toBe(0)
        expect(distanceFromScrollEnd(3643, 276, 0)).toBe(3367)
    })

    test('right to left: scrollLeft falls from 0 towards the end', () => {
        expect(distanceFromScrollEnd(3643, 276, -3367)).toBe(0)
        expect(distanceFromScrollEnd(3643, 276, -3000)).toBe(367)
        expect(distanceFromScrollEnd(3643, 276, 0)).toBe(3367)
    })
})

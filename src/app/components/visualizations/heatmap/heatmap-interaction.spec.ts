import { describe, expect, test } from 'bun:test'
import { TimeGranularity } from '../../../types'
import {
    DUPLICATE_MENU_WINDOW_MS,
    LONG_PRESS_MOVE_CANCEL_PX,
    canFillDays,
    cellClickAction,
    cellMenuItems,
    isDuplicateMenu,
    dayAtGridPoint,
    emptyDayGainsData,
    gridSlotAtPoint,
    isOwnMenuTouch,
    markOwnMenuTouch,
    movedBeyondLongPress,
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

describe('dayAtGridPoint (issue #205)', () => {
    const geometry = { cellSize: 20, cellGap: 3, weekCount: 5 }
    const firstWeekStart = new Date(2026, 9, 26) // a Monday

    test('maps a point to the date of its slot', () => {
        expect(dayAtGridPoint(1, 1, geometry, firstWeekStart)).toEqual(new Date(2026, 9, 26))
        // Week 2 (third column), row 4: 2 * 7 + 4 = 18 days later
        expect(dayAtGridPoint(2 * 23 + 10, 4 * 23 + 10, geometry, firstWeekStart)).toEqual(
            new Date(2026, 10, 13)
        )
        // Last slot of the last week
        expect(dayAtGridPoint(4 * 23 + 19, 6 * 23 + 19, geometry, firstWeekStart)).toEqual(
            new Date(2026, 10, 29)
        )
    })

    test('crosses a daylight saving change on calendar days', () => {
        // Europe moves the clock back on 2026-10-25; the grid starts the day after,
        // and a week earlier too
        const start = new Date(2026, 9, 19)
        expect(dayAtGridPoint(23 + 1, 1, geometry, start)).toEqual(new Date(2026, 9, 26))
    })

    test('a gap or a point outside the grid is no date', () => {
        expect(dayAtGridPoint(21, 1, geometry, firstWeekStart)).toBeNull()
        expect(dayAtGridPoint(5 * 23, 1, geometry, firstWeekStart)).toBeNull()
    })
})

describe('own menu touches (issue #205)', () => {
    test('a touch the heatmap marked has its own menu; others do not', () => {
        const marked = new Event('touchstart')
        const other = new Event('touchstart')
        markOwnMenuTouch(marked)
        expect(isOwnMenuTouch(marked)).toBe(true)
        expect(isOwnMenuTouch(other)).toBe(false)
    })
})

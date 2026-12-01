import { describe, expect, test } from 'bun:test'
import { TimeGranularity } from '../../../types'
import {
    DUPLICATE_MENU_WINDOW_MS,
    FILLABLE_DAY_CLASS,
    FILLABLE_GRID_CLASS,
    LONG_PRESS_MOVE_CANCEL_PX,
    OWN_MENU_TARGET_SELECTOR,
    canFillDays,
    cellClickAction,
    cellMenuItems,
    isDuplicateMenu,
    movedBeyondLongPress,
    placeholderGainsData,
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

describe('placeholderGainsData (empty values hidden)', () => {
    test('a placeholder day that now has a value needs a full render', () => {
        expect(placeholderGainsData(['2026-11-30', '2026-12-01'], new Set(['2026-12-01']))).toBe(
            true
        )
    })

    test('values only on days already drawn as cells: in-place update is enough', () => {
        expect(placeholderGainsData(['2026-11-30'], new Set(['2026-12-01']))).toBe(false)
    })

    test('no placeholders: in-place update is enough', () => {
        expect(placeholderGainsData([], new Set(['2026-12-01']))).toBe(false)
    })
})

describe('OWN_MENU_TARGET_SELECTOR', () => {
    test('covers cells and fillable placeholders of a fillable grid only', () => {
        expect(OWN_MENU_TARGET_SELECTOR).toBe(
            `.${FILLABLE_GRID_CLASS} .lt-heatmap-cell, .${FILLABLE_GRID_CLASS} .${FILLABLE_DAY_CLASS}`
        )
    })
})

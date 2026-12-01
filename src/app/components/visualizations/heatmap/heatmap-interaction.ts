/**
 * Decisions behind heatmap day interaction (issue #201): fill in a day from its
 * heatmap, open its note, or show the day's menu. Pure, so they can be specced
 * without a DOM.
 */
import { TimeGranularity } from '../../../types'

/** An empty day (placeholder) that can be filled in from its heatmap */
export const FILLABLE_DAY_CLASS = 'lt-heatmap-placeholder--day'

/** A grid whose days have their own menu (fill in, open note) */
export const FILLABLE_GRID_CLASS = 'lt-heatmap-grid--fillable'

/**
 * Targets that open their own menu on a long press. The card's long-press
 * menu ignores touches that start on them, so two menus never open at once.
 */
export const OWN_MENU_TARGET_SELECTOR = [
    `.${FILLABLE_GRID_CLASS} .lt-heatmap-cell`,
    `.${FILLABLE_GRID_CLASS} .${FILLABLE_DAY_CLASS}`
].join(', ')

/** Hold time before a touch opens a menu, in milliseconds */
export const LONG_PRESS_MS = 500

/** A touch that moves farther than this (pixels) is a scroll, not a long press */
export const LONG_PRESS_MOVE_CANCEL_PX = 10

/**
 * After a long press opened a day's menu, a native `contextmenu` arriving
 * within this window (Android fires one for the same press) is a duplicate.
 */
export const DUPLICATE_MENU_WINDOW_MS = 1000

/** Tooltip subtitle of an empty day when it can be filled in (mouse) */
export const FILL_HINT = 'Click to fill in'

/**
 * Days can be filled in when the view wired a fill-in callback and each cell
 * is one day: a weekly or monthly cell has no single date to fill.
 */
export function canFillDays(hasFillCallback: boolean, granularity: TimeGranularity): boolean {
    return hasFillCallback && granularity === TimeGranularity.Daily
}

/** What a click (or Enter, or second tap) on a day does */
export type CellClickAction = 'open' | 'fill'

/**
 * A day with notes opens them; an empty day is filled in when possible;
 * anything else does nothing (null).
 */
export function cellClickAction(hasNotes: boolean, canFill: boolean): CellClickAction | null {
    if (hasNotes) return 'open'
    if (canFill) return 'fill'
    return null
}

/** Tooltip subtitle after a first tap: says what the second tap will do */
export function tapAgainHint(action: CellClickAction): string {
    return action === 'open' ? 'Tap again to open' : 'Tap again to fill in'
}

/** An entry of a day's menu */
export type CellMenuItem = 'fill' | 'open'

/**
 * The entries of a day's menu, in order. Empty when the heatmap cannot fill
 * days: then no menu is shown and the card's menu applies.
 */
export function cellMenuItems(canFill: boolean, hasNotes: boolean): CellMenuItem[] {
    if (!canFill) return []
    return hasNotes ? ['fill', 'open'] : ['fill']
}

/** Whether a native `contextmenu` duplicates a menu a long press just opened */
export function isDuplicateMenu(lastMenuAt: number | null, now: number): boolean {
    return (
        lastMenuAt !== null && now - lastMenuAt >= 0 && now - lastMenuAt < DUPLICATE_MENU_WINDOW_MS
    )
}

/** Whether a touch moved far enough from where it started to be a scroll */
export function movedBeyondLongPress(
    start: { x: number; y: number },
    current: { x: number; y: number }
): boolean {
    return (
        Math.abs(current.x - start.x) > LONG_PRESS_MOVE_CANCEL_PX ||
        Math.abs(current.y - start.y) > LONG_PRESS_MOVE_CANCEL_PX
    )
}

/**
 * Whether an in-place update must fall back to a full render: a day drawn as
 * an empty placeholder now has a value, and only a render turns a placeholder
 * into a cell.
 */
export function placeholderGainsData(
    placeholderDates: Iterable<string>,
    datesWithValue: ReadonlySet<string>
): boolean {
    for (const date of placeholderDates) {
        if (datesWithValue.has(date)) return true
    }
    return false
}

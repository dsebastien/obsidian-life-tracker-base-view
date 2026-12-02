/**
 * Decisions behind heatmap day interaction (issue #201): fill in a day from its
 * heatmap, open its note, or show the day's menu. Pure, so they can be specced
 * without a DOM.
 */
import { TimeGranularity } from '../../../types'
import { addDays, formatDateISO } from '../../../../utils'

/**
 * An empty day that can be filled in from its heatmap. A daily heatmap with
 * empty values hidden draws its empty days as a background pattern, with no
 * element per day (issue #205): it creates one element of this class at the
 * day under the pointer or the touch, and reuses it.
 */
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
 * Touches that start on a heatmap day with its own menu. An empty day without
 * an element (issue #205) has no target the card's selector can match, so the
 * heatmap marks the touch itself before it bubbles to the card.
 */
const ownMenuTouches = new WeakSet<Event>()

/** Mark a touch as handled by a day's own long-press menu */
export function markOwnMenuTouch(event: Event): void {
    ownMenuTouches.add(event)
}

/** Whether a heatmap day with its own menu took this touch */
export function isOwnMenuTouch(event: Event): boolean {
    return ownMenuTouches.has(event)
}

/**
 * Whether an in-place update must fall back to a full render (empty values
 * hidden): a day of the rendered grid that had no cell now has a value, and
 * only a render creates a cell. Dates are ISO (`yyyy-MM-dd`), so they compare
 * as strings; `range` is the first and last day of the grid, inclusive.
 */
export function emptyDayGainsData(
    cellDates: ReadonlySet<string>,
    datesWithValue: Iterable<string>,
    range: { first: string; last: string }
): boolean {
    for (const date of datesWithValue) {
        if (date < range.first || date > range.last) continue
        if (!cellDates.has(date)) return true
    }
    return false
}

/** Size of a daily heatmap grid: square cells, 7 rows, one column per week */
export interface DailyGridGeometry {
    cellSize: number
    cellGap: number
    weekCount: number
}

/** A slot of a daily heatmap grid: week column and day row, both from 0 */
export interface DailyGridSlot {
    column: number
    row: number
}

/** Width of a daily grid in pixels: its week columns and the gaps between them */
export function dailyGridWidth(geometry: DailyGridGeometry): number {
    const { cellSize, cellGap, weekCount } = geometry
    return weekCount > 0 ? weekCount * (cellSize + cellGap) - cellGap : 0
}

/** Index of the track under `offset` (px), or null in a gap or outside */
function trackAt(offset: number, cellSize: number, cellGap: number, count: number): number | null {
    if (offset < 0) return null
    const pitch = cellSize + cellGap
    const index = Math.floor(offset / pitch)
    if (index >= count || offset - index * pitch >= cellSize) return null
    return index
}

/**
 * The slot under a point of a daily heatmap grid, from the point's offset
 * (px) to the grid's top-left corner. Null in a gap or outside the grid. In a
 * right-to-left grid the first week is the rightmost column, so x is counted
 * from the right edge.
 */
export function gridSlotAtPoint(
    x: number,
    y: number,
    geometry: DailyGridGeometry,
    rtl = false
): DailyGridSlot | null {
    const { cellSize, cellGap, weekCount } = geometry
    const inlineOffset = rtl ? dailyGridWidth(geometry) - x : x
    const column = trackAt(inlineOffset, cellSize, cellGap, weekCount)
    const row = trackAt(y, cellSize, cellGap, 7)
    if (column === null || row === null) return null
    return { column, row }
}

/** What a daily grid with empty values hidden knows about its days */
export interface EmptyDayGrid {
    geometry: DailyGridGeometry
    /** First day of the first week column */
    firstWeekStart: Date
    /** Days drawn as cells (ISO), which take their events themselves */
    cellDates: ReadonlySet<string>
    /** Whether the grid runs right to left */
    rtl: boolean
}

/**
 * Whether a point of a daily grid is an empty day that can take hover, click
 * and the day menu, and which one. An empty day has no element (the grid
 * draws it, issue #205), so this decides from the position: only when the
 * heatmap can fill days and hides empty values (shown, every day is a cell),
 * inside the grid but not in a gap, and on a day without a cell. Otherwise
 * null: empty days stay inert (issue #201).
 */
export function emptyDayTarget(
    canFill: boolean,
    emptyValuesShown: boolean,
    grid: EmptyDayGrid,
    point: { x: number; y: number }
): { date: Date; dateKey: string; slot: DailyGridSlot } | null {
    if (!canFill || emptyValuesShown) return null
    const slot = gridSlotAtPoint(point.x, point.y, grid.geometry, grid.rtl)
    if (!slot) return null
    const date = addDays(grid.firstWeekStart, slot.column * 7 + slot.row)
    const dateKey = formatDateISO(date)
    if (grid.cellDates.has(dateKey)) return null
    return { date, dateKey, slot }
}

/**
 * `scrollLeft` that shows the end of a horizontally scrolled heatmap (its
 * freshest data). In a right-to-left container the scroll origin is the right
 * edge and positions towards the end are negative, so the end is the negative
 * scroll width: a positive value is clamped to the start there.
 */
export function scrollEndPosition(scrollWidth: number, rtl: boolean): number {
    return rtl ? -scrollWidth : scrollWidth
}

/**
 * How far a horizontally scrolled heatmap is from its end, in pixels, in
 * either text direction: `scrollLeft` grows from 0 in a left-to-right container
 * and falls from 0 in a right-to-left one.
 */
export function distanceFromScrollEnd(
    scrollWidth: number,
    clientWidth: number,
    scrollLeft: number
): number {
    return scrollWidth - clientWidth - Math.abs(scrollLeft)
}

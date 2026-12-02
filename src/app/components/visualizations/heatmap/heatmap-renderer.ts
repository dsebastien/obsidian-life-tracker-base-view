import {
    TimeGranularity,
    type HeatmapColorScheme,
    type HeatmapConfig,
    type HeatmapData,
    type HeatmapCell
} from '../../../types'
import { compareAsc, differenceInCalendarDays, format, getMonth, getYear } from 'date-fns'
import type { DailyGridSlot } from './heatmap-interaction'
import {
    addDays,
    formatDateISO,
    getMonthName,
    getWeeksBetween,
    getWeekStartDay,
    getColorLevelForValue,
    isDiscreteHeatmapScheme,
    resolveHeatmapCellColor,
    setCssProps
} from '../../../../utils'

/** Short weekday names indexed by date-fns day-of-week (0 = Sunday). */
const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/**
 * Build the GitHub-style day-label column for the daily heatmap, honoring the
 * configured week start. Every other row is labeled (rows 0/2/4), the rest are
 * blank — e.g. Mon/Wed/Fri for a Monday start, Sun/Tue/Thu for a Sunday start.
 */
function buildDayLabels(): string[] {
    const weekStart = getWeekStartDay()
    return Array.from({ length: 7 }, (_, offset) =>
        offset % 2 === 0 ? (SHORT_DAY_NAMES[(weekStart + offset) % 7] ?? '') : ''
    )
}

/**
 * Build a Map for O(1) cell lookup by date string
 */
function buildCellMap(cells: HeatmapCell[]): Map<string, HeatmapCell> {
    const map = new Map<string, HeatmapCell>()
    for (const cell of cells) {
        // Use ISO date string as key for consistent lookup
        const key = formatDateISO(cell.date)
        map.set(key, cell)
    }
    return map
}

/**
 * Minimum horizontal room (px) a month label needs before the next one may
 * start. Short month names render at text-xs (12px): 3-4 characters plus a
 * little breathing space (issue #157).
 */
export const MIN_MONTH_LABEL_SPACING_PX = 32

/**
 * Decide which week columns of the daily heatmap get a month label
 * (issue #157). A label goes on the first week of each month, but only when
 * enough horizontal space has elapsed since the previous label — labels
 * overflow into adjacent slots, so two month starts close together (small
 * cells, short months) otherwise render as "JulAug". Skipped labels are
 * dropped, not moved: a label anywhere but the month's first week would
 * mislabel the column under it.
 *
 * Returns the indices of the weeks that get a label.
 */
export function planMonthLabelWeeks(weeks: Date[], cellSize: number, cellGap: number): Set<number> {
    const labeledWeeks = new Set<number>()
    const slotWidth = cellSize + cellGap
    let currentMonth = -1
    let lastLabelIndex = -1

    for (let weekIndex = 0; weekIndex < weeks.length; weekIndex++) {
        const weekStart = weeks[weekIndex]
        if (!weekStart) continue

        const monthNum = getMonth(weekStart)
        if (monthNum === currentMonth) continue
        currentMonth = monthNum

        const hasRoom =
            lastLabelIndex < 0 ||
            (weekIndex - lastLabelIndex) * slotWidth >= MIN_MONTH_LABEL_SPACING_PX
        if (!hasRoom) continue

        labeledWeeks.add(weekIndex)
        lastLabelIndex = weekIndex
    }

    return labeledWeeks
}

/**
 * Render the heatmap grid based on granularity
 */
export function renderHeatmapGrid(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    switch (config.granularity) {
        case TimeGranularity.Daily:
            return renderDailyHeatmap(container, data, config)

        case TimeGranularity.Weekly:
            return renderWeeklyHeatmap(container, data, config)

        case TimeGranularity.Monthly:
            return renderMonthlyHeatmap(container, data, config)

        case TimeGranularity.Quarterly:
            return renderQuarterlyHeatmap(container, data, config)

        case TimeGranularity.Yearly:
            return renderYearlyHeatmap(container, data, config)

        default:
            return renderDailyHeatmap(container, data, config)
    }
}

/**
 * Check if a cell has actual data (not just an entry without value)
 */
function cellHasData(cell: HeatmapCell | undefined): boolean {
    return cell !== undefined && cell.value !== null
}

/**
 * Color a single heatmap cell according to the configured scheme (issue #82).
 *
 * Gradient schemes bucket the value into a level class styled from the CSS
 * variables set on the container. Discrete schemes map the value directly to a
 * color, which cannot be pre-declared as a class, so the cell carries an inline
 * background instead. Shared by every granularity and by the in-place update
 * path so the two never drift apart.
 */
export function applyCellColor(
    cellEl: HTMLElement,
    value: number | null,
    scheme: HeatmapColorScheme,
    minValue: number,
    maxValue: number
): void {
    if (isDiscreteHeatmapScheme(scheme)) {
        setCssProps(cellEl, {
            backgroundColor: resolveHeatmapCellColor(value, scheme, minValue, maxValue)
        })
        return
    }

    const level = getColorLevelForValue(value, minValue, maxValue)
    cellEl.classList.add(`lt-heatmap-cell--level-${level}`)
}

/**
 * Week columns of a daily heatmap: whole weeks from the configured week start,
 * covering `minDate` to `maxDate`.
 */
export function dailyGridLayout(
    minDate: Date,
    maxDate: Date
): { weeks: Date[]; firstWeekStart: Date; weekCount: number } {
    const weeks = getWeeksBetween(minDate, maxDate)
    return { weeks, firstWeekStart: weeks[0] ?? minDate, weekCount: weeks.length }
}

/**
 * Slot of a date in a daily heatmap grid: its week column and the row of its
 * weekday, counted from the first day of the first column. Calendar days, so
 * a daylight saving change does not shift it.
 */
export function dailyGridSlot(date: Date, firstWeekStart: Date): DailyGridSlot {
    const offset = differenceInCalendarDays(date, firstWeekStart)
    return { column: Math.floor(offset / 7), row: ((offset % 7) + 7) % 7 }
}

/**
 * Corner radius of a heatmap cell (`rounded-sm`, `--radius-sm`) in pixels, at
 * the default theme. The view reads the actual radius from a rendered cell
 * and redraws the empty days with it when a theme changes it.
 */
export const DEFAULT_CELL_RADIUS_PX = 4

/** A CSS `url()` of an SVG document */
function svgUrl(svg: string): string {
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/**
 * Set the mask tiles that draw the empty days of a daily grid (issue #205):
 * one slot (cell plus gap) with a rounded square the size of a cell, with the
 * cells' corner radius. The fill tile paints the empty color, the outline
 * tile the dashed 1px border of high-contrast mode (its stroke runs half a
 * pixel inside the edge, so its radius is half a pixel smaller). The colors
 * come from the CSS, so theme changes apply.
 */
export function setEmptyDayTiles(
    gridEl: HTMLElement,
    cellSize: number,
    cellGap: number,
    radius: number
): void {
    const slot = cellSize + cellGap
    const open = `<svg xmlns='http://www.w3.org/2000/svg' width='${slot}' height='${slot}'>`
    const inner = Math.max(cellSize - 1, 0)
    const innerRadius = Math.max(radius - 0.5, 0)
    setCssProps(gridEl, {
        '--lt-heatmap-empty-tile': svgUrl(
            `${open}<rect width='${cellSize}' height='${cellSize}' rx='${radius}'/></svg>`
        ),
        '--lt-heatmap-empty-outline': svgUrl(
            `${open}<rect x='0.5' y='0.5' width='${inner}' height='${inner}' rx='${innerRadius}'` +
                ` fill='none' stroke='black' stroke-width='1' stroke-dasharray='3 2'/></svg>`
        )
    })
}

/** Geometry of a daily grid, read by the CSS of the grid and its month labels */
function setDailyGridGeometry(el: HTMLElement, config: HeatmapConfig, weekCount: number): void {
    setCssProps(el, {
        '--lt-heatmap-cell-size': config.cellSize,
        '--lt-heatmap-cell-gap': config.cellGap,
        '--lt-heatmap-weeks': String(weekCount)
    })
}

/** A day cell of a daily heatmap: color and data attributes */
function createDayCell(
    gridEl: HTMLElement,
    dateKey: string,
    cell: HeatmapCell | undefined,
    config: HeatmapConfig,
    data: HeatmapData
): HTMLElement {
    const cellEl = gridEl.createDiv({ cls: 'lt-heatmap-cell' })

    applyCellColor(cellEl, cell?.value ?? null, config.colorScheme, data.minValue, data.maxValue)

    cellEl.dataset['date'] = dateKey
    if (cell) {
        if (cell.value !== null) {
            cellEl.dataset['value'] = String(cell.value)
        }
        cellEl.dataset['count'] = String(cell.count)
        if (cell.count > 0) {
            cellEl.classList.add('lt-heatmap-cell--has-data')
        }
    }
    return cellEl
}

/**
 * Render daily heatmap (GitHub-style: 7 rows × N weeks).
 *
 * One flat CSS grid: 7 rows, one column per week, sizes set once on the grid
 * (issue #205). With empty values shown, every day is a cell, in date order
 * (the keyboard moves through the DOM order). With empty values hidden, only
 * days with a value get an element, placed at their slot; the grid draws the
 * empty days itself, so the element count follows the valued days, not the
 * length of the range.
 */
function renderDailyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper' })

    // Day labels column
    if (config.showDayLabels) {
        const dayLabels = wrapper.createDiv({ cls: 'lt-heatmap-days' })
        // Set gap dynamically to match the grid cell gap
        setCssProps(dayLabels, { gap: config.cellGap })
        const dayNames = buildDayLabels()
        for (const name of dayNames) {
            const labelEl = dayLabels.createDiv({ cls: 'lt-heatmap-day-label' })
            setCssProps(labelEl, { height: config.cellSize, lineHeight: `${config.cellSize}px` })
            labelEl.textContent = name
        }
    }

    const { weeks, firstWeekStart, weekCount } = dailyGridLayout(data.minDate, data.maxDate)

    const gridEl = wrapper.createDiv({ cls: 'lt-heatmap-grid lt-heatmap-grid--daily' })
    setDailyGridGeometry(gridEl, config, weekCount)

    if (config.showEmptyValues) {
        // Every day is a cell. The grid flows column by column, so creating
        // them in date order places them and keeps DOM order = date order
        const cellMap = buildCellMap(data.cells)
        for (let day = 0; day < weekCount * 7; day++) {
            const dateKey = formatDateISO(addDays(firstWeekStart, day))
            createDayCell(gridEl, dateKey, cellMap.get(dateKey), config, data)
        }
    } else {
        // Only days with a value get an element; the grid's background draws
        // the empty days (see .lt-heatmap-grid--empty-days)
        gridEl.addClass('lt-heatmap-grid--empty-days')
        setEmptyDayTiles(gridEl, config.cellSize, config.cellGap, DEFAULT_CELL_RADIUS_PX)

        // One cell per date (the last one wins, as in a lookup map), in date
        // order so the keyboard still moves through the days in order
        const valued = [...buildCellMap(data.cells).entries()]
            .filter(([, cell]) => cellHasData(cell))
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        for (const [dateKey, cell] of valued) {
            const { column, row } = dailyGridSlot(cell.date, firstWeekStart)
            if (column < 0 || column >= weekCount) continue
            const cellEl = createDayCell(gridEl, dateKey, cell, config, data)
            setCssProps(cellEl, { gridColumn: String(column + 1), gridRow: String(row + 1) })
        }
    }

    // Add month labels above grid
    if (config.showMonthLabels) {
        const monthRow = container.createDiv({ cls: 'lt-heatmap-months' })

        // Add spacer for day labels column with matching width
        if (config.showDayLabels) {
            const dayLabelsSpacer = monthRow.createDiv({ cls: 'lt-heatmap-month-spacer' })
            // Match the day labels column width (approx 24px for "Mon" + padding)
            dayLabelsSpacer.addClass('lt-flex-shrink-0')
            setCssProps(dayLabelsSpacer, { width: 28 })
        }

        // As wide as the grid, with one label per labeled week, placed over
        // its week column from the inline start, so it follows the grid in a
        // right-to-left layout. A label only lands on the first week of a
        // month, and only when it won't collide with the previous label
        // (issue #157)
        const monthLabelsContainer = monthRow.createDiv({
            cls: 'lt-heatmap-month-labels lt-heatmap-month-labels--daily'
        })
        setDailyGridGeometry(monthLabelsContainer, config, weekCount)

        const slotWidth = config.cellSize + config.cellGap
        for (const weekIndex of planMonthLabelWeeks(weeks, config.cellSize, config.cellGap)) {
            const weekStart = weeks[weekIndex]
            if (!weekStart) continue
            const label = monthLabelsContainer.createDiv({
                cls: 'lt-heatmap-month-label',
                text: getMonthName(weekStart)
            })
            setCssProps(label, { insetInlineStart: weekIndex * slotWidth })
        }

        // Insert month row before wrapper
        container.insertBefore(monthRow, wrapper)
    }

    return gridEl
}

/**
 * Render weekly heatmap (single row of weeks)
 */
function renderWeeklyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper lt-heatmap-wrapper--weekly' })
    const gridEl = wrapper.createDiv({ cls: 'lt-heatmap-grid lt-heatmap-grid--weekly' })
    setCssProps(gridEl, { gap: config.cellGap })

    // Sort cells by date
    const sortedCells = [...data.cells].sort((a, b) => compareAsc(a.date, b.date))

    for (const cell of sortedCells) {
        const cellEl = gridEl.createDiv({ cls: 'lt-heatmap-cell' })
        setCssProps(cellEl, { width: config.cellSize * 2, height: config.cellSize })

        applyCellColor(cellEl, cell.value, config.colorScheme, data.minValue, data.maxValue)

        cellEl.dataset['date'] = formatDateISO(cell.date)
        if (cell.value !== null) {
            cellEl.dataset['value'] = String(cell.value)
        }
        cellEl.dataset['count'] = String(cell.count)

        if (cell.count > 0) {
            cellEl.classList.add('lt-heatmap-cell--has-data')
        }
    }

    return gridEl
}

/**
 * Render monthly heatmap (12 columns × rows for weeks)
 */
function renderMonthlyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper lt-heatmap-wrapper--monthly' })

    // Group cells by year-month
    const byMonth = new Map<string, HeatmapCell>()
    for (const cell of data.cells) {
        const key = format(cell.date, 'yyyy-MM')
        byMonth.set(key, cell)
    }

    const gridEl = wrapper.createDiv({
        cls: 'lt-heatmap-grid lt-heatmap-grid--monthly'
    })
    setCssProps(gridEl, { gap: config.cellGap })

    // Month labels
    if (config.showMonthLabels) {
        const months = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
        for (const month of months) {
            gridEl.createDiv({ cls: 'lt-heatmap-month-label', text: month })
        }
    }

    // Get year range
    const startYear = getYear(data.minDate)
    const endYear = getYear(data.maxDate)

    for (let year = startYear; year <= endYear; year++) {
        for (let month = 0; month < 12; month++) {
            const key = `${year}-${String(month + 1).padStart(2, '0')}`
            const cell = byMonth.get(key)

            // When showEmptyValues is false, skip cells without actual data
            if (!config.showEmptyValues && !cellHasData(cell)) {
                // Create placeholder for grid layout but make it invisible/non-interactive
                const placeholderEl = gridEl.createDiv({ cls: 'lt-heatmap-placeholder' })
                setCssProps(placeholderEl, {
                    width: config.cellSize * 1.5,
                    height: config.cellSize
                })
                continue
            }

            const cellEl = gridEl.createDiv({ cls: 'lt-heatmap-cell' })
            setCssProps(cellEl, { width: config.cellSize * 1.5, height: config.cellSize })

            applyCellColor(
                cellEl,
                cell?.value ?? null,
                config.colorScheme,
                data.minValue,
                data.maxValue
            )

            const date = new Date(year, month, 1)
            cellEl.dataset['date'] = formatDateISO(date)

            if (cell) {
                if (cell.value !== null) {
                    cellEl.dataset['value'] = String(cell.value)
                }
                cellEl.dataset['count'] = String(cell.count)
                if (cell.count > 0) {
                    cellEl.classList.add('lt-heatmap-cell--has-data')
                }
            }
        }
    }

    return gridEl
}

/**
 * Render quarterly heatmap (4 columns × rows for years)
 */
function renderQuarterlyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper lt-heatmap-wrapper--quarterly' })
    const gridEl = wrapper.createDiv({
        cls: 'lt-heatmap-grid lt-heatmap-grid--quarterly'
    })
    setCssProps(gridEl, { gap: config.cellGap })

    // Quarter labels
    if (config.showMonthLabels) {
        for (const q of ['Q1', 'Q2', 'Q3', 'Q4']) {
            gridEl.createDiv({ cls: 'lt-heatmap-month-label', text: q })
        }
    }

    // Sort cells and render
    const sortedCells = [...data.cells].sort((a, b) => compareAsc(a.date, b.date))

    for (const cell of sortedCells) {
        const cellEl = gridEl.createDiv({ cls: 'lt-heatmap-cell' })
        setCssProps(cellEl, { width: config.cellSize * 2, height: config.cellSize })

        applyCellColor(cellEl, cell.value, config.colorScheme, data.minValue, data.maxValue)

        cellEl.dataset['date'] = formatDateISO(cell.date)
        if (cell.value !== null) {
            cellEl.dataset['value'] = String(cell.value)
        }
        cellEl.dataset['count'] = String(cell.count)

        if (cell.count > 0) {
            cellEl.classList.add('lt-heatmap-cell--has-data')
        }
    }

    return gridEl
}

/**
 * Render yearly heatmap (single row of years)
 */
function renderYearlyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper lt-heatmap-wrapper--yearly' })
    const gridEl = wrapper.createDiv({ cls: 'lt-heatmap-grid lt-heatmap-grid--yearly' })
    setCssProps(gridEl, { gap: config.cellGap })

    // Sort cells and render
    const sortedCells = [...data.cells].sort((a, b) => compareAsc(a.date, b.date))

    for (const cell of sortedCells) {
        const cellEl = gridEl.createDiv({ cls: 'lt-heatmap-cell' })
        setCssProps(cellEl, { width: config.cellSize * 3, height: config.cellSize })

        applyCellColor(cellEl, cell.value, config.colorScheme, data.minValue, data.maxValue)

        cellEl.dataset['date'] = formatDateISO(cell.date)
        if (cell.value !== null) {
            cellEl.dataset['value'] = String(cell.value)
        }
        cellEl.dataset['count'] = String(cell.count)

        if (cell.count > 0) {
            cellEl.classList.add('lt-heatmap-cell--has-data')
        }

        // Add year label
        cellEl.textContent = format(cell.date, 'yyyy')
    }

    return gridEl
}

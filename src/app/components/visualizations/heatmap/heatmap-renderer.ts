import {
    TimeGranularity,
    type HeatmapColorScheme,
    type HeatmapConfig,
    type HeatmapData,
    type HeatmapCell
} from '../../../types'
import { compareAsc, format, getMonth, getYear } from 'date-fns'
import { FILLABLE_DAY_CLASS } from './heatmap-interaction'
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
    config: HeatmapConfig,
    /** Daily only: empty days can be filled in, so their placeholders take clicks */
    fillableDays = false
): HTMLElement {
    switch (config.granularity) {
        case TimeGranularity.Daily:
            return renderDailyHeatmap(container, data, config, fillableDays)

        case TimeGranularity.Weekly:
            return renderWeeklyHeatmap(container, data, config)

        case TimeGranularity.Monthly:
            return renderMonthlyHeatmap(container, data, config)

        case TimeGranularity.Quarterly:
            return renderQuarterlyHeatmap(container, data, config)

        case TimeGranularity.Yearly:
            return renderYearlyHeatmap(container, data, config)

        default:
            return renderDailyHeatmap(container, data, config, fillableDays)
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
 * Render daily heatmap (GitHub-style: 7 rows × N weeks)
 */
function renderDailyHeatmap(
    container: HTMLElement,
    data: HeatmapData,
    config: HeatmapConfig,
    fillableDays: boolean
): HTMLElement {
    const wrapper = container.createDiv({ cls: 'lt-heatmap-wrapper' })

    // Build cell lookup map for O(1) access (instead of O(n) per cell)
    const cellMap = buildCellMap(data.cells)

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

    // Grid container
    const gridEl = wrapper.createDiv({ cls: 'lt-heatmap-grid' })
    setCssProps(gridEl, { gap: config.cellGap })

    // Get weeks to render
    const weeks = getWeeksBetween(data.minDate, data.maxDate)

    // Render each week as a column
    weeks.forEach((weekStart, _weekIndex) => {
        const weekCol = gridEl.createDiv({ cls: 'lt-heatmap-week' })
        setCssProps(weekCol, { gap: config.cellGap })

        // Render 7 days starting from the configured week start
        for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
            const date = addDays(weekStart, dayOffset)
            const dateKey = formatDateISO(date)
            const cell = cellMap.get(dateKey)

            // When showEmptyValues is false, skip cells without actual data
            if (!config.showEmptyValues && !cellHasData(cell)) {
                // Create placeholder for grid layout. It carries its date so an
                // update can tell when the day gains a value. It only takes
                // clicks (fill in) when the heatmap can fill days: otherwise it
                // stays inert, with no pointer cursor.
                const placeholderEl = weekCol.createDiv({
                    cls: fillableDays
                        ? `lt-heatmap-placeholder ${FILLABLE_DAY_CLASS}`
                        : 'lt-heatmap-placeholder'
                })
                setCssProps(placeholderEl, { width: config.cellSize, height: config.cellSize })
                placeholderEl.dataset['date'] = dateKey
                continue
            }

            const cellEl = weekCol.createDiv({ cls: 'lt-heatmap-cell' })
            setCssProps(cellEl, { width: config.cellSize, height: config.cellSize })

            applyCellColor(
                cellEl,
                cell?.value ?? null,
                config.colorScheme,
                data.minValue,
                data.maxValue
            )

            // Store data attributes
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
        }
    })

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

        // Create a flex container for month label slots that matches the grid structure
        const monthLabelsContainer = monthRow.createDiv({ cls: 'lt-heatmap-month-labels lt-flex' })
        setCssProps(monthLabelsContainer, { gap: config.cellGap })

        // Create a slot for each week - a label only lands on the first week
        // of a month, and only when it won't collide with the previous label
        // (issue #157)
        const labeledWeeks = planMonthLabelWeeks(weeks, config.cellSize, config.cellGap)
        for (let weekIndex = 0; weekIndex < weeks.length; weekIndex++) {
            const weekStart = weeks[weekIndex]
            if (!weekStart) continue

            const slot = monthLabelsContainer.createDiv({
                cls: 'lt-heatmap-month-slot lt-flex-shrink-0'
            })
            setCssProps(slot, { width: config.cellSize })

            if (labeledWeeks.has(weekIndex)) {
                slot.textContent = getMonthName(weekStart)
                slot.classList.add('lt-heatmap-month-label')
            }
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

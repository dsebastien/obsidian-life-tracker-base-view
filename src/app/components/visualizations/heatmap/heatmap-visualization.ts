import type { App, BasesPropertyId } from 'obsidian'
import { Menu, Notice } from 'obsidian'
import { BaseVisualization } from '../base-visualization'
import { GRANULARITY_UNIT, TimeGranularity } from '../../../types'
import type {
    ExportTable,
    HeatmapConfig,
    HeatmapData,
    VisualizationDataPoint,
    VisualizationDateRange
} from '../../../types'
import { sharedAggregationService } from '../../../services/data-aggregation.service'
import { formatLegendLabel } from './heatmap-legend.utils'
import { Tooltip, formatHeatmapTooltip } from '../../ui/tooltip'
import {
    DEFAULT_CELL_RADIUS_PX,
    applyCellColor,
    dailyGridLayout,
    renderHeatmapGrid,
    setEmptyDayTiles
} from './heatmap-renderer'
import { TouchNavigationGate } from '../touch-navigation'
import {
    FILLABLE_DAY_CLASS,
    FILLABLE_GRID_CLASS,
    FILL_HINT,
    LONG_PRESS_MS,
    type EmptyDayGrid,
    canFillDays,
    distanceFromScrollEnd,
    scrollEndPosition,
    cellClickAction,
    cellMenuItems,
    dailyGridWidth,
    emptyDayGainsData,
    emptyDayTarget,
    isDuplicateMenu,
    markOwnMenuTouch,
    movedBeyondLongPress,
    tapAgainHint
} from './heatmap-interaction'
import { parseISO, isSameDay, isSameYear, format as formatDate } from 'date-fns'
import {
    computeRecord,
    formatRecordValue,
    isRecordImprovement,
    shouldAnnounceRecord
} from '../../../services/record.utils'
import { isBooleanSeries } from '../../../services/completion.utils'
import {
    log,
    CSS_SELECTOR,
    addDays,
    applyHeatmapColorScheme,
    formatDateISO,
    getEventElement,
    isDiscreteHeatmapScheme,
    isSameWeek,
    formatValue,
    setCssProps
} from '../../../../utils'

/** Whether both hold a cell for the same periods (cells are in date order) */
function hasSamePeriods(a: HeatmapData, b: HeatmapData): boolean {
    return (
        a.cells.length === b.cells.length &&
        a.cells.every((cell, i) => cell.date.getTime() === b.cells[i]?.date.getTime())
    )
}

/**
 * GitHub-contribution-style heatmap visualization
 */
export class HeatmapVisualization extends BaseVisualization {
    private heatmapConfig: HeatmapConfig
    private tooltip: Tooltip | null = null
    /**
     * Value of the personal record currently displayed (issue #56), so a data
     * update that strictly beats it can be celebrated. Null until a record has
     * been rendered — the first render only records, it never announces.
     */
    private lastRecordValue: number | null = null
    private gridEl: HTMLElement | null = null
    private scrollEl: HTMLElement | null = null
    private streaksEl: HTMLElement | null = null
    /** The legend of a discrete color scheme, null for any other */
    private discreteLegendEl: HTMLElement | null = null
    private heatmapData: HeatmapData | null = null
    /** Days holding a value the value mapping does not list (issue #193) */
    private unmappedDates = new Set<string>()
    private pendingScrollFrame: number | null = null
    /** Detach the delegated grid listeners (issue #104) */
    private detachListeners: (() => void) | null = null
    /** Detach the scroll-position tracker used by `handleResize` */
    private detachScrollTracking: (() => void) | null = null
    /** Whether the user is looking at the end (freshest data) of the heatmap */
    private wasScrolledToEnd = true
    /**
     * Tap-to-inspect gate: on touch screens the first tap on a cell shows its
     * tooltip and only a second tap opens the note (issue #154)
     */
    private readonly touchNavigation = new TouchNavigationGate()
    /**
     * Opens quick add for a day. Set by the view; without it an empty day
     * stays inert and the cell menu is not offered.
     */
    private onFillDay: ((date: Date) => void) | null = null
    /**
     * When a long press last opened a day's menu: Android then also fires
     * `contextmenu` for the same press, which must not open a second menu
     */
    private cellMenuOpenedByTouchAt: number | null = null
    /**
     * Period the view covers, independent of which dates carry a value. Keeps
     * the grid spanning the whole selected range for optional properties
     * (issue #153).
     */
    private viewDateRange: VisualizationDateRange | null = null
    /**
     * Daily heatmap with empty values hidden (issue #205): the grid draws the
     * empty days, so it keeps what it needs to find them: its geometry, text
     * direction, the days drawn as cells at the last full render, and `range`,
     * the first and last day of the grid (ISO). Null otherwise.
     */
    private emptyDays: (EmptyDayGrid & { range: { first: string; last: string } }) | null = null
    /**
     * The one element that stands for the empty day under the pointer or the
     * touch, when the heatmap can fill days (issue #205). Created on demand,
     * moved from day to day.
     */
    private emptyDayEl: HTMLElement | null = null

    override setViewDateRange(range: VisualizationDateRange | null): void {
        this.viewDateRange = range
    }

    constructor(
        containerEl: HTMLElement,
        app: App,
        propertyId: BasesPropertyId,
        displayName: string,
        config: HeatmapConfig
    ) {
        super(containerEl, app, propertyId, displayName, config)
        this.heatmapConfig = config
    }

    /**
     * Render the heatmap with data
     */
    override render(data: VisualizationDataPoint[]): void {
        this.renderAll(data, false)
    }

    /**
     * Full render. `mayAnnounceRecord` is true when the render stands in for a
     * data update (see `renderKeepingScroll`), so a new record is still
     * celebrated; a first render never announces.
     */
    private renderAll(data: VisualizationDataPoint[], mayAnnounceRecord: boolean): void {
        log(`Rendering heatmap for ${this.displayName}`, 'debug')

        log('Heatmap data', 'debug', data)

        // Aggregate data (use shared service)
        // Data is already pre-filtered based on showEmptyValues
        this.heatmapData = sharedAggregationService.aggregateForHeatmap(
            data,
            this.propertyId,
            this.displayName,
            this.heatmapConfig.granularity,
            this.heatmapConfig.aggregationMethod,
            this.viewDateRange
        )
        this.unmappedDates = this.findUnmappedDates(this.heatmapData)

        // Apply scale override if configured
        if (this.heatmapConfig.scale) {
            if (this.heatmapConfig.scale.min !== null) {
                this.heatmapData.minValue = this.heatmapConfig.scale.min
            }
            if (this.heatmapConfig.scale.max !== null) {
                this.heatmapData.maxValue = this.heatmapConfig.scale.max
            }
        }

        if (this.heatmapData.cells.length === 0) {
            // The empty state replaces the whole card content, so drop the
            // references and listeners of the grid it removes — otherwise a
            // later update() would patch a detached grid and the card would
            // stay stuck on the empty state
            this.releaseRenderedGrid()
            this.showEmptyState(`No data with dates found for "${this.displayName}"`)
            return
        }

        // Clear container
        this.containerEl.empty()
        this.releaseRenderedGrid()

        // Create section header
        this.createSectionHeader(this.displayName)

        // Create heatmap container
        const heatmapEl = this.containerEl.createDiv({ cls: 'lt-heatmap' })

        // Apply color scheme CSS variables
        this.applyColorScheme(heatmapEl)

        // Create tooltip
        this.tooltip = new Tooltip(heatmapEl)

        // Only the grid scrolls horizontally. Rows outside the scroll
        // element (like the legend) stay visible regardless of the scroll
        // position — the auto scroll-to-end below was pushing them out of
        // view to the left.
        const scrollEl = heatmapEl.createDiv({ cls: 'lt-heatmap-scroll' })
        this.scrollEl = scrollEl
        // Fresh render starts pinned to the end (see scrollToEnd below)
        this.wasScrolledToEnd = true
        this.trackScrollPosition(scrollEl)

        // Render the grid
        const fillable = this.canFillDays()
        this.gridEl = renderHeatmapGrid(scrollEl, this.heatmapData, this.heatmapConfig)
        this.emptyDays = this.describeEmptyDays(this.gridEl, this.heatmapData)
        // Marks days that have their own menu, so the card's long press skips them
        this.gridEl.toggleClass(FILLABLE_GRID_CLASS, fillable)

        // Make cells reachable, then wire one delegated listener set
        this.applyCellAccessibility()
        this.attachGridListeners()

        // Create legend (outside the scroll element so it is always visible)
        this.createLegend(heatmapEl)

        // Create streak stats row (issue #100), also outside the scroll
        // element so it stays visible at any scroll position
        this.streaksEl = heatmapEl.createDiv({ cls: 'lt-heatmap-streaks' })
        this.renderStreakStats()

        // Personal record chip (issue #56) — first render never announces
        this.renderRecordInfo(data, mayAnnounceRecord)

        // Scroll horizontally to the end so the freshest data is visible.
        // Defer to next frame so the browser has computed layout/scrollWidth.
        this.scrollToEnd(scrollEl)
    }

    /**
     * Drop everything tied to a grid that is about to be (or has just been)
     * removed from the DOM: listeners, scroll tracking, tooltip and element
     * references. Safe to call repeatedly.
     */
    private releaseRenderedGrid(): void {
        this.detachListeners?.()
        this.detachScrollTracking?.()
        this.tooltip?.destroy()
        this.tooltip = null
        this.gridEl = null
        this.scrollEl = null
        this.streaksEl = null
        this.emptyDays = null
        this.emptyDayEl = null
    }

    /**
     * What a daily grid with empty values hidden needs to find its empty
     * days (see `emptyDays`); null for any other grid. Reads the computed
     * style once per render, not per event: the text direction (a
     * right-to-left grid mirrors its columns) and the cells' corner radius,
     * which the empty days must match when a theme changes `--radius-sm`.
     */
    private describeEmptyDays(
        gridEl: HTMLElement,
        data: HeatmapData
    ): HeatmapVisualization['emptyDays'] {
        if (this.heatmapConfig.granularity !== TimeGranularity.Daily) return null
        if (this.heatmapConfig.showEmptyValues) return null

        const { cellSize, cellGap } = this.heatmapConfig
        const { firstWeekStart, weekCount } = dailyGridLayout(data.minDate, data.maxDate)
        const cellDates = new Set(
            data.cells.filter((cell) => cell.value !== null).map((cell) => formatDateISO(cell.date))
        )
        const range = {
            first: formatDateISO(firstWeekStart),
            last: formatDateISO(addDays(firstWeekStart, weekCount * 7 - 1))
        }

        // The grid's own window: the view can sit in a popout window
        const view = gridEl.win
        const rtl = view.getComputedStyle(gridEl).direction === 'rtl'
        const cell = gridEl.querySelector<HTMLElement>(CSS_SELECTOR.HEATMAP_CELL)
        const radius = cell ? parseFloat(view.getComputedStyle(cell).borderTopLeftRadius) : NaN
        if (Number.isFinite(radius) && radius !== DEFAULT_CELL_RADIUS_PX) {
            setEmptyDayTiles(gridEl, cellSize, cellGap, radius)
        }

        return {
            geometry: { cellSize, cellGap, weekCount },
            firstWeekStart,
            cellDates,
            rtl,
            range
        }
    }

    /**
     * Scroll the heatmap container horizontally to its end so the most recent
     * data is in view when the visualization first appears.
     */
    private scrollToEnd(scrollEl: HTMLElement): void {
        if (this.pendingScrollFrame !== null) {
            window.cancelAnimationFrame(this.pendingScrollFrame)
        }
        this.pendingScrollFrame = window.requestAnimationFrame(() => {
            this.pendingScrollFrame = null
            // The element's own window: the view can sit in a popout window
            const rtl = scrollEl.win.getComputedStyle(scrollEl).direction === 'rtl'
            scrollEl.scrollLeft = scrollEndPosition(scrollEl.scrollWidth, rtl)
        })
    }

    /**
     * Update the heatmap with new data using in-place cell updates when possible
     */
    override update(data: VisualizationDataPoint[]): void {
        // If no grid exists, do a full render
        if (!this.gridEl || !this.heatmapData) {
            this.render(data)
            return
        }

        // Re-aggregate data (data is already pre-filtered based on showEmptyValues)
        const newData = sharedAggregationService.aggregateForHeatmap(
            data,
            this.propertyId,
            this.displayName,
            this.heatmapConfig.granularity,
            this.heatmapConfig.aggregationMethod,
            this.viewDateRange
        )

        // Apply scale override if configured
        if (this.heatmapConfig.scale) {
            if (this.heatmapConfig.scale.min !== null) {
                newData.minValue = this.heatmapConfig.scale.min
            }
            if (this.heatmapConfig.scale.max !== null) {
                newData.maxValue = this.heatmapConfig.scale.max
            }
        }

        // Losing every value must fall back to the empty state: empty data
        // reports today as its min/max, which can pass canUpdateInPlace() and
        // leave a grid of blank cells behind
        if (newData.cells.length === 0) {
            this.render(data)
            return
        }

        // Other periods to draw (e.g. a note in a new week): a full render.
        // It stands in for the update, so the scroll position stays and a new
        // record is still announced
        if (!this.canUpdateInPlace(newData)) {
            this.renderKeepingScroll(data)
            return
        }

        // An empty day (empty values hidden) that now has a value needs a
        // real cell, which only a render creates: e.g. a day just filled in
        // from this heatmap
        if (this.emptyDayGainsData(newData)) {
            this.renderKeepingScroll(data)
            return
        }

        // Update cells in place
        this.updateCellsInPlace(newData)

        // Update stored data
        this.heatmapData = newData
        this.unmappedDates = this.findUnmappedDates(newData)

        // Cell values changed, so their accessible labels did too
        this.applyCellAccessibility()

        // The color of 0 can stand for other values than before
        this.fillDiscreteLegend()

        // Refresh streak stats (cells changed, so streaks may have too)
        this.renderStreakStats()

        // A data update can set a new personal record (issue #56)
        this.renderRecordInfo(data, true)
    }

    /**
     * Check if we can update cells in place without re-rendering the entire grid
     * Returns false if date range changed (which would require structural changes)
     */
    private canUpdateInPlace(newData: HeatmapData): boolean {
        if (!this.heatmapData) return false

        // For daily granularity, check if the week range is the same
        // For weekly granularity, check if the weeks with a note are the same
        // For monthly/quarterly/yearly, check if the year range is the same
        const oldMin = this.heatmapData.minDate
        const oldMax = this.heatmapData.maxDate
        const newMin = newData.minDate
        const newMax = newData.maxDate

        switch (this.heatmapConfig.granularity) {
            case TimeGranularity.Daily:
                // Check if min/max stay within the same rendered week columns
                return isSameWeek(oldMin, newMin) && isSameWeek(oldMax, newMax)
            case TimeGranularity.Weekly:
                // Only weeks with a note have a cell, so the range says nothing:
                // a week can gain its first value inside it
                return hasSamePeriods(this.heatmapData, newData)
            case TimeGranularity.Monthly:
            case TimeGranularity.Quarterly:
                // Check if within same year range
                return isSameYear(oldMin, newMin) && isSameYear(oldMax, newMax)
            case TimeGranularity.Yearly:
                // For yearly, only re-render if years changed
                return (
                    oldMin.getFullYear() === newMin.getFullYear() &&
                    oldMax.getFullYear() === newMax.getFullYear()
                )
            default:
                return false
        }
    }

    /** Whether a day drawn without a cell has a value in `newData` */
    private emptyDayGainsData(newData: HeatmapData): boolean {
        const emptyDays = this.emptyDays
        if (!emptyDays) return false
        const datesWithValue = newData.cells
            .filter((cell) => cell.value !== null)
            .map((cell) => formatDateISO(cell.date))
        return emptyDayGainsData(emptyDays.cellDates, datesWithValue, emptyDays.range)
    }

    /**
     * The element of the empty day at a screen point of the grid, or null
     * (a gap, outside the grid, a heatmap that cannot fill days, or empty
     * values shown: then every day is a cell). The grid draws empty days
     * without elements (issue #205), so one reusable placeholder is moved to
     * the day and stands for it: hover, click, menu and touch then work on it
     * like on any day.
     */
    private emptyDayAt(gridEl: HTMLElement, clientX: number, clientY: number): HTMLElement | null {
        const emptyDays = this.emptyDays
        if (!emptyDays) return null

        const rect = gridEl.getBoundingClientRect()
        // Map screen pixels to grid pixels: a zoom or transform scales both
        const width = dailyGridWidth(emptyDays.geometry)
        const scale = rect.width > 0 && width > 0 ? width / rect.width : 1
        const target = emptyDayTarget(
            this.canFillDays(),
            this.heatmapConfig.showEmptyValues,
            emptyDays,
            { x: (clientX - rect.left) * scale, y: (clientY - rect.top) * scale }
        )
        if (!target) return null

        const dayEl =
            this.emptyDayEl ??
            gridEl.createDiv({ cls: `lt-heatmap-placeholder ${FILLABLE_DAY_CLASS}` })
        this.emptyDayEl = dayEl
        if (dayEl.dataset['date'] !== target.dateKey) {
            setCssProps(dayEl, {
                gridColumn: String(target.slot.column + 1),
                gridRow: String(target.slot.row + 1)
            })
            dayEl.dataset['date'] = target.dateKey
        }
        return dayEl
    }

    /**
     * Full render that keeps the horizontal scroll position: filling in an old
     * day, or a note in a new week, must not jump the heatmap back to its end.
     * It replaces an update, so a new personal record is still announced.
     */
    private renderKeepingScroll(data: VisualizationDataPoint[]): void {
        const wasAtEnd = this.wasScrolledToEnd
        const scrollLeft = this.scrollEl?.scrollLeft ?? null
        this.renderAll(data, true)

        const scrollEl = this.scrollEl
        if (wasAtEnd || scrollLeft === null || !scrollEl) return
        // render() assumed "at the end"; restoring scrollLeft 0 fires no
        // scroll event to correct it, and a resize would then jump to the end
        this.wasScrolledToEnd = false
        if (this.pendingScrollFrame !== null) {
            window.cancelAnimationFrame(this.pendingScrollFrame)
        }
        this.pendingScrollFrame = window.requestAnimationFrame(() => {
            this.pendingScrollFrame = null
            scrollEl.scrollLeft = scrollLeft
        })
    }

    /**
     * Update existing cells in place with new data
     */
    private updateCellsInPlace(newData: HeatmapData): void {
        if (!this.gridEl) return

        // Build a map of new cell data by date string for O(1) lookup
        const newCellMap = new Map<string, { value: number | null; count: number }>()
        for (const cell of newData.cells) {
            const key = formatDateISO(cell.date)
            newCellMap.set(key, { value: cell.value, count: cell.count })
        }

        const colorScheme = this.heatmapConfig.colorScheme
        const isDiscrete = isDiscreteHeatmapScheme(colorScheme)

        // Query all existing cells
        const cells = this.gridEl.querySelectorAll(CSS_SELECTOR.HEATMAP_CELL)

        cells.forEach((cell) => {
            const cellEl = cell as HTMLElement
            const dateStr = cellEl.dataset['date']
            if (!dateStr) return

            const newCellData = newCellMap.get(dateStr)

            // Reset both coloring mechanisms: the scheme (and so which one
            // applies) can have changed since the cell was rendered
            for (let i = 0; i <= 4; i++) {
                cellEl.classList.remove(`lt-heatmap-cell--level-${i}`)
            }
            cellEl.classList.remove('lt-heatmap-cell--has-data')
            if (!isDiscrete) {
                // Leaving an inline background behind would win over the level
                // class when switching from a discrete scheme back to a gradient
                setCssProps(cellEl, { backgroundColor: '' })
            }

            // Update cell data
            if (newCellData) {
                applyCellColor(
                    cellEl,
                    newCellData.value,
                    colorScheme,
                    newData.minValue,
                    newData.maxValue
                )

                if (newCellData.value !== null) {
                    cellEl.dataset['value'] = String(newCellData.value)
                } else {
                    delete cellEl.dataset['value']
                }

                cellEl.dataset['count'] = String(newCellData.count)

                if (newCellData.count > 0) {
                    cellEl.classList.add('lt-heatmap-cell--has-data')
                }
            } else {
                // No data for this cell
                applyCellColor(cellEl, null, colorScheme, newData.minValue, newData.maxValue)
                delete cellEl.dataset['value']
                cellEl.dataset['count'] = '0'
            }
        })
    }

    /**
     * Tabular view of the currently rendered heatmap cells (issue #102)
     */
    override getExportData(): ExportTable | null {
        if (!this.heatmapData) return null
        return {
            headers: ['Date', 'Value', 'Entries'],
            rows: this.heatmapData.cells.map((cell) => [
                formatDateISO(cell.date),
                cell.value,
                cell.count
            ])
        }
    }

    /**
     * Clean up resources
     */
    override destroy(): void {
        if (this.pendingScrollFrame !== null) {
            window.cancelAnimationFrame(this.pendingScrollFrame)
            this.pendingScrollFrame = null
        }
        this.releaseRenderedGrid()
        this.touchNavigation.dispose()
        this.heatmapData = null
    }

    /**
     * Keep the freshest data in view when the pane is resized (issue #104).
     * The grid is CSS-driven so nothing needs redrawing, but a narrower pane
     * shifts the scroll window: re-pin to the end when the user was already
     * looking at the end, and leave their position alone otherwise.
     *
     * "Was at the end" is tracked on scroll rather than measured here: by the
     * time a resize is observed the geometry has already changed, so measuring
     * now would report a large distance from the end and never re-pin.
     */
    override handleResize(): void {
        const scrollEl = this.scrollEl
        if (!scrollEl) return

        if (this.wasScrolledToEnd) {
            this.scrollToEnd(scrollEl)
        }
    }

    /**
     * Track whether the user is looking at the end of the heatmap, so a resize
     * can decide whether to re-pin (see `handleResize`).
     */
    private trackScrollPosition(scrollEl: HTMLElement): void {
        this.detachScrollTracking?.()

        const onScroll = (): void => {
            const distanceFromEnd = distanceFromScrollEnd(
                scrollEl.scrollWidth,
                scrollEl.clientWidth,
                scrollEl.scrollLeft
            )
            // A cell plus its gap of slack still counts as "at the end"
            const slack = this.heatmapConfig.cellSize + this.heatmapConfig.cellGap
            this.wasScrolledToEnd = distanceFromEnd <= slack
        }

        scrollEl.addEventListener('scroll', onScroll)
        this.detachScrollTracking = (): void => {
            scrollEl.removeEventListener('scroll', onScroll)
            this.detachScrollTracking = null
        }
    }

    /**
     * Render the streak stats row below the legend.
     * Idempotent: clears and re-renders into the existing element.
     */
    private renderStreakStats(): void {
        if (!this.streaksEl || !this.heatmapData) return

        this.streaksEl.empty()

        // Toggleable via the "Show streak stats" view option
        if (this.heatmapConfig.showStreakInfo === false) return

        const { currentStreak, longestStreak, activeCount } = this.heatmapData.streaks
        if (activeCount === 0) return

        const unit = GRANULARITY_UNIT[this.heatmapData.granularity]
        const withUnit = (n: number): string => `${n} ${unit}${n === 1 ? '' : 's'}`

        this.streaksEl.createSpan({
            cls: 'lt-heatmap-streaks-item',
            text: `Streak: ${withUnit(currentStreak)}`
        })
        this.streaksEl.createSpan({
            cls: 'lt-heatmap-streaks-item',
            text: `Best: ${withUnit(longestStreak)}`
        })
        this.streaksEl.createSpan({
            cls: 'lt-heatmap-streaks-item',
            text: `Active: ${activeCount}`
        })
    }

    /**
     * Render the personal record chip in the streak row and, on updates,
     * celebrate a strict improvement with a notice (issue #56). Only shown for
     * properties with a polarity — the plugin cannot call a value a "best"
     * without knowing which direction is good. Independent of the streak
     * toggle: the row element always exists.
     *
     * Checkbox properties get a completion chip instead (issue #161): a record
     * over booleans is always `true` and says nothing, while "42/90 (47%)"
     * describes the habit.
     */
    private renderRecordInfo(data: VisualizationDataPoint[], mayAnnounce: boolean): void {
        if (!this.streaksEl) return

        this.streaksEl.querySelector('.lt-record-item')?.remove()
        this.streaksEl.querySelector('.lt-completion-item')?.remove()

        // Read the values, not the property definition: the definition is
        // optional and can be stale (issue #161)
        if (isBooleanSeries(data) && this.heatmapData) {
            this.lastRecordValue = null
            this.renderCompletionInfo(
                this.heatmapData.cells.map((cell) => cell.value),
                GRANULARITY_UNIT[this.heatmapData.granularity],
                this.streaksEl,
                'lt-heatmap-streaks-item'
            )
            return
        }

        const polarity = this.heatmapConfig.polarity
        const record = computeRecord(data, polarity)
        if (!record) {
            this.lastRecordValue = null
            return
        }

        if (
            mayAnnounce &&
            isRecordImprovement(this.lastRecordValue, record, polarity) &&
            shouldAnnounceRecord(this.propertyId, record.value)
        ) {
            new Notice(`🏆 New record! ${this.displayName}: ${this.formatRecord(record.value)}`)
        }
        this.lastRecordValue = record.value

        const dateSuffix = record.date ? ` (${formatDate(record.date, 'MMM d, yyyy')})` : ''
        this.streaksEl.createSpan({
            cls: 'lt-heatmap-streaks-item lt-record-item',
            text: `🏆 Record: ${this.formatRecord(record.value)}${dateSuffix}`
        })
    }

    /** A record value in the card's value format ("Record: 5:12") */
    private formatRecord(value: number): string {
        return formatValue(value, this.heatmapConfig.valueFormat, formatRecordValue)
    }

    /**
     * Make every cell reachable and described: roving tabindex — the first cell
     * is the Tab stop, arrows move focus, Enter/Space opens the entries
     * (issue #110).
     */
    private applyCellAccessibility(): void {
        if (!this.gridEl || !this.heatmapData) return

        const cells = this.gridEl.querySelectorAll<HTMLElement>(CSS_SELECTOR.HEATMAP_CELL)

        // Keep the current Tab stop where the user left it: an in-place data
        // update must not send keyboard focus back to the first cell
        const existingTabStop = Array.from(cells).findIndex((cellEl) => cellEl.tabIndex === 0)
        const tabStopIndex = existingTabStop === -1 ? 0 : existingTabStop

        cells.forEach((cellEl, index) => {
            cellEl.tabIndex = index === tabStopIndex ? 0 : -1
            cellEl.setAttribute('role', 'button')
            const label = this.formatCellTooltip(cellEl)
            if (label) {
                cellEl.setAttribute(
                    'aria-label',
                    `${label.title}${label.value ? `: ${label.value}` : ''}`
                )
            }
        })
    }

    /**
     * Wire cell interaction with a single delegated listener set on the grid
     * root (issue #104). Multi-year heatmaps have thousands of cells; attaching
     * six listeners to each one was both slow to build and never torn down.
     *
     * `mouseover`/`mouseout` and `focusin`/`focusout` are used instead of
     * `mouseenter`/`mouseleave` and `focus`/`blur` because only the former
     * bubble to the delegate.
     */
    private attachGridListeners(): void {
        const gridEl = this.gridEl
        if (!gridEl) return

        // Replace any previous binding (render() can run repeatedly)
        this.detachListeners?.()

        /**
         * The day an event targets. `point` (screen coordinates) also finds an
         * empty day the grid draws without an element (issue #205): the event
         * then lands on the grid itself.
         */
        const cellFrom = (event: Event, point?: { x: number; y: number }): HTMLElement | null => {
            // getEventElement, not `instanceof Element`: popout windows have
            // their own Element constructor (issue #104)
            const target = getEventElement(event.target)
            if (!target) return null
            // A fillable placeholder is an empty day, which can be filled in
            const cell = target.closest<HTMLElement>(
                `${CSS_SELECTOR.HEATMAP_CELL}, .${FILLABLE_DAY_CLASS}`
            )
            if (cell) return gridEl.contains(cell) ? cell : null
            if (point && target === gridEl) return this.emptyDayAt(gridEl, point.x, point.y)
            return null
        }
        const pointOf = (event: MouseEvent): { x: number; y: number } => ({
            x: event.clientX,
            y: event.clientY
        })

        // The pointer over an empty day drawn by the grid: move the empty-day
        // element there and show its tooltip. Once there, the element takes
        // the next events itself (mouseover, mouseout, click)
        const onMouseMove = (event: MouseEvent): void => {
            if (getEventElement(event.target) !== gridEl) return
            const cell = cellFrom(event, pointOf(event))
            if (cell) this.handleCellHover(event, cell)
        }
        const onMouseOver = (event: MouseEvent): void => {
            const cell = cellFrom(event)
            if (cell) this.handleCellHover(event, cell)
        }
        const onMouseOut = (event: MouseEvent): void => {
            if (cellFrom(event)) this.handleCellLeave()
        }
        const onClick = (event: MouseEvent): void => {
            // The finger lift that ends a long press is not a tap
            if (isDuplicateMenu(this.cellMenuOpenedByTouchAt, Date.now())) return
            const cell = cellFrom(event, pointOf(event))
            if (cell) this.handleCellClick(cell, event)
        }

        // Long press on a day opens its menu (touch). The card's own long
        // press skips these days (OWN_MENU_TARGET_SELECTOR), and iOS fires no
        // `contextmenu` on a long press, so the heatmap times it itself.
        let pressTimer: number | null = null
        let pressStart: { x: number; y: number } | null = null
        const cancelPress = (): void => {
            if (pressTimer !== null) window.clearTimeout(pressTimer)
            pressTimer = null
            pressStart = null
        }
        const onTouchStart = (event: TouchEvent): void => {
            cancelPress()
            // A new press: the previous long press no longer suppresses anything
            this.cellMenuOpenedByTouchAt = null
            const touch = event.touches[0]
            const cell = cellFrom(event, touch ? { x: touch.clientX, y: touch.clientY } : undefined)
            // The day has its own menu: the card's long press must skip this
            // touch, also on an empty day that has no element of its own
            if (cell && this.canFillDays()) markOwnMenuTouch(event)
            if (!cell || !touch || event.touches.length > 1 || !this.canFillDays()) return
            const position = { x: touch.clientX, y: touch.clientY }
            pressStart = position
            pressTimer = window.setTimeout(() => {
                pressTimer = null
                pressStart = null
                if (this.openCellMenu(cell, position)) {
                    this.cellMenuOpenedByTouchAt = Date.now()
                }
            }, LONG_PRESS_MS)
        }
        const onTouchMove = (event: TouchEvent): void => {
            const touch = event.touches[0]
            if (!pressStart || !touch) return
            if (movedBeyondLongPress(pressStart, { x: touch.clientX, y: touch.clientY })) {
                cancelPress()
            }
        }
        const onContextMenu = (event: MouseEvent): void => {
            const cell = cellFrom(event, pointOf(event))
            if (!cell || !this.canFillDays()) return
            // One menu per press: not the card's, and not a second one when a
            // long press already opened this day's menu (Android fires
            // `contextmenu` for the same press)
            event.preventDefault()
            event.stopPropagation()
            if (isDuplicateMenu(this.cellMenuOpenedByTouchAt, Date.now())) return
            cancelPress()
            this.openCellMenu(cell, { x: event.clientX, y: event.clientY })
        }
        const onFocusIn = (event: FocusEvent): void => {
            const cell = cellFrom(event)
            if (cell) this.handleCellFocus(cell)
        }
        const onFocusOut = (event: FocusEvent): void => {
            if (cellFrom(event)) this.handleCellLeave()
        }
        const onKeyDown = (event: KeyboardEvent): void => {
            const cell = cellFrom(event)
            if (cell) this.handleCellKeydown(event, cell)
        }

        this.touchNavigation.observe(gridEl)

        gridEl.addEventListener('touchstart', onTouchStart, { passive: true })
        gridEl.addEventListener('touchmove', onTouchMove, { passive: true })
        gridEl.addEventListener('touchend', cancelPress)
        gridEl.addEventListener('touchcancel', cancelPress)
        gridEl.addEventListener('mousemove', onMouseMove)
        gridEl.addEventListener('mouseover', onMouseOver)
        gridEl.addEventListener('mouseout', onMouseOut)
        gridEl.addEventListener('click', onClick)
        gridEl.addEventListener('contextmenu', onContextMenu)
        gridEl.addEventListener('focusin', onFocusIn)
        gridEl.addEventListener('focusout', onFocusOut)
        gridEl.addEventListener('keydown', onKeyDown)

        this.detachListeners = (): void => {
            cancelPress()
            gridEl.removeEventListener('touchstart', onTouchStart)
            gridEl.removeEventListener('touchmove', onTouchMove)
            gridEl.removeEventListener('touchend', cancelPress)
            gridEl.removeEventListener('touchcancel', cancelPress)
            gridEl.removeEventListener('mousemove', onMouseMove)
            gridEl.removeEventListener('mouseover', onMouseOver)
            gridEl.removeEventListener('mouseout', onMouseOut)
            gridEl.removeEventListener('click', onClick)
            gridEl.removeEventListener('contextmenu', onContextMenu)
            gridEl.removeEventListener('focusin', onFocusIn)
            gridEl.removeEventListener('focusout', onFocusOut)
            gridEl.removeEventListener('keydown', onKeyDown)
            this.touchNavigation.reset()
            this.detachListeners = null
        }
    }

    /** The days, as cells store them, that hold a value the mapping does not list */
    private findUnmappedDates(data: HeatmapData): Set<string> {
        return new Set(
            data.cells.filter((cell) => cell.isUnmapped).map((cell) => formatDateISO(cell.date))
        )
    }

    /**
     * Build tooltip content for a cell from its data attributes.
     * Returns null when the cell has no date.
     */
    private formatCellTooltip(
        cellEl: HTMLElement
    ): { title: string; value?: string; subtitle?: string } | null {
        if (!this.heatmapData) return null

        const dateStr = cellEl.dataset['date']
        if (!dateStr) return null

        const valueStr = cellEl.dataset['value']
        const countStr = cellEl.dataset['count']
        const date = parseISO(dateStr)
        const value = valueStr ? parseFloat(valueStr) : null
        const count = countStr ? parseInt(countStr, 10) : 0

        const tooltip = formatHeatmapTooltip(
            date,
            value,
            count,
            this.displayName,
            this.heatmapConfig.granularity,
            // Emoji summary of the value, when the property defines one (#22)
            this.heatmapConfig.valueEmojis,
            this.heatmapConfig.valueFormat,
            // The 0 counted for a value the mapping does not list is not the
            // text that maps to 0
            this.unmappedDates.has(dateStr) ? null : this.heatmapConfig.valueMapping
        )
        if (count === 0 && this.canFillDays()) {
            return { ...tooltip, subtitle: FILL_HINT }
        }
        return tooltip
    }

    /** See `canFillDays` in heatmap-interaction */
    private canFillDays(): boolean {
        return canFillDays(this.onFillDay !== null, this.heatmapConfig.granularity)
    }

    /**
     * Handle cell hover - show tooltip
     */
    private handleCellHover(event: MouseEvent, cellEl: HTMLElement, hint?: string): void {
        if (!this.tooltip) return

        const content = this.formatCellTooltip(cellEl)
        if (!content) return

        // Position tooltip above the mouse cursor
        this.tooltip.show(
            event.clientX,
            event.clientY - 10,
            content.title,
            content.value,
            hint ?? content.subtitle
        )
    }

    /**
     * Handle cell focus - show tooltip anchored to the cell (keyboard access)
     */
    private handleCellFocus(cellEl: HTMLElement): void {
        if (!this.tooltip) return

        const content = this.formatCellTooltip(cellEl)
        if (!content) return

        const rect = cellEl.getBoundingClientRect()
        this.tooltip.show(
            rect.left + rect.width / 2,
            rect.top - 10,
            content.title,
            content.value,
            content.subtitle
        )
    }

    /**
     * Keyboard navigation between heatmap cells (issue #110)
     */
    private handleCellKeydown(event: KeyboardEvent, cellEl: HTMLElement): void {
        if (!this.gridEl) return

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            this.handleCellClick(cellEl)
            return
        }

        const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
        if (!backward && !forward) return
        event.preventDefault()

        const cells = Array.from(
            this.gridEl.querySelectorAll<HTMLElement>(CSS_SELECTOR.HEATMAP_CELL)
        )
        const index = cells.indexOf(cellEl)
        const next = cells[backward ? index - 1 : index + 1]
        if (!next) return

        cellEl.tabIndex = -1
        next.tabIndex = 0
        next.focus()
    }

    /**
     * Handle cell leave - hide tooltip
     */
    private handleCellLeave(): void {
        this.tooltip?.hide()
    }

    /**
     * Let empty days open quick add for their date, and offer it from the
     * cell's context menu.
     */
    setFillDayCallback(callback: (date: Date) => void): void {
        this.onFillDay = callback
    }

    /** The cell's date and the notes behind it, or null without a date */
    private cellTarget(
        cellEl: HTMLElement
    ): { dateStr: string; date: Date; filePaths: string[] } | null {
        if (!this.heatmapData) return null

        const dateStr = cellEl.dataset['date']
        if (!dateStr) return null

        const date = parseISO(dateStr)
        const cell = this.heatmapData.cells.find((c) => isSameDay(c.date, date))
        return { dateStr, date, filePaths: cell?.filePaths ?? [] }
    }

    /**
     * Handle cell click - open related files, or fill in an empty day
     */
    private handleCellClick(cellEl: HTMLElement, event?: MouseEvent): void {
        const target = this.cellTarget(cellEl)
        if (!target) return

        const action = cellClickAction(target.filePaths.length > 0, this.canFillDays())
        if (!action) return

        // On touch there is no hover, so the first tap shows the tooltip
        // and only a second tap on the same cell acts on it (#154)
        if (!this.touchNavigation.shouldNavigate(target.dateStr)) {
            if (event) {
                this.handleCellHover(event, cellEl, tapAgainHint(action))
            } else {
                this.handleCellFocus(cellEl)
            }
            return
        }

        if (action === 'open') {
            this.openFilePaths(target.filePaths)
        } else {
            this.onFillDay?.(target.date)
        }
    }

    /**
     * A day's menu at a screen position: fill it in, and open its note when it
     * has one. Returns whether a menu opened.
     */
    private openCellMenu(cellEl: HTMLElement, position: { x: number; y: number }): boolean {
        const target = this.cellTarget(cellEl)
        const fillDay = this.onFillDay
        if (!target || !fillDay) return false

        const items = cellMenuItems(this.canFillDays(), target.filePaths.length > 0)
        if (items.length === 0) return false

        this.handleCellLeave()
        const menu = new Menu()
        for (const item of items) {
            if (item === 'fill') {
                menu.addItem((menuItem) =>
                    menuItem
                        .setTitle('Fill in')
                        .setIcon('circle-plus')
                        .onClick(() => fillDay(target.date))
                )
            } else {
                menu.addItem((menuItem) =>
                    menuItem
                        .setTitle('Open note')
                        .setIcon('file-text')
                        .onClick(() => this.openFilePaths(target.filePaths))
                )
            }
        }
        // The cell's own document: the view can sit in a popout window
        menu.showAtPosition(position, cellEl.ownerDocument)
        return true
    }

    /**
     * Create heatmap legend.
     *
     * A gradient scheme gets the "Less → More" intensity ramp. A discrete
     * scheme has no ordering to communicate, so it gets one labelled swatch per
     * mapping entry instead — without it the colors are unreadable (issue #82).
     */
    private createLegend(container: HTMLElement): void {
        const { colorScheme, cellSize } = this.heatmapConfig

        if (isDiscreteHeatmapScheme(colorScheme)) {
            if (Object.keys(colorScheme.mapping).length === 0) return

            this.discreteLegendEl = container.createDiv({
                cls: 'lt-heatmap-legend lt-heatmap-legend--discrete'
            })
            this.fillDiscreteLegend()
            return
        }

        const legend = container.createDiv({ cls: 'lt-heatmap-legend' })

        legend.createSpan({ text: 'Less' })

        // Create color boxes
        for (let i = 0; i <= 4; i++) {
            const box = legend.createDiv({
                cls: `lt-heatmap-cell lt-heatmap-cell--level-${i}`
            })
            setCssProps(box, { width: cellSize, height: cellSize })
        }

        legend.createSpan({ text: 'More' })
    }

    /**
     * Write the swatches of a discrete scheme and their labels
     */
    private fillDiscreteLegend(): void {
        const { colorScheme, cellSize, valueFormat, valueMapping } = this.heatmapConfig
        const legend = this.discreteLegendEl
        if (!legend || !isDiscreteHeatmapScheme(colorScheme)) return

        const cells = this.heatmapData?.cells ?? []
        const hasUnlistedDay = cells.some((cell) => cell.isUnmapped && cell.value === 0)

        legend.empty()
        for (const [value, color] of Object.entries(colorScheme.mapping)) {
            const item = legend.createDiv({ cls: 'lt-heatmap-legend-item' })
            const box = item.createDiv({ cls: 'lt-heatmap-cell' })
            setCssProps(box, { width: cellSize, height: cellSize, backgroundColor: color })
            item.createSpan({
                text: formatLegendLabel(value, valueFormat, valueMapping, hasUnlistedDay)
            })
        }
    }

    /**
     * Apply color scheme CSS variables to the heatmap container
     */
    private applyColorScheme(container: HTMLElement): void {
        const { colorScheme } = this.heatmapConfig
        if (!colorScheme) return

        applyHeatmapColorScheme(container, colorScheme)
    }
}

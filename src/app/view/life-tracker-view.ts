import {
    BasesView,
    Notice,
    base64ToArrayBuffer,
    type BasesEntry,
    type BasesPropertyId,
    type QueryController,
    type TFile
} from 'obsidian'
import type { LifeTrackerPlugin } from '../plugin'
import {
    DEFAULT_BATCH_FILTER_MODE,
    VisualizationType,
    overlayReversesYAxis,
    TimeFrame,
    TIME_FRAME_OPTIONS,
    TimeGranularity,
    TIME_GRANULARITY_OPTIONS,
    type ConfigGetter,
    type FileProvider,
    type CardMenuAction,
    type GridSettings,
    type BatchFilterMode,
    type ColumnVisualizationConfig,
    type ChartConfig,
    type VisualizationConfig,
    type HeatmapConfig,
    type TagCloudConfig,
    type VisualizationDataPoint,
    type VisualizationDateRange,
    type SettingsChangeInfo,
    type ResolvedDateAnchor,
    type DateAnchorConfig,
    type OverlayVisualizationConfig,
    type PropertyDefinition
} from '../types'
import type { OverlayPropertyData } from '../services/chart-aggregation.utils'
import { aggregateForRangeChart } from '../services/range-aggregation.utils'
import { DateAnchorService } from '../services/date-anchor.service'
import {
    DataAggregationService,
    sharedAggregationService
} from '../services/data-aggregation.service'
import { RenderCacheService } from '../services/render-cache.service'
import { BaseVisualization } from '../components/visualizations/base-visualization'
import { HeatmapVisualization } from '../components/visualizations/heatmap/heatmap-visualization'
import {
    LONG_PRESS_MOVE_CANCEL_PX,
    LONG_PRESS_MS,
    OWN_MENU_TARGET_SELECTOR,
    isOwnMenuTouch
} from '../components/visualizations/heatmap/heatmap-interaction'
import { ChartVisualization } from '../components/visualizations/chart/chart-visualization'
import { TagCloudVisualization } from '../components/visualizations/tag-cloud/tag-cloud-visualization'
import { TimelineVisualization } from '../components/visualizations/timeline/timeline-visualization'
import { ProgressVisualization } from '../components/visualizations/progress/progress-visualization'
import { createEmptyState, EMPTY_STATE_MESSAGES } from '../components/ui/empty-state'
import { createColumnConfigCard } from '../components/ui/column-config-card'
import { showCardContextMenu, type HeatmapMenuConfig } from '../components/ui/card-context-menu'
import { createGridControls, DEFAULT_GRID_SETTINGS } from '../components/ui/grid-controls'
import {
    createDragReorderController,
    type DragReorderController
} from '../components/ui/card-drag-handle'
import { gridSettingWrites, readGridSettings, sameGridSettings } from './grid-settings.utils'
import {
    DATA_ATTR_FULL,
    getEventElement,
    getTimeFrameDateRange,
    isDateInTimeFrame,
    extractPropertyName,
    log,
    sanitizeFilename,
    setCssProps,
    toCsv,
    type TimeFrameDateRange
} from '../../utils'

import { ColumnConfigService } from './column-config.service'
import { MaximizeStateService, type VisualizationEntry } from './maximize-state.service'
import { normalizeCardTitle, resolveCardTitle } from './card-title.utils'
import { getVisualizationConfig } from './visualization-config.helper'
import { getBoolConfig, getEnumConfig, getNumberConfig, getStringConfig } from './config-accessors'
import { overlayIdToPropertyId } from './overlay-id'
import {
    computeEffectiveOrder,
    isCardPinned,
    orderSignature,
    readManualOrder,
    readPinnedCards,
    togglePinnedCard,
    writeManualOrder,
    writePinnedCards
} from './card-order.service'
import {
    MANUAL_ORDER_KEY,
    PINNED_CARDS_KEY,
    serializeOrderItem,
    type OrderedCardItem
} from './card-order.types'
import {
    PropertySelectionModal,
    type SelectableProperty
} from '../components/modals/property-selection-modal'
import {
    OverlayEditModal,
    overlayUpdateFromEditResult,
    type EditableProperty
} from '../components/modals/overlay-edit-modal'
import { QuickAddModal } from '../components/modals/quick-add-modal'

/**
 * Data attribute for visualization ID.
 * Re-exported locally for readability; the shared constant is the source of truth.
 */
const DATA_ATTR_VISUALIZATION_ID = DATA_ATTR_FULL.VISUALIZATION_ID

/**
 * Debounce window (ms) for coalescing bursts of data updates into one rebuild.
 * Bases fires onDataUpdated for every changed note; while a vault loads or many
 * notes change at once this avoids re-rendering the dashboard on every event.
 */
const REBUILD_DEBOUNCE_MS = 150

/**
 * Number of visualizations to render per animation frame batch
 */
const RENDER_BATCH_SIZE = 3

/**
 * View type identifier
 */
export const LIFE_TRACKER_VIEW_TYPE = 'life-tracker'

/**
 * Life Tracker Base View implementation
 */
export class LifeTrackerView extends BasesView implements FileProvider {
    type = LIFE_TRACKER_VIEW_TYPE

    private plugin: LifeTrackerPlugin
    private containerEl: HTMLElement
    private gridEl: HTMLElement | null = null

    /** Runtime-narrowing accessor bound to this view's config (see config-accessors). */
    private readonly cfg: ConfigGetter = (key) => this.config.get(key)

    // Services
    private dateAnchorService: DateAnchorService
    private aggregationService: DataAggregationService
    private cacheService: RenderCacheService
    private columnConfigService: ColumnConfigService
    private maximizeService: MaximizeStateService

    // Active visualizations (keyed by visualization ID)
    private visualizations: Map<
        string, // visualization ID
        {
            propertyId: BasesPropertyId
            propertyDisplayName: string
            visualization: BaseVisualization
        }
    > = new Map()

    // Track visualization types for change detection (keyed by visualization ID)
    private visualizationTypes: Map<string, VisualizationType> = new Map()

    // Track showEmptyValues setting for change detection (keyed by visualization ID)
    private visualizationShowEmptyValues: Map<string, boolean> = new Map()

    /**
     * Date span covered by the entries currently displayed, regardless of
     * which of them carry a value. Time-based visualizations use it so their
     * axis spans the whole selected period rather than starting at the first
     * logged value (issue #153).
     */
    private viewDateRange: VisualizationDateRange | null = null

    // Grid settings (runtime state)
    private gridSettings: GridSettings = { ...DEFAULT_GRID_SETTINGS }

    // Flag to skip re-render when only grid settings change
    private isUpdatingGridSettings = false

    // Flag to skip re-render when we persist a drag-drop reorder
    // (DOM is already in the right state, no need to re-render)
    private isUpdatingManualOrder = false

    // Forces the next onDataUpdated() onto the full re-render path. Set when a
    // per-card/preset config change (color, scale, aggregation, ...) needs to
    // be picked up — the incremental fast path only re-aggregates data and
    // would otherwise ignore config-only changes (issue: color not applying).
    private forceFullRender = false

    /** What the open cards took from the plugin settings, null before any render */
    private renderedCardSettings: string | null = null

    // Debounce timer coalescing bursts of onDataUpdated() calls (vault load,
    // bulk note edits) into a single rebuild so visualizations don't thrash.
    private dataUpdateDebounceTimer: number | null = null

    // Cards pinned to the top of the grid (issue #123), read from view config
    // at the start of every render cycle
    private pinnedCards: OrderedCardItem[] = []

    // Cleanup function for settings listener
    private unsubscribeSettings: (() => void) | null = null

    // Track pending render for cancellation
    private pendingRenderFrame: number | null = null

    // Track current render cycle for async rendering
    private currentRenderCycle: number = 0

    // Track previous heatmap settings for change detection
    private previousHeatmapSettings: {
        cellSize: number | undefined
        showMonthLabels: boolean | undefined
        showDayLabels: boolean | undefined
        colorScheme: string | undefined
    } | null = null

    // Track previous control-bar visibility to force a full re-render when toggled
    private previousHideControlBar: boolean | null = null

    // Track previous trend/streak display toggles to force a full re-render
    // when changed (visualization configs are only rebuilt on the full path)
    private previousShowTrend: boolean | null = null
    private previousShowStreaks: boolean | null = null

    // Track previous time frame for change detection
    private previousTimeFrame: TimeFrame | null = null

    // Track previous time granularity for change detection. The incremental
    // path only re-aggregates data with the existing visualization configs, so
    // a granularity change has to fall through to the full re-render (#146).
    private previousGranularity: TimeGranularity | null = null

    // Signature of the last rendered card order, used to detect order changes
    // (e.g., user dragged a card, or a property/overlay was added/removed).
    private previousOrderSignature: string | null = null

    // Full effective order from the last render (all items, including those
    // hidden by an overlay's `hideIndividualVisualizations` setting). We use
    // this to preserve hidden entries' positions when persisting a drag-drop
    // result, since the DOM only contains the visible subset.
    private currentEffectiveOrder: OrderedCardItem[] = []

    // ResizeObserver for handling viewport changes
    private resizeObserver: ResizeObserver | null = null
    private resizeTimeout: number | null = null

    // Drag-and-drop controller for reordering cards in the grid
    private dragController: DragReorderController | null = null

    constructor(controller: QueryController, scrollEl: HTMLElement, plugin: LifeTrackerPlugin) {
        super(controller)

        this.plugin = plugin

        // Create container
        this.containerEl = scrollEl.createDiv({ cls: 'lt-container' })
        this.applyHighContrastClass()

        // Initialize services
        this.dateAnchorService = new DateAnchorService()
        this.aggregationService = sharedAggregationService
        this.cacheService = new RenderCacheService()
        this.columnConfigService = new ColumnConfigService(
            plugin,
            (key) => this.config.get(key),
            (key, value) => this.config.set(key, value)
        )
        this.maximizeService = new MaximizeStateService(
            this.containerEl,
            () => this.gridEl,
            () => this.visualizations,
            (propertyId, propertyDisplayName) => {
                // Check if this is an overlay (overlays use their ID as propertyId)
                const overlayConfigs = this.columnConfigService.getOverlayConfigs()
                if (overlayConfigs[propertyId as string]) {
                    // Overlays don't use data points - they have pre-aggregated chart data
                    // Return empty array to skip the update call
                    return []
                }

                // Get data points (already filtered based on showEmptyValues setting)
                return this.getDataPointsForProperty(
                    propertyId,
                    propertyDisplayName,
                    this.getShowEmptyValues()
                )
            },
            (viz) => this.restoreDragHandle(viz)
        )

        // Subscribe to global settings changes
        this.unsubscribeSettings = this.plugin.onSettingsChange((_settings, changeInfo) => {
            this.handleSettingsChange(changeInfo)
        })

        // Register as file provider for batch capture; interacting with the
        // view marks it as the most recently active provider (issue #96)
        this.plugin.touchFileProvider(this)
        this.registerDomEvent(this.containerEl, 'pointerdown', () => {
            this.plugin.touchFileProvider(this)
        })
        this.registerDomEvent(this.containerEl, 'focusin', () => {
            this.plugin.touchFileProvider(this)
        })

        // Set up ResizeObserver to handle viewport changes
        this.setupResizeObserver()
    }

    /**
     * Set up ResizeObserver to notify visualizations of size changes
     */
    private setupResizeObserver(): void {
        this.resizeObserver = new ResizeObserver(() => {
            // Debounce resize events to avoid excessive updates
            if (this.resizeTimeout) {
                window.clearTimeout(this.resizeTimeout)
            }
            this.resizeTimeout = window.setTimeout(() => {
                // Notify all visualizations of size change
                for (const viz of this.visualizations.values()) {
                    viz.visualization.handleResize()
                }
                this.resizeTimeout = null
            }, 100)
        })
        this.resizeObserver.observe(this.containerEl)
    }

    /**
     * Clean up ResizeObserver
     */
    private cleanupResizeObserver(): void {
        if (this.resizeTimeout) {
            window.clearTimeout(this.resizeTimeout)
            this.resizeTimeout = null
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect()
            this.resizeObserver = null
        }
    }

    /**
     * Get all files currently in the view (for batch capture)
     * Filters by the configured time frame
     */
    getFiles(): TFile[] {
        const entries = this.data.data

        // Get time frame date range
        const timeFrameDateRange = getTimeFrameDateRange(readGridSettings(this.cfg).timeFrame)

        // If no time frame filtering (AllTime), return all files
        if (!timeFrameDateRange) {
            return entries.map((entry) => entry.file)
        }

        // Resolve date anchors for filtering
        const dateAnchorConfig = this.getDateAnchorConfig()
        const dateAnchors = this.dateAnchorService.resolveAllAnchors(entries, dateAnchorConfig)

        // Filter entries by time frame
        const filteredEntries = this.filterEntriesByTimeFrame(
            entries,
            dateAnchors,
            timeFrameDateRange
        )

        return filteredEntries.map((entry) => entry.file)
    }

    /**
     * Get the filter mode for batch capture (Life Tracker view uses default)
     */
    getFilterMode(): BatchFilterMode {
        return DEFAULT_BATCH_FILTER_MODE
    }

    /**
     * Build date anchor config based on view settings.
     * If dateAnchorProperty is set, prioritize that property.
     */
    private getDateAnchorConfig(): DateAnchorConfig[] | undefined {
        // Stored as an opaque property id (branded string); narrow to string first.
        const dateAnchorProperty = getStringConfig(this.cfg, 'dateAnchorProperty') as
            BasesPropertyId | undefined

        if (!dateAnchorProperty) {
            // No custom property set, use default behavior
            return undefined
        }

        // Build config that prioritizes the selected property
        return [
            // User-selected property gets highest priority
            this.dateAnchorService.createPropertyConfig(dateAnchorProperty, 0),
            // Then fall back to filename
            this.dateAnchorService.createFilenameConfig(1),
            // Then file creation time as last resort
            this.dateAnchorService.createMetadataConfig('ctime', 2)
        ]
    }

    /**
     * Mirror the high contrast setting onto the container so the stylesheet
     * can thicken borders and drop dimming (issue #137)
     */
    private applyHighContrastClass(): void {
        this.containerEl.classList.toggle('lt-high-contrast', this.plugin.settings.highContrast)
    }

    /** Read the per-view "show empty values" setting (defaults to false). */
    private getShowEmptyValues(): boolean {
        return getBoolConfig(this.cfg, 'showEmptyValues') ?? false
    }

    /**
     * Resolve the property definition for a Bases property id (strips the
     * `note.` / `file.` namespace) for value-mapping support. Returns null when
     * the property has no matching definition.
     */
    private findPropertyDefinition(propertyId: BasesPropertyId): PropertyDefinition | null {
        const propertyName = extractPropertyName(String(propertyId))
        return (
            this.plugin.settings.propertyDefinitions.find((def) => def.name === propertyName) ??
            null
        )
    }

    /**
     * What the cards of this view take from the plugin settings, as text to
     * compare. The order inside a mapping counts: the first text of a number
     * is its label.
     */
    private readCardSettings(): string {
        const { highContrast, weekStartsOn, filenameDatePatterns } = this.plugin.settings
        return JSON.stringify([
            highContrast,
            weekStartsOn,
            filenameDatePatterns.map(({ pattern }) => pattern),
            this.config.getOrder().map((propertyId) => {
                const definition = this.findPropertyDefinition(propertyId)
                const hasOwnCard = this.columnConfigService.getVisualizationCount(propertyId) > 0
                return [
                    propertyId,
                    definition?.valueMapping,
                    definition?.valueEmojis,
                    definition?.polarity,
                    hasOwnCard ? null : this.columnConfigService.findMatchingPreset(propertyId)
                ]
            })
        ])
    }

    /**
     * Get data points for a specific property (with caching).
     * When showEmptyValues is false, filters out entries without meaningful data.
     */
    private getDataPointsForProperty(
        propertyId: BasesPropertyId,
        propertyDisplayName: string,
        showEmptyValues: boolean
    ): VisualizationDataPoint[] {
        // Check cache first
        const cached = this.cacheService.getDataPoints(propertyId)
        if (cached) {
            return cached
        }

        // TODO add support for groupings
        const entries = this.data.data

        // Get or compute date anchors
        let dateAnchors = this.cacheService.getDateAnchors()
        if (!dateAnchors) {
            const anchorConfig = this.getDateAnchorConfig()
            dateAnchors = this.dateAnchorService.resolveAllAnchors(entries, anchorConfig)
            this.cacheService.setDateAnchors(dateAnchors)
        }

        // Find property definition for value mapping support
        const propertyDefinition = this.findPropertyDefinition(propertyId)

        const dataPoints = this.aggregationService.createDataPoints(
            entries,
            propertyId,
            propertyDisplayName,
            propertyDefinition,
            dateAnchors,
            showEmptyValues
        )
        this.cacheService.setDataPoints(propertyId, dataPoints)
        return dataPoints
    }

    /**
     * Called when data changes. Debounced so a burst of updates (vault load,
     * bulk edits) coalesces into a single rebuild. The synchronous guard runs
     * here, before scheduling, so the grid-settings / drag-drop fast paths keep
     * working (their flags are only true during the synchronous config.set).
     */
    override onDataUpdated(): void {
        // Skip rebuild if we're just updating grid settings or the manual card
        // order (drag-drop already moved the DOM nodes in place).
        if (this.isUpdatingGridSettings || this.isUpdatingManualOrder) {
            return
        }

        if (this.dataUpdateDebounceTimer !== null) {
            window.clearTimeout(this.dataUpdateDebounceTimer)
        }
        this.dataUpdateDebounceTimer = window.setTimeout(() => {
            this.dataUpdateDebounceTimer = null
            this.rebuildView()
        }, REBUILD_DEBOUNCE_MS)
    }

    /**
     * Rebuild the view: incremental fast path when the structure is unchanged,
     * full re-render otherwise. Invoked (debounced) from onDataUpdated.
     */
    private rebuildView(): void {
        // Cancel any pending async render
        this.cancelPendingRender()

        // Increment render cycle to invalidate any in-flight async renders
        this.currentRenderCycle++
        const renderCycle = this.currentRenderCycle

        // Config reads are memoized per render cycle (issue #104): drop last
        // cycle's copy so changes made outside this view are picked up
        this.columnConfigService.invalidateCache()

        // Get entries and properties
        const entries = this.data.data
        const propertyIds = this.config.getOrder()
        const overlayConfigs = this.columnConfigService.getOverlayConfigsArray()
        const manualOrder = readManualOrder(this.config.get(MANUAL_ORDER_KEY))
        const pinnedCards = readPinnedCards(this.config.get(PINNED_CARDS_KEY))
        this.pinnedCards = pinnedCards
        const effectiveOrder = computeEffectiveOrder({
            propertyIds,
            overlayIds: overlayConfigs.map((o) => o.id),
            manualOrder,
            pinnedCards
        })
        const newOrderSignature = orderSignature(effectiveOrder)

        // Start new cache cycle (invalidates stale cached data if entries changed)
        this.cacheService.startRenderCycle(entries)

        // Get current heatmap settings from view config
        const currentHeatmapSettings = {
            cellSize: getNumberConfig(this.cfg, 'heatmapCellSize'),
            showMonthLabels: getBoolConfig(this.cfg, 'heatmapShowMonthLabels'),
            showDayLabels: getBoolConfig(this.cfg, 'heatmapShowDayLabels'),
            colorScheme: getStringConfig(this.cfg, 'heatmapColorScheme')
        }

        // Check if heatmap settings changed
        const heatmapSettingsChanged =
            this.previousHeatmapSettings !== null &&
            (this.previousHeatmapSettings.cellSize !== currentHeatmapSettings.cellSize ||
                this.previousHeatmapSettings.showMonthLabels !==
                    currentHeatmapSettings.showMonthLabels ||
                this.previousHeatmapSettings.showDayLabels !==
                    currentHeatmapSettings.showDayLabels ||
                this.previousHeatmapSettings.colorScheme !== currentHeatmapSettings.colorScheme)

        // A pending config-only change forces the full re-render path: the
        // incremental fast path only re-aggregates data and would ignore the
        // new color/scale/aggregation/etc. Consume the flag here.
        const forceFull = this.forceFullRender
        this.forceFullRender = false
        this.renderedCardSettings = this.readCardSettings()

        // Check if we can do an incremental update (same structure, just data changed)
        const canIncrementalUpdate =
            !forceFull && this.canDoIncrementalUpdate(entries, propertyIds, newOrderSignature)

        // Get current time frame from config
        const currentTimeFrame =
            getEnumConfig(this.cfg, 'timeFrame', TIME_FRAME_OPTIONS) ?? TimeFrame.AllTime

        // Get current time granularity from config (issue #146)
        const currentGranularity =
            getEnumConfig(this.cfg, 'granularity', TIME_GRANULARITY_OPTIONS) ??
            TimeGranularity.Daily

        if (canIncrementalUpdate) {
            // Fast path: update existing visualizations in place
            this.performIncrementalUpdate(entries)

            // If heatmap settings changed, refresh heatmaps without custom settings
            if (heatmapSettingsChanged) {
                this.refreshHeatmapsForGlobalSettingsChange()
            }

            // Update tracking
            this.previousHeatmapSettings = currentHeatmapSettings
            this.previousTimeFrame = currentTimeFrame
            this.previousGranularity = currentGranularity
            return
        }

        // Update tracking for full re-render path
        this.previousHeatmapSettings = currentHeatmapSettings
        this.previousTimeFrame = currentTimeFrame
        this.previousGranularity = currentGranularity
        this.previousOrderSignature = newOrderSignature
        this.currentEffectiveOrder = effectiveOrder

        // Full re-render path. Reserve the current height and overlay a spinner
        // so the dashboard doesn't collapse/flicker while cards rebuild.
        const reservedHeight = this.containerEl.offsetHeight
        this.maximizeService.cleanup()
        this.destroyVisualizations()
        this.containerEl.empty()
        this.reserveRebuildHeight(reservedHeight)

        if (entries.length === 0) {
            this.releaseRebuildHeight()
            createEmptyState(this.containerEl, EMPTY_STATE_MESSAGES.noData, '📊')
            return
        }

        if (propertyIds.length === 0) {
            this.releaseRebuildHeight()
            createEmptyState(this.containerEl, EMPTY_STATE_MESSAGES.noProperties, '⚙️')
            return
        }

        // Grid settings always come from the view config (issue #189)
        this.gridSettings = readGridSettings(this.cfg)

        // Create control bar at the top (hidden when the user opted out)
        const hideControlBar = getBoolConfig(this.cfg, 'hideControlBar') ?? false
        this.previousHideControlBar = hideControlBar
        this.previousShowTrend = getBoolConfig(this.cfg, 'chartShowTrend') ?? true
        this.previousShowStreaks = getBoolConfig(this.cfg, 'heatmapShowStreaks') ?? true
        if (!hideControlBar) {
            createGridControls(
                this.containerEl,
                this.gridSettings,
                (change) => this.handleGridSettingsChange(change),
                {
                    onCreateOverlay: () => this.openCreateOverlayModal(),
                    onResetCardOrder: () => this.resetCardOrder(),
                    showResetOrder: manualOrder !== null
                }
            )
        }

        // Create grid container
        this.gridEl = this.containerEl.createDiv({ cls: 'lt-grid' })
        this.applyGridSettings()

        // Set up drag-and-drop reordering on the new grid
        this.dragController?.destroy()
        this.dragController = createDragReorderController(this.gridEl, {
            onReorder: (visibleOrder) => this.applyManualOrder(visibleOrder)
        })

        // Resolve date anchors for all entries (cache them for reuse)
        const anchorConfig = this.getDateAnchorConfig()
        const dateAnchors = this.dateAnchorService.resolveAllAnchors(entries, anchorConfig)
        this.cacheService.setDateAnchors(dateAnchors)

        // Filter entries based on time frame
        const timeFrameDateRange = getTimeFrameDateRange(this.gridSettings.timeFrame)
        const filteredEntries = this.filterEntriesByTimeFrame(
            entries,
            dateAnchors,
            timeFrameDateRange
        )

        // Check if any entries remain after filtering
        if (filteredEntries.length === 0) {
            this.releaseRebuildHeight()
            createEmptyState(this.gridEl, 'No data available for the selected time frame', '📅')
            return
        }

        // Clean up orphaned configs for properties that no longer exist
        const currentPropertyIds = new Set(propertyIds)
        this.columnConfigService.cleanupOrphanedConfigs(currentPropertyIds)

        this.viewDateRange = this.computeViewDateRange(filteredEntries, dateAnchors)

        // Use async batched rendering to prevent UI freezing
        this.renderCardsInBatches(effectiveOrder, filteredEntries, dateAnchors, renderCycle)
    }

    /**
     * Filter entries based on time frame using their date anchors.
     * Returns all entries if dateRange is null (AllTime).
     */
    private filterEntriesByTimeFrame(
        entries: BasesEntry[],
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>,
        dateRange: TimeFrameDateRange | null
    ): BasesEntry[] {
        if (!dateRange) {
            return entries
        }

        return entries.filter((entry) => {
            const anchor = dateAnchors.get(entry)
            if (!anchor) {
                // No date anchor - include it (entry will show with no date)
                return true
            }
            return isDateInTimeFrame(anchor.date, dateRange)
        })
    }

    /**
     * Compute the date span the given entries cover, from their date anchors.
     * Entries without an anchor are ignored; null when none has one.
     *
     * This span is what the *view* shows, so it is derived before any
     * per-property value filtering: a property that is only filled in some
     * days must still be charted across the whole period (issue #153).
     */
    private computeViewDateRange(
        entries: BasesEntry[],
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>
    ): VisualizationDateRange | null {
        let minDate: Date | null = null
        let maxDate: Date | null = null

        for (const entry of entries) {
            const anchor = dateAnchors.get(entry)
            if (!anchor) continue
            if (!minDate || anchor.date < minDate) minDate = anchor.date
            if (!maxDate || anchor.date > maxDate) maxDate = anchor.date
        }

        return minDate && maxDate ? { minDate, maxDate } : null
    }

    /**
     * Check if we can do an incremental update (structure unchanged, only data values changed)
     */
    private canDoIncrementalUpdate(
        entries: BasesEntry[],
        propertyIds: BasesPropertyId[],
        newOrderSignature: string
    ): boolean {
        // Can't do incremental if no existing visualizations
        if (this.visualizations.size === 0) return false

        // Can't do incremental if grid doesn't exist
        if (!this.gridEl) return false

        // Check if time frame has changed
        const currentTimeFrame =
            getEnumConfig(this.cfg, 'timeFrame', TIME_FRAME_OPTIONS) ?? TimeFrame.AllTime
        if (this.previousTimeFrame !== null && this.previousTimeFrame !== currentTimeFrame) {
            return false
        }

        // Check if the time granularity has changed (issue #146). Granularity
        // decides how entries are bucketed into periods, which is baked into
        // each visualization's config on the full re-render path only.
        const currentGranularity =
            getEnumConfig(this.cfg, 'granularity', TIME_GRANULARITY_OPTIONS) ??
            TimeGranularity.Daily
        if (this.previousGranularity !== null && this.previousGranularity !== currentGranularity) {
            return false
        }

        // Grid settings changed in the config (the .base file was edited, or
        // Bases reloaded it): re-read them and rebuild the control bar showing
        // them, rather than keep the in-memory copy (issue #189)
        if (!sameGridSettings(readGridSettings(this.cfg), this.gridSettings)) {
            return false
        }

        // The control bar is built in the full re-render path, so toggling its
        // visibility from the view settings panel must invalidate the fast path.
        const currentHideControlBar = getBoolConfig(this.cfg, 'hideControlBar') ?? false
        if (
            this.previousHideControlBar !== null &&
            this.previousHideControlBar !== currentHideControlBar
        ) {
            return false
        }

        // Trend/streak display toggles only take effect when visualization
        // configs are rebuilt, which happens on the full re-render path
        const currentShowTrend = getBoolConfig(this.cfg, 'chartShowTrend') ?? true
        if (this.previousShowTrend !== null && this.previousShowTrend !== currentShowTrend) {
            return false
        }
        const currentShowStreaks = getBoolConfig(this.cfg, 'heatmapShowStreaks') ?? true
        if (this.previousShowStreaks !== null && this.previousShowStreaks !== currentShowStreaks) {
            return false
        }

        // Card order changed (drag-drop, or reset, or property/overlay added/removed
        // in a way that shifts the order) — needs a full re-render so the DOM
        // matches the new sequence.
        if (
            this.previousOrderSignature !== null &&
            this.previousOrderSignature !== newOrderSignature
        ) {
            return false
        }

        // Build set of property IDs that have existing visualizations
        const existingPropertyIds = new Set<BasesPropertyId>()
        for (const viz of this.visualizations.values()) {
            existingPropertyIds.add(viz.propertyId)
        }

        // Check if any properties were removed (existing visualizations not in new propertyIds)
        const propertyIdSet = new Set(propertyIds)
        for (const existingPropertyId of existingPropertyIds) {
            if (!propertyIdSet.has(existingPropertyId)) {
                // Property was removed - need full refresh to remove its card
                return false
            }
        }

        // Check if there are new properties that don't have visualizations yet
        // or if visualization type/count has changed
        for (const propertyId of propertyIds) {
            if (!existingPropertyIds.has(propertyId)) {
                // New property added - need full refresh to create its card
                return false
            }

            // Check if visualization count or type has changed for this property
            const displayName = this.config.getDisplayName(propertyId)
            const effectiveConfigs = this.columnConfigService.getEffectiveConfigs(
                propertyId,
                displayName
            )

            // Count existing visualizations for this property
            let existingVizCount = 0
            for (const [vizId, viz] of this.visualizations) {
                if (viz.propertyId === propertyId) {
                    existingVizCount++
                    // Check if type changed
                    const currentType = this.visualizationTypes.get(vizId)
                    const newConfig = effectiveConfigs.find((ec) => ec.config.id === vizId)
                    if (
                        newConfig &&
                        currentType &&
                        currentType !== newConfig.config.visualizationType
                    ) {
                        return false
                    }
                }
            }

            // Check if visualization count changed
            if (effectiveConfigs.length !== existingVizCount) {
                return false
            }

            if (effectiveConfigs.length === 0 && existingVizCount > 0) {
                // Property had a visualization but no longer has a config
                return false
            }

            // Check if showEmptyValues setting has changed (check first viz for property)
            const firstVizId = Array.from(this.visualizations.entries()).find(
                ([_, v]) => v.propertyId === propertyId
            )?.[0]
            if (firstVizId) {
                const currentShowEmptyValues = this.visualizationShowEmptyValues.get(firstVizId)
                const newShowEmptyValues = this.getShowEmptyValues()
                if (
                    currentShowEmptyValues !== undefined &&
                    currentShowEmptyValues !== newShowEmptyValues
                ) {
                    return false
                }
            }
        }

        // Check if overlay configs have changed
        const overlayConfigs = this.columnConfigService.getOverlayConfigsArray()
        const existingOverlayIds = new Set<string>()

        // Find existing overlay visualizations
        for (const [vizId] of this.visualizations) {
            // Check if this visualization ID matches an overlay
            const isOverlay = overlayConfigs.some((oc) => oc.id === vizId)
            if (isOverlay) {
                existingOverlayIds.add(vizId)
            }
        }

        // Check for new overlays that need to be rendered
        for (const overlayConfig of overlayConfigs) {
            if (!this.visualizations.has(overlayConfig.id)) {
                // New overlay - need full refresh
                return false
            }
        }

        // Check for removed overlays
        for (const existingOverlayId of existingOverlayIds) {
            const stillExists = overlayConfigs.some((oc) => oc.id === existingOverlayId)
            if (!stillExists) {
                // Overlay was removed - need full refresh
                return false
            }
        }

        // If we have visualizations and entries, we can try incremental
        return entries.length > 0 && this.visualizations.size > 0
    }

    /**
     * Perform incremental update - update existing visualizations with new data.
     *
     * Skips visualizations whose data is still in the cache: `startRenderCycle`
     * already cleared the cache for any property whose entries changed, so a
     * cache hit here means the data hasn't changed and the chart is already
     * up to date. This avoids needlessly re-aggregating and re-drawing every
     * chart on spurious `onDataUpdated` calls (e.g., after a drag-drop reorder
     * triggers `config.set('manualOrder', ...)`).
     *
     * Overlay visualizations are skipped here too — their `propertyId` is the
     * overlay's UUID, which doesn't map to any frontmatter property, so the
     * per-property `createDataPoints` flow doesn't apply. Overlays are
     * re-rendered when the structure changes (which forces the full-render
     * path, not this one).
     */
    private performIncrementalUpdate(entries: BasesEntry[]): void {
        // Get date anchors (use cache)
        let dateAnchors = this.cacheService.getDateAnchors()
        if (!dateAnchors) {
            const anchorConfig = this.getDateAnchorConfig()
            dateAnchors = this.dateAnchorService.resolveAllAnchors(entries, anchorConfig)
            this.cacheService.setDateAnchors(dateAnchors)
        }

        // Get showEmptyValues setting
        const showEmptyValues = this.getShowEmptyValues()

        const overlayIds = new Set<string>(
            this.columnConfigService.getOverlayConfigsArray().map((o) => o.id)
        )

        // Determine which visualizations actually need to be updated.
        const stale: Array<{
            propertyId: BasesPropertyId
            propertyDisplayName: string
            visualization: BaseVisualization
        }> = []
        for (const viz of this.visualizations.values()) {
            // Overlays are managed by the full re-render path, not here.
            if (overlayIds.has(String(viz.propertyId))) continue

            // Cache hit = entries unchanged since the cache was populated, so
            // the chart is already showing the right data. Skip.
            const cached = this.cacheService.getDataPoints(viz.propertyId)
            if (cached) continue

            stale.push(viz)
        }

        if (stale.length === 0) return

        // Only compute the filtered entries once, and only if we actually
        // have work to do (this is non-trivial for large vaults).
        const currentTimeFrame =
            getEnumConfig(this.cfg, 'timeFrame', TIME_FRAME_OPTIONS) ?? TimeFrame.AllTime
        const timeFrameDateRange = getTimeFrameDateRange(currentTimeFrame)
        const filteredEntries = this.filterEntriesByTimeFrame(
            entries,
            dateAnchors,
            timeFrameDateRange
        )

        this.viewDateRange = this.computeViewDateRange(filteredEntries, dateAnchors)

        for (const viz of stale) {
            const propertyDefinition = this.findPropertyDefinition(viz.propertyId)

            const dataPoints = this.aggregationService.createDataPoints(
                filteredEntries,
                viz.propertyId,
                viz.propertyDisplayName,
                propertyDefinition,
                dateAnchors,
                showEmptyValues
            )
            this.cacheService.setDataPoints(viz.propertyId, dataPoints)
            viz.visualization.setViewDateRange(this.viewDateRange)
            viz.visualization.update(dataPoints)

            this.restoreDragHandle(viz)
        }
    }

    /**
     * An update can draw the whole card again, which removes the drag handle
     * attached at render time: put it back (issue #231)
     */
    private restoreDragHandle(viz: VisualizationEntry): void {
        this.dragController?.attachHandle(viz.visualization.getCardElement(), {
            kind: 'property',
            id: viz.propertyId
        })
    }

    /**
     * Render cards (property visualizations + overlay charts) asynchronously
     * in batches to prevent UI freezing. The order is determined by the
     * effective order computed in `onDataUpdated` (manual order merged with
     * any newly added items appended at the end).
     *
     * A skeleton placeholder is laid out for every pending card first (issue
     * #135), so the dashboard's shape appears on the first frame and each
     * skeleton is swapped for its real card as the batches progress, instead of
     * the whole grid appearing at once at the end.
     */
    private renderCardsInBatches(
        orderedCards: OrderedCardItem[],
        entries: BasesEntry[],
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>,
        renderCycle: number
    ): void {
        const gridEl = this.gridEl
        if (!gridEl) return

        let index = 0
        const skeletons = this.renderSkeletonCards(gridEl, this.countExpectedCards(orderedCards))

        /**
         * Move whatever the last card render appended (cards land at the end of
         * the grid) in front of the remaining skeletons, and retire one skeleton
         * per rendered card so the grid keeps growing from the top without
         * shifting what is already visible.
         */
        const promoteRenderedCards = (childCountBefore: number): void => {
            const appended = Array.from(gridEl.children).slice(childCountBefore)
            const anchor = skeletons[0] ?? null

            for (const card of appended) {
                gridEl.insertBefore(card, anchor)
            }

            for (const retired of skeletons.splice(0, appended.length)) {
                retired.remove()
            }
        }

        const renderBatch = (): void => {
            // Check if this render cycle is still current
            if (renderCycle !== this.currentRenderCycle) {
                return
            }

            const batchEnd = Math.min(index + RENDER_BATCH_SIZE, orderedCards.length)

            // Render a batch of cards
            for (; index < batchEnd; index++) {
                const item = orderedCards[index]
                if (!item) continue

                const childCountBefore = gridEl.children.length

                if (item.kind === 'property') {
                    this.renderPropertyCard(item.id, entries, dateAnchors)
                } else {
                    const overlayConfig = this.columnConfigService.getOverlayConfig(item.id)
                    if (overlayConfig) {
                        this.renderOverlayCard(overlayConfig, entries, dateAnchors)
                    }
                }

                promoteRenderedCards(childCountBefore)
            }

            // Schedule next batch if more items to render
            if (index < orderedCards.length) {
                this.pendingRenderFrame = window.requestAnimationFrame(renderBatch)
            } else {
                this.pendingRenderFrame = null
                // Drop any skeletons left over (items that render no card, e.g.
                // properties hidden by an overlay)
                for (const skeleton of skeletons) {
                    skeleton.remove()
                }
                skeletons.length = 0
                // All cards rendered — release the reserved height.
                this.releaseRebuildHeight()
            }
        }

        // Start rendering
        this.pendingRenderFrame = window.requestAnimationFrame(renderBatch)
    }

    /**
     * How many cards the ordered items will actually render (issue #135), so
     * the skeleton layout matches the final grid instead of assuming one card
     * per item: a property can hold several visualizations, or none when it is
     * hidden by an overlay.
     */
    private countExpectedCards(orderedCards: OrderedCardItem[]): number {
        let count = 0

        for (const item of orderedCards) {
            if (item.kind === 'overlay') {
                if (this.columnConfigService.getOverlayConfig(item.id)) count++
                continue
            }

            if (this.columnConfigService.shouldHideIndividualVisualization(item.id)) continue

            const effectiveConfigs = this.columnConfigService.getEffectiveConfigs(
                item.id,
                this.config.getDisplayName(item.id)
            )
            // Unconfigured properties still render one card (the config card)
            count += Math.max(1, effectiveConfigs.length)
        }

        return count
    }

    /**
     * Lay out `count` skeleton placeholders in the grid (issue #135).
     * They are plain, non-interactive cards: no data, no listeners.
     */
    private renderSkeletonCards(gridEl: HTMLElement, count: number): HTMLElement[] {
        const skeletons: HTMLElement[] = []

        for (let i = 0; i < count; i++) {
            const skeletonEl = gridEl.createDiv({
                cls: 'lt-card lt-card--skeleton',
                attr: { 'aria-hidden': 'true' }
            })
            skeletonEl.createDiv({ cls: 'lt-skeleton-line lt-skeleton-line--title' })
            skeletonEl.createDiv({ cls: 'lt-skeleton-body' })
            skeletons.push(skeletonEl)
        }

        return skeletons
    }

    /**
     * Render a single property card (one or more configured visualizations,
     * or the unconfigured-property config card). Extracted from the render
     * loop so it can be called from `renderCardsInBatches` for both property
     * and overlay items.
     */
    private renderPropertyCard(
        propertyId: BasesPropertyId,
        entries: BasesEntry[],
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>
    ): void {
        const displayName = this.config.getDisplayName(propertyId)
        const effectiveConfigs = this.columnConfigService.getEffectiveConfigs(
            propertyId,
            displayName
        )

        if (effectiveConfigs.length > 0) {
            const showEmptyValues = this.getShowEmptyValues()
            const propertyDefinition = this.findPropertyDefinition(propertyId)

            const dataPoints = this.aggregationService.createDataPoints(
                entries,
                propertyId,
                displayName,
                propertyDefinition,
                dateAnchors,
                showEmptyValues
            )
            this.cacheService.setDataPoints(propertyId, dataPoints)

            // Check if individual visualizations should be hidden (property is in an overlay)
            const shouldHideIndividual =
                this.columnConfigService.shouldHideIndividualVisualization(propertyId)

            // Render all visualizations for this property (unless hidden by overlay)
            if (!shouldHideIndividual) {
                for (const effectiveConfig of effectiveConfigs) {
                    this.renderConfiguredColumn(
                        effectiveConfig.config,
                        displayName,
                        dataPoints,
                        effectiveConfigs.length > 1 // canRemove: only if multiple visualizations
                    )
                }
            }
        } else {
            // No configuration - show config card (unless property is in an overlay with hidden individuals)
            const shouldHideIndividual =
                this.columnConfigService.shouldHideIndividualVisualization(propertyId)
            if (!shouldHideIndividual) {
                this.renderUnconfiguredColumn(propertyId, displayName)
            }
        }
    }

    /**
     * Reserve the previous content height so the layout doesn't collapse while
     * cards rebuild. Call right after emptying the container on the full
     * re-render path. Progress itself is shown by the skeleton cards the grid
     * lays out immediately (issue #135), so no overlay spinner is needed.
     */
    private reserveRebuildHeight(reservedHeight: number): void {
        if (reservedHeight > 0) {
            setCssProps(this.containerEl, { minHeight: reservedHeight })
        }
    }

    /**
     * Release the height reserved for the rebuild.
     */
    private releaseRebuildHeight(): void {
        setCssProps(this.containerEl, { minHeight: '' })
    }

    /**
     * Cancel any pending async render
     */
    private cancelPendingRender(): void {
        if (this.pendingRenderFrame !== null) {
            window.cancelAnimationFrame(this.pendingRenderFrame)
            this.pendingRenderFrame = null
        }
    }

    /**
     * Render a single overlay card
     */
    private renderOverlayCard(
        overlayConfig: OverlayVisualizationConfig,
        entries: BasesEntry[],
        dateAnchors: Map<BasesEntry, ResolvedDateAnchor | null>
    ): void {
        if (!this.gridEl) return

        // Gather data for all properties in the overlay
        const propertiesData: OverlayPropertyData[] = []
        const showEmptyValues = this.getShowEmptyValues()

        for (const propertyId of overlayConfig.propertyIds) {
            const displayName = this.config.getDisplayName(propertyId)

            // Try to get cached data points first
            let dataPoints = this.cacheService.getDataPoints(propertyId)

            if (!dataPoints) {
                // Create data points if not cached
                const propertyDefinition = this.findPropertyDefinition(propertyId)

                dataPoints = this.aggregationService.createDataPoints(
                    entries,
                    propertyId,
                    displayName,
                    propertyDefinition,
                    dateAnchors,
                    showEmptyValues
                )
            }

            propertiesData.push({
                propertyId,
                displayName,
                dataPoints
            })
        }

        // Skip if no data
        if (propertiesData.length === 0) return

        // Get granularity from view config
        const granularity =
            getEnumConfig(this.cfg, 'granularity', TIME_GRANULARITY_OPTIONS) ??
            TimeGranularity.Daily

        // Range charts read exactly two properties: start and end (issue #81)
        const isRangeChart = overlayConfig.visualizationType === VisualizationType.RangeChart
        const rangeChartData =
            isRangeChart && propertiesData.length >= 2
                ? aggregateForRangeChart(
                      propertiesData[0]!,
                      propertiesData[1]!,
                      overlayConfig.displayName,
                      granularity
                  )
                : null

        // Aggregate data for the overlay chart
        const chartData = isRangeChart
            ? null
            : this.aggregationService.aggregateForOverlayChart(
                  propertiesData,
                  overlayConfig.displayName,
                  granularity,
                  overlayConfig.aggregationMethod
              )

        // Create the card element
        const cardEl = this.gridEl.createDiv({
            cls: 'lt-card lt-card--overlay',
            attr: {
                'data-overlay-id': overlayConfig.id,
                [DATA_ATTR_FULL.PROPERTY_ID]: overlayConfig.id,
                // Overlays are independent visualizations; their overlay ID is
                // also their visualization ID, which is what maximize keys on.
                [DATA_ATTR_VISUALIZATION_ID]: overlayConfig.id
            }
        })

        // Add context menu and touch handlers for overlay
        this.setupOverlayCardEventHandlers(cardEl, overlayConfig)

        // Create a ColumnVisualizationConfig for the overlay
        // Use overlay ID as propertyId since overlays are independent visualizations
        const overlayColumnConfig: ColumnVisualizationConfig = {
            propertyId: overlayIdToPropertyId(overlayConfig.id),
            id: overlayConfig.id,
            visualizationType: overlayConfig.visualizationType,
            displayName: overlayConfig.displayName,
            configuredAt: overlayConfig.configuredAt,
            scale: overlayConfig.scale,
            colorScheme: overlayConfig.colorScheme,
            aggregationMethod: overlayConfig.aggregationMethod,
            valueFormat: overlayConfig.valueFormat,
            outliers: overlayConfig.outliers
        }

        // Get chart config using the standard helper
        const chartConfig: ChartConfig = getVisualizationConfig(
            overlayConfig.visualizationType,
            overlayColumnConfig,
            this.cfg
        ) as ChartConfig

        // Enable legend for overlay charts (show property names). A range
        // chart has one dataset whose start/end names live in the tooltip, so
        // its legend stays off (issue #81)
        chartConfig.showLegend = !isRangeChart

        // Only range charts can reverse their y-axis
        chartConfig.reverseYAxis = overlayReversesYAxis(overlayConfig)

        // Create chart visualization with overlay reference lines
        const visualization = new ChartVisualization(
            cardEl,
            this.plugin.app,
            overlayIdToPropertyId(overlayConfig.id),
            overlayConfig.displayName,
            chartConfig,
            overlayConfig.referenceLines
        )

        // Wire up maximize callback (using overlay ID, which is this card's visualization ID)
        visualization.setMaximizeCallback((maximize) => {
            this.maximizeService.handleMaximizeToggle(overlayConfig.id, maximize)
        })

        // Wire up pinning (issue #123)
        const pinItem: OrderedCardItem = { kind: 'overlay', id: overlayConfig.id }
        visualization.setPinCallback(() => this.toggleCardPin(pinItem))
        visualization.setPinned(isCardPinned(this.pinnedCards, pinItem))

        // Set animation duration from plugin settings
        visualization.setAnimationDuration(this.plugin.settings.animationDuration)

        // Render with the pre-aggregated chart data
        if (rangeChartData) {
            visualization.renderRangeChartData(rangeChartData)
        } else if (chartData) {
            visualization.renderChartData(chartData)
        }

        // Attach the drag handle AFTER render — renderChartData calls
        // `this.containerEl.empty()` internally and would wipe the handle if
        // we attached it before.
        this.dragController?.attachHandle(cardEl, {
            kind: 'overlay',
            id: overlayConfig.id
        })

        // Store in visualizations map using overlay ID
        // Use overlay ID as propertyId for maximize functionality (overlays are independent visualizations)
        this.visualizations.set(overlayConfig.id, {
            propertyId: overlayIdToPropertyId(overlayConfig.id),
            propertyDisplayName: overlayConfig.displayName,
            visualization
        })
    }

    /**
     * Render a configured column with its visualization
     * @param canRemove - Whether the visualization can be removed (true when property has 2+ visualizations)
     */
    private renderConfiguredColumn(
        columnConfig: ColumnVisualizationConfig,
        displayName: string,
        dataPoints: VisualizationDataPoint[],
        canRemove: boolean
    ): void {
        if (!this.gridEl) return

        const cardEl = this.gridEl.createDiv({
            cls: 'lt-card',
            attr: {
                [DATA_ATTR_FULL.PROPERTY_ID]: columnConfig.propertyId,
                [DATA_ATTR_VISUALIZATION_ID]: columnConfig.id
            }
        })

        // Add context menu and touch handlers
        this.setupCardEventHandlers(
            cardEl,
            columnConfig.propertyId,
            columnConfig.id,
            displayName,
            canRemove
        )

        // Create visualization, titled with the card's own name when it has
        // one (3.4.0)
        const visualization = this.createVisualization(
            cardEl,
            columnConfig,
            resolveCardTitle(columnConfig.title, displayName)
        )

        // Wire up maximize callback (using visualization ID)
        visualization.setMaximizeCallback((maximize) => {
            this.maximizeService.handleMaximizeToggle(columnConfig.id, maximize)
        })

        // Wire up pinning (issue #123)
        const pinItem: OrderedCardItem = { kind: 'property', id: columnConfig.propertyId }
        visualization.setPinCallback(() => this.toggleCardPin(pinItem))
        visualization.setPinned(isCardPinned(this.pinnedCards, pinItem))

        // Set animation duration from plugin settings
        visualization.setAnimationDuration(this.plugin.settings.animationDuration)

        // Tell time-based visualizations which period the view covers, so they
        // span it even when this property has no value in parts of it (#153)
        visualization.setViewDateRange(this.viewDateRange)

        // Render and store by visualization ID
        visualization.render(dataPoints)

        // Attach the drag handle AFTER render() — every visualization calls
        // `this.containerEl.empty()` as its first step, which would wipe the
        // handle if we attached it earlier. Same applies to the overlay
        // render path below.
        this.dragController?.attachHandle(cardEl, {
            kind: 'property',
            id: columnConfig.propertyId
        })

        this.visualizations.set(columnConfig.id, {
            propertyId: columnConfig.propertyId,
            propertyDisplayName: displayName,
            visualization
        })
        this.visualizationTypes.set(columnConfig.id, columnConfig.visualizationType)
        this.visualizationShowEmptyValues.set(columnConfig.id, this.getShowEmptyValues())
    }

    /**
     * Apply a per-card configuration change (color, scale, aggregation, moving
     * average, reference line, heatmap options). Rebuilds just the affected
     * card in place when possible so the rest of the dashboard stays put and
     * doesn't flicker; falls back to a full re-render otherwise.
     */
    private applyConfigChange(
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string
    ): void {
        if (this.rebuildVisualizationCard(propertyId, visualizationId, displayName)) {
            return
        }
        // Couldn't isolate the card — force the full path so the config change
        // is still picked up (the incremental path ignores config-only changes).
        this.forceFullRender = true
        this.onDataUpdated()
    }

    /**
     * Rebuild a single visualization card in place after a config change,
     * recreating the visualization with its fresh config while leaving every
     * other card untouched. Data points are config-independent, so the cached
     * points are reused. Returns false (caller falls back to a full re-render)
     * when the card can't be safely isolated — the property has multiple
     * visualizations, is hidden by an overlay, or its card isn't in the DOM.
     */
    private rebuildVisualizationCard(
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string
    ): boolean {
        if (!this.gridEl) return false

        // Only the single-visualization case is safe to swap in place.
        const effectiveConfigs = this.columnConfigService.getEffectiveConfigs(
            propertyId,
            displayName
        )
        if (effectiveConfigs.length !== 1) return false
        if (this.columnConfigService.shouldHideIndividualVisualization(propertyId)) return false

        const newConfig = effectiveConfigs[0]?.config
        if (!newConfig) return false

        // Locate the existing card by its current visualization id (UUIDs are
        // selector-safe). Preset-derived ids are ephemeral and won't match the
        // rendered card — that case falls back to a full re-render.
        const oldCard = this.gridEl.querySelector<HTMLElement>(
            `[${DATA_ATTR_VISUALIZATION_ID}="${visualizationId}"]`
        )
        if (!oldCard) return false

        // Reuse cached data points; recompute them if the cache was cleared.
        let dataPoints = this.cacheService.getDataPoints(propertyId)
        if (!dataPoints) {
            const entries = this.data.data
            let dateAnchors = this.cacheService.getDateAnchors()
            if (!dateAnchors) {
                dateAnchors = this.dateAnchorService.resolveAllAnchors(
                    entries,
                    this.getDateAnchorConfig()
                )
                this.cacheService.setDateAnchors(dateAnchors)
            }
            const timeFrame =
                getEnumConfig(this.cfg, 'timeFrame', TIME_FRAME_OPTIONS) ?? TimeFrame.AllTime
            const filteredEntries = this.filterEntriesByTimeFrame(
                entries,
                dateAnchors,
                getTimeFrameDateRange(timeFrame)
            )
            dataPoints = this.aggregationService.createDataPoints(
                filteredEntries,
                propertyId,
                displayName,
                this.findPropertyDefinition(propertyId),
                dateAnchors,
                this.getShowEmptyValues()
            )
            this.cacheService.setDataPoints(propertyId, dataPoints)
            this.viewDateRange = this.computeViewDateRange(filteredEntries, dateAnchors)
        }

        // Tear down the old visualization instance and its tracking entries.
        const existing = this.visualizations.get(visualizationId)
        existing?.visualization.destroy()
        this.visualizations.delete(visualizationId)
        this.visualizationTypes.delete(visualizationId)
        this.visualizationShowEmptyValues.delete(visualizationId)

        // Build the replacement card and swap it into the same DOM position so
        // surrounding cards don't move.
        const cardEl = createDiv({
            cls: 'lt-card',
            attr: {
                [DATA_ATTR_FULL.PROPERTY_ID]: newConfig.propertyId,
                [DATA_ATTR_VISUALIZATION_ID]: newConfig.id
            }
        })
        oldCard.replaceWith(cardEl)

        this.setupCardEventHandlers(cardEl, newConfig.propertyId, newConfig.id, displayName, false)

        const visualization = this.createVisualization(
            cardEl,
            newConfig,
            resolveCardTitle(newConfig.title, displayName)
        )
        visualization.setMaximizeCallback((maximize) => {
            this.maximizeService.handleMaximizeToggle(newConfig.id, maximize)
        })
        // Keep the pin control alive across in-place rebuilds (issue #123)
        const pinItem: OrderedCardItem = { kind: 'property', id: newConfig.propertyId }
        visualization.setPinCallback(() => this.toggleCardPin(pinItem))
        visualization.setPinned(isCardPinned(this.pinnedCards, pinItem))
        visualization.setAnimationDuration(this.plugin.settings.animationDuration)
        visualization.render(dataPoints)
        this.dragController?.attachHandle(cardEl, { kind: 'property', id: newConfig.propertyId })

        this.visualizations.set(newConfig.id, {
            propertyId: newConfig.propertyId,
            propertyDisplayName: displayName,
            visualization
        })
        this.visualizationTypes.set(newConfig.id, newConfig.visualizationType)
        this.visualizationShowEmptyValues.set(newConfig.id, this.getShowEmptyValues())

        return true
    }

    /**
     * Setup event handlers for card (context menu, touch)
     * Passes visualization ID and canRemove for context menu
     */
    private setupCardEventHandlers(
        cardEl: HTMLElement,
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string,
        canRemove: boolean
    ): void {
        this.attachLongTouchMenu(cardEl, (event) => {
            this.handleCardContextMenu(event, propertyId, visualizationId, displayName, canRemove)
        })
    }

    /**
     * Setup event handlers for overlay card (context menu, touch)
     */
    private setupOverlayCardEventHandlers(
        cardEl: HTMLElement,
        overlayConfig: OverlayVisualizationConfig
    ): void {
        this.attachLongTouchMenu(cardEl, (event) => {
            this.handleOverlayContextMenu(event, overlayConfig)
        })
    }

    /**
     * Wire right-click and long-press (touch) on a card to open a context menu.
     * Shared by property and overlay cards. The long press is cancelled if the
     * finger moves more than a few pixels, so it doesn't fight with scrolling.
     */
    private attachLongTouchMenu(
        cardEl: HTMLElement,
        onMenu: (event: MouseEvent | TouchEvent) => void
    ): void {
        let longTouchTimer: number | null = null
        let touchStartPos: { x: number; y: number } | null = null

        const cancelTimer = (): void => {
            if (longTouchTimer) {
                window.clearTimeout(longTouchTimer)
                longTouchTimer = null
            }
        }

        cardEl.addEventListener('contextmenu', (event) => {
            event.preventDefault()
            onMenu(event)
        })

        cardEl.addEventListener('touchstart', (event) => {
            // A heatmap day with its own menu (fill in) times its own long
            // press: two menus must not open for one press. An empty day the
            // grid draws without an element is marked on the touch instead
            if (
                isOwnMenuTouch(event) ||
                getEventElement(event.target)?.closest(OWN_MENU_TARGET_SELECTOR)
            ) {
                return
            }
            const touch = event.touches[0]
            if (touch) {
                touchStartPos = { x: touch.clientX, y: touch.clientY }
                longTouchTimer = window.setTimeout(() => {
                    event.preventDefault()
                    onMenu(event)
                }, LONG_PRESS_MS)
            }
        })

        cardEl.addEventListener('touchmove', (event) => {
            // Cancel long touch if finger moves too much
            if (longTouchTimer && touchStartPos) {
                const touch = event.touches[0]
                if (touch) {
                    const dx = Math.abs(touch.clientX - touchStartPos.x)
                    const dy = Math.abs(touch.clientY - touchStartPos.y)
                    if (dx > LONG_PRESS_MOVE_CANCEL_PX || dy > LONG_PRESS_MOVE_CANCEL_PX) {
                        cancelTimer()
                    }
                }
            }
        })

        cardEl.addEventListener('touchend', () => {
            cancelTimer()
            touchStartPos = null
        })

        cardEl.addEventListener('touchcancel', () => {
            cancelTimer()
            touchStartPos = null
        })
    }

    /**
     * Handle context menu for overlay cards - opens the edit modal
     */
    /**
     * Export the current chart canvas as a PNG into the attachment folder
     * (issue #102)
     */
    private async exportVisualizationImage(
        visualizationId: string,
        displayName: string
    ): Promise<void> {
        const entry = this.visualizations.get(visualizationId)
        const visualization = entry?.visualization

        if (!(visualization instanceof ChartVisualization)) {
            new Notice('Image export is only available for chart visualizations')
            return
        }

        const dataUrl = visualization.getImageDataUrl()
        if (!dataUrl) {
            new Notice('Nothing to export yet')
            return
        }

        try {
            const path = await this.app.fileManager.getAvailablePathForAttachment(
                `${sanitizeFilename(displayName)}.png`
            )
            const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
            await this.app.vault.createBinary(path, base64ToArrayBuffer(base64))
            new Notice(`Chart image exported to ${path}`)
        } catch (error) {
            log('Failed to export chart image', 'error', error)
            new Notice('Failed to export chart image')
        }
    }

    /**
     * Export the currently displayed data as a CSV into the attachment
     * folder (issue #102)
     */
    private async exportVisualizationCsv(
        visualizationId: string,
        displayName: string
    ): Promise<void> {
        const entry = this.visualizations.get(visualizationId)
        const table = entry?.visualization.getExportData()

        if (!table || table.rows.length === 0) {
            new Notice('No data to export')
            return
        }

        try {
            const path = await this.app.fileManager.getAvailablePathForAttachment(
                `${sanitizeFilename(displayName)}.csv`
            )
            await this.app.vault.create(path, toCsv(table.headers, table.rows))
            new Notice(`Data exported to ${path}`)
        } catch (error) {
            log('Failed to export CSV', 'error', error)
            new Notice('Failed to export CSV')
        }
    }

    private handleOverlayContextMenu(
        _event: MouseEvent | TouchEvent,
        overlayConfig: OverlayVisualizationConfig
    ): void {
        // Gather all available properties
        const propertyIds = this.config.getOrder()
        const availableProperties: EditableProperty[] = []

        for (const propId of propertyIds) {
            const displayName = this.config.getDisplayName(propId)
            availableProperties.push({
                id: propId,
                displayName
            })
        }

        // Open the overlay edit modal
        new OverlayEditModal(this.plugin, overlayConfig, availableProperties, {
            onSave: (result) => {
                // Update the overlay config with new values
                this.columnConfigService.updateOverlayConfig(
                    overlayConfig.id,
                    overlayUpdateFromEditResult(result)
                )
                // Overlays only change on the full path: the incremental one
                // re-aggregates against the existing configs and would show
                // the edit (format, outliers, aggregation, reference lines)
                // only after the Base is reopened
                this.forceFullRender = true
                this.onDataUpdated()
            },
            onDelete: () => {
                this.columnConfigService.deleteOverlayConfig(overlayConfig.id)
                this.forceFullRender = true
                this.onDataUpdated()
            }
        }).open()
    }

    /**
     * Open the create overlay modal from the control bar
     */
    private openCreateOverlayModal(): void {
        // Gather all available properties for selection
        const propertyIds = this.config.getOrder()
        const availableProperties: SelectableProperty[] = []

        for (const propId of propertyIds) {
            const displayName = this.config.getDisplayName(propId)
            availableProperties.push({
                id: propId,
                displayName
            })
        }

        // No properties pre-selected when opening from control bar
        const preSelectedIds: BasesPropertyId[] = []

        // Open property selection modal
        new PropertySelectionModal(this.plugin, availableProperties, preSelectedIds, (result) => {
            // Create overlay with selected properties
            this.columnConfigService.createOverlayConfig(
                result.propertyIds,
                result.visualizationType,
                result.displayName
            )
            this.onDataUpdated()
        }).open()
    }

    /**
     * Create a visualization instance based on type
     */
    private createVisualization(
        cardEl: HTMLElement,
        columnConfig: ColumnVisualizationConfig,
        displayName: string
    ): BaseVisualization {
        const vizConfig = getVisualizationConfig(
            columnConfig.visualizationType,
            columnConfig,
            this.cfg,
            // Carries polarity (#21) and the emoji mapping (#22), both of which
            // live on the property definition rather than the view
            this.findPropertyDefinition(columnConfig.propertyId)
        )

        switch (columnConfig.visualizationType) {
            case VisualizationType.Heatmap:
                return this.createHeatmap(cardEl, columnConfig, displayName, vizConfig)

            case VisualizationType.LineChart:
            case VisualizationType.BarChart:
            case VisualizationType.AreaChart:
            case VisualizationType.PieChart:
            case VisualizationType.DoughnutChart:
            case VisualizationType.RadarChart:
            case VisualizationType.PolarAreaChart:
            case VisualizationType.ScatterChart:
            case VisualizationType.BubbleChart:
                return new ChartVisualization(
                    cardEl,
                    this.app,
                    columnConfig.propertyId,
                    displayName,
                    vizConfig as ChartConfig
                )

            case VisualizationType.TagCloud:
                return new TagCloudVisualization(
                    cardEl,
                    this.app,
                    columnConfig.propertyId,
                    displayName,
                    vizConfig as TagCloudConfig
                )

            case VisualizationType.Timeline:
                return new TimelineVisualization(
                    cardEl,
                    this.app,
                    columnConfig.propertyId,
                    displayName,
                    vizConfig
                )

            case VisualizationType.Progress:
                return new ProgressVisualization(
                    cardEl,
                    this.app,
                    columnConfig.propertyId,
                    displayName,
                    vizConfig
                )

            default:
                // Fallback to heatmap
                return this.createHeatmap(cardEl, columnConfig, displayName, vizConfig)
        }
    }

    /**
     * A heatmap whose days open quick add for their date and its property
     */
    private createHeatmap(
        cardEl: HTMLElement,
        columnConfig: ColumnVisualizationConfig,
        displayName: string,
        vizConfig: VisualizationConfig
    ): HeatmapVisualization {
        const heatmap = new HeatmapVisualization(
            cardEl,
            this.app,
            columnConfig.propertyId,
            displayName,
            vizConfig as HeatmapConfig
        )
        // Filled in one property at a time: the one this heatmap shows. A
        // property without a definition has no editor, so it is not offered.
        const definition = this.findPropertyDefinition(columnConfig.propertyId)
        if (definition) {
            heatmap.setFillDayCallback((date) =>
                new QuickAddModal(this.plugin, date, definition.name).open()
            )
        }
        return heatmap
    }

    /**
     * Handle context menu on a card
     * Fetches fresh config from service to ensure menu shows current state
     */
    private handleCardContextMenu(
        event: MouseEvent | TouchEvent,
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string,
        canRemove: boolean
    ): void {
        // Fetch current config from service to ensure we show latest state
        const config = this.columnConfigService.getVisualizationConfig(propertyId, visualizationId)

        // If no local config, try to get from preset
        const effectiveConfig = config
            ? { config, isFromPreset: false }
            : this.columnConfigService.getEffectiveConfig(propertyId, displayName)

        if (!effectiveConfig) {
            // No config found - shouldn't happen for configured columns
            return
        }

        const { config: vizConfig, isFromPreset } = effectiveConfig
        const isMaximized = this.maximizeService.isMaximized(visualizationId)

        // List-valued properties take a different aggregation path, which plots
        // one 0/1 presence dataset per value and applies neither the moving
        // average nor the running total. Offering those options there would show
        // a control that silently does nothing. Uncached points fall back to
        // offering them, which is the previous behavior.
        const cachedPoints = this.cacheService.getDataPoints(propertyId)
        const hasListValues = cachedPoints
            ? this.aggregationService.hasListData(cachedPoints)
            : false

        // Get visualization config for heatmap-specific overrides
        const heatmapConfig: HeatmapMenuConfig | undefined =
            vizConfig.visualizationType === VisualizationType.Heatmap
                ? {
                      cellSize: vizConfig.heatmapCellSize,
                      showMonthLabels: vizConfig.heatmapShowMonthLabels,
                      showDayLabels: vizConfig.heatmapShowDayLabels
                  }
                : undefined

        showCardContextMenu(
            event,
            vizConfig.visualizationType,
            vizConfig.scale,
            vizConfig.colorScheme,
            heatmapConfig,
            vizConfig.referenceLine,
            vizConfig.aggregationMethod,
            vizConfig.movingAveragePeriod,
            vizConfig.runningTotal,
            vizConfig.xAxisSource,
            vizConfig.target,
            vizConfig.valueFormat,
            vizConfig.outliers,
            vizConfig.excludeOutliersFromAverage,
            vizConfig.breakLineAcrossGaps,
            vizConfig.title,
            this.findPropertyDefinition(propertyId)?.polarity,
            hasListValues,
            isFromPreset,
            isMaximized,
            canRemove,
            isCardPinned(this.pinnedCards, { kind: 'property', id: propertyId }),
            (action: CardMenuAction) => {
                this.handleCardMenuAction(action, propertyId, visualizationId, displayName)
            }
        )
    }

    /**
     * Pin or unpin a card so it stays at the top of the grid (issue #123).
     * Pins are stored per view, like the manual order, and a full re-render
     * applies the new order.
     */
    private toggleCardPin(item: OrderedCardItem): void {
        const toggled = togglePinnedCard(this.pinnedCards, item)

        // Drop pins whose card no longer exists, so deleted overlays and
        // removed properties don't get written back into the config
        const liveKeys = new Set(this.currentEffectiveOrder.map(serializeOrderItem))
        const pinnedCards = toggled.filter((pinned) => liveKeys.has(serializeOrderItem(pinned)))
        this.pinnedCards = pinnedCards
        this.config.set(
            PINNED_CARDS_KEY,
            pinnedCards.length > 0 ? writePinnedCards(pinnedCards) : null
        )
        // Force the full path: the order changed, so the DOM must be rebuilt.
        // Clearing previousOrderSignature would do the opposite — a null
        // signature reads as "nothing to compare", which *allows* the
        // incremental path and leaves the cards where they are.
        this.forceFullRender = true
        this.onDataUpdated()
    }

    /**
     * Handle menu action from context menu
     * Fetches fresh config from service to ensure actions use current state
     */
    /**
     * Store one card option. A card still showing a preset gets its own config
     * first, created from the preset, like the other card options
     */
    private updateCardOption(
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string,
        isFromPreset: boolean,
        updates: Partial<Omit<ColumnVisualizationConfig, 'id' | 'propertyId'>>
    ): void {
        if (isFromPreset) {
            const preset = this.columnConfigService.findMatchingPreset(propertyId)
            if (preset) {
                const newId = this.columnConfigService.saveColumnConfig(
                    propertyId,
                    preset.visualizationType,
                    displayName,
                    preset.scale,
                    preset.colorScheme,
                    preset.referenceLine
                )
                this.columnConfigService.updateVisualizationConfig(propertyId, newId, updates)
            }
        } else {
            this.columnConfigService.updateVisualizationConfig(propertyId, visualizationId, updates)
        }
        this.applyConfigChange(propertyId, visualizationId, displayName)
    }

    private handleCardMenuAction(
        action: CardMenuAction,
        propertyId: BasesPropertyId,
        visualizationId: string,
        displayName: string
    ): void {
        // Fetch current config from service
        const currentConfig = this.columnConfigService.getVisualizationConfig(
            propertyId,
            visualizationId
        )
        const isFromPreset = !currentConfig

        switch (action.type) {
            case 'changeVisualization':
                if (isFromPreset) {
                    // Create local override from preset with new visualization type
                    this.columnConfigService.saveColumnConfig(
                        propertyId,
                        action.visualizationType,
                        displayName,
                        undefined // Clear scale for new type
                    )
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        {
                            visualizationType: action.visualizationType,
                            scale: undefined
                        }
                    )
                }
                // Full refresh to re-render all visualizations for this property
                this.onDataUpdated()
                break

            case 'configureScale':
                if (isFromPreset) {
                    // Create local override from preset with new scale
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            action.scale,
                            preset.colorScheme
                        )
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { scale: action.scale }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureColorScheme':
                if (isFromPreset) {
                    // Create local override from preset with new color scheme
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            action.colorScheme
                        )
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { colorScheme: action.colorScheme }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureReferenceLine':
                if (isFromPreset) {
                    // Create local override from preset with new reference line
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            action.referenceLine
                        )
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { referenceLine: action.referenceLine }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureAggregationMethod':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            aggregationMethod: action.aggregationMethod
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { aggregationMethod: action.aggregationMethod }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureMovingAverage':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            movingAveragePeriod: action.movingAveragePeriod
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { movingAveragePeriod: action.movingAveragePeriod }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureRunningTotal':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            runningTotal: action.runningTotal
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { runningTotal: action.runningTotal }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureXAxisSource':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            xAxisSource: action.xAxisSource
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { xAxisSource: action.xAxisSource }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureTitle':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            title: normalizeCardTitle(action.title)
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { title: normalizeCardTitle(action.title) }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureValueFormat':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            valueFormat: action.valueFormat
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { valueFormat: action.valueFormat }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureOutliers':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            outliers: action.outliers
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { outliers: action.outliers }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureExcludeOutliersFromAverage':
                // Off is the default: store only `true`
                this.updateCardOption(propertyId, visualizationId, displayName, isFromPreset, {
                    excludeOutliersFromAverage: action.excludeOutliersFromAverage || undefined
                })
                break

            case 'configureBreakLineAcrossGaps':
                // On is the default (absent): store only `false`
                this.updateCardOption(propertyId, visualizationId, displayName, isFromPreset, {
                    breakLineAcrossGaps: action.breakLineAcrossGaps ? undefined : false
                })
                break

            case 'configureTarget':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        const newId = this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme,
                            preset.referenceLine
                        )
                        this.columnConfigService.updateVisualizationConfig(propertyId, newId, {
                            target: action.target
                        })
                    }
                } else {
                    this.columnConfigService.updateVisualizationConfig(
                        propertyId,
                        visualizationId,
                        { target: action.target }
                    )
                }
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureHeatmapCellSize':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme
                        )
                    }
                }
                this.columnConfigService.updateVisualizationConfig(propertyId, visualizationId, {
                    heatmapCellSize: action.cellSize
                })
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureHeatmapShowMonthLabels':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme
                        )
                    }
                }
                this.columnConfigService.updateVisualizationConfig(propertyId, visualizationId, {
                    heatmapShowMonthLabels: action.showMonthLabels
                })
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'configureHeatmapShowDayLabels':
                if (isFromPreset) {
                    const preset = this.columnConfigService.findMatchingPreset(propertyId)
                    if (preset) {
                        this.columnConfigService.saveColumnConfig(
                            propertyId,
                            preset.visualizationType,
                            displayName,
                            preset.scale,
                            preset.colorScheme
                        )
                    }
                }
                this.columnConfigService.updateVisualizationConfig(propertyId, visualizationId, {
                    heatmapShowDayLabels: action.showDayLabels
                })
                this.applyConfigChange(propertyId, visualizationId, displayName)
                break

            case 'resetConfig':
                this.columnConfigService.resetVisualizationConfig(propertyId, visualizationId)
                this.onDataUpdated()
                break

            case 'toggleMaximize': {
                const isCurrentlyMaximized = this.maximizeService.isMaximized(visualizationId)
                this.maximizeService.handleMaximizeToggle(visualizationId, !isCurrentlyMaximized)
                break
            }

            case 'togglePin': {
                this.toggleCardPin({ kind: 'property', id: propertyId })
                break
            }

            case 'exportImage': {
                // Exports are named after the card, as its title reads
                void this.exportVisualizationImage(
                    visualizationId,
                    resolveCardTitle(currentConfig?.title, displayName)
                )
                break
            }

            case 'exportCsv': {
                void this.exportVisualizationCsv(
                    visualizationId,
                    resolveCardTitle(currentConfig?.title, displayName)
                )
                break
            }

            case 'addVisualization': {
                // Add a new visualization by copying settings from the current one
                this.columnConfigService.addVisualization(propertyId, visualizationId)
                this.onDataUpdated()
                break
            }

            case 'removeVisualization': {
                // Remove this visualization (only allowed if property has 2+ visualizations)
                const removed = this.columnConfigService.removeVisualization(
                    propertyId,
                    visualizationId
                )
                if (removed) {
                    this.onDataUpdated()
                }
                break
            }

            case 'openCreateOverlay': {
                // Gather all available properties for selection
                const propertyIds = this.config.getOrder()
                const availableProperties: SelectableProperty[] = []

                for (const propId of propertyIds) {
                    // Get display name from the current property's visualization info
                    const vizInfo = this.visualizations.get(propId)
                    const propDisplayName = vizInfo?.propertyDisplayName ?? propId
                    availableProperties.push({
                        id: propId,
                        displayName: propDisplayName
                    })
                }

                // Pre-select the current property
                const preSelectedIds: BasesPropertyId[] = [propertyId]

                // Open property selection modal
                new PropertySelectionModal(
                    this.plugin,
                    availableProperties,
                    preSelectedIds,
                    (result) => {
                        // Create overlay with selected properties
                        this.columnConfigService.createOverlayConfig(
                            result.propertyIds,
                            result.visualizationType,
                            result.displayName
                        )
                        this.onDataUpdated()
                    }
                ).open()
                break
            }

            case 'createOverlay': {
                // Direct overlay creation (used when modal result is passed directly)
                this.columnConfigService.createOverlayConfig(
                    action.propertyIds,
                    action.visualizationType,
                    action.displayName
                )
                this.onDataUpdated()
                break
            }

            case 'editOverlayProperties': {
                // Update overlay properties
                this.columnConfigService.updateOverlayConfig(action.overlayId, {
                    propertyIds: action.propertyIds
                })
                this.onDataUpdated()
                break
            }

            case 'deleteOverlay': {
                // Delete the overlay
                this.columnConfigService.deleteOverlayConfig(action.overlayId)
                this.onDataUpdated()
                break
            }
        }
    }

    /**
     * Render an unconfigured column with a config selection card
     */
    private renderUnconfiguredColumn(propertyId: BasesPropertyId, displayName: string): void {
        if (!this.gridEl) return

        const cardEl = createColumnConfigCard(this.gridEl, displayName, (result) => {
            // Save config and re-render
            this.columnConfigService.saveColumnConfig(
                propertyId,
                result.visualizationType,
                displayName,
                result.scale
            )
            this.onDataUpdated()
        })
        // Drag handle marks the card with data-card-kind / data-card-id so it
        // participates in reordering. We intentionally do NOT set
        // data-property-id here — that attribute is what the maximize service
        // uses to identify maximizable cards, and unconfigured cards must
        // never be maximized (see MaximizeStateService).
        this.dragController?.attachHandle(cardEl, { kind: 'property', id: propertyId })
    }

    /**
     * Persist a new manual card order after a drag-drop. The DOM only
     * contains the visible cards, so we merge in any items from the
     * current effective order that weren't rendered (e.g., property cards
     * hidden by an overlay's `hideIndividualVisualizations`) at the end —
     * preserving them in storage so the order stays stable across renders.
     */
    private applyManualOrder(visibleOrder: OrderedCardItem[]): void {
        const seen = new Set<string>(visibleOrder.map(serializeOrderItem))
        const merged: OrderedCardItem[] = [...visibleOrder]
        for (const item of this.currentEffectiveOrder) {
            const key = serializeOrderItem(item)
            if (seen.has(key)) continue
            seen.add(key)
            merged.push(item)
        }

        // Update local tracking BEFORE config.set, in case config.set fires
        // onDataUpdated synchronously (mirrors the isUpdatingGridSettings
        // pattern used for grid-settings changes).
        this.currentEffectiveOrder = merged
        this.previousOrderSignature = orderSignature(merged)
        this.isUpdatingManualOrder = true
        this.config.set(MANUAL_ORDER_KEY, writeManualOrder(merged))
        this.isUpdatingManualOrder = false
    }

    /**
     * Clear the per-view manual card order, reverting to the natural order
     * (Obsidian's property order, then overlays at the end).
     */
    private resetCardOrder(): void {
        this.config.set(MANUAL_ORDER_KEY, null)
        // Force a full re-render so the DOM matches the natural order. Same
        // trap as pinning: a null previousOrderSignature reads as "nothing to
        // compare" and lets the incremental path keep the old DOM order.
        this.forceFullRender = true
        this.onDataUpdated()
    }

    /**
     * A grid setting changed by the user in the control bar (issue #189).
     * Writes only that setting, compared with the config as it is now, so an
     * edit made to the `.base` file since the last render is never replaced by
     * the view's in-memory copy. The only place the view writes grid settings.
     */
    private handleGridSettingsChange(change: Partial<GridSettings>): void {
        const rendered = this.gridSettings
        const current = readGridSettings(this.cfg)
        const writes = gridSettingWrites(current, change)
        this.gridSettings = { ...current, ...change }

        // Set flag to prevent full re-render when config.set triggers onDataUpdated
        this.isUpdatingGridSettings = true
        try {
            for (const write of writes) {
                this.config.set(write.key, write.value)
            }
        } finally {
            this.isUpdatingGridSettings = false
        }

        if (this.gridSettings.timeFrame !== rendered.timeFrame) {
            // Time frame changed - need full re-render to filter data
            this.onDataUpdated()
        } else {
            // Just columns changed - apply CSS changes, no full re-render needed
            this.applyGridSettings()
        }
    }

    /**
     * Apply current grid settings to the grid element
     */
    private applyGridSettings(): void {
        if (!this.gridEl) return

        const { columns } = this.gridSettings

        // Set CSS custom properties for grid layout
        this.gridEl.style.setProperty('--lt-grid-columns', String(columns))
    }

    /**
     * Clean up all visualizations
     */
    private destroyVisualizations(): void {
        for (const viz of this.visualizations.values()) {
            viz.visualization.destroy()
        }
        this.visualizations.clear()
        this.visualizationTypes.clear()
        this.visualizationShowEmptyValues.clear()
    }

    /**
     * Handle settings changes with targeted updates when possible
     */
    private handleSettingsChange(changeInfo: SettingsChangeInfo): void {
        switch (changeInfo.type) {
            case 'preset-updated':
            case 'preset-deleted':
                // Only refresh visualizations that use this preset
                this.refreshVisualizationsForPreset(changeInfo.presetId)
                break

            case 'preset-added':
                // New preset might match existing unconfigured properties
                // Do a full refresh to show the new configuration
                this.onDataUpdated()
                break

            case 'animation-duration-changed':
                // Just update animation duration on existing visualizations
                this.applyAnimationDuration()
                break

            case 'week-start-changed':
            case 'property-definitions-changed':
                // Clear cache and refresh - property definitions include value mappings
                // which affect how data is aggregated for visualizations.
                // Definitions also carry config-only settings (polarity #21,
                // value emojis #22) that leave the data identical; the
                // incremental path ignores config changes, so force the full
                // path or the change would not appear until the next reload.
                // The week start is baked into the cards too; new cards also
                // never announce the best value of another week (issue #227).
                this.cacheService.clearAll()
                this.forceFullRender = true
                this.onDataUpdated()
                break

            case 'confetti-setting-changed':
            case 'capture-targets-changed':
            case 'starter-kit-broken-links-changed':
                // These don't affect the visualization view, no refresh needed
                break

            case 'high-contrast-changed':
                // Borders and dimming are CSS-only, but chart and heatmap
                // colors are baked in at render time, so redraw (issue #137)
                this.applyHighContrastClass()
                this.forceFullRender = true
                this.onDataUpdated()
                break

            case 'settings-reloaded':
                // Any setting can differ, or none: sync tools also write the
                // file for settings this view does not show. Building the cards
                // again then only closes a maximized one and moves the heatmap
                this.applyAnimationDuration()
                if (
                    this.renderedCardSettings !== null &&
                    this.renderedCardSettings === this.readCardSettings()
                ) {
                    break
                }
                // Updating the cards in place would put new numbers next to the
                // old value mapping, and a tooltip would name a text the note
                // does not have (issue #193)
                this.applyHighContrastClass()
                this.cacheService.clearAll()
                this.forceFullRender = true
                this.onDataUpdated()
                break

            case 'full':
            default:
                // Full refresh for unknown changes - clear cache to ensure fresh data.
                // Deliberately does NOT force the full render path: this is the
                // catch-all for every untyped `updateSettings` call, and making
                // it rebuild every card would be a heavy default. Changes that
                // are config-only announce themselves with a specific type.
                this.cacheService.clearAll()
                this.onDataUpdated()
                break
        }
    }

    /** Hand the animation duration of the settings to the open cards */
    private applyAnimationDuration(): void {
        for (const viz of this.visualizations.values()) {
            viz.visualization.setAnimationDuration(this.plugin.settings.animationDuration)
        }
    }

    /**
     * Refresh visualizations affected by a preset change.
     * Triggers full refresh to simplify handling of multiple visualizations per property.
     */
    private refreshVisualizationsForPreset(_presetId: string): void {
        // A preset edit may change config only (color/scale/aggregation), which
        // the incremental path ignores — force the full re-render path.
        this.forceFullRender = true
        this.onDataUpdated()
    }

    /**
     * Refresh heatmap visualizations that use global settings.
     * Triggers full refresh to simplify handling of multiple visualizations per property.
     */
    private refreshHeatmapsForGlobalSettingsChange(): void {
        // With multiple visualizations per property, simplify by doing a full refresh
        this.onDataUpdated()
    }

    /**
     * Called when view is unloaded
     */
    override onunload(): void {
        // Cancel any pending debounced rebuild
        if (this.dataUpdateDebounceTimer !== null) {
            window.clearTimeout(this.dataUpdateDebounceTimer)
            this.dataUpdateDebounceTimer = null
        }

        // Cancel any pending async render
        this.cancelPendingRender()
        this.releaseRebuildHeight()

        // Clean up ResizeObserver
        this.cleanupResizeObserver()

        // Unregister as file provider
        this.plugin.removeFileProvider(this)

        // Unsubscribe from settings changes
        if (this.unsubscribeSettings) {
            this.unsubscribeSettings()
            this.unsubscribeSettings = null
        }

        // Clear cache
        this.cacheService.clearAll()

        this.maximizeService.cleanup()
        this.destroyVisualizations()

        this.dragController?.destroy()
        this.dragController = null
    }
}

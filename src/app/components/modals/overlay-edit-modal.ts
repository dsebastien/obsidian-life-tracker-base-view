import { Modal, setIcon } from 'obsidian'
import type { BasesPropertyId } from 'obsidian'
import type { LifeTrackerPlugin } from '../../plugin'
import {
    VisualizationType,
    DEFAULT_AGGREGATION_METHOD,
    DEFAULT_VALUE_FORMAT,
    VALUE_FORMAT_OPTIONS,
    DEFAULT_OUTLIER_MODE,
    OUTLIER_MODE_OPTIONS,
    overlayReversesYAxis,
    supportsReverseYAxis,
    type OutlierMode,
    type AggregationMethod,
    type ValueFormat,
    type OverlayVisualizationConfig,
    type ReferenceLineConfig
} from '../../types'
import { ConfirmModal } from './confirm-modal'
import { formatHoursAsTime, parseRangeReferenceInput } from '../../services/range-aggregation.utils'

/**
 * Property info for selection
 */
export interface EditableProperty {
    id: BasesPropertyId
    displayName: string
}

/**
 * Result from the overlay edit modal
 */
export interface OverlayEditResult {
    displayName: string
    visualizationType: VisualizationType
    propertyIds: BasesPropertyId[]
    referenceLines?: Record<BasesPropertyId, ReferenceLineConfig>
    hideIndividualVisualizations: boolean
    aggregationMethod: AggregationMethod | undefined
    /** How values read: numbers (undefined) or durations (3.4.0) */
    valueFormat: ValueFormat | undefined
    /** Fit the auto scale to the bulk (undefined) or show all values (3.4.0) */
    outliers: OutlierMode | undefined
    /** Reversed y-axis: `true`, or undefined when off. Range charts only */
    reverseYAxis: true | undefined
}

/**
 * The overlay config fields an edit writes. Every field the modal edits must
 * be here, or the edit is silently dropped on save
 */
export function overlayUpdateFromEditResult(
    result: OverlayEditResult
): Partial<Omit<OverlayVisualizationConfig, 'id'>> {
    return {
        displayName: result.displayName,
        visualizationType: result.visualizationType,
        propertyIds: result.propertyIds,
        referenceLines: result.referenceLines,
        hideIndividualVisualizations: result.hideIndividualVisualizations,
        aggregationMethod: result.aggregationMethod,
        valueFormat: result.valueFormat,
        outliers: result.outliers,
        reverseYAxis: result.reverseYAxis
    }
}

/** A reference line value typed as a number; null when it is not one */
function parseReferenceNumber(raw: string): number | null {
    const value = parseFloat(raw)
    return isNaN(value) ? null : value
}

/**
 * Callbacks for the overlay edit modal
 */
export interface OverlayEditCallbacks {
    onSave: (result: OverlayEditResult) => void
    onDelete: () => void
}

/**
 * Chart type options for overlay
 */
const CHART_TYPE_OPTIONS = [
    { value: VisualizationType.LineChart, label: 'Line chart', icon: 'line-chart' },
    { value: VisualizationType.BarChart, label: 'Bar chart', icon: 'bar-chart-2' },
    { value: VisualizationType.AreaChart, label: 'Area chart', icon: 'activity' },
    { value: VisualizationType.RangeChart, label: 'Range chart', icon: 'candlestick-chart' }
]

/**
 * Modal for editing an existing overlay visualization.
 * Allows renaming, changing chart type, and modifying selected properties.
 */
export class OverlayEditModal extends Modal {
    private overlayConfig: OverlayVisualizationConfig
    private availableProperties: EditableProperty[]
    private callbacks: OverlayEditCallbacks
    /** Whether the overlay is shown as a range chart of clock times */
    private rangeTimeMode: boolean

    // Edit state
    private displayName: string
    private visualizationType: VisualizationType
    private selectedPropertyIds: Set<BasesPropertyId>
    private referenceLines: Map<BasesPropertyId, ReferenceLineConfig>
    private hideIndividualVisualizations: boolean
    private aggregationMethod: AggregationMethod
    private valueFormat: ValueFormat
    private outliers: OutlierMode
    private reverseYAxis: boolean

    // DOM elements
    private nameInputEl: HTMLInputElement | null = null
    private propertyListEl: HTMLElement | null = null
    private referenceLinesEl: HTMLElement | null = null
    private reverseYAxisSectionEl: HTMLElement | null = null
    private referenceLinesHintEl: HTMLElement | null = null
    private saveBtn: HTMLButtonElement | null = null
    private errorEl: HTMLElement | null = null

    constructor(
        plugin: LifeTrackerPlugin,
        overlayConfig: OverlayVisualizationConfig,
        availableProperties: EditableProperty[],
        callbacks: OverlayEditCallbacks,
        /**
         * Whether the overlay is currently drawn as a range chart in time
         * mode: its reference line values are hours and read as clock times
         */
        rangeTimeMode = false
    ) {
        super(plugin.app)
        this.rangeTimeMode = rangeTimeMode
        this.overlayConfig = overlayConfig
        this.availableProperties = availableProperties
        this.callbacks = callbacks

        // Initialize edit state from current config
        this.displayName = overlayConfig.displayName
        this.visualizationType = overlayConfig.visualizationType
        this.selectedPropertyIds = new Set(overlayConfig.propertyIds)
        this.hideIndividualVisualizations = overlayConfig.hideIndividualVisualizations ?? false
        this.aggregationMethod = overlayConfig.aggregationMethod ?? DEFAULT_AGGREGATION_METHOD
        this.valueFormat = overlayConfig.valueFormat ?? DEFAULT_VALUE_FORMAT
        this.outliers = overlayConfig.outliers ?? DEFAULT_OUTLIER_MODE
        this.reverseYAxis = overlayReversesYAxis(overlayConfig)

        // Initialize reference lines from config
        this.referenceLines = new Map()
        if (overlayConfig.referenceLines) {
            for (const [propId, refLine] of Object.entries(overlayConfig.referenceLines)) {
                this.referenceLines.set(propId as BasesPropertyId, refLine)
            }
        }
    }

    override onOpen(): void {
        const { contentEl } = this
        contentEl.empty()
        contentEl.addClass('lt-overlay-edit-modal')

        this.render()

        // Land keyboard users on the first field (issue #110)
        this.nameInputEl?.focus()
    }

    override onClose(): void {
        this.contentEl.empty()
    }

    private render(): void {
        const { contentEl } = this

        // Header with title and close button
        const header = contentEl.createDiv({ cls: 'lt-overlay-edit-header' })
        header.createEl('h2', {
            cls: 'lt-overlay-edit-title',
            text: 'Edit overlay chart'
        })

        // Close button
        const closeBtn = header.createEl('button', {
            cls: 'lt-overlay-edit-close',
            attr: { 'aria-label': 'Close' }
        })
        setIcon(closeBtn, 'x')
        closeBtn.addEventListener('click', () => this.close())

        // Content area
        const content = contentEl.createDiv({ cls: 'lt-overlay-edit-content' })

        // Display name section
        this.renderNameSection(content)

        // Chart type section
        this.renderChartTypeSection(content)

        // Reversed y-axis, range charts only
        this.renderReverseYAxisSection(content)

        // Properties section
        this.renderPropertiesSection(content)

        // Hide individual visualizations section
        this.renderHideIndividualSection(content)

        // Aggregation method section
        this.renderAggregationMethodSection(content)

        // Value format section (3.4.0)
        this.renderValueFormatSection(content)

        // Outlier section (3.4.0)
        this.renderOutlierSection(content)

        // Reference lines section
        this.renderReferenceLinesSection(content)

        // Error message area
        this.errorEl = content.createDiv({ cls: 'lt-overlay-edit-error' })

        // Footer with actions
        this.renderFooter(contentEl)
    }

    private renderNameSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Display name'
        })

        this.nameInputEl = section.createEl('input', {
            cls: 'lt-overlay-edit-input',
            type: 'text',
            value: this.displayName,
            placeholder: 'e.g., Sleep vs Energy'
        })

        this.nameInputEl.addEventListener('input', () => {
            this.displayName = this.nameInputEl?.value ?? ''
            this.updateSaveButton()
        })
    }

    private renderChartTypeSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Chart type'
        })

        const typeGrid = section.createDiv({ cls: 'lt-overlay-edit-type-grid' })

        for (const option of CHART_TYPE_OPTIONS) {
            const isSelected = option.value === this.visualizationType

            const typeBtn = typeGrid.createEl('button', {
                cls: `lt-overlay-edit-type-btn ${isSelected ? 'lt-overlay-edit-type-btn--selected' : ''}`
            })

            const iconEl = typeBtn.createSpan({ cls: 'lt-overlay-edit-type-icon' })
            setIcon(iconEl, option.icon)

            typeBtn.createSpan({
                cls: 'lt-overlay-edit-type-label',
                text: option.label
            })

            if (isSelected) {
                const checkEl = typeBtn.createSpan({ cls: 'lt-overlay-edit-type-check' })
                setIcon(checkEl, 'check')
            }

            typeBtn.addEventListener('click', () => {
                this.visualizationType = option.value
                this.refreshChartTypeButtons(typeGrid)
                // A range chart constrains the property count (issue #81)
                this.updateSaveButton()
                this.updateReverseYAxisVisibility()
                // ... and takes its reference line values as clock times
                this.renderReferenceLinesList()
            })
        }
    }

    private refreshChartTypeButtons(container: HTMLElement): void {
        container.empty()

        for (const option of CHART_TYPE_OPTIONS) {
            const isSelected = option.value === this.visualizationType

            const typeBtn = container.createEl('button', {
                cls: `lt-overlay-edit-type-btn ${isSelected ? 'lt-overlay-edit-type-btn--selected' : ''}`
            })

            const iconEl = typeBtn.createSpan({ cls: 'lt-overlay-edit-type-icon' })
            setIcon(iconEl, option.icon)

            typeBtn.createSpan({
                cls: 'lt-overlay-edit-type-label',
                text: option.label
            })

            if (isSelected) {
                const checkEl = typeBtn.createSpan({ cls: 'lt-overlay-edit-type-check' })
                setIcon(checkEl, 'check')
            }

            typeBtn.addEventListener('click', () => {
                this.visualizationType = option.value
                this.refreshChartTypeButtons(container)
                // A range chart constrains the property count (issue #81)
                this.updateSaveButton()
                this.updateReverseYAxisVisibility()
                // ... and takes its reference line values as clock times
                this.renderReferenceLinesList()
            })
        }
    }

    private renderPropertiesSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        const labelRow = section.createDiv({ cls: 'lt-overlay-edit-label-row' })
        labelRow.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Properties'
        })
        labelRow.createSpan({
            cls: 'lt-overlay-edit-label-hint',
            text: `${this.selectedPropertyIds.size} selected (min. 2)`
        })

        this.propertyListEl = section.createDiv({ cls: 'lt-overlay-edit-property-list' })
        this.renderPropertyList()
    }

    private renderPropertyList(): void {
        if (!this.propertyListEl) return
        this.propertyListEl.empty()

        for (const prop of this.availableProperties) {
            const isSelected = this.selectedPropertyIds.has(prop.id)

            const row = this.propertyListEl.createDiv({
                cls: `lt-overlay-edit-property-item ${isSelected ? 'lt-overlay-edit-property-item--selected' : ''}`
            })

            // Checkbox
            const checkbox = row.createEl('input', {
                type: 'checkbox',
                cls: 'lt-overlay-edit-checkbox'
            })
            checkbox.checked = isSelected
            checkbox.id = `overlay-prop-${prop.id}`

            // Label
            row.createEl('label', {
                cls: 'lt-overlay-edit-property-label',
                text: prop.displayName,
                attr: { for: `overlay-prop-${prop.id}` }
            })

            // Click handler for the whole row
            row.addEventListener('click', (e) => {
                if (e.target !== checkbox) {
                    checkbox.checked = !checkbox.checked
                }
                this.toggleProperty(prop.id, checkbox.checked)
            })

            checkbox.addEventListener('change', () => {
                this.toggleProperty(prop.id, checkbox.checked)
            })
        }
    }

    private toggleProperty(propertyId: BasesPropertyId, selected: boolean): void {
        if (selected) {
            this.selectedPropertyIds.add(propertyId)
        } else {
            this.selectedPropertyIds.delete(propertyId)
        }

        this.updatePropertyCount()
        this.updateSaveButton()
        this.refreshPropertyStyles()
        this.renderReferenceLinesList()
    }

    private updatePropertyCount(): void {
        const labelHint = this.contentEl.querySelector('.lt-overlay-edit-label-hint')
        if (labelHint) {
            labelHint.textContent = `${this.selectedPropertyIds.size} selected (min. 2)`
        }
    }

    private refreshPropertyStyles(): void {
        if (!this.propertyListEl) return

        const rows = this.propertyListEl.querySelectorAll('.lt-overlay-edit-property-item')
        rows.forEach((row, index) => {
            const prop = this.availableProperties[index]
            if (prop) {
                const isSelected = this.selectedPropertyIds.has(prop.id)
                row.toggleClass('lt-overlay-edit-property-item--selected', isSelected)
            }
        })
    }

    private renderHideIndividualSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        const row = section.createDiv({ cls: 'lt-overlay-edit-toggle-row' })

        // Toggle
        const toggle = row.createEl('input', {
            type: 'checkbox',
            cls: 'lt-overlay-edit-toggle'
        })
        toggle.checked = this.hideIndividualVisualizations
        toggle.id = 'overlay-hide-individual'

        // Label and description
        const labelContainer = row.createDiv({ cls: 'lt-overlay-edit-toggle-label-container' })
        labelContainer.createEl('label', {
            cls: 'lt-overlay-edit-toggle-label',
            text: 'Hide individual visualizations',
            attr: { for: 'overlay-hide-individual' }
        })
        labelContainer.createDiv({
            cls: 'lt-overlay-edit-toggle-description',
            text: 'Hide the separate cards for each property in this overlay'
        })

        toggle.addEventListener('change', () => {
            this.hideIndividualVisualizations = toggle.checked
        })
    }

    /**
     * Reversed y-axis toggle. Only range charts have it, so the section shows
     * and hides with the chart type
     */
    private renderReverseYAxisSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })
        this.reverseYAxisSectionEl = section

        const row = section.createDiv({ cls: 'lt-overlay-edit-toggle-row' })

        const toggle = row.createEl('input', {
            type: 'checkbox',
            cls: 'lt-overlay-edit-toggle'
        })
        toggle.checked = this.reverseYAxis
        toggle.id = 'overlay-reverse-y-axis'

        const labelContainer = row.createDiv({ cls: 'lt-overlay-edit-toggle-label-container' })
        labelContainer.createEl('label', {
            cls: 'lt-overlay-edit-toggle-label',
            text: 'Reverse y-axis',
            attr: { for: 'overlay-reverse-y-axis' }
        })
        labelContainer.createDiv({
            cls: 'lt-overlay-edit-toggle-description',
            text: 'Put the smallest value on top, so a night reads from bedtime down to wake-up.'
        })

        toggle.addEventListener('change', () => {
            this.reverseYAxis = toggle.checked
        })

        this.updateReverseYAxisVisibility()
    }

    private updateReverseYAxisVisibility(): void {
        this.reverseYAxisSectionEl?.toggleClass(
            'lt-hidden',
            !supportsReverseYAxis(this.visualizationType)
        )
    }

    private renderAggregationMethodSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Aggregation method'
        })
        section.createDiv({
            cls: 'lt-overlay-edit-toggle-description',
            text: 'How to combine multiple values within the same time period.'
        })

        const select = section.createEl('select', { cls: 'lt-overlay-edit-input' })

        const averageOption = select.createEl('option', { value: 'average', text: 'Average' })
        const sumOption = select.createEl('option', { value: 'sum', text: 'Sum' })

        if (this.aggregationMethod === 'sum') {
            sumOption.selected = true
        } else {
            averageOption.selected = true
        }

        select.addEventListener('change', () => {
            this.aggregationMethod = select.value as AggregationMethod
        })
    }

    private renderValueFormatSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Value format'
        })
        section.createDiv({
            cls: 'lt-overlay-edit-toggle-description',
            text: 'Show values as numbers, or as durations read from seconds or minutes. Line, bar and area charts only.'
        })

        const select = section.createEl('select', { cls: 'lt-overlay-edit-input' })
        for (const option of VALUE_FORMAT_OPTIONS) {
            const opt = select.createEl('option', { value: option.value, text: option.label })
            if (option.value === this.valueFormat) {
                opt.selected = true
            }
        }

        select.addEventListener('change', () => {
            this.valueFormat = select.value as ValueFormat
        })
    }

    private renderOutlierSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Outliers'
        })
        section.createDiv({
            cls: 'lt-overlay-edit-toggle-description',
            text: 'Without a fixed scale, far-off values are drawn at the edge of the axis so they do not flatten the rest. Line, bar and area charts only.'
        })

        const select = section.createEl('select', { cls: 'lt-overlay-edit-input' })
        for (const option of OUTLIER_MODE_OPTIONS) {
            const opt = select.createEl('option', { value: option.value, text: option.label })
            if (option.value === this.outliers) {
                opt.selected = true
            }
        }

        select.addEventListener('change', () => {
            this.outliers = select.value as OutlierMode
        })
    }

    private renderFooter(container: HTMLElement): void {
        const footer = container.createDiv({ cls: 'lt-overlay-edit-footer' })

        // Left side: Delete button
        const leftActions = footer.createDiv({ cls: 'lt-overlay-edit-footer-left' })

        const deleteBtn = leftActions.createEl('button', {
            cls: 'lt-overlay-edit-btn lt-overlay-edit-btn--danger'
        })
        setIcon(deleteBtn, 'trash-2')
        deleteBtn.createSpan({ text: 'Delete' })
        deleteBtn.addEventListener('click', () => this.handleDelete())

        // Right side: Cancel and Save buttons
        const rightActions = footer.createDiv({ cls: 'lt-overlay-edit-footer-right' })

        const cancelBtn = rightActions.createEl('button', {
            cls: 'lt-overlay-edit-btn lt-overlay-edit-btn--secondary',
            text: 'Cancel'
        })
        cancelBtn.addEventListener('click', () => this.close())

        this.saveBtn = rightActions.createEl('button', {
            cls: 'lt-overlay-edit-btn lt-overlay-edit-btn--primary',
            text: 'Save changes'
        })
        this.saveBtn.addEventListener('click', () => this.handleSave())

        this.updateSaveButton()
    }

    private updateSaveButton(): void {
        if (!this.saveBtn) return

        // A range chart is exactly start + end (issue #81); other overlay
        // types accept any 2+
        const isRangeChart = this.visualizationType === VisualizationType.RangeChart
        const propertyCountValid = isRangeChart
            ? this.selectedPropertyIds.size === 2
            : this.selectedPropertyIds.size >= 2
        const isValid = propertyCountValid && this.displayName.trim().length > 0
        this.saveBtn.disabled = !isValid

        if (this.errorEl) {
            if (!propertyCountValid) {
                this.errorEl.textContent = isRangeChart
                    ? 'A range chart needs exactly 2 properties (start, end)'
                    : 'Select at least 2 properties'
                this.errorEl.classList.add('lt-overlay-edit-error--visible')
            } else if (this.displayName.trim().length === 0) {
                this.errorEl.textContent = 'Display name is required'
                this.errorEl.classList.add('lt-overlay-edit-error--visible')
            } else {
                this.errorEl.textContent = ''
                this.errorEl.classList.remove('lt-overlay-edit-error--visible')
            }
        }
    }

    private renderReferenceLinesSection(container: HTMLElement): void {
        const section = container.createDiv({ cls: 'lt-overlay-edit-section' })

        section.createEl('label', {
            cls: 'lt-overlay-edit-label',
            text: 'Reference lines (optional)'
        })
        this.referenceLinesHintEl = section.createSpan({ cls: 'lt-overlay-edit-label-hint' })

        this.referenceLinesEl = section.createDiv({ cls: 'lt-overlay-edit-reflines-list' })
        this.renderReferenceLinesList()
    }

    private renderReferenceLinesList(): void {
        if (!this.referenceLinesEl) return
        this.referenceLinesEl.empty()

        // A range chart reads its values as clock times or numbers: the line
        // of the start property is drawn among the starts, the end's among
        // the ends
        const isRangeChart = this.visualizationType === VisualizationType.RangeChart
        if (this.referenceLinesHintEl) {
            this.referenceLinesHintEl.textContent = isRangeChart
                ? 'Set a target for the start and the end'
                : 'Set target values for each property'
        }

        if (this.selectedPropertyIds.size === 0) {
            this.referenceLinesEl.createDiv({
                cls: 'lt-overlay-edit-reflines-empty',
                text: 'Select properties above to configure reference lines'
            })
            return
        }

        for (const propId of this.selectedPropertyIds) {
            const prop = this.availableProperties.find((p) => p.id === propId)
            if (!prop) continue

            const refLine = this.referenceLines.get(propId)
            const row = this.referenceLinesEl.createDiv({ cls: 'lt-overlay-edit-refline-row' })

            // Property name
            row.createDiv({
                cls: 'lt-overlay-edit-refline-name',
                text: prop.displayName
            })

            // Toggle
            const toggle = row.createEl('input', {
                type: 'checkbox',
                cls: 'lt-overlay-edit-refline-toggle'
            })
            toggle.checked = refLine?.enabled ?? false

            // Value input: a number, or on a range chart a clock time too.
            // Stored hours read back as a time only when the chart shows times
            const stored = refLine?.value
            const storedValue =
                typeof stored !== 'number'
                    ? ''
                    : isRangeChart && this.rangeTimeMode
                      ? formatHoursAsTime(stored)
                      : stored.toString()
            const valueInput = row.createEl('input', {
                type: isRangeChart ? 'text' : 'number',
                cls: 'lt-overlay-edit-refline-input',
                placeholder: isRangeChart ? '7:30 or a number' : 'Value',
                value: storedValue
            })
            valueInput.disabled = !toggle.checked

            // Update handler
            const updateRefLine = (): void => {
                if (toggle.checked) {
                    const value = isRangeChart
                        ? parseRangeReferenceInput(valueInput.value)
                        : parseReferenceNumber(valueInput.value)
                    if (value !== null) {
                        this.referenceLines.set(propId, {
                            enabled: true,
                            value,
                            label: refLine?.label
                        })
                    }
                } else {
                    this.referenceLines.delete(propId)
                }
            }

            toggle.addEventListener('change', () => {
                valueInput.disabled = !toggle.checked
                updateRefLine()
            })

            valueInput.addEventListener('input', updateRefLine)
        }
    }

    private handleSave(): void {
        if (this.selectedPropertyIds.size < 2) return
        if (
            this.visualizationType === VisualizationType.RangeChart &&
            this.selectedPropertyIds.size !== 2
        )
            return
        if (this.displayName.trim().length === 0) return

        // Build reference lines record
        const referenceLines: Record<BasesPropertyId, ReferenceLineConfig> = {}
        for (const [propId, refLine] of this.referenceLines.entries()) {
            if (refLine.enabled && this.selectedPropertyIds.has(propId)) {
                referenceLines[propId] = refLine
            }
        }

        const result: OverlayEditResult = {
            displayName: this.displayName.trim(),
            visualizationType: this.visualizationType,
            propertyIds: Array.from(this.selectedPropertyIds),
            referenceLines: Object.keys(referenceLines).length > 0 ? referenceLines : undefined,
            hideIndividualVisualizations: this.hideIndividualVisualizations,
            aggregationMethod:
                this.aggregationMethod === DEFAULT_AGGREGATION_METHOD
                    ? undefined
                    : this.aggregationMethod,
            valueFormat: this.valueFormat === DEFAULT_VALUE_FORMAT ? undefined : this.valueFormat,
            outliers: this.outliers === DEFAULT_OUTLIER_MODE ? undefined : this.outliers,
            // Off is the default and only range charts have the option: store
            // only `true`, and clear it when the type changes away
            reverseYAxis:
                this.reverseYAxis && supportsReverseYAxis(this.visualizationType) ? true : undefined
        }

        this.callbacks.onSave(result)
        this.close()
    }

    private handleDelete(): void {
        new ConfirmModal(
            this.app,
            `Delete overlay "${this.overlayConfig.displayName}"?\n\nThis action cannot be undone.`,
            () => {
                this.callbacks.onDelete()
                this.close()
            },
            {
                title: 'Delete overlay',
                confirmText: 'Delete',
                destructive: true
            }
        ).open()
    }
}

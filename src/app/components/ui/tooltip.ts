import {
    formatDateByGranularity,
    formatValue,
    formatValueWithEmoji,
    resolveValueLabel
} from '../../../utils'
import { TimeGranularity } from '../../types'
import type { EmojiMapping, ValueFormat, ValueMapping } from '../../types'

/**
 * Shared tooltip component for visualizations
 * Tooltip is appended to the body of the container's document to ensure correct fixed positioning
 */
export class Tooltip {
    private el: HTMLElement
    private visible = false

    constructor(private readonly container: HTMLElement) {
        // Create tooltip in the body to avoid positioning issues with parent
        // containers that have transforms or overflow. Not activeDocument: a
        // rebuild can run while another window (settings) is the active one.
        this.el = container.ownerDocument.body.createDiv({ cls: 'lt-tooltip' })
    }

    /**
     * Show tooltip at position with content
     */
    show(x: number, y: number, title: string, value?: string, subtitle?: string): void {
        // The view may have moved to or from a popout window since creation
        const body = this.container.ownerDocument.body
        if (this.el.parentElement !== body) {
            body.appendChild(this.el)
        }

        this.el.empty()

        if (title) {
            this.el.createDiv({ cls: 'lt-tooltip-title', text: title })
        }

        if (value) {
            this.el.createDiv({ cls: 'lt-tooltip-value', text: value })
        }

        if (subtitle) {
            this.el.createDiv({ cls: 'lt-tooltip-subtitle', text: subtitle })
        }

        // Position tooltip
        this.el.style.left = `${x}px`
        this.el.style.top = `${y}px`

        // Show
        this.el.classList.add('lt-tooltip--visible')
        this.visible = true

        // Adjust position if tooltip goes off screen
        const view = this.el.ownerDocument.defaultView ?? window
        view.requestAnimationFrame(() => {
            this.adjustPosition()
        })
    }

    /**
     * Hide tooltip
     */
    hide(): void {
        this.el.classList.remove('lt-tooltip--visible')
        this.visible = false
    }

    /**
     * Check if tooltip is visible
     */
    isVisible(): boolean {
        return this.visible
    }

    /**
     * Destroy tooltip element
     */
    destroy(): void {
        this.el.remove()
    }

    /**
     * Adjust tooltip position to stay within viewport
     */
    private adjustPosition(): void {
        const rect = this.el.getBoundingClientRect()
        const view = this.el.ownerDocument.defaultView ?? window
        const viewportWidth = view.innerWidth
        const viewportHeight = view.innerHeight

        // Check right edge
        if (rect.right > viewportWidth) {
            const newLeft = Math.max(0, viewportWidth - rect.width - 10)
            this.el.style.left = `${newLeft}px`
        }

        // Check bottom edge
        if (rect.bottom > viewportHeight) {
            const newTop = Math.max(0, viewportHeight - rect.height - 10)
            this.el.style.top = `${newTop}px`
        }
    }
}

/**
 * Create tooltip content for heatmap cell
 */
export function formatHeatmapTooltip(
    date: Date,
    value: number | null,
    count: number,
    displayName: string,
    granularity: TimeGranularity = TimeGranularity.Daily,
    /** Value → emoji map from the property definition (issue #22) */
    valueEmojis?: EmojiMapping | null,
    /** The card's value format (3.4.0); absent reads as numbers */
    valueFormat?: ValueFormat,
    /** Text → number map: a cell holding a single entry shows its text (#193) */
    valueMapping?: ValueMapping | null
): { title: string; value: string; subtitle: string } {
    const dateStr = formatDateByGranularity(date, granularity)

    // The average or sum of several entries can land on a mapped number
    // without being that text: only a single entry is labelled
    const label = count === 1 ? resolveValueLabel(value, valueMapping) : null

    const valueStr =
        value !== null
            ? (label ??
              formatValueWithEmoji(
                  value,
                  valueEmojis,
                  formatValue(value, valueFormat, (v) => v.toFixed(2))
              ))
            : 'No data'

    const subtitle = count > 0 ? `${count} ${count === 1 ? 'entry' : 'entries'}` : ''

    return {
        title: dateStr,
        value: `${displayName}: ${valueStr}`,
        subtitle
    }
}

/**
 * Create tooltip content for chart point
 */
export function formatChartTooltip(
    label: string,
    value: number,
    datasetLabel: string,
    /** Value → emoji map from the property definition (issue #22) */
    valueEmojis?: EmojiMapping | null
): { title: string; value: string } {
    return {
        title: label,
        value: `${datasetLabel}: ${formatValueWithEmoji(value, valueEmojis, value.toFixed(2))}`
    }
}

/**
 * Create tooltip content for tag cloud item
 */
export function formatTagTooltip(tag: string, frequency: number): { title: string; value: string } {
    return {
        title: tag,
        value: `${frequency} ${frequency === 1 ? 'occurrence' : 'occurrences'}`
    }
}

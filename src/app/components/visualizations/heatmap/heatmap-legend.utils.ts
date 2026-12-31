import type { ValueFormat } from '../../../types'
import { formatValue } from '../../../../utils'

/**
 * What the legend writes next to the swatch of one entry of a custom color
 * mapping (issue #82). `key` is the value the entry colors, as text: a numeric
 * one is shown in the card's value format, like in the tooltip.
 */
export function formatLegendLabel(key: string, valueFormat?: ValueFormat): string {
    const numeric = key.trim() === '' ? Number.NaN : Number(key)
    if (!Number.isFinite(numeric)) return key

    return formatValue(numeric, valueFormat, () => key)
}

import type { ValueFormat, ValueMapping } from '../../../types'
import { formatValue, resolveValueLabels } from '../../../../utils'

/** Between the texts of a color that stands for several */
const TEXT_SEPARATOR = ' / '

/**
 * What the legend writes next to the swatch of one entry of a custom color
 * mapping (issue #82). `key` is the value the entry colors, as text.
 *
 * - The texts that the property's value mapping pairs with that number (issue
 *   #163): all of them, because the color stands for each
 * - Without a text, the number in the card's value format, like in the tooltip
 * - Both for the color of 0 when a day has it because of a value the mapping
 *   does not list (`hasUnlistedDay`): the tooltip of that day shows the number
 */
export function formatLegendLabel(
    key: string,
    valueFormat?: ValueFormat,
    valueMapping?: ValueMapping | null,
    hasUnlistedDay = false
): string {
    const numeric = key.trim() === '' ? Number.NaN : Number(key)
    if (!Number.isFinite(numeric)) return key

    // A day looks up its color by `String(value)`: a key written another way
    // ("1.0") colors no day, so its color is not the one of the text
    const colorsDays = String(numeric) === key
    const texts = colorsDays ? resolveValueLabels(numeric, valueMapping) : []
    if (texts.length === 0 || (numeric === 0 && hasUnlistedDay)) {
        const number = formatValue(numeric, valueFormat, () => key)
        // A text can be the number itself (`0` → 0): it says it once
        if (!texts.includes(number)) texts.push(number)
    }
    return texts.join(TEXT_SEPARATOR)
}

import { describe, expect, test } from 'bun:test'
import { formatLegendLabel } from './heatmap-legend.utils'

describe('formatLegendLabel', () => {
    test('shows a number as it was typed', () => {
        expect(formatLegendLabel('3')).toBe('3')
        expect(formatLegendLabel('1.0')).toBe('1.0')
    })

    test('shows a number in the value format of the card', () => {
        expect(formatLegendLabel('330', 'duration-mm-ss')).toBe('5:30')
    })

    test('shows a key that is no number as it is', () => {
        expect(formatLegendLabel('abc', 'duration-mm-ss')).toBe('abc')
        expect(formatLegendLabel(' ')).toBe(' ')
    })
})

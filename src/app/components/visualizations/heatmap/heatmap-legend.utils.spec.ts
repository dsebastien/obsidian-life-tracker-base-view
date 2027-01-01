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

describe('formatLegendLabel with a value mapping (issue #163)', () => {
    const places = { 'home': 1, 'At the office': 2, 'sick': 3 }

    test('shows the text of the number, exactly as it is in the settings', () => {
        expect(formatLegendLabel('2', undefined, places)).toBe('At the office')
    })

    test('the text replaces the number in the value format', () => {
        expect(formatLegendLabel('2', 'duration-mm-ss', places)).toBe('At the office')
    })

    test('shows every text of the number, in the order of the settings', () => {
        const mapping = { weekend: 4, home: 1, vacation: 4, sick: 4 }
        expect(formatLegendLabel('4', undefined, mapping)).toBe('weekend / vacation / sick')
    })

    test('keeps the number when no text maps to it', () => {
        expect(formatLegendLabel('5', undefined, places)).toBe('5')
        expect(formatLegendLabel('330', 'duration-mm-ss', places)).toBe('5:30')
    })

    test('a blank text is no text', () => {
        // "Add value mapping" stores '' → 0 before the user types anything
        expect(formatLegendLabel('0', undefined, { '': 0 })).toBe('0')
        expect(formatLegendLabel('60', 'duration-mm-ss', { '  ': 60 })).toBe('1:00')
        expect(formatLegendLabel('0', undefined, { '': 0, 'none': 0 })).toBe('none')
    })

    test('keeps the number when its text belongs to another number', () => {
        // A day saying "home" counts as 1: it never has the color of 2
        const mapping = { Home: 1, home: 2 }
        expect(formatLegendLabel('1', undefined, mapping)).toBe('Home')
        expect(formatLegendLabel('2', undefined, mapping)).toBe('2')
    })

    test('keeps the number when the property has no mapping', () => {
        expect(formatLegendLabel('2', undefined, null)).toBe('2')
        expect(formatLegendLabel('2', undefined, {})).toBe('2')
    })

    test('keeps a key that colors no day as it is: its color is not the one of the text', () => {
        // Days are colored by the key '2', the only way the number 2 is written
        expect(formatLegendLabel('2.0', undefined, places)).toBe('2.0')
        expect(formatLegendLabel(' 2', undefined, places)).toBe(' 2')
        expect(formatLegendLabel('home', undefined, places)).toBe('home')
    })

    test('the color of 0 also stands for the values the mapping does not list', () => {
        const mapping = { none: 0, home: 1 }
        // A day with such a value has this color, and its tooltip shows the number
        expect(formatLegendLabel('0', undefined, mapping, true)).toBe('none / 0')
        expect(formatLegendLabel('0', 'duration-mm-ss', mapping, true)).toBe('none / 0:00')
        expect(formatLegendLabel('0', undefined, mapping, false)).toBe('none')
        expect(formatLegendLabel('1', undefined, mapping, true)).toBe('home')
        // A text that is the number itself is not said twice
        expect(formatLegendLabel('0', undefined, { '0': 0, 'home': 1 }, true)).toBe('0')
        // Without a text for 0, the number says it all
        expect(formatLegendLabel('0', undefined, { home: 1 }, true)).toBe('0')
    })
})

import { describe, expect, test } from 'bun:test'
import {
    extractNumber,
    extractNumberWithMapping,
    resolveValueLabel,
    resolveValueLabels,
    isBlankValue,
    extractBoolean,
    extractDate,
    extractList,
    isDateLike,
    extractPropertyName
} from './value.utils'

// Mock Value type for testing
class MockValue {
    constructor(private value: string) {}
    toString(): string {
        return this.value
    }
}

describe('value-extractors', () => {
    describe('extractNumber', () => {
        test('returns null for null input', () => {
            expect(extractNumber(null)).toBeNull()
        })

        test('extracts integer', () => {
            expect(extractNumber(new MockValue('42') as never)).toBe(42)
        })

        test('extracts float', () => {
            expect(extractNumber(new MockValue('3.14') as never)).toBe(3.14)
        })

        test('extracts negative number', () => {
            expect(extractNumber(new MockValue('-10') as never)).toBe(-10)
        })

        test('returns null for "true" (boolean handled by extractBoolean)', () => {
            expect(extractNumber(new MockValue('true') as never)).toBeNull()
            expect(extractNumber(new MockValue('TRUE') as never)).toBeNull()
        })

        test('returns null for "yes" (boolean handled by extractBoolean)', () => {
            expect(extractNumber(new MockValue('yes') as never)).toBeNull()
            expect(extractNumber(new MockValue('YES') as never)).toBeNull()
        })

        test('returns null for "false" (boolean handled by extractBoolean)', () => {
            expect(extractNumber(new MockValue('false') as never)).toBeNull()
            expect(extractNumber(new MockValue('FALSE') as never)).toBeNull()
        })

        test('returns null for "no" (boolean handled by extractBoolean)', () => {
            expect(extractNumber(new MockValue('no') as never)).toBeNull()
            expect(extractNumber(new MockValue('NO') as never)).toBeNull()
        })

        test('returns null for non-numeric string', () => {
            expect(extractNumber(new MockValue('hello') as never)).toBeNull()
            expect(extractNumber(new MockValue('abc123') as never)).toBeNull()
        })

        test('extracts number from string with leading number', () => {
            expect(extractNumber(new MockValue('123abc') as never)).toBe(123)
        })

        test('returns null for actual boolean type', () => {
            expect(extractNumber(true)).toBeNull()
            expect(extractNumber(false)).toBeNull()
        })

        test('returns number for actual number type', () => {
            expect(extractNumber(42)).toBe(42)
            expect(extractNumber(3.14)).toBe(3.14)
            expect(extractNumber(-10)).toBe(-10)
        })

        test('returns null for NaN', () => {
            expect(extractNumber(NaN)).toBeNull()
        })
    })

    describe('extractBoolean', () => {
        test('returns null for null input', () => {
            expect(extractBoolean(null)).toBeNull()
        })

        test('returns null for undefined input', () => {
            expect(extractBoolean(undefined)).toBeNull()
        })

        test('returns true for boolean true', () => {
            expect(extractBoolean(true)).toBe(true)
        })

        test('returns false for boolean false', () => {
            expect(extractBoolean(false)).toBe(false)
        })

        test('returns true for "true" string', () => {
            expect(extractBoolean(new MockValue('true') as never)).toBe(true)
            expect(extractBoolean(new MockValue('TRUE') as never)).toBe(true)
            expect(extractBoolean(new MockValue('True') as never)).toBe(true)
        })

        test('returns true for "yes" string', () => {
            expect(extractBoolean(new MockValue('yes') as never)).toBe(true)
            expect(extractBoolean(new MockValue('YES') as never)).toBe(true)
            expect(extractBoolean(new MockValue('Yes') as never)).toBe(true)
        })

        test('returns false for "false" string', () => {
            expect(extractBoolean(new MockValue('false') as never)).toBe(false)
            expect(extractBoolean(new MockValue('FALSE') as never)).toBe(false)
            expect(extractBoolean(new MockValue('False') as never)).toBe(false)
        })

        test('returns false for "no" string', () => {
            expect(extractBoolean(new MockValue('no') as never)).toBe(false)
            expect(extractBoolean(new MockValue('NO') as never)).toBe(false)
            expect(extractBoolean(new MockValue('No') as never)).toBe(false)
        })

        test('returns null for non-boolean string', () => {
            expect(extractBoolean(new MockValue('hello') as never)).toBeNull()
            expect(extractBoolean(new MockValue('maybe') as never)).toBeNull()
        })

        test('returns null for numbers (handled by extractNumber)', () => {
            expect(extractBoolean(42)).toBeNull()
            expect(extractBoolean(0)).toBeNull()
            expect(extractBoolean(1)).toBeNull()
        })

        test('returns null for empty string', () => {
            expect(extractBoolean(new MockValue('') as never)).toBeNull()
        })

        test('returns null for "null" string', () => {
            expect(extractBoolean(new MockValue('null') as never)).toBeNull()
        })

        test('returns null for "undefined" string', () => {
            expect(extractBoolean(new MockValue('undefined') as never)).toBeNull()
        })
    })

    describe('extractDate', () => {
        test('returns null for null input', () => {
            expect(extractDate(null)).toBeNull()
        })

        test('extracts ISO date YYYY-MM-DD', () => {
            const result = extractDate(new MockValue('2024-01-15') as never)
            expect(result).not.toBeNull()
            expect(result!.getFullYear()).toBe(2024)
            expect(result!.getMonth()).toBe(0)
            expect(result!.getDate()).toBe(15)
        })

        test('extracts ISO datetime', () => {
            const result = extractDate(new MockValue('2024-01-15T10:30:00') as never)
            expect(result).not.toBeNull()
            expect(result!.getFullYear()).toBe(2024)
        })

        test('extracts European DD/MM/YYYY format', () => {
            const result = extractDate(new MockValue('15/01/2024') as never)
            expect(result).not.toBeNull()
            expect(result!.getFullYear()).toBe(2024)
            expect(result!.getMonth()).toBe(0)
            expect(result!.getDate()).toBe(15)
        })

        test('extracts DD-MM-YYYY format', () => {
            const result = extractDate(new MockValue('15-01-2024') as never)
            expect(result).not.toBeNull()
            expect(result!.getFullYear()).toBe(2024)
            expect(result!.getMonth()).toBe(0)
            expect(result!.getDate()).toBe(15)
        })

        test('returns null for invalid date', () => {
            expect(extractDate(new MockValue('not-a-date') as never)).toBeNull()
            expect(extractDate(new MockValue('hello') as never)).toBeNull()
        })

        test('returns null for empty string', () => {
            expect(extractDate(new MockValue('') as never)).toBeNull()
        })
    })

    describe('extractList', () => {
        test('returns empty array for null input', () => {
            expect(extractList(null)).toEqual([])
        })

        test('extracts array-like string with double quotes', () => {
            const result = extractList(new MockValue('["a", "b", "c"]') as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('extracts array-like string with single quotes', () => {
            const result = extractList(new MockValue("['a', 'b', 'c']") as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('extracts array-like string without quotes', () => {
            const result = extractList(new MockValue('[a, b, c]') as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('extracts comma-separated values', () => {
            const result = extractList(new MockValue('a, b, c') as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('trims whitespace from items', () => {
            const result = extractList(new MockValue('  a  ,  b  ,  c  ') as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('returns single item as array', () => {
            const result = extractList(new MockValue('single') as never)
            expect(result).toEqual(['single'])
        })

        test('filters out empty items', () => {
            const result = extractList(new MockValue('a, , b, , c') as never)
            expect(result).toEqual(['a', 'b', 'c'])
        })

        test('returns empty array for empty string', () => {
            const result = extractList(new MockValue('') as never)
            expect(result).toEqual([])
        })

        test('returns empty array for whitespace only', () => {
            const result = extractList(new MockValue('   ') as never)
            expect(result).toEqual([])
        })
    })

    describe('isDateLike', () => {
        test('returns false for null input', () => {
            expect(isDateLike(null)).toBe(false)
        })

        test('returns true for ISO date format', () => {
            expect(isDateLike(new MockValue('2024-01-15') as never)).toBe(true)
            expect(isDateLike(new MockValue('2024-12-31') as never)).toBe(true)
        })

        test('returns true for ISO datetime format', () => {
            expect(isDateLike(new MockValue('2024-01-15T10:30:00') as never)).toBe(true)
        })

        test('returns true for European DD/MM/YYYY format', () => {
            expect(isDateLike(new MockValue('15/01/2024') as never)).toBe(true)
            expect(isDateLike(new MockValue('31/12/2024') as never)).toBe(true)
        })

        test('returns true for DD-MM-YYYY format', () => {
            expect(isDateLike(new MockValue('15-01-2024') as never)).toBe(true)
        })

        test('returns true for DD.MM.YYYY format', () => {
            expect(isDateLike(new MockValue('15.01.2024') as never)).toBe(true)
        })

        test('returns true for YYYY/MM/DD format', () => {
            expect(isDateLike(new MockValue('2024/01/15') as never)).toBe(true)
        })

        test('returns false for non-date strings', () => {
            expect(isDateLike(new MockValue('hello') as never)).toBe(false)
            expect(isDateLike(new MockValue('not a date') as never)).toBe(false)
        })

        test('returns false for numbers', () => {
            expect(isDateLike(new MockValue('12345') as never)).toBe(false)
        })

        test('returns false for empty string', () => {
            expect(isDateLike(new MockValue('') as never)).toBe(false)
        })
    })

    describe('extractNumberWithMapping', () => {
        test('returns null for null input', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2 }
            expect(extractNumberWithMapping(null, mapping)).toBeNull()
        })

        test('returns null for undefined input', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2 }
            expect(extractNumberWithMapping(undefined, mapping)).toBeNull()
        })

        test('returns null for empty string', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2 }
            expect(extractNumberWithMapping('', mapping)).toBeNull()
        })

        test('maps exact star value', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }
            expect(extractNumberWithMapping('⭐⭐', mapping)).toBe(2)
            expect(extractNumberWithMapping('⭐⭐⭐', mapping)).toBe(3)
        })

        test('maps text value case-insensitively', () => {
            const mapping = { Morning: 1, Evening: 2 }
            expect(extractNumberWithMapping('morning', mapping)).toBe(1)
            expect(extractNumberWithMapping('MORNING', mapping)).toBe(1)
            expect(extractNumberWithMapping('evening', mapping)).toBe(2)
        })

        test('trims whitespace before matching', () => {
            const mapping = { Morning: 1, Evening: 2 }
            expect(extractNumberWithMapping('  Morning  ', mapping)).toBe(1)
            expect(extractNumberWithMapping('  evening  ', mapping)).toBe(2)
        })

        test('returns null for unmapped value', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2 }
            expect(extractNumberWithMapping('⭐⭐⭐⭐', mapping)).toBeNull()
            expect(extractNumberWithMapping('Unknown', mapping)).toBeNull()
        })

        test('handles complex multi-word mappings', () => {
            const mapping = {
                'Morning': 1,
                'Evening': 2,
                'Morning + Evening': 3
            }
            expect(extractNumberWithMapping('Morning + Evening', mapping)).toBe(3)
        })

        test('handles heart emoji mappings', () => {
            const mapping = { '❤️': 1, '❤️❤️': 2, '❤️❤️❤️': 3 }
            expect(extractNumberWithMapping('❤️❤️', mapping)).toBe(2)
        })

        test('does not do partial matching', () => {
            const mapping = { '⭐⭐⭐': 3 }
            expect(extractNumberWithMapping('⭐⭐', mapping)).toBeNull()
        })

        test('works with MockValue objects', () => {
            const mapping = { '⭐': 1, '⭐⭐': 2 }
            expect(extractNumberWithMapping(new MockValue('⭐⭐') as never, mapping)).toBe(2)
        })
    })

    describe('extractPropertyName', () => {
        test('extracts property name from namespaced propertyId', () => {
            expect(extractPropertyName('note.lolz')).toBe('lolz')
            expect(extractPropertyName('file.name')).toBe('name')
            expect(extractPropertyName('note.health_energy_level')).toBe('health_energy_level')
        })

        test('returns property name when no namespace', () => {
            expect(extractPropertyName('lolz')).toBe('lolz')
            expect(extractPropertyName('health_energy_level')).toBe('health_energy_level')
        })

        test('handles multiple dots (uses last one)', () => {
            expect(extractPropertyName('some.nested.property.name')).toBe('name')
        })

        test('handles edge cases', () => {
            expect(extractPropertyName('')).toBe('')
            expect(extractPropertyName('.')).toBe('')
            expect(extractPropertyName('prefix.')).toBe('')
        })

        test('handles common property namespaces', () => {
            expect(extractPropertyName('note.title')).toBe('title')
            expect(extractPropertyName('note.tags')).toBe('tags')
            expect(extractPropertyName('file.name')).toBe('name')
            expect(extractPropertyName('file.path')).toBe('path')
        })
    })

    describe('isBlankValue', () => {
        test('treats null, undefined, empty and whitespace as blank', () => {
            for (const value of [null, undefined, '', '   ']) {
                expect(isBlankValue(value)).toBe(true)
            }
        })

        test('treats Bases\' NullValue (stringifies to "null") as blank', () => {
            expect(isBlankValue(new MockValue('null'))).toBe(true)
        })

        test('treats real values as present, including 0 and false', () => {
            for (const value of ['mild', 0, false, new MockValue('high')]) {
                expect(isBlankValue(value)).toBe(false)
            }
        })
    })
})

describe('resolveValueLabel', () => {
    const mapping = { bad: 0, ok: 1, great: 2 }

    test('returns the text mapped to the value', () => {
        expect(resolveValueLabel(0, mapping)).toBe('bad')
        expect(resolveValueLabel(2, mapping)).toBe('great')
    })

    test('returns null when no entry maps to the value', () => {
        expect(resolveValueLabel(1.5, mapping)).toBeNull()
    })

    test('returns null without a value or a mapping', () => {
        expect(resolveValueLabel(null, mapping)).toBeNull()
        expect(resolveValueLabel(1, null)).toBeNull()
    })

    test('returns the first text when several map to the value', () => {
        expect(resolveValueLabel(1, { fine: 1, ok: 1, great: 2 })).toBe('fine')
    })

    test('never returns a blank text', () => {
        // "Add value mapping" stores '' → 0 before the user types anything
        expect(resolveValueLabel(0, { '': 0 })).toBeNull()
        expect(resolveValueLabel(0, { '   ': 0 })).toBeNull()
        expect(resolveValueLabel(0, { '': 0, 'bad': 0 })).toBe('bad')
    })
})

describe('resolveValueLabels', () => {
    test('returns every text mapped to the value, in the order of the mapping', () => {
        expect(resolveValueLabels(4, { weekend: 4, home: 1, vacation: 4 })).toEqual([
            'weekend',
            'vacation'
        ])
    })

    test('leaves blank texts out', () => {
        expect(resolveValueLabels(0, { '': 0, ' ': 0, 'none': 0 })).toEqual(['none'])
    })

    test('leaves a text out when a note with it gets the number of an earlier one', () => {
        // Notes match without regard to case, so a note saying "home" counts as 1
        const mapping = { Home: 1, home: 2, office: 2 }
        expect(resolveValueLabels(1, mapping)).toEqual(['Home'])
        expect(resolveValueLabels(2, mapping)).toEqual(['office'])
        expect(resolveValueLabels(1, { Home: 1, home: 1 })).toEqual(['Home', 'home'])
    })

    test('leaves a text out when no note can match it', () => {
        // Only in a data.json edited by hand: the settings page trims
        expect(resolveValueLabels(1, { ' home': 1, 'office': 1 })).toEqual(['office'])
    })

    test('returns nothing without a value, a mapping or a match', () => {
        expect(resolveValueLabels(null, { home: 1 })).toEqual([])
        expect(resolveValueLabels(1, null)).toEqual([])
        expect(resolveValueLabels(2, { home: 1 })).toEqual([])
    })
})

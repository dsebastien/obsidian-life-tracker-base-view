import { describe, expect, it } from 'bun:test'
import { formatHeatmapTooltip } from './tooltip'
import { TimeGranularity, type AggregationMethod, type VisualizationDataPoint } from '../../types'
import { sharedAggregationService } from '../../services/data-aggregation.service'

const mapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }
const date = new Date(2026, 10, 25)

describe('formatHeatmapTooltip value label', () => {
    it('shows the mapped label for an exact value', () => {
        const t = formatHeatmapTooltip(
            date,
            2,
            1,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            mapping
        )
        expect(t.value).toBe('Rating: ⭐⭐')
    })
    it('keeps the number when no label matches', () => {
        const t = formatHeatmapTooltip(
            date,
            1.5,
            2,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            mapping
        )
        expect(t.value).toBe('Rating: 1.50')
    })
    it('keeps the number when only a blank mapping row matches', () => {
        const t = formatHeatmapTooltip(
            date,
            0,
            1,
            'Rating',
            TimeGranularity.Daily,
            null,
            undefined,
            { '': 0 }
        )
        expect(t.value).toBe('Rating: 0.00')
    })
    it('names the text of the note when another one differs from an earlier text by case only', () => {
        const t = formatHeatmapTooltip(
            date,
            2,
            1,
            'Place',
            TimeGranularity.Daily,
            null,
            undefined,
            { Home: 1, home: 2, office: 2 }
        )
        expect(t.value).toBe('Place: office')
    })
})

describe('formatHeatmapTooltip on days combining several notes', () => {
    /** Tooltip value of the one day holding these entries (null: a blank note) */
    function dayTooltip(
        values: (number | null)[],
        method: AggregationMethod = 'average',
        emojis: Record<string, string> | null = null
    ): string {
        const points = values.map((numericValue, i): VisualizationDataPoint => ({
            filePath: `note-${i}.md`,
            dateAnchor: {
                date,
                source: { type: 'filename', pattern: 'YYYY-MM-DD' },
                confidence: 'high'
            },
            numericValue,
            booleanValue: null,
            displayLabel: null,
            listValues: []
        }))
        const { cells } = sharedAggregationService.aggregateForHeatmap(
            points,
            'note.rating',
            'Rating',
            TimeGranularity.Daily,
            method
        )
        expect(cells).toHaveLength(1)
        const cell = cells[0]!
        return formatHeatmapTooltip(
            cell.date,
            cell.value,
            cell.count,
            'Rating',
            TimeGranularity.Daily,
            emojis,
            undefined,
            mapping
        ).value
    }

    it('labels a day with a single entry, whatever the aggregation', () => {
        expect(dayTooltip([2])).toBe('Rating: ⭐⭐')
        expect(dayTooltip([2], 'sum')).toBe('Rating: ⭐⭐')
    })
    it('never labels an average that lands on a mapped number', () => {
        expect(dayTooltip([1, 3])).toBe('Rating: 2.00')
    })
    it('never labels a sum that lands on a mapped number', () => {
        expect(dayTooltip([1, 1], 'sum')).toBe('Rating: 2.00')
    })
    it('never labels a day that also holds a note without a value', () => {
        expect(dayTooltip([2, null])).toBe('Rating: 2.00')
    })
    it('keeps the emoji of a combined value', () => {
        expect(dayTooltip([1, 3], 'average', { '2': '😐' })).toBe('Rating: 😐 2.00')
    })
})

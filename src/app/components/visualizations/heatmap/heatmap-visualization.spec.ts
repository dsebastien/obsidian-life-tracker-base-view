import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { App, BasesPropertyId } from 'obsidian'
import { HeatmapVisualization } from './heatmap-visualization'
import { getVisualizationConfig } from '../../../view/visualization-config.helper'
import {
    VisualizationType,
    createDefaultPropertyDefinition,
    type ColumnVisualizationConfig,
    type HeatmapConfig,
    type PropertyDefinition,
    type VisualizationDataPoint
} from '../../../types'
import { anyElement, heatmapCell, installDomStandIns } from '../../../../test-stand-ins'

const propertyId = 'note.rating' as BasesPropertyId

/** Notes of 1 November 2026 with these ratings */
function notesOfTheDay(...ratings: number[]): VisualizationDataPoint[] {
    return ratings.map((numericValue, i) => ({
        filePath: `note-${i}.md`,
        dateAnchor: {
            date: new Date(2026, 10, 1),
            source: { type: 'filename', pattern: 'YYYY-MM-DD' },
            confidence: 'high'
        },
        numericValue,
        booleanValue: null,
        displayLabel: null,
        listValues: []
    }))
}

/** The real card, configured by this property definition and these card settings */
function createCard(
    settings: Partial<PropertyDefinition>,
    cardConfig: Partial<ColumnVisualizationConfig> = {},
    containerEl = anyElement()
): HeatmapVisualization {
    const config = getVisualizationConfig(
        VisualizationType.Heatmap,
        {
            id: 'card',
            propertyId,
            visualizationType: VisualizationType.Heatmap,
            displayName: 'Rating',
            configuredAt: 0,
            ...cardConfig
        },
        () => undefined,
        { ...createDefaultPropertyDefinition('id', 0), ...settings }
    )
    return new HeatmapVisualization(
        containerEl,
        {} as App,
        propertyId,
        'Rating',
        config as HeatmapConfig
    )
}

let restoreDom = (): void => undefined
beforeAll(() => {
    restoreDom = installDomStandIns()
})
afterAll(() => {
    restoreDom()
})

describe('heatmap cell tooltip', () => {
    /** What the tooltip of the day says, on a card configured by this definition */
    function dayTooltip(
        ratings: number[],
        settings: Partial<PropertyDefinition>,
        valueFormat?: HeatmapConfig['valueFormat']
    ): string | undefined {
        const card = createCard(settings, { valueFormat })
        card.render(notesOfTheDay(...ratings))
        const [day] = card.getExportData()!.rows
        return card['formatCellTooltip'](heatmapCell(day!))?.value
    }

    const valueMapping = { '⭐': 1, '⭐⭐': 2, '⭐⭐⭐': 3 }

    test('a day with one note shows the text of the property definition (issue #193)', () => {
        expect(dayTooltip([2], { valueMapping })).toBe('Rating: ⭐⭐')
    })

    test('a day with several notes shows the number and its emoji', () => {
        expect(dayTooltip([1, 3], { valueMapping, valueEmojis: { '2': '😐' } })).toBe(
            'Rating: 😐 2.00'
        )
    })

    test('a value the mapping does not list is never named by the text of 0', () => {
        const mapping = { valueMapping: { none: 0, home: 1 } }
        const card = createCard(mapping)
        const says = (): string[] =>
            card
                .getExportData()!
                .rows.map((row) => card['formatCellTooltip'](heatmapCell(row))!.value!)
        const [none] = notesOfTheDay(0)
        const sick = { ...none!, isUnmapped: true }

        card.render([none!])
        expect(says()).toEqual(['Rating: none'])
        // In place, on the same card
        card.update([sick])
        expect(says()).toEqual(['Rating: 0.00'])
        card.update([none!])
        expect(says()).toEqual(['Rating: none'])
        card.render([sick])
        expect(says()).toEqual(['Rating: 0.00'])
    })

    test('without a mapping, the value format of the card applies', () => {
        expect(dayTooltip([330], {}, 'duration-mm-ss')).toBe('Rating: 5:30')
    })
})

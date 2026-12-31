import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { App, BasesPropertyId } from 'obsidian'
import { HeatmapVisualization } from './heatmap-visualization'
import { getVisualizationConfig } from '../../../view/visualization-config.helper'
import {
    VisualizationType,
    createDefaultPropertyDefinition,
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

describe('heatmap cell tooltip', () => {
    let restoreDom = (): void => undefined
    beforeAll(() => {
        restoreDom = installDomStandIns()
    })
    afterAll(() => {
        restoreDom()
    })

    /** What the tooltip of the day says, on a card configured by this definition */
    function dayTooltip(
        ratings: number[],
        settings: Partial<PropertyDefinition>,
        valueFormat?: HeatmapConfig['valueFormat']
    ): string | undefined {
        const definition = { ...createDefaultPropertyDefinition('id', 0), ...settings }
        const card = new HeatmapVisualization(
            anyElement(),
            {} as App,
            propertyId,
            'Rating',
            getVisualizationConfig(
                VisualizationType.Heatmap,
                {
                    id: 'card',
                    propertyId,
                    visualizationType: VisualizationType.Heatmap,
                    displayName: 'Rating',
                    configuredAt: 0,
                    valueFormat
                },
                () => undefined,
                definition
            ) as HeatmapConfig
        )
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

    test('without a mapping, the value format of the card applies', () => {
        expect(dayTooltip([330], {}, 'duration-mm-ss')).toBe('Rating: 5:30')
    })
})

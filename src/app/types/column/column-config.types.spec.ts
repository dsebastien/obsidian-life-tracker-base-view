import { describe, expect, test } from 'bun:test'
import {
    DEFAULT_TARGET_WARN_THRESHOLD,
    normalizeTargetConfig,
    overlayReversesYAxis,
    supportsTarget,
    type OverlayVisualizationConfig
} from './column-config.types'
import { TimeGranularity } from '../visualization/time-granularity.intf'
import { VisualizationType } from '../visualization/visualization-type.intf'

const VALID = {
    value: 3,
    metric: 'count',
    period: 'weekly',
    direction: 'at-least'
}

describe('normalizeTargetConfig', () => {
    test('accepts a well-formed target', () => {
        expect(normalizeTargetConfig(VALID)).toEqual({
            enabled: true,
            value: 3,
            metric: 'count',
            period: TimeGranularity.Weekly,
            direction: 'at-least',
            warnThreshold: DEFAULT_TARGET_WARN_THRESHOLD
        })
    })

    test('accepts the days metric and keeps a stored count as count', () => {
        expect(normalizeTargetConfig({ ...VALID, metric: 'days' })?.metric).toBe('days')
        expect(normalizeTargetConfig(VALID)?.metric).toBe('count')
    })

    test('treats a missing "enabled" as enabled: a hand-written target is meant to be on', () => {
        expect(normalizeTargetConfig(VALID)?.enabled).toBe(true)
        expect(normalizeTargetConfig({ ...VALID, enabled: false })?.enabled).toBe(false)
    })

    test('keeps a usable unit and drops an empty one', () => {
        expect(normalizeTargetConfig({ ...VALID, unit: ' reps ' })?.unit).toBe('reps')
        expect(normalizeTargetConfig({ ...VALID, unit: '  ' })?.unit).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, unit: 42 })?.unit).toBeUndefined()
    })

    test('keeps an in-range warn threshold and replaces anything else', () => {
        expect(normalizeTargetConfig({ ...VALID, warnThreshold: 0.8 })?.warnThreshold).toBe(0.8)
        expect(normalizeTargetConfig({ ...VALID, warnThreshold: 5 })?.warnThreshold).toBe(
            DEFAULT_TARGET_WARN_THRESHOLD
        )
        expect(normalizeTargetConfig({ ...VALID, warnThreshold: 'high' })?.warnThreshold).toBe(
            DEFAULT_TARGET_WARN_THRESHOLD
        )
    })

    test('rejects a target rather than half-applying it', () => {
        expect(normalizeTargetConfig(undefined)).toBeUndefined()
        expect(normalizeTargetConfig(null)).toBeUndefined()
        expect(normalizeTargetConfig([VALID])).toBeUndefined()
        expect(normalizeTargetConfig('3 per week')).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, value: 'three' })).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, value: Number.NaN })).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, metric: 'median' })).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, period: 'fortnightly' })).toBeUndefined()
        expect(normalizeTargetConfig({ ...VALID, direction: 'exactly' })).toBeUndefined()
    })
})

describe('supportsTarget', () => {
    test('is true for the progress ring and cartesian charts', () => {
        expect(supportsTarget(VisualizationType.Progress)).toBe(true)
        expect(supportsTarget(VisualizationType.LineChart)).toBe(true)
        expect(supportsTarget(VisualizationType.BarChart)).toBe(true)
        expect(supportsTarget(VisualizationType.AreaChart)).toBe(true)
    })

    test('is false where there is nowhere to draw it', () => {
        expect(supportsTarget(VisualizationType.Heatmap)).toBe(false)
        expect(supportsTarget(VisualizationType.PieChart)).toBe(false)
        expect(supportsTarget(VisualizationType.TagCloud)).toBe(false)
    })
})

describe('overlayReversesYAxis', () => {
    test('only a real true reverses a range chart', () => {
        const type = VisualizationType.RangeChart
        expect(overlayReversesYAxis({ visualizationType: type, reverseYAxis: true })).toBe(true)
        expect(overlayReversesYAxis({ visualizationType: type })).toBe(false)
        // A hand-edited .base file can hold any value
        const stored: Pick<OverlayVisualizationConfig, 'visualizationType' | 'reverseYAxis'> = {
            visualizationType: type
        }
        const handEdited = Object.assign(stored, { reverseYAxis: 'yes' })
        expect(overlayReversesYAxis(handEdited)).toBe(false)
    })

    test('a flag left on another overlay type does nothing', () => {
        expect(
            overlayReversesYAxis({
                visualizationType: VisualizationType.LineChart,
                reverseYAxis: true
            })
        ).toBe(false)
    })
})

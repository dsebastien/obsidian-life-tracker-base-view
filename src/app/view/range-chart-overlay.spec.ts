import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import * as chartJs from 'chart.js'
import type { BasesPropertyId, QueryController } from 'obsidian'
import { LifeTrackerView } from './life-tracker-view'
import { OVERLAY_CONFIGS_KEY } from './column-config.service'
import { LifeTrackerPlugin } from '../plugin'
import { ChartLoaderService } from '../services/chart-loader.service'
import { ChartVisualization } from '../components/visualizations/chart/chart-visualization'
import { VisualizationType } from '../types'

/** Stands in for any DOM node: every property is the node, every call returns it */
const anyNode: unknown = new Proxy(() => undefined, {
    get: (_target, key): unknown => {
        if (key === Symbol.toPrimitive) return () => ''
        // Not a promise: awaiting it would never end
        return key === 'then' ? undefined : anyNode
    },
    set: () => true,
    apply: () => anyNode
})

/** Browser globals the view reads, which Bun does not have */
const browserGlobals: Record<string, unknown> = {
    activeDocument: anyNode,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (frame: () => void) => {
        frame()
        return 0
    },
    cancelAnimationFrame: () => undefined,
    ResizeObserver: class {
        observe(): void {}
    }
}

/** Chart.js with a `Chart` that keeps its options and draws nothing */
const chartJsStandIn: typeof chartJs = {
    ...chartJs,
    Chart: new Proxy(chartJs.Chart, {
        construct: (_target, args: unknown[]): object => args[1] as object
    })
}

/** The real view, rebuilt at once instead of after the debounce */
class OpenView extends LifeTrackerView {
    override registerDomEvent(): void {}
    override onDataUpdated(): void {
        this['rebuildView']()
    }
}

/** Whether the y-axis is reversed on the card of an overlay stored like this */
async function isReversed(stored: Record<string, unknown>): Promise<boolean | undefined> {
    const plugin = new LifeTrackerPlugin({} as never, {} as never)
    await plugin.loadSettings()
    const view = new OpenView({} as QueryController, anyNode as HTMLElement, plugin)
    const propertyIds = ['note.bed', 'note.wake'] as BasesPropertyId[]
    const config: Record<string, unknown> = {
        hideControlBar: true,
        [OVERLAY_CONFIGS_KEY]: {
            night: { id: 'night', propertyIds, displayName: 'Sleep', configuredAt: 0, ...stored }
        }
    }
    view.config = {
        get: (key: string) => config[key],
        getOrder: () => propertyIds,
        getDisplayName: (id: string) => id
    } as never
    view.data = {
        data: [
            {
                file: { path: '2026-11-01.md' },
                getValue: (id: string) => (id === 'note.bed' ? '23:30' : '07:15')
            }
        ]
    } as never
    view.onDataUpdated()
    // The chart is created once the Chart.js module has loaded
    await ChartLoaderService.getChartJs()

    const card = view['visualizations'].get('night')?.visualization
    if (!(card instanceof ChartVisualization)) throw new Error('The overlay has no chart')
    return card['chart']?.options.scales?.['y']?.reverse
}

describe('reverse y-axis of a range chart overlay', () => {
    const originals = Object.keys(browserGlobals).map(
        (key) => [key, Object.getOwnPropertyDescriptor(window, key)] as const
    )
    const loader = spyOn(ChartLoaderService, 'getChartJs')
    beforeAll(() => {
        for (const [key, value] of Object.entries(browserGlobals)) {
            Object.defineProperty(window, key, { configurable: true, writable: true, value })
        }
        loader.mockResolvedValue(chartJsStandIn)
    })
    afterAll(() => {
        loader.mockRestore()
        for (const [key, original] of originals) {
            if (original) Object.defineProperty(window, key, original)
            else Reflect.deleteProperty(window, key)
        }
    })

    test('the stored option reaches the chart', async () => {
        const visualizationType = VisualizationType.RangeChart
        expect(await isReversed({ visualizationType, reverseYAxis: true })).toBe(true)
        expect(await isReversed({ visualizationType })).toBe(false)
        // A hand-edited .base file can hold any value
        expect(await isReversed({ visualizationType, reverseYAxis: 'true' })).toBe(false)
    })
})

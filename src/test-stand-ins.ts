import * as chartJs from 'chart.js'
import type { CartesianTooltipContext, ChartData, ChartInstance } from './app/types'

/**
 * Stand-ins for specs that drive the real views, cards and settings rows: Bun
 * has no DOM, and Chart.js needs a canvas. Test code only, never bundled.
 */

/** Any property is the node itself and any call returns it */
const blankNode: unknown = new Proxy(() => undefined, {
    get: (_target, key): unknown => {
        if (key === Symbol.toPrimitive) return () => ''
        // Not a promise: awaiting it would never end
        return key === 'then' ? undefined : blankNode
    },
    set: () => true,
    apply: () => blankNode
})

/**
 * A DOM node the test does not look at, so the code under test can build
 * whatever it wants on it. `known` holds the few members the test does look
 * at; they are this node's own, not those of the nodes created from it.
 */
export function anyElement(known: Record<string, unknown> = {}): HTMLElement {
    const node: unknown = new Proxy(known, {
        get: (_target, key): unknown =>
            typeof key === 'string' && key in known
                ? known[key]
                : Reflect.get(blankNode as object, key),
        set: () => true
    })
    return node as HTMLElement
}

/** A node that code under test created in a {@link recordingElement} */
export interface CreatedNode {
    cls: string
    text: string
    children: CreatedNode[]
    element: HTMLElement
}

/** Every node with this class among the created ones, however deep */
export function createdWithClass(created: CreatedNode[], cls: string): CreatedNode[] {
    return created.flatMap((node) => [
        ...(node.cls.split(' ').includes(cls) ? [node] : []),
        ...createdWithClass(node.children, cls)
    ])
}

/**
 * A DOM node that keeps what is created in it, for tests that look at the
 * result. It finds what it holds by a single class (`.name`). `known` is as in
 * {@link anyElement}.
 */
export function recordingElement(
    created: CreatedNode[],
    known: Record<string, unknown> = {}
): HTMLElement {
    const create = (options: { cls?: string; text?: string } = {}): HTMLElement => {
        const children: CreatedNode[] = []
        const element = recordingElement(children)
        created.push({ cls: options.cls ?? '', text: options.text ?? '', children, element })
        return element
    }
    return anyElement({
        createDiv: create,
        createSpan: create,
        empty: () => created.splice(0),
        querySelector: (selector: string) =>
            /^\.[\w-]+$/.test(selector)
                ? (createdWithClass(created, selector.slice(1))[0]?.element ?? null)
                : anyElement(),
        ...known
    })
}

/** The label of every swatch in the legend of a heatmap with its own colors */
export function heatmapLegendLabels(created: CreatedNode[]): string[] {
    return created.flatMap((node) =>
        node.cls.includes('lt-heatmap-legend--discrete')
            ? node.children.map((item) => item.children.map(({ text }) => text).join(''))
            : heatmapLegendLabels(node.children)
    )
}

/** Gives Bun the browser globals the views and cards read; returns the undo */
export function installDomStandIns(): () => void {
    const globals: Record<string, unknown> = {
        activeDocument: anyElement({ body: anyElement() }),
        matchMedia: () => ({ matches: false }),
        // Runs the frame at once
        requestAnimationFrame: (frame: () => void) => {
            frame()
            return 0
        },
        cancelAnimationFrame: () => undefined,
        ResizeObserver: class {
            observe(): void {}
            disconnect(): void {}
        }
    }
    const originals = Object.keys(globals).map(
        (key) => [key, Object.getOwnPropertyDescriptor(window, key)] as const
    )
    for (const [key, value] of Object.entries(globals)) {
        Object.defineProperty(window, key, { configurable: true, writable: true, value })
    }
    return () => {
        for (const [key, original] of originals) {
            if (original) Object.defineProperty(window, key, original)
            else Reflect.deleteProperty(window, key)
        }
    }
}

/**
 * A heatmap cell as the renderer leaves it: its day, value and note count.
 * `row` is a row of the heatmap's export data.
 */
export function heatmapCell(row: (string | number | null)[]): HTMLElement {
    const [date, value, count] = row
    return anyElement({
        dataset: {
            date,
            ...(value === null ? {} : { value: String(value) }),
            count: String(count)
        }
    })
}

/**
 * The Chart.js module with a `Chart` that keeps its data and options and draws
 * nothing. Hand it to `ChartLoaderService.getChartJs` or to an initializer.
 */
export const chartJsStandIn: typeof chartJs = {
    ...chartJs,
    Chart: new Proxy(chartJs.Chart, {
        construct: (_target, args: unknown[]): object => {
            const { data, options } = args[1] as { data: unknown; options: unknown }
            return { data, options, update: () => undefined, destroy: () => undefined }
        }
    })
}

/**
 * The context of a canvas of this size, for specs that run the real Chart.js:
 * it lays out its scales and bars, and what it draws goes nowhere.
 */
export function canvasContext(width: number, height: number): CanvasRenderingContext2D {
    const context: unknown = anyElement({
        canvas: { width, height, getContext: () => context },
        measureText: (text: string) => ({ width: text.length * 6 }),
        // Chart.js takes anything with a length for a list of canvases
        length: undefined
    })
    return context as CanvasRenderingContext2D
}

/**
 * The tooltip row of every point of every series, as worded by the callback
 * the chart was created with. `shown` is the data the chart shows now.
 */
export function chartTooltipRows(chart: ChartInstance, shown: ChartData): string[][] {
    const callback: unknown = chart.options.plugins?.tooltip?.callbacks?.label
    const label = callback as (context: CartesianTooltipContext) => string
    return shown.datasets.map((dataset, datasetIndex) =>
        dataset.data.map((y, dataIndex) =>
            label({ dataset: { label: dataset.label }, parsed: { y }, datasetIndex, dataIndex })
        )
    )
}

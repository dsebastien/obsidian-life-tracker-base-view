import { afterEach, describe, expect, test } from 'bun:test'
import { showCardContextMenu } from './card-context-menu'
import { VisualizationType } from '../../types'
import { anyElement } from '../../../test-stand-ins'

class FakeMouseEvent {
    constructor(
        public clientX: number,
        public clientY: number,
        public target: { ownerDocument?: Document } | null
    ) {}
}

function fakeDocument(innerWidth: number, innerHeight: number) {
    const popoverStyle: Record<string, string> = {}
    let overlayCalls = 0

    const doc = {
        defaultView: { innerWidth, innerHeight },
        addEventListener: () => {},
        removeEventListener: () => {}
    } as unknown as Document
    const popover = anyElement({
        style: popoverStyle,
        ownerDocument: doc,
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        contains: () => false
    })
    const overlay = anyElement({
        createDiv: () => popover,
        addEventListener: () => {},
        remove: () => {}
    })
    doc.body = anyElement({
        createDiv: () => {
            overlayCalls++
            return overlay
        }
    })

    return { doc, popoverStyle, overlayCalls: () => overlayCalls }
}

describe('showCardContextMenu window', () => {
    const globals = globalThis as unknown as {
        MouseEvent?: unknown
        activeDocument?: unknown
    }
    const bunWindow = window as unknown as {
        innerWidth?: number
        innerHeight?: number
    }
    const originalMouseEvent = globals.MouseEvent
    const originalActiveDocument = globals.activeDocument
    const originalInnerWidth = bunWindow.innerWidth
    const originalInnerHeight = bunWindow.innerHeight

    afterEach(() => {
        if (originalMouseEvent === undefined) delete globals.MouseEvent
        else globals.MouseEvent = originalMouseEvent
        if (originalActiveDocument === undefined) delete globals.activeDocument
        else globals.activeDocument = originalActiveDocument
        bunWindow.innerWidth = originalInnerWidth
        bunWindow.innerHeight = originalInnerHeight
    })

    test('opens inside the window of the card, not the active window', () => {
        const main = fakeDocument(1440, 900)
        const popout = fakeDocument(684, 400)
        globals.activeDocument = main.doc
        globals.MouseEvent = FakeMouseEvent
        bunWindow.innerWidth = 1440
        bunWindow.innerHeight = 900

        const event = new FakeMouseEvent(600, 300, { ownerDocument: popout.doc })
        showCardContextMenu(
            event as unknown as MouseEvent,
            VisualizationType.LineChart,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            false,
            false,
            false,
            true,
            false,
            () => {}
        )

        expect(main.overlayCalls()).toBe(0)
        expect(popout.overlayCalls()).toBe(1)
        expect(popout.popoverStyle).toEqual({ left: '59px', top: '60px' })
    })
})

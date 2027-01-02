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

/** `menuHeight` is the height the style sheet gives the menu */
function fakeDocument(innerWidth: number, innerHeight: number, menuHeight = 0) {
    const popoverStyle: Record<string, string> = {}
    const keydown = new Set<(event: { key: string }) => void>()
    let overlayCalls = 0
    let removed = 0

    const doc = {
        defaultView: { innerWidth, innerHeight },
        addEventListener: (_type: string, listener: (event: { key: string }) => void) =>
            keydown.add(listener),
        removeEventListener: (_type: string, listener: (event: { key: string }) => void) =>
            keydown.delete(listener)
    } as unknown as Document
    const popover = anyElement({
        style: popoverStyle,
        offsetHeight: menuHeight,
        ownerDocument: doc,
        querySelectorAll: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        contains: () => false
    })
    const overlay = anyElement({
        createDiv: () => popover,
        addEventListener: () => {},
        remove: () => {
            removed++
        }
    })
    doc.body = anyElement({
        createDiv: () => {
            overlayCalls++
            return overlay
        }
    })

    return {
        doc,
        popoverStyle,
        overlayCalls: () => overlayCalls,
        removed: () => removed,
        keydown
    }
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

    /** Right-click a card of `cardDocument` while the main window is active */
    const openMenu = (
        cardDocument: Document,
        x: number,
        y: number
    ): ReturnType<typeof fakeDocument> => {
        const main = fakeDocument(1440, 900)
        globals.activeDocument = main.doc
        globals.MouseEvent = FakeMouseEvent
        bunWindow.innerWidth = 1440
        bunWindow.innerHeight = 900

        const event = new FakeMouseEvent(x, y, { ownerDocument: cardDocument })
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
        return main
    }

    test('opens inside the window of the card, not the active window', () => {
        const popout = fakeDocument(684, 400)
        const main = openMenu(popout.doc, 600, 300)

        expect(main.overlayCalls()).toBe(0)
        expect(popout.overlayCalls()).toBe(1)
        expect(popout.popoverStyle).toEqual({ left: '59px', top: '60px' })
    })

    test('a window up to 640px wide keeps the whole menu, which fills its width', () => {
        // 600 - 24 = 576px wide; 700px of options in a 900px high window
        const popout = fakeDocument(600, 900, 700)
        openMenu(popout.doc, 570, 880)
        expect(popout.popoverStyle).toEqual({ left: '12px', top: '188px' })

        // A menu with few options stays at the click
        const few = fakeDocument(600, 900, 300)
        openMenu(few.doc, 570, 450)
        expect(few.popoverStyle).toEqual({ left: '12px', top: '450px' })
    })

    test('listens for Escape in the window of the card, until the menu closes', () => {
        const popout = fakeDocument(684, 400)
        const main = openMenu(popout.doc, 600, 300)
        expect(main.keydown.size).toBe(0)
        expect(popout.keydown.size).toBe(1)

        for (const listener of popout.keydown) listener({ key: 'Escape' })
        expect(popout.removed()).toBe(1)
        expect(popout.keydown.size).toBe(0)
    })
})

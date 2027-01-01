import { describe, expect, test } from 'bun:test'
import type { BasesPropertyId } from 'obsidian'
import {
    OverlayEditModal,
    overlayUpdateFromEditResult,
    type OverlayEditResult
} from './overlay-edit-modal'
import { VisualizationType, type OverlayVisualizationConfig } from '../../types'

describe('overlayUpdateFromEditResult', () => {
    test('writes every field the modal edits, value format and outliers included', () => {
        const result: OverlayEditResult = {
            displayName: 'Sleep vs pace',
            visualizationType: VisualizationType.RangeChart,
            propertyIds: ['note.sleep', 'note.pace'] as BasesPropertyId[],
            referenceLines: undefined,
            hideIndividualVisualizations: true,
            aggregationMethod: 'sum',
            valueFormat: 'duration-mm-ss',
            outliers: 'show-all',
            reverseYAxis: true
        }
        expect(overlayUpdateFromEditResult(result)).toEqual({ ...result })
    })

    test('defaults are written as cleared, not left stale', () => {
        const update = overlayUpdateFromEditResult({
            displayName: 'Overlay',
            visualizationType: VisualizationType.BarChart,
            propertyIds: ['note.a', 'note.b'] as BasesPropertyId[],
            hideIndividualVisualizations: false,
            aggregationMethod: undefined,
            valueFormat: undefined,
            outliers: undefined,
            reverseYAxis: undefined
        })
        expect('valueFormat' in update).toBe(true)
        expect(update.valueFormat).toBeUndefined()
        expect('outliers' in update).toBe(true)
        expect(update.outliers).toBeUndefined()
        expect('reverseYAxis' in update).toBe(true)
        expect(update.reverseYAxis).toBeUndefined()
    })
})

/** A DOM node as far as the modal needs one: Bun has no DOM */
class FakeNode {
    readonly children: FakeNode[] = []
    readonly classList = { add: (): void => undefined, remove: (): void => undefined }
    readonly listeners = new Map<string, () => void>()
    text = ''
    id = ''
    checked = false
    hidden = false

    createEl = (_tag: string, options: { text?: string } = {}): FakeNode => {
        const node = new FakeNode()
        node.text = options.text ?? ''
        this.children.push(node)
        return node
    }
    createDiv = (options?: { text?: string }): FakeNode => this.createEl('div', options)
    createSpan = this.createDiv
    empty(): void {
        this.children.length = 0
    }
    addClass(): void {}
    focus(): void {}
    toggleClass(name: string, on: boolean): void {
        if (name === 'lt-hidden') this.hidden = on
    }
    addEventListener(type: string, listener: () => void): void {
        this.listeners.set(type, listener)
    }
    /** The first node below this one that matches */
    find(matches: (node: FakeNode) => boolean): FakeNode | undefined {
        for (const child of this.children) {
            const found = matches(child) ? child : child.find(matches)
            if (found) return found
        }
        return undefined
    }
}

/** The real modal, open on an overlay of two properties */
function openModal(stored: Partial<OverlayVisualizationConfig>) {
    const root = new FakeNode()
    const content: unknown = root
    class OpenModal extends OverlayEditModal {
        override contentEl = content as HTMLElement
        override close(): void {}
    }
    const saved: OverlayEditResult[] = []
    const modal = new OpenModal(
        {} as never,
        {
            id: 'night',
            propertyIds: ['note.bed', 'note.wake'] as BasesPropertyId[],
            visualizationType: VisualizationType.RangeChart,
            displayName: 'Sleep',
            configuredAt: 0,
            ...stored
        },
        [],
        { onSave: (result) => saved.push(result), onDelete: () => undefined }
    )
    modal.onOpen()

    const checkbox = root.find((node) => node.id === 'overlay-reverse-y-axis')!
    return {
        checkbox,
        isShown: (): boolean =>
            !root.find((node) => node.children.some((row) => row.children.includes(checkbox)))!
                .hidden,
        setChecked: (checked: boolean): void => {
            checkbox.checked = checked
            checkbox.listeners.get('change')?.()
        },
        pickType: (label: string): void => {
            root
                .find((node) => node.children.some(({ text }) => text === label))!
                .listeners.get('click')?.()
        },
        save: (): OverlayEditResult => {
            root.find((node) => node.text === 'Save changes')!.listeners.get('click')?.()
            return saved.at(-1)!
        }
    }
}

describe('the reverse y-axis option of the modal', () => {
    test('shows for a range chart only, and follows every change of the type', () => {
        expect(openModal({ visualizationType: VisualizationType.LineChart }).isShown()).toBe(false)

        const modal = openModal({})
        expect(modal.isShown()).toBe(true)
        modal.pickType('Line chart')
        expect(modal.isShown()).toBe(false)
        modal.pickType('Range chart')
        expect(modal.isShown()).toBe(true)
        modal.pickType('Bar chart')
        expect(modal.isShown()).toBe(false)
    })

    test('a save keeps the stored value, or writes the new one', () => {
        expect(openModal({}).save().reverseYAxis).toBeUndefined()

        const modal = openModal({ reverseYAxis: true })
        expect(modal.checkbox.checked).toBe(true)
        expect(modal.save().reverseYAxis).toBe(true)
        modal.setChecked(false)
        expect(modal.save().reverseYAxis).toBeUndefined()
        modal.setChecked(true)
        expect(modal.save().reverseYAxis).toBe(true)
    })

    test('a save as another chart type clears it', () => {
        const modal = openModal({ reverseYAxis: true })
        modal.pickType('Line chart')
        expect(modal.save().reverseYAxis).toBeUndefined()
        // Back on the range chart before the modal closes: still checked
        modal.pickType('Range chart')
        expect(modal.save().reverseYAxis).toBe(true)
    })
})

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { Setting, type App } from 'obsidian'
import { PropertyDefinitionSection } from './property-definition-section'
import { LifeTrackerPlugin } from '../plugin'
import { createDefaultPropertyDefinition, type SettingsChangeInfo } from '../types'
import { anyElement, installDomStandIns } from '../../test-stand-ins'

/** What the user can do on the drawn rows, by placeholder or tooltip */
const handlers = new Map<string, (value?: string) => Promise<void>>()

/** A control that remembers its handler under its label and ignores the rest */
function control(labelMethod: string, handlerMethod: string): object {
    let label = ''
    const self: object = new Proxy(
        {},
        {
            get: (_target, key) => {
                if (key === 'inputEl') return anyElement()
                return (argument: unknown): object => {
                    if (key === labelMethod) label = argument as string
                    if (key === handlerMethod) handlers.set(label, argument as () => Promise<void>)
                    return self
                }
            }
        }
    )
    return self
}

/** The `obsidian` mock has an empty `Setting`: rows that hand out controls */
const rowMembers: Record<string, unknown> = {
    settingEl: anyElement(),
    nameEl: anyElement(),
    addText(build: (text: object) => void): unknown {
        build(control('setPlaceholder', 'onChange'))
        return this
    },
    addExtraButton(build: (button: object) => void): unknown {
        build(control('setTooltip', 'onClick'))
        return this
    }
}
for (const name of ['setName', 'setDesc', 'addButton', 'addDropdown', 'addToggle', 'addTextArea']) {
    rowMembers[name] = function (this: unknown): unknown {
        return this
    }
}

describe('edits of a property definition say so to the views (issue #193)', () => {
    let restoreDom = (): void => undefined
    beforeAll(() => {
        restoreDom = installDomStandIns()
        Object.assign(Setting.prototype, rowMembers)
    })
    afterAll(() => {
        restoreDom()
        for (const name of Object.keys(rowMembers)) Reflect.deleteProperty(Setting.prototype, name)
    })

    let plugin: LifeTrackerPlugin
    let changes: SettingsChangeInfo[]
    beforeEach(async () => {
        handlers.clear()
        changes = []
        plugin = new LifeTrackerPlugin({} as never, {} as never)
        plugin.loadData = () =>
            Promise.resolve({
                propertyDefinitions: [
                    {
                        ...createDefaultPropertyDefinition('rating-id', 0),
                        name: 'rating',
                        type: 'text',
                        valueMapping: { bad: 1 }
                    }
                ]
            })
        plugin.saveData = () => Promise.resolve()
        await plugin.loadSettings()
        plugin.onSettingsChange((_settings, info) => changes.push(info))
        new PropertyDefinitionSection(plugin, {} as App, () => undefined, new Set()).render(
            anyElement()
        )
    })

    // Cards take their mapping, emojis and polarity from the definition with
    // the name of their property, and keep them until they are built again

    test('naming a definition', async () => {
        await handlers.get('Property name (frontmatter key)')!('mood')

        expect(plugin.settings.propertyDefinitions.map((d) => d.name)).toEqual(['mood'])
        expect(changes).toEqual([{ type: 'property-definitions-changed' }])
    })

    test('deleting a definition', async () => {
        await handlers.get('Delete property definition')!()

        expect(plugin.settings.propertyDefinitions).toEqual([])
        expect(changes).toEqual([{ type: 'property-definitions-changed' }])
    })

    test('changing the text, then the number, of a value mapping, then removing it', async () => {
        const mapping = (): unknown => plugin.settings.propertyDefinitions[0]!.valueMapping

        await handlers.get('Text value (e.g., ⭐⭐⭐)')!('awful')
        expect(mapping()).toEqual({ awful: 1 })
        await handlers.get('Number')!('2')
        expect(mapping()).toEqual({ awful: 2 })
        await handlers.get('Remove mapping')!()
        expect(mapping()).toBeNull()

        const change: SettingsChangeInfo = { type: 'property-definitions-changed' }
        expect(changes).toEqual([change, change, change])
    })
})

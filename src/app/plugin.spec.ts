import { describe, expect, test } from 'bun:test'
import { LifeTrackerPlugin } from './plugin'
import { createDefaultPropertyDefinition } from './types'
import { rememberUnreadNotes, shouldAnnounceRecord } from './services/record.utils'
import type { PluginSettings, SettingsChangeInfo } from './types'
import type { LifeTrackerPluginSettingTab } from './settings/settings-tab'

const definition = (name: string) => ({ ...createDefaultPropertyDefinition(`id-${name}`, 0), name })

/** A plugin whose `data.json` is `disk.data`: loads read it, saves replace it */
async function createPlugin(initial: unknown) {
    const disk = { data: initial }
    const plugin = new LifeTrackerPlugin({} as never, {} as never)
    plugin.loadData = () => Promise.resolve(structuredClone(disk.data))
    plugin.saveData = (data: unknown) => {
        disk.data = structuredClone(data)
        return Promise.resolve()
    }
    await plugin.loadSettings()
    return { plugin, disk }
}

describe('onExternalSettingsChange', () => {
    test('a later save keeps the external change instead of overwriting it', async () => {
        const { plugin, disk } = await createPlugin({ propertyDefinitions: [definition('mood')] })

        disk.data = { propertyDefinitions: [definition('mood'), definition('sleep')] }
        await plugin.onExternalSettingsChange()
        await plugin.updateSettings((draft) => {
            draft.showConfettiOnCapture = false
        })

        const saved = disk.data as PluginSettings
        expect(saved.propertyDefinitions.map((d) => d.name)).toEqual(['mood', 'sleep'])
        expect(saved.showConfettiOnCapture).toBe(false)
    })

    test('tells listeners that any setting can differ', async () => {
        const { plugin } = await createPlugin({ propertyDefinitions: [definition('mood')] })
        const changes: SettingsChangeInfo[] = []
        plugin.onSettingsChange((_settings, info) => changes.push(info))

        await plugin.onExternalSettingsChange()

        expect(changes).toEqual([{ type: 'settings-reloaded' }])
    })

    test('refreshes an open settings tab with the reloaded values', async () => {
        const { plugin, disk } = await createPlugin({ propertyDefinitions: [definition('mood')] })
        const seen: string[][] = []
        plugin.settingTab = {
            refreshFromSettings: () =>
                seen.push(plugin.settings.propertyDefinitions.map((d) => d.name))
        } as unknown as LifeTrackerPluginSettingTab

        disk.data = { propertyDefinitions: [definition('mood'), definition('sleep')] }
        await plugin.onExternalSettingsChange()

        expect(seen).toEqual([['mood', 'sleep']])
    })

    test('an unreadable file keeps the current settings', async () => {
        const { plugin } = await createPlugin({ propertyDefinitions: [definition('mood')] })
        const changes: SettingsChangeInfo[] = []
        plugin.onSettingsChange((_settings, info) => changes.push(info))
        plugin.loadData = () => Promise.reject(new SyntaxError('Unexpected end of JSON input'))

        await plugin.onExternalSettingsChange()

        expect(plugin.settings.propertyDefinitions.map((d) => d.name)).toEqual(['mood'])
        expect(changes).toEqual([])
    })

    test('a missing file keeps the current settings, so a later save cannot wipe them', async () => {
        const { plugin, disk } = await createPlugin({ propertyDefinitions: [definition('mood')] })

        disk.data = null
        await plugin.onExternalSettingsChange()
        await plugin.updateSettings((draft) => {
            draft.showConfettiOnCapture = false
        })

        const saved = disk.data as PluginSettings | null
        expect(saved?.propertyDefinitions.map((d) => d.name)).toEqual(['mood'])
    })
})

describe('loading capture targets', () => {
    test('settings written before capture targets load with none, definitions untouched', async () => {
        const stored = { propertyDefinitions: [definition('mood')], dailyNoteTypeId: 'nt-0038' }
        const { plugin } = await createPlugin(stored)

        expect(plugin.settings.captureTargets).toEqual([])
        expect(plugin.settings.propertyDefinitions).toEqual(stored.propertyDefinitions)
        expect(plugin.settings.dailyNoteTypeId).toBe('nt-0038')
    })

    test('targets are read field by field and a malformed captureTargetId is dropped', async () => {
        const { plugin } = await createPlugin({
            propertyDefinitions: [
                { ...definition('push_ups'), captureTargetId: 't1' },
                { ...definition('squats'), captureTargetId: 42 }
            ],
            captureTargets: [{ id: 't1', name: 'Through the day', filters: 'oops' }, 'junk']
        })

        expect(plugin.settings.captureTargets).toHaveLength(1)
        expect(plugin.settings.captureTargets[0]).toMatchObject({
            id: 't1',
            name: 'Through the day',
            filters: [],
            dateProperty: 'date'
        })
        const [pushUps, squats] = plugin.settings.propertyDefinitions
        expect(pushUps?.captureTargetId).toBe('t1')
        expect(squats && 'captureTargetId' in squats).toBe(false)
    })
})

describe('unloaded while loading (review #6)', () => {
    test('nothing is registered when the plugin was unloaded during the settings load', async () => {
        let releaseLoad: (data: unknown) => void = () => undefined
        const app = {
            workspace: {
                onLayoutReady: (): void => undefined,
                detachLeavesOfType: (): void => undefined
            }
        }
        const plugin = new LifeTrackerPlugin(
            app as never,
            {
                id: 'life-tracker',
                name: 'Life Tracker',
                version: '3.3.0'
            } as never
        )
        const registered: string[] = []
        const record = (name: string) => (): unknown => {
            registered.push(name)
            return true
        }
        Object.assign(plugin, {
            registerView: (): void => undefined,
            register: (): void => undefined,
            registerBasesView: record('registerBasesView'),
            addSettingTab: record('addSettingTab'),
            addCommand: record('addCommand'),
            addRibbonIcon: record('addRibbonIcon'),
            registerObsidianProtocolHandler: record('registerObsidianProtocolHandler')
        })
        plugin.loadData = () =>
            new Promise((resolve) => {
                releaseLoad = resolve
            })

        const loading = plugin.onload()
        plugin.onunload()
        releaseLoad({})
        await loading

        expect(registered).toEqual([])
    })
})

describe('malformed property definitions (review #12)', () => {
    test('a null or non-object entry does not stop the settings from loading', async () => {
        const { plugin } = await createPlugin({
            propertyDefinitions: [null, 'junk', { ...definition('mood'), captureTargetId: 7 }]
        })
        expect(plugin.settings.propertyDefinitions).toHaveLength(3)
        const mood = plugin.settings.propertyDefinitions[2]
        expect(mood && 'captureTargetId' in mood).toBe(false)
    })
})

describe('the index at the start', () => {
    test('the notes it lacks are looked up once the vault is loaded', async () => {
        const onReady: (() => void)[] = []
        const files: unknown[] = []
        const note = { path: 'a.md', stat: { mtime: 1 } }
        let cache: object | null = null
        const app = {
            workspace: {
                onLayoutReady: (callback: () => void) => onReady.push(callback),
                detachLeavesOfType: (): void => undefined
            },
            vault: { getMarkdownFiles: () => [...files], getFileByPath: () => note },
            metadataCache: { getFileCache: () => cache },
            // The "What's new" tab has shown this version already
            loadLocalStorage: () => '3.8.0'
        } as never
        const plugin = new LifeTrackerPlugin(app, { version: '3.8.0' } as never)
        const ignore = (): void => undefined
        Object.assign(plugin, {
            registerView: ignore,
            register: ignore,
            registerBasesView: () => true,
            addSettingTab: ignore,
            addCommand: ignore,
            addRibbonIcon: ignore,
            registerObsidianProtocolHandler: ignore
        })
        await plugin.onload()
        files.push(note)
        for (const callback of onReady) callback()

        // Read since, and not changed: its value is not a new record
        cache = {}
        const record = { value: 1, date: null, filePath: 'a.md' }
        expect(shouldAnnounceRecord(app, 'note.at_start', record)).toBe(false)
        files.length = 0
        rememberUnreadNotes(app)
    })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { QueryController } from 'obsidian'
import { GridView } from './grid-view'
import { LifeTrackerPlugin } from '../../plugin'
import type { SettingsChangeInfo } from '../../types'
import { anyElement, installDomStandIns } from '../../../test-stand-ins'

/** The real view, counting its refreshes instead of drawing them */
class OpenGrid extends GridView {
    refreshes = 0
    override registerDomEvent(): void {}
    override onDataUpdated(): void {
        this.refreshes += 1
    }
}

describe('grid view: settings changes', () => {
    let restoreDom = (): void => undefined
    beforeAll(() => {
        restoreDom = installDomStandIns()
    })
    afterAll(() => {
        restoreDom()
    })

    async function openGrid() {
        const disk = { highContrast: false }
        const plugin = new LifeTrackerPlugin({} as never, {} as never)
        plugin.loadData = () => Promise.resolve(structuredClone(disk))
        plugin.saveData = () => Promise.resolve()
        await plugin.loadSettings()
        const classes = new Map<string, boolean>()
        const container = anyElement({
            classList: { toggle: (name: string, on: boolean) => classes.set(name, on) }
        })
        const grid = new OpenGrid(
            {} as QueryController,
            anyElement({ createDiv: () => container }),
            plugin
        )
        return { plugin, disk, grid, classes }
    }

    test('an outside change of data.json refreshes the grid and its high contrast', async () => {
        const { plugin, disk, grid, classes } = await openGrid()

        disk.highContrast = true
        await plugin.onExternalSettingsChange()
        expect(grid.refreshes).toBe(1)
        expect(classes.get('lt-high-contrast')).toBe(true)

        // Module state, read by every color lookup: back to the default
        disk.highContrast = false
        await plugin.onExternalSettingsChange()
        expect(classes.get('lt-high-contrast')).toBe(false)
    })

    test('a change of the definitions refreshes the grid, a preset does not', async () => {
        const { plugin, grid } = await openGrid()
        const change = (info?: SettingsChangeInfo): Promise<void> =>
            plugin.updateSettings(() => undefined, info)

        await change({ type: 'property-definitions-changed' })
        await change()
        // The days of "this week"
        await change({ type: 'week-start-changed' })
        expect(grid.refreshes).toBe(3)

        await change({ type: 'preset-updated', presetId: 'p' })
        expect(grid.refreshes).toBe(3)
    })
})

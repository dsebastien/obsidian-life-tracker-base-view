// Builds a throwaway test vault for issue #205: one entry every 30 days over
// five years, six numeric properties, two bases with six daily heatmaps each
// (all time, last 90 days), empty values hidden. Never point it at a real
// vault: it refuses a folder that already has content.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2]
if (!root) throw new Error('usage: make-vault.ts <new empty folder>')
if (existsSync(root) && readdirSync(root).length > 0) {
    throw new Error(`${root} is not empty: use a new folder for the test vault`)
}

const props = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']
mkdirSync(join(root, 'entries'), { recursive: true })
mkdirSync(join(root, '.obsidian', 'plugins', 'life-tracker'), { recursive: true })

const end = new Date(Date.UTC(2026, 11, 1))
let count = 0
for (let i = 0; i < 61; i++) {
    const d = new Date(end.getTime() - i * 30 * 86400000)
    const iso = d.toISOString().slice(0, 10)
    const fm = props.map((p, n) => `${p}: ${((i * (n + 3)) % 10) + 1}`).join('\n')
    writeFileSync(join(root, 'entries', `${iso}.md`), `---\ndate: ${iso}\n${fm}\n---\n`)
    count++
}

const view = (name: string, timeFrame: string): string =>
    [
        '  - type: life-tracker',
        `    name: ${name}`,
        '    order:',
        ...props.map((p) => `      - ${p}`),
        '    showEmptyValues: false',
        `    timeFrame: ${timeFrame}`,
        '    columnConfigs:',
        ...props.flatMap((p, n) => [
            `      note.${p}:`,
            `        - id: 00000000-0000-4000-8000-00000000000${n}`,
            `          propertyId: note.${p}`,
            '          visualizationType: heatmap',
            `          displayName: ${p.toUpperCase()}`,
            '          configuredAt: 1781085993366'
        ])
    ].join('\n')

const hdr = ['filters:', '  and:', '    - file.inFolder("entries")', 'views:', ''].join('\n')
writeFileSync(join(root, 'LT-all.base'), hdr + view('All', 'all-time') + '\n')
writeFileSync(join(root, 'LT-90.base'), hdr + view('Last90', 'last-90-days') + '\n')
writeFileSync(join(root, '.obsidian', 'community-plugins.json'), '["life-tracker"]')
console.log(`wrote ${count} entries to ${root}`)

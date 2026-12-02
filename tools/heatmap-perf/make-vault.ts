// Builds a throwaway test vault for issue #205: one entry every 30 days over
// five years, six numeric properties, two bases with six daily heatmaps each
// (all time, last 90 days), empty values hidden. Never point it at a real
// vault: it refuses a folder that already has content. Bun APIs only
// (Bun.write creates the folders): the file follows the plugin's lint rules.

/** Whether a folder is missing or empty */
function isEmptyFolder(path: string): boolean {
    try {
        const entries = new Bun.Glob('*').scanSync({ cwd: path, onlyFiles: false, dot: true })
        return entries.next().done === true
    } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') return true
        throw error
    }
}

const root = process.argv[2]
if (!root) throw new Error('usage: make-vault.ts <new empty folder>')
if (!isEmptyFolder(root)) {
    throw new Error(`${root} is not empty: use a new folder for the test vault`)
}

const props = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']

const end = new Date(Date.UTC(2026, 11, 1))
let count = 0
for (let i = 0; i < 61; i++) {
    const d = new Date(end.getTime() - i * 30 * 86400000)
    const iso = d.toISOString().slice(0, 10)
    const fm = props.map((p, n) => `${p}: ${((i * (n + 3)) % 10) + 1}`).join('\n')
    await Bun.write(`${root}/entries/${iso}.md`, `---\ndate: ${iso}\n${fm}\n---\n`)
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
await Bun.write(`${root}/LT-all.base`, hdr + view('All', 'all-time') + '\n')
await Bun.write(`${root}/LT-90.base`, hdr + view('Last90', 'last-90-days') + '\n')
process.stdout.write(`wrote ${count} entries to ${root}\n`)

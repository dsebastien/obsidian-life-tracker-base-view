// Runs inside Obsidian, as the body of an async function (see run.sh): the
// last line is the result. __VAULT__, __FILE__ and __RUNS__ are filled in by
// run.sh.
if (app.vault.getName() !== '__VAULT__') throw new Error('wrong vault: ' + app.vault.getName())
const FILE = '__FILE__'
const RUNS = __RUNS__
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(performance.now())))

// A hidden window gets no animation frames and the plugin never finishes
// rendering: show it (without focus) first
if (document.visibilityState !== 'visible') {
    const win = require('electron').remote.getCurrentWindow()
    win.restore()
    win.showInactive()
    await sleep(1500)
}

async function once() {
    // Start from an empty tab so each run is a cold open of the base
    app.workspace.detachLeavesOfType('bases')
    await sleep(400)
    const leaf = app.workspace.getLeaf(true)
    const file = app.vault.getAbstractFileByPath(FILE)
    const marks = []
    const longTasks = []
    const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries())
            longTasks.push([Math.round(e.startTime), Math.round(e.duration)])
    })
    po.observe({ entryTypes: ['longtask'] })
    const t0 = performance.now()
    let grids = 0
    let firstSkeleton = null
    const done = new Promise((resolve) => {
        const mo = new MutationObserver(() => {
            const now = performance.now()
            if (
                firstSkeleton === null &&
                document.querySelector('.lt-card-skeleton, [class*="skeleton"]')
            ) {
                firstSkeleton = now - t0
            }
            const n = document.querySelectorAll('.lt-heatmap-grid').length
            if (n !== grids) {
                grids = n
                marks.push([n, Math.round(now - t0)])
                if (n >= 6) {
                    mo.disconnect()
                    resolve(now)
                }
            }
        })
        mo.observe(document.body, { childList: true, subtree: true })
        setTimeout(() => {
            mo.disconnect()
            resolve(performance.now())
        }, 8000)
    })
    await leaf.openFile(file)
    const tOpen = performance.now() - t0
    const tGrids = (await done) - t0
    // Two frames after the last grid: style, layout and paint are done
    const f1 = (await nextFrame()) - t0
    const f2 = (await nextFrame()) - t0
    await sleep(300)
    po.disconnect()
    return {
        openFileResolved: Math.round(tOpen),
        firstSkeleton: firstSkeleton === null ? null : Math.round(firstSkeleton),
        gridMarks: marks,
        sixGrids: Math.round(tGrids),
        frameAfter: Math.round(f1),
        secondFrameAfter: Math.round(f2),
        longTasks: longTasks.map(([s, d]) => [Math.round(s - t0), d]),
        placeholders: document.querySelectorAll('.lt-heatmap-placeholder').length,
        cells: document.querySelectorAll('.lt-heatmap-cell').length,
        weeks: document.querySelectorAll('.lt-heatmap-week').length,
        monthSlots: document.querySelectorAll('.lt-heatmap-month-slot').length,
        allEls: document.querySelectorAll('.lt-heatmap *').length
    }
}

const out = []
for (let i = 0; i < RUNS; i++) out.push(await once())
JSON.stringify(out)

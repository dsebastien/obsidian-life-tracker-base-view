# Heatmap performance harness

Measures how long a base with six daily heatmaps takes to open in Obsidian,
and how many elements the heatmaps create (issue #205). It runs inside a real
Obsidian window, through the Obsidian CLI.

Use a throwaway vault only, never a real one: the scripts open and close tabs,
reload the plugin and read the DOM of the vault's window.

## What it measures

`measure.js` opens a base cold (all base tabs closed first) a number of times
and reports per run:

- `sixGrids`: ms from the open to the sixth `.lt-heatmap-grid` in the DOM
- `frameAfter`, `secondFrameAfter`: ms to the next two frames (style, layout
  and paint of the grids done)
- `longTasks`: `[start ms, duration ms]` of every task over 50 ms
- element counts: `cells`, `placeholders`, `allEls` (everything under
  `.lt-heatmap`), and the removed `weeks` / `monthSlots` wrappers (0 now)

## Run it

Needs the Obsidian CLI (`obsidian` on the PATH, with `eval` available) and
Bun.

1. Build the test vault in a new, empty folder (the folder name is the vault
   name; the scripts expect `lt205` unless `HEATMAP_PERF_VAULT` says
   otherwise):

    ```bash
    bun tools/heatmap-perf/make-vault.ts /path/to/lt205
    ```

2. Copy a build of the plugin (`main.js`, `manifest.json`, `styles.css`) to
   `/path/to/lt205/.obsidian/plugins/life-tracker/`, open the folder as a
   vault in Obsidian and trust its plugins.
3. Measure (base file, number of runs):

    ```bash
    bash tools/heatmap-perf/run.sh measure.js LT-all.base 4
    bash tools/heatmap-perf/run.sh measure.js LT-90.base 4
    ```

4. Optional: `bash tools/heatmap-perf/profile.sh LT-all.base out.cpuprofile`
   records a CPU profile of one open, to load in the DevTools Performance
   panel.

Every CLI call names the vault before the command
(`obsidian vault="lt205" eval ...`): after the command the CLI ignores it and
runs in the active window, which can be a real vault. Each eval also checks
the vault name first. Keep the test window visible: a hidden window gets no
animation frames and the heatmaps never finish rendering (`measure.js` shows
it if needed).

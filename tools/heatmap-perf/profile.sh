#!/usr/bin/env bash
# usage: profile.sh <base file> <output file>
# Records a CPU profile (Chrome DevTools format) of one cold open of a base in
# the test vault. Load the output in the Performance panel of DevTools.
set -euo pipefail
S="$(cd "$(dirname "$0")" && pwd)"
VAULT="${HEATMAP_PERF_VAULT:-lt205}"
OUT="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
cd /tmp
ob() { obsidian vault="$VAULT" "$@" </dev/null; }
ob dev:debug on | tail -1
ob dev:cdp method=Profiler.enable | tail -1
ob dev:cdp method=Profiler.setSamplingInterval params='{"interval":100}' | tail -1
ob dev:cdp method=Profiler.start | tail -1
bash "$S/run.sh" measure.js "$1" 1
ob dev:cdp method=Profiler.stop >"$OUT"
ob dev:debug off | tail -1
wc -c "$OUT"

#!/usr/bin/env bash
# usage: run.sh <script.js> <base file> <runs>
# Runs a measurement script in the test vault and prints its JSON result.
# The vault name defaults to lt205; set HEATMAP_PERF_VAULT to change it.
#
# The script is written to a file and read inside the page: the CLI drops a
# long code= argument without an error, and an eval that awaits returns
# nothing. So a short eval starts the script, which stores its result in a
# window variable, and a second eval polls it.
set -euo pipefail
S="$(cd "$(dirname "$0")" && pwd)"
VAULT="${HEATMAP_PERF_VAULT:-lt205}"
BODY="$(mktemp "${TMPDIR:-/tmp}/heatmap-perf-XXXXXX.js")"
trap 'rm -f "$BODY"' EXIT
# Obsidian reads the file: give it a native path on Windows
BODY_PATH="$BODY"
if command -v cygpath >/dev/null 2>&1; then BODY_PATH="$(cygpath -m "$BODY")"; fi

# Last line of the script is the result expression: store it
sed -e "s|__VAULT__|$VAULT|g" -e "s|__FILE__|$2|g" -e "s|__RUNS__|$3|g" "$S/$1" |
    sed '$s|^\(.*\)$|window.__heatmapPerf = \1|' >"$BODY"

# Every call names the vault BEFORE the command (after it, the CLI ignores it
# and runs in whatever window is active) and checks the vault name again
GUARD="if(app.vault.getName()!=='$VAULT')throw new Error('wrong vault');"
code="${GUARD}window.__heatmapPerf=null;const src=require('fs').readFileSync('$BODY_PATH','utf8');const AF=Object.getPrototypeOf(async function(){}).constructor;new AF(src)().catch(e=>{window.__heatmapPerf='ERR '+e.message});'started'"
cd /tmp
obsidian vault="$VAULT" eval code="$code" </dev/null | tail -1
for _ in $(seq 1 90); do
    r=$(obsidian vault="$VAULT" eval code="${GUARD}window.__heatmapPerf" </dev/null | tail -1)
    # Exactly the "no result yet" output: a result can contain null values
    case "$r" in
    "=> null") sleep 2 ;;
    *)
        echo "$r"
        exit 0
        ;;
    esac
done
echo "timeout"
exit 1

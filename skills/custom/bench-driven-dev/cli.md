# Whole programs and CLIs: hyperfine

For a code path best measured end to end: a command, a build step, a request replayed against a local server.

## Run one benchmark

```sh
hyperfine --warmup 3 --min-runs 20 --export-json new.json '<command>'
```

Inputs are fixed files checked into the repo or generated identically each run. Use `--prepare` to reset state (clear an output directory, restore a fixture) between runs, so each run does the same work.

## A/B and the verdict

Give hyperfine both builds in one invocation so it runs them under the same conditions:

```sh
hyperfine --warmup 3 --min-runs 20 --export-json ab.json \
  -n base '<baseline worktree>/bin/tool <args>' \
  -n head '<working tree>/bin/tool <args>'
```

hyperfine reports mean ± σ and the relative speed. For the verdict, run its `scripts/welch_ttest.py ab.json` (from the hyperfine repository): red when the slowdown exceeds the threshold and p is below 0.05. Without the script: red only when the gap exceeds the threshold and both σ combined.

## Allocations

hyperfine measures time only. For `gate: time+allocs`, record peak RSS separately (`/usr/bin/time -v` on Linux, `Measure-Command` plus `Get-Process` peak working set on Windows) and say it is a separate number.

## Anti-optimisation

Not a concern end to end; the concern is caching. Decide whether the path is measured warm or cold, and make every run match: `--prepare` that drops the cache for cold, `--warmup` for warm.

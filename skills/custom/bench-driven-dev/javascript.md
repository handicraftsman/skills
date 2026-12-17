# JavaScript, TypeScript: vitest bench, tinybench, mitata

Use what the project has: **vitest bench** if it runs vitest, otherwise **tinybench** or **mitata**.

## Run one benchmark

```sh
npx vitest bench --run -t 'bench name' path/to/file.bench.ts --outputJson new.json
```

tinybench and mitata run as plain scripts (`node bench/name.mjs`); filter to the one benchmark in the script or by argument. Pin the same Node version on both sides.

## A/B and the verdict

Run baseline and candidate alternately, five or more times each. vitest can compare against a saved run with `--compare old.json`. Each result carries a relative margin of error (`rme`, ± %). These harnesses ship no significance test: red when the slowdown exceeds the threshold **and** exceeds the two sides' `rme` combined. Anything inside the margins is noise.

## Allocations

None of the three count allocations. For `gate: time+allocs`, compare `process.memoryUsage().heapUsed` around a fixed number of iterations after `global.gc()` (run Node with `--expose-gc`), and say it is a separate number.

## Anti-optimisation

Store each result in a variable read after the loop (or return it from the task), and derive inputs from data the JIT cannot constant-fold. Setup goes in the harness's `beforeAll`/`setup` hook, not the task.

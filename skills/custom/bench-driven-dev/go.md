# Go: testing.B and benchstat

## Run one benchmark

```sh
go test -run '^$' -bench '^BenchmarkName$' -benchtime 1s -benchmem ./path/to/pkg
```

`-run '^$'` skips the tests. Install benchstat with `go install golang.org/x/perf/cmd/benchstat@latest`.

## A/B, interleaved

Build each side's test binary once, then alternate them:

```sh
go test -c -o /tmp/old.test ./path/to/pkg   # in the baseline worktree
go test -c -o /tmp/new.test ./path/to/pkg   # in the working tree
for i in $(seq 10); do
  (cd <pkg dir in baseline> && /tmp/old.test -test.run '^$' -test.bench '^BenchmarkName$' -test.benchmem) >> old.txt
  (cd <pkg dir in working tree> && /tmp/new.test -test.run '^$' -test.bench '^BenchmarkName$' -test.benchmem) >> new.txt
done
benchstat old.txt new.txt
```

Run each binary from its own package directory, since tests read fixtures relative to it.

## The verdict

benchstat prints each delta with a p-value. `~` means no significant difference: green. A `+` time delta with p below 0.05 and above the threshold is red.

## Allocations

`-benchmem` (or `b.ReportAllocs()`) adds `B/op` and `allocs/op`; benchstat compares those too, for `gate: time+allocs`.

## Anti-optimisation

On Go 1.24+, write the loop as `for b.Loop() { ... }`: it keeps the body's results alive and excludes setup before the loop. On older Go, assign results to a package-level sink variable and call `b.ResetTimer()` after setup.

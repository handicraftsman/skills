# C and C++: Google Benchmark

## Run one benchmark

```sh
./bench_binary --benchmark_filter='^BM_Name$' --benchmark_min_time=1s \
  --benchmark_repetitions=10 --benchmark_out=new.json --benchmark_out_format=json
```

Build both sides with the same compiler, flags and build type (`Release`, or `RelWithDebInfo` if the project profiles with it).

## A/B and the verdict

Run the baseline binary and the candidate binary alternately (repetitions split across several invocations of each), writing JSON, then:

```sh
python3 <google-benchmark>/tools/compare.py benchmarks old.json new.json
```

`compare.py` prints the relative change per benchmark and, with repetitions, a Mann-Whitney U test p-value. A slowdown with p below 0.05 and above the threshold is red; otherwise green.

## Allocations

Google Benchmark has a memory manager hook (`benchmark::RegisterMemoryManager`) that reports allocations per iteration when the project installs one. Without it, `gate: time+allocs` needs one written first; say so rather than guessing.

## Anti-optimisation

`benchmark::DoNotOptimize(result)` on results and `benchmark::ClobberMemory()` after writes. Keep setup before `for (auto _ : state)`; use `state.PauseTiming()` only for per-iteration setup, as it has its own overhead.

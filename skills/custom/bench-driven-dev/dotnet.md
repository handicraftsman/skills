# C#, F#: BenchmarkDotNet

## Run one benchmark

```sh
dotnet run -c Release --project <bench project> -- --filter '*ClassName.MethodName*' --exporters json
```

BenchmarkDotNet picks warmup and iteration counts itself; leave that on and pass identical arguments to both sides.

## A/B and the verdict

Run the baseline build and the candidate build alternately, keeping each side's JSON report (`BenchmarkDotNet.Artifacts/results/`). Each result has a mean with a 99.9% confidence interval (the `Error` column). Red: the candidate is slower by more than the threshold and the intervals do not overlap. Where the dotnet/performance `ResultsComparer` tool is available, use it on the two result folders with the scope's threshold instead: it runs a statistical test.

## Allocations

`[MemoryDiagnoser]` on the class adds the `Allocated` column (bytes per operation), the number for `gate: time+allocs`.

## Anti-optimisation

Return the result from the `[Benchmark]` method; BenchmarkDotNet consumes it. Inputs come from fields set in `[GlobalSetup]` or `[Params]`, not constants.

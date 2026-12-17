# Java, Kotlin, Scala: JMH

## Run one benchmark

```sh
java -jar target/benchmarks.jar 'ClassName.methodName' -f 3 -wi 5 -w 1s -i 10 -r 1s -rf json -rff new.json
```

Use the project's JMH build (the Maven archetype's `benchmarks.jar`, or Gradle's `jmh` plugin with `includes`). Forks (`-f`) matter: JIT decisions differ between JVM runs, and forks average that out.

## A/B and the verdict

Run the baseline jar and the candidate jar alternately, one fork's worth at a time, appending results. JMH reports each score with a 99.9% confidence interval (`± error`). Red: the candidate is slower by more than the threshold and the two intervals do not overlap. Overlapping intervals are noise.

## Allocations

`-prof gc` adds `gc.alloc.rate.norm` (bytes per operation), the number to gate on for `gate: time+allocs`.

## Anti-optimisation

Return the result from the `@Benchmark` method, or pass it to a `Blackhole` parameter. Read inputs from `@State` fields, never constants, so constant folding cannot remove the work. Setup goes in `@Setup`.

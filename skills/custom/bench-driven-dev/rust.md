# Rust: criterion, divan

Prefer **criterion** for gating: it carries a statistical change test. Use **divan** where the project already does, or for allocation counts.

## Run one benchmark

```sh
cargo bench --bench <target> -- '<filter>' --warm-up-time 3 --measurement-time 10
```

`<filter>` is a regex over benchmark ids. Pass identical arguments to both sides.

## A/B and the verdict

Criterion compares against a named saved baseline on disk, so A and B run back to back rather than interleaved. Alternate them to spread drift:

```sh
# CRITERION_HOME points both worktrees at the same criterion data, while each keeps its own build
# in the baseline worktree
CRITERION_HOME=<shared dir> cargo bench --bench <target> -- '<filter>' --save-baseline base
# in the working tree
CRITERION_HOME=<shared dir> cargo bench --bench <target> -- '<filter>' --baseline base
```

Repeat the pair two or three times; a result that flips between pairs is noise. The verdict is criterion's line per benchmark: `Performance has regressed` (significant, p < 0.05 and above `--noise-threshold`), `improved`, or `No change in performance detected`. Set `--noise-threshold` to the scope's `threshold` as a fraction (`0.05`).

divan has no saved baselines: run both sides, interleaved, five or more times each, and compare medians, calling a gap noise unless it exceeds the spread of the runs.

## Allocations

divan: `#[global_allocator] static ALLOC: divan::AllocProfiler = divan::AllocProfiler::system();` reports allocations per iteration. criterion has none; for `gate: time+allocs`, add a divan bench beside it or count with a counting allocator in the bench.

## Anti-optimisation

`std::hint::black_box` on inputs and outputs. criterion's `iter_batched` keeps per-iteration setup out of the timing.

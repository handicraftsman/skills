---
name: bench-driven-dev
description: Measure every change to benchmarked code against a fresh baseline, and write benchmarks for requested code paths. Use when editing code under a path `docs/agents/bench-driven-dev.md` puts in scope, or when the user asks to benchmark a code path.
---

# Bench-driven development

Every change to benchmarked code runs a loop: bench, change, bench, compare. The bench is expensive, so the loop runs only the benchmarks that cover the paths you changed. The result of each comparison is **green** or **red**, and every iteration lands in the branch's run log, which goes into the PR.

## 1. Resolve the scope

Read `docs/agents/bench-driven-dev.md` at the repo root (or the work repo's root inside a Guild Repo).

- A file is **in scope** when a path under `## Scope` is the file itself or one of its ancestors (`.` is the whole repo), no `## Exempt` pattern matches it, and no scope setting `off: true` covers it.
- A benchmark under `## Benchmarks` **covers** a file when one of its `covers` paths is the file itself or one of its ancestors.
- Each file's **settings** start from the defaults below; each listed ancestor's overrides apply from shallowest to deepest, so the deepest wins. A benchmark covering several changed files takes the strictest settings among them.

| Setting | Default | Meaning |
| --- | --- | --- |
| `threshold` | `5%` | A slowdown above this, which the harness also calls significant, is red. |
| `gate` | `time` | `time` gates on the central time estimate; `time+allocs` also gates on allocations per operation where the harness reports them. |
| `on-red` | `fix-or-ask` | `fix-or-ask`: try to remove the slowdown, then ask. `ask`: stop and ask at once. |
| `off` | `false` | `true` switches the skill off for that path and below. |

No file, and the user asked to benchmark something: the paths they named are in scope with the defaults, and step 1 of **Writing a benchmark** creates the file with just those entries.

**Done when:** you have the list of benchmarks covering the files you will change, each with its settings.

### Changed code no benchmark covers

When an in-scope file you will change has no covering benchmark, how hard you offer one depends on the evidence it matters:

- **On `## Critical paths`:** offer a benchmark before you change anything, so the change gets a baseline. Proceed without one only on the user's word.
- **Hot by evidence:** a profile in the repo or CI output (flamegraph, pprof, perf, a trace) shows it, or the code is per-item, per-request or an inner loop. Offer once, citing the profile file or the call site, and propose adding it to `## Critical paths`.
- **Otherwise:** mention once that it is unbenchmarked, and carry on.

Use profiles that already exist; running a profiler costs as much as the bench, so do it only when asked.

## 2. Read the harness file

Each benchmark entry names its `harness`. Read the matching file before running anything: it holds the command shapes for running one benchmark, interleaving A/B, the significance verdict, the allocation counter and the anti-optimisation helper.

| Harness | File |
| --- | --- |
| criterion, divan (Rust) | [rust.md](rust.md) |
| `testing.B` + benchstat (Go) | [go.md](go.md) |
| Google Benchmark (C, C++) | [c-cpp.md](c-cpp.md) |
| JMH (Java, Kotlin, Scala) | [jvm.md](jvm.md) |
| BenchmarkDotNet (C#, F#) | [dotnet.md](dotnet.md) |
| pyperf, pytest-benchmark (Python) | [python.md](python.md) |
| vitest bench, tinybench, mitata (JavaScript, TypeScript) | [javascript.md](javascript.md) |
| hyperfine (whole programs, CLIs) | [cli.md](cli.md) |

A language with no file: use its ecosystem's established harness, one that reports a dispersion or significance figure, and follow the closest file's shape.

**Done when:** the harness file for every covering benchmark is in context.

## 3. Bench the baseline

The baseline is always re-measured on this machine in this session; numbers from another run or machine never stand in for it.

1. Point the **baseline worktree** at `HEAD`: `$(git rev-parse --git-common-dir)/bench/base`, created with `git worktree add --detach` the first time and moved with `git -C <it> checkout --detach HEAD` after. Build it the same way as the working tree.
2. Run each covering benchmark there once, with the jitter discipline below.
3. Append entry 0 for this change to the run log: the baseline numbers and their noise.

Noise above the threshold means the benchmark cannot gate: stabilise it (see **Writing a benchmark**) or tell the user before changing code.

**Done when:** every covering benchmark has a baseline number and noise figure in the run log.

## 4. Change, bench, compare

Make the change. Then measure baseline against candidate **interleaved** (alternating runs of the two builds, as the harness file shows), same flags, same build profile, and read the harness's verdict per benchmark:

- **Green:** faster, unchanged, or a slowdown the harness calls noise, or one within the threshold.
- **Red:** a slowdown above the threshold that the harness calls significant. With `gate: time+allocs`, an allocation increase above the threshold is red too.

On red, follow `on-red`. With `fix-or-ask`, find and remove the slowdown, re-bench, and when it stays red, stop and ask whether to accept the trade-off. A red is resolved only by a green re-bench or the user's explicit acceptance, recorded with their reason.

Append the iteration to the run log, then loop: each further change to covered code repeats this step.

**Done when:** every covering benchmark is green or carries the user's recorded acceptance, and the log has an entry for every iteration.

## Jitter discipline

Run every bench the same way, so the only thing that differs between A and B is the code:

- Release build, identical flags and toolchain for baseline and candidate.
- Warmup, then a minimum measurement time rather than a fixed iteration count.
- Interleave A and B, and repeat enough times for the harness's verdict (10 or more samples per side when the harness leaves it to you).
- A quiet machine: no build, test run or other bench running alongside. Record in the log what you could not control (laptop on battery, shared CI runner, thermal throttling).
- Never compare against stored numbers.

## The run log

The log lives at `$(git rev-parse --git-common-dir)/bench/<branch>.md` (create parent directories; a branch name with `/` nests). Git never tracks it, every worktree shares it, and it lives as long as the clone. Only ever append; if one already exists for this branch, continue its numbering.

````markdown
## 3. 2026-12-04 14:02: inline the token lookup in `lexer.rs`

Baseline `a1b2c3d` (HEAD) vs working tree. Machine: <host>, <cpu>. Toolchain: <versions>. Flags: `<bench flags>`.

| Benchmark | Baseline | Candidate | Change | Harness verdict | Result |
| --- | --- | --- | --- | --- | --- |
| `parse-small` | 41.2 µs ± 0.3 | 37.9 µs ± 0.4 | -8.0% | p = 0.00 | green |

Conditions: <anything uncontrolled, or "quiet">.
Red resolution: <"fixed in 4", or "accepted by the user: <their reason>", or omit>.
````

## Writing a benchmark

When the user asks for a code path to be benchmarked, or accepts an offer from step 1:

1. **Design it** in the harness's idiom: one code path per benchmark; deterministic inputs (fixed seed, fixture data checked in or generated identically each run) sized like production; setup outside the timed section; every result passed through the harness's anti-optimisation helper.
2. **Register it** in the same change: a `## Benchmarks` entry with an id, `run` (a command that runs only this benchmark), `harness`, and `covers` (the narrowest paths whose code it exercises). Scope must include those paths; add the scope entry if missing.
3. **Check it is tight:** run it twice on unchanged code. Noise under half the threshold is tight. Otherwise stabilise it (bigger input, longer measurement time, less I/O in the timed section) and check again.

**Done when:** the entry is in `docs/agents/bench-driven-dev.md`, its `run` command runs only it, and two runs on unchanged code agree within half the threshold.

## The PR section

When a PR is opened from a branch with a run log:

1. Re-bench every benchmark the log mentions: the branch's merge-base against `HEAD`, interleaved, under the jitter discipline. Step-by-step results never add up to the overall number; only this fresh comparison does.
2. Put this under the PR body's Evidence:

````markdown
### Benchmarks

Merge-base `<sha>` vs `<sha>`, <machine>.

| Benchmark | Merge-base | Head | Change | Harness verdict |
| --- | --- | --- | --- | --- |

Accepted slowdowns: <benchmark: the user's reason>, or none.

<details><summary>Run log (<n> iterations)</summary>

<the whole log>

</details>
````

**Done when:** the PR body carries the fresh headline table and the full log.

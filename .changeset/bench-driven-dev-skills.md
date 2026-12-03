---
"mattpocock-skills": patch
---

New in-progress skills for bench-driven development: `setup-bench-driven-dev` opts a repo, its paths or monorepo components in, with per-path thresholds, gates and critical paths, and `bench-driven-dev` benches each change to covered code against a fresh baseline, logs every iteration in `.git/bench/<branch>.md`, and puts the log in the PR. `pr` adds that log under Evidence, and `diagnosing-bugs` reuses the benchmarks for perf regressions in scope.

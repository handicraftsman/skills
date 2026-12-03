---
name: setup-bench-driven-dev
description: Opt a work repo, or some of its paths or monorepo components, into bench-driven development, with per-path thresholds and gates, or edit an existing opt-in. Use when the user asks to opt code into benchmark gates, or to change which paths are benchmarked and their thresholds.
---

# Setup bench-driven development

Write `docs/agents/bench-driven-dev.md`, which lists the paths whose changes get benched, their settings and their critical paths, and point the repo's agent instructions at it. The `bench-driven-dev` skill runs the loop and writes the benchmarks; this skill only writes the file and one pointer.

The seed template is [bench-driven-dev.md](bench-driven-dev.md); its trailing comment lists every setting key.

## 1. Read what exists

At the work repo root (inside a Guild Repo, the work repo's directory):

- `docs/agents/bench-driven-dev.md` exists: this is an **edit**. Show its current scope, exemptions, settings, benchmarks and critical paths, and ask what to change.
- `docs/agents/monorepo.md` exists: the repo is a **monorepo**. List its components from every tracked `COMPSPEC.md` (`git ls-files '*COMPSPEC.md'`), each with its path and `name`.
- Existing benchmarks: look for the harnesses the `bench-driven-dev` skill lists (`benches/`, `*_test.go` with `func Benchmark`, `*.bench.ts`, JMH or BenchmarkDotNet projects, pyperf or pytest-benchmark use, hyperfine scripts) and note each with the paths it exercises.

**Done when:** you know whether this is a create or an edit, the full component list in a monorepo, and every existing benchmark.

## 2. Choose the scope

- **Monorepo:** show the component list and ask which components opt in, or whether the whole repo does (`.`). A subpath inside a component works too.
- **Otherwise:** ask whether the whole repo opts in, or which subpaths.

Propose exempt paths from what you find (vendored code, dependency directories, generated code) and ask the user to confirm or edit both lists.

**Done when:** the user has confirmed the scope list and the exempt list.

## 3. Ask about settings

Show the defaults (`threshold` 5%, `gate` time, `on-red` fix-or-ask) and ask whether any scope needs different ones; a subpath that should not be benched gets `off: true`. Record only what differs from the defaults.

**Done when:** the user has said which settings each scope gets, or that none differ.

## 4. Ask about critical paths

Ask which paths in scope are critical: changes there get a benchmark offered before anything is edited. Propose candidates from evidence and cite it: profiles in the repo or CI output, per-request handlers, per-item inner loops. Each entry carries a one-line reason.

**Done when:** the user has confirmed the critical path list, or said there are none yet.

## 5. Register existing benchmarks

For each benchmark found in step 1 that exercises a path in scope, propose a `## Benchmarks` entry (`run` that runs only it, `harness`, `covers`) and confirm `covers` with the user. Writing new benchmarks is the `bench-driven-dev` skill's job; offer it for critical paths left uncovered.

**Done when:** every existing in-scope benchmark has a confirmed entry or the user has skipped it.

## 6. Write

Write `docs/agents/bench-driven-dev.md` from the seed template: the scope list with settings nested under their path, the exempt list, benchmarks, critical paths, and the settings comment kept for later editors. On an edit, change only what the user asked to change.

Add the pointer under `## Agent skills`, creating the heading if missing:

```markdown
### Bench-driven development

Changes to code under the paths in `docs/agents/bench-driven-dev.md` are benched before and after: call the Skill tool with "bench-driven-dev" before editing it.
```

Pick the file as `setup-work-repo` does: `CLAUDE.md` when it holds more than a pointer to `AGENTS.md`, else `AGENTS.md`; neither exists, ask which to create. Update an existing `### Bench-driven development` block in place. Edit nothing outside it: other setup skills own the rest of `## Agent skills`, `## Config` and `## Guild`.

**Done when:** `docs/agents/bench-driven-dev.md` matches what the user confirmed and the pointer appears exactly once.

---
name: guided-setup
description: Learn what you want to do in this workspace, then configure it by running the setup and monorepo skills in order, after you confirm the plan. User-invoked.
disable-model-invocation: true
---

# Guided Setup

Configure the current workspace from what the human wants to do, so they never need to know which setup skill does what. This skill decides **which** skills run, in **what order**, on **what scope**. Each skill it runs does its own work and asks its own questions. It writes no file of its own: every skill it runs records its result under `docs/agents/` or in config.

## The skills

One row per skill this skill can run. The row order is the run order: a row may depend on any row above it, never below.

| # | Skill | Goals that select it | Already set up when |
| --- | --- | --- | --- |
| 1 | `setup-guild-repo` | several efforts or teams kept in one monorepo | `guild.md` at a git root at or above the workspace |
| 2 | `setup-home-repo` | one effort spanning several repos, or a team sharing skills and config | `config.md` beside an `AGENTS.md` with a `## Config` section |
| 3 | `setup-work-repo` | issue tracking, triage, specs and tickets | `docs/agents/issue-tracker.md` |
| 4 | `setup-monorepo` | many small programs or libraries in one repo | `docs/agents/monorepo.md` |
| 5 | `mise` | pinned tool versions, a task runner | `mise.toml`, `.mise.toml`, `.config/mise.toml` or `mise/config.toml` |
| 6 | `monorepo-new-component` | components the human names to create now | never: one run per component |
| 7 | `setup-tigerstyle` | safety-critical or bounded code: no recursion, static allocation, dense assertions | `docs/agents/tigerstyle.md` |
| 8 | `setup-memory-safety` | C, C++, Zig, unsafe Rust, FFI, or leak-prone resources | `docs/agents/memory-safety.md` |
| 9 | `setup-proof-driven-dev` | code that must be proven correct | `docs/agents/proof-driven-dev.md` |
| 10 | `setup-bench-driven-dev` | hot paths, guarding against performance regressions | `docs/agents/bench-driven-dev.md` |
| 11 | `setup-ts-deep-modules` | enforced package boundaries in a TypeScript repo | a `.dependency-cruiser.*` file |

Row 6 needs row 4. Rows 7 to 11 take a scope: the whole repo, some paths, or monorepo components (including those row 6 creates).

## 1. Survey

Read-only. Check every row's "Already set up when" column, and note the languages and layout in play: manifests (`package.json`, `Cargo.toml`, `go.mod`, `pyproject.toml`, `CMakeLists.txt`, ...), workspaces, `packages/`, `apps/`, `crates/`, and existing components (`git ls-files '*COMPSPEC.md'`).

Done when every row is marked **present** or **absent** and the languages are named.

## 2. Interview

Call the Skill tool with "grilling". Ask about goals, never skill names: the Goals column is your map from answers to rows. Let the Survey drive each recommendation (C sources make row 8 a likely yes, a TypeScript workspace makes row 11 one; a single repo with no team makes rows 1 and 2 a likely no). For each chosen row 7 to 11, settle its scope. For row 5, settle the tools to pin. For row 6, settle each component's name and job.

A **present** row joins the plan only when a stated goal changes it, and then runs in **edit** mode.

Done when every row has a yes or no, and every yes has its scope, tools or components settled.

## 3. Plan

Show the chosen rows in table order, each with its mode (create or edit) and what was settled for it. Revise and re-show until the human explicitly confirms. Nothing runs before that.

Done when the human confirms the plan.

## 4. Execute

Run the plan rows in order, inline, one at a time. For each row, call the Skill tool with its skill name, then pass what the Interview settled (scope, tools or component) as the starting recommendation, so it confirms rather than re-asks. Let it finish, including its own questions and confirmations, before the next row. Row 6 is one call per component. Between rows, print one progress line: what finished, what runs next, and `n of m`.

When a row stops early or the human abandons it, ask whether to skip it or end the run. Skip any later row that depends on it.

Done when every plan row ran or was skipped. Report each row's outcome, and for each skipped row the skill the human can type later to finish it.

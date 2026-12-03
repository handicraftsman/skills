---
name: setup-monorepo
description: Turn a work repo into a monorepo of small components, each with a COMPSPEC.md, run under a mode's rules (unixish first), or upgrade one already set up. Use when the user asks to turn a repo into a monorepo, or to upgrade one set up with `docs/agents/monorepo.md`.
---

# Setup Monorepo

Turn the current work repo into a **monorepo**: a set of **components**, each a directory holding a `COMPSPEC.md`, governed by one **mode**'s rules. The repo stays a working work repo; this skill only adds files and one pointer line.

Everything a later agent needs gets copied into the repo (rules, tooling, its spec), so the repo maintains its own tooling and a human can read it all without the skills installed.

What this folder holds:

- `modes/<mode>.md`: each mode's rules. Only `unixish` exists.
- `monorepo.md`: the template for `docs/agents/monorepo.md`.
- `tools/monorepo-spec/`: the no-code spec of the tooling (the `COMPSPEC.md` format, every command, conformance fixtures). Read it before step 5.
- `tools/monorepo/`: the default Node implementation.

## Pick the mode

`docs/agents/monorepo.md` exists at the repo root: **upgrade** (skip to the last section). Otherwise **create**.

## Create

### 1. Survey

- The **root** is the work repo's directory (inside a Guild Repo, a subdirectory of the git root).
- Note the ecosystem layout: workspaces, `packages/`, `apps/`, `libs/`, `crates/`, `cmd/`, modules of a modulith, a central build directory.
- Run `node --version`. Ask which language the tooling should be in: Node by default; another (bash, Python, ...) when the repo's people prefer it or Node is absent.
- Check `tools/monorepo/` and `tools/monorepo-spec/` are free; if not, agree another parent directory with the user and use it everywhere below.

**Done when:** root, layout, tooling language and tooling location are settled.

### 2. Write the config

- Copy `modes/unixish.md` to `docs/agents/monorepo-rules.md`.
- Copy `monorepo.md` to `docs/agents/monorepo.md`; set `size-budget` to the mode's default.
- Add the pointer under `## Agent skills` in `AGENTS.md` (or `CLAUDE.md` when the repo keeps its instructions there), creating the heading if missing, and leave every other section alone:

  ```markdown
  ### Monorepo

  Components and their rules: see `docs/agents/monorepo.md`.
  ```

**Done when:** both files exist and the pointer line is in place.

### 3. Vendor the tooling

Copy `tools/monorepo-spec/` and `tools/monorepo/` into the repo. If the location differs from `tools/`, rewrite the paths in `docs/agents/monorepo.md` and both `COMPSPEC.md` files.

Another language: write the implementation from `tools/monorepo-spec/COMPSPEC.md` into `tools/monorepo-<lang>/` with its own `COMPSPEC.md` (`implements: tools/monorepo-spec`), keep the Node one only if the user wants it as reference, and set `tools:` in `docs/agents/monorepo.md` to the new command.

**Done when:** `node tools/monorepo/tests/conformance.mjs "<tools command, absolute>"` exits 0.

### 4. Choose the components

Propose a component list from the layout: one line each with path and a guessed one-sentence Purpose. Components are flat: where a candidate sits inside another, propose moving it to a sibling directory instead. Ask, per component, whether `ai-policy` is `allow` (the default) or `deny`. Wait for the user to confirm the list.

**Done when:** the user has confirmed every component and its `ai-policy`.

### 5. Draft every COMPSPEC.md

For each confirmed component, read its code and write `COMPSPEC.md` in the format of `tools/monorepo-spec/COMPSPEC.md`: front-matter (`implements`, `consumes` from its real imports and inputs), the four sections, and `## Scripts` from what already runs it (package scripts, Makefile targets, a central build via `In:`). A Purpose that will not fit one sentence is a finding for audit: write the honest sentence anyway.

Write every file before step 6: `deny` takes effect at sync and blocks you from editing those directories.

**Done when:** every confirmed component has a `COMPSPEC.md` and every code component names a `test` script.

### 6. Sync and audit

Run `<tools> sync`, then `<tools> audit`, then `<tools> run tools/monorepo test` (or the chosen implementation's path).

Tell the user:

- Claude Code reads `.claude/settings.json` only from the directory it was launched in, so the deny rules hold when launched at the work repo root (or, inside a Guild Repo, the guild root). Agents can still write through shell commands; the deny is a guardrail, not a lock.
- Audit's remaining findings are about the components themselves; `/monorepo-audit` works through them.

**Done when:** audit prints no `supervision` or `ai-policy` findings and the tooling's test passes.

## Upgrade

Compare this folder's `modes/<mode>.md`, `tools/monorepo-spec/` and `tools/monorepo/` against the repo's `docs/agents/monorepo-rules.md` and vendored copies. For each file that differs, show the diff and ask before overwriting: the repo may have amended its copy on purpose. Keep the repo's own path rewrites.

If the repo runs an implementation in another language and the spec changed, update it until conformance passes against it. Then run step 6.

**Done when:** every differing file is either updated or kept by the user's choice, and step 6's criterion holds.

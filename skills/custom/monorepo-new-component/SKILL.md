---
name: monorepo-new-component
description: Add a component to a monorepo set up with docs/agents/monorepo.md, spec first. Use when the user wants a new program, library or module there, or when a requested change would give an existing component a new job.
---

# Monorepo New Component

A new job gets a new component, built afresh, never a new feature on an old one. Reach for this skill whenever a change would grow an existing component past its one-sentence **Purpose**, and tell the user that is why.

Read `docs/agents/monorepo.md` first: it points at the mode's rules, the `COMPSPEC.md` format, the composition map and the `tools` command. If it is missing, tell the user to run `/setup-monorepo` and stop.

### 1. Pin the Purpose

Get the component's Purpose as one sentence. Check `COMPONENTS.md` for a component that already does the job (consume it instead) and for a no-code spec component it should implement.

**Done when:** the Purpose is one sentence the user accepts, and no existing component already does it.

### 2. Write the COMPSPEC.md

Choose a directory that follows the repo's layout and is a sibling of other components, never inside one. Write `COMPSPEC.md` in the documented format: `implements`, `consumes`, `ai-policy: allow`, the four sections, and `## Scripts` with at least `test`.

**Done when:** the spec reads as a complete contract a human could implement without you.

### 3. Build the smallest implementation

Scaffold with the ecosystem's own conventions: minimal code meeting the spec and one test exercising its Interface. Run it as `<tools> run <path> test`.

**Done when:** the test fails on a deliberately broken implementation and passes on the real one.

### 4. Sync and audit

Run `<tools> sync`, then `<tools> audit`. If the user wants the component `ai-policy: deny`, set it now, as the last edit, then sync again.

**Done when:** audit prints no line for the new component.

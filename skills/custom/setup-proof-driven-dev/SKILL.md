---
name: setup-proof-driven-dev
description: Opt a work repo, or some of its paths or monorepo components, into proof-driven development, choosing the proof level and verifier per component, or edit an existing opt-in. Use when the user asks to opt code into formal proofs, or to change which paths are proved and how.
---

# Setup proof-driven development

Write `docs/agents/proof-driven-dev.md`, which lists the paths whose changes must be formally proved, the proof level and verifier for each, their models and the trusted base, and point the repo's agent instructions at it. The `proof-driven-dev` skill runs the loop; this skill only writes the file, one pointer, the toolchain pins, and an optional CI job.

The seed template is [proof-driven-dev.md](proof-driven-dev.md); its trailing comment lists every setting key. The verifiers and what each proves are in the `proof-driven-dev` skill's step 2 table.

## 1. Read what exists

At the work repo root (inside a Guild Repo, the work repo's directory):

- `docs/agents/proof-driven-dev.md` exists: this is an **edit**. Show its current scope, settings, models and trusted base, and ask what to change.
- `docs/agents/monorepo.md` exists: the repo is a **monorepo**. List its components from every tracked `COMPSPEC.md` (`git ls-files '*COMPSPEC.md'`), each with its path, `name` and language.
- Existing proof artifacts: `verus!` blocks, `.dfy` files, ACSL `/*@` comments, `SPARK_Mode` aspects, `lean-toolchain` or a lakefile, `.tla` and `.cfg`, `.thy`, `_CoqProject`, `#[kani::proof]`. Note each with the paths it covers.
- The tool manager: a mise config (`mise.toml`, `.mise.toml`, `.config/mise.toml`, `mise/config.toml`) or none.

**Done when:** you know whether this is a create or an edit, every component and its language in a monorepo, every existing proof artifact, and whether mise is in use.

## 2. Choose the scope

- **Monorepo:** show the component list and ask which components opt in. A subpath inside a component works too.
- **Otherwise:** ask whether the whole repo opts in (`.`), or which subpaths.

Propose exempt paths from what you find (vendored code, dependency directories, generated code) and ask the user to confirm or edit both lists.

**Done when:** the user has confirmed the scope list and the exempt list.

## 3. Propose the proof level per component

For each scoped path, recommend a `proof` list and a `verifier`, citing the evidence:

- **Language:** which verifiers exist for it. A language with none gets `design` only, or leaves scope.
- **Existing artifacts** from step 1: keep the verifier already in use.
- **Criticality:** crypto, consensus, allocators, parsers of untrusted input, money and access control earn `design` or `refinement` beside `code`.

The user confirms or changes each. A verifier with no file in the `proof-driven-dev` skill: investigate it first (the `research` skill) and tell the user what it can and cannot pin.

**Done when:** every scoped path has a confirmed `proof` list and, where `code` is in it, a `verifier`.

## 4. Pin the toolchain and limits

For each verifier chosen:

- **mise in use:** pin it with `mise use` (the `mise` skill), with a generic backend (`cargo:`, `dotnet:`, `github:`) where the registry has no entry.
- **Otherwise:** write the exact install command and version under `## Toolchain`.

Then ask for each scope's `work-limit` (show the verifier's default) and `seed`, and `on-stuck` (`fix-or-ask` by default, or `ask`). Record only what differs from the defaults.

**Done when:** every verifier is pinned and the user has confirmed each scope's limits and `on-stuck`.

## 5. Register existing models

For each design or refinement artifact from step 1 inside scope, propose a `## Models` entry (`kind`, `tool`, `check` that runs only it from a clean state, `covers`) and confirm `covers` with the user.

**Done when:** every existing in-scope model has a confirmed entry or the user has skipped it.

## 6. Approve the legacy base

Opting existing code in means most of it has no spec. Explain the **specify on touch** rule: a function gets its spec when it is next touched, and until then, callees the proofs rely on are trusted as `unspecified (legacy)`. Ask the user to approve that in bulk; on yes, record `legacy-before: <HEAD sha>` under `## Trusted`. Code written after that commit is never legacy.

Existing escape hatches found in scope (the verifier file's grep list) each get a `## Trusted` entry; ask the user for the reason of each, or record `pre-existing, reason unknown`.

**Done when:** `legacy-before` is set and every existing escape hatch in scope has an entry.

## 7. Write

Write `docs/agents/proof-driven-dev.md` from the seed template: scope with settings nested under their path, exempt list, models, trusted base, toolchain when needed, and the settings comment kept for later editors. On an edit, change only what the user asked to change.

Add the pointer under `## Agent skills`, creating the heading if missing:

```markdown
### Proof-driven development

Changes to code under the paths in `docs/agents/proof-driven-dev.md` are specified, implemented and formally proved: call the Skill tool with "proof-driven-dev" before editing or reviewing it.
```

Pick the file as `setup-work-repo` does: `CLAUDE.md` when it holds more than a pointer to `AGENTS.md`, else `AGENTS.md`; neither exists, ask which to create. Update an existing `### Proof-driven development` block in place. Edit nothing outside it.

**Done when:** `docs/agents/proof-driven-dev.md` matches what the user confirmed and the pointer appears exactly once.

## 8. Offer CI

Offer one CI job, in the repo's existing CI system, that runs on PRs: every scope's verifier with its clean-run flags, limits and seed, every model's `check`, and the verifier's audit. Write it only on the user's yes.

**Done when:** the user has accepted (and the job is written) or declined.

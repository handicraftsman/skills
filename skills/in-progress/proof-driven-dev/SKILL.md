---
name: proof-driven-dev
description: Specify, implement and formally prove every change to in-scope code, gated on a clean verifier run with no unapproved escape hatches or spec weakening. Use when editing or reviewing code under a path `docs/agents/proof-driven-dev.md` puts in scope, or when the user asks for code to be formally proved.
---

# Proof-driven development

Every change to in-scope code runs spec first: the spec is approved, then the code is written, then the proof is checked. The **spec** is the trusted artifact: a proof only shows the code matches it, so the user owns it. Each change ends **proved** or **unproved**, with nothing in between.

## 1. Resolve the scope

Read `docs/agents/proof-driven-dev.md` at the repo root (or the work repo's root inside a Guild Repo).

- A file is **in scope** when a path under `## Scope` is the file itself or one of its ancestors (`.` is the whole repo), no `## Exempt` pattern matches it, and no scope setting `off: true` covers it.
- A model under `## Models` **covers** a file when one of its `covers` paths is the file itself or one of its ancestors.
- Each file's **settings** start from the defaults below; each listed ancestor's overrides apply from shallowest to deepest, so the deepest wins.

| Setting | Default | Meaning |
| --- | --- | --- |
| `proof` | `[code]` | Levels this path requires: `code` (contracts on the source, discharged by a deductive verifier), `design` (a model of the protocol or state machine, model-checked), `refinement` (an abstract model in a proof assistant that the code is proved to refine). |
| `verifier` | none | The `code`-level verifier, a name from the table in step 2. Required when `proof` holds `code`. |
| `work-limit` | the verifier's default | The deterministic work cap (rlimit, resource limit, steps, heartbeats) every proof must pass within. |
| `seed` | `0` | The solver seed, where the verifier takes one. |
| `on-stuck` | `fix-or-ask` | `fix-or-ask`: try the standard moves, then ask. `ask`: stop and ask at the first stall. |
| `off` | `false` | `true` switches the skill off for that path and below. |

No file, and the user asked for something to be proved: the paths they named are in scope with the defaults; ask which verifier, and offer `setup-proof-driven-dev` to make it stick.

**Done when:** you know, per file you will change, its levels, verifier, limits, and the models covering it.

## 2. Read the verifier file

Read the file for every verifier and model checker in play before writing a line. It holds the run command, the determinism flags, the escape hatches and their audit, how to trust a callee, witness idioms and the moves for a stalled proof.

| Verifier | Level | File |
| --- | --- | --- |
| Verus (Rust) | `code` | [verus.md](verus.md) |
| Dafny | `code` | [dafny.md](dafny.md) |
| Frama-C WP (C) | `code` | [frama-c.md](frama-c.md) |
| SPARK / GNATprove (Ada) | `code` | [spark.md](spark.md) |
| Lean 4 | `refinement` | [lean.md](lean.md) |
| TLA+ (TLC, Apalache) | `design` | [tla.md](tla.md) |

Flags marked _(unconfirmed)_ in a file: check them against the pinned version's `--help` the first time and fix the file. A verifier with no file: investigate it first (the `research` skill) for the same facts the files hold, then follow the closest file's shape.

**Done when:** every verifier file in play is in context and its flags match the pinned version.

## 3. Specify first

For each behaviour the change adds or alters, draft the spec before the implementation: preconditions, postconditions, invariants, termination measures, and for `design` or `refinement` the model change. Every new public function in scope gets one.

Every new or changed spec carries a **witness**, so it cannot be vacuous:

- **Precondition witness:** one concrete input shown to satisfy it.
- **Postcondition witness:** one concrete wrong output shown to violate it.

Write witnesses as verifier-checked lemmas or assertions where the verifier file shows how, otherwise as unit tests.

Show the user the spec and witnesses, and wait for approval. A spec change that **weakens** an existing spec (a stronger precondition, a weaker postcondition or invariant, a dropped clause, a smaller model bound) also needs their reason, recorded for the PR. When unsure whether a change weakens, treat it as weakening.

A pure refactor keeps every existing spec unchanged and skips approval.

**Done when:** every changed behaviour has an approved spec with both witnesses, and every weakening has the user's reason.

## 4. Implement and prove

Write the code against the approved spec, then run the verifier on every touched module with the scope's `work-limit` and `seed`.

**Specify on touch:** a function you touch gets a spec and a proof. When the proof needs a callee that has no spec and existed before the `legacy-before` commit in `## Trusted`, trust it as the verifier file shows and add a `## Trusted` entry marked `unspecified (legacy)`; that is pre-approved. Any other trust needs the user's approval.

When a proof stalls, follow `on-stuck`. With `fix-or-ask`, work the verifier file's moves: strengthen the loop invariant, add a lemma, split the function, restructure the code to be easier to prove. Restructuring is a legitimate fix. Still stalled: stop and offer the user three ways out, each recorded when taken:

1. They help with the proof.
2. An escape hatch, added to `## Trusted` with their reason.
3. A spec change, approved as in step 3.

Existing tests stay and keep running; proofs add to them. A test now redundant with a proof is noted for the user, never deleted.

**Done when:** the verifier reports every touched module proved within the limits.

## 5. The gate

A change is **proved** only when all of these hold:

- **Clean run:** every touched module, and the `check` of every model covering a touched file, passes from a clean cache (the verifier file's flag), pinned versions, the scope's `work-limit` and `seed`. A verifier with only wall-clock limits: the checked proof uses no timeout-dependent search automation (replace it with the proof it found), and an SMT-backed one passes three clean runs in a row. A proof that passes only sometimes is unproved.
- **No unapproved escape hatches:** run the verifier's own audit first, then grep the diff for its escape-hatch list. Every hit has a `## Trusted` entry.
- **No unapproved weakening:** diff every spec and model against the merge-base; every weakening carries the user's recorded reason.
- **Specs and witnesses:** every new public function has a spec, and every new or changed spec has both witnesses.

Bounded checkers (Kani, a TLC run under small constants) produce witnesses, never proofs, unless the user approves the bounded result as a `## Trusted` entry.

**Done when:** every bullet holds, or the change is reported unproved with the failing bullet named.

## The trusted ledger

`## Trusted` in `docs/agents/proof-driven-dev.md` is the single record of what the proofs assume. One entry per escape hatch, trusted callee, or approved bounded result:

```markdown
- `crates/ledger/src/io.rs` `write_all`: external_body. Wraps the OS write; the kernel is out of scope. Approved 2026-12-04.
- `crates/ledger/src/fmt.rs` `pad`: unspecified (legacy).
```

Remove an entry in the change that specifies and proves what it trusted.

## Reviewing

Reviewing a change in scope is steps 1, 2 and 5 run over the diff, reporting each failure as `file:line: what and why` instead of fixing it: escape hatches with no `## Trusted` entry, weakened specs with no recorded reason, new public functions without specs, specs without witnesses, and anything the verifier does not prove.

## The PR section

When a PR touches in-scope code, rerun step 5 on the branch and put this under the PR body's Evidence:

````markdown
### Proofs

<verifier> <version>, `<exact command>`, work limit <n>, seed <n>, clean cache.

| Module or model | Level | Result |
| --- | --- | --- |
| `crates/ledger/src/lib.rs` | code | proved |

Spec changes: <each changed spec, before and after; weakenings with the user's reason>, or none.

Trusted base: <entries added and removed in `## Trusted` against the merge-base, with reasons>, or unchanged.
````

**Done when:** the PR body carries the table from a fresh clean run, the spec changes and the trusted-base delta.

# TLA+ (design): TLC, Apalache

A TLA+ spec models the protocol or state machine; invariants and temporal properties state what must hold. The `.cfg` constants (node count, message bounds) are part of the spec: shrinking them is weakening.

## Run

TLC, exhaustive over the configured constants:

```sh
java -cp tla2tools.jar tlc2.TLC -workers 1 -cleanup -config <Model>.cfg <Model>.tla
```

Apalache, symbolic, bounded by length:

```sh
apalache-mc check --length=<n> --inv=<Invariant> --config=<Model>.cfg <Model>.tla
```

`-cleanup` (TLC) clears the state directory; Apalache keeps no cache.

## Determinism

An exhaustive TLC run is deterministic in its result; `-workers 1` also fixes exploration order for reproducible traces. Simulation mode (`-simulate`) is a bounded check, never a proof. Apalache: `--length` is the bound, seed via `--tuning-options=smt.randomSeed=<seed>`.

## What counts as proved

A model check proves the property for the configured constants only. The approved `.cfg` (and Apalache `--length`) is the scope of the claim; record it in the PR row. A full unbounded proof needs TLAPS, out of this file's scope.

## Escape hatches and audit

Grep and review: `ASSUME` (an assumption on constants), `CONSTRAINT` and `ACTION_CONSTRAINT` in `.cfg` (they prune states), `-deadlock` on the command line (switches deadlock checking off), `SYMMETRY` sets (sound only when the model really is symmetric), Apalache `--cinit`. Each needs a `## Trusted` entry with why it is sound.

## Linking to code

The model checks the design, not the source. Its `## Models` entry's `covers` names the code that implements it; a change there reruns the check and, when it changes behaviour, updates the model in the same change.

## Witnesses

A model that never does anything satisfies every safety invariant. For each behaviour the invariants are about (a commit, a leader elected, a transfer settled), add a **reachability witness**: a separate `.cfg` listing `~<that state>` as an `INVARIANT`, which TLC must violate with a trace reaching it. A check that passes this `.cfg` means the model is vacuous.

## When a check fails or blows up

- A counterexample trace is a design bug or a missing guard: fix the model, then the code.
- State explosion: lower constants only with the user's approval (it is weakening), or add `SYMMETRY` where sound, or switch to Apalache for a bounded symbolic check.

## Pinning

Pin `tla2tools.jar` by release version and checksum, and Apalache by release tarball; both need Java, which mise manages. Record the jar URLs in `## Toolchain`.

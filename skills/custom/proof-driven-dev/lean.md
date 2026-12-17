# Lean 4 (refinement)

The seL4 shape: an **abstract model** (what the system must do), an **executable model** (how, as a Lean program), and a proof that every behaviour of the executable model is allowed by the abstract one. The models live under the `## Models` entry's path, not in the source.

## The link to the real code

The proof covers the source only through a link, and the link decides what is proved:

- **The code is the Lean executable model** (compiled Lean): no gap.
- **A translator generates Lean from the source** (Aeneas for Rust, for one): the translator is a `## Trusted` entry, and the generated Lean is regenerated, never hand-edited.
- **The executable model is written by hand beside the source:** the correspondence is a `## Trusted` entry, and every source change covered by the model updates the executable model in the same change, with a test or witness showing they agree on concrete inputs.

## Run

```sh
lake clean && lake build
```

`lake clean` forces a clean run; a plain `lake build` reuses `.olean` files.

## Determinism

`maxHeartbeats` caps elaboration work deterministically; set it in the lakefile or per declaration with `set_option maxHeartbeats <n> in`. A per-declaration raise above the scope's `work-limit` needs the user's approval. No seed.

## Escape hatches and audit

Audit: for every top-level refinement theorem, `#print axioms <theorem>` must list only `propext`, `Classical.choice` and `Quot.sound`. Anything else (`sorryAx`, a custom `axiom`, `Lean.ofReduceBool` from `native_decide`) is unproved or a `## Trusted` entry.

Grep: `sorry`, `admit`, `axiom`, `native_decide`, `decide +native`, `@[implemented_by`, `@[extern`, `unsafe`, `debug.skipKernelTC`.

## Witnesses

```lean
example : WithdrawPre ⟨10⟩ 5 := by decide
example : ¬ WithdrawPost ⟨10⟩ 5 ⟨6⟩ := by decide
```

## When a proof stalls

- State the simulation relation between the models explicitly, and prove refinement one operation at a time.
- Strengthen the invariant on the abstract state until each step preserves it.
- `simp?` and `exact?` find steps; replace them with the term they print so the checked proof stays fixed.
- Split large `match` proofs with `cases` and a lemma per case.

## Pinning

`lean-toolchain` pins Lean through elan, and `lake-manifest.json` pins dependencies; commit both. mise has `lean`, but elan with `lean-toolchain` is the ecosystem norm, so prefer it.

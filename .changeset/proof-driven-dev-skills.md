---
"mattpocock-skills": patch
---

New in-progress skills for proof-driven development: `setup-proof-driven-dev` opts a repo, its paths or monorepo components in, choosing per component whether changes need code-level proofs, design-level model checks or refinement proofs, and pins the verifiers. `proof-driven-dev` runs spec first: the user approves each spec and its witnesses, the code is proved, and a change counts as proved only on a clean, deterministic verifier run with no unapproved escape hatches or spec weakening. Verifier files cover Verus, Dafny, Frama-C WP, SPARK, Lean 4 and TLA+. `pr` adds the proof section under Evidence.

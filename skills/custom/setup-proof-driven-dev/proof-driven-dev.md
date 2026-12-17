# Proof-driven development

Changes to code under the paths in `## Scope` are specified, implemented and formally proved: call the Skill tool with "proof-driven-dev" before editing or reviewing it.

A path covers itself and everything below it. Settings apply to the path they sit under and everything below it; the deepest listed path wins. Settings not set keep the skill's defaults.

## Scope

- `.`
  - verifier: verus

## Exempt

- `vendor/`

## Models

<!-- One entry per design or refinement model:

- `consensus`
  - kind: design
  - tool: tla
  - check: `java -cp tla2tools.jar tlc2.TLC -workers 1 -cleanup -config proofs/consensus/Raft.cfg proofs/consensus/Raft.tla`
  - covers: `crates/consensus/src/`
-->

## Trusted

legacy-before: <commit sha at opt-in>

<!-- One entry per escape hatch, trusted callee or approved bounded result:

- `crates/ledger/src/io.rs` `write_all`: external_body. Wraps the OS write; the kernel is out of scope. Approved 2026-12-04.
- `crates/ledger/src/fmt.rs` `pad`: unspecified (legacy).
-->

<!-- ## Toolchain: only when the repo has no mise config. Exact install command per verifier:

- verus: <release URL>, Rust <toolchain>
-->

<!--
Setting keys, set as a nested list under a scope path:

- `crates/consensus`
  - proof: [design, code]
  - verifier: verus
  - work-limit: 20
  - seed: 0
  - on-stuck: ask
- `crates/consensus/bench`
  - off: true
-->

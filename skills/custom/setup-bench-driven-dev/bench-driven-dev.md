# Bench-driven development

Changes to code under the paths in `## Scope` are benched before and after: call the Skill tool with "bench-driven-dev" before editing it.

A path covers itself and everything below it. Settings apply to the path they sit under and everything below it; the deepest listed path wins. Settings not set keep the skill's defaults.

## Scope

- `.`

## Exempt

- `vendor/`

## Benchmarks

<!-- One entry per benchmark, added with the benchmark itself:

- `parse-small`
  - run: `cargo bench --bench parser -- '^parse/small$'`
  - harness: criterion
  - covers: `crates/parser/src/lexer.rs`, `crates/parser/src/parse/`
-->

## Critical paths

<!-- Paths a change must not touch unbenched, each with why:

- `crates/parser/src/lexer.rs`: runs once per input byte
-->

<!--
Setting keys, set as a nested list under a scope path:

- `services/ledger`
  - threshold: 2%
  - gate: time+allocs
  - on-red: ask
- `services/ledger/admin`
  - off: true
-->

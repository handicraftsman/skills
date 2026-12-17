# Memory safety

Code under the paths in `## Scope` follows the memory-safety rules and is validated under its `check` commands: call the Skill tool with "memory-safety" before writing or reviewing it.

A path covers itself and everything below it. Settings apply to the path they sit under and everything below it; the deepest listed path wins. Settings not set keep the skill's defaults.

## Scope

- `.`
  - check:
    - asan+lsan+ubsan: `cmake --preset asan && cmake --build --preset asan && ctest --preset asan`

## Exempt

- `vendor/`

## Suppressions

<!-- One entry per line in any suppression file, with the user's reason:

- lsan, `tools/lsan.supp`, `leak:libfontconfig`: the system library caches fonts for the process lifetime. Approved 2026-12-04.
-->

<!--
Setting keys, set as a nested list under a scope path:

- `native/codec`
  - check:
    - asan+lsan+ubsan: `<command>`
    - tsan: `<command>`
    - valgrind: `<command>`
    - static: `<command>`
  - tools: asan+lsan+ubsan
  - resource-assertions: off
  - on-report: ask
  - off: [mem-wipe-secrets]
-->

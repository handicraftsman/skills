# TigerStyle

Code under the paths in `## Scope` follows TigerStyle: call the Skill tool with "tigerstyle" before writing or reviewing it.

A path covers itself and everything below it. Overrides apply to the path they sit under and everything below it; the deepest listed path wins. Settings not overridden keep the skill's defaults.

## Scope

- `.`

## Exempt

- `vendor/`

<!--
Override keys, set as a nested list under a scope path:

- `services/ledger`
  - function-lines-max: 100
  - line-columns-max: 120
  - assertions-per-function-min: 2
  - assertions: debug
  - dependencies: approve
  - off: [static-allocation, sized-types]
-->

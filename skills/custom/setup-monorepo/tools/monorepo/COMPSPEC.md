---
name: monorepo
implements: tools/monorepo-spec
ai-policy: allow
---

# monorepo

## Purpose

Discover, audit, map, run and AI-policy-sync this repo's components, in Node with no dependencies.

## Interface

The commands of `tools/monorepo-spec`, run as `node tools/monorepo/monorepo.mjs <command>`.

## Behaviour

As `tools/monorepo-spec` specifies. Agent settings have one emitter, for Claude Code.

## Errors

As `tools/monorepo-spec` specifies.

## Scripts

### `test`

Run: `node tests/conformance.mjs`

Runs every `tools/monorepo-spec` fixture against this implementation. To check another implementation, pass its command: `node tests/conformance.mjs "bash /abs/path/monorepo.sh"`.

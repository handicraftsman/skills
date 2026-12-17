# Monorepo

This repo is a monorepo of components: every directory holding a `COMPSPEC.md`. Read [monorepo-rules.md](./monorepo-rules.md) before adding or changing one, and [the COMPSPEC format](../../tools/monorepo-spec/COMPSPEC.md) before writing one. [COMPONENTS.md](../../COMPONENTS.md) maps them all.

To add a component, use the `monorepo-new-component` skill. After editing any `COMPSPEC.md`, run `node tools/monorepo/monorepo.mjs sync`.

## Settings

- mode: unixish
- size-budget: 1500
- tools: `node tools/monorepo/monorepo.mjs`

## Do not write

Agents never write inside these components (`ai-policy: deny`):

<!-- monorepo:deny:start -->
- (none)
<!-- monorepo:deny:end -->

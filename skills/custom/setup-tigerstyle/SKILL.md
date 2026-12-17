---
name: setup-tigerstyle
description: Opt a work repo, or some of its paths or monorepo components, into TigerStyle coding rules, with per-path overrides, or edit an existing opt-in. Use when the user asks to opt code into TigerStyle or Power of Ten, or to change which paths follow it.
---

# Setup TigerStyle

Write `docs/agents/tigerstyle.md`, which lists the paths that follow TigerStyle and their overrides, and point the repo's agent instructions at it. The `tigerstyle` skill holds the rules and reads this file. This skill only writes the file and one pointer.

The seed template is [tigerstyle.md](tigerstyle.md); its trailing comment lists every override key.

## 1. Read what exists

At the work repo root (inside a Guild Repo, the work repo's directory):

- `docs/agents/tigerstyle.md` exists: this is an **edit**. Show its current scope, exemptions and overrides, and ask what to change.
- `docs/agents/monorepo.md` exists: the repo is a **monorepo**. List its components from every tracked `COMPSPEC.md` (`git ls-files '*COMPSPEC.md'`), each with its path and `name`.

**Done when:** you know whether this is a create or an edit, and, in a monorepo, the full component list.

## 2. Choose the scope

- **Monorepo:** show the component list and ask which components opt in, or whether the whole repo does (`.`).
- **Otherwise:** ask whether the whole repo opts in, or which subpaths.

Then propose exempt paths from what you find: vendored code (`vendor/`, `third_party/`), dependency directories, generated code (directories named `generated`, `gen`, files with a "generated" header). Ask the user to confirm or edit the list.

**Done when:** the user has confirmed the scope list and the exempt list.

## 3. Ask about dependencies

TigerStyle forbids new dependencies by default. Ask, for the whole scope list and then for any scope that differs, which policy applies:

- `none` (default): no new libraries; the agent writes the code itself or asks.
- `approve`: the agent proposes each new library and adds it only after a human approves it.
- `allow`: libraries are added the way the project normally does.

On an edit, show the current policy per scope first. Record `dependencies` only where it differs from `none`.

**Done when:** the user has chosen a policy for every scope.

## 4. Ask about other overrides

Ask whether any scope needs any other setting changed from its default, and record only those the user sets. The keys and their defaults are in the `tigerstyle` skill's settings table: `function-lines-max` (70), `line-columns-max` (100), `assertions-per-function-min` (2), `assertions` (`always` or `debug`), and `off` (rule IDs, listed in the `tigerstyle` skill's `RULES.md`). Rules that fit a language poorly are already relaxed for it, so `off` is for project choices, such as a browser frontend that cannot preallocate.

**Done when:** the user has said which overrides each scope gets, or that none do.

## 5. Write

Write `docs/agents/tigerstyle.md` from the seed template: the scope list with overrides nested under their path, the exempt list, and the override comment kept for later editors. Run on an edit, change only what the user asked to change.

Add the pointer under `## Agent skills`, creating the heading if missing:

```markdown
### TigerStyle

Code under the paths in `docs/agents/tigerstyle.md` follows TigerStyle: call the Skill tool with "tigerstyle" before writing or reviewing it.
```

Pick the file as `setup-work-repo` does: `CLAUDE.md` when it holds more than a pointer to `AGENTS.md`, else `AGENTS.md`; neither exists, ask which to create. Update an existing `### TigerStyle` block in place. Edit nothing outside it: other setup skills own the rest of `## Agent skills`, `## Config` and `## Guild`.

**Done when:** `docs/agents/tigerstyle.md` matches what the user confirmed and the pointer appears exactly once.

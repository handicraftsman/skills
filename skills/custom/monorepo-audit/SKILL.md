---
name: monorepo-audit
description: Audit every component of a monorepo against its mode's rules, report the findings, then fix them one at a time with your confirmation. User-invoked.
disable-model-invocation: true
---

# Monorepo Audit

Read `docs/agents/monorepo.md`: it points at the rules (`docs/agents/monorepo-rules.md`), the `COMPSPEC.md` format and the `tools` command. If it is missing, tell the user to run `/setup-monorepo` and stop.

### 1. Run the script

Run `<tools> audit`. Each line is `<component>\t<rule>\t<message>`; nothing means the mechanical checks pass.

**Done when:** you hold its output.

### 2. Apply every rule to every component

The script checks only what a script can. Read each component's `COMPSPEC.md` and code against every rule in `monorepo-rules.md`, citing findings by the rule's leading word. Look hardest at:

- **one-thing**: does the code do exactly its Purpose, and does the Purpose name one job?
- **option-smell**: flags, options and config parameters, especially those `git log` shows were added recently.
- **filter**: is the Interface documented, free of extraneous output, and usable without interaction?
- **spec**: does `COMPSPEC.md` match the code? Is a component without `## Scripts` really code-free?
- **supervision**: does the code use components its `consumes` does not list?

For more than a handful of components, dispatch one subagent per component, each started with a fresh context window, handing it the rules file, the format and the component path, and asking for findings in the script's line format.

**Done when:** every rule has been applied to every component.

### 3. Report

List the script's findings, then the judgment findings, grouped by component, each with its rule and a one-line reason.

**Done when:** the user has the full list.

### 4. Fix, one finding at a time

Offer a fix for each finding and wait for a yes before applying it:

- **Mechanical** (`supervision`, `ai-policy` drift, a missing section or `test` script): apply it, then `<tools> sync`.
- **flat**: a flattening plan: move the inner component to a sibling directory, update every `implements`, `consumes` and import that named it, then sync.
- **Judgment** (`one-thing`, `option-smell`, `small`, ...): a proposal: split the component, remove the option, or build the new job afresh by calling the Skill tool with "monorepo-new-component".

A component with `ai-policy: deny` is the human's to change: describe the fix for them and leave its files alone.

**Done when:** every finding is fixed, declined, or handed to the human, and a final `<tools> audit` shows only the declined and handed-over ones.

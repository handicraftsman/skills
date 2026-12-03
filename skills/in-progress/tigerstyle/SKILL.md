---
name: tigerstyle
description: Write and review code to TigerStyle and NASA's Power of Ten (bounded loops, no recursion, static allocation, dense assertions, short functions). Use when writing, editing or reviewing code under a path `docs/agents/tigerstyle.md` puts in scope, or when the user asks for TigerStyle or Power of Ten code.
---

# TigerStyle

Code to the rules in [RULES.md](RULES.md), merged from [TigerStyle](https://raw.githubusercontent.com/tigerbeetle/tigerbeetle/refs/heads/main/docs/TIGER_STYLE.md) and [NASA's Power of Ten](https://spinroot.com/gerard/pdf/P10.pdf). The rules bind every function you write or edit: a touched function complies as a whole, and untouched functions in the same file are left alone.

## 1. Resolve the scope

Read `docs/agents/tigerstyle.md` at the repo root (or the work repo's root inside a Guild Repo). For each file you will touch:

- The file is **in scope** when a path under `## Scope` is the file itself or one of its ancestors (`.` is the whole repo), and no `## Exempt` pattern matches it.
- Its **settings** start from the defaults below; each listed ancestor's overrides apply in order from shallowest to deepest, so the deepest wins. `off:` lists accumulate.
- Generated and vendored code is exempt even when the file does not say so.

No `docs/agents/tigerstyle.md`, and the user asked for TigerStyle anyway: every file you touch is in scope with the defaults.

| Setting | Default | Meaning |
| --- | --- | --- |
| `function-lines-max` | 70 | Rule `function-lines-max`. |
| `line-columns-max` | 100 | Rule `line-columns-max`. |
| `assertions-per-function-min` | 2 | Rule `assertion-density`. |
| `assertions` | `always` | `always` keeps assertions in every build; `debug` uses the language's debug-only form. |
| `dependencies` | `none` | Rule `few-dependencies`: `none` adds no new dependency, `approve` adds one after the user approves it, `allow` adds them normally. |
| `off` | none | Rule IDs switched off for this scope. |

**Done when:** you know, per file, whether it is in scope and its settings.

## 2. Read the language file

Before writing, read the language file for the code you are about to touch. It holds an example per rule, the two assertion forms, and how each rule bends in that language. Not listed: take the language closest in memory model and say which you used.

| Language | File | Also use for |
| --- | --- | --- |
| C | [c.md](c.md) | Objective-C, embedded C dialects |
| C++ | [cpp.md](cpp.md) | CUDA, D |
| Zig | [zig.md](zig.md) | Odin, Jai |
| Rust | [rust.md](rust.md) | Swift (ownership side) |
| Go | [go.md](go.md) | Other GC'd languages with value types |
| Java | [java.md](java.md) | Kotlin, C#, Scala |
| TypeScript | [typescript.md](typescript.md) | JavaScript, Python, Ruby, Lua |
| Erlang | [erlang.md](erlang.md) | Elixir, Gleam, other BEAM languages |

Test code is in scope; inside test setup, `static-allocation` and `bounded-loops` are relaxed so fixtures can be built freely.

**Done when:** the language file for every language you touch is in context.

## 3. Write

Write the code with the rules and the examples in front of you. Settle the bounds, the allocation plan and the assertions before the body: they shape it.

## 4. Check every touched function

Walk every touched function against every rule not switched off, using the status the language file gives it (**applies**, **relaxed** to the stated form, or **off**). For each violation, fix it, or, when complying would make that code worse, leave a waiver on the line above:

```text
tigerstyle: <rule-id> waived: <why, one sentence>
```

in the language's comment syntax. Then run the project's formatter, linters and compiler at their strictest settings.

**Done when:** every touched function has been checked against every active rule, each violation is fixed or carries a waiver, and the formatter, linters and compiler report nothing.

## Reviewing

Reviewing a change in scope is step 1, step 2 and step 4 run over the diff's touched functions, reporting each violation as `file:line rule-id: what and why` instead of fixing it. A waiver with a real reason is not a finding; a waiver without one is.

---
name: memory-safety
description: Write memory- and resource-safe code where the language or runtime cannot guarantee it (C, C++, Zig, unsafe Rust, FFI, resource handling anywhere), and validate every change with sanitizers, Valgrind, Miri and leak assertions. Use when editing or reviewing code under a path `docs/agents/memory-safety.md` puts in scope, or when the user asks for memory-safe code or a leak check.
---

# Memory safety

Code to the rules in [RULES.md](RULES.md), then prove the change leaks and corrupts nothing by running it under the tools. The rules bind every function you write or edit: a touched function complies as a whole, and untouched functions are left alone. The validation binds the whole change: it is **clean** only when every `check` passes with zero reports.

## 1. Resolve the scope

Read `docs/agents/memory-safety.md` at the repo root (or the work repo's root inside a Guild Repo). For each file you will touch:

- The file is **in scope** when a path under `## Scope` is the file itself or one of its ancestors (`.` is the whole repo), and no `## Exempt` pattern matches it.
- Its **settings** start from the defaults below; each listed ancestor's overrides apply from shallowest to deepest, so the deepest wins. `off:` lists accumulate.
- Generated and vendored code is exempt even when the file does not say so.

What the rules cover in an in-scope file depends on the language:

- **No guarantees** (C, C++, Zig, assembly glue): the whole file, every rule.
- **Safe language with escape hatches** (Rust, Go, C#, Java, Kotlin, Python, JavaScript, Swift): the `mem-*` rules bind only the escape hatches (`unsafe`, FFI, raw pointers, native bindings); the `res-*` rules bind all code.

| Setting | Default | Meaning |
| --- | --- | --- |
| `check` | none | A list of `<tools>: <command>` entries. Each command builds and runs the scope's tests under those tools and exits non-zero on any report. Tools that cannot share a build (ASan, TSan, MSan, Valgrind) get separate entries. |
| `tools` | from the language | Used only when `check` is unset: C, C++, Zig `asan+lsan+ubsan`; Rust unsafe `miri`; FFI the native side's sanitizers; managed code `leak-assertions`. |
| `resource-assertions` | `required` | `required`: resource-owning code you touch has a test with a leak assertion. `off`: no such test is demanded. |
| `on-report` | `fix-or-ask` | `fix-or-ask`: fix the cause, rerun, and ask only when it stays. `ask`: stop and ask at once. |
| `off` | none | Rule IDs switched off for this scope. |

No `docs/agents/memory-safety.md`, and the user asked for memory-safe code or a leak check: every file you touch is in scope with the defaults.

Where `docs/agents/tigerstyle.md` also covers a file, both skills apply; TigerStyle's static allocation and bounds already satisfy several `mem-*` rules, and where the two differ, follow the stricter.

**Done when:** you know, per file, whether it is in scope, which code in it the rules bind, and its settings.

## 2. Read the language and tool files

Before writing, read the language file for the code you will touch and the tool file for every tool in the scope's `check` (or `tools`). The language file gives each rule's idiom and status (**applies**, **relaxed** to the stated form, or **off** because the language enforces it); the tool file gives build flags, run options, platform support and how to read a report.

| Language | File | Also use for |
| --- | --- | --- |
| C | [c.md](c.md) | Objective-C, assembly glue |
| C++ | [cpp.md](cpp.md) | CUDA host code |
| Zig | [zig.md](zig.md) | Odin |
| Rust `unsafe` | [rust-unsafe.md](rust-unsafe.md) | |
| FFI from a managed language: Go cgo and `unsafe`, JNI and FFM, C# P/Invoke and `unsafe`, Python C-API, ctypes and cffi, Node-API, Swift `Unsafe*Pointer` | [ffi.md](ffi.md) | |
| Resources in garbage-collected code: Java, Kotlin, C#, Go, Python, JavaScript, TypeScript, Ruby | [managed-resources.md](managed-resources.md) | Other GC'd languages |

| Tool | File |
| --- | --- |
| ASan, LSan, UBSan, MSan, TSan, HWASan (clang, gcc, MSVC, Zig, Rust nightly, Go) | [sanitizers.md](sanitizers.md) |
| Valgrind: Memcheck, `--track-fds`, Helgrind, DRD, Massif | [valgrind.md](valgrind.md) |
| Miri | [miri.md](miri.md) |
| Leak assertions for fds, handles, threads, tasks, temp files | [leak-assertions.md](leak-assertions.md) |
| Windows (CRT debug heap, Application Verifier, Dr. Memory) and macOS (`leaks`, Guard Malloc) | [platform-tools.md](platform-tools.md) |
| Static analyzers (`static` in `check`) | [static-analysis.md](static-analysis.md) |

**Done when:** the language file for every language you touch and the tool file for every tool you will run are in context.

## 3. Write

Settle ownership before the body: for each allocation and resource, name its owner, its release point, and every borrow and where the borrow ends. Then write the code with the rules and the idioms in front of you.

## 4. Check every touched function

Walk every touched function against every rule not switched off, at the status the language file gives it. For each violation, fix it, or, when complying would make that code worse, leave a waiver on the line above:

```text
memory-safety: <rule-id> waived: <why, one sentence>
```

in the language's comment syntax. Then build with the warnings the language file lists, at zero warnings.

**Done when:** every touched function has been checked against every active rule, each violation is fixed or carries a waiver, and the build is warning-free.

## 5. Validate

The tools see only code that runs, so first make sure a test reaches every touched function, adding one where none does. When `resource-assertions` is `required`, every touched function that acquires a resource has a test asserting the leak counts from [leak-assertions.md](leak-assertions.md) are equal before and after.

Then run every `check` entry of every scope you touched. A scope with no `check`: compose one from the tool files for its `tools`, run it, and offer to record it in `docs/agents/memory-safety.md`; record it only on the user's yes.

The change is **clean** when every run exits zero, prints no report (an error, a leak, a race, an uninitialized read, an fd left open), and adds no suppression missing from `## Suppressions`. A tool that cannot run on this machine (the tool file lists platform support) is not clean: say which check you could not run and why.

On a report, follow `on-report`. With `fix-or-ask`, find the root cause with the report's stacks, fix it, and rerun; a report that survives the fix goes to the user. A report is resolved only by a clean rerun or a suppression the user approves, recorded with their reason (see **Suppressions**).

**Done when:** every touched function is reached by a test, the resource tests exist where required, and every `check` of every touched scope is clean or its report is suppressed with the user's recorded reason.

## Suppressions

`## Suppressions` in `docs/agents/memory-safety.md` is the single record of reports the project accepts. One entry per suppression, naming the tool, the suppression file, the matched frame or pattern, and the user's reason:

```markdown
- lsan, `tools/lsan.supp`, `leak:libfontconfig`: the system library caches fonts for the process lifetime. Approved 2026-12-04.
```

Every line in a suppression file (`lsan.supp`, `tsan.supp`, `ubsan.supp`, Valgrind `.supp`, `#[cfg_attr(miri, ignore)]`) has an entry here. Suppress the narrowest pattern that matches: a frame in third-party code, never a frame in scope. Remove the entry in the change that removes the cause.

## Reviewing

Reviewing a change in scope is steps 1, 2, 4 and 5 run over the diff, reporting each failure as `file:line rule-id: what and why` instead of fixing it: rule violations, waivers without a reason, touched code no test reaches, resource-owning code without a leak assertion, `check` runs that are not clean, and suppressions without an entry.

## The PR section

When a PR touches in-scope code, rerun step 5 on the branch and put this under the PR body's Evidence:

````markdown
### Memory safety

| Scope | Tools | Command | Result |
| --- | --- | --- | --- |
| `src/core` | asan+lsan+ubsan | `ctest --preset asan` | clean, 214 tests |

Not run: <check and reason, e.g. "valgrind: no Linux runner">, or none.

Suppressions: <entries added and removed in `## Suppressions` against the merge-base, with reasons>, or unchanged.
````

**Done when:** the PR body carries the table from a fresh run, the checks not run, and the suppressions delta.

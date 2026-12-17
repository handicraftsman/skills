---
name: setup-memory-safety
description: Opt a work repo, or some of its paths or monorepo components, into memory- and resource-safety rules with sanitizer, Valgrind, Miri and leak-assertion checks, or edit an existing opt-in. Use when the user asks to opt code into memory-safety rules or sanitizer checks, or to change which paths follow them.
---

# Setup memory safety

Write `docs/agents/memory-safety.md`, which lists the paths that follow the memory-safety rules, the `check` commands that validate each, and the accepted suppressions, and point the repo's agent instructions at it. The `memory-safety` skill holds the rules, the tool files and the loop; this skill only writes the file, one pointer, the build presets the checks need, and an optional CI job.

The seed template is [memory-safety.md](memory-safety.md); its trailing comment lists every setting key. The settings, their defaults and the tool files are in the `memory-safety` skill's steps 1 and 2.

## 1. Read what exists

At the work repo root (inside a Guild Repo, the work repo's directory):

- `docs/agents/memory-safety.md` exists: this is an **edit**. Show its current scope, checks, settings and suppressions, and ask what to change.
- `docs/agents/monorepo.md` exists: the repo is a **monorepo**. List its components from every tracked `COMPSPEC.md` (`git ls-files '*COMPSPEC.md'`), each with its path, `name` and language.
- **Where the rules bite:** files in C, C++, Zig or assembly, and the escape hatches in safe languages: `git grep -n` for `unsafe`, `extern "C"`, `import "C"`, `unsafe.Pointer`, `JNIEXPORT`, `native `, `DllImport`, `LibraryImport`, `ctypes`, `cffi`, `Python.h`, `napi_`, `UnsafeMutablePointer`. Note each with its path.
- **What already runs:** sanitizer flags or presets in the build (`-fsanitize`, `CMakePresets.json`, `RUSTFLAGS`), Valgrind or Miri in CI, suppression files (`*.supp`), and leak checks in tests.
- **The platforms** the tests run on: this machine, and each CI runner.

**Done when:** you know whether this is a create or an edit, every component and its language in a monorepo, where the rules bite, what validation already runs, and the platforms.

## 2. Choose the scope

- **Monorepo:** show the component list with the escape hatches found in each, and ask which components opt in. A subpath inside a component works too.
- **Otherwise:** ask whether the whole repo opts in (`.`), or which subpaths; propose the paths step 1 found.

Then propose exempt paths from what you find (vendored code, dependency directories, generated code) and ask the user to confirm or edit both lists.

**Done when:** the user has confirmed the scope list and the exempt list.

## 3. Propose and prove the checks

For each scoped path, propose its `check` entries from the language, the platforms and what already runs, citing the tool file's platform table:

- **C, C++:** `asan+lsan+ubsan`, plus `tsan` where the code is threaded, `msan` only where every dependency can be built instrumented, and `valgrind` where Linux runs the tests and the build has uninstrumented libraries. On Windows, `asan` plus `crtdbg` or `drmemory` for leaks; on macOS arm64, `asan+ubsan` plus `leaks`.
- **Zig:** `zig build test`, plus the C and C++ set for linked native code.
- **Rust with `unsafe`:** `miri`, plus nightly `asan` for code behind FFI.
- **FFI in a managed language:** the native side's sanitizer build loaded by the runtime, plus the runtime's checker (`-race`, `-Xcheck:jni`, `python -X dev`).
- **Managed code with resources only:** the test suite with `resource-assertions` and the runtime's detector.
- **`static`:** offer it as an extra entry where the project does not run an analyzer yet.

Write what a check needs in the build system's idiom (a CMake preset, a Cargo alias, a Makefile target, a mise task when the repo uses mise), then **run every proposed `check` once** on this machine. A check that fails on existing code is not a reason to drop it: show the reports, and ask whether to fix them first, scope the path out, or record suppressions (each with the user's reason, under `## Suppressions`). A tool this machine cannot run: say so, and offer it for CI only.

**Done when:** every scoped path has `check` entries the user confirmed, each has run once here (or is marked CI-only with the reason), and every existing report is fixed, scoped out or suppressed with a recorded reason.

## 4. Offer the leak-assertion helper

For each language in scope with resource-owning code, offer one small test helper that takes the counts from the `memory-safety` skill's `leak-assertions.md`, in the project's test framework and test-utility directory. Write it only on the user's yes; on a no, ask whether to set `resource-assertions: off` for that scope.

**Done when:** each such language has a helper written, or the user declined it and chose the `resource-assertions` setting.

## 5. Ask about other overrides

Ask whether any scope needs another setting changed: `on-report` (`fix-or-ask` or `ask`), `resource-assertions`, or `off` (rule IDs from the `memory-safety` skill's `RULES.md`). Rules that fit a language poorly are already relaxed for it, so `off` is for project choices. Record only what differs from the defaults.

**Done when:** the user has said which overrides each scope gets, or that none do.

## 6. Write

Write `docs/agents/memory-safety.md` from the seed template: scope with settings nested under their path, exempt list, suppressions, and the settings comment kept for later editors. On an edit, change only what the user asked to change.

Add the pointer under `## Agent skills`, creating the heading if missing:

```markdown
### Memory safety

Code under the paths in `docs/agents/memory-safety.md` follows the memory-safety rules and is validated under its checks: call the Skill tool with "memory-safety" before writing or reviewing it.
```

Pick the file as `setup-work-repo` does: `CLAUDE.md` when it holds more than a pointer to `AGENTS.md`, else `AGENTS.md`; neither exists, ask which to create. Update an existing `### Memory safety` block in place. Edit nothing outside it.

**Done when:** `docs/agents/memory-safety.md` matches what the user confirmed and the pointer appears exactly once.

## 7. Offer CI

Offer one CI job, in the repo's existing CI system, that runs every scope's `check` entries on PRs, each on a runner whose platform supports its tools, with the suppression files in place. Write it only on the user's yes.

**Done when:** the user has accepted (and the job is written) or declined.

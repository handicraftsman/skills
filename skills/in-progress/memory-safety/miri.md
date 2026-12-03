# Miri

An interpreter for Rust's mid-level IR that checks every operation against Rust's rules: out-of-bounds and use-after-free, invalid values, misalignment, aliasing violations (Stacked Borrows, or Tree Borrows), data races, and leaks at exit. It catches undefined behavior the sanitizers cannot see, because it knows Rust's semantics, not only the machine's. It runs on any platform the nightly toolchain does.

## Run

```sh
rustup +nightly component add miri
cargo +nightly miri test
```

The `check` entry pins the nightly date (`+nightly-2026-11-01`) where the repo pins toolchains, so a Miri update cannot change the verdict silently.

## Flags

Set through `MIRIFLAGS`:

| Flag | Use |
| --- | --- |
| `-Zmiri-strict-provenance` | Rejects integer-to-pointer casts; use it unless the code needs them. |
| `-Zmiri-tree-borrows` | The newer aliasing model; use it when a report under the default Stacked Borrows is about a pattern Tree Borrows accepts, and say so. |
| `-Zmiri-many-seeds=0..16` | Explores several thread schedules and allocation layouts; use it for concurrent code. |
| `-Zmiri-ignore-leaks` | Never in a `check`; leaks are a gate. |

## Limits

- No FFI: a test that calls C fails with "unsupported operation". Validate those paths with ASan on nightly ([sanitizers.md](sanitizers.md)), and gate the test with `#[cfg_attr(miri, ignore)]` plus a `## Suppressions` entry naming the ASan check that covers it.
- Slow (roughly 100 to 1000 times native): shrink inputs under `cfg(miri)` rather than ignoring the test, so the code still runs.
- Only what the tests execute is checked, as with every dynamic tool.

## Reading a report

`Undefined Behavior:` names the violation and the operation; with Stacked Borrows or Tree Borrows it also shows where the tag was created and where it was invalidated. The fix belongs where the invalidating borrow was taken, usually a reference created where a raw pointer was needed.
